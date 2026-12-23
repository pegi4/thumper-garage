// Custom-shop choices: parts modelled in src/core/aftermarket/shop-parts.js and fitted by src/config/shop-fit.js.
//
// These are generic parts of typical size, drawn here and fitted to the 3D bike. They are not copies of one maker's
// product, so they carry no brand; real named products stay in bikes.js. `kg` is the estimated change against the
// stock bike (negative = lighter). Positions are bike space in metres, measured on the model.
// Append only: a choice's place in its list is part of the share code.

const GENERIC = 'Generic part modelled for this configurator; typical size, not one maker’s drawing';
const part = (id, label, visual, o = {}) => ({ id, label, visual, generic: true, source: GENERIC, ...o });
const stock = (label, o = {}) => ({ id: 'stock', label, oem: true, stock: true, parts: [], ...o });

/** Groups added after the first five (bikes.js). Append only: their order is part of the share code. */
export const SHOP_GROUPS = [
  { id: 'bars', label: 'Handlebar' }, { id: 'mirrors', label: 'Mirrors' }, { id: 'screen', label: 'Screen' }, { id: 'seat', label: 'Seat' },
  { id: 'guards', label: 'Crash protection' }, { id: 'lights', label: 'Lights' }, { id: 'signals', label: 'Indicators' }, { id: 'grips', label: 'Grips' },
  { id: 'levers', label: 'Levers' }, { id: 'plate', label: 'Number plate' }, { id: 'fender', label: 'Front mudguard' }, { id: 'luggage', label: 'Luggage' },
  { id: 'carb', label: 'Carburettor filter' }, { id: 'wheels', label: '17-inch road wheels' },
  { id: 'stickers', label: 'Stickers' },
];

// ── shared lists ─────────────────────────────────────────────────────────────
const mirrors = (have) => [stock(have ? 'OEM mirrors' : 'No mirrors (stock)'),
  part('barend', 'Bar-end mirrors, black', 'shop:mirrors', { kind: 'barend', kg: have ? -0.25 : 0.35 }),
  part('barend-low', 'Bar-end mirrors under the bar', 'shop:mirrors', { kind: 'barend', under: true, chrome: true, kg: have ? -0.25 : 0.35 }),
  part('round', 'Round chrome mirrors', 'shop:mirrors', { kind: 'round', kg: have ? -0.1 : 0.5 }),
  part('round-left', 'One round mirror, left', 'shop:mirrors', { kind: 'round', sides: ['left'], kg: have ? -0.35 : 0.25 }),
  ...(have ? [part('off', 'No mirrors', 'shop:mirrors-off', { kg: -0.6 })] : [])];
const GRIPS = [stock('Stock grips'), ...[['red', 'Red', 0xb3161c], ['grey', 'Grey', 0x6d7176], ['brown', 'Brown', 0x6b3f22], ['gum', 'Gum', 0xc08a4a], ['white', 'White', 0xe9e7df], ['blue', 'Blue', 0x1f4fa8]]
  .map(([id, n, color]) => part(id, `${n} grips`, 'shop:grips', { color, soft: true, kg: 0 }))];
const LEVERS = [stock('Stock levers'), ...[['black', 'Black', 0x17181a], ['gold', 'Gold', 0xc09032], ['red', 'Red', 0xb01c22], ['blue', 'Blue', 0x2456b0], ['bronze', 'Bronze', 0x7d5a38]]
  .map(([id, n, color]) => part(id, `${n} anodised levers`, 'shop:levers', { color, kg: 0 }))];
