import assert from 'node:assert/strict';
import { Box3, Group, Raycaster } from 'three';
import { buildBody } from '../src/bikes/f900xr/body.js';
import { makeLayout, V } from '../src/bikes/f900xr/layout.js';
import { f900xr } from '../src/data/f900xr.js';
import { countTriangles } from '../src/core/primitives.js';

for(const [colorIndex,C] of f900xr.colors.entries()) {
  const L=makeLayout(), frontUnsprung=new Group(), rearUnsprung=new Group(), root=new Group();
  const parts={};
  const ctx={L,C,colorIndex,frontUnsprung,rearUnsprung,part(id,name,kind,obj,explode,detail,material,kg,parent=root) {
    assert(!parts[id],id);
    parts[id]=obj;
    parent.add(obj);
  }};
  buildBody(ctx);
  const all=new Group().add(root,frontUnsprung,rearUnsprung);
  all.updateMatrixWorld(true);
  const bounds=new Box3().setFromObject(all);
  assert(Math.abs(L.WB+L.rF-bounds.min.x-2.16)<.001);
  assert(Math.abs(bounds.max.y-1.32)<.002);
  assert.equal(parts.front_fender.parent,frontUnsprung);
  for(const name of ['rear_hugger','chain_guard']) assert.equal(parts[name].parent,rearUnsprung);
  const seat=new Raycaster(V(.514,1),V(0,-1)).intersectObject(parts.seat)[0];
  assert(Math.abs(seat.point.y-L.seatH)<.001);
  assert(ctx.headlight.x>1.5 && ctx.tailLight.x<0);
  for(const [id,obj] of Object.entries(parts)) {
    let fork=Infinity, front=Infinity, rear=Infinity;
    obj.traverse(mesh=>{
      if(!mesh.isMesh) return;
      const {position,normal}=mesh.geometry.attributes;
      assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite),id);
      if(obj.parent!==root)return;
      // Spot-check vertices and midpoints of long edges against fork and
      // tyre envelopes at full compression. Not a complete collision test.
      function sample(p) {
        if(Math.abs(p.z)<.09) rear=Math.min(rear,Math.hypot(p.x,p.y-L.rR-L.rearTravel)-L.rR);
        if(p.x<1)return;
        const local=p.sub(L.headTop).applyAxisAngle(V(0,0,1),-L.rake);
        for(let angle=-L.lockDeg;angle<=L.lockDeg;angle+=3) {
          const q=local.clone().applyAxisAngle(V(0,1),angle*Math.PI/180);
          if(q.y<.025)fork=Math.min(fork,Math.hypot(q.x-L.offset,Math.abs(q.z)-L.forkZ)-.028);
          if(Math.abs(q.z)<.06)front=Math.min(front,Math.hypot(q.x-L.offset,q.y+.76-L.frontTravel)-L.rF);
        }
      }
      for(let i=0;i<position.count;i++) sample(V().fromBufferAttribute(position,i));
      const index=mesh.geometry.index;
      const vertex=i=>V().fromBufferAttribute(position,index?index.getX(i):i);
      for(let i=0;i<(index?.count??position.count);i+=3) {
        const tri=[vertex(i),vertex(i+1),vertex(i+2)];
        tri.forEach((v,j)=>{
          const w=tri[(j+1)%3];
          if(w.distanceTo(v)>.045) sample(v.clone().lerp(w,.5));
        });
      }
    });
    assert(Math.min(fork,front,rear)>.005,JSON.stringify({id,fork,front,rear}));
  }
  console.log(colorIndex,Object.keys(parts).length,countTriangles(all));
}
