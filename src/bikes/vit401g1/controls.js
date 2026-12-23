import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { buildDisplay } from './controls-display.js';
import { buildHydraulics } from './controls-lines.js';

export { vitDisplay } from './controls-display.js';

const Y = V(0,1), Z = V(0,0,1);
const group = (...objects) => new THREE.Group().add(...objects);
const box = (w,h,d,r,material,x=0,y=0,z=0) => at(P.roundedBox(w,h,d,r,{material,segments:r>=.005 ? 2 : 1}),x,y,z);
const lathe = (profile,material,axis='x',segments=40) => P.lathe(profile,{axis,segments,material});
const tube = (points,r,material=M.blackSteel) => P.tube(points,r,{material,radial:8,segments:Math.max(1,(points.length-1)*4)});
const bolt = (point,d=.006,axis=Z) => {
  const obj = at(P.bolt({d,len:.008,head:'allen'}),...point);
  obj.quaternion.setFromUnitVectors(Z,axis);
  return obj;
};
const fogged = new THREE.MeshStandardMaterial({color:0xc2dcdf,roughness:.26,metalness:.18});
const beamShell = new THREE.MeshStandardMaterial({color:0x282e33,roughness:.28,metalness:.64});
const cover = new THREE.MeshPhysicalMaterial({color:0xc5d7e5,transparent:true,opacity:.13,
  roughness:.12,metalness:.3,depthWrite:false,clearcoat:1});

function facePlate(outline,depth,material,x,bevel=.001) {
  const plate = P.plate(outline,depth,{material,bevel});
  plate.rotation.y = Math.PI/2;
  plate.position.x = x;
  return plate;
}

// MY2022 front lamp, estimated from the press elevations and MY2020 LED fiche.
function lighting({part,steered}) {
  const housing = lathe([[0,-.071],[.041,-.071],[.067,-.058],[.081,-.036],
    [.087,-.014],[.089,-.005],[.087,.001],[.082,.002],[0,.002]],M.blackPlastic);
  const seam = lathe([[.086,-.013],[.09,-.011],[.091,-.008],[.091,-.004],[.088,0],[.086,0]],M.anodizedBlack);
  const surround = lathe([[.0833,0],[.0878,0],[.0874,.004],[.0835,.005],[.081,.002]],M.castAlu);
  const runningMaterial = new THREE.MeshStandardMaterial({color:0xe9f9ff,roughness:.26,emissive:0xd9efff,emissiveIntensity:.75});
  const running = lathe([[.0744,.001],[.0818,.0006],[.082,.004],[.0801,.0075],[.076,.0077],[.0742,.006]],runningMaterial);
  const mask = facePlate(P.circlePoints(.074,56),.003,beamShell,.005);
  const optic = new THREE.MeshStandardMaterial({color:0xd7e9f1,roughness:.18,metalness:.32,emissive:0xbad7ff,emissiveIntensity:.21});
  const upper = facePlate(P.roundedHull([[0,.054,.007],[-.049,.011,.008],[.049,.011,.008],
    [-.028,.04,.008],[.028,.04,.008]]),.003,M.reflector,.008);
  const lower = facePlate(P.roundedHull([[0,-.051,.012],[-.049,-.016,.008],[.049,-.016,.008],
    [-.033,-.038,.008],[.033,-.038,.008]]),.003,M.reflector,.008);
  const fins = [];
  for (const sign of [-1,1]) for (let i=0;i<5;i++) {
    const w = .094-i*.012;
    fins.push(box(.004,.003,w,.001,sign>0 ? fogged : optic,.011,sign*(.017+i*.0071),0));
  }
  const divider = box(.008,.010,.143,.003,M.blackPlastic,.013,0,0);
  const centerMark = facePlate(P.roundedHull([[-.006,0,.001],[-.006,.006,.001],[.006,.006,.001],[.006,0,.001]]),
    .001,M.castAlu,.018);
  centerMark.add(...[-.004,.004].map(u => box(.002,.010,.0016,.0005,M.castAlu,u,.001,.001)),
    box(.009,.0018,.0016,.0005,M.castAlu,0,.001,.001));
  const lens = lathe([[.087,.0005],[.084,.008],[.073,.013],[.056,.016],[.029,.018],[0,.019]],cover,'x',56);
  const heatsink = Array.from({length:6},(_,i) => box(.017,.048,.004,.001,M.blackCastAlu,-.070,0,(i-2.5)*.010));
  const lamp = at(group(batch(housing,seam,surround,running,mask,upper,lower,...fins,divider,centerMark,...heatsink),lens),1.224-.019*1.09,.868,0);
  // About 200 mm across the rim in the MY22 side photos (estimate).
  lamp.scale.setScalar(1.09);
  part('headlight','Round LED headlight','electrical',lamp,[.34,.1,0],
    'Split reflector optics inside a circular daytime-running light and shallow lamp shell.','Polycarbonate and aluminium',.77,steered);
  lens.castShadow = false;
  lens.receiveShadow = false;
  const bracket = [];
  const signalGlow = [];
  for (const s of [-1,1]) {
    const side = s<0 ? 'left' : 'right';
    const arm = P.plate(P.roundedHull([[1.084,.923,.011],[1.121,.925,.009],
      [1.166,.89,.009],[1.181,.857,.010],[1.104,.815,.010]]),.004,
    {holes:[{x:1.168,y:.866,r:.005}],material:M.blackSteel,bevel:.001});
    arm.position.z = s*.071;
    bracket.push(arm,tube([[1.11,.819,s*.071],[1.123,.797,s*.094]],.009),
      bolt([1.170,.866,s*.080],.007,V(0,0,s)),bolt([1.102,.916,s*.083],.006,V(0,0,s)));
    const amber = new THREE.MeshStandardMaterial({color:0xf7a533,emissive:0xff9a0d,emissiveIntensity:0,roughness:.26});
    signalGlow.push(amber);
    const signal = batch(tube([[0,0,0],[.003,0,s*.044]],.008,M.rubber),
      box(.032,.025,.060,.009,M.blackPlastic,.003,0,s*.067),
      box(.004,.016,.051,.003,fogged,.019,0,s*.069),
      ...Array.from({length:5},(_,i) => box(.003,.008,.004,.001,amber,.021,0,s*(.05+i*.009))));
    part('front_indicator_'+side,`${side==='left' ? 'Left' : 'Right'} front indicator`,'electrical',
      at(signal,1.161,.878,s*.072),[.24,.12,s*.30],
      'Slim clear-lens LED indicator on a short flexible stalk.','Polycarbonate and rubber',.075,steered);
  }
  bracket.push(tube([[1.105,.818,-.071],[1.105,.818,.071]],.008));
  part('headlight_bracket','Headlight carrier','electrical',batch(...bracket),[.20,.04,0],
    'Steel carrier joins side-mounted lamp bushes to the dashboard support and lower yoke.','Steel and rubber',.29,steered);
  return {headlight:lamp.localToWorld(V(.019,0)),signalGlow,runningMaterial,optic};
}

