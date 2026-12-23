// HEADLESS twin of tools/ride-human.mjs (no browser, no GPU): the same scripted human players
// (novice / intermediate keyboard, pad) on the real World + track + BikePhysics + EngineSim + RideInput
// + TrailAssist, stepped at a fixed 60 Hz in Node. Fast A/B bed for handling changes (a full 5-bike
// novice loop is ~1 min of CPU); the browser harness (ride-human.mjs) stays the acceptance reference.
//
//   node tools/ride-sim.mjs [--bikes all|xr650r,...] [--profiles novice,intermediate,pad]
//        [--scenarios loop,corner-R-60,offtrack,glance-30,...|all] [--seeds 1,2,3] [--assist arcade]
//        [--trailAssist 1|0] [--json out.json] [--quiet 1] [--loopCap 300] [--trace prefix]
//        [--set key=val,...  (overrides of the ASSISTS preset, e.g. taCap=0.8,unpin=0)]
//        [--course loop|mx|climb] [--cruise km/h]
//   profiles: novice, intermediate, pad (ride-human.mjs) and pt (tools/playtest.mjs PT.decide, loop/lost)
//   extra scenarios: wedge (throttle held into 0.15–0.75 m gaps between hard props: pins), lost (dropped
//   6–28 m off the trail between the creek and checkpoint 8: back-on / 120 m recovery times)
//
// Differences to ride-human: the player decides every 3rd frame (50 ms; ride-human ≈ 35–50 ms per
// page round trip) and its reaction delays run in sim time; the bike geometry is the placeholder
// (bikes/_placeholder.js, from the specs) instead of the GLB rig; gears are applied directly (E/Q
// → phys.shiftUp/Down) instead of through RideInput events.
// Extra metrics for "does the assist fight the rider": assist yaw opposing the rider's steer (events,
// s), steer reversals per km, heading overshoot after a steer release (deg, mean / p90).
import * as THREE from 'three';
import fs from 'node:fs';
import { World } from '../src/sim/world.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, ASSISTS } from '../src/sim/physics.js';
import { RideInput } from '../src/sim/input.js';
import { TrailAssist } from '../src/sim/trail-assist.js';
import { assistShift } from '../src/sim/autoshift.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';
import { specsFor } from '../src/data/specs.js';

const args = process.argv.slice(2);
const opt = { bikes: 'all', profiles: 'novice', scenarios: 'loop', seeds: '1', assist: 'arcade', trailAssist: '1', json: '', quiet: '0', loopCap: '300' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const ALL_BIKES = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'];
const BIKES = opt.bikes === 'all' ? ALL_BIKES : opt.bikes.split(',');
const PROFILES = opt.profiles.split(',');
const SEEDS = opt.seeds.split(',').map(Number);
// --set key=val,key=val: override assist-preset parameters (A/B experiments)
if (opt.set) for (const kv of opt.set.split(',')) { const [k, v] = kv.split('='); ASSISTS[opt.assist][k] = +v; }
const DT = 1 / 60, D = 180 / Math.PI, KMH = 1 / 3.6;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const urand = (a, b) => a + (b - a) * rnd();

// ── same player profiles as ride-human.mjs ──
const PROFILE = {
  novice: { react: [200, 300], look: 0.8, lookMin: 5, steerOn: 0.09, steerOff: -0.035, tap: false, aLat: 0.5 * 9.81, aBrake: 7.0, view: 30, band: 2.0, shiftUp: 0.93, shiftDown: 0, useQ: false, pad: false, stuckR: 4.0, brakeBoth: true },
  intermediate: { react: [150, 250], look: 1.2, lookMin: 6, steerOn: 0.045, steerOff: 0.01, tap: true, aLat: 0.42 * 9.81, aBrake: 4.5, view: 60, band: 1.0, shiftUp: 0.88, shiftDown: 0.42, useQ: true, pad: false, stuckR: 6.0, brakeBoth: false },
  // tools/playtest.mjs PT.decide (the autopilot-ish "player" of the browser playtest): pure pursuit +
  // speed plan, keys every `block` frames, no reaction delay; seeds jitter the block (2–3 frames) and
  // the launch, which is what made one browser XR650R lap lose minutes after the creek
  pt: { pt: true, react: [0, 0], look: 1, lookMin: 6, aLat: 0.5 * 9.81, aBrake: 4, view: 90, band: 0.3, pad: false, stuckR: 8, brakeBoth: false, shiftUp: 0.94, shiftDown: 0.42, useQ: true },
  pad: { react: [150, 250], look: 1.1, lookMin: 6, steerGain: 2.6, thumbLag: 0.12, tap: false, aLat: 0.42 * 9.81, aBrake: 5.0, view: 50, band: 1.0, shiftUp: 0.88, shiftDown: 0.42, useQ: true, pad: true, stuckR: 6.0, brakeBoth: false },
};
const SCENARIOS = {
  'corner-L-30': { dur: 9, cruise: 30 * KMH, setup: { kind: 'corner', sign: 1, kmh: 30 } },
  'corner-R-30': { dur: 9, cruise: 30 * KMH, setup: { kind: 'corner', sign: -1, kmh: 30 } },
  'corner-L-60': { dur: 9, cruise: 60 * KMH, setup: { kind: 'corner', sign: 1, kmh: 60 } },
  'corner-R-60': { dur: 9, cruise: 60 * KMH, setup: { kind: 'corner', sign: -1, kmh: 60 } },
  'corner-L-90': { dur: 9, cruise: 90 * KMH, setup: { kind: 'corner', sign: 1, kmh: 90 } },
  'corner-R-90': { dur: 9, cruise: 90 * KMH, setup: { kind: 'corner', sign: -1, kmh: 90 } },
  's-bends': { dur: 14, cruise: 45 * KMH, setup: { kind: 'sbends', kmh: 40 } },
  hairpin: { dur: 11, cruise: 65 * KMH, setup: { kind: 'hairpin', kmh: 60 } },
  offtrack: { dur: 16, cruise: 40 * KMH, setup: { kind: 'straight', kmh: 40 }, script: 'offtrack' },
  stuck: { dur: 14, cruise: 15 * KMH, setup: { kind: 'tree', dist: 2.6, kmh: 0 }, script: 'stuck' },
  'glance-12': { dur: 8, cruise: 35 * KMH, setup: { kind: 'treeline', deg: 12, kmh: 35 }, script: 'glance' },
  'glance-30': { dur: 8, cruise: 22 * KMH, setup: { kind: 'treeline', deg: 30, kmh: 22 }, script: 'glance' },
  // stress: throttle held into the gap between two hard props (trunk + trunk / rock), hands off — 4 s
  wedge: { dur: 4, cruise: 20 * KMH, setup: { kind: 'wedge' }, script: 'wedge' },
  // lost after the creek (browser playtest XR650R lost ~3 min between checkpoints 6 and 8): dropped
  // 6–28 m off the trail anywhere in s 1180–1640 (a third of the drops in the creek bed), random
  // heading, 0–8 m/s; measures back-on time and the time to make 120 m of progress past the drop
  lost: { dur: 60, cruise: 45 * KMH, setup: { kind: 'lost' }, script: 'lost' },
  loop: { dur: +opt.loopCap, cruise: +(opt.cruise || 55) * KMH, setup: { kind: 'start-line' }, script: 'loop' },
};
const SCEN = opt.scenarios === 'all' ? Object.keys(SCENARIOS) : opt.scenarios.split(',');

// ── world ──
const world = new World({ seed: 7 });
world.build(null);
// --course mx: the same players on the motocross lap of the jump park instead of the valley loop
const MXC = opt.course === 'mx' ? world.getTrack().mx : null;
const HC = opt.course === 'climb' ? world.getTrack() : null; // --course climb: the hill-climb side path
const RT = HC ? { trail: HC.hill, hw: new Float32Array(HC.hill.N).fill(HC.hillHW), start: HC.hillClimb.start, features: [] } : MXC ? { trail: MXC.path, hw: MXC.hw, start: MXC.start, features: [] } : world.getTrack();
const t = RT.trail;

// virtual pad for the pad profile
const PAD = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), connected: false, mapping: 'standard', id: 'virtual', index: 0, timestamp: 0 };
try { Object.defineProperty(globalThis.navigator, 'getGamepads', { value: () => (PAD.connected ? [PAD] : []), configurable: true }); }
catch { globalThis.navigator = { getGamepads: () => (PAD.connected ? [PAD] : []) }; }
const setPad = (o) => { PAD.connected = true; if (o.lean != null) PAD.axes[0] = o.lean; if (o.rt != null) PAD.buttons[7] = { pressed: o.rt > 0.1, value: o.rt }; if (o.lt != null) PAD.buttons[6] = { pressed: o.lt > 0.1, value: o.lt }; if (o.a != null) PAD.buttons[1] = { pressed: !!o.a, value: o.a ? 1 : 0 }; };

