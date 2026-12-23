import * as P from '../../core/primitives.js';
import { M, plastic, powder } from '../../core/materials.js';
import { V, at, batch } from './layout.js';
import { buildWheel, updateFinalDrive } from './wheels.js';
import { buildFrame, fittings, boss, plate, pin, fastener } from './frame.js';

const amber = plastic(0xb5560c,{gloss:true});
const Z = V(0,0,1), up = V(0,1);
function frontEnd(ctx) {
  const {b,L,part} = ctx, rig = b.rig;
  const steer = rig.steer = b.node('steer',b.root,L.headTop.toArray());
  steer.rotation.z = L.rake;
  const slider = rig.forkSlider = b.node('forkSlider',steer);
  ctx.toSteer = p => p.clone().sub(L.headTop).applyAxisAngle(Z,-L.rake);
  ctx.steered = b.node('steered',steer,ctx.toSteer(V(0,0)).toArray());
  ctx.steered.rotation.z = -L.rake;
  ctx.frontUnsprung = b.node('frontUnsprung',slider,ctx.steered.position.toArray());
  ctx.frontUnsprung.rotation.z = -L.rake;
  const axle = ctx.toSteer(L.frontAxle), {offset,forkZ} = L;
  rig.frontWheel = b.node('frontWheel',slider,axle.toArray());
  for (const kind of ['top','bottom']) {
    const top = kind==='top';
    const yoke = P.tripleClamp({kind,spacing:forkZ*2,offset,tubeDia:.056,
      barMounts:false,stemLength:.175,material:M.castAlu});
    if (!top) yoke.position.y = -.175;
    part(top ? 'triple_top' : 'triple_lower',top ? 'Upper yoke' : 'Lower yoke & stem',
      'front',yoke,[.34,top ? .38 : -.09,0],'210 mm fork pitch, 31 mm offset.',
      'Cast aluminium',.79,steer);
  }
  for (const s of [-1,1]) {
    const z = forkZ*s, side = s<0 ? 'left' : 'right';
    const finish = powder(ctx.C.fork ?? '#232325',{metalness:.61,roughness:.29});
    // Estimated seal height leaves room for the caliper webs at 170 mm stroke.
    const leg = P.forkLeg({side,innerDia:.043,outerDia:.056,axleDia:.020,
      length:.784,sliderLength:.390,usd:true,sliderMaterial:M.blackSteel,capMaterial:finish});
    leg.stanchion.add(P.lathe([[.0215,.264],[.031,.268],[.031,.275],[.022,.275]],
      {closed:true,material:M.rubber}),P.lathe([[.027,.274],[.031,.274],[.031,.301],
        [.029,.307],[.027,.307]],{closed:true,material:finish}),
      // Side reflector on the outer tube, placed from P90373138.
      at(P.roundedBox(.027,.066,.004,.0015,{material:amber,segments:1}),0,.356,s*.0285));
    leg.slider.add(P.tube([[0,.032,0],[0,.061,0]],.026,{material:M.blackSteel}));
    part('fork_outer_'+side,'Fork outer ('+side+')','front',at(leg.stanchion,offset,axle.y,z),
      [.23,.27,s*.36],'Fixed upper tube in both yokes, seal, cap and side reflector.','Aluminium',1.45,steer);
    part('fork_inner_'+side,'Fork slider ('+side+')','front',at(leg.slider,offset,axle.y,z),
      [.32,-.17,s*.33],'43 mm inverted fork, 170 mm stroke.','Steel and aluminium',1.28,slider);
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
  ctx.rearUnsprung = b.node('rearUnsprung',sw,L.pivot.clone().negate().applyAxisAngle(Z,-ctx.armAngle).toArray());
  ctx.rearUnsprung.rotation.z = -ctx.armAngle;
  const alu = powder(ctx.C.swingarm ?? '#353537'), x = -length;
  const arm = [boss(0,0,0,.018,.266,alu,.011),
    ...[-1,1].map(s=>boss(0,0,s*.125,.026,.016,alu,.011)),
    at(P.roundedBox(.057,.053,.271,.008,{material:alu,segments:1}),-.219,0),
    pin(ctx.eye,.029,.012)];
  for (const s of [-1,1]) {
    const z = .139*s;
    // Raised spine and thickened bearing land on the two cast beams.
    const rail = plate([[x-.043,-.035],[x-.043,.032],[x+.104,.035],[-.21,.087],[-.102,.076],[-.015,.022],[-.015,-.025],[-.2,-.046],[x+.096,-.034]],
      z,.028,alu,.006,[P.roundedHull([[x-.019,0,.013],[x+.026,0,.013]])],.0025);
    // Taper the outer face into the gap between the frame's pivot towers.
    const pos = rail.geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      const t = Math.max(0,Math.min(1,(pos.getX(i)+.152)/.1));
      pos.setZ(i,pos.getZ(i)-t*.83*(pos.getZ(i)+s*.014));
    }
    rail.geometry.computeVertexNormals();
    arm.push(rail,
      plate([[x+.054,.013],[-.195,.078],[-.125,.064],[-.21,.048]],s*.154,.006,alu),
      plate([[x-.024,-.024],[x+.025,-.024],[x+.025,.024],[x-.024,.024]],
        s*.156,.006,M.castAlu,.004,[{x,y:0,r:.0125}]),
      at(P.roundedBox(.007,.067,.029,.002,{material:M.steel}),x-.046,0,z),
      P.tube([[x-.058,0,z],[x-.031,0,z]],.004,{material:M.steel}),
      plate([[-.252,.006],[-.198,.003],[ctx.eye.x+.016,ctx.eye.y+.014],[ctx.eye.x-.016,ctx.eye.y+.014]],
        s*.022,.012,alu,.008,[{x:ctx.eye.x,y:ctx.eye.y,r:.0065}]),
      fastener(-.186,.018,s*.154));
    for (let i=0;i<7;i++) arm.push(at(P.roundedBox(.001,.008,.001,.0002,{material:M.darkSteel,segments:1}),
      x+.027+i*.004,0,s*.153));
  }
  part('swingarm','Cast swingarm','rear',batch(...arm),[-.39,-.08,0],
    'Twin tapered beams, slotted adjusters and a direct shock clevis.','Aluminium',4.72,sw);
  part('swingarm_pivot_bolt','Swingarm spindle','hardware',pin(L.pivot,.1895,.020),
    [0,0,.52],'Pivot shaft through both frame halves.','Steel',.52);
  part('rear_axle','Rear spindle','rear',batch(pin(V(x,0),.159,.024,M.steel),
    boss(x,0,-.11625,.014,.0175,M.steel,.012),
    boss(x,0,.10925,.015,.0315,M.steel,.012)),[-.56,0,.52],'Spindle and hub spacers.','Steel',.53,sw);
  r.extra.shock = b.node('shock',b.root,L.shockBottom.toArray());
  ctx.shock = P.shock({length:L.shockTop.distanceTo(L.shockBottom),springColor:'#1a191b',
    springDia:.068,coils:7,reservoir:'none',wire:.010});
  part('rear_shock','Central strut','rear',ctx.shock,[.02,.37,.34],
    'Direct spring strut, 172 mm rear wheel travel.','Steel and aluminium',3.24,r.extra.shock);
  buildWheel(ctx,false);
}

export function buildChassis(ctx) {
  buildFrame(ctx);
  frontEnd(ctx);
  rearEnd(ctx);
  fittings(ctx);
  poseChassis(ctx.b.state,ctx);
}

export function poseChassis(s,ctx) {
  const {b,L} = ctx, r = b.rig;
  r.extra.pushrod.position.y=.006*s.rearBrake;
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
