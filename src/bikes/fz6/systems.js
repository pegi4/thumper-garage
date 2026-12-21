import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { X, Y, Z, axis, bolt, box, cable, radial } from './systems-mesh.js';
import { buildCooling } from './systems-cooling.js';
import { buildExhaust } from './systems-exhaust.js';
import { buildIntake } from './systems-intake.js';

const nylon = plastic('#292a2b');
const batteryBase = V(1.007, .652);
const posBattery = batteryBase.clone().add(V(-.024, .142, 0));
const negBattery = batteryBase.clone().add(V(.024, .142, 0));
const relay = V(1.025, .788, -.100);
const ecuCentre = V(.511, .648, -.061);
const ecuPlug = ecuCentre.clone().add(V(.061, -.005));
const regulator = V(.467, .620, -.106);

function batteryAndControl(part) {
  const battery = at(P.battery({ w: .064, h: .130, d: .150 }), ...batteryBase.toArray());
  const casing = battery.getObjectByName('case').geometry;
  const vertices = casing.attributes.position;
  // The upper front corners clear the converging frame webs.
  for (let i = 0; i < vertices.count; i++) {
    const front = Math.max(0, (vertices.getX(i) - .018) / .014);
    const upper = Math.max(0, (vertices.getY(i) - .038) / .027);
    vertices.setZ(i, vertices.getZ(i) * (1 - .18 * front * upper));
  }
  casing.computeVertexNormals();
  const vent = battery.getObjectByName('vent');
  vent.geometry.dispose();
  battery.remove(vent);
  part('battery', 'GT12B-4 starter battery', 'electrical', P.mergeByMaterial(battery),
    [.10, .45, -.22], 'Sealed 12 V / 10 Ah battery beneath the front of the fuel tank.', 'Lead-acid cells and polypropylene', 3.65);
  const tray = [
    box(.079, .006, .164, .003, nylon, [1.007, .648, 0]),
    box(.004, .135, .156, .002, nylon, [1.043, .715, 0]),
    ...[-1, 1].flatMap(s => [
      box(.073, .037, .004, .002, nylon, [1.007, .669, s * .077]),
      box(.022, .004, .022, .002, M.blackSteel, [1.007, .687, s * .086]),
      bolt(V(1.007, .693, s * .086), Y, .006),
    ]),
    P.rectTube([[1.038, .693, -.080], [1.038, .783, -.081],
      [1.038, .788, .080], [1.038, .693, .080]], .004, .021,
      { material: M.rubber, bendRadius: .007, up: [1, 0, 0] }),
  ];
  part('battery_holder', 'Battery box and cover', 'electrical', batch(...tray), [.15, .29, .30],
    'Moulded support under the tank, metal stays for the coils and a retaining strap.', 'Polymer, rubber and steel', .37);
  part('starter_relay', 'Starter solenoid relay', 'electrical', batch(
    box(.037, .032, .027, .004, nylon, relay.toArray()),
    box(.049, .007, .030, .002, M.rubber, relay.clone().add(V(0, -.017)).toArray()),
    ...[-1, 1].map(s => bolt(relay.clone().add(V(s * .010, .020)), Y, .006)),
  ), [.22, .21, -.37], 'Rubber-mounted relay linking battery power to the starter feed.', 'Steel and polymer', .10);
  const ecu = at(P.cdiBox({ w: .110, h: .026, d: .053, material: nylon }), ...ecuCentre.toArray());
  ecu.rotation.y = Math.PI;
  part('ecu', '32-bit engine control unit', 'electrical', batch(ecu,
    box(.054, .001, .039, .001, M.aluminum, ecuCentre.clone().add(V(-.006, .0138)).toArray())),
  [-.22, .31, -.34], 'Sealed control unit for grouped fuel injection and digital ignition beneath the seat.', 'Polymer and electronics', .35);
  const rectifier = at(P.regulator({ w: .061, h: .047, d: .019, fins: 8 }), ...regulator.toArray());
  rectifier.rotation.x = Math.PI;
  part('regulator', 'Regulator and rectifier', 'electrical', P.mergeByMaterial(rectifier), [-.15, .15, -.41],
    'Finned voltage regulator on the underside of the seat tray.', 'Aluminium and electronics', .21);
}

