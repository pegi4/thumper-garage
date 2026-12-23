// Scripted playthrough of ride mode in headless Chrome, driven with REAL key input.
//
//   node tools/playtest.mjs [--bikes xr650r,dr650se] [--laps 1] [--shots] [--out DIR] [--extras all|first|none]
//
// For every bike: garage → Ride → entry menu (arrow keys + Enter) → Time Trial → countdown →
// a scripted "player" rides the whole loop with the keyboard only (W throttle, S/Space brakes,
// A/D steer, E/Q gears, I body back over logs) through every checkpoint: left and right turns,
// jumps, whoops, rock garden, logs, the water crossing → lap(s) → results screen.
// The driver sees the track like a player would (where the trail goes, how tight the next
// bend is, where the jumps are) and decides which keys to hold; it never touches the
// physics. Counted: crashes, automatic respawns, R presses (forced restarts must be 0).
// Extras (first bike by default): crash → auto-respawn, R respawn, Esc pause (clock frozen) /
// resume, Settings → assist change applied to the physics and saved, Stunt Challenge scoring
// (wheelie + jump-park run) with its results screen.
//
// Speed: the app's own rAF loop keeps running but RideMode.update is detached from it; the test
// calls it itself at a fixed 1/60 s (the same code path as a real frame: input → physics → game
// → HUD → camera → sound). Viewer.render() is stubbed except for screenshots (--shots).
// Frame rate: at checkpoint 3 the app's own rAF loop renders on the GPU for 3 s of wall time while
// the autopilot (F8) rides (--fps 0 skips it); those 3 s are the only part of the lap not keyboard-driven.
// Exit code 1 if any check fails.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { out: '/tmp/tg-playtest', bikes: 'xr650r,xr650l,xt600,dr650se,nx650', laps: '1', extras: 'first', shots: false };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--shots') opt.shots = true;
  else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
}
const BIKES = opt.bikes.split(',');
fs.mkdirSync(opt.out, { recursive: true });

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const release = await acquireChromeSlot();
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'] });

let failed = 0;
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const summary = [];

