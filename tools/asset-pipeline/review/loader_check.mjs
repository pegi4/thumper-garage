#!/usr/bin/env node
// Node check of src/core/glb-part-loader.js: register a baked GLB on a fresh BikeModel, finalize,
// and compare every part's world AABB (bike-root space) with the same node in the GLB as exported.
//   node tools/asset-pipeline/review/loader_check.mjs public/models/x.glb [--tol 0.5] [--spin 1.0]
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BikeModel } from '../../../src/core/bike-model.js';
import { GLBPartLoader } from '../../../src/core/glb-part-loader.js';

const file = process.argv[2];
const ti = process.argv.indexOf('--tol');
const tol = ti > 0 ? parseFloat(process.argv[ti + 1]) : 0.5;
await MeshoptDecoder.ready;
const parse = async () => {
  const buf = fs.readFileSync(file);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
};
const box = (o) => {
  const b = new THREE.Box3();
  o.updateWorldMatrix(true, true);
  o.traverse((c) => {
    if (!c.isMesh) return;
    if (c.isInstancedMesh) { c.computeBoundingBox(); b.union(c.boundingBox.clone().applyMatrix4(c.matrixWorld)); } else b.union(new THREE.Box3().setFromObject(c, true));
  });
  return b;
};
const ref = await parse();
ref.scene.updateMatrixWorld(true);
const refBox = {};
ref.scene.traverse((o) => { if (o.name) refBox[o.name] = box(o); });

const model = new BikeModel({ id: 'check', name: 'check' });
const res = new GLBPartLoader({ libraryMaterials: false }).register(model, await parse(), {});
const warn = console.warn; console.warn = () => {}; model.finalize(); console.warn = warn;
model.root.updateMatrixWorld(true);
let bad = 0;
for (const p of model.parts) {
  const a = refBox[p.id], b = box(p.object);
  if (a.isEmpty() && b.isEmpty()) continue;
  const d = Math.max(a.min.distanceTo(b.min), a.max.distanceTo(b.max)) * 1000;
  if (d > tol) { bad++; console.log(`${p.id}: AABB moved ${d.toFixed(2)} mm`, a.min.toArray().map((v) => +(v * 1000).toFixed(1)), b.min.toArray().map((v) => +(v * 1000).toFixed(1))); }
}
console.log(`[loader] ${model.parts.length} parts, rig ${JSON.stringify(res.rig)}, ${bad} parts off by > ${tol} mm, warnings ${JSON.stringify(res.warnings)}`);
process.exit(bad ? 1 : 0);
