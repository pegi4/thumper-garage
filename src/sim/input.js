// Ride controls: keyboard + gamepad, both live at the same time (the last one used wins,
// per axis). Produces analog { throttle, frontBrake, rearBrake, steer (= lean), pitch, clutch,
// lookBack } and discrete events {type, device}.
//
// Keyboard filter (PLAN §2.3 — "instantly responsive but smooth"):
//   steer: rises 9/s (full in 0.11 s), falls 12/s, snaps through centre at 20/s; a TAP KICK puts
//   the first 60 ms of a press straight at 0.45 (a 0.1 s tap is a real 3–6° correction); a full key
//   eases to 0.88 between 70 and 90 km/h (stability without the "won't turn at speed" of 0.75). Throttle rises 7/s / falls 10/s, front brake 8/s.
// Gamepad: stick radial dead zone 0.12 + expo 0.55 + τ 0.03 s; a pad axis claims only past 0.2,
//   so stick drift never locks the keyboard out. Rumble on landings/contacts/shifts (optional).
//
// Keyboard
//   W / ↑ throttle · S / ↓ brake (hold at a standstill = paddle back) · Space rear brake
//   A D / ← → steer · E / Shift gear up · Q gear down (stays in 1st; N = neutral) · X clutch
//   (no Ctrl / Alt bindings: Ctrl+W/D/S and Alt+D are browser shortcuts a rider would hit mid-corner;
//   any Ctrl/Alt chord on a ride key is preventDefault'ed and the modifier itself does nothing)
//   I / K body back / forward (↑ ↓ in the air too) · B hold = look back
//   Enter engine (on the move: hold 0.7 s to stop it) · R respawn (at speed on the trail: hold 0.35 s;
//   hold 0.8 s = restart) · C camera · Y exhaust A/B (by the key's
//   LABEL: QWERTZ sends KeyZ for its Y) · P pause
//   H HUD · L headlight · T auto-clutch · V rider · F1 / ? controls · F8 autopilot (dev)
// Gamepad (standard mapping)
//   RT throttle · LT brake · B rear brake · left stick steer · right stick Y body · R3 look back
//   RB / LB gear up / down · X clutch · Y camera · A confirm (hold 0.6 s = engine; it only STOPS a
//   running engine below 3 km/h — a thumb resting on A at speed never kills it)
//   D-pad ↑ exhaust A/B · D-pad ↓ hold 0.4 s respawn · D-pad ← → listener · Start pause
//   View hold 0.8 s restart
// Hold timers (R, View, D-pad ↓, A) count the LONGER of sim time and wall time, so a janky frame
// rate (clamped dt) can't stretch a 0.8 s hold into seconds.
// Focus: keyup is ALWAYS taken (a key released over a focused slider never sticks); keydown skips
// only text-entry fields. A focused range / checkbox / button / select gives the ride keys back
// (preventDefault + blur), Tab is swallowed while riding, and a clicked slider is blurred on release.

