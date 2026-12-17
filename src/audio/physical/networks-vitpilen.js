// ─────────────────────────────────────────────────────────────────────────────
// Husqvarna Vitpilen 401 (friend's bike, sound-only, Engine Lab): Gen 1 (2018–23, 373 cc) and Gen 2 (2024+, 399 cc).
// Exhaust and intake OPTION TABLES (research/sounds/EXHAUSTS.json format: id, brand, model, type, status, geometry in mm with
// ± and basis in `notes`) and their compilers to the waveguide graph run by multicyl.js (N = 1). Registered into the
// singles dispatch by networks-singles.js (VIT_OPTIONS / VIT_BUILD / VIT_INTAKES); nothing here is used by any other bike.
//
// Sources: research/husqvarna-vitpilen401/{sound-exhaust.json, MODELING-SHEET.md, VERIFICATION.md, service-data.json}.
//   Gen 1 stock: port → header (O2 sensor) → catalyst (2018–19 separate can 93605008000; 2020–23 inside PIPE ASSEMBLY A
//   94305007031) → under-engine PREMUFFLER box (93505050000 / 28105050044, heat-shielded, x 0.42–0.97 m) → short link →
//   short aluminium-sleeved silencer (28505083000 / 28605083033, ≈ 340 × Ø88 mm, ≈ 2.05 kg → steel internals) on the right behind the rear axle.
//   Gen 2 stock: port → PIPE ASSEMBLY A 96305107000 with a DOUBLE catalyser (pre / post O2 sensors) → one-piece under-engine
//   silencer 96305050000 (box x 0.29–0.61 m, ≈ 93 mm tall) with the outlet low on the right; no end can.
// Real data used for calibration (CAL tags below; research/husqvarna-vitpilen401/SOUND-CALIBRATION.md):
//   · RDW type-approval stationary noise at 0.5 m / 45°: Gen 1 82 dB(A) @ 4500 (85 on the first 2018 approval *00),
//     Gen 2 93 dB(A) @ 4250;
//   · LeoVince's own stationary figures for its 2020–23 slip-ons @ 4500: GP One 85.5 (dB killer in) / 88.5 (out),
//     LV-10 96.8 (no killer), LV-10 Titanium 93.0, LV-10 Carbon 96.8.
// NO maker publishes header lengths, box volumes, can internals or outlet bores: every such number is EST (photo-scaled
// where a press photo exists, else typical proportions of the product class), tagged [± mm, basis] in `notes`. Aftermarket
// rows are REAL products (maker + code from sound-exhaust.json) whose GEOMETRY is estimated; rows without a product are
// VIRTUAL. Brand names are text only.
// ─────────────────────────────────────────────────────────────────────────────

const MM = 0.001;
const PACK_RZ = 2;
const E = 'est', PH = 'photo', C = 'cal';

// ── templates (same physics as networks.js / networks-singles.js; duplicated so this module has no import cycle) ──
function header(L, dMm, role = 'header') { return [{ L: L * 0.35, d: dMm, role }, { L: L * 0.65, d: dMm, role }]; }
/**
 * catalyst: cone in, monolith, cone out. faceMm × LcM, cell d_h 1.0 mm (400 cpsi EST), open 0.8.
 * The monolith segments (face Ø, length LcM) already carry the channel gas as a waveguide, so the 2-port 'catalyst'
 * junction gets only the EXCESS channel inertance of the open-area contraction, Lc/Af·(1/open − 1) (Lc_j = Lc·(1 − open)),
 * with the FULL Poiseuille resistance kept by d_h,j = d_h·√(1 − open) (R ∝ Lc/d_h²). The house template puts the whole
 * channel mass in the lumped junction on top of the waveguide (counted twice). Measured effect here is small (≤ 1 dB in
 * the octave bands at the stationary point, SOUND-CALIBRATION.md §3); kept because it is the consistent split.
 */
function catalyst(faceMm, LcM, inD, dh = 1.0, open = 0.8) {
  return [
    { L: 0.025, d: (faceMm + inD) / 2, role: 'cat' },
    { L: LcM / 2, d: faceMm, role: 'cat' },
    { L: LcM / 2, d: faceMm, role: 'cat', j: { type: 'catalyst', faceD: faceMm * MM, Lc: LcM * (1 - open), dh: dh * Math.sqrt(1 - open), open } },
    { L: 0.025, d: (faceMm + inD) / 2, role: 'cat' },
  ];
}
const chD = (Vl, L) => Math.sqrt(4 * Vl * 1e-3 / (Math.PI * L)) / MM; // equivalent Ø (mm) of a chamber of Vl litres over L m
/**
 * Under-engine box silencer as DISTRIBUTED chambers (a lumped volume node is an ideal low-pass with no box modes and made
 * the FZ6 quieter towards the redline, CALIBRATION §12): inlet chamber → connection → outlet chamber. The connection is a
 * perforated baffle (one orifice, `baffle` mm, Cd 0.75) or an internal tube (`tube` { d, L }).
 */
function box(V1, L1, V2, L2, { baffle = null, tube = null, lined = 0.3 } = {}) {
  const out = [{ L: L1, d: chD(V1, L1), role: 'chamber', lined }];
  if (tube) out.push({ L: tube.L, d: tube.d, role: 'tube' });
  out.push({ L: L2, d: chD(V2, L2), role: 'chamber', lined, j: baffle ? { type: 'orifice', d: baffle, cd: 0.75, L: 0.02 } : { type: 'kl' } });
  return out;
}
/** dB killer / homologation insert at a can outlet: perforated restrictor tube = non-linear orifice (Cd 0.8) */
function killerSeg(outMm, dMm) { return { L: 0.06, d: outMm, role: 'tail', j: { type: 'orifice', d: dMm, cd: 0.8, L: 0.06 } }; }
/**
 * absorptive straight-through can (perforated core, packed shell as lossy compliances), as networks-singles.js straightCan;
 * pack = packing condition 0…1.2 (lab knob); killer = orifice Ø (mm) or null; cone = conical shell (megaphone) → the shell
 * volume of the mean Ø is kept, the outlet end is the large one.
 */
