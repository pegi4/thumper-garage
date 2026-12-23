// Fixed rider-camera views of the ride world, with draw/triangle/texture counts per view.
//   node tools/world-shots.mjs --out build/world/r1 [--quality low,high] [--spots table,forest] [--bike sm610] [--tod day]
// Ride is entered normally (workers + photo textures), then every pose is rendered from a stopped viewer,
// so two runs of two commits show exactly the same camera positions. counts.json holds the numbers.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { out: 'build/world/shots', quality: 'high,low', spots: '', bike: 'sm610', w: '1600', h: '900', tod: '', extra: '' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
// name → arc length along the loop (m, internal), optional camera override {up, back, side, yaw}
const SPOTS = {
  start: [2380], berm: [250], table: [496], whoops: [700], fireroad: [930], creek: [1215], forest: [1487], forest2: [1600],
  rocks: [1775], descent: [1915], mud: [2095], stepup: [2205],
};
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
fs.mkdirSync(opt.out, { recursive: true });
const release = await acquireChromeSlot();
const server = await createServer({ root, cacheDir: path.join(root, 'build/.vite-shots'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
let browser, failed = false;
const counts = {};
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
  for (const quality of opt.quality.split(',')) {
    const page = await browser.newPage();
    if (!counts.gpu) counts.gpu = await assertGpu(page);
    page.on('pageerror', (e) => { failed = true; console.log('[pageerror]', e.message, e.stack?.slice(0, 600)); });
    page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) { if (m.type() === 'error') failed = true; console.log(`[${m.type()}]`, m.text().slice(0, 1500)); } });
    await page.setViewport({ width: +opt.w, height: +opt.h });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${opt.bike}&quality=${quality}&game=free${opt.tod ? `&tod=${opt.tod}` : ''}`, { timeout: 90000 });
    await page.waitForFunction(() => window.__ready, { timeout: 90000 });
    await page.evaluate(() => window.__app.setMode('ride'));
    const rows = (counts[quality] = {});
    rows._build = await page.evaluate(() => {
      const { viewer: v, ride } = window.__app;
      v.stop(); v._setPixelRatio(1); v.renderer.info.autoReset = false;
      return { times: ride.world.buildTimes, ms: Math.round(ride.world.buildMs), mem: { ...v.renderer.info.memory } };
    });
    const spots = opt.spots ? opt.spots.split(',') : Object.keys(SPOTS);
    if (opt.extra) for (const [k, v] of Object.entries(JSON.parse(opt.extra))) { SPOTS[k] = v; spots.push(k); }
    for (const name of spots) {
      const r = await page.evaluate(async ([s, camera], rawTime) => {
        const { viewer: v, ride, model } = window.__app;
        const w = ride.world, t = w.track.trail, p = t.sample(s);
        const place = () => {
          ride._placeBike({ position: { x: p.x, y: w.height(p.x, p.z), z: p.z }, heading: p.heading }, 'scenario');
          ride._apply(1 / 60); ride.cam.snap(); ride.cam.update(0, ride._camCtx());
          if (camera) {
            const c = v.camera, f = [Math.cos(p.heading), -Math.sin(p.heading)], rt = [Math.sin(p.heading), Math.cos(p.heading)];
            const { up = 2, back = 6, side = 0, lx = 20, ly = 1, ls = 0 } = camera;
            const x = p.x - f[0] * back + rt[0] * side, z = p.z - f[1] * back + rt[1] * side;
            c.position.set(x, w.height(x, z) + up, z);
            c.lookAt(p.x + f[0] * lx + rt[0] * ls, w.height(p.x, p.z) + ly, p.z + f[1] * lx + rt[1] * ls); c.updateMatrixWorld();
          }
        };
        place();
        (w._camPos ||= v.camera.position.clone()).copy(v.camera.position);
        w._treeFocus = { x: 1e6, z: 1e6 };
        w._time = 10; w.update(0, model.root.position);
        if (!camera) ride._viewCut?.();
        v.renderer.shadowMap.needsUpdate = true;
        v.render(); v.render();
        v.renderer.info.reset();
        v.render();
        const info = v.renderer.info.render;
        const url = v.renderer.domElement.toDataURL('image/jpeg', 0.92);
        const inst = {};
        w.group.traverse((o) => { if (o.isInstancedMesh) inst[o.name] = (inst[o.name] || 0) + o.count; });
        return { calls: info.calls, triangles: info.triangles, inst, url };
      }, SPOTS[name]);
      fs.writeFileSync(path.join(opt.out, `${name}-${quality}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
      delete r.url; rows[name] = r;
      console.log(quality, name, r.calls, r.triangles);
    }
    rows._mem = await page.evaluate(() => {
      const w = window.__app.ride.world, seen = new Set(); let bytes = 0; const list = {};
      const add = (t) => {
        if (!t?.isTexture || seen.has(t) || !t.image) return; seen.add(t);
        const W = t.image.width || 0, H = t.image.height || 0, bpp = t.format === 1028 ? 1 : 4;
        const b = W * H * bpp * (t.generateMipmaps ? 4 / 3 : 1); bytes += b; list[`${W}x${H}#${seen.size}`] = Math.round(b / 1024);
      };
      for (const t of [w.foliageTex, w.treeTex, w.skyTex, w.rangeTex, ...Object.values(w.slopeTex || {}), ...Object.values(w.groundTex || {}), ...Object.values(w.misc || {}), w._banner?.tex, w.holeMask?.tex]) add(t);
      return { textureKB: Math.round(bytes / 1024), list };
    });
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
  release();
}
fs.writeFileSync(path.join(opt.out, 'counts.json'), JSON.stringify(counts, null, 1));
console.log('wrote', path.resolve(opt.out), failed ? 'WITH ERRORS' : 'ok');
process.exit(failed ? 1 : 0);
