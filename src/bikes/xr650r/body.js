// Honda XR650R bodywork, fuel/intake, exhaust, cooling, electrics and controls.
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, paint, plastic, powder } from '../../core/materials.js';
import { V, D2R, mk, group, take, stdMat, M4, mergeGeos, panelGeometry, smoothPanelGeometry, skinDecal } from './util.js';
import { buildBodywork } from './bodywork.js';
import { panelShell, smoothClosed, sstep, pl } from './surf.js';

export function buildBody(ctx) {
  const { b, L, C } = ctx;
  const add = ctx.add;
  const red = plastic(C.primary, { roughness: 0.38 });
  const redGloss = plastic(C.primary, { gloss: true });
  const white = plastic(C.secondary, { roughness: 0.42 });
  const whitePanel = plastic(C.secondary, { gloss: true }); // semi-gloss moulded PP: catches the studio highlights
  const seatMat = stdMat(`xr650r:seat:${C.seat}`, { color: new THREE.Color(C.seat), roughness: 0.7, metalness: 0 });
  const steer = b.rig.steer;
  b.root.updateMatrixWorld(true);
  const W = (obj, p) => obj.localToWorld(p.clone());
  const WD = (obj, d) => d.clone().transformDirection(obj.matrixWorld);

  buildBodywork(ctx);
  const pc = ctx.petcock;

  // ════════════════════ SKID PLATE ════════════════════
  // Realism review: was a flat tray with 40 mm lips. The OEM plate (studio photo) is a deep pan: flat bottom
  // under the cradle rails, nose swept up in front of the downtube split, and side walls whose top edge runs
  // in one straight diagonal from ≈(0.75, 0.345) at the rear of the cases up to the front-top corner
  // (≈0.49 m) — the big bright triangle under the water pump in every side photo.
  const skid = new THREE.Group(); skid.name = 'skidPlate';
  {
    const skidMat = stdMat('xr650r:skid', { color: 0xdcdfe0, metalness: 0.2, roughness: 0.4 });
    const yB = 0.303, T = 0.004; // OEM ground clearance 305 mm
    // bottom centreline in side view: flat, then a 70 mm radius sweep up into the front face
    const path = [];
    // Bike pass 2: the photos show no square front. The nose is one long sweep, a quarter ellipse from the flat floor at
    // x 0.855 up to the pointed front top at (1.0, 0.50); the wall top climbs steeply behind the water pump, then flattens.
    const xF = 0.855, nA = 0.145, nB = 0.199;
    for (let i = 0; i <= 18; i++) path.push(new THREE.Vector2(0.54 + (xF - 0.54) * i / 18, yB));
    for (let i = 1; i <= 17; i++) { const a = -Math.PI / 2 + (i / 17) * 1.3; path.push(new THREE.Vector2(xF + nA * Math.cos(a), yB + nB + nB * Math.sin(a))); }
    // wall-top line (side view) through A → B
    const Bp = new THREE.Vector2(1.0, 0.507);
    const flare = 0.55, rCorner = 0.022, wb = 0.092; // walls flare out past the water pump / lower hoses
    const rows = [];
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      // section i spans from the bottom centreline point p to a point on the wall-top line; along the flat
      // part that point is straight above p, round the nose the targets advance monotonically to the
      // front-top corner so neighbouring sections never cross (no folds in the walls)
      const yLine = (x) => pl([[0.54, 0.332], [0.75, 0.336], [0.79, 0.346], [0.83, 0.39], [0.862, 0.44], [0.9, 0.48], [1.0, 0.507]], x);
      let target;
      if (i <= 18) target = new THREE.Vector2(p.x, yLine(p.x));
      else { const f = (i - 18) / (path.length - 1 - 18), tx = xF + (Bp.x - xF) * f; target = new THREE.Vector2(tx, yLine(tx)); }
      const u = target.clone().sub(p);
      let h = u.length(); u.normalize();
      if (target.y < p.y + 0.001) { u.set(0, 1); h = 0; }
      h = 0.5 * (h + 0.028 + Math.hypot(h - 0.028, 0.03)); // soft max(h, 28 mm): no fold where the diagonal starts
      h = Math.min(h, 0.2);
      if (p.x < 0.6) h = 0.028 + 0.006 * (0.6 - p.x) / 0.06; // short rear lip
      // U profile (lateral z, height v along u), left top → right top
      const prof = [];
      // right wall: press-formed bulge clearing the water-pump cover and the lower-hose clamp
      const bulge = (sd, v) => (sd > 0 ? 0.042 * Math.exp(-(((p.x - 0.862) / 0.072) ** 2) - (((v - 0.08) / 0.07) ** 2)) : 0);
      const wall = (sd, v) => [sd * (wb + Math.max(0, v - rCorner) * flare + bulge(sd, v)), v];
      for (let k = 0; k <= 6; k++) prof.push(wall(-1, h - (h - rCorner) * k / 6));
      for (let k = 1; k < 6; k++) { const a = Math.PI + (k / 6) * Math.PI / 2; prof.push([-wb + rCorner + rCorner * Math.cos(a), rCorner + rCorner * Math.sin(a)]); }
      for (let k = 0; k <= 6; k++) prof.push([-(wb - rCorner) + 2 * (wb - rCorner) * k / 6, 0]);
      for (let k = 1; k < 6; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI / 2; prof.push([wb - rCorner + rCorner * Math.cos(a), rCorner + rCorner * Math.sin(a)]); }
      for (let k = 0; k <= 6; k++) prof.push(wall(1, rCorner + (h - rCorner) * k / 6));
      rows.push(prof.map(([z, v]) => new THREE.Vector3(p.x + u.x * v, p.y + u.y * v, z)));
    }
    // shell: outer surface (rows) + inner offset + rim
    const nr = rows.length, nc = rows[0].length;
    const pos = [], idx = [];
    const put = (v) => { pos.push(v.x, v.y, v.z); return pos.length / 3 - 1; };
    const outerI = rows.map((r) => r.map(put));
    const innerI = rows.map((r, i) => r.map((v, j) => {
      const a = rows[Math.min(nr - 1, i + 1)][j].clone().sub(rows[Math.max(0, i - 1)][j]);
      const b = r[Math.min(nc - 1, j + 1)].clone().sub(r[Math.max(0, j - 1)]);
      const n = new THREE.Vector3().crossVectors(b, a).normalize();
      return put(v.clone().addScaledVector(n, T));
    }));
    const quad = (a, b, c, e, flip) => (flip ? idx.push(a, c, b, a, e, c) : idx.push(a, b, c, a, c, e));
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
      quad(outerI[i][j], outerI[i + 1][j], outerI[i + 1][j + 1], outerI[i][j + 1], false);
      quad(innerI[i][j], innerI[i + 1][j], innerI[i + 1][j + 1], innerI[i][j + 1], true);
    }
    // rims: wall tops (j = 0 and nc-1) along i, and the two ends (i = 0, nr-1) along j
    const rim = (oa, ob, ia, ib, flip) => quad(oa, ob, ib, ia, flip);
    for (let i = 0; i < nr - 1; i++) { rim(outerI[i][0], outerI[i + 1][0], innerI[i][0], innerI[i + 1][0], true); rim(outerI[i][nc - 1], outerI[i + 1][nc - 1], innerI[i][nc - 1], innerI[i + 1][nc - 1], false); }
    for (let j = 0; j < nc - 1; j++) { rim(outerI[0][j], outerI[0][j + 1], innerI[0][j], innerI[0][j + 1], false); rim(outerI[nr - 1][j], outerI[nr - 1][j + 1], innerI[nr - 1][j], innerI[nr - 1][j + 1], true); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const plateMesh = mk(g, skidMat, 'plate');
    plateMesh.material.side = THREE.DoubleSide;
    skid.add(plateMesh);
    // mounting bolts: two into the cradle rails at the rear of each wall, two through the nose into the downtube lug
    const bh = P.boltHeadGeometry(0.0065, 'flange');
    const bl = [];
    for (const sd of [-1, 1]) for (const x of [0.6, 0.86]) bl.push([bh, M4([x, yB - 0.001, sd * 0.06], [Math.PI / 2, 0, 0])]); // up through the bottom into the cradle rails
    for (const sd of [-1, 1]) bl.push([bh, M4([xF + nA * Math.sqrt(1 - ((yB + nB - 0.44) / nB) ** 2) + 0.0005, 0.44, sd * 0.035], [0, Math.PI / 2, -0.3])]);
    skid.add(mk(mergeGeos(bl), M.zincBolt, 'bolts'));
  }
  add({ id: 'skid_plate', name: 'Skid plate', group: 'bodywork', object: skid, parent: b.root, explode: [0, -0.22, 0], explodeDelay: 0.05,
    info: { desc: 'Deep one-piece skid plate in silver plastic: flat under the cradle rails, nose swept up in front of the downtube split and tall side walls guarding the water pump and the case bottoms.', material: 'Polypropylene, NH-146M Accurate Silver', massKg: 1.3, spec: '4 mm' } });

  // ════════════════════ INTAKE: CARB, BOOTS, AIRBOX ════════════════════
  const head = ctx.head;
  const pin = ctx.headPorts.intake[0];
  const inPos = W(head, pin.pos), inDir = WD(head, pin.dir);
  const carb = P.carburetor({ type: 'slide', bore: 0.042, material: stdMat('xr650r:carb', { color: 0xbcbfc0, metalness: 0.8, roughness: 0.45 }) });
  const carbPos = inPos.clone().addScaledVector(inDir, 0.085);
  carb.position.copy(carbPos);
  carb.rotation.z = Math.atan2(-inDir.y, -inDir.x) * 0.55;
  add({ id: 'carburettor', name: 'Carburettor (Keihin PE 42 mm round slide)', group: 'fuel', object: carb, parent: b.root, explode: [-0.05, 0.28, 0.35], explodeDelay: 0.12,
    info: { desc: 'Keihin piston-valve (round-slide) carburettor with accelerator pump. US bikes were jetted lean and corked; uncorked it is the heart of the Pig\'s 50+ rwhp.', material: 'Die-cast aluminium, brass jets', massKg: 1.3, spec: ctx.S?.engine?.carb?.split(';')[0] ?? 'Keihin PE 42 mm' } });
  b.root.updateMatrixWorld(true);
  const cOut = W(carb, carb.userData.outlet.pos), cIn = W(carb, carb.userData.inlet.pos);
  const ib = P.intakeBoot(cOut, inPos, { r: 0.026, ribs: 1 });
  add({ id: 'intake_boot', name: 'Intake manifold (insulator)', group: 'fuel', object: ib, parent: b.root, explode: [0.0, 0.32, 0.26], explodeDelay: 0.15,
    info: { desc: 'Rubber insulator joining the carburettor to the cylinder-head intake port.', material: 'Nitrile rubber', massKg: 0.15, spec: '' } });
  // Airbox: side profile shaped to the space that is really free — under the seat base, behind the shock
  // top and IN FRONT of the rear tyre's arc at full bump (the rear wall follows the tyre envelope with the
  // swingarm fully compressed, so the knobs never pass through it in ride mode).
  const ab = new THREE.Group(); ab.name = 'airbox';
  const abProf = P.filletPolygon([[0.348, 0.752], [0.462, 0.735], [0.47, 0.806], [0.4, 0.823], [0.31, 0.86], [0.276, 0.853], [0.3, 0.812]], 0.02, 4);
  ab.add(mk(P.plateGeometry(abProf, 0.17, { bevel: 0.018, bevelSegments: 3, creaseAngle: 50 }), M.blackPlastic, 'box'));
  const abLidProf = P.filletPolygon([[0.36, 0.77], [0.445, 0.755], [0.45, 0.796], [0.39, 0.81], [0.315, 0.84], [0.325, 0.808]], 0.012, 3);
  const abLid = mk(P.plateGeometry(abLidProf, 0.008, { bevel: 0.002 }), M.blackPlastic, 'lid');
  abLid.position.z = -0.087; ab.add(abLid);
  const abRo = 0.046; // realism review: the real air boot is a big ribbed black rubber duct (≈110 mm tall) filling the gap below the seat nose
  const abSpigot = P.lathe([[abRo - 0.003, -0.012], [abRo + 0.008, -0.012], [abRo + 0.008, 0], [abRo + 0.003, 0.004], [abRo + 0.003, 0.04], [abRo + 0.006, 0.043], [abRo + 0.006, 0.05], [abRo - 0.003, 0.05], [abRo - 0.003, -0.012]], { segments: 32, axis: 'x', closed: true, material: M.rubber });
  abSpigot.position.set(0.466, 0.766, 0); ab.add(abSpigot);
  ab.userData.outlet = { pos: V(0.516, 0.766, 0), dir: V(1, 0, 0), r: abRo };
  // Right side only (studio photo; OM 2007 p57 shows the left side open round the shock reservoir): a black moulding
  // continues the side cover forward over the top of the frame upright, with raised ribs. Contour is a photo estimate.
  {
    const wallOut = smoothClosed([[0.44, 0.69], [0.46, 0.73], [0.478, 0.78], [0.49, 0.798], [0.53, 0.792], [0.56, 0.777], [0.583, 0.755], [0.598, 0.727], [0.594, 0.712], [0.57, 0.7], [0.5, 0.688]], 5);
    const wz = (x) => 0.126 + 0.02 * sstep(0.465, 0.51, x) - 0.006 * sstep(0.56, 0.6, x);
    ab.add(mk(panelShell(wallOut, wz, { thickness: 0.003, roll: 0.004, flange: 0.006, side: 1, samples: 100, rings: 10 }), M.blackPlastic, 'airboxWall_R'));
    const ribs = [];
    const rib = (x0, y0, x1, y1) => { const l = Math.hypot(x1 - x0, y1 - y0); ribs.push([new THREE.BoxGeometry(l, 0.004, 0.006), M4([(x0 + x1) / 2, (y0 + y1) / 2, wz((x0 + x1) / 2) + 0.002], [0, 0, Math.atan2(y1 - y0, x1 - x0)])]); };
    rib(0.502, 0.777, 0.562, 0.765); rib(0.5, 0.75, 0.58, 0.739); rib(0.5, 0.721, 0.578, 0.714);
    rib(0.512, 0.722, 0.538, 0.772); rib(0.54, 0.717, 0.562, 0.764);
    ab.add(mk(mergeGeos(ribs), stdMat('xr650r:airboxRib', { color: 0x2c2d2f, roughness: 0.5, metalness: 0 }), 'ribs'));
  }
  add({ id: 'airbox', name: 'Airbox', group: 'fuel', object: ab, parent: b.root, explode: [-0.1, 0.45, 0.0], explodeDelay: 0.08,
    info: { desc: 'Moulded airbox under the seat with the intake snorkel on top (US bikes: restrictor snorkel fitted).', material: 'Polypropylene', massKg: 1.0, spec: '' } });
  b.root.updateMatrixWorld(true);
  const abOut = W(ab, ab.userData.outlet.pos);
  const ab2 = P.intakeBoot(abOut, cIn, { r: 0.05, rEnd: 0.032, ribs: 4, material: stdMat('xr650r:airBoot', { color: 0x161617, roughness: 0.78, metalness: 0 }) });
  add({ id: 'airbox_boot', name: 'Air boot (airbox → carb)', group: 'fuel', object: ab2, parent: b.root, explode: [-0.05, 0.38, 0.2], explodeDelay: 0.1,
    info: { desc: 'Flexible rubber boot connecting the airbox to the carburettor bellmouth.', material: 'Rubber', massKg: 0.2, spec: '' } });
  const filt = P.lathe([[0.0, -0.06], [0.05, -0.06], [0.06, -0.04], [0.06, 0.05], [0.05, 0.065], [0, 0.065]], { segments: 32, axis: 'x', material: M.airFilterFoam });
  filt.position.set(0.0, 0.0, 0); filt.scale.set(0.8, 0.72, 0.85);
  const fG = new THREE.Group(); fG.add(filt); fG.position.set(0.392, 0.783, 0);
  add({ id: 'air_filter', name: 'Air filter (oiled foam)', group: 'fuel', object: fG, parent: b.root, explode: [-0.1, 0.6, 0.3], explodeDelay: 0.15,
    info: { desc: 'Two-stage oiled-foam filter element on a cage inside the airbox.', material: 'Polyurethane foam', massKg: 0.12, spec: '' } });
  const fl = P.tube([W(pc, pc.userData.outlet), V(0.68, 0.675, -0.1), V(0.67, 0.68, -0.07), V(carbPos.x + 0.005, carbPos.y - 0.05, -0.035)], 0.0045, { material: stdMat('xr650r:fuelLine', { color: 0x3a3a3a, roughness: 0.5, transparent: true, opacity: 0.85 }) });
  add({ id: 'fuel_line', name: 'Fuel line', group: 'fuel', object: fl, parent: b.root, explode: [0, 0.45, -0.3], explodeDelay: 0.1,
    info: { desc: 'Fuel hose from the petcock to the carburettor float bowl.', material: 'Fuel-resistant rubber', massKg: 0.04, spec: 'Ø6 mm ID' } });

  // ════════════════════ EXHAUST ════════════════════
  // Twin head pipes (fiche F-17: R 18320-MBN-670 / L 18420-MBN-670): both drop down the front of the engine,
  // the left one crosses in front of the downtube and slips into the right pipe's collector; the joined pipe
  // runs back over the clutch cover under a black ventilated guard into the silencer's long inlet cone.
  const pexR = ctx.headPorts.exhaust[0], pexL = ctx.headPorts.exhaust[1] || ctx.headPorts.exhaust[0];
  const exPos = W(head, pexR.pos), exDir = WD(head, pexR.dir);
  const exPosL = W(head, pexL.pos), exDirL = WD(head, pexL.dir);
  // black-anodised silencer body with aluminium end caps; rear cap at (−0.205, 0.865), rising 17° to the rear
  // (studio photo), tucked behind the right side cover.
  // realism review: the OEM end cap is a short rounded aluminium cap (≈35 mm), not a long polished bullet cone →
  // flat cap (bike pass 2, both side photos); the body length and front end are unchanged.
  const muf = P.muffler({ length: 0.432, dia: 0.118, shape: 'oval', endCap: 'flat', sparkArrestor: true, inletDia: 0.044, outletDia: 0.036, material: stdMat('xr650r:mufflerBlack', { color: 0x1d1e20, metalness: 0.55, roughness: 0.42 }), capMaterial: stdMat('xr650r:mufflerCap', { color: 0x17181a, metalness: 0.4, roughness: 0.5 }), bracket: true });
  take(muf, 'rivets'); // both photos: flat black end cap, no rivet rows, short bright outlet
  // lateral: centre z 0.134 (MODELING-SHEET: muffler "about +0.14 EST"). At the earlier 0.112 its inner face (z 0.069)
  // sat inside the rear disc (z 0.078–0.087) and on the tyre shoulder with the swingarm at full 307 mm travel.
  // Bike pass: 13 mm further out (still an estimate; no source gives the lateral position) so the caliper, which the photo
  // puts above the axle, passes inside the can at full travel.
  muf.position.set(0.0187, 0.7947, 0.147);
  muf.rotation.z = -0.297;
  b.root.updateMatrixWorld(true);
  const mIn = W(muf, muf.userData.inlet.pos);
  const sa = take(muf, 'sparkArrestor');
  const pipeMat = stdMat('xr650r:headerTint', { color: 0x474543, vertexColors: true, metalness: 0.7, roughness: 0.5 });
  const header = P.headerPipe([
    exPos,
    exPos.clone().addScaledVector(exDir, 0.06),
    V(1.0, 0.6, 0.07),
    V(0.985, 0.534, 0.085),
    V(0.9, 0.566, 0.15),
    V(0.76, 0.617, 0.152),
    V(0.665, 0.643, 0.128),
    V(0.585, 0.646, 0.083), // behind the frame upright (photo), then over the lower subframe stay
    V(0.47, 0.664, 0.08),
    mIn.clone().add(V(0.06, -0.018, -0.006)),
    mIn,
  ], 0.019, { bendRadius: 0.055, tint: true, tintLength: 0.45, flange: true, material: pipeMat });
  const headerL = P.headerPipe([
    exPosL,
    exPosL.clone().addScaledVector(exDirL, 0.06),
    V(1.028, 0.64, -0.05),
    V(1.03, 0.57, -0.035),
    V(1.03, 0.549, 0.03),
    V(0.985, 0.541, 0.088),
  ], 0.0175, { bendRadius: 0.045, tint: true, tintLength: 0.3, flange: true, material: pipeMat });
  const hdrG = new THREE.Group(); hdrG.add(header, headerL);
  // collector sleeve where the left pipe slips in
  const coll = P.lathe([[0.0205, -0.03], [0.0235, -0.03], [0.0235, 0.03], [0.0205, 0.03]], { segments: 24, closed: true, material: pipeMat });
  { // on the pipe, aligned with it, just behind the point where the left pipe joins
    const hp = header.userData.path, at = V(0.955, 0.543, 0.112);
    let k = 1; for (let i = 1; i < hp.length - 1; i++) if (hp[i].distanceTo(at) < hp[k].distanceTo(at)) k = i;
    coll.position.copy(hp[k]); coll.quaternion.setFromUnitVectors(V(0, 1, 0), hp[k + 1].clone().sub(hp[k - 1]).normalize());
  }
  hdrG.add(coll);
  add({ id: 'header_pipe', name: 'Exhaust head pipes (twin, R + L)', group: 'exhaust', object: hdrG, parent: b.root, explode: [0.18, 0.2, 0.58], explodeDelay: 0.1,
    info: { desc: 'Two stainless head pipes, one per exhaust port: both drop down the front of the engine, the left pipe crosses over to join the right one, and the joined pipe runs back over the clutch cover to the silencer.', material: 'Stainless steel (heat-tinted)', massKg: 1.6, spec: 'Ø38 / Ø35 mm, 2-into-1' } });
  // black guard (fiche F-17 #8): one moulded shield over the level run of the joined pipe below the cylinder head, outline
  // and the two large windows traced from the studio photo (photo estimate).
  const gMat = stdMat('xr650r:pipeGuard', { color: 0x161617, metalness: 0.1, roughness: 0.6 });
  const gG = new THREE.Group();
  {
    const out = smoothClosed([[0.628, 0.628], [0.645, 0.643], [0.69, 0.65], [0.76, 0.65], [0.835, 0.646], [0.849, 0.632], [0.84, 0.6], [0.815, 0.576], [0.79, 0.567], [0.765, 0.571], [0.745, 0.596], [0.7, 0.605], [0.64, 0.612]].map(([x, y]) => [x, y + 0.02]), 4);
    const quad = (a) => P.filletPolygon(a.map(([x, y]) => [x, y + 0.02]), 0.004, 2);
    const holes = [quad([[0.695, 0.622], [0.724, 0.62], [0.733, 0.636], [0.7, 0.637]]), quad([[0.756, 0.619], [0.802, 0.616], [0.814, 0.634], [0.764, 0.637]]), quad([[0.762, 0.585], [0.782, 0.583], [0.786, 0.597], [0.768, 0.6]])];
    const zFn = (x) => 0.146 + 0.21 * (x - 0.628); // one flat face, 3 to 6 mm off the pipe at its closest
    gG.add(mk(panelGeometry(out, 0.003, zFn, { holes, bevel: 0.0008 }), gMat, 'guardShield'));
    const bh = P.boltHeadGeometry(0.005, 'flange');
    gG.add(mk(mergeGeos([[0.676, 0.65], [0.8, 0.612]].map(([x, y]) => [bh, M4([x, y, zFn(x, y) + 0.0015])])), stdMat('xr650r:boltDark', {}), 'guardBolts'));
  }
  add({ id: 'header_heat_shield', name: 'Exhaust pipe guard', group: 'exhaust', object: gG, parent: b.root, explode: [0.12, 0.25, 0.72], explodeDelay: 0.05,
    info: { desc: 'Black ventilated guard with rectangular windows bolted over the joined pipe where it passes the rider\'s right leg.', material: 'Glass-filled nylon', massKg: 0.15, spec: '' } });
  add({ id: 'silencer', name: 'Silencer (oval, black)', group: 'exhaust', object: muf, parent: b.root, explode: [-0.28, 0.25, 0.55], explodeDelay: 0.05,
    info: { desc: 'Upswept oval silencer with a black body and aluminium end caps on the right side, running behind the side cover; US models shipped with a restrictor insert ("the plug").', material: 'Aluminium body, steel end caps, glass-wool packing', massKg: 2.6, spec: ctx.S?.sound?.muffler ? 'Spark-arrester equipped' : '' } });
  const saG = new THREE.Group(); saG.add(sa); saG.position.copy(muf.position); saG.rotation.copy(muf.rotation);
  add({ id: 'spark_arrester', name: 'Spark-arrester end cap', group: 'exhaust', object: saG, parent: b.root, explode: [-0.55, 0.22, 0.55], explodeDelay: 0.05,
    info: { desc: 'USFS-approved spark-arrester screen in the outlet tube, removable for cleaning.', material: 'Stainless steel', massKg: 0.15, spec: 'USFS approved' } });
  const clamp = P.exhaustClamp({ dia: 0.046 });
  clamp.position.copy(mIn.clone().add(V(-0.0147, 0.003, 0)));
  clamp.rotation.y = Math.PI / 2; clamp.rotation.x = 0.2;
  add({ id: 'exhaust_clamp', name: 'Header-to-silencer clamp', group: 'exhaust', object: clamp, parent: b.root, explode: [-0.05, 0.25, 0.68], explodeDelay: 0.05,
    info: { desc: 'Band clamp sealing the slip joint between header and silencer.', material: 'Stainless steel', massKg: 0.05, spec: '' } });
  const mb = mk(P.plateGeometry(P.roundedHull([[0.1, 0.9, 0.012], [0.1, 0.815, 0.01], [0.2, 0.868, 0.012]]), 0.005, { holes: [{ x: 0.1, y: 0.9, r: 0.004 }] }), M.castAlu, 'bracket');
  mb.position.z = 0.1;
  add({ id: 'silencer_bracket', name: 'Silencer mount bracket', group: 'exhaust', object: mb, parent: b.root, explode: [-0.2, 0.3, 0.45], explodeDelay: 0.05,
    info: { desc: 'Rubber-isolated bracket hanging the silencer from the right subframe rail.', material: 'Aluminium', massKg: 0.08, spec: '' } });
  ctx.exhaustOutlet = W(muf, muf.userData.outlet.pos);
  // configurator exhaust slot (./slots.js): stock geometry in bike-root space
  ctx.exhaust = {
    muffler: muf, inlet: mIn.clone(), outlet: ctx.exhaustOutlet.clone(),
    headerR: header, headerL, bracket: mb,
    ports: [{ pos: exPos.clone(), dir: exDir.clone() }, { pos: exPosL.clone(), dir: exDirL.clone() }],
  };

  // ════════════════════ COOLING ════════════════════
  const radHolder = new THREE.Group();
  radHolder.position.set(0.972, 0.703, 0.092); // inboard enough that the swept-back outer edge stays under the shroud
  radHolder.rotation.z = 12 * D2R;
  const rad = P.radiator({ w: 0.13, h: 0.25, d: 0.032, filler: true, material: stdMat('xr650r:radTank', { color: 0xb8bbbd, metalness: 0.85, roughness: 0.4 }) });
  rad.rotation.y = 64 * D2R;
  radHolder.add(rad);
  const radInfo = (nm) => ({ desc: `${nm === 'right' ? 'Right' : 'Left'} aluminium radiator beside the downtube; the pair hold about 1.6 L of coolant${nm === 'right' ? ' — the right one has the pressure cap' : ''}.`, material: 'Brazed aluminium core', massKg: 1.0, spec: '108 kPa cap (right)' });
  b.root.add(radHolder); radHolder.updateMatrixWorld(true);
  const rInR = W(rad, rad.userData.inlet), rOutR = W(rad, rad.userData.outlet);
  b.root.remove(radHolder);
  const radL = P.mirrorZ(radHolder);
  const capMesh = take(rad, 'cap');
  add({ id: 'radiator_right', name: 'Radiator (right)', group: 'cooling', object: radHolder, parent: b.root, explode: [0.3, 0.12, 0.38], explodeDelay: 0.1, info: radInfo('right') });
  add({ id: 'radiator_left', name: 'Radiator (left)', group: 'cooling', object: radL, parent: b.root, explode: [0.3, 0.12, -0.38], explodeDelay: 0.1, info: radInfo('left') });
  const rcG = new THREE.Group(); rcG.add(capMesh);
  rcG.position.copy(radHolder.position); rcG.rotation.copy(radHolder.rotation);
  const capWrap = new THREE.Group(); capWrap.rotation.y = 64 * D2R; capWrap.add(capMesh); rcG.add(capWrap);
  add({ id: 'radiator_cap', name: 'Radiator pressure cap', group: 'cooling', object: rcG, parent: b.root, explode: [0.3, 0.32, 0.42], explodeDelay: 0.12,
    info: { desc: 'Pressure cap on the right radiator filler neck.', material: 'Steel', massKg: 0.04, spec: '108 kPa (1.1 kgf/cm²)' } });
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right';
    const gh = new THREE.Group();
    gh.position.set(0.972, 0.703, 0.092); gh.rotation.z = 12 * D2R;
    const grd = P.radiatorGuard({ w: 0.135, h: 0.225, louvres: 10, angle: 30, material: M.blackPlastic });
    const gw = new THREE.Group(); gw.rotation.y = 64 * D2R; grd.position.z = 0.02; gw.add(grd); gh.add(gw);
    const obj = sd < 0 ? P.mirrorZ(gh) : gh;
    add({ id: `radiator_louvre_${nm}`, name: `Radiator louvre / guard (${nm})`, group: 'cooling', object: obj, parent: b.root, explode: [0.42, 0.18, sd * 0.45], explodeDelay: 0.04,
      info: { desc: 'Black plastic louvre grille in the shroud opening that protects the radiator fins from roost.', material: 'Polypropylene', massKg: 0.08, spec: '' } });
  }
  // hoses
  const hoseMat = stdMat('xr650r:hose', { color: 0x161616, roughness: 0.8, metalness: 0 });
  const outletPart = b.partById.get('coolant_outlet').object;
  b.root.updateMatrixWorld(true);
  const headOut = W(outletPart, V(0, 0.04, 0));
  const mirror = (p) => V(p.x, p.y, -p.z);
  const yJ = V(0.985, 0.82, 0.0);
  const up = new THREE.Group();
  up.add(P.hose([headOut, V(headOut.x + 0.03, headOut.y + 0.05, 0.03), V(yJ.x - 0.02, yJ.y, 0.01), yJ], 0.011, { material: hoseMat }));
  up.add(P.hose([yJ, V(yJ.x + 0.01, yJ.y + 0.005, 0.04), rInR.clone().add(V(-0.03, 0.03, 0)), rInR], 0.0095, { material: hoseMat }));
  up.add(P.hose([yJ, V(yJ.x + 0.01, yJ.y + 0.005, -0.04), mirror(rInR).add(V(-0.03, 0.03, 0)), mirror(rInR)], 0.0095, { material: hoseMat }));
  const yp = P.lathe([[0, -0.015], [0.013, -0.015], [0.013, 0.015], [0, 0.015]], { axis: 'z', material: M.castAlu, segments: 16 });
  yp.position.copy(yJ); up.add(yp);
  add({ id: 'radiator_hose_upper', name: 'Upper radiator hoses & Y-joint', group: 'cooling', object: up, parent: b.root, explode: [0.2, 0.3, 0], explodeDelay: 0.12,
    info: { desc: 'Hot coolant from the head outlet splits at an aluminium Y-joint into the top tank of each radiator.', material: 'EPDM rubber, aluminium Y-piece', massKg: 0.3, spec: '' } });
  const eng = b.rig.engine;
  const wpIn = W(eng, ctx.ports.waterPumpIn), wpOut = W(eng, ctx.ports.waterPumpOut);
  const lowR = P.hose([rOutR, rOutR.clone().add(V(-0.03, -0.04, 0)), V(0.915, 0.46, 0.098), wpIn], 0.011, { material: hoseMat });
  add({ id: 'radiator_hose_lower_right', name: 'Lower radiator hose (right)', group: 'cooling', object: lowR, parent: b.root, explode: [0.25, -0.05, 0.4], explodeDelay: 0.12,
    info: { desc: 'Cooled coolant from the right radiator bottom tank to the water-pump inlet.', material: 'EPDM rubber', massKg: 0.12, spec: '' } });
  // between the front of the cases and the downtube, clear of the swept nose of the skid plate
  const lowL = P.hose([mirror(rOutR), mirror(rOutR).add(V(-0.025, -0.02, 0.02)), V(0.936, 0.515, -0.02), V(0.93, 0.49, 0.05), wpIn.clone().add(V(0.012, 0.024, 0.004))], 0.011, { material: hoseMat });
  add({ id: 'radiator_hose_lower_left', name: 'Lower radiator hose (left → pump)', group: 'cooling', object: lowL, parent: b.root, explode: [0.25, -0.05, -0.4], explodeDelay: 0.12,
    info: { desc: 'Crosses under the front of the engine from the left radiator to the water pump on the right.', material: 'EPDM rubber', massKg: 0.15, spec: '' } });
  const cylPart = b.partById.get('cylinder').object;
  const cylSp = W(cylPart, cylPart.userData.hose.pos);
  const feed = P.hose([wpOut, wpOut.clone().add(V(0.02, 0.05, 0)), V(cylSp.x + 0.04, cylSp.y - 0.04, 0.06), cylSp], 0.01, { material: hoseMat });
  add({ id: 'cylinder_feed_hose', name: 'Pump → cylinder hose', group: 'cooling', object: feed, parent: b.root, explode: [0.2, 0.0, 0.42], explodeDelay: 0.12,
    info: { desc: 'Short hose from the water-pump outlet into the cylinder water jacket.', material: 'EPDM rubber', massKg: 0.06, spec: '' } });
  const ofl = P.tube([V(0.95, 0.815, 0.11), V(0.92, 0.7, 0.07), V(0.915, 0.42, 0.05), V(0.885, 0.334, 0.03)], 0.0028, { material: stdMat('xr650r:overflow', { color: 0xd8d8d0, roughness: 0.4, transparent: true, opacity: 0.8 }) });
  add({ id: 'radiator_overflow_tube', name: 'Radiator overflow tube', group: 'cooling', object: ofl, parent: b.root, explode: [0.2, 0.0, 0.5], explodeDelay: 0.08,
    info: { desc: 'Breather from the cap overflow, routed down to below the engine (no reserve tank on the race bike).', material: 'Clear PVC', massKg: 0.02, spec: '' } });
  // dry-sump oil lines (frame ↔ engine)
  const oilMat = stdMat('xr650r:oilLine', { color: 0x202022, roughness: 0.55, metalness: 0.2 });
  const opPos = W(eng, V(ctx.L.oilPump.x, ctx.L.oilPump.y, 0.07));
  const oilFeed = P.hose([V(0.962, 0.405, 0.022), V(0.93, 0.37, 0.06), V(0.86, 0.35, 0.08), opPos], 0.0075, { material: oilMat });
  add({ id: 'oil_line_feed', name: 'Oil feed line (frame → pump)', group: 'cooling', object: oilFeed, parent: b.root, explode: [0.15, -0.2, 0.38], explodeDelay: 0.15,
    info: { desc: 'Takes oil from the bottom of the frame downtube reservoir to the feed side of the oil pump.', material: 'Rubber hose / steel banjo', massKg: 0.1, spec: '' } });
  const retStart = W(eng, V(-0.02, 0.105, 0.06));
  const oilRet = P.hose([retStart, V(0.728, 0.655, 0.064), V(0.742, 0.775, 0.07), V(0.84, 0.862, 0.062), V(1.04, 0.88, 0.03)], 0.0075, { material: oilMat });
  add({ id: 'oil_line_return', name: 'Oil return line (pump → frame)', group: 'cooling', object: oilRet, parent: b.root, explode: [0.15, 0.3, 0.38], explodeDelay: 0.15,
    info: { desc: 'Scavenged oil returns from the crankcase up to the top of the frame reservoir behind the steering head.', material: 'Rubber hose', massKg: 0.12, spec: '' } });

  // ════════════════════ ELECTRICAL ════════════════════
  const cdi = P.cdiBox({ w: 0.08, h: 0.055, d: 0.024 });
  cdi.position.set(0.6, 0.84, -0.06); cdi.rotation.y = Math.PI / 2;
  add({ id: 'cdi_unit', name: 'CDI ignition unit', group: 'electrical', object: cdi, parent: b.root, explode: [0, 0.5, -0.35], explodeDelay: 0.1,
    info: { desc: 'Capacitor-discharge ignition with electronic advance (6° BTDC @ 1,300 → 31° @ 3,500 rpm), fed by the AC generator exciter coil.', material: 'Potted electronics', massKg: 0.2, spec: 'AC-CDI' } });
  const coil = P.ignitionCoil({ length: 0.07, dia: 0.032 });
  coil.position.set(0.86, 0.85, 0.03); coil.rotation.y = Math.PI;
  add({ id: 'ignition_coil', name: 'Ignition coil', group: 'electrical', object: coil, parent: b.root, explode: [0, 0.6, 0.3], explodeDelay: 0.1,
    info: { desc: 'HT coil under the tank, between the frame spars.', material: 'Epoxy-potted windings', massKg: 0.25, spec: '' } });
  const reg = P.regulator({ w: 0.06, h: 0.045, d: 0.014 });
  reg.position.set(1.05, 0.83, -0.04); reg.rotation.y = -0.6; reg.rotation.z = 1.1;
  add({ id: 'regulator_rectifier', name: 'Regulator / rectifier', group: 'electrical', object: reg, parent: b.root, explode: [0.25, 0.25, -0.35], explodeDelay: 0.1,
    info: { desc: 'Finned AC regulator holding the lighting supply at 13.5–14.5 V; no battery on the XR650R.', material: 'Aluminium heatsink', massKg: 0.15, spec: '13.5–14.5 V AC' } });
  const loom = P.wireLoom([V(1.07, 0.9, 0.03), V(1.0, 0.88, 0.06), V(0.86, 0.845, 0.07), V(0.7, 0.81, 0.06), V(0.6, 0.83, 0.03), V(0.45, 0.862, 0.072), V(0.2, 0.895, 0.07), V(-0.05, 0.915, 0.068)], { wires: 4, r: 0.0018 });
  // realism review: the tail-light feed under the fender is one black sheathed cable clipped to the fender
  // underside, not four loose coloured wires dangling in view behind the side cover.
  loom.add(P.tube([V(-0.05, 0.915, 0.068), V(-0.12, 0.94, 0.05), V(-0.22, 0.952, 0.025), V(-0.29, 0.948, 0.012)], 0.0032, { material: M.blackPlastic }));
  add({ id: 'wiring_loom', name: 'Wiring loom', group: 'electrical', object: loom, parent: b.root, explode: [0, 0.4, 0.2], explodeDelay: 0.08,
    info: { desc: 'Minimal loom: generator → CDI/coil, kill switch, and the AC lighting circuit to headlight and tail light.', material: 'PVC-insulated copper', massKg: 0.4, spec: '' } });
  // nylon zip ties holding the loom (and the clutch cable) to the frame spars / subframe
  {
    const tie = new THREE.TorusGeometry(0.0075, 0.0014, 5, 14);
    const head = new THREE.BoxGeometry(0.005, 0.004, 0.006).translate(0, 0.0085, 0);
    const curve = new THREE.CatmullRomCurve3([V(1.07, 0.9, 0.03), V(1.0, 0.88, 0.06), V(0.86, 0.845, 0.07), V(0.7, 0.81, 0.06), V(0.6, 0.83, 0.03), V(0.45, 0.862, 0.072), V(0.2, 0.895, 0.07), V(-0.05, 0.915, 0.068), V(-0.3, 0.925, 0.03)]);
    const list = [];
    for (const t of [0.1, 0.22, 0.4, 0.55, 0.68, 0.82]) {
      const p = curve.getPointAt(t), d = curve.getTangentAt(t);
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d);
      const m = new THREE.Matrix4().compose(p, q, V(1, 1, 1));
      list.push([tie, m], [head, m]);
    }
    add({ id: 'zip_ties', name: 'Loom zip ties', group: 'hardware', object: mk(mergeGeos(list), stdMat('xr650r:zip', { color: 0x111111, roughness: 0.55 }), 'zipTies'), parent: b.root, explode: [0, 0.42, 0.24], explodeDelay: 0.2,
      info: { desc: 'Black nylon cable ties clipping the wiring loom to the frame spars and subframe.', material: 'Nylon 6.6', massKg: 0.01, spec: '' } });
  }
  const horn = P.horn({ dia: 0.055 });
  horn.position.set(L.clampOffset + 0.055, ctx.steerY.yBot - 0.012, -0.086); horn.rotation.y = 0; horn.scale.setScalar(0.85);
  add({ id: 'horn', name: 'Horn (ED/DK)', group: 'electrical', object: horn, parent: steer, explode: [0.5, -0.1, -0.2], explodeDelay: 0.05,
    info: { desc: 'Small disc horn fitted to the road-registered European versions.', material: 'Steel', massKg: 0.15, spec: '12 V AC' } });

  // ════════════════════ CONTROLS ════════════════════
  const top = b.partById.get('triple_clamp_upper').object;
  const barC = top.userData.barCenter.clone().add(top.position);
  const barClamps = new THREE.Group();
  for (const n of ['barMounts', 'capBolts']) { const c = take(top, n); if (c) barClamps.add(c); }
  barClamps.position.copy(top.position);
  add({ id: 'bar_clamps', name: 'Handlebar clamps & risers', group: 'controls', object: barClamps, parent: steer, explode: [0.3, 0.45, 0], explodeDelay: 0.15,
    info: { desc: 'Rubber-mounted risers with bolt-on top caps clamping the fat-section bar.', material: 'Forged aluminium', massKg: 0.3, spec: '28.6 mm' } });
  const hb = P.handlebar({ width: 0.82, rise: 0.038, sweep: 0.108, dia: 0.0222, crossbar: false, endLength: 0.2, centerHalf: 0.12, material: stdMat('xr650r:bar', { color: 0xc8cacc, metalness: 1, roughness: 0.25 }) });
  hb.position.copy(barC);
  hb.rotation.z = -L.rake + 0.18;
  const sleeve = P.lathe([[0.0143, -0.12], [0.0143, 0.12]], { axis: 'z', segments: 24, material: stdMat('xr650r:bar', {}) });
  hb.add(sleeve);
  const pad = P.lathe([[0, -0.075], [0.026, -0.075], [0.03, -0.068], [0.03, 0.068], [0.026, 0.075], [0, 0.075]], { axis: 'z', segments: 24, material: plastic(C.primary, { roughness: 0.75 }) });
  pad.position.y = 0.034;
  add({ id: 'handlebar', name: 'Handlebar (tapered aluminium)', group: 'controls', object: hb, parent: steer, explode: [0.25, 0.55, 0], explodeDelay: 0.12,
    info: { desc: 'Fat-section (1⅛") tapered aluminium bar, ≈ 820 mm wide.', material: 'Aluminium 7xxx', massKg: 0.9, spec: '820 mm, 28.6 → 22.2 mm' } });
  const padG = new THREE.Group(); padG.add(pad); padG.position.copy(barC);
  add({ id: 'bar_pad', name: 'Bar pad', group: 'controls', object: padG, parent: steer, explode: [0.25, 0.68, 0], explodeDelay: 0.12,
    info: { desc: 'Foam bar pad over the clamps.', material: 'EVA foam, nylon cover', massKg: 0.05, spec: '' } });
  // bar-mounted parts (parented to the handlebar part)
  const gripR = new THREE.Group(); gripR.add(P.grip({ length: 0.125 }));
  const tubeR = new THREE.Group(); tubeR.add(gripR);
  hb.mount(tubeR, 'right', 0.125);
  b.rig.extra.throttleGrip = gripR;
  add({ id: 'grip_right', name: 'Throttle grip (right)', group: 'controls', object: tubeR, parent: 'handlebar', explode: [0.0, 0.15, 0.25], explodeDelay: 0.1,
    info: { desc: 'Rubber grip on the plastic throttle tube; ~ 90° twist to full throttle.', material: 'Rubber', massKg: 0.08, spec: '' } });
  const gl = hb.mount(P.grip({ length: 0.125 }), 'left', 0.125);
  add({ id: 'grip_left', name: 'Grip (left)', group: 'controls', object: gl, parent: 'handlebar', explode: [0.0, 0.15, -0.25], explodeDelay: 0.1,
    info: { desc: 'Left handlebar grip (glued).', material: 'Rubber', massKg: 0.07, spec: '' } });
  const th = hb.mount(P.throttleHousing({ width: 0.034 }), 'right', 0.159);
  add({ id: 'throttle_housing', name: 'Throttle housing', group: 'controls', object: th, parent: 'handlebar', explode: [0.05, 0.18, 0.2], explodeDelay: 0.1,
    info: { desc: 'Push-pull twin-cable throttle housing.', material: 'Plastic', massKg: 0.06, spec: '2 cables' } });
  const bl = P.lever({ type: 'brake', length: 0.17 });
  const blm = hb.mount(bl, 'right', 0.2, -22);
  b.rig.extra.brakeLever = bl.blade;
  add({ id: 'front_brake_lever', name: 'Front brake master cylinder & lever', group: 'brakes', object: blm, parent: 'handlebar', explode: [0.1, 0.22, 0.25], explodeDelay: 0.1,
    info: { desc: 'Nissin master cylinder with integral reservoir and forged lever.', material: 'Cast aluminium, forged lever', massKg: 0.35, spec: '11 mm piston' } });
  const cl = P.lever({ type: 'clutch', length: 0.17 });
  const clm = hb.mount(cl, 'left', 0.2, -22);
  b.rig.extra.clutchLever = clm.getObjectByName('blade');
  add({ id: 'clutch_lever', name: 'Clutch lever & perch', group: 'controls', object: clm, parent: 'handlebar', explode: [0.1, 0.22, -0.25], explodeDelay: 0.1,
    info: { desc: 'Cable clutch lever with barrel adjuster.', material: 'Forged aluminium', massKg: 0.2, spec: '' } });
  const ks = hb.mount(P.switchHousing({ width: 0.03, buttons: 2 }), 'left', 0.155);
  add({ id: 'kill_light_switch', name: 'Engine-stop & light switch', group: 'electrical', object: ks, parent: 'handlebar', explode: [0.05, 0.28, -0.2], explodeDelay: 0.1,
    info: { desc: 'Red engine-stop button and headlight dip switch on the left bar.', material: 'Plastic', massKg: 0.06, spec: '' } });
  const dl = P.lever({ type: 'clutch', length: 0.06 });
  const dlm = hb.mount(dl, 'left', 0.245, 30);
  add({ id: 'decompressor_lever', name: 'Decompressor (valve-lifter) lever', group: 'controls', object: dlm, parent: 'handlebar', explode: [0.1, 0.3, -0.3], explodeDelay: 0.1,
    info: { desc: 'Small left-bar lever pulling the decompressor cable — used to find TDC before a kick.', material: 'Aluminium', massKg: 0.05, spec: '' } });
  // OEM knuckle guards (fiche F-3-1 #26 L 53185-MBN-670ZB, F-4-1 #12 R 53180-KCZ-000ZB, both R-134 Fighting Red):
  // creased shields in front of the lever perches. All three reference photos leave the whole grip in the open, so the
  // guards end at its inner flange; the 825 mm overall width is the bar itself. Outline is a photo estimate.
  for (const side of ['left', 'right']) {
    const kg = knuckleGuard(C);
    const kgm = hb.mount(kg, side, 0);
    ctx.add({ id: `knuckle_guard_${side}`, name: `Knuckle guard (${side}, OEM)`, group: 'controls', object: kgm, parent: 'handlebar', explode: [0.12, 0.3, side === 'left' ? -0.3 : 0.3], explodeDelay: 0.08,
      info: { desc: 'Red moulded knuckle guard: shields the fingers and the lever from roost and branches. Clamped to the bar inboard of the lever perch, it ends short of the grip.', material: 'Polypropylene (R-134 Fighting Red)', massKg: 0.12, spec: '' } });
  }
  const spd = P.gauge({ dia: 0.066, kind: 'speedo', max: 160, depth: 0.035 });
  // realism review: was 20 mm further forward and tipped 0.9 rad, so its black back cup poked straight through
  // the face of the number plate (a black blob above the headlight). Now it tucks behind the plate.
  spd.position.set(L.clampOffset + 0.016, ctx.steerY.yTop + 0.05, 0);
  spd.rotation.set(-Math.PI / 2, 0, 0); spd.rotateOnWorldAxis(V(0, 0, 1), 0.7);
  b.rig.extra.speedo = spd;
  add({ id: 'speedometer', name: 'Speedometer / odometer (ED)', group: 'controls', object: spd, parent: steer, explode: [0.3, 0.6, 0.15], explodeDelay: 0.1,
    info: { desc: 'Small cable-driven speedometer with odometer on the European enduro version (US race model has none).', material: 'Plastic housing', massKg: 0.25, spec: '0–160 km/h' } });

  // cables (static, root)
  b.root.updateMatrixWorld(true);
  const thW = W(th, V(0.02, -0.02, 0.01));
  const carbPul = carbPos.clone().add(V(0.0, 0.02, 0.05));
  // drop in front of the tank, INSIDE the right shroud, then back under the tank to the carb pulley
  const thrPull = P.cable([thW, thW.clone().add(V(0.03, -0.1, -0.03)), V(1.075, 1.0, 0.112), V(1.0, 0.9, 0.11), V(0.86, 0.86, 0.09), carbPul], { r: 0.0032 });
  const thrRet = P.cable([thW.clone().add(V(0, -0.006, 0.006)), thW.clone().add(V(0.035, -0.11, -0.024)), V(1.07, 0.995, 0.122), V(1.0, 0.89, 0.12), V(0.85, 0.85, 0.1), carbPul.clone().add(V(-0.012, 0.0, 0.006))], { r: 0.0032 });
  const thrG = new THREE.Group(); thrG.add(thrPull, thrRet);
  add({ id: 'throttle_cables', name: 'Throttle cables (pull & return)', group: 'fuel', object: thrG, parent: b.root, explode: [0.1, 0.5, 0.3], explodeDelay: 0.08,
    info: { desc: 'Push-pull throttle cables from the twist grip to the carburettor pulley.', material: 'Steel inner, PTFE liner', massKg: 0.1, spec: '' } });
  const clW = W(clm, V(0.04, -0.004, -0.012));
  const clc = P.cable([clW, clW.clone().add(V(0.035, -0.05, 0.04)), V(1.036, 1.0, -0.1), V(1.0, 0.915, -0.055), V(0.945, 0.885, 0.045), V(0.82, 0.85, 0.076), V(0.735, 0.76, 0.088), W(eng, V(ctx.L.mainshaft.x + 0.02, ctx.L.mainshaft.y + 0.085, 0.11))], { r: 0.0034, adjuster: true });
  add({ id: 'clutch_cable', name: 'Clutch cable', group: 'controls', object: clc, parent: b.root, explode: [0.12, 0.35, 0.0], explodeDelay: 0.08,
    info: { desc: 'Clutch cable from the left lever across to the lifter arm on the right clutch cover.', material: 'Steel inner, PTFE liner', massKg: 0.1, spec: '' } });
  const dcW = W(dlm, V(0.03, 0, -0.01));
  const dcc = P.cable([dcW, dcW.clone().add(V(0.035, -0.055, 0.05)), V(1.028, 1.0, -0.112), V(0.985, 0.87, -0.09), W(b.partById.get('decompressor').object, V(0, 0.01, 0))], { r: 0.0025 });
  add({ id: 'decompressor_cable', name: 'Decompressor cable', group: 'controls', object: dcc, parent: b.root, explode: [0.12, 0.4, -0.2], explodeDelay: 0.08,
    info: { desc: 'Thin cable from the left-bar lever to the valve lifter on the cylinder head.', material: 'Steel', massKg: 0.04, spec: '' } });
  // front brake hose (steer frame): master cylinder (right bar) → caliper (left slider)
  const mcW = W(blm, V(0.01, -0.01, -0.06));
  const mcS = steer.worldToLocal(mcW.clone());
  const calS = ctx.frontCaliperLocal;
  // All three reference photos: a pale sleeved loop rises from the master cylinder over the top of the number plate, then
  // the black hose drops in front of the left end of the headlight case and the left fork boot to the clamp on the slider.
  const sf = (x, y, z) => ctx.toSteer(V(x, y, z));
  const hp = new THREE.CatmullRomCurve3([mcS, sf(1.045, 1.2, 0.13), sf(1.083, 1.243, 0.05), sf(1.108, 1.262, -0.035), sf(1.137, 1.232, -0.1), sf(1.172, 1.13, -0.128), sf(1.212, 1.0, -0.132), sf(1.245, 0.89, -0.134), sf(1.3, 0.76, -0.142), sf(1.342, 0.665, -0.15),
    V(L.clampOffset, ctx.steerY.axleL.y + 0.268, -(L.forkSpacing / 2 + 0.0385)), V(L.clampOffset - 0.02, calS.y + 0.09, -(L.forkSpacing / 2 + 0.026)), calS], false, 'centripetal').getSpacedPoints(72);
  const cutA = 9, cutB = 24; // ends of the pale sleeve
  const fbh = P.tube(hp, 0.004, { material: M.blackPlastic, segments: 90, radial: 10 });
  const fbs = P.tube(hp.slice(cutA, cutB), 0.0054, { material: stdMat('xr650r:hoseSleeve', { color: 0xc9ccd4, roughness: 0.45, metalness: 0 }), segments: 24, radial: 10 });
  const fbG = new THREE.Group(); fbG.add(fbh, fbs);
  add({ id: 'front_brake_hose', name: 'Front brake hose', group: 'brakes', object: fbG, parent: steer, explode: [0.38, 0.15, -0.3], explodeDelay: 0.08,
    info: { desc: 'Rubber hydraulic hose from the master cylinder over the number plate, down in front of the left fork leg and through the clamp on the slider to the caliper.', material: 'Reinforced rubber, steel banjos', massKg: 0.12, spec: '' } });
  // right side (studio photo): loops out behind the fork boot, through the clamp on top of the slider, down to the hub
  const sc = (x, y, z) => ctx.toSteer(V(x, y, z));
  const spdc = P.tube([V(L.clampOffset + 0.036, ctx.steerY.yTop + 0.024, 0.0), V(L.clampOffset - 0.006, 0.1, 0.034), sc(1.128, 0.84, 0.1), sc(1.142, 0.74, 0.142), sc(1.2, 0.645, 0.152), V(L.clampOffset, ctx.steerY.axleL.y + 0.268, L.forkSpacing / 2 + 0.0385), V(L.clampOffset + 0.012, ctx.steerY.axleL.y + 0.15, L.forkSpacing / 2 + 0.034), V(L.clampOffset + L.axleOffset - 0.03, ctx.steerY.axleL.y + 0.05, L.forkSpacing / 2 - 0.012), V(L.clampOffset + L.axleOffset - 0.012, ctx.steerY.axleL.y + 0.022, L.forkSpacing / 2 - 0.034)], 0.003, { material: M.blackPlastic });
  add({ id: 'speedo_cable', name: 'Speedometer cable', group: 'controls', object: spdc, parent: steer, explode: [0.35, 0.3, -0.2], explodeDelay: 0.08,
    info: { desc: 'Drive cable from the gearbox on the right of the front hub up to the speedometer.', material: 'Steel inner cable', massKg: 0.06, spec: '' } });

  // pegs, levers
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right';
    let fp = P.footpeg({ serrated: true, length: 0.1, width: 0.05, material: M.steel });
    if (sd < 0) fp = P.mirrorZ(fp);
    fp.position.set(L.peg.x, L.peg.y, sd * 0.115);
    add({ id: `footpeg_${nm}`, name: `Footpeg (${nm})`, group: 'controls', object: fp, parent: b.root, explode: [0, -0.05, sd * 0.32], explodeDelay: 0.05,
      info: { desc: 'Spring-loaded folding steel MX peg with self-cleaning cleats.', material: 'Steel', massKg: 0.3, spec: `Peg height ${(L.pegH * 1000).toFixed(0)} mm` } });
  }
  const kickNode = b.node('kickLever', b.root, W(eng, V(ctx.L.kickshaft.x, ctx.L.kickshaft.y, 0.17)).toArray()); // outboard of the head pipe
  // Studio photo + OM 2007 p56: at rest the lever runs up BEHIND the clutch cover, alongside the frame upright, leaning
  // slightly back, with the pedal folded forward at y 0.68. A kick sweeps it forward and down.
  const kickRest = Math.PI + 0.24;
  kickNode.rotation.z = kickRest;
  b.rig.extra.kickLever = kickNode; b.rig.extra.kickRest = kickRest;
  b.rig.kickLever = kickNode;
  const kl = P.kickstarter({ length: 0.3, material: stdMat('xr650r:kick', { color: 0xc9ccce, metalness: 0.9, roughness: 0.32 }) });
  // Bike pass 2: both side photos show a cranked lever: from the boss back towards the frame upright, straight up beside
  // it, then bent forward at the top with the pedal folded along it. Given in bike space at rest (photo estimate), turned
  // back into the lever frame. The boss itself stays on the modelled kick shaft.
  {
    const ks = [[0, 0, 0.012], [-0.05, 0.034, 0.03], [-0.083, 0.115, 0.046], [-0.07, 0.268, 0.046], [-0.034, 0.294, 0.046]].map(([x, y, z]) => V(x, y, z).applyAxisAngle(V(0, 0, 1), -kickRest));
    const kMat = kl.getObjectByName('arm').material;
    take(kl, 'arm');
    const boss = P.lathe([[0.0085, 0], [0.0155, 0], [0.017, 0.002], [0.017, 0.02], [0.0155, 0.022], [0.0085, 0.022], [0.0085, 0]], { axis: 'z', segments: 22, closed: true, material: kMat });
    const arm = P.bentTube(ks, 0.0085, { bendRadius: 0.035, material: kMat, radial: 12 });
    arm.name = 'arm'; kl.add(boss, arm);
    kl.pedal.position.copy(ks[4]);
    const dirP = V(0.95, 0.31, 0).applyAxisAngle(V(0, 0, 1), -kickRest); // folded: the peg follows the lever end
    kl.pedal.quaternion.setFromUnitVectors(V(0, 0, 1), dirP);
    kl.pedal.traverse((o) => { if (o.isMesh) o.material = kMat; });
  }
  { // splined spindle stub out of the cover boss to the lever clamp
    const stub = mk(new THREE.CylinderGeometry(0.0085, 0.0085, 0.045, 18).rotateX(Math.PI / 2), M.steel, 'kickSpindleStub');
    stub.position.z = -0.02; kl.add(stub);
  }
  add({ id: 'kickstart_lever', name: 'Kick-start lever (right)', group: 'controls', object: kl, parent: kickNode, explode: [0.0, -0.05, 0.42], explodeDelay: 0.05,
    info: { desc: 'Forged kick lever with folding pedal — the ONLY way to start an XR650R (no electric starter). Use the decompressor to find TDC, then one long kick.', material: 'Forged steel', massKg: 0.6, spec: 'Kick start only' } });
  const ssNode = b.node('shiftLever', b.root, W(eng, V(ctx.L.shiftDrum.x + 0.03, ctx.L.shiftDrum.y - 0.01, -0.125)).toArray());
  const sl = P.mirrorZ(P.shiftLever({ length: 0.165 }), { mirrorPosition: false });
  sl.rotation.z = 0.1;
  add({ id: 'shift_lever', name: 'Gear-shift lever (left)', group: 'controls', object: sl, parent: ssNode, explode: [0.0, -0.05, -0.4], explodeDelay: 0.05,
    info: { desc: 'Forged shift pedal with folding steel tip: 1-down, 4-up (1-N-2-3-4-5).', material: 'Forged steel', massKg: 0.25, spec: '5-speed' } });
  // pivots under the right peg, arm runs forward OUTBOARD of the clutch cover and below the kick spindle
  const bpNode = b.node('brakePedal', b.root, [0.572, 0.366, 0.15]);
  b.rig.extra.brakePedal = bpNode;
  const bp = P.brakePedal({ length: 0.195 });
  bp.rotation.z = -0.1;
  add({ id: 'rear_brake_pedal', name: 'Rear brake pedal', group: 'brakes', object: bp, parent: bpNode, explode: [0.05, -0.1, 0.38], explodeDelay: 0.05,
    info: { desc: 'Forged steel pedal pivoting on the right frame below the footpeg; its clevis pushes the rear master cylinder.', material: 'Forged steel', massKg: 0.35, spec: '' } });
  // Bike pass 2: the cylinder stands BEHIND the frame upright on its own lug (photos: x 0.41 to 0.45, y 0.41 to 0.49), not
  // sunk into the upright, and the reservoir sits behind the right side cover (OM 2007 p56). Positions are estimates.
  const rmc = new THREE.Group(), rm0 = V(0.435, 0.412, 0.134);
  const rl = (x, y, z) => V(x, y, z).sub(rm0);
  rmc.add(P.lathe([[0, 0], [0.008, 0], [0.011, 0.006], [0.011, 0.064], [0.007, 0.067], [0.007, 0.076], [0, 0.077]], { segments: 20, material: M.castAlu }));
  rmc.add(P.tube([rl(0.578, 0.317, 0.15), rl(0.5, 0.369, 0.146), rl(0.437, 0.414, 0.134)], 0.0035, { material: M.steel })); // push rod to the pedal clevis
  { const lug = mk(P.plateGeometry(P.roundedHull([[-0.004, 0.03, 0.011], [0.045, 0.03, 0.011], [0.045, 0.052, 0.011]]), 0.005, { bevel: 0.001 }), ctx.frameMat, 'lug'); lug.position.z = -0.0125; rmc.add(lug); }
  const rs0 = rl(0.19, 0.852, 0.113);
  const res = P.lathe([[0, 0], [0.013, 0], [0.013, 0.036], [0.011, 0.04], [0, 0.04]], { segments: 20, material: stdMat('xr650r:reservoir', { color: 0xe8e4d8, roughness: 0.4, transparent: true, opacity: 0.85 }) });
  res.position.copy(rs0); rmc.add(res);
  { const cap = P.lathe([[0, 0], [0.0145, 0], [0.0145, 0.008], [0.012, 0.011], [0, 0.011]], { segments: 20, material: M.blackPlastic }); cap.position.copy(rs0).add(V(0, 0.04, 0)); rmc.add(cap); }
  rmc.add(P.tube([rl(0.435, 0.462, 0.134), rl(0.447, 0.55, 0.126), rl(0.452, 0.61, 0.121), rl(0.45, 0.665, 0.1125), rl(0.43, 0.73, 0.108), rl(0.34, 0.8, 0.108), rl(0.25, 0.836, 0.111), rl(0.2, 0.838, 0.113), rl(0.19, 0.854, 0.113)], 0.003, { material: M.blackPlastic, radial: 10 }));
  rmc.position.copy(rm0);
  add({ id: 'rear_master_cylinder', name: 'Rear master cylinder & reservoir', group: 'brakes', object: rmc, parent: b.root, explode: [0.0, 0.05, 0.4], explodeDelay: 0.06,
    info: { desc: 'Rear brake master cylinder behind the right frame upright; its remote fluid reservoir sits behind the right side cover.', material: 'Aluminium, translucent reservoir', massKg: 0.3, spec: 'DOT 4' } });
  const rcW = W(b.rig.swingarm, ctx.rearCaliperArm);
  // The run along the arm moves with the swingarm. The free loop from the fixed master cylinder to the first clip on the
  // arm is bent again whenever the swingarm moves (a cubic curve on a fixed set of vertices), so neither end lets go.
  const swA = b.rig.swingarm;
  const hA = V(0.435, 0.486, 0.134), hB = V(0.3, 0.46, 0.127), hT = V(0.07, 0.034, 0.002);
  const NS = 18, NR = 8, hr = 0.004;
  const hPos = new Float32Array((NS + 1) * NR * 3), hNor = new Float32Array(hPos.length), hIdx = [];
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * NR + j, c = i * NR + (j + 1) % NR; hIdx.push(a, a + NR, c, c, a + NR, c + NR); }
  const hGeo = new THREE.BufferGeometry();
  hGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3)); hGeo.setAttribute('normal', new THREE.BufferAttribute(hNor, 3)); hGeo.setIndex(hIdx);
  const curve = new THREE.CubicBezierCurve3(hA.clone(), hA.clone().add(V(-0.004, 0.05, 0)), V(), V());
  const hp0 = V(), hd = V(), hn = V(), hb0 = V(), zAx = V(0, 0, 1);
  let hAng = null;
  ctx.flexHose = (al) => {
    if (hAng != null && Math.abs(al - hAng) < 1e-4) return;
    hAng = al;
    curve.v3.copy(hB).sub(L.pivot).setZ(hB.z).applyAxisAngle(zAx, al).add(hn.set(L.pivot.x, L.pivot.y, 0));
    curve.v2.copy(hT).applyAxisAngle(zAx, al).add(curve.v3);
    for (let i = 0, k = 0; i <= NS; i++) {
      curve.getPoint(i / NS, hp0); curve.getTangent(i / NS, hd);
      hn.crossVectors(zAx, hd).normalize(); hb0.crossVectors(hd, hn);
      for (let j = 0; j < NR; j++, k += 3) {
        const a = (j / NR) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const nx = hn.x * c + hb0.x * s, ny = hn.y * c + hb0.y * s, nz = hn.z * c + hb0.z * s;
        hNor[k] = nx; hNor[k + 1] = ny; hNor[k + 2] = nz;
        hPos[k] = hp0.x + nx * hr; hPos[k + 1] = hp0.y + ny * hr; hPos[k + 2] = hp0.z + nz * hr;
      }
    }
    hGeo.attributes.position.needsUpdate = true; hGeo.attributes.normal.needsUpdate = true;
  };
  ctx.flexHose(0);
  hGeo.boundingSphere = new THREE.Sphere(V(0.38, 0.52, 0.13), 0.2);
  const rbhUp = mk(hGeo, M.blackPlastic, 'rearHoseLoop');
  add({ id: 'rear_brake_hose_upper', name: 'Rear brake hose (master cylinder → swingarm)', group: 'brakes', object: rbhUp, parent: b.root, explode: [-0.05, -0.1, 0.4], explodeDelay: 0.06,
    info: { desc: 'Free loop of the rear brake hose between the master cylinder and the first clip on the swingarm; it flexes with the suspension.', material: 'Reinforced rubber', massKg: 0.03, spec: '' } });
  const toSa = (p) => swA.worldToLocal(p.clone());
  b.root.updateMatrixWorld(true);
  const rbh = P.tube([hB, hB.clone().addScaledVector(hT, -0.4), V(0.2, 0.436, 0.124), V(0.125, 0.468, rcW.z + 0.012), V(0.095, 0.474, rcW.z + 0.004), rcW].map(toSa), 0.004, { material: M.blackPlastic });
  add({ id: 'rear_brake_hose', name: 'Rear brake hose', group: 'brakes', object: rbh, parent: swA, explode: [-0.2, -0.1, 0.4], explodeDelay: 0.06,
    info: { desc: 'Hydraulic hose clipped on top of the right swingarm arm, passing inboard of the caliper guard to the banjo on top of the caliper; moves with the swingarm.', material: 'Reinforced rubber', massKg: 0.1, spec: '' } });
  const ssd = b.node('sidestand', b.root, [0.6, 0.345, -0.152]);
  b.rig.extra.sidestand = ssd;
  const sst = P.sidestand({ length: 0.33, material: stdMat('xr650r:stand', { color: 0x9a9da0, metalness: 0.9, roughness: 0.4 }) });
  add({ id: 'sidestand', name: 'Side stand', group: 'controls', object: sst, parent: ssd, explode: [0.0, -0.15, -0.35], explodeDelay: 0.05,
    info: { desc: 'Bolt-on side stand on the left of the frame (folds back along the cradle when up).', material: 'Steel', massKg: 0.7, spec: '' } });

  // hardware (representative)
  const hw = (id, name, obj, pos, ex, info, rot) => { obj.position.copy(pos); if (rot) obj.rotation.set(...rot); add({ id, name, group: 'hardware', object: obj, parent: b.root, explode: ex, explodeDelay: 0.25, info }); };
  hw('engine_bolt_front', 'Front engine-mount bolt', P.bolt({ d: 0.01, len: 0.15, head: 'flange' }), V(0.915, 0.41, 0.075), [0.15, -0.05, 0.4], { desc: 'Through-bolt at the front engine mounts.', material: 'Steel', massKg: 0.1, spec: 'M10, 54 Nm' });
  hw('engine_bolt_upper', 'Upper (head) engine-mount bolt', P.bolt({ d: 0.01, len: 0.2, head: 'flange' }), V(0.835, 0.745, 0.1), [0.0, 0.2, 0.45], { desc: 'Through-bolt joining the head hangers and cylinder head.', material: 'Steel', massKg: 0.12, spec: 'M10, 54 Nm' });
  hw('engine_bolt_rear', 'Rear-upper engine-mount bolt', P.bolt({ d: 0.01, len: 0.26, head: 'flange' }), V(0.566, 0.535, 0.137), [-0.1, 0.1, 0.42], { desc: 'Long through-bolt across the pivot plates at the rear-upper crankcase boss.', material: 'Steel', massKg: 0.16, spec: 'M10, 54 Nm' });
  hw('subframe_bolts', 'Subframe mounting bolts', P.bolt({ d: 0.008, len: 0.24, head: 'flange' }), V(0.6, 0.77, 0.134), [-0.1, 0.25, 0.3], { desc: 'Bolts holding the aluminium subframe to the main frame.', material: 'Steel', massKg: 0.08, spec: 'M8, 26 Nm' });
  hw('shock_bolt_upper', 'Shock upper mounting bolt', P.bolt({ d: 0.01, len: 0.08, head: 'flange' }), V(L.shockTop.x, L.shockTop.y, 0.035), [0.05, 0.35, 0.4], { desc: 'Upper shock-eye bolt through the frame clevis.', material: 'Steel', massKg: 0.06, spec: 'M10, 44 Nm' });
}

