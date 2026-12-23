// Ready builds, factory colour schemes by year and the seeded random build. Pure data: every entry is an ordinary
// partial config, so a preset is also a share code.
import { buildOptions, stockConfig } from './options.js';
import { t } from '../ui/i18n.js';
import { FINISH_LIST, GRAPHICS, PALETTE, SEAT_PALETTE, zonesOf } from './custom.js';

const F = Object.fromEntries(FINISH_LIST.map((f, i) => [f.id, i])), SEAT = { vinyl: 0, ribbed: 1, diamond: 2, suede: 3 };
const z = (c, f = 'gloss') => ({ c, f: F[f] ?? 0 }), seat = (c, f = 'vinyl') => ({ c, f: SEAT[f] });
/** tank, panels and mudguards in one colour */
const body = (c, f = 'gloss') => ({ t: z(c, f), p: z(c, f), m: z(c, f) });

// ── factory colours by year ──────────────────────────────────────────────────
// Names, codes and years come from the notes in research/<bike>/colours.json. None of the makers publishes screen
// values: `hex` values there are estimates (from the colour name or a photo), and are shown as such.
const S = (id, year, label, source, custom, o = {}) => ({ id, year, label, source, cfg: { paint: o.paint ?? 0, custom, ...(o.rims && { rims: o.rims }) } });
export const FACTORY_SCHEMES = {
  xr650l: [S('nh138', '1993–99', 'Shasta White NH-138', 'research/xr650l/colours.json byYear (Honda colour tables)', { ...body('f1f1ee') }, { paint: 2 })],
  xt600: [
    S('yb', '1987', 'Yamaha Black, Fire Red frame', 'research/xt600/colours.json type A 0033', { ...body('111111'), f: z('c8102e'), s: seat('b3121f') }),
    S('fwb', '1987', 'Faraway Blue, white frame', 'research/xt600/colours.json type C 00NJ', { ...body('1f4e9c'), f: z('f2f2ee'), s: seat('7fa6cf'), b: z('1c2a5a', 'satin') }),
    S('bgs', '1989', 'Bluish Green, Deep Violet frame', 'research/xt600/colours.json 2WJ2 / 3PW1, type A 00D8', { ...body('1e8c8a'), f: z('4b2a6b'), s: seat('4b2a6b'), b: z('4b2a6b', 'satin'), g: { id: 'plain', c: '4b2a6b' } })],
  dr650se: [
    S('30h', '1996', 'Special White No.2 (30H)', 'research/dr650se/colours.json 1996', { ...body('f2f2ef') }),
    S('yu1', '2004–06', 'Champion Yellow No.2 (YU1)', 'research/dr650se/colours.json 2004–2006', { ...body('f3c300'), p: z('f2f2ef'), f: z('6b6e70', 'metallic') }),
    S('yky', '2007–08', 'Pearl Vigor Blue (YKY)', 'research/dr650se/colours.json 2007–2008', { ...body('1f4fb0', 'metallic'), f: z('6b6e70', 'metallic') })],
  nx650: [
    S('r134', '1988–89', 'Fighting Red R-134', 'research/nx650/colours.json 1988-J-EU-TYPE1', { ...body('c8102e'), f: z('c8102e'), s: seat('8f1420') }),
    S('nh1', '1988–89', 'Black NH-1', 'research/nx650/colours.json 1988-J-EU-TYPE2', { ...body('121212'), f: z('121212'), s: seat('151515') }),
    S('pb198', '1988–89', 'Neo Blue PB-198', 'research/nx650/colours.json 1988-J-EU-TYPE3', { ...body('2343b0'), f: z('2343b0'), s: seat('2a3f86') })],
  tomos_apn6: [
    S('silver', 'APN 6', 'Silver frame, black tank', 'research/tomos/apn/colours.json surviving bike, colour estimated', { t: z('17181a'), p: z('17181a'), m: z('17181a'), f: z('c9cccd', 'metallic') }),
    S('apn7', 'APN 7', 'Blue frame, chrome tank', 'research/tomos/apn/colours.json surviving APN 7, colour estimated', { t: z('d8dadc', 'chrome'), f: z('1f4f9e'), p: z('17181a'), m: z('1f4f9e') }),
    S('apn4', 'APN 4', 'Mid blue', 'research/tomos/apn/colours.json surviving APN 4, colour estimated', { ...body('2f6cb3'), f: z('2f6cb3') }),
    S('apn4p', 'APN 4', 'Pale blue', 'research/tomos/apn/colours.json surviving Colibri APN 4, colour estimated', { ...body('9ec3e0'), f: z('9ec3e0') }),
    S('apn4m', '1981 APN 4M', 'Bright green, silver tank', 'research/tomos/apn/colours.json 1981 production, colour estimated', { t: z('b9bcbf', 'metallic'), p: z('b9bcbf', 'metallic'), m: z('2e9a43'), f: z('2e9a43') })],
  tomos_a35: [
    S('red', '1986–87 A3', 'Red', 'research/tomos/automatic_a3/colours.json factory brochure, shade estimated', { t: z('b3261c'), m: z('b3261c'), f: z('b3261c'), p: z('b3261c') }),
    S('blue', '1986–87 A3', 'Blue', 'research/tomos/automatic_a3/colours.json factory brochure, shade estimated', { t: z('1f4f9e'), m: z('1f4f9e'), f: z('1f4f9e'), p: z('1f4f9e') }),
    S('silver', '1986 A3MS', 'Metallic silver', 'research/tomos/automatic_a3/colours.json factory brochure, shade estimated', { t: z('b9bcbf', 'metallic'), m: z('b9bcbf', 'metallic'), f: z('b9bcbf', 'metallic'), p: z('b9bcbf', 'metallic') }),
    S('white', '1987 A3 AR', 'White', 'research/tomos/automatic_a3/colours.json Italian brochure', { t: z('efefeb'), m: z('efefeb'), f: z('efefeb'), p: z('efefeb') }),
    S('green', '1992–95', 'Dark green', 'research/tomos/automatic_a3/colours.json US list (secondary source)', { t: z('0f3d28'), m: z('0f3d28'), f: z('0f3d28'), p: z('0f3d28') }),
    S('yellow', '1999–2001', 'Yellow', 'research/tomos/automatic_a3/colours.json US Targa LX (secondary source)', { t: z('f0b90b'), m: z('17181a'), f: z('17181a'), p: z('17181a') })],
  sx125: [
    S('silver', '2020–21', 'Silver Speedway', 'research/aprilia-sx125/colours.json press photo estimate', { t: z('91918f', 'metallic'), p: z('91918f', 'metallic'), m: z('17191b'), s: seat('17191b') }),
    S('varanus', '2025–26', 'Varanus Black', 'research/aprilia-sx125/colours.json press photo estimate', { ...body('161615'), s: seat('161615'), g: { id: 'plain', c: 'd92d31' } }),
    S('cubozoa', '2025–26', 'Cubozoa White', 'research/aprilia-sx125/colours.json press photo estimate', { ...body('efeeea'), g: { id: 'slash', c: '764788', d: 'd92d31' } })],
  fz6: [
    S('silver', '2004', 'Silver Tech 0791', 'research/yamaha-fz6-fazer/colours.json 5VX1, shade estimated', { ...body('b4b8bb', 'metallic') }),
    S('stone', '2004', 'Blue Stone 0866', 'research/yamaha-fz6-fazer/colours.json 5VX1, shade estimated', { ...body('3d5666', 'metallic') }),
    S('black', '2005–06', 'Diamond Black 0853', 'research/yamaha-fz6-fazer/colours.json 5VX6, shade estimated', { ...body('141517', 'metallic') }),
    S('red', '2006', 'Lava Red 0918', 'research/yamaha-fz6-fazer/colours.json 5VXD, shade estimated', { ...body('9b1b22', 'metallic') })],
  vit401g1: [S('my18', '2018–19', 'Ceramic white, blue-black cowl', 'research/husqvarna-vitpilen401/colours.json photo estimate', { t: z('d7d9d8'), m: z('d7d9d8'), p: z('2a2c36', 'satin'), g: { id: 'pinstripe', c: 'e7dd38' } })],
  f900xr: [
    S('gold', '2020–21', 'Galvanic Gold metallic WN2Z', 'research/bmw-f900xr/colours.json, shade estimated', { ...body('b58a2c', 'metallic'), g: { id: 'plain', c: '101113' } }),
    S('red', '2020–', 'Racing Red', 'research/bmw-f900xr/colours.json press photo estimate', { ...body('db2d2b'), g: { id: 'plain', c: '101113' } }),
    S('triple', '2025', 'Blackstorm metallic', 'research/bmw-f900xr/colours.json press photo estimate', { ...body('242422', 'metallic'), g: { id: 'plain', c: '101113' } }),
    S('blue', '2025', 'Racing Blue metallic', 'research/bmw-f900xr/colours.json press photo estimate', { ...body('2b6acc', 'metallic'), g: { id: 'plain', c: '101113' } })],
};
export const factorySchemes = (bike) => FACTORY_SCHEMES[bike] || [];

