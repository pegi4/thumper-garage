// Procedural enduro rider.
//
// Gear: vented MX helmet (long chin bar, peak, goggles with frame, tinted lens
// and strap), neck brace, jersey with side panels, chest/back protector,
// shoulder pads, kidney belt, baggy pants, knee braces, tall MX boots with
// buckles, gloves.
//
// Riding: two-bone IK puts the hands on the grips (following the steering),
// feet on the pegs, hips on the seat or standing on the pegs. Weight shift:
// stands up in whoops / rough ground / jumps / fast straights, sits in corners
// with the upper body more upright than the bike and the head turned into the
// turn, sticks the inside leg out in slow flat corners, dabs a foot when slow
// and puts the left foot down at a stop. Legs soak up landings; body goes
// back on wheelies and over the bars on nose-down inputs.
//
// Crash: ragdoll-lite. The body is thrown with the bike's velocity, tumbles,
// slides to a stop on the ground, lies flat for a moment and gets up again.
// All of it stays a child of BikeModel.root (the world-space tumble is written
// into the group's local transform every frame), so ride.js needs no changes.
//
// API: new Rider(model, specs) · group · setFirstPerson(b) · eyeLocal(out)
//      update(dt, {speed, pitchInput, airborne, crashed, accel, lean, rough, wheelie}) · dispose()
// Optional: rider.world = World (for ground height during a crash; otherwise
// it is found via the scene, or a plane at the crash height is used).
import * as THREE from 'three';
import { buildGear } from './rider-gear.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _e = new THREE.Vector3(), _f = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const baseJoint = new THREE.Vector3(), joint = new THREE.Vector3(), tip = new THREE.Vector3();
const torsoAxis = new THREE.Vector3(), lateral = new THREE.Vector3(), forward = new THREE.Vector3();
const headAngles = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = THREE.MathUtils.lerp;

/** Two-bone IK: root a → target c with bone lengths l1,l2, bending towards `pole`. */
function ik(a, c, l1, l2, pole, outMid, outEnd) {
  const d = _d.copy(c).sub(a);
  let L = d.length();
  const Lmax = (l1 + l2) * 0.999, Lmin = Math.abs(l1 - l2) + 1e-3;
  L = Math.min(Lmax, Math.max(Lmin, L));
  d.normalize();
  outEnd.copy(c); // preserve contact through extreme poses; segment scales absorb any overreach
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const perp = _c.copy(pole).addScaledVector(d, -pole.dot(d));
  if (perp.lengthSq() < 1e-8) perp.set(0, 1, 0);
  perp.normalize();
  outMid.copy(a).addScaledVector(d, x).addScaledVector(perp, h);
  return outMid;
}

/** Place a Y-aligned mesh (centred, length baseLen) between p0 and p1, keeping its local Z close to `side`. */
function segment(mesh, p0, p1, baseLen, side = null) {
  const dir = _a.copy(p1).sub(p0);
  const L = dir.length() || 1e-4;
  mesh.position.copy(p0).addScaledVector(dir, 0.5);
  dir.multiplyScalar(1 / L);
  if (side) {
    const z = _e.copy(side).addScaledVector(dir, -side.dot(dir));
    if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(dir, -dir.x);
    z.normalize();
    const x = _f.crossVectors(dir, z);
    mesh.quaternion.setFromRotationMatrix(_m.makeBasis(x, dir, z));
  } else mesh.quaternion.setFromUnitVectors(UP, dir);
  mesh.scale.set(1, L / baseLen, 1);
}

