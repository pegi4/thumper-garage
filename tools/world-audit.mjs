// World audit (PLAN §5 / Phase 1 gate): builds the real ride World in Node (no WebGL) and reports
//   · ridable width per section (min / mean of 2·hw)
//   · hard props (not soft, collidable) inside the riding corridor (|d| − r < hw + 1.5 m), per kind / section
//   · start-gate posts (≥ hw + 0.6) and checkpoint-arch feet (≥ hw + 0.8) clearance
//   · trees on the inside of corners tighter than R 40 m closer than hw + 3 m
//   · edge slopes: share of the band hw … hw + 3 m (both sides) steeper than 25° / 30°, per section
//   · on-line bumps (logs / rocks / roots) height above the bare trail inside hw
//   · performance of world.height / world.queryProps (µs per call)
//
//   node tools/world-audit.mjs [--json build/world-audit.json] [--strict 1]
// --strict 1: exit 1 when a gate fails (0 hard props in the corridor, banks > 30° within 3 m ≤ 5 %).
import fs from 'node:fs';
import path from 'node:path';
import { World } from '../src/sim/world.js';

const args = process.argv.slice(2);
const opt = { json: '', strict: '0' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];

const SOFT = new Set(['gate', 'arch', 'sign', 'hay bale', 'bale', 'tent', 'post', 'flag', 'tape', 'cone', 'banner', 'fence', 'bike']);
const D = 180 / Math.PI;
const t0 = performance.now();
const w = new World({ seed: 7 });
w.build(null);
const buildMs = performance.now() - t0;
const T = w.getTrack(), t = T.trail;
const secOf = (s) => T.sections[T.secIdx[t._idx(Math.round(t.wrapS(s) / t.step))]];
const out = { buildMs: Math.round(buildMs) };

// ── widths ──
const widths = {};
for (let s = 0; s < t.length; s += 1) {
  const S = secOf(s), hw = t.at(T.hw, s);
  const o = (widths[S.id] ||= { min: Infinity, sum: 0, n: 0 });
  o.min = Math.min(o.min, 2 * hw); o.sum += 2 * hw; o.n++;
}
out.widths = Object.fromEntries(Object.entries(widths).map(([k, o]) => [k, { min: +o.min.toFixed(2), mean: +(o.sum / o.n).toFixed(2) }]));
out.minWidth = Math.min(...Object.values(out.widths).map((o) => o.min));

// ── props ──
const props = typeof w.props === 'function' ? w.props() : w.obstacles;
const propSoft = (p) => p.soft ?? SOFT.has(p.kind);
const collidable = (p) => p.collidable !== false && p.kind !== 'tape' && p.kind !== 'flag';
const reach = (p) => {
  // distance from the trail centre line of the prop's nearest surface point (+ its radius)
  if (p.shape === 'capsule' && Number.isFinite(p.ax)) {
    let best = null;
    for (let k = 0; k <= 8; k++) {
      const x = p.ax + (p.bx - p.ax) * k / 8, z = p.az + (p.bz - p.az) * k / 8;
      const q = t.nearest(x, z, {}); if (!q) continue;
      const v = Math.abs(q.d) - p.r;
      if (!best || v < best.v) best = { v, s: q.s };
    }
    return best;
  }
  const q = t.nearest(p.x, p.z, {}); if (!q) return null;
  const r = p.shape === 'box' ? Math.min(p.hx ?? p.r, p.hz ?? p.r) : p.r;
  return { v: Math.abs(q.d) - r, s: q.s };
};
const inCorridor = [], softIn = [];
for (const p of props) {
  if (!collidable(p)) continue;
  const q = reach(p); if (!q) continue;
  const hw = t.at(T.hw, q.s);
  if (q.v < hw + 1.5) (propSoft(p) ? softIn : inCorridor).push({ kind: p.kind, sec: secOf(q.s).id, gap: +(q.v - hw).toFixed(2), x: +p.x.toFixed(1), z: +p.z.toFixed(1) });
}
const byKind = (list) => list.reduce((a, o) => { a[`${o.kind}@${o.sec}`] = (a[`${o.kind}@${o.sec}`] || 0) + 1; return a; }, {});
out.props = { total: props.length, kinds: props.reduce((a, p) => { a[p.kind] = (a[p.kind] || 0) + 1; return a; }, {}) };
out.hardInCorridor = { n: inCorridor.length, byKind: byKind(inCorridor), worst: inCorridor.sort((a, b) => a.gap - b.gap).slice(0, 12) };
out.softInCorridor = { n: softIn.length, byKind: byKind(softIn) };
out.shapes = props.reduce((a, p) => { a[p.shape || 'circle'] = (a[p.shape || 'circle'] || 0) + 1; return a; }, {});

// gate posts / arch feet
{
  const gates = props.filter((p) => p.kind === 'gate' || p.kind === 'post' && p.tag === 'gate');
  const arches = props.filter((p) => p.kind === 'arch');
  const gap = (list) => list.map((p) => { const q = reach(p); return q ? q.v - t.at(T.hw, q.s) : 99; });
  out.gatePostGap = gates.length ? +Math.min(...gap(gates)).toFixed(2) : null;
  out.archFootGap = arches.length ? +Math.min(...gap(arches)).toFixed(2) : null;
}

// trees on the inside of tight corners
{
  let n = 0; const list = [];
  for (const p of props) {
    if (p.kind !== 'tree') continue;
    const q = t.nearest(p.x, p.z, {}); if (!q) continue;
    const k = t.at(t.kappa, q.s); if (Math.abs(k) < 1 / 40) continue;
    // inside of the turn: kappa > 0 = turning left (heading increases) → inside is the left (d < 0)
    const inside = Math.sign(q.d) === -Math.sign(k);
    const hw = t.at(T.hw, q.s);
    if (inside && Math.abs(q.d) - p.r < hw + 3) { n++; if (list.length < 8) list.push({ sec: secOf(q.s).id, gap: +(Math.abs(q.d) - p.r - hw).toFixed(2), R: +(1 / Math.abs(k)).toFixed(0) }); }
  }
  out.treesInsideTightCorners = { n, sample: list };
}