// ── themes ───────────────────────────────────────────────────────────────────
const MOPED = /^tomos/, ENDURO = /^(xr650r|xr650l|xt600|dr650se|nx650)$/;
/** first exhaust that shows on the 3D bike, else the first that differs in sound */
function pipe(o, ...prefer) {
  for (const re of prefer) { const e = o.exhaust.find((x) => re.test(x.id)); if (e) return e.id; }
  return (o.exhaust.find((x) => ['slipon', 'full', 'chamber'].includes(x.visual?.kind)) || o.exhaust[1] || o.exhaust[0]).id;
}
/** keep only the parts this bike offers: ['bars:low', 'mirrors:barend|off', …] */
function parts(o, list) {
  const acc = {};
  for (const item of list) {
    const [group, ids] = item.split(':'), g = o.accessories.find((x) => x.id === group);
    // 'bare' = whichever choice leaves the bar without guards: the ids differ per bike
    const has = (k) => g.choices.find((c) => (k === 'bare' ? /^no hand|removed$|^remove/i.test(c.label) : c.id === k))?.id, id = g && ids.split('|').map(has).find(Boolean);
    if (id) acc[group] = id;
  }
  return acc;
}
const has = (list, id, other = 'oem') => (list.some((x) => x.id === id) ? id : other);

