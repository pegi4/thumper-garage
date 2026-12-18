// Derives simulator parameters from SPECS[id] (src/data/specs.js schema, see
// ARCHITECTURE.md) and BikeModel.geometry, with sensible big-single defaults for
// anything missing. Pure JS (node-safe).

// Fallback numbers for the five bikes in case specs.js is missing/incomplete.
// (Real published figures where known; flagged values are estimates.)
const FALLBACK = {
  xr650r: { cc: 649, hp: 61, hpRpm: 6000, nm: 64, nmRpm: 5500, idle: 1300, red: 6800, lim: 7300, starter: 'kick', mass: 145, flywheel: 0.034, ratios: [2.133, 1.500, 1.181, 0.955, 0.800], primary: 2.095, final: [15, 48], top: 170 },
  xr650l: { cc: 644, hp: 43, hpRpm: 6000, nm: 55, nmRpm: 5000, idle: 1300, red: 6800, lim: 7300, starter: 'electric', mass: 157, flywheel: 0.048, ratios: [2.533, 1.789, 1.391, 1.160, 0.966], primary: 2.032, final: [15, 45], top: 150 },
  xt600: { cc: 595, hp: 44, hpRpm: 6500, nm: 49, nmRpm: 5500, idle: 1300, red: 7000, lim: 7500, starter: 'kick', mass: 150, flywheel: 0.044, ratios: [2.461, 1.687, 1.263, 1.000, 0.818], primary: 2.258, final: [15, 45], top: 155 },
  dr650se: { cc: 644, hp: 43, hpRpm: 6400, nm: 54, nmRpm: 4600, idle: 1400, red: 7000, lim: 7500, starter: 'electric', mass: 166, flywheel: 0.048, ratios: [2.461, 1.611, 1.250, 1.000, 0.800], primary: 2.384, final: [15, 41], top: 160 },
  nx650: { cc: 644, hp: 44, hpRpm: 6000, nm: 53, nmRpm: 5000, idle: 1300, red: 7000, lim: 7500, starter: 'electric', mass: 166, flywheel: 0.048, ratios: [2.533, 1.789, 1.391, 1.160, 0.966], primary: 2.032, final: [15, 44], top: 160 },
};
const GENERIC = { cc: 644, hp: 44, hpRpm: 6000, nm: 54, nmRpm: 5000, idle: 1300, red: 7000, lim: 7500, starter: 'electric', mass: 160, flywheel: 0.046, ratios: [2.45, 1.67, 1.27, 1.0, 0.83], primary: 2.3, final: [15, 46], top: 155 };

/**
 * Rev limiter of each bike's ignition (EngineSim._limiterDecide). All five are carburetted singles whose
 * only limiter is the CDI: it times the pickup pulses (one per crank revolution) and suppresses the
 * spark when the last revolution was too short. Fuel keeps flowing, so a cut cycle is a motoring cycle
 * (no blowdown) followed by a normal one: a steady, near-regular "buzz" whose fire:cut ratio is set by how
 * much spare torque the engine has at the limit (in gear at the XR650R's top speed ≈ fire 4–5, cut 1; free
 * revving in neutral ≈ fire 1, cut 2–3, the classic bounce). The decision is per pulse, deterministic —
 * no random misfires.
 *   margin  cut threshold = limiter − margin (the published "limiter" is where the rpm tops out; the
 *           comparator trips a little lower because a fired cycle still adds rpm after its spark)
 *   hyst    rpm below the threshold before sparks resume (analogue Honda / Yamaha units ≈ 0: a plain
 *           period comparator; digital units add a small band)
 *   soft    digital CDIs (DR650SE, NX650): from threshold − soft up to the threshold they already skip
 *           1 spark in N, N tightening from nMax to 2 as the rpm climbs, then cut every spark at and
 *           above the threshold — the limiter "comes on" over ~150 rpm instead of hitting a wall.
 * Engineering estimates: the service manuals give the limiter rpm (specs.js), not the cut strategy.
 */
const CDI = {
  xr650r: { kind: 'analog AC-CDI', margin: 200, hyst: 0, soft: 0, nMax: 0 },
  xr650l: { kind: 'analog DC-CDI', margin: 160, hyst: 0, soft: 0, nMax: 0 },
  xt600: { kind: 'analog CDI (magneto)', margin: 140, hyst: 0, soft: 0, nMax: 0 },
  dr650se: { kind: 'digital CDI', margin: 120, hyst: 30, soft: 150, nMax: 5 },
  nx650: { kind: 'digital CDI', margin: 110, hyst: 30, soft: 150, nMax: 5 },
};
const CDI_GENERIC = { kind: 'CDI', margin: 100, hyst: 0, soft: 0, nMax: 0 };