const signals = () => [stock('OEM indicators'), part('mini', 'Mini LED indicators', 'shop:signals', { kind: 'mini', kg: -0.25 }), part('off', 'No indicators', 'shop:signals', { kind: 'none', kg: -0.4 })];
const lights = (o = {}) => [stock('Stock headlight'), part('yellow', 'Yellow lens', 'shop:lamp-yellow', { kg: 0 }),
  ...(o.grille === false ? [] : [part('grille', 'Headlight stone guard', 'shop:lamp-guard', { kg: 0.2 })]),
  ...(o.aux === false ? [] : [part('aux', 'Two round auxiliary lamps', 'shop:lamp-aux', { kg: 0.8, ...o.aux }), part('aux-yellow', 'Two yellow auxiliary lamps', 'shop:lamp-aux', { kg: 0.8, yellow: true, ...o.aux })])];
const plate = (have, o = {}) => [stock(have ? 'OEM plate and holder' : 'No plate (stock)'),
  part('compact', 'Compact plate on its own arm', 'shop:plate', { kind: 'tidy', w: 0.18, h: 0.13, kg: have ? -0.5 : 0.35, ...o }),
  ...(have && !o.tailSignals ? [part('off', 'No plate', 'shop:plate', { kind: 'none', kg: -0.8, holdsSignals: o.holdsSignals })] : [])];
const fender = (low, extra = []) => [stock('OEM front mudguard'),
  ...(low ? [part('low', 'Low road mudguard', 'shop:fender', { kind: 'low', kg: 0, ...low })] : []), part('off', 'No front mudguard', 'shop:fender', { kind: 'none', kg: -0.7 }), ...extra];
const cowl = (o = {}) => part('cowl', 'Painted seat cowl', 'shop:seat-cowl', { kg: 0.6, ...o });
const crash = (label, frame, kg = 3.5) => [part('crash', label, 'shop:crash', { frame, kg }), part('crash-silver', `${label}, silver`, 'shop:crash', { frame, silver: true, kg })];
const AXLE = [part('axle', 'Axle crash bobbins, black', 'shop:axle', { color: 0x17181a, kg: 0.3 }), part('axle-red', 'Axle crash bobbins, red', 'shop:axle', { color: 0xb3161c, kg: 0.3 })];
const guards = (more = [], skip) => [stock('No crash protection (stock)'), ...AXLE.map((c) => (skip ? { ...c, skip } : c)), ...more];
const BAGS = [part('panniers', 'Soft panniers', 'shop:luggage', { kind: 'panniers', kg: 3 }), part('roll', 'Canvas roll bag', 'shop:luggage', { kind: 'roll', color: 0x5a5a3a, kg: 1, clears: { seat: ['cowl'] } })];
const luggage = (...more) => [stock('No luggage'), ...BAGS, ...more];

// ── enduros: tall 21-inch bikes with a flat bench seat ───────────────────────
const ENDURO_BARS = (o = {}) => [stock('OEM handlebar'),
  part('mx', 'High motocross bar with pad', 'shop:bars', { dx: 0, dy: 0.022, dz: -0.004, crossbar: true, finish: 'gold', pad: 0x151517, kg: 0, ...o }),
  part('low', 'Low flat bar', 'shop:bars', { dx: 0.016, dy: -0.03, dz: -0.012, flat: true, finish: 'black', kg: -0.15, ...o.low }),
  part('chrome', 'Wide chrome bar', 'shop:bars', { dx: -0.01, dy: 0.008, dz: 0.012, finish: 'chrome', kg: 0.1 })];
const SM_WHEELS = [stock('Stock spoked wheels (21-inch front)'),
  part('sm', 'Supermoto 17 × 3.50 / 17 × 4.25', 'shop:wheels', { kg: 1.5, front: { rim: '3.50', tyre: '120/70-17', tyreName: 'Road tyre' }, rear: { rim: '4.25', tyre: '130/70-17', tyreName: 'Road tyre' },
    desc: 'Spoked 17-inch wheels with road tyres on the stock hubs. The bike sits lower on the smaller wheels. The rear tyre is kept to 130 mm so it clears the chain and swingarm.' })];
