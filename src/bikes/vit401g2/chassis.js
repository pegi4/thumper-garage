import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, at, batch } from './layout.js';
import { buildWheel, updateFinalDrive } from './wheels.js';
import { buildFrame, fittings, boss, plate, pin, fastener } from './frame.js';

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
      barMounts:false,stemLength:.175,material:M.blackSteel});
    if (!top) yoke.position.y = -.175;
    part(top ? 'triple_top' : 'triple_lower',top ? 'Upper yoke' : 'Lower yoke & stem',
      'front',yoke,[.34,top ? .38 : -.09,0],'186 mm fork pitch, 32 mm offset.',
      'Cast aluminium',.79,steer);
  }
  for (const s of [-1,1]) {
    const z = forkZ*s, side = s<0 ? 'left' : 'right';
    const finish = powder(ctx.C.fork ?? '#232325',{metalness:.61,roughness:.29});
    const leg = P.forkLeg({side,innerDia:.043,outerDia:.056,axleDia:.030,
      length:.753,sliderLength:.453,usd:true,sliderMaterial:M.blackSteel,capMaterial:finish});
    const seal = batch(P.lathe([[.0215,.237],[.031,.241],[.031,.248],[.022,.248]],
      {closed:true,material:M.rubber}),P.lathe([[.027,.247],[.031,.247],[.031,.274],
        [.029,.28],[.027,.28]],{closed:true,material:finish}));
    leg.stanchion.add(at(seal,0,.090));
    const red=powder('#e52530');
    leg.stanchion.add(P.lathe([[.028,.365],[.029,.365],[.029,.388],[.028,.388]],
      {material:red,closed:true}),P.tube([[0,.758,0],[0,.763,0]],.008,{material:red}));
    // Slanted WP lettering just above the red seal band.
    for(const stroke of [
      [[-.019,0],[-.016,-.011],[-.011,-.004],[-.009,-.011],[-.002,0]],
      [[0,-.011],[.004,0],[.013,0],[.015,-.002],[.013,-.006],[.003,-.006]],
    ]) leg.stanchion.add(P.tube(stroke.map(([x,y])=>[s*x,.409+y,s*Math.sqrt(.0284**2-x*x)]),
      .0015,{material:powder('#f5f5f6'),radial:6}));
    // Red travel ring on the bare tube (MY25 right view).
    leg.slider.add(P.lathe([[.0212,.143],[.0229,.143],[.0229,.147],[.0212,.147]],{closed:true,material:red,segments:24}));
    leg.slider.add(boss(-.041,.055,s*.025,.026,.008,M.blackPlastic),
      boss(-.041,.055,s*.030,.024,.004,powder('#ff880c')),
      P.tube([[0,.028,0],[-.041,.055,s*.019]],.006,{material:M.blackSteel}),
      P.tube([[0,.032,0],[0,.061,0]],.026,{material:M.blackSteel}));
    part('fork_outer_'+side,'Fork outer ('+side+')','front',at(P.mergeByMaterial(leg.stanchion),offset,axle.y,z),
      [.23,.27,s*.36],'Fixed upper tube in both yokes, seal and cap.','Aluminium',1.45,steer);
    part('fork_inner_'+side,'Fork slider ('+side+')','front',at(P.mergeByMaterial(leg.slider),offset,axle.y,z),
      [.32,-.17,s*.33],'43 mm inverted fork, 150 mm stroke.','Steel and aluminium',1.28,slider);
  }
  part('front_axle','Front spindle','front',batch(boss(axle.x,axle.y,0,.015,.240,M.darkSteel),
    // Socket-head spindle on the right, open sleeve end on the left (MY24 press views).
    at(P.lathe([[0,.118],[.0165,.118],[.018,.1195],[.018,.1245],[.0165,.126],[.0085,.126],[.0085,.1195],[0,.1195]],
      {axis:'z',closed:true,material:M.steel}),axle.x,axle.y),
    at(P.plate(P.circlePoints(.0088,6),.0015,{material:M.blackSteel,bevel:0}),axle.x,axle.y,.1235),
    boss(axle.x,axle.y,-.121,.020,.010,M.blackSteel,.0125),boss(axle.x,axle.y,-.1262,.0165,.0014,M.steel,.013),
    boss(axle.x,axle.y,-.1205,.0128,.002,M.blackPlastic),
    ...[-1,1].map(s=>boss(axle.x,axle.y,s*.060375,.0167,.01525,M.steel,.015))),[.51,-.08,.46],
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
  const alu=powder(ctx.C.swingarm??'#1b1b1e');
  const arm=[boss(.597,.388,0,.020,.225,alu,.010),
    at(P.roundedBox(.043,.034,.236,.009,{material:alu,segments:1}),.376,.368),
    boss(.342,.470,.083,.006,.068,M.steel)];
  for (const s of [-1,1]) {
    const z=.123*s;
    // Right casting arches over the silencer. The left beam runs outside
    // the upper strand of the chain. Triangular pockets leave a thin web on
    // the inboard face between the ribs. Pocket layout follows the MY24 detail.
    const right=s>0, top=right ? .477 : .436;
    const edge=[[-.032,.283],[-.032,.332],[.030,.336],[.130,right ? .385 : .366],[.335,top],
      [.432,right ? .443 : .397],[.592,.405],[.606,.371],[.443,.356],[.386,.343],[.119,.287]];
    const pockets=(right ? [[[.060,.302],[.163,.310],[.127,.367]],[[.182,.315],[.142,.374],[.224,.411]],
      [[.198,.319],[.288,.338],[.240,.417]],[[.304,.341],[.255,.424],[.318,.450]],
      [[.323,.345],[.336,.440],[.405,.420],[.392,.361]]] :
      [[[.060,.302],[.163,.310],[.127,.352]],[[.182,.315],[.144,.357],[.224,.385]],
        [[.198,.319],[.288,.338],[.240,.389]],[[.304,.341],[.255,.394],[.318,.415]],
        [[.323,.345],[.336,.418],[.392,.397],[.388,.359]]]).map(p=>P.filletPolygon(p,.005,2));
    const taper=mesh=>{
      const p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++) {
        const t=Math.max(0,Math.min(1,(p.getX(i)-.442)/.12));
        p.setZ(i,p.getZ(i)-s*t*.031);
      }
      mesh.geometry.computeVertexNormals();
      return mesh;
    };
    arm.push(taper(plate(edge,z,.025,alu,.006,[P.roundedHull([[-.011,.306,.013],[.018,.306,.013]]),...pockets])),
      taper(plate([[.045,.294],[.045,.342],...edge.slice(3,6),[.432,.362],[.386,.348],[.119,.292]],
        s*.1135,.005,alu,.004,[],.0004)),
      plate([[-.024,.285],[.025,.285],[.025,.327],[-.024,.327]],s*.139,.007,M.steel,
        .004,[{x:0,y:.306,r:.009}]),at(P.roundedBox(.008,.047,.025,.002,{material:alu}),-.035,.306,z),
      P.tube([[-.049,.306,z],[-.03,.306,z]],.004,{material:M.steel}),
      plate([[.326,.416],[.327,.484],[.355,.485],[.399,.359],[.368,.359]],
        .083+s*.023,.011,alu,.006,[{x:.342,y:.470,r:.0065}]),
      P.tube([[.275,right ? .43 : .405,z],[.275,.456,z]],.008,{material:alu}),
      boss(.275,.456,z,.010,.020,alu),fastener(.275,.456,s*.133));
  }
  part('swingarm','Arched swingarm','rear',batch(...arm),[-.39,-.08,0],
    'Ribbed lattice castings with offset shock clevis and slotted adjusters.','Aluminium',4.1,ctx.rearUnsprung);
  part('swingarm_pivot_bolt','Swingarm spindle','hardware',pin(L.pivot,.146,.020,M.blackSteel),
    [0,0,.52],'Pivot shaft through both frame halves.','Steel',.44);
  part('rear_axle','Rear spindle','rear',batch(pin(L.rearAxle,.143,.017,M.darkSteel),
    boss(0,.306,-.099,.015,.025,M.steel,.0085),boss(0,.306,.096,.015,.029,M.steel,.0085)),
    [-.56,0,.52],'Spindle and hub spacers.','Steel',.53,ctx.rearUnsprung);
  r.extra.shock = b.node('shock',b.root,L.shockBottom.toArray());
  ctx.shock = P.shock({length:L.shockTop.distanceTo(L.shockBottom),springColor:'#fafafa',
    springDia:.066,coils:7,reservoir:'none',wire:.013});
  // Black body and perches, orange bump stop and red end ring (MY24 details).
  const finish=(name,material)=>ctx.shock.traverse(o=>{if(o.name===name) o.material=material;});
  finish('clevis',M.blackSteel);
  finish('preloadRings',M.anodizedBlack);
  finish('bumpStop',powder('#c8742a'));
  ctx.shock.upper.add(at(P.lathe([[.0235,-.004],[.0255,-.004],[.0255,.004],[.0235,.004]],
    {closed:true,segments:24,material:powder('#d81f2a')}),0,-.206));
  part('rear_shock','WP APEX offset shock','rear',ctx.shock,[.02,.37,.34],
    'Direct spring strut, 150 mm rear wheel travel.','Steel and aluminium',3.24,r.extra.shock);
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
