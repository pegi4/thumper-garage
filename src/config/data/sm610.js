// 2008–09 Husqvarna SM 610 i.e. workshop choices.
// OEM numbers come from the saved MY2008–09 fiche transcription in research/, not src/data/catalog.
import { sm610 } from '../../data/sm610.js';
import { exhaustVisualSpec } from '../../core/aftermarket/visual.js';

const sheet = 'research/husqvarna-sm610ie/MODELING-SHEET.md';
const fiche = 'research/husqvarna-sm610ie/parts.json · MY2008–09';
const src = (assembly, ref) => `${fiche} · ${assembly} ref ${ref}`;

export const sm610Workshop = {
  colors: sm610.colors,
  paintTitle: 'SM 610 i.e. · Factory colours and photo builds',
  paintBadge: 'OEM colours',
  paintMap: sm610.colors.map(({ reference }, i) => ({
    scheme: null,
    match: 'estimate',
    badge: reference ? 'Photo estimate' : 'OEM colours',
    photo: !!reference,
    ...(reference && {
      rimKey: null,
      rimLabel: reference === 'road' ? 'Red and silver split rims' : 'Silver front · split rear',
      exhaustNote: 'These are the 2008–09 reference parts used by the simulator. The collector and silencer on the photographed bike are unconfirmed.',
    }),
    note: reference === 'road'
      ? 'Road trim with angular mirrors, red grips, split rims and a wrapped collector. The 2008–09 engine and sound are the starting point. Exact year and silencer are unverified.'
      : reference === 'track'
      ? 'Track trim with a number board, axle sliders, a silver front wheel and a split rear rim. The 2008–09 engine and sound are the starting point. Exact year and silencer are unverified.'
      : i === 0
      ? 'Standard red/white: red tank and shrouds, white fenders and tail, black mask, side panels, frame and seat. Screen colours are approximate.'
      : 'Dark-grey alternative: grey tank, shrouds, fenders and tail with black graphics, frame and seat. Screen colours are approximate.',
  })),
  rims: {
    front: { size: '17 × 3.50', holes: 36, partNo: '800091525', name: 'Front Sanremo alloy rim, 3.50 × 17, 36 holes', src: src('front-wheel-sm610', 2) },
    rear: { size: '17 × 4.25', holes: 36, partNo: '800092612', name: 'Rear Sanremo alloy rim, 4.25 × 17, 36 holes', src: src('rear-wheel', 12) },
    finishes: [
      { id: 'oem', label: 'OEM silver alloy', hex: '#c8cacc', metalness: 0.77, roughness: 0.27 },
      { id: 'black', label: 'Black anodised preview', hex: '#16171a', metalness: 0.75, roughness: 0.32 },
      { id: 'silver', label: 'Silver anodised preview', hex: '#c6c9cd', metalness: 0.95, roughness: 0.28 },
      { id: 'gold', label: 'Gold anodised preview', hex: '#c9a13b', metalness: 1, roughness: 0.3 },
      { id: 'polished', label: 'Polished alloy preview', hex: '#e8eaec', metalness: 1, roughness: 0.12 },
    ],
    note: 'Finish-only preview on the original 3.50 / 4.25 × 17 Sanremo rims; spokes, hubs, dimensions and 36-hole lacing stay unchanged.',
  },
  tyres: {
    oem: {
      brand: 'Pirelli Diablo / Dunlop D208 (OEM fitment)', front: '120/70-17', rear: '150/60-17', knobPattern: 'street', street: true,
      src: `${sheet} §1 · WM A.9/A.15 and MY2008 OM; nominal OD 599.8 / 611.8 mm`,
    },
    alternatives: [],
  },
  stockExhaustParts: [
    { partNo: '8000A5251', name: 'Left exhaust header', qty: 1, src: src('exhaust-system', 1) },
    { partNo: '8000A5252', name: 'Right exhaust header', qty: 1, src: src('exhaust-system', 2) },
    { partNo: '8000A7907', name: 'Two-into-one Y pipe with lambda boss', qty: 1, src: src('exhaust-system', 3) },
    { partNo: '8000A7909', name: 'Euro 3 catalytic silencer (left)', qty: 1, src: src('exhaust-system', 15) },
  ],
  stockIntakeParts: [
    { partNo: '800092948', name: 'Foam air-cleaner element', qty: 1, src: src('intake', 3) },
    { partNo: '8000A8143', name: 'Airbox-to-throttle-body rubber duct', qty: 1, src: src('intake', 14) },
  ],
  stockExhaustVariants: {
    'sm610-fullpower': [
      { partNo: '8000A5251', name: 'Left exhaust header', qty: 1, src: src('exhaust-system', 1) },
      { partNo: '8000A5252', name: 'Right exhaust header', qty: 1, src: src('exhaust-system', 2) },
      { partNo: '8000A7907', name: 'Two-into-one Y pipe with lambda boss', qty: 1, src: src('exhaust-system', 3) },
      { partNo: '8000A8485', name: 'OEM FULL POWER off-road silencer (left)', qty: 1, src: src('exhaust-system', 15) },
    ],
  },
  // No borrowed 650 enduro accessories. Intake modifications are sound-only in the existing UI.
  accessories: {},
  exhaustVisual(option) {
    const v = exhaustVisualSpec(option, { bikeSilencers: 1 });
    // The model's two primary tubes are 33 mm OD. Acoustic network diameters remain independent estimates.
    v.header = { ...v.header, od: 0.033 };
    if (option.id === 'sm610-straight') {
      return { ...v, kind: 'sound-only', label: 'Sound-only physics reference — stock 3D exhaust retained' };
    }
    if (option.id === 'sm610-fullpower') {
      return { ...v, label: 'OEM off-road silencer 8000A8485 — same estimated envelope; stock 3D can retained' };
    }
    return v;
  },
};
