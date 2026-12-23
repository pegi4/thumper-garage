// The rider's eyes: sits in the helmet, leans with the bike but less, looks into the bend, soaks up the bumps.
import * as THREE from 'three';
const clamp = THREE.MathUtils.clamp, e = new THREE.Euler(0, 0, 0, 'YZX'), v = new THREE.Vector3();
export class HelmetView {
  constructor(eye, fov = 58, pitch = -.225) { this.eye = eye; this.fov = fov; this.pitch = pitch; this.mid = new THREE.Vector3(); this.reset(); }
  reset() { this.first = true; this.fall = null; this.y = this.vy = 0; this.roll = this.look = this.nod = this.nodV = 0; this.sway = 0; }
  /** A phone held upright sees more above and below, so that both hands stay in the picture. */
  tall(aspect) { return 24 * clamp((.95 - aspect) / .45, 0, 1); }
  /** st: ride state, root: the bike's placed root. Writes the camera. */
  update(cam, st, root, t, dt) {
    if (st.crashed) return this._thrown(cam, st, root, dt);
    const k = r => (this.first ? 1 : 1 - Math.exp(-dt * r)); v.copy(this.eye); v.x += -st.accel * .006; v.z += this.sway; v.applyMatrix4(root.matrixWorld);
    // the neck filters height, the rest follows the bike
    const w = 21, n = Math.max(1, Math.ceil(dt * 59)), h = dt / n; // small steps: a slow computer must not shake the head
    if (this.first) { this.y = 0; this.vy = 0; } else { for (let i = 0; i < n; i++) { this.vy += (-(w * w) * this.y - 2 * .55 * w * this.vy - (st.jolt - (this.lj || 0)) / Math.max(dt, 1 / 240) * .55) * h; this.y = clamp(this.y + this.vy * h, -.05, .05); } }
    this.lj = st.jolt;
    this.roll += (st.lean * .36 - this.roll) * k(6); this.look += (clamp(-st.yawRate * .30, -.30, .30) - this.look) * k(3.2); this.sway += (clamp(st.lean * -.11, -.06, .06) - this.sway) * k(5);
    for (let i = 0; i < n; i++) { this.nodV += (-160 * this.nod - 16 * this.nodV + st.jolt * 3.2 - st.accel * .10) * h; this.nod += this.nodV * h; }
    cam.position.copy(v); cam.position.y += this.y;
    const buzz = .0011 * Math.sin(t * 61) * Math.min(1, st.speed / 20);
    // three.js cameras look along -Z: turn from the bike's +X first
    e.set(this.pitch + st.pitch * .8 + this.nod * .35 + buzz, st.yaw - Math.PI / 2 - this.look, -this.roll, 'YXZ'); cam.quaternion.setFromEuler(e);
    const f = this.fov + clamp((st.speed - 20) * .22, -2, 2.5) + this.tall(cam.aspect); if (Math.abs(f - cam.fov) > .01) { cam.fov += (f - cam.fov) * k(3); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true); this.first = false;
  }
  /**
   * Off the bike: the head goes on over the bars for a moment, then he stands a few steps away, on the open side, and
   * looks at his machine. The plants between the two make room (uClear in shade.js). It never tumbles with the bike.
   */
  _thrown(cam, st, root, dt) {
    const c = this.mid.set(.72, .5, 0).applyMatrix4(root.matrixWorld), wide = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), far = clamp(1.75 / Math.tan(wide), 2.9, 5.6);
    const F = this.fall || (this.fall = { t: 0, v: new THREE.Vector3(Math.cos(st.yaw) * Math.min(3, st.speed * .2 + .6), 1.0, -Math.sin(st.yaw) * Math.min(3, st.speed * .2 + .6)), to: null, at: -1, slide: st.speed, q: new THREE.Quaternion() });
    F.t += dt; if (F.at < 0 || (F.t > .45 && F.at < .4) || (F.t > .72 && F.at < .7)) { F.at = F.t; const on = F.t < .2 ? Math.min(2.5, F.slide * .10) : 0; F.to = st.lookout?.(c.x + Math.cos(st.yaw) * on, c.z - Math.sin(st.yaw) * on, cam.position.x, cam.position.z, far) || { x: c.x - Math.cos(st.yaw) * far, y: st.y + 1.5, z: c.z + Math.sin(st.yaw) * far }; F.dx = F.to.x - c.x - Math.cos(st.yaw) * on; F.dz = F.to.z - c.z + Math.sin(st.yaw) * on; }
    // a critically damped step to that place, which goes along while the machine still slides
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w = 6.5 * Math.min(1, .35 + F.t * 1.6), P = cam.position, V = F.v; for (let i = 0; i < n; i++) { V.x += (w * w * (c.x + F.dx - P.x) - 2 * w * V.x) * h; V.y += (w * w * (F.to.y - P.y) - 2 * w * V.y) * h; V.z += (w * w * (c.z + F.dz - P.z) - 2 * w * V.z) * h; P.addScaledVector(V, h); }
    const floor = (st.floor ?? st.y) + .5; if (P.y < floor) { P.y = floor; V.y = Math.max(0, V.y); } st.keepOut?.(P); const ox = P.x - c.x, oz = P.z - c.z, l = Math.hypot(ox, oz) || 1, near = Math.min(1.7, F.t * 4.5); if (l < near) { P.x += ox / l * (near - l); P.z += oz / l * (near - l); } // not through the machine
    F.m = F.m || new THREE.Matrix4(); F.q.setFromRotationMatrix(F.m.lookAt(P, c, cam.up)); cam.quaternion.slerp(F.q, 1 - Math.exp(-dt * Math.min(9, 2.5 + F.t * 12))); cam.updateMatrixWorld(true);
  }
}
