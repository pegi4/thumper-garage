// Compare the projected vertices and normals to a raw Three.js ray per vertex.
// PRIMITIVE_TEST_SOURCE can also select an archived source tree.
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BackSide, BoxGeometry, DoubleSide, FrontSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  PlaneGeometry, Raycaster, SphereGeometry, Vector3,
} from 'three';

const source = process.env.PRIMITIVE_TEST_SOURCE ?? 'src';
const { decalPlane } = await import(pathToFileURL(resolve(source, 'core/primitives.js')));

const EPS = 1e-9;
const feq = (a, b, ep = EPS) => Math.abs(a - b) <= ep;
function assertArr(act, exp, label) {
  assert.deepEqual(act, exp, label);
}

function oracle(pristine, mw, targets, { dir = null, offset = 0.0006, maxDist = 0.25 } = {}) {
  const list = (Array.isArray(targets) ? targets : [targets]);
  const meshes = [];
  for (const t of list) t.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const inv = new Matrix4().copy(mw).invert();
  const d = dir ? new Vector3(dir[0], dir[1], dir[2]).normalize()
    : new Vector3(0, 0, -1).transformDirection(mw);
  const rc = new Raycaster();
  const p = pristine.attributes.position;
  const out = new Float32Array(p.array);
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mw);
    rc.set(v.clone().addScaledVector(d, -maxDist), d);
    rc.far = maxDist * 2;
    const hit = rc.intersectObjects(meshes, false)[0];
    if (!hit) continue;
    const q = hit.point.clone().addScaledVector(d, -offset).applyMatrix4(inv);
    out[i * 3] = q.x; out[i * 3 + 1] = q.y; out[i * 3 + 2] = q.z;
  }
  return out;
}

function makeDecal(segW = 8, segH = 4) {
  const m = decalPlane(new MeshBasicMaterial({ side: DoubleSide }), 0.3, 0.12, { segW, segH });
  m.position.set(0.4, 0.1, 0.8);
  m.updateMatrixWorld(true);
  return m;
}

// A plane facing +Z around (0.4, 0.1, z).
function plane({ w = 2, h = 1.5, z = 0, side = FrontSide, layers = 0, visible = true, drawRange } = {}) {
  const g = new PlaneGeometry(w, h);
  if (drawRange != null) g.setDrawRange(0, drawRange);
  const m = new Mesh(g, new MeshBasicMaterial({ side }));
  m.position.set(0.4, 0.1, z);
  if (layers) m.layers.set(layers);
  m.visible = visible;
  m.updateMatrixWorld(true);
  return m;
}

// Run conformTo on `dec` and compare positions, normals and bounds against the oracle, exactly.
function run(dec, targets, opts) {
  const pristine = dec.geometry.clone();
  const mw = dec.matrixWorld.clone();
  dec.conformTo(targets, opts);
  const exp = oracle(pristine, mw, targets, opts);
  const g = dec.geometry;
  assertArr(g.attributes.position.array, exp, 'position');
  const expGeo = pristine.clone();
  expGeo.attributes.position.array.set(exp);
  expGeo.attributes.position.needsUpdate = true;
  expGeo.computeVertexNormals();
  assertArr(g.attributes.normal.array, expGeo.attributes.normal.array, 'normal');
  expGeo.computeBoundingSphere();
  const a = g.boundingSphere, b = expGeo.boundingSphere;
  assert.ok(
    feq(a.center.x, b.center.x) && feq(a.center.y, b.center.y) && feq(a.center.z, b.center.z) && feq(a.radius, b.radius),
    `bounds ${JSON.stringify(a)} vs ${JSON.stringify(b)}`,
  );
  return g;
}

const zs = (g) => { const z = []; for (let i = 0; i < g.attributes.position.count; i++) z.push(g.attributes.position.getZ(i)); return z; };
const moved = (g) => zs(g).filter((z) => !feq(z, 0));

test('transformed target (position+rotation+nonuniform scale) with default -Z direction', () => {
  const t = plane();
  t.rotateY(0.5); t.scale.set(1.25, 1, 0.8); t.updateMatrixWorld(true);
  run(makeDecal(), t, { offset: 0.001, maxDist: 2 });
});

test('nonuniform and negative-scale target with double-sided material', () => {
  const t = plane({ side: DoubleSide });
  t.scale.set(1.4, -0.7, -1); t.updateMatrixWorld(true);
  run(makeDecal(), t, { offset: 0.001, maxDist: 2 });
});

