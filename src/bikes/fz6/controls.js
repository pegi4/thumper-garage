import { Group, MathUtils, Matrix4, Quaternion } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { buildDisplay } from './controls-display.js';
import { buildLines } from './controls-lines.js';

export { fz6Display } from './controls-display.js';

const Y = V(0,1), Z = V(0,0,1);
const box = (w,h,d,r,material,x,y,z) => at(P.roundedBox(w,h,d,r,{material,segments:2}),x,y,z);
const tube = (points,r,material=M.blackSteel) => P.tube(points,r,{radial:10,segments:(points.length-1)*5,material});
const bolt = (p,d=.006,axis=Y) => {
  const mesh = at(P.bolt({d,len:.011,head:'allen'}),...p.toArray());
  mesh.quaternion.setFromUnitVectors(Z,axis);
  return mesh;
};
const red = plastic('#ab231c');
const pos = (object,point) => point.applyQuaternion(object.quaternion).add(object.position);

function barAndClamps(ctx) {
  const {b,L,part,steered} = ctx;
  const upper = b.rig.steer;
  const riser = V(-.009,.063);
  const center = riser.clone().applyAxisAngle(Z,L.rake).add(L.headTop);
  const bar = P.handlebar({width:.711, rise:.087, sweep:.075, endLength:.202,
    centerHalf:.083, crossbar:false, dia:.0222, material:M.chrome});
  bar.position.copy(center);
  part('handlebar','Swept tubular handlebar','controls',bar,[.02,.29,0],
    'One-piece chromed steel bar with 22.2 mm grips and a swept rise.', 'Chromed steel',.85,steered);

  for (const s of [-1,1]) {
    const side = s < 0 ? 'left' : 'right';
    const saddle = batch(
      box(.041,.032,.036,.006,M.castAlu,riser.x,.024,s*.050),
      box(.041,.023,.036,.005,M.castAlu,riser.x,.047,s*.050),
      tube([[riser.x, riser.y, s*.050-.018],[riser.x, riser.y, s*.050+.018]],.019,M.castAlu),
      bolt(V(riser.x,.018,s*.050),.010,Y.clone().negate()),
    );
    part('handlebar_riser_'+side,'Handlebar lower holder ('+side+')','controls',saddle,[.01,.22,s*.12],
      'Cast handlebar support anchored to the upper yoke by a stud.','Cast aluminium and steel',.17,upper);
    const cap = batch(box(.043,.008,.036,.004,M.castAlu,riser.x,.082,s*.050),
      ...[-1,1].map(t => bolt(V(riser.x+t*.015,.086,s*.050),.008)));
    part('handlebar_cap_'+side,'Handlebar upper holder ('+side+')','controls',cap,[.01,.30,s*.17],
      'Two-bolt upper cap captures the 22.2 mm tube in the riser.','Cast aluminium and steel',.09,upper);
  }

  const key = at(P.ignitionSwitch(),.043,.010,0);
  key.getObjectByName('key').scale.y = .55;
  key.add(at(P.lathe([[.011,.010],[.015,.010],[.015,.013],[.011,.013]],
    {material:M.blackSteel,segments:28}),0,0));
  const ears = [-1,1].map(s => tube([V(.013,.005,s*.019),V(.043,.002,s*.019)],.006,M.castAlu));
  part('ignition_switch','Main switch and immobilizer','electrical',new Group().add(key,batch(...ears)),[.20,.27,.11],
    'Transponder antenna ring surrounds the ignition key cylinder and steering lock.','Steel and polymer',.24,upper);
  return bar;
}

function switchgear(left) {
  const width = left ? .045 : .039;
  const casing = P.switchHousing({width,buttons:0});
  // The actual leads use mixed steering/frame coordinates below.
  const body = casing.getObjectByName('housing');
  const shell = [body,box(.048,.002,.037,.001,M.blackSteel,0,-.013,width/2),
    bolt(V(-.006,-.022,.009),.004,Y.clone().negate())];
  if (left) {
    shell.push(
      box(.012,.012,.017,.003,M.greyPlastic,-.026,.018,.030), // dimmer
      box(.012,.009,.019,.003,M.darkSteel,-.026,.001,.030),  // turn signals
      box(.009,.007,.015,.003,M.greyPlastic,-.026,-.013,.030), // horn
      box(.008,.010,.009,.002,red,-.027,.007,.010), // hazard
      box(.010,.008,.013,.003,M.greyPlastic,.015,.027,.030), // pass
    );
  } else {
    shell.push(box(.012,.019,.019,.004,red,-.026,.011,.022),
      box(.011,.007,.019,.002,M.greyPlastic,-.025,-.014,.021));
    const throttle = P.throttleHousing({width});
    shell.push(throttle.getObjectByName('cableOutlets'),
      box(.022,.023,.035,.005,M.blackPlastic,.021,-.007,.019));
  }
  return batch(...shell);
}