function straightCan(LcM, DcMm, coreMm, outMm, pack = 1, killer = null) {
  const shellV = Math.max(0.3e-3, Math.PI / 4 * ((DcMm * MM) ** 2 - (coreMm * MM) ** 2) * LcM);
  // packing loss per core segment scaled with its LENGTH (the house straightCan applies the same loss to any segment, so a
  // 200 mm mini can absorbed as much as a 600 mm GP can): k = the house value for a 0.15 m segment (a 0.5 m can)
  const kRef = Math.min(0.95, 0.15 + 0.4 * pack), Ls = Math.max(0.02, (LcM - 0.06) / 3);
  const packLoss = { g: 0.99, k: 1 - (1 - kRef) ** (Ls / 0.15), fc: 500 + 700 * Math.max(0, 1 - pack), cal: true };
  const out = [{ L: 0.04, d: coreMm, role: 'core' }];
  for (let i = 0; i < 3; i++) out.push({ L: (LcM - 0.06) / 3, d: coreMm, role: 'core', loss: packLoss, j: i === 0 ? { type: 'kl' } : { type: 'volume', V: shellV * 0.5 * 0.35, rz: pack > 0 ? PACK_RZ : 0 } });
  if (killer) out.push(killerSeg(outMm, killer));
  else if (Math.abs(outMm - coreMm) > 3) out.push({ L: 0.03, d: outMm, role: 'tail' });
  return out;
}
const killerOn = (k) => k.killer !== 0 && k.killer !== false;
const packOf = (g, k) => (g.packing && g.packing !== 'none' ? Math.max(0, Math.min(1.2, k.packing == null ? 1 : +k.packing)) : 0);

// ── option tables ────────────────────────────────────────────────────────────
// Gen 1 geometry keys (mm unless stated): header_id_mm / header_len_mm (port → catalyst), cat_face_mm / cat_len_mm (null =
// no catalyst), cat_link_len_mm (catalyst → premuffler), premuffler { v1, l1, v2, l2 (L, m), tube_id_mm, tube_len_mm,
// exit_id_mm, exit_len_mm } (null = premuffler removed), link_id_mm / link_len_mm (premuffler outlet → can), canister_len_mm,
// canister_od_mm, core ('absorptive' | 'straight-through'), core_id_mm, outlet_mm, insert_mm (fixed homologation insert),
// dbkiller_mm (removable insert; knob), packing.
const G1_HDR = { header_id_mm: 38, header_len_mm: 560, cat_face_mm: 60, cat_len_mm: 90, cat_link_len_mm: 220 };
const G1_PRE = { kind: 'pass', pack: 0.3, v1: 1.6, l1: 0.17, v2: 1.8, l2: 0.19, tube_id_mm: 30, tube_len_mm: 100, exit_id_mm: 38, exit_len_mm: 160 };
const G1_NOTES = {
  header_id_mm: [4, 'est (clamp DIA 54 at the header → catalyst joint: pipe OD ≤ 51; KTM LC4c 373 headers ≈ Ø41 OD)'],
  header_len_mm: [120, 'photo (MY2022 right side: port → down the front of the crankcase → under the engine; 900 ±150 to the premuffler incl. the catalyst)'],
  cat_face_mm: [10, E], cat_len_mm: [25, E],
  premuffler: [1500, 'photo + est (box x 0.42–0.97 m × y 0.17–0.28 m incl. heat shield → ≈ 3.4 ±1.5 L inside); internals CAL: a perforated pass-through pipe in the lightly packed box (low insertion loss) — a 2-chamber reactive box took so much that no slip-on could reach LeoVince\'s +15 dB(A) over stock'],
  canister_len_mm: [30, 'photo (MY2022 right side, 324–359 mm along the axis)'], canister_od_mm: [10, 'photo (82–93 mm, oval / round-triangular section)'],
};
// stock short can (both Gen 1 approvals): internals EST, tail length CAL to the RDW figures.
// The OEM can weighs ≈ 2.05 kg (LeoVince: GP One 1.64 kg = −0.41, LV-10 1.29 kg = −0.76 vs OEM) in a thin aluminium shell →
// steel internals: modelled reactive (inlet chamber → Ø18 internal tube → outlet chamber → long Ø18 tail tube), CAL to RDW.
const G1_STOCK_CAN = { link_id_mm: 38, link_len_mm: 90, canister_len_mm: 340, canister_od_mm: 88, core: 'reactive', tube_id_mm: 18, tube_len_mm: 120, outlet_mm: 18, tail_len_mm: 60, insert_mm: null, packing: 'oem' };
/** a slip-on replaces the short can (link + can) and keeps header, catalyst and premuffler */
const g1Slip = (can) => ({ ...G1_HDR, premuffler: G1_PRE, ...can });

