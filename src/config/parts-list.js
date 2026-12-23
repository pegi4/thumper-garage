// Parts list (BOM) for a configuration.
//   Paint   → OEM colour parts of the chosen scheme from the parts catalogue: the scheme's `picks` (colour
//             alternatives at the same fiche ref) plus every catalogue item whose colour code is one of the
//             scheme's paint-slot codes (Honda *R134*, Yamaha -FH, Suzuki -019 suffixes). Deduplicated by part no.
//   Wheels / tyres / exhaust / intake / accessories → OEM part numbers (BIKE_DATA, verified against the catalogue)
//             or aftermarket brand + model + source.
import { CATALOG_BIKES, loadCatalog } from '../data/catalog/index.js';
import { resolveConfig } from './options.js';
import { t, tn } from '../ui/i18n.js';
import { ZONE_IDS, finishesFor, graphicOf, zonesOf } from './custom.js';

const schemeCache = new WeakMap();

function itemIndex(cat) {
  let ix = schemeCache.get(cat);
  if (ix) return ix;
  ix = { byId: new Map(), byCode: new Map(), codes: new Map() };
  for (const a of cat.assemblies) for (const it of a.items) {
    ix.byId.set(it.id, [a, it]);
    if (it.colourCode) { if (!ix.byCode.has(it.colourCode)) ix.byCode.set(it.colourCode, []); ix.byCode.get(it.colourCode).push([a, it]); }
  }
  for (const c of cat.colourCodes || []) ix.codes.set(c.code, c);
  schemeCache.set(cat, ix);
  return ix;
}

/** Human name of a colour code from the catalogue ("R-134 Fighting Red"). */
export function colourName(cat, code) {
  const c = itemIndex(cat).codes.get(code);
  return c ? `${code}${c.name ? ` ${c.name}` : ''}` : code;
}

/**
 * OEM colour parts of one catalogue scheme.
 * @returns {{scheme, label, codes:[{slot, code, name, hex, finish}], items:[{partNo, name, colourCode, colour, qty, assembly, ref, source}], note}}
 */
export function schemeParts(cat, schemeId) {
  const sc = (cat.schemes || []).find((s) => s.id === schemeId);
  if (!sc) return null;
  const ix = itemIndex(cat);
  const seen = new Set(), items = [];
  const push = (a, it, why) => {
    if (!it || !it.colourCode) return;
    const k = String(it.partNo).replace(/[^0-9A-Z]/gi, '').toUpperCase();
    if (seen.has(k)) return; seen.add(k);
    items.push({ partNo: it.partNo, name: it.oemName, colourCode: it.colourCode, colour: colourName(cat, it.colourCode), qty: it.qty ?? (it.qtyAR ? 'AR' : 1),
      assembly: `${a.ficheCode} ${a.title}`, ref: it.ref, source: `src/data/catalog/${cat.bike.id}.catalog.json · ${a.ficheCode} ref ${it.ref} (${why})` });
  };
  for (const itemId of Object.values(sc.picks || {})) { const hit = ix.byId.get(itemId); if (hit) push(hit[0], hit[1], 'scheme pick'); }
  const slotCodes = Object.values(sc.slots || {});
  for (const code of slotCodes) for (const [a, it] of ix.byCode.get(code) || []) push(a, it, `colour code ${code}`);
  const codes = Object.entries(sc.slots || {}).map(([slot, code]) => {
    const c = ix.codes.get(code) || {};
    return { slot, code, name: c.name || null, hex: c.approxHex || null, finish: c.finish || null, hexEstimated: c.hexSource?.tag === 'estimated' };
  });
  items.sort((x, y) => x.assembly.localeCompare(y.assembly) || String(x.ref).localeCompare(String(y.ref), undefined, { numeric: true }));
  return { scheme: sc.id, label: sc.label, confidence: sc.confidence || null, codes, items,
    note: items.length ? null : 'No per-part colour allocation for this scheme in the transcribed catalogue (slot colours only).' };
}

/**
 * Full parts list for a configuration.
 * @param {object} cfg normalised config
 * @param {{specs?:object, catalog?:object}} [o] pass a catalogue to avoid loading it
 * @returns {Promise<{sections:Array<{id,label,lines:Array}>, scheme:object|null}>}
 */
