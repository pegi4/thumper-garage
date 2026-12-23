// ─────────────────────────────────────────────────────────────────────────────
// Yaw-first arcade steering controller for BikePhysics (Easy / Normal; Sim keeps the
// physical rider controller in physics.js `_lateral`). Mixin.
//
//   u        filtered steer input ∈ [-1,1] (+ = right; keyboard/stick filters in input.js)
//   aLatMax  = min(μ_eff·g·kA, g·tan(leanMax))         kA Easy 1.0 / Normal 0.95
//   rMax(v)  = min(rCap, aLatMax / max(v, 3))           rCap 1.05 rad/s → no 2 m circles at 15 km/h
//   r*       = u · rMax(v) · character.steer           (per-bike, params.js)
//   r       += (r* − r)·(1 − exp(−dt/τr))               τr Easy 0.07 s / Normal 0.10 s (× character)
//   lean     = atan(v·r/g) through a critically damped roll (P.rollWn / character.roll): the bike has
//              weight, so it tips in and comes up in one smooth movement instead of snapping over
//   berm     : ground banked toward the turn adds its share of gravity to both the asked and the held
//              cornering force (P.berm), so a berm or the wall of a rut lets you carry more speed
//   slide    : |v·r| > aCap (friction circle) → path curvature capped at aCap/v, the rear steps out
//              β ∝ excess, progressive, never a lowside
//   power    : drive + cornering together above the rear tyre's circle → the rear steps out on the gas,
//              more with steer, less with opposite lock; holds with the bars straight while the gas is on
//   brake    : rear brake + steer locks the rear and swings the bike round (a handbrake turn)
//   catch    : as a slide ends the path turns toward the nose (P.hookUp), the bike drives out where it points
//   v < 3 m/s: kinematic steering r = v·tanδ/wb, full lock 35°, feet down (cannot fall)
//   pivot    : |v| < 1 m/s + steer + (throttle or rear brake) → up to 70°/s about the rear contact
//   reverse  : brake held at |v| < 0.5 m/s for 0.25 s (no throttle, no rear brake) → paddle back ≤ 1.6 m/s
//   air      : yaw rate decays with τ 0.3 s (pitch levelling stays in physics.js, airAssist). Steer lays the
//              bike over and swings it sideways (whip); the rider brings it back before touchdown
// Countersteer is cosmetic (a short bar twitch on the model). The tyres carry the velocity
// round with the path, residual sideways velocity is removed within the grip that is left.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';

const G = 9.81;
const DEG = Math.PI / 180;
const LOW_LOCK = 35 * DEG;
const PIVOT_RATE = 70 * DEG;
const _lh = new THREE.Vector3();

class Arcade {
  /** Chassis force along the heading from paddling backwards (reverse); also runs the reverse state machine. */
  _arcadeForce(dt, fh, grounded) {
    const P = this.P, inp = this.input;
    if (!P.reverse || !grounded || this.crashed) { this.reversing = false; this._revT = 0; return 0; }
    const u = this.vel.dot(fh);
    const fb = inp.frontBrake || 0;
    const want = fb > 0.5 && (inp.throttle || 0) < 0.1 && (inp.rearBrake || 0) < 0.5;
    if (!this.reversing) {
      if (want && Math.abs(u) < 0.5) this._revT += dt; else this._revT = 0;
      if (this._revT > 0.25) this.reversing = true;
    } else if (!(fb > 0.3) || (inp.throttle || 0) > 0.15 || (inp.rearBrake || 0) > 0.5) {
      this.reversing = false; this._revT = 0;
    }
    if (!this.reversing) return 0;
    const vT = -P.reverseMax * clamp((fb - 0.3) / 0.45, 0, 1);
    return this.c.mass * clamp(3 * (vT - u), -2.5, 2.5);
  }

