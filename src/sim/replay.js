// Lap recording + ghost replay for Time Trial.
//
//   const rec = new LapRecorder();        rec.start();
//   each frame: rec.sample(lapTime, model.root)   (keeps ~15 samples/s)
//   const data = rec.finish(lapTime);     → { hz, t:Float32Array, p:Float32Array(n*3), q:Float32Array(n*4), time }
//   saveGhost(storage, bikeId, data, mode) / loadGhost(storage, bikeId, mode)
//   const ghost = new GhostBike(model.geometry); scene.add(ghost.group);
//   ghost.show(data, lapTime)             // translucent bike + rider at that moment of the best lap
//
// Recording is pure data (node-testable); GhostBike needs three.js only.
import * as THREE from 'three';
import { ghostKey } from './game.js';

export class LapRecorder {
  constructor(hz = 15) { this.hz = hz; this.reset(); }
  reset() { this.t = []; this.p = []; this.q = []; this._next = 0; this.active = false; }
  start() { this.reset(); this.active = true; }
  stop() { this.active = false; }

  /** @param {number} t lap time @param {{position:THREE.Vector3, quaternion:THREE.Quaternion}} obj */
  sample(t, obj) {
    if (!this.active || t < this._next - 1e-3) return;
    this._next = Math.max(this._next + 1 / this.hz, t - 0.5 / this.hz);
    const P = obj.position, Q = obj.quaternion;
    this.t.push(t); this.p.push(P.x, P.y, P.z); this.q.push(Q.x, Q.y, Q.z, Q.w);
  }

  /** Close the lap (adds a final sample at `time`). */
  finish(time, obj) {
    if (obj) { this._next = 0; this.sample(time, obj); }
    this.active = false;
    return { hz: this.hz, time, t: Float32Array.from(this.t), p: Float32Array.from(this.p), q: Float32Array.from(this.q) };
  }
}

const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;

export function encodeGhost(d) {
  return JSON.stringify({ v: 1, hz: d.hz, time: r3(d.time), t: Array.from(d.t, r2), p: Array.from(d.p, r2), q: Array.from(d.q, r3) });
}
export function decodeGhost(s) {
  try {
    const o = typeof s === 'string' ? JSON.parse(s) : s;
    if (!o || !o.t || !o.p || !o.q || o.p.length !== o.t.length * 3 || o.q.length !== o.t.length * 4) return null;
    return { hz: o.hz, time: o.time, t: Float32Array.from(o.t), p: Float32Array.from(o.p), q: Float32Array.from(o.q) };
  } catch (e) { return null; }
}
export function saveGhost(storage, bikeId, d, mode) { try { storage.setItem(ghostKey(bikeId, mode), encodeGhost(d)); return true; } catch (e) { return false; } }
export function loadGhost(storage, bikeId, mode) { try { return decodeGhost(storage.getItem(ghostKey(bikeId, mode))); } catch (e) { return null; } }

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
/**
 * Interpolated pose of a recording at time t. @returns {boolean} false outside the recording
 */
export function sampleGhost(d, t, outPos, outQuat) {
  const T = d.t, n = T.length;
  if (!n || t < 0 || t > T[n - 1] + 0.5) return false;
  // binary search
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
  const span = T[hi] - T[lo];
  const f = span > 1e-6 ? Math.min(1, Math.max(0, (t - T[lo]) / span)) : 0;
  const P = d.p, Q = d.q;
  outPos.set(P[lo * 3] + (P[hi * 3] - P[lo * 3]) * f, P[lo * 3 + 1] + (P[hi * 3 + 1] - P[lo * 3 + 1]) * f, P[lo * 3 + 2] + (P[hi * 3 + 2] - P[lo * 3 + 2]) * f);
  if (outQuat) {
    _qa.set(Q[lo * 4], Q[lo * 4 + 1], Q[lo * 4 + 2], Q[lo * 4 + 3]);
    _qb.set(Q[hi * 4], Q[hi * 4 + 1], Q[hi * 4 + 2], Q[hi * 4 + 3]);
    outQuat.slerpQuaternions(_qa, _qb, f);
  }
  return true;
}

/**
 * Translucent low-poly bike + rider in the bike-root frame (rear axle at origin,
 * +X forward), sized from the BikeModel geometry. ~20 draw-cheap meshes sharing
 * one material.
 */
