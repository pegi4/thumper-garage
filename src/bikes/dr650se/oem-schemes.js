// DR650SE OEM build: OEM colour schemes 1996 -> current (MODELING-PLAN 5.2 step 16, checks V1-V4).
// One glTF KHR_materials_variants entry per catalogue ColourScheme (src/data/catalog/dr650se.catalog.json "schemes",
// gltfVariant = scheme id). The asset pipeline (tools/asset-pipeline/blender/dr650se.py) maps per scheme: bodywork
// panels + decals (2021 catalogue picks; per-period part allocation from the K6 / K7-L0 / M0 catalogues, brochures and
// the Suzuki 2027 CGI; slot paint_body otherwise), frame (paint_frame / period catalogue), knuckle covers, the
// 2004-2006 rear shock spring. The GLB scene extras "bodyVariants" carry the per-node allocation rows (code,
// confidence, how) shown in the part info.
//
// This module: the scheme state on the model (model.userData.schemes) + a small selector next to the "OEM build"
// toggle in the garage top bar (shown only while the OEM DR650SE is on stage). ?scheme=<id> picks one at load,
// the last choice is remembered (localStorage).

const KEY = 'tg.dr650se.oemScheme';

function parse(v) {
  if (v == null) return null;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return null; }
}

const CONF = { oem: 'catalogue pick', 'oem-catalogue': 'period catalogue', photo: 'brochure / CGI photo', inferred: 'inferred', hidden: 'no artwork for this period', default: 'default' };

/** Short label for a scheme: "2027 · GY8 Champion Yellow No.2 / Solid Black". */
export function schemeLabel(s, codes) {
  const yrs = s.variantFilter?.years || [];
  const y = yrs.length > 1 ? `${yrs[0]}–${String(yrs[yrs.length - 1]).slice(2)}` : String(yrs[0] ?? '');
  const code = s.slots?.paint_body || '';
  const name = codes.get(code)?.name || '';
  const nm = name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\bSLD\.\s*/i, 'Solid ').trim();
  return `${y} · ${code.replace(/^S-/, '')} ${nm}`.trim();
}

/**
 * @param {import('../../core/bike-model.js').BikeModel} b
 * @param {{ names: string[], select: (n: string|null) => boolean, current: string|null }} ctl  loader materialVariants()
 * @param {object} catalog  dr650se catalogue JSON
 * @param {object} sceneExtras  gltf.scene.userData (bodyVariants rows)
 */
