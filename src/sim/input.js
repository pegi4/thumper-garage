// Ride controls: keyboard + gamepad with smoothing (digital keys ramp like a
// real twistgrip / lever). Produces analog { throttle, frontBrake, rearBrake,
// lean, pitch, clutch } and discrete events.
//
// Keyboard
//   W / ↑        throttle            S / ↓      front brake
//   Space        rear brake          A D / ← →  lean / steer
//   E / Shift    gear up             Q / Ctrl   gear down        N  neutral
//   X / Left-Alt clutch lever        I / K      lean back / forward (body)
//   ↑ / ↓ in the air also lean back / forward (with throttle/brake gyro)
//   Enter        start / stop engine  R  reset     C  camera     T  auto-clutch
//   H headlight  V rider on/off       F1 or ?  controls
// Gamepad (standard mapping)
//   RT throttle · LT front brake · A rear brake · left stick lean · right stick Y body
//   RB/LB gear up/down · X clutch · Y camera · Start engine · Back reset · D-pad ↑ auto-clutch

const KEYS = {
  throttle: ['KeyW', 'ArrowUp'],
  front: ['KeyS', 'ArrowDown'],
  rear: ['Space'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  clutch: ['KeyX', 'AltLeft', 'AltRight'],
  back: ['KeyI'],
  fwd: ['KeyK'],
};
const EVENTS = {
  KeyE: 'gearUp', ShiftLeft: 'gearUp', ShiftRight: 'gearUp',
  KeyQ: 'gearDown', ControlLeft: 'gearDown', ControlRight: 'gearDown',
  KeyN: 'neutral', KeyR: 'reset', KeyC: 'camera', KeyT: 'autoClutch', KeyH: 'headlight',
  Enter: 'engine', NumpadEnter: 'engine', KeyV: 'rider', F1: 'help', Slash: 'help', KeyP: 'autopilot',
};
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'AltLeft', 'AltRight', 'F1', 'Slash', 'Enter']);

const approach = (v, target, up, down, dt) => (target > v ? Math.min(target, v + up * dt) : Math.max(target, v - down * dt));
/** Stick response curve: fine control near the centre, full range at the edge (expo 0..1). */
export const stickCurve = (x, expo = 0.55) => Math.sign(x) * ((1 - expo) * Math.abs(x) + expo * Math.abs(x) ** 2.2);
/** Radial dead zone with rescale (stick drift free, still reaches 1). */
function deadzone(v, dz = 0.12) { const a = Math.abs(v); return a < dz ? 0 : (Math.sign(v) * (a - dz)) / (1 - dz); }

export class RideInput {
  constructor(target = typeof window !== 'undefined' ? window : null) {
    this.target = target;
    this.down = new Set();
    this.events = [];
    this.state = { throttle: 0, frontBrake: 0, rearBrake: 0, lean: 0, pitch: 0, clutch: 0 };
    this.usingGamepad = false;
    this._padPrev = [];
    this._onKey = (e) => this._key(e, true);
    this._onKeyUp = (e) => this._key(e, false);
    this._onBlur = () => this.down.clear();
  }

  attach() {
    if (!this.target) return;
    this.target.addEventListener('keydown', this._onKey, { capture: true });
    this.target.addEventListener('keyup', this._onKeyUp, { capture: true });
    this.target.addEventListener('blur', this._onBlur);
  }

  detach() {
    if (!this.target) return;
    this.target.removeEventListener('keydown', this._onKey, { capture: true });
    this.target.removeEventListener('keyup', this._onKeyUp, { capture: true });
    this.target.removeEventListener('blur', this._onBlur);
    this.down.clear();
  }

  _key(e, isDown) {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    const code = e.code;
    if (PREVENT.has(code)) e.preventDefault();
    if (e.metaKey) return;
    if (isDown) {
      if (!this.down.has(code) && EVENTS[code] && !e.repeat) this.events.push(EVENTS[code]);
      this.down.add(code);
    } else this.down.delete(code);
    // keep these keys from reaching the garage shortcuts while riding
    if (EVENTS[code] || Object.values(KEYS).some((l) => l.includes(code))) e.stopPropagation();
  }

  _any(list) { for (const k of list) if (this.down.has(k)) return true; return false; }

  takeEvents() { const e = this.events; this.events = []; return e; }

