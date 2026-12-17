// ─────────────────────────────────────────────────────────────────────────────
// Exhaust + intake NETWORKS of the two multi-cylinder friends' bikes (BMW F 900 XR 2020–24, Yamaha FZ6-S Fazer S1
// 2005), with their real aftermarket options. Compiled by networks.js (which dispatches here for these two ids) into
// the waveguide graphs run by multicyl.js. Main-thread only (never loaded by the worklet).
//
// Every product row cites its research file; every geometry is EST (no maker publishes header lengths, box volumes
// or silencer internals) unless tagged. Tag vocabulary: research/INDEX.md (oem-manual · oem-brochure · fiche ·
// aftermarket-spec · derived · EST ± · CAL = calibrated here against the proxy recordings / OEM torque, see
// tools/engine-lab.calibrate-multi.mjs and research/sounds/CALIBRATION.md §10).
//
// Sources:
//   F 900 XR: research/bmw-f900xr/{MODELING-SHEET.md §4, references/sound/EXHAUSTS.json, SOURCES.md};
//             Arrow / Remus rows: retailer fitment listings checked 2026-12-17 (urls on the rows).
//   FZ6:      research/yamaha-fz6-fazer/{MODELING-SHEET.md §5.2 + §6, VERIFICATION.md, fiche …_0014_EXHAUST.gif}.
//
// 4→2 PAIRING OF THE FZ6 HEADER (MULTI-CYLINDER-DESIGN.md §4.3, open question). Default '12-34', derived from the
// fiche drawing 5VX1351-C120 (exhaust pipe comp. 1, 5VX-14602-00): the four primaries drop from the ports without
// crossing and enter the two lobes of the 4→2 collector as two ADJACENT pairs (the four slip-joint bands under the
// engine run in port order, with the larger gap between the 2nd and 3rd), and Yamaha's press release names a
// "connecting pipe between the No. 2 and No. 3 pipes" — a link that would be redundant if 2 and 3 already merged.
// Confidence medium-low (a line drawing, not a dimensioned part). '14-23' (the textbook 360°-pair layout) stays
// selectable as the knob `pairing`; tools/engine-lab.calibrate-multi.mjs reports both fingerprints (the bracket).
// Bracket result (CALIBRATION.md §10, seeds 11–14): with '12-34' the R6 idle non-firing/firing stays in the inline-4
// band (−14.6…−18.8 dB) and the strongest non-firing order is k ≡ 2 (mod 4) every time, as on the recordings; '14-23'
// scatters (−3.4…−19.1 dB) and its strongest non-firing order is k ≡ 1/3 (mod 4) in half the runs. Cruise is a draw.
// ─────────────────────────────────────────────────────────────────────────────
import { GraphBuilder, header, catalyst, reflectiveCan, straightCan } from './networks.js';

const MM = 0.001;

// ── calibrated geometry (EST ± from the research files; CAL = moved inside its ± by the calibration) ──────────────
export const F900_GEOM = {
  hA: 0.715, hB: 0.678, hID: 39.6,   // headers: 42 OD (EST ±4) × 650 ±150 mm (photo); unequal by routing (EST; CAL lengths)
  boxV: 3.3e-3,                         // under-engine pre-silencer + cat box, 255 mm long (photo ±40) → 3.3 L (EST 2–4 L; CAL)
  catFace: 90, catL: 0.08,              // 3-way monolith Ø90 × 80 mm, 400 cpsi (EST: no BMW data)
  linkL: 0.40, linkID: 47,              // link 51 OD (clamp D = 53 mm, fiche 18_1765) × 0.45 m (photo ±0.1)
  canL: 0.51, canD: 125, tailD: 40,     // rear silencer 510 mm (photo ±40), Ø140 faceted → Ø125 internal eq. (EST)
  tubeD: 32, lined: 0.6, // inter-chamber tubes / lining of the rear silencer (EST; CAL M9: stock ≈ 4–6 dB(A) under a plain slip-on)
};
export const FZ6_GEOM = {
  Lp: [0.467, 0.431, 0.441, 0.477], pID: 29.6, // primaries 32 OD ±3 × 0.45 ±0.10 m; outer (#1/#4) longer (EST; CAL)
  balAt: 0.15, balD: 20, balL: 0.08,    // No.2–No.3 connecting pipe (PR03a; size EST 20 × 80 mm, 0.15 m from the ports)
  Ls: [0.214, 0.224], sID: 39,          // secondaries 42 OD ±4 × 0.25 ±0.08 m (EST; CAL)
  catPipe: 0.85, cID: 46, catFace: 80,   // collector + rising catalyst pipe 5VX-14740-00: 50 OD ±5 × 1.0 ±0.2 m; Ø80 × 80 mm (EST)
  box1: 3.0e-3, box2: 3.6e-3,           // underseat shell 5VX-14710-00: 330 × 250 × 150 mm, 6–8 L → 2 sub-volumes (EST)
  stubD: 32, stubL: 0.12,               // two outlet stubs (fiche ref 11 + Commons photo) Ø32 × 0.12 (EST)
  tubeD: 38, tubeL: 0.14,              // internal box-1 → box-2 tube (EST; used only by the lumped variant, boxL1 = 0)
  // distributed shell chambers: the 330 mm shell split into two chambers of 0.14 + 0.16 m (Ø165 / Ø169 equivalent at
  // box1 / box2) separated by a perforated baffle = one Ø60 orifice (Cd 0.75, 20 mm; EST, CAL fz6-fix: stock k4 leads
  // to the redline, Lextek / LeoVince / decat louder than stock, R6 cruise 6429 non-firing in band). boxL1 = 0 → the
  // old lumped two-volume box (ideal 24 dB/oct low-pass).
  // baffleD 60 → 70 (fz6-cruise-tone 2026-12-17): with Ø60 the stock model had 5–8 dB too little 500 Hz–1 kHz re
  // 125–500 Hz against every stock inline-4 idle (R6 ×3, ZX-6R) and the R6 road-load cruises; Ø70 (the open area of a
  // Ø165 baffle at ≈ 18 % porosity) brings it within ≈ 3 dB. Ø75 matched 0.5–1 kHz 2 dB better but let the shell pass
  // k8 above k4 at 9000 (exhaust-only k4 − k8: Ø60 +5, Ø65 +2, Ø70 0, Ø75 −3 dB) — Ø70 is the compromise.
  boxL1: 0.14, boxL2: 0.16, baffleD: 70, baffleL: 0.02,
  // CPU (fz6-fix): the catalyst's 30 mm entry / exit cones are folded into the riser and the monolith faces (same
  // lengths, abrupt Ø46 → Ø80 steps; differs from the 4-segment catalyst() only above ≈ 2 kHz). false → catalyst().
  catMerge: true,
};