// ── finders (ride-human.mjs installPage, verbatim logic) ──
const busy = (a, b) => RT.features.some((F) => { if (F.type === 'start') return false; const x = t.wrapS(F.s0 - a); return x < b - a || t.wrapS(a - F.s0) < F.len; });
const kAvg = (a, b) => { let k = 0, n = 0; for (let s = a; s <= b; s += 1) { k += t.at(t.kappa, s); n++; } return k / n; };
const kMaxAbs = (a, b) => { let m = 0; for (let s = a; s <= b; s += 1) m = Math.max(m, Math.abs(t.at(t.kappa, s))); return m; };
let _segs = null;
function segments() {
  if (_segs) return _segs;
  const segs = []; let cur = null;
  for (let s = 0; s < t.length; s += 1) {
    const k = t.at(t.kappa, s), sg = Math.abs(k) > 1 / 250 ? Math.sign(k) : 0;
    if (cur && sg === cur.sg) { cur.s1 = s; cur.sum += k; cur.max = Math.max(cur.max, Math.abs(k)); }
    else { if (cur && cur.sg) segs.push(cur); cur = { sg, s0: s, s1: s, sum: k, max: Math.abs(k) }; }
  }
  if (cur && cur.sg) segs.push(cur);
  segs.forEach((S, i) => { const prev = segs[(i - 1 + segs.length) % segs.length]; S.before = t.wrapS(S.s0 - prev.s1); S.turn = Math.abs(S.sum); S.Rmean = (S.s1 - S.s0 + 1) / S.turn; S.Rmin = 1 / S.max; });
  return (_segs = segs);
}
const jumpy = (a, b) => RT.features.filter((F) => F.type !== 'start' && (t.wrapS(F.s0 - a) < b - a || t.wrapS(a - F.s0) < F.len)).reduce((m, F) => m + (['tabletop', 'double', 'stepup', 'whoops', 'logs'].includes(F.kind || F.type) ? 1 : 0.3), 0);
function findCorner(sign, kmh) {
  const Rw = kmh <= 35 ? 30 : kmh <= 65 ? 70 : 130, runup = Math.max(30, (kmh / 3.6) * 3);
  let best = null;
  for (const S of segments()) {
    if (S.sg !== sign || S.turn < 0.5) continue;
    const score = Math.abs(Math.log(S.Rmean / Rw)) + 0.8 * jumpy(S.s0 - runup, S.s1) + 0.01 * Math.max(0, 40 - S.before);
    if (!best || score < best.score) best = { s: S.s0, s1: S.s1, score, R: S.Rmean, runup };
  }
  return best;
}
function findHairpin() {
  let best = null;
  for (let s = 0; s < t.length; s += 2) {
    const k = Math.abs(kAvg(s, s + 10)), pre = kMaxAbs(s - 60, s - 8);
    if (busy(s - 60, s + 20)) continue;
    const score = k - pre * 0.5;
    if (!best || score > best.score) best = { s, score, R: 1 / k, runup: 60 };
  }
  return best;
}
function findSBends() {
  const segs = segments(); let best = null;
  for (let i = 0; i < segs.length; i++) {
    const a = segs[i], b = segs[(i + 1) % segs.length];
    if (a.sg === b.sg || a.turn < 0.7 || b.turn < 0.7 || t.wrapS(b.s0 - a.s1) > 15) continue;
    const score = Math.abs(Math.log(a.Rmean / 50)) + Math.abs(Math.log(b.Rmean / 50)) + 0.8 * jumpy(a.s0 - 15, b.s1);
    if (!best || score < best.score) best = { s: a.s0, score };
  }
  return best;
}
function findStraight(len = 160) {
  let best = null;
  for (let s = 0; s < t.length; s += 4) { if (busy(s, s + len)) continue; const m = kMaxAbs(s, s + len); if (!best || m < best.m) best = { s, m }; }
  return best;
}
function findTree(dist) {
  let best = null;
  for (const o of world.obstacles) {
    if (o.kind !== 'tree') continue;
    const nq = t.nearest(o.x, o.z, {}); if (!nq) continue;
    const hw = t.at(RT.hw, nq.s), off = Math.abs(nq.d) - hw;
    if (off < 3 || off > 14) continue;
    const p = t.sample(nq.s), rx = Math.sin(p.heading), rz = Math.cos(p.heading), sideSign = Math.sign(nq.d);
    let ax = Math.cos(p.heading) * 0.6 + rx * sideSign * 0.8, az = -Math.sin(p.heading) * 0.6 + rz * sideSign * 0.8;
    const al = Math.hypot(ax, az); ax /= al; az /= al;
    const sx = o.x - ax * dist, sz = o.z - az * dist;
    let clear = true;
    for (let k = 0.5; k < dist - o.r - 0.6; k += 0.5) if (world.collide(sx + ax * k, sz + az * k, 0.5)) { clear = false; break; }
    if (!clear) continue;
    const score = Math.abs(world.height(o.x, o.z) - world.height(sx, sz)) + Math.abs(off - 6) * 0.1;
    if (!best || score < best.score) best = { score, tree: { x: o.x, z: o.z, r: o.r }, start: { x: sx, z: sz }, heading: Math.atan2(-az, ax) };
  }
  return best;
}
function findTreeLine(deg) {
  const cand = [];
  for (const o of world.obstacles) {
    if (o.kind !== 'tree') continue;
    const nq = t.nearest(o.x, o.z, {}); if (!nq) continue;
    const hw = t.at(RT.hw, nq.s), off = Math.abs(nq.d) - hw;
    if (off < 0.3 || off > 4.5) continue;
    cand.push({ s: nq.s, side: Math.sign(nq.d), d: Math.abs(nq.d), o });
  }
  cand.sort((a, b) => a.s - b.s);
  let best = null;
  for (const c of cand) {
    const grp = cand.filter((x) => x.side === c.side && x.s >= c.s && x.s < c.s + 15);
    if (grp.length < 2 || busy(c.s - 30, c.s + 10)) continue;
    const a = deg / D, P = t.sample(c.s);
    const hLat = c.side * (c.d - (c.o.r + 0.3)), lat0 = -c.side * 1.0;
    const hx = P.x + Math.sin(P.heading) * hLat, hz = P.z + Math.cos(P.heading) * hLat;
    const hd = P.heading - c.side * a, dx = Math.cos(hd), dz = -Math.sin(hd);
    const L = Math.min(40, Math.abs(hLat - lat0) / Math.sin(a));
    const sx = hx - dx * L, sz = hz - dz * L;
    const sq = t.nearest(sx, sz, {});
    if (!sq || Math.abs(sq.d) > t.at(RT.hw, sq.s) + 1.5) continue;
    let blocked = false;
    for (let k = 0.5; k < L - 0.3 && !blocked; k += 0.25) for (const h of world.queryProps(sx + dx * k, sz + dz * k, 0.45, [])) { if (h.soft || h.id === c.o.id) continue; blocked = true; break; }
    if (blocked) continue;
    const k = kMaxAbs(c.s - 45, c.s + 15), score = k * 100 - grp.length * 0.3;
    if (!best || score < best.score) best = { score, s: c.s, line: { start: { x: sx, z: sz }, heading: Math.atan2(-dz, dx) } };
  }
  return best;
}

