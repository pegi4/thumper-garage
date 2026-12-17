// NX650 engine: 644 cc air-cooled RFVC single (RD02), dry sump, electric start, gear-driven
// balancer, 5-speed gearbox. Everything lives in the `engine` rig group whose origin is the
// crank centre; the cylinder axis leans forward by the spec tilt.
import * as THREE from 'three';
import { V, DEG, cyl, beltLoop } from './ctx.js';

export function buildEngine(c) {
  const { b, K, mat, add, P, M, take, wrap } = c;
  const eng = b.node('engine', b.root, K.crank.toArray());
  b.rig.engine = eng;
  const ax = K.cylAxis, tilt = K.tilt;
  const R = K.stroke / 2, L = K.rod;
  const along = (d) => ax.clone().multiplyScalar(d);
  const axE = (k) => [ax.x * k, ax.y * k, 0]; // explode along the cylinder axis (root space == engine space here)
  const E0 = [0, -0.2, 0];
  const ex = (...vs) => vs.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0]);

  // ── shaft layout (engine space) ──
  const Mn = K.mainshaft.clone();
  const Cs = K.countershaft.clone();
  const gSum = 76; // gearbox tooth sum per pair → module chosen so every pair meshes at the sourced centres
  const gm = (2 * Cs.distanceTo(Mn)) / gSum;
  const [pT1, pT2] = K.primaryTeeth;
  const primM = (2 * Mn.length()) / (pT1 + pT2); // primary module so 34:69 meshes exactly at the mainshaft distance
  const Bal = K.balancer.clone().setLength((36 * 0.0025)); // 36:36 → 90 mm centres
  const EC = mat.engine; // RD02 engine finish: silver-grey cast, satin

  // ═══ crankcase ═══
  // side outline traced from the 1991 studio photo (crank at the origin): clutch boss rear edge at
  // −0.23, sump floor −0.15 above the skid plate, front wall +0.14 behind the oil downtube
  const caseOutline = [[-0.140, 0.128], [-0.19, 0.10], [-0.212, 0.045], [-0.214, -0.035], [-0.19, -0.098], [-0.14, -0.138], [-0.04, -0.152], [0.06, -0.142], [0.118, -0.105], [0.142, -0.035], [0.138, 0.04], [0.108, 0.098], [0.05, 0.124], [-0.05, 0.136]];
  const caseR = P.crankcaseHalf({ outline: caseOutline, depth: 0.075, side: 'right', rimRadius: 0.012, material: EC, boltCount: 0, bolts: [] });
  add('crankcase_right', 'Crankcase, right half', 'engine', caseR, {
    parent: eng, ex: ex(E0, [0, 0, 0.13]), d: 0.3,
    desc: 'Right half of the vertically split aluminium crankcase: main bearing, gearbox bearings, oil pump and cam-chain tunnel.',
    mat: 'Die-cast aluminium alloy', kg: 5.2,
  });
  const caseL = P.crankcaseHalf({ outline: caseOutline, depth: 0.075, side: 'left', rimRadius: 0.012, material: EC, boltCount: 0, bolts: [] });
  add('crankcase_left', 'Crankcase, left half', 'engine', caseL, {
    parent: eng, ex: ex(E0, [0, 0, -0.13]), d: 0.3,
    desc: 'Left crankcase half carrying the magneto side main bearing, countershaft output seal and starter gear train.',
    mat: 'Die-cast aluminium alloy', kg: 5.0,
  });
  // case gasket / dowels (centre gasket)
  const cg = P.plate(caseOutline.map(([x, y]) => new THREE.Vector2(x, y)), 0.0006, { material: M.gasket, bevel: 0, holes: [{ x: 0, y: 0, r: 0.07 }, { x: Mn.x, y: Mn.y, r: 0.012 }, { x: Cs.x, y: Cs.y, r: 0.012 }] });
  add('crankcase_gasket', 'Crankcase centre gasket', 'engine', cg, {
    parent: eng, ex: ex(E0, [0, 0, 0.03]), d: 0.35, desc: 'Thin paper gasket sealing the two crankcase halves.', mat: 'Gasket paper', kg: 0.01,
  });

  /** flange-bolt heads (merged) at [x, y] on a face at z, facing +Z (or −Z when s < 0) */
  const boltHeads = (pts, z, s = 1, d = 0.006, mtl = M.zincBolt) => {
    const gb = new P.GeoBuilder();
    const head = P.boltHeadGeometry(d, 'flange');
    const flip = new THREE.Matrix4().makeRotationY(Math.PI);
    for (const [x, y, zz] of pts) { const m = new THREE.Matrix4().makeTranslation(x, y, zz ?? z); if (s < 0) m.multiply(flip); gb.add(head, m); }
    const m = new THREE.Mesh(gb.build(), mtl); m.name = 'bolts'; m.castShadow = true; return m;
  };
  // profiles below are written outer-face first (axis → rim → joint face); P.lathe wants them the
  // other way round for outward normals — without the reverse every dome / cap was inside-out, so
  // back-face culling made the clutch and generator covers see-through (springs & rotor showed)
  const lathZ = (prof, o2 = {}) => P.lathe(prof.slice().reverse(), { axis: 'z', segments: o2.seg ?? 56, material: o2.material ?? EC, name: o2.name ?? 'lathe' });

  // ── right crankcase cover (E__0600): one casting — clutch dome (with the HONDA script) at the
  // rear, primary / oil-pump housing ahead of it with horizontal stiffening ribs low down, the
  // round 3-bolt oil-filter cap, 13 perimeter flange bolts ──
  const rcOutline = [[-0.205, 0.06], [-0.209, -0.04], [-0.188, -0.094], [-0.14, -0.13], [-0.04, -0.142], [0.05, -0.13], [0.098, -0.09], [0.108, -0.03], [0.09, 0.03], [0.04, 0.06], [-0.05, 0.085], [-0.12, 0.1], [-0.18, 0.096]];
  const rcBase = P.caseCover({ outline: rcOutline.map(([x, y]) => new THREE.Vector2(x, y)), depth: 0.026, dome: 0.012, flange: 0.008, flangeT: 0.006, side: 'right', material: EC, boltCount: 0, bolts: [] });
  const rcG = new THREE.Group(); rcG.name = 'rightCover';
  rcG.add(rcBase);
  // clutch dome: stepped casting, 174 mm OD at the joint (photo). It must enclose the whole clutch
  // stack (primary driven gear 0.068 → spring bolts 0.162 in engine z), so its outer face stands
  // 94 mm proud of the case joint (was 46 mm: the pressure plate and springs poked through it)
  const DZ = 0.094;
  const dome = lathZ([[0, DZ], [0.05, DZ], [0.062, DZ - 0.003], [0.07, DZ - 0.009], [0.0745, DZ - 0.018], [0.078, DZ - 0.024], [0.082, DZ - 0.034], [0.086, DZ - 0.05], [0.087, 0.02], [0.087, 0.004], [0.084, 0]], { name: 'clutchDome' });
  dome.position.set(Mn.x, Mn.y, 0);
  rcG.add(dome);
  // raised ring on the dome face (clutch-lifter boss)
  const lifter = lathZ([[0, DZ + 0.006], [0.016, DZ + 0.006], [0.02, DZ + 0.002], [0.022, DZ - 0.002], [0.0, DZ - 0.002]], { seg: 32, name: 'lifterBoss' });
  lifter.position.set(Mn.x, Mn.y, 0); rcG.add(lifter);
  // oil filter cap (3 bolts) and the oil-pump boss ahead of the clutch
  const ofc = lathZ([[0, 0.04], [0.03, 0.04], [0.038, 0.036], [0.041, 0.03], [0.042, 0.022], [0.0, 0.022]], { seg: 40, name: 'filterCap' });
  ofc.position.set(0.0, -0.012, 0); rcG.add(ofc);
  const pumpBoss = lathZ([[0, 0.034], [0.022, 0.034], [0.026, 0.03], [0.027, 0.02], [0, 0.02]], { seg: 32, name: 'pumpBoss' });
  pumpBoss.position.set(0.062, -0.075, 0); rcG.add(pumpBoss);
  // stiffening ribs on the lower front of the cover
  const ribG = new P.GeoBuilder();
  for (let i = 0; i < 5; i++) {
    const y = -0.118 + i * 0.012, x0 = -0.11 + i * 0.006, x1 = 0.045 - i * 0.004;
    ribG.add(P.roundedBox(x1 - x0, 0.0035, 0.008, 0.0012).geometry, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, y, 0.027));
  }
  const ribs = new THREE.Mesh(ribG.build(), EC); ribs.name = 'ribs'; rcG.add(ribs);
  const rcBolts = P.samplePolygon(P.offsetPolygon(rcOutline.map(([x, y]) => new THREE.Vector2(x, y)), -0.0045), 13).map((p) => [p.x, p.y]);
  rcBolts.push([0.03 * Math.cos(0.4), -0.012 + 0.03 * Math.sin(0.4), 0.041], [0.03 * Math.cos(2.5), -0.012 + 0.03 * Math.sin(2.5), 0.041], [0.03 * Math.cos(4.6), -0.012 + 0.03 * Math.sin(4.6), 0.041]);
  rcG.add(boltHeads(rcBolts, 0.0065, 1, 0.006));
  if (c.decals?.caseLogo) {
    const lg = P.decalPlane(c.decals.caseLogo, 0.09, 0.024, { segW: 2, segH: 2 });
    lg.position.set(Mn.x + 0.002, Mn.y - 0.03, DZ + 0.0006); lg.rotation.z = 0.0; rcG.add(lg);
  }
  rcG.position.z = 0.075;
  add('clutch_cover', 'Right crankcase cover (clutch / oil filter)', 'engine', rcG, {
    parent: eng, ex: ex(E0, [0, 0, 0.5]), d: 0.25,
    desc: 'One-piece right crankcase cover (E-0600): the domed clutch housing with the cast HONDA script, the primary drive and oil-pump housing ahead of it, the 3-bolt oil-filter cap and the clutch-lifter boss. 13 flange bolts.',
    mat: 'Die-cast aluminium, satin silver', kg: 2.1, spec: 'Oil filter: paper cartridge 15410-MM9-505',
  });

  // ── left crankcase cover / generator (E__0900): big alternator dome with the timing and
  // crank-hole caps, starter-reduction gear cover above-behind it ──
  const lcG = new THREE.Group(); lcG.name = 'leftCover';
  const lcOutline = [[-0.09, 0.105], [-0.14, 0.07], [-0.15, 0.0], [-0.115, -0.07], [-0.04, -0.1], [0.05, -0.09], [0.098, -0.04], [0.1, 0.04], [0.06, 0.09], [0.0, 0.112]];
  lcG.add(P.caseCover({ outline: lcOutline.map(([x, y]) => new THREE.Vector2(x, y)), depth: 0.022, dome: 0.012, flange: 0.008, flangeT: 0.006, side: 'right', material: EC, boltCount: 0, bolts: [] }));
  const gdome = lathZ([[0, 0.058], [0.03, 0.058], [0.058, 0.054], [0.07, 0.047], [0.078, 0.036], [0.082, 0.02], [0.082, 0.004], [0.079, 0]], { name: 'generatorDome' });
  lcG.add(gdome);
  const capA = lathZ([[0, 0.066], [0.016, 0.066], [0.019, 0.062], [0.019, 0.056], [0, 0.056]], { seg: 24, name: 'crankHoleCap', material: M.blackCastAlu });
  const capB = lathZ([[0, 0.063], [0.011, 0.063], [0.013, 0.06], [0.013, 0.05], [0, 0.05]], { seg: 20, name: 'timingCap', material: M.blackCastAlu });
  capB.position.set(0.045, 0.035, -0.008);
  lcG.add(capA, capB);
  const gearBox = P.caseCover({ outline: P.roundedHull([[-0.098, 0.062, 0.03], [-0.048, 0.085, 0.022], [-0.12, 0.02, 0.02]]), depth: 0.03, dome: 0.01, side: 'right', material: EC, boltCount: 4 });
  lcG.add(gearBox);
  const lcBolts = P.samplePolygon(P.offsetPolygon(lcOutline.map(([x, y]) => new THREE.Vector2(x, y)), -0.0045), 11).map((p) => [p.x, p.y]);
  lcG.add(boltHeads(lcBolts, 0.0065, 1, 0.006));
  // built facing +Z, then mirrored to the left (logo added after the mirror so it reads correctly)
  const lcM = P.mirrorZ(lcG);
  if (c.decals?.caseLogo) {
    const lg = P.decalPlane(c.decals.caseLogo, 0.085, 0.022, { segW: 2, segH: 2 });
    lg.position.set(-0.012, -0.028, -0.0585); lg.rotation.set(0, Math.PI, -0.5); lcM.add(lg);
  }
  lcM.position.z = -0.075;
  add('stator_cover', 'Left crankcase cover (generator)', 'engine', lcM, {
    parent: eng, ex: ex(E0, [0, 0, -0.52]), d: 0.25,
    desc: 'Left cover (E-0900) over the alternator rotor and stator, with the crank-hole and timing-hole caps and the separate cover over the electric-starter reduction gears.',
    mat: 'Die-cast aluminium, satin silver', kg: 1.6,
  });
  // countershaft sprocket cover (black, two cooling/mud slots)
  const scOut = P.roundedHull([[Cs.x, Cs.y, 0.052], [Cs.x + 0.075, Cs.y + 0.005, 0.04], [Cs.x + 0.03, Cs.y - 0.04, 0.035]]);
  const sc = P.caseCover({ outline: scOut, depth: 0.03, dome: 0.014, side: 'left', material: M.blackCastAlu, boltCount: 3 });
  sc.position.z = -0.077;
  add('sprocket_cover', 'Countershaft sprocket cover', 'engine', sc, {
    parent: eng, ex: ex(E0, [-0.08, 0, -0.42]), d: 0.25,
    desc: 'Cover over the front sprocket and the clutch-lifter rod end; protects the rider’s boot from the chain.', mat: 'Cast aluminium, black', kg: 0.3,
  });

  // ═══ crankshaft ═══
  const crankNode = b.node('crank', eng, [0, 0, 0]);
  b.rig.crank = crankNode;
  const cs = P.crankshaft({ stroke: K.stroke, flywheelDia: 0.135, flywheelWidth: 0.022, pinDia: 0.034, mainDia: 0.036, gap: 0.026, leftLength: 0.1, rightLength: 0.1, camTeeth: 16, material: M.steel });
  cs.rotation.z = -tilt; // crank pin along the cylinder axis at TDC
  const primPrim = take(cs, 'primaryGear');
  const camSp = take(cs, 'camSprocket');
  const pin = take(cs, 'crankpin');
  add('crankshaft', 'Crankshaft & flywheels', 'engine', cs, {
    parent: crankNode, ex: E0, d: 0.55,
    desc: 'Pressed-up crankshaft with two full-circle flywheels — heavy for the NX’s lazy, tractable thump. Left end carries the alternator rotor, right end the primary, cam-chain and balancer drive.',
    mat: 'Forged steel / cast-iron flywheels', kg: 9.5, spec: `${K.stroke * 1000} mm stroke`,
  });
  pin.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt);
  add('crank_pin', 'Crank pin & big-end bearing', 'engine', pin, {
    parent: crankNode, ex: ex(E0, [0, 0, 0.1]), d: 0.6,
    desc: 'Pressed-in crank pin with the caged needle-roller big-end bearing.', mat: 'Case-hardened steel', kg: 0.45, spec: '34 mm pin',
  });
  camSp.position.set(0, 0, 0.063);
  add('cam_drive_sprocket', 'Cam-chain drive sprocket', 'engine', camSp, {
    parent: crankNode, ex: ex(E0, [0, 0, 0.2]), d: 0.6, desc: 'Crank sprocket driving the camshaft chain at half crank speed (16T → 32T).', mat: 'Steel', kg: 0.08, spec: '16 T',
  });
  const prim = P.gear({ teeth: pT1, module: primM, width: 0.014, bore: 0.03, hub: { dia: 0.042, length: 0.018 }, material: M.steel });
  prim.position.z = 0.075;
  add('primary_drive_gear', 'Primary drive gear', 'drivetrain', prim, {
    parent: crankNode, ex: ex(E0, [0, 0, 0.27]), d: 0.5,
    desc: 'Straight-cut primary drive gear on the right crank end, meshing with the 69-tooth gear on the clutch basket.', mat: 'Hardened steel', kg: 0.35,
    spec: `${pT1} T : ${pT2} T = ${(pT2 / pT1).toFixed(3)}:1`,
  });
  const balDrive = P.gear({ teeth: 36, module: 0.0025, width: 0.011, bore: 0.03, material: M.steel, holes: 6 });
  balDrive.position.z = 0.050;
  add('balancer_drive_gear', 'Balancer drive gear', 'engine', balDrive, {
    parent: crankNode, ex: ex(E0, [0, 0, 0.22]), d: 0.55, desc: 'Crank-mounted gear turning the balancer shaft at crank speed in the opposite direction.', mat: 'Steel', kg: 0.2, spec: '36 T',
  });
  // main bearings
  const mb = new THREE.Group(); mb.name = 'mainBearings';
  for (const z of [-0.046, 0.046]) { const r = cyl(0.036, 0.018, { rIn: 0.018, axis: 'z', material: M.stainless, seg: 32 }); r.position.z = z; mb.add(r); }
  add('main_bearings', 'Main bearings', 'engine', mb, {
    parent: eng, ex: ex(E0, [0, -0.08, 0]), d: 0.6, desc: 'Two deep-groove main ball bearings supporting the crankshaft in the case halves.', mat: 'Bearing steel', kg: 0.4,
  });

  // ═══ conrod & piston ═══
  const rodNode = b.node('conrod', eng, along(R).toArray());
  b.rig.conrod = rodNode;
  const rod = P.conrod({ length: L, bigEnd: 0.042, smallEnd: 0.022, bigWidth: 0.024, smallWidth: 0.02, material: M.steel });
  add('conrod', 'Connecting rod', 'engine', rod, {
    parent: rodNode, ex: ex(E0, axE(0.08)), d: 0.6,
    desc: 'One-piece forged I-beam connecting rod on a caged-needle big end (pressed-up crank).', mat: 'Forged chrome-moly steel', kg: 0.55, spec: `${(L * 1000).toFixed(0)} mm centres`,
  });
  const pisNode = b.node('piston', eng, along(R + L).toArray());
  pisNode.rotation.z = -tilt; // node rotation is never touched by pose()
  b.rig.piston = pisNode;
  const pis = P.piston({ bore: K.bore - 0.0004, compressionHeight: 0.030, crown: 'dome', domeHeight: 0.004, pinDia: 0.022, rings: 3 });
  const rings = take(pis, 'rings');
  const wpin = take(pis, 'wristPin');
  add('piston', 'Piston', 'engine', pis, {
    parent: pisNode, ex: ex(E0, axE(0.24)), d: 0.62,
    desc: 'Forged/cast aluminium piston with valve reliefs, 100 mm bore; compression 8.3:1 (low, for the tractable road tune).',
    mat: 'Aluminium-silicon alloy', kg: 0.48, spec: `${K.bore * 1000} mm bore, CR ${c.specs.engine.compression}:1`,
  });
  add('piston_rings', 'Piston rings (top, 2nd, oil)', 'engine', rings, {
    parent: pisNode, ex: ex(E0, axE(0.33)), d: 0.68, desc: 'Two compression rings and a three-piece oil-control ring.', mat: 'Nitrided cast iron / steel', kg: 0.04,
  });
  add('wrist_pin', 'Wrist (gudgeon) pin', 'engine', wpin, {
    parent: pisNode, ex: ex(E0, axE(0.24), [0, 0, 0.16]), d: 0.66, desc: 'Hollow hardened gudgeon pin locating the piston on the small end.', mat: 'Case-hardened steel', kg: 0.1, spec: '22 mm',
  });
  const clips = new THREE.Group(); clips.name = 'circlips';
  for (const s of [-1, 1]) {
    const cl = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0009, 6, 20, Math.PI * 1.8), M.darkSteel);
    cl.position.z = s * 0.046; clips.add(cl);
  }
  add('wrist_pin_circlips', 'Wrist-pin circlips', 'engine', clips, {
    parent: pisNode, ex: ex(E0, axE(0.24), [0, 0, 0.24]), d: 0.7, desc: 'Wire circlips retaining the gudgeon pin in the piston bosses — always replace.', mat: 'Spring steel', kg: 0.004,
  });

  // ═══ cylinder & head ═══
  const yBase = 0.115, cylH = 0.098, yDeck = yBase + cylH, yHead = yDeck + 0.0012;
  const cylG = P.finnedCylinder({ bore: K.bore, height: cylH, finCount: 9, finDepth: 0.03, finThickness: 0.004, shape: 'square', camChainTunnel: 'right', material: mat.fins, taper: 0.1 });
  cylG.position.copy(along(yBase)); cylG.rotation.z = -tilt;
  add('cylinder', 'Cylinder (finned barrel)', 'engine', cylG, {
    parent: eng, ex: ex(E0, axE(0.40)), d: 0.45,
    desc: 'Air-cooled aluminium barrel with deep square fins and a pressed-in cast-iron liner; the cam chain runs in the tunnel on the right.',
    mat: 'Cast aluminium, iron liner', kg: 4.1, spec: `${K.bore * 1000} × ${K.stroke * 1000} mm = ${c.specs.engine.displacement_cc} cc`,
  });
  const gasket = (r0, r1, t, name) => { const g = P.plate(P.roundedRectPoints(r1 * 2, r1 * 2, 0.012, 3), t, { material: M.gasket, bevel: 0, holes: [P.circlePoints(r0, 40)] }); g.rotation.x = -Math.PI / 2; const w = wrap(name, g); return w; };
  const bg = gasket(K.bore / 2 + 0.003, 0.07, 0.0006, 'baseGasket');
  bg.position.copy(along(yBase - 0.0004)); bg.rotation.z = -tilt;
  add('base_gasket', 'Cylinder base gasket', 'engine', bg, { parent: eng, ex: ex(E0, axE(0.33)), d: 0.5, desc: 'Paper/composite gasket between cylinder and crankcase.', mat: 'Composite', kg: 0.01 });
  const hg = gasket(K.bore / 2 + 0.001, 0.078, 0.0012, 'headGasket');
  hg.position.copy(along(yDeck + 0.0006)); hg.rotation.z = -tilt;
  add('head_gasket', 'Cylinder head gasket', 'engine', hg, { parent: eng, ex: ex(E0, axE(0.49)), d: 0.5, desc: 'Multi-layer steel head gasket sealing the combustion chamber.', mat: 'MLS steel', kg: 0.04 });

  // head frame: origin on the head gasket face, +Y up the cylinder axis
  const hf = b.node('nxHeadFrame', eng, along(yHead).toArray());
  hf.rotation.z = -tilt;
  const head = P.cylinderHead({ bore: K.bore, style: 'rfvc', exhaustPorts: 2, height: 0.11, finCount: 5, material: mat.fins, coverMaterial: mat.engine });
  const camCover = take(head, 'camCover');
  const headPorts = head.userData.ports;
  c.headPorts = headPorts; c.headFrame = hf;
  const hEx = ex(E0, axE(0.60));
  add('cylinder_head', 'Cylinder head (RFVC)', 'engine', head, {
    parent: hf, ex: hEx, d: 0.4,
    desc: 'Honda RFVC (Radial Four-Valve Combustion) head: four radially-arranged valves around a central plug in a near-hemispherical chamber, with two separate exhaust ports — hence the NX’s twin exhaust.',
    mat: 'Cast aluminium alloy', kg: 5.6, spec: '4 valves, 2 exhaust ports, SOHC',
  });
  add('cam_cover', 'Cam / rocker cover', 'engine', camCover, {
    parent: hf, ex: ex(E0, axE(0.98)), d: 0.3,
    desc: 'Domed cast cover over the camshaft and the four rocker arms; the spark plug sits in the middle of the RFVC head.',
    mat: 'Cast aluminium', kg: 0.9,
  });

  // ═══ valvetrain ═══
  const camY = 0.072;
  const ep = b.engineParams;
  // crank 0 = TDC COMPRESSION (firing; the EngineSim fires at 0 mod 720°): both valves shut there.
  // Overlap TDC is at 360°: IVO 10° BTDC (350°), IVC 40° ABDC (580°), EVO 40° BBDC (140°), EVC 10° ATDC (370°).
  ep.ivo = 350; ep.ivc = 580; ep.evo = 140; ep.evc = 370;
  const thIn = (ep.ivo + ep.ivc) / 2, thEx = (ep.evo + ep.evc) / 2;
  const camNode = b.node('cam', hf, [0, camY, 0]);
  b.rig.cams.push(camNode);
  const padAng = 17; // direction (deg from +Y) from the cam axis to each rocker slipper
  // lobe nose CCW angle (from +Y) at crank 0 so that it points at its rocker slipper at peak lift;
  // the cam turns by −θ/2. camshaft() takes clockwise degrees → pass the negative.
  const phiIn = padAng + thIn / 2, phiEx = -padAng + thEx / 2;
  const lobe = (z, phi, lift) => ({ z, angle: -phi, lift, width: 0.012 });
  const cam = P.camshaft({ lobes: [lobe(-0.046, phiIn, 0.0085), lobe(0.046, phiIn, 0.0085), lobe(-0.021, phiEx, 0.008), lobe(0.021, phiEx, 0.008)], baseCircle: 0.03, length: 0.14, journalDia: 0.024, sprocket: { teeth: 32, z: 0.063 }, material: M.steel });
  const camSprocket = take(cam, 'sprocket');
  add('camshaft', 'Camshaft', 'engine', cam, {
    parent: camNode, ex: ex(hEx, axE(0.17)), d: 0.7,
    desc: 'Single overhead camshaft with one intake and one exhaust lobe; each lobe works a pair of rocker arms (RFVC) and the auto-decompressor sits on the left end.',
    mat: 'Chilled cast iron', kg: 0.7, spec: `Lift ${c.specs.engine.valve_lift_in_mm}/${c.specs.engine.valve_lift_ex_mm} mm (in/ex)`,
  });
  add('cam_sprocket', 'Cam sprocket', 'engine', camSprocket, {
    parent: camNode, ex: ex(hEx, axE(0.17), [0, 0, 0.12]), d: 0.72, desc: 'Driven sprocket bolted to the camshaft flange.', mat: 'Steel', kg: 0.15, spec: '32 T',
  });
  const decomp = wrap('decompressor',
    P.plate(P.roundedHull([[0, 0, 0.007], [0.02, 0.006, 0.006]]), 0.004, { material: M.steel }),
    cyl(0.005, 0.01, { axis: 'z', material: M.chrome }));
  decomp.children[1].position.set(0.02, 0.006, 0.004);
  decomp.position.set(0, 0, -0.064);
  add('decompressor', 'Automatic decompressor', 'engine', decomp, {
    parent: camNode, ex: ex(hEx, axE(0.17), [0, 0, -0.14]), d: 0.74,
    desc: 'Centrifugal decompressor on the camshaft: at cranking speed a pin lifts an exhaust valve slightly to ease electric starting, then flicks out of the way above ~1000 rpm.',
    mat: 'Steel', kg: 0.03,
  });
  // cam chain loop (crank sprocket → cam sprocket) in engine space
  const camW = c.toLocal(c.toRoot(new THREE.Vector3(0, camY, 0), hf), eng);
  const rc1 = 0.00635 / (2 * Math.sin(Math.PI / 16)), rc2 = 0.00635 / (2 * Math.sin(Math.PI / 32));
  const loop = beltLoop(new THREE.Vector3(0, 0, 0), rc1 + 0.002, camW, rc2 + 0.002, 0.063, 18);
  const ccg = P.sweep(P.roundedRectPoints(0.006, 0.009, 0.0015, 2), loop, { spline: false, closedPath: true, up: [0, 0, 1], frame: 'up', material: M.chain, name: 'camChain' });
  add('cam_chain', 'Cam chain', 'engine', ccg, {
    parent: eng, ex: ex(E0, axE(0.35), [0, 0, 0.30]), d: 0.65, desc: 'Silent (Hy-Vo type) cam chain running up the right-side tunnel to the cam sprocket.', mat: 'Steel', kg: 0.25,
  });
  // tensioner blade (rear run) & guide (front run)
  const runDir = camW.clone().normalize(), runN = new THREE.Vector3(-runDir.y, runDir.x, 0);
  const guide = (sgn, name) => {
    const a = runN.clone().multiplyScalar(sgn * 0.03).add(runDir.clone().multiplyScalar(0.04));
    const bb = runN.clone().multiplyScalar(sgn * 0.045).add(runDir.clone().multiplyScalar(camW.length() - 0.03));
    const mid = a.clone().lerp(bb, 0.5).addScaledVector(runN, sgn * 0.006);
    a.z = bb.z = mid.z = 0.063;
    return P.rectTube([a, mid, bb], 0.01, 0.008, { smooth: true, material: M.blackPlastic, up: [0, 0, 1], name });
  };
  add('cam_chain_tensioner', 'Cam-chain tensioner blade', 'engine', guide(1, 'tensioner'), {
    parent: eng, ex: ex(E0, axE(0.35), [0, 0, 0.38]), d: 0.65, desc: 'Spring-loaded tensioner blade on the slack (rear) run of the cam chain, with automatic tensioner lifter.', mat: 'Nylon-faced steel', kg: 0.08,
  });
  add('cam_chain_guide', 'Cam-chain guide', 'engine', guide(-1, 'guide'), {
    parent: eng, ex: ex(E0, axE(0.35), [0, 0, 0.44]), d: 0.65, desc: 'Fixed guide on the tight (front) run of the cam chain.', mat: 'Nylon', kg: 0.05,
  });

  // valves: 2 intake (rear, −X), 2 exhaust (front, +X), radially splayed
  const vdefs = [
    { id: 'valve_intake_l', name: 'Intake valve, left', side: -1, type: 'in', x: -0.021, z: -0.022, tilt: 22, splay: 14, head: 0.036 },
    { id: 'valve_intake_r', name: 'Intake valve, right', side: 1, type: 'in', x: -0.021, z: 0.022, tilt: 22, splay: 14, head: 0.036 },
    { id: 'valve_exhaust_l', name: 'Exhaust valve, left', side: -1, type: 'ex', x: 0.023, z: -0.0145, tilt: 22, splay: 4, head: 0.031 },
    { id: 'valve_exhaust_r', name: 'Exhaust valve, right', side: 1, type: 'ex', x: 0.023, z: 0.0145, tilt: 22, splay: 4, head: 0.031 },
  ];
  c.valveSprings = []; c.rockers = [];
  const vLen = 0.098;
  for (const v of vdefs) {
    const sx = v.type === 'in' ? -1 : 1;
    const dir = new THREE.Vector3(sx * Math.sin(v.tilt * DEG), Math.cos(v.tilt * DEG), v.side * Math.sin(v.splay * DEG)).normalize();
    const vn = b.node(`nx_${v.id}`, hf, [v.x, 0.007, v.z]);
    vn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    (v.type === 'in' ? b.rig.intakeValves : b.rig.exhaustValves).push(vn);
    const vm = P.valve({ headDia: v.head, stemDia: 0.0055, length: vLen });
    const dirRoot = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt);
    const vEx = ex(hEx, axE(0.05), [dirRoot.x * 0.3, dirRoot.y * 0.3, dirRoot.z * 0.3 + v.side * 0.05]);
    add(v.id, v.name, 'engine', vm, {
      parent: vn, ex: vEx, d: 0.75,
      desc: v.type === 'in' ? 'Intake poppet valve; the RFVC layout tilts each valve radially so the chamber is almost hemispherical.' : 'Exhaust valve — each one feeds its own exhaust port and header pipe.',
      mat: v.type === 'in' ? 'Heat-resistant steel' : 'Austenitic (21-4N) steel', kg: 0.05, spec: `${(v.head * 1000).toFixed(0)} mm head, 5.5 mm stem`,
    });
    // spring set: seat on the head at 0.052 along the stem; retainer at the stem top
    const seatAt = 0.052, sLen = vLen - 0.009 - seatAt;
    const sn = b.node(`nx_${v.id}_springSeat`, hf, new THREE.Vector3(v.x, 0.007, v.z).addScaledVector(dir, seatAt).toArray());
    sn.quaternion.copy(vn.quaternion);
    const vs = P.valveSpring({ od: v.type === 'in' ? 0.031 : 0.029, wire: 0.0032, coils: 5.5, length: sLen });
    add(`${v.id}_spring`, `${v.name} spring set`, 'engine', vs, {
      parent: sn, ex: ex(vEx, [dirRoot.x * 0.1, dirRoot.y * 0.1, dirRoot.z * 0.1]), d: 0.78,
      desc: 'Dual (inner + outer) valve springs with steel retainer and split collets.', mat: 'Silicon-chrome spring steel', kg: 0.06,
    });
    c.valveSprings.push({ set: vs, len: sLen, node: vn, type: v.type });
    // rocker arm: pivot above, between cam and the valve tip
    const tip = new THREE.Vector3(v.x, 0.007, v.z).addScaledVector(dir, vLen + 0.002);
    const rk = P.rockerArm({ length: 0.05, fork: false, width: 0.011, material: M.steel });
    if (sx < 0) rk.rotation.y = Math.PI; // intake rockers point rearward
    const piv = new THREE.Vector3(tip.x - sx * 0.029, tip.y + 0.015, tip.z);
    const rn = b.node(`nx_${v.id}_rocker`, hf, piv.toArray());
    add(`rocker_arm_${v.type}_${v.side < 0 ? 'l' : 'r'}`, `Rocker arm, ${v.type === 'in' ? 'intake' : 'exhaust'} ${v.side < 0 ? 'left' : 'right'}`, 'engine', rk, {
      parent: rn, ex: ex(hEx, axE(0.27), [sx * 0.06, 0, v.side * 0.05]), d: 0.74,
      desc: v.type === 'in' ? 'Intake rocker: slipper on the cam lobe, screw-and-locknut adjuster on the valve tip.' : 'Exhaust rocker; on the RFVC head the exhaust side uses sub-rockers so both radially-tilted valves can be worked from one cam.',
      mat: 'Forged steel, chilled slipper', kg: 0.05, spec: 'Clearance 0.10 mm in / 0.12 mm ex (cold)',
    });
    c.rockers.push({ node: rn, type: v.type, sx });
  }
  // rocker shafts
  const rs = new THREE.Group(); rs.name = 'rockerShafts';
  for (const r of c.rockers) { const s = cyl(0.0042, 0.024, { axis: 'z', material: M.chrome }); s.position.copy(r.node.position); rs.add(s); }
  add('rocker_shafts', 'Rocker shafts', 'engine', rs, {
    parent: hf, ex: ex(hEx, axE(0.30)), d: 0.74, desc: 'Hardened pivot shafts for the four rocker arms, pressed into the cam holder.', mat: 'Hardened steel', kg: 0.06,
  });
  // spark plug
  const sp = P.sparkPlug({ reach: 0.019, hex: 0.016, cap: true });
  const plugCap = take(sp, 'plugCap');
  P.placeOnAxis(sp, headPorts.sparkPlug.pos, headPorts.sparkPlug.pos.clone().add(headPorts.sparkPlug.dir));
  sp.position.copy(headPorts.sparkPlug.pos).addScaledVector(headPorts.sparkPlug.dir, 0.006);
  add('spark_plug', 'Spark plug', 'electrical', sp, {
    parent: hf, ex: ex(hEx, axE(0.55)), d: 0.6, desc: 'Central spark plug of the RFVC chamber.', mat: 'Steel shell, alumina insulator', kg: 0.05, spec: 'NGK DPR8EA-9, gap 0.8–0.9 mm',
  });
  P.placeOnAxis(plugCap, sp.position, sp.position.clone().add(headPorts.sparkPlug.dir));
  plugCap.position.copy(sp.position);
  add('spark_plug_cap', 'Spark plug cap & HT lead', 'electrical', plugCap, {
    parent: hf, ex: ex(hEx, axE(0.66)), d: 0.55, desc: 'Resistor plug cap on the HT lead from the ignition coil under the tank.', mat: 'Silicone rubber', kg: 0.05,
  });

  // ═══ balancer ═══
  const balNode = b.node('nx_balancer', eng, Bal.toArray());
  c.balancerNode = balNode;
  const bal = P.balancerShaft({ length: 0.13, dia: 0.02, weightRadius: 0.022, weightWidth: 0.03, gearTeeth: 36, module: 0.0025, material: M.steel });
  // its gear sits at z = length/2 − 0.012 → line it up with the crank gear (z 0.050)
  bal.position.z = 0.050 - (0.13 / 2 - 0.012);
  add('balancer_shaft', 'Balancer shaft', 'engine', bal, {
    parent: balNode, ex: ex(E0, [0.22, -0.06, 0.05]), d: 0.6,
    desc: 'Gear-driven primary balancer turning at crank speed in the opposite direction to cancel most of the big single’s primary shake.',
    mat: 'Steel / cast-iron weight', kg: 1.1, spec: '1:1, 36 T',
  });

  // ═══ clutch & primary (drivetrain) ═══
  const clNode = b.node('nx_clutch', eng, [Mn.x, Mn.y, 0]);
  c.clutchNode = clNode;
  const basket = P.clutchBasket({ od: 0.134, depth: 0.05, slots: 8, gearTeeth: pT2, module: primM, material: mat.engine });
  basket.position.z = 0.082;
  const bgear = take(basket, 'primaryGear');
  add('clutch_basket', 'Clutch basket (outer)', 'drivetrain', basket, {
    parent: clNode, ex: ex(E0, [0, 0.03, 0.30]), d: 0.5, desc: 'Clutch outer with eight finger slots for the friction-plate tabs, cush-drive dampers to the primary driven gear.', mat: 'Cast aluminium', kg: 0.9,
  });
  bgear.position.z += 0.082;
  add('primary_driven_gear', 'Primary driven gear', 'drivetrain', bgear, {
    parent: clNode, ex: ex(E0, [0, 0.03, 0.26]), d: 0.5, desc: 'Large primary gear riveted to the clutch basket through rubber cush dampers.', mat: 'Steel', kg: 0.6, spec: `${pT2} T`,
  });
  const pack = P.clutchPack({ plates: 7, od: 0.114, id: 0.084, tabs: 8, springs: 5 });
  pack.position.z = 0.089;
  const fr = take(pack, 'friction'), frc = take(pack, 'frictionCores');
  const stl = take(pack, 'steels'), pp = take(pack, 'pressurePlate');
  const spr = take(pack, 'springs'), sbo = take(pack, 'springBolts');
  const fGrp = wrap('frictionPlates', fr, frc); fGrp.position.z = 0.089;
  add('clutch_friction_plates', 'Clutch friction plates (×7)', 'drivetrain', fGrp, {
    parent: clNode, ex: ex(E0, [0, 0.03, 0.36]), d: 0.55, desc: 'Cork/resin-faced friction plates keyed to the basket.', mat: 'Aluminium core, paper-based friction', kg: 0.6, spec: '7 plates, 2.9 mm (service limit 2.6)',
  });
  const sGrp = wrap('steelPlates', stl); sGrp.position.z = 0.089;
  add('clutch_steel_plates', 'Clutch steel plates (×6)', 'drivetrain', sGrp, {
    parent: clNode, ex: ex(E0, [0, 0.03, 0.40]), d: 0.55, desc: 'Plain steel plates splined to the clutch centre.', mat: 'Steel', kg: 0.5,
  });
  const ppGrp = wrap('pressurePlate', pp); ppGrp.position.z = 0.089;
  add('clutch_pressure_plate', 'Clutch pressure plate', 'drivetrain', ppGrp, {
    parent: clNode, ex: ex(E0, [0, 0.03, 0.45]), d: 0.55, desc: 'Pressure plate lifted by the cable-operated lifter rod to free the clutch.', mat: 'Cast aluminium', kg: 0.3,
  });
  const csGrp = wrap('clutchSprings', spr, sbo); csGrp.position.z = 0.089;
  add('clutch_springs', 'Clutch springs & bolts', 'drivetrain', csGrp, {
    parent: clNode, ex: ex(E0, [0, 0.03, 0.49]), d: 0.55, desc: 'Five coil springs clamping the plate stack.', mat: 'Spring steel', kg: 0.1, spec: 'Free length 43 mm',
  });
  const hub = P.lathe([[0.012, 0], [0.037, 0], [0.04, 0.003], [0.04, 0.034], [0.03, 0.036], [0.012, 0.036]], { axis: 'z', material: mat.engine, segments: 40, closed: true, name: 'clutchHub' });
  hub.position.z = 0.09;
  add('clutch_centre', 'Clutch centre (inner hub)', 'drivetrain', hub, {
    parent: clNode, ex: ex(E0, [0, 0.03, 0.33]), d: 0.55, desc: 'Splined inner hub on the mainshaft carrying the steel plates.', mat: 'Cast aluminium', kg: 0.4,
  });

  // ═══ gearbox ═══
  const pairs = [[21, 55], [27, 49], [34, 42], [38, 38], [42, 34]]; // 1st…5th (main : counter)
  const gz = [-0.05, -0.032, -0.014, 0.004, 0.022];
  const msNode = b.node('nx_mainshaft', eng, [Mn.x, Mn.y, 0.03]);
  const csNode = b.node('nx_countershaft', eng, [Cs.x, Cs.y, -0.02]);
  c.mainshaftNode = msNode; c.countershaftNode = csNode;
  const ms = P.gearShaft({ length: 0.2, dia: 0.022, module: gm, gears: pairs.map(([m], i) => ({ z: gz[i] - 0.03, teeth: m, dogs: i === 2 ? 4 : 0 })) });
  add('gearbox_mainshaft', 'Gearbox mainshaft & gears', 'drivetrain', ms, {
    parent: msNode, ex: ex(E0, [-0.06, 0.2, 0.0]), d: 0.6,
    desc: 'Input shaft driven by the clutch; carries the five driving gears (sliding 3rd gear with engagement dogs).',
    mat: 'Case-hardened Ni-Cr-Mo steel', kg: 1.6, spec: `5-speed: ${c.specs.transmission.ratios.map((r) => r.toFixed(2)).join(' / ')}`,
  });
  const csh = P.gearShaft({ length: 0.17, dia: 0.022, module: gm, gears: pairs.map(([, cn], i) => ({ z: gz[i] + 0.02, teeth: cn, dogs: i === 1 || i === 3 ? 4 : 0 })) });
  add('gearbox_countershaft', 'Gearbox countershaft & gears', 'drivetrain', csh, {
    parent: csNode, ex: ex(E0, [-0.16, -0.12, 0.0]), d: 0.6, desc: 'Output shaft with the five driven gears; its left end carries the 15-tooth front sprocket.', mat: 'Case-hardened steel', kg: 1.8,
  });
  // shift drum & forks
  const drumP = new THREE.Vector3(-0.148, 0.086, 0);
  const drum = wrap('shiftDrum', cyl(0.017, 0.12, { axis: 'z', material: M.steel, seg: 28 }), cyl(0.006, 0.15, { axis: 'z', material: M.steel }));
  for (const z of [-0.04, 0, 0.04]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0022, 6, 28), M.darkSteel); t.position.z = z; drum.add(t); }
  drum.position.copy(drumP);
  add('shift_drum', 'Shift drum', 'drivetrain', drum, {
    parent: eng, ex: ex(E0, [-0.3, 0.1, 0]), d: 0.65, desc: 'Grooved selector drum: its tracks move the three shift forks; neutral switch and stopper arm on the ends.', mat: 'Steel', kg: 0.35, spec: '1-N-2-3-4-5',
  });
  const forks = new THREE.Group(); forks.name = 'shiftForks';
  const fk = (to, z, r) => {
    const d = to.clone().sub(drumP);
    const len = d.length();
    const pl = P.plate([[0, -0.006], [len - r - 0.004, -0.006], [len - r - 0.004, 0.006], [0, 0.006]], 0.005, { material: M.brass, bevel: 0.001 });
    pl.position.set(drumP.x, drumP.y, z); pl.rotation.z = Math.atan2(d.y, d.x);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(r, 0.003, 6, 20, Math.PI), M.brass);
    arc.position.set(to.x, to.y, z); arc.rotation.z = Math.atan2(d.y, d.x) + Math.PI / 2;
    forks.add(pl, arc);
  };
  fk(Mn, -0.014, 0.028); fk(Cs, -0.04, 0.03); fk(Cs, 0.012, 0.03);
  add('shift_forks', 'Shift forks (×3)', 'drivetrain', forks, {
    parent: eng, ex: ex(E0, [-0.24, 0.05, 0.12]), d: 0.65, desc: 'One mainshaft and two countershaft forks sliding the dog gears.', mat: 'Bronze-coated steel', kg: 0.15,
  });
  const ssh = wrap('shiftShaft', cyl(0.007, 0.2, { axis: 'z', material: M.steel }));
  ssh.position.set(-0.11, 0.035, -0.04);
  add('shift_shaft', 'Gearshift spindle & selector arm', 'drivetrain', ssh, {
    parent: eng, ex: ex(E0, [-0.2, -0.04, -0.2]), d: 0.6, desc: 'Spindle from the left-foot gear lever through the case to the drum ratchet.', mat: 'Steel', kg: 0.15,
  });
  // countershaft sprocket
  const fsN = b.node('nx_frontSprocket', eng, [Cs.x, Cs.y, K.chainZ]);
  c.frontSprocketNode = fsN;
  const fs = P.sprocket({ teeth: K.frontTeeth, material: M.darkSteel });
  add('front_sprocket', 'Front (countershaft) sprocket', 'drivetrain', fs, {
    parent: fsN, ex: ex(E0, [0, 0, -0.3]), d: 0.45, desc: 'Countershaft sprocket held by a lock plate.', mat: 'Hardened steel', kg: 0.25, spec: `${K.frontTeeth} T, 520 pitch`,
  });

  // ═══ starter system ═══
  const st = P.starterMotor({ dia: 0.05, length: 0.11 });
  st.rotation.y = Math.PI; // pinion toward −Z (left gear train)
  st.position.set(-0.098, 0.158, -0.01);
  add('starter_motor', 'Starter motor', 'electrical', st, {
    parent: eng, ex: ex(E0, [-0.18, 0.28, -0.2]), d: 0.35, desc: 'Electric starter on top of the crankcase behind the cylinder; drives the crank through reduction gears and a one-way roller starter clutch.',
    mat: 'Steel can, alu end caps', kg: 1.9, spec: '12 V, ≈0.6 kW',
  });
  const idler = P.gear({ teeth: 26, module: 0.0015, width: 0.01, bore: 0.01, material: M.steel, hub: { dia: 0.018, length: 0.02 } });
  idler.position.set(-0.058, 0.098, -0.086);
  add('starter_idle_gear', 'Starter reduction gear', 'drivetrain', idler, {
    parent: eng, ex: ex(E0, [-0.1, 0.12, -0.3]), d: 0.6, desc: 'Compound reduction/idle gear between starter pinion and starter-clutch gear.', mat: 'Steel', kg: 0.12,
  });
  const scl = wrap('starterClutch', P.gear({ teeth: 52, module: 0.0015, width: 0.01, bore: 0.03, material: M.steel }), cyl(0.04, 0.016, { axis: 'z', rIn: 0.02, material: M.darkSteel }));
  scl.children[1].position.z = -0.012;
  scl.position.z = -0.084;
  add('starter_clutch', 'Starter clutch (one-way)', 'drivetrain', scl, {
    parent: crankNode, ex: ex(E0, [0, 0, -0.27]), d: 0.6, desc: 'Sprag/roller one-way clutch behind the rotor that lets the starter turn the crank but freewheels once the engine fires.', mat: 'Steel', kg: 0.5,
  });

  // ═══ alternator ═══
  const rotor = P.flywheelRotor({ od: 0.12, depth: 0.038, magnets: 6, material: M.darkSteel });
  rotor.position.z = -0.12;
  add('alternator_rotor', 'Alternator rotor (flywheel)', 'electrical', rotor, {
    parent: crankNode, ex: ex(E0, [0, 0, -0.36]), d: 0.5, desc: 'Permanent-magnet rotor on the crank taper; its mass adds to the flywheel effect.', mat: 'Steel bell, ferrite magnets', kg: 1.6,
  });
  const stator = P.stator({ od: 0.1, id: 0.04, poles: 12, width: 0.02 });
  stator.position.z = -0.1;
  add('stator', 'Alternator stator & pulser coil', 'electrical', stator, {
    parent: eng, ex: ex(E0, [0, 0, -0.44]), d: 0.45, desc: 'Twelve-pole charging stator bolted inside the left cover, with the ignition pulse generator.', mat: 'Laminated iron, copper windings', kg: 0.8, spec: `${c.specs.electrical.generator_w} W`,
  });

  // ═══ lubrication (cooling group) ═══
  const op = P.oilPump({ dia: 0.042, depth: 0.02 });
  op.position.set(0.02, -0.088, 0.088);
  add('oil_pump', 'Oil pump (trochoid, feed & scavenge)', 'cooling', op, {
    parent: eng, ex: ex(E0, [0.06, -0.14, 0.42]), d: 0.55, desc: 'Double trochoid pump: one rotor set scavenges the crankcase back to the frame tank, the other feeds pressure oil to crank and head (dry sump).',
    mat: 'Cast aluminium housing, sintered rotors', kg: 0.35,
  });
  const of = wrap('oilFilter', P.lathe([[0, 0], [0.033, 0], [0.034, 0.004], [0.034, 0.02], [0.028, 0.026], [0, 0.026]], { axis: 'z', material: mat.engine, segments: 36, name: 'filterCap' }));
  of.position.set(0.075, -0.045, 0.142);
  add('oil_filter_cover', 'Oil filter & cover', 'cooling', of, {
    parent: eng, ex: ex(E0, [0.1, -0.05, 0.62]), d: 0.35, desc: 'Paper cartridge filter behind a round cover on the clutch cover.', mat: 'Paper element, alu cover', kg: 0.12, spec: 'Replace every 12,000 km',
  });
  const strainer = wrap('oilStrainer', P.plate(P.roundedRectPoints(0.07, 0.03, 0.006, 2), 0.004, { material: M.steel, holes: Array.from({ length: 10 }, (_, i) => ({ x: -0.03 + i * 0.0066, y: 0, r: 0.002 })) }));
  strainer.position.set(-0.03, -0.112, 0.0); strainer.rotation.x = Math.PI / 2;
  add('oil_strainer', 'Oil strainer screen', 'cooling', strainer, {
    parent: eng, ex: ex(E0, [0, -0.24, 0]), d: 0.6, desc: 'Gauze strainer on the scavenge pickup in the crankcase sump.', mat: 'Stainless mesh', kg: 0.02,
  });

  // ═══ intake manifold / insulator ═══
  const ip = headPorts.intake[0];
  const ipn = ip.pos.clone().addScaledVector(ip.dir, 0.03);
  const ins = P.intakeBoot(ip.pos, ipn, { r: 0.022, ribs: 1, clamps: true });
  add('intake_insulator', 'Carburettor insulator (intake manifold)', 'fuel', ins, {
    parent: hf, ex: ex(hEx, [-0.16, 0.06, 0]), d: 0.4, desc: 'Rubber-bonded insulator joining the Keihin CV carburettor to the head and keeping engine heat out of the float bowl.', mat: 'Nitrile rubber, alu flange', kg: 0.15,
  });
  c.intakeEnd = { pos: c.toRoot(ipn, hf), dir: ip.dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt) };

  // engine params for pose()
  ep.crankCenter = new THREE.Vector3(0, 0, 0);
  ep.cylinderAxis = ax.clone();
  ep.stroke = K.stroke; ep.rodLength = L;
  ep.valveLiftIn = c.specs.engine.valve_lift_in_mm / 1000;
  ep.valveLiftEx = c.specs.engine.valve_lift_ex_mm / 1000;
}