  /**
   * Advance smoothing. @param {number} dt @param {{airborne?:boolean}} [ctx]
   */
  update(dt, { airborne = false } = {}) {
    const s = this.state;
    // keyboard targets
    let thr = this._any(KEYS.throttle) ? 1 : 0;
    let fb = this._any(KEYS.front) ? 1 : 0;
    const rb = this._any(KEYS.rear) ? 1 : 0;
    const lean = (this._any(KEYS.right) ? 1 : 0) - (this._any(KEYS.left) ? 1 : 0);
    let pitch = (this._any(KEYS.back) ? 1 : 0) - (this._any(KEYS.fwd) ? 1 : 0);
    if (airborne) {
      // arrows double as body English in the air
      if (this.down.has('ArrowUp')) pitch = 1;
      if (this.down.has('ArrowDown')) pitch = -1;
    }
    const clutch = this._any(KEYS.clutch) ? 1 : 0;
    // keyboard: the S key is a strong-but-not-panic front brake
    fb *= 0.85;

    // gamepad overrides when active
    const pad = this._pollPad();
    if (pad) {
      s.throttle = approach(s.throttle, pad.throttle, 8, 10, dt);
      s.frontBrake = approach(s.frontBrake, pad.front, 8, 10, dt);
      s.rearBrake = approach(s.rearBrake, Math.max(pad.rear, rb), 8, 10, dt);
      s.lean = approach(s.lean, pad.lean, 9, 9, dt); // stick is already analog: light smoothing only
      s.pitch = approach(s.pitch, airborne ? Math.max(-1, Math.min(1, pad.pitch + (pad.throttle - pad.front) * 0.5)) : pad.pitch, 6, 6, dt);
      s.clutch = approach(s.clutch, Math.max(pad.clutch, clutch), 12, 4, dt);
      return s;
    }
    // keyboard: keys ramp like a real twistgrip/lever. Steering: a tap = a small correction,
    // holding = full lean after ~0.3 s; release returns fast (the physics stands the bike up);
    // pressing the other way snaps through centre (quick flick for a slalom).
    s.throttle = approach(s.throttle, thr, 3.4, 7, dt);
    s.frontBrake = approach(s.frontBrake, fb, 3.5, 8, dt);
    s.rearBrake = approach(s.rearBrake, rb, 5, 8, dt);
    if (lean !== 0 && s.lean !== 0 && Math.sign(lean) !== Math.sign(s.lean)) s.lean = approach(s.lean, 0, 12, 12, dt);
    else s.lean = approach(s.lean, lean, 3.4, 6, dt);
    s.pitch = approach(s.pitch, pitch, 5, 5, dt);
    s.clutch = approach(s.clutch, clutch, 10, 3.2, dt);
    return s;
  }

  _pollPad() {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (!pads) return null;
    let gp = null;
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    if (!gp) for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (!gp) { this.usingGamepad = false; return null; }
    const b = (i) => gp.buttons[i] ? (gp.buttons[i].value ?? (gp.buttons[i].pressed ? 1 : 0)) : 0;
    const ax = (i) => deadzone(gp.axes[i] || 0, 0.12);
    // triggers: slightly progressive (easier to hold part throttle / trail the brake)
    const trig = (v) => Math.pow(Math.max(0, Math.min(1, v)), 1.3);
    const out = { throttle: trig(b(7)), front: trig(b(6)), rear: b(0), lean: stickCurve(ax(0)), pitch: -stickCurve(ax(3), 0.3), clutch: b(2) };
    const active = out.throttle > 0.05 || out.front > 0.05 || Math.abs(out.lean) > 0.05 || gp.buttons.some((x) => x?.pressed);
    if (active) this.usingGamepad = true;
    // edge-triggered buttons → events
    const map = { 5: 'gearUp', 4: 'gearDown', 3: 'camera', 9: 'engine', 8: 'reset', 12: 'autoClutch', 13: 'neutral', 1: 'headlight' };
    for (const [i, ev] of Object.entries(map)) {
      const pressed = !!gp.buttons[i]?.pressed;
      if (pressed && !this._padPrev[i]) this.events.push(ev);
      this._padPrev[i] = pressed;
    }
    return this.usingGamepad ? out : null;
  }
}

export const CONTROLS_HELP = [
  ['W / ↑', 'Throttle'],
  ['S / ↓', 'Front brake'],
  ['Space', 'Rear brake'],
  ['A D / ← →', 'Lean & steer'],
  ['E / Q', 'Gear up / down (Shift / Ctrl)'],
  ['N', 'Neutral'],
  ['X / Alt', 'Clutch lever'],
  ['I / K', 'Body back / forward (↑ ↓ in the air)'],
  ['Enter', 'Start / stop engine'],
  ['T', 'Auto-clutch on/off'],
  ['C', 'Camera: chase · helmet · trackside · orbit'],
  ['R', 'Reset onto the trail'],
  ['H', 'Headlight'],
  ['V', 'Rider on/off'],
  ['P', 'Autopilot'],
  ['F1 / ?', 'Show / hide controls'],
];
