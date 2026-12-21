// Standalone node test for the 2021 Aprilia SX 125 cockpit/controls/foot hardware.
// Run: node tools/sx125-controls-test.mjs
// Uses a stub chassis if sx125/chassis.js is absent or incomplete; no network,
// browser, installs or external sends.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { makeLayout, V } from '../src/bikes/sx125/layout.js';
import { buildControls, poseControls } from '../src/bikes/sx125/controls.js';
import { applyFiche } from '../src/bikes/sx125/oem.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
const finiteVec = (v, label) => {
  assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), label);
};
const world = (o) => o.getWorldPosition(new THREE.Vector3());

const L = makeLayout();
const b = new BikeModel({ id: 'sx125', name: 'Aprilia SX 125 controls stub' });
const steer = b.rig.steer = b.node('steer', b.root, L.headTop.toArray());
steer.rotation.z = L.rake;
const slider = b.rig.forkSlider = b.node('forkSlider', steer);
const toSteer = (p) => p.clone().sub(L.headTop).applyAxisAngle(V(0, 0, 1), -L.rake);
const steered = b.node('steered', steer, toSteer(V(0, 0)).toArray());
steered.rotation.z = -L.rake;
const frontWheel = b.rig.frontWheel = b.node('frontWheel', slider, toSteer(L.frontAxle).toArray());
b.rig.engine = b.node('engine', b.root);
const swingarm = b.rig.swingarm = b.node('swingarm', b.root, L.pivot.toArray());
const armLen = L.pivot.distanceTo(L.rearAxle);
const rearWheel = b.rig.rearWheel = b.node('rearWheel', swingarm, [-armLen, 0, 0]);
void frontWheel; void rearWheel;

// Stub chassis contract points (matching SM 610 conventions).
const ctx = {
  b, L, C: {}, S: {},
  toSteer, steered,
  // tripleClamp top: thickness .022, riser .035, bar diameter .0286, barX .025
  barCenter: V(.025, .011 + .035 + .0143, 0),
  // steer-local front caliper point as provided by sx125/wheels.js in SM convention.
  frontCaliperLocal: toSteer(L.frontAxle).add(V(-.1208, .0556, -.097)),
  add: (def) => b.addPart(def),
  part: (id, name, group, object, explode, desc, material, massKg, parent = b.root) =>
    b.addPart({ id, name, group, object, explode, explodeDelay: .14, parent, info: { desc, material, massKg } }),
};

// Stub rear caliper (chassis/wheels normally owns it) for the rear hose endpoint.
const calObj = new THREE.Group();
calObj.position.set(-armLen, 0, 0);
const calInner = new THREE.Group();
calInner.position.set(.020, .090, .095);
calObj.add(calInner);
b.addPart({
  id: 'rear_caliper', name: 'Stub rear caliper', group: 'brakes', object: calObj,
  explode: [0, 0, 0], parent: swingarm, info: {},
});

Object.assign(b.geometry, {
  wheelbase: L.WB, frontWheelRadius: L.rF, rearWheelRadius: L.rR,
  frontTravel: L.frontTravel, rearTravel: L.rearTravel, rakeDeg: L.rakeDeg, trail: L.trail,
});
b.geometry.frontAxle.copy(L.frontAxle);
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.swingarmPivot.copy(L.pivot);

buildControls(ctx);
assert.ok(ctx.controls, 'controls context created');
b.onPose = (s, model) => poseControls(s, model, ctx);
b.finalize();
b.root.updateMatrixWorld(true);

const part = (id) => {
  const rec = b.partById.get(id);
  assert.ok(rec, `missing part ${id}`);
  return rec.object;
};

