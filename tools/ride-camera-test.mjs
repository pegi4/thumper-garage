// Node-only regression test for RideCamera's Free orbit mode.
// Run with: node tools/ride-camera-test.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RideCamera } from '../src/sim/camera.js';
import tomos from '../src/bikes/tomos_apn6.js';

const DT = 1 / 60;
const GARAGE_MAX_POLAR = Math.PI / 2 + 0.22;
const FLOOR_EYE = 0.07;
const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Minimal OrbitControls stand-in with a real target vector. */
class ControlsStub {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3();
    this.enabled = true;
    this.autoRotate = false;
    this.maxPolarAngle = GARAGE_MAX_POLAR;
    this.updates = 0;
  }
  update() {
    this.updates++;
    if (!this.enabled) return false;
    const off = new THREE.Vector3().subVectors(this.camera.position, this.target);
    if (off.lengthSq() < 1e-20) return false;
    const spherical = new THREE.Spherical().setFromVector3(off);
    spherical.phi = Math.min(Math.max(spherical.phi, 0.002), Math.min(this.maxPolarAngle, Math.PI - 0.002));
    off.setFromSpherical(spherical);
    this.camera.position.copy(this.target).add(off);
    this.camera.lookAt(this.target);
    return true;
  }
  /** User orbit input, as a change in spherical offset around the current target. */
  orbit(dTheta = 0, dPhi = 0, dRadius = 0) {
    const off = new THREE.Vector3().subVectors(this.camera.position, this.target);
    const s = new THREE.Spherical().setFromVector3(off);
    s.theta += dTheta;
    s.phi = Math.min(Math.max(s.phi + dPhi, 0.002), Math.PI - 0.002);
    s.radius = Math.max(1.5, s.radius + dRadius);
    off.setFromSpherical(s);
    this.camera.position.copy(this.target).add(off);
    this.camera.lookAt(this.target);
  }
}

/** Viewer stub reproducing the garage studio camera limits. */
class ViewerStub {
  constructor(camera, controls, panBox) {
    this.camera = camera;
    this.controls = controls;
    this._panBox = panBox;
    this._cameraLocked = false;
    this.continuous = false;
    this.renders = 0;
    this._fly = null;
  }
  setCameraLocked(b) {
    this._cameraLocked = b;
    this.continuous = b;
    this.controls.enabled = !b;
    if (b) { this._fly = null; this.controls.autoRotate = false; }
  }
  _clampTarget() {
    const pb = this._panBox;
    if (!pb) return;
    const t = this.controls.target;
    const cx = Math.min(Math.max(t.x, pb.min.x), pb.max.x);
    const cy = Math.min(Math.max(t.y, pb.min.y), pb.max.y);
    const cz = Math.min(Math.max(t.z, pb.min.z), pb.max.z);
    const dx = cx - t.x, dy = cy - t.y, dz = cz - t.z;
    if (dx || dy || dz) {
      t.set(cx, cy, cz);
      this.camera.position.x += dx;
      this.camera.position.y += dy;
      this.camera.position.z += dz;
    }
  }
  _applyOrbitLimits() {
    const c = this.controls;
    const r = Math.max(1e-3, this.camera.position.distanceTo(c.target));
    const cosMax = Math.min(1, Math.max(-1, (FLOOR_EYE - c.target.y) / r));
    c.maxPolarAngle = Math.min(GARAGE_MAX_POLAR, Math.acos(cosMax));
  }
  /** One studio frame while unlocked; locked frames still count as rendered. */
  frame(dt) {
    if (!this._cameraLocked) {
      if (this._fly) return;
      this._clampTarget();
      this._applyOrbitLimits();
      this.controls.update(dt);
      if (this.camera.position.y < FLOOR_EYE) this.camera.position.y = FLOOR_EYE;
    }
    if (this.continuous) this.renders++;
  }
}

const panBox = new THREE.Box3(new THREE.Vector3(-0.8, 0.02, -0.8), new THREE.Vector3(1.2, 2.0, 0.8));

function makeRig(geometry, { heightAt = () => 0, pan = panBox } = {}) {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 1000);
  const controls = new ControlsStub(camera);
  const viewer = new ViewerStub(camera, controls, pan);
  const world = { heightAt };
  const cam = new RideCamera({ camera, controls, viewer });
  const pose = { pos: new THREE.Vector3(), yaw: 0 };
  const phys = {
    pos: pose.pos, yaw: 0, speed: 0, yawRate: 0, drift: 0,
    vel: new THREE.Vector3(), grounded: true, airTime: 0, crashed: false,
  };
  const root = new THREE.Object3D();
  const ctx = {
    root, phys, world, model: { geometry },
    pose,
  };
  return { camera, controls, viewer, cam, pose, phys, root, ctx, world };
}