/** dB-killer insert at a can outlet: a perforated restrictor tube = non-linear orifice (Cd 0.8) of ~half the tip area */
/** dB-killer / homologation-insert orifice ratios (d_orifice / d_tail; EST, CAL M9 loudness ordering) */
export const KR = { akra: 0.8, remus: 0.75, arrow: 0.78 };
function killer(dMm, r = 0.66) { return { L: 0.06, d: dMm, role: 'tail', j: { type: 'orifice', d: dMm * r, cd: 0.8, L: 0.06 } }; }

// ── BMW F 900 XR ────────────────────────────────────────────────────────────────────────────────────────────────
// stock: 2 headers → under-engine pre-silencer + 3-way cat box (one-piece manifold 18 51 8 394 361) → link → underfloor
// RH rear silencer 18 51 8 565 022 (reflective multi-chamber) → end cap 18 51 8 358 802 (fiche 18_1765).
function f900(eng, can, o = {}, P = F900_GEOM) {
  const G = new GraphBuilder({ name: 'BMW F 900 XR' });
  const pA = G.port(0), pB = G.port(1);
  const box = G.node('volume', { V: o.open ? 0.4e-3 : P.boxV });
  G.branch(pA, box, header(P.hA, P.hID), { popJ: 0 });
  G.branch(pB, box, header(P.hB, P.hID), { popJ: 0 });
  G.note(`headers 2 × Ø${P.hID} ID (42 OD EST ±4), ${P.hA} / ${P.hB} m to the box (photo ±0.15 m; B longer by routing, EST)`);
  G.note(`under-engine pre-silencer/cat box ${(P.boxV * 1e3).toFixed(1)} L (255 mm box, photo; volume EST ±0.8 L, CAL)`);
  if (o.open) {
    const out = G.outlet(50, 0);
    G.branch(box, out, [{ L: 0.3, d: 47, role: 'collector' }]);
    return G.note('straight: collector box into open air (virtual physics reference)');
  }
  const cat = o.decat ? [{ L: 0.12, d: 50, role: 'link' }] : catalyst(P.catFace, P.catL, P.linkID);
  G.note(o.decat ? 'catalyst element removed (straight Ø50 sleeve in the box)' : `3-way catalyst Ø${P.catFace} × ${P.catL * 1e3} mm, 400 cpsi (EST)`);
  const linkD = can.linkID || P.linkID;
  const parts = [...cat, { L: can.linkL || P.linkL, d: linkD, role: 'link' }];
  if (can.preV) parts.push({ L: 0.12, d: 70, role: 'chamber', lined: 0.6 }); // slip-on's own pre-muffler (Akrapovič)
  parts.push(...can.parts);
  const out = G.outlet(can.outD, 0);
  G.branch(box, out, parts);
  for (const n of can.notes) G.note(n);
  return G;
}

