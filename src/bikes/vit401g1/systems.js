import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic, withFinish } from '../../core/materials.js';
import { at, V, lettering } from './layout.js';
import { vitHeadWaterSeat } from './engine.js';
import { vitExhaustRoutes as exhaust, vitSlots } from './workshop.js';

const X = V(1, 0), Y = V(0, 1), Z = V(0, 0, 1);
const group = (...objects) => new THREE.Group().add(...objects);
const box = (w, h, d, r, material, center) =>
  at(P.roundedBox(w, h, d, r, { material, segments: 2 }), ...center);
const loft = (sections, material, caps = 'flat', samples = 14) =>
  P.loft(sections, { samples, ring: 28, caps, material });

function along(object, origin, dir, axis = 'x') {
  return P.placeOnAxis(object, origin, origin.clone().add(dir), { axis, up: Y });
}

function bolt(p, dir = Z, d = .006) {
  const obj = at(P.bolt({ d, len: .009, head: 'flange' }), ...p.toArray());
  obj.quaternion.setFromUnitVectors(Z, dir);
  return obj;
}

const portDir = path => path[1].clone().sub(path[0]).normalize();
const endDir = path => path.at(-1).clone().sub(path.at(-2)).normalize();

const shellBlack = withFinish(new THREE.MeshStandardMaterial({ color: 0x333438, metalness: .63, roughness: .44 }), 'powder');
const brushed = withFinish(new THREE.MeshStandardMaterial({ color: 0x9c9b95, metalness: .87, roughness: .43 }), 'brushed');
const warmSteel = withFinish(new THREE.MeshStandardMaterial({ color: 0x98948d, metalness: .8, roughness: .44 }), 'brushed');
const innerTube = withFinish(new THREE.MeshStandardMaterial({ color: 0x272423, metalness: .48, roughness: .76 }), 'sooty');
const headerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .62, roughness: .38, vertexColors: true });
const headerColors = [new THREE.Color(0xada18d), new THREE.Color(0xaeaaa3), new THREE.Color(0xa8a6a2)];

function pipe(path, radius, material, colors) {
  const geo = P.sweepGeometry(P.circlePoints(radius, 18), path, { hollow: .0015, creaseAngle: 180, colors });
  const result = new THREE.Mesh(geo, material);
  result.userData.path = path;
  return result;
}

function clamp(p, dir, dia) {
  const obj = P.exhaustClamp({ dia, width: .014, material: brushed });
  // Put the clamp screw on the more accessible upper side of the slip joint.
  return along(obj, p, dir, 'z');
}

