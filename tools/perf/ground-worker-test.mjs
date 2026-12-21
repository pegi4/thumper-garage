// Compare the actual Vite module worker with the main-thread fallback.
// Run with one or more output directories built with --manifest.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { World } from '../../src/sim/world.js';
import { sceneryBuffers } from '../../src/sim/scenery-buffers.js';

function workerUrl(dir) {
  const manifest = JSON.parse(readFileSync(resolve(dir, '.vite/manifest.json'), 'utf8'));
  const entry = manifest['src/sim/ground.worker.js'];
  const ride = manifest['src/sim/ride.js'];
  assert.ok(entry?.isEntry, 'The ground worker must be an entry in the page graph');
  assert.ok(entry.imports?.some(key => ride.imports?.includes(key)),
    'Ride and the worker should reuse a common module');
  return pathToFileURL(resolve(dir, entry.file)).href;
}

async function fromBuild(url, input) {
  const source = `
    const {parentPort, workerData} = require('node:worker_threads');
    globalThis.self = {postMessage: (data, transfers) => parentPort.postMessage(data, transfers)};
    import(workerData.url).then(() => self.onmessage({data: workerData.input}));
  `;
  const worker = new Worker(source, { eval: true, workerData: { url, input } });
  try {
    return await new Promise((ok, fail) => {
      worker.once('message', ok);
      worker.once('error', fail);
      worker.once('exit', status => fail(new Error('Worker exited before posting terrain, status ' + status)));
    });
  } finally {
    await worker.terminate();
  }
}

const urls = process.argv.slice(2).map(workerUrl);
assert.ok(urls.length, 'Pass at least one Vite output directory built with --manifest');
for (const input of [{ seed: 7, quality: 'low' }, { seed: 7, quality: 'high' }, { seed: 12, quality: 'low' }]) {
  const world = new World(input);
  world._placeTrees();
  const steps = world.groundBuffers();
  let step = steps.next();
  while (!step.done) step = steps.next();
  const direct = step.value;
  direct.scenery = sceneryBuffers(world);
  for (const url of urls) assert.deepEqual(await fromBuild(url, input), direct);
  console.log(input, 'matches all bundled workers and direct generation');
}
