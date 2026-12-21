import { CatmullRomCurve3, DynamicDrawUsage, Matrix4, Mesh, TubeGeometry } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { at, batch, V } from './layout.js';

const X=V(1,0), Z=V(0,0,1);
const box=(w,h,d,r,material,p)=>at(P.roundedBox(w,h,d,r,{material,segments:1}),...p.toArray());
const solid=(points,r,material=M.rubber)=>P.tube(points,r,{material,radial:8,segments:(points.length-1)*4});

// A root-space hose has an invariant vertex layout. Only its centreline and
// transported cross sections are updated when the carrier poses change.
function flexibleLine(guides,radius,b) {
  const segments=(guides.length-1)*4, radial=5;
  const points=guides.map(({point})=>point.clone());
  const curve=new CatmullRomCurve3(points);
  const geometry=new TubeGeometry(curve,segments,radius,radial);
  const position=geometry.attributes.position.setUsage(DynamicDrawUsage);
  const normal=geometry.attributes.normal.setUsage(DynamicDrawUsage);
  const centres=Array.from({length:segments+1},()=>V(0,0));
  const ring=Array.from({length:radial+1},(_,i)=>[Math.cos(i*2*Math.PI/radial),Math.sin(i*2*Math.PI/radial)]);
  const tangent=V(0,0), side=V(0,0), up=V(0,0), n=V(0,0);
  const mesh=new Mesh(geometry,M.rubber);
  mesh.userData.guides=points;
  return {mesh,update() {
    guides.forEach(({point,frame,slack},i)=>{
      const p=points[i].copy(point);
      if (frame) p.applyMatrix4(frame);
      if (slack) p.addScaledVector(slack.axis,b.state.frontTravel*slack.gain);
    });
    for (let i=0;i<=segments;i++) curve.getPoint(i/segments,centres[i]);
    for (let i=0;i<=segments;i++) {
      const centre=centres[i];
      tangent.copy(centres[Math.min(segments,i+1)]).sub(centres[Math.max(0,i-1)]).normalize();
      if (i===0) side.crossVectors(Math.abs(tangent.z)<.94?Z:X,tangent);
      side.addScaledVector(tangent,-side.dot(tangent)).normalize();
      up.crossVectors(tangent,side);
      for (let j=0;j<=radial;j++) {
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

function modulator(part) {
  const c=V(.667,.613,-.061);
  const ports=[V(.026,.023,-.017),V(.007,.023,-.017),V(-.013,.023,.002),V(-.027,.023,.012)];
  const shell=box(.068,.040,.048,.005,M.castAlu,V(0,0));
  const motor=P.lathe([[0,0],[.018,0],[.019,.004],[.019,.025],[.015,.028],[0,.028]],
    {axis:'z',material:M.darkSteel,segments:24});
  motor.position.z=-.004;
  const unit=batch(shell,motor,box(.059,.045,.022,.005,M.blackPlastic,V(0,0,-.029)),
    box(.026,.025,.014,.003,M.darkSteel,V(-.011,-.003,-.044)),
    ...ports.map(p=>solid([p.clone().add(V(0,-.012)),p],.005,M.zincBolt)));
  const mount=batch(box(.084,.005,.075,.002,M.blackSteel,V(0,-.029,-.006)),
    box(.013,.029,.016,.002,M.blackSteel,V(-.038,-.015,.023)),
    box(.014,.028,.016,.002,M.blackSteel,V(.036,-.018,.027)),
    solid([V(.013,-.024,-.008),V(-.012,-.019,-.041),V(-.035,.010,-.070),V(-.036,.016,-.091)],.006,M.blackSteel));
  part('abs_modulator','Two-channel ABS hydraulic unit','brakes',at(unit,...c.toArray()),[.05,.25,-.28],
    'Four inlet and outlet unions, valve body, pump motor and multipin connector.',
    'Aluminium, steel and electronics',.60);
  part('abs_mount','ABS mounting tray','hardware',at(mount,...c.toArray()),[.04,.17,-.22],
    'Isolated tray mounted under the tank on the rear frame bridge.','Steel',.095);
  return {inFront:c.clone().add(ports[0]),outFront:c.clone().add(ports[1]),
    inRear:c.clone().add(ports[2]),outRear:c.clone().add(ports[3]),loom:c.clone().add(V(-.011,-.003,-.050))};
}

function rearReservoir(part,L) {
  const bottom=V(.538,.526,.158), inlet=L.rearMaster.clone().add(V(-.010,-.038,.002));
  const polymer=plastic('#d9d3ba');
  const reservoir=at(batch(
    P.lathe([[0,0],[.009,0],[.014,.005],[.014,.027],[.013,.031],[0,.031]],
      {material:polymer,segments:20}),
    P.lathe([[0,.030],[.015,.030],[.016,.033],[.016,.040],[.013,.042],[0,.042]],
      {material:M.blackPlastic,segments:20})),...bottom.toArray());
  part('rear_brake_reservoir','Rear brake fluid reservoir','brakes',batch(reservoir,
    solid([bottom,V(.521,.494,.159),V(.504,.448,.173),V(.510,.367,.183),inlet],.0045),
    box(.028,.004,.014,.002,M.blackSteel,V(.523,.549,.154)),
    box(.012,.026,.008,.002,M.blackSteel,V(.511,.557,.149))),
  [-.07,.15,.25],'Remote reservoir, bracket and gravity feed to the rear master cylinder.',
  'Polymer, rubber and steel',.079);
}

export function buildLines(ctx,left,right) {
  const {b,L,part,steered}=ctx;
  const {forkSlider,swingarm}=b.rig;
  const steerFrame=new Matrix4(), forkFrame=new Matrix4(), rearFrame=new Matrix4();
  const rootInv=new Matrix4(), lineDefs=[];
  const st=(point,slack)=>({point,frame:steerFrame,slack});
  const fork=point=>({point,frame:forkFrame});
  const rear=point=>({point,frame:rearFrame});
  const fx=point=>({point});
  const armLocal=p=>p.clone().sub(L.pivot).applyAxisAngle(Z,-ctx.armAngle);
  const add=(id,name,group,guide,radius,description,explode)=>{
    const line=flexibleLine(guide,radius,b);
    const frames=new Set(guide.map(({frame})=>frame));
    lineDefs.push({line,steer:frames.has(steerFrame),fork:frames.has(forkFrame),rear:frames.has(rearFrame)});
    part(id,name,group,line.mesh,explode,description,'Reinforced rubber and steel',.051);
  };
  const stationary=(id,name,group,pts,radius,desc,explode)=>{
    part(id,name,group,solid(pts,radius),explode,desc,'Reinforced rubber and steel',.063);
  };

  const abs=modulator(part);
  const splitter=V(1.335,.857);
  const feedPort=splitter.clone().add(V(-.007,.014,0));
  const rightPort=splitter.clone().add(V(.003,-.012,.011));
  const leftPort=splitter.clone().add(V(.003,-.006,-.013));
  part('front_brake_hose_joint','Front brake hose junction','brakes',
    batch(box(.025,.025,.027,.004,M.castAlu,splitter),
      solid([V(1.291,.825),V(1.321,.846),splitter],.005,M.blackSteel),
      ...[feedPort,rightPort,leftPort].map(p=>solid([splitter,p],.0055,M.zincBolt))),
    [.33,.11,.29],'Lower yoke junction distributes the ABS-controlled feed to both front calipers.',
    'Alloy and plated steel',.081,steered);

  add('front_master_hose','Front master cylinder to ABS','brakes',
    [st(right.port),st(V(1.155,1.070,.212)),st(V(1.145,1.068,.118)),
      fx(V(1.130,1.031,.066)),fx(V(1.102,.950,.028)),fx(V(1.059,.877,.052)),fx(V(.927,.794,.082)),
      fx(V(.773,.696,.049)),fx(V(.723,.655,-.057)),fx(abs.inFront)],
    .0036,'Pressure feed from the handlebar master cylinder to the ABS modulator.',[.26,.19,.31]);
  add('front_abs_output','ABS to front brake junction','brakes',
    [fx(abs.outFront),fx(V(.702,.669,-.065)),fx(V(.835,.756,.039)),fx(V(1.025,.825,.055)),
      fx(V(1.138,.778,.026)),fx(V(1.201,.767,.052)),fx(V(1.242,.773,.070)),
      fx(V(1.293,.810,.054)),st(V(1.361,.839,-.008)),st(feedPort)],
    .0035,'ABS return path to the yoke-mounted front brake junction.',[.24,.15,.32]);

  for (const s of [-1,1]) {
    const isLeft=s<0, side=isLeft?'left':'right';
    const fitting=isLeft?ctx.frontLeftCaliperLocal:ctx.frontRightCaliperLocal;
    const top=[st(isLeft?leftPort:rightPort),st(V(1.336,.849,s*.066)),st(V(1.325,.849,s*.137))];
    const slack={axis:V(-.4226,0,s*.60),gain:.32};
    add('front_brake_hose_'+side,'Front caliper hose ('+side+')','brakes',
      [...top,st(V(1.298,.757,s*.160)),st(V(1.302,.684,s*.162)),st(V(1.307,.580,s*.171),slack),
        fork(ctx.toSteer(V(1.333,.420,s*.146))),fork(fitting)],
      .0034,'Caliper branch flexes as its fork slider compresses.',[.34,.04,s*.40]);
  }
  rearReservoir(part,L);
  stationary('rear_master_hose','Rear master cylinder to ABS','brakes',
    [L.rearMaster,V(.552,.408,.171),V(.573,.459,.171),V(.576,.516,.149),V(.609,.584,.095),
      V(.620,.648,.024),V(.647,.651,-.037),abs.inRear],
    .0035,'Rear master pressure line feeds the rear channel of the ABS modulator.',[.00,.16,.28]);
  add('rear_brake_hose','ABS to rear caliper','brakes',
    [fx(abs.outRear),fx(V(.614,.671,-.026)),fx(V(.600,.631,.077)),fx(V(.560,.550,.119)),
      fx(V(.509,.502,.121)),rear(armLocal(V(.420,.482,.119))),rear(armLocal(V(.287,.474,.118))),
      rear(armLocal(V(.169,.456,.117))),rear(armLocal(V(.084,.439,.121))),rear(ctx.rearCaliperLocal)],
    .0035,'Rear ABS outlet feeds the swingarm-mounted caliper.',[-.21,.14,.38]);

  add('clutch_cable','Clutch Bowden cable','controls',
    [st(left.port),st(V(1.172,1.081,-.226)),st(V(1.146,1.071,-.125)),
      fx(V(1.129,1.023,-.053)),fx(V(1.105,.954,-.020)),fx(V(1.081,.878,-.008)),fx(V(1.059,.821,.052)),
      fx(V(1.024,.754,.118)),fx(V(.982,.679,.133)),fx(V(.917,.617,.134)),
      fx(V(.833,.578,.133)),fx(V(.805,.515,.148)),fx(V(.775,.481,.156))],
    .0034,'Bowden cable crosses the headstock to the right-hand clutch release arm.',[.08,.14,-.34]);
  const loom=V(.990,.793,-.064);
  for (const [s,pod] of [[-1,left],[1,right]]) {
    add('switch_loom_'+(s<0?'left':'right'),'Handlebar switch loom','electrical',
      [st(pod.switchPort),st(V(1.158,1.091,s*.232)),st(V(1.170,1.079,s*.106)),
        fx(V(1.117,1.022,s*.055)),fx(V(1.113,.948,s*.021)),fx(V(1.055,.879,s*.023)),fx(loom.clone().setZ(s*.064))],
      .0031,'Switch and interlock wiring in a flexible steering service loop.',[.11,.16,s*.24]);
  }
  add('throttle_loom','Ride-by-wire throttle lead','electrical',
    [st(right.throttlePort),st(V(1.155,1.094,.282)),st(V(1.171,1.087,.122)),
      fx(V(1.123,1.027,.059)),fx(V(1.108,.950,.019)),fx(V(1.063,.878,.040)),fx(V(1.001,.806,.060))],
    .0031,'Signal lead from the electronic throttle sensor to the main harness.',[.15,.18,.28]);

  const probe=(key,parent,p)=>{
    const o=b.partById.get(key+'_abs_sensor').object;
    if (o.parent!==parent) throw new Error('F 900 XR '+key+' wheel sensor has an unexpected carrier');
    return p.multiply(o.scale).applyQuaternion(o.quaternion).add(o.position);
  };
  const frontProbe=probe('front',forkSlider,V(.032,-.021,-.021));
  const rearProbe=probe('rear',swingarm,V(.006,.006,.003));
  add('front_abs_sensor_lead','Front ABS pickup lead','electrical',
    [fx(abs.loom),fx(V(.668,.654,-.129)),fx(V(.836,.757,-.113)),fx(V(.988,.794,-.058)),fx(V(1.098,.804,-.043)),
      fx(V(1.172,.774,-.042)),fx(V(1.243,.765,-.067)),fx(V(1.298,.804,-.054)),
      st(V(1.359,.844,-.027)),st(V(1.343,.849,-.096)),st(V(1.322,.834,-.150)),st(V(1.295,.761,-.170)),st(V(1.311,.582,-.178)),
      fork(ctx.toSteer(V(1.414,.418,-.152))),fork(ctx.toSteer(V(1.483,.369,-.132))),fork(frontProbe)],
    .0021,'Fork-mounted wheel speed pickup with a service loop and left slider clips.',[.31,.13,-.30]);
  add('rear_abs_sensor_lead','Rear ABS pickup lead','electrical',
    [fx(abs.loom),fx(V(.611,.595,-.089)),fx(V(.551,.570,.060)),fx(V(.521,.560,.120)),fx(V(.498,.517,.111)),
      rear(armLocal(V(.380,.487,.110))),rear(armLocal(V(.238,.470,.108))),
      rear(armLocal(V(.099,.454,.113))),rear(rearProbe)],
    .0021,'Rear wheel speed lead follows the swingarm on separate clips.',[-.19,.12,.27]);
  stationary('meter_loom','Instrument harness','electrical',
    [V(1.292,1.095,0),V(1.303,1.045,-.012),V(1.292,.991,-.014),V(1.285,.923,-.017),
      V(1.241,.919,-.012),V(1.215,.910,-.045),V(1.167,.846,-.048),V(1.125,.817,-.040),loom],
    .0042,'Fixed instrument plug and front carrier harness.',[.28,.19,-.18]);

  let steer,frontTravel,rearTravel,initialized=false;
  return {update(s) {
    const steerMoved=steer!==s.steer, forkMoved=steerMoved||frontTravel!==s.frontTravel,
      rearMoved=rearTravel!==s.rearTravel;
    if (initialized&&!forkMoved&&!rearMoved) return;
    steer=s.steer; frontTravel=s.frontTravel; rearTravel=s.rearTravel;
    b.root.updateWorldMatrix(true,false);
    rootInv.copy(b.root.matrixWorld).invert();
    const transfer=(node,target)=>{
      node.updateWorldMatrix(true,false);
      target.multiplyMatrices(rootInv,node.matrixWorld);
    };
    if (steerMoved||!initialized) transfer(steered,steerFrame);
    if (forkMoved||!initialized) transfer(forkSlider,forkFrame);
    if (rearMoved||!initialized) transfer(swingarm,rearFrame);
    for (const {line,steer,fork,rear} of lineDefs) {
      if (!initialized || (steer && steerMoved) || (fork && forkMoved) || (rear && rearMoved)) line.update();
    }
    initialized=true;
  }};
}
