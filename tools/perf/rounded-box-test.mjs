// Test + microbenchmark for src/core/rounded-box.js
//   - byte-compares position/normal/uv/index and metadata (type, parameters,
//     groups, attribute names/itemSize) against the installed three/addons
//     RoundedBoxGeometry across randomized dimensions and segment classes.
//   - asserts instanceof RoundedBoxGeometry, clone/identity and independent arrays.
//   - asserts segments > 6 and unusual cases fall back to the addon verbatim.
//   - microbenchmark runs only with `--bench` (no timing-dependent CI).
//
// Run: node tools/perf/rounded-box-test.mjs [--bench]

import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { roundedBoxGeometry } from '../../src/core/rounded-box.js';

let passed = 0;
let failed = 0;

function check(label, cond) {
  if (cond) { passed++; } else { failed++; console.error('FAIL:', label); }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function arraysEqual(a, b) {
  return a.constructor === b.constructor &&
    Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength));
}

// Byte-level parity of every field against a fresh reference.
function geomEqual(fast, ref, label) {
  check(label + ': instanceof RoundedBoxGeometry', fast instanceof RoundedBoxGeometry);
  check(label + ': type', fast.type === ref.type);
  check(label + ': parameters', JSON.stringify(fast.parameters) === JSON.stringify(ref.parameters));
  check(label + ': index null parity', (fast.index === null) === (ref.index === null));
  check(label + ': attribute names', JSON.stringify(Object.keys(fast.attributes)) === JSON.stringify(Object.keys(ref.attributes)));

  if (fast.index && ref.index) check(label + ' index bytes', arraysEqual(fast.index.array, ref.index.array));
  for (const name of ['position', 'normal', 'uv']) {
    const fa = fast.attributes[name];
    const ra = ref.attributes[name];
    if (! fa || ! ra) continue;
    check(`${label}: ${name} itemSize`, fa.itemSize === ra.itemSize);
    check(`${label}: ${name} count`, fa.count === ra.count);
    check(`${label}: ${name} bytes`, arraysEqual(fa.array, ra.array));
  }

  check(label + ': groups', JSON.stringify(fast.groups) === JSON.stringify(ref.groups));
}

// --- randomized dimensions: thin & radius-clamped sides, segment classes ---
{
  const rand = mulberry32(0xC0FFEE);
  const inputs = [];
  while (inputs.length < 90) {
    const pick = (lo, hi) => lo + rand() * (hi - lo);
    let w, h, d;
    if (inputs.length % 4 === 0) { w = pick(0.02, 2); h = 2 + pick(0, 6); d = 2 + pick(0, 6); }
    else if (inputs.length % 4 === 1) { w = 2 + pick(0, 8); h = pick(0.01, 1); d = 2 + pick(0, 8); }
    else if (inputs.length % 4 === 2) { w = 2 + pick(0, 8); h = 2 + pick(0, 8); d = pick(0.02, 2); }
    else { w = pick(0.2, 12); h = pick(0.2, 12); d = pick(0.2, 12); }

    // mix fast (1..6 int), zero, non-integral and large-segment fallback cases.
    let segments;
    const r = inputs.length % 12;
    if (r < 6) segments = 1 + (r % 6); // 1..6 -> fast path
    else if (r === 6) segments = 0;
    else if (r === 7) segments = 0.5;
    else if (r === 8) segments = 1.5;
    else if (r === 9) segments = 8;       // >6 -> fallback
    else if (r === 10) segments = -1;
    else segments = 12;                     // >6 -> fallback

    // Include radii larger than the smallest half-edge. The builder must
    // clamp these itself, including the radius it exports in parameters.
    const radius = pick(0.01, 3);
    inputs.push({ w, h, d, segments, radius });
  }
  check('randomized inputs >= 60', inputs.length >= 60);

  for (const { w, h, d, segments, radius } of inputs) {
    const label = `w=${w.toFixed(3)} h=${h.toFixed(3)} d=${d.toFixed(3)} s=${segments} r=${radius.toFixed(3)}`;
    const fast = roundedBoxGeometry(w, h, d, segments, radius);
    const ref = new RoundedBoxGeometry(w, h, d, segments, radius);
    geomEqual(fast, ref, label);

    // second build must remain identical (template reuse, no state leakage).
    const again = roundedBoxGeometry(w, h, d, segments, radius);
    geomEqual(again, ref, label + ' (repeat)');
  }
}

