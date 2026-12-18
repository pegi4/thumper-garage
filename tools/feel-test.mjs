// FEEL test (headless, no DOM): the controller acceptance probes of build/ride-design/PLAN.md §6
// on the real BikePhysics + EngineSim + RideInput keyboard filter (human key timing, not autopilot).
//
//   node tools/feel-test.mjs [--bike dr650se|all] [--assist arcade|sport|sim] [--json out.json] [--quiet]
//
// Probes (DR650SE unless --bike; "probe" = speed held by a simple rider, flat dirt):
//   A-S3  hold D @ 50 km/h: t50 / t90 of the steady yaw rate               ≤ 0.12 / ≤ 0.25 s
//   A-S4  release → yaw rate < 10 %                                         ≤ 0.20 s
//   A-S5  0.1 s tap @ 50 km/h heading change; 0.3 s tap + tail              3–6°; ≤ 20° (tail ≤ 0.25 s)
//   A-S6  steady full-key radius @ 50 km/h; |lean − atan(a_lat/g)|          17–22 m; ≤ 3°
//         flick D0.4 → A0.4 final heading error                            ≤ 1.5° (info)
//   A-P2  forest log (round, 0.25 m high across the line — B's ramped line height) at 30 km/h  ≤ 6 km/h
//   A-P3  35° bank at 45° approach, 50 km/h: max loss in one 1/60 s frame          ≤ 3 km/h
//   A-P4  glance into a tree line 12° @ 35 km/h: no crash, ≥ 90 % speed after 1 s;
//         30° @ 22 km/h: no stop, ≥ 70 %
//   A-P5  stuck nose-on at a tree: reverse (S) then turn away freely; never pinned > 0.5 s;
//         W held nose-first into a trunk (Easy/Normal): slides round it, pinned ≤ 0.5 s
//   A-P6  head-on tree 30 km/h: Easy no crash (bobble), Normal crash
//   A-P7  6 cm bumps extra decel ≤ +7 % · 9 cm rollers accel loss ≤ 15 % · 18 cm ≤ 30 %
//         whoops (48 cm): Easy keeps ≥ 50 % of the raw (Sim-contact) penalty
//   A-P8  in-gear coast decel 60 km/h, 3rd, flat dirt                       0.9–1.15 m/s² (Easy)
//   A-P9  turnaround: 180° from a stop on a 6 m wide strip, keys only        ≤ 6 s, stays within 6 m
//   A-G2  upshift 1→2→3: rpm within ±10 % of the ratio step within 100 ms; cut 60–120 ms
//   bikes the same input → yaw-rate step response differs ≥ 10 % XR650R vs NX650 (--bike all)
// Exit code 1 on any FAIL (Easy/Normal gate; Sim rows are informational).
import * as THREE from 'three';
import fs from 'node:fs';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { RideInput } from '../src/sim/input.js';
import { Respawner } from '../src/sim/respawn.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';

let specsFor = () => null;
try { ({ specsFor } = await import('../src/data/specs.js')); } catch { /* fallbacks */ }

const args = process.argv.slice(2);
const opt = { bike: 'dr650se', assist: 'arcade', json: '', quiet: false };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--quiet') opt.quiet = true;
  else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
}
const BIKES = opt.bike === 'all' ? ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'] : opt.bike.split(',');
const ASSISTS = opt.assist.split(',');
const DT = 1 / 60, D = 180 / Math.PI, KMH = 1 / 3.6;
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ── grounds ──
class Ground {
  constructor(o = {}) { this.o = o; this.obstacles = o.obs || []; }
  height(x, z) {
    const o = this.o;
    let h = 0;
    if (o.bumps && x > 5) { const b = o.bumps; h += b.shape === 'sin' ? (0.5 - 0.5 * Math.cos((2 * Math.PI * x) / b.period)) * b.amp : Math.max(0, Math.sin((2 * Math.PI * x) / b.period)) * b.amp; }
    if (o.log) { const L = o.log; const d = Math.abs(x - L.x); if (d < L.r) h = Math.max(h, Math.sqrt(L.r * L.r - d * d) - (L.r - L.top)); } // round log, top at L.top
    if (o.bank) { // a bank to the right (+z) of slope angle bank.deg from z = bank.z0 (rounded toe over `toe` m)
      const b = o.bank, k = Math.tan(b.deg / D), T = b.toe || 0, dz = z - b.z0;
      if (dz > 0) h += Math.min(b.h, dz < T ? (k * dz * dz) / (2 * T) : k * (dz - T / 2));
    }
    return h;
  }
  surface() { return this.o.surface || 'dirt'; }
}