function buildHeader(part) {
  const { header, catalyst, premuffler } = exhaust;
  const { pos, dir } = vitSlots.exhaust.ports[0];
  const colors = header.map((_, i) => {
    const t = 2 * i / (header.length - 1);
    const j = Math.min(1, Math.floor(t));
    return headerColors[j].clone().lerp(headerColors[j + 1], t - j);
  });
  const flange = P.plate(P.roundedHull([[0, -.031, .009], [0, .031, .009], [0, 0, .023]]),
    .006, { material: warmSteel, holes: [{x: 0, y: 0, r: .018}, {x: 0, y: .031, r: .004}, {x: 0, y: -.031, r: .004}] });
  const flangeGroup = group(flange, bolt(V(0, -.031, .004)), bolt(V(0, .031, .004)));
  along(flangeGroup, pos.clone().addScaledVector(dir, .009), dir, 'z');

  const cLen = catalyst.front.distanceTo(catalyst.rear);
  const cDir = catalyst.rear.clone().sub(catalyst.front).normalize();
  const cat = P.lathe([
    [.017, 0], [.019, 0], [.019, .008], [.035, .030], [.035, cLen - .023],
    [.021, cLen - .010], [.019, cLen - .004], [.019, cLen], [.017, cLen],
  ], { axis: 'x', material: warmSteel, segments: 26 });
  const weld = P.lathe([[.034, -.003], [.036, -.002], [.036, .002], [.034, .003]],
    { axis: 'x', material: brushed, segments: 26 });
  const catalystGroup = group(cat, at(weld, .032, 0));
  along(catalystGroup, catalyst.front, cDir);
  const headerAssembly = group(pipe(header, .0175, headerMat, colors), flangeGroup, catalystGroup);
  headerAssembly.userData.path = header;
  part('header', 'Catalytic header assembly', 'exhaust', headerAssembly, [.32, -.19, .40],
    'Radiused front pipe with the catalyst welded into its under-engine leg.', 'Heat-tinted stainless steel', 1.72);

  const gasket = P.lathe([[.016, 0], [.020, 0], [.020, .003], [.016, .003]],
    { axis: 'x', closed: true, material: warmSteel });
  part('exhaust_gasket', 'Exhaust port sealing ring', 'exhaust', along(gasket, pos, dir),
    [.32, .03, -.19], 'Crush ring sealing the front pipe against the cylinder head.', 'Metal and graphite', .02);

  const sensor = P.lathe([
    [0, 0], [.007, 0], [.007, .007], [.009, .008], [.009, .015], [.006, .016],
    [.006, .029], [.004, .031], [0, .031],
  ], { axis: 'x', segments: 12, material: M.zincBolt });
  const boss = P.lathe([[0, 0], [.010, 0], [.010, .009], [0, .009]],
    { axis: 'x', segments: 12, material: warmSteel });
  const sensorBase = V(.900, .228, .045);
  along(sensor, sensorBase, Z);
  along(boss, sensorBase.clone().addScaledVector(Z, -.004), Z);
  part('lambda_sensor', 'Heated oxygen sensor', 'exhaust', group(sensor, boss), [.19, -.04, .35],
    'Threaded pre-catalyst oxygen sensor for closed-loop injection.', 'Steel and ceramic', .09);

  const { inlet, outlet } = premuffler;
  // Compact box behind the gearbox with a tall upper chamber between the arms,
  // after the 2020 exhaust fiche. Sizes are estimates from the MY22 side photos.
  const chamber = loft([
    { pos: [.546, .216, .025], w: .066, h: .066, n: 2.7 },
    { pos: [.527, .221, .028], w: .126, h: .098, n: 3.6 },
    { pos: [.470, .232, .030], w: .150, h: .108, n: 3.8 },
    { pos: [.404, .239, .040], w: .138, h: .098, n: 3.8 },
    { pos: [.376, .241, .046], w: .092, h: .066, n: 2.8 },
  ], shellBlack);
  const towerRing = (x, y, wx, wz) => P.sectionRing({ w: wz, h: wx, n: 3.6 }, 28).map(p => V(x + p.y, y, .012 + p.x));
  const tower = P.loft([towerRing(.486, .262, .098, .136), towerRing(.487, .360, .094, .130), towerRing(.496, .432, .078, .116),
    towerRing(.502, .462, .058, .088), towerRing(.504, .471, .034, .056)], { material: shellBlack, caps: 'flat' });
  const socket = (p, dir, bigR) => along(P.lathe([
    [.024, -.017], [bigR, -.017], [bigR, .018], [.026, .035], [.024, .035],
  ], { axis: 'x', closed: true, material: warmSteel }), p, dir);
  const mounts = [-1, 1].map(s => P.rectTube([
    [.512, .255, .02 + s * .060], [.545, .278, .008 + s * .092], [.58, .299, s * .117],
  ], .017, .006, { material: shellBlack, bendRadius: .006 }));
  const chamberPart = group(chamber, tower, socket(inlet, endDir(header), .029),
    socket(outlet, portDir(exhaust.link).negate(), .026), ...mounts);
  chamberPart.userData.inlet = inlet;
  chamberPart.userData.outlet = outlet;
  part('premuffler', 'Underslung premuffler', 'exhaust', chamberPart, [-.14, -.35, -.27],
    'Welded expansion chamber behind the gearbox with a tall upper volume, mount straps and slip sockets.', 'Coated steel', 2.18);

  const shield = P.shell([V(.810, .234, .010), V(.758, .235, .010), V(.690, .236, .009)], {
    material: shellBlack, width: .083, thickness: .002, crown: .017, lip: .005, samples: 11, across: 10,
  });
  const hw = [.708, .788].map(x => bolt(V(x, .253, .012), Y, .005));
  part('heat_shield', 'Catalyst heat shield', 'exhaust', group(shield, ...hw), [.02, .10, -.26],
    'Pressed steel cap shielding the crankcase from the catalyst.', 'Coated steel', .16);

  const link = pipe(exhaust.link, .022, brushed);
  part('exhaust_link', 'Stainless silencer link pipe', 'exhaust', link, [-.18, -.19, .43],
    'Low curved stainless connection between the premuffler and the right silencer.', 'Brushed stainless steel', .37);
  const clamps = group(
    clamp(inlet.clone().addScaledVector(endDir(header), -.013), endDir(header), .057),
    clamp(outlet.clone().addScaledVector(portDir(exhaust.link), .008), portDir(exhaust.link), .052),
  );
  part('exhaust_clamp', 'Exhaust slip-joint clamps', 'exhaust', clamps, [-.14, -.21, .53],
    'Steel bands securing the detachable joints on the expansion chamber.', 'Stainless steel', .14);
}

// White maker's mark and name on the outer face of the sleeve.
function scriptOn(sleeve) {
  const face = (x, y) => {
    let i = 1;
    while (i < sleeve.length - 1 && sleeve[i][0] < x) i++;
    const [p, q] = [sleeve[i - 1], sleeve[i]], t = (x - p[0]) / (q[0] - p[0]);
    const [cy, cz, w, h] = [1, 2, 3, 4].map(j => p[j] + (q[j] - p[j]) * t);
    return cz - w / 2 * (1 - Math.abs(2 * (y - cy) / h) ** SLEEVE_N) ** (1 / SLEEVE_N) - .0009;
  };
  // Reading direction runs from the rear cap toward the inlet.
  const line = (text, size, weight, x0, y0) => lettering(text, size, weight,
    (x, y) => [x0 - x, y0 + y, face(x0 - x, y0 + y)], Z.clone().negate(), plastic('#d9d9d6'));
  return group(line('Husqvarna', .0135, .95, .078, -.003), line('@', .0165, .8, .139, -.005));
}
const SLEEVE_N = 3.6;

