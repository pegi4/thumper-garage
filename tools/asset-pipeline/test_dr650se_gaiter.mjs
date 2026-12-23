// DR650SE OEM fork-gaiters runtime test. Loads the real quantized public/models/dr650se.glb and validates the
// deformer (src/bikes/dr650se/fork-gaiters.js) against independent expectations.
//
// Cover: both legs share one geometry so one pass drives L+R; exact decoded rest pose; tight AABB + matching sphere
// at compression and extension (no stale bounds); normals via the inverse transpose of the axial scale on the pleated
// bellows only, restored to the exact decoded rest normals at rest (non-cumulative); travel clamps to the pleated
// span (never inverts); a micro pose is honoured (no reset slop); an unchanged pose does no work.
// Run:  node tools/asset-pipeline/test_dr650se_gaiter.mjs
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { readFileSync } from 'node:fs';
import { forkGaiters, CUFF_M } from '../../src/bikes/dr650se/fork-gaiters.js';

const fmt = (x) => Number(x).toFixed(4);
const check = (c, m) => { if (!c) throw new Error(m); };

// ── load the real GLB ──
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.parseAsync(new Uint8Array(readFileSync('public/models/dr650se.glb')).buffer.slice(0), '');
const names = new Map();
gltf.scene.traverse((o) => { if (o.name) names.set(o.name, o); });
const bootL = names.get('fork_boot_l'), bootR = names.get('fork_boot_r'), steer = names.get('rig_steer');
check(bootL && bootR && steer, 'boot / steer nodes missing');
check(bootL.geometry === bootR.geometry, 'L/R boots must share one geometry (one pass drives both legs)');
const geo = bootL.geometry;
const sy = bootL.scale.y;
geo.computeBoundingBox();
const botU = geo.boundingBox.min.y, topU = geo.boundingBox.max.y;
const PLEAT_M = (topU - botU) * sy - 2 * CUFF_M;
check(PLEAT_M > 0.235, `pleated span ${fmt(PLEAT_M)} m must cover bottom-out 0.235 m`);

// ── pristine decoded rest pose before the deformer touches anything ──
const n = geo.attributes.position.count;
const restPos = new Float32Array(n * 3), restNorm = new Float32Array(n * 3);
for (let i = 0; i < n; i++) {
  restPos[i * 3] = geo.attributes.position.getX(i); restPos[i * 3 + 1] = geo.attributes.position.getY(i); restPos[i * 3 + 2] = geo.attributes.position.getZ(i);
  restNorm[i * 3] = geo.attributes.normal.getX(i); restNorm[i * 3 + 1] = geo.attributes.normal.getY(i); restNorm[i * 3 + 2] = geo.attributes.normal.getZ(i);
}

// independent thresholds / weight rule
const zoneU = CUFF_M / sy, yLo = botU + zoneU, yHi = topU - zoneU, spanU = yHi - yLo;
const weightOf = (y) => (y <= yLo ? 1 : y >= yHi ? 0 : (yHi - y) / spanU);
const bottomI = [], topI = [], midI = [];
for (let i = 0; i < n; i++) { const y = restPos[i * 3 + 1]; (y <= yLo ? bottomI : y >= yHi ? topI : midI).push(i); }
check(bottomI.length && topI.length && midI.length, 'expected cuff + pleat vertices');

const gai = forkGaiters({ partById: new Map([['fork_boot_l', { object: bootL }], ['fork_boot_r', { object: bootR }]]) });
const pos = geo.attributes.position, nrm = geo.attributes.normal;
const box = geo.boundingBox, sph = geo.boundingSphere;
const REST_X0 = box.min.x, REST_X1 = box.max.x, REST_Z0 = box.min.z, REST_Z1 = box.max.z;
check(gai.stats.geometries === 1, `expected 1 shared boot geometry, got ${gai.stats.geometries}`);

// rest: pose, AABB, sphere, normals exactly as decoded from the GLB
assertPose('rest', 0);
assertNormalsRest('rest normals');

// steering re-pivots the steer subtree (a transform on the meshes) and must not touch the boot geometry
steer.rotation.y = 0.4; gai.update(0);
check(pos.array.every((v, k) => Math.abs(v - restPos[k]) < 1e-12), 'steer must not corrupt gaiters');
steer.rotation.y = 0;

assertPose('extension -25 mm', -0.025);
assertNormalsDeformed(-0.025, 'extension normals');

gai.update(-0.020);
gai.update(0.235); assertPose('bottom-out', 0.235); assertNormalsDeformed(0.235, 'bottom-out normals');
gai.update(0.100); assertPose('partial', 0.100);

// over-travel clamps to the pleated span (fold intact), both directions
gai.update(10); check(nrm.array.every(Number.isFinite), "normal finite at full compression"); assertPose('clamp +', PLEAT_M); check(box.min.y < box.max.y, 'fold invert under +clamp');
gai.update(-10);       assertPose('clamp -', -PLEAT_M); check(box.max.y === topU, 'top fixed under -clamp');
gai.update(0);

// non-cumulative: after every pose the rest pose is byte-exact again
assertArray(back(), restPos, 'non-cumulative rest position'); assertNormalsRest('non-cumulative rest normals');
check(Math.abs(box.max.y - topU) < 1e-12 && Math.abs(box.min.y - botU) < 1e-12, 'rest bounds restored');

