// Feasibility prototype for SYNTH-DESIGN.md (scratch only, not project code).
// Single-cylinder 0D thermodynamic model @ fs, coupled to 1D waveguide exhaust & intake.
// Usage: node proto.mjs <bike> <rpm> <throttle 0..1> [seconds] [muffler: chamber|straight|open] [wavOut]
import { writeFileSync } from 'node:fs';

const fs = 48000, TAU = Math.PI * 2, R = 287, PATM = 101325, LHV = 44e6;
const BIKES = {
  xr650r: { B: 0.100, S: 0.0826, l: 0.140, CR: 10.0, dIn: 0.037, dEx: 0.032, nV: 2, LIn: 0.0095, LEx: 0.009, ivo: 15, ivc: 45, evo: 45, evc: 15, adv0: 6, adv1: 31, advRpm0: 1300, advRpm1: 3500 },
  xr650l: { B: 0.100, S: 0.082, l: 0.140, CR: 8.3, dIn: 0.036, dEx: 0.031, nV: 2, LIn: 0.0085, LEx: 0.008, ivo: 5, ivc: 40, evo: 45, evc: 5, adv0: 8, adv1: 28, advRpm0: 1300, advRpm1: 4000 },
  xt600: { B: 0.095, S: 0.084, l: 0.146, CR: 8.5, dIn: 0.037, dEx: 0.032, nV: 2, LIn: 0.0084, LEx: 0.0082, ivo: 20, ivc: 50, evo: 55, evc: 15, adv0: 12, adv1: 36, advRpm0: 1200, advRpm1: 4500 },
  dr650se: { B: 0.100, S: 0.082, l: 0.140, CR: 9.5, dIn: 0.033, dEx: 0.028, nV: 2, LIn: 0.0086, LEx: 0.008, ivo: 17, ivc: 47, evo: 52, evc: 12, adv0: 10, adv1: 32, advRpm0: 1500, advRpm1: 4000 },
};
const [,, bikeId = 'xr650l', rpmArg = '3000', thrArg = '1', secArg = '2', mufArg = 'chamber', wavOut = ''] = process.argv;
const E = BIKES[bikeId];
const rpm = +rpmArg, thr = +thrArg, secs = +secArg;

// ── geometry ──
const Ap = Math.PI / 4 * E.B * E.B, rC = E.S / 2, Vd = Ap * E.S, Vc = Vd / (E.CR - 1);
const vol = (th) => { const s = Math.sin(th); return Vc + Ap * (rC * (1 - Math.cos(th)) + E.l - Math.sqrt(E.l * E.l - rC * rC * s * s)); };
// lift tables (1 deg bins over 720), timing given at 1 mm lift; seat-to-seat adds RAMP deg each side
const RAMP = 22;
function liftTable(openDeg, closeDeg, Lmax) { // angles in 0..720 crank deg, 0 = firing TDC
  const t = new Float64Array(721); let dur = closeDeg - openDeg; if (dur < 0) dur += 720;
  for (let i = 0; i <= 720; i++) {
    let x = i - openDeg; if (x < 0) x += 720;
    if (x <= dur) { const s = Math.sin(Math.PI * x / dur); t[i] = Lmax * Math.pow(s, 1.6); }
  }
  return t;
}
// 0 = firing TDC: expansion 0-180, exhaust 180-360, intake 360-540, compression 540-720
const exL = liftTable(180 - E.evo - RAMP, 360 + E.evc + RAMP, E.LEx);
const inL = liftTable(360 - E.ivo - RAMP, 540 + E.ivc + RAMP, E.LIn);
const lerpTab = (t, deg) => { const i = deg | 0, f = deg - i; return t[i] + (t[i + 1] - t[i]) * f; };

// ── compressible orifice: mass flow kg/s from (p1,T1) to (p2), positive if p1>p2 ──
function mdot(CdA, p1, T1, p2, T2, g) {
  let s = 1; if (p2 > p1) { const tp = p1; p1 = p2; p2 = tp; T1 = T2; s = -1; }
  if (CdA <= 0) return 0;
  let pr = p2 / p1; const prc = Math.pow(2 / (g + 1), g / (g - 1));
  if (pr < prc) pr = prc;
  const psi = Math.sqrt(Math.max(0, 2 * g / (g - 1) * (Math.pow(pr, 2 / g) - Math.pow(pr, (g + 1) / g))));
  return s * CdA * p1 / Math.sqrt(R * T1) * psi;
}

