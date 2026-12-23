// The rider: one skinned figure posed by a two-bone IK skeleton, and a ragdoll when he falls off.
//
// Outfit and riding style follow the bike (rider-gear.js): motocross kit on the enduros, the same kit with
// a supermoto line on the SM 610, jacket, jeans and full-face on the road bikes, and an open helmet,
// leather jacket and jeans on the Tomos mopeds.
//
// Body English: stands over jumps, whoops and rough ground and lets the bike move under him; hips follow
// late on bumps and landings; moves forward up hills and under power, back down hills, on the brakes
// and in wheelies; keeps his chest above the contact patch while the bike leans, inside leg out in slow
// dirt and supermoto corners, or hangs to the inside with the knee out on a road bike; shoulders turn with
// the bars, eyes go to the exit; tucks when flat out, lies
// on the tank when the physics lies him down, paddles with both feet when he pushes a moped up a hill.
// Hands stay on the grips with fingers over the levers that follow clutch and brake, the left boot works the gear lever, the right one the brake pedal.
//
// Crash: a fifteen-point ragdoll thrown with the bike's velocity slides to a stop on the ground, then
// gets up. The group stays a child of BikeModel.root; the world pose is written into its transform.
//
// API: Rider.load(specs, quality) · new Rider(model, specs) · group · setFirstPerson(b) · eyeLocal(out)
//      update(dt, {speed, pitchInput, airborne, crashed, accel, lean, rough, wheelie, lie, legs, roll}) · dispose()
// Without load() the mesh appears as soon as it has been fetched.
// Optional: rider.world = World (ground height during a crash; otherwise found via the scene).
import * as THREE from 'three';
import { dressRider, loadOutfit, outfitFor } from './rider-gear.js';
import { ANKLE, BONES, HIP, LENGTHS, LEVER_PULLED, LEVER_REST, SHOULDER, SOLE, WRIST, bindBones, handFrame, leverRoll, poseBones, poseLever } from './rider-skeleton.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V(), _p = V();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const UP = V(0, 1, 0), FORE = V(0, 0, 1), ONE = V(1, 1, 1);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = THREE.MathUtils.lerp;
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// legOut: longest speed (m/s) for the inside leg · hang: hips to the inside · upright: how much of the
// lean the chest gives back (negative: leans in with the bike) · sit: hips on the seat in corners
const STYLE = {
  mx: { legOut: 15, hang: 0.04, upright: 0.5, forward: 0.09, knee: 0.1, elbow: 0.95, stand: true },
  supermoto: { legOut: 15.5, hang: 0.06, upright: 0.42, forward: 0.08, knee: 0.15, elbow: 0.95, stand: true },
  road: { legOut: 0, hang: 0.11, upright: -0.22, forward: 0.02, knee: 0.75, elbow: 0.6, stand: false },
  moped: { legOut: 0, hang: 0.015, upright: 0.12, forward: 0, knee: 0.08, elbow: 0.45, stand: false },
};
// One paddling foot: length of the push along the ground (m), share of the step spent on it, quickest steps a second
const STROKE = 0.36, STANCE = 0.56, CADENCE = 2.4;
const L = LENGTHS;

export class Rider {
  static quality = 'high';
  /** Fetch the outfit before the ride is shown, so the rider is there on the first frame. */
  static load(specs, quality) {
    if (quality) Rider.quality = quality;
    return loadOutfit(outfitFor(specs).wear, Rider.quality === 'low').ready;
  }

  /** @param {import('../core/bike-model.js').BikeModel} model @param {object} specs */
  constructor(model, specs) {
    this.model = model;
    this.g = model.geometry;
    this.specs = specs;
    this.outfit = outfitFor(specs);
    this.style = STYLE[this.outfit.style];
    this.group = new THREE.Group();
    this.group.name = 'rider';
    this.world = null;
    this.t = 0;
    // smoothed state, all 0..1 or radians unless noted
    Object.assign(this, { stand: 0, pitchS: 0, footDown: 1, accelS: 0, leanS: 0, legOut: 0, dab: 0, tuck: 0, slope: 0, wheel: 0, turn: 0, side: 1, airS: 0, shift: 0, shiftDir: 1, clutchS: 0, lie: 0, push: 0, step: 0 });
    this.sink = 0; this.sinkV = 0;            // hips below their rest height, metres
    this._gear = null; this._vy = 0;
    this.tb = null;                           // ragdoll while crashed
    this._rootPrev = null; this._rootVel = V();
    this._eye = V(this.g.seat.x, this.g.seat.y + 0.74, 0);
    this.L = LENGTHS;
    this.pose = {
      hip: V(), neck: V(), look: { yaw: 0, roll: 0, pitch: 0 }, hands: [V(), V()], feet: [V(), V()],
      kneeOut: [0.3, 0.3], kneeUp: [0.3, 0.3], elbowOut: [0.6, 0.6], elbowUp: [-0.65, -0.65], footPitch: [0, 0], footYaw: [0, 0], twist: 0, pelvis: 0.3, reach: 0,
    };
    this._bones();
    this._initGrips();
    this.meshes = [];
    model.root.add(this.group);
    const src = loadOutfit(this.outfit.wear, Rider.quality === 'low');
    if (src.data) this._dress(src.data);
    else src.ready.then(d => { if (!this._gone) this._dress(d); }, e => console.warn('[rider] outfit', e));
  }