const num = (v, d) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : d);

/** Build a smooth full-throttle torque curve from peak torque & peak power when none is given. */
export function synthTorqueCurve({ idle, nm, nmRpm, hp, hpRpm, lim }) {
  const tqAtPower = (hp * 745.7) / ((hpRpm * Math.PI) / 30); // Nm at the power peak
  const pts = [];
  const rpms = [];
  for (let r = 1000; r <= lim + 1; r += 500) rpms.push(r);
  if (rpms[rpms.length - 1] < lim) rpms.push(lim);
  for (const r of rpms) {
    let t;
    if (r <= nmRpm) {
      const x = (r - 1000) / Math.max(1, nmRpm - 1000);
      t = nm * (0.62 + 0.38 * Math.sin((Math.PI / 2) * Math.min(1, Math.max(0, x))));
    } else if (r <= hpRpm) {
      const x = (r - nmRpm) / Math.max(1, hpRpm - nmRpm);
      t = nm + (Math.min(nm, tqAtPower) - nm) * (x * x * (3 - 2 * x));
    } else {
      const x = (r - hpRpm) / Math.max(1, lim - hpRpm);
      t = Math.min(nm, tqAtPower) * (1 - 0.28 * x * x - 0.05 * x);
    }
    pts.push([r, Math.round(t * 10) / 10]);
  }
  return pts;
}

