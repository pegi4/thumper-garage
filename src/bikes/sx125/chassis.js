import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic, powder } from '../../core/materials.js';
import { panelShell } from '../xr650r/surf.js';
import { V, at, batch } from './layout.js';
import { buildWheel } from './wheels.js';

const Z = V(0,0,1);
const up = V(0,1);
const xy = p => [p.x,p.y];

function pin(p,z,d,material=M.zincBolt) {
  const head = at(P.bolt({d,len:2*z+d,head:'flange',material}),p.x,p.y,z);
  const nut = at(P.nut({d,type:'flange',material}),p.x,p.y,-z);
  nut.rotation.y = Math.PI;
  return batch(head,nut);
}

function frame({L,C,part}) {
  const material = powder(C.frame);
  const rail = (path,w,h) => P.rectTube(path,w,h,{material,bendRadius:.04});
  const pipe = (path,r) => P.bentTube(path,r,{material});
  const head = y => L.headTop.clone().addScaledVector(V(-Math.sin(L.rake),Math.cos(L.rake)),y).toArray();
  const chassis = [
    pipe([head(-.012),head(-.16)],.035),
    pipe([head(-.129),[1.012,.81,0],[.976,.67,0]],.026),
    pipe([[.414,.784,-.109],[.414,.784,.109]],.018),
    pipe([[.435,.302,-.102],[.435,.302,.102]],.016),
  ];
  const tail = [rail([[-.17,.933,-.059],[-.17,.933,.059]],.021,.021)];
  const hardware = [pin(L.frontMount,.092,.01,M.blackSteel),
    pin(L.rearMount,.092,.01,M.blackSteel),pin(L.shockTop,.032,.012,M.blackSteel)];
  for (const s of [-1,1]) {
    const z = .106*s;
    chassis.push(
      // Knee of the spar read from the 2021 right-side photo. It ends on the pivot plate.
      rail([head(-.071),[.92,.887,z*.66],[.79,.804,z*.94],[.70,.735,z],[.598,.672,z],[.566,.600,z]],.033,.072),
      rail([[.717,.794,z],[.555,.766,z],[.411,.783,z]],.034,.052),
      pipe([[.976,.693,0],[.96,.586,.065*s],[.907,.387,.081*s],[.808,.285,.081*s],
        [.617,.285,.088*s],[.514,.335,z],[.435,.428,z]],.015),
      // Waisted behind the engine bolt so the exhaust can pass outwards.
      at(P.plate(P.filletPolygon([[.397,.392],[.418,.283],[.452,.283],[.549,.330],[.549,.500],
        [.592,.590],[.552,.628],[.476,.560],[.467,.470],[.441,.458],[.397,.456]],.012,4),.012,{material,holes:[
          {x:L.pivot.x,y:L.pivot.y,r:.0085},
          {x:L.rearMount.x,y:L.rearMount.y,r:.014}, // estimated socket access to the recessed engine bolt
        ]}),0,0,.123*s),
      at(P.plate(P.roundedHull([[.414,.76,.014],[.444,.787,.013],[.398,.788,.013]]),.011,{material}),0,0,.021*s)
    );
    for (const point of [L.frontMount,L.rearMount]) {
      const corners = point===L.frontMount ? [[.918,.413,.014],[.872,.351,.015]] :
        [[.46,.425,.016],[.512,.480,.012]];
      const tab = P.plate(P.roundedHull([[point.x,point.y,.017],...corners]),.009,
        {material,holes:[{x:point.x,y:point.y,r:.0055}]});
      chassis.push(at(tab,0,0,s*.0875));
    }
    tail.push(
      rail([[.608,.785,z],[.333,.823,z],[.062,.886,z*.79],[-.193,.939,z*.51]],.024,.033),
      rail([[.472,.559,z],[.314,.658,z*1.13],[.104,.876,z*.86]],.022,.025),
      rail([[.408,.604,z],[.386,.81,z]],.02,.022)
    );
    for (const [x,y,d] of [[.503,.550,.129],[.553,.773,.124],[.107,.873,.104],[.53,.348,.129]]) {
      const bolt = at(P.bolt({d:.008,len:.023,head:'flange',material:M.blackSteel}),x,y,s*d);
      if (s<0) bolt.rotation.y = Math.PI;
      hardware.push(bolt);
    }
  }
  part('frame','Twin-spar steel frame','frame',batch(...chassis),[0,.21,.08],
    'Box-section spars, split lower cradle and engine mounting tabs.','Painted steel',8.9);
  // Factory plastic covers 865963 / 865964 over the lower spar. Outline and crease read from the
  // 2021 right and 2025 left photos (estimate, about 15 mm).
  const satin = plastic('#17181a',{roughness:.46});
  for (const s of [-1,1]) {
    const side = s<0 ? 'left' : 'right', foot = s<0 ? .388 : .292;
    const crease = (x,y) => .1385+.010*Math.max(0,1-Math.abs(x-(.510+.30*Math.max(0,y-.45)))/.05);
    const outline = [[.503,foot],[.531,foot],[.546,.392],[.562,.430],[.584,.510],[.598,.560],[.606,.612],
      [.560,.634],[.510,.592],[.474,.520],[.468,.462],[.497,.412]];
    const cover = new THREE.Mesh(panelShell(outline,crease,{thickness:.0026,roll:.003,flange:.007,
      side:s,samples:72,rings:8,center:[.532,.500]}),satin);
    const screws = [[.580,.590],[.517,s<0 ? .415 : .325]].map(([x,y]) => {
      const screw = at(P.bolt({d:.006,len:.012,head:'flange',material:M.blackSteel}),x,y,s*(crease(x,y)+.0005));
      if (s<0) screw.rotation.y = Math.PI;
      return screw;
    });
    part('frame_cover_'+side,'Frame lower cover ('+side+')','bodywork',batch(cover,...screws),
      [-.04,.05,s*.34],'Creased black cover over the spar and pivot plate. Outline is a photo estimate.','Moulded polymer',.16);
  }
  part('subframe','Rear subframe','frame',batch(...tail),[-.36,.31,0],
    'Triangulated rails carry the seat and rear bodywork.','Steel',2.1);
  part('frame_fasteners','Frame hardware','hardware',batch(...hardware),[.18,.21,.48],
    'Engine through bolts, upper shock pin and rear frame bolts.','Plated steel',.29);
}