// edge slopes
{
  const per = {};
  let n = 0, n25 = 0, n30 = 0;
  for (let s = 0; s < t.length; s += 1) {
    const S = secOf(s), p = t.sample(s), hw = t.at(T.hw, s);
    for (const side of [-1, 1]) for (let dd = 0.25; dd <= 3; dd += 0.5) {
      const d = side * (hw + dd);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      const e = 0.35;
      const gx = (w.heightNoBumps(x + e, z) - w.heightNoBumps(x - e, z)) / (2 * e);
      const gz = (w.heightNoBumps(x, z + e) - w.heightNoBumps(x, z - e)) / (2 * e);
      const a = Math.atan(Math.hypot(gx, gz)) * D;
      const o = (per[S.id] ||= { n: 0, n25: 0, n30: 0, max: 0 });
      o.n++; n++; o.max = Math.max(o.max, a);
      if (a > 25) { o.n25++; n25++; }
      if (a > 30) { o.n30++; n30++; }
    }
  }
  out.edgeSlope = {
    over25pct: +(100 * n25 / n).toFixed(1), over30pct: +(100 * n30 / n).toFixed(1),
    perSection: Object.fromEntries(Object.entries(per).map(([k, o]) => [k, { over25: +(100 * o.n25 / o.n).toFixed(1), over30: +(100 * o.n30 / o.n).toFixed(1), max: +o.max.toFixed(1) }])),
  };
}

// on-line bumps
{
  let maxLog = 0, maxRock = 0, maxRoot = 0;
  for (const b of w.bumps) {
    const cx = b.type === 'rock' ? b.x : b.cx, cz = b.type === 'rock' ? b.z : b.cz;
    const q = t.nearest(cx, cz, {}); if (!q) continue;
    if (Math.abs(q.d) > t.at(T.hw, q.s)) continue;
    const h = w.height(cx, cz) - w.heightNoBumps(cx, cz);
    if (b.type === 'rock') maxRock = Math.max(maxRock, h);
    else if (b.kind === 'root') maxRoot = Math.max(maxRoot, h);
    else maxLog = Math.max(maxLog, h);
  }
  // steepest face of an on-line log (rise per 5 cm along the travel direction)
  let logFace = 0;
  for (const b of w.bumps) {
    if (b.type !== 'log' || b.kind === 'root') continue;
    const q = t.nearest(b.cx, b.cz, {}); if (!q) continue;
    const p = t.sample(q.s), fx = Math.cos(p.heading), fz = -Math.sin(p.heading);
    for (let k = -40; k < 40; k++) {
      const x0 = b.cx + fx * k * 0.025, z0 = b.cz + fz * k * 0.025;
      const dh = w.height(x0 + fx * 0.025, z0 + fz * 0.025) - w.height(x0, z0);
      logFace = Math.max(logFace, Math.atan(Math.abs(dh) / 0.025) * D);
    }
  }
  out.onLineBumps = { maxLog: +maxLog.toFixed(3), maxRock: +maxRock.toFixed(3), maxRoot: +maxRoot.toFixed(3), logFaceDeg: +logFace.toFixed(1) };
}

// perf
{
  const N = 200000;
  const xs = new Float32Array(N), zs = new Float32Array(N);
  for (let i = 0; i < N; i++) { const p = t.sample((i * 7.3) % t.length); xs[i] = p.x + ((i * 13) % 7) - 3; zs[i] = p.z + ((i * 5) % 7) - 3; }
  let acc = 0;
  let a = performance.now();
  for (let i = 0; i < N; i++) acc += w.height(xs[i], zs[i]);
  out.heightUs = +((performance.now() - a) * 1000 / N).toFixed(3);
  if (typeof w.queryProps === 'function') {
    const arr = [];
    a = performance.now();
    for (let i = 0; i < N; i++) acc += w.queryProps(xs[i], zs[i], 0.45, arr).length;
    out.queryPropsUs = +((performance.now() - a) * 1000 / N).toFixed(3);
  }
  if (typeof w.sphereCast === 'function') {
    const f = { x: 0, y: 0, z: 0 }, g = { x: 0, y: 0, z: 0 };
    const M = 20000;
    a = performance.now();
    for (let i = 0; i < M; i++) { f.x = xs[i]; f.z = zs[i]; f.y = w.height(f.x, f.z) + 1.2; g.x = f.x - 4.5; g.z = f.z + 1; g.y = f.y + 0.8; acc += w.sphereCast(f, g, 0.3); }
    out.sphereCastUs = +((performance.now() - a) * 1000 / M).toFixed(2);
  }
  void acc;
}

out.gates = {
  hardPropsInCorridor: out.hardInCorridor.n === 0,
  banksOver30Within3m: out.edgeSlope.over30pct <= 5,
  minWidth6m: out.minWidth >= 5.0 - 1e-6 && Object.entries(out.widths).every(([k, o]) => o.min >= (k === 'forest' ? 5 : 6) - 0.05),
};
console.log(JSON.stringify(out, null, 1));
if (opt.json) { fs.mkdirSync(path.dirname(path.resolve(opt.json)), { recursive: true }); fs.writeFileSync(opt.json, JSON.stringify(out, null, 1)); }
if (opt.strict === '1' && !Object.values(out.gates).every(Boolean)) process.exit(1);