export function poseBody(s, b, L) {
  const ex = b.rig.extra;
  if (ex.throttleGrip) ex.throttleGrip.rotation.z = -(s.throttle || 0) * 1.5;
  if (ex.brakeLever) ex.brakeLever.rotation.y = -(s.frontBrake || 0) * 0.32;
  if (ex.clutchLever) ex.clutchLever.rotation.y = (s.clutch || 0) * 0.42;
  if (ex.brakePedal) ex.brakePedal.rotation.z = -(s.rearBrake || 0) * 0.22;
  if (ex.kickLever) ex.kickLever.rotation.z = ex.kickRest - (s.kick || 0) * 1.45;
  if (ex.sidestand) ex.sidestand.rotation.z = THREE.MathUtils.lerp(-1.72, 0.42, s.sidestand || 0); // up: tucked back & slightly up along the swingarm
  if (ex.speedo) {
    const ratios = [0, 37 / 12, 34 / 16, 30 / 18, 28 / 21, 29 / 26];
    const g = Math.max(0, Math.min(5, Math.round(s.gear || 0)));
    let kmh = 0;
    if (g > 0 && (s.clutch || 0) < 0.5) kmh = ((s.rpm || 0) / (1.651 * ratios[g] * (L.sprocketR / L.sprocketF))) * 2 * Math.PI * L.rR * 60 / 1000;
    ex.speedo.setValue?.(Math.min(1, kmh / 160));
  }
}

