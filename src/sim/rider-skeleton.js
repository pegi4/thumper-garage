// Rider skeleton: nineteen flat bones placed from joint targets.
//
// The same solver poses the bones in the ride and in tools/build-rider.mjs, which binds the skinned
// clothing. BIND is the pose the clothing was draped in (seated, a little off the saddle), so the
// folds are at rest in the pose seen most of the time.
//
// Space: the rider group (bike root). +X forward, +Y up, +Z the rider's right. Metres.
import * as THREE from 'three';

export const LENGTHS = { upperArm: 0.3, foreArm: 0.29, thigh: 0.44, shin: 0.41, torso: 0.52 };
/** Bone order used by the skin indices. Left before right. */
export const BONES = [
  'hips', 'torso', 'head',
  'upper_l', 'upper_r', 'fore_l', 'fore_r', 'hand_l', 'hand_r', 'lever_l', 'lever_r',
  'thigh_l', 'thigh_r', 'shin_l', 'shin_r', 'foot_l', 'foot_r', 'tip_l', 'tip_r',
];
export const SHOULDER = 0.19, HIP = 0.1;
/** Hand frame: the wrist and the knuckle the lever fingers turn on. */
export const WRIST = [-0.062, 0.019, 0], KNUCKLE = [0.002, 0.031, 0];
/** Lever finger: first bone, second bone, last bone (metres). The last joint keeps its bend. */
export const FINGER = [0.043, 0.03, 0.021];
/** Middle of the lever blade under the fingers, hand frame: at rest and pulled. For a bike whose lever is not found, and the bind pose. */
export const LEVER_REST = [0.058, -0.012], LEVER_PULLED = [0.034, -0.01];
/** Foot frame: origin above the middle of the sole, ankle behind and above it. */
export const ANKLE = [-0.06, 0.07, 0], SOLE = [0.06, -0.07, 0];

const v = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const _dir = v(), _z = v(), _x = v(), _perp = v(), _tdir = v(), _side = v(), _fwd = v(), _hside = v(), _hdir = v(), _hfwd = v();
const _sh = v(), _elbow = v(), _knee = v(), _pole = v(), _hj = v(), _t = v();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

/** Two-bone IK: root a to target c with bone lengths l1, l2, bending towards `pole`. */
export function ik(a, c, l1, l2, pole, outMid) {
  const d = _dir.copy(c).sub(a);
  const L = Math.min((l1 + l2) * 0.999, Math.max(Math.abs(l1 - l2) + 1e-3, d.length()));
  d.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const perp = _perp.copy(pole).addScaledVector(d, -pole.dot(d));
  if (perp.lengthSq() < 1e-8) perp.set(0, 1, 0);
  perp.normalize();
  return outMid.copy(a).addScaledVector(d, x).addScaledVector(perp, h);
}

/** Centre a bone on p0-p1 with its Y along it and its Z near `side`. */
export function segment(bone, p0, p1, len, side) {
  const dir = _dir.copy(p1).sub(p0), L = dir.length() || 1e-4;
  bone.position.copy(p0).addScaledVector(dir, 0.5);
  dir.multiplyScalar(1 / L);
  const z = _z.copy(side).addScaledVector(dir, -side.dot(dir));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(dir, -dir.x);
  z.normalize();
  bone.quaternion.setFromRotationMatrix(_m.makeBasis(_x.crossVectors(dir, z), dir, z));
  bone.scale.set(1, L / len, 1);
}

/** Hand frame on a horizontal bar: Z along the bar, X forward. */
export function handFrame(hand, position, axis, roll = 0) {
  hand.position.copy(position);
  const x = _x.crossVectors(UP, axis).normalize();
  hand.quaternion.setFromRotationMatrix(_m.makeBasis(x, _t.crossVectors(axis, x), axis));
  if (roll) hand.rotateZ(roll);
}

/**
 * Place every bone but the hands.
 * P: hip, neck (torso ends) · hands[2] wrists · feet[2] ankles (left, right) · look {yaw, roll, pitch}
 *    twist (shoulders about the spine) · pelvis (pelvis lean less than the chest)
 *    kneeOut[2], kneeUp[2], elbowOut[2], elbowUp[2] bend directions, or knees[2], elbows[2] points to bend towards
 *    footPitch[2] · footYaw[2] · headFollow · fp (first person: elbows stay low)
 */