function buildSilencer(part) {
  const { inlet, outlet, axis, length: len } = exhaust.can;
  const onCan = obj => along(obj, inlet, axis);
  // Traced from the MY20 and MY22 right photos: a long plain cone, a sleeve that
  // deepens toward the rear and a faceted cap. Width and offset are estimates.
  // The sleeve is eccentric to the exit aperture, leaving room for the swingarm
  // inboard of the can while keeping the acoustic outlet at the tip.
  const body = (x, y, z, w, h, n = SLEEVE_N) => ({ pos: [x, y, z], w, h, n });
  const taper = loft([
    body(-.040, .006, -.004, .047, .047, 2),
    body(-.012, .010, -.014, .052, .066, 2.4),
    body(.014, .013, -.021, .062, .088, 3),
  ], shellBlack, 'none', 6);
  const sleeve = [[.012, .013, -.021, .067, .094], [.10, .013, -.027, .069, .101],
    [.19, .013, -.034, .070, .109], [.279, .013, -.040, .067, .117]];
  const sides = loft(sleeve.map(p => body(...p)), shellBlack, 'none', 12);
  // The end of the cap leans, so its upper edge runs further back than the lower one.
  const lean = mesh => {
    const p = mesh.geometry.attributes.position, mount = new THREE.Matrix4();
    mesh.updateMatrix();
    mesh.geometry.applyMatrix4(mount.copy(mesh.matrix));
    mesh.position.set(0, 0, 0); mesh.quaternion.identity();
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + .39 * p.getY(i) * THREE.MathUtils.clamp((p.getX(i) - .279) / (len - .283), 0, 1));
    mesh.geometry.computeVertexNormals();
    return mesh;
  };
  const rearCap = lean(loft([
    body(.279, .013, -.040, .0665, .1165),
    body(.288, .012, -.036, .066, .113),
    body(len - .004, 0, -.013, .058, .084, 3),
  ], shellBlack, 'none', 5));
  const face = P.plate(P.sectionRing({ w: .0575, h: .0835, n: 3 }, 28).map(({ x, y }) => [x, y]), .002,
    { material: shellBlack, bevel: 0, holes: [{ x: .013, y: 0, r: .018 }] });
  face.rotation.y = -Math.PI / 2;
  face.position.set(len - .0045, 0, -.013);
  lean(face);
  const tip = P.lathe([
    [.013, len - .040], [.013, len - .001], [.0145, len], [.018, len], [.0185, len - .004],
    [.017, len - .008], [.017, len - .040],
  ], { axis: 'x', closed: true, material: innerTube, segments: 28 });
  const seam = loft([[.276, .013, -.0400, .0675, .1175], [.279, .013, -.0400, .0690, .1190], [.282, .013, -.0395, .0675, .1165]]
    .map(p => body(...p)), M.darkSteel, 'none', 2);
  const front = loft([[.010, .013, -.021, .067, .094], [.013, .013, -.021, .0695, .0965], [.016, .013, -.021, .068, .095]]
    .map(p => body(...p)), M.darkSteel, 'none', 2);
  const inset = scriptOn(sleeve);
  // Clamping screws round both rims of the sleeve.
  const screws = [[.024, .046, -.0535], [.024, -.022, -.0535], [.267, .058, -.0715], [.267, -.030, -.0725]]
    .map(p => bolt(V(...p), V(0, 0, -1), .004));

  const can = onCan(group(taper, sides, rearCap, face, tip, seam, front, inset, ...screws));
  can.userData.inlet = { pos: V(0, 0), dir: X.clone() };
  can.userData.outlet = { pos: V(len, 0), dir: X.clone() };
  part('muffler', 'Black right silencer', 'exhaust', can, [-.36, .12, .48],
    'Flat-sided black sleeve that deepens rearward, with a slanted end cap.', 'Coated and brushed stainless steel', 2.21);

  // Exhaust fiche ref 5: the plain stainless cover that wraps the inlet pipe ahead of the sleeve.
  const cone = loft([
    body(-.108, .017, -.002, .049, .049, 2),
    body(-.104, .017, -.003, .051, .051, 2),
    body(-.050, .015, -.011, .059, .073, 2.5),
    body(.010, .013, -.021, .066, .0925, 3.4),
  ], new THREE.MeshStandardMaterial({ color: 0xb4b3af, metalness: .6, roughness: .36 }), 'none', 10);
  part('silencer_protection', 'Silencer inlet heat shield', 'exhaust', onCan(group(cone)),
    [-.18, .07, .50], 'Plain stainless cone covering the inlet pipe ahead of the black sleeve.', 'Stainless steel', .14);

  const hanger = P.plate(P.roundedHull([[.166, .478, .013], [.151, .442, .011], [.122, .403, .013],
    [.155, .405, .008]]), .006, { material: shellBlack, holes: [{x: .166, y: .478, r: .007}] });
  hanger.position.z = .152;
  const bush = along(P.lathe([[.005, -.008], [.010, -.008], [.010, .008], [.005, .008]],
    { axis: 'z', closed: true, material: M.rubber }), V(.166, .478, .152), Z, 'z');
  const ear = P.rectTube([[.133, .405, .152], [.140, .397, .172], [.144, .388, .183]], .024, .007,
    { material: shellBlack, bendRadius: .008 });
  part('silencer_hanger', 'Silencer support and isolator', 'exhaust',
    group(hanger, bush, ear, bolt(V(.166, .478, .161), Z, .008)), [-.15, .16, .40],
    'Rubber-isolated lug tying the can to the right pillion bracket.', 'Steel and rubber', .19);
  return outlet.clone();
}

export const vitSystemPorts = {
  headWater: vitHeadWaterSeat,
  pumpWater: V(.948, .385, .079),
  spark: V(.901, .664),
  tankPumpFlange: V(.780, .737),
};

