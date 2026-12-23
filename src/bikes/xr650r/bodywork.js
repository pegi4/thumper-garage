// Honda XR650R bodywork (realism pass): fuel tank, seat, radiator shrouds, side covers, fenders, front
// number plate / headlight cowl, tail light. Outlines traced from the calibrated right-side Honda studio
// photo (research/_3d-references/ortho/xr650r_mcspecs_right_studio.jpg, 2.846 mm/px, scaled on the
// wheelbase) and cross-checked with the OM 2007 line drawings / MODELING-SHEET.md hard points:
// seat low point 0.939 @ x≈0.515, seat front 1.048–1.06 @ x≈0.80, fuel cap top 1.101 @ x≈0.871,
// rear fender tip (−0.373, 0.95–0.96), front fender tip ≈ (1.67–1.69, 0.80–0.92), plate centre (1.11, 1.108).
// Every panel is a moulded shell with wall thickness and a rolled return edge (surf.js → panelShell).
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, D2R, mk, stdMat, M4, mergeGeos, skinDecal, panelGeometry } from './util.js';
import { panelShell, smoothClosed, sstep, pl } from './surf.js';
import { shroudDecal, tankDecal, seatDecal, SHROUD_FRAME, TANK_FRAME, VENT } from './graphics.js';

export function buildBodywork(ctx) {
  const { b, L, C } = ctx;
  const add = ctx.add;
  const red = plastic(C.primary, { roughness: 0.36 });
  const redGloss = plastic(C.primary, { gloss: true });
  const whitePanel = plastic(C.secondary, { gloss: true });
  const seatCol = new THREE.Color(C.seat).lerp(new THREE.Color(C.primary), 0.55);
  const seatMat = stdMat(`xr650r:seat2:${seatCol.getHexString()}`, { color: seatCol, roughness: 0.78, metalness: 0 });
  const seatGrey = stdMat('xr650r:seatGrey', { color: 0x4b4d52, roughness: 0.8, metalness: 0 });
  const boltDark = stdMat('xr650r:boltDark', { color: 0x2b2c2e, metalness: 0.6, roughness: 0.5 }); // panel screws read dark in every photo
  const steer = b.rig.steer;
  b.root.updateMatrixWorld(true);

  // ════════════════════ FUEL TANK (10 L, HDPE) ════════════════════
  // Saddle tank traced from the studio photo (contours are photo estimates, about 5 mm): the flank is one large flat
  // panel cut off along the straight seat edge from (0.55, 0.815) up to (0.80, 1.035), the lower edge runs almost
  // level over the carburettor, and the left flank hangs about 55 mm lower round the petcock (OM 2007 p57).
  const tank = mk(tankGeometry(), redGloss, 'tankShell');
  for (const sd of [-1, 1]) skinDecal(tank, tankDecal(sd, C, ctx.colorIndex), { ...TANK_FRAME, rot: 0, side: sd, minN: 0.25, offset: 0.0008, partId: 'fuel_tank' });
  add({ id: 'fuel_tank', name: 'Fuel tank (10 L)', group: 'fuel', object: tank, parent: b.root, explode: [0, 0.85, 0], explodeDelay: 0.02,
    info: { desc: 'Red high-density polyethylene tank: flat flanks straddle the aluminium spars, the seat nose climbs onto its rear and the radiator shrouds bolt to its sides.', material: 'High-density polyethylene', massKg: 1.9, spec: `${ctx.S?.chassis?.fuel_l ?? 10} L` } });
  const capG = new THREE.Group();
  capG.add(P.lathe([[0, 0], [0.03, 0], [0.031, 0.004], [0.031, 0.012], [0.028, 0.017], [0.022, 0.019], [0, 0.02]], { material: M.blackPlastic, segments: 36 }));
  // grip ribs round the cap
  const rib = new THREE.BoxGeometry(0.004, 0.012, 0.006);
  const ribs = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ribs.push([rib, M4([Math.cos(a) * 0.031, 0.009, Math.sin(a) * 0.031], [0, -a, 0])]); }
  capG.add(mk(mergeGeos(ribs), M.blackPlastic, 'capRibs'));
  const vent = P.tube([[0, 0.018, 0], [0.003, 0.026, 0], [0.016, 0.033, 0], [0.05, 0.033, 0.004], [0.082, 0.02, 0.008]], 0.0032, { material: M.blackPlastic });
  capG.add(vent);
  capG.position.set(0.876, 1.071, 0); capG.rotation.z = 0.12; capG.scale.set(1.3, 1.5, 1.3); // photo: about 80 mm wide, 32 mm tall
  add({ id: 'fuel_cap', name: 'Fuel cap & breather', group: 'fuel', object: capG, parent: b.root, explode: [0, 1.05, 0], explodeDelay: 0.02,
    info: { desc: 'Screw-on ribbed black cap; the breather hose runs forward into the steering-head area.', material: 'Plastic', massKg: 0.06, spec: '' } });
  const pc = P.fuelTap({ material: M.castAlu });
  pc.position.set(0.69, 0.706, -0.118);
  add({ id: 'petcock', name: 'Fuel petcock (ON/OFF/RES)', group: 'fuel', object: pc, parent: b.root, explode: [0, 0.6, -0.25], explodeDelay: 0.05,
    info: { desc: 'Manual fuel tap on the left underside of the tank with reserve pickup.', material: 'Aluminium / plastic', massKg: 0.1, spec: 'ON / OFF / RES' } });
  ctx.petcock = pc;

  // ════════════════════ SEAT ════════════════════
  // top line (photo): 0.998 @0.10 → 0.945 @0.50 (OEM low point 0.939 @0.515) → 1.06 @0.80 on the tank
  const seatTop = [[0.08, 0.99], [0.1, 0.99], [0.2, 0.973], [0.3, 0.958], [0.4, 0.945], [0.5, 0.939], [0.55, 0.94], [0.6, 0.951], [0.65, 0.97], [0.7, 0.999], [0.75, 1.03], [0.8, 1.056], [0.835, 1.066]];
  // lower edge (photo): a straight diagonal down the side cover, the lowest point at x 0.51, then straight up the tank edge
  const seatLow = [[0.08, 0.968], [0.16, 0.945], [0.2, 0.927], [0.3, 0.874], [0.38, 0.839], [0.45, 0.82], [0.51, 0.811], [0.54, 0.818], [0.6, 0.861], [0.7, 0.947], [0.8, 1.033], [0.835, 1.05]];
  const seatW = [[0.08, 0.2], [0.2, 0.248], [0.35, 0.262], [0.5, 0.262], [0.62, 0.256], [0.7, 0.236], [0.76, 0.2], [0.8, 0.155], [0.835, 0.09]];
  const seatSecs = [];
  for (const x of [0.1, 0.16, 0.24, 0.32, 0.4, 0.46, 0.51, 0.55, 0.62, 0.7, 0.77, 0.82]) {
    const t = pl(seatTop, x), th = t - pl(seatLow, x);
    seatSecs.push({ pos: [x, t - th / 2, 0], w: pl(seatW, x), top: th / 2, bottom: th / 2, nTop: 3.4, nBottom: 6, wBottom: pl(seatW, x) * 0.96 });
  }
  const cover = P.loft(seatSecs, { material: seatMat, samples: 60, ring: 52, capLength: [0.03, 0.022] });
  cover.name = 'seatCover';
  for (const sd of [-1, 1]) skinDecal(cover, seatDecal(sd, ctx.colorIndex), { ...(ctx.colorIndex === 1 ? { cx: 0.315, cy: 0.925, w: 0.275, h: 0.042, rot: -0.24 } : { cx: 0.335, cy: 0.919, w: 0.245, h: 0.044, rot: -0.2 }), side: sd, minN: 0.15, offset: 0.0008, partId: 'seat' });
  const seat = new THREE.Group();
  seat.add(cover);
  // grey gripper panel on the seat nose (the dark wedge where the seat meets the tank)
  const nose = new THREE.Group();
  nose.add(P.loft([0.67, 0.71, 0.765].map((x) => ({ pos: [x, pl(seatTop, x) + 0.0005, 0], w: pl(seatW, x) * 0.86, top: 0.003, bottom: 0.006, n: 4 })), { material: seatGrey, samples: 12, ring: 24 }));
  nose.add(P.loft([0.752, 0.785, 0.822].map((x) => { const t = pl(seatTop, x), th = t - pl(seatLow, x); return { pos: [x, t - th / 2, 0], w: pl(seatW, x) * 1.012 + 0.001, top: th / 2 + 0.0016, bottom: th / 2, nTop: 3.4, nBottom: 6 }; }), { material: seatGrey, samples: 16, ring: 40, capLength: [0.002, 0.02] }));
  seat.add(nose);
  const pan = P.loft(seatSecs.map((s) => ({ pos: [s.pos[0], s.pos[1] - s.bottom + 0.004, 0], w: s.w * 0.9, top: 0.005, bottom: 0.005, n: 5 })), { material: M.blackPlastic, samples: 30, ring: 24 });
  seat.add(pan);
  add({ id: 'seat', name: 'Seat', group: 'bodywork', object: seat, parent: b.root, explode: [-0.15, 0.72, 0], explodeDelay: 0.0,
    info: { desc: `Long flat MX-style seat (${(L.seatH * 1000).toFixed(0)} mm seat height) on a moulded base; the nose climbs onto the tank and the cover carries the grey HONDA wordmark.`, material: 'Polyurethane foam, vinyl cover, PP base', massKg: 2.2, spec: `Seat height ${(L.seatH * 1000).toFixed(0)} mm` } });

  // ════════════════════ RADIATOR SHROUDS ════════════════════
  // outline traced from the studio photo over a 50 mm grid (photo estimate, about 5 mm): straight leaning rear edge, long
  // pointed front corner at (1.147, 0.88), then the lower lobe that narrows down to y 0.572 in front of the cylinder.
  const shOut = smoothClosed([[0.803, 0.797], [0.832, 0.862], [0.86, 0.925], [0.88, 0.968], [0.9, 0.982], [0.95, 0.984], [1.0, 0.976], [1.05, 0.952], [1.095, 0.922], [1.121, 0.9], [1.127, 0.884], [1.119, 0.862], [1.092, 0.808], [1.06, 0.752], [1.038, 0.696], [1.022, 0.642], [1.012, 0.602], [1.0, 0.588], [0.978, 0.588], [0.957, 0.602], [0.941, 0.642], [0.928, 0.69], [0.912, 0.736], [0.89, 0.765], [0.86, 0.779], [0.815, 0.782]], 5);
  const xFront = [[0.588, 1.0], [0.602, 1.012], [0.642, 1.022], [0.696, 1.038], [0.752, 1.06], [0.808, 1.092], [0.862, 1.119], [0.884, 1.127], [0.9, 1.121], [0.922, 1.095], [0.952, 1.05], [0.976, 1.0]];
  // triangular vent under the "XR" band; the pocket is 14 mm deep and its floor is black in the graphic
  const inVent = (x, y) => { let d = 1; for (let i = 0; i < 3; i++) { const [ax, ay] = VENT[i], [bx, by] = VENT[(i + 1) % 3]; const l = Math.hypot(bx - ax, by - ay); d = Math.min(d, ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l); } return d; };
  const shZ = (x, y) => {
    const xf = pl(xFront, y);
    const curl = Math.pow(sstep(xf - 0.07, xf + 0.004, x), 1.4);
    const bump = Math.max(0, 1 - Math.hypot((x - 0.985) / 0.11, (y - 0.74) / 0.17));
    const fwd = sstep(0.83, 0.95, x);
    return 0.156 + 0.05 * sstep(0.93, 0.74, y) * fwd + 0.02 * bump * bump * (3 - 2 * bump) * fwd
      - 0.02 * sstep(1.0, 1.1, x) * sstep(0.88, 0.97, y) - (0.05 - 0.02 * sstep(0.8, 0.87, y)) * curl
      - 0.016 * sstep(-0.002, 0.007, inVent(x, y))
      + 0.0025 * sstep(0.012, 0.002, Math.abs(y - (0.905 - 0.36 * (x - 0.99)))) * sstep(0.98, 1.02, x); // crease under the band
  };
  ctx.shroudZ = shZ;
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right';
    const g = panelShell(shOut, shZ, { thickness: 0.0035, roll: 0.006, flange: 0.01, side: sd, samples: 200, rings: 34, center: [0.985, 0.82] });
    const sh = mk(g, red, `shroud_${nm}`);
    const shG = new THREE.Group(); shG.add(sh);
    // dark floor of the vent: the opening reads black in every photo
    const vf = mk(panelGeometry(P.filletPolygon([[0.8985, 0.8655], [0.968, 0.8925], [0.9015, 0.9165]], 0.004, 3), 0.0012, (x, y) => shZ(x, y) + 0.0065, { bevel: 0 }), stdMat('xr650r:ventFloor', { color: 0x0b0b0c, roughness: 0.9, metalness: 0 }), 'ventFloor');
    shG.add(sd > 0 ? vf : P.mirrorZ(vf));
    skinDecal(sh, shroudDecal(C, sd, ctx.colorIndex), { ...SHROUD_FRAME, rot: 0, side: sd, minN: 0.25, offset: 0.0009 });
    // three mounting bolts at the photo positions: two tank bosses along the rear edge, radiator bracket in the lower lobe
    const bh = P.boltHeadGeometry(0.006, 'flange');
    const bl = [];
    for (const [x, y] of [[0.899, 0.95], [0.846, 0.815], [0.999, 0.628]]) { const z = shZ(x, y) + 0.001; bl.push([bh, M4([x, y, sd * z], [0, sd > 0 ? 0 : Math.PI, 0])]); }
    shG.add(mk(mergeGeos(bl), boltDark, 'shroudBolts'));
    add({ id: `shroud_${nm}`, name: `Radiator shroud (${nm})`, group: 'bodywork', object: shG, parent: b.root, explode: [0.08, 0.38, sd * 0.42], explodeDelay: 0.0,
      info: { desc: 'Red polypropylene radiator shroud: laps over the tank flank, wraps round the front edge of the radiator to duct air through it, and carries the "XR 650R" graphic.', material: 'Polypropylene, 3.5 mm wall', massKg: 0.45, spec: '' } });
  }

  // ════════════════════ SIDE COVERS / NUMBER BOARDS ════════════════════
  // right cover outline from the studio photo, left cover checked against OM 2007 p57 (photo estimates, about 5 mm)
  const spOut = smoothClosed([[0.114, 0.976], [0.123, 0.973], [0.15, 0.957], [0.2, 0.929], [0.3, 0.876], [0.38, 0.841], [0.44, 0.823], [0.483, 0.813], [0.494, 0.8], [0.482, 0.77], [0.452, 0.722], [0.425, 0.696], [0.39, 0.686], [0.3, 0.677], [0.2, 0.667], [0.14, 0.664], [0.105, 0.676], [0.07, 0.71], [0.036, 0.76], [0.011, 0.803], [0.0015, 0.828], [0.006, 0.849], [0.026, 0.864], [0.062, 0.887], [0.084, 0.906], [0.086, 0.928], [0.1, 0.952]], 5);
  const spZ = (side) => (x, y) => {
    const u = Math.min(1, Math.max(0, (x + 0.05) / 0.54)), v = Math.min(1, Math.max(0, (y - 0.66) / 0.3));
    let z = 0.132 + 0.012 * Math.sin(Math.PI * u) + 0.01 * Math.sin(Math.PI * v) - 0.024 * sstep(0.9, 0.972, y); // the top corner tucks in against the seat
    // moulded out over the silencer: the bulge carries down to the lower edge and out to the rear exit so the real can
    // (centre z 0.147) and 105 to 125 mm slip-ons clear it
    if (side > 0) z += 0.064 * sstep(0.42, 0.24, x) * sstep(0.955, 0.885, y) + 0.03 * sstep(0.48, 0.32, x) * sstep(0.78, 0.7, y)
      + 0.03 * sstep(0.1, 0.02, x) * sstep(0.95, 0.88, y);
    else z += 0.008 * sstep(0.35, 0.05, x);
    return z;
  };
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right';
    const g = panelShell(spOut, spZ(sd), { thickness: 0.003, roll: 0.006, flange: 0.012, side: sd, samples: 200, rings: 18 });
    const pg = new THREE.Group(); pg.add(mk(g, whitePanel, `sidePanel_${nm}`));
    const bh = P.boltHeadGeometry(0.006, 'flange');
    const bl = [];
    for (const [x, y] of sd > 0 ? [[0.17, 0.93], [0.334, 0.701]] : [[0.16, 0.932], [0.19, 0.855], [0.145, 0.715]]) bl.push([bh, M4([x, y, sd * (spZ(sd)(x, y) + 0.001)], [0, sd > 0 ? 0 : Math.PI, 0])]);
    // the slotted opening of the upper quarter-turn fastener (both side photos)
    if (sd > 0) bl.push([new THREE.CylinderGeometry(0.0045, 0.0045, 0.0016, 14).rotateX(Math.PI / 2).scale(1, 2.1, 1), M4([0.303, 0.826, spZ(1)(0.303, 0.826) + 0.0006], [0, 0, -0.15])]);
    pg.add(mk(mergeGeos(bl), boltDark, 'coverBolts'));
    add({ id: `side_panel_${nm}`, name: `Side cover / number board (${nm})`, group: 'bodywork', object: pg, parent: b.root, explode: [-0.05, 0.22, sd * 0.4], explodeDelay: 0.0,
      info: { desc: sd < 0 ? 'White number-board side cover over the airbox (three quarter-turn fasteners).' : 'White right side cover, moulded out to clear the silencer that runs behind it.', material: 'Polypropylene', massKg: 0.3, spec: '' } });
  }

  // ════════════════════ REAR FENDER ════════════════════
  // top line from the photo minus the crown; the front end runs under the seat base
  const rf = P.shell([[0.24, 0.876, 0], [0.17, 0.926, 0], [0.1, 0.963, 0], [0.0, 0.975, 0], [-0.1, 0.973, 0], [-0.2, 0.964, 0], [-0.29, 0.952, 0], [-0.36, 0.944, 0]],
    { width: [0.17, 0.2, 0.218, 0.212, 0.192, 0.162, 0.125, 0.085], thickness: 0.0035, crown: [0.018, 0.02, 0.024, 0.026, 0.024, 0.02, 0.015, 0.01], lip: [0.03, 0.04, 0.062, 0.055, 0.035, 0.024, 0.014, 0.006], lipWidth: 0.3, up: [0, 1, 0], material: red, samples: 56, across: 18 });
  // raised moulded step on the tail (photo: rises to 1.025 at x -0.125 and fades out towards the seat)
  rf.add(P.loft([
    { pos: [-0.165, 0.992, 0], w: 0.07, top: 0.003, bottom: 0.012, n: 4 },
    { pos: [-0.128, 1.002, 0], w: 0.082, top: 0.021, bottom: 0.014, n: 4 },
    { pos: [-0.09, 1.0, 0], w: 0.09, top: 0.014, bottom: 0.014, n: 4 },
    { pos: [-0.04, 0.996, 0], w: 0.1, top: 0.004, bottom: 0.014, n: 4 },
  ], { material: red, samples: 14, ring: 24, capLength: [0.003, 0.006], name: 'tailStep' }));
  add({ id: 'rear_fender', name: 'Rear fender', group: 'bodywork', object: rf, parent: b.root, explode: [-0.42, 0.42, 0], explodeDelay: 0.0,
    info: { desc: 'Long red MX rear fender bolted to the aluminium subframe; its turned-down side skirts meet the side covers. ED/DK versions add a number-plate holder and tail light.', material: 'Polypropylene', massKg: 0.55, spec: '' } });
  const tl = P.tailLight({ w: 0.075, h: 0.038, d: 0.04 });
  tl.position.set(-0.315, 0.93, 0); tl.rotation.z = -0.12;
  add({ id: 'tail_light', name: 'Tail light', group: 'electrical', object: tl, parent: b.root, explode: [-0.6, 0.35, 0], explodeDelay: 0.02,
    info: { desc: 'Compact tail light under the tip of the rear fender.', material: 'Polycarbonate', massKg: 0.12, spec: '12 V 5 W' } });

  // ════════════════════ FRONT FENDER (high mount) ════════════════════
  const toS = ctx.toSteer;
  // top-surface line from the photo minus the section crown (shell points are the crown base)
  const ffCrown = [0.012, 0.018, 0.02, 0.026, 0.03, 0.03, 0.028, 0.024, 0.018, 0.012];
  const ffPts = [[1.035, 0.842], [1.1, 0.872], [1.165, 0.888], [1.24, 0.93], [1.32, 0.957], [1.4, 0.963], [1.5, 0.946], [1.58, 0.905], [1.652, 0.849], [1.703, 0.796]].map(([x, y], i) => toS(V(x, y - (i >= 3 ? ffCrown[i] : 0), 0)));
  const ff = P.shell(ffPts, { center: toS(V(L.WB, L.rF, 0)), width: [0.1, 0.12, 0.128, 0.14, 0.152, 0.155, 0.15, 0.138, 0.12, 0.1], thickness: 0.0035, crown: ffCrown, lip: [0.008, 0.012, 0.014, 0.018, 0.02, 0.02, 0.018, 0.014, 0.01, 0.006], lipWidth: 0.25, material: red, samples: 56, across: 18 });
  add({ id: 'front_fender', name: 'Front fender (high mount)', group: 'bodywork', object: ff, parent: steer, explode: [0.4, 0.24, 0], explodeDelay: 0.0,
    info: { desc: 'Long high-mounted red MX front fender bolted under the lower triple clamp; the tail tucks back towards the radiators.', material: 'Polypropylene', massKg: 0.35, spec: '' } });

  // ════════════════════ FRONT NUMBER PLATE / HEADLIGHT COWL ════════════════════
  // Studio photo + 2003 close-up: a red HEADLIGHT CASE with a near-vertical face at x 1.20 between y 0.985 and 1.09, a
  // tongue running down in front of the lower clamp, and a separate WHITE number plate leaning back from its top edge
  // to (1.09, 1.25). Built with bike-aligned axes inside the steer node. Widths are estimates from the close-up.
  const bikeAxes = (o) => { o.rotation.z = -L.rake; o.position.copy(toS(V(0, 0, 0))); return o; };
  const cowlG = bikeAxes(new THREE.Group());
  cowlG.add(P.loft([
    { pos: [1.12, 1.05, 0], w: 0.06, top: 0.02, bottom: 0.02, n: 3 },
    { pos: [1.126, 1.05, 0], w: 0.196, top: 0.045, bottom: 0.042, n: 4.5 },
    { pos: [1.15, 1.046, 0], w: 0.214, top: 0.05, bottom: 0.052, n: 4.5 },
    { pos: [1.18, 1.04, 0], w: 0.208, top: 0.047, bottom: 0.055, n: 4.5 },
    { pos: [1.196, 1.036, 0], w: 0.196, top: 0.042, bottom: 0.052, n: 4.5 },
    { pos: [1.2, 1.036, 0], w: 0.152, top: 0.039, bottom: 0.04, n: 6 }, // rolls in to the lamp aperture, open in the middle
  ], { material: red, samples: 26, ring: 48, caps: 'none', name: 'headlightCase' }));
  cowlG.add(P.shell([[1.183, 1.005, 0], [1.18, 0.975, 0], [1.184, 0.945, 0], [1.196, 0.918, 0]], { width: [0.18, 0.165, 0.145, 0.118], thickness: 0.003, crown: 0.012, lip: 0.026, lipWidth: 0.35, up: [1, 0, 0], material: red, samples: 14 }));
  // side wings that sweep back from the case over the outside of the fork tubes
  const wingOut = smoothClosed([[1.069, 1.112], [1.074, 1.122], [1.11, 1.12], [1.15, 1.108], [1.182, 1.088], [1.194, 1.068], [1.194, 1.03], [1.189, 0.995], [1.172, 0.986], [1.136, 1.01], [1.105, 1.05], [1.082, 1.088]], 4);
  for (const sd of [-1, 1]) cowlG.add(mk(panelShell(wingOut, (x) => 0.1385 - 0.034 * sstep(1.115, 1.19, x), { thickness: 0.003, roll: 0.003, flange: 0.004, side: sd, samples: 90, rings: 8 }), red, 'caseWing'));
  // sloping upper face: a red frame round the white plate, turned back over the sides (front three-quarter photo)
  const cpOut = smoothClosed([[-0.108, -0.012], [0, -0.014], [0.108, -0.012], [0.121, 0.008], [0.116, 0.062], [0.1, 0.12], [0.078, 0.15], [0.0, 0.158], [-0.078, 0.15], [-0.1, 0.12], [-0.116, 0.062], [-0.121, 0.008]], 5);
  const slope = Math.atan2(0.082, 0.115);
  const cpG = panelShell(cpOut, (u, v) => 0.005 - 0.03 * (u / 0.107) ** 2 - 0.004 * Math.cos(Math.PI * v / 0.143), { thickness: 0.003, roll: 0.006, flange: 0.026, samples: 120, rings: 8, center: [0, 0.07] });
  cpG.rotateY(Math.PI / 2);
  const cowlTop = mk(cpG, red, 'cowlTop'); cowlTop.position.set(1.16, 1.096, 0); cowlTop.rotation.z = slope; cowlG.add(cowlTop);
  add({ id: 'headlight_cowl', name: 'Headlight case (red)', group: 'bodywork', object: cowlG, parent: steer, explode: [0.55, 0.22, 0], explodeDelay: 0.02,
    info: { desc: 'Red headlight case held on the fork tubes by four stays; its lower tongue covers the lower clamp and the cables.', material: 'Polypropylene (R-134 Fighting Red)', massKg: 0.4, spec: '' } });
  const plOut = smoothClosed([[-0.088, 0.002], [0, -0.001], [0.088, 0.002], [0.1, 0.018], [0.097, 0.062], [0.084, 0.112], [0.064, 0.137], [0.0, 0.143], [-0.064, 0.137], [-0.084, 0.112], [-0.097, 0.062], [-0.1, 0.018]], 5);
  const plG = panelShell(plOut, (u, v) => 0.0095 - 0.03 * (u / 0.107) ** 2 - 0.004 * Math.cos(Math.PI * v / 0.143), { thickness: 0.003, roll: 0.003, flange: 0.002, samples: 130, rings: 12, center: [0, 0.07] });
  plG.rotateY(Math.PI / 2);
  const plate = mk(plG, whitePanel, 'numberPlate');
  plate.position.set(1.16, 1.096, 0); plate.rotation.z = slope;
  const plateG = bikeAxes(new THREE.Group()); plateG.add(plate);
  add({ id: 'front_number_plate', name: 'Front number plate', group: 'bodywork', object: plateG, parent: steer, explode: [0.6, 0.4, 0], explodeDelay: 0.0,
    info: { desc: 'White number plate set into the sloping top of the headlight case, in front of the handlebar.', material: 'Polypropylene (NH-196 Ross White)', massKg: 0.12, spec: '' } });
  const hl = P.headlight({ shape: 'rect', w: 0.15, h: 0.078, depth: 0.06, shellMaterial: M.blackPlastic, bezelMaterial: M.blackPlastic });
  hl.position.copy(toS(V(1.202, 1.036, 0))); hl.rotation.z = -L.rake;
  add({ id: 'headlight', name: 'Headlight (35/35 W)', group: 'electrical', object: hl, parent: steer, explode: [0.45, 0.05, 0], explodeDelay: 0.05,
    info: { desc: 'Small rectangular headlight in the case, powered straight from the AC generator via the regulator (no battery).', material: 'Polycarbonate lens, steel reflector', massKg: 0.35, spec: ctx.S?.electrical?.headlight ?? '12 V 35/35 W' } });
  // black clamps round the fork tubes, each with an arm that ends in the back of the case
  const strapG = new THREE.Group();
  for (const y of [1.0, 1.036]) for (const sd of [-1, 1]) {
    const e = toS(V(1.13, y, 0)), z = sd * L.forkSpacing / 2, r = 0.0262, x0 = L.clampOffset;
    const ring = P.lathe([[0.0225, -0.007], [r, -0.007], [r, 0.007], [0.0225, 0.007]], { segments: 24, closed: true, material: M.blackPlastic });
    ring.position.set(x0, e.y - 0.012, z);
    strapG.add(ring, P.tube([[x0 + 0.018, e.y - 0.012, z - sd * 0.016], [(x0 + e.x) / 2 + 0.01, e.y - 0.006, z - sd * 0.02], [e.x, e.y, sd * 0.082]], 0.005, { material: M.blackPlastic, radial: 10 }));
  }
  add({ id: 'cowl_straps', name: 'Headlight-case stays', group: 'hardware', object: strapG, parent: steer, explode: [0.5, 0.25, 0], explodeDelay: 0.05,
    info: { desc: 'Black clamps round both fork tubes that carry the headlight case.', material: 'Plastic', massKg: 0.04, spec: '' } });
}

