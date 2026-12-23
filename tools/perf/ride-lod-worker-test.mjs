// Exercise the actual worker message boundary with small, deterministic input.
import assert from 'node:assert/strict';
import { Matrix3, Matrix4 } from 'three';

let out;
globalThis.self = {
  postMessage(data, transfer) { out = structuredClone(data, { transfer }); },
};
await import('../../src/sim/ride-prep.worker.js');
const part = {
  matrix: new Matrix4().makeTranslation(0,0,1).elements,
  normalMatrix: new Matrix3().elements,
  tint: [0.2,0.4,1], params: [25,156,255,1], pivot: 3,
  pos: new Float32Array([0,0,0, .001,0,0, .0019,0,0, 0,.1,0, 0,0,0]),
  norm: new Float32Array([0,0,1, 0,0,1, 0,0,1, 0,0,1, 0,0,-1]),
  index: new Uint16Array([0,1,3, 1,2,3, 2,3,4]),
};
self.onmessage({ data: [part,{...part,omit:true},{...part,pivot:5,rgb:new Float32Array(15).fill(.5)}] });
// A 1 mm edge disappears. 1.9 mm from the original stays distinct even
// though it's only .9 mm from the merged point. Preserve normal and colour seams.
assert.deepEqual(out.ends,[4,4,9]);
assert.deepEqual([...out.index],[0,1,2,1,2,3, 4,5,7,5,6,7,6,7,8]);
assert.deepEqual([...out.motion],[3,3,3,3,5,5,5,5,5]);
assert.equal(out.normal[11],-32767);
assert.equal(out.position[2],1);
assert.deepEqual([...out.color.slice(0,3)],[13107,26214,65535]);
assert.equal(out.color.at(-1),32768);
assert.deepEqual([...out.finish.slice(0,4)],part.params);
assert.equal(part.pos.length,15);
assert.ok(out.index instanceof Uint16Array);
const large = {...part, pos:new Float32Array(65538*3),norm:new Float32Array(65538*3),
  rgb:new Float32Array(65538*3), index:null};
self.onmessage({data:[large]});
assert.ok(out.index instanceof Uint32Array);
assert.equal(out.index.at(-1),65537);
console.log('Ride LOD worker bounds, colours, index widths and motion ranges passed');