const noNaN = (v, what) => {
  assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `${what} has NaN/Infinity: ${v.toArray()}`);
};
const assertCameraFinite = (rig, label) => {
  noNaN(rig.camera.position, `${label}: camera.position`);
  noNaN(rig.controls.target, `${label}: controls.target`);
  noNaN(new THREE.Vector3().setFromMatrixPosition(rig.camera.matrixWorld), `${label}: camera world`);
  assert.ok(rig.camera.quaternion.toArray().every(Number.isFinite), `${label}: camera quaternion`);
  assert.ok(Number.isFinite(rig.cam.look.x + rig.cam.look.y + rig.cam.look.z), `${label}: cam.look`);
};
const offset = (rig) => new THREE.Vector3().subVectors(rig.camera.position, rig.controls.target);
const targetError = (rig) => {
  const f = new THREE.Vector3(rig.pose.pos.x, rig.pose.pos.y + 0.3, rig.pose.pos.z);
  return rig.controls.target.distanceTo(f);
};

// Two bike geometries: the built APN 6 model and the XR650L hard-point geometry
// (the XR650L model build draws canvas decals, which is unnecessary for a camera test).
const geometries = [
  ['tomos_apn6', tomos.build().geometry],
  ['xr650l', {
    wheelbase: 1.435,
    seat: new THREE.Vector3(0.5, 0.945, 0),
    grip: new THREE.Vector3(0.72, 1.06, 0.32),
    footpeg: new THREE.Vector3(0.36, 0.33, 0.19),
  }],
];

