import { DoubleSide, Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, batch } from './layout.js';
import { X, Y, Z, axis, bolt, box, cable, pipe, radial } from './systems-mesh.js';

const nylon = plastic('#27282a');
const paper = plastic('#b7a16d');
const rails = plastic('#4b4842');
export const tankPumpFlange = V(.655, .746);
const fuelOutlet = tankPumpFlange.clone().add(V(.014, -.017, .024));
const pumpPlug = tankPumpFlange.clone().add(V(-.017, -.009, -.019));
const stackBase = z => V(.887, .672, z * .942);
const railIn = V(.839, .636, .112);
const lidY = .771;

// Coordinates in the horizontal X/Z plane, centred at x=.843 m.
const outline = P.filletPolygon([
  [-.094, -.071], [-.073, -.110], [-.031, -.126], [.075, -.126], [.112, -.107], [.124, -.073],
  [.124, .073], [.112, .107], [.075, .126], [-.031, .126], [-.073, .110], [-.094, .071],
], .011, 4);
const cleanerUpper = P.filletPolygon([
  [-.088, -.052], [-.058, -.075], [-.028, -.096], [.023, -.111], [.084, -.095], [.113, -.069],
  [.113, .069], [.084, .095], [.023, .111], [-.028, .096], [-.058, .075], [-.088, .052],
], .015, 4);

function horizontal(profile, y, d, material, holes = []) {
  const part = P.plate(profile, d, { material, holes });
  part.rotation.x = -Math.PI / 2;
  part.position.set(.843, y, 0);
  return part;
}

function stack(z) {
  return axis(radial([[.020, -.004], [.023, -.004], [.023, .001], [.021, .009],
    [.020, .034], [.023, .043], [.026, .046], [.026, .049], [.023, .049],
    [.019, .042], [.017, .028], [.018, .008], [.018, -.004]], nylon, 24), stackBase(z), Y);
}

function airbox({ part, L }) {
  const throatHoles = L.cylZ.map(z => ({ x: .044, y: -z * .942, r: .0194, n: 24 }));
  const baseShell = new Mesh(P.sweepGeometry(outline,
    [V(.843, .667), V(.843, .676), V(.843, .709), V(.843, .758), V(.843, lidY)],
    { hollow: .0029, scale: [.994, .998, .969, 1, 1], up: Z, creaseAngle: 180 }), nylon);
  const base = [
    baseShell, horizontal(outline, .667, .003, nylon, throatHoles),
    ...L.cylZ.map(stack),
  ];
  for (const s of [-1, 1]) {
    base.push(box(.093, .015, .009, .002, nylon, [.824, .704, s * .119]));
    for (const x of [.773, .817, .918]) {
      base.push(axis(radial([[.0025, -.012], [.006, -.012], [.006, .001], [.0025, .001]],
        nylon, 12), V(x, lidY, s * (x === .773 ? .109 : .119)), Y));
    }
  }
  const plenum = batch(...base);
  plenum.userData.stackMouths = L.cylZ.map(stackBase);
  part('airbox', 'Lower air cleaner case and stacks', 'fuel', plenum, [-.09, .42, -.14],
    'Moulded downdraft chamber with four radiused velocity stacks and air-cleaner mount bosses.', 'Nylon', .62);

  const roof = .810;
  const roofShell = new Mesh(P.sweepGeometry(cleanerUpper,
    [V(.843, lidY), V(.843, .777), V(.843, .793), V(.843, roof)],
    { hollow: .0026, scale: [1.097, 1.078, 1.034, 1], up: Z, creaseAngle: 180 }), nylon);
  const opening = P.filletPolygon([[.067, -.033], [.110, -.033], [.110, .033], [.067, .033]], .009, 4);
  const snout = P.filletPolygon([[-.036, -.011], [.036, -.011], [.036, .011], [-.036, .011]], .007, 5);
  const snorkel = P.bentPath([V(.928, .806), V(.937, .820), V(.959, .817), V(.972, .817)], .014,
    { maxSegLength: .008 });
  const inlet = new Mesh(P.sweepGeometry(snout, snorkel,
    { hollow: .002, scale: [1.02, .99, .95, .92, .91, .92, .99], creaseAngle: 180, up: Y }), nylon);
  const lid = [roofShell, horizontal(cleanerUpper, roof, .003, nylon, [opening]), inlet];
  for (const s of [-1, 1]) {
    for (const x of [.773, .817, .918]) lid.push(bolt(V(x, lidY + .005, s * (x === .773 ? .109 : .119)), Y, .005));
  }
  part('airbox_lid', 'Air cleaner lid and intake duct', 'fuel', batch(...lid), [.08, .63, -.14],
    'Sculpted air cleaner cover with a forward-facing intake snorkel.', 'Nylon and rubber', .34);

  const outer = P.filletPolygon([[-.084, -.079], [.052, -.108], [.103, -.081],
    [.103, .081], [.052, .108], [-.084, .079]], .011, 4);
  const inner = P.filletPolygon([[-.071, -.070], [.051, -.096], [.092, -.073],
    [.092, .073], [.051, .096], [-.071, .070]], .007, 4);
  const pleats = new P.GeoBuilder();
  const rows = Array.from({ length: 41 }, (_, i) => {
    const x = .772 + i * .004, y = .759 + (i % 2) * .007;
    const edge = Math.min(.096, .070 + (x - .772) * .10, .073 + (.934 - x) * .56);
    return [V(x, y, -edge), V(x, y, edge)];
  });
  const filterMat = paper.clone();
  filterMat.side = DoubleSide;
  const element = batch(horizontal(outer, .762, .010, M.rubber, [inner]),
    new Mesh(pleats.grid(rows).build(), filterMat));
  part('air_filter', 'Pleated paper air filter', 'fuel', element, [-.04, .52, .22],
    'Oil-coated pleated element seated in a moulded perimeter gasket.', 'Paper and rubber', .18);
}

