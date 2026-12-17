// NX650 bike-specific animation (BikeModel.onPose): Pro-Link linkage & shock, chain run,
// sprockets, primary / clutch / gearbox / balancer, valve springs & rockers, fork gaiters,
// levers, throttle grip, brake pedal, side stand and gauges.
import * as THREE from 'three';

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const Zax = new THREE.Vector3(0, 0, 1);

export function makeOnPose(c) {
  const { K, b } = c;
  const sa = b.rig.swingarm;
  const sh = c.shock;
  const armLen = K.rearAxle.distanceTo(K.pivot);
  const S0 = sh.S.clone().sub(sh.A), L0 = sh.L.clone().sub(sh.A);
  const F = K.linkF, T = K.shockTop;
  const primary = K.primaryTeeth[1] / K.primaryTeeth[0];
  const gLen = c.gaiterLen || 0.2, gBase = c.gaiterBase || 1; // gaiter length at rest
  let phiPrev = 0, lastShock = -1, lastAxle = new THREE.Vector2(NaN, NaN);
  const springLast = new Map();
  const tg = c.throttleGrip, tgBase = tg.quaternion.clone();
  const blade = { brake: c.levers.brake.blade || c.levers.brake.getObjectByName('blade'), clutch: c.levers.clutch.blade || c.levers.clutch.getObjectByName('blade') };
  const bpNode = b.nodes.get('nx_brakePedal');

  const rot = (v, a) => { const ca = Math.cos(a), s = Math.sin(a); return new THREE.Vector2(v.x * ca - v.y * s, v.x * s + v.y * ca); };

  return (s) => {
    // ── Pro-Link: solve the rocker angle so the pull rods keep their length ──
    const th = sa.rotation.z;
    const A = rot(sh.A, th).add(new THREE.Vector2(K.pivot.x, K.pivot.y));
    const Lat = (phi) => rot(L0, th + phi).add(A);
    const f = (phi) => { const p = Lat(phi); return Math.hypot(p.x - F.x, p.y - F.y) - sh.dbLen; };
    // bracket the root nearest the previous solution
    let lo = null, hi = null, best = Infinity;
    for (let k = -14; k <= 14; k++) {
      const a0 = phiPrev + k * 0.05, a1 = a0 + 0.05;
      const f0 = f(a0), f1 = f(a1);
      if (f0 === 0 || f0 * f1 < 0) { const d = Math.abs(a0 + 0.025 - phiPrev); if (d < best) { best = d; lo = a0; hi = a1; } }
    }
    let phi = phiPrev;
    if (lo !== null) {
      let flo = f(lo);
      for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2, fm = f(m); if (flo * fm <= 0) hi = m; else { lo = m; flo = fm; } }
      phi = (lo + hi) / 2;
    }
    phiPrev = phi;
    sh.rocker.rotation.z = phi;
    const Lp = Lat(phi);
    sh.pullrods.rotation.z = Math.atan2(Lp.y - F.y, Lp.x - F.x);
    const Sp = rot(S0, th + phi).add(A);
    _v.set(T.x - Sp.x, T.y - Sp.y, 0);
    const len = _v.length();
    sh.node.position.set(Sp.x, Sp.y, 0);
    sh.node.quaternion.setFromUnitVectors(Y, _v.normalize());
    if (Math.abs(len - lastShock) > 2e-5) { sh.obj.setLength(Math.max(sh.obj.userData.minLength ?? 0.2, len)); lastShock = len; }

    // ── chain & sprockets ──
    const ax = rot(new THREE.Vector2(-armLen, 0), th).add(new THREE.Vector2(K.pivot.x, K.pivot.y));
    const moved = Math.abs(ax.x - lastAxle.x) > 1e-6 || Math.abs(ax.y - lastAxle.y) > 1e-6;
    c.chain.obj.update(-s.rearWheelAngle * c.chain.rr, moved ? { frontCenter: c.chain.front, rearCenter: ax } : null);
    lastAxle.copy(ax);
    const csAng = s.rearWheelAngle * (K.rearTeeth / K.frontTeeth);
    c.frontSprocketNode.rotation.z = csAng;
    c.countershaftNode.rotation.z = csAng;

    // ── primary, clutch, gearbox, balancer ──
    const ca = s.crankAngle || 0;
    c.clutchNode.rotation.z = ca / primary;
    c.mainshaftNode.rotation.z = ca / primary;
    c.balancerNode.rotation.z = ca;

    // ── valve springs follow the valves, rockers rock ──
    for (const vs of c.valveSprings) {
      const base = vs.node.userData.base;
      const lift = base ? vs.node.position.distanceTo(base) : 0;
      const last = springLast.get(vs) ?? -1;
      if (Math.abs(lift - last) > 2e-5) { vs.set.setLength(vs.len - lift); springLast.set(vs, lift); }
      vs.lift = lift;
    }
    for (let i = 0; i < c.rockers.length; i++) {
      const r = c.rockers[i], lift = c.valveSprings[i].lift || 0;
      r.node.rotation.z = -r.sx * lift / 0.029;
    }

    // ── front: gaiters ──
    const k = Math.max(0.25, (gLen - (s.frontTravel || 0)) / gLen);
    for (const gg of c.forkGaiters) gg.scale.y = k * gBase;

    // ── controls ──
    if (blade.brake) blade.brake.rotation.y = -0.28 * (s.frontBrake || 0);
    if (blade.clutch) blade.clutch.rotation.y = 0.32 * (s.clutch || 0);
    tg.quaternion.copy(tgBase).multiply(_q.setFromAxisAngle(Zax, -1.3 * (s.throttle || 0)));
    if (bpNode) bpNode.rotation.z = -0.16 * (s.rearBrake || 0);
    const sd = THREE.MathUtils.clamp(s.sidestand || 0, 0, 1);
    c.sidestandNode.rotation.set(0.3 * sd, 0, THREE.MathUtils.lerp(-1.82, 0.42, sd));

    // ── gauges ──
    const speed = s.speed ?? 0;
    c.gauges.speedo.setValue?.(Math.abs(speed) * 3.6 / 180);
    c.gauges.tach.setValue?.((s.rpm || 0) / 10000);
  };
}
