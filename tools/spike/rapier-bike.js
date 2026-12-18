// SPIKE (not wired into the app): an arcade motorcycle on Rapier (@dimforge/rapier3d-compat, Apache-2.0).
// Model = the one recommended in build/ride-design/RESEARCH.md:
//   • one dynamic rigid body (bike+rider) with a low-friction capsule collider (props deflect it),
//   • two ray-cast wheels: spring-damper suspension, tyre forces applied at CoM height,
//   • lateral tyre force = smooth (tanh) saturation of the impulse that would kill the contact
//     point's sideways velocity → generous grip that slides progressively instead of grabbing,
//   • speed-scheduled steering (steer angle shrinks with v² so full input = a constant lateral g),
//   • physics roll held upright by a PD "balance assist"; the visible lean = atan(v·r/g) (render only).
// Coordinates: repo convention +X forward, +Y up, +Z right. yaw + = left.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { SIZE, TREES } from './terrain.js';

let _init = null;
export const initRapier = () => (_init ??= RAPIER.init());

const G = 9.81;
const IDQ = { x: 0, y: 0, z: 0, w: 1 };
const _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3();
const _hp = new THREE.Vector3(), _wf = new THREE.Vector3(), _ws = new THREE.Vector3(), _n = new THREE.Vector3(), _vp = new THREE.Vector3();

export class RapierBike {
  constructor(terrain, { hz = 120, trees = TREES, probe = 'sphere', yawAssist = 4 } = {}) {
    this.probe = probe; // 'sphere' (shape-cast ball) | 'ray'
    this.yawAssist = yawAssist; // 1/s: pulls the yaw rate toward the rider's demand (0 = off)
    this.name = 'rapier';
    this.terrain = terrain;
    this.dt = 1 / hz;
    const world = (this.world = new RAPIER.World({ x: 0, y: -G, z: 0 }));
    world.timestep = this.dt;

    // ── terrain heightfield (1 m cells, internal-edge fix so nothing snags on triangle seams) ──
    const n = SIZE; // subdivisions
    const cell = SIZE / n;
    const heights = new Float32Array((n + 1) * (n + 1));
    // parry: rows ↔ local Z, columns ↔ local X, column-major storage → idx = iz + ix·(n+1).
    // Verified below by ray casts against the analytic function (this.hfError).
    for (let ix = 0; ix <= n; ix++)
      for (let iz = 0; iz <= n; iz++) heights[iz + ix * (n + 1)] = terrain.h(-SIZE / 2 + ix * cell, -SIZE / 2 + iz * cell);
    const hfDesc = RAPIER.ColliderDesc.heightfield(n, n, heights, { x: SIZE, y: 1, z: SIZE }, RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES)
      .setFriction(0.6);
    this.ground = world.createCollider(hfDesc);
    world.step(); // scene queries only see colliders after the first step
    this.hfError = 0;
    for (const [x, z] of [[3.5, -7.25], [41, 12], [-88.5, 60.5], [120, -33]]) {
      const hit = world.castRay(new RAPIER.Ray({ x, y: 50, z }, { x: 0, y: -1, z: 0 }), 200, true);
      const y = hit ? 50 - hit.timeOfImpact : NaN;
      this.hfError = Math.max(this.hfError, Math.abs(y - terrain.h(x, z)));
    }

    // ── props: trees as fixed cylinders, bouncy and frictionless against the bike ──
    for (const [x, z, r] of trees) {
      const y = terrain.h(x, z);
      world.createCollider(RAPIER.ColliderDesc.cylinder(3, r).setTranslation(x, y + 3, z).setFriction(0).setRestitution(0.3));
    }

    // ── bike ──
    this.M = 260; // kg, bike + rider
    this.WB = 1.48;
    this.cfg = {
      reach: 0.75, travel: 0.3, k: 8500, c: 950, // suspension: ray length (rest + tyre radius), spring, damper
      mu: 1.1, latRelax: 0.6, crr: 0.02, CdA: 0.7,
      power: 30000, Fdrive: 3200, Bmax: 3400,
      aLatMax: 9.0, lock: 0.6, // full input asks for ~0.92 g; never more than 34° of bars
      kRoll: 9000, cRoll: 1300, // balance assist (keeps the physics body upright)
    };
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setCcdEnabled(true)
      .setAdditionalMassProperties(this.M, { x: 0, y: 0, z: 0 }, { x: 45, y: 110, z: 110 }, { x: 0, y: 0, z: 0, w: 1 });
    this.body = world.createRigidBody(desc);
    const capRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    world.createCollider(
      RAPIER.ColliderDesc.capsule(0.5, 0.28)
        .setDensity(0)
        .setRotation({ x: capRot.x, y: capRot.y, z: capRot.z, w: capRot.w })
        .setTranslation(0, 0.12, 0)
        .setFriction(0)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
        .setRestitution(0.3),
      this.body,
    );
    // hardpoints (body frame), just below the CoM — forces applied here barely roll the bike
    this.wheels = [
      { name: 'front', p: new THREE.Vector3(0.74, -0.05, 0), steer: true, contact: false, comp: 0, N: 0 },
      { name: 'rear', p: new THREE.Vector3(-0.74, -0.05, 0), steer: false, contact: false, comp: 0, N: 0 },
    ];
    // effective mass at a hardpoint for a lateral impulse (translation + yaw)
    this.meff = 1 / (1 / this.M + 0.74 * 0.74 / 110);
    this.ballR = 0.15;
    this.ball = new RAPIER.Ball(this.ballR);
    this.delta = 0;
    this.lean = 0; // visual lean (render only)
    this.time = 0;
  }