  _bones() {
    const B = this.bones = {};
    for (const n of BONES) { B[n] = new THREE.Bone(); B[n].name = 'rider_' + n; this.group.add(B[n]); }
    // Names used by the camera and tests.
    this.torsoG = B.torso; this.hips = B.hips; this.head = B.head;
    this.arms = [-1, 1].map(side => { const s = side < 0 ? '_l' : '_r'; return { side, upper: B['upper' + s], fore: B['fore' + s], hand: B['hand' + s], lever: B['lever' + s], tip: B['tip' + s] }; });
    this.legs = [-1, 1].map(side => { const s = side < 0 ? '_l' : '_r'; return { side, thigh: B['thigh' + s], shaft: B['shin' + s], foot: B['foot' + s] }; });
    this.firstPerson = false;
  }

  _dress(data) {
    const B = this.bones, keep = BONES.map(n => [B[n].position.clone(), B[n].quaternion.clone(), B[n].scale.clone()]);
    bindBones(B);
    const mesh = this.skin = dressRider(B, data, this.outfit.wear, this.specs, Rider.quality === 'low');
    BONES.forEach((n, i) => { B[n].position.copy(keep[i][0]); B[n].quaternion.copy(keep[i][1]); B[n].scale.copy(keep[i][2]); });
    this.group.add(mesh);
    this.meshes = [mesh];
    this.setFirstPerson(this.firstPerson);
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
      const p = V(g.grip.x, g.grip.y, (Math.abs(g.grip.z) - .06) * side);
      const axis = V(0, 0, 1);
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
        for (let i = 0; i < pos.count; i++) {
          _a.fromBufferAttribute(pos, i).applyMatrix4(_m);
          if (_a.z * side > Math.abs(g.footpeg.z) - .006) top = Math.max(top, _a.y);
        }
      });
      // Brackets, guards and feelers cast with the peg stand above the rubber on the road bikes.
      if (!Number.isFinite(top) || top > g.footpeg.y + 0.02) top = g.footpeg.y + 0.012;
      this.gripLocal.push({ p, axis, top });
    }
  }

  /** Put hand i on its grip and return the wrist. */
  _grip(i, out) {
    const gl = this.gripLocal[i], hand = this.arms[i].hand, steer = this.model.rig?.steer, s = this.model.state;
    if (steer) _m2.copy(this.model.root.matrixWorld).invert().multiply(steer.matrixWorld);
    else _m2.identity();
    _p.copy(gl.p).applyMatrix4(_m2);
    const axis = _b.copy(gl.axis).transformDirection(_m2);
    handFrame(hand, _p, axis, (i ? .32 * (s?.throttle || 0) : 0) - .25 * this.stand - 0.12 * this.tuck);
    // The fingers lie on the lever itself and go where it goes.
    if (gl.lever === undefined) this._findLever(i, hand);
    if (gl.lever) {
      _a.copy(gl.lever.at);
      for (let o = gl.lever.mesh; o && o !== steer; o = o.parent) { if (o.matrixAutoUpdate) o.updateMatrix(); _a.applyMatrix4(o.matrix); }
      _a.applyMatrix4(_m2).sub(hand.position).applyQuaternion(_q.copy(hand.quaternion).invert());
      const roll = leverRoll(_a.x, _a.y);
      if (roll) { hand.rotateZ(roll); _a.applyAxisAngle(FORE, -roll); }
    } else {
      const pull = clamp(i ? s?.frontBrake || 0 : Math.max(s?.clutch || 0, this.clutchS), 0, 1);
      _a.set(lerp(LEVER_REST[0], LEVER_PULLED[0], pull), lerp(LEVER_REST[1], LEVER_PULLED[1], pull), 0);
    }
    poseLever(this.arms[i].lever, this.arms[i].tip, hand, Math.max(_a.x, 0.03), _a.y); // a pulled lever stops at the grip
    return out.set(...WRIST).applyQuaternion(hand.quaternion).add(hand.position);
  }

  /** The hand lever on side i: its mesh and the middle of the blade where the fingers cross it. */
  _findLever(i, hand) {
    const gl = this.gripLocal[i], steer = this.model.rig?.steer, band = (i ? -1 : 1) * 0.0215;
    gl.lever = null;
    if (!steer) return;
    const handInv = new THREE.Matrix4().compose(hand.position, hand.quaternion, ONE).invert(), m = new THREE.Matrix4(), step = new THREE.Matrix4();
    for (const id of [i ? 'front_brake_lever' : 'clutch_lever', 'rear_brake_lever']) {
      let best = 0;
      this.model.partById?.get(id)?.object?.traverse(o => {
        if (!o.isMesh) return;
        m.identity();
        let q = o;
        for (; q && q !== steer; q = q.parent) { q.updateMatrix(); m.premultiply(q.matrix); }
        if (!q) return;
        m.premultiply(_m2).premultiply(handInv);
        const pos = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : pos.count, box = new THREE.Box3();
        for (let t = 0; t + 2 < n; t += 3) for (let j = 0; j < 3; j++) {
          _c.fromBufferAttribute(pos, ix ? ix.getX(t + j) : t + j).applyMatrix4(m); _d.fromBufferAttribute(pos, ix ? ix.getX(t + (j + 1) % 3) : t + (j + 1) % 3).applyMatrix4(m);
          if ((_c.z - band) * (_d.z - band) > 0) continue;
          _c.lerp(_d, Math.abs(_d.z - _c.z) < 1e-9 ? 0 : (band - _c.z) / (_d.z - _c.z));
          if (_c.x > -0.03 && _c.x < 0.11 && Math.abs(_c.y) < 0.07) box.expandByPoint(_c);
        }
        const size = box.isEmpty() ? 0 : box.max.x - box.min.x;
        if (size <= best) return;
        best = size;
        gl.lever = { mesh: o, at: box.getCenter(V()).applyMatrix4(step.copy(m).invert()) };
      });
      if (gl.lever) return;
    }
  }

  setFirstPerson(b) {
    this.firstPerson = b;
    this.head.visible = !b;
    const g = this.skin?.geometry;
    g?.setDrawRange(0, b ? g.userData.ownBody : Infinity);
  }

  /** Eye position in bike-root space (for the helmet camera). */
  eyeLocal(out = V()) { return out.copy(this._eye); }

  /**
   * Seated reference eye point in bike-root space: seat H-point + torso (leaned forward just
   * enough for the hands to reach this bike's grips) + head — the same skeleton maths as the
   * riding pose with the rider sat still. Per bike (seat / grip geometry), deterministic.
   */
  seatedEyeLocal(out = V()) {
    if (!this._seatEye) {
      const g = this.g;
      const hip = V(g.seat.x - 0.02, g.seat.y + 0.09, 0);
      const grip = V(g.grip.x, g.grip.y, Math.abs(g.grip.z));
      const reach = (L.upperArm + L.foreArm) * 0.96;
      let tau = 0.34;
      const neck = V();
      for (let it = 0; it < 8; it++) {
        neck.set(hip.x + Math.sin(tau) * L.torso, hip.y + Math.cos(tau) * L.torso, 0);
        if (_a.set(neck.x - 0.02, neck.y - 0.07, 0.19).distanceTo(grip) <= reach) break;
        tau += 0.07;
      }
      // head centre: up the torso line + a little forward (as in poseBones), eyes just ahead of it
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
   * @param {{speed:number, pitchInput:number, airborne:boolean, crashed:boolean, accel:number, lean:number, rough:number, wheelie:number, lie?:number, legs?:number, roll?:number}} s
   * lie: 0..1 body down on the tank (phys._lie) · legs: 0..1 feet pushing the bike along (phys.legs) · roll: signed speed along the bike
   */
  update(dt, s) {
    if (!(dt > 0)) dt = 1 / 60;
    this.t += dt;
    const root = this.model.root;
    // bike velocity (for the crash throw); root only — ride.js already placed it, the renderer updates the tree
    root.updateWorldMatrix(true, false);
    const rp = _b.setFromMatrixPosition(root.matrixWorld);
    this._jump = 0;
    if (this._rootPrev) {
      const v = _c.copy(rp).sub(this._rootPrev).multiplyScalar(1 / dt);
      if (v.lengthSq() < 60 * 60) {
        this._rootVel.lerp(v, clamp(dt * 12, 0, 1));
        this._jump = clamp(v.y - this._vy, -4, 4); this._vy = v.y;
      } else this._vy = 0;
    } else this._rootPrev = V();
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
    const g = this.g, S = this.style, k = rate => 1 - Math.exp(-dt * rate), P = this.pose, ms = this.model.state;
    const speed = Math.abs(s.speed || 0), lean = s.lean || 0, rough = s.rough || 0, pin = s.pitchInput || 0;
    this.leanS += (lean - this.leanS) * k(9);
    const al = Math.abs(this.leanS), e = this.model.root.matrixWorld.elements;
    // slope of the ground, less the part that is a wheelie
    const climb = Math.asin(clamp(e[1] / Math.hypot(e[0], e[1], e[2]), -1, 1)), wheelie = Math.max(0, s.wheelie || 0);
    this.slope += ((s.airborne ? 0 : clamp(climb - wheelie, -0.6, 0.6)) - this.slope) * k(3);
    this.wheel += (clamp(wheelie, 0, 1.1) - this.wheel) * k(7);

    // stand on the pegs: air, whoops / rough, steep hills, fast straights, body-English inputs; sit in turns & slow
    let standT = 0;
    if (s.airborne || rough > 0.35 || (S.stand && speed > 11 && al < 0.2) || Math.abs(pin) > 0.35 || (S.stand && Math.abs(this.slope) > 0.22)) standT = S.stand ? 1 : 0.55;
    const flat = ramp(this.outfit.tuck, this.outfit.tuck + 4, speed) * ramp(0.2, 0.08, al) * (rough < 0.3 && !s.airborne && (ms?.throttle ?? 1) > 0.4 && Math.abs(pin) < 0.3 ? 1 : 0);
    // lying down for less drag: never up on the pegs meanwhile. Off a lip the value fades and he may rise.
    const lie = clamp(s.lie || 0, 0, 1), legs = s.airborne ? 0 : clamp(s.legs || 0, 0, 1);
    if (!s.airborne && (speed < 3 || al > 0.32 || flat > 0.5 || lie > 0.02 || legs > 0.02)) standT = 0;
    else standT *= 1 - ramp(0.05, 0.4, lie);
    const low = lie * (1 - ramp(0.18, 0.4, al));       // he comes up to lean: his head moves in over the bar and mirrors
    this.lie += (low - this.lie) * k(3.5);
    const pushT = ramp(0.02, 0.15, legs);                       // a small push still takes whole steps
    this.push += (pushT - this.push) * k(pushT > this.push ? 6 : 4);
    this.stand += (standT - this.stand) * k(standT > this.stand ? 4 : 2.5);
    const tuckT = Math.max(flat, low);
    this.tuck += (tuckT - this.tuck) * k(tuckT < this.tuck ? 4 : lie > flat ? 3.5 : 1.6);
    this.pitchS += (pin * (1 - ramp(0, 0.15, lie)) - this.pitchS) * k(6);   // forward to lie down: no lunge over the bars first
    this.accelS += (clamp(s.accel || 0, -15, 15) - this.accelS) * k(4);
    this.airS += ((s.airborne ? 1 : 0) - this.airS) * k(5);
    const st = this.stand;

    // Hips ride on bent legs: they lag when the bike is kicked up and sink on landings.
    const soft = lerp(0.35, 1, st);
    this.sinkV += this._jump * 0.62 * soft;
    for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n > 0; n--) { this.sinkV += (-95 * this.sink - 13 * this.sinkV) * h; this.sink += this.sinkV * h; }
    this.sink = clamp(this.sink, -0.1 * soft, lerp(0.05, 0.3, st));

    // feet: left foot down at a stop, inside foot dab when slow & leaned, inside leg out in slow flat turns
    const stop = !s.airborne && speed < 0.6 && legs < 0.02 ? 1 : 0;
    this.footDown += (stop - this.footDown) * k(4);
    const dabT = !s.airborne && speed > 0.6 && speed < 3.2 && al > 0.12 && legs < 0.02 ? 1 : 0;
    this.dab += (dabT - this.dab) * k(5);
    if (al > 0.06) this.side = this.leanS >= 0 ? 1 : -1;       // +lean = leaning right (+z)
    const inside = this.side, ii = inside > 0 ? 1 : 0;
    const outT = !s.airborne && speed > 2.5 && speed < S.legOut && al > 0.24 && st < 0.6 ? ramp(0.22, 0.4, al) : 0;
    this.legOut += (outT - this.legOut) * k(outT > this.legOut ? 5 : 3);
    this.turn += (Math.min(1, al / 0.6) - this.turn) * k(6);

    if (this.push > 0.005) {
      const v = (s.roll ?? speed) / Math.cos(climb), fast = Math.max(0.05, Math.abs(v)), rate = Math.min(CADENCE, fast * STANCE / STROKE);
      this.duty = STROKE * rate / fast;                          // quicker than the legs can go: a shorter touch
      this.step = (this.step + rate * dt * (v < 0 ? -1 : 1) + 1) % 1;
    }

    // gear lever: a quick press or lift of the left toe, with a dab of clutch
    const gear = ms?.gear ?? null;
    if (gear !== this._gear) { if (this._gear != null && gear != null && speed > 0.5) { this.shift = 1; this.shiftDir = gear > this._gear ? 1 : -1; } this._gear = gear; }
    this.shift = Math.max(0, this.shift - dt / 0.26);
    const kick = Math.sin(Math.PI * this.shift);
    this.clutchS = this.shift > 0 ? kick : 0;

    const seat = g.seat, peg = g.footpeg, acc = clamp(this.accelS / 7, -1, 1), ly = this.lie, ps = this.pitchS, sl = this.slope, wh = this.wheel, tk = this.tuck, turn = this.turn * (1 - st) * (1 - ly);
    const idle = Math.sin(this.t * 1.7) * 0.004;                // breath
    // hips: on the seat or above the pegs; forward up hills and into corners, back on the brakes,
    // down hills, in wheelies and when tucked
    const hip = P.hip.set(
      lerp(seat.x - 0.02 + S.forward * turn - lerp(0.05 * tk, this.outfit.lie[0], ly), peg.x - 0.07, st)
        - 0.17 * ps + 0.05 * acc * (acc < 0 ? 1.6 * (0.4 + st) : 0.6) + sl * lerp(0.1, 0.34, st) - 0.13 * wh * lerp(0.5, 1, st),
      lerp(seat.y + 0.09, peg.y + 0.87, st) - 0.05 * Math.abs(ps) * st - 0.1 * this.airS * st - 0.1 * wh * st - this.sink,
      inside * S.hang * turn - 0.045 * this.footDown,
    );
    hip.y = Math.max(hip.y, seat.y + lerp(0.07, 0.12, st));
    // chest: gives some of the lean back, or goes in with it; low when tucked
    const counter = -this.leanS * lerp(S.upright, 0.3, st) * (1 - 0.8 * ly) - 0.05 * this.footDown;
    let tau = lerp(0.3, 0.62, st) - 0.34 * ps + 0.12 * Math.max(0, -acc) * st - 0.08 * Math.max(0, acc) + 0.55 * sl * lerp(0.6, 1, st)
      - 0.35 * wh + 0.75 * tk + 0.9 * this.sink * st + 0.1 * turn + 0.12 * this.airS * st + idle;
    tau = lerp(clamp(tau, 0.02, 1.25), this.outfit.lie[1], ly);
    this._grip(0, P.hands[0]); this._grip(1, P.hands[1]);
    const gl = P.hands[0], gr = P.hands[1], bars = Math.atan2(gr.x - gl.x, gr.z - gl.z);
    P.twist = clamp(bars * 0.6, -0.4, 0.4);
    P.reach = 0.03 * tk;
    const reach = (L.upperArm + L.foreArm) * 0.965, neck = P.neck, tx = Math.sin(P.twist), tz = Math.cos(P.twist);
    for (let it = 0; it < 9; it++) {
      neck.set(hip.x + Math.sin(tau) * L.torso * Math.cos(counter), hip.y + Math.cos(tau) * L.torso * Math.cos(counter), hip.z + Math.sin(counter) * L.torso);
      const x = neck.x - 0.02 - 0.07 * Math.sin(tau), y = neck.y - 0.07 * Math.cos(tau);
      const over = Math.max(_c.set(x + SHOULDER * tx, y, neck.z + SHOULDER * tz).distanceTo(gr), _d.set(x - SHOULDER * tx, y, neck.z - SHOULDER * tz).distanceTo(gl)) - reach;
      if (over < .001 || tau > 1.3) break;
      tau += Math.min(.14, over * 1.9);
    }
    P.pelvis = clamp(0.62 * tau - 0.02, 0, 0.7);                // the back rounds as the chest goes down
    // eyes: level, on the exit of the corner; up the road from a tuck; the head stays put over bumps
    P.look.yaw = -this.leanS * .75 - P.twist * 0.35;
    P.look.roll = -this.leanS * .6;
    P.look.pitch = -.08 + .1 * st - 0.55 * (climb - this.slope * 0.4) + (s.airborne ? -.06 : 0) - 0.06 * tk;
    if (stop) P.look.yaw += Math.sin(this.t * 0.31) * 0.25 * this.footDown;

    const tl = Math.tan(clamp(lean, -0.9, 0.9));
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, f = P.feet[i].set(peg.x + ANKLE[0] - SOLE[0], this.gripLocal[i].top + ANKLE[1] - SOLE[1], (Math.abs(peg.z) + .009) * sd);
      const ground = z => 0.145 + Math.max(-0.05, z * tl);      // sole on the ground in the leaned bike's frame
      let kneeOut = lerp(0.22, 0.16, st) + 0.05, kneeUp = 0.3, pitch = i ? -.095 * (ms?.rearBrake || 0) : 0, yaw = -sd * 0.12;
      if (i === ii) {
        kneeOut += S.knee * turn;
        if (this.legOut > 0.005) {
          // boot skims the ground beside the front wheel, toe up
          const z = (Math.abs(peg.z) + 0.17) * sd, w = this.legOut;
          f.lerp(_a.set(seat.x + 0.5, ground(z) + 0.05, z), w); kneeUp += 0.7 * w; kneeOut += 0.15 * w; pitch += 0.12 * w; yaw *= 1 + w;
        }
        if (this.dab > 0.005) { const z = (Math.abs(peg.z) + 0.24) * sd; f.lerp(_a.set(seat.x + 0.12, ground(z), z), this.dab * (1 - this.legOut * 0.6)); }
      } else kneeOut -= 0.1 * turn;                             // outside knee grips the tank
      if (i === 0) {
        if (this.footDown > 0.005) f.lerp(_a.set(seat.x + 0.06, ground(-0.36), -0.36), this.footDown);
        // up: toe under the lever; down: on top of it
        pitch += kick * (this.shiftDir > 0 ? 0.2 : -0.24); f.y += kick * 0.012;
      }
      if (this.push > 0.005) {
        this._paddle(i, sd, _a);
        f.lerp(_a, ramp(0, 1, this.push));
        pitch = lerp(pitch, this.toe, this.push); kneeOut += 0.12 * this.push;
      }
      kneeOut -= 0.12 * tk;
      P.kneeOut[i] = kneeOut; P.kneeUp[i] = kneeUp; P.footPitch[i] = pitch; P.footYaw[i] = yaw;
      // elbows: up and out on the pegs and over the outside grip, in when tucked
      const up = Math.max(st, i !== ii ? turn : turn * 0.3) * (S.stand ? 1 : 0.4);
      P.elbowOut[i] = lerp(S.elbow * 0.62, S.elbow, up) - 0.3 * tk + 0.5 * ly;  // folded arms go out beside the tank
      P.elbowUp[i] = lerp(-0.7, S.stand ? -0.12 : -0.45, up) - 0.2 * tk;
    }
    P.fp = this.firstPerson;
    P.headFollow = 0;
    poseBones(this.bones, P);
    this.group.position.set(0, 0, 0); this.group.quaternion.identity();
    this._eye.copy(this.head.position).add(_a.set(0.03, 0.02, 0));
  }

  /** Both feet push the bike along, one after the other: ankle target of foot i, and how far the toe points up. */
  _paddle(i, sd, out) {
    const u = (((this.step + i * 0.5) % 1) + 1) % 1, duty = this.duty;
    // planted, the boot moves back as fast as the bike goes on; then it swings forward clear of the ground
    const down = u < duty, w = down ? u / duty : (u - duty) / (1 - duty), swing = down ? 0 : Math.sin(Math.PI * w);
    const x = this.g.seat.x + 0.15 + STROKE * (down ? -w : ramp(0, 1, w) - 1), z = (Math.abs(this.g.footpeg.z) + 0.16) * sd;
    this.toe = -0.28 * (down ? ramp(0.6, 1, w) : 1 - w);         // rolls off the ball of the foot
    out.set(x, 0, z);
    if (this.world?.heightAt) {
      const m = this.model.root.matrixWorld;
      out.applyMatrix4(m); out.y = this.world.heightAt(out.x, out.z); out.applyMatrix4(_m.copy(m).invert());
    }
    out.x += ANKLE[0] - SOLE[0];
    out.y += ANKLE[1] - SOLE[1] + 0.005 - 0.13 * Math.sin(this.toe) + 0.08 * swing;
    // a side slope may drop away further than the leg is long, or come up against the bike
    const h = this.pose.hip, dx = out.x - h.x, dz = out.z - h.z - HIP * sd, far = 0.83;
    out.y = clamp(out.y, h.y - 0.03 - Math.sqrt(Math.max(0.04, far * far - dx * dx - dz * dz)), h.y - 0.4);
    return out;
  }

  // ───────────────────────── crash: ragdoll ─────────────────────────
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

  /** World position of point (0, y, 0) of a bone. */
  _at(bone, y, out, x = 0) { bone.updateMatrix(); return out.set(x, y, 0).applyMatrix4(bone.matrix).applyMatrix4(this.model.root.matrixWorld); }

  _startTumble(s) {
    const root = this.model.root, B = this.bones, X = {};
    root.updateMatrixWorld(true);
    // the points start where the body is
    const put = (n, bone, y, x) => { X[n] = this._at(B[bone], y, V(), x); };
    put('hip', 'torso', 0); put('neck', 'torso', L.torso); put('head', 'head', 0);
    for (const q of ['_l', '_r']) {
      put('sh' + q, 'upper' + q, -L.upperArm / 2); put('el' + q, 'upper' + q, L.upperArm / 2); put('wr' + q, 'fore' + q, L.foreArm / 2);
      put('hj' + q, 'thigh' + q, -L.thigh / 2); put('kn' + q, 'thigh' + q, L.thigh / 2); put('an' + q, 'shin' + q, -L.shin / 2);
    }
    const names = Object.keys(X), at = Object.fromEntries(names.map((n, i) => [n, i]));
    const x = names.map(n => X[n]), v = this._rootVel.clone(), sp = v.length();
    const fwd = V(1, 0, 0).transformDirection(root.matrixWorld); fwd.y = 0; fwd.normalize();
    const lat = V(0, 0, 1).transformDirection(root.matrixWorld); lat.y = 0; lat.normalize();
    const way = Math.sign(s.lean || 0.01);
    // thrown on, up a little and clear of the bike to the low side; the chest goes first over the bars
    v.addScaledVector(lat, way * (1.5 + Math.min(1.4, sp * 0.07))); v.y += 1.3 + Math.min(2.2, sp * 0.1);
    const spin = 1.2 + Math.min(4.5, sp * 0.22), roll = way * (0.8 + Math.min(2.5, sp * 0.1));
    const c = X.hip.clone().lerp(X.neck, 0.4), axis = V().crossVectors(UP, fwd).multiplyScalar(-1);
    const w = axis.multiplyScalar(-spin).addScaledVector(fwd, roll);
    const h = 1 / 120, prev = x.map(p => p.clone().addScaledVector(_a.copy(v).add(_b.crossVectors(w, _c.copy(p).sub(c))), -h));
    // bones, trunk braces, and soft limits [a, b, length, least length instead of exact, stiffness]
    const E = [], link = (a, b, len, min = 0, q = 1) => E.push([at[a], at[b], len, min, q]);
    link('hip', 'neck', L.torso); link('neck', 'head', 0.175); link('hip', 'head', 0.6, 1, 0.5);
    link('sh_l', 'sh_r', 2 * SHOULDER); link('hj_l', 'hj_r', 2 * HIP);
    for (const q of ['_l', '_r']) {
      const o = q === '_l' ? '_r' : '_l';
      link('neck', 'sh' + q, Math.hypot(0.07, SHOULDER)); link('hip', 'sh' + q, Math.hypot(L.torso - 0.07, SHOULDER)); link('hip', 'hj' + q, Math.hypot(0.03, HIP));
      link('neck', 'hj' + q, Math.hypot(L.torso + 0.03, HIP)); link('sh' + q, 'hj' + o, Math.hypot(L.torso - 0.04, SHOULDER + HIP), 0, 0.5);
      link('head', 'sh' + q, 0.3, 0, 0.3);
      link('sh' + q, 'el' + q, L.upperArm); link('el' + q, 'wr' + q, L.foreArm); link('hj' + q, 'kn' + q, L.thigh); link('kn' + q, 'an' + q, L.shin);
      link('sh' + q, 'wr' + q, 0.24, 1); link('hj' + q, 'an' + q, 0.42, 1, 0.6); link('neck', 'kn' + q, 0.42, 1, 0.6); link('el' + q, 'hip', 0.26, 1, 0.5);
      link('wr' + q, 'head', 0.24, 1, 0.5);
    }
    link('kn_l', 'kn_r', 0.17, 1); link('an_l', 'an_r', 0.17, 1, 0.6);
    const R = names.map(n => ({ hip: 0.13, neck: 0.11, head: 0.15, sh: 0.09, hj: 0.11, el: 0.055, wr: 0.045, kn: 0.075, an: 0.075 })[n.split('_')[0]]);
    // limbs also touch half way along
    const mids = [['hip', 'neck', 0.12]];
    for (const q of ['_l', '_r']) mids.push(['sh' + q, 'el' + q, 0.05], ['el' + q, 'wr' + q, 0.045], ['hj' + q, 'kn' + q, 0.08], ['kn' + q, 'an' + q, 0.065]);
    const M = mids.map(([a, b, r]) => [at[a], at[b], r]);
    this.tb = { M, bike: this._bikeBoxes(), was: root.matrixWorld.clone(), now: new THREE.Matrix4(), inv: new THREE.Matrix4(), back: new THREE.Matrix4(), dt: 1 / 60, p: X.hip, x, prev, at, E, R, t: 0, rest: 0, up: 0, acc: 0, y0: root.position.y, v: V(), from: V(), fwd, knee: [V(), V()] };
  }

  _tumble(dt) {
    const tb = this.tb;
    tb.t += dt;
    if (tb.up === 0) {
      const h = 1 / 120;
      tb.acc = Math.min(tb.acc + dt, 0.1);
      tb.now.copy(this.model.root.matrixWorld); tb.inv.copy(tb.now).invert(); tb.back.multiplyMatrices(tb.was, tb.inv); tb.dt = dt;
      tb.from.copy(tb.p); let steps = 0;
      for (; tb.acc >= h; tb.acc -= h, steps++) this._ragdoll(h);
      tb.was.copy(tb.now);
      if (steps) tb.v.copy(tb.p).sub(tb.from).multiplyScalar(1 / (steps * h));
      const low = tb.p.y < this._groundY(tb.p.x, tb.p.z) + 0.35;
      // at rest: slow on the ground, or quite still wherever he lies (draped over the bike)
      tb.rest = tb.t > 0.3 && tb.v.length() < (low ? 0.45 : 0.15) ? tb.rest + dt : 0;
      if (tb.rest > 0.8) { tb.up = 1e-4; tb.lie = tb.x.map(p => p.clone()); }
    } else {
      tb.up = Math.min(1, tb.up + dt / 1.7);
      this._getUp(tb);
    }
    this._poseFromPoints(tb);
  }

  /** One Verlet step with bones, joint limits and the ground. */
  _ragdoll(h) {
    const { x, prev, E, R, at } = this.tb, n = x.length;
    for (let i = 0; i < n; i++) {
      const p = x[i], o = prev[i], vx = p.x - o.x, vy = p.y - o.y, vz = p.z - o.z; o.copy(p);
      p.x += vx * 0.9995; p.y += vy * 0.9995 - 9.81 * h * h; p.z += vz * 0.9995;
    }
    // knees fold forwards and elbows back, with the body's own front as reference
    const sh = _a.copy(x[at.sh_r]).sub(x[at.sh_l]), sp = _b.copy(x[at.neck]).sub(x[at.hip]), front = _c.crossVectors(sp, sh).normalize();
    for (const q of ['_l', '_r']) for (const [a, m, b, way] of [['hj', 'kn', 'an', 1], ['sh', 'el', 'wr', -1]]) {
      const A = x[at[a + q]], M = x[at[m + q]], C = x[at[b + q]];
      const bend = ((M.x - (A.x + C.x) / 2) * front.x + (M.y - (A.y + C.y) / 2) * front.y + (M.z - (A.z + C.z) / 2) * front.z) * way;
      if (bend < 0.02) { const k = (0.02 - bend) * 0.25 * way; M.addScaledVector(front, k); A.addScaledVector(front, -k / 2); C.addScaledVector(front, -k / 2); }
    }
    for (let it = 0; it < 6; it++) for (const [i, j, len, min, q] of E) {
      const a = x[i], b = x[j], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      if (min && d > len) continue;
      const c = (d - len) / d * 0.5 * q;
      a.x += dx * c; a.y += dy * c; a.z += dz * c; b.x -= dx * c; b.y -= dy * c; b.z -= dz * c;
    }
    this._offBike(h);
    for (let i = 0; i < n; i++) {
      const p = x[i], o = prev[i], gy = this._groundY(p.x, p.z) + R[i];
      if (p.y >= gy) continue;
      const into = gy - p.y, vy = p.y - o.y; p.y = gy;
      o.y = p.y + Math.min(0, vy) * 0.12;                        // hardly any bounce
      // cloth on dirt: sliding friction grows with how hard the point is pressed down
      const dx = p.x - o.x, dz = p.z - o.z, sl = Math.hypot(dx, dz) || 1e-9, cut = Math.min(1, (0.75 * into + 9.81 * h * h * 0.75) / sl);
      o.x += dx * cut; o.z += dz * cut;
    }
  }

  /** The bike as rounded boxes in root space: [centre x, y, half x, y, z]. Frame with engine and tank, both wheels, bars. */
  _bikeBoxes() {
    const g = this.g, wb = g.wheelbase || 1.4, r = 0.32, top = g.seat.y - 0.03, box = (x0, x1, y0, y1, hz) => [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, hz];
    return [
      box(-0.12, wb - 0.3, 0.24, top, 0.13), box(g.seat.x + 0.2, g.grip.x + 0.08, 0.4, g.grip.y - 0.12, 0.13),
      box(-r, wb + r, 0.02, 2 * r, 0.05), box(g.grip.x - 0.05, g.grip.x + 0.07, g.grip.y - 0.05, g.grip.y + 0.04, Math.abs(g.grip.z) + 0.02),
    ];
  }

  /** Keep the body out of the sliding bike: a contact takes the bike's own speed along the normal, with some drag. */
  _offBike(h) {
    const { x, prev, R, M, bike, inv, back, now, acc, dt } = this.tb, late = (acc - h) / dt, n = x.length;
    for (let k = 0; k < n + M.length; k++) {
      const m = k < n ? null : M[k - n], i = m ? m[0] : k, j = m ? m[1] : k, r = m ? m[2] : R[k];
      const p = m ? _a.copy(x[i]).lerp(x[j], 0.5) : _a.copy(x[i]);
      // where this spot of the bike was a frame ago; the bike moves on over the substeps
      const v = _b.copy(p).applyMatrix4(back).sub(p).negate(), q = _c.copy(p).addScaledVector(v, late).applyMatrix4(inv);
      let deep = 0;
      for (const [cx, cy, hx, hy, hz] of bike) {
        const dx = q.x - cx, dy = q.y - cy, dz = q.z, ex = Math.abs(dx) - hx, ey = Math.abs(dy) - hy, ez = Math.abs(dz) - hz;
        if (ex > r || ey > r || ez > r) continue;
        const ox = Math.max(ex, 0), oy = Math.max(ey, 0), oz = Math.max(ez, 0), out = Math.hypot(ox, oy, oz);
        const d = r - (out > 0 ? out : Math.max(ex, ey, ez));
        if (d <= deep) continue;
        deep = d;
        if (out > 1e-6) _d.set(ox * Math.sign(dx) / out, oy * Math.sign(dy) / out, oz * Math.sign(dz) / out);
        else if (ez >= ey && ez >= ex) _d.set(0, 0, Math.sign(dz) || 1); else if (ey >= ex) _d.set(0, Math.sign(dy) || 1, 0); else _d.set(Math.sign(dx) || 1, 0, 0);
      }
      if (!deep) continue;
      const nrm = _d.transformDirection(now), push = Math.min(deep, 0.02);
      v.multiplyScalar(h / dt);
      for (const e of i === j ? [i] : [i, j]) {
        const P = x[e], O = prev[e];
        P.addScaledVector(nrm, push);
        // speed relative to the bike: none into it, a little less along it
        const ux = P.x - O.x - v.x, uy = P.y - O.y - v.y, uz = P.z - O.z - v.z, un = ux * nrm.x + uy * nrm.y + uz * nrm.z, keep = Math.min(Math.max(un - push, 0), un), f = 0.97;
        O.set(P.x - v.x - (ux - un * nrm.x) * f - keep * nrm.x, P.y - v.y - (uy - un * nrm.y) * f - keep * nrm.y, P.z - v.z - (uz - un * nrm.z) * f - keep * nrm.z);
      }
    }
  }

  /** Lying, over hands and knees, to standing: the points move, the solver keeps the limbs' lengths. */
  _getUp(tb) {
    const { x, lie, at } = tb, hip = lie[at.hip], gy = this._groundY(hip.x, hip.z), f = tb.fwd, up = tb.up;
    const r = _a.crossVectors(f, UP);                            // his right
    const go = ramp(0, 0.45, up), rise = ramp(0.42, 1, up);
    const goal = (n, kneel, stand) => {
      const p = x[at[n]], k = [0, 1, 2].map(j => lerp(kneel[j], stand[j], rise));
      p.set(hip.x + f.x * k[0] + r.x * k[2], gy + k[1], hip.z + f.z * k[0] + r.z * k[2]);
      p.lerp(_b.copy(lie[at[n]]), 1 - go);
    };
    goal('hip', [-0.12, 0.5, 0], [0, 0.98, 0]); goal('neck', [0.24, 0.86, 0], [0.05, 1.5, 0]); goal('head', [0.38, 0.95, 0], [0.09, 1.67, 0]);
    for (const [q, s] of [['_l', -1], ['_r', 1]]) {
      goal('sh' + q, [0.2, 0.8, 0.19 * s], [0.03, 1.43, 0.19 * s]); goal('hj' + q, [-0.12, 0.47, 0.1 * s], [0, 0.95, 0.1 * s]);
      goal('wr' + q, [0.42, 0.42 - 0.1 * s, 0.2 * s], [0.1, 0.9, 0.29 * s]); goal('el' + q, [0.1, 0.6, 0.36 * s], [-0.08, 1.15, 0.31 * s]);
      goal('an' + q, s > 0 ? [0.22, 0.14, 0.13] : [-0.42, 0.14, -0.12], [0.02 + 0.03 * s, 0.145, 0.12 * s]);
      goal('kn' + q, s > 0 ? [0.4, 0.55, 0.16] : [0.12, 0.12, -0.12], [0.1, 0.56, 0.13 * s]);
    }
  }

  _poseFromPoints(tb) {
    const { x, at } = tb, P = this._fall ||= { ...this.pose, hip: V(), neck: V(), hands: [V(), V()], feet: [V(), V()], elbows: [V(), V()], knees: [V(), V()], look: { yaw: 0, roll: 0, pitch: -0.1 }, headFollow: 1, footPitch: [0, 0], footYaw: [0, 0], twist: 0, pelvis: 0.1, reach: 0, fp: false };
    const root = this.model.root;
    // body frame: hip, spine up, shoulders right
    const y = _a.copy(x[at.neck]).sub(x[at.hip]).normalize(), z = _b.copy(x[at.sh_r]).sub(x[at.sh_l]).add(_c.copy(x[at.hj_r]).sub(x[at.hj_l]));
    z.addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 1e-6) z.set(y.y, -y.x, 0); z.normalize();
    _q.setFromRotationMatrix(_m.makeBasis(_c.crossVectors(y, z), y, z));
    _m.compose(x[at.hip], _q, ONE);
    const inv = _m2.copy(_m).invert(), to = (n, out) => out.copy(x[at[n]]).applyMatrix4(inv);
    P.hip.set(0, 0, 0); to('neck', P.neck);
    P.neck.setLength(clamp(P.neck.length(), 0.94 * L.torso, 1.03 * L.torso));
    ['_l', '_r'].forEach((q, i) => {
      to('wr' + q, P.hands[i]); to('an' + q, P.feet[i]); to('el' + q, P.elbows[i]); to('kn' + q, P.knees[i]);
      // keep targets within the limbs
      const s = i ? 1 : -1; _d.set(0, L.torso - 0.07, SHOULDER * s); _p.copy(P.hands[i]).sub(_d).clampLength(0.05, 0.585); P.hands[i].copy(_d).add(_p);
      _d.set(0, -0.03, HIP * s); _p.copy(P.feet[i]).sub(_d).clampLength(0.1, 0.848); P.feet[i].copy(_d).add(_p);
    });
    poseBones(this.bones, P);
    ['_l', '_r'].forEach((q, i) => {
      // hands and boots continue their limbs, half relaxed
      const B = this.bones, hand = B['hand' + q], fore = B['fore' + q], foot = B['foot' + q], shin = B['shin' + q];
      hand.quaternion.copy(fore.quaternion).multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), Math.PI / 2));
      hand.position.set(-WRIST[0], -WRIST[1], 0).applyQuaternion(hand.quaternion).add(P.hands[i]);
      poseLever(this.arms[i].lever, this.arms[i].tip, hand, 0.024, -0.012);
      foot.quaternion.copy(shin.quaternion).multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), -0.35 * (1 - ramp(0.5, 1, tb.up))));
      foot.position.set(-ANKLE[0], -ANKLE[1], 0).applyQuaternion(foot.quaternion).add(P.feet[i]);
    });
    root.updateWorldMatrix(true, false);
    _m2.copy(root.matrixWorld).invert().multiply(_m).decompose(this.group.position, this.group.quaternion, _a);
    this._eye.copy(this.head.position).applyMatrix4(_m2);
  }

  _endTumble() {
    this.tb = null;
    this.group.position.set(0, 0, 0); this.group.quaternion.identity();
    Object.assign(this, { stand: 0, footDown: 1, sink: 0, sinkV: 0, legOut: 0, dab: 0, tuck: 0, turn: 0, wheel: 0, slope: 0, shift: 0, lie: 0, push: 0 });
  }

  dispose() {
    this._gone = true;
    this.group.removeFromParent();
    if (!this.skin) return;
    this.skin.geometry.dispose(); this.skin.material.map?.dispose(); this.skin.material.dispose(); this.skin.skeleton.dispose();
  }
}
