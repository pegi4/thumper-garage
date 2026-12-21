import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { vit401g1 } from '../../data/vit401g1.js';

export const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
export const at = (mesh, x, y, z = 0) => { mesh.position.set(x, y, z); return mesh; };
export const batch = (...objects) => P.mergeByMaterial(new THREE.Group().add(...objects));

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
    mufflerIn: V(.238,.325,.176), outlet: V(...vit401g1.sound.outlet_m),
    frontMount: V(.890,.527), rearMount: V(.599,.457),
    shockTop: V(.504,.649), shockBottom: V(.348,.649-Math.sqrt(.304**2-.156**2)),
  };
}
