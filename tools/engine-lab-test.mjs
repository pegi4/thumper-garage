// ─────────────────────────────────────────────────────────────────────────────
// Physical engine model tests.  node tools/engine-lab-test.mjs [--quick] [--no-browser]
//
// Model (Node):  V1 cylinder mass conservation · V2 motoring TDC pressure ≈ p0·CR^γ (valves held shut)
//                V3 WOT IMEP / brake torque / power vs specs · V4 no NaN / floors / denormals across scenarios
//                V5 render loop allocation-free (heap growth with forced GC)
// Audio (Node):  A1 firing fundamental = rpm/120 · A2 exported WAVs never clip · A3 no clicks on throttle /
//                rpm ramps, exhaust swaps (A/B), listener swaps
// Multi-cyl:     MC0 MultiEngine on a single-cylinder config == PhysicalEngine (float noise) · MC1 ideal firing combs
//                (identical cylinders, separate equal pipes: 270° twin k4/k12, 360° odd k, flat-plane four k ≢ 0 mod 4)
//                · MC2 stock fingerprints vs MULTI-CYLINDER-DESIGN.md §4.3 (F 900 odd/even, k4 minimum, 360° contrast;
//                FZ6 non-firing/firing — calibration targets reported as CAL lines, not failures) · MC4 robustness:
//                NaN / floors / clip / clicks over scenarios × exhausts × quality tiers, exhaust A/B swaps · MC5 phase-
//                cloned tiers keep the fingerprint · MC6 Node CPU per tier
// Browser:       B1 AudioWorklet loads in headless Chrome, renders the same model (OfflineAudioContext),
//                CPU per 128-sample block < 25 % of the real-time budget; B2 ScriptProcessor fallback;
//                B3 live context: crank angle published / extrapolated, visual buffers arrive, A/B swap
//                · B5 automatic quality-tier fallback (multi-cylinder only)
// Exit code 1 on any failure.
// ─────────────────────────────────────────────────────────────────────────────
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PhysicalEngine, PATM, orificeFlow, BLOWBY_AREA } from '../src/audio/physical/model.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { buildExhaust } from '../src/audio/exhausts.js';
import { SPECS } from '../src/data/specs.js';
import { BIKES, SAMPLE_EXHAUSTS, LAB_BIKES, LAB_EXHAUSTS, renderScenario, limitExport, scenario } from './engine-lab-render.mjs';
import { MultiEngine, createEngine } from '../src/audio/physical/multicyl.js';
import { measureOrders, fmtOrders } from './engine-lab-orders.mjs';
import { firingPeriod, clickScore } from './audio-analyze.mjs';

const args = new Set(process.argv.slice(2));
const QUICK = args.has('--quick');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = (k) => !ONLY.length || ONLY.includes(k);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const ok = (cond, msg) => { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failures.push(msg); };
const RG = 287, DEG = Math.PI / 180;

function makeEngine(bike, ex, { fs = 48000, seed = 3, mode = 'follow' } = {}) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: ex });
  const m = new PhysicalEngine(fs, seed);
  m.configure(cfg); m.setMode(mode);
  return { m, cfg };
}
const L1 = new Float32Array(1), R1 = new Float32Array(1);

/**
 * Fundamental by harmonic sieve on a 1 s Hann spectrum: score(f) = Σ_k |X(k·f)| − Σ_k |X((k−½)·f)|, k = 1…16,
 * searched over 0.4…2.5 × the expected f0. Rejects f0/2 (half the probes fall between lines) and 2·f0 (penalised
 * by the odd harmonics a single-cylinder four-stroke has in abundance).
 */
function harmonicSieve(x, sr, t0, t1, f0) {
  const N = 1 << Math.ceil(Math.log2((t1 - t0) * sr)), a = Math.floor(t0 * sr), n = Math.min(N, Math.floor((t1 - t0) * sr));
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < n; i++) re[i] = x[a + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(ang * k), s2 = Math.sin(ang * k); const ur = re[i + k], ui = im[i + k]; const vr = re[i + k + len / 2] * c - im[i + k + len / 2] * s2, vi = re[i + k + len / 2] * s2 + im[i + k + len / 2] * c; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; } }
  const df = sr / N, mag = (f) => { const k = f / df, i = Math.floor(k), fr = k - i; const m0 = Math.hypot(re[i], im[i]), m1 = Math.hypot(re[i + 1], im[i + 1]); return m0 + (m1 - m0) * fr; };
  let best = f0, bv = -Infinity;
  for (let f = f0 * 0.4; f <= f0 * 2.5; f += 0.02) {
    let sc = 0; for (let k = 1; k <= 16; k++) { if (k * f > 3000) break; sc += mag(k * f) - mag((k - 0.5) * f); }
    if (sc > bv) { bv = sc; best = f; }
  }
  return best;
}

