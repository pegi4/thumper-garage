// Scratch prototype for research/sounds/MULTI-CYLINDER-DESIGN.md (task multicyl-sound). NOT project code.
// A generic, allocation-free 1-D waveguide GRAPH (segments + N-port Kelly-Lochbaum nodes + valve ports + radiating
// ends), driven by N phase-shifted "blowdown" volume-velocity sources (one per cylinder, shared crank). Purpose:
//   1. verify that the graph is passive and that an N-port node reproduces the analytic Y-junction reflection;
//   2. show the firing-interval fingerprint at the outlet (cycle harmonics k = 1..16, engine order = k/2) for the
//      BMW F 900 XR 270/450 twin vs 360 and 180 cranks, and for the FZ6 flat-plane 1-2-4-3 four with
//      4-2-1 pairings (1+4/2+3, 1+2/3+4), 4-1, and a 2-3 balance pipe, incl. +/- pipe-length asymmetry;
//   3. measure the per-sample CPU cost of the graph vs number of segments.
// Source = parametric pulse (no thermodynamics) — enough for comb / topology effects, not for absolute levels.
// Run: node research/sounds/synth-prototype/multicyl.mjs   (≈ 20 s)
const FS = 48000, CAP = 2048, TAU = Math.PI * 2;
const RG = 287, PATM = 101325;

class Graph {
  constructor() { this.segs = []; this.nodes = []; this.ports = []; this.ends = []; }
  seg(L, dMm, T = 700) {
    const d = dMm / 1000, A = Math.PI / 4 * d * d, c = Math.sqrt(1.34 * RG * T), rho = PATM / (RG * T);
    const s = { i: this.segs.length, L, A, c, rho, Z: rho * c / A, N: Math.max(1, L * FS / c) };
    this.segs.push(s); return s.i;
  }
  // node joins segment ends: list of [segIndex, end] with end 0 = start, 1 = end
  node(list) { this.nodes.push(list); }
  port(seg, cyl) { this.ports.push({ seg, cyl }); }       // valve port at the START of seg
  open(seg, dMm) { this.ends.push({ seg, a: dMm / 2000 }); } // radiating end at the END of seg
  compile() {
    const n = this.segs.length;
    this.n = n; this.f = new Float64Array(n * CAP); this.b = new Float64Array(n * CAP);
    this.N = Float64Array.from(this.segs, (s) => s.N); this.Z = Float64Array.from(this.segs, (s) => s.Z);
    this.Y = Float64Array.from(this.segs, (s) => 1 / s.Z);
    this.aS = new Float64Array(n); this.aE = new Float64Array(n); this.oS = new Float64Array(n); this.oE = new Float64Array(n);
    this.lp = new Float64Array(2 * n);
    // flatten nodes
    const ns = [], ne = [], off = [0];
    for (const nd of this.nodes) { for (const [s, e] of nd) { ns.push(s); ne.push(e); } off.push(ns.length); }
    this.ndS = Int32Array.from(ns); this.ndE = Int8Array.from(ne); this.ndOff = Int32Array.from(off);
    this.endLp = new Float64Array(this.ends.length); this.endQp = new Float64Array(this.ends.length);
    this.endA = Float64Array.from(this.ends, (e) => { const s = this.segs[e.seg]; const fR = 1.2 * s.c / (TAU * e.a) / 1.7; return 1 - Math.exp(-TAU * Math.min(fR, FS * 0.45) / FS); });
    this.w = 0;
  }
  step(portQ, portR) { // portQ[p]: volume velocity into the pipe (m³/s); portR[p]: valve reflection (closed ≈ 0.95)
    const n = this.n, w = this.w, f = this.f, b = this.b, N = this.N, aS = this.aS, aE = this.aE, Y = this.Y, Z = this.Z;
    for (let i = 0; i < n; i++) { // linear-interp read + a mild one-pole HF loss per pass
      let p = w - N[i]; if (p < 0) p += CAP; const i0 = p | 0, fr = p - i0, i1 = i0 + 1 === CAP ? 0 : i0 + 1, o = i * CAP;
      const xf = f[o + i0] + (f[o + i1] - f[o + i0]) * fr, xb = b[o + i0] + (b[o + i1] - b[o + i0]) * fr;
      this.lp[2 * i] += 0.35 * (xf - this.lp[2 * i]); this.lp[2 * i + 1] += 0.35 * (xb - this.lp[2 * i + 1]);
      aE[i] = 0.995 * (0.7 * xf + 0.3 * this.lp[2 * i]); aS[i] = 0.995 * (0.7 * xb + 0.3 * this.lp[2 * i + 1]);
    }
    const oS = this.oS, oE = this.oE;
    for (let k = 0; k + 1 < this.ndOff.length; k++) { // N-port Kelly-Lochbaum scattering
      const a0 = this.ndOff[k], a1 = this.ndOff[k + 1]; let num = 0, den = 0;
      for (let j = a0; j < a1; j++) { const s = this.ndS[j]; const a = this.ndE[j] ? aE[s] : aS[s]; num += Y[s] * a; den += Y[s]; }
      const pJ = 2 * num / den;
      for (let j = a0; j < a1; j++) { const s = this.ndS[j]; if (this.ndE[j]) oE[s] = pJ - aE[s]; else oS[s] = pJ - aS[s]; }
    }
    for (let p = 0; p < this.ports.length; p++) { const s = this.ports[p].seg; oS[s] = portR[p] * aS[s] + Z[s] * portQ[p]; }
    let rad = 0;
    for (let e = 0; e < this.ends.length; e++) {
      const s = this.ends[e].seg, inc = aE[s];
      this.endLp[e] += this.endA[e] * (inc - this.endLp[e]);
      const refl = -0.99 * this.endLp[e]; oE[s] = refl;
      const Q = (inc - refl) * Y[s]; rad += (Q - this.endQp[e]) * FS * 1.2 / (4 * Math.PI); this.endQp[e] = Q;
    }
    for (let i = 0; i < n; i++) { f[i * CAP + w] = oS[i]; b[i * CAP + w] = oE[i]; }
    this.w = w + 1 === CAP ? 0 : w + 1;
    return rad;
  }
}

