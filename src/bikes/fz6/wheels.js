import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V, at, batch } from './layout.js';

// 530 sealed chain on the left of the hub.
export const pitch = .015875;
const chainSize = { pitch, roller:.01016, innerWidth:.009525 };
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
    P.sprocket({...chainSize,teeth:L.sprocketF,bore:.020,thickness:.0085}),[0,.05,-.36],
    '16-tooth gearbox output.','Steel',.12,shaft);
  const flange = P.plate(P.circlePoints(.049,48),.011,{holes:[{x:0,y:0,r:.012}],material:M.blackSteel});
  flange.position.z = .009;
  const studs = Array.from({length:6},(_,i) => {
    const bolt = at(P.bolt({d:.008,len:.019,head:'flange'}),...polar(.041,i*tau/6),-.0042);
    bolt.rotation.y = Math.PI;
    return bolt;
  });
  gear.add(batch(flange,...studs));
  part('rear_sprocket','Driven sprocket','drivetrain',gear,[-.5,0,-.34],
    '46 teeth on the left rear hub.','Steel',.85,b.rig.rearWheel);
  const chain = P.chain({...chainSize,frontCenter:[L.countershaft.x,L.countershaft.y],
    rearCenter:[L.rearAxle.x,L.rearAxle.y],frontTeeth:L.sprocketF,rearTeeth:L.sprocketR,side:L.countershaft.z});
  part('drive_chain','Final drive chain','drivetrain',chain,[-.23,-.1,-.51],
    '118 links, 530 sealed, 15.875 mm pitch.','Steel',1.45);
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

function brakes(ctx,front,node,sign) {
  const { part } = ctx;
  const key = front ? sign<0 ? 'front_left' : 'front_right' : 'rear';
  const label = front ? sign<0 ? 'Left front' : 'Right front' : 'Rear';
  const z = sign*(front ? .068 : .096);
  const disc = P.brakeDisc({diameter:front ? .298 : .245,thickness:.005,
    carrierBolts:5,boltCircle:front ? .056 : .055,bore:.084,
    floating:front,bobbins:10,band:front ? .040 : .034});
  if (front) {
    // Black spider with five open windows, as in the press photos.
    const carrier = disc.getObjectByName('carrier'), edge = [];
    for (let i=0;i<96;i++) {
      const a = i*tau/96;
      edge.push({x:(.103+.010*Math.max(0,Math.cos(a*5))**8)*Math.cos(a),y:(.103+.010*Math.max(0,Math.cos(a*5))**8)*Math.sin(a)});
    }
    const holes = [{x:0,y:0,r:.042,n:40}];
    for (let i=0;i<5;i++) {
      const arc = (r,span) => Array.from({length:9},(_,k)=>polar(r,i*tau/5+(k/8-.5)*span));
      holes.push(P.filletPolygon([...arc(.091,.92),...arc(.067,.70).reverse()],.004,2),
        {x:.056*Math.cos((i+.5)*tau/5),y:.056*Math.sin((i+.5)*tau/5),r:.0042,n:10});
    }
    carrier.geometry = P.plateGeometry(edge.map(p=>[p.x,p.y]),.0065,{holes,bevel:.0006});
  }
  disc.position.z = z;
  if (sign<0) disc.rotation.y = Math.PI;
  part(key+'_disc',label+' brake disc','brakes',disc,[front ? .49 : -.49,0,sign*.31],
    (front ? '298 mm floating' : '245 mm drilled')+' rotor, 5 mm thick, five mounting bolts.',
    'Stainless steel',front ? 1.18 : .86,node);

  let cal = P.caliper({pistons:front ? 2 : 1,pistonDia:front ? .028 : .0381,
    type:front ? 'fixed' : 'floating',material:M.blackSteel,bracketMaterial:M.darkSteel,
    padLength:front ? .067 : .049,padHeight:.026,discThickness:.005});
  if (front) {
    cal.add(P.mirrorZ(cal.getObjectByName('pistonBosses')));
    if (sign<0) cal = P.mirrorZ(cal);
  } else {
    cal.getObjectByName('slideBoots').geometry.scale(1,1,.69).translate(0,0,.015);
  }
  // Arch over the rim of the rotor, including the sliding rear caliper.
  cal.getObjectByName('bridge').position.y += .004;
  P.placeOnCircle(cal,front ? .134 : .106,front ? 2.26 : 1.08,z);
  const lugs = front ? [[-.046,.025],[-.046,.105],[-.098,.089],[-.084,.060]]
    : [[0,0],[.118,0],[.061,.080],[.014,.085]];
  const holes = (front ? lugs.slice(0,2) : [[0,0]]).map(([x,y])=>({x,y,r:front ? .005 : .0135,n:32}));
  const plate = P.plate(P.roundedHull(lugs.map(([x,y])=>[x,y,front ? .011 : .019])),
    .011,{material:M.castAlu,holes});
  plate.position.z = z+sign*(front ? .031 : .018);
  const brake = new THREE.Group().add(cal,plate);
  if (front) for (const {x,y} of holes) {
    const bolt = at(P.bolt({d:.010,len:.027,head:'flange'}),x,y,sign*.121);
    if (sign<0) bolt.rotation.y = Math.PI;
    brake.add(bolt);
  }
  brake.position.copy(node.position);
  const fitting = cal.getObjectByName('banjo').position.clone()
    .applyQuaternion(cal.quaternion).add(cal.position).add(node.position);
  ctx[front ? sign<0 ? 'frontLeftCaliperLocal' : 'frontRightCaliperLocal' : 'rearCaliperLocal'] = fitting;
  const pads = batch(cal.getObjectByName('pads'),cal.getObjectByName('padPlates'));
  pads.position.copy(node.position).add(cal.position);
  pads.quaternion.copy(cal.quaternion);
  part(key+'_brake_pads',label+' pads','brakes',pads,[front ? .47 : -.47,.13,sign*.4],
    'Friction linings bonded to steel backing plates.','Composite',.10,node.parent);
  part(key+'_caliper',label+' caliper','brakes',P.mergeByMaterial(brake),[front ? .53 : -.53,.12,sign*.51],
    front ? 'Four opposed pistons on an axial mount.' : 'Single 38.1 mm piston and sliding carrier.',
    'Cast aluminium',.74,node.parent);
}

