// ─────────────────────────────────────────────────────────────────────────────
// Respawner — crash / stuck / flipped / off-map detection and the ROLLING respawn (PLAN §4.4, Phase 2).
//
//   const rs = new Respawner({ phys, world, poseProvider: (pos, reason, yaw) => game.respawnPose(pos, reason, yaw), track });
//   rs.enabled = game.externalRespawn === true;     // game.js keeps its own detection until B flips the flag
//   const r = rs.update(dt, phys.state, input.state); // null | { reason, pose }   (pose.speed / pose.gear = rolling)
//   rs.request('manual');                             // R key / pad D-pad ↓ (works even when disabled)
//   rs.rolling(pose, reason) → { speed, gear }        // what a respawn at `pose` should roll at
//
// Rules (Easy / Normal; Sim keeps a standing start):
//   crash   → back after `crashDelay` (1.2 s; the game fades meanwhile), or as soon as the gas is pressed again (≥ 0.45 s)
//   stuck   → throttle > 0.35, no brake, < 0.4 m/s, in gear, engine on: a NUDGE away from the prop at 1.2 s
//             (most "stuck" is a nose against a trunk), a respawn at 3 s
//   flipped → |lean| > 1.2 rad or pitch off the ground > 1.35 rad for 3 s
//   offmap  → outside the world or 6 m under the ground: at once
// Rolling: on the trail the bike comes back moving at clamp(pre-incident speed, 15, 25) km/h in 2nd with the
// engine running (pre-incident = the fastest of the last 2 s before the incident, minus the final 0.3 s);
// off the trail (picked up where it fell) or offmap/start it comes back standing.
// ─────────────────────────────────────────────────────────────────────────────

const HIST = 64;              // speed history ring (sampled every 1/30 s → 2.1 s)
const SAMPLE = 1 / 30;
const ROLL_MIN = 15 / 3.6, ROLL_MAX = 25 / 3.6;

export class Respawner {
  /**
   * @param {{phys:any, world?:any, poseProvider?:(pos:any, reason:string, yaw:number|null)=>any, track?:any,
   *          crashDelay?:number, stuckDelay?:number, nudgeAt?:number, bounds?:number}} o
   */
  constructor({ phys, world = null, poseProvider = null, track = null, crashDelay = 1.2, stuckDelay = 3, nudgeAt = 1.2, bounds = null } = {}) {
    this.phys = phys;
    this.world = world;
    this.poseProvider = poseProvider;
    this.track = track;
    this.crashDelay = crashDelay;
    this.stuckDelay = stuckDelay;
    this.nudgeAt = nudgeAt;
    this.retryAt = 0.45;     // earliest instant retry (s): long enough to see what happened
    this.bounds = bounds ?? (world?.size ? world.size * 0.5 - 2 : 1e9);
    this.enabled = false;
    this.course = null;      // {path, hw} of the course being ridden, null = the valley trail (ride.js _syncCourse)
    this._hist = new Float32Array(HIST);
    this._hi = 0; this._hT = 0;
    this.reset();
  }

  reset() {
    this.crashT = 0; this.stuckT = 0; this.flipT = 0; this._nudged = false;
    this._pending = null;
    this._hist.fill(0); this._hi = 0; this._hT = 0;
    this._incidentV = 0;
  }

  /** R / D-pad ↓: respawn on the next update (even while disabled, so ride.js can route the request here). */
  request(reason = 'manual') { this._pending = reason; }

  /** Fastest speed in the window [now − 2.1 s, now − 0.3 s] (before the hit slowed the bike). */
  preIncidentSpeed() {
    let m = 0;
    const skip = Math.round(0.3 / SAMPLE);
    for (let k = skip; k < HIST; k++) m = Math.max(m, this._hist[(this._hi - 1 - k + HIST * 2) % HIST]);
    return m;
  }

  /** Is `pose` on the ridable trail (rolling respawn allowed)? */
  onTrail(pose) {
    const p = pose?.position || pose;
    if (!p) return false;
    const w = this.world, C = this.course;
    if (C?.path?.nearest) { // a course of its own (motocross): the valley's trail queries do not know it
      const q = C.path.nearest(p.x, p.z, {});
      return !!q && Math.abs(q.d) < C.path.at(C.hw, q.s) + 0.5;
    }
    if (typeof w?.trackFrame === 'function') {
      try { const f = w.trackFrame(p.x, p.z, {}); if (f && f.onTrack != null) return !!f.onTrack; } catch (e) { /* fall through */ }
    }
    // precise: the world's trail polyline (lateral offset + local half-width)
    const RT = typeof w?.getTrack === 'function' ? w.getTrack() : null;
    if (RT?.trail?.nearest && RT.hw) {
      try {
        const q = RT.trail.nearest(p.x, p.z, {});
        if (q) return Math.abs(q.d) < RT.trail.at(RT.hw, q.s) + 0.5;
      } catch (e) { /* fall through */ }
    }
    const T = this.track;
    if (T && typeof T.uOf === 'function' && typeof T.pointAt === 'function') {
      try {
        const q = T.pointAt(T.uOf(p));
        const hw = (typeof T.widthAt === 'function' ? T.widthAt(T.uOf(p)) : 6) * 0.5;
        return Math.hypot(q.x - p.x, q.z - p.z) < hw + 2.5; // the spline's nearestU is only good to ~2 m
      } catch (e) { return false; }
    }
    return false;
  }