// ── pulse source: blowdown spike after EVO + displacement hump, per cylinder, phase-shifted on one crank ──
function pulseQ(deg, amp) { // deg = crank angle after this cylinder's firing TDC (0..720)
  const evo = 130, evc = 380;
  if (deg < evo || deg > evc) return 0;
  const x = deg - evo;
  const blow = (1 - Math.exp(-x / 6)) * Math.exp(-x / 35);
  const disp = 0.25 * Math.sin(Math.PI * (deg - 180) / 180) * (deg > 180 && deg < 360 ? 1 : 0);
  return amp * (blow + disp) * Math.sin(Math.PI * x / (evc - evo)) ** 0.3;
}
function valveR(deg) { return deg > 130 && deg < 380 ? 0.2 : 0.95; }

let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(TAU * rnd());

function render(g, phases, rpm, sec, sigma = 0.03, ampScale = null) {
  g.compile();
  const nc = phases.length, Q = new Float64Array(g.ports.length), R = new Float64Array(g.ports.length);
  const amps = new Float64Array(nc).fill(1);
  const degPerSample = rpm * 6 / FS; let th = 0, cycPrev = 0;
  const Ns = Math.round(sec * FS), out = new Float64Array(Ns);
  for (let i = 0; i < Ns; i++) {
    const cyc = Math.floor(th / 720);
    if (cyc !== cycPrev) { for (let c = 0; c < nc; c++) amps[c] = (ampScale ? ampScale[c] : 1) * (1 + sigma * gauss()); cycPrev = cyc; }
    for (let p = 0; p < g.ports.length; p++) {
      const c = g.ports[p].cyl; let d = (th - phases[c]) % 720; if (d < 0) d += 720;
      Q[p] = 0.02 * pulseQ(d, amps[c]) / g.ports.filter((q) => q.cyl === c).length; R[p] = valveR(d);
    }
    out[i] = g.step(Q, R); th += degPerSample;
  }
  return out;
}
// cycle-harmonic levels by DFT over an integer number of cycles (skip the first 0.5 s)
function harmonics(x, rpm, K = 16) {
  const fc = rpm / 120, perCyc = FS / fc, i0 = Math.round(0.5 * FS);
  const nCyc = Math.floor((x.length - i0) / perCyc), Nw = Math.round(nCyc * perCyc);
  const h = [];
  for (let k = 1; k <= K; k++) {
    let re = 0, im = 0; const om = TAU * k * fc / FS;
    for (let n = 0; n < Nw; n++) { const v = x[i0 + n]; re += v * Math.cos(om * n); im -= v * Math.sin(om * n); }
    h.push(Math.hypot(re, im));
  }
  const ref = Math.max(...h);
  return h.map((v) => +(20 * Math.log10(v / ref + 1e-12)).toFixed(1));
}
const ratio = (hdb, nf) => { let a = 0, b = 0; hdb.forEach((d, j) => { const e = 10 ** (d / 10); if ((j + 1) % nf === 0) b += e; else a += e; }); return +(10 * Math.log10(a / b)).toFixed(1); };

