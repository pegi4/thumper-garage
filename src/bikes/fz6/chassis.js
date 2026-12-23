import { CatmullRomCurve3, Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, at, batch } from './layout.js';
import { buildWheel, updateFinalDrive } from './wheels.js';

const Z = V(0,0,1), up = V(0,1), masterBoot = V(.452,.369,.185);
function pin(p,z,d) {
  const head = at(P.bolt({d,len:2*z+d,head:'flange'}),p.x,p.y,z);
  const nut = at(P.nut({d,type:'flange'}),p.x,p.y,-z);
  nut.rotation.y = Math.PI;
  return batch(head,nut);
}
function fastener(x,y,z,d=.008) {
  const bolt = at(P.bolt({d,len:.019,head:'allen'}),x,y,z);
  if (z<0) bolt.rotation.y = Math.PI;
  return bolt;
}

function plate(path,z,depth,material,r=.006,holes=[],bevel=.0016) {
  return at(P.plate(P.filletPolygon(path,r),depth,{material,holes,bevel,bevelSegments:2}),0,0,z);
}

function boss(x,y,z,r,length,material,bore=0) {
  return P.tube([[x,y,z-length/2],[x,y,z+length/2]],r,{material,hollow:bore ? r-bore : 0,radial:bore===.011 ? 32 : 16});
}

// Loft between two edge curves with a rounded, crowned casting section.
// Station: edge A x,y, edge B x,y, distance from the centre plane, half thickness.
function beam(s,material,stations) {
  const line = i => new CatmullRomCurve3(stations.map(p=>i<2 ? V(p[2*i],p[2*i+1],s*p[4]) : V(p[5],0)))
    .getPoints((stations.length-1)*4);
  const [a,b,thick] = [line(0),line(1),line(2)];
  const mid = a.map((p,i)=>p.clone().lerp(b[i],.5));
  const soft = v => Math.sign(v)*Math.abs(v)**.58;
  return new Mesh(P.loftRingsGeometry(mid.map((c,i)=>{
    const half = a[i].clone().sub(c);
    const run = mid[Math.min(i+1,mid.length-1)].clone().sub(mid[Math.max(0,i-1)]);
    const out = run.cross(half).normalize();
    return Array.from({length:28},(_,k)=>{
      const t = k*Math.PI/14;
      return c.clone().addScaledVector(half,soft(Math.cos(t))).addScaledVector(out,thick[i].x*soft(Math.sin(t)));
    });
  })),material);
}

