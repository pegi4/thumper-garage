import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { vit401g1 } from '../../data/vit401g1.js';

export const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
export const at = (mesh, x, y, z = 0) => { mesh.position.set(x, y, z); return mesh; };
export const batch = (...objects) => P.mergeByMaterial(new THREE.Group().add(...objects));

// Single-stroke letters, six units to the cap height.
const glyphs = {
  V:[[0,6,2,0,4,6]], I:[[0,0,0,6]], T:[[0,6,4,6],[2,6,2,0]], L:[[0,6,0,0,3.4,0]],
  P:[[0,0,0,6,3.2,6,4,5.2,4,3.4,3.2,2.6,0,2.6]], R:[[0,0,0,6,3.2,6,4,5.2,4,3.4,3.2,2.6,0,2.6],[2,2.6,4,0]],
  E:[[3.6,6,0,6,0,0,3.6,0],[0,3,3.2,3]], N:[[0,0,0,6,4,0,4,6]], M:[[0,0,0,6,2.4,2,4.8,6,4.8,0]],
  Z:[[0,6,4,6,0,0,4,0]], W:[[0,6,1.3,0,2.6,5,3.9,0,5.2,6]], H:[[0,0,0,6],[3.8,0,3.8,6],[0,3,3.8,3]],
  u:[[0,4,0,.9,.8,0,2.1,0,3,.9],[3,4,3,0]], s:[[2.9,3.4,2.3,4,.7,4,0,3.3,.3,2.4,2.7,1.6,3,.7,2.3,0,.7,0,0,.6]],
  q:[[3,3.1,2.2,4,.8,4,0,3.1,0,.9,.8,0,2.2,0,3,.9],[3,4,3,-2]], v:[[0,4,1.5,0,3,4]],
  a:[[.2,3.4,.9,4,2.3,4,3,3.3,3,0],[3,2.3,.8,2.2,0,1.5,0,.7,.7,0,2.2,0,3,.8]],
  r:[[0,0,0,4],[0,2.6,1,4,2.2,4]], n:[[0,0,0,4],[0,2.7,1,4,2.1,4,3,3.1,3,0]],
  // Crowned H of the maker's mark.
  '@':[[.9,0,0,.9,0,5,.9,5.9,5,5.9,5.9,5,5.9,.9,5,0,.9,0],[1.9,1.4,1.9,4.5],[4,1.4,4,4.5],[1.9,3,4,3],
    [.6,7,0,8.4],[2.95,7.1,2.95,8.8],[5.3,7,5.9,8.4]],
};
/** Flat lettering. `place(x,y)` maps a point in metres (x along the text, centred) to [x,y,z];
 *  `steps` splits every stroke so it can follow a curved face.
 *  `outward` is a direction the faces have to look along, or a function of the point. */
export function lettering(text, height, weight, place, outward, material, steps = 1) {
  const k = height/6, pos = [], index = [], pens = [];
  let pen = 0;
  for (const c of text) {
    pens.push(pen);
    pen += Math.max(...glyphs[c].flatMap(line => line.filter((_,i) => i%2===0)))+1.8;
  }
  const middle = (pen-1.8)/2, h = weight/2;
  [...text].forEach((c,n) => { for (const line of glyphs[c]) for (let j=0;j<(line.length/2-1)*steps;j++) {
    const i = 2*Math.floor(j/steps), t = j%steps/steps, [p,q,r,s] = line.slice(i,i+4);
    const x0 = p+(r-p)*t, y0 = q+(s-q)*t, x1 = x0+(r-p)/steps, y1 = y0+(s-q)/steps, l = Math.hypot(x1-x0,y1-y0), u = (x1-x0)/l*h, v = (y1-y0)/l*h, first = pos.length/3;
    for (const [x,y] of [[x0-u+v,y0-v-u],[x1+u+v,y1+v-u],[x1+u-v,y1+v+u],[x0-u-v,y0-v+u]])
      pos.push(...place((x+pens[n]-middle)*k,y*k));
    const [a,b,d] = [0,1,3].map(j => V(...pos.slice((first+j)*3,(first+j)*3+3)));
    const away = typeof outward==='function' ? outward(a) : outward;
    const turn = b.clone().sub(a).cross(d.clone().sub(a)).dot(away)>0;
    index.push(...(turn ? [0,1,2,0,2,3] : [0,2,1,0,3,2]).map(j => first+j));
  } });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo,material);
}

// Unladen Gen 1, 2020–23. Mounts are estimates from the MY22 side elevation.
export function makeLayout() {
  const WB = 1.357, rakeDeg = 25, rake = rakeDeg * Math.PI / 180;
  const rF = .293, rR = .306, offset = .033, forkZ = .098;
  const trail = rF * Math.tan(rake) - offset / Math.cos(rake);
  const frontAxle = V(WB,rF);
  return {
    WB, rakeDeg, rake, trail, offset, forkZ, rF, rR, seatH: .835, frontTravel: .142, rearTravel: .142,
    frontAxle, rearAxle: V(0,rR),
    headTop: frontAxle.clone().add(V(-offset,.724).applyAxisAngle(V(0,0,1),rake)),
    pivot: V(.572,.370), peg: V(.370,.334,.208), crank: V(...vit401g1.engine.crank_center_m), clutch: V(.730,.350),
    countershaft: V(.691,.378,-.103), sprocketF: 15, sprocketR: 45,
    exhaustPort: V(.940,.567,.006), intakePort: V(.803,.574),
    mufflerIn: V(.218,.299,.176), outlet: V(...vit401g1.sound.outlet_m),
    frontMount: V(.890,.527), rearMount: V(.599,.457),
    shockTop: V(.504,.649), shockBottom: V(.348,.649-Math.sqrt(.304**2-.156**2)),
  };
}
