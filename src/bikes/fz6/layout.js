import { Group, Vector3 } from 'three';
import { mergeByMaterial } from '../../core/primitives.js';

export const V = (x,y,z=0) => new Vector3(x,y,z);
export function at(mesh,x,y,z=0) {
  mesh.position.set(x,y,z);
  return mesh;
}
export const batch = (...objects) => mergeByMaterial(new Group().add(...objects));

// Yamaha 5VX6. Nominal tyre radii and published caster/trail determine clamp offset.
// Case, shock eyes, steering head height and exhaust coordinates estimated from S1 photos.
export function makeLayout() {
  const WB = 1.440, rF = .2999, rR = .3149, trail = .0975;
  const rakeDeg = 25, rake = rakeDeg*Math.PI/180;
  const offset = rF*Math.sin(rake)-trail*Math.cos(rake);
  const frontAxle = V(WB,rF), chainZ = -.112;
  const cylZ = [-.108,-.036,.036,.108];
  const outlets = [-.068,.068].map(z => V(-.249,.887,z));
  return {
    WB,rF,rR,rakeDeg,rake,trail,offset,chainZ,cylZ,outlets,frontAxle,
    seatH:.795, frontTravel:.130, rearTravel:.130, forkZ:.105, lockDeg:35,
    rearAxle:V(0,rR), pivot:V(Math.sqrt(.590**2-(.438-rR)**2),.438),
    headTop:frontAxle.clone().add(V(-offset,.715).applyAxisAngle(V(0,0,1),rake)),
    shockBottom:V(.342,.427), shockTop:V(.429,.688),
    countershaft:V(.674,.440,chainZ), sprocketF:16, sprocketR:46,
    crank:V(.880,.350), clutch:V(.753,.390), peg:V(.473,.352,.206),
    tilt:30*Math.PI/180, frontMount:V(.911,.467), rearMount:V(.609,.345),
    headMount:V(.908,.587,-.165),
    exhaustPorts:cylZ.map(z => V(1.047,.504,z)),
    intakePorts:cylZ.map(z => V(.928,.590,z)),
    mufflerIn:V(.071,.796,.081), outlet:outlets[1],
    frontBanjo:s => V(1.285,.34428,s*.1074), rearBanjo:V(.01581,.44668,.14096),
    rearMaster:V(.452,.444,.185),
  };
}
