import { Group, MathUtils, Matrix4, MeshStandardMaterial, Quaternion } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic, withFinish } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { buildDisplay } from './controls-display.js';
import { buildLines } from './controls-lines.js';

export { f900xrDisplay, instrumentAspect } from './controls-display.js';

const X=V(1,0), Y=V(0,1), Z=V(0,0,1);
const red=plastic('#b72621'), marking=plastic('#d7dcdf'), // Pale cast aluminium of the clamps and footrest carriers.
  alloy=withFinish(new MeshStandardMaterial({color:0xd6d8d9,metalness:.42,roughness:.46}),'cast');
const box=(w,h,d,r,material,x,y,z)=>at(P.roundedBox(w,h,d,r,{material,segments:1}),x,y,z);
const tube=(path,r,material=M.blackSteel)=>P.tube(path,r,{radial:8,segments:(path.length-1)*4,material});
const bolt=(p,d=.006,axis=Y)=>{
  const mesh=at(P.bolt({d,len:.009,head:'allen'}),...p.toArray());
  mesh.quaternion.setFromUnitVectors(Z,axis);
  return mesh;
};
const ring=(r,length,material,axis='z')=>P.lathe([
  [0,-length/2],[r*.89,-length/2],[r,-length*.36],[r,length*.36],[r*.89,length/2],[0,length/2]
],{axis,material,segments:20});

function barAndRisers(ctx) {
  const {b,L,part,steered}=ctx;
  const riser=V(-.009,.047,0);
  const center=riser.clone().applyAxisAngle(Z,L.rake).add(L.headTop);
  const bar=P.handlebar({width:.815,rise:.064,sweep:.115,centerHalf:.096,endLength:.226,
    crossbar:false,material:M.aluminum});
  const sleeve=P.lathe([[.010,-.105],[.011,-.105],[.0142,-.091],[.0142,.091],
    [.011,.105],[.010,.105]],{axis:'z',material:M.aluminum,segments:20});
  bar.add(sleeve);
  bar.position.copy(center);
  part('handlebar','Tapered tubular handlebar','controls',bar,[.02,.27,0],
    '28.6 mm central clamp section tapers to the 22 mm controls and weighted ends.','Aluminium',.78,steered);
  for (const s of [-1,1]) {
    const z=s*.052, x=riser.x;
    const clamp=batch(box(.044,.045,.043,.006,alloy,x,.022,z),
      box(.046,.016,.045,.006,M.darkSteel,x,.053,z),
      at(ring(.018,.040,alloy),x,.041,z),
      ...[-1,1].map(t=>bolt(V(x+t*.016,.063,z),.008)));
    part('handlebar_riser_'+(s<0?'left':'right'),'Handlebar saddle and cap','controls',clamp,
      [.01,.23,s*.15],'Split saddle and two clamp screws mount the bar to the upper yoke.',
      'Cast aluminium and steel',.24,b.rig.steer);
  }
  const lock=at(P.ignitionSwitch(),.043,.010,0);
  lock.getObjectByName('key').scale.y=.60;
  part('ignition_switch','Keyed ignition and steering lock','electrical',lock,[.12,.24,.13],
    'Transponder antenna and keyed ignition switch above the steering head.','Steel and polymer',.20,b.rig.steer);
  return bar;
}

