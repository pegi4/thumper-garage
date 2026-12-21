// Exercise the actual Vitpilen chassis and cockpit without a browser or canvas.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { vit401g1 } from '../src/data/vit401g1.js';
import { makeLayout, V } from '../src/bikes/vit401g1/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/vit401g1/chassis.js';
import { buildControls, poseControls, vitDisplay } from '../src/bikes/vit401g1/controls.js';

const near = (a,b,tolerance=1e-6) => assert(Math.abs(a-b)<tolerance,`${a} vs ${b}`);
const close = (position,expected) => near(position.distanceTo(expected),0);
const point = o => o.getWorldPosition(V(0,0));
function hoseEnd(mesh,end) {
  const pos = mesh.geometry.attributes.position;
  const {radialSegments} = mesh.geometry.parameters;
  const start = end ? pos.count-radialSegments-1 : 0;
  const center = V(0,0);
  for (let i=0;i<radialSegments;i++) center.add(V(0,0).fromBufferAttribute(pos,start+i));
  return mesh.localToWorld(center.multiplyScalar(1/radialSegments));
}

for (const C of vit401g1.colors) {
  const b = new BikeModel({id:'vit401g1',name:'Vitpilen 401'}), L = makeLayout();
  const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
    b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
  const ctx = {b,L,C,S:vit401g1,part};
  buildChassis(ctx);
  const firstControl = b.parts.length;
  buildControls(ctx);
  const get = id => b.partById.get(id).object;
  const {rig} = b;
  rig.engine = b.node('engine',b.root,L.crank.toArray());
  b.geometry.rearAxle.copy(L.rearAxle);
  b.geometry.swingarmPivot.copy(L.pivot);
  b.onPose = s => { poseChassis(s,ctx); poseControls(s,b,ctx); };
  b.finalize();

  const lamp = get('headlight'), brakeLine = get('front_brake_hose'), rearLine = get('rear_brake_hose');
  const frontFeed = get('front_master_hose'), clutchLine = get('clutch_cable');
  const display = get('speedometer').getObjectByName('lcd_face');
  const texture = display.material.map;
  const displayState = display.userData.instrument;
  assert(texture.isDataTexture);
  assert.equal(displayState.gear,0);
  assert.equal(displayState.telltales,2|8|32);
  near(ctx.headlight.x,1.224);
  near(ctx.headlight.y,.868);
  assert(ctx.controls.grip.z>.28 && ctx.controls.grip.z<.34);
  for (const id of ['headlight','speedometer','mirror_left','mirror_right','clipon_left','clipon_right','front_indicator_left','front_indicator_right']) {
    assert.equal(get(id).parent,ctx.steered);
  }
  for (const p of b.parts.slice(firstControl)) {
    const bounds = new THREE.Box3().setFromObject(p.object);
    assert(bounds.min.toArray().every(Number.isFinite),p.id);
    assert(bounds.max.toArray().every(Number.isFinite),p.id);
  }
  const unchangedV = brakeLine.geometry.attributes.position.version;
  const unchangedTexture = texture.version;
  b.pose();
  assert.equal(brakeLine.geometry.attributes.position.version,unchangedV);
  assert.equal(texture.version,unchangedTexture);
  const restLamp = point(lamp), frontPosition = brakeLine.geometry.attributes.position;
  const rearPosition = rearLine.geometry.attributes.position;
  const leftTip = ctx.controls.left.bladePivot.localToWorld(V(.025,-.006,-.145));
  const rightTip = ctx.controls.right.bladePivot.localToWorld(V(.025,-.006,.150));
  b.pose({throttle:1,frontBrake:1,clutch:1,speed:14,rpm:vit401g1.engine.limiter_rpm,gear:3,turnLeft:true,highBeam:true});
  near(ctx.controls.right.gripPivot.rotation.z,-1.26);
  const leftPulled = ctx.controls.left.bladePivot.localToWorld(V(.025,-.006,-.145));
  const rightPulled = ctx.controls.right.bladePivot.localToWorld(V(.025,-.006,.150));
  assert(leftPulled.x<leftTip.x && rightPulled.x<rightTip.x);
  assert.deepEqual([displayState.speed,displayState.gear,displayState.tach,displayState.telltales],[50,3,12,1|4|16]);
  assert(texture.version>unchangedTexture);
  assert.equal(ctx.controls.signalGlow[0].emissiveIntensity,1.8);
  assert.equal(ctx.controls.signalGlow[1].emissiveIntensity,0);
  b.setInstrumentUnits(2.236936,'mph');
  b.pose();
  assert.deepEqual([displayState.speed,displayState.unit],[31,'mph']);

  // Check endpoints after top rotation, fork compression, arm compression and a
  // transformed model root. Moving hoses keep the same GPU vertex buffers.
  b.root.position.set(-4,.88,2.1);
  b.root.rotation.set(.24,.81,-.14);
  b.root.scale.setScalar(1.09);
  for (const steer of [-.47,0,.47]) for (const travel of [0,.071,.142]) {
    b.pose({steer,frontTravel:travel,rearTravel:travel,frontWheelAngle:-1,rearWheelAngle:2});
    assert.equal(brakeLine.geometry.attributes.position,frontPosition);
    assert.equal(rearLine.geometry.attributes.position,rearPosition);
    close(hoseEnd(brakeLine,true),rig.forkSlider.localToWorld(ctx.frontCaliperLocal.clone()));
    close(hoseEnd(rearLine,true),rig.swingarm.localToWorld(ctx.rearCaliperLocal.clone()));
    close(hoseEnd(brakeLine,false),b.root.localToWorld(V(.823,.674,-.012)));
    close(hoseEnd(rearLine,false),b.root.localToWorld(V(.770,.674,.036)));
    close(hoseEnd(frontFeed,false),ctx.steered.localToWorld(ctx.controls.right.perchPort.clone()));
    close(hoseEnd(frontFeed,true),b.root.localToWorld(V(.823,.674,-.036)));
    close(hoseEnd(clutchLine,false),ctx.steered.localToWorld(ctx.controls.left.perchPort.clone()));
    close(hoseEnd(clutchLine,true),b.root.localToWorld(V(.721,.450,.121)));
    const lampLocal = b.root.worldToLocal(point(lamp));
    if (steer===0) close(lampLocal,restLamp);
    else assert(lampLocal.distanceTo(restLamp)>.06);
  }
  b.pose({ignition:false,turnLeft:false});
  assert.equal(displayState.telltales,0);
  assert.equal(ctx.controls.runningMaterial.emissiveIntensity,0);
  b.dispose();
  console.log(`Vitpilen controls passed for ${C.name} (${b.parts.length-firstControl} cockpit parts)`);
}

// Browser drawing contract without a DOM. The same renderer serves HUD callers.
const canvasCalls = [];
const canvas = {width:380,height:290,getContext: () => ({
  setTransform: (...args) => canvasCalls.push(args),
  createLinearGradient: () => ({addColorStop() {}}),
  clearRect() {}, beginPath() {}, arc() {}, fill() {}, fillRect() {},
  save() {},translate() {},rotate() {},restore() {},
  fillText: (...args) => canvasCalls.push(args),
})};
const draw = vitDisplay(canvas);
assert(draw(64,5200,3,'km/h'));
assert(!draw(64.2,5201,3,'km/h'));
assert(draw(64,5200,3,'km/h',{turnLeft:true}));
assert(draw(40,5200,3,'mph'));
assert(canvasCalls.some(([value]) => value==='mph'));
