// ─────────────────────────────────────────────────────────────────────────────
// Multi-cylinder physical engine: N copies of the calibrated single-cylinder model (model.js) on one crank, with
// firing offsets from a firing table, per-cylinder static trims and independent cycle-to-cycle variation, coupled to
// BRANCHING exhaust and intake waveguide networks (n-way junctions, collectors, balance pipes, boxes, catalysts,
// several outlets). Design: research/sounds/MULTI-CYLINDER-DESIGN.md (§3 cylinder bank, §5 graph, §6 intake,
// §9.3 tiers). Pure JS, imports only model.js (the worklet blob fallback concatenates both files: every top-level
// name here is prefixed so nothing collides with model.js).
//
// REGRESSION RULE: the five single-cylinder bikes never reach this file. createEngine() returns the untouched
// PhysicalEngine for any config without `engine.cylinders > 1` or a graph network, so their sound is bit-identical.
// MultiEngine also accepts the old single-path configs (converted to a one-branch graph); with N = 1 its output
// tracks PhysicalEngine within float noise (tools/engine-lab-test.mjs MC0) — the check that the cylinder copy is exact.
//
// Network spec (compiled on the main thread by src/audio/physical/networks.js; JSON-clonable):
//   { graph: 1,
//     branches: [{ segs:[{L,d,role,loss,x0?}], junc:[2-port between segs: kl|orifice|screen|volume|catalyst],
//                  start:{port:k}|{node:n}, end:{outlet:o}|{node:n}, popJ?, balance?, role? }],
//     nodes:    [{ type:'kl'|'volume', V?, rz?, Kc?, Kd?, Kin?, Kout? }],   // n-way junctions (degree 1…8)
//     ports:    [{ cyl, share }],                                         // valve port k of cylinder `cyl`
//     outlets:  [{ d, src }],                                             // radiating ends → listener source 0/1 (exhaust A/B) or 2 (intake)
//     throttles? (intake: junctions with throttle:true), mouthGain, hissGain, meta }
// ─────────────────────────────────────────────────────────────────────────────
import { PhysicalEngine, MODEL_INTERNALS, MASTER_GAIN, BLOWBY_AREA, LISTENER_PRESETS, lineBoxMean } from './model.js';
// two-stroke engines (twostroke.js) run their pipes on Net: used at call time only, so the import cycle is safe
import { TwoStrokeEngine, isTwoStroke } from './twostroke.js';

const MCI = MODEL_INTERNALS;
const MC_TAU = Math.PI * 2, MC_DEG = Math.PI / 180, MC_R2D = 180 / Math.PI;
const MC_PATM = 101325, MC_RG = 287, MC_TAMB = 293, MC_LHV = 44e6, MC_AFRST = 14.6, MC_RHOAIR = 1.2;
const MC_CAP = MCI.CAP, MC_NZM = (1 << 18) - 1, MC_CTRL = MCI.CTRL;
const MC_NPTS = MCI.NPTS, MC_NIPTS = MCI.NIPTS, MC_NSTROBE = MCI.NSTROBE, MC_NSRC = MCI.NSRC, MC_DLEN = MCI.DLEN;
export const MC_MAXCYL = 6;
const MC_MAXS = 64, MC_MAXB = 32, MC_MAXN = 24, MC_MAXE = 96, MC_MAXP = 12, MC_MAXO = 6, MC_MAXR = 3;
const mcClamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// orifice flow with the out-parameter MC_OF[0] (same as model.js ofl: a double returned from a non-inlined call is boxed)
const MC_OF = new Float64Array(3);
function mcOfl(CdA, p1, T1, p2, T2, gw) {
  let sgn = 1, pu = p1, Tu = T1, pr = p2 / p1;
  if (p1 < p2) { sgn = -1; pu = p2; Tu = T2; pr = p1 / p2; }
  const LO = MCI.PSI_LO, HI = MCI.PSI_HI;
  const x = pr * MCI.PSI_N, i = x | 0, f = x - i;
  const a = LO[i] + (LO[i + 1] - LO[i]) * f;
  const b = HI[i] + (HI[i + 1] - HI[i]) * f;
  MC_OF[0] = sgn * CdA * pu / Math.sqrt(MC_RG * Tu) * (a + (b - a) * gw);
}
// the same orifice flow with √(R·T) of both sides precomputed (s1 = √(R·T1), s2 = √(R·T2)): bit-identical to mcOfl
// (sgn·CdA·pu / √(R·Tu) · ψ, evaluated in the same order) without a square root per call. The port Newtons call it 6×
// per open valve per sample; √(R·T) of the pipe gas only changes at control rate (Net.sRT, updateGas).
function mcOflS(CdA, p1, s1, p2, s2, gw) {
  let sgn = 1, pu = p1, su = s1, pr = p2 / p1;
  if (p1 < p2) { sgn = -1; pu = p2; su = s2; pr = p1 / p2; }
  const LO = MCI.PSI_LO, HI = MCI.PSI_HI;
  const x = pr * MCI.PSI_N, i = x | 0, f = x - i;
  const a = LO[i] + (LO[i + 1] - LO[i]) * f;
  const b = HI[i] + (HI[i + 1] - HI[i]) * f;
  MC_OF[0] = sgn * CdA * pu / su * (a + (b - a) * gw);
}
// the same flow plus its analytic partial derivatives (MC_OF[1] = ∂ṁ/∂p1, MC_OF[2] = ∂ṁ/∂p2) of the tabulated ψ: one
// call per Newton iteration instead of two (finite-difference slope). Used only by the N ≥ 3 fast path (MultiEngine.fast).
function mcOflD(CdA, p1, s1, p2, s2, gw) {
  const fwd = p1 >= p2, pu = fwd ? p1 : p2, su = fwd ? s1 : s2, pr = fwd ? p2 / p1 : p1 / p2;
  const LO = MCI.PSI_LO, HI = MCI.PSI_HI, NP = MCI.PSI_N;
  const x = pr * NP, i = x | 0, f = x - i;
  const a = LO[i] + (LO[i + 1] - LO[i]) * f, b = HI[i] + (HI[i + 1] - HI[i]) * f;
  const psi = a + (b - a) * gw;
  const dpsi = NP * ((LO[i + 1] - LO[i]) + ((HI[i + 1] - HI[i]) - (LO[i + 1] - LO[i])) * gw); // dψ/dpr
  const k = CdA / su;
  if (fwd) { MC_OF[0] = k * pu * psi; MC_OF[1] = k * (psi - pr * dpsi); MC_OF[2] = k * dpsi; }
  else { MC_OF[0] = -k * pu * psi; MC_OF[1] = -k * dpsi; MC_OF[2] = -k * (psi - pr * dpsi); }
}
/** a Modal bank whose whole state is exactly 0 (after flush) */
function mcSilent(m) { const y1 = m.y1, y2 = m.y2; for (let i = 0; i < m.n; i++) if (y1[i] !== 0 || y2[i] !== 0) return false; return true; }
const mcGamma = (T) => mcClamp(1.392 - 8.13e-5 * T, 1.25, 1.40);
// junction types inside a branch (between segment s and s+1)
const GJ_NONE = -1, GJ_KL = 0, GJ_ORI = 1, GJ_SCR = 2, GJ_VOL = 3, GJ_CAT = 4;
const GN_KL = 0, GN_VOL = 1;

// ── branching waveguide network ──────────────────────────────────────────────
// All segments of all branches live in flat typed arrays (struct of arrays) and the delay lines in ONE Float64Array
// (segment s owns [lOff[s], lOff[s] + lCap[s]), a power of two sized to the segment; converted configs keep CAP). A branch is a run of segments [b0, b1) with the existing 2-port junction types
// between them (code identical to model.js Chain); its two ends attach to a valve port, an n-port node or a radiating
// outlet. Per sample: read() all arrivals → the engine solves the valve ports → nodes() → scatter() writes the lines.
export class Net {
  constructor() {
    const F = (n) => new Float64Array(n), S = MC_MAXS, B = MC_MAXB, N = MC_MAXN, E = MC_MAXE;
    this.nS = 0; this.nB = 0; this.nN = 0; this.nE = 0; this.nP = 0; this.nO = 0; this.fs = 48000; this.w = 0; this.dcA = 0; this.nl = 0;
    this.lf = F(0); this.lb = F(0); this.hotNet = 0; this.ready = false;
    // delay lines: segment s owns [lOff[s], lOff[s] + lCap[s]) of lf / lb; lCap = power of two sized to the segment's
    // longest possible delay (coldest gas, finite-amplitude slow-down), so the whole network stays in L1/L2 cache.
    // The global write counter w runs modulo 1024 (a multiple of every lCap); segment position = w & (lCap − 1).
    this.lOff = new Int32Array(S); this.lMask = new Int32Array(S); this.lCap = F(S);
    this.L = F(S); this.A = F(S); this.d = F(S); this.xl = F(S); this.sBr = new Int16Array(S);
    this.T = F(S); this.sRT = F(S); this.c = F(S); this.rho = F(S); this.Z = F(S); this.Y = F(S); this.N = F(S); this.sT = F(S);
    this.lg = F(S); this.lk = F(S); this.la = F(S); this.lpF = F(S); this.lpB = F(S); this.dcF = F(S); this.dcB = F(S);
    this.fo = F(S); this.bo = F(S); this.fi = F(S); this.bi = F(S);
    this.nlK = F(S); this.nlF = F(S); this.nlB = F(S); this.nfE = F(S); this.nbE = F(S);
    this.jt = new Int8Array(S); this.jp = F(S); this.jq = F(S); this.js = F(S); this.jm = F(S); this.jK = F(S);
    this.jKf = F(S); this.jKb = F(S); this.jAs = F(S); this.jR = F(S); this.jG = F(S); this.jThr = new Uint8Array(S);
    // branches
    this.b0 = new Int16Array(B); this.b1 = new Int16Array(B);
    this.bSN = new Int16Array(B); this.bSP = new Int16Array(B); this.bEN = new Int16Array(B); this.bEO = new Int16Array(B);
    this.fin0 = F(B); this.bEnd = F(B); this.popQ = F(B); this.popJ = new Int16Array(B); this.bBal = new Uint8Array(B);
    this.bTin = F(B); this.bTend = F(B); this.bMd = F(B); this.bLen = F(B); this.order = new Int16Array(B);
    this.muffler0 = new Int16Array(B); // first non-header segment of a port branch (afterfire header mass)
    // outlets
    const O = MC_MAXO;
    this.oBr = new Int16Array(O); this.oSrc = new Int8Array(O); this.outR = F(O); this.outA = F(O); this.rA = F(O); this.rG = F(O);
    this.rLp = F(O); this.qEnd = F(O); this.Qm = F(O); this.Qprev = F(O); this.Qout = F(O); this.uOut = F(O); this.rad = F(O); this.endA = 0;
    // nodes and their ends
    this.nType = new Int8Array(N); this.nV = F(N); this.nRz = F(N); this.nKc = F(N); this.nKd = F(N); this.nKi = F(N); this.nKo = F(N);
    this.nOff = new Int16Array(N + 1); this.pC = F(N); this.nT = F(N); this.nMd = F(N); this.nOutN = new Int16Array(N);
    this.eBr = new Int16Array(E); this.eEnd = new Int8Array(E); this.eQ = F(E); this.eSeg = new Int16Array(E); this.eGt = F(E); this.iA = F(S);
    // ports
    this.portTransmission = F(MC_MAXP); this.pBr = new Int16Array(MC_MAXP); this.pCyl = new Int8Array(MC_MAXP); this.pShare = F(MC_MAXP);
    // visualisation routes (port → outlet), sampled at nPts points
    this.nR = 0; this.rtSeg = []; this.rtU = []; this.rtX = []; this.rtLen = F(MC_MAXR); this.rtSegs = [];
    for (let r = 0; r < MC_MAXR; r++) { this.rtSeg.push(new Int16Array(MC_NPTS)); this.rtU.push(F(MC_NPTS)); this.rtX.push(F(MC_NPTS)); }
    this.nPts = 0; this.Tref = 600; this.spec = null;
  }

  /** compile a network spec into the flat arrays. hot = exhaust (gas temperatures from the ports) */
  configure(spec, fs, nPts, hot) {
    // tDec: T(x) decay length ℓ_T (m) of the pipe gas temperature (spec.tDecay, 2T chambers; default 2.6 as before)
    this.spec = spec; this.fs = fs; this.hotNet = hot ? 1 : 0; this.tDec = spec.tDecay > 0 ? +spec.tDecay : 2.6; this.w = 0; this.dcA = 1 - Math.exp(-MC_TAU * 2 / fs);
    const br = spec.branches, nodes = spec.nodes || [], ports = spec.ports || [], outs = spec.outlets || [];
    if (br.length > MC_MAXB || nodes.length > MC_MAXN || ports.length > MC_MAXP || outs.length > MC_MAXO) throw new Error('network too large');
    let s = 0;
    this.nB = br.length; this.nN = nodes.length; this.nP = ports.length; this.nO = outs.length;
    for (let p = 0; p < this.nP; p++) { this.pCyl[p] = ports[p].cyl | 0; this.pShare[p] = ports[p].share == null ? 1 : +ports[p].share; this.pBr[p] = -1; }
    for (let n = 0; n < this.nN; n++) { this.nOutN[n] = 0; this.pC[n] = 0; }
    for (let b = 0; b < this.nB; b++) {
      const B = br[b], segs = B.segs, n = segs.length;
      if (s + n > MC_MAXS) throw new Error('network: too many segments');
      this.b0[b] = s; this.b1[b] = s + n; this.bBal[b] = B.balance ? 1 : 0;
      this.bSN[b] = B.start.node != null ? B.start.node : -1; this.bSP[b] = B.start.port != null ? B.start.port : -1;
      this.bEN[b] = B.end.node != null ? B.end.node : -1; this.bEO[b] = B.end.outlet != null ? B.end.outlet : -1;
      if (this.bSP[b] >= 0) this.pBr[this.bSP[b]] = b;
      if (this.bEO[b] >= 0) this.oBr[this.bEO[b]] = b;
      if (this.bSN[b] >= 0 && !B.balance) this.nOutN[this.bSN[b]]++;
      this.popJ[b] = B.popJ != null && B.popJ < n - 1 ? s + B.popJ : -1;
      this.fin0[b] = 0; this.bEnd[b] = 0; this.popQ[b] = 0;
      let x = 0;
      for (let i = 0; i < n; i++) {
        const g = segs[i], k = s + i;
        this.L[k] = g.L; this.d[k] = g.d; this.A[k] = Math.PI / 4 * g.d * g.d; this.xl[k] = g.x0 != null ? g.x0 : x; x += g.L;
        this.sBr[k] = b;
        const lo = g.loss || { g: 0.995, k: 0.25, fc: 2600 };
        this.lg[k] = lo.g; this.lk[k] = lo.k; this.la[k] = 1 - Math.exp(-MC_TAU * lo.fc / fs);
        this.lpF[k] = 0; this.lpB[k] = 0; this.dcF[k] = 0; this.dcB[k] = 0; this.T[k] = hot ? 600 : 305; this.sRT[k] = Math.sqrt(MC_RG * this.T[k]);
        this.jt[k] = GJ_NONE; this.jq[k] = 0; this.js[k] = 0; this.jThr[k] = 0; this.jR[k] = 0; this.jG[k] = 0;
      }
      // 2-port junctions inside the branch: exactly model.js Chain.configure
      for (let j = 0; j < n - 1; j++) {
        const jn = (B.junc && B.junc[j]) || { type: 'kl' }, k = s + j;
        const t = jn.type;
        this.jt[k] = t === 'orifice' ? GJ_ORI : t === 'screen' ? GJ_SCR : t === 'volume' ? GJ_VOL : t === 'catalyst' ? GJ_CAT : GJ_KL;
        this.jp[k] = t === 'orifice' ? Math.PI / 4 * (jn.d * 0.001) ** 2 * (jn.cd || 0.8) : t === 'screen' ? (jn.open || 0.5) : t === 'volume' ? (jn.V || 1e-3) : 0;
        this.jK[k] = this.jp[k];
        this.jR[k] = t === 'volume' ? (jn.rz || 0) : 0;
        if (t === 'screen') { const se = 0.75 * (jn.open || 0.5) * (jn.area || 1); this.jK[k] = Math.max(0.4, 1 / (se * se) - 1); }
        this.jm[k] = t === 'orifice' ? (jn.L || 0.02) : 0;
        if (t === 'catalyst') {
          // monolith: array of capillaries (Poiseuille, linear) + the inertance of the channel gas (MULTI-CYLINDER-DESIGN §5.5)
          const Af = Math.PI / 4 * (jn.faceD || 0.1) ** 2, op = jn.open || 0.8, dh = (jn.dh || 1.0) * 1e-3, Lc = jn.Lc || 0.1;
          this.jK[k] = 32 * Lc / (dh * dh * op * Af); // × μ(T) → R (Pa·s/m³)
          this.jm[k] = Lc / (op * Af);                // × ρ → inertance
        }
        if (jn.throttle) this.jThr[k] = 1;
      }
      for (let j = 0; j < n - 1; j++) {
        const k = s + j;
        this.jKf[k] = 0; this.jKb[k] = 0; this.jAs[k] = 1;
        const Jn = B.junc && B.junc[j], ck = Jn && Jn.coneK != null ? +Jn.coneK : -1;
        if (this.jt[k] !== GJ_KL || (Jn && Jn.lossless && ck < 0)) continue;
        const a0 = this.A[k], a1 = this.A[k + 1], As = Math.min(a0, a1), sg = As / Math.max(a0, a1);
        // coneK (2T chamber staircase, TWO-STROKE-DESIGN §8.3): distributed diffuser loss K = coneK·(1 − sg)² on every
        // step, contraction 0.1·coneK·(1 − sg); without it the Borda–Carnot rule (skipped for sg > 0.9)
        if (ck < 0 && sg > 0.9) continue;
        if (ck === 0) continue;
        const Ke = ck >= 0 ? ck * (1 - sg) * (1 - sg) : (1 - sg) * (1 - sg), Kc = ck >= 0 ? 0.1 * ck * (1 - sg) : 0.5 * (1 - sg);
        this.jAs[k] = As;
        if (a0 < a1) { this.jKf[k] = Ke; this.jKb[k] = Kc; } else { this.jKf[k] = Kc; this.jKb[k] = Ke; }
      }
      this.muffler0[b] = B.muffler0 || n;
      s += n;
    }
    this.nS = s;
    // outlets: end correction folded into the last segment of the outlet branch (as Chain)
    for (let o = 0; o < this.nO; o++) {
      const b = this.oBr[o], last = this.b1[b] - 1;
      const aOut = (outs[o].d || this.d[last]) / 2;
      this.outR[o] = aOut; this.outA[o] = Math.PI * aOut * aOut; this.oSrc[o] = outs[o].src | 0;
      this.L[last] += 0.6133 * aOut;
      this.rG[o] = 0.99; this.rLp[o] = 0; this.Qout[o] = 0; this.Qprev[o] = 0; this.uOut[o] = 0; this.qEnd[o] = 0; this.Qm[o] = 0; this.rad[o] = 0;
    }
    this.endA = 1 - Math.exp(-MC_TAU * 3 / fs);
    for (let b = 0; b < this.nB; b++) { let t = 0; for (let k = this.b0[b]; k < this.b1[b]; k++) t += this.L[k]; this.bLen[b] = t; }
    // nodes: flattened end lists
    let e = 0;
    for (let n = 0; n < this.nN; n++) {
      const nd = nodes[n];
      this.nType[n] = nd.type === 'volume' ? GN_VOL : GN_KL;
      this.nV[n] = nd.V || 1e-3; this.nRz[n] = nd.rz || 0;
      // per-branch Borda–Carnot-type loss coefficients on the branch's dynamic head (EST, MULTI-CYLINDER-DESIGN §5.2):
      // merge: upstream branch converging Kc, dividing back-flow into it Kd; downstream branch: back-flow Kc, normal 0.
      // volume (box): any flow INTO the box is a sudden expansion (Kin ≈ 1), out of it a contraction (Kout ≈ 0.5).
      this.nKc[n] = nd.Kc != null ? nd.Kc : 0.35; this.nKd[n] = nd.Kd != null ? nd.Kd : 1.0;
      this.nKi[n] = nd.Kin != null ? nd.Kin : 1.0; this.nKo[n] = nd.Kout != null ? nd.Kout : 0.5;
      this.nOff[n] = e;
      for (let b = 0; b < this.nB; b++) {
        if (this.bEN[b] === n) { this.eBr[e] = b; this.eEnd[e] = 1; this.eQ[e] = 0; e++; }
        if (this.bSN[b] === n) { this.eBr[e] = b; this.eEnd[e] = 0; this.eQ[e] = 0; e++; }
        if (e > MC_MAXE - 2) throw new Error('network: too many node ends');
      }
    }
    this.nOff[this.nN] = e; this.nE = e;
    for (let q = 0; q < e; q++) { const b = this.eBr[q]; this.eSeg[q] = this.eEnd[q] ? this.b1[b] - 1 : this.b0[b]; }
    for (let k = 0; k < this.nS; k++) this.iA[k] = 1 / this.A[k];
    for (let b = 0; b < this.nB; b++) {
      if (this.bSN[b] < 0 && this.bSP[b] < 0) throw new Error(`network: branch ${b} start unattached`);
      if (this.bEN[b] < 0 && this.bEO[b] < 0) throw new Error(`network: branch ${b} end unattached`);
    }
    for (let q = 0; q < this.nP; q++) this.portTransmission[q] = this.lg[this.b0[this.pBr[q]]];
    // topological order for the mean-flow temperature (balance branches are not edges)
    {
      const done = new Uint8Array(this.nB), nodeReady = (n) => { for (let b = 0; b < this.nB; b++) if (this.bEN[b] === n && !this.bBal[b] && !done[b]) return false; return true; };
      let k = 0, guard = 0;
      while (k < this.nB && guard++ < 64) {
        for (let b = 0; b < this.nB; b++) {
          if (done[b]) continue;
          if (this.bSP[b] >= 0 || (this.bSN[b] >= 0 && nodeReady(this.bSN[b]))) { done[b] = 1; this.order[k++] = b; }
        }
      }
      for (let b = 0; b < this.nB; b++) if (!done[b]) this.order[k++] = b; // cycles: append (temperature then uses the last value)
    }
    // line storage (converted single-path configs keep 1024-sample lines: identical arithmetic to model.js Chain)
    let need = 0;
    for (let k = 0; k < this.nS; k++) {
      let cap = MC_CAP;
      if (!spec.converted) { const nmax = Math.ceil(this.L[k] * fs / 330 * 2.6) + 8; cap = 32; while (cap < nmax && cap < MC_CAP) cap *= 2; }
      this.lOff[k] = need; this.lCap[k] = cap; this.lMask[k] = cap - 1; need += cap;
    }
    need = Math.max(need, MC_CAP);
    if (this.lf.length < need) { this.lf = new Float64Array(need); this.lb = new Float64Array(need); } else { this.lf.fill(0); this.lb.fill(0); }
    this.lineLen = need;
    // routes for the visualisation: from port r (r = 0, 1, 2) to the first outlet downstream (first non-balance branch at each node)
    this.nPts = nPts; this.nR = 0; this.rtSegs = [];
    const routeFor = (p) => {
      const list = []; let b = this.pBr[p], guard = 0;
      while (b >= 0 && guard++ < 16) {
        list.push(b);
        if (this.bEO[b] >= 0) break;
        const n = this.bEN[b]; let nb = -1;
        for (let q = 0; q < this.nB; q++) if (this.bSN[q] === n && !this.bBal[q]) { nb = q; break; }
        b = nb;
      }
      return list;
    };
    const routePorts = spec.routes || (() => {
      // default: port of cylinder 0, then the first port of another cylinder (or cylinder 0's second port)
      const r = [0]; for (let p = 1; p < this.nP && r.length < 2; p++) if (this.pCyl[p] !== this.pCyl[0]) r.push(p);
      if (r.length < 2 && this.nP > 1) r.push(1);
      return r;
    })();
    for (const p of routePorts) {
      if (p >= this.nP || this.nR >= MC_MAXR) continue;
      const r = this.nR++, bl = routeFor(p), segIdx = [], segs = [];
      let x = 0;
      for (const b of bl) for (let k = this.b0[b]; k < this.b1[b]; k++) { segIdx.push(k); segs.push({ x0: x, L: this.L[k], d: this.d[k], role: (br[b].segs[k - this.b0[b]] || {}).role || '' }); x += this.L[k]; }
      this.rtLen[r] = x; this.rtSegs.push(segs);
      for (let q = 0; q < nPts; q++) {
        const xq = (q + 0.5) / nPts * x;
        let i = 0; while (i < segs.length - 1 && segs[i].x0 + segs[i].L < xq) i++;
        this.rtSeg[r][q] = segIdx[i]; this.rtU[r][q] = mcClamp((xq - segs[i].x0) / segs[i].L, 0, 1); this.rtX[r][q] = xq;
      }
    }
    for (let b = 0; b < this.nB; b++) { this.bTin[b] = hot ? 650 : 305; this.bMd[b] = 0; }
    this.ready = true;
    return this;
  }