export function poseBones(B, P) {
  const L = LENGTHS;
  const tdir = _tdir.copy(P.neck).sub(P.hip);
  const tl = tdir.length(); tdir.multiplyScalar(1 / tl);
  const flat = _hside.set(P.sideX || 0, P.sideY || 0, 1).addScaledVector(tdir, -tdir.z - (P.sideX || 0) * tdir.x - (P.sideY || 0) * tdir.y).normalize();
  const hfwd = _hfwd.crossVectors(tdir, flat);
  // Shoulder line, turned about the spine.
  const tw = P.twist || 0;
  const side = _side.copy(flat).multiplyScalar(Math.cos(tw)).addScaledVector(hfwd, Math.sin(tw));
  const fwd = _fwd.crossVectors(tdir, side);
  const torso = B.torso;
  torso.position.copy(P.hip);
  torso.quaternion.setFromRotationMatrix(_m.makeBasis(fwd, tdir, side));
  torso.scale.set(1, tl / L.torso, 1);
  // Pelvis leans less than the chest: the back rounds between them.
  const pv = P.pelvis || 0;
  _hdir.copy(tdir).multiplyScalar(Math.cos(pv)).addScaledVector(hfwd, -Math.sin(pv));
  B.hips.position.copy(P.hip);
  B.hips.quaternion.setFromRotationMatrix(_m.makeBasis(_x.crossVectors(_hdir, flat), _hdir, flat));
  // Head: near the gaze, not the torso.
  B.head.position.copy(P.neck).addScaledVector(tdir, 0.17).addScaledVector(fwd, 0.035);
  B.head.quaternion.setFromEuler(_e.set(P.look.roll, P.look.yaw, P.look.pitch, 'YXZ'));
  if (P.headFollow) B.head.quaternion.slerp(torso.quaternion, P.headFollow);

  for (let i = 0; i < 2; i++) {
    const sd = i ? 1 : -1, s = i ? '_r' : '_l';
    const end = P.hands[i];
    const sh = _sh.copy(P.neck).addScaledVector(tdir, -0.07).addScaledVector(side, SHOULDER * sd).addScaledVector(fwd, -0.02 + (P.reach || 0));
    ik(sh, end, L.upperArm, L.foreArm, P.elbows ? _pole.copy(P.elbows[i]).sub(sh) : _pole.set(-0.65, P.elbowUp[i], sd * P.elbowOut[i]), _elbow);
    if (P.fp) {
      // The helmet camera follows only part of the torso motion: keep the elbow under the frame.
      const d = _t.subVectors(_elbow, end);
      d.x = Math.min(d.x, -0.23); d.y = Math.min(d.y, 0.045);
      _elbow.copy(end).addScaledVector(d.normalize(), L.foreArm);
    }
    segment(B['upper' + s], sh, _elbow, L.upperArm, side);
    segment(B['fore' + s], _elbow, end, L.foreArm, side);

    const hj = _hj.copy(P.hip).addScaledVector(flat, HIP * sd).addScaledVector(_hdir, -0.03);
    const ankle = P.feet[i];
    ik(hj, ankle, L.thigh, L.shin, P.knees ? _pole.copy(P.knees[i]).sub(hj) : _pole.set(1, P.kneeUp?.[i] ?? 0.3, sd * P.kneeOut[i]), _knee);
    segment(B['thigh' + s], hj, _knee, L.thigh, UPZ);
    segment(B['shin' + s], ankle, _knee, L.shin, UPZ);
    const foot = B['foot' + s];
    foot.quaternion.setFromEuler(_e.set(0, P.footYaw?.[i] || 0, P.footPitch?.[i] || 0, 'YZX'));
    // Turn about the sole, so the boot stays on the peg.
    foot.position.set(-ANKLE[0], -ANKLE[1], 0).add(ankle);
    _t.set(...SOLE).applyQuaternion(foot.quaternion);
    foot.position.x += SOLE[0] - _t.x; foot.position.y += SOLE[1] - _t.y; foot.position.z -= _t.z;
  }
}
const UPZ = new THREE.Vector3(0, 0, 1);

/**
 * Finger over a lever whose blade is centred on (lx, ly) in the hand frame. The last joint lies on top and in
 * front of the blade, so the tip hangs down over its front edge. Returns {knuckle, mid, last, tip} as [x, y].
 */