export function engineParams(specs) {
  const id = specs?.id;
  const fb = FALLBACK[id] || GENERIC;
  const e = specs?.engine || {};
  const cc = num(e.displacement_cc, fb.cc);
  const idle = num(e.idle_rpm, fb.idle);
  const redline = num(e.redline_rpm, fb.red);
  const limiter = Math.max(redline + 100, num(e.limiter_rpm, Math.max(fb.lim, redline + 400)));
  const nm = num(e.torque_nm, fb.nm), nmRpm = num(e.torque_rpm, fb.nmRpm);
  const hp = num(e.power_hp, fb.hp), hpRpm = num(e.power_rpm, fb.hpRpm);
  let curve = Array.isArray(e.torque_curve) && e.torque_curve.length >= 3
    ? e.torque_curve.filter((p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).map((p) => [+p[0], +p[1]]).sort((a, b) => a[0] - b[0])
    : synthTorqueCurve({ idle, nm, nmRpm, hp, hpRpm, lim: limiter });
  if (curve.length < 3) curve = synthTorqueCurve({ idle, nm, nmRpm, hp, hpRpm, lim: limiter });
  const peak = curve.reduce((m, p) => Math.max(m, p[1]), 0) || nm;
  const starterStr = String(e.starter || fb.starter);
  // Crank + flywheel + primary-driven clutch basket inertia (crank-referred).
  // A 650 single is a "heavy flywheel" engine; race-bred XR650R is lighter.
  const inertia = num(e.inertia_kgm2, fb.flywheel * (cc / 644));
  return {
    cc, idle, redline, limiter, curve, peakTorque: peak,
    peakTorqueRpm: curve.reduce((m, p) => (p[1] > m[1] ? p : m), curve[0])[0],
    power_hp: hp, power_rpm: hpRpm,
    starter: starterStr.includes('electric') ? 'electric' : 'kick',
    hasKick: starterStr.includes('kick'),
    inertia,
    stallRpm: Math.min(800, idle * 0.6),
    bore: num(e.bore_mm, 100), stroke: num(e.stroke_mm, 82),
    cdi: { ...(CDI[id] || CDI_GENERIC), ...(e.cdi && typeof e.cdi === 'object' ? e.cdi : {}) },
  };
}

export function transmissionParams(specs) {
  const fb = FALLBACK[specs?.id] || GENERIC;
  const t = specs?.transmission || {};
  const ratios = Array.isArray(t.ratios) && t.ratios.length >= 4 && t.ratios.every((r) => r > 0) ? t.ratios.slice() : fb.ratios.slice();
  const primary = num(t.primary_ratio, fb.primary);
  const fd = t.final_drive || {};
  const front = num(fd.front, fb.final[0]), rear = num(fd.rear, fb.final[1]);
  return {
    gears: ratios.length, ratios, primary, final: rear / front, sprockets: [front, rear],
    efficiency: 0.92, // gearbox + chain
  };
}

/**
 * Chassis/physics parameters. Masses include an 80 kg rider in riding gear.
 * @param {object} specs
 * @param {object} geo BikeModel.geometry
 */
export function chassisParams(specs, geo) {
  const fb = FALLBACK[specs?.id] || GENERIC;
  const c = specs?.chassis || {};
  const s = specs?.suspension || {};
  const bikeMass = num(c.wet_weight_kg, num(geo?.massKg, fb.mass + 12));
  const riderMass = 80;
  const wb = num(geo?.wheelbase, num(c.wheelbase_mm, 1450) / 1000);
  const rF = num(geo?.frontWheelRadius, 0.345);
  const rR = num(geo?.rearWheelRadius, 0.33);
  const rake = (num(geo?.rakeDeg, num(c.rake_deg, 27)) * Math.PI) / 180;
  // travel: geometry is authoritative (it matches the model); else specs; along fork axis for the front
  const travelF = num(geo?.frontTravel, num(s.front?.travel_mm, 280) / 1000);
  const travelR = num(geo?.rearTravel, num(s.rear?.travel_mm, 280) / 1000);
  const seat = geo?.seat || { x: wb * 0.5, y: 0.93 };
  const peg = geo?.footpeg || { x: wb * 0.53, y: 0.38 };
  const bikeCgX = wb * 0.47;           // unladen big enduro ≈ 47/53 front/rear
  const bikeCgY = num(geo?.comHeight, 0.62);
  const riderCgX = seat.x + 0.03;
  const riderCgY = seat.y + 0.24;      // seated rider CoM above the hip point
  const m = bikeMass + riderMass;
  const cgX = (bikeMass * bikeCgX + riderMass * riderCgX) / m;
  const cgY = (bikeMass * bikeCgY + riderMass * riderCgY) / m;
  const brakesF = specs?.brakes?.front || {};
  const brakesR = specs?.brakes?.rear || {};
  const discF = num(brakesF.disc_mm, 250) / 1000;
  const rearIsDrum = !!brakesR.drum_mm;
  return {
    mass: m, bikeMass, riderMass,
    wheelbase: wb, rF, rR, rake, trail: num(geo?.trail, num(c.trail_mm, 110) / 1000),
    travelF, travelR,
    travelFv: travelF * Math.cos(rake), // vertical axle travel at the front
    cgX, cgY,
    pitchInertia: m * 0.42 * 0.42,
    wheelInertiaF: 0.55, wheelInertiaR: 0.85,
    tyreProfileF: 0.045, tyreProfileR: 0.06,
    cdA: 0.55, rhoAir: 1.2,
    // brakes (Nm at the wheel at full lever/pedal)
    // front: enough for ≈1.05 g on tarmac (single disc), scaled by disc size; rear locks easily
    frontBrakeMax: 1.05 * m * 9.81 * rF * Math.sqrt(discF / 0.26),
    rearBrakeMax: (rearIsDrum ? 0.42 : 0.5) * m * 9.81 * rR,
    maxLock: (38 * Math.PI) / 180,
    seat, peg,
    topSpeedKmh: num(c.top_speed_kmh, fb.top),
  };
}

/** Linear interpolation on a sorted [[x,y],...] table with flat extrapolation. */
export function interpTable(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  const n = tab.length;
  if (x >= tab[n - 1][0]) return tab[n - 1][1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tab[mid][0] <= x) lo = mid; else hi = mid;
  }
  const a = tab[lo], b = tab[hi];
  return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
}

/**
 * Per-bike riding character for the arcade controller (Easy/Normal), derived from the specs and
 * hand-tuned by at most ±15 % (GAME-DESIGN §10). steer = yaw-rate factor at full input,
 * tau = steering response time scale (< 1 = quicker).
 *   XR650R  light & wild   — quickest, most agile
 *   XR650L  trail all-rounder — the reference (1.0)
 *   NX650   road-ish, long trail — calm and stable
 *   XT600   old-school     — neutral
 *   DR650SE plush & torquey — neutral, forgiving
 */
const CHARACTER = {
  xr650r: { steer: 1.05, tau: 0.9 },  // r3 N1: 1.1 / 0.85 left hold-to-steer keyboard novices weaving at 66°/s
  xr650l: { steer: 1.0, tau: 1.0 },
  nx650: { steer: 0.93, tau: 1.12 },
  xt600: { steer: 1.0, tau: 1.0 },
  dr650se: { steer: 1.0, tau: 0.95 },
};
export function characterParams(specs) {
  const base = CHARACTER[specs?.id] || { steer: 1.0, tau: 1.0 };
  return { ...base };
}
