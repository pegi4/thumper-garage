// ─────────────────────────────────────────────────────────────────────────────
// Sound Compare — operating-point driver + offline clip render (shared by the render worker, the page's live-trace
// replay and Node tests). renderClip() runs the SAME physical model the AudioWorklet runs (src/audio/physical:
// compileConfig + createEngine — engine.worklet.js only wraps these and adds no processing of its own) at the operating
// point of a reference recording:
//   drive 'trace'  : follow mode (the model's PLL holds the mean rpm; the in-cycle physics is the model's) replaying the
//                    recording's derived rpm trace; throttle = thrBase + thrGain · d(rpm)/dt (rpm/s), clamped 0..1
//   drive 'steady' : follow mode at a fixed rpm / throttle
// 2.5 s warm-up (discarded), then `seconds` of audio: raw model output (calibrated pressure × MASTER_GAIN), stereo 48 kHz.
// job: { bike, exhaust, kit, listener, drive, trace, seconds, seed }
// ─────────────────────────────────────────────────────────────────────────────
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';

const FS = 48000, B = 128, WARM = 2.5;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export function interp(tr, t) {
  if (!tr || !tr.length) return 0;
  if (t <= tr[0][0]) return tr[0][1];
  let lo = 0, hi = tr.length - 1;
  if (t >= tr[hi][0]) return tr[hi][1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m][0] <= t) lo = m; else hi = m; }
  const a = tr[lo], b = tr[hi];
  return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
}

/** control vector at clip time t (s, may be negative during the warm-up) */
export function controlsAt(drive, trace, t) {
  const d = drive || {};
  if (d.mode === 'steady' || !trace || !trace.length) {
    const thr = clamp(+d.thr || 0, 0, 1);
    return [+d.rpm || 3000, thr, thr, d.gear | 0, 1, +d.speed || 0];
  }
  const tt = Math.max(0, t);
  const rpm = interp(trace, tt);
  const slope = (interp(trace, tt + 0.05) - interp(trace, tt - 0.05)) / 0.1; // rpm/s
  const thr = clamp((+d.thrBase || 0) + (+d.thrGain || 0) * slope, 0, 1);
  return [rpm, thr, thr, d.gear | 0, 1, +d.speed || 0];
}

export function renderClip(job) {
  const t0 = performance.now();
  const cfg = compileConfig(job.bike, SPECS[job.bike], { exhaust: job.exhaust, listener: job.listener || 'side', kit: job.kit || null });
  const m = createEngine(FS, job.seed >>> 0 || 7, cfg);
  m.configure(cfg);
  m.setMode('follow');
  const c0 = controlsAt(job.drive, job.trace, 0);
  m.w = c0[0] * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const nW = Math.round(WARM * FS), nC = Math.round(job.seconds * FS), N = nW + nC;
  const L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i += B) {
    const n = Math.min(B, N - i);
    const c = controlsAt(job.drive, job.trace, (i - nW) / FS);
    m.setControls(c[0], c[1], c[2], c[3], c[4], c[5], 1, 0);
    m.render(L, R, i, n);
  }
  const outL = L.slice(nW), outR = R.slice(nW);
  let nan = 0, peak = 0;
  for (let i = 0; i < nC; i++) {
    const a = outL[i], b = outR[i];
    if (a !== a || b !== b) { nan++; outL[i] = 0; outR[i] = 0; continue; }
    const p = Math.max(Math.abs(a), Math.abs(b)); if (p > peak) peak = p;
  }
  const ms = performance.now() - t0;
  return { L: outL, R: outR, fs: FS, stats: { nan, peak, ms: Math.round(ms), rtf: +(ms / 1000 / (N / FS)).toFixed(3), engine: cfg.engine.id, kit: cfg.engine.kit || null } };
}