/** Saddle-shaped fuel tank skin: one closed cross-section per x station (bike space, metres). */
function tankGeometry() {
  const W = [[0.55, 0.126], [0.575, 0.138], [0.62, 0.146], [0.68, 0.15], [0.93, 0.15], [0.97, 0.128], [1.005, 0.085]];
  const edge = (x) => 0.818 + (x - 0.55) * (1.036 - 0.818) / 0.25; // seat edge on the flank
  const top = [[0.8, 1.036], [0.815, 1.056], [0.84, 1.071], [0.9, 1.079], [0.925, 1.077], [0.95, 1.056], [0.975, 1.02], [1.005, 0.985]];
  const botR = [[0.55, 0.806], [0.565, 0.8], [0.6, 0.794], [0.65, 0.786], [0.7, 0.783], [0.86, 0.783], [0.9, 0.797], [0.95, 0.85], [1.005, 0.92]];
  const botL = [[0.55, 0.804], [0.565, 0.785], [0.585, 0.755], [0.64, 0.732], [0.7, 0.717], [0.72, 0.719], [0.765, 0.772], [0.8, 0.78], [0.86, 0.78], [0.9, 0.79], [0.95, 0.85], [1.005, 0.92]];
  const tun = [[0.55, 0.808], [0.63, 0.838], [0.69, 0.87], [0.83, 0.94], [0.96, 0.965], [1.005, 0.95]];
  const half = (x, bot) => {
    const w = pl(W, x), k = sstep(0.785, 0.83, x), yT = x < 0.8 ? edge(x) - 0.002 : pl(top, x);
    const yS = Math.min(yT - 0.012, (edge(x) - 0.016) * (1 - k) + 0.965 * k), n = 7 + (2.5 - 7) * k;
    const yB = Math.min(pl(bot, x), yS - 0.006), yI = Math.max(yB + 0.003, Math.min(pl(tun, x), yT - 0.02));
    const out = [];
    for (let i = 0; i <= 12; i++) { // crown, centre → flank
      const a = (i / 12) * Math.PI / 2;
      out.push([w * Math.pow(Math.sin(a), 2 / n), yS + (yT - yS) * Math.pow(Math.max(0, Math.cos(a)), 2 / n)]);
    }
    const r = Math.min(0.014, (yS - yB) * 0.45);
    for (let i = 1; i <= 8; i++) out.push([w, yS + (yB + r - yS) * i / 8]);
    for (let i = 1; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; out.push([w - r + r * Math.cos(a), yB + r - r * Math.sin(a)]); }
    out.push([w - 0.02, yB + 0.001], [w - 0.022, yB + 0.004], [w - 0.026, (yB + yI) / 2], [w - 0.032, yI], [w * 0.4, yI], [0, yI]);
    return out;
  };
  const xs = [0.551, 0.555, 0.562, 0.572]; for (let x = 0.585; x < 1.0; x += 0.011) xs.push(x); xs.push(1.002);
  const rows = xs.map((x) => {
    const R = half(x, botR), Lh = half(x, botL);
    return [...R.map(([z, y]) => V(x, y, z)), ...Lh.slice(1, -1).reverse().map(([z, y]) => V(x, y, -z))];
  });
  const close = (row, dx) => { const c = row.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / row.length); return [0.93, 0.0].map((k, i) => row.map((p) => V(p.x + dx * (0.6 + 0.4 * i), c.y + (p.y - c.y) * k, p.z * k))); };
  const a = close(rows[0], -0.004), z = close(rows[rows.length - 1], 0.004);
  const build = (flip) => { const gb = new P.GeoBuilder(); gb.grid([a[1], a[0], ...rows, z[0], z[1]], { closedV: true, flip }); return gb.build(); };
  const g = build(false), p = g.attributes.position, n = g.attributes.normal;
  let s = 0; // the flanks must face outwards
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) > 0.14) s += Math.sign(p.getZ(i)) * n.getZ(i);
  return s < 0 ? build(true) : g;
}