// ───────────────────────────── in-page helpers ─────────────────────────────
// Installed once per ride session. Detaches RideMode.update from the app loop, records game
// events, and implements the "player": decide() looks at the trail ahead and returns the keys
// a rider would hold. Everything the physics gets still comes through RideInput (real keys).
function installPage() {
  const r = window.__ride;
  if (!r) return false;
  if (r.__pt) return true;
  const upd = Object.getPrototypeOf(r).update;
  r.update = () => {}; // the app's frame loop no longer drives the ride; the test does
  const PT = window.__pt = window.__pt || {};
  PT.r = r;
  const RT = PT.RT = r.world.getTrack?.() || r.track; // the world's own track (trail + features); r.track is the game adapter
  PT.ev = [];
  PT.frames = 0; PT.ms = 0;
  const emit = r.game.emit.bind(r.game);
  r.game.emit = (type, data = {}) => { PT.ev.push({ type, t: +r.game.time.toFixed(2), ...JSON.parse(JSON.stringify(data, (k, v) => (v && v.isVector3 ? undefined : v))) }); return emit(type, data); };
  PT.stats = { leanMin: 0, leanMax: 0, surfaces: {}, air: 0, maxAir: 0, vmax: 0, gears: {}, kinds: {} };
  PT.step = (n, dt = 1 / 60) => {
    const t0 = performance.now();
    const p = r.phys, S = PT.stats;
    for (let i = 0; i < n; i++) {
      upd.call(r, dt);
      PT.frames++;
      if (!p.crashed) { S.leanMin = Math.min(S.leanMin, p.lean); S.leanMax = Math.max(S.leanMax, p.lean); }
      S.surfaces[p.surface] = (S.surfaces[p.surface] || 0) + dt;
      S.vmax = Math.max(S.vmax, p.speed);
      S.gears[p.gear] = 1;
      if (!p.grounded && !p.crashed) { PT._airT = (PT._airT || 0) + dt; S.maxAir = Math.max(S.maxAir, PT._airT); }
      else { if ((PT._airT || 0) > 0.35) S.air++; PT._airT = 0; }
      if (r.game.phase === 'running' && RT.trail) {
        const q = RT.trail.nearest(p.pos.x, p.pos.z, {});
        if (q) for (const F of RT.features) if (F.kind && RT.trail.wrapS(q.s - F.s0) < F.len) S.kinds[F.kind] = 1;
      }
    }
    PT.ms += performance.now() - t0;
    return PT.state();
  };
  PT.state = () => {
    const p = r.phys, g = r.game;
    return {
      v: +p.speed.toFixed(2), gear: p.gear, rpm: Math.round(r.engine.rpm), running: r.engine.running, crashed: p.crashed,
      grounded: p.grounded, lean: +p.lean.toFixed(3), mode: g.mode, phase: g.phase, time: +g.time.toFixed(2), gate: g.gateIdx,
      lap: g.lap, menu: r.menu?.open ? r.menu.kind : null, score: g.score, pos: [+p.pos.x.toFixed(1), +p.pos.y.toFixed(1), +p.pos.z.toFixed(1)],
      surface: p.surface, assist: p.config?.assist, inLean: +r.input.state.lean.toFixed(2),
    };
  };
  // ── the player ──
  const D = PT.drv = { shiftT: 0, slowT: 0 };
  PT.decide = (dt) => {
    const p = r.phys, T = RT, t = T.trail, e = r.engine, inS = r.input.state;
    const keys = { KeyW: 0, KeyS: 0, Space: 0, KeyA: 0, KeyD: 0, KeyI: 0, KeyK: 0 };
    const taps = [];
    D.shiftT = Math.max(0, D.shiftT - dt);
    if (p.crashed || r.game.holding) return { keys, taps, why: p.crashed ? 'crashed' : 'line' };
    if (!e.running) { if (!e.starting && !D.startT) { taps.push('Enter'); D.startT = 1.5; } D.startT = Math.max(0, (D.startT || 0) - dt); return { keys, taps, why: 'engine' }; }
    const v = Math.max(0, p.forwardSpeed ?? p.speed);
    const q = t.nearest(p.pos.x, p.pos.z, {}) || { s: t.nearestGlobal(p.pos.x, p.pos.z).s };
    // pure pursuit to a point on the trail ahead
    const L = Math.min(24, Math.max(6, 4.5 + 0.65 * v));
    const tg = t.sample(q.s + L);
    const dx = tg.x - p.pos.x, dz = tg.z - p.pos.z;
    let alpha = Math.atan2(-dz, dx) - p.yaw;
    alpha = Math.atan2(Math.sin(alpha), Math.cos(alpha));
    const k = (2 * Math.sin(alpha)) / Math.max(4, Math.hypot(dx, dz)); // + = left
    // how far a full A/D press turns at this speed (what a rider learns by feel)
    const P = p.P, G = 9.81;
    const kKin = (Math.tan(p.c.maxLock) * Math.cos(p.c.rake)) / p.c.wheelbase;
    let aMax = Math.min(G * Math.tan(P.leanMax), v * v * kKin + 0.05, v * P.maxYawRate + 0.05);
    if (p._aCapF > 0) aMax = Math.min(aMax, Math.max(1.5, p._aCapF * 0.97));
    let want = Math.max(-1, Math.min(1, (-k * v * v) / Math.max(0.3, aMax)));
    if (v < 1.5) want = Math.max(-1, Math.min(1, -alpha * 2)); // walking pace: bars
    // speed plan: corners ahead (braking distance) + features (jumps, whoops, logs, water)
    const LAT = 0.5 * G, DEC = 4.0, VMAX = 36;
    let vT = VMAX;
    for (let d = 0; d < 90; d += 2) {
      const kap = Math.abs(t.at(t.kappa, q.s + d));
      const vc = Math.sqrt(LAT / Math.max(kap, 1e-4));
      vT = Math.min(vT, Math.sqrt(vc * vc + 2 * DEC * Math.max(0, d - 4)));
    }
    let pitch = 0, feat = null;
    for (const F of T.features) {
      if (!F.vmax || F.type === 'start') continue;
      const ahead = t.wrapS(F.s0 - q.s), inside = t.wrapS(q.s - F.s0) < F.len;
      const fv = F.vmax * (F.kind === 'tabletop' || F.kind === 'double' || F.kind === 'stepup' ? 1.0 : 1.0);
      const lim = inside ? fv : ahead < 100 ? Math.sqrt(fv * fv + 2 * DEC * Math.max(0, ahead - 6)) : Infinity;
      if (lim < vT) { vT = lim; feat = F.kind || F.type; }
      if (F.type === 'logs' || F.type === 'rockgarden') for (const off of F.type === 'logs' ? [3, 11] : [0]) { const a2 = t.wrapS(F.s0 + off - q.s) - 1.9; if (a2 > 0 && a2 < 3.2) pitch = 1; }
    }
    // a big heading error (after a respawn / running wide) → slow down and turn
    if (Math.abs(alpha) > 0.6) vT = Math.min(vT, 6);
    // ── keys ──
    if (p.grounded) {
      if (v < vT - 0.3) keys.KeyW = 1;
      if (v > vT + 1.0) { keys.KeyW = 0; keys.KeyS = 1; if (v > vT + 4) keys.Space = 1; }
      if (pitch > 0) { keys.KeyI = 1; keys.KeyW = 1; keys.KeyS = 0; keys.Space = 0; }
      if (p.wheelieAngle > 0.2) { keys.KeyW = 0; keys.KeyK = 1; keys.KeyI = 0; }
    } else {
      keys.KeyW = v < vT ? 1 : 0; // keep the rear wheel turning for the landing; no brakes in the air
    }
    // steering: hold the key until the (ramped) input reaches what we want, then let it settle
    // (a too-big input is let go — the filter returns toward 0 — never countered with the other key:
    //  the keyboard filter's tap kick (±0.45 at once) made that an A/D chatter averaging ~0 steer,
    //  which once rode the bike straight away from the trail for minutes)
    const err = want - inS.lean;
    const band = 0.07;
    const same = Math.sign(want) === Math.sign(inS.lean) || Math.abs(inS.lean) < 0.05;
    if (Math.abs(want) < 0.04 && Math.abs(inS.lean) < 0.1) { /* straight: hands off */ }
    else if (Math.abs(alpha) > 0.5 && v > 1.5) keys[alpha > 0 ? 'KeyA' : 'KeyD'] = 1; // far off the line: hold the turn
    else if (same && Math.abs(inS.lean) > Math.abs(want) + band) { /* let go */ }
    else if (err > band) keys.KeyD = 1;
    else if (err < -band) keys.KeyA = 1;
    else if (Math.abs(want) > 0.9) keys[want > 0 ? 'KeyD' : 'KeyA'] = 1;
    else if (Math.sign(want) === Math.sign(inS.lean) && Math.abs(want) > Math.abs(inS.lean)) keys[want > 0 ? 'KeyD' : 'KeyA'] = 1;
    // gears (manual box, E/Q like a player)
    const red = e.redlineRpm || 7000, gears = p.tr?.gears || 5;
    if (p.gear === 0 && D.shiftT <= 0) { taps.push('KeyE'); D.shiftT = 0.3; }
    else if (p.grounded && D.shiftT <= 0 && !(p._shiftT > 0)) {
      if (keys.KeyW && e.rpm > red * 0.94 && p.gear < gears) { taps.push('KeyE'); D.shiftT = 0.45; }
      else if (p.gear > 1 && (e.rpm < red * 0.42 || (keys.KeyS && e.rpm < red * 0.6))) { taps.push('KeyQ'); D.shiftT = 0.35; }
    }
    // stuck for a long time → R (counted as a forced restart; must not happen)
    if (v < 0.6 && keys.KeyW) D.slowT += dt; else D.slowT = 0;
    if (D.slowT > 8) { taps.push('KeyR'); D.slowT = 0; PT.forced = (PT.forced || 0) + 1; }
    return { keys, taps, why: feat || '', vT: +vT.toFixed(1), want: +want.toFixed(2) };
  };
  r.__pt = true;
  return true;
}