  /** mean-flow gas temperatures (control rate): port branches from their cylinder's port T, merges mass-flow-weighted */
  temps(cT, cMd) {
    if (!this.hotNet) return;
    for (let q = 0; q < this.nB; q++) {
      const b = this.order[q];
      // (mean port flow is clamped at 0: after a stop the mean can turn slightly negative, and a signed weight
      //  made the mixed temperature st/sw blow up → c = √(γRT) NaN)
      if (this.bSP[b] >= 0) { const p = this.bSP[b], cy = this.pCyl[p], md = cMd[cy]; this.bTin[b] = cT[cy]; this.bMd[b] = (md > 0 ? md : 0) * this.pShare[p]; }
      else {
        const n = this.bSN[b];
        let sw = 0, st = 0, cnt = 0, sa = 0;
        for (let e = this.nOff[n]; e < this.nOff[n + 1]; e++) {
          if (!this.eEnd[e]) continue;
          const u = this.eBr[e]; if (this.bBal[u]) continue;
          sw += this.bMd[u]; st += this.bMd[u] * this.bTend[u]; sa += this.bTend[u]; cnt++;
        }
        this.bTin[b] = mcClamp(sw > 1e-9 ? st / sw : cnt ? sa / cnt : this.bTin[b], MC_TAMB, 2500);
        this.bMd[b] = this.bBal[b] ? 0 : sw / Math.max(1, this.nOutN[n]);
      }
      this.bTend[b] = MC_TAMB + (this.bTin[b] - MC_TAMB) * Math.exp(-this.bLen[b] / this.tDec);
    }
  }

  /** per-segment gas → c, ρ, Z, delay (control rate). Same formulas as Chain.updateGas. */
  updateGas(snap, rebase = false) {
    // At a gas update the travelling pressures are unchanged, but their volume
    // velocity is now (inc − refl)·Ynew. Express the previous outlet sample in
    // that same basis before taking dQ/dt. Otherwise a step in the slow mixture
    // estimate is radiated as a single sample. Keep the actual flow and the
    // nonlinear termination state untouched.
    if (rebase) for (let o = 0; o < this.nO; o++) this.Qprev[o] *= this.Z[this.b1[this.oBr[o]] - 1];
    const fs = this.fs, hot = this.hotNet;
    for (let i = 0; i < this.nS; i++) {
      let T;
      if (hot) { const xm = this.xl[i] + 0.5 * this.L[i]; T = MC_TAMB + (this.bTin[this.sBr[i]] - MC_TAMB) * Math.exp(-xm / this.tDec); } else T = 300;
      this.T[i] = T; this.sRT[i] = Math.sqrt(MC_RG * T);
      const g = hot ? 1.34 : 1.40;
      const c = Math.sqrt(g * MC_RG * T), rho = MC_PATM / (MC_RG * T);
      this.c[i] = c; this.rho[i] = rho; this.Z[i] = rho * c / this.A[i]; this.Y[i] = 1 / this.Z[i];
      // (capped below the segment's line length: a reading past the line is undefined → NaN; never reached by sane gas)
      const Nt = mcClamp(this.L[i] * fs / c, 1.0, this.lCap[i] - 4);
      if (snap) this.N[i] = Nt; else this.N[i] += mcClamp(Nt - this.N[i], -0.02, 0.02);
      this.nlK[i] = 0.5 * (g + 1) / (g * MC_PATM);
      if (snap) { this.nfE[i] = this.N[i]; this.nbE[i] = this.N[i]; this.nlF[i] = 0; this.nlB[i] = 0; }
    }
    // mean-flow contraction T_i/T_port (Chain: T_i/T_0 of its own path): a port branch is referred to its own first
    // segment, every other branch to the first segment of port 0's branch
    const T0 = this.nP > 0 && this.pBr[0] >= 0 ? this.T[this.b0[this.pBr[0]]] : this.T[0];
    this.Tref = T0;
    for (let i = 0; i < this.nS; i++) { const b = this.sBr[i], Tr = this.bSP[b] >= 0 ? this.T[this.b0[b]] : T0; this.sT[i] = mcClamp(this.T[i] / Tr, 0.2, 1); }
    for (let o = 0; o < this.nO; o++) {
      const last = this.b1[this.oBr[o]] - 1, cl = this.c[last];
      if (rebase) this.Qprev[o] *= this.Y[last];
      const fR = 1.2 * cl / (MC_TAU * this.outR[o]) / 1.7;
      this.rA[o] = 1 - Math.exp(-MC_TAU * Math.min(fR, fs * 0.45) / fs);
    }
    for (let j = 0; j < this.nS; j++) {
      const t = this.jt[j];
      if (t === GJ_ORI) this.js[j] = this.rho[j + 1] * this.jm[j] / Math.max(1e-6, this.jK[j]) * fs;
      else if (t === GJ_CAT) { const Tm = 0.5 * (this.T[j] + this.T[j + 1]); this.jG[j] = 1.8e-5 * Math.pow(Tm / 293, 0.7) * this.jK[j]; this.js[j] = this.rho[j + 1] * this.jm[j] * fs; }
    }
  }

  clear() {
    for (let q = 0; q < this.nP; q++) this.lg[this.b0[this.pBr[q]]] = this.portTransmission[q];
    this.lf.fill(0, 0, this.lineLen); this.lb.fill(0, 0, this.lineLen);
    for (let i = 0; i < this.nS; i++) { this.lpF[i] = 0; this.lpB[i] = 0; this.dcF[i] = 0; this.dcB[i] = 0; this.jq[i] = 0; this.nfE[i] = this.N[i]; this.nbE[i] = this.N[i]; this.nlF[i] = 0; this.nlB[i] = 0; }
    for (let o = 0; o < this.nO; o++) { this.rLp[o] = 0; this.Qout[o] = 0; this.Qprev[o] = 0; this.rad[o] = 0; this.qEnd[o] = 0; this.Qm[o] = 0; this.uOut[o] = 0; }
    for (let n = 0; n < this.nN; n++) this.pC[n] = 0;
    for (let e = 0; e < this.nE; e++) this.eQ[e] = 0;
    for (let b = 0; b < this.nB; b++) { this.fin0[b] = 0; this.bEnd[b] = 0; this.popQ[b] = 0; }
  }

  /** arriving waves after the loss filters → fo[] (segment ends) and bo[] (segment starts); Chain.read for all segments */
  read() {
    const w = this.w, lf = this.lf, lb = this.lb, nS = this.nS;
    const Na = this.N, la = this.la, lk = this.lk, lg = this.lg, lpF = this.lpF, lpB = this.lpB, dcF = this.dcF, dcB = this.dcB, fo = this.fo, bo = this.bo, ad = this.dcA;
    const lOff = this.lOff, lMask = this.lMask, lCap = this.lCap;
    if (this.nl === 0) {
      // linear propagation (default): the hot loop with every array in a local
      for (let i = 0; i < nS; i++) {
        const off = lOff[i], cap = lCap[i];
        let p = (w & lMask[i]) - Na[i]; if (p < 0) p += cap;
        const i0 = p | 0, fr = p - i0, i1 = i0 + 1 === cap ? 0 : i0 + 1;
        const xf = lf[off + i0] + (lf[off + i1] - lf[off + i0]) * fr, xb = lb[off + i0] + (lb[off + i1] - lb[off + i0]) * fr;
        const a = la[i], k = lk[i], g = lg[i];
        const pF = lpF[i] + a * (xf - lpF[i]), pB = lpB[i] + a * (xb - lpB[i]);
        lpF[i] = pF; lpB[i] = pB;
        const dF = dcF[i] + ad * (xf - dcF[i]), dB = dcB[i] + ad * (xb - dcB[i]);
        dcF[i] = dF; dcB[i] = dB;
        const yf = (1 - k) * xf + k * pF, yb = (1 - k) * xb + k * pB;
        fo[i] = dF + g * (yf - dF);
        bo[i] = dB + g * (yb - dB);
      }
      return;
    }
    for (let i = 0; i < nS; i++) {
      const off = lOff[i], cap = lCap[i], wl = w & lMask[i];
      let xf, xb;
      if (this.nl > 0) {
        // finite-amplitude read (Chain.read): read speed ≤ 2 samples per sample; an advance of more than one sample returns
        // the box mean of the swept path (lineBoxMean, artifact-fixes A2: a point read dropped the overtaken samples)
        const kq = this.nlK[i] * this.nl, N0 = this.N[i], nfP = this.nfE[i], nbP = this.nbE[i];
        let nf = N0 / (1 + kq * this.nlF[i]), nb = N0 / (1 + kq * this.nlB[i]);
        if (nf > nfP + 0.95) nf = nfP + 0.95; else if (nf < nfP - 1) nf = nfP - 1;
        if (nb > nbP + 0.95) nb = nbP + 0.95; else if (nb < nbP - 1) nb = nbP - 1;
        nf = mcClamp(nf, 1, cap - 4); nb = mcClamp(nb, 1, cap - 4);
        this.nfE[i] = nf; this.nbE[i] = nb;
        let pf = wl - nf; if (pf < 0) pf += cap; let pb = wl - nb; if (pb < 0) pb += cap;
        const f0 = pf | 0, ff = pf - f0, f1 = f0 + 1 === cap ? 0 : f0 + 1, b0 = pb | 0, bfr = pb - b0, b1 = b0 + 1 === cap ? 0 : b0 + 1;
        const aF = 1 + nfP - nf, aB = 1 + nbP - nb;
        xf = aF > 1.1 ? lineBoxMean(lf, off, cap, pf, aF - 1) : lf[off + f0] + (lf[off + f1] - lf[off + f0]) * ff;
        xb = aB > 1.1 ? lineBoxMean(lb, off, cap, pb, aB - 1) : lb[off + b0] + (lb[off + b1] - lb[off + b0]) * bfr;
        this.nlF[i] = mcClamp(xf - this.dcF[i], -0.6 / kq, 4 / kq); this.nlB[i] = mcClamp(xb - this.dcB[i], -0.6 / kq, 4 / kq);
      } else {
        let p = wl - this.N[i]; if (p < 0) p += cap;
        const i0 = p | 0, fr = p - i0, i1 = i0 + 1 === cap ? 0 : i0 + 1;
        xf = lf[off + i0] + (lf[off + i1] - lf[off + i0]) * fr; xb = lb[off + i0] + (lb[off + i1] - lb[off + i0]) * fr;
      }
      const a = this.la[i], k = this.lk[i], g = this.lg[i], ad = this.dcA;
      this.lpF[i] += a * (xf - this.lpF[i]); this.lpB[i] += a * (xb - this.lpB[i]);
      this.dcF[i] += ad * (xf - this.dcF[i]); this.dcB[i] += ad * (xb - this.dcB[i]);
      const yf = (1 - k) * xf + k * this.lpF[i], yb = (1 - k) * xb + k * this.lpB[i];
      this.fo[i] = this.dcF[i] + g * (yf - this.dcF[i]);
      this.bo[i] = this.dcB[i] + g * (yb - this.dcB[i]);
    }
  }

  /** n-port nodes: KL scattering with per-branch secant losses (+ lumped compliance for volume nodes). Writes the
   *  outgoing waves into fin0[] (branches starting at the node) and bEnd[] (branches ending there). */
  nodes(fs) {
    const eSeg = this.eSeg, eEnd = this.eEnd, eBr = this.eBr, eQ = this.eQ, eG = this.eGt, fo = this.fo, bo = this.bo;
    const Z = this.Z, rho = this.rho, sT = this.sT, iA = this.iA, cc = this.c, bEnd = this.bEnd, fin0 = this.fin0;
    for (let n = 0; n < this.nN; n++) {
      const e0 = this.nOff[n], e1 = this.nOff[n + 1];
      const vol = this.nType[n] === GN_VOL;
      const Kc = this.nKc[n], Kd = this.nKd[n], Ki = this.nKi[n], Ko = this.nKo[n];
      let sG = 0, sGa = 0, rhoN = 0, cN = 0;
      for (let e = e0; e < e1; e++) {
        const s = eSeg[e], up = eEnd[e] === 1;
        const a = up ? fo[s] : bo[s];
        const Qp = eQ[e];
        // secant series resistance R = ½ρ(s|Q|/A + u0)K/A ≥ 0 (previous-sample flow): passive, as model.js J_KL
        const K = vol ? (Qp >= 0 ? Ki : Ko) : up ? (Qp >= 0 ? Kc : Kd) : (Qp >= 0 ? Kc : 0);
        const ia = iA[s], sj = sT[s];
        const R = K > 0 ? 0.5 * rho[s] * (sj * sj * (Qp < 0 ? -Qp : Qp) * ia + 0.3) * K * ia : 0;
        const G = 1 / (Z[s] + R);
        sG += G; sGa += 2 * a * G;
        if (vol) { rhoN += rho[s]; cN += cc[s]; }
        eG[e] = G;
      }
      let pJ;
      if (vol) {
        const m = e1 - e0, rh = rhoN / m, c = cN / m;
        const C = this.nV[n] / (rh * c * c), Cd = C * fs, pCv = this.pC[n];
        const Rv = this.nRz[n] * rh * c * iA[eSeg[e0]];
        const Gv = 1 / (Rv + 1 / Cd);
        pJ = (pCv * Gv + sGa) / (Gv + sG);
        this.pC[n] = pCv + (pJ - pCv) * Gv / Cd;
      } else pJ = sGa / sG;
      for (let e = e0; e < e1; e++) {
        const s = eSeg[e], up = eEnd[e] === 1;
        const a = up ? fo[s] : bo[s];
        const Q = (2 * a - pJ) * eG[e];
        eQ[e] = Q;
        const out = a - Z[s] * Q;
        if (up) bEnd[eBr[e]] = out; else fin0[eBr[e]] = out;
      }
    }
  }

