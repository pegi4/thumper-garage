import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { setDetail, countTriangles } from '../src/core/primitives.js';
import { M } from '../src/core/materials.js';
import { buildEngine, poseEngine } from '../src/bikes/sx125/engine.js';
import { makeLayout, V } from '../src/bikes/sx125/layout.js';
import { sx125, sx125ValveTimingDeg } from '../src/data/sx125.js';

const near = (x,y,tol=1e-8) => assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}`);
function build(detail) {
  setDetail(detail);
  const b = new BikeModel({id:'sx125'}), L=makeLayout();
  for(const k of ['steer','forkSlider','frontWheel','swingarm','rearWheel']) b.rig[k]=b.node(k);
  buildEngine({b,L,part:(id,name,group,object,explode,desc,material,massKg,parent) =>
    b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}})});
  b.onPose = s=>poseEngine(s,b,L);
  b.finalize();
  const part=id=>b.partById.get(id).object;
  const r=b.rig, e=r.extra.sx125Engine;
  const pose=deg=>{ b.pose({crankAngle:deg*Math.PI/180}); b.root.updateMatrixWorld(true); };
  const point=object=>object.getWorldPosition(V());
  const axis=b.engineParams.cylinderAxis;
  const pin=part('crankshaft').getObjectByName('crankpin');
  const {ivo,ivc,evo,evc}=sx125ValveTimingDeg;
  const valves=[...r.intakeValves,...r.exhaustValves];
  assert.equal(valves.length,4);
  assert.equal(r.cams.length,2);
  let minGap=Infinity,maxError=0;
  // Measure actual face vertices and the nearest lobe point in the bucket frame.
  const surfaces=valves.map((v,i)=>{
    const kind=i<2?'intake':'exhaust';
    const id=kind+(i%2?'_right':'_left');
    const valve=part('valve_'+id);
    const cam=part('camshaft_'+kind);
    const lobe=cam.children.find(m=>m.material===M.steel);
    const vertices=(mesh,filter)=> {
      const a=mesh.geometry.attributes.position, pts=[];
      for(let j=0;j<a.count;j++) {
        const p=V().fromBufferAttribute(a,j);
        if(filter(p)) pts.push(p);
      }
      assert.ok(pts.length);
      return pts;
    };
    const contact=vertices(lobe,p=>Math.abs(p.z-(i%2?.0114:-.0114))<.0051);
    const face=vertices(valve,p=>Math.abs(p.y)<.00001);
    const bucket=part('bucket_'+id);
    const height=Math.max(...bucket.children.map(mesh=>{
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox.max.y;
    }));
    return {valve,contact,face,height,lobe};
  });
  const matrix = new THREE.Matrix4(), p=V();
  for(let deg=0;deg<=720;deg+=2) {
    pose(deg);
    const wrist=point(r.piston);
    near(point(pin).distanceTo(point(r.conrod)),0);
    near(wrist.distanceTo(point(pin)),.095);
    near(r.conrod.localToWorld(V(0,.095)).distanceTo(wrist),0);
    near(wrist.clone().sub(L.crank).cross(axis).length(),0);
    for(const cam of r.cams) near(cam.rotation.z,-deg*Math.PI/360);
    near(e.balancer.rotation.z,deg*Math.PI/180);
    near(e.basket.rotation.z,deg*Math.PI/180*29/69);
    for(const {valve,contact,face,height,lobe} of surfaces) {
      matrix.copy(valve.matrixWorld).invert().multiply(lobe.matrixWorld);
      let bottom=Infinity;
      for(const pt of contact) bottom=Math.min(bottom,p.copy(pt).applyMatrix4(matrix).y);
      maxError=Math.max(maxError,Math.abs(bottom-height));
      for(const pt of face) {
        const gap=p.copy(pt).applyMatrix4(valve.matrixWorld).sub(wrist).dot(axis)-.022;
        minGap=Math.min(minGap,gap);
      }
    }
  }
  assert.ok(minGap>.001,`Valve gap ${minGap}`);
  assert.ok(maxError<.00003,`Cam gap ${maxError}`);
  pose(0);
  const start=point(r.piston);
  pose(180);
  near(start.distanceTo(point(r.piston)),.047);
  for(const [list,open,close,max] of [[r.intakeValves,ivo,ivc,.007],[r.exhaustValves,evo,evc,.0065]]) {
    for(const [deg,lift] of [[0,0],[open,.001],[(open+close)/2,max],[close,.001]]) {
      pose(deg);
      for(const valve of list) near(-valve.position.y,lift);
    }
  }
  near(point(e.output).distanceTo(V(L.countershaft.x,L.countershaft.y)),0);
  for(let i=0;i<6;i++) {
    const ratio=sx125.transmission.ratios[i];
    b.pose({gear:i+1,rearWheelAngle:-1.3});
    near(e.input.rotation.z,1.3*62/13*ratio);
    for(const [j,g] of e.gears.entries()) {
      near(g.ratio,sx125.transmission.ratios[j]);
      near(g.driving.rotation.z-g.phase+e.input.rotation.z,-g.ratio*(g.driven.rotation.z-g.phi+e.output.rotation.z));
      if(i===j) {
        near(g.driving.rotation.z,g.phase);
        near(g.driven.rotation.z,g.phi);
      }
    }
  }
  b.pose({gear:0,crankAngle:1.5,clutch:1});
  near(e.input.rotation.z,0);
  near(e.pressure.position.z,.0795);
  b.pose(BikeModel.defaultState());
  b.root.updateMatrixWorld(true);
  for(const mount of [L.frontMount,L.rearMount]) {
    const ray=new THREE.Raycaster(mount.clone().add(V(0,0,.2)),V(0,0,-1));
    for(const side of ['left','right']) {
      const obj=part('crankcase_'+side);
      assert.equal(ray.intersectObject(obj).length,0);
    }
    ray.ray.origin.x+=.009;
    near(ray.intersectObject(part('crankcase_right'))[0].point.z,.083);
  }
  for(const t of [1,0]) {
    b.setExplode(t);
    b.root.updateMatrixWorld(true);
    for(const rec of b.parts) {
      near(rec.object.position.distanceTo(rec.basePos),V(...rec.explode).length()*t);
      const bounds=new THREE.Box3().setFromObject(rec.object);
      assert.ok([...bounds.min,...bounds.max].every(Number.isFinite),rec.id);
    }
  }
  console.log({detail,parts:b.parts.length,triangles:countTriangles(b.root),minGap,maxError});
}
build(1);
build(.35);
