// ─────────────────────────────────────────────────────────────────────────────
// TWO-STROKE exhausts and intakes (Tomos family): option tables + the compiler from geometric PARTS to the waveguide
// graph run by multicyl.js `Net` (design: research/tomos/sounds/TWO-STROKE-DESIGN.md §8–§9, §14).
//
//   twoStrokeOptions(bikeId)                  → exhaust option list (exhausts.js exhaustOptions shape)
//   buildTwoStroke(GB, eng, optionId, knobs)  → graph exhaust spec (+ shell modes, tDecay, shock)
//   twoStrokeIntakeOptions / buildTwoStrokeIntake
//   chamberFromRules({ Eo, N, d1, … })        → expansion-chamber PARTS from the TF-EXP design rules (§8.3)
//   tunedLength(parts, cone = last reflector) → port edge → middle of the reflector cone extended to its apex (m)
//   compileParts(parts)                       → GraphBuilder segments (staircase, Δx ≈ 25 mm, lossless steps + cone K)
//
// PARTS (§14): { role, L (m), d0, d1 (mm), loss (diffuser K factor), j (junction before the part) } and
// { role:'silencer', L, D, core, packed (true = dealer blank | 'dense' = homologated | false) } for the packed silencer after a stinger. Roles: port, header, diffuser,
// belly, reflector, stinger, silencer, can, baffle, tail.
//
// No Tomos internal silencer dimension is published (§8.2): every length / volume here is EST and says so in `notes`.
// Factory facts used: A35 assembly 227 571 + removable baffle tube 227 565 (WM-A35 p.36, OBN-A35SLSL p.9); APN 6 end
// piece + damper insert (TN-APN6); US A3 SP pipe Ø26 / GM Ø22 (US-A3-ERM p.5); Homoet 6P chamber TF-EXP p.31 [C].
// GraphBuilder is passed in by networks.js (no import cycle).
// ─────────────────────────────────────────────────────────────────────────────

const MM = 0.001;
const DX = 0.025;          // staircase step (§8.3: 20–30 mm, ≥ c/fs)
// straight parts: segments of ≤ 0.10 m (artifact-fixes A2, REALISM-OVERHAUL.md §2). The finite-amplitude read steepens a
// whole segment at once from the amplitude at its end: in the old 0.35 / 0.65 split of a 0.7–0.84 m stock header one
// segment held 40–60 samples of delay and the read point jumped 8–17 samples in the strongest pulses (HF spikes). At
// 0.1 m (≈ 9 samples in 850 K gas) the steepening builds up gradually along the pipe and the 2-samples-per-sample read
// cap (twostroke.js t2ShockRead) rarely binds. The per-segment loss filter is redistributed so the part's total loss is
// unchanged (segLoss).
const SEG_MAX = 0.10;
const LOSS_DEF = { g: 0.995, k: 0.25, fc: 2600 }; // multicyl.js Net default per-segment loss
/** the loss of m default-loss segments spread over n segments: g^(m/n), HF mix k' = 1 − (1 − k)^(m/n) (same total at DC and HF) */
const segLoss = (m, n) => ({ g: LOSS_DEF.g ** (m / n), k: 1 - (1 - LOSS_DEF.k) ** (m / n), fc: LOSS_DEF.fc });
const PACK_RZ = 2;
// weak-shock dissipation κ (1/m per unit p'/p_atm) for every Tomos pipe: twostroke.js t2ShockRead (derived order of
// magnitude 1.1–2.0 /m for the 1–2 ms blow-down pulse; 1.5 removes the shock-onset jump of the stock pipes)
export const SHOCK_LOSS = 1.5;

/** port edge → middle of the (last) reflector cone extended to its apex, m (TF-EXP p.23 definition, §8.3) */
export function tunedLength(parts) {
  let x = 0, best = 0;
  for (const p of parts) {
    if (p.role === 'reflector' && p.d0 > p.d1) {
      const apex = p.L * p.d0 / (p.d0 - p.d1);
      best = x + 0.5 * apex;
    }
    x += p.L || 0;
  }
  return best;
}

/**
 * Effective exhaust period for the tuned-length rule [CAL, two-stroke-fixes 2026-12]. TF-EXP's L_t = c·Eo/(12N) assumes a
 * race port (Eo ≈ 180–200°) whose time-area lets the plug pulse work until EC. On a touring port (Eo 135°, w 21 × h 10 mm)
 * the stock breathing caps the charge and the optimum plug arrival in the model is 20–25° BEFORE EC (cycle trace, A35 and
 * D7 alike); a rules pipe built with the full 135° came on 21–26 % below its label (A35 Lt 883 mm: chamber/stock CE peak
 * 5375 rpm, target 6500; APN 6 likewise; D7 at 190°: −3 %). Probing Lt 883 / 739 / 660 / 621 mm on the A35 (charging-
 * efficiency gain re the stock can) gave N·Lt ≈ 4.4 m·krpm for the short pipes → Eo_eff ≈ 102° at 135°, i.e.
 * Eo − 0.6·(190° − Eo); none at 190° (D7, Homoet 6P: the published rule holds there).
 */
export function eoEffective(Eo) { return Math.max(0.7 * Eo, Eo - 0.6 * Math.max(0, 190 - Eo)); }

/**
 * Expansion chamber from the TF-EXP rules (§8.3): tuned length L_t = c·Eo_eff/(12·N) (eoEffective) to the reflector middle, header length =
 * blowdown·920/(12·N), diffuser 7° half-angle (2 stages), belly Ø 2.9·d1 and ≥ 0.14·L_t, reflector 12° half-angle,
 * stinger Ø 0.6·d1 × 12 Ø. Returns PARTS (stinger included, silencer optional).
 */