  /** scatter all branch-internal junctions, the boundaries (fin0 / bEnd / radiating outlets) and write the lines */
  scatter(fs) {
    const fo = this.fo, bo = this.bo, fi = this.fi, bi = this.bi, Z = this.Z, Y = this.Y;
    const g_jt = this.jt, g_jKf = this.jKf, g_jKb = this.jKb, g_jq = this.jq, g_jAs = this.jAs, g_rho = this.rho, g_sT = this.sT, g_jK = this.jK, g_js = this.js, g_A = this.A, g_jR = this.jR, g_c = this.c, g_jp = this.jp, g_jG = this.jG, g_popJ = this.popJ, g_popQ = this.popQ, g_b0 = this.b0, g_b1 = this.b1, g_bEO = this.bEO, g_fin0 = this.fin0, g_bEnd = this.bEnd, g_rLp = this.rLp, g_rA = this.rA, g_rG = this.rG, g_qEnd = this.qEnd, g_Qm = this.Qm, g_Qout = this.Qout, g_uOut = this.uOut, g_outA = this.outA, g_rad = this.rad, g_Qprev = this.Qprev;
    for (let br = 0; br < this.nB; br++) {
      const s0 = g_b0[br], s1 = g_b1[br];
      fi[s0] = g_fin0[br];
      for (let j = s0; j < s1 - 1; j++) {
        const a = fo[j], b = bo[j + 1], t = g_jt[j];
        if (t === GJ_KL) {
          const Kf = g_jKf[j], Kb = g_jKb[j];
          if (Kf === 0 && Kb === 0) {
            const pJ = 2 * (Y[j] * a + Y[j + 1] * b) / (Y[j] + Y[j + 1]);
            bi[j] = pJ - a; fi[j + 1] = pJ - b;
          } else {
            const Qp = g_jq[j], As = g_jAs[j], rho = Qp >= 0 ? g_rho[j] : g_rho[j + 1];
            const sj = 0.5 * (g_sT[j] + g_sT[j + 1]);
            const Rk = 0.5 * rho * (sj * sj * Math.abs(Qp) / As + 0.3) * (Qp >= 0 ? Kf : Kb) / As;
            const Q = 2 * (a - b) / (Z[j] + Z[j + 1] + Rk);
            g_jq[j] = Q;
            bi[j] = a - Z[j] * Q; fi[j + 1] = b + Z[j + 1] * Q;
          }
        } else if (t === GJ_ORI) {
          const K = g_jK[j], rho = g_rho[j + 1], Ms = g_js[j], Qp = g_jq[j];
          const D = 2 * (a - b) + Ms * Qp, Zs = Z[j] + Z[j + 1] + Ms;
          const sj = g_sT[j + 1], k2 = K * K / (sj * sj), ad = D < 0 ? -D : D;
          let Q = (-Zs + Math.sqrt(Zs * Zs + 2 * rho * ad / k2)) * k2 / rho;
          if (D < 0) Q = -Q;
          g_jq[j] = Q;
          bi[j] = a - Z[j] * Q; fi[j + 1] = b + Z[j + 1] * Q;
        } else if (t === GJ_SCR) {
          const A = g_A[j + 1], rho = g_rho[j + 1];
          const sj = g_sT[j + 1], u = sj * Math.abs(g_jq[j]) / A;
          const Rs = rho * (u + 2) * g_jK[j] * sj / A;
          const Q = 2 * (a - b) / (Z[j] + Z[j + 1] + Rs);
          g_jq[j] = Q;
          bi[j] = a - Z[j] * Q; fi[j + 1] = b + Z[j + 1] * Q;
        } else if (t === GJ_VOL) {
          const C = g_jp[j] / (g_rho[j + 1] * g_c[j + 1] * g_c[j + 1]);
          const Cd = C * fs, pC = g_jq[j], R = g_jR[j] * Z[j + 1];
          const G = 1 / (R + 1 / Cd);
          const pJ = (pC * G + 2 * (Y[j] * a + Y[j + 1] * b)) / (G + Y[j] + Y[j + 1]);
          g_jq[j] = pC + (pJ - pC) * G / Cd;
          bi[j] = pJ - a; fi[j + 1] = pJ - b;
        } else if (t === GJ_CAT) {
          // Δp = R·Q + M·dQ/dt (linear capillary resistance + channel-gas inertance), implicit in Q: passive
          const Ms = g_js[j], Qp = g_jq[j];
          const Q = (2 * (a - b) + Ms * Qp) / (Z[j] + Z[j + 1] + g_jG[j] + Ms);
          g_jq[j] = Q;
          bi[j] = a - Z[j] * Q; fi[j + 1] = b + Z[j + 1] * Q;
        }
      }
      const pj = g_popJ[br], srcQ = g_popQ[br];
      if (srcQ !== 0 && pj >= 0) { const dp = srcQ / (Y[pj] + Y[pj + 1]); bi[pj] += dp; fi[pj + 1] += dp; }
      const last = s1 - 1, o = g_bEO[br];
      if (o >= 0) {
        // radiating open end (Chain): one-pole |R|, quasi-steady inflow non-linearity
        const inc = fo[last];
        g_rLp[o] += g_rA[o] * (inc - g_rLp[o]);
        let refl = -g_rG[o] * g_rLp[o];
        const sl = g_sT[last];
        let Q = (inc - refl) * Y[last];
        const uIn = g_qEnd[o] + (sl - 1) * g_Qm[o];
        if (uIn < 0) {
          const Rn = 0.5 * g_rho[last] * (-uIn) / (g_outA[o] * g_outA[o]);
          Q = (inc - refl) / (Z[last] + Rn);
          refl = inc - Z[last] * Q;
        }
        bi[last] = refl;
        g_qEnd[o] = Q; g_Qm[o] += this.endA * (Q - g_Qm[o]);
        g_Qout[o] = Q;
        g_uOut[o] = (Q + (sl - 1) * g_Qm[o]) / g_outA[o];
        g_rad[o] = MC_RHOAIR / (4 * Math.PI) * (Q - g_Qprev[o]) * fs;
        g_Qprev[o] = Q;
      } else bi[last] = g_bEnd[br];
    }
    const w = this.w, lf = this.lf, lb = this.lb;
    const lOff = this.lOff, lMask = this.lMask;
    for (let i = 0; i < this.nS; i++) { const k = lOff[i] + (w & lMask[i]); lf[k] = fi[i]; lb[k] = bi[i]; }
    this.w = w + 1 === MC_CAP ? 0 : w + 1;
  }

  /** total pressure (Pa gauge) at route r point k */
  pAt(r, k) {
    const i = this.rtSeg[r][k], u = this.rtU[r][k], N = this.N[i], cap = this.lCap[i], wl = this.w & this.lMask[i];
    let p1 = wl - Math.max(1, u * N), p2 = wl - Math.max(1, (1 - u) * N);
    if (p1 < 0) p1 += cap; if (p2 < 0) p2 += cap;
    return this.lf[this.lOff[i] + (p1 | 0)] + this.lb[this.lOff[i] + (p2 | 0)];
  }
  flush() {
    for (let i = 0; i < this.nS; i++) { if (Math.abs(this.lpF[i]) < 1e-25) this.lpF[i] = 0; if (Math.abs(this.lpB[i]) < 1e-25) this.lpB[i] = 0; }
    for (let o = 0; o < this.nO; o++) if (Math.abs(this.rLp[o]) < 1e-25) this.rLp[o] = 0;
  }
  /** describe a route for the visualisers (same shape as PhysicalEngine.describe().exhaust[i]) */
  routeInfo(r) {
    if (r >= this.nR) return null;
    return { segs: this.rtSegs[r], length: this.rtLen[r], ptX: Array.from(this.rtX[r].subarray(0, this.nPts)), muffler0: 0 };
  }
}

/** Old single-path exhaust config ({paths}) → one-branch-per-path graph (port of cylinder 0 → outlet). */
export function pathsToNet(exCfg) {
  if (exCfg.graph) return exCfg;
  const paths = exCfg.paths.slice(0, 2);
  return {
    graph: 1, converted: true,
    branches: paths.map((p, i) => ({ segs: p.segs, junc: p.junc, start: { port: i }, end: { outlet: i }, popJ: i === 0 ? p.popJ || 0 : null, muffler0: p.muffler0 })),
    nodes: [], ports: paths.map((p) => ({ cyl: 0, share: p.share || 1 })),
    outlets: paths.map((p, i) => ({ d: p.outletD, src: i })),
    slot: paths[0].slot || 0, meta: exCfg.meta,
  };
}
/** Old single intake config ({segs, junc, throttleJ}) → graph */
export function intakeToNet(inCfg) {
  if (inCfg.graph) return inCfg;
  const junc = (inCfg.junc || []).map((j, k) => (k === (inCfg.throttleJ || 0) ? Object.assign({}, j, { throttle: true }) : j));
  return {
    graph: 1, converted: true,
    branches: [{ segs: inCfg.segs, junc, start: { port: 0 }, end: { outlet: 0 } }],
    nodes: [], ports: [{ cyl: 0, share: 1 }], outlets: [{ d: inCfg.outletD, src: 2 }],
    mouthGain: inCfg.mouthGain, hissGain: inCfg.hissGain, meta: inCfg.meta,
  };
}

// deterministic per-cylinder trims (seeded by the bike id) — the same bike always sounds the same
function mcHash(str, k) { let h = 2166136261 ^ k; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return ((h >>> 0) / 4294967296) * 2 - 1; }

export const QUALITY = ['high', 'low', 'verylow'];

// ── the engine ────────────────────────────────────────────────────────────────
export class MultiEngine extends PhysicalEngine {
  constructor(fs = 48000, seed = 0xC0FFEE) {
    super(fs, seed);
    this.seed = seed >>> 0;
    this.isMulti = true;
    this.exG = new Net(); this.exGOld = new Net(); this.exGNext = new Net(); this.inG = new Net();
    this.nExOldG = 0; this.nExNextG = 0;
    this.quality = 'high'; this.mechK = 1;
    this.phys.trimScale = 1; // engine health: scales the static per-cylinder trims (0 = perfectly matched cylinders)
  }

  // per-cylinder state (struct of arrays); allocated lazily because PhysicalEngine's constructor calls _resetState()
  _allocCyl() {
    const F = () => new Float64Array(MC_MAXCYL);
    this.cp = F(); this.cT = F(); this.cm = F(); this.cmb = F(); this.cV = F(); this.cxb = F(); this.cxbPrev = F();
    this.cQcyc = F(); this.cthB0 = F(); this.cdthB = F(); this.ccomplete = F(); this.cmu0 = F(); this.cburn = new Uint8Array(MC_MAXCYL);
    this.cmFuelUnb = F(); this.cmAirEx = F(); this.cmdIn = F(); this.cmbRunner = F(); this.cwork = F(); this.cpmaxC = F(); this.cthpC = F();
    this.ctrapAir = F(); this.cxrC = F(); this.cegtNum = F(); this.cegtDen = F(); this.cegtLast = F(); this.cPortLoss = F(); this.cTp = F(); this.cmdExMean = F();
    this.chW = F(); this.cTivc = F(); this.cpivc = F(); this.cVivc = F(); this.cslapSg = F(); this.cslapArm = F(); this.cpPrev = F(); this.cdpPrev = F();
    this.cspark = F(); this.cLin = F(); this.cLex = F(); this.cImep = F(); this.cVe = F(); this.cmdExTot = F(); this.cmdExTotPrev = F();
    this.cFpipe = F(); this.cOpipe = F(); this.cpopE = F(); this.cpopRate = F(); this.cmHdr = F(); this.cFuelCut = new Uint8Array(MC_MAXCYL);
    this.cphi = F(); this.tVE = F(); this.tAFR = F(); this.tIgn = F(); this.tBurn = F(); this.cGain = F(); this.cMaster = new Int8Array(MC_MAXCYL);
    this.cBin = new Int16Array(MC_MAXCYL); this.cSig = F();
    // realism-core-4t: per-cylinder afterfire burn profile, per-port density correction + valve-jet bands, kernel σ
    this.cpopE0 = F(); this.cpopT = F(); this.cpopDur = F(); this.cpopXb = F(); this.cSigK = F();
    this.mPP = new Float64Array(MC_MAXP); this.mdGh = new Float64Array(MC_MAXP); this.gAEx = new Float64Array(8); this.gP = new Float64Array(8); this.gST = new Float64Array(8); this.gGw = new Float64Array(8); this.gKr = new Float64Array(8); this.mVjF = []; for (let q = 0; q < MC_MAXP; q++) this.mVjF.push(new MCI.Svf());
    this.pmd = new Float64Array(MC_MAXP); this.pIn = new Float64Array(MC_MAXP);
    this.exPorts = new Int16Array(MC_MAXP); this.exPortOff = new Int16Array(MC_MAXCYL + 1); this.inPort = new Int16Array(MC_MAXCYL).fill(-1); this.cAcc = F();
    // phase-cloned tier: one cycle of each physical cylinder's port flows, p and T in 0.5° bins (by its own crank angle)
    this.tabMdEx = []; this.tabMdIn = []; this.tabP = []; this.tabT = [];
    for (let i = 0; i < MC_MAXCYL; i++) { this.tabMdEx.push(new Float64Array(1441)); this.tabMdIn.push(new Float64Array(1441)); this.tabP.push(new Float64Array(1441).fill(MC_PATM)); this.tabT.push(new Float64Array(1441).fill(700)); }
    this.rngs = []; this.cpOld = F(); this.hdrMass = new Float64Array(MC_MAXP); this.popBr = new Int16Array(MC_MAXCYL).fill(-1);
    this._resetCyl();
  }

