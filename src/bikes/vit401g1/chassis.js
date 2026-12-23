import { Matrix4 } from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, at, batch, lettering } from './layout.js';
import { buildWheel, updateFinalDrive } from './wheels.js';

const Z = V(0,0,1), up = V(0,1);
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

function wheelSpacers(x,y,hubHalfWidth,dropoutFace) {
  const bore = .0076;
  const spacer = at(P.lathe([[bore,hubHalfWidth],[.016,hubHalfWidth],
    [.016,dropoutFace],[bore,dropoutFace]],{axis:'z',closed:true,material:M.steel}),x,y);
  const opposite = spacer.clone();
  opposite.rotation.y = Math.PI;
  return [spacer,opposite];
}

function casting(points,z,depth,material,holes=[]) {
  return at(P.plate(P.roundedHull(points),depth,{material,holes,bevel:.0015}),0,0,z);
}

// Cast engine brace from the frame tubes to the lower front of the crankcase,
// traced from the MY22 side photos. The left one leaves room for the hot coolant hose.
function brace(s,material) {
  const right=[[.950,.586],[.937,.596],[.868,.553],[.860,.533],[.879,.478],[.877,.385],[.893,.373],[.909,.385],[.919,.478],[.946,.560]];
  const left=[[.950,.588],[.937,.598],[.868,.555],[.860,.533],[.879,.478],[.877,.385],[.893,.373],[.909,.385],[.908,.500],[.905,.556],[.944,.578]];
  return at(P.plate(P.filletPolygon(s<0?left:right,.006),.015,{material,bevel:.0025,
    holes:[{x:.89,y:.527,r:.006},...(s>0?[P.filletPolygon([[.934,.573],[.885,.546],[.912,.520]],.003)]:[])]}),0,0,s*.111);
}