export function chamberFromRules({ Eo = 135, N = 6000, c = 510, d1 = 26, port = 24, portL = 0.05, blowdown = 20.5, belly = 2.9, diffHalf = 7, reflHalf = 12, stinger = 0.6, silencer = null, coneK = 0.2, Lt: LtFix = 0 } = {}) {
  // a fixed product geometry (dealer pipe) gives its tuned length directly; the header rule then uses the rpm it implies
  if (LtFix > 0) N = c * Eo / (12 * LtFix);
  // generated pipes: the tuned length uses the EFFECTIVE exhaust period (eoEffective) so the pipe comes on at its label rpm
  const Lt = LtFix > 0 ? LtFix : c * eoEffective(Eo) / (12 * N);
  const Lh = Math.max(0.12, Math.min(0.34, blowdown * 920 / (12 * N)));
  const D = belly * d1, ds = stinger * d1;
  const tD = Math.tan(diffHalf * Math.PI / 180), tR = Math.tan(reflHalf * Math.PI / 180);
  // two-stage diffuser (first stage 1/3 of the area rise at half the angle)
  const dm = d1 + (D - d1) * 0.35;
  const Ld1 = (dm - d1) * MM / 2 / (tD * 0.6), Ld2 = (D - dm) * MM / 2 / tD;
  const Lr = (D - ds) * MM / 2 / tR;
  const mid = 0.5 * Lr * D / (D - ds);           // reflector middle with the cone extended to its apex
  let Lb = Lt - portL - Lh - Ld1 - Ld2 - mid;
  let Lhh = Lh;
  if (Lb < 0.14 * Lt) { Lhh = Math.max(0.06, Lh - (0.14 * Lt - Lb)); Lb = Lt - portL - Lhh - Ld1 - Ld2 - mid; }
  Lb = Math.max(0.03, Lb);
  const parts = [
    { role: 'port', L: portL, d0: port, d1: port },
    { role: 'header', L: Lhh, d0: d1, d1: d1 },
    { role: 'diffuser', L: Ld1, d0: d1, d1: dm, loss: coneK },
    { role: 'diffuser', L: Ld2, d0: dm, d1: D, loss: coneK },
    { role: 'belly', L: Lb, d0: D, d1: D },
    { role: 'reflector', L: Lr, d0: D, d1: ds, loss: coneK },
    { role: 'stinger', L: 12 * ds * MM, d0: ds, d1: ds, j: { type: 'orifice', d: ds, cd: 0.85, L: 0.02 } },
  ];
  if (silencer) parts.push(Object.assign({ role: 'silencer' }, silencer));
  return parts;
}

/** Homoet 6P (Kreidler "12,5 pk"), TF-EXP p.31 [C]: 1 mm sheet; stinger perforated + packed (glass / rock wool) */
export function homoet6P({ port = 26, portL = 0.05, packed = true } = {}) {
  const parts = [
    { role: 'port', L: portL, d0: port, d1: port },
    { role: 'header', L: 0.13, d0: 28, d1: 28 },
    { role: 'diffuser', L: 0.18, d0: 28, d1: 42, loss: 0.2 },
    { role: 'diffuser', L: 0.19, d0: 42, d1: 85, loss: 0.2 },
    { role: 'belly', L: 0.06, d0: 85, d1: 85 },
    { role: 'reflector', L: 0.18, d0: 85, d1: 16, loss: 0.2 },
    { role: 'stinger', L: 0.16, d0: 16, d1: 16, j: { type: 'orifice', d: 16, cd: 0.85, L: 0.02 }, packed: packed ? { D: 40 } : null },
  ];
  return parts;
}

/**
 * PARTS → GraphBuilder segments. Cones: staircase of ~DX steps at the step-mean diameter, lossless area steps with the
 * distributed diffuser loss K = loss·(1 − A₁/A₂)² (junction coneK, multicyl.js). Straight parts: one segment (two if
 * long). A packed stinger (Homoet) or a 'silencer' part becomes a perforated core with lossy shell compliances.
 * Returns { segs, header } where header = number of segments before the first diffuser / can (afterfire header mass).
 */
export function compileParts(parts) {
  const segs = []; let header = 0, sawBody = false;
  const push = (s) => { segs.push(s); if (!sawBody) header = segs.length; };
  for (const p of parts) {
    const role = p.role || 'pipe';
    if (p.closed) continue; // side pocket: a branch of its own (buildTwoStroke)
    if (/diffuser|reflector|can|belly|silencer|baffle/.test(role)) { if (!sawBody) header = segs.length; sawBody = true; }
    if (role === 'silencer') {
      // packed straight-through silencer (§8.4): perforated core, shell compliances with R > 0 (packing)
      const core = p.core || 22, D = p.D || 50, L = p.L || 0.2, packed = p.packed !== false;
      const shellV = Math.max(0.05e-3, Math.PI / 4 * ((D * MM) ** 2 - (core * MM) ** 2) * L);
      // packing grades [CAL, two-stroke-fixes 2026-12]: the old single grade (k 0.55 above 500 Hz, shell R 2) took 9–10 dB(A)
      // off the open chamber, so every silenced chamber sat at stock level (A35 5200 WOT: chamber +0.0 dB(A), Tecno +1.4).
      // Most of that was REACTIVE: the shell volumes acted as bare side compliances. Fibre packing behind a perforate couples
      // the shell through its flow resistance (higher R) and absorbs mainly above ~1–2 kHz. 'blank' (dealer, non-homologated):
      // open chamber −2…−4 dB(A), on the pipe +6…+9 dB(A) over the stock can; 'dense' (homologated, double-skinned):
      // +1…+3 dB(A) over stock, as road-legal sport pipes are sold.
      const dense = p.packed === 'dense';
      const packLoss = packed ? (dense ? { g: 0.99, k: 0.5, fc: 700, cal: true } : { g: 0.99, k: 0.25, fc: 2000, cal: true }) : { g: 0.99, k: 0.2, fc: 1500, cal: true };
      const rz = packed ? (dense ? 2.5 : 6) : 0;
      segs.push({ L: 0.03, d: core, role: 'silencer', j: { type: 'kl' } });
      for (let i = 0; i < 2; i++) segs.push({ L: (L - 0.03) / 2, d: core, role: 'silencer', loss: packLoss, j: { type: 'volume', V: shellV * 0.5 * 0.4, rz } });
      if (p.out && Math.abs(p.out - core) > 2) segs.push({ L: 0.03, d: p.out, role: 'tail' });
      continue;
    }
    const d0 = p.d0 != null ? p.d0 : p.d, d1 = p.d1 != null ? p.d1 : d0;
    if (Math.abs(d1 - d0) > 0.5) {
      const n = Math.max(2, Math.round(p.L / DX));
      for (let i = 0; i < n; i++) {
        const d = d0 + (d1 - d0) * (i + 0.5) / n;
        const j = i === 0 && p.j ? p.j : { type: 'kl', lossless: true, coneK: p.loss != null ? p.loss : 0.2 };
        push({ L: p.L / n, d, role, j });
      }
    } else if (p.packed) {
      // perforated stinger with a packed jacket: two halves with a lossy compliance between them
      const Vj = Math.PI / 4 * ((p.packed.D * MM) ** 2 - (d0 * MM) ** 2) * p.L;
      push({ L: p.L / 2, d: d0, role, j: p.j || { type: 'kl' } });
      push({ L: p.L / 2, d: d0, role, loss: { g: 0.99, k: 0.4, fc: 700, cal: true }, j: { type: 'volume', V: Vj * 0.4, rz: PACK_RZ } });
    } else if (p.L > SEG_MAX && !p.lined && !p.lossFilter) {
      // (was: one segment, or 0.35 / 0.65 above 0.3 m) → ⌈L / 0.1 m⌉ equal segments carrying the same total loss
      const n = Math.ceil(p.L / SEG_MAX - 1e-9), lo = segLoss(p.L > 0.3 ? 2 : 1, n);
      for (let i = 0; i < n; i++) push({ L: p.L / n, d: d0, role, j: i === 0 ? p.j : undefined, loss: lo });
    } else push({ L: p.L, d: d0, role, j: p.j, lined: p.lined || 0, loss: p.lossFilter || null });
  }
  // GraphBuilder.branch puts parts[i].j BEFORE part i; the first part has none
  if (segs.length) delete segs[0].j;
  return { segs, header: Math.max(1, header) };
}