// Every registered part has unique ids (BikeModel enforces) and finite transforms.
const expectedIds = [
  'handlebar', 'grip_right', 'grip_left', 'throttle_housing',
  'front_brake_lever', 'front_master_cylinder', 'clutch_lever',
  'switch_left', 'switch_right', 'mirror_left', 'mirror_right',
  'speedometer', 'ignition_switch', 'control_cables', 'cockpit_loom',
  'control_cables_lower', 'front_brake_hose', 'speed_sensor',
  'footpeg_left', 'footpeg_right', 'shift_lever', 'rear_brake_pedal',
  'rear_master_cylinder', 'rear_brake_hose_upper', 'rear_brake_hose', 'sidestand',
];
for (const id of expectedIds) {
  const rec = b.partById.get(id);
  assert.ok(rec, `missing expected part ${id}`);
  assert.notEqual(rec.object, undefined, id);
}
for (const p of b.parts) {
  for (const el of p.object.matrixWorld.elements) assert.ok(Number.isFinite(el), `${p.id} matrix finite`);
}
// No lamps owned by controls.
for (const lamp of ['headlight', 'tailLight', 'headlightMask', 'front_signal_left', 'front_signal_right']) {
  assert.ok(!b.partById.has(lamp), `controls must not own ${lamp}`);
}

// Individual pickable parts: brake lever and brake pump are separate objects/parts.
assert.notEqual(part('front_brake_lever'), part('front_master_cylinder'));
assert.equal(b.partById.get('front_brake_lever').parentObject, part('handlebar'));
assert.equal(b.partById.get('front_master_cylinder').parentObject, part('handlebar'));
assert.ok(part('front_master_cylinder').getObjectByName('body'), 'master cylinder body retained');
assert.ok(part('front_brake_lever').getObjectByName('blade'), 'brake lever blade retained');

// OEM IDs align with sx125/oem.js.
applyFiche(b, 0);
for (const [id, partNo] of [
  ['handlebar', '2B008250'], ['front_brake_lever', '2B008249'], ['front_master_cylinder', 'CM074913'],
  ['mirror_right', '2R000359'], ['mirror_left', '2R000353'], ['grip_left', '00H00930071'],
  ['clutch_lever', '2R000446'], ['speedometer', '2D000642'], ['sidestand', '2R000392'],
  ['rear_brake_hose', '2R000361'], ['rear_master_cylinder', '2R000490'],
]) {
  assert.equal(b.partById.get(id).info.partNo, partNo, `${id} OEM part number`);
}

// Handlebar geometry: 820 mm width, clamped in steering risers, steering coherent.
assert.equal(b.partById.get('handlebar').parentObject, steer);
assert.equal(b.partById.get('speedometer').parentObject, steered);
const bar = part('handlebar');
finiteVec(bar.position, 'bar center');
assert.ok(bar.position.distanceTo(ctx.barCenter) < 1e-9, 'bar clamped at ctx.barCenter');
const shell = bar.getObjectByName('bar');
shell.geometry.computeBoundingBox();
const barSize = shell.geometry.boundingBox.getSize(new THREE.Vector3());
assert.ok(barSize.z > .78 && barSize.z < .86, `820 mm bar width, got ${barSize.z}`);
const expectedBarWorld = L.headTop.clone().add(ctx.barCenter.clone().applyAxisAngle(V(0, 0, 1), L.rake));
near(world(bar).distanceTo(expectedBarWorld), 0, 1e-6);
for (const id of ['mirror_left', 'mirror_right', 'speedometer', 'front_brake_lever',
  'front_master_cylinder', 'clutch_lever', 'throttle_housing', 'grip_left', 'grip_right']) {
  let o = part(id);
  let underSteer = false;
  while (o) { if (o === steer) { underSteer = true; break; } o = o.parent; }
  assert.ok(underSteer, `${id} is in steering subtree`);
}
const steerRadius = world(bar).distanceTo(world(steer));
for (const s of [-.45, .45]) {
  b.pose({ steer: s });
  b.root.updateMatrixWorld(true);
  near(world(bar).distanceTo(world(steer)), steerRadius, 1e-6);
  assert.ok(bar.position.distanceTo(ctx.barCenter) < 1e-9, 'bar stays clamped while steering');
  const p = b.partById.get('mirror_right').object;
  finiteVec(world(p), 'mirror steering position');
  finiteVec(world(part('speedometer')), 'dash steering position');
}
b.pose({ steer: 0 });
b.root.updateMatrixWorld(true);

