import { Group, Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { f900xrValveTimingDeg as timing } from '../../data/f900xr.js';
import { V, at, batch } from './layout.js';
import { pi, rad, chainLoop, plate, turn, line, wheel } from '../fz6/engine-parts.js';
import { transmission, drive } from './engine-drive.js';
import { castings } from './engine-cases.js';

// A24A09A. PK2019 pp.9–11 and ETK 11_6698–6701. Rod length,
// follower geometry, lift and timing are estimates, shared with Engine Lab.
const phases=[0,270], R=.0385, rod=.135;
const seat=.205, valveAngle=.19, axisLength=.100, base=.014;
const camX=.018+axisLength*Math.sin(valveAngle), camY=seat+axisLength*Math.cos(valveAngle);
const chainZ=-.111;
const arm=.027, pad=.005, H=base+pad;

// Pivot lies 27 mm outboard of the valve stem. Solve the two support
// equations for a flat finger of thickness 2*pad under a circular cam nose.
// At valve lift h the underside touches the stem, the top is tangent
// to the lobe. Use the 1 mm event angles to find nose eccentricity.
function beta(h) {
  return Math.atan2(h+pad,arm)-Math.asin(pad/Math.hypot(h+pad,arm));
}
function profile(open,close,peak,side) {
  const support=b=>H*Math.cos(b)+arm*Math.sin(b)-pad;
  const max=support(beta(peak))-base;
  const e=(max+base-support(beta(.001)))/(1-Math.cos((close-open)*rad/4));
  const radius=base+max-e;
  const outline=P.convexHull([...P.circlePoints(base,60),...P.circlePoints(radius,60,0,-e)]);
  return {outline,e,radius,center:(open+close)*rad/4+side*beta(.001)};
}

function bottom({b,L,part}, bank) {
  const crank=b.rig.crank=b.node('crank',bank);
  const throws=[], webs=[];
  const body=P.piston({bore:.086,compressionHeight:.024,crown:'flat',skirt:.019,pinDia:.019});
  body.remove(body.getObjectByName('wristPin'));
  const slug=batch(body,P.wristPin({dia:.019,length:.048,bore:.011}));
  const beam=batch(P.conrod({length:rod,bigEnd:.038,smallEnd:.019,bigWidth:.021,smallWidth:.018,split:true}));
  // Alternate web pairs leave the space between cheeks open for each rod.
  const web=plate(P.roundedHull([[0,R,.022],[-.021,-.026,.028],[.021,-.026,.028]]),.017,M.darkSteel,
    [{x:0,y:-.021,r:.006,n:12}],.0007);
  for (const [i,z] of L.cylZ.entries()) {
    const phase=phases[i]*rad, n=i+1;
    webs.push(at(turn(.019,-.011,.011),-R*Math.sin(phase),R*Math.cos(phase),z));
    for (const side of [-1,1]) {
      const w=at(web.clone(),0,0,z+side*.0195);
      w.rotation.z=phase;
      webs.push(w);
    }
    const piston=b.node('piston_'+n+'_axis',bank,[0,R+rod,z]);
    const conrod=b.node('conrod_'+n+'_axis',bank,[0,R,z]);
    part('piston_'+n,'Piston '+n+' · pin and rings','engine',slug.clone(),[.11,.18,z*1.6],
      '86 mm bore with two compression rings, oil control ring and hollow 19 × 11 × 48 mm wrist pin.','Aluminium and steel',.37,piston);
    part('conrod_'+n,'Connecting rod '+n,'engine',beam.clone(),[-.08,.085,z*1.6],
      'Split big end on a 77 mm stroke. Estimated 135 mm between centres.','Forged steel',.46,conrod);
    throws.push({piston,conrod,phase});
  }
  webs.push(turn(.020,-.022,.022));
  for(const z of [-.089,.089]) webs.push(at(turn(.020,-.011,.011),0,0,z));
  webs.push(turn(.010,-.154,-.098),turn(.011,.098,.130));
  part('crankshaft','270° twin crankshaft','engine',batch(...webs),[.14,-.07,0],
    'Three mains, two pins offset 90°. The left cylinder fires at 0°, the right at 270°, then 450° to the next left firing.','Forged steel',6.8,crank);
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
    const p=inlet?profile(timing.ivo,timing.ivc,.009,side):profile(timing.evo,timing.evc,.008,side);
    const lobe=plate(p.outline,.011,M.steel);
    const shaft=[turn(.009,-.117,.097,M.darkSteel,.004),
      at(wheel(34,.00191,.005,.009,M.steel,6),0,0,chainZ)];
    for(const z of [-.09,0,.09]) shaft.push(at(turn(.01149,-.006,.006),0,0,z));
    const stem=axisLength-H-pad;
    const valve=batch(P.valve({headDia:inlet?.0335:.0272,stemDia:.005,length:stem,material:M.steel}),
      turn(.010,stem-.007,stem-.004,M.steel,0,'y',14));
    const finger=batch(at(plate(P.roundedRectPoints(.052,2*pad,.002,3),.011,M.darkSteel),-side*.018,0),
      turn(.007,-.006,.006,M.steel,.0035));
    const pivot=V(side*arm,stem+pad).applyAxisAngle(V(0,0,1),angle);
    for(const [i,z] of L.cylZ.entries()) {
      const center=p.center+phases[i]*rad/2;
      const train={center,e:p.e,radius:p.radius,side,angle,followers:[]};
      for(const j of [0,1]) {
        const vz=z+(j===0?-.0175:.0175);
        const key=type+'_'+(i+1)+'_'+(j+1);
        const v=b.node('valve_'+key+'_axis',bank,[.018*side,seat,vz]);
        const rocker=b.node('finger_'+key,bank,[v.position.x+pivot.x,seat+pivot.y,vz]);
        v.rotation.z=angle;
        b.rig[type+'Valves'].push(v);
        const coil=at(spring.clone(),0,.040,0);
        const assembly=new Group().add(valve.clone(),coil);
        part('valve_'+key,(inlet?'Intake':'Exhaust')+' valve '+(i+1)+' · '+(j+1),'engine',assembly,
          [.105+side*.15,.28,vz*1.8],(inlet?'33.5 mm inlet':'27.2 mm exhaust')+' poppet, retainer and return spring.','Steel',.068,v);
        part('follower_'+key,(inlet?'Inlet':'Exhaust')+' rocker finger '+(i+1)+' · '+(j+1),'engine',finger.clone(),
          [.14+side*.17,.34,vz*2],'The cam nose rocks this lightweight finger against the stem tip. Pivot geometry estimated.','Steel',.036,rocker);
        const nose=at(lobe.clone(),0,0,vz);
        nose.rotation.z=angle+center;
        shaft.push(nose);
        train.followers.push({v,rocker,coil,closed:v.position.clone(),axis:V(-Math.sin(angle),Math.cos(angle))});
      }
      trains.push(train);
    }
    part('camshaft_'+type,(inlet?'Intake':'Exhaust')+' camshaft','engine',batch(...shaft),[side*.14,.38,.06],
      'Four lobes turn at half crank speed. Estimated lift '+(inlet?9:8)+' mm through pivoting followers.','Hardened steel',1.22,cam);
  }
  for(const [i,z] of L.cylZ.entries()) {
    const plug=batch(P.sparkPlug({thread:.010}),turn(.004,.048,.088,M.zincBolt,0,'y',12));
    part('spark_plug_'+(i+1),'NGK LMAR8J-9E · '+(i+1),'electrical',at(plug,0,.230,z),[.17,.43,z*1.4],
      'Central spark plug and extension in the deep well between camshafts.','Ceramic and steel',.052,bank);
  }
  return trains;
}

