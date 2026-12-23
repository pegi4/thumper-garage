// XT600 engine (2KF): 595 cc air-cooled SOHC 4-valve single, 95 × 84 mm, dry sump, gear-driven balancer,
// kick start only, 5-speed gearbox, wet multi-plate clutch. Everything here lives in the `engine` rig
// group whose origin is the crank axis (engine space = bike space translated, no rotation).
import * as THREE from 'three';
import {
  finnedCylinder, cylinderHead, piston as mkPiston, pistonRing, wristPin, conrod as mkConrod, crankshaft as mkCrank,
  camshaft as mkCam, valve as mkValve, valveSpring, sparkPlug, balancerShaft, oilPump, stator as mkStator, flywheelRotor,
  crankcaseHalf, caseCover, gear, gearShaft, clutchPack, clutchBasket, sprocket, chain as mkChain, plate, lathe, roundedBox,
  roundedHull, roundedRectPoints, circlePoints, plateGeometry, mergeGeometryList, bentTube, tube, bolt, mirrorZ, GeoBuilder, decalPlane,
} from '../../core/primitives.js';
import { M, decal } from '../../core/materials.js';
import { V3, DEG, take, mesh, wrap } from './kit.js';

export function buildEngine(K) {
  const { model, add, L, pal } = K;
  const eng = model.node('engine', model.root, [L.crank.x, L.crank.y, 0]);
  model.rig.engine = eng;
  const ax = L.cylAxis, tilt = L.tilt;
  const perp = V3(ax.y, -ax.x, 0); // forward-perpendicular to the cylinder axis
  const A = (d, p = 0, z = 0) => V3(ax.x * d + perp.x * p, ax.y * d + perp.y * p, z);
  const EO = K.engineExplode; // whole-engine offset at full explode
  const ex = (a = 0, p = 0, z = 0, extra = [0, 0, 0]) => [EO[0] + ax.x * a + perp.x * p + extra[0], EO[1] + ax.y * a + perp.y * p + extra[1], EO[2] + z + extra[2]];
  const cases = pal.cases;
  const X = (o) => ({ parent: eng, ...o });

  // ═══════════════ CRANKCASES & COVERS ═══════════════
  // crankcase side outline (engine space, crank at origin) after the fiche 0011 case shape: rounded nose ahead of
  // the crank, flat sump, gearbox hump behind, cylinder spigot on top (16° forward)
  const caseOutline = [[0.172, -0.02], [0.166, -0.078], [0.12, -0.114], [0.0, -0.124], [-0.12, -0.118], [-0.17, -0.09], [-0.188, -0.03], [-0.182, 0.045], [-0.15, 0.098], [-0.085, 0.122], [-0.04, 0.112], [0.09, 0.076], [0.135, 0.04]];
  const caseDepth = 0.072;
  const caseL = crankcaseHalf({ outline: caseOutline, depth: caseDepth, side: 'left', material: cases, rimRadius: 0.012, boltCount: 12,
    bosses: [{ x: L.countershaft.x, y: L.countershaft.y, r: 0.03, h: 0.004 }, { x: -0.15, y: -0.08, r: 0.012, h: 0.006 }] });
  add('crankcase_left', 'Crankcase, left half', 'engine', caseL, X({
    explode: ex(0, 0, -0.22, [-0.13, 0, 0]), delay: 0.42,
    desc: 'Left half of the vertically split aluminium crankcase: main bearing, countershaft output bearing, shift-shaft and cam-chain tunnel. Dry-sump: no oil is stored here.',
    material: 'Die-cast aluminium alloy', mass: 4.6, spec: 'vertically split, 12 × M6 case bolts',
  }));
  const caseR = crankcaseHalf({ outline: caseOutline, depth: caseDepth, side: 'right', material: cases, rimRadius: 0.012, boltCount: 12 });
  add('crankcase_right', 'Crankcase, right half', 'engine', caseR, X({
    explode: ex(0, 0, 0.22, [0.15, 0, 0]), delay: 0.42,
    desc: 'Right half of the crankcase: main bearing, primary/clutch side, kick-start shaft bore, oil-pump housing and oil-filter chamber.',
    material: 'Die-cast aluminium alloy', mass: 4.4, spec: 'vertically split',
  }));

  // clutch cover (right) — covers primary drive, clutch, kick shaft, oil pump: a flanged cover with the big
  // round clutch dome carrying the cast YAMAHA logo (brochure / 43F engine photo), oil-filter lid and kick boss
  const ms = L.mainshaft;
  const ccOutline = roundedHull([[ms.x, ms.y, 0.092], [0.0, 0.0, 0.078], [0.106, -0.04, 0.062], [-0.07, -0.085, 0.036], [-0.15, -0.04, 0.034]]);
  const ccDepth = 0.058; // flange body; the dome adds 0.036 → encloses the Ø 178 mm primary-driven gear + spring stack
  const clutchCover = caseCover({ outline: ccOutline, depth: ccDepth, dome: 0.012, side: 'right', material: cases, boltCount: 14 });
  clutchCover.position.z = caseDepth;
  const dome = lathe([[0, 0], [0.084, 0], [0.084, 0.012], [0.081, 0.024], [0.076, 0.031], [0.065, 0.035], [0.0, 0.036]], { axis: 'z', material: cases, segments: 64 });
  dome.position.set(ms.x, ms.y, ccDepth - 0.004);
  clutchCover.add(dome);
  const ring = lathe([[0.0665, 0.0], [0.0695, 0.0], [0.0695, 0.0016], [0.0665, 0.0016]], { axis: 'z', material: cases, closed: true, segments: 64 });
  ring.position.set(ms.x, ms.y, ccDepth - 0.004 + 0.0335);
  clutchCover.add(ring);
  const logo = decalPlane(decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.font = `900 ${h * 1.05}px "Arial Black", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#55585c'; ctx.fillText('YAMAHA', w / 2, h * 0.55, w * 0.98);
  }, { width: 512, height: 96, key: 'xt600-cc-yamaha3' }), 0.1, 0.019, { segW: 2, segH: 1 });
  logo.position.set(ms.x, ms.y - 0.004, ccDepth - 0.004 + 0.0362);
  clutchCover.add(logo);
  const kickBoss = lathe([[0, 0], [0.021, 0], [0.021, 0.012], [0.016, 0.017], [0, 0.017]], { axis: 'z', material: cases, segments: 32 });
  kickBoss.position.set(-0.075, -0.075, ccDepth - 0.004);
  clutchCover.add(kickBoss);
  // cast cap over the crank end: the primary-gear nut used to poke through the cover here
  const crankCap = lathe([[0, 0], [0.027, 0], [0.027, 0.027], [0.024, 0.033], [0, 0.0345]], { axis: 'z', material: cases, segments: 32 });
  crankCap.position.z = ccDepth - 0.002; clutchCover.add(crankCap);
  add('clutch_cover', 'Clutch / right crankcase cover', 'engine', clutchCover, X({
    explode: ex(0, 0, 0.55, [0.32, 0, 0]), delay: 0.3,
    desc: 'Right-hand crankcase cover (fiche 0012 item 19) over the primary drive, wet clutch, kick-start mechanism and oil pump; the big round clutch dome carries the cast YAMAHA logo.',
    material: 'Die-cast aluminium, black', mass: 1.6, spec: '14 × M6 screws',
  }));

  // magneto cover (left)
  const mcOutline = roundedHull([[0, 0, 0.09], [0.02, 0.075, 0.04], [-0.07, 0.05, 0.034]]);
  const magCover = caseCover({ outline: mcOutline, depth: 0.036, dome: 0.01, side: 'left', material: cases, boltCount: 10 });
  magCover.position.z = -caseDepth;
  {
    // generator dome with the two screw plugs (fiche 0012 items 10/12) and a polished ring
    const md = lathe([[0, 0], [0.082, 0], [0.082, 0.01], [0.078, 0.021], [0.07, 0.028], [0.0, 0.03]], { axis: 'z', material: cases, segments: 64 });
    md.rotation.y = Math.PI; md.position.z = -0.032; magCover.add(md);
    const rg = lathe([[0.06, 0], [0.063, 0], [0.063, 0.0015], [0.06, 0.0015]], { axis: 'z', material: cases, closed: true, segments: 56 });
    rg.rotation.y = Math.PI; rg.position.z = -0.032 - 0.0275; magCover.add(rg);
    const plugBig = lathe([[0, 0], [0.022, 0], [0.022, 0.004], [0.02, 0.006], [0, 0.006]], { axis: 'z', material: cases, segments: 32 });
    plugBig.rotation.y = Math.PI; plugBig.position.z = -0.032 - 0.0298; magCover.add(plugBig);
    const slot = mesh(new THREE.BoxGeometry(0.03, 0.004, 0.003), M.blackSteel, 'slot'); slot.position.z = -0.032 - 0.0358; magCover.add(slot);
    const plugS = lathe([[0, 0], [0.011, 0], [0.011, 0.005], [0, 0.005]], { axis: 'z', material: M.blackSteel, segments: 6 });
    plugS.rotation.y = Math.PI; plugS.position.set(0.035, 0.04, -0.032 - 0.024); magCover.add(plugS);
  }
  add('magneto_cover', 'Magneto (generator) cover', 'engine', magCover, X({
    explode: ex(0, 0, -0.6, [-0.3, 0, 0]), delay: 0.3,
    desc: 'Left-hand cover enclosing the flywheel magneto, stator and pick-up coil; also closes the bottom of the cam-chain tunnel.',
    material: 'Die-cast aluminium', mass: 0.9, spec: '9 × M6 screws',
  }));

  // sprocket cover (left rear)
  const scOutline = roundedHull([[L.countershaft.x, L.countershaft.y, 0.05], [-0.1, 0.03, 0.035], [-0.12, -0.07, 0.03]]);
  const sprCover = caseCover({ outline: scOutline, depth: 0.042, dome: 0.012, side: 'left', material: pal.engineBlack, boltCount: 4 });
  sprCover.position.z = -caseDepth;
  add('sprocket_cover', 'Front sprocket cover', 'drivetrain', sprCover, X({
    explode: ex(0, -0.05, -0.5, [-0.34, 0, 0]), delay: 0.25,
    desc: 'Left rear cover over the countershaft sprocket and the clutch push-lever; protects the rider\u2019s boot from the chain.',
    material: 'Cast aluminium, black', mass: 0.35, spec: '4 × M6',
  }));

  // oil filter cover (right front, below the clutch cover)
  const ofc = lathe([[0, 0], [0.036, 0], [0.036, 0.007], [0.032, 0.011], [0.024, 0.016], [0, 0.017]], { axis: 'z', material: cases, segments: 40 });
  ofc.position.set(0.045, 0.012, caseDepth + ccDepth - 0.006);
  const ofcBolts = new GeoBuilder();
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; ofcBolts.add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 6).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0.03 * Math.cos(a), 0.03 * Math.sin(a), 0.009)); }
  ofc.add(mesh(ofcBolts.build(), M.zincBolt, 'bolts'));
  add('oil_filter_cover', 'Oil filter cover', 'cooling', ofc, X({
    explode: ex(0, 0.08, 0.66, [0.32, 0, 0]), delay: 0.32,
    desc: 'Three-bolt cover over the paper oil-filter chamber at the front of the right crankcase.', material: 'Cast aluminium', mass: 0.12, spec: '3 × M6',
  }));
  const ofEl = lathe([[0.012, 0], [0.027, 0], [0.027, 0.036], [0.012, 0.036], [0.012, 0]], { axis: 'z', material: new THREE.MeshStandardMaterial({ color: 0xe7dcc0, roughness: 0.9 }), closed: true, segments: 36 });
  ofEl.position.set(0.045, 0.012, caseDepth + ccDepth - 0.042);
  add('oil_filter', 'Oil filter element', 'cooling', ofEl, X({
    explode: ex(0, 0.08, 0.5, [0.32, 0, 0]), delay: 0.4,
    desc: 'Pleated paper cartridge filter in the right crankcase, in the pressure line from the feed pump.', material: 'Resin-bonded paper, steel end caps', mass: 0.06, spec: 'Yamaha 3Y1-13440',
  }));

  // ═══════════════ CYLINDER (black, polished fin edges) ═══════════════
  const cylBase = A(L.cylBaseDist);
  const cyl = finnedCylinder({ bore: L.bore, height: L.cylHeight, finCount: 10, finDepth: 0.033, finThickness: 0.0036, shape: 'square', taper: 0.08, camChainTunnel: 'left', material: pal.engineBlack });
  // polished fin edges: thin bright rings just proud of each fin
  {
    const ro = L.bore / 2 + 0.008, full = 2 * (ro + 0.033), n = 10;
    const geos = [], mats = [];
    const y0 = 0.012, y1 = L.cylHeight - 0.004 - 0.0018;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), s = full * (1 - 0.08 * (1 - t));
      const g = plateGeometry(roundedRectPoints(s + 0.0012, s + 0.0012, (s + 0.0012) * 0.14, 5), 0.0016, { holes: [roundedRectPoints(s - 0.003, s - 0.003, (s - 0.003) * 0.14, 5)], bevel: 0.0004, bevelSegments: 1 });
      g.rotateX(-Math.PI / 2);
      geos.push(g); mats.push(new THREE.Matrix4().makeTranslation(0, y0 + (y1 - y0) * t, 0));
    }
    cyl.add(mesh(mergeGeometryList(geos, mats), pal.finEdge, 'finEdges'));
  }
  cyl.position.copy(cylBase); cyl.rotation.z = -tilt;
  add('cylinder', 'Cylinder (barrel)', 'engine', cyl, X({
    explode: ex(0.36), delay: 0.45,
    desc: 'Air-cooled aluminium barrel with pressed-in cast-iron liner; ten deep fins painted black with machined (polished) edges, cam-chain tunnel on the left.',
    material: 'Aluminium alloy, cast-iron liner, black paint', mass: 4.1, spec: `${(L.bore * 1000).toFixed(0)} mm bore, 10 fins`,
  }));
  const gasketGeo = (inner) => plateGeometry(roundedRectPoints(0.135, 0.135, 0.02, 4), 0.0012, { holes: [circlePoints(inner, 48)], bevel: 0 });
  const baseGasket = mesh(gasketGeo(L.bore / 2 + 0.004).rotateX(-Math.PI / 2), M.gasket, 'baseGasket');
  baseGasket.position.copy(A(L.cylBaseDist + 0.0006)); baseGasket.rotation.z = -tilt;
  add('base_gasket', 'Cylinder base gasket', 'engine', baseGasket, X({
    explode: ex(0.25), delay: 0.5, desc: 'Paper/fibre gasket sealing the barrel to the crankcase.', material: 'Fibre composite', mass: 0.01, spec: '0.5 mm',
  }));

  // ═══════════════ CYLINDER HEAD ═══════════════
  const H = 0.15;
  const head = cylinderHead({ bore: L.bore, style: 'sohc4v', height: H, finCount: 6, exhaustPorts: 2, intakePorts: 2, portDia: 0.034, material: pal.engineBlack, coverMaterial: pal.engineBlack });
  const hBody = H * 0.62, S = L.bore + 0.07;
  {
    const geos = [], mats = [];
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6, s = S * (1.04 - 0.05 * Math.abs(t - 0.4));
      const g = plateGeometry(roundedRectPoints(s + 0.0012, s + 0.0012, s * 0.12, 4), 0.0016, { holes: [roundedRectPoints(s - 0.003, s - 0.003, s * 0.12 - 0.002, 4)], bevel: 0.0004, bevelSegments: 1 });
      g.rotateX(-Math.PI / 2);
      geos.push(g); mats.push(new THREE.Matrix4().makeTranslation(0, 0.008 + t * (hBody - 0.012), 0));
    }
    head.add(mesh(mergeGeometryList(geos, mats), pal.finEdge, 'finEdges'));
  }
  const headPos = A(L.deckDist);
  head.position.copy(headPos); head.rotation.z = -tilt;
  const camCover = take(head, 'camCover');
  const tappetCaps = take(head, 'caps');
  const acorns = take(head, 'acornNuts');
  const coverBolts = take(head, 'coverBolts');
  const ports = head.userData.ports;
  head.updateMatrix();
  const headM = head.matrix.clone();
  const hp = (p) => p.clone().applyMatrix4(headM); // head-local → engine space
  const hd = (d) => d.clone().applyQuaternion(head.quaternion);
  K.ports = {
    exhaust: ports.exhaust.map((p) => ({ pos: hp(p.pos).add(L.crank), dir: hd(p.dir) })),
    intake: ports.intake.map((p) => ({ pos: hp(p.pos).add(L.crank), dir: hd(p.dir) })),
    plug: { pos: hp(ports.sparkPlug.pos), dir: hd(ports.sparkPlug.dir) },
  };
  add('cylinder_head', 'Cylinder head', 'engine', head, X({
    explode: ex(0.72), delay: 0.42,
    desc: 'SOHC four-valve aluminium head with twin exhaust ports (front) and twin intake ports (rear, one per carburettor barrel); finned, black with polished fin edges.',
    material: 'Cast aluminium alloy, sintered valve seats', mass: 5.2, spec: '4 valves, 2 exhaust ports, 2 intake ports',
  }));
  const headGasket = mesh(gasketGeo(L.bore / 2 + 0.0015).rotateX(-Math.PI / 2), M.copper, 'headGasket');
  headGasket.position.copy(A(L.deckDist - 0.0004)); headGasket.rotation.z = -tilt;
  add('head_gasket', 'Cylinder head gasket', 'engine', headGasket, X({
    explode: ex(0.58), delay: 0.5, desc: 'Metal-laminate head gasket with fire ring around the 95 mm bore.', material: 'Steel laminate / copper', mass: 0.05, spec: '1.2 mm compressed',
  }));
  // cam cover (+ its bolts)
  const ccG = wrap('headCover', [camCover, coverBolts]);
  ccG.position.copy(headPos); ccG.rotation.z = -tilt;
  add('cylinder_head_cover', 'Cylinder-head (cam) cover', 'engine', ccG, X({
    explode: ex(1.12), delay: 0.36,
    desc: 'Cam-box cover carrying the rocker-arm shafts; removed to inspect the camshaft and cam-chain sprocket.', material: 'Cast aluminium, black', mass: 0.8, spec: '6 × M6',
  }));
  const tcG = wrap('tappetCaps', [tappetCaps]);
  tcG.position.copy(headPos); tcG.rotation.z = -tilt;
  add('tappet_covers', 'Valve-adjuster (tappet) caps', 'engine', tcG, X({
    explode: ex(1.0, 0, 0.16), delay: 0.34,
    desc: 'Four screw-in caps (two front, two rear) giving access to the rocker-arm screw adjusters for valve clearance checks.', material: 'Aluminium', mass: 0.08, spec: 'IN 0.05–0.10 mm, EX 0.10–0.15 mm (cold)',
  }));
  const acG = wrap('headNuts', [acorns]);
  acG.position.copy(headPos); acG.rotation.z = -tilt;
  add('cylinder_head_nuts', 'Cylinder-head nuts', 'hardware', acG, X({
    explode: ex(0.9, 0, 0.22), delay: 0.38, desc: 'Four chrome acorn nuts on the long through-studs clamping head and barrel to the crankcase.', material: 'Chromed steel', mass: 0.08, spec: 'M10, 40 Nm',
  }));

  // ═══════════════ VALVETRAIN ═══════════════
  // head-local geometry (head origin = gasket face, +Y = cylinder axis)
  const valveTilt = 20 * DEG;
  const camYh = hBody + 0.005;
  const tipY = camYh + 0.0125;
  const valves = [];
  const camNode = model.node('cam', eng, hp(V3(0, camYh, 0)).toArray());
  camNode.rotation.z = 0;
  model.rig.cams = [camNode];
  const cam = mkCam({ lobes: [{ z: -0.013, angle: 0, lift: 0.0061, width: 0.012 }, { z: 0.013, angle: 0, lift: 0.0061, width: 0.012 }], baseCircle: 0.032, length: 0.13, journalDia: 0.024, sprocket: null });
  // lobe phasing: exhaust lobe (z −0.013) and intake lobe (z +0.013) rotate with the cam; set at TDC-compression (both closed)
  const lobes = cam.getObjectByName('lobes');
  lobes.geometry.dispose();
  {
    // rebuild lobes with correct phasing: cam turns at −θ/2; at TDC compression the noses point away from the rockers.
    const mk = (angleDeg, z) => mkCam({ lobes: [{ z, angle: angleDeg, lift: 0.0061, width: 0.012 }], baseCircle: 0.032, length: 0.02, sprocket: null }).getObjectByName('lobes').geometry;
    // rocker slippers sit at the top of the cam (+Y in head space, i.e. ~cylinder axis). Exhaust peak ≈ 115° BTDC-overlap → cam 240° rotated…
    // Phase so the nose reaches the slipper at the centre of each valve event (cam angle = −crank/2).
    const T = L.timing;
    const exCentre = (T.evo + T.evc) / 2, inCentre = (T.ivo + T.ivc) / 2; // crank degrees (0 = firing TDC)
    lobes.geometry = mergeGeometryList([mk(-exCentre / 2, -0.013), mk(-inCentre / 2, 0.013)]);
  }
  // the cam must be oriented in head space (tilted): put cam inside a tilt group
  cam.rotation.z = -tilt; // engine-space lobe angles referenced to the cylinder axis
  add('camshaft', 'Camshaft', 'engine', wrap('camshaftPart', [cam]), {
    parent: camNode, explode: ex(0.98, 0, 0.0), delay: 0.55,
    desc: 'Single overhead camshaft, chain driven at half engine speed; two lobes (one intake, one exhaust) each work a forked rocker that opens a pair of valves. Includes the decompressor cam.',
    material: 'Chilled cast iron, ground lobes', mass: 0.45, spec: `valve lift IN ${K.specs.engine.valve_lift_in_mm} mm / EX ${K.specs.engine.valve_lift_ex_mm} mm`,
  });
  const camSpr = sprocket({ teeth: 36, pitch: 0.00635, roller: 0.0036, thickness: 0.006, bore: 0.02, spline: false, bolts: 2, material: M.darkSteel });
  camSpr.position.z = -0.052;
  add('cam_sprocket', 'Camshaft sprocket', 'engine', wrap('camSprocketPart', [camSpr]), {
    parent: camNode, explode: ex(1.0, 0, -0.2), delay: 0.58,
    desc: 'Driven cam-chain sprocket bolted to the left end of the camshaft (2:1 reduction from the crank sprocket).', material: 'Sintered steel', mass: 0.12, spec: '36 T, 2 × M7 bolts',
  });

  // valves (two intake at the rear, two exhaust at the front)
  const vDefs = [
    { kind: 'in', x: -0.021, z: -0.019, dia: 0.034 }, { kind: 'in', x: -0.021, z: 0.019, dia: 0.034 },
    { kind: 'ex', x: 0.021, z: -0.019, dia: 0.030 }, { kind: 'ex', x: 0.021, z: 0.019, dia: 0.030 },
  ];
  const faceY = 0.004;
  const vLen = (tipY - faceY) / Math.cos(valveTilt);
  const springObjs = [];
  vDefs.forEach((vd, i) => {
    const s = vd.kind === 'ex' ? 1 : -1;
    const dirH = V3(s * Math.sin(valveTilt), Math.cos(valveTilt), 0); // head space stem direction
    const faceH = V3(vd.x, faceY, vd.z);
    const node = model.node(`valve_${vd.kind}_${i}`, eng, hp(faceH).toArray());
    node.quaternion.setFromUnitVectors(V3(0, 1, 0), hd(dirH));
    (vd.kind === 'ex' ? model.rig.exhaustValves : model.rig.intakeValves).push(node);
    const v = mkValve({ headDia: vd.dia, stemDia: 0.006, length: vLen, material: vd.kind === 'ex' ? M.heatBlued : M.stainless });
    const side = vd.z < 0 ? 'left' : 'right';
    const stemW = hd(dirH);
    add(`valve_${vd.kind}_${side}`, `${vd.kind === 'ex' ? 'Exhaust' : 'Intake'} valve (${side})`, 'engine', v, {
      parent: node, explode: ex(0.86, s * 0.22, vd.z * 4, [stemW.x * 0.02, stemW.y * 0.02, 0]), delay: 0.62,
      desc: vd.kind === 'ex' ? 'Exhaust poppet valve; heat-resistant steel with stellite-faced seat.' : 'Intake poppet valve, one of two fed by separate intake ports (YDIS).',
      material: vd.kind === 'ex' ? 'Heat-resistant austenitic steel' : 'Chrome-silicon steel', mass: 0.05, spec: `Ø ${(vd.dia * 1000).toFixed(0)} mm head, Ø 6 mm stem`,
    });
    // spring set (static, compressed by onPose)
    const springLen = 0.038;
    const seatDist = vLen - 0.0115 - springLen; // from the valve face along the stem
    const sp = valveSpring({ od: 0.03, wire: 0.0033, coils: 5.5, length: springLen, material: M.blackSteel });
    sp.position.copy(hp(faceH.clone().addScaledVector(dirH, seatDist)));
    sp.quaternion.setFromUnitVectors(V3(0, 1, 0), hd(dirH));
    springObjs.push({ obj: sp, kind: vd.kind, len: springLen });
    add(`valve_spring_${vd.kind}_${side}`, `${vd.kind === 'ex' ? 'Exhaust' : 'Intake'} valve spring set (${side})`, 'engine', sp, X({
      explode: ex(0.98, s * 0.22, vd.z * 4), delay: 0.6,
      desc: 'Inner + outer valve springs with retainer and split collets; the springs compress as the valve opens.', material: 'Silicon-chrome spring steel', mass: 0.06, spec: 'dual springs, 38 mm installed',
    }));
    valves.push({ node, kind: vd.kind, dirH });
  });

  // forked rocker arms (one per side, slipper on the cam, two screw adjusters)
  const rockers = [];
  for (const kind of ['ex', 'in']) {
    const s = kind === 'ex' ? 1 : -1;
    const lobeZ = kind === 'ex' ? -0.013 : 0.013;
    const tipX = 0.021 + vLen * Math.sin(valveTilt);
    const a = 0.023, b = 0.03; // slipper arm / valve arm
    const pivotH = V3(s * (tipX - b), tipY + 0.014, 0);
    const node = model.node(`rocker_${kind}`, eng, hp(pivotH).toArray());
    // exhaust rocker: slipper toward the cam (−X), adjusters forward; intake = same part turned 180° about the cylinder axis
    node.quaternion.setFromAxisAngle(V3(0, 0, 1), -tilt);
    if (s < 0) node.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI));
    const rk = forkedRocker({ a, b, fork: 0.038, slipperZ: -0.013, material: M.steel });
    node.userData.baseQ = node.quaternion.clone();
    rockers.push({ node, kind, b });
    add(`rocker_arm_${kind}`, `${kind === 'ex' ? 'Exhaust' : 'Intake'} rocker arm`, 'engine', rk, {
      parent: node, explode: ex(0.9, s * 0.11, 0.0), delay: 0.56,
      desc: 'Forked rocker arm: a hardened slipper rides on the cam lobe and two screw-and-locknut adjusters open the pair of valves.', material: 'Forged steel, chromed slipper', mass: 0.09, spec: `ratio ${(b / a).toFixed(2)}:1`,
    });
    const shaft = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 16).rotateX(Math.PI / 2), M.steel, 'rockerShaft');
    shaft.position.copy(hp(pivotH));
    add(`rocker_shaft_${kind}`, `${kind === 'ex' ? 'Exhaust' : 'Intake'} rocker shaft`, 'engine', shaft, X({
      explode: ex(0.9, s * 0.11, 0.2), delay: 0.6, desc: 'Hollow rocker spindle pressed into the cam cover; oil is fed through its centre.', material: 'Case-hardened steel', mass: 0.03, spec: 'Ø 12 mm',
    }));
  }

  // decompressor (lever on the left of the head, cable from the left bar)
  const dec = new THREE.Group();
  dec.add(lathe([[0, 0], [0.008, 0], [0.008, 0.012], [0, 0.012]], { axis: 'z', material: M.aluminum, segments: 16 }));
  const decArm = plate(roundedHull([[0, 0, 0.007], [-0.03, 0.012, 0.005]]), 0.004, { material: M.aluminum });
  decArm.position.z = -0.002; dec.add(decArm);
  dec.position.copy(hp(V3(0.03, camYh, -S * 0.46))); dec.rotation.y = Math.PI;
  add('decompressor_lever', 'Decompressor lever', 'engine', dec, X({
    explode: ex(0.8, 0.12, -0.22), delay: 0.4,
    desc: 'Manual decompressor: a cable from the left handlebar lever turns this shaft, cracking one exhaust valve open to ease kick-starting the 595 cc single.',
    material: 'Aluminium / steel', mass: 0.05, spec: 'cable operated',
  }));

  // spark plug
  const plug = sparkPlug({ reach: 0.019, hex: 0.018, thread: 0.012 });
  plug.position.copy(K.ports.plug.pos); plug.quaternion.setFromUnitVectors(V3(0, 1, 0), K.ports.plug.dir);
  add('spark_plug', 'Spark plug', 'engine', plug, X({
    explode: ex(0.72, 0, 0.3), delay: 0.5,
    desc: 'Single spark plug on the right of the head (NGK DPR8EA-9).', material: 'Steel shell, alumina insulator', mass: 0.05, spec: 'NGK DPR8EA-9, 0.8–0.9 mm gap',
  }));

  // ═══════════════ PISTON & CONROD ═══════════════
  const pistonNode = model.node('piston', eng, A(L.pinTDC).toArray());
  pistonNode.rotation.z = -tilt;
  model.rig.piston = pistonNode;
  const pst = mkPiston({ bore: L.bore, compressionHeight: L.compHeight, crown: 'dome', domeHeight: 0.004, rings: 3, skirt: 0.036, pinDia: 0.022 });
  take(pst, 'rings'); take(pst, 'wristPin');
  add('piston', 'Piston', 'engine', pst, {
    parent: pistonNode, explode: ex(0.2), delay: 0.6,
    desc: 'Forged/cast aluminium slipper piston with valve-relief domed crown; 8.5:1 compression.', material: 'Aluminium-silicon alloy', mass: 0.42, spec: `Ø ${(L.bore * 1000).toFixed(0)} mm, CR 8.5:1`,
  });
  const ringDefs = [['piston_ring_top', 'Top compression ring', L.compHeight - 0.0045, 0.0012], ['piston_ring_second', 'Second compression ring', L.compHeight - 0.009, 0.0012], ['piston_ring_oil', 'Oil-control ring', L.compHeight - 0.0137, 0.0024]];
  ringDefs.forEach(([id, name, y, h], i) => {
    const r = pistonRing({ bore: L.bore, height: h, radial: 0.0035 });
    r.position.y = y;
    add(id, name, 'engine', r, {
      parent: pistonNode, explode: ex(0.3 + i * 0.035), delay: 0.66,
      desc: i < 2 ? 'Cast-iron/steel compression ring sealing combustion pressure.' : 'Three-piece oil-control ring (two rails + expander).', material: i < 2 ? 'Nitrided steel' : 'Steel rails, expander', mass: 0.01, spec: i < 2 ? `${(h * 1000).toFixed(1)} mm` : '2.5 mm',
    });
  });
  const wp = wristPin({ dia: 0.022, length: 0.072 });
  add('wrist_pin', 'Wrist (gudgeon) pin', 'engine', wp, {
    parent: pistonNode, explode: ex(0.2, 0, 0.2), delay: 0.66,
    desc: 'Hollow case-hardened pin linking the piston to the conrod small end; fully floating.', material: 'Case-hardened steel', mass: 0.09, spec: 'Ø 22 mm',
  });
  const clipGeo = new THREE.TorusGeometry(0.0095, 0.0009, 6, 20, Math.PI * 1.85);
  for (const s of [-1, 1]) {
    const c = mesh(clipGeo, M.steel, 'circlip');
    c.position.z = s * 0.037;
    add(`wrist_pin_circlip_${s < 0 ? 'left' : 'right'}`, `Wrist-pin circlip (${s < 0 ? 'left' : 'right'})`, 'engine', c, {
      parent: pistonNode, explode: ex(0.2, 0, s * 0.28), delay: 0.7, desc: 'Wire circlip retaining the floating wrist pin.', material: 'Spring steel', mass: 0.002, spec: 'Ø 22 mm',
    });
  }

  const conrodNode = model.node('conrod', eng, A(L.stroke / 2).toArray());
  model.rig.conrod = conrodNode;
  const rod = mkConrod({ length: L.rod, bigEnd: 0.036, smallEnd: 0.022, bigWidth: 0.024, beamSection: 'H' });
  add('conrod', 'Connecting rod', 'engine', rod, {
    parent: conrodNode, explode: ex(0.06, 0, 0.0, [0, -0.1, 0]), delay: 0.62,
    desc: 'One-piece forged H-section rod on a pressed-up crank, needle-roller big end and plain small end.', material: 'Forged Cr-Mo steel', mass: 0.55, spec: `${(L.rod * 1000).toFixed(0)} mm centres`,
  });
  const beb = lathe([[0.018, -0.012], [0.024, -0.012], [0.024, 0.012], [0.018, 0.012], [0.018, -0.012]], { axis: 'z', material: M.stainless, closed: true, segments: 32 });
  add('big_end_bearing', 'Big-end needle bearing', 'engine', beb, {
    parent: conrodNode, explode: ex(0, 0, -0.14, [0, -0.1, 0]), delay: 0.68, desc: 'Caged needle-roller bearing on the crank pin.', material: 'Bearing steel', mass: 0.04, spec: '36 × 48 × 24 mm',
  });

  // ═══════════════ CRANKSHAFT ═══════════════
  const crankNode = model.node('crank', eng, [0, 0, 0]);
  model.rig.crank = crankNode;
  const crk = mkCrank({ stroke: L.stroke, flywheelDia: 0.148, flywheelWidth: 0.025, pinDia: 0.036, mainDia: 0.04, gap: 0.028, leftLength: 0.088, rightLength: 0.12, primaryTeeth: L.primaryTeeth[0], camTeeth: 18 });
  const prim = take(crk, 'primaryGear');
  const camDrv = take(crk, 'camSprocket');
  crk.rotation.z = -tilt; // crank pin along the cylinder axis at TDC
  add('crankshaft', 'Crankshaft & flywheels', 'engine', crk, {
    parent: crankNode, explode: ex(0, 0, 0, [0, -0.12, 0]), delay: 0.55,
    desc: 'Pressed-up crankshaft: two full-circle forged flywheels joined by the crank pin; left journal tapers for the magneto rotor.', material: 'Forged steel flywheels, hardened pin', mass: 7.5, spec: `${(L.stroke * 1000).toFixed(0)} mm stroke, Ø 148 mm flywheels`,
  });
  prim.position.z = 0.09;
  add('primary_drive_gear', 'Primary drive gear', 'drivetrain', prim, {
    parent: crankNode, explode: ex(0, 0, 0.2, [0, -0.12, 0]), delay: 0.5,
    desc: 'Straight-cut primary drive gear on the right crank end, meshing with the clutch-basket gear.', material: 'Hardened steel', mass: 0.35, spec: `${L.primaryTeeth[0]} T, ratio ${(L.primaryTeeth[1] / L.primaryTeeth[0]).toFixed(3)}`,
  });
  camDrv.position.z = -0.052;
  add('cam_drive_sprocket', 'Cam-chain drive sprocket', 'engine', camDrv, {
    parent: crankNode, explode: ex(0, 0, -0.2, [0, -0.12, 0]), delay: 0.55, desc: 'Crank sprocket driving the cam chain (left side).', material: 'Steel', mass: 0.05, spec: '18 T',
  });
  const balDrv = gear({ teeth: 63, module: 0.0018, width: 0.012, bore: 0.04, material: M.steel, hub: { dia: 0.05, length: 0.016 } });
  balDrv.position.z = 0.064;
  add('balancer_drive_gear', 'Balancer drive gear', 'engine', balDrv, {
    parent: crankNode, explode: ex(0, 0, 0.12, [0, -0.12, 0]), delay: 0.55, desc: 'Crank-mounted gear driving the balancer shaft at crank speed in the opposite direction.', material: 'Steel', mass: 0.15, spec: '63 T, 1:1',
  });
  const rotor = flywheelRotor({ od: 0.124, depth: 0.04 });
  rotor.position.z = -0.112;
  add('magneto_rotor', 'Magneto flywheel rotor', 'electrical', rotor, {
    parent: crankNode, explode: ex(0, 0, -0.38), delay: 0.38,
    desc: 'Permanent-magnet flywheel rotor on the left crank taper: generates lighting/ignition current and adds flywheel mass for the slow-revving single.', material: 'Steel bell, ferrite magnets', mass: 1.6, spec: 'Ø 124 mm',
  });
  for (const s of [-1, 1]) {
    const mb = lathe([[0.02, -0.009], [0.04, -0.009], [0.04, 0.009], [0.02, 0.009], [0.02, -0.009]], { axis: 'z', material: M.stainless, closed: true, segments: 36 });
    mb.position.z = s * 0.054;
    add(`main_bearing_${s < 0 ? 'left' : 'right'}`, `Main bearing (${s < 0 ? 'left' : 'right'})`, 'engine', mb, X({
      explode: ex(0, 0, s * 0.13, [0, -0.12, 0]), delay: 0.6, desc: 'Heavy-duty roller main bearing pressed into the crankcase.', material: 'Bearing steel', mass: 0.25, spec: '40 × 80 × 18 mm',
    }));
  }

  // ═══════════════ BALANCER ═══════════════
  const balC = 63 * 0.0018; // centre distance for the 1:1 pair
  const balNode = model.node('balancer', eng, [balC * Math.cos(-0.364), balC * Math.sin(-0.364), 0]);
  model.rig.extra.balancer = balNode;
  const bal = balancerShaft({ length: 0.15, dia: 0.02, weightRadius: 0.042, weightWidth: 0.034, gearTeeth: 63, module: 0.0018 });
  bal.position.z = 0.0;
  bal.getObjectByName('weight') && (bal.getObjectByName('weight').position.z = -0.0);
  bal.children.filter((c) => c.isMesh && c.name !== 'shaft' && c.name !== 'weight').forEach((g) => { g.position.z = 0.064; });
  add('balancer_shaft', 'Balancer shaft', 'engine', bal, {
    parent: balNode, explode: ex(0, 0.25, 0, [0, -0.05, 0]), delay: 0.55,
    desc: 'Gear-driven primary balancer ahead of the crank; its bob-weight counter-rotates to cancel most of the single\u2019s primary vibration.', material: 'Steel shaft, cast-iron weight', mass: 1.1, spec: 'crank speed, counter-rotating',
  });

  // ═══════════════ CAM CHAIN & TENSIONER ═══════════════
  const camC = V3().copy(camNode.position);
  const camChain = mkChain({ pitch: 0.00635, roller: 0.0036, innerWidth: 0.0045, frontCenter: [0, 0], frontTeeth: 18, rearCenter: [camC.x, camC.y], rearTeeth: 36, side: -0.052, material: M.chain });
  K.camChain = camChain;
  add('cam_chain', 'Cam chain', 'engine', camChain, X({
    explode: ex(0.45, 0, -0.32), delay: 0.48, desc: 'Endless silent-type cam chain from the crank to the camshaft sprocket, running in the tunnel on the left of the barrel.', material: 'Steel', mass: 0.16, spec: '1/4\" pitch, 2:1 drive',
  }));
  const tens = new THREE.Group();
  tens.add(roundedBox(0.03, 0.018, 0.02, 0.004, { material: pal.engineBlack }));
  const tPl = lathe([[0, 0], [0.007, 0], [0.007, 0.026], [0, 0.026]], { material: M.aluminum, segments: 16 });
  tPl.rotation.z = Math.PI / 2; tPl.position.x = -0.03; tens.add(tPl);
  tens.position.copy(A(L.cylBaseDist + 0.07, -0.072, -0.052)); tens.rotation.z = -tilt;
  add('cam_chain_tensioner', 'Cam-chain tensioner', 'engine', tens, X({
    explode: ex(0.4, -0.2, -0.3), delay: 0.46, desc: 'Spring-loaded, self-locking plunger tensioner screwed into the back of the barrel, pressing the rear chain guide.', material: 'Aluminium body, steel plunger', mass: 0.12, spec: 'automatic',
  }));
  const guides = new THREE.Group();
  for (const s of [-1, 1]) {
    const g = roundedBox(0.008, 0.2, 0.014, 0.003, { material: new THREE.MeshStandardMaterial({ color: 0x2b2522, roughness: 0.8 }) });
    g.position.copy(A(0.12, s * 0.03, -0.052)); g.rotation.z = -tilt + s * 0.03;
    guides.add(g);
  }
  add('cam_chain_guides', 'Cam-chain guides', 'engine', guides, X({
    explode: ex(0.42, 0, -0.42), delay: 0.5, desc: 'Front (fixed) and rear (tensioner) rubber-faced chain guides.', material: 'Steel backing, nitrile rubber', mass: 0.08, spec: '2 pcs',
  }));

  // ═══════════════ STATOR / PICK-UP ═══════════════
  const st = mkStator({ od: 0.098, id: 0.04, poles: 12, width: 0.022 });
  st.position.z = -0.106;
  add('stator', 'Magneto stator', 'electrical', st, X({
    explode: ex(0, 0, -0.5), delay: 0.34, desc: 'Wound stator (lighting + CDI source coils) bolted inside the magneto cover.', material: 'Laminated iron, copper windings', mass: 0.6, spec: '12 poles, ~200 W',
  }));
  const pick = roundedBox(0.02, 0.014, 0.012, 0.003, { material: M.blackPlastic });
  pick.position.set(0.0, 0.07, -0.118);
  add('pickup_coil', 'Ignition pick-up coil', 'electrical', pick, X({
    explode: ex(0, 0.05, -0.55), delay: 0.34, desc: 'Pulser coil triggered by the reluctor on the rotor; gives the CDI its timing signal.', material: 'Plastic/copper', mass: 0.03, spec: 'inductive',
  }));

  // ═══════════════ OIL PUMP ═══════════════
  const opNode = model.node('oilPumpNode', eng, [-0.03, -0.088, 0.062]);
  model.rig.extra.oilPump = opNode;
  const op = oilPump({ dia: 0.044, depth: 0.022, gearTeeth: 22 });
  add('oil_pump', 'Oil pump (feed + scavenge)', 'cooling', op, {
    parent: opNode, explode: ex(0, 0, 0.34, [0, -0.12, 0]), delay: 0.5,
    desc: 'Twin trochoid pump: the scavenge rotor returns oil from the sump to the frame tank, the feed rotor pressurises the crank, gearbox and head.', material: 'Aluminium housing, sintered rotors', mass: 0.3, spec: 'dry-sump, 2 rotor sets',
  });
  const strainer = roundedBox(0.06, 0.008, 0.05, 0.003, { material: new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.6, roughness: 0.5, wireframe: false }) });
  strainer.position.set(-0.04, -0.108, 0.0);
  add('oil_strainer', 'Sump oil strainer', 'cooling', strainer, X({
    explode: ex(0, 0, 0, [0, -0.3, 0]), delay: 0.5, desc: 'Mesh strainer at the bottom of the crankcase on the scavenge pick-up.', material: 'Steel mesh', mass: 0.05, spec: 'removable via drain plug',
  }));

  // ═══════════════ CLUTCH ═══════════════
  const clutchNode = model.node('clutch', eng, [L.mainshaft.x, L.mainshaft.y, 0]);
  model.rig.extra.clutchBasket = clutchNode;
  const basket = clutchBasket({ od: 0.13, depth: 0.036, slots: 8, gearTeeth: L.primaryTeeth[1], module: 0.0025 });
  basket.position.z = 0.097;
  add('clutch_basket', 'Clutch basket & primary driven gear', 'drivetrain', basket, {
    parent: clutchNode, explode: ex(0, 0, 0.26, [-0.05, 0.05, 0]), delay: 0.45,
    desc: 'Clutch outer with rubber-damped primary driven gear; driven by the crank at 1/2.088 engine speed and carries the friction plates.', material: 'Cast aluminium, steel gear', mass: 1.3, spec: `${L.primaryTeeth[1]} T primary gear`,
  });
  const hub = lathe([[0.012, 0], [0.046, 0], [0.046, 0.032], [0.042, 0.034], [0.02, 0.034], [0.014, 0.03], [0.012, 0]], { axis: 'z', material: M.castAlu, closed: true, segments: 40 });
  hub.position.z = 0.1;
  add('clutch_hub', 'Clutch inner hub (boss)', 'drivetrain', hub, {
    parent: clutchNode, explode: ex(0, 0, 0.32, [-0.05, 0.05, 0]), delay: 0.5,
    desc: 'Splined inner hub on the mainshaft carrying the steel plates.', material: 'Cast aluminium', mass: 0.4, spec: 'splined to mainshaft',
  });
  // individual plates (6 friction, 5 steel)
  const packOne = clutchPack({ plates: 1, od: 0.11, id: 0.08, springs: 5 });
  const fricGeo = mergeGeometryList([packOne.getObjectByName('frictionCores').geometry, packOne.getObjectByName('friction').geometry.clone()]);
  const fricMats = [packOne.getObjectByName('frictionCores').material, packOne.getObjectByName('friction').material];
  const packTwo = clutchPack({ plates: 2, od: 0.11, id: 0.08, springs: 5 });
  const steelGeo = packTwo.getObjectByName('steels').geometry.clone();
  steelGeo.computeBoundingBox(); const sz = (steelGeo.boundingBox.min.z + steelGeo.boundingBox.max.z) / 2; steelGeo.translate(0, 0, -sz);
  fricGeo.computeBoundingBox(); const fz = (fricGeo.boundingBox.min.z + fricGeo.boundingBox.max.z) / 2;
  const fCore = packOne.getObjectByName('frictionCores').geometry.clone().translate(0, 0, -fz);
  const fPad = packOne.getObjectByName('friction').geometry.clone().translate(0, 0, -fz);
  let zc = 0.103;
  for (let i = 0; i < 11; i++) {
    const fr = i % 2 === 0;
    const g = new THREE.Group();
    if (fr) { g.add(mesh(fCore, fricMats[0], 'core'), mesh(fPad, fricMats[1], 'lining')); }
    else g.add(mesh(steelGeo, M.steel, 'steel'));
    g.position.z = zc;
    const n = (i >> 1) + 1;
    zc += fr ? 0.0032 : 0.0019;
    add(fr ? `clutch_friction_plate_${n}` : `clutch_steel_plate_${n}`, fr ? `Clutch friction plate ${n}` : `Clutch steel plate ${n}`, 'drivetrain', g, {
      parent: clutchNode, explode: ex(0, 0, 0.36 + i * 0.016, [-0.05, 0.05, 0]), delay: 0.5,
      desc: fr ? 'Friction plate: aluminium core with bonded cork-composite lining; tabs engage the basket slots.' : 'Plain steel plate; internal teeth engage the inner hub.',
      material: fr ? 'Aluminium core, friction composite' : 'Pressed steel', mass: fr ? 0.07 : 0.05, spec: fr ? '3.0 mm (service limit 2.8)' : '1.6 mm',
    });
  }
  const pp = take(packOne, 'pressurePlate');
  pp.position.z = zc + 0.001;
  add('clutch_pressure_plate', 'Clutch pressure plate', 'drivetrain', pp, {
    parent: clutchNode, explode: ex(0, 0, 0.56, [-0.05, 0.05, 0]), delay: 0.48, desc: 'Pressure plate clamping the plate stack under five coil springs; lifted by the push rod.', material: 'Cast aluminium', mass: 0.25, spec: 'pull-rod release',
  });
  const springsG = wrap('clutchSprings', [take(packOne, 'springs'), take(packOne, 'springBolts')]);
  springsG.position.z = zc - packOne.userData.stackHeight + 0.001;
  springsG.scale.z = 0.62; // short spring towers so the stack stays under the cover dome
  add('clutch_springs', 'Clutch springs & bolts', 'drivetrain', springsG, {
    parent: clutchNode, explode: ex(0, 0, 0.62, [-0.05, 0.05, 0]), delay: 0.46, desc: 'Five coil springs and retaining bolts loading the pressure plate.', material: 'Spring steel', mass: 0.1, spec: '5 × coil springs',
  });
  const pushrod = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.2, 8).rotateX(Math.PI / 2), M.steel, 'pushrod');
  pushrod.position.set(L.mainshaft.x, L.mainshaft.y, 0.0);
  add('clutch_push_rod', 'Clutch push rod', 'drivetrain', pushrod, X({
    explode: ex(0, 0, -0.25, [-0.05, 0.12, 0]), delay: 0.55, desc: 'Long push rod through the hollow mainshaft, operated from the left by the cable push-lever.', material: 'Hardened steel', mass: 0.03, spec: 'Ø 5 mm',
  }));
  const relLever = new THREE.Group();
  relLever.add(lathe([[0, 0], [0.007, 0], [0.007, 0.03], [0, 0.03]], { material: M.steel, segments: 16 }));
  const rlArm = plate(roundedHull([[0, 0.028, 0.007], [0.035, 0.05, 0.005]]), 0.004, { material: M.steel }); relLever.add(rlArm);
  relLever.position.set(L.mainshaft.x + 0.02, L.mainshaft.y - 0.02, -caseDepth - 0.012);
  add('clutch_release_lever', 'Clutch release (push) lever', 'drivetrain', relLever, X({
    explode: ex(0, 0, -0.42, [0, 0.12, 0]), delay: 0.4, desc: 'Cable-operated push lever on the left case that pushes the rod to lift the pressure plate.', material: 'Steel', mass: 0.06, spec: 'cable',
  }));

  // ═══════════════ GEARBOX ═══════════════
  const ratios = K.specs.transmission.ratios;
  const pair = ratios.map((r) => { const z1 = Math.round(L.gearSum / (1 + r)); return [z1, L.gearSum - z1]; });
  const zPos = [-0.052, -0.026, 0.0, 0.026, 0.052];
  const msNode = model.node('mainshaftNode', clutchNode, [0, 0, 0]);
  const mainshaft = gearShaft({ length: 0.2, dia: 0.022, module: L.gearModule, gears: pair.map(([z1], i) => ({ z: zPos[i], teeth: z1, width: 0.011, dogs: i === 2 ? 4 : 0 })) });
  mainshaft.position.z = 0.02;
  add('gearbox_mainshaft', 'Gearbox mainshaft (input)', 'drivetrain', mainshaft, {
    parent: msNode, explode: ex(0, 0, 0.05, [-0.24, -0.06, 0]), delay: 0.6,
    desc: 'Input shaft driven by the clutch; carries the five drive gears (1st machined integral).', material: 'Case-hardened Cr-Mo steel', mass: 1.4, spec: `5 gears: ${pair.map((p) => p[0]).join('/')} T`,
  });
  const csNode = model.node('countershaftNode', eng, [L.countershaft.x, L.countershaft.y, 0]);
  model.rig.extra.countershaft = csNode;
  const countershaft = gearShaft({ length: 0.2, dia: 0.024, module: L.gearModule, gears: pair.map(([, z2], i) => ({ z: zPos[i] + 0.02 - 0.02, teeth: z2, width: 0.011, dogs: i === 1 ? 4 : 0 })) });
  countershaft.position.z = -0.0;
  add('gearbox_countershaft', 'Gearbox countershaft (output)', 'drivetrain', countershaft, {
    parent: csNode, explode: ex(0, 0, -0.03, [-0.34, -0.14, 0]), delay: 0.6,
    desc: 'Output shaft with the five driven gears; its left end carries the front sprocket.', material: 'Case-hardened Cr-Mo steel', mass: 1.6,
    spec: `ratios ${ratios.map((r) => r.toFixed(3)).join(' / ')}`,
  });
  const fsNode = model.node('frontSprocketNode', csNode, [0, 0, L.chainZ]);
  model.rig.extra.frontSprocket = fsNode;
  const fs = sprocket({ teeth: L.fd.front, thickness: 0.0075, spline: true, material: M.darkSteel });
  add('front_sprocket', 'Countershaft (front) sprocket', 'drivetrain', fs, {
    parent: fsNode, explode: ex(0, 0, -0.36, [-0.08, 0.0, 0]), delay: 0.35,
    desc: 'Splined gearbox output sprocket for the #520 chain, held by a lock washer and nut.', material: 'Hardened steel', mass: 0.2, spec: `${L.fd.front} T, 520 pitch`,
  });
  // shift drum & forks
  const drumPos = V3(-0.13, -0.078, 0);
  const drum = new THREE.Group();
  drum.add(mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.11, 28).rotateX(Math.PI / 2), M.steel, 'drum'));
  const grooves = new GeoBuilder();
  for (const z of [-0.03, 0.0, 0.03]) grooves.add(new THREE.TorusGeometry(0.0192, 0.0022, 6, 28), new THREE.Matrix4().makeTranslation(0, 0, z));
  drum.add(mesh(grooves.build(), M.darkSteel, 'grooves'));
  const star = plateGeometry(roundedHull([[0, 0, 0.012], [0.02, 0, 0.004], [-0.01, 0.017, 0.004], [-0.01, -0.017, 0.004]]), 0.005, {});
  drum.add(mesh(star, M.steel, 'neutralStar')).position.set(0, 0, 0);
  drum.children[2].position.z = 0.058;
  drum.position.copy(drumPos);
  add('shift_drum', 'Shift drum', 'drivetrain', drum, X({
    explode: ex(0, 0, 0, [-0.16, -0.24, 0]), delay: 0.62, desc: 'Grooved selector drum: rotated one step per shift, its tracks slide the three forks to engage the gear dogs.', material: 'Hardened steel', mass: 0.4, spec: '1-N-2-3-4-5',
  }));
  const forkPts = [[L.mainshaft, -0.026], [L.countershaft, -0.0], [L.countershaft, 0.026]];
  forkPts.forEach(([shaft, z], i) => {
    const f = plate(roundedHull([[drumPos.x - shaft.x * 0, drumPos.y, 0.009], [shaft.x, shaft.y, 0.03]]), 0.005, { material: M.steel, holes: [{ x: shaft.x, y: shaft.y, r: 0.022 }, { x: drumPos.x, y: drumPos.y, r: 0.006 }] });
    f.position.z = z;
    add(`shift_fork_${i + 1}`, `Shift fork ${i + 1}`, 'drivetrain', f, X({
      explode: ex(0, 0, (i - 1) * 0.06, [-0.2, -0.32, 0]), delay: 0.64, desc: 'Selector fork sliding a dog-gear along its shaft; its pin rides in a shift-drum groove.', material: 'Forged steel, hardened fingers', mass: 0.06, spec: i === 0 ? 'mainshaft 3rd/4th' : 'countershaft',
    }));
  });
  const shiftShaft = new THREE.Group();
  shiftShaft.add(mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 14).rotateX(Math.PI / 2), M.steel, 'spindle'));
  const shPl = plate(roundedHull([[0, 0, 0.012], [-0.02, 0.025, 0.008]]), 0.004, { material: M.steel }); shPl.position.z = 0.06; shiftShaft.add(shPl);
  shiftShaft.position.set(-0.14, -0.07, -0.02); // exits the left case just below/ahead of the countershaft sprocket
  add('shift_shaft', 'Gear-shift shaft & pawl', 'drivetrain', shiftShaft, X({
    explode: ex(0, 0, -0.1, [-0.06, -0.34, 0]), delay: 0.64, desc: 'Shift spindle from the left-hand lever through the case to the ratchet pawl that indexes the drum.', material: 'Steel', mass: 0.15, spec: 'return spring + stopper',
  }));

  // ═══════════════ KICK START ═══════════════
  const kickC = V3(-0.075, -0.075, 0);
  const kickShaft = new THREE.Group();
  kickShaft.add(mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.205, 16).rotateX(Math.PI / 2), M.steel, 'shaft'));
  const ksp = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.002, 6, 24), M.blackSteel); ksp.position.z = 0.03; kickShaft.add(ksp);
  kickShaft.position.set(kickC.x, kickC.y, 0.072);
  add('kickstart_shaft', 'Kick-start shaft & return spring', 'drivetrain', kickShaft, X({
    explode: ex(0, 0, 0.3, [0.0, -0.24, 0]), delay: 0.55, desc: 'Kick-start spindle with ratchet and coil return spring.', material: 'Steel', mass: 0.3, spec: 'ratchet engagement',
  }));
  const kg = gear({ teeth: 30, module: 0.002, width: 0.01, bore: 0.018, material: M.steel });
  kg.position.set(kickC.x, kickC.y, 0.035);
  add('kickstart_gear', 'Kick-start gear', 'drivetrain', kg, X({
    explode: ex(0, 0, 0.22, [0.0, -0.24, 0]), delay: 0.58, desc: 'Kick gear driving the crank through the idler and the gearbox first-gear train.', material: 'Steel', mass: 0.12, spec: '30 T',
  }));
  const idler = gear({ teeth: 20, module: 0.002, width: 0.01, bore: 0.014, material: M.steel });
  idler.position.set(-0.11, -0.04, 0.035);
  add('kickstart_idler_gear', 'Kick-start idler gear', 'drivetrain', idler, X({
    explode: ex(0, 0, 0.18, [-0.05, -0.2, 0]), delay: 0.6, desc: 'Idler gear between the kick gear and the countershaft first gear.', material: 'Steel', mass: 0.06, spec: '20 T',
  }));

  // the brochure engine is black all over: case and cover screws are dark, not bright zinc
  for (const o of [caseL, caseR, clutchCover, magCover, sprCover, ofc]) o.traverse((m) => { if (m.isMesh && (m.material === M.zincBolt || /bolt|screw/i.test(m.name))) m.material = M.blackSteel; });

  return { eng, valves, rockers, springObjs, camNode, crankNode, clutchNode, csNode, balNode, opNode, msNode, kickC, caseDepth, ccDepth };
}

/** Forked rocker: pivot along Z at origin, slipper toward −X, two adjusters at +X (fork spacing ±fork/2). */
function forkedRocker({ a = 0.022, b = 0.03, fork = 0.038, slipperZ = 0, material = M.steel } = {}) {
  const g = new THREE.Group();
  const gb = new GeoBuilder();
  // pivot boss
  gb.add(plateGeometry(circlePoints(0.011, 24), 0.03, { holes: [circlePoints(0.006, 16)], bevel: 0.001 }));
  // slipper arm (offset in z to sit on its lobe)
  gb.add(plateGeometry(roundedHull([[0, 0, 0.007], [-a, -0.006, 0.006]]), 0.012, { bevel: 0.001 }), new THREE.Matrix4().makeTranslation(0, 0, slipperZ));
  // fork arms
  for (const s of [-1, 1]) gb.add(plateGeometry(roundedHull([[0, 0, 0.007], [b, -0.002, 0.006]]), 0.008, { bevel: 0.001 }), new THREE.Matrix4().makeTranslation(0, 0, s * (fork / 2 - 0.002)));
  g.add(mesh(gb.build(), material, 'arm'));
  const pad = roundedBox(0.012, 0.004, 0.012, 0.0012, { material: M.chrome, name: 'slipper' });
  pad.position.set(-a, -0.0115, slipperZ);
  g.add(pad);
  const adj = new GeoBuilder();
  for (const s of [-1, 1]) {
    adj.add(new THREE.CylinderGeometry(0.0028, 0.0028, 0.02, 10), new THREE.Matrix4().makeTranslation(b, -0.005, s * fork / 2));
    adj.add(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 6), new THREE.Matrix4().makeTranslation(b, 0.006, s * fork / 2));
  }
  g.add(mesh(adj.build(), M.zincBolt, 'adjusters'));
  return g;
}
