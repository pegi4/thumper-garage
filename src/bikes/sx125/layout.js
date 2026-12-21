import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { sx125 } from '../../data/sx125.js';

export const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
export const at = (mesh, x, y, z = 0) => { mesh.position.set(x, y, z); return mesh; };
export const batch = (...objects) => P.mergeByMaterial(new THREE.Group().add(...objects));

// Unladen 2021 KT. Rake, trail and internal mounts are fit estimates.
export function makeLayout() {
  const WB = 1.430, rakeDeg = 26, rake = rakeDeg * Math.PI / 180, trail = .095;
  const rF = .2959, rR = .3069;
  const outlet = V(...sx125.sound.outlet_m);
  return {
    WB, rakeDeg, rake, trail, rF, rR, seatH: .880, frontTravel: .240, rearTravel: .210,
    frontAxle: V(WB, rF), rearAxle: V(0, rR),
    headTop: V(WB + trail - 1.055 * Math.tan(rake), 1.055),
    pivot: V(.428,.424), peg: V(.560,.340,.155), crank: V(.720,.420),
    countershaft: V(.540,.430,-.095), sprocketF: 13, sprocketR: 62,
    exhaustPort: V(.817,.592,.006), intakePort: V(.675,.595),
    mufflerIn: V(.332,.465,outlet.z), outlet,
    frontMount: V(.822,.381), rearMount: V(.492,.475), shockTop: V(.414,.760),
  };
}
