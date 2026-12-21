// Offline systems and fit test using the real chassis with a minimal engine node.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles } from '../src/core/primitives.js';
import { resolveSlots } from '../src/config/slots.js';
import { vit401g1Workshop } from '../src/config/data/vit401g1.js';
import { vit401g1 } from '../src/data/vit401g1.js';
import { buildChassis, poseChassis } from '../src/bikes/vit401g1/chassis.js';
import { makeLayout, V } from '../src/bikes/vit401g1/layout.js';
import { buildSystems, vitSystemPorts } from '../src/bikes/vit401g1/systems.js';
import { vitExhaustRoutes, vitSlots } from '../src/bikes/vit401g1/workshop.js';

const b = new BikeModel({ id: vit401g1.id, name: vit401g1.name });
const L = makeLayout();
const part = (id, name, group, object, explode, desc, material, massKg, parent = b.root) =>
  b.addPart({ id, name, group, object, explode, parent, info: { desc, material, massKg } });
const ctx = { b, L, part, C: vit401g1.colors[0] };
buildChassis(ctx);
const start = b.parts.length;
buildSystems(ctx);
b.rig.engine = b.node('engine', b.root, L.crank.toArray());
b.geometry.swingarmPivot.copy(L.pivot);
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.exhaustOutlet.copy(ctx.exhaustOutlet);
b.onPose = s => poseChassis(s, ctx);
b.completeSlots = vitSlots;
b.finalize();
b.root.updateMatrixWorld(true);

const get = id => {
  assert(b.partById.has(id), 'Missing ' + id);
  return b.partById.get(id).object;
};
const exact = (a, v) => assert(a.distanceTo(v) < 1e-8, a.toArray() + ' vs ' + v.toArray());
const slots = resolveSlots(b);
const { headerPaths, ports, cans } = slots.exhaust;
exact(ports[0].pos, L.exhaustPort);
exact(cans[0].headerExit.pos, L.mufflerIn);
for (const { partId, points } of headerPaths) {
  assert.equal(get(partId).userData.path, points);
  assert(points.length >= 12);
}
exact(vitExhaustRoutes.header.at(-1), get('premuffler').userData.inlet);
exact(vitExhaustRoutes.link[0], get('premuffler').userData.outlet);
exact(vitExhaustRoutes.link.at(-1), L.mufflerIn);
const can = get('muffler');
exact(can.localToWorld(can.userData.outlet.pos.clone()), L.outlet);
exact(can.localToWorld(can.userData.inlet.pos.clone()), L.mufflerIn);
exact(ctx.exhaustOutlet, V(...vit401g1.sound.outlet_m));
for (const id of [...slots.exhaust.headerNodes, ...slots.exhaust.stockNodes, ...slots.exhaust.linkNodes,
  ...slots.rims.frontPartIds, ...slots.rims.rearPartIds, slots.tyres.frontTyrePartId, slots.tyres.rearTyrePartId]) get(id);
assert.deepEqual([slots.tyres.frontRimWidth, slots.tyres.rearRimWidth], [3, 4]);
for (const id of ['vit401g1-stock-e4', 'vit401g1-straight', 'vit401g1-akra']) {
  const option = { id, name: id };
  const notes = [];
  const vis = vit401g1Workshop.exhaustVisual(option);
  assert.equal(vis.kind, 'sound-only');
  assert.deepEqual(slots.exhaust.apply(option, { vis, notes }).hide, []);
  assert(notes.some(n => n.includes('stock MY2020–23 3D exhaust retained')));
}
exact(get('intake_fitting').userData.path.at(-1), L.intakePort);
assert.equal(get('throttle_body').userData.boreM, .046);
assert(get('coolant_hoses').userData.paths.some(path => path[0].distanceTo(vitSystemPorts.headWater) < 1e-8));
assert(get('coolant_hoses').userData.paths.some(path => path.at(-1).distanceTo(vitSystemPorts.pumpWater) < 1e-8));
exact(get('ignition_coil').userData.path.at(-1), vitSystemPorts.spark);
exact(get('fuel_hose').userData.path[0], get('fuel_pump').userData.outlet);

