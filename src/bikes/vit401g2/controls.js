import { Group, MathUtils, Matrix4, Quaternion } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, at, batch } from './layout.js';
import { buildDisplay } from './controls-display.js';
import { buildLines } from './controls-lines.js';

export { vit2Display, instrumentAspect } from './controls-display.js';

const X=V(1,0), Y=V(0,1), Z=V(0,0,1);
const red=plastic('#b82429'), white=plastic('#c6d0cc');
const mirrorGlass=M.polishedAlu.clone();
mirrorGlass.color.set('#9eacb4');
mirrorGlass.metalness=.78;
mirrorGlass.roughness=.19;
const box=(x,y,z,r,material,p=V(0,0))=>at(P.roundedBox(x,y,z,r,{material,segments:1}),...p.toArray());
const tube=(points,r,material=M.blackSteel)=>P.tube(points,r,{radial:8,segments:(points.length-1)*3,material});
const ring=(r,length,material,axis='z')=>P.lathe([
  [0,-length/2],[r*.86,-length/2],[r,-length*.37],[r,length*.37],[r*.86,length/2],[0,length/2]
],{axis,material,segments:16});
const bolt=(p,d=.007,axis=Y)=>{
  const mesh=at(P.bolt({d,len:.008,head:'allen',material:M.blackSteel}),...p.toArray());
  mesh.quaternion.setFromUnitVectors(Z,axis);
  return mesh;
};
const input=v=>MathUtils.clamp(v ?? 0,0,1);

function buildBar({L,part,steered}) {
  const sweep=.067, rise=.038;
  const center=V(L.grip.x+sweep,L.grip.y-rise);
  const bar=P.handlebar({width:.7922,rise,sweep,centerHalf:.096,endLength:.209,
    crossbar:false,material:M.blackSteel});
  const collar=P.lathe([[.010,-.100],[.011,-.100],[.0142,-.085],[.0142,.085],[.011,.100],[.010,.100]],
    {axis:'z',material:M.blackSteel,segments:20});
  const clamps=[];
  for (const z of [-.053,.053]) {
    const bottom=L.headTop.clone().sub(center).add(V(.018,-.003,z));
    const top=V(0,-.013,z);
    clamps.push(tube([bottom,top],.016,M.blackCastAlu),
      box(.041,.017,.041,.005,M.blackCastAlu,V(0,.009,z)),
      ...[-1,1].map(s=>bolt(V(.014*s,.017,z))));
  }
  part('handlebar','Flat tapered handlebar','controls',at(batch(bar,collar,...clamps),...center.toArray()),
    [.03,.25,0],'One-piece black tubular bar with a low rise, rearward sweep and split center clamps.',
    'Aluminium and steel',.97,steered);
  const lock=at(P.ignitionSwitch(),L.headTop.x+.079,L.headTop.y+.015,0);
  lock.getObjectByName('key').scale.y=.60;
  part('ignition_switch','Keyed ignition and steering lock','electrical',lock,[.12,.21,0],
    'Key barrel forward of the upper yoke.','Steel and polymer',.20,steered);
  return {center,ends:bar.userData.ends};
}

function switches(left,width) {
  const casing=box(.049,.053,width,.006,M.blackPlastic,V(-.003,0,width/2));
  const buttons=left ? [
    box(.012,.025,.023,.004,M.greyPlastic,V(-.027,.007,.015)),
    box(.004,.003,.013,.001,white,V(-.034,.013,.015)),
    box(.004,.003,.013,.001,white,V(-.034,.001,.015)),
    box(.013,.010,.018,.002,M.darkSteel,V(-.027,-.007,.036)),
    box(.011,.010,.015,.003,M.greyPlastic,V(-.028,-.021,.034)),
    box(.012,.009,.021,.003,M.greyPlastic,V(.023,.016,.034)),
  ] : [
    box(.014,.019,.022,.003,red,V(-.026,.018,.019)),
    box(.004,.007,.009,.001,white,V(-.034,.019,.019)),
    box(.012,.012,.021,.003,M.greyPlastic,V(-.027,-.007,.019)),
  ];
  return batch(casing,...buttons,bolt(V(.009,-.026,width*.66),.004,Y.clone().negate()),
    tube([V(.006,-.020,width*.39),V(.007,-.035,width*.39)],.0046,M.rubber));
}

