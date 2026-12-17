// Objective checks for rendered engine audio + WAV / spectrogram writers (Node).
import fs from 'node:fs';
import zlib from 'node:zlib';

export function writeWav(file, L, R, sr) {
  const n = L.length, ch = R ? 2 : 1;
  const buf = Buffer.alloc(44 + n * ch * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * ch * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(ch, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * ch * 2, 28); buf.writeUInt16LE(ch * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * ch * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = Math.max(-1, Math.min(1, (c ? R : L)[i]));
      buf.writeInt16LE(Math.round(x * 32767), o); o += 2;
    }
  }
  fs.writeFileSync(file, buf);
}

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

export function basicStats(L, R) {
  let nan = 0, peak = 0, sum = 0, clip = 0, dc = 0;
  for (const x of [L, R]) {
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      if (!Number.isFinite(v)) { nan++; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      if (a >= 0.999) clip++;
      sum += v * v; dc += v;
    }
  }
  const n = L.length * 2;
  return { nan, peak: +peak.toFixed(4), peakDb: +db(peak).toFixed(1), rmsDb: +db(Math.sqrt(sum / n)).toFixed(1), clip, dc: +(dc / n).toExponential(2) };
}

/** RMS in dB over windows of `win` seconds. */
export function rmsSeries(x, sr, win = 0.05) {
  const w = Math.max(1, Math.round(win * sr)), out = [];
  for (let i = 0; i + w <= x.length; i += w) {
    let s = 0; for (let j = i; j < i + w; j++) s += x[j] * x[j];
    out.push(db(Math.sqrt(s / w)));
  }
  return out;
}

/** Silence check: fraction of 50 ms windows below −60 dBFS in [t0, t1]. */
export function silentFraction(x, sr, t0 = 0, t1 = Infinity) {
  const s = rmsSeries(x.subarray(Math.floor(t0 * sr), Math.min(x.length, Math.floor(t1 * sr))), sr, 0.05);
  return s.length ? s.filter((d) => d < -60).length / s.length : 1;
}

/**
 * Firing periodicity: energy envelope → autocorrelation; returns measured firing Hz
 * (the strongest peak between 0.55 and 1.8 × the expected period, refined by parabolic fit)
 * and the error vs rpm/120.
 */
export function firingPeriod(x, sr, t0, t1, rpm) {
  const ds = 1000; // envelope rate
  const step = Math.round(sr / ds);
  const a = Math.floor(t0 * sr), b = Math.min(x.length, Math.floor(t1 * sr));
  const env = [];
  let lp = 0;
  const k = 1 - Math.exp(-2 * Math.PI * 150 / sr);
  for (let i = a; i < b; i++) { lp += (x[i] * x[i] - lp) * k; if ((i - a) % step === 0) env.push(lp); }
  const m = env.reduce((s, v) => s + v, 0) / env.length;
  for (let i = 0; i < env.length; i++) env[i] -= m;
  const T = 120 / rpm * ds;
  const lo = Math.max(2, Math.floor(T * 0.55)), hi = Math.min(env.length - 2, Math.ceil(T * 1.8));
  const ac = (lag) => { let s = 0; for (let i = 0; i + lag < env.length; i++) s += env[i] * env[i + lag]; return s / (env.length - lag); };
  let best = lo, bv = -Infinity;
  const vals = [];
  for (let L = lo - 1; L <= hi + 1; L++) vals[L] = ac(L);
  for (let L = lo; L <= hi; L++) if (vals[L] > bv && vals[L] >= vals[L - 1] && vals[L] >= vals[L + 1]) { bv = vals[L]; best = L; }
  const y0 = vals[best - 1], y1 = vals[best], y2 = vals[best + 1];
  const off = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1);
  const lag = best + (Number.isFinite(off) ? Math.max(-0.5, Math.min(0.5, off)) : 0);
  const hz = ds / lag, exp = rpm / 120;
  const r0 = ac(0);
  return { expectedHz: +exp.toFixed(2), measuredHz: +hz.toFixed(2), errPct: +((hz / exp - 1) * 100).toFixed(1), acPeak: +(bv / r0).toFixed(2) };
}

/**
 * Click / discontinuity detector: ratio of the largest sample-to-sample jump to the
 * 99.9th percentile jump inside [t0, t1]. A synthesis click shows as an isolated outlier (ratio ≫ 3).
 */
export function clickScore(x, sr, t0 = 0, t1 = Infinity) {
  const a = Math.max(1, Math.floor(t0 * sr)), b = Math.min(x.length, Math.floor(t1 * sr));
  const d = new Float32Array(b - a);
  for (let i = a; i < b; i++) d[i - a] = Math.abs(x[i] - x[i - 1]);
  const s = Float32Array.from(d).sort();
  const p999 = s[Math.floor(s.length * 0.999)] || 1e-9, mx = s[s.length - 1];
  return +(mx / p999).toFixed(2);
}