// pairs of hard props 1.0–2.6 m apart (a gap the bike can be wedged in), near the trail
let _pairs = null;
function findWedge(sd) {
  if (!_pairs) {
    _pairs = [];
    const hard = world.props().filter((p) => !p.soft && !p.breakable && (p.kind === 'tree' || p.kind === 'rock') && (p.shape || 'circle') === 'circle');
    for (const a of hard) {
      const q = t.nearest(a.x, a.z, {}); if (!q || Math.abs(q.d) > t.at(RT.hw, q.s) + 6) continue;
      for (const b of world.queryProps(a.x, a.z, 2.8, [])) {
        if (b.id <= a.id || b.soft || b.breakable) continue;
        const pb = world.props().find((p) => p.id === b.id); if (!pb || (pb.shape || 'circle') !== 'circle') continue;
        const gap = Math.hypot(pb.x - a.x, pb.z - a.z) - a.r - pb.r;
        if (gap > 0.15 && gap < 0.75) _pairs.push({ a, b: pb, gap });
      }
    }
  }
  if (!_pairs.length) return null;
  const r1 = ((sd * 2654435761) >>> 0) / 4294967296, r2 = ((sd * 40503 + 12345) % 1000) / 1000, r3 = ((sd * 7919 + 17) % 997) / 997;
  const P = _pairs[Math.floor(r1 * _pairs.length)];
  const mx = (P.a.x + P.b.x) / 2, mz = (P.a.z + P.b.z) / 2;
  const lx = P.b.x - P.a.x, lz = P.b.z - P.a.z, L = Math.hypot(lx, lz);
  let nx = -lz / L, nz = lx / L; // perpendicular to the pair
  if (r3 < 0.5) { nx = -nx; nz = -nz; }
  const ang = (r2 - 0.5) * 1.2; // ±34°
  const ax = nx * Math.cos(ang) - nz * Math.sin(ang), az = nx * Math.sin(ang) + nz * Math.cos(ang);
  const x = mx - ax * 7, z = mz - az * 7;
  for (let k = 0.5; k < 5.5; k += 0.5) if (world.queryProps(x + ax * k, z + az * k, 0.5, []).some((h) => !h.soft)) return null;
  return { x, z, heading: Math.atan2(-az, ax), v: (12 + 12 * r3) / 3.6, info: { gap: +P.gap.toFixed(2), kinds: `${P.a.kind}+${P.b.kind}`, ang: +(ang * 57.3).toFixed(0) } };
}