/**
 * OEM knuckle guard in the handlebar mount frame (origin = bar end, +Z outward along the bar, +X forward, +Y up): a creased
 * shield in front of the lever perch, narrow at the top, with a lower lip that sweeps outwards under the lever.
 * Rows run from top to bottom: [x, y, z outer, z inner]. Photo estimate from the three reference photos.
 */
function knuckleGuard(C) {
  const mat = plastic(C.primary, { roughness: 0.36 });
  const g = new THREE.Group(); g.name = 'knuckleGuard';
  const span = 0.24, T = 0.003, nu = 14;
  const key = [[0.083, 0.058, -0.142, -0.2], [0.092, 0.046, -0.134, -0.212], [0.114, 0.008, -0.134, -0.232], [0.136, -0.034, -0.138, -0.25], [0.139, -0.04, -0.137, -0.251], [0.132, -0.047, -0.132, -0.249], [0.112, -0.062, -0.104, -0.236], [0.088, -0.076, -0.068, -0.196], [0.08, -0.08, -0.062, -0.178]];
  const front = [], back = [];
  for (let k = 0; k < key.length - 1; k++) for (let m = 0; m < 3 + (k === key.length - 2); m++) {
    const [x, y, a, c] = key[k].map((v, i) => v + (key[k + 1][i] - v) * m / 3);
    const rf = [], rb = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, e = Math.abs(2 * u - 1), xc = x + 0.004 - (u < 0.5 ? 0.034 : 0.02) * e ** 2.4; // turned-back side edges
      rf.push(new THREE.Vector3(xc, y, a + (c - a) * u)); rb.push(new THREE.Vector3(xc - T, y - T * 0.3, a + (c - a) * (0.02 + 0.96 * u)));
    }
    front.push(rf); back.push(rb);
  }
  const n = front.length - 1;
  const make = (flip) => {
    const gb = new P.GeoBuilder();
    gb.grid(front, { flip }); gb.grid(back, { flip: !flip });
    gb.grid([front[0], back[0]], { flip: !flip }); gb.grid([front[n], back[n]], { flip });
    gb.grid([front.map((r) => r[0]), back.map((r) => r[0])], { flip }); gb.grid([front.map((r) => r[nu]), back.map((r) => r[nu])], { flip: !flip });
    return gb.build();
  };
  let geo = make(false);
  if (geo.attributes.normal.getX(Math.floor((front.length * (nu + 1)) / 2)) < 0) geo = make(true); // the front skin faces forward
  g.add(mk(geo, mat, 'deflector'));
  // clamp stalk + bar clamp (black) at the inboard root
  const clampMat = stdMat('xr650r:kgClamp', { color: 0x161616, roughness: 0.55, metalness: 0.1 });
  const clamp = mk(new THREE.CylinderGeometry(0.0165, 0.0165, 0.012, 20).rotateX(Math.PI / 2), clampMat, 'clamp');
  clamp.position.set(0, 0, 0.012 - span + 0.004);
  const stalk = mk(new THREE.BoxGeometry(0.092, 0.01, 0.012), clampMat, 'stalk');
  stalk.position.set(0.056, 0.004, 0.012 - span + 0.004);
  const bolt = mk(P.boltHeadGeometry(0.004, 'flange'), M.zincBolt, 'clampBolt');
  bolt.position.set(0, -0.018, 0.012 - span + 0.004); bolt.rotation.x = Math.PI;
  g.add(clamp, stalk, bolt);
  return g;
}
