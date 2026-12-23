// Custom paint: pure data + the compact code segments behind the ordinary build code.
//
// cfg.custom (absent when the bike wears its factory finish):
//   { t,p,m,f,s,w,e,b: { c:'rrggbb', f:<finish index> },     one entry per repainted zone
//     g: { id:<graphic id>, c:'rrggbb', d?:'rrggbb' },     graphics on the tank, panels and mudguards
//     n: '46',                                             race number (roundel on both sides)
//     r: 'LJ 50 TOM' }                                     registration text for a fitted plate
//
// Code: uppercase-tagged segments appended after the (lower-case) base code, e.g. "1.5.0.0.0.0.0.00000..Tj2h8t2.Gc…".
//   <ZONE><finish b36><colour: 5 × b36>      T P M F S W E B
//   G<graphic b36><accent b36×5>[<second accent b36×5>]   N<number>   R<registration, space → _>
// Finish and graphic lists are append-only, because the codes store their index.

/** Zones in the order they are shown and encoded. */
export const ZONES = [
  { id: 't', label: 'Tank' }, { id: 'p', label: 'Panels' }, { id: 'm', label: 'Mudguards' }, { id: 'f', label: 'Frame' },
  { id: 's', label: 'Seat' }, { id: 'w', label: 'Rims' }, { id: 'e', label: 'Engine covers' },
  { id: 'b', label: 'Fork gaiters' },
];
export const ZONE_IDS = ZONES.map((z) => z.id);

/** Paint finishes (tank, panels, mudguards, frame, rims, engine). Append only. */
export const FINISH_LIST = [
  { id: 'gloss', label: 'Gloss' }, { id: 'matte', label: 'Matte' }, { id: 'metallic', label: 'Metallic' }, { id: 'candy', label: 'Candy' },
  { id: 'chrome', label: 'Chrome' }, { id: 'patina', label: 'Patina' }, { id: 'carbon', label: 'Carbon' }, { id: 'satin', label: 'Satin' },
];
/** Seat covers use the same index field with their own meaning. Append only. */
export const SEAT_FINISHES = [
  { id: 'vinyl', label: 'Smooth vinyl' }, { id: 'ribbed', label: 'Tuck and roll' }, { id: 'diamond', label: 'Diamond stitch' }, { id: 'suede', label: 'Suede' },
];
export const finishesFor = (zone) => (zone === 's' ? SEAT_FINISHES : FINISH_LIST);

/** Tank / panel graphics. `colours` = how many accents the graphic uses. Append only. */
export const GRAPHICS = [
  { id: 'factory', label: 'Factory decals', colours: 0 },
  { id: 'plain', label: 'No decals', colours: 0 },
  { id: 'twin', label: 'Twin stripes', colours: 1 },
  { id: 'pinstripe', label: 'Pinstripe', colours: 1 },
  { id: 'twotone', label: 'Two-tone', colours: 1 },
  { id: 'retro', label: 'Retro bands', colours: 2 },
  { id: 'blocks', label: 'Speed blocks', colours: 1 },
  { id: 'slash', label: 'Rally slash', colours: 2 },
  { id: 'scallop', label: 'Scallops', colours: 1 },
  { id: 'chequer', label: 'Chequer', colours: 1 },
];
export const graphicOf = (id) => GRAPHICS.find((g) => g.id === id) || GRAPHICS[0];

/** Paint-shop palette offered in the panel (free colours are possible too). */
export const PALETTE = [
  ['Signal red', 'c4161c'], ['Fire red', 'd43022'], ['Burnt orange', 'e2581b'], ['Papaya', 'ff7a1a'], ['Sun yellow', 'f2b705'], ['Ivory', 'ece3cc'],
  ['White', 'f4f3ee'], ['Silver', 'b9bdc1'], ['Nardo grey', '7d8286'], ['Graphite', '3a3d41'], ['Black', '101113'], ['Midnight', '12203f'],
  ['Racing blue', '1546b0'], ['Sky blue', '6db3dc'], ['Petrol', '0c5a68'], ['Mint', '9ed6bd'], ['Racing green', '0d3b26'], ['Moped green', '2e9a43'],
  ['Olive', '5b5f3a'], ['Sand', 'b89f74'], ['Bronze', '8a6238'], ['Burgundy', '5e1220'], ['Violet', '4a2f86'], ['Pink', 'e0568f'],
].map(([label, hex]) => ({ label, hex }));
export const SEAT_PALETTE = [['Black', '131315'], ['Dark brown', '3b2417'], ['Tan', '8f5a30'], ['Oxblood', '561a1c'], ['Grey', '55585c'], ['Cream', 'd9ccb0'], ['Navy', '1a2746'], ['Red', 'a81c26']]
  .map(([label, hex]) => ({ label, hex }));

