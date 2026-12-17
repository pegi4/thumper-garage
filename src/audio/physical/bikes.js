// ─────────────────────────────────────────────────────────────────────────────
// Per-bike ENGINE data for the physical engine-sound model (src/audio/physical/model.js).
// Pure data + one small helper; importable in the browser, in the worklet compiler and in Node.
//
// Source of every number: research/sounds/SYNTH-DESIGN.md §11.1 (which consolidates
// research/<bike>/service-data.json, src/data/specs.js and the owner/aftermarket follow-ups).
// Tag vocabulary as in research/INDEX.md: oem-manual · oem-brochure · aftermarket-spec · derived ·
// estimated (always with ±). `cal` = calibrated (abyp = closed-throttle bypass area, found with the model's own
// idle-trim loop at idle_rpm; η = combustion efficiency) in this module against specs.js torque (see
// tools/engine-lab-test.mjs "calibration" section), not measured.
//
// Angles: valve timing is given AT 1 mm LIFT exactly as the manuals print it
// (IVO °BTDC, IVC °ABDC, EVO °BBDC, EVC °ATDC). The model builds seat-to-seat lift curves around them.
// Positions are bike space (metres, +X forward, +Y up, +Z rider's right; rear axle x = 0, ground y = 0).
// ─────────────────────────────────────────────────────────────────────────────

export const BIKE_ENGINES = {
  xr650r: {
    name: 'Honda XR650R', bore: 100, stroke: 82.6, rod: 140, cr: 10.0,
    valves: { nIn: 2, nEx: 2, dIn: 37, dEx: 32, liftIn: 9.5, liftEx: 9.0, lashIn: 0.15, lashEx: 0.20 },
    timing: { ivo: 15, ivc: 45, evo: 45, evc: 15 },
    advance: [[1300, 6], [3500, 31]],
    idle: 1400, redline: 7500, limiter: 8000,
    carb: { type: 'slide', boreMm: 42, pump: true },
    cooling: 'liquid', J: 0.018, mRec: 0.60, primaryTeeth: [43, 71],
    starter: 'kick', decomp: 'auto', exPorts: 2,
    // positions (bike space): exhaust outlet from tools/asset-pipeline/params/xr650r/exhaust.json (EST ±0.03 m)
    pos: { outlet: [-0.198, 0.89, 0.15], outletB: null, intake: [0.42, 0.86, -0.06], engine: [0.80, 0.52, 0.0] },
    cal: { eta: 0.95, burnDeg: 50, abyp: 7.2e-6 },
    tags: {
      bore: 'oem-manual', stroke: 'oem-manual', cr: 'oem-manual', rod: 'estimated ±5 mm',
      valves: 'service-data (37/32 low confidence)', lift: 'estimated ±0.5 mm (specs.js)',
      timing: 'oem-manual', advance: 'oem-manual', J: 'estimated ±40 %', mRec: 'estimated ±25 %',
      primaryTeeth: 'oem-manual', cal: 'cal: η = combustion efficiency, capped at 0.95; with it the model peak torque is ~18 % under the specs.js EST curve (breathing-limited, see test report)',
    },
  },
  xr650l: {
    name: 'Honda XR650L', bore: 100, stroke: 82, rod: 132, cr: 8.3,
    valves: { nIn: 2, nEx: 2, dIn: 36, dEx: 31, liftIn: 8.5, liftEx: 8.0, lashIn: 0.10, lashEx: 0.12 },
    timing: { ivo: 5, ivc: 40, evo: 45, evc: 5 },
    advance: [[1300, 8], [4000, 28]],
    idle: 1300, redline: 7000, limiter: 7500,
    carb: { type: 'cv', boreMm: 42.5, pump: false },
    cooling: 'air', J: 0.028, mRec: 0.65, primaryTeeth: [34, 69],
    starter: 'electric', decomp: 'auto', exPorts: 2,
    pos: { outlet: [-0.265, 0.835, 0.15], outletB: null, intake: [0.40, 0.84, -0.06], engine: [0.78, 0.50, 0.0] },
    cal: { eta: 0.91, burnDeg: 52, abyp: 6.2e-6 },
    tags: {
      rod: 'aftermarket-spec (ProX 03.1660 rod kit c-c 132.00 mm, same crank 13000-MN9-000 as NX650); specs.js carries 140 EST',
      valves: 'service-data (Kibblewhite replacement sizes)', timing: 'oem-manual', advance: 'oem-manual',
    },
  },
  nx650: {
    name: 'Honda NX650 Dominator', bore: 100, stroke: 82, rod: 132, cr: 8.3,
    valves: { nIn: 2, nEx: 2, dIn: 36, dEx: 31, liftIn: 8.5, liftEx: 8.0, lashIn: 0.10, lashEx: 0.12 },
    timing: { ivo: 5, ivc: 40, evo: 45, evc: 5 },
    advance: [[1300, 8], [4000, 28]],
    idle: 1300, redline: 7000, limiter: 7500,
    carb: { type: 'cv', boreMm: 40, pump: false },
    cooling: 'air', J: 0.028, mRec: 0.65, primaryTeeth: [34, 69],
    starter: 'electric', decomp: 'auto', exPorts: 2,
    // twin silencers (2-into-2): right and left outlets
    pos: { outlet: [-0.09, 0.744, 0.16], outletB: [-0.09, 0.744, -0.16], intake: [0.40, 0.84, -0.06], engine: [0.78, 0.50, 0.0] },
    cal: { eta: 0.9, burnDeg: 52, abyp: 6.1e-6 },
    tags: { valves: 'estimated = XR650L family (Ferrea lists 36 mm IN as NX650 stock)', timing: 'oem-manual' },
  },
  xt600: {
    name: 'Yamaha XT600 (2KF)', bore: 95, stroke: 84, rod: 146, cr: 8.5,
    valves: { nIn: 2, nEx: 2, dIn: 37, dEx: 32, liftIn: 8.4, liftEx: 8.2, lashIn: 0.095, lashEx: 0.145 },
    timing: { ivo: 20, ivc: 50, evo: 55, evc: 15 },
    advance: [[1200, 12], [4500, 36]],
    idle: 1300, redline: 7000, limiter: 7500,
    carb: { type: 'dual', boreMm: 27, pump: false }, // Teikei Y27PV: 2 × 27 mm, secondary CV opens from ~½ throttle
    cooling: 'air', J: 0.025, mRec: 0.62, primaryTeeth: [31, 74],
    starter: 'kick', decomp: 'manual', exPorts: 2,
    pos: { outlet: [-0.22, 0.82, 0.12], outletB: null, intake: [0.40, 0.84, -0.06], engine: [0.78, 0.50, 0.0] },
    cal: { eta: 0.95, burnDeg: 50, abyp: 5.7e-6 },
    tags: { timing: 'estimated ±10° (2KF cam timing not found)', rod: 'estimated ±5 mm' },
  },
  dr650se: {
    name: 'Suzuki DR650SE', bore: 100, stroke: 82, rod: 140, cr: 9.5,
    valves: { nIn: 2, nEx: 2, dIn: 33, dEx: 28, liftIn: 8.6, liftEx: 8.0, lashIn: 0.105, lashEx: 0.195 },
    timing: { ivo: 17, ivc: 47, evo: 52, evc: 12 },
    advance: [[1500, 10], [4000, 30]],
    idle: 1500, redline: 7500, limiter: 7800,
    carb: { type: 'cv', boreMm: 40, pump: false },
    cooling: 'air-oil', J: 0.026, mRec: 0.65, primaryTeeth: [28, 61],
    starter: 'electric', decomp: 'auto', exPorts: 1,
    pos: { outlet: [-0.295, 0.845, 0.15], outletB: null, intake: [0.42, 0.84, -0.06], engine: [0.80, 0.50, 0.0] },
    cal: { eta: 0.95, burnDeg: 52, abyp: 7.0e-6 },
    tags: { timing: 'estimated ±10° (DR650 cam timing not found)', advance: 'oem-manual low point; full advance EST 30°@4000 ±5°' },
  },
};