function frame({L,C,part}) {
  const material = powder(C.frame,{roughness:.26});
  const tube = (a,b,r=.012) => P.tube([a,b],r,{material});
  const head = t => L.headTop.clone().addScaledVector(V(Math.sin(L.rake),-Math.cos(L.rake)),t).toArray();
  const weldment = [tube(head(.012),head(.155),.035),
    tube([.514,.645,-.101],[.514,.645,.101],.018),
    tube([.588,.474,-.112],[.588,.474,.112],.016)];
  const tail = [tube([-.066,.800,-.060],[-.066,.800,.060])];
  const hardware = [pin(L.frontMount,.121,.010),pin(L.rearMount,.128,.010),pin(L.shockTop,.032,.012)];
  for (const s of [-1,1]) {
    // Primary diagonals meet the lower head tube at the radiator and pivot plates aft.
    const a = [.918,.748,s*.107], b = [.606,.571,s*.115], c = [.588,.474,s*.114];
    const d = [.747,.496,s*.122], e = [.915,.614,s*.114], f = [.67,.611,s*.116];
    const h = [.514,.645,s*.101];
    weldment.push(
      tube(head(.073),a,.015),tube(a,b,.016),tube(b,c,.015),
      tube(c,d,.011),tube(d,e,.011),tube(e,head(.145),.012),
      tube(e,a,.009),tube(e,f,.008),tube(d,f,.009),
      tube(head(.145),a,.011),tube(a,h,.012),tube(b,h,.011),
      P.tube([[c[0],c[1],s*.122],[.572,.37,s*.138]],.012,{material,rEnd:.015}),
      casting([[.572,.37,.031],[.59,.465,.025],[.62,.365,.018],[.581,.301,.016]],s*.123,.014,material,
        [{x:.572,y:.37,r:.009},{x:.599,y:.457,r:.006}]),
      brace(s,material),P.tube([[.893,.387,s*.064],[.893,.387,s*.105]],.010,{material}),
      casting([[.497,.67,.011],[.529,.676,.011],[.504,.649,.015]],s*.023,.012,material,
        [{x:.504,y:.649,r:.006}])
    );
    tail.push(
      tube([.58,.708,s*.102],[.158,.783,s*.100],.014),
      tube([.158,.783,s*.100],[-.066,.800,s*.060],.014),
      tube(c,[.158,.783,s*.100],.014),
      tube([.417,.592,s*.103],[.348,.752,s*.100],.009),
      tube(h,[.533,.715,s*.101],.012)
    );
    for (const [x,y] of [[.935,.583],[.872,.540],[.893,.387]]) hardware.push(fastener(x,y,s*.119,.008));
    for (const [x,y,z] of [[.588,.474,.133],[.58,.708,.117],[.417,.592,.115],[.158,.783,.115]]) {
      hardware.push(fastener(x,y,s*z,.010));
    }
  }
  part('frame','Steel trellis frame','frame',batch(...weldment),[0,.21,.08],
    'Tubular trellis with pivot plates, steering head and central shock clevis.','Powder-coated steel',8.9);
  part('subframe','Bolt-on rear frame','frame',batch(...tail),[-.36,.31,0],
    'Extended rear rails introduced for the 2020 pillion seat.','Steel',2.1);
  part('frame_fasteners','Frame hardware','hardware',batch(...hardware),[.18,.21,.48],
    'Engine through bolts, upper shock pin and rear frame bolts.','Plated steel',.29);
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
    const yoke = P.tripleClamp({kind,spacing:forkZ*2,offset,tubeDia:.056,
      barMounts:false,stemLength:.175,material:M.anodizedBlack});
    if (!top) yoke.position.y = -.175;
    part(top ? 'triple_top' : 'triple_lower',top ? 'Upper yoke' : 'Lower yoke & stem',
      'front',yoke,[.34,top ? .38 : -.09,0],'33 mm offset inverted fork clamp.','Cast aluminium',.79,steer);
  }
  const barrel = powder('#24262b');
  for (const s of [-1,1]) {
    const z = forkZ*s, side = s<0 ? 'left' : 'right';
    const leg = P.forkLeg({usd:true,side,innerDia:.043,outerDia:.056,axleDia:.015,
      length:.744,sliderLength:.345,sliderMaterial:M.blackSteel,capMaterial:barrel});
    const bracket = leg.slider.getObjectByName('axleBracket');
    bracket.geometry.dispose();
    leg.slider.remove(bracket);
    leg.slider.add(casting([[0,-.013,.015],[0,.032,.024]],0,.043,M.blackSteel,[{x:0,y:0,r:.008}]));
    leg.stanchion.add(P.tube([[0,.215,0],[0,.229,0]],.029,{material:M.rubber}),
      P.tube([[0,.234,0],[0,.252,0]],.0290,{material:powder('#c22f24')}),
      // Supplier mark above the red band, on the outer face.
      lettering('WP',.017,1.1,(x,y) => [s*x,.262+y,s*(Math.sqrt(.0283**2-x*x)+.0004)],V(0,0,s),powder('#d5d5d3')));
    const outer = at(leg.stanchion,offset,axle.y,z), inner = at(leg.slider,offset,axle.y,z);
    part('fork_outer_'+side,'WP upper tube ('+side+')','front',outer,[.23,.27,s*.36],
      'Black inverted fork barrel with dust wiper.','Aluminium',1.25,steer);
    part('fork_inner_'+side,'WP slider ('+side+')','front',inner,[.32,-.17,s*.33],
      '43 mm chromed tube with axle lug and 142 mm stroke.','Steel and aluminium',1.53,slider);
  }
  part('front_axle','Front spindle','front',batch(pin(axle,.128,.015),
    ...wheelSpacers(axle.x,axle.y,.068,forkZ-.025)),[.51,-.08,.46],
    'Spindle and bearing spacers clamp the hub between the fork ends.','Steel',.31,slider);
  buildWheel(ctx,true);
}

