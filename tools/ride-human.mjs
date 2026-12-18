// HUMAN-LIKE ride playtest: drives the real app (real rAF loop, real GPU rendering, real
// keyboard events through puppeteer) the way people actually play — late reactions, keys held
// too long or tapped, overshoot, late braking — and measures how the ride FEELS.
//
//   node tools/ride-human.mjs [--bikes dr650se|all|xr650r,xt600] [--profiles novice,intermediate,pad]
//        [--scenarios all|corner-L-30,jump,...] [--out build/ride-diagnose] [--shots 1|0]
//        [--w 1280] [--h 720] [--seed 1] [--assist easy|normal|sim (= arcade|sport|sim)] [--resume 1]
//   then: node tools/ride-accept.mjs <out>/report.json   (PASS/FAIL table, PLAN §6)
//
// Profiles (the "player"):
//   novice        keyboard only: W/S/Space/A/D, E to shift when it "sounds high", R when stuck.
//                 Never touches clutch / body-position / camera keys. Reacts 200–300 ms late,
//                 holds a steer key until the bike has turned PAST the target (overshoot), looks
//                 only ~0.8 s ahead, brakes late and hard.
//   intermediate  keyboard: taps/pulses A/D in proportion to the heading error (tap length learnt
//                 from the yaw rate the bike actually gave while a key was held), looks ~1.2 s
//                 ahead, brakes earlier, shifts up AND down (E/Q), uses I over logs/jumps.
//                 Reacts 150–250 ms late.
//   pad           gamepad (navigator.getGamepads() is replaced by a virtual standard pad): analog
//                 stick ∝ heading error with a thumb lag, analog triggers. Reacts 150–250 ms late.
//
// Scenarios: menu-start · corner-{L,R}-{30,60,90} · s-bends · hairpin · rocks (uphill rough) ·
//   hill (steep side-path climb) · descent · whoops · jump · offtrack · turnaround · stuck ·
//   crash · gears · cameras · probe (step responses: tap/hold steer, coast-down, throttle, brake) ·
//   loop (full starter loop, 300 s cap) · pad-drift (keyboard rider with a pad connected that drifts 0.12) ·
//   glance-12 / glance-30 (into a trail-edge tree line at 12° / 35 km/h and 30° / 22 km/h, hands off) ·
//   bank (a ~35° bank at 45°, 50 km/h, hands off).
// PLAN §6 metrics added: grab (Δv ≥ 5 km/h within 0.1 s, no brake, no prop contact), camInProp (frames with the
//   camera inside a trunk or a tree crown), pins (throttle > 0.3, < 1 m/s, prop contact, > 0.5 s), shift log
//   (E press → phys.gear change; SoundFrame gear == phys.gear in the same frame; sfx('shift') per shift; SoundFrame
//   fields finite; throttleEff ≤ throttle + blip), exhaust A/B toggle → SoundHub abState, firstThrottleS,
//   camera heading lag (hairpin), contacts (prop 'contact' events).
//
// Measured per scenario (from a per-frame trace recorded inside ride.update):
//   crashes, respawns, R presses, time stuck (throttle held, < 3 km/h), stalls, max lean,
//   path deviation (RMS / max lateral offset, % of time off the trail), speed control (RMS error to
//   the rider's target, min/max), input→response latency (key down → first yaw-rate response /
//   2° heading change / 0.5 m/s² accel / 1 m/s² decel), fps / frame time (p50/p95/p99, hitches),
//   camera stability (camera angular acceleration RMS, bike screen-position jitter), obstacle
//   "bumps" (snags), lateral slide.
// Writes  <out>/report.json, <out>/report.md, <out>/<bike>/<profile>/<scenario>-*.jpg (frames).
// Uses one headless Chrome (acquireChromeSlot + GPU_ARGS), one page per bike.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { bikes: 'dr650se', profiles: 'novice,intermediate', scenarios: 'all', out: 'build/ride-diagnose', shots: '1', w: '1280', h: '720', seed: '1', assist: 'arcade' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
opt.assist = { easy: 'arcade', normal: 'sport' }[opt.assist] || opt.assist;
const ALL_BIKES = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'];
const BIKES = opt.bikes === 'all' ? ALL_BIKES : opt.bikes.split(',');
const PROFILES = opt.profiles.split(',');
const SHOTS = opt.shots !== '0';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(root, opt.out);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = +opt.seed || 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const urand = (a, b) => a + (b - a) * rnd();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const KMH = 1 / 3.6, D = 180 / Math.PI;

// ───────────────────────────── player profiles ─────────────────────────────
const PROFILE = {
  novice: {
    react: [200, 300], look: 0.8, lookMin: 5, steerOn: 0.09, steerOff: -0.035, tap: false,
    aLat: 0.5 * 9.81, aBrake: 7.0, view: 30, band: 2.0, shiftUp: 0.93, shiftDown: 0, useQ: false, useI: false, pad: false,
    stuckR: 4.0, brakeBoth: true,
  },
  intermediate: {
    react: [150, 250], look: 1.2, lookMin: 6, steerOn: 0.045, steerOff: 0.01, tap: true,
    aLat: 0.42 * 9.81, aBrake: 4.5, view: 60, band: 1.0, shiftUp: 0.88, shiftDown: 0.42, useQ: true, useI: true, pad: false,
    stuckR: 6.0, brakeBoth: false,
  },
  pad: {
    react: [150, 250], look: 1.1, lookMin: 6, steerGain: 2.6, thumbLag: 0.12, tap: false,
    aLat: 0.42 * 9.81, aBrake: 5.0, view: 50, band: 1.0, shiftUp: 0.88, shiftDown: 0.42, useQ: true, useI: false, pad: true,
    stuckR: 6.0, brakeBoth: false,
  },
};

// ───────────────────────────── scenarios ─────────────────────────────
// setup: in-page placement spec. dur: seconds of riding. cruise: what the player wants (m/s).
const SCENARIOS = {
  'menu-start': { dur: 14, cruise: 45 * KMH, setup: { kind: 'menu' } },
  'corner-L-30': { dur: 9, cruise: 30 * KMH, setup: { kind: 'corner', sign: 1, kmh: 30 } },
  'corner-R-30': { dur: 9, cruise: 30 * KMH, setup: { kind: 'corner', sign: -1, kmh: 30 } },
  'corner-L-60': { dur: 9, cruise: 60 * KMH, setup: { kind: 'corner', sign: 1, kmh: 60 } },
  'corner-R-60': { dur: 9, cruise: 60 * KMH, setup: { kind: 'corner', sign: -1, kmh: 60 } },
  'corner-L-90': { dur: 9, cruise: 90 * KMH, setup: { kind: 'corner', sign: 1, kmh: 90 } },
  'corner-R-90': { dur: 9, cruise: 90 * KMH, setup: { kind: 'corner', sign: -1, kmh: 90 } },
  's-bends': { dur: 14, cruise: 45 * KMH, setup: { kind: 'sbends', kmh: 40 } },
  hairpin: { dur: 11, cruise: 65 * KMH, setup: { kind: 'hairpin', kmh: 60 } },
  rocks: { dur: 14, cruise: 30 * KMH, setup: { kind: 'section', id: 'rocks', back: 25, kmh: 25 } },
  hill: { dur: 14, cruise: 35 * KMH, setup: { kind: 'hill', kmh: 15 } },
  descent: { dur: 12, cruise: 40 * KMH, setup: { kind: 'section', id: 'descent', back: 0, kmh: 25 } },
  whoops: { dur: 10, cruise: 45 * KMH, setup: { kind: 'feature', type: 'whoops', back: 35, kmh: 40 } },
  jump: { dur: 10, cruise: 50 * KMH, setup: { kind: 'feature', type: 'tabletop', back: 55, kmh: 45 } },
  offtrack: { dur: 16, cruise: 40 * KMH, setup: { kind: 'straight', kmh: 40 }, script: 'offtrack' },
  turnaround: { dur: 20, cruise: 35 * KMH, setup: { kind: 'straight', kmh: 35 }, script: 'turnaround' },
  stuck: { dur: 14, cruise: 15 * KMH, setup: { kind: 'tree', dist: 2.6, kmh: 0 }, script: 'stuck' },
  crash: { dur: 10, cruise: 45 * KMH, setup: { kind: 'tree', dist: 32, kmh: 40 }, script: 'crash' },
  gears: { dur: 13, cruise: 120 * KMH, setup: { kind: 'start-line' }, script: 'gears' },
  cameras: { dur: 24, cruise: 40 * KMH, setup: { kind: 'section', id: 'berms', back: 10, kmh: 35 }, script: 'cameras' },
  probe: { dur: 15, cruise: 50 * KMH, setup: { kind: 'straight', kmh: 50 }, script: 'probe' },
  'pad-drift': { dur: 9, cruise: 60 * KMH, setup: { kind: 'corner', sign: 1, kmh: 60 }, script: 'pad-drift', keyboardOnly: true },
  'glance-12': { dur: 8, cruise: 35 * KMH, setup: { kind: 'treeline', deg: 12, kmh: 35 }, script: 'glance' },
  'glance-30': { dur: 8, cruise: 22 * KMH, setup: { kind: 'treeline', deg: 30, kmh: 22 }, script: 'glance' },
  bank: { dur: 7, cruise: 50 * KMH, setup: { kind: 'bank', deg: 35, approach: 45, kmh: 50 }, script: 'bank' },
  loop: { dur: 300, cruise: 55 * KMH, setup: { kind: 'start-line', rolling: true }, script: 'loop' },
};
const SCEN_LIST = opt.scenarios === 'all' ? Object.keys(SCENARIOS) : opt.scenarios.split(',');