// Domed teardrop shell over a round glass, after the MY22 side photos and the 2020 handlebar fiche.
function mirrorHead() {
  const ring = (x,k,drop=0) => Array.from({length:36},(_,i) => {
    const a = i*Math.PI/18, c = Math.cos(a), low = Math.max(0,-c);
    return V(x,k*.056*c*(1+.07*low)-drop,k*.0515*Math.sin(a)*(1-.09*low*low));
  });
  const shell = P.loft([ring(-.003,.97),ring(0,1),ring(.007,1),ring(.017,.88,.001),ring(.026,.66,.004),
    ring(.032,.38,.008),ring(.034,.12,.010)],{material:M.blackPlastic,caps:'flat'});
  const glass = P.loft([ring(-.0036,.93),ring(-.0042,.92)],{material:M.chrome,caps:'flat'});
  const socket = [V(.010,-.050,-.002),V(.007,-.076,-.010)];
  const head = group(shell,glass,tube(socket.map(p => p.toArray()),.0085,M.blackPlastic));
  head.position.set(-.029,.188,.088);
  head.rotation.set(-.12,-.29,0);
  head.updateMatrix();
  // The stem turns onto the socket axis below its mouth and ends 14 mm inside it.
  const [root,mouth] = socket.map(p => p.clone().applyMatrix4(head.matrix));
  const axis = root.clone().sub(mouth).normalize(), along = d => mouth.clone().addScaledVector(axis,d).toArray();
  return group(head,P.bentTube([[0,0,0],[0,.052,.016],along(-.016),along(.014)],.0048,{bendRadius:.028,material:M.blackSteel}),
    tube([[0,0,0],[0,.018,0]],.008,M.blackPlastic));
}