  reset({ x = 0, z = 0, heading = 0, speed = 0 } = {}) {
    const y = this.terrain.h(x, z) + 0.62;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    this.body.setTranslation({ x, y, z }, true);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    const f = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    this.body.setLinvel({ x: f.x * speed, y: 0, z: f.z * speed }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.lean = 0;
  }

  /** inp: { throttle 0..1, brake 0..1, steer -1..1 (+ = right) } — already smoothed by the input layer. */
  step(inp) {
    const { dt, cfg, body } = this;
    const t = body.translation(), q = body.rotation();
    _q.set(q.x, q.y, q.z, q.w);
    const fwd = _f.set(1, 0, 0).applyQuaternion(_q), up = _u.set(0, 1, 0).applyQuaternion(_q), right = _r.set(0, 0, 1).applyQuaternion(_q);
    const v = body.linvel(), w = body.angvel();
    const fhLen = Math.hypot(fwd.x, fwd.z) || 1;
    const u = (v.x * fwd.x + v.z * fwd.z) / fhLen;
    const au = Math.max(Math.abs(u), 1.5);

    // speed-scheduled steering: full input = aLatMax at any speed, kinematic lock at walking pace
    const dMax = Math.min(cfg.lock, Math.atan((cfg.aLatMax * this.WB) / (au * au)));
    this.delta = -inp.steer * dMax; // + steer (right) → negative rotation about up

    let grounded = 0;
    for (const wh of this.wheels) {
      _hp.copy(wh.p).applyQuaternion(_q).add(t);
      let dist = -1;
      if (this.probe === 'ray') {
        const hit = this.world.castRayAndGetNormal(
          new RAPIER.Ray({ x: _hp.x, y: _hp.y, z: _hp.z }, { x: -up.x, y: -up.y, z: -up.z }), cfg.reach, true,
          undefined, undefined, undefined, body);
        if (hit) { dist = hit.timeOfImpact; _n.set(hit.normal.x, hit.normal.y, hit.normal.z); }
      } else {
        // a ball swept down the suspension axis: rolls over seams/edges instead of dropping into them
        const rb = this.ballR;
        const hit = this.world.castShape({ x: _hp.x, y: _hp.y, z: _hp.z }, IDQ, { x: -up.x, y: -up.y, z: -up.z }, this.ball,
          0, cfg.reach - rb, true, undefined, undefined, undefined, body);
        if (hit) {
          dist = hit.time_of_impact + rb;
          _n.set(hit.normal1.x, hit.normal1.y, hit.normal1.z);
          if (_n.dot(up) < 0) _n.negate();
        }
      }
      wh.contact = dist >= 0;
      if (!wh.contact) { wh.N = 0; wh.misses = (wh.misses || 0) + 1; continue; }
      grounded++;
      const comp = cfg.reach - dist;
      const vp = body.velocityAtPoint({ x: _hp.x, y: _hp.y, z: _hp.z });
      _vp.set(vp.x, vp.y, vp.z);
      const compVel = -_vp.dot(up);
      let Fs = cfg.k * comp + cfg.c * compVel;
      if (comp > cfg.travel) Fs += 30 * cfg.k * (comp - cfg.travel); // bump stop
      Fs = Math.max(0, Fs);
      wh.comp = comp; wh.N = Fs;
      // tyre frame on the contact plane
      _wf.copy(fwd);
      if (wh.steer) _wf.applyAxisAngle(up, this.delta);
      _wf.addScaledVector(_n, -_wf.dot(_n)).normalize();
      _ws.crossVectors(_wf, _n).normalize();
      const vf = _vp.dot(_wf), vl = _vp.dot(_ws);
      const muN = cfg.mu * Fs;
      // longitudinal
      let Fx = 0;
      if (!wh.steer) Fx += inp.throttle * Math.min(cfg.Fdrive, cfg.power / Math.max(Math.abs(vf), 3));
      const Fb = inp.brake * cfg.Bmax * (wh.steer ? 0.7 : 0.3);
      Fx -= Math.sign(vf) * Math.min(Fb + cfg.crr * Fs, (Math.abs(vf) * this.meff) / dt);
      Fx = Math.max(-muN, Math.min(muN, Fx));
      // lateral: smooth saturation of the impulse that would cancel the sideways slip
      const cap = Math.max(1e-6, muN * dt * Math.sqrt(Math.max(0.1, 1 - (Fx / Math.max(1, muN)) ** 2)));
      const Jl = cap * Math.tanh((-vl * this.meff * cfg.latRelax) / cap);
      const ix = up.x * Fs * dt + _ws.x * Jl + _wf.x * Fx * dt;
      const iy = up.y * Fs * dt + _ws.y * Jl + _wf.y * Fx * dt;
      const iz = up.z * Fs * dt + _ws.z * Jl + _wf.z * Fx * dt;
      body.applyImpulseAtPoint({ x: ix, y: iy, z: iz }, { x: _hp.x, y: _hp.y, z: _hp.z }, true);
    }
    // aero drag
    const sp = Math.hypot(v.x, v.y, v.z), kd = 0.5 * 1.2 * cfg.CdA * sp * dt;
    body.applyImpulse({ x: -kd * v.x, y: -kd * v.y, z: -kd * v.z }, true);
    // balance assist: hold the physics body upright about its forward axis (lean is visual)
    const a = -Math.asin(Math.max(-1, Math.min(1, right.y)));
    const wr = w.x * fwd.x + w.y * fwd.y + w.z * fwd.z;
    const tau = (-cfg.kRoll * a - cfg.cRoll * wr) * dt;
    body.applyTorqueImpulse({ x: fwd.x * tau, y: fwd.y * tau, z: fwd.z * tau }, true);
    // yaw assist: pull the yaw rate toward what the rider asks for (crisp turn-in, no spin after a knock)
    if (grounded && this.yawAssist > 0) {
      const rDem = (-inp.steer * Math.min(cfg.aLatMax / au, (au * Math.tan(cfg.lock)) / this.WB)) * Math.sign(u || 1);
      const ty = Math.max(-400, Math.min(400, 110 * this.yawAssist * (rDem - w.y))) * dt;
      body.applyTorqueImpulse({ x: up.x * ty, y: up.y * ty, z: up.z * ty }, true);
    }
    // airborne: gentle pitch levelling (landing assist)
    if (!grounded) {
      const pitch = Math.asin(Math.max(-1, Math.min(1, fwd.y)));
      const wp = w.x * right.x + w.y * right.y + w.z * right.z;
      const tp = (-600 * pitch - 150 * wp) * dt;
      body.applyTorqueImpulse({ x: right.x * tp, y: right.y * tp, z: right.z * tp }, true);
    }

    this.world.step();
    this.time += dt;
    const yawRate = this.body.angvel().y;
    const leanT = Math.atan((u * -yawRate) / G); // + = right
    this.lean += (Math.max(-0.8, Math.min(0.8, leanT)) - this.lean) * (1 - Math.exp(-10 * dt));
    this.grounded = grounded;
  }

  state() {
    const t = this.body.translation(), v = this.body.linvel(), q = this.body.rotation();
    _q.set(q.x, q.y, q.z, q.w);
    const f = _f.set(1, 0, 0).applyQuaternion(_q);
    return {
      x: t.x, y: t.y, z: t.z, vx: v.x, vy: v.y, vz: v.z,
      speed: Math.hypot(v.x, v.z), fwdSpeed: (v.x * f.x + v.z * f.z) / (Math.hypot(f.x, f.z) || 1),
      yaw: Math.atan2(-f.z, f.x), yawRate: this.body.angvel().y, lean: this.lean, grounded: this.grounded,
      quat: [q.x, q.y, q.z, q.w],
    };
  }

  dispose() { this.world.free(); }
}
