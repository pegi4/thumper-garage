import assert from 'node:assert/strict';
import { Triangle, Matrix4 } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import * as P from '../src/core/primitives.js';
import { makeLayout, V } from '../src/bikes/sx125/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/sx125/chassis.js';

const near = (a,b,eps=1e-7) => assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);
const world = node => node.getWorldPosition(V(0,0));
const same = (a,b) => near(a.distanceTo(b),0);

// The entire rear tyre fits in a sphere about the axle. Reject even face
// interiors inside that envelope, ignoring triangles outside the tyre width.
function checkClearance(node,wheel) {
  const tri = new Triangle(), axle = V(0,0), point = V(0,0);
  const corners = [tri.a,tri.b,tri.c];
  const inverse = wheel.matrixWorld.clone().invert();
  node.traverse(o => {
    if (!o.isMesh) return;
    const m = new Matrix4().multiplyMatrices(inverse,o.matrixWorld);
    const {index,attributes:{position}} = o.geometry;
    for (let i=0;i<(index?.count ?? position.count);i+=3) {
      for (let j=0;j<3;j++) corners[j].fromBufferAttribute(position,index ? index.getX(i+j) : i+j).applyMatrix4(m);
      if (Math.min(tri.a.z,tri.b.z,tri.c.z)>.065 || Math.max(tri.a.z,tri.b.z,tri.c.z)<-.065) continue;
      tri.closestPointToPoint(axle,point);
      assert.ok(point.length()>.3069+.005,node.name);
    }
  });
}

for (const detail of [1,.4]) {
  P.setDetail(detail);
  const L = makeLayout(), b = new BikeModel({id:'sx125',name:'SX 125'});
  const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
    b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
  const ctx = {b,L,part,C:{frame:'#171717',rims:'#161616',secondary:'#131111',primary:'#d92d31'}};
  const get = id => b.partById.get(id).object;
  b.geometry.swingarmPivot.copy(L.pivot);
  b.geometry.rearAxle.copy(L.rearAxle);
  buildChassis(ctx);
  b.onPose = s => poseChassis(s,ctx);
  b.pose();
  const r = b.rig, ex = r.extra;
  same(world(r.frontWheel),V(1.43,.2959));
  same(world(r.rearWheel),V(0,.3069));
  same(world(r.swingarm),L.pivot);
  same(world(r.frontSprocket),L.countershaft);
  near(world(r.frontWheel).x-world(r.rearWheel).x,1.43);
  for (const [key,radius,disc] of [['front',.2959,.15],['rear',.3069,.11]]) {
    const tyre = get(key+'_tire');
    let max = 0;
    tyre.traverse(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i=0;i<p.count;i++) max = Math.max(max,Math.hypot(p.getX(i),p.getY(i)));
    });
    near(max,radius);
    near(get(key+'_disc').userData.radius,disc);
  }
  for (const side of ['left','right']) {
    const tube = get('fork_inner_'+side).getObjectByName('innerTube');
    tube.geometry.computeBoundingBox();
    near(tube.geometry.boundingBox.max.x,.0205,.0003);
  }
  const front = get('front_sprocket'), rear = get('rear_sprocket');
  assert.equal(front.userData.teeth,13);
  assert.equal(rear.userData.teeth,62);
  near(rear.position.z,L.countershaft.z);
  near(ctx.chain.userData.rearPitchRadius,rear.userData.pitchRadius);
  let length = Infinity;
  for (let i=0;i<=30;i++) {
    const t = i/30;
    b.pose({rearTravel:.210*t,frontTravel:.240*t,rearWheelAngle:-5*t,frontWheelAngle:-6*t});
    b.root.updateMatrixWorld(true);
    for (const id of ['swingarm','shock_arm','link_rods']) checkClearance(get(id),r.rearWheel);
    const axle = world(r.rearWheel);
    near(axle.y,.3069+.21*t);
    near(axle.distanceTo(L.pivot),L.rearAxle.distanceTo(L.pivot));
    same(world(r.frontWheel),L.frontAxle.clone().addScaledVector(V(-Math.sin(L.rake),Math.cos(L.rake)),.24*t));
    same(world(ctx.shock.upper),L.shockTop);
    same(world(ex.shock),ex.shockArm.localToWorld(ctx.linkage.eye.clone()));
    same(ex.linkRods.localToWorld(V(ctx.linkage.rod,0)),ex.shockArm.localToWorld(ctx.linkage.link.clone()));
    assert.ok(ctx.shock.userData.length<length);
    length = ctx.shock.userData.length;
    near(r.frontSprocket.rotation.z,-5*t*62/13);
    near(r.rearWheel.rotation.z,-5*t);
    same(world(rear),axle.clone().setZ(-.095));
    const tangent = ctx.chain.pointAt(0);
    near(Math.hypot(axle.x-tangent.x,axle.y-tangent.y),rear.userData.pitchRadius);
    ctx.chain.children.forEach(o => assert.ok(o.instanceMatrix.array.every(Number.isFinite)));
  }
  b.pose({steer:.42,frontTravel:0,rearTravel:0});
  near(world(r.frontWheel).distanceTo(L.headTop),L.frontAxle.distanceTo(L.headTop));
  same(world(r.rearWheel),L.rearAxle);
  b.root.updateMatrixWorld(true);
  let meshes = 0;
  b.root.traverse(o => {
    assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name);
    if (!o.isMesh) return;
    meshes++;
    for (const attr of Object.values(o.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite),o.name);
  });
  console.log({detail,meshes,triangles:P.countTriangles(b.root),parts:b.parts.length});
}
