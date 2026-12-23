// Honda XR650R engine unit: RE01E 649 cc liquid-cooled SOHC 4-valve dry-sump single, 5-speed gearbox,
// gear-driven balancer, kick start only. All coordinates in ENGINE-group space (origin = crank centre,
// +X forward, +Y up, +Z right). The cylinder frame `cyl` is tilted 13° forward.
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, D2R, mk, group, take, M4, mergeGeos, stdMat } from './util.js';

export function buildEngine(ctx) {
  const { b, L, C } = ctx;
  const add = ctx.add;
  const tilt = L.tilt;
  const ax = V(Math.sin(tilt), Math.cos(tilt), 0); // cylinder axis in engine/bike space
  const AX = (k, extra = [0, 0, 0]) => [ax.x * k + extra[0], ax.y * k + extra[1], extra[2]];

  const engine = b.node('engine', b.root, L.crank.toArray());
  b.rig.engine = engine;
  const cyl = b.node('cylFrame', engine);
  cyl.rotation.z = -tilt;

  const caseMat = stdMat('xr650r:case', { color: 0xb9bcbd, metalness: 0.75, roughness: 0.5 });
  const coverMat = stdMat('xr650r:cover', { color: 0xc3c6c8, metalness: 0.8, roughness: 0.42 });
  const blockMat = stdMat('xr650r:block', { color: 0xc0c3c5, metalness: 0.8, roughness: 0.48 });

  const R = L.stroke / 2, rod = L.rod, bore = L.bore;
  const deck = L.deck;                // cylinder deck height above crank (along axis)
  const h0 = deck + 0.0012;           // head gasket face → head origin

  // ── engine params for pose() ──
  const e = b.engineParams;
  e.crankCenter.set(0, 0, 0);
  e.cylinderAxis.copy(ax);
  e.stroke = L.stroke;
  e.rodLength = rod;
  e.valveLiftIn = (ctx.S?.engine?.valve_lift_in_mm ?? 9.5) / 1000;
  e.valveLiftEx = (ctx.S?.engine?.valve_lift_ex_mm ?? 9.0) / 1000;
  // XR650R timing (service manual): IVO 15° BTDC, IVC 45° ABDC, EVO 45° BBDC, EVC 15° ATDC.
  // Crank 0° = TDC COMPRESSION (contract + EngineSim): power 0–180, exhaust 180–360, overlap TDC at 360,
  // intake 360–540, compression 540–720 → both valves shut around 0°.
  e.ivo = 345; e.ivc = 585; e.evo = 135; e.evc = 375;

  // ════════════════════ CRANKCASES & COVERS ════════════════════
  const caseOutline = [[0.16, -0.035], [0.15, 0.025], [0.094, 0.077], [-0.05, 0.111], [-0.125, 0.104], [-0.185, 0.065], [-0.2, 0.0], [-0.185, -0.075], [-0.1, -0.118], [0.05, -0.125], [0.135, -0.095]];
  const caseL = P.crankcaseHalf({ outline: caseOutline, depth: 0.075, side: 'left', material: caseMat, rimRadius: 0.016,
    bosses: [{ x: L.countershaft.x, y: L.countershaft.y, r: 0.026, h: 0.006 }, { x: 0, y: 0, r: 0.03, h: 0.004 }, { x: -0.06, y: -0.075, r: 0.012, h: 0.012 }] });
  add({ id: 'crankcase_left', name: 'Left crankcase half', group: 'engine', object: caseL, parent: engine, explode: [0, -0.04, -0.3], explodeDelay: 0.32,
    info: { desc: 'Left half of the vertically split aluminium crankcase. Carries the left main bearing, countershaft bearing, gear-shift spindle and the stator cover. Dry-sump: no oil is stored in the cases.', material: 'Die-cast aluminium alloy', massKg: 4.6, spec: 'Vertically split, 75 mm deep' } });
  const caseR = P.crankcaseHalf({ outline: caseOutline, depth: 0.065, side: 'right', material: caseMat, rimRadius: 0.016,
    bosses: [{ x: L.mainshaft.x, y: L.mainshaft.y, r: 0.024, h: 0.004 }, { x: L.kickshaft.x, y: L.kickshaft.y, r: 0.018, h: 0.006 }] });
  add({ id: 'crankcase_right', name: 'Right crankcase half', group: 'engine', object: caseR, parent: engine, explode: [0, -0.04, 0.12], explodeDelay: 0.32,
    info: { desc: 'Right crankcase half: right main bearing, mainshaft bearing, oil-pump and balancer bores, kick-start spindle boss. The primary drive and clutch live in the chamber closed by the clutch cover.', material: 'Die-cast aluminium alloy', massKg: 4.3, spec: 'Vertically split, 65 mm deep' } });

  // Clutch cover (right) — big domed cover over clutch, primary, kick idler; water pump body below.
  const ccOut = P.roundedHull([[L.mainshaft.x, L.mainshaft.y, 0.08], [0.0, -0.005, 0.06], [L.kickshaft.x, L.kickshaft.y, 0.032], [0.06, -0.07, 0.04]], null, 12);
  // Realism review: on the real bike only the ROUND outer clutch cover (embossed HONDA) is the champagne /
  // gold-tinted casting; the big right crankcase cover around it is plain silver die-cast with two small round
  // caps ahead of the clutch (oil-filter cover above, water-pump/strainer cap below) — studio + 2003 photos.
  const clutchCoverMat = stdMat('xr650r:clutchCover', { color: 0xbdb196, metalness: 0.72, roughness: 0.44 });
  const cc = P.caseCover({ outline: ccOut, depth: 0.068, dome: 0.03, side: 'right', material: coverMat, flange: 0.009 });
  cc.position.z = 0.065;
  {
    const ccZ = 0.065 + 0.068 - 0.006; // just under the crown of the big cover
    const rc = P.caseCover({ outline: P.circlePoints(0.079, 56, L.mainshaft.x - 0.008, L.mainshaft.y - 0.004), depth: 0.076, dome: 0.024, flange: 0.006, flangeT: 0.005, boltCount: 7, side: 'right', material: clutchCoverMat });
    rc.position.z = 0.069; // drum rises from the gasket flange, crown ≈ 12 mm proud of the big cover
    // cast "HONDA" wordmark (slightly darker, embossed look) on the outer clutch cover
    const word = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.025), (() => {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
      const c = cv.getContext('2d');
      c.clearRect(0, 0, 512, 128);
      c.font = '700 84px "Times New Roman", Georgia, serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 6; c.strokeStyle = 'rgba(255,250,235,0.55)'; c.strokeText('HONDA', 258, 68);
      c.fillStyle = 'rgba(70,62,48,0.85)'; c.fillText('HONDA', 256, 64);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    })());
    word.name = 'clutchCoverWordmark';
    word.position.set(L.mainshaft.x - 0.008, L.mainshaft.y - 0.004, 0.076 + 0.0012);
    rc.add(word);
    cc.add(rc);
    // oil-filter cover + lower cap on the front of the right cover
    const capG = [];
    for (const [x, y, r] of [[0.03, 0.022, 0.032], [0.022, -0.05, 0.024]]) {
      capG.push([P.latheGeometry([[0, 0.026], [r * 0.8, 0.026], [r, 0.02], [r, 0], [0, 0]], { segments: 40, axis: 'z', creaseAngle: 40 }), M4([x, y, ccZ - 0.016])]);
      for (let i = 0; i < 3; i++) { const a = 0.5 + (i / 3) * Math.PI * 2; capG.push([P.boltHeadGeometry(0.0055, 'flange'), M4([x + Math.cos(a) * (r + 0.006), y + Math.sin(a) * (r + 0.006), ccZ - 0.003])]); }
    }
    cc.add(mk(mergeGeos(capG), coverMat, 'filterCovers'));
  }
  add({ id: 'clutch_cover', name: 'Clutch cover (right crankcase cover)', group: 'engine', object: cc, parent: engine, explode: [0, 0.02, 0.62], explodeDelay: 0.22,
    info: { desc: 'Large right-side cover enclosing the primary drive, wet clutch and kick-start idler; carries the clutch lifter arm, oil-filter chamber and the water-pump housing.', material: 'Die-cast aluminium', massKg: 1.9, spec: 'Gasket-sealed, 11 × M6 flange bolts' } });

  // Stator (magneto) cover — left
  const scOut = P.roundedHull([[0, 0, 0.074], [-0.03, 0.03, 0.05], [0.04, -0.05, 0.035]], null, 12);
  const sc = P.caseCover({ outline: scOut, depth: 0.05, dome: 0.024, side: 'left', material: coverMat });
  sc.position.z = -0.075;
  add({ id: 'stator_cover', name: 'Stator / magneto cover (left)', group: 'engine', object: sc, parent: engine, explode: [0, 0.02, -0.6], explodeDelay: 0.22,
    info: { desc: 'Left crankcase cover over the AC generator. The stator and ignition pulse generator are bolted inside it; two plugs give access to the crank nut and timing mark.', material: 'Die-cast aluminium', massKg: 1.1, spec: 'Houses 12-pole stator' } });

  // Timing-hole plugs (hardware)
  const tp = new THREE.Group();
  for (const [x, y, r] of [[0.0, 0.0, 0.016], [0.035, 0.04, 0.011]]) {
    const p = P.lathe([[0, 0], [r, 0], [r, 0.004], [r * 0.6, 0.006], [0, 0.0062]], { axis: 'z', material: M.zincBolt });
    p.rotation.y = Math.PI; p.position.set(x, y, -0.075 - 0.05 - 0.0005);
    tp.add(p);
  }
  add({ id: 'timing_plugs', name: 'Crank-hole & timing-hole caps', group: 'hardware', object: tp, parent: engine, explode: [0, 0, -0.75], explodeDelay: 0.2,
    info: { desc: 'Screw-in caps in the stator cover: the large one exposes the crank-rotor nut (turn the engine to TDC for valve adjustment), the small one the T/F timing marks.', material: 'Aluminium / O-ring', massKg: 0.04, spec: 'M30 & M14 thread' } });

  // ════════════════════ CYLINDER & HEAD ════════════════════
  const cylH = deck - L.cylBase;
  const cylinder = P.liquidCylinder({ bore, height: cylH, wall: 0.017, hoseSide: 'front', material: blockMat });
  cylinder.position.y = L.cylBase;
  add({ id: 'cylinder', name: 'Cylinder (water-jacketed)', group: 'engine', object: cylinder, parent: cyl, explode: AX(0.45), explodeDelay: 0.38,
    info: { desc: 'Liquid-cooled aluminium cylinder with a cast-in water jacket (no cooling fins) and a pressed-in cast-iron liner. Coolant enters through the front spigot from the water pump.', material: 'Cast aluminium + cast-iron sleeve', massKg: 3.2, spec: `${(bore * 1000).toFixed(0)} mm bore, 649 cc` } });
  const gasketGeo = (od, th) => P.plateGeometry(P.roundedRectPoints(od, od, 0.02, 4), th, { holes: [P.circlePoints(bore / 2 + 0.001, 48), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => P.circlePoints(0.0055, 12, sx * 0.055, sz * 0.055))], bevel: 0 });
  const bg = mk(gasketGeo(0.144, 0.0008).rotateX(-Math.PI / 2), M.gasket, 'baseGasket');
  bg.position.y = L.cylBase + 0.0004;
  add({ id: 'base_gasket', name: 'Cylinder base gasket', group: 'engine', object: bg, parent: cyl, explode: AX(0.42), explodeDelay: 0.42,
    info: { desc: 'Paper/composite gasket sealing the cylinder to the crankcase.', material: 'Composite', massKg: 0.01, spec: '0.8 mm' } });
  const hg = mk(gasketGeo(0.15, 0.0012).rotateX(-Math.PI / 2), M.steel, 'headGasket');
  hg.position.y = deck + 0.0006;
  add({ id: 'head_gasket', name: 'Cylinder head gasket (MLS)', group: 'engine', object: hg, parent: cyl, explode: AX(0.47), explodeDelay: 0.42,
    info: { desc: 'Multi-layer steel head gasket with fire ring around the 100 mm bore and water-jacket transfer holes.', material: 'Multi-layer steel', massKg: 0.05, spec: '1.2 mm compressed' } });

  const head = P.cylinderHead({ bore, style: 'sohc4v', fins: false, height: 0.105, camCover: false, exhaustPorts: 2, intakePorts: 1, portDia: 0.052, material: blockMat });
  head.position.y = h0;
  add({ id: 'cylinder_head', name: 'Cylinder head', group: 'engine', object: head, parent: cyl, explode: AX(0.5), explodeDelay: 0.36,
    info: { desc: 'Liquid-cooled SOHC four-valve head (conventional parallel-valve layout, not RFVC). Two exhaust ports forward (one stainless head pipe each, fiche F-17), single intake port to the 42 mm Keihin. Coolant leaves at the front-top outlet.', material: 'Cast aluminium alloy, sintered valve seats', massKg: 4.8, spec: 'SOHC 4-valve, CR 10.0:1' } });
  const ports = head.userData.ports;
  const hS = head.userData.size; // ≈ bore + 0.07
  const hBody = 0.105 * 0.62;

  // coolant outlet spigot on the head front-top (part of head casting, separate small part for clarity)
  const outlet = P.lathe([[0.008, 0], [0.012, 0], [0.012, 0.03], [0.0135, 0.033], [0.012, 0.036], [0.012, 0.042], [0.008, 0.042], [0.008, 0]], { closed: true, material: blockMat });
  outlet.position.set(hS * 0.3, hBody * 0.8, 0.03);
  outlet.quaternion.setFromUnitVectors(V(0, 1, 0), V(0.7, 0.55, 0.45).normalize());
  add({ id: 'coolant_outlet', name: 'Head coolant outlet neck', group: 'cooling', object: outlet, parent: head, explode: [0.06, 0.05, 0.06], explodeDelay: 0.5,
    info: { desc: 'Coolant outlet on the front of the head; feeds the Y-piece to both radiators. The XR650R runs without a thermostat.', material: 'Cast aluminium', massKg: 0.12, spec: 'Ø24 mm hose neck' } });

  // Cam / valve cover (separate part)
  const coverY = hBody;
  const vc = new THREE.Group();
  const vcBody = P.loft([
    { pos: [0, coverY + 0.022, -hS * 0.44], w: hS * 0.74, top: 0.022, bottom: 0.022, n: 4 },
    { pos: [0, coverY + 0.022, -hS * 0.3], w: hS * 0.8, top: 0.032, bottom: 0.022, nTop: 3, nBottom: 6 },
    { pos: [0, coverY + 0.022, hS * 0.3], w: hS * 0.8, top: 0.032, bottom: 0.022, nTop: 3, nBottom: 6 },
    { pos: [0, coverY + 0.022, hS * 0.44], w: hS * 0.74, top: 0.022, bottom: 0.022, n: 4 },
  ], { caps: 'flat', samples: 10, ring: 40, material: coverMat, frame: 'up' });
  vc.add(vcBody);
  const capGeo = P.latheGeometry([[0, 0], [0.019, 0], [0.019, 0.007], [0.016, 0.011], [0.007, 0.011], [0.007, 0.015], [0, 0.015]], { segments: 24 });
  const caps = [];
  for (const [x, ang] of [[hS * 0.33, -0.55], [-hS * 0.33, 0.55]]) caps.push([capGeo, M4([x, coverY + 0.036, 0], [0, 0, ang])]);
  vc.add(mk(mergeGeos(caps), coverMat, 'tappetCaps'));
  const vb = [];
  const bh = P.boltHeadGeometry(0.006, 'flange');
  for (const [x, z] of [[0.3, 0.36], [0.3, -0.36], [-0.3, 0.36], [-0.3, -0.36]]) vb.push([bh, M4([x * hS, coverY + 0.046, z * hS], [-Math.PI / 2, 0, 0])]);
  vc.add(mk(mergeGeos(vb), M.zincBolt, 'coverBolts'));
  // black end plug of the cam box, high on the right side (both side photos, about 45 mm across)
  const endPlug = P.lathe([[0, 0], [0.0265, 0], [0.0265, 0.009], [0.0235, 0.012], [0.0215, 0.012], [0.0205, 0.0085], [0, 0.0085]], { axis: 'z', segments: 32, material: M.blackPlastic });
  endPlug.position.set(-0.012, coverY + 0.02, hS * 0.44 - 0.002); vc.add(endPlug);
  vc.position.y = h0;
  add({ id: 'valve_cover', name: 'Cylinder-head cover (cam cover)', group: 'engine', object: vc, parent: cyl, explode: AX(0.82), explodeDelay: 0.3,
    info: { desc: 'Cam-box cover over the camshaft and rocker arms with two screw-in tappet caps for valve-clearance checks (IN 0.15 mm / EX 0.20 mm).', material: 'Die-cast aluminium', massKg: 0.7, spec: '2 tappet hole caps' } });

  // Spark plug + decompressor
  const sp = P.sparkPlug({ reach: 0.019, hex: 0.016 });
  sp.position.copy(ports.sparkPlug.pos);
  sp.quaternion.setFromUnitVectors(V(0, 1, 0), ports.sparkPlug.dir);
  add({ id: 'spark_plug', name: 'Spark plug (NGK BKR7E-11)', group: 'electrical', object: sp, parent: head, explode: [0, 0.12, 0.22], explodeDelay: 0.45,
    info: { desc: 'Single resistor spark plug screwed in from the right side of the head, angled into the centre of the pent-roof chamber.', material: 'Steel shell, alumina insulator', massKg: 0.05, spec: 'NGK BKR7E-11, gap 1.0–1.1 mm' } });
  const plugCap = P.lathe([[0, 0], [0.011, 0], [0.012, 0.01], [0.011, 0.045], [0.008, 0.055], [0.004, 0.06], [0, 0.06]], { material: M.blackPlastic });
  plugCap.position.copy(ports.sparkPlug.pos).addScaledVector(ports.sparkPlug.dir, 0.02);
  plugCap.quaternion.setFromUnitVectors(V(0, 1, 0), ports.sparkPlug.dir);
  add({ id: 'plug_cap', name: 'Spark-plug cap & HT lead', group: 'electrical', object: plugCap, parent: head, explode: [0, 0.16, 0.3], explodeDelay: 0.4,
    info: { desc: 'Rubber-booted resistor plug cap on the HT lead from the ignition coil.', material: 'Rubber / brass', massKg: 0.06, spec: '5 kΩ suppressor' } });

  const dec = new THREE.Group();
  dec.add(P.roundedBox(0.03, 0.018, 0.02, 0.004, { material: coverMat }));
  const decArm = mk(P.plateGeometry(P.roundedHull([[0, 0, 0.006], [0.0, 0.03, 0.005]]), 0.004, { holes: [{ x: 0, y: 0.03, r: 0.002 }] }), M.steel, 'decArm');
  decArm.position.set(0.0, 0.006, -0.012); decArm.rotation.z = 0.4;
  dec.add(decArm);
  dec.position.set(-hS * 0.15, coverY + 0.03, -hS * 0.47);
  add({ id: 'decompressor', name: 'Manual decompressor (valve lifter)', group: 'engine', object: dec, parent: head, explode: [-0.05, 0.08, -0.22], explodeDelay: 0.45,
    info: { desc: 'Cable-operated valve lifter on the left of the head: the handlebar lever cracks an exhaust valve open so the 100 mm piston can be kicked through compression.', material: 'Aluminium housing, steel shaft', massKg: 0.12, spec: 'Cable from left-bar lever' } });

  // ════════════════════ VALVETRAIN ════════════════════
  const camY = h0 + 0.077;
  const baseC = 0.034, rb = baseC / 2;
  const vIn = { dia: 0.038, len: 0.092, x: -0.022, zs: [-0.0205, 0.0205], ang: 20 * D2R };
  const vEx = { dia: 0.032, len: 0.090, x: 0.024, zs: [-0.0175, 0.0175], ang: -20 * D2R };
  b.rig.intakeValves = []; b.rig.exhaustValves = [];
  const valveTip = (v) => V(v.x - Math.sin(v.ang) * v.len, h0 + 0.004 + Math.cos(v.ang) * v.len, 0);
  const springs = [];
  for (const [kind, v] of [['intake', vIn], ['exhaust', vEx]]) {
    v.zs.forEach((z, i) => {
      const side = z < 0 ? 'left' : 'right';
      const node = b.node(`valve_${kind}_${side}`, cyl, [v.x, h0 + 0.004, z]);
      node.rotation.z = v.ang;
      (kind === 'intake' ? b.rig.intakeValves : b.rig.exhaustValves).push(node);
      const vm = P.valve({ headDia: v.dia, stemDia: 0.0055, length: v.len, material: kind === 'exhaust' ? M.heatBlued : M.stainless });
      const k = kind === 'intake' ? -1 : 1;
      add({ id: `valve_${kind}_${side}`, name: `${kind === 'intake' ? 'Intake' : 'Exhaust'} valve (${side})`, group: 'engine', object: vm, parent: node,
        explode: AX(0.62, [k * 0.06, 0, z * 2.5]), explodeDelay: 0.55,
        info: { desc: kind === 'intake' ? 'One of two intake poppet valves, opened by the forked intake rocker arm.' : 'One of two exhaust poppet valves; runs hotter than the intakes.', material: kind === 'intake' ? 'Heat-resisting steel' : 'Heat-resisting austenitic steel', massKg: kind === 'intake' ? 0.045 : 0.04, spec: `Ø${(v.dia * 1000).toFixed(0)} mm head (approx.), 5.5 mm stem` } });
      // valve spring set fixed to the head (retainer follows the valve via setLength)
      const sLen = 0.04;
      const vs = P.valveSpring({ od: 0.031, length: sLen, coils: 5.5 });
      const seatAlong = v.len - 0.0075 - sLen;
      vs.position.set(v.x - Math.sin(v.ang) * seatAlong, h0 + 0.004 + Math.cos(v.ang) * seatAlong, z);
      vs.rotation.z = v.ang;
      add({ id: `valve_spring_${kind}_${side}`, name: `Valve spring set, ${kind} ${side} (springs, retainer, keepers)`, group: 'engine', object: vs, parent: cyl,
        explode: AX(0.68, [k * 0.07, 0, z * 3.5]), explodeDelay: 0.5,
        info: { desc: 'Inner + outer coil springs with spring seat, steel retainer and split collets; closes the valve and keeps it on the rocker.', material: 'Si-Cr spring steel', massKg: 0.06, spec: `Installed length ${(sLen * 1000).toFixed(0)} mm` } });
      springs.push({ vs, node, len: sLen });
    });
  }

  // camshaft (rig.cams) — lobes for the two forked rockers, sprocket on the right (cam-chain side)
  const camNode = b.node('cam', cyl, [0, camY, 0]);
  b.rig.cams = [camNode];
  const camLift = 0.0078;
  // follower contact directions (from cam centre, deg from +Y toward +X)
  const phiIn = -14, phiEx = 14;
  const aIn = phiIn - ((e.ivo + e.ivc) / 2) / 2;
  const aEx = phiEx - ((e.evo + e.evc) / 2) / 2;
  const camZ = 0.009;
  const cam = P.camshaft({ lobes: [{ z: -camZ, angle: aIn, lift: camLift, width: 0.012 }, { z: camZ, angle: aEx, lift: camLift * 0.95, width: 0.012 }], baseCircle: baseC, length: 0.12, journalDia: 0.024, sprocket: { teeth: 32, z: 0.047 } });
  const camSpr = take(cam, 'sprocket');
  add({ id: 'camshaft', name: 'Camshaft', group: 'engine', object: cam, parent: camNode, explode: AX(0.7, [0, 0, -0.05]), explodeDelay: 0.6,
    info: { desc: 'Single overhead camshaft with one intake and one exhaust lobe, each driving a forked rocker that opens a pair of valves. Turns at half crank speed.', material: 'Chilled cast iron, ground lobes', massKg: 0.55, spec: `IVO 15° BTDC / IVC 45° ABDC, EVO 45° BBDC / EVC 15° ATDC` } });
  add({ id: 'cam_sprocket', name: 'Cam sprocket (32T)', group: 'engine', object: camSpr, parent: camNode, explode: AX(0.7, [0, 0, 0.18]), explodeDelay: 0.6,
    info: { desc: 'Driven sprocket bolted to the right end of the camshaft; 32 teeth against 16 on the crank for the 2:1 reduction.', material: 'Sintered steel', massKg: 0.12, spec: '32T, 2:1 cam drive' } });

  // forked rocker arms
  b.rig.extra.rockers = [];
  const rockerFor = (v, kind) => {
    const sgn = kind === 'intake' ? -1 : 1;
    const phiC = (kind === 'intake' ? phiIn : phiEx) * D2R;
    // solve in a mirrored 2D frame where the valve sits on +X (intake is mirrored x → −x)
    const tip = valveTip(v);
    const Q1m = V(Math.abs(Math.sin(phiC)) * (rb + 0.0006), camY + Math.cos(phiC) * (rb + 0.0006));
    const Q2m = V(sgn * tip.x + Math.sin(Math.abs(v.ang)) * 0.0008, tip.y + 0.0008);
    const d = Q2m.clone().sub(Q1m);
    const Lr = d.length();
    const Q1r = V(-0.42 * Lr, -0.0115), Q2r = V(0.58 * Lr, -0.015);
    const phi = Math.atan2(d.y, d.x) - Math.atan2(Q2r.y - Q1r.y, Q2r.x - Q1r.x);
    const piv = Q1m.clone().sub(Q1r.clone().applyAxisAngle(V(0, 0, 1), phi));
    const pivotG = b.node(`rocker_${kind}`, cyl, [sgn * piv.x, piv.y, 0]);
    if (kind === 'intake') pivotG.rotation.y = Math.PI;
    const rk = P.rockerArm({ length: Lr, fork: true, width: 0.012, material: M.steel });
    const zScale = Math.abs(v.zs[1]) / 0.012;
    rk.scale.set(1, 1, zScale);
    const padM = rk.getObjectByName('pad');
    if (padM) padM.position.z = camZ / zScale;
    rk.rotation.z = phi;
    b.rig.extra.rockers.push({ obj: rk, phi, arm: Q2r.length(), kind });
    add({ id: `rocker_${kind}`, name: `${kind === 'intake' ? 'Intake' : 'Exhaust'} rocker arm (forked)`, group: 'engine', object: rk, parent: pivotG,
      explode: AX(0.76, [sgn * 0.1, 0, 0]), explodeDelay: 0.58,
      info: { desc: `Forked ${kind} rocker: a hardened slipper rides on the cam lobe, two screw-and-locknut adjusters press the ${kind} valve pair.`, material: 'Forged steel, hardened slipper', massKg: 0.09, spec: kind === 'intake' ? 'Clearance 0.15 mm' : 'Clearance 0.20 mm' } });
    return piv;
  };
  const pivIn = rockerFor(vIn, 'intake');
  const pivEx = rockerFor(vEx, 'exhaust');
  const rs = new THREE.Group();
  for (const [x, y] of [[-pivIn.x, pivIn.y], [pivEx.x, pivEx.y]]) {
    const s = mk(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 14).rotateX(Math.PI / 2), M.steel, 'shaft');
    s.position.set(x, y, 0); rs.add(s);
  }
  add({ id: 'rocker_shafts', name: 'Rocker-arm shafts', group: 'engine', object: rs, parent: cyl, explode: AX(0.76, [0, 0, 0.16]), explodeDelay: 0.58,
    info: { desc: 'Two hardened shafts pressed into the head on which the intake and exhaust rockers pivot.', material: 'Case-hardened steel', massKg: 0.05, spec: 'Ø12 mm' } });
  b.rig.extra.valveSprings = springs;

  // ════════════════════ PISTON / ROD / CRANK ════════════════════
  const pinY = R + rod;
  const pistonNode = b.node('piston', engine, [ax.x * pinY, ax.y * pinY, 0]);
  pistonNode.rotation.z = -tilt;
  b.rig.piston = pistonNode;
  const ch = 0.03;
  const pist = P.piston({ bore, compressionHeight: ch, crown: 'dome', domeHeight: 0.0025, rings: 3, skirt: 0.034, pinDia: 0.022 });
  const pinMesh = take(pist, 'wristPin');
  take(pist, 'rings');
  add({ id: 'piston', name: 'Piston', group: 'engine', object: pist, parent: pistonNode, explode: AX(0.2), explodeDelay: 0.5,
    info: { desc: 'Forged-style slipper piston with a mild dome and valve reliefs, 10.0:1 compression. Two compression rings and a three-piece oil ring.', material: 'Aluminium-silicon alloy', massKg: 0.42, spec: '100 mm, CR 10.0:1' } });
  const ringY = [ch - 0.0045 - 0.00065, ch - 0.0045 - 0.0013 - 0.0032 - 0.00065, ch - 0.0045 - 2 * (0.0013 + 0.0032) - 0.0013];
  const ringNames = [['piston_ring_top', 'Top compression ring'], ['piston_ring_second', 'Second compression ring'], ['piston_ring_oil', 'Oil-control ring (3-piece)']];
  ringNames.forEach(([id, name], i) => {
    const r = P.pistonRing({ bore: bore - 0.0004, height: i === 2 ? 0.0024 : 0.0012, radial: 0.0033 });
    r.position.y = ringY[i];
    add({ id, name, group: 'engine', object: r, parent: pistonNode, explode: AX(0.26 + i * 0.03), explodeDelay: 0.62,
      info: { desc: i === 2 ? 'Two steel rails and an expander that scrape oil back down the bore.' : i === 0 ? 'Barrel-faced top ring sealing combustion pressure.' : 'Taper-faced second ring; seals and scrapes.', material: i === 0 ? 'Nitrided steel' : 'Cast iron / steel', massKg: 0.012, spec: i === 2 ? '2.4 mm' : '1.2 mm' } });
  });
  add({ id: 'wrist_pin', name: 'Wrist (gudgeon) pin', group: 'engine', object: pinMesh, parent: pistonNode, explode: AX(0.2, [0, 0, 0.14]), explodeDelay: 0.62,
    info: { desc: 'Hollow full-floating pin joining piston and connecting-rod small end.', material: 'Case-hardened steel', massKg: 0.07, spec: 'Ø22 mm' } });
  for (const s of [-1, 1]) {
    const cl = mk(new THREE.TorusGeometry(0.0095, 0.0009, 6, 20), M.steel, 'circlip');
    cl.position.z = s * (bore / 2 - 0.0045);
    add({ id: `circlip_${s < 0 ? 'left' : 'right'}`, name: `Wrist-pin circlip (${s < 0 ? 'left' : 'right'})`, group: 'engine', object: cl, parent: pistonNode, explode: AX(0.2, [0, 0, s * 0.2]), explodeDelay: 0.65,
      info: { desc: 'Wire circlip that locates the floating wrist pin in the piston.', material: 'Spring steel', massKg: 0.002, spec: 'Ø22 mm pin clip' } });
  }

  const rodNode = b.node('conrod', engine, [ax.x * R, ax.y * R, 0]);
  rodNode.rotation.z = -tilt;
  b.rig.conrod = rodNode;
  const cr = P.conrod({ length: rod, bigEnd: 0.044, smallEnd: 0.022, bigWidth: 0.024, smallWidth: 0.02 });
  add({ id: 'conrod', name: 'Connecting rod', group: 'engine', object: cr, parent: rodNode, explode: [0, 0, 0.0], explodeDelay: 0.7,
    info: { desc: 'One-piece forged rod on a pressed-up crank, needle-roller big end, plain small end.', material: 'Forged chrome-moly steel', massKg: 0.45, spec: `${(rod * 1000).toFixed(0)} mm centres (est.)` } });
  const be = mk(P.latheGeometry([[0.0181, -0.011], [0.022, -0.011], [0.022, 0.011], [0.0181, 0.011], [0.0181, -0.011]], { axis: 'z', segments: 28, closed: true }), M.brass, 'bigEndBearing');
  add({ id: 'big_end_bearing', name: 'Big-end needle bearing', group: 'engine', object: be, parent: rodNode, explode: [0, 0, 0.1], explodeDelay: 0.72,
    info: { desc: 'Caged needle-roller bearing between crank pin and rod big end.', material: 'Bearing steel, brass cage', massKg: 0.06, spec: '36 × 44 × 22 mm (approx.)' } });

  const crankNode = b.node('crank', engine);
  b.rig.crank = crankNode;
  const crk = P.crankshaft({ stroke: L.stroke, flywheelDia: 0.15, flywheelWidth: 0.024, pinDia: 0.036, mainDia: 0.04, gap: 0.026, leftLength: 0.082, rightLength: 0.1, camTeeth: 16, material: M.steel, flywheelMaterial: M.castIron });
  take(crk, 'primaryGear');
  const crankPin = take(crk, 'crankpin');
  crk.rotation.z = -tilt; // pin along the cylinder axis at TDC
  add({ id: 'crankshaft', name: 'Crankshaft & flywheels', group: 'engine', object: crk, parent: crankNode, explode: [0, -0.02, 0], explodeDelay: 0.7,
    info: { desc: 'Pressed-up crank with two full-circle flywheels, 16-tooth cam-chain sprocket on the right and the alternator taper on the left. Lighter flywheel than the XR650L for quicker revving.', material: 'Forged steel webs, chrome-moly pin', massKg: 7.5, spec: `${(L.stroke * 1000).toFixed(1)} mm stroke` } });
  const cpG = new THREE.Group(); cpG.add(crankPin); cpG.rotation.z = -tilt;
  add({ id: 'crank_pin', name: 'Crank pin', group: 'engine', object: cpG, parent: crankNode, explode: [0, 0, 0.06], explodeDelay: 0.75,
    info: { desc: 'Hardened pin pressed into both flywheels; carries the big-end needle bearing.', material: 'Case-hardened Cr-Mo steel', massKg: 0.35, spec: 'Ø36 mm' } });
  for (const s of [-1, 1]) {
    const mb = mk(P.latheGeometry([[0.02, -0.0095], [0.036, -0.0095], [0.036, 0.0095], [0.02, 0.0095], [0.02, -0.0095]], { axis: 'z', segments: 32, closed: true }), M.steel, 'mainBearing');
    mb.position.z = s * 0.05;
    add({ id: `main_bearing_${s < 0 ? 'left' : 'right'}`, name: `Main bearing (${s < 0 ? 'left' : 'right'})`, group: 'engine', object: mb, parent: engine, explode: [0, 0, s * 0.16], explodeDelay: 0.72,
      info: { desc: 'Large ball/roller main bearing pressed into the crankcase half.', material: 'Bearing steel', massKg: 0.25, spec: '40 × 72 × 19 mm (approx.)' } });
  }

  // cam chain + guides
  const chainNode = new THREE.Group();
  const camChain = P.chain({ pitch: 0.00635, roller: 0.0036, innerWidth: 0.004, frontCenter: [0, camY], frontTeeth: 32, rearCenter: [0, 0], rearTeeth: 16, side: 0.047, material: M.chain });
  chainNode.add(camChain);
  add({ id: 'cam_chain', name: 'Cam chain', group: 'engine', object: chainNode, parent: cyl, explode: [0, 0, 0.2], explodeDelay: 0.55,
    info: { desc: 'Silent (inverted-tooth) cam chain from the 16T crank sprocket to the 32T cam sprocket, running in the tunnel on the right of the cylinder.', material: 'Steel', massKg: 0.15, spec: '2:1 drive' } });
  b.rig.extra.camChain = camChain;
  const camChainR = 0.00635 / (2 * Math.sin(Math.PI / 16));
  b.rig.extra.camChainR = camChainR;
  const guideGeo = (x0, flip) => P.shellGeometry([[x0, 0.04, 0], [x0 + flip * 0.004, camY * 0.5, 0], [x0 + flip * 0.006, camY - 0.03, 0]], { width: 0.018, thickness: 0.006, crown: 0.002, lip: 0, center: null, up: [flip, 0, 0], samples: 16 });
  const rCam = 0.00635 / (2 * Math.sin(Math.PI / 32));
  const tens = new THREE.Group();
  tens.add(mk(guideGeo(-(rCam + 0.006), -1), M.blackPlastic, 'blade'));
  const lifter = P.roundedBox(0.03, 0.016, 0.02, 0.004, { material: blockMat });
  lifter.position.set(-(rCam + 0.03), camY * 0.55, 0);
  tens.add(lifter);
  tens.position.z = 0.047;
  add({ id: 'cam_chain_tensioner', name: 'Cam-chain tensioner blade & lifter', group: 'engine', object: tens, parent: cyl, explode: [-0.04, 0, 0.24], explodeDelay: 0.55,
    info: { desc: 'Spring-loaded automatic tensioner lifter pushing a nylon-faced blade against the slack (rear) run of the cam chain.', material: 'Nylon-faced steel blade, alu lifter body', massKg: 0.12, spec: 'Automatic ratchet type' } });
  const guide = mk(guideGeo(rCam + 0.006, 1), M.blackPlastic, 'camChainGuide');
  guide.position.z = 0.047;
  add({ id: 'cam_chain_guide', name: 'Cam-chain guide (front)', group: 'engine', object: guide, parent: cyl, explode: [0.04, 0, 0.24], explodeDelay: 0.55,
    info: { desc: 'Fixed guide on the tight (front) run of the cam chain.', material: 'Nylon-faced steel', massKg: 0.05, spec: '' } });

  // ════════════════════ BALANCER, OIL PUMP, ALTERNATOR ════════════════════
  const balR = L.balancer.length() / 2;
  const balModule = 0.0025;
  const balTeeth = Math.round((2 * balR) / balModule);
  const balMod = (2 * balR) / balTeeth;
  const bdg = P.gear({ teeth: balTeeth, module: balMod, width: 0.01, bore: 0.04, material: M.steel, holes: 6 });
  bdg.position.z = 0.058;
  add({ id: 'balancer_drive_gear', name: 'Balancer drive gear (on crank)', group: 'engine', object: bdg, parent: crankNode, explode: [0, 0, 0.15], explodeDelay: 0.62,
    info: { desc: 'Gear keyed to the crank that drives the balancer shaft 1:1 in the opposite direction.', material: 'Steel', massKg: 0.35, spec: `${balTeeth}T, 1:1` } });
  const balNode = b.node('balancer', engine, L.balancer.toArray());
  balNode.rotation.z = -tilt;
  b.rig.extra.balancer = balNode;
  const bal = P.balancerShaft({ length: 0.13, dia: 0.02, weightRadius: 0.034, weightWidth: 0.034, gearTeeth: balTeeth, module: balMod });
  // move its gear to the right gear plane
  const bgear = bal.children.find((c) => /gear/i.test(c.name));
  if (bgear) bgear.position.z = 0.058;
  add({ id: 'balancer_shaft', name: 'Balancer shaft', group: 'engine', object: bal, parent: balNode, explode: [0.16, -0.08, 0], explodeDelay: 0.6,
    info: { desc: 'Gear-driven primary balancer ahead of the crank, counter-rotating at crank speed to cancel most of the 100 mm piston\'s primary shake.', material: 'Steel shaft, cast-iron weight', massKg: 1.1, spec: '1:1, counter-rotating' } });

  const op = P.oilPump({ dia: 0.05, depth: 0.026, gearTeeth: 24 });
  op.position.set(L.oilPump.x, L.oilPump.y, 0.03);
  add({ id: 'oil_pump', name: 'Oil pump (feed + scavenge)', group: 'cooling', object: op, parent: engine, explode: [0.02, -0.22, 0.05], explodeDelay: 0.5,
    info: { desc: 'Double trochoid pump: the scavenge rotor returns oil from the sump to the oil reservoir in the frame, the feed rotor pumps it back through the filter to crank, cam and gearbox (dry sump).', material: 'Aluminium body, sintered rotors', massKg: 0.45, spec: 'Dry-sump, 2 rotor sets' } });

  const fwr = P.flywheelRotor({ od: 0.118, depth: 0.04, magnets: 6 });
  fwr.rotation.y = Math.PI; // open toward the engine (+Z)
  const rotorG = new THREE.Group(); rotorG.add(fwr); fwr.position.z = -0.085;
  add({ id: 'flywheel_rotor', name: 'Alternator rotor (flywheel magneto)', group: 'electrical', object: rotorG, parent: crankNode, explode: [0, 0, -0.38], explodeDelay: 0.4,
    info: { desc: 'Permanent-magnet rotor on the left crank taper; also carries the reluctor for the ignition pulse generator.', material: 'Steel bell, ferrite magnets', massKg: 1.3, spec: '6 magnets' } });
  const st = P.stator({ od: 0.092, id: 0.036, poles: 12, width: 0.018 });
  st.position.z = -0.1;
  add({ id: 'stator', name: 'AC generator stator', group: 'electrical', object: st, parent: engine, explode: [0, 0, -0.46], explodeDelay: 0.38,
    info: { desc: 'Twelve-pole stator inside the left cover; feeds the CDI (exciter coil) and the AC lighting circuit through the regulator.', material: 'Laminated iron, copper windings', massKg: 0.65, spec: `≈ ${ctx.S?.electrical?.generator_w ?? 100} W` } });
  const pg = P.roundedBox(0.022, 0.016, 0.014, 0.003, { material: M.blackPlastic });
  pg.position.set(0.0, 0.066, -0.095);
  add({ id: 'pulse_generator', name: 'Ignition pulse generator', group: 'electrical', object: pg, parent: engine, explode: [0, 0.06, -0.46], explodeDelay: 0.38,
    info: { desc: 'Magnetic pick-up triggered by the rotor reluctor; tells the CDI the crank position.', material: 'Plastic / coil', massKg: 0.05, spec: '' } });

  // ════════════════════ OIL FILTER & WATER PUMP (right side) ════════════════════
  const ofc = P.caseCover({ outline: P.circlePoints(0.03, 28), depth: 0.016, dome: 0.008, side: 'right', material: coverMat, bolts: [[0.022, 0.012], [-0.022, 0.012], [0, -0.025]].map(([x, y]) => [x, y]) });
  ofc.position.set(0.112, 0.012, 0.065);
  add({ id: 'oil_filter_cover', name: 'Oil-filter cover', group: 'cooling', object: ofc, parent: engine, explode: [0.05, 0.03, 0.5], explodeDelay: 0.25,
    info: { desc: 'Three-bolt cover on the front of the right crankcase over the paper oil-filter element.', material: 'Die-cast aluminium', massKg: 0.12, spec: '3 × M6' } });
  const ofe = P.lathe([[0.012, 0], [0.026, 0], [0.026, 0.034], [0.012, 0.034], [0.012, 0]], { axis: 'z', closed: true, segments: 36, material: stdMat('xr650r:filter', { color: 0xe8e2d0, roughness: 0.9, metalness: 0 }) });
  ofe.position.set(0.112, 0.012, 0.03);
  add({ id: 'oil_filter', name: 'Oil-filter element', group: 'cooling', object: ofe, parent: engine, explode: [0.05, 0.03, 0.38], explodeDelay: 0.35,
    info: { desc: 'Pleated paper cartridge in the feed circuit after the pump.', material: 'Resin-impregnated paper', massKg: 0.06, spec: 'Honda 15412-MM5-000 type' } });

  const wp = new THREE.Group();
  wp.add(P.lathe([[0, 0], [0.034, 0], [0.036, 0.004], [0.036, 0.016], [0.03, 0.024], [0.012, 0.028], [0, 0.028]], { axis: 'z', segments: 36, material: coverMat }));
  const wpIn = P.lathe([[0.008, 0], [0.0115, 0], [0.0115, 0.03], [0.013, 0.033], [0.0115, 0.036], [0.008, 0.036], [0.008, 0]], { closed: true, segments: 18, material: coverMat });
  wpIn.position.set(0.024, 0.016, 0.014); wpIn.rotation.z = -1.25;
  wp.add(wpIn);
  const wpOut = wpIn.clone(); wpOut.position.set(0.006, 0.03, 0.012); wpOut.rotation.z = -0.3;
  wp.add(wpOut);
  wp.position.set(L.waterPump.x, L.waterPump.y, 0.104);
  add({ id: 'water_pump', name: 'Water pump housing & impeller', group: 'cooling', object: wp, parent: engine, explode: [0.08, -0.05, 0.5], explodeDelay: 0.24,
    info: { desc: 'Centrifugal pump on the lower right cover, driven off the balancer/oil-pump train. Draws from both radiators and feeds the cylinder jacket.', material: 'Aluminium housing, stainless shaft, resin impeller', massKg: 0.5, spec: 'Mechanical seal' } });
  ctx.ports = { waterPumpIn: V(L.waterPump.x + 0.024 + 0.033, L.waterPump.y + 0.016 + 0.011, 0.118), waterPumpOut: V(L.waterPump.x + 0.017, L.waterPump.y + 0.064, 0.116) };

  // ════════════════════ PRIMARY / CLUTCH ════════════════════
  const ms = L.mainshaft;
  const primC = ms.length();
  const primMod = (2 * primC) / (40 + 66);
  const pdg = P.gear({ teeth: 40, module: primMod, width: 0.013, bore: 0.03, material: M.steel, hub: { dia: 0.05, length: 0.018 } });
  pdg.position.z = 0.078;
  add({ id: 'primary_drive_gear', name: 'Primary drive gear (40T)', group: 'drivetrain', object: pdg, parent: crankNode, explode: [0, 0, 0.18], explodeDelay: 0.6,
    info: { desc: 'Straight-cut primary pinion on the right end of the crank driving the clutch basket gear.', material: 'Case-hardened steel', massKg: 0.3, spec: `40/66 → primary ratio ${(66 / 40).toFixed(3)} (spec 1.651)` } });
  const basketNode = b.node('clutchBasket', engine, [ms.x, ms.y, 0]);
  b.rig.extra.clutchBasket = basketNode;
  const basket = P.clutchBasket({ od: 0.124, depth: 0.05, slots: 8, gearTeeth: 66, module: primMod });
  basket.position.z = 0.078;
  add({ id: 'clutch_basket', name: 'Clutch basket / outer (66T primary driven gear)', group: 'drivetrain', object: basket, parent: basketNode, explode: [0, 0.02, 0.26], explodeDelay: 0.5,
    info: { desc: 'Clutch outer with the riveted 66-tooth primary driven gear and rubber cush dampers; the friction plate tabs ride in its 8 slots.', material: 'Cast aluminium basket, steel gear', massKg: 1.2, spec: 'Primary 1.651 : 1' } });
  const clutchInner = b.node('clutchInner', engine, [ms.x, ms.y, 0]);
  b.rig.extra.clutchInner = clutchInner;
  const hub = P.lathe([[0.012, 0], [0.042, 0], [0.042, 0.004], [0.04, 0.006], [0.04, 0.046], [0.012, 0.046], [0.012, 0]], { axis: 'z', closed: true, segments: 48, material: M.castAlu });
  hub.position.z = 0.082;
  add({ id: 'clutch_hub', name: 'Clutch centre (inner hub)', group: 'drivetrain', object: hub, parent: clutchInner, explode: [0, 0.02, 0.31], explodeDelay: 0.52,
    info: { desc: 'Splined to the mainshaft; the steel plates\' inner teeth engage its outer splines.', material: 'Cast aluminium', massKg: 0.5, spec: 'Splined to mainshaft' } });
  const pack = P.clutchPack({ plates: 6, od: 0.106, id: 0.082, frictionThickness: 0.0035, steelThickness: 0.0018, tabs: 8, springs: 5 });
  pack.position.z = 0.087;
  const fr = new THREE.Group(); fr.add(take(pack, 'frictionCores'), take(pack, 'friction')); fr.position.z = 0.087;
  add({ id: 'clutch_friction_plates', name: 'Clutch friction plates (6)', group: 'drivetrain', object: fr, parent: basketNode, explode: [0, 0.02, 0.37], explodeDelay: 0.54,
    info: { desc: 'Six cork/paper-faced friction discs keyed to the basket.', material: 'Aluminium core, friction lining', massKg: 0.45, spec: '6 plates, 3.5 mm' } });
  const stl = take(pack, 'steels'); const stG = new THREE.Group(); stG.add(stl); stG.position.z = 0.087;
  add({ id: 'clutch_steel_plates', name: 'Clutch steel plates (5)', group: 'drivetrain', object: stG, parent: clutchInner, explode: [0, 0.02, 0.42], explodeDelay: 0.55,
    info: { desc: 'Plain steel plates interleaved with the friction discs, keyed to the clutch centre.', material: 'Steel', massKg: 0.4, spec: '1.8 mm' } });
  const pp = take(pack, 'pressurePlate'); const ppG = new THREE.Group(); ppG.add(pp); ppG.position.z = 0.087;
  add({ id: 'clutch_pressure_plate', name: 'Clutch pressure plate', group: 'drivetrain', object: ppG, parent: clutchInner, explode: [0, 0.02, 0.48], explodeDelay: 0.56,
    info: { desc: 'Clamps the plate stack under spring force; pushed off by the lifter when the lever is pulled.', material: 'Cast aluminium', massKg: 0.3, spec: '' } });
  const spr = new THREE.Group(); spr.add(take(pack, 'springs'), take(pack, 'springBolts')); spr.position.z = 0.087;
  add({ id: 'clutch_springs', name: 'Clutch springs & bolts (5)', group: 'drivetrain', object: spr, parent: clutchInner, explode: [0, 0.02, 0.53], explodeDelay: 0.57,
    info: { desc: 'Five coil springs and flange bolts that load the pressure plate.', material: 'Spring steel', massKg: 0.12, spec: 'Free length ≈ 43 mm' } });
  const lift = new THREE.Group();
  lift.add(mk(new THREE.CylinderGeometry(0.003, 0.003, 0.07, 10).rotateX(Math.PI / 2), M.steel, 'pushrod'));
  const arm = mk(P.plateGeometry(P.roundedHull([[0, 0, 0.008], [0.0, 0.05, 0.006]]), 0.005, { holes: [{ x: 0, y: 0.05, r: 0.002 }] }), M.steel, 'lifterArm');
  arm.position.set(0.0, 0.0, 0.05); arm.rotation.z = 0.5;
  lift.add(arm);
  lift.position.set(ms.x + 0.02, ms.y + 0.035, 0.1);
  add({ id: 'clutch_lifter', name: 'Clutch lifter arm & rod', group: 'drivetrain', object: lift, parent: engine, explode: [0, 0.1, 0.6], explodeDelay: 0.3,
    info: { desc: 'Cable-pulled lifter shaft in the clutch cover that lifts the pressure plate via a short rod and bearing.', material: 'Steel', massKg: 0.15, spec: 'Cable operated' } });

  // ════════════════════ GEARBOX (5-speed) ════════════════════
  const cs = L.countershaft;
  const cDist = ms.distanceTo(cs);
  const pairs = [[12, 37], [16, 34], [18, 30], [21, 28], [26, 29]]; // mainshaft / countershaft (1st..5th) — ratios 3.083, 2.125, 1.666, 1.333, 1.115
  const zs = [-0.046, -0.023, 0.0, 0.023, 0.046];
  const mainGears = pairs.map(([a, c], i) => ({ z: zs[i], teeth: a, module: (2 * cDist) / (a + c), width: 0.011, dogs: i % 2 ? 4 : 0 }));
  const cntGears = pairs.map(([a, c], i) => ({ z: zs[i], teeth: c, module: (2 * cDist) / (a + c), width: 0.011, dogs: i % 2 ? 0 : 4 }));
  const msNode = b.node('mainshaft', engine, [ms.x, ms.y, 0]);
  const csNode = b.node('countershaft', engine, [cs.x, cs.y, 0]);
  b.rig.extra.mainshaft = msNode; b.rig.extra.countershaft = csNode;
  const main = P.gearShaft({ length: 0.2, dia: 0.022, gears: mainGears });
  main.position.z = 0.02;
  main.children.forEach((c) => { if (/gear/i.test(c.name)) c.position.z -= 0.02; });
  add({ id: 'mainshaft', name: 'Gearbox mainshaft & gears', group: 'drivetrain', object: main, parent: msNode, explode: [0.0, 0.1, 0.04], explodeDelay: 0.62,
    info: { desc: 'Input shaft of the 5-speed constant-mesh gearbox; carries the clutch on its right end. Gears 12/16/18/21/26T.', material: 'Case-hardened Ni-Cr-Mo steel', massKg: 1.7, spec: '5-speed, 1-N-2-3-4-5' } });
  const cnt = P.gearShaft({ length: 0.21, dia: 0.024, gears: cntGears });
  cnt.position.z = -0.02;
  cnt.children.forEach((c) => { if (/gear/i.test(c.name)) c.position.z += 0.02; });
  add({ id: 'countershaft', name: 'Gearbox countershaft & gears', group: 'drivetrain', object: cnt, parent: csNode, explode: [-0.06, 0.04, -0.04], explodeDelay: 0.62,
    info: { desc: 'Output shaft: 37/34/30/28/29T gears; the 14T drive sprocket sits on its left end. Ratios 3.083 / 2.125 / 1.666 / 1.333 / 1.115.', material: 'Case-hardened Ni-Cr-Mo steel', massKg: 2.0, spec: 'Final 14/48' } });

  const drumG = new THREE.Group();
  const drum = P.lathe([[0, -0.05], [0.02, -0.05], [0.02, -0.034], [0.017, -0.032], [0.017, -0.028], [0.021, -0.026], [0.021, -0.005], [0.017, -0.003], [0.017, 0.003], [0.021, 0.005], [0.021, 0.026], [0.017, 0.028], [0.017, 0.032], [0.02, 0.034], [0.02, 0.05], [0, 0.05]], { axis: 'z', segments: 32, material: M.steel });
  drumG.add(drum);
  drumG.position.set(L.shiftDrum.x, L.shiftDrum.y, 0);
  add({ id: 'shift_drum', name: 'Gear-shift drum', group: 'drivetrain', object: drumG, parent: engine, explode: [0, -0.2, 0.04], explodeDelay: 0.62,
    info: { desc: 'Grooved drum rotated by the shift spindle; its tracks move the three shift forks.', material: 'Steel', massKg: 0.35, spec: '1-N-2-3-4-5 tracks' } });
  const forks = new THREE.Group();
  const forkGeo = P.plateGeometry(P.roundedHull([[0, 0, 0.009], [0.0, 0.045, 0.006]]), 0.004, { holes: [{ x: 0, y: 0, r: 0.005 }] });
  const forkTargets = [[cs, -0.023], [ms, 0.0], [cs, 0.023]];
  for (const [tgt, z] of forkTargets) {
    const f = mk(forkGeo, M.darkSteel, 'fork');
    const from = V(L.shiftDrum.x + 0.02, L.shiftDrum.y + 0.005, 0);
    const dir = tgt.clone().sub(from); const ang = Math.atan2(dir.y, dir.x) - Math.PI / 2;
    f.position.set(from.x, from.y, z); f.rotation.z = ang;
    const s = Math.min(1.6, dir.length() / 0.055); f.scale.set(1, s, 1);
    forks.add(f);
  }
  const fshaft = mk(new THREE.CylinderGeometry(0.005, 0.005, 0.1, 10).rotateX(Math.PI / 2), M.steel, 'forkShaft');
  fshaft.position.set(L.shiftDrum.x + 0.02, L.shiftDrum.y + 0.005, 0);
  forks.add(fshaft);
  add({ id: 'shift_forks', name: 'Shift forks (3) & fork shaft', group: 'drivetrain', object: forks, parent: engine, explode: [0, -0.15, 0.08], explodeDelay: 0.64,
    info: { desc: 'Three forks riding in the drum grooves slide the dog gears on main- and countershaft.', material: 'Hardened steel', massKg: 0.2, spec: '' } });
  const spindle = new THREE.Group();
  spindle.add(mk(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 12).rotateX(Math.PI / 2), M.steel, 'spindle'));
  const sArm = mk(P.plateGeometry(P.roundedHull([[0, 0, 0.012], [0.03, 0.02, 0.008]]), 0.004), M.steel, 'shiftArm');
  sArm.position.z = 0.04; spindle.add(sArm);
  spindle.position.set(L.shiftDrum.x + 0.03, L.shiftDrum.y - 0.01, -0.03);
  add({ id: 'shift_spindle', name: 'Gear-shift spindle', group: 'drivetrain', object: spindle, parent: engine, explode: [0, -0.12, -0.2], explodeDelay: 0.58,
    info: { desc: 'Runs across the cases from the left-side shift pedal to the drum ratchet.', material: 'Steel', massKg: 0.2, spec: 'Splined left end' } });

  // drive sprocket (rotates with countershaft)
  const fsNode = b.node('frontSprocket', csNode);
  b.rig.frontSprocket = fsNode;
  const fs = P.sprocket({ teeth: L.sprocketF, thickness: 0.0075, spline: true, material: M.darkSteel });
  fs.position.z = L.chainZ;
  add({ id: 'front_sprocket', name: `Drive sprocket (${L.sprocketF}T)`, group: 'drivetrain', object: fs, parent: fsNode, explode: [0, 0, -0.18], explodeDelay: 0.3,
    info: { desc: 'Countershaft sprocket on the left of the engine.', material: 'Steel', massKg: 0.2, spec: `${L.sprocketF}T, #520` } });
  const scOutline = P.roundedHull([[cs.x, cs.y, 0.05], [cs.x + 0.06, cs.y - 0.03, 0.03], [cs.x + 0.05, cs.y + 0.03, 0.02]], null, 10);
  const scg = P.caseCover({ outline: scOutline, depth: 0.03, dome: 0.012, side: 'left', material: M.blackPlastic, bolts: [] });
  scg.position.z = -0.075;
  add({ id: 'sprocket_cover', name: 'Drive-sprocket cover', group: 'drivetrain', object: scg, parent: engine, explode: [0, 0, -0.42], explodeDelay: 0.2,
    info: { desc: 'Plastic guard over the countershaft sprocket that also guides the chain and protects the cases.', material: 'Polypropylene', massKg: 0.12, spec: '' } });

  // kick-start internals (right side)
  const kNode = b.node('kickShaft', engine, [L.kickshaft.x, L.kickshaft.y, 0]);
  b.rig.extra.kickShaft = kNode;
  const ksh = new THREE.Group();
  ksh.add(mk(new THREE.CylinderGeometry(0.009, 0.009, 0.15, 16).rotateX(Math.PI / 2), M.steel, 'spindle'));
  const kg = P.gear({ teeth: 26, module: 0.0022, width: 0.011, bore: 0.018, material: M.steel });
  kg.position.z = 0.05; ksh.add(kg);
  const ratchet = P.lathe([[0.009, 0], [0.02, 0], [0.02, 0.012], [0.009, 0.012], [0.009, 0]], { axis: 'z', closed: true, segments: 24, material: M.darkSteel });
  ratchet.position.z = 0.03; ksh.add(ratchet);
  ksh.position.z = 0.06;
  add({ id: 'kick_spindle', name: 'Kick-start spindle, gear & ratchet', group: 'drivetrain', object: ksh, parent: kNode, explode: [-0.05, -0.12, 0.3], explodeDelay: 0.5,
    info: { desc: 'Kick spindle with the kick gear and ratchet; the ratchet engages only while kicking and turns the engine through the idler and primary train.', material: 'Steel', massKg: 0.6, spec: 'Kick start only — no electric starter' } });
  const kspr = P.spring({ coils: 3.5, radius: 0.016, wire: 0.003, length: 0.02, material: M.blackSteel });
  kspr.rotation.x = Math.PI / 2; kspr.position.set(L.kickshaft.x, L.kickshaft.y, 0.13);
  add({ id: 'kick_return_spring', name: 'Kick-start return spring', group: 'drivetrain', object: kspr, parent: engine, explode: [-0.05, -0.12, 0.42], explodeDelay: 0.48,
    info: { desc: 'Torsion spring that returns the kick lever to the top of its stroke.', material: 'Spring steel', massKg: 0.04, spec: '' } });
  const kIdle = P.gear({ teeth: 22, module: 0.0022, width: 0.01, bore: 0.015, material: M.steel });
  kIdle.position.set((L.kickshaft.x + ms.x) / 2 - 0.01, (L.kickshaft.y + ms.y) / 2, 0.11);
  add({ id: 'kick_idler_gear', name: 'Kick-start idler gear', group: 'drivetrain', object: kIdle, parent: engine, explode: [-0.05, -0.05, 0.34], explodeDelay: 0.5,
    info: { desc: 'Idler that transfers kick-gear rotation to the mainshaft/primary.', material: 'Steel', massKg: 0.12, spec: '22T' } });

  // engine hardware
  const studs = new THREE.Group();
  const studGeo = new THREE.CylinderGeometry(0.005, 0.005, deck - L.cylBase + 0.1 + 0.03, 10);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const s = mk(studGeo, M.steel, 'stud'); s.position.set(sx * 0.055, (L.cylBase + deck) / 2 + 0.05, sz * 0.055); studs.add(s); }
  add({ id: 'cylinder_studs', name: 'Cylinder studs (4)', group: 'hardware', object: studs, parent: cyl, explode: AX(0.35, [0, 0, 0]), explodeDelay: 0.6,
    info: { desc: 'Four long studs screwed into the crankcase that clamp head and cylinder together.', material: 'High-tensile steel', massKg: 0.2, spec: 'M10' } });
  const drain = P.bolt({ d: 0.012, len: 0.015, head: 'flange' });
  drain.rotation.x = Math.PI / 2; drain.position.set(-0.04, -0.124, 0.03);
  add({ id: 'engine_drain_bolt', name: 'Crankcase oil drain bolt', group: 'hardware', object: drain, parent: engine, explode: [0, -0.3, 0], explodeDelay: 0.3,
    info: { desc: 'Drains the small amount of oil left in the crankcase sump (main reservoir is in the frame).', material: 'Steel + crush washer', massKg: 0.03, spec: 'M12' } });

  ctx.cylFrame = cyl;
  ctx.headPorts = ports;
  ctx.head = head;
  return { engine, cyl };
}

