// ─────────────────────────────────────────────────────────────────────────────
// The friends' SINGLE-cylinder sound-only bikes (bikes.js LAB_ENGINES): Aprilia SX 125 4T and Husqvarna SM 610 i.e.
// Exhaust and intake OPTION TABLES (research/sounds/EXHAUSTS.json format: id, brand, model, type, status, geometry in
// mm with ± and basis in `notes`) and their compilers to the waveguide graph run by multicyl.js (N = 1).
// networks.js dispatches here (networkOptions / buildNetwork / buildIntakeNetwork / networkIntakeOptions) for every bike
// listed in SINGLES; the five catalogue bikes and the multi-cylinder bikes never reach this file.
//
// Sources: research/aprilia-sx125/{sound.json, MODELING-SHEET.md, service-data.json},
//          research/husqvarna-sm610ie/{sound-exhaust.json, MODELING-SHEET.md, service-data.json}.
// NO maker publishes header lengths, can internals or outlet bores for any of these parts: every such number is EST
// (photo-scaled where a photo exists, else typical proportions of the product class), tagged in `notes` as
// [± mm, basis]. Aftermarket options are REAL products (maker + code from the research files) whose GEOMETRY is
// estimated; options with no product behind them are marked VIRTUAL (status 'virtual', BRAND RULE of exhausts.js).
// Brand names are text only (no logos anywhere in the sound code).
// ─────────────────────────────────────────────────────────────────────────────

const MM = 0.001;
const PACK_RZ = 2;

// ── can / pipe templates (segments for GraphBuilder.branch; same physics as networks.js / exhausts.js) ──
function header(L, dMm, role = 'header') { return [{ L: L * 0.35, d: dMm, role }, { L: L * 0.65, d: dMm, role }]; }
/** catalyst can: cone in, monolith (2-port 'catalyst' junction), cone out. faceMm × LcM, cell d_h 1.0 mm (400 cpsi EST), open 0.8 */
function catalyst(faceMm, LcM, inD, dh = 1.0) {
  return [
    { L: 0.03, d: (faceMm + inD) / 2, role: 'cat' },
    { L: LcM / 2, d: faceMm, role: 'cat' },
    { L: LcM / 2, d: faceMm, role: 'cat', j: { type: 'catalyst', faceD: faceMm * MM, Lc: LcM, dh, open: 0.8 } },
    { L: 0.03, d: (faceMm + inD) / 2, role: 'cat' },
  ];
}
/** reflective multi-chamber can (stock type): inlet tube, nCh chambers linked by perforated tubes, tail tube */
function reflectiveCan(LcM, DcMm, inMm, tubeMm, tailMm, nCh = 3, lined = 0.4) {
  const frac = nCh === 3 ? [0.30, 0.40, 0.30] : nCh === 2 ? [0.55, 0.45] : [1];
  const out = [{ L: 0.08, d: Math.min(inMm + 4, 52), role: 'tube' }];
  for (let i = 0; i < nCh; i++) {
    out.push({ L: Math.max(0.03, LcM * frac[i] - 0.03), d: DcMm, role: 'chamber', lined });
    if (i < nCh - 1) out.push({ L: 0.12, d: tubeMm, role: 'tube' });
  }
  out.push({ L: 0.09, d: tailMm, role: 'tail' });
  return out;
}
/** reverse-flow can (LeoVince X3 type, as exhausts.js): 3 chambers, final 180° return = orifice of the return tube */
function reverseCan(LcM, DcMm, inMm, tubeMm, outMm, lined = 0.4) {
  const out = reflectiveCan(LcM, DcMm, inMm, tubeMm, tubeMm, 3, lined);
  out[out.length - 1].j = { type: 'orifice', d: tubeMm, cd: 0.75, L: 0.02 };
  if (outMm > tubeMm + 3) out.push({ L: 0.03, d: outMm, role: 'tail' });
  return out;
}
/**
 * absorptive straight-through can (perforated core, packed shell as lossy compliances), as exhausts.js 'straight-through';
 * pack = packing condition 0…1.2 (the Engine Lab packing knob); killer = dB-killer orifice Ø (mm) at the end cap or null.
 * With pack = 1 and no killer it is exactly networks.js straightCan().
 */