function frame({L,C,part}) {
  const alloy = powder(C.frame), dark = M.darkSteel;
  const head = t => L.headTop.clone().addScaledVector(V(Math.sin(L.rake),-Math.cos(L.rake)),t).toArray();
  const cast = [P.tube([head(.012),head(.154)],.039,{material:alloy,hollow:.016})];
  const bolts = [pin(L.shockTop,.034,.012)];
  const tail = [boss(.285,.759,0,.013,.234,dark),boss(-.111,.932,0,.011,.238,dark)];
  for (const s of [-1,1]) {
    const z = .161*s;
    // Cast spar and slim front leg as crowned sections. The edge pairs are read
    // from the 2005 press photo and the side photo scaled by the wheelbase (estimates).
    const z2 = s<0 ? .021 : .034, neck = head(.087);
    cast.push(beam(s,alloy,[
        [neck[0]-.012,neck[1]+.046,neck[0]+.012,neck[1]-.046,0,.024],
        [1.070,.856,1.094,.768,.052,.026],[1.026,.818,1.044,.727,.112,.026],
        [.968,.803,.966,.712,.153,.024],[.905,.804,.898,.698,.161,.0215],[.836,.793,.838,.684,.161,.0215],
        [.742,.764,.770,.668,.161,.0215],[.640,.713,.700,.626,.161,.0215],[.548,.655,.648,.575,.161,.0215],
        [.505,.575,.621,.515,.161,.0215],[.503,.440,.614,.440,.161,.0215],[.508,.350,.612,.350,.161,.0215],
        [.512,.288,.606,.288,.161,.0215]]),
      beam(s,alloy,[
        [.945,.752,.806,.738,.157,.012],[.931,.708,.808,.696,.160,.0185],[.895,.658,.822,.642,.161+.6*z2,.0205],
        [.878,.598,.823,.590,.161+z2,.0205],[.878,.542,.830,.530,.161+z2,.0205],
        [.897,.507,.856,.496,.161+z2,.0205],[.917,.484,.896,.462,.161+z2,.0205]]),
      boss(L.pivot.x,.438,z,.031,.056,alloy,.020),
      boss(.609,.597,z,.017,.05,alloy),
      boss(.550,.648,z,.018,.041,alloy),
      // Rear Y-brace with its open pocket under the seat nose.
      plate([[.506,.585],[.436,.692],[.447,.710],[.560,.704],[.690,.722],[.640,.625]],s*.138,.025,alloy,.012,
        [P.filletPolygon([[.482,.684],[.588,.681],[.568,.648],[.518,.630]],.011)]),
      P.rectTube([[.540,.660,.139*s],[.477,.688,.102*s],[.429,.688,.022*s]],
        .034,.037,{material:alloy,bendRadius:.025}),
      boss(.429,.688,.023*s,.018,.014,alloy,.006)
    );
    if (s<0) cast.push(plate([[.850,.569],[.919,.571],[.923,.605],[.874,.684]],-.183,.039,alloy,.013));
    for (const mount of [L.frontMount,L.rearMount,...(s<0 ? [L.headMount] : [])]) {
      const outer = mount===L.rearMount ? .188 : s<0 ? .207 : .220;
      const inner = mount===L.rearMount ? .1395 : mount===L.headMount ? .164 : s>0 ? .169 : .157;
      cast.push(boss(mount.x,mount.y,s*(inner+outer)/2,.018,outer-inner,alloy,.006));
      bolts.push(fastener(mount.x,mount.y,s*outer,.011));
    }
    bolts.push(fastener(.609,.597,s*.187,.010),fastener(.55,.648,s*.183,.010),
      boss(L.pivot.x,.438,s*.178,.020,.023,M.blackSteel,.0105));
    const rail = (...points) => P.rectTube(points,.023,.028,{material:dark,bendRadius:.040});
    tail.push(rail([.554,.670,s*.132],[.451,.720,s*.122],[.281,.759,s*.113],
      [.135,.830,s*.115],[.039,.870,s*.134],[-.111,.932,s*.119]),
      P.tube([[.552,.526,s*.144],[.300,.661,s*.138],[.085,.821,s*.138],[.015,.885,s*.132]],.0125,{material:alloy,radial:12}),
      rail([.290,.666,s*.135],[.281,.759,s*.113]),
      boss(.55,.526,s*.138,.019,.035,alloy));
    bolts.push(fastener(.552,.526,s*.184,.010));
  }
  part('frame','CF die-cast frame','frame',batch(...cast),[.04,.49,0],
    'Two bolted aluminium halves carry the steering head and pivot. The engine is mounted at five points.',
    'Die-cast aluminium',9.6);
  part('subframe','Rear frame','frame',batch(...tail),[-.37,.32,0],
    'Stepped seat rails and diagonals support the pillion and underseat exhaust.','Steel',3.65);
  part('frame_hardware','Engine and frame fasteners','hardware',batch(...bolts),[.08,.24,-.39],
    'Four crankcase mounts, left head mount, frame fasteners and damper pin.','Steel',.64);
}