  /**
   * Easy, digital keys: a person following a bend sees the turn is enough and lets go a quarter of a second
   * later. By then the bike has turned 15 deg too far, the next key overshoots the other way and it weaves down
   * the trail. So for a moment after a key that was turning the bike TOWARD the line has brought it past the
   * line, the turn eases (the share to take off is returned). It never touches a turn that started on the line
   * (a dodge, another line, leaving the trail), and a key held on gets the full turn back: he means it.
   */
  _lateRelease(dt, g, uIn, r0, on) {
    const P = this.P, dir = on && g && g.digital !== false && g.w > 0 && P.taTrim > 0 && Math.abs(uIn) > 0.08 ? Math.sign(uIn) : 0;
    if (dir !== this._lrDir) { this._lrDir = dir; this._lrFollow = false; this._lrT = 0; }
    if (!dir) return 0;
    if (dir * g.err < -P.taFollow) { this._lrFollow = true; this._lrT = 0; }
    if (!this._lrFollow) return 0;
    const past = dir * (g.err - r0 * 0.18); // > 0: the line is on the other side
    if (past <= 0) return 0;
    this._lrT += dt;
    const near = 1 - smoothstep(g.hw + 2, g.hw + 6, Math.abs(g.d));
    return P.taTrim * g.w * near * smoothstep(0.02, 0.2, past) * (1 - smoothstep(P.taLate, P.taLate + 0.15, this._lrT));
  }

