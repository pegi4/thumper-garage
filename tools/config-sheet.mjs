// Contact sheets of configurator builds: one Chrome slot, one page per bike, many builds per page.
//   node tools/config-sheet.mjs --out DIR [--bikes a,b] [--jobs FILE.json] [--w 760] [--h 500] [--cols 3] [--views iso] [--quality high]
// Without --jobs every bike gets its presets (src/config/presets.js). A job is
//   { bike, label, code?, cfg?, view?, cam?: { dir:[x,y,z], at?:[x,y,z], dist }, explode?, steer?, travel? }.
// Writes OUT/<bike>/<label>.png, OUT/<bike>.jpg (the sheet) and OUT/report.json (runtime parts, draws, triangles, notes, errors).
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { out: 'build/sheets', bikes: '', jobs: '', w: 760, h: 500, cols: 3, view: 'iso', quality: 'high', sheet: '1' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let jobs = opt.jobs ? JSON.parse(fs.existsSync(opt.jobs) ? fs.readFileSync(opt.jobs, 'utf8') : opt.jobs) : null;
const only = opt.bikes ? opt.bikes.split(',') : null;
if (!jobs) {
  const { CONFIG_BIKES } = await import('../src/config/options.js');
  const { presetsFor } = await import('../src/config/presets.js');
  jobs = CONFIG_BIKES.flatMap((bike) => presetsFor(bike).map((p) => ({ bike, label: p.id, cfg: p.cfg })));
}
if (only) jobs = jobs.filter((j) => only.includes(j.bike));
const byBike = Map.groupBy(jobs, (j) => j.bike);

const release = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
const report = [];
let bad = 0;
try {
  { const p = await browser.newPage(); await assertGpu(p); await p.close(); }
  for (const [bike, list] of byBike) {
    const dir = path.join(opt.out, bike);
    fs.mkdirSync(dir, { recursive: true });
    const page = await browser.newPage();
    await page.setViewport({ width: +opt.w, height: +opt.h });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' || /\[config\]/.test(m.text())) errs.push(m.text()); });
    await page.goto(`${base}?bike=${bike}&shot=1&ui=0&view=${opt.view}&quality=${opt.quality}`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction('window.__ready === true', { timeout: 90000 });
    for (const j of list) {
      const row = await page.evaluate(async (j, view0) => {
        const a = window.__app, sleep = (t) => new Promise((r) => setTimeout(r, t));
        const c = a.config;
        const stock = { bike: j.bike, paint: 0, custom: null, rims: 'oem', tyres: 'oem', exhaust: c.options.exhaust[0].id, intake: c.options.intake[0].id, discs: null, acc: Object.fromEntries(c.options.accessories.map((g) => [g.id, g.choices[0].id])) };
        const t0 = performance.now();
        if (j.code) c.loadCode(j.code); else c.setConfig({ ...stock, ...(j.cfg || {}), acc: { ...stock.acc, ...(j.cfg?.acc || {}) } });
        await c.settled; // the shop module, on the first custom build
        const applyMs = performance.now() - t0;
        for (let i = 0; i < 80; i++) { await sleep(50); if (a.state.colorIndex === c.config.paint && a.model?.id === j.bike && (i > 4)) break; }
        await sleep(250);
        const m = a.model, v = a.viewer;
        a.setView(j.view || view0, { instant: true });
        if (j.steer != null || j.travel != null) m.pose({ steer: j.steer || 0, frontTravel: (j.travel || 0) * m.geometry.frontTravel, rearTravel: (j.travel || 0) * m.geometry.rearTravel });
        else m.pose({ steer: 0, frontTravel: 0, rearTravel: 0 });
        m.setExplode(j.explode || 0);
        if (j.cam) {
          const V = v.camera.position.constructor;
          m.root.updateMatrixWorld(true);
          const at = new V(...(j.cam.at || [0.6, 0.6, 0])).applyMatrix4(m.root.matrixWorld), d = new V(...j.cam.dir).normalize();
          v.controls.target.copy(at); v.camera.position.copy(at).addScaledVector(d, j.cam.dist); v.camera.updateProjectionMatrix(); v.controls.update?.();
        }
        v.requestShadowUpdate?.();
        for (let i = 0; i < 6; i++) { v.render(); await sleep(16); }
        a.updateReport();
        const r = window.__report, info = v.renderer.info.memory;
        return { bike: j.bike, label: j.label, code: r.config.code, runtime: r.config.runtimeParts, hidden: r.config.hidden, notes: r.config.notes, draws: r.drawCalls, tris: Math.round(r.triangles), textures: info.textures, geometries: info.geometries, applyMs: Math.round(applyMs) };
      }, j, opt.view);
      const file = path.join(dir, `${j.label.replace(/[^\w-]+/g, '_')}.png`);
      await page.screenshot({ path: file });
      row.file = file; row.errors = errs.splice(0);
      if (row.errors.length) bad++;
      report.push(row);
      console.log(`${bike} ${j.label}: ${row.code} | draws ${row.draws} tris ${row.tris} tex ${row.textures} ${row.applyMs} ms | +${row.runtime.join(',')} | -${row.hidden.join(',')}${row.notes.length ? ` | ${row.notes.join(' / ')}` : ''}${row.errors.length ? `\n   ERR ${row.errors.join('\n   ')}` : ''}`);
    }
    await page.close();
  }
} finally { await browser.close(); await server.close(); release(); }
fs.writeFileSync(path.join(opt.out, 'report.json'), JSON.stringify(report, null, 1));
if (opt.sheet !== '0') for (const bike of byBike.keys()) {
  const rows = report.filter((r) => r.bike === bike);
  execFileSync('montage', [...rows.flatMap((r) => ['-label', `${r.label}`, r.file]), '-tile', `${opt.cols}x`, '-geometry', '+4+4', '-background', '#15171b', '-fill', '#e8e8e8', '-pointsize', '18', '-quality', '88', path.join(opt.out, `${bike}.jpg`)]);
}
process.exit(bad ? 1 : 0);
