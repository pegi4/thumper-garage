// ─────────────────────────────────────────────────────────────────────────────
// Physical TWO-STROKE single (piston-port / reed / rotary-disc, crankcase-scavenged): research/tomos/sounds/
// TWO-STROKE-DESIGN.md. Shares with the four-stroke model (model.js) the listener, the mechanical modal banks, the noise
// table, the Saint-Venant tables, the afterfire / jet-noise / hiss models and MASTER_GAIN; with the multi-cylinder engine
// (multicyl.js) the branching waveguide graph `Net`, which runs the 24–50-segment expansion chambers (a Chain has 16).
//
// Three control volumes, one 360° cycle:
//   cylinder  (p, T, m, mb)    ← transfer ports (crankcase → cylinder, implicit two-volume orifice), → exhaust port (Newton
//                                on the pipe's port pressure), Wiebe burn, Woschni wall heat, blow-by to the crankcase
//   crankcase (pc, Tc, mc, mbc) ← intake (piston-port skirt edge, reed petal ODE in series with the window, or a rotary disc;
//                                Newton on the intake pipe's port pressure), primary compression V_cc(θ) = V_cc0 − A_p·x(θ)
//   pipes     exhaust graph (stock baffled silencer or expansion chamber: header, diffuser, belly, reflector, stinger,
//             silencer) and intake graph (manifold, carb slide, intake silencer box)
// Scavenging: the purity of the exhaust out-flow is (1 − σ)·π^n + σ·χ·π_cc (displacement exponent n, short-circuit σ);
// gas pushed back by the chamber's plugging pulse carries the purity last pushed out (header purity store). The trapped
// burned fraction x_r = mb/m at the spark drives burn rate, cycle-to-cycle variation and the 2T misfire rule; a misfired
// charge stays fresh in the cylinder, so the next cycle has a low x_r and fires hard: the period-2 "4-stroking" at light
// load EMERGES (nothing scripts it). Knock: Livengood-Wu integral on the end gas → rapid end-gas burn + the cylinder's
// (1,0) cavity mode into the structure. Sub-steps ×2 above 9000 rpm, ×3 above 14,000 (cylinder, crankcase, reed, port
// Newtons; the waveguides hold their boundary values over the sub-steps).
//
// Engine def (bikes.js, `type: '2T'`): bore, stroke, rod, cr, crankcase {ccr}, ports {ex, tr, in}, scav {ns, sc},
// ign {type:'magneto'|'cdi', mmBTDC | deg, curve}, misfire {xr0, kr, lamRich, lamLean, kRich, kLean, magLowRpm}, knock {on},
// carb {type, boreMm}, fan {blades}, cal {…}. Every [EST] field is tagged in bikes.js.
//
// Pure JS. The blob worklet fallback (index.js) concatenates model.js + multicyl.js + this file into one scope: every
// top-level name here is prefixed (T2_ / t2) so nothing collides.
// ─────────────────────────────────────────────────────────────────────────────
import { PhysicalEngine, MODEL_INTERNALS, MASTER_GAIN, BLOWBY_AREA } from './model.js';
import { Net, pathsToNet, intakeToNet } from './multicyl.js';

const T2I = MODEL_INTERNALS;
const T2_TAU = Math.PI * 2, T2_DEG = Math.PI / 180, T2_R2D = 180 / Math.PI;
const T2_PATM = 101325, T2_RG = 287, T2_TAMB = 293, T2_LHV = 44e6, T2_AFRST = 14.6, T2_RHOAIR = 1.2;
const T2_NZM = (1 << 18) - 1, T2_CTRL = T2I.CTRL, T2_NPTS = T2I.NPTS, T2_NIPTS = T2I.NIPTS, T2_NSTROBE = T2I.NSTROBE, T2_NSRC = T2I.NSRC, T2_DLEN = T2I.DLEN;
const T2_NT = 1441;              // 360° at 0.25°
const T2_RES = 4;                // table entries per degree
const t2Clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// orifice flow into T2_OF[0] (a double returned from a non-inlined call is boxed: same pattern as model.js ofl)
const T2_OF = new Float64Array(1);
function t2Ofl(CdA, p1, T1, p2, T2, gw) {
  let sgn = 1, pu = p1, Tu = T1, pr = p2 / p1;
  if (p1 < p2) { sgn = -1; pu = p2; Tu = T2; pr = p1 / p2; }
  const LO = T2I.PSI_LO, HI = T2I.PSI_HI, x = pr * T2I.PSI_N, i = x | 0, f = x - i;
  const a = LO[i] + (LO[i + 1] - LO[i]) * f, b = HI[i] + (HI[i + 1] - HI[i]) * f;
  T2_OF[0] = sgn * CdA * pu / Math.sqrt(T2_RG * Tu) * (a + (b - a) * gw);
}

/**
 * Exhaust read() of the 2T pipes (installed on the engine's exhaust Net instances; the intake and every other engine keep
 * multicyl.js Net.read). Identical to Net.read's finite-amplitude branch plus WEAK-SHOCK DISSIPATION (two-stroke-fixes,
 * 2026-12-17): a COMPRESSION of local amplitude p' > 0 loses the fraction κ·p'/p_atm of its AC part per metre of travel,
 * broadband (the steepened front keeps its shape and its harmonics; only its strength decays). Rarefactions spread instead
 * of steepening, never form a shock and are not dissipated (the diffuser's suction wave keeps its full strength). A weak shock / sawtooth of relative
 * amplitude ε decays at dε/dx ≈ −β·k·ε²/(πγ) (β = (γ+1)/2, k = the pulse's wavenumber): for the 1–2 ms 2T blow-down
 * pulse (k ≈ 4–7 /m in 850 K gas) that is κ ≈ 1.1–2.0 /m per unit p'/p_atm [D, order of magnitude] → net.shockLoss.
 * Without it the steepening (shock: 1) in the long, nearly loss-free stock header made the pipe's lowest mode a hardening
 * resonance with a JUMP: the stock A35 sweep stepped +3.5 dB (+8 dB above 2.5 kHz) within 0.1 s at 5550 rpm and fell
 * back at 6000 (sound-review r2 #15); the APN 6 stock +3.8 dB at 7100. With κ 1.5 /m the onset is continuous (A35
 * sweep ≤ 1.1 dB per 0.1 s, the 5474 → 5536 step +2.8 → +0.9 dB; APN 6 ≤ 0.5 dB). Cost: the D7 on-pipe charging
 * efficiency 0.56 → 0.52 (still × 1.41 over the off-pipe dip), WOT 4.2 → 3.9 kW at 11,500 (was already short of the
 * factory 7 kW). Linear pipes (nl 0) or κ 0 run the house read() unchanged.
 */
function t2ShockRead() {
  const kap = this.kShock;
  if (this.nl === 0 || !(kap > 0)) { Net.prototype.read.call(this); return; }
  const w = this.w, lf = this.lf, lb = this.lb, nS = this.nS, nl = this.nl;
  const Na = this.N, la = this.la, lk = this.lk, lg = this.lg, lpF = this.lpF, lpB = this.lpB, dcF = this.dcF, dcB = this.dcB, fo = this.fo, bo = this.bo, ad = this.dcA;
  const lOff = this.lOff, lMask = this.lMask, lCap = this.lCap, nlK = this.nlK, nlF = this.nlF, nlB = this.nlB, nfE = this.nfE, nbE = this.nbE, Lseg = this.L;
  const kP = kap / T2_PATM;
  for (let i = 0; i < nS; i++) {
    const off = lOff[i], cap = lCap[i], wl = w & lMask[i];
    const kq = nlK[i] * nl, N0 = Na[i];
    let nf = N0 / (1 + kq * nlF[i]), nb = N0 / (1 + kq * nlB[i]);
    if (nf > nfE[i] + 0.95) nf = nfE[i] + 0.95; if (nb > nbE[i] + 0.95) nb = nbE[i] + 0.95;
    nf = t2Clamp(nf, 1, cap - 4); nb = t2Clamp(nb, 1, cap - 4);
    nfE[i] = nf; nbE[i] = nb;
    let pf = wl - nf; if (pf < 0) pf += cap; let pb = wl - nb; if (pb < 0) pb += cap;
    const f0 = pf | 0, ff = pf - f0, f1 = f0 + 1 === cap ? 0 : f0 + 1, b0 = pb | 0, bfr = pb - b0, b1 = b0 + 1 === cap ? 0 : b0 + 1;
    const xf = lf[off + f0] + (lf[off + f1] - lf[off + f0]) * ff, xb = lb[off + b0] + (lb[off + b1] - lb[off + b0]) * bfr;
    nlF[i] = t2Clamp(xf - dcF[i], -0.6 / kq, 4 / kq); nlB[i] = t2Clamp(xb - dcB[i], -0.6 / kq, 4 / kq);
    const a = la[i], k = lk[i], g = lg[i];
    lpF[i] += a * (xf - lpF[i]); lpB[i] += a * (xb - lpB[i]);
    const dF = dcF[i] + ad * (xf - dcF[i]), dB = dcB[i] + ad * (xb - dcB[i]);
    dcF[i] = dF; dcB[i] = dB;
    const yf = (1 - k) * xf + k * lpF[i], yb = (1 - k) * xb + k * lpB[i];
    const kl = kP * Lseg[i], af = xf - dF, ab = xb - dB;
    const sf = 1 - kl * (af > 0 ? af : 0), sb = 1 - kl * (ab > 0 ? ab : 0);
    fo[i] = dF + g * (sf > 0.2 ? sf : 0.2) * (yf - dF);
    bo[i] = dB + g * (sb > 0.2 ? sb : 0.2) * (yb - dB);
  }
}

/** slider-crank piston travel from TDC (m) */
function t2x(thDeg, r, l) { const t = thDeg * T2_DEG, s = Math.sin(t); return r * (1 - Math.cos(t)) + l - Math.sqrt(l * l - r * r * s * s); }

/**
 * Port geometry of a 2T engine def (allocates; used by the engine, the lab and the tests). Angles ATDC in 0…360.
 * A port of duration D (piston-controlled, symmetric about BDC) opens at 180 − D/2: its roof is at the timing height
 * h = S − x(180 − D/2) above BDC (TWO-STROKE-DESIGN §4). The open height is clamped to the window height.
 */
export function twoStrokeGeometry(e) {
  const S = e.stroke / 1000, r = S / 2, l = e.rod / 1000, B = e.bore / 1000;
  const Ap = Math.PI / 4 * B * B, Vd = Ap * S, Vc = Vd / (e.cr - 1);
  const P = e.ports || {}, ex = P.ex || {}, tr = P.tr || {}, inn = P.in || {};
  const exDur = ex.dur || 135, trDur = tr.dur || 94;
  const exOpen = 180 - exDur / 2, trOpen = 180 - trDur / 2;
  const hEx = S - t2x(exOpen, r, l), hTr = S - t2x(trOpen, r, l);
  const inType = inn.type || 'piston';
  const inDur = inn.dur || 130;
  // piston-port intake: the skirt uncovers the port while the piston is above x(θ_IO), θ_IO = −dur/2 (symmetric about TDC)
  // rotary disc: the cut-out angles (io / ic, ° ATDC) instead of the skirt
  const inOpen = inType === 'disc' ? (inn.io != null ? inn.io : 225) : 360 - inDur / 2, inClose = inType === 'disc' ? (inn.ic != null ? inn.ic : 65) : inDur / 2;
  const hIn = t2x(inDur / 2, r, l);
  const ccr = (e.crankcase && e.crankcase.ccr) || 1.3;
  const Vcc0 = ccr * Vd / (ccr - 1);
  const ign = e.ign || {};
  const advDeg = ign.deg != null ? ign.deg : ign.mmBTDC != null ? twoStrokeMmToDeg(ign.mmBTDC, r, l) : 18;
  return {
    S, r, l, B, Ap, Vd, Vc, Vcc0, ccr,
    exOpen, exClose: 360 - exOpen, trOpen, trClose: 360 - trOpen, hEx, hTr, hIn, inOpen, inClose, inType, inDur,
    exWin: (ex.height || hEx * 1000) / 1000, trWin: (tr.height || hTr * 1000) / 1000, inWin: (inn.height || hIn * 1000) / 1000,
    blowdown: (exDur - trDur) / 2, advDeg,
  };
}
/** ignition timing in mm BTDC → crank degrees (TWO-STROKE-DESIGN §7.2), rod-exact */
export function twoStrokeMmToDeg(mm, r, l) {
  const target = mm / 1000; let lo = 0, hi = 90;
  for (let i = 0; i < 50; i++) { const mid = 0.5 * (lo + hi); if (t2x(mid, r, l) < target) lo = mid; else hi = mid; }
  return 0.5 * (lo + hi);
}
/** firing events per 720° (the Engine Lab draws 720° cycles) */
export const TWO_STROKE_FIRINGS_PER_720 = 2;