// ── Yamaha FZ6-S Fazer S1 ───────────────────────────────────────────────────────────────────────────────────────
// stock: 4-into-2-into-1 header 5VX-14602-00 with the No.2–No.3 connecting pipe → rising catalyst pipe 5VX-14740-00 →
// underseat shell silencer 5VX-14710-00 with two outlet stubs (fiche 5VX1351-C120, MODELING-SHEET §5.2).
function fz6Header(G, pairing, P, o = {}) {
  const p = [G.port(0), G.port(1), G.port(2), G.port(3)]; // cylinders #1 #2 #3 #4, numbered from the left
  const mA = G.node('kl'), mB = G.node('kl'), coll = G.node('kl');
  const pair = pairing === '14-23' ? [mA, mB, mB, mA] : [mA, mA, mB, mB];
  const Lp = o.Lp || P.Lp, d = o.pID || P.pID;
  if (o.noBalance) {
    for (let i = 0; i < 4; i++) G.branch(p[i], pair[i], header(Lp[i], d, 'primary'), { popJ: 0 });
  } else {
    const b2 = G.node('kl'), b3 = G.node('kl');
    G.branch(p[0], pair[0], header(Lp[0], d, 'primary'), { popJ: 0 });
    G.branch(p[1], b2, [{ L: P.balAt * 0.4, d, role: 'primary' }, { L: P.balAt * 0.6, d, role: 'primary' }], { popJ: 0 });
    G.branch(b2, pair[1], [{ L: Lp[1] - P.balAt, d, role: 'primary' }]);
    G.branch(p[2], b3, [{ L: P.balAt * 0.4, d, role: 'primary' }, { L: P.balAt * 0.6, d, role: 'primary' }], { popJ: 0 });
    G.branch(b3, pair[2], [{ L: Lp[2] - P.balAt, d, role: 'primary' }]);
    G.branch(p[3], pair[3], header(Lp[3], d, 'primary'), { popJ: 0 });
    G.branch(b2, b3, [{ L: P.balL, d: P.balD, role: 'balance' }], { balance: true });
  }
  const Ls = o.Ls || P.Ls, sd = o.sID || P.sID;
  G.branch(mA, coll, [{ L: Ls[0], d: sd, role: 'secondary' }]);
  G.branch(mB, coll, [{ L: Ls[1], d: sd, role: 'secondary' }]);
  G.note(`4-2-1, pairing ${pairing === '14-23' ? '1+4 / 2+3 (knob; textbook 360° pairs)' : '1+2 / 3+4 (derived from fiche 5VX1351-C120, medium-low confidence)'}; primaries Ø${d} ID × ${Lp.join('/')} m (EST)${o.noBalance ? '' : `, No.2–No.3 connecting pipe Ø${P.balD} × ${P.balL * 1e3} mm (PR03a; size EST)`}, secondaries Ø${sd} × ${Ls.join('/')} m (EST)`);
  return coll;
}
function fz6(eng, can, o = {}, P = FZ6_GEOM) {
  const G = new GraphBuilder({ name: 'Yamaha FZ6 Fazer S1' });
  const pairing = o.pairing || eng.exhaustPairing || '12-34';
  const coll = fz6Header(G, pairing, P, o.header || {});
  if (o.open) {
    const out = G.outlet(46, 0);
    G.branch(coll, out, [{ L: 0.5, d: 46, role: 'collector' }]);
    return G.note('straight: collector into open air (virtual physics reference)');
  }
  let riser;
  if (!o.decat && P.catMerge) {
    const c4 = catalyst(P.catFace, 0.08, P.cID), cone = c4[0].L / 2;
    riser = [{ L: P.catPipe * 0.45 + cone, d: P.cID, role: 'link' },
      { ...c4[1], L: c4[1].L + cone }, { ...c4[2], L: c4[2].L + cone },
      { L: P.catPipe * 0.45 + cone, d: P.cID, role: 'link' }];
  } else {
    const cat = o.decat ? [{ L: 0.12, d: P.cID, role: 'link' }] : catalyst(P.catFace, 0.08, P.cID);
    riser = [{ L: P.catPipe * 0.45, d: P.cID, role: 'link' }, ...cat, { L: P.catPipe * 0.45, d: P.cID, role: 'link' }];
  }
  G.note(o.decat ? 'catalyst element removed from the rising pipe' : `rising catalyst pipe Ø${P.cID} ID × ${P.catPipe} m with a Ø${P.catFace} × 80 mm monolith (EST)`);
  if (can.stock && P.boxL1) {
    // DISTRIBUTED shell chambers (same volumes as the lumped nodes): a chamber of length L and the box's volume, so the
    // silencer keeps its expansion-chamber pass bands (kL = nπ) and a bounded transmission loss (≈ 20·log10(m/2) per
    // chamber, m = area ratio). Lumped volume nodes are ideal 12 dB/oct low-passes with no box modes: the stock
    // insertion loss grew from 14 dB at 4500 to 34–40 dB at 8–12k and the FZ6 got QUIETER towards the redline
    // (fz6-fix 2026-12-17).
    const chD = (V, L) => Math.sqrt(4 * V / (Math.PI * L)) / 1e-3;
    const v2 = G.node('kl', { Kc: 0.3, Kd: 0.6 });
    G.branch(coll, v2, [...riser,
      { L: P.boxL1, d: chD(P.box1, P.boxL1), role: 'chamber' },
      ...(P.baffleD ? [] : [{ L: P.tubeL, d: P.tubeD, role: 'tube' }]),
      { L: P.boxL2, d: chD(P.box2, P.boxL2), role: 'chamber', j: P.baffleD ? { type: 'orifice', d: P.baffleD, cd: 0.75, L: P.baffleL || 0.02 } : { type: 'kl' } }]);
    const oA = G.outlet(P.stubD, 0), oB = G.outlet(P.stubD, 1);
    G.branch(v2, oA, [{ L: P.stubL, d: P.stubD, role: 'tail' }]);
    G.branch(v2, oB, [{ L: P.stubL + 0.01, d: P.stubD, role: 'tail' }]);
    return G.note(`underseat shell: 2 distributed chambers ${(P.box1 * 1e3).toFixed(1)} L × ${P.boxL1} m + ${(P.box2 * 1e3).toFixed(1)} L × ${P.boxL2} m ${P.baffleD ? `behind a perforated baffle (Ø${P.baffleD} orifice eq.)` : `linked by a Ø${P.tubeD} × ${P.tubeL} m tube`}, 2 outlet stubs Ø${P.stubD} × ${P.stubL} m (EST)`);
  }
  if (can.stock) {
    const v1 = G.node('volume', { V: P.box1 }), v2 = G.node('volume', { V: P.box2 });
    G.branch(coll, v1, riser);
    G.branch(v1, v2, [{ L: P.tubeL, d: P.tubeD, role: 'tube' }]);
    const oA = G.outlet(P.stubD, 0), oB = G.outlet(P.stubD, 1);
    G.branch(v2, oA, [{ L: P.stubL, d: P.stubD, role: 'tail' }]);
    G.branch(v2, oB, [{ L: P.stubL + 0.01, d: P.stubD, role: 'tail' }]);
    return G.note(`underseat shell box ${(P.box1 * 1e3).toFixed(1)} + ${(P.box2 * 1e3).toFixed(1)} L linked by a Ø${P.tubeD} tube, 2 outlet stubs Ø${P.stubD} × ${P.stubL} m (EST)`);
  }
  // aftermarket underseat cans replace muffler 5VX-14710-00 + protector; the catalyst pipe stays (unless o.decat)
  if (can.twin) {
    const y = G.node('kl'), oA = G.outlet(can.outD, 0), oB = G.outlet(can.outD, 1);
    G.branch(coll, y, [...riser, { L: 0.12, d: P.cID, role: 'link' }]);
    G.branch(y, oA, [{ L: 0.10, d: can.linkID || 40, role: 'link' }, ...can.parts()]);
    G.branch(y, oB, [{ L: 0.11, d: can.linkID || 40, role: 'link' }, ...can.parts()]);
  } else {
    const out = G.outlet(can.outD, 0);
    G.branch(coll, out, [...riser, { L: 0.15, d: P.cID, role: 'link' }, ...can.parts()]);
  }
  for (const n of can.notes) G.note(n);
  return G;
}