const SCREENS = (o = {}) => [stock('No screen (stock)'),
  part('fly', 'Tinted fly screen', 'shop:screen', { size: [0.23, 0.15], tint: 0x1c2126, opacity: 0.62, lean: 0.62, kg: 0.4, ...o }),
  part('touring', 'Clear touring screen', 'shop:screen', { size: [0.31, 0.29], tint: 0xb9cbd3, opacity: 0.26, lean: 0.5, kg: 0.9, ...o }),
  part('cafe', 'Painted café cowl', 'shop:screen', { size: [0.25, 0.16], solid: true, lean: 0.62, bulge: 0.06, kg: 0.6, ...o })];
const TINTS = (o = {}) => [stock('OEM windscreen'), part('smoke', 'Smoked screen', 'shop:screen', { tint: 0x24282c, opacity: 0.6, kg: 0, ...o }), part('dark', 'Black screen', 'shop:screen', { tint: 0x08090a, opacity: 0.86, kg: 0, ...o }), part('amber', 'Yellow screen', 'shop:screen', { tint: 0xf2b200, opacity: 0.55, kg: 0, ...o })];
const enduro = ({ grille = true, bareBar, hasMirrors = true, hasSignals = true, hasPlate = true, bars, screens, frame, aux, low = {}, cowlAt, plateAt, more = {} } = {}) => ({
  bars: ENDURO_BARS(bars), mirrors: mirrors(hasMirrors).map((c) => (bareBar && c.kind === 'barend' ? { ...c, needs: { handguards: [bareBar] } } : c)), screen: screens || SCREENS(), seat: [stock('OEM seat'), cowl(cowlAt)], guards: guards(frame ? crash('Tubular engine guard', frame) : []),
  lights: lights({ grille, aux: frame ? { ...aux, needs: { guards: ['crash', 'crash-silver'] } } : aux }), ...(hasSignals && { signals: signals() }), grips: GRIPS, levers: LEVERS, plate: plate(hasPlate, plateAt), fender: fender({ from: 40, to: 150, label: 'Low road mudguard (with 17-inch wheels)', needs: { wheels: ['sm'] }, ...low }), luggage: luggage(), wheels: SM_WHEELS, ...more });
const road = ({ bars, screens, frame, aux = false, plateAt, more = {}, hasMirrors = true, axleSkip } = {}) => ({
  ...(bars && { bars }), mirrors: mirrors(hasMirrors), screen: screens || SCREENS(), seat: [stock('OEM seat'), cowl()], guards: guards(frame ? crash('Tubular engine guard', frame) : [], axleSkip),
  lights: lights({ aux: aux && frame ? { ...aux, needs: { guards: ['crash', 'crash-silver'] } } : aux, grille: false }), signals: signals(), grips: GRIPS, levers: LEVERS, ...(plateAt !== null && { plate: plate(true, plateAt) }), fender: fender(null), luggage: luggage(), ...more });
const MOPED_GRIPS = GRIPS;
const BIG_CARB = (o) => part('big', 'Larger carburettor with cone filter', 'shop:carb', { scale: 1.16, color: 0x1a1a1c, intake: 'open', kg: -0.1, desc: 'A size up on the stock manifold. The sound follows the open filter; the wider bore itself is not simulated.', ...o });
const STICKERS = [stock('No stickers'), part('cc', 'Displacement lettering', 'shop:stickers', { kind: 'cc', kg: 0 }), part('club', 'Thumper Garage badge', 'shop:stickers', { kind: 'club', kg: 0 }), part('mix', 'Years of stickers', 'shop:stickers', { kind: 'mix', kg: 0 })];
const topcase = part('topcase', 'Aluminium top case', 'shop:luggage', { kind: 'topcase', l: 0.3, w: 0.36, h: 0.26, kg: 5, clears: { seat: ['cowl'] } });