test('rotated projection, boundary hits and lazily computed target bounds', () => {
  const decal = makeDecal(32, 16);
  const flat = plane({ w: .3, h: .12 });
  assert.equal(flat.geometry.boundingSphere, null);
  decal.conformTo(flat, { maxDist: 2 });
  assert.ok(flat.geometry.boundingSphere?.radius > .15);
  run(makeDecal(32, 16), flat, { maxDist: 2 });
  const angled = makeDecal(19, 9);
  angled.rotateZ(.311);
  angled.updateMatrixWorld(true);
  const t = plane({ w: .8, h: .27, z: .12 });
  t.rotateX(-.23);
  t.updateMatrixWorld(true);
  const g = run(angled, t, { dir: [.39, -.13, -1], maxDist: 2 });
  assert.ok(moved(g).length > 0 && moved(g).length < g.attributes.position.count);
});

test('instance transforms and morph targets use the mesh-specific raycast', () => {
  const instanced = new InstancedMesh(new PlaneGeometry(.25, .6), new MeshBasicMaterial(), 2);
  instanced.setMatrixAt(0, new Matrix4().makeTranslation(.29, .1, .2));
  instanced.setMatrixAt(1, new Matrix4().makeTranslation(.53, .1, .44));
  instanced.updateMatrixWorld(true);
  const actual = run(makeDecal(), instanced, { maxDist: 2 });
  assert.equal(new Set(moved(actual)).size, 2);
  const m = plane();
  const attr = m.geometry.attributes.position.clone();
  for (let i = 0; i < attr.count; i++) attr.setZ(i, .2 + i * .05);
  m.geometry.morphAttributes.position = [attr];
  m.updateMorphTargets();
  m.morphTargetInfluences[0] = .7;
  run(makeDecal(), m, { maxDist: 2 });
});

test('indexed and non-indexed targets give identical projection', () => {
  const idx = plane(), non = plane();
  non.geometry = non.geometry.toNonIndexed();
  const a = run(makeDecal(), idx, { offset: 0.001, maxDist: 2 });
  const b = run(makeDecal(), non, { offset: 0.001, maxDist: 2 });
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
});

test('draw groups, transformed boxes and dense overlapping sheets', () => {
  const box = new Mesh(new BoxGeometry(.35, .15, .12),
    Array.from({ length: 6 }, (_, i) => new MeshBasicMaterial({ side: i & 1 ? BackSide : FrontSide })));
  box.position.set(.4, .1, .2);
  box.rotation.set(.02, .25, -.07);
  box.geometry.computeBoundingBox();
  box.updateMatrixWorld(true);
  run(makeDecal(12, 8), box, { maxDist: 1 });
  box.material = new MeshBasicMaterial({ side: DoubleSide });
  run(makeDecal(12, 8), box, { maxDist: 1 });
  // Dense overlap exceeds the projector's scratch budget. The fallback
  // must still consider the last sheet, which is the closest one.
  const sheets = Array.from({ length: 170 }, (_, i) => plane({ z: .001 * i }));
  const g = run(makeDecal(4, 2), sheets, { maxDist: 2 });
  assert.ok(zs(g).every(z => feq(z, .169 + .0006 - .8, 1e-6)));
});

test('changing matrices, material sides and curved targets between projections', () => {
  const shell = new Mesh(new SphereGeometry(.3, 23, 18), new MeshBasicMaterial());
  shell.geometry.computeBoundingBox();
  for (let i = 0; i < 16; i++) {
    shell.position.set(.28 + .02 * i, .06, .3);
    shell.rotation.set(.27 * i, -.093 * i, -.06 * i);
    shell.scale.set(i % 2 ? -1 : 1, .46 + .08 * i, .85);
    shell.material.side = [FrontSide, BackSide, DoubleSide][i % 3];
    shell.updateMatrixWorld(true);
    const decal = makeDecal(11, 6);
    decal.rotateY(.021 * i);
    decal.updateMatrixWorld(true);
    run(decal, [shell, plane({ z: -.1 })], { maxDist: .9 });
  }
});

