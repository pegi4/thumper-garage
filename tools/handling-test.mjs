// Headless HANDLING test (no DOM): scripted rider inputs through the real keyboard
// filter (RideInput) into BikePhysics + EngineSim, on flat and hilly heightfields with
// every surface. Answers "can you actually ride it?" numerically.
//
//   node tools/handling-test.mjs [--bike dr650se] [--assist arcade,sport,sim] [--verbose]
//
// Scripts: hold left/right at 10/20/40/60/90 km/h for 3 s · slalom · full-lock U-turn at
// walking pace · throttle while leaned · braking while leaned · jump landing while turning ·
// release input mid-corner · standstill (feet down) · grass/mud/gravel corners · hilly
// terrain corners · gear-shift checks (rpm drop matches ratio, no stall in arcade).
//
// Pass criteria (arcade = Easy + sport = Normal, both the yaw-first arcade controller): zero crashes
// for all normal-input scripts; steady-state turning at 20–60 km/h gives a sensible radius and
// lean ≤ 45°; U-turn at walking pace without falling; release input → upright (|lean| < 3°) within
// ~1.5 s; a 50 km/h tree hit crashes in Normal/Sim and bobbles in Easy. Sim (the physical rider
// controller) rows are the unchanged regression of the pre-overhaul model (informational).
// Exit code 1 if a criterion fails.
import * as THREE from 'three';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { RideInput } from '../src/sim/input.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';

let specsFor = () => null;
try { ({ specsFor } = await import('../src/data/specs.js')); } catch { /* fallbacks */ }

const args = process.argv.slice(2);
const opt = { bike: 'dr650se', assist: 'arcade,sport,sim', verbose: false };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--verbose') opt.verbose = true;
  else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
}
const BIKES = opt.bike === 'all' ? ['xr650r', 'xr650l', 'xt600', 'dr650se', 'nx650'] : opt.bike.split(',');
const ASSISTS = opt.assist.split(',');
const DT = 1 / 60; // frame rate the game runs at (physics sub-steps internally)
const D = 180 / Math.PI;
const kmh = (v) => v * 3.6;

// ── grounds ──
class FlatGround {
  constructor(surface = 'dirt') { this.surf = surface; }
  height() { return 0; }
  surface() { return this.surf; }
}
class HillyGround {
  // rolling hills (±1.8 m, 4–12 % grades), dirt with grass patches, a gravel band
  height(x, z) { return 1.2 * Math.sin(x / 23) * Math.cos(z / 31) + 0.6 * Math.sin(x / 9 + z / 13) + 0.25 * Math.sin(z / 5.3 - x / 7.1); }
  surface(x, z) {
    const s = Math.sin(x / 17) * Math.cos(z / 19);
    if (Math.abs(z - 40) < 4) return 'gravel';
    return s > 0.45 ? 'grass' : 'dirt';
  }
}
class KickerGround {
  // kicker face x=40..46 rising to 1.3 m, flat drop to a flat landing
  constructor() { this.surf = 'dirt'; }
  height(x) { return x > 40 && x < 46 ? 1.3 * ((x - 40) / 6) ** 2 : 0; }
  surface() { return 'dirt'; }
}
class ObstacleGround extends FlatGround {
  // a tree at x=30 on the centre line
  collide(x, z, r) { return Math.hypot(x - 30, z) < 0.3 + r ? 'tree' : false; }
}

// ── bike factory ──
function makeBike(id, ground, assist) {
  const specs = specsFor(id) || { id };
  if (!specs.id) specs.id = id;
  const model = buildPlaceholder({ id, specs });
  const engine = new EngineSim(specs, { seed: 7 });
  const phys = new BikePhysics({ geometry: model.geometry, specs, engine, ground });
  if (phys.setAssist) phys.setAssist(assist);
  phys.autoClutch = true;
  phys.reset(new THREE.Vector3(0, 0, 0), 0);
  const input = new RideInput(null);
  return { id, specs, engine, phys, input, ground };
}

function startEngine(b) {
  b.engine.start();
  for (let i = 0; i < 400 && !b.engine.running; i++) b.phys.step(DT);
  for (let i = 0; i < 30; i++) b.phys.step(DT);
}

function gearFor(b, v) {
  const p = b.phys;
  let g = 1;
  for (let i = 1; i <= p.tr.gears; i++) {
    const rpm = (v / p.rear.r) * p.ratioFor(i) * 30 / Math.PI;
    if (rpm > 3300) g = i;
  }
  return g;
}

