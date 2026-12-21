// Triangle BVH adapted from vit2-clearance-test.mjs. Test real assembled poses.
// These are sampled triangle contacts, not certified minimum gaps or continuous CCD.
// Fender edges, hose guides, guard stays and tray extents are estimated in metres.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Ray, Vector3 } from 'three';
import bike from '../src/bikes/f900xr.js';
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
const ids=s=>s.split(' ');
const front=ids('front_tire front_fender front_brake_hose_left front_brake_hose_right front_abs_sensor_lead');
const fork=ids('fork_outer_left fork_outer_right triple_lower triple_top');
const fuel=ids('fuel_tank tank_cover fairing_L fairing_R radiator_trim_L radiator_trim_R');
const face=ids('fairing_upper headlight windscreen signals_front speedometer meter_mounting_hardware');
const cool=ids('radiator radiator_cap radiator_fan coolant_hoses coolant_reservoir header');
const hands=ids('handlebar clutch_lever front_brake_lever front_master_cylinder grip_left grip_right mirror_left mirror_right');
const lines=ids('front_master_hose clutch_cable switch_loom_left switch_loom_right throttle_loom front_abs_output');
const back=ids('rear_hugger rear_tire chain_guard rear_brake_hose rear_abs_sensor_lead');
const carriers=ids('footrest_carrier_left footrest_carrier_right passenger_footpeg_left passenger_footpeg_right');
setPose({});
for (const end of ['front','rear']) joins(end+'_rim',end+'_tire');
for (const t of [0,1,.5,.25,.75]) {
  const angle=-t*5;
  cache.clear();
  setPose({rearTravel:.172*t,rearWheelAngle:angle,sidestand:t,rearBrake:t,shiftPedal:t*2-1});
  sweep([...back,'swingarm'],[...carriers,'rear_brake_reservoir','rear_master_hose','muffler','exhaust_link']);
  sweep(['rear_rim'],['rear_caliper','rear_brake_pads']);
  sweep(['rear_brake_hose','rear_abs_sensor_lead'],ids('rear_hugger swingarm rear_shock rear_rim rear_disc'));
  sweep(['swingarm'],ids('subframe seat tail battery abs_modulator'));
  sweep(['rear_shock'],ids('battery battery_holder wire_loom rear_hugger drive_chain'));
  sweep(['rear_tire'],ids('rear_caliper rear_abs_sensor rear_shock battery silencer_hanger'));
  sweep(['drive_chain'],ids('rear_brake_hose rear_abs_sensor_lead footrest_carrier_left rear_tire'));
  sweep(['rear_brake_pedal','shift_lever','shift_rod'],ids('centerstand drive_chain exhaust_link exhaust_catalyst'));
  clear('rear_abs_ring','rear_abs_sensor');
  sweep(['rear_tire'],['subframe','plate_holder','seat','tail','swingarm','rear_hugger','chain_guard','rear_brake_hose','rear_abs_sensor_lead','drive_chain']);
  sweep(['drive_chain'],ids('frame alternator_cover selector_shaft chain_guard rear_hugger sidestand centerstand swingarm shift_arm shift_rod'));
  sweep(['rear_shock'],ids('airbox fuel_tank subframe main_harness rear_brake_reservoir rear_brake_hose rear_master_hose abs_modulator'));
  sweep(['sidestand'],ids('shift_rod shift_lever shift_arm muffler rear_tire fuel_tank'));
  for (const lock of [0,-33,33,-24,24,-16,16,-8,8]) {
    setPose({steer:lock*Math.PI/180,frontTravel:.170*t,frontWheelAngle:angle,frontBrake:t,clutch:t},
      [...front,...fork,...hands,...lines,...ids('front_rim front_brake_hose_joint front_left_disc front_right_disc fork_inner_left fork_inner_right front_right_caliper front_left_caliper front_abs_ring front_abs_sensor')]);
    sweep(front,[...cool,...fuel,...face,...fork,'frame']);
    sweep([...fork,...hands,...lines],[...fuel,...face,...cool]);
    sweep(['front_tire'],['front_fender',...front.slice(2),...lines]);
    sweep(lines,fork);
    sweep(['clutch_cable'],ids('cylinder_block cylinder_head valve_cover case_upper'));
    sweep(['front_fender','front_tire'],['meter_loom','front_brake_hose_joint']);
    sweep(['fork_outer_left','fork_outer_right'],['frame','main_harness','wire_loom']);
    sweep([...hands,...lines],['frame']);
    sweep(['front_brake_hose_left','front_brake_hose_right','front_abs_sensor_lead'],ids('front_rim front_fender front_left_disc front_right_disc'));
    sweep([...fork,...hands],['meter_loom']);
    for (const id of ['fork_inner_left','fork_inner_right']) {
      clear('front_tire',id);
      // Slider-mounted mudguard bosses sit on the two axle brackets.
      clear('front_fender',id,p=>model.rig.forkSlider.worldToLocal(p.clone()).y<-.66);
    }
    sweep(['front_tire'],ids('front_left_caliper front_right_caliper'));
    sweep(['front_right_caliper','front_left_caliper'],['front_rim','front_fender',...fork]);
    clear('front_abs_ring','front_abs_sensor');
  }
}
assert.equal(failures.size,0);
console.log('F 900 XR assembled clearances passed.');
