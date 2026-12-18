// ─────────────────────────────────────────────────────────────────────────────
// Artifact detectors for the physical engine sound (research/tomos/sounds/REALISM-OVERHAUL.md §4.3; artifact-hunt and
// artifact-fixes, build/sound-realism/). Pure JS, no dependencies: used by tools/engine-lab-test.mjs (group ART) and the
// build/sound-realism scripts.
//
//   sparksPL(x, fs, degLog)   D1 phase-locked "spark": > 3 kHz energy in a 0.5 ms frame ≥ 12 dB over the median of the same
//                             crank angle in ±4 revolutions (max within ±0.75 ms there) AND over the ±100 ms median
//   sparksNP(x, fs, rpmAt)    D2 phase-free spark (live audio, no crank log): frame ≥ 12 dB over the median of the
//                             revolution-long chunk maxima of ±4 neighbouring revolutions
//   steps(x, fs)              D3 sample-step / zipper: |Δx| ≥ 6 × the p99.9 of |Δx| within ±50 ms
//   hfStats(x, fs)            D9 HF impulsiveness: kurtosis of the 2–20 kHz band, clicks/s (1 ms frames of the 3–20 kHz band
//                             > 15 dB over the ±30 ms median), HF crest p99.5 − median (dB), total and > 2 kHz level
//                             (same definitions as build/sound-realism/synthesis-research/scripts/clicks.py)
//   fireLine(fired, revHz)    D8 limiter bounce: level of the strongest 5–25 Hz line of the per-revolution fire / no-fire
//                             sequence over its spectral neighbourhood (dB)
// ─────────────────────────────────────────────────────────────────────────────

const median = (a) => { const s = Float64Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };
export const db = (x) => 20 * Math.log10(x + 1e-20);
export const mono = (L, R) => { const x = new Float32Array(L.length); for (let i = 0; i < x.length; i++) x[i] = 0.5 * (L[i] + R[i]); return x; };

/** 2nd-order Butterworth-Q high-pass (RBJ) */
export function biquadHP(x, fs, f, q = 0.7071) {
  const w = 2 * Math.PI * f / fs, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = b0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}

/** in-place radix-2 FFT (re, im of length 2^k) */
function fft(re, im, inv = false) {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, vr = re[b] * cr - im[b] * ci, vi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inv) for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; }
}
/** brick-wall band filter lo…hi Hz (zero-padded FFT; cycana.fft_filter) */
export function fftBand(x, fs, lo, hi) {
  let N = 1; while (N < x.length) N <<= 1;
  const re = new Float64Array(N), im = new Float64Array(N); re.set(x);
  fft(re, im);
  for (let k = 0; k <= N / 2; k++) { const f = k * fs / N; if (f < lo || f > hi) { re[k] = 0; im[k] = 0; if (k > 0 && k < N / 2) { re[N - k] = 0; im[N - k] = 0; } } }
  fft(re, im, true);
  return Float64Array.from(re.subarray(0, x.length));
}

/** D9 / T3 HF impulsiveness (clicks.py): { kurt, clicksPerS, hfCrest, totDb, hfDb } */
export function hfStats(x, fs = 48000) {
  const hp2 = fftBand(x, fs, 2000, 20000);
  let m = 0; for (const v of hp2) m += v; m /= hp2.length;
  let v2 = 0, v4 = 0; for (const v of hp2) { const d = v - m; v2 += d * d; v4 += d * d * d * d; } v2 /= hp2.length; v4 /= hp2.length;
  const kurt = v4 / Math.max(v2 * v2, 1e-30);
  const hp3 = fftBand(x, fs, 3000, 20000), fr = Math.round(fs / 1000), nf = Math.floor(hp3.length / fr), r = new Float64Array(nf);
  for (let f = 0; f < nf; f++) { let s = 0; for (let i = f * fr; i < (f + 1) * fr; i++) s += hp3[i] * hp3[i]; r[f] = 10 * Math.log10(s / fr + 1e-20); }
  const ev = [];
  for (let i = 0; i < nf; i++) { const med = median(r.subarray(Math.max(0, i - 30), i + 30)); if (r[i] - med > 15) ev.push(i); }
  let cl = 0, prev = -10; for (const e of ev) { if (e - prev > 5) cl++; prev = e; }
  let tot = 0; for (const v of x) tot += v * v; tot = 10 * Math.log10(tot / x.length + 1e-30);
  const rs = Float64Array.from(r).sort(), p995 = rs[Math.min(nf - 1, Math.floor(0.995 * (nf - 1)))], md = rs[nf >> 1];
  return { kurt, clicksPerS: cl / (x.length / fs), hfCrest: p995 - md, totDb: tot, hfDb: 10 * Math.log10(v2 + 1e-30) };
}

