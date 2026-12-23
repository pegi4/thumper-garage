// ─────────────────────────────────────────────────────────────────────────────
// TrailAssist (Easy): what the trail wants from the bike this frame, for the arcade
// steering controller (bike/arcade.js) — it never steers by itself.
//
//   update(dt, phys, device)  sets phys.input.guide = { rNeed, err, d, hw, off, offT, kappa, w, servo } or null
//     rNeed  yaw rate (rad/s, + = left) that takes the bike onto the trail centre line: pure pursuit
//            toward the centre line `L` ahead (L = 6 m + 0.9 s of travel) — follows the bend AND brings
//            a bike that drifted wide back in. Off the ridden width for > 1 s (taServoAfter) it becomes a
//            heading servo toward a rejoin point (fades after 6–10 s off / 16–24 m away: roaming).
//            The controller uses it ONLY while the rider steers the same way (|steer| > 0.3, same
//            sign): it tops the rider's own turn up toward rNeed (≤ taCap·rMax, never beyond what the
//            line needs, never against the rider, nothing at all with the bars straight), and in a bend
//            taken too fast it trades the missing grip for speed (tyre scrub) instead of running wide.
//     w      assist share: 1 on keys, taPad on a stick (already proportional).
//     digital  true on keys: the arcade controller may ease a key let go late (arcade.js _lateRelease).
//     off    true when the bike is outside the ridden width; offT / onT = seconds off / on (HUD cue).
//   null when: not Easy, airborne, < 3 m/s, reversing, crashed, nowhere near the loop (> 26 m), or the
//   bike points more than 100° away from the trail direction (riding elsewhere on purpose). The off /
//   on clocks run in every assist level (the HUD's way-back cue, ride.js _wayBack).
//
//   wayBack(pos)       where to rejoin (HUD arrow / minimap line): the centre line 10–25 m ahead of the
//                      nearest point → { x, z, dist, s } or null.
// ─────────────────────────────────────────────────────────────────────────────
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class TrailAssist {
  /** @param {any} track World.getTrack() (trail: Path with nearest/sample/at, hw) */
  constructor(track) {
    this.track = track;
    this.trail = track?.trail || null;
    this.enabled = true;
    this._q = {};
    this._p = {};
    this._p2 = {};
    this.guide = { rNeed: 0, err: 0, d: 0, hw: 3, off: false, offT: 0, kappa: 0, s: 0, w: 1, servo: false };
    this.reset();
  }

  reset() { this.offT = 0; this.lastS = null; this.onT = 0; }

  update(dt, phys, device = 'kb') {
    const inp = phys?.input;
    if (!inp) return null;
    inp.guide = null;
    const t = this.trail;
    if (!t || !this.enabled) return null;
    const P = phys.P || {};
    const q = t.nearest(phys.pos.x, phys.pos.z, this._q);
    // off-trail clock (also outside Easy: the HUD's way-back cue uses it)
    if (q) {
      const hw = t.at(this.track.hw, q.s);
      const off = Math.abs(q.d) > hw + 0.3;
      this.offT = off ? this.offT + dt : Math.max(0, this.offT - dt * 3);
      this.onT = off ? 0 : this.onT + dt;
      this.lastS = q.s;
    } else { this.offT += dt; this.onT = 0; }
    if (!(P.trailAssist > 0) || !q || !phys.grounded || phys.crashed || phys.reversing) return null;
    const v = phys.forwardSpeed;
    if (!(v > 3)) return null;
    const hw = t.at(this.track.hw, q.s);
    const L = 6 + 0.9 * v;
    const yaw = phys.yaw;
    const th = t.sample(q.s, this._p2).heading;
    if (Math.abs(wrapPi(th - yaw)) > 1.75) return null; // riding the other way / across on purpose
    const S = t.sample(q.s + L, this._p);
    const dx = S.x - phys.pos.x, dz = S.z - phys.pos.z;
    const ld = Math.hypot(dx, dz) || 1;
    const err = wrapPi(Math.atan2(-dz, dx) - yaw); // + = the line is to the left
    const g = this.guide;
    g.servo = false;
    // a stick already steers proportionally: pad riders get a lighter hand (taPad) than digital keys
    g.w = device === 'pad' ? P.taPad ?? 1 : 1;
    g.digital = device === 'kb'; // a key is all or nothing; a stick or the phone bar is already proportional
    g.err = err;
    g.rNeed = (2 * v * Math.sin(err)) / ld;
    // off the trail: aim at the line like a rider looking for the way back — a heading servo toward the
    // rejoin point (2.5 /s, ≤ 2.5 rad/s), so a rider steering back gets the turn, and it ends as the
    // bike points at the line (no overshoot from the assist)
    if (Math.abs(q.d) > hw + 0.3 && this.offT > (P.taServoAfter ?? 1)) {
      const R = t.sample(q.s + (P.taOffL0 ?? 4) + (P.taOffLv ?? 0.5) * v, this._p2);
      const e2 = wrapPi(Math.atan2(-(R.z - phys.pos.z), R.x - phys.pos.x) - yaw);
      // ramps in after taServoAfter s off, fades out for a rider who has been roaming the meadow on
      // purpose (> 6–10 s off) or is far from the trail (16–24 m)
      const wOff = Math.min(1, (this.offT - (P.taServoAfter ?? 1)) / 0.5) * (1 - smoothstep(6, 10, this.offT)) * (1 - smoothstep(16, 24, Math.abs(q.d)));
      const servo = Math.min(P.taServoMax ?? 2.5, (P.taServo ?? 2.5) * Math.abs(e2)) * wOff;
      if (servo > Math.abs(g.rNeed) && e2 * err > 0) { g.rNeed = Math.sign(e2) * servo; g.err = e2; g.servo = true; }
    }
    g.d = q.d; g.hw = hw; g.s = q.s;
    g.off = Math.abs(q.d) > hw;
    g.offT = this.offT;
    g.kappa = S.kappa ?? 0;
    inp.guide = g;
    return g;
  }

  /** Rejoin point on the centre line ahead of the nearest point (HUD way-back cue). */
  wayBack(pos) {
    const t = this.trail;
    if (!t) return null;
    let s;
    const q = t.nearest(pos.x, pos.z, this._q);
    if (q) s = q.s; else s = t.nearestGlobal(pos.x, pos.z).s;
    const P = t.sample(s, this._p);
    const dist0 = Math.hypot(P.x - pos.x, P.z - pos.z);
    const S = t.sample(s + Math.min(25, 10 + dist0 * 0.5), {});
    return { x: S.x, z: S.z, s: t.wrapS(s), dist: Math.hypot(S.x - pos.x, S.z - pos.z), heading: S.heading };
  }
}
