import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { angularMirror } from './reference.js';
import { at, batch, V } from './layout.js';

export function buildControls(ctx) {
  ctx.controls = buildCockpit(ctx);
  buildFootControls(ctx);
}

export function poseControls(s, b, ctx) {
  const c = ctx.controls;
  c.throttle.rotation.z = -1.3 * s.throttle;
  c.brakeBlade.rotation.y = -.32 * s.frontBrake;
  c.clutchBlade.rotation.y = .39 * s.clutch;
  c.brakePedal.rotation.z = -.1 - .22 * s.rearBrake;
  if (s.gear !== c.gear) {
    c.shiftDirection = Math.sign((s.gear || 1.5) - (c.gear || 1.5));
    c.shiftStart = performance.now();
    c.gear = s.gear;
  }
  const shift = Math.max(0, 1 - (performance.now() - c.shiftStart) / 170);
  c.shiftLever.rotation.z = -.24 + .22 * c.shiftDirection * shift;
  c.stand.rotation.set(-.32 * s.sidestand, 0, THREE.MathUtils.lerp(-1.80, -.13, s.sidestand));
  c.display(Math.round(Math.abs(s.speed ?? 0) * 3.6), s.gear === 0);
  for (const update of c.forkLines) update(s.frontTravel);
}

function buildCockpit(ctx) {
  const {b,L,part,barCenter,steered} = ctx;
  const steer = b.rig.steer;
  const bar = P.handlebar({width:.82,rise:.09,sweep:.063,crossbar:false,centerHalf:.105,endLength:.199,
    material:M.aluminum});
  const shell = bar.getObjectByName('bar');
  const path = P.bentPath([
    [-.063,.09,-.41],[-.02835,.0873,-.211],[0,0,-.105],
    [0,0,.105],[-.02835,.0873,.211],[-.063,.09,.41],
  ], .055, {maxSegLength:.014});
  shell.geometry.dispose();
  shell.geometry = P.sweepGeometry(P.circlePoints(.0111,14),path,{
    hollow:.0016, scale:path.map(p=>1+(.0143/.0111-1)*
      (1-THREE.MathUtils.smoothstep(Math.abs(p.z),.105,.202))),
  });
  bar.position.copy(barCenter);
  bar.rotation.z = -L.rake + .12;
  part('handlebar','Tommaselli tapered handlebar','controls',bar,[.22,.47,0],
    '820 mm wide aluminium bar with 28.6 mm clamp section and 22.2 mm ends.','Aluminium',.86,steer);

  const mount = (side,dist,roll,id,name,group,obj,desc,material,mass) => {
    const sign = side === 'right' ? 1 : -1;
    const mounted = bar.mount(obj,side,dist,roll);
    part(id,name,group,mounted,[.07,.2,sign*.28],desc,material,mass,bar);
    return mounted;
  };
  const gripOptions = {length:.121};
  if (ctx.C.reference) gripOptions.material = new THREE.MeshStandardMaterial({
    color:ctx.C.reference === 'track' ? 0x962631 : 0xff5322, roughness:.74
  });
  const throttle = new THREE.Group().add(P.grip(gripOptions));
  mount('right',.121,0,'grip_right','Throttle grip','controls',new THREE.Group().add(throttle),
    'Rubber grip over the rotating throttle tube.','Rubber and plastic',.08);
  mount('left',.121,0,'grip_left','Left handlebar grip','controls',P.grip(gripOptions),
    'Fixed rubber grip.','Rubber',.07);
  if (!ctx.C.reference && ctx.colorIndex !== 1) {
    // Red collars at both ends of the grips on the red and white bike (img-003).
    const red = new THREE.MeshStandardMaterial({color:0xc21f2c,roughness:.6});
    for (const grip of [throttle,ctx.b.partById.get('grip_left').object]) for (const [z,r] of [[.0005,.0204],[.1165,.0163]]) {
      grip.add(P.lathe([[.0112,0],[r,0],[r,.0052],[.0112,.0052]],{segments:24,axis:'z',material:red,name:'gripRing'}));
    }
  }
  const twist = mount('right',.155,0,'throttle_housing','Throttle housing','controls',P.throttleHousing({width:.032}),
    'Pull and return cables operate the EFI throttle butterfly.','Plastic and aluminium',.09);
  const brake = mount('right',.198,-12,'front_brake_lever','Front brake lever & master cylinder','brakes',
    P.lever({type:'brake',length:.164,material:M.aluminum}),
    'Right lever and hydraulic master cylinder with integral fluid reservoir.','Cast aluminium',.33);
  const clutch = mount('left',.173,0,'clutch_lever','Clutch lever & perch','controls',
    P.lever({type:'clutch',length:.165,material:M.aluminum}),
    'Cable-operated clutch with barrel adjuster at the left perch.','Cast aluminium',.19);
  const cockpitSwitches = [];
  for (const side of ['left','right']) {
    const left = side === 'left';
    const sw = P.switchHousing({width:left ? .039 : .028,buttons:left ? 3 : 1});
    if (!left) sw.add(at(P.roundedBox(.009,.012,.017,.003,{material:M.wireRed}),-.026,.006,.014));
    cockpitSwitches.push(mount(side,left ? .161 : .187,0,'switch_'+side,
      left ? 'Lighting, horn & indicator switch' : 'Engine stop & starter switch','electrical',sw,
      left ? 'Left switchgear and wiring pigtail.' : 'Right switchgear and wiring pigtail.','Plastic',.075));
    if (ctx.C.reference === 'track') continue;
    const mirror = ctx.C.reference ? angularMirror() : P.mirror({shape:'rect',stemLength:.125,headW:.069,headH:.105,stemMaterial:M.blackSteel});
    if (!ctx.C.reference) mirror.getObjectByName('glass').position.x = -.005;
    const mirrorBase = bar.mount(new THREE.Group(),side,left ? .172 : .2);
    mirrorBase.position.x += .016;
    mirrorBase.position.y += .005;
    mirrorBase.add(left ? P.mirrorZ(mirror) : mirror);
    part('mirror_'+side,(left ? 'Left' : 'Right')+' rear-view mirror','controls',mirrorBase,
      [-.03,.18,left ? -.38 : .38],ctx.C.reference ? 'Angular road mirror on a short stem.' : 'Rectangular road mirror on a bent stem.','Plastic, steel and glass',.21,bar);
  }
  const display = buildInstrument(part,steered);
  const forkLines = buildCockpitLines(ctx, brake, clutch, twist, cockpitSwitches);
  const grip = bar.localToWorld(bar.userData.ends.right.pos.clone()
    .addScaledVector(bar.userData.ends.right.dir,-.06));
  return {throttle,brakeBlade:brake.blade,clutchBlade:clutch.blade,display,forkLines,grip,
    gear:0,shiftDirection:0,shiftStart:-Infinity};
}

