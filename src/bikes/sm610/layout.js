import * as THREE from 'three';
import * as P from '../../core/primitives.js';

export const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
export const at = (mesh, x, y, z = 0) => { mesh.position.set(x, y, z); return mesh; };
export const batch = (...objects) => P.mergeByMaterial(new THREE.Group().add(...objects));

// Unladen. The ground intercept of the steering axis is the axle x plus trail.
// Linkage pin locations and the split between yoke and lug offsets are estimates.
export function makeLayout() {
  const WB = 1.485, rakeDeg = 27, trail = .070, rake = rakeDeg * Math.PI / 180;
  const rF = P.parseTireSize('120/70-17').radius, rR = P.parseTireSize('150/60-17').radius;
  return {
    WB, rakeDeg, rake, trail, rF, rR, seatH: .91, frontTravel: .25, rearTravel: .29,
    headTop: V(WB + trail - 1.05 * Math.tan(rake), 1.05),
    frontAxle: V(WB, rF), rearAxle: V(0, rR), pivot: V(.53, .45),
    sprocketF: 15, sprocketR: 45,
    countershaft: V(.63, .45, -.101), peg: V(.58,.36,.17),
    linkA: V(.395,.379), linkB: V(.37,.311), linkC: V(.448,.351),
    linkF: V(.522,.302), shockTop: V(.51,.806),
  };
}
