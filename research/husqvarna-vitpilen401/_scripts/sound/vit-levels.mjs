// Stationary-noise check (ISO 5130 / UN R41 style: 0.5 m / 45° from the outlet, no load, rpm held at 50 % of the rated-power
// speed, idle-to-test small throttle) for every Vitpilen exhaust option (dB killers in and out), vs the published figures:
// RDW type approval (stock) and LeoVince's own stationary numbers. Also the per-layer split (exhaust / intake radiation,
// mechanical) so a level step can be traced to its source.
//   node vit-levels.mjs [vit401g1,vit401g2] [--over overrides.json] [--json out.json] [--ids a,b] [--rpm N] [--listener exhaust]
import fs from 'node:fs';
import { createEngine } from '../../../../src/audio/physical/multicyl.js';
import { compileConfig, exhaustOptions } from '../../../../src/audio/physical/config.js';
import { levelA } from '../../../../tools/engine-lab.calibrate-multi.mjs';

const NAMES = ['head', 'block', 'clutch', 'lever', 'thump', 'whine', 'cam', 'st', 'sfx', 'shell', 'hiss', 'tail', 'exRad', 'inRad'];
const deepMerge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; };
export const RPM = { vit401g1: 4500, vit401g2: 4250 };

/** A-weighted level at the listener of a steady follow-mode point (+ per-layer Pa levels @1 m before the listener) */
export function stationary(bike, ex, { rpm, thr = 0.1, knobs = {}, listener = 'exhaust', over = null, seed = 11, settle = 2, dur = 2, phys = null, intake = null } = {}) {
  const cfg = compileConfig(bike, null, { exhaust: ex, listener, knobs, intake });
  if (over && over.engine) deepMerge(cfg.engine, over.engine);
  const m = createEngine(48000, seed, cfg); m.configure(cfg); if (phys) m.setPhysics(phys); m.setMode('follow');
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const fsr = 48000, N = Math.round(dur * fsr), x = new Float64Array(N), tl = new Float32Array(128), tr = new Float32Array(128);
  for (let i = 0; i < settle * fsr; i += 128) { m.setControls(rpm, thr, thr, 0, 1, 0, 1, 0); m.render(tl, tr, 0, 128); }
  m.lvl.fill(0); m.lvlN = 0;
  for (let i = 0; i < N; i += 128) { m.setControls(rpm, thr, thr, 0, 1, 0, 1, 0); m.render(tl, tr, 0, 128); for (let k = 0; k < 128 && i + k < N; k++) x[i + k] = 0.5 * (tl[k] + tr[k]); }
  const lv = {}; for (let k = 0; k < NAMES.length; k++) lv[NAMES[k]] = +(10 * Math.log10(m.lvl[k] / Math.max(1, m.lvlN) / 4e-10 + 1e-12)).toFixed(1);
  return { LA: +levelA(x).toFixed(1), lv, rpm: Math.round(m.wMean * 30 / Math.PI), nan: m.stats.nan };
}

/** published stationary dB(A) for an option + killer state (null = none published) */
export function published(o, killer) {
  if (!o.dB) return null;
  if (o.dB.valueOpen != null) return killer === 0 ? o.dB.valueOpen : o.dB.value;
  if (o.knobs && o.knobs.killer === 1 && killer === 0) return null;
  if (o.knobs && o.knobs.killer === 0 && killer === 1) return null;
  return o.dB.value;
}

if (process.argv[1] && process.argv[1].endsWith('vit-levels.mjs')) {
  const a = process.argv.slice(2), opt = { bikes: 'vit401g1,vit401g2' };
  if (a[0] && !a[0].startsWith('--')) opt.bikes = a.shift();
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) opt[a[i].slice(2)] = a[++i];
  const over = opt.over ? JSON.parse(fs.readFileSync(opt.over, 'utf8')) : null;
  const rows = [];
  for (const bike of opt.bikes.split(',')) {
    let ref = null;
    for (const o of exhaustOptions(bike)) {
      if (opt.ids && !opt.ids.split(',').some((s) => o.id.endsWith(s))) continue;
      for (const kk of (o.knobs && o.knobs.killer != null ? [1, 0] : [null])) {
        const s = stationary(bike, o.id, { rpm: +(opt.rpm || RPM[bike]), knobs: kk == null ? {} : { killer: kk }, listener: opt.listener || 'exhaust', over: over && over[bike] });
        if (o.kind === 'stock' && kk == null) ref = { LA: s.LA, pub: o.dB && o.dB.value };
        const pub = published(o, kk);
        const r = { bike, id: o.id, killer: kk, LA: s.LA, ex: s.lv.exRad, in: s.lv.inRad, mech: Math.max(s.lv.head, s.lv.block), tail: s.lv.tail, rpm: s.rpm, pub,
          dModel: ref ? +(s.LA - ref.LA).toFixed(1) : 0, dPub: pub != null && ref && ref.pub != null ? +(pub - ref.pub).toFixed(1) : null };
        rows.push(r);
        console.log(`${o.id.padEnd(38)} ${kk == null ? '     ' : kk ? 'K-in ' : 'K-out'} ${String(s.LA).padStart(5)} dB(A) Δ ${String(r.dModel).padStart(5)}` +
          `${pub != null ? ` | published ${pub} Δ ${r.dPub} → err ${(r.dModel - r.dPub).toFixed(1)}` : ''} | @1m exRad ${s.lv.exRad} inRad ${s.lv.inRad} head ${s.lv.head} block ${s.lv.block} tail ${s.lv.tail} | ${s.rpm} rpm`);
      }
    }
  }
  if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(rows, null, 1));
}
