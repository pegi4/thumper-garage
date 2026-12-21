#!/usr/bin/env node
// Cold kick starts before the speaker chain. All variants follow one
// rolling-road trace (60 Hz by default). Save diagnostics only under build/.
// node tools/tomos-start-probe.mjs --bike tomos_a35 --listeners exhaust,onboard
//   --rates 48000,44100 --pre-sweep 0,0.3,0.5,1 --seed 17 --dur 1.4
//   --variants full,norough --drive-seed 30 --control-hz 60 --out build/tomos-start-probe [--dump]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { SPECS } from '../src/data/specs.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { RollingRoad } from '../src/ui/dyno.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { sparksNP, steps, db } from './artifact-detect.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BLK = 128, QUIET = [0, 0, 0, 0, 1, 0, 0, 0];
const RATES = [44100, 48000];
const LISTENERS = ['rear', 'side', 'rider', 'front', 'onboard', 'exhaust'];
const VARIANTS = ['full', 'nofire', 'nokick', 'kicktq0', 'norough'];

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '17' }, dur: { type: 'string', default: '1.4' },
    'drive-seed': { type: 'string' }, 'control-hz': { type: 'string', default: '60' },
    bike: { type: 'string', default: 'tomos_a35' }, rates: { type: 'string', default: '48000,44100' },
    listeners: { type: 'string', default: 'exhaust' }, 'pre-sweep': { type: 'string', default: '0,0.3,0.5,1.0' },
    variants: { type: 'string', default: 'full,nofire,nokick,kicktq0' },
    out: { type: 'string', default: 'build/tomos-start-probe' }, dump: { type: 'boolean', default: false },
  },
});
const seed = Number(values.seed), durS = Number(values.dur), bike = values.bike;
const driveSeed = Number(values['drive-seed'] ?? seed), controlHz = Number(values['control-hz']);
function selection(name, allowed, parse = String) {
  const tokens = values[name].split(',');
  const items = tokens.map(parse);
  assert(tokens.every(t => t.trim()) && items.every(t => allowed.includes(t)), 'Invalid option ' + name);
  return [...new Set(items)];
}
const rates = selection('rates', RATES, Number);
const listeners = selection('listeners', LISTENERS);
const preSweep = values['pre-sweep'].split(',').map(p => p.trim() ? Number(p) : NaN);
assert(preSweep.every(t => t >= 0 && t <= 2), 'pre-roll must be 0..2 seconds');
const variants = selection('variants', VARIANTS);
const OUT = path.resolve(ROOT, values.out);
assert.ok(OUT.startsWith(path.resolve(ROOT, 'build') + path.sep), '--out must be under build/');
assert.ok(['tomos_a35', 'tomos_apn6'].includes(bike), 'bike must be tomos_a35|tomos_apn6');
assert.ok([seed, driveSeed].every(n => Number.isSafeInteger(n) && n > 0 && n <= 0xffffffff), 'Expected positive uint32 seeds');
assert.ok(durS >= .5 && durS <= 60, 'Expected 0.5–60 seconds');
assert.ok([30, 60, 120].includes(controlHz), 'Expected 30, 60 or 120 Hz');
const starterKind = SPECS[bike].engine.starter;
assert.ok(['kick', 'electric'].includes(starterKind), 'starter kind from SPECS (' + starterKind + ')');

// ───────────────────────────── shared rolling-road drive ───────────────────
function makeDrive(durS, seed) {
  const sim = new EngineSim(SPECS[bike], { seed });
  const dyno = new RollingRoad(SPECS[bike], null, { load: 'rider' });
  sim.start(starterKind);
  // Observe the actual roller substeps, including the two-speed clutch path.
  const fires = [];
  let startedAt = null, wasRun = false;
  const base = EngineSim.prototype.step;
  sim.step = function (dt, o) {
    const f0 = this.fires;
    const r = base.call(this, dt, o);
    if (this.fires !== f0) fires.push({ t: +this._t.toFixed(3), rpm: Math.round(this.rpm), n: this.fires - f0 });
    if (this.running && !wasRun) { startedAt = +this._t.toFixed(3); wasRun = true; }
    return r;
  };
  const sparkCut = SPECS[bike].engine.spark_cut !== false;
  const ctrls = [];
  for (let f = 0; f < Math.ceil((durS + 0.35) * controlHz) + 4; f++) {
    dyno.step(1 / controlHz, sim, { throttle: 0, lever: 0, brake: 0 });
    const c = { rpm: sim.rpm, thr: 0, load: sim.load, gear: dyno.gear, clutch: dyno.engagement,
      speed: dyno.v, running: sim.running, limiter: sparkCut && sim.limiter };
    ctrls.push(c);
  }
  const events = sim.takeEvents();
  return {
    kind: starterKind, ctrlArr: ctrls.map((c) => [c.rpm, c.thr, c.load, c.gear, c.clutch, c.speed, c.running, c.limiter]),
    driveFrames: ctrls.map((c) => [Math.round(c.rpm), +c.load.toFixed(3), +c.clutch.toFixed(3), c.gear, +c.speed.toFixed(4)]),
    fires, startedAt, kickCount: events.filter((e) => e === 'kick').length,
    note: `RR native: gear ${dyno.gear}, clutch(engagement) ${dyno.engagement.toFixed(2)}, v ${dyno.v.toFixed(3)} m/s; limiter gated on spark_cut=${sparkCut}`,
  };
}
const drive = makeDrive(durS, driveSeed);

