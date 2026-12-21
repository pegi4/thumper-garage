import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { PartStyler } from '../src/core/picking.js';
import { vit401g2 as S, vit401g2ValveTimingDeg as timing } from '../src/data/vit401g2.js';
import { makeLayout,V } from '../src/bikes/vit401g2/layout.js';
import { buildEngine,poseEngine } from '../src/bikes/vit401g2/engine.js';
import { countTriangles } from '../src/core/primitives.js';

function near(a,b,tol=1e-8) {
  assert.ok(Math.abs(a-b)<tol, a+' vs '+b);
}
for(const [colorIndex,C] of S.colors.entries()) {
  const b=new BikeModel(S), L=makeLayout();
  buildEngine({b,L,S,C,colorIndex,add:def=>b.addPart(def)});
  b.onPose=s=>poseEngine(s,b,L);
  b.pose();
  b.root.updateMatrixWorld(true);
  const r=b.rig, e=r.extra.vitEngine;
  const get=id=>b.partById.get(id).object;
  const styler=new PartStyler();
  styler.setModel(b);
  for(const id of ['crankcase_left','crankcase_right','cylinder','cylinder_head','valve_cover','clutch_cover','stator_cover'])
    assert.ok(styler.isShell(id),id);
  for(const id of ['crankshaft','cam_chain','rocker_intake','rocker_exhaust','piston','clutch_pack','gear_6_input'])
    assert.ok(styler.isInternal(id),id);
  // Probe representative casting edges and shaft centres from both sides.
  const shell=b.pickables().filter(mesh=>styler.isShell(mesh.userData.partId));
  for(const [x,y,z] of [[.126,-.018,.057],[.034,-.072,.055],[0,0,.091],[-.087,0,.150]]) {
    for(const side of [-1,1]) {
      const ray=new THREE.Raycaster(V(x,y,side).add(L.crank),V(0,0,-side));
      const hit=ray.intersectObjects(shell,false)[0];
      assert.ok(hit && hit.point.z*side>(side>0?z:Math.min(z,.058)), 'casting at '+[x,y,side]);
    }
  }
  styler.apply(p=>styler.isShell(p.id)?'xray':'normal');
  for(const mesh of b.pickables()) {
    assert.ok(mesh.visible);
    for(const key of ['position','normal']) assert.ok(mesh.geometry.attributes[key].array.every(Number.isFinite),mesh.userData.partId);
  }
  styler.reset();
  near(r.crank.getWorldPosition(V()).distanceTo(L.crank),0);
  near(e.input.getWorldPosition(V()).distanceTo(L.clutch),0);
  near(e.output.localToWorld(V(0,0,L.countershaft.z)).distanceTo(L.countershaft),0);
  // Evaluate actual world transforms. At the pitch point, a tooth on one
  // wheel should meet a gap on its mate, even for an odd tooth count.
  function mesh(a,b) {
    const delta=b.getWorldPosition(V()).sub(a.getWorldPosition(V()));
    near(delta.z,0);
    near(delta.length(),a.userData.pitchRadius+b.userData.pitchRadius);
    const line=Math.atan2(delta.y,delta.x);
    function phase(wheel,direction) {
      const x=V(1,0).applyQuaternion(wheel.getWorldQuaternion(new THREE.Quaternion()));
      return wheel.userData.teeth*(direction-Math.atan2(x.y,x.x));
    }
    near(Math.cos(phase(a,line)+phase(b,line+Math.PI)),-1);
  }
  const lift=v=>v.position.distanceTo(v.userData.base);
  const tdc=r.piston.position.clone();
  const link=new THREE.Matrix4();
  e.chain.object.getMatrixAt(0,link);
  let minGap=Infinity;
  for(let d=0;d<=720;d++) {
    const th=d*Math.PI/180;
    b.pose({crankAngle:th});
    near(r.piston.position.distanceTo(r.conrod.position),.115);
    near(e.balancer.rotation.z,th);
    if(d%13===0) {
      mesh(get('primary_gear'),get('clutch_basket').getObjectByName('primaryGear'));
      mesh(get('primary_gear'),get('oil_pump_idler'));
      mesh(get('oil_pump_idler'),get('oil_pump_driven'));
      mesh(get('balancer_drive'),get('balancer').children.at(-1));
    }
    if(d===180) near(r.piston.position.distanceTo(tdc),.064);
    for(const cam of r.cams) near(cam.rotation.z,-th/2);
    for(const [i,row] of e.rows.entries()) {
      const valves=i?r.exhaustValves:r.intakeValves;
      const l=lift(valves[0]);
      near(l,lift(valves[1]));
      if((i?[timing.evo,timing.evc]:[timing.ivo,timing.ivc]).includes(d)) near(l,.001);
      near(row.springs[0].getObjectByName('retainer').position.y,.035-l);
      if(l>.001) assert.ok(row.lever.rotation.z*row.s<0);
      const radius=(i?S.engine.valve_head_ex_mm:S.engine.valve_head_in_mm)/2000;
      const gap=row.valve.position.y-radius*Math.sin(row.angle)-r.piston.position.length()-.025;
      minGap=Math.min(minGap,gap);
    }
    if(d===1) assert.ok(!link.equals(new THREE.Matrix4().fromArray(e.chain.object.instanceMatrix.array)));
  }
  assert.ok(minGap>.001);
  near(get('primary_gear').userData.teeth,33);
  near(get('clutch_basket').getObjectByName('primaryGear').userData.teeth,86);
  for(let gear=1;gear<=6;gear++) {
    const th=7.35, ratio=S.transmission.ratios[gear-1];
    b.pose({gear,crankAngle:th,rearWheelAngle:-th/(S.transmission.primary_ratio*ratio*43/14)});
    near(e.input.rotation.z,e.basket.rotation.z);
    near(e.output.rotation.z,-e.input.rotation.z/ratio);
    for(const [i,pair] of e.pairs.entries()) {
      const {pinion,wheel,angle,phase}=pair;
      mesh(pinion,wheel);
      const n=pinion.userData.teeth,m=wheel.userData.teeth;
      assert.equal(n+':'+m,S.transmission.gear_teeth[i]);
      near(pinion.userData.pitchRadius+wheel.userData.pitchRadius,e.input.position.distanceTo(e.output.position));
      near(n*(pinion.rotation.z-angle+e.input.rotation.z)+m*(wheel.rotation.z-phase+e.output.rotation.z),0);
    }
  }
  b.pose({gear:0,clutch:1,rearWheelAngle:0});
  near(e.input.rotation.z,0);
  assert.ok(e.basket.rotation.z>0&&e.pressure.position.z>0);
  near(e.release.rotation.y,.39);
  console.log(S.id,colorIndex,b.parts.length,'parts',countTriangles(b.root),'triangles, min valve to piston gap (mm)',minGap*1000);
}
