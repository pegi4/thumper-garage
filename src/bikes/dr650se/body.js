// DR650SE bodywork, fuel & intake, exhaust, cooling (oil cooler), electrics, lights and controls.
import * as THREE from 'three';
import {
  loft, shell, decalPlane, carburetor, airbox, intakeBoot, headerPipe, muffler, exhaustClamp, hose, fuelTap, radiator,
  handlebar, grip, lever, switchHousing, throttleHousing, mirror, headlight, tailLight, turnSignal, gauge, ignitionSwitch,
  battery, regulator, cdiBox, ignitionCoil, wireLoom, horn, numberPlate, footpeg, shiftLever, brakePedal, sidestand,
  skidPlate, cable, tube, bentTube, roundedBox, plate, lathe, latheGeometry, mirrorZ, roundedHull, circlePoints, plateGeometry, bolt,
} from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, G, at, mesh, worldTo, panelGeometry, DEG, clamp, tailLift, liftPts } from './util.js';
import { buildBodywork } from './bodywork.js';
import { shellFromSections, mergeToMesh } from './shapes.js';
const mergeToMeshLocal = (g, m, n) => mergeToMesh(g, m, n);

export function buildBody(ctx, E, C) {
  const { b, D, part, mat, anim, specs, colorIndex } = ctx;
  const scheme = mat.c;
  const { headFrame, ports } = E;
  const { steer, sa, top } = C;
  b.root.updateMatrixWorld(true);
  const hW = (p) => headFrame.localToWorld(p.clone());
  const hDir = (d) => d.clone().transformDirection(headFrame.matrixWorld);
  const LY = (x, y) => y + tailLift(x);

  // ════════════════ BODYWORK (tank, shrouds, seat, covers, fenders, cowl, tail) ════════════════
  const BW = buildBodywork(ctx, C);
  const pc = mirrorZ(fuelTap());
  pc.position.set(0.77, 0.845, -0.092);
  part('fuel_petcock', 'Fuel petcock (ON/RES/PRI-OFF)', 'fuel', pc, { ex: [0.05, 0.95, -0.3], d: 0.05, desc: 'Vacuum-operated fuel tap on the left of the tank with reserve.', mat: 'Die-cast zinc', kg: 0.15 });

  // ════════════════ CARBURETTOR & INTAKE ════════════════
  const pIn = ports.intake[0];
  const portW = hW(pIn.pos), dW = hDir(pIn.dir).normalize();
  const carb = carburetor({ type: 'cv', bore: 0.04, material: M.castAlu });
  const flowAng = Math.atan2(-dW.y, -dW.x) * 0.55; // carb sits flatter than the port
  carb.rotation.z = flowAng;
  const outL = carb.userData.outlet.pos.clone().applyAxisAngle(V(0, 0, 1), flowAng);
  const inL = carb.userData.inlet.pos.clone().applyAxisAngle(V(0, 0, 1), flowAng);
  const carbOutW = portW.clone().addScaledVector(dW, 0.045);
  carb.position.copy(carbOutW).sub(outL);
  const carbInW = carb.position.clone().add(inL);
  part('carburettor', 'Carburettor — Mikuni BST40 (CV)', 'fuel', carb, { ex: [-0.1, 0.75, 0.45], d: 0.1,
    desc: 'Constant-velocity carburettor: vacuum-lifted piston slide under the dome, butterfly throttle, accelerator-free; throttle-position sensor on the right.', mat: 'Die-cast aluminium', kg: 1.4, spec: specs?.engine?.carb ?? 'Mikuni BST40' });
  const ib = intakeBoot(carbOutW, portW, { r: 0.027, rEnd: 0.026, ribs: 2 });
  part('intake_boot', 'Intake manifold (carb–head boot)', 'fuel', ib, { ex: [0.0, 0.7, 0.32], d: 0.1, desc: 'Rubber-mounted intake manifold clamping the carburettor to the head.', mat: 'Nitrile rubber, steel clamps', kg: 0.25 });
  const ab = airbox({ w: 0.25, h: 0.155, d: 0.17, r: 0.03, outletDia: 0.07, snorkel: true, material: mat.blackPlastic });
  const abOut = ab.userData.outlet.pos.clone();
  const abTarget = V(0.525, 0.755, 0);
  ab.position.copy(abTarget).sub(abOut);
  part('airbox', 'Airbox', 'fuel', ab, { ex: [-0.25, 0.85, 0], d: 0.05, desc: 'Moulded airbox under the seat with a top snorkel; houses the oiled-foam filter on its cage.', mat: 'Polypropylene', kg: 1.1 });
  const abb = intakeBoot(carbInW, abTarget, { r: 0.033, rEnd: 0.035, ribs: 3, via: [[carbInW.x - 0.04, carbInW.y - 0.004, 0]] });
  part('airbox_boot', 'Airbox–carb boot', 'fuel', abb, { ex: [-0.15, 0.78, 0.2], d: 0.08, desc: 'Flexible rubber boot joining the airbox outlet to the carburettor bellmouth.', mat: 'Rubber', kg: 0.2 });
  const filter = roundedBox(0.16, 0.11, 0.1, 0.03, { material: M.airFilterFoam, name: 'filter' });
  filter.position.copy(ab.position).add(V(-0.01, 0, 0));
  part('air_filter', 'Air filter element (oiled foam)', 'fuel', filter, { ex: [-0.25, 1.2, 0.3], d: 0.1, desc: 'Two-stage oiled polyurethane foam element on a wire cage.', mat: 'Polyurethane foam', kg: 0.15 });
  const fl = hose([[pc.position.x, pc.position.y - 0.04, pc.position.z], [0.74, 0.82, -0.06], [carb.position.x + 0.0, carb.position.y - 0.03, -0.04]], 0.0045, { clamps: true, material: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4, transparent: true, opacity: 0.9 }) });
  part('fuel_line', 'Fuel line', 'fuel', fl, { ex: [-0.05, 0.85, -0.25], d: 0.08, desc: 'Petcock-to-carburettor fuel hose with spring clips (plus the vacuum line to the petcock).', mat: 'Nitrile hose', kg: 0.05 });

  // ════════════════ EXHAUST ════════════════
  const pEx = ports.exhaust[0];
  const exW = hW(pEx.pos), exD = hDir(pEx.dir).normalize();
  // Silencer (14310-32E21): round polished-stainless can with a slotted heat cover on its upper-front flank;
  // CGI axis (−0.285, 0.842) → (0.01, 0.766): 14.5° nose-down, z ≈ 0.15 (sourced exhaust outlet).
  const mAng = -14.5 * DEG, mYaw = 5 * DEG;      // nose down 14.5°, front toed in 5° so it tucks under the side cover
  const silDir = V(Math.cos(mAng) * Math.cos(mYaw), Math.sin(mAng), -Math.cos(mAng) * Math.sin(mYaw));
  const mOut = V(-0.302, 0.846, 0.15);
  const mf = new THREE.Group(); mf.name = 'silencer';
  const canMat = mat.silencer, capMat = new THREE.MeshStandardMaterial({ color: 0xaeb2b6, metalness: 1, roughness: 0.42 });
  const canBody = lathe([[0.056, 0.03], [0.0585, 0.042], [0.0585, 0.298], [0.056, 0.31]], { segments: 48, material: canMat, name: 'can' });
  const rearCap = lathe([[0, 0.008], [0.0115, 0.008], [0.0115, 0.002], [0.0145, 0.0], [0.03, 0.003], [0.047, 0.011], [0.055, 0.022], [0.0568, 0.031]], { segments: 48, material: capMat, name: 'rearCap' });
  const frontCone = lathe([[0.0568, 0.309], [0.052, 0.325], [0.038, 0.348], [0.027, 0.366], [0.0215, 0.374], [0.0215, 0.4], [0, 0.4]], { segments: 40, material: capMat, name: 'frontCone' });
  const outHole = lathe([[0, 0.0085], [0.0115, 0.0085]], { segments: 24, material: M.blackSteel, name: 'outletBore' });
  // rivets around both seams
  const rv = new THREE.Group();
  for (const y of [0.036, 0.304]) for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const r = lathe([[0, 0], [0.0022, 0], [0.0017, 0.0012], [0, 0.0015]], { segments: 8, material: M.stainless }); r.position.set(0.0586 * Math.cos(a), y, 0.0586 * Math.sin(a)); r.quaternion.setFromUnitVectors(V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a))); rv.add(r); }
  // slotted heat cover: arc over the outboard-upper flank, y 0.06–0.315 (CGI x −0.255…+0.03), three angled slots
  const hcSecs = [];
  for (let i = 0; i <= 10; i++) {
    const y = 0.06 + 0.255 * (i / 10), sec = [];
    for (let k = 0; k <= 16; k++) { const th = (-25 + (135 * k) / 16) * DEG; sec.push(V(-0.0655 * Math.sin(th), y, 0.0655 * Math.cos(th))); }
    hcSecs.push(sec);
  }
  const hcGeo = shellFromSections(hcSecs, 0.0018);
  const heatCover = mesh(hcGeo, capMat, 'heatCover');
  const slots = new THREE.Group();
  for (let i = 0; i < 3; i++) { const sl = roundedBox(0.006, 0.05, 0.0035, 0.0017, { material: M.blackSteel }); const th = (35 + i * 0) * DEG; sl.position.set(-0.067 * Math.sin(th), 0.215 + i * 0.028, 0.067 * Math.cos(th)); sl.rotation.set(0, -th, 0.0); sl.rotateX(0.5); slots.add(sl); }
  const hcBolts = new THREE.Group();
  for (const [y, th] of [[0.085, 60], [0.29, 60], [0.16, -10]]) { const bt = bolt({ d: 0.005, len: 0.008, head: 'allen' }); const t = th * DEG; bt.position.set(-0.0675 * Math.sin(t), y, 0.0675 * Math.cos(t)); bt.quaternion.setFromUnitVectors(V(0, 0, 1), V(-Math.sin(t), 0, Math.cos(t))); hcBolts.add(bt); }
  const mBr = plate(roundedHull([[0, 0.0, 0.016], [-0.07, 0, 0.012]]), 0.006, { bevel: 0.001, material: M.blackSteel, holes: [{ x: -0.07, y: 0, r: 0.0045 }] });
  mBr.position.set(-0.047, 0.22, 0.0);
  mf.add(canBody, rearCap, frontCone, outHole, mergeToMeshLocal(rv, M.stainless, 'rivets'), heatCover, mergeToMeshLocal(slots, M.blackSteel, 'slots'), hcBolts, mBr);
  // can space: +Y along the axis (rear → front), −X = up/out after orientation
  const qAxis = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), silDir);
  const upAfter = V(-1, 0, 0).applyQuaternion(qAxis);
  const roll = Math.atan2(V(0, 1, 0).cross(upAfter).dot(silDir), upAfter.dot(V(0, 1, 0)));
  mf.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(silDir, -roll).multiply(qAxis));
  mf.position.copy(mOut);
  const mIn = mOut.clone().addScaledVector(silDir, 0.4);
  // Route (CGI): the header drops from the forward-facing port, inboard of the oil cooler, to the low front bend
  // (0.985, 0.395), loops back UP outboard across the clutch cover under the long heat cover; behind the cover the
  // mid-pipe ducks INBOARD of the right rear frame member (hidden in the side view at x 0.52–0.60), runs back at
  // y ≈ 0.62 between the shock and the brake reservoir, reappears under the side cover's lower edge
  // (CGI x 0.16–0.29, y 0.60–0.63) and climbs steeply into the silencer's front cone (CGI x 0.01–0.13, y 0.67–0.745).
  const p4 = V(0.80, 0.588, 0.15);                 // header → mid-pipe slip joint (under the heat cover)
  const header = headerPipe([exW, exW.clone().addScaledVector(exD, 0.03), V(0.985, 0.6, 0.04), V(0.997, 0.47, 0.072), V(0.984, 0.398, 0.11),
    V(0.935, 0.44, 0.136), V(0.885, 0.535, 0.146), p4], 0.019, { bendRadius: 0.045, tint: false, flange: true, material: mat.bronzePipe });
  part('exhaust_header', 'Exhaust header pipe', 'exhaust', header, { ex: [0.38, -0.06, 0.42], d: 0.1,
    desc: 'Ø38 mm stainless header (14150-32E20) leaving the front of the head, dropping in front of the crankcase and looping back up across the clutch cover; bronze heat tint.', mat: 'Stainless steel (bronze heat-tint)', kg: 1.3, spec: 'Ø38 mm' });
  const midMat = new THREE.MeshStandardMaterial({ color: 0x9c8a72, metalness: 1, roughness: 0.4 }); // straw/bronze heat tint
  const mid = headerPipe([p4, V(0.71, 0.604, 0.142), V(0.62, 0.617, 0.088), V(0.53, 0.622, 0.069), V(0.44, 0.62, 0.064), V(0.34, 0.613, 0.094),
    V(0.24, 0.616, 0.112), V(0.178, 0.652, 0.113), mIn.clone().addScaledVector(silDir, 0.05), mIn], 0.019, { bendRadius: 0.06, tint: false, flange: false, material: midMat });
  part('exhaust_midpipe', 'Exhaust mid-pipe (header extension)', 'exhaust', mid, { ex: [0.05, 0.12, 0.55], d: 0.12, desc: 'Connecting pipe from the header joint, inboard of the right rear frame member and back under the right side cover to the silencer, slip-jointed at both ends.', mat: 'Stainless steel', kg: 0.9 });
  part('silencer', 'Silencer (muffler)', 'exhaust', mf, { ex: [-0.35, 0.1, 0.55], d: 0.1,
    desc: 'Round polished-stainless silencer with a slotted heat cover, tucked under the right side cover; US-Forest-Service spark arrestor in the tail.', mat: 'Stainless skin, steel core', kg: 4.2, spec: 'Single, right side' });
  const arrestor = new THREE.Group();
  arrestor.add(lathe([[0.0118, -0.002], [0.0142, -0.002], [0.0142, 0.004], [0.0118, 0.004]], { segments: 24, closed: true, material: M.stainless }));
  arrestor.quaternion.copy(mf.quaternion); arrestor.position.copy(mOut);
  part('spark_arrestor', 'Spark arrestor screen', 'exhaust', arrestor, { ex: [-0.7, 0.1, 0.55], d: 0.15, desc: 'Removable spark-arrestor insert in the silencer tail.', mat: 'Stainless mesh', kg: 0.15 });
  // long brushed heat cover over the rising header (14180-32E00): CGI x 0.60–0.89, y 0.55–0.63
  const hsPts = [[0.9, 0.546, 0], [0.84, 0.573, 0], [0.75, 0.603, 0], [0.66, 0.624, 0], [0.6, 0.633, 0]];
  const hsMat = new THREE.MeshStandardMaterial({ color: 0xc2c6ca, metalness: 1, roughness: 0.36 });
  const hs = shell(hsPts, { width: 0.06, thickness: 0.0018, crown: 0.013, lip: 0.007, lipWidth: 0.25, up: [0, 0, 1], material: hsMat });
  hs.position.z = 0.168;
  const hsG = G('heatShield', hs);
  {
    const q = hs.userData.path || [];
    // pressed rib along the cover + two clamp screws
    const rib = tube(q.slice(2, -2).map((p) => [p.x, p.y + 0.004, 0.1845]), 0.003, { material: hsMat, radial: 8 });
    hsG.add(rib);
    for (const k of [Math.round(q.length * 0.18), Math.round(q.length * 0.82)]) {
      const pp = q[Math.min(q.length - 1, k)];
      const bt = bolt({ d: 0.006, len: 0.01, head: 'allen' }); bt.position.set(pp.x, pp.y - 0.012, 0.183); hsG.add(bt);
    }
  }
  part('exhaust_heat_shield', 'Exhaust heat cover', 'exhaust', hsG, { ex: [0.3, 0.12, 0.62], d: 0.05, desc: 'Long brushed-stainless cover with a pressed rib, clamped over the header where it runs back past the cylinder base, protecting the rider\'s right leg.', mat: 'Brushed stainless steel', kg: 0.3 });
  const clamps = new THREE.Group();
  const c1 = exhaustClamp({ dia: 0.044 }); c1.position.copy(mIn); c1.quaternion.setFromUnitVectors(V(0, 0, 1), silDir); clamps.add(c1);
  const c2 = exhaustClamp({ dia: 0.044 }); c2.position.copy(p4); c2.quaternion.setFromUnitVectors(V(0, 0, 1), V(-0.92, 0.3, 0.02).normalize()); clamps.add(c2);
  part('exhaust_clamps', 'Exhaust joint clamps', 'exhaust', clamps, { ex: [0.15, 0.05, 0.7], d: 0.15, desc: 'Band clamps at the header/mid-pipe and mid-pipe/silencer slip joints.', mat: 'Stainless', kg: 0.15 });
  // hard points for the configurator's exhaust slot (src/bikes/dr650se/slots.js), bike-root space
  ctx.refs = { ...(ctx.refs || {}), exhaust: { port: exW.clone(), portDir: exD.clone(), joint: p4.clone(), canInlet: mIn.clone(), canOutlet: mOut.clone(),
    canAxis: silDir.clone(), canRadius: 0.0585, canLength: 0.4, bracket: (mf.updateMatrixWorld(true), mf.localToWorld(V(-0.047 - 0.07, 0.22, 0))), header, mid } };
  const exG = lathe([[0.02, -0.002], [0.027, -0.002], [0.027, 0.002], [0.02, 0.002]], { segments: 28, closed: true, material: M.copper });
  exG.position.copy(exW); exG.quaternion.setFromUnitVectors(V(0, 1, 0), exD);
  part('exhaust_gasket', 'Exhaust port gasket', 'exhaust', exG, { ex: [0.3, 0.1, 0.2], d: 0.2, desc: 'Crush gasket sealing the header into the port.', mat: 'Copper/graphite', kg: 0.01 });

  // ════════════════ OIL COOLER (SACS) ════════════════
  // CGI: the black finned cooler sits on the right, in front of the cylinder, turned to face forward-right so its
  // fins read face-on from the side (x 0.97–1.06, y 0.55–0.71); a bent-rod guard wraps its outboard face and the
  // header drops inboard behind it.
  const oc = radiator({ w: 0.104, h: 0.182, d: 0.03, filler: false, material: M.blackCastAlu });
  const ocGuard = new THREE.Group();
  ocGuard.add(bentTube([[-0.06, 0.097, -0.01], [-0.045, 0.105, 0.03], [0.058, 0.105, 0.034], [0.062, 0.02, 0.036], [0.062, -0.095, 0.03], [-0.04, -0.097, 0.03], [-0.06, -0.087, -0.01]], 0.0055, { bendRadius: 0.018, material: M.blackSteel }));
  ocGuard.add(bentTube([[0.062, 0.0, 0.036], [-0.05, 0.0, 0.032], [-0.062, 0.0, -0.01]], 0.0045, { bendRadius: 0.012, material: M.blackSteel }));
  const ocG = G('oilCooler', oc, ocGuard);
  ocG.rotation.y = 0.5; ocG.position.set(1.01, 0.648, 0.062);
  part('oil_cooler', 'Oil cooler & guard', 'cooling', ocG, { ex: [0.45, 0.35, 0], d: 0.1,
    desc: 'Finned oil cooler on the right in front of the cylinder, behind a tubular guard — the "oil" half of Suzuki\'s SACS air/oil cooling.', mat: 'Aluminium core, steel guard', kg: 0.6 });
  const oilIn = E.eng.localToWorld(V(0.115, -0.03, -0.05));
  const oilOut = hW(V(-0.02, 0.06, -0.09));
  const ol1 = hose([oilIn, V(1.0, 0.44, -0.075), V(1.0, 0.5, -0.02), V(0.99, 0.565, 0.03)], 0.0055, { clamps: true, material: mat.M.rubber });
  const ol2 = hose([V(0.99, 0.73, 0.03), V(0.985, 0.76, -0.04), V(oilOut.x + 0.05, oilOut.y + 0.03, -0.095), oilOut], 0.0055, { clamps: true, material: mat.M.rubber });
  const banjo = new THREE.Group();
  for (const p of [oilIn, oilOut]) { const bj = lathe([[0, -0.008], [0.011, -0.008], [0.011, 0.008], [0, 0.008]], { axis: 'z', segments: 6, material: M.zincBolt }); bj.position.copy(p); banjo.add(bj); }
  part('oil_cooler_lines', 'Oil cooler lines', 'cooling', G('oilLines', ol1, ol2, banjo), { ex: [0.35, 0.25, -0.38], d: 0.12, desc: 'Rubber oil lines with banjo fittings: pump → cooler → cylinder-head oil gallery (SACS).', mat: 'Rubber, steel banjo fittings', kg: 0.3 });
  const dip = lathe([[0, 0], [0.013, 0], [0.013, 0.012], [0.009, 0.016], [0.009, 0.024], [0, 0.026]], { segments: 18, material: M.blackPlastic });
  dip.position.copy(E.eng.localToWorld(V(-0.19, 0.105, 0.05)));
  part('oil_dipstick', 'Oil filler cap / dipstick', 'cooling', dip, { ex: [-0.1, 0.4, 0.4], d: 0.1, desc: 'Combined filler cap and dipstick on the right crankcase (2.3 L SAE 10W-40).', mat: 'Plastic', kg: 0.03, spec: '2.3 L with filter' });

  // ════════════════ SKID PLATE & CHAIN GUARD ════════════════
  // skid plate
  const skp = skidPlate({ length: 0.34, width: 0.17, frontRise: 0.11, thickness: 0.004, material: mat.blackPlastic });
  skp.position.set(0.8, 0.258, 0);
  part('skid_plate', 'Engine guard (skid plate)', 'bodywork', skp, { ex: [0, -0.22, 0], d: 0.02, desc: 'Under-engine guard bolted to the cradle rails.', mat: 'HDPE', kg: 0.6 });

  // chain guard (on the swingarm)
  const ctop = (x) => 0.43 + (D.ctrWorld.y + 0.038 - 0.43) * (x / D.ctrWorld.x);
  const cgd = shell([[0.36, ctop(0.36) + 0.028, 0], [0.22, ctop(0.22) + 0.026, 0], [0.06, ctop(0.06) + 0.024, 0]], { width: 0.042, thickness: 0.0025, crown: 0.008, lip: 0.009, up: [0, 1, 0], material: mat.blackPlastic });
  cgd.position.set(-D.pivot.x, -D.pivot.y, D.z.sprocket - 0.004);
  part('chain_guard', 'Chain guard', 'bodywork', cgd, { parent: sa, ex: [-0.4, 0.3, -0.5], d: 0.05, desc: 'Black guard over the top chain run on the left swingarm arm.', mat: 'Polypropylene', kg: 0.15 });

  // ════════════════ CONTROLS ════════════════
  const hb = handlebar({ width: 0.84, rise: 0.02, sweep: 0.115, dia: 0.0222, crossbar: false, material: M.blackSteel });
  const barC = top.userData.barCenter ? top.userData.barCenter.clone().add(top.position) : V(0, D.sTop + 0.05, 0);
  hb.position.copy(barC); hb.rotation.z = -D.rake + 0.06;
  const gL = hb.mount(grip({ length: 0.125 }), 'left', 0.125);
  const thr = G('throttle'); const gR = grip({ length: 0.125 }); thr.add(gR);
  const thrM = hb.mount(thr, 'right', 0.125);
  const thH = hb.mount(throttleHousing(), 'right', 0.165);
  const swL = hb.mount(switchHousing({ buttons: 3 }), 'left', 0.17);
  const swR = hb.mount(switchHousing({ buttons: 2 }), 'right', 0.205);
  const brL = hb.mount(lever({ type: 'brake' }), 'right', 0.245, -18);
  const clL = hb.mount(lever({ type: 'clutch' }), 'left', 0.215, -18);
  // detach mounted parts into their own parts (keep transforms in handlebar space)
  const hbParts = [
    [gL, 'grip_left', 'Grip, left', 'Waffle-pattern rubber grip.', 0.1],
    [thrM, 'throttle_grip', 'Throttle tube & grip', 'Twist-grip throttle tube with pull/return cables.', 0.12],
    [thH, 'throttle_housing', 'Throttle housing', 'Two-cable throttle housing.', 0.08],
    [swL, 'switch_left', 'Left switchgear (lights, horn, indicators)', 'Dip switch, horn button and indicator switch; on later models the passing light.', 0.1],
    [swR, 'switch_right', 'Right switchgear (start / kill)', 'Engine-stop switch and starter button.', 0.08],
    [brL, 'front_brake_lever', 'Front brake lever & master cylinder', 'Bar-mounted front brake master cylinder with integral reservoir and adjustable lever.', 0.35],
    [clL, 'clutch_lever', 'Clutch lever & perch', 'Cable clutch lever on a perch with barrel adjuster (lighter pull from 2014).', 0.2],
  ];
  hb.updateMatrixWorld(true);
  hb.position.copy(barC); // (bar group stays in steer space)
  for (const [o] of hbParts) hb.remove(o);
  const mOff = (side) => side;
  part('handlebar', 'Handlebar', 'controls', hb, { parent: steer, ex: [0.25, 0.85, 0], d: 0.05, desc: 'Steel tapered-wall handlebar in the cast risers; 840 mm wide.', mat: 'Steel tube, black', kg: 1.2, spec: '22.2 mm (7/8")' });
  for (const [o, id, nm, desc, kg] of hbParts) {
    const holder = G(id); holder.position.copy(hb.position); holder.rotation.copy(hb.rotation); holder.add(o);
    const sideZ = o.position.z > 0 ? 1 : -1;
    part(id, nm, id.includes('brake') ? 'brakes' : 'controls', holder, { parent: steer, ex: [0.25, 0.85, sideZ * 0.22], d: 0.06, desc, mat: 'Aluminium / plastic / rubber', kg });
  }
  anim.levers = { brake: brL.getObjectByName('blade'), clutch: clL.getObjectByName('blade'), throttle: thrM, throttleQ: thrM.quaternion.clone() };
  // mirrors: tall upright rectangular heads on short stems (CGI: head 1.245–1.375 m, x≈0.93)
  steer.updateMatrixWorld(true);
  for (const s of [-1, 1]) {
    const e = hb.userData.ends[s > 0 ? 'right' : 'left'];
    const pL = e.pos.clone().addScaledVector(e.dir, -0.2);
    const pS = pL.clone().applyEuler(hb.rotation).add(hb.position);
    const base = steer.localToWorld(pS.clone());
    const head = V(base.x + 0.012, 1.31, s * (Math.abs(base.z) + 0.035));
    const mr = new THREE.Group();
    const stem = bentTube([[base.x, base.y + 0.012, base.z], [base.x, base.y + 0.07, base.z + s * 0.012], [head.x + 0.004, head.y - 0.07, head.z]], 0.0048, { bendRadius: 0.025, material: M.blackSteel });
    const nutM = lathe([[0.004, 0], [0.008, 0], [0.008, 0.01], [0.004, 0.01]], { segments: 6, closed: true, material: M.zincBolt }); nutM.position.set(base.x, base.y + 0.008, base.z);
    const housing = roundedBox(0.04, 0.132, 0.088, 0.014, { material: M.blackPlastic, name: 'mirrorHousing' });
    housing.position.copy(head);
    const glass = roundedBox(0.003, 0.116, 0.074, 0.008, { material: M.chrome, name: 'mirrorGlass' });
    glass.position.set(head.x - 0.0205, head.y, head.z);
    const ball = lathe([[0, -0.009], [0.009, -0.009], [0.009, 0.009], [0, 0.009]], { segments: 12, material: M.blackPlastic }); ball.position.set(head.x + 0.004, head.y - 0.068, head.z);
    mr.add(stem, nutM, housing, glass, ball);
    worldTo(mr, steer);
    part(`mirror_${s > 0 ? 'right' : 'left'}`, `Mirror, ${s > 0 ? 'right' : 'left'}`, 'controls', mr, { parent: steer, ex: [0.3, 1.05, s * 0.3], d: 0.06, desc: 'Tall rectangular mirror on a short cranked stem, threaded into the lever perch.', mat: 'ABS housing, glass', kg: 0.25 });
  }
  // speedometer with tell-tale housing
  const sp = gauge({ dia: 0.098, kind: 'speedo', max: 180, label: 'km/h', depth: 0.05 });
  const spH = G('speedo');
  const nrm = V(-0.5, 0.866, 0), upv = V(0.866, 0.5, 0), xv = V(0, 0, 1);
  const bm = new THREE.Matrix4().makeBasis(xv, upv, nrm);
  sp.quaternion.setFromRotationMatrix(bm);
  const lamps = roundedBox(0.03, 0.07, 0.016, 0.004, { material: M.blackPlastic }); lamps.position.set(0.0, 0, 0.063); lamps.quaternion.copy(sp.quaternion);
  const spBody = mesh(latheGeometry([[0, -0.062], [0.05, -0.062], [0.058, -0.05], [0.058, -0.006], [0.0535, -0.003]], { axis: 'z', segments: 32 }), M.blackPlastic); spBody.quaternion.copy(sp.quaternion);
  spH.add(sp, lamps, spBody);
  spH.position.set(1.066, 1.147, 0); // tucked under the hood top edge (the bezel must not poke through the cowl)
  worldTo(spH, steer);
  part('speedometer', 'Speedometer & tell-tales', 'controls', spH, { parent: steer, ex: [0.5, 0.95, 0], d: 0.05, desc: 'Mechanical speedometer/odometer with trip meter and indicator, neutral, high-beam and oil-temp tell-tales.', mat: 'Plastic housing, glass', kg: 0.4, spec: '0–180 km/h' });
  anim.speedo = sp;
  const ign = ignitionSwitch(); ign.position.set(1.06, 1.13, -0.075); ign.rotation.z = -0.5;
  worldTo(ign, steer);
  part('ignition_switch', 'Ignition switch', 'electrical', ign, { parent: steer, ex: [0.45, 0.95, -0.25], d: 0.06, desc: 'Key switch on the instrument bracket (OFF/ON/P).', mat: 'Zinc die-cast, plastic', kg: 0.15 });

  // front turn signals: small rectangular amber units on short stalks either side of the cowl, level with
  // the top clamp (reference photos); round amber side reflectors on the fork tubes below the lower clamp.
  for (const s of [-1, 1]) {
    const ts = new THREE.Group();
    const stalk = mesh(latheGeometry([[0, 0], [0.008, 0], [0.008, 0.004], [0.0055, 0.008], [0.006, 0.055], [0, 0.055]], { segments: 14, axis: 'z' }), M.rubber, 'stalk');
    const hsg = roundedBox(0.05, 0.03, 0.034, 0.007, { material: M.blackPlastic, name: 'housing' }); hsg.position.set(-0.006, 0, 0.071);
    const lens = roundedBox(0.012, 0.026, 0.03, 0.005, { material: M.lensAmber, name: 'lens' }); lens.position.set(0.022, 0, 0.071);
    const back = roundedBox(0.006, 0.02, 0.022, 0.003, { material: M.lensAmber, name: 'sideLens' }); back.position.set(-0.004, 0, 0.089);
    ts.add(stalk, hsg, lens, back);
    ts.position.set(1.128, 1.058, s * 0.08); if (s < 0) ts.scale.z = -1;
    worldTo(ts, steer);
    part(`turn_signal_front_${s > 0 ? 'right' : 'left'}`, `Front turn signal, ${s > 0 ? 'right' : 'left'}`, 'electrical', ts, { parent: steer, ex: [0.85, 0.45, s * 0.38], d: 0.05, desc: 'Rectangular amber indicator on a flexible rubber stalk beside the headlight cowl.', mat: 'ABS, amber lens', kg: 0.08 });
  }
  {
    const rf = new THREE.Group();
    for (const s of [-1, 1]) {
      const r = mesh(latheGeometry([[0, 0], [0.021, 0], [0.022, 0.003], [0.02, 0.007], [0, 0.008]], { segments: 24, axis: 'z' }), M.lensAmber, 'reflector');
      const ring = mesh(latheGeometry([[0.02, -0.002], [0.025, -0.002], [0.025, 0.004], [0.02, 0.004]], { segments: 24, axis: 'z', closed: true }), M.blackPlastic);
      const holder = G('refl', r, ring);
      holder.position.set(D.forkOffset + 0.012, D.sBot - 0.075, s * (D.forkSpacing / 2 + 0.038));
      holder.rotation.set(0, s > 0 ? 0.35 : Math.PI - 0.35, 0);
      rf.add(holder);
    }
    part('fork_reflectors', 'Fork side reflectors', 'electrical', rf, { parent: steer, ex: [0.7, 0.2, 0], d: 0.06, desc: 'Round amber side reflectors clipped to the fork tubes (North-American lighting requirement).', mat: 'Acrylic reflex lens', kg: 0.04 });
  }
  // cables
  const thrPos = V(0.912, 1.135, 0.26);
  // routing (reference photos): forward from the housing in a loop over the top clamp, down OUTSIDE the right
  // fork tube behind the cowl, past the lower clamp end, then inboard under the shroud to the carb (never over the tank)
  const thrCable = cable([[thrPos.x + 0.03, thrPos.y - 0.03, thrPos.z], [1.0, 1.165, 0.205], [1.1, 1.13, 0.142], [1.135, 1.0, 0.138], [1.1, 0.915, 0.142], [1.02, 0.85, 0.112], [0.93, 0.8, 0.08], [0.86, 0.79, 0.07], [carb.position.x + 0.02, carb.position.y + 0.02, 0.06]], { adjuster: true });
  const thrCable2 = cable([[thrPos.x + 0.03, thrPos.y - 0.045, thrPos.z - 0.01], [1.005, 1.155, 0.198], [1.108, 1.12, 0.152], [1.142, 0.995, 0.148], [1.105, 0.905, 0.152], [1.02, 0.84, 0.12], [0.93, 0.785, 0.088], [0.86, 0.78, 0.075], [carb.position.x + 0.03, carb.position.y + 0.0, 0.06]], {});
  part('throttle_cables', 'Throttle cables (pull & return)', 'fuel', G('thrCables', thrCable, thrCable2), { ex: [0.2, 0.6, 0.35], d: 0.08, desc: 'Push-pull throttle cable pair from the twist-grip to the carburettor pulley.', mat: 'Steel inner, PVC outer', kg: 0.15 });
  const clutchCable = cable([[0.9, 1.135, -0.26], [1.0, 1.165, -0.205], [1.1, 1.13, -0.142], [1.135, 1.0, -0.138], [1.1, 0.915, -0.142], [1.02, 0.85, -0.112], [0.92, 0.74, -0.1], [0.72, 0.58, -0.105]], { adjuster: true });
  part('clutch_cable', 'Clutch cable', 'controls', clutchCable, { ex: [0.2, 0.6, -0.35], d: 0.08, desc: 'Bowden cable from the lever to the release arm on the left crankcase.', mat: 'Steel inner, PVC outer', kg: 0.12 });
  // CGI: the front brake hose arcs up in a tall loop above the bar before dropping past the cowl
  const brakeHose = tube([[0.935, 1.15, 0.17], [0.97, 1.225, 0.15], [1.0, 1.265, 0.125], [1.025, 1.235, 0.105], [1.05, 1.12, 0.08], [1.18, 0.9, 0.0], [1.23, 0.84, -0.09], [1.3, 0.67, -0.115], [1.36, 0.5, -0.115]], 0.0045, { material: M.rubber, radial: 8 });
  worldTo(brakeHose, steer);
  part('front_brake_hose', 'Front brake hose', 'brakes', brakeHose, { parent: steer, ex: [0.6, 0.4, -0.2], d: 0.1, desc: 'Rubber hydraulic hose with banjo fittings, guided along the left fork leg.', mat: 'Rubber, steel banjos', kg: 0.15 });
  const speedoCable = cable([[1.46, 0.36, -0.09], [1.38, 0.55, -0.12], [1.25, 0.82, -0.1], [1.14, 1.05, -0.04], [1.1, 1.09, -0.01]], {});
  worldTo(speedoCable, steer);
  part('speedometer_cable', 'Speedometer cable', 'controls', speedoCable, { parent: steer, ex: [0.65, 0.35, -0.3], d: 0.1, desc: 'Drive cable from the front-hub speedo gearbox to the speedometer.', mat: 'Steel inner, PVC outer', kg: 0.1 });

  // footpegs: rider pegs at the sourced point; pillion pegs folded up (as on the CGI / brochure photos)
  for (const s of [-1, 1]) {
    let fp = footpeg({ serrated: true, rubber: false, length: 0.095, width: 0.052 });
    if (s < 0) fp = mirrorZ(fp);
    fp.position.set(D.footpeg.x, D.footpeg.y, s * 0.128);
    part(`footpeg_${s > 0 ? 'right' : 'left'}`, `Rider footpeg, ${s > 0 ? 'right' : 'left'}`, 'controls', fp, { ex: [0.05, 0.25, s * 0.45], d: 0.05, desc: 'Spring-loaded folding footpeg with serrated cleats (rubber insert removed for off-road).', mat: 'Steel, rubber', kg: 0.35 });
    let pp = footpeg({ serrated: true, rubber: false, length: 0.08, width: 0.04 });
    if (s < 0) pp = mirrorZ(pp);
    const ppN = G('ppegFold', pp); ppN.position.set(0.3, 0.52, s * 0.118); ppN.rotation.x = -s * 1.35; ppN.rotation.z = 0.5;
    // pressed bracket hanging from the lower subframe stay (CGI: black triangle x 0.29–0.39, y 0.50–0.64)
    const br = plate([[0.392, 0.613], [0.345, 0.644], [0.29, 0.548], [0.284, 0.507], [0.318, 0.494], [0.365, 0.54]], 0.007, { bevel: 0.0012, material: mat.frame, holes: [{ x: 0.3, y: 0.52, r: 0.005 }, { x: 0.345, y: 0.585, r: 0.013 }] });
    br.position.z = s * 0.116;
    part(`passenger_peg_${s > 0 ? 'right' : 'left'}`, `Passenger footpeg & bracket, ${s > 0 ? 'right' : 'left'}`, 'controls', G('ppeg', ppN, br), { ex: [-0.2, 0.2, s * 0.5], d: 0.05, desc: 'Folding pillion peg (shown folded) on a bracket welded to the subframe stay.', mat: 'Steel', kg: 0.4 });
  }
  // shift lever (left), brake pedal (right)
  const shiftPivot = E.eng.localToWorld(V(-0.175, -0.045, -0.112));
  const sl = mirrorZ(shiftLever({ length: 0.165 }));
  sl.position.copy(shiftPivot); sl.rotation.z = -0.1;
  part('shift_lever', 'Gear-shift lever', 'controls', sl, { ex: [0.15, -0.05, -0.5], d: 0.05, desc: 'Forged shift lever with folding toe peg; 1-N-2-3-4-5.', mat: 'Forged steel', kg: 0.25 });
  anim.shiftLever = sl;
  const bpN = b.node('brakePedal', b.root, [D.footpeg.x + 0.012, D.footpeg.y + 0.002, 0.142]);
  const bp = brakePedal({ length: 0.185 });
  bp.rotation.z = -0.06;
  part('rear_brake_pedal', 'Rear brake pedal', 'brakes', bp, { parent: bpN, ex: [0.15, -0.05, 0.5], d: 0.05, desc: 'Forged pedal pivoting on the right footpeg bracket, pushing the rear master cylinder.', mat: 'Forged steel', kg: 0.4 });
  anim.brakePedal = bpN;
  const rmc = new THREE.Group();
  const cylr = mesh(latheGeometry([[0, 0], [0.011, 0], [0.011, 0.07], [0.008, 0.075], [0, 0.075]], { segments: 16 }), M.blackCastAlu); cylr.position.set(0.535, 0.36, 0.112); cylr.rotation.z = 0.25; rmc.add(cylr);
  const res = mesh(latheGeometry([[0, 0], [0.016, 0], [0.016, 0.04], [0.012, 0.045], [0, 0.045]], { segments: 18 }), new THREE.MeshPhysicalMaterial({ color: 0xd8d2b8, roughness: 0.3, transparent: true, opacity: 0.8 })); res.position.set(0.415, 0.575, 0.1); rmc.add(res);
  rmc.add(tube([[0.42, 0.575, 0.1], [0.46, 0.5, 0.108], [0.51, 0.44, 0.112], [0.52, 0.43, 0.112]], 0.0035, { material: M.rubber, radial: 6 }));
  { const rc = lathe([[0, 0], [0.017, 0], [0.017, 0.008], [0.014, 0.011], [0, 0.011]], { segments: 18, material: new THREE.MeshStandardMaterial({ color: 0xb3121a, roughness: 0.45 }) }); rc.position.set(0.415, 0.62, 0.1); rmc.add(rc); }
  { // cast-alloy reservoir / heel plate bolted between the lower stay and the rear frame member (CGI x 0.385–0.51, y 0.56–0.61)
    const hp = plate([[0.39, 0.607], [0.47, 0.6], [0.515, 0.585], [0.535, 0.555], [0.515, 0.54], [0.465, 0.555], [0.41, 0.57], [0.385, 0.585]], 0.006,
      { bevel: 0.0015, material: new THREE.MeshStandardMaterial({ color: 0x8e9196, metalness: 0.8, roughness: 0.42 }), holes: [{ x: 0.455, y: 0.578, r: 0.009 }] });
    hp.position.z = 0.124; rmc.add(hp);
    for (const [x, y] of [[0.405, 0.59], [0.5, 0.572], [0.43, 0.58]]) { const bt = bolt({ d: 0.006, len: 0.01, head: 'flange' }); bt.position.set(x, y, 0.13); rmc.add(bt); }
  }
  part('rear_master_cylinder', 'Rear brake master cylinder & reservoir', 'brakes', rmc, { ex: [0.1, 0.25, 0.45], d: 0.08, desc: 'Frame-mounted rear master cylinder with remote reservoir (DOT 4).', mat: 'Cast aluminium, PP reservoir', kg: 0.35 });
  const rbh = tube([[0.545, 0.43, 0.115], [0.48, 0.42, 0.13], [0.3, 0.4, 0.132], [0.12, 0.35, 0.128], [0.06, 0.28, 0.1]], 0.0042, { material: M.rubber, radial: 8 });
  part('rear_brake_hose', 'Rear brake hose', 'brakes', rbh, { ex: [-0.2, 0.0, 0.45], d: 0.1, desc: 'Hydraulic hose along the right swingarm arm to the rear caliper.', mat: 'Rubber', kg: 0.12 });
  // sidestand
  const ssN = b.node('sidestand', b.root, [0.65, 0.29, -0.104]);
  const ss = mirrorZ(sidestand({ length: 0.33 }));
  part('sidestand', 'Sidestand', 'controls', ss, { parent: ssN, ex: [0.1, -0.15, -0.55], d: 0.05, desc: 'Forged sidestand with return spring and ignition cut-out switch.', mat: 'Forged steel', kg: 0.9 });
  anim.sidestand = ss;

  // ════════════════ ELECTRICS ════════════════
  const bat = battery({ w: 0.15, h: 0.105, d: 0.087 });
  bat.position.set(0.165, 0.715, 0.035); // inboard of the mid-pipe
  part('battery', 'Battery 12 V 8 Ah', 'electrical', bat, { ex: [-0.1, 0.55, 0.5], d: 0.05, desc: 'Sealed maintenance-free battery under the right side cover.', mat: 'Lead-acid, PP case', kg: 3.0, spec: specs?.electrical?.battery ?? '12 V 8 Ah' });
  const cdi = cdiBox({ w: 0.085, h: 0.06, d: 0.024 }); cdi.rotation.y = -Math.PI / 2; cdi.position.set(0.21, 0.74, -0.085);
  part('cdi_unit', 'CDI ignition unit', 'electrical', cdi, { ex: [-0.1, 0.55, -0.5], d: 0.05, desc: 'Digital capacitor-discharge ignition with TPS-based advance map.', mat: 'Potted electronics', kg: 0.25, spec: '10° BTDC @ 1,500 rpm' });
  const reg = regulator(); reg.rotation.y = Math.PI; reg.position.set(0.06, 0.77, -0.088);
  part('regulator_rectifier', 'Regulator / rectifier', 'electrical', reg, { ex: [-0.25, 0.55, -0.5], d: 0.05, desc: 'Finned shunt regulator/rectifier keeping the charging voltage at ~14.5 V.', mat: 'Aluminium heat sink', kg: 0.25 });
  const coil = ignitionCoil({ length: 0.08, dia: 0.032 }); coil.position.set(0.72, 0.8, 0.0); coil.rotation.y = Math.PI;
  part('ignition_coil', 'Ignition coil', 'electrical', coil, { ex: [0.0, 1.0, 0.1], d: 0.05, desc: 'High-tension coil under the tank on the backbone.', mat: 'Epoxy-potted windings', kg: 0.35 });
  const plugW = hW(ports.sparkPlug.pos.clone().addScaledVector(ports.sparkPlug.dir, 0.07));
  const htl = tube([[0.76, 0.8, 0.02], [0.84, 0.81, 0.07], [plugW.x + 0.02, plugW.y + 0.04, plugW.z + 0.02], plugW], 0.0035, { material: M.wire, radial: 8 });
  part('ht_lead', 'HT lead', 'electrical', htl, { ex: [0.05, 0.75, 0.3], d: 0.08, desc: 'High-tension lead from the coil to the plug cap.', mat: 'Silicone-insulated', kg: 0.03 });
  const fuse = roundedBox(0.05, 0.035, 0.03, 0.005, { material: M.blackPlastic }); fuse.position.set(0.3, 0.775, 0.085);
  const relay = roundedBox(0.035, 0.04, 0.03, 0.005, { material: mat.M.greyPlastic }); relay.position.set(0.36, 0.785, 0.09);
  part('fuse_box', 'Fuse box', 'electrical', fuse, { ex: [-0.15, 0.6, 0.55], d: 0.06, desc: 'Blade-fuse box (main 20 A, lights, signal, ignition).', mat: 'Plastic', kg: 0.05 });
  part('starter_relay', 'Starter relay', 'electrical', relay, { ex: [-0.05, 0.62, 0.55], d: 0.06, desc: 'Starter solenoid relay with the main fuse.', mat: 'Plastic, copper', kg: 0.1 });
  const loom = wireLoom([[1.07, 0.93, 0.04], [0.97, 0.905, 0.07], [0.8, 0.855, 0.088], [0.65, 0.82, 0.094], [0.45, 0.8, 0.095], [0.3, 0.78, 0.09]], { wires: 5 });
  part('wiring_loom', 'Main wiring loom', 'electrical', loom, { ex: [0.0, 0.92, 0.0], d: 0.08, desc: 'Main harness along the backbone from the headstock to the electrics under the seat.', mat: 'PVC-insulated copper', kg: 0.8 });
  const hn = horn({ dia: 0.07 }); hn.position.set(1.105, 0.73, 0.055);
  part('horn', 'Horn', 'electrical', hn, { ex: [0.5, 0.2, 0.3], d: 0.05, desc: '12 V disc horn on the front of the frame.', mat: 'Steel', kg: 0.3 });
  // tail lamp: square red lamp at the top of the stay (CGI: x −0.336…−0.276, y 0.936…1.013)
  const tl = new THREE.Group();
  // CGI: the lens wraps round the sides, so the lamp reads as a red block x −0.337…−0.279, y 0.938…1.012
  const tlHousing = roundedBox(0.03, 0.078, 0.104, 0.008, { material: mat.blackPlastic }); tlHousing.position.set(-0.27, 0.975, 0);
  const tlLens = roundedBox(0.058, 0.074, 0.11, 0.009, { material: new THREE.MeshPhysicalMaterial({ color: 0xa8101a, roughness: 0.18, metalness: 0, emissive: 0x2a0204, clearcoat: 1, transmission: 0 }) });
  tlLens.position.set(-0.308, 0.975, 0);
  // prismatic reflector lines moulded into the lens back and sides
  const prism = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const r = roundedBox(0.002, 0.003, 0.098, 0.0012, { material: mat.reflectorRed }); r.position.set(-0.3375, 0.95 + i * 0.01, 0); prism.add(r);
    for (const z of [-1, 1]) { const q = roundedBox(0.048, 0.003, 0.002, 0.0009, { material: mat.reflectorRed }); q.position.set(-0.309, 0.95 + i * 0.01, z * 0.0555); prism.add(q); }
  }
  tl.add(tlHousing, tlLens, mergeToMesh(prism, mat.reflectorRed, 'prism'));
  part('taillight', 'Tail / brake lamp', 'electrical', tl, { ex: [-0.95, 0.75, 0], d: 0.05, desc: 'Square tail/brake lamp (5/21 W) on the moulded stay.', mat: 'PMMA lens, ABS housing', kg: 0.3, spec: '12 V 5/21 W' });
  for (const s of [-1, 1]) {
    const ts = new THREE.Group();
    const stalk = mesh(latheGeometry([[0, 0], [0.008, 0], [0.008, 0.004], [0.0055, 0.008], [0.006, 0.06], [0, 0.06]], { segments: 14, axis: 'z' }), M.rubber, 'stalk');
    // CGI: amber lens block x −0.19…−0.155, y 0.925…0.962 with the black body ahead of it
    const hsg = roundedBox(0.028, 0.034, 0.03, 0.006, { material: M.blackPlastic }); hsg.position.set(0.009, 0, 0.074);
    const lens = roundedBox(0.036, 0.038, 0.034, 0.006, { material: M.lensAmber }); lens.position.set(-0.02, 0, 0.074);
    ts.add(stalk, hsg, lens);
    ts.position.set(-0.152, 0.943, s * 0.082); if (s < 0) ts.scale.z = -1;
    part(`turn_signal_rear_${s > 0 ? 'right' : 'left'}`, `Rear turn signal, ${s > 0 ? 'right' : 'left'}`, 'electrical', ts, { ex: [-0.8, 0.6, s * 0.4], d: 0.05, desc: 'Rectangular amber indicator on a flexible rubber stalk from the seat rail.', mat: 'ABS, amber lens', kg: 0.08 });
  }

  return { carb };
}

function take(grp, name) { const c = grp.getObjectByName(name); if (c && c.parent) c.parent.remove(c); return c; }
