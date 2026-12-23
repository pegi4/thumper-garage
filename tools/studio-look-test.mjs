// Garage look measured on rendered pixels (needs a GPU; not in the quick suite):
//  · the floor shadow is one smooth penumbra: no separate lobes, no hard-edged patches away from the bike
//  · a sourced paint colour keeps its hue and saturation under the studio light
//  · rims near the floor keep a soft-box highlight, chrome near the top keeps its dark bands
//  · flat bare alloy shows a light-to-dark reflection, not one even grey
// node tools/studio-look-test.mjs [--report]     --report prints the numbers without asserting
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const report = process.argv.includes('--report');
const release = await acquireChromeSlot({ log: false });
const server = await createServer({ root: process.env.ROOT || path.resolve(import.meta.dirname, '..'), cacheDir: path.resolve(import.meta.dirname, '../build/.vite-studio-look'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };

// Shadow transmission on the floor from straight above, walked outwards from the bike.
const floorProbe = () => {
  const v = window.__app.viewer, r = v.renderer, gl = r.getContext(), root = v.model.root, cam = v.camera;
  for (let i = 0; i < 80 && v.floorShadow.busy; i++) v.frame(0);
  const cx = v._centerX;
  window.__app.viewer.flyTo(cam.position.clone().set(cx, 9, 0.001), cam.position.clone().set(cx, 0, 0), { instant: true, fov: 34 });
  v.frame(0);
  v.floor.material.uniforms.ring.value = 0;
  root.visible = false;
  if (v.reflector) v.reflector.visible = false;
  cam.updateMatrixWorld(true);
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const grab = (on) => { v._shadowPlane.visible = on; v.floorShadow.pending = false; r.setRenderTarget(null); r.render(v.scene, cam); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const a = grab(true), b = grab(false);
  const q = cam.position.clone();
  const T = (x, z) => { q.set(x, 0, z).project(cam); const px = Math.round((q.x * 0.5 + 0.5) * W), py = Math.round((q.y * 0.5 + 0.5) * H);
    if (px < 3 || py < 3 || px >= W - 3 || py >= H - 3) return null;
    let s = 0, t = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = ((py + j) * W + px + i) * 4 + 1; s += a[k]; t += b[k]; } return s / Math.max(1, t); };
  // rays leave the bike's centre line sideways at seven stations and end-on around both wheels
  const G = v.model.geometry, x0 = G.rearAxle.x, x1 = G.frontAxle.x, rays = [];
  for (let i = 0; i <= 6; i++) for (const s of [1, -1]) rays.push([x0 + (x1 - x0) * i / 6, 0, 0, s]);
  for (const [x, s] of [[x0, -1], [x1, 1]]) for (const a of [-60, -30, 0, 30, 60]) rays.push([x, 0, s * Math.cos(a / 57.3), Math.sin(a / 57.3)]);
  let ripple = 0, step = 0, at = '', stepAt = '', min = 1;
  for (const [x, z, dx, dz] of rays) { let top = 0, prev = null;
    for (let d = 0.02; d < 2.6; d += 0.02) { const t = T(x + dx * d, z + dz * d); if (t == null) break; min = Math.min(min, t);
      if (d < (dx ? 0.55 : 0.45)) { top = Math.max(top, t); continue; }
      if (top - t > ripple) { ripple = top - t; at = `${x.toFixed(2)},${dx.toFixed(1)},${dz.toFixed(1)} at ${d.toFixed(2)} m`; }
      top = Math.max(top, t); const far = T(x + dx * (d + 0.06), z + dz * (d + 0.06)); if (far != null && d > 0.8 && Math.max(t, far) > 0.85 && Math.abs(far - t) > step) { step = Math.abs(far - t); stepAt = `${x.toFixed(2)},${dx.toFixed(1)},${dz.toFixed(1)} at ${d.toFixed(2)} m, ${t.toFixed(2)}`; } } }
  // rings around the bike at constant distance: neighbouring light directions show up as lobes here
  let lobe = 0;
  for (const d of [0.7, 0.9, 1.1]) { const v = []; for (let x = x0; x <= x1; x += 0.03) v.push(T(x, d)); const n = v.length;
    for (let i = 5; i < n - 5; i++) if (v[i - 5] != null && v[i + 5] != null) lobe = Math.max(lobe, Math.abs(v[i] - (v[i - 5] + v[i + 5]) / 2)); }
  root.visible = true;
  return { ripple, step, lobe, contact: min, at, stepAt, dirs: v.floorShadow.dirs.length };
};
// median hue / saturation / value of strongly red pixels
const paintProbe = (view) => {
  const A = window.__app, v = A.viewer, gl = v.renderer.getContext();
  A.setView(view); v.frameView(view, { instant: true }); for (let i = 0; i < 30; i++) v.frame(0);
  v.renderer.setRenderTarget(null);
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, p = new Uint8Array(W * H * 4); v.render(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p);
  const h = [], s = [], val = [];
  for (let i = 0; i < p.length; i += 4) { const r = p[i], g = p[i + 1], b = p[i + 2], m = Math.max(r, g, b), n = Math.min(r, g, b); if (m !== r || m < 90 || (m - n) / m < 0.5) continue;
    const a = 60 * (g - b) / (m - n); if (Math.abs(a) > 14) continue; h.push(a); s.push((m - n) / m); val.push(m / 255); }
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  return { n: h.length, h: med(h), s: med(s), v: med(val) };
};
// spread of grey values over flat, camera-facing bare alloy in the engine view
const alloyProbe = (ids) => {
  const A = window.__app, v = A.viewer, gl = v.renderer.getContext();
  A.setView('engine'); v.frameView('engine', { instant: true }); for (let i = 0; i < 30; i++) v.frame(0);
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, p = new Uint8Array(W * H * 4); v.render(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p);
  return ids.map(([x, y, w, h]) => { const l = []; for (let j = y; j < y + h; j += 2) for (let i = x; i < x + w; i += 2) { const k = ((H - 1 - j) * W + i) * 4; l.push(p[k] * 0.2126 + p[k + 1] * 0.7152 + p[k + 2] * 0.0722); }
    l.sort((a, b) => a - b); return { p5: l[(l.length * 0.05) | 0], p50: l[l.length >> 1], p95: l[(l.length * 0.95) | 0] }; });
};
// brightest 5 % against the median over the rims only (mask: pixels that change when the rims are hidden)
const rimProbe = () => {
  const A = window.__app, v = A.viewer, gl = v.renderer.getContext();
  A.setView('left'); v.frameView('left', { instant: true }); for (let i = 0; i < 60; i++) v.frame(0);
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const grab = () => { v.render(); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const rims = []; v.model.root.traverse((o) => { if (!o.isMesh) return; let q = o; while (q && !q.userData?.partId) q = q.parent; if (/rim/i.test((q?.userData.partId ?? '') + o.name)) rims.push(o); });
  const x = grab(); for (const o of rims) o.visible = false; const y = grab(); for (const o of rims) o.visible = true;
  const l = []; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 24) l.push(0.2126 * x[i] + 0.7152 * x[i + 1] + 0.0722 * x[i + 2]);
  l.sort((a, b) => a - b); return { n: l.length, p50: l[l.length >> 1], p95: l[(l.length * 0.95) | 0] };
};
// blown-out pixels in a close-up of a chrome handlebar and headlamp rim
const barProbe = () => {
  const v = window.__app.viewer, gl = v.renderer.getContext(), at = (x, y, z) => v.camera.position.clone().set(x, y, z);
  v.flyTo(at(2.0, 0.35, 1.0), at(0.95, 0.85, 0), { instant: true, fov: 24 }); for (let i = 0; i < 60; i++) v.frame(0); v.render();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p);
  let blown = 0, lit = 0; for (let i = 1; i < p.length; i += 4) { if (p[i] > 245) blown++; if (p[i] > 200) lit++; } return { blown, lit };
};
const r2 = (o) => JSON.stringify(o, (k, x) => (typeof x === 'number' ? +x.toFixed(3) : x));
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
  const open = async (q) => { const p = await browser.newPage(); await p.setViewport({ width: 1400, height: 875 });
    await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/?preload=0&ui=0&shot=1&${q}`); await p.waitForFunction('window.__ready===true', { timeout: 90000 }); return p; };
  const g = await browser.newPage(); await assertGpu(g); await g.close();
  for (const [bike, q] of [['xt600', 'low'], ['vit401g1', 'low'], ['xr650r', 'medium'], ['fz6', 'high']]) {
    const p = await open(`bike=${bike}&quality=${q}`), f = await p.evaluate(floorProbe); await p.close();
    check(f.ripple < 0.02 && f.step < 0.05 && f.lobe < 0.01 && f.contact < 0.35, `${bike} ${q} floor shadow is one smooth penumbra ${r2(f)}`);
  }
  for (const q of ['low', 'high']) {
    const p = await open(`bike=tomos_apn6&quality=${q}`);
    for (const view of ['iso', 'side']) { const c = await p.evaluate(paintProbe, view); // source #d43022: hue 4.7, saturation 0.84, value 0.83
      check(c.n > 5000 && Math.abs(c.h - 4.7) < 4 && c.s > 0.80 && c.s < 0.90, `tomos_apn6 ${q} ${view} red stays the sourced red ${r2(c)}`); }
    await p.close();
  }
  for (const [bike, q] of [['xr650r', 'high'], ['nx650', 'high'], ['xt600', 'low'], ['tomos_apn6', 'low']]) {
    const p = await open(`bike=${bike}&quality=${q}`), a = await p.evaluate(rimProbe); await p.close();
    check(a.n > 5000 && a.p95 > 170 && a.p95 / a.p50 > 1.6, `${bike} ${q} rims carry a soft-box highlight ${r2(a)}`);
  }
  { const p = await open('bike=tomos_a35&quality=high'), a = await p.evaluate(barProbe); await p.close();
    check(a.lit > 3000 && a.blown < 3500, `tomos_a35 chrome handlebar is lit but not blown out ${r2(a)}`); }
  const p = await open('bike=fz6&quality=high'), al = await p.evaluate(alloyProbe, [[250, 130, 110, 230], [830, 180, 120, 200]]); await p.close();
  al.forEach((a, i) => check(a.p95 / a.p50 > 1.2, `fz6 flat alloy ${['frame plate', 'cylinder side'][i]} runs from light to dark ${r2(a)}`));
} finally { await browser?.close(); await server.close(); release(); }
if (!report) assert.equal(fails.length, 0, fails.join('\n'));