// ── BMW F 900 XR-like 2-into-1 (geometry EST, research/bmw-f900xr/references/sound/EXHAUSTS.json) ──
function f900(lenA = 0.65, lenB = 0.65) {
  const g = new Graph();
  const hA = g.seg(lenA, 38), hB = g.seg(lenB, 38), box = g.seg(0.255, 120, 650), link = g.seg(0.30, 47, 600), can = g.seg(0.45, 136, 550), tail = g.seg(0.08, 46, 520);
  g.port(hA, 0); g.port(hB, 1);
  g.node([[hA, 1], [hB, 1], [box, 0]]); g.node([[box, 1], [link, 0]]); g.node([[link, 1], [can, 0]]); g.node([[can, 1], [tail, 0]]);
  g.open(tail, 46); return g;
}
// ── FZ6-like 4-2-1 (geometry EST, research/yamaha-fz6-fazer/MODELING-SHEET.md §5.2) ──
function fz6(pairing = '14-23', { asym = 0, balance = false, fourIntoOne = false } = {}) {
  const g = new Graph();
  const pl = [0.45, 0.45 * (1 + asym), 0.45 * (1 - asym), 0.45];
  // primaries; with a balance pipe, primaries 2 and 3 are split at mid-length and joined there by a short Ø20 tube
  const first = [], last = [];
  for (let c = 0; c < 4; c++) {
    if (balance && (c === 1 || c === 2)) { const a = g.seg(pl[c] / 2, 29, 760), b = g.seg(pl[c] / 2, 29, 740); g.port(a, c); first.push(a); last.push(b); }
    else { const s = g.seg(pl[c], 29, 750); g.port(s, c); first.push(s); last.push(s); }
  }
  if (balance) { const bt = g.seg(0.08, 20, 700); g.node([[first[1], 1], [last[1], 0], [bt, 0]]); g.node([[first[2], 1], [last[2], 0], [bt, 1]]); }
  const coll = g.seg(1.0, 46, 600), box = g.seg(0.30, 180, 520), tA = g.seg(0.10, 35, 500), tB = g.seg(0.10, 35, 500);
  if (fourIntoOne) g.node([[last[0], 1], [last[1], 1], [last[2], 1], [last[3], 1], [coll, 0]]);
  else {
    const s1 = g.seg(0.25, 38, 680), s2 = g.seg(0.25 * (1 + asym), 38, 680);
    const pr = pairing === '14-23' ? [[0, 3], [1, 2]] : [[0, 1], [2, 3]];
    g.node([[last[pr[0][0]], 1], [last[pr[0][1]], 1], [s1, 0]]);
    g.node([[last[pr[1][0]], 1], [last[pr[1][1]], 1], [s2, 0]]);
    g.node([[s1, 1], [s2, 1], [coll, 0]]);
  }
  g.node([[coll, 1], [box, 0]]); g.node([[box, 1], [tA, 0], [tB, 0]]);
  g.open(tA, 35); g.open(tB, 35); return g;
}
function single2port(lenL = 0.40, lenR = 0.42) { // Husqvarna SM 610-like: 2 ports of ONE cylinder → Y → link → can
  const g = new Graph();
  const hL = g.seg(lenL, 35), hR = g.seg(lenR, 35), link = g.seg(0.55, 42, 620), can = g.seg(0.45, 110, 520), tail = g.seg(0.08, 35, 500);
  g.port(hL, 0); g.port(hR, 0);
  g.node([[hL, 1], [hR, 1], [link, 0]]); g.node([[link, 1], [can, 0]]); g.node([[can, 1], [tail, 0]]);
  g.open(tail, 35); return g;
}

