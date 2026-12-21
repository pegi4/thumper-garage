// Offline assembled SX 125 packaging test. Tests mesh triangle intersections
// through sampled steering angles and suspension travel, including hose routing.
import assert from 'node:assert/strict';
import { Box3, Ray, Vector3 } from 'three';
import bike from '../src/bikes/sx125.js';

const model = bike.build();
const { geometry: g } = model;
const cellSize = .025;
const contacts = new Map();

function eachTriangle(id, visit) {
  const part = model.partById.get(id);
  assert.ok(part, `Missing test assembly ${id}`);
  part.object.traverse(mesh => {
    if (!mesh.isMesh || mesh.userData.partId !== id) return;
    const { index, attributes: { position } } = mesh.geometry;
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
      const vertices = [0, 1, 2].map(j => new Vector3()
        .fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(mesh.matrixWorld));
      visit(vertices, new Box3().setFromPoints(vertices));
    }
  });
}

function eachCell(box, visit) {
  const min = box.min.clone().divideScalar(cellSize).floor();
  const max = box.max.clone().divideScalar(cellSize).floor();
  for (let x = min.x; x <= max.x; x++) {
    for (let y = min.y; y <= max.y; y++) {
      for (let z = min.z; z <= max.z; z++) visit(`${x},${y},${z}`);
    }
  }
}

function indexParts(ids) {
  const grid = new Map();
  for (const id of ids) {
    eachTriangle(id, (vertices, box) => {
      const triangle = { id, vertices, box };
      eachCell(box, key => {
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(triangle);
      });
    });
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

function scan(grid, moving, pose, permitted = () => false) {
  model.pose(pose);
  model.root.updateMatrixWorld(true);
  const found = new Set();
  for (const id of moving) {
    eachTriangle(id, (vertices, box) => {
      eachCell(box, key => {
        for (const triangle of grid.get(key) ?? []) {
          const pair = `${id} × ${triangle.id}`;
          if (found.has(pair) || !box.intersectsBox(triangle.box)) continue;
          const point = edgeContact(vertices, triangle.vertices, permitted)
            ?? edgeContact(triangle.vertices, vertices, permitted);
          if (!point) continue;
          found.add(pair);
          const data = contacts.get(pair) ?? { count: 0, firstPose: pose, point: point.toArray().map(n => +n.toFixed(5)) };
          data.count++;
          contacts.set(pair, data);
        }
      });
    });
  }
}

const frontFixed = indexParts(['radiator', 'radiatorShroud_right', 'radiatorShroud_left', 'header', 'fuel_tank']);
const frontMoving = ['frontFender', 'headlightMask', 'fork_outer_left', 'fork_outer_right',
  'fork_inner_left', 'fork_inner_right', 'fork_guard_left', 'fork_guard_right', 'front_tire', 'front_brake_hose'];
for (const steer of [-.68, -.51, -.34, -.17, 0, .17, .34, .51, .68]) {
  for (const fraction of [0, .25, .5, .75, 1]) {
    scan(frontFixed, frontMoving, { steer, frontTravel: fraction * g.frontTravel });
  }
}
console.log('SX 125 front steering and suspension sweep complete (45 poses)');

const rearFixed = indexParts(['header', 'muffler', 'exhaust_clamp', 'heat_shield', 'muffler_protection',
  'silencer_protection', 'airbox', 'battery', 'battery_holder', 'main_harness',
  'rearFender', 'tailTidy', 'tailPanel_left', 'tailPanel_right']);
for (let step = 0; step <= 8; step++) {
  scan(rearFixed, ['swingarm', 'rear_brake_hose', 'shock_arm', 'rear_caliper', 'rear_tire'],
    { steer: 0, frontTravel: 0, rearTravel: g.rearTravel * step / 8 });
}
console.log('SX 125 rear suspension sweep complete (9 poses)');

const engineCases = indexParts(['clutch_cover', 'crankcase_right', 'crankcase_left', 'cylinder',
  'cylinder_head', 'stator_cover']);
const thermostat = new Vector3(.796, .602, .055);
const pumpInlet = new Vector3(.800, .446, .091);
const clutchArm = new Vector3(.586, .519, .096);
const rest = { steer: 0, frontTravel: 0, rearTravel: 0 };
// Hose ends meet the engine stubs. The release cable plugs into its stop.
scan(engineCases, ['coolant_hoses'], rest, point =>
  point.distanceToSquared(thermostat) < .02 ** 2 || point.distanceToSquared(pumpInlet) < .02 ** 2);
scan(engineCases, ['control_cables_lower'], rest, point => point.distanceToSquared(clutchArm) < .013 ** 2);
console.log('SX 125 engine hose and cable routes checked');

for (const [pair, contact] of contacts) console.error(`${pair}: ${JSON.stringify(contact)}`);
model.dispose();
assert.equal(contacts.size, 0, `${contacts.size} assembly pairs intersect in the tested poses`);
console.log('SX 125 assembled clearance passed');