for (const [name, geometry] of geometries) {
  // ── Chase framing: a hard corner, a jump off a bank or an upright phone never pushes the bike out of the picture. ──
  for (const aspect of [390 / 844, 844 / 390, 16 / 9]) for (const turn of [-1, 1]) for (const drop of [0, 3]) {
    const rig = makeRig(geometry), v = new THREE.Vector3(), worst = { x: 0, y: 0 };
    rig.camera.aspect = aspect;
    rig.cam.snap();
    for (let i = 0; i < 240; i++) {
      const speed = 24, yawRate = i > 60 ? turn * Math.min(1.5, (i - 60) * 0.06) : 0;
      rig.pose.yaw += yawRate * DT; rig.phys.yaw = rig.pose.yaw;
      rig.phys.vel.set(Math.cos(rig.pose.yaw) * speed, i > 90 && rig.pose.pos.y > -drop ? -9 : 0, -Math.sin(rig.pose.yaw) * speed);
      rig.pose.pos.addScaledVector(rig.phys.vel, DT);
      rig.phys.speed = speed; rig.phys.yawRate = yawRate; rig.phys.lean = turn * Math.min(0.8, Math.abs(yawRate));
      rig.world.heightAt = () => rig.pose.pos.y - 0.6;
      rig.cam.update(DT, rig.ctx);
      rig.camera.updateMatrixWorld();
      assertCameraFinite(rig, `${name} framing ${i}`);
      v.set(rig.pose.pos.x, rig.pose.pos.y + 0.3, rig.pose.pos.z).project(rig.camera);
      worst.x = Math.max(worst.x, Math.abs(v.x)); worst.y = Math.max(worst.y, Math.abs(v.y));
    }
    assert.ok(worst.x < 0.5 && worst.y < 0.5, `${name} aspect ${aspect.toFixed(2)} turn ${turn} drop ${drop}: bike at ${worst.x.toFixed(2)}, ${worst.y.toFixed(2)} of the half frame`);
  }

  // ── Far from the garage: repeated viewer updates must not pull the orbit target back to the origin. ──
  {
    const rig = makeRig(geometry);
    rig.pose.pos.set(140, 0, -95);
    rig.pose.yaw = 0.7;
    rig.phys.yaw = rig.pose.yaw;
    const prev = rig.cam.setMode('orbit');
    assert.equal(prev, 'chase');
    assert.equal(rig.cam.mode, 'orbit');
    assert.equal(rig.viewer._panBox, null, `${name}: orbit parks the garage pan box`);
    assert.equal(rig.viewer._cameraLocked, true, `${name}: orbit locks the viewer studio camera`);
    assert.equal(rig.viewer.continuous, true, `${name}: orbit requests continuous rendering`);
    assert.equal(rig.controls.enabled, true, `${name}: orbit keeps controls enabled`);
    assert.ok(Math.abs(rig.controls.maxPolarAngle - (Math.PI - 0.05)) < 1e-9, `${name}: orbit raises polar limit`);
    rig.cam.update(DT, rig.ctx);
    rig.viewer.frame(DT);
    const base = offset(rig);
    const startTarget = rig.controls.target.clone();
    const startCam = rig.camera.position.clone();
    noNaN(base, `${name}: initial orbit offset`);
    assert.ok(base.y > 1, `${name}: orbit starts above the bike, not top-down`);
    assert.ok(Math.hypot(base.x, base.z) > 3, `${name}: orbit starts behind-left, not overhead`);

    const speed = 16;
    const yawRate = 0.25;
    for (let i = 0; i < 180; i++) {
      // Curve away across the map while the viewer keeps rendering studio frames.
      rig.pose.yaw += yawRate * DT;
      rig.phys.yaw = rig.pose.yaw;
      rig.pose.pos.x += Math.cos(rig.pose.yaw) * speed * DT;
      rig.pose.pos.z += -Math.sin(rig.pose.yaw) * speed * DT;
      rig.phys.speed = speed;
      rig.phys.yawRate = yawRate;
      rig.cam.update(DT, rig.ctx);
      rig.viewer.frame(DT);
      assertCameraFinite(rig, `${name} moving frame ${i}`);
      assert.ok(targetError(rig) < 1e-6, `${name} frame ${i}: orbit target follows bike (err ${targetError(rig)})`);
      assert.ok(rig.controls.target.distanceTo(new THREE.Vector3(0, 0.3, 0)) > 150, `${name} frame ${i}: target left the garage`);
      const o = offset(rig);
      assert.ok(o.distanceTo(base) < 1e-5, `${name} frame ${i}: camera offset stable (${o.toArray()} vs ${base.toArray()})`);
      const dir = rig.camera.getWorldDirection(new THREE.Vector3());
      const want = new THREE.Vector3().subVectors(rig.controls.target, rig.camera.position).normalize();
      assert.ok(dir.dot(want) > 0.9999, `${name} frame ${i}: camera keeps looking at the bike`);
    }
    assert.ok(rig.camera.position.distanceTo(startCam) > 20, `${name}: camera actually travelled with the bike`);
    assert.ok(rig.controls.target.distanceTo(startTarget) > 20, `${name}: target actually travelled with the bike`);
    assert.ok(rig.viewer.renders >= 181, `${name}: viewer rendered every orbit frame`);
    const finalOffset = offset(rig);
    assert.ok(finalOffset.y > 1 && finalOffset.y < 2, `${name}: orbit did not ratchet upward/top-down`);
  }

  // ── Low terrain below the garage floor: no floor/polar pinning, stable offset, terrain clearance. ──
  {
    const low = -12;
    const rig = makeRig(geometry, { heightAt: () => low });
    rig.pose.pos.set(360, low, -220);
    rig.pose.yaw = -0.4;
    rig.phys.yaw = rig.pose.yaw;
    rig.cam.setMode('orbit');
    rig.cam.update(DT, rig.ctx);
    rig.viewer.frame(DT);
    const base = offset(rig);
    assert.ok(rig.camera.position.y < FLOOR_EYE - 1, `${name}: low-terrain orbit is not pinned to garage floor`);
    for (let i = 0; i < 90; i++) {
      rig.pose.pos.x += 0.25;
      rig.pose.pos.z += 0.12;
      rig.cam.update(DT, rig.ctx);
      rig.viewer.frame(DT);
      assertCameraFinite(rig, `${name} low frame ${i}`);
      assert.ok(rig.camera.position.y >= low + 0.3 - 1e-6, `${name} low frame ${i}: terrain clearance`);
      assert.ok(offset(rig).distanceTo(base) < 1e-5, `${name} low frame ${i}: offset stable below garage floor`);
      assert.ok(targetError(rig) < 1e-6, `${name} low frame ${i}: target tracks bike on low terrain`);
    }
  }

  // ── Ridge under the lens: terrain lift clears the hill but does not ratchet. ──
  {
    const heightAt = (x, z) => 5 * Math.exp(-((x - 10) ** 2) / 8 - ((z + 2.6) ** 2) / 0.8);
    const rig = makeRig(geometry, { heightAt });
    rig.cam.setMode('orbit');
    rig.cam.update(DT, rig.ctx);
    rig.viewer.frame(DT);
    const base = offset(rig);
    let maxLift = 0;
    for (let i = 0; i < 240; i++) {
      rig.pose.pos.x += 0.32; // ~19.2 m/s, from 0 to ~77 m
      rig.cam.update(DT, rig.ctx);
      rig.viewer.frame(DT);
      assertCameraFinite(rig, `${name} ridge frame ${i}`);
      const ground = heightAt(rig.camera.position.x, rig.camera.position.z);
      assert.ok(rig.camera.position.y >= ground + 0.3 - 1e-5,
        `${name} ridge frame ${i}: camera clear of terrain (${rig.camera.position.y} < ${ground + 0.3})`);
      maxLift = Math.max(maxLift, offset(rig).y - base.y);
      assert.ok(targetError(rig) < 1e-6, `${name} ridge frame ${i}: target follows bike`);
    }
    assert.ok(maxLift > 2, `${name}: ridge actually forced terrain lift (${maxLift})`);
    const end = offset(rig);
    assert.ok(Math.abs(end.y - base.y) < 1e-4, `${name}: per-frame lift is not cumulative (end offset y ${end.y} vs ${base.y})`);
    assert.ok(Math.hypot(end.x - base.x, end.z - base.z) < 1e-4, `${name}: horizontal orbit offset unchanged over ridge`);
    assert.ok(end.y > 0.5, `${name}: camera not stranded high after hill`);
  }

  // ── Teleport/reset: orbit snaps behind-left of the bike at its new location. ──
  {
    const rig = makeRig(geometry);
    rig.pose.pos.set(500, 0, 300);
    rig.pose.yaw = 1.1;
    rig.phys.yaw = rig.pose.yaw;
    rig.cam.setMode('orbit');
    rig.cam.update(DT, rig.ctx);
    rig.viewer.frame(DT);
    // A small move keeps the user's orbit.
    rig.pose.pos.x += 0.25;
    rig.cam.update(DT, rig.ctx);
    rig.viewer.frame(DT);
    // Teleport far away (delta >= 20 m triggers the reset path).
    rig.pose.pos.set(-420, 18, 610);
    rig.pose.yaw = -1.9;
    rig.phys.yaw = rig.pose.yaw;
    rig.cam.update(DT, rig.ctx);
    rig.viewer.frame(DT);
    assertCameraFinite(rig, `${name} teleport`);
    assert.ok(targetError(rig) < 1e-6, `${name}: teleport moves orbit target to bike`);
    let o = offset(rig);
    const resetDist = Math.hypot(4.2, 2.6, 1.3);
    assert.ok(Math.abs(o.length() - resetDist) < 1e-4, `${name}: teleport resets standard behind-left offset (${o.length()})`);
    assert.ok(o.y > 1 && o.y < 1.6, `${name}: teleport reset is not top-down`);
    // Explicit snap/reset must also re-seat the camera on the bike.
    rig.pose.pos.set(30, 4, -40);
    rig.pose.yaw = 0.3;
    rig.phys.yaw = rig.pose.yaw;
    rig.cam.snap();
    rig.cam.update(DT, rig.ctx);
    rig.viewer.frame(DT);
    assert.ok(targetError(rig) < 1e-6, `${name}: snap reset follows target`);
    o = offset(rig);
    assert.ok(Math.abs(o.length() - resetDist) < 1e-4, `${name}: snap reset restores standard offset`);
    noNaN(o, `${name}: post-reset offset`);
  }
}