function throttleBodies({ part, L }) {
  const boots = [], casting = [], injectors = [], plugs = [];
  for (const [i, port] of L.intakePorts.entries()) {
    const z = port.z, inlet = stackBase(z);
    const flange = V(.905, .624, z * .982);
    const dir = flange.clone().sub(port).normalize();
    const boot = P.bentPath([port, V(.915, .605, z), flange], .019, { maxSegLength: .011 });
    boots.push(pipe(boot, .023, M.rubber, { hollow: .003, radialSegments: 22 }),
      axis(radial([[.023, -.003], [.024, -.003], [.025, -.001], [.025, .003], [.023, .003]],
        M.steel), flange.clone().addScaledVector(dir, -.006), dir));
    const a = inlet.clone().sub(flange).normalize(), len = inlet.distanceTo(flange);
    const bore = axis(radial([[.018, 0], [.023, 0], [.023, .008], [.026, .010], [.026, .029],
      [.022, .033], [.022, len], [.018, len]], M.castAlu, 28), flange, a);
    casting.push(bore, box(.026, .021, .023, .005, M.castAlu, [.867, .638, z]),
      axis(radial([[0, -.0009], [.0178, -.0009], [.0178, .0009], [0, .0009]], M.brass, 26),
        flange.clone().addScaledVector(a, .025), a.clone().applyAxisAngle(Z, .53)));
    const jetDir = V(-.87, .49, 0);
    const bottom = V(.880, .623, z), top = V(.843, .645, z);
    injectors.push(axis(radial([[0, 0], [.006, 0], [.006, .005], [.009, .008], [.009, .025],
      [.007, .030], [.007, .042], [0, .042]], M.zincBolt, 16), bottom, jetDir),
    box(.019, .012, .012, .003, nylon, [.850, .641, z - .008]));
    plugs.push(top.clone().add(V(.005, 0, -.005)));
    if (i % 2 === 0) casting.push(box(.041, .013, .023, .003, M.castAlu, [.881, .649, z + .036]));
  }
  const shaft = radial([[0, -.135], [.0035, -.135], [.0035, .132], [0, .132]], M.zincBolt, 14);
  casting.push(axis(shaft, V(.897, .649), Z),
    box(.030, .027, .015, .003, nylon, [.895, .649, .126]),
    axis(radial([[.003, -.004], [.015, -.004], [.015, .004], [.003, .004]],
      M.blackSteel), V(.897, .650, -.131), Z));
  const rack = batch(...casting);
  rack.userData.boreDiameter = .036;
  rack.userData.boreCount = 4;
  part('throttle_body', 'Twin Mikuni EFI throttle bodies', 'fuel', rack, [.03, .32, .35],
    'Two dual-bore 36 mm castings with four butterfly plates, linked shaft and throttle position sensor.', 'Cast aluminium and brass', .83);
  part('intake_manifold', 'Four rubber intake joints', 'fuel', batch(...boots), [-.12, .21, -.27],
    'Rubber boots seal the throttle bores to the four intake ports.', 'Reinforced elastomer', .25);
  injectors.push(box(.018, .014, .241, .004, rails, [.838, .643, 0]));
  for (const z of [-.087, .087]) injectors.push(bolt(V(.838, .652, z), Y, .005));
  part('fuel_injectors', 'Injector rack and fuel rail', 'fuel', batch(...injectors), [-.19, .23, .36],
    'Four solenoid injectors fed by the common rail on the two throttle body castings.', 'Steel and polymer', .28);
  return plugs;
}

