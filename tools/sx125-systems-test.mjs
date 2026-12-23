// Standalone, offline verification for the Aprilia SX 125 E5 systems module.
// Builds only systems.js on a BikeModel with sx125/layout.js, checks OEM IDs,
// exhaust endpoints, clearance to both wheels, finite geometry and explosion.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { makeLayout } from '../src/bikes/sx125/layout.js';
import { buildSystems } from '../src/bikes/sx125/systems.js';
import { applyFiche } from '../src/bikes/sx125/oem.js';
import { sx125 } from '../src/data/sx125.js';
import { sx125Slots, sx125ExhaustRoutes, sx125HeaderBendRadius } from '../src/bikes/sx125/workshop.js';

const L = makeLayout();
const b = new BikeModel({ id: 'sx125', name: sx125.name });
// Minimal rig so finalize()/explode run without warnings; geometry modules are not loaded.
for (const name of ['steer', 'forkSlider', 'frontWheel', 'swingarm', 'rearWheel', 'engine']) {
  b.rig[name] = b.node(name);
}
const part = (id, name, group, object, explode, desc, material, massKg, parent = b.root) =>
  b.addPart({ id, name, group, object, explode, explodeDelay: .14, parent, info: { desc, material, massKg } });
const ctx = { b, L, C: sx125.colors[0], S: sx125, add: (d) => b.addPart(d), part, colorIndex: 0 };
buildSystems(ctx);
applyFiche(b, 0);

const expectedIds = [
  'header', 'exhaust_gasket', 'exhaust_clamp', 'muffler',
  'muffler_protection', 'heat_shield', 'silencer_protection', 'lambda_sensor',
  'radiator', 'radiator_cap', 'cooling_fan', 'coolant_hoses', 'coolant_temp_sensor', 'coolant_reservoir',
  'airbox', 'air_filter', 'air_filter_frame', 'intake_boot', 'throttle_body', 'intake_fitting',
  'fuel_injector', 'blow_by_pipe', 'evap_canister', 'purge_valve',
  'fuel_pump', 'fuel_hose',
  'battery', 'battery_holder', 'starter_relay', 'regulator', 'horn', 'ignition_coil', 'wire_loom', 'main_harness',
];
for (const id of expectedIds) assert.ok(b.partById.has(id), `missing system part ${id}`);
assert.equal(b.parts.length, expectedIds.length, 'no duplicate/unexpected part count');

// Every part mapped in oem.js from this module must carry the accepted OEM part number.
const mapped = {
  header: '2B007781', muffler: '2B007007', exhaust_gasket: '2B007065', exhaust_clamp: '2B007855',
  muffler_protection: '2B008170', heat_shield: '2B004444', silencer_protection: '2B008359',
  radiator: '2R000399', radiator_cap: '2R000526', cooling_fan: '2R000524',
  coolant_temp_sensor: '584715', coolant_reservoir: '2B004307',
  airbox: '2B007500', air_filter: '861130', air_filter_frame: '2B007499', intake_boot: '2B007389',
  throttle_body: 'CM316209', intake_fitting: '1A017577', fuel_injector: '890225',
  blow_by_pipe: '2B007966', evap_canister: '2B005487', purge_valve: '2B007941',
  fuel_pump: '2B007538', fuel_hose: '2B004711',
  battery_holder: '2B004470', starter_relay: '642318', horn: '2R000367',
  wire_loom: '2D000636', main_harness: '2D000636',
};
for (const [id, no] of Object.entries(mapped)) {
  assert.equal(b.partById.get(id).info.partNo, no, `${id} OEM part number`);
  assert.ok(b.partById.get(id).info.fiche, `${id} OEM fiche reference`);
}
console.log('ok   ', expectedIds.length, 'parts built; advised OEM IDs resolved');

