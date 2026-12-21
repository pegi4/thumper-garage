// Run directly with Node, no WebGL context or image downloads required.
import assert from 'node:assert/strict';
import { Vector3, Box3, Triangle } from 'three';
import bike from '../src/bikes/tomos_apn6.js';
import { GearHighlight } from '../src/ui/dyno-highlight.js';
import { apn6 } from '../src/data/tomos-apn6.js';
import { countTriangles } from '../src/core/primitives.js';

const model=bike.build();
const {rig,geometry,root}=model;
const world=node=>node.getWorldPosition(new Vector3());
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} differs from ${y}`);
const part=id=>model.partById.get(id).object;
const triangles=countTriangles(root),calls=model.pickables().length;
assert.ok(calls<=150 && triangles<300000);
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
// The tread envelope narrows beyond the central band.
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
        if(Math.abs(closest.z-sample.z)<.007) min=Math.min(min,closest.distanceTo(sample)-(z?.282:.286));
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
model.setExplode(1);
for(const p of model.parts) near(p.object.position.distanceTo(p.basePos),p.explodeLocal.length());
model.setExplode(0);
for(const p of model.parts) near(p.object.position.distanceTo(p.basePos),0);
console.log({parts:model.parts.length,calls,triangles,size:size.toArray(),front,rear});
assert.ok(front>0 && rear>0);
model.dispose();
