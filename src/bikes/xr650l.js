// Honda XR650L (1993–present) — detailed 1:1 model.
// Coordinates: metres, +X forward, +Y up, +Z rider's right, rear axle at x = 0, chain on the LEFT.
// Build modules: xr650l/engine.js (RFVC engine + gearbox), xr650l/chassis.js (frame, fork, swingarm, Pro-Link,
// wheels, brakes, foot controls), xr650l/body.js (bodywork, fuel/intake, exhaust, oil plumbing, electrics, cockpit).
import * as THREE from 'three';
import { BikeModel } from '../core/bike-model.js';
import { M, paint, powder } from '../core/materials.js';
import { parseTireSize, chain, bolt } from '../core/primitives.js';
import { SPECS } from '../data/specs.js';
import { V, DEG, clamp } from './xr650l/util.js';
import { buildEngine } from './xr650l/engine.js';
import { buildFrame, buildFront, buildRear, buildWheels, buildBrakes, buildFootControls } from './xr650l/chassis.js';
import { buildBody, buildFuelExhaust, buildElectrics, buildCockpit } from './xr650l/body.js';
import { buildSlots } from './xr650l/slots.js';
import { applyOemNumbers } from './xr650l/oem.js';

const isWhite = (hex) => {
  const c = new THREE.Color(hex);
  return c.r > 0.8 && c.g > 0.8 && c.b > 0.8;
};

/** Colour scheme → per-panel colours + decal style. */
function schemeFor(specs, colorIndex) {
  const list = specs.colors ?? [];
  const idx = clamp(colorIndex | 0, 0, Math.max(0, list.length - 1));
  const c = list[idx] ?? { primary: '#f1f1ee', secondary: '#c8102e', accent: '#141414', frame: '#a9adb1', rims: '#1b1b1b', seat: '#141414' };
  const white = isWhite(c.primary);
  const kind = !white ? 'red' : (['white24', 'white23', 'whiteRef'][idx] ?? 'whiteRef');
  const body = c.panels ?? (white ? c.primary : '#f1f1ee');
  return {
    kind, name: c.name, primary: c.primary, secondary: c.secondary, accent: c.accent,
    tank: c.primary, shroud: c.primary, panels: body, fenderF: c.primary, fenderR: white ? c.primary : body,
    cowl: c.primary, seat: c.seat ?? '#141414', frame: c.frame ?? '#a9adb1', rims: c.rims ?? '#1b1b1b',
    accessories: !!c.accessories,
  };
}