// ───────────────────────────── in-page instrumentation ─────────────────────────────
function installPage() {
  const D = 180 / Math.PI;
  const r = window.__ride;
  if (!r || !r.phys || !r.world) return false;
  if (window.__rh && window.__rh.r === r) return true;
  const RT = r.world.getTrack();
  const H = (window.__rh = { r, RT, rec: false, trace: [], ev: [], keys: new Set(), keyLog: [], route: RT.trail, dir: 1, shotFrames: [] });
  const KB = { KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, Space: 4, KeyA: 8, ArrowLeft: 8, KeyD: 16, ArrowRight: 16, KeyE: 32, KeyQ: 64, KeyR: 128, KeyC: 256, KeyI: 512 };
  H.mask = () => { let m = 0; for (const k of H.keys) m |= KB[k] || 0; return m; };
  const onK = (down) => (e) => {
    const c = e.code;
    if (down) { if (!H.keys.has(c)) H.keyLog.push([performance.now(), c, 1]); H.keys.add(c); }
    else { H.keys.delete(c); H.keyLog.push([performance.now(), c, 0]); }
  };
  window.addEventListener('keydown', onK(true), true);
  window.addEventListener('keyup', onK(false), true);
  // per-frame trace (inside the app's own frame loop)
  const orig = Object.getPrototypeOf(r).update;
  const SURF = ['dirt', 'grass', 'gravel', 'rock', 'mud', 'water', 'sand', 'asphalt'];
  const q = {};
  r.update = function (dt) {
    const t0 = performance.now();
    orig.call(this, dt);
    const cost = performance.now() - t0;
    if (!H.rec) return;
    const p = this.phys, cam = this.viewer.camera, inS = this.input.state, e = this.engine;
    const rt = H.route;
    const hit = rt.nearest(p.pos.x, p.pos.z, q);
    let d = NaN, s = NaN, hw = NaN;
    if (hit) { d = q.d * H.dir; s = q.s; hw = rt === RT.trail ? rt.at(RT.hw, q.s) : RT.hillHW || 2.3; }
    const fw = (H._fw ||= p.pos.clone()).set(0, 0, -1).applyQuaternion(cam.quaternion);
    const nd = (H._nd ||= p.pos.clone()).copy(p.pos).project(cam);
    H.trace.push([
      t0, dt, cost, H.mask(), inS.throttle, inS.frontBrake, inS.lean, p.pos.x, p.pos.y, p.pos.z,
      p.yaw, p.yawRate, p.lean, p.speed, p.forwardSpeed, p.gear, e.rpm, p.crashed ? 1 : 0, p.grounded ? 1 : 0,
      d, s, hw, cam.position.x, cam.position.y, cam.position.z, fw.x, fw.y, fw.z, nd.x, nd.y,
      p.pitch, SURF.indexOf(p.surface), e.running ? 1 : 0, this.timeScale, p.steer, p.lateralSlip || 0, p.drift || 0,
      this.cam?.mode === 'chase' ? 0 : this.cam?.mode === 'helmet' ? 1 : this.cam?.mode === 'trackside' ? 2 : 3,
      inS.rearBrake, p.wheelieAngle || 0, p.overload || 0, p._aCapF || 0, (p.front.contact ? 1 : 0) + (p.rear.contact ? 2 : 0),
      p.contact && p.time - p.contact.t < 0.25 ? 1 : 0, H.camInProp(cam.position), p.reversing ? 1 : 0, H.sndMatch, Math.atan2(-fw.z, fw.x),
    ]);
    H.sndMatch = -1;
  };
  // where the per-frame update time goes (ride.update only; rendering is measured as frame interval)
  H.prof = {};
  const wrapT = (obj, name, label) => {
    if (!obj || typeof obj[name] !== 'function' || obj[name].__rh) return;
    const f = obj[name].bind(obj);
    const w = (...a) => { const t0 = performance.now(); try { return f(...a); } finally { if (H.rec) H.prof[label] = (H.prof[label] || 0) + performance.now() - t0; } };
    w.__rh = true; obj[name] = w;
  };
  wrapT(r, '_step', 'step(input+physics+game)'); wrapT(r.phys, 'step', 'physics'); wrapT(r, '_apply', 'apply(pose+rider)'); wrapT(r.rider, 'update', 'rider');
  wrapT(r.model, 'pose', 'model.pose(bike rig)'); wrapT(r.model, 'onPose', 'model.onPose(bike anim)');
  wrapT(r.effects, 'update', 'effects'); wrapT(r.world, 'update', 'world'); wrapT(r.cam, 'update', 'camera'); wrapT(r.hud, 'update', 'hud'); wrapT(r.sound, 'update', 'sound');
  wrapT(r.viewer, 'render', 'render(viewer)');
  // physics + game events
  const hookPhys = () => {
    const p = r.phys;
    if (p.__rhHooked) return;
    p.__rhHooked = true;
    const pe = p._event.bind(p);
    p._event = (ev, a) => { if (H.rec) H.ev.push({ t: performance.now(), src: 'phys', type: ev.type, reason: ev.reason, kind: ev.kind, gear: ev.gear, from: ev.from, cutMs: ev.cutMs, vn: ev.vn, soft: ev.soft, speedKept: ev.speedKept, impact: ev.impact != null ? +(+ev.impact).toFixed(2) : undefined, speed: ev.speed != null ? +(+ev.speed).toFixed(2) : undefined }); return pe(ev, a); };
  };
  hookPhys();
  // camera inside a prop: trunk circle (+0.1 m) or a tree crown (0.55 × crown radius, 1 m above the ground and up).
  // A crown only counts while the world's view cut is OFF: with it on, every tree fragment within 1.4 m of the
  // lens and inside the lens→rider cone is dissolved (world.js VIEW_CUT_GLSL), so a lens inside a crown sees
  // through it. Trunks always count (the trunk cast must keep the lens out of the bark).
  H.camInProp = (c) => {
    const W = r.world;
    for (const o of W.obstacles) if (o.kind === 'tree' && Math.abs(o.x - c.x) < 1.5 && Math.abs(o.z - c.z) < 1.5 && Math.hypot(o.x - c.x, o.z - c.z) < o.r + 0.1) return 1;
    const g = W.viewCut ? null : W._treeGrid;
    if (g) {
      const cx = Math.floor(c.x / 12), cz = Math.floor(c.z / 12), gy = W.height(c.x, c.z);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const list = g.get((cx + i) * 73856093 ^ (cz + j) * 19349663);
        if (list) for (const tr of list) { const R = tr.r * 0.55; if ((tr.x - c.x) ** 2 + (tr.z - c.z) ** 2 < R * R && c.y - gy > 1.0) return 2; }
      }
    }
    return 0;
  };
  // SoundFrame checks (A-G1/G4): same-frame gear match, finite fields, throttleEff ≤ throttle + blip; sfx('shift') count
  H.snd = { frames: 0, gearMismatch: 0, nonFinite: 0, effOver: 0, sfxShift: 0, sfx: {} };
  H.sndMatch = -1;
  if (r.sound && !r.sound.__rhWrapped) {
    const su = r.sound.update.bind(r.sound), sx = r.sound.sfx?.bind(r.sound);
    r.sound.__rhWrapped = true;
    r.sound.update = (f) => {
      if (H.rec && f && !r.paused) {
        H.snd.frames++;
        const ok = f.gear === r.phys.gear;
        H.sndMatch = ok ? 1 : 0;
        if (!ok) H.snd.gearMismatch++;
        for (const k of ['rpm', 'throttle', 'throttleEff', 'load', 'speed', 'clutch', 'timeScale', 'wheelspin', 'lean', 'scrape', 'landing', 'waterDepth']) if (f[k] != null && !Number.isFinite(+f[k])) { H.snd.nonFinite++; break; }
        if (f.throttleEff > f.throttle + 0.02 && !(r.phys._blipT > 0) && !(r.engine._blipT > 0) && f.gear !== 0 && !(f.clutch > 0.5)) H.snd.effOver++;
      }
      return su(f);
    };
    if (sx) r.sound.sfx = (name, st) => { if (H.rec) { H.snd.sfx[name] = (H.snd.sfx[name] || 0) + 1; if (name === 'shift') H.snd.sfxShift++; } return sx(name, st); };
  }
  const ge = r.game.emit.bind(r.game);
  r.game.emit = (type, data = {}) => { if (H.rec && ['respawn', 'crash', 'wrongWay', 'popup'].includes(type)) H.ev.push({ t: performance.now(), src: 'game', type, reason: data.reason, text: data.text }); return ge(type, data); };
  const eng = r.engine;
  // ── placement helpers ──
  const t = RT.trail;
  const busy = (a, b) => RT.features.some((F) => {
    if (F.type === 'start') return false;
    // overlap of [a,b] with [F.s0, F.s0+len] on the loop
    const x = t.wrapS(F.s0 - a);
    return x < b - a || t.wrapS(a - F.s0) < F.len;
  });
  const kAvg = (a, b) => { let k = 0, n = 0; for (let s = a; s <= b; s += 1) { k += t.at(t.kappa, s); n++; } return k / n; };
  const kMaxAbs = (a, b) => { let m = 0; for (let s = a; s <= b; s += 1) m = Math.max(m, Math.abs(t.at(t.kappa, s))); return m; };
  // curvature segments of the loop (same sign, |k| > 1/250): {sg, s0, s1, turn, Rmean, Rmin, before}
  H.segments = () => {
    if (H._segs) return H._segs;
    const segs = []; let cur = null;
    for (let s = 0; s < t.length; s += 1) {
      const k = t.at(t.kappa, s), sg = Math.abs(k) > 1 / 250 ? Math.sign(k) : 0;
      if (cur && sg === cur.sg) { cur.s1 = s; cur.sum += k; cur.max = Math.max(cur.max, Math.abs(k)); }
      else { if (cur && cur.sg) segs.push(cur); cur = { sg, s0: s, s1: s, sum: k, max: Math.abs(k) }; }
    }
    if (cur && cur.sg) segs.push(cur);
    segs.forEach((S, i) => { const prev = segs[(i - 1 + segs.length) % segs.length]; S.before = t.wrapS(S.s0 - prev.s1); S.turn = Math.abs(S.sum); S.Rmean = (S.s1 - S.s0 + 1) / S.turn; S.Rmin = 1 / S.max; });
    return (H._segs = segs);
  };
  const jumpy = (a, b) => RT.features.filter((F) => F.type !== 'start' && (t.wrapS(F.s0 - a) < b - a || t.wrapS(a - F.s0) < F.len)).reduce((m, F) => m + (['tabletop', 'double', 'stepup', 'whoops', 'logs'].includes(F.kind || F.type) ? 1 : 0.3), 0);
  H.findCorner = (sign, kmh) => {
    const Rw = kmh <= 35 ? 30 : kmh <= 65 ? 70 : 130;
    const runup = Math.max(30, (kmh / 3.6) * 3);
    let best = null;
    for (const S of H.segments()) {
      if (S.sg !== sign || S.turn < 0.5) continue;
      const score = Math.abs(Math.log(S.Rmean / Rw)) + 0.8 * jumpy(S.s0 - runup, S.s1) + 0.01 * Math.max(0, 40 - S.before);
      if (!best || score < best.score) best = { s: S.s0, s1: S.s1, score, R: S.Rmean, Rmin: S.Rmin, runup, pre: S.before, turnDeg: S.turn * 57.3 };
    }
    return best;
  };
  H.findHairpin = () => {
    let best = null;
    for (let s = 0; s < t.length; s += 2) {
      const k = Math.abs(kAvg(s, s + 10));
      const pre = kMaxAbs(s - 60, s - 8);
      if (busy(s - 60, s + 20)) continue;
      const score = k - pre * 0.5;
      if (!best || score > best.score) best = { s, score, R: 1 / k, runup: 60, pre: pre ? 1 / pre : Infinity };
    }
    return best;
  };
  H.findSBends = () => {
    const segs = H.segments(); let best = null;
    for (let i = 0; i < segs.length; i++) {
      const a = segs[i], b = segs[(i + 1) % segs.length];
      if (a.sg === b.sg || a.turn < 0.7 || b.turn < 0.7 || t.wrapS(b.s0 - a.s1) > 15) continue;
      const score = Math.abs(Math.log(a.Rmean / 50)) + Math.abs(Math.log(b.Rmean / 50)) + 0.8 * jumpy(a.s0 - 15, b.s1);
      if (!best || score < best.score) best = { s: a.s0, score, R1: +a.Rmean.toFixed(0), R2: +b.Rmean.toFixed(0), flips: 1 };
    }
    return best;
  };
  H.findStraight = (len = 160) => {
    let best = null;
    for (let s = 0; s < t.length; s += 4) {
      if (busy(s, s + len)) continue;
      const m = kMaxAbs(s, s + len);
      if (!best || m < best.m) best = { s, m, R: m ? 1 / m : Infinity };
    }
    return best;
  };
  H.findTree = (dist) => {
    // a tree (or rock) 3–14 m off the trail edge, with open ground towards the trail
    let best = null;
    for (const o of r.world.obstacles) {
      if (o.kind !== 'tree') continue;
      const nq = t.nearest(o.x, o.z, {});
      if (!nq) continue;
      const hw = t.at(RT.hw, nq.s), off = Math.abs(nq.d) - hw;
      if (off < 3 || off > 14) continue;
      // approach from the trail side: start point = tree + (dist) towards the trail centre & back along the trail
      const p = t.sample(nq.s);
      const rx = Math.sin(p.heading), rz = Math.cos(p.heading); // right of travel
      const sideSign = Math.sign(nq.d); // + = tree is right of the trail
      // approach direction: diagonal from the trail towards the tree
      let ax = Math.cos(p.heading) * 0.6 + rx * sideSign * 0.8, az = -Math.sin(p.heading) * 0.6 + rz * sideSign * 0.8;
      const al = Math.hypot(ax, az); ax /= al; az /= al;
      const sx = o.x - ax * dist, sz = o.z - az * dist;
      // path must be clear of other obstacles until the tree
      let clear = true;
      for (let k = 0.5; k < dist - o.r - 0.6; k += 0.5) { const hit = r.world.collide(sx + ax * k, sz + az * k, 0.5); if (hit) { clear = false; break; } }
      if (!clear) continue;
      const hs = r.world.height(sx, sz), ht = r.world.height(o.x, o.z);
      const score = Math.abs(ht - hs) + Math.abs(off - 6) * 0.1;
      if (!best || score < best.score) best = { score, tree: { x: o.x, z: o.z, r: o.r }, start: { x: sx, z: sz }, heading: Math.atan2(-az, ax), s: nq.s };
    }
    return best;
  };
  // a line of ≥ 2 trunks along one trail edge (0.3–4.5 m outside the edge) within 15 m, on a straight bit
  H.findTreeLine = (deg = 12) => {
    const cand = [];
    for (const o of r.world.obstacles) {
      if (o.kind !== 'tree') continue;
      const nq = t.nearest(o.x, o.z, {});
      if (!nq) continue;
      const hw = t.at(RT.hw, nq.s), off = Math.abs(nq.d) - hw;
      if (off < 0.3 || off > 4.5) continue;
      cand.push({ s: nq.s, side: Math.sign(nq.d), d: Math.abs(nq.d), o });
    }
    cand.sort((a, b) => a.s - b.s);
    let best = null;
    for (const c of cand) {
      const grp = cand.filter((x) => x.side === c.side && x.s >= c.s && x.s < c.s + 15);
      if (grp.length < 2 || busy(c.s - 30, c.s + 10)) continue;
      // the hands-off approach line: from 1 m across the centre line, at `deg` to the trail, aimed so the bike's
      // centre passes 0.3 m outside this trunk's bark (a glance, not a head-on hit); nothing hard (no other trunk,
      // rock…) may be within 0.45 m of the line before it (r1: the 30° line crossed a rock 7 m out → head-on)
      let line = null;
      {
        // the angle is measured against the trail AT the trunk (a curving trail would bend a chord-based line)
        const a = deg / D, P = t.sample(c.s);
        const hLat = c.side * (c.d - (c.o.r + 0.3)), lat0 = -c.side * 1.0;
        const hx = P.x + Math.sin(P.heading) * hLat, hz = P.z + Math.cos(P.heading) * hLat;
        const hd = P.heading - c.side * a, dx = Math.cos(hd), dz = -Math.sin(hd);
        const L = Math.min(40, Math.abs(hLat - lat0) / Math.sin(a));
        const sx = hx - dx * L, sz = hz - dz * L;
        const sq = t.nearest(sx, sz, {});
        if (!sq || Math.abs(sq.d) > t.at(RT.hw, sq.s) + 1.5) continue; // start on the trail or its verge (a 12° line is ~30 m long)
        let blocked = false;
        for (let k = 0.5; k < L - 0.3 && !blocked; k += 0.25) for (const h of r.world.queryProps(sx + dx * k, sz + dz * k, 0.45, [])) {
          if (h.soft || h.id === c.o.id) continue;
          blocked = true; break;
        }
        if (blocked) continue;
        const heading = Math.atan2(-dz, dx);
        line = { start: { x: sx, z: sz }, heading, deg: +(Math.abs(Math.atan2(Math.sin(heading - P.heading), Math.cos(heading - P.heading))) * D).toFixed(1), target: { x: c.o.x, z: c.o.z, r: c.o.r } };
      }
      const k = kMaxAbs(c.s - 45, c.s + 15);
      const score = k * 100 - grp.length * 0.3;
      if (!best || score < best.score) best = { score, s: c.s, side: c.side, d: grp.reduce((m, x) => m + x.d, 0) / grp.length, n: grp.length, trees: grp.map((x) => ({ x: x.o.x, z: x.o.z, r: x.o.r })), line };
    }
    return best;
  };
  // a steep bank (≈ deg) rising away from the trail within 2–10 m of its edge; approach from the trail at `approach`°
  H.findBank = (deg, approach) => {
    const e = 0.75, W = r.world;
    let best = null;
    for (let s = 0; s < t.length; s += 3) {
      const P = t.sample(s), hw = t.at(RT.hw, s);
      const rx = Math.sin(P.heading), rz = Math.cos(P.heading);
      for (const side of [-1, 1]) for (let off = hw + 1.5; off < hw + 10; off += 1) {
        const x = P.x + rx * side * off, z = P.z + rz * side * off;
        const gx = (W.height(x + e, z) - W.height(x - e, z)) / (2 * e), gz = (W.height(x, z + e) - W.height(x, z - e)) / (2 * e);
        const gl = Math.hypot(gx, gz), ang = Math.atan(gl) * D;
        if (Math.abs(ang - deg) > 9) continue; // the score prefers the closest slope (the r1 world has no 31–39° bank by the trail)
        const ux = gx / gl, uz = gz / gl; // uphill
        if (ux * rx * side + uz * rz * side < 0.75) continue; // rises away from the trail
        // approach direction: uphill rotated by `approach` towards the trail's forward direction
        const fx = Math.cos(P.heading), fz = -Math.sin(P.heading);
        const a = approach / D;
        let best2 = null;
        for (const sg of [-1, 1]) {
          const c = Math.cos(sg * a), sn = Math.sin(sg * a);
          const dx = ux * c - uz * sn, dz = ux * sn + uz * c;
          if (!best2 || dx * fx + dz * fz > best2.f) best2 = { dx, dz, f: dx * fx + dz * fz };
        }
        const dist = off / Math.max(0.35, Math.abs(best2.dx * rx + best2.dz * rz)), sx = x - best2.dx * dist, sz = z - best2.dz * dist;
        const nq = t.nearest(sx, sz, {});
        if (!nq || Math.abs(nq.d) > t.at(RT.hw, nq.s) - 0.5) continue;
        let clear = true;
        for (let k = 0.5; k < dist; k += 0.5) if (W.collide(sx + best2.dx * k, sz + best2.dz * k, 0.6)) { clear = false; break; }
        if (!clear) continue;
        const score = Math.abs(ang - deg) + Math.abs(W.height(sx, sz) - W.height(x, z) + Math.tan(deg / D) * 0) * 0.02;
        if (!best || score < best.score) best = { score, s, slopeDeg: +ang.toFixed(1), at: { x, z }, start: { x: sx, z: sz }, heading: Math.atan2(-best2.dz, best2.dx) };
      }
    }
    return best;
  };
  H.place = ({ x, z, heading, speed = 0, gear = null }) => {
    const p = r.phys;
    const pos = p.pos.clone().set(x, r.world.height(x, z), z);
    r._placeBike({ position: pos, heading, speed }, 'scenario');
    if (gear) {
      p.setGear(gear);
      const w = p.rear.omega;
      const om = p.ratioFor(gear) * w;
      eng.omega = Math.max(om, eng.omega); eng.rpm = (eng.omega * 30) / Math.PI;
      r._autoFirst = false;
    }
    if (!eng.running && !eng.starting) eng.start();
    r.cam?.snap();
    H.keys.clear();
    return { x, z, heading };
  };
  H.gearFor = (v) => {
    const p = r.phys;
    const red = eng.redlineRpm;
    for (let g = 1; g <= p.tr.gears; g++) { const rpm = (p.ratioFor(g) * (v / p.rear.r) * 30) / Math.PI; if (rpm < red * 0.72) return g; }
    return p.tr.gears;
  };
  H.setup = (S) => {
    const p = r.phys;
    H.route = t; H.dir = 1;
    const at = (s, lat = 0) => { const P = t.sample(s); return { x: P.x + Math.sin(P.heading) * lat, z: P.z + Math.cos(P.heading) * lat, heading: P.heading }; };
    const v = (S.kmh || 0) / 3.6;
    const gear = v > 0.5 ? H.gearFor(v) : null;
    let info = {};
    if (S.kind === 'corner') {
      const c = H.findCorner(S.sign, S.kmh);
      info = { cornerS: c.s, cornerLen: c.s1 - c.s, R: +c.R.toFixed(1), Rmin: +c.Rmin.toFixed(1), runup: c.runup, turnDeg: +c.turnDeg.toFixed(0), straightBefore: +c.pre.toFixed(0) };
      H.place({ ...at(c.s - c.runup), speed: v, gear });
    } else if (S.kind === 'hairpin') {
      const c = H.findHairpin();
      info = { cornerS: c.s, R: +c.R.toFixed(1), runup: c.runup };
      H.place({ ...at(c.s - c.runup), speed: v, gear });
    } else if (S.kind === 'sbends') {
      const c = H.findSBends();
      info = { s: c.s, R1: c.R1, R2: c.R2 };
      H.place({ ...at(c.s - 15), speed: v, gear });
    } else if (S.kind === 'section') {
      const sec = RT.sections.find((x) => x.id === S.id);
      info = { section: sec.name, s: sec.s0 };
      H.place({ ...at(sec.s0 - (S.back || 0)), speed: v, gear });
    } else if (S.kind === 'feature') {
      const F = RT.features.find((x) => x.type === S.type || x.kind === S.type);
      info = { feature: F.kind || F.type, s: F.s0, len: F.len, vmax: F.vmax };
      H.place({ ...at(F.s0 - S.back), speed: v, gear });
    } else if (S.kind === 'hill') {
      const hc = RT.hillClimb;
      H.route = RT.hill;
      info = { rise: +hc.rise.toFixed(1), length: +hc.length.toFixed(0) };
      H.place({ x: hc.start.position.x, z: hc.start.position.z, heading: hc.start.heading, speed: v, gear });
    } else if (S.kind === 'straight') {
      const c = H.findStraight(160);
      info = { s: c.s, minR: +c.R.toFixed(0) };
      H.place({ ...at(c.s), speed: v, gear });
    } else if (S.kind === 'tree') {
      const c = H.findTree(S.dist);
      if (!c) return { error: 'no tree' };
      info = { tree: c.tree, s: c.s };
      H.place({ x: c.start.x, z: c.start.z, heading: c.heading, speed: v, gear });
      H.tree = c.tree;
    } else if (S.kind === 'treeline') {
      const c = H.findTreeLine(S.deg);
      if (!c) return { error: 'no tree line' };
      info = { s: c.s, side: c.side, lineD: +c.d.toFixed(2), trees: c.n, deg: S.deg, lineDeg: c.line.deg, target: c.line.target };
      H.place({ x: c.line.start.x, z: c.line.start.z, heading: c.line.heading, speed: v, gear });
      H.tree = null;
    } else if (S.kind === 'bank') {
      const c = H.findBank(S.deg, S.approach);
      if (!c) return { error: 'no bank' };
      info = { s: c.s, slopeDeg: c.slopeDeg, at: c.at };
      H.place({ x: c.start.x, z: c.start.z, heading: c.heading, speed: v, gear });
    } else if (S.kind === 'start-line') {
      const st = RT.start || r.track.start;
      const P = t.nearest(st.position.x, st.position.z, {});
      H.place({ ...at(P.s), speed: 0 });
      p.setGear(0);
      info = { s: P.s, trailLen: +t.length.toFixed(1) };
    }
    return info;
  };
  // ── perception for the player (Node side) ──
  H.sense = (dists) => {
    const p = r.phys, rt = H.route;
    let qq = rt.nearest(p.pos.x, p.pos.z, {});
    if (!qq) { const g = rt.nearestGlobal(p.pos.x, p.pos.z); qq = { s: g.s, d: 99, dist: g.dist ?? 99 }; }
    const pts = dists.map((dd) => { const P = rt.sample(qq.s + dd * H.dir); return [P.x, P.z, P.heading + (H.dir < 0 ? Math.PI : 0), P.kappa * H.dir]; });
    const hw = rt === RT.trail ? rt.at(RT.hw, qq.s) : RT.hillHW || 2.3;
    const feats = [];
    if (rt === RT.trail) for (const F of RT.features) { if (F.type === 'start') continue; const a = t.wrapS(F.s0 - qq.s); if (a < 70) feats.push([F.type, +a.toFixed(1), F.len, F.vmax || 0]); }
    return {
      now: performance.now(), x: p.pos.x, z: p.pos.z, yaw: p.yaw, yawRate: p.yawRate, lean: p.lean, v: p.speed, fwd: p.forwardSpeed,
      gear: p.gear, gears: p.tr.gears, rpm: eng.rpm, red: eng.redlineRpm, running: eng.running, crashed: p.crashed, grounded: p.grounded,
      s: qq.s, d: qq.d * H.dir, hw, pts, feats, menu: r.menu?.open ? r.menu.kind : null, mode: r.game.mode, cam: r.cam.mode,
      shiftT: p._shiftT || 0, wheelie: p.wheelieAngle || 0, tree: H.tree || null,
    };
  };
  H.start = () => { H.prof = {}; H.trace = []; H.ev = []; H.keyLog = []; H.shotFrames = []; H.snd = { frames: 0, gearMismatch: 0, nonFinite: 0, effOver: 0, sfxShift: 0, sfx: {} }; H.stalls0 = r.stalls || 0; H.rec = true; hookPhys(); };
  H.stop = () => { H.rec = false; return { prof: H.prof, trace: H.trace, ev: H.ev, keyLog: H.keyLog, shotFrames: H.shotFrames, respawns: r.game.respawns, crashes: r.game.crashes, snd: H.snd, stalls: (r.stalls || 0) - (H.stalls0 || 0), firstThrottleS: r.firstThrottleS, gearbox: r.gearbox, assist: r.phys.assist, lastRespawn: r.lastRespawn || null }; };
  // exhaust A/B: press Y, see whether SoundHub's abState flips (null when no A/B slots are configured)
  H.abTest = async () => {
    const s = r.sound;
    if (!s?.abState) return { available: false };
    const a0 = JSON.stringify(s.abState());
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY', key: 'y', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyY', key: 'y', bubbles: true }));
    await new Promise((res) => setTimeout(res, 120));
    const a1 = JSON.stringify(s.abState());
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY', key: 'y', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyY', key: 'y', bubbles: true }));
    await new Promise((res) => setTimeout(res, 120));
    return { available: true, before: a0, after: a1, changed: a0 !== a1, back: JSON.stringify(s.abState()) === a0 };
  };
  // virtual gamepad
  H.pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), connected: false, mapping: 'standard', id: 'virtual pad', index: 0, timestamp: 0 };
  const realGet = navigator.getGamepads?.bind(navigator);
  navigator.getGamepads = () => (H.pad.connected ? [H.pad] : realGet ? realGet() : []);
  H.setPad = (o) => {
    H.pad.connected = true; H.pad.timestamp = performance.now();
    if (o.lean != null) H.pad.axes[0] = o.lean;
    if (o.rt != null) H.pad.buttons[7] = { pressed: o.rt > 0.1, value: o.rt };
    if (o.lt != null) H.pad.buttons[6] = { pressed: o.lt > 0.1, value: o.lt };
    if (o.a != null) H.pad.buttons[1] = { pressed: !!o.a, value: o.a ? 1 : 0 }; // rear brake = B (button 1)
    if (o.drift != null) H.pad.axes[0] = o.drift;
    if (o.rb != null) H.pad.buttons[5] = { pressed: !!o.rb, value: o.rb ? 1 : 0 };
    if (o.lb != null) H.pad.buttons[4] = { pressed: !!o.lb, value: o.lb ? 1 : 0 };
    if (o.back != null) H.pad.buttons[8] = { pressed: !!o.back, value: o.back ? 1 : 0 };
  };
  H.padOff = () => { H.pad.connected = false; r.input.usingGamepad = false; };
  return true;
}

