import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, at, batch } from './layout.js';
import { Y, Z, axis, bolt, box, line, radial } from './systems-mesh.js';
import { buildCooling, coolantSensorPlug } from './systems-cooling.js';
import { buildExhaust, lambdaPlugs } from './systems-exhaust.js';
import { buildIntake, pumpPlug } from './systems-intake.js';

const nylon = plastic('#292a2b');
const batteryBase = V(.402,.603);
const batteryDimensions = [.150,.095,.113];
const [w,h] = batteryDimensions;
const positive = batteryBase.clone().add(V(-w*.36,h+.010));
const negative = batteryBase.clone().add(V(w*.36,h+.010));
const relay = V(.476,.668,-.091);
const relayContacts = [-1,1].map(s => relay.clone().add(V(.011*s,.017)));
const ecu = V(.514,.676,.040);
const ecuPlugs = [V(.537,.676,.010),V(.537,.676,.070)];
const fusePlug = V(.472,.704,.086);
const regulatorPlug = V(.372,.633,.116);
const starterSeat = V(.844,.508,-.040);
const engineEarth = V(.814,.491,.085);

function electricalBoxes(part) {
  const battery = at(P.battery({ w,h,d:batteryDimensions[2] }),...batteryBase.toArray());
  const vent = battery.getObjectByName('vent');
  vent.geometry.dispose();
  battery.remove(vent);
  const accumulator = batch(battery);
  accumulator.userData.terminals = { positive,negative };
  part('battery','12 V / 12 Ah AGM battery','electrical',accumulator,[-.10,.38,-.27],
    'Sealed LTX12 battery sits under the rider seat, with capped posts at the top.',
    'Lead, acid mat and polymer',3.65);
  // Stop the tray floor short of the spring at full compression.
  const tray = batch(
    box(.138,.006,.132,.003,nylon,[.389,.600,0]),
    ...[-1,1].flatMap(s => [
      box(.157,.037,.005,.002,nylon,[.402,.614,s*.062]),
      box(.028,.005,.054,.003,M.darkSteel,[.402,.600,s*.090]),
      bolt(V(.402,.607,s*.101),Y,.006)]),
    box(.006,.051,.129,.003,nylon,[.324,.626,0]),
    box(.027,.005,.130,.003,nylon,[.405,.701,0]),
    ...[-1,1].map(s => box(.021,.065,.005,.002,nylon,[.405,.672,s*.062])),
    box(.025,.010,.030,.003,nylon,[.414,.702,.062]),
    bolt(V(.416,.709,.057),Y,.005));
  part('battery_holder','Battery box and hold-down','electrical',tray,[-.11,.25,.30],
    'Moulded support and removable cross strap retain the battery under the seat.',
    'Polymer and steel',.39);
  part('starter_relay','Starter solenoid relay','electrical',batch(
    box(.043,.027,.035,.005,nylon,relay.toArray()),
    box(.053,.010,.041,.004,M.rubber,relay.clone().add(V(0,-.015)).toArray()),
    ...relayContacts.map(p => bolt(p,Y,.007))),
  [-.10,.24,-.34],'Two heavy-current studs switch the starter feed from the battery.','Copper and polymer',.11);
  const module = batch(
    box(.059,.026,.097,.005,nylon,ecu.toArray()),
    box(.053,.004,.090,.004,M.aluminum,ecu.clone().add(V(0,.014)).toArray()),
    ...ecuPlugs.map(p => box(.022,.021,.029,.003,M.blackPlastic,p.toArray())),
    ...[-1,1].map(s => box(.062,.004,.007,.002,M.rubber,ecu.clone().add(V(0,-.013,s*.043)).toArray())));
  module.userData.connectors = ecuPlugs;
  part('ecu','BMS-ME engine management module','electrical',module,[.02,.37,.31],
    'Sealed engine controller with two multipin connectors for injection, ignition and sensor wiring.',
    'Aluminium, polymer and electronics',.29);
  part('fuse_box','Fuse carrier and supply relay','electrical',batch(
    box(.036,.024,.044,.005,nylon,fusePlug.toArray()),
    box(.036,.008,.046,.004,M.blackPlastic,fusePlug.clone().add(V(0,.015)).toArray()),
    box(.021,.023,.023,.004,nylon,[.463,.702,.124]),
    ...[-1,1].map(s => box(.007,.005,.011,.002,M.darkSteel,[.469,.717,.086+s*.014]))),
  [-.12,.28,.40],'Covered mini-fuse carrier and relay supply the electrical loom.','Polymer and copper',.13);
  const regulator = at(P.regulator({ w:.098,h:.078,d:.016,fins:11,material:M.blackCastAlu }),.366,.583,.119);
  regulator.rotation.z = Math.PI-.14;
  part('regulator','Regulator and rectifier','electrical',batch(regulator),[-.05,.10,.41],
    'Finned voltage regulator with a sealed connector above its heat sink, exposed below the right rear panel (P90373138, position estimated).','Aluminium and electronics',.23);
}