export class TwoStrokeEngine extends PhysicalEngine {
  constructor(fs = 48000, seed = 0xC0FFEE) {
    super(fs, seed);
    this.isTwoStroke = true; this.kind = '2T';
    this.exG = new Net(); this.exGOld = new Net(); this.exGNext = new Net(); this.inG = new Net();
    // exhaust pipes: weak-shock dissipation (t2ShockRead; κ per net from spec.shockLoss at configure)
    for (const X of [this.exG, this.exGOld, this.exGNext]) { X.read = t2ShockRead; X.kShock = 0; }
    this.nExOldG = 0; this.nExNextG = 0;
    // port-gas temperature / flow for Net.temps(); seeded hot so the first updateGas(true) (configure → setExhaust)
    // snaps the pipe to sane delays (a 0 K port made c → 0 and the delay outgrew the segment's line → NaN)
    this.cT1 = new Float64Array(1); this.cMd1 = new Float64Array(1); this.cT1[0] = 700; this.cMd1[0] = 0.002;
    this.knockB = new T2I.Modal(2); this.shellB = new T2I.Modal(6); this.nShell = 0;
    this.fanBP = new T2I.Biquad(); this.ringHP = new T2I.Biquad();
    this.wBins2 = new Float64Array(360);
    this.stats.knocks = 0; this.stats.dr = 0; this.stats.te = 0; this.stats.se = 0; this.stats.ce = 0; this.stats.pccMax = 0; this.stats.pccMin = 0;
    this.quality = 'high';
  }

  // ── configuration ──────────────────────────────────────────────────────────
  configure(cfg) {
    const e = cfg.engine, fs = this.fs, G = twoStrokeGeometry(e);
    this.E = e; this.autoGear = -1; this.geo2 = G;
    this.B = G.B; this.S = G.S; this.r = G.r; this.lam = G.r / G.l; this.Ap = G.Ap; this.Vd = G.Vd; this.Vc = G.Vc; this.Vcc0 = G.Vcc0;
    const N = T2_NT, r = G.r, l = G.l;
    const P = e.ports || {}, ex = P.ex || {}, tr = P.tr || {}, inn = P.in || {};
    this.Vt = new Float64Array(N + 1); this.dVt = new Float64Array(N + 1); this.accT = new Float64Array(N + 1); this.slapT = new Float64Array(N + 1);
    this.AexT = new Float64Array(N + 1); this.AtrT = new Float64Array(N + 1); this.AinT = new Float64Array(N + 1);
    this.yExT = new Float32Array(N + 1); this.yTrT = new Float32Array(N + 1); this.yInT = new Float32Array(N + 1);
    const xEO = t2x(G.exOpen, r, l), xTO = t2x(G.trOpen, r, l), exW = (ex.width || 24) / 1000, trW = (tr.width || 24) / 1000, inW = (inn.width || 26) / 1000;
    const exC = ex.corner || 0.95, trC = tr.corner || 0.95, inC = inn.corner || 0.95;
    // rotary disc: trapezoid between the cut-out angles (15° ramps; TWO-STROKE-DESIGN §5.3)
    const disc = G.inType === 'disc', dIO = inn.io != null ? inn.io : 225, dIC = inn.ic != null ? inn.ic : 65;
    for (let i = 0; i <= N; i++) {
      const thd = i / T2_RES, th = thd * T2_DEG, s = Math.sin(th), c = Math.cos(th);
      const root = Math.sqrt(l * l - r * r * s * s), x = r * (1 - c) + l - root;
      this.Vt[i] = this.Vc + this.Ap * x;
      this.dVt[i] = this.Ap * r * s * (1 + r * c / root);
      this.accT[i] = r * (c + this.lam * Math.cos(2 * th));
      this.slapT[i] = this.lam * s / Math.sqrt(1 - this.lam * this.lam * s * s);
      const yE = t2Clamp(x - xEO, 0, G.exWin), yT = t2Clamp(x - xTO, 0, G.trWin);
      this.yExT[i] = yE * 1000; this.yTrT[i] = yT * 1000;
      this.AexT[i] = exW * yE * exC; this.AtrT[i] = trW * yT * trC;
      let yI = 0;
      if (disc) {
        let a = thd - dIO; if (a < 0) a += 360; const span = (dIC + 360 - dIO) % 360;
        yI = a < span ? G.inWin * Math.min(1, a / 15, (span - a) / 15) : 0;
      } else yI = t2Clamp(G.hIn - x, 0, G.inWin);
      this.yInT[i] = yI * 1000; this.AinT[i] = inW * yI * inC;
    }
    this.cdEx = ex.cd || 0.72; this.cdTr = tr.cd || 0.68; this.cdIn = inn.cd || 0.7;
    // A35 skirt windows (WM-A35 fig. 20 [F]: 2 slots 13 × 7 mm, R3.5): a path through the piston that keeps the reed connected
    const win = inn.window; this.Awin = win ? (win.n || 2) * (win.h || 13) * (win.w || 7) * 1e-6 * 0.9 : 0;
    this.inType = G.inType; this.reedOn = G.inType === 'reed' || G.inType === 'reed+piston';
    const rd = inn.reed || {};
    this.reedW = T2_TAU * (rd.fn || 600); this.reedZ = rd.zeta || 0.1; this.reedStop = (rd.stop || 7) / 1000;
    this.reedCmp = this.reedStop / (rd.dpFull || 28000);       // m per Pa (static lift at dpFull = stop) [EST]
    this.reedPre = rd.preload || 400;                         // Pa to unseat [EST]
    this.reedPer = (rd.petals || 2) * ((rd.w || 26) + (rd.l || 20)) / 1000; // effective free perimeter (tip + one side) [EST]
    this.reedAmax = rd.area || (rd.petals || 2) * (rd.w || 26) * (rd.l || 20) * 1e-6 * 0.6;
    // transfer duct (§3): lumped inertance is folded into a first-order flow lag τ = L_tr / (u + 0.1 c) [EST]
    this.trDuctL = tr.ductL || 0.06;
    // scavenging (§6)
    const sc = e.scav || {}; this.scN = sc.ns || 2.0; this.scS = sc.sc != null ? sc.sc : 0.15;
    // ignition (§7.2): magneto = fixed advance; CDI = rpm curve
    const ig = e.ign || {}; this.ignType = ig.type || 'magneto'; this.advFix = G.advDeg;
    this.advCurve = Array.isArray(ig.curve) ? ig.curve : null;
    this.adv = this.advCurve || [[0, G.advDeg], [30000, G.advDeg]];
    // misfire (§7.3)
    const mf = e.misfire || {};
    this.mfXr0 = mf.xr0 != null ? mf.xr0 : 0.55; this.mfKr = mf.kr != null ? mf.kr : 2.5; this.mfLamR = mf.lamRich || 0.75; this.mfLamL = mf.lamLean || 1.35;
    this.mfKrich = mf.kRich != null ? mf.kRich : 3; this.mfKlean = mf.kLean != null ? mf.kLean : 2; this.mfMag = mf.magLowRpm || 600;
    // knock (§7.4): Livengood-Wu with the Douaud-Eyzat delay; (1,0) cavity mode f = 1.841·c_b/(π B), c_b ≈ 950 m/s
    const kn = e.knock || {}; this.knockON = kn.on || 95; this.knockOn = kn.enabled !== false;
    this.knockOnK = Math.pow(this.knockON / 100, 3.402) * 17.68e-3;
    const cb = kn.cb || 950, km = kn.modes || [1.841, 3.054];
    for (let i = 0; i < 2; i++) { const f = km[i] * cb / (Math.PI * this.B); this.knockB.set(i, fs, Math.min(f, fs * 0.45), 0.0007, f < fs * 0.45 ? 1 - 0.4 * i : 0); }
    this.J = e.J; this.mRec = e.mRec;
    this.Twall = e.cooling === 'liquid' ? 420 : 470;
    this.coolRing = e.cooling === 'liquid' ? 0.35 : 1.0;
    const ec = e.cal || {};
    this.eta = ec.eta || 0.86; this.burnRef = ec.burnDeg || 50; this.abyp0 = ec.abyp || 2e-6;
    this.ccvCal = ec.ccv > 0 ? ec.ccv : 1; this.xrOff = ec.xrOff != null ? ec.xrOff : 0.2;
    this.fmep0 = ec.fmep0 != null ? ec.fmep0 : 0.5; this.fmepA = ec.fmepA != null ? ec.fmepA : 0.03; this.fmepB = ec.fmepB != null ? ec.fmepB : 0.0016;
    this.scHC = ec.scHC != null ? ec.scHC : 0.5;        // fraction of the short-circuited fresh charge that pockets as ignitable HC [EST]
    // …after a cycle that FIRED the short-circuit mixes into ≈ 1300 K blow-down gas: diluted far below the flammability limit
    // (it oxidises slowly, no pocket), so only a small part stays ignitable. Without this a stock engine popped all through a
    // hot full-throttle sweep (≈ 4 pops/s above 7000 rpm, Tport > 940 K), which no stock Tomos does. CAL (sweep: 0 pops at
    // WOT on the stock can; overrun pops after misfires unchanged in kind) [EST 0.05–0.15]
    this.scHCf = ec.scHCfired != null ? ec.scHCfired : 0.08;
    this.tPortK = ec.tPortK || 1;
    this.mechK = (ec.noiseBoreRef > 0 ? Math.pow(e.bore / ec.noiseBoreRef, 2.5) : 1) * (ec.mechGain > 0 ? ec.mechGain : 1);
    this.whineK = ec.whineGain != null ? ec.whineGain : 0.3;
    this.portTick = ec.portTick != null ? ec.portTick : 0.02;
    this.kickTq = ec.kickTorque || 22;
    this.fanBlades = (e.fan && e.fan.blades) || 0; this.fanK = (e.fan && e.fan.gain) || 0.02;
    this.afr0 = ec.afr || 12.8;                          // premix slide carb, WOT [EST]
    this.idleRpm = e.idle; this.limiterRpm = e.limiter;
    this.carbType = e.carb.type === 'cv' ? 'cv' : 'slide'; this.carbA = Math.PI / 4 * (e.carb.boreMm / 1000) ** 2; this.pump = false;
    this.primaryTeeth = (e.primaryTeeth && e.primaryTeeth[0]) || 20; this.primaryRatio = e.primaryRatio || 3;
    this.lashIn = 0; this.lashEx = 0;
    this.starterKind = e.starter === 'electric' ? 'electric' : 'kick';
    this.torquePeak = e.torquePeak || 4;
    this.autoDrive = !!(e.drive && e.drive.type === 'auto2');
    this._configureAuto(e);
    this.mdRef = 0.01 * this.Vd / 6.44e-4;
    this.ivcDeg = G.inClose; this.evoDeg = G.exOpen;
    // event angles for the visualiser (4T field names, port angles)
    this.exEv = { open0: G.exOpen, close0: G.exClose, slope: 0 }; this.inEv = { open0: G.inOpen, close0: G.inClose, slope: 0 };
    const Pp = e.pos;
    this.srcPos[0] = Pp.outlet.slice(); this.srcPos[1] = (Pp.outletB || Pp.outlet).slice(); this.srcPos[2] = Pp.intake.slice(); this.srcPos[3] = Pp.engine.slice();
    // crankcase modes of a moped [CAL, two-stroke-fixes 2026-12]: model.js scales the block bank (430–4900 Hz) by 100 mm /
    // bore, as a 4T single's case grows with its bore. A moped case carries the clutch(es), gearbox and magneto and is not
    // 2.6× smaller than a 100 mm single's: at 38 mm the bank sat at 1.1–12.9 kHz, 0.2–1 kHz came from the (low-passed)
    // stock exhaust alone and the stock models were 6–13 dB short at 0.5–1 kHz against both moped recordings (fs-699628
    // old Tomos 5310 rpm, fs-488695 Simson 3660). 2T engines scale by √(100 / bore) (38 mm: ×1.62 → 0.7–7.9 kHz): the
    // bank is configured for a case bore of √(100 mm · bore) (as multicyl.js cal.mech.caseBore). Result (side listener,
    // tilt re 60–200 Hz, 0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 kHz): A35 5300 WOT [−2.3, +2.7, +1.4, −5.7, −9.7] vs fs-699628
    // [+0.3, +5.5, +3.1, −3.7, −6.0] (was 0.5–1 kHz −6.4 rear −7.3); centroid 964 vs 1045 Hz.
    { const E0 = this.E; if (E0.bore < 100) this.E = { ...E0, bore: Math.sqrt(100 * E0.bore) }; this._configureMech(); this.E = E0; }
    this.fanBP.bp(fs, 1200, 0.8); this.ringHP.hp(fs, 2500, 0.7);
    this.setExhaust(cfg.exhaust, true);
    this.setIntake(cfg.intake);
    this.setListener(cfg.listener || this.listener);
    this._reset2();
    this.ready = true;
  }
  setQuality(q) { this.quality = q === 'low' || q === 'verylow' ? q : 'high'; }

