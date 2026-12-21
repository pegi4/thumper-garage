import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { vit401g2ValveTimingDeg as timing } from '../../data/vit401g2.js';
import { V, at, batch } from './layout.js';

// LC4c. Shared Vitpilen rig conventions and primitive profiles from vit401g1.
// MY24 EU parts 249633610/3620, 249633330/3360, 249633210, 24A6153020.
// Primary and timing sprocket share the right journal (M16 nut, service-data).
// Left balancer gear, right pump drive inferred from 249633030/3510.
// Internal spacing, sprocket sizes, lever ratios and casting profiles are estimates.
const pi = Math.PI, tau = pi*2, deg = pi/180;
const sides = [-1,1];
const cast = (color,metalness) => withFinish(new THREE.MeshStandardMaterial({
  color, metalness, roughness:.43,
}), 'cast');
const black = cast(0x28282a,.49), edge = cast(0x484749,.58);
const bronze = cast(0xa18573,.68), bright = cast(0xc0a28c,.72);
const camX = .032, camY = .276, chainZ = .059, pitch = .00635;
const axis = V(0,0,1);
export const vitHeadWaterSeat = V(.922,.546,-.092);
const box = (w,h,d,x,y,z,material=black,r=.003) =>
  at(P.roundedBox(w,h,d,r,{material,segments:2}),x,y,z);
const tube = (a,b,r,material=black) => P.tube([a,b],r,{material,segments:1,radial:14});
function turn(r,a,b,material=M.steel,hole=0,direction='z') {
  return P.lathe([[hole,a],[r,a],[r,b],[hole,b]],{closed:true,axis:direction,material,segments:r>.035?48:24});
}
function bolt(x,y,z,sign=1) {
  const head = new THREE.Mesh(P.boltHeadGeometry(.006,'flange'),M.zincBolt);
  if(sign<0) head.rotation.x=pi;
  return at(head,x,y,z);
}

// Convert the Lab's 1 mm events to the seat events used by BikeModel.
function events(open,close,max) {
  const u = Math.asin((.001/max)**(2/3))/pi;
  const ramp = u*(close-open)/(1-2*u);
  return [open-ramp,close+ramp];
}

