import assert from 'node:assert/strict';
import { Box3, Raycaster, Vector3 } from 'three';
import { BikeModel } from '../src/core/bike-model.js';
import { fz6 } from '../src/data/fz6.js';
import { makeLayout } from '../src/bikes/fz6/layout.js';
import { buildChassis } from '../src/bikes/fz6/chassis.js';
import { buildBody } from '../src/bikes/fz6/body.js';
import { countTriangles } from '../src/core/primitives.js';

for(const [colorIndex,C] of fz6.colors.entries()){
  const b=new BikeModel({id:'fz6',name:'Fazer'}), L=makeLayout();
  function part(id,name,group,object,explode,desc,material,massKg,parent=b.root) {
    b.addPart({id,name,group,object,explode,info:{desc,material,massKg},parent});
  }
  const ctx={b,L,C,colorIndex,part,S:fz6};
  buildChassis(ctx);
  const start=b.parts.length;
  buildBody(ctx);
  b.root.updateMatrixWorld(true);
  const parts=b.parts.slice(start), get=id=>parts.find(p=>p.id===id).object;
  const bounds=id=>new Box3().setFromObject(get(id),true);
  const pos=new Vector3();
  let triangles=0;
  for(const p of parts){
    triangles+=countTriangles(p.object);
    p.object.traverse(o=>{
      if(!o.isMesh) return;
      const {position,normal}=o.geometry.attributes;
      assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite),p.id);
      if(!['front_fender','rear_hugger'].includes(p.id)) return;
      const front=p.id==='front_fender';
      for(let i=0;i<position.count;i++){
        pos.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld).sub(front?L.frontAxle:L.rearAxle);
        const width=front?.060:.090, r=front?L.rF:L.rR;
        if(Math.abs(pos.z)<width)assert(Math.hypot(pos.x,pos.y)>r-width+Math.sqrt(width**2-pos.z**2),p.id+' '+pos.toArray());
      }
    });
  }
  assert.equal(get('front_fender').parent,b.rig.forkSlider);
  assert.equal(get('rear_hugger').parent,b.rig.swingarm);
  assert.equal(get('fuel_tank').children[0].material.color.getHexString(),C.primary.slice(1).toLowerCase());
  assert(Math.abs(bounds('windscreen').max.y-1.215)<.001);
  assert(Math.abs(bounds('rear_fender').min.x+.355)<.01);
  assert(ctx.headlight.x>1.44 && ctx.tailLight.x<-.2);
  // Check the yoke against the tank nose at both steering stops. The
  // dimensions are common across all three finishes.
  if(!colorIndex){
    const yoke=b.parts.find(p=>p.id==='triple_top').object;
    const tank=get('fuel_tank').children[0], ray=new Raycaster(), end=new Vector3();
    for(const direction of [-1,1]){
      b.pose({steer:direction*L.lockDeg*Math.PI/180});
      b.root.updateMatrixWorld(true);
      yoke.traverse(o=>{
        if(!o.isMesh)return;
        const {index,attributes:{position}}=o.geometry;
        const vertex=(v,i)=>v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(o.matrixWorld);
        for(let i=0;i<(index?.count??position.count);i++){
          vertex(pos,i);
          vertex(end,i%3===2?i-2:i+1);
          if(Math.min(pos.x,end.x)>1.03)continue;
          ray.far=end.sub(pos).length();
          ray.set(pos,end.normalize());
          assert.equal(ray.intersectObject(tank).length,0,'Tank fouls upper yoke at full lock');
        }
      });
    }
  }
  console.log(C.name,parts.length,'parts',triangles,'triangles');
}
