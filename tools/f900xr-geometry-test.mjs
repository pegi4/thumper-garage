// Production K84 assembly. Metres, nominal tyres, estimated rider contact points.
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import bike from '../src/bikes/f900xr.js';
import { BikeModel } from '../src/core/bike-model.js';
import { setDetail } from '../src/core/primitives.js';

if (process.argv.includes('--low')) setDetail(.4);
const b=bike.build(), r=b.rig, g=b.geometry;
const object=id=>b.partById.get(id).object;
const world=o=>o.getWorldPosition(new Vector3());
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}`);
function pose(state) {
  b.pose({...BikeModel.defaultState(),shiftPedal:0,...state});
  b.root.updateMatrixWorld(true);
}
pose({});
assert.equal(b.parts.length,215);
assert.equal(b.partById.size,215);
near(g.wheelbase,1.521);
near(g.frontWheelRadius,.2999);
near(g.rearWheelRadius,.3149);
near(g.frontTravel,.170);
near(g.rearTravel,.172);
near(g.frontAxle.distanceTo(world(r.frontWheel)),0);
near(g.rearAxle.distanceTo(world(r.rearWheel)),0);
near(g.seat.y,.825);
assert.equal(g.headlightMount,'frame');
for (const [id,p] of [['headlight',g.headlight],['taillight',g.tailLight],['silencer_end_cap',g.exhaustOutlet],
  ['seat',g.seat],['footpeg_right',g.footpeg],['grip_right',g.grip],
  ['footpeg_left',g.footpeg.clone().setZ(-g.footpeg.z)],['grip_left',g.grip.clone().setZ(-g.grip.z)]]) {
  const box=new Box3().setFromObject(object(id),true);
  assert.ok(box.distanceToPoint(p)<.004,id);
}
const rest=new Map(b.parts.map(({id,object})=>[id,object.matrixWorld.clone()]));
const fixed=['headlight','signals_front','meter_loom','windscreen','speedometer','radiator','seat','footpeg_right'];
const moving=['front_sprocket','rear_sprocket','front_rim','rear_rim','shift_arm','shift_lever','shift_rod',
  'rear_brake_pedal','front_brake_lever','clutch_lever','grip_right','crankshaft','piston_1'];
const chains=[];
for (const id of ['drive_chain','cam_chain','pump_chain']) {
  object(id).traverse(o=>{if(o.isInstancedMesh) chains.push([o,o.instanceMatrix.array.slice()]);});
}
assert.ok(chains.length>=3);
const arm=g.rearAxle.distanceTo(g.swingarmPivot);
const rodLength=object('shift_rod').scale.y;
for (const lock of [-33,0,33]) for (let i=0;i<=17;i++) {
  const t=i/17, roll=-5*t;
  pose({steer:lock*Math.PI/180,frontTravel:t*.17,rearTravel:t*.172,frontWheelAngle:-6*t,rearWheelAngle:roll,
    crankAngle:4*t,gear:3,clutch:t,frontBrake:t,rearBrake:t,throttle:t,shiftPedal:2*t-1});
  for (const id of fixed) assert.ok(object(id).matrixWorld.equals(rest.get(id)),id);
  near(world(r.rearWheel).y,g.rearWheelRadius+t*.172);
  near(world(r.rearWheel).distanceTo(g.swingarmPivot),arm);
  near(world(r.frontWheel).distanceTo(world(r.steer)),Math.hypot(.031,.760-t*.17));
  near(r.frontSprocket.rotation.z,roll*44/17);
  near(object('shift_rod').scale.y,rodLength);
}
for (const id of moving) assert.ok(!object(id).matrixWorld.equals(rest.get(id)),id);
for (const [mesh,initial] of chains) assert.notDeepEqual(mesh.instanceMatrix.array,initial);
b.setExplode(1);
b.root.updateMatrixWorld(true);
for (const id of fixed) assert.ok(!object(id).matrixWorld.equals(rest.get(id)),id);
b.setExplode(0);
pose({});
for (const [id,matrix] of rest) {
  object(id).matrixWorld.elements.forEach((v,i)=>near(v,matrix.elements[i]));
}
for (const [mesh,initial] of chains) assert.deepEqual(mesh.instanceMatrix.array,initial);
console.log('F 900 XR assembled anchors, travel, driveline and reassembly passed.');
