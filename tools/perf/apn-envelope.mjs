// Measure the built APN at rest. Project the vertices, not world-space box corners.
import assert from 'node:assert/strict';
import { Vector3, Matrix4 } from 'three';
import bike from '../../src/bikes/tomos_apn6.js';

const model = bike.build();
model.root.updateMatrixWorld(true);
const vertex = new Vector3(), world = new Matrix4(), instance = new Matrix4();
const extents = new Map();
model.root.traverseVisible(mesh => {
  const pos = mesh.geometry?.attributes.position;
  if (!mesh.isMesh || !pos?.count) return;
  const id = mesh.userData.partId || mesh.name || '(unnamed)';
  const row = extents.get(id) || { id, lo:Infinity, hi:-Infinity };
  for (let j = 0, count = mesh.isInstancedMesh ? mesh.count : 1; j < count; j++) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(j, instance);
      world.multiplyMatrices(mesh.matrixWorld, instance);
    } else world.copy(mesh.matrixWorld);
    for (let i=0; i<pos.count; i++) {
      vertex.fromBufferAttribute(pos,i).applyMatrix4(world);
      row.lo = Math.min(row.lo,vertex.x);
      row.hi = Math.max(row.hi,vertex.x);
    }
  }
  if (Number.isFinite(row.lo) && Number.isFinite(row.hi)) extents.set(id,row);
});
const rows = [...extents.values()];
const rearX = model.rig.rearWheel.getWorldPosition(new Vector3()).x;
const frontX = model.rig.frontWheel.getWorldPosition(new Vector3()).x;
const rear = rows.slice().sort((a,b) => a.lo - b.lo);
const front = rows.slice().sort((a,b) => b.hi - a.hi);
const length = front[0].hi - rear[0].lo;
const mm = value => Math.round(value * 1e6) / 1000;
assert.ok(frontX>rearX && mm(frontX-rearX)===1180);
assert.ok(rear[0].lo < rearX && front[0].hi > frontX);
console.log({
  wheelbaseMm:mm(frontX-rearX), lengthMm:mm(length), shortOfPublishedMm:mm(1.82-length),
  rearOverhangMm:mm(rearX-rear[0].lo), frontOverhangMm:mm(front[0].hi-frontX),
});
console.table(rear.slice(0,8).map(p=>({part:p.id, behindRearAxleMm:mm(rearX-p.lo)})));
console.table(front.slice(0,8).map(p=>({part:p.id, aheadOfFrontAxleMm:mm(p.hi-frontX)})));
model.dispose();