export function buildEngine({ b,L,S,add }) {
  const r = b.rig, spec = S.engine, trans = S.transmission;
  const tilt = spec.cylinder_tilt_deg*deg, dir = V(Math.sin(tilt),Math.cos(tilt));
  const stroke = spec.stroke_mm/1000, rodLength = spec.conrod_mm/1000;
  const valveLiftIn = spec.valve_lift_in_mm/1000, valveLiftEx = spec.valve_lift_ex_mm/1000;
  const [ivo,ivc] = events(timing.ivo,timing.ivc,valveLiftIn);
  const [evo,evc] = events(timing.evo,timing.evc,valveLiftEx);
  Object.assign(b.engineParams,{cylinderAxis:dir,stroke,rodLength,valveLiftIn,valveLiftEx,ivo,ivc,evo,evc});
  const engine = r.engine = b.node('engine',b.root,L.crank.toArray());
  const top = b.node('cylFrame',engine);
  top.rotation.z = -tilt;
  function put(id,name,object,explode,desc,parent=engine,group='engine',material='Steel') {
    return add({id,name,object,explode,explodeDelay:.3,parent,group,info:{desc,material}});
  }
  const main = L.clutch.clone().sub(L.crank), out = L.countershaft.clone().sub(L.crank);
  const crank = r.crank = b.node('crank',engine);
  const pin = r.piston = b.node('piston',engine,dir.clone().multiplyScalar(rodLength+stroke/2).toArray());
  pin.rotation.z = -tilt;
  r.conrod = b.node('conrod',engine);
  const webs = P.crankshaft({stroke,flywheelDia:.109,flywheelWidth:.019,gap:.025,
    pinDia:.031,mainDia:.028,leftLength:.078,rightLength:.044});
  for(const name of ['camSprocket','primaryGear']) webs.getObjectByName(name).removeFromParent();
  webs.rotation.z = -tilt;
  put('crankshaft','Crankshaft and webs',webs,[0,-.26,0],'64 mm stroke with a single offset crankpin.',crank);
  put('conrod','Connecting rod',P.conrod({length:rodLength,bigEnd:.031,smallEnd:.019}),
    [-.09,-.18,.18],'Estimated 115 mm between centres.',r.conrod);
  put('piston','Piston and rings',P.piston({bore:.089,compressionHeight:.025,crown:'flat',skirt:.022,pinDia:.019}),
    [.18,.43,.09],'89 mm bore with two compression rings and an oil ring.',pin,'engine','Aluminium alloy');
  put('wrist_pin','Piston pin',P.wristPin({dia:.019,length:.068}),[.11,.38,.27],'Hollow gudgeon pin.',pin);
  put('crank_timing_gear','Timing drive sprocket',wheel(14),[.04,-.11,.26],'Half the cam sprocket tooth count.',crank);
  const rotor = P.flywheelRotor({od:.115,depth:.034});
  rotor.rotation.x=pi;
  put('magneto_rotor','Alternator rotor',at(rotor,0,0,-.071),[0,-.09,-.36],'Permanent magnets inside the spinning bell.',crank,'electrical');
  put('stator','Generator stator',at(P.stator({od:.085,id:.046,width:.015}),0,0,-.094),
    [0,0,-.44],'Fixed copper windings.',engine,'electrical','Copper and steel');
  put('starter_motor','Electric starter',batch(at(P.starterMotor({dia:.051,length:.112}),-.083,.097,-.008),tube([-.083,.113,-.040],[-.083,.123,-.040],.005,M.steel)),
    [-.2,.1,-.28],'Starter motor above the transmission.',engine,'electrical');
  const oil = lubrication(b,put,engine,trans.primary_teeth,main);
  const balancer = b.node('balanceShaft',engine,[.083,-.018,0]);
  const module = balancer.position.length()/36;
  const balance = P.balancerShaft({length:.126,dia:.017,weightRadius:.025,weightWidth:.032,gearTeeth:36,module});
  balance.getObjectByName('weight').rotation.z=-tilt;
  const gear=balance.children.at(-1);
  gear.position.z=-.051;
  gear.rotation.z = 2*Math.atan2(-.018,.083)+pi/36;
  const blades=[turn(.019,.069,.071,edge),turn(.006,.060,.081)];
  for(let i=0;i<6;i++) {
    const a=tau*i/6;
    const fin=box(.015,.002,.006,.011*Math.cos(a),.011*Math.sin(a),.074,M.steel,.0007);
    fin.rotation.z=a+.30;
    blades.push(fin);
  }
  put('water_pump_rotor','Coolant impeller',batch(...blades),[.22,-.06,.14],
    'Six-vane rotor on the balance shaft extension (estimated).',balancer,'cooling');
  put('balancer','Balance shaft',balance,[.23,-.09,.12],'Counter-rotates once per crank revolution.',balancer);
  put('balancer_drive','Balance drive gear',at(spur({teeth:36,module,width:.012,bore:.024}),0,0,-.051),
    [.13,-.14,-.33],'Matched gear pair.',crank);
  const headPoint = v=>v.clone().sub(L.crank).applyAxisAngle(axis,tilt).toArray();
  const release=castings(b,put,L,top,headPoint,main,oil.rotor.position);
  const valvetrain = valveDrive(b,put,top,spec);
  const gearbox = transmission(b,put,engine,crank,trans,main,out);
  r.extra.vitEngine = {oil,release,balancer,...valvetrain,...gearbox};
}

// Hidden gears use the same involute as the full-detail primitive, without
// the bevel around every tooth. Keep the pitch metadata for mesh checks.
function spur({teeth,module,width,bore}) {
  const {outline,pitchRadius,tipRadius}=P.gearOutline(teeth,module,{flankPts:3});
  const gear=P.plate(outline,width,{holes:[{x:0,y:0,r:bore/2,n:24}],bevel:0,material:M.steel});
  gear.userData={teeth,module,pitchRadius,tipRadius};
  return gear;
}

