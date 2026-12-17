// ─────────────────────────────────────────────────────────────────────────────
// Exhaust option (src/audio/exhausts.js exhaustOptions()) → VISUAL spec for the parametric generator.
//
// Dimensions come from the option's geometry block (research/sounds/EXHAUSTS.json: header OD, canister
// length/OD, minor axis, outlet, core, discs, silencers, bomb chamber). EXHAUSTS.json has no explicit
// "shape"/"finish" field, so those are DERIVED from the maker's model/material text with the keyword rules
// below; every derived field is listed in `derived` so the UI can show it as such.
// No real logos are drawn: the badge is the brand name as plain text in a neutral font. Virtual (non-real)
// references carry a BLANK engraved plate on the can (badge.text = '', badge.blank = true): the "virtual"
// marking lives in the UI only (option list badge, parts list), never on the 3D model.
// ─────────────────────────────────────────────────────────────────────────────

const lc = (s) => String(s || '').toLowerCase();
const mm = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v / 1000 : d);

/** @returns {{kind, silencers, canister:{length, od, minor, shape, taper, material}, endCap:{type, discs, sparkArrestor, outletD},
 *   header:{od, material, bomb}, badge:{text, plate, blank}, virtual, derived:string[]}} */
export function exhaustVisualSpec(opt, { bikeSilencers = 1 } = {}) {
  const g = opt?.geometry || {};
  const kind = !opt ? 'stock'
    : opt.kind === 'stock' || opt.kind === 'stock-variant' ? 'stock'
      : opt.kind === 'virtual' && !g.core ? 'straight'
        : opt.kind === 'full-system' ? 'full'
          : opt.kind === 'header' ? 'header' : 'slipon';
  const text = lc(`${opt?.brand} ${opt?.model} ${opt?.materials} ${opt?.name}`);
  const mat = lc(opt?.materials);
  const derived = [];

  // ── shape ──
  let shape = 'round', taper = 0;
  if (/reverse-cone|megaphone/.test(text)) { shape = 'round'; taper = -0.35; }
  else if (g.canister_minor_mm || /\boval|elliptical|x-oval|trioval|big gun/.test(text)) shape = 'oval';
  else if (/akrapovi|hexagon|\bhex\b|diamond|x3/.test(text)) shape = 'hex';
  if (/gpr/.test(text) && !/trioval/.test(text)) taper = Math.max(taper, 0.12); // GPR Furore: conical body
  derived.push('shape', 'taper');

  // ── body material ──
  let material = 'alu-silver';
  if (/titanium|\bti\b/.test(mat) || /titanium/.test(lc(opt?.model))) material = 'titanium';
  else if (/carbon (sleeve|body|fibre|fiber)/.test(mat)) material = 'carbon';
  else if (/black|nero|hard-anodised|hard anodised/.test(mat) && !/black end cap/.test(mat)) material = 'alu-black';
  else if (/gold/.test(mat)) material = 'alu-gold';
  else if (/chrom/.test(mat)) material = 'chrome';
  else if (/stainless/.test(mat) && !/alumin|aluminum/.test(mat)) material = /brushed|satin/.test(mat) ? 'stainless-brushed' : 'stainless-polished';
  else if (/brushed/.test(mat)) material = 'alu-brushed';
  derived.push('material');

  // ── end cap ──
  const discStack = g.core === 'disc-stack';
  let cap = 'cone';
  if (discStack) cap = 'disc-stack';
  else if (/carbon end.?cap|carbon cap|carbon end/.test(mat)) cap = 'carbon';
  else if (/cnc|avional|billet/.test(mat)) cap = 'cnc';
  else if (/aluminium .*end cap|end cap.*alumin/.test(mat)) cap = 'cast';
  derived.push('endCap.type');
  const sparkArrestor = /spark|usfs|q4|powercore|arrest/.test(text);

  const silencers = Math.max(1, +g.silencers || (opt?.kind === 'stock' ? bikeSilencers : 1));
  const brand = String(opt?.brand || '').replace(/\(.*?\)/g, '').replace(/[^A-Za-z0-9 .&-]/g, '').trim();
  const virtual = !!opt?.virtual;
  // what the plate on the CAN says: an adapter kit run with a donor can ("ProCycle (+ any Suzuki GSX-R … can)")
  // shows the donor maker, a home-made conversion ("DIY (Honda XR650L … header)") re-uses an OEM can without a
  // plate, and long names are cut at a word (≤ 16 characters: "TWO BROTHERS", not "TWO BROTHERS RAC")
  const donor = /\(\s*\+\s*(?:any\s+)?([A-Za-z]+)[^)]*\bcan\)/i.exec(String(opt?.brand || ''));
  const diy = /^diy\b/i.test(brand);
  const fit16 = (t) => { if (t.length <= 16) return t; const w = t.split(/\s+/); while (w.length > 1 && w.join(' ').length > 16) w.pop(); return w.join(' ').slice(0, 16); };
  const badgeText = virtual || diy ? '' : fit16((donor ? donor[1] : brand).toUpperCase());
  return {
    id: opt?.id || null, kind, silencers, virtual,
    canister: {
      length: mm(g.canister_len_mm, 0.42), od: mm(g.canister_od_mm, 0.11), minor: mm(g.canister_minor_mm, null),
      shape, taper, material,
      estimated: !g.canister_len_mm || !g.canister_od_mm,
    },
    endCap: { type: cap, discs: discStack ? (opt?.knobs?.discs ?? g.discs_default ?? 8) : 0, discsMin: g.discs_min, discsMax: g.discs_max, sparkArrestor, outletD: mm(g.outlet_mm, mm(g.core_od_mm, 0.04)) },
    header: { od: mm(g.header_od_mm, 0.038), material: material === 'titanium' ? 'titanium' : 'stainless-tint', bomb: !!g.bomb_chamber },
    badge: { text: badgeText, blank: virtual || (!brand && !diy), plate: material === 'carbon' || material === 'alu-black' ? 'light' : 'dark' },
    derived,
  };
}
