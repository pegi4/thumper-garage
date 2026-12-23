// The figure does what the physics says he does: lying on the tank for less drag (phys._lie) on every bike,
// and pushing a moped up a hill with his feet (phys.legs). Real bikes, skinned rider, no GPU.
//   node tools/rider-pose-test.mjs
import assert from 'node:assert/strict';
import * as T from 'three';
import { BIKES } from '../src/bikes/registry.js';
import { specsFor } from '../src/data/specs.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { Rider } from '../src/sim/rider.js';
import { BONES } from '../src/sim/rider-skeleton.js';
import { RideCamera } from '../src/sim/camera.js';
import { RideMode } from '../src/sim/ride.js';

// No pixels required for the decal generators.
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create(Linear|Radial)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
const DT = 1 / 60, S = 0.015, key = (x, z) => Math.round(x / S) * 1000 + Math.round(z / S);
const v = [0, 1, 2].map(() => new T.Vector3()), p = new T.Vector3(), inv = new T.Matrix4();

/** Points `step` apart over every surface of the bike, in root space. */
function surface(model, step, want, see) {
  const back = model.root.matrixWorld.clone().invert(), m = new T.Matrix4();
  for (const [id, part] of model.partById) part.object?.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    m.multiplyMatrices(back, o.matrixWorld);
    const q = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : q.count;
    for (let t = 0; t + 2 < n; t += 3) {
      for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(q, ix ? ix.getX(t + j) : t + j).applyMatrix4(m);
      if (!want(v)) continue;
      const N = Math.min(60, Math.ceil(Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[0].distanceTo(v[2])) / step)) || 1;
      for (let a = 0; a <= N; a++) for (let c = 0; c <= N - a; c++) see(p.set(0, 0, 0).addScaledVector(v[0], a / N).addScaledVector(v[1], c / N).addScaledVector(v[2], 1 - (a + c) / N), id);
    }
  });
}
/** Skinned points of the bones that match, in root space. */
function body(r, which, see) {
  const g = r.skin.geometry, si = g.attributes.skinIndex.array, back = r.model.root.matrixWorld.clone().invert().multiply(r.skin.matrixWorld);
  r.model.root.updateMatrixWorld(true); r.skin.skeleton.update();
  for (let i = 0; i < g.attributes.position.count; i++) { const b = BONES[si[i * 4]]; if (which.test(b)) see(r.skin.getVertexPosition(i, p).applyMatrix4(back), b); }
}
/** Hands on the grips, arms not stretched. */
function hold(r, where) {
  for (const [i, a] of r.arms.entries()) {
    const gl = r.gripLocal[i], at = gl.p.clone().applyMatrix4(r.model.rig.steer.matrixWorld);
    assert(at.distanceTo(a.hand.getWorldPosition(new T.Vector3())) < 0.002, `${where}: hand off the grip`);
    assert(a.fore.scale.y < 1.01, `${where}: forearm stretched ${a.fore.scale.y.toFixed(3)}`);
  }
}
function bikeOn(id, model, height = () => 0) {
  const specs = specsFor(id), engine = new EngineSim(specs, { seed: 7 });
  const q = new BikePhysics({ geometry: model.geometry, specs, engine, ground: { height, surface: () => 'dirt', obstacles: [] }, assist: 'arcade' });
  q.autoClutch = true; engine.start();
  for (let i = 0; i < 400 && !engine.running; i++) q.step(DT);
  return q;
}
function roll(q, speed, gear) {
  q.reset(new T.Vector3(0, 0, 0), 0, { speed }); q.setGear(gear);
  q.engine.omega = speed / q.rear.r * q.ratioFor(gear); q.engine.rpm = q.engine.omega * 30 / Math.PI;
}
/** What the ride hands to the rider, through its own _apply. */
let handed;
const seen = {
  _apply: RideMode.prototype._apply, _pose: {}, _batches: [], _riderAcc: 0, timeScale: 1, engine: { running: true }, rider: { update: (dt, s) => { handed = s; } },
};
function state(q, model) {
  seen.phys = q; seen.model = model;
  seen._apply(DT);
  return handed;
}