function protector(ctx,axle,offset,s,side) {
  const {C,b,part} = ctx;
  const material = powder(C.secondary);
  const cover = P.shell([[.023,.01,0],[.034,.054,0],[.038,.171,0],[.038,.208,0]],
    {width:[.05,.071,.074,.063],up:[1,0,0],crown:.019,lip:.009,thickness:.003,material});
  const face = (points,z,mat) => at(P.plate(points,.002,{material:mat,bevel:0}),0,0,s*z);
  const panels = [
    cover, at(P.roundedBox(.043,.056,.06,.008,{material}),.026,.028),
    face([[-.018,.012],[.035,.007],[.041,.19],[-.019,.205],[-.028,.137]],.032,material),
    face([[-.023,.139],[.037,.087],[.037,.114],[-.02,.174]],.034,powder(C.primary)),
    face([[-.021,.18],[.038,.123],[.038,.138],[-.02,.195]],.034,powder(ctx.colorIndex ? C.accent : '#424449')),
    at(P.roundedBox(.021,.069,.009,.004,{material:M.blackPlastic}),-.011,.082,.035*s),
    at(P.roundedBox(.015,.062,.005,.002,{material:powder('#ed800e')}),-.011,.082,.041*s),
  ];
  for (const y of [.018,.042]) {
    const screw = at(P.bolt({d:.006,len:.014}),.019,y,s*.033);
    if (s<0) screw.rotation.y = Math.PI;
    panels.push(screw);
  }
  part('fork_guard_'+side,'Fork guard ('+side+')','front',at(batch(...panels),offset,axle.y,s*.102),
    [.47,.07,s*.42],'Sliding fork protector and side reflector.','Polypropylene',.14,b.rig.forkSlider);
}