function ignition(part, L) {
  const capsAt = L.cylZ.map(z => V(1.020, .5925, z));
  const n = V(.50, .866).normalize();
  const cases = [V(1.018, .631, -.059), V(1.027, .631, .058)];
  const caps = [], paths = [], coils = [];
  for (const [k, indices] of [[0, [0, 3]], [1, [1, 2]]]) {
    const p = cases[k];
    coils.push(box(.037, .025, .062, .008, nylon, p.toArray()),
      box(.032, .006, .073, .002, M.darkSteel, p.clone().add(V(-.005, .012)).toArray()),
      box(.022, .014, .014, .002, nylon, p.clone().add(V(.019, .003)).toArray()));
    for (const [j, i] of indices.entries()) {
      const cap = capsAt[i];
      const tower = p.clone().add(V(-.017, -.009, (j ? .015 : -.015)));
      const dir = V(-.88, -.47).normalize();
      coils.push(axis(radial([[0, -.002], [.008, -.002], [.007, .004], [.0045, .012], [0, .012]],
        nylon, 16), tower, dir));
      const capTop = cap.clone().addScaledVector(n, .028);
      const lead = [tower.clone().addScaledVector(dir, .010),
        V(k ? 1.040 : 1.022, k ? .625 : .624, (2 * tower.z + cap.z) / 3),
        V(k ? 1.046 : 1.028, k ? .622 : .619, cap.z), capTop];
      paths.push([i, lead]);
      caps.push(axis(radial([[.006, -.004], [.009, -.004], [.011, .005], [.009, .008], [.009, .015],
        [.007, .020], [.006, .027], [.005, .027], [.005, -.004]], M.rubber, 18), cap, n));
    }
  }
  const ignition = batch(...coils, ...caps, ...paths.map(([, points]) => cable(points, .0038)));
  ignition.userData.capSeats = capsAt;
  ignition.userData.leadPaths = paths;
  part('ignition_coils', 'Dual-output ignition coils and plug leads', 'electrical', ignition, [.22, .34, .27],
    'Two battery-box-mounted coils drive four spark plugs via moulded high-voltage caps.', 'Resin, steel and silicone', .44);
  return cases.map(p => p.clone().add(V(.019, .003)));
}

function harness(part, L, terminals) {
  const spine = [
    L.headTop.clone().add(V(.014, -.116, -.054)), V(1.074, .788, -.099), V(1.006, .748, -.095),
    V(.943, .725, -.116), V(.884, .704, -.134), V(.796, .674, -.126), V(.729, .647, -.112),
    V(.624, .622, -.111), V(.547, .667, -.093), ecuPlug,
  ];
  const branches = [
    [spine[1], V(1.045, .747, -.123), V(1.073, .691, -.086), terminals.fanPlug],
    [spine[2], V(.998, .688, -.087), terminals.coilPlugs[0]],
    [spine[2], V(1.048, .684, -.074), V(1.063, .675), terminals.coilPlugs[1]],
    [spine[6], V(.704, .670, -.089), V(.682, .710, -.039), terminals.pumpPlug],
    [spine[8], V(.500, .673, -.107), regulator.clone().add(V(0, .023, -.008))],
    [spine[8], V(.473, .737, -.099), V(.330, .767, -.095), V(.206, .795, -.122),
      V(.079, .847, -.121), V(-.060, .919, -.125), V(-.218, .945, -.063)],
  ];
  for (const p of terminals.injectorPlugs) {
    branches.push([spine[5], V(.823, .664, -.113), V(.822, .650, p.z), p]);
  }
  part('wire_loom', 'Main wiring loom', 'electrical', batch(
    cable(spine, .006, nylon),
    ...branches.map(route => cable(route, .0027, nylon)),
    box(.025, .013, .021, .002, M.blackPlastic, [.492, .731, -.092]),
  ), [-.07, .27, -.47], 'Wrapped loom branching to ignition, EFI, radiator fan, instruments and rear lights.',
  'Insulated copper', .48);

  part('main_harness', 'Battery and starter cables', 'electrical', batch(
    cable([posBattery, V(.978, .807, -.035), V(.988, .798, -.089), V(1.002, .792, -.110), relay.clone().add(V(-.010, .020))],
      .0038, M.wireRed),
    cable([relay.clone().add(V(.010, .020)), V(1.046, .837, -.155), V(1.045, .751, -.201), V(.982, .671, -.211),
      V(.889, .576, -.217), V(.824, .545, -.208), V(.775, .523, -.177), V(.742, .501, -.113)], .0038, M.wireRed),
    cable([negBattery, V(1.061, .794, .052), V(1.034, .741, .127), V(1.033, .697, .162),
      V(1.003, .616, .226), V(.980, .542, .231), V(.943, .489, .207), V(.900, .477, .174)], .0039, M.rubber),
  ), [.13, .13, -.42], 'Heavy-current cables from battery and relay to the starter and engine ground.', 'Insulated copper', .23);
}

export function buildSystems(ctx) {
  buildExhaust(ctx);
  const fanPlug = buildCooling(ctx);
  const intake = buildIntake(ctx);
  batteryAndControl(ctx.part);
  const coilPlugs = ignition(ctx.part, ctx.L);
  harness(ctx.part, ctx.L, { ...intake, fanPlug, coilPlugs });
}