test('front/back/double-sided target materials control which faces receive hits', () => {
  // Plane faces +Z (toward the decal above it): FrontSide and DoubleSide hit, BackSide culls.
  run(makeDecal(), plane({ z: 0.4 }), { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  run(makeDecal(), plane({ z: 0.4, side: DoubleSide }), { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  const culled = run(makeDecal(), plane({ z: 0.4, side: BackSide }), { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  assert.deepEqual(zs(culled).every((z) => feq(z, 0)), true, 'BackSide plane must be culled; no vertex moves');
});

test('partial and zero draw ranges only cast against the enabled triangles', () => {
  // Small 4x4 grid target the same size as the decal: corners hit, so zero triangles → no movement.
  const zr = run(makeDecal(8, 4), plane({ w: 0.3, h: 0.12, drawRange: 0 }), { offset: 0.001, maxDist: 2 });
  assert.deepEqual(zs(zr).every((z) => feq(z, 0)), true, 'zero draw range must leave every vertex unchanged');
  const g = new PlaneGeometry(0.3, 0.12, 4, 4);
  const partial = new Mesh(g, new MeshBasicMaterial({ side: FrontSide }));
  partial.position.set(0.4, 0.1, 0); partial.updateMatrixWorld(true);
  g.setDrawRange(0, 12); // only the first two quads of the 4x4 grid stay enabled
  const pr = run(makeDecal(8, 4), partial, { offset: 0.001, maxDist: 2 });
  assert.ok(moved(pr).length > 0 && moved(pr).length < pr.attributes.position.count, 'partial draw range must move only some vertices');
});

test('groups, custom raycast override, invisible blockers and excludable layers', () => {
  const grp = new Group();
  const far = plane({ z: 0 });                       // visible floor
  const layerBox = new Mesh(new BoxGeometry(0.4, 0.2, 0.1), new MeshBasicMaterial({ side: DoubleSide }));
  layerBox.position.set(0.4, 0.1, 0.12); layerBox.layers.set(1); layerBox.updateMatrixWorld(true); // skipped (not layer 0)
  const invisibleBox = new Mesh(new BoxGeometry(0.4, 0.2, 0.1), new MeshBasicMaterial({ side: DoubleSide }));
  invisibleBox.position.set(0.4, 0.1, 0.22); invisibleBox.visible = false; invisibleBox.updateMatrixWorld(true); // visible ignored
  grp.add(far, layerBox, invisibleBox);
  const zg = run(makeDecal(), grp, { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  // invisible box top is at z=0.27 → conformed local z ≈ 0.27+0.001-0.8 = -0.529; neither the
  // nearer layer-1 box (-0.679) nor the far floor (-0.799) is hit.
  for (const z of moved(zg)) assert.ok(feq(z, -0.529, 1e-3), `conformed to invisible blocker depth, got ${z}`);

  // Custom raycast override collapses the whole decal onto the synthetic hit point.
  const fake = new Mesh(new SphereGeometry(4), new MeshBasicMaterial({ side: DoubleSide }));
  fake.raycast = (_rc, hits) => hits.push({ point: new Vector3(0.4, 0.1, 0.05), distance: 0.1, face: null, object: fake });
  const zf = run(makeDecal(), fake, { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  const pos = zf.attributes.position;
  for (let i = 1; i < pos.count; i++) {
    for (let c = 0; c < 3; c++) assert.ok(feq(pos.getComponent(i, c), pos.getComponent(0, c)), 'fake raycast must collapse every vertex to the same point');
  }
});

test('coincident surfaces, nearer-vs-farther hits, curved target, outer edges and maxDist', () => {
  // Coincident coplanar surfaces resolve through the same distance sort.
  const a = plane({ z: 0.3 }), b = plane({ z: 0.3 });
  run(makeDecal(), [a, b], { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  // A nearer surface wins over a farther one.
  const near = plane({ z: 0.45 });
  const zn = run(makeDecal(), [a, near], { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  for (const z of moved(zn)) assert.ok(Math.abs(z - (0.45 + 0.001 - 0.8)) < 1e-3, 'nearer surface is hit first');

  // Curved target: all vertices within a generous maxDist project onto the sphere.
  const sphere = new Mesh(new SphereGeometry(0.4, 16, 12), new MeshBasicMaterial({ side: DoubleSide }));
  sphere.position.set(0.4, 0.1, 0.35); sphere.updateMatrixWorld(true);
  run(makeDecal(12, 8), sphere, { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });

  // Outer edges: target smaller than the decal footprint → corner vertices miss the surface entirely.
  const small = plane({ w: 0.16, h: 0.06, z: 0, side: DoubleSide });
  const ze = run(makeDecal(8, 4), small, { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  assert.ok(moved(ze).length > 0 && moved(ze).length < ze.attributes.position.count, 'only overlapped vertices move');

  // maxDist bound: target at 0.8 is unreachable at maxDist 0.15 → nothing moves; reachable at 2 → all move.
  const unreachable = run(makeDecal(), plane(), { dir: [0, 0, -1], offset: 0.001, maxDist: 0.15 });
  assert.deepEqual(zs(unreachable).every((z) => feq(z, 0)), true, 'beyond maxDist: every vertex is unchanged');
  const reachable = run(makeDecal(), plane(), { dir: [0, 0, -1], offset: 0.001, maxDist: 2 });
  assert.equal(moved(reachable).length, reachable.attributes.position.count, 'within maxDist: every vertex conforms');
});
