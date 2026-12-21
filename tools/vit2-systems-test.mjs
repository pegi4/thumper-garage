// Adapted from vit-clearance-test.mjs. Sweep real front meshes against the
// engine systems while steering and compressing the fork.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Ray, Vector3 } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { setDetail,countTriangles } from '../src/core/primitives.js';
import { resolveSlots } from '../src/config/slots.js';
import { vit401g2 as S } from '../src/data/vit401g2.js';
import { buildChassis, poseChassis } from '../src/bikes/vit401g2/chassis.js';
import { singleOptions } from '../src/audio/physical/networks-singles.js';
import { buildEngine,vitHeadWaterSeat } from '../src/bikes/vit401g2/engine.js';
import { coolantRoutes } from '../src/bikes/vit401g2/systems-cooling.js';
import { buildBody } from '../src/bikes/vit401g2/body.js';
import { makeLayout, V } from '../src/bikes/vit401g2/layout.js';
import { buildSystems } from '../src/bikes/vit401g2/systems.js';
import { primary,tail,vit2Slots } from '../src/bikes/vit401g2/workshop.js';

if(process.argv.includes('--low')) setDetail(.5);
const model = new BikeModel({ id:S.id, name:S.name });
const L=makeLayout();
const part=(id,name,group,object,explode,desc,material,massKg,parent=model.root)=>
  model.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
const ctx={b:model,L,S,part,C:S.colors[0],colorIndex:0};
buildChassis(ctx);
buildBody(ctx);
buildEngine({...ctx,add:def=>model.addPart(def)});
const start=model.parts.length;
buildSystems(ctx);
model.geometry.swingarmPivot.copy(L.pivot);
model.geometry.rearAxle.copy(L.rearAxle);
model.geometry.exhaustOutlet.copy(ctx.exhaustOutlet);
model.onPose=s=>poseChassis(s,ctx);
model.completeSlots=vit2Slots;
model.finalize();
model.root.updateMatrixWorld(true);
const systems=model.parts.slice(start);
for (const {id,object} of systems) {
  object.traverse(m=>{
    if(!m.isMesh) return;
    for(const attr of ['position','normal']) assert(m.geometry.attributes[attr].array.every(Number.isFinite),id);
  });
}
console.log(systems.length,'assemblies',systems.reduce((n,p)=>n+countTriangles(p.object),0),'triangles');
const slots=resolveSlots(model);
assert(slots.exhaust.ports[0].pos.equals(L.exhaustPort));
assert(primary.at(-1).equals(L.mufflerIn));
assert(tail.at(-1).equals(L.outlet));
assert(ctx.exhaustOutlet.equals(V(...S.sound.outlet_m)));
assert(coolantRoutes.hot[0].equals(vitHeadWaterSeat));
assert(coolantRoutes.cold.at(-1).equals(V(.946,.395,.079)));
for(const id of [...slots.exhaust.stockNodes,...slots.exhaust.headerNodes,...slots.exhaust.linkNodes]) {
  assert(model.partById.has(id),id);
}
const options=singleOptions('vit401g2');
assert.equal(options.length,4);
for(const option of options) {
  const notes=[];
  const result=slots.exhaust.apply(option,{vis:{kind:option.kind},notes});
  assert.deepEqual(result.hide??[],[]);
  assert.equal(notes.length,option.kind==='stock'?0:1);
}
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

const grid=indexParts(systems.map(p=>p.id));
for(const steer of [-1,-.75,-.5,-.25,0,.25,.5,.75,1]) {
  for(const travel of [0,.5,.9,1]) scan(grid,['front_tire','front_fender','fork_outer_left','fork_outer_right'],
    {steer:steer*L.lockDeg*Math.PI/180,frontTravel:travel*L.frontTravel});
}
for(const rearTravel of [0,.05,.10,.15]) scan(grid,['rear_tire','rear_hugger'],{rearTravel});
scan(indexParts(['radiator','radiator_fan']),['header'],{});
assert.deepEqual(contacts,new Map());
console.log('Vitpilen 401 Gen 2 systems passed 36 front and four rear poses.');
