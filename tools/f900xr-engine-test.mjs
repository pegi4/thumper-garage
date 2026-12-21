// Run with node tools/f900xr-engine-test.mjs. No viewer or WebGL context required.
import assert from 'node:assert/strict';
import { Vector3, Matrix4 } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { PartStyler } from '../src/core/picking.js';
import { setDetail, countTriangles } from '../src/core/primitives.js';
import { f900xr, f900xrValveTimingDeg } from '../src/data/f900xr.js';
import { makeLayout } from '../src/bikes/f900xr/layout.js';
import { buildEngine, poseEngine } from '../src/bikes/f900xr/engine.js';

const rad=Math.PI/180, V=(x,y,z)=>new Vector3(x,y,z);
const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y} (tol ${tol})`);
function build(detail) {
  setDetail(detail);
  const L=makeLayout(), b=new BikeModel(f900xr);
  for (const key of ['steer','forkSlider','frontWheel','swingarm','rearWheel']) b.rig[key]=b.node(key);
  const part=(id,name,group,object,explode,desc,material,massKg,parent)=>
    b.addPart({id,name,group,object,explode,info:{desc,material,massKg},parent});
  buildEngine({b,L,S:f900xr,part});
  b.onPose=s=>poseEngine(s,b,L);
  return b.finalize();
}

function check(b) {
  const part=id=>b.partById.get(id).object;
  const meshes=b.pickables();
  const style=new PartStyler();
  style.setModel(b);
  const graph=[];
  b.root.traverse(o=>graph.push(o));
  for (const p of b.parts) {
    assert.ok(p.info.massKg>0 && p.info.desc && p.explode.some(Boolean));
    assert.ok(style.meshesOf(p.id).length,p.id);
  }
  for(const m of meshes) {
    assert.ok(m.material && m.geometry.attributes.position.array.every(Number.isFinite),m.userData.partId);
    assert.ok(m.geometry.attributes.normal.array.every(Number.isFinite));
  }
  const bank=b.nodes.get('bank');
  const pose=state=>{b.pose(state); b.root.updateMatrixWorld(true);};
  pose({crankAngle:0});
  const chains=['cam_chain','pump_chain'].map(id=>part(id));
  const links=chains.map(c=>c.instanceMatrix.array.slice());
  assert.deepEqual(chains.map(c=>c.count),[136,40]);
  pose({crankAngle:.18});
  chains.forEach((c,i)=>assert.notDeepEqual(c.instanceMatrix.array,links[i]));
  const phase=[0,270], Z=[-.05,.05];
  const timing=f900xrValveTimingDeg;
  const valves=[];
  for(const type of ['intake','exhaust']) {
    const cam=part('camshaft_'+type);
    for(let i=0;i<2;i++) for(let j=1;j<=2;j++) {
      const valve=part('valve_'+type+'_'+(i+1)+'_'+j);
      const z=Z[i]+(j===1?-.0175:.0175);
      const lobe=[];
      cam.traverse(m=>{
        if(!m.isMesh)return;
        const pos=m.geometry.attributes.position;
        for(let k=0;k<pos.count;k++) {
          const v=new Vector3().fromBufferAttribute(pos,k);
          if(Math.abs(v.z-z)<.0056 && Math.hypot(v.x,v.y)>.011) lobe.push(v);
        }
      });
      assert.ok(lobe.length>36);
      let top=0;
      valve.traverse(m=>{
        if(!m.isMesh)return;
        m.geometry.computeBoundingBox();
        top=Math.max(top,m.geometry.boundingBox.max.y*m.scale.y+m.position.y);
      });
      close(top,.076,1e-6);
      valves.push({valve,rocker:part("follower_"+type+"_"+(i+1)+"_"+j),lobe,top,cam,i,type});
    }
  }
  assert.equal(valves.length,8);
  let worst=0;
  const matrix=new Matrix4(), point=new Vector3();
  for(let deg=0;deg<=720;deg+=5) {
    pose({crankAngle:deg*rad});
    for(let i=0;i<2;i++) {
      const a=(deg-phase[i])*rad;
      const crankpin=V(i?.0385:0,i?0:.0385,Z[i]).applyMatrix4(part('crankshaft').matrixWorld);
      const big=part('conrod_'+(i+1)).matrixWorld;
      const piston=part('piston_'+(i+1)).getWorldPosition(new Vector3());
      close(crankpin.distanceTo(V(0,0,0).applyMatrix4(big)),0);
      close(piston.distanceTo(V(0,.135,0).applyMatrix4(big)),0);
      const pin=bank.worldToLocal(piston);
      close(pin.x,0); close(pin.z,Z[i]);
      close(pin.y,.0385*Math.cos(a)+Math.sqrt(.135**2-(.0385*Math.sin(a))**2));
    }
    for(const train of valves) {
      const {valve,rocker,lobe,top,cam,type}=train;
      train.peak=Math.max(train.peak??0,valve.parent.position.distanceTo(valve.parent.userData.base));
      matrix.copy(rocker.matrixWorld).invert();
      close(point.set(0,top,0).applyMatrix4(valve.matrixWorld).applyMatrix4(matrix).y,-.005);
      matrix.multiply(cam.matrixWorld);
      let minY=Infinity, x;
      for(const v of lobe) {
        point.copy(v).applyMatrix4(matrix);
        if(point.y<minY){minY=point.y;x=point.x;}
      }
      assert.ok(Math.abs(x+(type==='intake'?-.018:.018))<.024,'contact outside finger');
      worst=Math.max(worst,Math.abs(.005-minY));
      close(minY,.005,.000034);
    }
  }
  for(const {valve,i,type,peak} of valves) {
    close(peak,type==='intake'?.009:.008,.000006);
    const [open,closeAt]=type==='intake'?[timing.ivo,timing.ivc]:[timing.evo,timing.evc];
    for(const [event,lift] of [[0,0],[open,.001],[closeAt,.001]]) {
      pose({crankAngle:(phase[i]+event)*rad});
      close(valve.parent.position.distanceTo(valve.parent.userData.base),lift);
    }
  }
  const g=b.rig.extra.twin.gearbox;
  const pairs=[[12,34],[15,31],[20,32],[26,34],[29,32],[31,30]];
  for(let gear=1;gear<=6;gear++) {
    pose({gear,crankAngle:0});
    close(+(pairs[gear-1][1]/pairs[gear-1][0]).toFixed(3),f900xr.transmission.ratios[gear-1]);
    const offset=g.basket.rotation.z;
    pose({gear,crankAngle:2.7});
    for(const balancer of g.balancers) close(balancer.rotation.z,2.7);
    close(g.pump.rotation.z,2.7*15/25);
    close(g.basket.rotation.z-offset,2.7*28/51);
    close(g.counter.rotation.z,-2.7*28/51*pairs[gear-1][0]/pairs[gear-1][1]);
    for(let i=0;i<=6;i++) {
      const m=part(i?'main_gear_'+i:'primary_drive_gear'), c=part(i?'counter_gear_'+i:'primary_driven_gear');
      const [u,v]=i?pairs[i-1]:[28,51];
      assert.equal(m.userData.teeth,u); assert.equal(c.userData.teeth,v);
      const diff=c.getWorldPosition(new Vector3()).sub(m.getWorldPosition(new Vector3()));
      close(diff.z,0); close(diff.length(),m.userData.pitchRadius+c.userData.pitchRadius);
      const a=Math.atan2(diff.y,diff.x);
      close(Math.cos((a-m.parent.rotation.z)*u+(a+Math.PI-c.parent.rotation.z)*v),-1);
    }
  }
  pose({gear:1,clutch:1,rearWheelAngle:0});
  close(g.counter.rotation.z,0);
  pose({gear:0,clutch:0,rearWheelAngle:-1});
  close(g.counter.rotation.z,-44/17);

  const orig=meshes.map(m=>m.material);
  style.apply(p=>style.isShell(p.id)?'xray':'normal');
  for(const id of ['case_upper','case_lower','cylinder_head','cylinder_block','valve_cover','timing_cover','clutch_cover','alternator_cover']) {
    assert.ok(style.isShell(id));
    assert.ok(style.meshesOf(id).every(m=>m.material.name==='xray'));
  }
  for(const id of ['piston_2','conrod_2','camshaft_intake','crankshaft','main_gear_4','valve_exhaust_2_1','follower_intake_2_1','balancer_front','balancer_rear','water_impeller','oil_pump','pump_chain'])
    assert.ok(style.isInternal(id));
  style.apply(()=>'normal');
  meshes.forEach((m,i)=>assert.equal(m.material,orig[i]));
  b.setExplode(1); pose({crankAngle:1.55}); b.setExplode(0);
  for(const p of b.parts) close(p.object.position.distanceTo(p.basePos),0);
  let count=0;
  b.root.traverse(o=>assert.equal(o,graph[count++]));
  assert.equal(count,graph.length);
  console.log(`${b.parts.length} parts / ${meshes.length} meshes / ${countTriangles(b.root)} triangles / worst lobe gap ${(worst*1e6).toFixed(2)} µm`);
}

// Orthographic depth test in all six axis directions, 1 mm per pixel.
// This catches pieces that would disappear from outside the assembled engine
// if hidden for riding. Include the transforms of every individual chain link.
function probe(b) {
  b.root.updateMatrixWorld(true);
  const N=650, t=V(0,0,0), center=V(.913,.453,0), transform=new Matrix4();
  const pts=[];
  for(const m of b.pickables()) {
    const a=m.geometry.attributes.position;
    for(let n=0;n<(m.isInstancedMesh?m.count:1);n++){
      if(m.isInstancedMesh) {
        m.getMatrixAt(n,transform);
        transform.premultiply(m.matrixWorld);
      } else transform.copy(m.matrixWorld);
      const arr=new Float32Array(a.count*3);
      for(let i=0;i<a.count;i++) t.fromBufferAttribute(a,i).applyMatrix4(transform).sub(center).toArray(arr,i*3);
      pts.push({arr,id:m.userData.partId,idx:m.geometry.index?.array});
    }
  }
  const shell=/case_|cover|cylinder|sump|water_pump|starter_motor|spark_plug|selector_shaft|oil_filter|countershaft|oil_filler|oil_cooler/;
  for(let d=0;d<6;d++){
    const depth=new Float32Array(N*N).fill(-1), ids=[];
    const x=d%3,y=(d+1)%3,z=(d+2)%3;
    for(const {arr,id,idx} of pts) {
      const l=idx?idx.length:arr.length/3;
      for(let i=0;i<l;i+=3) {
        const a=3*(idx?idx[i]:i),b=3*(idx?idx[i+1]:i+1),c=3*(idx?idx[i+2]:i+2);
        const ax=arr[a+x]*1000+N/2, ay=arr[a+y]*1000+N/2;
        const bx=arr[b+x]*1000+N/2, by=arr[b+y]*1000+N/2;
        const cx=arr[c+x]*1000+N/2, cy=arr[c+y]*1000+N/2;
        const inv=1/((bx-ax)*(cy-ay)-(cx-ax)*(by-ay)); if(!isFinite(inv))continue;
        for(let v=Math.ceil(Math.min(ay,by,cy));v<=Math.max(ay,by,cy);v++)
        for(let u=Math.ceil(Math.min(ax,bx,cx));u<=Math.max(ax,bx,cx);u++){
          const r=((u-ax)*(cy-ay)-(cx-ax)*(v-ay))*inv;
          const s=((bx-ax)*(v-ay)-(u-ax)*(by-ay))*inv;
          if(r<0||s<0||r+s>1)continue;
          const k=u+N*v,h=((1-r-s)*arr[a+z]+r*arr[b+z]+s*arr[c+z])*(d<3?1:-1);
          if(h>depth[k]){depth[k]=h;ids[k]=id;}
        }
      }
    }
    const leaks={};for(const id of ids)if(id&&!shell.test(id)) leaks[id]=(leaks[id]||0)+1;
    assert.deepEqual(leaks,{},`Exposed internals from direction ${d}: ${JSON.stringify(leaks)}`);
  }
}
for(const detail of [1,.45]) {
  const b=build(detail);
  check(b);
  probe(b);
  b.pose({crankAngle:0,clutch:1,gear:6});
  probe(b);
}
