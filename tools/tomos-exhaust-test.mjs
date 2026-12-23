// APN 6 exhaust options: a sport pipe is not quieter than the stock can and the tuned chamber comes on where it was designed
// to; swapping pipes on a running engine does not click (configurator, A/B toggle, whole-engine change). In the helmet the
// sport pipes keep that order over the riding range, closing the throttle does not make the stock pipe louder, and no single
// line of the stock pipe stands out more than in the recordings.
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';
import { LISTENER_PRESETS } from '../src/audio/physical/model.js';
import { mono, steps, hfStats, fftBand } from './artifact-detect.mjs';

const FS = 48000, B = 128, EVERY = 0.8, SWAPS = 4;
const cfgOf = (ex, listener = 'side', bike = 'tomos_apn6') => compileConfig(bike, SPECS[bike], { exhaust: `${bike}-${ex}`, listener });

/** ride at a fixed point and swap a ↔ b; how: 'live' (configurator), 'instant' (A/B toggle), 'config' (engine replaced) */
function swaps(a, b, how, rpm, thr, seed, bike, listener) {
  const cs = [cfgOf(a, listener, bike), cfgOf(b, listener, bike)], m = createEngine(FS, seed, cs[0]); m.configure(cs[0]); m.setMode('follow');
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const N = Math.round(FS * (1 + EVERY * (SWAPS + 1)) / B) * B, L = new Float32Array(N), R = new Float32Array(N), at = [];
  for (let i = 0; i < N; i += B) {
    if (at.length < SWAPS && i / FS >= 1 + EVERY * at.length) {
      const c = cs[(at.length + 1) & 1]; at.push(i);
      if (how === 'config') m.configure(c); else m.setExhaust(c.exhaust, how === 'instant');
    }
    m.setControls(rpm, thr, thr, thr > 0.5 ? 2 : 0, 1, thr > 0.5 ? 8 : 0, 1, 0); m.render(L, R, i, B);
  }
  const x = mono(L, R), hf = fftBand(x, FS, 3000, 20000);
  // loudest 1 ms above 3 kHz within 0.45 s of the swap, over the loudest 1 ms of the same length around it
  const peak = (i0, i1) => { let h = 1e-14; for (let i = i0; i + 48 <= i1; i += 24) { let e = 0; for (let j = 0; j < 48; j++) e += hf[i + j] ** 2; h = Math.max(h, e / 48); } return 10 * Math.log10(h); };
  let over = -99; for (const i of at) over = Math.max(over, peak(i, i + 0.45 * FS) - Math.max(peak(i - 0.33 * FS, i), peak(i + 0.46 * FS, i + 0.79 * FS)));
  let bad = 0; for (const v of x) if (!Number.isFinite(v)) bad++;
  const y = x.subarray(FS / 2);
  return { over, d3: steps(y, FS).length, d9: Math.round(hfStats(y, FS).clicksPerS * y.length / FS), bad };
}

let failed = 0;
const check = (ok, msg) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };

for (const how of ['live', 'instant', 'config']) {
  const r = { over: -99, d3: 0, d9: 0, bad: 0 };
  for (const seed of [5, 6]) { const q = swaps('nobaffle', 'chamber', how, 1700, 0.03, seed); r.over = Math.max(r.over, q.over); r.d3 += q.d3; r.d9 += q.d9; r.bad += q.bad; }
  check(r.over < 7 && r.d3 === 0 && r.d9 === 0 && r.bad === 0, `nobaffle <-> chamber ${how}: loudest 1 ms above 3 kHz ${r.over.toFixed(1)} dB over the steady sound (< 7), steps ${r.d3}, clicks ${r.d9}, NaN ${r.bad}`);
}
{ // a rebuilt engine (configure(): bike or kit) heard from behind: the old pipe rings out, nothing stops within a sample
  let d3 = 0, bad = 0, n = 0;
  for (const bike of ['tomos_apn6', 'tomos_a35']) for (const seed of [41, 42, 43]) { const q = swaps('stock', 'nobaffle', 'config', 1700, 0.03, seed, bike, 'rear'); d3 += q.d3; bad += q.bad; n += SWAPS; }
  check(d3 === 0 && bad === 0, `stock <-> nobaffle config from behind, APN 6 and A35, ${n} rebuilds: steps ${d3}, NaN ${bad}`);
}

