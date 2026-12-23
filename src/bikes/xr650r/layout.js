// Honda XR650R — hard points (bike space, metres; +X fwd, +Y up, +Z right, rear axle at x = 0).
// Everything dimensional is derived from SPECS.xr650r where a real number exists; the rest are
// measured-from-photo estimates for the RE01 chassis.
import * as THREE from 'three';
import { parseTireSize } from '../../core/primitives.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const D2R = Math.PI / 180;

export function makeLayout(S) {
  const ch = S?.chassis ?? {};
  const en = S?.engine ?? {};
  const sus = S?.suspension ?? {};
  const wh = S?.wheels ?? {};
  const safeTire = (s, d) => { try { return parseTireSize(s); } catch { return parseTireSize(d); } };
  const tF = safeTire(wh.front_tire ?? '80/100-21', '80/100-21');
  const tR = safeTire(wh.rear_tire ?? '110/100-18', '110/100-18');
  const WB = (ch.wheelbase_mm ?? 1485) / 1000;
  const rakeDeg = ch.rake_deg ?? 27.5;
  const rake = rakeDeg * D2R;
  const trail = (ch.trail_mm ?? 108) / 1000;
  const rF = tF.radius, rR = tR.radius;
  const sinR = Math.sin(rake), cosR = Math.cos(rake);
  // perpendicular offset of the front axle ahead of the steering axis that gives the real trail
  const forkOffset = rF * sinR - trail * cosR;
  const frontAxle = V(WB, rF), rearAxle = V(0, rR);
  // steering axis: foot of the perpendicular from the axle, direction up-and-back
  const axisBase = V(WB - forkOffset * cosR, rF - forkOffset * sinR);
  const axisDir = V(-sinR, cosR);
  const onAxisY = (y) => { const t = (y - axisBase.y) / cosR; return axisBase.clone().addScaledVector(axisDir, t); };
  // Review pass: head raised (0.89/1.07 → 0.935/1.09). With the old head the lower clamp sat only 0.25 m
  // (along the fork) above the 21" tyre, LESS than the 285 mm fork travel — the tyre bottomed into the clamp,
  // fender, downtube and radiators, and the fender sat visibly too close to the tyre. Now the lower-clamp
  // gap is ≈ 0.30 m (tyre just kisses the fender at full bottom-out, like the real bike).
  // Bike pass 2: both calibrated side photos put the upper clamp at y 1.10 and the grip ends at (0.93, 1.185) (OM 2007
  // drawing: 0.915, 1.177), so the head tube ends 35 mm lower. The lower clamp, and with it the tyre gap, is unchanged.
  const headBottom = onAxisY(0.935), headTop = onAxisY(1.055);
  const headLen = headBottom.distanceTo(headTop);
  const clampOffset = 0.040;              // triple-clamp offset (leg axis ahead of steering axis)
  const axleOffset = forkOffset - clampOffset; // leading-axle offset of the KYB lower leg
  const forkSpacing = 0.21;

  const bore = (en.bore_mm ?? 100) / 1000;
  const stroke = (en.stroke_mm ?? 82.6) / 1000;
  const rod = (en.conrod_mm ?? 140) / 1000;
  const tilt = (en.cylinder_tilt_deg ?? 13) * D2R;

  const L = {
    WB, rake, rakeDeg, trail, rF, rR, tireF: tF, tireR: tR, frontAxle, rearAxle, forkOffset, clampOffset, axleOffset, forkSpacing,
    axisBase, axisDir, onAxisY, headBottom, headTop, headLen,
    frontTravel: (sus.front?.travel_mm ?? 285) / 1000,
    rearTravel: (sus.rear?.travel_mm ?? 307) / 1000,
    seatH: (ch.seat_height_mm ?? 939) / 1000,
    pegH: (ch.footpeg_height_mm ?? 411) / 1000,
    // ── engine ──
    bore, stroke, rod, tilt,
    crank: V(0.775, 0.46, 0),           // crank centre (engine-group origin)
    // engine-local (relative to crank) shaft centres
    mainshaft: V(-0.085, 0.055, 0),
    countershaft: V(-0.14, 0.004, 0),
    balancer: V(0.104, -0.062, 0),
    kickshaft: V(-0.118, -0.066, 0),
    shiftDrum: V(-0.098, -0.046, 0),
    oilPump: V(0.03, -0.098, 0),
    waterPump: V(0.075, -0.085, 0),
    cylBase: 0.098,                     // cylinder base along the cylinder axis
    deck: (stroke / 2 + rod + 0.031),  // pin@TDC + compression height + squish
    // ── rear suspension ──
    // pivot from the OM 2007 line drawings + studio photo (≈0.512–0.52, 0.46–0.48); swingarm ≈ 0.53 m.
    // Pro-Link points solved (random search) for: shock 0.43 m eye-to-eye, 125 mm stroke over 307 mm
    // wheel travel, ≈1.5 rising-rate progression, lower/upper eyes near the drawing positions.
    // Review pass: whole linkage re-solved ≈ 25 mm further forward (same shock-length curve within 0.2 mm
    // rms: 430.8 → 307.2 mm over the travel) so the dog-bone ends no longer sink into the rear tyre.
    pivot: V(0.517, 0.47, 0),
    linkA: V(0.382, 0.399, 0),          // shock-arm pivot on the swingarm
    linkB: V(0.357, 0.331, 0),          // shock-arm ↔ connecting rods
    linkC: V(0.435, 0.371, 0),          // shock lower eye
    linkF: V(0.509, 0.322, 0),          // connecting rods ↔ frame
    shockTop: V(0.504, 0.796, 0),
    // ── rider points ──
    peg: V(0.565, (ch.footpeg_height_mm ?? 411) / 1000, 0.165),
    // chain line
    chainZ: -0.083,
    sprocketF: 14, sprocketR: 48,
  };
  return L;
}