function frontEnd(ctx) {
  const {b,L,part} = ctx, rig = b.rig;
  const steer = rig.steer = b.node('steer',b.root,L.headTop.toArray());
  steer.rotation.z = L.rake;
  const slider = rig.forkSlider = b.node('forkSlider',steer);
  ctx.toSteer = p => p.clone().sub(L.headTop).applyAxisAngle(Z,-L.rake);
  ctx.steered = b.node('steered',steer,ctx.toSteer(V(0,0)).toArray());
  ctx.steered.rotation.z = -L.rake;
  const axle = ctx.toSteer(L.frontAxle), offset = .034;
  rig.frontWheel = b.node('frontWheel',slider,axle.toArray());
  for (const kind of ['top','bottom']) {
    const top = kind==='top';
    const yoke = P.tripleClamp({kind,spacing:.204,offset,tubeDia:.054,barDia:.0286,
      barX:.025,riserHeight:.022,stemLength:.182});
    if (top) ctx.barCenter = yoke.userData.barCenter;
    else yoke.position.y = -.182;
    part(top ? 'triple_top' : 'triple_lower',top ? 'Upper yoke & risers' : 'Lower yoke & stem',
      'front',yoke,[.34,top ? .38 : -.09,0],'Clamps the inverted fork barrels.','Cast aluminium',.79,steer);
  }
  const brackets = [], barrel = powder('#212326');
  for (const s of [-1,1]) {
    const z = .102*s, side = s<0 ? 'left' : 'right';
    const leg = P.forkLeg({usd:true,side,innerDia:.041,outerDia:.054,axleDia:.017,
      length:-axle.y+.025,sliderLength:.43,axleOffset:axle.x-offset,capMaterial:barrel});
    leg.stanchion.add(P.tube([[0,.303,0],[0,.32,0]],.028,{material:M.rubber}));
    const outer = at(leg.stanchion,offset,axle.y,z), inner = at(leg.slider,offset,axle.y,z);
    part('fork_outer_'+side,'Upper tube ('+side+')','front',outer,[.23,.27,s*.36],
      'Black inverted fork barrel with dust wiper.','Aluminium',1.25,steer);
    part('fork_inner_'+side,'Slider ('+side+')','front',inner,[.32,-.17,s*.33],
      '41 mm chromed tube with leading axle lug and 240 mm stroke.','Steel and aluminium',1.53,slider);
    protector(ctx,axle,offset,s,side);
    for (const [a,p] of [[0,V(1.128,1.093,.070*s)],[-.182,V(1.184,.995,.090*s)],[-.182,V(1.176,.829,.039*s)]]) {
      brackets.push(P.rectTube([[offset,a,z*.81],ctx.toSteer(p).toArray()],.013,.018,{material:M.blackSteel}));
    }
  }
  part('headlight_brackets','Lamp and fender brackets','front',batch(...brackets),
    [.32,.14,0],'Straps fixed to the steering yokes.','Steel',.19,steer);
  part('front_axle','Front spindle','front',pin(axle,.127,.017),[.51,-.08,.46],
    'Clamps the hub between the fork ends.','Steel',.31,slider);
  buildWheel(ctx,true);
}