  /** {speed m/s, gear} for a respawn at `pose` for `reason`. */
  rolling(pose, reason) {
    const P = this.phys;
    if (!P || P.assist === 'sim' || reason === 'start' || reason === 'offmap' || reason === 'scenario') return { speed: 0, gear: null };
    if (!this.onTrail(pose)) return { speed: 0, gear: null };
    if (!P.engine?.running) return { speed: 0, gear: null };
    const v = this._incidentV || this.preIncidentSpeed();
    const speed = Math.min(ROLL_MAX, Math.max(ROLL_MIN, v));
    return { speed, gear: Math.min(2, P.tr?.gears || 5) };
  }

  _pose(reason, s) {
    const pos = reason === 'offmap' ? null : s.pos;
    const yaw = reason === 'stuck' || reason === 'offmap' ? null : s.yaw;
    let pose = null;
    try { pose = this.poseProvider ? this.poseProvider(pos, reason, yaw) : null; } catch (e) { pose = null; }
    if (!pose) pose = { position: s.pos.clone ? s.pos.clone() : { ...s.pos }, heading: s.yaw || 0 };
    const r = this.rolling(pose, reason);
    pose.speed = r.speed; pose.gear = r.gear;
    return pose;
  }

  _fire(reason, s) {
    const pose = this._pose(reason, s);
    this.crashT = 0; this.stuckT = 0; this.flipT = 0; this._nudged = false; this._pending = null; this._incidentV = 0;
    this._hist.fill(0);
    return { reason, pose };
  }

  /**
   * @param {number} dt
   * @param {any} s  RideState (phys.state)
   * @param {{throttle:number, frontBrake:number, rearBrake:number}} [inp]
   * @returns {null | {reason:string, pose:any}}
   */
  update(dt, s, inp = null) {
    if (!s || !s.pos) return null;
    const P = this.phys;
    // speed history (always, so a game-driven respawn can roll too)
    this._hT += dt;
    while (this._hT >= SAMPLE) { this._hT -= SAMPLE; this._hist[this._hi] = s.crashed ? 0 : s.speed || 0; this._hi = (this._hi + 1) % HIST; }
    if (s.crashed && !this._incidentV) this._incidentV = this.preIncidentSpeed();
    if (!s.crashed && this.crashT === 0 && this.stuckT === 0) this._incidentV = 0;

    if (this._pending) return this._fire(this._pending, s);
    if (!this.enabled) return null;

    if (s.crashed) {
      this.crashT += dt;
      // instant retry: gas pressed after the crash (let go, then on again) or held through it for 0.7 s
      const gas = (inp?.throttle ?? 0) > 0.5;
      if (!gas) this._gasUp = true;
      if (gas && ((this._gasUp && this.crashT > this.retryAt) || this.crashT > this.retryAt + 0.35)) return this._fire('crash', s);
      return this.crashT >= this.crashDelay ? this._fire('crash', s) : null;
    }
    this.crashT = 0; this._gasUp = false;
    const w = this.world;
    const gy = w?.height ? w.height(s.pos.x, s.pos.z) : 0;
    if (!Number.isFinite(s.pos.y) || Math.abs(s.pos.x) > this.bounds || Math.abs(s.pos.z) > this.bounds || s.pos.y < gy - 6) return this._fire('offmap', s);
    const rel = (s.pitch || 0) - (P?.groundPitch || 0);
    if (Math.abs(s.lean || 0) > 1.2 || Math.abs(rel) > 1.35) this.flipT += dt; else this.flipT = 0;
    if (this.flipT > this.stuckDelay) return this._fire('flipped', s);
    const thr = inp?.throttle ?? P?.input?.throttle ?? 0;
    const brk = Math.max(inp?.frontBrake ?? 0, inp?.rearBrake ?? 0);
    const running = P?.engine ? P.engine.running : true;
    const slow = (s.speed || 0) < (this._nudged ? 1.5 : 0.4); // the nudge's own roll-back doesn't reset the clock
    if (thr > 0.35 && brk < 0.3 && slow && running && (s.gear ?? 1) !== 0 && !s.reversing) this.stuckT += dt;
    else { this.stuckT = Math.max(0, this.stuckT - dt * 2); if (this.stuckT === 0) this._nudged = false; }
    if (this.stuckT >= this.nudgeAt && !this._nudged) { this._nudged = true; this.nudge(); }
    if (this.stuckT > this.stuckDelay) return this._fire('stuck', s);
    return null;
  }

  /** Stuck against something: a small push away from the last prop contact (or backwards). */
  nudge() {
    const P = this.phys;
    if (!P || P.assist === 'sim') return false;
    const c = P.contact;
    let nx = 0, nz = 0;
    if (c && P.time - c.t < 1.5 && (c.nx || c.nz)) { nx = c.nx; nz = c.nz; }
    else { nx = -Math.cos(P.yaw); nz = Math.sin(P.yaw); } // straight back
    const l = Math.hypot(nx, nz) || 1;
    P.vel.x += (nx / l) * 1.2; P.vel.z += (nz / l) * 1.2;
    return true;
  }
}

export default Respawner;
