// 2021–24 Aprilia SX 125 4T Euro 5 (KT) workshop choices.
// OEM numbers come from the saved E5 fiche transcription in research/aprilia-sx125/parts.json,
// checked against VERIFICATION.md and MODELING-SHEET.md. E5+ (2025+) has no public fiche, so no
// E5+ part numbers are invented here.
import { sx125 } from '../../data/sx125.js';
import { exhaustVisualSpec } from '../../core/aftermarket/visual.js';

const sheet = 'research/aprilia-sx125/MODELING-SHEET.md';
const fiche = 'research/aprilia-sx125/parts.json · MY2021–24 E5';
const src = (assembly, ref) => `${fiche} · ${assembly} ref ${ref}`;
const SOUND_ONLY = 'stock E5 3D exhaust retained';

export const sx125Workshop = {
  colors: sx125.colors,
  defaultExhaustId: sx125.sound.stockExhaustId,
  paintTitle: '2021 Aprilia SX 125 factory colours',
  paintBadge: 'OEM colour names · estimated hex',
  paintMap: sx125.colors.map((_, i) => ({
    scheme: null,
    match: 'estimate',
    note: i === 0
      ? 'Red Raceway: black base panels with red shroud/tank graphics and a red seat. No official paint code found; screen hex values are photo estimates.'
      : 'Rally Tribute: white panels with red/blue Aprilia off-road heritage graphics and a red seat. No official paint code found; screen hex values are photo estimates.',
  })),
  rims: {
    front: {
      size: '17 × 2.50', holes: 36, partNo: '2R000442',
      name: 'Front rim, 2.50 × 17, gloss black, 36 holes',
      src: src('a_front_wheel', 18) + `; size/finish from ${sheet} §0–1 and 2021 press photo`,
    },
    rear: {
      size: '17 × 3.50', holes: 36, partNo: '2R000432',
      name: 'Rear rim, 3.50 × 17, gloss black, 36 holes',
      src: src('a_rear_wheel', 26) + ` · Wheel assembly 2R000434 at ref 1 gives the size. Finish from ${sheet} §0 and 2021 press photo.`,
    },
    finishes: [
      { id: 'oem', label: 'OEM gloss black', hex: '#161616', metalness: 0.45, roughness: 0.38 },
      { id: 'black', label: 'Black anodised preview', hex: '#16171a', metalness: 0.75, roughness: 0.32 },
      { id: 'silver', label: 'Silver anodised preview', hex: '#c6c9cd', metalness: 0.95, roughness: 0.28 },
      { id: 'gold', label: 'Gold anodised preview', hex: '#c9a13b', metalness: 1, roughness: 0.3 },
      { id: 'polished', label: 'Polished alloy preview', hex: '#e8eaec', metalness: 1, roughness: 0.12 },
    ],
    note: 'Finish-only preview on the original 2.50 / 3.50 × 17 black 36-hole rims; dimensions, hubs and lacing stay unchanged.',
  },
  tyres: {
    oem: {
      brand: 'CST (OEM fitment, tube type)',
      front: '100/80-17', rear: '130/70-17',
      frontPartNo: '2R000354', rearPartNo: '2R000355',
      knobPattern: 'street', street: true,
      src: `${src('a_front_wheel', 7)} / ${src('a_rear_wheel', 7)} · ${sheet} §1 (PR2021 CST tube type)`,
    },
    alternatives: [],
  },
  stockExhaustParts: [
    { partNo: '2B007781', name: 'Complete exhaust pipe (E5)', qty: 1, src: src('a_exhaust', 1) },
    { partNo: '2B007007', name: 'Exhaust silencer, stainless steel (E5)', qty: 1, src: src('a_exhaust', 2) },
  ],
  stockIntakeParts: [
    { partNo: '2B007500', name: 'Complete air cleaner box (E5)', qty: 1, src: src('a_air_box', 1) },
    { partNo: '861130', name: 'Air filter', qty: 1, src: src('a_air_box', 2) },
    { partNo: '2B007389', name: 'Airbox to engine manifold (E5)', qty: 1, src: src('a_air_box', 6) },
  ],
  stockExhaustVariants: {
    // E4 fitment is listed for reference only; the E5 model's 3D exhaust stays in place.
    'sx125-stock': [
      { partNo: '2B004713', name: 'Exhaust collector with catalyst (E4)', qty: 1, src: 'research/aprilia-sx125/parts.json · 2018 E4 a_exhaust ref 1' },
      { partNo: '2B004244', name: 'Exhaust silencer (E4)', qty: 1, src: 'research/aprilia-sx125/parts.json · 2018 E4 a_exhaust ref 2' },
    ],
    // E5+ (2025+) has no public fiche: keep the list empty rather than borrowing E5 parts.
    'sx125-stock-e5plus': [],
  },
  // No borrowed accessories from other models.
  accessories: {},
  exhaustVisual(option) {
    const v = exhaustVisualSpec(option, { bikeSilencers: 1 });
    if (option.id === 'sx125-stock-e5') {
      return { ...v, label: 'OEM E5 complete pipe 2B007781 and silencer 2B007007' };
    }
    if (option.id === 'sx125-stock') {
      return {
        ...v, kind: 'sound-only',
        label: `Sound-only physics reference — E4 (2018–20 KX1) exhaust fitment differs from the E5 model; ${SOUND_ONLY}`,
      };
    }
    if (option.id === 'sx125-stock-e5plus') {
      return {
        ...v, kind: 'sound-only',
        label: `Sound-only physics reference — E5+ (2025+) shorter exhaust has no public fiche; ${SOUND_ONLY}`,
      };
    }
    if (option.id === 'sx125-giannelli-ipersport') {
      return {
        ...v, kind: 'sound-only',
        label: `Sound-only physics reference — E4-only aftermarket fitment; ${SOUND_ONLY}`,
      };
    }
    if (option.id === 'sx125-straight') {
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