// ───────────────────────────── the player (Node side) ─────────────────────────────
const LOOK = [2, 4, 6, 8, 10, 13, 16, 20, 25, 30, 36, 43, 50, 60, 70, 85];
class Player {
  constructor(page, prof, scen) {
    this.page = page; this.P = PROFILE[prof]; this.prof = prof; this.scen = scen;
    this.held = new Set();          // keys physically down
    this.pending = new Map();       // key → {val, at}
    this.taps = [];                 // [{key, at, release}]
    this.t0 = Date.now();
    this.offset = 0;                // lateral target offset (m, + right)
    this.dirFlip = false;
    this.cruise = scen.cruise;
    this.manual = null;             // scripted override {keys, until}
    this.stuckT = 0; this.rCount = 0; this.recovery = null;
    this.padLean = 0; this.padHist = [];
    this.lastShift = 0;
    this.steerState = 0;            // novice latch
    this.rateEst = 0.45;            // intermediate: learnt full-key yaw rate (rad/s) — sizes the taps
    this.notes = [];
  }
  now() { return (Date.now() - this.t0) / 1000; }
  delay() { return urand(this.P.react[0], this.P.react[1]) / 1000; }
  async key(k, down) {
    if (down && !this.held.has(k)) { this.held.add(k); await this.page.keyboard.down(k); }
    else if (!down && this.held.has(k)) { this.held.delete(k); await this.page.keyboard.up(k); }
  }
  async tap(k, holdMs = 90) { await this.key(k, true); await sleep(holdMs); await this.key(k, false); }
  async releaseAll() { for (const k of [...this.held]) await this.key(k, false); this.pending.clear(); this.taps = []; }
  /** want: {KeyW:0/1,...}; applies each change after a reaction delay (committed once decided). */
  async apply(want, now) {
    for (const [k, v] of Object.entries(want)) {
      const cur = this.held.has(k) ? 1 : 0;
      const pend = this.pending.get(k);
      if (v !== cur) { if (!pend || pend.val !== v) this.pending.set(k, { val: v, at: now + this.delay() }); }
      else if (pend && pend.val !== v) this.pending.delete(k); // changed its mind before acting: keep as is
    }
    for (const [k, pnd] of [...this.pending]) if (now >= pnd.at) { await this.key(k, !!pnd.val); this.pending.delete(k); }
    for (const tp of [...this.taps]) {
      if (!tp.down && now >= tp.at) { await this.key(tp.key, true); tp.down = true; }
      if (tp.down && now >= tp.at + tp.hold) { await this.key(tp.key, false); this.taps.splice(this.taps.indexOf(tp), 1); }
    }
  }
  scheduleTap(key, now, hold = 0.09) { if (!this.taps.some((t) => t.key === key)) this.taps.push({ key, at: now + this.delay(), hold }); }

