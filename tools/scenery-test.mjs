// node tools/scenery-test.mjs — exercise the same transfer boundary without WebGL.
import assert from 'node:assert/strict';
import { World } from '../src/sim/world.js';
import { sceneryBuffers, restoreScenery } from '../src/sim/scenery-buffers.js';

function build(world, data) {
  world.foliageTex = null;
  world.groundTex = { rock: null };
  world.misc = { grassBlades: null };
  if (data) restoreScenery(world, data);
  else world._placeTrees();
  world._buildRocksAndLogs(data?.rocks);
  world._buildTrees(data?.trees);
  world._buildGrass(data?.grass);
  world._buildPaddock(data?.paddock);
}

function snapshot(w) {
  return w.group.children.map(o => ({
    name: o.name, count: o.count,
    matrix: o.instanceMatrix?.array, color: o.instanceColor?.array,
    index: o.geometry.index?.array,
    attributes: Object.entries(o.geometry.attributes).map(([k, a]) => [k, a.itemSize, a.array]),
  }));
}

function buffers(data, out = new Set()) {
  if (ArrayBuffer.isView(data)) out.add(data.buffer);
  else if (data && typeof data === 'object') {
    for (const part of Object.values(data)) buffers(part, out);
  }
  return out;
}

for (const options of [{seed: 7, quality: 'low'}, {seed: 7, quality: 'high'}, {seed: 12, quality: 'low'}]) {
  const producer = new World(options);
  producer._placeTrees();
  const raw = sceneryBuffers(producer);
  const transfer = [...buffers(raw)];
  const bytes = transfer.reduce((n, b) => n + b.byteLength, 0);
  const data = structuredClone(raw, {transfer});
  for (let i = 0; i < 2; i++) {
    const direct = new World(options), prepared = new World(options);
    const start = performance.now();
    build(direct);
    const mid = performance.now();
    build(prepared, data);
    console.log(options, bytes, 'bytes, direct/prepared ms', Math.round(mid-start), Math.round(performance.now()-mid));
    assert.deepEqual(prepared.props(), direct.props());
    assert.deepEqual(prepared._treeGrid, direct._treeGrid);
    assert.deepEqual(prepared._treeLists, direct._treeLists);
    assert.deepEqual(prepared._grassCells, direct._grassCells);
    for (const focus of [direct.track.start.position, direct.trail.sample(400), {x: 3400, z: 0}, direct.track.start.position]) {
      for (const w of [prepared, direct]) {
        w._rebucketTrees(focus);
        w._cullGrass(focus);
      }
      assert.deepEqual(snapshot(prepared), snapshot(direct));
    }
    prepared.props()[0].broken = true;
    prepared.grass.instanceMatrix.array.fill(0);
    prepared.dispose();
    direct.dispose();
  }
}