const OPTIONS = {
  vit401g1: [
    {
      v: 'stock', brand: 'OEM', model: '2020–23 (Euro 5): PIPE ASSEMBLY A 94305007031 (catalyst in the pipe) + premuffler 28105050044 + silencer PAU 28605083033', type: 'stock', status: 'stock', confidence: 'low (geometry EST; level CAL to RDW 82 dB(A))',
      geometry: { ...G1_HDR, premuffler: G1_PRE, ...G1_STOCK_CAN },
      notes: { ...G1_NOTES, tube_id_mm: [4, E], outlet_mm: [4, E], tail_len_mm: [30, 'cal (RDW stationary 82 dB(A) @ 4500, approvals *01–*03)'] },
      sound: 'Tight, muted single: the catalyst and the big under-engine premuffler ahead of a very short, heavy can with steel baffles inside. Quiet, slightly hollow idle; at high revs the intake rasp under the tank is as loud as the exhaust (RDW stationary 82 dB(A) at 4500 rpm, drive-by 75 dB(A)).',
      materials: 'stainless header / catalyst pipe and premuffler (heat-shielded box under the crankcase), black aluminium absorption silencer', codes: ['94305007031', '28105050044', '28605083033'],
      dB: { value: 82, method: 'RDW stationary at 4500 rpm (approvals e1*168/2013*00064*01–*03)' }, urls: [],
    },
    {
      v: 'stock-e4', brand: 'OEM', model: '2018–19 (Euro 4): header 93805007000 + separate catalytic converter 93605008000 + premuffler 93505050000 + silencer 28505083000', type: 'stock-variant', status: 'stock', confidence: 'low (geometry EST)',
      // the 2018 fiche shows the catalyst as its own can between two clamps (DIA 54 in, DIA 60 out); the first approval (*00)
      // was homologated at 85 dB(A), later ones at 82 — the separate can is modelled with a larger, shorter monolith (EST)
      geometry: { ...G1_HDR, header_len_mm: 600, cat_face_mm: 72, cat_len_mm: 75, cat_can: true, premuffler: G1_PRE, ...G1_STOCK_CAN, outlet_mm: 22, tail_len_mm: 50 },
      notes: { ...G1_NOTES, cat_face_mm: [10, 'est (separate catalyst can between clamps DIA 54 / DIA 60, fiche MY2018)'], outlet_mm: [4, 'cal (RDW 85 dB(A) @ 4500 on approval *00)'] },
      sound: 'The first Gen 1 exhaust with its catalyst in a separate can: the same muted single, a touch louder and brighter (RDW 85 dB(A) on the first 2018 approval).',
      materials: 'stainless header, separate catalyst can, premuffler with heat shield, brushed aluminium silencer', codes: ['93805007000', '93605008000', '93505050000', '28505083000'],
      dB: { value: 85, method: 'RDW stationary at 4500 rpm (approval e1*168/2013*00064*00)' }, urls: [],
    },
    {
      v: 'leovince-gp-one', brand: 'LeoVince', model: 'GP One slip-on (1811-4086 US / 15126 EU), 2020–23, AISI 304', type: 'slip-on', status: 'current', confidence: 'high (maker code, weight, dB); geometry EST',
      codes: ['1811-4086', '15126'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 140, canister_len_mm: 480, canister_od_mm: 92, core: 'straight-through', core_id_mm: 32, outlet_mm: 46, dbkiller_mm: 16, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [60, 'est + cal (GP-style long conical megaphone; dimensions not published)'], canister_od_mm: [12, 'est (cone mean)'], core_id_mm: [4, C], outlet_mm: [6, E], dbkiller_mm: [4, 'cal (maker: 85.5 dB(A) with / 88.5 without the killer @ 4500)'] },
      sound: 'Long stainless GP megaphone: deeper and fuller than stock but still civil with the dB killer in (maker 85.5 dB(A) at 4500 rpm); killer out it opens up into a hard, raspy bark (88.5 dB(A)).',
      materials: 'AISI 304 stainless steel, 1.64 kg (−0.41 kg vs OEM)', knobs: { packing: 1, killer: 1 },
      dB: { value: 85.5, valueOpen: 88.5, method: 'maker, stationary @ 4500 rpm, with / without dB killer' },
      urls: ['https://www.leovince.com/en-us/product/1811-4086-gp-one-husqvarna-vitpilen-401-2020-2023-3'],
    },
    {
      v: 'leovince-lv10', brand: 'LeoVince', model: 'LV-10 slip-on (1811-4087 US / 15242 EU), 2020–23 (also Black Edition 1811-4088 and Full Black 1811-4264: same can)', type: 'slip-on', status: 'current', confidence: 'high (maker code, weight, dB); geometry EST',
      codes: ['1811-4087', '15242', '1811-4088', '15242B', '1811-4264', '15242FB'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 120, canister_len_mm: 200, canister_od_mm: 80, core: 'straight-through', core_id_mm: 40, outlet_mm: 46, dbkiller_mm: 24, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, 'est (LV-10 = the short "mini" can)'], canister_od_mm: [10, E], core_id_mm: [4, E], outlet_mm: [6, 'cal (maker 96.8 dB(A) @ 4500 without killer)'], dbkiller_mm: [4, 'est (optional insert sold separately, USD 52.95)'] },
      sound: 'Tiny stainless mini can with a mesh end and no dB killer as sold: loud, hard and raspy, a sharp crack on every blip (maker 96.8 dB(A) at 4500 rpm — about 15 dB over stock). The optional insert takes the edge off.',
      materials: 'AISI 304 stainless, rear stainless mesh, 1.29 kg (−0.76 kg vs OEM)', knobs: { packing: 1, killer: 0 },
      dB: { value: 96.8, method: 'maker, stationary @ 4500 rpm, no dB killer (insert sold separately)' },
      urls: ['https://www.leovince.com/en-us/product/1811-4087-lv-10-husqvarna-vitpilen-401-2020-2023'],
    },
    {
      v: 'leovince-lv10-ti', brand: 'LeoVince', model: 'LV-10 Titanium slip-on (1811-4089 US / 15242T EU), 2020–23', type: 'slip-on', status: 'current', confidence: 'high (maker code, weight, dB); geometry EST + CAL',
      codes: ['1811-4089', '15242T'],
      // maker: 93.0 dB(A) vs 96.8 for the stainless LV-10. Same can type; modelled 40 mm longer with a Ø32 core and a Ø36
      // tip so the level follows the maker's figure (CAL, the internal difference is unknown)
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 120, canister_len_mm: 240, canister_od_mm: 82, core: 'straight-through', core_id_mm: 32, outlet_mm: 36, dbkiller_mm: 24, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, 'cal (maker 93.0 dB(A) @ 4500; internals not published)'], canister_od_mm: [10, E], core_id_mm: [4, C], outlet_mm: [6, C] },
      sound: 'The titanium LV-10: the same short raspy mini can, a little less violent than the stainless one (maker 93.0 dB(A) at 4500 rpm).',
      materials: 'titanium grade 1, 0.90 kg (−1.15 kg vs OEM)', knobs: { packing: 1, killer: 0 },
      dB: { value: 93.0, method: 'maker, stationary @ 4500 rpm' },
      urls: ['https://www.leovince.com/en-us/product/1811-4089-lv-10-titanium-husqvarna-vitpilen-401-2020-2023-2'],
    },
    {
      v: 'leovince-lv10-carbon', brand: 'LeoVince', model: 'LV-10 Carbon Fiber slip-on (1811-4135 US / 15242C EU), 2020–23', type: 'slip-on', status: 'current', confidence: 'high (maker code, weight, dB); geometry EST',
      codes: ['1811-4135', '15242C'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 120, canister_len_mm: 200, canister_od_mm: 82, core: 'straight-through', core_id_mm: 40, outlet_mm: 46, dbkiller_mm: 24, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, E], canister_od_mm: [10, E], outlet_mm: [6, 'est (maker 96.8 dB(A) as the stainless LV-10)'] },
      sound: 'Carbon sleeve on the LV-10 mini can: as loud and raspy as the stainless one (maker 96.8 dB(A) at 4500 rpm).',
      materials: 'double-layer pre-preg carbon, CNC bracket, sandblasted end cap, rear stainless mesh, 1.10 kg', knobs: { packing: 1, killer: 0 },
      dB: { value: 96.8, method: 'maker, stationary @ 4500 rpm' },
      urls: ['https://www.leovince.com/en-us/product/1811-4087-lv-10-husqvarna-vitpilen-401-2020-2023'],
    },
    {
      v: 'leovince-header-lv10', brand: 'LeoVince', model: 'Header pipe (cat-delete) 1812-0531 / 80022 + LV-10 slip-on — closed-course only', type: 'full-system', status: 'current (racing)', confidence: 'medium (maker codes); geometry EST',
      codes: ['1812-0531', '80022', '1811-4087', '15242'],
      geometry: { ...G1_HDR, header_id_mm: 40, header_len_mm: 600, cat_face_mm: null, cat_link_len_mm: 260, premuffler: G1_PRE, link_id_mm: 40, link_len_mm: 120, canister_len_mm: 200, canister_od_mm: 80, core: 'straight-through', core_id_mm: 40, outlet_mm: 46, dbkiller_mm: 24, packing: 'fiberglass' },
      notes: { ...G1_NOTES, header_id_mm: [4, 'est (LeoVince header, 1.03 kg, replaces OEM header + catalyser; the premuffler stays)'], outlet_mm: [6, E] },
      sound: 'No catalyst and the mini can: the loudest real Gen 1 setup — crisp, very raspy, pops and crackle on the overrun. Not road legal.',
      materials: 'stainless header 1.03 kg + LV-10 can', knobs: { packing: 1, killer: 0 },
      urls: ['https://www.leovince.com/en-us/product/1811-4087-lv-10-husqvarna-vitpilen-401-2020-2023'],
    },
    {
      v: 'akrapovic-slipon', brand: 'Akrapovič', model: 'Slip-on Line (Husqvarna Technical Accessory 28105999000), 2020–23', type: 'slip-on', status: 'oem-accessory', confidence: 'medium (dealer part no.; geometry EST)',
      codes: ['28105999000'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 160, canister_len_mm: 300, canister_od_mm: 92, core: 'straight-through', core_id_mm: 38, outlet_mm: 44, insert_mm: 20, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, 'photo (hexagonal can, dealer photos; equivalent round Ø)'], canister_od_mm: [12, E], insert_mm: [4, 'est + cal (fixed homologation insert; no ECU flash needed; stationary ≈ +6.6 dB(A) over stock, in line with the only maker figure: LeoVince GP One killer-in +3.5)'] },
      sound: 'Husqvarna\'s own accessory can (official text: "adds a rich, deep tone to the exhaust note"): a fuller, deeper idle and a smoother, more solid top end than stock, still homologated.',
      materials: 'stainless steel, black-finished hexagonal sleeve, stainless end cap and link pipe', knobs: { packing: 1 },
      urls: [],
    },
    {
      v: 'arrow-pro-race', brand: 'Arrow', model: 'Pro-Race slip-on 72631PRI (nichrom) / 72631PRN (dark), 2020–23, homologated (dB killer)', type: 'slip-on', status: 'current', confidence: 'medium (maker code); geometry EST',
      codes: ['72631PRI', '72631PRN'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 150, canister_len_mm: 230, canister_od_mm: 88, core: 'straight-through', core_id_mm: 40, outlet_mm: 52, dbkiller_mm: 18, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, 'est (short stubby Pro-Race can with a large outlet)'], canister_od_mm: [12, E], outlet_mm: [6, E], dbkiller_mm: [4, 'est + cal (homologated killer: ≈ +6 dB(A) over stock, cf. GP One killer-in +3.5)'] },
      sound: 'Short stubby stainless can with a big outlet: punchy and throaty with the killer in, an aggressive open crack with it out.',
      materials: 'stainless steel, nichrom finish', knobs: { packing: 1, killer: 1 }, urls: [],
    },
    {
      v: 'arrow-indy-race', brand: 'Arrow', model: 'Indy-Race slip-on 72631AK (aluminium) / 72631AKN (dark) / 72631PK (titanium), 2020–23', type: 'slip-on', status: 'current', confidence: 'medium (maker code); geometry EST',
      codes: ['72631AK', '72631AKN', '72631PK'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 150, canister_len_mm: 300, canister_od_mm: 95, core: 'straight-through', core_id_mm: 40, outlet_mm: 46, dbkiller_mm: 18, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, E], canister_od_mm: [12, E], dbkiller_mm: [4, 'est + cal (homologated killer: ≈ +6 dB(A) over stock, cf. GP One killer-in +3.5)'] },
      sound: 'Round aluminium / titanium can with a carbon end cap: deeper and smoother than the Pro-Race, a clear step up from stock.',
      materials: 'aluminium or titanium sleeve, carbon end cap', knobs: { packing: 1, killer: 1 }, urls: [],
    },
    {
      v: 'arrow-gp2', brand: 'Arrow', model: 'GP2 slip-on 72631GP (titanium) / 72631GPI (dark stainless), welded link, 2020–23', type: 'slip-on', status: 'current', confidence: 'medium (maker code); geometry EST',
      codes: ['72631GP', '72631GPI'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 170, canister_len_mm: 320, canister_od_mm: 86, core: 'straight-through', core_id_mm: 40, outlet_mm: 50, dbkiller_mm: 18, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, 'est (GP-style conical can)'], canister_od_mm: [12, 'est (cone mean)'], dbkiller_mm: [4, 'est + cal (homologated killer: ≈ +6 dB(A) over stock, cf. GP One killer-in +3.5)'] },
      sound: 'GP-style conical titanium can: raspy, racy bark, more top-end edge than the round cans.',
      materials: 'titanium or dark stainless, welded link pipe', knobs: { packing: 1, killer: 1 }, urls: [],
    },
    {
      v: 'gpr-e4', brand: 'GPR', model: 'E4 homologated slip-on (E4.HU.50…), Gen 1 2020+', type: 'slip-on', status: 'listing', confidence: 'low (listing; geometry EST)',
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 150, canister_len_mm: 280, canister_od_mm: 100, core: 'straight-through', core_id_mm: 40, outlet_mm: 48, dbkiller_mm: 18, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, 'est (GPR short conical can)'], canister_od_mm: [15, 'est (cone mean)'], dbkiller_mm: [4, 'est + cal (homologated killer: ≈ +6 dB(A) over stock, cf. GP One killer-in +3.5)'] },
      sound: 'Short conical homologated can: throatier and louder than stock with the killer in, raw with it out.',
      materials: 'stainless / titanium (listing)', knobs: { packing: 1, killer: 1 }, urls: [],
    },
    {
      v: 'mivv-mk3', brand: 'Mivv', model: 'MK3 carbon slip-on HU.004.SM3C (from 2021) — "NOT APPROVED" (racing)', type: 'slip-on', status: 'current (racing)', confidence: 'medium (maker code); geometry EST',
      codes: ['HU.004.SM3C'],
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 150, canister_len_mm: 330, canister_od_mm: 95, core: 'straight-through', core_id_mm: 40, outlet_mm: 50, dbkiller_mm: 26, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [40, E], canister_od_mm: [12, E], dbkiller_mm: [4, E] },
      sound: 'Carbon MK3 can, not road legal: full, loud and sharp with its removable killer out.',
      materials: 'carbon sleeve, stainless inner', knobs: { packing: 1, killer: 0 }, urls: [],
    },
    {
      v: 'competition-werkes-gp', brand: 'Competition Werkes', model: 'GP slip-on (US, race use), 2018+', type: 'slip-on', status: 'listing (racing)', confidence: 'low (listing; geometry EST)',
      geometry: g1Slip({ link_id_mm: 40, link_len_mm: 150, canister_len_mm: 300, canister_od_mm: 76, core: 'straight-through', core_id_mm: 40, outlet_mm: 44, dbkiller_mm: null, packing: 'fiberglass' }),
      notes: { ...G1_NOTES, canister_len_mm: [50, E], canister_od_mm: [10, 'est (slim GP can)'] },
      sound: 'Slim GP race can, no insert: loud and raspy, little packing to soften it.',
      materials: 'stainless (listing)', knobs: { packing: 1 }, urls: [],
    },
    {
      v: 'premuffler-delete', brand: 'Owner mod (VIRTUAL)', model: 'premuffler box replaced by a straight link pipe, stock can kept', type: 'decat', status: 'virtual', virtual: true, confidence: 'n/a (owner modification seen in videos)',
      geometry: { ...G1_HDR, premuffler: null, delete_link_len_mm: 420, ...G1_STOCK_CAN },
      notes: { ...G1_NOTES, delete_link_len_mm: [60, 'est (link through the box space)'] },
      sound: 'Owner modification shown in comparison videos ("OEM vs premuffler-chamber delete"): the stock can alone has to do the work — much louder, deeper and boomier at idle, rasp on top. Simulated, no product.',
      materials: 'straight stainless link instead of the box (owner mod)', urls: ['https://www.youtube.com/watch?v=Ldon048ZD60'],
    },
  ],
  vit401g2: [
    {
      v: 'stock', brand: 'OEM', model: '2024+ (Euro 5+): PIPE ASSEMBLY A 96305107000 (double catalyser) + one-piece under-engine silencer 96305050000', type: 'stock', status: 'stock', confidence: 'low (geometry EST; level CAL to RDW 93 dB(A))',
      geometry: { header_id_mm: 38, header_len_mm: 420, cat_face_mm: 55, cat_len_mm: 60, cat2_gap_mm: 220, cat2_face_mm: 62, cat2_len_mm: 80, link_len_mm: 110, link_id_mm: 42, box: { v1: 1.9, l1: 0.14, v2: 2.1, l2: 0.15, baffle_mm: 44 }, tail_id_mm: 36, tail_len_mm: 105, outlet_mm: 36 },
      notes: {
        header_len_mm: [120, 'photo (MY25 right side: port → front bend (0.98, 0.30) m → under the engine; 750 ±150 to the silencer incl. the catalysts)'],
        cat_face_mm: [10, 'est (double catalyser: pre / post O2 sensors 96341190000 / 96341090000)'], box: [1500, 'photo + est (box x 0.29–0.61 m × ≈ 93 mm tall × ≈ 240 mm wide → ≈ 4 ±1.5 L inside, 2 chambers + perforated baffle EST)'],
        outlet_mm: [5, 'est (outlet low on the right, photo ≈ Ø40 OD)'], tail_len_mm: [40, 'cal (RDW stationary 93 dB(A) @ 4250 — 11 dB over Gen 1; internal tail tube length unknown)'],
      },
      sound: 'The new Gen 2 box under the engine: one compact silencer, no end can — a clearly louder, deeper and more open single than Gen 1 (RDW stationary 93 dB(A) at 4250 rpm vs 82), outlet low on the right.',
      materials: 'high-strength steel pipe with two catalysts, matt-black heat-coated one-piece silencer (2 kg lighter than Gen 1)', codes: ['96305107000', '96305050000'],
      dB: { value: 93, method: 'RDW stationary at 4250 rpm (approval e1*168/2013*00362*00)' }, urls: [],
    },
    {
      v: 'gpr-gp-revo', brand: 'GPR', model: 'GP-Revo slip-on HU.59.4 (titanium / black titanium), 2024–25, homologated', type: 'slip-on', status: 'current', confidence: 'medium (listing, weight 1.4 kg); geometry EST',
      codes: ['HU.59.4'],
      // replaces the whole under-engine silencer (link pipe from the catalyst pipe to a side can)
      geometry: { header_id_mm: 38, header_len_mm: 420, cat_face_mm: 55, cat_len_mm: 60, cat2_gap_mm: 220, cat2_face_mm: 62, cat2_len_mm: 80, link_len_mm: 110, link_id_mm: 42, box: null, slip: { link_id_mm: 42, link_len_mm: 220, canister_len_mm: 280, canister_od_mm: 95, core_id_mm: 42, outlet_mm: 50, dbkiller_mm: 32, packing: 'fiberglass' } },
      notes: { box: [0, 'est (2024+ slip-ons replace the whole under-engine silencer and bolt to the catalyst pipe, as on the 2024 390 Duke)'], canister_len_mm: [40, 'est (short GP cone)'], canister_od_mm: [15, 'est (cone mean)'], dbkiller_mm: [4, 'est (homologated: ≈ +3 dB(A) over stock with the killer, no maker figure)'] },
      sound: 'Short titanium GP cone in place of the under-engine box: a sharper, louder bark than the already lively Gen 2 stock box, homologated with its killer; raw without it.',
      materials: 'titanium or black titanium, 1.4 kg', knobs: { packing: 1, killer: 1 }, urls: [],
    },
    {
      v: 'ixrace-mk2', brand: 'IXRace', model: 'MK2 slip-on (seen in owner videos on 2024+ bikes)', type: 'slip-on', status: 'video-evidence-only', confidence: 'low (no listing verified; geometry EST)',
      geometry: { header_id_mm: 38, header_len_mm: 420, cat_face_mm: 55, cat_len_mm: 60, cat2_gap_mm: 220, cat2_face_mm: 62, cat2_len_mm: 80, link_len_mm: 110, link_id_mm: 42, box: null, slip: { link_id_mm: 42, link_len_mm: 220, canister_len_mm: 260, canister_od_mm: 90, core_id_mm: 40, outlet_mm: 48, dbkiller_mm: 30, packing: 'fiberglass' } },
      notes: { canister_len_mm: [50, E], canister_od_mm: [15, E], dbkiller_mm: [4, E] },
      sound: 'Budget stainless twin-tip style can (owner videos "stock vs IXRace MK2"): louder and more aggressive than stock, a buzzy rasp on top.',
      materials: 'stainless steel (product line)', knobs: { packing: 1, killer: 1 },
      urls: ['https://www.youtube.com/watch?v=xkNDE_aHuQk', 'https://www.youtube.com/watch?v=w7iuBDDNeKE'],
    },
  ],
};

