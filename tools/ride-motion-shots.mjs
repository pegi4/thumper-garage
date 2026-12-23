// Contact sheets of the live ride: short, deterministic frame sequences (fixed 60 Hz steps) for the
// situations a rider / camera / effects change has to look right in.
//
//   node tools/ride-motion-shots.mjs [--out build/motion] [--bikes tomos_apn6,xr650r,sm610]
//        [--scen straight,left,right,jump,wheelie,brake,crash,fp,...] [--quality high] [--w 1280] [--h 720] [--stats 1]
//
// Writes <out>/<bike>-<scenario>.jpg (sheet: 8 frames) and <bike>-<scenario>-key.jpg (one full-size frame),
// prints camera distance / framing numbers and, with --stats 1, draw calls and triangles per frame.
// One Chrome through the chrome-lock slot for the whole batch.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { out: 'build/motion', bikes: 'tomos_apn6,xr650r,sm610', scen: 'straight,left,right,jump,wheelie,brake,crash,fp', quality: 'high', w: '1280', h: '720', stats: '', q: '', root: '' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const root = path.resolve(opt.root || path.join(path.dirname(new URL(import.meta.url).pathname), '..'));
const OUT = path.resolve(opt.out);
fs.mkdirSync(OUT, { recursive: true });

// runs in the page
function install() {
  const r = window.__ride, v = r.viewer, V3 = r.phys.pos.constructor;
  const step = r.update.bind(r);
  r.update = () => {}; // the page's own frame loop no longer advances the ride
  v.render = ((f) => function (...a) { return window.__hold ? undefined : f.apply(this, a); })(v.render);
  const ctl = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, lean: 0, pitch: 0, clutch: 0, lookBack: false };
  const inUpdate = r.input.update.bind(r.input);
  let manual = false;
  r.input.update = (dt, o) => { const s = inUpdate(dt, o); return manual ? Object.assign(s, ctl) : s; };
  const T = r.world.getTrack(), trail = r.world.trail;
  const place = (s, speed, lateral = 0) => {
    const p = trail.sample(trail.wrapS(s)), h = p.heading;
    // sample().heading: direction of travel in the physics yaw convention minus the world offset
    const a = trail.sample(trail.wrapS(s + 1)), yaw = Math.atan2(-(a.z - p.z), a.x - p.x); void h;
    const x = p.x + Math.sin(yaw) * lateral, z = p.z + Math.cos(yaw) * lateral;
    r.game.respawn({ position: new V3(x, r.world.height(x, z), z), heading: yaw, speed }, 'scenario');
  };
  const pilot = (on) => { manual = !on; if (r._autopilot !== on) r.setAutopilot(on); };
  // sharpest left / right bend of the loop (away from jumps), and a straight
  const L = trail.length, K = (s) => trail.at(trail.kappa, trail.wrapS(s));
  const calm = (s) => !r.world.features.some((f) => { const d = trail.wrapS(s - f.s0); return d < f.len + 25 || trail.wrapS(f.s0 - s) < 25; });
  const mean = (s, n) => { let m = 0; for (let i = -n; i <= n; i++) m += K(s + i); return m / (2 * n + 1); };
  let left = 0, right = 0, straight = 0, bl = 0, br = 0, bs = 1e9;
  for (let s = 0; s < L; s += 3) {
    if (!calm(s)) continue;
    const k = mean(s, 6);
    if (k > bl) { bl = k; left = s; } if (k < br) { br = k; right = s; }
    let w = 0; for (let i = 0; i < 90; i += 3) w += Math.abs(K(s + i)); if (w < bs) { bs = w; straight = s; }
  }
  const jump = (r.world.features.find((f) => f.type === 'tabletop') || r.world.features.find((f) => f.type === 'stepup')).s0;
  const whoops = r.world.features.find((f) => f.type === 'whoops')?.s0;
  const water = r.world.features.find((f) => f.water)?.s0, puddle = r.world.features.find((f) => f.puddle && !f.water)?.s0;
  const fast = Math.min(24, (r.specs?.chassis?.top_speed_kmh || 120) / 3.6 * 0.72);
  const warm = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); step(1 / 60); } };
  const go = (k) => Object.assign(ctl, { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, pitch: 0, clutch: 0 }, k);
  const gear = (v) => { const red = r.engine.redlineRpm || 7000; const n = r.phys.tr?.gears || 5; let g = 1; r.phys.speed = v; while (g < n && r.phys.rpmInGear(g, v) > red * 0.8) g++; return g; };
  const begin = (s, speed, auto, lat = 0) => {
    r.cam.setMode('chase'); r.rider.setFirstPerson(false);
    if (!r.engine.running) { pilot(true); for (let i = 0; i < 600 && !r.engine.running; i++) step(1 / 60); }
    pilot(auto); go({}); place(s, speed, lat); if (!r.phys.gear) r.phys.setGear(gear(speed)); r.cam.snap();
    // settle on the suspension at speed
  };
  const S = {
    straight: { n: 8, every: 14, key: 5, init() { begin(straight - 12, fast, false); go({ throttle: 0.75 }); warm(40); } },
    left: { n: 8, every: 12, key: 4, init() { begin(left - 24, Math.min(fast, 12), true); warm(50); } },
    right: { n: 8, every: 12, key: 4, init() { begin(right - 24, Math.min(fast, 12), true); warm(50); } },
    jump: { n: 8, every: 9, key: 4, init() { begin(jump - 13, Math.min(fast, 13.5), true); warm(30); } },
    land: { n: 8, every: 6, key: 5, init() { begin(jump - 13, Math.min(fast, 13.5), true); warm(30); for (let i = 0; i < 240 && r.phys.grounded !== false; i++) step(1 / 60); for (let i = 0; i < 240 && !(r.phys.grounded !== false); i++) step(1 / 60); } },
    whoops: { n: 8, every: 10, key: 4, init() { begin((whoops ?? jump) - 14, Math.min(fast, 10), true); warm(60); } },
    wheelie: { n: 8, every: 10, key: 4, init() { begin(straight - 6, 5, false); r.phys.setGear(1); go({ throttle: 0.4 }); warm(20); go({ throttle: 1, pitch: 1 }); }, each(i) { if (r.phys.wheelieAngle > 0.55) go({ throttle: 0.35, pitch: 0.3 }); } },
    brake: { n: 8, every: 9, key: 3, init() { begin(straight, fast, false); go({ throttle: 0.5 }); warm(40); go({ frontBrake: 1, rearBrake: 1, pitch: -0.2 }); } },
    drift: { n: 8, every: 12, key: 5, init() { begin(left - 20, 11, false); warm(20); go({ throttle: 1, steer: -0.8 }); } },
    crash: { n: 8, every: 11, key: 3, init() { begin(straight, Math.min(fast, 15), false); go({ throttle: 0.4 }); warm(40); r.phys._crash('test'); } },
    ragdoll: { n: 12, every: 16, key: 5, init() { begin(straight, Math.min(fast, 12), false); go({ throttle: 0.4 }); warm(40); r.phys.lean = 0.5; r.phys._crash('test'); },
      view() { const c = v.camera, h = r.rider.tb?.p || r.phys.pos; const y = r.rider._groundY(h.x, h.z); c.position.set(h.x + 1.2, y + 1.15, h.z + 3.6); c.up.set(0, 1, 0); c.lookAt(h.x, y + 0.75, h.z); c.fov = 38; c.updateProjectionMatrix(); } },
    fp: { n: 8, every: 14, key: 4, init() { begin(left - 24, Math.min(fast, 12), true); r.cam.setMode('helmet'); r.rider.setFirstPerson(true); warm(20); } },
    fps: { n: 8, every: 14, key: 4, init() { begin(straight - 12, fast, false); r.cam.setMode('helmet'); r.rider.setFirstPerson(true); go({ throttle: 0.7 }); warm(40); } },
    water: { n: 8, every: 9, key: 4, init() { begin((water ?? 0) - 8, 9, true); warm(44); } },
    puddle: { n: 8, every: 7, key: 4, init() { begin((puddle ?? 0) - 4, 8, true); warm(24); } },
    side: { n: 8, every: 14, key: 4, init() { begin(right - 24, Math.min(fast, 12), true); r.cam.setMode('trackside'); warm(50); } },
    cine: { n: 8, every: 110, key: 4, init() { begin(right - 60, Math.min(fast, 12), true); r.cam.setMode('trackside'); warm(50); } },
    orbit: { n: 4, every: 10, key: 1, init() { begin(straight - 12, fast, false); r.cam.setMode('orbit'); go({ throttle: 0.6 }); warm(40); } },
    stop: { n: 4, every: 20, key: 2, init() { begin(straight, 4, false); go({ frontBrake: 0.6, rearBrake: 0.4 }); warm(150); } },
    slow: { n: 8, every: 14, key: 4, init() { begin(straight, 3, false); go({ throttle: 0.4 }); warm(20); } },
  };
  // close look-ats of the rider from fixed bike-relative spots
  const portrait = (pos, look, fov) => () => {
    const c = v.camera, m = r.model.root; m.updateMatrixWorld(true);
    c.position.copy(m.localToWorld(new V3(...pos))); c.up.set(0, 1, 0); c.lookAt(m.localToWorld(new V3(...look))); c.fov = fov; c.near = 0.05; c.updateProjectionMatrix();
  };
  const P = { front34: [[3.1, 1.35, 1.7], [0.6, 0.95, 0], 34], side: [[0.55, 1.1, 3.7], [0.55, 0.92, 0], 34], back34: [[-2.2, 1.5, -1.6], [0.55, 0.98, 0], 34], close: [[1.6, 1.55, 1.3], [0.55, 1.2, 0], 34], sideL: [[0.55, 1.1, -3.7], [0.55, 0.92, 0], 34], back: [[-2.6, 1.3, 0.05], [0.6, 1.0, 0], 34], top: [[-0.6, 3.0, 0.9], [0.5, 0.9, 0], 40], low: [[2.4, 0.5, -1.6], [0.5, 0.9, 0], 34] };
  const cells = (n) => { const W = 640, H = Math.round(640 * v.renderer.domElement.height / v.renderer.domElement.width), cols = n > 4 ? 4 : 2; const c = document.createElement('canvas'); c.width = W * cols; c.height = H * Math.ceil(n / cols); return { c, g: c.getContext('2d'), W, H, cols }; };
  const info = () => ({ calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles });
  window.__shots = {
    names: Object.keys(S), step,
    marks: { left, right, straight, jump, L },
    async run(name, stats) {
      const sc = S[name]; const sheet = cells(sc.n); let key = null; const log = [];
      sc.init();
      const view = r.renderShot;
      void view;
      for (let i = 0; i < sc.n; i++) {
        for (let j = 0; j < sc.every; j++) { sc.each?.(i); step(1 / 60); }
        sc.view?.();
        v.renderer.info.autoReset = false; v.renderer.info.reset();
        v.render(); const st = info(); v.renderer.info.autoReset = true;
        const cv = v.renderer.domElement;
        sheet.g.drawImage(cv, (i % sheet.cols) * sheet.W, Math.floor(i / sheet.cols) * sheet.H, sheet.W, sheet.H);
        if (i === sc.key) key = cv.toDataURL('image/jpeg', 0.9);
        const p = r.phys, c = v.camera, d = c.position.distanceTo(p.pos);
        const head = new V3(); r.rider.head?.getWorldPosition(head); const foot = p.rear.contactPoint ? p.rear.contactPoint.clone() : p.pos.clone();
        c.updateMatrixWorld(); const a = head.clone().project(c), b = foot.project(c);
        const gr = r.model.geometry.grip, bar = r.model.root.localToWorld(new V3(gr.x, gr.y, 0)).project(c);
        log.push({ bar: +bar.y.toFixed(2), v: +(p.speed * 3.6).toFixed(0), lean: +(p.lean * 57.3).toFixed(0), rel: +(p.wheelieAngle * 57.3).toFixed(0), air: !p.grounded, d: +d.toFixed(2), fov: +c.fov.toFixed(0), frac: +((a.y - b.y) / 2).toFixed(2), kap: +(p.rear.kappa || 0).toFixed(2), gnd: +(c.position.y - r.world.height(c.position.x, c.position.z)).toFixed(2), ...(stats ? st : {}) });
      }
      return { sheet: sheet.c.toDataURL('image/jpeg', 0.86), key, log };
    },
    portraits(name, at, list) {
      const sc = S[name]; const sheet = cells(list.length); sc.init();
      for (let i = 0; i < at; i++) { sc.each?.(i); step(1 / 60); }
      const keys = {};
      list.forEach((k, i) => { portrait(...P[k])(); v.render(); sheet.g.drawImage(v.renderer.domElement, (i % sheet.cols) * sheet.W, Math.floor(i / sheet.cols) * sheet.H, sheet.W, sheet.H); keys[k] = v.renderer.domElement.toDataURL('image/jpeg', 0.9); });
      return { sheet: sheet.c.toDataURL('image/jpeg', 0.88), keys };
    },
  };
}