function mirror(base,s) {
  const post=[V(0,0),V(-.009,.064,s*.001),V(-.024,.123,s*.004),V(-.045,.148,s*.031),V(-.108,.225,s*.115)];
  const end=post.at(-1);
  const shade=P.lathe([[0,-.018],[.027,-.016],[.045,-.012],[.052,-.007],
    [.055,-.002],[.055,.005],[.050,.008],[0,.008]],{axis:'z',material:M.blackPlastic,segments:30});
  const face=at(ring(.0495,.003,mirrorGlass),0,0,.008);
  const head=at(batch(shade,face),...end.toArray());
  const normal=V(-.97,.071,-s*.241).normalize();
  head.quaternion.setFromUnitVectors(Z,normal);
  const join=end.clone().addScaledVector(normal,-.014);
  return at(batch(head,
    tube(post,.0054),
    tube([post[0],post[1]],.009,M.blackCastAlu),
    tube([post[0],V(-.002,.026)],.011,M.blackSteel),
    tube([end.clone().lerp(post[3],.22),join],.010,M.blackCastAlu)
  ),...base.toArray());
}

function barSide({part,steered},bar,s) {
  const left=s<0, side=left?'left':'right';
  const end=bar.ends[side];
  const z=end.dir.clone().multiplyScalar(s);
  const x=X.clone().addScaledVector(z,-z.x).normalize();
  const orientation=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,z.clone().cross(x),z));
  const handed=o=>left ? P.mirrorZ(o) : o;
  const add=(id,name,group,obj,distance,desc,material,mass,roll=0)=>{
    obj.position.copy(bar.center).add(end.pos).addScaledVector(end.dir,-distance);
    obj.quaternion.copy(orientation).multiply(new Quaternion().setFromAxisAngle(Z,roll));
    part(id,name,group,obj,[.07,.21,s*.31],desc,material,mass,steered);
    return obj;
  };
  const attached=(obj,point)=>point.applyQuaternion(obj.quaternion).add(obj.position);
  const gripLength=.119;
  const grip=handed(P.grip({length:gripLength,dia:.032}));
  grip.name=left?'fixed_grip':'throttle_twist';
  const gripMount=add('grip_'+side,left?'Left rubber grip':'Electronic throttle twist grip','controls',
    new Group().add(grip),gripLength,left?'Fixed ribbed rubber grip.':
      'Electronic twist tube with contactless throttle position sensor.','Rubber and polymer',.086);
  add('bar_end_'+side,'Weighted bar end ('+side+')','controls',
    handed(batch(at(ring(.014,.019,M.blackSteel),0,0,.001),bolt(V(0,0,.007),.006,Z))),
    -.0005,'Black end weight with recessed mount.','Steel',.082);
  const width=left?.049:.037;
  const pod=add('switch_'+side,left?'Left combination switch':'Right combination switch','electrical',
    handed(switches(left,width)),gripLength+width+.004,
    left?'Beam, menu, indicators and horn switches.':'Engine stop and starter switches.',
    'Polymer, copper and steel',.104, -.08);

  const perchDistance=left?.194:.177;
  const fixture=handed(P.lever({type:left?'clutch':'brake',length:left?.188:.172,material:M.blackCastAlu}));
  const blade=fixture.getObjectByName('blade');
  blade.name=left?'clutch_blade_pivot':'brake_blade_pivot';
  fixture.remove(blade);
  if (!left) fixture.getObjectByName('lid').material=M.blackSteel;
  const port=left?V(.007,.005,.006):V(.022,-.025,-.040);
  fixture.add(tube(left?[port,V(.023,.005,.006)]:[port,V(.022,-.019,-.040)],.0048,
    left?M.rubber:M.zincBolt));
  const mirrorBoss=V(.018,.021,s*(left?.023:.007));
  fixture.add(tube([mirrorBoss.clone().add(V(0,-.016)),mirrorBoss],.011,M.blackCastAlu));
  const roll=-.29;
  const perch=add(left?'clutch_perch':'front_master_cylinder',
    left?'Clutch cable perch':'Front brake master cylinder',left?'controls':'brakes',batch(fixture),perchDistance,
    left?'Split perch with cable ferrule and starting interlock.':'Axial brake pump with top cover and banjo.',
    'Aluminium, zinc-plated steel and polymer',left?.13:.24,roll);
  add(left?'clutch_lever':'front_brake_lever',left?'Clutch lever':'Front brake lever',left?'controls':'brakes',
    new Group().add(blade),perchDistance,'Black lever blade with rounded end.','Cast aluminium',.071,roll);
  part('mirror_'+side,'Round rear-view mirror ('+side+')','controls',
    mirror(attached(perch,mirrorBoss),s),[.01,.36,s*.43],
    'Round black shell on a tall two-stage bent inboard post.','Glass, polymer and steel',.24,steered);

  return {grip,blade,gripPoint:attached(gripMount,V(0,0,s*.061)),
    port:attached(perch,port), harness:attached(pod,V(.007,-.035,s*width*.39))};
}

