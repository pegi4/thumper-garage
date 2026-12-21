// CPU-only mesh packaging checks at rest and through the suspension/steering range.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Ray, Vector3 } from 'three';
import bike from '../src/bikes/vit401g1.js';
import { BikeModel } from '../src/core/bike-model.js';
import { makeLayout } from '../src/bikes/vit401g1/layout.js';
import { vitSlots } from '../src/bikes/vit401g1/workshop.js';
import { vitSystemPorts } from '../src/bikes/vit401g1/systems.js';

const model = bike.build({ colorIndex: process.argv.includes('--silver') ? 1 : 0 });
const L = makeLayout();
const objects = new Map(model.parts.map(({ id, object }) => [id, object]));
const cellSize = .032;
const instance = new Matrix4();
const world = new Matrix4();

function eachTriangle(id, visit) {
  assert.ok(objects.has(id), `Missing clearance assembly ${id}`);
  objects.get(id).traverse(mesh => {
    if (!mesh.isMesh || mesh.userData.partId !== id) return;
    const { index, attributes: { position } } = mesh.geometry;
    const count = index?.count ?? position.count;
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      world.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(k, instance);
        world.multiply(instance);
      }
      for (let i = 0; i < count; i += 3) {
        const vertices = [0, 1, 2].map(j => new Vector3()
          .fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(world));
        visit({ id, vertices, box: new Box3().setFromPoints(vertices) });
      }
    }
  });
}

function eachCell(box, visit) {
  const lower = box.min.clone().divideScalar(cellSize).floor();
  const upper = box.max.clone().divideScalar(cellSize).floor();
  for (let x = lower.x; x <= upper.x; x++) {
    for (let y = lower.y; y <= upper.y; y++) {
      for (let z = lower.z; z <= upper.z; z++) visit(`${x},${y},${z}`);
    }
  }
}

function indexParts(ids) {
  const grid = new Map();
  for (const id of ids) {
    eachTriangle(id, triangle => eachCell(triangle.box, key => {
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(triangle);
    }));
  }
  return grid;
}

const edgeRay = new Ray();
const edge = new Vector3();
const hit = new Vector3();
function edgeContact(from, against, permitted) {
  for (let i = 0; i < 3; i++) {
    edge.subVectors(from[(i + 1) % 3], from[i]);
    const lengthSq = edge.lengthSq();
    if (lengthSq < 1e-16) continue;
    edgeRay.set(from[i], edge.normalize());
    if (edgeRay.intersectTriangle(...against, false, hit)
      && hit.distanceToSquared(from[i]) <= lengthSq && !permitted(hit)) return hit;
  }
  return null;
}

const contacts = new Map();
function scan(grid, moving, pose, interfaces = {}) {
  model.pose({ ...BikeModel.defaultState(), ...pose });
  model.root.updateMatrixWorld(true);
  const found = new Set();
  for (const id of moving) {
    eachTriangle(id, ({ vertices, box }) => eachCell(box, key => {
      for (const fixed of grid.get(key) ?? []) {
        const pair = `${id} × ${fixed.id}`;
        if (found.has(pair) || !box.intersectsBox(fixed.box)) continue;
        const permitted = interfaces[pair] ?? (() => false);
        const point = edgeContact(vertices, fixed.vertices, permitted)
          ?? edgeContact(fixed.vertices, vertices, permitted);
        if (!point) continue;
        found.add(pair);
        const data = contacts.get(pair) ?? { count: 0, firstPose: pose, point: point.toArray().map(n => +n.toFixed(5)) };
        data.count++;
        contacts.set(pair, data);
      }
    }));
  }
}

const exhaust = ['header', 'premuffler', 'exhaust_link', 'muffler', 'silencer_protection', 'silencer_hanger'];
const radiator = ['radiator', 'radiator_shroud_left', 'radiator_shroud_right', 'coolant_hoses'];
const frontFixed = indexParts([...radiator, 'header', 'tank', 'side_panel_-1', 'side_panel_1']);
const frontMoving = ['front_fender', 'headlight', 'fork_outer_left', 'fork_outer_right',
  'fork_inner_left', 'fork_inner_right', 'front_tire', 'front_caliper', 'front_brake_hose', 'front_master_hose'];
// The riding solver allows 38 degrees of steering lock, so include the stops.
const steerLock = 38 * Math.PI / 180;
for (const steer of [-steerLock, -.48, -.32, -.16, 0, .16, .32, .48, steerLock]) {
  for (const fraction of [0, .25, .50, .75, 1]) {
    scan(frontFixed, frontMoving, { steer, frontTravel: fraction * model.geometry.frontTravel });
  }
}
console.log('Vitpilen front steering and suspension sweep complete (45 poses)');

