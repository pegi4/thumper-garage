import { World } from './world.js';
import { sceneryBuffers } from './scenery-buffers.js';

function collectTransfers(data, transfers) {
  if (ArrayBuffer.isView(data)) transfers.add(data.buffer);
  else if (data && typeof data === 'object') {
    for (const part of Object.values(data)) collectTransfers(part, transfers);
  }
}

self.onmessage = ({ data: { seed, quality } }) => {
  const world = new World({ seed, quality });
  // Tree locations influence the baked canopy shading.
  world._placeTrees();
  const build = world.groundBuffers();
  let step = build.next();
  while (!step.done) step = build.next();
  const ground = step.value;
  ground.scenery = sceneryBuffers(world);
  const transfers = new Set();
  collectTransfers(ground, transfers);
  self.postMessage(ground, [...transfers]);
};
