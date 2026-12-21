// Bodywork only, on the production chassis. Distances in metres.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { BikeModel } from '../src/core/bike-model.js';
import { countTriangles } from '../src/core/primitives.js';
import { V, makeLayout } from '../src/bikes/vit401g1/layout.js';
import { buildChassis, poseChassis } from '../src/bikes/vit401g1/chassis.js';
import { buildBody } from '../src/bikes/vit401g1/body.js';

function check(colorIndex) {
  const b = new BikeModel({id:'vit401g1',name:'Vitpilen 401'});
  const L = makeLayout(), r = b.rig;
  const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
    b.addPart({id,name,group,object,explode,parent,info:{desc,material,massKg}});
  const ctx = {colorIndex,b,L,part,C:{frame:'#242427',rims:'#876657'}};
  buildChassis(ctx);
  const before=b.parts.length;
  buildBody(ctx);
  const body=b.parts.slice(before);
  const get = id=>b.partById.get(id).object;
  r.engine = b.node('engine',b.root,L.crank.toArray());
  b.geometry.rearAxle.copy(L.rearAxle);
  b.geometry.swingarmPivot.copy(L.pivot);
  b.onPose = s => poseChassis(s,ctx);
  b.finalize();
  function vertices(id,node,callback) {
    const inverse = node.matrixWorld.clone().invert();
    const v = V();
    get(id).traverse(o => {
      if (!o.isMesh) return;
      const m = inverse.clone().multiply(o.matrixWorld);
      const p = o.geometry.attributes.position;
      const points=Array.from({length:p.count},(_,i)=>V().fromBufferAttribute(p,i).applyMatrix4(m));
      for (const point of points) callback(point);
      // Include interior samples so a plate spanning the whole tyre is detected.
      const idx=o.geometry.index;
      const point=i=>points[idx?idx.getX(i):i];
      for(let i=0;i<(idx?.count??p.count);i+=3) {
        const a=point(i),b=point(i+1),c=point(i+2);
        if(Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a))<.010**2) continue;
        callback(v.copy(a).lerp(b,.5));
        callback(v.copy(b).lerp(c,.5));
        callback(v.copy(c).lerp(a,.5));
        callback(v.copy(a).add(b).add(c).divideScalar(3));
      }
    });
  }
  assert.equal(body.length,17);
  assert.equal(get('front_fender').parent,r.forkSlider);
  assert.equal(get('plate_bracket').parent,r.swingarm);
  assert.equal(get('rear_fender').parent,r.swingarm);
  b.root.updateMatrixWorld(true);
  const cast=(id,origin,dir)=>new THREE.Raycaster(origin,dir).intersectObject(get(id),true)[0].point;
  const seat=cast('seat',V(.483,1,0),V(0,-1));
  assert(Math.abs(seat.y-L.seatH)<.001);
  for (const s of [-1,1]) {
    const view=V(0,0,-s);
    const x=.822;
    const skin=cast('tank',V(x,.877,.250*s),view);
    const badge=cast('badge_'+s,V(x,.877,.250*s),view);
    assert(Math.abs(skin.z-badge.z)<.006);
    const panel=cast('side_panel_'+s,V(.400,.717,.250*s),view);
    assert(s*panel.z>.130);
  }
  // Lower mudguard bracket shares the slider with the caliper. The
  // left blade must pass outside the entire turning brake assembly.
  const disc=new THREE.Box3().setFromObject(get('front_disc'),true);
  vertices('front_fender',r.frontWheel,({x,y,z})=>{
    if(z<0 && Math.hypot(x,y)<.161) assert(z<disc.min.z-.002,'front fender clips brake disc');
  });
  const gaps={};
  function measure(key,d,v) {
    if(!(gaps[key]?.d<=d)) gaps[key]={d,x:v.x,y:v.y,z:v.z};
  }
  for(const travel of [0,.071,.142]) for(const steer of [-.5,-.25,0,.25,.5]) {
    b.pose({rearTravel:travel,frontTravel:travel,steer});
    b.root.updateMatrixWorld(true);
    for(const [wheel,radius,width] of [[r.frontWheel,L.rF,.055],[r.rearWheel,L.rR,.075]]) {
      for(const {id} of body) vertices(id,wheel,v=>{
        const radial=Math.hypot(v.x,v.y), z=Math.abs(v.z);
        // Superellipse used for the tread in wheels.js.
        const tread=radius-(radius-.2159)*.5*(1-Math.max(0,1-(z/width)**2)**.375);
        const gap=Math.max(z-width,radial-tread,.2159-radial);
        measure(id,gap,v);
      });
    }
    for(const id of ['tank','badge_1','badge_-1','front_fender']) vertices(id,r.steer,v=>{
      // Below the wiper, the fender bolts directly onto the fork slider.
      if(id==='front_fender' && v.y<ctx.toSteer(L.frontAxle).y+.215) return;
      const distance=Math.hypot(v.x-L.offset,Math.abs(v.z)-L.forkZ);
      measure(id+' fork',distance-.028,v);
    });
  }
  for (const [id,gap] of Object.entries(gaps)) {
    assert(gap.d>(id.endsWith(' fork') ? .001 : .003),id+' clearance '+JSON.stringify(gap));
  }
  const triangles=body.reduce((sum,p)=>sum+countTriangles(get(p.id)),0);
  console.log('Vitpilen bodywork passed', {colorIndex,triangles,minimumClearanceMm:
    (1000*Math.min(...Object.values(gaps).map(g=>g.d))).toFixed(1)});
}
check(0);
check(1);