/** colours of the café and supermoto builds, so 13 bikes do not all look alike: [body, body finish, stripe, seat] */
const CAFE = {
  xr650r: ['0d3b26', 'gloss', 'ece3cc', '8f5a30'], xr650l: ['b9bdc1', 'metallic', '101113', '3b2417'], xt600: ['5e1220', 'gloss', 'ece3cc', '3b2417'], dr650se: ['12203f', 'metallic', 'b9bdc1', '8f5a30'],
  nx650: ['101113', 'gloss', 'b8923a', '3b2417'], tomos_apn6: ['ece3cc', 'gloss', 'c4161c', '561a1c'], tomos_a35: ['0d3b26', 'gloss', 'ece3cc', '8f5a30'], sm610: ['101113', 'satin', 'b8923a', '3b2417'],
  sx125: ['7d8286', 'gloss', '101113', '3b2417'], vit401g1: ['b9bdc1', 'metallic', '101113', '8f5a30'], fz6: ['b9bdc1', 'metallic', 'c4161c', '131315'], vit401g2: ['0d3b26', 'metallic', 'ece3cc', '8f5a30'], f900xr: ['3a3d41', 'matte', 'b8923a', '3b2417'],
};
const MOTO = {
  xr650r: ['f4f3ee', 'c4161c'], xr650l: ['c4161c', 'f4f3ee'], xt600: ['1546b0', 'f4f3ee'], dr650se: ['f2b705', '101113'], nx650: ['f4f3ee', '1546b0'], tomos_apn6: ['ff7a1a', '101113'], tomos_a35: ['1546b0', 'f4f3ee'],
  sm610: ['f4f3ee', '1546b0'], sx125: ['ff7a1a', '101113'], vit401g1: ['f2b705', '101113'], fz6: ['1546b0', 'f4f3ee'], vit401g2: ['c4161c', 'f4f3ee'], f900xr: ['f4f3ee', 'c4161c'],
};
const TREK = { xr650r: 'b89f74', xr650l: '5b5f3a', xt600: 'b89f74', dr650se: '7d8286', nx650: '0c5a68', tomos_apn6: '5b5f3a', tomos_a35: 'b89f74', sm610: '5b5f3a', sx125: 'b89f74', vit401g1: '5b5f3a', fz6: '7d8286', vit401g2: 'b89f74', f900xr: '5b5f3a' };
/** the dealer's floor in the bike's first years: factory paint plus period extras */
const SHOWROOM = {
  xr650r: ['2000', null, [], { paint: 1 }], xr650l: ['1993', 'nh138', []], xt600: ['1989', 'bgs', []], dr650se: ['1996', '30h', []], nx650: ['1988', 'r134', []],
  tomos_apn6: ['1986', null, ['mirrors:round-left'], { tyres: 'whitewall' }], tomos_a35: ['1986', 'red', ['mirrors:round-left'], { tyres: 'whitewall' }],
  sm610: ['2008', null, [], { paint: 1 }], sx125: ['2021', 'silver', []], vit401g1: ['2018', 'my18', []], fz6: ['2004', 'silver', []], vit401g2: ['2024', null, [], { paint: 1 }], f900xr: ['2020', 'gold', []],
};

