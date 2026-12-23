// ─────────────────────────────────────────────────────────────────────────────
// RideHaptics — gamepad rumble for the ride, mixed like the sound: a continuous bed that follows the engine
// and the ground, plus one-shots for the moments you should FEEL (gear shifts, landings, hits, the limiter).
//
//   const hap = new RideHaptics(input);           // input = RideInput (its live pad: input._gp)
//   hap.event(physEvent)                          // 'shift' {gear, from} · 'neutral' · 'land' {impact} · 'contact' {vn}
//                                                 // · 'crash' · 'skid' — call from the physics event loop
//   hap.update(dt, { running, rpm, idleRpm, redline, throttle, limiter, fired, wheelspin, rough, airborne, paused })
//   hap.stop()                                    // silence (pause / exit)
//   hap.intensity = 0..1                          // user scale (0 = off)
//
// Bed:  big-single heartbeat at low rpm (one soft weak-motor knock per firing below ~2800 rpm, felt at idle and
//       on a lugging pull), a buzz rising with rpm² × throttle above it, rough ground on the strong motor,
//       wheelspin on the weak motor, the limiter as a 12 Hz chop.
// Shots: up-shift = a short hard "clack" (55 ms), down-shift a longer softer one (80 ms), landing ∝ impact
//       (≤ 260 ms, decaying), prop hit ∝ normal speed, crash = 380 ms full.
// Output: Gamepad.vibrationActuator.playEffect('dual-rumble') (Chrome / Edge / Safari), else
// hapticActuators[0].pulse() (Firefox). Effects are sent at most every 50 ms (or at once for a new one-shot),
// each 110 ms long, so the motor stops by itself if frames stop. No pad / no actuator → every call is a no-op.
// No DOM dependency beyond navigator (Node-safe: tools construct the ride without a pad).
// ─────────────────────────────────────────────────────────────────────────────
const clamp01 = (x) => (x > 0 ? (x < 1 ? x : 1) : 0);
const SEND_MS = 50, EFFECT_MS = 110;

export class RideHaptics {
  /** @param {{_gp?:Gamepad|null, usingGamepad?:boolean}} input */
  constructor(input = null) {
    this.input = input;
    this.intensity = 1;
    this.shots = [];          // { s, w, t, dur, decay }
    this._limPh = 0;
    this._lastSend = -1e9; this._sentS = 0; this._sentW = 0; this._sentUntil = 0;
    this._fresh = false;
    this.stats = { sends: 0, shots: 0, last: null }; // tests / debugging
    this.out = { strong: 0, weak: 0 };               // last mixed values (tests)
  }

  _act() {
    const inp = this.input, gp = inp?._gp;
    if (!gp || !inp.usingGamepad || !(this.intensity > 0)) return null;
    return gp.vibrationActuator || (gp.hapticActuators && gp.hapticActuators[0]) || null;
  }

  _shot(s, w, ms, decay = true) {
    if (this.shots.length > 8) this.shots.shift();
    this.shots.push({ s, w, t: 0, dur: ms / 1000, decay });
    this._fresh = true; this.stats.shots++;
  }

  /** Physics / ride event → one-shot. */
  event(ev) {
    if (!ev) return;
    switch (ev.type) {
      case 'shift':
        if (ev.from > 0 && ev.gear > ev.from) this._shot(0.45, 0.85, 55, false);          // up: short hard clack
        else if (ev.from > 0 && ev.gear < ev.from) this._shot(0.55, 0.55, 80, true);      // down: deeper, longer
        else this._shot(0.25, 0.45, 45, false);                                          // N → 1st clunk
        break;
      case 'neutral': this._shot(0.12, 0.3, 40, false); break;
      case 'land': { const im = +ev.impact || 0; if (im > 1.2) this._shot(clamp01(im / 7), clamp01(0.25 + im / 6), Math.min(260, 90 + im * 25)); break; }
      case 'contact': { const vn = +ev.vn || 0; if (vn > 0.4) this._shot(clamp01(vn / 6), clamp01(0.2 + vn / 8), 90); break; }
      case 'crash': this._shot(1, 0.8, 380); break;
      case 'tumble': this._shot(clamp01((+ev.impact || 3) / 7), 0.4, 120); break;
      case 'preload': this._shot(0.15, 0.35, 70); break;
      case 'skid': this._shot(0.1, 0.3, 120); break;
      default: break;
    }
  }