function build({ specs, colorIndex = 0 } = {}) {
  specs = specs ?? SPECS.xr650l;
  const model = new BikeModel({ id: 'xr650l', name: specs.name ?? 'Honda XR650L' });
  const scheme = schemeFor(specs, colorIndex);

  // ── key dimensions ─────────────────────────────────────────────────────────
  const ch = specs.chassis;
  const wb = ch.wheelbase_mm / 1000;
  // static (unladen) tyre radii from the sourced parameter set (tools/asset-pipeline/params/xr650l/geometry.js)
  const rF = 0.344;
  const rR = 0.332;
  void parseTireSize;
  const rakeDeg = ch.rake_deg, rake = rakeDeg * DEG, trail = ch.trail_mm / 1000;
  const frontAxle = V(wb, rF, 0), rearAxle = V(0, rR, 0);
  // steering axis: meets the ground `trail` ahead of the tyre contact patch
  const dAx = V(-Math.sin(rake), Math.cos(rake), 0);
  const ground = V(wb + trail, 0, 0);
  const base = ground.clone().addScaledVector(dAx, 0.314 / Math.cos(rake));
  const axisPt = (t) => base.clone().addScaledVector(dAx, t);
  const steerO = axisPt(0.70); // bottom-yoke centre on the steering axis
  const toSteer = (p) => { const d = p.clone().sub(steerO); return V(d.x * Math.cos(rake) + d.y * Math.sin(rake), -d.x * Math.sin(rake) + d.y * Math.cos(rake), p.z); };
  const frontAxleL = toSteer(frontAxle);

  const frameMat = paint(scheme.frame, { metallic: true, roughness: 0.38 });
  const rimMat = isWhite(scheme.rims) || new THREE.Color(scheme.rims).r > 0.5 ? paint(scheme.rims, { metallic: true, roughness: 0.3 }) : powder(scheme.rims, { roughness: 0.45 });

  const K = {
    toSteer, model, specs, scheme, frameMat, rimMat,
    wb, rF, rR, rake, rakeDeg, trailMm: ch.trail_mm, axisPt, steerO, frontAxleL,
    axleLead: 0.02, forkSpacing: 0.21, forkLen: 0.93, sliderLen: 0.29, // slider top and boot from the calibrated 2024 photo (estimate)
    clampGap: 0.2,
    tilt: specs.engine.cylinder_tilt_deg * DEG, bore: specs.engine.bore_mm / 1000, stroke: specs.engine.stroke_mm / 1000,
    rod: (specs.engine.conrod_mm ?? 140) / 1000,
    // Hard points from the Honda owner's-manual right-side illustration (research/xr650l/MODELING-SHEET.md §3):
    // crank ≈ (0.70, 0.48) ±0.04, clutch dome centre ≈ (0.62, 0.53), swingarm pivot (0.486, 0.500), footpeg
    // (0.503, 0.415). The crank x puts the countershaft 630 mm from the rear axle: 110-link 520 chain, 15/45 T.
    crank: V(0.7355, 0.485, 0),
    pivot: V(0.486, 0.5, 0), rearAxle,
    chainZ: -0.083, frontTeeth: specs.transmission.final_drive.front, rearTeeth: specs.transmission.final_drive.rear,
    // Pro-Link: rocker A (on the swingarm), shock eye C and rod eye B on the rocker, rod frame eye F, shock top.
    // shock eyes from the sourced parameter set: lower (0.384, 0.415); upper (0.543, 0.748) moved 4 cm back/up to
    // (0.50, 0.76) — inside its ±0.04 tolerance — so the reservoir clears the carburettor; eye-to-eye 0.364 (OEM ≈0.369).
    linkA: V(0.3335, 0.4161, 0), linkC: V(0.384, 0.415, 0), linkB: V(0.368, 0.3627, 0), linkF: V(0.491, 0.3853, 0), shockTop: V(0.5, 0.76, 0),
    peg: V(0.503, 0.398, 0), standPivot: V(0.47, 0.375, 0), pedalPivot: V(0.488, 0.372, 0), rearMC: V(0.452, 0.39, 0.146),
  };
  K.part = (id, name, group, object, o = {}) => model.addPart({
    id, name, group, object, parent: o.parent, explode: o.ex ?? [0, 0, 0], explodeDelay: o.d ?? 0,
    info: { desc: o.desc ?? '', material: o.mat ?? '', massKg: o.kg ?? null, spec: o.spec ?? '' },
  });

  // ── assemblies (order matters: later modules use points exported by earlier ones) ──
  buildEngine(K);
  buildFrame(K);
  buildFront(K);
  buildRear(K);
  buildWheels(K);
  buildCockpit(K);
  buildBrakes(K);
  buildFootControls(K);
  buildFuelExhaust(K);
  buildElectrics(K);
  buildBody(K);
  buildDriveAndHardware(K);

  // ── engine kinematics (engine group local: crank centre = origin) ──
  const ep = model.engineParams;
  ep.crankCenter.set(0, 0, 0);
  ep.cylinderAxis.set(Math.sin(K.tilt), Math.cos(K.tilt), 0);
  ep.stroke = K.stroke; ep.rodLength = K.rod;
  ep.valveLiftIn = specs.engine.valve_lift_in_mm / 1000; ep.valveLiftEx = specs.engine.valve_lift_ex_mm / 1000;
  ep.ivo = -10; ep.ivc = 220; ep.evo = 500; ep.evc = 730;

  // ── geometry for simulator / camera / UI ──
  const g = model.geometry;
  g.wheelbase = wb; g.frontWheelRadius = rF; g.rearWheelRadius = rR;
  g.frontAxle.copy(frontAxle); g.rearAxle.copy(rearAxle); g.swingarmPivot.copy(K.pivot);
  g.rakeDeg = rakeDeg; g.trail = trail;
  g.frontTravel = specs.suspension.front.travel_mm / 1000 * 0.85;
  g.rearTravel = specs.suspension.rear.travel_mm / 1000 * 0.85;
  g.seat.set(0.5, 0.945, 0);
  g.footpeg.set(K.peg.x, K.peg.y + 0.017, 0.17);
  g.grip.copy(K.gripRightW);
  g.headlight.copy(K.headlightW);
  g.tailLight.copy(K.tailLightW ?? V(-0.36, 0.98, 0));
  g.exhaustOutlet.copy(K.exhaustOutletW);
  g.massKg = ch.wet_weight_kg ?? 157;
  g.comHeight = 0.63;

  model.rig.extra = {
    shock: K.shock.node, proLinkArm: K.rocker, proLinkRod: K.rodN, brakePedal: K.brakePedalNode, sidestand: K.sidestandNode,
    chain: K.driveChain, speedo: K.speedo,
  };
  model.rig.throttleGrip = K.throttleGrip;
  model.rig.clutchBasket = K.basket;
  model.rig.balancer = K.balancer;

  model.onPose = makeOnPose(K);
  // configurator slot contract (exhaust / rims / tyres / accessories) + OEM part numbers in the part info
  model.slots = buildSlots(K);
  model.finalize();
  applyOemNumbers(model);
  return model;
}