function buildPegs({L,part}) {
  const passenger=V(.160,.493,.199);
  for (const s of [-1,1]) {
    const side=s<0?'left':'right', handed=o=>s<0?P.mirrorZ(o):o;
    // The hanger opens around the master cylinder. Its heel guard sits outboard.
    const support=P.plate(P.filletPolygon([[.384,.330],[.392,.366],[.448,.408],[.468,.402],[.470,.322],[.504,.322],
      [.506,.398],[.532,.392],[.582,.384],[.584,.300],[.560,.276],[.430,.274],[.398,.294]],.006,3),.014,
    {bevel:.003,bevelSegments:1,material:M.blackCastAlu,holes:[P.filletPolygon([[.522,.374],[.566,.366],[.566,.320],[.522,.334]],.005,2)]});
    const heel=P.plate(P.filletPolygon([[.305,.414],[.316,.424],[.352,.424],[.462,.366],[.460,.338],[.424,.336],
      [.420,.300],[.398,.284],[.366,.300]],.005,3),.010,
      {bevel:.003,bevelSegments:1,material:M.blackPlastic,holes:[P.filletPolygon([[.384,.352],[.416,.346],[.410,.326],[.392,.330]],.003,2)]});
    // One flat cast arm sweeps out from the seat carrier to the folding peg.
    const arm=P.loft([[.298,.622,.124,.034],[.286,.603,.137,.033],[.252,.571,.167,.027],[.220,.538,.187,.021],
      [.198,.508,.189,.019],[.180,.483,.189,.016]].map(([x,y,z,w])=>
      [[-1,-.4],[-.8,-1],[.8,-1],[1,-.4],[1,.4],[.8,1],[-.8,1],[-1,.4]].map(([a,b])=>V(x+.82*w*a,y-.57*w*a,z+.007*b))),
      {material:M.blackCastAlu});
    const passengerSupport=new Group().add(arm,
      at(P.plate(P.filletPolygon([[.086,.574],[.106,.586],[.196,.540],[.194,.496],[.150,.497],[.092,.540]],.005,3),.007,
        {bevel:.002,bevelSegments:1,material:M.blackPlastic}),0,0,.182));
    part('footrest_carrier_'+side,'Rider footrest carrier ('+side+')','frame',
      batch(at(support,0,0,s*.155),at(heel,0,0,s*.1695),
        ...[V(.574,.310,s*.163),V(.574,.375,s*.163),V(.386,.313,s*.1755)].map(p=>bolt(p,.008,V(0,0,s)))),
      [.03,.10,s*.43],'Cast carrier and separate heel guard.','Aluminium and polymer',.53);
    part('passenger_footrest_carrier_'+side,'Passenger footrest carrier ('+side+')','frame',
      batch(handed(passengerSupport)),[-.24,.15,s*.38],
      'Swept cast arm from the seat carrier with heel shield.','Aluminium and polymer',.28);
    for(const [type,point,length,width] of [['Rider',L.peg,.087,.033],['Passenger',passenger,.072,.028]]) {
      const peg=P.footpeg({serrated:true,rubber:false,length,width,material:M.blackCastAlu});
      if (type==='Rider') peg.add(at(ring(.0038,.017,M.zincBolt,'y'),0,-.018,length-.008));
      part((type==='Rider'?'footpeg_':'passenger_footpeg_')+side,type+' footrest ('+side+')','controls',
        at(batch(handed(peg)),point.x,point.y,s*point.z),[-.05,-.08,s*.43],
        'Serrated folding peg with separate hinge pin.','Aluminium and steel',.14);
    }
  }
}

