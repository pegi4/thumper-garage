import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, powder, withFinish } from '../../core/materials.js';
import { V, at, batch } from './layout.js';
import { buildWheel } from './wheels.js';
import { ENGINE_FRONT_MOUNT } from './engine.js';

function frame({L,C,part}) {
  // Brochure img-003, 011 and 014 show a silver-grey frame with black covers at the pivot.
  const coat = powder(C.reference ? C.frame : '#a4a7aa');
  const alloy = C.reference ? coat : powder('#b9bcbe');
  const tube = (points,r) => P.bentTube(points,r,{ material:coat });
  const cradle = [
    tube([[1.032,1.027,0],[1.098,.895,0]],.035),
    tube([[1.065,.983,0],[.876,.872,0],[.514,.824,0]],.033),
    tube([[1.083,.926,0],[1.046,.776,0],[1.025,.722,0]],.023),
    tube([[.51,.806,-.094],[.51,.806,.094]],.021),
    tube([[.522,.302,-.10],[.522,.302,.10]],.015),
  ];
  const sub = [], mounts = [];
  const { x: mountX, y: mountY, seatZ, bore } = ENGINE_FRONT_MOUNT;
  const plateThickness = 0.009;
  const plateCenter = seatZ + plateThickness / 2;
  const outerFace = seatZ + plateThickness;
  for (const s of [-1,1]) {
    const z = .092*s;
    cradle.push(
      tube([[1.025,.735,0],[1.01,.646,z*.68],[.974,.37,z*.78],[.91,.261,z*.8],
        [.675,.261,z*.8],[.54,.35,z],[.53,.45,z],[.65,.84,z],[.82,.864,z*.38]],.016),
      tube([[1.064,.937,0],[.919,.814,z],[.64,.742,z]],.014),
      tube([[.527,.454,z],[.503,.824,z]],.015),
      at(P.plate(P.roundedHull([[.53,.45,.036],[.566,.37,.025],[.513,.301,.022],[.544,.575,.024]]),
        .015,{material:C.reference ? coat : M.blackPlastic,holes:[{x:.53,y:.45,r:.01}]}),0,0,s*.118),
      at(P.plate(P.roundedHull([[.972,.389,.015],[.960,.350,.014],[mountX,mountY,.014]]),plateThickness,
        {material:coat,holes:[{x:mountX,y:mountY,r:bore}],name:'frontMountPlate'}),0,0,s*plateCenter)
    );
    sub.push(P.rectTube([[.61,.812,z],[.245,.86,z],[.133,.886,z*.86],[.05,.905,z*.76],[-.10,.934,z*.46]],.025,.026,{material:alloy}),
      P.rectTube([[.53,.54,z],[.305,.684,z*1.14],[.133,.878,z*.86]],.023,.025,{material:alloy}),
      P.rectTube([[.308,.68,z*1.14],[.248,.853,z]],.019,.02,{material:alloy}));
    for (const [x,y,d] of [[.562,.37,.13],[.53,.55,.13],[.521,.302,.13],[.257,.855,.107],[.314,.695,.12]]) {
      const bolt = at(P.bolt({ d:.009,len:.018,head:'flange' }),x,y,s*d);
      if (s < 0) bolt.rotation.y = Math.PI;
      mounts.push(bolt);
    }
  }
  const frontBolt = P.bolt({ d:.010, len:2*outerFace+.010, head:'flange', name:'frontMountBolt' });
  mounts.push(at(frontBolt,mountX,mountY,outerFace));
  const frontNut = P.nut({ d:.010, type:'flange' });
  frontNut.name = 'frontMountNut';
  frontNut.rotation.y = Math.PI;
  mounts.push(at(frontNut,mountX,mountY,-outerFace));
  sub.push(P.rectTube([[-.087,.931,-.044],[-.087,.931,.044]],.022,.022,{material:alloy}));
  part('frame','Steel double cradle','frame',batch(...cradle),[0,.21,.08],
    'Round steel backbone with a single down tube dividing around the exhaust ports.','Painted steel',9.5);
  part('subframe','Rear subframe','frame',batch(...sub),[-.36,.31,0],
    'Square-section rails support the seat, airbox and tail.','Aluminium',2.2);
  for (const s of [-1,1]) {
    // Silver V bracket with the folded rubber passenger rest (img-014 left, img-005 right).
    const tube = pts => P.bentTube(pts.map(([x,y,z])=>[x,y,s*z]),.0065,{material:alloy,bendRadius:.02,radial:10});
    const rubber = P.roundedBox(.098,.026,.034,.008,{material:M.rubber});
    rubber.rotation.z = -.78;
    const side = s < 0 ? 'left' : 'right';
    part('passengerPeg_'+side,'Passenger footrest ('+side+')','controls',batch(
      tube([[.520,.500,.116],[.470,.482,.150],[.300,.436,.172],[.278,.428,.172]]),
      tube([[.380,.641,.106],[.372,.612,.112],[.360,.555,.142],[.288,.462,.172],[.278,.430,.172]]),
      tube([[.290,.450,.172],[.268,.530,.176],[.235,.548,.176],[.222,.520,.176]]),
      at(P.roundedBox(.040,.036,.026,.005,{material:alloy}),.280,.436,s*.176),
      at(P.roundedBox(.024,.020,.010,.004,{material:alloy}),.380,.640,s*.112),
      at(rubber,.240,.478,s*.194)),[-.16,-.05,s*.42],
      'Folding passenger footrest on its tubular silver bracket.','Steel and rubber',.42);
  }
  part('frame_fasteners','Engine and subframe fasteners','hardware',batch(...mounts),[.18,.21,.48],
    'Flanged bolts at the pivot plates, cradle and rear frame.','Plated steel',.24);
}