const cockpitFixed = indexParts(['tank','side_panel_-1','side_panel_1']);
const cockpitMoving = ['clipon_left','clipon_right','front_master_cylinder','clutch_perch','front_brake_lever',
  'clutch_lever','clutch_cable','front_master_hose'];
for (const steer of [-steerLock,-.48,0,.48,steerLock]) {
  const pose = { steer,frontBrake:1,clutch:1 };
  scan(cockpitFixed,cockpitMoving,pose);
  scan(indexParts(['headlight','speedometer']),cockpitMoving,pose);
}

const rearFixed = indexParts([...exhaust, 'airbox', 'intake_snorkel', 'battery', 'battery_holder',
  'tail_cowl', 'footpeg_left', 'footpeg_right', 'passenger_peg_left', 'passenger_peg_right']);
for (let step = 0; step <= 8; step++) {
  scan(rearFixed, ['swingarm', 'rear_brake_hose', 'rear_shock', 'rear_caliper', 'rear_tire', 'rear_fender', 'plate_bracket'],
    { rearTravel: model.geometry.rearTravel * step / 8 });
}
console.log('Vitpilen rear suspension sweep complete (9 poses)');

const structure = indexParts(['frame', 'subframe']);
scan(structure, ['header', 'coolant_hoses', 'coolant_reservoir', 'airbox', 'air_filter_cover',
  'intake_snorkel', 'throttle_body', 'fuel_pump', 'fuel_hose', 'ignition_coil', 'wire_loom', 'horn',
  'tank', 'side_panel_-1', 'side_panel_1', 'tail_cowl', 'battery', 'battery_holder', 'ecu'], {});

scan(indexParts(['radiator','radiator_shroud_left','radiator_shroud_right']), ['header'], {});
scan(indexParts(['tank']), ['fuel_pump'], {});

const cases = indexParts(['clutch_cover', 'crankcase_right', 'crankcase_left', 'cylinder', 'cylinder_head',
  'stator_cover', 'water_pump_cover']);
const waterOutlet = vitSystemPorts.headWater;
const { dir: outletDir } = vitSlots.exhaust.ports[0];
const fromPort = new Vector3();
scan(cases, ['coolant_hoses', 'coolant_reservoir', 'thermostat', 'fuel_hose', 'header'], {}, {
  // The extension ends inside the sleeve, beyond the cylinder head casting.
  'coolant_hoses × cylinder_head': point => Math.abs(point.z-waterOutlet.z) < .008
    && Math.hypot(point.x-waterOutlet.x,point.y-waterOutlet.y) < .009,
  'coolant_hoses × water_pump_cover': point => point.distanceToSquared(vitSystemPorts.pumpWater) < .023**2,
  // Include the mounting ears and pipe collar at the exhaust flange.
  'header × cylinder_head': point => {
    fromPort.subVectors(point,L.exhaustPort);
    const axial = fromPort.dot(outletDir);
    return axial>-.003 && axial<.021 && fromPort.lengthSq()-axial**2 < .036**2;
  },
});

for (const end of ['front', 'rear']) {
  const disc = objects.get(`${end}_disc`);
  const face = disc.userData.thickness / 2;
  const z = disc.position.z;
  // Use 11 phases so the wheel samples are not spaced at bobbin intervals.
  for (let step = 0; step < 11; step++) {
    const pose = { [`${end}WheelAngle`]: step * 2 * Math.PI / 11 };
    model.pose({ ...BikeModel.defaultState(), ...pose });
    model.root.updateMatrixWorld(true);
    const rotor = indexParts([`${end}_disc`, `${end}_spokes`, `${end}_abs_ring`]);
    scan(rotor, [`${end}_caliper`, `${end}_brake_pads`], pose, {
      // Pad friction faces are flush with the rotor. Float32 rounding at the
      // common face should not be mistaken for penetration into the rotor.
      [`${end}_brake_pads × ${end}_disc`]: point => Math.abs(Math.abs(point.z-z)-face) <= 1e-6,
    });
  }
}

const driveFixed = indexParts(['frame', 'footpeg_left', 'passenger_peg_left', 'shift_lever', 'sidestand']);
for (let step = 0; step <= 8; step++) {
  const pose = { rearTravel: model.geometry.rearTravel * step / 8, rearWheelAngle: -.031 * step };
  scan(driveFixed, ['drive_chain', 'rear_sprocket'], pose);
  const movingStructure = indexParts(['swingarm', 'chain_guard', 'rear_axle']);
  scan(movingStructure, ['drive_chain', 'rear_sprocket'], pose);
}

for (const [pair, contact] of contacts) console.error(`${pair}: ${JSON.stringify(contact)}`);
model.dispose();
assert.equal(contacts.size, 0, `${contacts.size} assembly pairs intersect in tested poses`);
console.log('Vitpilen assembled clearance passed');