function straightCan(LcM, DcMm, coreMm, outMm, pack = 1, killer = null) {
  const shellV = Math.max(0.3e-3, Math.PI / 4 * ((DcMm * MM) ** 2 - (coreMm * MM) ** 2) * LcM);
  const packLoss = { g: 0.99, k: Math.min(0.95, 0.15 + 0.4 * pack), fc: 500 + 700 * Math.max(0, 1 - pack), cal: true };
  const out = [{ L: 0.04, d: coreMm, role: 'core' }];
  for (let i = 0; i < 3; i++) out.push({ L: (LcM - 0.06) / 3, d: coreMm, role: 'core', loss: packLoss, j: i === 0 ? { type: 'kl' } : { type: 'volume', V: shellV * 0.5 * 0.35, rz: pack > 0 ? PACK_RZ : 0 } });
  if (killer) out.push({ L: 0.03, d: outMm, role: 'tail', j: { type: 'orifice', d: killer, cd: 0.75, L: 0.04 } });
  else if (Math.abs(outMm - coreMm) > 3) out.push({ L: 0.03, d: outMm, role: 'tail' });
  return out;
}
/** describe one can from an option geometry block (mm) → segments; returns { segs, outlet } */
function can(g, k) {
  const pack = g.packing && g.packing !== 'none' ? Math.max(0, Math.min(1.2, k.packing == null ? 1 : +k.packing)) : 0;
  const L = g.canister_len_mm * MM, D = g.canister_od_mm - 4; // shell ID = OD − 2 × 2 mm wall/packing retainer (EST)
  const killer = k.killer === false ? null : g.dbkiller_mm || null;
  if (g.core === 'straight-through') return { segs: straightCan(L, D, g.core_id_mm, g.outlet_mm, pack, killer), outlet: g.outlet_mm };
  if (g.core === 'reverse-flow') return { segs: reverseCan(L, D, g.inlet_id_mm, g.tube_id_mm, g.outlet_mm, 0.4 * pack), outlet: g.outlet_mm };
  const segs = reflectiveCan(L, D, g.inlet_id_mm, g.tube_id_mm, g.outlet_mm, g.chambers || 3, 0.4 * (g.lined == null ? 1 : g.lined));
  if (killer) { segs.push({ L: 0.03, d: g.outlet_mm, role: 'tail', j: { type: 'orifice', d: killer, cd: 0.75, L: 0.04 } }); }
  return { segs, outlet: g.outlet_mm };
}

// ── option tables ────────────────────────────────────────────────────────────
// geometry keys (mm): header_od_mm / header_id_mm / header_len_mm (port → cat or Y), cat_face_mm / cat_len_mm (null = no
// catalyst), link_id_mm / link_len_mm (cat or Y → can), canister_len_mm / canister_od_mm, core ('baffled' | 'straight-through'
// | 'reverse-flow'), chambers, inlet_id_mm, tube_id_mm, core_id_mm, outlet_mm, dbkiller_mm (removable insert, null = none),
// packing. notes: { key: [± mm, basis] } with basis oem | photo | est.
const E = 'est', PH = 'photo';
const SX_HDR = { header_od_mm: 28.6, header_id_mm: 26, header_len_mm: 550 };
const SX_HDR_NOTES = { header_od_mm: [2, E], header_len_mm: [100, E], cat_face_mm: [8, E], cat_len_mm: [20, E], link_len_mm: [80, E] };
const SX_STOCK_CAN = { canister_len_mm: 600, canister_od_mm: 100, core: 'baffled', chambers: 3, inlet_id_mm: 32, tube_id_mm: 28, packing: 'partial' };

