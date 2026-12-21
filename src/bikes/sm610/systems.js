import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { ENGINE_CONNECTIONS } from './engine.js';
import { sm610ExhaustRoutes, sm610HeaderBendRadius } from './workshop.js';

function exhaust(ctx) {
  const { part } = ctx;
  for (const [id,label,sign] of [
    ['header_left','Left exhaust header',-1], ['header_right','Right exhaust header',1],
  ]) {
    const pipe = P.headerPipe(sm610ExhaustRoutes[id], .0165, { bendRadius: sm610HeaderBendRadius });
    part(id,label,'exhaust',pipe,[.31,-.02,sign*.35],
      'One of two primary pipes feeding the single high silencer.','Stainless steel',.85);
  }
  const inlet = new THREE.Vector3(...sm610ExhaustRoutes.collector.at(-1)), outlet = V(-.12,.875,-.15);
  const mid = P.headerPipe(sm610ExhaustRoutes.collector,
    .023,{flange:false,tint:false,material:M.stainless});
  if (ctx.C.reference === 'road') {
    // Keep the sleeve with the stock collector when changing the exhaust.
    const wrap = new THREE.MeshStandardMaterial({color:0xe9dcc0,roughness:.96});
    const route = P.splinePath(mid.userData.path,48);
    const sleeve = new THREE.Mesh(P.sweepGeometry(P.circlePoints(.025,16),route,{
      hollow:.0018,scale:route.map((_,i)=>i%2 ? 1 : .965),creaseAngle:180,
    }),wrap);
    sleeve.name = 'heatWrap';
    mid.add(sleeve);
    const guard = P.shell([[.642,.481,-.173],[.583,.493,-.187],[.538,.526,-.189],[.486,.573,-.187]],
      {width:[.036,.084,.085,.045],up:[0,0,-1],thickness:.003,crown:.009,lip:.009,
        material:new THREE.MeshStandardMaterial({color:ctx.C.primary}),samples:16,across:8});
    guard.name='heatGuard';
    mid.add(guard);
    for(const [x,y] of [[.592,.49],[.515,.547]]) {
      mid.add(P.tube([[x,y,-.178],[x,y,-.201]],.005,{material:M.zincBolt,segments:1,radial:8}));
    }
  }
  part('collector','Exhaust collector','exhaust',mid,[-.12,.04,-.44],
    'Two-into-one collector with a threaded oxygen sensor port.','Stainless steel',.69);
  const sensor = batch(at(P.bolt({d:.018,len:.028}),.542,.516,-.182),
    P.hose([[.542,.516,-.178],[.551,.519,-.208],[.613,.59,-.163],[.678,.731,-.099]],.0036,{clamps:false}));
  part('lambda_sensor','Lambda sensor','electrical',sensor,[.09,.21,-.56],
    'Measures residual oxygen for closed-loop fuelling.','Ceramic and steel',.09);
  const dia = .121;
  const can = P.muffler({length:inlet.distanceTo(outlet)-dia*.97-.08,dia,shape:'oval',
    sparkArrestor:false,inletDia:.046,outletDia:.036,material:new THREE.MeshStandardMaterial({color:0xc2c4c6,metalness:.65,roughness:.36})});
  can.quaternion.setFromUnitVectors(V(1,0),inlet.clone().sub(outlet).normalize());
  can.position.copy(outlet).sub(can.userData.outlet.pos.clone().applyQuaternion(can.quaternion));
  ctx.exhaustOutlet = outlet;
  can.add(P.rectTube([[-.06,.049,0],[-.06,.083,.045],[-.06,.093,.077]],.021,.028,
    {material:M.castAlu,up:[1,0,0]}));
  part('muffler','High-mounted silencer','exhaust',can,[-.32,.2,-.55],
    'Single oval left-side can with tapered ends and riveted seams.','Stainless steel',4.4);
}

