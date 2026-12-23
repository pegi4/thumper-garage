// ─────────────────────────────────────────────────────────────────────────────
// Onboarding coach (GAME-DESIGN §4, PLAN §5.6): contextual, one-shot key hints for the first sessions.
// Zero reading before the first throttle — the HUD shows ONE big key cap at a time, in the glyphs of
// the device last used (keyboard / pad), only when the situation asks for it, and stops once the
// player has done it. Never during timed runs. Progress is stored in `thg.ride.hints`.
//
//   const coach = new HintCoach(storage);
//   coach.update(dt, ctx) → null | {id, device, keys:[…], text, sub?}     (RideUI → hud.showHint)
//   coach.note(type)      // input / game events: 'gearUp', 'respawn', 'crash', 'land', 'pause', 'steer'
//
// ctx: { device, mode, phase, speed, throttle, steer, gear, gears, rpm, redline, running, crashed, gearbox,
//        auto2, stuck (s), menuOpen, offTrack (|d| − hw, m), riding (s since the first throttle) }
// No DOM; node-safe.
// ─────────────────────────────────────────────────────────────────────────────

const KEY = 'thg.ride.hints';
const GLYPH = {
  throttle: { kb: ['W'], pad: ['RT'] },
  shift: { kb: ['E'], pad: ['RB'] },
  steer: { kb: ['A', 'D'], pad: ['L-stick'] },
  respawn: { kb: ['R'], pad: ['D-pad ↓'] },
  air: { kb: ['I'], pad: ['R-stick ↓'] },
  whip: { kb: ['A', 'D'], pad: ['L-stick'] },
  preload: { kb: ['K', 'I'], pad: ['R-stick ↑', '↓'] },
  slide: { kb: ['Space', 'A'], pad: ['A', 'L-stick'] },
  brake: { kb: ['S'], pad: ['LT'] },
  pause: { kb: ['Esc'], pad: ['Start'] },
};
// how many times the player must do it before the hint retires for good
const DONE_AFTER = { throttle: 1, shift: 3, steer: 3, respawn: 1, air: 1, whip: 1, preload: 1, slide: 1, brake: 2, pause: 1 };

const TIPS = new Set(['air', 'whip', 'preload', 'slide']); // shown once, then done
const LAND_TIPS = {
  air: (dev) => ['air', dev, 'Lean back in the air', 'hold to lift the front for the landing'],
  whip: (dev) => ['whip', dev, 'Whip it', 'steer in the air, let go before you land'],
  preload: (dev) => ['preload', dev, 'Jump higher', 'crouch forward on the face, pull back at the lip'],
};

export class HintCoach {
  constructor(storage = null) {
    this.storage = storage;
    this.done = {};
    try { this.done = JSON.parse(storage?.getItem(KEY) || '{}') || {}; } catch (e) { this.done = {}; }
    this.count = {};
    this.cur = null;
    this._t = {};          // per-hint condition timers
    this._shown = 0;       // how long the current hint has been up
    this._ridingT = 0;
    this._easyToast = false;
    this.enabled = true;
  }

  _save() { try { this.storage?.setItem(KEY, JSON.stringify(this.done)); } catch (e) { /* private mode */ } }

  /** The player did something a hint teaches. */
  note(type) {
    const id = { gearUp: 'shift', respawn: 'respawn', steer: 'steer', throttle: 'throttle', airBack: 'air', brake: 'brake', pause: 'pause' }[type];
    if (!id) return;
    this.count[id] = (this.count[id] || 0) + 1;
    if (this.count[id] >= (DONE_AFTER[id] || 1) && !this.done[id]) { this.done[id] = true; this._save(); }
    if (this.cur?.id === id) this.cur = null;
  }

  /** Forget everything (settings: "show hints again"). */
  reset() { this.done = {}; this.count = {}; this._save(); }

  _hint(id, device, text, sub) {
    const g = GLYPH[id] || { kb: [], pad: [] };
    return { id, device, keys: device === 'pad' ? g.pad : g.kb, text, sub };
  }