/** @returns {{id,label,desc,cfg}[]} label and desc in the language of the page; cfg is a partial config: whatever it leaves out is stock */
export function presetsFor(bike) {
  const o = buildOptions(bike); if (!o) return [];
  const moped = MOPED.test(bike), enduro = ENDURO.test(bike), slim = enduro || /^(sm610|sx125)$/.test(bike), out = [];
  const boots = zonesOf(bike).b, black = { b: z('17181a', 'matte') };
  const add = (id, label, desc, cfg) => { if (boots && cfg.custom && !cfg.custom.b && id !== 'showroom') cfg.custom = { ...cfg.custom, ...black }; out.push({ id, label: t(label), desc: t(desc), cfg: { bike, ...cfg } }); };
  add('factory', 'Factory', 'As it left the factory', {});
  const [year, scheme, extras, more] = SHOWROOM[bike], fs = factorySchemes(bike).find((s) => s.id === scheme);
  add('showroom', t('{year} showroom', { year }), fs ? (extras.length ? t('{colour}, with period dealer extras', { colour: t(fs.label) }) : fs.label) : moped ? '1986 leaflet colours with whitewalls and a round mirror' : 'First-year colours, all original parts', { ...(fs?.cfg || {}), ...more, acc: parts(o, extras) });
  add('rat', 'Rat', 'Worn paint, bare essentials, loud pipe', { custom: { t: z('6a3a24', 'patina'), p: z('3a3d41', 'patina'), m: z('5a4a3a', 'patina'), f: z('17181a', 'matte'), s: seat('3b2417', 'suede'), w: z('17181a', 'matte'), g: { id: 'plain', c: '101113' }, n: '13' },
    tyres: has(o.tyres, 'knobbly', has(o.tyres, 'mx')), exhaust: pipe(o, /nobaffle$/, /straight$/), intake: o.intake[1]?.id || o.intake[0]?.id,
    acc: parts(o, ['bars:low|scrambler|riser', 'mirrors:round-left', 'signals:off', 'fender:off', 'grips:gum', 'lights:grille|yellow', 'handguards:bare', 'rack:removed', 'seat:sprung', 'carb:stack', 'stickers:mix', 'screen:smoke', ...(slim ? ['plate:compact'] : [])]) });
  const c = CAFE[bike];
  add('cafe', 'Café', 'Low bar, bar-end mirrors, seat cowl and a twin stripe', { custom: { ...body(c[0], c[1]), f: z('131416', 'satin'), s: seat(c[3], 'ribbed'), w: z(moped ? 'd8dadc' : '17181a', moped ? 'chrome' : 'satin'), g: { id: 'twin', c: c[2] }, n: '7', ...(moped && { m: z('d8dadc', 'chrome') }) },
    exhaust: pipe(o), tyres: enduro ? 'oem' : moped ? has(o.tyres, 'whitewall') : 'oem',
    acc: parts(o, ['bars:low|riser', 'mirrors:barend-low|barend', ...(/^(fz6|f900xr|nx650)$/.test(bike) ? ['screen:dark'] : ['screen:cafe']), 'seat:single|cowl', 'signals:mini', 'fender:low', 'grips:brown', 'plate:compact', 'rack:removed', 'handguards:bare', 'wheels:sm', 'levers:black']) });
  const m = MOTO[bike];
  add('supermoto', 'Supermoto', moped ? 'Wide bar, race number and a tuned pipe' : '17-inch road rubber, high bar, race number', { custom: { ...body(m[0]), f: z(m[1] === 'f4f3ee' ? '2a2c30' : m[1], 'satin'), s: seat('131315', 'suede'), w: z(m[1]), g: { id: 'blocks', c: m[1] }, n: '46' },
    exhaust: pipe(o, /homoet6p|homoet4p/, /akrapovic/, /fmf/, /full/), intake: o.intake[1]?.id || o.intake[0]?.id,
    acc: parts(o, ['bars:mx|wide|scrambler|riser', 'mirrors:off', 'signals:off', 'wheels:sm', 'guards:axle-red', 'levers:red', 'grips:grey', 'fender:low', 'carb:big', 'plate:off', 'handguards:wrap', 'rack:removed', 'screen:smoke']) });
  add('adventure', 'Adventure', 'Luggage, lamps and protection for the long way round', { custom: { ...body(TREK[bike], 'matte'), f: z('17181a', 'satin'), s: seat('55585c', 'suede'), g: { id: 'slash', c: 'e2581b', d: '101113' } }, tyres: has(o.tyres, 'knobbly', has(o.tyres, 'ds5050')),
    acc: parts(o, ['bars:mx|riser|scrambler|wide', 'screen:touring|smoke|fly', 'guards:crash', 'lights:aux-yellow|yellow', 'handguards:wrap', 'skid:bash', 'rack:rack|oem|stock', 'tank:large', 'luggage:panniers', 'mirrors:round', ...(moped ? ['luggage:roll'] : [])]) });
  if (moped) add('chopper', 'Chopper', 'High bar, sprung saddle, chrome and candy', { custom: { t: z('5e1220', 'candy'), p: z('5e1220', 'candy'), m: z('d8dadc', 'chrome'), f: z('101113'), s: seat('3b2417', 'diamond'), g: { id: 'scallop', c: 'e2581b' } }, tyres: 'whitewall', exhaust: pipe(o, /protikonus/, /biturbo/),
    acc: parts(o, ['bars:high', 'seat:sprung|long', 'mirrors:round-left', 'grips:white', 'lights:yellow', 'rack:removed']) });
  else if (!enduro && !slim) add('streetfighter', 'Street', 'Smoked screen, candy paint, bar-end mirrors', { custom: { ...body('5e1220', 'candy'), f: z('17181a', 'satin'), w: z('8a6238', 'metallic'), s: seat('131315', 'diamond'), g: { id: 'plain', c: 'e2581b' } }, exhaust: pipe(o), acc: parts(o, ['mirrors:barend', 'screen:smoke|fly', 'signals:mini', 'levers:gold', 'guards:axle']) });
  else add('scrambler', 'Scrambler', 'Retro bands, brown seat, round mirrors', { custom: { ...body('ece3cc'), f: z('2a2c30', 'satin'), s: seat('8f5a30', 'ribbed'), w: z('17181a', 'satin'), g: { id: 'retro', c: 'e2581b', d: '8a6238' } }, tyres: has(o.tyres, 'trail8020', has(o.tyres, 'trail')), exhaust: pipe(o, /supertrapp/),
    acc: parts(o, ['bars:chrome', 'mirrors:round', 'lights:yellow', 'grips:gum', 'screen:fly|smoke', 'signals:mini', 'handguards:bare', 'luggage:roll']) });
  return out;
}

