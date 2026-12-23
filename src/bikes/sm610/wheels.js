import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { axleSliders, splitFinish } from './reference.js';
import { at, batch } from './layout.js';

// Curved, staggered sipes following the crown profile of the road carcass.
function tread(size) {
  const { radius, width, height } = P.parseTireSize(size);
  const strips = new P.GeoBuilder();
  for (const side of [-1, 1]) for (let k = 0; k < 32; k++) {
    const points = [];
    for (let j = 0; j <= 10; j++) {
      const t = j / 10;
      const ph = (k % 2 ? .44 : .07) + (k % 2 ? 1.03 : 1.26) * t;
      const a = (k + .25 * side) * Math.PI / 16 + (.15*t - .046*t*t);
      const r = Math.min(radius-.00315,radius-height*.5*(1-Math.pow(Math.cos(ph),.75))-.0014);
      points.push([r*Math.cos(a),r*Math.sin(a),side*width*.5*Math.sin(ph)]);
    }
    const cut = P.tube(points,.0031,{ radial: 6, segments: 10 });
    strips.add(cut.geometry);
    cut.geometry.dispose();
  }
  // Two raised mould seams around each sidewall, below the tread shoulder.
  for (const sign of [-1,1]) {
    for (const a of [.28,.87]) {
      const r = radius-height*(1+Math.sin(a))*.5;
      const z = ((width - .0254*(width < .13 ? 3.5 : 4.25) - .006)*(Math.cos(a)-1)+width)*.5;
      const seam = new THREE.TorusGeometry(r,.00085,5,80).translate(0,0,sign*z);
      strips.add(seam);
      seam.dispose();
    }
  }
  return new THREE.Mesh(strips.build(), new THREE.MeshStandardMaterial({ color:0x080809, roughness:1 }));
}

// Ten-arm alloy star behind the floating ring (img-003 and img-011; the arm profile is a photo estimate).
const ARMS = 10, BAND = .040;
function carrierWeb() {
  const polar = (r,a) => [r*Math.cos(a),r*Math.sin(a)], step = 2*Math.PI/ARMS, outline = [];
  for (let i=0;i<ARMS;i++) {
    const a = i*step;
    for (const [r,w] of [[.078,-.5],[.086,-.27],[.103,-.17],[.112,-.22],[.121,-.18],[.121,.18],[.112,.22],[.103,.17],[.086,.27]]) outline.push(polar(r,a+w*step));
  }
  const holes = [P.circlePoints(.024,32)];
  for (let i=0;i<6;i++) {
    const [x,y] = polar(.0341,(i+.5)*Math.PI/3);
    holes.push({x,y,r:.0042,n:10});
  }
  for (let i=0;i<ARMS;i++) {
    const [x,y] = polar(.066,(i+.5)*step);
    holes.push({x,y,r:.0068,n:12});
  }
  return P.plateGeometry(P.filletPolygon(outline,.003,2),.006,{holes,bevel:.00045,bevelSegments:1});
}

// Bright ground steel; the drilled band read as dark grey before.
const DISC = new THREE.MeshStandardMaterial({ color:0xcfd1d3, metalness:.72, roughness:.34 });