function buildCooling(part) {
  const centre = V(1.003, .598);
  // The core leans back with the fork, read from the MY22 side photos (estimate).
  const tilt = new THREE.Quaternion().setFromAxisAngle(Z, -.20);
  const rootPoint = p => V(...p).applyQuaternion(tilt).add(centre);
  const onRadiator = obj => {
    obj.position.copy(centre);
    obj.quaternion.copy(tilt);
    return obj;
  };
  const coreMat = plastic('#303337');
  const capPoint = [-.001, .085, -.058];
  const core = group(box(.018, .147, .230, .0015, M.blackSteel, [0, 0, 0]));
  const finGeometry = new THREE.BoxGeometry(.020, .00145, .226);
  const fins = new P.GeoBuilder();
  for (let i = 0; i < 44; i++) {
    fins.add(finGeometry, P.mat4([.001, -.072 + i * .00335, 0]));
  }
  core.add(new THREE.Mesh(fins.build(), coreMat));
  for (const z of [-.125, .125]) {
    core.add(box(.029, .164, .022, .007, shellBlack, [0, 0, z]),
      box(.022, .026, .016, .003, M.blackSteel, [-.016, .061, z * 1.03]));
  }
  for (const y of [-.077, .077]) {
    core.add(box(.025, .007, .235, .002, M.darkSteel, [0, y, 0]));
  }
  const inLocal = [-.027, .040, -.124], outLocal = [-.025, -.057, .123];
  for (const p of [inLocal, outLocal]) {
    const neck = P.lathe([[.009, 0], [.012, 0], [.012, .017], [.013, .021], [.009, .021]],
      { axis: 'x', segments: 18, closed: true, material: M.castAlu });
    core.add(at(neck, ...p));
  }
  core.add(P.bentTube([[.001, .065, -.125], [.001, .077, -.121], [.001, .077, -.058], capPoint],
    .008, { bendRadius: .006, radial: 12, material: shellBlack }));
  core.userData.inlet = rootPoint(inLocal);
  core.userData.outlet = rootPoint(outLocal);
  part('radiator', 'Crossflow radiator', 'cooling', onRadiator(core), [.44, .09, 0],
    'Black fin core with tall side tanks and transverse passages.', 'Brazed aluminium', 1.05);

  const cap = P.lathe([
    [.010, -.010], [.012, -.010], [.012, -.002], [.019, -.002],
    [.019, .003], [.016, .006], [0, .006],
  ], { axis: 'y', segments: 24, material: M.zincBolt });
  const capWings = box(.044, .004, .011, .0018, M.zincBolt, capPoint);
  part('radiator_cap', 'Radiator pressure cap', 'cooling', onRadiator(group(at(cap, ...capPoint), capWings)),
    [.22, .28, -.17], 'Bayonet cap with grip tabs and a return connection to the expansion tank.', 'Zinc-plated steel', .06);

  for (const s of [-1, 1]) {
    const side = s < 0 ? 'left' : 'right';
    const z = s * .144;
    const window = P.roundedHull([[.001, -.048, .014], [.006, .045, .014]]);
    const outer = P.roundedHull([[-.012, -.064, .010], [.006, -.064, .012], [.014, .047, .013],
      [-.005, .075, .011], [-.027, .070, .009]]);
    const cover = at(P.plate(outer, .009,
      { material: shellBlack, bevel: .002, holes: [window] }), 0, 0, z);
    const trimMat = s > 0 ? brushed : M.darkSteel;
    const trim = at(P.plate(P.roundedHull([[.001, -.048, .018], [.006, .045, .017]]), .002,
      { material: trimMat, bevel: .00055, holes: [window] }), 0, 0, z + s * .0049);
    const pocket = at(P.plate(window, .002, { material: M.blackPlastic, bevel: .00055 }), 0, 0, z - s * .0049);
    const mount = P.rectTube([[-.022, .065, z - s * .006], [-.048, .069, z - s * .018],
      [-.059, .081, z - s * .031]], .012, .006, { material: M.blackSteel });
    // Black infill in the front triangle of the trellis, side trim fiche refs 21 and 23.
    const infill = P.plate(P.filletPolygon(s > 0 ? [[.932, .728], [.932, .645], [.948, .648], [1.026, .744], [1.018, .762]]
      : [[.932, .728], [.932, .645], [.948, .648], [.996, .707], [.992, .752]], .006),
      .005, { material: shellBlack, bevel: .0015 });
    infill.geometry.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, -.62 * s, 0, 1, s * (.110 + .62 * .930), 0, 0, 0, 1));
    part('radiator_shroud_' + side, 'Radiator side cover (' + side + ')', 'cooling',
      group(infill, onRadiator(group(cover, trim, pocket, mount,
        bolt(V(-.020, .069, z + s * .005), V(0, 0, s), .005)))),
      [.16, .08, s * .38], 'Moulded side shroud with an inset trim strip, upper frame mount and the adjoining frame triangle cover.', 'Polymer and alloy', .15);
  }

  const fanOrigin = V(-.017, .012, -.058);
  const fan = P.lathe([[.057, -.012], [.062, -.012], [.063, .004], [.057, .004]],
    { axis: 'x', closed: true, material: M.blackPlastic });
  const blades = [];
  for (let i = 0; i < 7; i++) {
    const blade = P.plate(P.roundedHull([[.015, 0, .004], [.045, .010, .009], [.049, .030, .006],
      [.026, .016, .006]]), .002, { material: coreMat, bevel: .0005 });
    blade.quaternion.setFromUnitVectors(Z, X).premultiply(new THREE.Quaternion().setFromAxisAngle(X, i * Math.PI * 2 / 7));
    blade.position.x = -.004;
    blades.push(blade);
  }
  const hub = P.lathe([[0, -.018], [.019, -.018], [.020, -.007], [.018, .002], [0, .002]],
    { axis: 'x', segments: 22, material: coreMat });
  const fanAssembly = group(fan, hub, ...blades);
  fanAssembly.position.copy(fanOrigin);
  const ears = [-1, 1].map(s => box(.009, .015, .034, .003, M.blackPlastic, [-.016, .058, -.058 + s * .045]));
  const fanPlug = [-.036, .046, .039];
  part('cooling_fan', 'Electric radiator fan', 'cooling', onRadiator(group(fanAssembly, ...ears,
    box(.012, .016, .016, .002, coreMat, fanPlug))), [-.16, .14, .31],
    'Seven-blade puller fan and moulded shroud behind the fin core.', 'Polymer and steel', .42);

  const thermostatC = V(.944, .594, -.146);
  const thermo = P.lathe([
    [0, -.021], [.010, -.021], [.010, -.011], [.017, -.007], [.017, .007],
    [.010, .011], [.010, .021], [0, .021],
  ], { axis: 'y', segments: 22, material: M.blackPlastic });
  const housing = at(thermo, ...thermostatC.toArray());
  part('thermostat', 'Coolant thermostat', 'cooling', housing, [.06, .25, -.28],
    'In-line thermostat upstream of the radiator hot-side inlet.', 'Polyamide and brass', .10);
  const hot = [
    P.hose([vitSystemPorts.headWater, V(.925, .546, -.117), V(.944, .554, -.142),
      thermostatC.clone().addScaledVector(Y, -.019)], .012),
    P.hose([thermostatC.clone().addScaledVector(Y, .019), V(.951, .640, -.142), core.userData.inlet], .012),
  ];
  const cold = P.hose([core.userData.outlet, V(.960, .490, .121), V(.974, .455, .125),
    V(.982, .411, .129), V(.962, .388, .113), vitSystemPorts.pumpWater], .012);
  const reserve = V(.858, .699, -.060);
  const reserveTube = P.hose([rootPoint(capPoint), V(.920, .644, -.047), V(.897, .675, -.057),
    V(.871, .674, -.073), reserve.clone().add(V(.013, -.023, -.013))], .004, { clamps: false });
  const hoses = group(...hot, cold, reserveTube);
  hoses.userData.paths = [...hot, cold, reserveTube].map(h => h.userData.path);
  part('coolant_hoses', 'Moulded coolant hoses', 'cooling', hoses, [.16, .10, .45],
    'Hoses connect the hot head outlet to the thermostat and radiator, and the cold return to the water pump.', 'Reinforced EPDM', .30);

  const reservoir = loft([
    { pos: [-.049, -.011, 0], w: .025, h: .037, n: 2.8 },
    { pos: [-.032, 0, 0], w: .039, h: .057, n: 3.3 },
    { pos: [.013, 0, 0], w: .039, h: .054, n: 3.3 },
    { pos: [.029, .005, 0], w: .028, h: .045, n: 2.8 },
  ], plastic('#b7b2a1'));
  const lid = P.lathe([[0, 0], [.011, 0], [.012, .008], [.010, .011], [0, .011]],
    { axis: 'y', segments: 18, material: M.blackPlastic });
  const tank = group(reservoir, at(lid, .013, .028), box(.036, .004, .041, .0015, M.blackSteel, [-.014, -.011, 0]),
    // Black outer cover seen through the left side of the frame.
    box(.092, .064, .004, .0015, M.blackPlastic, [-.010, -.036, -.0295]),
    ...[[-.044, -.052], [-.020, -.060]].map(([x, y]) => bolt(V(x, y, -.0325), Z.clone().negate(), .005)));
  tank.position.copy(reserve);
  part('coolant_reservoir', 'Coolant expansion tank', 'cooling', tank, [.05, .25, -.40],
    'Moulded expansion reservoir tucked behind the left side of the radiator.', 'Polyethylene', .18);
  return rootPoint(fanPlug);
}