function buildInstrument(part, steered) {
  const panel = new THREE.Group();
  panel.position.set(1.109,1.121,0);
  panel.rotation.z = .47;
  panel.add(P.roundedBox(.053,.030,.107,.008,{material:M.blackPlastic}));
  panel.add(at(P.roundedBox(.04,.003,.075,.002,{material:M.greyPlastic}),0,.015,0));
  const lcdMaterial = new THREE.MeshStandardMaterial({color:0xb8c693,roughness:.36});
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(.067,.034),lcdMaterial);
  lcd.position.y = .017;
  lcd.rotation.set(-Math.PI/2,0,-Math.PI/2);
  panel.add(lcd);
  const bracket = at(P.roundedBox(.054,.008,.074,.003,{material:M.blackSteel}),.005,-.019);
  panel.add(bracket);
  part('speedometer','Digital instrument','electrical',panel,[.22,.39,0],
    'Rectangular LCD speedometer with neutral indicator.','Plastic and glass',.21,steered);
  const key = at(P.ignitionSwitch(),1.077,1.101,-.077);
  key.scale.setScalar(.78);
  part('ignition_switch','Ignition switch & key','electrical',key,[.06,.31,-.23],
    'Steering-yoke key switch.','Steel and plastic',.12,steered);

  if (typeof document === 'undefined') return () => {};
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const draw = canvas.getContext('2d');
  if (!draw) return () => {};
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  lcdMaterial.map = texture;
  lcdMaterial.color.set(0xffffff);
  let speedBefore, neutralBefore;
  return (speed,neutral) => {
    if (speed === speedBefore && neutral === neutralBefore) return;
    speedBefore = speed;
    neutralBefore = neutral;
    draw.fillStyle = '#b8c693';
    draw.fillRect(0,0,128,64);
    draw.fillStyle = '#202b20';
    draw.font = 'bold 42px monospace';
    draw.textAlign = 'right';
    draw.fillText(speed,87,46);
    draw.font = '10px sans-serif';
    draw.fillText('km/h',119,42);
    draw.fillText('SM 610',43,58);
    if (neutral) {
      draw.fillStyle = '#388838';
      draw.fillText('N',119,16);
    }
    texture.needsUpdate = true;
  };
}

