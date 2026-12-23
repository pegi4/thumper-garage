// Fabrication coordinates follow the fiche in mm. Bake to metres once, before
// BikeModel captures the rest transforms. Only articulated pivots survive.
import * as T from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic, powder } from '../../core/materials.js';
export { T, P, M };
export const sides = [-1,1], rad = Math.PI/180;
export const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
export const metres = a => a.map(n=>n/1000);
export const polar = (r,a,z=0) => [r*Math.cos(a*rad),r*Math.sin(a*rad),z];
export function put(group, mesh, point=[0,0,0], angle=0) {
  group.add(mesh);
  mesh.position.set(...point);
  mesh.rotation.z = angle*rad;
  return mesh;
}
export const group = (g,p,a) => put(g,new T.Group(),p,a);
export function rod(g,m,a,b,r,n=16,end=r) {
  const d = v(...b).sub(v(...a));
  const mesh = new T.Mesh(new T.CylinderGeometry(end,r,d.length(),n),m);
  put(g,mesh,v(...a).lerp(v(...b),.5).toArray());
  mesh.quaternion.setFromUnitVectors(v(0,1),d.normalize());
  return mesh;
}
export const disc = (g,m,x,y,z,r,w,n=28) => rod(g,m,[x,y,z-w/2],[x,y,z+w/2],r,n);
export function bolt(g,x,y,z,r=6,m=M.zincBolt) {
  disc(g,m,x,y,z,r*1.35,2,14);
  disc(g,m,x,y,z+Math.sign(z)*r*.4,r,r*.8,6);
}
export function box(g,m,p,size,b=2,a=0) {
  return put(g,b ? P.roundedBox(...size,b,{material:m,segments:1}) : new T.Mesh(new T.BoxGeometry(...size),m),p,a);
}
export const plate = (g,m,xy,z,w,b=2,f=3,holes=[]) =>
  put(g,P.plate(f ? P.filletPolygon(xy,f,4) : xy,w,{material:m,bevel:b,holes}),[0,0,z]);
export const tube = (g,m,points,r,n=8) =>
  put(g,P.tube(points,r,{radial:n,segments:points.length*4,material:m}));
export const turn = (g,m,profile,p=[0,0,0],axis='z',segments=32) =>
  put(g,P.lathe(profile,{axis,segments,material:m,closed:true}),p);
export const rings = (g,m,sections,opts) => put(g,new T.Mesh(P.loftRingsGeometry(sections,opts),m));
// Repeating a ring point splits its normal, which keeps a folded edge crisp.
export const creased = ring => ring.flatMap(p=>[p,p]);
// Half section from the bottom centre line up to the top, as [z,y,radius].
// Every corner gives the same point count, so lofted stations stay aligned.
// A zero radius splits the normal and keeps a crisp moulded crease.
export function halfSection(corners,steps=4) {
  const half=[corners[0].slice(0,2)];
  for(let i=1;i<corners.length-1;i++) {
    const [p,c,q]=[corners[i-1],corners[i],corners[i+1]];
    if(!c[2]) { half.push(c.slice(0,2),c.slice(0,2)); continue; }
    const pull=o=>{
      const l=Math.hypot(o[0]-c[0],o[1]-c[1]),k=l?Math.min(c[2]/l,.48):0;
      return [c[0]+(o[0]-c[0])*k,c[1]+(o[1]-c[1])*k];
    };
    const [a,b]=[pull(p),pull(q)];
    for(let j=0;j<=steps;j++) {
      const t=j/steps,u=1-t;
      half.push([0,1].map(k=>u*u*a[k]+2*u*t*c[k]+t*t*b[k]));
    }
  }
  half.push(corners.at(-1).slice(0,2));
  return [...half,...half.slice(1,-1).reverse().map(([z,y])=>[-z,y])];
}
// Folded sheet running along the bike. Each station gives the outer half
// section from the centre line to the free edge. The inner skin is offset.
// Only the free edge and points marked true as a fold get a crisp normal.
export function sheet(g,m,stations,thick=2.6) {
  return rings(g,m,stations.map(({half,inward})=>{
    const line=half.flatMap((p,i)=>p[3]||i===half.length-1?[p,p]:[p]);
    const outer=[...line.slice(1).reverse().map(([x,y,z])=>[x,y,-z]),...line];
    const inner=outer.map(([x,y,z])=>[x+inward[0]*thick,y+inward[1]*thick,z-Math.sign(z)*thick]);
    return [...outer,...inner.reverse()].map(p=>p.slice(0,3));
  }));
}
// Steering axis. Rake and trail are estimates shared with the simulator.
const rake=27*rad;
export const steerDir=[-Math.sin(rake),Math.cos(rake)], steerFwd=[Math.cos(rake),Math.sin(rake)];
export const onAxis = (y,d=0,z=0) => [1265-y*Math.tan(rake)+d*steerFwd[0],y+d*steerFwd[1],z];

// One part may mix near-identical finishes. Give each family the finish that
// covers most of the part, so a bolt or a rubber washer costs no draw call.
const families=blacks=>[
  [M.castAlu,M.aluminum,M.polishedAlu,M.stainless,M.steel,M.zincBolt,M.brass],
  [M.rubber,M.wire,M.blackPlastic,M.blackSteel,M.darkSteel,...blacks],
];
function shareFinishes(object,blacks) {
  const area=new Map(),meshes=[];
  object.traverse(o=>{
    if(!o.isMesh) return;
    meshes.push(o);
    area.set(o.material,(area.get(o.material)||0)+(o.geometry.index?.count??o.geometry.attributes.position.count));
  });
  for(const family of families(blacks)) {
    const used=family.filter(m=>area.has(m)).sort((a,b)=>area.get(b)-area.get(a));
    for(const mesh of meshes) if(used.includes(mesh.material)) mesh.material=used[0];
  }
}

export function makeKit(model,c) {
  // The A35 borrows this kit but has calls to spare, so it keeps every finish.
  const a35=model.id==='tomos_a35';
  const black=plastic(c.secondary), tank=plastic(c.secondary,{roughness:.4});
  const parts=[], ticks=[];
  function part(id,name,kind,offset,desc,parent=model.root,material='',spec='') {
    const object=new T.Group();
    parts.push({id,name,group:kind,object,parent,explode:metres(offset),info:{desc,material,spec}});
    return object;
  }
  function node(name,parent,position=[0,0,0]) {
    return model.node(name,parent,metres(position));
  }
  // Draw an articulated component in side-elevation coordinates at rest.
  function mount(name,pivot,parent=model.root,angle=0) {
    const pivotNode=node(name,parent,pivot);
    pivotNode.rotation.z=angle*rad;
    const rest=node(name+'Rest',pivotNode,v(...pivot).negate().applyAxisAngle(v(0,0,1),-angle*rad).toArray());
    rest.rotation.z=-angle*rad;
    return {pivotNode,rest};
  }
  function finish() {
    for(const entry of parts) {
      if(!a35 && !entry.object.userData.ownFinishes) shareFinishes(entry.object,[black,tank]);
      const object=P.mergeByMaterial(entry.object);
      for(const mesh of object.children) mesh.geometry.scale(.001,.001,.001);
      model.addPart({...entry,object});
    }
    // Pose hooks retain the kit. Drop the unmerged construction meshes.
    parts.length=0;
    model.onPose=s=>{for(const tick of ticks) tick(s)};
    return model.finalize();
  }
  // Fittings fill cableEnds with a point and an outward direction in mm.
  return {model,part,node,mount,ticks,finish,cableEnds:{},red:powder(c.frame),black,tank,
    seat:plastic(c.seat,{roughness:a35?.73:.66})};
}