export function attachSchemes(b, ctl, catalog, sceneExtras) {
  const codes = new Map((catalog?.colourCodes || []).map((c) => [c.code, c]));
  const schemes = (catalog?.schemes || []).filter((s) => ctl.names.includes(s.gltfVariant));
  const rows = parse(sceneExtras?.bodyVariants) || [];
  const byNode = new Map();
  for (const r of rows) {
    if (!byNode.has(r.node)) byNode.set(r.node, new Map());
    byNode.get(r.node).set(r.variant, r);
  }
  const frameBy = parse(b.partById.get('frame')?.object?.userData?.paintByScheme) || {};
  const base = new Map();     // part id -> original info.partNo / oemName
  const def = catalog?.variants?.find((v) => v.id === catalog?.bike?.defaultVariant)?.defaultScheme || schemes[0]?.id || null;

  function infoFor(id, variant) {
    const r = byNode.get(id)?.get(variant);
    if (r) {
      const c = r.code ? codes.get(r.code) : null;
      return `${r.code ? `${r.code.replace(/^S-/, '')} ${c?.name || ''}`.trim() : 'default colour'} · ${CONF[r.confidence] || r.confidence}${r.how ? ` (${r.how})` : ''}`;
    }
    if (id === 'frame' && frameBy[variant]) {
      const c = codes.get(frameBy[variant]);
      return `${frameBy[variant].replace(/^S-/, '')} ${c?.name || ''}`.trim();
    }
    return null;
  }

  const state = {
    list: schemes.map((s) => ({ id: s.id, label: schemeLabel(s, codes), title: s.label, confidence: s.confidence, years: s.variantFilter?.years || [] })),
    current: null,
    default: def,
    /** Switch to scheme `id` (null = the GLB's base materials). Returns true when applied. */
    select(id) {
      const s = id == null ? null : schemes.find((x) => x.id === id || x.gltfVariant === id);
      if (id != null && !s) return false;
      ctl.select(s ? s.gltfVariant : null);
      state.current = s ? s.id : null;
      // part info: scheme colour rows; 2021 catalogue picks also give the coloured part number
      const items = new Map();
      for (const a of catalog?.assemblies || []) for (const it of a.items || []) items.set(it.id, it);
      for (const id2 of new Set([...byNode.keys(), 'frame'])) {
        const p = b.partById.get(id2);
        if (!p) continue;
        if (!base.has(id2)) base.set(id2, { partNo: p.info.partNo, oemName: p.info.oemName, item: p.info.item });
        const o = base.get(id2);
        const txt = s ? infoFor(id2, s.gltfVariant) : null;
        p.info.colour = txt ? `${s.id}: ${txt}` : undefined;
        const r = s ? byNode.get(id2)?.get(s.gltfVariant) : null;
        const pick = r?.how?.startsWith('pick ') ? items.get(r.how.slice(5)) : null;
        // a coloured part outside the catalogue's years (no pick): the GLB's colour-suffixed number (e.g. the 2021
        // black tank 49100-32E60-019) would name the wrong colour on a 2027 yellow tank -> base number only
        const it0 = items.get(o.item);
        const coloured = !!(r || (id2 === 'frame' && s && frameBy[s.gltfVariant]));
        const yrs = s?.variantFilter?.years || [];
        const listed = !s || !yrs.length || yrs.some((y) => (it0?.applicability?.years || []).includes(y));
        p.info.partNo = pick?.partNo || (coloured && !listed && it0?.colourSuffix && it0?.partNoBase
          ? `${it0.partNoBase} (colour suffix for ${s.id} not in the catalogue)` : o.partNo);
        p.info.oemName = pick?.oemName || o.oemName;
      }
      try { globalThis.localStorage?.setItem(KEY, state.current || ''); } catch { /* private mode */ }
      const v = globalThis.window?.__app?.viewer;
      v?.requestShadowUpdate?.(); v?.invalidate?.();
      return true;
    },
  };
  b.userData.schemes = state;
  // initial scheme: ?scheme=<id> > remembered > catalogue default (2021 M1 white)
  let want = null;
  try { want = new URLSearchParams(globalThis.location?.search || '').get('scheme'); } catch { /* no location */ }
  if (!want) try { want = globalThis.localStorage?.getItem(KEY) || null; } catch { /* private mode */ }
  if (!want || !state.select(want)) state.select(def);
  return state;
}

let selToken = 0;
/** Garage selector next to #oem-toggle (DOM only when the app's top bar exists). */
export function schemeSelector(model) {
  const doc = globalThis.document;
  const st = model?.userData?.schemes;
  if (!doc?.getElementById || !doc.getElementById('topbar')) return;
  let sel = doc.getElementById('oem-scheme');
  if (!st) { if (sel) sel.classList.remove('show'); return; }
  if (!doc.getElementById('oem-scheme-style')) {
    const css = doc.createElement('style');
    css.id = 'oem-scheme-style';
    css.textContent = `.oem-scheme{display:none;margin-left:6px;max-width:230px;padding:3px 6px;border-radius:12px;
      border:1px solid rgba(255,255,255,.16);background:rgba(20,22,26,.85);color:inherit;font:inherit;font-size:12px;cursor:pointer}
      .oem-scheme.show{display:inline-block}.oem-scheme:hover{border-color:rgba(255,255,255,.45)}
      #app:not([data-mode=garage]) .oem-scheme{display:none}`;
    doc.head.appendChild(css);
  }
  if (!sel) {
    sel = doc.createElement('select');
    sel.id = 'oem-scheme';
    sel.className = 'oem-scheme';
    sel.title = 'OEM colour scheme (catalogue / brochure colour codes, 1996 – current)';
    const anchor = doc.getElementById('oem-toggle');
    if (anchor?.parentNode) anchor.parentNode.insertBefore(sel, anchor.nextSibling);
    else doc.getElementById('topbar').appendChild(sel);
  }
  sel.innerHTML = '';
  for (const s of st.list) {
    const o = doc.createElement('option');
    o.value = s.id;
    o.textContent = s.label;
    o.title = s.title;
    sel.appendChild(o);
  }
  sel.value = st.current || st.default || '';
  sel.onchange = () => { st.select(sel.value); sel.blur(); };
  const token = ++selToken;
  sel.classList.add('show');
  model.root.addEventListener('removed', () => { if (token === selToken) sel.classList.remove('show'); });
  model.root.addEventListener('added', () => { if (token === selToken) sel.classList.add('show'); });
}