/** per-frame engine-related animation (called from the bike's onPose). */
export function poseEngine(s, b, L) {
  const ex = b.rig.extra;
  const th = s.crankAngle || 0;
  // balancer counter-rotates 1:1
  if (ex.balancer) ex.balancer.rotation.z = -L.tilt + th;
  // valve springs follow valve lift, rockers rock
  if (ex.valveSprings) for (const vs of ex.valveSprings) {
    const n = vs.node; const lift = n.userData.base ? n.position.distanceTo(n.userData.base) : 0;
    vs.vs.setLength?.(vs.len - lift);
  }
  if (ex.rockers) {
    const lin = b.rig.intakeValves[0], lex = b.rig.exhaustValves[0];
    const li = lin?.userData.base ? lin.position.distanceTo(lin.userData.base) : 0;
    const le = lex?.userData.base ? lex.position.distanceTo(lex.userData.base) : 0;
    for (const r of ex.rockers) r.obj.rotation.z = r.phi - (r.kind === 'intake' ? li : le) / r.arm;
  }
  // cam chain
  if (ex.camChain) ex.camChain.update(th * ex.camChainR);
  // primary → clutch basket (counter-rotating, 40/66)
  const basketRot = th * (40 / 66);
  if (ex.clutchBasket) ex.clutchBasket.rotation.z = basketRot;
  const ratios = [0, 37 / 12, 34 / 16, 30 / 18, 28 / 21, 29 / 26];
  // countershaft driven by the rear wheel via the chain; mainshaft from countershaft when in gear
  const cs = (s.rearWheelAngle || 0) * (L.sprocketR / L.sprocketF);
  if (ex.countershaft) ex.countershaft.rotation.z = cs;
  const g = Math.max(0, Math.min(5, Math.round(s.gear || 0)));
  const msRot = g > 0 ? -cs * ratios[g] : (s.clutch > 0.5 ? 0 : basketRot);
  if (ex.mainshaft) ex.mainshaft.rotation.z = msRot;
  if (ex.clutchInner) ex.clutchInner.rotation.z = (s.clutch > 0.5 || g === 0) ? msRot : basketRot;
  if (ex.kickShaft) ex.kickShaft.rotation.z = -(s.kick || 0) * 1.45;
}