  // ── two-speed centrifugal automatic (A3 / A35 / A55; TWO-STROKE-DESIGN §11.2) on a rolling road ─────────────────
  // Active in 'free' mode with gear ≥ 1 ("D"): the engine then drives its own vehicle (bike + rider on the rollers) through
  // two centrifugal shoe clutches instead of the host's loadTorque / extraInertia (Engine Lab, offline 'roll' scenario).
  //   clutch 1: shoes on the crank, capacity T₁ = k₁·max(0, ω² − ω₁²) (shoe centrifugal force minus spring preload) →
  //             1st gear through a self-locking roller (freewheel: drive only; WM-A35 p.25 [F])
  //   clutch 2: shoes on the countershaft (speed ∝ road speed), capacity T₂ = k₂·max(0, v² − v₂²) → 2nd gear, both ways
  //   torque through a slipping clutch = capacity·tanh(slip/ε) (regularised Coulomb friction; locks when the capacity
  //   exceeds what the vehicle needs, slips at the "stall speed" otherwise). Shoe judder near the engagement point: the
  //   friction coefficient dithers with low-passed noise while the shoes slip lightly loaded [EST]; slip power rubs the
  //   clutch drum (modal bank) [EST].
  // Ratios [F] WM-A35 p.5 (21.502 / 13.631 overall incl. chain); every clutch / vehicle number is EST (drive block in bikes.js).
  _configureAuto(e) {
    const dr = e.drive || {}, fd = e.finalDrive, chain = fd && fd.front ? fd.rear / fd.front : (typeof fd === 'number' ? fd : 1);
    const rat = e.ratios && e.ratios.length >= 2 ? e.ratios : [25.4117, 16.1189], prim = e.primaryRatio || 1;
    this.adR1 = rat[0] * chain * prim; this.adR2 = rat[1] * chain * prim;
    this.adRw = (dr.rollout || 1.62) / T2_TAU;
    this.adM = dr.mass || 125; this.adCdA = dr.cdA || 0.45; this.adCrr = dr.crr || 0.018; this.adEta = dr.eta || 0.88;
    const c1 = dr.c1 || {}, c2 = dr.c2 || {};
    const w1on = (c1.on || 1900) * T2_TAU / 60, w1full = (c1.full || 4300) * T2_TAU / 60;
    this.adW1on2 = w1on * w1on; this.adK1 = (c1.T || 3.4) / Math.max(1, w1full * w1full - w1on * w1on);
    const v2on = (c2.onKmh || 16) / 3.6, v2full = (c2.fullKmh || 20) / 3.6;
    this.adV2on2 = v2on * v2on; this.adK2 = (c2.T || 4.0) / Math.max(0.1, v2full * v2full - v2on * v2on);
    // clutch 2 sits on the countershaft: its speed per road speed scales with the chain ratio (the c2 numbers are for the
    // factory sprockets e.specs.finalDrive; a 26/33 snor set spins it 1.5× faster → 2nd bites at a lower road speed)
    const fs0 = e.specs && e.specs.finalDrive, chain0 = fs0 && fs0.front ? fs0.rear / fs0.front : chain;
    this.adCs = chain / chain0;
    this.adCap = 30; this.adEps = 3; this.adJud = dr.judder != null ? dr.judder : 0.3; this.adRub = dr.rub != null ? dr.rub : 1;
    this.adGrade = 0; this.adBrake = 0;
  }
  /** one sample of the automatic driveline: returns the load torque on the crank; integrates the road speed */
  _autoStep(w, dt, nz) {
    const v = this.adV, rw = this.adRw;
    const w1 = v * this.adR1 / rw, w2 = v * this.adR2 / rw;
    let cap1 = this.adK1 * (w * w - this.adW1on2); cap1 = cap1 > 0 ? (cap1 < this.adCap ? cap1 : this.adCap) : 0;
    const vc = v * this.adCs;
    let cap2 = this.adK2 * (vc * vc - this.adV2on2); cap2 = cap2 > 0 ? (cap2 < this.adCap ? cap2 : this.adCap) : 0;
    const s1 = w - w1, s2 = w - w2, eps = this.adEps;
    // judder: strongest while a clutch slips with little capacity (shoes just touching), fades once it bites hard
    this.adJn += (nz - this.adJn) * 0.0035;                     // ≈ 27 Hz low-passed noise at 48 kHz
    const j1 = cap1 > 0 && s1 > eps ? 1 + this.adJud * 6 * this.adJn * Math.exp(-cap1 / 2.5) : 1;
    const j2 = cap2 > 0 && Math.abs(s2) > eps ? 1 + this.adJud * 6 * this.adJn * Math.exp(-cap2 / 3) : 1;
    const T1 = s1 > 0 ? cap1 * j1 * Math.tanh(s1 / eps) : 0;      // freewheel: 1st only drives
    const T2 = cap2 * j2 * Math.tanh(s2 / eps);
    const Fw = (T1 * this.adR1 + T2 * this.adR2) * (T1 * this.adR1 + T2 * this.adR2 > 0 ? this.adEta : 1) / rw;
    const m = this.adM, g = 9.81;
    const Fr0 = this.adCrr * m * g + this.adBrake;
    const Fr = (v > 0.02 ? Fr0 : Math.min(Fr0, Math.max(0, Fw))) + 0.6 * this.adCdA * v * v + m * g * this.adGrade;
    let vN = v + (Fw - Fr) / (m + 0.2 / (rw * rw)) * dt;        // + both wheels' rotation, ≈ 0.2 kg·m² [EST]
    if (vN < 0) vN = 0;
    this.adV = vN; this.adT1 = T1; this.adT2 = T2; this.adS1 = s1; this.adS2 = s2; this.adC1 = cap1; this.adC2 = cap2;
    // drum rub: slip power (W) → clutch drum modes
    const P = (T1 > 0 ? T1 * s1 : 0) + Math.abs(T2 * s2);
    if (P > 0.5) this.excClutch += this.adRub * 2.2e-4 * Math.sqrt(P) * nz;
    return T1 + T2;
  }

  setExhaust(exCfg, instant) {
    const fs = this.fs, net = pathsToNet(exCfg);
    if (!instant && this.ready && this.exG.ready) {
      if (this.nExOldG > 0) { this.nExOldG = 0; this.fadeOld = 0; this.fadeNew = 1; }
      this.exGNext.configure(net, fs, T2_NPTS, true); this.exGNext.nl = this._nlFor(net); this.exGNext.kShock = t2Clamp(+net.shockLoss || 0, 0, 10);
      this.exGNext.temps(this.cT1, this.cMd1); this.exGNext.updateGas(true);
      this.nExNextG = 1; this.nextNet = net; this.nextMeta = net.meta || {}; this.nextT = 0.2; this.mdNext = this.mdExP;
      return;
    }
    this.nExOldG = 0; this.fadeOld = 0; this.fadeNew = 1; this.nExNextG = 0;
    this.exG.configure(net, fs, T2_NPTS, true); this.exG.nl = this._nlFor(net); this.exG.kShock = t2Clamp(+net.shockLoss || 0, 0, 10);
    this.exNet = net; this.exMeta = net.meta || {}; this.slotDiscs = 0;
    this.exG.temps(this.cT1, this.cMd1); this.exG.updateGas(true);
    this._afterNet();
    this.mdExP = 0;
  }
  _nlFor(net) { return t2Clamp(Math.max(this.phys.shock || 0, net.shock || 0), 0, 1); }
  _afterNet(keep = false) {
    const X = this.exG, spec = this.exNet || {};
    let two = false; for (let o = 0; o < X.nO; o++) if (X.oSrc[o] === 1) two = true;
    this.nEx = two ? 2 : 1;
    this.exS0 = X.b0[X.pBr[0]];
    // header purity store: gas mass of the first ~0.12 m of the port branch
    // shell ring modes (§8.5): excited by dp/dt in the belly (chamber) or the can; spec.shell.modes = [[f, Q], …]
    const sh = spec.shell || {}, modes = sh.modes || [];
    this.nShell = Math.min(6, modes.length);
    for (let i = 0; i < 6; i++) { if (i < this.nShell) { const f = modes[i][0], Q = modes[i][1] || 30; this.shellB.set(i, this.fs, f, Q / (Math.PI * f), 1 - 0.1 * i); } else this.shellB.set(i, this.fs, 1000, 0.001, 0); }
    // a live swap keeps the ringing state (new coefficients, no reset: zeroing a ringing resonator is a click)
    if (!keep) this.shellB.reset();
    this.shellGainT = sh.gain != null ? sh.gain : 1; if (!keep) this.shellGain = this.shellGainT;
    this.shellSeg = -1;
    for (let b = 0; b < X.nB && this.shellSeg < 0; b++) { const segs = spec.branches && spec.branches[b] ? spec.branches[b].segs : []; for (let k = 0; k < segs.length; k++) if (/belly|chamber|can/.test(segs[k].role || '')) { this.shellSeg = X.b0[b] + k; break; } }
    if (this.shellSeg < 0) this.shellSeg = Math.max(0, X.b1[X.oBr[0]] - 2);
    this.shellPrev = X.fo[this.shellSeg] || 0; // no dp/dt step when the excitation segment changes
  }
  _promoteNext() {
    this.mdOld = this.mdExP; this.mdExP = this.mdNext;
    const t = this.exGOld; this.exGOld = this.exG; this.nExOldG = 1;
    this.exG = this.exGNext; this.exGNext = t; this.nExNextG = 0;
    this.fadeOld = 1; this.fadeNew = 0;
    this.exMeta = this.nextMeta; this.exNet = this.nextNet;
    this._afterNet(true);
  }
  setIntake(inCfg) {
    const net = intakeToNet(inCfg);
    this.inG.configure(net, this.fs, T2_NIPTS, false); this.inG.updateGas(true);
    this.mouthGain = net.mouthGain || 1; this.hissGain = net.hissGain || 1;
    this.inMeta = net.meta || inCfg.meta || {}; this.inNet = net;
    const thr = []; for (let s = 0; s < this.inG.nS; s++) if (this.inG.jThr[s]) thr.push(s);
    this.thrJ = thr.length ? thr[0] : 0;
    this.inS0 = this.inG.b0[this.inG.pBr[0]];
    this.mdIn = 0;
  }
  setPhysics(p) {
    super.setPhysics(p);
    if (this.exG) { this.exG.nl = this._nlFor(this.exNet || {}); this.exGOld.nl = this.exG.nl; this.exGNext.nl = this.exG.nl; this.inG.nl = t2Clamp(this.phys.shock, 0, 1); }
  }

  // ── state ──────────────────────────────────────────────────────────────────
  _resetState() {
    super._resetState();
    if (!this.cT1) return; // PhysicalEngine's constructor
    this._reset2();
  }
  _reset2() {
    this.pc = T2_PATM; this.Tc = 310; this.mc = 0; this.mbc = 0; this.Vcc = this.Vcc0 || 2e-4;
    this.mdTr = 0; this.mdExP = 0; this.mdIn = 0; this.reedY = 0; this.reedV = 0; this.piH = 0; this.mbRunner = 0;
    this.mdOld = 0; this.mdNext = 0; this.aexNow = 0; this._pf = 0;
    this.knockI = 0; this.knocked = false; this.knockPrev = 0; this.qRem = 0; this.qRemN = 0; this.Ts = 600; this.ps = T2_PATM; this.Vs = 1e-5;
    this.workCC = 0; this.mDel = 0; this.mDelFresh = 0; this.mInCyc = 0; this.trapM = 0; this.trapFresh = 0; this.trapPi = 0;
    this.misPrev = 0; this.fired = 0; this.firedPrev = 1; this.Tport = 700; this.cT1[0] = 700; this.cMd1[0] = 0.002;
    this.excKnock = 0; this.fanPh = 0; this.advNow = this.advFix || 18; this.kSub = 1; this.pcMax = T2_PATM; this.pcMin = T2_PATM;
    this.wSum2 = 0; if (this.wBins2) this.wBins2.fill(0); this.binPrev2 = -1;
    this.exGq = 0; this.inGq = 0;
    this.adV = 0; this.adJn = 0; this.adT1 = 0; this.adT2 = 0; this.adS1 = 0; this.adS2 = 0; this.adC1 = 0; this.adC2 = 0; this.excClutch = 0;
  }
  get Tport() { return this._Tp == null ? 700 : this._Tp; }
  set Tport(v) { this._Tp = v; if (this.cT1) this.cT1[0] = v; }

