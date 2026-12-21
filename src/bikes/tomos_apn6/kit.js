// Fabrication coordinates follow the fiche in mm. Bake to metres once, before
// BikeModel captures the rest transforms. Only articulated pivots survive.
import * as T from 'three';
import * as P from '../../core/primitives.js';
import { M, paint, plastic, powder } from '../../core/materials.js';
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
export const rings = (g,m,sections) => put(g,new T.Mesh(P.loftRingsGeometry(sections),m));

export function makeKit(model,c) {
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
      const object=P.mergeByMaterial(entry.object);
      for(const mesh of object.children) mesh.geometry.scale(.001,.001,.001);
      model.addPart({...entry,object});
    }
    // Pose hooks retain the kit. Drop the unmerged construction meshes.
    parts.length=0;
    model.onPose=s=>{for(const tick of ticks) tick(s)};
    return model.finalize();
  }
  return {model,part,node,mount,ticks,finish,red:powder(c.frame),black:plastic(c.secondary),
    tank:paint(c.secondary,{roughness:.27}),seat:plastic(c.seat,{roughness:.73})};
}