// ── final drive chain + fasteners ────────────────────────────────────────────
function buildDriveAndHardware(K) {
  const { part, model } = K;
  const ch = chain({ pitch: 0.015875, frontCenter: [K.ctrC.x, K.ctrC.y], frontTeeth: K.frontTeeth, rearCenter: [K.rearAxle.x, K.rearAxle.y], rearTeeth: K.rearTeeth, side: K.chainZ });
  K.driveChain = ch;
  part('drive_chain', `Drive chain #520 (${ch.userData.links} links)`, 'drivetrain', ch, { ex: [-0.2, -0.12, -0.62], d: 0.15, mat: 'O-ring sealed steel roller chain', kg: 1.9, desc: 'Final drive chain from the countershaft sprocket to the rear sprocket on the left side.', spec: `520 O-ring, ${K.frontTeeth}/${K.rearTeeth}` });
  // fasteners: through-bolts at the engine hangers, shock & linkage pivots, subframe
  const cf = K.crankPoints.caseFront, cr = K.crankPoints.rearMount;
  const bolts = [
    ['engine_bolt_front_upper', 'Front engine hanger bolt (upper)', [cf.x - 0.01, cf.y + 0.01], 0.01, 0.18, 0.09],
    ['engine_bolt_front_lower', 'Front engine hanger bolt (lower)', [cf.x, cf.y - 0.05], 0.01, 0.18, 0.09],
    ['engine_bolt_head', 'Head-steady through-bolt', [K.headMount.x, K.headMount.y], 0.01, 0.21, 0.105],
    ['engine_bolt_rear_upper', 'Rear engine through-bolt', [cr.x, cr.y], 0.01, 0.26, 0.13],
    ['shock_upper_bolt', 'Shock upper mounting bolt', [K.shockTop.x, K.shockTop.y], 0.01, 0.06, 0.03],
    ['link_frame_bolt', 'Pro-Link rod-to-frame bolt', [K.linkF.x, K.linkF.y], 0.012, 0.075, 0.037],
    ['subframe_bolts_upper', 'Subframe upper mounting bolts', [0.615, 0.874], 0.008, 0.13, 0.065],
    ['subframe_bolts_lower', 'Subframe lower mounting bolts', [0.47, 0.55], 0.008, 0.24, 0.124],
  ];
  for (const [id, name, [x, y], d, len, zH] of bolts) {
    const b = bolt({ d, len, head: 'flange' });
    b.position.set(x, y, zH + 0.004);
    part(id, name, 'hardware', b, { ex: [0, 0, 0.5 + zH], d: 0.3, mat: 'Zinc-plated steel, 8.8 grade', kg: d * d * len * 7850 * 1.3 + 0.01, desc: 'Through-bolt with flange nut.', spec: `M${Math.round(d * 1000)}` });
  }
  // oil drain bolt (frame downtube bottom) — lubrication
  const db = bolt({ d: 0.012, len: 0.015, head: 'hex' });
  db.rotation.x = Math.PI / 2; db.position.set(0.935, 0.488, 0);
  part('oil_drain_bolt', 'Frame oil-tank drain bolt', 'cooling', db, { ex: [0.2, -0.3, 0], d: 0.3, mat: 'Steel, aluminium crush washer', kg: 0.02, desc: 'Drains the frame-downtube oil reservoir (the engine has a separate crankcase drain).', spec: 'M12' });
}

