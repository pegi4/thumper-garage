import assert from 'node:assert/strict';
import { Box3, Matrix4, Ray, Triangle } from 'three';
import { countTriangles, setDetail, tire } from '../src/core/primitives.js';
import { makeLayout, V } from '../src/bikes/vit401g2/layout.js';
import { buildBody } from '../src/bikes/vit401g2/body.js';

function triangles(group,matrix=new Matrix4()) {
  const out=[];
  group.traverse(mesh=>{
    if(!mesh.geometry) return;
    const {index,attributes:{position}}=mesh.geometry;
    const point=i=>V().fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(matrix);
    for(let i=0;i<(index?.count??position.count);i+=3)
      out.push(new Triangle(point(i),point(i+1),point(i+2)));
  });
  return out;
}
// Static triangle tree for edge/face crossing checks under suspension motion.
function tree(tris) {
  const box=new Box3();
  for(const {a,b,c} of tris) box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
  if(tris.length<=10) return {box,tris};
  const {x,y,z}=box.getSize(V()),axis=x>=Math.max(y,z)?'x':y>=z?'y':'z';
  tris.sort((a,b)=>a.a[axis]-b.a[axis]);
  const i=tris.length>>1;
  return {box,left:tree(tris.slice(0,i)),right:tree(tris.slice(i))};
}
function edges(t,u) {
  for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]) {
    const ray=new Ray(a,b.clone().sub(a).normalize());
    const hit=ray.intersectTriangle(u.a,u.b,u.c,false,V());
    if(hit&&a.distanceTo(hit)<=a.distanceTo(b)) return hit;
  }
}
function crossing(node,t) {
  if(!node.box.intersectsTriangle(t)) return;
  if(node.left) return crossing(node.left,t)??crossing(node.right,t);
  for(const other of node.tris) {
    const hit=edges(other,t)??edges(t,other);
    if(hit) return hit;
  }
}
function around(p,axis,angle) {
  return new Matrix4().makeTranslation(p).multiply(new Matrix4().makeRotationAxis(axis,angle))
    .multiply(new Matrix4().makeTranslation(p.clone().negate()));
}
for(const detail of [1,.5]) {
  setDetail(detail);
  const L=makeLayout(),parts={},parents={},ctx={L,C:{primary:'#25323e'},colorIndex:0,
    frontUnsprung:{},rearUnsprung:{},steered:{},
    part:(id,label,category,o,explode,note,material,weight,parent)=>{
      assert(!parts[id]);
      parts[id]=o;
      parents[id]=parent;
      o.traverse(mesh=>{
        if(!mesh.geometry) return;
        for(const key of ['position','normal']) assert(mesh.geometry.attributes[key].array.every(Number.isFinite));
      });
    }};
  buildBody(ctx);
  const bounds=id=>new Box3().setFromObject(parts[id]);
  assert(Math.abs(bounds('plate_holder').min.x-L.WB-L.rF+2.080)<.015);
  assert.equal(parents.headlight,ctx.steered);
  assert.equal(parents.front_fender,ctx.frontUnsprung);
  assert.equal(parents.rear_hugger,ctx.rearUnsprung);
  const seat=new Ray(V(.387,1),V(0,-1));
  assert(triangles(parts.seat).some(t=>{
    const p=seat.intersectTriangle(t.a,t.b,t.c,false,V());
    return p&&Math.abs(p.y-L.seatH)<.001;
  }));
  // A ray into each stroke and the counter of the zero should hit the
  // intended finish first. This also catches accidentally mirrored numbers.
  for(const s of [-1,1]) {
    const artwork=parts[s>0?'tank_cover_r':'tank_cover_l'];
    for(const [u,v,white] of [[6,6,true],[35,-3,true],[35,9,false],[58,-10,true],
      [82,0,true],[109,0,false],[133,12,true],[168,0,true]]) {
      const dx=s*(u+v*.12-91);
      const ray=new Ray(V((1031+dx)/1000,(829+1.23*v-.111*dx)/1000,s*.3),V(0,0,-s));
      let color,min=Infinity;
      artwork.traverse(mesh=>{
        if(!mesh.geometry) return;
        for(const t of triangles(mesh)) {
          const p=ray.intersectTriangle(t.a,t.b,t.c,false,V());
          if(p&&ray.origin.distanceTo(p)<min) {
            min=ray.origin.distanceTo(p);
            color=mesh.material.color.getHex();
          }
        }
      });
      assert.equal(color,white?0xfafafa:0x101b25);
    }
  }
  // Check the view through the clear lens. Both reflectors should recede
  // behind the bridge and get progressively shallower towards the rim.
  function lampFace(height) {
    const {x,y}=L.headlight;
    const ray=new Ray(V(x+.2,y+height,.003),V(-1,0));
    let depth=-Infinity;
    parts.headlight.traverse(mesh=>{
      if(!mesh.geometry||mesh.material.transparent) return;
      for(const tri of triangles(mesh)) {
        const hit=ray.intersectTriangle(tri.a,tri.b,tri.c,false,V());
        if(hit) depth=Math.max(depth,hit.x-x);
      }
    });
    assert(Number.isFinite(depth));
    return depth;
  }
  assert(lampFace(0)>.01);
  for(const s of [-1,1]) {
    const inner=lampFace(s*.03),rim=lampFace(s*.074);
    assert(inner<-.025&&rim>inner+.015&&rim<0);
    assert(lampFace(s*.095)>0);
  }
  const triangleCount=Object.values(parts).reduce((n,o)=>n+countTriangles(o),0);
  for(const [id,size,axle,width] of [['front','110/70-17',L.frontAxle,3],['rear','150/60-17',L.rearAxle,4]]) {
    const wheel=tire({size,rimWidth:width*.0254,knobby:false});
    wheel.traverse(mesh=>mesh.geometry?.translate(...axle.toArray()));
    parts[id]=wheel;
  }
  const trees={},errors={};
  function check(id,matrix,...fixed) {
    const moving=triangles(parts[id],matrix);
    for(const key of fixed) {
      const pair=id+' vs '+key;
      if(errors[pair]) continue;
      const node=trees[key]??=tree(triangles(parts[key]));
      for(const tri of moving) {
        const hit=crossing(node,tri);
        if(hit) {errors[pair]=hit.toArray().map(x=>Math.round(x*1000));break;}
      }
    }
  }
  check('front_fender',new Matrix4(),'front');
  check('rear_hugger',new Matrix4(),'rear');
  check('chain_guard',new Matrix4(),'rear');
  const axis=V(-Math.sin(L.rake),Math.cos(L.rake));
  for(const f of [0,.5,1]) {
    const bump=new Matrix4().makeTranslation(axis.clone().multiplyScalar(L.frontTravel*f));
    check('front_fender',bump,'headlight','signals_front');
    const r=L.rearAxle.distanceTo(L.pivot);
    const rear=around(L.pivot,V(0,0,1),Math.asin((L.pivot.y-L.rR-L.rearTravel*f)/r)-Math.asin((L.pivot.y-L.rR)/r));
    check('rear',rear,'plate_holder','tail');
    check('rear_hugger',rear,'tail','plate_holder');
    for(const steer of [0,.5,1]) {
      const m=around(L.headTop,axis,L.lockDeg*Math.PI/180*steer);
      const fixed=['tank_cover_l','tank_cover_r','radiator_trim_l','radiator_trim_r'];
      if(!f) for(const key of ['headlight','signals_front']) check(key,m,...fixed);
      check('front_fender',m.multiply(bump),...fixed);
    }
  }
  console.log({detail,triangles:triangleCount,errors});
  assert.deepEqual(errors,{});
  const stock={};
  buildBody({...ctx,colorIndex:1,C:{primary:'#f2f4f4'},part:(id,_label,_category,o)=>stock[id]=o});
  for(const key of ['tank_cover_l','tank_cover_r']) {
    const colors=o=>{
      const result=new Set();
      o.traverse(m=>m.material&&result.add(m.material.color.getHex()));
      return result;
    };
    assert(!colors(parts[key]).has(0xfce22d));
    assert(colors(stock[key]).has(0xfce22d));
    assert(colors(stock[key]).has(0xf2f4f4));
  }
}