function wheel(teeth) {
  return at(P.sprocket({teeth,pitch,roller:.0036,thickness:.004,bolts:0,spline:false,
    bore:teeth===14?.020:.016,lightening:false,material:M.steel}),0,0,chainZ);
}

function valveDrive(b,put,top,spec) {
  const rows = [];
  for(const s of sides) {
    const intake = s<0, kind = intake?'intake':'exhaust';
    const max = intake?b.engineParams.valveLiftIn:b.engineParams.valveLiftEx;
    const center = intake?(timing.ivo+timing.ivc)/2:(timing.evo+timing.evc)/2;
    const cam = b.node('cam_'+kind,top,[s*camX,camY,0]);
    b.rig.cams.push(cam);
    const length=.079, angle=17*deg, baseY=.182, headX=.0175;
    const pivotX=.014, padX=camX-pivotX, tipX=headX+length*Math.sin(angle)-pivotX;
    const pivotY=baseY+length*Math.cos(angle)+.002;
    const lever = b.node('finger_'+kind,top,[s*pivotX,pivotY,0]);
    const fingers=[turn(.003,-.036,.036,M.steel)], springs=[], lobes=[];
    for(const side of sides) {
      const z=side*.019, suffix=kind+(side<0?'_left':'_right');
      const valve = b.node('stem_'+suffix,top,[s*headX,baseY,z]);
      valve.rotation.z=-s*angle;
      (intake?b.rig.intakeValves:b.rig.exhaustValves).push(valve);
      const headDia=(intake?spec.valve_head_in_mm:spec.valve_head_ex_mm)/1000;
      put('valve_'+suffix,kind+' valve '+(side<0?'L':'R'),
        batch(P.valve({headDia,length,material:intake?M.stainless:M.heatBlued}),turn(.005,length-.002,length,M.steel,0,'y')),
        [s*.13,.5,side*.12],headDia*1000+' mm valve with clearance shim.',valve);
      const spring=P.valveSpring({od:.021,wire:.0025,length:.035,inner:false});
      spring.rotation.z=valve.rotation.z;
      spring.position.copy(valve.position).add(V(0,length-.039,0).applyQuaternion(valve.quaternion));
      put('valve_spring_'+suffix,kind+' spring '+(side<0?'L':'R'),spring,
        [s*.15,.54,side*.19],'Single return spring, seat and retainer.',top);
      springs.push(spring);
      fingers.push(turn(.006,z-.005,z+.005,M.darkSteel,.003),
        box(tipX+.003,.004,.009,s*tipX/2,0,z,M.steel,.001),
        box(.013,.003,.01,s*padX,.0025,z,M.chrome,.001));
      lobes.push({z,angle:180-center/2,lift:max*padX/tipX,width:.011});
    }
    put('rocker_'+kind,kind+' cam levers',batch(...fingers),[s*.17,.62,0],
      'Two finger followers on a shared pivot axis.',lever);
    put('camshaft_'+kind,kind+' camshaft',batch(P.camshaft({length:.099,baseCircle:2*(camY-pivotY-.004),
      lobes,journalDia:.016,sprocket:null}),turn(.008,.048,.064)),[s*.21,.66,.08],
      'Twin lobes acting through cam levers.',cam);
    put('cam_sprocket_'+kind,kind+' timing wheel',wheel(28),[s*.18,.6,.22],
      'One cam revolution per 720° cycle.',cam);
    rows.push({s,lever,springs,tipX,angle,valve:(intake?b.rig.intakeValves:b.rig.exhaustValves)[0]});
  }
  const chain=timingChain();
  put('cam_chain','Cam chain',chain.object,[0,.08,.32],'Endless three-wheel drive, estimated 14 and 28 teeth.',top);
  const rails=sides.map(s=>tube([s*.027,.049,chainZ],[s*.060,.235,chainZ],.0035));
  put('cam_chain_guides','Cam chain guides',batch(...rails,box(.056,.004,.009,0,.306,chainZ)),
    [.08,.12,.22],'Guide blade, tensioner rail and upper guide.',top,'engine','Polymer');
  return {rows,chain};
}

