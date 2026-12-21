// Isolated structural assembly test. No browser, displays, or audio context required.
import assert from 'node:assert/strict';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles } from '../src/core/primitives.js';
import { V, makeLayout } from '../src/bikes/vit401g1/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/vit401g1/chassis.js';

const b = new BikeModel({id:'vit401g1',name:'Vitpilen 401'});
const L = makeLayout(), r = b.rig;
const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
  b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
const ctx = {b,L,part,C:{frame:'#242427',rims:'#876657'}};
buildChassis(ctx);
const get = id => b.partById.get(id).object;
const pos = o => o.getWorldPosition(V());
const near = (a,b,tol=1e-6) => assert(Math.abs(a-b)<tol, a+' vs '+b);
r.engine = b.node('engine',b.root,L.crank.toArray());
b.geometry.rearAxle.copy(L.rearAxle);
b.geometry.swingarmPivot.copy(L.pivot);
b.onPose = s => poseChassis(s,ctx);
b.finalize();
near(pos(r.frontWheel).x,1.357);
near(pos(r.frontWheel).y,.293);
near(pos(r.rearWheel).y,.306);
near(ctx.shock.userData.length,.304);
near(get('rear_sprocket').position.z,L.countershaft.z);
near(ctx.chain.position.z,L.countershaft.z);
assert.equal(ctx.chain.userData.links,118);
assert(get('front_disc').position.z<0 && get('rear_disc').position.z>0);
assert(ctx.frontCaliperLocal.z<0 && ctx.rearCaliperLocal.z>0);

function vertices(id,node,callback) {
  const inverse = node.matrixWorld.clone().invert();
  const v = V();
  get(id).traverse(o => {
    if (!o.isMesh) return;
    const m = inverse.clone().multiply(o.matrixWorld);
    const p = o.geometry.attributes.position;
    for (let i=0;i<p.count;i++) callback(v.fromBufferAttribute(p,i).applyMatrix4(m));
  });
}
for (const [prefix,node,dia,radius] of [['front',r.frontWheel,.320,L.rF],['rear',r.rearWheel,.230,L.rR]]) {
  for (const [suffix,target] of [['disc',dia/2],['tire',radius]]) {
    let outer = 0;
    vertices(prefix+'_'+suffix,node,v=>{ outer = Math.max(outer,Math.hypot(v.x,v.y)); });
    near(outer,target,.0003);
  }
}

// Check against a conservative full-width cylindrical tyre envelope.
let clearance = Infinity, previous = Infinity;
for (let i=0;i<=10;i++) {
  const travel = .142*i/10, roll = -i*.72;
  b.pose({rearTravel:travel,frontTravel:travel,steer:.32*Math.sin(i),rearWheelAngle:roll,frontWheelAngle:roll});
  b.root.updateMatrixWorld(true);
  near(pos(r.rearWheel).y,.306+travel);
  near(r.forkSlider.position.y,travel);
  near(r.frontSprocket.rotation.z,3*roll);
  near(pos(ctx.shock.upper).distanceTo(L.shockTop),0);
  near(pos(ctx.shock.lower).distanceTo(r.swingarm.localToWorld(ctx.eye.clone())),0);
  assert(ctx.shock.userData.length<previous);
  previous = ctx.shock.userData.length;
  assert(previous>ctx.shock.userData.minLength);
  near(ctx.chain.userData.length/118,.015875,.0001);
  for (const [node,radius,width,ids] of [
    [r.rearWheel,.306,.150,['swingarm','rear_shock','chain_guard','subframe','frame']],
    [r.frontWheel,.293,.110,['fork_outer_left','fork_outer_right','triple_lower','frame']],
  ]) {
    for (const id of ids) vertices(id,node,({x,y,z})=>{
      const radial = Math.hypot(x,y);
      const gap = Math.max(radial-radius,Math.abs(z)-width/2,.2159-radial);
      assert(gap>0,id+' touches tyre at '+travel+' m compression');
      clearance = Math.min(clearance,gap);
    });
  }
}
console.log('Vitpilen chassis passed', {parts:b.parts.length,triangles:countTriangles(b.root),
  minTyreGapMm:(clearance*1000).toFixed(1),compressedShockMm:(previous*1000).toFixed(1)});
