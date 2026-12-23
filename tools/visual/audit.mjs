#!/usr/bin/env node
// Model-free checks of the live 3D scene of each bike: floating parts, deep intersections, z-fighting, culled back
// faces, inverted normals, zero-area triangles, missing or unequal left/right partners, plain materials.
//
//   node tools/visual/audit.mjs all | xr650r fz6      [--out build/visual/audit]  [--color 0]
//   node tools/visual/audit.mjs --selftest            # puts known defects into one bike and checks that each is found
//
// Writes <bike>.json and prints the worst findings. It reports candidates, not verdicts: engine internals inside
// cases and fasteners inside bosses are normal, so findings are ranked by how much of the parts is visible.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, session } from './lib.mjs';
import { BIKES } from '../../src/bikes/registry.js';

const args = process.argv.slice(2), sel = [], o = { out: 'build/visual/audit', color: 0 };
for (let i = 0; i < args.length; i++) if (args[i] === '--selftest') o.selftest = true; else if (args[i].startsWith('--')) o[args[i].slice(2)] = args[++i]; else sel.push(args[i]);
if (o.selftest) {
  const s = await session(), bad = [];
  try {
    const page = await s.open('xr650l', { color: 3, w: 1100, h: 800 });
    const run = (t) => page.evaluate(async (q) => (await import('/tools/visual/audit-page.js')).audit(q), t);
    const clean = await run([]);
    // Known misses, see research/VISUAL-QA.md: a mirror moved 60 mm up and out touches its neighbour and passes; a rack 60 mm down is only 6% inside the tool bag.
    const dirty = await run([
      { part: 'mirror_right', op: 'shift', value: [0, 0.15, 0] }, { part: 'cylinder', op: 'shift', value: [0, -0.06, 0] },
      { part: 'side_panel_right', op: 'rewind' }, { part: 'handguard_left', op: 'remove' }, { part: 'exhaust_heat_shield', op: 'shift', value: [0, 0.2, 0.25] },
      { part: 'headlight', op: 'rewind' },
    ]);
    const has = (r) => ({
      floatingMirror: r.floating.some((f) => f.parts.includes('mirror_right')), floatingShield: r.floating.some((f) => f.parts.includes('exhaust_heat_shield')),
      buriedCylinder: Math.max(0, ...r.deep.filter((d) => d.part === 'cylinder' && d.inside.startsWith('crankcase')).map((d) => d.share)) > 0.1,
      reversedPanel: [...r.culledBackFaces, ...r.inwardNormals].some((f) => f.part === 'side_panel_right'), missingPartner: r.pairs.some((p) => p.missing === 'handguard_left'),
      reversedGlass: r.culledBackFaces.some((f) => f.glass), // the untouched lamp glass is a closed transparent part with sound winding
    });
    const a = has(clean), b = has(dirty);
    for (const k of Object.keys(b)) { console.log(`${k}: clean ${a[k]}, with the defect ${b[k]}`); if (a[k] || !b[k]) bad.push(k); }
  } finally { await s.close(); }
  console.log(bad.length ? `selftest FAILED: ${bad.join(', ')}` : 'selftest passed'); process.exit(bad.length ? 1 : 0);
}
const ids = BIKES.map((b) => b.id).filter((id) => sel.includes('all') || sel.includes(id));
if (!ids.length) { console.error('usage: audit.mjs all | <bike> ...'); process.exit(2); }
const out = path.resolve(ROOT, o.out); fs.mkdirSync(out, { recursive: true });
const s = await session(), rows = [];
try {
  for (const id of ids) {
    const page = await s.open(id, { color: +o.color, w: 1100, h: 800 }), t = Date.now();
    const r = await page.evaluate(async () => (await import('/tools/visual/audit-page.js')).audit());
    fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify(r, null, 1));
    rows.push({ bike: id, parts: r.parts, meshes: r.meshes, triangles: r.triangles, floating: r.floating.length, deep: r.deep.length, zfight: r.zfight.length, culled: r.culledBackFaces.length, normals: r.normalsAgainstFaces.length, inward: r.inwardNormals.length, zeroArea: r.zeroArea.total, pairs: r.pairs.length, plainMat: r.materials.length, s: +((Date.now() - t) / 1000).toFixed(1) });
    console.log(`\n== ${id}`);
    for (const f of r.floating.slice(0, 8)) console.log(`  floating ${f.gapMm} mm from ${f.nearest}: ${f.parts.slice(0, 5).join(', ')}${f.parts.length > 5 ? ` +${f.parts.length - 5}` : ''} (${f.visiblePx} px)`);
    for (const f of r.deep.slice(0, 8)) console.log(`  deep ${f.part} is ${Math.round(f.share * 100)}% inside ${f.inside} at ${f.at} (${f.visiblePx} px)`);
    for (const f of r.zfight.slice(0, 6)) console.log(`  z-fight ${f.a.part}/${f.a.mesh} x ${f.b.part}/${f.b.mesh} ${f.px} px, ${f.view} ${f.at}`);
    for (const f of r.culledBackFaces.slice(0, 5)) console.log(`  culled back faces ${f.part}/${f.mesh} ${f.px} px (${Math.round(f.share * 100)}%)`);
    for (const f of r.normalsAgainstFaces.slice(0, 5)) console.log(`  normals against faces ${f.part}/${f.mesh} ${f.px} px (${Math.round(f.share * 100)}%)`);
    for (const f of r.inwardNormals.slice(0, 6)) console.log(`  inward normals (patchy shadows) ${f.part}/${f.mesh} ${f.px} px (${Math.round(f.share * 100)}%)`);
    for (const f of r.pairs.slice(0, 8)) console.log(`  pair ${f.part}: ${f.missing ? `no ${f.missing}` : `${f.partner} differs ${f.boxDiffMm} mm`}`);
    for (const f of r.materials.slice(0, 5)) console.log(`  material ${f.name} #${f.color} ${f.why.join(', ')} ${f.px} px: ${f.parts.join(', ')}`);
    for (const e of new Set(page.errors)) console.log(`  page error ${e}`);
    await page.close();
  }
} finally { await s.close(); }
console.table(rows);
