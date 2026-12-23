// XT600 configurator slots + OEM part-number tests (Node, headless).
//   node src/bikes/xt600/slots.test.mjs          (exit code 1 on failure)
// Checks: every OEM number in oem.js against src/data/catalog/xt600.catalog.json (page/ref + colour scheme picks);
// declared slots; every exhaust option applied + reset; slip-on clearance against the bike (rest / 75 % / 100 %
// rear travel); rim finishes only touch the rim meshes; tyre radius from the ISO size; accessories + reset.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create(Linear|Radial)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };

let fails = 0, passes = 0;
const ok = (c, msg) => { if (c) passes++; else { fails++; console.log(`  FAIL ${msg}`); } };
const section = (s) => console.log(`\n── ${s}`);
const VERBOSE = process.argv.includes('-v');

const THREE = await import('three');
const { SPECS } = await imp('src/data/specs.js');
const { loadCatalog, findByPartNo } = await imp('src/data/catalog/index.js');
const { OEM_PARTS, OEM_SCHEMES, oemEntries } = await imp('src/bikes/xt600/oem.js');
const { CAN_OUTLET, CAN_DIR } = await imp('src/bikes/xt600/slots.js');
const { resolveSlots, applyConfig, resetModel, partPoints } = await imp('src/config/slots.js');
const { buildOptions, stockConfig, resolveConfig } = await imp('src/config/options.js');
const { normalizeConfig } = await imp('src/config/state.js');
const { parseTireSize } = await imp('src/core/primitives.js');
const xt = (await imp('src/bikes/xt600.js')).default;
const build = (ci = 0) => xt.build({ THREE, specs: SPECS.xt600, colorIndex: ci });

section('OEM part numbers (oem.js) vs the catalogue');
{
  const cat = await loadCatalog('xt600');
  const items = new Map(); for (const a of cat.assemblies) for (const it of a.items) items.set(it.id, it);
  let n = 0;
  for (const [id, entries] of Object.entries(OEM_PARTS)) for (const [fig, ref, no, name] of entries) {
    const variants = Array.isArray(no) ? no : [no];
    variants.forEach((v, si) => v.split(' / ').forEach((pn, k) => {
      const hits = findByPartNo(cat, pn);
      ok(hits.length > 0, `${id}: ${pn} in the catalogue`);
      const refs = String(ref).split('/');
      ok(hits.some((h) => h.src?.page === `2KF-EUR87-${fig}` && refs.includes(h.ref)), `${id}: ${pn} on page 2KF-EUR87-${fig} ref ${ref} (found ${hits.map((h) => `${h.src?.page}/${h.ref}`).join(', ')})`);
      if (Array.isArray(no)) {
        const scheme = cat.schemes.find((s) => s.id === OEM_SCHEMES[si]);
        const picked = Object.values(scheme.picks).map((pid) => items.get(pid)?.partNo);
        ok(picked.includes(pn), `${id}: ${pn} is the ${OEM_SCHEMES[si]} pick`);
      }
      n++;
    }));
  }
  console.log(`  ${n} part numbers checked`);
}

section('declared slots');
const m = build(0);
const nParts0 = m.parts.length, vis0 = m.parts.filter((p) => p.object.visible).length;
const slots = resolveSlots(m);
ok(!slots.exhaust.inferred && typeof slots.exhaust.apply === 'function', 'exhaust slot is declared (apply hook)');
ok(slots.exhaust.cans.length === 1 && slots.exhaust.headerExit.dir.x < -0.9, 'one can, slip joint points rearwards');
ok(slots.exhaust.headerPaths.filter((p) => p.kind === 'header').length === 2 && slots.exhaust.ports.length === 2, 'two downpipes from two ports');
ok(m.partById.get('front_rim').info.partNo === '94416-21449-00' && m.partById.get('lower_cradle').info.partNo === '2KF-W2147-00-FH', 'part info carries OEM numbers (scheme 0)');
ok(build(1).partById.get('lower_cradle').info.partNo === '2KF-W2147-00-UJ', 'scheme 1 → Faraway Blue variant numbers');
console.log(`  ${m.parts.filter((p) => p.info?.partNo).length}/${m.parts.length} parts carry an OEM part number`);

