import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V, at, batch } from './layout.js';

// 525 sealed chain (pitch and width estimated) on the left of the hub.
export const pitch = .015875;
// Ground rotor faces read almost white in the press photos.
const rotorSteel = M.discSteel.clone();
rotorSteel.color.set(0xdcdedf);
rotorSteel.metalness = .55;
rotorSteel.roughness = .36;
const chainSize = { pitch, roller:.01016, innerWidth:.00794 };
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
      const half = .017*Math.sqrt(.04+4*t*(1-t));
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
    P.sprocket({...chainSize,teeth:L.sprocketF,bore:.020,thickness:.0072}),[0,.05,-.36],
    '17-tooth gearbox output.','Steel',.12,shaft);
  const flange = P.plate(P.circlePoints(.049,48),.011,{holes:[{x:0,y:0,r:.012}],material:M.blackSteel});
  flange.position.z = .009;
  const studs = Array.from({length:6},(_,i) => {
    const bolt = at(P.bolt({d:.008,len:.019,head:'flange'}),...polar(.041,i*tau/6),-.0042);
    bolt.rotation.y = Math.PI;
    return bolt;
  });
  gear.add(batch(flange,...studs));
  part('rear_sprocket','Driven sprocket','drivetrain',gear,[-.5,0,-.34],
    '44 teeth on the left rear hub.','Steel',.85,b.rig.rearWheel);
  const chain = P.chain({...chainSize,frontCenter:[L.countershaft.x,L.countershaft.y],
    rearCenter:[L.rearAxle.x,L.rearAxle.y],frontTeeth:L.sprocketF,rearTeeth:L.sprocketR,side:L.countershaft.z});
  part('drive_chain','Final drive chain','drivetrain',chain,[-.23,-.1,-.51],
    '122 links, estimated 525 O-ring chain.','Steel',1.45);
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

// Five inboard tabs like the 2020 wheel, with a clear view of the split
// spokes through the centre. Carrier diameter and drilling are estimates.
function rotor(front) {
  const radius = front ? .160 : .1325, thickness = front ? .0045 : .005;
  const innerRadius = radius-(front ? .036 : .033);
  const seat = innerRadius-.011;
  const holes = [], edge = [], fasteners = [];
  for (let i=0;i<5;i++) {
    const a=i*tau/5;
    holes.push({x:seat*Math.cos(a),y:seat*Math.sin(a),r:.005,n:12});
    for (let j=-12;j<12;j++) {
      const t=Math.min(1,Math.abs(j)/3.3);
      edge.push(polar(innerRadius-.023*(1-t*t*(3-2*t)),a+j*tau/120));
    }
    const washer=at(P.lathe([[.004,-.003],[.009,-.003],[.009,.003],[.004,.003]],
      {material:front ? M.stainless : M.darkSteel,axis:'z',segments:16,closed:true}),...polar(seat,a));
    const bolt=at(P.bolt({d:.008,len:.014,head:'allen'}),...polar(seat,a),.003);
    fasteners.push(washer,bolt);
  }
  for (let i=0;i<24;i++) for (const k of [0,1]) {
    const [x,y]=polar(radius-.009-k*.014,(i+k*.37)*tau/24);
    holes.push({x,y,r:.0034,n:8});
  }
  const rotor=batch(P.plate(P.circlePoints(radius,120),thickness,
    {holes:[edge,...holes],bevel:0,material:rotorSteel}),...fasteners);
  rotor.userData={radius,thickness,innerRadius,effectiveRadius:(radius+innerRadius)/2};
  return rotor;
}