// ───────────────────────────── per-page driver ─────────────────────────────
async function session(page) {
  const E = (fn, ...a) => page.evaluate(fn, ...a);
  const held = new Set();
  const setKeys = async (keys) => {
    for (const [k, on] of Object.entries(keys)) {
      if (on && !held.has(k)) { await page.keyboard.down(k); held.add(k); }
      else if (!on && held.has(k)) { await page.keyboard.up(k); held.delete(k); }
    }
  };
  const releaseAll = async () => { for (const k of [...held]) await page.keyboard.up(k); held.clear(); };
  const step = (n) => E((n) => window.__pt.step(n), n);
  const fast = (on) => E((on) => { const v = window.__app.viewer; if (on) { v.__render ??= v.render; v.render = () => {}; } else if (v.__render) { v.render = v.__render; } }, on);
  const shot = async (name) => {
    if (!opt.shots) return;
    await fast(false);
    // a few real frames so the camera/particles settle and the HUD canvases are drawn
    await E(() => { const r = window.__pt.r; for (let i = 0; i < 3; i++) { window.__pt.step(1); } window.__app.viewer.render(); void r; });
    await sleep(120);
    await E(() => window.__app.viewer.render());
    await page.screenshot({ path: path.join(opt.out, `${name}.png`) });
    await fast(true);
  };
  const takeEv = () => E(() => window.__pt.ev.splice(0));
  /** Real-time frame rate: the app's own loop drives the ride (autopilot, F8) and renders on the GPU for 3 s. */
  const fps = async () => {
    await fast(false);
    await page.keyboard.press('F8'); // autopilot (P is pause since r3)
    const r = await E(async () => {
      const r = window.__pt.r, R = window.__app.viewer.renderer;
      const pu = Object.getPrototypeOf(r).update, v = window.__app.viewer, vr = v.render;
      // where the worst frame went: ride.update / render time and JS heap of each frame
      let cu = 0, cr = 0;
      r.update = function (dt) { const a = performance.now(); try { return pu.call(this, dt); } finally { cu = performance.now() - a; } };
      v.render = function (...x) { const a = performance.now(); try { return vr.apply(this, x); } finally { cr = performance.now() - a; } };
      const heap = () => performance.memory?.usedJSHeapSize || 0;
      const progSet = () => new Set((R.info.programs || []).map((q) => q.cacheKey));
      let n = 0, worst = 0, last = performance.now(), calls = 0, tris = 0, wInfo = null, h0 = heap(), progs = R.info.programs?.length || 0, pset = progSet();
      const t0 = last;
      await new Promise((res) => { const f = () => { const now = performance.now(); const h = heap(); if (now - last > worst) { worst = now - last; wInfo = { frame: n, atMs: Math.round(now - t0), updateMs: +cu.toFixed(1), renderMs: +cr.toFixed(1), heapDeltaMB: +((h - h0) / 1e6).toFixed(1), programs: (R.info.programs?.length || 0) - progs, newPrograms: (R.info.programs || []).filter((q) => !pset.has(q.cacheKey)).map((q) => `${q.name}:${String(q.cacheKey).slice(0, 160)}`) }; } h0 = h; if ((R.info.programs?.length || 0) !== progs) pset = progSet(); progs = R.info.programs?.length || 0; cu = 0; cr = 0; last = now; n++; calls = Math.max(calls, R.info.render.calls); tris = Math.max(tris, R.info.render.triangles); if (now - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      r.update = () => {};
      v.render = vr;
      return { fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), worstMs: +worst.toFixed(1), worst: wInfo, calls, tris };
    });
    await page.keyboard.press('F8'); // autopilot (P is pause since r3)
    await fast(true);
    return r;
  };
  /** Drive with the player until cond(state) or timeout (sim seconds). Returns {state, events}. */
  const drive = async (simSecs, cond = () => false, { block = 2, onBlock = null } = {}) => {
    const evs = [];
    let st = await E(() => window.__pt.state());
    for (let t = 0; t < simSecs; t += block / 60) {
      const d = await E((dt) => window.__pt.decide(dt), block / 60);
      await setKeys(d.keys);
      for (const k of d.taps) await page.keyboard.press(k);
      st = await step(block);
      if (onBlock) await onBlock(st, d, t);
      const ev = await takeEv();
      evs.push(...ev);
      if (cond(st, ev, evs)) break;
    }
    await releaseAll();
    return { st, evs };
  };
  return { E, step, fast, shot, takeEv, drive, setKeys, releaseAll, fps };
}

async function selectMenu(page, name, { maxSteps = 12 } = {}) {
  for (let i = 0; i < maxSteps; i++) {
    const cur = await page.evaluate(() => document.querySelector('.thg-menu .mi.sel .nm')?.textContent || '');
    if (cur === name || cur.startsWith(name)) { await page.keyboard.press('Enter'); return true; }
    await page.keyboard.press('ArrowDown');
    await sleep(30);
  }
  return false;
}

async function rideBike(id, idx) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  const logs = [];
  page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  const S = await session(page);
  const { E } = S;
  const B = { id };
  try {
    await page.goto(`${base}?bike=${id}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__ready === true', { timeout: 90000 });
    if (idx === 0) await E(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('thg.ride')) localStorage.removeItem(k); localStorage.setItem('thg.ride.settings', JSON.stringify({})); });
    await page.mouse.click(700, 120); // first gesture (audio unlock)
    await page.click('#modes button[data-mode=ride]');
    await page.waitForFunction('window.__app.rideActive === true && !!window.__ride', { timeout: 90000 });
    // stub the renderer only AFTER the ride's warm-up frame really rendered: a stubbed warm-up leaves the shadow
    // depth programs + buffer uploads to the first real frame (the 133–240 ms "worst frame" of the fps probe)
    await page.waitForFunction('window.__ride.precompileMs != null', { timeout: 90000 }).catch(() => {});
    await S.fast(true);
    await E(installPage);
    await sleep(300);
    // ── entry menu ──
    const items = await E(() => [...document.querySelectorAll('.thg-menu .mi .nm')].map((n) => n.textContent));
    check(`${id}: entry menu lists the modes`, ['Free Ride', 'Time Trial', 'Stunt Challenge', 'Hill Climb'].every((m) => items.includes(m)), items.join(' | '));
    if (idx === 0) await S.shot(`${id}_00_menu`);
    // laps setting through the Settings screen (keys only)
    const wantLaps = +opt.laps;
    const laps = await E(() => window.__pt.r.settings.laps);
    // the entry board leaves the arrows / Space / Enter to the bike until Tab gives it the keyboard (r2 B1)
    if (!(await E(() => window.__pt.r.menu?._kbNav))) { await page.keyboard.press('Tab'); await sleep(30); }
    if (laps !== wantLaps) {
      await selectMenu(page, 'Settings');
      if (!(await E(() => window.__pt.r.menu?._kbNav))) { await page.keyboard.press('Tab'); await sleep(30); } // (kept since final: menu._show keepNav)
      for (let i = 0; i < 12; i++) { if ((await E(() => document.querySelector('.thg-menu .mi.sel .nm')?.textContent)) === 'Laps (trial, motocross)') break; await page.keyboard.press('ArrowDown'); }
      for (let i = 0; i < 6 && (await E(() => window.__pt.r.settings.laps)) !== wantLaps; i++) await page.keyboard.press((await E(() => window.__pt.r.settings.laps)) > wantLaps ? 'ArrowLeft' : 'ArrowRight');
      await page.keyboard.press('Escape');
    }
    check(`${id}: Settings → time-trial laps = ${wantLaps}`, (await E(() => window.__pt.r.settings.laps)) === wantLaps);
    // ── Time Trial ──
    if ((await E(() => window.__pt.r.menu?.kind === 'entry' && !window.__pt.r.menu._kbNav))) { await page.keyboard.press('Tab'); await sleep(30); }
    await selectMenu(page, 'Time Trial');
    let st = await S.step(1);
    check(`${id}: Time Trial starts with a countdown`, st.mode === 'trial' && st.phase === 'countdown' && !st.menu, JSON.stringify({ mode: st.mode, phase: st.phase, menu: st.menu }));
    st = await S.step(80);
    if (idx === 0) await S.shot(`${id}_01_countdown`);
    // rev on the line like a player
    await page.keyboard.down('KeyW'); st = await S.step(30); await page.keyboard.up('KeyW');
    let guard = 0;
    while (st.phase === 'countdown' && guard++ < 400) st = await S.step(5);
    check(`${id}: GO → running, engine on, in gear`, st.phase === 'running' && st.running && st.gear >= 0, JSON.stringify({ phase: st.phase, running: st.running, gear: st.gear }));
    await S.takeEv();
    // ── ride the lap(s) ──
    const shotsAt = new Set(idx === 0 ? [2, 5, 8] : [4]);
    const camAt = idx === 0 ? 6 : -1;
    const t0 = Date.now();
    const lapRes = await S.drive(60 * 8 * wantLaps, (s, ev) => ev.some((e) => e.type === 'finish'), {
      onBlock: async (s, d, t) => {
        const ev = await E(() => window.__pt.ev.slice(-3));
        void ev;
        if (s.gate !== B._lastGate) {
          B._lastGate = s.gate;
          if (shotsAt.has(s.gate) && s.lap === 1) await S.shot(`${id}_cp${s.gate}_chase`);
          if (s.gate === 3 && s.lap === 1 && opt.fps !== '0') B.fps = await S.fps();
          if (s.gate === camAt && s.lap === 1 && opt.shots) {
            // cycle the cameras with C (helmet, trackside, orbit, back to chase)
            for (const cam of ['helmet', 'trackside', 'orbit']) {
              await page.keyboard.press('KeyC');
              await S.step(cam === 'trackside' ? 40 : 20);
              await S.shot(`${id}_cam_${cam}`);
            }
            await page.keyboard.press('KeyC'); await S.step(2);
          }
        }
      },
    });
    const wall = (Date.now() - t0) / 1000;
    const evs = lapRes.evs;
    const lapsEv = evs.filter((e) => e.type === 'lap');
    const fin = evs.find((e) => e.type === 'finish');
    const cps = evs.filter((e) => e.type === 'checkpoint');
    const crashes = evs.filter((e) => e.type === 'crash');
    const resp = evs.filter((e) => e.type === 'respawn' && e.reason !== 'start');
    const stats = await E(() => ({ ...window.__pt.stats, forced: window.__pt.forced || 0, frames: window.__pt.frames, ms: window.__pt.ms }));
    B.lap = lapsEv.map((l) => l.time);
    B.crashes = crashes.length; B.respawns = resp.length; B.forced = stats.forced;
    B.vmax = stats.vmax * 3.6; B.leanL = stats.leanMin * 57.3; B.leanR = stats.leanMax * 57.3;
    B.air = stats.air; B.maxAir = stats.maxAir; B.surfaces = stats.surfaces; B.kinds = Object.keys(stats.kinds);
    B.msPerFrame = stats.ms / stats.frames; B.wall = wall;
    check(`${id}: completes ${wantLaps} lap(s) of Time Trial`, lapsEv.length >= wantLaps && !!fin, `laps ${B.lap.map((x) => x.toFixed(2)).join(', ')} s; ${cps.length} checkpoints; finish ${!!fin}`);
    const nGates = await E(() => window.__pt.r.track.lapGates.length); // last gate = finish line (a 'lap' event)
    check(`${id}: every checkpoint in order`, cps.length === wantLaps * (nGates - 1) && cps.every((c, i) => c.index === i % (nGates - 1)), `${cps.map((c) => c.index + 1).join(',')} of ${nGates - 1} + finish`);
    check(`${id}: zero forced restarts (no R presses, no rescue respawns)`, B.forced === 0 && resp.filter((r) => r.reason !== 'crash').length === 0, `R ${B.forced}, respawns ${resp.map((r) => r.reason).join(',') || 'none'}`);
    check(`${id}: zero crashes`, B.crashes === 0, crashes.map((c) => `${c.reason}@${c.t}`).join('; ') || 'none');
    check(`${id}: rode left and right turns`, B.leanL < -15 && B.leanR > 15, `lean ${B.leanL.toFixed(0)}° … +${B.leanR.toFixed(0)}°`);
    check(`${id}: jumps (airtime) on the lap`, B.air >= 3, `${B.air} jumps, longest ${B.maxAir.toFixed(2)} s`);
    check(`${id}: crossed water, rode whoops/logs/rocks`, (B.surfaces.water || 0) > 0.2 && ['whoops', 'logs', 'rocks'].every((k) => B.kinds.includes(k)), `water ${(B.surfaces.water || 0).toFixed(1)} s; features ${B.kinds.join(',')}`);
    // results screen
    await S.step(30);
    const res = await E(() => ({ kind: window.__pt.r.menu?.kind, text: document.querySelector('.thg-menu')?.innerText.replace(/\s+/g, ' ').slice(0, 220) }));
    check(`${id}: results screen after the finish`, res.kind === 'results', res.text);
    B.result = res.text;
    B.medal = (await E(() => window.__pt.r.game.result?.medal)) || 'none';
    await S.shot(`${id}_02_results`);

    // ── extras ──
    if (opt.extras === 'all' || (opt.extras === 'first' && idx === 0)) await extras(page, S, id);
    const errs = logs.filter((l) => l.startsWith('[pageerror]') || l.startsWith('[error]'));
    check(`${id}: no page/console errors`, errs.length === 0, errs.slice(0, 4).join(' | '));
  } catch (e) {
    check(`${id}: harness`, false, String(e?.stack || e).slice(0, 800));
  } finally {
    summary.push(B);
    await page.close();
  }
}

async function extras(page, S, id) {
  const { E } = S;
  // results → Free Ride (button "Free ride")
  await selectMenu(page, 'Free ride');
  let st = await S.step(10);
  check(`${id}: results → Free Ride`, st.mode === 'free' && !st.menu, JSON.stringify({ mode: st.mode, menu: st.menu }));
  // ride a little, then force a crash (hard tree hit is hard to script) → auto respawn
  ({ st } = await S.drive(6));
  await S.takeEv();
  const before = await E(() => { const p = window.__pt.r.phys; p._crash ? p._crash('Playtest: forced crash') : (p.crashed = true); return p.crashed; });
  await S.step(20);
  await S.shot(`${id}_03_crash`);
  const crashed = await E(() => window.__pt.r.phys.crashed);
  st = await S.step(110);
  let ev = await S.takeEv();
  const resp = ev.find((e) => e.type === 'respawn');
  const pose = await E(() => { const r = window.__pt.r, p = r.phys, T = r.track; const u = T.uOf(p.pos); return { crashed: p.crashed, lean: p.lean, off: T.pointAt(u).setY(p.pos.y).distanceTo(p.pos), running: r.engine.running }; });
  check(`${id}: crash → automatic respawn on the track`, before && crashed && resp?.reason === 'crash' && !pose.crashed && pose.off < 3 && Math.abs(pose.lean) < 0.2, `respawn ${resp?.reason} after ${resp ? '≈1.5' : '?'} s, ${pose.off.toFixed(2)} m from the centre line, engine ${pose.running ? 'running' : 'off'}`);
  // ride on after the respawn with keys (throttle picks 1st)
  ({ st } = await S.drive(5));
  check(`${id}: rides away after the respawn`, st.v > 5 && !st.crashed, `${(st.v * 3.6).toFixed(0)} km/h, gear ${st.gear}`);
  // R respawn
  await S.takeEv();
  // at speed on the trail a tap only arms R; the 0.35 s hold respawns (r3 N5)
  await page.keyboard.down('KeyR'); st = await S.step(30); await page.keyboard.up('KeyR');
  ev = await S.takeEv();
  check(`${id}: R respawns`, ev.some((e) => e.type === 'respawn' && e.reason === 'manual'), ev.map((e) => e.type + ':' + (e.reason || '')).join(','));

  // ── pause (Esc) in a Time Trial: clock frozen ──
  await page.keyboard.press('Escape');
  await sleep(50);
  st = await S.step(2);
  check(`${id}: Esc opens the pause menu`, st.menu === 'pause', String(st.menu));
  await selectMenu(page, 'Time Trial');
  st = await S.step(200); // countdown over
  ({ st } = await S.drive(3));
  const tA = st.time;
  await page.keyboard.press('Escape');
  await sleep(50);
  st = await S.step(120); // 2 s of frames while paused
  check(`${id}: pause freezes the clock`, st.menu === 'pause' && Math.abs(st.time - tA) < 0.05, `t ${tA} → ${st.time} after 2 s paused`);
  await S.shot(`${id}_04_pause`);
  await page.keyboard.press('Escape');
  await sleep(50);
  st = await S.step(60);
  check(`${id}: Esc resumes, clock runs again`, !st.menu && st.time > tA + 0.9, `t ${st.time}`);

  // ── Settings: assist arcade → sport (applied to the physics + saved), then back ──
  await page.keyboard.press('Escape'); await sleep(50);
  await selectMenu(page, 'Settings'); await sleep(50);
  const first = await E(() => document.querySelector('.thg-menu .mi.sel .nm')?.textContent);
  await page.keyboard.press('ArrowRight'); await sleep(50);
  await S.shot(`${id}_05_settings`);
  st = await S.step(2);
  const cfg = await E(() => { const p = window.__pt.r.phys; return { assist: p.config?.assist, preset: p._assistName, auto: p.autoClutch, saved: JSON.parse(localStorage.getItem('thg.ride.settings') || '{}').assist }; });
  check(`${id}: Settings → assist Sport is applied to the physics and saved`, first === 'Riding assists' && cfg.assist === 'sport' && (cfg.preset == null || cfg.preset === 'sport') && cfg.saved === 'sport' && cfg.auto === true, JSON.stringify(cfg));
  await page.keyboard.press('ArrowLeft'); await sleep(50); st = await S.step(2);
  const cfg2 = await E(() => ({ assist: window.__pt.r.phys.config?.assist, preset: window.__pt.r.phys._assistName }));
  check(`${id}: … and back to Arcade`, cfg2.assist === 'arcade', JSON.stringify(cfg2));
  await page.keyboard.press('Escape'); await sleep(50); // settings → pause
  // ── Stunt Challenge from the pause menu ──
  await selectMenu(page, 'Stunt Challenge');
  st = await S.step(10);
  check(`${id}: Stunt Challenge starts from the pause menu`, st.mode === 'stunt' && !st.menu, JSON.stringify({ mode: st.mode, menu: st.menu }));
  while ((st = await S.step(10)).phase === 'countdown');
  await S.takeEv();
  // wheelie: 1st gear, hold W + I like the controls say
  await page.keyboard.down('KeyW'); await page.keyboard.down('KeyI');
  let maxWh = 0;
  for (let i = 0; i < 40; i++) { // ≈3.3 s: the park's first kicker is ~60 m ahead of the spawn
    st = await S.step(5);
    const w = await E(() => window.__pt.r.phys.wheelieAngle);
    maxWh = Math.max(maxWh, w);
    if (w > 0.75) { await page.keyboard.up('KeyI'); await page.keyboard.down('KeyK'); await S.step(5); await page.keyboard.up('KeyK'); await page.keyboard.down('KeyI'); }
    if (i === 25) await S.shot(`${id}_06_wheelie`);
  }
  await page.keyboard.up('KeyW'); await page.keyboard.up('KeyI');
  await page.keyboard.down('KeyS'); await S.step(90); await page.keyboard.up('KeyS');
  let ev2 = await S.takeEv();
  const tricks = ev2.filter((e) => e.type === 'trick');
  check(`${id}: wheelie (W + I) scores in Stunt Challenge`, tricks.length > 0 && st.score >= 0 && (await E(() => window.__pt.r.game.score)) > 0, `max wheelie ${(maxWh * 57.3).toFixed(0)}°, tricks ${tricks.map((t) => t.text + ' ' + t.sub).join('; ') || 'none'}, crashes ${ev2.filter((e) => e.type === 'crash').map((e) => e.reason).join(',') || 0}`);
  // the park lines: let the autopilot (P) ride them for 40 s, then take over again
  await page.keyboard.press('F8'); // autopilot (P is pause since r3)
  for (let i = 0; i < 24; i++) { st = await S.step(100); if (i === 8) await S.shot(`${id}_07_stunt_air`); }
  await page.keyboard.press('F8'); // autopilot (P is pause since r3)
  ev2 = await S.takeEv();
  const score = await E(() => window.__pt.r.game.score);
  check(`${id}: jump park run scores airtime + combos`, score > 300 && ev2.some((e) => e.type === 'trick'), `score ${score}, tricks ${ev2.filter((e) => e.type === 'trick').length}, respawns ${ev2.filter((e) => e.type === 'respawn').map((e) => e.reason).join(',') || 0}, crashes ${ev2.filter((e) => e.type === 'crash').map((e) => e.reason).join(',') || 0}`);
  // run the clock out → results
  for (let i = 0; i < 100 && st.phase !== 'finished'; i++) st = await S.step(60);
  st = await S.step(20);
  const res = await E(() => ({ kind: window.__pt.r.menu?.kind, text: document.querySelector('.thg-menu')?.innerText.replace(/\s+/g, ' ').slice(0, 200) }));
  check(`${id}: stunt results after 90 s`, res.kind === 'results' && /pts/.test(res.text), res.text);
  await S.shot(`${id}_08_stunt_results`);
}

try {
  for (let i = 0; i < BIKES.length; i++) await rideBike(BIKES[i], i);
} finally {
  await browser.close();
  await server.close();
  release();
}
console.log('\n── summary ──');
console.log('bike      lap(s) s          crashes respawns R  vmax km/h  lean L/R   jumps  medal   ms/frame  real-time fps (GPU, autopilot 3 s)');
for (const b of summary) {
  console.log(`${b.id.padEnd(9)} ${(b.lap || []).map((x) => x.toFixed(2)).join(' / ').padEnd(18)} ${String(b.crashes ?? '?').padEnd(7)} ${String(b.respawns ?? '?').padEnd(8)} ${String(b.forced ?? '?').padEnd(2)} ${(b.vmax ?? 0).toFixed(0).padEnd(10)} ${(b.leanL ?? 0).toFixed(0)}/${(b.leanR ?? 0).toFixed(0)}`.padEnd(88) + ` ${String(b.air ?? '?').padEnd(6)} ${(b.medal || '').padEnd(7)} ${(b.msPerFrame ?? 0).toFixed(2).padEnd(9)} ${b.fps ? `${b.fps.fps} fps, worst frame ${b.fps.worstMs} ms${b.fps.worst ? ` (#${b.fps.worst.frame} @${b.fps.worst.atMs} ms: update ${b.fps.worst.updateMs}, render ${b.fps.worst.renderMs}, heap ${b.fps.worst.heapDeltaMB} MB, +${b.fps.worst.programs} programs)` : ''}, ${b.fps.calls} draw calls, ${(b.fps.tris / 1e6).toFixed(1)} M tris` : '-'}`);
}
fs.writeFileSync(path.join(opt.out, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
