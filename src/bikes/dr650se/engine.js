// DR650SE engine unit: 644 cc air/oil-cooled (SACS) SOHC 4-valve single, 100 × 82 mm, gear-driven balancer,
// wet sump, electric start, 5-speed gearbox. Built in ENGINE-local space: origin = crank centre, +Y up,
// cylinder axis leaning forward by the tilt. Internals hang off the BikeModel rig nodes.
import * as THREE from 'three';
import {
  crankcaseHalf, caseCover, finnedCylinder, cylinderHead, piston, pistonRing, conrod, crankshaft, camshaft, valve,
  valveSpring, sparkPlug, balancerShaft, oilPump, stator, flywheelRotor, starterMotor, gear, gearShaft, clutchBasket,
  clutchPack, chain, sprocket, plate, roundedBox, lathe, bentTube, tube, roundedHull, circlePoints, roundedRectPoints,
  latheGeometry, plateGeometry, bolt, mirrorZ, decalPlane,
} from '../../core/primitives.js';
import { suzukiScript } from './graphics.js';
import { M } from '../../core/materials.js';
import { V, G, at, mesh, DEG } from './util.js';

const take = (grp, name) => { const c = grp.getObjectByName(name); if (c && c.parent) c.parent.remove(c); return c; };

export function buildEngine(ctx) {
  const { b, D, part, mat, anim } = ctx;
  const a = D.cylAxis, tilt = D.tilt;
  const ax = (u) => [a.x * u, a.y * u, 0];
  const EB = [0, -0.04, 0];                     // whole engine drops a little in the exploded view
  const ex = (x, y, z) => [EB[0] + x, EB[1] + y, EB[2] + z];
  const exU = (u, x = 0, y = 0, z = 0) => ex(a.x * u + x, a.y * u + y, z);
  const silver = mat.engineSilver, cover = mat.engineCover;

  // ── rig nodes ──
  const eng = b.node('engine', b.root, D.crank.toArray());
  b.rig.engine = eng;
  const crankN = b.node('crank', eng); b.rig.crank = crankN;
  const cylFrame = b.node('cylFrame', eng, ax(D.uBase)); cylFrame.rotation.z = -tilt;
  const headFrame = b.node('headFrame', eng, ax(D.uHead)); headFrame.rotation.z = -tilt;
  const pistonN = b.node('piston', eng, ax(D.uPinTDC)); pistonN.rotation.z = -tilt; b.rig.piston = pistonN;
  const conrodN = b.node('conrod', eng, ax(D.stroke / 2)); b.rig.conrod = conrodN;
  const ep = b.engineParams;
  ep.crankCenter.set(0, 0, 0);
  ep.cylinderAxis.copy(a);
  ep.stroke = D.stroke; ep.rodLength = D.rod;
  ep.valveLiftIn = (ctx.specs?.engine?.valve_lift_in_mm ?? 8.6) / 1000;
  ep.valveLiftEx = (ctx.specs?.engine?.valve_lift_ex_mm ?? 8.0) / 1000;
  // crank degrees with 0 = TDC COMPRESSION (firing), as the engine sim counts it: power stroke 0–180 with both
  // valves shut, exhaust 140→370, overlap around 360, intake 350→580.
  Object.assign(ep, { ivo: 350, ivc: 580, evo: 140, evc: 370 });

  // ════════════════ CRANKCASES & COVERS ════════════════
  const caseOutline = [[0.0975, 0.0925], [0.118, 0.07], [0.132, 0.02], [0.126, -0.07], [0.078, -0.134], [-0.05, -0.142], [-0.158, -0.112],
    [-0.222, -0.058], [-0.242, 0.02], [-0.222, 0.085], [-0.165, 0.122], [-0.06, 0.1203]];
  const ms = D.mainshaft, cs = D.countershaft;
  const caseR = crankcaseHalf({ outline: caseOutline, depth: D.z.caseHalf, side: 'right', material: silver, rimRadius: 0.012,
    bosses: [{ x: 0, y: 0, r: 0.05, h: 0.004 }, { x: cs.x, y: cs.y, r: 0.03, h: 0.004 }, { x: D.balancer.x, y: D.balancer.y, r: 0.028, h: 0.004 }] });
  part('crankcase_right', 'Crankcase, right half', 'engine', caseR, { parent: eng, ex: ex(-0.42, -0.1, 0.3), d: 0.3,
    desc: 'Vertically split aluminium crankcase half (clutch side); carries the right main bearing, gearbox bearings, oil pump and filter housing.', mat: 'Die-cast aluminium alloy', kg: 6.2 });
  const caseL = crankcaseHalf({ outline: caseOutline, depth: D.z.caseHalf, side: 'left', material: silver, rimRadius: 0.012,
    bosses: [{ x: 0, y: 0, r: 0.05, h: 0.004 }, { x: ms.x, y: ms.y, r: 0.026, h: 0.004 }] });
  part('crankcase_left', 'Crankcase, left half', 'engine', caseL, { parent: eng, ex: ex(0.42, -0.1, -0.3), d: 0.3,
    desc: 'Left crankcase half (generator side) with the countershaft output, shift shaft and starter drive bosses. Wet sump below.', mat: 'Die-cast aluminium alloy', kg: 5.9 });

  // engine mounting lugs (front & rear) cast into the cases
  const lugs = new THREE.Group();
  for (const [x, y] of [[0.118, -0.06], [-0.235, 0.08], [-0.235, -0.075]]) {
    const l = plate(roundedHull([[x * 0.86, y * 0.86, 0.016], [x, y, 0.013]]), 0.03, { bevel: 0.003, material: silver, holes: [{ x, y, r: 0.005 }] });
    lugs.add(l);
  }
  part('crankcase_mount_lugs', 'Crankcase mounting bosses', 'engine', lugs, { parent: eng, ex: ex(0, -0.05, 0), d: 0.3,
    desc: 'Cast engine-mount bosses: front hanger lug and two rear through-bolt lugs at the pivot plates.', mat: 'Cast aluminium', kg: 0.3 });

  // clutch cover (right) + oil filter cap
  const ccOutline = roundedHull([[0.005, 0.0, 0.074], [ms.x, ms.y, 0.088], [-0.11, -0.075, 0.05], [0.02, -0.095, 0.045]]);
  // main right cover (primary/crank side, lower profile) + the big round clutch housing standing proud of it
  const cc = caseCover({ outline: ccOutline, depth: 0.066, dome: 0.02, side: 'right', material: cover, boltCount: 12 });
  cc.position.z = D.z.caseHalf;
  const domeH = D.z.clutchCoverOut - D.z.caseHalf;
  const ccDome = lathe([[0, 0.02], [0.084, 0.02], [0.087, 0.03], [0.087, domeH - 0.022], [0.083, domeH - 0.008], [0.072, domeH - 0.001], [0.05, domeH], [0, domeH]], { axis: 'z', segments: 64, material: cover, name: 'clutchDome' });
  ccDome.position.set(ms.x, ms.y, 0);
  cc.add(ccDome);
  // raised inspection cap over the clutch pressure plate, with its screws
  const ccBoss = lathe([[0, 0], [0.04, 0], [0.042, 0.003], [0.04, 0.007], [0, 0.007]], { axis: 'z', segments: 48, material: silver, name: 'boss' });
  ccBoss.position.set(ms.x, ms.y, domeH - 0.002);
  cc.add(ccBoss);
  const ccRing = lathe([[0.06, -0.001], [0.0655, -0.001], [0.0665, 0.0015], [0.0615, 0.0015]], { axis: 'z', segments: 64, closed: true, material: mat.finEdge, name: 'ring' });
  ccRing.position.set(ms.x, ms.y, domeH - 0.0015);
  cc.add(ccRing);
  for (let i = 0; i < 6; i++) {
    const a6 = (i / 6) * Math.PI * 2 + 0.3;
    const sb = bolt({ d: 0.006, len: 0.01, head: 'allen' });
    sb.position.set(ms.x + 0.074 * Math.cos(a6), ms.y + 0.074 * Math.sin(a6), domeH - 0.004);
    cc.add(sb);
  }
  // the cast "L" relief across the clutch boss (as on the real cover) and the round crank-end cap with the SUZUKI script
  {
    const L = [[-0.012, 0.062], [0.006, 0.062], [0.006, -0.018], [0.064, -0.018], [0.064, -0.036], [-0.004, -0.036], [-0.012, -0.028]].map(([x, y]) => [ms.x + x, ms.y + y]);
    const rel = plate(L, 0.005, { bevel: 0.0016, material: mat.finEdge, name: 'Lrelief' });
    rel.position.z = domeH + 0.0015; cc.add(rel);
    const capC = [-0.025, 0.027]; // CGI: cap centre ≈ (0.80, 0.444) m, just above/behind the crank axis
    // the cap stands proud of the clutch dome's flank (it overlaps the dome rim, as on the CGI)
    const capZ = Math.max(0.064, domeH - 0.01), capH = capZ - 0.064;
    const capR = lathe([[0, -capH], [0.041, -capH], [0.041, 0], [0.043, 0.004], [0.042, 0.012], [0.036, 0.016], [0, 0.017]], { axis: 'z', segments: 48, material: cover, name: 'crankCap' });
    capR.position.set(capC[0], capC[1], capZ); cc.add(capR);
    const dpS = decalPlane(suzukiScript(), 0.06, 0.02, { segW: 8, segH: 4 });
    dpS.position.set(capC[0], capC[1], capZ + 0.0172); cc.add(dpS);
    for (let i = 0; i < 3; i++) { const a3 = (i / 3) * Math.PI * 2 + 0.5; const sb = bolt({ d: 0.005, len: 0.01, head: 'allen' }); sb.position.set(capC[0] + 0.034 * Math.cos(a3), capC[1] + 0.034 * Math.sin(a3), capZ + 0.0135); cc.add(sb); }
  }
  part('clutch_cover', 'Clutch cover (right side cover)', 'engine', cc, { parent: eng, ex: ex(-0.6, -0.24, 0.64), d: 0.22,
    desc: 'Large domed right-hand cover enclosing the primary drive, clutch and oil pump; carries the clutch-release mechanism.', mat: 'Die-cast aluminium, silver lacquer', kg: 1.9 });

  const ofc = caseCover({ outline: circlePoints(0.036, 36), depth: 0.026, dome: 0.012, side: 'right', material: cover, boltCount: 3 });
  ofc.position.set(0.082, -0.058, D.z.caseHalf);
  part('oil_filter_cover', 'Oil filter cap', 'cooling', ofc, { parent: eng, ex: ex(0.3, -0.2, 0.45), d: 0.22,
    desc: 'Three-bolt cap over the cartridge oil filter at the front of the right crankcase.', mat: 'Die-cast aluminium', kg: 0.15 });
  const filt = lathe([[0.012, -0.03], [0.028, -0.03], [0.03, -0.027], [0.03, 0.027], [0.028, 0.03], [0.012, 0.03], [0.012, -0.03]], { axis: 'z', segments: 36, closed: true, material: mat.M.airFilterFoam, name: 'filterElement' });
  filt.position.set(0.082, -0.058, D.z.caseHalf - 0.034); // sits in its recess in the case, under the cap
  part('oil_filter', 'Oil filter element', 'cooling', filt, { parent: eng, ex: ex(0.25, -0.2, 0.32), d: 0.3,
    desc: 'Pleated paper cartridge filter (Suzuki 16510-32E00 type) in the right crankcase.', mat: 'Resin-impregnated paper, steel end caps', kg: 0.08, spec: 'Cartridge type' });

  // magneto (generator) cover — left
  const mcOutline = roundedHull([[0, 0, 0.09], [-0.085, 0.07, 0.038]]);
  const mc = caseCover({ outline: mcOutline, depth: -D.z.magCoverOut - D.z.caseHalf, dome: 0.03, side: 'left', material: cover, boltCount: 10 });
  mc.position.z = -D.z.caseHalf;
  const mcBoss = lathe([[0, 0], [0.04, 0], [0.042, -0.003], [0.04, -0.006], [0, -0.006]], { axis: 'z', segments: 48, material: silver, name: 'boss' });
  mcBoss.position.set(0, 0, -(-D.z.magCoverOut - D.z.caseHalf) + 0.004);
  mc.add(mcBoss);
  part('magneto_cover', 'Generator (magneto) cover', 'engine', mc, { parent: eng, ex: ex(0.62, 0.04, -0.62), d: 0.22,
    desc: 'Big round left-hand cover over the flywheel magneto and starter reduction gears; the stator is bolted inside it.', mat: 'Die-cast aluminium, silver lacquer', kg: 1.4 });

  // countershaft sprocket cover — left
  const scOutline = roundedHull([[cs.x, cs.y, 0.05], [cs.x + 0.05, cs.y - 0.06, 0.03], [cs.x - 0.02, cs.y - 0.08, 0.03]]);
  const sc = caseCover({ outline: scOutline, depth: 0.04, dome: 0.012, side: 'left', material: mat.blackPlastic, boltCount: 3 });
  sc.position.z = -D.z.caseHalf;
  part('sprocket_cover', 'Front sprocket cover', 'drivetrain', sc, { parent: eng, ex: ex(0.3, -0.25, -0.5), d: 0.2,
    desc: 'Moulded cover protecting the countershaft sprocket and guiding the chain; also shrouds the clutch-release push rod.', mat: 'Glass-filled nylon', kg: 0.2 });

  // ════════════════ CYLINDER & HEAD ════════════════
  const baseGasket = mesh(plateGeometry(roundedRectPoints(0.15, 0.15, 0.02, 4), 0.0006, { holes: [circlePoints(0.0535, 48)], bevel: 0 }), M.gasket, 'baseGasket');
  baseGasket.rotation.x = -Math.PI / 2; baseGasket.position.y = -0.0006;
  part('cylinder_base_gasket', 'Cylinder base gasket', 'engine', baseGasket, { parent: cylFrame, ex: exU(0.17), d: 0.45,
    desc: 'Metal/fibre gasket sealing the cylinder to the crankcase.', mat: 'Coated steel', kg: 0.02 });

  const cyl = finnedCylinder({ bore: D.bore, height: D.cylHeight, finCount: 10, finDepth: 0.042, finThickness: 0.0042, shape: 'square', taper: 0.07,
    camChainTunnel: 'right', material: silver, linerMaterial: M.castIron });
  part('cylinder', 'Cylinder (finned barrel)', 'engine', cyl, { parent: cylFrame, ex: exU(0.3), d: 0.4,
    desc: 'Air-cooled aluminium barrel with a cast-in iron liner and deep square fins; the cam-chain tunnel runs up the right side. Oil jets from the SACS system cool the piston crown.', mat: 'Cast aluminium, iron liner', kg: 4.1, spec: `${D.bore * 1000} mm bore, ${(D.ctxDisp ?? 644)} cc` });

  const headGasket = mesh(plateGeometry(roundedRectPoints(0.158, 0.158, 0.02, 4), 0.0012, { holes: [circlePoints(0.051, 48), circlePoints(0.007, 12, 0.058, 0.058), circlePoints(0.007, 12, -0.058, 0.058), circlePoints(0.007, 12, 0.058, -0.058), circlePoints(0.007, 12, -0.058, -0.058)], bevel: 0 }), M.gasket, 'headGasket');
  headGasket.rotation.x = -Math.PI / 2; headGasket.position.y = -0.0006;
  part('cylinder_head_gasket', 'Cylinder head gasket', 'engine', headGasket, { parent: headFrame, ex: exU(0.43), d: 0.45,
    desc: 'Multi-layer steel head gasket sealing the combustion chamber.', mat: 'MLS steel', kg: 0.05 });

  const head = cylinderHead({ bore: D.bore, style: 'sohc4v', height: D.headHeight, exhaustPorts: 1, intakePorts: 1, portDia: 0.042, finCount: 7, material: silver, coverMaterial: silver });
  const camCoverMesh = take(head, 'camCover'), capsMesh = take(head, 'caps'), coverBolts = take(head, 'coverBolts'), acorn = take(head, 'acornNuts');
  const ports = head.userData.ports, HS = head.userData.size;
  part('cylinder_head', 'Cylinder head', 'engine', head, { parent: headFrame, ex: exU(0.5), d: 0.4,
    desc: 'Finned SOHC four-valve head with a single exhaust port facing forward and one intake port to the BST40 carburettor; pent-roof chamber, side-mounted spark plug.', mat: 'Cast aluminium alloy', kg: 4.6, spec: 'SOHC, 4 valves, chain-driven cam' });
  const hc = G('headCover', camCoverMesh, coverBolts);
  part('cylinder_head_cover', 'Cam / rocker cover', 'engine', hc, { parent: headFrame, ex: exU(0.98), d: 0.25,
    desc: 'Cylinder-head cover enclosing the camshaft and rocker arms, with four screw caps for valve-clearance adjustment.', mat: 'Cast aluminium', kg: 0.9 });
  part('head_inspection_caps', 'Valve-adjust inspection caps', 'engine', capsMesh, { parent: headFrame, ex: exU(1.06), d: 0.2,
    desc: 'Screw-in caps over the four tappet adjusters plus the cam end caps (IN 0.08–0.13 mm / EX 0.17–0.22 mm clearance).', mat: 'Aluminium', kg: 0.12 });
  part('cylinder_head_nuts', 'Cylinder head nuts', 'hardware', acorn, { parent: headFrame, ex: exU(0.92), d: 0.3,
    desc: 'Four domed nuts on the through-studs clamping head and cylinder to the cases.', mat: 'Chromed steel', kg: 0.1, spec: 'M10, torque 35–40 N·m' });

  // spark plug & cap
  const plug = sparkPlug({ reach: 0.019, hex: 0.016, cap: false });
  plug.position.copy(ports.sparkPlug.pos); plug.quaternion.setFromUnitVectors(V(0, 1, 0), ports.sparkPlug.dir);
  part('spark_plug', 'Spark plug', 'electrical', plug, { parent: headFrame, ex: exU(0.5, 0, 0.0, 0.3), d: 0.35,
    desc: 'NGK DR8EA resistor plug threaded into the right side of the head.', mat: 'Steel shell, alumina insulator', kg: 0.04, spec: 'NGK DR8EA, gap 0.6–0.7 mm' });
  const capG = G('plugCap');
  const capT = lathe([[0, 0], [0.011, 0], [0.012, 0.01], [0.012, 0.045], [0.009, 0.055], [0.0045, 0.06], [0.0045, 0.075], [0, 0.075]], { segments: 24, material: mat.M.rubber });
  capG.add(capT);
  capG.position.copy(ports.sparkPlug.pos).addScaledVector(ports.sparkPlug.dir, 0.018);
  capG.quaternion.setFromUnitVectors(V(0, 1, 0), ports.sparkPlug.dir);
  part('spark_plug_cap', 'Plug cap (suppressor)', 'electrical', capG, { parent: headFrame, ex: exU(0.5, 0, 0.05, 0.42), d: 0.3,
    desc: 'Rubber-booted 5 kΩ suppressor cap on the HT lead.', mat: 'Silicone rubber', kg: 0.03 });

  // ════════════════ VALVETRAIN ════════════════
  const camC = ports.camCenter.clone();
  const camN = b.node('cam', headFrame, camC.toArray()); b.rig.cams.push(camN);
  const rb = 0.016;
  const lobeIn = 97.5, lobeEx = -97.5; // phased so max lift points at each slipper at the spec timing (peaks: IN 465°, EX 255°)
  // valves
  const valveDefs = [
    { kind: 'in', x: -0.0215, z: -0.018, ang: 17 }, { kind: 'in', x: -0.0215, z: 0.018, ang: 17 },
    { kind: 'ex', x: 0.0215, z: -0.017, ang: -17 }, { kind: 'ex', x: 0.0215, z: 0.017, ang: -17 },
  ];
  const vLen = 0.11, springSeat = 0.066, springLen = 0.036;
  const valveTips = { in: [], ex: [] };
  anim.valveSprings = [];
  valveDefs.forEach((vd, i) => {
    const face = V(vd.x, 0.008, vd.z);
    const vn = b.node(`valve_${vd.kind}_${i}`, headFrame, face.toArray());
    vn.rotation.z = vd.ang * DEG;
    (vd.kind === 'in' ? b.rig.intakeValves : b.rig.exhaustValves).push(vn);
    const dir = V(0, 1, 0).applyAxisAngle(V(0, 0, 1), vd.ang * DEG);
    valveTips[vd.kind].push(face.clone().addScaledVector(dir, vLen));
    const isIn = vd.kind === 'in';
    const v = valve({ headDia: isIn ? 0.036 : 0.031, stemDia: 0.0055, length: vLen, material: isIn ? M.stainless : M.heatBlued });
    const side = vd.z > 0 ? 'right' : 'left';
    part(`valve_${vd.kind}_${side}`, `${isIn ? 'Intake' : 'Exhaust'} valve, ${side}`, 'engine', v, { parent: vn,
      ex: exU(0.5, -dir.x * 0.115 * (isIn ? 1 : 1) + (isIn ? -0.03 : 0.03), -dir.y * 0.115, vd.z * 2), d: 0.6,
      desc: isIn ? 'Intake poppet valve; two per cylinder, opened by the forked intake rocker.' : 'Exhaust poppet valve (heat-resistant alloy); two per cylinder.',
      mat: isIn ? 'Heat-treated steel' : 'Austenitic heat-resistant steel', kg: isIn ? 0.042 : 0.038, spec: `${isIn ? 36 : 31} mm head, 5.5 mm stem` });
    // spring set (seat fixed in the head, compressed by the lift)
    const vs = valveSpring({ od: 0.03, wire: 0.0034, coils: 5.5, length: springLen });
    const sn = G('springSeat', vs);
    sn.position.copy(face).addScaledVector(dir, springSeat); sn.rotation.z = vd.ang * DEG;
    part(`valve_spring_${vd.kind}_${side}`, `Valve springs & retainer, ${isIn ? 'intake' : 'exhaust'} ${side}`, 'engine', sn, { parent: headFrame,
      ex: exU(0.5, dir.x * 0.2, dir.y * 0.2, vd.z * 2), d: 0.58,
      desc: 'Inner and outer coil springs with top retainer and split collets closing the valve.', mat: 'Silicon-chrome spring steel', kg: 0.05 });
    anim.valveSprings.push({ spring: vs, node: vn, len: springLen });
  });

  // forked rockers (custom geometry around the pivot)
  anim.rockers = [];
  const rockerRatio = { in: 1.4, ex: 1.4 };
  for (const kind of ['in', 'ex']) {
    const sgn = kind === 'ex' ? 1 : -1;
    const lobeZ = kind === 'in' ? -0.012 : 0.012;
    const K = camC.clone().add(V(sgn * rb * Math.sin(30 * DEG), rb * Math.cos(30 * DEG), 0)); // contact on the base circle
    const tips = valveTips[kind];
    const T = tips[0].clone().add(tips[1]).multiplyScalar(0.5); T.z = 0;
    const dir = V(0, 1, 0).applyAxisAngle(V(0, 0, 1), (kind === 'in' ? 17 : -17) * DEG);
    // pivot: above the K–T line, nearer the valve side
    const mid = K.clone().lerp(T, 0.5);
    const kt = T.clone().sub(K); const nrm = V(-kt.y, kt.x, 0).normalize(); if (nrm.y < 0) nrm.negate();
    const P = K.clone().lerp(T, 0.4).addScaledVector(nrm, 0.007);
    const rn = b.node(`rocker_${kind}`, headFrame, P.toArray());
    const rk = new THREE.Group();
    const k = K.clone().sub(P), t = T.clone().sub(P);
    rk.add(mesh(latheGeometry([[0.0062, -0.016], [0.0095, -0.016], [0.0095, 0.016], [0.0062, 0.016]], { axis: 'z', segments: 24, closed: true }), M.steel));
    // arm to slipper
    const armS = mesh(plateGeometry(roundedHull([[0, 0, 0.0085], [k.x, k.y + 0.003, 0.005]]), 0.012, { holes: [circlePoints(0.0062, 16)], bevel: 0.001 }), M.steel); armS.position.z = lobeZ; rk.add(armS);
    const pad = roundedBox(0.012, 0.004, 0.013, 0.0012, { material: M.chrome }); pad.position.set(k.x, k.y + 0.0015, lobeZ); pad.rotation.z = Math.atan2(k.x, 1) * 0 + (kind === 'ex' ? -0.5 : 0.5); rk.add(pad);
    // arm to the valve-end cross bar
    const tb = t.clone().addScaledVector(dir, 0.012);
    const armV = mesh(plateGeometry(roundedHull([[0, 0, 0.0085], [tb.x, tb.y, 0.006]]), 0.012, { holes: [circlePoints(0.0062, 16)], bevel: 0.001 }), M.steel); rk.add(armV);
    const bar = roundedBox(0.012, 0.01, 0.048, 0.003, { material: M.steel }); bar.position.set(tb.x, tb.y, 0); bar.rotation.z = (kind === 'in' ? 17 : -17) * DEG; rk.add(bar);
    for (const z of [-0.018, 0.018]) {
      const scr = mesh(latheGeometry([[0, 0], [0.0028, 0], [0.0028, 0.022], [0, 0.022]], { segments: 10 }), M.steel);
      scr.position.copy(t).addScaledVector(dir, 0.0005).setZ(z); scr.quaternion.setFromUnitVectors(V(0, 1, 0), dir); rk.add(scr);
      const ln = mesh(latheGeometry([[0, 0], [0.006, 0], [0.006, 0.004], [0, 0.004]], { segments: 6 }), M.zincBolt);
      ln.position.copy(t).addScaledVector(dir, 0.02).setZ(z); ln.quaternion.setFromUnitVectors(V(0, 1, 0), dir); rk.add(ln);
    }
    rn.add(rk);
    const reg = G('rockerPart'); rn.remove(rk); reg.add(rk);
    part(`rocker_arm_${kind}`, `${kind === 'in' ? 'Intake' : 'Exhaust'} rocker arm (forked)`, 'engine', reg, { parent: rn, ex: exU(0.84, sgn * 0.06, 0, 0), d: 0.55,
      desc: `Forked rocker opening both ${kind === 'in' ? 'intake' : 'exhaust'} valves, with screw-and-locknut clearance adjusters.`, mat: 'Forged steel, hardened slipper', kg: 0.09 });
    const armT = Math.abs(t.x * dir.y - t.y * dir.x), armK = Math.abs(k.x);
    anim.rockers.push({ node: rn, sign: kind === 'ex' ? -1 : 1, arm: armT, kind });
    rockerRatio[kind] = armT / Math.max(1e-3, armK);
  }
  const rs = new THREE.Group();
  for (const r of anim.rockers) { const s = mesh(latheGeometry([[0, -0.04], [0.006, -0.04], [0.006, 0.04], [0, 0.04]], { axis: 'z', segments: 14 }), M.steel); s.position.copy(r.node.position); rs.add(s); }
  part('rocker_shafts', 'Rocker shafts', 'engine', rs, { parent: headFrame, ex: exU(0.84, 0, 0, 0.32), d: 0.55, desc: 'Hardened shafts on which the rockers pivot, pressed into the head.', mat: 'Hardened steel', kg: 0.06 });
  const cam = camshaft({ lobes: [{ z: -0.012, angle: lobeIn, lift: ep.valveLiftIn / rockerRatio.in }, { z: 0.012, angle: lobeEx, lift: ep.valveLiftEx / rockerRatio.ex }], baseCircle: rb * 2, length: 0.15, journalDia: 0.024, sprocket: { teeth: 32, z: D.z.camChain } });
  const camSpr = take(cam, 'sprocket');
  part('camshaft', 'Camshaft', 'engine', cam, { parent: camN, ex: exU(0.78, 0, 0, -0.32), d: 0.5,
    desc: 'Single overhead camshaft with one intake and one exhaust lobe, each driving a forked rocker; turns at half crank speed.', mat: 'Chilled cast iron, ground lobes', kg: 0.7, spec: `Lift IN ${(ep.valveLiftIn * 1000).toFixed(1)} / EX ${(ep.valveLiftEx * 1000).toFixed(1)} mm at the valve` });
  part('cam_sprocket', 'Cam sprocket (32T)', 'engine', camSpr, { parent: camN, ex: exU(0.78, 0, 0, 0.3), d: 0.5,
    desc: 'Driven sprocket for the silent cam chain, 2:1 reduction from the crank.', mat: 'Steel', kg: 0.12, spec: '32 teeth' });
  // automatic decompressor (flyweight on the exhaust-cam end)
  const decomp = new THREE.Group();
  decomp.add(mesh(plateGeometry(roundedHull([[0, 0, 0.012], [0.018, 0.012, 0.007]]), 0.004, { holes: [circlePoints(0.005, 12)] }), M.steel));
  const dw = roundedBox(0.012, 0.01, 0.006, 0.002, { material: M.darkSteel }); dw.position.set(0.018, 0.012, 0); decomp.add(dw);
  decomp.position.z = -0.068;
  part('auto_decompressor', 'Automatic decompressor', 'engine', decomp, { parent: camN, ex: exU(0.78, 0, 0, -0.45), d: 0.5,
    desc: 'Centrifugal flyweight on the camshaft that holds an exhaust valve slightly open while cranking for an easy electric start; retracts above ~600 rpm.', mat: 'Steel', kg: 0.03 });


  // ════════════════ CRANK, ROD, PISTON ════════════════
  const ck = crankshaft({ stroke: D.stroke, flywheelDia: 0.148, flywheelWidth: 0.021, pinDia: 0.036, mainDia: 0.038, gap: 0.026, leftLength: 0.1, rightLength: 0.1, primaryTeeth: D.primaryTeeth, camTeeth: 16 });
  const pGear = take(ck, 'primaryGear'), cSpr = take(ck, 'camSprocket');
  ck.rotation.z = -tilt;
  part('crankshaft', 'Crankshaft (pressed-up, full-circle flywheels)', 'engine', ck, { parent: crankN, ex: ex(0.05, -0.26, 0), d: 0.5,
    desc: 'Built-up crank: two full-circle flywheels pressed onto the crank pin, 82 mm stroke. Left end tapered for the magneto rotor, right end splined for the primary and cam-drive gears.', mat: 'Forged steel flywheels, case-hardened pin', kg: 9.5, spec: `${(D.stroke * 1000).toFixed(0)} mm stroke` });
  pGear.position.z = D.z.primary; pGear.rotation.z = -tilt;
  part('primary_drive_gear', `Primary drive gear (${D.primaryTeeth}T)`, 'drivetrain', pGear, { parent: crankN, ex: ex(0.05, -0.26, 0.26), d: 0.5,
    desc: `Crank pinion driving the ${D.primaryDriven}T clutch gear — primary ratio ${D.primaryRatio}.`, mat: 'Case-hardened steel', kg: 0.35, spec: `${D.primaryTeeth}T, module 2.5` });
  cSpr.position.z = D.z.camChain;
  part('cam_drive_sprocket', 'Cam-chain drive sprocket (16T)', 'engine', cSpr, { parent: crankN, ex: ex(0.1, -0.2, 0.2), d: 0.5,
    desc: 'Crank sprocket for the silent cam chain.', mat: 'Steel', kg: 0.05, spec: '16 teeth' });
  const balDrive = gear({ teeth: 34, module: 0.0025, width: 0.012, bore: 0.038, material: M.steel });
  balDrive.position.z = 0.053;
  part('balancer_drive_gear', 'Balancer drive gear (34T)', 'engine', balDrive, { parent: crankN, ex: ex(0.0, -0.32, 0.14), d: 0.5,
    desc: 'Gear on the right crank web driving the balancer shaft 1:1 in the opposite direction.', mat: 'Steel', kg: 0.25, spec: '34T' });
  const brg = new THREE.Group();
  for (const z of [-0.047, 0.047]) { const r = mesh(latheGeometry([[0.019, -0.009], [0.036, -0.009], [0.036, 0.009], [0.019, 0.009]], { axis: 'z', segments: 36, closed: true }), M.steel); r.position.z = z; brg.add(r); }
  part('crank_main_bearings', 'Crank main bearings', 'engine', brg, { parent: eng, ex: ex(0.05, -0.26, 0), d: 0.55, desc: 'Two heavy-duty ball bearings supporting the crankshaft in the cases.', mat: 'Bearing steel', kg: 0.4, spec: '6306-class' });

  const rod = conrod({ length: D.rod, bigEnd: 0.046, smallEnd: 0.022, bigWidth: 0.024, smallWidth: 0.02, beamSection: 'I', material: M.steel });
  part('conrod', 'Connecting rod', 'engine', rod, { parent: conrodN, ex: ex(0, -0.04, 0), d: 0.55,
    desc: 'One-piece forged I-beam rod on a caged needle-roller big end (pressed-up crank).', mat: 'Forged Cr-Mo steel', kg: 0.55, spec: `${(D.rod * 1000).toFixed(0)} mm centres` });
  const bigEnd = mesh(latheGeometry([[0.018, -0.011], [0.023, -0.011], [0.023, 0.011], [0.018, 0.011]], { axis: 'z', segments: 28, closed: true }), M.brass, 'bigEnd');
  part('conrod_big_end_bearing', 'Big-end needle bearing', 'engine', bigEnd, { parent: conrodN, ex: ex(0, -0.04, 0.09), d: 0.6,
    desc: 'Caged needle-roller bearing between the crank pin and the rod big end.', mat: 'Bearing steel, brass cage', kg: 0.05 });

  const pis = piston({ bore: D.bore, compressionHeight: D.compHeight, crown: 'dome', domeHeight: 0.003, rings: 3, pinDia: 0.022 });
  take(pis, 'rings'); const wpin = take(pis, 'wristPin');
  part('piston', 'Piston', 'engine', pis, { parent: pistonN, ex: exU(0.15), d: 0.55,
    desc: 'Cast slipper piston with a mild dome and valve reliefs — 9.5:1 compression; crown cooled by the SACS oil jet.', mat: 'Cast aluminium-silicon alloy', kg: 0.48, spec: `Ø${D.bore * 1000} mm, CR 9.5:1` });
  // separate rings (top, second, oil control)
  const gw = 0.0013, land = 0.0032;
  const ringNames = [['piston_ring_top', 'Top compression ring'], ['piston_ring_second', 'Second compression ring'], ['piston_ring_oil', 'Oil-control ring (3-piece)']];
  ringNames.forEach(([id, nm], i) => {
    const y = D.compHeight - 0.0045 - i * (gw + land) - gw / 2;
    const r = pistonRing({ bore: D.bore - 0.0004, height: i === 2 ? gw * 2 - 0.0002 : gw - 0.0002, radial: 0.0033, material: i === 0 ? M.chrome : M.darkSteel, name: id });
    r.position.y = y;
    part(id, nm, 'engine', r, { parent: pistonN, ex: exU(0.2 + i * 0.022), d: 0.6, desc: i === 2 ? 'Expander with two steel rails scraping oil back down the bore.' : 'Cast-iron/steel compression ring.', mat: i === 0 ? 'Chrome-faced steel' : 'Cast iron', kg: 0.012 });
  });
  part('wrist_pin', 'Wrist (gudgeon) pin', 'engine', wpin, { parent: pistonN, ex: exU(0.15, 0, 0, 0.12), d: 0.6, desc: 'Hollow case-hardened pin, full floating.', mat: 'Case-hardened steel', kg: 0.09, spec: 'Ø22 mm' });
  const clips = new THREE.Group();
  for (const z of [-0.047, 0.047]) { const c = mesh(new THREE.TorusGeometry(0.0105, 0.0009, 6, 20), M.steel); c.position.z = z; clips.add(c); }
  part('piston_circlips', 'Wrist-pin circlips', 'engine', clips, { parent: pistonN, ex: exU(0.15, 0, 0, 0.2), d: 0.62, desc: 'Wire circlips locating the floating wrist pin.', mat: 'Spring steel', kg: 0.002 });

  // ════════════════ CAM CHAIN ════════════════
  head.updateMatrixWorld(true); eng.updateMatrixWorld(true);
  const camInEng = eng.worldToLocal(camN.getWorldPosition(V()));
  const cch = chain({ pitch: 0.00635, roller: 0.0036, innerWidth: 0.0045, frontCenter: [camInEng.x, camInEng.y], frontTeeth: 32, rearCenter: [0, 0], rearTeeth: 16, side: D.z.camChain, material: M.darkSteel, outerMaterial: M.steel });
  part('cam_chain', 'Cam chain (silent type)', 'engine', cch, { parent: eng, ex: ex(0.28, 0.05, 0.18), d: 0.45,
    desc: 'Inverted-tooth silent chain running up the right-side tunnel from the crank to the cam sprocket.', mat: 'Steel', kg: 0.18 });
  anim.camChain = { chain: cch, r: cch.userData.rearPitchRadius };
  // tensioner blade (rear run) & guide (front run)
  const camDir = V(camInEng.x, camInEng.y, 0).normalize();
  const perp = V(-camDir.y, camDir.x, 0); // toward the rear (+90°)
  const L = camInEng.length();
  const blade = (side, mtl) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = 0.18 + 0.64 * (i / 8); const bow = Math.sin(Math.PI * (i / 8)) * 0.006; pts.push(camDir.clone().multiplyScalar(L * t).addScaledVector(perp, side * (0.027 + bow)).setZ(D.z.camChain)); }
    return tube(pts, 0.0035, { material: mtl, radial: 8 });
  };
  part('cam_chain_tensioner', 'Cam-chain tensioner blade & auto-adjuster', 'engine', G('tens', blade(1, mat.blackPlastic), (() => { const t = roundedBox(0.02, 0.035, 0.02, 0.004, { material: silver }); t.position.copy(camDir.clone().multiplyScalar(L * 0.5).addScaledVector(perp, 0.07)).setZ(D.z.camChain); return t; })()), { parent: eng, ex: ex(0.18, 0.05, 0.2), d: 0.45,
    desc: 'Pivoting nylon-faced blade on the slack (rear) run, pushed by the automatic ratchet tensioner bolted to the back of the cylinder.', mat: 'Steel/nylon', kg: 0.12 });
  part('cam_chain_guide', 'Cam-chain guide', 'engine', blade(-1, mat.blackPlastic), { parent: eng, ex: ex(0.4, 0.05, 0.2), d: 0.45,
    desc: 'Fixed guide on the tight (front) run of the cam chain.', mat: 'Nylon', kg: 0.04 });

  // ════════════════ BALANCER, OIL PUMP ════════════════
  const balN = b.node('balancer', eng, D.balancer.toArray());
  const bal = balancerShaft({ length: 0.13, dia: 0.022, weightRadius: 0.04, weightWidth: 0.034, gearTeeth: 34, module: 0.0025 });
  part('balancer_shaft', 'Balancer shaft', 'engine', bal, { parent: balN, ex: ex(0.3, -0.15, 0), d: 0.5,
    desc: 'Gear-driven primary balancer turning at crank speed in the opposite direction, cancelling most of the single\'s primary shake.', mat: 'Steel shaft, cast-iron weight', kg: 1.4 });
  anim.balancer = balN;

  const pumpN = b.node('oilPump', eng, [-0.04, -0.1, 0.06]);
  const pump = oilPump({ dia: 0.042, depth: 0.02, gearTeeth: 24, material: silver });
  part('oil_pump', 'Oil pump (trochoid)', 'cooling', pump, { parent: pumpN, ex: ex(-0.1, -0.3, 0.25), d: 0.45,
    desc: 'Trochoid pump driven from the primary gear; feeds the crank, gearbox, the SACS head/piston jets and the external oil cooler.', mat: 'Aluminium housing, sintered rotors', kg: 0.3 });
  anim.oilPump = pumpN;
  const strainer = mesh(plateGeometry(roundedRectPoints(0.09, 0.04, 0.01, 3), 0.004, { holes: [] }), new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.8, roughness: 0.5, wireframe: false }), 'strainer');
  strainer.rotation.x = -Math.PI / 2; strainer.position.set(-0.03, -0.13, 0);
  part('oil_strainer', 'Sump oil strainer', 'cooling', strainer, { parent: eng, ex: ex(0, -0.36, 0), d: 0.45, desc: 'Mesh pick-up screen in the wet sump.', mat: 'Steel mesh', kg: 0.05 });

  // ════════════════ CLUTCH & PRIMARY ════════════════
  const clN = b.node('clutch', eng, [ms.x, ms.y, 0]); b.rig.clutchBasket = clN;
  anim.clutch = clN;
  const bask = clutchBasket({ od: 0.134, depth: 0.05, slots: 8, gearTeeth: D.primaryDriven, module: D.primaryModule });
  bask.position.z = D.z.clutchBack;
  part('clutch_basket', `Clutch basket & primary driven gear (${D.primaryDriven}T)`, 'drivetrain', bask, { parent: clN, ex: ex(-0.14, 0.22, 0.3), d: 0.4,
    desc: 'Clutch outer with the riveted primary driven gear and rubber shock dampers; free on the mainshaft.', mat: 'Cast aluminium basket, steel gear', kg: 1.6, spec: `${D.primaryDriven}T, primary ${D.primaryRatio}:1` });
  const pack = clutchPack({ plates: 7, od: 0.118, id: 0.088, springs: 5 });
  const fr = G('friction', take(pack, 'frictionCores'), take(pack, 'friction'));
  const stl = take(pack, 'steels'), pp = take(pack, 'pressurePlate'), spr = G('springs', take(pack, 'springs'), take(pack, 'springBolts'));
  const zp = D.z.clutchBack + 0.008;
  for (const o of [fr, stl, pp, spr]) o.position.z += zp;
  const hub = lathe([[0.012, 0], [0.044, 0], [0.044, 0.04], [0.04, 0.042], [0.02, 0.042], [0.012, 0.03]], { axis: 'z', segments: 36, closed: true, material: silver, name: 'hub' });
  hub.position.z = zp - 0.002;
  part('clutch_hub', 'Clutch inner hub', 'drivetrain', hub, { parent: clN, ex: ex(-0.2, 0.27, 0.36), d: 0.45, desc: 'Splined inner hub carrying the steel plates; locked to the mainshaft.', mat: 'Cast aluminium', kg: 0.5 });
  part('clutch_friction_plates', 'Clutch friction plates (×7)', 'drivetrain', fr, { parent: clN, ex: ex(-0.26, 0.32, 0.42), d: 0.45, desc: 'Cork/paper-faced drive plates tabbed into the basket.', mat: 'Aluminium core, paper friction facing', kg: 0.5, spec: '7 plates' });
  part('clutch_steel_plates', 'Clutch steel plates (×6)', 'drivetrain', stl, { parent: clN, ex: ex(-0.32, 0.37, 0.47), d: 0.45, desc: 'Plain driven plates splined to the inner hub.', mat: 'Steel', kg: 0.4 });
  part('clutch_pressure_plate', 'Clutch pressure plate', 'drivetrain', pp, { parent: clN, ex: ex(-0.38, 0.42, 0.52), d: 0.45, desc: 'Clamps the pack under spring load; lifted by the cable-operated release rod.', mat: 'Cast aluminium', kg: 0.35 });
  part('clutch_springs', 'Clutch springs & bolts (×5)', 'drivetrain', spr, { parent: clN, ex: ex(-0.44, 0.47, 0.57), d: 0.45, desc: 'Five coil springs (lighter-action from 2014) providing clamp load.', mat: 'Spring steel', kg: 0.1 });

  // ════════════════ GEARBOX ════════════════
  const ratiosT = [[12, 29], [16, 26], [21, 26], [23, 23], [23, 19]]; // mainshaft / countershaft teeth (1st..5th)
  const gz = [-0.05, 0.03, -0.01, 0.01, -0.03];
  const mainN = b.node('mainshaft', eng, [ms.x, ms.y, 0]); anim.mainshaft = mainN;
  const ctrN = b.node('countershaft', eng, [cs.x, cs.y, 0]); anim.countershaft = ctrN;
  const mainG = gearShaft({ length: 0.2, dia: 0.022, module: 0.0025, gears: ratiosT.map(([m, c], i) => ({ z: gz[i] - 0.035, teeth: m, module: (2 * D.gearCD) / (m + c), width: 0.012, dogs: i === 2 ? 4 : 0 })) });
  mainG.position.z = 0.035;
  part('gearbox_mainshaft', 'Gearbox mainshaft (input) with gears', 'drivetrain', mainG, { parent: mainN, ex: ex(-0.15, -0.22, 0), d: 0.5,
    desc: 'Input shaft driven by the clutch; carries the five mainshaft gears (1st integral, sliding dog gears between).', mat: 'Case-hardened Ni-Cr-Mo steel', kg: 1.5, spec: '5-speed, constant mesh' });
  const ctrG = gearShaft({ length: 0.15, dia: 0.024, module: 0.0025, gears: ratiosT.map(([m, c], i) => ({ z: gz[i] + 0.022, teeth: c, module: (2 * D.gearCD) / (m + c), width: 0.012, dogs: i === 1 ? 4 : 0 })) });
  ctrG.position.z = -0.022;
  part('gearbox_countershaft', 'Gearbox countershaft (output) with gears', 'drivetrain', ctrG, { parent: ctrN, ex: ex(-0.22, -0.28, 0), d: 0.5,
    desc: 'Output shaft carrying the driven gears; its left end exits the case to carry the front sprocket.', mat: 'Case-hardened Ni-Cr-Mo steel', kg: 1.6, spec: `Ratios ${D.ratios.join(' / ')}` });
  const drumN = b.node('shiftDrum', eng, D.shiftDrum.toArray()); anim.shiftDrum = drumN;
  const drum = lathe([[0, -0.055], [0.017, -0.055], [0.017, -0.035], [0.014, -0.033], [0.014, -0.027], [0.017, -0.025], [0.017, 0.005], [0.014, 0.007], [0.014, 0.013], [0.017, 0.015], [0.017, 0.03], [0.014, 0.032], [0.014, 0.038], [0.017, 0.04], [0.017, 0.055], [0, 0.055]], { axis: 'z', segments: 28, material: M.steel, name: 'drum' });
  part('shift_drum', 'Gear-shift drum', 'drivetrain', drum, { parent: drumN, ex: ex(-0.05, -0.28, 0), d: 0.5, desc: 'Grooved drum indexing the three shift forks; neutral switch and detent star on its end.', mat: 'Steel', kg: 0.3 });
  const forks = new THREE.Group();
  for (const [tx, ty, z] of [[ms.x, ms.y, -0.03], [cs.x, cs.y, 0.01], [cs.x, cs.y, -0.042]]) {
    const dx = tx - D.shiftDrum.x, dy = ty - D.shiftDrum.y, l = Math.hypot(dx, dy);
    const f = mesh(plateGeometry(roundedHull([[0, 0, 0.012], [dx * 0.7, dy * 0.7, 0.009], [dx - (dx / l) * 0.026, dy - (dy / l) * 0.026, 0.016]]), 0.004, { holes: [circlePoints(0.0065, 14)], bevel: 0.0008 }), M.steel);
    f.position.set(D.shiftDrum.x, D.shiftDrum.y, z); forks.add(f);
  }
  part('shift_forks', 'Shift forks (×3)', 'drivetrain', forks, { parent: eng, ex: ex(-0.12, -0.26, 0.05), d: 0.5, desc: 'Forks sliding the dog gears, guided by the drum grooves.', mat: 'Forged steel, chromed fingers', kg: 0.15 });
  const shaftSel = bentTube([[-0.175, -0.045, -0.06], [-0.175, -0.045, -0.105]], 0.0065, { material: M.steel });
  part('shift_shaft', 'Gear-shift shaft', 'drivetrain', shaftSel, { parent: eng, ex: ex(-0.05, -0.25, -0.2), d: 0.45, desc: 'Splined selector shaft from the shift lever to the drum ratchet.', mat: 'Steel', kg: 0.15 });

  // ════════════════ FRONT SPROCKET ════════════════
  const fsN = b.node('frontSprocket', eng, [cs.x, cs.y, D.z.sprocket]); b.rig.frontSprocket = fsN;
  const fsp = sprocket({ teeth: D.frontTeeth, thickness: 0.0075, bore: 0.025 });
  part('front_sprocket', `Countershaft sprocket (${D.frontTeeth}T)`, 'drivetrain', fsp, { parent: fsN, ex: ex(-0.15, -0.12, -0.32), d: 0.4,
    desc: 'Final-drive front sprocket on the splined countershaft, retained by a nut and lock washer.', mat: 'Hardened steel', kg: 0.25, spec: `${D.frontTeeth}T, 525 pitch` });

  // ════════════════ STARTER SYSTEM & GENERATOR ════════════════
  const st = starterMotor({ dia: 0.052, length: 0.13 });
  st.rotation.y = Math.PI; st.position.set(-0.115, 0.138, -0.025);
  part('starter_motor', 'Electric starter motor', 'electrical', st, { parent: eng, ex: ex(-0.1, 0.25, -0.3), d: 0.35,
    desc: 'Permanent-magnet starter on top of the crankcase behind the cylinder, driving through reduction gears and a one-way clutch.', mat: 'Steel can, aluminium end caps', kg: 1.9, spec: '12 V, ~0.6 kW' });
  const idler = new THREE.Group();
  const ig1 = gear({ teeth: 38, module: 0.0015, width: 0.008, bore: 0.01, material: M.steel }); ig1.position.set(-0.08, 0.075, -0.09);
  const ig2 = gear({ teeth: 14, module: 0.0015, width: 0.008, bore: 0.01, material: M.steel }); ig2.position.set(-0.08, 0.075, -0.1);
  idler.add(ig1, ig2);
  part('starter_idler_gears', 'Starter reduction / idler gears', 'electrical', idler, { parent: eng, ex: ex(-0.05, 0.18, -0.35), d: 0.45, desc: 'Double idler gear reducing starter speed onto the starter clutch gear.', mat: 'Steel', kg: 0.15 });
  const sclutch = lathe([[0.018, -0.008], [0.05, -0.008], [0.05, 0.008], [0.018, 0.008]], { axis: 'z', segments: 40, closed: true, material: M.darkSteel, name: 'starterClutch' });
  sclutch.position.z = -0.092;
  part('starter_clutch', 'Starter one-way clutch', 'electrical', sclutch, { parent: crankN, ex: ex(0.1, -0.3, -0.27), d: 0.5, desc: 'Sprag-type one-way clutch on the back of the magneto rotor; drives the crank only when the starter turns.', mat: 'Hardened steel', kg: 0.45 });
  const rot = flywheelRotor({ od: 0.13, depth: 0.04, magnets: 8 });
  rot.position.z = -0.132;
  part('flywheel_rotor', 'Magneto flywheel rotor', 'electrical', rot, { parent: crankN, ex: ex(0.15, -0.26, -0.38), d: 0.5,
    desc: 'Steel bell with permanent magnets on the crank taper; doubles as flywheel mass and carries the CDI pickup reluctor.', mat: 'Steel, ferrite magnets', kg: 2.2 });
  const sta = stator({ od: 0.1, poles: 12, width: 0.02 });
  sta.position.z = -0.112;
  part('stator', 'Generator stator', 'electrical', sta, { parent: eng, ex: ex(0.28, -0.12, -0.48), d: 0.5,
    desc: 'Twelve-pole charging stator bolted inside the generator cover (~200 W) plus the ignition pickup coil.', mat: 'Laminated iron, copper windings', kg: 0.8, spec: '3-phase, ~200 W' });

  // case bolts / drain plug (representative hardware)
  const dp = bolt({ d: 0.012, len: 0.015, head: 'flange' }); dp.rotation.x = Math.PI / 2; dp.position.set(-0.02, -0.145, 0.02);
  part('oil_drain_plug', 'Oil drain plug', 'hardware', dp, { parent: eng, ex: ex(0.0, -0.25, 0.15), d: 0.3, desc: 'Magnetic sump drain plug.', mat: 'Steel', kg: 0.03, spec: 'M12, 21 N·m' });

  return { eng, headFrame, cylFrame, camN, ports, HS };
}
