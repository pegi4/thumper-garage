import { Group, Vector3 } from 'three';
import { mergeByMaterial } from '../../core/primitives.js';

export const V = (x,y,z=0) => new Vector3(x,y,z);
export function at(mesh,x,y,z=0) {
  mesh.position.set(x,y,z);
  return mesh;
}
// Rear seat carrier and covers narrow behind the strap. Estimated from the
// rear three-quarter view.
export const tailTaper = x => 1-.9*Math.max(0,.12-x);
export const batch = (...objects) => mergeByMaterial(new Group().add(...objects));

// EU MY24. See research/husqvarna-vitpilen401/MODELING-SHEET.md and
// VERIFICATION.md §4.1 (14/43 per MY24 fiche + BA26). Metres, nominal tyres.
// Hidden joints, depth and ports estimated from MY25 overlay and MY24 PC.
// Trail secondary, offset derived. Countershaft fitted to 118 pitches of 520.
export function makeLayout() {
  const WB=1.368, rF=.293, rR=.306, rakeDeg=24, rake=rakeDeg*Math.PI/180;
  const trail=.095, offset=rF*Math.sin(rake)-trail*Math.cos(rake);
  const frontAxle=V(WB,rF), chainZ=-.099;
  const headTop=frontAxle.clone().add(V(-offset,.728).applyAxisAngle(V(0,0,1),rake));
  const exhaustPort=V(.968,.548), intakePort=V(.783,.621);
  return {
    WB,rF,rR,rakeDeg,rake,offset,trail,frontAxle,headTop,chainZ,
    seatH:.820,frontTravel:.150,rearTravel:.150,forkZ:.093,lockDeg:32,
    rearAxle:V(0,rR),pivot:V(.597,.388),
    shockBottom:V(.342,.470,.083),shockTop:V(.612,.470+Math.sqrt(.326**2-.270**2),.083),
    countershaft:V(.7015,.388,chainZ),sprocketF:14,sprocketR:43,
    crank:V(.822,.355),clutch:V(.714,.327),peg:V(.436,.311,.188),
    tilt:14*Math.PI/180,frontMount:V(.932,.443),rearMount:V(.609,.477),
    headMount:V(.815,.628),exhaustPort,intakePort,exhaustPorts:[exhaustPort],intakePorts:[intakePort],
    mufflerIn:V(.588,.228,.035),outlet:V(.354,.234,.120),
    abs:V(.536,.691,-.053),airbox:V(.670,.706),
    frontBanjo:V(1.205447,.344116,.09415),rearBanjo:V(.024777,.434378,.128955),
    rearMaster:V(.486,.407,.155),display:V(1.158,1.016),
    headlight:V(1.290,.852),grip:V(.977,1.006,.390),
  };
}
