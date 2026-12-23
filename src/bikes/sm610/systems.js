import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { ENGINE_CONNECTIONS } from './engine.js';
import { panelShell, smoothClosed, sstep } from '../xr650r/surf.js';
import { sm610ExhaustRoutes, sm610HeaderBendRadius } from './workshop.js';

// Pointed amber blade on a black stalk (img-003), instead of a round lamp.
function bladeSignal(facing) {
  const outline = [[-.013,.002],[-.016,.012],[-.012,.032],[0,.056],[.012,.032],[.016,.012],[.013,.002]]
    .map(([y,z]) => [z,y]);
  const stalk = P.lathe([[0,0],[.009,0],[.009,.006],[.0065,.010],[.0065,.046],[0,.046]],
    {segments:14,axis:'z',material:M.rubber,name:'stalk'});
  const head = new THREE.Group();
  head.name = 'head';
  head.position.z = .043;
  for (const [name,material,depth,x] of [['housing',M.blackPlastic,.013,-.0065],['lens',M.lensAmber,.012,.006]]) {
    const blade = P.plate(P.filletPolygon(outline,.003,2),depth,{material,name,bevel:.0035});
    blade.geometry.rotateY(-Math.PI/2);
    blade.position.x = facing === 'front' ? x : -x;
    head.add(blade);
  }
  return new THREE.Group().add(stalk,head);
}