// ── waveguide segments ──
class Seg {
  constructor(L, d, T) { this.L = L; this.A = Math.PI / 4 * d * d; this.T = T; this.c = Math.sqrt(1.35 * R * T); this.rho = PATM / (R * T);
    this.Y = this.A / (this.rho * this.c); this.Z = 1 / this.Y;
    this.N = L * fs / this.c; const n = Math.ceil(this.N) + 4; this.f = new Float64Array(n); this.b = new Float64Array(n); this.n = n; this.w = 0;
    this.g = Math.exp(-0.15 * L / d * 0.02); // broadband loss per pass (tunable)
    this.lpF = 0; this.lpB = 0; this.a = 0.15; }
  readF() { return this._tap(this.f); } readB() { return this._tap(this.b); }
  _tap(buf) { let p = this.w - this.N; while (p < 0) p += this.n; const i = p | 0, fr = p - i, j = i + 1 === this.n ? 0 : i + 1; return buf[i] + (buf[j] - buf[i]) * fr; }
  write(fIn, bIn) { this.f[this.w] = fIn; this.b[this.w] = bIn; this.w = this.w + 1 === this.n ? 0 : this.w + 1; }
  pAt(frac) { // total pressure at position frac along the segment (for viz)
    const d = frac * this.N; let p1 = this.w - 1 - d, p2 = this.w - 1 - (this.N - d);
    while (p1 < 0) p1 += this.n; while (p2 < 0) p2 += this.n; return this.f[p1 | 0] + this.b[p2 | 0]; }
}
// exhaust network (single chain); muffler variants
const Tex = 850, Tmuf = 650;
let exSegs;
if (mufArg === 'open') exSegs = [new Seg(0.95, 0.035, Tex), new Seg(0.45, 0.042, Tmuf)];
else if (mufArg === 'straight') exSegs = [new Seg(0.95, 0.035, Tex), new Seg(0.45, 0.042, Tmuf)]; // + packing loss below
else exSegs = [new Seg(0.95, 0.035, Tex), new Seg(0.12, 0.042, Tmuf), new Seg(0.32, 0.105, Tmuf), new Seg(0.10, 0.030, Tmuf)];
if (mufArg === 'straight') { exSegs[1].g = 0.8; exSegs[1].a = 0.06; }
const inSegs = [new Seg(0.22, 0.040, 310), new Seg(0.25, 0.17, 300), new Seg(0.15, 0.05, 300)]; // runner, airbox, snorkel

// junction between seg a (end) and seg b (start) in a chain; returns nothing, writes into arrays
function chainStep(segs, portIncomingOut, portOutgoing, endRefl, orifK = 0) {
  // gather arrivals
  const n = segs.length;
  const fo = new Array(n), bo = new Array(n); // allocation-free in real impl; fine in proto
  for (let i = 0; i < n; i++) {
    const s = segs[i];
    let f = s.readF() * s.g, b = s.readB() * s.g;
    s.lpF += s.a * (f - s.lpF); s.lpB += s.a * (b - s.lpB);
    // loss filter: mix of direct & low-passed (frequency-dependent loss)
    fo[i] = 0.5 * f + 0.5 * s.lpF; bo[i] = 0.5 * b + 0.5 * s.lpB;
  }
  portIncomingOut.v = bo[0];
  const fIn = new Array(n), bIn = new Array(n);
  fIn[0] = portOutgoing.v;
  for (let i = 0; i < n - 1; i++) {
    const A = segs[i], Bs = segs[i + 1];
    if (i === 0 && orifK > 0) { // lumped throttle orifice between seg0 end and seg1 start (closed-form quadratic)
      const Zs = A.Z + Bs.Z, D = 2 * (fo[i] - bo[i + 1]), rho = Bs.rho, K2 = orifK * orifK;
      const Q = Math.sign(D) * (-Zs + Math.sqrt(Zs * Zs + 2 * rho * Math.abs(D) / K2)) * K2 / rho; // +x volume flow
      bIn[i] = fo[i] - A.Z * Q; fIn[i + 1] = bo[i + 1] + Bs.Z * Q; continue;
    }
    const pJ = 2 * (A.Y * fo[i] + Bs.Y * bo[i + 1]) / (A.Y + Bs.Y);
    bIn[i] = pJ - fo[i]; fIn[i + 1] = pJ - bo[i + 1];
  }
  const last = segs[n - 1], inc = fo[n - 1];
  endRefl.lp += endRefl.a * (inc - endRefl.lp);
  const refl = -0.97 * endRefl.lp;
  bIn[n - 1] = refl;
  const Uout = (inc - refl) / last.Z;
  for (let i = 0; i < n; i++) segs[i].write(fIn[i], bIn[i]);
  return Uout;
}