  primeCylinder() {
    const d = this._deg2(this.th), V = this._tab2(this.Vt, d);
    this.V = V; this.p = T2_PATM; this.T = 420; this.m = this.p * V / (T2_RG * this.T); this.mb = this.m * 0.35;
    this.Vcc = this.Vcc0 - (V - this.Vc); this.pc = T2_PATM; this.Tc = 310; this.mc = this.pc * this.Vcc / (T2_RG * this.Tc); this.mbc = 0;
    this.abyp = this.abyp0;
  }

  event(e) {
    switch (e.type) {
      case 'start': {
        const kind = e.kind === 'kick' || e.kind === 'electric' ? e.kind : this.starterKind, fs = this.fs;
        this.ign = true; this.killed = false; this.startKind = kind; this.stopped = false;
        if (this.m <= 0) this.primeCylinder();
        if (kind === 'kick') { this.kicks = 0; this._kick(); }
        else { this.starterOn = true; this.starterT = 0; this.excLever += 0.05; this.misc.trigger(fs, 0.03, 0.0005, 0.012, 3200, 1.2); }
        break;
      }
      case 'reset': this._resetState(); this.primeCylinder(); this.exG.clear(); this.inG.clear(); break;
      case 'warm': this.Tport = e.value ? 760 : 360; this.exG.temps(this.cT1, this.cMd1); this.exG.updateGas(true); break;
      // automatic rolling road (auto2): { grade (rise/run), brake (N at the tyre), speed (m/s, set) }
      case 'road': if (e.grade != null) this.adGrade = t2Clamp(+e.grade || 0, -0.3, 0.3); if (e.brake != null) this.adBrake = Math.max(0, +e.brake || 0); if (e.speed != null) this.adV = Math.max(0, +e.speed || 0); break;
      default: super.event(e);
    }
  }
  _kick() {
    this.kicks++; this.kickT = 0; this.kickRot = 0;
    this.excLever += 0.4; this.excThump += 0.2; this.excBlock += 0.03;
    this.misc.trigger(this.fs, 0.08, 0.001, 0.03, 1100, 0.8);
  }

  // ── helpers (360° tables at 0.25°) ────────────────────────────────────────
  _deg2(th) { let d = (th % T2_TAU) * T2_R2D; if (d < 0) d += 360; return d; }
  _tab2(t, d) { const x = d * T2_RES, i = x | 0, f = x - i; return t[i] + (t[i + 1] - t[i]) * f; }
  _advance(rpm) {
    let adv;
    if (this.advCurve) {
      const a = this.advCurve;
      if (rpm <= a[0][0]) adv = a[0][1];
      else if (rpm >= a[a.length - 1][0]) adv = a[a.length - 1][1];
      else { let i = 1; while (i < a.length - 1 && rpm > a[i][0]) i++; adv = a[i - 1][1] + (a[i][1] - a[i - 1][1]) * (rpm - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); }
    } else adv = this.advFix;
    return adv + this.phys.ignOffset;
  }
  /** premix slide carburettor AFR: rich on the pilot circuit, needle/main towards WOT (jetting knob ±6 %/step) */
  _afr2(rpm) {
    const t = this.thrEff, ph = this.phys;
    let afr;
    if (rpm < 700) afr = 9.5;                                                  // choke / tickler start
    else if (t < 0.03) afr = rpm > this.idleRpm + 1200 ? 15.5 : 12.2;          // pilot: rich idle, lean on the overrun
    else afr = this.afr0 + 0.9 - 0.9 * Math.min(1, t * 1.5);
    return afr * (1 - 0.06 * ph.jetting);
  }

  // ── per-cycle events ───────────────────────────────────────────────────────
  _spark(rpm) {
    const rng = this.rng, ph = this.phys;
    const m = this.m, mb = this.mb, xr = t2Clamp(mb / Math.max(m, 1e-12), 0, 1);
    this.xrC = xr;
    const xc = xr > this.xrOff ? xr - this.xrOff : 0;
    const afr = this._afr2(rpm), lam = afr / T2_AFRST;
    const fresh = Math.max(0, m - mb);
    const mFuel = fresh / (afr + 1), mAir = fresh - mFuel;
    const burnable = Math.min(mFuel, mAir / T2_AFRST);
    const lean = Math.max(0, afr - 15);
    const sig = (0.03 + 0.6 * Math.max(0, xc - 0.08) + 0.04 * lean) * ph.ccv * this.ccvCal;
    const g1 = rng.gauss(), g2 = rng.gauss();
    // 2T burn: Δθ grows with piston speed less than with the 4T (squish head, small bore): 45–60° at 5000, 60–75° at 10k+ (§7.1)
    const sp = Math.min(rpm, 14000) / 6000;
    const delay = (5 + 5 * sp + 30 * xc) * (1 + 0.6 * sig * g1);
    let dur = this.burnRef * (0.62 + 0.38 * sp) * (1 + 1.4 * xc + 0.05 * lean) * (1 + 0.8 * sig * g2);
    dur = t2Clamp(dur, 25, 150);
    let complete = t2Clamp(1 - 0.03 * sig - 0.8 * Math.max(0, sig - 0.04) * Math.abs(rng.gauss()), 0.3, 1);
    // 2T misfire rule (§7.3): burned-gas dilution, rich and lean limits, weak magneto spark at cranking speed
    const kmag = this.ignType === 'magneto' ? t2Clamp((this.mfMag - rpm) / this.mfMag, 0, 1) * 0.9 : t2Clamp((250 - rpm) / 250, 0, 1);
    const pMis = t2Clamp(this.mfKr * (xr - this.mfXr0) + this.mfKrich * Math.max(0, this.mfLamR - lam) + this.mfKlean * Math.max(0, lam - this.mfLamL) + kmag, 0, 0.95) * ph.ccv;
    const fired = this.ign && !this.limitCut && this.w > 8 && burnable > 0;
    let mis = 0;
    if (fired && rng.next() < pMis) { complete = rng.next() < 0.65 ? 0 : 0.08 + 0.3 * rng.next(); this.stats.misfire++; mis = 1; }
    if (!fired) complete = 0;
    this.misNow = mis; this.fired = fired && complete > 0.5 ? 1 : 0;
    this.complete = complete;
    this.mu0 = fresh;
    this.Qcyc = this.eta * burnable * T2_LHV * complete;
    // what the burned part leaves unburned (rich excess) and the oxygen it does not use; the unburned FRESH part of a
    // misfire stays in the cylinder as charge (it leaves by the exhaust purity rule)
    this.mFuelUnb = (mFuel - burnable) * complete; this.mAirEx = Math.max(0, mAir - burnable * T2_AFRST) * complete;
    this.thB0 = this.th + delay * T2_DEG; this.dthB = dur * T2_DEG;
    this.burning = complete > 0; this.xbPrev = 0;
    this.knockPrev = this.knocked ? 1 : 0; // the combustion that just ended (logged at the next TDC)
    this.knockI = 0; this.knocked = false; this.qRem = 0; this.qRemN = 0; this.Ts = this.T; this.ps = this.p; this.Vs = Math.max(this.V, 1e-7);
    this.sparkFlag = fired ? 1 : 0;
    this.flags = (fired ? 1 : 0) | (complete < 0.6 && fired ? 2 : 0) | (this.limitCut ? 8 : 0);
    this.trapAir = mAir;
  }
  /** one revolution done (TDC): IMEP, pumping, torque, scavenging diagnostics */
  _cycleEnd2(rpm) {
    const st = this.stats, Vd = this.Vd;
    const imep = this.work / Vd, pmep = -this.workCC / Vd;
    st.cycles++; st.imep = imep; st.pmax = this.pmaxC; st.thpmax = this.thpC; st.xr = this.xrC;
    const rhoA = T2_PATM / (T2_RG * T2_TAMB), mRef = rhoA * Vd;
    st.dr = this.mInCyc / mRef; st.ce = this.trapFresh / mRef; st.se = this.trapPi; st.te = this.trapFresh / Math.max(1e-12, this.mDelFresh);
    st.ve = st.ce; st.pmep = pmep;
    const sp = 2 * this.S * rpm / 60;
    const fmep = (this.fmep0 + this.fmepA * sp + this.fmepB * sp * sp) * 1e5;
    st.torque = (imep - pmep - fmep) * Vd / T2_TAU; st.power = st.torque * this.w;
    st.pccMax = this.pcMax; st.pccMin = this.pcMin; this.pcMax = this.pc; this.pcMin = this.pc;
    if (this.egtDen > 0) this.egtLast = this.egtNum / this.egtDen;
    this.egtNum = 0; this.egtDen = 0;
    if (this.cycleLog) this.cycleLog.push({ t: this.time, rpm, imep, pmep, pmax: this.pmaxC, thpmax: this.thpC, xr: this.xrC, complete: this.complete, fired: this.fired, mis: this.misNow, knock: this.knockPrev, torque: st.torque, dr: st.dr, te: st.te, se: st.se, ce: st.ce, egt: this.egtLast, pcMax: st.pccMax, pcMin: st.pccMin });
    this.work = 0; this.workCC = 0; this.pmaxC = 0; this.thpC = 0; this.mInCyc = 0; this.mDel = 0; this.mDelFresh = 0;
    const cb = this.cycleBack;
    cb[0] = 2; cb[1] = st.cycles; cb[2] = imep; cb[3] = st.pmax; cb[4] = st.thpmax; cb[5] = st.ve; cb[6] = st.xr; cb[7] = rpm; cb[8] = st.torque; cb[9] = this.complete;
  }
  /** 720° viz window wrapped (two revolutions): publish the cycle record */
  _vizCycle() {
    if (this.time - this.lastCycleTime > 0.045) { const t = this.cycle; this.cycle = this.cycleBack; this.cycleBack = t; this.cycleReady = true; this.lastCycleTime = this.time; }
    if (this.strobeArmed && !this.strobeActive) { this.strobeActive = true; this.strobeArmed = false; this.strobeIdx = 0; this.strobeNextDeg = 0; }
  }