const release = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
const save = (f, url) => fs.writeFileSync(path.join(OUT, f), Buffer.from(url.split(',')[1], 'base64'));
try {
  const probe = await browser.newPage(); console.log('[gpu]', await assertGpu(probe)); await probe.close();
  for (const bike of opt.bikes.split(',')) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => { console.error('[pageerror]', e.message); process.exitCode = 1; });
    page.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text()); });
    await page.setViewport({ width: +opt.w, height: +opt.h });
    await page.goto(`${base}?bike=${bike}&mode=ride&shot=1&quality=${opt.quality}${opt.q ? `&${opt.q}` : ''}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__ready && window.__ride', { timeout: 90000 });
    await page.evaluate(install);
    for (const sc of opt.scen.split(',')) {
      const t0 = Date.now();
      if (sc === 'hud') { await page.evaluate(() => { window.__shots.run('straight'); }); await page.screenshot({ path: path.join(OUT, `${bike}-hud.jpg`), type: 'jpeg', quality: 90 }); console.log(bike, 'hud'); continue; }
      if (sc.includes('@')) { // e.g. left@60:front34+side+close  → portraits of the rider in that scenario
        const [name, rest] = sc.split('@'), [at, list] = rest.split(':');
        const o = await page.evaluate((n, a, l) => window.__shots.portraits(n, a, l), name, +at, list.split('+'));
        save(`${bike}-${name}-portraits.jpg`, o.sheet);
        for (const [k, u] of Object.entries(o.keys)) save(`${bike}-${name}-${k}.jpg`, u);
        console.log(bike, sc, Date.now() - t0, 'ms'); continue;
      }
      const o = await page.evaluate((n, s) => window.__shots.run(n, s), sc, !!opt.stats);
      save(`${bike}-${sc}.jpg`, o.sheet); save(`${bike}-${sc}-key.jpg`, o.key);
      console.log(bike, sc, `${Date.now() - t0} ms`);
      for (const l of o.log) console.log('   ', JSON.stringify(l));
    }
    await page.close();
  }
} finally { await browser.close(); await server.close(); release(); }