  /** Decide keys from what the player sees. Returns {want, padOut} */
  decide(S, now) {
    const P = this.P;
    const want = { KeyW: 0, KeyS: 0, Space: 0, KeyA: 0, KeyD: 0 };
    if (P.useI) want.KeyI = 0;
    if (S.crashed || S.menu) return { want, pad: { lean: 0, rt: 0, lt: 0, a: 0 } };
    const v = Math.max(0, S.fwd);
    // ── target point (lookahead along the route, plus the scripted lateral offset) ──
    const L = Math.max(P.lookMin, v * P.look);
    const pick = (dist) => { let i = 0; while (i < LOOK.length - 1 && LOOK[i + 1] <= dist) i++; return S.pts[i]; };
    let tx, tz;
    if (this.target) { tx = this.target.x; tz = this.target.z; }
    else {
      const [px, pz, ph] = pick(L);
      tx = px + Math.sin(ph) * this.offset; tz = pz + Math.cos(ph) * this.offset;
    }
    const alpha = wrapPi(Math.atan2(-(tz - S.z), tx - S.x) - S.yaw); // + = target is to the LEFT
    this.alpha = alpha;
    // ── steering ──
    let padLean = 0;
    if (P.pad) {
      padLean = clamp(-alpha * P.steerGain, -1, 1);
    } else if (!P.tap) {
      // novice: latch a direction when the error is big, hold it until the bike has turned past the target
      if (this.steerState === 0 && Math.abs(alpha) > P.steerOn) this.steerState = Math.sign(alpha);
      else if (this.steerState !== 0 && this.steerState * alpha < P.steerOff) this.steerState = 0;
      if (this.steerState > 0) want.KeyA = 1; else if (this.steerState < 0) want.KeyD = 1;
    } else {
      // intermediate: pulses ∝ error (tap for small corrections, hold for a real bend); the tap length
      // is learnt like a person does it: from how fast the bike actually turned while a key was held
      const steering = this.held.has('KeyA') || this.held.has('KeyD');
      if (steering && v > 3) this.rateEst += (clamp(Math.abs(S.yawRate || 0), 0.2, 1.4) - this.rateEst) * 0.04;
      if (Math.abs(alpha) > P.steerOn && !this.taps.some((t) => t.key === 'KeyA' || t.key === 'KeyD')) {
        const k = alpha > 0 ? 'KeyA' : 'KeyD';
        const hold = clamp((Math.abs(alpha) / Math.max(0.3, this.rateEst)) * 0.9, 0.08, 0.7);
        if (Math.abs(alpha) > 0.35) want[k] = 1; else this.scheduleTap(k, now, hold);
      }
      for (const t of this.taps) if (t.key === 'KeyA' || t.key === 'KeyD') delete want[t.key];
    }
    // ── speed plan: cruise, corners within view, features ──
    let vT = this.cruise;
    let vAllowedMin = Infinity;
    for (let i = 0; i < LOOK.length; i++) {
      const dd = LOOK[i];
      if (dd > P.view) break;
      const k = Math.abs(S.pts[i][3]);
      if (k < 1e-3) continue;
      const vc = Math.sqrt(P.aLat / k);
      const va = Math.sqrt(vc * vc + 2 * P.aBrake * Math.max(0, dd - v * 0.3));
      vAllowedMin = Math.min(vAllowedMin, va);
    }
    for (const [type, ahead, , vmax] of S.feats) if (vmax && ahead < P.view) vAllowedMin = Math.min(vAllowedMin, Math.sqrt(vmax * vmax + 2 * P.aBrake * Math.max(0, ahead - 3)) + (this.prof === 'novice' ? 3 : 0));
    if (Math.abs(alpha) > 0.7) vT = Math.min(vT, 5); // way off: slow down and point it back
    const vGoal = Math.min(vT, vAllowedMin);
    this.vGoal = vGoal;
    if (v < vGoal - P.band) want.KeyW = 1;
    else if (v < vGoal + P.band && this.held.has('KeyW')) want.KeyW = 1; // hysteresis: keep holding
    if (v > vGoal + P.band + 1.5) { want.KeyW = 0; want.KeyS = 1; if (P.brakeBoth || v > vGoal + 6) want.Space = 1; }
    // body English over jumps / logs (intermediate)
    if (P.useI && S.feats.some(([type, a]) => (type === 'logs' || type === 'tabletop') && a < 6)) want.KeyI = 1;
    const pad = { lean: padLean, rt: want.KeyW ? clamp((vGoal - v) / 4, 0.35, 1) : 0, lt: want.KeyS ? 0.8 : 0, a: want.Space };
    return { want, pad, alpha, vGoal };
  }

