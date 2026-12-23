// Per-bike option sets for the configurator, assembled from real data:
//   paint ........ specs.colors[] (what the 3D model renders) ↔ catalogue OEM schemes (BIKE_DATA.paintMap)
//   rims ......... OEM rim (catalogue part no., size) + generic anodised finishes
//   tyres ........ OEM fitment (catalogue) + MX / 50-50 / 80-20 alternatives with real ISO sizes
//   exhaust ...... src/audio/exhausts.js exhaustOptions() (research/sounds/EXHAUSTS.json) — visual + sound
//   intake ....... src/audio/exhausts.js intakeOptions() — sound only
//   accessories .. BIKE_DATA.accessories (OEM catalogue entries + named aftermarket products), then data/shop.js
//                  (generic custom-shop parts fitted by shop-fit.js)
import { exhaustOptions, intakeOptions } from '../audio/exhausts.js';
import { exhaustVisualSpec } from '../core/aftermarket/visual.js';
import { SHOP, SHOP_TYRES } from './data/shop.js';
import { BIKE_DATA, ACCESSORY_GROUPS, RIM_FINISHES } from './data/bikes.js';

export const CONFIG_BIKES = Object.keys(BIKE_DATA);

const cache = new Map();

/** @returns {{bike, paint, rims, tyres, exhaust, intake, accessories, data}} */
export function buildOptions(bikeId, specs = null) {
  const key = `${bikeId}:${specs ? specs.colors?.length : 'x'}`;
  if (cache.has(key)) return cache.get(key);
  const D = BIKE_DATA[bikeId];
  if (!D) return null;
  const colors = Array.isArray(specs?.colors) && specs.colors.length ? specs.colors : D.colors || D.paintMap.map((m, i) => ({ name: `Scheme ${i + 1}` }));
  const paint = colors.map((c, i) => {
    const m = D.paintMap[i] || { scheme: null, match: 'none', note: '' };
    // A null key marks a custom finish without a corresponding OEM wheel.
    const rimKey = m.rimKey === undefined ? 'partNo' : m.rimKey;
    return { id: `c${i}`, index: i, label: c.name || `Scheme ${i + 1}`, swatch: [c.primary, c.secondary, c.frame || c.accent].filter(Boolean), rimsHex: c.rims || null,
      oemScheme: m.scheme, match: m.match, note: m.note, badge: m.badge ?? D.paintBadge,
      photo: !!m.photo, exhaustNote: m.exhaustNote, rimLabel: m.rimLabel,
      wheelNumbers: [D.rims.front, D.rims.rear].map(rim => rimKey ? rim[rimKey] : null),
      provenance: `src/data/specs.js colors[${i}]${m.scheme ? ` ↔ catalogue scheme ${m.scheme} (${m.match})` : ''}` };
  });
  const rims = (D.rims.finishes || RIM_FINISHES).map((f) => ({ ...f, front: D.rims.front, rear: D.rims.rear,
    provenance: f.id === 'oem' ? `${D.rims.front.src}; ${D.rims.rear.src}` : D.rims.note || 'generic aftermarket anodised aluminium rims in the OEM size and hole count' }));
  const T = D.tyres;
  const tyres = [
    { id: 'oem', label: `OEM — ${T.oem.front} / ${T.oem.rear}`, category: 'OEM fitment', ...T.oem, provenance: T.oem.src },
    ...[...T.alternatives, ...(SHOP_TYRES[bikeId] || [])].map((a) => ({ ...a, label: a.generic ? `${a.brand} — ${a.front} / ${a.rear}` : `${a.brand} ${a.model} — ${a.front} / ${a.rear}`, provenance: a.source })),
  ];
  const silencers = bikeId === 'nx650' ? 2 : 1;
  const exhaust = exhaustOptions(bikeId).map((o) => ({ ...o, visual: D.exhaustVisual?.(o) || exhaustVisualSpec(o, { bikeSilencers: silencers }) }));
  // Keep the garage model's stock pipe first without changing the order of
  // previous share codes or the standalone Engine Lab's earlier reference.
  if (D.defaultExhaustId) {
    const stock = exhaust.findIndex(o => o.id === D.defaultExhaustId);
    if (stock > 0) exhaust.unshift(...exhaust.splice(stock, 1));
  }
  const intake = intakeOptions(bikeId).map((o) => ({ ...o, label: o.name }));
  const lists = { ...SHOP[bikeId], ...D.accessories };
  const accessories = ACCESSORY_GROUPS.filter((g) => lists[g.id]?.length).map((g) => ({ ...g, choices: lists[g.id].map((c) => ({ ...c })) }));
  const out = { bike: bikeId, paint, rims, tyres, exhaust, intake, accessories, data: D };
  cache.set(key, out);
  return out;
}

/** The stock configuration of a bike. */
export function stockConfig(bikeId, { colorIndex = 0 } = {}) {
  const o = buildOptions(bikeId);
  return {
    bike: bikeId, paint: colorIndex, rims: 'oem', tyres: 'oem',
    exhaust: o?.exhaust[0]?.id || `${bikeId}-stock`, discs: null,
    intake: o?.intake[0]?.id || null,
    acc: Object.fromEntries((o?.accessories || []).map((g) => [g.id, g.choices.find((c) => c.stock)?.id || g.choices[0].id])),
  };
}

/** Resolve a config object to the option records (what slots.applyConfig needs). */
export function resolveConfig(cfg, specs = null) {
  const o = buildOptions(cfg.bike, specs);
  if (!o) return null;
  let exhaust = o.exhaust.find((x) => x.id === cfg.exhaust) || o.exhaust[0];
  if (exhaust?.visual?.endCap?.type === 'disc-stack' && cfg.discs != null) {
    exhaust = { ...exhaust, knobs: { ...exhaust.knobs, discs: cfg.discs }, visual: { ...exhaust.visual, endCap: { ...exhaust.visual.endCap, discs: cfg.discs } } };
  }
  const accessories = {};
  for (const g of o.accessories) accessories[g.id] = g.choices.find((c) => c.id === cfg.acc?.[g.id]) || g.choices.find((c) => c.stock) || g.choices[0];
  return {
    paint: o.paint[cfg.paint] || o.paint[0],
    rimFinish: o.rims.find((r) => r.id === cfg.rims) || o.rims[0],
    tyre: o.tyres.find((t) => t.id === cfg.tyres) || o.tyres[0],
    custom: cfg.custom || null,
    exhaust, intake: o.intake.find((i) => i.id === cfg.intake) || o.intake[0] || null,
    accessories, rimSizes: { front: o.data.rims.front.size, rear: o.data.rims.rear.size }, options: o,
  };
}