const OPTIONS = {
  sx125: [
    {
      v: 'stock', brand: 'OEM', model: 'E4 (2018–20, type KX1): catalytic collector 2B004713 + silencer 2B004244', type: 'stock', status: 'stock', confidence: 'low (geometry EST)',
      geometry: { ...SX_HDR, cat_face_mm: 55, cat_len_mm: 70, cat_pos: 'collector', link_id_mm: 32, link_len_mm: 300, ...SX_STOCK_CAN, outlet_mm: 20 },
      notes: { ...SX_HDR_NOTES, canister_len_mm: [60, 'photo (E4 can visually as the E5 one, PR2019 171485_7)'], canister_od_mm: [15, E], outlet_mm: [4, E] },
      sound: 'Quiet, muffled small single: soft "putt" at the 1900 rpm idle, a smooth buzzy hum when revved (RDW stationary 85 dB at 5350 rpm, drive-by 77 dB).',
      materials: 'steel header and collector (catalyst), steel silencer, heat shield 2B004444',
      dB: { value: 85, method: 'RDW stationary at 5350 rpm (type KX1); drive-by 77 dB' }, urls: [],
    },
    {
      v: 'stock-e5', brand: 'OEM', model: 'E5 (2021–24, type KT): complete pipe 2B007781 + stainless silencer 2B007007', type: 'stock-variant', status: 'stock', confidence: 'low (geometry EST)',
      // "new pipe with a new catalysis system" (PR2021): catalyst closer to the port (EST), can 615 mm (photo ±40), louder (88 dB at 5000 rpm)
      geometry: { ...SX_HDR, header_len_mm: 300, cat_face_mm: 50, cat_len_mm: 80, cat_pos: 'header', link_id_mm: 32, link_len_mm: 520, ...SX_STOCK_CAN, canister_len_mm: 615, outlet_mm: 32, chambers: 3, lined: 0.5 },
      notes: { ...SX_HDR_NOTES, header_len_mm: [100, 'est (catalyst nearer the port: PR2021 "new catalysis system", position EST)'], canister_len_mm: [40, 'photo (203579_11 scaled on wheelbase 1430 mm)'], canister_od_mm: [15, E], outlet_mm: [4, 'est (RDW 88 dB at 5000 rpm vs E4 85 dB at 5350: a freer can)'] },
      sound: 'As the E4 but a little louder and fuller (RDW stationary 88 dB at 5000 rpm, drive-by 76–77 dB).',
      materials: 'stainless steel silencer (PR2021 "new steel silencer"), 5.6 kg (derived from LeoVince "-3.03 kg vs the OEM")',
      dB: { value: 88, method: 'RDW stationary at 5000 rpm (type KT)' }, urls: [],
    },
    {
      v: 'stock-e5plus', brand: 'OEM', model: 'E5+ (2025–, type XS): short silencer with matte-black cover', type: 'stock-variant', status: 'stock', confidence: 'low (geometry EST)',
      geometry: { ...SX_HDR, header_len_mm: 300, cat_face_mm: 50, cat_len_mm: 80, cat_pos: 'header', link_id_mm: 32, link_len_mm: 600, ...SX_STOCK_CAN, canister_len_mm: 460, canister_od_mm: 110, outlet_mm: 26, chambers: 3, lined: 0.6 },
      notes: { ...SX_HDR_NOTES, canister_len_mm: [40, 'photo (309135_16 scaled on wheelbase)'], canister_od_mm: [15, E], outlet_mm: [4, E] },
      sound: 'Shorter can, between the E4 and E5 in level (RDW stationary 86 dB at 5250 rpm, drive-by 76 dB).',
      materials: 'silencer with matte-black cover', dB: { value: 86, method: 'RDW stationary at 5250 rpm (type XS)' }, urls: [],
    },
    {
      v: 'arrow-thunder', brand: 'Arrow', model: 'Thunder aluminium slip-on (E4 52509AO / E5 52510AO), dB killer fitted', type: 'slip-on', status: 'current', confidence: 'low (geometry EST)',
      codes: ['52509AO', '52509AKN', '52510AO', '52510AON', '52510AKN'],
      geometry: { ...SX_HDR, cat_face_mm: 55, cat_len_mm: 70, cat_pos: 'collector', link_id_mm: 32, link_len_mm: 300, canister_len_mm: 340, canister_od_mm: 100, core: 'straight-through', core_id_mm: 32, outlet_mm: 38, dbkiller_mm: 22, packing: 'fiberglass' },
      notes: { ...SX_HDR_NOTES, canister_len_mm: [50, E], canister_od_mm: [15, 'est (oval sleeve, equivalent round)'], core_id_mm: [4, E], outlet_mm: [5, E], dbkiller_mm: [4, E] },
      sound: 'Homologated (EURO 5 approval with the dB killer): deeper and a bit louder than stock, sharper on the throttle.',
      materials: 'aluminium (or dark aluminium) sleeve, carbon or stainless end cap', knobs: { packing: 1 },
      urls: ['https://www.m4tuning.com/en/aprilia-sx-125-4t-2021-2023/222145-arrow-aprilia-sx-125-4t-52510ao-52510aon-52510akn-thunder.html', 'https://www.easyparts.com/Muffler-ARROW-Off-Road-Thunder-Alu.Dark-C-Aprilia-SX-RX-125i-E4-2018-2020-p33535118'],
    },
    {
      v: 'arrow-thunder-race', brand: 'Arrow', model: 'Thunder slip-on + racing collector (E4 52001PD / E5 52002PD), dB killer out — racing only', type: 'full-system', status: 'current', confidence: 'low (geometry EST)',
      codes: ['52510AO', '52002PD', '52509AO', '52001PD'],
      geometry: { ...SX_HDR, header_od_mm: 28.6, cat_face_mm: null, link_id_mm: 32, link_len_mm: 300, canister_len_mm: 340, canister_od_mm: 100, core: 'straight-through', core_id_mm: 32, outlet_mm: 38, dbkiller_mm: null, packing: 'fiberglass' },
      notes: { ...SX_HDR_NOTES, canister_len_mm: [50, E], canister_od_mm: [15, E], core_id_mm: [4, E], outlet_mm: [5, E] },
      sound: 'No catalyst and no dB killer: loud, raspy, crackles on the overrun. Not road legal.',
      materials: 'stainless racing collector, aluminium sleeve', knobs: { packing: 1 },
      urls: ['https://www.m4tuning.com/en/aprilia-sx-125-4t-2021-2023/222145-arrow-aprilia-sx-125-4t-52510ao-52510aon-52510akn-thunder.html'],
    },
    {
      v: 'gpr-furore-evo4', brand: 'GPR', model: 'Furore Evo4 Nero, homologated with catalysed link (E5.A.76.CAT.FNE4 / E4.A.70.CAT.FNE4)', type: 'slip-on', status: 'current', confidence: 'low (geometry EST)',
      codes: ['E5.A.76.CAT.FNE4', 'E4.A.70.FNE4', 'E4.A.70.CAT.FNE4'],
      geometry: { ...SX_HDR, cat_face_mm: 50, cat_len_mm: 60, cat_pos: 'collector', link_id_mm: 32, link_len_mm: 330, canister_len_mm: 270, canister_od_mm: 105, core: 'straight-through', core_id_mm: 34, outlet_mm: 45, dbkiller_mm: 24, packing: 'fiberglass' },
      notes: { ...SX_HDR_NOTES, canister_len_mm: [40, 'est (short conical can)'], canister_od_mm: [15, 'est (cone mean)'], outlet_mm: [6, E], dbkiller_mm: [4, E] },
      sound: 'Short black megaphone can, homologated: throatier and louder than stock, more bark on the throttle.',
      materials: 'black-coated stainless conical silencer, removable dB killer', knobs: { packing: 1 },
      urls: ['https://moto-vision.com/en/article/55302-slip-on-homologuated-gpr-furore-evo4-nero-aprilia-sx-125-2018-2020', 'https://www.m4tuning.com/en/aprilia-sx-125-4t-2021-2023/222145-arrow-aprilia-sx-125-4t-52510ao-52510aon-52510akn-thunder.html'],
    },
    {
      v: 'leovince-lv-one-evo', brand: 'LeoVince', model: 'LV One Evo slip-on (14422EU, 2021–24), not homologated', type: 'slip-on', status: 'discontinued', confidence: 'low (geometry EST)',
      codes: ['14422EU', '14422EBU'],
      geometry: { ...SX_HDR, header_len_mm: 300, cat_face_mm: 50, cat_len_mm: 80, cat_pos: 'header', link_id_mm: 32, link_len_mm: 520, canister_len_mm: 350, canister_od_mm: 100, core: 'straight-through', core_id_mm: 34, outlet_mm: 40, dbkiller_mm: null, packing: 'fiberglass' },
      notes: { ...SX_HDR_NOTES, canister_len_mm: [50, E], canister_od_mm: [15, E], outlet_mm: [5, E] },
      sound: 'Straight-through stainless/carbon can, no dB killer: noticeably louder and deeper than stock, raspy at high revs.',
      materials: 'AISI 304 sleeve, carbon end cap and strap, packing rated 1650 °F; 2.55 kg (−3.03 kg vs OEM)', knobs: { packing: 1 },
      urls: ['https://leovince.com/en-se/product/14422eu-lv-one-evo-aprilia-sx-125-2021-2024'],
    },
    {
      v: 'giannelli-ipersport', brand: 'Giannelli', model: 'Ipersport Black Line full system (73831B6KZ, E4 2018–20), EU certificate, dB killer fitted', type: 'full-system', status: 'current', confidence: 'low (geometry EST)',
      codes: ['73831B6KZ'],
      geometry: { header_od_mm: 32, header_id_mm: 29.5, header_len_mm: 560, cat_face_mm: 50, cat_len_mm: 60, cat_pos: 'collector', link_id_mm: 35, link_len_mm: 280, canister_len_mm: 380, canister_od_mm: 95, core: 'straight-through', core_id_mm: 35, outlet_mm: 40, dbkiller_mm: 24, packing: 'fiberglass' },
      notes: { header_od_mm: [3, E], header_len_mm: [100, E], cat_face_mm: [8, 'est (EU certificate → catalysed, EST)'], canister_len_mm: [50, E], canister_od_mm: [15, E], dbkiller_mm: [4, E] },
      sound: 'Full stainless system with an anodised can: freer and louder through the rev range than stock, deeper idle.',
      materials: 'stainless headers, black anodised aluminium can', knobs: { packing: 1 },
      urls: ['https://www.easyparts.com/Exhaust-GIANNELLI-IPERSPORT-Black-Line-Aprilia-SX-RX-125i-E4-2018-2019-p33530017'],
    },
    {
      v: 'gpr-decat', brand: 'GPR', model: 'decat link pipe (A.76.DECAT, E5 2021–24) with the stock E5 silencer — racing only', type: 'decat', status: 'current', confidence: 'low (geometry EST)',
      codes: ['A.76.DECAT'],
      geometry: { ...SX_HDR, header_len_mm: 300, cat_face_mm: null, link_id_mm: 32, link_len_mm: 600, ...SX_STOCK_CAN, canister_len_mm: 615, outlet_mm: 26, chambers: 3, lined: 0.8 },
      notes: { ...SX_HDR_NOTES, canister_len_mm: [40, PH], outlet_mm: [4, E] },
      sound: 'Stock E5 silencer without the catalyst: louder, more bark and overrun crackle (GPR: "removes catalyst - louder, more bark").',
      materials: 'stainless link pipe', urls: [],
    },
  ],
  sm610: [
    {
      v: 'stock', brand: 'OEM', model: 'Euro 3 silencer 8000A7909 (catalyst inside) on the Y pipe 8000A7907', type: 'stock', status: 'stock', confidence: 'low (geometry EST)',
      geometry: { header_od_mm: 35, header_id_mm: 32.6, header_len_mm: 420, header_len_B_mm: 450, y_id_mm: 42, link_len_mm: 300, cat_face_mm: 75, cat_len_mm: 75, cat_pos: 'can', canister_len_mm: 515, canister_od_mm: 120, core: 'baffled', chambers: 2, inlet_id_mm: 42, tube_id_mm: 38, outlet_mm: 32, lined: 0.5, packing: 'partial' },
      notes: { header_od_mm: [3, E], header_len_mm: [80, E], y_id_mm: [3, E], canister_len_mm: [25, 'photo (WM A.15, mirrored left-side photo)'], canister_od_mm: [25, PH], cat_face_mm: [10, E], outlet_mm: [5, E] },
      sound: 'Big-single thump held back by the catalytic can: deep, lumpy 1600 rpm idle, hard bark on the throttle.',
      materials: 'steel headers LH 8000A5251 / RH 8000A5252, Y pipe with O2 boss, aluminium-sleeve silencer on the LEFT', urls: [],
    },
    {
      v: 'fullpower', brand: 'OEM', model: 'Husqvarna "FULL POWER" silencer 8000A8485 (off-road, no catalyst)', type: 'stock-variant', status: 'oem-offroad', confidence: 'low (geometry EST)',
      codes: ['8000A8485'],
      geometry: { header_od_mm: 35, header_id_mm: 32.6, header_len_mm: 420, header_len_B_mm: 450, y_id_mm: 42, link_len_mm: 300, cat_face_mm: null, canister_len_mm: 515, canister_od_mm: 120, core: 'straight-through', core_id_mm: 42, outlet_mm: 36, packing: 'fiberglass' },
      notes: { canister_len_mm: [25, 'est (same envelope as the homologated can)'], core_id_mm: [4, E], outlet_mm: [5, E] },
      sound: 'The factory off-road can: no catalyst, perforated core — louder, deeper and much more open than the road can.',
      materials: 'OEM off-road silencer', knobs: { packing: 1 }, urls: [],
    },
    {
      v: 'gpr-furore-nero', brand: 'GPR', model: 'Furore Nero slip-on (HU.20.FUNE), homologated version with dB killer', type: 'slip-on', status: 'current', confidence: 'medium listing / low geometry',
      codes: ['HU.20.FUNE'],
      geometry: { header_od_mm: 35, header_id_mm: 32.6, header_len_mm: 420, header_len_B_mm: 450, y_id_mm: 42, link_len_mm: 330, cat_face_mm: null, canister_len_mm: 320, canister_od_mm: 110, core: 'straight-through', core_id_mm: 44, outlet_mm: 50, dbkiller_mm: 36, packing: 'fiberglass' },
      notes: { canister_len_mm: [40, 'est (short conical can)'], canister_od_mm: [15, 'est (cone mean)'], outlet_mm: [6, E], dbkiller_mm: [4, E] },
      sound: 'Short black megaphone: loud, hard-edged supermoto bark, pops on the overrun (the OEM catalyst goes with the OEM can).',
      materials: 'matte black body, CNC end caps (listing; material not verified)', knobs: { packing: 1 },
      urls: ['https://sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-slip-on-furore-nero', 'https://gprexhaustsdirect.com/products/husqvarna-te610e-sm610-2007-2009-exhaust-gpr-furore-nero-slip-on-race'],
    },
    {
      v: 'gpr-furore-poppy-midfull', brand: 'GPR', model: 'Furore Poppy mid-full 2-into-1 (HU.21.FUPO), replaces the Y pipe — racing', type: 'full-system', status: 'current', confidence: 'medium listing / low geometry',
      codes: ['HU.21.FUPO'],
      geometry: { header_od_mm: 35, header_id_mm: 32.6, header_len_mm: 420, header_len_B_mm: 450, y_id_mm: 45, link_len_mm: 360, cat_face_mm: null, canister_len_mm: 320, canister_od_mm: 110, core: 'straight-through', core_id_mm: 45, outlet_mm: 50, dbkiller_mm: null, packing: 'fiberglass' },
      notes: { y_id_mm: [3, 'est (GPR mid pipe slightly larger and longer than the OEM Y)'], link_len_mm: [60, E], canister_len_mm: [40, E], outlet_mm: [6, E] },
      sound: 'Satin-stainless megaphone on a GPR 2-into-1 mid pipe, no catalyst, no dB killer: the loudest real option, very raw.',
      materials: 'satin stainless (poppy) canister and mid pipe', knobs: { packing: 1 },
      urls: ['https://gprexhaustsdirect.com/products/husqvarna-te610e-sm610-2007-2009-exhaust-gpr-furore-poppy-mid-full-system-race', 'https://www.sixty61.com/products/husqvarna-te-610-e-sm-610-2007-2009-exhaust-gpr-mid-line-furore-poppy'],
    },
    {
      v: 'leovince-x3', brand: 'LeoVince', model: 'X3 slip-on (owner fitment seen in videos)', type: 'slip-on', status: 'video-evidence-only', confidence: 'low',
      geometry: { header_od_mm: 35, header_id_mm: 32.6, header_len_mm: 420, header_len_B_mm: 450, y_id_mm: 42, link_len_mm: 330, cat_face_mm: null, canister_len_mm: 420, canister_od_mm: 110, core: 'reverse-flow', inlet_id_mm: 42, tube_id_mm: 44, outlet_mm: 50, packing: 'fiberglass' },
      notes: { canister_len_mm: [50, E], canister_od_mm: [15, E], tube_id_mm: [4, 'est (as the DR650 X3 in EXHAUSTS.json: internal return tube inside the visible tip)'], outlet_mm: [6, E] },
      sound: 'Reverse-flow can: a bit louder than stock and deeper, but quieter and darker under load than the straight-through cans.',
      materials: 'stainless / carbon sleeve (product line)', knobs: { packing: 1 }, urls: ['https://www.youtube.com/watch?v=VIkUJHIpQUM'],
    },
    {
      v: 'akrapovic-style', brand: 'Akrapovič-style (VIRTUAL)', model: 'titanium straight-through slip-on — archetype', type: 'slip-on', status: 'virtual', virtual: true, confidence: 'n/a (archetype)',
      geometry: { header_od_mm: 35, header_id_mm: 32.6, header_len_mm: 420, header_len_B_mm: 450, y_id_mm: 42, link_len_mm: 330, cat_face_mm: null, canister_len_mm: 400, canister_od_mm: 115, core: 'straight-through', core_id_mm: 45, outlet_mm: 48, dbkiller_mm: null, packing: 'fiberglass' },
      notes: { canister_len_mm: [50, E], canister_od_mm: [15, E], core_id_mm: [4, E] },
      sound: 'Owner videos show Akrapovič cans on the SM 610 i.e. (flames on the overrun), but no product listing was verified: this is a simulated titanium straight-through archetype.',
      materials: 'titanium sleeve, carbon end cap (archetype)', knobs: { packing: 1 },
      urls: ['https://www.youtube.com/watch?v=mJH_QwrO6p0'],
    },
  ],
};