  // ── control rate ───────────────────────────────────────────────────────────
  _control(n) {
    const c = this.c, dt = n / this.fs;
    if (this.shellGain !== this.shellGainT) this.shellGain += (this.shellGainT - this.shellGain) * Math.min(1, dt / 0.12);
    const raw = c.throttle;
    this.thrRaw = raw;
    this.thrS += (raw - this.thrS) * (1 - Math.exp(-dt / 0.01));
    if (this.carbType === 'cv') { const tau = this.thrS > this.thrEff ? 0.11 : 0.04; this.thrEff += (this.thrS - this.thrEff) * (1 - Math.exp(-dt / tau)); } else this.thrEff = this.thrS;
    const rpm = this.w * 60 / T2_TAU;
    const open = Math.pow(this.thrEff, 1.4);
    const I = this.inG;
    I.jK[this.thrJ] = (this.carbA * open * 0.95 + this.abyp) * 0.8;
    I.updateGas(false);
    // port gas temperature (cycle EGT less port heat loss at low flow), × cal.tPortK (T(x) fit, §8.1)
    const fT = 0.35 + 0.55 * (1 - Math.exp(-this.mdExMean / this.mdRef));
    const target = this.w > 20 ? t2Clamp((T2_TAMB + (this.egtLast - T2_TAMB) * fT) * this.tPortK, 360, 1250) : 300;
    const tauT = target > this.Tport ? 2.0 : 6;
    this.Tport = this.Tport + (target - this.Tport) * (1 - Math.exp(-dt / tauT));
    this.cMd1[0] = this.mdExMean > 0 ? this.mdExMean : 0;
    this.exG.temps(this.cT1, this.cMd1); this.exG.updateGas(false);
    if (this.nExOldG > 0) { this.exGOld.temps(this.cT1, this.cMd1); this.exGOld.updateGas(false); }
    if (this.nExNextG > 0) { this.exGNext.temps(this.cT1, this.cMd1); this.exGNext.updateGas(false); }
    const limiterOn = c.limiter > 0 || rpm > this.limiterRpm;
    if (limiterOn) this.limitCut = true; else if (rpm < this.limiterRpm - 250) this.limitCut = false;
    this.ignEff = this.ign && (this.mode === 'free' ? true : c.running > 0);
    this.advNow = this._advance(rpm);
    // sub-steps of the gas exchange (§12): V_c is 4–9 cc
    this.kSub = rpm > 14000 ? 3 : rpm > 9000 ? 2 : 1;
    // idle-air trim (the mechanic's idle screw), as model.js
    this.closedT = raw < 0.02 ? this.closedT + dt : 0;
    if (this.ign && raw < 0.02 && !this.starterOn && this.kickT < 0 && rpm > 600) {
      let err = 0;
      if (this.mode === 'free') {
        const settled = this.closedT > 1.5 && Math.abs(this.wMean - this.wMeanPrev) / dt < 40;
        if (settled && rpm < 3.2 * this.idleRpm) err = (this.idleRpm - this.wMean * 60 / T2_TAU) / this.idleRpm;
      } else if (Math.abs(rpm - this.idleRpm) < 450) err = this.Ipll * this.J / 2;
      this.abyp = t2Clamp(this.abyp * (1 + t2Clamp(err, -0.3, 0.3) * dt * 1.5), 0.2e-6, 4e-5);
    }
    this.wMeanPrev = this.wMean;
    if (this.starterOn) {
      this.starterT += dt;
      if ((rpm > 1100 && this.starterT > 0.25) || this.starterT > 5 || (this.mode === 'follow' && c.running && rpm > 1000)) { this.starterOn = false; this.excLever += 0.05; }
    }
    if (this.kickT >= 0) {
      this.kickT += dt;
      if (this.kickT > 0.5 && this.kickT - dt <= 0.5) { this.excLever += 0.15; this.excHead += 0.05; }
      if (this.kickT > 1.0) { if (rpm < 800 && this.kicks < 4 && this.ign) this._kick(); else this.kickT = -1; }
    }
    // afterfire store flushes with the flow (header gas mass of the port branch up to the silencer/chamber)
    const X = this.exG, b = X.pBr[0], m0 = X.b0[b] + Math.min(X.muffler0[b], X.b1[b] - X.b0[b]);
    let mH = 0; for (let k = X.b0[b]; k < m0; k++) mH += X.rho[k] * X.A[k] * X.L[k];
    this.mHdr = Math.max(2e-5, mH);
    // purity store near the port: the first ≈ 0.12 m of header
    let mP = 0, xP = 0; for (let k = X.b0[b]; k < X.b1[b] && xP < 0.12; k++) { mP += X.rho[k] * X.A[k] * X.L[k]; xP += X.L[k]; }
    this.mPort = Math.max(2e-6, mP);
    const tRes = t2Clamp(2 * this.mHdr / Math.max(this.mdExMean, 1e-5), 0.03, 2.0);
    const flush = Math.exp(-dt / tRes);
    this.Fpipe *= flush; this.Opipe *= flush;
    if (this.lFade !== this.lFadeTarget) {
      this.lFade += t2Clamp(this.lFadeTarget - this.lFade, -dt / 0.03, dt / 0.03);
      if (this.lFade <= 0 && this.lPending) { this._applyListener(this.lPending); this.lPending = null; this.lFadeTarget = 1; }
    }
    this.exG.flush(); this.inG.flush();
    this.head.flush(); this.block.flush(); this.clutchB.flush(); this.lever.flush(); this.thump.flush(); this.shell.flush(); this.knockB.flush(); this.shellB.flush();
  }