/** Level continuity over a ramp: max change (dB) between consecutive engine-cycle RMS windows. */
export function rampContinuity(x, sr, t0, t1, rpmAt) {
  const out = [];
  let t = t0;
  while (t < t1) {
    const T = Math.max(0.02, (120 / Math.max(rpmAt(t), 300)) * 2); // two firing periods
    const a = Math.floor(t * sr), b = Math.min(x.length, Math.floor((t + T) * sr));
    let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i];
    out.push(db(Math.sqrt(s / Math.max(1, b - a))));
    t += T;
  }
  let mx = 0; for (let i = 1; i < out.length; i++) mx = Math.max(mx, Math.abs(out[i] - out[i - 1]));
  return +mx.toFixed(1);
}

// ── spectrogram PNG (for eyeballing timbre) ──
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j];
        const vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** Average magnitude spectrum (dB) over [t0,t1] → array of [hz, db] at given probe frequencies. */
export function spectrumBands(x, sr, t0, t1, bands = [[20, 60], [60, 150], [150, 400], [400, 1000], [1000, 2500], [2500, 6000], [6000, 16000]]) {
  const N = 4096, re = new Float64Array(N), im = new Float64Array(N), acc = new Float64Array(N / 2);
  let frames = 0;
  for (let s = Math.floor(t0 * sr); s + N <= Math.min(x.length, t1 * sr); s += N / 2) {
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N / 2; i++) acc[i] += re[i] * re[i] + im[i] * im[i];
    frames++;
  }
  return bands.map(([a, b]) => {
    let s = 0; for (let i = Math.ceil(a * N / sr); i < Math.min(N / 2, b * N / sr); i++) s += acc[i];
    return `${a}-${b}:${(10 * Math.log10(s / Math.max(frames, 1) + 1e-12)).toFixed(0)}`;
  }).join(' ');
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function png(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

/** Log-frequency spectrogram (30 Hz – 8 kHz) + waveform strip. */
export function spectrogramPng(file, x, sr, { hop = 256, N = 2048, h = 320 } = {}) {
  const frames = Math.floor((x.length - N) / hop);
  const w = Math.max(1, frames);
  const wh = 80, H = h + wh;
  const rgb = Buffer.alloc(w * H * 3);
  const re = new Float64Array(N), im = new Float64Array(N);
  const fLo = 30, fHi = 8000;
  for (let f = 0; f < frames; f++) {
    const s = f * hop;
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    fft(re, im);
    for (let y = 0; y < h; y++) {
      const hz = fLo * Math.pow(fHi / fLo, 1 - y / h);
      const bin = Math.min(N / 2 - 1, Math.round(hz * N / sr));
      const mag = 10 * Math.log10(re[bin] * re[bin] + im[bin] * im[bin] + 1e-12);
      const v = Math.max(0, Math.min(1, (mag + 20) / 70));
      const o = (y * w + f) * 3;
      rgb[o] = Math.round(255 * Math.min(1, v * 1.6)); rgb[o + 1] = Math.round(255 * Math.max(0, v * 1.6 - 0.6)); rgb[o + 2] = Math.round(255 * Math.max(0, 0.4 - Math.abs(v - 0.3)) * 2);
    }
    let mn = 0, mx = 0; for (let i = 0; i < hop; i++) { const v = x[s + i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    const y0 = Math.round(h + wh / 2 - mx * wh / 2), y1 = Math.round(h + wh / 2 - mn * wh / 2);
    for (let y = h; y < H; y++) { const o = (y * w + f) * 3; const on = y >= y0 && y <= y1; rgb[o] = on ? 120 : 20; rgb[o + 1] = on ? 200 : 20; rgb[o + 2] = on ? 255 : 30; }
  }
  png(file, w, H, rgb);
}

/** Run the standard checks for one rendered scenario. */
export function analyze(name, L, R, sr, scen) {
  const mono = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) mono[i] = 0.5 * (L[i] + R[i]);
  const res = { scenario: name, ...basicStats(L, R) };
  res.silentFrac = +silentFraction(mono, sr).toFixed(2);
  res.click = clickScore(mono, sr);
  if (scen.holds) res.periodicity = scen.holds.map((h) => ({ rpm: Math.round(h.rpm), ...firingPeriod(mono, sr, h.t0, h.t1, h.rpm) }));
  if (scen.holds) res.bands = scen.holds.map((h) => `${Math.round(h.rpm)}rpm ${spectrumBands(mono, sr, h.t0, h.t1)}`);
  if (scen.ramps && scen.rpmAt) {
    res.rampMaxStepDb = scen.ramps.map(([a, b]) => rampContinuity(mono, sr, a, b, scen.rpmAt));
    res.rampClick = scen.ramps.map(([a, b]) => clickScore(mono, sr, a, b));
  }
  return res;
}
