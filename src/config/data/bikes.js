// ─────────────────────────────────────────────────────────────────────────────
// Configurator: hand-curated per-bike option data (everything that is NOT already a machine-readable
// source elsewhere). Every OEM part number below exists in src/data/catalog/<bike>.catalog.json
// (checked by `node tools/config-test.mjs`); every aftermarket entry names its brand/model and a source.
//
// Sources used:
//   OEM part numbers, rim/tyre sizes ............ src/data/catalog/<bike>.catalog.json (dealer-fiche transcriptions)
//   OEM tyre sizes / brands ..................... research/<bike>/dimensions.json + service-data.json (keys tyre.*)
//   colour scheme ↔ OEM scheme mapping .......... specs.js colors[] (what the 3D model renders) vs catalogue schemes[]
//   aftermarket tyre sizes ...................... maker/retailer size lists (URLs per entry, checked 2026-12)
//   aftermarket tanks / handguards / racks ...... maker listings (URLs per entry)
// Exhaust + intake options are NOT here: they come from src/audio/exhausts.js (research/sounds/EXHAUSTS.json).
// ─────────────────────────────────────────────────────────────────────────────

import { a35Workshop } from './a35.js';
import { apnWorkshop } from './apn6.js';
import { sm610Workshop } from './sm610.js';
import { sx125Workshop } from './sx125.js';
import { vit401g1Workshop } from './vit401g1.js';
import { fz6Workshop } from './fz6.js';
import { vit401g2Workshop } from './vit401g2.js';
import { f900xrWorkshop } from './f900xr.js';
import { SHOP_GROUPS } from './shop.js';

const CAT = (bike, fig, ref) => `src/data/catalog/${bike}.catalog.json · ${fig}${ref ? ` ref ${ref}` : ''}`;

// ── tyres: popular alternatives (real sizes) ─────────────────────────────────
// knobPattern → primitives.tire() tread generator: 'mx' | 'mx-soft' | 'dualsport' | 'trail'
//   'mx'      intermediate / hard-pack MX-desert knobby (XR650R OEM IRC): dense, medium-height knobs
//   'mx-soft' soft-terrain MX (Geomax MX33): taller knobs, much more open spacing, split centre blocks
const TYRE_SRC = {
  mx33: 'https://www.dunlop-moto.com/cs_cz/tires/geomax-mx33--gx-mx33.html (80/100-21 51M, 110/100-18 64M)',
  d606: 'https://www.happy-trail.com/dunlop-d606-rear-tire-120-90-18-m-c-65r-tt-45162233.html · sportsbikeshop.co.uk D606 90/90-21 54R · vividracing D606 130/90-17 68R',
  d605: 'https://www.tires-easy.com/3.00-21/dunlop-tires/d605/tirecode/45154985 · mxlocker D605 4.60-18 63P · walmart D605 4.60-17 62P',
  mt21: 'https://pirelli.com/minisite/pirelli-motorcycle-tyre-guide-2015/files/assets/basic-html/page-32.html (90/90-21 54R) · oponeo MT21 130/90-17 68P',
  sr244: 'https://www.revzilla.com/motorcycle/shinko-244-dual-sport-tires (3.00-21, 4.60-18, 4.60-17)',
};
const ALT_TYRES_18 = [
  { id: 'mx', category: 'MX knobby, soft–intermediate terrain (off-road only)', brand: 'Dunlop', model: 'Geomax MX33', front: '80/100-21 51M', rear: '110/100-18 64M', knobPattern: 'mx-soft', street: false, source: TYRE_SRC.mx33 },
  { id: 'ds5050', category: '50/50 dual-sport (DOT)', brand: 'Dunlop', model: 'D606', front: '90/90-21 54R', rear: '120/90-18 65R', knobPattern: 'dualsport', street: true, source: TYRE_SRC.d606 },
  { id: 'trail8020', category: '80/20 trail (DOT)', brand: 'Dunlop', model: 'D605', front: '3.00-21 51P', rear: '4.60-18 63P', knobPattern: 'trail', street: true, source: TYRE_SRC.d605 },
  { id: 'sr244', category: 'budget dual-sport (DOT)', brand: 'Shinko', model: 'SR244 Golden Boy', front: '3.00-21 57L', rear: '4.60-18 63P', knobPattern: 'trail', street: true, source: TYRE_SRC.sr244 },
];
const ALT_TYRES_17 = [
  { id: 'mx', category: 'knobby (DOT, off-road biased)', brand: 'Pirelli', model: 'MT 21 Rallycross', front: '90/90-21 54R', rear: '130/90-17 68P', knobPattern: 'mx', street: true, source: TYRE_SRC.mt21 },
  { id: 'ds5050', category: '50/50 dual-sport (DOT)', brand: 'Dunlop', model: 'D606', front: '90/90-21 54R', rear: '130/90-17 68R', knobPattern: 'dualsport', street: true, source: TYRE_SRC.d606 },
  { id: 'trail8020', category: '80/20 trail (DOT)', brand: 'Dunlop', model: 'D605', front: '3.00-21 51P', rear: '4.60-17 62P', knobPattern: 'trail', street: true, source: TYRE_SRC.d605 },
  { id: 'sr244', category: 'budget dual-sport (DOT)', brand: 'Shinko', model: 'SR244 Golden Boy', front: '3.00-21 57L', rear: '4.60-17 62P', knobPattern: 'trail', street: true, source: TYRE_SRC.sr244 },
];