// ── bike ──
function makeBike(id) {
  const specs = specsFor(id) || { id }; if (!specs.id) specs.id = id;
  const model = buildPlaceholder({ id, specs });
  const engine = new EngineSim(specs, { seed: 7 });
  const phys = new BikePhysics({ geometry: model.geometry, specs, engine, ground: world, assist: opt.assist });
  phys.autoClutch = true;
  const assist = new TrailAssist(RT);
  assist.enabled = opt.trailAssist !== '0';
  return { id, specs, engine, phys, assist };
}
function place(B, { x, z, heading, speed = 0, gear = null }) {
  const { phys: p, engine: eng } = B;
  p.respawn({ position: { x, y: world.height(x, z), z }, heading }, { speed, gear: gear || 0 });
  if (!gear) p.setGear(0);
  if (gear) { const om = p.ratioFor(gear) * p.rear.omega; eng.omega = Math.max(om, eng.omega); eng.rpm = (eng.omega * 30) / Math.PI; }
  if (!eng.running && !eng.starting) eng.start();
  for (let i = 0; i < 400 && !eng.running; i++) eng.step(DT, { throttle: 0, loadTorque: 0, clutch: 1 });
  B.assist.reset();
}
function gearFor(B, v) { const p = B.phys, red = B.engine.redlineRpm; for (let g = 1; g <= p.tr.gears; g++) { const rpm = (p.ratioFor(g) * (v / p.rear.r) * 30) / Math.PI; if (rpm < red * 0.72) return g; } return p.tr.gears; }
function setup(B, S) {
  const at = (s, lat = 0) => { const P = t.sample(s); return { x: P.x + Math.sin(P.heading) * lat, z: P.z + Math.cos(P.heading) * lat, heading: P.heading }; };
  const v = (S.kmh || 0) / 3.6, gear = v > 0.5 ? gearFor(B, v) : null;
  let info = {};
  if (S.kind === 'corner') { const c = findCorner(S.sign, S.kmh); info = { cornerS: c.s, cornerLen: c.s1 - c.s, R: +c.R.toFixed(1) }; place(B, { ...at(c.s - c.runup), speed: v, gear }); }
  else if (S.kind === 'hairpin') { const c = findHairpin(); info = { cornerS: c.s, cornerLen: 40, R: +c.R.toFixed(1) }; place(B, { ...at(c.s - c.runup), speed: v, gear }); }
  else if (S.kind === 'sbends') { const c = findSBends(); info = { s: c.s }; place(B, { ...at(c.s - 15), speed: v, gear }); }
  else if (S.kind === 'straight') { const c = findStraight(160); info = { s: c.s }; place(B, { ...at(c.s), speed: v, gear }); }
  else if (S.kind === 'tree') { const c = findTree(S.dist); if (!c) return { error: 'no tree' }; info = { tree: c.tree }; place(B, { x: c.start.x, z: c.start.z, heading: c.heading, speed: v, gear }); }
  else if (S.kind === 'treeline') { const c = findTreeLine(S.deg); if (!c) return { error: 'no tree line' }; info = { s: c.s }; place(B, { x: c.line.start.x, z: c.line.start.z, heading: c.line.heading, speed: v, gear }); }
  else if (S.kind === 'wedge') {
    let c = null; for (let k = 0; k < 40 && !c; k++) c = findWedge(seed + k * 101);
    if (!c) return { error: 'no wedge' };
    info = c.info; place(B, { x: c.x, z: c.z, heading: c.heading, speed: c.v, gear: gearFor(B, c.v) });
  }
  else if (S.kind === 'lost') {
    const md = world.mapData(5); const cr = md.creek;
    let x, z, s0;
    for (let k = 0; k < 200; k++) {
      if (rnd() < 0.33) { const i = 2 * Math.floor(rnd() * (cr.length / 2)); x = cr[i] + urand(-2, 2); z = cr[i + 1] + urand(-2, 2); const q = t.nearest(x, z, {}); if (!q || q.s < 1150 || q.s > 1660 || Math.abs(q.d) < 6) continue; s0 = q.s; }
      else { s0 = urand(1180, 1640); const P = t.sample(s0), lat = (rnd() < 0.5 ? -1 : 1) * urand(6, 28); x = P.x + Math.sin(P.heading) * lat; z = P.z + Math.cos(P.heading) * lat; }
      const q = t.nearest(x, z, {});
      if (q && Math.abs(q.d) > 5) break;
    }
    const q = t.nearest(x, z, {}) || { s: t.nearestGlobal(x, z).s, d: 99 };
    const v0 = urand(0, 8), hd = t.sample(q.s).heading + urand(-1.6, 1.6);
    info = { s: Math.round(q.s), d: +q.d.toFixed(1), x: +x.toFixed(1), z: +z.toFixed(1) };
    place(B, { x, z, heading: hd, speed: v0, gear: v0 > 0.5 ? gearFor(B, v0) : null });
  }
  else if (S.kind === 'start-line') { const st = RT.start; const P = t.nearest(st.position.x, st.position.z, {}); place(B, { ...at(P.s), speed: 0 }); info = { s: P.s, trailLen: t.length }; }
  return info;
}

// ── player (ride-human.mjs Player, sim-time version) ──
const LOOK = [2, 4, 6, 8, 10, 13, 16, 20, 25, 30, 36, 43, 50, 60, 70, 85];
class Player {
  constructor(prof, scen) { this.P = PROFILE[prof]; this.prof = prof; this.scen = scen; this.held = new Set(); this.pending = new Map(); this.taps = []; this.offset = 0; this.cruise = scen.cruise; this.manual = null; this.stuckT = 0; this.padLean = 0; this.padHist = []; this.lastShift = 0; this.steerState = 0; this.rateEst = 0.45; this.target = null; }
  delay() { return urand(this.P.react[0], this.P.react[1]) / 1000; }
  key(k, down) { if (down) this.held.add(k); else this.held.delete(k); }
  releaseAll() { this.held.clear(); this.pending.clear(); this.taps = []; }
  apply(want, now) {
    for (const [k, v] of Object.entries(want)) {
      const cur = this.held.has(k) ? 1 : 0, pend = this.pending.get(k);
      if (v !== cur) { if (!pend || pend.val !== v) this.pending.set(k, { val: v, at: now + this.delay() }); }
      else if (pend && pend.val !== v) this.pending.delete(k);
    }
    for (const [k, pnd] of [...this.pending]) if (now >= pnd.at) { this.key(k, !!pnd.val); this.pending.delete(k); }
    for (const tp of [...this.taps]) {
      if (!tp.down && now >= tp.at) { this.key(tp.key, true); tp.down = true; }
      if (tp.down && now >= tp.at + tp.hold) { this.key(tp.key, false); this.taps.splice(this.taps.indexOf(tp), 1); }
    }
  }
  scheduleTap(key, now, hold = 0.09) { if (!this.taps.some((x) => x.key === key)) this.taps.push({ key, at: now + this.delay(), hold }); }
  decide(S, now) {
    const P = this.P;
    const want = { KeyW: 0, KeyS: 0, Space: 0, KeyA: 0, KeyD: 0 };
    if (S.crashed) return { want, pad: { lean: 0, rt: 0, lt: 0, a: 0 } };
    const v = Math.max(0, S.fwd), L = Math.max(P.lookMin, v * P.look);
    const pick = (dist) => { let i = 0; while (i < LOOK.length - 1 && LOOK[i + 1] <= dist) i++; return S.pts[i]; };
    let tx, tz;
    if (this.target) { tx = this.target.x; tz = this.target.z; }
    else { const [px, pz, ph] = pick(L); tx = px + Math.sin(ph) * this.offset; tz = pz + Math.cos(ph) * this.offset; }
    const alpha = wrapPi(Math.atan2(-(tz - S.z), tx - S.x) - S.yaw);
    let padLean = 0;
    if (P.pad) padLean = clamp(-alpha * P.steerGain, -1, 1);
    else if (!P.tap) {
      if (this.steerState === 0 && Math.abs(alpha) > P.steerOn) this.steerState = Math.sign(alpha);
      else if (this.steerState !== 0 && this.steerState * alpha < P.steerOff) this.steerState = 0;
      if (this.steerState > 0) want.KeyA = 1; else if (this.steerState < 0) want.KeyD = 1;
    } else {
      const steering = this.held.has('KeyA') || this.held.has('KeyD');
      if (steering && v > 3) this.rateEst += (clamp(Math.abs(S.yawRate || 0), 0.2, 1.4) - this.rateEst) * 0.04;
      if (Math.abs(alpha) > P.steerOn && !this.taps.some((x) => x.key === 'KeyA' || x.key === 'KeyD')) {
        const k = alpha > 0 ? 'KeyA' : 'KeyD';
        const hold = clamp((Math.abs(alpha) / Math.max(0.3, this.rateEst)) * 0.9, 0.08, 0.7);
        if (Math.abs(alpha) > 0.35) want[k] = 1; else this.scheduleTap(k, now, hold);
      }
      for (const x of this.taps) if (x.key === 'KeyA' || x.key === 'KeyD') delete want[x.key];
    }
    let vT = this.cruise, vAllowedMin = Infinity;
    for (let i = 0; i < LOOK.length; i++) {
      const dd = LOOK[i]; if (dd > P.view) break;
      const k = Math.abs(S.pts[i][3]); if (k < 1e-3) continue;
      const vc = Math.sqrt(P.aLat / k), va = Math.sqrt(vc * vc + 2 * P.aBrake * Math.max(0, dd - v * 0.3));
      vAllowedMin = Math.min(vAllowedMin, va);
    }
    for (const [, ahead, , vmax] of S.feats) if (vmax && ahead < P.view) vAllowedMin = Math.min(vAllowedMin, Math.sqrt(vmax * vmax + 2 * P.aBrake * Math.max(0, ahead - 3)) + (this.prof === 'novice' ? 3 : 0));
    if (Math.abs(alpha) > 0.7) vT = Math.min(vT, 5);
    const vGoal = Math.min(vT, vAllowedMin);
    if (v < vGoal - P.band) want.KeyW = 1;
    else if (v < vGoal + P.band && this.held.has('KeyW')) want.KeyW = 1;
    if (v > vGoal + P.band + 1.5) { want.KeyW = 0; want.KeyS = 1; if (P.brakeBoth || v > vGoal + 6) want.Space = 1; }
    const pad = { lean: padLean, rt: want.KeyW ? clamp((vGoal - v) / 4, 0.35, 1) : 0, lt: want.KeyS ? 0.8 : 0, a: want.Space };
    return { want, pad, alpha, vGoal };
  }
  gears(S, now, B) {
    const P = this.P;
    if (S.crashed || !S.running || now - this.lastShift < 0.6 || S.shiftT > 0) return;
    if (S.gear === 0 && this.held.has('KeyW')) { this.scheduleTap('KeyE', now); this.lastShift = now; return; }
    if (!S.grounded) return;
    if (S.rpm > S.red * P.shiftUp && S.gear < S.gears && this.held.has('KeyW')) { this.scheduleTap('KeyE', now); this.lastShift = now; return; }
    if (P.useQ && S.gear > 1 && S.rpm < S.red * P.shiftDown) { this.scheduleTap('KeyQ', now); this.lastShift = now; }
  }
}