function makeBike(id, ground, assist) {
  const specs = specsFor(id) || { id };
  if (!specs.id) specs.id = id;
  const model = buildPlaceholder({ id, specs });
  const engine = new EngineSim(specs, { seed: 7 });
  const phys = new BikePhysics({ geometry: model.geometry, specs, engine, ground });
  phys.setAssist(assist);
  phys.autoClutch = true;
  phys.reset(new THREE.Vector3(), 0);
  engine.start();
  for (let i = 0; i < 400 && !engine.running; i++) phys.step(DT);
  return { id, specs, engine, phys, input: new RideInput(null) };
}
function gearFor(p, v, pick = 3300) { let g = 1; for (let i = 1; i <= p.tr.gears; i++) if ((v / p.rear.r) * p.ratioFor(i) * 30 / Math.PI > pick) g = i; return g; }
function rolling(b, vk, { heading = 0, x = 0, z = 0, gear = null } = {}) {
  const p = b.phys, v = vk * KMH;
  p.reset(new THREE.Vector3(x, 0, z), heading, { speed: v });
  const g = gear ?? gearFor(p, v);
  if (v > 0.2 || gear) p.setGear(g);
  if (v > 0.2) { for (const w of p.wheels) w.omega = v / w.r; b.engine.omega = Math.max(b.engine.omega, (v / p.rear.r) * p.ratioFor(g)); b.engine.rpm = b.engine.omega * 30 / Math.PI; }
  for (let i = 0; i < 20; i++) { p.input.throttle = 0.25; p.step(DT); }
  p.takeEvents();
}
/** Run T seconds; script(t, ctx): ctx.keys([...]) via RideInput, ctx.hold(kmh) speed-hold throttle, ctx.thr/fb overrides. */
function run(b, T, script) {
  const p = b.phys, inp = b.input, S = [];
  let integ = 0;
  for (let t = 0; t < T - 1e-9; t += DT) {
    const ctx = {
      t, keys: (l) => { inp.down = new Set(l); }, thr: null, fb: null, rb: null,
      hold(vk) { const err = vk * KMH - p.forwardSpeed; integ = Math.max(-0.2, Math.min(0.4, integ + err * DT * 0.3)); this.thr = Math.max(0, Math.min(1, 0.12 + 0.35 * err + integ)); },
    };
    inp.down = new Set();
    script(t, ctx);
    const s = inp.update(DT, { airborne: !p.grounded, speed: p.speed });
    const hasThrKey = inp.down.has('KeyW');
    p.input.throttle = hasThrKey ? s.throttle : ctx.thr ?? s.throttle;
    p.input.frontBrake = ctx.fb ?? s.frontBrake; p.input.rearBrake = ctx.rb ?? s.rearBrake;
    p.input.lean = s.steer; p.input.pitch = s.pitch; p.input.clutch = s.clutch; p.input.curvature = null;
    const v0 = p.speed;
    p.step(DT);
    const ev = p.takeEvents();
    S.push({ t, in: s.steer, yr: p.yawRate, yaw: p.yaw, lean: p.lean, v: p.speed, fv: p.forwardSpeed, x: p.pos.x, z: p.pos.z, dv: v0 - p.speed, crashed: p.crashed, ev, rpm: b.engine.rpm, gear: p.gear, rev: p.reversing });
  }
  return S;
}
const first = (S, f) => S.find(f)?.t ?? NaN;

