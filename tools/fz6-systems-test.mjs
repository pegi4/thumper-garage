import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { applyConfig, configuredExhaustOutlet, resolveSlots } from '../src/config/slots.js';
import { exhaustOptions } from '../src/audio/exhausts.js';
import { fz6Workshop } from '../src/config/data/fz6.js';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles, pathLength } from '../src/core/primitives.js';
import { buildChassis, poseChassis } from '../src/bikes/fz6/chassis.js';
import { makeLayout, V } from '../src/bikes/fz6/layout.js';
import { buildSystems } from '../src/bikes/fz6/systems.js';
import { coolantRoutes } from '../src/bikes/fz6/systems-cooling.js';
import { tankPumpFlange } from '../src/bikes/fz6/systems-intake.js';
import { fz6Exhaust, fz6Slots } from '../src/bikes/fz6/workshop.js';

const b = new BikeModel({ id: 'fz6', name: 'Fazer' });
const L = makeLayout();
const part = (id, name, group, object, explode, desc, material, massKg, parent = b.root) =>
  b.addPart({ id, name, group, object, explode, parent, info: { desc, material, massKg } });
const ctx = { b, L, part, C: { frame: '#c4c6c7', rims: '#999b9b' } };
buildSystems(ctx);
const systems = b.parts.slice();
buildChassis(ctx);
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.swingarmPivot.copy(L.pivot);
b.completeSlots = fz6Slots;
b.onPose = state => poseChassis(state, ctx);
b.root.updateMatrixWorld(true);
const obj = id => b.partById.get(id).object;
const bounds = id => new Box3().setFromObject(obj(id), true);
const same = (a, v) => assert.ok(a.distanceTo(v) < 1e-8, `${a.toArray()} vs ${v.toArray()}`);
const last = path => path.at(-1);

const { primary, secondary, balance, collector, catalyst, link, outlets } = fz6Exhaust;
const slot = fz6Slots.exhaust;
assert.equal(primary.length, 4);
assert.equal(secondary.length, 2);
assert.equal(outlets.length, 2);
for (const [i, path] of primary.entries()) {
  same(path[0], L.exhaustPorts[i]);
  same(slot.ports[i].pos, path[0]);
  same(slot.ports[i].dir, path[1].clone().sub(path[0]).normalize());
  same(last(path), secondary[Math.floor(i / 2)][0]);
  assert.ok(pathLength(path) >= .35 && pathLength(path) <= .55);
}
for (const [i, p] of balance.entries()) {
  const dist = Math.min(...primary[i + 1].map(q => q.distanceTo(p)));
  assert.ok(dist < .017, 'balance tube intersects its primary');
}
for (const path of secondary) same(last(path), collector[0]);
same(last(collector), catalyst[0]);
same(last(catalyst), link[0]);
same(last(link), L.mufflerIn);
same(obj('muffler').userData.inlet, L.mufflerIn);
for (let i = 0; i < 2; i++) same(obj('muffler').userData.outlets[i], L.outlets[i]);
assert.ok(bounds('header').min.y >= .145, 'ground clearance at primary and collector');
assert.ok(pathLength(collector) + pathLength(catalyst) + pathLength(link) > .75);
for (const id of [...slot.stockNodes, ...slot.headerNodes, ...slot.linkNodes]) assert.ok(b.partById.has(id), id);
for (const path of slot.headerPaths) assert.ok(b.partById.has(path.partId) && path.points.length > 1);
for (const can of slot.cans) {
  same(can.headerExit.pos, L.mufflerIn);
  assert.ok(Math.abs(can.canMount.up.dot(can.canMount.dir)) < 1e-8);
}
const resolvedSlots = resolveSlots(b);
assert.equal(resolvedSlots, fz6Slots);
for (const option of exhaustOptions('fz6')) {
  const visual = fz6Workshop.exhaustVisual(option);
  const applied = applyConfig(b, resolvedSlots, { exhaust: { ...option, visual } });
  assert.deepEqual(applied.hidden, [], option.id);
  assert.deepEqual(applied.runtime, [], option.id);
  assert.equal(configuredExhaustOutlet(b), null, option.id);
  assert.ok(slot.stockNodes.every(id => obj(id).visible), option.id);
  assert.equal(applied.notes.length, option.id === 'fz6-stock' ? 0 : 1);
}

assert.deepEqual(obj('radiator').userData.coreDimensions, [.024, .188, .300]);
same(coolantRoutes.head[0], V(.957, .553, .168));
same(last(coolantRoutes.head), coolantRoutes.hot[0]);
same(last(coolantRoutes.cold), V(.832, .257, -.159));
for (const route of Object.values(coolantRoutes)) {
  assert.ok(pathLength(route) > .05 && route.every(p => p.toArray().every(Number.isFinite)));
}
assert.equal(obj('throttle_body').userData.boreDiameter, .036);
assert.equal(obj('throttle_body').userData.boreCount, 4);
assert.equal(obj('airbox').userData.stackMouths.length, 4);
const airbox = bounds('airbox').union(bounds('airbox_lid')).union(bounds('air_filter'));
assert.ok(airbox.min.x >= .710 && airbox.max.x <= .978, JSON.stringify(airbox));
assert.ok(airbox.min.y >= .660 && airbox.max.y <= .836, JSON.stringify(airbox));
assert.ok(airbox.min.z >= -.128 && airbox.max.z <= .128, JSON.stringify(airbox));
same(obj('fuel_pump').userData.flange, tankPumpFlange);
for (const [i, p] of obj('ignition_coils').userData.capSeats.entries()) same(p, V(1.020, .5925, L.cylZ[i]));
let triangles = 0, batches = 0;
for (const p of systems) {
  const tris = countTriangles(p.object);
  assert.ok(p.info.massKg > 0 && tris > 0, p.id);
  triangles += tris;
  p.object.traverse(o => {
    if (!o.isMesh) return;
    batches++;
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite), p.id);
  });
}
assert.ok(triangles < 135000 && batches < 100, 'phone geometry budget');

