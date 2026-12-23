// The CC0 base body: joints, skin weights and the interpolated A-pose to riding pose.
import fs from 'node:fs';
import * as T from 'three';
import { BONES, LENGTHS, bindBones, bindPose, segment } from '../../src/sim/rider-skeleton.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const I = Object.fromEntries(BONES.map((n, i) => [n, i]));

/** Body in +X forward, +Y up, +Z right, metres, A-pose. */
export function loadBody(file) {
  const b = fs.readFileSync(file), u = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + 8));
  const o = b.byteOffset + 8;
  return { pos: new Float32Array(b.buffer.slice(o, o + u[0] * 12)), idx: new Uint32Array(b.buffer.slice(o + u[0] * 12, o + u[0] * 12 + u[1] * 12)) };
}

// Joints measured on the mesh (right side).
const J = {
  hip: V(0.005, 0.885, 0), neck: V(-0.015, 1.415, 0), head: V(0.045, 1.574, 0),
  sh: V(-0.018, 1.35, 0.178), el: V(-0.005, 1.1, 0.293), wr: V(0.07, 0.875, 0.374),
  hj: V(0.01, 0.857, 0.09), kn: V(-0.003, 0.465, 0.134), an: V(-0.05, 0.1, 0.172),
};
export const RADIAL = 1.06;
const flip = (v, s) => V(v.x, v.y, v.z * s);

/** Weights of the bones at an A-pose point. Joints blend over a few centimetres. */
export function weightsAt(x, y, z) {
  const s = z >= 0 ? 1 : -1, sf = s > 0 ? '_r' : '_l', az = Math.abs(z), w = {};
  // arm: along the shoulder-elbow line
  const ux = J.el.y - J.sh.y, uz = J.el.z - J.sh.z, ul = Math.hypot(ux, uz);
  const along = ((y - J.sh.y) * ux + (az - J.sh.z) * uz) / ul;
  const off = ((az - J.sh.z) * -ux + (y - J.sh.y) * uz) / ul; // outward of the arm axis
  let arm = 0;
  if (y > 0.6 && az > 0.1) {
    // The arm root is a slanted plane: high on the shoulder it starts further in.
    arm = smooth(-0.075, 0.065, along + 0.35 * off);
    const armpit = 1.255;                         // below it a slanted line parts the arm from the ribs
    if (y < armpit) arm = az > Math.min(0.27, 0.168 + 0.3 * (armpit - y)) ? 1 : 0;
  }
  const legTop = J.hj.y;
  if (arm > 0) {
    const t = along - ul;
    const lo = smooth(-0.045, 0.045, t);
    const fx = J.wr.y - J.el.y, fz = J.wr.z - J.el.z, fl = Math.hypot(fx, fz);
    const tw = ((y - J.el.y) * fx + (az - J.el.z) * fz) / fl - fl;
    const ha = smooth(-0.02, 0.02, tw);
    w['upper' + sf] = arm * (1 - lo);
    w['fore' + sf] = arm * lo * (1 - ha);
    w['hand' + sf] = arm * lo * ha;
  }
  const body = 1 - arm;
  if (body > 0) {
    // hip crease: a plane sloping up and outward from the crotch
    const crease = legTop + 0.02 + 0.45 * (az - 0.09) - 0.25 * (x - 0.0);
    const leg = smooth(0.075, -0.075, y - crease) * smooth(-0.012, 0.03, az + smooth(0.9, 0.72, y) * 0.05);
    const kneeT = smooth(0.055, -0.055, y - J.kn.y), foot = smooth(0.03, -0.03, y - J.an.y);
    const up = smooth(0.93, 1.17, y), head = smooth(1.425, 1.5, y + 0.25 * x);
    w['thigh' + sf] = body * leg * (1 - kneeT);
    w['shin' + sf] = body * leg * kneeT * (1 - foot);
    w['foot' + sf] = body * leg * kneeT * foot;
    const rest = body * (1 - leg);
    w.hips = rest * (1 - up); w.torso = rest * up * (1 - head); w.head = rest * up * head;
  }
  return Object.entries(w).filter(e => e[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, q]) => [I[n], q]);
}

const mk = () => Object.fromEntries(BONES.map(n => [n, new T.Object3D()]));
const LEN = { upper: LENGTHS.upperArm, fore: LENGTHS.foreArm, thigh: LENGTHS.thigh, shin: LENGTHS.shin };

/** A-pose bones in the solver's frame conventions, unit scale, plus the length of every limb. */
function restBones() {
  const B = mk(), UPZ = V(0, 0, 1), len = {};
  const spine = J.neck.clone().sub(J.hip), l = spine.length(); spine.normalize();
  const fwd = V().crossVectors(spine, UPZ);
  for (const n of ['hips', 'torso']) { B[n].position.copy(J.hip); B[n].quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(fwd, spine, UPZ)); }
  // The bald head leans forward a little less than the solver's level gaze.
  B.head.position.copy(J.head);
  len.torso = l;
  for (const s of [-1, 1]) {
    const q = s > 0 ? '_r' : '_l', f = n => flip(J[n], s);
    for (const [n, a, b, side] of [['upper', 'sh', 'el', UPZ], ['fore', 'el', 'wr', UPZ], ['thigh', 'hj', 'kn', UPZ], ['shin', 'an', 'kn', UPZ]]) {
      segment(B[n + q], f(a), f(b), LEN[n], side); B[n + q].scale.set(1, 1, 1); len[n] = J[a].distanceTo(J[b]);
    }
    B['hand' + q].position.copy(f('wr')).sub(V(-0.062, 0.019, 0));
    B['foot' + q].position.copy(f('an')).add(V(0.06, -0.07, 0));
  }
  for (const n of BONES) B[n].updateMatrix();
  return { B, len };
}

