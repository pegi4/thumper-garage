// Triangle BVH adapted from fz6-clearance-test.mjs. Test the assembled bike
// so the frame, engine and each moving assembly use the production transforms.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Ray, Vector3 } from 'three';
import bike from '../src/bikes/vit401g2.js';
import { BikeModel } from '../src/core/bike-model.js';
import { setDetail } from '../src/core/primitives.js';

if (process.argv.includes('--low')) setDetail(.4);
const model = bike.build();
const objects = new Map(model.parts.map(({ id, object }) => [id, object]));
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

function tree(tris) {
  const box = new Box3();
  for (const t of tris) box.union(t.box);
  if (tris.length<=12) return { box, tris };
  const size=box.getSize(new Vector3());
  const axis=size.x>size.y && size.x>size.z ? 'x' : size.y>size.z ? 'y' : 'z';
  const pivot=box.min[axis]+box.max[axis], left=[], right=[];
  for (const t of tris) (t.box.min[axis]+t.box.max[axis]<pivot ? left:right).push(t);
  if (!left.length || !right.length) return { box, tris };
  return {box, left:tree(left),right:tree(right)};
}
function intersect(a,b,permitted=()=>false) {
  if (!a.box.intersectsBox(b.box)) return;
  if (!a.tris) return intersect(a.left,b,permitted)||intersect(a.right,b,permitted);
  if (!b.tris) return intersect(a,b.left,permitted)||intersect(a,b.right,permitted);
  for (const x of a.tris) for (const y of b.tris) {
    if (!x.box.intersectsBox(y.box)) continue;
    const point = edgeContact(x.vertices,y.vertices,permitted)||edgeContact(y.vertices,x.vertices,permitted);
    if (point) return point;
  }
}
function index(id) {
  const tris = [];
  eachTriangle(id,t=>tris.push(t));
  assert.ok(tris.length,id);
  return tree(tris);
}

const failures=new Map();
const cache=new Map();
let pose;
function setPose(state,changed=[]) {
  pose=state;
  model.pose({...BikeModel.defaultState(),...pose});
  model.root.updateMatrixWorld(true);
  for (const id of changed) cache.delete(id);
}
function get(id) {
  if (!cache.has(id)) cache.set(id,index(id));
  return cache.get(id);
}
function clear(a,b,permitted) {
  const pair=a+' × '+b;
  if (failures.has(pair)) return;
  const point=intersect(get(a),get(b),permitted);
  if (point) {
    failures.set(pair,pose);
    console.error(pair,pose,point.toArray().map(x=>+x.toFixed(5)));
  }
}
function sweep(moving,obstacles) {
  for (const a of moving) for (const b of obstacles) clear(a,b);
}
function joins(a,b) {
  assert.ok(intersect(get(a),get(b)),a+' disconnected from '+b);
}

setPose({});
const cases=['crankcase_left','crankcase_right','clutch_cover','clutch_basket','stator_cover','water_pump_cover','oil_filter_cover'];
const intake=['airbox','airbox_lid','air_filter','throttle_body','intake_manifold'];
const shields=['tank_cover_l','tank_cover_r','radiator_trim_l','radiator_trim_r'];
const fuel=['fuel_tank',...shields];
const horn=['horn','horn_bracket'];
const front=['front_tire','front_fender','front_brake_hose','front_abs_sensor_lead'];
const fork=['fork_outer_left','fork_outer_right','triple_lower'];
const head=['headlight','signals_front','speedometer','instrument_mount'];
const cool=['radiator','radiator_fan','radiator_cap'];
const carriers=['passenger_footrest_carrier_left','passenger_footrest_carrier_right','passenger_footpeg_left','passenger_footpeg_right'];
const back=['rear_hugger','rear_tire','chain_guard','rear_brake_hose','rear_abs_sensor_lead'];
const shock=['rear_shock'];
joins('horn','horn_bracket');
joins('horn_bracket','frame');
joins('horn','wire_loom');
sweep(horn,[...cool,...intake,...fuel]);
sweep(['frame'],['thermostat','coolant_hoses','coolant_reservoir','radiator_fan']);
sweep(['header','belly_pan'],[...cases,'frame',...cool]);
sweep(['header','exhaust_clamp'],['belly_pan']);
sweep(['oxygen_sensor_upstream','oxygen_sensor_downstream'],['frame','coolant_hoses','coolant_reservoir']);
sweep(['rear_hugger'],['chain_guard']);
sweep(['rocker_intake','rocker_exhaust','valve_cover'],[...intake,'fuel_tank','frame']);
sweep(intake,['frame','fuel_tank']);
sweep(['fuel_pump'],['seat',...intake]);
joins('header','exhaust_gasket');
joins('intake_manifold','cylinder_head');
joins('airbox','intake_manifold');
joins('header','exhaust_clamp');
joins('exhaust_clamp','muffler');
for(const end of ['front','rear']) joins(end+'_rim',end+'_tire');

// Vary wheel phase to test moving spokes and encoder screws against fixed hardware.
for (const travel of [0,.025,.05,.075,.1,.125,.15]) {
  const angle=-travel*29;
  setPose({rearTravel:travel,rearWheelAngle:angle,sidestand:travel/.15,shiftPedal:travel/.075-1},
    [...back,...shock,'swingarm','rear_rim','rear_abs_ring','rear_abs_sensor','rear_caliper','rear_brake_pads','drive_chain','sidestand','shift_rod','shift_lever','shift_arm']);
  sweep(back,carriers);
  clear('rear_hugger','subframe');
  sweep(['swingarm'],[...carriers,'rear_brake_reservoir']);
  sweep(['rear_rim'],['rear_caliper','rear_brake_pads']);
  clear('rear_abs_ring','rear_abs_sensor');
  sweep(['rear_tire'],['subframe','plate_holder','seat','tail','swingarm','rear_hugger','chain_guard','rear_brake_hose','rear_abs_sensor_lead','drive_chain','muffler']);
  sweep(['drive_chain'],['frame','stator_cover','shift_shaft','chain_guard','rear_hugger','sidestand']);
  sweep(shock,[...intake,...fuel,'subframe','main_harness','rear_brake_reservoir','rear_brake_hose','rear_master_hose']);
  sweep(['sidestand'],['shift_rod','shift_lever','shift_arm','muffler','rear_tire','fuel_tank']);
  for (const lock of [0,-16,16,-32,32]) {
    setPose({steer:lock*Math.PI/180,frontTravel:travel,frontWheelAngle:angle,frontBrake:1,clutch:1},
      [...front,...fork,...head,'front_rim','front_right_caliper','front_abs_ring',
        'front_abs_sensor','clutch_cable','front_master_hose','clutch_lever','front_brake_lever','handlebar']);
    sweep(front,[...horn,...cool,...fuel,...head,...fork,'header','belly_pan']);
    sweep([...head,...fork,'clutch_cable','front_master_hose','clutch_lever','front_brake_lever','handlebar'],[...horn,...fuel]);
    sweep(['front_tire'],['frame','front_fender','front_brake_hose','front_abs_sensor_lead','front_master_hose']);
    sweep(['front_master_hose','clutch_cable'],fork);
    sweep(['front_right_caliper'],['front_rim','front_fender','fork_outer_right']);
    clear('front_abs_ring','front_abs_sensor');
  }
}
assert.equal(failures.size,0);
console.log('Vitpilen Gen 2 assembled clearances passed.');
