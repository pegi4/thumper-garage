import { Group, Vector3 } from 'three';
import { mergeByMaterial } from '../../core/primitives.js';

export const V = (x,y,z=0) => new Vector3(x,y,z);
export function at(mesh,x,y,z=0) {
  mesh.position.set(x,y,z);
  return mesh;
}
export const batch = (...objects) => mergeByMaterial(new Group().add(...objects));

// MY2020 K84, 0K21. See research/bmw-f900xr/VERIFICATION.md §4
// for the head angle conflict. Nominal unloaded dimensions in metres.
// P90373128.jpg, 2480×1753, _scripts/fit_wheels.py arguments
// 585 1150 1865 1160 215 270: rear (590.2,1149.7) r261.7 σ2.14,
// front (1864.5,1162.2) r247.3 σ2.44. 1521/1274.3 = 1.194 mm/px
// vs tyre estimates 1.203 and 1.213. Perspective at the RH faces adds
// ~20px (axle ends). Allow ±25 mm for visible parts, ±45 mm hidden.
// Picks: seat (1020,743), clutch (1246,1085), outlet (625,1050),
// rider peg (1077,1196), screen (1722,375), nose (1925,725).
// Depth, shock eyes, engine internals and cylinder inclination estimated.
// Pivot hidden by footrest carrier. Height set for >5 mm link clearance
// at maximum compression. 25° + 31 mm gives 105.64 mm nominal trail.
export function makeLayout() {
  const WB=1.521, rF=.2999, rR=.3149, rakeDeg=25, rake=rakeDeg*Math.PI/180;
  const offset=.031, frontAxle=V(WB,rF), cylZ=[-.05,.05], chainZ=-.112;
  return {
    WB,rF,rR,rakeDeg,rake,offset,trail:.1052,frontAxle,cylZ,chainZ,
    seatH:.825, frontTravel:.170, rearTravel:.172, forkZ:.105, lockDeg:33,
    rearAxle:V(0,rR), pivot:V(.607,.389),
    headTop:frontAxle.clone().add(V(-offset,.760).applyAxisAngle(V(0,0,1),rake)),
    shockBottom:V(.385,.428), shockTop:V(.585,.655),
    countershaft:V(.720,.388,chainZ), sprocketF:17, sprocketR:44,
    crank:V(.924,.367), clutch:V(.793,.390), peg:V(.584,.263,.206),
    tilt:28*Math.PI/180, frontMount:V(.869,.542), rearMount:V(.676,.484),
    headMount:V(.982,.616),
    exhaustPorts:cylZ.map(z=>V(1.094,.532,z)),
    intakePorts:cylZ.map(z=>V(.961,.614,z)),
    mufflerIn:V(.544,.199,.139), outlet:V(.04,.41,.17),
    frontBanjo:s=>V(1.350718,.306240,s*.10715), rearBanjo:V(.030674,.453149,.140955),
    rearMaster:V(.548,.372,.171), display:V(1.256,1.023),
  };
}
