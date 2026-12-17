#!/usr/bin/env node
// Geometry regression check for the bake step: per named node, world AABB size (mm) after loading
// both files with three.js GLTFLoader (+meshopt). Prints nodes whose size differs by more than --tol mm.
//   node tools/asset-pipeline/review/glb_bbox_diff.mjs build/x.raw.glb public/models/x.glb [--tol 1]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const THREE = await import(path.join(REPO, 'node_modules/three/build/three.module.js'));
const { GLTFLoader } = await import(path.join(REPO, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js'));
const { MeshoptDecoder } = await import(path.join(REPO, 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'));

async function boxes(file) {
  const buf = fs.readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  await MeshoptDecoder.ready;
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(ab, '');
  gltf.scene.updateMatrixWorld(true);
  const out = {};
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    let n = o;
    while (n && !n.name) n = n.parent;
    const b = new THREE.Box3();
    if (o.isInstancedMesh) { o.computeBoundingBox(); b.copy(o.boundingBox).applyMatrix4(o.matrixWorld); } else b.setFromObject(o, true);
    out[n.name] = { size: b.getSize(new THREE.Vector3()).toArray().map((v) => +(v * 1000).toFixed(2)),
      centre: b.getCenter(new THREE.Vector3()).toArray().map((v) => +(v * 1000).toFixed(2)) };
  });
  return out;
}
const [fa, fb] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const ti = process.argv.indexOf('--tol');
const tol = ti > 0 ? parseFloat(process.argv[ti + 1]) : 1;
const a = await boxes(fa), b = await boxes(fb);
let bad = 0;
for (const k of Object.keys(a)) {
  if (!b[k]) { console.log(`${k}: missing in ${fb}`); bad++; continue; }
  const d = [...a[k].size.map((v, i) => Math.abs(v - b[k].size[i])), ...a[k].centre.map((v, i) => Math.abs(v - b[k].centre[i]))];
  if (Math.max(...d) > tol) { console.log(k, JSON.stringify(a[k]), '->', JSON.stringify(b[k])); bad++; }
}
console.log(`[bbox] ${Object.keys(a).length} mesh nodes compared, ${bad} differ by > ${tol} mm`);
process.exit(bad ? 1 : 0);
