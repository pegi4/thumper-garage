// ─────────────────────────────────────────────────────────────────────────────
// Yamaha XT600 (type 2KF, 1987–89) — detailed, dimensionally faithful model.
// White/red "Ténéré-look" trail bike: red frame, white tank with big red XT, red seat, gold rims,
// small headlight fairing, aluminium swingarm with Monocross linkage, kick-start-only SOHC 4-valve single.
//
// Modules (src/bikes/xt600/):
//   layout.js   — all hard points derived from SPECS (wheelbase, rake, trail, tyres, bore/stroke, rod…)
//   kit.js      — palette from specs.colors[colorIndex], part registration helper
//   surf.js     — smooth lofted / swept-shell / Coons-panel surface helpers for the bodywork
//   frame.js    — red steel diamond frame + bolt-on lower cradle, seat rails, gussets, welds
//   engine.js   — engine & gearbox incl. every animated internal (crank, rod, piston, cam, rockers, valves…)
//   chassis.js  — steering, fork, wheels, brakes, swingarm, Monocross linkage, chain
//   fuel.js     — carburettor, airbox, exhaust, oil plumbing
//   body.js     — bodywork with decals, lighting, electrics
//   controls.js — bars, levers, instruments, pedals, kick-start, stands, cables
//   slots.js    — configurator slots: exhaust fitting line, rim finishes, tyres, handguards / bash plate / sub-carrier
//   oem.js      — OEM part numbers (catalogue 2KF-EUR87) written into each part's info
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BikeModel } from '../core/bike-model.js';
import { SPECS } from '../data/specs.js';
import { computeLayout } from './xt600/layout.js';
import { makePalette, makeAdder, V3 } from './xt600/kit.js';
import { buildFrame } from './xt600/frame.js';
import { buildEngine } from './xt600/engine.js';
import { buildChassis } from './xt600/chassis.js';
import { buildFuelExhaust } from './xt600/fuel.js';
import { buildBody } from './xt600/body.js';
import { buildControls } from './xt600/controls.js';
import { createSlots } from './xt600/slots.js';
import { applyOemInfo } from './xt600/oem.js';

function build({ specs = null, colorIndex = 0 } = {}) {
  specs = specs || SPECS.xt600;
  const model = new BikeModel({ id: 'xt600', name: specs.name || 'Yamaha XT600' });
  const L = computeLayout(specs);
  const pal = makePalette(specs, colorIndex);
  const K = { model, specs, L, pal, add: makeAdder(model), engineExplode: [0.0, -0.16, 0] };

  // geometry block first (pose() uses it)
  const g = model.geometry;
  g.wheelbase = L.wb;
  g.frontWheelRadius = L.rF; g.rearWheelRadius = L.rR;
  g.frontAxle.copy(L.frontAxle); g.rearAxle.copy(L.rearAxle);
  g.swingarmPivot.copy(L.pivot);
  g.rakeDeg = (L.rake * 180) / Math.PI; g.trail = L.trail;
  g.frontTravel = specs.suspension.front.travel_mm / 1000;
  g.rearTravel = specs.suspension.rear.travel_mm / 1000;
  g.seat.copy(L.seatPoint);
  g.footpeg.copy(L.footpeg);
  g.headlight.copy(L.headlight);
  g.tailLight.copy(L.tailLight);
  g.massKg = specs.chassis.wet_weight_kg || 154;
  g.comHeight = 0.6;

  buildFrame(K);
  K.engineParts = buildEngine(K);
  const ch = buildChassis(K);
  const fx = buildFuelExhaust(K);
  K.carbC = fx.carbC;
  buildBody(K);
  const ctl = buildControls(K);

  // grip & exhaust points in root space
  model.root.updateMatrixWorld(true);
  const gp = ctl.throttleGrip.localToWorld(V3(0, 0, 0.12));
  g.grip.copy(model.root.worldToLocal(gp));
  g.exhaustOutlet.copy(K.exhaustOutlet || L.exhaustOutlet);

  // ── engine kinematics (engine space: origin on the crank axis) ──
  const e = model.engineParams;
  e.crankCenter.set(0, 0, 0);
  e.cylinderAxis.set(L.cylAxis.x, L.cylAxis.y, 0).normalize();
  e.stroke = L.stroke;
  e.rodLength = L.rod;
  e.valveLiftIn = (specs.engine.valve_lift_in_mm || 8.4) / 1000;
  e.valveLiftEx = (specs.engine.valve_lift_ex_mm || 8.2) / 1000;
  // XT600 cam timing (approx.): IVO 32° BTDC, IVC 62° ABDC, EVO 62° BBDC, EVC 32° ATDC — expressed
  // with 0° = firing TDC (both valves closed), see layout.js
  Object.assign(e, L.timing);
  model.engineParams = e;

  // throttle / clutch / decompressor cables are built in root space from the bar at straight-ahead; let
  // their bar end swing with the bars (otherwise the ends float off the levers at any steering angle)
  K.steerFollow = makeSteerFollower(model, ctl.steerCables || [], L);
  model.onPose = makeOnPose(K, ch, ctl);
  model.finalize();
  // configurator slot contract (ARCHITECTURE.md "Configurator & slots") + OEM part numbers in the part info
  model.slots = createSlots(K, ctl);
  applyOemInfo(model, colorIndex);
  return model;
}