// ── aftermarket handguards / racks / tanks shared entries ────────────────────
const WRAP_GUARDS = {
  id: 'wrap', label: 'Wrap-around aluminium-backbone handguards', oem: false,
  brand: 'Barkbusters', model: 'Storm (aluminium backbone + plastic deflector) — or equivalent',
  visual: 'handguards-wrap', source: 'https://barkbusters.net/ (Storm handguard kits list fitments for these bikes; bike-specific mount kit varies)',
};
const DEFLECTOR_GUARDS = {
  id: 'deflector', label: 'Open plastic deflectors (bar-mounted)', oem: false,
  brand: 'Acerbis', model: 'Rally Profile / Dual Road style deflector', visual: 'handguards-open',
  source: 'https://www.acerbis.com/ (universal 22 mm bar handguards)',
};
const ALU_BASH = {
  id: 'bash', label: 'Large aluminium bash plate', oem: false, brand: 'Moose Racing / Flatland / Cycra (bike-specific)',
  model: '4.8–6 mm 5052/6061 aluminium skid plate', visual: 'skid-alu',
  source: 'maker fitment lists (e.g. https://www.mooseracing.com skid plates by model)',
};
const TUBE_RACK = {
  id: 'rack', label: 'Tubular rear luggage rack', oem: false, brand: 'Happy Trail / Pro Moto Billet / SW-Motech (bike-specific)',
  model: 'steel or aluminium tail rack', visual: 'rack-tube', source: 'maker fitment lists (e.g. https://www.happy-trail.com racks by model)',
};

