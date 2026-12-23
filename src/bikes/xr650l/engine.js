// Honda XR650L — engine unit: RD03E 644 cc air-cooled SOHC RFVC single (100 × 82 mm), dry sump, 5-speed,
// gear-driven balancer, electric start. Everything here lives in the `engine` rig group (crank centre = origin,
// engine axes = bike axes, cylinder tilted forward by K.tilt). Gearbox / clutch / primary drive are 'drivetrain'.
import * as THREE from 'three';
import {
  crankcaseHalf, caseCover, finnedCylinder, cylinderHead, piston, pistonRing, wristPin, conrod, crankshaft,
  camshaft, valve, valveSpring, rockerArm, sparkPlug, balancerShaft, oilPump, stator, flywheelRotor, starterMotor,
  gear, clutchBasket, clutchPack, sprocket, chain, plate, lathe, roundedBox, roundedHull, circlePoints, mirrorZ,
  plateGeometry, latheGeometry, GeoBuilder, bolt, filletPolygon,
} from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, G, at, take, merged, mesh, wrap, DEG, blockLetters } from './util.js';

export function buildEngine(K) {
  const { model, part } = K;
  const tilt = K.tilt;
  const ax = V(Math.sin(tilt), Math.cos(tilt), 0); // crank → cylinder
  const nx = V(Math.cos(tilt), -Math.sin(tilt), 0); // forward, perpendicular to the cylinder axis
  const cylP = (d, f = 0, z = 0) => ax.clone().multiplyScalar(d).addScaledVector(nx, f).setZ(z);
  const bore = K.bore, stroke = K.stroke, rod = K.rod, R = stroke / 2;

  const engine = model.rig.engine = model.node('engine', model.root, K.crank.toArray());
  const caseMat = M.castAlu;
  const darkCase = M.blackCastAlu;

  // explode helpers: whole unit slides out to the right (+Z) then spreads along cylinder / crank axes
  const E = [0, 0, 0.78];
  const ea = (d, extra = [0, 0, 0]) => [E[0] + ax.x * d + extra[0], E[1] + ax.y * d + extra[1], E[2] + extra[2]];
  const ez = (z, extra = [0, 0, 0]) => [E[0] + extra[0], E[1] + extra[1], E[2] + z + extra[2]];

  // ═══ CRANKCASES & COVERS ═══════════════════════════════════════════════════
  // long, low RD03E cases: balancer in front of the crank, clutch above-behind it, gearbox & shift drum at the rear
  const caseOutline = [[0.158, 0.03], [0.12, 0.084], [-0.05, 0.122], [-0.105, 0.11], [-0.16, 0.08], [-0.188, 0.02], [-0.185, -0.05], [-0.158, -0.097], [-0.1, -0.12], [0.05, -0.13], [0.116, -0.131], [0.158, -0.078]];
  const caseR = crankcaseHalf({ outline: caseOutline, depth: 0.068, side: 'right', rimRadius: 0.012, material: caseMat, boltCount: 12, smoothOutline: 0.025 });
  part('crankcase_right', 'Crankcase — right half', 'engine', merged(caseR), { parent: engine, ex: ez(0.2, [0, -0.04, 0]), d: 0.25, mat: 'Pressure-die-cast aluminium alloy', kg: 6.8, desc: 'Right half of the vertically split crankcases: carries the right main bearing, gearbox bearings, oil-pump and clutch side. Dry-sump: the oil is pumped out to the frame tank.', spec: 'Vertically split, 12 × M6 flange bolts' });
  const caseL = crankcaseHalf({ outline: caseOutline, depth: 0.072, side: 'left', rimRadius: 0.012, material: caseMat, boltCount: 12, smoothOutline: 0.025, bosses: [{ x: -0.135, y: -0.04, r: 0.03, h: 0.004 }] });
  part('crankcase_left', 'Crankcase — left half', 'engine', merged(caseL), { parent: engine, ex: ez(-0.2, [0, -0.04, 0]), d: 0.25, mat: 'Pressure-die-cast aluminium alloy', kg: 7.2, desc: 'Left case half: left main bearing, countershaft output seal, starter-drive and alternator side; holds the balancer and shift-drum bearings.', spec: 'Countershaft output on the left' });

  // clutch cover (right) — a fairly flat cover carrying the big round clutch dome (rear) and the oil-filter
  // cap (front), as on the RD03E: the dome is the most recognisable casting on the bike's right side
  const ccOutline = roundedHull([[-0.095, 0.047, 0.085], [0.0, 0.0, 0.066], [0.07, 0.008, 0.05], [0.052, -0.066, 0.042], [-0.075, -0.066, 0.046]], null, 14);
  const ccDepth = 0.046, ofX = 0.072, ofY = 0.014;
  const cc = caseCover({ outline: ccOutline, depth: ccDepth, dome: 0.014, side: 'right', material: caseMat, boltCount: 12 });
  cc.position.z = 0.068;
  const ccg = G('clutchCover', cc);
  // drawn as far forward as the clutch inside allows; the 2024 photo reads about 2 cm further (estimate)
  const domeC = [-0.078, 0.034], domeR = 0.079, domeZ = 0.068 + ccDepth - 0.002;
  // flat disc with an 8 mm rounded, polished rim, tight on the case (1993 and 2024 photos)
  const rim = Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI / 2; return [domeR - 0.008 + 0.008 * Math.cos(a), 0.03 + 0.008 * Math.sin(a)]; });
  const dome = lathe([[0, 0], [domeR, 0], ...rim, [domeR - 0.0095, 0.0374], [0, 0.0374]], { axis: 'z', material: M.aluminum, segments: 64 });
  dome.position.set(domeC[0], domeC[1], domeZ);
  ccg.add(dome);
  const face = lathe([[domeR - 0.0095, 0.0372], [domeR - 0.0095, 0.0376], [0, 0.0378]], { axis: 'z', material: caseMat, segments: 64 });
  face.position.set(domeC[0], domeC[1], domeZ);
  ccg.add(face);
  // raised HONDA on the face, as on every Honda photo of this cover
  const lettering = blockLetters('HONDA', 0.0145, powder('#5f6265', { roughness: 0.5 }), { depth: 0.0026 });
  lettering.position.set(domeC[0], domeC[1] + 0.004, domeZ + 0.0378);
  ccg.add(lettering);
  // cast ribs low on the cover, a raised web round the filter cap and two round plugs behind the dome (1993 photo, estimate)
  const topZ = 0.068 + ccDepth, cast = new GeoBuilder();
  for (let i = 0; i < 6; i++) cast.add(new THREE.BoxGeometry(0.082 - i * 0.004, 0.0028, 0.005), new THREE.Matrix4().makeTranslation(0.012 - i * 0.002, -0.052 - i * 0.0075, topZ + 0.0005));
  const web = Array.from({ length: 15 }, (_, i) => { const a = 0.95 - (i / 14) * 2.15; return [ofX + 0.042 * Math.cos(a), ofY + 0.042 * Math.sin(a)]; });
  for (let i = 1; i < web.length; i++) { const [x0, y0] = web[i - 1], [x1, y1] = web[i]; cast.add(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + 0.001, 0.004, 0.006), new THREE.Matrix4().makeRotationZ(Math.atan2(y1 - y0, x1 - x0)).setPosition((x0 + x1) / 2, (y0 + y1) / 2, topZ - 0.001)); }
  for (const [x, y, r] of [[-0.128, -0.038, 0.011], [-0.108, -0.066, 0.014]]) cast.add(latheGeometry([[0, 0], [r, 0], [r, 0.004], [r - 0.002, 0.006], [r - 0.004, 0.0045], [0, 0.0045]], { segments: 24, axis: 'z' }), new THREE.Matrix4().makeTranslation(x, y, topZ - 0.002));
  ccg.add(mesh(cast.build(), caseMat, 'castRibs'));
  // clutch-lifter boss at the rear-top of the cover
  const lift = lathe([[0, 0], [0.016, 0], [0.016, 0.008], [0.012, 0.012], [0, 0.012]], { axis: 'z', material: caseMat, segments: 24 });
  lift.position.set(-0.16, 0.098, 0.068 + 0.02);
  ccg.add(lift);
  part('clutch_cover', 'Clutch / right crankcase cover', 'engine', merged(ccg), { parent: engine, ex: ez(0.6, [0, -0.04, 0]), d: 0.2, mat: 'Die-cast aluminium', kg: 2.3, desc: 'Right side cover enclosing the clutch, primary drive and oil filter chamber: big round clutch dome with a machined face, the clutch lifter arm in its rear boss.', spec: 'Gasketed, 12 bolts' });

  const ofc = caseCover({ outline: circlePoints(0.036, 40, ofX, ofY), depth: 0.014, dome: 0.006, side: 'right', material: caseMat, bolts: [[ofX + 0.028, ofY], [ofX - 0.014, ofY + 0.024], [ofX - 0.014, ofY - 0.024]] });
  ofc.position.z = 0.068 + ccDepth - 0.006;
  part('oil_filter_cover', 'Oil filter cover', 'cooling', merged(ofc), { parent: engine, ex: ez(0.74, [0.04, -0.06, 0]), d: 0.25, mat: 'Die-cast aluminium', kg: 0.15, desc: 'Three-bolt cover over the paper oil-filter element in the right crankcase cover.', spec: '3 × M6' });
  const filt = G('oilFilter',
    mesh(latheGeometry([[0.012, -0.022], [0.03, -0.022], [0.03, 0.022], [0.012, 0.022], [0.012, -0.022]], { segments: 32, axis: 'z', closed: true }), powder('#e8e2c8', { roughness: 0.9 }), 'element'),
    mesh(latheGeometry([[0.012, 0.022], [0.031, 0.022], [0.031, 0.025], [0.012, 0.025], [0.012, 0.022]], { segments: 32, axis: 'z', closed: true }), M.darkSteel, 'cap'));
  filt.position.set(ofX, ofY, 0.09);
  part('oil_filter', 'Oil filter element', 'cooling', merged(filt), { parent: engine, ex: ez(0.68, [0.04, -0.06, 0]), d: 0.3, mat: 'Pleated paper element, steel end caps', kg: 0.08, desc: 'Full-flow paper cartridge filter on the pressure side of the dry-sump system.', spec: 'Honda 15412-MM9-003' });

  // alternator / magneto cover (left) — black
  const acOutline = roundedHull([[0, 0, 0.08], [-0.07, 0.055, 0.042]], null, 14);
  const ac = caseCover({ outline: acOutline, depth: 0.065, dome: 0.03, side: 'left', material: darkCase, boltCount: 9 });
  ac.position.z = -0.072;
  const acg = G('altCover', ac);
  const plug2 = lathe([[0, 0], [0.016, 0], [0.016, 0.006], [0.011, 0.009], [0, 0.009]], { axis: 'z', material: caseMat, segments: 24 });
  plug2.rotation.y = Math.PI; plug2.position.set(0, 0, -0.072 - 0.065);
  acg.add(plug2);
  part('alternator_cover', 'Alternator (left crankcase) cover', 'engine', merged(acg), { parent: engine, ex: ez(-0.52, [0, -0.04, 0]), d: 0.2, mat: 'Die-cast aluminium, black finish', kg: 1.6, desc: 'Left cover carrying the alternator stator; the round plug gives access to the crank nut / timing mark.', spec: 'Timing & crank-hole caps' });

  // countershaft sprocket cover
  const scOutline = roundedHull([[-0.1222, -0.0096, 0.052], [-0.092, -0.06, 0.028], [-0.095, 0.03, 0.025]], null, 10);
  const sc = caseCover({ outline: scOutline, depth: 0.04, dome: 0.014, side: 'left', material: darkCase, boltCount: 3 });
  sc.position.z = -0.072;
  part('sprocket_cover', 'Countershaft sprocket cover', 'drivetrain', merged(sc), { parent: engine, ex: [0, -0.05, -0.42], d: 0.15, mat: 'Aluminium, black', kg: 0.35, desc: 'Guard over the drive sprocket; also routes the clutch cable on the real bike.', spec: '3 bolts' });

  // gaskets
  const baseGasket = plate(roundedRectPoints2(0.152, 0.152, 0.018), 0.0008, { holes: [circlePoints(0.051, 40)], material: M.gasket, bevel: 0 });
  baseGasket.rotation.set(-Math.PI / 2, 0, 0);
  const bgw = G('baseGasketW', baseGasket); bgw.position.copy(cylP(0.1046)); bgw.rotation.z = -tilt;
  part('base_gasket', 'Cylinder base gasket', 'engine', bgw, { parent: engine, ex: ea(0.255), d: 0.4, mat: 'Composite / metal-core gasket', kg: 0.02, desc: 'Seals the cylinder to the crankcase mouth around the liner spigot and oil passages.', spec: '0.6 mm' });

  // ═══ CYLINDER & HEAD ═══════════════════════════════════════════════════════
  const cyl = finnedCylinder({ bore, height: 0.108, finCount: 10, finDepth: 0.034, finThickness: 0.0042, shape: 'square', taper: 0.1, camChainTunnel: 'right', material: caseMat });
  const cylW = G('cylinderW', cyl);
  cylW.position.copy(cylP(0.105)); cylW.rotation.z = -tilt;
  part('cylinder', 'Cylinder (finned barrel)', 'engine', merged(cylW), { parent: engine, ex: ea(0.292), d: 0.38, mat: 'Aluminium alloy with cast-iron liner', kg: 4.1, desc: 'Air-cooled barrel with deep horizontal fins and a pressed-in iron liner; the cam-chain tunnel runs up its right side.', spec: `${(bore * 1000).toFixed(0)} mm bore, 10 fins` });

  const hgW = G('hgW', at(plate(roundedRectPoints2(0.15, 0.15, 0.02), 0.0012, { holes: [circlePoints(0.0505, 40)], material: M.steel, bevel: 0 }), 0, 0, 0, -Math.PI / 2));
  hgW.position.copy(cylP(0.2136)); hgW.rotation.z = -tilt;
  part('head_gasket', 'Cylinder head gasket', 'engine', hgW, { parent: engine, ex: ea(0.318), d: 0.42, mat: 'Multi-layer steel', kg: 0.05, desc: 'MLS gasket sealing combustion pressure between barrel and head.', spec: '8.3:1 CR' });

  const headBase = cylP(0.2142);
  const head = cylinderHead({ bore, style: 'rfvc', height: 0.11, finCount: 6, exhaustPorts: 2, portDia: 0.036, material: caseMat });
  head.position.copy(headBase); head.rotation.z = -tilt;
  head.updateMatrix();
  const HM = head.matrix.clone();
  const HQ = head.quaternion.clone();
  const hp = (x, y, z) => V(x, y, z).applyMatrix4(HM); // head-local → engine-local
  const hd = (x, y, z) => V(x, y, z).applyQuaternion(HQ).normalize();
  const ports = head.userData.ports;
  const camYh = ports.camCenter.y;
  const cover = take(head, ['camCover', 'caps', 'coverBolts'], 'headCover');
  part('cylinder_head', 'Cylinder head (RFVC)', 'engine', merged(head), { parent: engine, ex: ea(0.346), d: 0.45, mat: 'Aluminium alloy, sintered valve seats', kg: 5.6, desc: 'Radial Four-Valve Combustion head: four valves arranged radially around a hemispherical chamber with a central spark plug, twin exhaust ports splayed forward.', spec: 'SOHC, 4 radial valves, 2 exhaust ports' });
  part('head_cover', 'Cylinder head cover (cam box)', 'engine', merged(cover), { parent: engine, ex: ea(0.74), d: 0.5, mat: 'Die-cast aluminium', kg: 0.9, desc: 'Domed cover over the camshaft and the six RFVC rocker arms, with valve-adjust inspection caps.', spec: '6 bolts' });

  // spark plug (central, angled forward) + cap is electrical
  const plugPos = hp(ports.sparkPlug.pos.x, ports.sparkPlug.pos.y, ports.sparkPlug.pos.z);
  const plugDir = hd(ports.sparkPlug.dir.x, ports.sparkPlug.dir.y, ports.sparkPlug.dir.z);
  const sp = sparkPlug({ reach: 0.019, hex: 0.016 });
  sp.position.copy(plugPos); sp.quaternion.setFromUnitVectors(V(0, 1, 0), plugDir);
  part('spark_plug', 'Spark plug', 'engine', merged(sp), { parent: engine, ex: ea(0.42, [0.16, 0, 0]), d: 0.5, mat: 'Steel shell, alumina insulator, nickel electrode', kg: 0.05, desc: 'Single central plug in the RFVC chamber.', spec: 'NGK DPR8EA-9, 0.8–0.9 mm gap' });
  const cap = G('plugCap', mesh(latheGeometry([[0, 0.03], [0.011, 0.03], [0.013, 0.05], [0.012, 0.075], [0.009, 0.085], [0, 0.086]], { segments: 18 }), M.rubber, 'cap'));
  cap.position.copy(plugPos); cap.quaternion.copy(sp.quaternion);
  part('spark_plug_cap', 'Spark plug cap & HT lead', 'electrical', cap, { parent: engine, ex: ea(0.42, [0.24, 0.06, 0]), d: 0.45, mat: 'Silicone rubber, resistor cap', kg: 0.06, desc: 'Resistor (noise-suppression) cap on the HT lead from the ignition coil under the tank.', spec: '5 kΩ' });

  // ═══ CRANK ASSEMBLY (rotating) ═════════════════════════════════════════════
  const crank = model.rig.crank = model.node('crank', engine);
  const crankInner = model.node('crankInner', crank);
  crankInner.rotation.z = -tilt; // crank pin (+Y of the primitive) on the cylinder axis at TDC
  const cs = crankshaft({ stroke, flywheelDia: 0.125, flywheelWidth: 0.022, pinDia: 0.038, mainDia: 0.04, gap: 0.026, leftLength: 0.13, rightLength: 0.066, camTeeth: 16, primaryTeeth: 33 });
  const pg0 = cs.getObjectByName('primaryGear'); if (pg0) cs.remove(pg0);
  const camSp = take(cs, ['camSprocket'], 'camDriveSprocket');
  camSp.children[0].position.z = 0.066;
  part('crankshaft', 'Crankshaft & flywheels', 'engine', merged(cs), { parent: crankInner, ex: ea(-0.2), d: 0.55, mat: 'Forged steel flywheels, pressed crank pin', kg: 7.9, desc: 'Pressed-up single-throw crank with full-circle flywheels — heavy for the lazy, tractor-like idle; the left end carries the alternator rotor, the right end the timing sprocket and primary gear.', spec: `${(stroke * 1000).toFixed(0)} mm stroke, 38 mm pin` });
  part('cam_drive_sprocket', 'Timing (cam-drive) sprocket', 'engine', camSp, { parent: crankInner, ex: ea(-0.2, [0, 0, 0.16]), d: 0.6, mat: 'Hardened steel', kg: 0.08, desc: 'Drives the cam chain at 2:1 to the cam sprocket.', spec: '16 T' });
  const pgear = gear({ teeth: 33, module: 0.00225, width: 0.014, bore: 0.03, material: M.steel, hub: { dia: 0.045, length: 0.02 } });
  pgear.position.z = 0.057;
  part('primary_drive_gear', 'Primary drive gear', 'drivetrain', pgear, { parent: crankInner, ex: ez(0.27, [0.02, -0.14, 0]), d: 0.5, mat: 'Case-hardened steel', kg: 0.35, desc: 'Crank gear driving the clutch basket — primary reduction 67/33 = 2.03:1.', spec: '33 T, m 2.25' });
  const balG = gear({ teeth: 46, module: 0.0025, width: 0.012, bore: 0.04, material: M.steel });
  balG.position.z = -0.05;
  part('balancer_drive_gear', 'Balancer drive gear', 'engine', balG, { parent: crankInner, ex: ea(-0.2, [0, 0, -0.14]), d: 0.6, mat: 'Steel', kg: 0.3, desc: 'Gear on the left crank web side that turns the balancer shaft 1:1 in the opposite direction.', spec: '46 T' });
  const stc = G('starterClutch',
    mesh(latheGeometry([[0.021, -0.008], [0.052, -0.008], [0.052, 0.008], [0.021, 0.008], [0.021, -0.008]], { segments: 40, axis: 'z', closed: true }), M.darkSteel, 'outer'),
    gear({ teeth: 52, module: 0.002, width: 0.008, bore: 0.042, material: M.steel }));
  stc.children[1].position.z = 0.012;
  stc.position.z = -0.084;
  part('starter_clutch', 'Starter clutch & driven gear', 'drivetrain', merged(stc), { parent: crankInner, ex: ez(-0.27, [0, -0.04, 0]), d: 0.45, mat: 'Steel one-way sprag clutch', kg: 0.6, desc: 'One-way sprag clutch behind the alternator rotor: the starter turns the crank, and freewheels once the engine fires.', spec: 'Sprag type' });
  const rotor = mirrorZ(flywheelRotor({ od: 0.13, depth: 0.038, magnets: 6 }));
  rotor.position.z = -0.094;
  part('alternator_rotor', 'Alternator rotor (flywheel)', 'engine', merged(rotor), { parent: crankInner, ex: ez(-0.33, [0, -0.04, 0]), d: 0.45, mat: 'Steel bell with ferrite magnets', kg: 2.1, desc: 'Magneto flywheel on the crank taper; adds flywheel mass and carries the ignition pulser reluctor.', spec: '6 magnets' });

  const mb = new GeoBuilder();
  mb.add(latheGeometry([[0.02, -0.007], [0.036, -0.007], [0.036, 0.007], [0.02, 0.007], [0.02, -0.007]], { segments: 32, axis: 'z', closed: true }));
  const mbL = mesh(mb.build(), M.stainless, 'mainBearing'); mbL.position.z = -0.044;
  part('main_bearing_left', 'Main bearing — left', 'engine', mbL, { parent: engine, ex: ea(-0.2, [0, 0, -0.1]), d: 0.6, mat: 'Bearing steel', kg: 0.18, desc: 'Ball/roller main bearing pressed into the left case half.', spec: '6306 class' });
  const mbR = mbL.clone(); mbR.position.z = 0.044;
  part('main_bearing_right', 'Main bearing — right', 'engine', mbR, { parent: engine, ex: ea(-0.2, [0, 0, 0.1]), d: 0.6, mat: 'Bearing steel', kg: 0.18, desc: 'Right main bearing.', spec: '6306 class' });

  // connecting rod
  const cr = model.rig.conrod = model.node('conrod', engine, ax.clone().multiplyScalar(R).toArray());
  cr.rotation.z = -tilt;
  const rodM = conrod({ length: rod, bigEnd: 0.048, smallEnd: 0.022, bigWidth: 0.024, smallWidth: 0.02, beamSection: 'H' });
  part('conrod', 'Connecting rod', 'engine', merged(rodM), { parent: cr, ex: ea(-0.07), d: 0.6, mat: 'Forged chrome-moly steel, caged-roller big end', kg: 0.55, desc: 'One-piece H-section rod on a needle-roller big end; pressed-crank design.', spec: `${(rod * 1000).toFixed(0)} mm centres` });

  // piston (wrist pin at TDC)
  const pst = model.rig.piston = model.node('piston', engine, ax.clone().multiplyScalar(R + rod).toArray());
  pst.rotation.z = -tilt;
  const pm = piston({ bore, compressionHeight: 0.03, crown: 'dome', domeHeight: 0.004, rings: 3, skirt: 0.028, pinDia: 0.022 });
  for (const n of ['rings', 'wristPin']) { const c = pm.getObjectByName(n); if (c) pm.remove(c); }
  part('piston', 'Piston', 'engine', merged(pm), { parent: pst, ex: ea(0.03), d: 0.62, mat: 'Cast aluminium alloy, slipper skirt', kg: 0.42, desc: 'Domed slipper piston; the dome and valve pockets set the low 8.3:1 compression ratio.', spec: '100 mm, 8.3:1' });
  const ringYs = [0.02485, 0.02035, 0.01585];
  const ringDef = [['piston_ring_top', 'Top compression ring', 0.0012, 0.125], ['piston_ring_second', 'Second compression ring', 0.0012, 0.11], ['piston_ring_oil', 'Oil control ring (3-piece)', 0.0024, 0.095]];
  ringDef.forEach(([id, name, h, off], i) => {
    const rg = pistonRing({ bore, height: h, radial: 0.0033, material: i === 2 ? M.steel : M.darkSteel });
    rg.position.y = ringYs[i];
    part(id, name, 'engine', rg, { parent: pst, ex: ea(off + 0.03), d: 0.66, mat: i === 2 ? 'Steel rails + expander' : 'Nitrided cast iron / steel', kg: 0.01, desc: i === 2 ? 'Scrapes oil off the liner back through the drain holes.' : 'Seals combustion pressure against the cast-iron liner.', spec: `${(h * 1000).toFixed(1)} mm` });
  });
  const wp = wristPin({ dia: 0.022, length: 0.094 });
  part('wrist_pin', 'Wrist (gudgeon) pin', 'engine', wp, { parent: pst, ex: ea(0.03, [0, 0, 0.16]), d: 0.66, mat: 'Case-hardened steel', kg: 0.09, desc: 'Fully floating hollow pin joining piston and small end.', spec: '22 mm' });
  const clipGeo = new THREE.TorusGeometry(0.0105, 0.0011, 6, 24);
  const clips = G('circlips', at(mesh(clipGeo, M.blackSteel), 0, 0, 0.0475), at(mesh(clipGeo, M.blackSteel), 0, 0, -0.0475));
  part('circlips', 'Wrist-pin circlips (2)', 'engine', merged(clips), { parent: pst, ex: ea(0.03, [0, 0.05, 0.24]), d: 0.68, mat: 'Spring steel', kg: 0.002, desc: 'Retain the floating wrist pin in the piston bosses.', spec: '2 pcs' });

  // ═══ VALVETRAIN ════════════════════════════════════════════════════════════
  const camC = hp(0, camYh, 0);
  const cam = model.node('cam', engine, camC.toArray());
  model.rig.cams = [cam];
  // lobe angles (clockwise from +Y, cam-node frame) phased so peak lift matches the pose() timing
  const lobes = [
    { z: -0.03, angle: 101.2, lift: 0.0080, width: 0.011 }, // exhaust L
    { z: -0.01, angle: -71.2, lift: 0.0085, width: 0.011 }, // intake L
    { z: 0.01, angle: -71.2, lift: 0.0085, width: 0.011 }, // intake R
    { z: 0.03, angle: 101.2, lift: 0.0080, width: 0.011 }, // exhaust R
  ];
  const camM = camshaft({ lobes, baseCircle: 0.03, lift: 0.0085, length: 0.15, journalDia: 0.024, sprocket: { teeth: 32, z: 0.066 } });
  const camSprocket = take(camM, ['sprocket'], 'camSprocket');
  part('camshaft', 'Camshaft', 'engine', merged(camM), { parent: cam, ex: ea(0.645), d: 0.7, mat: 'Chilled cast iron, ground lobes', kg: 0.7, desc: 'Single overhead camshaft working the RFVC rocker system; the automatic decompressor rides on its left end.', spec: 'Lift ≈ 8.5 mm in / 8.0 mm ex' });
  // the RFVC head houses the 32 T sprocket in a round boss on its right flank — without it the sprocket and chain stood proud of the head
  const csc = mesh(latheGeometry([[0, 0.04], [0.049, 0.04], [0.05, 0.05], [0.049, 0.082], [0.044, 0.089], [0.012, 0.092], [0, 0.092]], { segments: 40, axis: 'z' }), caseMat, 'camSprocketCover');
  const cscB = new GeoBuilder();
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; cscB.add(latheGeometry([[0, 0], [0.0045, 0], [0.0045, 0.004], [0, 0.005]], { segments: 10, axis: 'z' }), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.086)); }
  const cscG = G('camSprocketCover', csc, mesh(cscB.build(), M.zincBolt, 'bolts'));
  cscG.position.copy(camC);
  part('cam_sprocket_cover', 'Cam-sprocket cover (head side cap)', 'engine', merged(cscG), { parent: engine, ex: ea(0.74, [0, 0, 0.14]), d: 0.5, mat: 'Die-cast aluminium', kg: 0.15, desc: 'Round cap on the right flank of the head enclosing the cam sprocket and the top of the cam-chain run.', spec: '4 bolts' });
  part('cam_sprocket', 'Cam sprocket', 'engine', camSprocket, { parent: cam, ex: ea(0.645, [0, 0, 0.12]), d: 0.7, mat: 'Steel', kg: 0.12, desc: 'Driven at half crank speed by the cam chain.', spec: '32 T' });
  const dec = G('decomp', at(roundedBox(0.012, 0.03, 0.008, 0.003, { material: M.steel }), 0, 0.012, -0.068), at(mesh(latheGeometry([[0, 0], [0.006, 0], [0.006, 0.008], [0, 0.008]], { segments: 14, axis: 'z' }), M.steel), 0, 0, -0.072));
  part('decompressor', 'Automatic decompressor', 'engine', merged(dec), { parent: cam, ex: ea(0.645, [0, 0, -0.12]), d: 0.72, mat: 'Steel flyweight & pin', kg: 0.03, desc: 'Centrifugal flyweight that holds an exhaust valve slightly open at cranking speed so the starter can spin the big 644 cc single; releases above idle.', spec: 'Auto + manual lever' });

  // cam chain (6.35 mm pitch) — built at 2.5× with the 520 chain primitive then scaled 0.4
  const k = 2.5;
  const camRel = V(camC.x, camC.y, 0);
  const cc2 = chain({ frontCenter: [camRel.x * k, camRel.y * k], frontTeeth: 32, rearCenter: [0, 0], rearTeeth: 16, side: 0, material: M.chain, outerMaterial: M.darkSteel });
  const camChain = G('camChainW', cc2);
  camChain.scale.setScalar(1 / k); camChain.position.z = 0.066;
  part('cam_chain', 'Cam chain', 'engine', camChain, { parent: engine, ex: ea(0.2, [0, 0, 0.2]), d: 0.55, mat: 'Silent/roller chain steel', kg: 0.18, desc: 'Drives the camshaft from the crank up the tunnel on the right side of the barrel.', spec: '6.35 mm pitch, 2:1' });
  K.camChain = cc2;
  const runPts = (side) => {
    const out = [];
    for (let i = 0; i <= 8; i++) { const d = 0.035 + (camRel.length() - 0.07) * (i / 8); out.push(ax.clone().multiplyScalar(d).addScaledVector(nx, side * (0.03 + 0.004 * Math.sin((i / 8) * Math.PI))).setZ(0.066)); }
    return out;
  };
  const blade = (pts, mat) => {
    const gb = new GeoBuilder();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const box = new THREE.BoxGeometry(a.distanceTo(b) + 0.002, 0.006, 0.012);
      gb.add(box, new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.atan2(b.y - a.y, b.x - a.x)), V(1, 1, 1)));
    }
    return mesh(gb.build(), mat);
  };
  const tens = G('tensioner', blade(runPts(-1), M.blackPlastic));
  const lifter = roundedBox(0.03, 0.02, 0.02, 0.004, { material: caseMat });
  lifter.position.copy(cylP(0.15, -0.065, 0.066)); lifter.rotation.z = -tilt;
  tens.add(lifter);
  part('cam_chain_tensioner', 'Cam-chain tensioner & blade', 'engine', merged(tens), { parent: engine, ex: ea(0.2, [-0.05, 0, 0.3]), d: 0.58, mat: 'Nylon-faced steel blade, alloy lifter', kg: 0.12, desc: 'Spring-loaded automatic tensioner pushing a slipper blade against the rear (slack) run of the cam chain.', spec: 'Automatic' });
  part('cam_chain_guide', 'Cam-chain guide', 'engine', G('guide', blade(runPts(1), M.blackPlastic)), { parent: engine, ex: ea(0.2, [0.05, 0, 0.3]), d: 0.58, mat: 'Nylon', kg: 0.05, desc: 'Fixed guide on the front (drive) run.', spec: '' });

  // valves, springs, rockers — radial layout around the bore axis (head-local coordinates)
  const vr = 0.031, incl = 20 * DEG, vLen = 0.102, faceY = 0.007;
  const valveDefs = [
    { id: 'intake_valve_left', name: 'Intake valve — left', kind: 'in', phi: (180 + 36) * DEG, dia: 0.036, lobeZ: -0.01 },
    { id: 'intake_valve_right', name: 'Intake valve — right', kind: 'in', phi: (180 - 36) * DEG, dia: 0.036, lobeZ: 0.01 },
    { id: 'exhaust_valve_left', name: 'Exhaust valve — left', kind: 'ex', phi: -36 * DEG, dia: 0.031, lobeZ: -0.03 },
    { id: 'exhaust_valve_right', name: 'Exhaust valve — right', kind: 'ex', phi: 36 * DEG, dia: 0.031, lobeZ: 0.03 },
  ];
  // note: head-local +Z = engine +Z (right). phi measured from +X (front) toward +Z.
  K.valveSprings = []; K.rockers = [];
  for (const vd of valveDefs) {
    const rad = V(Math.cos(vd.phi), 0, Math.sin(vd.phi));
    const dirH = V(0, Math.cos(incl), 0).addScaledVector(rad, Math.sin(incl)).normalize();
    const faceH = rad.clone().multiplyScalar(vr).setY(faceY);
    const node = model.node(`valve_${vd.id}`, engine, hp(faceH.x, faceH.y, faceH.z).toArray());
    node.quaternion.copy(HQ).multiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dirH));
    (vd.kind === 'in' ? model.rig.intakeValves : model.rig.exhaustValves).push(node);
    const vm = valve({ headDia: vd.dia, stemDia: 0.0055, length: vLen });
    const side = vd.id.endsWith('left') ? -1 : 1;
    part(vd.id, vd.name, 'engine', vm, { parent: node, ex: ea(0.48, [0, 0, side * 0.06 + (vd.kind === 'in' ? 0 : 0.0)]), d: 0.72, mat: vd.kind === 'in' ? 'Heat-resistant steel' : 'Austenitic heat-resistant steel', kg: 0.05, desc: `${vd.kind === 'in' ? 'Intake' : 'Exhaust'} poppet valve, one of four radially inclined RFVC valves.`, spec: `${(vd.dia * 1000).toFixed(0)} mm head, 5.5 mm stem` });
    // spring set (static, scaled in onPose)
    const sNode = G(`spring_${vd.id}`, valveSpring({ od: vd.kind === 'in' ? 0.03 : 0.028, wire: 0.003, coils: 5.5, length: 0.036 }));
    const sPos = faceH.clone().addScaledVector(dirH, 0.063);
    const sW = G(`springW_${vd.id}`, sNode);
    sW.position.copy(hp(sPos.x, sPos.y, sPos.z)); sW.quaternion.copy(node.quaternion);
    part(`${vd.id.replace('_valve', '_spring')}`, `${vd.kind === 'in' ? 'Intake' : 'Exhaust'} valve springs & retainer — ${side < 0 ? 'left' : 'right'}`, 'engine', sW, { parent: engine, ex: ea(0.55, [0, 0, side * 0.06]), d: 0.74, mat: 'Chrome-silicon spring steel', kg: 0.04, desc: 'Inner + outer valve springs with retainer and split collets.', spec: 'Dual springs' });
    K.valveSprings.push({ spring: sNode, valve: node, len: 0.036 });
    // rocker: pad on the cam lobe, adjuster on the valve tip
    const tip = faceH.clone().addScaledVector(dirH, vLen);
    const pad = V(vd.kind === 'in' ? -0.011 : 0.011, camYh + 0.015 + 0.0115, vd.lobeZ);
    const dXZ = V(tip.x - pad.x, 0, tip.z - pad.z);
    const L = dXZ.length(); dXZ.normalize();
    const a = 0.42 * L;
    const piv = V(pad.x + dXZ.x * a, pad.y, pad.z + dXZ.z * a);
    const zAx = V().crossVectors(dXZ, V(0, 1, 0)).normalize();
    const qb = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dXZ, V(0, 1, 0), zAx));
    const rNode = model.node(`rocker_${vd.id}`, engine, hp(piv.x, piv.y, piv.z).toArray());
    rNode.quaternion.copy(HQ).multiply(qb);
    rNode.userData.baseQ = rNode.quaternion.clone();
    const rm = rockerArm({ length: L, pivotDia: 0.012, width: 0.011, fork: false });
    const rid = vd.kind === 'in' ? `intake_rocker_${side < 0 ? 'left' : 'right'}` : `exhaust_rocker_${side < 0 ? 'left' : 'right'}`;
    part(rid, `${vd.kind === 'in' ? 'Intake' : 'Exhaust'} rocker arm — ${side < 0 ? 'left' : 'right'}`, 'engine', merged(rm), { parent: rNode, ex: ea(0.6, [0, 0, side * 0.07]), d: 0.76, mat: 'Forged steel, hard-chromed slipper', kg: 0.05, desc: vd.kind === 'in' ? 'Rocker with screw/locknut adjuster for one radial intake valve.' : 'Exhaust sub-rocker: RFVC uses intermediate rockers so one cam can reach the radially splayed exhaust valves.', spec: 'Screw adjuster, 0.10–0.12 mm clearance' });
    K.rockers.push({ node: rNode, valve: node, b: L - a });
  }
  // rocker shafts / holders (static)
  const rh = new GeoBuilder();
  for (const s of [-1, 1]) rh.add(new THREE.BoxGeometry(0.11, 0.014, 0.016), new THREE.Matrix4().makeTranslation(0, camYh + 0.004, s * 0.048));
  const rhm = mesh(rh.build(), caseMat);
  const rhW = G('rockerHolder', rhm); rhW.position.copy(headBase); rhW.rotation.z = -tilt;
  part('cam_holder', 'Camshaft holder / rocker-shaft carrier', 'engine', rhW, { parent: engine, ex: ea(0.69, [0, 0, 0.0]), d: 0.74, mat: 'Aluminium alloy', kg: 0.25, desc: 'Bolted carrier holding the camshaft journals and the rocker shafts.', spec: '' });

  // ═══ BALANCER, OIL PUMP, STARTER, ALTERNATOR ═══════════════════════════════
  const bal = model.node('balancer', engine, [0.095, -0.066, 0]);
  const balInner = model.node('balancerInner', bal);
  balInner.rotation.z = -tilt;
  const bs = mirrorZ(balancerShaft({ length: 0.12, dia: 0.02, weightRadius: 0.04, weightWidth: 0.03, gearTeeth: 46, module: 0.0025 }));
  part('balancer_shaft', 'Balancer shaft', 'engine', merged(bs), { parent: balInner, ex: ez(0.0, [0.2, -0.16, 0]), d: 0.55, mat: 'Steel shaft, cast-iron bob weight', kg: 1.4, desc: 'Primary balancer counter-rotating at crank speed to cancel the shake of the 100 mm piston.', spec: '1:1, gear driven' });
  K.balancer = bal;

  const op = oilPump({ dia: 0.045, depth: 0.022, gearTeeth: 22 });
  op.position.set(0.035, -0.088, 0.045);
  part('oil_pump', 'Oil pump (dual trochoid)', 'cooling', merged(op), { parent: engine, ex: ez(0.15, [0.08, -0.24, 0]), d: 0.5, mat: 'Aluminium body, sintered rotors', kg: 0.45, desc: 'Dry-sump double pump: one rotor set feeds the bearings & head, the scavenge set returns oil to the tank in the frame.', spec: 'Feed + scavenge' });
  const strainer = G('strainer', at(mesh(latheGeometry([[0, -0.02], [0.012, -0.02], [0.012, 0.02], [0, 0.02]], { segments: 18, axis: 'z' }), powder('#9a8a60', { roughness: 0.8 })), 0.02, -0.112, 0.01));
  part('oil_strainer', 'Oil strainer screen', 'cooling', strainer, { parent: engine, ex: ez(0.0, [0.08, -0.3, 0.0]), d: 0.55, mat: 'Brass mesh', kg: 0.02, desc: 'Pick-up screen for the scavenge pump in the bottom of the cases.', spec: '' });

  const st = stator({ od: 0.105, id: 0.04, poles: 12, width: 0.02 });
  st.position.z = -0.114;
  part('stator', 'Alternator stator', 'electrical', merged(st), { parent: engine, ex: ez(-0.42, [0, -0.04, 0]), d: 0.45, mat: 'Laminated iron core, enamelled copper', kg: 0.7, desc: 'Charging coils mounted inside the left cover; also carries the ignition exciter and pulser.', spec: `${K.specs?.electrical?.generator_w ?? 220} W` });

  const sm = mirrorZ(starterMotor({ dia: 0.05, length: 0.11 }));
  sm.position.set(-0.1, 0.125, -0.02);
  part('starter_motor', 'Electric starter motor', 'electrical', merged(sm), { parent: engine, ex: ez(-0.1, [-0.1, 0.22, 0]), d: 0.4, mat: 'Steel can, alloy end caps', kg: 1.9, desc: 'Starter motor tucked behind the cylinder; the XR650L has no kick-starter.', spec: '12 V, ≈0.5 kW' });
  const sg2 = G('starterGears', at(gear({ teeth: 36, module: 0.0015, width: 0.008, bore: 0.01, material: M.steel }), -0.062, 0.078, -0.082), at(gear({ teeth: 14, module: 0.0015, width: 0.008, bore: 0.01, material: M.steel }), -0.062, 0.078, -0.072));
  part('starter_reduction_gear', 'Starter reduction gear', 'drivetrain', merged(sg2), { parent: engine, ex: ez(-0.25, [-0.06, 0.1, 0]), d: 0.5, mat: 'Steel', kg: 0.12, desc: 'Compound idler between the starter pinion and the starter-clutch gear.', spec: '36/14 T' });

  // ═══ CLUTCH & PRIMARY ══════════════════════════════════════════════════════
  // mainshaft 112.5 mm from the crank (33 T + 67 T, m 2.25 primary), countershaft below-behind it so the
  // flywheels clear the gear clusters
  const mainC = V(-0.1, 0.0515, 0), ctrC = V(-0.1222, -0.0096, 0);
  const basket = model.node('clutchBasket', engine, [mainC.x, mainC.y, 0.064]);
  const bk = clutchBasket({ od: 0.13, depth: 0.045, slots: 8, gearTeeth: 67, module: 0.00225 });
  part('clutch_basket', 'Clutch basket & primary driven gear', 'drivetrain', merged(bk), { parent: basket, ex: ez(0.3, [-0.02, -0.14, 0]), d: 0.55, mat: 'Aluminium basket, steel gear, rubber dampers', kg: 1.2, desc: 'Clutch outer driven by the crank; rubber cush dampers between gear and basket soften the big single’s power pulses.', spec: '67 T, primary 2.03:1' });
  const hub = lathe([[0.012, 0.004], [0.046, 0.004], [0.046, 0.04], [0.04, 0.042], [0.018, 0.042], [0.012, 0.03], [0.012, 0.004]], { axis: 'z', closed: true, material: caseMat, segments: 40 });
  part('clutch_hub', 'Clutch centre (inner hub)', 'drivetrain', hub, { parent: basket, ex: ez(0.35, [-0.02, -0.14, 0]), d: 0.58, mat: 'Aluminium alloy', kg: 0.45, desc: 'Splined to the mainshaft; carries the steel plates.', spec: '' });
  const pack = clutchPack({ plates: 7, od: 0.112, id: 0.085, tabs: 8, springs: 5 });
  pack.position.z = 0.006;
  const fr = take(pack, ['frictionCores', 'friction'], 'friction');
  const stl = take(pack, ['steels'], 'steels');
  const ppl = take(pack, ['pressurePlate'], 'pressure');
  const spr = take(pack, ['springs', 'springBolts'], 'springs');
  part('clutch_friction_plates', 'Clutch friction plates (7)', 'drivetrain', merged(fr), { parent: basket, ex: ez(0.4, [-0.02, -0.14, 0]), d: 0.6, mat: 'Aluminium cores, cork/paper friction lining', kg: 0.6, desc: 'Tabbed friction discs engaging the basket slots.', spec: '7 plates, wet' });
  part('clutch_steel_plates', 'Clutch steel plates (6)', 'drivetrain', merged(stl), { parent: basket, ex: ez(0.44, [-0.02, -0.14, 0]), d: 0.62, mat: 'Steel', kg: 0.5, desc: 'Plain plates splined to the clutch centre, interleaved with the friction plates.', spec: '6 plates' });
  part('clutch_pressure_plate', 'Clutch pressure plate', 'drivetrain', ppl, { parent: basket, ex: ez(0.49, [-0.02, -0.14, 0]), d: 0.64, mat: 'Aluminium alloy', kg: 0.3, desc: 'Clamps the pack; pushed out by the lifter when the lever is pulled.', spec: '' });
  part('clutch_springs', 'Clutch springs & bolts (5)', 'drivetrain', merged(spr), { parent: basket, ex: ez(0.54, [-0.02, -0.14, 0]), d: 0.66, mat: 'Spring steel', kg: 0.1, desc: 'Five coil springs providing the clamp load.', spec: '5 × coil' });
  K.clutchPack = { fr, stl, ppl, spr };
  const lifterRod = G('lifter', at(mesh(latheGeometry([[0, -0.07], [0.004, -0.07], [0.004, 0.06], [0, 0.06]], { segments: 10, axis: 'z' }), M.steel), mainC.x, mainC.y, 0.08));
  part('clutch_lifter', 'Clutch lifter rod & piece', 'drivetrain', lifterRod, { parent: engine, ex: ez(0.58, [-0.12, -0.14, 0]), d: 0.66, mat: 'Steel', kg: 0.04, desc: 'Pushes the pressure plate out when the cable rotates the lifter arm.', spec: '' });

  // ═══ GEARBOX ═══════════════════════════════════════════════════════════════
  const mainNode = model.node('mainshaft', engine, mainC.toArray());
  const ctrNode = model.node('countershaft', engine, ctrC.toArray());
  K.mainNode = mainNode; K.ctrNode = ctrNode; K.basket = basket;
  const shaftGeo = (z0, z1, r) => latheGeometry([[0, z0], [r * 0.8, z0], [r, z0 + 0.003], [r, z1 - 0.003], [r * 0.8, z1], [0, z1]], { segments: 22, axis: 'z' });
  const pairs = [[15, 40], [23, 38], [24, 30], [28, 28], [31, 26]];
  const zs = [-0.052, -0.031, -0.01, 0.011, 0.032];
  const Cd = mainC.distanceTo(ctrC);
  const exMain = [-0.26, 0.14, 0], exCtr = [-0.26, -0.12, 0];
  part('mainshaft', 'Gearbox mainshaft', 'drivetrain', mesh(shaftGeo(-0.07, 0.14, 0.011), M.steel, 'mainshaft'), { parent: mainNode, ex: ez(0, exMain), d: 0.6, mat: 'Case-hardened Ni-Cr-Mo steel', kg: 0.9, desc: 'Input shaft: clutch on its right end, carries the five drive gears.', spec: '5-speed constant mesh' });
  part('countershaft', 'Gearbox countershaft (output)', 'drivetrain', mesh(shaftGeo(-0.098, 0.06, 0.012), M.steel, 'countershaft'), { parent: ctrNode, ex: ez(0, exCtr), d: 0.6, mat: 'Case-hardened Ni-Cr-Mo steel', kg: 1.0, desc: 'Output shaft with the five driven gears; the drive sprocket sits on its splined left end.', spec: '' });
  const ratios = K.specs?.transmission?.ratios ?? [2.666, 1.647, 1.25, 1.0, 0.84];
  pairs.forEach(([zm, zc], i) => {
    const mod = (2 * Cd) / (zm + zc);
    const gm = gear({ teeth: zm, module: mod, width: 0.013, bore: 0.022, material: M.steel, dogs: i % 2 ? 4 : 0, holes: zm > 26 ? 5 : 0 });
    gm.position.z = zs[i];
    part(`main_gear_${i + 1}`, `Mainshaft gear — ${i + 1}${['st', 'nd', 'rd', 'th', 'th'][i]}`, 'drivetrain', gm, { parent: mainNode, ex: ez(zs[i] * 2.2, exMain), d: 0.65, mat: 'Case-hardened steel', kg: 0.15 + zm * 0.004, desc: `${i + 1}${['st', 'nd', 'rd', 'th', 'th'][i]}-gear drive pinion on the mainshaft.`, spec: `${zm} T` });
    const gc = gear({ teeth: zc, module: mod, width: 0.013, bore: 0.024, material: M.steel, dogs: i % 2 ? 0 : 4, holes: zc > 26 ? 6 : 0 });
    gc.position.z = zs[i];
    part(`counter_gear_${i + 1}`, `Countershaft gear — ${i + 1}${['st', 'nd', 'rd', 'th', 'th'][i]}`, 'drivetrain', gc, { parent: ctrNode, ex: ez(zs[i] * 2.2, exCtr), d: 0.65, mat: 'Case-hardened steel', kg: 0.15 + zc * 0.004, desc: `${i + 1}${['st', 'nd', 'rd', 'th', 'th'][i]} driven gear — ratio ${zc}/${zm} = ${(zc / zm).toFixed(3)} (spec ${ratios[i]}).`, spec: `${zc} T` });
  });
  // shift drum + forks + shift spindle
  const drumC = V(-0.07, -0.088, 0);
  const drumNode = model.node('shiftDrum', engine, drumC.toArray());
  K.drumNode = drumNode;
  const drumProf = [[0, -0.06]];
  for (let i = 0; i <= 6; i++) { const z = -0.055 + i * 0.017; drumProf.push([0.016, z], [0.016, z + 0.008], [0.012, z + 0.009], [0.012, z + 0.015], [0.016, z + 0.016]); }
  drumProf.push([0.016, 0.06], [0, 0.06]);
  part('shift_drum', 'Shift drum', 'drivetrain', lathe(drumProf, { axis: 'z', material: M.steel, segments: 24, creaseAngle: 60 }), { parent: drumNode, ex: ez(0, [-0.12, -0.24, 0]), d: 0.65, mat: 'Hardened steel', kg: 0.35, desc: 'Grooved drum that slides the three shift forks; indexed by the shift spindle and the neutral-switch star.', spec: '1-N-2-3-4-5' });
  const forkDefs = [[mainC, zs[2], 'shift_fork_main', 'Shift fork — mainshaft (3rd)'], [ctrC, zs[1], 'shift_fork_counter_a', 'Shift fork — countershaft (2nd/4th)'], [ctrC, zs[3] + 0.006, 'shift_fork_counter_b', 'Shift fork — countershaft (1st/5th)']];
  for (const [c, z, id, name] of forkDefs) {
    const toDrum = drumC.clone().sub(c);
    const ang = Math.atan2(toDrum.y, toDrum.x);
    const pts = [];
    for (let i = 0; i <= 12; i++) { const a = ang - 1.6 + (3.2 * i) / 12; pts.push([c.x + 0.032 * Math.cos(a), c.y + 0.032 * Math.sin(a)]); }
    for (let i = 12; i >= 0; i--) { const a = ang - 1.6 + (3.2 * i) / 12; pts.push([c.x + 0.025 * Math.cos(a), c.y + 0.025 * Math.sin(a)]); }
    const fg = new GeoBuilder();
    fg.add(plateGeometry(pts, 0.004, { bevel: 0.0005 }));
    fg.add(plateGeometry(roundedHull([[c.x + 0.032 * Math.cos(ang), c.y + 0.032 * Math.sin(ang), 0.006], [drumC.x, drumC.y, 0.011]], null, 8), 0.006, { holes: [circlePoints(0.0065, 16, drumC.x, drumC.y)], bevel: 0.0006 }));
    const fm = mesh(fg.build(), M.darkSteel, id);
    fm.position.z = z;
    part(id, name, 'drivetrain', fm, { parent: engine, ex: ez(z * 2.2, [-0.12, -0.17, 0]), d: 0.66, mat: 'Forged steel, hardened fingers', kg: 0.06, desc: 'Engages a sliding gear’s groove; its pin rides in a shift-drum track.', spec: '' });
  }
  const spindle = G('spindle', at(mesh(latheGeometry([[0, -0.135], [0.007, -0.135], [0.007, 0.03], [0, 0.03]], { segments: 14, axis: 'z' }), M.steel), -0.105, -0.09, 0),
    at(plate(roundedHull([[0, 0, 0.012], [0.0, 0.03, 0.008]], null, 8), 0.004, { material: M.steel }), -0.105, -0.09, 0.02));
  part('shift_spindle', 'Gearshift spindle & arm', 'drivetrain', merged(spindle), { parent: engine, ex: ez(-0.1, [-0.06, -0.26, 0]), d: 0.6, mat: 'Steel', kg: 0.25, desc: 'Runs across the cases from the left-side shift lever to the drum ratchet; return spring centres it.', spec: '' });
  K.shiftSpindle = V(-0.105, -0.09, -0.135).add(K.crank);

  // countershaft (drive) sprocket — on the chain line
  const fsp = sprocket({ teeth: K.frontTeeth, thickness: 0.0075, material: M.darkSteel });
  fsp.position.z = K.chainZ;
  part('drive_sprocket', `Drive (countershaft) sprocket ${K.frontTeeth} T`, 'drivetrain', fsp, { parent: ctrNode, ex: [0, -0.05, -0.3], d: 0.2, mat: 'Hardened steel', kg: 0.2, desc: 'Front sprocket on the countershaft splines, retained by a plate & two bolts.', spec: `${K.frontTeeth} T, 520 pitch` });

  // breather + misc
  const brz = G('breather', at(lathe([[0, 0], [0.012, 0], [0.012, 0.03], [0.006, 0.035], [0.006, 0.05], [0, 0.05]], { material: caseMat, segments: 18 }), -0.13, 0.085, 0.02));
  part('crankcase_breather', 'Crankcase breather separator', 'engine', merged(brz), { parent: engine, ex: ez(0, [-0.2, 0.22, 0]), d: 0.4, mat: 'Aluminium', kg: 0.05, desc: 'Breather outlet on top of the rear cases, piped to the airbox (closed crankcase ventilation).', spec: '' });

  // ── exported points (engine-local → world) ──
  const toW = (p) => p.clone().add(K.crank);
  K.exhaustPorts = ports.exhaust.map((p) => ({ pos: toW(hp(p.pos.x, p.pos.y, p.pos.z)), dir: hd(p.dir.x, p.dir.y, p.dir.z) }));
  K.intakePort = { pos: toW(hp(ports.intake[0].pos.x, ports.intake[0].pos.y, ports.intake[0].pos.z)), dir: hd(ports.intake[0].dir.x, ports.intake[0].dir.y, ports.intake[0].dir.z) };
  K.plugTop = toW(plugPos.clone().addScaledVector(plugDir, 0.085));
  K.headTop = toW(hp(0, 0.122, 0));
  K.headRear = toW(hp(-0.08, 0.05, 0));
  K.headFront = toW(hp(0.08, 0.05, 0));
  K.engineE = E;
  K.ea = ea; K.ez = ez;
  K.mainC = toW(mainC); K.ctrC = toW(ctrC);
  K.clutchLifter = toW(V(-0.16, 0.098, 0.1));
  K.headMount = toW(hp(0.09, 0.075, 0));
  K.crankPoints = { rearMount: toW(V(-0.172, -0.035, 0)), caseFrontLow: toW(V(0.135, -0.108, 0)), caseRearLow: toW(V(-0.158, -0.097, 0)), caseRearTop: toW(V(-0.16, 0.072, 0)), caseFront: toW(V(0.158, 0.0, 0)) };
  return engine;
}

function roundedRectPoints2(w, h, r) {
  const pts = [];
  const seg = 4;
  const c = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, 1.5 * Math.PI]];
  for (const [x, y, a0] of c) for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * (Math.PI / 2); pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return pts;
}