/**
 * Bone matrices (A-pose to group space) at t: 0 = A-pose, 1 = bind pose.
 * Bones turn along the shortest arc and stay attached to their parents.
 */
export function poseTrack() {
  const { B: A, len } = restBones(), E = mk();
  bindBones(E);
  const inv = Object.fromEntries(BONES.map(n => [n, A[n].matrix.clone().invert()]));
  const P = bindPose();
  const out = new Float32Array(BONES.length * 16), m = new T.Matrix4(), q = new T.Quaternion();
  return t => {
    const at = n => q.copy(A[n].quaternion).slerp(E[n].quaternion, t).clone();
    const lens = n => T.MathUtils.lerp(len[n] * RADIAL, LEN[n] * (E[n + '_r'].scale.y), t);
    const put = (n, pos, quat, sy) => {
      m.compose(pos, quat, V(RADIAL, sy, RADIAL)).multiply(inv[n]).toArray(out, I[n] * 16);
    };
    const hip = J.hip.clone().lerp(P.hip, t);
    const tq = at('torso'), hq = at('hips');
    const tl = T.MathUtils.lerp(len.torso * RADIAL, LENGTHS.torso, t);
    put('hips', hip, hq, RADIAL); put('torso', hip, tq, tl / len.torso);
    const Y = V(0, 1, 0).applyQuaternion(tq), X = V(1, 0, 0).applyQuaternion(tq);
    const neck = hip.clone().addScaledVector(Y, tl);
    put('head', t < 1 ? neck.clone().addScaledVector(Y, 0.17).addScaledVector(X, 0.05 - 0.015 * t) : E.head.position, at('head'), RADIAL);
    for (const s of [-1, 1]) {
      const k = s > 0 ? '_r' : '_l', Z = V(0, 0, 1);
      const sh = neck.clone().addScaledVector(Y, -0.07).addScaledVector(X, -0.02 * t).addScaledVector(Z, 0.19 * s);
      const limb = (n, from, sign) => {
        const quat = at(n + k), L = lens(n), d = V(0, sign * L, 0).applyQuaternion(quat);
        put(n + k, from.clone().addScaledVector(d, 0.5), quat, L / len[n]);
        return from.clone().add(d);
      };
      const el = limb('upper', sh, 1), wr = limb('fore', el, 1);
      put('hand' + k, wr.clone().sub(V(-0.062, 0.019, 0)), at('hand' + k), RADIAL);
      const hj = hip.clone().addScaledVector(Z, 0.1 * s).add(V(0, -0.03, 0).applyQuaternion(hq));
      const kn = limb('thigh', hj, 1), an = limb('shin', kn, -1);
      put('foot' + k, an.clone().add(V(0.06, -0.07, 0)), at('foot' + k), RADIAL);
    }
    return out;
  };
}

export function skin(pos, wi, ww, M, out) {
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let a = 0, b = 0, c = 0;
    for (let j = 0; j < 4; j++) {
      const w = ww[i * 4 + j]; if (!w) continue;
      const m = wi[i * 4 + j] * 16;
      a += w * (M[m] * x + M[m + 4] * y + M[m + 8] * z + M[m + 12]);
      b += w * (M[m + 1] * x + M[m + 5] * y + M[m + 9] * z + M[m + 13]);
      c += w * (M[m + 2] * x + M[m + 6] * y + M[m + 10] * z + M[m + 14]);
    }
    out[i * 3] = a; out[i * 3 + 1] = b; out[i * 3 + 2] = c;
  }
  return out;
}

/** Weights of every vertex, relaxed over the mesh so the armpit and crotch stretch evenly. */
export function skinWeights(pos, idx, rounds = 6) {
  const n = pos.length / 3, N = BONES.length;
  let w = new Float32Array(n * N), u = new Float32Array(n * N);
  for (let i = 0; i < n; i++) for (const [b, q] of weightsAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])) w[i * N + b] = q;
  const adj = adjacency(n, idx);
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n; i++) for (let b = 0; b < N; b++) {
      let s = 0; for (const j of adj[i]) s += w[j * N + b];
      u[i * N + b] = 0.5 * w[i * N + b] + 0.5 * s / (adj[i].size || 1);
    }
    [w, u] = [u, w];
  }
  const wi = new Uint8Array(n * 4), ww = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const top = [...w.subarray(i * N, i * N + N)].map((q, b) => [q, b]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const sum = top.reduce((s, e) => s + e[0], 0);
    top.forEach(([q, b], j) => { wi[i * 4 + j] = b; ww[i * 4 + j] = q / sum; });
  }
  return { wi, ww };
}

export function normals(pos, idx, out = new Float32Array(pos.length)) {
  out.fill(0);
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { out[i] += x; out[i + 1] += y; out[i + 2] += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}

export function adjacency(n, idx) {
  const s = Array.from({ length: n }, () => new Set());
  for (let k = 0; k < idx.length; k += 3) for (let j = 0; j < 3; j++) { const a = idx[k + j], b = idx[k + (j + 1) % 3]; s[a].add(b); s[b].add(a); }
  return s;
}