export async function buildPartsList(cfg, o = {}) {
  const R = resolveConfig(cfg, o.specs);
  const D = R.options.data;
  let cat = o.catalog || null;
  if (!cat && CATALOG_BIKES.includes(cfg.bike)) { try { cat = await loadCatalog(cfg.bike); } catch (e) { cat = null; } }
  const sections = [];
  const oem = (p, extra = {}) => ({ kind: 'oem', partNo: p.partNo, name: p.name, qty: p.qty ?? 1, source: p.src || p.source, ...extra });
  const aft = (brand, model, extra = {}) => ({ kind: 'aftermarket', brand, name: model, qty: 1, ...extra });

  // paint: a custom job first, then the factory parts underneath
  const paintLines = [], custom = R.custom, zones = custom && zonesOf(cfg.bike);
  if (custom) {
    for (const z of ZONE_IDS) if (custom[z] && zones[z]) paintLines.push({ kind: 'custom', name: t(zones[z].label), qty: 1, colour: `#${custom[z].c}${z === 'b' ? '' : `, ${t(finishesFor(z)[custom[z].f].label).toLowerCase()}`}` });
    if (custom.g) paintLines.push({ kind: 'custom', name: `${t('Graphics')}: ${t(graphicOf(custom.g.id).label)}`, qty: 1, colour: graphicOf(custom.g.id).colours ? [custom.g.c, custom.g.d].filter(Boolean).map((c) => `#${c}`).join(` ${t('and')} `) : null });
    if (custom.n) paintLines.push({ kind: 'custom', name: `${t('Race number')} ${custom.n}`, qty: 2 });
    if (custom.r) paintLines.push({ kind: 'custom', name: `${t('Plate text')} ${custom.r}`, qty: 1 });
  }
  const painted = await D.partsByPaint?.(R.paint.index);
  let scheme = null;
  if (painted) {
    for (const panel of painted.panels) paintLines.push(oem(panel, { colour: t(R.paint.label) }));
  } else if (R.paint.oemScheme && cat) {
    scheme = schemeParts(cat, R.paint.oemScheme);
    if (scheme) for (const it of scheme.items) paintLines.push({ kind: 'oem', partNo: it.partNo, name: it.name, colour: it.colour, qty: it.qty, source: it.source });
  }
  sections.push({ id: 'paint', label: t(custom ? 'Paint — custom over {colour}' : 'Paint — {colour}', { colour: t(R.paint.label) }), lines: paintLines,
    note: D.paintTitle ? t(R.paint.note) : !R.paint.oemScheme ? t('No OEM scheme in the transcribed catalogues for this colour scheme ({note}).', { note: R.paint.note ? t(R.paint.note) : '—' })
      : !cat ? t('Parts catalogue not available.') : scheme?.note ? t(scheme.note) : R.paint.match !== 'exact' ? `${t('Closest OEM scheme')}:` : null,
    ...(cat && R.paint.oemScheme && !D.paintTitle && !scheme?.note && R.paint.match !== 'exact' && scheme?.label ? { cite: scheme.label } : {}) }); // the catalogue's own words

  // wheels
  const wl = [];
  if (D.rims.finishes) {
    for (const [index, rim] of [D.rims.front, D.rims.rear].entries()) {
      const partNo = painted?.wheels?.[index] ?? R.paint.wheelNumbers[index];
      const colour = R.rimFinish.id === 'oem'
        ? painted?.wheelColour ?? t(R.paint.rimLabel ?? R.rimFinish.label) : t(R.rimFinish.label);
      wl.push(partNo && R.rimFinish.id === 'oem'
        ? oem(rim, { partNo, colour })
        : { kind: 'fitment', name: t(rim.name), qty: 1, source: rim.src, colour });
    }
  } else if (R.rimFinish.id === 'oem') {
    wl.push(...[D.rims.front, D.rims.rear].map((rim) => oem({ ...rim, qty: 1 }, { colour: t('OEM finish') })));
  } else {
    for (const rim of [D.rims.front, D.rims.rear]) wl.push(aft(t('Generic'), t('Aluminium rim {size}, {n} holes, {finish}', { size: t(rim.size), n: rim.holes, finish: t(R.rimFinish.label).toLowerCase() }), { replaces: rim.partNo, source: R.rimFinish.provenance }));
  }
  const T = R.tyre, W = R.accessories.wheels;
  if (W && !W.stock) wl.length = 0; // the 17-inch set replaces rims and tyres
  if (W && !W.stock) for (const [name, w] of [['Front spoked wheel 17 × {rim} on the stock hub, road tyre {tyre}', W.front], ['Rear spoked wheel 17 × {rim} on the stock hub, road tyre {tyre}', W.rear]]) wl.push(aft(t('Generic'), t(name, { rim: w.rim, tyre: w.tyre }), { colour: t(R.rimFinish.id === 'oem' ? 'Black' : R.rimFinish.label), source: W.source }));
  else  if (T.id === 'oem' && !T.frontPartNo && !T.rearPartNo) {
    wl.push({ kind: 'fitment', name: `${t('Front tyre')} ${T.front}`, qty: 1, source: T.src },
      { kind: 'fitment', name: `${t('Rear tyre')} ${T.rear}`, qty: 1, source: T.src });
  } else if (T.id === 'oem') {
    wl.push(oem({ partNo: T.frontPartNo, name: `TIRE, FRONT ${T.front}`, src: T.src }), oem({ partNo: T.rearPartNo, name: `TIRE, REAR ${T.rear}`, src: T.src }));
  } else {
    for (const [end, size, replaces] of [['front', T.front, D.tyres.oem.frontPartNo], ['rear', T.rear, D.tyres.oem.rearPartNo]]) wl.push(aft(T.generic ? t('Generic') : t(T.brand), `${t(T.generic ? `${T.brand} tyre` : T.model)} ${t(end)} ${size}`, { note: t(T.category), source: T.source, replaces }));
  }
  sections.push({ id: 'wheels', label: t('Wheels & tyres'), lines: wl });

  // exhaust
  const ex = R.exhaust, el = [];
  if (ex.visual.kind === 'insert') {
    el.push({ kind: 'modification', name: t(ex.name), note: t(D.insertNote), source: D.stockExhaustParts[0].src });
  } else if (ex.kind === 'stock' || ex.kind === 'stock-variant') {
    for (const p of D.stockExhaustVariants?.[ex.id] || D.stockExhaustParts) el.push(oem(p, { note: ex.kind === 'stock-variant' ? t(ex.name) : null }));
  } else if (ex.virtual) {
    el.push({ kind: 'virtual', brand: ex.brand && t(ex.brand), name: t(ex.name), qty: '—', note: t('Virtual reference for the sound simulation — not a real product.'), source: ex.provenance });
  } else {
    el.push(aft(t(ex.brand), ex.model, { product: true, note: [t(ex.kind), ex.status && t(ex.status), R.exhaust.knobs?.discs && tn(R.exhaust.knobs.discs, 'disc')].filter(Boolean).join(' · '), source: ex.urls?.[0] || ex.provenance, replaces: D.stockExhaustParts.map((p) => p.partNo).join(', ') }));
  }
  const referenceNote = ex.kind === 'stock' ? R.paint.exhaustNote : null;
  sections.push({ id: 'exhaust', label: t('Exhaust'), lines: el,
    note: [referenceNote, ex.visual.label].filter(Boolean).map((x) => t(x)).join(' ') });

  // intake
  const it = R.intake, il = [];
  if (it) {
    if (/stock/.test(it.id)) for (const p of D.stockIntakeParts) il.push(p.partNo ? oem(p) : { kind: 'fitment', name: t(p.name), qty: 1, source: p.src });
    else if (/pod/.test(it.id)) il.push(aft(t('Generic'), t('Pod (cone) filter sized to the carburettor mouth'), { note: `${t(it.name)}${it.jetting ? ` · ${t('Jetting')}: ${t(it.jetting === 'stock' ? 'as stock' : it.jetting)}` : ''}`, source: it.provenance, replaces: D.stockIntakeParts[0]?.partNo }));
    else il.push({ kind: 'modification', name: t(it.name), qty: '—', note: it.jetting ? `${t('Jetting')}: ${t(it.jetting === 'stock' ? 'as stock' : it.jetting)}` : t('modification of the stock airbox'), source: it.provenance });
  }
  sections.push({ id: 'intake', label: t('Intake'), lines: il });

  // accessories
  const al = [];
  for (const g of R.options.accessories) {
    const c = R.accessories[g.id];
    if (!c) continue;
    if (c.oem) for (const p of c.parts || []) al.push(oem(p, { note: `${t(g.label)}: ${t(c.label)}` }));
    else if (g.id === 'wheels') continue; // listed with the wheels
    else if (c.generic && /-off$/.test(c.visual) || c.kind === 'none') al.push({ kind: 'modification', name: `${t(g.label)}: ${t(c.label).toLowerCase()}`, qty: '—' });
    else if (c.generic) al.push(aft(t('Generic'), t(c.label), { qty: ['left', 'right'].every((s) => (c.sides || ['left', 'right']).includes(s)) && /mirrors|grips|levers|signals|guards|lights|stickers/.test(g.id) && !/yellow$|grille/.test(c.id) ? t('set') : 1, note: t(g.label), source: c.source }));
    else if (!c.stock && c.visual !== 'hide') al.push(aft(t(c.brand), t(c.model), { note: `${t(g.label)}: ${t(c.label)}`, source: c.source }));
    if (c.note) al.push({ kind: 'note', name: t(c.note), qty: '—' });
  }
  sections.push({ id: 'accessories', label: t('Accessories'), lines: al });
  return { sections, scheme };
}

/** Plain-text export of a parts list (for copy / download). */
export function partsListText(list, title = 'Thumper Garage build') {
  const out = [title, ''];
  for (const s of list.sections) {
    out.push(`## ${s.label}`);
    if (s.note) out.push(`  (${s.note}${s.cite ? ` ${s.cite}` : ''})`);
    for (const l of s.lines) out.push(`  ${l.kind === 'oem' ? l.partNo.padEnd(18) : (l.brand || t(l.kind)).padEnd(18)}  ${l.qty ?? ''}×  ${l.name}${l.colour ? ` — ${l.colour}` : ''}${l.note ? ` — ${l.note}` : ''}`);
    out.push('');
  }
  return out.join('\n');
}
