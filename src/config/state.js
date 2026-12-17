// Configuration state: normalisation, compact URL encoding (?cfg=…), saved builds (localStorage).
//
// cfg (runtime object):
//   { bike, paint:<colour-scheme index>, rims:<finish id>, tyres:<tyre id>, exhaust:<option id>, discs:<n|null>,
//     intake:<option id>, acc:{ handguards, skid, rack, tank, cowl: <choice id> } }
// Compact form (URL-safe, version-prefixed, indices into the per-bike option lists in base 36):
//   "1.<bike>.<paint>.<rims>.<tyres>.<exhaust>.<intake>.<acc…>[.<discs>]"     e.g. "1.3.0.2.1.b.0.01000.c"
//   <acc…> = one base-36 digit per accessory group in ACCESSORY_GROUPS order (groups the bike lacks are '0').
// Decoding is total: unknown / out-of-range fields fall back to the stock choice.
import { buildOptions, stockConfig, CONFIG_BIKES } from './options.js';
import { ACCESSORY_GROUPS } from './data/bikes.js';

export const CFG_VERSION = '1';
const b36 = (n) => Math.max(0, n | 0).toString(36);
const p36 = (s) => { const n = parseInt(s, 36); return Number.isFinite(n) ? n : -1; };

/** Fill / clamp a (partial) config against the bike's option lists. */
export function normalizeConfig(cfg, specs = null) {
  const bike = CONFIG_BIKES.includes(cfg?.bike) ? cfg.bike : CONFIG_BIKES[0];
  const o = buildOptions(bike, specs);
  const st = stockConfig(bike);
  const has = (list, id) => list.some((x) => x.id === id);
  const nPaint = o.paint.length;
  const out = {
    bike,
    paint: Number.isInteger(cfg?.paint) && cfg.paint >= 0 && cfg.paint < nPaint ? cfg.paint : 0,
    rims: has(o.rims, cfg?.rims) ? cfg.rims : st.rims,
    tyres: has(o.tyres, cfg?.tyres) ? cfg.tyres : st.tyres,
    exhaust: has(o.exhaust, cfg?.exhaust) ? cfg.exhaust : st.exhaust,
    discs: null,
    intake: has(o.intake, cfg?.intake) ? cfg.intake : st.intake,
    acc: {},
  };
  const ex = o.exhaust.find((x) => x.id === out.exhaust);
  const ec = ex?.visual?.endCap;
  if (ec?.type === 'disc-stack') {
    const d = Number.isFinite(+cfg?.discs) && cfg?.discs !== null ? +cfg.discs : ec.discs;
    out.discs = Math.max(ec.discsMin || 1, Math.min(ec.discsMax || 30, Math.round(d)));
  }
  for (const g of o.accessories) out.acc[g.id] = g.choices.some((c) => c.id === cfg?.acc?.[g.id]) ? cfg.acc[g.id] : st.acc[g.id];
  return out;
}

export function isStock(cfg) {
  const s = normalizeConfig(stockConfig(cfg.bike, { colorIndex: cfg.paint }));
  const n = normalizeConfig(cfg);
  return JSON.stringify({ ...n, paint: 0 }) === JSON.stringify({ ...s, paint: 0 });
}

export function encodeConfig(cfg) {
  const c = normalizeConfig(cfg);
  const o = buildOptions(c.bike);
  const idx = (list, id) => Math.max(0, list.findIndex((x) => x.id === id));
  const acc = ACCESSORY_GROUPS.map((g) => { const grp = o.accessories.find((a) => a.id === g.id); return grp ? b36(idx(grp.choices, c.acc[g.id])) : '0'; }).join('');
  const parts = [CFG_VERSION, b36(CONFIG_BIKES.indexOf(c.bike)), b36(c.paint), b36(idx(o.rims, c.rims)), b36(idx(o.tyres, c.tyres)),
    b36(idx(o.exhaust, c.exhaust)), b36(idx(o.intake, c.intake)), acc];
  if (c.discs != null) parts.push(b36(c.discs));
  return parts.join('.');
}

/** @returns {object|null} normalised config, or null if the string is not a cfg code */
export function decodeConfig(str) {
  if (typeof str !== 'string') return null;
  const f = str.trim().split('.');
  if (f[0] !== CFG_VERSION || f.length < 8) return null;
  const bike = CONFIG_BIKES[p36(f[1])];
  if (!bike) return null;
  const o = buildOptions(bike);
  const at = (list, s) => list[p36(s)]?.id;
  const acc = {};
  ACCESSORY_GROUPS.forEach((g, i) => { const grp = o.accessories.find((a) => a.id === g.id); if (grp) acc[g.id] = grp.choices[p36(f[7][i] || '0')]?.id; });
  return normalizeConfig({
    bike, paint: p36(f[2]), rims: at(o.rims, f[3]), tyres: at(o.tyres, f[4]), exhaust: at(o.exhaust, f[5]), intake: at(o.intake, f[6]),
    acc, discs: f[8] != null ? p36(f[8]) : null,
  });
}

// ── saved builds ─────────────────────────────────────────────────────────────
export const STORAGE_KEY = 'thumper.configurator.builds.v1';
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export function listBuilds() {
  try { const a = JSON.parse(store()?.getItem(STORAGE_KEY) || '[]'); return Array.isArray(a) ? a.filter((b) => b && typeof b.cfg === 'string') : []; } catch { return []; }
}
export function saveBuild(name, cfg) {
  const list = listBuilds().filter((b) => b.name !== name);
  const rec = { name: String(name || 'My build').slice(0, 60), cfg: encodeConfig(cfg), bike: cfg.bike, savedAt: new Date().toISOString() };
  list.unshift(rec);
  try { store()?.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 40))); } catch {}
  return rec;
}
export function deleteBuild(name) {
  const list = listBuilds().filter((b) => b.name !== name);
  try { store()?.setItem(STORAGE_KEY, JSON.stringify(list)); } catch {}
  return list;
}

/** Shareable URL for a config (keeps the current page + other params, replaces bike/color/cfg). */
export function shareUrl(cfg, href = globalThis.location?.href || 'http://localhost/') {
  const u = new URL(href);
  u.searchParams.set('bike', cfg.bike);
  if (cfg.paint) u.searchParams.set('color', String(cfg.paint)); else u.searchParams.delete('color');
  u.searchParams.set('cfg', encodeConfig(cfg));
  for (const k of ['shot', 'ui']) u.searchParams.delete(k);
  return u.toString();
}

// ── current build per bike (restored on the next visit / bike switch; the app passes opts.persist) ─────────────
export const LAST_KEY = 'thumper.configurator.last.v1';
/** @returns {object|null} the last build used on this bike (normalised), or null */
export function loadLast(bike) {
  try { const m = JSON.parse(store()?.getItem(LAST_KEY) || '{}'); const c = m && typeof m[bike] === 'string' ? decodeConfig(m[bike]) : null; return c && c.bike === bike ? c : null; } catch { return null; }
}
export function saveLast(cfg) {
  if (!cfg?.bike) return;
  try {
    const m = JSON.parse(store()?.getItem(LAST_KEY) || '{}') || {};
    if (isStock(cfg) && !cfg.paint) delete m[cfg.bike]; else m[cfg.bike] = encodeConfig(cfg);
    store()?.setItem(LAST_KEY, JSON.stringify(m));
  } catch {}
}