  /** Gear decisions (taps). */
  gears(S, now) {
    const P = this.P;
    if (S.crashed || !S.running || now - this.lastShift < 0.6 || S.shiftT > 0) return;
    if (S.gear === 0 && this.held.has('KeyW')) { this.scheduleTap('KeyE', now); this.lastShift = now; return; }
    if (!S.grounded) return;
    if (S.rpm > S.red * P.shiftUp && S.gear < S.gears && this.held.has('KeyW')) { this.scheduleTap('KeyE', now); this.lastShift = now; return; }
    if (P.useQ && S.gear > 1 && S.rpm < S.red * P.shiftDown) { this.scheduleTap('KeyQ', now); this.lastShift = now; }
  }
}

// ───────────────────────────── analysis ─────────────────────────────
const F = { t: 0, dt: 1, cost: 2, keys: 3, thr: 4, fb: 5, leanIn: 6, x: 7, y: 8, z: 9, yaw: 10, yawRate: 11, lean: 12, v: 13, fwd: 14, gear: 15, rpm: 16, crashed: 17, grounded: 18, d: 19, s: 20, hw: 21, cx: 22, cy: 23, cz: 24, fx: 25, fy: 26, fz: 27, nx: 28, ny: 29, pitch: 30, surf: 31, running: 32, ts: 33, steer: 34, slide: 35, drift: 36, cam: 37, rb: 38, wa: 39, overload: 40, aCap: 41, contacts: 42, contact: 43, camIn: 44, rev: 45, sndMatch: 46, camYaw: 47 };
const pct = (arr, p) => { if (!arr.length) return NaN; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const r2 = (x, n = 2) => (Number.isFinite(x) ? +x.toFixed(n) : null);

/** stuck scenario: the bike touched the prop and got going again (> 1.5 m/s) with no R and no respawn. */
function freedByItself(raw, a) {
  if ((a.rPresses || 0) > 0 || (a.respawns || []).length) return false;
  const T = raw.trace;
  const i0 = T.findIndex((r) => r[F.contact] > 0);
  if (i0 < 0) return false;
  return T.some((r, i) => i > i0 && r[F.t] - T[i0][F.t] > 300 && r[F.v] > 1.5);
}

function analyse(raw, ctx) {
  const T = raw.trace;
  const out = { frames: T.length };
  if (T.length < 10) return out;
  const excl = new Set();
  for (const ts of raw.shotFrames) for (let i = 0; i < T.length; i++) if (Math.abs(T[i][F.t] - ts) < 250) excl.add(i);
  // frame timing (interval between app frames)
  const iv = [];
  for (let i = 1; i < T.length; i++) if (!excl.has(i) && !excl.has(i - 1)) iv.push(T[i][F.t] - T[i - 1][F.t]);
  out.fps = r2(1000 / mean(iv), 1);
  out.frameMs = { p50: r2(pct(iv, 0.5), 1), p95: r2(pct(iv, 0.95), 1), p99: r2(pct(iv, 0.99), 1), max: r2(Math.max(...iv), 1) };
  out.hitches50 = iv.filter((x) => x > 50).length;
  out.jitterMs = r2(Math.sqrt(mean(iv.slice(1).map((x, i) => (x - iv[i]) ** 2))), 2); // frame-to-frame interval change
  out.updateMs = r2(mean(T.map((r) => r[F.cost])), 2);
  out.updateMsP95 = r2(pct(T.map((r) => r[F.cost]), 0.95), 2);
  if (raw.prof) out.msPerFrame = Object.fromEntries(Object.entries(raw.prof).map(([k, v]) => [k, r2(v / T.length, 2)]));
  // crashes / respawns / stuck / stalls
  out.crashes = raw.ev.filter((e) => e.type === 'crash' && e.src === 'phys').length;
  out.crashReasons = [...new Set(raw.ev.filter((e) => e.type === 'crash' && e.src === 'phys').map((e) => e.reason))];
  out.respawns = raw.ev.filter((e) => e.type === 'respawn' && e.src === 'game').map((e) => e.reason);
  out.rPresses = raw.keyLog.filter((k) => k[1] === 'KeyR' && k[2] === 1).length;
  out.bumps = raw.ev.filter((e) => e.type === 'bump').length;
  out.scrapes = raw.ev.filter((e) => e.type === 'scrape').length;
  out.lands = raw.ev.filter((e) => e.type === 'land').map((e) => e.impact);
  out.shiftDenied = raw.ev.filter((e) => e.type === 'shiftDenied').length;
  let stuck = 0, stalled = 0, off = 0, on = 0, ride = 0, maxLean = 0, dev = [], maxDev = 0, slide = 0, air = 0;
  for (let i = 1; i < T.length; i++) {
    const r = T[i], dt = (r[F.t] - T[i - 1][F.t]) / 1000;
    if (r[F.crashed]) continue;
    if ((r[F.keys] & 1 || r[F.thr] > 0.3) && r[F.v] < 0.8) stuck += dt;
    if (!r[F.running]) stalled += dt;
    maxLean = Math.max(maxLean, Math.abs(r[F.lean]));
    if (!r[F.grounded]) air += dt;
    if (r[F.slide] > 0.5) slide += dt;
    if (Number.isFinite(r[F.d])) {
      ride += dt;
      dev.push(r[F.d] * r[F.d]); maxDev = Math.max(maxDev, Math.abs(r[F.d]));
      if (Math.abs(r[F.d]) > r[F.hw]) off += dt; else on += dt;
    } else { ride += dt; off += dt; maxDev = Math.max(maxDev, 26); }
  }
  // "grabs": the bike loses > 1 m/s between two frames without a crash (≈ > 60 m/s²: no brake can do that —
  // terrain walls, obstacle stops); "no-steer": rider asks for a turn (|lean input| > 0.5), lateral grip
  // capacity collapsed (overload > 2: wheels unloaded / bouncing) → the bike keeps going straight
  let grabs = 0, grabLoss = 0, noSteer = 0;
  for (let i = 1; i < T.length; i++) {
    const a = T[i - 1], b = T[i];
    if (a[F.crashed] || b[F.crashed]) continue;
    if (Math.hypot(b[F.x] - a[F.x], b[F.z] - a[F.z]) > 3) continue; // respawn / teleport
    const dv = a[F.v] - b[F.v];
    if (dv > 1.0) { grabs++; grabLoss += dv; }
    if (Math.abs(b[F.leanIn]) > 0.5 && b[F.overload] > 2 && b[F.grounded] && b[F.v] > 3) noSteer += (b[F.t] - a[F.t]) / 1000;
  }
  out.drops = grabs; out.dropLossKmh = r2(grabLoss * 3.6, 1); out.noSteerS = r2(noSteer, 2);
  // PLAN §6 "grab": Δv ≥ 5 km/h within 0.1 s with no brake input and no prop contact (terrain snags)
  {
    let n = 0, loss = 0, until = -1;
    for (let i = 0; i < T.length; i++) {
      if (T[i][F.t] < until) continue;
      const a = T[i];
      if (a[F.crashed] || !(a[F.fwd] > 0.5)) continue; // rolling back (bounced off a prop): drive cancelling it is no grab
      for (let j = i + 1; j < T.length && T[j][F.t] - a[F.t] <= 100; j++) {
        const b = T[j];
        if (b[F.crashed] || Math.hypot(b[F.x] - a[F.x], b[F.z] - a[F.z]) > 4) break;
        let ok = true;
        for (let k = i; k <= j; k++) if (T[k][F.fb] > 0.05 || T[k][F.rb] > 0.05 || T[k][F.contact] || T[k][F.rev]) { ok = false; break; }
        if (!ok) break;
        const dv = a[F.v] - b[F.v];
        if (dv >= 5 / 3.6) { n++; loss += dv; until = b[F.t] + 100; break; }
      }
    }
    out.grabs = n; out.grabLossKmh = r2(loss * 3.6, 1);
  }
  // pins: throttle > 0.3, < 1 m/s, a prop contact within 0.5 s, for > 0.5 s at a stretch
  {
    let pins = 0, run = 0, lastC = -1e9;
    for (let i = 1; i < T.length; i++) {
      const r = T[i], dt = (r[F.t] - T[i - 1][F.t]) / 1000;
      if (r[F.contact]) lastC = r[F.t];
      if (!r[F.crashed] && r[F.thr] > 0.3 && r[F.v] < 1 && r[F.t] - lastC < 500) { run += dt; if (run > 0.5 && run - dt <= 0.5) pins++; } else run = 0;
    }
    out.pins = pins;
  }
  out.contacts = raw.ev.filter((e) => e.type === 'contact').length;
  out.contactsHard = raw.ev.filter((e) => e.type === 'contact' && (e.vn || 0) > 2).length;
  out.camInProp = T.filter((r) => r[F.camIn] > 0 && r[F.cam] === 0).length;
  out.camInTrunk = T.filter((r) => r[F.camIn] === 1).length;
  // chase heading lag while turning: + = the camera trails the bike's heading
  {
    // (frames within 0.6 s of a prop contact are left out: the contact's yaw kick is a heading jump
    //  the camera smooths on purpose — that is not hairpin tracking lag)
    const lag = [];
    let lastHit = -1e9;
    for (const r of T) {
      if (r[F.contact]) lastHit = r[F.t];
      if (r[F.cam] === 0 && !r[F.crashed] && Math.abs(r[F.yawRate]) > 0.25 && r[F.v] > 3 && r[F.t] - lastHit > 600) lag.push(Math.sign(r[F.yawRate]) * wrapPi(r[F.yaw] - r[F.camYaw]) * D);
    }
    out.camLagDeg = lag.length ? { p95: r2(pct(lag, 0.95), 1), max: r2(Math.max(...lag), 1), n: lag.length } : null;
  }
  out.stalls = raw.stalls || 0;
  if (raw.snd) out.sound = { ...raw.snd, physShifts: raw.ev.filter((e) => e.type === 'shift' && e.src === 'phys').length };
  out.shiftCutMs = raw.ev.filter((e) => e.type === 'shift' && e.cutMs != null && e.from > 0 && e.gear > 0).map((e) => e.cutMs); // gear→gear only (N→1 has no dog cut)
  out.stuckS = r2(stuck, 2); out.stallS = r2(stalled, 2);
  out.maxLeanDeg = r2(maxLean * D, 1);
  out.devRms = r2(Math.sqrt(mean(dev)), 2); out.devMax = r2(maxDev, 1);
  out.offTrackPct = r2((100 * off) / Math.max(1e-6, off + on), 1);
  out.slideS = r2(slide, 2); out.airS = r2(air, 2);
  const vs = T.filter((r) => !r[F.crashed]).map((r) => r[F.v] * 3.6);
  out.vKmh = { min: r2(Math.min(...vs), 1), mean: r2(mean(vs), 1), max: r2(Math.max(...vs), 1) };
  if (ctx.vGoal && ctx.vGoal.length) out.speedErrRmsKmh = r2(Math.sqrt(mean(ctx.vGoal.map(([g, v]) => (g - v) ** 2))) * 3.6, 1);
  out.gearsUsed = [...new Set(T.map((r) => r[F.gear]))].sort();
  out.shifts = raw.ev.filter((e) => e.type === 'shift').map((e) => `${e.from}>${e.gear}`);
  // ── latency: key down → response (from the trace) ──
  const kl = raw.keyLog;
  const steerLat = [], steer2deg = [], thrLat = [], brkLat = [], relLat = [];
  const idxAt = (ts) => { let lo = 0, hi = T.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m][F.t] < ts) lo = m + 1; else hi = m; } return lo; };
  for (let k = 0; k < kl.length; k++) {
    const [ts, code, down] = kl[k];
    const prevSame = kl.slice(0, k).reverse().find((x) => x[1] === code);
    const i0 = idxAt(ts);
    if (i0 >= T.length - 2) continue;
    const r0 = T[i0];
    if (r0[F.crashed] || !r0[F.grounded]) continue;
    if ((code === 'KeyA' || code === 'KeyD') && down && r0[F.v] > 4) {
      if (prevSame && ts - prevSame[0] < 300) continue;
      const sg = code === 'KeyA' ? 1 : -1; // yawRate + = left
      const y0 = r0[F.yawRate], h0 = r0[F.yaw];
      let tResp = null, t2 = null;
      for (let i = i0; i < T.length && T[i][F.t] - ts < 1500; i++) {
        if (tResp == null && sg * (T[i][F.yawRate] - y0) > 0.05) tResp = T[i][F.t] - ts;
        if (t2 == null && sg * wrapPi(T[i][F.yaw] - h0) > 2 / D) t2 = T[i][F.t] - ts;
      }
      if (tResp != null) steerLat.push(tResp);
      if (t2 != null) steer2deg.push(t2);
    }
    if ((code === 'KeyA' || code === 'KeyD') && !down && r0[F.v] > 4 && Math.abs(r0[F.yawRate]) > 0.15) {
      const y0 = Math.abs(r0[F.yawRate]);
      for (let i = i0; i < T.length && T[i][F.t] - ts < 2000; i++) if (Math.abs(T[i][F.yawRate]) < 0.3 * y0) { relLat.push(T[i][F.t] - ts); break; }
    }
    if (code === 'KeyW' && down && r0[F.v] > 2 && (!prevSame || ts - prevSame[0] > 300)) {
      for (let i = i0 + 3; i < T.length && T[i][F.t] - ts < 1500; i++) {
        const a = (T[i][F.fwd] - T[i - 3][F.fwd]) / ((T[i][F.t] - T[i - 3][F.t]) / 1000);
        const a0 = (T[i0][F.fwd] - T[Math.max(0, i0 - 3)][F.fwd]) / Math.max(1e-3, (T[i0][F.t] - T[Math.max(0, i0 - 3)][F.t]) / 1000);
        if (a - a0 > 0.5) { thrLat.push(T[i][F.t] - ts); break; }
      }
    }
    if (code === 'KeyS' && down && r0[F.v] > 4 && (!prevSame || ts - prevSame[0] > 300)) {
      for (let i = i0 + 3; i < T.length && T[i][F.t] - ts < 1500; i++) {
        const a = (T[i][F.fwd] - T[i - 3][F.fwd]) / ((T[i][F.t] - T[i - 3][F.t]) / 1000);
        if (a < -1.5) { brkLat.push(T[i][F.t] - ts); break; }
      }
    }
  }
  out.latencyMs = {
    steerFirst: r2(pct(steerLat, 0.5), 0), steer2deg: r2(pct(steer2deg, 0.5), 0), steerRelease70: r2(pct(relLat, 0.5), 0),
    throttle: r2(pct(thrLat, 0.5), 0), brake: r2(pct(brkLat, 0.5), 0), n: steerLat.length,
  };
  out.steerKeyPresses = kl.filter((k) => (k[1] === 'KeyA' || k[1] === 'KeyD') && k[2]).length;
  {
    const lat = []; let missed = 0;
    for (const [ts, code, down] of kl) {
      if (!down || (code !== 'KeyE' && code !== 'KeyQ')) continue;
      const i0 = idxAt(ts);
      if (i0 >= T.length - 1 || T[i0][F.crashed]) continue;
      const g0 = T[Math.max(0, i0 - 1)][F.gear];
      if ((code === 'KeyE' && g0 >= 5) || (code === 'KeyQ' && g0 <= 1)) continue;
      let hit = null;
      for (let i = i0; i < T.length && T[i][F.t] - ts < 400; i++) if (T[i][F.gear] !== g0) { hit = T[i][F.t] - ts; break; }
      if (hit != null) lat.push(hit); else missed++;
    }
    out.shiftKeyMs = { median: r2(pct(lat, 0.5), 0), max: lat.length ? r2(Math.max(...lat), 0) : null, n: lat.length, missed };
  }
  // ── camera stability ──
  const camAcc = [], scrJit = [], scrX = [], scrY = [], byMode = {};
  for (let i = 2; i < T.length; i++) {
    if (excl.has(i) || excl.has(i - 1) || excl.has(i - 2)) continue;
    const a = T[i - 2], b = T[i - 1], c = T[i];
    if (a[F.cam] !== c[F.cam] || c[F.crashed] || a[F.crashed]) continue;
    if (Math.hypot(c[F.x] - a[F.x], c[F.z] - a[F.z]) > 3) continue; // respawn: the camera snaps on purpose
    const dt1 = (b[F.t] - a[F.t]) / 1000, dt2 = (c[F.t] - b[F.t]) / 1000;
    if (dt1 <= 0 || dt2 <= 0) continue;
    const ang = (p, q) => Math.acos(clamp(p[F.fx] * q[F.fx] + p[F.fy] * q[F.fy] + p[F.fz] * q[F.fz], -1, 1));
    const w1 = ang(a, b) / dt1, w2 = ang(b, c) / dt2;
    const acc = Math.abs(w2 - w1) / ((dt1 + dt2) / 2);
    camAcc.push(acc);
    const mn = ['chase', 'helmet', 'trackside', 'orbit'][c[F.cam]];
    ((byMode[mn] ||= { acc: [], jit: [] })).acc.push(acc);
    // bike screen position (px) second difference = jitter
    const W = +opt.w, Hh = +opt.h;
    const px = (r) => [r[F.nx] * W / 2, r[F.ny] * Hh / 2];
    const [ax, ay] = px(a), [bx, by] = px(b), [cx2, cy2] = px(c);
    const jit = Math.hypot(cx2 - 2 * bx + ax, cy2 - 2 * by + ay);
    scrJit.push(jit); byMode[mn].jit.push(jit);
    scrX.push(bx); scrY.push(by);
  }
  const std = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
  out.camera = { angAccRms: r2(Math.sqrt(mean(camAcc.map((x) => x * x))), 2), angAccP99: r2(pct(camAcc, 0.99), 1), screenJitterPx: r2(mean(scrJit), 2), screenJitterP99: r2(pct(scrJit, 0.99), 1), screenStdX: r2(std(scrX), 1), screenStdY: r2(std(scrY), 1) };
  out.cameraByMode = Object.fromEntries(Object.entries(byMode).map(([k, v]) => [k, { angAccRms: r2(Math.sqrt(mean(v.acc.map((x) => x * x))), 2), angAccP99: r2(pct(v.acc, 0.99), 1), cuts: v.acc.filter((x) => x > 50).length, screenJitterPx: r2(mean(v.jit), 2) }]));
  return out;
}

