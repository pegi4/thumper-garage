// Can the existing JS-procedural approach be "baked" to GLB at build time (Node, no browser)?
import fs from 'node:fs';
// Minimal FileReader polyfill: GLTFExporter (binary) uses FileReader.readAsArrayBuffer / readAsDataURL.
globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend?.(); }); }
  readAsDataURL(b) { b.arrayBuffer().then(r => { this.result = `data:${b.type};base64,` + Buffer.from(r).toString('base64'); this.onloadend?.(); }); } };
import * as THREE from '/home/pegi4/Documents/motors3d/node_modules/three/build/three.module.js';
import { GLTFExporter } from '/home/pegi4/Documents/motors3d/node_modules/three/examples/jsm/exporters/GLTFExporter.js';
const root = new THREE.Group(); root.name = 'bike_demo';
const disc = new THREE.Mesh(new THREE.RingGeometry(0.065, 0.128, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ name: 'steel', metalness: 1, roughness: 0.35 }));
disc.name = 'brake_disc_front'; disc.userData = { part_no: '45251-XXX-000', ref_no: 7, qty: 1, fiche: 'F-15' };
root.add(disc);
const out = await new GLTFExporter().parseAsync(root, { binary: true });
fs.writeFileSync(process.argv[2], Buffer.from(out));
console.log('wrote', process.argv[2], out.byteLength, 'bytes');
