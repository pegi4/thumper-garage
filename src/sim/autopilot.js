// Autopilot "rider" for shot mode (URL t=<seconds>) and demo: starts the engine,
// pulls away, rides the trail loop in 2nd–3rd gear with pure-pursuit steering,
// speed planning from the curvature ahead, and simple jump/wheelie technique.
// Deterministic (no randomness); no DOM.
import { clamp, smoothstep } from './noise.js';

export class Autopilot {
  /**
   * @param {import('./world.js').World} world
   * @param {import('./physics.js').BikePhysics} phys
   */
  constructor(world, phys) {
    this.world = world;
    this.phys = phys;
    this.reset();
  }

  reset() {
    this.t = 0;
    this.runT = 0;
    this.crashT = 0;
    this.startTries = 0;
    this.lastStart = -10;
    this.integ = 0;
    this._q = {};
    this._smp = {};
  }

  /** @param {number} dt @param {(()=>void)} [onReset] called when a crash needs a reset */
  update(dt, onReset) {
    const p = this.phys, e = p.engine, w = this.world;
    const inp = p.input;
    this.t += dt;
    inp.clutch = 0;
    inp.lean = 0;
    if (p.crashed) {
      this.crashT += dt;
      inp.throttle = 0; inp.frontBrake = 0; inp.rearBrake = 0; inp.curvature = 0;
      if (this.crashT > 2.2 && onReset) { this.crashT = 0; onReset(); }
      return;
    }
    this.crashT = 0;
    // start the engine
    if (!e.running) {
      inp.throttle = 0; inp.frontBrake = 0.3; inp.rearBrake = 0.3; inp.curvature = 0;
      if (p.gear !== 0 && p.speed < 0.5) p.setGear(0);
      if (!e.starting && this.t - this.lastStart > 2.5) { e.start(); this.lastStart = this.t; this.startTries++; }
      this.runT = 0;
      return;
    }
    this.runT += dt;
    if (this.runT < 0.9) { inp.throttle = 0; inp.frontBrake = 0.3; inp.curvature = 0; return; }
    if (p.gear === 0) p.setGear(1);

    // ── where are we on the trail ──
    const pos = p.pos;
    let q = w.trail.nearest(pos.x, pos.z, this._q);
    if (!q) { const g = w.trail.nearestGlobal(pos.x, pos.z); q = { s: g.s, d: 0 }; }
    const u = Math.max(0, p.forwardSpeed);
    const L = clamp(5 + 0.75 * u, 6, 22);
    const tgt = w.trail.sample(q.s + L, this._smp);
    const dx = tgt.x - pos.x, dz = tgt.z - pos.z;
    const ang = Math.atan2(-dz, dx);
    let alpha = ang - p.yaw;
    alpha = Math.atan2(Math.sin(alpha), Math.cos(alpha));
    const dist = Math.hypot(dx, dz);
    inp.curvature = (2 * Math.sin(alpha)) / Math.max(4, dist);

    // ── speed plan ──
    let kMax = 0;
    for (let s = q.s; s < q.s + 12 + u * 2.2; s += 2) kMax = Math.max(kMax, Math.abs(w.trail.at(w.trail.kappa, s)));
    let vT = Math.min(15.5, Math.sqrt((0.42 * 9.81) / Math.max(kMax, 1e-3)));
    for (const F of w.features) {
      const ahead = w.trail.wrapS(F.s0 - q.s);
      const inside = w.trail.wrapS(q.s - F.s0) < F.len;
      if (ahead < 35 || inside) {
        if (F.type === 'rockgarden' || F.type === 'logs') vT = Math.min(vT, 6.5);
        else if (F.type === 'whoops') vT = Math.min(vT, 10.5);
        else if (F.type === 'tabletop' || F.type === 'stepup') vT = Math.min(vT, 12.5);
        else if (F.puddle) vT = Math.min(vT, 9);
      }
    }
    const err = vT - u;
    this.integ = clamp(this.integ + err * dt * 0.05, -0.15, 0.25);
    let thr = clamp(0.22 + 0.2 * err + this.integ, 0, 1);
    let fb = 0, rb = 0;
    if (err < -1.5) { fb = clamp(-0.14 * (err + 1.0), 0, 0.6); rb = clamp(-0.08 * (err + 1.5), 0, 0.3); thr = 0; }
    // keep the front down / level the bike in the air
    inp.pitch = 0;
    if (p.grounded) {
      if (p.wheelieAngle > 0.08) { thr *= 0.35; inp.pitch = -1; }
    } else {
      const want = p.groundPitch * 0.6;
      inp.pitch = clamp((want - p.pitch) * 3, -1, 1);
      thr = 0.35;
    }
    // loft the front over logs / into the rock garden
    for (const F of w.features) {
      if (F.type !== 'logs' && F.type !== 'rockgarden') continue;
      for (const off of F.type === 'logs' ? [3, 11] : [0]) {
        const ahead = w.trail.wrapS(F.s0 + off - q.s) - (p.c.wheelbase + 0.4);
        if (ahead > 0 && ahead < 3.2 && p.grounded) { inp.pitch = 1; thr = Math.max(thr, 0.55); fb = 0; rb = 0; }
      }
    }
    inp.throttle = thr; inp.frontBrake = fb; inp.rearBrake = rb;

    // ── gears: 1st to pull away, then 2nd–3rd ──
    if (p.grounded && p._shiftT <= 0) {
      if (p.gear === 1 && u > 4.5) p.shiftUp();
      else if (p.gear === 2 && e.rpm > 5600 && u > 9) p.shiftUp();
      else if (p.gear === 3 && e.rpm < 2600) p.shiftDown();
      else if (p.gear === 2 && u < 2.2) p.shiftDown();
      else if (p.gear > 3) p.shiftDown();
    }
  }
}