export class GhostBike {
  constructor(geometry = {}) {
    const g = geometry;
    const wb = g.wheelbase || 1.45, rF = g.frontWheelRadius || 0.34, rR = g.rearWheelRadius || 0.33;
    const seat = g.seat || new THREE.Vector3(wb * 0.52, 0.93, 0);
    const grip = g.grip || new THREE.Vector3(wb * 0.77, 1.12, 0.4);
    const peg = g.footpeg || new THREE.Vector3(wb * 0.54, 0.38, 0.17);
    this.group = new THREE.Group();
    this.group.name = 'ghost';
    // normal blending: an additive ghost vanishes against sunlit dirt and sky
    this.baseOpacity = 0.42; this.edgeOpacity = 0.75;
    this.mat = new THREE.MeshBasicMaterial({ color: 0x46c8ff, transparent: true, opacity: this.baseOpacity, depthWrite: false, fog: false });
    this.edgeMat = new THREE.MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: this.edgeOpacity, depthWrite: false, wireframe: true, fog: false });
    const add = (geo, x, y, z, rx = 0, ry = 0, rz = 0, wire = false) => {
      const m = new THREE.Mesh(geo, wire ? this.edgeMat : this.mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.renderOrder = 5;
      this.group.add(m);
      return m;
    };
    this._geos = [];
    const G = (geo) => { this._geos.push(geo); return geo; };
    // wheels (tyre tori + wire hubs)
    add(G(new THREE.TorusGeometry(rR - 0.05, 0.055, 8, 28)), 0, rR, 0);
    add(G(new THREE.TorusGeometry(rF - 0.05, 0.05, 8, 28)), wb, rF, 0);
    add(G(new THREE.CircleGeometry(rR - 0.08, 10)), 0, rR, 0, 0, 0, 0, true);
    add(G(new THREE.CircleGeometry(rF - 0.08, 10)), wb, rF, 0, 0, 0, 0, true);
    // fork (raked) + swingarm
    const rake = THREE.MathUtils.degToRad(g.rakeDeg || 27);
    const forkLen = Math.max(0.6, (grip.y - rF) / Math.cos(rake));
    const fork = G(new THREE.CylinderGeometry(0.03, 0.03, forkLen, 6));
    for (const z of [-0.1, 0.1]) add(fork, wb - Math.sin(rake) * forkLen * 0.5, rF + Math.cos(rake) * forkLen * 0.5, z, 0, 0, rake);
    const piv = g.swingarmPivot || new THREE.Vector3(wb * 0.4, 0.45, 0);
    const armL = Math.hypot(piv.x, piv.y - rR);
    add(G(new THREE.BoxGeometry(armL, 0.05, 0.22)), piv.x / 2, (piv.y + rR) / 2, 0, 0, 0, Math.atan2(piv.y - rR, piv.x));
    // engine block, tank, seat, side panel
    add(G(new THREE.BoxGeometry(0.42, 0.4, 0.3)), wb * 0.55, 0.5, 0);
    add(G(new THREE.BoxGeometry(0.5, 0.2, 0.36)), seat.x + 0.28, seat.y + 0.02, 0, 0, 0, -0.18);
    add(G(new THREE.BoxGeometry(0.75, 0.08, 0.26)), seat.x - 0.15, seat.y - 0.02, 0, 0, 0, 0.04);
    add(G(new THREE.BoxGeometry(0.5, 0.06, 0.18)), -0.05, rR + 0.42, 0, 0, 0, 0.12); // rear fender
    add(G(new THREE.BoxGeometry(0.06, 0.04, grip.z * 2)), grip.x, grip.y, 0); // bars
    // rider: torso, head, arms, legs
    const hip = new THREE.Vector3(seat.x, seat.y + 0.05, 0);
    const torsoLen = 0.62;
    const lean = 0.42; // forward lean of the torso
    const shoulder = new THREE.Vector3(hip.x + Math.sin(lean) * torsoLen, hip.y + Math.cos(lean) * torsoLen, 0);
    add(G(new THREE.CapsuleGeometry(0.15, torsoLen - 0.2, 4, 8)), (hip.x + shoulder.x) / 2, (hip.y + shoulder.y) / 2, 0, 0, 0, -lean);
    add(G(new THREE.SphereGeometry(0.14, 12, 10)), shoulder.x + 0.06, shoulder.y + 0.2, 0);
    const limb = (a, b, r) => {
      const d = b.clone().sub(a), L = d.length();
      const m = add(G(new THREE.CapsuleGeometry(r, Math.max(0.05, L - 2 * r), 3, 6)), (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    };
    for (const s of [-1, 1]) {
      const sh = shoulder.clone().setZ(0.19 * s);
      limb(sh, new THREE.Vector3(grip.x, grip.y, grip.z * s * 0.92), 0.05);
      const hp = hip.clone().setZ(0.12 * s);
      const knee = new THREE.Vector3(hip.x + 0.32, hip.y - 0.12, 0.2 * s);
      limb(hp, knee, 0.07);
      limb(knee, new THREE.Vector3(peg.x, peg.y + 0.03, peg.z * s), 0.06);
    }
    this.group.visible = false;
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
  }

  /** Place at time t of the recording (hides when out of range). */
  show(data, t, fadeNear = null) {
    if (!data || !sampleGhost(data, t, this._p, this._q)) { this.group.visible = false; return false; }
    this.group.visible = true;
    this.group.position.copy(this._p);
    this.group.quaternion.copy(this._q);
    // fade out when you ride right through it (keeps the view clean)
    if (fadeNear) {
      const d = fadeNear.distanceTo(this._p);
      const k = Math.min(1, Math.max(0.15, (d - 1) / 5));
      this.mat.opacity = this.baseOpacity * k; this.edgeMat.opacity = this.edgeOpacity * k;
    }
    return true;
  }

  hide() { this.group.visible = false; }

  dispose() {
    this.group.removeFromParent();
    for (const g of this._geos) g.dispose();
    this.mat.dispose(); this.edgeMat.dispose();
  }
}