  /**
   * Per frame. f: { running, rpm, idleRpm, redline, throttle, limiter, fired, wheelspin, rough (0..1), airborne, paused }
   */
  update(dt, f = {}) {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (f.paused) { this.shots.length = 0; this._send(0, 0, now, true); return; }
    // ── bed ──
    let s = 0, w = 0;
    if (f.running) {
      const rpm = +f.rpm || 0, red = +f.redline || 7000, thr = clamp01(+f.throttle || 0);
      // heartbeat: one knock per power stroke while it is slow enough to feel as separate beats
      // (sent as its own 40 ms effect; the bed resumes when it ends)
      if (f.fired && rpm < 2800) { const k = 1 - rpm / 2800; this._beat = { s: 0.05 + 0.1 * k * (0.4 + thr), w: 0.12 + 0.18 * k }; }
      const r = clamp01(rpm / red);
      w = Math.max(w, (0.04 + 0.2 * thr) * r * r);
      if (f.limiter) { this._limPh = (this._limPh + dt * 12) % 1; if (this._limPh < 0.5) { s = Math.max(s, 0.2); w = Math.max(w, 0.55); } }
    }
    if (!f.airborne) {
      s = Math.max(s, 0.4 * clamp01(+f.rough || 0));
      w = Math.max(w, 0.35 * clamp01(+f.wheelspin || 0));
    }
    // ── one-shots on top (sum, then clip) ──
    let ss = 0, ws = 0;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      const e = sh.decay ? Math.exp(-3 * sh.t / sh.dur) : 1;
      ss += sh.s * e; ws += sh.w * e;
      sh.t += dt;
      if (sh.t >= sh.dur) this.shots.splice(i, 1);
    }
    const k = clamp01(this.intensity);
    this.out.strong = clamp01(Math.max(s, ss) * k);
    this.out.weak = clamp01(Math.max(w, ws) * k);
    const b = this._beat;
    this._beat = null;
    if (b && !this._fresh && now - this._lastSend > 25 && this._act()) {
      const bs = clamp01(Math.max(this.out.strong, b.s * k)), bw = clamp01(Math.max(this.out.weak, b.w * k));
      this._send(bs, bw, now, true, 40);
      this._sentS = -1; // the bed is re-sent when the knock ends
      return;
    }
    if (b && !this._fresh && this._act()) { this._beat = b; return; } // the bed has just been sent: this knock follows within two frames
    this._send(this.out.strong, this.out.weak, now, this._fresh);
    this._fresh = false;
  }

  _send(s, w, now, force, ms = EFFECT_MS) {
    const act = this._act();
    if (!act) return;
    const quiet = s < 0.01 && w < 0.01;
    if (quiet && !force && now < this._sentUntil) return; // let the running (≤ 110 ms) effect end by itself
    if (quiet && this._sentS < 0.01 && this._sentW < 0.01 && now > this._sentUntil) return; // already silent
    const changed = Math.abs(s - this._sentS) > 0.03 || Math.abs(w - this._sentW) > 0.03;
    const expiring = now > this._sentUntil - 30;
    if (!force && now - this._lastSend < SEND_MS) return;
    if (!force && !changed && !expiring) return;
    this._lastSend = now; this._sentS = s; this._sentW = w;
    this._sentUntil = quiet ? 0 : now + ms;
    this.stats.sends++; this.stats.last = { s: +s.toFixed(2), w: +w.toFixed(2) };
    try {
      if (act.playEffect) {
        if (quiet) { (act.reset ? act.reset() : act.playEffect('dual-rumble', { duration: 1, strongMagnitude: 0, weakMagnitude: 0 }))?.catch?.(() => {}); }
        else act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: s, weakMagnitude: w })?.catch?.(() => {});
      } else if (act.pulse) act.pulse(quiet ? 0 : Math.max(s, w), quiet ? 1 : ms)?.catch?.(() => {});
    } catch { /* unsupported */ }
  }

  stop() {
    this.shots.length = 0;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    this._send(0, 0, now, true);
  }
}

export default RideHaptics;