/** level in dB(A) (the model's own meter) and mean charging efficiency at a held speed */
function held(ex, rpm, thr, listener = 'side', seed = 7, from = 1.6, to = 4) {
  const cfg = cfgOf(ex, listener), m = createEngine(FS, seed, cfg), L = new Float32Array(B), R = new Float32Array(B);
  m.configure(cfg); m.setMode('follow'); m.vizOn = false; m.limiterRpm = 20000; m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 }); m.cycleLog = [];
  for (let i = 0, n = Math.round(to * FS / B), n0 = Math.round(from * FS / B); i < n; i++) { m.setControls(rpm, thr, thr, 3, 1, 12, 1, 0); m.render(L, R, 0, B); if (i === n0) { m.splA = 0; m.splN = 0; } }
  const c = m.cycleLog.filter((q) => q.t > from);
  return { la: 10 * Math.log10(m.splA / m.splN), ce: c.reduce((a, q) => a + q.ce, 0) / c.length };
}
// 15 SLC, Homoet 4P and chamber against stock. Off the pipe (3500 and below) a chamber may be quieter: not asserted
const points = [[5000, 1], [6250, 1], [5000, 0.3]], stock = points.map((p) => held('stock', ...p)), ce = {};
for (const [ex, min] of [['15slc', [0.5, 0.5, 0.5]], ['homoet4p', [0.5, 0.5, 0]], ['chamber', [0, 0.5, 0]], ['nobaffle', [8, 7, 8]]]) {
  const r = points.map((p) => held(ex, ...p)), d = r.map((q, i) => q.la - stock[i].la); ce[ex] = r;
  check(d.every((v, i) => v > min[i]), `${ex} over stock, dB(A) at 5000 / 6250 full throttle / 5000 at 30 %: ${d.map((v) => v.toFixed(1)).join(' / ')} (> ${min.join(' / ')})`);
}
const g7 = held('chamber', 7500, 1).ce / held('stock', 7500, 1).ce, g5 = ce.chamber[0].ce / stock[0].ce, g6 = ce.chamber[1].ce / stock[1].ce;
check(g6 > 1.1 && g6 > g7 && g6 > g5 && g5 > 0.98, `chamber (made for 6000 rpm): charge over stock x ${g5.toFixed(3)} at 5000, ${g6.toFixed(3)} at 6250, ${g7.toFixed(3)} at 7500 (highest in the middle, no loss at 5000)`);
// ── in the helmet ──
const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length, RPMS = [4500, 5000, 5500, 6000, 6500], helmet = (ex, thr) => RPMS.map((n) => held(ex, n, thr, 'rider', 7, 1.5, 3).la);
for (const thr of [1, 0.3]) {
  const s = helmet('stock', thr);
  // single speeds scatter by ± 4 dB with the harmonics passing the pipes' resonances: the order holds for the mean
  for (const ex of ['15slc', 'homoet4p', 'chamber']) { const d = helmet(ex, thr).map((v, i) => v - s[i]); check(mean(d) > 0, `helmet, throttle ${100 * thr} %: ${ex} over stock ${mean(d).toFixed(1)} dB(A) on average over ${RPMS[0]}-${RPMS.at(-1)} rpm (> 0; ${d.map((v) => v.toFixed(1)).join(' / ')})`); }
}
{
  // from 3 s on: by then the gas in the pipe has settled at the speed's temperature
  const d = mean([7, 81].map((seed) => held('stock', 5000, 0.3, 'rider', seed, 3, 5).la - held('stock', 5000, 1, 'rider', seed, 3, 5).la));
  check(d < 0.5, `helmet, stock at 5000 rpm: 30 % throttle against full ${d.toFixed(1)} dB(A) (< 0.5; the 830 Hz line made it + 2.5)`);
}

// ── resonance: strongest firing harmonic of the stock pipe against the sum of all the others in 200-4000 Hz, riding camera ──
LISTENER_PRESETS.testCamera = { pos: [0.35, 1.45, 0], right: [0, 0, 1], helmet: false, label: 'test' };
function strongest(rpm) {
  const cfg = cfgOf('stock', 'testCamera'), m = createEngine(FS, 91, cfg), SECS = 6, N = SECS * FS, L = new Float32Array(N), R = new Float32Array(N), f0 = rpm / 60, k0 = Math.ceil(200 / f0), P = [];
  m.configure(cfg); m.setMode('follow'); m.vizOn = false; m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  for (let i = 0; i < N; i += B) { m.setControls(rpm, 1, 1, 3, 1, rpm / 600, 1, 0); m.render(L, R, i, B); }
  const x = mono(L, R);
  // four 1 s windows after the gas has warmed up: one alone scatters by ± 3 dB with the slow speed wander
  for (let at = (SECS - 4) * FS; at < N; at += FS) {
    const power = (f) => { let c = 0, s = 0; for (let i = 0; i < FS; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FS), a = 2 * Math.PI * f * i / FS; c += w * x[at + i] * Math.cos(a); s += w * x[at + i] * Math.sin(a); } return c * c + s * s; };
    for (let k = k0; k * f0 < 4000; k++) P[k - k0] = (P[k - k0] || 0) + Math.max(power(k * f0 - 0.7), power(k * f0), power(k * f0 + 0.7));
  }
  const top = Math.max(...P), sum = P.reduce((a, q) => a + q, 0);
  return { db: 10 * Math.log10(top / (sum - top)), at: (P.indexOf(top) + k0) * f0 };
}
{
  let w = { db: -99 }; for (const n of [7100, 7300, 7500]) { const q = strongest(n); if (q.db > w.db) w = { ...q, rpm: n }; }
  check(w.db < 3.4, `stock from the riding camera, 7100-7500 rpm: strongest line ${w.db.toFixed(1)} dB over all the others in 200-4000 Hz (< 3.4 as in the recordings; ${w.at.toFixed(0)} Hz at ${w.rpm} rpm)`);
}
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
