// 2020–23 Husqvarna Vitpilen 401 Gen 1 workshop choices, white MY22 and silver MY20.
// OEM numbers come from the saved dealer fiche transcription in research/husqvarna-vitpilen401/parts.json,
// checked against VERIFICATION.md, MODELING-SHEET.md and colours.json. Gen 1 MY2020–23 uses the
// C8-WCM-2020-VIT BOM; the 2018–19 E4 exhaust is listed only as a sound-only reference. Gen 2 (2024+)
// part numbers and schemes are deliberately not borrowed here.
import { vit401g1 } from '../../data/vit401g1.js';
import { exhaustVisualSpec } from '../../core/aftermarket/visual.js';

const sheet = 'research/husqvarna-vitpilen401/MODELING-SHEET.md';
const colours = 'research/husqvarna-vitpilen401/colours.json';
const fiche20 = 'research/husqvarna-vitpilen401/parts.json · MY2020–23 C8-WCM-2020-VIT';
const fiche18 = 'research/husqvarna-vitpilen401/parts.json · MY2018–19 C8-WCM-2018-VIT';
const src20 = (assembly, ref) => `${fiche20} · ${assembly} ref ${ref}`;
const src18 = (assembly, ref) => `${fiche18} · ${assembly} ref ${ref}`;
const SOUND_ONLY = 'stock 2020–23 3D exhaust retained';

const paintNote = (colour, i) => {
  const name = String(colour?.name || '').toLowerCase();
  if (/white/.test(name) || (!/silver/.test(name) && i === 0)) {
    return 'MY2022–23 white scheme: white tank spoilers with decal and white front fender, light-grey/white seat cowl, black frame, beige-gray rims, bronze engine covers and black silencer. Fiche colour suffix ABA / BH (MY2023 cross-check, MY2022 catalogue not fetched). No factory paint code or verified hex is public; screen hex values are photo estimates from colours.json.';
  }
  return 'MY2020–21 adventure silver satin / dark galvano scheme: adventure-silver-satin side covers with decal, adventure-silver-gloss ignition-lock cover, dark-galvano-matt seat cowl, bronze accent line, black frame, beige-gray rims, bronze engine covers and black silencer. Fiche colour suffix BGA / KDA / KDB / BG (C8-WCM-2020-VIT). No factory paint code or verified hex is public; screen hex values are photo estimates from colours.json.';
};