// Evaluate the posed wheel envelopes and inner right rail at 10 mm steps.
function vertices(object, reference, sdf) {
  let gap = Infinity;
  const v = V(0, 0), ref = reference.matrixWorld.clone().invert();
  object.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, m = ref.clone().multiply(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      gap = Math.min(gap, sdf(v));
    }
  });
  return gap;
}
const tyre = (r, w) => p => {
  const ratio = Math.min(1, Math.abs(p.z) / w);
  const mid = (.2159 + r) / 2;
  const treadRadius = mid + (r - mid) * (1 - ratio * ratio) ** .375;
  return Math.max(Math.hypot(p.x, p.y) - treadRadius, Math.abs(p.z) - w);
};
const rail = p => Math.max(-p.x - .590, p.x, Math.abs(p.y) - .041, Math.abs(p.z - .139) - .014);
const crossmember = p => Math.max(Math.abs(p.x + .219) - .0285, Math.abs(p.y) - .0265, Math.abs(p.z) - .1355);
const rearParts = ['header', 'exhaust_catalyst', 'exhaust_link', 'muffler',
  'silencer_protection', 'silencer_hanger', 'coolant_reservoir'];
const frontParts = ['header', 'radiator', 'radiator_trim', 'radiator_fan', 'radiator_cap', 'coolant_hoses'];
const r = b.rig;
const capsule = (a, b, radius) => {
  const edge = b.clone().sub(a);
  return p => {
    const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(edge) / edge.lengthSq()));
    return p.distanceTo(a.clone().addScaledVector(edge, t)) - radius;
  };
};
const standCrossbars = [
  capsule(V(.439, .219, -.124), V(.439, .219, .124), .012),
  capsule(V(.583, .264, -.152), V(.583, .264, .152), .014),
];
for (const id of ['header', 'exhaust_catalyst', 'exhaust_link', 'coolant_reservoir']) {
  const gap = vertices(obj(id), b.root, p => Math.min(...standCrossbars.map(bar => bar(p))));
  assert.ok(gap > .001, `${id} vs stowed centre stand: ${gap}`);
}
let rearGap = Infinity, frontGap = Infinity, armGap = Infinity, chainGap = Infinity;
for (let travel = 0; travel <= 13; travel++) {
  for (const steer of [-35, -20, 0, 20, 35]) {
    b.pose({ steer: steer * Math.PI / 180, frontTravel: travel * .010, rearTravel: travel * .010 });
    b.root.updateMatrixWorld(true);
    for (const id of frontParts) {
      const gap = vertices(obj(id), r.frontWheel, tyre(L.rF, .060));
      assert.ok(gap > .001, `${id} vs front tyre at ${steer}°/${travel * 10} mm: ${gap}`);
      frontGap = Math.min(frontGap, gap);
    }
    if (steer !== 0) continue;
    const driveGap = vertices(obj('coolant_reservoir'), r.frontSprocket,
      p => Math.max(Math.hypot(p.x, p.y) - .054, Math.abs(p.z) - .015));
    assert.ok(driveGap > .001, `reservoir vs front sprocket at ${travel * 10} mm: ${driveGap}`);
    const chain = Array.from({ length: 256 }, (_, k) => ctx.chain.localToWorld(
      ctx.chain.pointAt(k * ctx.chain.userData.length / 256)));
    const reservoirGap = vertices(obj('coolant_reservoir'), b.root, p => {
      let least = Infinity;
      for (const q of chain) least = Math.min(least, p.distanceToSquared(q));
      return Math.sqrt(least) - .012;
    });
    assert.ok(reservoirGap > .001, `reservoir vs chain at ${travel * 10} mm: ${reservoirGap}`);
    chainGap = Math.min(chainGap, driveGap, reservoirGap);
    for (const id of rearParts) {
      const gap = vertices(obj(id), r.rearWheel, tyre(L.rR, .090));
      assert.ok(gap > .001, `${id} vs rear tyre at ${travel * 10} mm: ${gap}`);
      rearGap = Math.min(rearGap, gap);
      const arm = vertices(obj(id), r.swingarm, p => Math.min(rail(p), crossmember(p)));
      assert.ok(arm > .001, `${id} vs swingarm at ${travel * 10} mm: ${arm}`);
      armGap = Math.min(armGap, arm);
    }
  }
}
console.log({ assemblyParts: systems.length, triangles, batches, frontGap, rearGap, armGap, chainGap });
