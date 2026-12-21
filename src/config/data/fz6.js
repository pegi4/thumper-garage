// 2005 Yamaha FZ6-S Fazer S1 (model code 5VX6, EU/UK, full power 72 kW, non-ABS) workshop choices.
// OEM numbers come from the saved 2005 5VX6 parts catalogue transcription in
// research/yamaha-fz6-fazer/data/catalogue_fz6fazer_2005_5vx6.json, checked against
// research/yamaha-fz6-fazer/{MODELING-SHEET,VERIFICATION}.md and colours.json.
// 2006 5VXB, 2007 5VXL, FZ6-N and FZ6-SA ABS parts/fitments are deliberately not borrowed here.
import { fz6 } from '../../data/fz6.js';
import { exhaustVisualSpec } from '../../core/aftermarket/visual.js';

const sheet = 'research/yamaha-fz6-fazer/MODELING-SHEET.md';
const colours = 'research/yamaha-fz6-fazer/colours.json';
const fiche = 'research/yamaha-fz6-fazer/data/catalogue_fz6fazer_2005_5vx6.json · 2005 5VX6 EU/UK';
const src = (fig, title, ref) => `${fiche} · FIG ${fig} ${title} ref ${ref}`;
const SOUND_ONLY = 'stock 2005 5VX6 3D exhaust retained';

const paintNote = (colour, i) => {
  const base = 'Official 2005 5VX6 colour type/code from PC 1D5VX-352S1 p.6 and colours.json; hex is a photo estimate from colours.json rgbHint (metallic flake not represented; no published paint chip). Silver frame, swingarm and engine follow the 2005 press photos.';
  if (i === 0) {
    return 'Type A — Galaxy Blue: DPBML 0865 dark purplish blue metallic bodywork with SL 0035 silver 5-spoke cast wheels. ' + base;
  }
  if (i === 1) {
    return 'Type B — Diamond Black: DNMB 0853 dark gray metallic bodywork with LGB 0098 low-gloss black 5-spoke cast wheels. ' + base;
  }
  return 'Type C — Silver Storm: BS4 0820 bluish silver bodywork with LGB 0098 low-gloss black 5-spoke cast wheels. ' + base;
};

