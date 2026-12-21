// Node-only A35 geometry and rig checks. Run with node tools/tomos-a35-geometry-test.mjs.
import assert from 'node:assert/strict';
import { Vector3, Box3, Triangle, Matrix4 } from 'three';
import bike from '../src/bikes/tomos_a35.js';
import { GearHighlight } from '../src/ui/dyno-highlight.js';
import { countTriangles } from '../src/core/primitives.js';

const model=bike.build();
const {rig,geometry,root}=model;
const world=node=>node.getWorldPosition(new Vector3());
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} differs from ${y}`);
const part=id=>model.partById.get(id).object;
const triangles=countTriangles(root),calls=model.pickables().length;
assert.ok(calls+2<=150 && triangles<300000);
assert.equal(part('drive_chain').userData.links,90);
assert.ok(Math.abs(part('drive_chain').userData.length-90*.0127)<.003);
near(world(rig.frontWheel).distanceTo(world(rig.rearWheel)),1.08);
near(world(rig.frontWheel).y,.259);
near(world(rig.rearWheel).y,.259);
const axis=new Vector3(0,1,0).applyQuaternion(rig.steer.quaternion);
near(world(rig.steer).x-world(rig.steer).y*axis.x/axis.y-geometry.wheelbase,.076);
const size=new Box3().setFromObject(root,true).getSize(new Vector3());
assert.ok(size.x>1.61 && size.x<1.69 && size.y>1.05 && size.y<1.13 && size.z<.68);
for(const mesh of model.pickables()) {
  assert.ok(model.partById.has(mesh.userData.partId));
  for(const name of ['position','normal']) assert.ok(mesh.geometry.attributes[name].array.every(Number.isFinite));
}
near(new Box3().setFromObject(part('silencer_baffle'),true).min.x,geometry.exhaustOutlet.x);
near(new Box3().setFromObject(part('silencer'),true).min.x,-.152);
assert.ok(new Box3().setFromObject(part('silencer'),true).min.z>.05);
assert.ok(new Box3().setFromObject(part('rear_sprocket'),true).max.z<-.03);
const tdc=world(rig.piston);
model.pose({crankAngle:Math.PI});
near(world(rig.piston).distanceTo(tdc),.043);
for(let i=0;i<=36;i++) {
  model.pose({crankAngle:Math.PI*2*i/36,gear:1,clutch:i/36,rearWheelAngle:-i});
  near(world(rig.piston).distanceTo(world(rig.conrod)),.09);
  near(rig.frontSprocket.rotation.z,-i*22/26);
  near(part('clutch_hub_1').parent.rotation.z,-Math.PI*2*i/36);
  near(part('clutch_shoes_1').parent.scale.x,1+.05*(1-i/36));
  near(part('clutch_shoes_2').parent.scale.x,1);
}

const glow=new GearHighlight();
for(const [gear,ratio] of [[1,66/17],[2,53/24]]) {
  const prior=rig.clutchBasket.rotation.z;
  model.pose({gear,clutch:0});
  near(rig.clutchBasket.rotation.z,prior);
  const input=part('main_gear_'+gear).parent,output=part('counter_gear_'+gear).parent;
  const before=input.rotation.z,after=output.rotation.z;
  model.pose({rearWheelAngle:model.state.rearWheelAngle-.5});
  near(input.rotation.z-before,-.5*22/26*72/11*ratio);
  near(output.rotation.z-after,.5*22/26*72/11);
  near(rig.clutchBasket.rotation.z-prior,input.rotation.z-before);
  assert.equal(glow.set(model,gear),2);
  assert.equal(model.pickables().length,calls);
  glow.clear();
}
glow.mat.dispose();

// In wheel space, sample three transverse slices of the tyre, including
// shoulders. Check point-to-triangle distance to the surrounding parts.
function clearance(node,ids) {
  const inv=node.matrixWorld.clone().invert();
  const tri=new Triangle(),closest=new Vector3(),sample=new Vector3();
  let min=Infinity, limiting;
  for(const id of ids) part(id).traverse(mesh=>{
    if(!mesh.isMesh) return;
    const transform=new Matrix4().multiplyMatrices(inv,mesh.matrixWorld);
    const {index,attributes:{position}}=mesh.geometry;
    const vertex=(p,i)=>p.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(transform);
    for(let i=0;i<(index?.count??position.count);i+=3) {
      vertex(tri.a,i);vertex(tri.b,i+1);vertex(tri.c,i+2);
      for(const z of [-.018,0,.018]) {
        sample.z=z;
        tri.closestPointToPoint(sample,closest);
        if(Math.abs(closest.z-z)>.009) continue;
        const gap=closest.distanceTo(sample)-(z?.256:.26);
        if(gap<min) {min=gap; limiting=id}
      }
    }
  });
  assert.ok(min>0 && Number.isFinite(min),limiting+' gap '+min);
  return min;
}
// Compare a mounted cable nipple to its moving brake arm, independent
// of the wheel's own spin. Its nearest sheath vertex is one radius away.
function checkCable(end) {
  const mesh=part(end+'_brake_cable').children[0];
  const cam=model.nodes.get(end+'BrakeCam');
  const tip=cam.localToWorld(new Vector3(0,-.045,0));
  const {position}=mesh.geometry.attributes;
  const p=new Vector3();
  let nearest=Infinity;
  for(let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
    nearest=Math.min(nearest,p.distanceTo(tip));
  }
  assert.ok(nearest<.003,end+' cable offset '+nearest);
}
let front=Infinity,rear=Infinity;
for(const t of [0,.5,1]) {
  const frontTravel=geometry.frontTravel*t,rearTravel=geometry.rearTravel*t;
  model.pose({steer:0,frontTravel,rearTravel,frontBrake:t,rearBrake:t,kick:t,sidestand:t,throttle:t});
  near(world(rig.frontWheel).distanceTo(geometry.frontAxle),frontTravel);
  near(world(rig.rearWheel).y,.259+rearTravel);
  near(rig.throttleGrip.rotation.z,.98*t);
  near(model.nodes.get('frontBrakeCam').rotation.z,-.18*t);
  near(model.nodes.get('rearBrakeCam').rotation.z,.18*t);
  for(const steer of [0,-.45,.45]) {
    model.pose({steer});
    root.updateMatrixWorld(true);
    checkCable('front');
    checkCable('rear');
    for(const [side,z] of [['left',-.098],['right',.098]]) {
      const eye=model.nodes.get('swingarmRest').localToWorld(new Vector3(.036,.261,z));
      near(world(model.nodes.get('lower_'+side)).distanceTo(eye),0);
    }
    front=Math.min(front,clearance(rig.frontWheel,['front_fender','frame','bottom_triple_clamp','cylinder_head','ht_lead','exhaust_header']));
    for(const id of ['rear_brake_cable','throttle_cable','front_brake_cable']) {
      assert.ok(part(id).children[0].geometry.attributes.position.array.every(Number.isFinite));
    }
  }
  rear=Math.min(rear,clearance(rig.rearWheel,['frame','rear_fender','rear_rack','tail_light','swingarm']));
}
model.setExplode(1);
for(const p of model.parts) near(p.object.position.distanceTo(p.basePos),p.explodeLocal.length());
model.setExplode(0);
for(const p of model.parts) near(p.object.position.distanceTo(p.basePos),0);
console.log({parts:model.parts.length,calls,triangles,size:size.toArray(),front,rear});
model.dispose();