// The silent chain follows the common outer tangents of the crank and cam wheels.
// One instanced draw carries all 136 links.
function timingDrive({b,part},bank) {
  const wheels=[[0,0,.01624],[camX,camY,.03247],[-camX,camY,.03247]];
  const chain=chainLoop(wheels,136,chainZ);
  part('cam_chain','136-link timing chain','engine',chain.object,[.05,.08,.28],
    'Left-side silent chain around both cams. Estimated 17 and 34 tooth sprockets.','Steel',.31,bank);
  part('cam_drive_sprocket','Crank timing sprocket','engine',at(wheel(17,.00191,.005,.010),0,0,chainZ),[.13,-.04,.26],
    'One crank revolution advances both cams by half a turn. Sprocket sizes estimated.','Steel',.06,b.rig.crank);
  part('cam_chain_guides','Timing guides and tensioner','engine',batch(
    ...[-1,1].map(s=>line([s*.029,.038,chainZ],[s*.059,.211,chainZ],.004,M.blackPlastic)),
    line([-.049,.151,chainZ],[-.094,.151,chainZ],.010)),[-.08,.08,.32],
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
  Object.assign(b.engineParams,{stroke:2*R,rodLength:rod,valveLiftIn:.009,valveLiftEx:.008,...timing});
  const cylinders=bottom(ctx,bank), trains=top(ctx,bank);
  const chain=timingDrive(ctx,bank);
  b.rig.extra.twin={cylinders,trains,chain,gearbox:transmission(ctx,engine)};
  castings(ctx,bank,engine);
}

export function poseEngine(state,b,L) {
  const {cylinders,trains,chain,gearbox}=b.rig.extra.twin;
  const a=state.crankAngle;
  for(const {phase,piston,conrod} of cylinders) {
    const x=R*Math.sin(a-phase), y=R*Math.cos(a-phase);
    const height=Math.sqrt(rod*rod-x*x);
    piston.position.set(0,height+y,piston.position.z);
    conrod.position.set(x,y,conrod.position.z);
    conrod.rotation.z=Math.atan2(x,height);
  }
  for(const {center,e,radius,side,angle,followers} of trains) {
    // A cos(b) + B sin(b) = C, solved with tan(b/2).
    const t=center-a/2, A=H-e*Math.cos(t), B=arm-side*e*Math.sin(t), C=pad+radius;
    const bend=A>=C?0:2*Math.atan((C-A)/(B+Math.sqrt(B*B+A*A-C*C)));
    const lift=(arm*Math.sin(bend)+pad)/Math.cos(bend)-pad;
    for(const {v,closed,axis,coil,rocker} of followers) {
      rocker.rotation.z=angle+side*bend;
      v.position.copy(closed).addScaledVector(axis,-lift);
      coil.position.y=.040+lift;
      coil.scale.y=1-lift/.032;
    }
  }
  chain.update(-a*17/(2*pi));
  drive(state,gearbox,L);
}