function cable(points, radius = .003) {
  return P.tube(points,radius,{material:M.blackPlastic,radial:6,segments:18});
}

// Use one dynamic vertex buffer per line so fork travel does not recreate geometry.
function forkLine(points,radius) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segments = 20, radial = 6;
  const geometry = new THREE.TubeGeometry(curve,segments,radius,radial);
  const pos = geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const normals = geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.Mesh(geometry,M.blackPlastic);
  const tip = points.at(-1), origin = tip.y, guide = points.at(-2), guideY = guide.y;
  const center=V(0,0), tangent=V(0,0), cross=V(0,0), up=V(0,0), normal=V(0,0), z=V(0,0,1);
  let last;
  return {mesh, update(travel) {
    if (last === travel) return;
    last = travel;
    tip.y = origin + travel;
    guide.y = guideY + travel*.71;
    for (let i=0;i<=segments;i++) {
      const t = i/segments;
      curve.getPoint(t,center);
      curve.getTangent(t,tangent);
      cross.crossVectors(z,tangent).normalize();
      up.crossVectors(tangent,cross);
      for (let j=0;j<=radial;j++) {
        const a = -j/radial*2*Math.PI;
        normal.copy(cross).multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
        const k = i*(radial+1)+j;
        normals.setXYZ(k,normal.x,normal.y,normal.z);
        pos.setXYZ(k,center.x+radius*normal.x,center.y+radius*normal.y,center.z+radius*normal.z);
      }
    }
    pos.needsUpdate = true;
    normals.needsUpdate = true;
    geometry.computeBoundingSphere();
  }};
}

