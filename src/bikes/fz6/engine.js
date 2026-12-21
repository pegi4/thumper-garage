import { Group, Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { fz6ValveTimingDeg as timing } from '../../data/fz6.js';
import { V, at, batch } from './layout.js';
import { pi, rad, chainLoop, plate, turn, line, wheel } from './engine-parts.js';
import { transmission, drive } from './engine-drive.js';
import { castings } from './engine-cases.js';

// SM 2-2 to 2-7, 3-12. The rod length and valve inclination are estimates.
// The bank is in cylinder coordinates, the lower case in bike coordinates.
const phases=[0,180,540,360], R=.02225, rod=.088;
const seat=.137, valveAngle=.224, axisLength=.106, base=.0125, peak=.020;
const camX=.014+axisLength*Math.sin(valveAngle), camY=seat+axisLength*Math.cos(valveAngle);
const chainZ=.152;

// A flat bucket follows the support of the convex hull of two circles.
// Choose nose eccentricity so that the quoted events occur at 1 mm lift.
function profile(open,close) {
  const eccentricity=(peak-base-.001)/(1-Math.cos((close-open)*rad/4));
  const outline=P.convexHull([...P.circlePoints(base,48),...P.circlePoints(peak-eccentricity,40,0,-eccentricity)]);
  return {outline,eccentricity,center:(open+close)*rad/4};
}

function bottom({b,L,part}, bank) {
  const crank=b.rig.crank=b.node('crank',bank);
  const throws=[], webs=[];
  const slug=batch(P.piston({bore:.0655,compressionHeight:.0195,crown:'flat',skirt:.014,pinDia:.016}));
  const beam=batch(P.conrod({length:rod,bigEnd:.030,smallEnd:.016,bigWidth:.017,smallWidth:.014,split:true}));
  // Alternate web pairs leave the space between cheeks open for each rod.
  const web=plate(P.roundedHull([[0,R,.018],[-.016,-.016,.021],[.016,-.016,.021]]),.011,M.darkSteel,
    [{x:0,y:-.021,r:.006,n:12}],.0007);
  for (const [i,z] of L.cylZ.entries()) {
    const sign=i===0||i===3?1:-1, n=i+1;
    webs.push(at(turn(.015,-.009,.009),0,sign*R,z));
    for (const side of [-1,1]) {
      const w=at(web.clone(),0,0,z+side*.0145);
      w.rotation.z=sign<0?pi:0;
      webs.push(w);
    }
    const piston=b.node('piston_'+n+'_axis',bank,[0,R+rod,z]);
    const conrod=b.node('conrod_'+n+'_axis',bank,[0,R*sign,z]);
    part('piston_'+n,'Piston '+n+' · pin and rings','engine',slug.clone(),[.11,.18,z*1.6],
      '65.5 mm bore with two compression rings, oil control ring and hollow 16 mm wrist pin.','Aluminium and steel',.185,piston);
    part('conrod_'+n,'Connecting rod '+n,'engine',beam.clone(),[-.08,.085,z*1.6],
      'Split big end on a 44.5 mm stroke. Estimated 88 mm between centres.','Forged steel',.24,conrod);
    throws.push({piston,conrod,sign});
  }
  for(const z of [-.144,-.072,0,.072,.144]) webs.push(at(turn(.016,-.016,.016),0,0,z));
  webs.push(turn(.011,-.196,-.154),turn(.011,.158,.18));
  part('crankshaft','Flat-plane crankshaft','engine',batch(...webs),[.14,-.07,0],
    'Five mains carry four throws. Cylinders 1 and 4 rise together opposite 2 and 3.','Forged steel',6.8,crank);
  b.rig.piston=throws[0].piston;
  b.rig.conrod=throws[0].conrod;
  return throws;
}

function top({b,L,part},bank) {
  const trains=[];
  const spring=new Mesh(P.springGeometry({length:.032,coils:6,wire:.0022,radius:.008,segPerCoil:12,radial:5}),M.darkSteel);
  spring.geometry.computeBoundingBox();
  const bounds=spring.geometry.boundingBox;
  spring.geometry.translate(0,-bounds.min.y,0).scale(1,.032/(bounds.max.y-bounds.min.y),1);
  for (const side of [-1,1]) {
    const inlet=side<0, type=inlet?'intake':'exhaust', angle=-side*valveAngle;
    const cam=b.node('cam_'+type,bank,[camX*side,camY,0]);
    b.rig.cams.push(cam);
    const p=inlet?profile(timing.ivo,timing.ivc):profile(timing.evo,timing.evc);
    const lobe=plate(p.outline,.011,M.steel);
    const shaft=[turn(.009,-.143,.158,M.darkSteel,.004),
      at(wheel(34,.00191,.005,.009,M.steel,6),0,0,chainZ)];
    for(const z of [-.138,-.072,0,.072,.138]) shaft.push(at(turn(.01149,-.006,.006),0,0,z));
    const bucket=axisLength-base;
    const valve=batch(P.valve({headDia:inlet?.025:.022,stemDia:.0045,length:bucket-.003,material:M.steel}),
      turn(.010,.080,.083,M.steel,0,'y',14),turn(.012,bucket-.009,bucket,M.steel,0,'y',20));
    for(const [i,z] of L.cylZ.entries()) {
      const center=p.center+phases[i]*rad/2;
      const train={center,e:p.eccentricity,followers:[]};
      for(const j of [0,1]) {
        const vz=z+(j===0?-.014:.014);
        const id='valve_'+type+'_'+(i+1)+'_'+(j+1);
        const v=b.node(id+'_axis',bank,[.014*side,seat,vz]);
        v.rotation.z=angle;
        b.rig[type+'Valves'].push(v);
        const coil=at(spring.clone(),0,.048,0);
        const assembly=new Group().add(valve.clone(),coil);
        part(id,(inlet?'Intake':'Exhaust')+' valve '+(i+1)+' · '+(j+1),'engine',assembly,
          [.105+side*.15,.28,vz*1.8],(inlet?'25 mm inlet':'22 mm exhaust')+' poppet, return spring and direct bucket tappet.','Steel',.068,v);
        const nose=at(lobe.clone(),0,0,vz);
        nose.rotation.z=angle+center;
        shaft.push(nose);
        train.followers.push({v,coil,closed:v.position.clone(),axis:V(-Math.sin(angle),Math.cos(angle))});
      }
      trains.push(train);
    }
    part('camshaft_'+type,(inlet?'Intake':'Exhaust')+' camshaft','engine',batch(...shaft),[side*.14,.38,.06],
      'Eight lobes turn at half crank speed. The 25 mm base circle and 32.5 mm overall height give 7.5 mm lift.','Hardened steel',1.22,cam);
  }
  for(const [i,z] of L.cylZ.entries()) {
    const plug=batch(P.sparkPlug({thread:.010}),turn(.004,.038,.119,M.zincBolt,0,'y',12));
    part('spark_plug_'+(i+1),'NGK CR9EK · '+(i+1),'electrical',at(plug,0,.161,z),[.17,.43,z*1.4],
      'Central spark plug and extension in the deep well between camshafts.','Ceramic and steel',.052,bank);
  }
  return trains;
}

// The silent chain follows the common outer tangents of the crank and cam wheels.
// One instanced draw carries all 120 links.
function timingDrive({b,part},bank) {
  const wheels=[[0,0,.01624],[camX,camY,.03247],[-camX,camY,.03247]];
  const chain=chainLoop(wheels,120,chainZ);
  part('cam_chain','120-link timing chain','engine',chain.object,[.05,.08,.28],
    'Right-side silent chain around both cams. Estimated 17 and 34 tooth sprockets.','Steel',.31,bank);
  part('cam_drive_sprocket','Crank timing sprocket','engine',at(wheel(17,.00191,.005,.010),0,0,chainZ),[.13,-.04,.26],
    'One crank revolution advances both cams by half a turn. Sprocket sizes estimated.','Steel',.06,b.rig.crank);
  part('cam_chain_guides','Timing guides and tensioner','engine',batch(
    ...[-1,1].map(s=>line([s*.027,.038,chainZ],[s*.066,.211,chainZ],.004,M.blackPlastic)),
    line([-.055,.151,chainZ],[-.094,.151,chainZ],.010)),[-.08,.08,.32],
    'Automatic tensioner pushes the rear slipper against the return run.','Polymer and aluminium',.22,bank);
  return chain;
}

export function buildEngine(ctx) {
  const {b,L}=ctx;
  const engine=b.rig.engine=b.node('engine');
  const bank=b.node('bank',engine,L.crank.toArray());
  bank.rotation.z=-L.tilt;
  b.engineParams.crankCenter.copy(L.crank);
  b.engineParams.cylinderAxis.set(Math.sin(L.tilt),Math.cos(L.tilt),0);
  Object.assign(b.engineParams,{stroke:2*R,rodLength:rod,valveLiftIn:peak-base,valveLiftEx:peak-base,...timing});
  const cylinders=bottom(ctx,bank), trains=top(ctx,bank);
  const chain=timingDrive(ctx,bank);
  b.rig.extra.four={cylinders,trains,chain,gearbox:transmission(ctx,engine)};
  castings(ctx,bank,engine);
}

export function poseEngine(state,b,L) {
  const {cylinders,trains,chain,gearbox}=b.rig.extra.four;
  const a=state.crankAngle, x=R*Math.sin(a), y=R*Math.cos(a);
  const height=Math.sqrt(rod*rod-x*x), swing=Math.atan2(x,height);
  for(const {sign,piston,conrod} of cylinders) {
    piston.position.set(0,height+sign*y,piston.position.z);
    conrod.position.set(sign*x,sign*y,conrod.position.z);
    conrod.rotation.z=sign*swing;
  }
  for(const train of trains) {
    const lift=Math.max(0,peak-base+train.e*(Math.cos(train.center-a/2)-1));
    for(const {v,closed,axis,coil} of train.followers) {
      v.position.copy(closed).addScaledVector(axis,-lift);
      coil.position.y=.048+lift;
      coil.scale.y=1-lift/.032;
    }
  }
  chain.update(-a*17/(2*pi));
  drive(state,gearbox,L);
}