function riderColors(specs) {
  const c = specs?.colors?.[0] || {};
  const maker = (specs?.maker || '').toLowerCase();
  let jersey = c.primary || '#c8102e', accent = c.secondary || '#ffffff';
  if (specs?.id === 'xt600') { jersey = '#f2f2f0'; accent = '#c8102e'; }
  else if (maker.includes('suzuki')) { jersey = '#f2c200'; accent = '#1a3c9c'; }
  else if (maker.includes('honda')) { jersey = '#c8102e'; accent = '#ffffff'; }
  else if (maker.includes('kawasaki')) { jersey = '#3aa335'; accent = '#111111'; }
  else if (maker.includes('ktm')) { jersey = '#f26a10'; accent = '#1b1b1b'; }
  const col = new THREE.Color(jersey);
  if (col.getHSL({}).l < 0.15) jersey = '#c8102e';
  if (new THREE.Color(accent).getHSL({}).l > 0.92 && new THREE.Color(jersey).getHSL({}).l > 0.85) accent = '#22252b';
  return {
    jersey, accent, pants: '#23262d', pantsAccent: jersey, boots: '#ecebe6', bootTrim: '#24262b',
    helmet: '#f4f4f2', helmetAccent: jersey, gloves: '#24262b', gloveAccent: jersey, armour: '#1c1d21',
  };
}

export class Rider {
  /** @param {import('../core/bike-model.js').BikeModel} model @param {object} specs */
  constructor(model, specs) {
    this.model = model;
    this.g = model.geometry;
    this.group = new THREE.Group();
    this.group.name = 'rider';
    this.colors = riderColors(specs);
    this.world = null;
    // smoothed state
    this.stand = 0; this.pitchS = 0; this.footDown = 1; this.accelS = 0; this.leanS = 0;
    this.legOut = 0; this.dab = 0; this.absorb = 0; this.absorbV = 0; this._wasAir = false; this.airS = 0;
    this.t = 0;
    this.tb = null; // tumble state while crashed
    this._rootPrev = null; this._rootVel = new THREE.Vector3();
    this._eye = new THREE.Vector3(this.g.seat.x, this.g.seat.y + 0.74, 0);
    this.L = { upperArm: 0.3, foreArm: 0.29, thigh: 0.45, shin: 0.46, torso: 0.52 };
    this.pose = {
      hip: new THREE.Vector3(), neck: new THREE.Vector3(), look: {},
      hands: [new THREE.Vector3(), new THREE.Vector3()],
      feet: [new THREE.Vector3(), new THREE.Vector3()],
    };
    this.meshes = [];
    buildGear(this);
    this._initGrips();
    model.root.add(this.group);
  }