// Cast wheel with stepped bead seats and five tapered arms. The hub, spokes
// and rim are a single service part. Disc offset and bolt circles estimated.
function casting(front,width,material) {
  const w = width/2, R = .2159;
  const half = [[.198,0],[.199,w*.51],[.207,w*.69],[.208,w],[.212,w+.005],
    [.2285,w+.005],[.2295,w+.001],[R,w],[R,w*.63],[.205,w*.48],[.204,0]];
  const rim = P.lathe([...half,...half.slice(1,-1).reverse().map(([r,z])=>[r,-z])].reverse(),
    {axis:'z',closed:true,material,segments:96});
  const l = front ? -.06475 : -.098, r = front ? .06475 : .0935;
  const hub = P.lathe([[.010,l],[.063,l],[.065,l+.004],[.065,l+.012],[.051,l+.022],
    [.041,0],[.051,r-.022],[.065,r-.012],[.065,r-.004],[.063,r],[.010,r]],
    {axis:'z',closed:true,material});
  const arms = [];
  for (let i=0;i<5;i++) {
    const arm = P.plate(P.filletPolygon([[.029,-.028],[.069,-.014],[.178,-.011],[.204,-.025],
      [.204,.024],[.178,.012],[.071,.015],[.029,.028]],.006),front ? .041 : .064,
      {material,bevel:.004,bevelSegments:2});
    const p = arm.geometry.attributes.position;
    for (let j=0;j<p.count;j++) {
      const t = (p.getX(j)-.03)/.174;
      p.setZ(j,p.getZ(j)*(1-.41*t+.08*Math.cos(t*tau)));
    }
    arm.geometry.computeVertexNormals();
    arm.rotation.z = tau*i/5;
    arms.push(arm);
  }
  return batch(rim,hub,...arms);
}

export function buildWheel(ctx,front) {
  const { b,L,C,part } = ctx, node = front ? b.rig.frontWheel : b.rig.rearWheel;
  const key = front ? 'front' : 'rear', label = front ? 'Front' : 'Rear', x = front ? .7 : -.7;
  const size = front ? '120/70-17' : '180/55-17', width = front ? 3.5 : 5.5;
  const material = new THREE.MeshStandardMaterial({color:C.rims,roughness:.36,metalness:.61});
  const tire = P.tire({size,rimWidth:width*.0254,knobby:false});
  tire.add(tread(P.parseTireSize(size)));
  part(key+'_tire',label+' tyre','wheels',tire,[x*1.35,0,0],
    size.replace('-',' ZR')+' tubeless radial.','Rubber',front ? 4.3 : 6.2,node);
  part(key+'_rim',label+' cast wheel','wheels',casting(front,width*.0254,material),[x,0,0],
    '17 × MT'+width.toFixed(2)+' one-piece five-spoke wheel.','Cast aluminium',front ? 3.85 : 5.1,node);
  const valve = batch(P.tube([[0,.176,0],[0,.203,0]],.0048,{material:M.rubber}),
    P.tube([[0,.171,0],[0,.179,0]],.0054,{material:M.blackPlastic}));
  valve.rotation.z = Math.PI/10;
  part(key+'_valve',label+' valve','wheels',valve,[x,.14,0],
    'Capped tubeless valve in the rim well.','Brass and rubber',.016,node);
  if (front) brakes(ctx,true,node,-1);
  else {
    const gear = P.sprocket({...chainSize,teeth:L.sprocketR,bore:.066,boltCircle:.041,
      thickness:.0085,material:M.steel});
    gear.position.z = L.chainZ;
    ctx.chain = drive(ctx,gear);
  }
  brakes(ctx,front,node,1);
}
