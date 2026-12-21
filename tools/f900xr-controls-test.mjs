import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles, setDetail } from '../src/core/primitives.js';
import { makeLayout, V } from '../src/bikes/f900xr/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/f900xr/chassis.js';
import { buildControls, poseControls, f900xrDisplay, instrumentAspect } from '../src/bikes/f900xr/controls.js';

const low=process.argv.includes('--low');
if (low) setDetail(.35);
const b=new BikeModel({id:'f900xr',name:'F 900 XR controls fixture'}), L=makeLayout();
const part=(id,name,group,object,explode,desc,material,massKg,parent=b.root)=>
  b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
const ctx={b,L,part,C:{}};
buildChassis(ctx);
const chassisParts=b.parts.length;
buildControls(ctx);
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.swingarmPivot.copy(L.pivot);
b.onPose=s=>{ poseChassis(s,ctx); poseControls(s,b,ctx); };
const object=id=>b.partById.get(id).object;
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}, tolerance ${tol}`);
const rootPoint=(node,v)=>b.root.worldToLocal(node.localToWorld(v.clone()));
const face=object('speedometer').getObjectByName('tft_face');
const texture=face.material.map;
assert.ok(texture.isDataTexture);
near(Math.hypot(...object('speedometer').userData.activeArea),.1651);
assert.equal(object('speedometer').parent,b.root);
const data=texture.image.data.slice();
assert.equal(face.userData.instrument.odometer, null);
assert.equal(face.userData.instrument.trip, null);
assert.equal(face.userData.instrument.fuel, null);
b.pose({trip:1609.344});
assert.equal(face.userData.instrument.trip,'1.6');
b.pose({rpm:8150,speed:20,gear:3,abs:true,highBeam:true,turnLeft:true,odometer:605});
assert.equal(face.userData.instrument.speed,72);
assert.equal(face.userData.instrument.gear,3);
assert.equal(face.userData.instrument.rpm,8150);
assert.deepEqual(face.userData.instrument.lamps,[true,true,false,false,false,true,false,false]);
assert.ok(data.some((x,i)=>x!==texture.image.data[i]));
b.setInstrumentUnits(2.236936,'mph');
b.pose({blink:false});
assert.equal(face.userData.instrument.speed,45);
assert.equal(face.userData.instrument.unit,'mph');
assert.equal(face.userData.instrument.trip,'1.0');
assert.equal(face.userData.instrument.lamps[0],false);
b.pose({ignition:false});
assert.equal(face.userData.instrument.ignition,false);
assert.ok(face.userData.instrument.lamps.every(v=>!v));
const stoppedVersion=texture.version;
b.pose({throttle:1});
assert.equal(texture.version,stoppedVersion);
assert.ok(b.rig.throttleGrip.rotation.z< -1.2);

const expected=['grip_left','grip_right','front_brake_lever','clutch_lever','rear_brake_pedal',
  'abs_modulator','rear_brake_reservoir','front_abs_sensor_lead','rear_abs_sensor_lead',
  'front_master_hose','front_abs_output','front_brake_hose_left','front_brake_hose_right',
  'rear_brake_hose','rear_master_hose','throttle_loom','clutch_cable','multicontroller',
  'throttle_sensor','footpeg_left','footpeg_right','passenger_footpeg_left','passenger_footpeg_right',
  'mirror_left','mirror_right','shift_lever','shift_arm','shift_rod'];
assert.ok(expected.every(id=>b.partById.has(id)));
assert.ok(!b.parts.some(p=>/hand.?guard|throttle.+cable/.test(p.id)));
for (const p of b.parts.slice(chassisParts)) {
  assert.ok(p.info.massKg>0 && countTriangles(p.object)>0,p.id);
  p.object.traverse(o=>{
    if (o.isMesh) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite),p.id);
  });
}

const ends={
  front_brake_hose_left:[b.rig.forkSlider,ctx.frontLeftCaliperLocal],
  front_brake_hose_right:[b.rig.forkSlider,ctx.frontRightCaliperLocal],
  rear_brake_hose:[b.rig.swingarm,ctx.rearCaliperLocal],
  front_abs_sensor_lead:[object('front_abs_sensor'),V(.032,-.021,-.021)],
  rear_abs_sensor_lead:[object('rear_abs_sensor'),V(.006,.006,.003)],
};
const pivot=object('rear_brake_pedal');
const clevis=new Vector3().fromArray(pivot.userData.clevis);
const rod=(b.rig.extra.pushrod);
const shiftRod=object('shift_rod');
const shiftRest=shiftRod.scale.y;
const expectedDisplay=object('speedometer').position.clone();
const tyreSdf=(p,r,w)=>Math.max(Math.abs(p.z)-w,Math.hypot(p.x,p.y)-r);
let wheelGap=Infinity;
for (const lock of [-33,-22,-11,0,11,22,33]) for (let n=0;n<=17;n++) {
  b.pose({steer:lock*Math.PI/180,frontTravel:n*.01,rearTravel:n*.172/17,
    frontBrake:n/17,rearBrake:n/17,clutch:n/17,shiftPedal:n/8.5-1});
  b.root.updateWorldMatrix(true,true);
  near(object('speedometer').position.distanceTo(expectedDisplay),0);
  near(rootPoint(pivot,clevis).distanceTo(rootPoint(rod,V(.548,.255,.171))),0,.002);
  near(shiftRod.scale.y,shiftRest,1e-5);
  for (const [id,[node,endpoint]] of Object.entries(ends)) {
    const hose=object(id);
    const guides=hose.userData.guides;
    near(guides.at(-1).distanceTo(rootPoint(node,endpoint)),0);
    const tyre=id.startsWith('front')?b.rig.frontWheel:b.rig.rearWheel;
    const r=id.startsWith('front')?L.rF:L.rR, w=id.startsWith('front')?.060:.090;
    const m=tyre.matrixWorld.clone().invert().multiply(hose.matrixWorld);
    const p=V(0,0);
    const vertices=hose.geometry.attributes.position;
    for (let i=0;i<vertices.count;i++) {
      p.fromBufferAttribute(vertices,i).applyMatrix4(m);
      wheelGap=Math.min(wheelGap,tyreSdf(p,r,w));
    }
  }
  near(object('front_master_hose').userData.guides[0].distanceTo(rootPoint(ctx.steered,ctx.controls.right.port)),0);
  near(object('clutch_cable').userData.guides.at(-1).distanceTo(V(.775,.481,.156)),0);
}
assert.ok(wheelGap>.001,`Tyre to hose clearance ${wheelGap}`);

const texts=[];
let fills=0;
const g={beginPath(){},moveTo(){},lineTo(){},closePath(){},setTransform(){},
  clearRect(){},fillRect(){fills++;},fill(){},stroke(){},fillText(value){texts.push(value);}};
const canvas={width:400,height:240,getContext:()=>g};
const display=f900xrDisplay(canvas,8500,9000);
near(canvas.width/canvas.height,instrumentAspect);
assert.equal(display(58,8650,3,'mph',{rideMode:'rain',abs:true}),true);
assert.ok(texts.includes('58')&&texts.includes('3')&&texts.includes('mph')&&texts.includes('ABS'));
assert.equal(display(58,8650,3,'mph',{rideMode:'rain',abs:true}),false);
assert.ok(fills>0);
canvas.width=800;
assert.equal(display(58,8650,3,'mph',{rideMode:'rain',abs:true}),true);
const triangles=b.parts.slice(chassisParts).reduce((sum,p)=>sum+countTriangles(p.object),0);
console.log(`F 900 XR controls (${low?'low':'full'}, ${triangles} triangles) passed 126 steering/suspension poses, minimum line-to-tyre clearance ${(1000*wheelGap).toFixed(1)} mm`);