function switchPod(left,width) {
  const casing=P.switchHousing({width,buttons:0});
  const shell=[casing.getObjectByName('housing'),
    box(.038,.002,width*.88,.001,M.darkSteel,0,-.015,width/2),
    bolt(V(-.006,-.022,width*.40),.004,Y.clone().negate())];
  if (left) {
    shell.push(
      box(.014,.019,.016,.004,M.greyPlastic,-.027,.007,.012), // menu rocker
      box(.012,.009,.019,.003,M.darkSteel,-.026,-.008,.032), // indicators
      box(.011,.008,.013,.003,M.greyPlastic,-.028,-.019,.030), // horn
      box(.010,.012,.013,.003,red,-.027,.022,.032), // hazard
      tube([V(-.0322,.019,.027),V(-.0322,.025,.032),V(-.0322,.019,.037),V(-.0322,.019,.027)],.00055,marking),
      tube([V(-.0326,.007,.008),V(-.0326,.007,.016)],.0006,marking),
      box(.009,.010,.009,.002,M.greyPlastic,-.025,.022,.014), // ASC
      box(.013,.010,.017,.003,M.greyPlastic,.021,.022,.027), // trigger
      tube([V(.006,-.017,.017),V(.014,-.027,.017)],.005,M.rubber)
    );
  } else {
    shell.push(
      box(.017,.024,.022,.004,red,-.025,.010,.019), // combined stop and start
      tube([V(-.034,.009,.015),V(-.034,.014,.015),V(-.034,.014,.023),V(-.034,.009,.023)],.00055,marking),
      tube([V(-.034,.012,.019),V(-.034,.017,.019)],.00055,marking),
      box(.014,.005,.015,.002,M.greyPlastic,-.024,-.009,.019),
      box(.013,.009,.022,.003,M.greyPlastic,-.021,.025,.018), // mode
      tube([V(.005,-.017,.013),V(.012,-.027,.013)],.005,M.rubber)
    );
  }
  return batch(...shell);
}

function mirrorHead() {
  // Pointed inboard, full outboard, with a deep shell (P90373138 and P90373142).
  const stemTop=V(-.022,.158,.062);
  const housing=[
    [-.080,-.034],[-.030,-.044],[.040,-.038],[.070,-.012],[.068,.026],
    [.034,.052],[-.012,.044],[-.056,.010]
  ];
  const head=new Group();
  head.position.copy(stemTop).add(V(-.012,.032,.058));
  head.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(Z,Y,X.clone().negate()));
  head.quaternion.multiply(new Quaternion().setFromAxisAngle(Z,-.20));
  const lens=M.polishedAlu.clone();
  lens.color.set('#93a4ad');
  lens.metalness=.51;
  lens.roughness=.24;
  head.add(
    P.loft([[.010,1],[-.002,1],[-.018,.93],[-.034,.72],[-.044,.42]].map(([z,k])=>
      P.filletPolygon(housing,.017,4).map(p=>V((p.x??p[0])*k-(1-k)*.022,(p.y??p[1])*k-(1-k)*.010,z))),{material:M.blackPlastic}),
    at(P.plate(P.filletPolygon(housing.map(([x,y])=>[x*.90,y*.86]),.015,4),.002,{material:lens,bevel:.001}),0,0,.011)
  );
  return new Group().add(head,
    P.rectTube([V(0,0),V(-.003,.066,.004),V(-.014,.114,.028),stemTop,stemTop.clone().add(V(-.004,.014,.024))],.010,.015,
      {material:M.blackSteel,cornerRadius:.004,bendRadius:.022}),
    ring(.012,.024,M.blackSteel,'y'),
    at(ring(.009,.024,M.rubber,'y'),-.001,.024,.003),
    at(ring(.0115,.034,M.blackPlastic,'y'),-.001,.050,.003)
  );
}

