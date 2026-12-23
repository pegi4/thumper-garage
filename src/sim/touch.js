import { t as say } from '../ui/i18n.js';

// Ignore small thumb movement while holding the throttle. Pulling down shifts
// the rider back (positive pitch); sliding up shifts the rider forward.
export function bodyShift(dy) {
  const m = Math.abs(dy);
  return m <= 10 ? 0 : Math.sign(dy) * Math.min(1, (m - 10) / 26);
}

// The two steer buttons are one bar: how far the thumb is from the middle is how much the bike turns, and
// sliding across changes side without lifting. A press on the inner edge gives a third, the outer part full lock.
export function steerFromBar(x, left, width) {
  const v = (x - (left + width / 2)) / (width / 2);
  const m = Math.min(1, Math.max(0, (Math.abs(v) - 0.04) / 0.72));
  return m === 0 ? 0 : Math.sign(v) * (0.3 + 0.7 * Math.pow(m, 1.25));
}
// Thumb pulled down on the brake: rear wheel only, which swings the bike round while steering.
export const REAR_ONLY_PX = 20;

// One pointer per thumb. Feed the same filters and action queue as the other
// controls without synthesising key events or taking ownership of physical keys.
export function attachTouch(root, input, opts = {}) {
  const panel = document.createElement('div');
  let autoMode = !!opts.auto2;
  panel.className = 'ride-touch';
  const held = new Map();
  const captions = []; // [button, label, spoken name]
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let gasPointer = null, originY = 0, steerPointer = null, brakePointer = null, brakeY = 0, rearOnly = false;
  function setPitch(pitch) {
    input.touchPitch = pitch;
    const direction = pitch > 0 ? 'back' : pitch < 0 ? 'forward' : '';
    if (direction !== panel.dataset.shift) panel.dataset.shift = direction;
  }
  function sync() {
    input.touch.clear();
    for (const button of held.values()) {
      const a = button.dataset.action;
      if (a !== 'left' && a !== 'right') input.touch.add(a === 'front' && rearOnly ? 'rear' : a);
    }
    const s = input.touchSteer;
    if (s) input.touch.add(s < 0 ? 'left' : 'right');
    for (const b of panel.querySelectorAll('button')) b.classList.toggle('pressed', input.touch.has(b.dataset.action) || (rearOnly && b.dataset.action === 'front'));
  }
  function setSteer(v) {
    input.touchSteer = v;
    steerRow.style.setProperty('--steer', v ?? 0);
    steerRow.classList.toggle('on', v != null);
  }
  function setRear(on) { rearOnly = on; if (on) panel.dataset.rear = '1'; else delete panel.dataset.rear; }
  function clear() {
    gasPointer = steerPointer = brakePointer = null;
    setPitch(0); setSteer(null); setRear(false);
    held.clear();
    sync();
  }
  function release(e) {
    if (gasPointer === e.pointerId) {
      gasPointer = null;
      setPitch(0);
    }
    if (steerPointer === e.pointerId) { steerPointer = null; setSteer(null); }
    if (brakePointer === e.pointerId) { brakePointer = null; setRear(false); }
    if (held.delete(e.pointerId)) sync();
  }
  function group(name, buttons) {
    const row = document.createElement('div');
    row.className = name;
    for (const [action, label, title, hold] of buttons) {
      const b = document.createElement('button');
      b.dataset.action = action;
      b.type = 'button';
      captions.push([b, label, title]);
      b.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        if (autoMode && (action === 'clutch' || action === 'gearUp' || action === 'gearDown')) return;
        b.setPointerCapture(e.pointerId);
        if (action === 'throttle' && gasPointer === null) {
          gasPointer = e.pointerId;
          originY = e.clientY;
        }
        if (action === 'left' || action === 'right') { steerPointer = e.pointerId; steerTo(e.clientX); }
        if (action === 'front' && brakePointer === null) { brakePointer = e.pointerId; brakeY = e.clientY; }
        input.device = 'touch';
        held.set(e.pointerId, b);
        sync();
        if (!hold) input.events.push({ type: action, device: 'touch' });
      });
      if (action === 'throttle') b.addEventListener('pointermove', e => {
        if (e.pointerId === gasPointer) setPitch(bodyShift(e.clientY - originY));
      });
      if (action === 'left' || action === 'right') b.addEventListener('pointermove', e => {
        if (e.pointerId === steerPointer) { steerTo(e.clientX); sync(); }
      });
      if (action === 'front') b.addEventListener('pointermove', e => {
        const rear = e.clientY - brakeY > REAR_ONLY_PX;
        if (e.pointerId === brakePointer && rear !== rearOnly) { setRear(rear); sync(); }
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, release);
      row.append(b);
    }
    panel.append(row);
    return row;
  }
  // measured at each touch: the layout only changes with an orientation change, which also releases everything
  function steerTo(x) { const r = steerRow.getBoundingClientRect(); setSteer(steerFromBar(x, r.left, r.width)); }
  group('ride-actions', [
    ['pause', 'Ⅱ', 'Pause'], ['camera', 'View', 'Change camera'], ['respawn', 'Reset', 'Respawn on trail'],
    ['engine', 'Start', 'Start engine'],
  ]);
  group('ride-clutch', [['clutch', 'Clutch', 'Pull clutch', true]]);
  const steerRow = group('ride-steer', [['left', '‹', 'Steer left', true], ['right', '›', 'Steer right', true]]);
  group('ride-shifts', [['gearDown', '−', 'Shift down'], ['gearUp', '+', 'Shift up']]);
  group('ride-pedals', [['front', 'Brake', 'Brake. Pull down for the rear brake only: steer and the back comes round.', true], ['throttle', 'Gas', 'Throttle. Slide up to lean forward or down to lean back.', true]]);
  const clutch = panel.querySelector('[data-action=clutch]');
  const clutchRow = clutch.parentElement;
  const shifts = panel.querySelector('.ride-shifts');
  const gearBtns = [...panel.querySelectorAll('[data-action=gearUp], [data-action=gearDown]')];
  const start = panel.querySelector('[data-action="engine"]');
  function relabel() {
    for (const [b, label, title] of captions) { b.textContent = say(label); b.setAttribute('aria-label', say(title)); }
    // words the stylesheet adds beside the arrows while the thumb slides (styles.css, attr())
    const { front, throttle } = Object.fromEntries(captions.map(([b]) => [b.dataset.action, b]));
    front.dataset.rear = say('REAR'); throttle.dataset.fwd = say('FWD'); throttle.dataset.back = say('BACK');
  }
  relabel();
  const knob = document.createElement('i');
  knob.className = 'ride-knob';
  steerRow.append(knob);
  panel.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', clear, options);
  window.addEventListener('resize', clear, options);
  document.addEventListener('visibilitychange', clear, options);
  root.append(panel);
  input.device = 'touch';
  return {
    relabel,
    update(menuOpen, running, autoClutch, auto2 = autoMode) {
      autoMode = !!auto2;
      const hideClutch = !!autoClutch || autoMode;
      if (clutch.hidden !== hideClutch) clutch.hidden = hideClutch;
      if (clutch.disabled !== hideClutch) clutch.disabled = hideClutch;
      const crD = hideClutch ? 'none' : '';
      if (clutch.style.display !== crD) clutch.style.display = crD;
      if (clutchRow.style.display !== crD) clutchRow.style.display = crD;
      const shD = autoMode ? 'none' : '';
      if (shifts.style.display !== shD) shifts.style.display = shD;
      for (const b of gearBtns) {
        if (b.hidden !== autoMode) b.hidden = autoMode;
        if (b.style.display !== shD) b.style.display = shD;
        if (b.disabled !== autoMode) b.disabled = autoMode;
      }
      if (autoMode && held.size) {
        for (const b of held.values()) {
          const a = b.dataset.action;
          if (a === 'clutch' || a === 'gearUp' || a === 'gearDown') { clear(); break; }
        }
      }
      if (panel.hidden !== menuOpen) {
        if (menuOpen) clear();
        panel.hidden = menuOpen;
      }
      if (start.hidden !== running) start.hidden = running;
    },
    dispose() {
      controller.abort();
      clear();
      panel.remove();
    },
  };
}