// Caliper name in white strokes, reading up on the right and down on the left
// as in P90373138 / 39. The letters stand on the outermost face below them.
function lettering(brake,sign) {
  const o=[[.52,.3],[.44,.54],[.26,.6],[.08,.54],[0,.3],[.08,.06],[.26,0],[.44,.06],[.52,.3]];
  const b=[[[0,1],[0,0]],o];
  const glyphs=[[b,.76],[[[[0,.6],[0,0]],[[0,.32],[.1,.54],[.32,.6]]],.5],
    [[[[.02,.3],[.5,.3],[.44,.54],[.26,.6],[.08,.54],[0,.3],[.08,.06],[.26,0],[.48,.08]]],.74],
    [[[[0,.6],[0,0]],[[0,.4],[.12,.58],[.3,.54],[.34,.36],[.34,0]],[[.34,.4],[.46,.58],[.64,.54],[.68,.36],[.68,0]]],.92],
    [b,.76],[[o],.52]];
  const a=2.50, h=.0135, mid=V(.143*Math.cos(a),.143*Math.sin(a));
  const up=V(Math.cos(a),Math.sin(a)), along=V(-up.y,up.x).multiplyScalar(-sign);
  const total=glyphs.reduce((sum,[,w])=>sum+w,0);
  brake.updateMatrixWorld(true);
  const ray=new THREE.Raycaster();
  let face=0;
  for (let i=-4;i<=4;i++) for (const u of [-.006,0,.006]) {
    ray.set(mid.clone().addScaledVector(along,i*.006).addScaledVector(up,u).setZ(sign*.3),V(0,0,-sign));
    const hit=ray.intersectObject(brake,true)[0];
    if (hit) face=Math.max(face,Math.abs(hit.point.z));
  }
  const paint=new THREE.MeshStandardMaterial({color:0xe8e8e6,roughness:.5}), g=new THREE.Group();
  let x=-total/2;
  for (const [strokes,w] of glyphs) {
    for (const s of strokes) g.add(P.tube(s.map(([u,v])=>mid.clone().addScaledVector(along,(x+u)*h)
      .addScaledVector(up,(v-.42)*h).setZ(sign*(face+.0003))),.0009,{material:paint,segments:s.length===2?1:(s.length-1)*2,radial:6}));
    x+=w;
  }
  return g;
}

function brakes(ctx,front,node,sign) {
  const { part } = ctx;
  const key = front ? sign<0 ? 'front_left' : 'front_right' : 'rear';
  const label = front ? sign<0 ? 'Left front' : 'Right front' : 'Rear';
  const z = sign*(front ? .068 : .096);
  const disc = rotor(front);
  disc.position.z = z;
  if (sign<0) disc.rotation.x = Math.PI;
  part(key+'_disc',label+' brake disc','brakes',disc,[front ? .49 : -.49,0,sign*.31],
    (front ? '320 × 4.5 mm floating' : '265 × 5 mm drilled')+' rotor, five mounting bolts.',
    'Stainless steel',front ? 1.18 : .86,node);

  let cal = P.caliper({pistons:front ? 2 : 1,pistonDia:front ? .028 : .0381,
    type:front ? 'fixed' : 'floating',material:M.blackSteel,bracketMaterial:M.darkSteel,
    padLength:front ? .073 : .049,padHeight:.026,discThickness:front ? .0045 : .005});
  if (front) {
    cal.add(P.mirrorZ(cal.getObjectByName('pistonBosses')));
    if (sign<0) cal = P.mirrorZ(cal);
  } else {
    cal.getObjectByName('slideBoots').geometry.scale(1,1,.69).translate(0,0,.015);
  }
  // Arch over the rim of the rotor, including the sliding rear caliper.
  cal.getObjectByName('bridge').position.y += .004;
  P.placeOnCircle(cal,front ? .143 : .115,front ? 2.50 : 1.08,z);
  const brake = new THREE.Group().add(cal);
  if (front) {
    // Radial bolts flank the pads. Separate webs extend to the axle carrier.
    const along = V(Math.cos(2.50),Math.sin(2.50));
    for (const k of [-1,1]) {
      const centre = V(-along.y,along.x).multiplyScalar(k*.049).addScaledVector(along,.142);
      centre.z = sign*.095;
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
      .011,{material:M.darkSteel,holes:[{x:0,y:0,r:.0125}]}),0,0,.114));
  }
  if (front) brake.add(lettering(brake,sign));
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
    front ? 'Radial mount with four opposed pistons.' : 'Single piston and sliding carrier.',
    'Cast aluminium',.74,node.parent);
}

// Cast wheel with stepped bead seats and five split arms. The hub, spokes
// and rim are a single service part. Disc offset and bolt circles estimated.
function casting(front,width,material) {
  const w = width/2, R = .2159;
  const half = [[.198,0],[.199,w*.51],[.207,w*.69],[.208,w],[.212,w+.005],
    [.224,w+.005],[.225,w+.001],[R,w],[R,w*.63],[.205,w*.48],[.204,0]];
  const rim = P.lathe([...half,...half.slice(1,-1).reverse().map(([r,z])=>[r,-z])],
    {axis:'z',closed:true,material,segments:96});
  const l = front ? -.06475 : -.098, r = front ? .06475 : .0935;
  const bore = front ? .01 : .012;
  const hub = P.lathe([[bore,l],[.063,l],[.065,l+.004],[.065,l+.012],[.051,l+.022],
    [.041,0],[.051,r-.022],[.065,r-.012],[.065,r-.004],[.063,r],[bore,r]],
    {axis:'z',closed:true,material});
  // P90373138: alternating wide and narrow spaces at the bead,
  // ten blade tips merging in pairs at the five rotor bosses.
  const arms = [];
  for (let i=0;i<5;i++) {
    const arm = P.plate(P.filletPolygon([[.032,-.023],[.091,-.016],[.19,-.057],
      [.197,-.074],[.204,-.038],[.193,-.045],[.111,0],[.193,.045],
      [.204,.038],[.197,.074],[.19,.057],[.091,.016],[.032,.023]],.005),
      front ? .046 : .075,{material,bevel:.0025,bevelSegments:1});
    const p = arm.geometry.attributes.position;
    for (let j=0;j<p.count;j++) {
      const t = Math.min(1,Math.hypot(p.getX(j),p.getY(j))/.2);
      p.setZ(j,p.getZ(j)*(1.08-.63*t));
    }
    arm.geometry.computeVertexNormals();
    arm.rotation.z = tau*i/5;
    const seat = front ? .113 : .0885;
    const support = at(P.tube([[0,0,front ? -.06575 : 0],[0,0,front ? .06575 : .0935]],
      .012,{material,radial:16,hollow:.008}),...polar(seat,arm.rotation.z));
    arms.push(arm,support);
  }
  return batch(rim,hub,...arms);
}