function fuelSystem(part) {
  const flange = axis(radial([[0, -.007], [.036, -.007], [.037, 0], [.036, .005],
    [.014, .006], [.014, .019], [.012, .027], [0, .027]], M.castAlu, 30), tankPumpFlange, Y);
  const pump = axis(radial([[0, .012], [.015, .012], [.016, .018], [.016, .066], [.014, .073],
    [.007, .077], [0, .077]], M.steel), tankPumpFlange.clone().add(V(.003, 0, -.010)), Y);
  const p = [
    flange, pump, box(.047, .013, .032, .005, paper, [.661, .764, .017]),
    box(.019, .014, .018, .003, nylon, pumpPlug.toArray()),
    P.tube([tankPumpFlange.clone().add(V(.015, -.004, .019)), fuelOutlet], .004, { material: M.zincBolt }),
    P.rectTube([[.674, .756, .016], [.686, .788, .025], [.699, .815, .025]], .008, .004,
      { material: M.steel, bendRadius: .007 }),
    box(.028, .009, .028, .004, nylon, [.705, .818, .025]),
  ];
  for (let i = 0; i < 6; i++) {
    const a = 2 * Math.PI * i / 6;
    p.push(bolt(tankPumpFlange.clone().add(V(.0305 * Math.cos(a), -.006, .0305 * Math.sin(a))), V(0, -1), .005));
  }
  const assembly = batch(...p);
  assembly.userData.flange = tankPumpFlange;
  assembly.userData.outlet = fuelOutlet;
  part('fuel_pump', 'In-tank fuel pump and sender', 'fuel', assembly, [-.11, .38, .14],
    'Six-bolt sealed flange, electric pump, pickup strainer and fuel level float.', 'Steel, aluminium and polymer', .53);
  const hose = cable([fuelOutlet, V(.696, .700, .059), V(.750, .672, .116),
    V(.808, .648, .127), railIn], .0052, M.rubber);
  const quickJoint = axis(radial([[.004, -.012], [.007, -.012], [.008, -.005], [.008, .003], [.004, .003]],
    nylon), fuelOutlet, V(.45, -.75, .48));
  part('fuel_hose', 'Fuel feed and quick connector', 'fuel', batch(hose, quickJoint),
    [-.16, .20, .33], 'Reinforced returnless supply from pump flange to injector rack.', 'Reinforced rubber', .08);
  return pumpPlug;
}

function airInduction(part) {
  const centre = V(.955, .635);
  const valve = [
    axis(radial([[0, -.024], [.005, -.024], [.005, -.014], [.011, -.009],
      [.011, .009], [.005, .014], [.005, .024], [0, .024]], nylon, 16), centre, Z),
    box(.019, .017, .021, .003, M.blackSteel, [.955, .641, 0]),
    cable([V(.940, .694, .032), V(.944, .664, .029), V(.944, .645, .013), centre], .006),
  ];
  for (const s of [-1, 1]) {
    const reed = V(.985, .600, s * .071);
    valve.push(box(.032, .011, .029, .004, M.castAlu, reed.toArray()),
      ...[-1, 1].map(d => bolt(reed.clone().add(V(d * .011, .008)), Y, .004)),
      cable([V(.955, .635, s * .022), V(.958, .635, s * .042),
        V(.975, .634, s * .067), reed.clone().add(V(0, .007))], .0056, M.rubber));
  }
  part('air_induction', 'Secondary air valve and reed covers', 'fuel', batch(...valve), [.07, .27, -.38],
    'Airbox feed to the air cut-off valve and two reed covers at the cylinder head.',
    'Rubber, aluminium and polymer', .20);
}

export function buildIntake(ctx) {
  airbox(ctx);
  airInduction(ctx.part);
  return { injectorPlugs: throttleBodies(ctx), pumpPlug: fuelSystem(ctx.part) };
}