function sense(B, tree) {
  const p = B.phys, e = B.engine;
  let qq = t.nearest(p.pos.x, p.pos.z, {});
  if (!qq) { const g = t.nearestGlobal(p.pos.x, p.pos.z); qq = { s: g.s, d: 99 }; }
  const pts = LOOK.map((dd) => { const P = t.sample(qq.s + dd); return [P.x, P.z, P.heading, P.kappa]; });
  const feats = [];
  for (const F of RT.features) { if (F.type === 'start') continue; const a = t.wrapS(F.s0 - qq.s); if (a < 70) feats.push([F.type, a, F.len, F.vmax || 0]); }
  return { x: p.pos.x, z: p.pos.z, yaw: p.yaw, yawRate: p.yawRate, v: p.speed, fwd: p.forwardSpeed, gear: p.gear, gears: p.tr.gears, rpm: e.rpm, red: e.redlineRpm, running: e.running, crashed: p.crashed, grounded: p.grounded, s: qq.s, d: qq.d, hw: t.at(RT.hw, qq.s), pts, feats, shiftT: p._shiftT || 0, tree };
}

// ── playtest.mjs PT.decide port (keys only; same constants) ──
function ptDecide(B, input, D, dt) {
  const p = B.phys, e = B.engine, inS = input.state;
  const keys = { KeyW: 0, KeyS: 0, Space: 0, KeyA: 0, KeyD: 0, KeyI: 0, KeyK: 0 };
  const taps = [];
  D.shiftT = Math.max(0, D.shiftT - dt);
  if (p.crashed || !e.running) return { keys, taps };
  const v = Math.max(0, p.forwardSpeed ?? p.speed);
  const q = t.nearest(p.pos.x, p.pos.z, {}) || { s: t.nearestGlobal(p.pos.x, p.pos.z).s };
  const L = Math.min(24, Math.max(6, 4.5 + 0.65 * v));
  const tg = t.sample(q.s + L);
  const dx = tg.x - p.pos.x, dz = tg.z - p.pos.z;
  const alpha = wrapPi(Math.atan2(-dz, dx) - p.yaw);
  const k = (2 * Math.sin(alpha)) / Math.max(4, Math.hypot(dx, dz));
  const P = p.P, G = 9.81;
  const kKin = (Math.tan(p.c.maxLock) * Math.cos(p.c.rake)) / p.c.wheelbase;
  let aMax = Math.min(G * Math.tan(P.leanMax), v * v * kKin + 0.05, v * P.maxYawRate + 0.05);
  if (p._aCapF > 0) aMax = Math.min(aMax, Math.max(1.5, p._aCapF * 0.97));
  let want = clamp((-k * v * v) / Math.max(0.3, aMax), -1, 1);
  if (v < 1.5) want = clamp(-alpha * 2, -1, 1);
  const LAT = 0.5 * G, DEC = 4.0, VMAX = 36;
  let vT = VMAX;
  for (let d = 0; d < 90; d += 2) { const kap = Math.abs(t.at(t.kappa, q.s + d)); const vc = Math.sqrt(LAT / Math.max(kap, 1e-4)); vT = Math.min(vT, Math.sqrt(vc * vc + 2 * DEC * Math.max(0, d - 4))); }
  let pitch = 0;
  for (const F of RT.features) {
    if (!F.vmax || F.type === 'start') continue;
    const ahead = t.wrapS(F.s0 - q.s), inside = t.wrapS(q.s - F.s0) < F.len;
    const lim = inside ? F.vmax : ahead < 100 ? Math.sqrt(F.vmax * F.vmax + 2 * DEC * Math.max(0, ahead - 6)) : Infinity;
    if (lim < vT) vT = lim;
    if (F.type === 'logs' || F.type === 'rockgarden') for (const off of F.type === 'logs' ? [3, 11] : [0]) { const a2 = t.wrapS(F.s0 + off - q.s) - 1.9; if (a2 > 0 && a2 < 3.2) pitch = 1; }
  }
  if (Math.abs(alpha) > 0.6) vT = Math.min(vT, 6);
  if (p.grounded) {
    if (v < vT - 0.3) keys.KeyW = 1;
    if (v > vT + 1.0) { keys.KeyW = 0; keys.KeyS = 1; if (v > vT + 4) keys.Space = 1; }
    if (pitch > 0) { keys.KeyI = 1; keys.KeyW = 1; keys.KeyS = 0; keys.Space = 0; }
    if (p.wheelieAngle > 0.2) { keys.KeyW = 0; keys.KeyK = 1; keys.KeyI = 0; }
  } else keys.KeyW = v < vT ? 1 : 0;
  const err = want - inS.lean, band = 0.07;
  const same = Math.sign(want) === Math.sign(inS.lean) || Math.abs(inS.lean) < 0.05;
  if (Math.abs(want) < 0.04 && Math.abs(inS.lean) < 0.1) { /* hands off */ }
  else if (opt.ptFix !== '0' && Math.abs(alpha) > 0.5 && v > 1.5) keys[alpha > 0 ? 'KeyA' : 'KeyD'] = 1;
  else if (opt.ptFix !== '0' && same && Math.abs(inS.lean) > Math.abs(want) + band) { /* let go */ }
  else if (err > band) keys.KeyD = 1;
  else if (err < -band) keys.KeyA = 1;
  else if (Math.abs(want) > 0.9) keys[want > 0 ? 'KeyD' : 'KeyA'] = 1;
  else if (Math.sign(want) === Math.sign(inS.lean) && Math.abs(want) > Math.abs(inS.lean)) keys[want > 0 ? 'KeyD' : 'KeyA'] = 1;
  const red = e.redlineRpm || 7000, gears = p.tr?.gears || 5;
  if (p.gear === 0 && D.shiftT <= 0) { taps.push('KeyE'); D.shiftT = 0.3; }
  else if (p.grounded && D.shiftT <= 0 && !(p._shiftT > 0)) {
    if (keys.KeyW && e.rpm > red * 0.94 && p.gear < gears) { taps.push('KeyE'); D.shiftT = 0.45; }
    else if (p.gear > 1 && (e.rpm < red * 0.42 || (keys.KeyS && e.rpm < red * 0.6))) { taps.push('KeyQ'); D.shiftT = 0.35; }
  }
  return { keys, taps };
}