// Geometry integrity, pickability and reasonable per-frame cost.
let totalTriangles = 0;
let meshCount = 0;
const failFinite = (label, v) => assert.ok(Number.isFinite(v), `${label}: non-finite value ${v}`);
for (const p of b.parts) {
  assert.ok(p.object, `${p.id} has object`);
  assert.ok(p.info?.desc && p.info?.material && Number.isFinite(p.info?.massKg) && p.info.massKg > 0, `${p.id} info`);
  assert.ok(Array.isArray(p.explode) && p.explode.every(Number.isFinite), `${p.id} explode vector`);
  let meshes = 0;
  p.object.traverse((o) => {
    if (!o.isMesh) return;
    meshes++; meshCount++;
    const pos = o.geometry.attributes.position;
    const nor = o.geometry.attributes.normal;
    assert.ok(pos && pos.count > 0, `${p.id} ${o.name}: empty geometry`);
    for (let i = 0; i < pos.count; i++) {
      failFinite(`${p.id} position`, pos.getX(i));
      failFinite(`${p.id} position`, pos.getY(i));
      failFinite(`${p.id} position`, pos.getZ(i));
      if (nor) {
        failFinite(`${p.id} normal`, nor.getX(i));
        failFinite(`${p.id} normal`, nor.getY(i));
        failFinite(`${p.id} normal`, nor.getZ(i));
      }
    }
    const tri = (o.geometry.index ? o.geometry.index.count : pos.count) / 3;
    assert.ok(tri > 0 && Number.isFinite(tri), `${p.id} ${o.name}: triangle count`);
    totalTriangles += tri;
  });
  assert.ok(meshes > 0, `${p.id} has at least one pickable mesh`);
  assert.equal(p.object.userData.partId, p.id, `${p.id} pickable id`);
}
assert.ok(totalTriangles < 180000, `triangle budget exceeded: ${totalTriangles}`);
assert.ok(meshCount < 240, `draw-call budget exceeded: ${meshCount} meshes`);
console.log(`ok    geometry finite and pickable; ${totalTriangles} triangles, ${meshCount} meshes`);

b.finalize();
b.root.updateMatrixWorld(true);

// Shared exhaust route / endpoints.
const headerPipePath = (() => {
  let found = null;
  b.partById.get('header').object.traverse((o) => {
    if (o.isMesh && Array.isArray(o.userData.path) && o.userData.path.length > 20) found = o.userData.path;
  });
  return found;
})();
assert.ok(headerPipePath, 'header pipe carries sampled path');
assert.ok(headerPipePath[0].distanceTo(L.exhaustPort) < 1e-4, `header start ${headerPipePath[0].toArray()} != exhaustPort`);
assert.ok(headerPipePath.at(-1).distanceTo(L.mufflerIn) < 2e-4, `header end ${headerPipePath.at(-1).toArray()} != mufflerIn`);
assert.ok(sx125ExhaustRoutes.header[0].distanceTo(L.exhaustPort) < 1e-9, 'shared route starts at port');
assert.ok(sx125ExhaustRoutes.header.at(-1).distanceTo(L.mufflerIn) < 1e-9, 'shared route ends at muffler inlet');

const can = b.partById.get('muffler').object;
const canIn = can.userData.inlet.pos.clone().applyQuaternion(can.quaternion).add(can.position);
const canOut = can.userData.outlet.pos.clone().applyQuaternion(can.quaternion).add(can.position);
assert.ok(canIn.distanceTo(L.mufflerIn) < 1e-3, `can inlet ${canIn.toArray()} != mufflerIn`);
assert.ok(canOut.distanceTo(L.outlet) < 1e-3, `can outlet ${canOut.toArray()} != outlet`);
assert.ok(ctx.exhaustOutlet.distanceTo(L.outlet) < 1e-6, 'ctx.exhaustOutlet == L.outlet');
const soundOutlet = new THREE.Vector3(...sx125.sound.outlet_m);
assert.ok(canOut.distanceTo(soundOutlet) < 1e-6 && soundOutlet.z > 0, 'physical tailpipe ends at the right-side acoustic source');
const canDir = canOut.clone().sub(canIn);
assert.ok(Math.abs(canDir.length() - .615) < .002, `can span ${canDir.length()}`);
const upsweep = Math.atan2(canDir.y, -canDir.x) * 180 / Math.PI;
assert.ok(Math.abs(upsweep - 35) < .5, `can upsweep ${upsweep.toFixed(2)}°`);
assert.ok(canDir.x < 0 && canDir.y > 0 && Math.abs(canIn.z - soundOutlet.z) < 1e-6, 'right upswept can');
console.log(`ok    exhaust port→muffler→outlet; can span ${canDir.length().toFixed(3)} m, upsweep ${upsweep.toFixed(1)}°`);

