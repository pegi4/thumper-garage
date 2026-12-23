import { CatmullRomCurve3, DynamicDrawUsage, Matrix4, Mesh, TubeGeometry } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, at, batch } from './layout.js';

const X=V(1,0), Z=V(0,0,1);
const box=(x,y,z,r,material,p)=>at(P.roundedBox(x,y,z,r,{material,segments:1}),...p.toArray());
const tube=(points,r,material=M.rubber)=>P.tube(points,r,{radial:7,segments:(points.length-1)*3,material});

// Maintain a fixed buffer layout while the service loops and suspension spans move.
function flexibleLine(guides,radius,material) {
  const segments=(guides.length-1)*3, radial=5;
  const points=guides.map(({point})=>point.clone());
  const curve=new CatmullRomCurve3(points);
  const geometry=new TubeGeometry(curve,segments,radius,radial);
  const position=geometry.attributes.position.setUsage(DynamicDrawUsage);
  const normal=geometry.attributes.normal.setUsage(DynamicDrawUsage);
  const centres=Array.from({length:segments+1},()=>V(0,0));
  const ring=Array.from({length:radial+1},(_,i)=>[Math.cos(i*2*Math.PI/radial),Math.sin(i*2*Math.PI/radial)]);
  const tangent=V(0,0), side=V(0,0), up=V(0,0), n=V(0,0);
  const mesh=new Mesh(geometry,material);
  mesh.userData.guides=points;
  return {mesh,update(frontTravel) {
    for(let i=0;i<guides.length;i++) {
      const {point,frame,slack}=guides[i], p=points[i].copy(point);
      if (frame) p.applyMatrix4(frame.matrix);
      if (slack) p.addScaledVector(slack,frontTravel);
    }

    for(let i=0;i<=segments;i++) curve.getPoint(i/segments,centres[i]);
    for(let i=0;i<=segments;i++) {
      const centre=centres[i];
      tangent.copy(centres[Math.min(segments,i+1)]).sub(centres[Math.max(0,i-1)]).normalize();
      if (i===0) side.crossVectors(Math.abs(tangent.z)<.94?Z:X,tangent);
      side.addScaledVector(tangent,-side.dot(tangent)).normalize();
      up.crossVectors(tangent,side);
      for(let j=0;j<=radial;j++) {
        const k=i*(radial+1)+j, [u,v]=ring[j];
        n.copy(side).multiplyScalar(-u).addScaledVector(up,v);
        normal.setXYZ(k,n.x,n.y,n.z);
        position.setXYZ(k,centre.x+radius*n.x,centre.y+radius*n.y,centre.z+radius*n.z);
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
    geometry.computeBoundingSphere();
  }};
}

function absModulator(L,part) {
  const c=L.abs;
  const ports=[V(.023,.026,-.009),V(.009,.026,-.009),V(-.009,.026,.008),V(-.021,.026,.008)];
  const motor=at(P.lathe([[0,0],[.016,0],[.017,.002],[.017,.020],[.014,.024],[0,.024]],
    {axis:'z',material:M.darkSteel,segments:18}),0,0,.014);
  const connector=V(-.007,-.009,-.038);
  const unit=batch(box(.062,.039,.037,.005,M.castAlu,V(0,0)),motor,
    box(.053,.038,.019,.004,M.blackPlastic,V(0,0,-.024)),
    box(.025,.017,.013,.003,M.darkSteel,connector),
    box(.075,.006,.064,.002,M.blackSteel,V(0,-.023,0)),
    ...ports.map(p=>tube([p.clone().add(V(0,-.011)),p],.0045,M.zincBolt)));
  part('abs_modulator','Two-channel ABS hydraulic unit','brakes',at(unit,...c.toArray()),[-.08,.24,-.25],
    'Four hydraulic unions, valve body, pump motor, tray and multipin connector.',
    'Aluminium, steel and electronics',.57);
  return {inFront:c.clone().add(ports[0]),outFront:c.clone().add(ports[1]),
    inRear:c.clone().add(ports[2]),outRear:c.clone().add(ports[3]),loom:c.clone().add(connector)};
}

function rearReservoir(L,part) {
  const base=V(.449,.478,.176), inlet=L.rearMaster.clone().add(V(-.011,-.019,0));
  const polymer=plastic('#c6a371',{roughness:.36});
  part('rear_brake_reservoir','Rear brake fluid reservoir','brakes',batch(
    at(P.lathe([[0,0],[.007,0],[.011,.003],[.011,.023],[0,.023]],{material:polymer,segments:16}),...base.toArray()),
    at(P.lathe([[0,.021],[.013,.021],[.013,.028],[.011,.031],[0,.031]],
      {material:M.blackPlastic,segments:16}),...base.toArray()),
    tube([base,V(.446,.461,.176),V(.452,.427,.176),inlet],.0042),
    box(.025,.006,.019,.002,M.blackSteel,V(.450,.502,.172))
  ),[-.04,.16,.29],'Remote reservoir, bracket and rear master cylinder feed.',
  'Polymer, rubber and steel',.066);
}

export function buildLines(ctx,left,right) {
  const {b,L,part,steered,frontUnsprung,rearUnsprung}=ctx;
  const release=b.nodes.get('release');
  const makeFrame=node=>({node,matrix:new Matrix4(),changed:false});
  const steerFrame=makeFrame(steered), frontFrame=makeFrame(frontUnsprung), rearFrame=makeFrame(rearUnsprung);
  const releaseFrame=release ? makeFrame(release) : null;
  const frames=[steerFrame,frontFrame,rearFrame,...(releaseFrame?[releaseFrame]:[])];
  const candidate=new Matrix4();
  const lines=[];
  const st=(point,slack)=>({point,frame:steerFrame,slack});
  const front=point=>({point,frame:frontFrame});
  const rear=point=>({point,frame:rearFrame});
  const fixed=point=>({point});
  const add=(id,name,group,guides,radius,description,explode,material=M.rubber)=>{
    const line=flexibleLine(guides,radius,material);
    const dependencies=[...new Set(guides.map(g=>g.frame).filter(Boolean))];
    lines.push({line,dependencies,flexes:guides.some(g=>g.slack)});
    part(id,name,group,line.mesh,explode,description,'Reinforced rubber and steel',.048);
  };
  const stationary=(id,name,points,radius,desc,explode)=>{
    part(id,name,'brakes',tube(points,radius),explode,desc,'Reinforced rubber and steel',.045);
  };

  // Points beside the right fork leg: d up from the axle along the leg,
  // b ahead of the leg. The photos show both lines behind it.
  const leg=(d,b,z)=>L.frontAxle.clone().add(V(-Math.sin(L.rake)*d+Math.cos(L.rake)*b,Math.cos(L.rake)*d+Math.sin(L.rake)*b,z));
  const abs=absModulator(L,part);
  rearReservoir(L,part);
  const caliperClip=leg(.408,-.050,.118);
  part('front_brake_hose_guide','Front brake hose guide','brakes',batch(
    tube([leg(.408,-.022,.108),caliperClip],.004,M.blackSteel),
    tube([caliperClip.clone().add(V(-.006,0)),caliperClip.clone().add(V(.008,0))],.006,M.blackPlastic)
  ),[.30,-.04,.24],'Service-loop guide on the right fork leg.','Steel and polymer',.024,steered);
  add('front_master_hose','Front master cylinder to ABS','brakes',
    [st(right.port),st(V(1.085,.979,.162)),st(V(1.152,.941,.055)),
      st(V(1.153,.867,.047)),fixed(V(1.039,.860,.042)),fixed(V(.933,.738,.050)),
      fixed(V(.820,.693,-.050)),fixed(V(.646,.704,-.060)),fixed(abs.inFront)],
    .0036,'Pressure feed from the handlebar master cylinder to the ABS modulator.',[.20,.17,.27]);
  add('front_brake_hose','ABS to right front caliper','brakes',
    [fixed(abs.outFront),fixed(V(.635,.703,-.079)),fixed(V(.810,.703,-.064)),
      fixed(V(.936,.731,.029)),st(V(1.100,.741,.010)),st(leg(.496,-.072,.055)),st(leg(.462,-.060,.098)),
      st(caliperClip),st(leg(.265,-.092,.128),V(-.50,.84,.13)),front(leg(.170,-.140,.114)),front(L.frontBanjo)],
    .0034,'Single right-side hose flexes between the fork guide and moving caliper.',[.34,.10,.37]);

  stationary('rear_master_hose','Rear master cylinder to ABS',
    [L.rearMaster,V(.503,.430,.154),V(.545,.462,.108),V(.568,.505,.035),V(.572,.575,-.006),V(.552,.665,-.028),abs.inRear],
    .0035,'Rear master pressure feed to the ABS modulator.',[-.05,.15,.25]);
  add('rear_brake_hose','ABS to rear caliper','brakes',
    [fixed(abs.outRear),fixed(V(.535,.660,-.044)),fixed(V(.556,.575,-.022)),fixed(V(.552,.505,.020)),
      fixed(V(.534,.468,.095)),fixed(V(.508,.458,.142)),rear(V(.465,.451,.150)),
      rear(V(.318,.484,.151)),rear(V(.223,.456,.154)),rear(V(.111,.438,.150)),rear(L.rearBanjo)],
    .0036,'Hose loop flexes at the swingarm pivot and runs to the right rear caliper.',[-.21,.12,.34]);

  const loom=V(.951,.778,.065);
  const clutchEnd=releaseFrame ? {point:V(.017,.011,-.005),frame:releaseFrame} : fixed(V(.731,.449,.150));
  const clutchFerrule=V(.757,.470,.154);
  add('clutch_cable','Clutch Bowden cable','controls',
    [st(left.port),st(V(1.019,.992,-.159)),st(V(.988,.981,-.093)),
      fixed(V(1.005,.914,.013)),fixed(V(1.002,.819,.066)),fixed(V(.935,.704,.097)),fixed(V(.908,.600,.096)),
      fixed(V(.904,.505,.100)),fixed(V(.862,.472,.122)),fixed(V(.805,.474,.147)),fixed(clutchFerrule)],
    .0032,'Bowden cable drops behind the right engine hanger and runs back to the release arm.',[.15,.16,-.32]);
  part('clutch_cable_ferrule','Clutch cable end fitting','controls',batch(
    tube([V(.768,.479,.153),clutchFerrule],.005,M.zincBolt),
    tube([V(.771,.468,.138),clutchFerrule],.006,M.blackSteel)
  ),[.13,.14,.31],'Fixed clutch cable sheath stop and steel adjuster.','Steel',.024);
  add('clutch_inner_wire','Clutch cable inner wire','controls',[fixed(clutchFerrule),clutchEnd],
    .0011,'Exposed inner wire follows the release arm.',[.13,.14,.31],M.steel);

  for(const [sign,pod] of [[-1,left],[1,right]]) {
    const rightSide=sign>0;
    add(rightSide?'throttle_loom':'switch_loom_left',
      rightSide?'Throttle and starter harness':'Left switch harness','electrical',
      [st(pod.harness),st(V(1.057,.969,sign*.204)),st(V(1.113,.941,sign*.113)),
        fixed(V(1.120,.876,sign*.061)),fixed(V(1.035,.804,sign*.067)),fixed(loom.clone().setZ(sign*.065))],
      rightSide?.0042:.0034,'Electrical lead with a service loop at the steering head.',[.14,.16,sign*.25]);
  }

  add('meter_loom','TFT instrument harness','electrical',
    [st(L.display.clone().add(V(.003,-.023))),
      st(V(1.146,.962,.014)),st(V(1.137,.921,.034)),
      fixed(V(1.116,.860,.049)),fixed(V(1.056,.817,.063)),fixed(loom)],
    .0036,'Instrument plug and steering service loop.',[.20,.20,0]);
  const sensorPoint=(id,carrier)=>{
    const pickup=b.partById.get(id+'_abs_sensor')?.object;
    if (!pickup) return null;
    const port=pickup.localToWorld(V(0,.009,.006));
    return carrier.worldToLocal(port);
  };
  const frontSensor=sensorPoint('front',frontUnsprung), rearSensor=sensorPoint('rear',rearUnsprung);
  if (frontSensor) add('front_abs_sensor_lead','Front ABS pickup lead','electrical',
    [fixed(abs.loom),fixed(V(.659,.707,-.092)),fixed(V(.814,.705,-.082)),fixed(V(.945,.740,.042)),
      st(V(1.100,.733,-.003)),st(leg(.484,-.080,.050)),st(leg(.450,-.070,.100)),st(leg(.404,-.058,.125)),
      st(leg(.270,-.078,.136),V(-.52,.85,.02)),front(leg(.170,-.066,.132)),front(leg(.090,-.042,.110)),front(frontSensor)],
    .0019,'Right fork wheel-speed sensor lead moves with the fork slider.',[.28,.13,.35]);
  if (rearSensor) add('rear_abs_sensor_lead','Rear ABS pickup lead','electrical',
    [fixed(abs.loom),fixed(V(.530,.590,-.058)),fixed(V(.538,.500,.010)),fixed(V(.500,.470,.126)),
      rear(V(.420,.463,.146)),rear(V(.255,.468,.146)),rear(V(.110,.405,.148)),rear(rearSensor)],
    .0019,'Separate sensor lead follows the right swingarm and axle pickup.',[-.19,.12,.33]);

  let initialized=false, lastTravel;
  return {update(state) {
    for(const frame of frames) {
      candidate.identity();
      for (let node=frame.node;node!==b.root;node=node.parent) {
        node.updateMatrix();
        candidate.premultiply(node.matrix);
      }
      frame.changed=!candidate.equals(frame.matrix);
      if (frame.changed) frame.matrix.copy(candidate);
    }
    const travel=state.frontTravel ?? 0;
    for(const {line,dependencies,flexes} of lines) {
      if (!initialized || flexes && travel!==lastTravel || dependencies.some(frame=>frame.changed)) {
        line.update(travel);
      }
    }
    initialized=true;
    lastTravel=travel;
  }};
}