// ───────────────────────────── one render cell ─────────────────────────────
function render(rate, pre, variant, listener) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: bike + '-stock', listener });
  assert.equal(cfg.exhaust.meta.optionId, bike + '-stock');
  const m = createEngine(rate, seed, cfg);
  m.configure(cfg); m.setMode('follow'); m.cycleLog = [];
  if (variant === 'kicktq0') m.kickTq = 0;                       // instance-only probe
  // Isolate the pressure-to-crankcase path without touching gas exchange,
  // knock, firing, structural impacts or random-number consumption.
  if (variant === 'norough') m.combHP.run = () => 0;
  const id = `${bike}/${listener}/${rate}Hz/pre${pre}/${variant}`;
  const preN = Math.round(pre * rate), winN = Math.round(durS * rate);
  // cycleLog closes a whole cycle. Record successful ignition at the spark
  // calculation itself, before the next cylinder pressure peak.
  const engineFires = [];
  const spark = m._spark;
  let zero;
  m._spark = function (rpm) {
    spark.call(this, rpm);
    const sample = this.sampleIndex - zero;
    if (this.fired && sample >= 0 && sample < winN)
      engineFires.push({ sample, t: sample / rate, rpm, driveRpm: this.c.rpm, running: !!this.c.running });
  };
  const total = Math.ceil((preN + winN + Math.round(0.2 * rate)) / BLK) * BLK;
  const L = new Float32Array(total), R = new Float32Array(total), frames = [];
  const ctrlAt = (absT) => absT < 0 ? QUIET : drive.ctrlArr[Math.min(drive.ctrlArr.length - 1, Math.max(0, Math.floor(absT * controlHz)))];
  const set = (c, run, i, n) => {
    m.setControls(c[0], c[1], c[2], c[3], c[4], c[5], run == null ? c[6] : run, c[7]);
    m.render(L, R, i, n);
    if (m.frameReady) { frames.push([i + n, m.frame[21], m.frame[26]]); m.frameReady = false; } // [abs sample, rpm, starter]
  };
  for (let i = 0; i < preN; i += BLK) set(QUIET, 0, i, Math.min(BLK, preN - i));
  zero = m.sampleIndex;
  if (variant !== 'nokick') { m.event({ type: 'start', kind: starterKind }); if (variant === 'nofire') m.ign = false; }
  for (let i = preN; i < total; i += BLK) { const t = (i - preN) / rate; const c = ctrlAt(t); set(c, variant === 'nofire' || variant === 'nokick' ? 0 : c[6], i, Math.min(BLK, total - i)); }
  assert(!m.stats.nan && m.stats.afterfires === 0);
  const winL = L.subarray(preN, preN + winN), winR = R.subarray(preN, preN + winN);
  const rf = frames.filter((f) => f[0] >= preN).sort((a, b) => a[0] - b[0]);        // exact sample numbers
  const rpmAt = (t) => { let v = rf[0]?.[1] || 400; for (const f of rf) { if (f[0] - preN <= t * rate) v = f[1]; else break; } return Math.max(400, v || 400); };
  const F = Math.round(rate / 2000);                                                // packet length in samples (matches browser <= s.f*round(fs/2000))
  const marshal = (ev, ch, kind) => {
    const s = kind === 'D2' ? ev.f * F : ev.i;               // exact sample in the window
    return { ch, kind, sampleS: s, t: +(s / rate).toFixed(4), dbFS: ev.dbFS ?? null, re: ev.re ?? null, ratio: ev.ratio ?? null };
  };
  const det = {};
  const union = [];
  for (const [ch, x] of [['L', winL], ['R', winR]]) {
    for (const e of sparksNP(x, rate, rpmAt, { revs: 1 })) union.push(marshal(e, ch, 'D2'));
    for (const e of steps(x, rate)) union.push(marshal(e, ch, 'D3'));               // detector default t0
    det[ch] = { d3t0: steps(x, rate, { t0: 0 }).length };                          // road-audio harness call
  }
  union.sort((a, b) => a.t - b.t);
  const cyclePeaks = m.cycleLog.filter(c => c.fired).slice(0, 8).map(c => ({
    cycleEndSample: Math.round(c.t * rate) - zero, rpm: c.rpm, pmax: c.pmax, pcMax: c.pcMax,
  }));
  const kickFrames = frames.filter((f) => f[2] === 2);
  const kickBand = kickFrames.length ? { from: +(kickFrames[0][0] - preN).toFixed(1), to: +(kickFrames[kickFrames.length - 1][0] - preN).toFixed(1) } : null; // samples
  const peakDb = {};
  for (const [channel, x] of [['L', winL], ['R', winR]]) {
    let peak = 0;
    for (const s of x) peak = Math.max(peak, Math.abs(s));
    assert(Number.isFinite(peak));
    peakDb[channel] = +db(peak).toFixed(2);
  }
  if (values.dump) {
    const d = path.join(OUT, 'cells', id), fw = (b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength);
    mkdirSync(d, { recursive: true });
    writeFileSync(path.join(d, 'left.f32'), fw(winL)); writeFileSync(path.join(d, 'right.f32'), fw(winR));
    writeFileSync(path.join(d, 'cell.json'), JSON.stringify({ id, bike, rate, pre, variant, listener, seed, driveSeed, controlHz, engineFires, union, det }, null, 2) + '\n');
  }
  return { id, rate, pre, variant, listener, det, union, engineFires, cyclePeaks, peakDb, kickBand, kicks: m.kicks,
    status: { nan: m.stats.nan, af: m.stats.afterfires, cycles: m.stats.cycles, knocks: m.stats.knocks, clip: m.out.clip } };
}

