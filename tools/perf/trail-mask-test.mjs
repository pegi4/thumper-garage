import assert from 'node:assert/strict';
import { World } from '../../src/sim/world.js';
import { packTrailMask } from '../../src/sim/world/trail-mask.js';

// Check constant tiles and mixed seams, including clamped texture edges.
// All 66x66 footprints include the bilinear apron.
const size = 2048;
function check(raw) {
  const { data, width, height } = packTrailMask(raw);
  assert.ok(data.length < raw.length);
  assert.equal(data.length, width * height);
  for (let tile = 0; tile < 1024; tile++) {
    const code = data[tile], page = code - 1;
    const origin = (1 + Math.floor(page / 16) * 66) * width + (page % 16) * 66;
    for (let y = -1; y <= 64; y++) {
      const row = Math.min(size - 1, Math.max(0, Math.floor(tile / 32) * 64 + y));
      for (let x = -1; x <= 64; x++) {
        const col = Math.min(size - 1, Math.max(0, (tile % 32) * 64 + x));
        const value = code === 0 || code === 255 ? code : data[origin + (y + 1) * width + x + 1];
        assert.equal(value, raw[row * size + col]);
      }
    }
  }
}

const raw = new Uint8Array(size * size);
check(raw);
raw.fill(255);
check(raw);
raw.fill(0);
for (let i = 0; i < size; i++) raw[i * size + i] = 255;
raw[65 * size + 202] = 255;
check(raw);
for (let i = 0; i < raw.length; i++) raw[i] = (i % 2) * 255;
assert.ok(packTrailMask(raw).data === raw);

const generator = new World({ seed: 7 })._buildHoleMask();
let step;
do { step = generator.next(); } while (!step.done);
assert.ok(step.value.data.length < size * size / 4);
console.log('Trail mask byte count', step.value.data.length);