export const BIKE_IDS = Object.keys(BIKE_ENGINES);

/**
 * Merge the engine table with live specs (SPECS[id] from src/data/specs.js) where specs has a value.
 * Specs wins for idle/limiter/redline/torque (it is the app-wide source of truth); geometry comes from the
 * table above (it is the consolidated research value).
 */
export function engineFor(id, specs) {
  const base = BIKE_ENGINES[id] || BIKE_ENGINES.xr650l;
  const e = (specs && specs.engine) || {};
  const out = JSON.parse(JSON.stringify(base));
  out.id = BIKE_ENGINES[id] ? id : 'xr650l';
  if (e.idle_rpm > 0) out.idle = e.idle_rpm;
  if (e.limiter_rpm > 0) out.limiter = e.limiter_rpm;
  if (e.redline_rpm > 0) out.redline = e.redline_rpm;
  out.torqueCurve = Array.isArray(e.torque_curve) ? e.torque_curve : null;
  out.torquePeak = e.torque_nm || null;
  out.powerHp = e.power_hp || null;
  out.powerRpm = e.power_rpm || null;
  const t = specs && specs.transmission;
  out.primaryRatio = (t && t.primary_ratio) || base.primaryTeeth[1] / base.primaryTeeth[0];
  out.ratios = (t && t.ratios) || [2.6, 1.7, 1.3, 1.05, 0.88];
  out.finalDrive = (t && t.final_drive) || { front: 15, rear: 45 };
  return out;
}
