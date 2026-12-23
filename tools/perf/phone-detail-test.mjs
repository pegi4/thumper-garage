import assert from 'node:assert/strict';
import * as THREE from 'three';
import { specsFor } from '../../src/data/specs.js';
import { setBikeDetail } from '../../src/core/primitives.js';
import { BIKES } from '../../src/bikes/registry.js';
import './garage-canvas.mjs';

// Raise a ceiling only when a reviewed model gains real parts (both Tomos, FZ6 and F 900 XR: second photo round and exact cam lobes);
// Low must still save 30% against the same High model. Include every chain link in the triangle budget. Count resident buffers once.
const ceilings = {
  xr650r: 570000, xr650l: 445000, xt600: 480000, dr650se: 435000, nx650: 415000,
  tomos_apn6: 163000, tomos_a35: 133500, sm610: 490000, sx125: 465000,
  vit401g1: 340000, vit401g2: 285000, fz6: 387000, f900xr: 342000,
};

function measure(bike, specs, detail) {
  setBikeDetail(detail);
  const start = performance.now();
  const model = bike.build({ THREE, specs, colorIndex: 0 });
  const ms = Math.round(performance.now() - start);
  const seen = new Set();
  let triangles = 0, vertices = 0, bytes = 0;
  model.root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    triangles += (g.index || g.attributes.position).count / 3 * (mesh.count ?? 1);
    if (seen.has(g)) return;
    seen.add(g);
    vertices += g.attributes.position.count;
    for (const attr of [...Object.values(g.attributes), g.index].filter(Boolean)) {
      bytes += attr.array.byteLength;
      for (let i = 0; i < attr.array.length; i++) {
        if (!Number.isFinite(attr.array[i])) assert.fail(model.id + ' non-finite ' + mesh.name);
      }
    }
  });
  const bounds = new THREE.Box3().setFromObject(model.root, true);
  const parts = model.parts.map(p => [p.id, p.name]);
  const boxes = model.parts.map(p => new THREE.Box3().setFromObject(p.object, true));
  model.dispose();
  return { triangles, vertices, bytes, ms, parts, bounds, boxes };
}

function checkBounds(label, full, low) {
  assert.equal(low.isEmpty(), full.isEmpty(), label);
  if (full.isEmpty()) return;
  for (const end of ['min', 'max']) {
    for (const axis of ['x', 'y', 'z']) {
      const delta = Math.abs(full[end][axis] - low[end][axis]);
      assert.ok(delta <= 0.002, `${label} ${end}.${axis} moved ${delta * 1000} mm`);
    }
  }
}

for (const { id, load } of BIKES) {
  setBikeDetail('high');
  const { default: bike } = await load();
  const specs = specsFor(id);
  const a = measure(bike, specs, 'high'), b = measure(bike, specs, 'low');
  assert.deepEqual(b.parts, a.parts, id);
  checkBounds(id, a.bounds, b.bounds);
  a.boxes.forEach((box, i) => checkBounds(id + '/' + a.parts[i][0], box, b.boxes[i]));
  assert.ok(b.triangles <= ceilings[id], id + ' triangles ' + b.triangles);
  assert.ok(b.triangles <= a.triangles * 0.7, id + ' keeps ' + (b.triangles / a.triangles).toFixed(3));
  assert.ok(b.vertices < a.vertices && b.bytes < a.bytes, id);
  console.log(id, ...[a, b].flatMap(x => [x.triangles, x.vertices, x.bytes, x.ms]));
}
setBikeDetail('high');