function buildIntake(part, L) {
  const ring = (x, y, w, d) => P.roundedRectPoints(d, w, .015, 4)
    .map(p => V(x + p.x, y, p.y));
  const boxRings = [
    ring(.666, .631, .122, .131),
    ring(.646, .662, .166, .173),
    ring(.628, .718, .162, .191),
    ring(.628, .725, .161, .190),
    ring(.628, .725, .153, .182),
    ring(.639, .703, .151, .174),
  ];
  const wall = P.loft(boxRings, { material: M.blackPlastic, caps: false });
  const floor = box(.127, .005, .116, .003, M.blackPlastic, [.666, .634, 0]);
  const ribs = [];
  for (const z of [-.077, .077]) {
    for (const x of [.597, .628, .660, .691]) {
      ribs.push(box(.005, .040, .008, .0013, M.blackPlastic, [x, .691, z]));
    }
  }
  const neckLocal = V(.722, .647);
  const neck = P.lathe([[.024, -.007], [.030, -.007], [.030, .010], [.024, .010]],
    { axis: 'x', closed: true, material: M.blackPlastic });
  part('airbox', 'Moulded airbox', 'fuel', group(wall, floor, at(neck, ...neckLocal.toArray()), ...ribs),
    [-.16, .24, -.25], 'Under-tank airbox with a recessed filter seat and lower forward spigot.', 'Moulded polyamide', .68);

  const filterMat = plastic('#a3774a');
  const filterFlange = box(.148, .005, .130, .0025, M.rubber, [.629, .715, 0]);
  const pleats = new P.GeoBuilder();
  for (let i = 0; i < 21; i++) {
    for (const s of [-1, 1]) {
      pleats.add(new THREE.BoxGeometry(.004, .0012, .103),
        P.mat4([.570 + (i + .19 * s) * .0059, .719, 0], [0, 0, s * .55]));
    }
  }
  part('air_filter', 'Pleated air filter element', 'fuel', group(filterFlange,
    new THREE.Mesh(pleats.build(), filterMat)), [-.17, .41, 0],
    'Rectangular pleated element seated in a moulded rubber seal.', 'Filter media and rubber', .11);

  const lid = loft([
    { pos: [.539, .724, 0], w: .136, h: .008, n: 3.2 },
    { pos: [.583, .730, 0], w: .157, h: .018, n: 3.5 },
    { pos: [.666, .730, 0], w: .155, h: .018, n: 3.5 },
    { pos: [.721, .724, 0], w: .145, h: .008, n: 3.2 },
  ], shellBlack);
  const lidRibs = [-1, 1].flatMap(s => [
    P.rectTube([[.554, .733, s * .051], [.629, .745, s * .023], [.709, .731, s * .054]],
      .006, .004, { material: M.blackPlastic, bendRadius: .008 }),
    bolt(V(.553, .731, s * .049), Y, .005), bolt(V(.708, .730, s * .056), Y, .005),
  ]);
  part('air_filter_cover', 'Airbox service lid', 'fuel', group(lid, ...lidRibs), [-.08, .50, .15],
    'Removable ribbed cover above the pleated element.', 'Moulded polyamide', .16);

  const snoutRing = (p, width, tall) => P.sectionRing({w: width, h: tall, n: 3.0}, 28)
    .map(({x,y}) => V(p[0], p[1] + y, p[2] + x));
  const snoutSections = [
    [[.561, .703, -.041], .059, .037], [[.533, .715, -.040], .054, .035],
    [[.490, .723, -.043], .047, .028], [[.430, .741, -.055], .048, .031],
  ];
  const snorkel = P.loft([
    ...snoutSections.map(([p, w, h]) => snoutRing(p, w, h)),
    ...[...snoutSections].reverse().map(([p, w, h]) => snoutRing(p, w - .005, h - .005)),
  ], { material: M.blackPlastic, closed: true, caps: false });
  part('intake_snorkel', 'Rear-facing intake snorkel', 'fuel', snorkel, [-.23, .36, -.17],
    'Flattened moulded duct feeding cool air into the filter chamber from the under-seat space.', 'Moulded polymer', .15);

  const throttleIn = V(.744, .620);
  const throttleDir = L.intakePort.clone().sub(throttleIn).normalize();
  const throttleLen = .049;
  const throttleOut = throttleIn.clone().addScaledVector(throttleDir, throttleLen);
  const boot = P.intakeBoot(neckLocal.clone().add(V(.010, 0)), throttleIn, {
    r: .029, rEnd: .030, ribs: 2, via: [V(.738, .635)],
  });
  const manifold = P.intakeBoot(throttleOut, L.intakePort, { r: .030, rEnd: .027, ribs: 0 });
  manifold.userData.path = [throttleOut, L.intakePort.clone()];
  part('intake_boot', 'Airbox connection boot', 'fuel', boot, [-.13, .31, -.31],
    'Short corrugated inlet sleeve coupling the airbox and throttle body.', 'Moulded rubber', .11);
  part('intake_fitting', 'Cylinder-head intake manifold', 'fuel', manifold,
    [-.15, .12, -.46], 'Insulating sleeve between the throttle body and cylinder head.', 'Rubber and steel', .12);
  const throttleCasting = P.lathe([
    [.023, 0], [.029, 0], [.030, .009], [.035, .013], [.035, .036],
    [.030, .040], [.029, throttleLen], [.023, throttleLen],
  ], { axis: 'x', closed: true, segments: 32, material: M.castAlu });
  const butterfly = new THREE.Mesh(new THREE.CylinderGeometry(.0228, .0228, .0012, 28), brushed);
  butterfly.position.x = .024;
  butterfly.rotation.z = .69;
  const axle = P.tube([[.024, 0, -.031], [.024, 0, .051]], .0035, { material: M.steel, radial: 8 });
  const motor = box(.038, .034, .031, .005, M.blackPlastic, [.026, -.001, .041]);
  const plug = box(.022, .017, .015, .003, M.greyPlastic, [.022, .008, .061]);
  const throttle = along(group(throttleCasting, butterfly, axle, motor, plug), throttleIn, throttleDir);
  throttle.userData.boreM = .046;
  throttle.userData.inlet = throttleIn;
  throttle.userData.outlet = throttleOut;
  part('throttle_body', '46 mm Bosch throttle body', 'fuel', throttle, [-.08, .20, .34],
    'Electronic butterfly with a 46 mm machined bore, integrated actuator and electrical connector.', 'Cast aluminium and polymer', .42);

  const nozzle = V(.775, .628, .012);
  const injectorDir = V(-.23, .92, .23).normalize();
  const top = nozzle.clone().addScaledVector(injectorDir, .046);
  const jet = P.lathe([
    [0, 0], [.004, 0], [.005, .006], [.006, .008], [.006, .014], [.009, .017],
    [.009, .031], [.006, .033], [.006, .040], [.008, .041], [.008, .046], [0, .046],
  ], { axis: 'x', segments: 22, material: brushed });
  const jetPlugPoint = top.clone().add(V(-.007, -.011, .012));
  const injector = group(along(jet, nozzle, injectorDir),
    box(.016, .016, .021, .002, M.blackPlastic, jetPlugPoint.toArray()));
  part('fuel_injector', 'Fuel injector', 'fuel', injector, [-.12, .23, .27],
    'Sealed solenoid injector delivering fuel into the throttle body above its butterfly.', 'Steel and polymer', .07);
  return { injectorTop: top, injectorPlug: jetPlugPoint, throttlePlug: V(.022, .008, .061).applyQuaternion(throttle.quaternion).add(throttleIn) };
}