const tight = [];
let n = 0;
for (const b of BIKES) {
  const specs = specsFor(b.id), model = await (await b.load()).default.build({ THREE: T, specs }), moped = b.id.startsWith('tomos');
  Rider.quality = 'low'; await Rider.load(specs);
  const r = new Rider(model, specs), g = model.geometry, seat = g.seat;
  model.root.updateMatrixWorld(true);
  const top = new Map();
  surface(model, S, t => Math.max(t[0].y, t[1].y, t[2].y) > 0.6, (q, id) => { const k = key(q.x, q.z), e = top.get(k); if (!e || e[0] < q.y) top.set(k, [q.y, id]); });

  // 1. Full gas on the flat, sitting, then the body held forward, then let go.
  const q = bikeOn(b.id, model), fast = moped ? 11 : 24;
  roll(q, fast, moped ? 2 : 4);
  let jerk = 0, lunge = 0, was = null, frames = 0, stoodLying = 0, hip0 = 0;
  const camera = new T.PerspectiveCamera(80, 16 / 9, 0.05, 1000), cam = new RideCamera({ camera });
  cam.setMode('chase');
  let nearest = 9;
  const ride = (T1, pitch) => {
    for (let i = 0; i < T1 * 60; i++) {
      Object.assign(q.input, { throttle: 1, frontBrake: 0, rearBrake: 0, lean: 0, pitch, clutch: 0 });
      q.step(DT);
      const s = state(q, model); model.root.updateMatrixWorld(true);
      r.update(DT, s); model.root.updateMatrixWorld(true);
      if (s.lie > 0.1 && was && !s.airborne) stoodLying = Math.max(stoodLying, r.stand - was.stand);
      const h = r.head.position;
      if (was && frames > 30) jerk = Math.max(jerk, h.distanceTo(was.h));
      if (pitch) lunge = Math.max(lunge, r.pose.hip.x - hip0); else hip0 = r.pose.hip.x;
      was = { h: h.clone(), stand: r.stand }; frames++;
      cam.update(DT, { root: model.root, phys: q, world: { heightAt: () => 0 }, model, rider: r, pose: { pos: q.pos, yaw: q.yaw } });
      if (frames > 30) nearest = Math.min(nearest, camera.position.distanceTo(r.head.getWorldPosition(new T.Vector3())));
    }
  };
  ride(1.5, 0);
  ride(2.5, -1);
  const where = `${b.id} lying at ${q.speed.toFixed(0)} m/s`;
  assert(q._lie > 0.9 && handed.lie === q._lie, `${where}: the physics value reaches the rider`);
  assert(r.stand < 0.02 && r.tuck > 0.95, `${where}: stand ${r.stand.toFixed(2)}, tuck ${r.tuck.toFixed(2)}`);
  assert(stoodLying <= 0, `${where}: gets up while the physics lays him down`);
  hold(r, where);
  let head = [9], chest = [9], chin = 9;
  model.pose({ steer: 0, throttle: 1 }); model.root.updateMatrixWorld(true);
  r.update(DT, handed);
  body(r, /head|torso/, (x, bone) => {
    if (bone === 'head') chin = Math.min(chin, x.y);
    const e = top.get(key(x.x, x.z)); if (!e) return;
    const d = x.y - e[0], o = bone === 'head' ? head : chest;
    if (d < o[0]) { o[0] = d; o[1] = e[1]; }
  });
  const say = `chin ${((chin - seat.y) * 1000).toFixed(0)} mm over the seat, helmet ${(head[0] * 1000).toFixed(0)} mm clear of ${head[1]}, chest ${(chest[0] * 1000).toFixed(0)} mm of ${chest[1]}`;
  assert(chin - seat.y < 0.34 && head[0] < 0.1, `${where}: chin is not down: ${say}`);
  assert(head[0] > 0.005 && chest[0] > -0.03, `${where}: body in the bike: ${say}`);
  // Leaning while he lies down moves his head sideways: it stays clear of the bar and mirrors.
  for (const lean of [-0.5, -0.38, -0.28, -0.15, 0.15, 0.28, 0.38, 0.5]) {
    for (let i = 0; i < 90; i++) r.update(DT, { speed: fast, lie: 1, lean, pitchInput: -1 });
    let gap = 9, over = '';
    body(r, /head/, x => { const e = top.get(key(x.x, x.z)); if (e && x.y - e[0] < gap) { gap = x.y - e[0]; over = e[1]; } });
    if (gap < 0.005) tight.push(`${b.id} lean ${lean}: helmet ${(gap * 1000).toFixed(0)} mm over ${over}`);
  }
  for (let i = 0; i < 90; i++) r.update(DT, handed);
  // First person at the same moment: bar and horizon where they are when he sits.
  {
    r.setFirstPerson(true);
    const fp = new RideCamera({ camera }); fp.setMode('helmet');
    const phys = { pos: new T.Vector3(), yaw: 0, speed: fast, yawRate: 0, drift: 0, vel: new T.Vector3(fast, 0, 0), grounded: true, airTime: 0, crashed: false, pitch: 0, lean: 0, steer: 0 };
    model.root.position.set(0, 0, 0); model.root.rotation.set(0, 0, 0); model.root.updateMatrixWorld(true);
    for (let i = 0; i < 90; i++) { r.update(DT, { speed: fast, lie: 1, pitchInput: -1 }); fp.update(DT, { root: model.root, phys, world: { heightAt: () => 0 }, model, rider: r, pose: { pos: phys.pos, yaw: 0 } }); }
    camera.updateMatrixWorld(true);
    const bar = new T.Vector3(g.grip.x, g.grip.y, Math.abs(g.grip.z) - 0.06).project(camera);
    assert(!r.head.visible && bar.y > -0.78 && bar.y < -0.45 && bar.x < 0.7, `${where}: bar at ${bar.x.toFixed(2)}, ${bar.y.toFixed(2)} in first person`);
    // what is drawn of him stays out of the middle of the picture
    const own = r.skin.geometry.userData.ownBody, ix = r.skin.geometry.index.array; let high = -9;
    model.root.updateMatrixWorld(true); r.skin.skeleton.update();
    for (let i = 0; i < own; i++) { r.skin.getVertexPosition(ix[i], p).applyMatrix4(r.skin.matrixWorld).project(camera); if (p.z < 1 && p.z > -1 && Math.abs(p.x) < 1) high = Math.max(high, p.y); }
    assert(high < 0, `${where}: his body reaches ${high.toFixed(2)} of the first-person picture`);
    r.setFirstPerson(false);
  }
  ride(1.5, 0);
  assert(r.lie < 0.05, `${where}: comes up again`);
  assert(jerk < 0.035, `${where}: head jumps ${(jerk * 1000).toFixed(0)} mm in a frame`);
  assert(lunge < 0.06, `${where}: lunges ${(lunge * 1000).toFixed(0)} mm forward before he lies down`);
  assert(nearest > 1.5, `${where}: chase camera ${nearest.toFixed(2)} m from the helmet`);
  console.log(`  ok   ${b.id} lies down: ${say}, head at most ${(jerk * 1000).toFixed(0)} mm a frame, chase camera ${nearest.toFixed(1)} m away`);
  n++;

  // 2. A moped pushed up a hill, full gas from walking pace.
  if (moped) {
    model.root.position.set(0, 0, 0); model.root.rotation.set(0, 0, 0); model.pose({ steer: 0 }); model.root.updateMatrixWorld(true);
    const near = [];
    surface(model, 0.012, t => Math.min(t[0].y, t[1].y, t[2].y) < 0.75 && Math.max(...t.map(x => Math.abs(x.z))) > 0.05, (x, id) => { if (Math.abs(x.z) > 0.05) near.push([x.x, x.y, x.z, id]); });
    const grade = 0.36, hill = x => x * grade + 0.03 * Math.sin(x * 2.1), h = bikeOn(b.id, model, hill);
    const inside = () => {
      const hit = new Set();
      for (const l of r.legs) {
        l.foot.updateMatrix(); inv.copy(l.foot.matrix).invert();
        for (const x of near) if (p.set(...x).applyMatrix4(inv).y > -0.065 && p.y < 0.05 && p.x > -0.1 && p.x < 0.15 && Math.abs(p.z) < 0.045) hit.add(x[3]);
        l.shaft.updateMatrix(); inv.copy(l.shaft.matrix).invert();
        for (const x of near) if (Math.abs(p.set(...x).applyMatrix4(inv).y) < 0.2 && Math.hypot(p.x, p.z) < 0.05) hit.add(x[3]);
      }
      return hit;
    };
    r.world = { heightAt: hill };
    for (let i = 0; i < 60; i++) r.update(DT, { speed: 7, lean: 0 });
    assert(inside().size > 0, `${b.id}: the check sees boots that rest on the pegs`);
    h.reset(new T.Vector3(0, 0, 0), 0, { speed: 2 }); h.setGear(1);
    let pushed = 0, low = 9, slip = 0, planted = [0, 0], steps = [0, 0], old = null, still = 0, bad = new Set(), step = 0, lifted = 0;
    for (let i = 0; i < 300; i++) {
      Object.assign(h.input, { throttle: 1, frontBrake: 0, rearBrake: 0, lean: 0, pitch: 0, clutch: 0 });
      h.step(DT);
      const s = state(h, model); model.root.updateMatrixWorld(true);
      r.update(DT, s); model.root.updateMatrixWorld(true);
      if (r.push < 0.98) { old = null; continue; }
      pushed++;
      const soles = r.legs.map(() => [9, null]);
      body(r, /foot/, (x, bone) => { x.applyMatrix4(model.root.matrixWorld); const e = soles[bone.endsWith('r') ? 1 : 0], d = x.y - hill(x.x); if (d < e[0]) e[0] = d; });
      low = Math.min(low, soles[0][0], soles[1][0]);
      lifted = Math.max(lifted, soles[0][0], soles[1][0]);
      const at = r.legs.map(l => l.foot.localToWorld(new T.Vector3(0.06, -0.07, 0)));
      const down = r.legs.map((l, j) => (((r.step + j / 2) % 1) + 1) % 1 < r.duty * 0.6);
      down.forEach((d, j) => { if (d && old && old.down[j]) slip = Math.max(slip, at[j].distanceTo(old.at[j]) * 60); if (d) planted[j]++; if (d && old && !old.down[j]) steps[j]++; });
      if (old) step = Math.max(step, ...at.map((a, j) => a.distanceTo(old.at[j])));
      old = { at, down };
      if (i % 5 === 0) for (const x of inside()) bad.add(x);
      hold(r, `${b.id} pushing`);
      assert(r.stand < 0.05, `${b.id}: stands on the pegs while he pushes`);
    }
    const tell = `${(pushed / 60).toFixed(1)} s, steps ${steps}, lowest ${(low * 1000).toFixed(0)} mm, planted boot slips ${slip.toFixed(2)} m/s, lifted to ${(lifted * 1000).toFixed(0)} mm`;
    assert(pushed > 60, `${b.id}: the hill never needs his feet (${tell})`);
    assert(steps[0] >= 1 && steps[1] >= 1 && lifted > 0.05, `${b.id}: feet do not paddle: ${tell}`);
    assert(low > -0.015, `${b.id}: a boot goes into the ground: ${tell}`);
    assert(slip < 0.35, `${b.id}: a planted boot skates: ${tell}`);
    assert(step < 0.2, `${b.id}: a foot jumps ${(step * 1000).toFixed(0)} mm in a frame`);
    assert(!bad.size, `${b.id}: leg inside ${[...bad]}`);
    // over the top: feet back on the pegs
    for (let i = 0; i < 120; i++) r.update(DT, { speed: 5, lean: 0, legs: 0 });
    model.root.updateMatrixWorld(true);
    r.legs.forEach((l, j) => { const x = model.root.worldToLocal(l.foot.localToWorld(new T.Vector3(0.06, -0.07, 0))); assert(Math.abs(x.x - g.footpeg.x) < 0.005 && Math.abs(x.y - r.gripLocal[j].top) < 0.005, `${b.id}: boot back on the peg`); });
    // along the side of a hill the ground falls away on one hand: the legs reach as far as they can and stay whole
    r.world = { heightAt: (x, z) => z * 1.2 };
    model.root.position.set(0, 0, 0); model.root.rotation.set(0, 0, 0); model.root.updateMatrixWorld(true);
    for (let i = 0; i < 90; i++) { r.update(DT, { speed: 1.5, lean: 0, legs: 1 }); for (const l of r.legs) assert(l.shaft.scale.y < 1.005, `${b.id}: leg stretched ${l.shaft.scale.y.toFixed(3)} on a side slope`); }
    console.log(`  ok   ${b.id} pushes with his feet: ${tell}`);
    n++;
  }
  r.dispose();
}
assert.deepEqual(tight, [], 'helmet in the bike in a corner');
console.log(`rider pose: ${n} checks passed`);