function makeBar(ctx,s) {
  const {part,steered,L} = ctx;
  const left = s<0, side = left ? 'left' : 'right', label = left ? 'Left' : 'Right';
  const start = V(1.081,.971,s*.110), end = V(1.045,.949,s*.371);
  const direction = end.clone().sub(start).normalize(), point = dist => end.clone().addScaledVector(direction,-dist);
  // The left-side mouldings are reflected in their own frame so the two bar
  // axes remain proper rotations in the scene graph.
  const mount = (obj,dist) => {
    obj.quaternion.setFromUnitVectors(Z,direction.clone().multiplyScalar(s));
    obj.position.copy(point(dist));
    return obj;
  };
  const hand = (id,name,type,obj,dist,desc,material,mass,explode=[.08,.16,s*.30]) =>
    part(id,name,type,mount(obj,dist),explode,desc,material,mass,steered);
  const opposite = obj => left ? P.mirrorZ(obj) : obj;
  const collarP = V(L.offset,-.040,s*L.forkZ).applyAxisAngle(Z,L.rake).add(L.headTop);
  const collar = lathe([[.0285,-.010],[.0325,-.010],[.034,-.007],[.034,.007],
    [.0325,.010],[.0285,.010],[.0285,-.010]],M.blackCastAlu,'y',32);
  collar.rotation.z = L.rake;
  collar.position.copy(collarP);
  const boss = P.bentTube([collarP.toArray(),start.toArray(),point(.20).toArray()],.015,
    {bendRadius:.014,material:M.anodizedBlack,radial:12});
  part('clipon_'+side,`${label} clip-on bar`,'controls',batch(collar,boss,tube([start.toArray(),end.toArray()],.0111,M.anodizedBlack),
    bolt([collarP.x+.010,collarP.y+.002,collarP.z+s*.034],.008,V(0,0,s))),
  [0,.16,s*.27],'Separate low clip-on sweeps behind and out from the fork clamp.','Black anodised aluminium',.35,steered);

  const gripLen = .121;
  const grip = opposite(P.grip({length:gripLen,dia:.032}));
  // Offset indexing lands make tube rotation visible in close-ups.
  if (!left) grip.add(box(.003,.007,.072,.001,M.blackPlastic,.0158,0,.061));
  const gripPivot = group(batch(grip));
  hand('grip_'+side,left ? 'Fixed left grip' : 'Throttle grip and tube','controls',group(gripPivot),gripLen,
    left ? 'Fixed flanged rubber grip.' : 'Twist grip rotates on the electronic throttle tube.','Rubber and plastic',.09);
  const endWeight = lathe([[0,-.003],[.014,-.003],[.015,.001],[.015,.007],[.013,.011],[.006,.011],[.006,.007],[0,.007]],
    M.anodizedBlack,'z',24);
  hand('bar_end_'+side,`${label} bar-end weight`,'controls',opposite(batch(endWeight,bolt([0,0,.0075],.006))),0,
    'Removable cylindrical handlebar counterweight.','Steel',.12);
  const switchbox = P.switchHousing({width:left ? .039 : .035,buttons:left ? 3 : 1});
  if (!left) switchbox.add(box(.012,.008,.021,.002,plastic('#bd2827'),-.015,.028,.018));
  const sw = opposite(batch(switchbox,bolt([-.004,-.024,.027],.004,Y.clone().negate())));
  hand('switch_'+side,left ? 'Lighting, horn and turn switch' : 'Throttle, starter and stop switch','electrical',sw,left ? .161 : .157,
    left ? 'Three rider-facing switches and a top beam selector.' : 'Electronic throttle sensor, starter and red engine stop switch.',
    'Plastic, steel and copper',.13);
  const lever = P.lever({type:left ? 'clutch' : 'brake',length:left ? .147 : .152,material:M.darkSteel});
  const base = lever.getObjectByName(left ? 'perch' : 'masterCylinder');
  const pressurePort = V(.052,-.014,-.040);
  if (!left) {
    base.getObjectByName('lid').material = M.blackSteel;
    base.add(P.bentTube([[.022,-.020,-.040],[.031,-.020,-.040],
      [.043,-.014,-.040],pressurePort],.005,{material:M.zincBolt,bendRadius:.006}));
  }
  const coverItems = left ? [lever.getObjectByName('cableAdjuster'),box(.028,.014,.017,.005,M.rubber,-.014,.004,-.006)] : [];
  const pivot = lever.getObjectByName('pivotBoss');
  const perch = opposite(batch(base,...coverItems,pivot,bolt([.034,.006,.006],.006,Y)));
  const perchDist = left ? .163 : .166;
  hand(left ? 'clutch_perch' : 'front_master_cylinder',left ? 'Clutch perch and adjuster' : 'Front master cylinder',
    left ? 'controls' : 'brakes',perch,perchDist,
    left ? 'Cable-operated clutch perch with a rubber adjuster boot.' : 'Axial brake pump with integral reservoir, cover screws and sight glass.',
    'Aluminium and steel',left ? .14 : .27);
  const blade = opposite(lever.blade);
  const bladeOffset = blade.position.clone();
  blade.position.set(0,0,0);
  const bladeMount = new THREE.Group();
  bladeMount.position.copy(bladeOffset);
  const bladePivot = group(batch(...blade.children.slice()));
  bladeMount.add(bladePivot);
  hand(left ? 'clutch_lever' : 'front_brake_lever',left ? 'Clutch lever' : 'Front brake lever',left ? 'controls' : 'brakes',
    group(bladeMount),perchDist,'Pivoting dark alloy lever with a rounded end.','Cast aluminium',.085,[.17,.12,s*.37]);

  const mirror = mirrorHead();
  hand('mirror_'+side,`${label} stalk mirror`,'controls',opposite(batch(mirror)),.178,
    'Rounded teardrop mirror with a domed back on an outward bent steel stalk.','Glass, plastic and steel',.24,[-.06,.22,s*.27]);
  const pointOnSteered = (obj,p) => p.applyQuaternion(obj.quaternion).add(obj.position);
  return {
    grip: point(gripLen*.48), gripPivot, bladePivot,
    perchPort: pointOnSteered(perch,left ? V(-.026,.004,.006) : pressurePort),
    switchPort: pointOnSteered(sw,V(.008,-.022,s*.016)),
  };
}