function ignition(part,L) {
  const n = V(Math.sin(L.tilt),Math.cos(L.tilt));
  const bases = L.cylZ.map(z => L.crank.clone().addScaledVector(n,.318).setZ(z));
  const connectors = bases.map(p => p.clone().addScaledVector(n,.031).add(V(-.018,0)));
  const coils = bases.flatMap((p,i) => {
    const coil = axis(radial([[0,-.044],[.007,-.044],[.010,-.039],[.010,-.008],
      [.014,-.003],[.014,.006],[.013,.018],[.012,.037],[.009,.041],[0,.041]],nylon),p,n);
    return [coil,box(.020,.014,.017,.003,M.blackPlastic,connectors[i].toArray()),
      box(.010,.004,.012,.002,M.greyPlastic,connectors[i].clone().add(V(0,.007)).toArray())];
  });
  const pack = batch(...coils);
  pack.userData.capSeats = bases;
  pack.userData.connectors = connectors;
  part('ignition_coils','Two stick ignition coils','electrical',pack,[.17,.41,.26],
    'Coil-on-plug assemblies fit deep into the two cam-cover wells.','Polymer and copper',.21);
  return connectors;
}

function harness(part,terminals) {
  const spine = [
    ecuPlugs[0],V(.568,.674,-.026),V(.608,.668,-.095),V(.672,.670,-.122),
    V(.762,.683,-.132),V(.858,.727,-.134),V(.946,.753,-.115),V(.990,.793,-.064),
  ];
  const branches = [
    [spine[1],V(.526,.698,.046),fusePlug],
    [spine[1],V(.540,.690,.021),V(.470,.690,.100),V(.400,.664,.118),regulatorPlug],
    [spine[2],V(.528,.670,-.098),relay.clone().add(V(.019,-.008))],
    [spine[3],V(.657,.640,-.122),V(.656,.610,-.111)],
    [spine[4],V(.736,.683,-.082),V(.735,.689,.022),pumpPlug],
    [spine[6],V(.967,.761,-.151),V(1.022,.718,-.162),terminals.fanPlug],
    [spine[6],V(.961,.709,-.083),V(.982,.678,.102),V(1.017,.612,.146),coolantSensorPlug],
    [spine[5],V(.879,.707,-.089),V(.861,.699,-.043),terminals.injectorPlugs[0]],
    [spine[5],V(.875,.719,-.094),V(.852,.723,.045),terminals.injectorPlugs[1]],
    [spine[6],V(.962,.731,-.078),V(.974,.722,.074),terminals.motorPlug],
    [spine[6],V(1.009,.733,-.063),terminals.coilPlugs[0]],
    [spine[6],V(1.009,.726,-.059),V(1.039,.705,.053),terminals.coilPlugs[1]],
    [spine[6],V(.991,.668,-.123),V(1.059,.502,-.121),V(1.105,.418,-.115),lambdaPlugs[0]],
    [spine[6],V(.988,.710,.082),V(1.119,.574,.143),V(1.110,.454,.125),lambdaPlugs[1]],
    [spine[5],V(.862,.644,-.142),V(.904,.499,-.180),V(.915,.436,-.160)],
    [ecuPlugs[1],V(.507,.675,.092),V(.432,.718,.097),V(.310,.761,.111),
      V(.183,.809,.116),V(.035,.859,.094),V(-.048,.870,.049)],
  ];
  const loom = batch(line(spine,.0052,nylon),...branches.map(path => line(path,.0026,nylon)),
    ...[spine[3],spine[5],spine[6]].map(p => box(.013,.011,.009,.002,M.blackPlastic,p.toArray())));
  loom.userData.paths = [spine,...branches];
  part('wire_loom','Main wiring loom','electrical',loom,[-.14,.28,-.48],
    'Wrapped loom branches to EFI, ignition, fan, oxygen sensors, ABS, instruments and rear lighting.',
    'Insulated copper',.52);

  const cables = [
    [positive,V(.371,.716,-.054),V(.429,.701,-.091),relayContacts[0]],
    [relayContacts[1],V(.508,.682,-.101),V(.564,.668,-.105),V(.623,.660,-.109),
      V(.727,.647,-.113),V(.817,.586,-.095),V(.848,.528,-.077),starterSeat],
    [negative,V(.486,.708,.051),V(.554,.671,.075),V(.634,.635,.105),V(.752,.602,.107),
      V(.805,.531,.095),engineEarth],
  ];
  const power = batch(...cables.map((path,i) => line(path,.004,i ? M.rubber : M.wireRed)),
    bolt(engineEarth,Y,.006));
  power.userData.paths = cables;
  part('main_harness','Battery and starter cables','electrical',power,[.06,.16,.41],
    'Insulated heavy-gauge supply and ground leads link the battery, starter relay and crankcase.',
    'Insulated copper',.23);
}

export function buildSystems(ctx) {
  buildExhaust(ctx);
  const fanPlug = buildCooling(ctx);
  const intake = buildIntake(ctx);
  electricalBoxes(ctx.part);
  const coilPlugs = ignition(ctx.part,ctx.L);
  harness(ctx.part,{ ...intake,fanPlug,coilPlugs });
}
