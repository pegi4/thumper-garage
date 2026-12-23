import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { V, at, batch, lettering } from './layout.js';

// 520 X-ring chain on the left of the hub.
export const pitch = .015875;
const chainSize = { pitch, roller:.01016, innerWidth:.00635 };
const tau = 2*Math.PI;
// Ground stainless: bright from every side in the press photos.
const rotorSteel = new THREE.MeshStandardMaterial({color:0xc9cbcd,metalness:.42,roughness:.42});
const tyreRubber = withFinish(new THREE.MeshStandardMaterial({color:0x222223,roughness:.88}),'tyre');
const polar = (r,a) => [r*Math.cos(a),r*Math.sin(a)];

// Sweep dark tapered cuts over the stock road profile. One indexed mesh per tyre.
function tread({width,height,radius}) {
  const pos = [], indices = [];
  for (const sign of [-1,1]) for (let i=0;i<38;i++) {
    const short = i%2;
    for (let j=0;j<=12;j++) {
      const t = j/12, phi = (short ? .49 : .075) + t*(short ? .93 : 1.24);
      const a = (i+.23*sign)*tau/38 - t*(.19-.069*t);
      const r = Math.min(radius,radius-height*.5*(1-Math.cos(phi)**.75)+.00045);
      const half = .015*Math.sqrt(.04+4*t*(1-t));
      const n = pos.length/3, z = sign*width*.5*Math.sin(phi);
      pos.push(...polar(r,a-half*sign),z,...polar(r,a+half*sign),z);
      if (j) indices.push(n-2,n-1,n,n,n-1,n+1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x030304,roughness:1}));
}

// Maker's name at two places on each sidewall, letter tops toward the hub, readable from either side.
function sidewallName(tyre,{height,rimDia}) {
  const mid = (rimDia+height)/2, p = tyre.geometry.attributes.position, wall = [];
  // Read the wall from the carcass itself, then lay the letters a hair outside it.
  for (let i=0;i<p.count;i++) if (Math.abs(p.getY(i))<1e-6 && p.getX(i)>rimDia/2+.010 && p.getX(i)<mid+.001 && p.getZ(i)>0)
    wall.push([p.getX(i),p.getZ(i)]);
  wall.sort((a,b) => a[0]-b[0]);
  const wide = r => {
    let i = 1;
    while (i<wall.length-1 && wall[i][0]<r) i++;
    const [a,b] = [wall[i-1],wall[i]];
    return a[1]+(b[1]-a[1])*(r-a[0])/((b[0]-a[0]) || 1);
  };
  const ink = new THREE.MeshStandardMaterial({color:0x98989a,roughness:.9});
  return [-1,1].flatMap(sign => [-1.02,-1.02+Math.PI].map(centre => lettering('METZELER',.0120,1.15,(x,y) => {
    const r = mid-.0088-y, a = sign>0 ? centre+x/mid : Math.PI-centre-x/mid;
    return [...polar(r,a),sign*(wide(r)+.0006)];
  },V(0,0,sign),ink,4)));
}

function toneRing() {
  const holes = [P.circlePoints(.026,48)];
  // Slot count and mounting pattern estimated.
  for (let i=0;i<48;i++) {
    const a = i*tau/48;
    holes.push([polar(.044,a-.035),polar(.054,a-.035),polar(.054,a+.035),polar(.044,a+.035)]);
    if (!(i%8)) {
      const [x,y] = polar(.0341,a);
      holes.push({x,y,r:.004,n:10});
    }
  }
  return P.plate(P.circlePoints(.057,96),.0015,{holes,bevel:0,material:M.darkSteel});
}

// The floating carrier is an open steel spider in the photos, not a black plate.
// Window sizes are estimates.
function openCarrier(disc) {
  const carrier = disc.getObjectByName('carrier'), ri = disc.userData.innerRadius;
  const outline = Array.from({length:96},(_,i) => {
    const a = i*tau/96;
    return polar(ri-.004+.009*Math.max(0,Math.cos(a*4))**8,a);
  });
  const holes = [{x:0,y:0,r:.025}];
  for (let i=0;i<6;i++) {
    const [x,y] = polar(.034,(i+.5)*tau/6);
    holes.push({x,y,r:.0042,n:10});
  }
  for (let i=0;i<8;i++) {
    const a = (i+.5)*tau/8, arc = (r,from,to) => Array.from({length:6},(_,k) => polar(r,a+from+(to-from)*k/5));
    holes.push([...arc(.101,-.24,.24),...arc(.064,.10,-.36)]);
  }
  carrier.geometry.dispose();
  carrier.geometry = P.plate(outline,disc.userData.thickness*1.3,{holes,bevel:.0006}).geometry;
  carrier.material = rotorSteel;
}

