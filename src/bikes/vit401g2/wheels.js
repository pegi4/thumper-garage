import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V, at, batch } from './layout.js';

// 520 chain on the left of the hub.
export const pitch = .015875;
const chainSize = { pitch, roller:.01016, innerWidth:.00635 };
const tau = 2*Math.PI;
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
      const half = .012*Math.sqrt(.04+4*t*(1-t));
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


function drive({b,L,part},gear) {
  const shaft = b.rig.frontSprocket = b.node('frontSprocket',b.root,L.countershaft.toArray());
  part('front_sprocket','Countershaft sprocket','drivetrain',
    P.sprocket({...chainSize,teeth:L.sprocketF,bore:.020,thickness:.006}),[0,.05,-.36],
    '14-tooth gearbox output.','Steel',.12,shaft);
  const flange = P.plate(P.circlePoints(.049,48),.011,{holes:[{x:0,y:0,r:.012}],material:M.blackSteel});
  flange.position.z = .009;
  const studs = Array.from({length:6},(_,i) => {
    const bolt = at(P.bolt({d:.008,len:.019,head:'flange'}),...polar(.041,i*tau/6),-.0042);
    bolt.rotation.y = Math.PI;
    return bolt;
  });
  gear.add(batch(flange,...studs));
  part('rear_sprocket','Driven sprocket','drivetrain',gear,[-.5,0,-.34],
    '43 teeth on the left rear hub.','Steel',.85,b.rig.rearWheel);
  const chain = P.chain({...chainSize,frontCenter:[L.countershaft.x,L.countershaft.y],
    rearCenter:[L.rearAxle.x,L.rearAxle.y],frontTeeth:L.sprocketF,rearTeeth:L.sprocketR,side:L.countershaft.z});
  part('drive_chain','Final drive chain','drivetrain',chain,[-.23,-.1,-.51],
    '118 links, DID 520 chain.','Steel',1.45);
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

// MY24 PC 24a6160910/1010 shows six front and five rear M8x25
// rotor fasteners. The drilling patterns and bolt circle radii are estimated.
function rotor(front) {
  const radius=front ? .160 : .120, thickness=front ? .0045 : .005, holes=[], bolts=[];
  const mounts=front ? 6 : 5;
  for (let i=0;i<mounts;i++) {
    const a=tau*i/mounts, [x,y]=polar(.047,a);
    holes.push({x,y,r:.0042,n:10});
    const window=[];
    for (const r of [radius-.038,.058]) for (let j=-5;j<=5;j++) {
      window.push(polar(r,a+tau/(2*mounts)+j*(r===.058?-.054:.076)*6/mounts));
    }
    holes.push(P.filletPolygon(window,.004,2));
    bolts.push(at(P.bolt({d:.008,len:.025,head:'flange'}),x,y,thickness/2));
    for (let j=0;j<4;j++) for (let k=0;k<2;k++) {
      const [x,y]=polar(radius-.009-k*.014,a+j*tau/(4*mounts)+k*.082);
      holes.push({x,y,r:.0033,n:8});
    }
  }
  const disc=batch(P.plate(P.circlePoints(radius,120),thickness,
    {holes:[{x:0,y:0,r:.035},...holes],bevel:0,material:M.discSteel}),...bolts);
  disc.userData={radius,thickness,mounts,effectiveRadius:radius-.016};
  return disc;
}

function brakes(ctx,front,node) {
  const { part } = ctx;
  const key = front ? 'front_right' : 'rear';
  const label = front ? 'Right front' : 'Rear';
  const z = front ? .055 : .084;
  const disc = rotor(front);
  disc.position.z = z;

  part(key+'_disc',label+' brake disc','brakes',disc,[front ? .49 : -.49,0,.31],
    (front ? '320 × 4.5 mm drilled rotor, six bolts.' : '240 × 5 mm drilled rotor, five bolts.'),
    'Stainless steel',front ? 1.18 : .86,node);

  const cal = P.caliper({pistons:front ? 2 : 1,pistonDia:front ? .028 : .0381,
    type:front ? 'fixed' : 'floating',material:M.blackSteel,bracketMaterial:M.darkSteel,
    padLength:front ? .073 : .049,padHeight:.026,discThickness:front ? .0045 : .005});
  if (front) {
    cal.add(P.mirrorZ(cal.getObjectByName('pistonBosses')));
  } else {
    cal.getObjectByName('slideBoots').geometry.scale(1,1,.69).translate(0,0,.015);
  }
  // Arch over the rim of the rotor, including the sliding rear caliper.
  cal.getObjectByName('bridge').position.y += .004;
  P.placeOnCircle(cal,front ? .143 : .104,front ? 2.25 : 1.08,z);
  const brake = new THREE.Group().add(cal);
  if (front) {
    // Radial bolts flank the pads. Separate webs extend to the axle carrier.
    const along = V(Math.cos(2.25),Math.sin(2.25));
    for (const k of [-1,1]) {
      const centre = V(-along.y,along.x).multiplyScalar(k*.049).addScaledVector(along,.142);
      centre.z = .085;
      const foot = centre.clone().addScaledVector(along,-.044);
      const bolt = P.bolt({d:.01,len:.053,head:'flange'});
      bolt.position.copy(centre).addScaledVector(along,.022);
      bolt.quaternion.setFromUnitVectors(V(0,0,1),along);
      brake.add(bolt,P.tube([foot.toArray(),centre.clone().addScaledVector(along,.021).toArray()],
        .011,{material:M.blackSteel}),P.rectTube([[0,k<0 ? .045 : .003,centre.z],
          foot.toArray()],.017,.018,{material:M.blackSteel,cornerRadius:.004}));
    }
  } else {
    brake.add(at(P.plate(P.roundedHull([[0,0,.019],[.118,0,.018],[.061,.080,.019],[.014,.085,.017]]),
      .011,{material:M.darkSteel,holes:[{x:0,y:0,r:.0125}]}),0,0,.104));
  }
  brake.position.copy(node.position);
  const fitting = cal.getObjectByName('banjo').position.clone()
    .applyQuaternion(cal.quaternion).add(cal.position).add(node.position);
  ctx[front ? 'frontRightCaliperLocal' : 'rearCaliperLocal'] = fitting;
  const pads = batch(cal.getObjectByName('pads'),cal.getObjectByName('padPlates'));
  pads.position.copy(node.position).add(cal.position);
  pads.quaternion.copy(cal.quaternion);
  part(key+'_brake_pads',label+' pads','brakes',pads,[front ? .47 : -.47,.13,.4],
    'Friction linings bonded to steel backing plates.','Composite',.10,node.parent);
  part(key+'_caliper',label+' caliper','brakes',P.mergeByMaterial(brake),[front ? .53 : -.53,.12,.51],
    front ? 'Radial mount with four opposed pistons.' : 'Single piston and sliding carrier.',
    'Cast aluminium',.74,node.parent);
}

// Cast wheel with stepped bead seats and six blades. The hub, spokes
// and rim are a single service part. Disc offset and bolt circles estimated.
function casting(front,width,material) {
  const w = width/2, R = .2159;
  const half = [[.198,0],[.199,w*.51],[.207,w*.69],[.208,w],[.212,w+.005],
    [.224,w+.005],[.225,w+.001],[R,w],[R,w*.63],[.205,w*.48],[.204,0]];
  const rim = P.lathe([...half,...half.slice(1,-1).reverse().map(([r,z])=>[r,-z])],
    {axis:'z',closed:true,material,segments:96});
  const l = front ? -.05275 : -.087, r = front ? .05275 : .0815;
  const bore = front ? .015 : .0085;
  const hub = P.lathe([[bore,l],[.063,l],[.065,l+.004],[.065,l+.012],[.051,l+.022],
    [.041,0],[.051,r-.022],[.065,r-.012],[.065,r-.004],[.063,r],[bore,r]],
    {axis:'z',closed:true,material});
  const arms=[];
  for (let i=0;i<6;i++) {
    const blade=P.plate(P.filletPolygon([[.030,-.030],[.074,-.014],[.174,-.011],
      [.204,-.025],[.204,.025],[.174,.011],[.074,.014],[.030,.030]],.007),
      front ? .028 : .077,{material,bevel:.002,bevelSegments:1});
    const p=blade.geometry.attributes.position;
    for (let j=0;j<p.count;j++) p.setZ(j,p.getZ(j)*(1.12-3.1*p.getX(j)));
    blade.geometry.computeVertexNormals();
    blade.rotation.z=tau*i/6;
    arms.push(blade);
  }
  return batch(rim,hub,...arms);
}

// Estimated window counts. The sensor is on the unsprung carrier.
function encoder({part},node,front) {
  const count = 36, z = front ? .0582 : .0875;
  const slots = Array.from({length:count},(_,i)=>{
    const a = i*tau/count;
    return [.027,.033].flatMap((r,k)=>[1,-1].map(s=>polar(r,a+s*(k?-1:1)*.034)));
  });
  const screws=[];
  for(let i=0;i<5;i++) {
    const [x,y]=polar(.0215,tau*i/5);
    slots.push({x,y,r:.0026,n:8});
    screws.push(at(P.bolt({d:.005,len:.012,head:'allen'}),x,y,.0007));
  }
  const wheel = at(batch(P.plate(P.circlePoints(.0345,96),.0014,
    {holes:[{x:0,y:0,r:.017},...slots],bevel:0,material:M.darkSteel}),...screws),0,0,z);
  const name = front ? 'Front' : 'Rear', key = front ? 'front' : 'rear';
  part(key+'_abs_ring',name+' ABS ring','brakes',wheel,[0,.08,.49],
    'Slotted wheel speed encoder.','Steel',.084,node);
  const probe = at(P.roundedBox(.018,.021,.022,.004,{material:M.blackPlastic}),
    node.position.x-.021,node.position.y+.021,z+.019);
  if (!front) {
    probe.position.x+=.042;
    probe.scale.set(.55,.55,1);
  } else {
    probe.add(P.tube([[0,0,.001],[.022,-.021,.016]],.006,{material:M.blackSteel}));
  }
  part(key+'_abs_sensor',name+' wheel sensor','brakes',probe,[0,.16,.5],
    'Stationary pickup beside the encoder.','Polymer and electronics',.025,node.parent);
}

export function buildWheel(ctx,front) {
  const { b,L,C,part } = ctx, node = front ? b.rig.frontWheel : b.rig.rearWheel;
  const key = front ? 'front' : 'rear', label = front ? 'Front' : 'Rear', x = front ? .7 : -.7;
  const size = front ? '110/70-17' : '150/60-17', width = front ? 3 : 4;
  const material = new THREE.MeshStandardMaterial({color:C.rims ?? 0x171719,roughness:.36,metalness:.61});
  const tire = P.tire({size,rimWidth:width*.0254,knobby:false});
  tire.add(tread(P.parseTireSize(size)));
  part(key+'_tire',label+' tyre','wheels',tire,[x*1.35,0,0],
    size.replace('-',' ZR')+' Michelin Power 6 tubeless radial.','Rubber',front ? 4.3 : 6.2,node);
  part(key+'_rim',label+' cast wheel','wheels',casting(front,width*.0254,material),[x,0,0],
    '17 × MT'+width.toFixed(2)+' one-piece six-spoke wheel.','Cast aluminium',front ? 3.85 : 5.1,node);
  const valve = batch(P.tube([[0,.176,0],[0,.203,0]],.0048,{material:M.rubber}),
    P.tube([[0,.171,0],[0,.179,0]],.0054,{material:M.blackPlastic}));
  valve.rotation.z = front ? -1.38 : -.21;
  part(key+'_valve',label+' valve','wheels',valve,[x,.14,0],
    'Capped tubeless valve in the rim well.','Brass and rubber',.016,node);
  if (!front) {
    const gear = P.sprocket({...chainSize,teeth:L.sprocketR,bore:.066,boltCircle:.041,
      thickness:.006,material:M.steel});
    gear.position.z = L.chainZ;
    ctx.chain = drive(ctx,gear);
  }
  brakes(ctx,front,node);
  encoder(ctx,node,front);
}