// ── network compilers ────────────────────────────────────────────────────────
const BUILD = {
  /** SX 125: 1-into-1 — header from the front port, under the engine RH, catalyst (collector or header), link up to the high RH can */
  sx125(GB, eng, v, k, opt) {
    const G = new GB({ name: 'Aprilia SX 125' });
    const p = G.port(0);
    const g = opt ? opt.geometry : OPTIONS.sx125[0].geometry;
    const hid = g.header_id_mm;
    if (v === 'straight') {
      const o = G.outlet(hid, 0);
      G.branch(p, o, header((g.header_len_mm + g.link_len_mm) * MM, hid), { popJ: 0 });
      return G.note(`straight: stock header Ø${hid} ID × ${g.header_len_mm + g.link_len_mm} mm into open air (virtual reference)`);
    }
    const cat = g.cat_face_mm ? catalyst(g.cat_face_mm, g.cat_len_mm * MM, Math.max(hid, g.link_id_mm)) : [{ L: 0.10, d: g.link_id_mm, role: 'link' }];
    const c = can(g, k), o = G.outlet(c.outlet, 0);
    G.branch(p, o, [...header(g.header_len_mm * MM, hid), ...cat, { L: g.link_len_mm * MM, d: g.link_id_mm, role: 'link' }, ...c.segs], { popJ: 0 });
    G.note(`header Ø${hid} ID × ${g.header_len_mm} mm, ${g.cat_face_mm ? `catalyst Ø${g.cat_face_mm} × ${g.cat_len_mm} mm (${g.cat_pos})` : 'no catalyst'}, link Ø${g.link_id_mm} × ${g.link_len_mm} mm (EST)`);
    G.note(`can ${g.canister_len_mm} × Ø${g.canister_od_mm} mm, ${g.core}${g.chambers && g.core === 'baffled' ? ` ${g.chambers} chambers` : ''}, outlet Ø${g.outlet_mm}${g.dbkiller_mm && k.killer !== false ? `, dB killer Ø${g.dbkiller_mm} (Cd 0.75)` : ''} (EST)`);
    return G;
  },
  /** SM 610 i.e.: 2 exhaust ports → LH/RH headers → Y pipe (O2 boss) → single high silencer on the LEFT (catalyst inside the stock can) */
  sm610(GB, eng, v, k, opt) {
    const G = new GB({ name: 'Husqvarna SM 610 i.e.' });
    const g = opt ? opt.geometry : OPTIONS.sm610[0].geometry;
    const pL = G.port(0, 0.5), pR = G.port(0, 0.5), y = G.node('kl');
    G.branch(pL, y, header(g.header_len_mm * MM, g.header_id_mm), { popJ: 0 });
    G.branch(pR, y, header(g.header_len_B_mm * MM, g.header_id_mm));
    G.note(`two exhaust ports of one cylinder: LH 8000A5251 / RH 8000A5252 headers Ø${g.header_id_mm} ID × ${g.header_len_mm} / ${g.header_len_B_mm} mm (EST) into the Y pipe Ø${g.y_id_mm} ID`);
    if (v === 'straight') { const o = G.outlet(g.y_id_mm, 0); G.branch(y, o, [{ L: 0.5, d: g.y_id_mm, role: 'link' }]); return G.note('straight: Y pipe into open air (virtual reference)'); }
    const c = can(g, k), o = G.outlet(c.outlet, 0);
    const cat = g.cat_face_mm ? catalyst(g.cat_face_mm, g.cat_len_mm * MM, g.y_id_mm) : [];
    G.branch(y, o, [{ L: g.link_len_mm * MM, d: g.y_id_mm, role: 'link' }, ...cat, ...c.segs]);
    G.note(`${g.cat_face_mm ? `catalyst Ø${g.cat_face_mm} × ${g.cat_len_mm} mm inside the can (Euro 3), ` : 'no catalyst, '}can ${g.canister_len_mm} × Ø${g.canister_od_mm} mm, ${g.core}, outlet Ø${g.outlet_mm}${g.dbkiller_mm && k.killer !== false ? `, dB killer Ø${g.dbkiller_mm}` : ''} (EST)`);
    return G;
  },
};