const KEYS = {
  throttle: ['KeyW', 'ArrowUp'],
  front: ['KeyS', 'ArrowDown'],
  rear: ['Space'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  clutch: ['KeyX'],
  back: ['KeyI'],
  fwd: ['KeyK'],
  look: ['KeyB'],
};
const EVENTS = {
  KeyE: 'gearUp', ShiftLeft: 'gearUp', ShiftRight: 'gearUp',
  KeyQ: 'gearDown',
  KeyN: 'neutral', KeyR: 'respawn', KeyC: 'camera', KeyT: 'autoClutch', KeyH: 'hud', KeyL: 'lights', KeyY: 'exhaustAB',
  Enter: 'engine', NumpadEnter: 'engine', KeyV: 'rider', F1: 'help', Slash: 'help', KeyP: 'pause', F8: 'autopilot',
};
const ALL_KEYS = new Set(Object.values(KEYS).flat());
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'AltLeft', 'AltRight', 'F1', 'F8', 'Slash', 'Enter', 'Tab']);
const TEXT_TYPES = new Set(['', 'text', 'search', 'email', 'password', 'number', 'url', 'tel', 'date', 'time', 'datetime-local', 'month', 'week']);
const nowS = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000);
/** A focused element that takes typed text (keys must go to it, not the bike). */
export function isTextTarget(t) {
  if (!t || typeof t !== 'object') return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') return TEXT_TYPES.has(String(t.type || '').toLowerCase());
  return false;
}
/** A focused non-text control (slider, checkbox, button, select) that would eat arrows / Space. */
function isControlTarget(t) {
  const tag = t?.tagName;
  return (tag === 'INPUT' && !isTextTarget(t)) || tag === 'SELECT' || tag === 'BUTTON';
}
/** Exhaust A/B by the key LABEL 'Y' (QWERTY KeyY, QWERTZ KeyZ); bare KeyY when the event has no key. */
function exhaustKey(e) {
  const k = typeof e.key === 'string' ? e.key : '';
  if (k.length === 1 && /[a-z]/i.test(k)) return k === 'y' || k === 'Y';
  return e.code === 'KeyY';
}
// gamepad buttons (standard mapping)
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const approach = (v, target, up, down, dt) => (target > v ? Math.min(target, v + up * dt) : Math.max(target, v - down * dt));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
/** Stick response curve: fine control near the centre, full range at the edge (expo 0..1). */
export const stickCurve = (x, expo = 0.55) => Math.sign(x) * ((1 - expo) * Math.abs(x) + expo * Math.abs(x) ** 2.2);
/** Radial dead zone with rescale on a 2D stick (drift free, still reaches 1). */
function radial(x, y, dz = 0.12) {
  const m = Math.hypot(x, y);
  if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) / m;
  return [x * k, y * k];
}
/** Keyboard steer filter: rise 9/s, fall 12/s, reverse snap 20/s, tap kick 0.45 for 60 ms. */
export function keySteer(s, target, held, dt) {
  if (target !== 0 && s !== 0 && Math.sign(target) !== Math.sign(s)) {
    s = approach(s, 0, 20, 20, dt);
    if (s !== 0) return s;
  }
  if (target === 0) return approach(s, 0, 12, 12, dt);
  const sg = Math.sign(target), a = Math.abs(target);
  let m = Math.abs(s) * (Math.sign(s) === sg || s === 0 ? 1 : 0);
  m = m < a ? Math.min(a, m + 9 * dt) : Math.max(a, m - 12 * dt);
  if (held < 0.06) m = Math.max(m, Math.min(a, 0.45));
  return sg * m;
}

