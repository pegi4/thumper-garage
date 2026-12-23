// DR650SE bodywork, fuel & intake, exhaust, cooling (oil cooler), electrics, lights and controls.
import * as THREE from 'three';
import {
  loft, shell, decalPlane, carburetor, airbox, intakeBoot, headerPipe, muffler, exhaustClamp, hose, fuelTap, radiator,
  handlebar, grip, lever, switchHousing, throttleHousing, mirror, headlight, tailLight, turnSignal, gauge, ignitionSwitch,
  battery, regulator, cdiBox, ignitionCoil, wireLoom, horn, numberPlate, footpeg, shiftLever, brakePedal, sidestand,
  skidPlate, cable, tube, bentTube, roundedBox, plate, lathe, latheGeometry, mirrorZ, roundedHull, circlePoints, plateGeometry, bolt, loftRingsGeometry,
} from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, G, at, mesh, worldTo, panelGeometry, DEG, clamp, tailLift, liftPts } from './util.js';
import { buildBodywork } from './bodywork.js';
import { shellFromSections, mergeToMesh, GeoBuilder } from './shapes.js';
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
  const mOut = V(-0.302, 0.846, 0.15).addScaledVector(silDir, 0.017); // CGI: tail at x ≈ −0.285; the inlet joint stays put
  const LC = 0.383;                                  // outlet → inlet joint
  const mf = new THREE.Group(); mf.name = 'silencer';
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const canMat = mat.silencer, capMat = new THREE.MeshStandardMaterial({ color: 0xaeb2b6, metalness: 1, roughness: 0.42 });
  const canBody = lathe([[0.056, 0.03], [0.0585, 0.042], [0.0585, 0.281], [0.056, 0.293]], { segments: 48, material: canMat, name: 'can' });
  // stepped polished end cap: rolled collar, straight step, domed end
  const rearCap = lathe([[0, 0.008], [0.0115, 0.008], [0.0115, -0.004], [0.0145, -0.006], [0.0145, 0.002], [0.036, 0.004], [0.046, 0.009], [0.05, 0.016], [0.0515, 0.026], [0.0565, 0.027], [0.0592, 0.03], [0.0592, 0.036], [0.0585, 0.039]], { segments: 48, material: mat.silencer, name: 'rearCap' });
  const frontCone = lathe([[0.0568, 0.292], [0.052, 0.308], [0.038, 0.331], [0.027, 0.349], [0.0215, 0.357], [0.0215, 0.383], [0, 0.383]], { segments: 40, material: capMat, name: 'frontCone' });
  const outHole = lathe([[0, 0.0085], [0.0115, 0.0085]], { segments: 24, material: M.blackSteel, name: 'outletBore' });
  // rivets around both seams
  const rv = new THREE.Group();
  for (const y of [0.044, 0.287]) for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const r = lathe([[0, 0], [0.0022, 0], [0.0017, 0.0012], [0, 0.0015]], { segments: 8, material: M.stainless }); r.position.set(0.0586 * Math.cos(a), y, 0.0586 * Math.sin(a)); r.quaternion.setFromUnitVectors(V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a))); rv.add(r); }
  // heat cover: bright plate over the outboard-upper flank, its front edge cut diagonally (CGI: (−0.05, 0.757) → (0.03, 0.82)),
  // with three slanted slots through it and three screws
  const cylP = (y, thDeg, r) => V(-r * Math.sin(thDeg * DEG), y, r * Math.cos(thDeg * DEG));
  const hcSecs = [];
  for (let i = 0; i <= 10; i++) {
    const sec = [];
    for (let k = 0; k <= 16; k++) { const th = -25 + (135 * k) / 16, y1 = 0.222 + 0.075 * clamp((th + 25) / 75, 0, 1); sec.push(cylP(0.045 + ((y1 - 0.045) * i) / 10, th, 0.0655)); }
    hcSecs.push(sec);
  }
  const heatCover = mesh(shellFromSections(hcSecs, 0.0018), new THREE.MeshStandardMaterial({ color: 0xc4c7ca, metalness: 1, roughness: 0.3 }), 'heatCover');
  // slot openings, 45 × 8 mm at 45°, drawn as the dark gap behind the plate
  const slots = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const rows = [], n = 14, len = 0.05, hw = 0.004;
    for (let j = 0; j <= n; j++) {
      const q = -1 + (2 * j) / n, a = q * len / 2, cap = Math.min(1, (1 - Math.abs(q)) * len / 2 / hw), w = Math.max(0.0002, hw * Math.sqrt(1 - (1 - cap) ** 2));
      const row = []; for (const s of [-1, 1]) { const dy = 0.707 * (a + s * w), du = 0.707 * (a - s * w); row.push(cylP(0.183 + i * 0.027 + dy, 16 + (du / 0.0659) / DEG, 0.0659)); }
      rows.push(row);
    }
    slots.add(mesh(new GeoBuilder().grid(rows).build(), slotMat, 'slot'));
  }
  const hcBolts = new THREE.Group();
  for (const [y, th] of [[0.07, 8], [0.185, -14], [0.262, 62]]) { const bt = bolt({ d: 0.005, len: 0.008, head: 'allen' }); const t = th * DEG; bt.position.set(-0.0672 * Math.sin(t), y, 0.0672 * Math.cos(t)); bt.quaternion.setFromUnitVectors(V(0, 0, 1), V(-Math.sin(t), 0, Math.cos(t))); hcBolts.add(bt); }
  const mBr = plate(roundedHull([[0, 0.0, 0.016], [-0.07, 0, 0.012]]), 0.006, { bevel: 0.001, material: M.blackSteel, holes: [{ x: -0.07, y: 0, r: 0.0045 }] });
  mBr.position.set(-0.047, 0.203, 0.0);
  mf.add(canBody, rearCap, frontCone, outHole, mergeToMeshLocal(rv, M.stainless, 'rivets'), heatCover, mergeToMeshLocal(slots, slotMat, 'slots'), hcBolts, mBr);
  // can space: +Y along the axis (rear → front), −X = up/out after orientation
  const qAxis = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), silDir);
  const upAfter = V(-1, 0, 0).applyQuaternion(qAxis);
  const roll = Math.atan2(V(0, 1, 0).cross(upAfter).dot(silDir), upAfter.dot(V(0, 1, 0)));
  mf.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(silDir, -roll).multiply(qAxis));
  mf.position.copy(mOut);
  const mIn = mOut.clone().addScaledVector(silDir, LC);
  // Route (CGI): the header drops from the forward-facing port, inboard of the oil cooler, to the low front bend
  // (0.985, 0.395), loops back UP outboard across the clutch cover under the long heat cover; behind the cover the
  // mid-pipe ducks INBOARD of the right rear frame member (hidden in the side view at x 0.52–0.60), runs back at
  // y ≈ 0.62 between the shock and the brake reservoir, reappears under the side cover's lower edge
  // (CGI x 0.16–0.29, y 0.60–0.63) and climbs steeply into the silencer's front cone (CGI x 0.01–0.13, y 0.67–0.745).
  const p4 = V(0.80, 0.585, 0.15);                 // header → mid-pipe slip joint (under the heat cover)
  // side view (CGI): one bend, x 0.985 at y 0.39–0.45, then back and up to the cover at (0.88, 0.555); the front leg runs
  // straight up behind that bend and the oil cooler
  const header = headerPipe([exW, exW.clone().addScaledVector(exD, 0.03), V(0.966, 0.6, 0.008), V(0.978, 0.53, 0.027), V(0.99, 0.46, 0.083), V(0.992, 0.385, 0.112),
    V(0.982, 0.452, 0.146), V(0.945, 0.515, 0.151), V(0.88, 0.558, 0.151), p4], 0.019, { bendRadius: 0.06, tint: false, flange: true, material: mat.bronzePipe });
  part('exhaust_header', 'Exhaust header pipe', 'exhaust', header, { ex: [0.38, -0.06, 0.42], d: 0.1,
    desc: 'Ø38 mm stainless header (14150-32E20) leaving the front of the head, dropping in front of the crankcase and looping back up across the clutch cover; bronze heat tint.', mat: 'Stainless steel (bronze heat-tint)', kg: 1.3, spec: 'Ø38 mm' });
  const midMat = new THREE.MeshStandardMaterial({ color: 0x9c8a72, metalness: 1, roughness: 0.4 }); // straw/bronze heat tint
  const mid = headerPipe([p4, V(0.71, 0.604, 0.142), V(0.645, 0.616, 0.08), V(0.6, 0.622, 0.056), V(0.53, 0.635, 0.056), V(0.44, 0.639, 0.057), V(0.34, 0.641, 0.08),
    V(0.24, 0.642, 0.097), V(0.178, 0.665, 0.108), mIn.clone().addScaledVector(silDir, 0.05), mIn], 0.019, { bendRadius: 0.06, tint: false, flange: false, material: midMat });
  part('exhaust_midpipe', 'Exhaust mid-pipe (header extension)', 'exhaust', mid, { ex: [0.05, 0.12, 0.55], d: 0.12, desc: 'Connecting pipe from the header joint, inboard of the right rear frame member and back under the right side cover to the silencer, slip-jointed at both ends.', mat: 'Stainless steel', kg: 0.9 });
  part('silencer', 'Silencer (muffler)', 'exhaust', mf, { ex: [-0.35, 0.1, 0.55], d: 0.1,
    desc: 'Round polished-stainless silencer with a slotted heat cover, tucked under the right side cover; US-Forest-Service spark arrestor in the tail.', mat: 'Stainless skin, steel core', kg: 4.2, spec: 'Single, right side' });
  const arrestor = new THREE.Group();
  arrestor.add(lathe([[0.0118, -0.002], [0.0142, -0.002], [0.0142, 0.004], [0.0118, 0.004]], { segments: 24, closed: true, material: M.stainless }));
  arrestor.quaternion.copy(mf.quaternion); arrestor.position.copy(mOut);
  part('spark_arrestor', 'Spark arrestor screen', 'exhaust', arrestor, { ex: [-0.7, 0.1, 0.55], d: 0.15, desc: 'Removable spark-arrestor insert in the silencer tail.', mat: 'Stainless mesh', kg: 0.15 });
  // long brushed heat cover over the rising header (14180-32E00): CGI x 0.60–0.89, y 0.55–0.63
  // CGI centreline: level at y 0.612 to x 0.70, then falling to (0.878, 0.557); 40 mm tall, two screws, pressed oval panel
  const hsPts = [[0.884, 0.555, 0], [0.84, 0.572, 0], [0.79, 0.591, 0], [0.74, 0.605, 0], [0.68, 0.613, 0], [0.614, 0.613, 0]];
  const hsMat = new THREE.MeshStandardMaterial({ color: 0xb0b2b4, metalness: 0.9, roughness: 0.4 });
  const hs = shell(hsPts, { width: 0.052, thickness: 0.0018, crown: 0.012, lip: 0.012, lipWidth: 0.25, up: [0, 0, 1], material: hsMat });
  hs.position.z = 0.168;
  const hsG = G('heatShield', hs);
  {
    const q = (hs.userData.path || []).map((p) => p.clone()), N = q.length - 1;
    const zAt = (off) => 0.168 + 0.012 * (1 - (off / 0.026) ** 2);
    const nrm = (i) => { const d = q[Math.min(N, i + 1)].clone().sub(q[Math.max(0, i - 1)]).normalize(); return V(-d.y, d.x, 0); };
    const i0 = Math.round(N * 0.24), i1 = Math.round(N * 0.76), loop = [];
    for (const [a, c, off] of [[i0, i1, 0.0095], [i1, i0, -0.0095]]) for (let i = a; a < c ? i <= c : i >= c; i += a < c ? 1 : -1) { const p = q[i].clone().addScaledVector(nrm(i), off); loop.push(V(p.x, p.y, zAt(off) - 0.0004)); }
    loop.push(loop[0].clone());
    hsG.add(tube(loop, 0.0016, { material: hsMat, radial: 6, name: 'pressedPanel' }));
    for (const k of [0.13, 0.87]) { const p = q[Math.round(N * k)]; const bt = bolt({ d: 0.007, len: 0.01, head: 'allen' }); bt.position.set(p.x, p.y, zAt(0)); hsG.add(bt); }
  }
  part('exhaust_heat_shield', 'Exhaust heat cover', 'exhaust', hsG, { ex: [0.3, 0.12, 0.62], d: 0.05, desc: 'Long brushed-stainless cover with a pressed rib, clamped over the header where it runs back past the cylinder base, protecting the rider\'s right leg.', mat: 'Brushed stainless steel', kg: 0.3 });
  const clamps = new THREE.Group();
  const c1 = exhaustClamp({ dia: 0.044 }); c1.position.copy(mIn); c1.quaternion.setFromUnitVectors(V(0, 0, 1), silDir); clamps.add(c1);
  const c2 = exhaustClamp({ dia: 0.044 }); c2.position.copy(p4); c2.quaternion.setFromUnitVectors(V(0, 0, 1), V(-0.92, 0.3, 0.02).normalize()); clamps.add(c2);
  part('exhaust_clamps', 'Exhaust joint clamps', 'exhaust', clamps, { ex: [0.15, 0.05, 0.7], d: 0.15, desc: 'Band clamps at the header/mid-pipe and mid-pipe/silencer slip joints.', mat: 'Stainless', kg: 0.15 });
  // hard points for the configurator's exhaust slot (src/bikes/dr650se/slots.js), bike-root space
  ctx.refs = { ...(ctx.refs || {}), exhaust: { port: exW.clone(), portDir: exD.clone(), joint: p4.clone(), canInlet: mIn.clone(), canOutlet: mOut.clone(),
    canAxis: silDir.clone(), canRadius: 0.0585, canLength: LC, bracket: (mf.updateMatrixWorld(true), mf.localToWorld(V(-0.047 - 0.07, 0.203, 0))), header, mid } };
  const exG = lathe([[0.02, -0.002], [0.027, -0.002], [0.027, 0.002], [0.02, 0.002]], { segments: 28, closed: true, material: M.copper });
  exG.position.copy(exW); exG.quaternion.setFromUnitVectors(V(0, 1, 0), exD);
  part('exhaust_gasket', 'Exhaust port gasket', 'exhaust', exG, { ex: [0.3, 0.1, 0.2], d: 0.2, desc: 'Crush gasket sealing the header into the port.', mat: 'Copper/graphite', kg: 0.01 });

  // ════════════════ OIL COOLER (SACS) ════════════════
  // CGI: the black finned cooler sits on the right, in front of the cylinder, turned to face forward-right so its
  // fins read face-on from the side (x 0.97–1.06, y 0.55–0.71); a bent-rod guard wraps its outboard face and the
  // header drops inboard behind it.
  // CGI: 0.25 m tall, leaning forward parallel to the downtube, from (0.97…1.03, 0.54) up to (1.06…1.09, 0.79)
  const oc = radiator({ w: 0.094, h: 0.23, d: 0.026, filler: false, material: M.blackCastAlu });
  const ocGuard = new THREE.Group();
  ocGuard.add(bentTube([[-0.054, 0.065, -0.008], [-0.045, 0.075, 0.028], [0.05, 0.068, 0.034], [0.058, 0.0, 0.036], [0.056, -0.108, 0.032], [-0.04, -0.12, 0.028], [-0.054, -0.112, -0.008]], 0.0055, { bendRadius: 0.018, material: M.blackSteel }));
  const ocG = G('oilCooler', oc, ocGuard);
  ocG.rotation.order = 'ZYX'; ocG.rotation.set(0, 0.5, -0.22); ocG.position.set(1.03, 0.678, 0.076);
  ocG.updateMatrixWorld(true);
  const ocAt = (x, y, z) => ocG.localToWorld(V(x, y, z));
  part('oil_cooler', 'Oil cooler & guard', 'cooling', ocG, { ex: [0.45, 0.35, 0], d: 0.1,
    desc: 'Finned oil cooler on the right in front of the cylinder, behind a tubular guard — the "oil" half of Suzuki\'s SACS air/oil cooling.', mat: 'Aluminium core, steel guard', kg: 0.6 });
  const oilIn = E.eng.localToWorld(V(0.115, -0.03, -0.05));
  const oilOut = hW(V(-0.02, 0.06, -0.09));
  const ol1 = hose([oilIn, V(1.0, 0.44, -0.075), V(1.044, 0.495, -0.055), V(1.068, 0.53, 0), V(1.052, 0.55, 0.035), ocAt(0.02, -0.108, 0)], 0.0055, { clamps: true, material: mat.M.rubber });
  const ol2 = hose([ocAt(-0.03, 0.1, -0.013), V(1.005, 0.785, -0.03), V(oilOut.x + 0.05, oilOut.y + 0.03, -0.095), oilOut], 0.0055, { clamps: true, material: mat.M.rubber });
  const banjo = new THREE.Group();
  for (const p of [oilIn, oilOut]) { const bj = lathe([[0, -0.008], [0.011, -0.008], [0.011, 0.008], [0, 0.008]], { axis: 'z', segments: 6, material: M.zincBolt }); bj.position.copy(p); banjo.add(bj); }
  part('oil_cooler_lines', 'Oil cooler lines', 'cooling', G('oilLines', ol1, ol2, banjo), { ex: [0.35, 0.25, -0.38], d: 0.12, desc: 'Rubber oil lines with banjo fittings: pump → cooler → cylinder-head oil gallery (SACS).', mat: 'Rubber, steel banjo fittings', kg: 0.3 });
  const dip = lathe([[0, 0], [0.013, 0], [0.013, 0.012], [0.009, 0.016], [0.009, 0.024], [0, 0.026]], { segments: 18, material: M.blackPlastic });
  dip.position.copy(E.eng.localToWorld(V(-0.19, 0.105, 0.05)));
  part('oil_dipstick', 'Oil filler cap / dipstick', 'cooling', dip, { ex: [-0.1, 0.4, 0.4], d: 0.1, desc: 'Combined filler cap and dipstick on the right crankcase (2.3 L SAE 10W-40).', mat: 'Plastic', kg: 0.03, spec: '2.3 L with filter' });

  // ════════════════ SKID PLATE & CHAIN GUARD ════════════════
  // skid plate
  // CGI: no pan is visible from the side, only the two cradle rails; so a flat 4 mm plate between the rails, under the sump
  const skp = plate([[-0.13, -0.056], [0.1, -0.056], [0.125, -0.04], [0.125, 0.04], [0.1, 0.056], [-0.13, 0.056]], 0.004, { bevel: 0.001, material: mat.satinBlack, name: 'skidPlate', holes: [{ x: 0.005, y: 0.02, r: 0.014 }] });
  skp.rotation.x = Math.PI / 2; skp.position.set(0.8, 0.2695, 0);
  part('skid_plate', 'Engine guard (skid plate)', 'bodywork', skp, { ex: [0, -0.22, 0], d: 0.02, desc: 'Flat under-engine plate between the cradle rails.', mat: 'HDPE', kg: 0.6 });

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
    const head = V(base.x + 0.004, 1.316, s * (Math.abs(base.z) + 0.075));
    const mr = new THREE.Group();
    const stem = bentTube([[base.x, base.y + 0.012, base.z], [base.x, base.y + 0.05, base.z + s * 0.006], [head.x + 0.006, head.y - 0.085, head.z - s * 0.03], [head.x + 0.006, head.y - 0.055, head.z - s * 0.022]], 0.0048, { bendRadius: 0.025, material: M.blackSteel });
    const nutM = lathe([[0.004, 0], [0.008, 0], [0.008, 0.01], [0.004, 0.01]], { segments: 6, closed: true, material: M.zincBolt }); nutM.position.set(base.x, base.y + 0.008, base.z);
    const housing = mirrorHead(0.13, 0.116, 0.02, mat.blackPlastic);
    housing.position.copy(head);
    const glass = plate(roundedHull([[-0.041, 0.048, 0.013], [0.041, 0.048, 0.013], [0.041, -0.048, 0.013], [-0.041, -0.048, 0.013]]), 0.002, { bevel: 0.0004, material: M.chrome, name: 'mirrorGlass' });
    glass.rotation.y = Math.PI / 2; glass.position.set(head.x - 0.0165, head.y, head.z);
    const ball = lathe([[0, -0.009], [0.009, -0.009], [0.009, 0.009], [0, 0.009]], { segments: 12, material: M.blackPlastic }); ball.position.set(head.x + 0.006, head.y - 0.064, head.z - s * 0.022);
    mr.add(stem, nutM, housing, glass, ball);
    worldTo(mr, steer);
    part(`mirror_${s > 0 ? 'right' : 'left'}`, `Mirror, ${s > 0 ? 'right' : 'left'}`, 'controls', mr, { parent: steer, ex: [0.3, 1.05, s * 0.3], d: 0.06, desc: 'Square mirror with rounded corners on a short cranked stem, threaded into the lever perch.', mat: 'ABS housing, glass', kg: 0.25 });
  }
  // knuckle covers (57341-05D10 / 57541-31D20): small open deflectors ahead of the lever perches, inboard of the grips.
  // Size and place estimated from the diagonal CGI (≈ 105 mm wide, 125 mm tall, outer edge swept back).
  for (const s of [-1, 1]) {
    const kc = new THREE.Group();
    const inner = [[1.086, 0.206], [1.13, 0.2], [1.17, 0.202], [1.212, 0.212]], outer = [[1.098, 0.262], [1.13, 0.3], [1.17, 0.306], [1.206, 0.286]];
    // panelGeometry fills (a, b) → height c; here a = z (outward), b = y, c = x (forward), then the axes are swapped
    const xK = (z, y) => 1.05 - 3.2 * Math.max(0, z - 0.2) ** 2 - 2.2 * (y - 1.15) ** 2 - 0.12 * (y - 1.15);
    const geo = panelGeometry([...outer].reverse().map(([y, z]) => [z, y]), [...inner].reverse().map(([y, z]) => [z, y]), xK, { thickness: 0.003, nu: 16, nv: 10, edgeRound: 0.001 });
    const m = mesh(geo, mat.bodyGloss, 'knuckleCover');

    m.geometry = swapXZ(geo, s);
    kc.add(m);
    kc.add(bentTube([[1.043, 1.118, s * 0.218], [1.0, 1.112, s * 0.216], [0.958, 1.138, s * 0.214]], 0.005, { bendRadius: 0.015, material: M.blackSteel, name: 'arm' }));
    worldTo(kc, steer);
    part(`knuckle_cover_${s > 0 ? 'right' : 'left'}`, `Knuckle cover, ${s > 0 ? 'right' : 'left'}`, 'controls', kc, { parent: steer, ex: [0.5, 0.85, s * 0.36], d: 0.05, desc: 'Small moulded deflector ahead of the lever perch, bolted to the perch.', mat: 'Polypropylene', kg: 0.09 });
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
    // CGI: orange block 45 × 50 mm that wraps round the front half of a black body
    const hsg = roundedBox(0.03, 0.044, 0.05, 0.01, { material: M.blackPlastic, name: 'housing' }); hsg.position.set(-0.014, 0, 0.078);
    const lens = roundedBox(0.032, 0.047, 0.054, 0.009, { material: mat.lensOrange, name: 'lens' }); lens.position.set(0.013, 0, 0.078);
    ts.add(stalk, hsg, lens);
    ts.position.set(1.108, 1.062, s * 0.08); if (s < 0) ts.scale.z = -1;
    worldTo(ts, steer);
    part(`turn_signal_front_${s > 0 ? 'right' : 'left'}`, `Front turn signal, ${s > 0 ? 'right' : 'left'}`, 'electrical', ts, { parent: steer, ex: [0.85, 0.45, s * 0.38], d: 0.05, desc: 'Rectangular amber indicator on a flexible rubber stalk beside the headlight cowl.', mat: 'ABS, amber lens', kg: 0.08 });
  }
  {
    // Ø50 mm orange discs on black tabs from the lower clamp, ahead of the gaiters; CGI centre (1.275, 0.83)
    const rf = new THREE.Group(), c = D.toSteer([1.272, 0.83, 0]), m0 = D.toSteer([1.212, 0.888, 0]), zr = D.forkSpacing / 2 + 0.041;
    for (const s of [-1, 1]) {
      const r = mesh(latheGeometry([[0, 0], [0.0235, 0], [0.025, 0.003], [0.023, 0.007], [0, 0.0085]], { segments: 28, axis: 'z' }), mat.lensOrange, 'reflector');
      const ring = mesh(latheGeometry([[0.023, -0.002], [0.028, -0.002], [0.028, 0.005], [0.024, 0.005]], { segments: 28, axis: 'z', closed: true }), M.blackPlastic);
      const holder = G('refl', r, ring);
      holder.position.set(c.x, c.y, s * (zr + 0.003));
      if (s < 0) holder.rotation.y = Math.PI;
      const tab = plate(roundedHull([[m0.x, m0.y, 0.013], [c.x, c.y, 0.022]]), 0.003, { bevel: 0.0006, material: mat.frameSatin, name: 'tab' });
      tab.position.z = s * zr;
      rf.add(holder, tab);
    }
    part('fork_reflectors', 'Fork side reflectors', 'electrical', rf, { parent: steer, ex: [0.7, 0.2, 0], d: 0.06, desc: 'Round orange side reflectors on tabs from the lower fork clamp (North-American lighting requirement).', mat: 'Acrylic reflex lens', kg: 0.04 });
  }
  // cables
  const thrPos = V(0.912, 1.135, 0.26);
  // routing (reference photos): forward from the housing in a loop over the top clamp, down OUTSIDE the right
  // fork tube behind the cowl, past the lower clamp end, then inboard under the shroud to the carb (never over the tank)
  const thrCable = cable([[thrPos.x + 0.03, thrPos.y - 0.03, thrPos.z], [1.0, 1.165, 0.205], [1.046, 1.13, 0.146], [1.062, 1.06, 0.14], [1.068, 0.985, 0.1], [1.05, 0.92, 0.076], [1.02, 0.85, 0.112], [0.93, 0.8, 0.08], [0.86, 0.79, 0.07], [carb.position.x + 0.02, carb.position.y + 0.02, 0.06]], { adjuster: true });
  const thrCable2 = cable([[thrPos.x + 0.03, thrPos.y - 0.045, thrPos.z - 0.01], [1.005, 1.155, 0.198], [1.037, 1.12, 0.154], [1.053, 1.055, 0.147], [1.06, 0.98, 0.111], [1.038, 0.91, 0.09], [1.0, 0.84, 0.092], [0.93, 0.785, 0.088], [0.86, 0.78, 0.075], [carb.position.x + 0.03, carb.position.y + 0.0, 0.06]], {});
  part('throttle_cables', 'Throttle cables (pull & return)', 'fuel', G('thrCables', thrCable, thrCable2), { ex: [0.2, 0.6, 0.35], d: 0.08, desc: 'Push-pull throttle cable pair from the twist-grip to the carburettor pulley.', mat: 'Steel inner, PVC outer', kg: 0.15 });
  const clutchCable = cable([[0.9, 1.135, -0.26], [1.0, 1.165, -0.205], [1.04, 1.13, -0.152], [1.056, 1.06, -0.147], [1.07, 0.985, -0.108], [1.048, 0.915, -0.086], [1.02, 0.85, -0.105], [0.92, 0.74, -0.103], [0.72, 0.58, -0.109]], { adjuster: true });
  part('clutch_cable', 'Clutch cable', 'controls', clutchCable, { ex: [0.2, 0.6, -0.35], d: 0.08, desc: 'Bowden cable from the lever to the release arm on the left crankcase.', mat: 'Steel inner, PVC outer', kg: 0.12 });
  // CGI: the front brake hose arcs over the bar in a tall loop and drops behind the cowl; from there it runs outside the left
  // fork leg (route below the cowl estimated: the photos show the right side only)
  const brakeHose = tube([[0.935, 1.15, 0.17], [0.98, 1.225, 0.158], [1.028, 1.272, 0.11], [1.056, 1.245, 0.03], [1.056, 1.205, -0.07], [1.046, 1.15, -0.129], [1.068, 1.06, -0.1325], [1.106, 1.0, -0.1325], [1.168, 0.9, -0.135], [1.188, 0.85, -0.138], [1.245, 0.74, -0.138], [1.31, 0.61, -0.134], [1.352, 0.5, -0.115]], 0.0045, { material: M.rubber, radial: 8 });
  worldTo(brakeHose, steer);
  part('front_brake_hose', 'Front brake hose', 'brakes', brakeHose, { parent: steer, ex: [0.6, 0.4, -0.2], d: 0.1, desc: 'Rubber hydraulic hose with banjo fittings, guided along the left fork leg.', mat: 'Rubber, steel banjos', kg: 0.15 });
  // CGI: the speedometer cable leaves the right side of the hub, loops back round the tyre and climbs behind the right fork leg
  const speedoCable = cable([[1.466, 0.362, 0.062], [1.4, 0.372, 0.074], [1.29, 0.415, 0.082], [1.2, 0.515, 0.086], [1.16, 0.64, 0.08], [1.14, 0.75, 0.07], [1.108, 0.83, 0.058], [1.084, 0.93, 0.05], [1.1, 1.01, 0.05], [1.115, 1.06, 0.03], [1.1, 1.095, 0.005]], {});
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
  bp.rotation.z = -0.14; // clears the round clutch cover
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
  const rbh = tube([[0.519, 0.418, 0.12], [0.503, 0.432, 0.133], [0.49, 0.468, 0.131], [0.455, 0.487, 0.121], [0.3, 0.449, 0.116], [0.16, 0.424, 0.116], [0.105, 0.44, 0.105], [0.072, 0.44, 0.094]], 0.0042, { material: M.rubber, radial: 8 });
  part('rear_brake_hose', 'Rear brake hose', 'brakes', rbh, { ex: [-0.2, 0.0, 0.45], d: 0.1, desc: 'Hydraulic hose along the top of the right swingarm arm to the rear caliper.', mat: 'Rubber', kg: 0.12 });
  // sidestand
  const ssN = b.node('sidestand', b.root, [0.65, 0.29, -0.104]);
  const ss = mirrorZ(sidestand({ length: 0.33 }));
  part('sidestand', 'Sidestand', 'controls', ss, { parent: ssN, ex: [0.1, -0.15, -0.55], d: 0.05, desc: 'Forged sidestand with return spring and ignition cut-out switch.', mat: 'Forged steel', kg: 0.9 });
  anim.sidestand = ss;

  // ════════════════ ELECTRICS ════════════════
  const bat = battery({ w: 0.15, h: 0.105, d: 0.087 });
  bat.position.set(0.165, 0.722, 0.03); // inboard of the mid-pipe
  part('battery', 'Battery 12 V 8 Ah', 'electrical', bat, { ex: [-0.1, 0.55, 0.5], d: 0.05, desc: 'Sealed maintenance-free battery under the right side cover.', mat: 'Lead-acid, PP case', kg: 3.0, spec: specs?.electrical?.battery ?? '12 V 8 Ah' });
  const cdi = cdiBox({ w: 0.085, h: 0.06, d: 0.024 }); cdi.rotation.y = -Math.PI / 2; cdi.position.set(0.21, 0.74, -0.068);
  part('cdi_unit', 'CDI ignition unit', 'electrical', cdi, { ex: [-0.1, 0.55, -0.5], d: 0.05, desc: 'Digital capacitor-discharge ignition with TPS-based advance map.', mat: 'Potted electronics', kg: 0.25, spec: '10° BTDC @ 1,500 rpm' });
  const reg = regulator(); reg.rotation.y = Math.PI; reg.position.set(0.06, 0.77, -0.077);
  part('regulator_rectifier', 'Regulator / rectifier', 'electrical', reg, { ex: [-0.25, 0.55, -0.5], d: 0.05, desc: 'Finned shunt regulator/rectifier keeping the charging voltage at ~14.5 V.', mat: 'Aluminium heat sink', kg: 0.25 });
  const coil = ignitionCoil({ length: 0.08, dia: 0.032 }); coil.position.set(0.72, 0.8, 0.0); coil.rotation.y = Math.PI;
  part('ignition_coil', 'Ignition coil', 'electrical', coil, { ex: [0.0, 1.0, 0.1], d: 0.05, desc: 'High-tension coil under the tank on the backbone.', mat: 'Epoxy-potted windings', kg: 0.35 });
  const plugW = hW(ports.sparkPlug.pos.clone().addScaledVector(ports.sparkPlug.dir, 0.07));
  const htl = tube([[0.76, 0.8, 0.02], [0.84, 0.81, 0.07], [plugW.x - 0.035, plugW.y + 0.02, plugW.z - 0.012], plugW], 0.0035, { material: M.wire, radial: 8 });
  part('ht_lead', 'HT lead', 'electrical', htl, { ex: [0.05, 0.75, 0.3], d: 0.08, desc: 'High-tension lead from the coil to the plug cap.', mat: 'Silicone-insulated', kg: 0.03 });
  const fuse = roundedBox(0.05, 0.035, 0.03, 0.005, { material: M.blackPlastic }); fuse.position.set(0.3, 0.775, 0.085);
  const relay = roundedBox(0.035, 0.04, 0.03, 0.005, { material: mat.M.greyPlastic }); relay.position.set(0.36, 0.785, 0.09);
  part('fuse_box', 'Fuse box', 'electrical', fuse, { ex: [-0.15, 0.6, 0.55], d: 0.06, desc: 'Blade-fuse box (main 20 A, lights, signal, ignition).', mat: 'Plastic', kg: 0.05 });
  part('starter_relay', 'Starter relay', 'electrical', relay, { ex: [-0.05, 0.62, 0.55], d: 0.06, desc: 'Starter solenoid relay with the main fuse.', mat: 'Plastic, copper', kg: 0.1 });
  const loom = wireLoom([[1.07, 0.93, 0.04], [0.97, 0.905, 0.07], [0.8, 0.855, 0.088], [0.65, 0.82, 0.094], [0.45, 0.8, 0.095], [0.3, 0.78, 0.09]], { wires: 5 });
  part('wiring_loom', 'Main wiring loom', 'electrical', loom, { ex: [0.0, 0.92, 0.0], d: 0.08, desc: 'Main harness along the backbone from the headstock to the electrics under the seat.', mat: 'PVC-insulated copper', kg: 0.8 });
  const hn = horn({ dia: 0.07 }); hn.position.set(1.105, 0.73, -0.06); // not visible on the CGI: behind the left scoop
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
    const hsg = roundedBox(0.03, 0.044, 0.048, 0.01, { material: M.blackPlastic }); hsg.position.set(0.004, 0, 0.082);
    const lens = roundedBox(0.03, 0.046, 0.052, 0.009, { material: mat.lensOrange, name: 'lens' }); lens.position.set(-0.022, 0, 0.082);
    ts.add(stalk, hsg, lens);
    ts.position.set(-0.152, 0.943, s * 0.082); if (s < 0) ts.scale.z = -1;
    part(`turn_signal_rear_${s > 0 ? 'right' : 'left'}`, `Rear turn signal, ${s > 0 ? 'right' : 'left'}`, 'electrical', ts, { ex: [-0.8, 0.6, s * 0.4], d: 0.05, desc: 'Rectangular amber indicator on a flexible rubber stalk from the seat rail.', mat: 'ABS, amber lens', kg: 0.08 });
  }

  return { carb };
}

/** Exchange x and z of a geometry built facing +Z so that it faces +X; `s` = −1 also mirrors it to the left side. */
function swapXZ(geo, s) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, ix = g.index;
  for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getZ(i), p.getY(i), s * p.getX(i)); if (n) n.setXYZ(i, n.getZ(i), n.getY(i), s * n.getX(i)); }
  if (s > 0) for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } // one mirror
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** Mirror housing: h × w rounded square, `d` deep, domed towards the front (+X). */
function mirrorHead(h, w, d, material) {
  const rows = [], n = 40;
  for (const [x, k] of [[-0.016, 0], [-0.016, 0.98], [-0.013, 1], [0, 1], [d * 0.5, 0.94], [d * 0.85, 0.74], [d, 0.4], [d, 0]]) {
    const r = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.42); r.push(V(x, (h / 2) * k * e(q), (w / 2) * k * e(c))); }
    rows.push(r);
  }
  return mesh(loftRingsGeometry(rows, { caps: false }), material, 'mirrorHousing');
}

function take(grp, name) { const c = grp.getObjectByName(name); if (c && c.parent) c.parent.remove(c); return c; }