// ── intake options (geometry EST; airbox volumes and duct sizes are not published) ──
// runner = intake port + manifold between the valve and the throttle body; tb = throttle body; boot = rubber duct to the box
const INTAKES = {
  sx125: {
    geo: { runnerL: 0.10, runnerD: 27, tbL: 0.05, tbD: 32, bootL: 0.06, bootD: 38, boxL: 4.0, snorkelL: 0.10, snorkelD: 34 },
    notes: 'port + manifold Ø27 × 100 mm, 32 mm Marelli throttle body (OEM), duct Ø38 × 60 mm, airbox 4 ±1.5 L behind the steering head (fiche 2B004169 / E5 2B007500), snorkel Ø34 × 100 mm (EST)',
    options: [
      { v: 'stock', name: 'Stock airbox (E4 2B004169 / E5 2B007500)', sound: 'reference: soft intake hiss, little honk', mouthGain: 1, hissGain: 1 },
      { v: 'lid-off', name: 'Airbox cover off, filter exposed (owner mod)', sound: 'louder intake gulp and hiss on throttle openings (EFI: the ECU compensates; no rejet)', mouthGain: 2.0, hissGain: 1.7, boxScale: 0.6, snorkelL: 0.03, snorkelD: 80 },
    ],
  },
  sm610: {
    geo: { runnerL: 0.15, runnerD: 40, tbL: 0.07, tbD: 42, bootL: 0.10, bootD: 50, boxL: 7.0, snorkelL: 0.12, snorkelD: 50 },
    notes: 'port + manifold Ø40 × 150 mm, 42 mm Mikuni throttle body (OEM brochure), rubber duct Ø50 × 100 mm, under-seat airbox 7 ±2 L with foam filter 800092948, snorkel Ø50 × 120 mm (EST)',
    options: [
      { v: 'stock', name: 'Stock airbox, foam filter 800092948', sound: 'reference: intake honk muffled under the seat', mouthGain: 1, hissGain: 1 },
      { v: 'snorkel-out', name: 'Airbox snorkel removed (owner mod)', sound: 'more induction roar at part to full throttle, little change at idle', mouthGain: 1.6, hissGain: 1.3, snorkelL: 0.05, snorkelD: 65 },
      { v: 'lid-off', name: 'Airbox lid / side cover off (owner mod)', sound: 'loud gulping intake bark on every throttle opening, audible air rush', mouthGain: 2.2, hissGain: 1.8, boxScale: 0.6, snorkelL: 0.03, snorkelD: 100 },
    ],
  },
};

