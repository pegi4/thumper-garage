// node tools/mobile-world-test.mjs
// Low detail can change the picture, but riders must hit the same props.
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { World, TREE_LOD } from '../src/sim/world.js';
import { grassRank, grassReach, SPECIES, TREE } from '../src/sim/world/foliage.js';

function checkTrees(w) {
  // Mirror the first full buffer upload, then apply only the ranges Three receives.
  const uploaded = new Map();
  for (const { mesh } of [...w._trees.map(t => t.near), w._farTrees.far]) {
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
      uploaded.set(attr, { data: attr.array.slice(), version: attr.version });
      attr.clearUpdateRanges();
    }
  }
  const low = w.quality === 'low';
  assert.equal(w._rockBatches.length, low ? 4 : 0);
  for (const {batch} of w._rockBatches) {
    for (const attr of [batch.mesh.instanceMatrix, batch.mesh.instanceColor]) {
      uploaded.set(attr, {data:attr.array.slice(), version:attr.version});
      attr.clearUpdateRanges();
    }
  }
  const start = w.track.start.position;
  const trail = Array.from({ length: 200 }, (_, i) => w.trail.sample(i * 10));
  const points = [start, ...trail, { x: 3200, z: 1000 }, start];
  let bytes = 0;
  for (const [step, focus] of points.entries()) {
    w._rebucketTrees(focus);
    for (const [attr, mirror] of uploaded) {
      if (attr.version === mirror.version) continue;
      assert.ok(attr.updateRanges.length, 'Unexpected full tree buffer update');
      for (const { start, count } of attr.updateRanges) {
        mirror.data.set(attr.array.subarray(start, start + count), start);
        bytes += count * attr.array.BYTES_PER_ELEMENT;
      }
      attr.clearUpdateRanges();
      mirror.version = attr.version;
    }
    if (step === 0) assert.equal(bytes, 0, 'Unchanged buckets requested an upload');
    for (const {batch,range2} of w._rockBatches) {
      let n = 0;
      const mat = uploaded.get(batch.mesh.instanceMatrix).data;
      const col = uploaded.get(batch.mesh.instanceColor).data;
      for (const [i,{m,c}] of batch.instances.entries()) {
        const [x,z] = [m.elements[12],m.elements[14]];
        const slot = batch.slots[i];
        if ((x-focus.x)**2 + (z-focus.z)**2 > range2) {
          assert.equal(slot,-1);
          continue;
        }
        n++;
        assert.ok(slot>=0 && slot<batch.mesh.count);
        for (let j=0;j<16;j++) assert.equal(mat[slot*16+j],Math.fround(m.elements[j]));
        assert.equal(col[slot*3],Math.fround(c.r));
        assert.equal(col[slot*3+1],Math.fround(c.g));
        assert.equal(col[slot*3+2],Math.fround(c.b));
      }
      assert.equal(batch.mesh.count,n);
    }
    // Near and far lists overlap by the dither band plus the 8 m the camera moves between two refreshes: a
    // tree must be in every list whose shader can still draw it. All species share the far list, with the
    // species index added to blue.
    const lod = TREE_LOD[w.quality];
    const lists = [...w._trees.map(({ key, near }) => ({ batch: near, list: w._treeLists[key], code: 0, min: 0, max: lod.near + TREE_LOD.slack }))];
    let offset = 0;
    for (const key of SPECIES) {
      const list = w._treeLists[key];
      lists.push({ batch: w._farTrees.far, list, code: SPECIES.indexOf(key) * 4, offset, size: new Vector3(TREE[key].half, TREE[key].height, TREE[key].half), min: lod.near - lod.band - TREE_LOD.slack, max: lod.far });
      offset += list.length;
    }
    const drawn = new Map();
    for (const { batch, list, code, offset = 0, size, min, max } of lists) {
      const mat = uploaded.get(batch.mesh.instanceMatrix).data, col = uploaded.get(batch.mesh.instanceColor).data;
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const { x, z, m, c } = list[i], slot = batch.slots[offset + i];
        const e = (size ? m.clone().scale(size) : m).elements; // far quads: unit size times the species' size
        const d2 = (Math.fround(x) - focus.x) ** 2 + (Math.fround(z) - focus.z) ** 2;
        if (d2 < min ** 2 || d2 >= max ** 2) { assert.equal(slot, -1, 'Tree drawn outside its LOD range'); continue; }
        n++;
        assert.ok(slot >= 0 && slot < batch.mesh.count, 'Tree missing from expected LOD');
        for (let j = 0; j < 16; j++) if (mat[slot * 16 + j] !== Math.fround(e[j])) assert.fail('Tree matrix not uploaded');
        if (col[slot * 3] !== Math.fround(c.r) || col[slot * 3 + 1] !== Math.fround(c.g) || col[slot * 3 + 2] !== Math.fround(c.b + code)) assert.fail('Tree colour not uploaded');
      }
      drawn.set(batch, (drawn.get(batch) || 0) + n);
    }
    for (const [batch, n] of drawn) assert.equal(batch.mesh.count, n);
  }
  const fullBytes = points.length * w.treeCount * 2 * (16 + 3) * 4;
  assert.ok(bytes < fullBytes / 4, 'Instance uploads exceeded 25% of previous tree buffer cost');
  console.log(w.quality, points.length, 'tree and rock refreshes, requested bytes', bytes, 'vs', fullBytes);
}

const worlds = ['high', 'low'].map(quality => new World({ quality, seed: 7 }));
try {
  for (const w of worlds) {
    w.build(null);
    checkTrees(w);
    const start = w.track.start.position;
    const points = [start, { x: -500, z: 280 }, { x: 800, z: -500 }, { x: 3200, z: 1000 }, start];
    for (const focus of points) {
      w.update(1 / 60, focus);
      // The submitted instance prefix must include everything inside the shader fade distance.
      const expected = new Set();
      for (const { mats } of w._grassCells) {
        for (let j = 0; j < mats.length; j += 16) {
          const x = mats[j + 12], z = mats[j + 14];
          // each tuft has its own fade distance (foliage.js), the same in the shader and here
          if (Math.hypot(x - focus.x, z - focus.z) <= grassReach(grassRank(x, z), w._grassU.uFar.value)) expected.add(x + ',' + z);
        }
      }
      const a = w.grass.instanceMatrix.array;
      for (let i = 0; i < w.grass.count; i++) expected.delete(a[i * 16 + 12] + ',' + a[i * 16 + 14]);
      assert.equal(expected.size, 0, 'Grass missing before shader fade');
      if (focus.x === 3200) assert.equal(w.grass.count, 0, 'Distant grass still submitted');
      if (focus === start) assert.ok(w.grass.count > 0, 'No grass after return to start');
    }
    console.log(w.quality, w.obstacles.length, 'colliders, grass coverage OK');
  }
  assert.deepEqual(worlds[0].obstacles, worlds[1].obstacles);
  console.log('PASS identical collision objects');
} finally {
  for (const w of worlds) w.dispose();
}