function drive({b,L,part},gear) {
  const shaft = b.rig.frontSprocket = b.node('frontSprocket',b.root,L.countershaft.toArray());
  part('front_sprocket','Countershaft sprocket','drivetrain',
    P.sprocket({...chainSize,teeth:L.sprocketF,bore:.018}),[0,.05,-.36],
    '15-tooth gearbox output.','Steel',.12,shaft);
  const flange = P.plate(P.circlePoints(.049,48),.011,{holes:[{x:0,y:0,r:.012}],material:M.blackSteel});
  flange.position.z = .009;
  const studs = Array.from({length:6},(_,i) => {
    const bolt = at(P.bolt({d:.008,len:.019,head:'flange'}),...polar(.041,i*tau/6),-.0031);
    bolt.rotation.y = Math.PI;
    return bolt;
  });
  gear.add(batch(flange,...studs));
  part('rear_sprocket','Driven sprocket','drivetrain',gear,[-.5,0,-.34],
    '45 teeth on the left rear hub.','Steel',.85,b.rig.rearWheel);
  const chain = P.chain({...chainSize,frontCenter:[L.countershaft.x,L.countershaft.y],
    rearCenter:[L.rearAxle.x,L.rearAxle.y],frontTeeth:L.sprocketF,rearTeeth:L.sprocketR,side:L.countershaft.z});
  part('drive_chain','Final drive chain','drivetrain',chain,[-.23,-.1,-.51],
    '118 links, 520 X-ring, 15.875 mm pitch.','Steel',1.45);
  return chain;
}

export function updateFinalDrive(ctx, axles, roll) {
  const { b, L, chain } = ctx;
  const { links, frontPitchRadius: rf, rearPitchRadius: rr } = chain.userData;
  if (axles) {
    const dx = L.countershaft.x - axles.rearCenter[0];
    const dy = L.countershaft.y - axles.rearCenter[1];
    const distance = Math.hypot(dx,dy), heading = Math.atan2(dy,dx);
    const frontSweep = Math.PI - 2*Math.asin((rr-rf)/distance);
    const rearSweep = tau-frontSweep, span = Math.sqrt(distance**2-(rr-rf)**2);
    ctx.chainPath = { heading, step:(2*span+rf*frontSweep+rr*rearSweep)/links,
      frontMid:span+rf*frontSweep/2, rearMid:2*span+rf*frontSweep+rr*rearSweep/2 };
  }
  const { heading, step, frontMid, rearMid } = ctx.chainPath;
  const axleAngle = b.rig.swingarm.rotation.z+roll;
  // Keep the rear sprocket rigid to its hub. Reference the chain to a tooth
  // seat at mid-wrap, then phase the front sprocket to the arriving rollers.
  const rearIndex = rearMid/step + (heading-Math.PI-axleAngle)*L.sprocketR/tau;
  ctx.firstChainLink ??= Math.round(rearIndex);
  const offset = (rearIndex-ctx.firstChainLink)*step;
  const frontAngle = heading+(frontMid-offset)*tau/(step*L.sprocketF);
  const shaftAngle = roll*L.sprocketR/L.sprocketF;
  ctx.frontSeatAngle ??= Math.round(frontAngle*L.sprocketF/tau)*tau/L.sprocketF;
  b.rig.frontSprocket.rotation.z = shaftAngle;
  b.partById.get('front_sprocket').object.rotation.z = frontAngle-shaftAngle-ctx.frontSeatAngle;
  chain.update(offset,axles);
}

function caliper(ctx,front,node,disc,key,label) {
  const {part} = ctx, sign = front ? -1 : 1;
  let cal = P.caliper({pistons:front ? 2 : 1,type:front ? 'fixed' : 'floating',
    material:M.blackSteel,bracketMaterial:M.darkSteel,padLength:front ? .068 : .044,
    padHeight:front ? .025 : .029,discThickness:disc.userData.thickness});
  if (front) {
    // Two opposed pairs, one on either side of the wave rotor.
    cal.add(P.mirrorZ(cal.getObjectByName('pistonBosses')));
    cal.getObjectByName('bridge').position.y += .003;
    cal = P.mirrorZ(cal);
  } else {
    // Both slide pins sit on the cylinder side of the rotor and end at the carrier.
    const boot = cal.getObjectByName('slideBoots');
    boot.geometry.scale(1,1,.68).translate(0,0,.0158);
  }
  // The floating rotor's bobbins occupy its inner edge. Place the front
  // friction lining on the outer track with clearance to their buttons.
  const centre = disc.userData.effectiveRadius + (front ? .006 : 0);
  P.placeOnCircle(cal,centre,front ? 2.29 : .90,disc.position.z);
  const carrier = front ? [[-.008,.016],[-.011,.036],[-.074,.095],[-.103,.069],[-.057,.029]]
    : [[0,0],[.104,0],[.04,.085],[-.015,.082]];
  const plate = P.plate(P.roundedHull(carrier.map(([x,y],i)=>[x,y,!front && i===0 ? .019 : .011])),
    .01,{material:M.darkSteel,holes:front ? [] : [{x:0,y:0,r:.0085}]});
  plate.position.z = disc.position.z+sign*.026;
  const brake = new THREE.Group().add(cal,plate);
  brake.position.copy(node.position);
  ctx[key+'CaliperLocal'] = cal.getObjectByName('banjo').position.clone()
    .applyQuaternion(cal.quaternion).add(cal.position).add(node.position);
  if (front) {
    const lead = V(-.06,.09,-.083).applyAxisAngle(V(0,0,1),-ctx.L.rake);
    brake.add(at(P.roundedBox(.018,.021,.022,.003,{material:M.blackPlastic}),-.014,.048,-.086),
      P.tube([[-.014,.055,-.086],lead.toArray()],.0025,{material:M.blackPlastic}));
  }
  const shoes = batch(cal.getObjectByName('pads'),cal.getObjectByName('padPlates'));
  shoes.position.copy(node.position).add(cal.position);
  shoes.quaternion.copy(cal.quaternion);
  part(key+'_brake_pads',label+' pads','brakes',shoes,[-sign*.46,.1,sign*.38],
    'Friction linings and steel backing plates.','Composite',.09,node.parent);
  part(key+'_caliper',label+' brake caliper','brakes',P.mergeByMaterial(brake),[-sign*.53,.13,sign*.48],
    front ? 'ByBre four-piston fixed caliper.' : 'Single-piston caliper with slide carrier.','Cast aluminium',.67,node.parent);
}