function buildCockpitLines(ctx,brake,clutch,twist,switches) {
  const {b,part,L,toSteer,frontCaliperLocal} = ctx;
  const {steer} = b.rig;
  const steerPoint = (obj,x,y,z) => steer.worldToLocal(obj.localToWorld(V(x,y,z)));
  const pivot = V(0,-.12,0);
  const throttleWires = [.010,.022].map(z => cable([
    steerPoint(twist,.043,-.025,z),V(.11,-.014,.14+z),V(.06,-.082,.071+z),pivot,
  ],.0026));
  const clutchWire = cable([steerPoint(clutch,-.003,.003,.006),V(-.025,.026,-.175),
    V(.073,-.074,-.073),pivot],.0032);
  const switchWires = switches.map((sw,i) => cable([
    steerPoint(sw,.03,-.07,0),V(.067,-.056,i===0 ? -.143 : .143),V(.075,-.086,0),pivot,
  ]));
  part('control_cables','Throttle & clutch cables','controls',batch(...throttleWires,clutchWire),
    [.21,.04,.30],'Twin EFI throttle cables and the clutch control cable run under the bar to the steering head.','Steel and polymer',.18,steer);
  part('cockpit_loom','Handlebar wiring loom','electrical',batch(...switchWires,cable([
    toSteer(V(1.11,1.104,.028)),V(.131,.014,.028),V(.078,-.084,.008),pivot,
  ],.004)),[.24,.17,-.28],'Switchgear and instrument wiring routed to the steering head.','Copper and polymer',.13,steer);
  const junction = L.headTop.clone().add(pivot.clone().applyAxisAngle(V(0,0,1),L.rake));
  part('control_cables_lower','Frame-side control cables','controls',batch(
    cable([junction,V(.956,.918,-.052),V(.812,.79,-.116),V(.75,.554,-.132)]),
    ...[.055,.066].map(z=>cable([junction,V(.93,.929,z),V(.78,.869,z),V(.626,.735,z)],.0026)),
  ),[-.14,.19,.3],'Frame-side runs to the clutch release and fuel-injection throttle body.','Steel and polymer',.15);

  const brakeLine = forkLine([steerPoint(brake,.023,-.023,-.044),
    V(.133,.078,.117),V(.141,.064,-.092),V(.094,-.073,-.15),
    V(-.017,frontCaliperLocal.y+.159,-.146),frontCaliperLocal.clone()],.0038);
  part('front_brake_hose','Front brake hose','brakes',brakeLine.mesh,[.25,.12,-.36],
    'Hydraulic line arcs across the front of the cockpit and follows the moving left fork to the caliper.','Reinforced rubber',.13,steer);
  const pickup = toSteer(L.frontAxle.clone().add(V(-.06,.088,-.079)));
  const pickupLine = forkLine([toSteer(V(1.111,1.107,-.034)),V(.089,-.067,-.076),V(.045,-.195,-.128),
    V(.034,pickup.y+.125,-.127),pickup],.0025);
  part('speed_sensor','Front wheel speed sensor & lead','electrical',pickupLine.mesh,[.24,.03,-.33],
    'Electronic pickup lead follows the left fork to the front wheel.','Copper and polymer',.07,steer);
  return [brakeLine.update,pickupLine.update];
}

// Forged arm that rises over the footrest and passes outside the clutch cover (img-005).
function brakePedal() {
  const arm = new THREE.Group();
  arm.rotation.z = .1; // the resting pose turns the pedal by -.1
  const toe = at(P.roundedBox(.040,.012,.028,.003,{material:M.steel}),.181,.005,.050);
  arm.add(P.bentTube([[0,0,0],[.008,.037,.002],[.030,.038,.016],[.060,.034,.038],[.100,-.002,.048],[.180,.003,.050]],.0062,
    {material:M.steel,bendRadius:.02,radial:12}),toe);
  const hub = P.tube([[0,0,-.010],[0,0,.010]],.015,{material:M.steel,segments:1,radial:20});
  const tab = at(P.plate(P.roundedHull([[0,0,.012],[.006,-.05,.008]]),.007,{material:M.steel}),0,0,-.006);
  return new THREE.Group().add(batch(arm,hub,tab));
}

