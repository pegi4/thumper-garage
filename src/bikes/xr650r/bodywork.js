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
import { V, D2R, mk, stdMat, M4, mergeGeos, skinDecal } from './util.js';
import { panelShell, smoothClosed, sstep, pl } from './surf.js';
import { shroudDecal, tankDecal, seatDecal, SHROUD_FRAME } from './graphics.js';

export function buildBodywork(ctx) {
  const { b, L, C } = ctx;
  const add = ctx.add;
  const red = plastic(C.primary, { roughness: 0.36 });
  const redGloss = plastic(C.primary, { gloss: true });
  const whitePanel = plastic(C.secondary, { gloss: true });
  const seatCol = new THREE.Color(C.seat).lerp(new THREE.Color(C.primary), 0.55);
  const seatMat = stdMat(`xr650r:seat2:${seatCol.getHexString()}`, { color: seatCol, roughness: 0.78, metalness: 0 });
  const seatGrey = stdMat('xr650r:seatGrey', { color: 0x4b4d52, roughness: 0.8, metalness: 0 });
  const steer = b.rig.steer;
  b.root.updateMatrixWorld(true);

  // ════════════════════ FUEL TANK (10 L, HDPE) ════════════════════
  // Low-slung MX tank: the flanks hang down outside the frame spars (tunnel underneath), the top rises from
  // under the seat nose to the cap boss and drops steeply to the steering head.
  const tank = P.loft([
    { pos: [0.585, 0.905, 0], w: 0.2, top: 0.062, bottom: 0.07, nTop: 2.4, nBottom: 3.2, tunnelW: 0.12, tunnelH: 0.05 },
    { pos: [0.68, 0.91, 0], w: 0.272, top: 0.086, bottom: 0.1, nTop: 2.6, nBottom: 3.6, tunnelW: 0.2, tunnelH: 0.07 },
    { pos: [0.78, 0.93, 0], w: 0.3, top: 0.114, bottom: 0.115, nTop: 2.8, nBottom: 3.8, tunnelW: 0.22, tunnelH: 0.085 },
    { pos: [0.875, 0.95, 0], w: 0.292, top: 0.135, bottom: 0.115, nTop: 2.9, nBottom: 3.8, tunnelW: 0.2, tunnelH: 0.09 },
    { pos: [0.96, 0.962, 0], w: 0.25, top: 0.115, bottom: 0.1, nTop: 2.7, nBottom: 3.4, tunnelW: 0.16, tunnelH: 0.08 },
    { pos: [1.02, 0.975, 0], w: 0.15, top: 0.06, bottom: 0.06, nTop: 2.4, nBottom: 3 },
  ], { material: redGloss, samples: 44, ring: 56, capLength: [0.03, 0.025] });
  for (const sd of [-1, 1]) skinDecal(tank, tankDecal(sd, C), { cx: 0.72, cy: 0.975, w: 0.22, h: 0.13, rot: 0.42, side: sd, minN: 0.25, offset: 0.0008, partId: 'fuel_tank' });
  add({ id: 'fuel_tank', name: 'Fuel tank (10 L)', group: 'fuel', object: tank, parent: b.root, explode: [0, 0.85, 0], explodeDelay: 0.02,
    info: { desc: 'Red high-density polyethylene tank: low flanks straddle the aluminium spars, the seat nose climbs onto its rear and the radiator shrouds bolt to its sides.', material: 'High-density polyethylene', massKg: 1.9, spec: `${ctx.S?.chassis?.fuel_l ?? 10} L` } });
  const capG = new THREE.Group();
  capG.add(P.lathe([[0, 0], [0.03, 0], [0.031, 0.004], [0.031, 0.012], [0.028, 0.017], [0.022, 0.019], [0, 0.02]], { material: M.blackPlastic, segments: 36 }));
  // grip ribs round the cap
  const rib = new THREE.BoxGeometry(0.004, 0.012, 0.006);
  const ribs = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ribs.push([rib, M4([Math.cos(a) * 0.031, 0.009, Math.sin(a) * 0.031], [0, -a, 0])]); }
  capG.add(mk(mergeGeos(ribs), M.blackPlastic, 'capRibs'));
  const vent = P.tube([[0, 0.02, 0], [0.0, 0.045, 0.0], [0.03, 0.06, 0], [0.12, 0.04, 0], [0.2, -0.02, 0.02]], 0.0032, { material: M.blackPlastic });
  capG.add(vent);
  capG.position.set(0.875, 1.088, 0); capG.rotation.z = -0.08;
  add({ id: 'fuel_cap', name: 'Fuel cap & breather', group: 'fuel', object: capG, parent: b.root, explode: [0, 1.05, 0], explodeDelay: 0.02,
    info: { desc: 'Screw-on ribbed black cap; the breather hose runs forward into the steering-head area.', material: 'Plastic', massKg: 0.06, spec: '' } });
  const pc = P.fuelTap({ material: M.castAlu });
  pc.position.set(0.86, 0.84, -0.115);
  add({ id: 'petcock', name: 'Fuel petcock (ON/OFF/RES)', group: 'fuel', object: pc, parent: b.root, explode: [0, 0.6, -0.25], explodeDelay: 0.05,
    info: { desc: 'Manual fuel tap on the left underside of the tank with reserve pickup.', material: 'Aluminium / plastic', massKg: 0.1, spec: 'ON / OFF / RES' } });
  ctx.petcock = pc;

  // ════════════════════ SEAT ════════════════════
  // top line (photo): 0.998 @0.10 → 0.945 @0.50 (OEM low point 0.939 @0.515) → 1.06 @0.80 on the tank
  const seatTop = [[0.08, 1.0], [0.2, 0.985], [0.3, 0.97], [0.4, 0.955], [0.5, 0.944], [0.56, 0.948], [0.62, 0.968], [0.68, 1.0], [0.74, 1.035], [0.8, 1.061], [0.835, 1.066]];
  const seatThk = [[0.08, 0.03], [0.2, 0.058], [0.3, 0.078], [0.4, 0.09], [0.5, 0.094], [0.6, 0.085], [0.7, 0.06], [0.8, 0.032], [0.835, 0.02]];
  const seatW = [[0.08, 0.13], [0.2, 0.2], [0.35, 0.235], [0.5, 0.245], [0.62, 0.22], [0.72, 0.16], [0.8, 0.11], [0.835, 0.07]];
  const seatSecs = [];
  for (const x of [0.085, 0.16, 0.26, 0.36, 0.46, 0.54, 0.62, 0.7, 0.77, 0.83]) {
    const t = pl(seatTop, x), th = pl(seatThk, x);
    seatSecs.push({ pos: [x, t - th / 2, 0], w: pl(seatW, x), top: th / 2, bottom: th / 2, nTop: 3.4, nBottom: 6, wBottom: pl(seatW, x) * 0.96 });
  }
  const cover = P.loft(seatSecs, { material: seatMat, samples: 60, ring: 52, capLength: [0.03, 0.022] });
  cover.name = 'seatCover';
  for (const sd of [-1, 1]) skinDecal(cover, seatDecal(sd), { cx: 0.305, cy: 0.928, w: 0.25, h: 0.044, rot: -0.15, side: sd, minN: 0.45, offset: 0.0008, partId: 'seat' });
  const seat = new THREE.Group();
  seat.add(cover);
  // grey gripper panel on the seat nose (the dark wedge where the seat meets the tank)
  const nose = P.loft([
    { pos: [0.64, pl(seatTop, 0.64) + 0.002, 0], w: 0.2, top: 0.004, bottom: 0.004, n: 4 },
    { pos: [0.74, pl(seatTop, 0.74) + 0.002, 0], w: 0.16, top: 0.004, bottom: 0.004, n: 4 },
    { pos: [0.825, pl(seatTop, 0.825) + 0.001, 0], w: 0.08, top: 0.003, bottom: 0.003, n: 4 },
  ], { material: seatGrey, samples: 16, ring: 24, frame: 'rmf' });
  seat.add(nose);
  const pan = P.loft(seatSecs.map((s) => ({ pos: [s.pos[0], s.pos[1] - s.bottom + 0.004, 0], w: s.w * 0.9, top: 0.005, bottom: 0.005, n: 5 })), { material: M.blackPlastic, samples: 30, ring: 24 });
  seat.add(pan);
  add({ id: 'seat', name: 'Seat', group: 'bodywork', object: seat, parent: b.root, explode: [-0.15, 0.72, 0], explodeDelay: 0.0,
    info: { desc: `Long flat MX-style seat (${(L.seatH * 1000).toFixed(0)} mm seat height) on a moulded base; the nose climbs onto the tank and the cover carries the grey HONDA wordmark.`, material: 'Polyurethane foam, vinyl cover, PP base', massKg: 2.2, spec: `Seat height ${(L.seatH * 1000).toFixed(0)} mm` } });

  // ════════════════════ RADIATOR SHROUDS ════════════════════
  const shOut = smoothClosed([[0.83, 0.978], [0.95, 0.997], [1.05, 0.99], [1.092, 0.955], [1.122, 0.895], [1.126, 0.84], [1.103, 0.775], [1.065, 0.7], [1.028, 0.635], [1.003, 0.588], [0.978, 0.582], [0.958, 0.628], [0.942, 0.7], [0.92, 0.76], [0.885, 0.802], [0.835, 0.832], [0.802, 0.87], [0.8, 0.93]], 5);
  const xFront = [[0.55, 0.99], [0.62, 1.02], [0.7, 1.062], [0.78, 1.1], [0.84, 1.126], [0.89, 1.124], [0.955, 1.092], [1.0, 1.05], [1.05, 0.95]];
  const shZ = (x, y) => {
    const xf = pl(xFront, y);
    const curl = Math.pow(sstep(xf - 0.085, xf + 0.004, x), 1.4);
    const bump = Math.max(0, 1 - Math.hypot((x - 0.985) / 0.11, (y - 0.74) / 0.17));
    return 0.152 + 0.062 * sstep(0.985, 0.76, y) + 0.022 * bump * bump * (3 - 2 * bump)
      - 0.028 * sstep(0.97, 1.07, x) * sstep(0.86, 0.99, y) - 0.06 * curl
      + 0.006 * sstep(0.86, 0.8, x) // rear edge laps over the tank flank
      - scoop(x, y);
  };
  // moulded air scoop: the shallow pocket between the graphic band and the blades (photo), deepest at its
  // upper edge (a crisp lip under the band) and fading out down and back
  function scoop(x, y) {
    const u = (x - 0.955) / 0.085, v = (y - 0.84) / 0.042;
    const r = Math.hypot(u, v * (v > 0 ? 1.6 : 1));
    if (r >= 1) return 0;
    const k = 1 - r * r;
    return 0.008 * k * k * (0.6 + 0.4 * sstep(-1, 0.6, v));
  }
  ctx.shroudZ = shZ;
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right';
    const g = panelShell(shOut, shZ, { thickness: 0.0035, roll: 0.006, flange: 0.01, side: sd, samples: 200, rings: 24 });
    const sh = mk(g, red, `shroud_${nm}`);
    const shG = new THREE.Group(); shG.add(sh);
    skinDecal(sh, shroudDecal(C, sd, ctx.colorIndex), { ...SHROUD_FRAME, rot: 0, side: sd, minN: 0.25, offset: 0.0009 });
    // two flanged mounting bolts (tank boss at the top-rear, radiator bracket at the bottom tip)
    const bh = P.boltHeadGeometry(0.006, 'flange');
    const bl = [];
    for (const [x, y] of [[0.87, 0.94], [0.985, 0.612], [1.075, 0.93]]) { const z = shZ(x, y) + 0.001; bl.push([bh, M4([x, y, sd * z], [0, sd > 0 ? 0 : Math.PI, 0])]); }
    shG.add(mk(mergeGeos(bl), M.zincBolt, 'shroudBolts'));
    add({ id: `shroud_${nm}`, name: `Radiator shroud (${nm})`, group: 'bodywork', object: shG, parent: b.root, explode: [0.08, 0.38, sd * 0.42], explodeDelay: 0.0,
      info: { desc: 'Red polypropylene radiator shroud: laps over the tank flank, wraps round the front edge of the radiator to duct air through it, and carries the "XR 650R" graphic.', material: 'Polypropylene, 3.5 mm wall', massKg: 0.45, spec: '' } });
  }

  // ════════════════════ SIDE COVERS / NUMBER BOARDS ════════════════════
  const spOut = smoothClosed([[-0.068, 0.88], [-0.01, 0.905], [0.05, 0.935], [0.1, 0.958], [0.2, 0.928], [0.3, 0.895], [0.4, 0.862], [0.448, 0.838], [0.466, 0.806], [0.44, 0.774], [0.38, 0.744], [0.3, 0.716], [0.2, 0.699], [0.12, 0.694], [0.06, 0.699], [0.018, 0.716], [-0.022, 0.746], [-0.052, 0.79], [-0.07, 0.84]], 5);
  const spZ = (side) => (x, y) => {
    const u = Math.min(1, Math.max(0, (x + 0.07) / 0.54)), v = Math.min(1, Math.max(0, (y - 0.69) / 0.27));
    let z = 0.13 + 0.014 * Math.sin(Math.PI * u) + 0.012 * Math.sin(Math.PI * v) - 0.012 * sstep(0.88, 0.96, y);
    // moulded out over the silencer. The bulge carries on down to the lower edge (was faded out over y 0.68–0.74,
    // so the turned-in lower flange sat 2–3 mm inside the OEM can). Fit pass: the silencer now sits at its
    // research lateral position (z 0.134, MODELING-SHEET "about +0.14 EST"; it was 0.112 and hit the rear disc at
    // full travel), so the lower-front pocket over the inlet cone and the rear exit (carried up to the top of the
    // rear edge) follow it 18 mm further out — the real cover clears the OEM can and Ø105–125 mm slip-ons.
    if (side > 0) z += 0.05 * sstep(0.36, 0.2, x) * sstep(0.93, 0.86, y) * sstep(0.6, 0.7, y) + 0.034 * sstep(0.44, 0.28, x) * sstep(0.78, 0.7, y)
      + 0.03 * sstep(0.04, -0.05, x) * sstep(0.95, 0.87, y);
    else z += 0.008 * sstep(0.35, 0.05, x);
    return z;
  };
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right';
    const g = panelShell(spOut, spZ(sd), { thickness: 0.003, roll: 0.006, flange: 0.012, side: sd, samples: 200, rings: 18 });
    const pg = new THREE.Group(); pg.add(mk(g, whitePanel, `sidePanel_${nm}`));
    const bh = P.boltHeadGeometry(0.006, 'flange');
    const bl = [];
    for (const [x, y] of [[0.07, 0.905], [0.27, 0.728]]) bl.push([bh, M4([x, y, sd * (spZ(sd)(x, y) + 0.001)], [0, sd > 0 ? 0 : Math.PI, 0])]);
    pg.add(mk(mergeGeos(bl), M.zincBolt, 'coverBolts'));
    add({ id: `side_panel_${nm}`, name: `Side cover / number board (${nm})`, group: 'bodywork', object: pg, parent: b.root, explode: [-0.05, 0.22, sd * 0.4], explodeDelay: 0.0,
      info: { desc: sd < 0 ? 'White number-board side cover over the airbox (one bolt at the top-rear, one at the bottom).' : 'White right side cover, moulded out to clear the silencer that runs behind it.', material: 'Polypropylene', massKg: 0.3, spec: '' } });
  }

  // ════════════════════ REAR FENDER ════════════════════
  const rf = P.shell([[0.4, 0.918, 0], [0.26, 0.946, 0], [0.12, 0.97, 0], [0.0, 0.985, 0], [-0.1, 0.99, 0], [-0.2, 0.978, 0], [-0.29, 0.962, 0], [-0.365, 0.948, 0]],
    { width: [0.17, 0.2, 0.215, 0.21, 0.19, 0.16, 0.125, 0.09], thickness: 0.0035, crown: [0.02, 0.022, 0.025, 0.026, 0.024, 0.02, 0.014, 0.01], lip: [0.03, 0.045, 0.062, 0.055, 0.035, 0.022, 0.014, 0.008], lipWidth: 0.3, up: [0, 1, 0], material: red, samples: 56, across: 18 });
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
  const ffPts = [[1.035, 0.842], [1.1, 0.872], [1.165, 0.888], [1.24, 0.922], [1.32, 0.946], [1.4, 0.952], [1.5, 0.936], [1.58, 0.896], [1.645, 0.846], [1.692, 0.802]].map(([x, y], i) => toS(V(x, y - (i >= 3 ? ffCrown[i] : 0), 0)));
  const ff = P.shell(ffPts, { center: toS(V(L.WB, L.rF, 0)), width: [0.1, 0.12, 0.128, 0.14, 0.152, 0.155, 0.15, 0.138, 0.12, 0.1], thickness: 0.0035, crown: ffCrown, lip: [0.008, 0.012, 0.014, 0.018, 0.02, 0.02, 0.018, 0.014, 0.01, 0.006], lipWidth: 0.25, material: red, samples: 56, across: 18 });
  add({ id: 'front_fender', name: 'Front fender (high mount)', group: 'bodywork', object: ff, parent: steer, explode: [0.4, 0.24, 0], explodeDelay: 0.0,
    info: { desc: 'Long high-mounted red MX front fender bolted under the lower triple clamp; the tail tucks back towards the radiators.', material: 'Polypropylene', massKg: 0.35, spec: '' } });

  // ════════════════════ FRONT NUMBER PLATE / HEADLIGHT COWL ════════════════════
  // built in steer space: outline in (u = lateral, v = along the steering axis), outer face forward (+x).
  const plOut = smoothClosed([[-0.085, 0.305], [0.0, 0.312], [0.085, 0.305], [0.112, 0.28], [0.122, 0.205], [0.112, 0.125], [0.08, 0.055], [0.036, 0.014], [-0.036, 0.014], [-0.08, 0.055], [-0.112, 0.125], [-0.122, 0.205], [-0.112, 0.28]], 5);
  const plZ = (u, v) => 0.093 + 0.018 * (1 - Math.min(1, (u / 0.125) ** 2)) - 0.03 * Math.pow(Math.min(1, Math.abs(u) / 0.125), 4) - 0.09 * (v - 0.16) * 0.95;
  const plG = panelShell(plOut, plZ, { thickness: 0.003, roll: 0.005, flange: 0.006, samples: 160, rings: 16, center: [0, 0.17] });
  plG.rotateY(Math.PI / 2);
  const plate = mk(plG, red, 'numberPlate');
  const cowlG = new THREE.Group(); cowlG.add(plate);
  add({ id: 'headlight_cowl', name: 'Headlight cowl / number plate', group: 'bodywork', object: cowlG, parent: steer, explode: [0.55, 0.22, 0], explodeDelay: 0.02,
    info: { desc: 'Red number-plate style headlight cowl strapped to the fork tubes (35 W headlight on the road-registered versions).', material: 'Polypropylene', massKg: 0.4, spec: '' } });
  const hlV = 0.135, hlU = plZ(0, hlV);
  const hl = P.headlight({ shape: 'rect', w: 0.15, h: 0.085, depth: 0.065, shellMaterial: M.blackPlastic, bezelMaterial: M.blackPlastic });
  hl.position.set(hlU + 0.004, hlV, 0); hl.rotation.z = 0.09;
  add({ id: 'headlight', name: 'Headlight (35/35 W)', group: 'electrical', object: hl, parent: steer, explode: [0.45, 0.05, 0], explodeDelay: 0.05,
    info: { desc: 'Small rectangular headlight in the cowl, powered straight from the AC generator via the regulator (no battery).', material: 'Polycarbonate lens, steel reflector', massKg: 0.35, spec: ctx.S?.electrical?.headlight ?? '12 V 35/35 W' } });
  // rubber straps round the fork tubes
  const strapG = new THREE.Group();
  for (const v of [0.07, 0.26]) for (const sd of [-1, 1]) {
    const s = P.tube([[plZ(sd * 0.1, v) - 0.004, v, sd * 0.1], [L.clampOffset + 0.03, v, sd * (L.forkSpacing / 2 + 0.024)], [L.clampOffset, v, sd * (L.forkSpacing / 2 + 0.03)], [L.clampOffset - 0.028, v, sd * (L.forkSpacing / 2)]], 0.004, { material: M.rubber });
    strapG.add(s);
  }
  add({ id: 'cowl_straps', name: 'Number-plate rubber straps', group: 'hardware', object: strapG, parent: steer, explode: [0.5, 0.25, 0], explodeDelay: 0.05,
    info: { desc: 'Rubber straps hooking the number-plate cowl round both fork tubes.', material: 'EPDM rubber', massKg: 0.04, spec: '' } });
}