// ── stock baffled silencers (§8.2) ───────────────────────────────────────────
/** port duct of a kit cylinder: the flange grows with the bore (TF-EXP p.27: d_port = 3B/(4.3…4.7) [C]); stock = the table value */
function portD(eng, base) { return eng && eng.kit && eng.bore > 38.5 ? Math.max(base, Math.round(3 * eng.bore / 4.6)) : base; }
/**
 * one-piece welded steel pipe with a removable perforated baffle tube (A35 227 571 + 227 565; APN 6 end piece + damper).
 * eng (optional): kit port duct; restricted versions (kits-2t.js: exHeader Ø, exRestrictor washer Ø at the flange).
 * counterCone (APN community mod "protikonus"): a reverse cone welded into the can ahead of the baffle — a crude reflector.
 */
function stockParts(g, baffle = true, eng = null, { counterCone = null } = {}) {
  const hd = eng && eng.exHeader ? eng.exHeader : g.header;
  const parts = [
    { role: 'port', L: g.portL, d0: portD(eng, g.port), d1: portD(eng, g.port) },
    { role: 'header', L: g.headerL, d0: hd, d1: hd, j: eng && eng.exRestrictor ? { type: 'orifice', d: eng.exRestrictor, cd: 0.8, L: 0.01 } : undefined },
  ];
  if (counterCone) {
    // can entry, then the counter-cone (can Ø → cone exit Ø over its length), a short straight, then the stock baffle
    parts.push({ role: 'can', L: 0.06, d0: g.can, d1: g.can, j: { type: 'kl' } });
    parts.push({ role: 'reflector', L: counterCone.L, d0: g.can, d1: counterCone.d, loss: 0.25 });
    parts.push({ role: 'can', L: Math.max(0.03, g.canL * 0.45 - 0.06 - counterCone.L * 0.5), d0: g.can, d1: g.can, j: { type: 'kl' } });
  } else parts.push(Object.assign({ role: 'can', L: baffle ? g.canL * 0.45 : g.canL, d0: g.can, d1: g.can }, baffle ? {} : { j: { type: 'kl', jet: hd, dh: hd * APN6_SIL.kjet, gain: APN6_SIL.jetG, mix: APN6_SIL.jetMix } }));
  if (baffle) {
    // baffle tube: entry through its perforation (screen), annular shell around it (volume, slight packing of soot), end piece
    parts.push({ role: 'baffle', L: g.canL * 0.3, d0: g.tube, d1: g.tube, j: { type: 'screen', open: g.open, area: g.area } });
    parts.push({ role: 'baffle', L: g.canL * 0.25, d0: g.tube, d1: g.tube, j: { type: 'volume', V: g.shellV, rz: g.rz } });
    parts.push({ role: 'tail', L: g.tailL, d0: g.tail, d1: g.tail, j: { type: 'orifice', d: g.orifice, cd: 0.8, L: 0.02 } });
  } else parts.push({ role: 'tail', L: g.tailL, d0: g.tailOpen, d1: g.tailOpen });
  for (const p of parts) if (p.j === undefined) delete p.j;
  return parts;
}
// APN 6 sport silencers (2T sound round 3): perforated core Ø21–23 (≥ 1.3 × the Ø15.6 stinger, so the stinger and not the
// silencer is the throat; was 17–18) and blanket packing for the 15 SLC too (its canister is no double-skinned homologated one;
// was 'dense'). Before, the steady bearing hiss hid that these pipes radiated less than the stock can [EST; CAL: not quieter than
// stock from 5000 rpm up, tools/tomos-exhaust-test.mjs]
/** dealer pipe without published internals: the TF-EXP rules at the product's inlet Ø and an EST tuned length (§8.3) */
const dealer = (o) => (eng) => chamberFromRules(Object.assign({ Eo: 135, blowdown: 20.5, port: portD(eng, 24) }, o));

const E = 'est', F = 'factory', C = 'community';
// A35 header 0.84 m: CAL (was 0.72): after the intake silencer was retuned below the firing range (INTAKES) the WOT points
// moved to 3.06 Nm @3500 / 1.68 kW @5200 (−12 % / +16 %); 0.84 m gives 3.30 Nm / 1.54 kW (−6 % / +6 %, factory 3.5 / 1.45)
const A35_STOCK = { port: 24, portL: 0.05, header: 24, headerL: 0.84, can: 62, canL: 0.24, tube: 16, open: 0.2, area: 3, shellV: 0.25e-3, rz: 0.6, orifice: 11, tail: 14, tailL: 0.04, tailOpen: 36 };
/**
 * The APN 6 silencer as the parts book draws it (PC-APN6 group 8, PC-APN6S-ALP group 8 'IZPUŠNI GLUŠNIK'), side stations
 * from the 1986 leaflet photograph (the 3D model's profile, src/bikes/tomos_apn6/engine.js): an inlet sleeve Ø46 × 88 mm,
 * a 194 mm cone to Ø76, then a 293 mm cylinder closed by a DISC WITH TWO SHORT TUBES (213.280, held by the through-stud)
 * and the finned end piece 211.697 with TWO HOLES. The elbow 217.749 does not end at the inlet sleeve: past its collar a
 * wider tube runs on INSIDE the cone and lets go in the middle of it. That makes three things the old 'Ø55 × 220 mm can with
 * a perforated tube' (EST before the drawings were read acoustically) did not have:
 *   – the gas column between the tube end and the disc, ≈ 0.39 m closed at both ends: half-wave c/2L ≈ 0.65 kHz, the
 *     nasal 500–900 Hz formant every stock APN 6 recording has at every rpm (build/s2 1/6-octave tables);
 *   – the annulus around the inner tube, a 0.185 m quarter-wave pocket open at the tube end. It TAPERS: √(D² − d²) is 34 mm
 *     inside the sleeve and 34 → 53 mm in the half of the cone that the tube reaches into, so it speaks well above c/4L and
 *     splits the can's half wave. As one uniform Ø41 pocket (two-stroke sound round 3) its quarter wave fell exactly on the
 *     half wave and both rang together as one 830 Hz line, up to 7.8 dB over all the rest of 0.2–4 kHz from the riding
 *     camera at 7100 rpm (recording ≤ 3.4 dB). With the drawn taper the strongest line moves to ≈ 530 Hz, where the
 *     recording has it (536–556 Hz);
 *   – the disc is not welded: it sits loose in the shell on the through-stud. The gap round its rim leaks resistively into the
 *     end cap at the pressure maximum of the half wave;
 *   – twice the outlet area (2 × Ø11.5, was one Ø12), and with the disc and the end piece knocked out ("izbit dušilec") a
 *     Ø40 mm hole at the end of a Ø74 trumpet instead of an Ø18 tail.
 * Elbow 0.40 + inner tube 0.20 m [CAL inside the drawing's ± 60 mm: 0.45 m to the collar and on to the middle of the cone]: the
 * port edge → tube end column (0.65 m) sets where the stock pipe breathes. With 0.60 m the stock can held its charge to
 * 5000 and fell away above 7000, so the APN's tuned chamber had its best gain at 7500 instead of 6000; with 0.65 m the stock
 * power peaks at 5000 rpm, as the factory states.
 * Lengths ± 10 % (photograph), inner tube length / diameter from the drawing's proportions against the Ø46 collar ± 20 %,
 * tube and hole bores ± 15 % [EST from the drawing, disc Ø74]. The leaflet elbow is 0.38 m along its centre line.
 */
