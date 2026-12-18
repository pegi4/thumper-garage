// ─────────────────────────────────────────────────────────────────────────────
// Wheel ↔ terrain contact for BikePhysics (mixin).
//
// The terrain is the analytic world.height(x,z) (no mesh, no seams, no ray misses).
// Each wheel is a ball of tyre radius:
//  • SUSPENSION sees the raw profile: the circle-vs-heightfield support height from 7
//    samples along the heading (forks and shock move over every root and stone, the
//    camera and the sound get the rumble).
//  • FORCE DIRECTION comes from the TYRE ENVELOPE (Easy/Normal): the slope of the
//    support function low-passed over a tyre-footprint window (0.35 m Easy, half in
//    Normal) instead of the instantaneous geometric normal of the step edge. Its tilt
//    away from the coarse ground slope (over the wheelbase) is clamped to 25°, and the
//    part of the normal force that would shove the bike backwards is capped — the excess
//    becomes lift: the wheel rolls UP a step instead of being stopped by it.
//  • STEP ABSORB (Easy/Normal, P.stepRise): the support height rises at most
//    (slope rise + max(1.2, stepRise·v)) m/s — a lip or seam becomes a short ramp, no launch.
//  • Sim keeps the raw geometric normal (envelope 0) — today's behaviour.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { clamp } from '../noise.js';

export const SAMPLE_DX = [-0.8, -0.58, -0.32, 0, 0.32, 0.58, 0.8];
const ENV_DX = [-0.55, 0, 0.55]; // support samples for the shifted envelope evaluations (× r)
const G = 9.81;
const _v1 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _ng = new THREE.Vector3(), _E = new THREE.Vector3(), _lh = new THREE.Vector3();

class Contact {
  /** Height of a ball of radius r whose centre is at horizontal (x,z): max over a few samples along fh. */
  _support(x, z, fhx, fhz, r, dxs) {
    let y = -Infinity;
    for (let i = 0; i < dxs.length; i++) {
      const dx = dxs[i] * r;
      const h = this._h(x + fhx * dx, z + fhz * dx) + Math.sqrt(r * r - dx * dx);
      if (h > y) y = h;
    }
    return y;
  }

