// Parts list (BOM) for a configuration.
//   Paint   → OEM colour parts of the chosen scheme from the parts catalogue: the scheme's `picks` (colour
//             alternatives at the same fiche ref) plus every catalogue item whose colour code is one of the
//             scheme's paint-slot codes (Honda *R134*, Yamaha -FH, Suzuki -019 suffixes). Deduplicated by part no.
//   Wheels / tyres / exhaust / intake / accessories → OEM part numbers (BIKE_DATA, verified against the catalogue)
//             or aftermarket brand + model + source.
import { CATALOG_BIKES, loadCatalog } from '../data/catalog/index.js';
import { resolveConfig } from './options.js';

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

  // paint
  const paintLines = [];
  const painted = await D.partsByPaint?.(R.paint.index);
  let scheme = null;
  if (painted) {
    for (const panel of painted.panels) paintLines.push(oem(panel, { colour: R.paint.label }));
  } else if (R.paint.oemScheme && cat) {
    scheme = schemeParts(cat, R.paint.oemScheme);
    if (scheme) for (const it of scheme.items) paintLines.push({ kind: 'oem', partNo: it.partNo, name: it.name, colour: it.colour, qty: it.qty, source: it.source });
  }
  sections.push({ id: 'paint', label: `Paint — ${R.paint.label}`, lines: paintLines,
    note: D.paintTitle ? R.paint.note : !R.paint.oemScheme ? `No OEM scheme in the transcribed catalogues for this colour scheme (${R.paint.note || 'n/a'}).`
      : !cat ? 'Parts catalogue not available.' : scheme?.note || (R.paint.match !== 'exact' ? `Closest OEM scheme: ${scheme?.label}` : null) });

  // wheels
  const wl = [];
  if (D.rims.finishes) {
    for (const [index, rim] of [D.rims.front, D.rims.rear].entries()) {
      const partNo = painted?.wheels?.[index] ?? R.paint.wheelNumbers[index];
      const colour = R.rimFinish.id === 'oem'
        ? painted?.wheelColour ?? R.paint.rimLabel ?? R.rimFinish.label : R.rimFinish.label;
      wl.push(partNo && R.rimFinish.id === 'oem'
        ? oem(rim, { partNo, colour })
        : { kind: 'fitment', name: rim.name, qty: 1, source: rim.src, colour });
    }
  } else if (R.rimFinish.id === 'oem') {
    wl.push(oem({ ...D.rims.front, qty: 1 }, { colour: 'OEM finish' }), oem({ ...D.rims.rear, qty: 1 }, { colour: 'OEM finish' }));
  } else {
    wl.push(aft('Generic', `Aluminium rim ${D.rims.front.size}, ${D.rims.front.holes} holes, ${R.rimFinish.label.toLowerCase()}`, { replaces: D.rims.front.partNo, source: R.rimFinish.provenance }));
    wl.push(aft('Generic', `Aluminium rim ${D.rims.rear.size}, ${D.rims.rear.holes} holes, ${R.rimFinish.label.toLowerCase()}`, { replaces: D.rims.rear.partNo, source: R.rimFinish.provenance }));
  }
  const T = R.tyre;
  if (T.id === 'oem' && !T.frontPartNo && !T.rearPartNo) {
    wl.push({ kind: 'fitment', name: 'Front tyre ' + T.front, qty: 1, source: T.src },
      { kind: 'fitment', name: 'Rear tyre ' + T.rear, qty: 1, source: T.src });
  } else if (T.id === 'oem') {
    wl.push(oem({ partNo: T.frontPartNo, name: `TIRE, FRONT ${T.front}`, src: T.src }), oem({ partNo: T.rearPartNo, name: `TIRE, REAR ${T.rear}`, src: T.src }));
  } else {
    wl.push(aft(T.brand, `${T.model} front ${T.front}`, { note: T.category, source: T.source, replaces: D.tyres.oem.frontPartNo }));
    wl.push(aft(T.brand, `${T.model} rear ${T.rear}`, { note: T.category, source: T.source, replaces: D.tyres.oem.rearPartNo }));
  }
  sections.push({ id: 'wheels', label: 'Wheels & tyres', lines: wl });

  // exhaust
  const ex = R.exhaust, el = [];
  if (ex.visual.kind === 'insert') {
    el.push({ kind: 'modification', name: ex.name, note: D.insertNote, source: D.stockExhaustParts[0].src });
  } else if (ex.kind === 'stock' || ex.kind === 'stock-variant') {
    for (const p of D.stockExhaustVariants?.[ex.id] || D.stockExhaustParts) el.push(oem(p, { note: ex.kind === 'stock-variant' ? ex.name : null }));
  } else if (ex.virtual) {
    el.push({ kind: 'virtual', brand: ex.brand, name: ex.name, qty: '—', note: 'Virtual reference for the sound simulation — not a real product.', source: ex.provenance });
  } else {
    el.push(aft(ex.brand, ex.model, { note: `${ex.kind}${ex.status ? ` · ${ex.status}` : ''}${R.exhaust.knobs?.discs ? ` · ${R.exhaust.knobs.discs} discs` : ''}`, source: ex.urls?.[0] || ex.provenance, replaces: D.stockExhaustParts.map((p) => p.partNo).join(', ') }));
  }
  const referenceNote = ex.kind === 'stock' ? R.paint.exhaustNote : null;
  sections.push({ id: 'exhaust', label: 'Exhaust', lines: el,
    note: [referenceNote, ex.visual.label].filter(Boolean).join(' ') });

  // intake
  const it = R.intake, il = [];
  if (it) {
    if (/stock/.test(it.id)) for (const p of D.stockIntakeParts) il.push(p.partNo ? oem(p) : { kind: 'fitment', name: p.name, qty: 1, source: p.src });
    else if (/pod/.test(it.id)) il.push(aft('Generic', 'Pod (cone) filter sized to the carburettor mouth', { note: `${it.name}${it.jetting ? ` · jetting: ${it.jetting}` : ''}`, source: it.provenance, replaces: D.stockIntakeParts[0]?.partNo }));
    else il.push({ kind: 'modification', name: it.name, qty: '—', note: it.jetting ? `jetting: ${it.jetting}` : 'modification of the stock airbox', source: it.provenance });
  }
  sections.push({ id: 'intake', label: 'Intake', lines: il });

  // accessories
  const al = [];
  for (const g of R.options.accessories) {
    const c = R.accessories[g.id];
    if (!c) continue;
    if (c.oem) for (const p of c.parts || []) al.push(oem(p, { note: `${g.label}: ${c.label}` }));
    else if (!c.stock && c.visual !== 'hide') al.push(aft(c.brand, c.model, { note: `${g.label}: ${c.label}`, source: c.source }));
    if (c.note) al.push({ kind: 'note', name: c.note, qty: '—' });
  }
  sections.push({ id: 'accessories', label: 'Accessories', lines: al });
  return { sections, scheme };
}

/** Plain-text export of a parts list (for copy / download). */
export function partsListText(list, title = 'Thumper Garage build') {
  const out = [title, ''];
  for (const s of list.sections) {
    out.push(`## ${s.label}`);
    if (s.note) out.push(`  (${s.note})`);
    for (const l of s.lines) out.push(`  ${l.kind === 'oem' ? l.partNo.padEnd(18) : (l.brand || l.kind).padEnd(18)}  ${l.qty ?? ''}×  ${l.name}${l.colour ? ` — ${l.colour}` : ''}${l.note ? ` — ${l.note}` : ''}`);
    out.push('');
  }
  return out.join('\n');
}
