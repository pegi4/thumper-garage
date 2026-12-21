// A35 two-speed automatic. WM-A35 p.25: first drives through a one-way
// roller. Shoe capacities are the estimates used by twostroke.js _autoStep.
// The game advances at 480 Hz instead of audio rate, so limit each friction
// impulse to that needed to match shaft speeds within the step.
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function autoGear(gear, kmh) {
  // Indicate the ratio carrying drive. Hysteresis only affects the display:
  // both clutches can transmit torque throughout the change.
  return kmh >= (gear === 2 ? 16 : 19) ? 2 : 1;
}

// Shared by BikePhysics and RollingRoad. Return axle torque, advancing the
// engine and reporting actual engagement on the host. No shift cut or blip.
export function autoDrive(host, engine, dt, throttle, wheelOmega, radius, inertia, efficiency, open = false) {
  const kmh = wheelOmega * radius * 3.6;
  if (host.gear) host.gear = autoGear(host.gear, kmh);
  const drive = host.gear && engine.running && !open;
  const rpm = engine.rpm;
  // Leave 50 rpm above nominal idle for the post-start idle trim to settle.
  const cap1 = drive ? clamp(3.4 * (rpm * rpm - 1950 ** 2) / (4300 ** 2 - 1950 ** 2), 0, 30) : 0;
  const cap2 = drive && kmh > 16 ? Math.min(30, 4 * (kmh * kmh - 16 ** 2) / (20 ** 2 - 16 ** 2)) : 0;
  const g1 = host.ratioFor(1), g2 = host.ratioFor(2);
  const s1 = engine.omega - wheelOmega * g1, s2 = engine.omega - wheelOmega * g2;
  const te = engine.netTorque(throttle);
  const ie = engine.inertia;
  // Countershaft shoes take priority as road speed builds. First can
  // supply the remainder until the roller overruns as the crank slows.
  const t2 = clamp((te + s2 * ie / dt) / (1 + g2 * g2 * ie / inertia), -cap2, cap2);
  const t1 = clamp((te - t2 + s1 * ie / dt - g1 * g2 * t2 * ie / inertia) / (1 + g1 * g1 * ie / inertia), 0, cap1);
  host.engagement = Math.min(1, Math.max(t1 > 0 ? cap1 / 3.4 : 0, cap2 / 4));
  host.loadTorque = t1 + t2;
  host.slipRpm = host.engagement ? (host.gear === 2 ? s2 : s1) * 30 / Math.PI : 0;
  host.locked = host.engagement > 0 && Math.abs(host.slipRpm) < 60;
  engine.step(dt, { throttle, loadTorque: host.loadTorque });
  const axle = g1 * t1 + g2 * t2;
  return axle > 0 ? axle * efficiency : axle;
}