section('exhaust options (apply + clearance)');
const OBST = ['side_panel_right', 'subframe_rail_right', 'licence_plate', 'turn_signal_rear_right', 'tail_section', 'tail_light', 'rear_rack', 'rack_bag', 'passenger_peg_right', 'seat', 'rear_fender', 'subframe_strut_right'];
const MOV = ['rear_tire', 'rear_rim', 'swingarm', 'rear_caliper', 'rear_brake_disc', 'chain_guard'];
const obstPts = {};
const pts = (id) => { let P = partPoints(m, m.partById.get(id), 30000); if (id === 'side_panel_right') { const meshes = []; m.partById.get(id).object.traverse((o) => { if (o.isMesh && o.name !== 'decal') meshes.push(o); }); P = []; for (const me of meshes) P.push(...partPoints(m, { object: me }, 20000)); } return P; };
for (const id of OBST) obstPts[id] = pts(id);
for (const tr of [0, 0.75, 1]) { m.pose({ rearTravel: m.geometry.rearTravel * tr }); for (const id of MOV) obstPts[`${id}@${Math.round(tr * 100)}%`] = pts(id); }
m.pose({ rearTravel: 0 });
/** clearance (m, negative = penetration) of obstacle points against the can's measured radius profile */
function clearance(canObj) {
  const cp = partPoints(m, { object: canObj }, 40000);
  const d = CAN_DIR, O = CAN_OUTLET;
  const bins = new Map(); let tmin = Infinity;
  for (const p of cp) { const v = p.clone().sub(O); const t = v.dot(d); const r = v.addScaledVector(d, -t).length(); const k = Math.round(t * 100); bins.set(k, Math.max(bins.get(k) || 0, r)); tmin = Math.min(tmin, t); }
  const out = {};
  for (const [id, P] of Object.entries(obstPts)) {
    let w = Infinity;
    for (const p of P) { const v = p.clone().sub(O); const t = v.dot(d); const k = Math.round(t * 100); if (!bins.has(k)) continue; w = Math.min(w, v.addScaledVector(d, -t).length() - bins.get(k)); }
    out[id] = w;
  }
  return out;
}
const o = buildOptions('xt600', SPECS.xt600);
const table = [];
for (const ex of o.exhaust) {
  const cfg = normalizeConfig({ ...stockConfig('xt600'), exhaust: ex.id }, SPECS.xt600);
  const r = applyConfig(m, slots, resolveConfig(cfg, SPECS.xt600));
  const kind = ex.visual.kind;
  if (kind === 'stock') ok(r.runtime.length === 0 && r.hidden.length === 0, `${ex.id}: stock = no change`);
  if (kind === 'header') ok(r.runtime.includes('am_exhaust_header') && r.hidden.includes('exhaust_collector') && !r.hidden.includes('silencer'), `${ex.id}: header swept, stock can kept`);
  if (kind === 'slipon' || kind === 'full') {
    ok(['am_exhaust_can', 'am_exhaust_link', 'am_exhaust_hanger'].every((id) => r.runtime.includes(id)) && r.hidden.includes('silencer'), `${ex.id}: can + link adaptor + hanger, stock can hidden`);
    const can = m.partById.get('am_exhaust_can').object;
    const c = clearance(can);
    const box = new THREE.Box3().setFromObject(can);
    // connected: the adaptor reaches into the can sleeve and over the stock link-pipe end
    const ad = partPoints(m, m.partById.get('am_exhaust_link'), 8000);
    const linkEnd = slots.exhaust.headerExit.pos;
    ok(ad.some((p) => p.distanceTo(linkEnd) < 0.04), `${ex.id}: adaptor sits on the stock slip joint`);
    const hang = partPoints(m, m.partById.get('am_exhaust_hanger'), 4000);
    const segD = (p, poly) => { let b = Infinity; for (let i = 1; i < poly.length; i++) { const a = poly[i - 1], ab = poly[i].clone().sub(a); const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); b = Math.min(b, p.distanceTo(a.clone().addScaledVector(ab, t))); } return b; };
    const near = Math.min(...hang.map((p) => Math.min(...slots.exhaust.hangerRails.map((poly) => segD(p, poly)))));
    ok(near < 0.0135, `${ex.id}: hanger clamps the frame tube (${(near * 1000).toFixed(1)} mm from its centreline)`);
    const canPts = partPoints(m, m.partById.get('am_exhaust_can'), 20000);
    const tabGap = Math.min(...hang.map((p) => Math.min(...canPts.filter((_, i) => i % 3 === 0).map((q) => q.distanceTo(p)))));
    ok(tabGap < 0.01, `${ex.id}: hanger touches the can (${(tabGap * 1000).toFixed(1)} mm)`);
    for (const id of ['side_panel_right', 'subframe_rail_right', 'licence_plate', 'turn_signal_rear_right', 'tail_section', 'tail_light', 'rear_rack', 'passenger_peg_right', 'seat', 'rear_tire@0%', 'swingarm@0%', 'rear_caliper@0%', 'rear_tire@75%', 'swingarm@75%', 'swingarm@100%', 'rear_tire@100%'])
      ok(c[id] > -0.002, `${ex.id}: can clear of ${id} (${(c[id] * 1000).toFixed(0)} mm)`);
    table.push([ex.id, `${Math.round(ex.visual.canister.length * 1000)}×${Math.round(ex.visual.canister.od * 1000)}`, `x ${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)} y ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)} z ${box.min.z.toFixed(2)}..${box.max.z.toFixed(2)}`,
      Object.entries(c).filter(([, v]) => v < 0.03).map(([k, v]) => `${k} ${(v * 1000).toFixed(0)}`).join(', ')]);
  }
}
console.log('  can envelope & closest parts (mm, <30 mm shown):');
for (const t of table) console.log(`   ${t[0].padEnd(34)} ${t[1].padEnd(9)} ${t[2]}  | ${t[3]}`);