// ── run ──
const N = Math.round(secs * fs);
const out = new Float32Array(N), outIn = new Float32Array(N);
let th = 0; // crank angle rad, 0 = firing TDC
const w = rpm / 60 * TAU, dth = w / fs;
let V = vol(th), p = PATM * 1.0, T = 400, m = p * V / (R * T), mb = m * 0.1;
let burning = false, Qtot = 0, xbPrev = 0, cycleStart = 0, thSpark = 0, burnDur = 60 * Math.PI / 180;
let pin = { v: 0 }, pexOut = { v: 0 }, pinIn = { v: 0 }, pinOut = { v: 0 };
const endEx = { lp: 0, a: 0.35 }, endIn = { lp: 0, a: 0.25 };
let mdEx = 0, mdIn = 0, Uprev = 0, UprevIn = 0;
let rng = 12345; const rnd = () => { rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5; return ((rng >>> 0) / 4294967296); };
const adv = Math.min(E.adv1, E.adv0 + (E.adv1 - E.adv0) * Math.max(0, (rpm - E.advRpm0) / (E.advRpm1 - E.advRpm0)));
let pmax = 0, pmaxDeg = 0, work = 0, cycles = 0, imepSum = 0, trapped = 0, trappedSum = 0, nanFlag = false;
const runnerA = inSegs[0].A, thrA = Math.max(0.0006 * 0.04, thr * runnerA); // idle bypass ~ 2.4% area
const t0 = performance.now();
const cycWork = [];
for (let k = 0; k < N; k++) {
  const deg = ((th * 180 / Math.PI) % 720 + 720) % 720;
  const Vn = vol(th + dth), dV = Vn - V;
  // gas props
  const g = 1.38 - 0.08 * Math.min(1, Math.max(0, (T - 300) / 2200));
  // valve areas
  const LiE = lerpTab(exL, deg), LiI = lerpTab(inL, deg);
  const AEx = 0.7 * Math.min(E.nV * Math.PI * E.dEx * LiE, E.nV * Math.PI / 4 * (0.88 * E.dEx) ** 2);
  const AIn = 0.65 * Math.min(E.nV * Math.PI * E.dIn * LiI, E.nV * Math.PI / 4 * (0.88 * E.dIn) ** 2);
  // ── exhaust port coupling: solve mdot with p_port = PATM + 2 p- + Z * mdot/rho ──
  const sE = exSegs[0];
  const pm = pin.v; // incoming wave at port (from previous step's chain)
  let md = mdEx;
  for (let it = 0; it < 3; it++) {
    const pp = PATM + 2 * pm + sE.Z * md / sE.rho;
    const f0 = md - mdot(AEx, p, T, Math.max(pp, 2e4), sE.T, g);
    const h = 1e-6 + Math.abs(md) * 1e-4;
    const pp2 = PATM + 2 * pm + sE.Z * (md + h) / sE.rho;
    const f1 = (md + h) - mdot(AEx, p, T, Math.max(pp2, 2e4), sE.T, g);
    const d = (f1 - f0) / h; md -= f0 / (Math.abs(d) > 1e-9 ? d : 1);
  }
  if (AEx <= 0) md = 0;
  mdEx = md;
  pexOut.v = pm + sE.Z * md / sE.rho; // outgoing wave p+ = p- + Z Q
  // ── intake port coupling (pipe flows INTO cylinder: positive mdIn) ──
  const sI = inSegs[0];
  const pmi = pinIn.v; let mi = mdIn;
  for (let it = 0; it < 3; it++) {
    // volume flow leaving the pipe toward the cylinder is in -x for this pipe orientation: p = 2p- - Z Q (port at x=0, flow toward port = -x)
    const pp = PATM + 2 * pmi - sI.Z * mi / sI.rho;
    const f0 = mi - mdot(AIn, Math.max(pp, 2e4), sI.T, p, T, g);
    const h = 1e-6 + Math.abs(mi) * 1e-4;
    const pp2 = PATM + 2 * pmi - sI.Z * (mi + h) / sI.rho;
    const f1 = (mi + h) - mdot(AIn, Math.max(pp2, 2e4), sI.T, p, T, g);
    const d = (f1 - f0) / h; mi -= f0 / (Math.abs(d) > 1e-9 ? d : 1);
  }
  if (AIn <= 0) mi = 0;
  mdIn = mi;
  pinOut.v = pmi - sI.Z * mi / sI.rho;
  // ── combustion (Wiebe a=5, m=2) ──
  let dQc = 0;
  if (burning) {
    const x = (th - thSpark) / burnDur;
    const xb = x <= 0 ? 0 : 1 - Math.exp(-5 * x * x * x);
    dQc = Qtot * (xb - xbPrev); xbPrev = xb;
    mb += (m - mb) * (xb - (xbPrev - (xb - xbPrev))) * 0; // composition tracked below
    if (x > 1.5) { burning = false; mb = m; }
  }
  // ── wall heat (Woschni, motoring term only) ──
  const Sp = 2 * E.S * rpm / 60, hW = 3.26 * Math.pow(E.B, -0.2) * Math.pow(p / 1000, 0.8) * Math.pow(T, -0.55) * Math.pow(2.28 * Sp, 0.8);
  const Aw = 2 * Ap + Math.PI * E.B * (V - Vc) / Ap;
  const dQw = hW * Aw * (T - 450) / fs;
  // ── energy & mass ──
  const dmE = -md / fs, dmI = mi / fs;
  const TsrcE = md >= 0 ? T : sE.T, TsrcI = mi >= 0 ? sI.T : T;
  let dp = ((g - 1) * (dQc - dQw) + g * R * (TsrcE * dmE + TsrcI * dmI) - g * p * dV) / V;
  p += dp; m += dmE + dmI; V = Vn;
  if (m < 1e-7) m = 1e-7; if (p < 5000) p = 5000;
  T = p * V / (m * R);
  if (mi < 0) mb += dmI * (mb / m); else; // backflow carries burned gas out (approx)
  if (dmE < 0) mb += dmE * (mb / m); else mb += dmE;
  work += p * dV;
  if (p > pmax) { pmax = p; pmaxDeg = deg; }
  // ── waveguide steps ──
  const Uex = chainStep(exSegs, pin, pexOut, endEx);
  const Uin = chainStep(inSegs, pinIn, pinOut, endIn, thr < 1 ? 0.62 * thrA : 0);
  // radiation: far-field ∝ dU/dt
  out[k] = (Uex - Uprev) * fs; Uprev = Uex;
  outIn[k] = (Uin - UprevIn) * fs; UprevIn = Uin;
  if (!Number.isFinite(p) || !Number.isFinite(out[k])) { nanFlag = true; break; }
  // ── cycle events ──
  const prevDeg = deg; th += dth;
  const nd = ((th * 180 / Math.PI) % 720 + 720) % 720;
  const ivcDeg = 540 + E.ivc + RAMP * 0.5;
  if (prevDeg < ivcDeg && nd >= ivcDeg) { trapped = m - mb; trappedSum += trapped; }
  const sparkDeg = 720 - adv;
  if (prevDeg < sparkDeg && nd >= sparkDeg) {
    const cov = thr < 0.2 ? 0.08 : 0.03;
    const airM = Math.max(0, m - mb), afr = thr < 0.1 ? 14 : 12.8;
    Qtot = 0.82 * airM / afr * LHV * (1 + cov * (rnd() + rnd() + rnd() - 1.5) * 2);
    const resid = mb / m;
    burnDur = (58 + 30 * resid / 0.2 + 12 * Math.max(0, 1 - rpm / 4000)) * Math.PI / 180 * (1 + 0.08 * (rnd() - 0.5));
    thSpark = th + (10 + 6 * resid / 0.2) * Math.PI / 180; // ignition delay
    burning = true; xbPrev = 0;
  }
  if (prevDeg > 700 && nd < 20) { cycles++; if (cycles > 2) { imepSum += work / Vd; cycWork.push(work / Vd); } work = 0; }
}
const t1 = performance.now();
const imep = imepSum / Math.max(1, cycles - 2);
const cyc = Math.max(1, cycles - 2);
const veff = (trappedSum / cycles) / (Vd * PATM / (R * 300));
const sd = Math.sqrt(cycWork.reduce((a, x) => a + (x - imep) ** 2, 0) / Math.max(1, cycWork.length));
const rms = (a) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
console.log(JSON.stringify({ bike: bikeId, rpm, thr, muffler: mufArg, nan: nanFlag, cycles,
  pmax_bar: +(pmax / 1e5).toFixed(1), pmax_deg_ATDC: +((pmaxDeg + 360) % 720 - 360).toFixed(0),
  imep_bar: +(imep / 1e5).toFixed(2), cov_imep_pct: +(100 * sd / Math.abs(imep)).toFixed(1),
  torque_indicated_Nm: +(imep * Vd / (4 * Math.PI)).toFixed(1), vol_eff: +veff.toFixed(2),
  rms_exhaust: +rms(out.subarray(fs / 2)).toExponential(2), rms_intake: +rms(outIn.subarray(fs / 2)).toExponential(2),
  ms_per_s_audio: +((t1 - t0) / secs).toFixed(1), pct_one_core: +((t1 - t0) / secs / 10).toFixed(2) }));
if (wavOut) {
  const x = out.subarray(0), pk = x.reduce((a, v) => Math.max(a, Math.abs(v)), 1e-9);
  const buf = Buffer.alloc(44 + N * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(fs, 24); buf.writeUInt32LE(fs * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(N * 2, 40);
  for (let i = 0; i < N; i++) buf.writeInt16LE(Math.round(32767 * 0.9 * x[i] / pk), 44 + i * 2);
  writeFileSync(wavOut, buf);
}