// ── one run ──
function run(B, prof, name, sd) {
  const scen = SCENARIOS[name];
  seed = sd * 7919 + name.length * 31 + prof.length;
  const info = setup(B, scen.setup);
  if (info.error) return { error: info.error };
  const p = B.phys, eng = B.engine, input = new RideInput(null);
  PAD.connected = false; PAD.axes[0] = 0;
  if (PROFILE[prof].pad) setPad({ lean: 0, rt: 0, lt: 0 });
  const pl = new Player(prof, scen);
  const T = [];
  let loopProg = 0, loopLastS = null, loopDone = null, offT = null, backOnT = null, phase = 0, phaseT = 0, autoFirst = true, dcs = null;
  const tree = info.tree || null;
  const steps = Math.round(scen.dur / DT);
  const PTm = PROFILE[prof].pt ? { D: { shiftT: 0 }, block: 2 + (rnd() < 0.5 ? 1 : 0), wait: Math.floor(rnd() * 40), slowT: 0 } : null;
  for (let i = 0; i < steps && loopDone == null; i++) {
    const now = i * DT;
    if (PTm && i % PTm.block === 0) {
      // playtest player: keys straight from PT.decide (no reaction delay), gear taps applied at once
      const d = i < PTm.wait ? { keys: {}, taps: [] } : ptDecide(B, input, PTm.D, PTm.block * DT);
      pl.held.clear();
      for (const [k, on] of Object.entries(d.keys)) if (on) pl.held.add(k);
      for (const k of d.taps) { if (k === 'KeyE') { autoFirst = false; B.as = { hold: 3 }; if (p.gear === 0) p.setGear(1); else p.shiftUp(); } else if (k === 'KeyQ' && p.gear > 1) p.shiftDown(); }
      if (p.speed < 0.6 && pl.held.has('KeyW')) PTm.slowT += PTm.block * DT; else PTm.slowT = 0;
      if (PTm.slowT > 8) { PTm.slowT = 0; pl.rPress = (pl.rPress || 0) + 1; const g = t.nearestGlobal(p.pos.x, p.pos.z); const P = t.sample(g.s); place(B, { x: P.x, z: P.z, heading: P.heading, speed: 0 }); }
    }
    if (i % 3 === 0) {
      const S = sense(B, tree);
      if ((scen.script === 'loop' || scen.script === 'lost') && Number.isFinite(S.s) && !S.crashed) {
        if (loopLastS != null) { let ds = S.s - loopLastS; if (ds < -t.length / 2) ds += t.length; else if (ds > t.length / 2) ds -= t.length; if (Math.abs(ds) < 30) loopProg += ds; }
        loopLastS = S.s;
        if (loopProg >= (scen.script === 'lost' ? 120 : t.length - 8)) loopDone = now;
      }
      if (scen.script === 'lost' && backOnT == null && Math.abs(S.d) < S.hw) backOnT = now;
      if (scen.script === 'offtrack') {
        pl.offset = now > 2 && now < 6 ? 14 : 0;
        if (Math.abs(S.d) > S.hw && offT == null && now > 2) offT = now;
        if (offT != null && backOnT == null && now > 6 && Math.abs(S.d) < S.hw) backOnT = now;
      } else if (scen.script === 'stuck') {
        if (phase === 0) pl.target = S.tree ? { x: S.tree.x, z: S.tree.z } : null;
        if (phase === 0 && S.v < 0.5 && now > 1.0) pl.stuckT += 0.05;
        if (phase === 0 && pl.stuckT > 1.2) { phase = 1; phaseT = now; }
      } else if (scen.script === 'wedge') {
        if (!pl.manual) pl.manual = { kind: 'straight', until: 99, at: now };
        pl.cruise = 30;
      } else if (scen.script === 'glance') {
        if (!pl.manual && now < 3.8 && !pl.handsOff) { pl.handsOff = true; pl.manual = { kind: 'straight', until: 3.8, at: now }; }
      }
      if (PTm) { /* keys set above */ } else if (phase === 1) {
        const k = now - phaseT; pl.target = null;
        let keys;
        if (k < 1.5) keys = { KeyS: 1, KeyW: 0, KeyA: 0, KeyD: 0 };
        else if (k < 4.0) keys = { KeyS: 0, KeyW: 1, KeyA: 1, KeyD: 0 };
        else if (k < 5.5) keys = { KeyS: 0, KeyW: 1, KeyA: 0, KeyD: 1 };
        else keys = { KeyS: 0, KeyW: 0, KeyA: 0, KeyD: 0 };
        if (S.v > 1.5 && k > 1.5 && !pl.freed) pl.freed = now;
        for (const [kk, vv] of Object.entries(keys)) pl.key(kk, !!vv);
      } else if (!S.crashed) {
        if (scen.script !== 'stuck' && pl.held.has('KeyW') && S.v < 0.8 && S.running) {
          pl.stuckT += 0.05;
          if (pl.stuckT > pl.P.stuckR) { pl.stuckT = 0; pl.rPress = (pl.rPress || 0) + 1; const g = t.nearestGlobal(p.pos.x, p.pos.z); const P = t.sample(g.s); place(B, { x: P.x, z: P.z, heading: P.heading, speed: 0 }); autoFirst = true; }
        } else pl.stuckT = Math.max(0, pl.stuckT - 0.05);
        dcs = pl.decide(S, now);
        pl.gears(S, now, B);
        if (pl.manual && now < pl.manual.until) {
          const keys = { KeyW: S.v < pl.cruise + 0.3 ? 1 : 0, KeyS: 0, Space: 0, KeyA: 0, KeyD: 0 };
          for (const [kk, vv] of Object.entries(keys)) pl.key(kk, !!vv);
          for (const [kk] of pl.pending) if (kk in keys) pl.pending.delete(kk);
          pl.apply({}, now);
          if (pl.P.pad) setPad({ lean: 0, rt: keys.KeyW ? 0.6 : 0, lt: 0 });
        } else if (pl.P.pad) {
          pl.padHist.push([now, dcs.pad]);
          const dly = pl.delay();
          while (pl.padHist.length > 1 && pl.padHist[1][0] <= now - dly) pl.padHist.shift();
          const tgt = pl.padHist[0][1];
          pl.padLean += (tgt.lean - pl.padLean) * Math.min(1, 0.05 / pl.P.thumbLag);
          setPad({ lean: pl.padLean, rt: tgt.rt, lt: tgt.lt, a: tgt.a });
          pl.apply({}, now);
        } else pl.apply(dcs.want, now);
        if (pl.manual && now >= pl.manual.until) pl.manual = null;
      } else pl.releaseAll();
    }
    // gear taps → shifts (ride.js _onEvent)
    for (const k of PTm ? [] : ['KeyE', 'KeyQ']) {
      const was = B._prevKeys?.has(k), is = pl.held.has(k);
      if (is && !was) { if (k === 'KeyE') { autoFirst = false; B.as = { hold: 3 }; if (p.gear === 0) p.setGear(1); else p.shiftUp(); } else if (p.gear > 1) p.shiftDown(); }
    }
    B._prevKeys = new Set(pl.held);
    input.down.clear();
    for (const k of pl.held) input.down.add(k);
    const ins = input.update(DT, { airborne: !p.grounded, speed: p.speed || 0 });
    const pi = p.input;
    pi.throttle = ins.throttle; pi.frontBrake = ins.frontBrake; pi.rearBrake = ins.rearBrake; pi.lean = ins.steer ?? ins.lean; pi.pitch = ins.pitch; pi.clutch = ins.clutch; pi.curvature = null;
    if (autoFirst) { if (p.gear !== 0 || p.speed > 2) autoFirst = false; else if (pi.throttle > 0.15 && eng.running && p.autoClutch) { p.setGear(1); autoFirst = false; } }
    if (!eng.running && !eng.starting && !p.crashed) eng.start();
    if (!p.tr.auto2 && opt.assist !== 'sim') assistShift(B.as ||= {}, p, eng, DT); // the game's default gearbox setting
    B.assist.update(DT, p, PROFILE[prof].pad ? 'pad' : 'kb');
    p.step(DT);
    p.takeEvents?.();
    if (p.crashed) { p.crashT = (p.crashT || 0) + DT; if (p.crashT > 1.5) { const g = t.nearestGlobal(p.pos.x, p.pos.z); const P = t.sample(g.s); place(B, { x: P.x, z: P.z, heading: P.heading, speed: 0 }); autoFirst = true; B.crashes = (B.crashes || 0) + 1; } }
    const q = t.nearest(p.pos.x, p.pos.z, {});
    const th = q ? t.sample(q.s).heading : NaN;
    T.push({ t: now, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), y: +p.pos.y.toFixed(2), gy: +world.height(p.pos.x, p.pos.z).toFixed(2), gr: p.grounded ? 1 : 0, rev: p.reversing ? 1 : 0, sf: p.surface, d: q ? q.d : NaN, hw: q ? t.at(RT.hw, q.s) : NaN, s: q ? q.s : NaN, v: p.speed, thr: pi.throttle, lean: pi.lean, yaw: p.yaw, th, yr: p.yawRate, contact: p.contact && p.time - p.contact.t < 0.25 ? 1 : 0, ar: p.assistYaw || 0, crashed: p.crashed, keys: [...pl.held].join('') });
  }
  const a = analyse(T);
  a.setup = info;
  if (scen.script === 'offtrack') { a.offAt = offT; a.backOnAfterS = backOnT != null && offT != null ? +(backOnT - 6).toFixed(2) : null; }
  if (scen.script === 'loop') {
    a.loopS = loopDone != null ? +loopDone.toFixed(1) : null; a.loopProgressM = Math.round(loopProg);
    // longest stretch off the ridden width (crash time excluded) and where it began
    let run = 0, best = 0, at = null, s0 = null;
    for (const r of T) { const off = !r.crashed && (!Number.isFinite(r.d) || Math.abs(r.d) > r.hw); if (off) { if (!run) s0 = r.s; run += DT; if (run > best) { best = run; at = s0; } } else if (!r.crashed) run = 0; }
    a.worstOffS = +best.toFixed(1); a.worstOffAtS = at != null && Number.isFinite(at) ? Math.round(at) : null;
  }
  if (scen.script === 'stuck') a.freed = !!pl.freed;
  if (scen.script === 'lost') { a.backOnS = backOnT != null ? +backOnT.toFixed(1) : null; a.recoverS = loopDone != null ? +loopDone.toFixed(1) : null; }
  a.rPress = pl.rPress || 0; a.crashes = B.crashes || 0; B.crashes = 0;
  if (opt.trace) fs.writeFileSync(`${opt.trace}-${B.id}-${prof}-${name}-${sd}.json`, JSON.stringify(T.filter((_, i) => i % 2 === 0)));
  return a;
}

