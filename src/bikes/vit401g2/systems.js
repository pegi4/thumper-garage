import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { at,batch,V } from './layout.js';
import { X,Y,band,bolt,box,cable } from './systems-mesh.js';
import { buildCooling } from './systems-cooling.js';
import { buildExhaust } from './systems-exhaust.js';
import { buildIntake } from './systems-intake.js';

// 24A6151130 and 24A6151110. Hidden under-seat packaging and
// individual loom branches are estimates, not a workshop wiring diagram.
function electrics({part,L},fans,[motor,injector,pump,tmap]) {
  const battery=at(P.battery({w:.15,h:.098,d:.086}),.405,.621);
  battery.rotation.y=Math.PI/2;
  battery.getObjectByName('vent').removeFromParent();
  part('battery','ETZ-9-BS battery','electrical',batch(battery),[-.17,.43,.24],
    '12 V starter battery under the seat.','Lead-acid cells and polymer',2.92);
  part('battery_holder','Battery cradle and strap','electrical',batch(
    box(V(.405,.619),.098,.008,.157),
    box(V(.405,.722),.099,.006,.028,M.rubber),
    ...[-1,1].flatMap(s=>[
      box(V(.405+s*.0455,.65),.006,.067,.154),
      box(V(.405+s*.047,.695),.005,.06,.028,M.rubber),
      bolt(V(.405+s*.045,.725),Y,.005)])),
  [-.29,.26,.27],'Moulded support and retaining strap.','Polymer and rubber',.3);
  const relay=V(.483,.685,.042);
  part('starter_relay','Starter relay','electrical',batch(
    box(relay,.041,.035,.032),band(V(.483,.668,.042),Y,.023,.012,M.rubber),
    ...[-1,1].map(s=>bolt(V(.483+.011*s,.703,.042),Y))),
  [-.17,.22,.35],'Solenoid for the starter motor feed.','Metal and polymer',.11);
  const ecu=at(P.cdiBox({w:.089,h:.029,d:.084}),.296,.721);
  ecu.rotation.y=Math.PI;
  part('ecu','Engine control unit','electrical',batch(ecu,
    box(V(.279,.736),.04,.001,.04,M.aluminum,.0004)),
  [-.36,.27,-.11],'Engine management for ignition, throttle and injection.','Electronics',.28);
  const regulator=at(P.regulator({material:M.blackCastAlu,fins:9}),.918,.699,.134);
  regulator.rotation.z=Math.PI/2;
  part('regulator','Regulator and rectifier','electrical',batch(regulator,
    ...[-1,1].map(s=>bolt(V(.918,.699+s*.0425,.13)))),
  [.24,.28,.33],'Finned heat sink behind the right tank spoiler.','Aluminium and electronics',.24);
  const cap=V(.901,.671), coil=V(.91,.695);
  part('ignition_coil','Ignition coil and cover','electrical',batch(
    band(cap,V(.24,.97),.013,.028,M.rubber),box(coil,.039,.028,.034,M.blackPlastic,.008),
    box(V(.91,.694,-.021),.022,.016,.018),bolt(V(.922,.709),Y,.005)),
  [.08,.44,-.16],'Coil above the central spark plug with a sealed connector.','Resin and copper',.16);
  // The headstock tab and concealed wiring are estimated. Keep the strap
  // separate from the pressed horn so it can be inspected independently.
  const horn=at(P.horn({dia:.058}),1.009,.694);
  const bracket=horn.getObjectByName('bracket');
  bracket.removeFromParent();
  bracket.position.add(horn.position);
  part('horn','Disc horn','electrical',horn,[.34,.14,-.24],
    'Forward-facing electric horn above the radiator.','Pressed steel',.16);
  part('horn_bracket','Horn bracket','frame',batch(bracket,
    band(V(.979,.694),X,.006,.009,M.steel),
    band(V(.977,.734),X,.007,.012,M.blackSteel),
    bolt(V(.983,.734),X,.008),
    cable([V(.973,.734),V(.977,.746,-.064),V(.984,.758,-.085)],.006,M.blackSteel)),
  [.06,.26,-.23],'Spring strap attached to the frame tab beneath the steering head.','Steel',.05);
  const spine=[V(.349,.715),V(.402,.693,-.092),V(.514,.654,-.092),
    V(.628,.618,-.102),V(.731,.621,-.109),V(.83,.658,-.105),V(.93,.68,-.08),
    L.headTop.clone().add(V(.014,-.106,-.051))];
  const branches=[
    [spine[0],V(.243,.754,-.078),V(.081,.792,-.074),V(-.105,.814,-.042)],
    [spine[2],V(.47,.67,-.049),relay],[spine[3],tmap],[spine[4],motor],
    [spine[4],V(.701,.682,-.076),pump],[spine[4],V(.765,.659,-.04),injector],
    [spine[6],V(.963,.680,-.035),V(.982,.690,-.012)],
    [spine[6],coil],[spine[6],V(.957,.701),V(.947,.699,.134)],
    [spine[5],V(.832,.685,.026),V(.855,.596,.093)],
    [spine[6],V(.967,.67,.068),V(.935,.584,.105)],
    ...fans.map(p=>[spine[6],V(.971,.688,p.z),p]),
  ];
  part('wire_loom','Main wiring loom','electrical',batch(cable(spine,.005),
    ...branches.map(route=>cable(route,.0025))),[-.07,.31,-.43],
  'Wrapped harness branching to EFI, ignition, lambda probes, cooling fans and tail.',
  'Insulated copper',.57);
  part('main_harness','Battery and starter cables','electrical',batch(
    cable([V(.405,.729,.054),V(.444,.731,.061),V(.472,.704,.042)],.004,M.wireRed),
    cable([V(.494,.704,.042),V(.525,.634,.012),V(.602,.538,.011),V(.688,.505,-.019),
      V(.739,.478,-.04)],.004),
    cable([V(.405,.729,-.054),V(.477,.696,-.081),V(.542,.608,-.094),V(.609,.477,-.063)],.004)),
  [-.1,.11,-.37],'Battery feed, starter cable and engine ground.','Insulated copper',.23);
}

export function buildSystems(ctx) {
  buildExhaust(ctx);
  electrics(ctx,buildCooling(ctx),buildIntake(ctx));
  ctx.exhaustOutlet=ctx.L.outlet;
}
