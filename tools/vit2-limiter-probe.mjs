// Compare straight and stock pipes with a fixed drive trace. Turn the
// limiter input on and off only in the audio model. Production controls,
// RPM and D2 thresholds stay unchanged across the comparison.
//   node tools/vit2-limiter-probe.mjs [--dur 6]
//
// For each 0.5 ms detector packet we report the exact command block at
// its start and the nearest visualization frame. The latter is sampled
// about every 16 ms. It cannot resolve individual sparks at 10,000 rpm.
// Levels are from the physical engine before speaker processing.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { SPECS } from '../src/data/specs.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { sparksNP } from './artifact-detect.mjs';

const BLK = 128;
const RATES = [48000, 44100];
const PIPES = ['vit401g2-straight', 'vit401g2-stock'];
const { values } = parseArgs({ options: {dur: { type: 'string', default: '6' }} });
const dur = Number(values.dur);
assert.ok(Number.isFinite(dur) && dur >= 1 && dur <= 120, 'Choose a duration between 1 and 120 seconds');

// 1) one sim trajectory shared by every render below
function simDrive() {
  const sim = new EngineSim(SPECS.vit401g2, { seed: 1234 });
  sim.running = true; sim.rpm = 8700; sim.omega = 8700 * Math.PI / 30;
  const DT = 1 / 240, log = [];
  for (let k = 0; k < Math.round(dur / DT); k++) {
    sim.step(DT, { throttle: 1, loadTorque: 6, clutch: 1, extraInertia: 0.02 });
    log.push({ t: k * DT, rpm: sim.rpm, lim: sim.limiter });
  }
  return log;
}
const sim = simDrive();
const rpmAt = (t) => {
  let lo = 0, hi = sim.length - 1, best = 0;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (sim[mid].t <= t) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  return sim[best].rpm;
};
const rpms = sim.map(s => s.rpm);

// 2) one render = one (rate, pipe, cut) cell
function render(fs, pipe, cutSound) {
  const cfg = compileConfig('vit401g2', SPECS.vit401g2, { exhaust: pipe, listener: 'exhaust' });
  assert.equal(cfg.exhaust.meta.optionId, pipe);
  const m = createEngine(fs, 0xC0FFEE, cfg);
  m.configure(cfg);
  m.primeCylinder();
  m.event({ type: 'warm', value: 1 });
  m.setMode('follow');
  const N = Math.round(dur * fs), L = new Float32Array(N), R = new Float32Array(N);
  const blocks = [], tel = [];
  let si = 0;
  for (let i = 0; i < N; i += BLK) {
    const t = i / fs;
    while (si + 1 < sim.length && sim[si + 1].t <= t) si++;
    const s = sim[si];
    const lim = cutSound && s.lim ? 1 : 0;      // cut toggle affects the sound generator only
    m.setControls(s.rpm, 1, 1, 2, 1, 45, 1, lim);
    m.render(L, R, i, Math.min(BLK, N - i));
    blocks.push({ b: i / BLK, lim, rpm: s.rpm });
    if (m.frameReady) {                          // ≈ 60 Hz worklet telemetry (nearest, not exact)
      tel.push({ t: m.frame[1], spark: m.frame[34], cut: m.frame[36], rpm: m.frame[21] });
      m.frameReady = false;
    }
  }
  assert.ok(tel.length && !m.stats.nan && L.every(Number.isFinite) && R.every(Number.isFinite));
  const F = Math.round(fs / 2000);
  const det = { L: sparksNP(L, fs, rpmAt, { revs: 2 }), R: sparksNP(R, fs, rpmAt, { revs: 2 }) };
  const nearTel = (t) => { let b2 = tel[0]; for (const g of tel) if (Math.abs(g.t - t) < Math.abs(b2.t - t)) b2 = g; return b2; };
  const rows = [];
  for (const ch of ['L', 'R']) for (const s of det[ch]) {
    const tb = s.f * F / fs, bb = blocks[Math.floor(s.f * F / BLK)];
    const v = nearTel(tb);
    rows.push(`${tb.toFixed(4)}s ${ch} re=${s.re.toFixed(1)}dB dbFS=${s.dbFS.toFixed(1)} blk[${bb.b}]lim=${bb.lim} nearestFrame={spark=${v.spark} cut=${v.cut} rpm=${Math.round(v.rpm)}}`);
  }
  return { pipe, fs, cutSound, d2L: det.L.length, d2R: det.R.length, af: m.stats.afterfires, cyc: m.stats.cycles, rows };
}

// 3) matrix + report
console.log(`sim drive: ${sim.length} × 1/240 s steps, rpm ${Math.round(Math.min(...rpms))}→${Math.round(Math.max(...rpms))}, cuts=${sim.filter(s => s.lim).length / 240 / dur * 100 | 0}% duty`);
const cells = [];
for (const fs of RATES)
  for (const pipe of PIPES)
    for (const cut of [true, false]) cells.push(render(fs, pipe, cut));
for (const c of cells) {
  console.log(`\n${c.fs} Hz ${c.pipe} cut=${c.cutSound}  D2: L=${c.d2L} R=${c.d2R}  afterfires=${c.af} cycles=${c.cyc}`);
  for (const r of c.rows) console.log(`  ${r}`);
}