  _lateralArcade(dt, fh, Nsum, muN, grounded) {
    const c = this.c, inp = this.input, P = this.P, ch = this.character;
    const u = this.vel.dot(fh);
    const au = Math.abs(u);
    const sgn = u < 0 ? -1 : 1;
    const mu = Nsum > 1 ? muN / Nsum : 0.8;
    const muLat = mu * P.latGrip;

    const uIn = clamp(inp.lean || 0, -1, 1); // + = right

    // ── berm: cross slope under the bike (every 4th substep), as extra cornering force toward the low side ──
    this._bankN = (this._bankN + 1) & 3;
    if (this._bankN === 0) {
      const e = 0.4, sx = Math.sin(this.yaw) * e, sz = Math.cos(this.yaw) * e;
      const k = grounded ? (this._h(this.pos.x + sx, this.pos.z + sz) - this._h(this.pos.x - sx, this.pos.z - sz)) / (2 * e) : 0;
      this._bank += (clamp(k, -0.8, 0.8) - this._bank) * (1 - Math.exp(-dt * 4 / 0.07)); // + = higher on the right
    }
    const turnDir = Math.abs(uIn) > 0.05 ? -Math.sign(uIn) * sgn : Math.sign(this._rF); // + = left
    const aBerm = Math.max(0, this._bank * turnDir) * G * (P.berm || 0);

    // lateral grip capacity (horizontal accel), after drive/brake forces take their share
    const Fx = Math.abs(this.rear.Fx) + Math.abs(this.front.Fx);
    const capF = muLat * Nsum * Math.cos(this.lean);
    const share = Math.sqrt(Math.max(P.minShare * P.minShare, 1 - (Fx / Math.max(1, capF)) ** 2));
    const aCap = grounded ? (capF * share) / c.mass + aBerm : 0;
    if (grounded) this._aCapF += (aCap - this._aCapF) * Math.min(1, dt * 5); // smoothed (bumps)

    // ── input → demanded yaw rate ──
    const r0 = this._rF;
    let rStar;
    let deltaLow;
    this._taW = 0; this._taAdd = 0; // reset every frame (also when the autopilot steers by curvature)
    if (inp.curvature != null) {
      rStar = inp.curvature * u;
      deltaLow = Math.atan(inp.curvature * c.wheelbase);
    } else {
      const aLatMax = Math.min(mu * G * P.kA, G * Math.tan(P.leanMax)) + aBerm;
      const rMax = Math.min(P.rCap, aLatMax / Math.max(au, 3)) * (ch.steer || 1);
      const sched = -uIn * rMax * sgn;
      deltaLow = -uIn * LOW_LOCK;
      const kin = (u * Math.tan(deltaLow)) / c.wheelbase;
      const wv = smoothstep(1.5, 3.5, au);
      rStar = wv * sched + (1 - wv) * kin;
      // Easy trail assist (trail-assist.js guide): only while the rider steers the SAME way the trail
      // needs — tops the rider's turn up toward what follows the trail (never past it, never against
      // the rider, nothing at all with the bars straight)
      const g = inp.guide, TA = P.trailAssist;
      if (g && TA > 0 && grounded && u > 3 && Math.abs(uIn) > (P.taIn0 ?? 0.3)) {
        const w = TA * (g.w ?? 1) * smoothstep(P.taIn0 ?? 0.3, P.taIn1 ?? 0.9, Math.abs(uIn));
        let add = 0;
        // follow the bend: up to taCap·rMax more, never more than the line needs
        if (rStar * g.rNeed > 0) add = Math.max(0, Math.min(Math.abs(g.rNeed) - Math.abs(rStar), (P.taCap ?? 0.6) * rMax));
        if (add > 0) {
          add *= w;
          rStar += Math.sign(rStar) * add;
          this._taW = w;
          this._taAdd = Math.sign(rStar) * add;
        }
      }
      rStar *= 1 - this._lateRelease(dt, g, uIn, r0, grounded && u > 3);
    }
    deltaLow = clamp(deltaLow, -LOW_LOCK, LOW_LOCK);
    this._dLow += (deltaLow - this._dLow) * Math.min(1, dt * 14);

    let r;
    if (grounded) {
      // returning toward straight is a touch quicker than turning in (no lingering yaw after a release)
      const tau = P.tauR * (ch.tau || 1) * (Math.abs(rStar) < Math.abs(this._rF) ? 0.8 : 1);
      this._rF += (rStar - this._rF) * (1 - Math.exp(-dt / tau));
      // contact deflection (props): a short yaw kick toward the new direction of travel
      const rC = this._cYaw || 0;
      r = this._rF;
      const aReq = Math.abs(u * r);
      // tyre relaxation: a one-substep load dip on a bump (a wheel skipping over a rut / root) doesn't
      // take the whole corner away — the path limit uses the 0.2 s-smoothed capacity when that is
      // higher (sustained low grip — grass, mud, a crest — still comes through within ~0.2 s)
      const aCapPath = Math.max(aCap, this._aCapF);
      this.overload = aReq / Math.max(0.3, aCapPath);
      // grip limit: the path is what the tyres can hold, the rest is a slide (rear steps out).
      // Easy trail assist (rider steering into the bend the trail makes): up to taGrip more is held
      // and paid for in speed (tyre scrub) instead of running wide
      const lim = 1 + (P.taGrip || 0) * (this._taW || 0);
      if (this.overload > 1 && au > 1) {
        r /= Math.max(1, this.overload / lim);
        if (lim > 1 && u > 3) {
          const aS = (Math.min(this.overload, lim) - 1) * aCapPath * (P.taScrub ?? 1);
          const k = Math.max(0, 1 - (aS * dt) / Math.max(au, 1));
          this.vel.x *= k; this.vel.z *= k;
          this._taScrub = aS;
        }
      }
      // power slide: rear-wheel thrust along the stepped-out chassis bends the path
      r += (P.driftTurn * Math.max(0, this.rear.Fx) * Math.sin(this.drift)) / (c.mass * Math.max(au, 2.5));
      // rear-brake slide: the bike pivots round its front wheel, tighter than it could corner
      if (this._brakeSlide) r += (P.brakeTurn || 0) * this.drift * smoothstep(2.5, 6, au);
      // a slide that ends hooks up: the path swings toward where the bike points
      r += this._hook;
      r += rC;
      // slide metric + Normal's front wash-out (only a long, huge overload)
      this.lateralSlip = this.overload > 1 ? (this.overload - 1) * au * 0.5 : 0;
      // (wash-out counts the STEERING over-ask against the pure lateral grip — braking while turned
      //  just widens the line, as the friction circle already does)
      const overPure = aReq / Math.max(0.3, capF / c.mass + aBerm);
      if (overPure > 1.5 && au > 8 && Number.isFinite(P.washHold)) this._washT += dt;
      else this._washT = Math.max(0, this._washT - dt * 2);
      if (this._washT > P.washHold) { this._crash('Lost the front — lowside'); return; }
    } else {
      // in the air: the turn fades out
      this._rF += (0 - this._rF) * (1 - Math.exp(-dt / 0.3));
      r = this._rF + (this._cYaw || 0);
      this.overload = 0; this._washT = 0; this.lateralSlip = 0;
    }
    if (this._cYaw) { this._cYaw *= Math.exp(-dt / 0.12); if (Math.abs(this._cYaw) < 1e-3) this._cYaw = 0; }

    // ── standstill pivot ("dab and pivot") about the rear contact ──
    let rPivot = 0;
    if (grounded && au < 1 && !this.reversing && inp.curvature == null) {
      const drive = Math.max(inp.throttle || 0, inp.rearBrake || 0);
      if (Math.abs(uIn) > 0.15 && drive > 0.1) rPivot = -uIn * PIVOT_RATE * clamp(drive * 2, 0, 1) * (1 - smoothstep(0.6, 1.0, au));
    }
    this._pivot += (rPivot - this._pivot) * (1 - Math.exp(-dt / 0.08));
    if (Math.abs(this._pivot) > 1e-4) {
      const dp = this._pivot * dt;
      const rc = this.rear.contact ? this.rear.contactPoint : this.pos;
      const dx = this.pos.x - rc.x, dz = this.pos.z - rc.z;
      const ca = Math.cos(dp), sa = Math.sin(dp);
      // rotation about +Y by dp (yaw + = left): (x, z) → (x·c + z·s, −x·s + z·c)
      this.pos.x = rc.x + dx * ca + dz * sa;
      this.pos.z = rc.z - dx * sa + dz * ca;
    }

    // ── lean: follows the path (visual + friction circle), feet down when stopped ──
    let phiT, wn = (P.rollWn || 16) * (ch.roll || 1);
    if (grounded) {
      const leanMax = P.leanMax + 0.6 * Math.atan(aBerm / G); // laid into the berm
      phiT = clamp(-Math.atan((u * r) / G), -leanMax, leanMax);
      if (this.rear.contact) phiT += (-0.07 - phiT) * (1 - smoothstep(0.15, 0.7, au));
      if (this.whip) { this.drift += this.whip; this.whip = 0; this._whipV = 0; } // touchdown sideways: slides straight
      wn *= 1 + smoothstep(4, 1, au); // pulling away: up off the foot at once
    } else phiT = this._airWhip(dt, uIn, (w) => { wn = w; });
    // bobble (Easy prop hit): a short wobble on top
    if (this._bobT > 0) { this._bobT -= dt; phiT += Math.sin(this._bobT * 26) * 0.12 * Math.max(0, this._bobT / 0.5); }
    this.leanTarget = phiT;
    this.leanRate = (this.leanRate + wn * wn * (phiT - this.lean) * dt) / (1 + 2 * wn * dt); // critically damped
    this.lean += this.leanRate * dt;

    // ── handlebars (model only): kinematic angle, a cosmetic countersteer twitch, opposite lock ──
    const w = smoothstep(1.0, 4.5, au);
    this._uSlow += (uIn - this._uSlow) * (1 - Math.exp(-dt / 0.06));
    if (grounded) {
      const dKin = Math.atan((r * c.wheelbase) / (Math.max(au, 0.5) * Math.cos(c.rake))) * sgn;
      const cs = clamp((uIn - this._uSlow) * 0.5, -0.1, 0.1) * smoothstep(3, 8, au) / (1 + au / 15);
      const target = w * (dKin + cs - this.drift * 0.8) + (1 - w) * this._dLow;
      this.steer += (clamp(target, -c.maxLock, c.maxLock) - this.steer) * Math.min(1, dt * 14);
    } else {
      this.steer += (-uIn * 0.15 - this.steer) * Math.min(1, dt * 3);
    }

    // ── yaw / path ──
    this.assistYaw = grounded ? this._taAdd || 0 : 0;
    const rTot = r + this._pivot;
    this.yawRate = rTot;
    this.yaw += rTot * dt;
    if (grounded) {
      // the tyres carry the velocity round with the path (no speed lost to "projection")
      const a = rTot * dt, ca = Math.cos(a), sa = Math.sin(a);
      const vx = this.vel.x, vz = this.vel.z;
      this.vel.x = vx * ca + vz * sa;
      this.vel.z = -vx * sa + vz * ca;
      // residual sideways velocity (slopes, landings, impacts): removed within the grip left
      const lh = _lh.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const vLat = this.vel.dot(lh);
      const aLeft = Math.max(0.3 * aCap, aCap - Math.abs(u * r));
      const dvMax = aLeft * dt;
      const dv = clamp(vLat, -dvMax, dvMax);
      this.vel.addScaledVector(lh, -dv);
      this.lateralSlip = Math.max(this.lateralSlip, Math.abs(vLat - dv));
      if (this.lateralSlip > 0.25) this.slideT += dt; else this.slideT = Math.max(0, this.slideT - dt * 2);
    }

    // ── drift β (visual chassis angle, same sign as the turn): grip slide, power slide, rear-brake slide ──
    let bT = 0, up = 3.0;
    const kr = this.rear.kappa, rear = this.rear, slide = ch.slide || 1;
    this._brakeSlide = false;
    if (grounded && au > 2.5 && rear.contact) {
      // which way: a running slide keeps its side, else the way the bike turns
      const dir = Math.abs(this.drift) > 0.06 ? Math.sign(this.drift) : Math.sign(this._rF * sgn) || -Math.sign(uIn);
      const into = -uIn * dir * sgn; // 1 = steering into the slide, −1 = opposite lock
      const thr = inp.throttle || 0;
      // grip slide ∝ excess
      bT = Math.sign(r) * P.slideMax * smoothstep(1.0, 1.6, this.overload) * sgn;
      // on the gas: the rear tyre's circle shared by drive and cornering
      const drive = Math.max(0, rear.Fx) / Math.max(200, rear.muS * rear.N);
      const lat = Math.min(1.1, Math.max(this.overload, (Math.abs(this.drift) / (P.powerSlide || 1)) * 0.9));
      const ex = Math.hypot(drive, lat) - 1;
      const spin = smoothstep(rear.kp * 1.15, rear.kp + 0.35, kr);
      const pow = Math.max(smoothstep(-0.02, 0.18, ex), spin * smoothstep(0.1, 0.4, lat)) * smoothstep(0.45, 0.85, thr);
      const h0 = P.slideHold ?? 0.6, hold = into >= 0 ? h0 + (1 - h0) * into : h0 * (1 + into);
      const bP = dir * (P.powerSlide || 0) * slide * pow * hold;
      if (Math.abs(bP) > Math.abs(bT)) bT = bP;
      // rear brake locked
      if (rear.locked || kr < -0.35) {
        const side = Math.abs(uIn) > 0.15 ? -Math.sign(uIn) * sgn : dir;
        const steer = Math.abs(uIn) > 0.15 ? 0.3 + 0.7 * Math.abs(uIn) : Math.min(1, Math.abs(this.lean) / 0.5) * 0.4;
        bT = side * (P.brakeSlide || 0) * (ch.backIn || 1) * steer;
        this._brakeSlide = Math.abs(uIn) > 0.15; up = 4.5;
      }
      const lim = Math.max(P.slideMax, P.powerSlide || 0, P.brakeSlide || 0) * Math.max(1, slide);
      bT = clamp(bT, -lim, lim) * smoothstep(2.5, 5, au);
    }
    const catching = grounded && (Math.abs(bT) < Math.abs(this.drift) || bT * this.drift < 0);
    const kd = !grounded ? 1.0 : !catching ? up : P.slideRecover * (1 + Math.max(0, uIn * Math.sign(this.drift) * sgn));
    const d0 = this.drift;
    this.drift += (bT - this.drift) * Math.min(1, dt * kd);
    // the angle a slide gives up turns the path by its share, so the nose never snaps back to the old line
    this._hook = catching && au > 3 && !this._brakeSlide && Math.abs(d0) > 0.03 ? clamp(((d0 - this.drift) / dt) * (P.hookUp || 0), -1.2, 1.2) * sgn : 0;
  }