/** Per-bike data. `paintMap[i]` describes specs.colors[i] (the scheme the 3D model renders for colorIndex i). */
export const BIKE_DATA = {
  xr650r: {
    paintMap: [
      { scheme: '2000_2007_all_fighting_red', match: 'exact', note: 'the only OEM scheme 2000–07 (yearly decal sets only)' },
      { scheme: '2000_2007_all_fighting_red', match: 'exact', note: '2000–02 style graphics of the same scheme' },
    ],
    rims: {
      front: { size: '21 × 1.60', holes: 32, partNo: '44701-MN1-671', name: 'RIM FRONT WHEEL', src: CAT('xr650r', 'F-10', '10') },
      rear: { size: '18 × 2.15', holes: 36, partNo: '42701-MN1-682', name: 'RIM REAR WHEEL', src: CAT('xr650r', 'F-13', '11') },
    },
    tyres: {
      oem: { brand: 'IRC (OEM)', front: '80/100-21 51M', rear: '110/100-18 64M', knobPattern: 'mx', frontPartNo: '44711-KT0-654', rearPartNo: '42711-MN1-653',
        src: 'research/xr650r/dimensions.json front/rear.tyre.size_us; ' + CAT('xr650r', 'F-10/F-13', '11/12') },
      alternatives: ALT_TYRES_18,
    },
    stockExhaustParts: [{ partNo: '18300-MBN-671', name: 'MUFFLER ASSY', qty: 1, src: CAT('xr650r', 'F-17', '3') }],
    stockIntakeParts: [{ partNo: '17204-MBN-670', name: 'ELEMENT, AIR CLEANER', qty: 1, src: CAT('xr650r', 'F-16', '3') }],
    accessories: {
      handguards: [
        { id: 'stock', label: 'OEM knuckle guards (R-134)', oem: true, stock: true, parts: [
          { partNo: '53185-MBN-670ZB', name: 'GUARD, L. KNUCKLE *R134*', qty: 1, src: CAT('xr650r', 'F-3-1', '26') },
          { partNo: '53180-KCZ-000ZB', name: 'GUARD R KNU R134', qty: 1, src: CAT('xr650r', 'F-4-1', '12') }] },
        WRAP_GUARDS],
      skid: [
        { id: 'stock', label: 'OEM aluminium skid plate (NH-146M)', oem: true, stock: true, parts: [{ partNo: '50351-MBN-670ZC', name: 'PLATE, SKID *NH146M*', qty: 1, src: CAT('xr650r', 'F-26', '18') }] },
        ALU_BASH],
      rack: [{ id: 'stock', label: 'No rack (stock)', oem: true, stock: true, parts: [] }, TUBE_RACK],
      tank: [
        { id: 'stock', label: 'Stock 10 L tank', oem: true, stock: true, parts: [] },
        { id: 'large', label: 'Oversize tank (IMS)', oem: false, brand: 'IMS', model: 'XR650R 2000–07 oversize fuel tank (capacity per IMS listing)', capacityL: null, scale: [1.04, 1.12, 1.1], visual: 'tank-scale',
          source: 'https://www.cyclegear.com/parts/ims-fuel-tank-honda-xr650r-2000-2007 (capacity not confirmed in sources)' }],
      cowl: [
        { id: 'stock', label: 'Off-road number-plate cowl (US)', oem: true, stock: true, parts: [] },
        { id: 'ed', label: 'ED road kit headlight (parts list only)', oem: true, visual: 'none', parts: [], note: 'European (ED) model: headlight F-1-1, meter F-2-1, taillight F-23-1 (research/xr650r/fiche/VARIANTS.md)' }],
    },
  },

  xr650l: {
    paintMap: [
      { scheme: null, match: 'none', note: '2023–24 white: colour code not in the 1993–2006 catalogues' },
      { scheme: null, match: 'none', note: '2023 white: colour code not in the 1993–2006 catalogues' },
      { scheme: null, match: 'none', note: '≈2009–22 white: colour code not in the 1993–2006 catalogues' },
      { scheme: '2000_2021_us_fighting_red', match: 'exact', note: '2006 COLOR6 table (R-134 Fighting Red)' },
    ],
    rims: {
      front: { size: '21 × 1.60', holes: 32, partNo: '44701-MY6-671', name: 'RIM,FRONT', src: CAT('xr650l', 'F 10', '10') },
      rear: { size: '18 × 2.15', holes: 36, partNo: '42701-MY6-671', name: 'RIM,REAR WHEEL', src: CAT('xr650l', 'F 13', '13') },
    },
    tyres: {
      oem: { brand: 'Dunlop K850 / Bridgestone TW301-TW52 (OEM)', front: '3.00-21 51S', rear: '4.60-18 63S', knobPattern: 'trail', frontPartNo: '44711-MY6-673', rearPartNo: '42711-MY6-674',
        src: 'research/xr650l/dimensions.json tyre.*; ' + CAT('xr650l', 'F 10/F 13', '11/14') },
      alternatives: ALT_TYRES_18,
    },
    stockExhaustParts: [{ partNo: '18310-MY6-670', name: 'MUFFLER COMP.', qty: 1, src: CAT('xr650l', 'F 18', '5') }],
    stockIntakeParts: [{ partNo: '17214-MY6-670', name: 'ELEMENT,AIR CLEAN', qty: 1, src: CAT('xr650l', 'F 17', '6') }],
    accessories: {
      handguards: [
        // the model wears the white OEM shells of the Honda photos; the red pair is the same shell in another colour
        { id: 'stock', label: 'OEM knuckle guards, white (NH-138)', oem: true, stock: true, parts: [
          { partNo: '53185-MK5-000-ZA', name: 'GUARD, L. KNUCKLE', qty: 1, src: CAT('xr650l', 'COLOR1-1993', '10') },
          { partNo: '53180-KF0-770-ZB', name: 'GUARD, R. KNUCKLE', qty: 1, src: CAT('xr650l', 'COLOR1-1993', '11') }] },
        { id: 'oem', label: 'OEM knuckle guards, red (R-134)', oem: true, visual: 'handguards-open', parts: [
          { partNo: '53185-MK5-000-ZB', name: 'GUARD,L.KN*R-134*', qty: 1, src: CAT('xr650l', 'F 03', '21') },
          { partNo: '53180-KF0-770-ZD', name: 'GUARD,R.KN*R-134*', qty: 1, src: CAT('xr650l', 'F 04', '12') }] },
        WRAP_GUARDS,
        { id: 'none', label: 'Remove handguards', oem: true, visual: 'hide', parts: [] }], // append only: the place is part of the share code
      skid: [
        { id: 'stock', label: 'OEM skid pipe (NH-146M)', oem: true, stock: true, parts: [{ partNo: '50360-MY6-670-ZB', name: 'PIPE COMP*NH146M*', qty: 1, src: CAT('xr650l', 'F 29', '13') }] },
        ALU_BASH],
      rack: [{ id: 'stock', label: 'No rack (stock)', oem: true, stock: true, parts: [] }, TUBE_RACK],
      tank: [
        { id: 'stock', label: 'Stock 10.5 L tank', oem: true, stock: true, parts: [] },
        { id: 'large', label: 'IMS 4.0 US gal (15 L) tank', oem: false, brand: 'IMS', model: 'Fuel tank Honda XR650L 1993–2025, 4.0 gal', capacityL: 15.1, scale: [1.05, 1.06, 1.2], visual: 'tank-scale',
          source: 'https://www.revzilla.com/motorcycle/ims-fuel-tank-honda-xr650l-1993-2023-white-40-gall-1' }],
      cowl: [{ id: 'stock', label: 'OEM headlight cowl / number board', oem: true, stock: true, parts: [] }],
    },
  },

  xt600: {
    paintMap: [
      { scheme: '1988_eu_white_firered', match: 'exact', note: 'colour type B 0036 WHITE (the reference bike)' },
      { scheme: '1987_eu_faraway_blue', match: 'closest', note: 'blue scheme; OEM type C is Faraway Blue with Radical White frame parts' },
    ],
    rims: {
      front: { size: '21 × 1.60', holes: 36, partNo: '94416-21449-00', name: 'RIM (1.60-21)(2KF) DAIDO/GOLD', src: CAT('xt600', '2KF-EUR87-0027', '08') },
      rear: { size: '18 × 2.50', holes: 36, partNo: '94425-18450-00', name: 'RIM (2.50-18)(2KF) DAIDO/GOLD', src: CAT('xt600', '2KF-EUR87-0028', '16') },
    },
    tyres: {
      oem: { brand: 'Dunlop / Bridgestone (OEM)', front: '3.00-21 51P', rear: '4.60-18 63P', knobPattern: 'trail', frontPartNo: '94130-214F8-00', rearPartNo: '94146-181N2-00',
        src: 'research/xt600/dimensions.json chassis.tyre.*; ' + CAT('xt600', '0027/0028', '09/17') },
      alternatives: ALT_TYRES_18,
    },
    stockExhaustParts: [{ partNo: '2KF-14711-00-00', name: 'MUFFLER 1', qty: 1, src: CAT('xt600', '2KF-EUR87-0010', '06') }],
    stockIntakeParts: [{ partNo: '34L-14451-00-00', name: 'ELEMENT, AIR CLEANER', qty: 1, src: CAT('xt600', '2KF-EUR87-0008', '11') }],
    accessories: {
      handguards: [
        // the 2KF model carries its OEM brush guards (handguard_left/right) — they are the stock choice
        { id: 'stock', label: 'OEM brush guards (scheme colour, stock)', oem: true, stock: true, parts: [
          { partNo: '1LN-26141-00-00', name: 'GUARD, BRUSH 1 (WHITE)', qty: 1, src: CAT('xt600', '2KF-EUR87-0030', '14') },
          { partNo: '1LN-26142-00-00', name: 'GUARD, BRUSH 2 (WHITE)', qty: 1, src: CAT('xt600', '2KF-EUR87-0030', '15') }] },
        { id: 'oem', label: 'Brush guards removed', oem: true, visual: 'hide', parts: [], note: 'bare bar ends (the OEM guards come off with their two bar-end bolts)' },
        WRAP_GUARDS],
      skid: [
        { id: 'stock', label: 'OEM engine protector (frame colour)', oem: true, stock: true, parts: [{ partNo: '2KF-W2147-00-FH', name: 'PROTECTOR, ENGINE (FIRE RED)', qty: 1, src: CAT('xt600', '2KF-EUR87-0018', '12') }] },
        ALU_BASH],
      rack: [
        { id: 'stock', label: 'OEM carrier (stock on the model)', oem: true, stock: true, parts: [
          { partNo: '33G-24850-00-00', name: 'CARRIER BOX ASSY', qty: 1, src: CAT('xt600', '2KF-EUR87-0026', '09') },
          { partNo: '33G-24833-00-00', name: 'BRACKET, CARRIER 2', qty: 1, src: CAT('xt600', '2KF-EUR87-0026', '10') }] },
        { id: 'sub', label: 'OEM sub-carrier (DK/N/S market kit)', oem: true, visual: 'rack-tube', parts: [
          { partNo: '2KF-24830-00-00', name: 'SUB CARRIER ASSY', qty: 1, src: CAT('xt600', '2KF-EUR87-0045', '02') }] }],
      cowl: [{ id: 'stock', label: 'OEM headlight cowling (scheme colour)', oem: true, stock: true, parts: [] }],
    },
  },

  dr650se: {
    paintMap: [
      { scheme: '2023_2026_a8w', match: 'exact', note: 'A8W Solid Black & Iron Gray' },
      { scheme: '2021_e24_black_019', match: 'closest', note: '019 Solid Black (2021 M1 catalogue picks)' },
      { scheme: '2022_019', match: 'closest', note: '019 Solid Black; orange graphic is a market decal set' },
      { scheme: '2009_019', match: 'closest', note: '019 black 2009–10' },
      { scheme: '2023_2026_30h', match: 'exact', note: '30H Solid Special White No.2' },
      { scheme: '2027_gy8', match: 'exact', note: 'GY8 Champion Yellow No.2 / Solid Black' },
    ],
    rims: {
      front: { size: '21 × 1.85', holes: 36, partNo: '55311-44B00', name: 'RIM,FRONT WHEEL (21X1.85)', src: CAT('dr650se', 'FIG.530A', '13') },
      rear: { size: '17 × 2.50', holes: 36, partNo: '65311-32E01', name: 'RIM,RR WHEEL (17M/CXMT2.50)', src: CAT('dr650se', 'FIG.550A', '22') },
    },
    tyres: {
      oem: { brand: 'OEM fitment (market-dependent brand)', front: '90/90-21 54S', rear: '120/90-17 64S', knobPattern: 'trail', frontPartNo: '55110-32E00', rearPartNo: '65110-32E00',
        src: CAT('dr650se', 'FIG.530A/550A', '10/24') },
      alternatives: ALT_TYRES_17,
    },
    stockExhaustParts: [{ partNo: '14310-32E21', name: 'BODY,MUFFLER', qty: 1, src: CAT('dr650se', 'FIG.163A', '9') }],
    stockIntakeParts: [{ partNo: '13780-32E00', name: 'FILTER (air cleaner element)', qty: 1, src: CAT('dr650se', 'FIG.155A', '2') }],
    accessories: {
      handguards: [{ id: 'stock', label: 'No handguards (stock)', oem: true, stock: true, parts: [] }, WRAP_GUARDS, DEFLECTOR_GUARDS],
      skid: [{ id: 'stock', label: 'OEM engine guard', oem: true, stock: true, parts: [] }, ALU_BASH],
      rack: [{ id: 'stock', label: 'OEM grab handles', oem: true, stock: true, parts: [] }, TUBE_RACK],
      tank: [
        { id: 'stock', label: 'Stock 13 L tank (12 L CA/global)', oem: true, stock: true, parts: [{ partNo: '49100-32E60-019', name: 'TANK ASSY,FUEL (BLACK)', qty: 1, src: CAT('dr650se', 'FIG.420A', '1-1') }] },
        { id: 'large', label: 'IMS 4.9 US gal (18.5 L) tank', oem: false, brand: 'IMS', model: 'DR650 1996–2021 4.9 gal fuel tank (cap + petcock incl.)', capacityL: 18.5, scale: [1.06, 1.18, 1.16], visual: 'tank-scale',
          source: 'https://procycle.us/product/368-gas-tank-ims-49-gallon' }],
      cowl: [{ id: 'stock', label: 'OEM headlight cowl', oem: true, stock: true, parts: [] }],
    },
  },

  nx650: {
    paintMap: [
      { scheme: '1991_m_eu_white_blue', match: 'closest', note: 'NH-196 Ross White / PB-198 Neo Blue frame — 1991 (M) England parts' },
      { scheme: null, match: 'none', note: 'teal/pink ≈1990–92 scheme: no catalogue scheme transcribed' },
      { scheme: null, match: 'none', note: 'RD08 (1996–2002) scheme: outside the RD02 catalogues' },
    ],
    rims: {
      front: { size: '21 × 1.60', holes: 36, partNo: '44701-MN9-003', name: 'RIM,FRONT WHEEL', src: CAT('nx650', 'F__1000', '10') },
      rear: { size: '17 × 2.15', holes: 36, partNo: '42701-MN9-003', name: 'RIM,REAR WHEEL', src: CAT('nx650', 'F__1400', '12') },
    },
    tyres: {
      oem: { brand: 'Bridgestone / Dunlop (OEM)', front: '90/90-21 54S', rear: '120/90-17 64S', knobPattern: 'trail', frontPartNo: '44711-MN9-013', rearPartNo: '42711-MN9-013',
        src: 'research/nx650/dimensions.json tyre.*; ' + CAT('nx650', 'F__1000/F__1400', '11/13') },
      alternatives: ALT_TYRES_17,
    },
    stockExhaustParts: [
      { partNo: '18310-MW2-780', name: 'MUFFLER COMP.,R.EX', qty: 1, src: CAT('nx650', 'F__2000', '5') },
      { partNo: '18410-MW2-780', name: 'MUFFLER COMP.,L.EX', qty: 1, src: CAT('nx650', 'F__2000', '13') }],
    stockIntakeParts: [{ partNo: '17213-MW2-780', name: 'ELEMENT COMP.,AIR', qty: 1, src: CAT('nx650', 'F__1900', '15') }],
    accessories: {
      handguards: [
        { id: 'stock', label: 'OEM knuckle guards (scheme colour)', oem: true, stock: true, parts: [
          { partNo: '53185-MN9-000ZE', name: 'GUARD,L.KN*NH196*', qty: 1, src: CAT('nx650', 'F__0300', '21') },
          { partNo: '53180-MN9-000ZE', name: 'GUARD,R.KN*NH196*', qty: 1, src: CAT('nx650', 'F__0400', '23') }] },
        { id: 'none', label: 'Remove handguards', oem: true, visual: 'hide', parts: [] },
        WRAP_GUARDS],
      skid: [
        { id: 'stock', label: 'OEM skid plate', oem: true, stock: true, parts: [{ partNo: '50351-MN9-000', name: 'PLATE SKID', qty: 1, src: CAT('nx650', 'F__2900', '18') }] },
        ALU_BASH],
      rack: [
        { id: 'stock', label: 'No rack fitted on the model', oem: true, stock: true, parts: [] },
        { id: 'oem', label: 'OEM rear carrier (Honda)', oem: true, visual: 'rack-tube', parts: [
          { partNo: '50310-MN9-000', name: 'CARRIER,REAR,R', qty: 1, src: CAT('nx650', 'F__1600', '2') },
          { partNo: '50320-MN9-000', name: 'CARRIER,REAR,L', qty: 1, src: CAT('nx650', 'F__1600', '7') },
          { partNo: '50313-MK5-000', name: 'PIPE,CARRIER CROS', qty: 1, src: CAT('nx650', 'F__1600', '4') },
          { partNo: '50315-MK5-000', name: 'BASE,RR.CARRIER', qty: 1, src: CAT('nx650', 'F__1600', '5') }] }],
      tank: [
        { id: 'stock', label: '13 L tank (1988–89, 17500-MN9)', oem: true, stock: true, parts: [{ partNo: '17500-MN9-000ZC', name: 'TANK SUB A*PB198*', qty: 1, src: CAT('nx650', 'F__1500', '7') }] },
        { id: 'large', label: 'OEM 16 L tank (1990+, 17510-MN9-872)', oem: true, capacityL: 16, scale: [1.03, 1.08, 1.07], visual: 'tank-scale', parts: [
          { partNo: '17510-MN9-872ZE', name: 'TANK COMP.*NH196*', qty: 1, src: CAT('nx650', 'F__1500', '7') }] }],
      cowl: [{ id: 'stock', label: 'OEM frame-mounted fairing (scheme colour)', oem: true, stock: true, parts: [] }],
    },
  },
  // Append only. The key order is part of version 1 share codes.
  tomos_apn6: apnWorkshop,
  tomos_a35: a35Workshop,
  sm610: sm610Workshop,
  sx125: sx125Workshop,
  vit401g1: vit401g1Workshop,
  fz6: fz6Workshop,
  vit401g2: vit401g2Workshop,
  f900xr: f900xrWorkshop,
};

/** Labels of the accessory groups, in UI order. */
export const ACCESSORY_GROUPS = [
  { id: 'handguards', label: 'Handguards' },
  { id: 'skid', label: 'Skid plate' },
  { id: 'rack', label: 'Rear rack' },
  { id: 'tank', label: 'Fuel tank' },
  { id: 'cowl', label: 'Headlight / cowl' },
  ...SHOP_GROUPS, // append only: the order is part of the share code
];

/** Rim finishes (generic aftermarket anodised rims; the OEM finish follows the paint scheme). */
export const RIM_FINISHES = [
  { id: 'oem', label: 'OEM (follows scheme)', hex: null, finish: null },
  { id: 'black', label: 'Black anodised', hex: '#16171a', metalness: 0.75, roughness: 0.32 },
  { id: 'silver', label: 'Silver anodised', hex: '#c6c9cd', metalness: 0.95, roughness: 0.28 },
  { id: 'gold', label: 'Gold anodised', hex: '#c9a13b', metalness: 1, roughness: 0.3 },
  { id: 'polished', label: 'Polished alloy', hex: '#e8eaec', metalness: 1, roughness: 0.12 },
];