export const SINGLES = new Set(Object.keys(OPTIONS));

/** option list in the exhausts.js exhaustOptions() shape (stock first, then variants and aftermarket, straight reference last) */
export function singleOptions(bikeId) {
  const list = (OPTIONS[bikeId] || []).map((o) => {
    const isVirtual = !!o.virtual;
    const est = Object.entries(o.notes || {}).filter(([, n]) => /est|photo/.test(n[1])).map(([key, n]) => `${key}±${n[0]}`);
    return {
      id: `${bikeId}-${o.v}`, name: o.v === 'stock' ? `Stock (OEM) — ${o.model}` : `${o.brand} ${o.model}`, brand: o.brand, model: o.model,
      kind: o.type === 'stock' ? 'stock' : o.type === 'stock-variant' ? 'stock-variant' : /full/.test(o.type) ? 'full-system' : o.type === 'decat' ? 'decat' : 'slip-on',
      type: o.type, status: o.status, virtual: isVirtual, confidence: o.confidence, core: o.geometry.core || null, packing: o.geometry.packing || null,
      sound: o.sound || '', materials: o.materials || '', geometry: o.geometry, geometryNotes: o.notes || {}, codes: o.codes || [],
      provenance: `src/audio/physical/networks-singles.js · ${bikeId} · ${o.v} (research/${VIT_RESEARCH[bikeId] || (bikeId === 'sx125' ? 'aprilia-sx125/sound.json' : 'husqvarna-sm610ie/sound-exhaust.json')})` + (est.length ? ` · estimated: ${est.join(', ')}` : ''),
      urls: o.urls || [], catalogueSim: null, dB: o.dB || null, knobs: Object.assign({}, o.knobs || {}),
    };
  });
  list.push({
    id: `${bikeId}-straight`, name: 'Straight pipe (no silencer) — reference', brand: '—', model: 'open header', kind: 'virtual', type: 'virtual',
    status: 'virtual', virtual: true, confidence: 'n/a', core: null, packing: null,
    sound: 'Physics reference: the stock header ending in open air. Illegal and extremely loud on a real bike.', materials: '', geometry: {}, geometryNotes: {},
    provenance: 'virtual reference (no product)', urls: [], catalogueSim: null, knobs: {},
  });
  return list;
}