// no reset slop: a tiny pose change is recomputed from the immutable rest (never accumulated or left stale), and an
// identical repeat is a no-op that keeps the pose exact. Old EPS skipped |delta|<1e-6 and could leave the boot stuck.
gai.update(0.2); const version = pos.version; gai.update(0.2); check(pos.version === version, "no repeat GPU upload");                 // identical repeat: no corruption, still the 0.2 pose
assertPose('repeat unchanged', 0.2);
gai.update(0.2 + 1e-7); check(pos.version === version + 1, "tiny update must run");                           // micro change from 0.2 (old code would swallow it)
assertPose('micro change honoured', 0.2 + 1e-7, 1e-5);
gai.update(0); assertArray(back(), restPos, 'rest after micro pose (no accumulated slop)');
// back to a small-but-representable pose then rest again
gai.update(0.0001); assertPose('0.1 mm stroke', 0.0001, 1e-6);
gai.update(0); assertArray(back(), restPos, 'repeat rest stable');

console.log(`OK fork-gaiters: 1 shared geometry drives both legs; pleat span ${fmt(PLEAT_M)} m`);
console.log(`  rest ${fmt(botU)}..${fmt(topU)} | bottom-out bottom ${fmt(botU + 0.235 / sy)} | extension ${fmt(botU - 0.025 / sy)} (top ${fmt(topU)} fixed)`);
console.log('  tight AABB+sphere, axial-scale normals (exact at rest), pleat-span clamp, no slop: PASS');

// ── helpers ──
function back() { return new Float32Array(pos.array); }
function assertArray(actual, expected, label, tol = 1e-9) {
  for (let i = 0; i < n * 3; i++) check(Math.abs(actual[i] - expected[i]) < tol, `${label}: slot ${i} ${fmt(actual[i])} != ${fmt(expected[i])}`);
}
function assertPosRule(label, d, posTol = 1e-6) {
  const dg = d / sy;
  for (let i = 0; i < n; i++) {
    const i3 = i * 3;
    const exp = restPos[i3 + 1] + dg * weightOf(restPos[i3 + 1]);
    check(Math.abs(pos.array[i3 + 1] - exp) <= posTol, `${label}: vert ${i} y ${fmt(pos.array[i3 + 1])} != ${fmt(exp)} (float32)`);
    check(pos.array[i3] === restPos[i3] && pos.array[i3 + 2] === restPos[i3 + 2], `${label}: x/z drift at ${i}`);
  }
}
function assertBounds(label, d) {
  const dg = d / sy, minY = botU + dg, maxY = topU;
  check(Math.abs(box.min.y - minY) < 1e-9, `${label}: bbox.min.y ${fmt(box.min.y)} != ${fmt(minY)}`);
  check(Math.abs(box.max.y - maxY) < 1e-9, `${label}: bbox.max.y ${fmt(box.max.y)} != ${fmt(maxY)}`);
  check(Math.abs(box.min.x - REST_X0) < 1e-9 && Math.abs(box.max.x - REST_X1) < 1e-9 && box.min.z === REST_Z0 && box.max.z === REST_Z1, `${label}: bbox x/z drifted`);
  const cx = (REST_X0 + REST_X1) / 2, cy = (minY + maxY) / 2, cz = (REST_Z0 + REST_Z1) / 2;
  const r = Math.hypot(REST_X1 - REST_X0, maxY - minY, REST_Z1 - REST_Z0) / 2;
  check(Math.abs(sph.center.x - cx) < 1e-9 && Math.abs(sph.center.y - cy) < 1e-9 && Math.abs(sph.center.z - cz) < 1e-9, `${label}: sphere center ${fmt(sph.center.y)} != ${fmt(cy)}`);
  check(Math.abs(sph.radius - r) < 1e-9, `${label}: sphere radius ${fmt(sph.radius)} != ${fmt(r)}`);
}
function assertPose(label, d, posTol = 1e-6) {
  gai.update(d);
  assertPosRule(label, d, posTol);
  assertBounds(label, d);
}
function assertNormalsRest(label) {
  for (let i = 0; i < n * 3; i++) check(Math.abs(nrm.array[i] - restNorm[i]) < 1e-9, `${label}: slot ${i} ${fmt(nrm.array[i])} != rest ${fmt(restNorm[i])}`);
}
function assertNormalsDeformed(deltaM, label) {
  const S = 1 - (deltaM / sy) / spanU, invS = 1 / S, tol = 5e-3;
  for (const i of midI) {   // pleats: normalize(nx, ny/S, nz)
    const i3 = i * 3, ny = restNorm[i3 + 1] * invS, il = 1 / Math.hypot(restNorm[i3], ny, restNorm[i3 + 2]);
    for (const [j, ex] of [[0, restNorm[i3] * il], [1, ny * il], [2, restNorm[i3 + 2] * il]])
      check(Math.abs(nrm.array[i3 + j] - ex) < tol, `${label}: pleat n_${'xyz'[j]} ${fmt(nrm.array[i3 + j])} != ${fmt(ex)}`);
  }
  for (const i of [...bottomI, ...topI]) {   // cuffs: pure translation, normals unchanged
    const i3 = i * 3;
    for (let j = 0; j < 3; j++) check(Math.abs(nrm.array[i3 + j] - restNorm[i3 + j]) < 1e-6, `${label}: cuff normal drifted at ${i},${j}`);
  }
}