function frontEnd(ctx) {
  const {b,L,part,C} = ctx;
  const steer = b.rig.steer = b.node('steer',b.root,L.headTop.toArray());
  steer.rotation.z = L.rake;
  const slider = b.rig.forkSlider = b.node('forkSlider',steer);
  ctx.toSteer = p => p.clone().sub(L.headTop).applyAxisAngle(V(0,0,1),-L.rake);
  // Counter-transform for parts authored in the static bike coordinate system.
  ctx.steered = b.node('steered',steer,ctx.toSteer(V(0,0)).toArray());
  ctx.steered.rotation.z = -L.rake;
  const axle = ctx.toSteer(L.frontAxle), offset = .034;
  b.rig.frontWheel = b.node('frontWheel',slider,axle.toArray());
  for (const kind of ['top','bottom']) {
    const top = kind === 'top';
    const clamp = P.tripleClamp({ kind,spacing:.212,offset,tubeDia:.058,barDia:.0286,
      barX:.025,riserHeight:.035,stemLength:.182 });
    clamp.position.y = top ? 0 : -.182;
    if (top) ctx.barCenter = clamp.userData.barCenter;
    part('triple_'+kind,top ? 'Upper yoke & bar risers' : 'Lower yoke & stem','front',clamp,
      [.35,top ? .36 : -.07,0],'Clamps the 45 mm inverted fork assembly to the steering stem.','Aluminium',.85,steer);
  }
  const finish = powder('#222521'), guard = powder(C.accent);
  const chrome = withFinish(new THREE.MeshStandardMaterial({color:0xe1e4e6,metalness:.63,roughness:.22}),'polished');
  for (const s of [-1,1]) {
    const side = s < 0 ? 'left' : 'right', z = s*.106;
    const leg = P.forkLeg({usd:true,side,innerDia:.045,outerDia:.058,axleOffset:axle.x-offset,
      length:-axle.y+.036,sliderLength:.47,capMaterial:finish,tubeMaterial:chrome,sliderMaterial:M.castAlu});
    const outer = at(leg.stanchion,offset,axle.y,z);
    outer.add(P.tube([[0,.341,0],[0,.362,0]],.030,{material:M.rubber}));
    const inner = at(leg.slider,offset,axle.y,z);
    inner.add(at(P.roundedBox(.066,.04,.044,.008,{material:M.castAlu}),.018,0)); // bare cast lug, img-003
    part('fork_outer_'+side,'Marzocchi outer tube ('+side+')','front',outer,[.21,.23,s*.37],
      'Black upper fork barrel and dust seal.','Anodised aluminium',1.45,steer);
    part('fork_inner_'+side,'Fork slider ('+side+')','front',inner,[.33,-.18,s*.32],
      '45 mm tube and leading axle lug, 250 mm travel.','Chrome-plated steel',1.8,slider);
    const cover = P.shell([[.023,.01,0],[.039,.062,0],[.04,.245,0],[.039,.323,0]],
      {width:.072,crown:.021,thickness:.003,lip:.008,up:[1,0,0],material:guard});
    const mounts = new THREE.Group().add(cover,
      at(P.roundedBox(.043,.061,.061,.009,{material:guard}),.026,.028),
      at(P.roundedBox(.016,.052,.059,.006,{material:guard}),.035,.069));
    for (const y of [.014,.042]) {
      const pin = at(P.bolt({d:.006,len:.013,head:'flange'}),.025,y,s*.031);
      if (s < 0) pin.rotation.y = Math.PI;
      mounts.add(pin);
    }
    part('fork_guard_'+side,'Fork protector ('+side+')','front',at(P.mergeByMaterial(mounts),offset,axle.y,z),[.49,.07,s*.46],
      'Shields the sliding surface from stones.','Polypropylene',.17,slider);
  }
  const brackets = [-1,1].flatMap(s => [
    P.rectTube([[.032,-.032,s*.11],[.133,-.028,s*.084]],.012,.025,{material:M.blackSteel}),
    P.rectTube([[.032,-.158,s*.11],[.159,-.111,s*.083]],.012,.025,{material:M.blackSteel}),
    P.rectTube([[.04,-.182,s*.04],[.079,-.26,s*.045]],.018,.032,{material:M.blackSteel}),
  ]);
  part('headlight_brackets','Headlight and mudguard mounts','front',batch(...brackets),
    [.32,.14,0],'Support straps from the yokes to the mask and front guard.','Coated steel',.24,steer);
  part('front_axle','Front axle','front',at(P.bolt({d:.021,len:.274,head:'flange'}),axle.x,axle.y,.137),
    [.51,-.08,.46],'Through axle between the leading lugs.','Steel',.36,slider);
  buildWheel(ctx,true);
}