  /** @returns {null | {id, device, keys, text, sub?}} */
  update(dt, c) {
    if (!this.enabled || c.menuOpen || (c.mode && c.mode !== 'free') || c.phase === 'countdown') { this.cur = null; return null; }
    const dev = c.device === 'pad' ? 'pad' : 'kb';
    const T = this._t;
    const tick = (k, cond) => { T[k] = cond ? (T[k] || 0) + dt : 0; return T[k]; };
    if (c.throttle > 0.15) this._ridingT += dt;
    // steering: count deliberate corrections
    if (Math.abs(c.steer || 0) > 0.5) { if (!this._steering) { this._steering = true; this.note('steer'); } } else this._steering = false;
    if ((c.throttle || 0) > 0.2 && !this.done.throttle) this.note('throttle');

    let want = null;
    // 1. not moving with the engine running: twist the throttle
    if (!this.done.throttle && c.running && !c.crashed && c.speed < 0.6 && tick('idle', c.throttle < 0.1) > 1.0) want = this._hint('throttle', dev, 'Ride', 'hold to open the throttle');
    // 2. respawn: crashed or stuck for a moment
    else if (!this.done.respawn && (tick('stuck', (c.stuck || 0) > 0.8 || c.crashed) > 0.6)) want = this._hint('respawn', dev, 'Respawn', 'back on the trail, rolling');
    // 3. revs up near the redline in a low gear: shift up
    else if (!this.done.shift && !c.auto2 && c.gearbox !== 'auto' && c.gear > 0 && c.gear < (c.gears || 5) && tick('rev', c.rpm > (c.redline || 7000) - 400) > 0.25) want = this._hint('shift', dev, 'Shift up', 'every gear is yours: 1 → 2 → 3');
    // 4. drifting off the trail and not steering yet
    else if (!this.done.steer && this._ridingT > 2 && tick('off', (c.offTrack ?? -1) > -0.8 && Math.abs(c.steer || 0) < 0.2) > 0.5) want = this._hint('steer', dev, 'Steer', 'tap to correct, hold to turn');
    // 5. after the first landing: lean back in the air (a tip, shown once)
    else if (this._landed && this._landTip()) want = this._hint(...LAND_TIPS[this._landTip()](dev));
    // 6. leaning hard through a bend at speed: the rear brake lets the bike slide round
    else if (!this.done.slide && this.done.steer && this._ridingT > 60 && tick('bend', Math.abs(c.steer || 0) > 0.5 && c.speed > 9) > 0.7) want = this._hint('slide', dev, 'Slide the rear', 'rear brake and steer, gas to drive out of it');

    // keep a hint up for at least 1.6 s (no flicker), at most 7 s unless still relevant
    if (this.cur && (!want || want.id !== this.cur.id)) {
      if (this._shown < 1.6 && !this.done[this.cur.id]) { this._shown += dt; return this.cur; }
      if (TIPS.has(this.cur.id)) this._tipShown(this.cur.id);
      this.cur = null;
    }
    if (want) {
      if (!this.cur || this.cur.id !== want.id || this.cur.device !== want.device) { this.cur = want; this._shown = 0; }
      this._shown += dt;
      if (TIPS.has(want.id) && this._shown > 4) { this._tipShown(want.id); this.cur = null; }
    }
    return this.cur;
  }

  /** A landing happened (game / physics event): the next jump tip may show, one per landing. */
  landed(impact = 0) { if (impact > 1.5 && this._landTip()) this._landed = true; }
  _landTip() { return ['air', 'whip', 'preload'].find((id) => !this.done[id]); }
  _tipShown(id) { this.done[id] = true; this._save(); this._landed = false; }

  /** First minute on Easy: a one-time toast text, else null. */
  easyToast(assist, ridingFor) {
    if (this._easyToast || this.done.easyToast || ridingFor < 60) return null;
    this._easyToast = true; this.done.easyToast = true; this._save();
    return assist === 'arcade' ? 'Riding on Easy · Esc → Settings to change' : null;
  }
}

export default HintCoach;