// ───────────────────────────── run ─────────────────────────────
const releaseSlot = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', `--window-size=${opt.w},${opt.h}`] });
const report = { date: new Date().toISOString(), opt, gpu: null, bikes: {} };
if (opt.resume === '1' && fs.existsSync(path.join(OUT, 'report.json'))) { try { Object.assign(report.bikes, JSON.parse(fs.readFileSync(path.join(OUT, 'report.json'), 'utf8')).bikes || {}); } catch { /* fresh */ } }
const errors = [];
try {
  {
    const probe = await browser.newPage();
    report.gpu = await assertGpu(probe);
    await probe.close();
  }
  for (const bike of BIKES) {
    report.bikes[bike] ||= {};
    for (const prof of PROFILES) {
      if (report.bikes[bike][prof]?.scenarios && Object.keys(report.bikes[bike][prof].scenarios).length >= SCEN_LIST.length - 1) { console.log(`[resume] ${bike}/${prof} done`); continue; }
      const page = await browser.newPage();
      await page.setViewport({ width: +opt.w, height: +opt.h });
      page.on('pageerror', (e) => errors.push(`[${bike}/${prof}] pageerror ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${bike}/${prof}] ${m.text().slice(0, 300)}`); });
      // fresh settings per profile (no saved assist/camera from a previous run)
      await page.evaluateOnNewDocument((assist) => { try { localStorage.setItem('thg.ride.settings', JSON.stringify({ assist, camera: 'chase', gearbox: 'manual' })); } catch (e) { /* */ } }, opt.assist);
      const t0 = Date.now();
      // the app may be mid-edit by someone else (vite import errors): retry the load a few times
      let loaded = false;
      for (let tries = 0; tries < 4 && !loaded; tries++) {
        try {
          await page.goto(`${base}?bike=${bike}&mode=ride`, { waitUntil: 'load', timeout: 90000 });
          await page.waitForFunction('window.__ready === true && window.__ride && window.__ride.active', { timeout: 60000 });
          loaded = true;
        } catch (e) { console.error(`[load] ${bike}/${prof} attempt ${tries + 1} failed: ${e.message.slice(0, 120)}`); await sleep(20000); }
      }
      if (!loaded) { report.bikes[bike][prof] = { error: 'app did not load' }; await page.close(); continue; }
      await page.mouse.click(+opt.w / 2, +opt.h / 2).catch(() => {}); // user gesture (audio unlock), focus
      await sleep(800);
      const loadMs = Date.now() - t0;
      const E = (fn, ...a) => page.evaluate(fn, ...a);
      await E(installPage);
      const res = (report.bikes[bike][prof] = { loadMs, scenarios: {} });
      const dir = path.join(OUT, bike, prof);
      fs.mkdirSync(dir, { recursive: true });
      for (const name of SCEN_LIST) {
        const scen = SCENARIOS[name];
        if (!scen) continue;
        if (name === 'cameras' && prof !== PROFILES[0]) continue;
        if (scen.keyboardOnly && PROFILE[prof].pad) continue;
        if (name === 'menu-start' && !(await E(() => !!window.__ride.menu?.open))) {
          // back to the entry menu for this scenario: reload the page state via Esc → main menu is not the entry menu; skip
          if (prof !== PROFILES[0]) { /* each profile has its own page, so the menu is open on the first scenario */ }
        }
        const pl = new Player(page, prof, scen);
        let info = {};
        if (scen.setup.kind !== 'menu') {
          await E(() => { const r = window.__ride; if (r.menu?.open) r.startMode('free'); if (r.game.mode !== 'free') r.startMode('free'); if (r.cam.mode !== 'chase') r.cam.setMode('chase'); });
          await sleep(200);
          info = await E((S) => window.__rh.setup(S), scen.setup);
          if (info?.error) { res.scenarios[name] = { error: info.error }; continue; }
        }
        if (prof === 'pad') await E(() => window.__rh.setPad({ lean: 0, rt: 0, lt: 0 }));
        if (scen.script === 'pad-drift') await E(() => window.__rh.setPad({ drift: 0.12, rt: 0, lt: 0, a: 0 }));
        await E(() => window.__rh.start());
        let loopProg = 0, loopLastS = null, loopDone = null;
        const vGoal = [];
        const shotsAt = SHOTS ? [0.6, scen.dur * 0.5, scen.dur - 0.3] : [];
        let shotI = 0;
        const t0s = Date.now();
        let menuStarted = scen.setup.kind !== 'menu';
        let phase = 0, phaseT = 0, camIdx = 0, probeStep = 0;
        const notes = [];
        let crashSeenAt = null, respawnAt = null, movingAfterRespawn = null, uturnDone = null, offT = null, backOnT = null;
        while ((Date.now() - t0s) / 1000 < scen.dur && loopDone == null) {
          const now = (Date.now() - t0s) / 1000;
          const S = await E((L) => window.__rh.sense(L), LOOK);
          if (scen.script === 'loop' && Number.isFinite(S.s) && !S.crashed) {
            if (loopLastS != null) { let ds = S.s - loopLastS; const Lt = info.trailLen || 2389; if (ds < -Lt / 2) ds += Lt; else if (ds > Lt / 2) ds -= Lt; if (Math.abs(ds) < 30) loopProg += ds; }
            loopLastS = S.s;
            if (loopProg >= (info.trailLen || 2389) - 8) { loopDone = now; notes.push(`lap ${now.toFixed(1)}s`); }
          }
          // ── entry menu: novice just presses W (the menu says "W just ride"); others pick Free Ride with Enter
          if (!menuStarted) {
            if (S.menu) {
              if (prof === 'novice') { await pl.key('KeyW', true); } else { await pl.tap('Enter', 80); }
              notes.push(`menu:${S.menu}@${now.toFixed(2)}`);
              await sleep(250);
              continue;
            }
            menuStarted = true; notes.push(`riding@${now.toFixed(2)}`);
          }
          // ── scripted parts of scenarios (what the player is trying to do) ──
          if (scen.script === 'offtrack') {
            // deliberately run off to the right into the grass, then try to get back on the trail
            pl.offset = now > 2 && now < 6 ? 14 : 0;
            if (Number.isFinite(S.d) && Math.abs(S.d) > S.hw && offT == null && now > 2) offT = now;
            if (offT != null && backOnT == null && now > 6 && Math.abs(S.d) < S.hw) backOnT = now;
          } else if (scen.script === 'turnaround') {
            if (phase === 0 && now > 3) { phase = 1; pl.cruise = 0; notes.push(`brake@${now.toFixed(2)}`); }
            if (phase === 1 && S.v < 0.6) { phase = 2; phaseT = now; pl.cruise = 3; await E(() => { window.__rh.dir = -1; }); notes.push(`stopped@${now.toFixed(2)}`); pl.h0 = S.yaw; }
            if (phase === 2 && Math.abs(wrapPi(S.yaw - pl.h0)) > 2.6) { phase = 3; uturnDone = now - phaseT; pl.cruise = 25 * KMH; notes.push(`uturn ${uturnDone.toFixed(2)}s`); }
          } else if (scen.script === 'stuck' || scen.script === 'crash') {
            if (phase === 0) pl.target = S.tree ? { x: S.tree.x, z: S.tree.z } : null;
            if (S.crashed && crashSeenAt == null) { crashSeenAt = now; pl.target = null; }
            if (crashSeenAt != null && !S.crashed && respawnAt == null) { respawnAt = now; pl.target = null; phase = 9; }
            if (respawnAt != null && movingAfterRespawn == null && S.v > 10 * KMH) movingAfterRespawn = now - respawnAt;
            if (scen.script === 'stuck' && phase === 0 && S.v < 0.5 && now > 1.0) { pl.stuckT += 0.05; }
            if (scen.script === 'stuck' && phase === 0 && pl.stuckT > 1.2) { phase = 1; phaseT = now; notes.push(`stuck@${now.toFixed(2)}`); }
            if (phase === 1) {
              // what a player tries: reverse (S like a car game), then full lock + gas, then R
              const k = now - phaseT;
              pl.target = null;
              let keys;
              if (k < 1.5) keys = { KeyS: 1, KeyW: 0, KeyA: 0, KeyD: 0 };
              else if (k < 4.0) keys = { KeyS: 0, KeyW: 1, KeyA: 1, KeyD: 0 };
              else if (k < 5.5) keys = { KeyS: 0, KeyW: 1, KeyA: 0, KeyD: 1 };
              else { keys = { KeyS: 0, KeyW: 0, KeyA: 0, KeyD: 0 }; if (!pl.rDone) { pl.rDone = true; await pl.tap('KeyR'); notes.push(`R@${now.toFixed(2)}`); } }
              if (S.v > 1.5 && k > 1.5 && !pl.freed) { pl.freed = now; notes.push(`freed-without-R@${now.toFixed(2)}`); }
              for (const [kk, vv] of Object.entries(keys)) await pl.key(kk, !!vv);
              await sleep(30);
              continue;
            }
          } else if (scen.script === 'glance' || scen.script === 'bank') {
            // hands off the bars (the player lets it run into the tree line / up the bank), speed held
            const until = scen.script === 'bank' ? 3.0 : 3.8;
            if (!pl.manual && now < until && !pl.handsOff) { pl.handsOff = true; pl.manual = { kind: 'straight', until, at: now, hold: 0 }; }
          } else if (scen.script === 'gears') {
            pl.cruise = 120 * KMH; // flat out, shift by ear
          } else if (scen.script === 'cameras') {
            const want = Math.min(3, Math.floor(now / 6));
            if (want !== camIdx) { camIdx = want; await pl.tap('KeyC', 70); }
          } else if (scen.script === 'probe') {
            // step-response probes between human riding: tap D (0.12 s), tap A, hold D 0.6 s, coast, throttle, brake
            const plan = [[2.0, 'KeyD', 0.12], [4.0, 'KeyA', 0.12], [6.0, 'KeyD', 0.6], [9.0, 'coast', 2.5], [11.6, 'KeyW', 1.4], [13.2, 'KeyS', 1.2]];
            const st = plan[probeStep];
            if (st && now >= st[0]) {
              probeStep++;
              pl.manual = { kind: st[1], until: now + st[2] + (st[1].startsWith('KeyA') || st[1].startsWith('KeyD') ? 1.3 : 0), at: now, hold: st[2] };
              notes.push(`${st[1]}@${now.toFixed(2)}`);
            }
          }
          // ── crash: wait for the game to put you back ──
          if (S.crashed) { await pl.releaseAll(); await sleep(40); continue; }
          // ── stuck handling for every scenario (not the scripted stuck test) ──
          if (scen.script !== 'stuck' && pl.held.has('KeyW') && S.v < 0.8 && S.running) {
            pl.stuckT += 0.05;
            if (pl.stuckT > pl.P.stuckR) { await pl.tap('KeyR'); pl.stuckT = 0; notes.push(`R(stuck)@${now.toFixed(2)}`); }
          } else pl.stuckT = Math.max(0, pl.stuckT - 0.05);
          const dcs = pl.decide(S, now);
          if (scen.script === 'gears' || scen.script !== 'stuck') pl.gears(S, now);
          if (pl.manual && now < pl.manual.until) {
            const m = pl.manual, k = now - m.at;
            const keys = { KeyW: 0, KeyS: 0, Space: 0, KeyA: 0, KeyD: 0 };
            if (m.kind === 'KeyA' || m.kind === 'KeyD') { keys.KeyW = dcs.want.KeyW; if (k < m.hold) keys[m.kind] = 1; }
            else if (m.kind === 'coast') { /* hands off */ }
            else if (m.kind === 'straight') { keys.KeyW = S.v < pl.cruise + 0.3 ? 1 : 0; } // hold the speed, hands off the bars
            else if (m.kind === 'KeyW') { keys.KeyW = 1; keys.KeyA = dcs.want.KeyA || 0; keys.KeyD = dcs.want.KeyD || 0; }
            else if (m.kind === 'KeyS') { keys.KeyS = 1; keys.KeyA = dcs.want.KeyA || 0; keys.KeyD = dcs.want.KeyD || 0; }
            for (const [kk, vv] of Object.entries(keys)) await pl.key(kk, !!vv);
            for (const [kk] of pl.pending) if (kk in keys) pl.pending.delete(kk);
            await pl.apply({}, now);
          } else if (pl.P.pad) {
            // thumb lag + reaction delay on the analog stick and triggers
            pl.padHist.push([now, dcs.pad]);
            const dly = pl.delay();
            while (pl.padHist.length > 1 && pl.padHist[1][0] <= now - dly) pl.padHist.shift();
            const tgt = pl.padHist[0][1];
            pl.padLean += (tgt.lean - pl.padLean) * Math.min(1, 0.05 / pl.P.thumbLag);
            await E((o) => window.__rh.setPad(o), { lean: pl.padLean, rt: tgt.rt, lt: tgt.lt, a: tgt.a });
            await pl.apply({}, now); // gear taps (keyboard E/Q still work with a pad in hand: RB/LB)
          } else {
            await pl.apply(dcs.want, now);
          }
          if (dcs.vGoal != null && Number.isFinite(dcs.vGoal) && !pl.manual) vGoal.push([dcs.vGoal, S.v]);
          if (pl.manual && now >= pl.manual.until) pl.manual = null;
          // frames
          if (shotI < shotsAt.length && now >= shotsAt[shotI]) {
            const file = path.join(dir, `${name}-${shotI}.jpg`);
            const ts = await E(() => performance.now());
            await page.screenshot({ path: file, type: 'jpeg', quality: 70 });
            await E((x) => window.__rh.shotFrames.push(x), ts);
            shotI++;
          }
          await sleep(25);
        }
        await pl.releaseAll();
        if (prof === 'pad') await E(() => window.__rh.setPad({ lean: 0, rt: 0, lt: 0, a: 0 }));
        const raw = await E(() => window.__rh.stop());
        if (scen.script === 'pad-drift') await E(() => window.__rh.padOff());
        const a = analyse(raw, { vGoal });
        a.setup = info; a.notes = notes;
        if (scen.script === 'offtrack') { a.offAt = r2(offT, 2); a.backOnAfterS = backOnT != null && offT != null ? r2(backOnT - 6, 2) : null; }
        if (scen.script === 'turnaround') a.uturnS = r2(uturnDone, 2);
        if (scen.script === 'loop') { a.loopS = r2(loopDone, 1); a.loopProgressM = r2(loopProg, 0); a.loopDone = loopDone != null; }
        if (scen.script === 'glance') {
          // only a contact during the hands-off run at the tree line is the glance (later ones happen
          // while the player rides back to the trail)
          const T = raw.trace, tEnd = T.length ? T[0][F.t] + 4300 : 0;
          const ce = raw.ev.find((e) => e.type === 'contact' && e.t <= tEnd);
          if (ce) {
            const i0 = T.findIndex((r) => r[F.t] >= ce.t);
            const pre = T[Math.max(0, i0 - 6)];
            const after = T.find((r) => r[F.t] >= ce.t + 1000);
            let vmin = Infinity; for (const r of T) if (r[F.t] >= ce.t && r[F.t] <= ce.t + 1000) vmin = Math.min(vmin, r[F.v]);
            a.glance = { v0Kmh: r2(pre[F.v] * 3.6, 1), v1Kmh: after ? r2(after[F.v] * 3.6, 1) : null, kept: after ? r2(after[F.v] / Math.max(0.1, pre[F.v]), 3) : null, minKmh: r2(vmin * 3.6, 1), contacts: raw.ev.filter((e) => e.type === 'contact').length };
          } else a.glance = { contacts: 0, later: raw.ev.filter((e) => e.type === 'contact').length };
        }
        if (scen.script === 'bank') {
          const T = raw.trace; let loss = 0;
          for (let i = 1; i < T.length; i++) {
            const A = T[i - 1], B = T[i];
            if ((B[F.t] - T[0][F.t]) / 1000 > 4.5 || A[F.crashed] || B[F.crashed] || B[F.fb] > 0.05 || B[F.rb] > 0.05) continue;
            if (Math.hypot(B[F.x] - A[F.x], B[F.z] - A[F.z]) > 3) continue;
            loss = Math.max(loss, (A[F.v] - B[F.v]) * 3.6);
          }
          a.bankMaxFrameLossKmh = r2(loss, 2);
        }
        if (scen.script === 'gears' && !res.abTest) res.abTest = await E(() => window.__rh.abTest());
        if (name === 'menu-start') {
          a.firstThrottleS = raw.firstThrottleS; // from the end of RideMode.enter() (includes the harness's own settle time)
          const T = raw.trace, ft = T.find((r) => r[F.thr] > 0.15);
          a.firstThrottleScenarioS = ft ? r2((ft[F.t] - T[0][F.t]) / 1000, 2) : null; // from the first frame the player sees
        }
        if (raw.lastRespawn) a.lastRespawn = raw.lastRespawn;
        if (scen.script === 'stuck' || scen.script === 'crash') { a.crashAt = r2(crashSeenAt, 2); a.respawnAfterS = crashSeenAt != null && respawnAt != null ? r2(respawnAt - crashSeenAt, 2) : null; a.movingAfterRespawnS = r2(movingAfterRespawn, 2); a.freedWithoutR = !!pl.freed || (scen.script === 'stuck' && freedByItself(raw, a)); }
        if (scen.script === 'gears' || name === 'menu-start') {
          // rpm drop per shift and time in each gear
          const T = raw.trace; const sh = [];
          for (let i = 1; i < T.length; i++) if (T[i][F.gear] !== T[i - 1][F.gear] && T[i - 1][F.gear] > 0 && T[i][F.gear] > T[i - 1][F.gear]) {
            const rpm0 = T[i - 1][F.rpm]; let rmin = rpm0; for (let j = i; j < Math.min(T.length, i + 20); j++) rmin = Math.min(rmin, T[j][F.rpm]);
            sh.push({ g: `${T[i - 1][F.gear]}>${T[i][F.gear]}`, rpm: [Math.round(rpm0), Math.round(rmin)], kmh: r2(T[i][F.v] * 3.6, 0), t: r2((T[i][F.t] - T[0][F.t]) / 1000, 2) });
          }
          a.upshifts = sh;
          const firstMove = T.find((r) => r[F.v] > 2);
          a.timeTo7kmhS = firstMove ? r2((firstMove[F.t] - T[0][F.t]) / 1000, 2) : null;
          const to50 = T.find((r) => r[F.v] > 50 * KMH);
          a.timeTo50kmhS = to50 ? r2((to50[F.t] - T[0][F.t]) / 1000, 2) : null;
        }
        if (scen.script === 'probe') {
          // coast-down deceleration and per-step responses
          const T = raw.trace; const t00 = T[0][F.t];
          const at = (s) => T.find((r) => (r[F.t] - t00) / 1000 >= s);
          const c0 = at(9.2), c1 = at(11.3);
          if (c0 && c1) a.coastDecel = r2((c0[F.v] - c1[F.v]) / ((c1[F.t] - c0[F.t]) / 1000), 2), a.coastFromKmh = r2(c0[F.v] * 3.6, 0);
          const yawAfter = (t1, t2) => { const A = at(t1), B = at(t2); return A && B ? r2(wrapPi(B[F.yaw] - A[F.yaw]) * D, 1) : null; };
          a.tapD_headingDeg = yawAfter(2.0, 3.3); a.tapA_headingDeg = yawAfter(4.0, 5.3); a.holdD06_headingDeg = yawAfter(6.0, 7.9);
          const peakYaw = (t1, t2) => { let m = 0; for (const r of T) { const s = (r[F.t] - t00) / 1000; if (s >= t1 && s <= t2) m = Math.max(m, Math.abs(r[F.yawRate])); } return r2(m * D, 1); };
          a.tapD_peakYawDegS = peakYaw(2.0, 3.3); a.holdD06_peakYawDegS = peakYaw(6.0, 7.9);
          const leanPk = (t1, t2) => { let m = 0; for (const r of T) { const s = (r[F.t] - t00) / 1000; if (s >= t1 && s <= t2) m = Math.max(m, Math.abs(r[F.lean])); } return r2(m * D, 1); };
          a.tapD_peakLeanDeg = leanPk(2.0, 3.3); a.holdD06_peakLeanDeg = leanPk(6.0, 7.9);
          // settle: after the 0.6 s hold, time until |yawRate| < 3°/s
          { const rel = 6.6; let ts = null; for (const r of T) { const s = (r[F.t] - t00) / 1000; if (s > rel && Math.abs(r[F.yawRate]) < 3 / D) { ts = s - rel; break; } } a.holdD06_settleS = r2(ts, 2); }
          const w0 = at(11.6), w1 = at(13.0); if (w0 && w1) a.throttleAccel = r2((w1[F.v] - w0[F.v]) / ((w1[F.t] - w0[F.t]) / 1000), 2);
          const b0 = at(13.3), b1 = at(14.3); if (b0 && b1) a.brakeDecel = r2((b0[F.v] - b1[F.v]) / ((b1[F.t] - b0[F.t]) / 1000), 2);
        }
        if (scen.setup.kind === 'corner' || scen.setup.kind === 'hairpin') {
          // corner-only metrics: deviation in [cornerS-5, cornerS+40]
          const T = raw.trace; const cs = info.cornerS; const dd = []; let mx = 0, vin = null, vmin = Infinity, hwS = 0, hwN = 0;
          for (const r of T) { if (!Number.isFinite(r[F.s]) || r[F.crashed]) continue; const rel = r[F.s] - cs; if (rel > -5 && rel < (info.cornerLen || 40) + 5) { dd.push(r[F.d] ** 2); mx = Math.max(mx, Math.abs(r[F.d])); vmin = Math.min(vmin, r[F.v]); if (vin == null) vin = r[F.v]; hwS += r[F.hw]; hwN++; } }
          a.corner = { devRms: r2(Math.sqrt(mean(dd)), 2), devMax: r2(mx, 2), vEntryKmh: r2((vin ?? NaN) * 3.6, 0), vMinKmh: r2(vmin * 3.6, 0), halfWidth: r2(hwN ? hwS / hwN : NaN, 2) };
        }
        a.wallS = r2((Date.now() - t0s) / 1000, 1);
        res.scenarios[name] = a;
        fs.writeFileSync(path.join(dir, `${name}.trace.json`), JSON.stringify({ fields: Object.keys(F), trace: raw.trace.map((r) => r.map((x) => (typeof x === 'number' ? +x.toFixed(4) : x))), ev: raw.ev, keyLog: raw.keyLog }));
        const L = a.latencyMs || {};
        console.log(`${bike.padEnd(8)} ${prof.padEnd(12)} ${name.padEnd(12)} fps ${a.fps} p99 ${a.frameMs?.p99}ms  crash ${a.crashes} resp ${a.respawns?.length} R ${a.rPresses} stuck ${a.stuckS}s  lean ${a.maxLeanDeg}°  dev ${a.devRms}/${a.devMax}m off ${a.offTrackPct}%  v ${a.vKmh?.mean}/${a.vKmh?.max}  lat steer ${L.steerFirst}/${L.steer2deg} thr ${L.throttle} brk ${L.brake}  bumps ${a.bumps} grabs ${a.grabs}/${a.grabLossKmh}kmh nosteer ${a.noSteerS}s  cam ${a.camera?.angAccRms}/${a.camera?.screenJitterPx}px ${a.corner ? `corner R${info.R} dev ${a.corner.devRms}/${a.corner.devMax} v ${a.corner.vEntryKmh}->${a.corner.vMinKmh}` : ''} ${notes.join(' ')}`);
        await sleep(150);
      }
      if (prof === 'pad') await E(() => window.__rh.padOff());
      await page.close();
      fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
    }
  }
} finally {
  report.errors = errors.slice(0, 50);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  await browser.close().catch(() => {});
  await server.close().catch(() => {});
  releaseSlot();
}