const points = new Map();
let meshes = 0, triangles = 0;
for (const p of b.parts.slice(start)) {
  assert.equal(p.object.userData.partId, p.id);
  assert(p.info.desc && p.info.material && p.info.massKg > 0);
  assert(countTriangles(p.object) > 0);
  triangles += countTriangles(p.object);
  const position = p.object.position.clone();
  const vertices = [];
  p.object.traverse(o => {
    if (!o.isMesh) return;
    meshes++;
    const attr = o.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const v = V().fromBufferAttribute(attr, i).applyMatrix4(o.matrixWorld);
      assert(v.toArray().every(Number.isFinite), p.id + ' geometry is finite');
      assert(v.y >= .145, p.id + ' drops below stock ground clearance');
      vertices.push(v);
    }
  });
  points.set(p.id, vertices);
  b.setExplode(1);
  assert(p.object.position.distanceTo(position) > .05, p.id + ' explodes');
  b.setExplode(0);
}
assert(meshes < 100, 'Systems mesh budget: ' + meshes);
assert(triangles < 100000, 'Systems triangle budget: ' + triangles);
for (const id of ['battery', 'battery_holder', 'starter_relay', 'main_harness']) {
  assert(points.get(id).every(p => p.y < .778), id + ' needs room below the saddle');
}

function obstacle(id, node, ids) {
  const part = get(id);
  const local = part.clone();
  local.matrix.copy(node.matrixWorld).invert().multiply(part.matrixWorld);
  local.matrixAutoUpdate = false;
  return { id, node, ids, tree: new Octree().fromGraphNode(local) };
}
const rearMoving = ['premuffler', 'exhaust_link', 'muffler', 'silencer_protection', 'silencer_hanger',
  'battery', 'battery_holder', 'starter_relay', 'ecu'];
const moving = [
  obstacle('swingarm', b.rig.swingarm, rearMoving),
  obstacle('rear_caliper', b.rig.swingarm, rearMoving),
  obstacle('rear_shock', b.rig.extra.shock, ['airbox', 'intake_snorkel', 'premuffler']),
  obstacle('front_caliper', b.rig.forkSlider, ['radiator', 'radiator_shroud_left', 'coolant_hoses', 'header']),
  obstacle('fork_inner_left', b.rig.forkSlider, ['radiator', 'radiator_shroud_left', 'coolant_hoses', 'header']),
  obstacle('fork_inner_right', b.rig.forkSlider, ['radiator', 'radiator_shroud_right', 'coolant_hoses', 'header']),
];
const probe = new THREE.Sphere(V(), .00075);
const nearby = [];
const closest = V();
function checkClearance({ id, node, ids, tree }, travel, steer) {
  const inverse = node.matrixWorld.clone().invert();
  for (const partId of ids) {
    for (const v of points.get(partId)) {
      probe.center.copy(v).applyMatrix4(inverse);
      nearby.length = 0;
      tree.getSphereTriangles(probe, nearby);
      for (const triangle of nearby) {
        const d = triangle.closestPointToPoint(probe.center, closest).distanceTo(probe.center);
        assert(d > probe.radius, partId + ' touches ' + id + ' at ' + travel + ' m and steer ' + steer + ', ' + v.toArray());
      }
    }
  }
}

const fixed = [
  obstacle('frame', b.root, ['coolant_hoses', 'coolant_reservoir', 'header', 'airbox',
    'throttle_body', 'fuel_pump', 'ignition_coil', 'wire_loom', 'horn']),
  obstacle('subframe', b.root, ['airbox', 'air_filter_cover', 'intake_snorkel', 'battery',
    'battery_holder', 'starter_relay', 'ecu']),
];
for (const item of fixed) checkClearance(item, 0, 0);

const frontIds = ['radiator', 'radiator_shroud_left', 'radiator_shroud_right', 'coolant_hoses', 'header'];
let tyreGap = Infinity;
for (const travelFraction of [0, .25, .50, .75, 1]) {
  for (const steer of [-.48, -.32, 0, .32, .48]) {
    const travel = L.frontTravel * travelFraction;
    b.pose({ frontTravel: travel, rearTravel: travel, steer });
    b.root.updateMatrixWorld(true);
    for (const item of moving) checkClearance(item, travel, steer);
    for (const [ids, node, radius, width] of [
      [frontIds, b.rig.frontWheel, L.rF, .110], [rearMoving, b.rig.rearWheel, L.rR, .150],
    ]) {
      const inverse = node.matrixWorld.clone().invert();
      const p = V();
      for (const id of ids) {
        for (const v of points.get(id)) {
          const {x, y, z} = p.copy(v).applyMatrix4(inverse);
          const radial = Math.hypot(x, y);
          const gap = Math.max(radial - radius, Math.abs(z) - width / 2, .2159 - radial);
          assert(gap > 0, id + ' touches tyre at ' + travel + ' m and steer ' + steer + ', ' + v.toArray());
          tyreGap = Math.min(tyreGap, gap);
        }
      }
    }
  }
}

console.log('Vitpilen systems passed', {
  parts: points.size, meshes, triangles, minSweptTyreGapMm: (tyreGap * 1000).toFixed(1),
});
