// Independent checks for the two mobile loading optimizations. No browser needed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferAttribute, BufferGeometry } from 'three';
import { terrainNormals } from '../src/sim/terrain-normals.js';
import { Path, segDist } from '../src/sim/track.js';
import { mulberry32 } from '../src/sim/noise.js';
import { startTextureJob } from '../src/sim/world-jobs.js';

test('packed grid normals match indexed Three.js, including rectangles and zero-area triangles', () => {
  const rand=mulberry32(78);
  for(const [w,h] of [[2,2],[3,2],[2,5],[16,23],[33,33],[321,321]]) {
    const pos=new Float32Array(w*h*3), idx=new Uint32Array((w-1)*(h-1)*6);
    let at=0;
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
      const a=i+j*w;
      pos.set([i*i*.2,rand()*300,j*j*.15],a*3);
      if(i && i%5===1)pos.copyWithin(a*3,a*3-3,a*3);
      if(i+1<w && j+1<h) {
        idx.set([a,a+w,a+1,a+1,a+w,a+w+1],at);
        at+=6;
      }
    }
    const geo=new BufferGeometry();
    geo.setIndex(new BufferAttribute(idx,1));
    geo.setAttribute('position',new BufferAttribute(pos,3));
    geo.computeVertexNormals();
    const copy=pos.slice(),actual=terrainNormals(pos,w);
    assert.deepEqual(pos,copy);
    assert.deepEqual(actual,geo.attributes.normal.array);
  }
});

test('nearest segment pruning preserves each cell’s original winner through bends, endpoints and seams', () => {
  const points=[[-40,-20],[0,-30],[20,-2],[10,8],[-15,-4],[-28,8],[6,20],[40,20]];
  const rand=mulberry32(901);
  for(const closed of [true,false]){
    const p=new Path(points,{closed,step:1.2});
    p.buildGrid(16,8);
    let removed=0;
    for(let k=0;k<p.grid.length;k++){
      const x0=p.gx0+(k%p.gw)*p.cell,z0=p.gz0+Math.floor(k/p.gw)*p.cell;
      // Original unpruned membership, independent of the optimized builder.
      const list=[];
      for(let i=0;i<p.N-(closed?0:1);i++){
        const j=(i+1)%p.N;
        const d=segDist(x0+p.cell/2,z0+p.cell/2,p.x[i],p.z[i],p.x[j],p.z[j]);
        if(d<=p.radius+.75*p.cell)list.push(i);
      }
      const kept=p.grid[k];
      removed+=list.length-(kept?.length||0);
      assert.equal(!!kept,list.length>0);
      if(!kept)continue;
      for(const [fx,fz] of [[0,0],[1,1],[0,1],[1,0],[.5,.5],[rand(),rand()]]){
        const x=x0+p.cell*fx+(fx===1?-1:1)*1e-8, z=z0+p.cell*fz+(fz===1?-1:1)*1e-8;
        const actual=p.nearest(x,z);
        p.grid[k]=list;
        const expected=p.nearest(x,z);
        p.grid[k]=kept;
        assert.deepEqual(actual,expected);
      }
    }
    assert.ok(removed>0);
  }
});

test('texture job settles and terminates on cancellation, error and late delivery', async () => {
  const prior=globalThis.Worker;
  let active;
  globalThis.Worker=class {
    postMessage() { active=this; }
    terminate() { this.stops=(this.stops||0)+1; }
  };
  try {
    for(const mode of ['cancel','error','success']){
      const job=startTextureJob(7);
      if(mode==='cancel') job.cancel();
      if(mode==='error') active.onerror({preventDefault(){}});
      if(mode==='success') active.onmessage({data:'pixels'});
      await job.ready;
      active.onmessage({data:'late'});
      job.cancel();
      assert.equal(job.data,mode==='success'?'pixels':null);
      assert.equal(active.stops,1);
    }
  } finally {
    if(prior===undefined)delete globalThis.Worker;
    else globalThis.Worker=prior;
  }
});