function buildPedals({b,part}) {
  const brakeOrigin=V(.528,.297,.169), clevis=V(.486,.303,.155).sub(brakeOrigin);
  const brake=b.node('brakePedal',b.root,brakeOrigin.toArray());
  const brakePad=V(.128,-.029,.045);
  part('rear_brake_pedal','Rear brake pedal','brakes',batch(
    tube([V(0,0),V(.042,-.022,.010),V(.091,-.030,.018),brakePad],.008,M.blackCastAlu),
    tube([V(0,0),V(-.021,.003,-.012),clevis],.006,M.blackCastAlu),
    ring(.013,.019,M.blackCastAlu),at(ring(.005,.023,M.zincBolt),...clevis.toArray()),
    at(ring(.012,.033,M.rubber),...brakePad.toArray()),
    bolt(V(0,0,.014),.008,Z)
  ),[.14,-.07,.43],'Foot pedal, rubber toe piece and rear master cylinder clevis.',
  'Aluminium, steel and rubber',.14,brake);

  // Lower the shaft clear of the lower chain run. Keep the same tie rod
  // with 26 mm vertical separation between ball centres (previously 2 mm).
  const shiftOrigin=V(.475+.153-Math.sqrt(.153**2+.002**2-.026**2),.311,-.171), shaft=V(.635,.300,-.126);
  const shift=b.node('shiftPedal',b.root,shiftOrigin.toArray());
  const arm=b.node('shiftActuator',b.root,shaft.toArray());
  const pedalJoint=V(.021,-.025,.003), armJoint=V(.014,-.040,-.032);
  const shifter=P.mirrorZ(P.shiftLever({length:.126,material:M.blackCastAlu}));
  shifter.add(tube([V(0,0),pedalJoint],.006,M.blackCastAlu),
    at(ring(.007,.012,M.zincBolt),...pedalJoint.toArray()));
  part('shift_lever','Gear shift pedal','drivetrain',batch(shifter),[.1,-.11,-.44],
    'Rubber toe piece, pivot and linkage tab.','Aluminium, steel and rubber',.14,shift);
  part('shift_arm','Selector shaft arm','drivetrain',batch(
    tube([V(0,0),V(.006,-.016,-.026),armJoint],.0065,M.blackCastAlu),
    at(ring(.011,.016,M.blackSteel),0,0,-.007),at(ring(.007,.012,M.zincBolt),...armJoint.toArray())
  ),[.056,.107,-.32],'Splined selector arm connects the external linkage to the gearbox.',
  'Steel and aluminium',.059,arm);
  const rodLength=shiftOrigin.clone().add(pedalJoint).distanceTo(shaft.clone().add(armJoint));
  const rod=batch(ring(.0034,rodLength,M.steel,'y'),...[-1,1].map(s=>at(
    ring(.006,.018,M.darkSteel,'y'),0,s*(rodLength/2-.007),0)));
  part('shift_rod','External shift rod','drivetrain',rod,[.06,.04,-.43],
    'Fixed-length tie rod with articulated ends.','Steel',.06);
  const from=V(0,0), to=V(0,0), delta=V(0,0);
  const radius=Math.hypot(armJoint.x,armJoint.y), restAngle=Math.atan2(armJoint.y,armJoint.x);
  const restSpan=shiftOrigin.clone().add(pedalJoint).sub(shaft);
  const branch=Math.sign(restSpan.x*armJoint.y-restSpan.y*armJoint.x);
  const clevisAngle=Math.atan2(clevis.y,clevis.x);
  const clevisRadius=Math.hypot(clevis.x,clevis.y);
  return state=>{
    brake.rotation.z=Math.PI-Math.asin((clevis.y+.006*input(state.rearBrake))/clevisRadius)-clevisAngle;
    shift.rotation.z=.14*MathUtils.clamp(state.shiftPedal ?? 0,-1,1);
    from.copy(pedalJoint).applyAxisAngle(Z,shift.rotation.z).add(shiftOrigin);
    delta.copy(from).sub(shaft);
    const d=Math.hypot(delta.x,delta.y);
    const planarLengthSq=rodLength**2-(delta.z-armJoint.z)**2;
    const angle=Math.atan2(delta.y,delta.x)+branch*Math.acos(MathUtils.clamp((radius**2+d*d-planarLengthSq)/(2*radius*d),-1,1));
    arm.rotation.z=angle-restAngle;
    to.copy(armJoint).applyAxisAngle(Z,arm.rotation.z).add(shaft);
    rod.position.copy(from).lerp(to,.5);
    rod.quaternion.setFromUnitVectors(Y,delta.copy(to).sub(from).normalize());
  };
}

export function buildControls(ctx) {
  const {b,steered}=ctx;
  const bar=buildBar(ctx);
  const left=barSide(ctx,bar,-1), right=barSide(ctx,bar,1);
  b.rig.throttleGrip=right.grip;
  buildPegs(ctx);
  const feet=buildPedals(ctx);
  const display=buildDisplay(ctx);
  const lines=buildLines(ctx,left,right);
  ctx.controls={left,right,feet,display,lines,grip:steered.localToWorld(right.gripPoint.clone())};
  poseControls(b.state,b,ctx);
}

export function poseControls(state,b,ctx) {
  const {left,right,feet,display,lines}=ctx.controls;
  right.grip.rotation.z=-1.24*input(state.throttle);
  right.blade.rotation.y=-.23*input(state.frontBrake);
  left.blade.rotation.y=.23*input(state.clutch);
  feet(state);
  lines.update(state);
  display(state.speed ?? 0,state.rpm ?? 0,state.gear ?? 0,state);
}
