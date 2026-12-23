// Find discontinuities in a captured speaker feed and name the stage each one came from (see sound-capture.mjs).
import { biquadHP, steps, sparksNP, mono, db } from './artifact-detect.mjs';

/** 0.5 ms peak envelope of the band above 3 kHz */
function envelope(x, fs) {
  const h = biquadHP(biquadHP(x, fs, 3000), fs, 3000), F = Math.round(fs / 2000), e = new Float32Array(Math.floor(h.length / F));
  for (let f = 0; f < e.length; f++) { let m = 0; for (let i = f * F; i < (f + 1) * F; i++) m = Math.max(m, Math.abs(h[i])); e[f] = m; }
  return e;
}
/** how far the loudest frame within ±w around t stands over the median of one-revolution maxima nearby, dB */
function prominence(env, t, w, T) {
  const c = Math.round(t * 2000), W = Math.round(w * 2000), R = Math.max(8, Math.round(T * 2000));
  const top = (a, b) => { let m = 0; for (let i = Math.max(0, a); i < Math.min(env.length, b); i++) m = Math.max(m, env[i]); return m; };
  const own = top(c - W, c + W + 1), nb = [];
  for (const k of [-4, -3, -2, -1, 1, 2, 3, 4]) nb.push(top(c + k * R - (R >> 1), c + k * R + (R >> 1)));
  nb.sort((a, b) => a - b);
  return db((own + 1e-9) / (0.5 * (nb[3] + nb[4]) + 1e-9));
}

/**
 * One sample of the source out of line: two samples at the ear (fractional delay), a jump and the jump back. Too short
 * for the spark detector and hidden from the step detector by its return. → [{ t, ratio (× the slope around), dbFS }]
 */
export function glitches(y, fs, { ratio = 8, min = 0.0015, t0 = 0 } = {}) {
  const out = []; let last = -99;
  for (let i = Math.max(20, Math.floor(t0 * fs)); i < y.length - 20; i++) {
    const a = y[i] - y[i - 1], b = y[i + 2] - y[i + 1];
    if (a * b >= 0) continue;
    const g = Math.min(Math.abs(a), Math.abs(b));
    if (g < min) continue;
    let m = 0; for (let q = 2; q < 14; q++) m += Math.abs(y[i - q] - y[i - q - 1]) + Math.abs(y[i + q + 1] - y[i + q]);
    m /= 24;
    if (g > ratio * (m + 1e-4) && i - last > 40) { last = i; out.push({ t: i / fs, ratio: +(g / (m + 1e-4)).toFixed(1), dbFS: +db(g).toFixed(1) }); }
  }
  return out;
}

/**
 * @param x { rawL, rawR, ambL, ambR, outL, outR }  @param cap { sr, t0, log }  t0 = stream time zero in the recording
 * @param st the stream from sound-stream.mjs
 */
export function classify(x, cap, st, { thrDb = 9 } = {}) {
  const fs = cap.sr, out = mono(x.outL, x.outR), raw = mono(x.rawL, x.rawR), amb = mono(x.ambL, x.ambR);
  const fr = (t) => st.frames[Math.max(0, Math.min(st.frames.length - 1, Math.round((t - cap.t0) * 60)))];
  const eR = envelope(raw, fs), eA = envelope(amb, fs), ev = [];
  const add = (kind, t, ratio, dbFS) => {
    const f = fr(t), T = 60 / Math.max(500, f.rpm), ts = t - cap.t0;
    if (ts < 0.2) return;
    // the feed runs up to 35 ms behind the worklet (three look-ahead compressors, clipper oversampling)
    const pr = prominence(eR, t - 0.018, 0.02, T), pa = prominence(eA, t - 0.018, 0.02, T);
    const e = (cap.log || []).filter((l) => l.at <= ts + 0.01 && l.at > ts - 0.25).pop();
    ev.push({ t: ts, phase: f.phase, kind, ratio, dbFS, rpm: Math.round(f.rpm), raw: +pr.toFixed(1), amb: +pa.toFixed(1),
      stage: pr > thrDb - 3 && pr >= pa ? 'model' : pa > thrDb - 3 ? 'layers' : 'mixer', near: e ? `${e.type}${e.name ? ` ${e.name}` : ''} ${(1000 * (ts - e.at)).toFixed(0)} ms before` : '' });
  };
  for (const s of steps(out, fs, { t0: cap.t0 })) add('step', s.t, s.ratio, s.dbFS);
  for (const s of sparksNP(out, fs, (t) => fr(t).rpm, { t0: cap.t0, thrDb, minDbRe: -40 })) add('spark', s.t, s.re, s.dbFS);
  const fromRaw = glitches(raw, fs, { min: 4e-4, t0: cap.t0 }).map((g) => g.t);
  for (const g of glitches(out, fs, { t0: cap.t0 })) { add('glitch', g.t, g.ratio, g.dbFS); const e = ev[ev.length - 1]; if (e?.kind === 'glitch') e.stage = fromRaw.some((t) => g.t - t > -0.002 && g.t - t < 0.04) ? 'model' : 'mixer'; }
  ev.sort((a, b) => a.t - b.t);
  const events = ev.filter((e, i) => !i || e.t - ev[i - 1].t > 0.004);
  const counts = {}; for (const e of events) { const k = `${e.stage}/${e.kind}`; counts[k] = (counts[k] || 0) + 1; }
  let pk = 0, clipped = 0;
  for (let i = 0; i < out.length; i++) { const a = Math.max(Math.abs(x.outL[i]), Math.abs(x.outR[i])); if (a > pk) pk = a; if (a >= 0.999) clipped++; }
  return { events, counts, peakDb: +db(pk).toFixed(1), clipped };
}