function barSide(ctx,bar,s) {
  const {part,steered}=ctx;
  const left=s<0, side=left?'left':'right';
  const end=bar.userData.ends[side];
  const z=end.dir.clone().multiplyScalar(s);
  const x=X.clone().addScaledVector(z,-z.x).normalize();
  const base=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,z.clone().cross(x),z));
  const handed=o=>left?P.mirrorZ(o):o;
  const add=(id,name,category,o,dist,desc,material,mass,roll=0)=>{
    o.position.copy(bar.position).add(end.pos).addScaledVector(end.dir,-dist);
    o.quaternion.copy(base).multiply(new Quaternion().setFromAxisAngle(Z,roll));
    return part(id,name,category,o,[.09,.16,s*.32],desc,material,mass,steered);
  };
  const attached=(object,p)=>p.applyQuaternion(object.quaternion).add(object.position);
  const gripLength=.120;
  const grip=new Group().add(handed(P.grip({length:gripLength,dia:.032})));
  grip.name=left?'fixed_grip':'throttle_twist';
  const gripMount=add('grip_'+side,left?'Left rubber grip':'Electronic throttle twist grip','controls',
    new Group().add(grip),gripLength,left?'Fixed ribbed rubber grip.':
      'Electronic twist tube with a contactless position sensor.','Rubber and polymer',.090);
  add('bar_end_'+side,'Weighted bar end ('+side+')','controls',
    handed(batch(at(ring(.015,.021,M.blackSteel),0,0,.004),bolt(V(0,0,.015),.006,Z))),
    0,'Steel end weight with recessed fastener.','Steel',.082);

  const width=left?.049:.039;
  const clearance=left?.015:.012;
  const distance=gripLength+width+clearance;
  const sw=add('switch_'+side,left?'Left multifunction switch':'Right multifunction switch',
    'electrical',handed(switchPod(left,width)),distance,left?'Beam trigger, hazard, traction control, indicators, horn and menu rocker.':
      'Road and Rain selection and combined starter/stop rocker.','Polymer, copper and steel',.11);
  const wheel=left
    ? batch(ring(.024,.014,M.blackPlastic),ring(.022,.016,M.rubber),
      ...Array.from({length:14},(_,i)=>{
        const a=i*Math.PI/7;
        const tread=box(.004,.003,.012,.0008,M.greyPlastic,.023*Math.cos(a),.023*Math.sin(a),0);
        tread.rotation.z=a;
        return tread;
      }))
    : batch(ring(.023,.011,M.blackPlastic),
      box(.026,.025,.012,.004,M.blackPlastic,.013,-.009,0),
      tube([V(.016,-.016),V(.022,-.025)],.0046,M.rubber),
      bolt(V(.014,-.013,.002),.004,Y.clone().negate()));
  const adjacent=add(left?'multicontroller':'throttle_sensor',left?'Multi-Controller wheel':'Electronic throttle sensor',
    left?'controls':'electrical',handed(wheel),gripLength+clearance/2,
    left?'Knurled rotary and tilt wheel controls the TFT and navigation menus.':
      'Sensor collar and connector route throttle demand to the main electrical harness.','Polymer and electronics',.065);

  const perchDistance=distance+.013;
  const lever=handed(P.lever({type:left?'clutch':'brake',length:left?.161:.153,material:M.blackCastAlu}));
  const pivot=lever.getObjectByName('blade');
  pivot.name=left?'clutch_blade_pivot':'brake_blade_pivot';
  lever.remove(pivot);
  const port=left?V(-.011,.004,.006):V(.025,-.026,-.044);
  if (!left) lever.getObjectByName('lid').material=M.darkSteel;
  lever.add(tube(left?[V(.002,.004,.006),port]:[V(.022,-.020,-.040),port],.0045,left?M.rubber:M.zincBolt));
  const mirrorBase=V(.022,.030,s*.010);
  lever.add(at(ring(.012,.020,M.blackCastAlu,'y'),mirrorBase.x,mirrorBase.y-.006,mirrorBase.z));
  const roll=-.13;
  const body=add(left?'clutch_perch':'front_master_cylinder',left?'Clutch cable perch':'Front brake master cylinder',
    left?'controls':'brakes',lever,perchDistance,
    left?'Split perch, cable ferrule and starter interlock.':'Axial pump with top cover, sight glass and banjo outlet.',
    'Aluminium, zinc-plated steel and polymer',left?.15:.27,roll);
  add(left?'clutch_lever':'front_brake_lever',left?'Clutch lever':'Front brake lever',
    left?'controls':'brakes',new Group().add(pivot),perchDistance,
    'Pivoted alloy blade with rounded end.','Cast aluminium',.079,roll);
  const mirror=at(handed(mirrorHead()),...attached(body,mirrorBase).toArray());
  part('mirror_'+side,'Rear-view mirror ('+side+')','controls',mirror,[.02,.39,s*.38],
    'Asymmetric tapered mirror on a bent stem threaded into the perch.','Glass, polymer and steel',.29,steered);

  return {grip,pivot,gripPoint:attached(gripMount,V(0,0,s*.063)),port:attached(body,port),
    switchPort:attached(sw,V(.012,-.027,s*(left?.017:.013))),
    throttlePort:left?null:attached(adjacent,V(.022,-.025))};
}