  configure(cfg) {
    this.cutRemainder = 0;
    const e = cfg.engine;
    this.nCyl = Math.max(1, Math.min(MC_MAXCYL, e.cylinders | 0 || 1));
    if (!this.cp) this._allocCyl();
    // PhysicalEngine.configure builds kinematics, lift tables, mechanical banks and listener sources; its exhaust/intake
    // setup works on its own (unused) Chains, so give it harmless single-path stand-ins
    const stub = { paths: [{ segs: [{ L: 0.5, d: 0.04 }, { L: 0.5, d: 0.04 }], junc: [{ type: 'kl' }], outletD: 0.04, share: 1 }], meta: {} };
    const stubIn = { segs: [{ L: 0.2, d: 0.04 }, { L: 0.1, d: 0.05 }], junc: [{ type: 'orifice', d: 30 }], outletD: 0.05, throttleJ: 0 };
    super.configure({ engine: e, exhaust: stub, intake: stubIn, listener: cfg.listener });
    const N = this.nCyl;
    this.wB02 = Math.pow(this.B, -0.2); // Woschni bore term (constant)
    // N ≥ 3 fast path (CPU budget of the inline-4, fz6-fix 2026-12-17): analytic-slope port Newtons with a 1 ppm early
    // exit, Woschni every 8 samples (staggered), table sine in the slap term. Not bit-identical to the exact path, so it
    // is off for the singles / twins (their renders stay byte-identical).
    this.fast = N >= 3; this.wM = this.fast ? 7 : 3;
    if (!this.sinT || this.sinT.length !== this.Vt.length) this.sinT = new Float64Array(this.Vt.length);
    if (!this.slapT || this.slapT.length !== this.Vt.length) this.slapT = new Float64Array(this.Vt.length);
    for (let k = 0; k < this.sinT.length; k++) {
      const sn = Math.sin(k * 0.5 * MC_DEG); this.sinT[k] = sn;
      this.slapT[k] = this.lam * sn / Math.sqrt(1 - this.lam * this.lam * sn * sn);
    }
    this.native = !!(cfg.exhaust && cfg.exhaust.graph && !cfg.exhaust.converted) || N > 1;
    this.efi = !!(e.fuel === 'efi' || (e.throttle && (e.throttle.type === 'butterfly' || e.throttle.type === 'rbw')));
    this.rbw = !!(e.throttle && e.throttle.type === 'rbw');
    this.progressiveGrip = this.rbw && !!e.throttle.progressive;
    const bores = (e.throttle && e.throttle.bores) || [e.carb.boreMm];
    this.nThr = bores.length;
    if (this.efi) this.carbA = Math.PI / 4 * (bores[0] / 1000) ** 2; // per throttle body
    this.fmep0 = (e.cal && e.cal.fmep0) || MCI.FMEP0;
    // per-bike friction speed terms (cal.fmepA/B) and the combustion residual offset (cal.xrOff, see _sparkC) — CAL for the
    // modern EFI 4-valve engines; defaults = model.js constants, so a single-cylinder config stays identical (MC0)
    const ec = e.cal || {};
    this.fmepA = ec.fmepA != null ? ec.fmepA : 0.03; this.fmepB = ec.fmepB != null ? ec.fmepB : 0.0016;
    this.xrOff = ec.xrOff > 0 ? ec.xrOff : 0;
    // structure-borne noise vs bore (cal.noiseBoreRef, opt-in; absent = 1 so MC0 and every old config stay identical):
    // the house mechanical layer (combustion roughness, piston slap, valve seating) is calibrated on 95–100 mm singles.
    // Per cylinder it scales with an Anderton-type engine-noise law, intensity ∝ B^5 (50·log10 B, EST exponent), so a
    // 58–86 mm cylinder excites the block/head banks (B/B_ref)^2.5 as hard in amplitude. Without it a 65.5 mm four at
    // 14,000 rpm had its mechanical layer 35+ dB over the exhaust (friends-sound-review, 2026-12-17).
    this.mechK = ec.noiseBoreRef > 0 ? Math.pow(e.bore / ec.noiseBoreRef, 2.5) : 1;
    // cal.mechGain (opt-in, default 1): per-bike trim of the same per-cylinder excitation, CAL against the idle 0.5–4 kHz
    // tilt of same-layout proxy recordings (MULTI-CYLINDER-DESIGN §7: "CAL against the inline-4 idle tilt")
    if (ec.mechGain > 0) this.mechK *= ec.mechGain;
    // cal.mech (opt-in, FZ6 only; fz6-cruise-tone 2026-12-17): per-source gains and SPEED LAWS of the mechanical layer.
    // The house layer is one excitation scale (mechK) for every source, calibrated on the singles: valve seating ticks ∝ ω
    // per event (intensity ∝ N³), cam-chain noise ∝ min(1.2, N/4000) (flat above 4800), gear whine independent of N. The
    // same-mic R6 ride recording (fs-855305) rises 18–25 dB in 1–8 kHz from the warm idle (1302) to road-load cruise
    // (4471) — ≈ 45 log N, the Anderton/Priede SI-engine law (intensity ∝ N^4…5) — where the model rose 4–6 dB.
    // Fields (all optional; absent = the house behaviour, multiplied by exactly 1):
    //   head / slap / rough / rattle / cam / whine: amplitude gains of the valve-tick, piston-slap, combustion-roughness,
    //     neutral-rattle, cam-chain and gear-whine sources (× mechK for head / slap / rough as before)
    //   headExp / camExp / whineExp: amplitude ∝ (rpm / ref)^exp (control rate); camExp replaces the min(1.2, N/4000) law
    //   ref: reference rpm of the laws (default 4000)
    //   camTeeth / camQ: cam-chain noise band centred on the chain meshing rate (crank sprocket teeth × rpm / 60), Q (1.4)
    //   caseBore (mm): size of the crankcase modal bank (see below)
    const cm = ec.mech || null;
    this.mxOn = !!cm;
    this.mkH = this.mechK; this.mkR = this.mechK; this.mkCam = 1; this.mkWh = 1;
    if (cm) {
      this.mxHead = cm.head != null ? cm.head : 1; this.mxSlap = cm.slap != null ? cm.slap : 1; this.mxRough = cm.rough != null ? cm.rough : 1;
      this.mxRattle = cm.rattle != null ? cm.rattle : 1; this.mxCam = cm.cam != null ? cm.cam : 1; this.mxWhine = cm.whine != null ? cm.whine : 1;
      this.mxHeadE = cm.headExp || 0; this.mxCamE = cm.camExp != null ? cm.camExp : null; this.mxWhE = cm.whineExp || 0; this.mxRef = cm.ref || 4000;
      this.mxCamT = cm.camTeeth || 0; this.mxCamQ = cm.camQ || 1.4;
      this.mkR = this.mechK * this.mxRough;
      // caseBore (mm): the crankcase / barrel modal bank (model.js _configureMech, 430–4900 Hz × 100 / bore) is sized by the
      // bore because a single's case grows with its bore. A transverse inline-4's case spans four cylinders: its panels
      // are no smaller than a 100 mm single's, so its modes are not 1.5 × higher. Re-sizes only the block bank.
      if (cm.caseBore > 0) { const E0 = this.E; this.E = { ...E0, bore: cm.caseBore }; this._configureMech(); this.E = E0; }
      this._mechLaws(e.idle || 1000);
    }
    // EFI idle-speed control (ECU: bypass/ISC air, PI on the filtered crank speed); off unless cal.isc (the singles'
    // slow idle-air trim loop stays as it was)
    // realism-core-4t (6): cal.isc.kignD = spark lead gain (° per (1/s) of relative speed change); default = the old 0.05·kign
    this.isc = !!(this.efi && ec.isc); this.iscKp = (ec.isc && ec.isc.kp) || 2.5; this.iscKi = (ec.isc && ec.isc.ki) || 3; this.iscKd = (ec.isc && ec.isc.kd) || 0.3; this.iscKign = (ec.isc && ec.isc.kign) || 40; this.iscDBand = (ec.isc && ec.isc.dBand) || 0; this.iscKignD = ec.isc && ec.isc.kignD != null ? ec.isc.kignD : 0.05 * this.iscKign; this.iscIgn = 0; this.iscGain = 1; this.iscW = 0; this.iscWp = 0;
    this.mdRef = this.native ? 0.01 * this.Vd / 6.44e-4 : 0.01;
    // firing table: φᵢ = deg of cylinder i's firing TDC in the 720° cycle, normalised so cylinder 0 fires at 0
    const fir = Array.isArray(e.firing) && e.firing.length >= N ? e.firing : Array.from({ length: N }, (_, i) => i * 720 / N);
    for (let i = 0; i < N; i++) { let ph = (fir[i] - fir[0]) % 720; if (ph < 0) ph += 720; this.cphi[i] = ph; }
    // realism-core-4t (4): one cam chain drives every cylinder's cams: its tension follows the summed |cam torque|
    this._chainTable(Array.from(this.cphi.subarray(0, N)));
    // static per-cylinder trims (CAL table; EST magnitudes MULTI-CYLINDER-DESIGN §3.4): explicit arrays or seeded magnitudes
    const tr = e.trims || {}, scale = this.phys.trimScale == null ? 1 : this.phys.trimScale;
    const pick = (key, i, mag) => { const v = tr[key]; if (Array.isArray(v)) return +v[i] || 0; if (typeof v === 'number' && N > 1) return v * mcHash(String(e.id || e.name || ''), i * 7 + mag); return 0; };
    for (let i = 0; i < N; i++) { this.tVE[i] = pick('ve', i, 1) * scale; this.tAFR[i] = pick('afr', i, 2) * scale; this.tIgn[i] = pick('ign', i, 3) * scale; this.tBurn[i] = pick('burn', i, 4) * scale; }
    this.rngs.length = 0; this.rngs.push(this.rng);
    for (let i = 1; i < N; i++) this.rngs.push(new MCI.Rng((this.seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0));
    this.setExhaust(cfg.exhaust, true);
    this.setIntake(cfg.intake);
    this.setQuality(cfg.quality || this.quality);
    this._resetCyl();
    this.ready = true;
  }

  /** 'high' (all cylinders physical) | 'low' (½ physical, partners phase-cloned) | 'verylow' (1 physical + clones) */
  setQuality(q) {
    const N = this.nCyl || 1;
    this.quality = QUALITY.includes(q) ? q : 'high';
    const nPhys = this.quality === 'high' ? N : this.quality === 'low' ? (N <= 2 ? N : Math.ceil(N / 2)) : 1;
    // physical = the first nPhys cylinders in firing order; each clone replays the physical cylinder closest to 360° away
    const ord = Array.from({ length: N }, (_, i) => i).sort((a, b) => this.cphi[a] - this.cphi[b]);
    // N ≥ 3 'verylow': the one physical cylinder is the SECOND in firing order (an inline-4's inner cylinder for both
    // 1-2-4-3 and 1-3-4-2). Cloning an outer cylinder (#1: longest primary, no balance pipe) made the idle k12 / k16
    // 5 dB stronger than 'high' (MC5); the inner one keeps them within 2 dB (fz6-fix 2026-12-17)
    const phys = this.quality === 'verylow' && N >= 3 ? [ord[1]] : ord.slice(0, nPhys);
    for (let i = 0; i < N; i++) {
      if (phys.includes(i)) { this.cMaster[i] = -1; continue; }
      let best = phys[0], bd = 1e9;
      for (const j of phys) { let d = (this.cphi[i] - this.cphi[j]) % 720; if (d < 0) d += 720; const dd = Math.abs(d - 360); if (dd < bd) { bd = dd; best = j; } }
      this.cMaster[i] = best; this.cGain[i] = 1 + this.tVE[i];
    }
  }

  setExhaust(exCfg, instant) {
    const fs = this.fs, net = pathsToNet(exCfg);
    if (!instant && this.ready && this.exG.ready) {
      if (this.nExOldG > 0) { this.nExOldG = 0; this.fadeOld = 0; this.fadeNew = 1; }
      this.exGNext.configure(net, fs, MC_NPTS, true); this.exGNext.nl = this.exG.nl;
      this.exGNext.temps(this.cTp, this.cmdExMean); this.exGNext.updateGas(true);
      this.nExNextG = 1; this.nextNet = net; this.nextMeta = net.meta || exCfg.meta || {}; this.nextSlot = net.slot || 0; this.nextT = 0.2;
      return;
    }
    this.nExOldG = 0; this.fadeOld = 0; this.fadeNew = 1; this.nExNextG = 0;
    this.exG.configure(net, fs, MC_NPTS, true);
    this.exG.temps(this.cTp, this.cmdExMean); this.exG.updateGas(true);
    this.exMeta = net.meta || exCfg.meta || {}; this.slotDiscs = net.slot || 0;
    this.shellCoreK = this.exMeta.core === 'straight-through' ? 0.6 : 1; // per-sample string compare hoisted (exact)
    this.exNet = net;
    this._afterNet();
    for (let p = 0; p < MC_MAXP; p++) this.pmd[p] = 0;
  }
  _afterNet() {
    const X = this.exG;
    // per-cylinder exhaust port lists (the sample loop walks only its own ports)
    { let k = 0; for (let i = 0; i < MC_MAXCYL; i++) { this.exPortOff[i] = k; for (let q = 0; q < X.nP; q++) if (X.pCyl[q] === i) this.exPorts[k++] = q; } this.exPortOff[MC_MAXCYL] = k; }
    let two = false; for (let o = 0; o < X.nO; o++) if (X.oSrc[o] === 1) two = true;
    this.nEx = two ? 2 : 1;
    // the cylinder's first port branch carries its afterfire (pop) source
    this.popBr.fill(-1);
    for (let p = 0; p < X.nP; p++) if (this.popBr[X.pCyl[p]] < 0) this.popBr[X.pCyl[p]] = X.pBr[p];
    // muffler-shell excitation: the branch of outlet 0. When that branch is only a short outlet stub fed by a node (FZ6
    // stock: distributed shell chambers → node → 2 stubs) the shell is the branch ending at that node that carries the
    // 'chamber' segments; without this the stub (< 3 segments) gave no shell radiation at all
    this.shellBr = X.nO > 0 ? X.oBr[0] : 0;
    const spec = this.exNet || null, sb0 = this.shellBr;
    if (spec && spec.branches && X.b1[sb0] - X.b0[sb0] < 3 && X.bSN[sb0] >= 0) {
      for (let b = 0; b < X.nB; b++) if (X.bEN[b] === X.bSN[sb0] && spec.branches[b].segs.some((g) => g.role === 'chamber')) { this.shellBr = b; break; }
    }
  }
  _promoteNext() {
    for (let q = 0; q < this.exG.nP; q++) this.mdGh[q] = this.pmd[q]; // the outgoing network continues with its own port flows
    const t = this.exGOld; this.exGOld = this.exG; this.nExOldG = 1;
    this.exG = this.exGNext; this.exGNext = t; this.nExNextG = 0;
    this.fadeOld = 1; this.fadeNew = 0;
    this.exMeta = this.nextMeta; this.slotDiscs = this.nextSlot; this.exNet = this.nextNet;
    this.shellCoreK = this.exMeta && this.exMeta.core === 'straight-through' ? 0.6 : 1;
    this._afterNet();
    const X = this.exG;
    for (let p = 0; p < X.nP; p++) this.pmd[p] = this.cmdExTot[X.pCyl[p]] * X.pShare[p];
  }

  setIntake(inCfg) {
    const net = intakeToNet(inCfg);
    this.inG.configure(net, this.fs, MC_NIPTS, false);
    this.inG.updateGas(true);
    this.mouthGain = net.mouthGain || 1; this.hissGain = net.hissGain || 1;
    this.inMeta = net.meta || inCfg.meta || {};
    this.inNet = net;
    for (let i = 0; i < MC_MAXCYL; i++) this.cmdIn[i] = 0;
    // throttle junctions (one per throttle body)
    for (let i = 0; i < MC_MAXCYL; i++) { this.inPort[i] = -1; for (let q = 0; q < this.inG.nP; q++) if (this.inG.pCyl[q] === i) { this.inPort[i] = q; break; } }
    const thr = []; for (let s = 0; s < this.inG.nS; s++) if (this.inG.jThr[s]) thr.push(s);
    this.thrJ = Int16Array.from(thr.length ? thr : [0]);
  }

  setPhysics(p) {
    super.setPhysics(p);
    const nl = mcClamp(this.phys.shock, 0, 1);
    if (this.exG) for (const g of [this.exG, this.exGOld, this.exGNext, this.inG]) g.nl = nl;
    if (p && p.trimScale != null && this.E && this.cp) {
      // engine health: rescale the static trims live
      const e = this.E, N = this.nCyl, tr = e.trims || {}, sc = this.phys.trimScale;
      const pick = (key, i, mag) => { const v = tr[key]; if (Array.isArray(v)) return +v[i] || 0; if (typeof v === 'number' && N > 1) return v * mcHash(String(e.id || e.name || ''), i * 7 + mag); return 0; };
      for (let i = 0; i < N; i++) { this.tVE[i] = pick('ve', i, 1) * sc; this.tAFR[i] = pick('afr', i, 2) * sc; this.tIgn[i] = pick('ign', i, 3) * sc; this.tBurn[i] = pick('burn', i, 4) * sc; }
    }
  }

  _resetState() {
    super._resetState();
    if (!this.cp) return; // first call from PhysicalEngine's constructor
    this._resetCyl();
  }
  _resetCyl() {
    for (let i = 0; i < MC_MAXCYL; i++) {
      this.cp[i] = MC_PATM; this.cT[i] = 330; this.cm[i] = 0; this.cmb[i] = 0; this.cV[i] = 0; this.cxb[i] = 0; this.cxbPrev[i] = 0;
      this.cQcyc[i] = 0; this.cthB0[i] = 0; this.cdthB[i] = 1; this.ccomplete[i] = 1; this.cmu0[i] = 0; this.cburn[i] = 0;
      this.cmFuelUnb[i] = 0; this.cmAirEx[i] = 0; this.cmdIn[i] = 0; this.cmbRunner[i] = 0; this.cwork[i] = 0; this.cpmaxC[i] = 0; this.cthpC[i] = 0;
      this.ctrapAir[i] = 0; this.cxrC[i] = 0; this.cegtNum[i] = 0; this.cegtDen[i] = 0; this.cegtLast[i] = 650; this.cPortLoss[i] = 0; this.cTp[i] = 650; this.cmdExMean[i] = 0.005;
      this.chW[i] = 0; this.cTivc[i] = 330; this.cpivc[i] = MC_PATM; this.cVivc[i] = 1e-4; this.cslapSg[i] = 0; this.cslapArm[i] = 0; this.cpPrev[i] = MC_PATM; this.cdpPrev[i] = 0;
      this.cspark[i] = 0; this.cLin[i] = 0; this.cLex[i] = 0; this.cImep[i] = 0; this.cVe[i] = 0; this.cmdExTot[i] = 0;
      this.cFpipe[i] = 0; this.cOpipe[i] = 0; this.cpopE[i] = 0; this.cpopRate[i] = 0; this.cFuelCut[i] = 0; this.cSig[i] = 0.03; this.cpOld[i] = MC_PATM;
      this.cpopE0[i] = 0; this.cpopT[i] = 0; this.cpopDur[i] = 0.002; this.cpopXb[i] = 0; this.cSigK[i] = 0.06;
      if (this.cMaster[i] >= 0) this.cGain[i] = 1 + this.tVE[i];
    }
    for (let p = 0; p < MC_MAXP; p++) { this.pmd[p] = 0; this.pIn[p] = 0; this.mPP[p] = MC_PATM; this.mVjF[p].reset(); }
    this._TportMean = 650;
  }
  // scalar Tport (tools and the 'warm' event set it): mirrors all cylinders
  get Tport() { return this._TportMean == null ? 650 : this._TportMean; }
  set Tport(v) { this._TportMean = v; if (this.cTp) for (let i = 0; i < MC_MAXCYL; i++) this.cTp[i] = v; }

  primeCylinder() {
    const deg0 = this._deg(this.th);
    for (let i = 0; i < this.nCyl; i++) {
      let d = deg0 - this.cphi[i]; if (d < 0) d += 720;
      const V = this._tab(this.Vt, d);
      this.cV[i] = V; this.cp[i] = MC_PATM * 0.9; this.cT[i] = 360; this.cm[i] = this.cp[i] * V / (MC_RG * this.cT[i]); this.cmb[i] = this.cm[i] * 0.1; this.cpOld[i] = this.cp[i];
    }
    this.abyp = this.abyp0;
    this._mirror();
  }
  _mirror() { this.p = this.cp[0]; this.T = this.cT[0]; this.m = this.cm[0]; this.mb = this.cmb[0]; this.V = this.cV[0]; this.xb = this.cxb[0]; this.Lin = this.cLin[0]; this.Lex = this.cLex[0]; }

  event(e) {
    switch (e.type) {
      case 'start': {
        const kind = e.kind === 'kick' || e.kind === 'electric' ? e.kind : this.starterKind, fs = this.fs;
        this.ign = true; this.killed = false; this.startKind = kind; this.stopped = false;
        if (this.cm[0] <= 0) this.primeCylinder();
        if (kind === 'kick') { this.kicks = 0; this._kick(); }
        else { this.starterOn = true; this.starterT = 0; this.excHead += 0.12; this.excLever += 0.1; this.misc.trigger(fs, 0.06, 0.0005, 0.012, 3200, 1.2); }
        break;
      }
      case 'reset': this._resetState(); this.primeCylinder(); this.exG.clear(); this.inG.clear(); break;
      case 'warm': this.Tport = e.value ? 700 : 360; this.exG.temps(this.cTp, this.cmdExMean); this.exG.updateGas(true); break;
      default: super.event(e);
    }
  }
  _sfx(name, s) {
    if (name === 'backfire') { s = mcClamp(+s || 0, 0, 2); this.cFpipe[0] += 4e-6 * s; this.cOpipe[0] += 8e-5 * s; this.cpopRate[0] = 5000; return; }
    super._sfx(name, s);
  }

  // ── per-cylinder cycle events ───────────────────────────────────────────────
  _afrMC(rpm, i) {
    if (!this.efi) return this._afr(rpm) + this.tAFR[i];
    // EFI: closed loop at λ = 1 at idle / part load, power enrichment towards WOT, cranking enrichment
    const t = this.thrEff, ph = this.phys;
    let afr;
    if (rpm < 700) afr = 11.0;
    else afr = 14.6 - 1.6 * mcClamp((t - 0.6) / 0.4, 0, 1);
    return afr * (1 - 0.06 * ph.jetting) + this.tAFR[i];
  }
  _sparkC(i, rpm) {
    const rng = this.rngs[i], ph = this.phys;
    const m = this.cm[i], mb = this.cmb[i], xr = mcClamp(mb / Math.max(m, 1e-9), 0, 1);
    this.cxrC[i] = xr;
    // combustion sees the residual minus a per-bike offset (cal.xrOff, CAL; 0 = model.js behaviour): the 0-D gas exchange
    // over-predicts the idle residual of small, high-CR, long-overlap cylinders (FZ6 0.55 at idle vs ≈ 0.25 typical)
    const xc = xr > this.xrOff ? xr - this.xrOff : 0;
    const afr = this._afrMC(rpm, i);
    const fresh = Math.max(0, m - mb);
    // EFI overrun fuel cut (assumed on all four ECUs, EST): throttle shut well above idle → no fuel at all
    const cut = this.efi && this.thrRaw < 0.02 && rpm > this.idleRpm + 1000;
    this.cFuelCut[i] = cut ? 1 : 0;
    // realism-core-4t (1): per-cylinder per-cycle turbulence / mixture / spark draws (model.js _rcDraw; SYNTH-DESIGN §23.1)
    this._rcDraw(i, xc, mcClamp(fresh / this.mRef, 0, 1), this.efi, rng);
    const D = this.rcOut; this.cSigK[i] = this.rcSk;
    const afrC = afr / D[2]; // this cycle's delivered mixture
    const slf = Math.pow(this._slf(MC_AFRST / afrC) / this._slf(MC_AFRST / afr), -0.7); // mixture → flame speed → burn time
    const mFuel = cut ? 0 : fresh / (afrC + 1), mAir = fresh - mFuel;
    const burnable = Math.min(mFuel, mAir / MC_AFRST);
    const lean = Math.max(0, afrC - 15);
    const sig = (0.03 + 0.6 * Math.max(0, xc - 0.08) + 0.04 * lean) * ph.ccv * this.ccvCal;
    this.cSig[i] = sig;
    const sp = Math.min(rpm, 7000) / 6000;
    const delay = (5 + 6 * sp + 30 * xc) * D[0] * slf + D[3];
    let dur = this.burnRef * (0.62 + 0.38 * sp) * (1 + 1.4 * xc + 0.05 * lean) * D[1] * slf * (1 + this.tBurn[i]);
    dur = mcClamp(dur, 25, 140);
    let complete = mcClamp(1 - 0.03 * sig - 0.8 * Math.max(0, sig - 0.04) * Math.abs(rng.gauss()), 0.3, 1);
    const pMis = mcClamp((xc - 0.40) * 1.5 + lean * 0.06, 0, 0.6) * ph.ccv;
    const fired = this.ign && !this.limitCut && this.w > 15 && burnable > 0;
    if (fired && rng.next() < pMis) { complete = rng.next() < 0.3 ? 0 : 0.15 + 0.4 * rng.next(); this.stats.misfire++; }
    if (!fired) complete = 0;
    this.ccomplete[i] = complete;
    this.cmu0[i] = fresh;
    this.cQcyc[i] = this.eta * burnable * MC_LHV * complete * this.rcHeat;
    // (7) EFI limiter = fuel + spark cut (rc.limCut): the cut cycle pumps out air only
    this.cmFuelUnb[i] = (this.limitCut && this.limFuel ? 0 : mFuel) - burnable * complete;
    this.cmAirEx[i] = mAir - burnable * complete * MC_AFRST;
    this.cthB0[i] = this.th + delay * MC_DEG;
    this.cdthB[i] = dur * MC_DEG;
    this.cburn[i] = complete > 0 ? 1 : 0;
    this.cxbPrev[i] = 0;
    this.cspark[i] = fired ? 1 : 0;
    if (i === 0) { this.sparkFlag = fired ? 1 : 0; this.flags = (fired ? 1 : 0) | (complete < 0.6 && fired ? 2 : 0) | (this.limitCut ? 8 : 0); }
    this.ctrapAir[i] = mAir;
  }
  /** (8) per-cylinder afterfire pocket burn start (model.js _popStart) */
  _popStartC(i, rng) { const sg = this.rc.popSig; this.cpopE0[i] = this.cpopE[i]; this.cpopT[i] = 0; this.cpopXb[i] = 0; this.cpopDur[i] = this.rc.popMs * 1e-3 * Math.exp(sg * rng.gauss() - 0.5 * sg * sg); }
  _cloneSpark(i) {
    // a phase-cloned cylinder: new per-cycle gain = static VE trim × an independent CCV draw (σ of its master)
    const m = this.cMaster[i], g = this.rngs[i].gauss();
    // Zero is a valid draw. Also suppress the previous cycle's scatter as
    // soon as CCV is switched off, even before the next master firing.
    const sig = this.phys.ccv === 0 ? 0 : this.cSigK[m];
    this.cGain[i] = (1 + this.tVE[i]) * (1 + 0.5 * sig * g);
    this.cspark[i] = this.cspark[m];
  }
  _cycleEndC(i) {
    const Vd = this.Vd, st = this.stats;
    const imep = this.cwork[i] / Vd;
    this.cImep[i] = imep; this.cVe[i] = this.ctrapAir[i] / (Vd * MC_PATM / (MC_RG * MC_TAMB));
    if (this.cegtDen[i] > 0) this.cegtLast[i] = this.cegtNum[i] / this.cegtDen[i];
    this.cegtNum[i] = 0; this.cegtDen[i] = 0;
    if (i === 0) {
      const N = this.nCyl;
      { const sc = this.rc.chainSig; this.chainG = Math.exp(sc * this.nrng.gauss() - 0.5 * sc * sc); }
      let im = 0, ve = 0, nP = 0;
      for (let k = 0; k < N; k++) { if (this.cMaster[k] >= 0) continue; im += this.cImep[k]; ve += this.cVe[k]; nP++; }
      im /= Math.max(1, nP); ve /= Math.max(1, nP);
      st.cycles++; st.imep = N > 1 ? im : imep; st.pmax = this.cpmaxC[0]; st.thpmax = this.cthpC[0]; st.xr = this.cxrC[0];
      st.ve = N > 1 ? ve : this.cVe[0];
      const rpm = this.w * 60 / MC_TAU, sp = 2 * this.S * rpm / 60;
      const fmep = (this.fmep0 + this.fmepA * sp + this.fmepB * sp * sp) * 1e5;
      st.torque = N * (st.imep - fmep) * Vd / (4 * Math.PI); st.power = st.torque * this.w;
      this.egtLast = this.cegtLast[0];
      if (this.cycleLog) this.cycleLog.push({ t: this.time, rpm, imep: st.imep, pmax: this.cpmaxC[0], thpmax: this.cthpC[0], ve: st.ve, xr: this.cxrC[0], complete: this.ccomplete[0], torque: st.torque, egt: this.cegtLast[0], imepCyl: Array.from(this.cImep.subarray(0, N)) });
      const cb = this.cycleBack;
      cb[0] = 2; cb[1] = st.cycles; cb[2] = imep; cb[3] = st.pmax; cb[4] = st.thpmax; cb[5] = this.cVe[0]; cb[6] = st.xr; cb[7] = rpm; cb[8] = st.torque; cb[9] = this.ccomplete[0];
      cb[10] = N; for (let k = 0; k < 4 && k < N; k++) cb[11 + k] = this.cImep[k];
      if (this.time - this.lastCycleTime > 0.045) { const t = this.cycle; this.cycle = cb; this.cycleBack = t; this.cycleReady = true; this.lastCycleTime = this.time; }
      if (this.strobeArmed && !this.strobeActive) { this.strobeActive = true; this.strobeArmed = false; this.strobeIdx = 0; this.strobeNextDeg = 0; }
    }
    this.cwork[i] = 0; this.cpmaxC[i] = 0; this.cthpC[i] = 0;
  }

  /** cal.mech speed laws at the control rate (opt-in; see configure). Only called when cal.mech is set. */
  _mechLaws(rpm) {
    const r = Math.max(300, Math.abs(rpm)) / this.mxRef;
    this.mkH = this.mechK * this.mxHead * (this.mxHeadE ? Math.pow(r, this.mxHeadE) : 1);
    this.mkCam = this.mxCam * (this.mxCamE != null ? Math.pow(r, this.mxCamE) : Math.min(1.2, r * this.mxRef / 4000)) * Math.min(1, Math.abs(rpm) / 300); // a chain that does not move is silent
    this.mkWh = this.mxWhine * (this.mxWhE ? Math.pow(r, this.mxWhE) : 1);
    // camTeeth: the cam-chain noise band follows the chain's meshing rate (crank sprocket teeth × crank rev/s) instead of
    // the house fixed 2.6 kHz band: link-on-sprocket impacts at 0.4 kHz at idle, 1.3–1.5 kHz at cruise, 3.6+ kHz at 12k
    if (this.mxCamT > 0) this.camBP.bp(this.fs, mcClamp(this.mxCamT * Math.max(300, Math.abs(rpm)) / 60, 200, 0.4 * this.fs), this.mxCamQ);
  }

  // ── control rate ───────────────────────────────────────────────────────────
  _updateExhaust(net, exchange) {
    net.temps(this.cTp, this.cmdExMean);
    net.updateGas(false, this.nCyl > 1);
    for (let q = 0; q < net.nP; q++) {
      const i = net.pCyl[q], j = net.b0[net.pBr[q]];
      const src = this.cMaster[i] >= 0 ? this.cMaster[i] : i;
      net.lg[j] += exchange * (net.portTransmission[q] * (1 - this.cPortLoss[src]) - net.lg[j]);
    }
  }

  _control(n) {
    const c = this.c, dt = n / this.fs, N = this.nCyl;
    this._kS = MCI.kSlap * this.mechK; this._kR = MCI.kRattle;
    if (this.mxOn) { this._kS *= this.mxSlap; this._kR *= this.mxRattle; this._mechLaws(this.w * 60 / MC_TAU); }
    const raw = c.throttle;
    if (raw - this.thrRaw > 0.2 * dt * 60 && this.pump && raw > this.thrRaw) this.pumpFuel = Math.min(1.5, this.pumpFuel + (raw - this.thrRaw) * 2.5);
    this.thrRaw = raw;
    this.pumpFuel *= Math.exp(-dt / 0.25);
    this.thrS += (raw - this.thrS) * (1 - Math.exp(-dt / (this.rbw ? 0.03 : 0.01)));
    // A ride-by-wire grip requests torque. A linear butterfly angle overfills the
    // large twin at small openings. t − t(1−t)³ softens tip-in and rejoins the
    // direct map at full travel with unit slope. Idle bypass and fuel cut still
    // see the rider's request.
    if (this.progressiveGrip) {
      const t = this.thrS, u = 1 - t;
      this.thrEff = t * (1 - u * u * u);
    } else if (this.efi) this.thrEff = this.thrS;
    else if (this.carbType === 'cv') {
      const tau = this.thrS > this.thrEff ? 0.11 : 0.04;
      this.thrEff += (this.thrS - this.thrEff) * (1 - Math.exp(-dt / tau));
    } else if (this.carbType === 'dual') {
      const prim = Math.min(1, this.thrS / 0.5), secT = Math.max(0, (this.thrS - 0.5) / 0.5);
      this.slide2 += (secT - this.slide2) * (1 - Math.exp(-dt / (secT > this.slide2 ? 0.14 : 0.05)));
      this.thrEff = 0.5 * prim + 0.5 * this.slide2;
    } else this.thrEff = this.thrS;
    const rpm = this.w * 60 / MC_TAU;
    let open;
    if (this.efi) { const a0 = 6 * MC_DEG, al = a0 + this.thrEff * (Math.PI / 2 - a0); open = 1 - Math.cos(al) / Math.cos(a0); }
    else open = Math.pow(this.thrEff, 1.4);
    this._wander(dt); open *= this.wanT;
    this._rollLevel(rpm);
    const I = this.inG, nT = this.thrJ.length;
    const Athr = this.carbA * open * 0.95 + this.abyp * this.iscGain / (this.efi ? nT : 1);
    // As in Chain, the 300 K intake only needs the throttle inertances refreshed.
    for (let k = 0; k < nT; k++) {
      const j = this.thrJ[k];
      I.jK[j] = Athr * 0.8;
      if (I.jt[j] === GJ_ORI) I.js[j] = I.rho[j + 1] * I.jm[j] / Math.max(1e-6, I.jK[j]) * this.fs;
    }
    this.hissK = this._hissArea(Athr);
    // port gas temperature per cylinder (cycle EGT smoothed by the pipe's thermal inertia)
    let Tm = 0;
    for (let i = 0; i < N; i++) {
      const src = this.cMaster[i] >= 0 ? this.cMaster[i] : i;
      const egt = this.cegtLast[src];
      const fT = 0.35 + 0.55 * (1 - Math.exp(-this.cmdExMean[src] / this.mdRef));
      const target = this.w > 20 ? mcClamp(MC_TAMB + (egt - MC_TAMB) * fT, 360, 1250) : 300;
      const tau = target > this.cTp[i] ? 2.5 : 7;
      this.cTp[i] += (target - this.cTp[i]) * (1 - Math.exp(-dt / tau));
      Tm += this.cTp[i];
    }
    this._TportMean = Tm / N;
    const exchange = Math.min(1, dt / 0.003);
    this._updateExhaust(this.exG, exchange);
    if (this.nExOldG > 0) this._updateExhaust(this.exGOld, exchange);
    if (this.nExNextG > 0) this._updateExhaust(this.exGNext, exchange);
    const firing = this.ign && (this.mode === 'free' ? true : c.running > 0);
    const limiterOn = c.limiter > 0 || rpm > this.limiterRpm;
    // free mode: the model's own crank hits the limiter → cut, re-fire 180 rpm lower (the bounce). follow mode: the
    // physics (EngineSim) already decides which cycles are cut and its rpm carries the result, so the flag is followed
    // as is — latching it until rpm < limiter − 180 cut ≈ 2× the physics' cycles at a drag-limited top speed in top
    // gear (XR650R in 5th sits 120–200 rpm under the limiter): a sputter + afterfire bangs (build/topspeed-sound/FIX.md)
    // Fractional requests are decided at the next physical ignition. Keep
    // telemetry on the previous decision between sparks.
    if (!(this.mode === 'follow' && c.limiter > 0 && c.limiter < 1)) {
      if (limiterOn) this.limitCut = true;
      else if (this.mode !== 'free' || rpm < this.limiterRpm - 180) this.limitCut = false;
    }
    this.ignEff = firing;
    this.closedT = raw < 0.02 ? this.closedT + dt : 0;
    // ISC speed = the exact 720° cycle mean (no firing ripple in the actuators), lightly smoothed
    this.iscWp = this.iscW; this.iscW += (this.wMean * 30 / Math.PI - this.iscW) * (1 - Math.exp(-dt / 0.02));
    if (this.isc) {
      // ECU idle control: P on the filtered speed error (fast) + I into the bypass area (slow); throttle open = no ISC
      const on = this.ign && raw < 0.02 && !this.starterOn && rpm > 350;
      const e = on ? mcClamp((this.idleRpm - this.iscW) / this.idleRpm, -0.5, 0.5) : 0;
      // D on the falling speed (anticipates a stall: the charge answers a cycle late); closing is gentle (a lean,
      // high-residual idle misfires), opening is strong
      const dw = on ? (this.iscW - this.iscWp) / dt / this.idleRpm : 0;
      // cal.isc.dBand (opt-in): the dashpot only acts below dBand × idle (the last part of the approach, where a late
      // charge would stall). Above it, it held 1.3–3.5× idle air through the whole coast-down and the FZ6 needed 2.8 s
      // to fall back to idle after a blip (fz6-fix 2026-12-17)
      const dOn = !this.iscDBand || this.iscW < this.iscDBand * this.idleRpm;
      this.iscGain = mcClamp(1 + this.iscKp * e - (dOn ? this.iscKd * Math.min(0, dw) : 0), 0.7, 3.5);
      // spark: the ECU's fast idle torque actuator (advance when the speed sags, retard when it overshoots)
      // cal.isc.kignD (realism-core-4t (6)): the derivative (lead) gain of the spark actuator on its own. The ECU's spark
      // answers within one firing, so a lead on dω/dt damps the 0.5 Hz idle limit cycle (air path lag) the P / I terms cannot
      this.iscIgn = on ? mcClamp(this.iscKign * e - mcClamp(this.iscKignD * dw, -4, 4), -8, 10) : 0;
      // integral anti-windup: integrate below idle always, above it only once the engine has stopped coasting down
      // (falling slower than 30 % of idle per second; a steady idle stays inside ±0.21 /s).
      // Integrating the whole 2.5×idle → idle coast-down after a blip bled 25 % of the idle air away, so the engine
      // undershot and stalled on a snap-close (FZ6 10 of 22, F 900 3 of 20 runs; friends-sound-review 2026-12-17)
      if (on && rpm < 2.5 * this.idleRpm && (e > 0 || dw > -0.3)) this.abyp = mcClamp(this.abyp * (1 + e * dt * this.iscKi), 0.3 * this.abyp0, 4 * this.abyp0);
    } else if (this.ign && raw < 0.02 && !this.starterOn && this.kickT < 0 && rpm > 600) {
      let err = 0;
      if (this.mode === 'free') {
        const settled = this.closedT > 1.5 && Math.abs(this.wMean - this.wMeanPrev) / dt < 40;
        if (settled && rpm < 3.2 * this.idleRpm) err = (this.idleRpm - this.wMean * 60 / MC_TAU) / this.idleRpm;
      } else if (Math.abs(rpm - this.idleRpm) < 450) err = this.Ipll * this.J / 25;
      this.abyp = mcClamp(this.abyp * (1 + mcClamp(err, -0.3, 0.3) * dt * this.rc.idleTrim), 0.5e-6, 3e-4 * (this.efi ? Math.max(1, nT) : 1));
    }
    this.wMeanPrev = this.wMean;
    if (this.starterOn) {
      this.starterT += dt;
      if ((rpm > 950 && this.starterT > 0.25) || this.starterT > 5 || (this.mode === 'follow' && c.running && rpm > 900)) { this.starterOn = false; this.excLever += 0.12; }
    }
    if (this.kickT >= 0) {
      this.kickT += dt;
      if (this.kickT > 0.5 && this.kickT - dt <= 0.5) { this.excLever += 0.35; this.excHead += 0.12; }
      if (this.kickT > 1.0) { if (rpm < 700 && this.kicks < 3 && this.ign) this._kick(); else this.kickT = -1; }
    }
    // afterfire stores flush out with the flow (residence time per cylinder header)
    const X = this.exG;
    // afterfire header gas mass per cylinder (its port branches up to the muffler, current gas density); a converted
    // single-path config uses Chain's rule (first path × number of paths)
    for (let p = 0; p < X.nP; p++) { const b = X.pBr[p], m0 = X.b0[b] + Math.min(X.muffler0[b], X.b1[b] - X.b0[b]); let m = 0; for (let k = X.b0[b]; k < m0; k++) m += X.rho[k] * X.A[k] * X.L[k]; this.hdrMass[p] = m; }
    for (let i = 0; i < N; i++) {
      let mH = 0;
      if (this.exNet && this.exNet.converted) mH = this.hdrMass[0] * X.nP;
      else for (let p = 0; p < X.nP; p++) if (X.pCyl[p] === i) mH += this.hdrMass[p];
      this.cmHdr[i] = Math.max(1e-4, mH);
      const tRes = mcClamp(2 * this.cmHdr[i] / Math.max(this.cmdExMean[i], 1e-4), 0.03, 2.0);
      const flush = Math.exp(-dt / tRes);
      this.cFpipe[i] *= flush; this.cOpipe[i] *= flush;
      if (this.rc.oxMs > 0) this._postOx(dt, this.cTp[i], i); // realism-core-4t (7) post-oxidation (model.js)
    }
    this.Fpipe = this.cFpipe[0];
    if (this.lFade !== this.lFadeTarget) {
      this.lFade += mcClamp(this.lFadeTarget - this.lFade, -dt / 0.03, dt / 0.03);
      if (this.lFade <= 0 && this.lPending) { this._applyListener(this.lPending); this.lPending = null; this.lFadeTarget = 1; }
    }
    this.exG.flush(); this.inG.flush();
    for (let k = 0; k < 6; k++) { this.jetF[k].flush(); this.jetG[k].flush(); }
    for (let q = 0; q < MC_MAXP; q++) this.mVjF[q].flush();
    this.head.flush(); this.block.flush(); this.clutchB.flush(); this.lever.flush(); this.thump.flush(); this.shell.flush();
    this.qClutch = mcSilent(this.clutchB); this.qLever = mcSilent(this.lever); this.qThump = mcSilent(this.thump);
  }

  render(outL, outR, offset, n) {
    if (!this.ready) { for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; } return; }
    if (this.cm[0] <= 0) this.primeCylinder();
    const fs = this.fs, dt = this.dt, c = this.c, ph = this.phys;
    let k = 0;
    while (k < n) {
      const blk = Math.min(MC_CTRL - this.ctrlN, n - k);
      if (this.ctrlN === 0) this._control(MC_CTRL);
      for (let s = 0; s < blk; s++) {
        this._step(fs, dt, c, ph);
        outL[offset + k + s] = this.oL; outR[offset + k + s] = this.oR;
      }
      k += blk; this.ctrlN = (this.ctrlN + blk) % MC_CTRL;
    }
    let bad = false;
    for (let i = 0; i < n; i++) { const a = outL[offset + i]; if (a !== a) { bad = true; break; } }
    let badC = false; for (let i = 0; i < this.nCyl; i++) if (!(this.cp[i] === this.cp[i])) badC = true;
    if (bad || badC || !(this.w === this.w)) {
      this.stats.nan++;
      for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; }
      const keepW = Number.isFinite(this.w) ? this.w : 0;
      this._resetState(); this.w = keepW; this.primeCylinder();
      this.exG.clear(); this.inG.clear();
    }
  }

  /** one physical cylinder for one sample: valve ports (Newton), Wiebe, Woschni, first law, composition, afterfire.
   *  Exactly PhysicalEngine._step's cylinder part (same operation order: with N = 1 the output matches to float noise). */
  _cyl(i, di, ix, fx, V, degN, th, w, rpm, dt, ph, nzT, rng, decompLift) {
    const X = this.exG, I = this.inG, fast = this.fast;
    const p = this.cp[i];
    const LxT = this.LexT, LnT = this.LinT;
    let Lex = LxT[ix] + (LxT[ix + 1] - LxT[ix]) * fx, Lin = LnT[ix] + (LnT[ix + 1] - LnT[ix]) * fx;
    if (decompLift > 0 && di > 560 && di < 700) {
      Lex += decompLift * Math.sin(Math.PI * (di - 560) / 140);
      if (i === 0) this.decomp = 1;
    } else if (i === 0) this.decomp = 0;
    this.cLex[i] = Lex; this.cLin[i] = Lin;
    const T = this.cT[i];
    const g0 = 1.392 - 8.13e-5 * T, g = g0 < 1.25 ? 1.25 : g0 > 1.40 ? 1.40 : g0; // inlined gammaOf
    const lex = Lex * 1e-3, lin = Lin * 1e-3;
    const cdEx = 0.75 * (1 - 0.15 * mcClamp((lex / this.dEx - 0.22) / 0.15, 0, 1));
    const cdIn = 0.72 * (1 - 0.15 * mcClamp((lin / this.dIn - 0.22) / 0.15, 0, 1));
    const AEx = cdEx * Math.min(this.nvEx * Math.PI * this.dEx * lex, this.AthrEx);
    const AIn = cdIn * Math.min(this.nvIn * Math.PI * this.dIn * lin, this.AthrIn) * (1 + this.tVE[i]);
    const gwC = mcClamp((g - 1.30) / 0.10, 0, 1);
    const mbm = this.cmb[i] / Math.max(this.cm[i], 1e-9);
    const sT = Math.sqrt(MC_RG * T); // √(R·T) of the cylinder gas, shared by every flow call of this sample (mcOflS)
    if (this.nExOldG > 0) { this.gAEx[i] = AEx; this.gP[i] = p; this.gST[i] = sT; this.gGw[i] = gwC; } // the outgoing (ghost) network's own port boundary
    let mdExTot = 0, energyEx = 0, mbEx = 0;
    const ePorts = this.exPorts, e0 = this.exPortOff[i], e1 = this.exPortOff[i + 1];
    for (let qq = e0; qq < e1; qq++) {
      const q = ePorts[qq];
      const s0 = X.b0[X.pBr[q]];
      const pm = X.bo[s0];
      const CdA = AEx * X.pShare[q];
      // realism-core-4t (7): port volume velocity = ṁ / ρ of the gas leaving the valve (model.js, rc.portRho / portTau)
      let kr = 1;
      if (this.rc.portRho && this.pmd[q] > 0) { const pq = this.mPP[q] < p ? Math.max(0.2, this.mPP[q] / p) : 1; kr = mcClamp(T * Math.sqrt(Math.sqrt(pq)) / this.tgRef, 0.35, 2.5); }
      const cA = X.c[s0] / X.A[s0] * kr, Tp = X.T[s0], sTp = X.sRT[s0];
      let md = this.pmd[q];
      if (CdA > 1e-9 && fast) {
        // N ≥ 3 fast path: analytic slope, stop once the residual is below 1 ppm of the flow (≈ 1–2 iterations warm)
        for (let it = 0; it < 4; it++) {
          const ppr = MC_PATM + 2 * pm + cA * md, pp = ppr < 15000 ? 15000 : ppr;
          mcOflD(CdA, p, sT, pp, sTp, gwC); const f0 = md - MC_OF[0];
          if ((f0 < 0 ? -f0 : f0) <= 1e-12 + 1e-6 * (md < 0 ? -md : md)) break;
          const d = 1 - (ppr < 15000 ? 0 : cA * MC_OF[2]);
          md -= f0 / (d > 1 ? d : 1);
        }
      } else if (CdA > 1e-9) {
        for (let it = 0; it < 3; it++) {
          let pp = MC_PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
          mcOflS(CdA, p, sT, pp, sTp, gwC); const f0 = md - MC_OF[0];
          const h = 1e-6 + Math.abs(md) * 1e-3;
          let pp2 = pp + cA * h; if (pp2 < 15000) pp2 = 15000;
          mcOflS(CdA, p, sT, pp2, sTp, gwC); const f1 = md + h - MC_OF[0];
          const d = (f1 - f0) / h;
          md -= f0 / (d > 1 ? d : 1);
        }
      } else md = 0;
      this.pmd[q] = md;
      if (md <= 0) kr = 1;
      if (qq === e0) this.gKr[i] = kr;
      this.mPP[q] = MC_PATM + 2 * pm + cA * md;
      if (md > 0 && i === 0 && qq === e0) { const dec = this.tgDec, Tg = kr * this.tgRef; this.tgN = this.tgN * dec + md * Tg; this.tgD = this.tgD * dec + md; this.tgRef = mcClamp(this.tgN / this.tgD, 300, 2000); }
      let jn = 0, U = 0, jA = 0;
      if (md > 0 && CdA > 1e-9) {
        const pp = MC_PATM + 2 * pm + cA * md, dpv = p - pp;
        if (dpv > 0) {
          const rj = p / (MC_RG * T), cs2 = 2 * g / (g + 1) * MC_RG * T;
          const U2 = Math.min(2 * dpv / rj, cs2), cp2 = X.c[s0] * X.c[s0];
          jA = MCI.K_VJ * rj * U2 * U2 / cp2 * Math.sqrt(CdA / X.A[s0]) * ph.noiseGain; U = Math.sqrt(U2);
        }
      }
      {
        // realism-core-4t (1)/(5): independent noise through a Strouhal band at St·U/(2·lift) (model.js valve jet)
        const F = this.mVjF[q];
        if ((this.sampleIndex & 7) === 0 && U > 1) F.set(this.fs, this.rc.vjSt * U / Math.max(3e-4, 2 * lex), this.rc.vjQ);
        if (jA !== 0) jn = jA * this.rc.vjK * 0.5774 * F.nrm * F.run(3.4641 * MCI.xs(this.xsS, 1 + (q & 7))); // (closed: band idle, CPU)
      }
      const fin = CdA > 1e-9 ? pm + X.Z[s0] * kr * (md / X.rho[s0]) : pm;
      X.fin0[X.pBr[q]] = fin + jn;
      mdExTot += md;
      if (md > 0) { energyEx -= md * T; mbEx -= md * mbm; }
      else { energyEx -= md * Tp; mbEx -= md; }
      if (i === 0 && q === 0) this._portP = fin + jn + pm;
    }
    // intake port
    let mi = this.cmdIn[i], finI = 0, pmi = 0, Ti = 300;
    {
      const qi = this.inPort[i];
      if (qi >= 0) {
        const s0 = I.b0[I.pBr[qi]];
        pmi = I.bo[s0];
        const cAi = I.c[s0] / I.A[s0]; Ti = I.T[s0];
        const sTi = I.sRT[s0];
        if (AIn > 1e-9 && fast) {
          for (let it = 0; it < 4; it++) {
            const ppr = MC_PATM + 2 * pmi - cAi * mi, pp = ppr < 8000 ? 8000 : ppr;
            mcOflD(AIn, pp, sTi, p, sT, mi >= 0 ? 1 : gwC); const f0 = mi - MC_OF[0];
            if ((f0 < 0 ? -f0 : f0) <= 1e-12 + 1e-6 * (mi < 0 ? -mi : mi)) break;
            const d = 1 + (ppr < 8000 ? 0 : cAi * MC_OF[1]);
            mi -= f0 / (d > 1 ? d : 1);
          }
        } else if (AIn > 1e-9) {
          for (let it = 0; it < 3; it++) {
            let pp = MC_PATM + 2 * pmi - cAi * mi; if (pp < 8000) pp = 8000;
            mcOflS(AIn, pp, sTi, p, sT, mi >= 0 ? 1 : gwC); const f0 = mi - MC_OF[0];
            const h = 1e-6 + Math.abs(mi) * 1e-3;
            let pp2 = pp - cAi * h; if (pp2 < 8000) pp2 = 8000;
            mcOflS(AIn, pp2, sTi, p, sT, mi >= 0 ? 1 : gwC); const f1 = mi + h - MC_OF[0];
            const d = (f1 - f0) / h;
            mi -= f0 / (d > 1 ? d : 1);
          }
        } else mi = 0;
        finI = AIn > 1e-9 ? pmi - I.Z[s0] * (mi / I.rho[s0]) : pmi;
        I.fin0[I.pBr[qi]] = finI;
      } else mi = 0;
    }
    this.cmdIn[i] = mi;
    // combustion heat release (Wiebe a=5, m=2)
    let dQc = 0;
    if (this.cburn[i] && th >= this.cthB0[i]) {
      const x = (th - this.cthB0[i]) / this.cdthB[i];
      const xb = 1 - Math.exp(-5 * x * x * x);
      const dx = xb - this.cxbPrev[i];
      dQc = this.cQcyc[i] * dx;
      this.cmb[i] += this.cmu0[i] * this.ccomplete[i] * dx;
      this.cxbPrev[i] = xb; this.cxb[i] = xb;
      if (x > 1.6) this.cburn[i] = 0;
    } else if (!this.cburn[i]) this.cxb[i] = 0;
    // Woschni every 4 samples, staggered across cylinders
    if ((this.sampleIndex & this.wM) === (i & this.wM)) {
      const Sp = Math.max(0.5, 2 * this.S * Math.abs(rpm) / 60);
      const closed = Lex < 0.05 && Lin < 0.05;
      let wv = (closed ? 2.28 : 6.18) * Sp;
      if (closed && this.cburn[i]) {
        const pmot = this.cpivc[i] * Math.pow(this.cVivc[i] / V, 1.32);
        wv += 3.24e-3 * this.Vd * this.cTivc[i] / (this.cpivc[i] * this.cVivc[i]) * Math.max(0, p - pmot);
      }
      this.chW[i] = fast ? 3.26 * this.wB02 * Math.exp(0.8 * Math.log(p * 1e-3 * wv) - 0.55 * Math.log(T))
        : 3.26 * this.wB02 * Math.pow(p * 1e-3, 0.8) * Math.pow(T, -0.55) * Math.pow(wv, 0.8);
    }
    const Awall = 2.2 * this.Ap + Math.PI * this.B * (V - this.Vc) / this.Ap;
    const dQw = this.chW[i] * Awall * (T - this.Twall) * dt;
    let mbb = 0; if (p > MC_PATM) { mcOflS(BLOWBY_AREA, p, sT, MC_PATM, 1, gwC); mbb = MC_OF[0]; } // forward only (p > p_atm)
    const dmEx = -mdExTot * dt, dmIn = mi * dt, dmBB = -mbb * dt;
    const TsrcIn = mi >= 0 ? Ti : T;
    let dNi = degN - this.cphi[i]; if (dNi < 0) dNi += 720;
    const xN = dNi * 2, iN = xN | 0, fN = xN - iN, VtN = this.Vt;
    const VN = VtN[iN] + (VtN[iN + 1] - VtN[iN]) * fN;
    const dV = VN - V;
    const dp = ((g - 1) * (dQc - dQw) + g * MC_RG * (energyEx * dt + TsrcIn * dmIn + T * dmBB) - g * p * dV) / V;
    let pN = p + dp;
    let mN = this.cm[i] + dmEx + dmIn + dmBB;
    let mbInFlow = 0;
    if (mi < 0) { const x = -mi * dt * this.cmb[i] / Math.max(this.cm[i], 1e-9); this.cmbRunner[i] += x; mbInFlow = -x; }
    else if (mi > 0 && this.cmbRunner[i] > 0) { const x = Math.min(this.cmbRunner[i], mi * dt); this.cmbRunner[i] -= x; mbInFlow = x; }
    let mbN = this.cmb[i] + mbEx * dt + mbInFlow + dmBB * this.cmb[i] / Math.max(this.cm[i], 1e-9);
    if (mN < 1e-7) { mN = 1e-7; this.stats.floors++; }
    if (pN < 5000) { pN = 5000; this.stats.floors++; }
    mbN = mcClamp(mbN, 0, mN);
    let TN = pN * VN / (mN * MC_RG);
    if (TN < 200) { TN = 200; pN = mN * MC_RG * TN / VN; } else if (TN > 3500) { TN = 3500; pN = mN * MC_RG * TN / VN; }
    if (mdExTot > 0 && mi > 0 && !this.cFuelCut[i]) {
      const freshFrac = 1 - this.cmb[i] / Math.max(this.cm[i], 1e-9);
      const afr = 14;
      this.cFpipe[i] += mdExTot * dt * freshFrac / (afr + 1);
      this.cOpipe[i] += mdExTot * dt * freshFrac * 0.23 * afr / (afr + 1);
    }
    if (mdExTot > 0) { this.cegtNum[i] += mdExTot * T; this.cegtDen[i] += mdExTot; }
    this.cmdExMean[i] += (mdExTot - this.cmdExMean[i]) * 2e-4;
    this.cmdExTot[i] = mdExTot;
    this.cwork[i] += p * dV;
    if (p > this.cpmaxC[i]) { this.cpmaxC[i] = p; this.cthpC[i] = di < 360 ? di : di - 720; }
    this.cp[i] = pN; this.cT[i] = TN; this.cm[i] = mN; this.cmb[i] = mbN; this.cV[i] = VN;
    // phase-cloned partners replay this cylinder's last cycle by crank angle (fill skipped bins at high rpm)
    if (this.quality !== 'high') {
      const bin = (dNi * 2) | 0, tE = this.tabMdEx[i], tI = this.tabMdIn[i], tP = this.tabP[i], tT = this.tabT[i];
      let b = this.cBin[i], guard = 0;
      if (b < 0 || b > 1440) b = bin;
      while (guard++ < 16) { b = b >= 1439 ? 0 : b + 1; tE[b] = mdExTot; tI[b] = mi; tP[b] = pN; tT[b] = TN; if (b === bin) break; }
      this.cBin[i] = bin;
    }
    // combustion roughness input: Σᵢ d²pᵢ (the HP filter is linear)
    const dpS = pN - this.cpPrev[i]; this._d2 += dpS - this.cdpPrev[i]; this.cdpPrev[i] = dpS; this.cpPrev[i] = pN;
    // afterfire in this cylinder's header branch
    let popQ = 0;
    if (this.cpopE[i] > 0) {
      // realism-core-4t (8): Wiebe burn of the pocket over its own log-normal burn time (model.js) instead of the
      // instantaneous onset + 0.6 ms decay that the outlet's dQ/dt radiated as a one-sample spark
      this.cpopT[i] += dt;
      const x = this.cpopT[i] / this.cpopDur[i], xb = x >= 1.6 ? 1 : 1 - Math.exp(-5 * x * x * x);
      const dE = Math.min(this.cpopE[i], this.cpopE0[i] * (xb - this.cpopXb[i])); this.cpopXb[i] = xb;
      this.cpopE[i] -= dE;
      popQ = (0.3 / (1.3 * MC_PATM)) * dE / dt * ph.popScale;
      if (x >= 1.6 || this.cpopE[i] < 1e-6) this.cpopE[i] = 0;
    } else {
      const Fp = this.cFpipe[i], Op = this.cOpipe[i];
      const burnable = Math.min(Fp, Op / (MC_AFRST * 0.23));
      const conc = burnable * (1 + MC_AFRST) / this.cmHdr[i];
      const Tmix = this.cTp[i] - Math.min(1, conc * 1.6) * (this.cTp[i] - 350);
      const hot = mcClamp((Tmix - 640) / 220, 0, 1);
      const cth = this.rc.popConc;
      if (conc > cth && hot > 0) {
        const rate = 300 * (conc - cth) * hot * hot + this.cpopRate[i];
        if (rng.next() < rate * dt) {
          const frac = 0.4 + 0.55 * rng.next();
          const b = burnable * frac;
          this.cpopE[i] = b * MC_LHV * 0.8; this._popStartC(i, rng);
          this.cFpipe[i] -= b; this.cOpipe[i] -= b * MC_AFRST * 0.23;
          this.stats.afterfires++; this.flags |= 4; this.cpopRate[i] = 0;
          this._p4(this.r4B, 0.02, 1.0, 0);
        }
      } else if (this.cpopRate[i] > 0 && burnable > 1e-8) {
        const b = burnable; this.cpopE[i] = b * MC_LHV * 0.8; this._popStartC(i, rng); this.cFpipe[i] -= b; this.cOpipe[i] -= b * MC_AFRST * 0.23; this.cpopRate[i] = 0; this.stats.afterfires++; this.flags |= 4;
      }
    }
    if (this.popBr[i] >= 0) X.popQ[this.popBr[i]] = popQ;
    if (i === 0) { this._mdEx0 = mdExTot; this._mi0 = mi; this._finI0 = finI; this._pmi0 = pmi; }
  }

  // ── the sample loop ────────────────────────────────────────────────────────
  _step(fs, dt, c, ph) {
    const nzT = this.nzT, rng = this.nrng, NC = this.nCyl, X = this.exG, I = this.inG;
    const th = this.th;
    let deg = (th % (4 * Math.PI)) * MC_R2D; if (deg < 0) deg += 720;   // inlined _deg
    const w = this.w, rpm = w * 60 / MC_TAU;
    const dth = w * dt, thN = th + dth;
    let degN = (thN % (4 * Math.PI)) * MC_R2D; if (degN < 0) degN += 720;
    X.read(); I.read();
    let decompLift = 0;
    if (rpm < 740) {
      if (this.E.decomp === 'auto') {
        // Estimated 570–740 rpm transition around the previous 650 rpm release.
        // A hard cutoff can change valve area mid-compression and launch an exhaust click.
        const t = Math.min(1, (740 - rpm) / 170);
        decompLift = 0.9 * t * t * (3 - 2 * t);
      } else if (rpm < 650 && this.E.decomp === 'manual') {
        decompLift = 0.9;
      }
    }
    let TgasSum = 0, TinSum = 0;
    this._d2 = 0; this._mdEx0 = 0; this._mi0 = 0; this._finI0 = 0; this._pmi0 = 0; this._portP = 0;
    for (let i = 0; i < NC; i++) {
      let di = deg - this.cphi[i]; if (di < 0) di += 720;
      // shared 0.5° kinematic tables read at this cylinder's angle (inlined _tab: a double returned from a
      // non-inlined call is boxed — _step is far over TurboFan's inlining budget)
      const xx = di * 2, ix = xx | 0, fx = xx - ix;
      const Vt = this.Vt, dVt = this.dVt, aT = this.accT;
      const V = Vt[ix] + (Vt[ix + 1] - Vt[ix]) * fx, dVdth = dVt[ix] + (dVt[ix + 1] - dVt[ix]) * fx;
      const mst = this.cMaster[i];
      const p = this.cp[i];
      TgasSum += (p - MC_PATM) * dVdth;
      const aI = aT[ix] + (aT[ix + 1] - aT[ix]) * fx; this.cAcc[i] = aI; // reused by the slap term below (same value as _tab(accT, di))
      TinSum += -this.mRec * w * w * aI * dVdth / this.Ap;
      if (mst >= 0) { this._clone(i, mst, di, V, nzT); continue; }
      this._cyl(i, di, ix, fx, V, degN, th, w, rpm, dt, ph, nzT, rng, decompLift);
    }
    // ── exhaust network ──
    X.nodes(fs); X.scatter(fs);
    let radEx0 = 0, radEx1 = 0;
    for (let o = 0; o < X.nO; o++) {
      const r = X.rad[o];
      let u = X.uOut[o] > 0 ? Math.min(X.uOut[o], 320) : 0;
      if (this.nExOldG > 0) { const G = this.exGOld, oo = o < G.nO ? o : 0; u = u * this.fadeNew + (G.uOut[oo] > 0 ? Math.min(G.uOut[oo], 320) : 0) * this.fadeOld; }
      const u2 = u * u;
      let jet = 2.5e-8 * u2 * u * (u + this.rc.regU) * X.outR[o] * 2 * ph.noiseGain;
      if (this.slotDiscs > 0 && o === 0) jet *= 2.2;
      // realism-core-4t (5): plume memory + Strouhal band at St·u/D_out (model.js, SYNTH-DESIGN §23.5)
      const kd = this.jetKd * 0.038 / Math.max(0.008, 2 * X.outR[o]), Pj = jet * jet, Ej = this.jetE, uv = this.jetU;
      const ka = this.jetKa * 0.038 / Math.max(0.008, 2 * X.outR[o]);
      Ej[o] += (Pj - Ej[o]) * (Pj > Ej[o] ? ka : kd);
      uv[o] += (u - uv[o]) * (u > uv[o] ? ka : kd);
      const tn = Ej[o] > 0 ? Math.sqrt(Ej[o]) * this.rc.jetK * 0.344 * this._jetN(o, uv[o], X.outR[o], fs) : 0;
      if (X.oSrc[o] === 1) radEx1 += r * this.fadeNew + tn; else radEx0 += r * this.fadeNew + tn;
      if (o === 0) this.tnLast = tn;
    }
    if (this.nExOldG > 0) {
      const G = this.exGOld; G.read();
      // realism-core-4t: the ghost keeps its own valve-orifice boundary to each cylinder (model.js setExhaust ghost): a
      // forced port flow switched the outgoing pipes from pressure-coupled to flow-driven at the promotion (F 900 XR swap 3.0×)
      for (let q = 0; q < G.nP; q++) {
        const s0 = G.b0[G.pBr[q]], ci = G.pCyl[q], pm = G.bo[s0], CdA = this.gAEx[ci] * G.pShare[q], kr = this.gKr[ci], cA = G.c[s0] / G.A[s0] * kr, sTp = G.sRT[s0];
        let md = this.mdGh[q];
        if (CdA > 1e-9) {
          for (let it = 0; it < 3; it++) {
            let pp = MC_PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
            mcOflS(CdA, this.gP[ci], this.gST[ci], pp, sTp, this.gGw[ci]); const f0 = md - MC_OF[0];
            const h = 1e-6 + Math.abs(md) * 1e-3;
            let pp2 = pp + cA * h; if (pp2 < 15000) pp2 = 15000;
            mcOflS(CdA, this.gP[ci], this.gST[ci], pp2, sTp, this.gGw[ci]); const f1 = md + h - MC_OF[0];
            const d = (f1 - f0) / h;
            md -= f0 / (d > 1 ? d : 1);
          }
        } else md = 0;
        this.mdGh[q] = md;
        G.fin0[G.pBr[q]] = CdA > 1e-9 ? pm + G.Z[s0] * (md > 0 ? kr : 1) * (md / G.rho[s0]) : pm;
      }
      G.nodes(fs); G.scatter(fs);
      let ro = 0; for (let o = 0; o < G.nO; o++) ro += G.rad[o];
      radEx0 += ro * this.fadeOld;
      this.fadeOld -= dt / 0.12;
      if (this.fadeOld <= 0) { this.fadeOld = 0; this.nExOldG = 0; }
    }
    if (this.nExNextG > 0) {
      const G = this.exGNext; G.read();
      for (let q = 0; q < G.nP; q++) { const s0 = G.b0[G.pBr[q]], md = this.cmdExTot[G.pCyl[q]] * G.pShare[q]; G.fin0[G.pBr[q]] = G.bo[s0] + G.Z[s0] * (md / G.rho[s0]); }
      G.nodes(fs); G.scatter(fs);
      this.nextT -= dt;
      if (this.nextT <= 0) this._promoteNext();
    }
    if (this.fadeNew < 1) this.fadeNew = Math.min(1, this.fadeNew + dt / 0.12);
    // ── intake network ──
    I.nodes(fs); I.scatter(fs);
    let radIn = 0; for (let o = 0; o < I.nO; o++) radIn += I.rad[o];
    let uu = 0;
    if (this.thrJ.length === 1) { const j = this.thrJ[0], ut = Math.abs(I.jq[j]) / Math.max(1e-6, I.jK[j]); uu = Math.min(ut, 300) * Math.min(ut, 300); }
    else { for (let k = 0; k < this.thrJ.length; k++) { const j = this.thrJ[k]; const u = Math.min(300, Math.abs(I.jq[j]) / Math.max(1e-6, I.jK[j])); uu += u * u * u * u; } uu = Math.sqrt(uu); } // incoherent sum of the throttle hiss sources
    const hiss = this.hissK * 4.5e-6 * uu * this.hissGain * ph.noiseGain * this.hissBP.run(nzT[(this.nzI = (this.nzI + 1) & MC_NZM)]);
    // ── crank dynamics: J·dω/dt = Σᵢ (gas + inertia torque) − friction − load + starter + PLL ──
    const Tgas = TgasSum, Tin = TinSum;
    const Sp = 2 * this.S * Math.abs(rpm) / 60;
    const fmep = (this.fmep0 + this.fmepA * Sp + this.fmepB * Sp * Sp) * 1e5;
    const sgn = w > 0 ? Math.min(1, w / 4) : Math.max(-1, w / 4);
    const Tfric = fmep * this.Vd * NC / (4 * Math.PI) * sgn;
    let Tstart = 0;
    if (this.starterOn) {
      const ws = 80, Ts = 62 * Math.max(1, NC * this.Vd / 6.4e-4 * 0.8);
      Tstart = Ts * Math.max(0, 1 - w / ws);
      this.starterAmp += (Tstart / Ts - this.starterAmp) * 0.002;
    } else this.starterAmp *= 0.9995;
    if (this.kickT >= 0 && this.kickT < 0.32 && this.kickRot < 2.4 * MC_TAU) {
      Tstart += 95 * Math.sin(Math.PI * Math.min(1, this.kickT / 0.32));
      this.kickRot += Math.max(0, dth);
    }
    const Jeff = this.J * this.phys.flywheel + (c.extraInertia > 0 ? c.extraInertia : this.autoJ) * c.clutch;
    let Tload = 0, Tpll = 0;
    if (this.mode === 'free') {
      Tload = c.loadTorque * c.clutch * (w > 0 ? 1 : 0);
    } else {
      const wt = c.rpm * MC_TAU / 60 * this.wanK;
      this.wTargetS += (wt - this.wTargetS) * 0.0015;
      const bin = deg | 0;
      if (bin !== this.binPrev) {
        let b = this.binPrev < 0 ? bin : (this.binPrev + 1) % 720, guard = 0;
        while (guard++ < 720) { this.wSum += w - this.wBins[b]; this.wBins[b] = w; if (b === bin) break; b = (b + 1) % 720; }
        this.binPrev = bin;
      }
      const wMean = w > 40 ? this.wSum / 720 : w;
      const active = wt > 25 || (c.running && wt > 5);
      if (active) {
        const tp = mcClamp(1.3 * 4 * Math.PI / Math.max(wt, 30), 0.05, 0.25) + this.rc.pllSoft * this.wanSoft;
        const e = wt - (this.dlOn ? this.wv : wMean); // two-mass driveline: the PLL senses the vehicle side (model.js)
        this.Ipll = mcClamp(this.Ipll + e / (tp * tp * 3) * dt, -8000, 8000);
        const ff = (this.wTargetS - this.wTargetPrev) * fs;
        this.wTargetPrev = this.wTargetS;
        Tpll = Jeff * (e / tp + this.Ipll + mcClamp(ff, -3000, 3000));
        Tpll = mcClamp(Tpll, -450 * Math.max(1, NC / 2), 450 * Math.max(1, NC / 2));
      } else { this.Ipll *= 0.999; }
    }
    this.wMean = this.mode === 'free' ? this.wMean + (w - this.wMean) * (dt / 0.12) : this.wSum / 720;
    let wN;
    const Jv = Jeff - this.J * this.phys.flywheel;
    if (this.rc.dlHz > 0 && Jv > 0.01) {
      // realism-core-4t (1): two-mass driveline (model.js): crank + gearbox ↔ torsional spring/damper ↔ vehicle side
      const Jg = this.J * this.phys.flywheel * this.rc.dlJg, Jc = this.J * this.phys.flywheel + Jg, om = MC_TAU * this.rc.dlHz, k = Jc * om * om, d = 2 * this.rc.dlZeta * Math.sqrt(k * Jc);
      if (!this.dlOn) { this.dlOn = true; this.wv = w; this.dlPhi = mcClamp(this.TnetMean, -300, 300) / k; }
      const Td = k * this.dlPhi + d * (w - this.wv);
      wN = w + (Tgas + Tin - Tfric + Tstart - Td) / Jc * dt;
      this.wv += (Td - Tload + Tpll) / Math.max(0.005, Jv - Jg) * dt;
      this.dlPhi += (w - this.wv) * dt;
    } else {
      this.dlOn = false;
      wN = w + (Tgas + Tin - Tfric - Tload + Tstart + Tpll) / Jeff * dt;
    }
    if (wN < 0) wN *= 0.9;
    let anyBurn = false; for (let i = 0; i < NC; i++) if (this.cburn[i]) anyBurn = true;
    if (!this.starterOn && this.kickT < 0 && Math.abs(wN) < 2 && (this.mode === 'free' ? true : c.rpm < 50) && !anyBurn) {
      if (Math.abs(Tgas) < 25) { wN = 0; this.stopped = true; }
    } else if (Math.abs(wN) > 2) this.stopped = false;
    this.Tgas = Tgas; this.Tnet = Tgas + Tin - Tfric;
    this.TnetMean += (Tgas - Tfric - this.TnetMean) * (dt / 0.3);
    this.w = wN;
    this.th = th + dth;
    // ── cycle events per cylinder (each at its own crank angle θ − φᵢ) ──
    const adv0 = this.isc ? this._advance(rpm) + this.iscIgn : this._advance(rpm), wa = Math.abs(w), lash = ph.lashScale;
    const mv = dth > 0; // event crossings inlined (PhysicalEngine._x: _step is over TurboFan's inlining budget)
    for (let i = 0; i < NC; i++) {
      let di = deg - this.cphi[i]; if (di < 0) di += 720;
      let dNi = degN - this.cphi[i]; if (dNi < 0) dNi += 720;
      const wrapped = dth > 0 && dNi < di;
      const adv = adv0 + this.tIgn[i];
      const clone = this.cMaster[i] >= 0;
      if ((mv && (wrapped ? (720 - adv > di || 720 - adv <= dNi) : (720 - adv > di && 720 - adv <= dNi))) || (adv <= 0 && (mv && (wrapped ? (-adv > di || -adv <= dNi) : (-adv > di && -adv <= dNi))))) {
        // Spread the cut fraction across physical sparks. Cloned
        // cylinders replay their master's decision. Retain the overrev cut.
        if (!clone && this.mode === 'follow') {
          const duty = this.c.limiter;
          if (duty <= 0 || duty >= 1) {
            this.limitCut = duty >= 1 || rpm > this.limiterRpm;
            this.cutRemainder = 0;
          } else {
            this.cutRemainder += duty;
            this.limitCut = this.cutRemainder >= 1 || rpm > this.limiterRpm;
            if (this.limitCut) this.cutRemainder = Math.max(-1, this.cutRemainder - 1);
          }
        }
        if (i === 0) this.limitCutNow = this.limitCut;
        if (clone) this._cloneSpark(i); else this._sparkC(i, rpm);
      }
      if (!clone) {
        if ((mv && (wrapped ? (this.ivcDeg % 720 > di || this.ivcDeg % 720 <= dNi) : (this.ivcDeg % 720 > di && this.ivcDeg % 720 <= dNi)))) { this.cTivc[i] = this.cT[i]; this.cpivc[i] = this.cp[i]; this.cVivc[i] = this.cV[i]; }
        if ((mv && (wrapped ? (this.evoDeg > di || this.evoDeg <= dNi) : (this.evoDeg > di && this.evoDeg <= dNi)))) {
          this.cPortLoss[i] = this._portLoss(this.cp[i], this.cT[i], this.cTp[i]);
          this.cFpipe[i] += Math.max(0, this.cmFuelUnb[i]); this.cOpipe[i] += Math.max(0, this.cmAirEx[i]) * 0.23;
          this.cmFuelUnb[i] = 0; this.cmAirEx[i] = 0;
        }
      }
      if (wrapped && (!clone || i === 0)) this._cycleEndC(i);
      // mechanical events: valve seating ticks and piston slap per cylinder into the shared banks
      if ((mv && (wrapped ? (this.exEv.open0 > di || this.exEv.open0 <= dNi) : (this.exEv.open0 > di && this.exEv.open0 <= dNi)))) this._valve4(0.0018 * this.lashEx * 1000 * wa * lash * this.mkH, false, rpm, rng);
      if ((mv && (wrapped ? (this.inEv.open0 > di || this.inEv.open0 <= dNi) : (this.inEv.open0 > di && this.inEv.open0 <= dNi)))) this._valve4(0.0014 * this.lashIn * 1000 * wa * lash * this.mkH, false, rpm, rng);
      if ((mv && (wrapped ? (this.exEv.close0 > di || this.exEv.close0 <= dNi) : (this.exEv.close0 > di && this.exEv.close0 <= dNi)))) this._valve4(0.00055 * this.exEv.slope * wa * this.mkH, true, rpm, rng);
      if ((mv && (wrapped ? (this.inEv.close0 > di || this.inEv.close0 <= dNi) : (this.inEv.close0 > di && this.inEv.close0 <= dNi)))) this._valve4(0.00045 * this.inEv.slope * wa * this.mkH, true, rpm, rng);
      {
        const pOld = this.cpOld[i]; // pressure before this sample's update (PhysicalEngine uses the old p)
        const Fax = (pOld - MC_PATM) * this.Ap - this.mRec * w * w * this.cAcc[i];
        let Fs;
        if (this.fast) { const xs = di * 2, is = xs | 0, sl = this.slapT; Fs = Fax * (sl[is] + (sl[is + 1] - sl[is]) * (xs - is)); } // λ·sinθ/√(1−λ²sin²θ) table
        else { const sn = Math.sin(th - this.cphi[i] * MC_DEG), lam = this.lam; Fs = Fax * lam * sn / Math.sqrt(1 - lam * lam * sn * sn); }
        const sg = Fs > 0 ? 1 : -1;
        if (sg !== this.cslapSg[i]) { this.cslapSg[i] = sg; this.cslapArm[i] = mcClamp(6 + this.rc.slapDeg * rng.gauss(), 2, 12) * MC_DEG; }
        if (this.cslapArm[i] > 0) {
          this.cslapArm[i] -= dth;
          if (this.cslapArm[i] <= 0) this._slap4(this._kS * Math.sqrt(2 * Math.abs(Fs) * this.slapClear / (0.7 * this.mRec)), rng);
        }
      }
    }
    this.prevDeg = degN;
    // ── mechanical noise (shared banks; identical to PhysicalEngine) ──
    const rough = this.combHP.run(this._d2) * MCI.K_ROUGH * this.mkR * this.rc.roughK; // mkR = mechK unless cal.mech.rough
    const accW = wN - w, aAbs = Math.abs(accW) * fs;
    if (aAbs > this.accPk) this.accPk = aAbs;
    if ((accW > 0) !== (this.accPrev > 0)) {
      // neutral rattle and (realism-core-4t) in-gear driveline rattle near zero torque, as finite contact pulses (model.js)
      let ra = 0;
      if (c.gear === 0 && c.clutch > 0.5 && rpm > 600 && rpm < 2200) ra = this._kR * Math.sqrt(this.accPk) * Math.min(1, (2200 - rpm) / 400);
      else if (c.gear > 0 && c.clutch > 0.5 && rpm > 900 && rpm < 3500) ra = this.rc.gearRattle * this._kR * Math.sqrt(this.accPk) * mcClamp(1 - Math.abs(this.TnetMean) / (0.12 * this.torquePeak), 0, 1) * Math.min(1, (3500 - rpm) / 1500);
      if (ra > 0) { this._p4(this.r4C, ra * this._mj(rng), this.rc.rattleTau, 0); this.qClutch = false; }
      this.accPk = 0;
    }
    this.accPrev = accW;
    const noise = 2 * MCI.xs(this.xsS, 0);
    const K = MCI.MECH, lv = this.lvl;
    // contact-pulse rings → this sample's excitation (realism-core-4t)
    const rW = this.r4W, eH = this.r4H[rW], eB = this.r4B[rW], eC = this.r4C[rW];
    this.r4H[rW] = 0; this.r4B[rW] = 0; this.r4C[rW] = 0; this.r4W = (rW + 1) & 1023;
    const head = K.head * this.head.run((this.excHead + eH) * (1 + 0.5 * noise)); this.excHead = 0;
    const block = K.block * this.block.run(this.excBlock + eB + rough + this.mechK * (this.rollA * (noise - 0.65 * this.rollZ) + this.rollB * (this.rollL += this.rollKz * (noise - this.rollL)))); this.rollZ = noise; this.excBlock = 0;
    // event-only banks: skipped while exactly silent (state flushed to 0 and no excitation → the bank outputs exactly 0)
    if (this.excClutch !== 0 || eC !== 0) this.qClutch = false;
    if (this.excLever !== 0) this.qLever = false;
    if (this.excThump !== 0) this.qThump = false;
    const clutch = this.qClutch ? 0 : K.clutch * this.clutchB.run(this.excClutch + eC); this.excClutch = 0;
    const lever = this.qLever ? 0 : K.lever * this.lever.run(this.excLever); this.excLever = 0;
    const thump = this.qThump ? 0 : K.thump * this.thump.run(this.excThump); this.excThump = 0;
    const crankHz = wa / MC_TAU;
    this.whPh += crankHz * this.primaryTeeth * dt; if (this.whPh > 1) this.whPh -= 1;
    let whAmp = K.whine * (0.25 + Math.min(1.5, Math.abs(this.TnetMean) / this.torquePeak)) * Math.min(1, rpm / 1500);
    if (this.mxOn) whAmp *= this.mkWh; // cal.mech whine gain / speed law (opt-in)
    const sT0 = this.sinT, fastS = this.fast; // N ≥ 3: table sine (0.5° steps, linear: error < 1e-5)
    let whine;
    if (fastS) { const x = this.whPh * 720, j = x | 0; whine = whAmp * (sT0[j] + (sT0[j + 1] - sT0[j]) * (x - j)); }
    else whine = whAmp * Math.sin(MC_TAU * this.whPh);
    if (c.gear > 0 && c.clutch > 0.5) {
      this.whPh2 += crankHz / this.primaryRatio * 17 * dt; if (this.whPh2 > 1) this.whPh2 -= 1;
      if (fastS) { const x = this.whPh2 * 720, j = x | 0; whine += whAmp * 0.7 * (sT0[j] + (sT0[j + 1] - sT0[j]) * (x - j)); }
      else whine += whAmp * 0.7 * Math.sin(MC_TAU * this.whPh2);
    }
    // cam chain (realism-core-4t (4)): tension-modulated (summed |cam torque| of all cylinders), per-cycle slap level
    const ctb = this.chainT, cx = deg * 2, cj = cx | 0, cten = ctb[cj] + (ctb[cj + 1] - ctb[cj]) * (cx - cj);
    const cam = (this.mxOn ? K.cam * this.mkCam : K.cam * Math.min(1.2, rpm / 4000)) * this.camBP.run(noise) * (1 - this.rc.chainMod + this.rc.chainMod * cten * this.chainG);
    const ring = this.coolRing * 0.6 + 0.4;
    const mech = (head + block + clutch + cam) * ring + whine + lever + thump;
    let st = 0;
    if (this.starterAmp > 0.002) {
      const mHz = Math.max(0, w) / MC_TAU * 26;
      this.stPh += mHz * dt; if (this.stPh > 1) this.stPh -= 1;
      this.stPh2 += mHz * 9 * dt; if (this.stPh2 > 1) this.stPh2 -= 1;
      st = K.starter * this.starterAmp * ((this.stPh * 2 - 1) * 0.5 + 0.35 * Math.sin(MC_TAU * this.stPh2) + 0.2 * noise);
    }
    let sfx = K.sfx * (0.3 * this.misc.run(noise) + 0.5 * this.burst.run(noise) + 0.3 * this.skid.run(noise));
    if (this.hornT > 0) {
      this.hornT--; this.hornPh += 420 * dt; if (this.hornPh > 1) this.hornPh -= 1;
      sfx += K.horn * (this.hornPh < 0.5 ? 1 : -1) * Math.min(1, this.hornT / 400);
    }
    const sb = this.shellBr, sn0 = X.b0[sb], sn = X.b1[sb] - sn0;
    const pin = sn > 2 ? X.fo[sn0 + sn - 2] : 0;
    if (this.shellNet !== X) { this.shellPrev = pin; this.shellNet = X; } // A/B swap: the can pressure switches systems — not a pressure step on the shell
    const shell = K.shell * this.shell.run(pin - this.shellPrev) * this.shellCoreK;
    this.shellPrev = pin;
    lv[0] += head * head; lv[1] += block * block; lv[2] += clutch * clutch; lv[3] += lever * lever; lv[4] += thump * thump;
    lv[5] += whine * whine; lv[6] += cam * cam; lv[7] += st * st; lv[8] += sfx * sfx; lv[9] += shell * shell; lv[10] += hiss * hiss;
    lv[11] += this.tnLast * this.tnLast; lv[12] += radEx0 * radEx0; lv[13] += radIn * radIn; this.lvlN++;
    this.radExSum = radEx0 + radEx1; // exhaust outlets only (tests: firing-order signatures)
    // ── sources → listener (as PhysicalEngine) ──
    const sEx0 = radEx0 + shell, sEx1 = radEx1 + shell;
    const sIn = (radIn + hiss) * this.mouthGain;
    const sEng = mech * ph.mechGain + st + sfx;
    const dl = this.dl, wI = this.dlW;
    dl[0][wI] = this.nEx > 1 ? sEx0 : sEx0 + sEx1; dl[1][wI] = this.nEx > 1 ? sEx1 : 0; dl[2][wI] = sIn; dl[3][wI] = sEng;
    let L = 0, R = 0;
    const la = this.lA;
    for (let s = 0; s < MC_NSRC; s++) {
      if (s === 1 && this.nEx < 2) continue;
      const buf = dl[s];
      for (let e = 0; e < 2; e++) {
        const idx = s * 2 + e;
        let pos = wI - this.lDel[idx]; if (pos < 0) pos += MC_DLEN;
        const i0 = pos | 0, fr = pos - i0, i1 = i0 + 1 === MC_DLEN ? 0 : i0 + 1;
        const x = buf[i0] + (buf[i1] - buf[i0]) * fr;
        this.lLp[idx] += la * (x - this.lLp[idx]);
        const sh = this.lShade[idx];
        const y = this.lGain[idx] * ((1 - sh) * x + sh * this.lLp[idx]);
        if (e === 0) L += y; else R += y;
      }
    }
    this.dlW = wI + 1 === MC_DLEN ? 0 : wI + 1;
    if (this.lOnboard) { L += sEng * 1.5; R += sEng * 1.5; }
    if (this.lHelmet) { L = this.helmL.run(L) + 0.25 * L; R = this.helmR.run(R) + 0.25 * R; }
    if (c.speed > 0.5) {
      const wg = 0.00045 * c.speed * c.speed * (this.lHelmet ? 1.6 : 0.4);
      L += wg * this.windL.run(nzT[(this.nzI = (this.nzI + 1) & MC_NZM)]); R += wg * this.windR.run(nzT[(this.nzI = (this.nzI + 1) & MC_NZM)]);
    }
    L *= this.lFade; R *= this.lFade;
    this.dcL += this.dcA * (L - this.dcL); this.dcR += this.dcA * (R - this.dcR);
    L -= this.dcL; R -= this.dcR;
    const pm = 0.5 * (L + R);
    this.splMs += pm * pm;
    this.aw1 = 0.9973 * this.aw1 + pm - this.aw1x; this.aw1x = pm;
    this.aw2 = 0.9860 * this.aw2 + this.aw1 - this.aw2x; this.aw2x = this.aw1;
    this.aw3 = 0.9081 * this.aw3 + this.aw2 - this.aw3x; this.aw3x = this.aw2;
    this.splA += this.aw3 * this.aw3 * 1.42; this.splN++;
    this.meanEx += sEx0 * sEx0; this.meanIn += sIn * sIn; this.meanMech += sEng * sEng;
    const G = MASTER_GAIN;
    this.oL = L * G; this.oR = R * G;
    const ap = Math.abs(this.oL) > Math.abs(this.oR) ? Math.abs(this.oL) : Math.abs(this.oR);
    if (ap > this.out.pmaxAbs) this.out.pmaxAbs = ap;
    if (ap >= 1) this.out.clip++;
    this.sampleIndex++; this.time += dt;
    for (let i = 0; i < NC; i++) this.cpOld[i] = this.cp[i];
    this.portPEx = this._portP; this.portPIn = this._finI0 + this._pmi0;
    this._mirror();
    if (this.vizOn) this._viz(degN, this.cp[0], this.cT[0], this.cV[0], this._mdEx0, this._mi0);
    return 0;
  }

  /** phase-cloned cylinder: replays its master's port flows / pressure at its own crank angle through its own ports */
  _clone(i, m, di, V, nzT) {
    void nzT;
    const X = this.exG, I = this.inG, bin = (di * 2) | 0, g = this.cGain[i];
    if (this.popBr[i] >= 0) X.popQ[this.popBr[i]] = 0;
    const md = this.tabMdEx[m][bin] * g, mi = this.tabMdIn[m][bin] * g;
    const pM = this.tabP[m][bin];
    this.cp[i] = MC_PATM + (pM - MC_PATM) * g; this.cT[i] = this.tabT[m][bin]; this.cV[i] = V;
    this.cmdExTot[i] = md; this.cmdIn[i] = mi; this.cmdExMean[i] = this.cmdExMean[m];
    let sh = 0; for (let q = 0; q < X.nP; q++) if (X.pCyl[q] === i) sh += X.pShare[q];
    for (let q = 0; q < X.nP; q++) {
      if (X.pCyl[q] !== i) continue;
      const s0 = X.b0[X.pBr[q]], mq = md * X.pShare[q] / Math.max(1e-9, sh);
      this.pmd[q] = mq;
      X.fin0[X.pBr[q]] = X.bo[s0] + X.Z[s0] * (mq / X.rho[s0]);
    }
    for (let q = 0; q < I.nP; q++) {
      if (I.pCyl[q] !== i) continue;
      const s0 = I.b0[I.pBr[q]];
      I.fin0[I.pBr[q]] = I.bo[s0] - I.Z[s0] * (mi / I.rho[s0]);
    }
  }

  _viz(deg, p, T, V, mdEx, mdIn) {
    const bin = deg | 0, cb = this.cycleBack, o = 16, X = this.exG, I = this.inG;
    if (bin !== this.vizBin) {
      this.vizBin = bin;
      cb[o + bin] = p; cb[o + 720 + bin] = mdEx; cb[o + 1440 + bin] = mdIn; cb[o + 2160 + bin] = this.portPEx; cb[o + 2880 + bin] = this.portPIn; cb[o + 3600 + bin] = T;
      if (this.strobeActive && bin >= this.strobeNextDeg) {
        const sb = this.strobe, stride = 8 + MC_NPTS * 2 + MC_NIPTS, base = 8 + this.strobeIdx * stride;
        sb[base] = deg; sb[base + 1] = p; sb[base + 2] = this.cLin[0]; sb[base + 3] = this.cLex[0]; sb[base + 4] = this.cxb[0]; sb[base + 5] = T; sb[base + 6] = V * 1e6; sb[base + 7] = this.sparkFlag;
        for (let pth = 0; pth < 2; pth++) { const r = pth < X.nR ? pth : 0; for (let kk = 0; kk < MC_NPTS; kk++) sb[base + 8 + pth * MC_NPTS + kk] = X.pAt(r, kk); }
        for (let kk = 0; kk < MC_NIPTS; kk++) sb[base + 8 + 2 * MC_NPTS + kk] = I.pAt(0, kk);
        this.strobeIdx++; this.strobeNextDeg += 6;
        if (this.strobeIdx >= MC_NSTROBE) { this.strobeActive = false; sb[0] = 3; sb[1] = MC_NSTROBE; sb[2] = MC_NPTS; sb[3] = MC_NIPTS; sb[4] = Math.min(2, X.nR); sb[5] = this.w * 60 / MC_TAU; this.strobeReady = true; }
      }
    }
    if (++this.frameCount >= this.frameEvery) {
      this.frameCount = 0;
      const f = this.frame, st = this.stats;
      f[0] = 1; f[1] = this.time; f[2] = (this.th % (4 * Math.PI) + 4 * Math.PI) % (4 * Math.PI); f[3] = Math.floor(this.th / (4 * Math.PI));
      f[4] = this.w; f[5] = p; f[6] = T; f[7] = V; f[8] = this.cxb[0]; f[9] = this.cLin[0]; f[10] = this.cLex[0]; f[11] = mdIn; f[12] = mdEx;
      f[13] = this.portPEx; f[14] = this.portPIn; f[15] = this.cTp[0]; f[16] = st.imep; f[17] = st.pmax; f[18] = st.thpmax; f[19] = st.xr; f[20] = st.ve;
      f[21] = this.wMean * 60 / MC_TAU; f[22] = st.torque;
      const ms = this.splMs / Math.max(1, this.splN), ma = this.splA / Math.max(1, this.splN);
      f[23] = 10 * Math.log10(ms + 1e-12) + 93.98; f[24] = 10 * Math.log10(ma + 1e-12) + 93.98;
      this.splMs = 0; this.splA = 0; this.splN = 0;
      f[25] = this.flags; this.flags &= 3;
      f[26] = this.starterOn ? 1 : this.kickT >= 0 ? 2 : 0; f[27] = this.thrEff; f[28] = this.abyp * 1e6; f[29] = st.power / 1000;
      f[30] = this.out.pmaxAbs; this.out.pmaxAbs = 0; f[31] = Math.min(2, X.nR); f[32] = st.afterfires; f[33] = this.fadeNew; f[34] = this.sparkFlag;
      f[35] = this.decomp; f[36] = this.limitCut ? 1 : 0; f[37] = this.stopped ? 1 : 0; f[38] = this.cFpipe[0] * 1e6; f[39] = st.misfire;
      const nEx = this.meanEx, nIn = this.meanIn, nM = this.meanMech, tot = nEx + nIn + nM + 1e-20;
      f[40] = nEx / tot; f[41] = nIn / tot; f[42] = nM / tot; this.meanEx = this.meanIn = this.meanMech = 0;
      f[43] = this.mode === 'free' ? 1 : 0; f[44] = this.c.rpm;
      // multi-cylinder extras (46…63 are free in the frame layout): count, tier, per-cylinder pressure and last IMEP
      f[46] = this.nCyl; f[47] = QUALITY.indexOf(this.quality);
      for (let k = 0; k < 6; k++) { f[48 + k] = k < this.nCyl ? this.cp[k] : 0; f[54 + k] = k < this.nCyl ? this.cImep[k] : 0; }
      const o2 = 64;
      for (let pth = 0; pth < 2; pth++) { const r = pth < X.nR ? pth : 0; for (let kk = 0; kk < MC_NPTS; kk++) f[o2 + pth * MC_NPTS + kk] = X.pAt(r, kk); }
      for (let kk = 0; kk < MC_NIPTS; kk++) f[o2 + 2 * MC_NPTS + kk] = I.pAt(0, kk);
      this.frameReady = true;
    }
  }

  describe() {
    const V = new Float32Array(720), Li = new Float32Array(720), Le = new Float32Array(720);
    for (let d = 0; d < 720; d++) { V[d] = this.Vt[d * 2]; Li[d] = this.LinT[d * 2]; Le[d] = this.LexT[d * 2]; }
    const X = this.exG;
    return {
      nPts: MC_NPTS, nIPts: MC_NIPTS, nStrobe: MC_NSTROBE,
      Vd: this.Vd, Vc: this.Vc, bore: this.B, stroke: this.S, rod: this.E.rod / 1000,
      V, liftIn: Li, liftEx: Le,
      exEvents: { evo: this.exEv.open0, evc: this.exEv.close0, ivo: this.inEv.open0, ivc: this.inEv.close0 },
      timing1mm: this.E.timing, advance: this.E.advance,
      exhaust: [X.routeInfo(0), X.nR > 1 ? X.routeInfo(1) : null],
      intake: this.inG.routeInfo(0), nEx: Math.min(2, X.nR),
      exMeta: this.exMeta, inMeta: this.inMeta, listener: this.listener,
      cylinders: this.nCyl, firing: Array.from(this.cphi.subarray(0, this.nCyl)), quality: this.quality, graph: true,
      network: { segments: X.nS, branches: X.nB, nodes: X.nN, ports: X.nP, outlets: X.nO, intakeSegments: this.inG.nS },
    };
  }
}

/** true if this config needs the multi-cylinder engine (else the untouched single-cylinder PhysicalEngine runs) */
export function needsMulti(cfg) {
  return !!(cfg && ((cfg.engine && (cfg.engine.cylinders | 0) > 1) || (cfg.exhaust && cfg.exhaust.graph) || (cfg.intake && cfg.intake.graph)));
}
/** factory used by the worklet, index.js and the offline tools */
export function createEngine(fs, seed, cfg) {
  if (isTwoStroke(cfg)) return new TwoStrokeEngine(fs, seed);
  return needsMulti(cfg) ? new MultiEngine(fs, seed) : new PhysicalEngine(fs, seed);
}
export function engineMatches(eng, cfg) {
  if (!eng) return false;
  if (isTwoStroke(cfg)) return !!eng.isTwoStroke;
  return !eng.isTwoStroke && !!eng.isMulti === needsMulti(cfg);
}