export function buildSystems(ctx) {
  const { part, steered } = ctx;
  exhaust(ctx);
  part('airbox','Air cleaner housing','fuel',at(P.airbox({w:.194,h:.163,d:.184,snorkel:false}),.344,.763),
    [-.18,.37,.11],'Under-seat intake plenum and filter access cover.','Polypropylene',.82);
  part('intake_boot','Airbox duct','fuel',P.intakeBoot([.439,.763,0], ENGINE_CONNECTIONS.intake,
    {r:.036,rEnd:.0265,via:[[.493,.749,.08],[.574,.742,.065]]}),[.02,.29,.26],
    'Flexible duct around the shock to the Mikuni intake.','Rubber',.18);
  for (const s of [-1,1]) {
    const side = s < 0 ? 'left' : 'right';
    const group = new THREE.Group();
    group.add(P.radiator({w:.103,h:.225,d:.037,filler:s>0}),
      at(P.radiatorGuard({w:.112,h:.174,material:M.blackPlastic}),0,0,.027));
    group.rotation.order = 'ZYX';
    group.rotation.set(0,Math.PI/2,.287);
    part('radiator_'+side,'Radiator ('+side+')','cooling',at(group,1.044,.789,s*.087),
      [.29,.17,s*.27],'Side-mounted aluminium core behind the radiator shroud.','Aluminium',.76);
    if (ctx.C.reference === 'track') continue;
    for (const front of [true,false]) {
      const lamp = P.turnSignal({facing:front ? 'front' : 'rear',stalk:.073,dia:.033});
      part((front?'front_':'rear_')+'signal_'+side,(front?'Front':'Rear')+' indicator ('+side+')',
        'electrical',at(s<0?P.mirrorZ(lamp):lamp,front ? 1.172 : -.294,front ? 1.065 : .887,s*(front ? .1 : .039)),
        [front ? .44 : -.51,.17,s*.36],'Flexible stalk and amber lens.','Rubber and polycarbonate',.08,front?steered:undefined);
    }
  }
  const fan = new THREE.Group();
  fan.add(P.tube([[-.019,0,0],[.017,0,0]],.017,{material:M.blackPlastic}));
  for (let i=0;i<7;i++) {
    const blade = at(P.roundedBox(.006,.041,.016,.002,{material:M.blackPlastic}),0,.032);
    blade.rotation.y=.6;
    const hub = new THREE.Group().add(blade);
    hub.rotation.x=i*2*Math.PI/7;
    fan.add(hub);
  }
  part('cooling_fan','Cooling fan','cooling',at(P.mergeByMaterial(fan),1.004,.787,.112),
    [.25,.24,.43],'Draws air through the right core at low speed.','Polyamide',.42);
  // Turn inboard below the radiator and behind the cradle to clear the header.
  const rightReturn = P.hose([
    [1.074,.689,.100],[1.076,.685,.063],[1.067,.660,.030],[1.042,.652,.023],
    [.984,.606,.024],[.945,.599,.067],[.896,.587,.061],
  ],.012);
  part('coolant_hoses','Radiator hoses','cooling',batch(
    P.hose([ENGINE_CONNECTIONS.coolant,[.96,.795,-.142],[.988,.891,-.127]],.013),
    P.hose([[1.014,.89,-.058],[.982,.866,0],[1.014,.89,.058]],.011),
    P.hose([[1.077,.689,-.103],[1.084,.631,-.068],[1.075,.634,.065],[1.076,.689,.102]],.012),
    rightReturn),[.35,.04,.18],
    'Pump connection, crossover and cylinder return.','Reinforced rubber',.34);
  part('battery','Starter battery','electrical',at(P.battery({w:.082,h:.104,d:.127}),.202,.737),
    [-.23,.31,.22],'Supplies the electric starter and injection system.','Lead-acid',3.3);
  part('ecu','Engine control unit','electrical',at(P.cdiBox(),.367,.761,.11),[-.21,.17,.46],
    'Controls injection and ignition timing.','Sealed electronics',.28);
  part('regulator','Regulator and rectifier','electrical',at(P.regulator(),.598,.701,.092),[.1,.18,.38],
    'Converts alternator output for the charging circuit.','Finned aluminium',.22);
  part('wire_loom','Main harness','electrical',P.wireLoom([[.235,.843,.045],[.362,.79,.096],
    [.573,.736,.094],[.65,.815,.117],[.837,.851,.075],[1.037,.942,.035]],{wires:3}),
    [.02,.43,.28],'Insulated supply and signal wires follow the frame backbone.','Copper and PVC',.48);
}
