// Visual review shots of configured exhausts: for each bike, stock + the given cfg codes, close-up cameras aimed at
// the silencer(s) from the rear-right quarter, the right side and (twin cans) the left side. Writes
// OUT/<bike>_<label>_<view>.png. Headless Chrome on the GPU via tools/chrome-lock.mjs (one slot).
//   node tools/config-review.mjs --out DIR [--views rq,right,low,left,lq,hdr,hdrlow] --jobs '[{"bike":"dr650se","label":"A","cfg":"1.3.0.0.0.g.0.00000"}, …]'   (--jobs may be a file)
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { out: '/tmp/tg-config-review', jobs: '[]', w: 1100, h: 760 };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const jobs = JSON.parse(fs.existsSync(opt.jobs) ? fs.readFileSync(opt.jobs, 'utf8') : opt.jobs);
fs.mkdirSync(opt.out, { recursive: true });
const release = await acquireChromeSlot();
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
let bad = 0;
try {
  for (const j of jobs) {
    const page = await browser.newPage();
    await page.setViewport({ width: +opt.w, height: +opt.h });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`${base}?bike=${j.bike}&shot=1&ui=0${j.cfg ? `&cfg=${j.cfg}` : ''}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__ready === true', { timeout: 90000 });
    const views = await page.evaluate(() => {
      const a = window.__app, m = a.model, THREE = { V: a.viewer.camera.position.constructor };
      const rt = m.parts.filter((p) => p.runtime && p.group === 'exhaust');
      const cans = rt.length ? rt : m.parts.filter((p) => /silencer|muffler/.test(p.id) && !/bracket|band|guard|stay|clamp/.test(p.id) && p.group === 'exhaust');
      m.root.updateMatrixWorld(true);
      const boxOf = (ps) => { const B = new (a.viewer.bikeBox().constructor)(); ps.forEach((p) => p.object.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); B.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } })); return B; };
      const b = boxOf(cans);
      const c = b.getCenter(new THREE.V()), s = b.getSize(new THREE.V());
      const hdr = rt.filter((p) => /header|link|collector/.test(p.id));
      if (hdr.length) { const hb = boxOf(hdr); const hc = hb.getCenter(new THREE.V()), hs = hb.getSize(new THREE.V()); window.__hdrTarget = { c: hc.toArray(), r: Math.max(hs.x, hs.y, 0.3) }; }
      window.__reviewTarget = { c: c.toArray(), r: Math.max(s.x, s.y * 1.6, 0.35), twin: cans.some((p) => p.object && (() => { const bb = boxOf([p]); return bb.getCenter(new THREE.V()).z < -0.03; })()) };
      return window.__reviewTarget;
    });
    const V = [['rq', [-0.85, 0.32, 0.75], 2.3], ['right', [-0.05, 0.05, 1], 2.4], ['low', [-0.35, -0.08, 1], 1.6]];
    if (views.twin) V.push(['left', [-0.05, 0.05, -1], 2.4], ['lq', [-0.85, 0.32, -0.75], 2.3]);
    const hasHdr = await page.evaluate(() => !!window.__hdrTarget);
    if (hasHdr) V.push(['hdr', [0.55, 0.15, 1], 1.5, 'hdr'], ['hdrlow', [0.25, -0.45, 1], 1.4, 'hdr']);
    const only = opt.views ? opt.views.split(',') : null;
    for (const [name, dir, k, tgt] of V.filter((v) => !only || only.includes(v[0]))) {
      await page.evaluate((dir, k, tgt) => {
        const a = window.__app, t = tgt === 'hdr' ? window.__hdrTarget : window.__reviewTarget, v = a.viewer, C = v.camera.position.constructor;
        const c = new C(...t.c), d = new C(...dir).normalize();
        v.controls.target.copy(c); v.camera.position.copy(c).addScaledVector(d, t.r * k + 0.25);
        v.camera.updateProjectionMatrix(); v.controls.update?.(); v.render();
      }, dir, k, tgt);
      await page.screenshot({ path: path.join(opt.out, `${j.bike}_${j.label}_${name}.png`) });
    }
    const rep = await page.evaluate(() => window.__report?.config);
    console.log(`${j.bike} ${j.label} ${j.cfg || 'stock'}: ${rep ? `${rep.runtimeParts.join(',')} | hid ${rep.hidden.join(',')} | notes ${rep.notes.join(' / ')}` : 'stock'}${errs.length ? `\n  ERRORS: ${errs.join(' | ')}` : ''}`);
    if (errs.length) bad++;
    await page.close();
  }
} finally { await browser.close(); await server.close(); release(); }
process.exit(bad ? 1 : 0);