// ── catalogue rows (EXHAUSTS.md fields) + the graph each one builds ─────────────────────────────────────────────
// sim.dB = the research files' expected level vs stock (maker / owner statements); used only by the loudness check.
// FZ6 cans (SC is used by the FZ6 rows only): straightCan's 40 mm unperforated core lead is folded into the first
// perforated core segment (same core Ø, so the junction between them was transparent; one segment less per can for the
// inline-4's CPU budget, fz6-fix 2026-12-17).
const fz6Can = (Lc, Dc, core, out) => { const c = straightCan(Lc, Dc, core, out); return [{ ...c[1], L: c[1].L + c[0].L }, ...c.slice(2)]; };
const SC = (Lc, Dc, core, out, kill, extra = []) => () => [...fz6Can(Lc, Dc, core, out), ...(kill ? [killer(out)] : []), ...extra];

const F900_OPTIONS = [
  { v: 'stock', brand: 'OEM', model: 'BMW 18 51 8 394 361 manifold (pre-silencer + 3-way cat) + rear muffler 18 51 8 565 022', type: 'stock', status: 'oem', confidence: 'medium (fiche + photo; internals EST)', weightKg: 6.8, dB: { value: 92, method: 'stationary ECE R41 (secondary database, unverified)' },
    sound: 'Loping 270/450 "V2-like" lope at idle, deep for a 900 twin; quiet-ish, smooth hard-edged bark towards 9000 (BMW PK2019: "similar to that of a 90-degree V2").',
    src: 'research/bmw-f900xr/references/sound/EXHAUSTS.json stock', urls: [],
    can: () => ({ outD: F900_GEOM.tailD, parts: reflectiveCan(F900_GEOM.canL, F900_GEOM.canD, F900_GEOM.linkID, F900_GEOM.tubeD, F900_GEOM.tailD, 3, F900_GEOM.lined), notes: [`rear silencer 510 mm (photo ±40), Ø125 internal eq., 3 reflective chambers linked by Ø${F900_GEOM.tubeD} tubes, lining ${F900_GEOM.lined}, tail Ø${F900_GEOM.tailD} (EST; CAL M9)`] }) },
  { v: 'akrapovic-ti', brand: 'Akrapovič', model: 'Slip-On Line (Titanium) S-B9SO1-HAPLT', type: 'slip-on', status: 'current (2020–24)', confidence: 'high (maker codes/weights); geometry EST', weightKg: 5.8, dB: { value: null, method: 'EC/ECE type approved; maker dyno +0.6 kW @ 7400' }, sim: { dB: 2 },
    sound: 'Titanium straight-through with its own stainless pre-muffler and link: deeper, rounder lope and more half-order punch than stock, still road-legal polite (EC approved).',
    src: 'research/bmw-f900xr/references/sound/EXHAUSTS.json options[0]', urls: ['https://www.chromeburner.com/eu/en/akrapovic-slip-on-line-titanium-f900r-xr-2020-s-b9so1-haplt', 'https://www.rideapart.com/news/440836/bmw-f-900-new-akrapovic-exhaust/'],
    can: () => ({ outD: 52, linkID: 48, parts: [...straightCan(0.36, 105, 48, 52), killer(52, KR.akra)], notes: [`Akrapovič Slip-On Line: stainless link Ø48, Ti straight-through can 360 × Ø105, core Ø48, fixed homologation insert Ø${(52 * KR.akra).toFixed(0)} (EST: maker publishes no dimensions)`] }) },
  { v: 'sc-conic', brand: 'SC-Project', model: 'Conic titanium slip-on B36D-34T (2025–26 fitment; shown on the 2020–24 engine)', type: 'slip-on', status: 'current (2025–26)', confidence: 'medium (maker code/weight; years differ from the default bike)', weightKg: 4.3, dB: { value: null, method: 'Euro 5+ approved with removable dB killer (maker)' }, sim: { dB: 3 }, knobs: { killer: 1 },
    sound: 'Short conical titanium straight-through: raspier, louder twin bark; killer out = open race tone.',
    src: 'research/bmw-f900xr/references/sound/EXHAUSTS.json options[2]', urls: ['https://shop.sc-project.com/en/brands/bmw/f-900-xr-2025/b36d-34t-conic-titanium-exhaust'],
    can: (k) => ({ outD: 54, parts: [...straightCan(0.30, 100, 50, 54), ...(k.killer !== 0 ? [killer(54)] : [])], notes: [`SC-Project Conic: conical Ti straight-through 300 × Ø100 eq., core Ø50, tip Ø54 (EST), dB killer ${k.killer !== 0 ? 'in' : 'OUT'}`] }) },
  { v: 'mivv-xm1', brand: 'Mivv', model: 'X-M1 titanium slip-on B.037.LC4T', type: 'slip-on', status: 'current (2020–26)', confidence: 'high (maker code/weight); geometry EST', weightKg: 2.2, dB: { value: null, method: 'Euro 5 approved (maker)' }, sim: { dB: 3 }, knobs: { killer: 1 },
    sound: 'Very short, light titanium can (2.2 kg vs 6.8 stock): the most open, crackly half-order bark of the road-legal options.',
    src: 'research/bmw-f900xr/references/sound/EXHAUSTS.json options[3]', urls: ['https://mivv.com/en/exhaust/b-037-lc4t-bmw-f-900-xr-2025/', 'https://mivv.com/en/exhaust/b-037-lec-bmw-f-900-xr-2020/'],
    can: (k) => ({ outD: 55, parts: [...straightCan(0.26, 95, 50, 55), ...(k.killer !== 0 ? [killer(55)] : [])], notes: [`Mivv X-M1: short Ti straight-through 260 × Ø95 eq., core Ø50, tip Ø55 (EST), dB killer ${k.killer !== 0 ? 'in' : 'OUT'}`] }) },
  { v: 'leovince-factory-s', brand: 'LeoVince', model: 'Factory S Titanium slip-on 14353STU', type: 'slip-on', status: 'listed discontinued (US)', confidence: 'high (maker code, weight, dB)', weightKg: 3.29, dB: { value: 93, method: 'stationary @ 4250 rpm with dB killer (maker)' }, sim: { dB: 1 }, knobs: { killer: 1 },
    sound: 'Maker: 93 dB(A) at 4250 with the killer, ~1 dB over stock; fuller, brassier twin note, killer out much louder.',
    src: 'research/bmw-f900xr/references/sound/EXHAUSTS.json options[4]', urls: ['https://www.leovince.com/en-us/product/1811-4146-factory-s-titanium-bmw-f-900-r-xr-a2-2020-2026'],
    can: (k) => ({ outD: 50, parts: [...straightCan(0.38, 100, 48, 50), ...(k.killer !== 0 ? [killer(50)] : [])], notes: [`LeoVince Factory S: Ti straight-through 380 × Ø100 eq., core Ø48 (EST), dB killer ${k.killer !== 0 ? 'in' : 'OUT'}`] }) },
  { v: 'arrow-indy-race', brand: 'Arrow', model: 'Indy Race aluminium slip-on 71915AK + racing link pipe 71729MI', type: 'slip-on', status: 'current (2020–24)', confidence: 'medium (retailer fitment listings); geometry EST', weightKg: null, dB: { value: null, method: 'racing link (not road-legal); killer included' }, sim: { dB: 5 }, knobs: { killer: 1 },
    sound: 'Racing link + round aluminium straight-through can: loud, hard 270° bark with crackle on the overrun.',
    src: 'retailer listings 2026-12-17 (revzilla / hurtlegear / 2wheelshero); not in the bike research file yet', urls: ['https://www.revzilla.com/motorcycle/arrow-indy-race-slip-on-exhaust-bmw-f900r-f900xr-2020', 'https://www.hurtlegear.com.au/71915AK71729MI'],
    can: (k) => ({ outD: 52, linkID: 48, parts: [...straightCan(0.34, 100, 50, 52), ...(k.killer !== 0 ? [killer(52, KR.arrow)] : [])], notes: [`Arrow Indy Race: stainless racing link Ø48, Al straight-through 340 × Ø100 eq., core Ø50 (EST), dB killer ${k.killer !== 0 ? 'in' : 'OUT'}`] }) },
  { v: 'remus-nxt', brand: 'Remus', model: 'NXT slip-on (Wunderlich 34781-002 / Remus 94782 100765), F 900 R/XR from 2020 (Euro 4)', type: 'slip-on', status: 'current', confidence: 'medium (dealer listings); geometry EST', weightKg: null, dB: { value: null, method: 'EC approved (dealer)' }, sim: { dB: 2 },
    sound: 'Austrian homologated slip-on: slightly deeper and louder than stock with a stainless link, polite at cruise.',
    src: 'dealer listings 2026-12-17 (wunderlich.de, happy-trail.com, 1000ps.de); not in the bike research file yet', urls: ['https://www.wunderlich.de/en/remus-slip-on-sport-silencer-nxt-f-900-r-xr-34781-002', 'https://www.happy-trail.com/remus-2020-bmw-f-900-r-bmw-f-900-xr-nxt-black-slip-on-94782-100765.html'],
    can: () => ({ outD: 50, parts: [...straightCan(0.40, 110, 46, 50), killer(50, KR.remus)], notes: [`Remus NXT: straight-through 400 × Ø110 eq., core Ø46, fixed homologation insert Ø${(50 * KR.remus).toFixed(0)} (EST)`] }) },
  { v: 'decat', brand: '—', model: 'catalyst removed (cat-delete link archetype, e.g. Mivv "C1")', type: 'decat', status: 'virtual', virtual: true, confidence: 'low (archetype)', sim: { dB: 1 },
    sound: 'Stock silencer, catalyst element gone: a little louder and barkier, more pops (not road legal).',
    src: 'MULTI-CYLINDER-DESIGN.md §5.5 / §10.1 (Mivv C1 named in EXHAUSTS.json options[3])', urls: [], decat: true,
    can: () => ({ outD: F900_GEOM.tailD, parts: reflectiveCan(F900_GEOM.canL, F900_GEOM.canD, F900_GEOM.linkID, F900_GEOM.tubeD, F900_GEOM.tailD, 3, F900_GEOM.lined), notes: ['stock rear silencer'] }) },
  { v: 'slipon', brand: '—', model: 'Akrapovič-style absorptive straight-through archetype, no killer (VIRTUAL)', type: 'slip-on', status: 'virtual', virtual: true, confidence: 'template', sim: { dB: 6 },
    sound: 'Generic template can (no killer): opens up the half orders and the rasp.',
    src: 'networks-multi.js template (MULTI-CYLINDER-DESIGN.md §10.1 "virtual")', urls: [],
    can: () => ({ outD: 50, parts: straightCan(0.40, 100, 48, 50), notes: ['slip-on archetype: absorptive straight-through Ø100 × 400 mm, core Ø48 (template EST, VIRTUAL)'] }) },
  { v: 'straight', brand: '—', model: 'Straight pipe (no silencer) — physics reference', type: 'virtual', status: 'virtual', virtual: true, confidence: 'reference', open: true,
    sound: 'Physics reference: the headers into the box and open air. Illegal and extremely loud on a real bike.', src: 'reference', urls: [], can: null },
];