// Tomos APN 6: inlet stub measured from the carburettor's own box (rear, bottom, left corner), and the way from there to the filter
const APN_HOSE = { inlet: [0.004, 0.024, 0.015], to: [-0.04, 0.002, 0.055] };

export const SHOP = {
  xr650r: enduro({ aux: false, screens: SCREENS({ sink: 0.035, lean: 0.35, spread: 0.08 }), hasMirrors: false, hasSignals: false, hasPlate: false }),
  xr650l: enduro({ screens: SCREENS({ sink: 0.04 }), aux: { below: true }, frame: { path: [[0.963, 0.555, 0.03], [1.02, 0.555, [0.215, 0.225]], [0.965, 0.44, [0.215, 0.225]], [0.932, 0.43, 0.062]] } }),
  xt600: enduro({ low: { to: 120 }, grille: false, bareBar: 'oem' /* brush guards removed */, cowlAt: { x0: 0.036, x1: 0.3 }, frame: { path: [[0.952, 0.515, 0.04], [0.985, 0.478, [0.2, 0.215]], [0.94, 0.37, [0.2, 0.215]], [0.905, 0.355, 0.065]] } }),
  dr650se: enduro({ low: { to: 128 }, cowlAt: { deep: 0.034 /* over the tyre at full travel */ } }), // short tail: a longer one meets the horn at full fork travel
  nx650: enduro({ bareBar: 'none', cowlAt: { x0: 0.062, x1: 0.33 }, screens: TINTS(), frame: { path: [[0.978, 0.45, 0.048], [1.026, 0.442, 0.23], [0.995, 0.345, 0.23], [0.978, 0.33, 0.04]] } }),
  tomos_apn6: {
    bars: [stock('OEM handlebar'), part('wide', 'Wide enduro bar', 'shop:bars', { dx: 0.02, dy: 0.02, dz: 0.06, crossbar: true, finish: 'black', pad: 0xb3161c, kg: 0.2 }),
      part('low', 'Low flat racer bar', 'shop:bars', { dx: 0.06, dy: -0.1, dz: -0.02, flat: true, finish: 'black', kg: -0.2 }), part('high', 'High chopper bar', 'shop:bars', { dx: -0.03, dy: 0.12, dz: 0.03, finish: 'chrome', kg: 0.3 })],
    mirrors: mirrors(false), screen: [stock('No screen (stock)'), part('fly', 'Tinted fly screen', 'shop:screen', { size: [0.19, 0.12], tint: 0x1c2126, opacity: 0.62, lean: 0.62, kg: 0.3 }), part('cafe', 'Painted café cowl', 'shop:screen', { size: [0.2, 0.13], solid: true, lean: 0.62, bulge: 0.05, kg: 0.4 })],
    seat: [stock('OEM saddle'), part('long', 'Long bench seat', 'shop:seat', { kind: 'bench', l: 0.6, w: 0.21, h: 0.09, at: [0.4, 0.654, 0], climb: 0.115, hide: ['seat_pan'], kg: 1.2 }), part('single', 'Slim solo seat', 'shop:seat', { kind: 'bench', l: 0.36, w: 0.2, h: 0.075, rise: 0.035, at: [0.385, 0.672, 0], piping: 0xb3161c, hide: ['seat_pan'], kg: -0.6 }), part('sprung', 'Brown sprung saddle', 'shop:seat', { kind: 'saddle', at: [0.19, 0.67, 0], h: 0.05, hide: ['seat_pan'], kg: 0 })],
    lights: lights({ aux: { dia: 0.062 } }), grips: MOPED_GRIPS, levers: LEVERS, plate: plate(false, { w: 0.12, h: 0.1 }), fender: fender({ from: 60, to: 140, label: 'Short racing mudguard' }),
    luggage: [stock('No luggage'), ...BAGS, part('crate', 'Wooden crate on the carrier', 'shop:luggage', { kind: 'crate', kg: 1.6 })],
    carb: [stock('OEM filter box'), part('cone-red', 'Red cone filter', 'shop:carb', { hose: APN_HOSE, turn: 1.745, r0: 0.022, intake: 'open', color: 0xa01818, kg: -0.3 }), part('cone-blue', 'Blue cone filter', 'shop:carb', { hose: APN_HOSE, turn: 1.745, r0: 0.022, intake: 'open', color: 0x1c3f94, kg: -0.3 }), part('stack', 'Long black cone filter', 'shop:carb', { hose: APN_HOSE, turn: 1.745, r0: 0.022, intake: 'open', color: 0x1a1a1c, len: 0.068, kg: -0.25 }),
      BIG_CARB({ hose: APN_HOSE, turn: 1.745, r0: 0.022 })],
  },
  tomos_a35: {
    bars: [stock('OEM high handlebar'), part('wide', 'Wide enduro bar', 'shop:bars', { dx: 0.05, dy: -0.06, dz: 0.05, crossbar: true, finish: 'black', pad: 0x1f4fa8, kg: 0 }), part('low', 'Low flat racer bar', 'shop:bars', { dx: 0.11, dy: -0.18, dz: -0.02, flat: true, finish: 'black', kg: -0.4 }), part('high', 'High chopper bar', 'shop:bars', { dx: -0.03, dy: 0.08, dz: 0.02, finish: 'chrome', kg: 0.2 })],
    mirrors: mirrors(false), screen: [stock('No screen (stock)'), part('fly', 'Tinted fly screen', 'shop:screen', { size: [0.19, 0.12], tint: 0x1c2126, opacity: 0.62, lean: 0.62, kg: 0.3 }), part('cafe', 'Painted café cowl', 'shop:screen', { size: [0.2, 0.13], solid: true, lean: 0.62, bulge: 0.05, kg: 0.4 })],
    seat: [stock('OEM split saddle and passenger pad'), part('long', 'Long bench seat', 'shop:seat', { kind: 'bench', l: 0.62, w: 0.21, h: 0.075, rise: 0.02, at: [0.36, 0.725, 0], kg: 0.8 }), part('single', 'Slim solo seat', 'shop:seat', { kind: 'bench', l: 0.36, w: 0.2, h: 0.06, rise: 0.035, at: [0.36, 0.725, 0], piping: 0xb3161c, kg: -1 }), part('sprung', 'Brown sprung saddle', 'shop:seat', { kind: 'saddle', at: [0.225, 0.715, 0], h: 0.05, kg: -0.2 })],
    lights: lights({ aux: { dia: 0.062 } }), grips: MOPED_GRIPS, levers: LEVERS, plate: plate(false, { w: 0.12, h: 0.1 }), fender: fender({ from: 60, to: 140, label: 'Short racing mudguard' }),
    luggage: [stock('No luggage'), ...BAGS, part('crate', 'Wooden crate on the carrier', 'shop:luggage', { kind: 'crate', hide: ['pillion'], kg: 0.8 })],
    carb: [stock('OEM intake silencer'), part('cone-red', 'Red cone filter', 'shop:carb', { at: [0.474, 0.366, 0.046], r0: 0.019, len: 0.042, intake: 'open', color: 0xa01818, kg: -0.3 }), part('cone-blue', 'Blue cone filter', 'shop:carb', { at: [0.474, 0.366, 0.046], r0: 0.019, len: 0.042, intake: 'open', color: 0x1c3f94, kg: -0.3 }), part('stack', 'Black cone filter', 'shop:carb', { at: [0.474, 0.366, 0.046], r0: 0.019, len: 0.042, intake: 'open', color: 0x1a1a1c, kg: -0.25 }),
      BIG_CARB({ at: [0.474, 0.366, 0.046], r0: 0.019, len: 0.04 })],
  },
  sm610: road({ plateAt: { holdsSignals: true }, screens: SCREENS({ fwd: 0.03, spread: 0.088 }), bars: ENDURO_BARS(), aux: {}, frame: { path: [[0.992, 0.415, 0.087], [1.022, 0.41, 0.225], [0.985, 0.31, 0.225], [0.955, 0.31, 0.088]] }, more: { fender: fender({}) } }),
  sx125: road({ plateAt: { holdsSignals: true }, screens: SCREENS({ fwd: 0.03, spread: 0.088 }), bars: ENDURO_BARS(), aux: {}, frame: { path: [[0.97, 0.56, 0.072], [1.02, 0.555, 0.215], [0.95, 0.39, 0.215], [0.925, 0.385, 0.094]] }, more: { fender: fender({ stay: 0.72 /* over the big disc */ }) } }),
  vit401g1: road({ axleSkip: 'rear right' /* silencer at full travel */, screens: SCREENS({ lean: 0.38, spread: 0.09 }), bars: [stock('OEM clip-on bars'), part('scrambler', 'One-piece scrambler bar on risers', 'shop:bars', { dx: -0.05, dy: 0.09, dz: 0.03, crossbar: true, finish: 'black', pad: 0x151517, kg: 0.4 })] }),
  fz6: road({ plateAt: null /* the plate is moulded into the rear mudguard part */, screens: TINTS(), bars: [stock('OEM handlebar'), part('low', 'Low flat bar', 'shop:bars', { dx: 0.01, dy: -0.018, dz: -0.01, flat: true, finish: 'black', kg: 0 }), part('riser', 'Raised touring bar', 'shop:bars', { dx: -0.03, dy: 0.03, dz: 0, finish: 'chrome', kg: 0.1 })], frame: { path: [[0.905, 0.52, 0.205], [0.985, 0.52, [0.275, 0.295]], [0.975, 0.36, [0.275, 0.295]], [0.925, 0.455, 0.216]] }, more: { rack: [stock('No rack (stock)'), part('rack', 'Tubular rear rack', 'rack-tube', { kg: 2.5 })] } }),
  vit401g2: road({ plateAt: { tailSignals: [-0.1, 0.79, 0.1] }, bars: [stock('OEM handlebar'), part('low', 'Low flat bar', 'shop:bars', { dx: 0.015, dy: -0.02, dz: -0.015, flat: true, finish: 'black', kg: 0 }), part('scrambler', 'High scrambler bar', 'shop:bars', { dx: -0.02, dy: 0.05, dz: 0.012, crossbar: true, finish: 'black', pad: 0x151517, kg: 0.3 })] }),
  f900xr: road({ plateAt: { tailSignals: [-0.03, 0.825, 0.112], carrier: [[0.01, 0.837, 0.05, 0.096], [-0.05, 0.836, 0.036, 0.044], [-0.15, 0.838, 0.036, 0.05], [-0.226, 0.838, 0.034, 0.06]] }, screens: TINTS(), bars: [stock('OEM handlebar'), part('riser', 'Raised touring bar', 'shop:bars', { dx: -0.03, dy: 0.025, dz: 0, finish: 'black', kg: 0.2 })], more: { rack: [stock('No rack (stock)'), part('rack', 'Tubular rear rack', 'rack-tube', { kg: 2.5 })] } }),
};
// `clears`: choices of another group that take up the same space (set back to stock).
// `needs`: another group that has to hold one of these choices (the first is fitted when it does not)
for (const b of ['fz6', 'f900xr', 'xr650l', 'xr650r', 'dr650se']) SHOP[b].luggage = [...SHOP[b].luggage, { ...topcase, needs: { rack: ['rack'] } }];
for (const b of ['xt600', 'nx650']) SHOP[b].luggage = [...SHOP[b].luggage, topcase];
for (const b of ['tomos_apn6', 'tomos_a35']) SHOP[b].luggage = SHOP[b].luggage.map((c) => (c.id === 'crate' ? { ...c, needs: { rack: ['stock'] } } : c.id === 'roll' ? { ...c, clears: undefined /* no seat cowl on the mopeds */, ...(b === 'tomos_apn6' && { x: -0.105 }), needs: { rack: ['stock'] } }
  : c.id === 'panniers' && b === 'tomos_a35' ? { ...c, needs: { rack: ['stock'] } } : c));