/** Put the bike in motion at v km/h in a sensible gear, engine synced. */
function rolling(b, vk, { x = 0, z = 0, heading = 0 } = {}) {
  startEngine(b);
  const v = vk / 3.6;
  const g = gearFor(b, v);
  const p = b.phys;
  const pos = new THREE.Vector3(x, 0, z);
  p.reset(pos, heading, { speed: v });
  p.setGear(g);
  for (const w of p.wheels) w.omega = v / w.r;
  b.engine.omega = Math.max(b.engine.omega, (v / p.rear.r) * p.ratioFor(g));
  b.engine.rpm = b.engine.omega * 30 / Math.PI;
  p.takeEvents?.();
  return g;
}

/**
 * Run a script. script(t, ctx) sets keys / analog controls each frame:
 *   ctx.keys(['KeyD', ...]) (keyboard, through RideInput's ramps),
 *   ctx.throttle = x (analog override, e.g. a speed-hold rider), ctx.holdSpeed(kmh)
 */
function run(b, T, script) {
  const p = b.phys, inp = b.input;
  const rec = { crash: '', maxLean: 0, samples: [], events: [], minSpeed: Infinity, maxSlip: 0, maxDrift: 0, stalled: false };
  const v0 = p.speed;
  let integ = 0;
  for (let t = 0; t < T; t += DT) {
    const ctx = {
      t, p,
      keys(list) { inp.down = new Set(list); },
      throttle: null, front: null, rear: null, pitch: null, clutch: null,
      holdSpeed(vk) {
        const err = vk / 3.6 - p.forwardSpeed;
        integ = Math.max(-0.2, Math.min(0.4, integ + err * DT * 0.3));
        this.throttle = Math.max(0, Math.min(1, 0.12 + 0.35 * err + integ));
      },
    };
    inp.down = new Set();
    script(t, ctx);
    const s = inp.update(DT, { airborne: !p.grounded });
    const pi = p.input;
    pi.throttle = ctx.throttle ?? s.throttle;
    pi.frontBrake = ctx.front ?? s.frontBrake;
    pi.rearBrake = ctx.rear ?? s.rearBrake;
    pi.lean = s.lean;
    pi.pitch = ctx.pitch ?? s.pitch;
    pi.clutch = ctx.clutch ?? s.clutch;
    pi.curvature = null;
    p.step(DT);
    for (const ev of p.takeEvents?.() || []) rec.events.push({ t, ...ev });
    if (p.crashed && !rec.crash) { rec.crash = p.crashReason || 'crash'; rec.crashT = t; }
    if (!b.engine.running) rec.stalled = true;
    rec.maxLean = Math.max(rec.maxLean, Math.abs(p.lean));
    rec.minSpeed = Math.min(rec.minSpeed, p.speed);
    rec.maxSlip = Math.max(rec.maxSlip, p.lateralSlip || 0);
    rec.maxDrift = Math.max(rec.maxDrift, Math.abs(p.drift || 0));
    rec.samples.push({ t, lean: p.lean, yawRate: p.yawRate, yaw: p.yaw, v: p.speed, fv: p.forwardSpeed, x: p.pos.x, z: p.pos.z, grounded: p.grounded, drift: p.drift || 0, rpm: b.engine.rpm, gear: p.gear });
  }
  rec.v0 = v0; rec.v1 = p.speed;
  return rec;
}

/** Steady-state numbers over [t0,t1]. */
function steady(rec, t0, t1) {
  const s = rec.samples.filter((q) => q.t >= t0 && q.t <= t1);
  if (!s.length) return {};
  const avg = (f) => s.reduce((a, q) => a + f(q), 0) / s.length;
  const lean = avg((q) => Math.abs(q.lean));
  const yr = avg((q) => Math.abs(q.yawRate));
  const v = avg((q) => q.v);
  // path radius from the ground track (circle through 3 points)
  const a = s[0], m = s[s.length >> 1], c = s[s.length - 1];
  const ab = Math.hypot(m.x - a.x, m.z - a.z), bc = Math.hypot(c.x - m.x, c.z - m.z), ca = Math.hypot(a.x - c.x, a.z - c.z);
  const area2 = Math.abs((m.x - a.x) * (c.z - a.z) - (c.x - a.x) * (m.z - a.z));
  const Rpath = area2 > 1e-6 ? (ab * bc * ca) / (2 * area2) : Infinity;
  return { lean, yr, v, R: v / Math.max(1e-4, yr), Rpath };
}

/** Time after tRel until |lean| < 3° and stays there. */
function uprightTime(rec, tRel) {
  const s = rec.samples.filter((q) => q.t >= tRel);
  let last = null;
  for (const q of s) { if (Math.abs(q.lean) >= 3 / D) last = q.t; }
  return last == null ? 0 : last - tRel + DT;
}