function buildFootControls(ctx) {
  const {b,L,part,controls} = ctx;
  const footFinish = ctx.C.reference ? new THREE.MeshStandardMaterial({
    color:0xca1928,metalness:.43,roughness:.34,
  }) : M.steel;
  for (const sign of [-1,1]) {
    const side = sign < 0 ? 'left' : 'right';
    const peg = P.footpeg({length:.096,width:.047,serrated:true,material:footFinish});
    if (ctx.C.reference && sign>0) {
      // Vented right heel plate wraps over the brake master cylinder.
      const outline=P.filletPolygon([[-.089,.142],[-.046,.127],[-.022,.075],[.001,.039],
        [-.022,.022],[-.074,.042],[-.093,.096]],.009,3);
      const plate=P.plate(outline,.008,{holes:[{x:-.059,y:.086,r:.014,n:16}],
        material:footFinish,bevel:.0015,name:'heelPlate'});
      peg.add(at(plate,0,0,.033));
      for(const [x,y] of [[-.071,.12],[-.031,.045]]) {
        peg.add(P.tube([[x,y,0],[x,y,.04]],.006,{material:M.zincBolt,segments:1,radial:8}));
      }
    }
    const foot = sign < 0 ? P.mirrorZ(peg) : peg;
    foot.position.set(L.peg.x,L.peg.y,sign*.122);
    part('footpeg_'+side,(sign < 0 ? 'Left' : 'Right')+' footpeg','controls',foot,[0,-.06,sign*.35],
      'Folding cleated rider footpeg.',ctx.C.reference ? 'Coated metal' : 'Steel',.29);
  }
  const shift = at(P.mirrorZ(P.shiftLever({length:.149,material:M.steel})),.574,.408,-.14);
  shift.add(P.tube([[0,0,-.002],[0,0,.0155]],.0068,{material:M.steel,segments:1,radial:14})); // splined shaft into the case
  controls.shiftLever = shift;
  part('shift_lever','Gear-shift lever','controls',shift,[.02,-.06,-.42],
    'Left gear lever with folding toe tip for the six-speed gearbox.','Steel',.25);
  const pedal = at(brakePedal(),.557,.38,.136);
  controls.brakePedal = pedal;
  part('rear_brake_pedal','Rear brake pedal','brakes',pedal,[.035,-.08,.41],
    'Right-side pedal actuates the rear hydraulic master cylinder.','Steel',.35);
  const master = new THREE.Group();
  master.position.set(.521,.391,.12);
  const barrel = P.lathe([[0,0],[.010,0],[.011,.052],[.009,.069],[0,.069]],
    {segments:16,material:M.castAlu});
  const reservoir = at(P.lathe([[0,0],[.014,0],[.014,.035],[.013,.04],[0,.04]],
    {segments:16,material:new THREE.MeshStandardMaterial({color:0xe1ddc6,roughness:.48})}),-.026,.145,.030);
  const cap = at(P.lathe([[0,0],[.016,0],[.016,.009],[.014,.012],[0,.012]],
    {segments:16,material:M.blackPlastic}),-.026,.183,.030);
  master.add(barrel,reservoir,cap,cable([[0,.054,.005],[-.036,.084,.022],[-.026,.145,.030]],.004),
    P.tube([[.029,-.038,.017],[0,0,0]],.0036,{material:M.steel,radial:8,segments:1}));
  part('rear_master_cylinder','Rear master cylinder & reservoir','brakes',master,[.01,.12,.43],
    'Rear hydraulic master cylinder with its remote reservoir and pedal pushrod.','Aluminium and plastic',.26);
  const hoseJoin = V(L.pivot.x,L.pivot.y,.128);
  const arm = b.rig.swingarm;
  const caliper = b.partById.get('rear_caliper').object;
  const outlet = caliper.position.clone().add(caliper.children[0].position).add(V(.011,.013,.024));
  part('rear_brake_hose_upper','Rear brake hose at frame','brakes',
    cable([V(.521,.458,.12),V(.533,.484,.133),hoseJoin],.0035),[-.12,.06,.36],
    'Short hose loop from the master cylinder to the swingarm pivot.','Reinforced rubber',.034);
  part('rear_brake_hose','Rear brake hose along swingarm','brakes',cable([
    V(0,0,hoseJoin.z),V(-.075,.046,.128),V(-.321,.05,.127),V(outlet.x+.064,.052,.126),outlet,
  ],.0035),[-.25,.09,.43],'Hydraulic hose follows the swingarm to the rear caliper.','Reinforced rubber',.077,arm);
  const stand = at(P.mirrorZ(P.sidestand({length:.354,material:ctx.C.reference ? M.blackSteel : M.castAlu})),.561,.339,-.146);
  // Add the return spring beside the pivot on the stand's outside face.
  const spring = P.spring({length:.075,radius:.005,wire:.0011,coils:10});
  stand.add(P.placeOnAxis(spring,[-.015,-.112,-.029],[.008,-.041,-.028]));
  controls.stand = stand;
  part('sidestand','Side stand','controls',stand,[-.15,-.17,-.37],
    'Left-side spring-loaded parking stand.','Steel',.63);
}