/** revolution starts from a crank-angle log (degrees, wrapping) */
export function cycleStarts(degLog) { const r = []; for (let i = 1; i < degLog.length; i++) if (degLog[i] < degLog[i - 1] - 90) r.push(i); return r; }

/** D1 phase-locked sparks (artifact-hunt hunt-lib.mjs sparks): D = acoustic delay engine → listener (samples) */
export function sparksPL(x, fs, degLog, { fHP = 3000, thrDb = 12, frameMs = 0.5, t0 = 0.25, minDbRe = -45, D = 480, tolMs = 0.75 } = {}) {
  const h = biquadHP(biquadHP(x, fs, fHP), fs, fHP);
  const F = Math.round(frameMs * fs / 1000), nF = Math.floor(h.length / F), fp = new Float32Array(nF);
  for (let f = 0; f < nF; f++) { let mx = 0; for (let i = f * F; i < (f + 1) * F; i++) { const a = Math.abs(h[i]); if (a > mx) mx = a; } fp[f] = mx; }
  let gpk = 0; for (let f = 0; f < nF; f++) if (fp[f] > gpk) gpk = fp[f];
  const cs = cycleStarts(degLog), out = [], tol = Math.round(tolMs / frameMs), W = Math.round(100 / frameMs);
  let r = 0;
  for (let f = Math.ceil(t0 * 1000 / frameMs); f < nF; f++) {
    const v = fp[f]; if (v < gpk * Math.pow(10, minDbRe / 20)) continue;
    const i = f * F + (F >> 1), src = i - D;
    while (r + 1 < cs.length && cs[r + 1] <= src) r++;
    if (r + 1 >= cs.length || cs[r] > src) continue;
    const ph = (src - cs[r]) / (cs[r + 1] - cs[r]), nb = [];
    for (const k of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      const rr = r + k; if (rr < 0 || rr + 1 >= cs.length) continue;
      const c0 = Math.round((cs[rr] + ph * (cs[rr + 1] - cs[rr]) + D) / F);
      if (c0 - tol < 0 || c0 + tol >= nF) continue;
      let mx = 0; for (let j = c0 - tol; j <= c0 + tol; j++) if (fp[j] > mx) mx = fp[j];
      nb.push(mx);
    }
    if (nb.length < 4) continue;
    const loc = []; for (let j = Math.max(0, f - W); j < Math.min(nF, f + W); j += 3) loc.push(fp[j]);
    const sc = db(v / median(nb)), sl = db(v / median(loc));
    if (sc >= thrDb && sl >= thrDb) {
      const rec = { f, t: +(f * frameMs / 1000).toFixed(4), v, cyc: +sc.toFixed(1), loc: +sl.toFixed(1), dbFS: +db(v).toFixed(1) };
      if (out.length && f - out[out.length - 1].f < 6) { if (v > out[out.length - 1].v) out[out.length - 1] = rec; continue; }
      out.push(rec);
    }
  }
  return out;
}