function frontEnd(ctx) {
  const {b,L,part} = ctx, rig = b.rig;
  const steer = rig.steer = b.node('steer',b.root,L.headTop.toArray());
  steer.rotation.z = L.rake;
  const slider = rig.forkSlider = b.node('forkSlider',steer);
  ctx.toSteer = p => p.clone().sub(L.headTop).applyAxisAngle(Z,-L.rake);
  ctx.steered = b.node('steered',steer,ctx.toSteer(V(0,0)).toArray());
  ctx.steered.rotation.z = -L.rake;
  const axle = ctx.toSteer(L.frontAxle), {offset,forkZ} = L;
  rig.frontWheel = b.node('frontWheel',slider,axle.toArray());
  for (const kind of ['top','bottom']) {
    const top = kind==='top';
    const yoke = P.tripleClamp({kind,spacing:forkZ*2,offset,tubeDia:.043,
      barMounts:false,stemLength:.175,material:M.castAlu});
    if (!top) yoke.position.y = -.175;
    part(top ? 'triple_top' : 'triple_lower',top ? 'Upper yoke' : 'Lower yoke & stem',
      'front',yoke,[.34,top ? .38 : -.09,0],'210 mm fork pitch, offset derived from caster and trail.',
      'Cast aluminium',.79,steer);
  }
  for (const s of [-1,1]) {
    const z = forkZ*s, side = s<0 ? 'left' : 'right';
    const leg = P.forkLeg({side,innerDia:.043,outerDia:.056,axleDia:.020,
      length:.735,sliderLength:.366,caliperLugs:true,capMaterial:M.stainless});
    leg.slider.add(plate([[-.009,.187],[-.046,.202],[-.045,.223],[-.012,.230]],
      0,.016,M.castAlu),fastener(-.036,.214,s*.009),
      // Black dust cover over the top quarter of the slider.
      P.lathe([[.0285,.268],[.0302,.270],[.0302,.350],[.0295,.3685],[.0225,.3695],[.0225,.268]],{material:M.blackPlastic,closed:true,segments:28}));
    part('fork_inner_'+side,'Fork stanchion ('+side+')','front',at(leg.stanchion,offset,axle.y,z),
      [.23,.27,s*.36],'43 mm chromed tube clamped at both yokes.','Steel',1.45,steer);
    part('fork_outer_'+side,'Fork slider ('+side+')','front',at(leg.slider,offset,axle.y,z),
      [.32,-.17,s*.33],'Conventional fork lower, dust seal and axial brake mounts.','Aluminium',1.28,slider);
  }
  part('front_axle','Front spindle','front',batch(pin(axle,.130,.020),
    ...[-1,1].map(s=>boss(axle.x,axle.y,s*.072375,.016,.01525,M.steel,.010))),[.51,-.08,.46],
    'Spindle and bearing sleeve between the fork ends.','Steel',.39,slider);
  buildWheel(ctx,true);
}

function rearEnd(ctx) {
  const {b,L,part} = ctx, r = b.rig;
  const sw = r.swingarm = b.node('swingarm',b.root,L.pivot.toArray());
  ctx.armAngle = sw.rotation.z = Math.atan2(L.pivot.y-L.rR,L.pivot.x);
  const length = L.pivot.distanceTo(L.rearAxle);
  r.rearWheel = b.node('rearWheel',sw,[-length,0,0]);
  ctx.eye = L.shockBottom.clone().sub(L.pivot).applyAxisAngle(Z,-ctx.armAngle);
  const alu = M.castAlu, x = -length;
  const arm = [boss(0,0,0,.018,.266,alu,.011),
    ...[-1,1].map(s=>boss(0,0,s*.125,.026,.016,alu,.011)),
    at(P.roundedBox(.057,.053,.271,.008,{material:alu,segments:1}),-.219,0),
    pin(ctx.eye,.029,.012)];
  for (const s of [-1,1]) {
    const z = .139*s;
    // S1 box-section rails with elongated axle slots and separate adjuster plates.
    const rail = plate([[x-.043,-.036],[x-.043,.036],[-.2,.041],[-.152,.041],[-.052,.037],[-.015,.026],[-.015,-.026],[-.052,-.037],[-.152,-.040],[-.2,-.040]],
      z,.028,alu,.006,[P.roundedHull([[x-.019,0,.011],[x+.026,0,.011]])],.0025);
    // Taper the outer face into the gap between the frame's pivot towers.
    const pos = rail.geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      const t = Math.max(0,Math.min(1,(pos.getX(i)+.152)/.1));
      pos.setZ(i,pos.getZ(i)-t*.83*(pos.getZ(i)+s*.014));
    }
    rail.geometry.computeVertexNormals();
    // Keep the wide side faces flat; averaged corner normals drew a white wedge.
    const nor = rail.geometry.attributes.normal;
    for (let i=0;i<nor.count;i++) if (Math.abs(nor.getZ(i))>.8) nor.setXYZ(i,0,0,Math.sign(nor.getZ(i)));
    arm.push(rail,
      plate([[x-.024,-.024],[x+.025,-.024],[x+.025,.024],[x-.024,.024]],
        s*.156,.006,M.darkSteel,.004,[{x,y:0,r:.0105}]),
      at(P.roundedBox(.007,.067,.029,.002,{material:M.steel}),x-.046,0,z),
      P.tube([[x-.058,0,z],[x-.031,0,z]],.004,{material:M.steel}),
      plate([[-.252,.006],[-.198,.003],[ctx.eye.x+.016,ctx.eye.y+.014],[ctx.eye.x-.016,ctx.eye.y+.014]],
        s*.022,.012,alu,.008,[{x:ctx.eye.x,y:ctx.eye.y,r:.0065}]),
      fastener(-.186,.018,s*.154));
    for (let i=0;i<7;i++) arm.push(at(P.roundedBox(.001,.008,.001,.0002,{material:M.darkSteel,segments:1}),
      x+.027+i*.004,0,s*.153));
  }
  part('swingarm','Box-section swingarm','rear',batch(...arm),[-.39,-.08,0],
    '590 mm pivot to axle. Straight rails, slotted adjusters and direct shock clevis.','Aluminium',4.72,sw);
  part('swingarm_pivot_bolt','Swingarm spindle','hardware',pin(L.pivot,.1895,.020),
    [0,0,.52],'Pivot shaft through both frame halves.','Steel',.52);
  part('rear_axle','Rear spindle','rear',batch(pin(V(x,0),.159,.020),
    boss(x,0,-.11625,.0115,.0175,M.steel,.010),
    boss(x,0,.10925,.013,.0315,M.steel,.010)),[-.56,0,.52],'Spindle and hub spacers.','Steel',.53,sw);
  r.extra.shock = b.node('shock',b.root,L.shockBottom.toArray());
  ctx.shock = P.shock({length:L.shockTop.distanceTo(L.shockBottom),springColor:'#2a2b2d',
    springDia:.068,coils:7,reservoir:'none',wire:.010});
  part('rear_shock','Monocross shock','rear',ctx.shock,[.02,.37,.34],
    'Linkless monoshock. 50 mm damper stroke for 130 mm rear wheel travel.','Steel and aluminium',3.24,r.extra.shock);
  buildWheel(ctx,false);
}

