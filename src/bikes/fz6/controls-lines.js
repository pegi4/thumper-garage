import { CatmullRomCurve3, DynamicDrawUsage, Matrix4, Mesh, TubeGeometry } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { at, batch, V } from './layout.js';

const X = V(1,0), Y = V(0,1), Z = V(0,0,1);
const box = (w,h,d,r,material,p) => at(P.roundedBox(w,h,d,r,{material,segments:1}),...p.toArray());
const solidTube = (points,r,material=M.rubber) => P.tube(points,r,{material,radial:8,segments:(points.length-1)*5});

// Root-local hose buffers with fixed topology. Each centre moves with its own
// attachment instead of scaling a rigid mesh between moving fittings.
function flexibleLine(guides,radius) {
  const radial = 6, segments = (guides.length-1)*5;
  const points = guides.map(({point}) => point.clone());
  const curve = new CatmullRomCurve3(points);
  const geometry = new TubeGeometry(curve,segments,radius,radial);
  const position = geometry.attributes.position.setUsage(DynamicDrawUsage);
  const normal = geometry.attributes.normal.setUsage(DynamicDrawUsage);
  const centres = Array.from({length:segments+1},() => V(0,0));
  const ring = Array.from({length:radial+1},(_,j) => [Math.cos(j*2*Math.PI/radial),Math.sin(j*2*Math.PI/radial)]);
  const tangent = V(0,0), side = V(0,0), up = V(0,0), n = V(0,0);
  const mesh = new Mesh(geometry,M.rubber);
  return {mesh,update() {
    guides.forEach(({point,matrix},i) => {
      points[i].copy(point);
      if (matrix) points[i].applyMatrix4(matrix);
    });
    for (let i=0;i<=segments;i++) curve.getPoint(i/segments,centres[i]);
    for (let i=0;i<=segments;i++) {
      const centre = centres[i];
      tangent.copy(centres[Math.min(segments,i+1)]).sub(centres[Math.max(0,i-1)]).normalize();
      if (i === 0) side.crossVectors(Math.abs(tangent.z)<.94 ? Z : X,tangent);
      // Transport a ring axis along the spline so the seam cannot abruptly twist.
      side.addScaledVector(tangent,-side.dot(tangent)).normalize();
      up.crossVectors(tangent,side);
      for (let j=0;j<=radial;j++) {
        const k = i*(radial+1)+j, [u,v] = ring[j];
        n.copy(side).multiplyScalar(-u).addScaledVector(up,v);
        normal.setXYZ(k,n.x,n.y,n.z);
        position.setXYZ(k,centre.x+radius*n.x,centre.y+radius*n.y,centre.z+radius*n.z);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
    geometry.computeBoundingSphere();
    mesh.userData.guides = points;
  }};
}

function rearReservoir({part,L}) {
  const bottom = V(.395,.493,.170);
  const reservoir = at(batch(
    P.lathe([[0,0],[.011,0],[.016,.005],[.016,.029],[.0145,.031],[0,.031]],
      {material:plastic('#ded9bd'),segments:28}),
    P.lathe([[0,.030],[.017,.030],[.018,.034],[.018,.040],[.015,.043],[0,.043]],
      {material:M.blackPlastic,segments:28})),...bottom.toArray());
  const inlet = L.rearMaster.clone().add(V(-.011,-.013,.003));
  part('rear_brake_reservoir','Rear brake fluid reservoir','brakes',batch(reservoir,
    solidTube([bottom,V(.399,.475,.172),V(.418,.460,.181),inlet],.0048),
    solidTube([inlet,L.rearMaster.clone().add(V(0,-.013))],.005,M.zincBolt),
    box(.038,.004,.015,.002,M.blackSteel,V(.385,.519,.168)),
    box(.012,.025,.009,.002,M.blackSteel,V(.370,.532,.168)),
    ...[.496,.477].map((y,i) => at(P.lathe([[.0045,-.0017],[.006,-.0017],[.006,.0017],[.0045,.0017]],
      {material:M.zincBolt,segments:16}),.396+.003*i,y,.170+.002*i))),
  [-.11,.22,.33],'Remote translucent reservoir, cap, mounting tab and gravity feed to the rear brake pump.',
  'Polymer, rubber and steel',.084);
}

export function buildLines(ctx,left,right) {
  const {b,L,part,steered} = ctx;
  const {forkSlider,swingarm} = b.rig;
  const steerToRoot = new Matrix4(), forkToRoot = new Matrix4(), armToRoot = new Matrix4();
  const rootInverse = new Matrix4();
  const st = point => ({point,matrix:steerToRoot});
  const fork = point => ({point,matrix:forkToRoot});
  const arm = point => ({point,matrix:armToRoot});
  const fixed = point => ({point});
  const lines = [];
  const add = (id,name,group,guide,radius,description,explode) => {
    const matrices = new Set(guide.map(({matrix})=>matrix));
    const line = flexibleLine(guide,radius);
    lines.push({line,steer:matrices.has(steerToRoot),fork:matrices.has(forkToRoot),arm:matrices.has(armToRoot)});
    part(id,name,group,line.mesh,explode,description,'Reinforced rubber',.075);
  };

  const split = V(1.274,.792,.092);
  const feedPort = split.clone().add(V(-.005,.014,0));
  const rightPort = split.clone().add(V(.003,-.014,.004));
  const leftPort = split.clone().add(V(.003,-.006,-.014));
  const mount = V(1.241,.799,.092);
  const splitter = batch(box(.025,.025,.026,.004,M.castAlu,split),
    solidTube([mount,split],.006,M.blackSteel),
    ...[feedPort,rightPort,leftPort].map(p => solidTube([p,split],.0062,M.zincBolt)));
  part('front_brake_hose_joint','Front brake hose splitter','brakes',splitter,[.32,.11,.29],
    'Three-way junction divides the right-hand master-cylinder feed between two front calipers.',
    'Aluminium and plated steel',.094,steered);
  add('front_master_hose','Front master-cylinder feed hose','brakes',
    [st(right.port),st(V(1.138,1.005,.163)),st(V(1.181,.952,.178)),st(V(1.198,.900,.161)),st(V(1.243,.834,.118)),st(feedPort)],
    .0037,'Flexible hose from the integral front master cylinder to the yoke-mounted splitter.',[.35,.17,.35]);

  for (const s of [-1,1]) {
    const leftSide = s < 0, side = leftSide ? 'left' : 'right';
    const fitting = leftSide ? ctx.frontLeftCaliperLocal : ctx.frontRightCaliperLocal;
    const top = leftSide ? [st(leftPort),st(V(1.276,.761,.043)),st(V(1.275,.752,-.086))]
      : [st(rightPort),st(V(1.302,.712,.158))];
    // The bowed middle of each hose pays out as the sliders droop. Under full
    // compression the loop remains outside the slider and upstream of the mudguard.
    const bottomGuide = ctx.toSteer(V(1.310,.468,s*.135));
    add('front_brake_hose_'+side,'Front brake hose ('+side+')','brakes',
      [...top,st(V(1.274,.663,s*.157)),st(V(1.253,.565,s*.177)),fork(bottomGuide),fork(fitting)],
      .0035,'Non-ABS branch feeds the floating caliper through a flexible suspension loop.',[.36,.06,s*.42]);
  }
  rearReservoir(ctx);
  const rearFitting = ctx.rearCaliperLocal;
  const armLocal = p => p.clone().sub(L.pivot).applyAxisAngle(Z,-ctx.armAngle);
  add('rear_brake_hose','Rear hydraulic brake hose','brakes',
    [fixed(L.rearMaster),fixed(V(.448,.454,.218)),fixed(V(.381,.484,.212)),
      arm(armLocal(V(.328,.495,.212))),arm(armLocal(V(.181,.471,.205))),
      arm(armLocal(V(.082,.445,.180))),arm(rearFitting)],
    .0035,'Rear master-cylinder banjo feeds the swingarm-mounted caliper directly.',[-.19,.12,.43]);

  add('clutch_cable','Clutch cable','controls',
    [st(left.port),st(V(1.014,1.056,-.180)),st(V(1.047,1.045,-.181)),st(V(1.060,1.007,-.126)),
      fixed(V(1.036,.952,-.071)),fixed(V(1.027,.915,-.046)),fixed(V(1.032,.877,.044)),
      fixed(V(1.047,.852,.178)),fixed(V(1.054,.764,.199)),fixed(V(1.017,.721,.198)),fixed(V(.919,.628,.219)),fixed(V(.858,.554,.224)),fixed(V(.812,.509,.220)),fixed(V(.767,.486,.198))],
    .0034,'Bowden cable from left lever to the right-side clutch release arm.',[.07,.15,-.35]);

  for (const [i,start] of right.throttlePorts.entries()) {
    const d = i*.011;
    add(i ? 'throttle_return_cable' : 'throttle_pull_cable',i ? 'Throttle closing cable' : 'Throttle opening cable','controls',
      [st(start),st(V(1.109,1.005,.168+d)),st(V(1.102,.949,.160+d)),fixed(V(1.054+d,.886-d,.139+d)),
        fixed(V(1.057,.890-d,.067+d)),fixed(V(1.054,.883-d*.50,-.052+d)),fixed(V(1.039+d*1.35,.875-d*.50,-.146-d*.45)),
        fixed(V(1.036+d,.791-d,-.190-d)),fixed(V(.986+d,.729-d,-.192-d)),fixed(V(.950,.660-d,-.174-d*.45)),
        fixed(V(.941,.646-d*1.17,-.127-d*.62)),fixed(i ? V(.911,.646,-.135) : V(.906,.662,-.131))],.003,
      'Twin-cable twist grip routes through the headstock wire guide to the linked Mikuni throttle shaft.',
      [.13,.20,.29+i*.04]);
  }
  for (const [s,side] of [[-1,left],[1,right]]) {
    add('switch_loom_'+(s<0?'left':'right'),(s<0?'Left':'Right')+' switch lead','electrical',
      [st(side.switchPort),st(V(1.048,1.005,s*.131)),st(V(1.081,.952,s*.064)),
        fixed(V(1.074,.869,s*.061)),fixed(V(1.027,.822,s*.054)),fixed(V(.967,.780,s*.041))],
      .0033,'Bound handlebar switch harness with a steering service loop at the headstock.',[.08,.14,s*.29]);
  }
  const harness = batch(solidTube([V(1.286,.958),V(1.288,.916,.027),V(1.244,.889,.013),V(1.211,.874,.012),V(1.191,.863,-.005),V(1.170,.863,-.012)],.005),
    box(.014,.019,.016,.002,M.blackPlastic,V(1.279,.934,.017)));
  part('meter_loom','Combination-meter lead','electrical',harness,[.28,.19,.18],
    'Fixed front-stay wiring from the meter connector to the cowling harness.','Copper and polymer',.052);

  let steer, front, rear;
  return {update(s) {
    const steerMoved = steer !== s.steer;
    const forkMoved = steerMoved || front !== s.frontTravel;
    const armMoved = rear !== s.rearTravel;
    if (!forkMoved && !armMoved) return;
    steer = s.steer;
    front = s.frontTravel;
    rear = s.rearTravel;
    b.root.updateWorldMatrix(true,false);
    rootInverse.copy(b.root.matrixWorld).invert();
    const transfer = (node,result) => {
      node.updateWorldMatrix(true,false);
      result.multiplyMatrices(rootInverse,node.matrixWorld);
    };
    if (steerMoved) transfer(steered,steerToRoot);
    if (forkMoved) transfer(forkSlider,forkToRoot);
    if (armMoved) transfer(swingarm,armToRoot);
    for (const line of lines) {
      if ((line.steer && steerMoved) || (line.fork && forkMoved) || (line.arm && armMoved)) line.line.update();
    }
  }};
}
