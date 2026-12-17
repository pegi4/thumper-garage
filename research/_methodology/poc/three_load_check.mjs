// Loads a GLB with three.js GLTFLoader in Node (no rendering) and prints names, userData and variant switching.
import fs from 'node:fs';
import * as THREE from '/home/pegi4/Documents/motors3d/node_modules/three/build/three.module.js';
import { GLTFLoader } from '/home/pegi4/Documents/motors3d/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
const buf = fs.readFileSync(process.argv[2]);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
new GLTFLoader().parse(ab, '', async (gltf) => {
  let tris = 0;
  gltf.scene.traverse(o => { if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    const bb = new THREE.Box3().setFromObject(o); const s = bb.getSize(new THREE.Vector3());
    console.log(o.name, '| parent', o.parent.name, '| mat', o.material.name, '| size m', s.toArray().map(v => v.toFixed(4)).join(' x '), '| userData', JSON.stringify(o.userData)); } });
  console.log('triangles', tris);
  const ext = gltf.userData.gltfExtensions?.KHR_materials_variants;
  if (ext) {
    const vi = ext.variants.findIndex(v => v.name === 'Black edition');
    const jobs = [];
    gltf.scene.traverse(o => { const d = o.userData.gltfExtensions?.KHR_materials_variants; if (!o.isMesh || !d) return;
      const m = d.mappings.find(m => m.variants.includes(vi));
      if (m) jobs.push(gltf.parser.getDependency('material', m.material).then(mat => { o.material = mat; console.log('variant ->', o.name, mat.name); })); });
    await Promise.all(jobs);
  }
}, e => console.error('ERR', e));