export function buildWheel(ctx, front) {
  const { b, C, part, L } = ctx;
  const node = front ? b.rig.frontWheel : b.rig.rearWheel;
  const size = front ? '120/70-17' : '150/60-17', width = front ? 3.5 : 4.25;
  const key = front ? 'front' : 'rear', label = front ? 'Front' : 'Rear';
  const rimMaterial = new THREE.MeshStandardMaterial({ color:C.rims, metalness:.77, roughness:.27 });
  const wheel = P.spokeWheel({
    rimInch:17, rimWidth:width, tireSize:size, knobby:false, spokes:36, rimLocks:0,
    rimMaterial, hubLength:front ? .148 : .206, flangeDia:.106, flangeSpacing:.084,
    sprocket:front ? null : { teeth:L.sprocketR, side:'left', material:M.steel },
    disc:{ diameter:front ? .32 : .22, thickness:front ? .005 : .004, floating:true,
      material:DISC, ...(front ? { band:BAND, bobbins:ARMS } : {}),
      carrierMaterial:front ? M.anodizedGold : M.castAlu, side:front ? 'left' : 'right' },
  });
  const kids = Object.fromEntries(wheel.children.map(o=>[o.name,o]));
  const track = C.reference === 'track';
  if (C.reference && !(front && track)) splitFinish(kids.rim, front, track);
  if (track) axleSliders(front, node, part);
  if (front) {
    const carrier = kids.disc.getObjectByName('carrier');
    carrier.geometry.dispose();
    carrier.geometry = carrierWeb();
    carrier.material = new THREE.MeshStandardMaterial({color:0xbf9648,roughness:.38,metalness:.62});
    kids.disc.getObjectByName('bobbins').material = M.blackSteel;
  }
  const x = front ? .73 : -.73;
  const split = (id,name,mesh,ex,desc,material,mass,group='wheels') =>
    part(key+'_'+id,label+' '+name,group,mesh,ex,desc,material,mass,node);
  // Both hubs are black on the brochure bikes.
  kids.hub.traverse(o => { if (o.isMesh) o.material = powder('#1b1c1f'); });
  kids.tire.add(tread(size));
  split('tire','tyre',kids.tire,[x*1.35,0,0],size+' road tyre on a 17-inch spoked wheel.','Rubber',front ? 4 : 5.6);
  split('rim','rim',kids.rim,[x,0,0], (C.reference ? '' : 'Sanremo ')+width.toFixed(2)+' × 17 rim.','Aluminium',1.45);
  split('spokes','spokes & nipples',batch(kids.spokes,kids.nipples),[x*.72,0,0], 'Cross-laced spokes carry braking and drive torque.','Steel',.7);
  split('hub','hub',kids.hub,[x*.46,0,0],'Twin flanges support the spoke heads.','Cast aluminium',1.1);
  if (kids.valve) split('valve','valve stem',kids.valve,[x,.14,0],'Inflation valve and cap.','Brass',.015);
  split('disc','brake disc',kids.disc,[x*.7,0,front ? -.32 : .32],
    (front ? '320 mm left' : '220 mm right')+' floating rotor with drilled friction band.','Stainless steel',front ? 1.4 : .7,'brakes');
  if (!front) {
    part('rear_sprocket','Rear sprocket','drivetrain',kids.sprocket,[-.5,0,-.34],
      'Standard 45-tooth rear sprocket.','Steel',.8,node);
    const drive = b.rig.frontSprocket = b.node('frontSprocket', b.root,L.countershaft.toArray());
    part('front_sprocket','Countershaft sprocket','drivetrain',P.sprocket({teeth:L.sprocketF}),[.03,-.08,-.42],
      '15 teeth give a 3:1 final reduction.','Steel',.19,drive);
    ctx.chain = P.chain({frontCenter:[L.countershaft.x,L.countershaft.y], rearCenter:[0,L.rR],
      side:L.countershaft.z, frontTeeth:L.sprocketF, rearTeeth:L.sprocketR});
    part('drive_chain','520 O-ring chain','drivetrain',ctx.chain,[-.2,-.12,-.55],
      '112 links at 15.875 mm pitch.','Steel and nitrile rubber',1.6);
  }
  const brake = new THREE.Group();
  brake.position.copy(node.position);
  let cal = P.caliper(front ? { pistons:4,type:'fixed',discThickness:.005,padLength:.083,
    material:new THREE.MeshStandardMaterial({color:0xb7aa8c,metalness:.4,roughness:.5}) } : { pistons:1 });
  if (front) cal = P.mirrorZ(cal,{mirrorPosition:false});
  const discZ = wheel.userData.discZ;
  P.placeOnCircle(cal,front ? .143 : .094,front ? 2.67 : 1.04,discZ);
  brake.add(cal);
  if (front) {
    for (const x of [-.04,.04]) {
      cal.add(at(P.bolt({d:.009,len:.027,head:'flange'}),x,0,-.041));
    }
  }
  const lug = front ? [[-.041,.035],[-.045,.128],[-.096,.113],[-.124,.045]]
    : [[0,0],[.15,0],[.095,.071],[.045,.086]];
  brake.add(at(P.plate(P.roundedHull(lug.map(([u,v])=>[u,v,.012])),.012,{material:M.castAlu}),
    0,0,discZ+(front ? -.026 : .02)));
  part(key+'_caliper',label+' brake caliper','brakes',brake,[x*.7,.12,front ? -.49 : .49],
      front ? 'Radially mounted fixed Brembo caliper behind the left fork leg.' :
        'Sliding rear caliper carried by the swingarm.','Cast aluminium',.8,node.parent);
  if (front) ctx.frontCaliperLocal = node.position.clone().add(cal.position).setZ(discZ-.029);
}