// oily soot on the sheet, the rolled seam and the off-axis tubes damp the can's column more than a clean straight pipe [EST; CAL
// on the width of the 500–800 Hz peak]
const SOOT = { g: 0.96, k: 0.45, fc: 2600 };
// the same loss per length when a part is cut into more segments: q = segments' share of the 0.15 m of can the filter was fitted for
const perSeg = (w, q) => ({ g: w.g ** q, k: w.k * q, fc: w.fc });
// can stations: the tube lets go in the middle of the 194 mm cone (Ø46 → 76 outside), the cylinder is 293 mm long
const APN6_SIL = { port: 24, portL: 0.05, header: 24, headerL: 0.4, inner: 29, innerL: 0.2,
  // annulus around the inner tube, from the tube end back to the closed collar: volume-mean equivalent bore √(D² − d²), inner
  // OD 31: front half of the cone (Ø46 → 61), then the sleeve (Ø46 × 88); the can's loss per length
  annulus: [{ L: 0.097, d: 43.8 }, { L: 0.088, d: 34 }].map((q) => ({ ...q, loss: perSeg(SOOT, q.L / 0.15) })),
  // rear half of the cone at its volume-mean bore, then the cylinder as one linear segment (wall: SOOT twice over 0.14 m) and the last 12 mm before the disc
  cone: { L: 0.097, d0: 68, d1: 68 }, wall: { g: SOOT.g ** 1.88, k: 0.67, fc: SOOT.fc }, wallOpen: { g: 0.97, k: 0.28, fc: 2600 }, can: 74, canL: 0.293,
  // rim gap of the loose disc into the end cap: slot resistance 12μL/(πD·h³) ≈ 2.3 × ρc/A of the can at h ≈ 0.5 mm, L ≈ 10 mm
  // [EST: h 0.4–0.6 mm = 1.2–4 ×; the 830 Hz line, levels and band error move by < 1 dB over that range]
  leakL: 0.012, leakR: 2.3,
  tubeD: 11.5, nTube: 2, tubeL: 0.035, capV: 0.13e-3, capL: 0.03, hole: 14, nHole: 2,
  // wallOpen CAL: with less loss the first firings after a throttle snap left the open mouth as single clicks (D9)
  // Strouhal length of the holes' jets: the shear layers at the sharp edges are finer than the hole (½ Ø) [EST, CAL on the
  // 2–8 kHz per-firing envelope]; open: what is left when the disc and end piece are knocked through: the rim of the disc
  // stays in the shell, an opening of ≈ Ø40 [EST 36–74]
  // jetAt/kjet/jetG: with the disc gone the blowdown leaves the Ø29 inner tube as a FREE JET into the can and mixes out over
  // 5–10 Ø (jetMix 8), i.e. at the can's last joint: broadband noise that swells with every pulse, the rasp on the bark. Its
  // turbulence lives on that mixing length; on the eddy size it burst with single refires (D9 clicks after a throttle snap).
  // Eddy size ½ Ø, strength 3 × an orifice edge's [CAL: 2–8 kHz of the open-pipe recording PwnBE58KBPs]
  kdh: 0.5, open: 40, jetAt: 2, kjet: 0.5, jetG: 3, jetMix: 8 };
/** Ø of one round duct with the area of n round ducts Ø d */
const eqD = (d, n) => d * Math.sqrt(n);
/** port, elbow, inner tube, annular side pocket, cone and cylinder; then disc + end piece (stock) or nothing ("izbit dušilec") */
function apn6Parts(eng = null, { baffle = true, counterCone = null } = {}) {
  const g = APN6_SIL, hd = eng && eng.exHeader ? eng.exHeader : g.header, pd = portD(eng, g.port);
  const rest = eng && eng.exRestrictor ? { j: { type: 'orifice', d: eng.exRestrictor, cd: 0.8, L: 0.01 } } : {};
  const parts = [
    { role: 'port', L: g.portL, d0: pd, d1: pd },
    Object.assign({ role: 'header', L: g.headerL, d0: hd, d1: hd }, rest),
    { role: 'header', L: g.innerL, d0: g.inner, d1: g.inner },
    { role: 'pocket', closed: true, segs: g.annulus },
    { role: 'can', L: g.cone.L, d0: g.cone.d0, d1: g.cone.d1, loss: 0.2 },
  ];
  if (counterCone) {
    parts.push({ role: 'can', L: 0.05, d0: g.can, d1: g.can });
    parts.push({ role: 'reflector', L: counterCone.L, d0: g.can, d1: counterCone.d, loss: 0.25 });
    for (let i = 0, L = g.canL - 0.05 - counterCone.L; i < 2; i++) parts.push(Object.assign({ role: 'can', L: L / 2, d0: g.can, d1: g.can }, i ? {} : { j: { type: 'kl' } }));
  } else for (let i = 0, n = baffle ? 1 : 3; i < n; i++) parts.push(Object.assign({ role: 'can', L: (baffle ? g.canL - g.leakL : g.canL) / n, d0: g.can, d1: g.can, lossFilter: baffle ? g.wall : g.wallOpen }, !baffle && i === g.jetAt ? { j: { type: 'kl', jet: g.inner, dh: g.inner * g.kjet, gain: g.jetG, mix: g.jetMix } } : {}));
  if (baffle) {
    parts.push({ role: 'can', L: g.leakL, d0: g.can, d1: g.can, lossFilter: perSeg(SOOT, 0.08), j: { type: 'volume', V: g.capV, rz: g.leakR } });
    parts.push({ role: 'baffle', L: g.tubeL, d0: eqD(g.tubeD, g.nTube), d1: eqD(g.tubeD, g.nTube), j: { type: 'orifice', d: eqD(g.tubeD, g.nTube), dh: g.tubeD * g.kdh, cd: 0.8, L: 0.012 } });
    parts.push({ role: 'baffle', L: g.capL, d0: Math.sqrt(g.capV / g.capL * 4 / Math.PI) / MM, j: { type: 'kl' } });
    parts.push({ role: 'tail', L: 0.014, d0: eqD(g.hole, g.nHole), d1: eqD(g.hole, g.nHole), j: { type: 'orifice', d: eqD(g.hole, g.nHole), dh: g.hole * g.kdh, cd: 0.7, L: 0.006 } });
  } else if (g.open < g.can) parts.push({ role: 'tail', L: 0.02, d0: g.open, d1: g.open });
  // the can has ten times the header's area: the pulse in it is ≈ 1/5 as strong, steepens over metres and not over the
  // 0.3 m that are there, so everything behind the inner tube is read linearly (cheaper; twostroke.js t2LinSeg)
  if (!counterCone) parts.find((q) => q.closed).linRest = true;
  return parts;
}
/** the stock silencer tables (read by the calibration scripts; mutating them changes every later build) */
export const STOCK_GEO = { tomos_a35: A35_STOCK, tomos_apn6: APN6_SIL };
const STOCK_NOTES = (g) => (g.inner ? { headerL: [40, `${E} (leaflet photograph / 3D model centre line)`], inner: [4, `${E} (parts drawing)`], innerL: [60, `${E} (parts drawing)`], can: [3, `${E} (photograph, 3D model)`], canL: [30, `${E} (photograph)`], tubeD: [2, `${E} (parts drawing; CAL to the factory WOT points)`], tubeL: [8, E], hole: [2, `${E} (parts drawing)`], capV: [0.05e-3, E] }
  : { port: [2, E], headerL: [120, `${E} (photo proportions; A35 0.84 CAL to the factory WOT points)`], header: [2, `${E} (US A3 SP Ø26 / GM Ø22 [F])`], canL: [50, E], can: [8, E], tube: [3, E], open: [0.08, E], shellV: [0.1, `${E} L`], orifice: [3, E] });