  _contact(w, root, f, u, fh, dt) {
    // axle at full extension
    const E = _E.copy(root).addScaledVector(f, w.x).addScaledVector(u, w.r - w.rest);
    const r = w.r;
    // circle vs heightfield along the heading (raw: what the suspension feels)
    let yReq = -Infinity, best = 0;
    for (let i = 0; i < SAMPLE_DX.length; i++) {
      const dx = SAMPLE_DX[i] * r;
      const h = this._h(E.x + fh.x * dx, E.z + fh.z * dx) + Math.sqrt(r * r - dx * dx);
      if (h > yReq) { yReq = h; best = dx; }
    }
    // step absorb (Easy/Normal): the support height may rise only so fast above the coarse slope —
    // a terrain step / lip (trail-edge seams, rock faces) becomes a short ramp of ≈ atan(stepRise)
    // instead of an instant 0.3 m compression that the bump stop turns into a 10 m/s launch
    const kr = this.P.stepRise || 0;
    if (kr > 0) {
      if (!w._gYok || !(Math.abs(yReq - w._gY) < 3)) { w._gY = yReq; w._gYok = true; }
      else {
        const vf = Math.abs(this.forwardSpeed || 0);
        const base = Math.max(0, (this.forwardSpeed || 0) * Math.tan(clamp(this._gpS ?? this.groundPitch ?? 0, -0.8, 0.8)));
        const lim = w._gY + (base + Math.max(1.2, kr * vf)) * dt;
        w._gY = yReq > lim ? lim : yReq;
        yReq = w._gY;
      }
    }
    const s = (yReq - E.y) / Math.max(0.3, u.y);
    w.sPrev = w.s;
    if (s <= 0) {
      // in the air — wheel hangs at top-out
      w.contact = false;
      w.s = 0; w.sv = 0; w.N = 0; w.Fs = 0; w.approach = 0; w.Nq = 0;
      w.axle.copy(E);
      w.contactPoint.copy(E).addScaledVector(u, -r);
      w.normal.set(0, 1, 0);
      return;
    }
    const wasContact = w.contact;
    w.contact = true;
    w.s = s;
    // compression speed: a sudden step in the ground (a wall / an edge the circle test jumps onto
    // between two sub-steps) must not read as a 400 m/s hit — the damper force would launch the bike
    const sv = clamp(wasContact ? (s - w.sPrev) / dt : Math.max(0, (s - w.sPrev) / dt), -20, 20);
    w.sv = sv;
    // spring: linear + progressive last 25 % + hard bump stop beyond full travel
    const T = w.travel;
    let Fs = w.k * s;
    const prog = s - 0.75 * T;
    if (prog > 0) Fs += w.k * 2.5 * (prog * prog) / (0.25 * T);
    if (s > T) Fs += w.k * 40 * (s - T); // bump stop / tyre squash
    // damper: compression digressive (sharp hits are absorbed, not "braked"), rebound linear
    const asv = Math.abs(sv);
    let fd = sv >= 0 ? w.cComp * (asv < 0.7 ? asv : 0.7 + 0.12 * (asv - 0.7)) : w.cReb * sv;
    if (s > T) fd += sv * 2 * Math.sqrt(w.k * 40 * (w.k * T * 0.3) / G); // bump stop: critically damped, no bounce
    Fs = clamp(Fs + fd, 0, this.c.mass * G * 40); // ≤ 40 g: beyond that it's a crash, not a launch
    w.Fs = Fs;

    const px = E.x + fh.x * best, pz = E.z + fh.z * best;
    const n = w.normal;
    const env = this.P.envelope || 0;
    if (env > 0) {
      // ── tyre envelope: slope of the ball's support function over a footprint window ──
      const L = 0.35 * env, hl = L * 0.5;
      const ya = this._support(E.x - fh.x * hl, E.z - fh.z * hl, fh.x, fh.z, r, ENV_DX);
      const yb = this._support(E.x + fh.x * hl, E.z + fh.z * hl, fh.x, fh.z, r, ENV_DX);
      let th = Math.atan((yb - ya) / L);               // envelope slope along the heading (+ = uphill)
      const th0 = this.groundPitch || 0;              // coarse slope over the wheelbase
      // clamp the tilt away from the coarse slope (step faces, log fronts, rock edges)
      const maxTilt = 25 * Math.PI / 180;
      let dth = clamp(th - th0, -maxTilt, maxTilt);
      // …and cap the backward shove of the normal force (the rest of it becomes lift)
      if (dth > 0 && Fs > 1) {
        const cap = (this.P.stepPush ?? 1.2) * this.c.mass * G * 0.5;
        const lim = Math.asin(Math.min(1, cap / Fs));
        if (dth > lim) dth = lim;
      }
      th = th0 + dth;
      // lateral slope across the tyre (±0.1 m)
      const e = 0.1;
      _lh.set(-fh.z, 0, fh.x); // left of the heading… sign-free: only the gradient is used
      const gl = (this._h(px + _lh.x * e, pz + _lh.z * e) - this._h(px - _lh.x * e, pz - _lh.z * e)) / (2 * e);
      const ta = Math.tan(th);
      n.set(-ta * fh.x - gl * _lh.x, 1, -ta * fh.z - gl * _lh.z).normalize();
    } else {
      // raw (Sim): terrain gradient at the dominating sample, unless that disagrees with the
      // circle-vs-point geometry (edges, logs, steps) — then use the geometric normal
      const e = 0.1;
      const hx1 = this._h(px + e, pz), hx0 = this._h(px - e, pz);
      const hz1 = this._h(px, pz + e), hz0 = this._h(px, pz - e);
      n.set(-(hx1 - hx0) / (2 * e), 1, -(hz1 - hz0) / (2 * e)).normalize();
      const dy = Math.sqrt(r * r - best * best);
      const ng = _ng.set(-fh.x * best, dy, -fh.z * best).multiplyScalar(1 / r);
      if (n.dot(ng) < 0.94) n.copy(ng);
    }
    w.N = Fs / Math.max(0.45, n.dot(u));
    // quasi-static load (τ 0.35 s): the HORIZONTAL part of the normal force uses it in Easy/Normal,
    // so the spring/damper peaks of a bump push the bike up, not back (bumps cost no speed, hills
    // and banks keep exact gravity, a landing never "grabs")
    w.Nq = wasContact ? w.Nq + (w.N - w.Nq) * (1 - Math.exp(-dt / 0.35)) : Math.min(w.N, w.Nstatic || w.N);
    w.axle.copy(E).addScaledVector(u, s);
    w.contactPoint.copy(w.axle).addScaledVector(n, -r);
    // approach speed of the contact patch into the ground (landing severity)
    const rc = _v3.copy(w.contactPoint).sub(this.pos);
    const vc = _v1.copy(this._lAxis).multiplyScalar(this.pitchRate).cross(rc).add(this.vel);
    w.approach = Math.max(0, -vc.dot(n));
    w.surface = this._surf(px, pz) || 'dirt';
    const S = this._surfaceProps(w.surface);
    // friction circle: cornering uses part of the grip, less is left for drive/braking
    // (this is what steps the rear out when you gas it leaned over on a loose surface)
    const latUse = Math.min(1, Math.abs(Math.tan(this.lean)) / (S.mu * this.P.latGrip));
    w.muS = S.mu;
    w.mu = S.mu * Math.max(0.45, Math.sqrt(Math.max(0, 1 - 0.7 * latUse * latUse)));
    w.crr = S.crr; w.kp = S.kp; w.slide = S.slide;
  }
}

/** Install the contact methods on a class (BikePhysics). */
export function installContact(cls) {
  const d = Object.getOwnPropertyDescriptors(Contact.prototype);
  delete d.constructor;
  Object.defineProperties(cls.prototype, d);
}