function footControls({b,L,part}) {
  const {x,y}=L.peg;
  const passenger=V(.282,.438,.194);
  for (const s of [-1,1]) {
    const side=s<0?'left':'right', handed=o=>s<0?P.mirrorZ(o):o;
    // The left casting reaches forward over the front sprocket and leaves a
    // three-cornered window (P90373153). It stops below the selector arm.
    const carrier=P.plate(s<0 ? P.filletPolygon([[.530,.262],[.560,.244],[.650,.246],[.688,.296],[.754,.306],[.764,.330],
      [.760,.424],[.744,.440],[.690,.440],[.682,.486],[.644,.476],[.580,.398],[.570,.302]],.008) : [[.530,.262],[.560,.244],[.650,.246],[.668,.292],
      [.658,.362],[.682,.452],[.678,.486],[.644,.476],[.580,.398],[.570,.302]],.010,
      {bevel:.004,material:alloy,holes:[{x:.607,y:.389,r:.023},
        ...s<0 ? [P.filletPolygon([[.738,.420],[.662,.394],[.704,.338],[.740,.344]],.008)] : []]});
    const heel=P.plate([[.466,.420],[.522,.428],[.556,.412],[.580,.362],[.566,.330],[.572,.300],[.556,.290],[.502,.316],[.480,.346],[.466,.384]],.006,
      {material:M.blackPlastic,bevel:.003});
    const passengerStay=P.plate([[.260,.439],[.293,.425],[.544,.320],[.558,.351],
      [.500,.430],[.430,.478],[.304,.475]],.016,{material:alloy,bevel:.004,
      holes:[P.roundedHull([[.325,.450,.009],[.428,.418,.014],[.501,.377,.010]])]});
    part('footrest_carrier_'+side,'Footrest carrier and heel plate ('+side+')','frame',batch(
      at(carrier,0,0,s*.175),at(heel,0,0,s*.186),at(passengerStay,0,0,s*.179),
      tube([V(.302,.479,s*.179),V(.300,.549,s*.172),V(.388,.603,s*.157)],.010),
      ...[[.664,.470],[.607,.389],[.622,.276],[.654,.296],[.562,.372],[.553,.301],...s<0?[[.748,.324]]:[]].map(([x,y])=>bolt(V(x,y,s*.185),.009,V(0,0,s)))
    ),[-.04,.10,s*.43],'Cast carrier with heel shield and triangulated passenger extension.','Aluminium and polymer',.63);

    const foot=P.footpeg({serrated:false,rubber:true,length:.089,width:.035,material:alloy});
    foot.add(at(ring(.0045,.020,M.zincBolt,'y'),.003,-.017,.075));
    part('footpeg_'+side,'Rider footrest ('+side+')','controls',at(handed(foot),x,y,s*.179),
      [.03,-.05,s*.40],'Folding rubber-topped rider peg with hinge pin and outboard feeler.',
      'Aluminium, rubber and steel',.14);
    part('passenger_footpeg_'+side,'Passenger footrest ('+side+')','controls',
      at(handed(P.footpeg({serrated:false,rubber:true,length:.077,width:.031,material:alloy})),
        passenger.x,passenger.y,s*passenger.z),[-.17,.03,s*.37],
      'Rubber-topped folding passenger peg on the carrier extension.','Aluminium and rubber',.13);
  }

  const brakeOrigin=V(.595,.265,.181), clevis=V(.548,.255,.171).sub(brakeOrigin);
  const brake=b.node('brakePedal',b.root,brakeOrigin.toArray());
  const brakeTip=V(.149,-.025,.027);
  const pad=box(.038,.008,.041,.002,alloy,brakeTip.x,brakeTip.y,brakeTip.z+.024);
  const pedal=batch(at(ring(.013,.020,alloy),0,0),
    tube([V(0,0),V(.045,-.014,.016),V(.100,-.023,.022),brakeTip],.008,alloy),
    tube([V(0,0),V(-.024,-.006,-.010),clevis],.007,alloy),pad,
    ...Array.from({length:5},(_,i)=>box(.031,.003,.002,.001,M.darkSteel,
      brakeTip.x,brakeTip.y+.004,brakeTip.z+.010+i*.007)),
    bolt(V(0,0,.016),.009,Z));
  pedal.userData.clevis=clevis.toArray();
  part('rear_brake_pedal','Rear brake pedal','brakes',pedal,[.11,-.06,.40],
    'Foot pad pivots on the carrier and raises the hydraulic pump pushrod.','Cast aluminium and steel',.18,brake);

  const shiftOrigin=V(.583,.273,-.181);
  const shift=b.node('shiftPedal',b.root,shiftOrigin.toArray());
  const shiftLever=P.mirrorZ(P.shiftLever({length:.149,material:alloy}));
  const joint=V(.016,.040,-.008);
  shiftLever.add(tube([V(0,0),joint],.007,alloy),at(ring(.008,.010,M.steel),...joint.toArray()));
  part('shift_lever','Gear shift pedal','drivetrain',shiftLever,[.10,-.04,-.40],
    'Rubber toe piece pivots on the footrest carrier and actuates a ball-jointed rod.',
    'Aluminium and rubber',.16,shift);
  const shiftArmTop=V(.698,.452,-.183), shiftArmPivot=V(.728,.460,-.178);
  const arm=b.node('shiftActuator',b.root,shiftArmPivot.toArray());
  const topLocal=shiftArmTop.clone().sub(shiftArmPivot);
  part('shift_arm','Selector shaft arm','drivetrain',batch(
    tube([V(0,0),topLocal],.007,alloy),at(ring(.009,.016,M.darkSteel),0,0),
    at(ring(.007,.009,M.steel),...topLocal.toArray())),[.04,.11,-.32],
    'Splined selector arm connects the gearbox shaft to the external shift rod.','Steel',.066,arm);
  const link=new Group().add(ring(.004,1,M.steel,'y'));
  part('shift_rod','External shift rod','drivetrain',link,[.07,.08,-.43],
    'Adjustable shift link between the pedal and selector arm.','Steel',.063);
  const bot=V(0,0),top=V(0,0),delta=V(0,0);
  const shiftLength=shiftOrigin.clone().add(joint).distanceTo(shiftArmTop);
  const shiftRadius=Math.hypot(topLocal.x,topLocal.y);
  const shiftAngle=Math.atan2(topLocal.y,topLocal.x);
  const restSpan=shiftOrigin.clone().add(joint).sub(shiftArmPivot);
  const branch=Math.sign(restSpan.x*topLocal.y-restSpan.y*topLocal.x);
  return (s,input)=>{
    brake.rotation.z=-Math.asin(.006*input(s.rearBrake)/Math.abs(clevis.x));
    shift.rotation.z=.13*MathUtils.clamp(s.shiftPedal ?? 0,-1,1);
    bot.copy(joint).applyAxisAngle(Z,shift.rotation.z).add(shiftOrigin);
    delta.copy(bot).sub(shiftArmPivot);
    const target=Math.sqrt(shiftLength**2-(delta.z-topLocal.z)**2);
    const d=Math.hypot(delta.x,delta.y);
    // Circle intersection keeps both ball joints on the fixed-length rod.
    const a=Math.atan2(delta.y,delta.x)+branch*Math.acos(MathUtils.clamp((shiftRadius**2+d*d-target**2)/(2*shiftRadius*d),-1,1));
    arm.rotation.z=a-shiftAngle;
    top.copy(topLocal).applyAxisAngle(Z,arm.rotation.z).add(shiftArmPivot);
    link.position.copy(bot).lerp(top,.5);
    delta.copy(top).sub(bot);
    link.scale.y=delta.length();
    link.quaternion.setFromUnitVectors(Y,delta.normalize());
  };
}

export function buildControls(ctx) {
  const {b,steered}=ctx;
  const bar=barAndRisers(ctx);
  const left=barSide(ctx,bar,-1), right=barSide(ctx,bar,1);
  b.rig.throttleGrip=right.grip;
  const feet=footControls(ctx);
  const display=buildDisplay(ctx);
  const lines=buildLines(ctx,left,right);
  ctx.controls={left,right,feet,display,lines,grip:steered.localToWorld(right.gripPoint.clone())};
  poseControls(b.state,b,ctx);
}

export function poseControls(s,b,ctx) {
  const {left,right,feet,display,lines}=ctx.controls;
  const input=v=>MathUtils.clamp(v ?? 0,0,1);
  right.grip.rotation.z=-1.24*input(s.throttle);
  right.pivot.rotation.y=-.20*input(s.frontBrake);
  left.pivot.rotation.y=.20*input(s.clutch);
  feet(s,input);
  lines.update(s);
  display(s.speed ?? 0,s.rpm ?? 0,s.gear ?? 0,s);
}