export const vit401g1Workshop = {
  colors: vit401g1.colors,
  defaultExhaustId: vit401g1.sound?.stockExhaustId ?? 'vit401g1-stock',
  paintTitle: 'Husqvarna Vitpilen 401 Gen 1 factory colours · white MY22 / silver MY20',
  paintBadge: 'OEM colour names · estimated hex',
  paintMap: vit401g1.colors.map((colour, i) => ({
    scheme: null,
    match: 'estimate',
    note: paintNote(colour, i),
  })),
  rims: {
    front: {
      size: '17 × 3.00', holes: 36, partNo: '28609001033JAA',
      name: 'Front wheel cpl. beige-gray — 3.00 × 17, 36-hole spoked rim',
      src: `${src20('front-wheel', 1)} · 36 spokes ${src20('front-wheel', 11)} · rim width 3.00 × 17 and offset are documented estimates: no Vitpilen fiche prints the rim width, so it is taken from the Svartpilen 401 MY2018 sibling fiche (same hub/spoke family); ${sheet} §4`,
    },
    rear: {
      size: '17 × 4.00', holes: 36, partNo: '28610001033JAA',
      name: 'Rear wheel cpl. beige-gray — 4.00 × 17, 36-hole spoked rim',
      src: `${src20('rear-wheel', 1)} · 36 spokes (18 × ref 18 + 18 × ref 32) ${src20('rear-wheel', 18)} / ${src20('rear-wheel', 32)} · rim width 4.00 × 17 and offset are documented estimates: no Vitpilen fiche prints the rim width, so it is taken from the Svartpilen 401 MY2018 sibling fiche (same hub/spoke family); ${sheet} §4`,
    },
    finishes: [
      { id: 'oem', label: 'OEM beige-gray anodised (bronze-look, photo estimate)', hex: '#7b6357', metalness: 0.65, roughness: 0.31 },
      { id: 'black', label: 'Black anodised preview', hex: '#16171a', metalness: 0.75, roughness: 0.32 },
      { id: 'silver', label: 'Silver anodised preview', hex: '#c6c9cd', metalness: 0.95, roughness: 0.28 },
      { id: 'gold', label: 'Gold anodised preview', hex: '#c9a13b', metalness: 1, roughness: 0.3 },
      { id: 'polished', label: 'Polished alloy preview', hex: '#e8eaec', metalness: 1, roughness: 0.12 },
    ],
    note: 'Finish-only preview on the original 17 × 3.00 / 17 × 4.00 36-hole spoked rims; dimensions, hubs, spokes and lacing stay unchanged. The Vitpilen fiche lists only the complete wheel assemblies 28609001033JAA / 28610001033JAA (MY2018 and MY2020–23); rim widths are documented estimates from the Svartpilen 401 MY2018 sibling fiche, and the OEM beige-gray hex is a photo estimate from colours.json.',
  },
  tyres: {
    oem: {
      brand: 'Metzeler Sportec M5 Interact (OEM fitment, tube type)',
      front: '110/70-17', rear: '150/60-17',
      knobPattern: 'street', street: true,
      src: `research/husqvarna-vitpilen401/dimensions.json wheels.tyres.gen1; service-data.json wheels_tyres (OM18–OM23); ${sheet} §1; the fiche lists tubes 28509175000 / 28510075000 and wheel assemblies but no separate OEM tyre part number, so none is invented`,
    },
    alternatives: [],
  },
  stockExhaustParts: [
    { partNo: '94305007031', name: 'PIPE ASSEMBLY A (catalyst in pipe)', qty: 1, src: src20('exhaust-system', 2) },
    { partNo: '28105050044', name: 'ASSEMBLY PREMUFFLER', qty: 1, src: src20('exhaust-system', 10) },
    { partNo: '28605083033', name: 'Silencer PAU (black, right side)', qty: 1, src: src20('exhaust-system', 1) },
  ],
  stockIntakeParts: [
    { partNo: '94306001000', name: 'Air filter box', qty: 1, src: src20('air-filter', 1) },
    { partNo: '93006015000', name: 'FILTER (air filter element)', qty: 1, src: src20('air-filter', 2) },
    { partNo: '93006001060', name: 'Carburetor connection boot', qty: 1, src: src20('air-filter', 6) },
  ],
  stockExhaustVariants: {
    // 2018–19 Euro 4 fitment is listed for reference only; the 2020–23 model's 3D exhaust stays in place.
    'vit401g1-stock-e4': [
      { partNo: '93805007000', name: 'header cpl.', qty: 1, src: src18('exhaust-system', 2) },
      { partNo: '93605008000', name: 'catalytic converter cpl.', qty: 1, src: src18('exhaust-system', 12) },
      { partNo: '93505050000', name: 'premuffler', qty: 1, src: src18('exhaust-system', 10) },
      { partNo: '28505083000', name: 'Silencer (brushed aluminium, right side)', qty: 1, src: src18('exhaust-system', 1) },
    ],
  },
  // No borrowed Svartpilen or Gen 2 accessories.
  accessories: {},
  exhaustVisual(option) {
    const v = exhaustVisualSpec(option, { bikeSilencers: 1 });
    if (option.id === 'vit401g1-stock') {
      return {
        ...v,
        label: 'OEM 2020–23 PIPE ASSEMBLY A 94305007031 + premuffler 28105050044 + silencer PAU 28605083033',
      };
    }
    if (option.id === 'vit401g1-stock-e4') {
      return {
        ...v, kind: 'sound-only',
        label: `Sound-only physics reference — 2018–19 Euro 4 exhaust fitment (separate header/catalyst/premuffler/silencer) differs from the 2020–23 model; ${SOUND_ONLY}`,
      };
    }
    if (option.id === 'vit401g1-straight') {
      return {
        ...v, kind: 'sound-only',
        label: `Sound-only physics reference — open header; ${SOUND_ONLY}`,
      };
    }
    return {
      ...v, kind: 'sound-only',
      label: `Sound-only aftermarket reference — physical fitment not modelled; ${SOUND_ONLY}`,
    };
  },
};