/** compile option `optionId` with GraphBuilder `GB` (passed in by networks.js to avoid a circular import) */
export function buildSingle(GB, eng, optionId, knobs = {}) {
  const bikeId = eng.id, opts = singleOptions(bikeId);
  const opt = opts.find((o) => o.id === optionId) || opts[0];
  const v = opt.id.slice(bikeId.length + 1);
  const raw = OPTIONS[bikeId].find((o) => o.v === v) || null;
  const k = Object.assign({}, opt.knobs, knobs);
  const g = BUILD[bikeId](GB, eng, v, k, raw).done();
  g.meta = Object.assign(g.meta, { optionId: opt.id, name: opt.name, brand: opt.brand, virtual: opt.virtual, core: opt.core, knobs: k, provenance: opt.provenance, catalogueSim: null });
  return g;
}

export function singleIntakeOptions(bikeId) {
  const t = INTAKES[bikeId]; if (!t) return [];
  return t.options.map((o) => ({ id: `${bikeId}-intake-${o.v}`, name: o.name, sound: o.sound, jetting: 0, sim: { honk_scale: o.mouthGain, hiss_scale: o.hissGain }, provenance: `src/audio/physical/networks-singles.js · ${bikeId} intake · ${o.v} (EST: ${t.notes})` }));
}