// ───────────────────────────── matrix + report ─────────────────────────────
const cells = [];
for (const listener of listeners) for (const rate of rates) {
  for (const pre of preSweep) for (const v of variants) cells.push(render(rate, pre, v, listener));
}
const fmt = (u) => u.slice(0, 6).map((e) => `${e.kind}${e.ch}@${e.t.toFixed(3)}`).join(' ') || '(none)';
console.log(`drive ${bike} seed=${seed} driveSeed=${driveSeed} at ${controlHz} Hz start(${starterKind})@0 catch@${drive.startedAt}s kicks=${drive.kickCount} ` +
  `first fires=${JSON.stringify(drive.fires.slice(0, 6))} | ${drive.note}`);
for (const c of cells) {
  const n2 = c.union.filter((e) => e.kind === 'D2').length, n3 = c.union.filter((e) => e.kind === 'D3').length;
  console.log(`${c.listener}/${c.rate}Hz pre${c.pre} ${c.variant.padEnd(8)} D2 ${n2} D3 ${n3} D3t0 ${c.det.L.d3t0 + c.det.R.d3t0} ` +
    `peak ${c.peakDb.L}/${c.peakDb.R}dBFS kicks=${c.kicks} [${fmt(c.union)}]`);
}
console.log(`cells=${cells.length} totalEvents=${cells.reduce((s, c) => s + c.union.length, 0)}`);
mkdirSync(OUT, { recursive: true });
const report = {
  kind: 'tomos-start-probe', schema: 3, bike, seed, driveSeed, controlHz, durS, starterKind,
  detector: 'sparksNP(x,fs,rpmAt,{revs:1}) and steps(x,fs) default thresholds (D2 t0 0.3, D3 t0 0.25) + steps(x,fs,{t0:0}) view; cold interval not excluded',
  exactTiming: 'D2 marks the first sample in a packet. D3 marks a step. Engine fires use the ignition sample and cycle peaks use the cycle end.',
  interpretation: 'A timing match alone cannot identify the cause of a browser transient.',
  drive, cells,
};
writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log('wrote', path.join(OUT, 'report.json'));