// ── Pan box and polar limit restoration on exit, next mode and dispose. ──
for (const [label, leave] of [
  ['setMode(chase)', (rig) => rig.cam.setMode('chase')],
  ['next()', (rig) => rig.cam.next()],
  ['dispose()', (rig) => rig.cam.dispose()],
]) {
  const rig = makeRig(geometries[0][1]);
  const originalPan = rig.viewer._panBox;
  assert.equal(rig.controls.maxPolarAngle, GARAGE_MAX_POLAR);
  rig.cam.setMode('orbit');
  assert.equal(rig.viewer._panBox, null, `${label}: pan box parked in orbit`);
  assert.ok(Math.abs(rig.controls.maxPolarAngle - (Math.PI - 0.05)) < 1e-9, `${label}: polar limit raised in orbit`);
  // Orbiting with the controls updates the polar angle; leaving must still restore the original cap.
  rig.cam.update(DT, rig.ctx);
  rig.controls.orbit(0.35, -0.2, 0.4);
  rig.cam.update(DT, rig.ctx);
  rig.viewer.frame(DT);
  assertCameraFinite(rig, `${label}: orbit input`);
  leave(rig);
  assert.equal(rig.viewer._panBox, originalPan, `${label}: original pan box restored`);
  assert.equal(rig.controls.maxPolarAngle, GARAGE_MAX_POLAR, `${label}: original polar limit restored`);
  assert.equal(rig.cam._parked, null, `${label}: parked state cleared`);
}
// Re-entering orbit must not overwrite the saved garage pan box with null.
{
  const rig = makeRig(geometries[1][1]);
  const originalPan = rig.viewer._panBox;
  rig.cam.setMode('orbit');
  rig.cam.update(DT, rig.ctx);
  rig.cam.setMode('chase');
  assert.equal(rig.viewer._panBox, originalPan);
  rig.cam.setMode('orbit');
  assert.equal(rig.viewer._panBox, null);
  assert.equal(rig.cam._parked.panBox, originalPan);
  rig.cam.dispose();
  assert.equal(rig.viewer._panBox, originalPan);
  assert.equal(rig.controls.maxPolarAngle, GARAGE_MAX_POLAR);
}

console.log(`ride-camera-test: OK (${geometries.map(([n]) => n).join(', ')})`);