function barSide(ctx,bar,s) {
  const {part,steered} = ctx;
  const left = s < 0, side = left ? 'left' : 'right';
  const end = bar.userData.ends[side];
  const endPoint = end.pos.clone().add(bar.position);
  const x = V(1,0).addScaledVector(end.dir,-end.dir.x).normalize();
  const z = end.dir.clone().multiplyScalar(s);
  const y = z.clone().cross(x);
  const base = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
  const mount = (object,dist,roll=0) => {
    object.position.copy(endPoint).addScaledVector(end.dir,-dist);
    object.quaternion.copy(base).multiply(new Quaternion().setFromAxisAngle(Z,roll));
    return object;
  };
  const handed = object => left ? P.mirrorZ(object) : object;
  const add = (id,name,group,object,dist,description,material,mass,roll=0) =>
    part(id,name,group,mount(object,dist,roll),[.11,.16,s*.32],description,material,mass,steered);

  const gripLength = .119;
  const grip = P.grip({length:gripLength,dia:.032});
  const rib = box(.0024,.006,.070,.001,M.blackPlastic,-.015,0,.063);
  const movingGrip = new Group().add(handed(grip));
  if (!left) movingGrip.add(rib);
  movingGrip.name = 'bar_grip_rotation_'+side;
  const gripPart = add('grip_'+side,left ? 'Left grip' : 'Throttle twist grip','controls',
    new Group().add(movingGrip),gripLength,left ? 'Fixed ribbed rubber grip with moulded end flanges.'
      : 'Rubber grip and rotating twist tube operate the pull and return cables.','Rubber and polymer',.09);
  const weight = P.lathe([[.004,-.007],[.012,-.007],[.014,-.001],[.016,.002],
    [.015,.010],[.012,.014],[.004,.014],[.004,-.007]],
    {axis:'z',material:M.blackSteel,segments:32});
  add('bar_end_'+side,'Bar-end weight ('+side+')','controls',handed(batch(weight,bolt(V(0,0,.013),.006,Z))),0,
    'Tapered vibration damper with recessed end bolt.','Steel',.12);

  const sw = add('switch_'+side,left ? 'Left handlebar switches' : 'Right handlebar switches and throttle housing',
    'electrical',handed(switchgear(left)),gripLength+(left ? .047 : .041),
    left ? 'Pass, high/low beam, turn signals, horn and hazard switches.'
      : 'Engine stop rocker and starter button beside the two mechanical throttle cable elbows.',
    'Polymer, copper and steel',.14);

  const perchDistance = .179;
  const lever = P.lever({type:left?'clutch':'brake',length:left?.151:.156,material:M.polishedAlu});
  const body = lever.getObjectByName(left?'perch':'masterCylinder');
  const pressurePort = V(.033,-.027,-.048);
  const adjusterStart = V(-.010,.004,.006);
  const thumbRib = V(.040,-.012,-.008);
  const hardware = [body,lever.getObjectByName('pivotBoss'),bolt(V(.034,.009,.006),.008)];
  if (left) {
    const adjuster = lever.getObjectByName('cableAdjuster');
    hardware.push(adjuster, tube([V(.006,.004,-.006),V(-.013,.004,-.006)],.006,M.rubber),
      box(.015,.007,.016,.002,M.blackPlastic,...thumbRib.toArray()));
  } else {
    body.getObjectByName('lid').material = M.blackSteel;
    hardware.push(tube([V(.022,-.021,-.040),V(.026,-.026,-.043),pressurePort],.005,M.zincBolt),
      box(.021,.008,.016,.002,M.blackPlastic,.031,-.017,-.011));
  }
  const perch = add(left ? 'clutch_perch' : 'front_master_cylinder',
    left ? 'Clutch perch and cable adjuster' : 'Front master cylinder and reservoir',left ? 'controls' : 'brakes',
    handed(batch(...hardware)),perchDistance,
    left ? 'Split perch, cable ferrule, rubber dust boot and starter interlock switch.'
      : 'Axial brake pump, integral fluid reservoir, sight glass and two cover screws.',
    'Aluminium, zinc-plated steel and polymer',left ? .14 : .27,-.11);
  const blade = handed(lever.blade);
  const pivot = new Group();
  pivot.name = left ? 'clutch_blade_pivot' : 'brake_blade_pivot';
  pivot.position.copy(blade.position);
  blade.position.set(0,0,0);
  pivot.add(batch(...blade.children));
  add(left ? 'clutch_lever' : 'front_brake_lever',left ? 'Clutch lever' : 'Front brake lever',
    left ? 'controls' : 'brakes',new Group().add(pivot),perchDistance,
    'Silver alloy hand lever with a rounded tip, independently pivoted on the perch.','Cast aluminium',.086,-.11);

  return {movingGrip,pivot,grip:pos(gripPart,V(0,0,s*gripLength*.53)),
    switchPort:pos(sw,V(.004,-.023,s*.011)),
    throttlePorts:left ? [] : [.32,.68].map(f => pos(sw,V(.043,-.025,.039*f))),
    port:pos(perch,left ? adjusterStart : pressurePort)};
}

export function buildControls(ctx) {
  const {b,steered} = ctx;
  const bar = barAndClamps(ctx);
  const left = barSide(ctx,bar,-1), right = barSide(ctx,bar,1);
  b.rig.throttleGrip = right.movingGrip;
  const display = buildDisplay(ctx);
  const lines = buildLines(ctx,left,right);
  ctx.controls = {left,right,display,lines,grip:steered.localToWorld(right.grip.clone())};
  poseControls(b.state,b,ctx);
}

export function poseControls(s,b,ctx) {
  const {left,right,display,lines} = ctx.controls;
  const input = value => MathUtils.clamp(value ?? 0,0,1);
  right.movingGrip.rotation.z = -1.26*input(s.throttle);
  right.pivot.rotation.y = -.21*input(s.frontBrake);
  left.pivot.rotation.y = .22*input(s.clutch);
  display(s.speed ?? 0,s.rpm ?? 0,s.gear ?? 0,s);
  lines.update(s);
}
