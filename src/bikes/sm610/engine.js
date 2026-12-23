import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { sm610ValveTimingDeg } from '../../data/sm610.js';

// OEM fiche 051002–051013 and workshop manual A.4/A.7. The manual
// omits the rod length, installed cylinder angle and valve timing in degrees.
const CRANK = [0.805, 0.415, 0];
const AXIS_TILT = THREE.MathUtils.degToRad(12);
const BORE = 0.098;
const STROKE = 0.0764;
const ROD = 0.135;
const CROWN = 0.041;
const DECK = STROKE / 2 + ROD + CROWN + 0.001;
const BASE = 0.091;
const CAM = 0.344;
const CAM_Z = 0.065; // Estimated timing plane inboard of the right cradle rail.
const VALVE_ANGLE = THREE.MathUtils.degToRad(20);
const VALVE_LENGTH = 0.110;
const ROCKER_REACH = 0.02958;
const ROCKER_DROP = ROCKER_REACH * Math.tan(VALVE_ANGLE);
const ROCKER_RADIUS = Math.hypot(ROCKER_REACH, ROCKER_DROP);
const CAM_PAD_ANGLE = THREE.MathUtils.degToRad(74);
const CAM_PAD_RADIUS = 0.004;
const CAM_BASE_RADIUS = 0.014;
const CAM_LOBE_OFFSET = 0.011;
const SPRING_LENGTH = 0.037;
const PRIMARY = [32, 75];
const GEARS = [[13, 34], [16, 29], [20, 27], [22, 24], [24, 22], [26, 20]];
const MAIN = [-0.119, 0.058];
const OUTPUT = [-0.175, 0.035];
const PRIM_MODULE = 2 * Math.hypot(...MAIN) / (PRIMARY[0] + PRIMARY[1]);
const TRANSMISSION_DISTANCE = Math.hypot(MAIN[0] - OUTPUT[0], MAIN[1] - OUTPUT[1]);
const CASE = withFinish(new THREE.MeshStandardMaterial({ color: 0xaaaeb0, metalness: 0.77, roughness: 0.56 }), 'cast');
const COVER = withFinish(new THREE.MeshStandardMaterial({ color: 0x474748, metalness: 0.45, roughness: 0.5 }), 'castDark');
const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const vector = (coords) => new THREE.Vector3(...coords);
const local = (bike) => bike.map((value, i) => value - CRANK[i]);

// Estimated transverse front engine mount shared by both cradle plates.
export const ENGINE_FRONT_MOUNT = { x: 0.940, y: 0.370, seatZ: 0.0785, bore: 0.0055 };

export const ENGINE_CONNECTIONS = {
  exhaust: [[0.956, 0.692, -0.040], [0.956, 0.692, 0.040]],
  intake: [0.672, 0.738, 0],
  coolant: [0.926, 0.770, -0.101],
};

function at(object, [x, y, z]) {
  object.position.set(x, y, z);
  return object;
}

function pack(...objects) {
  const group = new THREE.Group();
  group.add(...objects);
  return group;
}

function roundPlate(outline, thickness, material, options = {}) {
  return new THREE.Mesh(P.plateGeometry(outline, thickness, { bevel: 0.001, ...options }), material);
}

function ring(from, to, outer, inner, material, segments = 28) {
  const origin = vector(from);
  const direction = vector(to).sub(origin);
  const h = direction.length();
  const part = P.lathe([[inner, 0], [outer, 0], [outer, h], [inner, h]], { material, segments, closed: true });
  part.position.copy(origin);
  part.quaternion.setFromUnitVectors(Y, direction.normalize());
  return part;
}

function boltRow(points, sign, diameter = 0.006) {
  const builder = new P.GeoBuilder();
  const bolt = P.boltHeadGeometry(diameter, 'flange');
  for (const point of points) {
    const transform = new THREE.Matrix4().compose(vector(point), new THREE.Quaternion().setFromUnitVectors(Z, new THREE.Vector3(0, 0, sign)), new THREE.Vector3(1, 1, 1));
    builder.add(bolt, transform);
  }
  return new THREE.Mesh(builder.build(), M.zincBolt);
}

// BikeModel uses a seat-to-seat sine^1.5 lift curve. Extend its endpoints
// symmetrically so the calibrated marks occur at 1 mm of visual valve lift.
function seatTiming(open, close, lift) {
  const fraction = Math.asin((0.001 / lift) ** (2 / 3)) / Math.PI;
  const ramp = fraction * (close - open) / (1 - 2 * fraction);
  return [open - ramp, close + ramp];
}