// --- independence / no state sharing via mutation ---
{
  const a = roundedBoxGeometry(3, 4, 5, 2, 0.5);
  const ref = new RoundedBoxGeometry(3, 4, 5, 2, 0.5);

  a.type = 'MUTATED';
  a.parameters.width = -999;
  a.attributes.position.array.fill(-7);
  a.attributes.normal.array.fill(42);
  a.attributes.uv.array.fill(-1);
  a.index = { array: new Uint16Array([1, 2, 3]) };
  a.groups.splice(0);
  a.attributes.position.itemSize = 999;

  const b = roundedBoxGeometry(3, 4, 5, 2, 0.5);
  geomEqual(b, ref, 'no-state-sharing');
  check('independent position arrays', b.attributes.position.array !== a.attributes.position.array);

  const c = roundedBoxGeometry(1.5, 2.5, 3.5, 4, 0.2);
  geomEqual(c, new RoundedBoxGeometry(1.5, 2.5, 3.5, 4, 0.2), 'different-dimension-after-mutation');
}

// --- clone / identity ---
{
  const g = roundedBoxGeometry(3, 4, 5, 2, 0.5);
  const ref = new RoundedBoxGeometry(3, 4, 5, 2, 0.5);
  const c = g.clone();

  check('clone instanceof RoundedBoxGeometry', c instanceof RoundedBoxGeometry);
  geomEqual(c, ref, 'clone parity');
  check('clone keeps type/parameters', c.type === 'RoundedBoxGeometry' && c.parameters.segments === 2);

  // clone must copy arrays, not alias them.
  check('clone position array independent', c.attributes.position.array !== g.attributes.position.array);
  check('clone normal array independent', c.attributes.normal.array !== g.attributes.normal.array);
  check('clone uv array independent', c.attributes.uv.array !== g.attributes.uv.array);
  c.attributes.position.array.fill(-3);
  check('clone mutation isolated', g.attributes.position.array[0] !== -3);
  geomEqual(g, ref, 'original after clone mutation');
}

// --- large segment and unusual fallback (straight through to the addon) ---
{
  for (const segments of [7, 8, 10]) {
    const big = roundedBoxGeometry(5, 6, 7, segments, 0.4);
    const ref = new RoundedBoxGeometry(5, 6, 7, segments, 0.4);
    geomEqual(big, ref, `segments=${segments} fallback`);
  }

  for (const args of [[], [1, 2, 3, 2, 0], [1, 2, 3, 2, -0.02], [0, 3, 4], [-1, 2, 3]]) {
    geomEqual(roundedBoxGeometry(...args), new RoundedBoxGeometry(...args), 'defaults and unusual dimensions ' + args);
  }

  // zero / non-integral fallbacks already exercised above; assert explicitly too.
  const zero = roundedBoxGeometry(2, 3, 4, 0, 0.5);
  check('segments=0 instanceof', zero instanceof RoundedBoxGeometry);
  check('segments=0 keeps indexed unit cube', zero.index !== null);
}

// --- microbenchmark (only with --bench; no timing assertions) ---
if (process.argv.includes('--bench')) {
  const width = 3, height = 4, depth = 5, segments = 2, radius = 0.5;
  const N = 4000;

  for (let i = 0; i < 3; i++) roundedBoxGeometry(width, height, depth, segments, radius);

  let t = performance.now();
  for (let i = 0; i < N; i++) new RoundedBoxGeometry(width, height, depth, segments, radius);
  const refMs = performance.now() - t;

  t = performance.now();
  for (let i = 0; i < N; i++) roundedBoxGeometry(width, height, depth, segments, radius);
  const fastMs = performance.now() - t;

  console.log(`\nbench: ${N} builds (${width}x${height}x${depth}, segments=${segments}, r=${radius})`);
  console.log(`  addon RoundedBoxGeometry : ${refMs.toFixed(1)} ms`);
  console.log(`  roundedBoxGeometry (fast): ${fastMs.toFixed(1)} ms`);
  console.log(`  speedup                   : ${(refMs / fastMs).toFixed(2)}x`);
}

console.log(`\nrounded-box: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
