// Yamaha XT600 (2KF, 1987–89) — master layout. Every hard point of the model is derived here
// from the real specification (wheelbase, rake, trail, tyre sizes, bore/stroke, travel…), so the
// rest of the build only places parts relative to these points.
//
// Bike-root space: metres, +X forward, +Y up, +Z rider's right. Rear axle x = 0, ground y = 0.
// Engine space: origin on the crank axis, axes parallel to bike root (engine group is untransformed).
import * as THREE from 'three';
import { parseTireSize } from '../../core/primitives.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const DEG = Math.PI / 180;

export function computeLayout(specs) {
  const ch = specs.chassis, en = specs.engine, wh = specs.wheels, tr = specs.transmission;
  const clean = (s) => String(s).replace(/\(.*?\)/g, '').trim().split(/\s+/)[0];
  const tF = parseTireSize(clean(wh.front_tire)); // 3.00-21
  const tR = parseTireSize(clean(wh.rear_tire)); // 4.60-18
  const wb = ch.wheelbase_mm / 1000; // 1.440
  const rF = tF.radius, rR = tR.radius;
  // Hard points adopted from the sourced parameter set tools/asset-pipeline/params/xt600/geometry.js
  // (caster 27°15' OEM; pivot / crank / cylinder tilt traced from the 1988 UK brochure side photo).
  const rake = 27.25 * DEG;
  const trail = ch.trail_mm / 1000; // 109 mm
  const frontAxle = V(wb, rF), rearAxle = V(0, rR);

  // ── Steering axis: hits the ground `trail` ahead of the front contact patch ──
  const axisDir = V(-Math.sin(rake), Math.cos(rake)); // up the steering axis
  const axisPerp = V(Math.cos(rake), Math.sin(rake)); // perpendicular, forward
  const groundPt = V(wb + trail, 0);
  const forkOffset = rF * Math.sin(rake) - trail * Math.cos(rake); // ≈ 64.7 mm (triple-clamp offset)
  const onAxisAtY = (y) => groundPt.clone().addScaledVector(axisDir, y / axisDir.y);
  const headBottom = onAxisAtY(0.90), headTop = onAxisAtY(1.07);
  const headLen = headBottom.distanceTo(headTop);

  // ── Fork (in steer-local space; origin = head-tube bottom on the axis, +Y up the axis) ──
  const toSteer = (p) => { const d = p.clone().sub(headBottom); return V(d.dot(axisPerp), d.dot(axisDir), p.z); };
  const axleSteer = toSteer(frontAxle); // ≈ (0.065, −0.65)
  const fork = {
    offset: forkOffset,
    spacing: 0.195, // fork-tube centre distance (41 mm tubes)
    innerDia: (specs.suspension.front.dia_mm || 41) / 1000,
    outerDia: 0.054,
    bottomClampY: -0.032,
    topClampY: headLen + 0.022,
    travel: specs.suspension.front.travel_mm / 1000,
  };
  fork.length = fork.topClampY + 0.032 - axleSteer.y; // axle → top of tube
  fork.sliderLength = 0.33;

  // ── Swingarm & rear suspension (Monocross with rising-rate linkage) ──
  const pivot = V(0.52, 0.445);
  const armLen = pivot.distanceTo(rearAxle);

  // ── Engine: crank centre, cylinder axis 10° forward ──
  const crank = V(0.726, 0.453);
  const tilt = 16 * DEG; // brochure trace (fins ~level with a 16° forward-tilted barrel)
  const cylAxis = V(Math.sin(tilt), Math.cos(tilt)); // engine-space unit vector
  const bore = en.bore_mm / 1000, stroke = en.stroke_mm / 1000, rod = en.conrod_mm / 1000;
  const compHeight = 0.031;
  const pinTDC = stroke / 2 + rod; // wrist-pin distance from crank at TDC
  const deckDist = pinTDC + compHeight + 0.0012; // gasket face distance from crank along the axis
  const cylHeight = 0.122;
  const cylBaseDist = deckDist - cylHeight;
  const along = (d, perp = 0) => V(cylAxis.x * d + cylAxis.y * perp, cylAxis.y * d - cylAxis.x * perp); // engine-space point
  // gearbox shafts (engine space). Primary 71/34 = 2.088, module 2.5 → centre distance 0.13125
  const primaryTeeth = [34, 71];
  const primaryC = (0.0025 * (primaryTeeth[0] + primaryTeeth[1])) / 2;
  const gearSum = 67, gearModule = 0.0025;
  const gbC = (gearModule * gearSum) / 2;
  // countershaft (sprocket) from the parameter set, mainshaft = upper intersection of the primary and
  // gearbox centre-distance circles
  const countershaft = V(0.5867 - 0.726, 0.42 - 0.453);
  const mainshaft = (() => {
    const d = countershaft.length(), a = (primaryC * primaryC - gbC * gbC + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, primaryC * primaryC - a * a));
    const ux = countershaft.x / d, uy = countershaft.y / d;
    const mx = ux * a, my = uy * a;
    const c1 = V(mx - uy * h, my + ux * h), c2 = V(mx + uy * h, my - ux * h);
    return c1.y > c2.y ? c1 : c2;
  })();
  const csWorld = crank.clone().add(countershaft);

  // ── Valve timing (crank degrees in the BikeModel convention: 0 = FIRING TDC, 0..720 per cycle) ──
  // XT600 (approx.): IVO 32° BTDC, IVC 62° ABDC, EVO 62° BBDC, EVC 32° ATDC. The intake stroke runs
  // 360→540, so IVO = 360−32, IVC = 540+62; the exhaust stroke runs 540→720 (=180 of the next
  // revolution counted from the power stroke), so EVO = 180−62, EVC = 360+32. Both valves are shut
  // at 0° (top of compression) — matching EngineSim/audio where φ = 0 is the firing TDC.
  const timing = { ivo: 360 - 32, ivc: 540 + 62, evo: 180 - 62, evc: 360 + 32 };

  // ── Final drive ──
  const fd = tr.final_drive || { front: 15, rear: 45 };
  const chainZ = -0.085;

  const L = {
    wb, rF, rR, tireF: clean(wh.front_tire), tireR: clean(wh.rear_tire), tF, tR,
    frontAxle, rearAxle, rake, trail, axisDir, axisPerp, groundPt, headBottom, headTop, headLen, onAxisAtY, toSteer, axleSteer, fork,
    pivot, armLen,
    crank, cylAxis, tilt, bore, stroke, rod, compHeight, pinTDC, deckDist, cylHeight, cylBaseDist, along,
    primaryTeeth, mainshaft, countershaft, csWorld, gearSum, gearModule,
    fd, chainZ, timing,
    // rider / controls
    footpeg: V(0.56, 0.38, 0.2),
    seatH: (ch.seat_height_mm || 885) / 1000,
    seatPoint: V(0.565, 0.905, 0),
    grip: V(0.95, 1.17, 0.36),
    headlight: V(1.215, 0.975, 0),
    tailLight: V(-0.30, 0.93, 0),
    exhaustOutlet: V(-0.31, 0.818, 0.098), // fallback; fuel.js sets K.exhaustOutlet from the silencer axis
    // suspension linkage hard points (root space, rest pose)
    link: {
      rockerPivot: V(0.381, 0.36), // on the swingarm underside
      rockerShock: V(0.439, 0.391), // shock lower eye on the rocker
      rockerDog: V(0.401, 0.301), // dog-bone eye on the rocker
      frameDog: V(0.527, 0.332), // dog-bone anchor on the frame (below the pivot)
      shockTop: V(0.50, 0.70), // upper shock eye (parameter set 0.502 / 0.692)
    },
  };
  return L;
}