export function buildEngine({ b, add, S }) {
  const engine = b.node('engine', b.root, CRANK);
  const cyl = b.node('cylFrame', engine);
  cyl.rotation.z = -AXIS_TILT;
  const axis = Y.clone().applyAxisAngle(Z, -AXIS_TILT);
  const r = b.rig;
  r.engine = engine;
  const valveLiftIn = (S?.engine?.valve_lift_in_mm ?? 10) / 1000;
  const valveLiftEx = (S?.engine?.valve_lift_ex_mm ?? 9.5) / 1000;
  const timing = sm610ValveTimingDeg;
  const [ivo, ivc] = seatTiming(timing.ivo, timing.ivc, valveLiftIn);
  const [evo, evc] = seatTiming(timing.evo, timing.evc, valveLiftEx);
  Object.assign(b.engineParams, {
    cylinderAxis: axis, stroke: STROKE, rodLength: ROD, valveLiftIn, valveLiftEx, ivo, ivc, evo, evc,
  });

  function part(id, name, object, explode, spec, group = 'engine', parent = engine, explodeDelay = 0.33) {
    return add({ id, name, object, explode, group, parent, explodeDelay, info: { desc: spec + '.' } });
  }

  // The casting widens around the two largest output wheels behind the crank.
  const shell = [
    [-0.237, 0.025], [-0.228, 0.073], [-0.195, 0.098], [-0.148, 0.110], [-0.062, 0.108],
    [0.006, 0.095], [0.080, 0.096], [0.114, 0.070], [0.127, 0.022], [0.127, -0.038],
    [0.102, -0.095], [0.059, -0.128], [0.013, -0.144], [-0.079, -0.135], [-0.139, -0.108],
    [-0.191, -0.063], [-0.225, -0.020],
  ];
  // A thin centre seam stays behind the covers in the assembled view.
  part('crankcase_gasket', 'Crankcase joint gasket', roundPlate(shell, 0.001, M.gasket, { bevel: 0 }), [0, -0.15, 0], 'Vertically split joint', 'engine', engine, 0.47);
  for (const [side, sign, depth, bosses] of [
    ['left', -1, 0.067, [{ x: OUTPUT[0], y: OUTPUT[1], r: 0.027, h: 0.013 }, { x: -0.163, y: -0.04, r: 0.012, h: 0.015 }]],
    ['right', 1, 0.065, [{ x: MAIN[0], y: MAIN[1], r: 0.027, h: 0.006 }, { x: 0.071, y: -0.04, r: 0.015, h: 0.01 }]],
  ]) {
    const half = P.crankcaseHalf({ outline: shell, side, depth, material: CASE, rimRadius: 0.012, bosses, boltCount: 12 });
    const { x, y, seatZ, bore } = ENGINE_FRONT_MOUNT;
    const mount = ring(local([x, y, 0]), local([x, y, sign * seatZ]), 0.016, bore, CASE, 32);
    mount.name = 'frontMountSeat';
    half.add(mount);
    part('crankcase_' + side, (sign < 0 ? 'Left' : 'Right') + ' crankcase half', half, [-0.02, -0.08, sign * 0.30], 'Cast aluminium case half');
  }

  const statorCover = P.caseCover({
    outline: P.roundedHull([[0.004, -0.022, 0.094], [-0.052, 0.050, 0.044], [-0.106, 0.094, 0.034], [0.040, 0.037, 0.062]]),
    side: 'left', depth: 0.062, dome: 0.021, material: COVER, boltCount: 10,
  });
  at(statorCover, [0, 0, -0.066]);
  // Shallow concentric bosses around the electrical and oil inspection ports.
  statorCover.add(ring([0,-.015,-.061],[0,-.015,-.064],.068,.064,COVER,40));
  const statorCap = P.caseCover({ outline: P.circlePoints(0.028, 36, 0.004, -0.022), side: 'left', depth: 0.006, dome: 0.002, flange: 0.004, flangeT: 0.002, boltCount: 3, material: COVER });
  statorCover.add(at(statorCap, [0, 0, -0.060]));
  const starterLobe = P.caseCover({
    outline: P.roundedHull([[-0.069, 0.094, 0.035], [-0.017, 0.040, 0.031]]),
    side: 'left', depth: 0.031, dome: 0.009, flange: 0.004, boltCount: 3, material: COVER,
  });
  statorCover.add(starterLobe);
  part('stator_cover', 'Left generator cover', statorCover, [0, 0.015, -0.53], 'Charcoal alloy casting with inspection cap', 'engine', engine, 0.2);

  const clutchCover = P.caseCover({
    outline: P.roundedHull([[...MAIN, 0.108], [0.003, -0.014, 0.068], [0.058, -0.050, 0.045], [0.066, 0.024, 0.039]]),
    depth: 0.103, dome: 0.020, material: COVER, boltCount: 11,
  });
  at(clutchCover, [0, 0, 0.064]);
  // Separate round clutch cover on the case, with its bolts and the cast maker's mark (img-005).
  const round = P.caseCover({ outline: P.circlePoints(.083, 48, ...MAIN), depth: .012, dome: .005, flange: .010, flangeT: .005, boltCount: 8, material: COVER });
  clutchCover.add(at(round, [0, 0, .0975]));
  for (const [x, y, w, h] of [[-.0085, 0, .006, .030], [.0085, 0, .006, .030], [0, 0, .013, .006]]) {
    clutchCover.add(at(P.roundedBox(w, h, .006, .001, { material: COVER }), [MAIN[0] + x, MAIN[1] + y, .110]));
  }
  const filter = P.caseCover({ outline: P.circlePoints(0.025, 32, 0.051, -0.039), depth: 0.014, flangeT: 0.004, flange: 0.004, dome: 0.005, boltCount: 3, material: COVER });
  clutchCover.add(at(filter, [0, 0, 0.094]));
  const oilPumpLobe = P.caseCover({
    outline: P.roundedHull([[0.045, -0.060, 0.041], [0.014, -0.045, 0.037]]),
    depth: 0.031, dome: 0.006, flange: 0.004, boltCount: 3, material: COVER,
  });
  clutchCover.add(oilPumpLobe);
  const balanceLobe = P.caseCover({
    outline: P.roundedHull([[0.071, 0.046, 0.052], [0.012, 0.029, 0.036]])
      .map(point => [point.x, Math.max(0.022, point.y)]),
    depth: 0.026, dome: 0.006, flange: 0.004, boltCount: 3, material: COVER,
  });
  // The low flange fits inside the front mounting plate. The shaft-end
  // bulge sits above that plate, where the shaft needs the extra depth.
  const balanceFlange = new THREE.Mesh(P.slabGeometry(
    P.roundedHull([[0.071, 0.045, 0.051], [0.012, 0.029, 0.036]]),
    0.021, { rx: 0.002, rz: 0.002 },
  ), COVER);
  clutchCover.add(at(balanceFlange, [0, 0, -0.011]));
  clutchCover.add(at(balanceLobe, [0, 0, -0.009]));
  part('clutch_cover', 'Right clutch and oil filter cover', clutchCover, [0, -0.005, 0.54], 'Charcoal alloy cover, three-screw filter cap', 'engine', engine, 0.2);
  // Black cover over the output sprocket with the raised H (img-003, img-014). Outline is a photo estimate.
  const guard = pack(roundPlate(P.filletPolygon([[.655,.392],[.648,.462],[.638,.494],[.600,.501],[.552,.482],[.530,.442],[.528,.372],[.545,.362],[.588,.364],[.606,.384]]
    .map(([x, y]) => local([x, y, 0]).slice(0, 2)), .007, 3), .006, M.blackPlastic, { bevel: .0018 }));
  for (const [x, y, w, h] of [[-.010, 0, .006, .032], [.010, 0, .006, .032], [0, 0, .016, .006]]) {
    guard.add(at(P.roundedBox(w, h, .003, .001, { material: M.blackPlastic }), [.556 - CRANK[0] + x, .428 - CRANK[1] + y, -.0042]));
  }
  for (const [x, y] of [[.636, .474], [.612, .398]]) guard.add(ring(local([x, y, -.003]), local([x, y, -.0065]), .0055, 0, M.zincBolt, 12));
  part('sprocket_cover', 'Output sprocket cover', at(P.mergeByMaterial(guard), [0, 0, -.129]), [-.03, -.05, -.60], 'Moulded cover over the 15-tooth sprocket', 'drivetrain', engine, 0.2);
  const filler = ring([-0.136, 0.137, 0.116], [-0.143, 0.160, 0.121], 0.012, 0, M.blackPlastic, 12);
  part('oil_filler', 'Oil filler cap', filler, [-0.04, 0.12, 0.12], 'Ribbed service cap', 'cooling');

  // Round central water jacket, with side bosses, a chain tunnel and machined
  // flanges. The single liner remains visible through the separated deck.
  const h = DECK - BASE;
  const block = pack(
    ring([0,0,0],[0,h,0],.067,.051,CASE,44),
    ring([0,-.013,0],[0,h,0],.051,.049,M.castIron,44),
    ring([.048,.080,.045],[.071,.080,.061],.015,.009,CASE),
  );
  const chainPassage = P.roundedRectPoints(.082,.013,.001,4).map(point => point.set(point.x,point.y-CAM_Z));
  for (const end of [0,h-.009]) {
    const deck = roundPlate(P.roundedRectPoints(.143,.143,.029,5),.009,CASE,
      {holes:[P.circlePoints(.051,44),chainPassage],bevel:.0015});
    deck.rotation.x = -Math.PI/2;
    block.add(at(deck,[0,end+.0045,0]));
  }
  block.add(at(P.roundedBox(0.064, DECK - BASE, 0.027, 0.009, { material: CASE }), [0.005, (DECK - BASE) / 2, 0.07]));
  for (const x of [-0.048, 0.048]) for (const z of [-0.049, 0.049]) {
    block.add(ring([x, 0.007, z], [x, DECK - BASE - 0.006, z], 0.011, 0.0045, CASE, 14));
  }
  for (const z of [-.07,.084]) {
    const lug = at(P.roundedBox(.039,.015,.006,.003,{material:CASE}),[.004,.058,z]);
    block.add(lug);
  }
  const castings = P.mergeByMaterial(block);
  at(castings, [0, BASE, 0]);
  part('cylinder', 'Water-jacketed cylinder', castings, [0.095, 0.34, 0], '98 × 76.4 mm, 576.3 cm³', 'engine', cyl, 0.4);

  const gasketOutline = P.roundedRectPoints(0.146, 0.146, 0.019, 6);
  for (const [id, name, y, mat, height] of [
    ['base_gasket', 'Cylinder base gasket', BASE, M.gasket, 0.001],
    ['head_gasket', 'Cylinder head gasket', DECK, M.steel, 0.0012],
  ]) {
    const gasket = roundPlate(gasketOutline, height, mat, { holes: [P.circlePoints(BORE / 2 + 0.001, 48), chainPassage], bevel: 0 });
    gasket.rotation.x = -Math.PI / 2;
    part(id, name, at(gasket, [0, y, 0]), [0.10, y < DECK ? 0.29 : 0.39, 0], 'Sealed bore and coolant passages', 'engine', cyl, 0.44);
  }

  // Two cast terraces reveal the combustion recess when the head is lifted.
  const headBase = roundPlate(P.roundedRectPoints(0.152, 0.156, 0.017, 6), 0.017, CASE, { holes: [P.circlePoints(BORE / 2 - 0.002, 40)] });
  headBase.rotation.x = -Math.PI / 2;
  at(headBase, [0, 0.009, 0]);
  const head = pack(headBase,
    at(P.roundedBox(.141,.087,.148,.023,{material:CASE}),[0,.057,0]),
    ring([0,.063,-.076],[0,.063,.076],.048,.015,CASE));
  for (const sign of [-1,1]) {
    const z = sign*.074;
    head.add(
      ring([-.054,.015,z*.86],[-.046,.075,z*.86],.012,.004,CASE),
      ring([.054,.015,z*.86],[.046,.075,z*.86],.012,.004,CASE),
      ring([0,.066,z],[0,.066,z*1.08],.022,.013,COVER),
      boltRow([[-.041,.034,z],[.041,.034,z]],sign,.007));
  }
  const toHead = (p) => vector(local(p)).applyAxisAngle(Z, AXIS_TILT).addScaledVector(Y, -DECK).toArray();
  for (const port of ENGINE_CONNECTIONS.exhaust) {
    const inlet = [port[0] - 0.030, port[1] + 0.004, port[2]];
    const flange = [port[0] - 0.004, port[1] + 0.0005, port[2]];
    head.add(ring(toHead(inlet), toHead(port), 0.0165, 0.0135, CASE));
    head.add(ring(toHead(flange), toHead(port), 0.022, 0.0135, M.steel));
    for (const y of [-0.021, 0.021]) {
      const stud = P.bolt({ d: 0.006, len: 0.012, head: 'flange' });
      stud.quaternion.setFromUnitVectors(Z, vector([1, -0.13, 0]).normalize().applyAxisAngle(Z, AXIS_TILT));
      head.add(at(stud, toHead([flange[0], flange[1] + y, flange[2]])));
    }
  }
  const throttleFront = [0.768, 0.718, 0];
  head.add(ring(toHead([0.810, 0.708, 0]), toHead(throttleFront), 0.028, 0.021, M.rubber));
  head.add(ring(toHead([0.774, 0.717, 0]), toHead(throttleFront), 0.0286, 0.026, M.stainless));
  part('cylinder_head', 'SOHC four-valve cylinder head', at(P.mergeByMaterial(head), [0, DECK, 0]), [0.12, 0.47, 0], 'Twin exhaust ports, 11:1 compression', 'engine', cyl, 0.35);

  // The skirt laps the top of the head around the valve-spring pockets.
  const cover = P.loft([
    { pos: [0, 0.331, -0.079], w: 0.114, top: 0.021, bottom: 0.030, n: 4 },
    { pos: [0, 0.335, -0.055], w: 0.161, top: 0.039, bottom: 0.050, n: 3, nBottom: 5 },
    { pos: [0, 0.337, 0.055], w: 0.161, top: 0.039, bottom: 0.052, n: 3, nBottom: 5 },
    { pos: [0, 0.336, 0.091], w: 0.104, top: 0.026, bottom: 0.033, n: 4 },
  ], { caps: 'flat', frame: 'up', samples: 9, ring: 28, material: CASE });
  const rockerCover = pack(cover);
  const timingCap = P.caseCover({
    outline: P.circlePoints(0.029, 32, 0.004, CAM + 0.010), depth: 0.026,
    dome: 0.004, flange: 0.003, flangeT: 0.003, boltCount: 3, material: CASE,
  });
  rockerCover.add(at(timingCap, [0, 0, 0.069]));
  for (const x of [-0.078, 0.078]) {
    const tappet = P.caseCover({ outline: P.roundedRectPoints(0.105, 0.038, 0.013, 5), depth: 0.007, dome: 0.004, flange: 0.004, flangeT: 0.003, boltCount: 2, material: CASE });
    tappet.rotation.y = Math.PI / 2;
    rockerCover.add(at(tappet, [x, 0.333, 0]));
    if (x < 0) tappet.rotation.y *= -1;
  }
  part('valve_cover', 'Rocker box and inspection covers', rockerCover, [0.11, 0.57, 0], 'Two valve-clearance inspection covers', 'engine', cyl, 0.22);

  const pumpPos = [0, CAM - DECK, -0.079];
  const pump = P.caseCover({ outline: P.roundedHull([[0, 0, 0.031], [0.014, -0.024, 0.014], [-0.020, 0.014, 0.012]]), side: 'left', depth: 0.019, dome: 0.008, material: COVER, boltCount: 3 });
  at(pump, pumpPos);
  const pumpPart = pack(pump, ring([0.012, CAM - DECK + 0.002, -0.092], toHead(ENGINE_CONNECTIONS.coolant), 0.011, 0.008, CASE));
  part('water_pump', 'Cam-driven water pump', at(pumpPart, [0, DECK, 0]), [0.04, 0.14, -0.25], 'Impeller driven from the left camshaft end', 'cooling', cyl, 0.3);

  const plug = P.sparkPlug({ thread: 0.012, reach: 0.019, cap: true });
  plug.quaternion.setFromUnitVectors(Y, vector([0.02, 0.55, 0.835]).normalize());
  part('spark_plug', 'Spark plug and cap', at(plug, [0.003, 0.301, 0.063]), [0.02, 0.18, 0.29], 'Recessed centrally between intake and exhaust valves', 'electrical', cyl);

  const crank = b.node('crank', engine);
  r.crank = crank;
  const crankAssy = P.crankshaft({ camTeeth: 21, stroke: STROKE, flywheelDia: 0.145, flywheelWidth: 0.021, mainDia: 0.045, gap: 0.026, leftLength: 0.085, rightLength: 0.073 });
  crankAssy.getObjectByName('primaryGear').removeFromParent();
  const crankCam = crankAssy.getObjectByName('camSprocket');
  crankCam.removeFromParent();
  crankAssy.rotation.z = -AXIS_TILT;
  part('crankshaft', 'Crankshaft and flywheels', crankAssy, [0.02, -0.31, 0], '76.4 mm stroke, 45 mm main journals', 'engine', crank, 0.6);
  part('crank_timing_gear', 'Crank timing sprocket', at(crankCam, [0, 0, CAM_Z]), [0, -0.21, 0.30], '2:1 reduction to the overhead camshaft', 'engine', crank, 0.55);
  const primary = P.gear({ teeth: PRIMARY[0], module: PRIM_MODULE, width: 0.013, bore: 0.032, material: M.steel });
  primary.rotation.z = Math.atan2(MAIN[1], MAIN[0]);
  part('primary_gear', 'Crankshaft primary drive gear', at(primary, [0, 0, 0.101]), [0.03, -0.10, 0.36], '32 teeth', 'drivetrain', crank, 0.45);

  const piston = b.node('piston', engine, axis.clone().multiplyScalar(ROD + STROKE / 2).toArray());
  piston.rotation.z = -AXIS_TILT;
  r.piston = piston;
  const pistonAssy = P.piston({ bore: BORE, compressionHeight: CROWN, crown: 'flat', pinDia: 0.024, skirt: 0.025 });
  const pin = pistonAssy.getObjectByName('wristPin');
  pin.removeFromParent();
  part('piston', 'Piston and ring pack', pistonAssy, [0.13, 0.51, 0.07], '98 mm piston, three rings', 'engine', piston, 0.5);
  part('wrist_pin', 'Piston wrist pin', pin, [0.12, 0.48, 0.25], '24 mm hollow pin', 'engine', piston, 0.55);
  const rod = b.node('conrod', engine);
  r.conrod = rod;
  part('conrod', 'Forged connecting rod', P.conrod({ length: ROD, smallEnd: 0.024, bigEnd: 0.038 }), [-0.08, -0.20, 0.16], '24 mm wrist-pin bore', 'engine', rod, 0.53);

  const camNode = b.node('cam', cyl, [0, CAM, 0]);
  r.cams = [camNode];
  const cam = P.camshaft({
    lobes: [
      { z: -CAM_LOBE_OFFSET, angle: -70 - (timing.ivo + timing.ivc) / 4, lift: 0.0054 },
      { z: CAM_LOBE_OFFSET, angle: 71 - (timing.evo + timing.evc) / 4, lift: 0.0052 },
    ],
    length: 0.166, baseCircle: 2 * CAM_BASE_RADIUS, journalDia: 0.020, sprocket: { teeth: 42, z: CAM_Z },
  });
  const camGear = cam.getObjectByName('sprocket');
  camGear.removeFromParent();
  part('camshaft', 'Single overhead camshaft', cam, [0.13, 0.67, -0.12], 'Two ground lobes, one per forked rocker', 'engine', camNode, 0.53);
  part('cam_sprocket', 'Camshaft timing sprocket', camGear, [0.12, 0.61, 0.24], 'Cam turns once every two crank revolutions', 'engine', camNode, 0.51);
  const deco = pack(at(P.roundedBox(0.014, 0.017, 0.004, 0.002, { material: M.steel }), [-0.014, 0.012, 0]), ring([0.004, 0.011, -0.003], [0.004, 0.011, 0.004], 0.004, 0.0016, M.zincBolt));
  part('decompressor', 'Automatic decompressor', at(deco, [0, 0, CAM_Z + 0.004]), [0.12, 0.61, 0.34], 'Centrifugal mechanism on cam drive', 'engine', camNode, 0.57);

  const chainScale = 0.4;
  const camCenter = axis.clone().multiplyScalar(CAM);
  const camChain = P.chain({
    frontCenter: [camCenter.x / chainScale, camCenter.y / chainScale], rearCenter: [0, 0],
    frontTeeth: 42, rearTeeth: 21, side: CAM_Z, pitch: 0.00635 / chainScale,
    roller: 0.0036 / chainScale, innerWidth: 0.007 / chainScale,
  });
  camChain.scale.setScalar(chainScale);
  const camCover = P.caseCover({
    outline: P.roundedHull([[0, 0, 0.034], [-0.008, CAM * 0.55, 0.038], [0, CAM, 0.052]]),
    depth: 0.021, dome: 0.003, flange: 0.002, flangeT: 0.003, boltCount: 6, material: CASE,
  });
  part('cam_cover', 'Cam drive cover', at(camCover, [0, 0, 0.055]), [0.09, 0.18, 0.39], 'Right-side enclosure for the cam sprocket and timing-chain tunnel', 'engine', cyl, 0.28);
  part('cam_chain', 'Timing chain', camChain, [0.035, 0.09, 0.33], 'Endless cam drive chain', 'engine', engine, 0.39);
  const guides = pack(
    P.tube([[0.046, 0.099, CAM_Z], [0.070, 0.208, CAM_Z], [0.109, 0.304, CAM_Z]], 0.004, { material: M.blackPlastic, segments: 12, radial: 8 }),
    P.tube([[-0.003, 0.086, CAM_Z], [0.004, 0.180, CAM_Z], [0.027, 0.287, CAM_Z]], 0.004, { material: M.blackPlastic, segments: 12, radial: 8 }),
  );
  part('cam_chain_guides', 'Timing chain guide and tensioner blade', guides, [0.05, 0.145, 0.41], 'Guide rails on the timing side', 'engine', engine, 0.41);

  const springs = [];
  const rockers = [];
  for (const [kind, sign, diameter, offsets, set] of [
    ['intake', -1, (S?.engine?.valve_head_in_mm ?? 39) / 1000, [-0.020, 0.020], r.intakeValves],
    ['exhaust', 1, (S?.engine?.valve_head_ex_mm ?? 33) / 1000, [-0.018, 0.018], r.exhaustValves],
  ]) {
    const angle = -sign * VALVE_ANGLE;
    const valveAxis = Y.clone().applyAxisAngle(Z, angle);
    const restTip = vector([sign * 0.022, DECK + 0.011, 0]).addScaledVector(valveAxis, VALVE_LENGTH);
    for (const z of offsets) {
      const id = 'valve_' + kind + (z < 0 ? '_left' : '_right');
      const root = vector([sign * 0.022, DECK + 0.011, z]);
      const valve = b.node(id, cyl, root.toArray());
      valve.rotation.z = angle;
      set.push(valve);
      part(id, (sign < 0 ? 'Intake' : 'Exhaust') + ' valve (' + (z < 0 ? 'left' : 'right') + ')', P.valve({ headDia: diameter, stemDia: 0.006, length: VALVE_LENGTH, material: sign > 0 ? M.heatBlued : M.stainless }), [sign * 0.09, 0.62, z * 4], '20° from bore axis', 'engine', valve, 0.53);
      const spring = P.valveSpring({ od: 0.028, wire: 0.0028, length: SPRING_LENGTH });
      spring.position.copy(root.addScaledVector(valveAxis, VALVE_LENGTH - SPRING_LENGTH - 0.005));
      spring.rotation.z = angle;
      springs.push({ spring, valve });
      part(id + '_spring', (sign < 0 ? 'Intake' : 'Exhaust') + ' valve springs and retainer', spring, [sign * 0.10, 0.67, z * 6], 'Dual concentric spring set', 'engine', cyl, 0.56);
    }
    const pivot = restTip.clone().add(vector([-sign * ROCKER_REACH, ROCKER_DROP, 0]));
    const rockerPivot = b.node('rocker_' + kind, cyl, pivot.toArray());
    if (sign < 0) rockerPivot.rotation.y = Math.PI;
    const padDistance = CAM_BASE_RADIUS + CAM_PAD_RADIUS;
    const padX = padDistance * Math.sin(CAM_PAD_ANGLE) - Math.abs(pivot.x);
    const padY = CAM + padDistance * Math.cos(CAM_PAD_ANGLE) - pivot.y;
    const armOutline = P.roundedHull([[padX + 0.003, padY, 0.004], [0, 0, 0.008], [ROCKER_REACH, 0.002, 0.004]]);
    const arm = roundPlate(armOutline, 0.012, M.steel, { holes: [P.circlePoints(0.005, 20)] });
    arm.position.z = CAM_LOBE_OFFSET;
    const rocker = pack(arm, at(P.roundedBox(0.010, 0.008, 2 * offsets[1] + 0.009, 0.002, { material: M.steel }), [ROCKER_REACH, 0.002, 0]));
    const pad = new THREE.Mesh(new THREE.SphereGeometry(CAM_PAD_RADIUS, 12, 8), M.chrome);
    pad.name = 'pad';
    rocker.add(at(pad, [padX, padY, CAM_LOBE_OFFSET]));
    for (const z of offsets) {
      const adjuster = P.bolt({ d: 0.0056, len: ROCKER_DROP + 0.006, head: 'hex', name: 'adjuster' });
      adjuster.rotation.x = -Math.PI / 2;
      rocker.add(at(adjuster, [ROCKER_REACH, 0.006, z]));
    }
    rockers.push({ rocker, valve: set[0] });
    part('rocker_' + kind, (sign < 0 ? 'Intake' : 'Exhaust') + ' forked rocker', rocker, [sign * 0.12, 0.75, 0], 'One screw adjuster per valve', 'engine', rockerPivot, 0.59);
  }

  const stator = P.stator({ od: 0.112, id: 0.044, width: 0.019, poles: 12 });
  part('stator', 'Alternator stator windings', at(stator, [0, 0, -0.099]), [0.01, 0.01, -0.43], 'Fixed laminated core and copper windings', 'electrical', engine, 0.35);
  const rotor = P.flywheelRotor({ od: 0.129, depth: 0.027, magnets: 6, wall: 0.004 });
  rotor.rotation.y = Math.PI;
  part('magneto_rotor', 'Alternator flywheel and magnets', at(rotor, [0, 0, -0.080]), [0, -0.05, -0.36], 'Crank-mounted permanent-magnet rotor', 'electrical', crank, 0.43);
  const starter = P.starterMotor({ dia: 0.054, length: 0.126, material: COVER });
  starter.rotation.y = Math.PI;
  part('starter_motor', 'Electric starter motor', at(starter, [-0.102, 0.125, -0.002]), [-0.15, 0.14, -0.21], 'Starter motor and pinion', 'electrical', engine, 0.3);
  const starterIdler = P.gear({ teeth: 28, module: 0.0017, width: 0.013, bore: 0.012, holes: 4 });
  part('starter_idler', 'Starter reduction idler', at(starterIdler, [-0.069, 0.094, -0.082]), [-0.10, 0.11, -0.34], 'Reduces starter speed before the one-way drive', 'electrical', engine, 0.38);

  const balanceXY = [0.071, 0.045];
  const balanceModule = Math.hypot(...balanceXY) / 39;
  const balancer = b.node('balancer', engine, [...balanceXY, 0]);
  const balanceShaft = P.balancerShaft({ length: 0.152, weightRadius: 0.029, gearTeeth: 39, module: balanceModule });
  const balanceLine = Math.atan2(balanceXY[1], balanceXY[0]);
  const balanceGear = balanceShaft.children.find(mesh => mesh.userData.teeth === 39);
  balanceGear.rotation.z = balanceLine + Math.PI + Math.PI / 39;
  part('balancer', 'Counterbalancer shaft', balanceShaft, [0.20, -0.15, 0.14], 'Gear driven, 1:1 opposite the crankshaft', 'engine', balancer, 0.53);
  const balanceDrive = P.gear({ teeth: 39, module: balanceModule, width: 0.012, bore: 0.030 });
  balanceDrive.rotation.z = balanceLine;
  part('balancer_drive', 'Counterbalancer drive gear', at(balanceDrive, [0, 0, balanceGear.position.z]), [0.09, -0.12, 0.31], 'Timed to the crankshaft', 'engine', crank, 0.48);
  part('oil_pump', 'Oil pump', at(P.oilPump({ dia: 0.035, depth: 0.017 }), [0.045, -0.060, 0.073]), [0.12, -0.19, 0.29], 'Trochoid lubrication pump', 'cooling', engine, 0.41);

  const basketNode = b.node('clutchBasket', engine, [...MAIN, 0]);
  const basket = P.clutchBasket({ od: 0.148, depth: 0.047, slots: 10, gearTeeth: PRIMARY[1], module: PRIM_MODULE });
  basket.rotation.z = Math.atan2(-MAIN[1], -MAIN[0]) + Math.PI / PRIMARY[1];
  part('clutch_basket', 'Clutch basket and primary driven gear', at(basket, [0, 0, 0.108]), [0, 0.02, 0.40], '75-tooth primary driven gear, 2.34375:1 reduction', 'drivetrain', basketNode, 0.38);
  const mainshaft = b.node('mainshaft', engine, [...MAIN, 0]);
  const countershaft = b.node('countershaft', engine, [...OUTPUT, 0]);
  const clutch = P.clutchPack({ plates: 8, od: 0.126, id: 0.089, frictionThickness: 0.0027, steelThickness: 0.0014, tabs: 10, springs: 6 });
  clutch.scale.z = 0.58;
  part('clutch_pack', 'Wet multi-plate clutch pack', at(clutch, [0, 0, 0.111]), [0, 0.03, 0.47], 'Friction discs, steel plates and spring-loaded pressure plate', 'drivetrain', mainshaft, 0.36);

  part('mainshaft', 'Transmission input shaft', P.gearShaft({ length: 0.176, dia: 0.025, gears: [], bearings: false }), [-0.04, -0.20, 0.35], 'Clutch-driven shaft', 'drivetrain', mainshaft, 0.55);
  part('countershaft', 'Transmission output shaft', at(P.gearShaft({ length: 0.191, dia: 0.026, gears: [], bearings: false }), [0, 0, -0.019]), [-0.09, -0.18, -0.30], 'Left-side final-drive output', 'drivetrain', countershaft, 0.56);

  // The catalogue illustrates an interleaved axial order. Each pair uses a
  // shared pitch module sized to the estimated shaft centre distance.
  const positions = [0.048, -0.046, 0.010, -0.009, -0.028, 0.029];
  const line = Math.atan2(OUTPUT[1] - MAIN[1], OUTPUT[0] - MAIN[0]);
  const gearMeshes = GEARS.map(([input, output], i) => {
    const module = 2 * TRANSMISSION_DISTANCE / (input + output);
    const design = { width: 0.011, module, material: i % 2 ? M.steel : M.darkSteel };
    const driving = P.gear({ ...design, teeth: input, bore: 0.025, dogs: input > 17 ? 3 : 0 });
    const driven = P.gear({ ...design, teeth: output, bore: 0.026, dogs: output > 23 ? 3 : 0 });
    driving.rotation.z = line;
    driven.rotation.z = line + Math.PI + Math.PI / output;
    part('gear_' + (i + 1) + '_input', 'Gear ' + (i + 1) + ' input pinion', at(driving, [0, 0, positions[i]]), [-0.015, -0.24, 0.34 + 0.06 * i], input + ' teeth', 'drivetrain', mainshaft, 0.57);
    part('gear_' + (i + 1) + '_output', 'Gear ' + (i + 1) + ' output wheel', at(driven, [0, 0, positions[i]]), [-0.08, -0.22, -0.32 - 0.06 * i], output + ' teeth', 'drivetrain', countershaft, 0.57);
    return { driving, driven, inputPhase: driving.rotation.z, outputPhase: driven.rotation.z, ratio: output / input };
  });
  const drum = b.node('shiftDrum', engine, [-0.161, -0.029, 0]);
  const selector = ring([0, 0, -0.053], [0, 0, 0.054], 0.018, 0.006, M.darkSteel);
  for (const z of [-0.03, 0.006, 0.034]) selector.add(ring([0, z + 0.054, 0], [0, z + 0.057, 0], 0.0183, 0.014, M.steel));
  part('shift_drum', 'Selector drum', selector, [-0.13, -0.30, -0.22], 'Six indexed ratios and neutral', 'drivetrain', drum, 0.57);
  const forks = new THREE.Group();
  for (const [z, x] of [[-0.032, -0.151], [0.004, -0.112], [0.034, -0.151]]) {
    const fork = P.lathe([[0.022, -0.003], [0.028, -0.003], [0.028, 0.003], [0.022, 0.003]], { closed: true, axis: 'z', phiLength: Math.PI * 1.15, capEnds: true, segments: 20, material: M.steel });
    fork.rotation.z = -Math.PI * 0.2;
    forks.add(at(fork, [x, 0.026, z]), at(P.roundedBox(0.012, 0.050, 0.008, 0.002, { material: M.steel }), [x, -0.002, z]));
  }
  part('shift_forks', 'Transmission shift forks', forks, [-0.11, -0.29, -0.13], 'Three selectors move the engagement dogs', 'drivetrain', engine, 0.57);

  const throttle = new THREE.Group();
  const throttleAxis = vector(throttleFront).sub(vector(ENGINE_CONNECTIONS.intake)).normalize();
  throttle.quaternion.setFromUnitVectors(Y, throttleAxis);
  throttle.position.set(...local(ENGINE_CONNECTIONS.intake));
  throttle.add(
    ring([0, 0, 0], [0, 0.095, 0], 0.0265, 0.021, CASE, 36),
    ring([0, 0.004, 0], [0, 0.013, 0], 0.0285, 0.026, M.stainless),
    ring([0, 0.040, 0], [0, 0.074, 0], 0.029, 0.026, CASE),
    at(P.roundedBox(0.028, 0.043, 0.017, 0.004, { material: M.blackPlastic }), [0.001, 0.055, 0.032]),
    at(P.roundedBox(0.026, 0.016, 0.013, 0.003, { material: M.blackPlastic }), [-0.018, 0.041, 0.035]),
    boltRow([[0.010, 0.041, 0.041], [-0.010, 0.068, 0.041]], 1, 0.004),
  );
  const butterfly = pack(ring([0, 0, -0.032], [0, 0, 0.032], 0.0034, 0, M.steel), ring([0, -0.0007, 0], [0, 0.0007, 0], 0.0205, 0, M.brass, 36));
  throttle.add(at(butterfly, [0, 0.052, 0]));
  part('throttle_body', 'Mikuni EFI throttle body', throttle, [-0.31, 0.16, 0.06], '42 mm butterfly bore and throttle-position sensor', 'fuel', engine, 0.26);
  const injector = pack(
    ring([0, 0, 0], [0, 0.040, 0], 0.006, 0, M.steel),
    ring([0, 0.011, 0], [0, 0.031, 0], 0.010, 0.005, M.blackPlastic, 20),
    ring([0, 0.034, 0], [0, 0.044, 0], 0.0095, 0.005, M.brass, 20),
    at(P.roundedBox(0.017, 0.015, 0.020, 0.003, { material: M.blackPlastic }), [0, 0.026, -0.014]),
  );
  injector.rotation.z = 0.49;
  part('fuel_injector', 'EFI fuel injector', at(injector, local([0.742, 0.742, 0.006])), [-0.29, 0.25, 0.02], 'Feeds the inlet tract above the throttle body', 'fuel', engine, 0.33);

  r.extra.sm610Engine = { springs, rockers, camChain, balancer, basketNode, mainshaft, countershaft, gearMeshes, drum, butterfly };
}

