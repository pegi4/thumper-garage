// Suzuki DR650SE — master layout. Every hard point of the model is derived here from the real
// specs (wheelbase, rake, trail, tyre sizes, bore/stroke, travel…) plus measurements taken from
// the side-view reference photo (scaled by the real wheelbase / tyre diameters).
// Units: metres. Bike frame: +X forward, +Y up, +Z rider's right. Rear axle at x = 0.
import * as THREE from 'three';
import { parseTireSize } from '../../core/primitives.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DEG = Math.PI / 180;

export function layout(specs) {
  const S = specs || {};
  const ch = S.chassis || {}, en = S.engine || {}, wh = S.wheels || {}, su = S.suspension || {}, tr = S.transmission || {};

  // ── wheels / chassis geometry ──
  const wb = (ch.wheelbase_mm ?? 1490) / 1000;
  const ft = parseTireSize(wh.front_tire ?? '90/90-21');
  const rt = parseTireSize(wh.rear_tire ?? '120/90-17');
  const Rf = ft.radius, Rr = rt.radius;
  const rakeDeg = ch.rake_deg ?? 28.5;
  const rake = rakeDeg * DEG;
  const trail = (ch.trail_mm ?? 111) / 1000;
  // trail = (Rf·sin(rake) − offset)/cos(rake)  →  fork offset (perpendicular, axle ahead of the steering axis)
  const forkOffset = Rf * Math.sin(rake) - trail * Math.cos(rake);
  const axisUp = V(-Math.sin(rake), Math.cos(rake), 0);   // steering axis, pointing up (leans back)
  const axisFwd = V(Math.cos(rake), Math.sin(rake), 0);   // steer-local +X in world
  const frontAxle = V(wb, Rf, 0);
  const rearAxle = V(0, Rr, 0);
  // steer node origin: foot of the perpendicular from the front axle onto the steering axis
  const steerOrigin = frontAxle.clone().addScaledVector(axisFwd, -forkOffset);
  const axisPt = (s) => steerOrigin.clone().addScaledVector(axisUp, s);
  // steer-local positions along the axis (distance from steerOrigin)
  // (lower clamp ≈0.88 m and bars ≈1.16 m above the ground, measured on the side-view reference)
  // top clamp top face on the axis at (1.011, 1.086) (sourced hard point, s ≈ 0.876); lower clamp ≈ 0.88 m
  // above the ground (side-view CGI); fork centre distance 185.7 mm (owner tape).
  const sBot = 0.652, sTop = 0.858, sHeadLo = 0.672, sHeadHi = 0.838, sForkTop = 0.878;
  const forkSpacing = 0.1857;
  const forkInner = (su.front?.dia_mm ?? 43) / 1000;
  const frontTravel = (su.front?.travel_mm ?? 260) / 1000;
  const rearTravel = (su.rear?.travel_mm ?? 260) / 1000;

  // world <-> steer-local
  const toSteer = (p) => { const d = V(p[0] ?? p.x, p[1] ?? p.y, p[2] ?? p.z ?? 0).sub(steerOrigin); return V(d.dot(axisFwd), d.dot(axisUp), d.z); };
  const fromSteer = (p) => steerOrigin.clone().addScaledVector(axisFwd, p[0] ?? p.x).addScaledVector(axisUp, p[1] ?? p.y).setZ(p[2] ?? p.z ?? 0);

  // ── rear suspension (link type) ──
  // hard points adopted from tools/asset-pipeline/params/dr650se/geometry.js (CGI-2027 + brochure photo, owner tapes)
  const pivot = V(0.5416, 0.4524, 0);
  const armLen = Math.hypot(pivot.x - rearAxle.x, pivot.y - rearAxle.y);
  const armAngle = Math.atan2(rearAxle.y - pivot.y, rearAxle.x - pivot.x); // ≈ π + 14.7°
  // Suzuki layout: cushion lever pivots on the frame (B), twin 113 mm cushion rods (dog-bones) tie it to lugs
  // under the swingarm (A), shock between the lever (S) and the frame cross-member under the tank rear (T):
  // 454 mm eye-to-eye at full extension (owner tape), sourced linkage hard points.
  const link = {
    A: V(0.3778, 0.3608, 0),  // cushion-rod upper eye (swingarm lugs)
    B: V(0.5217, 0.3608, 0),  // cushion lever frame pivot
    D: V(0.4739, 0.3014, 0),  // cushion-rod lower eye on the lever
    S: V(0.4234, 0.3604, 0),  // shock lower eye on the lever
    T: V(0.591, 0.7745, 0),   // shock top mount (frame cross-member)
  };

  // ── engine ──
  const bore = (en.bore_mm ?? 100) / 1000, stroke = (en.stroke_mm ?? 82) / 1000, rod = 0.136; // sourced rod length
  const tiltDeg = 4;                                              // near-vertical cylinder (CGI fin lines; sourced param 3°)
  const tilt = tiltDeg * DEG;
  // crank (sourced estimate 0.837, 0.418) nudged to (0.825, 0.415) so a 2.5–2.6-module primary + 75 mm gearbox
  // centre distance can reach the chain-derived countershaft; cylinder centre still lands on the CGI fins (x≈0.845)
  const crank = V(0.825, 0.415, 0);                              // crank centre (world) = engine group origin
  const cylAxis = V(Math.sin(tilt), Math.cos(tilt), 0);          // crank → cylinder, leaning forward
  const uPinTDC = stroke / 2 + rod;                               // wrist pin distance at TDC
  const compHeight = 0.0285;
  const uBase = 0.108;                                            // cylinder base gasket face
  const cylHeight = 0.105;
  const uDeck = uBase + cylHeight;                                // 0.213
  const uHead = uDeck + 0.0012;                                   // head gasket thickness
  const headHeight = 0.14;
  // gear-train centres (engine-local XY)
  const primaryTeeth = 28, primaryDriven = 61, primaryModule = 0.0026; // 61/28 = 2.178 (spec 2.178)
  const primaryCD = ((primaryTeeth + primaryDriven) * primaryModule) / 2;
  // countershaft (front sprocket) at the sourced hard point (0.6374, 0.400): 110-link chain, 15/42
  const ctrTarget = V(0.6374 - crank.x, 0.4 - crank.y, 0);
  const gearCD = 0.075;
  // mainshaft = apex of the crank / countershaft triangle (primary CD, gearbox CD), above the line
  const dK = ctrTarget.length(), aK = Math.atan2(ctrTarget.y, ctrTarget.x);
  const cosA = THREE.MathUtils.clamp((primaryCD * primaryCD + dK * dK - gearCD * gearCD) / (2 * primaryCD * dK), -1, 1);
  const mainAng = aK - Math.acos(cosA);
  const mainshaft = V(primaryCD * Math.cos(mainAng), primaryCD * Math.sin(mainAng), 0);
  const countershaft = ctrTarget.clone();
  const balancer = V(0.075, -0.04, 0);   // 0.085 from the crank: 34T/34T gear-driven balancer (module 2.5)
  const shiftDrum = V(-0.112, -0.058, 0);
  const z = {
    caseHalf: 0.072,       // each crankcase half depth from the centre gasket plane
    camChain: 0.064,       // cam-chain plane (right)
    primary: 0.083,        // primary gears plane (right)
    clutchBack: 0.09,      // clutch basket back face
    clutchCoverOut: 0.168,
    magCoverOut: -0.152,
    sprocket: -0.083,      // chain line (left)
  };

  // final drive
  const frontTeeth = tr.final_drive?.front ?? 15, rearTeeth = tr.final_drive?.rear ?? 42;
  const ctrWorld = crank.clone().add(countershaft);

  // ── rider triangle / misc ──
  const footpeg = V(0.489, 0.338, 0.17);
  const seatPt = V(0.492, 0.95, 0);

  return {
    wb, Rf, Rr, ft, rt, rake, rakeDeg, trail, forkOffset, axisUp, axisFwd, frontAxle, rearAxle, steerOrigin, axisPt,
    sBot, sTop, sHeadLo, sHeadHi, sForkTop, forkSpacing, forkInner, frontTravel, rearTravel, toSteer, fromSteer,
    pivot, armLen, armAngle, link,
    bore, stroke, rod, tilt, tiltDeg, crank, cylAxis, uPinTDC, compHeight, uBase, cylHeight, uDeck, uHead, headHeight,
    primaryTeeth, primaryDriven, primaryModule, primaryCD, mainshaft, countershaft, balancer, shiftDrum, gearCD, z,
    frontTeeth, rearTeeth, ctrWorld, footpeg, seatPt,
    ratios: tr.ratios ?? [2.416, 1.625, 1.238, 1.0, 0.826], primaryRatio: tr.primary_ratio ?? 2.178,
  };
}