// ── report helpers ──
const rows = [];
let fails = 0;
function report(bike, assist, name, rec, extra = '', { mustNotCrash = true, ok = true, critical = true } = {}) {
  const crashed = !!rec.crash;
  const pass = (!mustNotCrash || !crashed) && ok;
  const gate = critical && (assist === 'arcade' || assist === 'sport');
  if (!pass && gate) fails++;
  const tag = pass ? 'ok  ' : gate ? 'FAIL' : 'warn';
  const line = `${tag} ${assist.padEnd(6)} ${name.padEnd(36)} ${crashed ? `CRASH @${rec.crashT.toFixed(2)}s "${rec.crash}" ` : ''}maxLean ${(rec.maxLean * D).toFixed(0).padStart(2)}° ${extra}`;
  rows.push(line);
  console.log(line);
}

for (const id of BIKES) for (const assist of ASSISTS) {
  console.log(`\n══ ${id} · assist ${assist} ══`);

  // 1. hold left / right at 10..90 km/h for 3 s (after 1 s straight), speed held by the rider
  for (const vk of [10, 20, 40, 60, 90]) for (const side of ['KeyA', 'KeyD']) {
    for (const surf of vk === 40 ? ['dirt', 'grass', 'gravel', 'mud'] : ['dirt']) {
      const b = makeBike(id, new FlatGround(surf), assist);
      rolling(b, vk);
      const rec = run(b, 4.5, (t, c) => { c.holdSpeed(vk); if (t > 1 && t < 4) c.keys([side]); });
      const st = steady(rec, 2.6, 4.0);
      const sensible = vk < 20 || vk > 60 || (st.lean <= 45.5 / D && st.Rpath > 3.5 && st.Rpath < 120);
      report(id, assist, `hold ${side === 'KeyA' ? 'left ' : 'right'} ${String(vk).padStart(2)} km/h ${surf}`, rec,
        `| steady lean ${(st.lean * D).toFixed(1)}° yaw ${(st.yr * D).toFixed(1)}°/s R ${st.Rpath.toFixed(1)} m v ${kmh(st.v).toFixed(0)} km/h · loss ${kmh(rec.v0 - Math.min(rec.v0, st.v)).toFixed(1)} km/h · slip ${rec.maxSlip.toFixed(2)} m/s`,
        { ok: sensible });
    }
  }

  // 2. slalom at 40 km/h: alternate every 1.0 s for 8 s
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, 40);
    const rec = run(b, 9, (t, c) => { c.holdSpeed(40); if (t > 0.5 && t < 8.5) c.keys([Math.floor((t - 0.5) / 1.0) % 2 ? 'KeyD' : 'KeyA']); });
    report(id, assist, 'slalom 40 km/h (1 s period)', rec, `| v end ${kmh(rec.v1).toFixed(0)} km/h`);
  }
  {
    const b = makeBike(id, new FlatGround('grass'), assist);
    rolling(b, 55);
    const rec = run(b, 9, (t, c) => { c.holdSpeed(55); if (t > 0.5 && t < 8.5) c.keys([Math.floor((t - 0.5) / 0.6) % 2 ? 'KeyD' : 'KeyA']); });
    report(id, assist, 'fast slalom 55 km/h grass (0.6 s)', rec, `| v end ${kmh(rec.v1).toFixed(0)} km/h`);
  }

  // 3. full-lock U-turn at walking pace (5 km/h, 1st gear) — must turn ≥ 180° without falling
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, 5);
    b.phys.setGear(1);
    const rec = run(b, 9, (t, c) => { c.holdSpeed(5); if (t > 0.5) c.keys(['KeyA']); });
    const turned = Math.abs(rec.samples.at(-1).yaw - rec.samples[0].yaw) * D;
    const xs = rec.samples.map((q) => q.z);
    const width = Math.max(...xs) - Math.min(...xs);
    report(id, assist, 'U-turn full lock 5 km/h', rec, `| turned ${turned.toFixed(0)}° · turn diameter ${width.toFixed(1)} m · min v ${kmh(rec.minSpeed).toFixed(1)} km/h`, { ok: turned >= 180 && width < 9 });
  }
  // 3b. stop and stand still with the bars turned (feet down), then pull away turning
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, 15);
    const rec = run(b, 8, (t, c) => {
      if (t < 2.5) { c.throttle = 0; c.keys(['KeyS', 'Space', 'KeyA']); }
      else if (t < 4) { c.throttle = 0; c.keys(['KeyA']); }
      else { c.holdSpeed(8); c.keys(['KeyD']); }
    });
    report(id, assist, 'stop, stand, pull away turning', rec, `| min v ${kmh(rec.minSpeed).toFixed(1)} km/h ${rec.stalled ? 'STALLED' : ''}`, { ok: assist !== 'arcade' || !rec.stalled });
  }

  // 4. throttle while leaned (dirt, 40 km/h, WOT mid-corner) → controlled slide, no crash
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, 35);
    const rec = run(b, 5, (t, c) => { if (t < 1.5) c.holdSpeed(35); else c.throttle = 1; if (t > 0.3) c.keys(['KeyD']); });
    report(id, assist, 'WOT while leaned 35 km/h dirt', rec, `| max drift ${(rec.maxDrift * D).toFixed(0)}° · v end ${kmh(rec.v1).toFixed(0)} km/h`);
  }
  {
    const b = makeBike(id, new FlatGround('grass'), assist);
    rolling(b, 25);
    b.phys.setGear(1);
    const rec = run(b, 4, (t, c) => { c.keys(t < 1 ? ['KeyA'] : ['KeyA', 'KeyW']); if (t < 1) c.holdSpeed(25); });
    report(id, assist, 'WOT 1st gear leaned on grass (W key)', rec, `| max drift ${(rec.maxDrift * D).toFixed(0)}°`);
  }

  // 5. braking while leaned (keyboard S + Space while holding a turn)
  for (const vk of [40, 70]) {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, vk);
    const rec = run(b, 5, (t, c) => { if (t < 1.5) c.holdSpeed(vk); else c.throttle = 0; c.keys(t > 0.3 ? (t > 1.5 ? ['KeyA', 'KeyS', 'Space'] : ['KeyA']) : []); });
    report(id, assist, `full brakes while leaned ${vk} km/h`, rec, `| v end ${kmh(rec.v1).toFixed(1)} km/h`);
  }

  // 6. jump landing while turning (kicker at 50 km/h, steering held through the air)
  {
    const b = makeBike(id, new KickerGround(), assist);
    rolling(b, 50);
    let air = 0;
    const rec = run(b, 6, (t, c) => { c.holdSpeed(50); if (t > 2.4) c.keys(['KeyD']); if (!b.phys.grounded) air += DT; });
    const land = rec.events.find((e) => e.type === 'land');
    report(id, assist, 'jump 50 km/h, turning on landing', rec, `| air ${air.toFixed(2)} s impact ${land ? land.impact.toFixed(1) : '—'} m/s`);
  }
  {
    const b = makeBike(id, new KickerGround(), assist);
    rolling(b, 50);
    const rec = run(b, 6, (t, c) => { c.holdSpeed(50); c.keys(t > 3.2 ? ['KeyA'] : t > 2.0 ? ['KeyD'] : []); });
    report(id, assist, 'jump 50 km/h, leaned in the air', rec, '');
  }

  // 7. release input mid-corner → upright within ~1.5 s
  for (const vk of [25, 50]) {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, vk);
    const rec = run(b, 5.5, (t, c) => { c.holdSpeed(vk); if (t > 0.5 && t < 2.5) c.keys(['KeyD']); });
    const tu = uprightTime(rec, 2.5);
    report(id, assist, `release mid-corner ${vk} km/h`, rec, `| upright after ${tu.toFixed(2)} s`, { ok: tu <= 1.6 });
  }

  // 8. hilly terrain: hold a long turn at 45 km/h across hills / grass / gravel
  {
    const b = makeBike(id, new HillyGround(), assist);
    rolling(b, 45);
    const rec = run(b, 12, (t, c) => { c.holdSpeed(45); c.keys(t % 6 < 3.5 ? ['KeyD'] : ['KeyA']); });
    report(id, assist, 'hilly mixed-surface S-turns 45 km/h', rec, `| v end ${kmh(rec.v1).toFixed(0)} km/h`);
  }

  // 9. hard impact: tree at 50 km/h → Normal/Sim crash (normal speed > 7 / 4 m/s); Easy bobbles (−40 %, no crash)
  {
    const b = makeBike(id, new ObstacleGround('dirt'), assist);
    rolling(b, 50);
    const rec = run(b, 3, (t, c) => { c.holdSpeed(50); });
    const crashEv = rec.events.find((e) => e.type === 'crash');
    const contact = rec.events.find((e) => e.type === 'contact');
    // r3 N3: the bobble keeps ~60 % (it kept 15 % head-on: a dead stop)
    if (assist === 'arcade') report(id, assist, 'tree hit at 50 km/h (Easy: bobble)', rec, `| contact ${contact ? `vn ${contact.vn} m/s · kept ${Math.round((contact.speedKept ?? 0) * 100)} %` : 'NO'} · crash ${crashEv ? 'yes' : 'no'}`, { ok: !!contact && !rec.crash && (contact.speedKept ?? 0) >= 0.5 });
    else report(id, assist, 'tree hit at 50 km/h (crash expected)', rec, `| crash event ${crashEv ? 'yes' : 'NO'}`, { mustNotCrash: false, ok: !!rec.crash });
    // auto-recover: reset() right after and ride on
    if (rec.crash && b.phys.reset) {
      const p = b.phys;
      if (p.setAssist) p.reset({ position: new THREE.Vector3(0, 0, 3), heading: 0, speed: 0 }); else p.reset(new THREE.Vector3(0, 0, 3), 0);
      const r2 = run(b, 3, (t, c) => { c.keys(['KeyW']); if (t > 0.2 && p.gear === 0) p.setGear(1); });
      report(id, assist, '  …reset() and ride on', r2, `| v ${kmh(r2.v1).toFixed(0)} km/h`, { ok: !r2.crash && r2.v1 > 3 });
    }
  }
  {
    const b = makeBike(id, new ObstacleGround('dirt'), assist);
    rolling(b, 6);
    b.phys.setGear(1);
    const rec = run(b, 4, (t, c) => { c.holdSpeed(6); });
    report(id, assist, 'bump a tree at walking pace (no crash)', rec, '', { critical: true });
  }

  // 10. shifting: 1→2→3 under power — rpm drop matches the ratio, no stall, crisp
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    startEngine(b);
    const p = b.phys, e = b.engine;
    p.setGear(1);
    const drops = [];
    let shiftAt = null, before = 0;
    const rec = run(b, 9, (t, c) => {
      c.throttle = 1; c.pitch = -0.4;
      if (e.rpm > e.redlineRpm - 150 && p.gear < 4 && !(p._shiftT > 0) && shiftAt == null) {
        before = e.rpm; const g = p.gear; p.shiftUp(); shiftAt = { t, g, before };
      }
      if (shiftAt && ((p.locked && !(p._shiftT > 0)) || t - shiftAt.t > 0.5)) {
        const exp = shiftAt.before * p.ratioFor(shiftAt.g + 1) / p.ratioFor(shiftAt.g);
        drops.push(`${shiftAt.g}→${shiftAt.g + 1}: ${shiftAt.before.toFixed(0)}→${e.rpm.toFixed(0)} rpm in ${((t - shiftAt.t) * 1000).toFixed(0)} ms (ratio ${exp.toFixed(0)})`);
        shiftAt = null;
      }
    });
    report(id, assist, 'WOT run-through 1→2→3→4', rec, `| ${drops.join(' · ')} ${rec.stalled ? 'STALLED' : ''}`);
  }
  // 10b. arcade: dumping speed in a high gear must not stall the engine
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, 60);
    const rec = run(b, 5, (t, c) => { c.throttle = 0; c.keys(['KeyS', 'Space']); });
    report(id, assist, 'panic stop in high gear', rec, `| engine ${rec.stalled ? 'STALLED' : 'running'}`, { ok: assist !== 'arcade' || !rec.stalled });
  }
  // 11. wheelie: lean back + WOT in 1st, and clutch pop — controllable, no loop-out in arcade
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, 12); b.phys.setGear(1);
    let maxW = 0, tW = 0;
    const rec = run(b, 4, (t, c) => { c.keys(t > 0.3 ? ['KeyW', 'KeyI'] : []); maxW = Math.max(maxW, b.phys.wheelieAngle); if (b.phys.wheelieAngle > 0.17) tW += DT; });
    report(id, assist, 'wheelie: I + W in 1st', rec, `| max ${(maxW * D).toFixed(0)}° · ${tW.toFixed(1)} s above 10°`, { ok: assist === 'sim' || maxW > 0.25 });
  }
  {
    const b = makeBike(id, new FlatGround('dirt'), assist);
    rolling(b, 10); b.phys.setGear(1);
    let maxW = 0;
    const rec = run(b, 4, (t, c) => { c.keys(t < 0.5 ? ['KeyX', 'KeyW'] : ['KeyW', 'KeyI']); maxW = Math.max(maxW, b.phys.wheelieAngle); });
    report(id, assist, 'clutch-pop wheelie (X then W+I)', rec, `| max ${(maxW * D).toFixed(0)}°`, { critical: assist === 'arcade' });
  }
}

console.log(`\n${fails ? `FAILED: ${fails} check(s)` : 'ALL PASS'} (arcade + sport gate; sim rows are informational)`);
process.exit(fails ? 1 : 0);