// ── V1 mass conservation ─────────────────────────────────────────────────────
if (want('V1')) {
console.log('\nV1 cylinder mass conservation (per-sample first-law bookkeeping, 0.4 s at 3500 rpm WOT)');
for (const bike of ['xr650l', 'nx650']) {
  const { m } = makeEngine(bike);
  m.w = 3500 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  m.setControls(3500, 1, 1, 3, 1, 20, 1, 0);
  const L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < 100; i++) m.render(L, R, 0, 128); // settle
  // every step: Δm must equal (ṁin − Σṁex)·dt − blow-by, with the blow-by remainder bracketed by an independent
  // orifice calculation (BLOWBY_AREA, γ-weight 0…1) and exactly zero while p ≤ p_atm
  let viol = 0, steps = 0, inSum = 0, bbSum = 0, worst = 0;
  const N = Math.round(0.4 * 48000);
  for (let i = 0; i < N; i++) {
    const p = m.p, T = m.T, m0 = m.m;
    m.render(L1, R1, 0, 1);
    let ex = 0; for (let j = 0; j < m.nEx; j++) ex += m.mdEx[j];
    const dIn = m.mdIn * m.dt, dEx = ex * m.dt;
    const bb = (m0 + dIn - dEx) - m.m;
    const lo = p > PATM ? Math.min(orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 0), orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 1)) * m.dt : 0;
    const hi = p > PATM ? Math.max(orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 0), orificeFlow(BLOWBY_AREA, p, T, PATM, 293, 1)) * m.dt : 0;
    const tol = 1e-12 + 1e-9 * m0;
    if (bb < lo - tol || bb > hi + tol) { viol++; worst = Math.max(worst, Math.abs(bb - (bb < lo ? lo : hi)) / Math.max(m0, 1e-12)); }
    inSum += Math.max(0, dIn); bbSum += bb; steps++;
  }
  ok(viol === 0 && m.stats.floors === 0, `${bike}: ${steps} steps, Δm_cyl = (ṁin − ṁex − ṁblow-by)·dt on every step (violations ${viol}, worst ${worst.toExponential(1)} of m), floors ${m.stats.floors}`);
  const bbFrac = bbSum / Math.max(1e-12, inSum);
  ok(bbFrac > 0 && bbFrac < 0.02, `${bike}: blow-by ${(bbFrac * 100).toFixed(2)} % of inducted mass (plausible 0.1–2 %)`);
}

}
// ── V2 motoring compression ──────────────────────────────────────────────────
if (want('V2')) {
console.log('\nV2 motoring TDC pressure with the valves held shut (BDC → TDC, ignition off)');
for (const bike of BIKES) {
  const { m, cfg } = makeEngine(bike);
  m.LexT.fill(0); m.LinT.fill(0);
  m.event({ type: 'stop' });
  const rpm = 2000;
  m.setControls(rpm, 0, 0, 0, 1, 0, 0, 0);
  m.w = rpm * Math.PI / 30; m.th = 540 * DEG + 8 * Math.PI; // BDC before the firing TDC
  m.p = PATM; m.T = 300; m.V = m.Vt[1080]; m.m = m.p * m.V / (RG * m.T); m.mb = 0;
  let pmax = 0, thAt = 0;
  for (let i = 0; i < 48000 * 0.03; i++) { m.render(L1, R1, 0, 1); if (m.p > pmax) { pmax = m.p; thAt = m._deg(m.th); } }
  const cr = cfg.engine.cr, ideal = PATM * Math.pow(cr, 1.38);
  const ratio = pmax / ideal;
  ok(ratio > 0.82 && ratio < 1.02, `${bike}: p_TDC ${(pmax / 1e5).toFixed(2)} bar vs p0·CR^1.38 ${(ideal / 1e5).toFixed(2)} bar (CR ${cr}) → ${ratio.toFixed(3)} (heat loss + blow-by + real γ), at ${thAt.toFixed(1)}°`);
}

}
// ── V3 WOT performance ───────────────────────────────────────────────────────
if (want('V3')) {
console.log('\nV3 WOT brake torque / power vs specs (follow mode, stock exhaust, 1.2 s per point)');
function interp(curve, rpm) {
  if (!curve || !curve.length) return NaN;
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) if (rpm <= curve[i][0]) { const f = (rpm - curve[i - 1][0]) / (curve[i][0] - curve[i - 1][0]); return curve[i - 1][1] + f * (curve[i][1] - curve[i - 1][1]); }
  return curve[curve.length - 1][1];
}
for (const bike of BIKES) {
  const ex = bike === 'xr650r' ? 'xr650r-stock-uncorked' : `${bike}-stock`;
  const rows = []; let peakT = 0, peakP = 0;
  const pts = QUICK ? [3500, 5500] : [2500, 3500, 4500, 5500, 6500];
  for (const rpm of pts) {
    const { m, cfg } = makeEngine(bike, ex);
    m.cycleLog = [];
    m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    m.setControls(rpm, 1, 1, 3, 1, 20, 1, 0);
    const L = new Float32Array(128), R = new Float32Array(128);
    for (let i = 0; i < 1.2 * 48000 / 128; i++) m.render(L, R, 0, 128);
    const cyc = m.cycleLog.filter((c) => c.t > 0.6);
    const tq = cyc.reduce((s, c) => s + c.torque, 0) / cyc.length;
    const imep = cyc.reduce((s, c) => s + c.imep, 0) / cyc.length;
    const spec = interp(cfg.engine.torqueCurve, rpm);
    peakT = Math.max(peakT, tq); peakP = Math.max(peakP, tq * rpm * Math.PI / 30);
    rows.push(`${rpm}: ${tq.toFixed(1)}/${spec.toFixed(1)} Nm IMEP ${(imep / 1e5).toFixed(1)} bar`);
  }
  const e = compileConfig(bike, SPECS[bike]).engine;
  const specT = e.torquePeak || Math.max(...(e.torqueCurve || [[0, 0]]).map((p) => p[1]));
  const specP = (e.powerHp || 0) * 745.7;
  console.log(`    ${bike}: ${rows.join(' · ')}`);
  ok(peakT / specT > 0.72 && peakT / specT < 1.15, `${bike}: peak brake torque ${peakT.toFixed(1)} Nm vs spec ${specT} Nm (${(peakT / specT * 100).toFixed(0)} %)`);
  if (specP && !QUICK) ok(peakP / specP > 0.6 && peakP / specP < 1.2, `${bike}: peak power ${(peakP / 1000).toFixed(1)} kW vs spec ${(specP / 1000).toFixed(1)} kW (${(peakP / specP * 100).toFixed(0)} %)`);
}

}
// ── V4 robustness ────────────────────────────────────────────────────────────
if (want('V4')) {
console.log('\nV4 NaN / floor / denormal checks across scenarios');
{
  const bikes = QUICK ? ['xr650l', 'nx650'] : BIKES;
  for (const bike of bikes) {
    const exs = [SAMPLE_EXHAUSTS[bike][0], SAMPLE_EXHAUSTS[bike][SAMPLE_EXHAUSTS[bike].length - 1], `${bike}-straight`];
    let nan = 0, floors = 0, denorm = 0, nonfinite = 0, n = 0;
    for (const ex of exs) for (const sc of ['idle', 'rev', 'decel', 'start']) {
      const r = renderScenario(bike, ex, sc);
      nan += r.model.stats.nan; floors += r.model.stats.floors; n++;
      for (let i = 0; i < r.L.length; i++) { const a = r.L[i], b = r.R[i]; if (!Number.isFinite(a) || !Number.isFinite(b)) nonfinite++; const x = Math.abs(a); if (x !== 0 && x < 1.2e-38) denorm++; }
      const chains = [...r.model.ex.slice(0, r.model.nEx), r.model.inC];
      for (const ch of chains) for (const arr of [...ch.f, ...ch.b]) for (let i = 0; i < arr.length; i++) { const x = Math.abs(arr[i]); if (x !== 0 && x < 2.3e-308) denorm++; }
    }
    ok(nan === 0 && floors === 0 && denorm === 0 && nonfinite === 0, `${bike}: ${n} renders (stock/loudest/straight × idle/rev/decel/start): NaN resets ${nan}, floor hits ${floors}, denormals ${denorm}, non-finite ${nonfinite}`);
  }
}

}
// ── V5 GC pressure ─────────────────────────────────────────────────────────
if (want('V5')) {
console.log('\nV5 garbage-collection pressure of the render loop (no retained growth; GC time ≪ audio budget)');
{
  const r = spawnSync(process.execPath, ['--expose-gc', '--input-type=module', '-e', `
    import { PerformanceObserver } from 'node:perf_hooks';
    import { PhysicalEngine } from '${path.join(root, 'src/audio/physical/model.js')}';
    import { compileConfig } from '${path.join(root, 'src/audio/physical/config.js')}';
    import { SPECS } from '${path.join(root, 'src/data/specs.js')}';
    let gcMs = 0, gcN = 0, gcMax = 0; const kinds = {}; let durs = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { gcMs += e.duration; gcN++; gcMax = Math.max(gcMax, e.duration); durs.push(e.duration); kinds[e.detail ? e.detail.kind : 0] = (kinds[e.detail ? e.detail.kind : 0] || 0) + 1; } }).observe({ entryTypes: ['gc'] });
    const m = new PhysicalEngine(48000, 1); m.configure(compileConfig('nx650', SPECS.nx650, {})); m.setMode('free');
    m.w = 140; m.primeCylinder();
    const L = new Float32Array(128), R = new Float32Array(128);
    const run = (s) => { for (let i = 0; i < s * 375; i++) { m.setControls(0, (i % 2000) < 700 ? 0.6 : 0.05, 0, 0, 1, 0, 1, 0); m.render(L, R, 0, 128); } };
    run(3); gc(); gc(); const h0 = process.memoryUsage().heapUsed;
    await new Promise((r) => setTimeout(r, 20)); gcMs = 0; gcN = 0; gcMax = 0; durs = [];
    const t0 = performance.now(); run(10); const dt = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 20));
    gc(); gc(); const h2 = process.memoryUsage().heapUsed;
    console.log(JSON.stringify({ retainedKB: (h2 - h0) / 1024, cpu: dt / 10000, gcFrac: gcMs / 10000, gcN, gcMax, kinds, med: durs.sort((a, b) => a - b)[durs.length >> 1] || 0 }));
  `], { encoding: 'utf8' });
  let o = null; try { o = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { console.log(r.stdout, r.stderr); }
  ok(o && o.retainedKB < 256, `no retained heap growth over 10 s of audio: ${o ? o.retainedKB.toFixed(0) : '?'} kB`);
  ok(o && o.gcFrac < 0.02 && o.med < 0.5, `GC: ${o ? o.gcN : '?'} collections in 10 s of audio, ${o ? (o.gcFrac * 100).toFixed(2) : '?'} % of real time, median ${o ? o.med.toFixed(2) : '?'} ms, longest ${o ? o.gcMax.toFixed(2) : '?'} ms (shared machine; block budget 2.67 ms)`);
  if (o) console.log(`    Node single-thread cost: ${(o.cpu * 100).toFixed(1)} % of real time (NX650 twin pipe, blipping)`);
}

}
// ── A1 firing fundamental ────────────────────────────────────────────────────
if (want('A1')) {
console.log('\nA1 firing fundamental = rpm/120 (steady follow-mode holds; harmonic sieve on the spectrum)');
for (const bike of (QUICK ? ['xr650r', 'nx650'] : BIKES)) {
  for (const rpm of [1500, 3000, 5000]) {
    const { m } = makeEngine(bike, `${bike}-stock`);
    m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const N = 48000 * 1.6, L = new Float32Array(N), R = new Float32Array(N);
    for (let i = 0; i < N; i += 128) { m.setControls(rpm, 0.3, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128); }
    const mono = new Float32Array(N); for (let i = 0; i < N; i++) mono[i] = 0.5 * (L[i] + R[i]);
    const fp = firingPeriod(mono, 48000, 0.5, 1.6, rpm);
    const f = harmonicSieve(mono, 48000, 0.6, 1.6, rpm / 120);
    ok(Math.abs(f / (rpm / 120) - 1) < 0.02, `${bike} @${rpm}: expected ${(rpm / 120).toFixed(2)} Hz, harmonic-sieve fundamental ${f.toFixed(2)} Hz (envelope autocorr ${fp.measuredHz} Hz, ac ${fp.acPeak})`);
  }
}

}
// ── A2 clipping ─────────────────────────────────────────────────────────────
if (want('A2')) {
console.log('\nA2 exported WAVs never clip (fixed export gain + look-ahead limiter) — every sample-library exhaust, rev & decel');
for (const bike of BIKES) {
  for (const sc of ['rev', 'decel']) for (const ex of (QUICK ? SAMPLE_EXHAUSTS[bike].slice(0, 2) : SAMPLE_EXHAUSTS[bike])) {
    const r = renderScenario(bike, ex, sc);
    let pk0 = 0; for (let i = 0; i < r.L.length; i++) pk0 = Math.max(pk0, Math.abs(r.L[i]), Math.abs(r.R[i]));
    const lim = limitExport(r.L, r.R, r.fs);
    let pk = 0; for (let i = 0; i < r.L.length; i++) pk = Math.max(pk, Math.abs(r.L[i]), Math.abs(r.R[i]));
    ok(pk < 0.95, `${bike}/${ex}/${sc}: model peak ${(20 * Math.log10(pk0)).toFixed(1)} dBFS → export peak ${(20 * Math.log10(pk)).toFixed(1)} dBFS (limiter ${lim.grMaxDb} dB on ${(lim.limitedFrac * 100).toFixed(2)} % of samples)`);
  }
}

}
// ── A3 clicks ───────────────────────────────────────────────────────────────
if (want('A3')) {
console.log('\nA3 no clicks: rpm/throttle ramps, A/B exhaust swaps, listener swaps');
for (const bike of (QUICK ? ['xr650l'] : ['xr650l', 'nx650', 'dr650se'])) {
  // ramp: follow mode 1500 → 5500 rpm in 3 s, throttle 0.25 → 0.8
  {
    const { m } = makeEngine(bike, `${bike}-stock`);
    m.w = 1500 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const N = 48000 * 3.5, L = new Float32Array(N), R = new Float32Array(N);
    for (let i = 0; i < N; i += 128) { const t = i / 48000, f = Math.min(1, Math.max(0, (t - 0.3) / 3)); m.setControls(1500 + 4000 * f, 0.25 + 0.55 * f, 0.6, 3, 1, 10, 1, 0); m.render(L, R, i, 128); }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const cs = clickScore(mono, 48000, 0.3, 3.4);
    ok(cs < 6 && m.stats.afterfires === 0, `${bike}: rpm+throttle ramp click score ${cs} (max |Δx| / p99.9, < 6), afterfires ${m.stats.afterfires}`);
  }
  // A/B exhaust swaps every 0.8 s at 3000 rpm, then a listener swap. For each event the largest sample jump in
  // the 0.4 s after it is compared with the p99.9 jump of the steady states on either side (the louder, brighter
  // exhaust legitimately has bigger jumps); a click shows as an outlier ≫ 3.
  {
    const { m } = makeEngine(bike, `${bike}-stock`);
    const eng = compileConfig(bike, SPECS[bike]).engine;
    const exA = buildExhaust(eng, `${bike}-stock`, {}), exB = buildExhaust(eng, SAMPLE_EXHAUSTS[bike][1], {});
    m.w = 3000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const sr = 48000, N = sr * 5.2, L = new Float32Array(N), R = new Float32Array(N);
    const events = [];
    for (let i = 0; i < N; i += 128) {
      const t = i / sr;
      if (t >= 0.8 + events.length * 0.8 && events.length < 5) { if (events.length < 4) m.setExhaust(events.length % 2 ? exA : exB, false); else m.setListener('rider'); events.push(t); }
      m.setControls(3000, 0.35, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128);
    }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const p999 = (t0, t1) => { const d = []; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) d.push(Math.abs(mono[i] - mono[i - 1])); d.sort((a, b) => a - b); return d[Math.floor(d.length * 0.999)]; };
    let worst = 0; const per = [];
    for (const t of events) {
      const base = Math.max(p999(t - 0.35, t), p999(t + 0.45, t + 0.75));
      let w = 0; for (let i = Math.floor(t * sr); i < Math.floor((t + 0.4) * sr); i++) w = Math.max(w, Math.abs(mono[i] - mono[i - 1]) / base);
      per.push(w.toFixed(2)); worst = Math.max(worst, w);
    }
    ok(worst < 3, `${bike}: 4 A/B swaps (stock ↔ ${SAMPLE_EXHAUSTS[bike][1]}) + listener swap: jump / steady p99.9 per event ${per.join(' ')} (< 3)`);
  }
}
}