// Estimated window counts. The sensor is on the unsprung carrier.
function encoder({part},node,front) {
  const count = 48, z = front ? -.06545 : .0942;
  const slots = Array.from({length:count},(_,i)=>{
    const a = i*tau/count;
    return [.065,.074].flatMap((r,k)=>[1,-1].map(s=>polar(r,a+s*(k?-1:1)*.034)));
  });
  const wheel = at(P.plate(P.circlePoints(.0755,96),.0014,
    {holes:[{x:0,y:0,r:.047},...slots],bevel:0,material:M.darkSteel}),0,0,z);
  const name = front ? 'Front' : 'Rear', key = front ? 'front' : 'rear';
  const sign = Math.sign(z);
  part(key+'_abs_ring',name+' ABS ring','brakes',wheel,[0,.08,sign*.49],
    'Slotted wheel speed encoder.','Steel',.084,node);
  const probe = at(P.roundedBox(.018,.021,.022,.004,{material:M.blackPlastic}),
    node.position.x-.033,node.position.y+.061,z+sign*.014);
  if (!front) {
    probe.position.x+=.066;
    probe.scale.set(.55,.55,1);
  } else {
    probe.add(P.tube([[0,0,-.013],[.032,-.021,-.021]],.006,{material:M.blackSteel}));
  }
  part(key+'_abs_sensor',name+' wheel sensor','brakes',probe,[0,.16,sign*.5],
    'Stationary pickup beside the encoder.','Polymer and electronics',.025,node.parent);
}

export function buildWheel(ctx,front) {
  const { b,L,C,part } = ctx, node = front ? b.rig.frontWheel : b.rig.rearWheel;
  const key = front ? 'front' : 'rear', label = front ? 'Front' : 'Rear', x = front ? .7 : -.7;
  const size = front ? '120/70-17' : '180/55-17', width = front ? 3.5 : 5.5;
  // Silver lacquer is brighter than its swatch in half shade; black stays black.
  const finish = new THREE.Color(C.rims ?? 0xb9baba);
  if (finish.g>.2) finish.lerp(new THREE.Color(0xffffff),.4);
  const material = new THREE.MeshStandardMaterial({color:finish,roughness:.4,metalness:.38});
  const tire = P.tire({size,rimWidth:width*.0254,knobby:false});
  tire.add(tread(P.parseTireSize(size)));
  part(key+'_tire',label+' tyre','wheels',tire,[x*1.35,0,0],
    size.replace('-',' ZR')+' tubeless radial.','Rubber',front ? 4.3 : 6.2,node);
  part(key+'_rim',label+' cast wheel','wheels',casting(front,width*.0254,material),[x,0,0],
    '17 × MT'+width.toFixed(2)+' one-piece split-spoke wheel.','Cast aluminium',front ? 3.85 : 5.1,node);
  const valve = batch(P.tube([[0,.176,0],[0,.203,0]],.0048,{material:M.rubber}),
    P.tube([[0,.171,0],[0,.179,0]],.0054,{material:M.blackPlastic}));
  valve.rotation.z = front ? -1.38 : -.21;
  part(key+'_valve',label+' valve','wheels',valve,[x,.14,0],
    'Capped tubeless valve in the rim well.','Brass and rubber',.016,node);
  if (front) brakes(ctx,true,node,-1);
  else {
    const gear = P.sprocket({...chainSize,teeth:L.sprocketR,bore:.066,boltCircle:.041,
      thickness:.0072,material:M.darkSteel});
    gear.position.z = L.chainZ;
    ctx.chain = drive(ctx,gear);
  }
  brakes(ctx,front,node,1);
  encoder(ctx,node,front);
}