export function buildControls(ctx) {
  const {b,part,steered,L} = ctx;
  const lamp = lighting(ctx);
  const left = makeBar(ctx,-1), right = makeBar(ctx,1);
  const dashPos = V(1.124,.998,0);
  const dashMount = batch(box(.040,.012,.101,.005,M.blackCastAlu,1.104,.975,0),
    ...[-1,1].map(s => tube([[1.095,.931,s*.056],[1.115,.976,s*.036]],.007)));
  part('speedometer_bracket','Instrument support','electrical',dashMount,[.24,.22,0],
    'Two-point instrument mount on rubber-isolated pegs.','Steel and rubber',.14,steered);
  const key = at(P.ignitionSwitch(),L.headTop.x+.017,L.headTop.y+.028,0);
  key.scale.setScalar(.78);
  key.getObjectByName('key').scale.y = .54;
  part('ignition_switch','Keyed ignition and steering lock','electrical',key,[.06,.25,-.17],
    'Centred keyed lock between the yoke and instrument.','Steel and plastic',.13,steered);
  const display = buildDisplay(ctx,dashPos);
  const lines = buildHydraulics(ctx,left,right);
  part('cockpit_loom','Cockpit wiring loom','electrical',batch(
    tube([left.switchPort.toArray(),[1.083,.915,-.158],[1.115,.881,-.045],[1.114,.901,0]],.004,M.rubber),
    tube([right.switchPort.toArray(),[1.083,.916,.164],[1.115,.881,.045],[1.114,.901,0]],.0045,M.rubber),
    tube([[1.127,.976,0],[1.149,.960,0],[1.137,.907,.014],[1.114,.901,0],[1.10,.855,.015]],.006,M.rubber),
  ),[.13,.14,-.27],'Instrument and switchgear wiring gathered behind the headlight.','Copper and polymer',.1,steered);
  ctx.headlight = lamp.headlight;
  ctx.controls = {...lamp,left,right,display,lines,grip:steered.localToWorld(right.grip.clone())};
  poseControls(b.state,b,ctx);
}

export function poseControls(s,b,ctx) {
  const c = ctx.controls;
  const input = value => THREE.MathUtils.clamp(value ?? 0,0,1);
  c.right.gripPivot.rotation.z = -1.26*input(s.throttle);
  c.right.bladePivot.rotation.y = -.34*input(s.frontBrake);
  c.left.bladePivot.rotation.y = .37*input(s.clutch);
  c.display(Math.abs(s.speed ?? 0),s.rpm ?? 0,s.gear ?? 0,s);
  c.signalGlow[0].emissiveIntensity = s.turnLeft ? 1.8 : 0;
  c.signalGlow[1].emissiveIntensity = s.turnRight ? 1.8 : 0;
  c.runningMaterial.emissiveIntensity = s.ignition === false ? 0 : .75;
  c.optic.emissiveIntensity = s.ignition === false ? 0 : s.highBeam ? 1.05 : .21;
  c.lines.update(s);
}