export function buildWheel(ctx,front) {
  const {b,C,L,part} = ctx, node = front ? b.rig.frontWheel : b.rig.rearWheel;
  const key = front ? 'front' : 'rear', label = front ? 'Front' : 'Rear', x = front ? .7 : -.7;
  const size = front ? '110/70-17' : '150/60-17', width = front ? 3 : 4;
  // Satin anodising. The photo sample includes studio highlights, so darken it.
  const rimMaterial = new THREE.MeshStandardMaterial({color:new THREE.Color(C.rims).multiplyScalar(.9),roughness:.4,metalness:.55});
  const wheel = P.spokeWheel({
    spokes:36,rimLocks:0,rimInch:17,rimWidth:width,tireSize:size,knobby:false,
    rimMaterial,hubMaterial:M.blackSteel,hubLength:front ? .136 : .210,flangeDia:.106,flangeSpacing:front ? .068 : .089,
    spokeRadius:.002185,spokeMaterial:M.blackSteel,nippleMaterial:M.steel,lacing:'cross2',
    // Keep the outside row of drills inside the troughs of the wave profile.
    disc:{diameter:front ? .320 : .230,pattern:front ? 'wave' : 'holes',floating:front,
      band:front ? .044 : undefined,thickness:front ? .0045 : .004,side:front ? 'left' : 'right'},
    sprocket:front ? null : {...chainSize,teeth:L.sprocketR,bore:.066,boltCircle:.041,material:M.blackSteel},
  });
  const {tire,rim,spokes,nipples,hub,valve,disc,sprocket} = Object.fromEntries(wheel.children.map(o=>[o.name,o]));
  const add = (id,name,obj,explode,desc,material,mass,group='wheels') =>
    part(key+'_'+id,label+' '+name,group,obj,explode,desc,material,mass,node);
  const profile = P.parseTireSize(size);
  tire.material = tyreRubber;
  tire.add(tread(profile),batch(...sidewallName(tire,profile)));
  add('tire','tyre',tire,[x*1.35,0,0],size+' street tread.','Rubber',front ? 3.6 : 4.9);
  const tube = new THREE.Mesh(new THREE.TorusGeometry(profile.radius-profile.height*.5,profile.height*.42,12,64),M.rubber);
  add('inner_tube','inner tube',tube,[x*1.16,.09,0],'Inflatable tube inside the casing.','Butyl rubber',.36);
  add('rim','rim',rim,[x,0,0],width.toFixed(2)+' × 17 bronze-grey rim.','Aluminium',1.4);
  valve.traverse(o => { if (o.isMesh) o.material = M.blackPlastic; });
  add('valve','valve',valve,[x,.14,0],'Valve stem through rim.','Brass',.015);
  add('spokes','spokes',batch(spokes,nipples),[x*.73,0,0],'36 cross-laced spokes with threaded nipples.','Steel',.64);
  // Bridge the stepped bearing boss to the back face of the rotor.
  const seat = Math.abs(disc.position.z)-disc.userData.thickness/2;
  const adapter = P.lathe([[.017,seat-.013],[.026,seat-.013],[.041,seat-.009],
    [.041,seat],[.017,seat]],{closed:true,axis:'z',material:hub.material});
  if (front) adapter.rotation.y = Math.PI;
  add('hub','hub',batch(hub,adapter),[x*.46,0,0],'Twin spoke flanges, rotor mount and axle bearings.','Aluminium',.97);
  const sign = front ? -1 : 1;
  add('abs_ring','speed sensor ring',at(toneRing(),0,0,disc.position.z+sign*.0033),[x*.62,.06,sign*.39],
    'Slotted ring passes the wheel speed pickup.','Steel',.062,'brakes');
  disc.getObjectByName('rotor').material = rotorSteel;
  if (front) {
    openCarrier(disc);
    disc.rotation.y = Math.PI;
  } else ctx.chain = drive(ctx,sprocket);
  add('disc','brake disc',disc,[x*.67,0,front ? -.3 : .3],
    (front ? '320 mm left wave' : '230 mm right')+' drilled disc.','Stainless steel',front ? 1.15 : .62,'brakes');
  caliper(ctx,front,node,disc,key,label);
}
