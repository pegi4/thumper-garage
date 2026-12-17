// XT600 fuel / intake (Teikei Y27PV twin-barrel "register" carb, airbox), exhaust (twin headers → 2-into-1 →
// long right-side silencer) and lubrication plumbing (oil-in-frame dry sump lines).
import * as THREE from 'three';
import {
  GeoBuilder, carburetor, airbox as mkAirbox, intakeBoot, headerPipe, muffler, exhaustClamp, hose, fuelTap, tube, bentTube, lathe, plate,
  roundedBox, roundedHull, plateGeometry, roundedRectPoints, circlePoints, placeOnAxis, cable, shell,
} from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V3, DEG, wrap, mesh, take } from './kit.js';
import { sectionLoft } from './surf.js';

export function buildFuelExhaust(K) {
  const { add, L, pal } = K;
  const eng = K.engineParts.eng;

  // ═══════════════ CARBURETTOR (twin barrel) ═══════════════
  const ip = K.ports.intake; // root space
  const inMid = ip[0].pos.clone().add(ip[1].pos).multiplyScalar(0.5);
  const carbC = V3(inMid.x - 0.085, inMid.y - 0.012, 0);
  const carb = new THREE.Group();
  const prim = carburetor({ type: 'slide', bore: 0.027, material: M.castAlu });
  prim.position.z = 0.024;
  const sec = carburetor({ type: 'cv', bore: 0.027, material: M.castAlu });
  sec.position.z = -0.024;
  const link = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 10).rotateX(Math.PI / 2), M.steel, 'linkShaft');
  link.position.set(0.012, 0.03, 0);
  carb.add(prim, sec, link);
  carb.position.copy(carbC);
  carb.rotation.z = -6 * DEG;
  add('carburettor', 'Carburettor (Teikei Y27PV twin-barrel)', 'fuel', carb, {
    explode: [-0.12, 0.5, 0.52], delay: 0.2,
    desc: 'Dual-stage "register" carburettor (YDIS): a 27 mm slide-throttle primary barrel feeds one intake port at low load; the vacuum-operated 27 mm secondary opens past ~½ throttle for the second port.',
    material: 'Die-cast aluminium/zinc body, brass jets', mass: 1.8, spec: K.specs.engine.carb,
  });
  // intake manifold boots (one per barrel / port)
  const boots = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const port = ip[i].pos;
    const z = port.z >= 0 ? 0.024 : -0.024;
    const from = V3(carbC.x + 0.04, carbC.y - 0.004, z);
    boots.add(intakeBoot(from, V3(port.x - 0.005, port.y, port.z), { r: 0.019, ribs: 2, clamps: true }));
  }
  add('intake_manifolds', 'Intake manifolds (×2)', 'fuel', boots, {
    explode: [-0.05, 0.45, 0.42], delay: 0.22,
    desc: 'Twin rubber intake manifolds joining each carburettor barrel to its own intake port.', material: 'Nitrile rubber, steel clamps', mass: 0.25, spec: '2 × Ø 38 mm',
  });

  // ═══════════════ AIRBOX & FILTER ═══════════════
  const abC = V3(0.32, 0.75, -0.025);
  const ab = mkAirbox({ w: 0.24, h: 0.16, d: 0.16 });
  ab.position.copy(abC);
  add('airbox', 'Airbox', 'fuel', ab, {
    explode: [-0.25, 0.78, 0], delay: 0.12,
    desc: 'Plastic airbox under the seat between the side panels; draws air from under the seat and feeds the carburettor through a rubber boot.', material: 'Polypropylene', mass: 0.9, spec: 'oiled-foam element',
  });
  const filt = roundedBox(0.03, 0.13, 0.13, 0.012, { material: M.airFilterFoam });
  filt.position.set(abC.x - 0.03, abC.y, abC.z);
  add('air_filter', 'Air filter element', 'fuel', filt, {
    explode: [-0.25, 0.78, 0.35], delay: 0.18,
    desc: 'Oiled polyurethane-foam filter element on a wire cage.', material: 'PU foam', mass: 0.12, spec: 'wash & re-oil',
  });
  const abBoot = intakeBoot(V3(abC.x + 0.12, abC.y - 0.005, -0.01), V3(carbC.x - 0.055, carbC.y + 0.004, 0), { r: 0.032, rEnd: 0.03, ribs: 3, clamps: true, via: [[(abC.x + carbC.x) / 2 + 0.02, (abC.y + carbC.y) / 2 + 0.01, -0.005]] });
  add('airbox_boot', 'Air-box to carb boot', 'fuel', abBoot, {
    explode: [-0.18, 0.62, 0.0], delay: 0.16, desc: 'Rubber boot joining the airbox outlet to both carburettor bellmouths.', material: 'Rubber', mass: 0.2, spec: 'twin-throat',
  });

  // ═══════════════ PETCOCK & FUEL LINE ═══════════════
  const pc = fuelTap();
  pc.position.set(0.76, 0.87, -0.09);
  pc.rotation.y = Math.PI; // lever toward the left side
  add('petcock', 'Fuel tap (petcock)', 'fuel', pc, {
    explode: [0.05, 0.6, -0.35], delay: 0.15, desc: 'Manual ON/OFF/RES fuel tap with built-in filter screen, on the left of the tank underside.', material: 'Zinc die-cast, nylon lever', mass: 0.1, spec: 'ON / RES / OFF',
  });
  const fl = hose([[0.76, 0.83, -0.09], [0.74, 0.76, -0.075], [carbC.x + 0.01, carbC.y - 0.06, -0.035]], 0.0045, { material: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }), clamps: false });
  add('fuel_line', 'Fuel line', 'fuel', fl, {
    explode: [0.05, 0.5, -0.3], delay: 0.18, desc: 'Fuel hose from the petcock to the carburettor float bowl.', material: 'Nitrile hose', mass: 0.03, spec: 'Ø 6 mm ID',
  });

  // ═══════════════ EXHAUST (fiche 0010: twin downpipes → link pipe on the right → high silencer) ═══════════════
  // Black heat-resistant finish as on the 1988 brochure bike; perforated black guard over the link pipe.
  const ex = K.ports.exhaust;
  const hdrMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, metalness: 0.55, roughness: 0.62 });
  const ord = ex[0].pos.z < ex[1].pos.z ? [ex[0], ex[1]] : [ex[1], ex[0]]; // [left port, right port]
  const coll = V3(0.885, 0.548, 0.122); // 2-into-1 joint under the right of the cylinder
  const hdrs = [
    [ord[0].pos.clone(), ord[0].pos.clone().addScaledVector(ord[0].dir, 0.04), V3(0.935, 0.64, ord[0].pos.z - 0.004), V3(0.94, 0.565, 0.02), V3(0.925, 0.53, 0.085), coll.clone().add(V3(0.02, -0.004, -0.008))],
    [ord[1].pos.clone(), ord[1].pos.clone().addScaledVector(ord[1].dir, 0.04), V3(0.93, 0.645, ord[1].pos.z + 0.01), V3(0.932, 0.585, 0.08), V3(0.915, 0.556, 0.112), coll.clone().add(V3(0.022, 0.006, 0.004))],
  ];
  const sides = ['left', 'right'];
  hdrs.forEach((pts, i) => {
    const h = headerPipe(pts, 0.019, { bendRadius: 0.038, tint: false, flange: true, material: hdrMat });
    add(`exhaust_header_${sides[i]}`, `Exhaust downpipe (${sides[i]} port)`, 'exhaust', h, {
      explode: [0.45, -0.05, 0.32 + i * 0.12], delay: 0.18,
      desc: `Ø 38 mm downpipe from the ${sides[i]} exhaust port (header 43F-14611); both loop forward and down in front of the cylinder and merge on the right.`, material: 'Steel, black heat-resistant paint', mass: 0.9, spec: 'Ø 38 mm EST',
    });
  });
  // link pipe: collector → back along the right above the crankcase → up under the side cover
  // rear end re-measured on the brochure close-up: can spans y ≈ 0.73–0.85 at x ≈ −0.2 (centre ≈ 0.80),
  // i.e. it runs almost level under the tail — the old 0.848 end sat ~5 cm high above the brochure outline
  const sil0 = V3(0.385, 0.695, 0.098), sil1 = V3(-0.235, 0.803, 0.098);
  const silDir = sil1.clone().sub(sil0).normalize();
  const linkPts = [coll.clone(), V3(0.82, 0.556, 0.135), V3(0.68, 0.568, 0.147), V3(0.575, 0.58, 0.152), V3(0.49, 0.615, 0.13), sil0.clone().addScaledVector(silDir, -0.025)];
  const mid = headerPipe(linkPts, 0.0225, { bendRadius: 0.06, tint: false, flange: false, material: hdrMat });
  add('exhaust_collector', 'Collector & link pipe', 'exhaust', mid, {
    explode: [0.15, -0.18, 0.5], delay: 0.18, desc: '2-into-1 collector and Ø 45 mm link pipe running back along the right of the engine and rising under the side cover to the silencer.', material: 'Steel, black heat-resistant paint', mass: 1.2, spec: 'Ø 45 mm EST',
  });
  // perforated heat guard over the horizontal run (34K-14628)
  const hsA = V3(0.9, 0.553, 0.13), hsB = V3(0.6, 0.574, 0.152);
  const hsLen = hsA.distanceTo(hsB);
  const hsG = new THREE.Group();
  const hsShell = mesh(new THREE.CylinderGeometry(0.034, 0.034, hsLen, 28, 1, true, -0.2, Math.PI * 1.15).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x161617, metalness: 0.5, roughness: 0.55, side: THREE.DoubleSide }), 'guard');
  hsG.add(hsShell);
  // rows of louvre holes as dark dimples + ribs
  const holes = new GeoBuilder();
  const nH = 11;
  for (let i = 0; i < nH; i++) for (let r = 0; r < 2; r++) {
    const a = 0.42 + r * 0.6, x = -hsLen / 2 + (i + 0.5) * (hsLen / nH);
    const g = new THREE.PlaneGeometry(0.014, 0.011);
    const m = new THREE.Matrix4().makeRotationX(-a).premultiply(new THREE.Matrix4().makeTranslation(x, 0, 0));
    const off = new THREE.Matrix4().makeTranslation(0, 0, 0.0345);
    holes.add(g, m.multiply(off));
  }
  hsG.add(mesh(holes.build(), new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), 'louvres'));
  hsG.position.copy(hsA).lerp(hsB, 0.5);
  hsG.rotation.order = 'YZX';
  hsG.rotation.z = Math.atan2(hsA.y - hsB.y, hsA.x - hsB.x) + Math.PI;
  hsG.rotation.y = -Math.atan2(hsA.z - hsB.z, hsA.x - hsB.x);
  add('exhaust_heat_shield', 'Exhaust heat guard', 'exhaust', hsG, { explode: [0.15, -0.1, 0.72], delay: 0.12, desc: 'Perforated black guard over the link pipe beside the rider\u2019s right leg.', material: 'Steel, black', mass: 0.25, spec: '2 band clips' });

  // silencer: oval black body (2KF-14711) high on the right under the side cover, ribbed outer guard, end cap + outlet
  const sLen = sil0.distanceTo(sil1);
  const osec = (x, ry, rz) => ({ x, half: Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / 8; return [rz * Math.cos(a), ry * Math.sin(a)]; }) });
  const mufGeo = sectionLoft([osec(0, 0.028, 0.026), osec(0.05, 0.056, 0.044), osec(0.12, 0.062, 0.046), osec(sLen - 0.07, 0.062, 0.046), osec(sLen - 0.02, 0.058, 0.043), osec(sLen, 0.05, 0.038)], { ring: 40, along: 40, capStart: 0.006, capEnd: 0.012 });
  const muf = new THREE.Group();
  muf.add(mesh(mufGeo, new THREE.MeshStandardMaterial({ color: 0x19191a, metalness: 0.5, roughness: 0.5 }), 'body'));
  // ribbed heat guard on the outside face (the brochure's black finned cover)
  const ribs = new GeoBuilder();
  for (let i = 0; i < 16; i++) { const x = 0.13 + i * ((sLen - 0.25) / 15); ribs.add(new THREE.BoxGeometry(0.008, 0.1, 0.012), new THREE.Matrix4().makeRotationZ(0.35).premultiply(new THREE.Matrix4().makeTranslation(x, 0.0, 0.047))); }
  ribs.add(new THREE.BoxGeometry(sLen - 0.22, 0.004, 0.006), new THREE.Matrix4().makeTranslation(sLen / 2 + 0.02, 0.048, 0.05));
  ribs.add(new THREE.BoxGeometry(sLen - 0.22, 0.004, 0.006), new THREE.Matrix4().makeTranslation(sLen / 2 + 0.02, -0.048, 0.05));
  muf.add(mesh(ribs.build(), new THREE.MeshStandardMaterial({ color: 0x101011, metalness: 0.4, roughness: 0.6 }), 'guardRibs'));
  const outlet = lathe([[0.0, 0], [0.017, 0], [0.017, 0.07], [0.019, 0.072], [0.019, 0.08], [0.014, 0.08], [0.014, 0.0]], { material: M.chrome, segments: 24 });
  outlet.rotation.z = -Math.PI / 2; outlet.position.x = sLen - 0.01; muf.add(outlet);
  muf.position.copy(sil0);
  muf.rotation.z = Math.atan2(sil1.y - sil0.y, sil1.x - sil0.x);
  add('silencer', 'Silencer', 'exhaust', muf, {
    explode: [-0.25, 0.1, 0.62], delay: 0.15, desc: 'Oval black silencer (2KF-14711) carried high on the right under the side cover and seat, with ribbed outer heat guard and a short outlet pipe under the tail.', material: 'Steel, black heat-resistant paint', mass: 3.4, spec: 'absorption/baffle, spark arrester',
  });
  const clamps = new THREE.Group();
  for (const [p, d, dia] of [[sil0.clone().addScaledVector(silDir, -0.012), silDir, 0.05], [coll.clone(), V3(-1, 0, 0), 0.05]]) {
    const c = exhaustClamp({ dia });
    c.position.copy(p); c.quaternion.setFromUnitVectors(V3(0, 0, 1), d.clone().normalize());
    clamps.add(c);
  }
  add('exhaust_clamps', 'Exhaust clamps', 'exhaust', clamps, { explode: [0.1, -0.3, 0.7], delay: 0.14, desc: 'Band clamps at the collector joint and silencer slip-joint.', material: 'Steel', mass: 0.1, spec: '2 × M8' });
  const flN = new THREE.Group();
  for (const e of ex) for (const s of [-1, 1]) {
    const n = mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.008, 6), M.zincBolt, 'nut');
    n.position.copy(e.pos).addScaledVector(V3(0, 0, 1), s * 0.024); n.quaternion.setFromUnitVectors(V3(0, 1, 0), e.dir);
    flN.add(n);
  }
  add('exhaust_flange_nuts', 'Exhaust-port flange nuts', 'hardware', flN, { explode: [0.55, 0.08, 0.3], delay: 0.2, desc: 'Nuts on the exhaust-port studs clamping the header flanges.', material: 'Steel', mass: 0.04, spec: '4 × M6' });
  const sbr = plate([[0.0, 0.0], [0.05, 0.0], [0.07, 0.1], [0.04, 0.11]], 0.005, { material: M.blackSteel, bevel: 0.001 });
  sbr.position.set(0.02, 0.74, 0.1);
  add('silencer_bracket', 'Silencer bracket', 'exhaust', sbr, { explode: [-0.25, 0.15, 0.52], delay: 0.14, desc: 'Rubber-mounted bracket hanging the silencer from the right seat rail.', material: 'Steel', mass: 0.1, spec: 'rubber bushed' });
  K.exhaustOutlet = sil1.clone().addScaledVector(silDir, 0.075);
  // stock routing for the configurator's exhaust slot (src/bikes/xt600/slots.js) — root space
  K.exhaustGeom = {
    ports: ord.map((p) => ({ pos: p.pos.clone(), dir: p.dir.clone() })), // [left port, right port]
    downpipes: hdrs.map((pts) => pts.map((p) => p.clone())), // [left, right], port → collector
    link: linkPts.map((p) => p.clone()), // collector → silencer slip joint
    collector: coll.clone(),
    linkEnd: linkPts[linkPts.length - 1].clone(), linkDir: silDir.clone(), linkR: 0.0225, headerR: 0.019,
    sil0: sil0.clone(), sil1: sil1.clone(), silDir: silDir.clone(), silLength: sLen,
    outlet: K.exhaustOutlet.clone(),
  };

  // ═══════════════ LUBRICATION (dry sump, separate oil tank 34L-21750 behind the right side cover) ═══════════════
  const oilHose = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.55 });
  const otC = V3(0.5, 0.715, 0.078);
  const ot = new THREE.Group();
  const otGeo = sectionLoft([0.0, 0.03, 0.09, 0.12].map((dx, i) => ({ x: otC.x - 0.06 + dx, half: [[0, -0.085 + 0.0], [0.024, -0.085], [0.028, -0.06], [0.028, 0.07], [0.024, 0.085], [0, 0.085]].map(([z, y]) => [z * (i === 0 || i === 3 ? 0.8 : 1), otC.y + y * (i === 3 ? 0.85 : 1)]) })), { ring: 28, along: 16, capStart: 0.008, capEnd: 0.008 });
  const otM = mesh(otGeo, new THREE.MeshStandardMaterial({ color: 0x1a1a1b, metalness: 0.4, roughness: 0.55 }), 'tank');
  otM.position.z = otC.z; ot.add(otM);
  const dip = new THREE.Group();
  dip.add(lathe([[0, 0], [0.014, 0], [0.014, 0.012], [0.011, 0.018], [0, 0.019]], { material: M.blackPlastic, segments: 20 }));
  dip.position.set(otC.x + 0.03, otC.y + 0.088, otC.z); ot.add(dip);
  add('oil_tank', 'Oil tank (dry sump)', 'cooling', ot, { explode: [-0.1, 0.2, 0.55], delay: 0.12, desc: 'Separate 2.4 l dry-sump oil tank (34L-21750) behind the right side cover, with dipstick filler cap and breather.', material: 'Steel, black', mass: 0.9, spec: '1.7 l reserve, SAE 20W-40' });
  const feed = hose([[otC.x + 0.02, otC.y - 0.09, otC.z - 0.01], [0.55, 0.55, 0.07], [0.62, 0.42, 0.085], [0.68, 0.36, 0.09]], 0.0075, { material: oilHose, clamps: true });
  add('oil_feed_hose', 'Oil feed hose', 'cooling', feed, { explode: [0.25, -0.25, 0.45], delay: 0.2, desc: 'Feed hose from the bottom of the oil tank to the oil-pump inlet in the right crankcase.', material: 'Reinforced rubber', mass: 0.12, spec: 'Ø 15 mm' });
  const ret = hose([[0.72, 0.36, 0.095], [0.6, 0.46, 0.1], [0.55, 0.62, 0.105], [otC.x + 0.04, otC.y + 0.06, otC.z + 0.02]], 0.0065, { material: oilHose, clamps: true });
  add('oil_return_hose', 'Oil return hose', 'cooling', ret, { explode: [0.25, -0.1, 0.5], delay: 0.2, desc: 'Scavenge return from the crankcase up to the oil tank.', material: 'Reinforced rubber', mass: 0.12, spec: 'Ø 13 mm' });
  const brth = hose([[otC.x - 0.03, otC.y + 0.09, otC.z], [0.43, 0.83, 0.06], [0.35, 0.8, 0.04], [0.3, 0.6, 0.03], [0.28, 0.45, 0.04]], 0.004, { material: oilHose, clamps: false });
  add('oil_breather_hose', 'Oil-tank breather', 'cooling', brth, { explode: [-0.2, 0.2, 0.5], delay: 0.2, desc: 'Breather hose from the oil tank looping up and draining below the swingarm pivot.', material: 'Rubber', mass: 0.03, spec: 'Ø 8 mm' });
  // external oil pipe to the head (right side) with banjo unions
  const hTop = L.crank.clone().add(L.along(L.deckDist + 0.055, -0.072)).setZ(0.075);
  const opStart = L.crank.clone().add(V3(-0.035, 0.118, 0.112));
  const opipe = bentTube([opStart, opStart.clone().add(V3(0.004, 0.05, 0.0)), V3(hTop.x - 0.012, hTop.y - 0.05, 0.1), V3(hTop.x, hTop.y, 0.095), V3(hTop.x, hTop.y, 0.07)], 0.004, { material: M.chrome, bendRadius: 0.025 });
  const banjo = new THREE.Group(); banjo.add(opipe);
  for (const p of [opStart, V3(hTop.x, hTop.y, 0.07)]) { const b = lathe([[0, 0], [0.008, 0], [0.008, 0.012], [0, 0.012]], { axis: 'z', material: M.zincBolt, segments: 6 }); b.position.copy(p); b.position.z += 0.002; banjo.add(b); }
  add('oil_delivery_pipe', 'Cylinder-head oil delivery pipe', 'cooling', banjo, { explode: [0.25, 0.35, 0.45], delay: 0.25, desc: 'External steel pipe carrying pressure oil from the crankcase to the camshaft and rockers.', material: 'Steel pipe, banjo unions', mass: 0.1, spec: '2 banjo bolts' });
  const drain = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 6), M.zincBolt, 'drain');
  drain.position.set(L.crank.x - 0.03, L.crank.y - 0.122, 0.0);
  add('oil_drain_bolt', 'Crankcase drain bolt', 'cooling', drain, { explode: [0.2, -0.5, 0], delay: 0.2, desc: 'Sump drain plug under the crankcase.', material: 'Steel', mass: 0.02, spec: 'M14' });

  // ═══════════════ CABLES (throttle/choke) ═══════════════
  return { carbC, abC };
}