  // ───────────────────────── build ─────────────────────────
  _mat(color, rough = 0.75, metal = 0, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); }

  _numberMat(C) {
    if (typeof document === 'undefined') return this._mat(C.accent, 0.85);
    const c = document.createElement('canvas'); c.width = 64; c.height = 56;
    const x = c.getContext('2d');
    x.fillStyle = C.jersey; x.fillRect(0, 0, 64, 56);
    x.fillStyle = '#171a20'; x.fillRect(2, 2, 60, 52);
    x.fillStyle = '#faf9f2'; x.font = 'italic 900 46px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('64', 32, 30);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return this._mat(0xffffff, 0.85, 0, { map: t, side: THREE.DoubleSide });
  }

  _initGrips() {
    const g = this.g, r = this.model.rig;
    this.gripLocal = [];
    this.model.root.updateWorldMatrix(true, true);
    const rootInv = this.model.root.matrixWorld.clone().invert();
    const steerInv = r?.steer ? r.steer.matrixWorld.clone().invert() : rootInv;
    const part = id => this.model.partById?.get(id)?.object;
    for (const side of [-1, 1]) {
      const suffix = side > 0 ? 'right' : 'left';
      const grip = part('grip_' + suffix) || (side < 0 && part('grip_l')) || (side > 0 && part('throttle_grip'));
      const p = new THREE.Vector3(g.grip.x, g.grip.y, (Math.abs(g.grip.z) - .06) * side);
      const axis = new THREE.Vector3(0, 0, 1);
      if (grip) {
        // The procedural grips run along local Z from the inner flange.
        // On the Suzuki a second group carries the bar transform.
        const oem = this.model.userData?.oem;
        const frame = !oem && this.model.id === 'dr650se' ? grip.children[0] : grip;
        _m.multiplyMatrices(steerInv, frame.matrixWorld);
        axis.transformDirection(_m);
        if (axis.z < 0) axis.negate();
        p.setFromMatrixPosition(_m).addScaledVector(axis, oem ? 0 : .063 * side);
      } else {
        _m.multiplyMatrices(steerInv, this.model.root.matrixWorld);
        p.applyMatrix4(_m);
        axis.transformDirection(_m);
      }
      // Sample the outer tread only. The hinge rises higher than the cleats.
      const peg = part('footpeg_' + suffix) || part('footrest_' + suffix[0]) || part('footpegs');
      let top = -Infinity;
      peg?.traverse(o => {
        if (!o.isMesh) return;
        _m.multiplyMatrices(rootInv, o.matrixWorld);
        const pos = o.geometry.attributes.position;
        for (let i=0; i<pos.count; i++) {
          _a.fromBufferAttribute(pos,i).applyMatrix4(_m);
          if (_a.z * side > Math.abs(g.footpeg.z) - .006) top = Math.max(top, _a.y);
        }
      });
      this.gripLocal.push({ p, axis, top: Number.isFinite(top) ? top : g.footpeg.y });
    }
  }

  _grip(i, out) {
    const gl = this.gripLocal[i];
    const hand = this.arms[i].hand;
    const steer = this.model.rig?.steer;
    if (steer) _m.copy(this.model.root.matrixWorld).invert().multiply(steer.matrixWorld);
    else _m.identity();
    hand.position.copy(gl.p).applyMatrix4(_m);
    const z = _c.copy(gl.axis).transformDirection(_m);
    const x = _d.crossVectors(UP,z).normalize();
    const y = _e.crossVectors(z,x);
    hand.quaternion.setFromRotationMatrix(_m.makeBasis(x,y,z));
    const state = this.model.state;
    const roll = i ? .32 * (state?.throttle || 0) - .09 * (state?.frontBrake || 0) : -.08 * (state?.clutch || 0);
    hand.rotateZ(roll - .25 * this.stand);
    return out.set(-.062,.019,0).applyQuaternion(hand.quaternion).add(hand.position);
  }

  setFirstPerson(b) {
    this.firstPerson = b;
    for (const o of this.fpHide) o.visible = !b;
  }

  /** Eye position in bike-root space (for the helmet camera). */
  eyeLocal(out = new THREE.Vector3()) { return out.copy(this._eye); }

  /**
   * Seated reference eye point in bike-root space: seat H-point + torso (leaned forward just
   * enough for the hands to reach this bike's grips) + head — the same skeleton maths as the
   * riding pose with the rider sat still. Per bike (seat / grip geometry), deterministic.
   */
  seatedEyeLocal(out = new THREE.Vector3()) {
    if (!this._seatEye) {
      const g = this.g, L = this.L;
      const hip = new THREE.Vector3(g.seat.x - 0.02, g.seat.y + 0.07, 0);
      const grip = new THREE.Vector3(g.grip.x, g.grip.y, Math.abs(g.grip.z));
      const reach = (L.upperArm + L.foreArm) * 0.96;
      let tau = 0.34;
      const neck = new THREE.Vector3();
      for (let it = 0; it < 8; it++) {
        neck.set(hip.x + Math.sin(tau) * L.torso, hip.y + Math.cos(tau) * L.torso, 0);
        if (_a.set(neck.x - 0.02, neck.y - 0.07, 0.19).distanceTo(grip) <= reach) break;
        tau += 0.07;
      }
      // head centre: up the torso line + a little forward (as in _pose), eyes just ahead of it
      this._seatEye = neck.clone()
        .add(_a.set(Math.sin(tau), Math.cos(tau), 0).multiplyScalar(0.17))
        .add(_a.set(Math.cos(tau), -Math.sin(tau), 0).multiplyScalar(0.035))
        .add(_a.set(0.03, 0.02, 0));
    }
    return out.copy(this._seatEye);
  }

  // ───────────────────────── update ─────────────────────────
  /**
   * @param {number} dt
   * @param {{speed:number, pitchInput:number, airborne:boolean, crashed:boolean, accel:number, lean:number, rough:number, wheelie:number}} s
   */
  update(dt, s) {
    if (!(dt > 0)) dt = 1 / 60;
    this.t += dt;
    const root = this.model.root;
    // bike velocity (for the crash throw); root only — ride.js already placed it, the renderer updates the tree
    root.updateWorldMatrix(true, false);
    const rp = _b.setFromMatrixPosition(root.matrixWorld);
    if (this._rootPrev) {
      const v = _c.copy(rp).sub(this._rootPrev).multiplyScalar(1 / dt);
      if (v.lengthSq() < 60 * 60) this._rootVel.lerp(v, clamp(dt * 12, 0, 1));
    } else this._rootPrev = new THREE.Vector3();
    this._rootPrev.copy(rp);

    if (s.crashed) {
      if (!this.tb) this._startTumble(s);
      this._tumble(dt);
      return;
    }
    if (this.tb) this._endTumble();
    this._ride(dt, s);
  }

  _ride(dt, s) {
    const g = this.g;
    const k = (rate) => 1 - Math.exp(-dt * rate);
    const speed = Math.abs(s.speed || 0), lean = s.lean || 0, rough = s.rough || 0, pin = s.pitchInput || 0;
    this.leanS += (lean - this.leanS) * k(10);
    const al = Math.abs(this.leanS);
    // stand on the pegs: air, whoops / rough, fast straights, body-English inputs; sit in turns & slow
    let standT = 0;
    if (s.airborne || rough > 0.35 || (speed > 11 && al < 0.2) || Math.abs(pin) > 0.35) standT = 1;
    if (!s.airborne && (speed < 3 || al > 0.32)) standT = 0;
    this.stand += (standT - this.stand) * k(standT > this.stand ? 4 : 2.5);
    this.pitchS += (pin - this.pitchS) * k(6);
    this.accelS += (clamp(s.accel || 0, -15, 15) - this.accelS) * k(4);
    this.airS += ((s.airborne ? 1 : 0) - this.airS) * k(6);
    // landing: legs soak it up (damped spring)
    if (this._wasAir && !s.airborne) this.absorbV -= 2.2 + Math.min(2, speed * 0.05);
    this._wasAir = !!s.airborne;
    this.absorbV += (-60 * this.absorb - 11 * this.absorbV) * dt;
    this.absorb = clamp(this.absorb + this.absorbV * dt, -0.6, 0.3);
    // feet: left foot down at a stop, inside foot dab when slow & leaned, inside leg out in slow flat turns
    const stop = !s.airborne && speed < 0.6 ? 1 : 0;
    this.footDown += (stop - this.footDown) * k(4);
    const dabT = !s.airborne && speed > 0.6 && speed < 3.2 && al > 0.12 ? 1 : 0;
    this.dab += (dabT - this.dab) * k(5);
    const outT = !s.airborne && speed > 2.5 && speed < 13 && al > 0.25 && this.stand < 0.5 ? 1 : 0;
    this.legOut += (outT - this.legOut) * k(outT > this.legOut ? 5 : 3);
    const inside = this.leanS >= 0 ? 1 : -1; // +lean = leaning right (+z)

    const st = this.stand, ps = this.pitchS;
    const seat = g.seat, peg = g.footpeg;
    const acc = clamp(this.accelS / 7, -1, 1);
    // hips: on the seat (or above the pegs), weight back under power / wheelie, forward under braking
    const pose = this.pose;
    const hip = pose.hip.set(
      lerp(seat.x - 0.02, peg.x - 0.06, st) - 0.16 * ps - 0.05 * acc + 0.04 * (1 - st) * Math.min(1, al * 2),
      lerp(seat.y + 0.07, peg.y + 0.86, st) - 0.05 * Math.abs(ps) + (st > 0.05 ? this.absorb * 0.5 * st - 0.06 * this.airS * st : 0),
      -inside * 0.035 * Math.min(1, al * 2.5) * (1 - st),
    );
    // upper body: more upright than the bike in turns (weight on the outside peg)
    const counter = -this.leanS * lerp(0.35, 0.2, st);
    let tau = lerp(0.34, 0.6, st) - 0.42 * ps + 0.06 * Math.max(0, -acc) - 0.05 * Math.max(0, acc) + (st > 0.05 ? -this.absorb * 0.6 : 0);
    const gripL = this._grip(0, pose.hands[0]), gripR = this._grip(1, pose.hands[1]);
    const reach = (this.L.upperArm + this.L.foreArm) * 0.96;
    const neck = pose.neck;
    const shoulderW = 0.19;
    for (let it = 0; it < 8; it++) {
      neck.set(hip.x + Math.sin(tau) * this.L.torso * Math.cos(counter), hip.y + Math.cos(tau) * this.L.torso * Math.cos(counter), hip.z + Math.sin(counter) * this.L.torso);
      const sh = _c.set(neck.x - 0.02, neck.y - 0.07, neck.z + shoulderW);
      const sh2 = _d.set(neck.x - 0.02, neck.y - 0.07, neck.z - shoulderW);
      const over = Math.max(sh.distanceTo(gripR), sh2.distanceTo(gripL)) - reach;
      if (over < .001 || tau > 1.18) break;
      tau += Math.min(.14, over * 1.9);
    }
    pose.look.yaw = -this.leanS * .55;
    pose.look.roll = -this.leanS * .45 - counter;
    pose.look.pitch = -.1 + .12 * st + (s.airborne ? .08 : 0);
    for(let i=0; i<2; i++) {
      const side = i ? 1 : -1;
      const f = pose.feet[i].set(peg.x - .06, this.gripLocal[i].top + .07, (Math.abs(peg.z) + .009) * side);
      if (side === inside && this.legOut > 0.01) {
        // inside leg out: foot forward by the front wheel, hovering above the ground
        _a.set(seat.x + 0.62, 0.22, (Math.abs(peg.z) + 0.2) * side);
        f.lerp(_a, this.legOut);
      }
      if (side === inside && this.dab > 0.01) f.lerp(_a.set(seat.x + 0.2, 0.1, (Math.abs(peg.z) + 0.32) * side), this.dab * (1 - this.legOut * 0.5));
      if (side < 0 && this.footDown > 0.01) f.lerp(_a.set(seat.x + 0.1, 0.1, -0.44), this.footDown);
    }
    pose.kneeOut = .3 - .14 * st;
    pose.elbowOut = .54 + .36 * st;
    pose.legOut = this.legOut;
    pose.inside = inside;
    this._pose(pose);
    this.group.position.set(0, 0, 0); this.group.quaternion.identity();
    this._eye.copy(this.head.position).add(_a.set(0.03, 0.02, 0));
  }

  /**
   * Place every mesh from a skeleton description (all in group-local space).
   * hip, neck: torso ends; hands[2], feet[2]: IK targets (left, right); look: head angles.
   */
  _pose(P) {
    const L = this.L;
    const tdir = torsoAxis.copy(P.neck).sub(P.hip).normalize();
    // torso frame
    const side = lateral.set(0, 0, 1).addScaledVector(tdir, -tdir.z).normalize();
    const fwd = forward.crossVectors(tdir, side);
    this.torsoG.position.copy(P.hip);
    this.torsoG.quaternion.setFromRotationMatrix(_m.makeBasis(fwd, tdir, side));
    this.torsoG.scale.setScalar(P.hip.distanceTo(P.neck) / L.torso);
    this.hips.position.copy(P.hip).addScaledVector(fwd, -0.02).addScaledVector(tdir, 0.01);
    this.hips.quaternion.copy(this.torsoG.quaternion);
    // neck + brace + head
    const headC = _b.copy(P.neck).addScaledVector(tdir, 0.17).addScaledVector(fwd, 0.035);
    // head orientation: mostly world-ish (keeps eyes forward), blended with the torso
    const hq = _q.setFromEuler(headAngles.set(P.look.roll, P.look.yaw, P.look.pitch, 'YXZ'));
    if (P.headFollow) hq.slerp(this.torsoG.quaternion, P.headFollow);
    this.head.position.copy(headC);
    this.head.quaternion.copy(hq);
    // shoulders
    for (const arm of this.arms) {
      const sd = arm.side, i = sd < 0 ? 0 : 1;
      const sh = baseJoint.copy(P.neck).addScaledVector(tdir, -.07).addScaledVector(side, .19 * sd).addScaledVector(fwd, -.02);
      const pole = _b.set(-.65, -.65, sd * P.elbowOut);
      const elbow = joint, end = tip;
      ik(sh, P.hands[i], L.upperArm, L.foreArm, pole, elbow, end);
      if (this.firstPerson && !this.tb) {
        // The chin camera follows only part of the torso motion. Keep the
        // elbow behind the lower frame edge when standing above that camera.
        const dir = _a.subVectors(elbow,end);
        dir.x = Math.min(dir.x,-.23);
        dir.y = Math.min(dir.y,.045);
        elbow.copy(end).addScaledVector(dir.normalize(),L.foreArm);
      }
      segment(arm.upper, sh, elbow, L.upperArm, side);
      segment(arm.fore, elbow, end, L.foreArm, side);
      if (this.tb) {
        arm.hand.quaternion.copy(arm.fore.quaternion).multiply(_q.setFromAxisAngle(_a.set(0,0,1),Math.PI/2));
        arm.hand.position.set(.062,-.019,0).applyQuaternion(arm.hand.quaternion).add(end);
      }
    }
    // legs
    for (const leg of this.legs) {
      const sd = leg.side, i = sd < 0 ? 0 : 1;
      const hj = baseJoint.copy(P.hip).addScaledVector(side, 0.1 * sd).addScaledVector(tdir, -0.03);
      const ankle = P.feet[i];
      const out = P.legOut && sd === P.inside ? P.legOut : 0;
      const pole = _b.set(1, 0.3 + out * 0.6, sd * (P.kneeOut + out * 0.4));
      const knee = joint, end = tip;
      ik(hj, ankle, L.thigh, L.shin, pole, knee, end);
      const lat = _b.set(0, 0, 1);
      segment(leg.thigh, hj, knee, L.thigh, lat);
      segment(leg.shaft, end, knee, L.shin, lat);
      const tdirL = _d.copy(knee).sub(hj).normalize();
      const sdir = _c.copy(end).sub(knee).normalize();
      const mid = _e.copy(tdirL).add(sdir).normalize();
      const fwdK = _a.copy(tdirL).sub(sdir).normalize();
      leg.kneeCup.position.copy(knee);
      leg.kneeCup.quaternion.setFromRotationMatrix(_m.makeBasis(fwdK, mid, _f.crossVectors(fwdK, mid)));
      // Rotate the sole around the support point when pressing the brake.
      const pitch = this.tb ? -.28 : sd > 0 ? -.095 * (this.model.state?.rearBrake || 0) : 0;
      leg.foot.rotation.set(0, 0, pitch);
      leg.foot.position.set(-.06,.07,0).applyQuaternion(leg.foot.quaternion).add(end).add(_a.set(.06,-.07,0));
    }
  }

  // ───────────────────────── crash: ragdoll-lite ─────────────────────────
  _groundY(x, z) {
    if (!this.world) {
      // find the World through the scene once (world.group.userData.world)
      let o = this.model.root; while (o.parent) o = o.parent;
      o.traverse((c) => { if (!this.world && c.userData?.world?.heightAt) this.world = c.userData.world; });
      if (!this.world) this.world = { heightAt: null };
    }
    if (this.world.heightAt) return this.world.heightAt(x, z);
    return this.tb ? this.tb.y0 : 0;
  }

  _startTumble(s) {
    const root = this.model.root;
    root.updateMatrixWorld(true);
    const rq = new THREE.Quaternion().setFromRotationMatrix(_m.extractRotation(root.matrixWorld));
    // body frame starts where the rider is (hip of the seated pose), oriented with the torso
    const hipLocal = this.torsoG.position.clone();
    const p = hipLocal.applyMatrix4(root.matrixWorld);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(rq); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0); fwd.normalize();
    const v = this._rootVel.clone();
    const sp = v.length();
    // thrown forward & up, a bit sideways to the crash side
    const lat = new THREE.Vector3(0, 0, 1).applyQuaternion(rq); lat.y = 0; lat.normalize();
    const lean = s.lean || 0;
    v.multiplyScalar(0.85).addScaledVector(fwd, 0.6 + sp * 0.06).addScaledVector(lat, Math.sign(lean || 1) * (0.6 + sp * 0.05));
    v.y += 1.6 + Math.min(3, sp * 0.12);
    const q = rq.clone();
    // spin: forward somersault over the bars + a bit of roll
    const axis = new THREE.Vector3().crossVectors(UP, fwd).normalize(); // forward roll axis: rotating up → fwd
    const w = axis.multiplyScalar(-(2.5 + Math.min(7, sp * 0.45))).addScaledVector(fwd, (Math.random() - 0.5) * 3 + Math.sign(lean || 1) * 1.5);
    this.tb = { p, v, q, w, t: 0, rest: 0, up: 0, y0: root.position.y, yawUp: Math.atan2(-fwd.z, fwd.x), lie: 0 };
  }

  _tumble(dt) {
    const tb = this.tb, root = this.model.root;
    tb.t += dt;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    const R = 0.2; // body "radius" (hip above the ground when lying)
    for (let i = 0; i < sub; i++) {
      if (tb.up > 0) break;
      tb.v.y -= 9.81 * h;
      tb.p.addScaledVector(tb.v, h);
      const gy = this._groundY(tb.p.x, tb.p.z) + R;
      const onGround = tb.p.y <= gy + 0.02;
      if (tb.p.y < gy) {
        tb.p.y = gy;
        if (tb.v.y < 0) tb.v.y = -tb.v.y * 0.22;
        // sliding / rolling friction
        const f = Math.exp(-h * 3.6);
        tb.v.x *= f; tb.v.z *= f;
        tb.w.multiplyScalar(Math.exp(-h * 3.5));
      } else tb.w.multiplyScalar(Math.exp(-h * 0.25));
      // integrate orientation
      const wl = tb.w.length();
      if (wl > 1e-4) { _q.setFromAxisAngle(_a.copy(tb.w).multiplyScalar(1 / wl), wl * h); tb.q.premultiply(_q); }
      if (onGround) {
        // settle flat: torso axis → horizontal
        const ax = _a.set(0, 1, 0).applyQuaternion(tb.q);
        const hz = _b.set(ax.x, 0, ax.z);
        if (hz.lengthSq() < 1e-4) hz.set(1, 0, 0);
        hz.normalize();
        _q.setFromUnitVectors(ax, hz);
        _q2.identity().slerp(_q, clamp(h * 3, 0, 1));
        tb.q.premultiply(_q2);
      }
    }
    const spd = tb.v.length();
    const grounded = tb.p.y <= this._groundY(tb.p.x, tb.p.z) + R + 0.05;
    if (tb.up === 0) {
      tb.rest = grounded && spd < 0.5 ? tb.rest + dt : 0;
      tb.lie = clamp(tb.lie + dt * (grounded ? 1.5 : -1), 0, 1);
      if (tb.rest > 0.7) {
        tb.up = 1e-4;
        tb.qLie = tb.q.clone(); tb.pLie = tb.p.clone();
        // sit / stand up: the smallest rotation that brings the torso axis upright
        const ax = _a.set(0, 1, 0).applyQuaternion(tb.q);
        tb.qUp = new THREE.Quaternion().setFromUnitVectors(ax, UP).multiply(tb.q);
      }
    } else {
      tb.up = Math.min(1, tb.up + dt / 1.4);
      const e = tb.up * tb.up * (3 - 2 * tb.up);
      tb.q.copy(tb.qLie).slerp(tb.qUp, clamp(e * 1.3, 0, 1));
      const gy = this._groundY(tb.pLie.x, tb.pLie.z);
      tb.p.copy(tb.pLie); tb.p.y = lerp(tb.pLie.y, gy + 0.9, clamp((e - 0.25) / 0.75, 0, 1) ** 1.2);
    }
    // body pose in the body frame (hip at the origin, torso along +y)
    const air = 1 - tb.lie;
    const stand = tb.up > 0 ? clamp((tb.up - 0.35) / 0.65, 0, 1) : 0;
    const kneel = tb.up > 0 ? Math.sin(Math.PI * Math.min(1, tb.up * 1.2)) : 0;
    const flail = Math.sin(tb.t * 9) * air;
    const mix3 = (tuck, sprawl, standV) => {
      const v = new THREE.Vector3().copy(tuck).lerp(sprawl, tb.lie);
      if (stand > 0 || kneel > 0) v.lerp(standV, Math.max(stand, kneel * 0.6));
      return v;
    };
    const tau = lerp(lerp(0.55, 0.05, tb.lie), 0.08, stand);
    const hip = new THREE.Vector3(0, 0, 0);
    const neck = new THREE.Vector3(Math.sin(tau) * this.L.torso, Math.cos(tau) * this.L.torso, 0);
    const hands = [-1, 1].map((sd) => mix3(
      new THREE.Vector3(0.42, 0.25 + 0.1 * flail * sd, 0.3 * sd),
      new THREE.Vector3(0.12, 0.42, 0.62 * sd),
      new THREE.Vector3(0.1 + kneel * 0.25, -0.08, 0.3 * sd),
    ));
    const feet = [-1, 1].map((sd) => mix3(
      new THREE.Vector3(0.28, -0.38 + 0.08 * flail * sd, 0.16 * sd),
      new THREE.Vector3(-0.08, -0.82, 0.3 * sd),
      sd > 0 && kneel > 0.2 && stand < 0.9 ? new THREE.Vector3(0.35, -0.5, 0.15 * sd) : new THREE.Vector3(0.02, -0.84, 0.13 * sd),
    ));
    this._pose({ hip, neck, tau, counter: 0, hands, feet, look: { yaw: 0, roll: 0, pitch: lerp(0.3, 0.0, stand) }, headFollow: 1, stand: 0, kneeOut: 0.25, elbowOut: 0.8 });
    // body frame → bike-root local
    root.updateWorldMatrix(true, false);
    _m.compose(tb.p, tb.q, _a.set(1, 1, 1));
    _m2.copy(root.matrixWorld).invert().multiply(_m);
    _m2.decompose(this.group.position, this.group.quaternion, _a);
    this._eye.copy(this.head.position).applyMatrix4(_m2);
  }

  _endTumble() {
    this.tb = null;
    this.group.position.set(0, 0, 0); this.group.quaternion.identity();
    this.stand = 0; this.footDown = 1; this.absorb = 0; this.absorbV = 0; this.legOut = 0; this.dab = 0;
  }

  dispose() {
    this.group.removeFromParent();
    const mats = new Set();
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); mats.add(o.material); } });
    for (const m of mats) { m.map?.dispose(); m.dispose(); }
  }
}
