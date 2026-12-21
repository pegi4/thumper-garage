// Pure gear + road-load math for Engine Lab (shared by the page and Node regression tests).
// Manual bikes with a drive block (Tomos APN 6 / D7) use its measured/EST vehicle numbers; older big singles keep the
// lab's 200 kg / 0.33 m fallback. Two-speed centrifugal automatics drive their own clutches and rolling road in twostroke.js.

export function isAutoEngine(engine) {
  return !!(engine && engine.drive && engine.drive.type === 'auto2');
}

export function gearRange(engine) {
  const auto = isAutoEngine(engine);
  const ratios = engine && Array.isArray(engine.ratios) ? engine.ratios : [];
  const max = auto ? 1 : Math.max(1, ratios.length);
  return {
    auto,
    max,
    label: (gear) => (auto ? (gear ? 'D' : 'N') : gear ? String(gear) : 'N'),
  };
}

export function clampGear(engine, gear) {
  const { max } = gearRange(engine);
  const g = Math.round(Number(gear) || 0);
  return g < 0 ? 0 : g > max ? max : g;
}

/**
 * Road load at the crank for one model push.
 * @param engine compiled engine config (ratios, finalDrive, primaryRatio, drive)
 * @param opts { gear, extra, w (crank rad/s), autoSpeedKmh (automatic rolling-road speed) }
 * @returns { T: crank load torque Nm, J: reflected inertia kg·m², clutch: 1, v: road speed m/s }
 */
export function computeRoadLoad(engine, { gear = 0, extra = 0, w = 0, autoSpeedKmh = 0 } = {}) {
  const e = engine;
  const g = Math.round(Number(gear) || 0);
  if (!e || g <= 0) return { T: 0, J: 0, clutch: 1, v: 0 };
  if (isAutoEngine(e)) return { T: 0, J: 0, clutch: 1, v: Math.max(0, Number(autoSpeedKmh) || 0) / 3.6 };

  const dr = e.drive && e.drive.type === 'manual' ? e.drive : null;
  const fd = e.finalDrive;
  const prim = +e.primaryRatio || 2.2;
  const fin = (typeof fd === 'number' ? fd : fd && fd.front ? fd.rear / fd.front : 0) || 3.0;
  const ratios = Array.isArray(e.ratios) && e.ratios.length ? e.ratios : [1];
  const gr = ratios[Math.min(g, ratios.length) - 1] || 1;
  const R = prim * gr * fin;
  const rw = dr && dr.rollout > 0 ? dr.rollout / (2 * Math.PI) : 0.33;
  const m = dr && dr.mass > 0 ? dr.mass : 200;
  const cdA = dr && dr.cdA > 0 ? dr.cdA : 0.62;
  const crr = dr && dr.crr > 0 ? dr.crr : 0.015;
  const eta = dr && dr.eta > 0 ? dr.eta : 1;
  const v = Math.max(0, Number(w) || 0) * rw / R;
  const grade = Math.max(-1, Math.min(1, Number(extra) || 0)) * m * 9.81 * 0.18;
  const F = crr * m * 9.81 + 0.5 * 1.2 * cdA * v * v + grade;
  return { T: F * rw / (R * eta), J: (m * rw * rw + 1.2) / (R * R), clutch: 1, v };
}