const FZ6_OPTIONS = [
  { v: 'stock', brand: 'OEM', model: 'Yamaha muffler 5VX-14710-00 + catalyst pipe 5VX-14740-00 (header 5VX-14602-00)', type: 'stock', status: 'oem', confidence: 'medium (fiche; internals EST)', weightKg: 5.9, dB: { value: null, method: 'not found' },
    sound: 'Smooth, muffled 4-cylinder hum at idle with faint 3rd/5th/7th-order lumpiness; turns into a rising, "zingy" howl above 8000 and a hard scream to 14,000.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §5.2, §6 fz6s1-stock', urls: [], can: () => ({ stock: true }) },
  { v: 'leovince-lvone', brand: 'LeoVince', model: 'LV One EVO II twin slip-on 8422E', type: 'slip-on (pair)', status: 'discontinued', confidence: 'high (maker page)', weightKg: 5.1, dB: { value: null, method: 'e-approved (EC 97/24) only with catalyst; research sim +4 killer in / +8 out' }, sim: { dB: 4 }, knobs: { killer: 1 },
    sound: 'Two stainless straight-through underseat cans: louder, more open howl with stronger sub-firing lumpiness at idle; killer out ≈ +4 dB more.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §6 fz6s1-leovince-lvone-8422e', urls: ['https://www.leovince.com/en-be/product/8422e-lv-one-yamaha-fz6-fz6-ns-fazer-2004-2006'],
    can: (k) => ({ twin: true, outD: 45, linkID: 42, parts: SC(0.33, 100, 44, 45, k.killer !== 0), notes: [`LeoVince LV One 8422E: Y after the catalyst pipe, 2 × straight-through 330 × Ø100 eq. (oval ≈ 110 OD, EST), core Ø44, dB killer ${k.killer !== 0 ? 'in' : 'OUT'}`] }) },
  { v: 'twobrothers-m2', brand: 'Two Brothers Racing', model: 'M-2 V.A.L.E. dual slip-on 005-1170406V', type: 'slip-on (pair)', status: 'closeout', confidence: 'high (install sheet); geometry EST', weightKg: null, dB: { value: null, method: 'US off-road/track wording; research sim +8' }, sim: { dB: 8 }, knobs: { killer: 0 },
    sound: 'Deep at idle, "high-pitched scream past 8,000 rpm" (FZ6R guide, secondary); crackles on the overrun.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §6 fz6s1-twobrothers-m2-vale', urls: ['https://www.jpcycles.com/assets/0000/2667/two_brothers_m2_vale_dual_slip_on_exhaust_yamaha_fz620042009.pdf'],
    can: (k) => ({ twin: true, outD: 50, linkID: 44, parts: SC(0.30, 105, 48, 50, k.killer === 1), notes: [`Two Brothers M-2: 2 × aluminium straight-through 300 × Ø105 eq. (oval 115 OD, EST), core Ø48, V.A.L.E. insert ${k.killer === 1 ? 'in' : 'out (as delivered, race)'}`] }) },
  { v: 'gpr-ghost', brand: 'GPR', model: 'Ghost aluminium slip-on (code unconfirmed, image name Y.146.AO)', type: 'slip-on', status: 'listed', confidence: 'medium', weightKg: null, dB: { value: null, method: 'homologated, removable dB killer; research sim +4/+8' }, sim: { dB: 4 }, knobs: { killer: 1 },
    sound: 'Single can hidden inside the original plastics: stock look, louder and rawer howl.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §6 fz6s1-gpr-ghost', urls: [],
    can: (k) => ({ outD: 52, parts: SC(0.36, 110, 50, 52, k.killer !== 0), notes: [`GPR Ghost: one straight-through 360 × Ø110 eq. under the seat (EST), core Ø50, dB killer ${k.killer !== 0 ? 'in' : 'OUT'}`] }) },
  { v: 'gpr-m3-poppy', brand: 'GPR', model: 'M3 Poppy double slip-on Y.69.M3.PP', type: 'slip-on (pair)', status: 'listed', confidence: 'low (title only)', weightKg: null, dB: { value: null, method: 'research sim +6' }, sim: { dB: 6 }, knobs: { killer: 1 },
    sound: 'Pair of short stainless "Poppy" megaphone-style cans: brash, bright howl.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §6 fz6s1-gpr-m3-poppy', urls: [],
    can: (k) => ({ twin: true, outD: 48, linkID: 42, parts: SC(0.28, 95, 46, 48, k.killer !== 0), notes: [`GPR M3 Poppy: 2 × short straight-through 280 × Ø95 eq. (EST), dB killer ${k.killer !== 0 ? 'in' : 'OUT'}`] }) },
  { v: 'scorpion-factory', brand: 'Scorpion', model: 'Factory underseat pair (FZ6 2004–06)', type: 'slip-on (pair)', status: 'gone', confidence: 'low', weightKg: null, dB: { value: null, method: 'owners: "sound good but aren\'t very loud"; research sim +3' }, sim: { dB: 3 },
    sound: 'Road-legal pair: a bit louder and deeper than stock.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §6 fz6s1-scorpion-factory', urls: [],
    can: () => ({ twin: true, outD: 44, linkID: 40, parts: SC(0.34, 100, 42, 44, true), notes: ['Scorpion Factory: 2 × straight-through 340 × Ø100 eq., core Ø42, fixed insert (EST)'] }) },
  { v: 'leovince-full', brand: 'LeoVince', model: 'full 4-2-1 system, S1 only (used listing)', type: 'full system', status: 'used only', confidence: 'low', weightKg: null, dB: { value: null, method: '—' }, sim: { dB: 7 },
    sound: 'Full system without catalyst: different header tuning, the loudest road-style option.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §6 fz6s1-leovince-full-s1', urls: [], decat: true,
    header: { Lp: [0.50, 0.47, 0.47, 0.50], pID: 31, sID: 42, Ls: [0.30, 0.30], noBalance: true }, pairing: '14-23',
    can: () => ({ twin: true, outD: 48, linkID: 44, parts: SC(0.33, 100, 46, 48, false), notes: ['LeoVince full: 4-2-1 1+4/2+3 (EST: a race 4-2-1), primaries Ø31 × 0.47–0.50, no connecting pipe, no catalyst, twin straight-through cans (all EST)'] }) },
  { v: 'akrapovic-style-virtual', brand: '—', model: 'Akrapovič-style titanium twin underseat slip-on (VIRTUAL: no S1 Akrapovič exists)', type: 'slip-on (pair)', status: 'virtual', virtual: true, confidence: 'template', sim: { dB: 4 }, knobs: { killer: 1 },
    sound: 'What a titanium twin-can Akrapovič would do: smoother and deeper than the aluminium cans, sharp howl up top.',
    src: 'research/yamaha-fz6-fazer/MODELING-SHEET.md §6 fz6s1-akrapovic-style-virtual', urls: [],
    can: (k) => ({ twin: true, outD: 46, linkID: 42, parts: SC(0.34, 100, 45, 46, k.killer !== 0), notes: ['Akrapovič-style (VIRTUAL): 2 × Ti straight-through 340 × Ø100, core Ø45 (template EST)'] }) },
  { v: 'decat', brand: '—', model: 'catalyst pipe replaced by a straight pipe (VIRTUAL)', type: 'decat', status: 'virtual', virtual: true, confidence: 'archetype', sim: { dB: 1 }, decat: true,
    sound: 'Stock silencer, no catalyst: slightly louder, more bark and pops.', src: 'MULTI-CYLINDER-DESIGN.md §5.5', urls: [], can: () => ({ stock: true }) },
  { v: 'slipon', brand: '—', model: 'absorptive straight-through twin-can archetype, no killer (VIRTUAL)', type: 'slip-on (pair)', status: 'virtual', virtual: true, confidence: 'template', sim: { dB: 7 },
    sound: 'Generic template cans (no killer): open howl, strong sub-firing lumpiness.', src: 'networks-multi.js template', urls: [],
    can: () => ({ twin: true, outD: 45, linkID: 40, parts: SC(0.32, 90, 44, 45, false), notes: ['slip-on archetype: twin straight-through Ø90 × 320 mm from a Y (template EST, VIRTUAL)'] }) },
  { v: 'straight', brand: '—', model: 'Straight pipe (no silencer) — physics reference', type: 'virtual', status: 'virtual', virtual: true, confidence: 'reference', open: true,
    sound: 'Physics reference: the 4-2-1 header into open air.', src: 'reference', urls: [], can: null },
];