export class RideInput {
  constructor(target = typeof window !== 'undefined' ? window : null) {
    this.target = target;
    this.down = new Set();
    this.touch = new Set();
    this.touchPitch = 0;
    this.touchSteer = null; // −1..1 from the steer bar (touch.js), null = no thumb on it
    this.events = [];
    this.state = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, lean: 0, pitch: 0, clutch: 0, lookBack: false };
    this.usingGamepad = false;
    this.device = 'kb';
    this._src = { steer: 'kb', throttle: 'kb', front: 'kb', rear: 'kb', pitch: 'kb', clutch: 'kb' };
    this._kb = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, pitch: 0, clutch: 0 };
    this._pad = { steer: 0 };
    this._steerHeld = 0; this._steerDir = 0;
    this._hold = {};      // keyboard / pad hold timers (R, D-pad ↓, View, A)
    this._padPrev = [];
    this._gp = null;
    this._onKey = (e) => this._key(e, true);
    this._onKeyUp = (e) => this._key(e, false);
    this._onBlur = () => this.down.clear();
    // a clicked slider / button keeps focus and would eat the arrows: give focus back on release
    this._onPointerUp = (e) => {
      const t = e?.target;
      if (!isControlTarget(t) || t.tagName === 'SELECT') return;
      setTimeout(() => { try { if (document.activeElement === t) t.blur(); } catch (err) { /* */ } }, 0);
    };
  }

  attach() {
    if (!this.target) return;
    this.target.addEventListener('keydown', this._onKey, { capture: true });
    this.target.addEventListener('keyup', this._onKeyUp, { capture: true });
    this.target.addEventListener('blur', this._onBlur);
    this.target.addEventListener('pointerup', this._onPointerUp, { capture: true });
    // entering Ride with the volume slider (or any control) still focused: release it now
    try { const a = typeof document !== 'undefined' ? document.activeElement : null; if (isControlTarget(a)) a.blur(); } catch (e) { /* */ }
  }

  detach() {
    if (!this.target) return;
    this.target.removeEventListener('keydown', this._onKey, { capture: true });
    this.target.removeEventListener('keyup', this._onKeyUp, { capture: true });
    this.target.removeEventListener('blur', this._onBlur);
    this.target.removeEventListener('pointerup', this._onPointerUp, { capture: true });
    this.down.clear();
  }

  _key(e, isDown) {
    const code = e.code;
    const evName = code === 'KeyY' || code === 'KeyZ' ? (exhaustKey(e) ? 'exhaustAB' : null) : EVENTS[code];
    const ride = !!evName || ALL_KEYS.has(code);
    const t = e.target;
    // keyup is always taken: a key released while a field / slider has focus must not stay held
    if (!isDown) {
      this.down.delete(code);
      if (ride && !isTextTarget(t)) e.stopPropagation();
      return;
    }
    if (isTextTarget(t)) return; // typing in a text field
    if (e.metaKey) return;
    if (PREVENT.has(code)) e.preventDefault();
    // a focused slider / checkbox / button / select would take the arrows / Space (volume changes,
    // the throttle dies): the key is the bike's, and the control lets go of the focus
    if ((ride || code === 'Tab') && isControlTarget(t)) { e.preventDefault(); try { t.blur(); } catch (err) { /* */ } }
    // a Ctrl / Alt chord on a ride key (Ctrl+D bookmark, Ctrl+S save, Alt+D address bar…) would steal
    // focus mid-ride (the blur then drops every held key): swallow it — Ctrl+W can't be blocked by
    // any page, which is why Ctrl/Alt are no longer bindings at all
    if ((e.ctrlKey || e.altKey) && ride) e.preventDefault();
    if (!this.down.has(code) && evName && !e.repeat) this._emit(evName, 'kb');
    this.down.add(code);
    this.device = 'kb';
    // keep these keys from reaching the garage shortcuts while riding
    if (ride) e.stopPropagation();
  }

  _emit(type, device, extra = null) { this.events.push(extra ? { type, device, ...extra } : { type, device }); }

  _any(list) { for (const k of list) if (this.down.has(k)) return true; return false; }

  /** Discrete events since the last call: [{type, device}] (ui events: {type:'ui', action, device}). */
  takeEvents() { const e = this.events; this.events = []; return e; }

  /**
   * Advance the filters. @param {number} dt @param {{airborne?:boolean, speed?:number}} [ctx]
   */
  update(dt, { airborne = false, speed = 0 } = {}) {
    this._speed = Math.abs(speed) || 0;
    const s = this.state, kb = this._kb, src = this._src;
    // ── keyboard targets ──
    const thr = (this.touch.has('throttle') || this._any(KEYS.throttle)) ? 1 : 0;
    const fb = (this.touch.has('front') || this._any(KEYS.front)) ? 0.85 : 0;   // keyboard S: strong-but-not-panic brake
    const rb = this.touch.has('rear') || this._any(KEYS.rear) ? 1 : 0;
    const dir = ((this.touch.has('right') || this._any(KEYS.right)) ? 1 : 0) - ((this.touch.has('left') || this._any(KEYS.left)) ? 1 : 0);
    let pitch = (this._any(KEYS.back) ? 1 : 0) - (this._any(KEYS.fwd) ? 1 : 0);
    if (!pitch && this.touch.has('throttle')) pitch = this.touchPitch;
    if (airborne) {
      // arrows double as body English in the air
      if (this.down.has('ArrowUp')) pitch = 1;
      if (this.down.has('ArrowDown')) pitch = -1;
    }
    const clutch = (this.touch.has('clutch') || this._any(KEYS.clutch)) ? 1 : 0;
    // steer: hold time of the current direction (tap kick), high-speed scale
    if (dir !== this._steerDir) { this._steerDir = dir; this._steerHeld = 0; } else this._steerHeld += dt;
    const hs = 1 - 0.12 * clamp((Math.abs(speed) * 3.6 - 70) / 20, 0, 1);
    const want = this.touchSteer != null && dir ? this.touchSteer : dir;
    kb.steer = keySteer(kb.steer, want * hs, this._steerHeld, dt);
    kb.throttle = approach(kb.throttle, thr, 7, 10, dt);
    kb.frontBrake = approach(kb.frontBrake, fb, 8, 10, dt);
    kb.rearBrake = approach(kb.rearBrake, rb, 8, 10, dt);
    kb.pitch = approach(kb.pitch, pitch, 6, 6, dt);
    kb.clutch = approach(kb.clutch, clutch, 10, 3.2, dt);
    if (dir) src.steer = 'kb';
    if (thr) src.throttle = 'kb';
    if (fb) src.front = 'kb';
    if (rb) src.rear = 'kb';
    if (pitch) src.pitch = 'kb';
    if (clutch) src.clutch = 'kb';
    // keyboard hold: R 0.8 s → restart
    // R at speed on the trail needs a short hold (ride.js; r3 N5: R sits next to E, one fat-fingered
    // shift cost 40 km/h) · Enter on the move needs a hold to stop the engine (r3 N6)
    this._holdTimer('kbRr', this.down.has('KeyR'), 0.35, dt, () => this._emit('respawn', 'kb', { hold: true }));
    this._holdTimer('kbR', this.down.has('KeyR'), 0.8, dt, () => this._emit('restart', 'kb'));
    this._holdTimer('kbEnter', this.down.has('Enter') || this.down.has('NumpadEnter'), 0.7, dt, () => this._emit('engine', 'kb', { hold: true }));

    // ── gamepad ──
    const pad = this._pollPad(dt, airborne);
    if (pad) {
      // a pad axis claims only past 0.2 (stick drift 0.12 never locks out the keyboard)
      if (Math.abs(pad.steerRaw) > 0.2) src.steer = 'pad';
      if (pad.throttle > 0.2) src.throttle = 'pad';
      if (pad.front > 0.2) src.front = 'pad';
      if (pad.rear > 0.5) src.rear = 'pad';
      if (Math.abs(pad.pitch) > 0.25) src.pitch = 'pad';
      if (pad.clutch > 0.5) src.clutch = 'pad';
      // stick: light smoothing only (τ 0.03 s)
      this._pad.steer += (pad.steer - this._pad.steer) * (1 - Math.exp(-dt / 0.03));
    }
    const P = pad || { throttle: 0, front: 0, rear: 0, pitch: 0, clutch: 0 };
    s.steer = src.steer === 'pad' && pad ? this._pad.steer : kb.steer;
    s.throttle = src.throttle === 'pad' && pad ? approach(s.throttle, P.throttle, 12, 14, dt) : kb.throttle;
    s.frontBrake = src.front === 'pad' && pad ? approach(s.frontBrake, P.front, 12, 14, dt) : kb.frontBrake;
    s.rearBrake = src.rear === 'pad' && pad ? approach(s.rearBrake, Math.max(P.rear, kb.rearBrake), 10, 12, dt) : kb.rearBrake;
    s.pitch = src.pitch === 'pad' && pad ? approach(s.pitch, airborne ? clamp(P.pitch + (P.throttle - P.front) * 0.5, -1, 1) : P.pitch, 6, 6, dt) : kb.pitch;
    s.clutch = src.clutch === 'pad' && pad ? approach(s.clutch, Math.max(P.clutch, kb.clutch), 12, 4, dt) : kb.clutch;
    s.lean = s.steer; // legacy name (physics input.lean, harnesses)
    s.lookBack = this._any(KEYS.look) || !!(pad && pad.look);
    return s;
  }

  /** Hold timer: fires once after `after` s of the LONGER of sim time (dt sum) and wall time. */
  _holdTimer(name, pressed, after, dt, fire) {
    const h = (this._hold[name] ||= { t: 0, t0: 0, fired: false });
    if (pressed) {
      if (h.t === 0 && !h.fired) h.t0 = nowS();
      h.t += dt || 1e-6;
      if (!h.fired && Math.max(h.t, nowS() - h.t0) >= after) { h.fired = true; fire(); }
    } else { h.t = 0; h.fired = false; }
  }

  _pollPad(dt, airborne) {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (!pads) return null;
    let gp = null;
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    if (!gp) for (const p of pads) if (p && p.connected) { gp = p; break; }
    this._gp = gp;
    if (!gp) { this.usingGamepad = false; return null; }
    const btn = (i) => gp.buttons[i] ? (gp.buttons[i].value ?? (gp.buttons[i].pressed ? 1 : 0)) : 0;
    const pressed = (i) => !!gp.buttons[i]?.pressed;
    const [lx] = radial(gp.axes[0] || 0, gp.axes[1] || 0, 0.12);
    const [, ry] = radial(gp.axes[2] || 0, gp.axes[3] || 0, 0.12);
    // triggers: slightly progressive (easier to hold part throttle / trail the brake)
    const trig = (v) => Math.pow(clamp(v, 0, 1), 1.3);
    const raw = gp.axes[0] || 0;
    const out = {
      throttle: trig(btn(B.RT)), front: trig(btn(B.LT)), rear: btn(B.B), steer: stickCurve(lx), steerRaw: raw,
      pitch: -stickCurve(ry, 0.3), clutch: btn(B.X), look: pressed(B.R3),
    };
    const active = out.throttle > 0.2 || out.front > 0.2 || Math.abs(raw) > 0.2 || gp.buttons.some((x) => x?.pressed);
    if (active) { this.usingGamepad = true; this.device = 'pad'; }
    // edge-triggered buttons → events
    const edge = (i) => { const p = pressed(i), e = p && !this._padPrev[i]; return e; };
    const ev = (i, type, extra) => { if (edge(i)) this._emit(type, 'pad', extra); };
    // menu navigation (RideUI consumes these while a menu is open)
    ev(B.UP, 'ui', { action: 'up' }); ev(B.DOWN, 'ui', { action: 'down' }); ev(B.LEFT, 'ui', { action: 'left' }); ev(B.RIGHT, 'ui', { action: 'right' });
    ev(B.A, 'ui', { action: 'confirm' }); ev(B.B, 'ui', { action: 'back' });
    // riding
    ev(B.RB, 'gearUp'); ev(B.LB, 'gearDown'); ev(B.Y, 'camera'); ev(B.START, 'pause');
    ev(B.UP, 'exhaustAB'); ev(B.LEFT, 'listener', { dir: -1 }); ev(B.RIGHT, 'listener', { dir: 1 });
    this._holdTimer('padDown', pressed(B.DOWN), 0.4, dt, () => this._emit('respawn', 'pad'));
    this._holdTimer('padView', pressed(B.VIEW), 0.8, dt, () => this._emit('restart', 'pad'));
    // hold A = engine: starts it at any speed, but stops it only near a standstill (< 3 km/h) —
    // a thumb resting on A at 90 km/h must never kill the engine (ride.js checks running + speed too)
    this._holdTimer('padA', pressed(B.A), 0.6, dt, () => this._emit('engine', 'pad', { hold: true, speed: this._speed || 0 }));
    // left-stick menu navigation (edge on crossing 0.6)
    const ly = gp.axes[1] || 0, lxx = gp.axes[0] || 0;
    const nav = Math.abs(ly) > 0.6 ? (ly < 0 ? 'up' : 'down') : Math.abs(lxx) > 0.6 ? (lxx < 0 ? 'left' : 'right') : null;
    if (nav && nav !== this._nav) this._emit('ui', 'pad', { action: nav, stick: true });
    this._nav = nav;
    for (let i = 0; i < gp.buttons.length; i++) this._padPrev[i] = pressed(i);
    return this.usingGamepad ? out : null;
  }

  /** Gamepad rumble (strong/weak 0..1, ms) where the browser supports it. */
  rumble(strong = 0.5, weak = 0.3, ms = 120) {
    const gp = this._gp;
    const act = gp?.vibrationActuator;
    if (!act || !this.usingGamepad) return;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (this._rumbleUntil && now < this._rumbleUntil && strong <= (this._rumbleS || 0)) return;
    this._rumbleUntil = now + ms; this._rumbleS = strong;
    try { act.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); } catch (e) { /* unsupported */ }
  }
}

export const CONTROLS_HELP = [
  ['W / ↑', 'Throttle'],
  ['S / ↓', 'Brake (hold when stopped: back up)'],
  ['Space', 'Rear brake (while steering: slide)'],
  ['A D / ← →', 'Steer (in the air: whip)'],
  ['E / Q', 'Gear up / down (Shift = up)'],
  ['N', 'Neutral'],
  ['X', 'Clutch lever'],
  ['I / K', 'Body back / forward (K, then I at the lip: jump higher)'],
  ['Enter', 'Start engine · stop (hold on the move)'],
  ['Y', 'Exhaust A / B'],
  ['C', 'Camera: chase · helmet · trackside · orbit'],
  ['B (hold)', 'Look back'],
  ['R', 'Respawn (at speed: hold · long hold: restart)'],
  ['Esc / P', 'Pause'],
  ['T', 'Auto-clutch on/off'],
  ['L', 'Headlight'],
  ['H', 'HUD on/off'],
  ['V', 'Rider on/off'],
  ['F1 / ?', 'Show / hide controls'],
];