// ── MC multi-cylinder engine (multicyl.js) ──────────────────────────────────
const cal = (cond, msg) => console.log(`  ${cond ? 'CAL ok ' : 'CAL off'} ${msg}`); // calibration targets: reported, not failures
function renderEq(Cls, bike, ex, scen) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: ex });
  const m = new Cls(48000, 7); m.configure(cfg);
  const sc = scenario(scen, cfg.engine); m.setMode(sc.mode); sc.setup(m);
  const N = Math.round(sc.dur * 48000), L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i += 128) { const c = sc.at(i / 48000, m); m.setControls(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]); if (sc.mode === 'free') m.c.loadTorque = 0; m.render(L, R, i, Math.min(128, N - i)); }
  return { L, R, st: m.stats };
}
if (want('MC0')) {
  console.log('\nMC0 MultiEngine (graph network, N = 1) on single-cylinder configs == PhysicalEngine');
  const cases = QUICK ? [['xr650l', 'xr650l-stock', 'decel']] : [['xr650l', 'xr650l-stock', 'decel'], ['nx650', 'nx650-stock', 'rev'], ['dr650se', 'dr650-fmf-q4', 'rev'], ['xt600', 'xt600-stock', 'start']];
  for (const [bike, ex, scen] of cases) {
    const a = renderEq(PhysicalEngine, bike, ex, scen), b = renderEq(MultiEngine, bike, ex, scen);
    let se = 0, sa = 0, d = 0;
    for (let i = 0; i < a.L.length; i++) { const e = a.L[i] - b.L[i]; se += e * e; sa += a.L[i] * a.L[i]; d = Math.max(d, Math.abs(e)); }
    const errDb = 10 * Math.log10(se / sa + 1e-30);
    ok(errDb < -140 && a.st.cycles === b.st.cycles && a.st.afterfires === b.st.afterfires, `${bike}/${ex}/${scen}: error ${errDb.toFixed(1)} dB re signal (max |Δ| ${d.toExponential(1)}), cycles ${a.st.cycles}/${b.st.cycles}, pops ${a.st.afterfires}/${b.st.afterfires}`);
  }
  // the app path: createEngine() must hand single-cylinder configs to the untouched PhysicalEngine class
  const single = BIKES.every((b) => { const e = createEngine(48000, 1, compileConfig(b, SPECS[b])); return e.constructor === PhysicalEngine; });
  ok(single, 'createEngine(): every app bike (single cylinder, catalogue exhaust) runs the unmodified PhysicalEngine class');
}
if (want('MC1')) {
  console.log('\nMC1 ideal firing combs (identical cylinders, N separate equal pipes, exhaust radiation only, 2000 rpm)');
  const zeros = (r, ks) => Math.max(...ks.map((k) => r.k[k]));
  const t270 = measureOrders('f900xr', { ideal: true, net: 'symmetric', src: 'exhaust', firing: [0, 270], rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t270));
  ok(zeros(t270, [4, 12]) < -35 && t270.k[4] < Math.min(t270.k[3], t270.k[5]) - 20, `270° twin: comb zeros k4 ${t270.k[4]} dB, k12 ${t270.k[12]} dB re max (< −35, k4 ≥ 20 dB under k3/k5)`);
  const t360 = measureOrders('f900xr', { ideal: true, net: 'symmetric', src: 'exhaust', firing: [0, 360], rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t360));
  ok(zeros(t360, [1, 3, 5, 7]) < -40, `360° twin: odd orders k1/3/5/7 ≤ ${zeros(t360, [1, 3, 5, 7])} dB (< −40), odd/even ${t360.oddEvenDb} dB`);
  const t180 = measureOrders('f900xr', { ideal: true, net: 'symmetric', src: 'exhaust', firing: [0, 180], rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t180));
  ok(zeros(t180, [2, 6, 10]) < -35, `180° twin: k ≡ 2 (mod 4) zeros k2/6/10 ≤ ${zeros(t180, [2, 6, 10])} dB (< −35)`);
  const t4 = measureOrders('fz6', { ideal: true, net: 'symmetric', src: 'exhaust', rpm: 2000, dur: 2 });
  console.log('    ' + fmtOrders(t4));
  ok(zeros(t4, [1, 2, 3, 5, 6, 7]) < -40, `flat-plane four (1-2-4-3): k ≢ 0 (mod 4) for k ≤ 7 ≤ ${zeros(t4, [1, 2, 3, 5, 6, 7])} dB (< −40), non-firing/firing ${t4.nonFiringDb} dB`);
}
if (want('MC2')) {
  console.log('\nMC2 stock firing fingerprints at the listener (MULTI-CYLINDER-DESIGN.md §4.3 / §11 M4, M5, M12)');
  const f9 = measureOrders('f900xr', { rpm: 1250, dur: 3 });
  console.log('    ' + fmtOrders(f9));
  ok(f9.k[4] < Math.min(f9.k[3], f9.k[5]) - 6, `F 900 XR idle: k4 a local minimum (${f9.k[3]} / ${f9.k[4]} / ${f9.k[5]} dB)`);
  cal(f9.oddEvenDb >= -9 && f9.oddEvenDb <= 5, `F 900 XR idle odd/even ${f9.oddEvenDb} dB (270° recordings −9…+5)`);
  const f9b = measureOrders('f900xr', { rpm: 1250, dur: 3, firing: [0, 360] });
  ok(f9b.oddEvenDb < -20, `F 900 XR pipes with a 360° crank: odd/even ${f9b.oddEvenDb} dB (≤ −20; F 800 GS −24…−26)`);
  const z = measureOrders('fz6', { rpm: 1300, dur: 3 });
  console.log('    ' + fmtOrders(z));
  const nf = (r) => { let b = 0; for (let k = 1; k < r.k.length; k++) if (k % 4 && (!b || r.k[k] > r.k[b])) b = k; return b; };
  ok(nf(z) % 4 === 2, `FZ6 idle: strongest non-firing order k${nf(z)} (${z.k[nf(z)]} dB) is k ≡ 2 (mod 4), as on the inline-4 recordings`);
  cal(z.nonFiringDb >= -24 && z.nonFiringDb <= -13, `FZ6 idle non-firing/firing ${z.nonFiringDb} dB (recordings −13…−24)`);
  const zc = measureOrders('fz6', { rpm: 4700, thr: 0.25, load: 0.35, dur: 2 });
  console.log('    ' + fmtOrders(zc));
  cal(zc.nonFiringDb >= -12.5 && zc.nonFiringDb <= -10.5, `FZ6 cruise 4700 rpm non-firing/firing ${zc.nonFiringDb} dB (R6 −10.7…−12.3)`);
  const zs = measureOrders('fz6', { ex: 'fz6-slipon', rpm: 1300, dur: 3 });
  cal(zs.nonFiringDb - z.nonFiringDb >= 5, `FZ6 slip-on raises the sub-firing orders: ${zs.nonFiringDb} vs stock ${z.nonFiringDb} dB (M8: ≥ +5 dB)`);
}
if (want('MC4')) {
  console.log('\nMC4 robustness: lab bikes × scenarios × exhausts × quality (NaN, floors, model peak, clicks), exhaust A/B swaps');
  for (const bike of (QUICK ? ['fz6'] : LAB_BIKES)) {
    for (const ex of (QUICK ? LAB_EXHAUSTS[bike].slice(0, 1) : LAB_EXHAUSTS[bike])) for (const q of (QUICK || ex !== `${bike}-stock` ? ['high'] : ['high', 'verylow'])) {
      const res = [];
      let bad = 0;
      for (const sc of ['idle', 'rev', 'decel', 'start']) {
        const r = renderScenario(bike, ex, sc, { quality: q });
        let pk = 0, nan = 0; for (let i = 0; i < r.L.length; i++) { const v = r.L[i]; if (v !== v) nan++; else pk = Math.max(pk, Math.abs(v), Math.abs(r.R[i])); }
        const mono = r.L.map((v, i) => 0.5 * (v + r.R[i]));
        const cs = sc === 'idle' ? clickScore(mono, 48000, 0.5, r.dur) : 0;
        const st = r.model.stats;
        if (nan || st.nan || st.floors || pk >= 4 || cs >= 8) bad++;
        res.push(`${sc} pk ${(20 * Math.log10(pk + 1e-12)).toFixed(1)} dBFS${sc === 'idle' ? ` click ${cs}` : ''} nan ${nan + st.nan} fl ${st.floors} pops ${st.afterfires}`);
      }
      ok(bad === 0, `${bike}/${ex}/${q}: ${res.join(' · ')}`);
    }
  }
  for (const bike of (QUICK ? ['fz6'] : ['f900xr', 'fz6'])) {
    const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` });
    const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setMode('follow');
    const exA = buildExhaust(cfg.engine, `${bike}-stock`, {}), exB = buildExhaust(cfg.engine, `${bike}-slipon`, {});
    m.w = 3000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const sr = 48000, N = sr * 5.2, L = new Float32Array(N), R = new Float32Array(N), events = [];
    for (let i = 0; i < N; i += 128) {
      const t = i / sr;
      if (t >= 0.8 + events.length * 0.8 && events.length < 5) { if (events.length < 4) m.setExhaust(events.length % 2 ? exA : exB, false); else m.setListener('rider'); events.push(t); }
      m.setControls(3000, 0.35, 0.3, 3, 1, 10, 1, 0); m.render(L, R, i, 128);
    }
    const mono = L.map((v, i) => 0.5 * (v + R[i]));
    const p999 = (t0, t1) => { const d = []; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) d.push(Math.abs(mono[i] - mono[i - 1])); d.sort((a, b) => a - b); return d[Math.floor(d.length * 0.999)]; };
    let worst = 0; const per = [];
    for (const t of events) {
      const base = Math.max(p999(t - 0.35, t), p999(t + 0.45, t + 0.75));
      let w = 0; for (let i = Math.floor(t * sr); i < Math.floor((t + 0.4) * sr); i++) w = Math.max(w, Math.abs(mono[i] - mono[i - 1]) / base);
      per.push(w.toFixed(2)); worst = Math.max(worst, w);
    }
    ok(worst < 3 && m.stats.nan === 0, `${bike}: 4 A/B network swaps (stock ↔ slip-on) + listener swap: jump / steady p99.9 per event ${per.join(' ')} (< 3), NaN ${m.stats.nan}`);
  }
}
if (want('MC5')) {
  console.log('\nMC5 phase-cloned quality tiers keep the firing fingerprint');
  for (const [bike, rpm] of [['fz6', 1300], ['f900xr', 1250]]) {
    const hi = measureOrders(bike, { rpm, dur: 2 });
    for (const q of ['low', 'verylow']) {
      const lo = measureOrders(bike, { rpm, dur: 2, quality: q });
      // the strong orders (≥ −12 dB re max in 'high') must survive; the comb zeros stay zeros
      const f = []; for (let k = 1; k < hi.k.length; k++) if (hi.k[k] > -12) f.push(k);
      const dev = Math.max(...f.map((k) => Math.abs(lo.k[k] - hi.k[k])));
      const zeroOk = bike === 'fz6' ? Math.max(lo.k[1], lo.k[2], lo.k[3]) < -30 : lo.k[4] < Math.min(lo.k[3], lo.k[5]) - 6;
      ok(dev < 4 && zeroOk && lo.stats.nan === 0, `${bike} ${q}: strong orders k${f.join('/')} within ${dev.toFixed(1)} dB of 'high' (< 4), comb zero kept (${bike === 'fz6' ? `k1-3 ≤ ${Math.max(lo.k[1], lo.k[2], lo.k[3])}` : `k4 ${lo.k[4]}`} dB), odd/even ${lo.oddEvenDb} vs ${hi.oddEvenDb}, non-firing ${lo.nonFiringDb} vs ${hi.nonFiringDb} dB`);
      console.log('      ' + fmtOrders(lo));
    }
  }
}
if (want('MC6')) {
  console.log('\nMC6 Node single-thread cost per tier (follow 6000 rpm, half throttle, after JIT warm-up; informational)');
  for (const bike of ['f900xr', 'fz6']) {
    const out = [];
    for (const q of ['high', 'low', 'verylow']) {
      const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` });
      const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setQuality(q); m.setMode('follow');
      m.w = 6000 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
      const L = new Float32Array(128), R = new Float32Array(128);
      for (let i = 0; i < 48000; i += 128) { m.setControls(6000, 0.5, 0.5, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
      const t0 = performance.now();
      for (let i = 0; i < 48000 * 3; i += 128) { m.setControls(6000, 0.5, 0.5, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
      out.push(`${q} ${((performance.now() - t0) / 3000 * 100).toFixed(1)} %`);
    }
    console.log(`    ${bike}: ${out.join(' · ')} of one core`);
  }
}

// ── Browser ─────────────────────────────────────────────────────────────────
if (want('B')) {
if (!args.has('--no-browser')) {
  console.log('\nB  headless Chrome: AudioWorklet, CPU, fallback, live API');
  const { createServer } = await import('vite');
  const puppeteer = (await import('puppeteer-core')).default;
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  await (await import('./chrome-lock.mjs')).acquireChromeSlot(); // one headless Chrome at a time on fado
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage();
    const logs = [];
    page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    await page.goto(base + 'tools/engine-lab.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction('window.__ready === true', { timeout: 45000 });
    // B1: offline render through the real worklet
    const res = await page.evaluate(async () => {
      const { PhysicalEngineSound } = await import('/src/audio/physical/index.js');
      const { SPECS } = await import('/src/data/specs.js');
      const out = {};
      for (const [bike, ex, q] of [['xr650l', 'xr650l-stock'], ['nx650', 'nx650-stock'], ['dr650se', 'dr650-fmf-q4'], ['f900xr', 'f900xr-stock'], ['fz6', 'fz6-stock'], ['fz6', 'fz6-stock', 'verylow'], ['fz6', 'fz6-leovince-lvone'], ['f900xr', 'f900xr-akrapovic-ti'], ['sm610', 'sm610-stock'], ['sx125', 'sx125-stock'], ['sm610', 'sm610-gpr-furore-poppy-midfull']]) {
        const dur = 16, sr = 48000;
        const ctx = new OfflineAudioContext(2, dur * sr, sr);
        const s = new PhysicalEngineSound({ seed: 5, mode: 'follow', quality: q || 'high' });
        s.setBike(bike, SPECS[bike]); s.setExhaust(ex);
        const okU = await s.unlock(ctx);
        s.setState({ w: 3000 * Math.PI / 30 }); s.event({ type: 'warm', value: 1 });
        s.update({ rpm: 3000, throttle: 0.4, load: 0.4, gear: 3, clutch: 1, speed: 12, running: true });
        // schedule a WOT ramp via AudioParam automation (k-rate params of the worklet)
        if (s._params) { s._params[0].setValueAtTime(3000, 1); s._params[0].linearRampToValueAtTime(6000, 4); s._params[1].setValueAtTime(1, 1); }
        const t0 = performance.now();
        const buf = await ctx.startRendering();
        const ms = performance.now() - t0;
        const L = buf.getChannelData(0); let pk = 0, ss = 0, nan = 0;
        for (let i = 0; i < L.length; i++) { const v = L[i]; if (v !== v) nan++; else { pk = Math.max(pk, Math.abs(v)); ss += v * v; } }
        out[bike + (q ? '/' + q : '') + (ex !== `${bike}-stock` ? ` (${ex})` : '')] = { ok: okU, mode: s.mode, ms, cpu: ms / (dur * 1000), rms: Math.sqrt(ss / L.length), pk, nan, frames: s.vis.cycleN, cyl: s.geometry && s.geometry.cylinders };
      }
      return out;
    });
    for (const [bike, r] of Object.entries(res)) {
      ok(r.ok && r.mode === 'worklet' && r.nan === 0 && r.rms > 1e-4, `${bike}: worklet offline render mode=${r.mode} rms ${(20 * Math.log10(r.rms)).toFixed(1)} dBFS peak ${(20 * Math.log10(r.pk)).toFixed(1)} dBFS NaN ${r.nan}`);
      ok(r.cpu < 0.25, `${bike}${r.cyl > 1 ? ` (${r.cyl} cyl)` : ''}: CPU ${(r.cpu * 100).toFixed(1)} % of the real-time budget per 128-sample block (whole graph, offline render ${r.ms.toFixed(0)} ms for 16 s incl. JIT warm-up; budget 25 %)`);
    }
    // B2: ScriptProcessor fallback (live context)
    const fb = await page.evaluate(async () => {
      const { PhysicalEngineSound } = await import('/src/audio/physical/index.js');
      const { SPECS } = await import('/src/data/specs.js');
      const s = new PhysicalEngineSound({ forceFallback: true, mode: 'free' });
      s.setBike('xt600', SPECS.xt600);
      await s.unlock();
      s.setState({ w: 1300 * Math.PI / 30 });
      const st = { rpm: 0, throttle: 0, running: true };
      const t0 = performance.now();
      while (performance.now() - t0 < 1500) { s.update(st); await new Promise((r) => setTimeout(r, 30)); }
      const v = s.getVisualState();
      const r = { mode: s.mode, rpm: v.frame[21], cpu: s.cpu.mean, cycles: v.cycleN };
      s.dispose();
      return r;
    });
    ok(fb.mode === 'script' && fb.rpm > 600 && fb.cycles > 3, `ScriptProcessor fallback: mode=${fb.mode} rpm ${Math.round(fb.rpm)} cycles ${fb.cycles} CPU ${(fb.cpu * 100).toFixed(1)} %`);
    // B3: live lab API: enable audio, start, rev, A/B, crank angle
    const live = await page.evaluate(async () => {
      const lab = window.__lab, s = lab.snd;
      document.getElementById('audio').click();
      const t0 = performance.now();
      while (s.mode !== 'worklet' && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50));
      document.getElementById('elec').click();
      await new Promise((r) => setTimeout(r, 1500));
      const idle = s.getVisualState().frame[21];
      const thr = document.getElementById('thr'); thr.value = 0.7; thr.oninput();
      await new Promise((r) => setTimeout(r, 700));
      const rev = s.getVisualState().frame[21];
      thr.value = 0; thr.oninput();
      document.getElementById('abBtn').click();
      await new Promise((r) => setTimeout(r, 300));
      const c1 = { ...s.getCrank() }; await new Promise((r) => setTimeout(r, 37)); const c2 = { ...s.getCrank() };
      document.getElementById('slow').click();
      await new Promise((r) => setTimeout(r, 800));
      return { mode: s.mode, ctxState: s.context && s.context.state, idle, rev, ex: s.exhaustId, c1, c2, strobeN: s.vis.strobeN, cpu: s.cpu, stats: s.stats };
    });
    ok(live.mode === 'worklet', `live: mode ${live.mode}, context ${live.ctxState}`);
    ok(live.idle > 700 && live.rev > live.idle + 500, `live: electric start → idle ${Math.round(live.idle)} rpm, throttle 70 % → ${Math.round(live.rev)} rpm (free-running crank)`);
    const dDeg = ((live.c2.deg - live.c1.deg) % 720 + 720) % 720;
    ok(live.c1.rpm > 0 && dDeg > 0, `live: crank angle advances between reads (${live.c1.deg.toFixed(0)}° → ${live.c2.deg.toFixed(0)}°, ${Math.round(live.c1.rpm)} rpm)`);
    ok(live.strobeN > 0, `live: slow-motion strobe capture received (${live.strobeN})`);
    ok(live.cpu && live.cpu.mean < 0.25, `live: worklet-measured CPU ${(live.cpu.mean * 100).toFixed(1)} % mean / ${(live.cpu.max * 100).toFixed(0)} % max of block budget (Date.now resolution)`);
    // B4: live engine-class swap in the running worklet (single → 4-cylinder MultiEngine → back), quality tier switch
    const swap = await page.evaluate(async () => {
      const s = window.__lab.snd, sel = document.getElementById('bike'), q = document.getElementById('quality');
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const run = async (bike) => {
        sel.value = bike; sel.onchange(); await sleep(200);
        document.getElementById('elec').click(); await sleep(2200);
        const v = s.getVisualState();
        return { bike, rpm: v.frame[21], nCyl: v.frame[46] || 1, geo: s.geometry && s.geometry.cylinders, nan: s.stats ? s.stats.nan : -1, cpu: s.cpu ? s.cpu.mean : 0 };
      };
      const a = await run('fz6');
      q.value = 'verylow'; q.onchange(); await sleep(1200);
      const lo = { cpu: s.cpu ? s.cpu.mean : 0, q: s.getVisualState().frame[47] };
      q.value = 'high'; q.onchange();
      const b = await run('f900xr');
      const c = await run('xr650l');
      // sound-only singles (networks-singles.js): start, then swap exhaust A and the intake live through the lab selects
      const singles = [];
      for (const [bike, ex, inId] of [['sx125', 'sx125-leovince-lv-one-evo', 'sx125-intake-lid-off'], ['sm610', 'sm610-gpr-furore-poppy-midfull', 'sm610-intake-snorkel-out']]) {
        const r = await run(bike);
        const exSel = document.getElementById('exA'), inSel = document.getElementById('intake');
        exSel.value = ex; exSel.onchange(); inSel.value = inId; inSel.onchange(); await sleep(1200);
        singles.push({ ...r, rpm2: s.getVisualState().frame[21], nan2: s.stats ? s.stats.nan : -1, ex: s.exhaustId, inId: inSel.value, label: sel.options[sel.selectedIndex].textContent, nEx: exSel.options.length, nIn: inSel.options.length });
      }
      return { a, lo, b, c, singles };
    });
    for (const r of [swap.a, swap.b, swap.c]) ok(r.rpm > 700 && r.nan === 0 && (r.geo || 1) === (r.bike === 'fz6' ? 4 : r.bike === 'f900xr' ? 2 : 1), `live swap → ${r.bike}: ${Math.round(r.rpm)} rpm after electric start, ${r.nCyl} cylinder(s) in the worklet frame, NaN ${r.nan}, worklet CPU ${(r.cpu * 100).toFixed(1)} %`);
    for (const r of swap.singles) ok(r.rpm > 700 && r.rpm2 > 700 && r.nan === 0 && r.nan2 === 0 && r.ex && r.nEx > 4 && r.nIn > 1, `live ${r.bike} ("${r.label}"): ${Math.round(r.rpm)} rpm after electric start; live swap to ${r.ex} + ${r.inId}: ${Math.round(r.rpm2)} rpm, NaN ${r.nan2}, ${r.nEx} exhaust / ${r.nIn} intake options, worklet CPU ${(r.cpu * 100).toFixed(1)} %`);
    ok(swap.lo.q === 2, `live fz6 quality 'verylow' reached the worklet (frame tier ${swap.lo.q}), worklet CPU ${(swap.lo.cpu * 100).toFixed(1)} %`);
    // B5: automatic tier fallback (index.js _autoQuality): sustained render cost > ½ block budget steps a multi-cylinder
    // engine down one tier per ~1.5 s; single-cylinder engines are never touched
    const aq = await page.evaluate(async () => {
      const s = window.__lab.snd, sel = document.getElementById('bike'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const hot = (n) => { s._qT = performance.now() - 5000; for (let i = 0; i < n; i++) s._onMsg({ type: 'stats', stats: s.stats, cpu: { mean: 0.7, max: 0.9 } }); };
      sel.value = 'fz6'; sel.onchange(); await sleep(300);
      document.getElementById('quality').value = 'high'; document.getElementById('quality').onchange();
      hot(2); const q2 = s.quality; hot(1); const q3 = s.quality; hot(3); const q6 = s.quality; await sleep(1200);
      const tier = s.getVisualState().frame[47], ui = document.getElementById('quality').value;
      sel.value = 'xr650l'; sel.onchange(); await sleep(300); const q0 = s.quality; hot(6);
      return { q2, q3, q6, tier, ui, auto: s.qualityAuto, single: s.quality, q0 };
    });
    ok(aq.q2 === 'high' && aq.q3 === 'low' && aq.q6 === 'verylow' && aq.tier === 2 && aq.ui === 'verylow' && aq.q0 === 'high' && aq.single === 'high', `automatic quality fallback: fz6 high → ${aq.q3} after 3 hot stats → ${aq.q6} (worklet tier ${aq.tier}, lab select '${aq.ui}'); bike change restores '${aq.q0}'; xr650l (single) never stepped: '${aq.single}'`);
    const errs = logs.filter((l) => /pageerror|\[error\]/.test(l));
    ok(errs.length === 0, `no page errors (${errs.slice(0, 3).join(' | ')})`);
    if (logs.length) console.log('    console:', logs.slice(0, 6).join('\n             '));
  } finally {
    await browser.close(); await server.close();
  }
}

}
console.log(`\n${failures.length ? `${failures.length} FAILED` : 'all passed'}`);
process.exit(failures.length ? 1 : 0);