// every pipe runs finite-amplitude (shock-forming) propagation: the 2T blow-down pulse is ±0.5…1 bar at the port in a stock
// header as much as in a chamber (TF-EXP p.5 [C]); linear acoustics left the stock pipes 7–8 dB short at 2–8 kHz against the
// recordings (CAL, build/tomos-sound/cal: stock APN 6 exhaust alone 2–4 kHz −14.2 → −6.9 dB re 60–200 Hz)
const SHELL_STOCK = { modes: [[1500, 10], [2600, 10]], gain: 0.5 };
// the APN 6 can: a rolled Ø76 × ≈ 0.8 mm steel cylinder. Its in-plane ring modes f_n = (t/√12R²)·√(E/ρ)/2π·n(n²−1)/√(n²+1)
// give 1.9 / 3.1 kHz for n = 4 / 5 (n = 2, 3 below 1 kHz are poor radiators at this size). Low Q (oily soot, rolled seam,
// clamped disc). They ring with every pulse, so this is firing-tied sheet-metal "tin", not hiss: it brings the crank-synchronous
// share of 1–2 kHz from 0.25 to 0.4 (recordings 0.4–0.54). Frequencies ± 10 %, Q and gain CAL
const SHELL_CAN = { modes: [[1750, 6], [2700, 8], [3250, 8]], gain: 8 };
// disc and end piece out: the sheet's rear rim is free, it rings longer and both of its faces radiate (the inside through the
// open mouth) — the tin rasp on top of the bark [EST; CAL on the 2–4 kHz band of the open-pipe recording PwnBE58KBPs; Q 5: with
// Q 8–9 at this level a lone firing after a throttle snap rang long enough to stand out as a click]
const SHELL_OPEN = { modes: [[2150, 5], [2600, 5], [3050, 5], [4100, 5]], gain: 40 };
APN6_SIL.shell = SHELL_CAN; APN6_SIL.shellOpen = SHELL_OPEN; // calibration handles
// 2T sound round 3: a chamber is a bigger, less damped sheet than the stock can, yet it was driven 10 dB less than SHELL_CAN once
// that was fitted to the recordings; the level per mode follows the SL / SLC and Laser / MF pipes on the APN dyno clips
// (rKGcTWPoIcY, lE24ojNPZzY), which are short of 4–8 kHz, not of 2–3 kHz [CAL]
const SHELL_CHAMBER = { modes: [[2100, 25, 0.35], [3300, 20, 0.45], [4700, 14, 2], [5900, 12, 2.2]], gain: 10 };
// thinner / cheaper chrome chambers with an aluminium silencer ring a little higher and longer; homologated pipes are double-
// skinned around the silencer (fewer, damped modes) — all EST (§8.5: calibrate against WWS D7 / fs-127592)
const SHELL_CHROME = { modes: [[2300, 55], [3500, 45], [5000, 40], [6300, 35]], gain: 1.1 };
const SHELL_HOMOLOGATED = { modes: [[1900, 15, 0.7], [3100, 12, 1], [4400, 12, 1.4]], gain: 6 };
const DEALER = 'dealer listing (internals not published: generated from the TF-EXP rules, EST)';
// lettered dimensions on the tomoshop.nl pages are undefined (TUNING-2T.json); D = inlet Ø 28 matches the product name. Reading
// A as the silencer length and B as the chamber body (A + B ≈ the overall length) is an INTERPRETATION used only to place
// the reflector (tuned length ≈ 0.75 × (A + B) for a chamber with a straight silencer behind the stinger) [EST].