function buildFuel(part, injectorTop) {
  const flange = vitSystemPorts.tankPumpFlange;
  const pump = P.lathe([
    [0, -.005], [.029, -.005], [.032, -.001], [.032, .005], [.021, .007], [.017, .014],
    [.016, .017], [.016, .055], [.012, .059], [0, .059],
  ], { axis: 'y', segments: 28, material: M.castAlu });
  const mesh = box(.057, .010, .025, .004, plastic('#a8916f'), [.009, .062, -.004]);
  const pumpBody = group(pump, mesh, box(.031, .013, .018, .003, M.blackPlastic, [-.009, -.009, -.016]));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    pumpBody.add(bolt(V(.025 * Math.cos(a), -.006, .025 * Math.sin(a)), V(0, -1), .005));
  }
  const outletLocal = V(.023, -.013, .022);
  const pumpOutlet = P.tube([[.017, -.005, .014], outletLocal], .005,
    { material: M.zincBolt, radial: 10 });
  pumpBody.add(pumpOutlet);
  pumpBody.position.copy(flange);
  const fuelOutlet = outletLocal.clone().add(flange);
  pumpBody.userData.outlet = fuelOutlet;
  part('fuel_pump', 'In-tank fuel pump', 'fuel', pumpBody, [.11, .38, .11],
    'Submerged pump and pickup strainer, mounted to a sealed four-bolt flange below the tank.', 'Aluminium, polymer and steel', .44);
  const hose = P.hose([fuelOutlet, V(.810, .711, .037), V(.800, .693, .045),
    V(.777, .688, .037), injectorTop], .0047);
  part('fuel_hose', 'Injector fuel supply hose', 'fuel', hose, [.02, .24, .33],
    'Reinforced high-pressure line connecting the tank pump to the injector.', 'Reinforced elastomer', .055);
  return flange.clone().add(V(-.012, -.012, -.023));
}

