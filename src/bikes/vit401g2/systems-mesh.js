import { Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V, at } from './layout.js';

export const X=V(1,0), Y=V(0,1), Z=V(0,0,1);
export const low=()=>P.getDetail()<.8;
export function box(p,w,h,d,m=M.blackPlastic,r=.003) {
  return at(P.roundedBox(w,h,d,r,{material:m,segments:1}),...p);
}
export function turned(p,n,profile,m=M.steel,count=16) {
  const part=P.lathe(profile,{axis:'x',closed:true,material:m,segments:low()?Math.max(6,Math.round(count*.6)):count});
  return P.placeOnAxis(part,p,p.clone().add(n),{axis:'x'});
}
export function band(p,n,r,w,m=M.steel,bore=0) {
  return turned(p,n,[[bore,-w/2],[r,-w/2],[r,w/2],[bore,w/2]],m);
}
export function bolt(p,n=Z,d=.006) {
  return P.placeOnAxis(new Mesh(P.boltHeadGeometry(d,low()?'hex':'flange'),M.blackSteel),p,p.clone().add(n),{axis:'z'});
}
export function cable(points,r=.003,m=M.wire) {
  return P.tube(points,r,{segments:(points.length-1)*(low()?2:4),radial:low()?6:8,material:m});
}
export function sweep(points,profile,material,options={}) {
  return new Mesh(P.sweepGeometry(profile,points,{up:Y,creaseAngle:180,...options}),material);
}
export function panel(path,z,d,m,holes=[],r=.006) {
  return at(P.plate(P.filletPolygon(path,r,low()?2:4),d,{holes,material:m,bevel:low()?0:.0007,bevelSegments:1}),0,0,z);
}
