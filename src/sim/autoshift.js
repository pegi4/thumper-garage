// Gear choice for the autopilots (lap pilot and shot/demo rider).
// The APN shifts at fixed road speeds. The six-speed street bikes use an RPM range in all six gears.
export function roadRpm(p, v) {
  return v * p.ratioFor(p.gear) / p.rear.r * 30 / Math.PI;
}

/**
 * Assisted manual gearbox: the rider shifts, the box only steps in after 1.5 s on the limiter with the
 * throttle open, or when the engine lugs (measured on the gearbox side, so a slipping auto clutch counts).
 * A small engine (under 20 hp) also gets a lower gear when a climb is winning: uphill, full gas, far below its
 * power and no longer gaining speed. Never on the flat, and never within 3 s of the rider's own upshift
 * (start `st` as { hold: 3 } then), so his shifts stand.
 * `st` keeps the timers {T, lim, lug, hold} and the smoothed acceleration {v, a}. Returns 'up', 'down' or null.
 */
export function assistShift(st, p, e, dt, lugRpm = 1800) {
  st.T = Math.max(0, (st.T || 0) - dt);
  st.hold = Math.max(0, (st.hold || 0) - dt);
  const v = p.forwardSpeed || 0;
  st.a = (st.a || 0) + ((v - (st.v ?? v)) / dt - (st.a || 0)) * Math.min(1, dt / 0.4);
  st.v = v;
  if (!e.running || p.crashed || p.gear === 0 || (p._shiftT || 0) > 0 || p.reversing) { st.lim = 0; st.lug = 0; return null; }
  const gears = p.tr?.gears || 5, thr = p.input.throttle;
  const onLim = (e.limiterActive || e.rpm > (e.redlineRpm || 7000) + 100) && thr > 0.5 && p.grounded && p.gear < gears;
  st.lim = onLim ? (st.lim || 0) + dt : 0;
  const small = e.p?.power_hp < 20 && thr > 0.7 && !st.hold && p.groundPitch > 0.05 && st.a < 0.05;
  const lug = small ? Math.max(lugRpm, 0.62 * e.p.power_rpm) : lugRpm;
  const boxRpm = typeof p.rpmInGear === 'function' ? p.rpmInGear(p.gear) : e.rpm;
  st.lug = p.gear > 1 && p.grounded && boxRpm < lug && p.input.clutch < 0.5 ? (st.lug || 0) + dt : 0;
  if (st.T > 0) return null;
  if (st.lim >= 1.5) { p.shiftUp(); st.lim = 0; st.T = 1; return 'up'; }
  if (st.lug >= (boxRpm < lug * 0.5 ? 0.6 : small ? 0.9 : 1.5)) {
    // drop to the gear that puts the engine back above the lug speed (straight to 1st when crawling)
    let g = p.gear - 1;
    while (g > 1 && p.rpmInGear?.(g) < lug * 1.1) g--;
    if (g === p.gear - 1) p.shiftDown(); else p.setGear(g);
    st.lug = 0; st.T = 0.6;
    return 'down';
  }
  return null;
}

export function pilotAutoshift(p, v, targetSpeed = Infinity) {
  if (p.tr?.auto2) return;
  const e = p.engine;
  if (p.specs?.id === 'tomos_apn6') {
    const kmh = (n) => n / 3.6;
    // up near 15 / 25 / 35 km/h; down 4–5 km/h below each point for hysteresis
    if (p.gear === 1 && v > kmh(15)) p.shiftUp();
    else if (p.gear === 2 && v > kmh(25)) p.shiftUp();
    else if (p.gear === 3 && v > kmh(35)) p.shiftUp();
    else if (p.gear === 4 && v < kmh(30)) p.shiftDown();
    else if (p.gear === 3 && v < kmh(20)) p.shiftDown();
    else if (p.gear === 2 && v < kmh(11)) p.shiftDown();
    else if (p.gear > 4) p.shiftDown();
    return;
  }
  if (p.specs?.id === 'f900xr') {
    // At 4500 rpm a 1→2 change lands at 3283, above either downshift point.
    const cruise = targetSpeed < 20;
    const rpm = roadRpm(p, v);
    if (p.gear > 0 && p.gear < p.tr.gears && p.locked && rpm >= (cruise ? 4500 : p.tr.autoShiftRpm[p.gear - 1])) p.shiftUp();
    else if (p.gear > 1 && rpm < (cruise ? 2300 : 3000)) p.shiftDown();
    return;
  }
  if (p.specs?.id === 'vit401g2') {
    // At 6400 rpm the widest step (1→2) lands at 4457 rpm. Even a
    // change of target speed mid-shift won't immediately undo it.
    const trail = targetSpeed < 20;
    const rpm = roadRpm(p, v);
    if (p.gear > 0 && p.gear < p.tr.gears && p.locked && rpm >= (trail ? 6400 : e.p.power_rpm)) p.shiftUp();
    else if (p.gear > 1 && rpm < (trail ? 3200 : 4000)) p.shiftDown();
    return;
  }
  const vit = p.specs?.id === 'vit401g1';
  const fazer = p.specs?.id === 'fz6';
  if (fazer || vit || p.specs?.id === 'sx125') {
    // The trail pilot targets at most 56 km/h. The Fazer reaches peak power
    // in first at 89 km/h, so use a separate part-load range on the trail.
    // At 5,300 rpm, 1→2 lands near 3,625 rpm, clear of the 3,000 rpm downshift.
    const cruise = fazer && targetSpeed < 20;
    const rpm = roadRpm(p, v);
    const up = fazer ? p.locked && rpm >= (cruise ? 5300 : e.p.power_rpm) : rpm > (vit ? 9000 : 8300);
    if (p.gear > 0 && p.gear < p.tr.gears && up) p.shiftUp();
    else if (p.gear > 1 && rpm < (cruise ? 3000 : fazer ? 5500 : vit ? 4000 : 4500)) p.shiftDown();
    return;
  }
  if (p.gear === 1 && v > 4.5) p.shiftUp();
  else if (p.gear === 2 && e.rpm > 5600 && v > 9) p.shiftUp();
  else if (p.gear === 3 && e.rpm < 2600) p.shiftDown();
  else if (p.gear === 2 && v < 2.2) p.shiftDown(); // crawling (a steep face, a tight turn): 1st
  else if (p.gear > 3) p.shiftDown();
}