// Placement / hook-up checks around engine ports and layout hard points.
const boxOf = (id) => new THREE.Box3().setFromObject(b.partById.get(id).object);
const containsNear = (box, pt, tol = .035) => box.distanceToPoint(pt) <= tol;
assert.ok(containsNear(boxOf('throttle_body'), L.intakePort, .06), 'throttle body near intake port');
assert.ok(containsNear(boxOf('intake_fitting'), L.intakePort, .015), 'intake fitting reaches intake port');
assert.ok(containsNear(boxOf('coolant_temp_sensor'), new THREE.Vector3(.796, .602, .055), .05), 'temp sensor on thermostat');
assert.ok(containsNear(boxOf('muffler_protection'), new THREE.Vector3(.74, .554, .138), .06), 'outer catalyst cover at collector');
assert.ok(containsNear(boxOf('silencer_protection'), new THREE.Vector3(.74, .554, .138), .06), 'inner catalyst cover at collector');
assert.ok(containsNear(boxOf('lambda_sensor'), new THREE.Vector3(.887, .569, .057), .09), 'lambda sensor on front pipe');
const radBox = boxOf('radiator');
assert.ok(radBox.min.x > .85 && radBox.max.x < 1.05 && radBox.max.y < 1.02, 'radiator behind steering head');
const airBox = boxOf('airbox');
assert.ok(airBox.min.y > .60 && airBox.max.y < .80 && airBox.max.x < .50, 'airbox under seat ahead of shock');
const batteryBox = boxOf('battery');
assert.ok(batteryBox.max.y < L.seatH && batteryBox.min.y > .60, 'battery under seat');
// Probe the merged case and support at all four corners of the contact patch.
for (const x of [.196, .266]) for (const z of [-.045, .045]) {
  const probe = new THREE.Raycaster(new THREE.Vector3(x, .742, z), new THREE.Vector3(0, 1, 0), 0, .04);
  const surface = id => probe.intersectObject(b.partById.get(id).object, true)[0].point.y;
  assert.ok(Math.abs(surface('battery') - surface('battery_holder') - .006) < 1e-6, 'case rests on 6 mm tray');
}
assert.ok(Math.abs(airBox.max.y - boxOf('air_filter').min.y) < 1e-6, 'filter seats on airbox rim');
assert.ok(boxOf('air_filter_frame').intersectsBox(boxOf('air_filter')), 'frame captures filter');
assert.ok(airBox.intersectsBox(boxOf('intake_boot')), 'boot overlaps outlet neck');
// Probe the opening, including face interiors that a vertex-only check misses.
for (const id of ['airbox', 'air_filter', 'air_filter_frame', 'intake_boot']) {
  for (const x of [.36, .385, L.shockTop.x, .44]) for (const z of [-.04, 0, .04]) {
    const probe = new THREE.Raycaster(new THREE.Vector3(x, .85, z), new THREE.Vector3(0, -1, 0), 0, .25);
    assert.equal(probe.intersectObject(b.partById.get(id).object, true).length, 0, id + ' leaves shock recess clear');
  }
}
const hoses = b.partById.get('coolant_hoses').object.userData.paths;
assert.ok(Array.isArray(hoses) && hoses.length === 4, 'coolant hose paths retained');
const nearAnyEnd = (paths, pt, tol = .02) => paths.some((p) => p[0].distanceTo(pt) <= tol || p.at(-1).distanceTo(pt) <= tol);
assert.ok(nearAnyEnd(hoses, new THREE.Vector3(.800, .446, .091), .02), 'lower coolant hose reaches pump inlet');
assert.ok(nearAnyEnd(hoses, new THREE.Vector3(.796, .602, .055), .02), 'upper coolant hose reaches thermostat');
const tee = hoses[3].at(-1);
assert.ok(hoses[1].some((point, i, path) => i > 0 &&
  new THREE.Line3(path[i - 1], point).closestPointToPoint(tee, true, new THREE.Vector3()).distanceTo(tee) < .001),
  'reservoir return joins the pump suction hose');
assert.ok(hoses[3][0].distanceTo(new THREE.Vector3(.505, .603, -.085)) < .001, 'return leaves reservoir base');
const fuelPath = b.partById.get('fuel_hose').object.userData.paths[0];
assert.ok(fuelPath[0].distanceTo(new THREE.Vector3(.643, .778, .048)) < .01, 'fuel hose at pump outlet');
assert.ok(fuelPath.at(-1).distanceTo(new THREE.Vector3(.634, .634, .016)) < .01, 'fuel hose at injector');
console.log('ok    components placed at ports, radiator/airbox/battery locations, hoses connected');

// Clearance from both wheels (swept tyre volumes approximated by radius + width).
const wheelDefs = [
  { name: 'front', c: L.frontAxle, r: L.rF, halfW: .068 },
  { name: 'rear', c: L.rearAxle, r: L.rR, halfW: .083 },
];
let minClearance = Infinity;
let minPart = '';
for (const p of b.parts) {
  p.object.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const m = o.matrixWorld;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      for (const w of wheelDefs) {
        const radial = Math.hypot(v.x - w.c.x, v.y - w.c.y);
        const dr = radial - w.r;
        const dz = Math.abs(v.z) - w.halfW;
        // Clearance to the cylindrical tyre envelope (outer corner = positive).
        const clear = Math.max(dr, dz);
        if (clear < minClearance) { minClearance = clear; minPart = `${p.id} vs ${w.name} wheel`; }
        assert.ok(clear > .004, `${p.id} intrudes on ${w.name} wheel by ${(clear * 1000).toFixed(1)} mm at ${v.toArray().map(n => n.toFixed(3))}`);
      }
    }
  });
}
console.log(`ok    wheel clearance min ${(minClearance * 1000).toFixed(1)} mm (${minPart})`);