function rearEnd(ctx) {
  const {b,L,part} = ctx, r = b.rig;
  const sw = r.swingarm = b.node('swingarm',b.root,L.pivot.toArray());
  ctx.armAngle = sw.rotation.z = Math.atan2(L.pivot.y-L.rR,L.pivot.x);
  const length = L.pivot.distanceTo(L.rearAxle);
  r.rearWheel = b.node('rearWheel',sw,[-length,0,0]);
  ctx.eye = L.shockBottom.clone().sub(L.pivot).applyAxisAngle(Z,-ctx.armAngle);
  const material = powder('#37393b'), rib = powder('#232529');
  const arm = [
    P.tube([[0,0,-.116],[0,0,.116]],.019,{material,hollow:.0105}),
    at(P.roundedBox(.075,.067,.25,.012,{material}),-.193,.006),
    pin(ctx.eye,.032,.012)
  ];
  for (const s of [-1,1]) {
    const z = .128*s;
    // Shallow web between raised edge flanges and diagonal reinforcing ribs.
    const corners = [[-length-.014,.019],[-.424,.033],[-.191,.046],[-.096,.04],[-.02,.022],
      [-.02,-.018],[-.192,-.032],[-.424,-.032],[-length-.014,-.021]];
    const points = corners.map(([x,y])=>[x,y,z+s*.009]);
    arm.push(
      casting(corners.map(([x,y])=>[x,y,.005]),z,.018,material,
        [{x:-length,y:0,r:.009}]),
      casting([[-length-.021,0,.021],[-length+.038,0,.022]],z,.032,rib,
        [{x:-length,y:0,r:.009}]),
      casting([[-.235,.035,.012],[-.188,.033,.011],[ctx.eye.x,ctx.eye.y,.016]],s*.022,.011,material,
        [{x:ctx.eye.x,y:ctx.eye.y,r:.0065}]),
      P.rectTube(points,.011,.008,{material:rib,bendRadius:.009}),
      casting([[-length-.012,0,.015],[-length+.024,0,.015]],s*.146,.004,M.castAlu,
        [{x:-length,y:0,r:.0085}]),
      fastener(-.203,.019,s*.141)
    );
    for (const [i,j] of [[0,7],[1,8],[1,6],[2,7],[2,5]]) {
      arm.push(P.tube([points[i],points[j]],.0048,{material:rib}));
    }
  }
  part('swingarm','Ribbed swingarm','rear',batch(...arm),[-.39,-.08,0],
    'Cast webs, raised ribs, axle adjusters and central damper mount.','Cast aluminium',4.6,sw);
  part('swingarm_pivot_bolt','Swingarm spindle','hardware',pin(L.pivot,.141,.017),
    [0,0,.52],'Through pin at the frame plates.','Steel',.35);
  part('rear_axle','Rear spindle','rear',batch(pin(V(-length,0),.148,.015),
    ...wheelSpacers(-length,0,.105,.112)),
    [-.56,0,.52],'Through spindle and spacers clamping the axle plates.','Steel',.46,sw);
  r.extra.shock = b.node('shock',b.root,L.shockBottom.toArray());
  ctx.shock = P.shock({length:.304,springColor:'#f6f5f0',springDia:.074,coils:7,reservoir:'none',wire:.0125});
  part('rear_shock','WP direct monoshock','rear',ctx.shock,[.02,.37,.34],
    '304 mm between eyes at rest. The swingarm compresses the spring directly.','Steel and aluminium',3.3,r.extra.shock);
  const z = L.countershaft.z;
  // Deep outer face over the upper run, traced from the MY22 left photo.
  const shield = P.rectTube([[-.140,.129,z],[-.395,.157,z],[-.640,.182,z]],.034,.006,{material:M.blackPlastic});
  const face = at(P.plate(P.filletPolygon([[-.128,.137],[-.068,.056],[-.200,.066],[-.449,.099],[-.592,.126],[-.659,.189]],.005),
    .004,{material:M.blackPlastic,bevel:.001}),0,0,-.1205);
  const crease = at(P.plate(P.filletPolygon([[-.135,.130],[-.108,.093],[-.625,.150],[-.650,.180]],.004),
    .003,{material:M.blackPlastic,bevel:.001}),0,0,-.1225);
  // The rear end drops ahead of the sprocket (MY22 left photo, estimate).
  const drop = at(P.plate(P.filletPolygon([[-.392,.100],[-.392,.047],[-.432,.052],[-.508,.092],[-.565,.112],[-.590,.128],[-.449,.104]],.004),
    .004,{material:M.blackPlastic,bevel:.001}),0,0,-.1205);
  const legs = [-.12,-.395].map((x,i) => P.rectTube([[x,.02,-.131],[x,i ? .115 : .085,-.122]],
    .006,.023,{material:M.blackPlastic,up:[1,0,0]}));
  part('chain_guard','Upper chain guard','drivetrain',batch(shield,face,crease,drop,...legs),[-.35,.2,-.33],
    'Shield fixed to the left swingarm rail.','Polypropylene',.11,sw);
  buildWheel(ctx,false);
}