function footControls({b,L,C,part}) {
  const alu = M.castAlu, heel = powder('#c9cbcc'), tubeMat = powder(C.frame);
  for (const s of [-1,1]) {
    const side = s<0 ? 'left' : 'right';
    const peg = folded => {
      const foot = P.footpeg({length:folded ? .072 : .088,width:.032,serrated:false,material:alu});
      if (folded) {
        foot.rotation.z = .85;
        foot.peg.rotation.x = -1.32;
      }
      return s<0 ? P.mirrorZ(foot) : foot;
    };
    const bracket = batch(
      plate([[.593,.290],[.584,.410],[.517,.417],[.408,.477],[.437,.397],[.478,.327]],
        s*.188,.018,alu,.014,[P.filletPolygon([[.504,.351],[.553,.389],[.558,.329]],.008)]),
      // Bright triangular heel guard, bolted to the hanger.
      plate([[.334,.516],[.350,.516],[.449,.470],[.512,.418],[.504,.404],[.402,.408],[.386,.420]],s*.2035,.005,heel,.008,[],.0015),
      fastener(.402,.448,s*.206),fastener(.468,.424,s*.206),
      ...[.311,.392].map(y => fastener(.566,y,s*.198,.010)),
      at(peg(false),L.peg.x,L.peg.y,s*L.peg.z),
      boss(.473,.352,s*.20,.015,.022,alu),
      ...(s>0 ? [boss(.49,.332,.203,.008,.036,M.steel)] : []));
    part('footpeg_'+side,'Rider footrest ('+side+')','controls',bracket,[0,-.08,s*.4],
      'Folding rubber-topped peg with heel guard and pivot bracket.','Aluminium and rubber',.63);
    const hanger = batch(
      ...[[[.222,.719],[.137,.571]],[[.352,.633],[.137,.545]]].map(([from,to]) =>
        P.tube([[...from,s*.139],[from[0]-.018,from[1]-.016,s*.147],[...to,s*.158]],.0095,{material:tubeMat,radial:12})),
      plate([[.150,.592],[.158,.530],[.128,.531],[.108,.552],[.122,.592]],s*.160,.012,tubeMat,.008),
      fastener(.144,.557,s*.167,.008),
      at(peg(true),.128,.558,s*.171));
    part('passenger_peg_'+side,'Pillion footrest ('+side+')','controls',hanger,[-.2,.09,s*.43],
      'Two welded tubes in a V carry the folding passenger peg.','Cast aluminium',.52);
  }
  const brake = b.rig.extra.pedal = at(P.brakePedal({length:.138,material:alu}),.49,.332,.216);
  brake.rotation.z = -.26;
  part('rear_brake_pedal','Rear brake pedal','brakes',brake,[.04,-.09,.38],
    'Right lever operates the rear master cylinder.','Aluminium',.21);
  const master = batch(P.tube([[.452,.370,.185],L.rearMaster.toArray()],.013,{material:alu}),
    P.tube([[.457,.351,.185],[.452,.375,.185]],.011,{material:M.rubber}),
    boss(.452,.444,.185,.009,.035,alu));
  const pushrod = b.rig.extra.pushrod = P.tube([[0,0,0],[0,.099,0]],.004,{material:M.steel});
  master.add(pushrod);
  part('rear_master','Rear master cylinder','brakes',master,[.01,.14,.35],
    'Clevis, pushrod, boot and hydraulic cylinder.','Aluminium and steel',.24);
  const shift = at(P.mirrorZ(P.shiftLever({length:.139,material:alu})),.488,.322,-.197);
  const tie = P.tube([[.49,.296,-.207],[.575,.295,-.208],[.665,.294,-.184]],.004,{material:M.steel});
  part('shift_lever','Shift pedal and linkage','controls',batch(shift,tie,
    boss(.49,.322,-.189,.012,.024,alu),
    plate([[.478,.288],[.484,.328],[.496,.329],[.499,.288]],-.204,.008,alu),
    plate([[.655,.284],[.679,.283],[.692,.339],[.668,.341]],-.18,.011,alu),
    fastener(.665,.294,-.187),fastener(.678,.331,-.187)),[.04,-.09,-.38],
    'Left toe pedal and pushrod operate the gearbox selector.','Steel and rubber',.26);
  const standPivot = b.rig.extra.stand = b.node('stand',b.root,[.564,.283,-.178]);
  part('sidestand','Side stand','controls',P.mirrorZ(P.sidestand({length:.290})),[-.17,-.18,-.34],
    'Folding left parking stand.','Steel',.65,standPivot);
  const steel = M.blackSteel;
  const stand = [boss(.583,.264,0,.014,.303,steel,.006),
    boss(.439,.219,0,.012,.247,steel),
    P.tube([[.338,.198,-.124],[.306,.171,-.183],[.308,.179,-.207]],.008,{material:steel})];
  for (const s of [-1,1]) {
    const z = s*.124;
    stand.push(P.tube([[.585,.265,z],[.475,.229,z],[.331,.195,z]],.013,{material:steel}),
      plate([[.557,.306],[.558,.251],[.599,.248],[.607,.307]],s*.143,.012,steel),
      at(P.roundedBox(.018,.056,.039,.005,{material:steel,segments:1}),.333,.196,z),
      fastener(.583,.264,s*.152,.012));
  }
  part('centerstand','Centre stand','controls',batch(...stand),[-.21,-.28,0],
    'Twin-legged maintenance stand, stowed with the lift tang on the left.','Steel',1.9);
}

