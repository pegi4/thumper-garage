// 2020 BMW F 900 XR (K84, type 0K21 EU, full-power 77 kW) workshop choices.
// OEM numbers come from the saved early EU/ECE dealer fiche transcription in
// research/bmw-f900xr/parts.json, catalogue f-900-xr-0k21-0k23-ece (MY2020-2024),
// checked against MODELING-SHEET.md, VERIFICATION.md and colours.json.
// The 2025+ revision (0R01, catalogue f-900-xr-25-0r01-0r03-ece) and A2/US
// variants are not borrowed here. The early fiche has no tyre rows, so tyres
// are sourced as OEM sizes/fitment only and no tyre part number is invented.
import { f900xr } from '../../data/f900xr.js';
import { exhaustVisualSpec } from '../../core/aftermarket/visual.js';

const sheet = 'research/bmw-f900xr/MODELING-SHEET.md';
const colours = 'research/bmw-f900xr/colours.json';
const fiche = 'research/bmw-f900xr/parts.json · f-900-xr-0k21-0k23-ece (MY2020-2024)';
const src = (assembly, ref, title) => `${fiche} · ${assembly} ${title} ref ${ref}`;
const SOUND_ONLY = 'stock 2020–24 0K21 3D exhaust retained';

const paintNote = (colour, i) => {
  const base = 'Official BMW Motorrad paint code and colour name from colours.json and PK2019; bodywork hex is an approximate studio-photo sample, not a published paint chip; Granite Grey metallic matt tank centre cover/radiator trim is the contrasting finish.';
  if (i === 0) {
    return 'Basic — Light White (Lightwhite uni) YNB5: Light White bodywork with Granite Grey metallic matt tank centre cover and radiator trim, silver cast rims and black fork tubes (fiche 31_1410 "Fixed outer fork tube, black" 31 42 8 358 765). ' + base;
  }
  if (i === 1) {
    return 'Style Sport — Racing Red (uni) YNA5: Racing Red bodywork with Granite Grey metallic matt tank centre cover and radiator trim, black cast rims and gold anodised fork tubes (fiche 31_1410 "Fork tube, gold" 31 42 9 467 894), tinted Sport windscreen and "Sport" inscription. ' + base;
  }
  return base;
};