// ── markdown summary ──
{
  const rows = ['| bike | profile | scenario | crashes | respawns | R | stuck s | max lean° | dev rms/max m | off % | v mean/max | steer lat ms (first/2°) | thr/brk ms | fps (p99 ms) | cam acc / jitter px | notes |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const [bike, P] of Object.entries(report.bikes)) for (const [prof, R] of Object.entries(P)) for (const [sc, a] of Object.entries(R.scenarios)) {
    if (a.error) { rows.push(`| ${bike} | ${prof} | ${sc} | error: ${a.error} |`); continue; }
    const L = a.latencyMs || {};
    const extra = [a.corner ? `R${a.setup.R} dev ${a.corner.devRms}/${a.corner.devMax} v ${a.corner.vEntryKmh}→${a.corner.vMinKmh}` : '', a.uturnS != null ? `uturn ${a.uturnS}s` : '', a.backOnAfterS != null ? `back on ${a.backOnAfterS}s` : '', a.respawnAfterS != null ? `respawn ${a.respawnAfterS}s` : '', a.coastDecel != null ? `coast ${a.coastDecel} m/s²` : '', a.upshifts ? a.upshifts.map((s) => `${s.g}@${s.kmh}`).join(' ') : '', a.bumps ? `bumps ${a.bumps}` : '', a.grabs ? `grabs ${a.grabs} (−${a.grabLossKmh} km/h)` : '', a.noSteerS ? `no-steer ${a.noSteerS}s` : '', a.crashReasons?.length ? a.crashReasons.join('/') : ''].filter(Boolean).join('; ');
    rows.push(`| ${bike} | ${prof} | ${sc} | ${a.crashes} | ${a.respawns?.length || 0} | ${a.rPresses} | ${a.stuckS} | ${a.maxLeanDeg} | ${a.devRms}/${a.devMax} | ${a.offTrackPct} | ${a.vKmh?.mean}/${a.vKmh?.max} | ${L.steerFirst}/${L.steer2deg} | ${L.throttle}/${L.brake} | ${a.fps} (${a.frameMs?.p99}) | ${a.camera?.angAccRms}/${a.camera?.screenJitterPx} | ${extra} |`);
  }
  fs.writeFileSync(path.join(OUT, 'report.md'), `# Human-like ride playtest\n\n${report.date} · GPU ${report.gpu} · assist ${opt.assist}\n\n${rows.join('\n')}\n\n## errors\n${(report.errors || []).join('\n') || 'none'}\n`);
  console.log(`\nreport: ${path.join(OUT, 'report.md')}`);
}
process.exit(0);