function rearEnd(ctx) {
  const {b,L,part} = ctx, ex = b.rig.extra;
  const length = L.pivot.distanceTo(L.rearAxle);
  const sw = b.rig.swingarm = b.node('swingarm',b.root,L.pivot.toArray());
  ctx.armAngle = sw.rotation.z = Math.atan2(L.pivot.y-L.rR,L.pivot.x);
  const local = p => p.clone().sub(L.pivot).applyAxisAngle(V(0,0,1),-ctx.armAngle);
  b.rig.rearWheel = b.node('rearWheel',sw,[-length,0,0]);
  const alloy = withFinish(new THREE.MeshStandardMaterial({color:0xc2c5c6,metalness:.57,roughness:.39}),'brushed');
  const arm = P.swingarmBox({length,material:alloy,style:'alu',pivotWidth:.222,axleWidth:.283,armWidth:.032,
    height:.083,heightAxle:.056,braceX:.15,chainSlider:false,linkMount:false});
  const A = local(L.linkA), B = local(L.linkB).sub(A), D = local(L.linkC).sub(A);
  for (const z of [-.03,.03]) arm.add(at(P.plate(P.roundedHull([[A.x,A.y,.017],[-.18,0,.022],[-.1,0,.021]]),
    .009,{material:M.castAlu}),0,0,z));
  part('swingarm','Alloy swingarm','rear',arm,[-.39,-.08,0],
    'Box-section sides with a central brace and slotted axle adjusters.','Aluminium',4.4,sw);
  part('swingarm_pivot_bolt','Swingarm spindle','hardware',at(P.bolt({d:.017,len:.28}),.53,.45,.14),
    [0,0,.52],'Carries the pivot bearings between the frame plates.','Steel',.38);
  part('rear_axle','Rear axle','rear',at(P.bolt({d:.021,len:.30,head:'flange'}),-length,0,.15),
    [-.56,0,.52],'Through axle and clamp head.','Steel',.46,sw);
  const guide = at(P.chainGuide({material:M.castAlu}),-.399,-.076,-.101);
  guide.add(P.rectTube([[0,0,-.02],[0,.06,-.02]],.01,.035,{material:M.castAlu,up:[1,0,0]}));
  part('chain_guide','Lower chain guide','drivetrain',guide,
    [-.33,-.20,-.26],'Guides the return run onto the rear sprocket.','Nylon',.13,sw);
  // One-piece moulded guard with its rear fin and strut (fiche 051017 #25, img-014). Outline is a photo estimate.
  const inArm = list => list.map(([x,y]) => { const p = local(V(x,y)); return [p.x,p.y]; });
  const shield = at(P.plate(P.filletPolygon(inArm([[.475,.500],[.30,.484],[.02,.466],[-.082,.452],[.02,.446],[.075,.436],
    [.105,.402],[.150,.372],[.225,.392],[.262,.440],[.33,.458],[.475,.470]]),.006,2),.0032,
    {material:M.blackPlastic,bevel:.0008,holes:[P.filletPolygon(inArm([[.125,.436],[.215,.444],[.200,.410],[.152,.398]]),.005,2)]}),0,0,-.1205);
  const lip = P.shell([[.470,.499],[.30,.483],[.02,.465],[-.070,.4535]].map(p=>[...inArm([p])[0],-.1035]),
    {width:[.036,.036,.034,.012],thickness:.003,crown:.001,lip:.001,material:M.blackPlastic,samples:16,across:4});
  const supports = [at(P.bolt({d:.007,len:.014,head:'flange'}),...inArm([[.180,.386]])[0],-.1225)];
  supports[0].rotation.y = Math.PI;
  part('chain_guard','Upper chain guard','drivetrain',batch(shield,lip,...supports),[-.35,.2,-.33],'Shields the upper run.','Polypropylene',.12,sw);
  ex.shockArm = b.node('shockArm',sw,A.toArray());
  ex.linkRods = b.node('linkRods',b.root,L.linkF.toArray());
  ex.shock = b.node('shock',b.root,L.linkC.toArray());
  ctx.rodLength = L.linkB.distanceTo(L.linkF);
  ctx.rockerLength = L.linkB.distanceTo(L.linkA);
  ctx.rockerRest = Math.atan2(B.y,B.x);
  part('shock_arm','Progressive linkage rocker','rear',P.linkPlate({pivots:[[0,0],[B.x,B.y],[D.x,D.y]],
    double:.03,thickness:.012,radius:.018}),[-.12,-.19,.18],
    'Pivots under the swingarm and lifts the shock clevis.','Aluminium',.55,ex.shockArm);
  part('link_rods','Tie rods','rear',P.dogbone({length:ctx.rodLength,gap:.058}),[-.1,-.28,-.17],
    'Twin constant-length links from the frame to the rocker.','Aluminium',.3,ex.linkRods);
  ctx.shock = P.shock({length:L.linkC.distanceTo(L.shockTop),
    ...(ctx.C.reference ? {springColor:'#b72822'} : {springColor:'#1c1d1f',bodyMaterial:M.anodizedGold})});
  part('rear_shock','Sachs monoshock','rear',ctx.shock,[.02,.37,.34],
    'Remote gas chamber and adjustable spring preload, 290 mm wheel travel.','Aluminium and spring steel',4.2,ex.shock);
  buildWheel(ctx,false);
}