function footControls({b,L,part}) {
  const material = powder('#212224');
  const ridge = powder('#2e3033');
  const {x,y} = L.peg;
  for (const s of [-1,1]) {
    const side = s<0 ? 'left' : 'right';
    const peg = (length,folded=false) => {
      const foot = P.footpeg({length,width:.033,serrated:false,material:M.darkSteel});
      if (folded) {
        foot.rotation.z = .65;
        foot.peg.rotation.x = -1.12;
      }
      return s<0 ? P.mirrorZ(foot) : foot;
    };
    const upperMount = [.572,.370], lowerMount = [.557,.305];
    const riderOutline = [[.590,.365],[.579,.391],[.558,.387],[.526,.354],
      [.416,.351],[.356,.402],[.324,.409],[.291,.402],[.323,.377],
      [.356,.323],[.389,.311],[.559,.285],[.586,.304]];
    const mountHoles = [upperMount,lowerMount].map(([x,y])=>({x,y,r:.005}));
    const bracket = batch(
      at(P.plate(P.filletPolygon(riderOutline,.007),.021,{material,holes:mountHoles,bevel:.0025}),0,0,s*.178),
      at(P.plate(P.filletPolygon([[.562,.376],[.525,.351],[.413,.341],[.356,.392],
        [.328,.394],[.397,.326],[.522,.338]],.004),.005,{material:ridge,bevel:.0015}),0,0,s*.189),
      ...[upperMount,lowerMount].flatMap(([x,y])=>[
        P.tube([[x,y,s*.133],[x,y,s*.17]],.012,{material}),
        fastener(x,y,s*.190,.010)
      ]),
      at(peg(.087),x,y,s*.197));
    part('footpeg_'+side,'Rider footrest ('+side+')','controls',bracket,[0,-.08,s*.4],
      'Folding rubber-topped peg with heel guard and pivot bracket.','Aluminium and rubber',.63);
    // The pillion extension bolts to the rider rearset. The right casting
    // continues behind the peg to the silencer's rubber-isolated mount.
    const hangerOutline = [[.363,.333],[.330,.350],[.274,.390],[.243,.443],
      [.182,.492],[.158,.489],[.162,.470],[.201,.432],[.240,.402],[.287,.349],[.344,.319]];
    const hangerHoles = [{x:.337,y:.339,r:.0045},{x:.308,y:.355,r:.0045}];
    if (s > 0) hangerHoles.push({x:.166,y:.478,r:.005});
    const slope = .20*s, intercept = .152*s-slope*.166;
    const offset = x => intercept+slope*x;
    const extension = P.plate(P.filletPolygon(hangerOutline,.005),.014,
      {material,holes:hangerHoles,bevel:.002});
    extension.geometry.applyMatrix4(new Matrix4().set(
      1,0,0,0,
      0,1,0,0,
      slope,0,1,intercept,
      0,0,0,1
    ));
    const passenger = batch(
      extension,
      ...hangerHoles.slice(0,2).map(({x,y})=>fastener(x,y,offset(x)+s*.008,.008)),
      at(P.roundedBox(.034,.033,.024,.004,{material}),.225,.432,offset(.225)+s*.009),
      at(peg(.074,true),.225,.432,offset(.225)+s*.022));
    part('passenger_peg_'+side,'Pillion footrest ('+side+')','controls',passenger,[-.2,.09,s*.43],
      'Cast rearset extension with hinged passenger peg.','Aluminium and rubber',.43);
  }
  const brake = at(P.brakePedal({length:.137,material:M.darkSteel}),.412,.325,.174);
  brake.rotation.z = -.26;
  part('rear_brake_pedal','Rear brake pedal','brakes',brake,[.04,-.09,.38],
    'Right lever operates the rear master cylinder.','Aluminium',.21);
  const shift = at(P.mirrorZ(P.shiftLever({length:.132,material:M.darkSteel})),.406,.315,-.173);
  const tie = P.tube([[.421,.304,-.172],[.61,.268,-.152]],.004,{material:M.steel});
  part('shift_lever','Shift pedal and linkage','controls',batch(shift,tie,
    casting([[.61,.268,.009],[.617,.311,.012]],-.149,.011,M.darkSteel),
    fastener(.61,.268,-.157),fastener(.617,.311,-.157)),[.04,-.09,-.38],
    'Left toe pedal and pushrod operate the gearbox selector.','Steel and rubber',.26);
  const standPivot = b.rig.extra.stand = b.node('stand',b.root,[.564,.283,-.143]);
  const stand = P.mirrorZ(P.sidestand({length:.290}));
  part('sidestand','Side stand','controls',stand,[-.17,-.18,-.34],
    'Folding left parking stand.','Steel',.65,standPivot);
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