function buildElectrical(part, L, terminals) {
  // Tuck the terminals below the saddle pan, aft of the relay and ECU.
  const batteryC = V(.315, .674);
  const battery = P.battery({ w: .090, h: .082, d: .141 });
  const vent = battery.getObjectByName('vent');
  vent.geometry.dispose();
  battery.remove(vent);
  battery.position.copy(batteryC);
  const posBat = batteryC.clone().add(V(-.090 * .36, .088));
  const negBat = batteryC.clone().add(V(.090 * .36, .088));
  part('battery', '12 V / 8 Ah starter battery', 'electrical', battery, [-.23, .32, -.19],
    'Sealed battery under the seat supplies the starter, ignition, EFI and lamps.', 'Lead-acid cells and polypropylene', 2.71);
  const tray = [
    box(.111, .008, .158, .003, M.blackPlastic, [0, -.004, 0]),
    ...[-1, 1].map(s => box(.108, .033, .006, .002, M.blackPlastic, [0, .009, s * .077])),
    P.rectTube([[.007, -.003, -.076], [.007, .082, -.077], [.007, .086, .075], [.007, -.002, .076]],
      .0035, .017, { material: M.rubber, bendRadius: .006, up: [1, 0, 0] }),
  ];
  const holder = group(...tray);
  holder.position.copy(batteryC);
  part('battery_holder', 'Battery tray and strap', 'electrical', holder, [-.22, .15, -.31],
    'Moulded support tray with a rubber retaining strap between the seat rails.', 'Polymer and rubber', .23);
  const relayC = V(.419, .740, .058);
  const relay = group(box(.040, .028, .028, .004, M.blackPlastic, relayC.toArray()),
    box(.040, .006, .035, .002, M.rubber, relayC.clone().add(V(0, -.016)).toArray()));
  const relayIn = relayC.clone().add(V(-.011, .018));
  const relayOut = relayC.clone().add(V(.011, .018));
  relay.add(bolt(relayIn, Y), bolt(relayOut, Y));
  part('starter_relay', 'Starter solenoid relay', 'electrical', relay, [-.21, .22, .24],
    'Rubber-mounted relay and high-current terminals beside the battery.', 'Polymer, copper and steel', .10);
  const ecuC = V(.433, .697, -.042);
  const ECU = at(P.cdiBox({ w: .100, h: .030, d: .071, material: shellBlack }), ...ecuC.toArray());
  ECU.add(box(.054, .0014, .041, .0005, brushed, [.008, .015, 0]));
  const ecuPlug = ecuC.clone().add(V(-.058, -.005));
  part('ecu', 'Bosch engine control unit', 'electrical', ECU,
    [-.19, .19, -.42], 'Sealed engine controller with mount band and multipin harness connector.', 'Aluminium and sealed electronics', .30);

  const regC = V(.555, .612, -.075);
  const rectifier = at(P.regulator({ w: .059, h: .044, d: .014, fins: 7, material: M.blackCastAlu }), ...regC.toArray());
  rectifier.rotation.y = Math.PI;
  part('regulator', 'Voltage regulator and rectifier', 'electrical', rectifier, [-.09, .04, -.44],
    'Finned voltage regulator on the left side behind the cylinder.', 'Aluminium and sealed electronics', .23);
  const hornC = V(.948, .684, .033);
  const horn = at(P.horn({ dia: .058 }), ...hornC.toArray());
  horn.rotation.y = Math.PI / 3;
  part('horn', 'Disc horn', 'electrical', horn, [.31, .23, .31],
    'Compact single horn mounted ahead of the tank behind the headstock.', 'Pressed steel', .16);

  const coilC = V(.825, .702, .059);
  const coil = at(P.ignitionCoil({ length: .063, dia: .028 }), ...coilC.toArray());
  coil.rotation.y = .18;
  const tower = coil.userData.leadOut.clone().applyQuaternion(coil.quaternion).add(coilC);
  const lead = P.hose([tower, V(.884, .697, .054), V(.904, .684, .045),
    V(.905, .678, .021), vitSystemPorts.spark], .0041, { clamps: false });
  const ignition = group(coil, lead);
  ignition.userData.path = lead.userData.path;
  part('ignition_coil', 'Ignition coil and HT lead', 'electrical', ignition, [.05, .28, .36],
    'Inductive coil wired to the central spark plug cap by a moulded high-voltage lead.', 'Coil steel, resin and silicone', .26);

  const backbone = [
    L.headTop.clone().add(V(-.024, -.090, .008)), V(.970, .800, .022), V(.906, .733, .065),
    V(.822, .728, .077), V(.693, .703, .083), V(.530, .706, .075), V(.470, .719, .062),
    V(.407, .729, .006), V(.378, .751, -.006), ecuPlug,
  ];
  const branchRoutes = [
    [backbone[1], V(.975, .729, .069), V(.950, .682, .067), hornC],
    [backbone[2], V(.937, .661, .077), V(.937, .618, .078), terminals.fanPlug],
    [backbone[3], V(.816, .714, .079), coilC.clone().add(V(-.031, 0, .004))],
    [backbone[4], V(.725, .689, .085), V(.749, .669, .076), terminals.throttlePlug],
    [backbone[4], V(.728, .698, .053), V(.754, .689, .036), terminals.injectorPlug],
    [backbone[3], V(.812, .726, -.032), terminals.pumpPlug],
    [backbone[7], V(.452, .738, -.062), V(.508, .724, -.064), V(.534, .655, -.066), regC.clone().add(V(0, -.027))],
    [backbone[8], V(.314, .766, -.043), V(.192, .776, -.061), V(.070, .799, -.058), V(-.049, .782, -.041)],
    [backbone[4], V(.747, .627, .090), V(.783, .522, .097), V(.806, .417, .098),
      V(.873, .336, .095), V(.902, .255, .093), V(.900, .228, .076)],
  ];
  const loom = group(P.tube(backbone, .007, { material: M.blackPlastic, segments: 32, radial: 12 }),
    ...branchRoutes.map(route => P.tube(route, .0032,
      { material: M.blackPlastic, segments: 12, radial: 8 })));
  const diagnostic = box(.023, .017, .015, .003, M.blackPlastic, [.382, .750, .014]);
  loom.add(diagnostic);
  part('wire_loom', 'Main wiring harness', 'electrical', loom, [-.03, .32, .36],
    'Wrapped harness and branches for lighting, ignition, EFI, cooling fan, charger and oxygen sensor.', 'Insulated copper and loom wrap', .55);

  const starterTerminal = L.crank.clone().add(V(-.085, .1405, -.036));
  const feed = M.rubber;
  const starterWires = [
    P.tube([posBat, V(.292, .764, .031), V(.358, .764, .060), relayIn], .0038, { radial: 8, segments: 12, material: feed }),
    P.tube([relayOut, V(.457, .755, .081), V(.491, .690, .090), V(.593, .635, .087),
      V(.677, .575, .072), V(.723, .508, .022), starterTerminal], .0038, { radial: 8, segments: 22, material: feed }),
    P.tube([negBat, V(.354, .763, -.031), V(.411, .746, -.081), V(.492, .668, -.088),
      V(.572, .590, -.083), V(.627, .501, -.084)], .0036, { radial: 8, segments: 18, material: M.rubber }),
  ];
  part('main_harness', 'Starter and ground cables', 'electrical', group(...starterWires), [-.19, .29, -.41],
    'Heavy power and ground cables linking the battery, starter relay and engine.', 'Insulated copper', .20);
}

export function buildSystems(ctx) {
  // Retain root-space route metadata and merge meshes within each selectable
  // assembly to keep the static geometry inexpensive to draw.
  const part = (id, name, category, object, explode, desc, material, mass) =>
    ctx.part(id, name, category, object.isGroup ? P.mergeByMaterial(object) : object, explode, desc, material, mass);
  buildHeader(part);
  ctx.exhaustOutlet = buildSilencer(part);
  const fanPlug = buildCooling(part);
  const intake = buildIntake(part, ctx.L);
  const pumpPlug = buildFuel(part, intake.injectorTop);
  buildElectrical(part, ctx.L, { ...intake, fanPlug, pumpPlug });
}