// Clockwise loop of external tangents and pitch arcs. Cache the sampled path
// and animate the individual links as a single draw, following the SX 125 rig.
function timingChain() {
  const small=pitch/(2*Math.sin(pi/14)), big=pitch/(2*Math.sin(pi/28));
  const a=Math.atan2(camX,camY)+Math.asin((big-small)/Math.hypot(camX,camY));
  const path=[], distances=[];
  function arc(x,y,r,start,end) {
    for(let i=0;i<=40;i++) {
      const t=start+(end-start)*i/40;
      path.push(V(x+r*Math.cos(t),y+r*Math.sin(t)));
    }
  }
  arc(0,0,small,-a,a-pi);
  arc(-camX,camY,big,pi+a,pi/2);
  arc(camX,camY,big,pi/2,-a);
  path.push(path[0]);
  let length=0;
  path.forEach((v,i)=>distances.push(length+=i?v.distanceTo(path[i-1]):0));
  const count=2*Math.round(length/pitch/2);
  const plate=new THREE.BoxGeometry(pitch,.0036,.0008);
  const roller=new THREE.CylinderGeometry(.0016,.0016,.007,8).rotateX(pi/2);
  const link=batch(...sides.map(s=>at(new THREE.Mesh(plate,M.chain),0,0,s*.0027)),
    at(new THREE.Mesh(roller,M.chain),-pitch/2,0));
  const object=new THREE.InstancedMesh(link.children[0].geometry,M.chain,count);
  object.position.z=chainZ;
  const mat=new THREE.Matrix4();
  let last;
  function update(th) {
    if(last===th||!object.visible) return;
    last=th;
    const shift=(th*14/tau%1+1)%1;
    let j=1;
    for(let i=0;i<count;i++) {
      const d=(i+shift)*length/count;
      while(distances[j]<d) j++;
      const p=path[j-1],q=path[j],u=(d-distances[j-1])/(distances[j]-distances[j-1]);
      mat.makeRotationZ(Math.atan2(q.y-p.y,q.x-p.x));
      mat.setPosition(p.x+(q.x-p.x)*u,p.y+(q.y-p.y)*u,0);
      object.setMatrixAt(i,mat);
    }
    object.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {object,update};
}

function transmission(b,put,engine,crank,trans,main,out) {
  function drive(id,name,obj,explode,desc,parent) {
    put(id,name,obj,explode,desc,parent,'drivetrain');
  }
  const input=b.node('vitInput',engine,main.toArray());
  const output=b.node('vitOutput',engine,[out.x,out.y,0]);
  const basket=b.node('vitBasket',engine,main.toArray());
  const [a,c]=trans.primary_teeth, module=2*main.length()/(a+c);
  const primary=at(spur({teeth:a,module,width:.012,bore:.024}),0,0,.069);
  primary.rotation.z=Math.atan2(main.y,main.x);
  drive('primary_gear','Primary drive pinion',primary,
    [.08,-.13,.37],a+' teeth.',crank);
  const carrier=P.clutchBasket({od:.125,depth:.04,gearTeeth:c,module});
  carrier.getObjectByName('primaryGear').rotation.z=primary.rotation.z+pi+pi/c;
  drive('clutch_basket','Clutch basket',at(carrier,0,0,.076),[0,0,.39],c+' tooth primary wheel.',basket);
  const stack=P.clutchPack({od:.110,id:.073,plates:7,springs:3});
  // Installed preload shortens the generic 30 mm coils by 6 mm.
  const springs=stack.getObjectByName('springs');
  springs.scale.z=.8;
  springs.position.z=.2*(stack.userData.stackHeight+.006);
  stack.getObjectByName('springBolts').position.z-=.006;
  const friction=batch(stack.getObjectByName('frictionCores'),stack.getObjectByName('friction'));
  friction.rotation.z=pi/8;
  drive('clutch_friction_plates','Friction plates',at(friction,0,0,.083),[0,0,.45],
    'Outer tabs rotate with the basket.',basket);
  const pressure=b.node('pressure',input);
  drive('clutch_pressure_plate','Pressure plate',stack.getObjectByName('pressurePlate').translateZ(.083),
    [0,0,.55],'Lifts away from the plates when the cable is pulled.',pressure);
  drive('clutch_pack','Clutch steels and springs',batch(at(stack,0,0,.083),turn(.033,.083,.114,edge,.01)),
    [0,0,.49],'Inner hub, steel plates and three pressure springs.',input);
  drive('mainshaft','Main shaft',turn(.009,-.058,.132),[-.02,-.16,.33],'Clutch input.',input);
  drive('countershaft','Countershaft',turn(.011,out.z-.007,.058),[-.12,-.15,-.34],
    'Splined left end for the 14 tooth final sprocket.',output);
  const delta=output.position.clone().sub(main), angle=Math.atan2(delta.y,delta.x);
  // From the integral first pinion toward the clutch per the two shaft fiches.
  const order=[1,5,3,4,6,2];
  const pairs=trans.gear_teeth.map((teeth,i)=>{
    const [n,m]=teeth.split(':').map(Number), module=2*delta.length()/(n+m);
    const z=(order.indexOf(i+1)-2.5)*.016;
    const pinion=at(spur({teeth:n,module,width:.012,bore:.018}),0,0,z);
    const wheel=at(spur({teeth:m,module,width:.012,bore:.022}),0,0,z);
    drive('gear_'+(i+1)+'_input','Gear '+(i+1)+' drive',pinion,
      [-.02,-.22,.28+.06*i],n+' teeth.',input);
    drive('gear_'+(i+1)+'_output','Gear '+(i+1)+' driven',wheel,
      [-.09,-.22,-.28-.06*i],m+' teeth.',output);
    return {pinion,wheel,ratio:m/n,angle,phase:angle+pi+pi/m,inputKeyed:i<4};
  });
  const drum=b.node('selectorDrum',engine,[-.174,-.001,0]);
  const forks=[],tracks=[turn(.018,-.054,.054,M.darkSteel)];
  for(const z of [-.032,0,.032]) {
    tracks.push(turn(.019,z-.011,z+.011,M.steel));
    const x=z===0?main.x:out.x, y=z===0?main.y:out.y;
    forks.push(tube([-.174,-.001,z],[x,y-.015,z],.005,M.steel),
      at(turn(.016,-.0017,.0017,M.steel,.012),x,y,z));
  }
  drive('shift_shaft','Gearshift shaft',at(turn(.007,-.126,.048),-.187,-.055),
    [-.18,-.21,-.19],'Left-hand linkage and selector return shaft.',engine);
  drive('shift_drum','Shift drum',batch(...tracks),[-.14,-.28,-.24],'Indexed for six gears and neutral.',drum);
  drive('shift_forks','Shift forks',batch(...forks),[-.16,-.28,-.11],
    'One input and two output selectors.',engine);
  return {input,output,basket,pressure,pairs,drum,primary:a/c};
}

export function poseEngine(state,b,L) {
  const {oil,release,balancer,rows,chain,input,output,basket,pressure,pairs,drum,primary}=b.rig.extra.vitEngine;
  // BikeModel gives the pin in bike space. This rod is a child of the crank-centred engine.
  b.rig.conrod.position.sub(b.engineParams.crankCenter);
  const {crankAngle,clutch,rearWheelAngle}=state;
  for(const row of rows) {
    const lift=row.valve.position.distanceTo(row.valve.userData.base);
    for(const spring of row.springs) spring.setLength(.035-lift);
    row.lever.rotation.z=-row.s*Math.atan2(lift*Math.cos(row.angle),row.tipX-lift*Math.sin(row.angle));
  }
  chain.update(crankAngle);
  balancer.rotation.z=crankAngle;
  oil.idler.rotation.z=crankAngle*oil.drive/18;
  oil.rotor.rotation.z=-crankAngle*oil.drive/24;
  release.rotation.y=clutch*.39;
  const gear=Math.max(0,Math.min(6,Math.round(state.gear)));
  const out=rearWheelAngle*L.sprocketR/L.sprocketF;
  const drive=crankAngle*primary;
  const main=gear?-out*pairs[gear-1].ratio:drive*(1-clutch);
  basket.rotation.z=drive;
  pressure.position.z=clutch*.002;
  output.rotation.z=out;
  input.rotation.z=main;
  for(const pair of pairs) {
    // One keyed wheel per constant-mesh pair. The free mate follows its
    // partner, independent of the shaft carrying it until the dog locks.
    pair.pinion.rotation.z=pair.angle+(pair.inputKeyed?0:-out*pair.ratio-main);
    pair.wheel.rotation.z=pair.phase+(pair.inputKeyed?-main/pair.ratio-out:0);
  }
  drum.rotation.z=(gear?gear-1:.5)*pi/3;
}

// Profiles traced approximately against the MY25 right press view. The domed clutch
// cover is offset from the estimated shaft centre to clear the final drive.
function castings(b,put,L,top,headPoint,main,pump) {
  const x=main.x;
  function shell(id,name,obj,explode,desc,parent,group) {
    put(id,name,obj,explode,desc,parent,group,'Cast aluminium');
  }
  const rear=L.rearMount.clone().sub(L.crank), front=headPoint(L.frontMount);
  const outline=P.roundedHull([[rear.x,rear.y,.016],[-.177,-.038,.023],[-.106,-.078,.023],
    [.042,-.067,.024],[.083,-.018,.050],[.057,.05,.026],[-.09,.071,.02]]);
  for(const s of sides) {
    const side=s<0?'left':'right';
    const half=P.crankcaseHalf({side,outline,depth:.067,material:black,smoothOutline:0,
      rimRadius:.005,boltCount:11});
    const lug=at(turn(.014,.057,.108,edge,.0052),rear.x,rear.y);
    if(s<0) lug.rotation.x=pi;
    if(s>0) {
      // The offset bronze dome sits over a concentric recess in the right
      // casting. Support the full primary wheel, including its inboard face.
      const recess=P.slabGeometry(P.roundedHull([[x,main.y,.086]]),.024,
        {rx:.003,rz:.003,steps:3,resample:0});
      half.add(at(new THREE.Mesh(recess,black),0,0,.056));
      // Continue the case around the pinion, oil-drive train and pump ears.
      const gallery=P.roundedHull([[0,0,.037],[pump.x,pump.y,.028],
        [pump.x+.026,pump.y-.007,.011],[pump.x-.026,pump.y-.007,.011]]);
      half.add(at(new THREE.Mesh(P.slabGeometry(gallery,.078,
        {rx:.004,rz:.004,steps:3,resample:0}),black),0,0,.003));
    }
    shell('crankcase_'+side,side+' crankcase',batch(half,lug),[0,-.08,s*.28],
      'Vertically split case with rear engine mount.');
  }
  // MY24 cover: offset crest, vertical release boss, sight glass and tabbed filler cap.
  const y=-.014;
  const right=[
    at(P.caseCover({outline:P.roundedHull([[x,y,.093],[-.025,-.014,.042],
      [-.042,-.075,.028],[-.131,-.085,.024]]),depth:.033,dome:.006,boltCount:10,flange:.011,
      material:bronze}),0,0,.065),
    at(P.lathe([[0,.095],[.086,.095],[.085,.124],[.081,.143],[.075,.151],
      [.071,.154],[.065,.155],[0,.155]],{axis:'z',material:bronze,segments:64}),x,y),
    at(turn(.073,.153,.155,bright,.071),x,y),
    tube([x,y-.043,.155],[x,.082,.155],.012,bronze),
    box(.019,.031,.011,x+.009,y-.003,.156,bronze),
    at(turn(.017,.099,.108,black),-.031,-.072),
    at(turn(.015,.108,.11,bright,.012),-.031,-.072),
    box(.019,.003,.001,-.031,-.074,.109,bright,.0003),
  ];
  const cx=x-.039;
  right.push(at(P.plate(P.roundedRectPoints(.029,.030,.009,5,cx,y),.002,
    {bevel:.0004,holes:[P.roundedRectPoints(.024,.024,.007,5,cx,y)],material:bright}),0,0,.156),
    box(.015,.004,.003,cx,y,.156,bright,.0006));
  for(const s of sides) right.push(box(.004,.016,.003,cx+s*.006,y,.156,bright,.0006));
  for(const i of [-1,0,1]) {
    const crown=box(.004,.006,.003,cx+i*.008,y+.017,.156,bright,.0007);
    crown.rotation.z=-i*.4;
    right.push(crown);
  }
  shell('clutch_cover','Bronze clutch cover',batch(...right),[0,0,.68],
    'Cast cover with sight glass and cable release.');
  const release=b.node('release',b.rig.engine,[x,.083,.155]);
  put('clutch_release','Clutch release arm',batch(turn(.006,-.025,.011,M.steel,0,'y'),
    tube([0,.011,0],[.017,.011,-.005],.004,M.steel)),[0,.13,.55],
    'Cable arm lifts the pressure plate via a pull rod.',release,'drivetrain');
  const filler=box(.027,.008,.01,-.016,-.016,.117,edge);
  filler.rotation.z=-.44;
  put('oil_filler','Oil filler cap',batch(at(turn(.015,.097,.116,black),-.016,-.016),
    filler),[.07,.08,.42],'Threaded service cap.',undefined,'cooling','Polymer');
  const left=at(P.caseCover({outline:P.roundedHull([[0,0,.076],[-.043,.094,.026],
    [-.062,-.062,.018],[.076,-.023,.024],[-.032,-.082,.019]]),
    depth:.028,side:'left',material:bronze,boltCount:9,dome:.005}),0,0,-.066);
  const bell=P.lathe([[0,.09],[.064,.09],[.063,.107],[.058,.119],[.051,.122],
    [.047,.123],[.042,.125],[0,.125]],{axis:'z',material:bronze,segments:52});
  bell.rotation.x=pi;
  shell('stator_cover','Generator cover',batch(left,bell,turn(.047,-.125,-.122,bright,.044),
    turn(.018,-.128,-.124,black),turn(.012,-.129,-.128,edge,.009),
    box(.014,.003,.002,0,0,-.129,M.rubber,.0006)),
    [0,0,-.59],'Bronze left cover with a central timing inspection plug.');
  shell('water_pump_cover','Water pump cover',batch(at(turn(.026,.062,.087,black),.083,-.018),
    at(turn(.019,.087,.092,edge),.083,-.018),tube([.096,-.01,.079],[.124,.040,.079],.012,edge),
    bolt(.066,-.03,.087),bolt(.097,-.005,.087)),[.22,-.06,.21],
    'Coolant inlet at the front of the engine.',undefined,'cooling');

  const block=[turn(.056,.064,.172,black,.0447,'y'),turn(.0447,.06,.172,edge,.0445,'y'),
    box(.111,.111,.022,0,.116,chainZ,black)];
  for(const y of [.072,.101,.161]) block.push(turn(.058,y,y+.005,edge,.046,'y'));
  for(const s of sides) for(const t of sides)
    block.push(tube([s*.041,.067,t*.041],[s*.041,.17,t*.041],.010));
  shell('cylinder','Cylinder and water jacket',batch(...block),[.08,.29,0],'Plasma-coated 89 mm bore, 64 mm stroke.',top);
  const head=[box(.132,.093,.141,0,.218,.007,black,.012),
    box(.137,.008,.147,0,.175,.007,edge),box(.14,.009,.149,0,.259,.007,edge),
    tube([-.046,.214,0],headPoint(L.intakePort),.026,edge),
    tube([.041,.228,.006],headPoint(L.exhaustPort),.024,edge),
    tube([.032,.218,-.05],headPoint(V(.920,.546,-.068)),.013,edge),
    P.tube([headPoint(V(.920,.546,-.066)),headPoint(vitHeadWaterSeat.clone().add(V(0,0,-.006)))],
      .0075,{material:edge,hollow:.0017,radial:14,segments:1})];
  for(const s of sides) {
    for(const [x,y] of [front,headPoint(L.headMount)]) {
      const lug=at(turn(.014,.046,.084,edge,.0052),x,y);
      if(s<0) lug.rotation.x=pi;
      head.push(lug,tube([x,y,s*.054],[x*.65,Math.max(.155,y),s*.044],.013));
    }
    for(const i of [-1,0,1]) head.push(box(.009,.077,.009,i*.044,.216,s*.069+.007,edge));
  }
  shell('cylinder_head','Four-valve cylinder head',batch(...head),[.1,.38,0],
    'Liquid-cooled pent-roof chamber with a central plug.',top);
  const lid=[box(.141,.004,.15,0,.265,.007,M.gasket,.001),
    box(.142,.046,.15,0,.29,.007,black,.011),turn(.019,.309,.317,edge,.012,'y')];
  for(const s of sides) {
    lid.push(at(turn(.032,-.063,.077,black),s*.034,.284));
    for(const t of sides) lid.push(at(turn(.008,.312,.318,M.zincBolt,0,'y'),s*.034,0,t*.042));
  }
  shell('valve_cover','Twin cam cover',batch(...lid),[.14,.74,0],'Four top fasteners and a central plug seal.',top);
  put('spark_plug','Spark plug and cap',batch(at(P.sparkPlug({cap:true}),0,.207),
    turn(.010,.262,.325,M.rubber,0,'y')),[.08,.55,.31],'Bosch VR6NEU M12 × 1.25.',top,'electrical','Ceramic and steel');
  return release;
}

// MY24 249633810. Feed and evacuation stages share one shaft. Estimate
// intermediate/driven teeth and centres using the primary pinion module.
function lubrication(b,put,engine,[drive,driven],main) {
  const module=2*main.length()/(drive+driven);
  const a=-1.05, c=-1.5;
  const point=(angle,n)=>V(Math.cos(angle),Math.sin(angle)).multiplyScalar(module*n/2);
  const pos=point(a,drive+18);
  const end=pos.clone().add(point(c,18+24));
  const idler=b.node('oilIdler',engine,pos.toArray());
  const rotor=b.node('oilDrive',engine,end.toArray());
  const phase=a+pi+(pi+drive*(a-Math.atan2(main.y,main.x)))/18;
  for(const [id,parent,n,offset] of [
    ['idler',idler,18,phase],['driven',rotor,24,c+pi+(pi+18*(c-phase))/24],
  ]) {
    const gear=at(spur({teeth:n,module,width:.008,bore:.010}),0,0,.069);
    gear.rotation.z=offset;
    put('oil_pump_'+id,'Oil pump '+id+' gear',gear,[.11,-.23,.3],
      'Estimated '+n+' tooth gear.',parent,'cooling');
  }
  put('oil_pump_shaft','Oil pump shaft',turn(.005,.004,.076),[.11,-.21,.2],
    'Common pump shaft.',rotor,'cooling');
  const stages=[.018,.038].map(z=>{
    const pump=P.oilPump({dia:.028,depth:.014});
    pump.children.at(-1).removeFromParent();
    return at(pump,end.x,end.y,z);
  });
  put('oil_pump','Feed and evacuation pumps',batch(...stages),[.13,-.25,.25],
    'Two trochoid stages, driven through an intermediate gear.',engine,'cooling');
  put('oil_filter_cover','Oil filter cover',batch(at(turn(.021,.060,.093,black),.044,-.051),
    at(turn(.016,.093,.099,edge),.044,-.051),
    ...[0,1,2].map(i=>bolt(.044+.019*Math.cos(i*tau/3),-.051+.019*Math.sin(i*tau/3),.092))),
    [.16,-.19,.37],'Three-bolt cartridge filter housing.',engine,'cooling');
  return {idler,rotor,drive};
}