export const f900xrWorkshop = {
  colors: f900xr.colors,
  defaultExhaustId: f900xr.sound?.stockExhaustId ?? 'f900xr-stock',
  paintTitle: 'BMW F 900 XR 2020 (K84, 0K21 EU full-power) factory colours · Light White / Racing Red Sport',
  paintBadge: 'OEM paint codes YNB5 / YNA5 · estimated hex',
  paintMap: f900xr.colors.map((colour, i) => ({
    scheme: null,
    match: 'estimate',
    rimKey: i === 0 ? 'partNo' : 'blackPartNo',
    rimLabel: i === 0 ? 'Silver alloy' : 'Midnight Black',
    note: paintNote(colour, i),
  })),
  // Keep the 3D service references and the downloadable configuration together.
  async partsByPaint(index) {
    const { paintFiche, paintGroupedFiche } = await import('../../bikes/f900xr/oem.js');
    const { tank_cover } = paintFiche[index];
    const trim = paintGroupedFiche[index];
    const diagram = tank_cover[1].split(' #')[0];
    const panels = [];
    for (const [partNo, src, name] of [
      [...tank_cover.slice(0, 2), 'Tank centre cover'],
      ...Object.values(trim).flat().filter(row => row[1].startsWith(diagram + ' #')),
      ...(index === 0 ? [trim.windscreen[0]] : []), trim.fork_outer_left[0], trim.fork_outer_right[0],
    ]) {
      const prior = panels.find(p => p.partNo === partNo);
      if (prior) prior.qty++;
      else panels.push({ partNo, name, src, qty: 1 });
    }
    return { panels };
  },
  rims: {
    front: {
      size: '17 × MT3.50',
      partNo: '36 31 8 531 205',
      blackPartNo: '36 31 8 550 395',
      name: 'Front cast aluminium wheel, 17 × 3.50 (silver for Light White YNB5 / black for Racing Red YNA5)',
      src: `${src('36_2476', '01', 'Cast rim, front')}: 36 31 8 531 205 "Cast iron rim silver front" 3.5X17 and 36 31 8 550 395 "Cast wheel, black, front" 3,5X17 · ${sheet} §1 (3.50 × 17 cast wheel front) · ${colours} nonBodyFinishes wheels (MY2020 basic silver rims, Exclusive/Sport Midnight Black)`,
    },
    rear: {
      size: '17 × MT5.50',
      partNo: '36 31 8 567 893',
      blackPartNo: '36 31 9 457 007',
      name: 'Rear cast aluminium wheel, 17 × 5.50 (silver for Light White YNB5 / black for Racing Red YNA5)',
      src: `${src('36_2480', '01', 'Cast rim, rear')}: 36 31 8 567 893 "Cast iron rim silver rear" 5.5X17 and 36 31 9 457 007 "Cast rim, black rear" 5.5X17 · ${sheet} §1 (5.50 × 17 cast wheel rear) · ${colours} nonBodyFinishes wheels (MY2020 basic silver rims, Exclusive/Sport Midnight Black)`,
    },
    finishes: [
      { id: 'oem', label: 'OEM cast finish (follows scheme: silver YNB5 / black YNA5)', hex: null, metalness: 0.8, roughness: 0.3 },
      { id: 'silver', label: 'OEM silver cast aluminium (YNB5, photo-estimated hex)', hex: '#b9bcc0', metalness: 0.85, roughness: 0.28 },
      { id: 'black', label: 'OEM black cast aluminium (YNA5, photo-estimated hex)', hex: '#18191b', metalness: 0.35, roughness: 0.55 },
      { id: 'polished', label: 'Polished cast alloy preview', hex: '#e8eaec', metalness: 1, roughness: 0.12 },
    ],
    note: 'Finish-only preview on the original 17 × MT3.50 / 17 × MT5.50 cast aluminium wheels; dimensions, hubs, brake mounts and fittings stay unchanged. Light White YNB5 uses silver rims (36 31 8 531 205 / 36 31 8 567 893); Racing Red Style Sport YNA5 uses black rims (36 31 8 550 395 / 36 31 9 457 007). Finish hex values are photo estimates, not paint specifications; spoke count is not stated in the local sources.',
  },
  tyres: {
    oem: {
      brand: 'OEM road tyre fitment (supplier and part numbers not listed in the early EU fiche or rider’s manual)',
      front: '120/70 ZR17 M/C (58W)',
      rear: '180/55 ZR17 M/C (73W)',
      knobPattern: 'street',
      street: true,
      src: `${sheet} §1 (3.50x17 rim with 120/70 ZR17 front, 5.50x17 rim with 180/55 ZR17 rear; tubeless road tyres) · research/bmw-f900xr/VERIFICATION.md §3 rows 30-33 (RM 11/2019 p.226, PK2019 p.38) · ${fiche} has cast-rim rows but no separate tyre rows, so sizes/fitment are given without part numbers`,
    },
    alternatives: [],
  },
  stockExhaustParts: [
    { partNo: '18 51 8 394 361', name: 'Exhaust manifold, EU5 (one-piece 2-into-1 headers, under-engine pre-silencer and 3-way catalyst box)', qty: 1, src: src('18_1765', '01', 'Exhaust manifold with end muffler') },
    { partNo: '11 78 8 405 117', name: 'Oxygen sensor, 625 mm', qty: 1, src: src('18_1765', '02', 'Exhaust manifold with end muffler') },
    { partNo: '11 78 8 393 838', name: 'Oxygen sensor, 500 mm', qty: 1, src: src('18_1765', '03', 'Exhaust manifold with end muffler') },
    { partNo: '18 21 7 676 551', name: 'Securing nut, M7-10 (exhaust flange)', qty: 4, src: src('18_1765', '04', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 9 899 020', name: 'Cover, manifold', qty: 1, src: src('18_1765', '05', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 529 128', name: 'Body screw without shoulder, M5X10-A2-70', qty: 5, src: src('18_1765', '06', 'Exhaust manifold with end muffler') },
    { partNo: '46 63 7 694 548', name: 'C-clip nut, self-locking, M5', qty: 5, src: src('18_1765', '07', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 565 022', name: 'Rear muffler (underfloor right-side silencer)', qty: 1, src: src('18_1765', '08', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 358 802', name: 'End cap (dark faceted silencer outlet)', qty: 1, src: src('18_1765', '09', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 358 801', name: 'Cover (silencer)', qty: 1, src: src('18_1765', '10', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 553 721', name: 'Clamp, D=53MM (manifold-to-silencer joint)', qty: 1, src: src('18_1765', '11', 'Exhaust manifold with end muffler') },
    { partNo: '18 21 7 717 852', name: 'Vibration insulation', qty: 2, src: src('18_1765', '12', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 393 198', name: 'Bracket exhaust', qty: 1, src: src('18_1765', '15', 'Exhaust manifold with end muffler') },
    { partNo: '07 12 9 907 383', name: 'Fillister-head screw, M8X20-8.8-ZNNIV', qty: 4, src: src('18_1765', '16', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 358 803', name: 'Holder (silencer)', qty: 1, src: src('18_1765', '17', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 563 059', name: 'Washer, 8.4X45X1.5', qty: 1, src: src('18_1765', '18', 'Exhaust manifold with end muffler') },
    { partNo: '07 12 9 907 404', name: 'Fillister-head screw, M6X12-8.8-ZNNIV', qty: 2, src: src('18_1765', '19', 'Exhaust manifold with end muffler') },
    { partNo: '11 78 9 457 295', name: 'Holder (oxygen sensor wiring)', qty: 1, src: src('18_1765', '20', 'Exhaust manifold with end muffler') },
    { partNo: '07 12 9 908 527', name: 'Fillister-head screw, M10X30-10.9-MK', qty: 1, src: src('18_1765', '21', 'Exhaust manifold with end muffler') },
    { partNo: '18 51 8 542 088', name: 'Gasket for exhaust manifold', qty: 1, src: src('18_1765', '22', 'Exhaust manifold with end muffler') },
  ],
  stockIntakeParts: [
    { partNo: '13 71 8 404 341', name: 'Intake muffler (airbox, shared under tank cover)', qty: 1, src: src('13_1962', '01', 'Intake muffler') },
    { partNo: '13 72 8 561 572', name: 'Air cleaner (panel filter element)', qty: 1, src: src('13_1962', '02', 'Intake muffler') },
    { partNo: '13 71 8 561 571', name: 'Filter frame', qty: 1, src: src('13_1962', '03', 'Intake muffler') },
    { partNo: '13 71 8 558 947', name: 'Intake snorkel, left', qty: 1, src: src('13_1962', '11', 'Intake muffler') },
    { partNo: '13 71 8 558 948', name: 'Intake snorkel, right (NLA at dealer)', qty: 1, src: src('13_1962', '11', 'Intake muffler') },
    { partNo: '13 54 8 564 772', name: 'Throttle Housing Assy (2 × 48 mm ride-by-wire throttles)', qty: 1, src: src('13_1968', '01', 'Throttle valve and actuator') },
    { partNo: '13 64 8 546 484', name: 'Injection valve (injector)', qty: 2, src: src('13_1968', '02', 'Throttle valve and actuator') },
    { partNo: '13 64 1 437 476', name: 'O-ring, 7,52X3,51', qty: 2, src: src('13_1968', '03', 'Throttle valve and actuator') },
    { partNo: '13 64 7 675 557', name: 'O-ring, 8,3X3,05', qty: 2, src: src('13_1968', '04', 'Throttle valve and actuator') },
    { partNo: '13 54 8 552 534', name: 'Spring clip', qty: 2, src: src('13_1968', '05', 'Throttle valve and actuator') },
    { partNo: '11 00 8 569 335', name: 'Intake manifold', qty: 2, src: src('11_6779', '01', 'Intake manifold') },
    { partNo: '11 61 7 680 689', name: 'Muffler clamp, D=61MM, B=9MM (intake manifold clamps)', qty: 2, src: `${src('13_1962', '07', 'Intake muffler')} and ${src('11_6779', '03', 'Intake manifold')}` },
  ],
  // The 2020-24 0K21 EU uses one stock exhaust system; no 2025+ 0R01 parts are listed here.
  stockExhaustVariants: {},
  // No borrowed accessories from other models.
  accessories: {},
  exhaustVisual(option) {
    const v = exhaustVisualSpec(option, { bikeSilencers: 1 });
    if (option.id === 'f900xr-stock') {
      return {
        ...v,
        label: 'OEM 2020–24 0K21 EU exhaust: 2-into-1 manifold 18 51 8 394 361 (EU5 pre-silencer/catalyst) + clamp 18 51 8 553 721 D=53 mm + right underfloor silencer 18 51 8 565 022',
      };
    }
    if (option.id === 'f900xr-straight') {
      return {
        ...v, kind: 'sound-only',
        label: `Sound-only physics reference — open manifold; ${SOUND_ONLY}`,
      };
    }
    return {
      ...v, kind: 'sound-only',
      label: `Sound-only alternative — physical fitment not modelled; ${SOUND_ONLY}`,
    };
  },
};