// Photo-fit pivot estimates. A travels with the swingarm, F is welded to the frame.
// B joins the tie rods to the rocker, D carries the shock eye.
function suspension(ctx,arm,local) {
  const {b,L,part} = ctx, ex = b.rig.extra;
  const A = V(.336,.364), B = V(.330,.297), D = V(.374,.326), F = V(.435,.302);
  const a = local(A), link = local(B).sub(a), eye = local(D).sub(a);
  for (const z of [-.032,.032]) {
    const tab = P.plate(P.roundedHull([[a.x,a.y,.015],[-.117,.012,.014],[-.095,.008,.014]]),
      .009,{material:M.blackSteel});
    arm.add(at(tab,0,0,z));
  }
  ex.shockArm = b.node('shockArm',b.rig.swingarm,a.toArray());
  ex.linkRods = b.node('linkRods',b.root,F.toArray());
  ex.shock = b.node('shock',b.root,D.toArray());
  ctx.linkage = {A,F,eye,link,rod:F.distanceTo(B),radius:link.length(),phase:Math.atan2(link.y,link.x)};
  const rocker = P.linkPlate({pivots:[[0,0],xy(link),xy(eye)],radius:.016,double:.03,thickness:.011});
  rocker.add(pin(V(0,0),.037,.012),pin(link,.037,.012),pin(eye,.026,.012));
  part('shock_arm','Rising-rate rocker','rear',P.mergeByMaterial(rocker),[-.12,-.19,.18],
    'Rocker carries the lower shock eye between two plates.','Aluminium',.45,ex.shockArm);
  const rods = P.dogbone({length:ctx.linkage.rod,gap:.058});
  rods.add(pin(V(0,0),.113,.012));
  part('link_rods','Tie rods','rear',P.mergeByMaterial(rods),[-.1,-.28,-.17],
    'Pair of links from the frame crossmember to the rocker.','Steel',.31,ex.linkRods);
  ctx.shock = P.shock({length:D.distanceTo(L.shockTop),springColor:'#232323',reservoir:'none',wire:.009});
  part('rear_shock','Rear monoshock','rear',ctx.shock,[.02,.37,.34],
    'Coil spring and damper with progressive linkage, 210 mm wheel travel.','Steel and aluminium',3.3,ex.shock);
}

function rearEnd(ctx) {
  const {b,L,part,C} = ctx;
  const sw = b.rig.swingarm = b.node('swingarm',b.root,L.pivot.toArray());
  ctx.armAngle = sw.rotation.z = Math.atan2(L.pivot.y-L.rR,L.pivot.x);
  const local = p => p.clone().sub(L.pivot).applyAxisAngle(Z,-ctx.armAngle);
  const length = L.pivot.distanceTo(L.rearAxle);
  b.rig.rearWheel = b.node('rearWheel',sw,[-length,0,0]);
  const arm = P.swingarmBox({length,material:powder(C.frame),pivotWidth:.229,axleWidth:.276,
    armWidth:.029,height:.063,heightAxle:.05,braceX:.109,chainSlider:false,linkMount:false});
  // Deepen the front two thirds downwards. The chain runs close above the arm. Photo estimate.
  for (const s of [-1,1]) arm.add(P.rectTube([[-.012,-.024,s*.1],[-.13,-.024,s*.1295],[-.27,-.020,s*.1245]],
    .027,.036,{material:powder(C.frame),bendRadius:.18}));
  // Silver chain adjuster blocks behind the spindle head, as in the 2021 right photo.
  for (const s of [-1,1]) arm.add(at(P.plate(P.filletPolygon([[-.036,-.026],[.026,-.026],[.030,.024],[-.036,.024]],.005,3),.006,
    {material:M.castAlu,bevel:.001}),-length,0,s*.1405));
  suspension(ctx,arm,local);
  part('swingarm','Steel swingarm','rear',P.mergeByMaterial(arm),[-.39,-.08,0],
    'Black box sections with slotted adjusters and a welded cross brace.','Steel',4.6,sw);
  part('swingarm_pivot_bolt','Swingarm spindle','hardware',pin(L.pivot,.129,.017,M.darkSteel),
    [0,0,.52],'Through pin at the frame plates.','Steel',.35);
  part('rear_axle','Rear spindle','rear',pin(V(-length,0),.138,.02),
    [-.56,0,.52],'Through spindle clamping the axle plates.','Steel',.46,sw);
  const z = L.countershaft.z;
  const guide = at(P.chainGuide({length:.096,height:.062}),-.293,-.066,z);
  guide.add(P.rectTube([[0,0,-.018],[0,.057,-.028]],.012,.03,{material:M.blackSteel,up:[1,0,0]}));
  part('chain_guide','Chain guide','drivetrain',guide,[-.3,-.2,-.26],
    'Keeps the return run aligned with the driven sprocket.','Nylon',.12,sw);
  part('chain_slider','Swingarm wear strip','drivetrain',
    at(P.chainSlider({length:.116,armW:.039,armH:.063}),-.056,0,-.11),[-.1,.1,-.32],
    'Replaceable pad wrapped around the left arm.','Nylon',.08,sw);
  const shield = P.rectTube([[-.106,.102,z],[-.39,.151,z],[-.495,.151,z]],.041,.012,{material:M.blackPlastic});
  const legs = [-.12,-.382].map((x,i) => P.rectTube([[x,.02,-.121],[x,i ? .15 : .103,-.114]],
    .009,.023,{material:M.blackPlastic,up:[1,0,0]}));
  // Broad outer skirt of the guard, read from the 2025 left photo (shape only).
  const skirt = at(P.plate(P.filletPolygon([[-.104,.062],[-.098,.106],[-.386,.157],[-.500,.157],
    [-.506,.140],[-.400,.112],[-.290,.092]],.008,3),.003,{material:M.blackPlastic}),0,0,-.1165);
  part('chain_guard','Upper chain guard','drivetrain',batch(shield,skirt,...legs),[-.35,.2,-.33],
    'Shield fixed to the left swingarm rail.','Polypropylene',.11,sw);
  buildWheel(ctx,false);
}