function analyse(T) {
  let off = 0, on = 0, sq = 0, n = 0;
  for (const r of T) { if (r.crashed) continue; if (Number.isFinite(r.d)) { sq += r.d * r.d; n++; if (Math.abs(r.d) > r.hw) off += DT; else on += DT; } else { off += DT; sq += 26 * 26; n++; } }
  // pins: throttle > 0.3, < 1 m/s, a prop contact within 0.5 s, > 0.5 s at a stretch
  let pins = 0, run = 0, lastC = -1e9, pinMax = 0;
  for (const r of T) { if (r.contact) lastC = r.t; if (!r.crashed && r.thr > 0.3 && r.v < 1 && r.t - lastC < 0.5) { run += DT; pinMax = Math.max(pinMax, run); if (run > 0.5 && run - DT <= 0.5) pins++; } else run = 0; }
  // assist opposing the rider (yaw contribution against a held steer)
  let opp = 0, oppEv = 0, oppRun = 0;
  for (const r of T) { const fight = Math.abs(r.lean) > 0.3 && Math.abs(r.ar) > 0.05 && Math.sign(r.ar) === Math.sign(r.lean); /* lean + = right = yaw − */ if (fight) { opp += DT; oppRun += DT; if (oppRun > 0.1 && oppRun - DT <= 0.1) oppEv++; } else oppRun = 0; }
  // steer reversals per km (sign flips of |lean| > 0.3)
  let rev = 0, last = 0, dist = 0;
  for (let i = 1; i < T.length; i++) { const r = T[i]; dist += r.v * DT; const sg = Math.abs(r.lean) > 0.3 ? Math.sign(r.lean) : 0; if (sg && last && sg !== last) rev++; if (sg) last = sg; }
  // heading overshoot after a steer release: heading change in the turn's direction during the 1 s after
  // the rider lets go, beyond the trail tangent's own change (keeps turning by itself = overshoot)
  const over = [];
  for (let i = 1; i < T.length; i++) {
    const a = T[i - 1], b = T[i];
    if (!(Math.abs(a.lean) > 0.3 && Math.abs(b.lean) <= 0.3) || b.v < 4) continue;
    const dir = -Math.sign(a.lean); // yaw + = left; lean + = right
    let j = i; while (j < T.length && T[j].t - b.t < 1 && Math.abs(T[j].lean) <= 0.3) j++;
    if (j >= T.length || !Number.isFinite(b.th) || !Number.isFinite(T[j].th)) continue;
    const dh = wrapPi(T[j].yaw - b.yaw) - wrapPi(T[j].th - b.th);
    over.push(Math.max(0, dir * dh) * D);
  }
  over.sort((x, y) => x - y);
  const m = (arr) => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : 0);
  return {
    frames: T.length, devRms: +Math.sqrt(sq / Math.max(1, n)).toFixed(2), offTrackPct: +((100 * off) / Math.max(1e-6, off + on)).toFixed(1),
    devMax: +Math.max(...T.map((r) => (Number.isFinite(r.d) ? Math.abs(r.d) : 0))).toFixed(1), pins, pinMaxS: +pinMax.toFixed(2),
    assistOppS: +opp.toFixed(2), assistOppEv: oppEv, revPerKm: +(rev / Math.max(0.05, dist / 1000)).toFixed(1),
    overshootDeg: { mean: +m(over).toFixed(2), p90: +(over[Math.floor(over.length * 0.9)] || 0).toFixed(2), n: over.length },
    vMeanKmh: +(m(T.map((r) => r.v)) * 3.6).toFixed(1), assistS: +(T.filter((r) => Math.abs(r.ar) > 0.02).length * DT).toFixed(1),
  };
}