/**
 * Bend root-space cables so the part near the handlebar rotates with the steering about the steering axis.
 * Each vertex gets a weight from its arc length along the cable from the bar end (1 at the bar, easing to
 * 0 by ~0.42 m, i.e. past the head stock) and is rotated by steer·w — the run bows smoothly like a real
 * cable instead of detaching. Geometry is updated only when the steering angle changes.
 */
function makeSteerFollower(model, objs, L) {
  const root = model.root;
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const axis = new THREE.Vector3(L.axisDir.x, L.axisDir.y, 0).normalize();
  const c = L.headBottom.clone();
  const items = [];
  const v = new THREE.Vector3();
  const sstep = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const obj of objs) {
    const path = obj?.userData?.path;
    if (!path || path.length < 2) continue;
    const objRel = invRoot.clone().multiply(obj.matrixWorld);
    const P = path.map((p) => p.clone().applyMatrix4(objRel));
    const arc = [0];
    for (let i = 1; i < P.length; i++) arc.push(arc[i - 1] + P[i].distanceTo(P[i - 1]));
    obj.traverse((m) => {
      if (!m.isMesh || !m.geometry?.attributes?.position) return;
      m.geometry = m.geometry.clone();
      const rel = invRoot.clone().multiply(m.matrixWorld), inv = rel.clone().invert();
      const pos = m.geometry.attributes.position;
      const rootPos = new Float32Array(pos.count * 3), w = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(rel);
        rootPos[i * 3] = v.x; rootPos[i * 3 + 1] = v.y; rootPos[i * 3 + 2] = v.z;
        let best = Infinity, k = 0;
        for (let j = 0; j < P.length; j++) { const d = P[j].distanceToSquared(v); if (d < best) { best = d; k = j; } }
        w[i] = 1 - sstep(arc[k], 0.12, 0.42);
      }
      items.push({ m, pos, rootPos, w, inv });
    });
  }
  let last = 0;
  return (steer = 0) => {
    if (Math.abs(steer - last) < 1e-5) return;
    last = steer;
    for (const it of items) {
      const { pos, rootPos, w, inv } = it;
      for (let i = 0; i < pos.count; i++) {
        v.set(rootPos[i * 3], rootPos[i * 3 + 1], rootPos[i * 3 + 2]);
        if (w[i] > 0) v.sub(c).applyAxisAngle(axis, steer * w[i]).add(c);
        v.applyMatrix4(inv);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      it.m.geometry.computeBoundingSphere();
    }
  };
}