export function buildChassis(ctx) {
  frame(ctx);
  frontEnd(ctx);
  rearEnd(ctx);
  poseChassis(ctx.b.state,ctx);
}

export function poseChassis(s,ctx) {
  const {b,L,chain,linkage} = ctx, r = b.rig, ex = r.extra;
  const angle = r.swingarm.rotation.z;
  const moved = ctx.lastArm !== angle;
  let path;
  if (moved) {
    ctx.lastArm = angle;
    const {A,F,eye,rod,radius,phase} = linkage;
    const axis = A.clone().sub(L.pivot).applyAxisAngle(Z,angle-ctx.armAngle).add(L.pivot);
    const d = axis.distanceTo(F);
    // Select the lower intersection of the fixed-length rod and rocker circles.
    const cosine = (d*d+radius*radius-rod*rod)/(2*d*radius);
    const beta = Math.atan2(F.y-axis.y,F.x-axis.x)-Math.acos(THREE.MathUtils.clamp(cosine,-1,1));
    ex.shockArm.rotation.z = beta-phase-angle;
    ex.linkRods.rotation.z = Math.atan2(axis.y+radius*Math.sin(beta)-F.y,axis.x+radius*Math.cos(beta)-F.x);
    ex.shock.position.copy(eye).applyAxisAngle(Z,beta-phase).add(axis);
    const delta = L.shockTop.clone().sub(ex.shock.position);
    ctx.shock.setLength(delta.length());
    ex.shock.quaternion.setFromUnitVectors(up,delta.normalize());
    path = {rearCenter:xy(r.rearWheel.position.clone().applyAxisAngle(Z,angle).add(L.pivot))};
  }
  if (moved || ctx.lastDriveAngle!==s.rearWheelAngle) {
    ctx.lastDriveAngle = s.rearWheelAngle;
    r.frontSprocket.rotation.z = s.rearWheelAngle*L.sprocketR/L.sprocketF;
    chain.update(-s.rearWheelAngle*L.sprocketR*.0127/(2*Math.PI),path);
  }
}