const BIKES = {
  f900xr: { name: 'BMW F 900 XR', rows: F900_OPTIONS, build: (eng, row, k) => f900(eng, row.can ? row.can(k) : null, { open: row.open, decat: row.decat }) },
  fz6: { name: 'Yamaha FZ6 Fazer', rows: FZ6_OPTIONS, build: (eng, row, k) => fz6(eng, row.can ? row.can(k) : null, { open: row.open, decat: row.decat, header: row.header, pairing: row.pairing || k.pairing }) },
};

export function hasMultiNetwork(id) { return !!BIKES[id]; }

export function multiNetworkOptions(id) {
  const B = BIKES[id]; if (!B) return [];
  return B.rows.map((r) => {
    const knobs = Object.assign({}, r.knobs || {});
    if (id === 'fz6' && !r.pairing) knobs.pairing = '12-34';
    const name = r.v === 'stock' ? `Stock (OEM) — ${r.model}` : r.brand === '—' ? r.model[0].toUpperCase() + r.model.slice(1) : `${r.brand} ${r.model}`;
    return {
      id: `${id}-${r.v}`, name, brand: r.brand, model: r.model, kind: r.type, type: r.type, status: r.status, virtual: !!r.virtual,
      confidence: r.confidence, core: /slip-on|full/.test(r.type) ? 'straight-through' : null, packing: /slip-on|full/.test(r.type) ? 'glass/steel wool (EST)' : null,
      sound: r.sound, materials: '', geometry: {}, geometryNotes: {}, weightKg: r.weightKg ?? null, dB: r.dB || null, sim: r.sim || null,
      provenance: `src/audio/physical/networks-multi.js · ${id} · ${r.v} — ${r.src}`, urls: r.urls || [], catalogueSim: null, knobs,
    };
  });
}