  render(outL, outR, offset, n) {
    if (!this.ready) { for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; } return; }
    if (this.m <= 0) this.primeCylinder();
    const fs = this.fs, dt = this.dt, c = this.c, ph = this.phys;
    let k = 0;
    while (k < n) {
      const blk = Math.min(T2_CTRL - this.ctrlN, n - k);
      if (this.ctrlN === 0) this._control(T2_CTRL);
      for (let s = 0; s < blk; s++) { this._step(fs, dt, c, ph); outL[offset + k + s] = this.oL; outR[offset + k + s] = this.oR; }
      k += blk; this.ctrlN = (this.ctrlN + blk) % T2_CTRL;
    }
    let bad = false;
    for (let i = 0; i < n; i++) { const a = outL[offset + i]; if (a !== a) { bad = true; break; } }
    if (bad || !(this.p === this.p) || !(this.pc === this.pc) || !(this.w === this.w)) {
      this.stats.nan++;
      for (let i = 0; i < n; i++) { outL[offset + i] = 0; outR[offset + i] = 0; }
      const keepW = Number.isFinite(this.w) ? this.w : 0;
      this._resetState(); this.w = keepW; this.primeCylinder();
      this.exG.clear(); this.inG.clear();
    }
  }

  /**
   * Port flow into a waveguide graph G that is NOT the engine's current pipe (live A/B swap: the fading-out old pipe and
   * the pre-warming next pipe), Newton on that graph's own port pressure: each pipe gets a flow consistent with itself,
   * so the old one decays smoothly instead of being driven by the new pipe's flow (a step → click). Result in this._pf.
   */
  _ghostFlow(G, md) {
    const s0 = G.b0[G.pBr[0]], pm = G.bo[s0], cA = G.c[s0] / G.A[s0], Tp = G.T[s0], A = this.aexNow, p = this.p, T = this.T;
    if (!(A > 1e-9)) { this._pf = 0; return; }
    const g0 = 1.392 - 8.13e-5 * T, gwC = t2Clamp(((g0 < 1.25 ? 1.25 : g0 > 1.40 ? 1.40 : g0) - 1.30) / 0.10, 0, 1);
    for (let it = 0; it < 3; it++) {
      let pp = T2_PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
      t2Ofl(A, p, T, pp, Tp, gwC); const f0 = md - T2_OF[0];
      const hh = 1e-7 + Math.abs(md) * 1e-3;
      let pp2 = pp + cA * hh; if (pp2 < 15000) pp2 = 15000;
      t2Ofl(A, p, T, pp2, Tp, gwC); const f1 = md + hh - T2_OF[0];
      const dd = (f1 - f0) / hh; md -= f0 / (dd > 1 ? dd : 1);
    }
    this._pf = md;
  }

  // ── the sample loop ────────────────────────────────────────────────────────
  _step(fs, dt, c, ph) {
    const nzT = this.nzT, rng = this.nrng, X = this.exG, I = this.inG, RES = T2_RES;
    const th = this.th, w = this.w, rpm = w * 60 / T2_TAU;
    let deg = (th % T2_TAU) * T2_R2D; if (deg < 0) deg += 360;
    const dth = w * dt, thN = th + dth;
    let degN = (thN % T2_TAU) * T2_R2D; if (degN < 0) degN += 360;
    X.read(); I.read();
    // ── gas exchange + cylinder + crankcase, kSub sub-steps (waveguide boundary waves held) ──
    const kS = this.kSub, h = dt / kS, dthS = dth / kS;
    const s0 = this.exS0, pm = X.bo[s0], cA = X.c[s0] / X.A[s0], Tp = X.T[s0], Zx = X.Z[s0], rhoX = X.rho[s0];
    const si = this.inS0, pmi = I.bo[si], cAi = I.c[si] / I.A[si], Ti = I.T[si], Zi = I.Z[si], rhoI = I.rho[si];
    let mdExSum = 0, miSum = 0, jnSum = 0, dQcSum = 0;
    const p0 = this.p, pc0 = this.pc;
    let d = deg, thS = th;
    for (let ss = 0; ss < kS; ss++) {
      let dB = d + dthS * T2_R2D; if (dB >= 360) dB -= 360; if (dB < 0) dB += 360;
      const xa = d * RES, ia = xa | 0, fa = xa - ia, xb = dB * RES, ib = xb | 0, fb = xb - ib;
      const Vt = this.Vt;
      const V = Vt[ia] + (Vt[ia + 1] - Vt[ia]) * fa, VN = Vt[ib] + (Vt[ib + 1] - Vt[ib]) * fb;
      const dV = VN - V;
      const Aex = this.cdEx * (this.AexT[ia] + (this.AexT[ia + 1] - this.AexT[ia]) * fa);
      const Atr = this.cdTr * (this.AtrT[ia] + (this.AtrT[ia + 1] - this.AtrT[ia]) * fa);
      let Ain = this.cdIn * (this.AinT[ia] + (this.AinT[ia + 1] - this.AinT[ia]) * fa);
      const p = this.p, T = this.T, m = this.m, mb = this.mb;
      const pc = this.pc, Tc = this.Tc, mc = this.mc, Vcc = this.Vcc;
      const g0 = 1.392 - 8.13e-5 * T, g = g0 < 1.25 ? 1.25 : g0 > 1.40 ? 1.40 : g0;
      const gwC = t2Clamp((g - 1.30) / 0.10, 0, 1);
      const gc0 = 1.392 - 8.13e-5 * Tc, gcc = gc0 < 1.25 ? 1.25 : gc0 > 1.40 ? 1.40 : gc0;
      // reed petal (§5.2): 1-DOF plate driven by the intake-port / crankcase pressure difference, seat and stop impacts
      if (this.reedOn) {
        const ppIn = T2_PATM + 2 * pmi - cAi * this.mdIn;
        const dpR = ppIn - pc;
        let y = this.reedY, v = this.reedV;
        const W = this.reedW;
        const force = y <= 0 && dpR < this.reedPre ? 0 : W * W * (dpR - (y <= 0 ? this.reedPre : 0)) * this.reedCmp;
        v += (force - W * W * y - 2 * this.reedZ * W * v) * h;
        y += v * h;
        if (y < 0) { if (v < -0.05) this.excHead += 0.0006 * -v * this.mechK * 50; y = 0; v = v < 0 ? -0.3 * v : v; if (y === 0 && dpR < this.reedPre) v = 0; }
        else if (y > this.reedStop) { if (v > 0.05) this.excHead += 0.0004 * v * this.mechK * 50; y = this.reedStop; v = -0.3 * v; }
        this.reedY = y; this.reedV = v;
        const Ar = Math.min(this.reedPer * y, this.reedAmax) * 0.75;
        const Aw = Ain > this.Awin * this.cdIn ? Ain : this.Awin * this.cdIn;
        Ain = Ar > 1e-9 && Aw > 1e-9 ? 1 / Math.sqrt(1 / (Ar * Ar) + 1 / (Aw * Aw)) : 0;
      }
      // exhaust port: Newton on p_port = p_atm + 2p⁻ + (c/A)·ṁ (model.js)
      let md = this.mdExP;
      if (Aex > 1e-9) {
        for (let it = 0; it < 3; it++) {
          let pp = T2_PATM + 2 * pm + cA * md; if (pp < 15000) pp = 15000;
          t2Ofl(Aex, p, T, pp, Tp, gwC); const f0 = md - T2_OF[0];
          const hh = 1e-7 + Math.abs(md) * 1e-3;
          let pp2 = pp + cA * hh; if (pp2 < 15000) pp2 = 15000;
          t2Ofl(Aex, p, T, pp2, Tp, gwC); const f1 = md + hh - T2_OF[0];
          const dd = (f1 - f0) / hh; md -= f0 / (dd > 1 ? dd : 1);
        }
        if (md * h > 0.6 * m) md = 0.6 * m / h;
      } else md = 0;
      this.mdExP = md; this.aexNow = Aex;
      // valve-jet (port-jet) noise, model.js K_VJ law
      if (md > 0 && Aex > 1e-9) {
        const pp = T2_PATM + 2 * pm + cA * md, dpv = p - pp;
        if (dpv > 0) {
          const rj = p / (T2_RG * T), cs2 = 2 * g / (g + 1) * T2_RG * T;
          const U2 = Math.min(2 * dpv / rj, cs2), cp2 = X.c[s0] * X.c[s0];
          jnSum += T2I.K_VJ * rj * U2 * U2 / cp2 * Math.sqrt(Aex / X.A[s0]) * ph.noiseGain * nzT[(this.nzI = (this.nzI + 1) & T2_NZM)];
        }
      }
      // intake port into the crankcase: Newton on p_port = p_atm + 2p⁻ − (c/A)·ṁ
      let mi = this.mdIn;
      if (Ain > 1e-9) {
        for (let it = 0; it < 3; it++) {
          let pp = T2_PATM + 2 * pmi - cAi * mi; if (pp < 8000) pp = 8000;
          t2Ofl(Ain, pp, Ti, pc, Tc, 1); const f0 = mi - T2_OF[0];
          const hh = 1e-7 + Math.abs(mi) * 1e-3;
          let pp2 = pp - cAi * hh; if (pp2 < 8000) pp2 = 8000;
          t2Ofl(Ain, pp2, Ti, pc, Tc, 1); const f1 = mi + hh - T2_OF[0];
          const dd = (f1 - f0) / hh; mi -= f0 / (dd > 1 ? dd : 1);
        }
        if (-mi * h > 0.3 * mc) mi = -0.3 * mc / h;
      } else mi = 0;
      this.mdIn = mi;
      // transfer ports: implicit two-volume orifice (both pressures move with the flow inside the step; an explicit orifice
      // between two small volumes chatters near Δp = 0), then a first-order lag for the duct inertance (§3)
      let mt = 0;
      if (Atr > 1e-9) {
        const kC = gcc * T2_RG * Tc / Vcc, kY = g * T2_RG * Tc / V;
        mt = this.mdTr;
        for (let it = 0; it < 3; it++) {
          const pa = pc - kC * mt * h, pb = p + kY * mt * h;
          t2Ofl(Atr, pa > 5000 ? pa : 5000, Tc, pb > 5000 ? pb : 5000, T, mt >= 0 ? 1 : gwC); const f0 = mt - T2_OF[0];
          const hh = 1e-7 + Math.abs(mt) * 1e-3;
          const pa2 = pc - kC * (mt + hh) * h, pb2 = p + kY * (mt + hh) * h;
          t2Ofl(Atr, pa2 > 5000 ? pa2 : 5000, Tc, pb2 > 5000 ? pb2 : 5000, T, mt >= 0 ? 1 : gwC); const f1 = mt + hh - T2_OF[0];
          const dd = (f1 - f0) / hh; mt -= f0 / (dd > 1 ? dd : 1);
        }
        // duct inertance M = ρL/A: the flow cannot follow the quasi-steady value faster than τ = L/(|u| + 0.1c)
        const rhoT = (mt >= 0 ? pc / (T2_RG * Tc) : p / (T2_RG * T)), uT = Math.abs(mt) / (rhoT * Atr / this.cdTr + 1e-12);
        const a = h * (uT + 0.1 * Math.sqrt(1.4 * T2_RG * Tc)) / this.trDuctL;
        mt = this.mdTr + (mt - this.mdTr) * (a < 1 ? a : 1);
        if (mt * h > 0.25 * mc) mt = 0.25 * mc / h; else if (-mt * h > 0.25 * m) mt = -0.25 * m / h;
      }
      this.mdTr = mt;
      // blow-by past the ring to the crankcase
      let mbb = 0; if (p > pc) { t2Ofl(BLOWBY_AREA * 0.5, p, T, pc, Tc, gwC); mbb = T2_OF[0]; }
      // heat release: Wiebe (a = 5, m = 2) + knock (end gas burns in ≈ 4 sub-steps)
      let dQc = 0, dmbB = 0;
      if (this.burning && thS >= this.thB0) {
        const x = (thS - this.thB0) / this.dthB;
        const xbw = 1 - Math.exp(-5 * x * x * x);
        const dx = xbw - this.xbPrev;
        dQc = this.Qcyc * dx; dmbB = this.mu0 * this.complete * dx; this.xbPrev = xbw; this.xb = xbw;
        if (this.knockOn && !this.knocked && xbw < 0.95) {
          // Livengood-Wu: I = ∫dt/τ, τ = 17.68 ms·(ON/100)^3.402·p[atm]^−1.7·exp(3800/T_u), T_u isentropic from the spark state
          const Tu = this.Ts * Math.pow(Math.max(1, p / this.ps), 0.2593);
          this.knockI += h / (this.knockOnK * Math.pow(p / T2_PATM, -1.7) * Math.exp(3800 / Tu));
          if (this.knockI >= 1) {
            this.knocked = true; this.stats.knocks++;
            const rem = 1 - xbw;
            this.qRem = this.Qcyc * rem * 0.9; this.qRemN = 4 * kS; dmbB += this.mu0 * this.complete * rem * 0.9; this.xbPrev = 1 - rem * 0.1;
            this.excKnock += rem * this.mu0 * 3e4 * (p / 4e6);
          }
        }
        if (x > 1.6) this.burning = false;
      } else if (!this.burning) this.xb = 0;
      if (this.qRemN > 0) { const q = this.qRem / this.qRemN; dQc += q; this.qRem -= q; this.qRemN--; }
      dQcSum += dQc;
      // wall heat (Woschni) every 4 samples; crankcase: small h (cool gas)
      if (ss === 0 && (this.sampleIndex & 3) === 0) {
        const Sp = Math.max(0.5, 2 * this.S * Math.abs(rpm) / 60);
        const closed = Aex < 1e-9 && Atr < 1e-9;
        let wv = (closed ? 2.28 : 6.18) * Sp;
        // Woschni combustion term: motored pressure from the spark state (p_s, T_s, V_s) along a polytrope n = 1.32
        if (closed && this.burning) wv += 3.24e-3 * this.Vd * this.Ts / (this.ps * this.Vs) * Math.max(0, p - this.ps * Math.pow(this.Vs / V, 1.32));
        this.hW = 3.26 * Math.pow(this.B, -0.2) * Math.pow(p * 1e-3, 0.8) * Math.pow(T, -0.55) * Math.pow(wv, 0.8);
      }
      const Awall = 2.2 * this.Ap + Math.PI * this.B * (V - this.Vc) / this.Ap;
      const dQw = this.hW * Awall * (T - this.Twall) * h;
      const dQwc = 80 * 0.035 * (Tc - 320) * h;
      // ── first law, cylinder ──
      const exT = md > 0 ? T : Tp, trT = mt > 0 ? Tc : T;
      const dp = ((g - 1) * (dQc - dQw) + g * T2_RG * (-md * exT * h + mt * trT * h - mbb * T * h) - g * p * dV) / V;
      let pN = p + dp, mN = m - md * h + mt * h - mbb * h;
      // ── composition, cylinder (§6) ──
      const piC = 1 - mb / Math.max(m, 1e-12), xbcc = this.mbc / Math.max(mc, 1e-12);
      let mbN = mb + dmbB;
      if (mt > 0) mbN += mt * h * xbcc; else mbN += mt * h * (mb / Math.max(m, 1e-12));
      let freshOut = 0;
      if (md > 0) {
        const chi = mt > 0 ? t2Clamp(mt / md, 0, 1) : 0;
        let piOut = (1 - this.scS) * Math.pow(piC > 0 ? piC : 0, this.scN) + this.scS * chi * (1 - xbcc);
        if (piOut > 1) piOut = 1;
        freshOut = md * h * piOut;
        mbN -= md * h - freshOut;
        this.piH += (piOut - this.piH) * Math.min(1, md * h / this.mPort);
      } else if (md < 0) {
        mbN += -md * h * (1 - this.piH);
        freshOut = md * h * this.piH; // fresh pushed back (negative)
      }
      mbN -= mbb * h * (mb / Math.max(m, 1e-12));
      if (mN < 1e-9) { mN = 1e-9; this.stats.floors++; }
      if (pN < 5000) { pN = 5000; this.stats.floors++; }
      mbN = t2Clamp(mbN, 0, mN);
      let TN = pN * VN / (mN * T2_RG);
      if (TN < 200) { TN = 200; pN = mN * T2_RG * TN / VN; } else if (TN > 3500) { TN = 3500; pN = mN * T2_RG * TN / VN; }
      // ── first law, crankcase (V_cc = V_cc0 − A_p·x: dV_cc = −dV) ──
      const VccN = this.Vcc0 - (VN - this.Vc), dVc = VccN - Vcc;
      const inT = mi > 0 ? Ti : Tc;
      const dpc = ((gcc - 1) * (-dQwc) + gcc * T2_RG * (mi * inT * h - mt * trT * h + mbb * T * h) - gcc * pc * dVc) / Vcc;
      let pcN = pc + dpc, mcN = mc + mi * h - mt * h + mbb * h;
      let mbcN = this.mbc;
      if (mt > 0) mbcN -= mt * h * xbcc; else mbcN += -mt * h * (mb / Math.max(m, 1e-12));
      mbcN += mbb * h * (mb / Math.max(m, 1e-12));
      if (mi < 0) { const x = -mi * h * xbcc; mbcN -= x; this.mbRunner += x; } else if (mi > 0 && this.mbRunner > 0) { const x = Math.min(this.mbRunner, mi * h); this.mbRunner -= x; mbcN += x; }
      if (mcN < 1e-8) { mcN = 1e-8; this.stats.floors++; }
      if (pcN < 8000) { pcN = 8000; this.stats.floors++; }
      mbcN = t2Clamp(mbcN, 0, mcN);
      let TcN = pcN * VccN / (mcN * T2_RG);
      if (TcN < 220) { TcN = 220; pcN = mcN * T2_RG * TcN / VccN; } else if (TcN > 1500) { TcN = 1500; pcN = mcN * T2_RG * TcN / VccN; }
      // ── bookkeeping ──
      if (md > 0) { this.egtNum += md * T; this.egtDen += md; }
      // short-circuited fresh charge → unburned HC + O2 in the header (afterfire fuel; scHC = the pocketed, ignitable part)
      if (freshOut !== 0) { const afr = this.afr0; const f = freshOut * (this.fired ? this.scHCf : this.scHC); this.Fpipe = Math.max(0, this.Fpipe + f / (afr + 1)); this.Opipe = Math.max(0, this.Opipe + f * 0.23 * afr / (afr + 1)); }
      if (mt > 0) { this.mDel += mt * h; this.mDelFresh += mt * h * (1 - xbcc); }
      if (mi > 0) this.mInCyc += mi * h;
      this.work += p * dV; this.workCC += pc * dVc;
      if (p > this.pmaxC) { this.pmaxC = p; this.thpC = d < 180 ? d : d - 360; }
      if (pcN > this.pcMax) this.pcMax = pcN; if (pcN < this.pcMin) this.pcMin = pcN;
      this.p = pN; this.T = TN; this.m = mN; this.mb = mbN; this.V = VN;
      this.pc = pcN; this.Tc = TcN; this.mc = mcN; this.mbc = mbcN; this.Vcc = VccN;
      mdExSum += md; miSum += mi;
      d = dB; thS += dthS;
    }
    const mdEx = mdExSum / kS, mi = miSum / kS;
    this.mdExMean += (mdEx - this.mdExMean) * 2e-4;
    // ── exhaust network ──
    X.fin0[X.pBr[0]] = pm + Zx * (mdEx / rhoX) + jnSum / kS;
    this.portPEx = X.fin0[X.pBr[0]] + pm;
    I.fin0[I.pBr[0]] = pmi - Zi * (mi / rhoI);
    this.portPIn = I.fin0[I.pBr[0]] + pmi;
    // afterfire (model.js): one pop source at the header's pop junction
    let popQ = 0;
    if (this.popE > 0) {
      const dE = Math.min(this.popE, this.popE * dt / 0.0006 + 1e-3);
      this.popE -= dE; popQ = (0.3 / (1.3 * T2_PATM)) * dE / dt * ph.popScale;
      if (this.popE < 1e-3) this.popE = 0;
    } else {
      const burnable = Math.min(this.Fpipe, this.Opipe / (T2_AFRST * 0.23));
      const conc = burnable * (1 + T2_AFRST) / this.mHdr;
      const Tmix = this.Tport - Math.min(1, conc * 1.6) * (this.Tport - 350);
      const hot = t2Clamp((Tmix - 640) / 220, 0, 1);
      if (conc > 0.05 && hot > 0) {
        const rate = 300 * (conc - 0.05) * hot * hot + this.popRate;
        if (rng.next() < rate * dt) {
          const b = burnable * (0.4 + 0.55 * rng.next());
          this.popE = b * T2_LHV * 0.8; this.Fpipe -= b; this.Opipe -= b * T2_AFRST * 0.23;
          this.stats.afterfires++; this.flags |= 4; this.popRate = 0; this.excBlock += 0.005;
        }
      } else if (this.popRate > 0 && burnable > 1e-9) {
        const b = burnable; this.popE = b * T2_LHV * 0.8; this.Fpipe -= b; this.Opipe -= b * T2_AFRST * 0.23; this.popRate = 0; this.stats.afterfires++; this.flags |= 4;
      }
    }
    const pj = X.popJ[X.pBr[0]]; if (pj >= 0) X.popQ[X.pBr[0]] = popQ;
    X.nodes(fs); X.scatter(fs);
    let radEx0 = 0, radEx1 = 0;
    for (let o = 0; o < X.nO; o++) {
      const r = X.rad[o];
      let u = X.uOut[o] > 0 ? Math.min(X.uOut[o], 320) : 0;
      if (this.nExOldG > 0) { const Go = this.exGOld, oo = o < Go.nO ? o : 0; u = u * this.fadeNew + (Go.uOut[oo] > 0 ? Math.min(Go.uOut[oo], 320) : 0) * this.fadeOld; }
      const u2 = u * u;
      const jet = 2.5e-8 * u2 * u2 * X.outR[o] * 2 * ph.noiseGain;
      const nz = nzT[(this.nzI = (this.nzI + 1) & T2_NZM)];
      const tn = jet * (this.tailBP.run(nz) + 0.6 * this.tailBP2.run(nz));
      if (X.oSrc[o] === 1) radEx1 += r * this.fadeNew + tn; else radEx0 += r * this.fadeNew + tn;
      if (o === 0) this.tnLast = tn;
    }
    if (this.nExOldG > 0) {
      const Go = this.exGOld; Go.read();
      this._ghostFlow(Go, this.mdOld); this.mdOld = this._pf;
      const s0o = Go.b0[Go.pBr[0]]; Go.fin0[Go.pBr[0]] = Go.bo[s0o] + Go.Z[s0o] * (this.mdOld / Go.rho[s0o]);
      Go.nodes(fs); Go.scatter(fs);
      let ro = 0; for (let o = 0; o < Go.nO; o++) ro += Go.rad[o];
      radEx0 += ro * this.fadeOld;
      this.fadeOld -= dt / 0.12; if (this.fadeOld <= 0) { this.fadeOld = 0; this.nExOldG = 0; }
    }
    if (this.nExNextG > 0) {
      const Gn = this.exGNext; Gn.read();
      this._ghostFlow(Gn, this.mdNext); this.mdNext = this._pf;
      const s0n = Gn.b0[Gn.pBr[0]]; Gn.fin0[Gn.pBr[0]] = Gn.bo[s0n] + Gn.Z[s0n] * (this.mdNext / Gn.rho[s0n]);
      Gn.nodes(fs); Gn.scatter(fs);
      this.nextT -= dt; if (this.nextT <= 0) this._promoteNext();
    }
    if (this.fadeNew < 1) this.fadeNew = Math.min(1, this.fadeNew + dt / 0.12);
    // ── intake network: crankcase "honk" + carb hiss ──
    I.nodes(fs); I.scatter(fs);
    let radIn = 0; for (let o = 0; o < I.nO; o++) radIn += I.rad[o];
    const ut = Math.min(300, Math.abs(I.jq[this.thrJ]) / Math.max(1e-7, I.jK[this.thrJ]));
    const hiss = 4.5e-6 * ut * ut * this.hissGain * ph.noiseGain * this.hissBP.run(nzT[(this.nzI = (this.nzI + 1) & T2_NZM)]);
    // ── crank dynamics: gas torque (p − p_cc)·dV/dθ (the crankcase pushes on the piston underside) ──
    const xx = deg * RES, ix = xx | 0, fx = xx - ix;
    const dVdth = this.dVt[ix] + (this.dVt[ix + 1] - this.dVt[ix]) * fx;
    const acc = this.accT[ix] + (this.accT[ix + 1] - this.accT[ix]) * fx;
    const Tgas = (p0 - pc0) * dVdth;
    const Tin = -this.mRec * w * w * acc * dVdth / this.Ap;
    const Sp = 2 * this.S * Math.abs(rpm) / 60;
    const fmep = (this.fmep0 + this.fmepA * Sp + this.fmepB * Sp * Sp) * 1e5;
    const sgn = w > 0 ? Math.min(1, w / 4) : Math.max(-1, w / 4);
    const Tfric = fmep * this.Vd / T2_TAU * sgn;
    let Tstart = 0;
    if (this.starterOn) { const ws = 120, Ts = 6; Tstart = Ts * Math.max(0, 1 - w / ws); this.starterAmp += (Tstart / Ts - this.starterAmp) * 0.002; } else this.starterAmp *= 0.9995;
    if (this.kickT >= 0 && this.kickT < 0.32 && this.kickRot < 3 * T2_TAU) { Tstart += this.kickTq * Math.sin(Math.PI * Math.min(1, this.kickT / 0.32)); this.kickRot += Math.max(0, dth); }
    const auto = this.autoDrive && this.mode === 'free' && c.gear > 0;
    const Jeff = this.J * ph.flywheel + (auto ? 0 : (c.extraInertia > 0 ? c.extraInertia : this.autoJ) * c.clutch);
    let Tload = 0, Tpll = 0;
    if (auto) Tload = this._autoStep(w, dt, nzT[(this.nzI = (this.nzI + 1) & T2_NZM)]);
    else if (this.mode === 'free') Tload = c.loadTorque * c.clutch * (w > 0 ? 1 : 0);
    else {
      // PLL on the exact one-revolution mean speed (360 bins): a 2T fires every revolution (§12.6)
      const wt = c.rpm * T2_TAU / 60;
      this.wTargetS += (wt - this.wTargetS) * 0.0015;
      const bin = deg | 0;
      if (bin !== this.binPrev2) {
        let b = this.binPrev2 < 0 ? bin : (this.binPrev2 + 1) % 360, guard = 0;
        while (guard++ < 360) { this.wSum2 += w - this.wBins2[b]; this.wBins2[b] = w; if (b === bin) break; b = (b + 1) % 360; }
        this.binPrev2 = bin;
      }
      const wMean = w > 40 ? this.wSum2 / 360 : w;
      const active = wt > 25 || (c.running && wt > 5);
      if (active) {
        const tp = t2Clamp(1.3 * T2_TAU / Math.max(wt, 30), 0.03, 0.15);
        const e = wt - wMean;
        this.Ipll = t2Clamp(this.Ipll + e / (tp * tp * 3) * dt, -8000, 8000);
        const ff = (this.wTargetS - this.wTargetPrev) * fs; this.wTargetPrev = this.wTargetS;
        Tpll = t2Clamp(Jeff * (e / tp + this.Ipll + t2Clamp(ff, -3000, 3000)), -80, 80);
      } else this.Ipll *= 0.999;
    }
    this.wMean = this.mode === 'free' ? this.wMean + (w - this.wMean) * (dt / 0.08) : this.wSum2 / 360;
    let wN = w + (Tgas + Tin - Tfric - Tload + Tstart + Tpll) / Jeff * dt;
    if (wN < 0) wN *= 0.9;
    if (!this.starterOn && this.kickT < 0 && Math.abs(wN) < 2 && (this.mode === 'free' ? true : c.rpm < 50) && !this.burning) {
      if (Math.abs(Tgas) < 3) { wN = 0; this.stopped = true; }
    } else if (Math.abs(wN) > 2) this.stopped = false;
    this.Tgas = Tgas; this.Tnet = Tgas + Tin - Tfric;
    this.TnetMean += (Tgas - Tfric - this.TnetMean) * (dt / 0.3);
    this.w = wN; this.th = thN;
    // ── cycle events (360° space) ──
    const mv = dth > 0, wrapped = mv && degN < deg;
    const adv = this.advNow, aS = adv > 0 ? 360 - adv : -adv;
    if (this._x(deg, degN, wrapped, dth, aS)) { this.limitCutNow = this.limitCut; this._spark(rpm); }
    const G = this.geo2;
    const xEC = this._x(deg, degN, wrapped, dth, G.exClose), xEO = this._x(deg, degN, wrapped, dth, G.exOpen);
    if (xEC) { this.trapM = this.m; this.trapPi = 1 - this.mb / Math.max(this.m, 1e-12); this.trapFresh = this.m - this.mb; }
    if (xEO) {
      this.Fpipe += Math.max(0, this.mFuelUnb); this.Opipe += Math.max(0, this.mAirEx) * 0.23; this.mFuelUnb = 0; this.mAirEx = 0;
      // quiet afterburn: the blow-down slug of a cycle that FIRED sweeps the header at ≈ 1300 K and oxidises part of the stored
      // HC / O2 pocket without a pressure pulse, so a steadily firing engine never builds an explosive pocket (a piped kit
      // otherwise popped 5–13 times a second all through a WOT sweep: its short header holds little gas). Misfire strings and
      // the weak firing cycles on the overrun barely do it → the overrun crackle stays. CAL [EST: 0–80 % per cycle, 700–1000 K]
      // the slug scales with the trapped charge (charging efficiency of the last revolution: ≈ 0.4–0.6 at WOT, < 0.12 closed)
      if (this.fired) { const ab = t2Clamp((this.Tport - 700) / 300, 0, 0.8) * t2Clamp((this.stats.ce - 0.12) / 0.2, 0, 1); this.Fpipe *= 1 - ab; this.Opipe *= 1 - ab; }
    }
    if (wrapped) this._cycleEnd2(rpm);
    // 720° viz window
    let d7N = (thN % (2 * T2_TAU)) * T2_R2D; if (d7N < 0) d7N += 720;
    if (mv && d7N < this.prevDeg) this._vizCycle();
    this.prevDeg = d7N;
    // ── mechanical (no valve train): ring-over-port ticks, piston slap, combustion roughness, reed clicks, fan, gears ──
    const wa = Math.abs(w), mk = this.mechK;
    if (xEO || xEC || this._x(deg, degN, wrapped, dth, G.trOpen) || this._x(deg, degN, wrapped, dth, G.trClose)) this.excHead += this.portTick * wa * mk;
    {
      const Fax = (p0 - pc0) * this.Ap - this.mRec * w * w * acc;
      const Fs = Fax * (this.slapT[ix] + (this.slapT[ix + 1] - this.slapT[ix]) * fx);
      const sg = Fs > 0 ? 1 : -1;
      if (sg !== this.slapSg) { this.slapSg = sg; this.slapArm = 6 * T2_DEG; }
      if (this.slapArm > 0) { this.slapArm -= dth; if (this.slapArm <= 0) this.excBlock += T2I.kSlap * mk * Math.sqrt(2 * Math.abs(Fs) * this.slapClear / (0.7 * this.mRec)); }
    }
    const dpS = this.p - this.pPrev; const d2 = dpS - this.dpPrev; this.dpPrev = dpS; this.pPrev = this.p;
    const rough = this.combHP.run(d2) * T2I.K_ROUGH * mk;
    const noise = nzT[(this.nzI = (this.nzI + 1) & T2_NZM)];
    const K = T2I.MECH, lv = this.lvl;
    const head = K.head * this.head.run(this.excHead * (1 + 0.5 * noise)); this.excHead = 0;
    const block = K.block * this.block.run(this.excBlock + rough); this.excBlock = 0;
    const lever = K.lever * this.lever.run(this.excLever); this.excLever = 0;
    const thump = K.thump * this.thump.run(this.excThump); this.excThump = 0;
    const knock = 0.6 * this.knockB.run(this.excKnock * noise); this.excKnock = 0;
    const clutch = this.excClutch !== 0 || this.autoDrive ? K.clutch * this.clutchB.run(this.excClutch) : 0; this.excClutch = 0;
    const crankHz = wa / T2_TAU;
    this.whPh += crankHz * this.primaryTeeth * dt; if (this.whPh > 1) this.whPh -= 1;
    const whAmp = K.whine * this.whineK * (0.25 + Math.min(1.5, Math.abs(this.TnetMean) / this.torquePeak)) * Math.min(1, rpm / 1500);
    const whine = whAmp * Math.sin(T2_TAU * this.whPh);
    // cooling fan (APN / Colibri / 14): blade-pass tone + broadband, level ∝ N² (§10)
    let fan = 0;
    if (this.fanBlades > 0) {
      this.fanPh += crankHz * this.fanBlades * dt; if (this.fanPh > 1) this.fanPh -= 1;
      const fk = this.fanK * (rpm / 5000) * (rpm / 5000);
      fan = fk * (Math.sin(T2_TAU * this.fanPh) + 0.35 * Math.sin(2 * T2_TAU * this.fanPh) + 0.8 * this.fanBP.run(noise));
    }
    const ring = this.coolRing * 0.6 + 0.4;
    const mech = (head + block) * ring + whine + lever + thump + knock + fan + clutch;
    let st = 0;
    if (this.starterAmp > 0.002) { const mHz = Math.max(0, w) / T2_TAU * 14; this.stPh += mHz * dt; if (this.stPh > 1) this.stPh -= 1; st = K.starter * 0.3 * this.starterAmp * ((this.stPh * 2 - 1) * 0.5 + 0.2 * noise); }
    let sfx = K.sfx * (0.3 * this.misc.run(noise) + 0.5 * this.burst.run(noise) + 0.3 * this.skid.run(noise));
    if (this.hornT > 0) { this.hornT--; this.hornPh += 420 * dt; if (this.hornPh > 1) this.hornPh -= 1; sfx += K.horn * 0.5 * (this.hornPh < 0.5 ? 1 : -1) * Math.min(1, this.hornT / 400); }
    // shell ring (thin sheet chamber / can): dp/dt of the belly / can gas
    const pin = X.fo[this.shellSeg];
    const shell = this.nShell > 0 ? K.shell * this.shellGain * this.shellB.run(pin - this.shellPrev) : 0;
    this.shellPrev = pin;
    lv[0] += head * head; lv[1] += block * block; lv[3] += lever * lever; lv[4] += thump * thump; lv[5] += whine * whine; lv[8] += sfx * sfx; lv[9] += shell * shell; lv[10] += hiss * hiss;
    lv[11] += this.tnLast * this.tnLast; lv[12] += radEx0 * radEx0; lv[13] += radIn * radIn; lv[14] += knock * knock; lv[15] += fan * fan; lv[2] += clutch * clutch; this.lvlN++;
    this.radExSum = radEx0 + radEx1;
    // ── sources → listener ──
    const sEx0 = radEx0 + shell, sEx1 = radEx1 + shell;
    const sIn = (radIn + hiss) * this.mouthGain;
    const sEng = mech * ph.mechGain + st + sfx;
    const dl = this.dl, wI = this.dlW;
    dl[0][wI] = this.nEx > 1 ? sEx0 : sEx0 + sEx1; dl[1][wI] = this.nEx > 1 ? sEx1 : 0; dl[2][wI] = sIn; dl[3][wI] = sEng;
    let L = 0, R = 0; const la = this.lA;
    for (let s = 0; s < T2_NSRC; s++) {
      if (s === 1 && this.nEx < 2) continue;
      const buf = dl[s];
      for (let e = 0; e < 2; e++) {
        const idx = s * 2 + e;
        let pos = wI - this.lDel[idx]; if (pos < 0) pos += T2_DLEN;
        const i0 = pos | 0, fr = pos - i0, i1 = i0 + 1 === T2_DLEN ? 0 : i0 + 1;
        const x = buf[i0] + (buf[i1] - buf[i0]) * fr;
        this.lLp[idx] += la * (x - this.lLp[idx]);
        const sh = this.lShade[idx];
        const y = this.lGain[idx] * ((1 - sh) * x + sh * this.lLp[idx]);
        if (e === 0) L += y; else R += y;
      }
    }
    this.dlW = wI + 1 === T2_DLEN ? 0 : wI + 1;
    if (this.lOnboard) { L += sEng * 1.5; R += sEng * 1.5; }
    if (this.lHelmet) { L = this.helmL.run(L) + 0.25 * L; R = this.helmR.run(R) + 0.25 * R; }
    if (c.speed > 0.5) { const wg = 0.00045 * c.speed * c.speed * (this.lHelmet ? 1.6 : 0.4); L += wg * this.windL.run(nzT[(this.nzI = (this.nzI + 1) & T2_NZM)]); R += wg * this.windR.run(nzT[(this.nzI = (this.nzI + 1) & T2_NZM)]); }
    L *= this.lFade; R *= this.lFade;
    this.dcL += this.dcA * (L - this.dcL); this.dcR += this.dcA * (R - this.dcR);
    L -= this.dcL; R -= this.dcR;
    const pmm = 0.5 * (L + R);
    this.splMs += pmm * pmm;
    this.aw1 = 0.9973 * this.aw1 + pmm - this.aw1x; this.aw1x = pmm;
    this.aw2 = 0.9860 * this.aw2 + this.aw1 - this.aw2x; this.aw2x = this.aw1;
    this.aw3 = 0.9081 * this.aw3 + this.aw2 - this.aw3x; this.aw3x = this.aw2;
    this.splA += this.aw3 * this.aw3 * 1.42; this.splN++;
    this.meanEx += sEx0 * sEx0; this.meanIn += sIn * sIn; this.meanMech += sEng * sEng;
    const Gm = MASTER_GAIN;
    this.oL = L * Gm; this.oR = R * Gm;
    const ap = Math.abs(this.oL) > Math.abs(this.oR) ? Math.abs(this.oL) : Math.abs(this.oR);
    if (ap > this.out.pmaxAbs) this.out.pmaxAbs = ap;
    if (ap >= 1) this.out.clip++;
    this.sampleIndex++; this.time += dt;
    { const xv = degN * RES, iv = xv | 0, fv = xv - iv, yE = this.yExT, yI = this.yInT; this.Lex = yE[iv] + (yE[iv + 1] - yE[iv]) * fv; this.Lin = yI[iv] + (yI[iv + 1] - yI[iv]) * fv; }
    if (this.vizOn) this._viz(d7N, this.p, this.T, this.V, mdEx, mi);
    return 0;
  }

  _viz(deg, p, T, V, mdEx, mdIn) {
    const bin = deg | 0, cb = this.cycleBack, o = 16, X = this.exG, I = this.inG;
    if (bin !== this.vizBin) {
      this.vizBin = bin;
      cb[o + bin] = p; cb[o + 720 + bin] = mdEx; cb[o + 1440 + bin] = mdIn; cb[o + 2160 + bin] = this.portPEx; cb[o + 2880 + bin] = this.portPIn; cb[o + 3600 + bin] = T;
      if (this.strobeActive && bin >= this.strobeNextDeg) {
        const sb = this.strobe, stride = 8 + T2_NPTS * 2 + T2_NIPTS, base = 8 + this.strobeIdx * stride;
        sb[base] = deg; sb[base + 1] = p; sb[base + 2] = this.Lin; sb[base + 3] = this.Lex; sb[base + 4] = this.xb; sb[base + 5] = T; sb[base + 6] = V * 1e6; sb[base + 7] = this.sparkFlag;
        for (let pth = 0; pth < 2; pth++) { const r = pth < X.nR ? pth : 0; for (let kk = 0; kk < T2_NPTS; kk++) sb[base + 8 + pth * T2_NPTS + kk] = X.pAt(r, kk); }
        for (let kk = 0; kk < T2_NIPTS; kk++) sb[base + 8 + 2 * T2_NPTS + kk] = I.pAt(0, kk);
        this.strobeIdx++; this.strobeNextDeg += 6;
        if (this.strobeIdx >= T2_NSTROBE) { this.strobeActive = false; sb[0] = 3; sb[1] = T2_NSTROBE; sb[2] = T2_NPTS; sb[3] = T2_NIPTS; sb[4] = Math.min(2, X.nR); sb[5] = this.w * 60 / T2_TAU; this.strobeReady = true; }
      }
    }
    if (++this.frameCount >= this.frameEvery) {
      this.frameCount = 0;
      const f = this.frame, st = this.stats;
      f[0] = 1; f[1] = this.time; f[2] = (this.th % (4 * Math.PI) + 4 * Math.PI) % (4 * Math.PI); f[3] = Math.floor(this.th / (4 * Math.PI));
      f[4] = this.w; f[5] = p; f[6] = T; f[7] = V; f[8] = this.xb; f[9] = this.Lin; f[10] = this.Lex; f[11] = mdIn; f[12] = mdEx;
      f[13] = this.portPEx; f[14] = this.portPIn; f[15] = this.Tport; f[16] = st.imep; f[17] = st.pmax; f[18] = st.thpmax; f[19] = st.xr; f[20] = st.ve;
      f[21] = this.wMean * 60 / T2_TAU; f[22] = st.torque;
      const ms = this.splMs / Math.max(1, this.splN), ma = this.splA / Math.max(1, this.splN);
      f[23] = 10 * Math.log10(ms + 1e-12) + 93.98; f[24] = 10 * Math.log10(ma + 1e-12) + 93.98;
      this.splMs = 0; this.splA = 0; this.splN = 0;
      f[25] = this.flags; this.flags &= 3;
      f[26] = this.starterOn ? 1 : this.kickT >= 0 ? 2 : 0; f[27] = this.thrEff; f[28] = this.abyp * 1e6; f[29] = st.power / 1000;
      f[30] = this.out.pmaxAbs; this.out.pmaxAbs = 0; f[31] = Math.min(2, X.nR); f[32] = st.afterfires; f[33] = this.fadeNew; f[34] = this.sparkFlag;
      f[35] = 0; f[36] = this.limitCut ? 1 : 0; f[37] = this.stopped ? 1 : 0; f[38] = this.Fpipe * 1e6; f[39] = st.misfire;
      const nEx = this.meanEx, nIn = this.meanIn, nM = this.meanMech, tot = nEx + nIn + nM + 1e-20;
      f[40] = nEx / tot; f[41] = nIn / tot; f[42] = nM / tot; this.meanEx = this.meanIn = this.meanMech = 0;
      f[43] = this.mode === 'free' ? 1 : 0; f[44] = this.c.rpm;
      // two-stroke extras (46…63 free in the frame layout): 46 = 1 cylinder, 47 tier 0, 48 crankcase p, 49 reed lift mm,
      // 50 delivery ratio, 51 trapping eff., 52 scavenging eff., 53 knocks, 54 IMEP, 55 transfer height mm
      f[46] = 1; f[47] = 0; f[48] = this.pc; f[49] = this.reedY * 1000; f[50] = st.dr; f[51] = st.te; f[52] = st.se; f[53] = st.knocks; f[54] = st.imep;
      f[55] = this._tab2(this.yTrT, (this.th % T2_TAU + T2_TAU) % T2_TAU * T2_R2D);
      // automatic rolling road: 56 road speed km/h, 57/58 clutch 1/2 torque Nm (at the crank), 59/60 slip rpm, 61/62 capacity
      f[56] = this.adV * 3.6; f[57] = this.adT1; f[58] = this.adT2; f[59] = this.adS1 * 60 / T2_TAU; f[60] = this.adS2 * 60 / T2_TAU; f[61] = this.adC1; f[62] = this.adC2;
      const o2 = 64;
      for (let pth = 0; pth < 2; pth++) { const r = pth < X.nR ? pth : 0; for (let kk = 0; kk < T2_NPTS; kk++) f[o2 + pth * T2_NPTS + kk] = X.pAt(r, kk); }
      for (let kk = 0; kk < T2_NIPTS; kk++) f[o2 + 2 * T2_NPTS + kk] = I.pAt(0, kk);
      this.frameReady = true;
    }
  }

  describe() {
    const V = new Float32Array(720), Li = new Float32Array(720), Le = new Float32Array(720), Lt = new Float32Array(720);
    for (let d = 0; d < 720; d++) { const i = (d % 360) * T2_RES; V[d] = this.Vt[i]; Li[d] = this.yInT[i]; Le[d] = this.yExT[i]; Lt[d] = this.yTrT[i]; }
    const X = this.exG, G = this.geo2;
    return {
      nPts: T2_NPTS, nIPts: T2_NIPTS, nStrobe: T2_NSTROBE,
      Vd: this.Vd, Vc: this.Vc, bore: this.B, stroke: this.S, rod: this.E.rod / 1000,
      V, liftIn: Li, liftEx: Le, liftTr: Lt,
      exEvents: { evo: G.exOpen, evc: G.exClose, ivo: G.inType === 'piston' ? G.inOpen : 0, ivc: G.inType === 'piston' ? G.inClose : 0, tro: G.trOpen, trc: G.trClose },
      timing1mm: null, advance: this.adv,
      exhaust: [X.routeInfo(0), X.nR > 1 ? X.routeInfo(1) : null],
      intake: this.inG.routeInfo(0), nEx: Math.min(2, X.nR),
      exMeta: this.exMeta, inMeta: this.inMeta, listener: this.listener,
      cylinders: 1, firing: [0, 360], quality: 'high', graph: true, twoStroke: true, firingsPer720: 2,
      ports: { exOpen: G.exOpen, exClose: G.exClose, trOpen: G.trOpen, trClose: G.trClose, inOpen: G.inOpen, inClose: G.inClose, inType: G.inType, hEx: G.hEx, hTr: G.hTr, blowdown: G.blowdown, advance: G.advDeg, Vcc0: this.Vcc0 },
      network: { segments: X.nS, branches: X.nB, nodes: X.nN, ports: X.nP, outlets: X.nO, intakeSegments: this.inG.nS },
    };
  }
}

/** true for a two-stroke engine def (bikes.js `type: '2T'`, or the design note's `cycle: 2`) */
export function isTwoStroke(cfg) { const e = cfg && (cfg.engine || cfg); return !!(e && (e.type === '2T' || e.cycle === 2)); }