// ── network compilers ────────────────────────────────────────────────────────
function g1Can(g, k) {
  const pack = packOf(g, k);
  if (g.core === 'reactive') {
    // OEM can with steel internals (≈ 2.05 kg: LeoVince quotes its cans as −0.41 / −0.76 kg vs OEM): inlet chamber →
    // internal tube → packed outlet chamber → narrow tail tube (homologation restriction)
    const Ltot = g.canister_len_mm * MM, Di = g.canister_od_mm - 4, f = g.split || 0.5;
    const V = Math.PI / 4 * (Di * MM) ** 2 * Ltot * 1e3; // litres
    return [...box(V * f, Ltot * f, V * (1 - f), Ltot * (1 - f), { tube: { d: g.tube_id_mm, L: g.tube_len_mm * MM }, lined: 0.6 }),
      { L: (g.tail_len_mm || 60) * MM, d: g.outlet_mm, role: 'tail' }];
  }
  if (g.core === 'absorptive') {
    // OEM short absorption silencer: perforated core in packing, fixed small tail (homologation)
    const Lc = g.canister_len_mm * MM - (g.end_chamber_mm || 0) * MM;
    const segs = straightCan(Lc, g.canister_od_mm - 4, g.core_id_mm, g.core_id_mm, pack || 1, null);
    // optional reflective end stage: the packed core ends in a small chamber left through a narrow tail tube
    if (g.end_chamber_mm) segs.push({ L: g.end_chamber_mm * MM, d: g.canister_od_mm - 4, role: 'chamber', lined: 0.3 });
    segs.push({ L: (g.tail_len_mm || 50) * MM, d: g.outlet_mm, role: 'tail' });
    return segs;
  }
  const kill = g.insert_mm || (g.dbkiller_mm && killerOn(k) ? g.dbkiller_mm : null);
  return straightCan(g.canister_len_mm * MM, g.canister_od_mm - 4, g.core_id_mm, g.outlet_mm, pack, kill);
}
const BUILD = {
  /** Gen 1: header → catalyst → under-engine premuffler (2 chambers + tube) → short link → short side can (right) */
  vit401g1(GB, eng, v, k, opt) {
    const G = new GB({ name: 'Husqvarna Vitpilen 401 Gen 1' });
    const p = G.port(0);
    const g = opt ? opt.geometry : OPTIONS.vit401g1[0].geometry;
    const hid = g.header_id_mm;
    if (v === 'straight') {
      const o = G.outlet(hid, 0);
      G.branch(p, o, header((g.header_len_mm + g.cat_link_len_mm) * MM, hid), { popJ: 0 });
      return G.note(`straight: stock header Ø${hid} ID × ${g.header_len_mm + g.cat_link_len_mm} mm into open air (virtual reference)`);
    }
    const cat = g.cat_face_mm ? catalyst(g.cat_face_mm, g.cat_len_mm * MM, hid + 4) : [];
    const pm = g.premuffler;
    const pre = !pm ? [{ L: g.delete_link_len_mm * MM, d: 42, role: 'link' }]
      : pm.kind === 'pass'
        // perforated pass-through pipe in the box (concentric-tube resonator, unpacked): the box volume as side compliances
        ? [...straightCan(pm.l1 + pm.l2, chD(pm.v1 + pm.v2, pm.l1 + pm.l2), pm.exit_id_mm, pm.exit_id_mm, pm.pack || 0, null).map((s) => (s.role === 'core' ? { ...s, role: 'chamber' } : s)), { L: pm.exit_len_mm * MM, d: pm.exit_id_mm, role: 'link' }]
        : [...box(pm.v1, pm.l1, pm.v2, pm.l2, { tube: { d: pm.tube_id_mm, L: pm.tube_len_mm * MM } }), { L: pm.exit_len_mm * MM, d: pm.exit_id_mm, role: 'link' }];
    const can = g1Can(g, k), o = G.outlet(g.outlet_mm, 0);
    G.branch(p, o, [...header(g.header_len_mm * MM, hid), ...cat, { L: g.cat_link_len_mm * MM, d: hid + 4, role: 'link' }, ...pre,
      { L: g.link_len_mm * MM, d: g.link_id_mm, role: 'link' }, ...can], { popJ: 0 });
    G.note(`header Ø${hid} ID × ${g.header_len_mm} mm, ${g.cat_face_mm ? `catalyst Ø${g.cat_face_mm} × ${g.cat_len_mm} mm (${g.cat_can ? 'separate can' : 'in the pipe'})` : 'no catalyst'}, link Ø${hid + 4} × ${g.cat_link_len_mm} mm (EST)`);
    G.note(!pm ? `premuffler removed: Ø42 × ${g.delete_link_len_mm} mm link (VIRTUAL owner mod)` : pm.kind === 'pass'
      ? `under-engine premuffler ${(pm.v1 + pm.v2).toFixed(1)} L: perforated Ø${pm.exit_id_mm} pass-through pipe over ${(pm.l1 + pm.l2).toFixed(2)} m, light packing (EST / CAL)`
      : `under-engine premuffler ${(pm.v1 + pm.v2).toFixed(1)} L: chambers ${pm.v1} L × ${pm.l1} m + ${pm.v2} L × ${pm.l2} m joined by a Ø${pm.tube_id_mm} × ${pm.tube_len_mm} mm tube, exit Ø${pm.exit_id_mm} (EST)`);
    G.note(`can ${g.canister_len_mm} × Ø${g.canister_od_mm} mm, ${g.core === 'reactive' ? `OEM reactive internals: 2 chambers joined by a Ø${g.tube_id_mm} × ${g.tube_len_mm} mm tube, tail Ø${g.outlet_mm} × ${g.tail_len_mm} mm` : g.core === 'absorptive' ? `OEM absorptive core Ø${g.core_id_mm}, tail Ø${g.outlet_mm}` : `straight-through core Ø${g.core_id_mm}, outlet Ø${g.outlet_mm}`}${g.insert_mm ? `, fixed insert Ø${g.insert_mm}` : g.dbkiller_mm ? `, dB killer Ø${g.dbkiller_mm} ${killerOn(k) ? 'IN' : 'out'}` : ''} (EST)`);
    return G;
  },
  /** Gen 2: header with a double catalyser → one-piece under-engine silencer (2 distributed chambers + baffle) → outlet low right */
  vit401g2(GB, eng, v, k, opt) {
    const G = new GB({ name: 'Husqvarna Vitpilen 401 Gen 2' });
    const p = G.port(0);
    const g = opt ? opt.geometry : OPTIONS.vit401g2[0].geometry;
    const hid = g.header_id_mm;
    if (v === 'straight') {
      const o = G.outlet(hid, 0);
      G.branch(p, o, header((g.header_len_mm + g.cat2_gap_mm) * MM, hid), { popJ: 0 });
      return G.note(`straight: stock header Ø${hid} ID × ${g.header_len_mm + g.cat2_gap_mm} mm into open air (virtual reference)`);
    }
    const front = [...header(g.header_len_mm * MM, hid), ...catalyst(g.cat_face_mm, g.cat_len_mm * MM, hid + 2),
      { L: g.cat2_gap_mm * MM, d: hid + 2, role: 'link' }, ...catalyst(g.cat2_face_mm, g.cat2_len_mm * MM, hid + 4),
      { L: g.link_len_mm * MM, d: g.link_id_mm, role: 'link' }];
    G.note(`header Ø${hid} ID × ${g.header_len_mm} mm → catalyst Ø${g.cat_face_mm} × ${g.cat_len_mm} → ${g.cat2_gap_mm} mm → catalyst Ø${g.cat2_face_mm} × ${g.cat2_len_mm} (double catalyser, EST) → link Ø${g.link_id_mm} × ${g.link_len_mm} mm`);
    const b = g.box;
    if (g.slip) {
      const s = g.slip, pack = packOf(s, k), o = G.outlet(s.outlet_mm, 0);
      const can = straightCan(s.canister_len_mm * MM, s.canister_od_mm - 4, s.core_id_mm, s.outlet_mm, pack, s.dbkiller_mm && killerOn(k) ? s.dbkiller_mm : null);
      const keep = b ? [{ L: b.l1, d: chD(b.v1, b.l1), role: 'chamber', lined: 0.3 }] : [];
      G.branch(p, o, [...front, ...keep, { L: s.link_len_mm * MM, d: s.link_id_mm, role: 'link' }, ...can], { popJ: 0 });
      return G.note(`${b ? `OEM box first chamber ${b.v1} L × ${b.l1} m kept, ` : 'OEM under-engine silencer removed (the slip-on bolts to the catalyst pipe), '}link Ø${s.link_id_mm} × ${s.link_len_mm} mm, can ${s.canister_len_mm} × Ø${s.canister_od_mm} mm straight-through core Ø${s.core_id_mm}, outlet Ø${s.outlet_mm}${s.dbkiller_mm ? `, dB killer Ø${s.dbkiller_mm} ${killerOn(k) ? 'IN' : 'out'}` : ''} (EST)`);
    }
    const o = G.outlet(g.outlet_mm, 0);
    G.branch(p, o, [...front, ...box(b.v1, b.l1, b.v2, b.l2, { baffle: b.baffle_mm }), { L: g.tail_len_mm * MM, d: g.tail_id_mm, role: 'tail' }], { popJ: 0 });
    return G.note(`one-piece under-engine silencer ${(b.v1 + b.v2).toFixed(1)} L: chambers ${b.v1} L × ${b.l1} m + ${b.v2} L × ${b.l2} m behind a perforated baffle (Ø${b.baffle_mm} orifice eq.), tail Ø${g.tail_id_mm} × ${g.tail_len_mm} mm (EST)`);
  },
};

