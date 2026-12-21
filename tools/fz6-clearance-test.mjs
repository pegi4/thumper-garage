// CPU-only mesh packaging checks at rest and through the suspension/steering range.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Ray, Vector3 } from 'three';
import bike from '../src/bikes/fz6.js';
import { BikeModel } from '../src/core/bike-model.js';
import { makeLayout } from '../src/bikes/fz6/layout.js';
import { setDetail } from '../src/core/primitives.js';

if (process.argv.includes('--low')) setDetail(.4);
const L = makeLayout();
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
for (const end of ['front','rear']) {
  joins(end+'_rim',end+'_valve');
  joins(end+'_rim',end+'_tire');
  joins(end+'_rim',end+'_axle');
}
for (const side of ['left','right']) {
  joins('fork_outer_'+side,'front_axle');
  joins('fork_outer_'+side,'front_'+side+'_caliper');
  joins('fork_inner_'+side,'triple_lower');
  joins('fork_inner_'+side,'triple_top');
  joins('frame','footpeg_'+side);
  joins('subframe','passenger_peg_'+side);
}
// Verify all five mount interfaces individually, and no contact outside their bosses.
for (const [id,p,sides] of [['case_upper',L.frontMount,[-1,1]],['case_lower',L.rearMount,[-1,1]],
  ['cylinder_head',L.headMount,[-1]]]) {
  const boss=q=>{
    const seat=id==='case_lower' ? .1395 : id==='cylinder_head' ? .1635 : q.z>0 ? .169 : .157;
    const depth=id==='cylinder_head' ? .0025 : .001;
    return Math.hypot(p.x-q.x,p.y-q.y)<=.018001 &&
      Math.abs(q.z)>=seat-1e-6 && Math.abs(q.z)<=seat+depth+1e-6;
  };
  for (const side of sides) {
    assert.ok(intersect(get('frame'),get(id),q=>!(boss(q) && side*q.z>0)),id+' mount '+side);
  }
  clear('frame',id,q=>boss(q) && sides.includes(Math.sign(q.z)));
}
sweep(['frame'],['cylinder_block','ignition_cover','clutch_cover','intake_manifold','throttle_body']);
joins('frame_hardware','swingarm_pivot_bolt');
for (const id of ['subframe','frame_hardware','centerstand','sidestand']) joins('frame',id);
joins('rear_rim','rear_sprocket');
joins('rear_axle','swingarm');
joins('rear_caliper','swingarm');
joins('rear_shock','swingarm');
joins('rear_shock','frame_hardware');
joins('rear_hugger','swingarm');
joins('header','exhaust_catalyst');
joins('exhaust_catalyst','exhaust_link');
joins('exhaust_link','muffler');
joins('header','exhaust_gasket');
joins('exhaust_gasket','cylinder_head');
const exhaust=['header','exhaust_catalyst','exhaust_link','muffler','exhaust_clamp','silencer_protection'];
const cases=['case_upper','case_lower','sump','ignition_cover','clutch_cover','alternator_cover','cylinder_block','oil_filter','water_pump'];
const cooling=['radiator','radiator_trim','radiator_fan','radiator_cap','coolant_hoses','coolant_reservoir'];
sweep(exhaust,[...cases,...cooling,'frame','centerstand','sidestand','footpeg_right','passenger_peg_right']);
clear('header','cylinder_head',p=>L.exhaustPorts.some(port=>p.distanceTo(port)<.033));
clear('rear_axle','rear_caliper');
clear('swingarm','swingarm_pivot_bolt');
clear('shift_lever','sidestand');
for (const id of ['front_left','front_right','rear']) {
  const end=id==='rear'?'rear':'front';
  joins(id+'_disc',end+'_rim');
  joins(id+'_caliper',id+'_brake_pads');
  joins(id+'_disc',id+'_brake_pads');
}
console.log('Fazer structural attachments and exhaust checked');
cache.clear();

// Eleven phases avoid aliasing the five spokes and ten floating buttons.
const wheels=['front_left_disc','front_right_disc','rear_disc','front_rim','rear_rim','rear_sprocket'];
for (let i=0;i<11;i++) {
  const angle=-i*Math.PI*2/11;
  setPose({frontWheelAngle:angle,rearWheelAngle:angle},wheels);
  for (const id of ['front_left','front_right','rear']) {
    const end=id==='rear'?'rear':'front';
    const disc=id+'_disc', pads=id+'_brake_pads', caliper=id+'_caliper';
    const rotor=objects.get(disc), z=rotor.position.z;
    // The lining contacts the two steel faces. Neither backing plate may enter the swept disc.
    clear(disc,pads,p=>Math.abs(Math.abs(p.z-z)-.0025)<1e-6);
    clear(disc,caliper);
    sweep([disc,end+'_rim'],end==='rear'?['swingarm','rear_hugger']:['fork_outer_left','fork_outer_right','front_fender']);
    sweep([end+'_rim'],[pads,caliper]);
  }
  clear('rear_sprocket','swingarm');
}
console.log('Fazer brake and spoke sweep complete');
cache.clear();

const rear=['swingarm','rear_hugger','rear_tire','rear_caliper','rear_shock','rear_sprocket','drive_chain','front_sprocket'];
for (let step=0;step<=8;step++) {
  setPose({rearTravel:.13*step/8,rearWheelAngle:-.073*step},[...rear,'rear_axle']);
  sweep(rear,[...cases,...exhaust,'subframe','rear_fender','coolant_reservoir','centerstand','sidestand',
    'passenger_peg_left','passenger_peg_right','footpeg_left','footpeg_right','shift_lever']);
  sweep(['rear_tire','drive_chain'],['swingarm','rear_hugger','frame','rear_axle','rear_shock']);
  clear('rear_tire','drive_chain');
  clear('rear_tire','rear_caliper');
  // The rotating pivot collars abut the inner faces of the two frame bosses.
  clear('swingarm','frame',p=>Math.abs(Math.abs(p.z)-.133)<1e-6 &&
    Math.hypot(p.x-L.pivot.x,p.y-L.pivot.y)<.026001);
}
console.log('Fazer swingarm and chain sweep complete');
cache.clear();

const slider=['fork_outer_left','fork_outer_right','front_fender','front_tire','front_left_caliper','front_right_caliper'];
const upper=['fork_inner_left','fork_inner_right','triple_top','triple_lower','handlebar','grip_left','grip_right',
  'front_brake_lever','clutch_lever','bar_end_left','bar_end_right','front_master_cylinder','clutch_perch'];
const fairing=['fairing_left','fairing_right','fairing_upper','mirror_left','mirror_right','fairing_stay',
  'windscreen','speedometer','fuel_tank','headlight_left','headlight_right'];
for (let lock=-35;lock<=35;lock+=7) {
  const steer=lock*Math.PI/180;
  for (const t of [0,.5,1]) {
    setPose({steer,frontTravel:.13*t,frontBrake:t,clutch:t},[...upper,...slider]);
    if (t===0) {
      sweep(upper,[...fairing,...cooling,'header']);
      sweep(['fork_inner_left','fork_inner_right'],['frame']);
    } else sweep(['front_brake_lever','clutch_lever'],fairing);
    sweep(slider,[...cooling,...fairing,'header','triple_lower','frame']);
    sweep(['front_tire'],['front_fender','fork_inner_left','fork_inner_right','fork_outer_left','fork_outer_right']);
  }
}
console.log('Fazer 35° lock and fork sweep complete');
model.dispose();
assert.equal(failures.size,0,'Unexpected assembly contacts');