export function fingerOver(lx, ly, out = {}) {
  const [a, b, c] = FINGER, [kx, ky] = KNUCKLE;
  let dx = lx + 0.006 - kx, dy = ly + 0.0165 - ky, d = Math.hypot(dx, dy) || 1e-6;
  const L = Math.min((a + b) * 0.985, Math.max(0.03, d)); dx /= d; dy /= d;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  // the middle joint stands up, away from the bar
  const mid = out.mid ||= [0, 0], last = out.last ||= [0, 0], tip = out.tip ||= [0, 0];
  mid[0] = kx + dx * x - dy * h; mid[1] = ky + dy * x + dx * h;
  last[0] = kx + dx * L; last[1] = ky + dy * L;
  const q = Math.atan2(last[1] - mid[1], last[0] - mid[0]) - 0.62;
  tip[0] = last[0] + Math.cos(q) * c; tip[1] = last[1] + Math.sin(q) * c;
  return out;
}
/**
 * How far the hand turns down over the grip so a finger reaches a blade at (lx, ly) in the hand frame (rad, 0 or less).
 * Nothing for a lever within reach. The low levers of the Tomos A35 need it. 4 mm is what the finger pad gives.
 */
export function leverRoll(lx, ly) {
  const cx = KNUCKLE[0] - 0.006, cy = KNUCKLE[1] - 0.0165, L = (FINGER[0] + FINGER[1]) * 0.985 + 0.004;
  if (Math.hypot(lx - cx, ly - cy) <= L) return 0;
  const p = Math.hypot(lx, ly), c = Math.hypot(cx, cy);
  const widest = Math.acos(Math.max(-1, Math.min(1, (p * p + c * c - L * L) / (2 * p * c))));
  return -Math.min(0.6, Math.max(0, Math.atan2(cy, cx) - Math.atan2(ly, lx) - widest));
}
const turn = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);
const BIND_FINGER = fingerOver(...LEVER_REST), BIND_1 = turn(KNUCKLE, BIND_FINGER.mid), BIND_2 = turn(BIND_FINGER.mid, BIND_FINGER.last), _f = {};

/** Lay the lever fingers over a blade centred on (lx, ly) in the hand frame. */
export function poseLever(lever, tip, hand, lx, ly) {
  const f = fingerOver(lx, ly, _f);
  lever.position.set(...KNUCKLE).applyQuaternion(hand.quaternion).add(hand.position);
  lever.quaternion.copy(hand.quaternion).multiply(_q.setFromAxisAngle(UPZ, turn(KNUCKLE, f.mid) - BIND_1));
  tip.position.set(f.mid[0], f.mid[1], 0).applyQuaternion(hand.quaternion).add(hand.position);
  tip.quaternion.copy(hand.quaternion).multiply(_q.setFromAxisAngle(UPZ, turn(f.mid, f.last) - BIND_2));
}

/** The pose the clothing is bound in. */
export function bindPose() {
  const hip = new THREE.Vector3(0.53, 1.07, 0), tau = 0.42;
  const hands = [-1, 1].map(s => new THREE.Vector3(0.878, 1.213, 0.348 * s));
  return {
    hip, neck: new THREE.Vector3(hip.x + Math.sin(tau) * LENGTHS.torso, hip.y + Math.cos(tau) * LENGTHS.torso, 0),
    hands, feet: [-1, 1].map(s => new THREE.Vector3(0.445, 0.561, 0.174 * s)),
    look: { yaw: 0, roll: 0, pitch: 0 }, kneeOut: [0.3, 0.3], elbowOut: [0.6, 0.6], elbowUp: [-0.65, -0.65], pelvis: 0.3,
  };
}

/** Put bones in the bind pose. The ankle-to-sole pitch and levers are neutral. */
export function bindBones(B) {
  const P = bindPose();
  poseBones(B, P);
  for (let i = 0; i < 2; i++) {
    const s = i ? '_r' : '_l', hand = B['hand' + s];
    hand.quaternion.identity();
    hand.position.copy(P.hands[i]).sub(_t.set(...WRIST));
    B['lever' + s].position.set(...KNUCKLE).add(hand.position);
    B['lever' + s].quaternion.identity();
    B['tip' + s].position.set(BIND_FINGER.mid[0], BIND_FINGER.mid[1], 0).add(hand.position);
    B['tip' + s].quaternion.identity();
  }
  for (const n of BONES) { B[n].updateMatrix(); }
}
