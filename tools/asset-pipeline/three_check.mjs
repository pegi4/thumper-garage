#!/usr/bin/env node
// Load a (baked) GLB with three.js r187 GLTFLoader in Node, the way the app will, and check that
// the pipeline contract survived: names, userData (= node extras), instancing, variants, units.
//
//   node tools/asset-pipeline/three_check.mjs <file.glb> [--against raw.glb] [--expect-size node=x,y,z[,tol]]...
//                                            [--json out.json] [--quiet]
//
// --against   compare every node's userData with the extras in another GLB (e.g. the pre-bake export)
// --expect-size disc_front=0.29,0.29,0.004,0.0005   world AABB size in metres (app frame) +- tol
// Exit code 1 on any failure.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const THREE = await import(path.join(REPO, 'node_modules/three/build/three.module.js'));
const { GLTFLoader } = await import(path.join(REPO, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js'));
const { MeshoptDecoder } = await import(path.join(REPO, 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'));
const { readGlbJson, nodeTable, deepEqual } = await import('./glb-json.mjs');

const NAME_RE = /^[a-z][a-z0-9_]*$/;
const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const expects = args.flatMap((a, i) => (a === '--expect-size' ? [args[i + 1]] : []));
const quiet = args.includes('--quiet');
if (!file) { console.log('usage: three_check.mjs <file.glb> [--against raw.glb] [--expect-size n=x,y,z,tol] [--json out]'); process.exit(2); }

const t0 = performance.now();
const buf = fs.readFileSync(file);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
await MeshoptDecoder.ready;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.parseAsync(ab, '');
const tLoad = performance.now() - t0;

const problems = [];
const objs = {};
let tris = 0, meshes = 0, instanced = 0;
gltf.scene.updateMatrixWorld(true);
gltf.scene.traverse((o) => {
  if (o === gltf.scene) return;
  if (o.isMesh) {
    meshes++;
    const g = o.geometry;
    const t = (g.index ? g.index.count : g.attributes.position.count) / 3;
    tris += o.isInstancedMesh ? t * o.count : t;
    if (o.isInstancedMesh) instanced++;
  }
  if (!o.name) return;
  if (objs[o.name]) problems.push(`duplicate object name after load: ${o.name}`);
  objs[o.name] = o;
});

// names: three's PropertyBinding.sanitizeNodeName must be a no-op on every name
const src = readGlbJson(file);
for (const n of src.nodes ?? []) {
  if (!NAME_RE.test(n.name ?? '')) problems.push(`invalid node name in GLB: ${n.name}`);
  if (THREE.PropertyBinding.sanitizeNodeName(n.name ?? '') !== n.name) problems.push(`three renames node ${n.name}`);
  if (!objs[n.name]) problems.push(`node not found after load: ${n.name}`);
}

// userData == extras (this file, and optionally the pre-bake file)
const tables = [['self', nodeTable(src)]];
const against = opt('--against');
if (against) tables.push(['against', nodeTable(readGlbJson(against))]);
for (const [label, table] of tables) {
  for (const [name, n] of Object.entries(table)) {
    const o = objs[name];
    if (!o) { problems.push(`${label}: ${name} missing in three scene`); continue; }
    // GLTFLoader adds userData.name (original node name) and gltfExtensions; not extras
    const ud = { ...o.userData }; delete ud.gltfExtensions; delete ud.variantMaterials;
    if (ud.name !== undefined && ud.name !== name) problems.push(`${label}: userData.name ${ud.name} != ${name}`);
    if (!('name' in n.extras)) delete ud.name;
    if (!deepEqual(ud, n.extras)) problems.push(`${label}: userData != extras for ${name}`);
  }
}

// instancing: InstancedMesh count == extras.instances.length
const inst = [];
for (const [name, o] of Object.entries(objs)) {
  const ids = o.userData.instances;
  if (!ids) continue;
  let im = null;
  o.traverse((c) => { if (c.isInstancedMesh && !im) im = c; });
  if (!im) problems.push(`${name}: extras.instances but no InstancedMesh`);
  else if (im.count !== ids.length) problems.push(`${name}: InstancedMesh.count ${im.count} != instances ${ids.length}`);
  inst.push({ node: name, count: im?.count ?? 0, ids });
}

// world AABB sizes (metres, app frame)
const sizes = {};
for (const e of expects) {
  const [name, vals] = e.split('=');
  const [x, y, z, tol = '0.0005'] = vals.split(',').map(Number);
  const o = objs[name];
  if (!o) { problems.push(`expect-size: ${name} not found`); continue; }
  const s = new THREE.Box3().setFromObject(o, true).getSize(new THREE.Vector3());
  sizes[name] = s.toArray().map((v) => +v.toFixed(5));
  const d = [s.x - x, s.y - y, s.z - z].map(Math.abs);
  if (Math.max(...d) > tol) problems.push(`${name}: size ${sizes[name]} != ${[x, y, z]} +- ${tol}`);
}

// variants: switch to each, verify the mapped materials load (the official example's selectVariant)
const vext = gltf.userData.gltfExtensions?.KHR_materials_variants;
const variants = [];
if (vext) {
  for (const [vi, v] of vext.variants.entries()) {
    const switched = [];
    const jobs = [];
    gltf.scene.traverse((o) => {
      const d = o.userData.gltfExtensions?.KHR_materials_variants;
      if (!o.isMesh || !d) return;
      const m = d.mappings.find((mm) => mm.variants.includes(vi));
      if (m) jobs.push(gltf.parser.getDependency('material', m.material).then((mat) => {
        o.material = mat; switched.push(`${o.name || o.parent?.name}:${mat.name}`);
      }));
    });
    await Promise.all(jobs);
    if (!switched.length) problems.push(`variant ${v.name} switches nothing`);
    variants.push({ name: v.name, switched });
  }
}

const out = {
  file: path.relative(REPO, path.resolve(file)), three: THREE.REVISION, loadMs: Math.round(tLoad),
  objects: Object.keys(objs).length, meshes, instancedMeshes: instanced, triangles: tris,
  extensionsUsed: src.extensionsUsed ?? [], instancing: inst, variants, sizes,
  userData: Object.fromEntries(Object.entries(objs).map(([k, o]) => [k, (({ gltfExtensions, name, ...r }) => r)(o.userData)])),
  problems, ok: problems.length === 0,
};
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(out, null, 1));
if (!quiet) {
  console.log(`[three] r${out.three} loaded ${out.file} in ${out.loadMs} ms: ${out.objects} named objects, ` +
    `${meshes} meshes (${instanced} instanced), ${tris} tris, ext [${out.extensionsUsed}]`);
  for (const [k, ud] of Object.entries(out.userData)) console.log(`  ${k}: ${JSON.stringify(ud).slice(0, 160)}`);
  for (const v of variants) console.log(`  variant ${v.name}: ${v.switched.join(', ')}`);
  for (const [k, s] of Object.entries(sizes)) console.log(`  size ${k}: ${s.join(' x ')} m`);
}
console.log(`[three] ${out.ok ? 'OK' : 'FAIL'}${problems.length ? ':\n  ' + problems.join('\n  ') : ''}`);
process.exit(out.ok ? 0 : 1);