export function buildChassis(ctx) {
  frame(ctx);
  frontEnd(ctx);
  rearEnd(ctx);
  poseChassis(ctx.b.state,ctx);
}

export function poseChassis(s,ctx) {
  const {b,L,chain} = ctx, r = b.rig, ex = r.extra;
  r.frontSprocket.rotation.z = s.rearWheelAngle*L.sprocketR/L.sprocketF;
  if (s.rearTravel !== ctx.travel) {
    ctx.travel = s.rearTravel;
    const turn = r.swingarm.rotation.z-ctx.armAngle, Z = V(0,0,1);
    const rotate = (p,pivot,angle) => p.clone().sub(pivot).applyAxisAngle(Z,angle).add(pivot);
    const A = rotate(L.linkA,L.pivot,turn), F = L.linkF;
    // Intersection of the circles centred at the rocker pivot and frame anchor.
    const d = F.distanceTo(A), radius = ctx.rockerLength;
    const beta = Math.atan2(F.y-A.y,F.x-A.x) - Math.acos(THREE.MathUtils.clamp(
      (d*d+radius*radius-ctx.rodLength**2)/(2*d*radius),-1,1));
    const B = V(A.x+radius*Math.cos(beta), A.y+radius*Math.sin(beta));
    ex.linkRods.rotation.z = Math.atan2(B.y-F.y,B.x-F.x);
    ex.shockArm.rotation.z = beta - ctx.rockerRest - r.swingarm.rotation.z;
    const lower = rotate(rotate(L.linkC,L.pivot,turn),A,ex.shockArm.rotation.z);
    const delta = L.shockTop.clone().sub(lower);
    ex.shock.position.copy(lower);
    ctx.shock.setLength(delta.length());
    ex.shock.quaternion.setFromUnitVectors(V(0,1),delta.normalize());
    const axle = rotate(L.rearAxle,L.pivot,turn);
    ctx.chainPath = { rearCenter:[axle.x,axle.y] };
  }
  if (ctx.chainPath || ctx.wheelAngle !== s.rearWheelAngle) {
    ctx.wheelAngle = s.rearWheelAngle;
    chain.update(-ctx.wheelAngle * L.sprocketR*.015875/(2*Math.PI),ctx.chainPath);
    ctx.chainPath = null;
  }
}