export function buildMultiNetwork(eng, optionId, knobs = {}) {
  const B = BIKES[eng.id], opts = multiNetworkOptions(eng.id);
  const opt = opts.find((o) => o.id === optionId) || opts[0];
  const row = B.rows.find((r) => `${eng.id}-${r.v}` === opt.id);
  const k = Object.assign({}, opt.knobs, knobs);
  const g = B.build(eng, row, k).done();
  g.meta = Object.assign(g.meta, { optionId: opt.id, name: opt.name, brand: opt.brand, virtual: opt.virtual, core: opt.core, knobs: k, provenance: opt.provenance, catalogueSim: null });
  return g;
}

// ── intakes ───────────────────────────────────────────────────────────────────────────────────────────────────
// Lengths/volume CAL against the OEM torque (random + local search within the EST ranges, tools/engine-lab.calibrate-multi.mjs M7).
// Per cylinder: head port + manifold → throttle body (orifice, the butterfly) → trumpet into the shared airbox (volume
// node) → filter element → snorkel(s) → mouth(s). Airbox volumes and snorkels are not published (EST ±).
export const INTAKE_GEOM = {
  f900xr: { portL: 0.173, tbL: 0.10, trumpetL: 0.106, V: 8.2, filterOpen: 0.5, snorkD: 60, snorkL: 0.16, mouths: 2 }, // 2 × 48 TB, manifolds 11 00 8 569 335, 2 snorkels 13 71 8 558 947/948
  fz6: { portL: 0.212, tbL: 0.08, trumpetL: 0.03, V: 9, boxL: 0.30, filterOpen: 0.5, snorkD: 60, snorkL: 0.15, mouths: 1, mergeTB: true, hissTL: 15 },     // 4 × 36 (2 × Mikuni 36EIDW), down-draft box; boxL: distributed box, length EST ±0.06 (review 2026-12-17); mergeTB: port + throttle body as one segment (CPU, fz6-fix); hissTL: airbox TL on the throttle hiss, 11.7 dB (m = 10.6) + element 3 dB, EST ±5 (fz6-cruise-tone)
};
const INTAKE_OPTIONS = {
  f900xr: [{ v: 'stock', name: 'Stock airbox 13 71 8 404 341, panel element 13 72 8 561 572, 2 snorkels', honk: 1, hiss: 1, open: 0 }],
  fz6: [
    { v: 'stock', name: 'Stock down-draft airbox 5VX-14411/14421, paper element 5VX-14451-00', honk: 1, hiss: 1, open: 0 },
    { v: 'panel-filter', name: 'K&N-type oiled cotton panel filter (generic, VIRTUAL: no S1-specific listing verified)', honk: 1.1, hiss: 1.2, open: 0.15, virtual: true },
  ],
};
export function multiIntakeOptions(id) {
  return (INTAKE_OPTIONS[id] || []).map((o) => ({ id: `${id}-intake-${o.v}`, name: o.name, sound: '', jetting: 0, sim: { honk: o.honk, hiss: o.hiss }, virtual: !!o.virtual, provenance: `src/audio/physical/networks-multi.js · ${id} intake (EST)` }));
}
export function buildMultiIntake(eng, intakeId, P = INTAKE_GEOM[eng.id]) {
  const rows = INTAKE_OPTIONS[eng.id], row = rows.find((r) => `${eng.id}-intake-${r.v}` === intakeId) || rows[0];
  const G = new GraphBuilder({ name: 'intake' }); G.hot = false;
  const N = eng.cylinders, bores = eng.throttle.bores;
  // P.boxL set → the airbox is a DISTRIBUTED chamber (trumpets open into one end, the filter/snorkel leave the other),
  // same volume. A lumped volume node is an ideal low-pass with no box modes: at the FZ6's 330–470 Hz firing rate it
  // removed the intake roar entirely (friends-sound-review 2026-12-17). Unset → the lumped node (F 900: its firing
  // rate stays below ~150 Hz, where both agree).
  let box = null, boxOut = null;
  if (P.boxL) {
    box = G.node('kl', { Kc: 0.6, Kd: 0.3 }); boxOut = G.node('kl', { Kc: 0.3, Kd: 0.6 });
    G.branch(box, boxOut, [{ L: P.boxL, d: Math.sqrt(4 * P.V * 1e-3 / (Math.PI * P.boxL)) / MM, role: 'plenum' }]);
  } else box = boxOut = G.node('volume', { V: P.V * 1e-3, Kin: 0.6, Kout: 0.3 });
  for (let i = 0; i < N; i++) {
    const d = bores[Math.min(i, bores.length - 1)];
    // mergeTB: head port (d − 4) + throttle body (d) as ONE segment of the same length and volume (the 4 mm step reflects
    // |R| ≈ 0.12; 4 segments less for the inline-4's CPU budget)
    const run = P.mergeTB
      ? [{ L: P.portL + P.tbL, d: Math.sqrt(((d - 4) ** 2 * P.portL + d * d * P.tbL) / (P.portL + P.tbL)), role: 'runner' }]
      : [{ L: P.portL, d: d - 4, role: 'runner' }, { L: P.tbL, d, role: 'runner', j: { type: 'kl' } }];
    G.branch(G.port(i), box, [
      ...run,
      { L: P.trumpetL, d: d + 8, role: 'boot', j: { type: 'orifice', d, cd: 0.85, L: 0.02, throttle: true } },
    ]);
  }
  for (let k = 0; k < P.mouths; k++) {
    const o = G.outlet(P.snorkD, 2);
    G.branch(boxOut, o, [{ L: 0.05, d: 90, role: 'filter' }, { L: P.snorkL + 0.01 * k, d: P.snorkD, role: 'snorkel', j: { type: 'screen', open: Math.min(0.9, P.filterOpen + row.open) } }]);
  }
  const g = G.done();
  g.mouthGain = row.honk; g.hissGain = row.hiss;
  // P.hissTL (dB, opt-in; FZ6, fz6-cruise-tone 2026-12-17): the throttle hiss is generated at the butterflies but the
  // multi engine adds it at the snorkel mouth, i.e. without the airbox in between. The FZ6's throttle bodies sit under
  // a 9 L down-draft box with a paper element and one Ø60 snorkel, so the hiss reaches the mouth through that box's
  // transmission loss: expansion-chamber TL averaged over the hiss band, 10·log10(1 + (m − 1/m)²/8) with
  // m = A_box / A_snorkel, plus the element (EST 3 dB). Absent → unchanged (F 900).
  if (P.hissTL) g.hissGain = row.hiss * Math.pow(10, -P.hissTL / 20);
  g.meta = { intakeId: `${eng.id}-intake-${row.v}`, name: row.name, virtual: !!row.virtual, provenance: `src/audio/physical/networks-multi.js · ${eng.id} intake: ${N} runners (port ${P.portL} + TB ${P.tbL} + trumpet ${P.trumpetL} m, EST) → airbox ${P.V} L (EST ±3) → ${P.mouths} snorkel(s) Ø${P.snorkD} (EST)`, assumptions: [] };
  return g;
}