const HEX = /^[0-9a-f]{6}$/;
export const cleanHex = (v) => {
  if (typeof v === 'number') return (v & 0xffffff).toString(16).padStart(6, '0');
  const s = String(v ?? '').trim().toLowerCase().replace(/^#/, '');
  return HEX.test(s) ? s : /^[0-9a-f]{3}$/.test(s) ? s.replace(/./g, '$&$&') : null;
};
export const cleanNumber = (v) => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 3);
export const cleanPlate = (v) => String(v ?? '').toUpperCase().replace(/[^0-9A-Z -]/g, '').replace(/\s+/g, ' ').trim().slice(0, 9);

/** @returns {object|null} a tidy copy, or null when nothing differs from the factory finish */
export function normalizeCustom(custom, zones = ZONE_IDS) {
  if (!custom || typeof custom !== 'object') return null;
  const out = {};
  for (const z of ZONE_IDS) {
    const c = zones.includes(z) ? cleanHex(custom[z]?.c) : null;
    if (!c) continue;
    const f = custom[z].f | 0;
    out[z] = { c, f: f >= 0 && f < finishesFor(z).length ? f : 0 };
  }
  const g = custom.g && GRAPHICS.find((x) => x.id === custom.g.id);
  if (g && g.id !== 'factory') {
    out.g = { id: g.id, c: cleanHex(custom.g.c) || 'f4f3ee' };
    if (g.colours > 1) out.g.d = cleanHex(custom.g.d) || '101113';
  }
  const n = cleanNumber(custom.n), r = cleanPlate(custom.r);
  if (n) out.n = n;
  if (r) out.r = r;
  return Object.keys(out).length ? out : null;
}

const c5 = (hex) => parseInt(hex, 16).toString(36).padStart(5, '0');
const h6 = (s) => { const n = parseInt(s, 36); return Number.isFinite(n) && n >= 0 && n <= 0xffffff ? n.toString(16).padStart(6, '0') : null; };

/** @returns {string[]} code segments */
export function encodeCustom(custom) {
  const c = normalizeCustom(custom);
  if (!c) return [];
  const out = [];
  for (const z of ZONE_IDS) if (c[z]) out.push(z.toUpperCase() + c[z].f.toString(36) + c5(c[z].c));
  if (c.g) out.push('G' + GRAPHICS.findIndex((x) => x.id === c.g.id).toString(36) + c5(c.g.c) + (c.g.d ? c5(c.g.d) : ''));
  if (c.n) out.push('N' + c.n);
  if (c.r) out.push('R' + c.r.replace(/ /g, '_'));
  return out;
}

/** Total: unknown tags and broken segments are skipped. */
export function decodeCustom(segments) {
  const out = {};
  for (const s of segments || []) {
    const tag = s[0], z = (tag || '').toLowerCase();
    if (tag === 'N') out.n = s.slice(1);
    else if (tag === 'R') out.r = s.slice(1).replace(/_/g, ' ');
    else if (tag === 'G') out.g = { id: GRAPHICS[parseInt(s[1], 36)]?.id, c: h6(s.slice(2, 7)), d: s.length > 7 ? h6(s.slice(7, 12)) : undefined };
    else if (tag !== z && ZONE_IDS.includes(z)) { const c = s.length === 7 ? h6(s.slice(2)) : null; if (c) out[z] = { c, f: parseInt(s[1], 36) || 0 }; }
  }
  return normalizeCustom(out);
}
export const isCustomSegment = (s) => /^[A-Z]/.test(s || '');

