// Isolated chassis contract. No renderer, other Fazer assemblies or catalogue needed.
import assert from 'node:assert/strict';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles } from '../src/core/primitives.js';
import { makeLayout, V } from '../src/bikes/fz6/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/fz6/chassis.js';

const b = new BikeModel({id:'fz6',name:'Fazer'}), L = makeLayout();
const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
  b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
const ctx = {b,L,part,C:{frame:'#c4c6c7',rims:'#999b9b'}};
buildChassis(ctx);
const r = b.rig;
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.swingarmPivot.copy(L.pivot);
b.onPose = state => poseChassis(state,ctx);
const near = (a,v,tol=1e-6) => assert.ok(Math.abs(a-v)<tol,a+' vs '+v);
const world = node => node.getWorldPosition(V(0,0));
const obj = name => b.partById.get(name).object;
const rest = ctx.shock.userData.length;
near(world(r.frontWheel).distanceTo(L.frontAxle),0);
near(world(r.rearWheel).distanceTo(L.rearAxle),0);
near(L.headTop.x+L.headTop.y*Math.tan(L.rake)-L.WB,.0975);
near(L.forkZ*2,.21);
near(ctx.chain.userData.links,118);
for (const [part,radius] of [['front_left_disc',.149],['front_right_disc',.149],['rear_disc',.1225]]) {
  near(obj(part).userData.radius,radius);
  near(obj(part).userData.thickness,.005);
}
for (const p of b.parts) {
  assert.ok(p.info.massKg>0 && countTriangles(p.object)>0,p.id);
  p.object.traverse(o=>{
    if (o.isMesh) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite),p.id);
  });
}
// Sample mesh vertices against swept tyre cylinders and the two stanchions.
// These tests intentionally include the space inside the wheel rims.
function clearance(id,ref,sdf) {
  let min = Infinity;
  const v = V(0,0);
  obj(id).traverse(o=>{
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const m = ref.matrixWorld.clone().invert().multiply(o.matrixWorld);
    for (let i=0;i<pos.count;i++) {
      v.fromBufferAttribute(pos,i).applyMatrix4(m);
      min = Math.min(min,sdf(v));
    }
  });
  assert.ok(min>.001,id+' clearance '+min);
  return min;
}
function tyre(radius,halfWidth) {
  return v => Math.max(Math.abs(v.z)-halfWidth,Math.hypot(v.x,v.y)-radius);
}
let stroke, forkGap = Infinity, chainGap = Infinity;
near(r.forkSlider.localToWorld(ctx.frontLeftCaliperLocal.clone()).distanceTo(L.frontBanjo(-1)),0,.00001);
near(r.forkSlider.localToWorld(ctx.frontRightCaliperLocal.clone()).distanceTo(L.frontBanjo(1)),0,.00001);
near(r.swingarm.localToWorld(ctx.rearCaliperLocal.clone()).distanceTo(L.rearBanjo),0,.00001);
for (let lock=-35;lock<=35;lock+=5) {
  let prev = rest;
  for (let i=0;i<=13;i++) {
    const travel = i*.010;
    b.pose({steer:lock*Math.PI/180,frontTravel:travel,rearTravel:travel,
      frontWheelAngle:-i*2.7,rearWheelAngle:-i*2.4});
    b.root.updateMatrixWorld(true);
    if (!i) forkGap = Math.min(forkGap,clearance('frame',r.steer,
      v=>Math.hypot(v.x-L.offset,Math.abs(v.z)-L.forkZ)-.0215));
    if (!lock) {
      for (const id of ['swingarm','rear_shock','subframe','centerstand','sidestand']) {
        clearance(id,r.rearWheel,tyre(L.rR,.090));
      }
      for (const id of ['fork_outer_right','fork_inner_right','triple_lower']) {
        clearance(id,r.frontWheel,tyre(L.rF,.060));
      }
      // Distance between chain centreline and pivot, less boss and link radii.
      const m = r.swingarm.matrixWorld.clone().invert().multiply(ctx.chain.matrixWorld);
      for (let j=0;j<1024;j++) {
        const p = ctx.chain.pointAt(j/1024*ctx.chain.userData.length).applyMatrix4(m);
        chainGap = Math.min(chainGap,Math.hypot(p.x,p.y)-.026-.0075);
      }
    }
    const rear = world(r.rearWheel);
    near(rear.y,L.rR+travel);
    near(rear.distanceTo(L.pivot),.590);
    near(world(r.frontWheel).distanceTo(world(r.steer)),Math.hypot(L.offset,.715-travel));
    near(world(ctx.shock.upper).distanceTo(L.shockTop),0);
    const length = ctx.shock.userData.length;
    assert.ok(length<=prev+1e-8);
    prev = length;
    stroke = rest-length;
    near(ctx.chainPath.step,.015875,.0001);
    near(r.frontSprocket.rotation.z,-i*2.4*46/16);
  }
  near(stroke,.050,.00025);
}
assert.ok(chainGap>.001);
console.log({parts:b.parts.length,triangles:countTriangles(b.root),stroke,forkGap,chainGap});