// ── tyres for the bikes that had only their OEM fitment ──────────────────────
const RUBBEX = 'https://www.rubbex.com/en-lu/motorcycle/motorcycle-tyres/brands/premium-tyres/pirelli/scorpion/scorpion-rally-str';
const TKC = 'https://images.motorcycleid.com/continental/items/pdf/tkc80-product-information.pdf (120/70-17 58Q, 130/80-17)';
const STR = (front, rear) => ({ id: 'trail', category: 'road and trail, block tread', brand: 'Pirelli', model: 'Scorpion Rally STR', front, rear, knobPattern: 'trail', street: true, source: RUBBEX });
const preview = (id, label, front, rear, knobPattern, o = {}) => ({ id, category: 'tread preview in the stock size', brand: label, model: 'tread preview', front, rear, knobPattern, street: false, generic: true, source: 'Tread drawn in the stock size to show the look; no product in this exact size is claimed', ...o });
const TWINDURO = 'https://www.thetirelab.com/continental-tkc-80-twinduro/180-55-R17/';
export const SHOP_TYRES = {
  sm610: [STR('120/70-17', '150/60-17'), { id: 'knobbly', category: 'knobbly for road and gravel (DOT)', brand: 'Continental', model: 'TKC 80', front: '120/70-17', rear: '130/80-17', knobPattern: 'dualsport', street: true, source: TKC }],
  sx125: [preview('trail', 'Trail', '100/80-17', '130/70-17', 'trail'), preview('knobbly', 'Knobbly', '100/80-17', '130/70-17', 'dualsport')],
  vit401g1: [STR('110/70-17', '150/60-17'), preview('knobbly', 'Knobbly', '110/70-17', '150/60-17', 'dualsport')],
  vit401g2: [STR('110/70-17', '150/60-17'), preview('knobbly', 'Knobbly', '110/70-17', '150/60-17', 'dualsport')],
  fz6: [{ id: 'knobbly', category: 'knobbly for road and gravel', brand: 'Continental', model: 'TKC 80 Twinduro', front: '120/70-17', rear: '180/55-17', knobPattern: 'dualsport', street: true, source: TWINDURO }],
  f900xr: [{ id: 'knobbly', category: 'knobbly for road and gravel', brand: 'Continental', model: 'TKC 80 Twinduro', front: '120/70-17', rear: '180/55-17', knobPattern: 'dualsport', street: true, source: TWINDURO }],
  tomos_apn6: [{ ...preview('whitewall', 'Whitewall', '2.50-18', '2.50-18', null), wall: 'white', street: true, category: 'stock tyre with a white side wall' }, preview('knobbly', 'Knobbly', '2.50-18', '2.50-18', 'dualsport'), preview('trail', 'Trail', '2.50-18', '2.50-18', 'trail')],
  tomos_a35: [{ id: 'whitewall', category: 'classic moped tyre with a white side wall', brand: 'Sava / Mitas', model: 'B8 whitewall', front: '2.25-16', rear: '2.25-16', knobPattern: null, wall: 'white', street: true, source: 'https://www.tomoshop.nl/en-gb/16-inch-2-25x16-sava-mitas-b8-white-wall-tire-with-street-profile-186550501.html (2 1/4-16 38J TT, listed for A3/A35)' }, preview('knobbly', 'Knobbly', '2.25-16', '2.25-16', 'dualsport'), preview('trail', 'Trail', '2.25-16', '2.25-16', 'trail')],
};
for (const b of Object.keys(SHOP)) SHOP[b].stickers = STICKERS;
