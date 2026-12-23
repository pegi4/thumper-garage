import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { V, at, batch } from './layout.js';

// Estimated 428 dimensional family. Use the same roller and pitch for both gears.
const chainSize = { pitch:.0127, roller:.00851, innerWidth:.00775 };
const tau = 2*Math.PI;
// Bright ground friction ring. The factory photos show it much lighter than plain bare steel renders.
const groundSteel = withFinish(new THREE.MeshStandardMaterial({color:0xd2d4d6,metalness:.55,roughness:.4}),'brushed');
// Dusty black road rubber, so the darker tread grooves can be read.
const roadRubber = withFinish(new THREE.MeshStandardMaterial({color:0x232324,metalness:0,roughness:.92}),'tyre');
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
      const half = .019*Math.sqrt(.04+4*t*(1-t));
      const n = pos.length/3, z = sign*width*.5*Math.sin(phi);
      pos.push(...polar(r,a-half*sign),z,...polar(r,a+half*sign),z);
      if (j) indices.push(n-2,n-1,n,n,n-1,n+1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x070709,roughness:1}));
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

function drive({b,L,part},gear) {
  const shaft = b.rig.frontSprocket = b.node('frontSprocket',b.root,L.countershaft.toArray());
  part('front_sprocket','Countershaft sprocket','drivetrain',
    P.sprocket({...chainSize,teeth:L.sprocketF,bore:.018}),[0,.05,-.36],
    '13-tooth gearbox output.','Steel',.12,shaft);
  const flange = P.plate(P.circlePoints(.049,48),.011,{holes:[{x:0,y:0,r:.012}],material:M.blackSteel});
  flange.position.z = .009;
  const studs = Array.from({length:6},(_,i) => {
    const bolt = at(P.bolt({d:.008,len:.019,head:'flange'}),...polar(.041,i*tau/6),-.0031);
    bolt.rotation.y = Math.PI;
    return bolt;
  });
  gear.add(batch(flange,...studs));
  part('rear_sprocket','Driven sprocket','drivetrain',gear,[-.5,0,-.34],
    '62 teeth on the left rear hub.','Steel',.85,b.rig.rearWheel);
  const chain = P.chain({...chainSize,frontCenter:[L.countershaft.x,L.countershaft.y],
    rearCenter:[L.rearAxle.x,L.rearAxle.y],frontTeeth:L.sprocketF,rearTeeth:L.sprocketR,side:L.countershaft.z});
  part('drive_chain','Final drive chain','drivetrain',chain,[-.23,-.1,-.51],
    'Roller chain modelled at an estimated 12.7 mm pitch.','Steel',1.45);
  return chain;
}

function caliper(ctx,front,node,disc,key,label) {
  const {part} = ctx, sign = front ? -1 : 1;
  let cal = P.caliper({...(front && {material:M.blackCastAlu,bracketMaterial:M.blackCastAlu}),pistons:front ? 2 : 1,padHeight:.029,discThickness:disc.userData.thickness});
  if (front) cal = P.mirrorZ(cal);
  P.placeOnCircle(cal,disc.userData.effectiveRadius,front ? 2.71 : 1.53,disc.position.z);
  const carrier = front ? [[-.015,.014],[-.016,.087],[-.103,.091],[-.122,.039]]
    : [[0,0],[.104,0],[.04,.085],[-.015,.082]];
  const plate = P.plate(P.roundedHull(carrier.map(([x,y])=>[x,y,.011])),.01,{material:front ? M.blackCastAlu : M.castAlu});
  plate.position.z = disc.position.z+sign*.026;
  const brake = new THREE.Group().add(cal,plate);
  brake.position.copy(node.position);
  if (front) {
    ctx.frontCaliperLocal = node.position.clone().add(cal.position).setZ(disc.position.z-.029);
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
    (front ? 'Twin' : 'Single')+' piston floating caliper with slide carrier.','Cast aluminium',.67,node.parent);
}

export function buildWheel(ctx,front) {
  const {b,C,L,part} = ctx, node = front ? b.rig.frontWheel : b.rig.rearWheel;
  const key = front ? 'front' : 'rear', label = front ? 'Front' : 'Rear', x = front ? .7 : -.7;
  const size = front ? '100/80-17' : '130/70-17', width = front ? 2.5 : 3.5;
  const rimMaterial = new THREE.MeshStandardMaterial({color:C.rims,roughness:.31,metalness:.65});
  const wheel = P.spokeWheel({
    spokes:36,rimLocks:0,rimInch:17,rimWidth:width,tireSize:size,knobby:false,
    rimMaterial,hubMaterial:M.blackSteel,hubLength:front ? .144 : .194,flangeDia:.103,flangeSpacing:.078,
    disc:{material:groundSteel,pattern:'wave',diameter:front ? .3 : .22,thickness:front ? .0045 : .004,side:front ? 'left' : 'right'},
    sprocket:front ? null : {...chainSize,teeth:L.sprocketR,bore:.066,boltCircle:.041,material:M.steel},
  });
  const {tire,rim,spokes,nipples,hub,valve,disc,sprocket} = Object.fromEntries(wheel.children.map(o=>[o.name,o]));
  const add = (id,name,obj,explode,desc,material,mass,group='wheels') =>
    part(key+'_'+id,label+' '+name,group,obj,explode,desc,material,mass,node);
  const profile = P.parseTireSize(size);
  tire.material = roadRubber;
  tire.add(tread(profile));
  add('tire','tyre',tire,[x*1.35,0,0],size+' street tread.','Rubber',front ? 3.6 : 4.9);
  const tube = new THREE.Mesh(new THREE.TorusGeometry(profile.radius-profile.height*.5,profile.height*.42,12,64),M.rubber);
  add('inner_tube','inner tube',tube,[x*1.16,.09,0],'Inflatable tube inside the casing.','Butyl rubber',.36);
  add('rim','rim',rim,[x,0,0],width.toFixed(2)+' × 17 black rim.','Aluminium',1.4);
  add('valve','valve',valve,[x,.14,0],'Valve stem through rim.','Brass',.015);
  add('spokes','spokes',batch(spokes,nipples),[x*.73,0,0],'36 cross-laced spokes with threaded nipples.','Steel',.64);
  // Bridge the stepped bearing boss to the back face of the rotor.
  const seat = Math.abs(disc.position.z)-disc.userData.thickness/2;
  const adapter = P.lathe([[.017,seat-.013],[.026,seat-.013],[.041,seat-.009],
    [.041,seat],[.017,seat]],{closed:true,axis:'z',material:hub.material});
  if (front) adapter.rotation.y = Math.PI;
  add('hub','hub',batch(hub,adapter),[x*.46,0,0],'Twin spoke flanges, rotor mount and axle bearings.','Aluminium',.97);
  if (front) {
    disc.rotation.y = Math.PI;
    add('abs_ring','speed sensor ring',at(toneRing(),0,0,disc.position.z-.0031),[.48,.06,-.39],
      'Slotted ring passes the front ABS pickup.','Steel',.062,'brakes');
  } else ctx.chain = drive(ctx,sprocket);
  add('disc','brake disc',disc,[x*.67,0,front ? -.3 : .3],
    (front ? '300 mm left' : '220 mm right')+' drilled disc.','Stainless steel',front ? 1.15 : .62,'brakes');
  caliper(ctx,front,node,disc,key,label);
}