// ── animation ────────────────────────────────────────────────────────────────
function makeOnPose(K) {
  const piv = K.pivot;
  const A0 = K.linkA.clone().sub(piv); // swingarm-local rocker pivot
  const B0 = K.linkB.clone().sub(K.linkA), C0 = K.linkC.clone().sub(K.linkA);
  const rB = B0.length(), angB0 = Math.atan2(B0.y, B0.x);
  const F = K.linkF, S = K.shockTop, L = K.rodLen;
  const rot = (v, a) => V(v.x * Math.cos(a) - v.y * Math.sin(a), v.x * Math.sin(a) + v.y * Math.cos(a), 0);
  const rearRel = K.rearAxle.clone().sub(piv);
  const gaiterH = 0.3;
  let lastWheel = null, lastT = 0, speedSm = 0;
  const camRpr = K.camChain.userData.rearPitchRadius;
  const rearRpr = K.driveChain.userData.rearPitchRadius;

  return (s, model) => {
    const rig = model.rig;
    const th = s.crankAngle;
    // ── Pro-Link: solve the four-bar for the current swingarm angle ──
    const dA = rig.swingarm.rotation.z;
    const Aw = piv.clone().add(rot(A0, dA));
    const w = F.clone().sub(Aw);
    const wl = w.length();
    const k = (rB * rB + wl * wl - L * L) / 2;
    const cs = clamp(k / (rB * wl), -1, 1);
    const om = Math.atan2(w.y, w.x);
    const b1 = om + Math.acos(cs), b2 = om - Math.acos(cs);
    const ref = angB0 + dA;
    const dn = (a) => Math.abs(Math.atan2(Math.sin(a - ref), Math.cos(a - ref)));
    const beta = dn(b1) < dn(b2) ? b1 : b2;
    const phi = beta - dA - angB0;
    K.rocker.rotation.z = phi;
    const Bw = Aw.clone().add(rot(B0, dA + phi));
    const Cw = Aw.clone().add(rot(C0, dA + phi));
    K.rodN.rotation.z = Math.atan2(Bw.y - F.y, Bw.x - F.x);
    const sn = K.shock.node;
    sn.position.set(Cw.x, Cw.y, sn.position.z);
    sn.rotation.z = Math.atan2(S.y - Cw.y, S.x - Cw.x) - Math.PI / 2;
    K.shock.sh.setLength(S.distanceTo(Cw));

    // ── drive chain follows the swingarm; runs with the rear wheel ──
    const ra = piv.clone().add(rot(rearRel, dA));
    K.driveChain.update(-s.rearWheelAngle * rearRpr, { rearCenter: [ra.x, ra.y] });
    K.ctrNode.rotation.z = s.rearWheelAngle * K.rearTeeth / K.frontTeeth;
    // ── primary / clutch / gearbox / balancer / cam chain ──
    const prim = th * 33 / 67;
    K.basket.rotation.z = prim;
    K.mainNode.rotation.z = prim;
    K.balancer.rotation.z = th;
    K.camChain.update(th * camRpr);
    K.drumNode.rotation.z = -(s.gear | 0) * (Math.PI / 3);
    // valve springs & rockers follow the valves
    for (const vs of K.valveSprings) {
      const lift = vs.valve.userData.base ? vs.valve.position.distanceTo(vs.valve.userData.base) : 0;
      vs.spring.scale.y = (vs.len - lift) / vs.len;
    }
    for (const r of K.rockers) {
      const lift = r.valve.userData.base ? r.valve.position.distanceTo(r.valve.userData.base) : 0;
      r.node.quaternion.copy(r.node.userData.baseQ).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -lift / r.b));
    }
    // ── fork gaiters compress with the fork ──
    for (const gm of K.gaiters) gm.scale.y = Math.max(0.25, (gaiterH - s.frontTravel) / gaiterH);
    // ── controls ──
    if (K.throttleGrip) K.throttleGrip.quaternion.copy(K.throttleGrip.userData.baseQ).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -1.3 * s.throttle));
    if (K.carbPulley) K.carbPulley.rotation.z = 1.4 * s.throttle;
    if (K.brakeBlade) K.brakeBlade.rotation.y = -0.32 * s.frontBrake;
    if (K.clutchBlade) K.clutchBlade.rotation.y = 0.36 * s.clutch;
    K.brakePedalNode.rotation.z = 0.08 - 0.28 * s.rearBrake;
    const sd = clamp(s.sidestand, 0, 1);
    K.sidestandNode.rotation.set(0.22 * sd, 0, -1.4 + 1.62 * sd);
    // ── speedometer from wheel rotation rate ──
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    if (lastWheel != null && now > lastT) {
      const dt = now - lastT;
      if (dt < 0.5) {
        const v = Math.abs(s.frontWheelAngle - lastWheel) / dt * K.rF; // m/s
        speedSm += (v - speedSm) * Math.min(1, dt * 4);
      } else speedSm = 0;
    }
    lastWheel = s.frontWheelAngle; lastT = now;
    K.speedo.setValue((speedSm * 2.23694) / K.speedoMax);
  };
}

export default { id: 'xr650l', build };
