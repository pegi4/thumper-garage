// NX650 bodywork, fuel system, exhaust, electrics and cockpit.
import * as THREE from 'three';
import { V, DEG, cyl } from './ctx.js';
import * as S from './shapes.js';

export function buildBody(c) {
  const { b, K, mat, add, P, M, toRoot, wrap } = c;
  const g = b.geometry;
  const D = c.decals || {};
  const hf = c.headFrame;
  /** Project a decal plane onto `target` along -s·Z, then collapse every vertex that missed the
   *  surface onto its nearest projected grid neighbour, so no part of the decal floats in the air. */
  const conform = (dp, target, s, offset = 0.001) => {
    b.root.add(dp); b.root.updateMatrixWorld(true);
    dp.conformTo(target, { dir: [0, 0, -s], offset, maxDist: 0.3 });
    b.root.remove(dp);
    // decals are attached after addPart() tagged the host's meshes: tag them too so ghost / x-ray /
    // hide styling and picking treat the graphics as part of the panel they sit on
    dp.userData.partId = target.userData.partId; dp.castShadow = false; dp.receiveShadow = true;
    const pa = dp.geometry.attributes.position, gp = dp.geometry.parameters;
    const nx = gp.widthSegments + 1;
    const hit = []; for (let i = 0; i < pa.count; i++) hit.push(Math.abs(pa.getZ(i)) > 1e-7);
    if (!hit.some(Boolean)) return dp;
    for (let i = 0; i < pa.count; i++) {
      if (hit[i]) continue;
      const ix = i % nx, iy = Math.floor(i / nx);
      let best = -1, bd = Infinity;
      for (let j = 0; j < pa.count; j++) {
        if (!hit[j]) continue;
        const d = (j % nx - ix) ** 2 + (Math.floor(j / nx) - iy) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      pa.setXYZ(i, pa.getX(best), pa.getY(best), pa.getZ(best));
    }
    pa.needsUpdate = true; dp.geometry.computeVertexNormals(); dp.geometry.computeBoundingSphere();
    S.fixZeroNormals(dp.geometry, () => [0, 0, 1]); // collapsed edge cells are zero-area (NaN normals)
    return dp;
  };

  // ═══════════════ FUEL TANK & SIDE COWLS ═══════════════
  // Every outline below is traced off the calibrated 1991 M studio photo (3.369 mm/px, see
  // research/nx650/MODELING-SHEET.md §1.1); widths from the 1990 L three-quarter photo and the
  // F-1500 / F-3100 fiche drawings.
  const mk = (geo, material, name) => { const m = new THREE.Mesh(geo, material); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };
  const lerpTab = (tab) => (x) => {
    if (x <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const t = (x - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]); const k = t * t * (3 - 2 * t); return tab[i - 1][1] + (tab[i][1] - tab[i - 1][1]) * k; }
    return tab[tab.length - 1][1];
  };
  // tank: its flanks hang down both sides of the backbone and are the white panel between the seat and the
  // cowl seam. Outline read off the 1991 M photo and the white / teal studio photo (±15 mm, estimate).
  const tankHW = S.curveY([[0.565, 0.13], [0.66, 0.152], [0.76, 0.172], [0.85, 0.185], [0.91, 0.189], [0.95, 0.184], [0.99, 0.168]]);
  const TANK = {
    top: [[0.572, 0.768], [0.60, 0.806], [0.645, 0.878], [0.685, 0.945], [0.715, 0.998], [0.755, 1.034], [0.81, 1.046], [0.87, 1.042], [0.905, 1.016], [0.96, 1.0], [0.985, 0.985]],
    bottom: [[0.572, 0.757], [0.65, 0.747], [0.73, 0.733], [0.80, 0.717], [0.865, 0.705], [0.90, 0.745], [0.94, 0.80], [0.985, 0.86]],
    hw: (x, v) => tankHW(x) * (1 - 0.17 * v * v * v), tunnel: () => 0.872, n: 3.3, wall: 0.026, nu: 46, ring: 48, endK: 0.92,
  };
  const tank = mk(S.saddleGeometry(TANK), mat.tankPaint, 'tank');
  // outer skin of the tank flank at (x, y): the side cowls lie flush against it along their rear edge
  const tankTop = S.curveY(TANK.top), tankBot = S.curveY(TANK.bottom);
  const tankZ = (x, y) => {
    const lo = tankBot(x), v = THREE.MathUtils.clamp((y - lo) / Math.max(1e-3, tankTop(x) - lo), 0, 0.985);
    return TANK.hw(x, v) * Math.pow(1 - Math.pow(v, TANK.n), 1 / TANK.n);
  };
  add('fuel_tank', 'Fuel tank', 'fuel', tank, {
    ex: [0, 0.72, 0], d: 0.05,
    desc: 'Steel fuel tank (17510-MN9) straddling the backbone. Its flanks hang down to the cylinder head and form the white panel between the seat and the seam of the side cowls.',
    mat: 'Pressed steel, painted NH-196 white', kg: 4.6, spec: `${c.specs.chassis.fuel_l} l incl. 2.5 l reserve`,
  });
  const capT = wrap('tankCap',
    P.lathe([[0, 0], [0.04, 0], [0.041, 0.005], [0.038, 0.01], [0.03, 0.012], [0, 0.0125]], { material: M.blackCastAlu, segments: 40 }),
    P.roundedBox(0.014, 0.01, 0.05, 0.004, { material: M.blackPlastic }),
    P.lathe([[0, 0.012], [0.007, 0.012], [0.007, 0.016], [0, 0.016]], { material: M.chrome, segments: 16 }));
  capT.children[1].position.y = 0.016; capT.children[2].position.set(0.022, 0, 0);
  capT.position.set(0.812, 1.045, 0); capT.rotation.z = 0.03;
  add('fuel_cap', 'Fuel filler cap', 'fuel', capT, { ex: [0, 0.82, 0], d: 0.08, desc: 'Lockable hinged filler cap with breather and key lock.', mat: 'Aluminium / steel', kg: 0.25 });
  const pc = P.mirrorZ(P.fuelTap());
  pc.position.set(0.668, 0.752, -0.128);
  add('fuel_petcock', 'Fuel tap (petcock)', 'fuel', pc, { ex: [0.0, 0.5, -0.3], d: 0.1, desc: 'Manual tap with ON / RES / OFF positions under the left rear of the tank.', mat: 'Die-cast zinc, nylon lever', kg: 0.15 });

  // side cowls (64200 / 64210-MW2): one moulding per side (F-3100 ref 11 / 16) from the seam on the tank flank to
  // the headlight. Below, a flap reaches down in front of the cylinder head; above, a horn carries the visor.
  // Outline read off the two studio side photos on a 50 mm grid (estimate, ±15 mm); the plan width is the old one.
  const cowlRear = [[1.003, 0.594], [0.97, 0.603], [0.938, 0.625], [0.90, 0.655], [0.864, 0.698], [0.893, 0.742], [0.918, 0.785], [0.937, 0.84], [0.941, 0.89], [0.925, 0.94], [0.886, 0.98], [0.85, 1.008], [0.838, 1.026], [0.90, 1.026], [0.97, 1.022], [1.06, 1.026], [1.135, 1.04], [1.160, 1.075], [1.156, 1.12], [1.147, 1.166]];
  const cowlFront = [[1.014, 0.596], [1.033, 0.625], [1.050, 0.66], [1.070, 0.70], [1.088, 0.74], [1.109, 0.785], [1.129, 0.825], [1.152, 0.862], [1.20, 0.889], [1.25, 0.912], [1.290, 0.934], [1.302, 0.962], [1.308, 0.993], [1.306, 1.022], [1.294, 1.047], [1.279, 1.068], [1.257, 1.092], [1.226, 1.116], [1.192, 1.14], [1.152, 1.168]];
  const cowlX = S.curveY([[0.84, 0.184], [0.90, 0.191], [0.96, 0.199], [1.06, 0.2], [1.15, 0.188], [1.22, 0.162], [1.26, 0.14], [1.29, 0.12], [1.31, 0.104]]);
  const step = (a, b2, t) => THREE.MathUtils.smoothstep(t, a, b2);
  const cowlFree = (x, y) => {
    const rear = 1 - step(0.90, 0.975, x);
    return cowlX(x) - 0.034 * Math.pow(Math.max(0, (0.9 - y) / 0.3), 1.4)          // flap tucks in at the bottom
      + 0.008 * step(0.895, 0.918, y) * step(0.93, 0.98, x)                          // moulded shelf above the script
      - 0.030 * rear * step(0.955, 1.04, y)                                          // rolls in over the tank shoulder
      - 0.42 * cowlX(x) * step(0.98, 1.20, y) * (1 - rear);                          // horn leans in to the visor
  };
  // rear edge of the cowl as x(y), below the point where it turns forward along the top
  const seamX = S.curveY(cowlRear.slice(4, 13).map(([x, y]) => [y, x]));
  const cowlZ = (x, y) => {
    const free = cowlFree(x, y), near = (1 - step(0.004, 0.085, x - seamX(y))) * step(0.62, 0.70, y);
    const skin = tankZ(x, y) + 0.0088; // the edge rolls in by 7.6 mm, so it ends 1 mm proud of the tank
    return Math.max(free + (skin - free) * near, near > 0 && y > 0.7 ? Math.min(skin, free) : 0);
  };
  const cowlGeo = S.patchGeometry(cowlRear, cowlFront, cowlZ, { nu: 44 });
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    let sh = mk(cowlGeo.clone(), mat.body, `cowl_${side}`);
    if (s < 0) sh = P.mirrorZ(sh);
    add(`tank_shroud_${side}`, `Side cowl (tank cover / fairing half), ${side}`, 'bodywork', sh, {
      ex: [0.06, 0.55, s * 0.42], d: 0,
      desc: 'One-piece ABS side cowl (6421' + (s < 0 ? '0' : '0') + '-MW2): covers the tank flank, the cylinder-head area and half of the headlight nose — the Paris-Dakar look of the Dominator. Carries the “Dominator” script and the blue / navy flank graphics.',
      mat: 'ABS plastic, NH-196 white', kg: 1.1,
    });
    if (D.flank) {
      const dp = P.decalPlane((s < 0 && D.flankL) || D.flank, 0.25, 0.17, { segW: 30, segH: 20 });
      dp.position.set(1.045, 0.815, s * 0.32);
      if (s < 0) dp.rotation.y = Math.PI;
      conform(dp, sh, s, 0.0012);
      sh.add(dp);
    }
    // black flank vent grille (20) high on the cowl
    const vent = P.plate(P.roundedRectPoints(0.022, 0.06, 0.009, 3), 0.006, { material: M.blackPlastic, bevel: 0.0015 });
    { // lies in the skin: normal from the local slopes
      const dx = (cowlZ(0.99, 0.965) - cowlZ(0.966, 0.965)) / 0.024, dy = (cowlZ(0.978, 0.99) - cowlZ(0.978, 0.94)) / 0.05;
      vent.position.set(0.978, 0.965, s * cowlZ(0.978, 0.965));
      vent.quaternion.setFromUnitVectors(V(0, 0, 1), V(-dx * s, -dy * s, 1).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.2));
    }
    sh.add(vent); vent.userData.partId = sh.userData.partId;
  }

  // ═══════════════ NOSE, SCREEN, LIGHTS, INSTRUMENTS ═══════════════
  // headlight sits between the two cowl halves; above it the bridge (6), below it the mesh grille (7)
  const hl = P.headlight({ shape: 'rect', w: 0.19, h: 0.105, depth: 0.1, bezelMaterial: M.blackPlastic });
  // lens raked back about 30° and level with the cowl nose (1990 L three-quarter photo, F-3100)
  const LAMP = [1.281, 1.044, 0], LRAKE = 0.53;
  const rfl = hl.getObjectByName('reflector'); if (rfl) rfl.material = mat.lampReflector;
  hl.getObjectByName('lens').material = mat.lampGlass;
  hl.position.set(...LAMP); hl.rotation.z = LRAKE;
  add('headlight', 'Headlight', 'electrical', hl, { ex: [0.6, 0.3, 0], d: 0.05, desc: 'Rectangular H4 headlight (60/55 W) between the two cowl halves, with the black bridge above and the mesh air grille below.', mat: 'Glass lens, steel reflector', kg: 0.7, spec: c.specs.electrical.headlight });
  const nose = P.plate(P.roundedRectPoints(0.214, 0.124, 0.03, 6), 0.026, { material: mat.body, bevel: 0.005, bevelSegments: 3, holes: [P.roundedRectPoints(0.194, 0.107, 0.02, 5)] });
  nose.rotation.y = Math.PI / 2; nose.position.x = -0.016; nose.name = 'noseSurround';
  const lampFrame = wrap('lampFrame', nose); lampFrame.position.set(...LAMP); lampFrame.rotation.z = LRAKE;
  // chin under the lamp: body-colour frame round the black air mesh (bottom at 0.932 m clears the front mudguard
  // at full fork travel, as before)
  const chin = P.plate(P.roundedRectPoints(0.224, 0.056, 0.016, 5), 0.03, { material: mat.body, bevel: 0.005, bevelSegments: 3, holes: [P.roundedRectPoints(0.176, 0.032, 0.008, 4)] });
  chin.rotation.y = Math.PI / 2; chin.name = 'chin';
  const grille = P.plate(P.roundedRectPoints(0.186, 0.044, 0.008, 3), 0.008, { material: M.blackPlastic, bevel: 0.001, holes: Array.from({ length: 14 }, (_, i) => ({ x: -0.075 + (i % 7) * 0.025, y: i < 7 ? 0.009 : -0.009, r: 0.006 })) });
  grille.rotation.y = Math.PI / 2; grille.position.x = -0.004;
  const chinG = wrap('chinGroup', chin, grille); chinG.position.set(1.284, 0.969, 0); chinG.rotation.z = -0.12;
  add('cowl_front', 'Nose surround, bridge & air grille', 'bodywork', wrap('cowlFront', lampFrame, chinG), { ex: [0.55, 0.25, 0], d: 0.02, desc: 'Moulded bridge joining the two cowl halves above the headlight (F-3100 ref 6) and the black mesh grille below it (ref 7) that feeds air to the cylinder head.', mat: 'ABS plastic', kg: 0.25 });
  // visor (F-3100 ref 9, "VISOR ASSY" in the body-colour list): an opaque hood from the lamp to 1.22 m. Its sides come
  // down over the cowl horns and end in an upright rear edge (1991 M side photo). The black trim (ref 8) lies in the
  // middle of its upper edge, as on the 1988 and 1990 three-quarter photos. Contour estimated.
  const visorSide = [[1.247, 1.079], [1.206, 1.102], [1.162, 1.128], [1.113, 1.152]];
  const visorMid = [[1.274, 1.097], [1.224, 1.136], [1.171, 1.178], [1.119, 1.223]];
  const visorK = visorMid.map(([x, y], i) => { const [sx, sy] = visorSide[i]; return [x, y, sx, sy, [0.1275, 0.1325, 0.1345, 0.131][i], 0]; });
  const scr = wrap('visor',
    mk(S.hoodGeometry(visorK, { n: 3.2 }), mat.accentPlastic, 'visorShell'),
    mk(S.hoodGeometry(visorK, { n: 3.2, u0: 0.76, u1: 1.03, span: 0.42, lift: 0.0022, thickness: 0.004, nu: 6, nv: 16 }), M.blackPlastic, 'visorTrim'));
  if (D.visor) { // HONDA over the lamp (1988 / 1990 photos and the F-3100 drawing)
    const dp = P.decalPlane(D.visor, 0.075, 0.017, { segW: 2, segH: 1 });
    const up = V(visorMid[1][0] - visorMid[0][0], visorMid[1][1] - visorMid[0][1]).normalize(), out = V(up.y, -up.x);
    dp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), up, out));
    dp.position.set(visorMid[0][0], visorMid[0][1], 0).addScaledVector(up, 0.02).addScaledVector(out, 0.0012);
    dp.castShadow = false; scr.add(dp);
  }
  add('windscreen', 'Windscreen', 'bodywork', scr, { ex: [0.5, 0.66, 0], d: 0, desc: 'Short moulded visor in the scheme colour on top of the cowl nose (F-3100 ref 9), with a dark lip along its upper edge. Outline estimated from photos.', mat: 'ABS plastic', kg: 0.3, spec: 'Top ≈ 1.25 m' });
  // meter visor (9, with "HONDA") and inner cowl (12/13) closing the cockpit
  const visor = P.shell([[1.135, 1.135, -0.1], [1.125, 1.158, 0], [1.135, 1.135, 0.1]], { width: 0.07, crown: 0.012, lip: 0.006, thickness: 0.004, up: [0.3, 1, 0], material: M.blackPlastic });
  const inner = P.plate(P.roundedRectPoints(0.30, 0.14, 0.04, 4), 0.006, { material: M.blackPlastic, bevel: 0.0015 });
  inner.rotation.y = Math.PI / 2; inner.rotation.z = 0.2; inner.position.set(1.105, 0.995, 0);
  const binn = P.roundedBox(0.06, 0.035, 0.22, 0.014, { material: M.blackPlastic, name: 'binnacle' });
  binn.position.set(1.095, 1.075, 0); binn.rotation.z = 0.7;
  const panel = wrap('instrumentPanel', inner, binn, visor);
  add('instrument_panel', 'Meter visor & inner cowl', 'electrical', panel, { ex: [0.3, 0.5, 0], d: 0.05, desc: 'Black inner cowl and meter visor closing the inside of the fairing, with the warning-lamp strip (neutral, indicators, high beam, side stand).', mat: 'ABS plastic', kg: 0.4 });
  const view = new THREE.Vector3(-0.65, 0.76, 0);
  const gaugeAt = (gg, p) => { gg.position.copy(p); gg.lookAt(p.clone().add(view)); return gg; };
  const spd = gaugeAt(P.gauge({ kind: 'speedo', max: 180, dia: 0.085, label: 'km/h' }), V(1.092, 1.098, -0.052));
  add('speedometer', 'Speedometer', 'electrical', spd, { ex: [0.3, 0.55, -0.1], d: 0.05, desc: 'Cable-driven speedometer with odometer and trip.', mat: 'Plastic housing, glass', kg: 0.4, spec: '0–180 km/h' });
  const tac = gaugeAt(P.gauge({ kind: 'tach', max: 10, dia: 0.085, redFrom: 7.5, label: 'x1000 rpm' }), V(1.092, 1.098, 0.052));
  add('tachometer', 'Tachometer', 'electrical', tac, { ex: [0.3, 0.55, 0.1], d: 0.05, desc: 'Electronic tachometer, red zone from 7,500 rpm.', mat: 'Plastic housing, glass', kg: 0.35, spec: `Redline ≈ ${c.specs.engine.redline_rpm} rpm` });
  c.gauges = { speedo: spd, tach: tac };
  const ign = P.ignitionSwitch();
  ign.position.set(1.07, 1.075, 0); ign.rotation.z = 0.7;
  add('ignition_switch', 'Ignition switch', 'electrical', ign, { ex: [0.25, 0.6, 0], d: 0.05, desc: 'Key switch with OFF / ON / PARK positions.', mat: 'Die-cast zinc, plastic', kg: 0.15 });
  // fairing stay: tubular frame from the steering head carrying cowl, headlight, screen and meters
  const hdF = K.headTop.clone().addScaledVector(K.u, -0.06).add(V(0.03, 0, 0));
  const stay = P.bentTube([[hdF.x, hdF.y, 0.035], [1.1, hdF.y + 0.01, 0.06], [1.2, 1.0, 0.09], [1.27, 0.99, 0.1]], 0.008, { bendRadius: 0.04, material: M.blackSteel });
  const staysG = wrap('fairingStay', stay, P.mirrorZ(stay), P.bentTube([[hdF.x, hdF.y - 0.07, 0.0], [1.12, 0.93, 0.0], [1.24, 0.94, 0]], 0.009, { bendRadius: 0.04, material: M.blackSteel }));
  add('fairing_stay', 'Fairing stay', 'frame', staysG, { ex: [0.3, 0.3, 0], d: 0.05, desc: 'Tubular stay bolted to the steering head carrying cowl, headlight, screen and instruments — the fairing does not turn with the bars.', mat: 'Steel tube, black', kg: 0.7 });
  // front indicators on short black stalks out of the cowl, just ahead of the knee (photo: x 1.17, y 1.07)
  const tsF = (s) => { let t = P.turnSignal({ facing: 'front', stalk: 0.034, dia: 0.052 }); const l = t.getObjectByName('lens'); l.scale.x = 1.5; l.material = mat.amberLens; if (s < 0) t = P.mirrorZ(t); t.position.set(1.172, 1.066, s * 0.15); return t; };
  add('turn_signal_fl', 'Front turn signal, left', 'electrical', tsF(-1), { ex: [0.4, 0.3, -0.3], d: 0.05, desc: 'Amber indicator on the cowl flank.', mat: 'Polycarbonate lens', kg: 0.06, spec: '12 V 21 W' });
  add('turn_signal_fr', 'Front turn signal, right', 'electrical', tsF(1), { ex: [0.4, 0.3, 0.3], d: 0.05, desc: 'Amber indicator on the cowl flank.', mat: 'Polycarbonate lens', kg: 0.06, spec: '12 V 21 W' });
  const horn = P.horn({ dia: 0.07 });
  horn.position.set(1.2, 0.885, 0.05);
  add('horn', 'Horn', 'electrical', horn, { ex: [0.45, -0.05, 0.2], d: 0.05, desc: 'Disc horn on the fairing stay behind the grille.', mat: 'Steel', kg: 0.25, spec: '12 V' });

  // ═══════════════ SEAT, SIDE COVERS, TAIL ═══════════════
  // long blue seat: rear 0.975 m, dipping to 0.888 m at the rider, nose climbing over the tank to
  // 0.985 m; deep vinyl skirt down to ≈0.80 m carrying the white HONDA letters
  // Contour read off the 1991 M photo (estimate): the lower edge falls from the carrier to the side-cover line and
  // then climbs the back of the tank. Open underneath, so the rails, airbox and electrics sit in its tunnel.
  const seatHW = lerpTab([[-0.035, 0.1], [0.04, 0.128], [0.2, 0.146], [0.5, 0.152], [0.6, 0.14], [0.692, 0.112]]);
  const seat = mk(S.saddleGeometry({
    top: [[-0.035, 0.935], [-0.018, 0.957], [0.03, 0.957], [0.1, 0.943], [0.2, 0.923], [0.3, 0.905], [0.4, 0.893], [0.5, 0.888], [0.56, 0.901], [0.615, 0.941], [0.655, 0.977], [0.68, 0.98], [0.694, 0.96]],
    bottom: [[-0.035, 0.925], [0.0, 0.886], [0.05, 0.84], [0.1, 0.804], [0.2, 0.786], [0.3, 0.77], [0.4, 0.755], [0.5, 0.744], [0.55, 0.748], [0.585, 0.778], [0.625, 0.838], [0.66, 0.894], [0.694, 0.948]],
    hw: (x, v) => seatHW(x) * (1 - 0.16 * v * v * v), tunnel: () => 0.868, n: 3.4, wall: 0.024, nu: 58, ring: 52, endK: 0.86,
  }), mat.seat, 'seat');
  add('seat', 'Dual seat', 'bodywork', seat, {
    ex: [-0.08, 0.6, 0], d: 0.02,
    desc: 'Long one-piece dual seat (77200-MW2)' + (mat.dark ? '' : ' in scheme colour') + ' with white “HONDA” letters on the flanks; its nose climbs over the back of the tank. Lockable, hinges off for battery / air-filter access.',
    mat: 'Vinyl over foam, ABS pan', kg: 2.4, spec: `Seat height ${c.specs.chassis.seat_height_mm} mm`,
  });
  if (D.seat) for (const s of [-1, 1]) {
    const dp = P.decalPlane(D.seat, 0.27, 0.062, { segW: 24, segH: 5 });
    dp.position.set(0.185, 0.853, s * 0.3); if (s < 0) dp.rotation.y = Math.PI;
    dp.rotation.z = -s * 0.17; // follows the seat's lower edge (photo)
    conform(dp, seat, s); seat.add(dp);
  }
  // side covers (F-1700): white, under the seat skirt from the silencer to the frame. The lower edge is lowest at the
  // bottom mounting bolt (x ≈ 0.39) and climbs forward to the tank (calibrated RD02 right-side photo,
  // research/_3d-references/ortho/nx650_mcspecs_1994_red_right_studio.jpg: y 0.60 / 0.62 / 0.64 / 0.66 at
  // x 0.40 / 0.45 / 0.50 / 0.55; same cut on the 1990 photos). It used to run on flat at y ≈ 0.60 to x 0.565,
  // so the front-lower corner hung over the two header pipes where they turn in behind the frame and both
  // pipes came out through it.
  const scTop = [[0.086, 0.725], [0.092, 0.768], [0.106, 0.793], [0.2, 0.779], [0.3, 0.763], [0.4, 0.748], [0.5, 0.737], [0.594, 0.747]];
  const scBot = [[0.086, 0.69], [0.12, 0.668], [0.2, 0.636], [0.27, 0.602], [0.33, 0.572], [0.38, 0.567], [0.45, 0.58], [0.505, 0.594], [0.535, 0.616], [0.558, 0.655], [0.594, 0.735]];
  // rear half stands 4.5 mm further out than the bare silencer envelope: the stock Ø100 silencers (z 0.076–0.181)
  // had ≈1 mm to the cover's inner skin, no heat gap at all, and a Ø110 aftermarket can went through it (the
  // lateral positions here are EST, MODELING-SHEET P93/P94: muffler ±0.16, body Ø≈0.10 from photos)
  const scZ0 = lerpTab([[0.09, 0.198], [0.2, 0.188], [0.35, 0.165], [0.5, 0.15], [0.565, 0.146]]);
  const scZ = (x) => scZ0(x) + 0.0045 * (1 - THREE.MathUtils.smoothstep(x, 0.3, 0.4));
  // front-lower corner moulded out over the header pipes (they cross the frame's rear down tube at z ≈ 0.14 and
  // turn in behind the cover to the slip joints at x 0.405): +32 mm at the lower edge, nothing at the seat line
  const scFront = (x, v) => { const t = Math.min(1, Math.max(0, (x - 0.4) / 0.1)); return 0.032 * t * t * (3 - 2 * t) * Math.pow(1 - v, 1.5); };
  const scGeo = S.panelGeometry(scTop, scBot, (x, y, v) => scZ(x) * (1 - 0.35 * (v - 0.55) * (v - 0.55)) + scFront(x, v), { thickness: 0.0035, roll: 0.007, nu: 40, nv: 16 });
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    let sc = mk(scGeo.clone(), mat.body, `sideCover_${side}`);
    if (s < 0) sc = P.mirrorZ(sc);
    // black recessed vent window at the rear top of the cover (cmsnl 1991 photo: x 0.110–0.207,
    // y 0.677–0.757). Conformed onto the skin: the earlier louvre plate sat 3 % under the outer skin,
    // so only its tips (and the silencer behind) showed through as a black smear.
    if (D.vent) {
      const dp = P.decalPlane(D.vent, 0.125, 0.13, { segW: 16, segH: 16 });
      dp.position.set(0.1625, 0.73, s * 0.3); if (s < 0) dp.rotation.y = Math.PI;
      conform(dp, sc, s, 0.0008); sc.add(dp);
    }
    add(`side_cover_${side}`, `Side cover, ${side}`, 'bodywork', sc, {
      ex: [0, 0.12, s * 0.45], d: 0,
      desc: 'Clip-on side cover under the seat (F-1700) with the black louvred vent' + (s < 0 ? '; behind it the battery and regulator.' : '; behind it the air-filter box and tool kit.'), mat: 'ABS plastic, NH-196 white', kg: 0.35,
    });
    if (D.side) {
      const dp = P.decalPlane(D.side, 0.2, 0.05, { segW: 12, segH: 4 });
      dp.position.set(0.37, 0.655, s * 0.3); if (s < 0) dp.rotation.y = Math.PI;
      conform(dp, sc, s); sc.add(dp);
    }
  }
  // tail cowl (rear fender upper, F-2500) under the carrier
  const tailHW = lerpTab([[-0.335, 0.058], [-0.29, 0.074], [-0.15, 0.094], [0.05, 0.108]]);
  const tail = mk(S.sideSolidGeometry({
    top: [[-0.335, 0.905], [-0.3, 0.928], [-0.24, 0.944], [-0.1, 0.953], [0.03, 0.942]],
    bottom: [[-0.335, 0.905], [-0.3, 0.893], [-0.2, 0.882], [-0.05, 0.864], [0.03, 0.856]],
    hw: (x, v) => tailHW(x) * (1 - 0.15 * v * v), nTop: 2.8, nBottom: 4, nu: 30, ring: 40, endRound: 0.06,
  }), mat.body, 'tail');
  add('rear_fender', 'Rear fender / tail cowl', 'bodywork', tail, { ex: [-0.45, 0.35, 0], d: 0, desc: 'White rear mudguard / tail cowl under the carrier, carrying the tail light, the rear indicators and the number-plate hanger.', mat: 'Polypropylene', kg: 0.7 });
  // 132 mm wide: it sits between the two silencers (inner faces z ±0.076) with a 10 mm heat gap each side
  const innerF = P.shell([[0.3, 0.66, 0], [0.22, 0.76, 0], [0.08, 0.8, 0], [-0.12, 0.84, 0]], { width: 0.132, crown: 0.02, lip: 0.02, thickness: 0.003, center: [0.0, 0.32, 0], material: M.blackPlastic });
  add('inner_rear_fender', 'Inner rear mudguard', 'bodywork', innerF, { ex: [-0.25, 0.1, 0], d: 0, desc: 'Black splash guard shielding the airbox and battery from the rear tyre.', mat: 'Polypropylene', kg: 0.2 });
  // long black number-plate hanger / mud flap sweeping down behind the tyre to 0.43 m
  const flap = P.shell([[-0.292, 0.888, 0], [-0.345, 0.765, 0], [-0.388, 0.65, 0], [-0.408, 0.55, 0], [-0.41, 0.43, 0]], { width: [0.14, 0.15, 0.16, 0.17, 0.17], crown: 0.0, lip: [0.05, 0.05, 0.04, 0.032, 0.032], lipWidth: 0.2, thickness: 0.004, up: [-1, 0.25, 0], material: M.blackPlastic });
  const refl = P.plate(P.roundedRectPoints(0.05, 0.026, 0.006, 3), 0.005, { material: M.lensRed, bevel: 0.001 });
  refl.rotation.y = -Math.PI / 2; refl.position.set(-0.414, 0.5, 0);
  const plateBr = P.numberPlate({ w: 0.2, h: 0.14, text: 'NX650' });
  plateBr.position.set(-0.388, 0.7, 0); plateBr.rotation.z = -0.35; // lies on the hanger's upper slope
  add('number_plate_holder', 'Number-plate hanger, plate & reflector', 'bodywork', wrap('numberPlate', flap, plateBr, refl), { ex: [-0.42, -0.05, 0], d: 0, desc: 'Long black moulded number-plate hanger / mud flap hanging behind the rear tyre, with the rear reflector at the bottom.', mat: 'ABS plastic', kg: 0.35 });
  // the lens wraps over and round the end of the tail: long along the top, cut away below it (side photos)
  const lampHW = lerpTab([[-0.366, 0.062], [-0.33, 0.082], [-0.24, 0.092]]);
  const lens = mk(S.sideSolidGeometry({
    top: [[-0.366, 0.892], [-0.357, 0.921], [-0.336, 0.945], [-0.29, 0.95], [-0.238, 0.95]],
    bottom: [[-0.366, 0.888], [-0.36, 0.873], [-0.335, 0.873], [-0.314, 0.896], [-0.29, 0.922], [-0.238, 0.941]],
    hw: (x) => lampHW(x), nTop: 4, nBottom: 5, nu: 26, ring: 32, endRound: 0.05,
  }), mat.tailLens, 'lens');
  const lampBase = P.roundedBox(0.05, 0.02, 0.13, 0.006, { material: M.blackPlastic, name: 'housing' });
  lampBase.position.set(-0.318, 0.879, 0);
  const tl = wrap('tailLight', lens, lampBase);
  add('tail_light', 'Tail / brake light', 'electrical', tl, { ex: [-0.6, 0.25, 0], d: 0.05, desc: 'Wedge-shaped combined tail/brake light at the end of the tail cowl, with the number-plate lamp underneath.', mat: 'Polycarbonate', kg: 0.3, spec: '12 V 21/5 W' });
  const tsR = (s) => { let t = P.turnSignal({ facing: 'rear', stalk: 0.055, dia: 0.052 }); const l = t.getObjectByName('lens'); l.scale.x = 1.5; l.material = mat.amberLens; if (s < 0) t = P.mirrorZ(t); t.position.set(-0.2, 0.895, s * 0.08); return t; };
  add('turn_signal_rl', 'Rear turn signal, left', 'electrical', tsR(-1), { ex: [-0.55, 0.15, -0.3], d: 0.05, desc: 'Rear indicator on a rubber stalk.', mat: 'Polycarbonate', kg: 0.06 });
  add('turn_signal_rr', 'Rear turn signal, right', 'electrical', tsR(1), { ex: [-0.55, 0.15, 0.3], d: 0.05, desc: 'Rear indicator on a rubber stalk.', mat: 'Polycarbonate', kg: 0.06 });
  // rear carrier (F-1600): slotted base plate 50315 falling from 0.995 m at the back to the seat, on two cast side
  // brackets 50310 / 50320 with triangular windows, tied by the cross pipe (outline off the 1991 M photo, estimate)
  const rk = new THREE.Group(); rk.name = 'rack';
  const RM = mat.rack;
  const slot = (x, w, h) => P.roundedRectPoints(w, h, 0.006, 3, x, 0);
  const base = P.plate(P.roundedRectPoints(0.232, 0.212, 0.026, 5), 0.016, { material: RM, bevel: 0.003, holes: [slot(-0.072, 0.03, 0.13), slot(-0.022, 0.022, 0.15), slot(0.022, 0.022, 0.15), slot(0.068, 0.026, 0.14)] });
  base.rotation.x = -Math.PI / 2;
  const baseG = wrap('base', base); baseG.position.set(-0.118, 0.971, 0); baseG.rotation.z = -0.13;
  rk.add(baseG);
  const brOut = P.filletPolygon([[-0.225, 0.982], [-0.205, 0.958], [-0.138, 0.872], [-0.12, 0.858], [0.035, 0.822], [0.052, 0.832], [0.05, 0.852], [-0.018, 0.905], [-0.022, 0.95], [-0.02, 0.968]].map(([x, y]) => new THREE.Vector2(x, y)), 0.008, 3);
  const brWin = P.filletPolygon([[-0.165, 0.952], [-0.118, 0.888], [-0.035, 0.868], [-0.02, 0.872], [-0.042, 0.9], [-0.046, 0.936]].map(([x, y]) => new THREE.Vector2(x, y)), 0.007, 3).map((q) => [q.x, q.y]);
  for (const s of [-1, 1]) { const br = P.plate(brOut, 0.014, { material: RM, bevel: 0.003, holes: [brWin] }); br.position.z = s * 0.116; rk.add(br); }
  rk.add(P.bentTube([[-0.2, 0.968, -0.114], [-0.2, 0.968, 0.114]], 0.0085, { material: RM }));
  add('rear_rack', 'Rear carrier & grab rail', 'bodywork', rk, { ex: [-0.25, 0.75, 0], d: 0.02, desc: 'Black alloy luggage carrier doubling as the pillion grab handle.', mat: 'Tubular / cast aluminium, black', kg: 1.6, spec: 'Max load ≈ 5 kg' });

  // skid plate (F-2900): 4 mm alloy pan under the crankcase, wrapping up the front with big holes
  // One pan: floor under the cradle rails, curving up in front, with a side cheek that shows six holes on the upswept
  // part (outline off the studio side photos, estimate; the floor stays at the sourced ground clearance)
  const pan = P.shell([[0.70, 0.244, 0], [0.80, 0.243, 0], [0.88, 0.2435, 0], [0.935, 0.258, 0], [0.966, 0.296, 0], [0.982, 0.35, 0], [0.988, 0.4, 0]], { width: 0.2, crown: 0, lip: 0, thickness: 0.0035, center: [0.80, 0.5, 0], material: mat.skid });
  const cheekHoles = [[0.905, 0.372], [0.942, 0.378], [0.895, 0.334], [0.934, 0.338], [0.883, 0.297], [0.922, 0.3]].map(([x, y]) => ({ x, y, r: 0.0105 }));
  const cheekOut = P.filletPolygon([[0.70, 0.243], [0.80, 0.242], [0.88, 0.2425], [0.935, 0.257], [0.966, 0.296], [0.982, 0.35], [0.988, 0.402], [0.9, 0.398], [0.872, 0.352], [0.852, 0.302], [0.82, 0.284], [0.70, 0.28]].map(([x, y]) => new THREE.Vector2(x, y)), [0.002, 0.02, 0.05, 0.04, 0.04, 0.05, 0.012, 0.03, 0.03, 0.03, 0.03, 0.004], 4);
  const sides = [-1, 1].map((s) => { const sp = P.plate(cheekOut, 0.0035, { material: mat.skid, bevel: 0.0008, holes: cheekHoles }); sp.position.z = s * 0.1; return sp; });
  const skid = wrap('skidPlate', pan, ...sides);
  add('skid_plate', 'Engine skid plate', 'bodywork', skid, { ex: [0.05, -0.38, 0], d: 0, desc: 'Aluminium bash plate under the crankcase and up the front, with the characteristic big lightening holes and low side cheeks.', mat: 'Aluminium sheet (4 mm)', kg: 1.1, spec: 'Ground clearance 255 mm' });

  // ═══════════════ INTAKE ═══════════════
  const ie = c.intakeEnd;
  const carb = P.carburetor({ type: 'cv', bore: 0.04 });
  const toEng = ie.dir.clone().negate();
  const outD = carb.userData.outlet.pos.x;
  const cpos = ie.pos.clone().addScaledVector(ie.dir, outD + 0.004);
  carb.position.copy(cpos);
  carb.rotation.z = Math.atan2(toEng.y, toEng.x);
  add('carburettor', 'Carburettor (Keihin CV)', 'fuel', carb, { ex: [-0.12, 0.25, 0.32], d: 0.12, desc: 'Keihin constant-velocity carburettor: the throttle opens a butterfly, engine vacuum lifts the diaphragm slide — smooth, forgiving response.', mat: 'Die-cast aluminium', kg: 1.2, spec: c.specs.engine.carb });
  const carbIn = cpos.clone().addScaledVector(ie.dir, -carb.userData.inlet.pos.x);
  const ab = P.airbox({ w: 0.18, h: 0.16, d: 0.17, r: 0.025, outletDia: 0.07, snorkel: true });
  ab.position.set(0.415, 0.745, 0);
  add('airbox', 'Airbox', 'fuel', ab, { ex: [-0.25, 0.35, 0], d: 0.1, desc: 'Large plastic airbox under the seat, fed through a snorkel; very effective silencing of the intake roar.', mat: 'Polypropylene', kg: 1.0 });
  const abOut = ab.position.clone().add(ab.userData.outlet.pos);
  const boot = P.intakeBoot(abOut.toArray(), carbIn.toArray(), { r: 0.033, rEnd: 0.03, ribs: 2, via: [[abOut.x + 0.03, abOut.y - 0.005, 0]] });
  add('air_boot', 'Air-filter boot (airbox → carb)', 'fuel', boot, { ex: [-0.18, 0.3, 0.15], d: 0.12, desc: 'Rubber connecting tube from the airbox to the carburettor bell-mouth.', mat: 'Rubber', kg: 0.15 });
  const filt = wrap('airFilter', P.roundedBox(0.11, 0.12, 0.11, 0.03, { material: M.airFilterFoam }));
  filt.position.set(0.40, 0.745, 0);
  add('air_filter', 'Air filter element', 'fuel', filt, { ex: [-0.25, 0.35, 0.3], d: 0.15, desc: 'Oiled polyurethane foam element on a wire cage inside the airbox.', mat: 'Polyurethane foam', kg: 0.12, spec: 'Clean every 5,000 km' });
  // fuel line petcock → carb
  const fl = P.hose([[0.672, 0.728, -0.122], [0.674, 0.712, -0.1], [cpos.x + 0.01, cpos.y + 0.02, -0.04]], 0.0042, { material: M.rubber, clamps: false });
  add('fuel_line', 'Fuel line', 'fuel', fl, { ex: [0, 0.35, -0.2], d: 0.12, desc: 'Fuel hose from the petcock to the float-bowl inlet.', mat: 'Nitrile rubber', kg: 0.04 });
  // throttle cables: throttle housing (on the bars) → carb pulley
  const thR = toRoot(new THREE.Vector3(0.03, -0.016, 0.02), c.handlebar.getObjectByName('throttleHousing') || c.handlebar);
  const pul = cpos.clone().add(new THREE.Vector3(0, 0.01, 0.045));
  const thc = P.cable([thR.toArray(), [thR.x + 0.08, thR.y - 0.12, 0.12], [1.0, 0.92, 0.1], [0.82, 0.84, 0.09], [pul.x + 0.05, pul.y + 0.03, 0.06], pul.toArray()], { adjuster: true });
  const thc2 = P.cable([[thR.x, thR.y - 0.008, thR.z], [thR.x + 0.07, thR.y - 0.13, 0.11], [1.0, 0.9, 0.09], [0.82, 0.82, 0.08], [pul.x + 0.04, pul.y + 0.0, 0.06], [pul.x, pul.y - 0.01, pul.z]]);
  add('throttle_cables', 'Throttle cables (pull / return)', 'fuel', wrap('throttleCables', thc, thc2), { ex: [0.05, 0.4, 0.25], d: 0.1, desc: 'Push-pull throttle cable pair from the twist-grip to the carburettor pulley.', mat: 'Steel inner, PVC outer', kg: 0.15 });
  const clR = toRoot(new THREE.Vector3(0.04, -0.004, -0.012), c.levers.clutch);
  const clc = P.cable([clR.toArray(), [clR.x + 0.08, clR.y - 0.1, -0.16], [1.0, 0.88, -0.12], [0.84, 0.7, -0.105], [0.72, 0.6, -0.09], [0.662, 0.552, -0.058]], { adjuster: true });
  add('clutch_cable', 'Clutch cable', 'controls', clc, { ex: [0.05, 0.35, -0.3], d: 0.1, desc: 'Clutch cable from the left lever to the lifter arm on the left crankcase.', mat: 'Steel inner, PVC outer', kg: 0.12 });
  const spdP = toRoot(new THREE.Vector3(K.offset - 0.03, -K.steerS + 0.01, 0.084), b.rig.forkSlider);
  const spc = P.cable([spdP.toArray(), [1.295, 0.42, 0.08], [1.24, 0.54, 0.085], [1.165, 0.67, 0.085], [1.095, 0.78, 0.078], [1.035, 0.87, 0.075], [1.045, 0.97, 0.055], [1.09, 1.03, -0.01], [1.108, 1.058, -0.046]]);
  add('speedo_cable', 'Speedometer cable', 'electrical', spc, { ex: [0.4, 0.1, 0.3], d: 0.1, desc: 'Flexible drive cable from the front-hub gearbox to the speedometer.', mat: 'Steel inner, PVC outer', kg: 0.1 });

  // ═══════════════ EXHAUST (F-2000) ═══════════════
  // Both header pipes (18320 A / 18321 B) leave the two front ports, drop in front of the cylinder,
  // swing to the RIGHT and run back stacked one above the other along the right side of the barrel
  // under one perforated heat shield (ref 8), over the clutch cover, behind the engine under the
  // right side cover. There each slips into its silencer's link pipe: the upper one goes straight up
  // to the right silencer, the lower one crosses under the airbox to the left silencer. Two short
  // black silencers (18310 R / 18410 L) sit high under the seat, each with a perforated rear guard (9)
  // and a bronze end cap.
  const ports = c.headPorts.exhaust.map((p) => ({
    pos: toRoot(p.pos, hf), dir: p.dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), -K.tilt).normalize(),
  }));
  ports.sort((a, b2) => a.pos.z - b2.pos.z); // [left port, right port]
  // z: the silencer body must stay inboard of the side cover it tucks under (cover skin ≈ 0.19 at
  // the vent); at 0.142 its outer guard and end ring broke through the cover on both sides
  const SIL = { x: 0.075, y: 0.752, z: 0.126, len: 0.27, dia: 0.096 };
  const sil = {};
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const m = P.muffler({ length: SIL.len, dia: SIL.dia, shape: 'round', endCap: 'flat', sparkArrestor: false, inletDia: 0.036, outletDia: 0.034, material: mat.silencer, capMaterial: mat.silencer, bracket: false });
    // bronze end piece: two stepped rings and a flat face round the dark outlet (photos: x −0.045…−0.09)
    const e0 = -SIL.len / 2;
    m.add(P.lathe([[0.017, e0 - 0.05], [0.033, e0 - 0.05], [0.037, e0 - 0.046], [0.038, e0 - 0.034], [0.0415, e0 - 0.032], [0.043, e0 - 0.028], [0.043, e0 - 0.018], [0.0465, e0 - 0.016], [0.05, e0 - 0.012], [0.05, e0 + 0.004], [0.017, e0 + 0.004]], { axis: 'x', segments: 40, closed: true, material: mat.silencerCap, name: 'endRing' }));
    const op = m.getObjectByName('outletPipe');
    if (op) { op.material = M.blackSteel; op.position.x = e0 - 0.052; }
    const rv = m.getObjectByName('rivets'); if (rv) rv.material = M.blackSteel;
    m.userData.outlet.pos.x = e0 - 0.052;
    // perforated guard on the top/outer rear of the body
    const gHoles = [{ x: -0.045, y: 0.0, r: 0.011 }, { x: -0.012, y: 0.0, r: 0.011 }, { x: 0.021, y: 0.0, r: 0.011 }, { x: 0.052, y: 0.0, r: 0.008 }];
    const gp = P.plate(P.roundedRectPoints(0.14, 0.05, 0.012, 3), 0.0025, { material: M.blackSteel, holes: gHoles, bevel: 0.0006 }).geometry;
    S.wrapAroundX(gp, SIL.dia / 2 + 0.006);
    const guardM = mk(gp, M.blackSteel, 'guard');
    guardM.position.z = SIL.dia / 2 + 0.006; // arc centred on the silencer axis, middle facing +Z
    const guard = wrap('guard', guardM);
    guard.position.x = -0.05; guard.rotation.x = s > 0 ? -0.6 : -(Math.PI - 0.6); // turned up and outboard
    m.add(guard);
    // hanger lug on top
    const lug = P.plate(P.roundedHull([[-0.02, 0, 0.012], [0.02, 0, 0.012], [0, 0.04, 0.011]]), 0.005, { material: M.blackSteel, holes: [{ x: 0, y: 0.04, r: 0.005 }] });
    lug.position.set(0.06, SIL.dia / 2 - 0.006, 0); m.add(lug);
    m.position.set(SIL.x, SIL.y, s * SIL.z);
    m.rotation.z = -0.03;
    m.updateMatrix();
    const inlet = m.userData.inlet.pos.clone().applyMatrix4(m.matrix);
    sil[side] = { obj: m, inlet, fwd: new THREE.Vector3(1, 0, 0).applyQuaternion(m.quaternion).normalize() };
    add(`silencer_${side}`, `Silencer, ${side}`, 'exhaust', m, {
      ex: [-0.25, 0.2, s * 0.42], d: 0.1,
      desc: `The ${side} of the NX’s two short silencers (${s < 0 ? '18410' : '18310'}-MN9), high under the seat: black body, perforated rear guard, bronze end ring. The ${s < 0 ? 'lower' : 'upper'} header feeds it.`, mat: 'Steel, black heat-resistant paint', kg: 2.6,
    });
  }
  // stacked run along the right of the barrel: upper (A, right port) and lower (B, left port)
  const runA = [[0.905, 0.6, 0.118], [0.84, 0.605, 0.15], [0.7, 0.622, 0.152], [0.6, 0.64, 0.14], [0.53, 0.663, 0.115], [0.4, 0.69, 0.102]];
  const runB = [[0.915, 0.553, 0.128], [0.84, 0.562, 0.152], [0.7, 0.58, 0.152], [0.6, 0.598, 0.142], [0.52, 0.622, 0.112], [0.4, 0.645, 0.09]];
  const headers = {};
  for (const [i, id, run, lbl] of [[1, 'right', runA, 'A'], [0, 'left', runB, 'B']]) {
    const p = ports[i];
    const p1 = p.pos.clone().addScaledVector(p.dir, 0.05);
    const dropZ = i ? 0.03 : -0.025;
    const pts = [
      p.pos.toArray(), p1.toArray(),
      [p1.x + 0.02, p1.y - 0.07, dropZ], [p1.x + 0.0, p1.y - (i ? 0.11 : 0.16), dropZ + 0.06],
      ...run,
    ];
    const hp = P.headerPipe(pts, 0.0145, { bendRadius: 0.045, tint: false, material: mat.headerPipe, flange: true });
    headers[id] = pts;
    add(`exhaust_header_${id}`, `Exhaust header pipe ${lbl} (${id} port)`, 'exhaust', hp, {
      ex: [0.22, -0.1, 0.3 + i * 0.08], d: 0.15,
      desc: `Header ${lbl} from the ${id} exhaust port: forward and down in front of the cylinder, then back along the right side of the barrel ${i ? 'above' : 'below'} its twin under the perforated heat shield, to the ${i ? 'right' : 'left'} silencer's link pipe.`, mat: 'Steel, black heat-resistant paint', kg: 1.4, spec: 'Ø29 mm, 2-into-2',
    });
  }
  // link pipes from the slip joints to the silencers. Each one arrives along the silencer axis and slides
  // 12 mm into the silencer's inlet stub (the old routes overshot to x 0.255–0.27 and hooked back into
  // the stub). The left one crosses under the airbox (bottom y 0.665) between the battery box (x ≤ 0.30)
  // and the shock top (x ≥ 0.39), then climbs outboard of the regulator to the left silencer.
  const into = (side, k) => sil[side].inlet.clone().addScaledVector(sil[side].fwd, k).toArray();
  const linkR = [[0.405, 0.69, 0.102], [0.36, 0.722, 0.118], into('right', 0.03), into('right', -0.012)];
  const linkL = [[0.405, 0.645, 0.09], [0.385, 0.643, 0.06], [0.37, 0.645, 0.0], [0.362, 0.652, -0.07], [0.352, 0.69, -0.122], into('left', 0.03), into('left', -0.012)];
  const lkR = P.headerPipe(linkR, 0.0145, { bendRadius: 0.04, tint: false, flange: false, material: mat.headerPipe });
  const lkL = P.headerPipe(linkL, 0.0145, { bendRadius: 0.04, tint: false, flange: false, material: mat.headerPipe });
  add('exhaust_link_pipes', 'Silencer link pipes', 'exhaust', wrap('linkPipes', lkR, lkL), { ex: [-0.15, 0.05, 0.0], d: 0.13, desc: 'Link pipes welded to each silencer: the right one rises straight to the right silencer, the left one crosses under the airbox behind the shock to the left silencer.', mat: 'Steel, black', kg: 0.9 });
  // perforated heat shield over the stacked pipes (ref 8): 330 × 95 mm, bent round the pair
  {
    const hsHoles = [];
    // two staggered rows of big Ø17 mm punched holes (reference photo 1)
    for (let k = 0; k < 9; k++) for (const j of [-1, 1]) hsHoles.push({ x: -0.128 + k * 0.032 + (j > 0 ? 0.016 : 0), y: j * 0.019, r: 0.0085 });
    // big end radii (pressed plate, photo 1) and a shallow 55° wrap: at R = 0.05 the 0.085 m strip
    // curled into a near half-pipe whose top and bottom read as chamfered faces of a solid block
    const hsg = P.plate(P.roundedRectPoints(0.33, 0.088, 0.04, 8), 0.0018, { material: mat.heatShield, holes: hsHoles, bevel: 0 }).geometry;
    const R = 0.09;
    S.wrapAroundX(hsg, R);
    const hsm = mk(hsg, mat.heatShield, 'heatShield');
    hsm.position.z = 0.05; // middle 50 mm outboard of the pipe-pair centre line, edges curling in
    const hs = wrap('heatShieldR', hsm);
    const a0 = V(0.89, 0.577, 0.15), a1 = V(0.6, 0.619, 0.148);
    hs.position.copy(a0.clone().lerp(a1, 0.5));
    const X = a0.clone().sub(a1).normalize(), Z = V(0, 0, 1), Y = new THREE.Vector3().crossVectors(Z, X).normalize();
    hs.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    add('heat_shield_front', 'Exhaust heat shield (right side)', 'exhaust', hs, { ex: [0.1, 0.05, 0.4], d: 0.1, desc: 'Perforated pressed heat shield bolted over the two stacked header pipes on the right of the cylinder (F-2000 ref 8).', mat: 'Steel, satin silver', kg: 0.3 });
  }
  const clamps = new THREE.Group(); clamps.name = 'exhaustClamps';
  for (const [y, z] of [[0.69, 0.102], [0.645, 0.09]]) {
    const cl = P.exhaustClamp({ dia: 0.036 });
    cl.position.set(0.41, y, z);
    cl.rotation.y = Math.PI / 2; cl.rotation.order = 'YXZ'; cl.rotation.x = 0.2;
    clamps.add(cl);
  }
  add('exhaust_clamps', 'Exhaust joint clamps', 'exhaust', clamps, { ex: [-0.1, 0.0, 0.62], d: 0.15, desc: 'Band clamps (ref 11) sealing the header slip joints (ref 12) into the link pipes.', mat: 'Stainless steel', kg: 0.1 });
  const hangers = new THREE.Group(); hangers.name = 'silencerHangers';
  for (const s of [-1, 1]) {
    const h = P.plate(P.roundedHull([[0, 0, 0.012], [0.0, 0.05, 0.01]]), 0.005, { material: M.blackSteel, holes: [{ x: 0, y: 0, r: 0.005 }] });
    h.position.set(SIL.x + 0.06, SIL.y + SIL.dia / 2 + 0.03, s * (SIL.z - 0.03)); hangers.add(h);
  }
  add('silencer_hangers', 'Silencer hangers', 'frame', hangers, { ex: [-0.15, 0.1, 0], d: 0.05, desc: 'Brackets on the seat rails carrying the two silencers via rubber grommets.', mat: 'Steel plate', kg: 0.2 });
  // hard points for the configurator's exhaust slot (./slots.js): bike-root space
  c.refs = c.refs || {};
  c.refs.exhaust = {
    ports, SIL,
    sil: Object.fromEntries(['left', 'right'].map((k) => [k, { inlet: sil[k].inlet.clone(), fwd: sil[k].fwd.clone(), centre: sil[k].obj.position.clone() }])),
    slip: { right: V(...linkR[0]), left: V(...linkL[0]) }, // header → link slip joints (A upper / B lower)
    links: { right: linkR.map((q) => V(...q)), left: linkL.map((q) => V(...q)) },
    hangers: [-1, 1].map((s) => V(SIL.x + 0.06, SIL.y + SIL.dia / 2 + 0.03, s * (SIL.z - 0.03))),
  };

  // ═══════════════ ELECTRICS ═══════════════
  const bat = P.battery({ w: 0.088, h: 0.13, d: 0.135 });
  bat.position.set(0.255, 0.675, 0);
  add('battery', 'Battery', 'electrical', bat, { ex: [-0.15, 0.3, -0.4], d: 0.15, desc: 'Lead-acid battery in a rubber-strapped box under the seat.', mat: 'Polypropylene case, lead plates', kg: 4.2, spec: c.specs.electrical.battery });
  const cdi = P.cdiBox();
  cdi.position.set(0.14, 0.79, 0.05);
  add('cdi_unit', 'CDI ignition unit', 'electrical', cdi, { ex: [-0.15, 0.4, 0.3], d: 0.15, desc: 'Digital capacitor-discharge ignition with electronic advance.', mat: 'Potted electronics, plastic case', kg: 0.25, spec: c.specs.engine.ignition });
  const reg = P.regulator();
  reg.position.set(0.33, 0.735, -0.092); reg.rotation.y = Math.PI; // inboard of the left silencer / link-pipe stub
  add('regulator_rectifier', 'Regulator / rectifier', 'electrical', reg, { ex: [-0.1, 0.25, -0.45], d: 0.15, desc: 'Finned regulator-rectifier converting the alternator AC to regulated 14 V DC.', mat: 'Aluminium heat sink', kg: 0.3 });
  const coil = P.ignitionCoil();
  coil.position.set(0.8, 0.892, 0.0); coil.rotation.z = 0.35;
  add('ignition_coil', 'Ignition coil', 'electrical', coil, { ex: [0.0, 0.45, 0.32], d: 0.12, desc: 'HT coil hung under the backbone beneath the tank.', mat: 'Epoxy-potted windings', kg: 0.4 });
  const plugTop = toRoot(c.headPorts.sparkPlug.pos.clone().addScaledVector(c.headPorts.sparkPlug.dir, 0.075), hf);
  const htl = P.tube([[0.765, 0.88, 0], [0.8, 0.84, 0.03], plugTop.toArray()], 0.0035, { material: M.wire });
  add('ht_lead', 'HT lead', 'electrical', htl, { ex: [0.05, 0.4, 0.3], d: 0.12, desc: 'High-tension lead from the coil to the plug cap.', mat: 'Silicone-insulated copper', kg: 0.03 });
  const loom = P.wireLoom([[1.06, 1.06, 0.04], [0.99, 0.98, 0.045], [0.8, 0.905, 0.04], [0.6, 0.83, 0.05], [0.35, 0.8, 0.06], [0.05, 0.835, 0.05], [-0.05, 0.885, 0.04], [-0.29, 0.91, 0.02]], { wires: 5 });
  add('wiring_loom', 'Main wiring loom', 'electrical', loom, { ex: [0, 0.38, 0.12], d: 0.15, desc: 'Main harness running along the backbone to the rear electrics.', mat: 'PVC-insulated copper, tape', kg: 1.2 });
  const fuse = P.roundedBox(0.05, 0.03, 0.035, 0.005, { material: M.blackPlastic, name: 'fuseBox' });
  fuse.position.set(0.2, 0.8, -0.06);
  add('fuse_box', 'Fuse box', 'electrical', fuse, { ex: [-0.2, 0.42, -0.25], d: 0.15, desc: 'Blade-fuse holder (main 20 A + circuit fuses).', mat: 'ABS', kg: 0.05 });
  const relay = P.roundedBox(0.035, 0.04, 0.03, 0.006, { material: M.greyPlastic, name: 'starterRelay' });
  relay.position.set(0.198, 0.782, 0.057); // inboard of the right silencer
  add('starter_relay', 'Starter relay (solenoid)', 'electrical', relay, { ex: [-0.2, 0.42, 0.25], d: 0.15, desc: 'Heavy-duty magnetic switch feeding battery current to the starter motor.', mat: 'Plastic body, copper contacts', kg: 0.12 });
  // down the gap between the battery box and the airbox, under the left link pipe's crossing, then
  // forward outboard of the shock top to the starter terminal
  const sCable = P.tube([[0.255, 0.8, 0.05], [0.311, 0.72, 0.06], [0.315, 0.64, 0.066], [0.42, 0.61, 0.068], [0.56, 0.612, 0.035], [K.crank.x - 0.098, K.crank.y + 0.185, 0.0]], 0.0045, { material: M.wire });
  add('starter_cable', 'Starter motor cable', 'electrical', sCable, { ex: [-0.05, 0.3, 0.2], d: 0.15, desc: 'Heavy battery cable from the relay to the starter motor terminal.', mat: 'Copper, PVC', kg: 0.15 });

  // oil lines (frame tank → engine)
  const ol1 = P.hose([[0.925, 0.29, -0.02], [0.88, 0.285, -0.05], [0.84, 0.31, -0.078], [0.80, 0.33, -0.078]], 0.0065, { clamps: true, material: M.rubber });
  const ol2 = P.hose([[0.94, 0.32, 0.02], [0.9, 0.31, 0.06], [0.86, 0.33, 0.082], [0.82, 0.35, 0.082]], 0.0065, { clamps: true, material: M.rubber });
  add('oil_lines', 'Oil feed & return lines', 'cooling', wrap('oilLines', ol1, ol2), { ex: [0.3, -0.1, 0], d: 0.2, desc: 'Braided-rubber feed (tank → pump) and return (scavenge → tank) lines of the dry-sump system.', mat: 'Reinforced rubber, steel banjos', kg: 0.3 });
  const breather = P.hose([[0.98, 0.9, 0.02], [1.0, 0.8, 0.04], [0.92, 0.75, 0.06], [0.78, 0.76, 0.05]], 0.004, { material: M.rubber });
  add('oil_tank_breather', 'Oil-tank breather hose', 'cooling', breather, { ex: [0.2, 0.2, 0.2], d: 0.2, desc: 'Breather from the top of the frame oil tank to the crankcase/airbox.', mat: 'Rubber', kg: 0.03 });

  // geometry points
  g.seat.set(0.43, 0.892, 0);
  g.headlight.set(1.31, 1.028, 0);
  g.tailLight.set(-0.39, 0.912, 0);
  const so = sil.right.obj.userData.outlet.pos.clone().applyMatrix4(sil.right.obj.matrix);
  g.exhaustOutlet.copy(so);
}