// Exploded view: all part offsets stay finite, bounded and reversible.
const base = new Map(b.parts.map((p) => [p.id, { pos: p.object.position.clone(), quat: p.object.quaternion.clone() }]));
b.setExplode(1);
b.root.updateMatrixWorld(true);
for (const p of b.parts) {
  assert.ok(p.object.position.toArray().every(Number.isFinite), `${p.id} explode position finite`);
  assert.ok(p.object.quaternion.toArray().every(Number.isFinite), `${p.id} explode quaternion finite`);
  const d = p.object.position.distanceTo(base.get(p.id).pos);
  assert.ok(d > .01 && d < 1.5, `${p.id} explode displacement ${d}`);
  p.object.traverse((o) => {
    if (!o.isMesh) return;
    assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${p.id} finite world matrix after explode`);
  });
}
b.setExplode(0);
b.root.updateMatrixWorld(true);
for (const p of b.parts) {
  assert.ok(p.object.position.distanceTo(base.get(p.id).pos) < 1e-6, `${p.id} returns from explode`);
}
console.log('ok    explosion moves every part finitely and returns to rest');

// Workshop slots: shared routes, 17×2.50 / 17×3.50 rims, OEM tyres, honest sound-only handling.
assert.deepEqual(sx125Slots.rims.frontPartIds, ['front_rim']);
assert.deepEqual(sx125Slots.rims.rearPartIds, ['rear_rim']);
assert.equal(sx125Slots.tyres.frontTyrePartId, 'front_tire');
assert.equal(sx125Slots.tyres.rearTyrePartId, 'rear_tire');
assert.equal(sx125Slots.tyres.frontRimWidth, 2.50);
assert.equal(sx125Slots.tyres.rearRimWidth, 3.50);
const ex = sx125Slots.exhaust;
assert.equal(ex.side, 'right');
assert.ok(sx125HeaderBendRadius > .02 && sx125HeaderBendRadius < .06);
assert.ok(ex.ports[0].pos.distanceTo(L.exhaustPort) < 1e-9);
assert.ok(ex.headerPaths[0].points[0].distanceTo(L.exhaustPort) < 1e-4);
assert.ok(ex.headerPaths[0].points.at(-1).distanceTo(L.mufflerIn) < 2e-4);
assert.ok(ex.cans[0].headerExit.pos.distanceTo(L.mufflerIn) < 1e-9);
assert.ok(ex.cans[0].canMount.dir.distanceTo(canDir.clone().normalize()) < 1e-9);
assert.ok(Math.abs(ex.cans[0].canMount.length - L.mufflerIn.distanceTo(L.outlet)) < 1e-9);
assert.ok(Math.abs(ex.cans[0].canMount.length - .615) < .002);
assert.deepEqual(ex.cans[0].stockNodes, ['muffler']);
let registered = 0;
const handle = (option, kind) => ex.apply(option, {
  vis: { kind }, notes: (() => { const a = []; a.push = (...x) => Array.prototype.push.call(a, ...x); return a; })(),
  register: () => { registered++; },
});
const stockR = ex.apply({ name: 'Stock E5' }, { vis: { kind: 'stock' }, notes: [], register: () => { registered++; } });
assert.deepEqual(stockR, {});
for (const kind of ['sound-only', 'full', 'slip-on', 'header']) {
  const notes = [];
  const r = ex.apply({ name: 'SX alternate exhaust' }, { vis: { kind }, notes, register: () => { registered++; } });
  assert.deepEqual(r.hide, [], `${kind} must not hide any stock or unrelated part`);
  assert.ok(notes.length > 0 && /stock E5 3D exhaust retained/i.test(notes.join(' ')), `${kind} note explains stock retained`);
}
assert.equal(registered, 0, 'no runtime exhaust mesh is generated over the stock E5 model');
console.log('ok    workshop slots: rims/tyres/OEM exhaust routes and sound-only no-hide notes');

console.log(`\nAll SX 125 systems checks passed: ${expectedIds.length} parts, ${totalTriangles} triangles, ${meshCount} meshes.`);