section('rims');
{
  const rimMeshes = []; for (const id of ['front_rim', 'rear_rim']) m.partById.get(id).object.traverse((x) => { if (x.isMesh) rimMeshes.push(x); });
  const mat0 = rimMeshes.map((x) => x.material);
  const others = []; m.root.traverse((x) => { if (x.isMesh && !rimMeshes.includes(x)) others.push([x, x.material]); });
  for (const f of o.rims) {
    const r = applyConfig(m, slots, resolveConfig(normalizeConfig({ ...stockConfig('xt600'), rims: f.id }, SPECS.xt600), SPECS.xt600));
    if (f.id === 'oem') ok(rimMeshes.every((x, i) => x.material === mat0[i]), 'oem → original gold rims');
    else ok(rimMeshes.every((x) => x.material !== mat0[0] && x.material.color.getHexString() === f.hex.slice(1)), `${f.id}: both rims refinished`);
    ok(others.every(([x, mt]) => x.material === mt), `${f.id}: no other mesh touched`);
  }
}

section('tyres');
{
  const rr = (id) => { const mm = m.partById.get(id).object; mm.geometry.computeBoundingBox(); const b = mm.geometry.boundingBox; return Math.max(b.max.x - b.min.x, b.max.y - b.min.y) / 2; };
  const node0 = m.partById.get('rear_tire').object.parent;
  for (const t of o.tyres) {
    applyConfig(m, slots, resolveConfig(normalizeConfig({ ...stockConfig('xt600'), tyres: t.id }, SPECS.xt600), SPECS.xt600));
    for (const [id, size] of [['front_tire', t.front], ['rear_tire', t.rear]]) {
      const want = parseTireSize(size.split(' ')[0]).radius, got = rr(id);
      ok(Math.abs(got - want) < 0.006, `${t.id} ${id}: radius ${(got * 1000).toFixed(0)} mm ≈ ISO ${size} ${(want * 1000).toFixed(0)} mm`);
    }
    ok(m.partById.get('rear_tire').object.parent === node0, `${t.id}: tyre stays on the wheel rig`);
  }
}

section('accessories');
{
  const set = (acc) => applyConfig(m, slots, resolveConfig(normalizeConfig({ ...stockConfig('xt600'), acc }, SPECS.xt600), SPECS.xt600));
  let r = set({ handguards: 'wrap', skid: 'bash', rack: 'sub' });
  ok(['am_handguard_left', 'am_handguard_right', 'am_bash_plate', 'am_sub_carrier'].every((id) => r.runtime.includes(id)), `all accessories built (${r.runtime.join(', ')})`);
  ok(['handguard_left', 'handguard_right', 'rack_bag'].every((id) => r.hidden.includes(id)) && !r.hidden.includes('lower_cradle'), 'brush guards + bag hidden, OEM cradle kept');
  const bb = new THREE.Box3().setFromObject(m.partById.get('am_bash_plate').object), cb = new THREE.Box3().setFromObject(m.partById.get('lower_cradle').object);
  ok(bb.min.y < cb.min.y && bb.min.y > cb.min.y - 0.025 && bb.max.y < 0.45, `bash plate under the cradle (plate y ${bb.min.y.toFixed(3)}..${bb.max.y.toFixed(3)}, cradle bottom ${cb.min.y.toFixed(3)})`);
  const gl = new THREE.Box3().setFromObject(m.partById.get('am_handguard_left').object), gr = new THREE.Box3().setFromObject(m.partById.get('am_handguard_right').object);
  // the outer ends mirror each other; the inboard clamps do not, because each sits on the first free stretch of bar and
  // the brake master cylinder takes up more of it than the clutch perch
  ok(Math.abs(gl.min.z + gr.max.z) < 0.01 && Math.abs(gl.min.y - gr.min.y) < 0.01 && gr.min.z > 0.12 && gl.max.z < -0.12, 'wrap guards mirrored on both bar ends');
  const sc = new THREE.Box3().setFromObject(m.partById.get('am_sub_carrier').object), rk = new THREE.Box3().setFromObject(m.partById.get('rear_rack').object);
  ok(sc.min.y > rk.max.y - 0.02 && sc.max.y < rk.max.y + 0.05, 'sub-carrier sits on the carrier');
  r = set({ handguards: 'stock' });
  ok(!r.hidden.includes('handguard_left') && !r.runtime.some((id) => /handguard/.test(id)), 'OEM brush guards (stock) = the model\'s own');
  r = set({ handguards: 'oem' }); // 'oem' = "Brush guards removed" (the stock choice is the OEM guards the model carries)
  ok(r.hidden.includes('handguard_left') && r.hidden.includes('handguard_right') && !r.runtime.some((id) => /handguard/.test(id)), 'brush guards removed → both hidden, nothing added');
}

section('reset');
resetModel(m);
ok(m.parts.length === nParts0 && m.parts.filter((p) => p.object.visible).length === vis0, `reset restores parts (${m.parts.length}/${nParts0})`);
let wraps = 0; m.root.traverse((x) => { if (/^__cfg/.test(x.name)) wraps++; });
ok(wraps === 0, 'no configurator wrappers left');

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