// ── main ──
const out = { opt, results: [] };
const t0 = Date.now();
for (const id of BIKES) {
  const B = makeBike(id);
  for (const prof of PROFILES) for (const name of SCEN) for (const sd of SEEDS) {
    const a = run(B, prof, name, sd);
    out.results.push({ bike: id, prof, name, seed: sd, a });
    if (opt.quiet !== '1') console.log(`${id.padEnd(8)} ${prof.padEnd(12)} ${name.padEnd(12)} s${sd} dev ${a.devRms}/${a.devMax} off ${a.offTrackPct}% pins ${a.pins} (${a.pinMaxS}s) ${a.backOnAfterS != null ? `backOn ${a.backOnAfterS}s ` : ''}${a.loopS !== undefined ? `loop ${a.loopS ?? a.loopProgressM + ' m'} ` : ''}rev/km ${a.revPerKm} over ${a.overshootDeg?.mean}/${a.overshootDeg?.p90}° opp ${a.assistOppEv}/${a.assistOppS}s assist ${a.assistS}s v ${a.vMeanKmh}${a.freed != null ? ` freed ${a.freed}` : ''}${a.worstOffS ? ` worstOff ${a.worstOffS}s@${a.worstOffAtS}` : ''}${a.recoverS !== undefined ? ` [${a.setup?.s}/${a.setup?.d}] backOn ${a.backOnS} recover ${a.recoverS}` : ''}${a.crashes ? ` CRASH ${a.crashes}` : ''}${a.rPress ? ` R ${a.rPress}` : ''}${a.error ? ' ' + a.error : ''}`);
  }
}
// summary per profile over route scenarios (ride-accept A-T4..6 weighting: frames)
const ROUTE = new Set(['corner-L-30', 'corner-R-30', 'corner-L-60', 'corner-R-60', 'corner-L-90', 'corner-R-90', 's-bends', 'hairpin', 'loop']);
for (const prof of PROFILES) {
  const xs = out.results.filter((r) => r.prof === prof && ROUTE.has(r.name) && !r.a.error);
  if (!xs.length) continue;
  const w = xs.reduce((m, x) => m + x.a.frames, 0);
  const offp = xs.reduce((m, x) => m + x.a.offTrackPct * x.a.frames, 0) / w, dev = Math.sqrt(xs.reduce((m, x) => m + x.a.devRms ** 2 * x.a.frames, 0) / w);
  const ov = xs.reduce((m, x) => m + x.a.overshootDeg.mean, 0) / xs.length, rv = xs.reduce((m, x) => m + x.a.revPerKm, 0) / xs.length, opp = xs.reduce((m, x) => m + x.a.assistOppEv, 0);
  out[prof] = { offPct: +offp.toFixed(1), devRms: +dev.toFixed(2), overshootMean: +ov.toFixed(2), revPerKm: +rv.toFixed(1), assistOppEv: opp };
  console.log(`SUMMARY ${prof}: off ${offp.toFixed(1)} % dev ${dev.toFixed(2)} m · overshoot ${ov.toFixed(2)}° · rev/km ${rv.toFixed(1)} · assist-opposes events ${opp}`);
}
const bo = out.results.filter((r) => r.name === 'offtrack' && !r.a.error).map((r) => r.a.backOnAfterS);
if (bo.length) console.log(`SUMMARY offtrack back-on max ${Math.max(...bo.map((x) => x ?? 99))} s (${bo.join(', ')})`);
const pn = out.results.filter((r) => /glance|stuck|wedge/.test(r.name) && !r.a.error).reduce((m, r) => m + (r.a.pins || 0), 0);
if (out.results.some((r) => /glance|stuck|wedge/.test(r.name))) { const pm = out.results.filter((r) => /glance|stuck|wedge/.test(r.name) && !r.a.error).map((r) => r.a.pinMaxS || 0); console.log(`SUMMARY pins ${pn} (max ${Math.max(...pm)} s, mean ${(pm.reduce((a, b) => a + b, 0) / pm.length).toFixed(3)} s, runs ${pm.length}, > 0.3 s: ${pm.filter((x) => x > 0.3).length})`); }
console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(out, null, 1));
{
  const lo = out.results.filter((r) => r.name === 'lost' && !r.a.error);
  if (lo.length) for (const prof of PROFILES) {
    const L = lo.filter((r) => r.prof === prof); if (!L.length) continue;
    const rec = L.map((r) => r.a.recoverS ?? 99).sort((a, b) => a - b), bo = L.map((r) => r.a.backOnS ?? 99).sort((a, b) => a - b);
    console.log(`SUMMARY lost ${prof}: n ${L.length} · back-on median ${bo[bo.length >> 1]} s, p90 ${bo[Math.floor(bo.length * 0.9)]}, max ${bo[bo.length - 1]} · 120 m recovered median ${rec[rec.length >> 1]} s, p90 ${rec[Math.floor(rec.length * 0.9)]}, max ${rec[rec.length - 1]} · not recovered in 60 s: ${L.filter((r) => r.a.recoverS == null).length}`);
  }
}