export function poseEngine(s, model, L) {
  const { springs, rockers, camChain, balancer, basketNode, mainshaft, countershaft, gearMeshes, drum, butterfly } = model.rig.extra.sm610Engine;
  const { crankAngle, rearWheelAngle, throttle, clutch } = s;
  for (const { spring, valve } of springs) spring.setLength(springLengthAt(valve));
  for (const { rocker, valve } of rockers) {
    const lift = SPRING_LENGTH - springLengthAt(valve);
    rocker.rotation.z = VALVE_ANGLE - Math.asin((ROCKER_DROP + lift * Math.cos(VALVE_ANGLE)) / ROCKER_RADIUS);
  }
  balancer.rotation.z = crankAngle;
  // Ride hides both link sets. Keep the rig moving, and rebuild instance
  // matrices only when the chain is visible and the crank phase has changed.
  if (camChain.userData.phase !== crankAngle && camChain.children.some(mesh => mesh.visible)) {
    camChain.update(crankAngle * camChain.userData.length * 21 / (2 * Math.PI * camChain.userData.links));
    camChain.userData.phase = crankAngle;
  }
  const selected = Math.max(0, Math.min(6, Math.round(s.gear)));
  const basketAngle = crankAngle * PRIMARY[0] / PRIMARY[1];
  basketNode.rotation.z = basketAngle;
  const outputAngle = rearWheelAngle * L.sprocketR / L.sprocketF;
  const inputAngle = selected ? -outputAngle * gearMeshes[selected - 1].ratio : basketAngle * (1 - clutch);
  mainshaft.rotation.z = inputAngle;
  countershaft.rotation.z = outputAngle;
  for (const [i, { driving, driven, inputPhase, outputPhase, ratio }] of gearMeshes.entries()) {
    // At every axial pair one wheel is keyed and the other freewheels until its dog engages.
    const inputKeyed = i % 2 === 0;
    driving.rotation.z = inputPhase + (inputKeyed ? 0 : -outputAngle * ratio - inputAngle);
    driven.rotation.z = outputPhase + (inputKeyed ? -inputAngle / ratio - outputAngle : 0);
  }
  drum.rotation.z = (selected > 1 ? selected - 1 : selected === 1 ? 0 : 0.5) * Math.PI / 3;
  butterfly.rotation.z = 0.09 + 1.41 * throttle;
}

function springLengthAt(valve) {
  return SPRING_LENGTH - valve.position.distanceTo(valve.userData.base);
}