export const fz6Workshop = {
  colors: fz6.colors,
  defaultExhaustId: fz6.sound?.stockExhaustId ?? 'fz6-stock',
  paintTitle: 'Yamaha FZ6-S Fazer 2005 (5VX6 EU/UK) factory colours · Galaxy Blue / Diamond Black / Silver Storm',
  paintBadge: 'OEM colour types A/B/C · estimated hex',
  paintMap: fz6.colors.map((colour, i) => ({
    scheme: null,
    match: 'estimate',
    rimKey: i === 0 ? 'partNo' : 'lgbPartNo',
    rimLabel: i === 0 ? 'SL 0035 silver' : 'LGB 0098 low-gloss black',
    note: paintNote(colour, i),
  })),
  // Use the same scheme-specific catalogue rows as the 3D inspector.
  async partsByPaint(index) {
    const { blue, black, silver } = await import('../../bikes/fz6/oem.js');
    const { front_rim, rear_rim, ...panels } = [blue, black, silver][index];
    return {
      panels: Object.entries(panels).map(([id, [partNo, src]]) => ({
        partNo, name: id.replaceAll('_', ' '), src,
      })),
      wheels: [front_rim[0], rear_rim[0]],
      wheelColour: index === 0 ? 'SL 0035 silver' : 'LGB 0098 low-gloss black',
    };
  },
  rims: {
    front: {
      size: '17 × MT3.50',
      spokes: 5,
      partNo: '5SL-25168-00-35',
      lgbPartNo: '5SL-25168-00-98',
      name: 'Front cast aluminium wheel, 17 × MT3.50, 5-spoke (SL silver 0035 / LGB low-gloss black 0098)',
      src: `${src(29, 'RUEDA DELANTERA', 1)}: 5SL-25168-00-35 SL PARA DPBML and 5SL-25168-00-98 LGB PARA DNMB,BS4 · ${sheet} §1 (17 × MT3.50 cast aluminium, 5-spoke R6 type) · ${colours} colour codes SL 0035 / LGB 0098`,
    },
    rear: {
      size: '17 × MT5.50',
      spokes: 5,
      partNo: '5SL-25338-00-35',
      lgbPartNo: '5SL-25338-00-98',
      name: 'Rear cast aluminium wheel, 17 × MT5.50, 5-spoke (SL silver 0035 / LGB low-gloss black 0098)',
      src: `${src(31, 'RUEDA TRASERA', 1)}: 5SL-25338-00-35 SL PARA DPBML and 5SL-25338-00-98 LGB PARA DNMB,BS4 · ${sheet} §1 (17 × MT5.50 cast aluminium, 5-spoke R6 type) · ${colours} colour codes SL 0035 / LGB 0098`,
    },
    finishes: [
      { id: 'oem', label: 'OEM cast finish (follows scheme: SL silver A / LGB low-gloss black B–C)', hex: null, metalness: 0.8, roughness: 0.3 },
      { id: 'silver', label: 'OEM SL silver cast aluminium (0035, photo-estimated hex)', hex: '#bfc1c3', metalness: 0.85, roughness: 0.28 },
      { id: 'low-gloss-black', label: 'OEM LGB low-gloss black (0098, photo-estimated hex)', hex: '#1b1b1c', metalness: 0.35, roughness: 0.55 },
      { id: 'black', label: 'Gloss black painted preview', hex: '#111214', metalness: 0.35, roughness: 0.2 },
      { id: 'polished', label: 'Polished cast alloy preview', hex: '#e8eaec', metalness: 1, roughness: 0.12 },
    ],
    note: 'Finish-only preview on the original 17 × MT3.50 / 17 × MT5.50 5-spoke cast aluminium wheels; dimensions, hubs, spokes and brake mounts stay unchanged. SL 0035 silver is specific to 2005 type A Galaxy Blue; type B Diamond Black and type C Silver Storm use LGB 0098 low-gloss black (2005 catalogue remark; 2006+ used LGB on all colours). Finish hex values are estimates from colours.json rgbHint / manufacturer photos, not published paint chips.',
  },
  tyres: {
    oem: {
      brand: 'Bridgestone BT020 GG / Dunlop D252 (OEM fitment, tubeless)',
      front: '120/70 ZR17 M/C (58W)',
      rear: '180/55 ZR17 M/C (73W)',
      frontPartNo: '94112-17066',
      rearPartNo: '94118-17041',
      knobPattern: 'street',
      street: true,
      src: `${src(29, 'RUEDA DELANTERA', 5)} (Bridgestone 94112-17066 / Dunlop 94112-17067) and ${src(31, 'RUEDA TRASERA', 9)} (Bridgestone 94118-17041 / Dunlop 94118-17053) · ${sheet} §1 (OE fitment BT020 GG or D252; 120/70 ZR17 M/C 58W and 180/55 ZR17 M/C 73W)`,
    },
    alternatives: [],
  },
  stockExhaustParts: [
    { partNo: '5VX-14602-00', name: 'Exhaust pipe comp. 1 (4-into-2-into-1 header with No.2–No.3 balance pipe)', qty: 1, src: src(12, 'DESCARGA', 1) },
    { partNo: '3YF-14613-01', name: 'Exhaust pipe gasket', qty: 4, src: src(12, 'DESCARGA', 2) },
    { partNo: '90179-08410', name: 'Flange nut', qty: 8, src: src(12, 'DESCARGA', 3) },
    { partNo: '5VX-14740-00', name: 'Catalyst assy (rising pipe behind engine, right side)', qty: 1, src: src(12, 'DESCARGA', 6) },
    { partNo: '3XW-14714-00', name: 'Muffler gasket (catalyst joint)', qty: 1, src: src(12, 'DESCARGA', 7) },
    { partNo: '5VX-14710-00', name: 'Muffler assy 1 (underseat shell silencer with two round outlet stubs / twin outlet can)', qty: 1, src: src(12, 'DESCARGA', 11) },
    { partNo: '5EB-14714-01', name: 'Muffler gasket (muffler joint)', qty: 1, src: src(12, 'DESCARGA', 12) },
    { partNo: '5VX-1467K-00', name: 'Bracket, silencer 3', qty: 1, src: src(12, 'DESCARGA', 14) },
    { partNo: '5VX-14708-10', name: 'Protector assy (silver "twin pipe" side cover)', qty: 1, src: src(12, 'DESCARGA', 19) },
    { partNo: '5VX-21446-10', name: 'Stay, silencer 2', qty: 1, src: src(12, 'DESCARGA', 24) },
    { partNo: '5VX-21446-00', name: 'Stay, silencer 2', qty: 1, src: src(12, 'DESCARGA', 29) },
  ],
  stockIntakeParts: [
    { partNo: '5VX-13750-01', name: 'Throttle body assy (2 × Mikuni 36EIDW dual bodies, 4 × 36 mm)', qty: 1, src: src(10, 'ADMISION 2', 1) },
    { partNo: '5VX-14411-00', name: 'Air cleaner case 1', qty: 1, src: src(9, 'ADMISION', 5) },
    { partNo: '5VX-14421-00', name: 'Air cleaner case 2', qty: 1, src: src(9, 'ADMISION', 6) },
    { partNo: '5VX-14451-00', name: 'Air cleaner element (oil-coated paper)', qty: 1, src: src(9, 'ADMISION', 9) },
    { partNo: '5SL-13586-01', name: 'Intake joint 1', qty: 2, src: src(9, 'ADMISION', 1) },
    { partNo: '5SL-13596-01', name: 'Intake joint 2', qty: 2, src: src(9, 'ADMISION', 2) },
    { partNo: '5VX-14840-00', name: 'Air cut valve assy (separate air induction system)', qty: 1, src: src(11, 'SYSTEMA DE INDUCCION DE AIRE', 1) },
  ],
  // The 2005 5VX6 has one stock exhaust system; no later 5VXB/5VXL/ABS variant parts are listed here.
  stockExhaustVariants: {},
  // No borrowed accessories from other models.
  accessories: {},
  exhaustVisual(option) {
    const v = exhaustVisualSpec(option, { bikeSilencers: 1 });
    if (option.id === 'fz6-stock') {
      return {
        ...v,
        label: 'OEM 2005 5VX6 exhaust: header 5VX-14602-00 + catalyst pipe 5VX-14740-00 + underseat twin-outlet muffler 5VX-14710-00 + protector 5VX-14708-10',
      };
    }
    if (option.id === 'fz6-straight') {
      return {
        ...v, kind: 'sound-only',
        label: `Sound-only physics reference — open 4-2-1 header; ${SOUND_ONLY}`,
      };
    }
    return {
      ...v, kind: 'sound-only',
      label: `Sound-only alternative — physical fitment not modelled; ${SOUND_ONLY}`,
    };
  },
};