// Rider anchor grip: right grip point finite and in expected 820 mm bar envelope.
const grip = ctx.controls.grip;
finiteVec(grip, 'grip anchor');
assert.ok(grip.z > .32 && grip.z < .39, `grip z ${grip.z}`);
assert.ok(grip.y > 1.08 && grip.y < 1.30, `grip y ${grip.y}`);
assert.ok(grip.x > .90 && grip.x < 1.12, `grip x ${grip.x}`);
const boxOf = (obj) => new THREE.Box3().setFromObject(obj, true);
const restMirrorTop = Math.max(boxOf(part('mirror_left')).max.y, boxOf(part('mirror_right')).max.y);
const restDashBox = boxOf(part('speedometer'));
const rightGripBox = boxOf(part('grip_right'));
const leftGripBox = boxOf(part('grip_left'));
assert.ok(rightGripBox.max.z > .39 && leftGripBox.min.z < -.39, 'grips at bar ends');
assert.ok(rightGripBox.getCenter(new THREE.Vector3()).z > .32 && leftGripBox.getCenter(new THREE.Vector3()).z < -.32);

// Footpeg anchor near L.peg (rider reference) with pegs outboard on each side.
for (const [id, sign] of [['footpeg_left', -1], ['footpeg_right', 1]]) {
  const box = boxOf(part(id));
  const c = box.getCenter(new THREE.Vector3());
  near(c.z, L.peg.z * sign, .018);
  assert.ok(Math.abs(c.x - L.peg.x) < .04, `${id} x near L.peg`);
  assert.ok(Math.abs(c.y - L.peg.y) < .045, `${id} y near L.peg`);
}

// Control motion: throttle, levers, pedal, shift lever, stand, fork-following lines.
const c = ctx.controls;
assert.ok(part('grip_right').getObjectByName('grip') || part('grip_right'), 'throttle grip present');
const hose0 = part('front_brake_hose').geometry.attributes.position.array.slice();
const sensor0 = part('speed_sensor').geometry.attributes.position.array.slice();
b.pose({
  throttle: 1, frontBrake: 1, clutch: 1, rearBrake: 1, gear: 2,
  sidestand: 1, frontTravel: L.frontTravel, speed: 12, rpm: 8000,
});
b.root.updateMatrixWorld(true);
near(c.throttle.rotation.z, -1.3, 1e-6);
near(c.brakeBlade.rotation.y, -.32, 1e-6);
near(c.clutchBlade.rotation.y, .39, 1e-6);
near(c.brakePedal.rotation.z, -.32, 1e-6);
assert.ok(c.shiftLever.rotation.z >= -.2401 && c.shiftLever.rotation.z < -.019, 'shift lever kicks on gear change');
near(c.stand.rotation.z, -.13, 1e-6);
near(c.stand.rotation.x, .32, 1e-6);
const extendedStand = new THREE.Box3().setFromObject(c.stand, true);
assert.ok(extendedStand.min.z < -.23, 'stand foot swings out to the rider’s left');
assert.ok(Math.abs(extendedStand.min.y) < .008, 'stand foot reaches the road');
assert.ok(part('grip_right').getObjectByName('grip'), 'grip mesh stays on throttle pivot');
// Throttle group rotates under the fixed mount.
near(c.throttle.rotation.z, -1.3, 1e-6);
// Fork lines follow 240 mm travel through dynamic buffers.
const hose1 = part('front_brake_hose').geometry.attributes.position.array;
const sensor1 = part('speed_sensor').geometry.attributes.position.array;
let dh = 0, ds = 0;
for (let i = 0; i < hose1.length; i++) dh = Math.max(dh, Math.abs(hose1[i] - hose0[i]));
for (let i = 0; i < sensor1.length; i++) ds = Math.max(ds, Math.abs(sensor1[i] - sensor0[i]));
assert.ok(dh > .05, `front brake hose follows travel (${dh})`);
assert.ok(ds > .05, `speed sensor lead follows travel (${ds})`);
for (const arr of [hose1, sensor1]) for (const v of arr) assert.ok(Number.isFinite(v), 'fork line finite');
// Neutral display path and no-DOM guard.
b.pose({ gear: 0, frontTravel: 0, throttle: 0, frontBrake: 0, clutch: 0, rearBrake: 0, sidestand: 0, speed: 0 });
b.root.updateMatrixWorld(true);
near(c.throttle.rotation.z, 0, 1e-6);
near(c.brakeBlade.rotation.y, 0, 1e-6);
near(c.clutchBlade.rotation.y, 0, 1e-6);
near(c.stand.rotation.z, -1.80, 1e-6);