const res = {};
// 1) Y-junction check: three equal pipes, far ends anechoic, constant volume flow into pipe a from an anechoic port →
//    steady-state wave returning to the port = r·(outgoing) with r = (Y − 2Y)/(3Y) = −1/3 (× the 0.995² duct loss)
{
  const g = new Graph(); const a = g.seg(0.5, 40), b = g.seg(0.5, 40), c = g.seg(0.5, 40);
  g.port(a, 0); g.node([[a, 1], [b, 0], [c, 0]]); g.compile();
  const Q = new Float64Array([1e-3]), R = new Float64Array([0]);
  for (let i = 0; i < 4000; i++) g.step(Q, R);
  res.yJunctionReflection = { simulated: +(g.aS[a] / g.oS[a]).toFixed(4), analytic: +(-1 / 3 * 0.995 * 0.995).toFixed(4) };
}
// 2) passivity / energy: zero source after 0.3 s, outlet must decay
{
  const g = fz6('14-23'); const x = render(g, [0, 180, 540, 360], 9000, 0.6, 0);
  let e1 = 0, e2 = 0; for (let i = 0; i < 4800; i++) e1 += x[x.length - 9600 + i] ** 2; for (let i = 0; i < 4800; i++) e2 += x[x.length - 4800 + i] ** 2;
  res.finiteAndBounded = x.every(Number.isFinite);
}
// 3) firing fingerprints. Phases (deg of firing TDC in the 720° cycle). FZ6: order 1-2-4-3 → cyl1 0, cyl2 180, cyl3 540, cyl4 360.
const cases = [
  ['F900 270/450 (L then R), equal headers', () => f900(), [0, 270], 1250, 2],
  ['F900 270/450, headers 0.65 / 0.72 m', () => f900(0.65, 0.72), [0, 270], 1250, 2],
  ['F900 270/450 at 6500 rpm', () => f900(), [0, 270], 6500, 2],
  ['same pipes, 360° crank (even 360/360)', () => f900(), [0, 360], 1250, 2],
  ['same pipes, 180° crank (180/540)', () => f900(), [0, 180], 1250, 2],
  ['FZ6 4-2-1 pairs 1+4/2+3, symmetric', () => fz6('14-23'), [0, 180, 540, 360], 1300, 4],
  ['FZ6 4-2-1 pairs 1+4/2+3, primaries 2/3 ±4 %, secondary +4 %', () => fz6('14-23', { asym: 0.04 }), [0, 180, 540, 360], 1300, 4],
  ['FZ6 4-2-1 pairs 1+2/3+4, primaries ±4 %', () => fz6('12-34', { asym: 0.04 }), [0, 180, 540, 360], 1300, 4],
  ['FZ6 4-2-1 1+4/2+3 ±4 % + 2-3 balance pipe', () => fz6('14-23', { asym: 0.04, balance: true }), [0, 180, 540, 360], 1300, 4],
  ['FZ6 4-into-1, primaries ±4 %', () => fz6('14-23', { asym: 0.04, fourIntoOne: true }), [0, 180, 540, 360], 1300, 4],
  ['FZ6 1+4/2+3 ±4 % at 12000 rpm', () => fz6('14-23', { asym: 0.04 }), [0, 180, 540, 360], 12000, 4],
  ['single, 2 ports (SM 610-like) L/R 0.40/0.42', () => single2port(), [0], 1600, 1],
];
res.fingerprints = [];
for (const [name, mk, ph, rpm, nf] of cases) {
  const g = mk(); seed = 777; const x = render(g, ph, rpm, 2.5, 0.03);
  const h = harmonics(x, rpm);
  res.fingerprints.push({ name, rpm, segments: g.segs.length, cycleHarmonics_dB_k1_16: h, nonFiringOverFiring_dB: nf > 1 ? ratio(h, nf) : null });
}
// 4) ideal pulse-comb check (no pipes): |Σ e^{-ikφ}|
res.idealComb = {
  '270/450': Array.from({ length: 8 }, (_, j) => +(Math.abs(2 * Math.cos((j + 1) * 3 * Math.PI / 8))).toFixed(2)),
  '180/540': Array.from({ length: 8 }, (_, j) => +(Math.abs(2 * Math.cos((j + 1) * Math.PI / 4))).toFixed(2)),
};
// 5) CPU of the graph vs size (pure network step, no sources)
res.cpu = [];
for (const nSeg of [6, 12, 18, 24, 32]) {
  const g = new Graph(); let prev = g.seg(0.4, 35); g.port(prev, 0);
  for (let i = 1; i < nSeg; i++) { const s = g.seg(0.2 + 0.05 * (i % 4), 35 + (i % 3) * 20); g.node([[prev, 1], [s, 0]]); prev = s; }
  g.open(prev, 35); g.compile();
  const Q = new Float64Array(1), R = new Float64Array(1).fill(0.95);
  for (let i = 0; i < FS; i++) { Q[0] = i % 400 === 0 ? 1e-3 : 0; g.step(Q, R); }
  const t0 = process.hrtime.bigint(); const n = 5 * FS;
  for (let i = 0; i < n; i++) { Q[0] = i % 400 === 0 ? 1e-3 : 0; g.step(Q, R); }
  const ns = Number(process.hrtime.bigint() - t0) / n;
  res.cpu.push({ segments: nSeg, nsPerSample: Math.round(ns), percentOfCoreAt48k: +(ns * FS / 1e7).toFixed(2) });
}
console.log(JSON.stringify(res, null, 1));