// ── intakes (geometry EST: airbox volumes and duct sizes are not published) ──
// runner = head port + manifold (valve → throttle body); 46 mm ride-by-wire throttle body; boot into the airbox; the airbox
// is a DISTRIBUTED chamber (a lumped volume removed the intake rasp at high firing rates on the FZ6, CALIBRATION §11);
// filter element (screen); snorkel / duct to the mouth.
const INTAKE_GEO = {
  vit401g1: { runnerL: 0.181, runnerD: 40, tbL: 0.06, tbD: 46, bootL: 0.06, bootD: 54, boxV: 5.5, boxL: 0.22, filterOpen: 0.5, snorkelL: 0.12, snorkelD: 44,
    notes: 'head port + manifold Ø40 × 181 mm (length CAL to the dyno torque shape, ±60), Bosch 46 mm RBW throttle body (OEM), boot Ø54 × 60 mm, airbox behind the steering head under the tank cover 5.5 ±2 L as a 0.22 m distributed chamber, filter 93006015000, snorkel 28506040000 Ø44 × 120 mm (EST)' },
  vit401g2: { runnerL: 0.169, runnerD: 40, tbL: 0.06, tbD: 46, bootL: 0.06, bootD: 54, boxV: 6.0, boxL: 0.24, filterOpen: 0.5, snorkelL: 0.30, snorkelD: 50,
    notes: 'head port + manifold Ø40 × 169 mm (length CAL to the dyno torque shape, ±60), Dell\'Orto 46 mm RBW throttle body (OEM), boot Ø54 × 60 mm, redesigned airbox 6 ±2 L (0.24 m distributed chamber), intake channel from the FRONT beside the steering head Ø50 × 300 mm (media folder 2024 p.9; sizes EST)' },
};
function buildIntake(GB, eng, intakeId) {
  const t = INTAKES[eng.id];
  const o = t.options.find((x) => `${eng.id}-intake-${x.v}` === intakeId) || t.options[0];
  const g = INTAKE_GEO[eng.id], G = new GB({ name: 'intake' }); G.hot = false;
  const snD = o.snorkelD || g.snorkelD, snL = o.snorkelL || g.snorkelL, V = g.boxV * (o.boxScale || 1), bL = g.boxL * (o.boxScale || 1);
  const box0 = G.node('kl', { Kc: 0.6, Kd: 0.3 }), box1 = G.node('kl', { Kc: 0.3, Kd: 0.6 });
  G.branch(G.port(0), box0, [
    { L: g.runnerL, d: g.runnerD, role: 'runner' },
    { L: g.tbL, d: g.tbD + 4, role: 'boot', j: { type: 'orifice', d: g.tbD, cd: 0.8, L: 0.02, throttle: true } },
    { L: g.bootL, d: g.bootD, role: 'boot' },
  ]);
  G.branch(box0, box1, [{ L: bL, d: chD(V, bL), role: 'plenum' }]);
  const out = G.outlet(snD, 2);
  G.branch(box1, out, [{ L: 0.05, d: 90, role: 'filter' }, { L: snL, d: snD, role: 'snorkel', j: { type: 'screen', open: Math.min(0.9, g.filterOpen + (o.open || 0)) } }]);
  const net = G.done();
  net.mouthGain = o.mouthGain; net.hissGain = o.hissGain;
  net.meta = { intakeId: `${eng.id}-intake-${o.v}`, name: o.name, provenance: `src/audio/physical/networks-vitpilen.js · ${eng.id} intake (${g.notes})` };
  return net;
}
const INTAKES = {
  vit401g1: {
    notes: INTAKE_GEO.vit401g1.notes, build: buildIntake,
    options: [
      { v: 'stock', name: 'Stock airbox (filter 93006015000, snorkel 28506040000)', sound: 'reference: the 46 mm throttle body breathes right under the rider: induction rasp at high revs, quiet at idle', mouthGain: 1, hissGain: 1 },
      { v: 'snorkel-out', name: 'Airbox snorkel removed (owner mod)', sound: 'louder induction gulp and rasp from mid revs up (RBW EFI: the ECU trims the mixture)', mouthGain: 1.5, hissGain: 1.4, snorkelL: 0.03, snorkelD: 70, open: 0.1 },
    ],
  },
  vit401g2: {
    notes: INTAKE_GEO.vit401g2.notes, build: buildIntake,
    options: [
      { v: 'stock', name: 'Stock airbox with the front intake channel (2024+)', sound: 'reference: the duct opens at the front, so less induction noise reaches the rider than on Gen 1', mouthGain: 1, hissGain: 1 },
      { v: 'duct-off', name: 'Front intake channel removed (owner mod)', sound: 'shorter, more open intake path: more induction roar under load', mouthGain: 1.5, hissGain: 1.4, snorkelL: 0.06, snorkelD: 70, open: 0.1 },
    ],
  },
};

/** registered into networks-singles.js (OPTIONS / BUILD / INTAKES / SINGLES) */
export const VIT_OPTIONS = OPTIONS;
export const VIT_BUILD = BUILD;
export const VIT_INTAKES = INTAKES;
export const VIT_RESEARCH = { vit401g1: 'husqvarna-vitpilen401/sound-exhaust.json', vit401g2: 'husqvarna-vitpilen401/sound-exhaust.json' };