  /** In the air: steer lays the bike over and swings the tail out; it comes back in time for the landing. */
  _airWhip(dt, uIn, setWn) {
    const P = this.P;
    const at = this._airStart ? this.time - this._airStart.t : 0;
    // time to touchdown (ballistic, ground height below), every 4th substep
    if (this._bankN === 0 || !(this._ttg >= 0)) {
      const vy = this.vel.y, clr = Math.max(0, this.pos.y - this._h(this.pos.x + this.vel.x * 0.2, this.pos.z + this.vel.z * 0.2) - this.c.cgY * 0.95);
      this._ttg = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * clr))) / G;
    }
    // the assist straightens the bike over the last moments; Normal leaves part of that to the rider
    const k = smoothstep(0.06, 0.16, at) * lerp(1 - (P.whipReturn ?? 1), 1, smoothstep(0.1, 0.34, this._ttg));
    const wn = 9 * Math.sqrt(this.character.roll || 1);
    const yT = -uIn * (P.whip || 0) * k;
    this._whipV = (this._whipV + wn * wn * (yT - this.whip) * dt) / (1 + 2 * wn * dt);
    this.whip += this._whipV * dt;
    setWn(k > 0 || this._ttg < 0.4 ? 9.5 : 4);
    return uIn * (0.1 + (P.whipLean || 0) * k);
  }
}
const lerp = (a, b, t) => a + (b - a) * t;

/** Install the arcade controller on a class (BikePhysics). */
export function installArcade(cls) {
  const d = Object.getOwnPropertyDescriptors(Arcade.prototype);
  delete d.constructor;
  Object.defineProperties(cls.prototype, d);
}