// ── random build ─────────────────────────────────────────────────────────────
function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const NEUTRAL = ['f4f3ee', 'b9bdc1', '101113', '3a3d41', 'ece3cc', '7d8286'];
/** A build that hangs together: one body colour, one accent, a dark or matching frame, and a handful of parts. */
export function randomConfig(bike, seed = Date.now(), specs = null) {
  const o = buildOptions(bike, specs), r = rng(seed), pick = (l) => l[Math.floor(r() * l.length)], maybe = (p) => r() < p, zones = zonesOf(bike);
  const cfg = { ...stockConfig(bike), acc: { ...stockConfig(bike).acc } };
  const main = pick(PALETTE).hex, accent = NEUTRAL.includes(main) ? pick(PALETTE.filter((p) => !NEUTRAL.includes(p.hex))).hex : pick(NEUTRAL), finish = pick(['gloss', 'gloss', 'gloss', 'matte', 'metallic', 'candy', 'satin']);
  const custom = { t: z(main, finish), p: z(maybe(0.65) ? main : accent, finish), m: z(maybe(0.7) ? main : accent, finish), s: seat(pick(SEAT_PALETTE).hex, pick(['vinyl', 'ribbed', 'diamond', 'suede'])) };
  if (maybe(0.75)) custom.f = z(pick(['131416', '131416', '2a2c30', 'b9bdc1', accent, main]), pick(['gloss', 'satin', 'matte']));
  if (zones.w && maybe(0.6)) custom.w = z(pick(['17181a', 'b8923a', 'b9bdc1', accent]), pick(['gloss', 'satin', 'metallic']));
  const g = pick(GRAPHICS); if (maybe(0.75)) custom.g = { id: g.id, c: accent, d: pick(NEUTRAL) };
  if (maybe(0.3)) custom.n = String(1 + Math.floor(r() * 99));
  cfg.custom = custom;
  cfg.tyres = pick(o.tyres).id; cfg.exhaust = pick(o.exhaust).id; if (o.intake.length) cfg.intake = pick(o.intake).id;
  for (const grp of o.accessories) if (grp.choices.length > 1 && maybe(0.45)) cfg.acc[grp.id] = pick(grp.choices).id;
  return cfg;
}