function exhaust(ctx) {
  const { part } = ctx;
  // Ridden stainless: warm brown-grey, not blue (img-003).
  const heated = new THREE.MeshStandardMaterial({color:0x9a8a7b,metalness:.75,roughness:.34});
  for (const [id,label,sign] of [
    ['header_left','Left exhaust header',-1], ['header_right','Right exhaust header',1],
  ]) {
    const pipe = P.headerPipe(sm610ExhaustRoutes[id], .0165, { bendRadius: sm610HeaderBendRadius, material: heated });
    part(id,label,'exhaust',pipe,[.31,-.02,sign*.35],
      'One of two primary pipes feeding the single high silencer.','Stainless steel',.85);
  }
  const inlet = new THREE.Vector3(...sm610ExhaustRoutes.collector.at(-1)), outlet = V(-.12,.875,-.15);
  const mid = P.headerPipe(sm610ExhaustRoutes.collector,
    .023,{flange:false,tint:false,material:M.stainless});
  const satin = new THREE.MeshStandardMaterial({color:0xc2c4c6,metalness:.65,roughness:.36});
  if (ctx.C.reference !== 'road') {
    // The factory pipe swells into the silencer and wears a brushed guard where the primaries meet.
    const route = P.splinePath(mid.userData.path,40);
    const swell = new THREE.Mesh(P.sweepGeometry(P.circlePoints(.0236,22),route,{
      scale:route.map((_,i)=>1+.62*sstep(.12,.8,i/(route.length-1))),creaseAngle:180}),satin);
    swell.name = 'silencerInletCone';
    mid.add(swell);
  }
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
  // The sensor screws into the top of the pipe (fiche 051023), inboard of the pressed guard.
  const plug = P.bolt({d:.018,len:.028});
  plug.rotation.x = -Math.PI/2;
  const sensor = batch(at(plug,.548,.542,-.150),
    P.hose([[.548,.556,-.150],[.551,.585,-.148],[.585,.635,-.134],[.612,.69,-.126],[.640,.742,-.112]],.0036,{clamps:false}));
  part('lambda_sensor','Lambda sensor','electrical',sensor,[.09,.21,-.56],
    'Measures residual oxygen for closed-loop fuelling.','Ceramic and steel',.09);
  // 120 mm high oval body (dimensions.json, photo.silencer_diameter). The cap ends in a short lip, not a stub.
  const dia = .121, tuck = .025;
  const can = P.muffler({length:inlet.distanceTo(outlet)-dia*.97-.08+tuck,dia,shape:'oval',
    sparkArrestor:false,bracket:false,inletDia:.076,outletDia:.044,material:satin,capMaterial:satin});
  const end = can.getObjectByName('outletPipe'), length = can.userData.length;
  end.scale.x = .5;
  end.position.x += tuck;
  can.userData.outlet.pos.x += tuck;
  can.add(P.loft([{pos:[-length/2+.014,0,0],w:dia*.742,h:dia*1.022,n:2.2},{pos:[-length/2-.002,0,0],w:dia*.742,h:dia*1.022,n:2.2}],
    {caps:'flat',samples:2,ring:40,material:satin}));
  can.quaternion.setFromUnitVectors(V(1,0),inlet.clone().sub(outlet).normalize());
  can.position.copy(outlet).sub(can.userData.outlet.pos.clone().applyQuaternion(can.quaternion));
  ctx.exhaustOutlet = outlet;
  can.add(P.rectTube([[-.06,.049,0],[-.06,.083,.045],[-.06,.093,.077]],.021,.028,
    {material:M.castAlu,up:[1,0,0]}));
  part('muffler','High-mounted silencer','exhaust',can,[-.32,.2,-.55],
    'Single oval left-side can with tapered ends and riveted seams.','Stainless steel',4.4);
  if (ctx.C.reference) return;

  const studs = (points,depth) => points.map(([x,y,z]) => P.tube([[x,y,z],[x,y,z-depth]],.0055,{material:M.stainless,segments:1,radial:8}));
  // Swallow-tailed plate where the primaries meet. Outline read from img-011, lowered to the modelled pipes.
  const front = new THREE.Group().add(new THREE.Mesh(panelShell(P.filletPolygon([[.938,.462],[.868,.511],[.922,.566],[.760,.604],
    [.690,.590],[.694,.535],[.775,.484],[.860,.462]],.008,3),(x,y)=>.181+.011*sstep(.82,.745,x)+.009*(1-((y-.535)/.072)**2),
    {thickness:.0022,roll:.008,flange:.003,side:-1,samples:72,rings:6,center:[.815,.535]}),satin),
    ...studs([[.820,.530,-.1895],[.738,.563,-.2005]],.0045));
  part('exhaust_guard_front','Front exhaust guard','exhaust',front,[.06,.02,-.62],
    'Pressed plate over the junction of the two primaries.','Stainless steel',.16);
  // Long pressed cover from the junction to the can, with three cooling louvres at the back.
  const cover = new THREE.Group().add(P.shell([[.780,.545,-.166],[.700,.535,-.172],[.620,.522,-.181],[.545,.532,-.186],[.475,.574,-.189],[.410,.608,-.191],[.342,.641,-.191]],
    {width:[.066,.076,.086,.090,.098,.106,.110],up:[0,0,-1],thickness:.0022,crown:.013,lip:[.020,.016,.011,.014,.022,.024,.022],lipWidth:.42,material:satin,samples:38,across:14}));
  for (const [x,y] of [[.398,.614],[.382,.622],[.366,.630]]) cover.add(P.tube([-.72,-.36,0,.36,.72].map(u=>
    [x+.047*u*.46,y+.047*u*.888,-.1922-.013*(1-u*u)+(Math.abs(u)>.6?.0022:0)]),.0021,{material:M.blackPlastic,segments:10,radial:6}));
  part('exhaust_guard_pipe','Exhaust pipe guard','exhaust',cover,[-.10,.10,-.60],
    'Pressed heat guard with cooling louvres over the connecting pipe.','Stainless steel',.31);
  const rear = new THREE.Group();
  rear.quaternion.copy(can.quaternion);
  rear.position.copy(can.position);
  rear.add(P.shell([[.215,-.004,-.0285],[.10,-.004,-.0285],[.012,-.004,-.0285]],{width:[.100,.112,.092],up:[0,0,-1],
    thickness:.002,crown:.021,lip:.004,material:satin,samples:12,across:12}),...studs([[.115,-.022,-.040],[.055,.012,-.040]],.0135));
  part('silencer_guard','Silencer guard','exhaust',rear,[-.24,.14,-.70],
    'Riveted plate over the front of the can, half covered by the flared side cover.','Stainless steel',.18);
}

