// Expansion-chamber TL check: lossless waveguide scattering vs analytic formula
const fs = 48000, c = 520, N = 1 << 15;
const segs = [{ L: 0.5, d: 0.035 }, { L: 0.32, d: 0.105 }, { L: 2.0, d: 0.035 }].map(s => {
  const A = Math.PI / 4 * s.d * s.d, n = Math.round(s.L * fs / c); // integer delays for the check
  return { A, Y: A, n, f: new Float64Array(n), b: new Float64Array(n), w: 0 };
});
const tap = (s, buf) => buf[s.w]; // oldest sample (delay n)
const inc = new Float64Array(N), tr = new Float64Array(N);
for (let k = 0; k < N; k++) {
  const src = k === 0 ? 1 : 0;
  const fo = segs.map(s => tap(s, s.f)), bo = segs.map(s => tap(s, s.b));
  const fIn = [src, 0, 0], bIn = [0, 0, 0];
  for (let i = 0; i < 2; i++) { const A = segs[i], B = segs[i + 1]; const pJ = 2 * (A.Y * fo[i] + B.Y * bo[i + 1]) / (A.Y + B.Y); bIn[i] = pJ - fo[i]; fIn[i + 1] = pJ - bo[i + 1]; }
  bIn[2] = 0; // anechoic end
  inc[k] = src; tr[k] = fo[2];
  segs.forEach((s, i) => { s.f[s.w] = fIn[i]; s.b[s.w] = bIn[i]; s.w = (s.w + 1) % s.n; });
}
const m = (0.105 / 0.035) ** 2, Lc = segs[1].n * c / fs;
const mag = (x, f) => { let re = 0, im = 0; for (let k = 0; k < N; k++) { const a = 2 * Math.PI * f * k / fs; re += x[k] * Math.cos(a); im -= x[k] * Math.sin(a); } return Math.hypot(re, im); };
let maxErr = 0;
for (const f of [50, 100, 200, 300, 400, 500, 600, 700, 812, 900, 1000, 1200, 1500, 2000]) {
  const sim = 20 * Math.log10(mag(inc, f) / mag(tr, f));
  const k = 2 * Math.PI * f / c, ana = 10 * Math.log10(1 + 0.25 * (m - 1 / m) ** 2 * Math.sin(k * Lc) ** 2);
  maxErr = Math.max(maxErr, Math.abs(sim - ana));
  console.log(f.toString().padStart(5), 'Hz  sim', sim.toFixed(2).padStart(6), 'dB  analytic', ana.toFixed(2).padStart(6), 'dB');
}
console.log('m =', m.toFixed(2), 'Lc =', Lc.toFixed(4), 'max |err| =', maxErr.toFixed(3), 'dB');