export function buildChassis(ctx) {
  frame(ctx);
  frontEnd(ctx);
  rearEnd(ctx);
  footControls(ctx);
  poseChassis(ctx.b.state,ctx);
}

export function poseChassis(s,ctx) {
  const {b,L} = ctx, r = b.rig;
  if (s.rearBrake!==ctx.lastPedal) {
    ctx.lastPedal=s.rearBrake;
    const {pedal,pushrod}=r.extra;
    pedal.rotation.z = -.26 - .115*s.rearBrake;
    // The clevis follows the pedal arc. The opposite end slides into the boot.
    pushrod.position.set(.006,-.050,-.009).applyQuaternion(pedal.quaternion).add(pedal.position);
    pushrod.quaternion.setFromUnitVectors(up,masterBoot.clone().sub(pushrod.position).normalize());
  }
  r.extra.stand.rotation.set(.32*s.sidestand,0,-1.60+1.49*s.sidestand);
  const angle = r.swingarm.rotation.z, moved = ctx.lastArm !== angle;
  let path;
  if (moved) {
    ctx.lastArm = angle;
    const shock = r.extra.shock;
    shock.position.copy(ctx.eye).applyAxisAngle(Z,angle).add(L.pivot);
    const delta = L.shockTop.clone().sub(shock.position);
    ctx.shock.setLength(delta.length());
    shock.quaternion.setFromUnitVectors(up,delta.normalize());
    const axle = r.rearWheel.position.clone().applyAxisAngle(Z,angle).add(L.pivot);
    path = {rearCenter:[axle.x,axle.y]};
  }
  if (moved || ctx.lastDriveAngle!==s.rearWheelAngle) {
    ctx.lastDriveAngle = s.rearWheelAngle;
    updateFinalDrive(ctx,path,s.rearWheelAngle);
  }
}
