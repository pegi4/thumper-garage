import { Mesh, BoxGeometry, InstancedMesh, Matrix4, CylinderGeometry } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at, batch } from './layout.js';

export const pi = Math.PI, rad = pi/180;
export const around = (n, fn) => Array.from({length:n}, (_,i) => fn(i*2*pi/n,i));
export const box = (w,h,d,x,y,z,m=M.castAlu) => at(new Mesh(new BoxGeometry(w,h,d),m),x,y,z);
export function turn(r,a,b,m=M.steel,hole=0,axis='z',segments=24) {
  return P.lathe([[hole,a],[r,a],[r,b],[hole,b]],{closed:true,axis,segments,material:m});
}
export const line = (a,b,r,material=M.castAlu) => P.tube([a,b],r,{material,segments:1,radial:10});
export const plate = (points,w,material=M.castAlu,holes=[],bevel=0) =>
  new Mesh(P.plateGeometry(points,w,{holes,bevel,bevelSegments:1}),material);

// Involute flanks with reduced sampling for the small enclosed gears. Tooth 0 faces +X.
export function wheel(teeth,module,width,bore,material=M.steel,windows=0) {
  const {outline,pitchRadius,rootRadius} = P.gearOutline(teeth,module,{flankPts:2});
  const holes = [{x:0,y:0,r:bore,n:16}];
  const r = (rootRadius+bore)/2;
  for (let i=0;i<windows;i++) {
    const a=2*pi*i/windows;
    holes.push({x:r*Math.cos(a),y:r*Math.sin(a),r:Math.min((r-bore)*.65,r*.31),n:10});
  }
  const mesh=plate(outline,width,material,holes);
  Object.assign(mesh.userData,{teeth,module,pitchRadius});
  return mesh;
}

// Sample the convex outer tangent path at equal arc lengths once. The links
// are identical, so only the fractional tooth phase needs updating per frame.
export function chainLoop(circles,count,z) {
  const subdivisions=16;
  const path=P.samplePolygon(P.roundedHull(circles,null,32),count*subdivisions);
  const pitch=path[0].distanceTo(path[subdivisions]);
  const link=batch(...[-1,1].map(s=>box(pitch*.96,.004,.0012,0,0,s*.0029,M.chain)),
    at(new Mesh(new CylinderGeometry(.0015,.0015,.008,7).rotateX(pi/2),M.chain),-pitch/2,0));
  const object=new InstancedMesh(link.children[0].geometry,M.chain,count);
  object.position.z=z;
  const matrix=new Matrix4();
  let last;
  function update(turns) {
    if(last===turns || !object.visible) return;
    last=turns;
    const shift=(turns-Math.floor(turns))*subdivisions;
    const first=Math.floor(shift), f=shift-first;
    for(let i=0;i<count;i++) {
      const j=first+i*subdivisions;
      const a=path[j], b=path[(j+1)%path.length];
      const p=path[(j+subdivisions)%path.length], q=path[(j+subdivisions+1)%path.length];
      const x=a.x+(b.x-a.x)*f, y=a.y+(b.y-a.y)*f;
      const dx=p.x+(q.x-p.x)*f-x, dy=p.y+(q.y-p.y)*f-y;
      matrix.makeRotationZ(Math.atan2(dy,dx)).setPosition(x+dx/2,y+dy/2,0);
      object.setMatrixAt(i,matrix);
    }
    object.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {object,update};
}
