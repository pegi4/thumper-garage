// Isolated chassis contract. No renderer, other Vitpilen assemblies or catalogue needed.
import assert from 'node:assert/strict';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles, setDetail } from '../src/core/primitives.js';
import { makeLayout, V } from '../src/bikes/vit401g2/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/vit401g2/chassis.js';

if (process.argv.includes("--low")) setDetail(.45);
const b = new BikeModel({id:'vit401g2',name:'Vitpilen'}), L = makeLayout();
const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
  b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
const ctx = {b,L,part,C:{frame:'#171716',rims:'#171719'}};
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
near(L.headTop.x+L.headTop.y*Math.tan(L.rake)-L.WB,.095,.0005);
near(L.forkZ*2,.186);
near(ctx.chain.userData.links,118);
near(L.WB,1.368);
near(rest,.326);
near(L.rakeDeg,24);
near(L.seatH,.820);
assert.ok(L.chainZ<-.085 && L.shockBottom.z>0);
assert.ok(!b.partById.has('front_left_disc'));
for (const end of ['front','rear']) {
  const carrier = end==='front' ? r.forkSlider : r.swingarm;
  assert.equal(obj(end+'_abs_ring').parent,r[end+'Wheel']);
  assert.equal(obj(end+'_abs_sensor').parent,carrier);
}
for (const [part,radius] of [['front_right_disc',.160],['rear_disc',.120]]) {
  assert.ok(obj(part).position.z>0);
  near(obj(part).userData.radius,radius);
  near(obj(part).userData.mounts,part==='rear_disc' ? 5 : 6);
  near(obj(part).userData.thickness,part==='rear_disc' ? .005 : .0045);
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
let stroke, beamGap=Infinity, forkGap = Infinity, chainGap = Infinity;
near(r.forkSlider.localToWorld(ctx.frontRightCaliperLocal.clone()).distanceTo(L.frontBanjo),0);
near(r.swingarm.localToWorld(ctx.rearCaliperLocal.clone()).distanceTo(L.rearBanjo),0);
for (let lock=-32;lock<=32;lock+=2) {
  let prev = rest;
  for (let i=0;i<=15;i++) {
    const travel = i*.010;
    b.pose({steer:lock*Math.PI/180,frontTravel:travel,rearTravel:travel,
      frontWheelAngle:-i*2.7,rearWheelAngle:-i*2.4});
    b.root.updateMatrixWorld(true);
    if (!i) forkGap = Math.min(forkGap,clearance('frame',r.steer,
      v=>Math.hypot(v.x-L.offset,Math.abs(v.z)-L.forkZ)-.028));
    if (!lock) {
      for(const id of ['frame','subframe','swingarm']) {
        clearance(id,r.extra.shock,v=>Math.max(.045-v.y,v.y-ctx.shock.userData.length+.045,
          Math.hypot(v.x,v.z)-.039));
      }
      for (const id of ['swingarm','rear_shock','subframe','sidestand']) {
        clearance(id,r.rearWheel,tyre(L.rR,.075));
      }
      for (const id of ['fork_outer_right','fork_inner_right','triple_lower']) {
        clearance(id,r.frontWheel,tyre(L.rF,.055));
      }
      // Signed distance to the two straight runs in stationary bike space.
      const centre=world(r.rearWheel), {frontPitchRadius:rf,rearPitchRadius:rr}=ctx.chain.userData;
      const dx=L.countershaft.x-centre.x, dy=L.countershaft.y-centre.y;
      const heading=Math.atan2(dy,dx), tangent=Math.acos((rr-rf)/Math.hypot(dx,dy));
      const lines=[heading+tangent,heading-tangent].map(a=>[Math.cos(a),Math.sin(a)]);
      beamGap=Math.min(beamGap,clearance('swingarm',b.root,v=>{
        const z=Math.abs(v.z-L.chainZ)-.008;
        if(z>.01) return z;
        const distances=lines.map(([x,y])=>Math.abs((v.x-centre.x)*x+(v.y-centre.y)*y-rr));
        return Math.max(z,Math.min(...distances)-.0075);
      }));
      // Distance between chain centreline and pivot, less boss and link radii.
      const m = r.swingarm.matrixWorld.clone().invert().multiply(ctx.chain.matrixWorld);
      for (let j=0;j<1024;j++) {
        const p = ctx.chain.pointAt(j/1024*ctx.chain.userData.length).applyMatrix4(m);
        chainGap = Math.min(chainGap,Math.hypot(p.x,p.y)-.020-.0075);
      }
    }
    near(ctx.frontUnsprung.localToWorld(L.frontAxle.clone()).distanceTo(world(r.frontWheel)),0);
    near(ctx.rearUnsprung.localToWorld(L.rearAxle.clone()).distanceTo(world(r.rearWheel)),0);
    const rear = world(r.rearWheel);
    near(rear.y,L.rR+travel);
    near(rear.distanceTo(L.pivot),L.pivot.distanceTo(L.rearAxle));
    near(world(r.frontWheel).distanceTo(world(r.steer)),Math.hypot(L.offset,.728-travel));
    near(world(ctx.shock.upper).distanceTo(L.shockTop),0);
    const length = ctx.shock.userData.length;
    assert.ok(length<=prev+1e-8);
    prev = length;
    stroke = rest-length;
    near(ctx.chainPath.step,.015875,.0001);
    near(r.frontSprocket.rotation.z,-i*2.4*43/14);
  }
  assert.ok(stroke>.035);
}
assert.ok(chainGap>.001);
console.log({parts:b.parts.length,triangles:countTriangles(b.root),stroke,forkGap,chainGap,beamGap});