function makeOnPose(K, ch, ctl) {
  const { L, model, specs } = K;
  const E = K.engineParts;
  const lk = L.link;
  const P = L.pivot;
  const rearPitchR = K.chainObj.userData.rearPitchRadius;
  const camPitchR = K.camChain.userData.frontPitchRadius;
  const primary = L.primaryTeeth[1] / L.primaryTeeth[0];
  const final = L.fd.rear / L.fd.front;
  const ratios = specs.transmission.ratios;
  const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  // linkage constants (rest pose, root space)
  const r0 = [lk.rockerPivot.x - P.x, lk.rockerPivot.y - P.y]; // rocker pivot rel. to swingarm pivot
  const dRd = [lk.rockerDog.x - lk.rockerPivot.x, lk.rockerDog.y - lk.rockerPivot.y];
  const dRs = [lk.rockerShock.x - lk.rockerPivot.x, lk.rockerShock.y - lk.rockerPivot.y];
  const a0 = Math.atan2(dRd[1], dRd[0]);
  const r1 = Math.hypot(dRd[0], dRd[1]);
  const Ld = ch.dlen;
  const F = lk.frameDog, U = lk.shockTop;
  let prevPsi = 0;
  const gearLen = (st) => st;
  const springs = E.springObjs;
  const lift = (deg, open, close, max) => {
    let a = deg;
    if (open < 0 && a > 360) a -= 720;
    if (a < open || a > close) return 0;
    const x = (a - open) / (close - open);
    return max * Math.pow(Math.sin(Math.PI * x), 1.5);
  };
  const tmpQ = new THREE.Quaternion(), zAx = new THREE.Vector3(0, 0, 1), yAx = new THREE.Vector3(0, 1, 0);

  return (s) => {
    const r = model.rig;
    const th = s.crankAngle || 0;
    K.steerFollow?.(s.steer || 0);
    // ── swingarm-driven: chain, linkage, shock ──
    const phi = r.swingarm.rotation.z;
    const [ax, ay] = rot(L.rearAxle.x - P.x, L.rearAxle.y - P.y, phi);
    K.chainObj.update(-s.rearWheelAngle * rearPitchR, { frontCenter: [L.csWorld.x, L.csWorld.y], rearCenter: [P.x + ax, P.y + ay] });
    const [rx, ry] = rot(r0[0], r0[1], phi);
    const R0 = [P.x + rx, P.y + ry];
    // circle(R0, r1) ∩ circle(F, Ld)
    const dx = F.x - R0[0], dy = F.y - R0[1], d = Math.hypot(dx, dy);
    let psi = prevPsi;
    if (d < r1 + Ld && d > Math.abs(r1 - Ld)) {
      const a = (r1 * r1 - Ld * Ld + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
      const mx = R0[0] + (a * dx) / d, my = R0[1] + (a * dy) / d;
      const c1 = [mx + (h * dy) / d, my - (h * dx) / d], c2 = [mx - (h * dy) / d, my + (h * dx) / d];
      const p1 = Math.atan2(c1[1] - R0[1], c1[0] - R0[0]) - a0, p2 = Math.atan2(c2[1] - R0[1], c2[0] - R0[0]) - a0;
      const n = (v) => Math.atan2(Math.sin(v), Math.cos(v));
      psi = Math.abs(n(p1 - prevPsi)) < Math.abs(n(p2 - prevPsi)) ? n(p1) : n(p2);
      prevPsi = psi;
    }
    ch.rockerNode.rotation.z = psi - phi;
    const [dxs, dys] = rot(dRd[0], dRd[1], psi);
    const Rd = [R0[0] + dxs, R0[1] + dys];
    ch.dogNode.rotation.z = Math.atan2(Rd[1] - F.y, Rd[0] - F.x) - ch.dogAng0;
    const [sx, sy] = rot(dRs[0], dRs[1], psi);
    const Rs = [R0[0] + sx, R0[1] + sy];
    ch.shockNode.position.set(Rs[0], Rs[1], 0);
    const sdx = U.x - Rs[0], sdy = U.y - Rs[1];
    ch.shockNode.quaternion.setFromUnitVectors(yAx, new THREE.Vector3(sdx, sdy, 0).normalize());
    K.shockObj.setLength(Math.hypot(sdx, sdy));
    // ── fork gaiters ──
    for (const gai of K.gaiters) { gai.userData.L ??= 0.3; gai.scale.y = Math.max(0.25, 1 - (s.frontTravel || 0) / (gai.userData.length || 0.33)); }
    // ── final drive sprockets & gearbox ──
    E.csNode.rotation.z = s.rearWheelAngle * final;
    // ── engine internals beyond the core slider-crank ──
    E.clutchNode.rotation.z = th / primary;
    E.balNode.rotation.z = th;
    E.opNode.rotation.z = th * 0.5;
    K.camChain.update(th * camPitchR);
    const deg = ((THREE.MathUtils.radToDeg(th) % 720) + 720) % 720;
    const e = model.engineParams;
    const li = lift(deg, e.ivo, e.ivc, e.valveLiftIn), le = lift(deg, e.evo, e.evc, e.valveLiftEx);
    for (const sp of springs) sp.obj.setLength(sp.len - (sp.kind === 'ex' ? le : li));
    for (const rk of E.rockers) {
      const l = rk.kind === 'ex' ? le : li;
      rk.node.quaternion.copy(rk.node.userData.baseQ).multiply(tmpQ.setFromAxisAngle(zAx, -l / rk.b));
    }
    // ── kick start ──
    ctl.kickPivot.rotation.z = -2.45 + 1.95 * (s.kick || 0);
    // ── hand & foot controls ──
    if (ctl.brakeBlade) ctl.brakeBlade.rotation.y = -0.28 * (s.frontBrake || 0);
    if (ctl.clutchBlade) ctl.clutchBlade.rotation.y = 0.32 * (s.clutch || 0);
    const tg = ctl.throttleGrip;
    tg.quaternion.copy(tg.userData.baseQ).multiply(tmpQ.setFromAxisAngle(zAx, 1.3 * (s.throttle || 0)));
    ctl.brakePedal.rotation.z = -0.22 * (s.rearBrake || 0);
    const ssk = s.sidestand || 0;
    ctl.sidestand.rotation.set(0.25 * ssk, 0, -1.82 + 1.94 * ssk); // up: tucked along the cradle; down: ~7° past vertical
    // ── instruments ──
    const rpm = s.rpm || 0;
    ctl.tach.setValue(rpm / 10000);
    let kmh = 0;
    if (s.gear > 0 && (s.clutch || 0) < 0.5) kmh = ((rpm / (primary * ratios[s.gear - 1] * final)) * 2 * Math.PI * L.rR * 60) / 1000;
    else kmh = Math.abs(s.rearWheelSpeed || 0) * 3.6;
    ctl.speedo.setValue(kmh / 180);
  };
}

export default { id: 'xt600', build };
