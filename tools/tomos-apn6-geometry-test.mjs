// Run directly with Node, no WebGL context or image downloads required.
import assert from 'node:assert/strict';
import { Vector3, Box3, Triangle } from 'three';
import bike from '../src/bikes/tomos_apn6.js';
import { GearHighlight } from '../src/ui/dyno-highlight.js';
import { apn6 } from '../src/data/tomos-apn6.js';
import { apnSlots } from '../src/bikes/tomos_apn6/workshop.js';
import { countTriangles } from '../src/core/primitives.js';

const model=bike.build();
const {rig,geometry,root}=model;
const world=node=>node.getWorldPosition(new Vector3());
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} differs from ${y}`);
const part=id=>model.partById.get(id).object;
const triangles=countTriangles(root),calls=model.pickables().length;
// The dyno X-ray adds two overlays to these calls.
assert.ok(calls<=148 && triangles<280000);
assert.equal(part('drive_chain').userData.links,94);
assert.ok(Math.abs(part('drive_chain').userData.length-94*.0127)<.003);
near(world(rig.frontWheel).distanceTo(world(rig.rearWheel)),1.18);
near(world(rig.frontWheel).y,.285);
near(world(rig.rearWheel).y,.285);
const axis=new Vector3(0,1,0).applyQuaternion(rig.steer.quaternion);
near(world(rig.steer).x-world(rig.steer).y*axis.x/axis.y-geometry.wheelbase,.085);
for(const mesh of model.pickables()) {
  assert.ok(model.partById.has(mesh.userData.partId));
  for(const name of ['position','normal']) assert.ok(mesh.geometry.attributes[name].array.every(Number.isFinite));
}
const size=new Box3().setFromObject(root,true).getSize(new Vector3());
const tdc=world(rig.piston);
model.pose({crankAngle:Math.PI});
near(world(rig.piston).distanceTo(tdc),.043);
for(let i=0;i<=36;i++) {
  model.pose({crankAngle:Math.PI*2*i/36,gear:i%5,clutch:i/36,rearWheelAngle:-i});
  near(world(rig.piston).distanceTo(world(rig.conrod)),.09);
  near(rig.frontSprocket.rotation.z,-i*34/12);
  near(part('cooling_fan').parent.rotation.z,-Math.PI*2*i/36);
}

// Dyno X-ray must illuminate only the selected pair, with both overlays
// remaining attached to their own gear through motion and explosion.
const glow=new GearHighlight();
const main=part('mainshaft').parent;
const output=part('countershaft').parent;
const pairs=new Set();
const {ratios,final_drive:finalDrive}=apn6.transmission;
const finalRatio=finalDrive.rear/finalDrive.front;
assert.equal(ratios.length,4);
let wheel=model.state.rearWheelAngle;
for(let gear=1;gear<=4;gear++) {
  const drive=part('main_gear_'+gear);
  const driven=part('counter_gear_'+gear);
  const objects=GearHighlight.gearObjects(model,gear);
  assert.equal(objects.length,2);
  assert.equal(objects[0],drive);
  assert.equal(objects[1],driven);
  objects.forEach(o=>pairs.add(o));
  assert.equal(glow.set(model,gear),2);
  const overlays=[...glow.overlays];
  assert.ok(calls+overlays.length<=150);
  const prior=main.rotation.z;
  model.pose({gear,clutch:0});
  near(main.rotation.z,prior);
  // A selected output gear locks to its shaft. Idle gears keep turning.
  const phases=ratios.map((_,i)=>part('counter_gear_'+(i+1)).parent.rotation.z);
  wheel-=.125;
  model.pose({rearWheelAngle:wheel});
  near(output.rotation.z,wheel*finalRatio);
  const ratio=(main.rotation.z-prior)/(.125*finalRatio);
  assert.ok(Math.abs(ratio*5.19/ratios[gear-1]-1)<.001);
  phases.forEach((phase,i)=>{
    const delta=part('counter_gear_'+(i+1)).parent.rotation.z-phase;
    if(i===gear-1) near(delta,0);
    else assert.ok(Math.abs(delta)>1e-4);
  });
  model.setExplode(1);
  objects.forEach((o,i)=>{
    const mesh=overlays[i].parent;
    assert.equal(mesh.parent,o);
    assert.equal(mesh.geometry,overlays[i].geometry);
    assert.equal(mesh.userData.partId,o.userData.partId);
    assert.ok(o.position.length()>0);
  });
  assert.equal(model.pickables().length,calls);
  model.setExplode(0);
  glow.clear();
  assert.equal(glow.overlays.length,0);
  assert.ok(overlays.every(o=>o.parent===null));
}
assert.equal(pairs.size,8);
const phase=main.rotation.z;
model.pose({gear:0});
near(main.rotation.z,phase);
model.pose({crankAngle:model.state.crankAngle+1});
near(main.rotation.z-phase,1/5.19);
near(output.rotation.z,wheel*finalRatio);
assert.equal(glow.set(model,0),0);
glow.clear();
glow.mat.dispose();

// Sample the tyre centre plane and shoulders at both suspension limits.
// The modelled blocks reach 290 mm at the crown and 288 mm at 18 mm out.
function clearance(node,ids) {
  const centre=world(node), tri=new Triangle(),closest=new Vector3();
  let min=Infinity;
  for(const id of ids) part(id).traverse(mesh=>{
    if(!mesh.isMesh) return;
    const {index,attributes:{position}}=mesh.geometry;
    const vertex=(p,i)=>p.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
    for(let i=0;i<(index?.count??position.count);i+=3) {
      vertex(tri.a,i);vertex(tri.b,i+1);vertex(tri.c,i+2);
      for(const z of [-.018,0,.018]) {
        const sample=centre.clone();sample.z+=z;
        tri.closestPointToPoint(sample,closest);
        if(Math.abs(closest.z-sample.z)<.007) min=Math.min(min,closest.distanceTo(sample)-(z?.288:.29));
      }
    }
  });
  return min;
}
let front=Infinity,rear=Infinity;
for(const travel of [0,.03,.06]) {
  model.pose({steer:0,frontTravel:travel,rearTravel:travel});
  root.updateMatrixWorld(true);
  near(world(rig.frontWheel).distanceTo(geometry.frontAxle),travel);
  near(world(rig.rearWheel).y,.285+travel);
  front=Math.min(front,clearance(rig.frontWheel,['front_fender','bottom_triple_clamp']));
  rear=Math.min(rear,clearance(rig.rearWheel,['frame_backbone','rear_fender']));
  for(const steer of [-.45,.45]) {
    model.pose({steer});
    root.updateMatrixWorld(true);
    for(const id of ['clutch_cable','throttle_cables','front_brake_cable']) {
      assert.ok(part(id).children[0].geometry.attributes.position.array.every(Number.isFinite));
    }
  }
}

// Outline points measured in the 1986 leaflet cameras, in metres. The two
// views disagree by up to 25 mm, so this guards shape and not a tolerance.
model.pose({steer:0,frontTravel:0,rearTravel:0});
root.updateMatrixWorld(true);
const extent=id=>new Box3().setFromObject(part(id),true);
const spans=[
  ['fuel_tank','x',.515,.861],['fuel_tank','y',.553,.823],['seat','x',-.049,.379],['seat','y',.667,.826],
  ['silencer','x',-.143,.428],['rear_rack','x',-.336,.214],['handlebar','y',.8,1.03],
];
for(const [id,axis,low,high] of spans) {
  const box=extent(id);
  assert.ok(Math.abs(box.min[axis]-low)<.025,`${id} starts at ${box.min[axis]}`);
  assert.ok(Math.abs(box.max[axis]-high)<.025,`${id} ends at ${box.max[axis]}`);
}
assert.ok(Math.abs(size.x-1.82)<.015,'Overall length must stay near the published 1820 mm');

// The stand, brake cable and footrest bar once ran through the tyre or pipe.
function surfacePoints(id) {
  const points=[];
  part(id).traverse(mesh=>{
    if(!mesh.isMesh) return;
    const position=mesh.geometry.attributes.position;
    for(let i=0;i<position.count;i++) points.push(new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
  });
  return points;
}
const inTyre=p=>Math.abs(p.z)<.034 && Math.hypot(p.x-geometry.rearAxle.x,p.y-geometry.rearAxle.y)<.291;
const pipe=surfacePoints('exhaust_header').filter(p=>p.z>.1 && p.x>.4 && p.x<.45);
const pipeLow=Math.min(...pipe.map(p=>p.y));
for(const sidestand of [0,.5,1]) {
  model.pose({sidestand});
  root.updateMatrixWorld(true);
  for(const id of ['center_stand','rear_brake_link']) assert.equal(surfacePoints(id).filter(inTyre).length,0,id+' cuts the rear tyre');
}
model.pose({sidestand:0});
root.updateMatrixWorld(true);
assert.ok(Math.max(...surfacePoints('footpegs').filter(p=>p.z>.1 && p.z<.133).map(p=>p.y))<pipeLow,'Footrest bar must pass under the exhaust');

// Control cables once stopped short of the controls and hung in the air.
// Every cable end must meet its fitting, also with the controls worked.
function gap(from,to) {
  const boxed=[];
  part(to).traverse(mesh=>{
    if(!mesh.isMesh) return;
    const {index,attributes:{position}}=mesh.geometry;
    for(let i=0;i<(index?.count??position.count);i+=3) {
      const [a,b,c]=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(mesh.matrixWorld));
      boxed.push([new Triangle(a,b,c),new Box3().setFromPoints([a,b,c])]);
    }
  });
  const closest=new Vector3();
  let min=Infinity;
  for(const p of surfacePoints(from)) for(const [tri,box] of boxed) {
    if(box.distanceToPoint(p)<min) min=Math.min(min,tri.closestPointToPoint(p,closest).distanceTo(p));
  }
  return min;
}
const joints=[
  ['clutch_cable','switchgear_left'],['clutch_cable','clutch_cover'],
  ['front_brake_cable','throttle_housing'],['front_brake_cable','front_brake_plate'],['front_brake_cable','front_brake_arm'],
  ['throttle_cables','throttle_housing'],['throttle_cables','carburettor'],
  ['rear_brake_link','rear_brake_arm'],['rear_brake_link','rear_brake_plate'],['rear_brake_link','rear_brake_pedal'],
];
let looseEnd=0;
for(const pose of [{},{steer:.6,frontTravel:.06,rearTravel:.06},{steer:-.6,frontBrake:1,rearBrake:1,clutch:1}]) {
  model.pose({steer:0,frontTravel:0,rearTravel:0,frontBrake:0,rearBrake:0,clutch:0,...pose});
  root.updateMatrixWorld(true);
  for(const [from,to] of joints) {
    const loose=gap(from,to);
    looseEnd=Math.max(looseEnd,loose);
    assert.ok(loose<.0025,`${from} ends ${(loose*1000).toFixed(1)} mm from ${to}`);
  }
  const damper=Math.min(...surfacePoints('rear_shock_lower_left').map(p=>-p.z));
  const guard=Math.max(...surfacePoints('chain_guard').filter(p=>p.x>.02 && p.x<.2).map(p=>-p.z));
  assert.ok(damper>guard,'Left damper must stand clear of the chain guard');
}
model.pose({steer:0,frontTravel:0,rearTravel:0,frontBrake:0,rearBrake:0,clutch:0});
root.updateMatrixWorld(true);

// Alternative exhausts start at the header end and vent at the shell rim.
const outletOf=kind=>new Vector3(...apnSlots.exhaust.apply({visual:{kind}},{register() {}}).outlet);
const ringCentre=(id,pick)=>{
  const box=new Box3().setFromPoints(surfacePoints(id).filter(pick));
  return box.getCenter(new Vector3());
};
const headerEnd=Math.min(...surfacePoints('exhaust_header').filter(p=>p.z>.1).map(p=>p.x));
assert.ok(outletOf('straight').distanceTo(ringCentre('exhaust_header',p=>p.x<headerEnd+.002 && p.z>.1))<.003);
assert.ok(outletOf('insert').distanceTo(ringCentre('silencer',p=>p.x<-.138))<.004);

model.setExplode(1);
for(const p of model.parts) near(p.object.position.distanceTo(p.basePos),p.explodeLocal.length());
model.setExplode(0);
for(const p of model.parts) near(p.object.position.distanceTo(p.basePos),0);
console.log({parts:model.parts.length,calls,triangles,size:size.toArray(),front,rear,looseEnd});
assert.ok(front>0 && rear>0);
model.dispose();