export function buildSystems(ctx) {
  const { part, steered } = ctx;
  exhaust(ctx);
  const airbox = at(P.airbox({w:.126,h:.125,d:.184,snorkel:false}),.379,.790);
  // Right-hand filter lid between the tank, the frame post and the side cover (contour from img-005).
  const lid = new THREE.Mesh(panelShell(P.filletPolygon([[.735,.742],[.60,.770],[.48,.760],[.315,.742],[.385,.690],
    [.470,.612],[.533,.556],[.580,.554],[.632,.596],[.742,.640],[.752,.680]],.012,3),(x,y)=>.120+.013*sstep(.755,.70,y)*sstep(.36,.46,x)
      -.0035*sstep(.012,0,Math.abs(y-(.60+(.62-x)*.62)))*sstep(.40,.44,x)*sstep(.60,.49,x),
    {thickness:.003,roll:.004,flange:.012,samples:72,rings:9,center:[.55,.665]}),M.blackPlastic);
  lid.name = 'filterLid';
  airbox.add(at(lid,-.379,-.790));
  part('airbox','Air cleaner housing','fuel',airbox,
    [-.18,.37,.11],'Under-seat intake plenum with its large black filter lid on the right.','Polypropylene',.82);
  part('intake_boot','Airbox duct','fuel',P.intakeBoot([.439,.763,0], ENGINE_CONNECTIONS.intake,
    {r:.036,rEnd:.0265,via:[[.493,.749,.08],[.574,.742,.065]]}),[.02,.29,.26],
    'Flexible duct around the shock to the Mikuni intake.','Rubber',.18);
  for (const s of [-1,1]) {
    const side = s < 0 ? 'left' : 'right';
    const group = new THREE.Group();
    group.add(P.radiator({w:.103,h:.225,d:.037,filler:s>0}),
      at(P.radiatorGuard({w:.112,h:.174,material:M.blackPlastic}),0,0,.027));
    group.scale.x = .92; // Side outlets end inside the tank covers.
    group.rotation.order = 'ZYX';
    group.rotation.set(0,Math.PI/2,.287);
    part('radiator_'+side,'Radiator ('+side+')','cooling',at(group,1.044,.789,s*.087),
      [.29,.17,s*.27],'Side-mounted aluminium core behind the radiator shroud.','Aluminium',.76);
    if (ctx.C.reference === 'track') continue;
    for (const front of [true,false]) {
      const lamp = bladeSignal(front ? 'front' : 'rear');
      part((front?'front_':'rear_')+'signal_'+side,(front?'Front':'Rear')+' indicator ('+side+')',
        'electrical',at(s<0?P.mirrorZ(lamp):lamp,front ? 1.118 : -.244,front ? 1.078 : .902,s*(front ? .098 : .036)),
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
  part('cooling_fan','Cooling fan','cooling',at(P.mergeByMaterial(fan),1.004,.787,.092),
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
  part('battery','Starter battery','electrical',at(P.battery({w:.082,h:.104,d:.127}),.236,.774),
    [-.23,.31,.22],'Supplies the electric starter and injection system.','Lead-acid',3.3);
  part('ecu','Engine control unit','electrical',at(P.cdiBox(),.367,.761,.11),[-.21,.17,.46],
    'Controls injection and ignition timing.','Sealed electronics',.28);
  part('regulator','Regulator and rectifier','electrical',at(P.regulator(),.598,.701,.092),[.1,.18,.38],
    'Converts alternator output for the charging circuit.','Finned aluminium',.22);
  part('wire_loom','Main harness','electrical',P.wireLoom([[.235,.843,.045],[.362,.79,.096],
    [.573,.736,.094],[.65,.815,.117],[.837,.851,.075],[1.037,.942,.035]],{wires:3}),
    [.02,.43,.28],'Insulated supply and signal wires follow the frame backbone.','Copper and PVC',.48);
}