// ── which parts a zone covers ────────────────────────────────────────────────
// `ids` selects the parts; `skip` removes some. The painted material inside a part is found by area (paintwork.js),
// so fasteners, trims, lenses and rubber keep their own material. `label` overrides the zone name in the panel; `all`
// marks parts whose every plastic shell takes the colour; `decals` lists modelled lettering that "No decals" removes.
const BODY = {
  t: { ids: /^(fuel_)?tank$/ },
  p: { ids: /shroud|side_?panel|side_?cover|cowl$|tail_?panel|headlight_?mask|knuckle_guard|handguard_(left|right)$/i },
  m: { ids: /(front|rear)_?fender$/i },
  f: { ids: /./, group: 'frame', skip: /seat_pan|stand$|tool|fairing_stay|horn|foot|peg|welds?$|rear_rack|bracket_(left|right)$/ },
  s: { ids: /^seat$|^pillion$/ },
  w: { rims: true },
  b: { ids: /^fork_(boot|gaiter)_(left|right|l|r)$/, only: /^(xr650r|xr650l|xt600|dr650se|nx650|tomos_a35)$/, rubber: true },
  e: { ids: /(clutch|stator|alternator|magneto|ignition|timing|head|cam)_cover$|crankcase_(left|right)$|^case_(upper|lower)$/, group: 'engine' },
};
const OVERRIDE = {
  xr650r: { s: { ...BODY.s, also: ['4b4d52'] /* grey gripper on the nose */ } },
  dr650se: { num: { x: 0.275, y: 0.732, r: 0.078 } },
  sm610: { num: { x: 0.312, y: 0.812, r: 0.05 } },
  xt600: { m: { ids: /^front_fender$|^tail_section$/, label: 'Mudguard and tail' }, f: { ...BODY.f, skip: /engine_head_steady/ } },
  nx650: { p: { ids: /shroud|side_cover|cowl_front|handguard_(left|right)$|fork_guards/ }, f: { ...BODY.f, skip: /footpeg|pillion|fairing_stay/ } },
  sx125: { p: { ...BODY.p, all: /^radiatorShroud/ }, num: { x: 0.45, y: 0.787, r: 0.041 } },
  tomos_apn6: { num: { x: 0.598, y: 0.628, r: 0.061 } /* behind the TOMOS letters */, p: { ids: /^side_cover$|^headlight$/, label: 'Side cover and lamp' }, f: { ids: /^(steering_head|frame_backbone|stand_bracket|center_stand|swingarm|bottom_triple_clamp|top_triple_clamp|fork_slider_(left|right)|headlight_brackets)$/, label: 'Frame and forks' } },
  tomos_a35: { t: { ids: /^frame$/, label: 'Main beam', decals: ['dddedd', 'b52737', '11141b'] }, p: { ids: /_shield$|^headlight$/, decals: ['dddedd', 'b52737'], label: 'Side shields and lamp' }, f: { ids: /^(steering_head|swingarm|bottom_triple_clamp|top_triple_clamp|fork_slider_(left|right)|headlight_brackets|rear_rack)$/, label: 'Forks, arm and rack' } },
  vit401g1: { num: { x: 0.442, y: 0.684, r: 0.061 }, t: { ids: /^tank$/ }, p: { ids: /^tail_cowl$|^side_panel_|^belly_guard$/ }, m: { ids: /^front_fender$/, label: 'Front mudguard' } },
  fz6: { p: { ids: /^fairing_(left|right|upper)$|^side_panel_|^grab_rail$/, label: 'Fairing and tail' }, m: { ids: /^front_fender$/, label: 'Front mudguard' }, w: { rims: true, label: 'Wheels' } },
  vit401g2: { badge: [0.86, 1.146, 0.78, 0.882] /* the raised 401 panel, side view x0 x1 y0 y1 */, t: { ids: /^tank_cover(_[lr])?$/, trim: ['101b25', 'fafafa'] /* 401 panel and lettering */ }, p: { ids: /^tail$|^radiator_trim_|^belly_pan$/ }, m: { ids: /^front_fender$/, label: 'Front mudguard' }, w: { rims: true, label: 'Wheels' } },
  f900xr: { num: { x: 0.8, y: 0.866, r: 0.06 }, t: { ids: /^tank_cover$/ }, p: { ids: /^fairing_(L|R|upper)$|^tail$/, trim: ['282b30', '006fba'] /* bare graphite panels, the blue of the badge */, label: 'Fairing and tail' }, m: { ids: /^front_fender$/, label: 'Front mudguard' }, w: { rims: true, label: 'Wheels' } },
};
/** Paintable zones of one bike: { t: {ids, group?, skip?, label}, … } */
export function zonesOf(bike) {
  const o = OVERRIDE[bike] || {};
  const out = Object.fromEntries(ZONES.filter((z) => !BODY[z.id].only || BODY[z.id].only.test(bike)).map((z) => { const r = o[z.id] || BODY[z.id]; return [z.id, { ...r, label: r.label || z.label }]; }));
  if (o.num) out.num = o.num; // hand-placed race number (bike space, metres)
  if (o.badge) out.badge = o.badge; // stock lettering that stickers keep clear of
  return out;
}