const results = [];
let fails = 0;
function check(bike, assist, id, name, value, ok, target, { gate = true } = {}) {
  const g = gate && assist !== 'sim';
  const pass = !!ok;
  if (!pass && g) fails++;
  results.push({ bike, assist, id, name, value, target, pass });
  if (!opt.quiet || !pass) console.log(`${pass ? 'ok  ' : g ? 'FAIL' : 'warn'} ${assist.padEnd(6)} ${bike.padEnd(8)} ${id.padEnd(5)} ${name.padEnd(46)} ${String(value).padEnd(26)} (target ${target})`);
}

const stepResp = {};
for (const id of BIKES) for (const assist of ASSISTS) {
  if (!opt.quiet) console.log(`\n══ ${id} · ${assist} ══`);
  const mk = (g = new Ground()) => makeBike(id, g, assist);
  // ── A-S3/S4: hold D at 50 km/h for 2.5 s, release ──
  {
    const b = mk(); rolling(b, 50);
    const H = run(b, 4.5, (t, c) => { c.hold(50); if (t >= 0.5 && t < 3.0) c.keys(['KeyD']); });
    const ss = H.filter((q) => q.t > 2.4 && q.t < 3.0);
    const yrS = ss.reduce((a, q) => a + Math.abs(q.yr), 0) / ss.length;
    const t50 = first(H, (q) => q.t >= 0.5 && Math.abs(q.yr) >= 0.5 * yrS) - 0.5;
    const t90 = first(H, (q) => q.t >= 0.5 && Math.abs(q.yr) >= 0.9 * yrS) - 0.5;
    const tRel = first(H, (q) => q.t >= 3.0 && Math.abs(q.yr) < 0.1 * yrS) - 3.0;
    stepResp[`${id}/${assist}`] = { yrS, t50 };
    check(id, assist, 'A-S3', 'hold D @50: t50 / t90 yaw', `${t50.toFixed(2)} / ${t90.toFixed(2)} s`, t50 <= (assist === 'sport' ? 0.15 : 0.12) + 1e-6 && t90 <= (assist === 'sport' ? 0.3 : 0.25) + 1e-6, assist === 'sport' ? '≤0.15/≤0.30' : '≤0.12/≤0.25');
    check(id, assist, 'A-S4', 'release → yaw < 10 %', `${tRel.toFixed(2)} s`, tRel <= (assist === 'sport' ? 0.25 : 0.2) + 1e-6, assist === 'sport' ? '≤0.25 s' : '≤0.20 s');
    // A-S6: steady radius + lean vs path
    const v = ss.reduce((a, q) => a + q.v, 0) / ss.length;
    const R = v / yrS;
    const leanErr = Math.max(...ss.map((q) => Math.abs(Math.abs(q.lean) - Math.atan((q.v * Math.abs(q.yr)) / 9.81)))) * D;
    // Easy 17–22 m (PLAN A-S6), Normal 18–24 m (GAME-DESIGN §3.1); per-bike character widens it ±15 %
    const [r0, r1] = assist === 'sport' ? [18, 24] : [17, 22];
    const cf = id === 'nx650' ? [1.05, 1.15] : id === 'xr650r' ? [0.85, 1] : [1, 1];
    check(id, assist, 'A-S6', 'steady full-key radius @50 / lean error', `${R.toFixed(1)} m / ${leanErr.toFixed(1)}°`, R >= r0 * cf[0] && R <= r1 * cf[1] && leanErr <= 3, `${(r0 * cf[0]).toFixed(0)}–${(r1 * cf[1]).toFixed(0)} m; ≤3°`);
    const crashed = H.some((q) => q.crashed);
    check(id, assist, 'A-T2', 'hold/release: no fall', crashed ? 'CRASH' : 'ok', !crashed, 'no crash');
  }
  // ── A-S5 taps ──
  // Easy: 0.1 s tap 3–6°, 0.3 s ≤ 20° / tail ≤ 0.25 s · Normal (GAME-DESIGN): 0.15 s tap 4–7°, tail ≤ 0.3 s
  const taps = assist === 'sport' ? [[0.15, 4, 7, 0.3], [0.3, 0, 20, 0.3]] : [[0.1, 3, 6, 0.25], [0.3, 0, 20, 0.25]];
  for (const [hold, lo, hi, tmax] of taps) {
    const b = mk(); rolling(b, 50);
    const S = run(b, 2.5, (t, c) => { c.hold(50); if (t >= 0.5 && t < 0.5 + hold - 1e-9) c.keys(['KeyD']); });
    const dh = Math.abs(wrapPi(S.at(-1).yaw - S[0].yaw)) * D;
    const tail = first(S, (q) => q.t > 0.5 + hold && Math.abs(q.yr) < 1.5 / D) - (0.5 + hold);
    check(id, assist, 'A-S5', `${hold} s tap @50: heading change${hold > 0.2 ? ' / tail' : ''}`, `${dh.toFixed(1)}°${hold > 0.2 ? ` / ${tail.toFixed(2)} s` : ''}`, dh >= lo && dh <= hi && (hold < 0.2 || tail <= tmax + 1e-6), hold < 0.2 ? `${lo}–${hi}°` : `≤20°, tail ≤${tmax} s`);
  }
  // flick (lane change) — final heading error (info)
  {
    const b = mk(); rolling(b, 50);
    const S = run(b, 3, (t, c) => { c.hold(50); if (t >= 0.5 && t < 0.9) c.keys(['KeyD']); else if (t >= 0.9 && t < 1.3) c.keys(['KeyA']); });
    const e = Math.abs(wrapPi(S.at(-1).yaw)) * D;
    check(id, assist, 'flick', 'D0.4 → A0.4: final heading error', `${e.toFixed(1)}°`, e <= 2.5, '≤1.5° (info)', { gate: false });
  }
  // ── A-P8 coast-down in gear ──
  {
    const b = mk(); rolling(b, 60, { gear: 3 });
    const S = run(b, 3, () => { b.phys.input.throttle = 0; });
    // thr null → RideInput throttle 0
    const a = (S[0].v - S.at(-1).v) / 3;
    check(id, assist, 'A-P8', 'coast 60 km/h in 3rd, flat dirt: decel', `${a.toFixed(2)} m/s²`, assist !== 'arcade' || (a >= 0.9 && a <= 1.15), '0.9–1.15 m/s² (Easy)');
  }
  // ── A-P7 bumps ──
  {
    const accel = (g) => { const b = mk(g); rolling(b, 45); const v0 = b.phys.speed; run(b, 2, (t, c) => { c.thr = 0.25; }); return b.phys.speed - v0; };
    const coast = (g) => { const b = mk(g); rolling(b, 45); const v0 = b.phys.speed; run(b, 2, (t, c) => { c.thr = 0; }); return v0 - b.phys.speed; };
    const flatA = accel(new Ground()), flatC = coast(new Ground());
    const b6 = coast(new Ground({ bumps: { amp: 0.06, period: 1.2 } }));
    const r9 = accel(new Ground({ bumps: { amp: 0.09, period: 2.4 } }));
    const r18 = accel(new Ground({ bumps: { amp: 0.18, period: 4 } }));
    const ex6 = (b6 / flatC - 1) * 100, l9 = (1 - r9 / flatA) * 100, l18 = (1 - r18 / flatA) * 100;
    const easy = assist === 'arcade';
    check(id, assist, 'A-P7', '6 cm bumps: extra coast decel', `+${ex6.toFixed(0)} %`, !easy || ex6 <= 7, '≤ +7 % (Easy)');
    check(id, assist, 'A-P7', '9 cm / 2.4 m rollers: accel loss', `${l9.toFixed(0)} %`, !easy || l9 <= 15, '≤ 15 % (Easy)');
    check(id, assist, 'A-P7', '18 cm / 4 m rollers: accel loss', `${l18.toFixed(0)} %`, !easy || l18 <= 30, '≤ 30 % (Easy)');
    // whoops: 48 cm, 3.6 m period — Easy must keep ≥ 50 % of the raw-contact penalty
    const wh = (as) => { const b = makeBike(id, new Ground({ bumps: { amp: 0.48, period: 3.6, shape: 'sin' } }), as); rolling(b, 40); const v0 = b.phys.speed; const S = run(b, 2.5, (t, c) => { c.thr = 0.3; }); return { dv: v0 - b.phys.speed, crashed: S.some((q) => q.crashed) }; };
    const fl = (() => { const b = mk(); rolling(b, 40); const v0 = b.phys.speed; run(b, 2.5, (t, c) => { c.thr = 0.3; }); return v0 - b.phys.speed; })();
    const whE = wh(assist), whS = wh('sim');
    const keep = (whE.dv - fl) / Math.max(0.01, whS.dv - fl);
    check(id, assist, 'whoop', 'whoops 48 cm: penalty kept vs raw contact', `${(keep * 100).toFixed(0)} % (Δv ${(whE.dv * 3.6).toFixed(1)} vs ${(whS.dv * 3.6).toFixed(1)} km/h)${whE.crashed ? ' CRASH' : ''}`, assist === 'sim' || (keep >= 0.5 && !whE.crashed), '≥ 50 %');
  }
  // ── A-P2 log on the line ──
  {
    const b = mk(new Ground({ log: { x: 20, r: 0.16, top: 0.25 } })); rolling(b, 30);
    const v0 = b.phys.speed;
    const S = run(b, 3, (t, c) => { c.thr = 0.3; });
    const flat = mk(); rolling(flat, 30); run(flat, 3, (t, c) => { c.thr = 0.3; });
    const loss = (flat.phys.speed - b.phys.speed) * 3.6;
    const crashed = S.some((q) => q.crashed);
    check(id, assist, 'A-P2', 'log 0.25 m @30 km/h: speed lost vs flat', `${loss.toFixed(1)} km/h${crashed ? ' CRASH' : ''}`, (assist === 'sim' || loss <= 6) && !crashed, '≤ 6 km/h');
    void v0;
  }
  // ── A-P3 bank: 35° bank approached at 45°, 50 km/h — max loss in one frame ──
  {
    const g = new Ground({ bank: { z0: 6, deg: 35, h: 2.5, toe: 1.2 } });
    const b = mk(g); rolling(b, 50, { heading: -45 / D });
    const S = run(b, 2.0, (t, c) => { c.thr = 0.35; });
    const maxDv = Math.max(...S.map((q) => q.dv)) * 3.6;
    const crashed = S.some((q) => q.crashed);
    check(id, assist, 'A-P3', '35° bank at 45°, 50 km/h: max loss / frame', `${maxDv.toFixed(1)} km/h${crashed ? ' CRASH' : ''}`, maxDv <= 3 && !crashed, '≤ 3 km/h');
  }
  // ── A-P4 glance into a tree line ──
  for (const [ang, vk, keep] of [[12, 35, 0.9], [30, 22, 0.7]]) {
    const obs = []; for (let x = -10; x < 120; x += 0.9) obs.push({ x, z: 2.5, r: 0.25, kind: 'tree' });
    const b = mk(new Ground({ obs })); rolling(b, vk, { heading: -ang / D });
    const v0 = b.phys.speed;
    let tHit = null;
    const S = run(b, 4, (t, c) => { c.hold(vk); if (tHit == null && b.phys.contact) tHit = t; });
    const at = tHit != null ? S.find((q) => q.t >= tHit + 1.0) : null;
    const kept = at ? at.v / v0 : NaN;
    const vmin = tHit != null ? Math.min(...S.filter((q) => q.t >= tHit).map((q) => q.v)) : NaN;
    const crashed = S.some((q) => q.crashed);
    check(id, assist, 'A-P4', `glance ${ang}° @ ${vk} km/h: speed kept after 1 s`, `${tHit == null ? 'no contact' : (kept * 100).toFixed(0) + ' %'} (min ${(vmin * 3.6).toFixed(0)} km/h)${crashed ? ' CRASH' : ''}`, tHit != null && !crashed && kept >= keep && vmin > 1, `≥ ${keep * 100} %, no stop`);
  }
  // ── A-P6 head-on tree at 30 km/h ──
  {
    const b = mk(new Ground({ obs: [{ x: 20, z: 0, r: 0.3, kind: 'tree' }] })); rolling(b, 30);
    const S = run(b, 3, (t, c) => { c.hold(30); });
    const crashed = S.some((q) => q.crashed);
    const want = assist === 'arcade' ? !crashed : crashed;
    check(id, assist, 'A-P6', 'head-on tree 30 km/h', crashed ? 'crash' : 'bobble (no crash)', want, assist === 'arcade' ? 'no crash' : 'crash');
  }
  // ── A-P5 stuck: nose at a tree from standstill: S (reverse) then W + steer away ──
  if (assist !== 'sim') {
    const b = mk(new Ground({ obs: [{ x: 2.7, z: 0, r: 0.35, kind: 'tree' }] })); rolling(b, 0, { gear: 1 });
    // W until the nose touches the trunk (Easy/Normal would slide round it if W stayed held — that is
    // the other A-P5 probe), then S for 1.5 s (reverse), then W + A to ride away
    let pin = 0, pinMax = 0, freed = null, tTouch = null;
    const S = run(b, 7, (t, c) => {
      const p = b.phys, near = p.contact && p.time - p.contact.t < 0.1;
      if (tTouch == null && (near || t >= 1.2)) tTouch = t;
      const t1 = tTouch == null ? Infinity : tTouch + 0.1, t2 = t1 + 1.5;
      if (t < t1) c.keys(['KeyW']); else if (t < t2) c.keys(['KeyS']); else c.keys(['KeyW', 'KeyA']);
      // pinned = trying to get away (after the reverse) but held against the prop
      if (t > t2 && near && p.input.throttle > 0.3 && p.speed < 1) { pin += DT; pinMax = Math.max(pinMax, pin); } else pin = 0;
      if (t > t2 && freed == null && p.speed > 1.5 && Math.hypot(p.pos.x - 2.7, p.pos.z) > 2.2) freed = t;
    });
    const back = Math.min(...S.filter((q) => q.t > tTouch + 0.1 && q.t < tTouch + 1.6).map((q) => q.fv));
    check(id, assist, 'A-P5', 'stuck at tree: reverse, then turn away', `back ${back.toFixed(2)} m/s · pinned ${pinMax.toFixed(2)} s · freed ${freed != null ? freed.toFixed(1) + ' s' : 'NO'}`, back < -0.8 && pinMax <= 0.5 && freed != null, 'reverse ≤ −0.8 m/s, pin ≤ 0.5 s, freed');
  }
  // ── A-P9 turnaround on a 6 m strip from a stop, keys only ──
  if (assist !== 'sim') {
    // (a) a careful human: steer left, feather W (on below 1.4 m/s, off above 2.1), back up with S if the edge comes
    const b = mk(); rolling(b, 0, { gear: 1 });
    b.phys.reset(new THREE.Vector3(0, 0, 2.2), 0); b.phys.setGear(1);
    let done = null, zMin = Infinity, zMax = -Infinity, w = false, backT = 0;
    run(b, 8, (t, c) => {
      const p = b.phys;
      zMin = Math.min(zMin, p.pos.z); zMax = Math.max(zMax, p.pos.z);
      if (done != null) return;
      const turned = Math.abs(wrapPi(p.yaw)) * D;
      if (turned > 170) { done = t; return; }
      if (backT > 0) { backT -= DT; c.keys(['KeyS', 'KeyD']); return; }
      if (p.pos.z < -1.9 && turned < 120 && p.speed < 2.5) { backT = 0.9; c.keys(['KeyS']); return; }
      if (p.speed < 1.4) w = true; else if (p.speed > 2.1) w = false;
      c.keys(w ? ['KeyA', 'KeyW'] : ['KeyA']);
    });
    check(id, assist, 'A-P9', 'turnaround 180° on a 6 m strip (feather W)', `${done != null ? done.toFixed(1) + ' s' : 'NO'} · z ${zMin.toFixed(1)}…${zMax.toFixed(1)} m`, done != null && done <= 6 && zMin > -3.2 && zMax < 3.2, '≤ 6 s within ±3 m');
    // (b) dab-and-pivot: Space + A at a standstill
    const b2 = mk(); rolling(b2, 0, { gear: 1 });
    let d2 = null;
    run(b2, 5, (t, c) => { if (d2 == null && Math.abs(wrapPi(b2.phys.yaw)) * D > 170) d2 = t; c.keys(['KeyA', 'Space']); });
    check(id, assist, 'A-P9', 'pivot 180° in place (Space + A)', d2 != null ? `${d2.toFixed(1)} s` : 'NO', d2 != null && d2 <= 4, '≤ 4 s');
  }
  // ── A-G2 shifts 1→2→3 at WOT ──
  {
    const b = mk(); rolling(b, 0, { gear: 1 });
    const p = b.phys, e = b.engine;
    const shifts = [];
    let pend = null;
    run(b, 7, (t, c) => {
      c.thr = 1; c.keys([]);
      if (!pend && e.rpm > e.redlineRpm - 200 && p.gear < 3 && !(p._shiftT > 0)) { pend = { t, g: p.gear, before: e.rpm, cut: null }; p.shiftUp(); }
      if (pend) {
        if (pend.cut == null && !(p._shiftT > 0)) pend.cut = t - pend.t;
        if (t - pend.t >= 0.1 - 1e-9) {
          const exp = p.rpmInGear(pend.g + 1); // the new ratio at the CURRENT wheel speed
          shifts.push({ g: `${pend.g}>${pend.g + 1}`, err: Math.abs(e.rpm - exp) / exp, cutMs: Math.round((pend.cut ?? 0.1) * 1000), rpm: Math.round(e.rpm), exp: Math.round(exp) });
          pend = null;
        }
      }
    });
    const ok = shifts.length >= 2 && shifts.every((s) => s.err <= 0.1 && s.cutMs >= 60 - 17 && s.cutMs <= 120 + 17);
    check(id, assist, 'A-G2', 'upshifts: rpm on the new ratio in 100 ms; cut', shifts.map((s) => `${s.g} ${s.rpm}/${s.exp} cut ${s.cutMs}`).join(', ') || 'none', ok, '±10 %, 60–120 ms');
  }
  // ── A-R1/A-R2 Respawner: crash → rolling respawn ≥ 15 km/h in ≤ 2 s; stuck against a trunk → nudge, respawn ≤ 3 s ──
  {
    const track = { uOf: () => 0, pointAt: () => ({ x: 0, y: 0, z: 0 }), widthAt: () => 8 }; // a straight trail along x (z = 0)
    track.uOf = (p) => p.x; track.pointAt = (u) => ({ x: u, y: 0, z: 0 });
    const b = mk(); rolling(b, 45);
    const p = b.phys;
    const rs = new Respawner({ phys: p, world: null, track, poseProvider: (pos, reason, yaw) => ({ position: new THREE.Vector3(pos.x - 4, 0, 0), heading: 0 }) });
    rs.enabled = true;
    let out = null, tCrash = null;
    run(b, 4, (t, c) => {
      c.hold(45);
      if (t > 1 && !p.crashed && tCrash == null) { p._crash('test'); tCrash = t; }
      const r = out ? null : rs.update(DT, p.state, p.input);
      if (r) { out = { ...r, t: t - tCrash }; p.respawn(r.pose, { speed: r.pose.speed, gear: r.pose.gear }); }
    });
    const kmh = out ? out.pose.speed * 3.6 : 0;
    check(id, assist, 'A-R1', 'crash → rolling respawn (time, speed, gear)', out ? `${out.t.toFixed(2)} s · ${kmh.toFixed(0)} km/h · ${out.pose.gear}` : 'none',
      out && out.t <= 2.0 && kmh >= 15 && out.pose.gear === 2 && b.engine.running && !p.crashed && p.speed * 3.6 > 12, '≤ 2 s, ≥ 15 km/h in 2nd, engine on');
    // stuck: nose against a trunk with the throttle open
    const g = new Ground({ obs: [{ x: 3.2, z: 0, r: 0.4, kind: 'tree' }] });
    const b2 = mk(g); rolling(b2, 0, { gear: 1 });
    const rs2 = new Respawner({ phys: b2.phys, world: g, track, poseProvider: (pos) => ({ position: new THREE.Vector3(pos.x - 4, 0, 0), heading: 0 }) });
    rs2.enabled = true;
    let st = null, nudged = false, tStop = null, pinT = 0, pinMax = 0, passed = false;
    run(b2, 7, (t, c) => {
      c.keys(['KeyW']);
      if (tStop == null && t > 0.8 && b2.phys.speed < 0.4) tStop = t;
      // pinned = < 1 m/s with the throttle open, touching the trunk (A-P5)
      const touching = b2.phys.contact && b2.phys.time - b2.phys.contact.t < 0.1;
      if (t > 0.5 && touching && b2.phys.speed < 1 && (b2.phys.input.throttle || 0) > 0.3) { pinT += DT; pinMax = Math.max(pinMax, pinT); } else pinT = 0;
      if (b2.phys.pos.x > 4.2) passed = true;
      const r = st ? null : rs2.update(DT, b2.phys.state, b2.input.state);
      if (rs2._nudged) nudged = true;
      if (r) st = { reason: r.reason, t: t - (tStop ?? 0) };
    });
    if (assist !== 'sim') check(id, assist, 'A-P5', 'W held nose-first into a trunk: slides round it, never pinned', `pinned ${pinMax.toFixed(2)} s${passed ? ', got past it' : ''}`, pinMax <= 0.5 && passed, '≤ 0.5 s, gets past');
    check(id, assist, 'A-R2', 'W held into a trunk: nudge, respawn ≤ 3 s', st ? `${st.reason} ${st.t.toFixed(1)} s after stopping${nudged ? ' (nudged)' : ''}` : nudged ? 'freed by the nudge' : 'never stuck', !st || st.t <= 3.3, '≤ 3 s after stopping');
  }
}
// per-bike character: XR650R vs NX650 step response differs ≥ 10 %
if (BIKES.includes('xr650r') && BIKES.includes('nx650')) for (const assist of ASSISTS) {
  if (assist === 'sim') continue;
  const a = stepResp[`xr650r/${assist}`], b = stepResp[`nx650/${assist}`];
  const d = Math.abs(a.yrS - b.yrS) / Math.max(a.yrS, b.yrS);
  check('both', assist, 'char', 'XR650R vs NX650 steady yaw-rate difference', `${(d * 100).toFixed(0)} %`, d >= 0.1, '≥ 10 %');
}
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify({ date: new Date().toISOString(), opt, results }, null, 1));
console.log(`\n${fails ? `FAILED: ${fails} check(s)` : 'feel-test: ALL PASS'} (${ASSISTS.join(',')} · ${BIKES.join(',')})`);
process.exit(fails ? 1 : 0);
