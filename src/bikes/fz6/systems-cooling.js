import { BoxGeometry, DoubleSide, Group, Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { X, Y, Z, axis, bolt, box, cable, detail, pipe, radial } from './systems-mesh.js';

const centre = V(1.092, .643);
const tilt = .036;
const coreDims = [.024, .188, .300];
const rootPoint = p => V(...p).applyAxisAngle(Z, tilt).add(centre);
const hotNeck = [-.025, .055, .155], coldNeck = [.001, -.102, .158];
const fillerNeck = [-.009, .109, .150];
// Pump spigots on the right crankcase face, then the left end of the delivery hose.
const pumpIn = V(.862, .270, .172), pumpOut = V(.862, .238, .162);
const jacketIn = V(.832, .257, -.159);
const headOut = V(.957, .553, .168);
const reservoirIn = V(.666, .613, -.103);
const thermostatOut = V(.990, .587, .200);
export const coolantRoutes = {
  head: P.bentPath([headOut, V(.957, .553, .191), V(.960, .571, .201), thermostatOut], .016, { maxSegLength: .013 }),
  hot: P.bentPath([thermostatOut, V(1.008, .598, .199), V(1.035, .638, .196),
    V(1.064, .643, .183), rootPoint(hotNeck)], .021, { maxSegLength: .015 }),
  // S-shaped suction hose on the right, read from the 2005 press photos (estimate).
  suction: P.bentPath([rootPoint(coldNeck), V(1.086, .512, .166), V(1.050, .474, .193), V(1.016, .420, .194),
    V(1.006, .320, .189), V(.955, .271, .185), V(.900, .270, .172), pumpIn], .036, { maxSegLength: .014 }),
  // Delivery hose below it, crossing ahead of the crankcase. No photo shows its left end.
  cold: P.bentPath([pumpOut, V(.930, .236, .162), V(.976, .262, .142), V(1.001, .348, .085),
    V(1.001, .352, -.105), V(.992, .325, -.150), V(.956, .268, -.186), V(.895, .249, -.196),
    V(.851, .253, -.182), jacketIn], .032, { maxSegLength: .016 }),
  bleed: [rootPoint(fillerNeck), V(1.052, .712, .140), V(.986, .682, .132),
    V(.930, .668, .133), V(.850, .668, .134), V(.790, .630, .130),
    V(.753, .600, .100), V(.720, .600, .028), V(.688, .620, -.054), reservoirIn],
};

function fitted(objects) {
  const assembly = new Group().add(...objects);
  assembly.position.copy(centre);
  assembly.rotation.z = tilt;
  return P.mergeByMaterial(assembly);
}

function radiator(part) {
  const [depth, height, width] = coreDims;
  const dark = M.radiatorCore, painted = M.blackSteel;
  const radiatorParts = [box(depth - .008, height, width, .001, painted, [0, 0, 0])];
  // Flat coolant rows and folded fin faces give the core a visible grain without textures.
  const fins = new P.GeoBuilder();
  const tube = new BoxGeometry(depth, .0018, width);
  const rows = detail(31, 17), columns = detail(29, 13);
  const blade = new BoxGeometry(.005, .184 / rows, .0006);
  for (let row = 0; row < rows; row++) {
    const y = -.091 + row * .182 / (rows - 1);
    fins.add(tube, P.mat4([0, y, 0]));
    for (let column = 0; column < columns; column++) {
      const z = -.145 + column * .290 / (columns - 1) + (row % 2) * .0018;
      fins.add(blade, P.mat4([.010, y + .0026, z], [.38, 0, 0]));
    }
  }
  radiatorParts.push(new Mesh(fins.build(), dark));
  for (const y of [-.095, .095]) {
    radiatorParts.push(box(.030, .006, .306, .0015, painted, [0, y, 0]));
  }
  for (const s of [-1, 1]) {
    radiatorParts.push(box(.035, .184, .024, .008, painted, [.001, .001, s * .158]),
      box(.014, .030, .013, .003, painted, [-.018, .080, s * .170]),
      axis(radial([[.003, -.003], [.009, -.003], [.009, .003], [.003, .003]], M.rubber),
        V(-.018, .084, s * .178), Z),
      bolt(V(-.018, .084, s * .183), V(0, 0, s), .005));
  }
  for (const [p, dir] of [[hotNeck, V(-1, 0)], [coldNeck, V(0, -1)]]) {
    radiatorParts.push(axis(radial([[.009, -.012], [.0112, -.012], [.0112, .0015],
      [.014, .002], [.014, .005], [.009, .005]], dark), V(...p), dir));
  }
  const assembly = fitted(radiatorParts);
  assembly.userData.coreDimensions = coreDims;
  part('radiator', '300 × 188 mm radiator', 'cooling', assembly, [.36, .12, -.18],
    'Black crossflow core with welded side tanks, folded cooling fins and rubber-isolated stays.', 'Aluminium', 1.90);
  const fill = V(...fillerNeck);
  const neck = axis(radial([[.012, -.022], [.016, -.022], [.016, -.003], [.012, -.003]], dark), fill, Y);
  const cap = axis(radial([[0, -.006], [.018, -.006], [.019, -.002], [.019, .002], [.013, .004], [0, .004]],
    M.zincBolt, 24), fill, Y);
  part('radiator_cap', 'Radiator filler cap', 'cooling', fitted([neck, cap,
    box(.043, .003, .012, .002, M.zincBolt, fillerNeck)]), [.21, .29, .26],
  'Spring-loaded pressure cap and overflow neck on the radiator upper tank.', 'Steel', .08);

  const edgeTrim = [];
  for (const s of [-1, 1]) {
    const z = s * .173;
    const lower = s < 0 ? -.074 : -.091;
    const profile = P.filletPolygon([[-.020, lower + .004], [.006, lower], [.010, .088],
      [-.010, .098], [-.024, .082]], .004);
    const vents = [[lower + .028, -.008], [.010, .066]].map(([a, b]) =>
      P.roundedHull([[-.007, a, .0058], [-.007, b, .0058]]));
    const plate = P.plate(profile, .006, { material: M.castAlu, holes: vents, bevel: .0015 });
    edgeTrim.push(at(plate, 0, 0, z), bolt(V(-.009, .077, z + s * .002), V(0, 0, s), .005),
      bolt(V(-.012, lower + .010, z + s * .002), V(0, 0, s), .005));
  }
  part('radiator_trim', 'Vented radiator side covers', 'cooling', fitted(edgeTrim), [.20, .04, .42],
    'Light silver edge covers with two long openings per side.', 'Aluminium', .21);
}

function fan(part) {
  const p = V(-.015, .040, -.019);
  const shroud = axis(radial([[.062, -.011], [.069, -.011], [.069, .004], [.062, .004]], M.blackPlastic, 36), p, X);
  const hub = axis(radial([[0, -.018], [.018, -.018], [.025, -.013], [.025, .001], [0, .001]], M.blackSteel), p, X);
  const blades = [];
  const bladeMaterial = M.blackPlastic.clone();
  bladeMaterial.side = DoubleSide;
  for (let i = 0; i < 7; i++) {
    const a = i * 2 * Math.PI / 7;
    const g = new P.GeoBuilder();
    const rows = [];
    for (let row = 0; row <= 5; row++) {
      const t = row / 5, r = .022 + .038 * t;
      rows.push(Array.from({ length: 4 }, (_, n) => {
        const k = n / 3, theta = a + t * t * .43 + k * (.55 - t * .26);
        return p.clone().add(V(-.005 - k * .005 + t * .004, r * Math.cos(theta), r * Math.sin(theta)));
      }));
    }
    blades.push(new Mesh(g.grid(rows).build(), bladeMaterial));
  }
  const stays = [[-.024, -.045, 0], [-.024, .050, -.055], [-.024, .046, .059]].map(end =>
    P.rectTube([p.toArray(), end, [0, end[1] * 1.22, end[2] * 1.2]], .009, .005,
      { material: M.blackSteel, bendRadius: .006, up: [1, 0, 0] }));
  const plug = [-.029, .067, -.067];
  part('radiator_fan', 'Seven-blade radiator fan', 'cooling', fitted([shroud, hub, ...blades, ...stays,
    box(.016, .012, .019, .002, M.blackPlastic, plug)]), [-.13, .25, -.36],
  'Electric puller fan and three rear support legs.', 'Nylon and steel', .56);
  return rootPoint(plug);
}

export function buildCooling({ part }) {
  radiator(part);
  const fanPlug = fan(part);
  const thermostat = axis(radial([
    [0, -.028], [.011, -.028], [.012, -.011], [.022, -.008], [.022, .004],
    [.014, .014], [.012, .018], [.011, .026], [0, .026],
  ], M.castAlu), thermostatOut.clone().add(V(-.016, -.011)), V(.82, .57));
  const thermostatPart = batch(thermostat, bolt(V(.974, .584, .219), Z, .0045));
  part('thermostat', 'Thermostat housing', 'cooling', thermostatPart, [.07, .16, .40],
    'Cast aluminium valve housing between the head outlet and radiator hot side.', 'Aluminium', .19);
  const hoses = [];
  for (const name of ['head', 'hot', 'suction', 'cold']) {
    const path = coolantRoutes[name], r = name === 'suction' ? .0155 : name === 'cold' ? .0125 : .0115;
    hoses.push(pipe(path, r, M.rubber, { hollow: .002, radialSegments: 14 }));
    for (const [a, b] of [[path[0], path[1]], [path.at(-1), path.at(-2)]]) {
      const tangent = b.clone().sub(a).normalize();
      const p = a.clone().addScaledVector(tangent, .007);
      hoses.push(axis(radial([[r - .001, -.003], [r + .0007, -.003], [r + .0007, .003],
        [r - .001, .003]], M.zincBolt, 18), p, tangent));
    }
  }
  const hoseSet = batch(...hoses);
  hoseSet.userData.paths = coolantRoutes;
  part('coolant_hoses', 'Moulded coolant hoses', 'cooling', hoseSet, [.12, -.15, -.41],
    'Clamped radiator feed, S-shaped suction hose to the right-side water pump, pump delivery hose and the short thermostat connection.',
    'Reinforced elastomer', .44);
  const bottle = plastic('#d0cfc0');
  part('coolant_reservoir', 'Coolant recovery tank', 'cooling', batch(
    box(.061, .073, .033, .013, bottle, [.666, .569, -.103]),
    axis(radial([[0, -.014], [.012, -.014], [.014, -.001], [.014, .004], [0, .004]], M.blackPlastic), reservoirIn, Y),
    box(.033, .007, .035, .002, M.blackSteel, [.666, .536, -.103]),
    cable(coolantRoutes.bleed, .0032, M.rubber),
    cable([reservoirIn, V(.706, .575, -.125), V(.738, .530, -.122), V(.755, .460, -.121), V(.757, .360, -.121),
      V(.738, .300, -.127), V(.701, .223, -.129)], .0028, M.rubber),
  ), [-.15, -.08, -.34], 'Moulded expansion bottle, recovery hose and overflow drain.', 'Polyethylene', .18);
  return fanPlug;
}