const OPTIONS = {
  tomos_a35: [
    { v: 'stock', brand: 'OEM', model: 'A35 silencer 227 571 with baffle tube 227 565', type: 'stock', status: 'stock', confidence: 'low (internals EST)', geo: A35_STOCK,
      parts: (eng) => stockParts(A35_STOCK, true, eng), shell: SHELL_STOCK, tDecay: 2.5, shock: 1,
      sound: 'Stock Tomos Automatic: soft "ring-a-ding" putter at idle, thin buzzy drone at the 3500–4500 rpm launch speed, nasal at top speed.' },
    { v: 'nobaffle', brand: 'OEM', model: 'stock pipe, baffle tube removed (owner mod)', type: 'stock-variant', status: 'mod', confidence: 'low (internals EST)', geo: A35_STOCK,
      parts: (eng) => stockParts(A35_STOCK, false, eng), shell: SHELL_STOCK, tDecay: 2.5, shock: 1,
      sound: 'Baffle out: louder, raspier, more crackle on the overrun; little change in power (the can is not tuned).' },
    { v: 'tecno-bullet', brand: 'Tecno', model: 'Bullet 28 mm (blank, aluminium silencer)', type: 'expansion', status: 'aftermarket', confidence: `low (${DEALER})`, url: 'https://www.tomoshop.nl/en-gb/bullet-exhaust-blank.html', price: 'EUR 45.90',
      parts: dealer({ d1: 28, Lt: 0.84, belly: 2.8, silencer: { L: 0.2, D: 45, core: 17, packed: true } }), shell: SHELL_CHROME, tDecay: 2.5, shock: 1,
      sound: 'The classic cheap A35 "sport pipe": nasal and buzzy below 5000, comes on the pipe near 5500–6000 on stock ports (≈ 9000 with a 65–70 cc kit), ring-ding at idle.' },
    { v: 'tecno-cigar', brand: 'Tecno', model: 'Cigar 28 mm chrome', type: 'expansion', status: 'aftermarket', confidence: `low (${DEALER}; lettered A 300 / B 540 / C 24 / D 28 read as silencer / body / flange / inlet)`, url: 'https://www.tomoshop.nl/en-gb/tecno-28mm-chrome-tomos-a3-a35.html', price: 'EUR 56.90',
      parts: dealer({ d1: 28, Lt: 0.80, belly: 2.5, diffHalf: 6, silencer: { L: 0.26, D: 48, core: 18, packed: true } }), shell: SHELL_CHROME, tDecay: 2.5, shock: 1,
      sound: 'Slim "cigar" chamber: a softer, wider power band than the Bullet, a slightly deeper note from the longer silencer.' },
    { v: 'biturbo-gold', brand: 'Biturbo', model: 'Gold 28 mm (chrome, aluminium silencer)', type: 'expansion', status: 'aftermarket', confidence: `low (${DEALER})`, url: 'https://www.tomoshop.nl/exhaust-biturbo.html', price: 'EUR 45.90',
      parts: dealer({ d1: 28, Lt: 0.86, belly: 2.7, silencer: { L: 0.22, D: 50, core: 18, packed: true } }), shell: SHELL_CHROME, tDecay: 2.5, shock: 1,
      sound: 'Budget chamber tuned a little lower than the Tecno: pulls from about 5000–5500, raspy aluminium silencer.' },
    { v: 'leovince-sito', brand: 'LeoVince', model: 'Sito Plus 730 26 mm (EU homologated)', type: 'expansion', status: 'aftermarket', confidence: `low (${DEALER}; homologated → mild chamber + large packed silencer)`, url: 'https://tomoshop.nl/en-gb/exhaust-tomos-a3-a35-26mm-leovince-sito-plus-730-black-eu.html', price: 'EUR 73.90',
      parts: dealer({ d1: 26, Lt: 0.95, belly: 2.3, stinger: 0.55, silencer: { L: 0.28, D: 62, core: 16, packed: 'dense' } }), shell: SHELL_HOMOLOGATED, tDecay: 2.5, shock: 1,
      sound: 'Road-legal sport pipe: barely louder than stock at idle, a fuller and smoother drone, a mild lift around 5000–5500.' },
    { v: 'homoet-p4', brand: 'Homoet', model: 'P4 28 mm chrome exclusive (hand-made NL, 50–65 cc)', type: 'expansion', status: 'aftermarket', confidence: `low (${DEALER}; Homoet house style from the published 6P: steep cones, big belly)`, url: 'https://www.tomoshop.nl/en-gb/exhaust-tomos-a3-a35-28mm-homoet-p4-chrome-exclusive.html', price: 'EUR 349.50',
      parts: dealer({ d1: 28, Lt: 0.78, belly: 3.0, diffHalf: 8, reflHalf: 14, silencer: { L: 0.2, D: 50, core: 17, packed: true } }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'Serious hand-made chamber for 50–65 cc kits: dead below the band, a hard "bwaaap" when it comes on (≈ 6000–6500 on stock ports, ≈ 9000 with a kit).' },
    { v: 'chamber', brand: '— (VIRTUAL)', model: 'expansion chamber Ø26, tuned 6500 rpm from the TF-EXP rules, packed silencer', type: 'expansion', status: 'virtual', virtual: true, confidence: 'n/a (generated)',
      parts: (eng) => chamberFromRules({ Eo: 135, N: 6500, d1: 26, blowdown: 20.5, port: portD(eng, 24), silencer: { L: 0.2, D: 50, core: 18, packed: true } }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'Generic "sport pipe" for stock 135° ports: the engine comes "on the pipe" around 6500 rpm, sharper and louder; ring-ding at idle.' },
    { v: 'chamber-open', brand: '— (VIRTUAL)', model: 'same chamber, open stinger (no silencer)', type: 'expansion', status: 'virtual', virtual: true, confidence: 'n/a (generated)',
      parts: (eng) => chamberFromRules({ Eo: 135, N: 6500, d1: 26, blowdown: 20.5, port: portD(eng, 24) }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'The chamber without its silencer: loud, hard-edged, the classic tinny 2T "ring" and hiss.' },
  ],
  tomos_apn6: [
    { v: 'stock', brand: 'OEM', model: 'APN 6 exhaust 217.748 with end piece 211.697 + damper (TN-APN6)', type: 'stock', status: 'stock', confidence: 'low (internals EST)', geo: APN6_SIL,
      parts: (eng) => apn6Parts(eng), shell: SHELL_CAN, tDecay: 2.5, shock: 1,
      sound: 'Stock APN 6: muffled putter, fan whine on top, a rounder buzz than the Automatic (manual box, revs held in gear).' },
    { v: 'nobaffle', brand: 'OEM', model: 'damper insert removed ("izbit dušilec", owner mod)', type: 'stock-variant', status: 'mod', confidence: 'low (internals EST)', geo: APN6_SIL,
      parts: (eng) => apn6Parts(eng, { baffle: false }), shell: SHELL_OPEN, tDecay: 2.5, shock: 1,
      sound: 'Knocked-out silencer: the bare can barks like a small trumpet, about 7–10 dB(A) over stock at full throttle, with a tinny rasp on every firing, crackle on the overrun.' },
    { v: 'protikonus', brand: 'community', model: 'stock pipe with a welded-in counter-cone ("protikonus", slo-tech APN 6 thread)', type: 'stock-variant', status: 'mod', confidence: 'low (mod described, no dimensions: cone Ø55 → 22 × 90 mm EST)', geo: APN6_SIL,
      parts: (eng) => apn6Parts(eng, { counterCone: { L: 0.09, d: 22 } }), shell: SHELL_CAN, tDecay: 2.5, shock: 1,
      sound: 'The poor man\'s chamber: the counter-cone throws a pressure wave back at the port — a harder bark and a small kick near 5500–6000.' },
    { v: '15slc', brand: 'Tomos', model: '15 SLC stock pipe (swap; the community\'s recommended APN 6 upgrade)', type: 'expansion', status: 'swap', confidence: 'low (15 SLC internals not published: rules chamber for its 175° / 8200 rpm engine, EST)',
      parts: dealer({ d1: 26, Lt: 0.91, belly: 2.6, silencer: { L: 0.22, D: 55, core: 21, packed: true } }), shell: SHELL_HOMOLOGATED, tDecay: 2.5, shock: 1,
      sound: 'A factory road chamber from the sporty 15 SLC: on the APN\'s 135° ports it wakes up near 5500 rpm, still civil at idle.' },
    { v: 'homoet4p', brand: 'Homoet', model: '4P (4L / 14 family chamber, as on the "Tomos 4L Homoet 4P" video)', type: 'expansion', status: 'aftermarket', confidence: 'low (no published internals: rules chamber, Homoet house style, EST)',
      parts: dealer({ d1: 26, Lt: 0.84, belly: 2.9, diffHalf: 8, reflHalf: 14, silencer: { L: 0.18, D: 50, core: 22, packed: true } }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'Proper Dutch chamber on a 4-speed: ring-ding at idle, a sharp "on the pipe" rush through each gear near 6000.' },
    { v: 'chamber', brand: '— (VIRTUAL)', model: 'expansion chamber Ø26, tuned 6000 rpm from the TF-EXP rules, packed silencer', type: 'expansion', status: 'virtual', virtual: true, confidence: 'n/a (generated)',
      parts: (eng) => chamberFromRules({ Eo: 135, N: 6000, d1: 26, blowdown: 20.5, port: portD(eng, 24), silencer: { L: 0.14, D: 50, core: 23, packed: true } }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'Sport chamber on stock ports: on the pipe near 6000 rpm.' },
  ],
  tomos_d7: [
    { v: 'chamber', brand: '— (EST)', model: 'open racing chamber Ø26, Eo 190° tuned 10,500 rpm (TF-EXP rules)', type: 'expansion', status: 'stock', confidence: 'low (generated from rules)',
      parts: () => chamberFromRules({ Eo: 190, N: 10500, d1: 26, port: 25, blowdown: 30, belly: 3.0 }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'Open chamber of a 1962 works racer: screaming above 9000 rpm, ring-ding and spitting below the pipe.' },
    { v: 'homoet6p', brand: 'Homoet', model: '6P (Kreidler "12,5 pk") geometry, TF-EXP p.31, perforated packed stinger', type: 'expansion', status: 'reference', confidence: 'medium (published geometry)',
      parts: () => homoet6P({ port: 25, packed: true }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'A real published 50 cc race chamber (tuned ≈ 11k for Eo 190°), packed stinger: slightly softer edge.' },
    { v: 'homoet6p-open', brand: 'Homoet', model: '6P geometry, open stinger', type: 'expansion', status: 'reference', confidence: 'medium (published geometry)',
      parts: () => homoet6P({ port: 25, packed: false }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
      sound: 'Homoet 6P with an unpacked stinger.' },
  ],
};
// the A35 can also wear the published Homoet 6P (mismatched: tuned far above what 135° ports can use — a demonstration)
OPTIONS.tomos_a35.push({ v: 'homoet6p', brand: 'Homoet', model: '6P race chamber (TF-EXP p.31) on stock A35 ports — mismatch demo', type: 'expansion', status: 'reference', confidence: 'medium (published geometry)',
  parts: (eng) => homoet6P({ port: portD(eng, 24), packed: true }), shell: SHELL_CHAMBER, tDecay: 2.5, shock: 1,
  sound: 'Tuned for ≈ 11k on 190° ports: on 135° ports it never comes on the pipe — loud, but slower than the stock can at the bottom. With the Parmakit 70 cc (186°) it finally works.' });

export const TWO_STROKES = new Set(Object.keys(OPTIONS));

export function twoStrokeOptions(bikeId) {
  const list = (OPTIONS[bikeId] || []).map((o) => {
    const parts = o.parts(null);
    const Lt = tunedLength(parts);
    return {
      id: `${bikeId}-${o.v}`, name: o.v === 'stock' ? `Stock (OEM) — ${o.model}` : `${o.brand} ${o.model}`, brand: o.brand, model: o.model,
      kind: o.type === 'stock' ? 'stock' : o.type === 'stock-variant' ? 'stock-variant' : o.type === 'expansion' ? 'full-system' : 'slip-on',
      type: o.type, status: o.status, virtual: !!o.virtual, confidence: o.confidence, core: o.type === 'expansion' ? 'expansion-chamber' : 'baffled', packing: null,
      sound: o.sound || '', materials: o.type === 'expansion' ? '1 mm steel sheet (EST)' : 'welded steel pipe', geometry: { parts, tunedLength_m: Lt || null }, geometryNotes: o.geo ? STOCK_NOTES(o.geo) : {},
      provenance: `src/audio/physical/networks-2t.js · ${bikeId} · ${o.v} (TWO-STROKE-DESIGN.md §8${Lt ? `; L_t ${(Lt * 1000).toFixed(0)} mm` : ''})`,
      urls: o.url ? [o.url] : [], price: o.price || null, catalogueSim: null, knobs: {},
    };
  });
  list.push({
    id: `${bikeId}-straight`, name: 'Straight pipe (no silencer) — reference', brand: '—', model: 'open header', kind: 'virtual', type: 'virtual',
    status: 'virtual', virtual: true, confidence: 'n/a', core: null, packing: null,
    sound: 'Physics reference: the stock header ending in open air.', materials: '', geometry: {}, geometryNotes: {},
    provenance: 'virtual reference (no product)', urls: [], catalogueSim: null, knobs: {},
  });
  return list;
}

export function buildTwoStroke(GB, eng, optionId, knobs = {}) {
  const bikeId = eng.id, opts = twoStrokeOptions(bikeId);
  const opt = opts.find((o) => o.id === optionId) || opts[0];
  const v = opt.id.slice(bikeId.length + 1);
  const raw = OPTIONS[bikeId].find((o) => o.v === v) || null;
  const G = new GB({ name: eng.name || bikeId });
  const p = G.port(0);
  let parts, shell = SHELL_STOCK, tDecay = 2.5, shock = null;
  if (raw) { parts = raw.parts(eng); shell = raw.shell; tDecay = raw.tDecay || 2.5; shock = raw.shock != null ? raw.shock : null; }
  else { const pd = portD(eng, 24); parts = [{ role: 'port', L: 0.05, d0: pd, d1: pd }, { role: 'header', L: 0.45, d0: pd, d1: pd }]; }
  // a closed side pocket (the annulus around an inner tube) splits the pipe at a node: main pipe → node → rest, node → pocket
  const at = parts.findIndex((q) => q.closed), up = compileParts(at > 0 ? parts.slice(0, at) : parts);
  const down = at > 0 ? compileParts(parts.slice(at + 1)).segs : null, segs = down ? [...up.segs, ...down] : up.segs, header = up.header;
  const last = segs[segs.length - 1];
  const o = G.outlet(last.d, 0);
  if (down) {
    // the jet leaving the inner tube loses its head in the can (Borda–Carnot ≈ (1 − σ)², σ = 0.2), back-flow into it 0.5
    const n = G.node('kl', { Kc: 0.6, Kd: 0.5 });
    G.branch(p, n, up.segs, { popJ: 0, muffler0: header });
    G.branch(n, o, down);
    G.branch(n, G.node('kl', { Kc: 0, Kd: 0 }), parts[at].segs.map((q) => ({ L: q.L, d: q.d, role: 'pocket', loss: q.loss || null })), { role: 'pocket' });
  } else G.branch(p, o, segs, { popJ: 0, muffler0: header });
  const Lt = tunedLength(parts);
  G.note(`${segs.length} segments from ${parts.length} parts${Lt ? `, tuned length ${(Lt * 1000).toFixed(0)} mm (port edge → reflector middle)` : ''} (EST geometry, TWO-STROKE-DESIGN §8)`);
  const g = G.done();
  // the pocket is a short closed stub: always small-signal; the parts behind it when the pipe says so (parts[at].linRest)
  if (down) for (const b of g.branches.slice(parts[at].linRest ? 1 : 2)) for (const q of b.segs) q.lin = 1;
  g.shell = shell; g.tDecay = tDecay; if (shock != null) g.shock = shock; g.shockLoss = SHOCK_LOSS;
  g.meta = Object.assign(g.meta, { optionId: opt.id, name: opt.name, brand: opt.brand, virtual: opt.virtual, core: opt.core, knobs, provenance: opt.provenance, catalogueSim: null, parts, tunedLength: Lt });
  return g;
}

// ── intakes (§9): carb bores [F]; runner, box and snorkel EST ────────────────
const INTAKES = {
  tomos_a35: {
    // CAL (build/tomos-sound/cal, fs-699628 tilt): the first guess 0.4 L + Ø14 × 80 mm snorkel is a Helmholtz resonator at
    // ≈ 112 Hz, right on the 85–90 Hz firing line at 5000–5300 rpm: the intake then radiated as much as the exhaust and the
    // 60–200 Hz band sat 8 dB above the recording. A silencer is tuned BELOW the firing range: 0.8 L + Ø12 × 120 mm → ≈ 51 Hz.
    geo: { runnerL: 0.05, runnerD: 20, carbD: 12, bodyL: 0.05, bodyD: 18, boxL: 0.8, snorkelL: 0.12, snorkelD: 12 },
    notes: 'reed block + manifold Ø20 × 50 mm, Dell\'Orto SHA 14/12 (12 mm throttle bore) [F], intake silencer 219.373-type box ≈ 0.8 L with snorkel Ø12 × 120 mm (EST; Helmholtz ≈ 51 Hz, below the firing range: CAL against fs-699628)',
    options: [
      { v: 'stock', name: 'Stock intake silencer + filter', mouthGain: 1, hissGain: 1 },
      { v: 'open', name: 'Intake silencer removed, open filter (owner mod)', mouthGain: 2.2, hissGain: 1.8, open: true },
    ],
  },
  tomos_apn6: {
    // the APN air cleaner is "built into the frame" (OM-APN4 [F]): a large pressed-steel volume, EST 1.5 L + Ø16 × 100 mm inlet
    // (Helmholtz ≈ 59 Hz, below the firing range; was 0.35 L / Ø14 × 80 ≈ 120 Hz = on the 5000 rpm firing line, CAL as the A35)
    geo: { runnerL: 0.06, runnerD: 18, carbD: 12, bodyL: 0.05, bodyD: 18, boxL: 1.5, snorkelL: 0.10, snorkelD: 16 },
    notes: 'piston-port manifold Ø18 × 60 mm, Bing 1/12/346 (12 mm) [F], dry air cleaner in the frame (OM-APN4 [F]) ≈ 1.5 L with a Ø16 × 100 mm inlet (EST)',
    options: [
      { v: 'stock', name: 'Stock air filter box', mouthGain: 1, hissGain: 1 },
      { v: 'open', name: 'Filter box removed (owner mod)', mouthGain: 2.2, hissGain: 1.8, open: true },
    ],
  },
  tomos_d7: {
    geo: { runnerL: 0.04, runnerD: 22, carbD: 22, bodyL: 0.07, bodyD: 24, boxL: 0, snorkelL: 0.05, snorkelD: 30 },
    notes: 'rotary-disc inlet Ø22 × 40 mm, Dell\'Orto Φ 22 [F], open bellmouth (EST)',
    options: [{ v: 'stock', name: 'Open bellmouth (racer)', mouthGain: 1.6, hissGain: 1.5, open: true }],
  },
};

export function twoStrokeIntakeOptions(bikeId) {
  const t = INTAKES[bikeId]; if (!t) return [];
  return t.options.map((o) => ({ id: `${bikeId}-intake-${o.v}`, name: o.name, sound: '', jetting: 0, sim: { honk_scale: o.mouthGain, hiss_scale: o.hissGain }, provenance: `src/audio/physical/networks-2t.js · ${bikeId} intake · ${o.v} (EST: ${t.notes})` }));
}

/** manifold → carb slide (throttle orifice) → carb body → [filter screen → intake silencer box] → snorkel / bellmouth */
export function buildTwoStrokeIntake(GB, eng, intakeId) {
  const t = INTAKES[eng.id] || INTAKES.tomos_a35;
  const o = t.options.find((x) => `${eng.id}-intake-${x.v}` === intakeId) || t.options[0];
  const g = t.geo, G = new GB({ name: 'intake' }); G.hot = false;
  const carbD = eng.carb && eng.carb.boreMm || g.carbD;
  // a bigger carburettor (kits-2t.js) brings its own body and a manifold to match (Ø bore + 6 / + 4 mm, EST)
  const bodyD = carbD > g.carbD + 0.5 ? Math.max(g.bodyD, carbD + 6) : g.bodyD, runD = carbD > g.carbD + 0.5 ? Math.max(g.runnerD, carbD + 4) : g.runnerD;
  const parts = eng.intakeRestrictor ? [
    // restricted versions: a restrictor in the intake rubber between the reed block / port and the carb (kits-2t.js)
    { L: g.runnerL * 0.6, d: runD, role: 'runner' },
    { L: g.runnerL * 0.4, d: runD, role: 'runner', j: { type: 'orifice', d: eng.intakeRestrictor, cd: 0.8, L: 0.015 } },
  ] : [{ L: g.runnerL, d: runD, role: 'runner' }];
  parts.push({ L: g.bodyL, d: bodyD, role: 'boot', j: { type: 'orifice', d: carbD, cd: 0.8, L: 0.02, throttle: true } });
  let outD = g.snorkelD;
  if (o.open || !g.boxL) { outD = Math.max(bodyD + 6, 28); parts.push({ L: 0.03, d: outD, role: 'snorkel', j: { type: 'screen', open: 0.6 } }); }
  else {
    parts.push({ L: 0.04, d: 50, role: 'plenum', j: { type: 'screen', open: 0.5 } });
    parts.push({ L: g.snorkelL, d: g.snorkelD, role: 'snorkel', j: { type: 'volume', V: g.boxL * 1e-3 } });
  }
  G.branch(G.port(0), G.outlet(outD, 2), parts);
  const net = G.done();
  net.mouthGain = o.mouthGain; net.hissGain = o.hissGain;
  net.meta = { intakeId: `${eng.id}-intake-${o.v}`, name: o.name, provenance: `src/audio/physical/networks-2t.js · ${eng.id} intake (${t.notes})` };
  return net;
}
