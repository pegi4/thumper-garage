// Ignore small thumb movement while holding the throttle. Pulling down shifts
// the rider back (positive pitch); sliding up shifts the rider forward.
export function bodyShift(dy) {
  const m = Math.abs(dy);
  return m <= 10 ? 0 : Math.sign(dy) * Math.min(1, (m - 10) / 26);
}

// One pointer per thumb. Feed the same filters and action queue as the other
// controls without synthesising key events or taking ownership of physical keys.
export function attachTouch(root, input, opts = {}) {
  const panel = document.createElement('div');
  let autoMode = !!opts.auto2;
  panel.className = 'ride-touch';
  const held = new Map();
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let gasPointer = null, originY = 0;
  function setPitch(pitch) {
    input.touchPitch = pitch;
    const direction = pitch > 0 ? 'back' : pitch < 0 ? 'forward' : '';
    if (direction !== panel.dataset.shift) panel.dataset.shift = direction;
  }
  function sync() {
    input.touch.clear();
    for (const button of held.values()) input.touch.add(button.dataset.action);
    for (const b of panel.querySelectorAll('button')) b.classList.toggle('pressed', input.touch.has(b.dataset.action));
  }
  function clear() {
    gasPointer = null;
    setPitch(0);
    held.clear();
    sync();
  }
  function release(e) {
    if (gasPointer === e.pointerId) {
      gasPointer = null;
      setPitch(0);
    }
    if (held.delete(e.pointerId)) sync();
  }
  function group(name, buttons) {
    const row = document.createElement('div');
    row.className = name;
    for (const [action, label, title, hold] of buttons) {
      const b = document.createElement('button');
      b.dataset.action = action;
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-label', title);
      b.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        if (autoMode && (action === 'clutch' || action === 'gearUp' || action === 'gearDown')) return;
        b.setPointerCapture(e.pointerId);
        if (action === 'throttle' && gasPointer === null) {
          gasPointer = e.pointerId;
          originY = e.clientY;
        }
        input.device = 'touch';
        held.set(e.pointerId, b);
        sync();
        if (!hold) input.events.push({ type: action, device: 'touch' });
      });
      if (action === 'throttle') b.addEventListener('pointermove', e => {
        if (e.pointerId === gasPointer) setPitch(bodyShift(e.clientY - originY));
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, release);
      row.append(b);
    }
    panel.append(row);
  }
  group('ride-actions', [
    ['pause', 'Ⅱ', 'Pause'], ['camera', 'View', 'Change camera'], ['respawn', 'Reset', 'Respawn on trail'],
    ['engine', 'Start', 'Start engine'],
  ]);
  group('ride-clutch', [['clutch', 'Clutch', 'Pull clutch', true]]);
  group('ride-steer', [['left', '‹', 'Steer left', true], ['right', '›', 'Steer right', true]]);
  group('ride-shifts', [['gearDown', '−', 'Shift down'], ['gearUp', '+', 'Shift up']]);
  group('ride-pedals', [['front', 'Brake', 'Brake', true], ['throttle', 'Gas', 'Throttle. Slide up to lean forward or down to lean back.', true]]);
  const clutch = panel.querySelector('[data-action=clutch]');
  const clutchRow = clutch.parentElement;
  const shifts = panel.querySelector('.ride-shifts');
  const gearBtns = [...panel.querySelectorAll('[data-action=gearUp], [data-action=gearDown]')];
  const start = panel.querySelector('[data-action="engine"]');
  panel.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', clear, options);
  window.addEventListener('resize', clear, options);
  document.addEventListener('visibilitychange', clear, options);
  root.append(panel);
  input.device = 'touch';
  return {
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