/** D2 phase-free sparks (artifact-hunt analyze-live.mjs sparksNP); rpmAt(t) → rpm */
export function sparksNP(x, fs, rpmAt, { fHP = 3000, thrDb = 12, frameMs = 0.5, t0 = 0.3, revs = 1, minDbRe = -50 } = {}) {
  const h = biquadHP(biquadHP(x, fs, fHP), fs, fHP);
  const F = Math.round(frameMs * fs / 1000), nF = Math.floor(h.length / F), fp = new Float32Array(nF);
  for (let f = 0; f < nF; f++) { let mx = 0; for (let i = f * F; i < (f + 1) * F; i++) { const a = Math.abs(h[i]); if (a > mx) mx = a; } fp[f] = mx; }
  let gpk = 0; for (const v of fp) if (v > gpk) gpk = v;
  const out = [];
  for (let f = Math.ceil(t0 * 1000 / frameMs); f < nF; f++) {
    const v = fp[f]; if (v < gpk * 10 ** (minDbRe / 20)) continue;
    const rpm = Math.max(400, rpmAt(f * F / fs)), Tc = Math.max(4, Math.round(60 / rpm * revs * 1000 / frameMs));
    let own = 0; for (let j = Math.max(0, f - (Tc >> 1)); j < Math.min(nF, f + (Tc >> 1)); j++) if (fp[j] > own) own = fp[j];
    if (v < own) continue;
    const nb = [];
    for (const k of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      const c = f + k * Tc, a = c - (Tc >> 1), b = c + (Tc >> 1); if (a < 0 || b >= nF) continue;
      let mx = 0; for (let j = a; j < b; j++) if (fp[j] > mx) mx = fp[j];
      nb.push(mx);
    }
    if (nb.length < 4) continue;
    const re = db(v / median(nb));
    if (re >= thrDb) {
      const rec = { f, t: +(f * frameMs / 1000).toFixed(4), re: +re.toFixed(1), dbFS: +db(v).toFixed(1), rpm: Math.round(rpm) };
      if (out.length && f - out[out.length - 1].f < Tc) { if (re > out[out.length - 1].re) out[out.length - 1] = rec; continue; }
      out.push(rec);
    }
  }
  return out;
}

/** D3 sample steps: |Δx| over the p99.9 of |Δx| within ±50 ms, ≥ k */
export function steps(x, fs, { k = 6, t0 = 0.25 } = {}) {
  const N = x.length, d = new Float32Array(N); for (let i = 1; i < N; i++) d[i] = Math.abs(x[i] - x[i - 1]);
  const W = Math.round(0.05 * fs), out = [];
  for (let c = Math.round(t0 * fs); c < N; c += W) {
    const a = Math.max(1, c - W), b = Math.min(N, c + W);
    const s = Float32Array.from(d.subarray(a, b)).sort(); const p = s[Math.floor(s.length * 0.999)] || 1e-12;
    let mi = -1, mv = 0; for (let i = c; i < Math.min(N, c + W); i++) if (d[i] > mv) { mv = d[i]; mi = i; }
    if (mv / p >= k) out.push({ i: mi, t: +(mi / fs).toFixed(4), ratio: +(mv / p).toFixed(1), dbFS: +db(mv).toFixed(1) });
  }
  return out;
}

/**
 * D8 limiter bounce: the per-revolution fire (1) / no-fire (0) sequence sampled at the revolution rate revHz; returns the
 * strongest line between 5 and 25 Hz in dB over the median of its ±40 % neighbourhood (a 15 Hz on/off limiter gives a
 * clear line, 40–60 dB; random float / misfire skips give a flat spectrum). Welch average of 128-revolution Hann segments
 * (50 % overlap): a single periodogram of a random sequence already shows 8–12 dB peaks (exponential bin statistics),
 * the average brings random sequences to ≈ 2–5 dB.
 */
export function fireLine(fired, revHz) {
  const n = fired.length; if (n < 64) return { db: 0, f: 0 };
  let mean = 0; for (const v of fired) mean += v; mean /= n;
  const N = n >= 128 ? 128 : 64, hop = N >> 1, P = new Float64Array(N / 2);
  const re = new Float64Array(N), im = new Float64Array(N);
  let K = 0;
  for (let a = 0; a + N <= n; a += hop, K++) {
    for (let i = 0; i < N; i++) { re[i] = (fired[a + i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1))); im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < N / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k];
  }
  let best = { db: -Infinity, f: 0 };
  for (let k = 1; k < N / 2; k++) {
    const f = k * revHz / N; if (f < 5 || f > 25) continue;
    // neighbourhood ±40 %, at least 3 bins either side beyond the line's own ±1 (low lines have few bins)
    const a = Math.max(1, Math.min(Math.round(k * 0.6), k - 4)), b = Math.min(N / 2 - 1, Math.max(Math.round(k * 1.4), k + 4)), nb = [];
    for (let j = a; j <= b; j++) if (Math.abs(j - k) > 1) nb.push(P[j]);
    const d = 10 * Math.log10((P[k] + 1e-30) / (median(nb) + 1e-30));
    if (d > best.db) best = { db: d, f };
  }
  return best;
}