/** intake chain (one branch): runner → throttle orifice → boot → screen/filter → airbox (volume) → snorkel → mouth */
export function buildSingleIntake(GB, eng, intakeId) {
  const t = INTAKES[eng.id];
  if (t.build) return t.build(GB, eng, intakeId); // opt-in per bike (Vitpilen: distributed airbox, networks-vitpilen.js)
  const o = t.options.find((x) => `${eng.id}-intake-${x.v}` === intakeId) || t.options[0];
  const g = t.geo, G = new GB({ name: 'intake' }); G.hot = false;
  const snD = o.snorkelD || g.snorkelD, snL = o.snorkelL || g.snorkelL, V = g.boxL * (o.boxScale || 1) * 1e-3;
  const out = G.outlet(snD, 2);
  G.branch(G.port(0), out, [
    { L: g.runnerL, d: g.runnerD, role: 'runner' },
    { L: g.tbL, d: g.tbD + 4, role: 'boot', j: { type: 'orifice', d: g.tbD, cd: 0.8, L: 0.02, throttle: true } },
    { L: g.bootL, d: g.bootD, role: 'boot' },
    { L: 0.07, d: 90, role: 'plenum', j: { type: 'screen', open: 0.5 } },
    { L: snL, d: snD, role: 'snorkel', j: { type: 'volume', V } },
  ]);
  const net = G.done();
  net.mouthGain = o.mouthGain; net.hissGain = o.hissGain;
  net.meta = { intakeId: `${eng.id}-intake-${o.v}`, name: o.name, provenance: `src/audio/physical/networks-singles.js · ${eng.id} intake (${t.notes})` };
  return net;
}

// ── Husqvarna Vitpilen 401 Gen 1 / Gen 2 (sound-only): option tables, compilers and intakes live in networks-vitpilen.js;
//    registered here so networks.js dispatches them like the SX 125 / SM 610 (append-only; the rows above are untouched) ──
import { VIT_OPTIONS, VIT_BUILD, VIT_INTAKES, VIT_RESEARCH } from './networks-vitpilen.js';
Object.assign(OPTIONS, VIT_OPTIONS); Object.assign(BUILD, VIT_BUILD); Object.assign(INTAKES, VIT_INTAKES);
for (const id of Object.keys(VIT_OPTIONS)) SINGLES.add(id);