// Full-pose finite sweep, including steering clamp range and suspension travel.
// Read the actual swept cross sections, excluding the repeated seam vertex.
const hose = part('front_brake_hose');
const { tubularSegments, radialSegments } = hose.geometry.parameters;
function hoseCenters() {
  const pos = hose.geometry.attributes.position;
  return Array.from({length: tubularSegments + 1}, (_, i) => {
    const center = V(0, 0);
    for (let j = 0; j < radialSegments; j++) {
      center.add(V(0, 0).fromBufferAttribute(pos, i * (radialSegments + 1) + j));
    }
    return center.divideScalar(radialSegments);
  });
}
const lineLength = path => path.slice(1).reduce((sum, p, i) => sum + p.distanceTo(path[i]), 0);
const extended = hoseCenters();
const eye = V(.084, -.182, -.103);
assert.ok(hose.children.length, 'lower yoke guide attached to hydraulic line');
let prevStand = c.stand.rotation.z;
let standSteps = 0;
for (let i = 0; i <= 24; i++) {
  const t = i / 24;
  b.pose({
    steer: (t - .5) * 70 * Math.PI / 180,
    frontTravel: t * L.frontTravel,
    rearTravel: t * L.rearTravel,
    crankAngle: t * 4 * Math.PI,
    throttle: t, clutch: t, frontBrake: t, rearBrake: t,
    gear: (i % 4) + 1, sidestand: t,
    speed: t * 30, rpm: t * 10000, rearWheelAngle: -t * 4,
  });
  b.root.updateMatrixWorld(true);
  const centers = hoseCenters();
  near(centers[0].distanceTo(extended[0]), 0);
  near(centers.at(-1).distanceTo(ctx.frontCaliperLocal.clone().add(V(0, t * L.frontTravel))), 0);
  assert.ok(centers.some(p => p.distanceTo(eye) < .001), 'hose passes through fixed guide');
  near(lineLength(centers), lineLength(extended), .008);
  for (const p of centers) {
    if (p.y < eye.y) assert.ok(p.x < .115, 'hose follows slider behind fender nose');
    if (Math.abs(p.z) < .056) assert.ok(p.y > .090, 'hose clears instrument face');
  }
  // Sample helmet camera offsets and trace up to the face of the LCD.
  for (const x of [.55, .85]) for (const z of [-.06, .06]) {
    const view = V(x, 1.60, z);
    for (const u of [-.018, 0, .018]) for (const v of [-.036, 0, .036]) {
      const target = part('speedometer').localToWorld(V(u, .018, v));
      const ray = new THREE.Raycaster(view, target.clone().sub(view).normalize(), 0, view.distanceTo(target));
      assert.equal(ray.intersectObject(hose).length, 0, 'dashboard sightline');
    }
  }
  if (c.stand.rotation.z > prevStand + 1e-6) standSteps++;
  prevStand = c.stand.rotation.z;
  for (const p of b.parts) {
    for (const el of p.object.matrixWorld.elements) assert.ok(Number.isFinite(el), `${p.id} finite at t=${t}`);
  }
}
assert.ok(standSteps > 0, 'sidestand rotation rises from folded-up to down');
for (const id of ['handlebar', 'mirror_left', 'mirror_right', 'footpeg_left', 'shift_lever',
  'rear_brake_pedal', 'sidestand', 'front_brake_hose', 'rear_brake_hose']) {
  const box = boxOf(part(id));
  assert.ok(Number.isFinite(box.min.x) && Number.isFinite(box.max.y) && Number.isFinite(box.max.z), `${id} bounds finite`);
}

// Explode every controls part individually and restore.
b.setExplode(1);
for (const id of expectedIds) {
  const rec = b.partById.get(id);
  assert.ok(rec.object.position.distanceTo(rec.basePos) > .001, `${id} explodes independently`);
}
b.setExplode(0);
for (const id of expectedIds) {
  const rec = b.partById.get(id);
  near(rec.object.position.distanceTo(rec.basePos), 0, 1e-6);
}

console.log('SX 125 controls, cockpit, foot hardware and steering/lever motion passed', {
  parts: expectedIds.length,
  barWidth: +barSize.z.toFixed(4),
  grip: grip.toArray().map((v) => +v.toFixed(3)),
  mirrorTop: +restMirrorTop.toFixed(3),
  dashCenter: restDashBox.getCenter(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)),
});
