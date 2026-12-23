// Honda XR650L — bodywork, fuel & intake, exhaust, lubrication plumbing, electrics and cockpit.
import * as THREE from 'three';
import {
  loft, loftRingsGeometry, shell, lathe, roundedBox, roundedHull, circlePoints, plate, plateGeometry, GeoBuilder, tube,
  bentTube, carburetor, airbox, intakeBoot, headerPipe, muffler, exhaustClamp, hose, fuelTap, handlebar, grip, lever,
  switchHousing, throttleHousing, mirror, headlight, ignitionSwitch, battery, regulator,
  cdiBox, ignitionCoil, wireLoom, horn, numberPlate, cable, decalPlane, mirrorZ, filletPolygon,
} from '../../core/primitives.js';
import { M, powder, plastic } from '../../core/materials.js';
import { V, G, at, take, merged, mesh, sidePanel, lerp, clamp, sstep, outlinePanel, profileSweep, outlineBody, ribbedFender, blockLetters } from './util.js';
import { tankDecal, TANK_DECAL, sidePanelDecal, SIDE_DECAL, seatDecal, speedoFace, speedoAngle, indicatorFace } from './graphics.js';

const sideName = (s) => (s < 0 ? 'left' : 'right');

/** Tubular aluminium rack on the subframe rails (reference photo 1); bike-root space. Also used by the configurator. */
export function rackGroup(material = M.aluminum) {
  const rk = G('rack');
  for (const s of [-1, 1]) rk.add(bentTube([[0.12, 0.975, s * 0.085], [-0.03, 1.045, s * 0.09], [-0.31, 1.06, s * 0.08], [-0.34, 1.06, 0]], 0.008, { bendRadius: 0.05, material }));
  for (const x of [-0.08, -0.2]) rk.add(at(lathe([[0, -0.085], [0.006, -0.085], [0.006, 0.085], [0, 0.085]], { axis: 'z', material, segments: 10 }), x, 1.055, 0));
  return rk;
}

/** Mount distance from the bar end (m) and roll (degrees) of the knuckle guards. */
export const GUARD_DIST = 0.035, GUARD_ROLL = -26;

/** Knuckle-guard shell in the handlebar MOUNT frame of one bar end (see handlebar().mount, dist 0). */
export function knuckleGuardShell(material) {
  // open shield standing clear ahead of the grip on one arm from the lever perch (2019-2024 side photos, estimate)
  const hg = shell([[0.108, -0.012, 0.045], [0.118, 0.0, -0.01], [0.116, 0.004, -0.08], [0.096, 0.004, -0.14]], { up: [1, 0, 0], width: [0.088, 0.122, 0.12, 0.085], crown: 0.012, lip: 0.012, thickness: 0.004, material: material ?? plastic('#161616', { roughness: 0.6 }), samples: 20 });
  const arm = at(roundedBox(0.092, 0.016, 0.012, 0.004, { material: M.blackPlastic }), 0.058, -0.004, -0.128);
  const nut = at(lathe([[0, -0.012], [0.009, -0.012], [0.009, 0.004], [0, 0.004]], { axis: 'x', material: M.blackSteel, segments: 14 }), 0.1, -0.004, -0.128);
  return G('hg', hg, arm, nut);
}

/** Rectangular Honda indicator on its rubber stem: mount at the origin, stem along +z, lens toward +x (rear: −x). */
function winker(facing, stem) {
  const d = facing === 'front' ? 1 : -1, z = stem + 0.034;
  const g = G('turnSignal', lathe([[0, 0], [0.012, 0], [0.012, 0.004], [0.0085, 0.008], [0.0085, stem], [0, stem]], { axis: 'z', material: M.rubber, segments: 14 }));
  g.add(loft([{ pos: [-d * 0.034, 0, z - 0.004], w: 0.03, h: 0.03, n: 4 }, { pos: [-d * 0.018, 0, z - 0.002], w: 0.052, h: 0.046, n: 5 }, { pos: [0, 0, z], w: 0.07, h: 0.056, n: 6 }], { material: M.blackPlastic, caps: 'flat', samples: 8, ring: 28 }));
  g.add(loft([{ pos: [d * 0.0005, 0, z], w: 0.069, h: 0.055, n: 6 }, { pos: [d * 0.014, 0, z], w: 0.066, h: 0.052, n: 6 }, { pos: [d * 0.026, 0, z], w: 0.048, h: 0.036, n: 5 }], { material: M.lensAmber, caps: 'flat', samples: 8, ring: 28 }));
  return g;
}

export function buildBody(K) {
  const { part, model, scheme } = K;
  const steer = model.rig.steer;
  const tankMat = plastic(scheme.tank, { gloss: true });
  const shroudMat = plastic(scheme.shroud, { gloss: true });
  const panelMat = plastic(scheme.panels, { gloss: true });
  const fenderFMat = plastic(scheme.fenderF, { gloss: true });
  const fenderRMat = plastic(scheme.fenderR, { gloss: true });
  const cowlMat = plastic(scheme.cowl, { gloss: true });
  const seatMat = plastic(scheme.seat, { roughness: 0.78 });
  const blackPP = plastic('#151516', { roughness: 0.62 });
  const is24 = scheme.kind === 'white24';
  // Decal helper: project a canvas decal onto a target surface from the side it faces.
  const stick = (holder, target, mat, x, y, w, h, s, seg = [28, 14], tilt = 0) => {
    const d = decalPlane(mat, w, h, { segW: seg[0], segH: seg[1] });
    d.position.set(x, y, s * 0.45);
    if (s < 0) d.rotation.y = Math.PI;
    if (tilt) d.geometry.rotateZ(s * tilt);
    model.root.add(holder); holder.add(d); holder.updateMatrixWorld(true);
    const pa = d.geometry.attributes.position;
    const xy = []; for (let i = 0; i < pa.count; i++) xy.push([pa.getX(i), pa.getY(i)]);
    d.conformTo(target, { dir: [0, 0, -s], offset: 0.0009, maxDist: 0.45 });
    // vertices that missed the surface (decal overhanging an edge) snap to their nearest projected neighbour
    const hit = []; for (let i = 0; i < pa.count; i++) if (Math.abs(pa.getZ(i)) > 1e-6) hit.push(i);
    if (hit.length && hit.length < pa.count) {
      for (let i = 0; i < pa.count; i++) {
        if (Math.abs(pa.getZ(i)) > 1e-6) continue;
        let best = hit[0], bd = Infinity;
        for (const j of hit) { const dd = (xy[i][0] - xy[j][0]) ** 2 + (xy[i][1] - xy[j][1]) ** 2; if (dd < bd) { bd = dd; best = j; } }
        pa.setXYZ(i, pa.getX(best), pa.getY(best), pa.getZ(best));
      }
      pa.needsUpdate = true; d.geometry.computeVertexNormals();
    }
    model.root.remove(holder);
    return d;
  };

  // ═══ FUEL TANK ════════════════════════════════════════════════════════════
  // Side outline traced from the calibrated 2024 press photo on a 10 mm grid (estimate, ±4 mm): flat filler deck at
  // y 1.094, a straight raked nose, a crisp lower-front corner where the shroud moulding runs, a level lower edge and a
  // rear edge that follows the seat. Widths are estimates from the brochure three-quarter view. The underside is
  // hollowed over the frame spine and the head.
  const tankOut = [[0.628, 0.855], [0.66, 0.832], [0.695, 0.806], [0.75, 0.801], [0.82, 0.796], [0.88, 0.786], [0.925, 0.78], [0.942, 0.795], [0.958, 0.825], [0.98, 0.862], [0.982, 0.905], [0.984, 0.95], [0.967, 0.985], [0.945, 1.03], [0.927, 1.066], [0.912, 1.086], [0.893, 1.094], [0.855, 1.0945], [0.815, 1.094], [0.797, 1.088], [0.775, 1.047], [0.74, 0.992], [0.7, 0.937], [0.66, 0.888]];
  const tankW = (x, y) => (0.152 - 0.05 * sstep(0.9, 1.1, y)) * lerp(0.72, 1, sstep(0.62, 0.8, x)) - 0.006 * sstep(0.93, 0.985, x);
  const tank = outlineBody({
    outline: tankOut, halfW: tankW, center: [0.83, 0.93], material: tankMat, name: 'tankShell',
    round: (x, y) => 0.013 + 0.024 * sstep(0.93, 1.06, y) * sstep(0.74, 0.8, x),
    hollow: (q) => {
      const k = sstep(0.122, 0.104, Math.abs(q.z));
      if (q.y < 0.93) q.y = lerp(q.y, Math.max(q.y, Math.min(0.93, 0.835 + (q.x - 0.63) * 1.3)), k);
      if (q.x > 0.9) q.x = lerp(q.x, 0.9, k * sstep(1.04, 1.0, q.y));
      return q;
    },
  });
  const tankG = G('fuelTank', tank);
  for (const s of [-1, 1]) stick(tankG, tank, tankDecal(scheme, s > 0), TANK_DECAL.x, TANK_DECAL.y, TANK_DECAL.w, TANK_DECAL.h, s, [36, 24]);
  part('fuel_tank', `Fuel tank (${K.specs.chassis.fuel_l} L)`, 'fuel', tankG, { ex: [-0.15, 0.6, 0], d: 0, mat: 'Blow-moulded HDPE plastic', kg: 2.6, desc: 'Narrow plastic dual-sport tank straddling the frame backbone; includes the reserve.', spec: `${K.specs.chassis.fuel_l} L incl. 2.3 L reserve` });
  // filler cap: flat black screw cap with a breather hose looping down behind the steering head
  const fc = G('fuelCap',
    lathe([[0, 0], [0.04, 0], [0.041, 0.004], [0.04, 0.012], [0.036, 0.015], [0, 0.015]], { material: M.blackPlastic, segments: 40 }),
    at(roundedBox(0.05, 0.009, 0.012, 0.003, { material: M.blackPlastic }), 0, 0.018, 0));
  const ribs = new GeoBuilder();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ribs.add(new THREE.BoxGeometry(0.004, 0.009, 0.0025), new THREE.Matrix4().makeRotationY(-a).premultiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.0405, 0.007, Math.sin(a) * 0.0405))); }
  fc.add(mesh(ribs.build(), M.blackPlastic));
  fc.add(tube([[0.0, 0.017, 0.0], [0.0, 0.035, 0.0], [0.03, 0.045, 0.005], [0.085, 0.02, 0.02], [0.13, -0.06, 0.03]], 0.0035, { material: M.rubber }));
  fc.position.set(0.853, 1.0935, 0);
  part('fuel_cap', 'Fuel filler cap & breather', 'fuel', merged(fc), { ex: [-0.15, 0.78, 0], d: 0.05, mat: 'Plastic, vented, rubber breather hose', kg: 0.1, desc: 'Screw-on filler cap; its breather hose runs down past the steering head.', spec: '' });
  const pc = mirrorZ(fuelTap());
  pc.position.set(0.715, 0.8, -0.108);
  part('petcock', 'Fuel petcock (ON/OFF/RES)', 'fuel', merged(pc), { ex: [-0.15, 0.45, -0.25], d: 0.08, mat: 'Aluminium body, brass outlet', kg: 0.12, desc: 'Manual fuel tap on the left underside of the tank with reserve position.', spec: 'ON / OFF / RES' });

  // ═══ SHROUDS ══════════════════════════════════════════════════════════════
  // Outline traced from the calibrated 2024 press photo on a 10 mm grid (estimate, ±4 mm): the shroud continues the tank
  // line forward to a rounded corner at the fork gaiter, its front edge runs straight back down to a point at y 0.59,
  // and the edge against the tank carries the black moulding. It laps the tank flank by a few millimetres and stays
  // more than 0.15 m from the centre line so the gaiters and the lower clamp clear it at the 38° lock.
  const mould = [[0.876, 0.782], [0.922, 0.777], [0.938, 0.788], [0.957, 0.822], [0.978, 0.86], [0.98, 0.905], [0.985, 0.953]];
  const shroudOutline = [[0.985, 0.955], [1.05, 0.925], [1.1, 0.898], [1.136, 0.873], [1.151, 0.846], [1.147, 0.806], [1.12, 0.754], [1.075, 0.685], [1.032, 0.615], [1.0, 0.591], [0.966, 0.597], [0.932, 0.63], [0.907, 0.662], [0.901, 0.73], [0.883, 0.756], ...mould.slice(0, -1)];
  const shroudZ = (x, y) => 0.15 + 0.01 * Math.sin(clamp((y - 0.59) / 0.37, 0, 1) * Math.PI) + 0.011 * sstep(0.95, 1.1, x) - 0.005 * sstep(0.68, 0.6, y)
    + 0.005 * sstep(0.0, 0.035, x - (0.985 + 0.28 * (y - 0.6))); // soft vertical crease seen in every Honda side photo
  for (const s of [-1, 1]) {
    let sh = outlinePanel({ outline: shroudOutline, zFn: shroudZ, center: [1.01, 0.745], material: shroudMat, name: 'shroud', roll: 0.006, flange: 0.011 });
    if (s < 0) sh = mirrorZ(sh);
    const shG = G('shroud', sh);
    shG.add(tube([...mould.map(([x, y]) => [x, y, s * (Math.max(shroudZ(x, y), tankW(x, y)) + 0.0012)]), [0.992, 0.962, s * (shroudZ(0.99, 0.955) - 0.006)]], 0.0042, { material: M.rubber }));
    // mounting bolt low at the rear corner, as in the photo
    const sb = lathe([[0, 0], [0.0085, 0], [0.0085, 0.0025], [0.0065, 0.005], [0, 0.0055]], { axis: 'z', material: M.blackSteel, segments: 16 });
    sb.position.set(0.893, 0.765, s * (shroudZ(0.893, 0.765) - 0.001));
    if (s < 0) sb.rotation.y = Math.PI;
    shG.add(sb);
    part(`shroud_${sideName(s)}`, `Tank shroud — ${sideName(s)}`, 'bodywork', shG, { ex: [0.05, 0.42, s * 0.42], d: 0, mat: 'Injection-moulded polypropylene, rubber edge moulding', kg: 0.45, desc: 'Shroud continuing the tank line past the cylinder head (the air-cooled XR650L has no radiator behind it), with the black moulding where it meets the tank.', spec: '' });
  }

  // ═══ SIDE PANELS ══════════════════════════════════════════════════════════
  // Banana-shaped covers traced from the calibrated 2024 press photo on a 10 mm grid (estimate, ±4 mm): the upper edge
  // follows the bottom of the seat, a tongue runs up to the rear corner of the tank, and the rounded tail leaves the big
  // black silencer exposed behind and below.
  const spOutline = [[0.045, 0.89], [0.1, 0.886], [0.2, 0.869], [0.3, 0.846], [0.4, 0.823], [0.48, 0.809], [0.55, 0.812], [0.59, 0.828], [0.625, 0.856], [0.66, 0.829], [0.69, 0.803], [0.62, 0.781], [0.55, 0.757], [0.45, 0.722], [0.39, 0.7], [0.33, 0.668], [0.29, 0.654], [0.25, 0.65], [0.2, 0.659], [0.12, 0.691], [0.06, 0.724], [0.03, 0.748], [0.014, 0.778], [0.012, 0.808], [0.023, 0.85]];
  const spSpine = [[0.1, 0.8], [0.3, 0.755], [0.45, 0.765], [0.55, 0.785], [0.635, 0.824]];
  const spCenter = ([x]) => { const u = clamp(x, 0.1, 0.635); const i = Math.max(1, spSpine.findIndex((q) => q[0] >= u)); const a = spSpine[i - 1], b = spSpine[i]; return [u, lerp(a[1], b[1], (u - a[0]) / (b[0] - a[0]))]; };
  const crease = (x) => 0.836 - 0.075 * clamp(x / 0.62, 0, 1);
  const spZ = (x, y) => {
    const u = (y - crease(x)) / 0.012;
    const soft = 0.012 * Math.log1p(Math.exp(clamp(u, -30, 30))); // smooth "max(0, y - crease)"
    // lower-rear band swells outward over the silencer (its top edge runs ≈ y 0.85 − 0.33·x), so the panel edge laps
    // over the black can as in the press photo instead of disappearing behind it
    const yTop = 0.85 - 0.33 * x;
    const swell = 0.016 * sstep(yTop + 0.035, yTop - 0.01, y) * sstep(0.46, 0.33, x);
    return 0.168 - 0.42 * soft - 0.044 * sstep(0.42, 0.66, x) + 0.006 * Math.sin(clamp((x + 0.01) / 0.68, 0, 1) * Math.PI) - 0.012 * sstep(0.72, 0.66, y) + swell;
  };
  for (const s of [-1, 1]) {
    let sp = outlinePanel({ outline: spOutline, zFn: spZ, center: spCenter, material: panelMat, name: 'sidePanel', roll: 0.0065, flange: 0.012 });
    if (s < 0) sp = mirrorZ(sp);
    const spG = G('sidePanel', sp);
    stick(spG, sp, sidePanelDecal(scheme, s > 0), SIDE_DECAL.x, SIDE_DECAL.y, SIDE_DECAL.w, SIDE_DECAL.h, s, [24, 8]);
    // black edge strip where the tongue meets the tank
    spG.add(tube([[0.622, 0.857], [0.642, 0.8445], [0.66, 0.8305], [0.692, 0.802]].map(([x, y]) => [x, y, s * (spZ(x, y) - 0.001)]), 0.003, { material: M.rubber }));
    // panel screw (one quick-release screw low in the middle, as in the photo)
    const scr = lathe([[0, 0], [0.008, 0], [0.008, 0.002], [0.006, 0.004], [0, 0.0045]], { axis: 'z', material: M.blackSteel, segments: 16 });
    scr.position.set(0.32, 0.72, s * (spZ(0.32, 0.72) - 0.001));
    if (s < 0) scr.rotation.y = Math.PI;
    spG.add(scr);
    part(`side_panel_${sideName(s)}`, `Side panel — ${sideName(s)}`, 'bodywork', spG, { ex: [-0.1, 0.25, s * 0.45], d: 0, mat: 'Injection-moulded polypropylene', kg: 0.55, desc: `${s < 0 ? 'Left' : 'Right'} side cover; ${s < 0 ? 'hides the tool kit and the electrical components' : 'covers the airbox and the front of the silencer'}.`, spec: '' });
  }

  // ═══ SEAT ═════════════════════════════════════════════════════════════════
  // Profile traced from the calibrated 2024 press photo (estimate, ±4 mm): 1.01 at the tail, the sourced 0.94–0.95 low
  // point at x ≈ 0.53, then one long curve up the back of the tank to a nose at (0.785, 1.075). [x, top, bottom, width]
  const seatSecs = [
    [0.075, 0.99, 0.925, 0.18], [0.105, 1.012, 0.906, 0.215], [0.16, 1.011, 0.892, 0.235], [0.26, 0.99, 0.87, 0.252], [0.36, 0.97, 0.846, 0.262],
    [0.45, 0.956, 0.822, 0.262], [0.53, 0.95, 0.807, 0.245], [0.59, 0.956, 0.82, 0.222], [0.64, 0.979, 0.858, 0.195], [0.69, 1.015, 0.915, 0.165], [0.735, 1.05, 0.98, 0.135], [0.77, 1.071, 1.034, 0.1],
  ];
  const seatY = 0.92; // sections stay vertical: centres on a level line, heights as offsets
  const seatLoft = (secs, grow = 0) => loft(secs.map(([x, t, b, w]) => ({ pos: [x, seatY, 0], dy: (t + b) / 2 - seatY, w: w + 2 * grow, top: (t - b) / 2 + grow, bottom: (t - b) / 2 + grow, nTop: 3, nBottom: 6 })), { material: seatMat, capLength: [0.02, 0.014], samples: 60, ring: 56 });
  const seat = seatLoft(seatSecs);
  seat.name = 'seatCover';
  const seatPan = loft([{ pos: [0.7, 0.936, 0], w: 0.1, h: 0.01, n: 5 }, { pos: [0.59, 0.826, 0], w: 0.18, h: 0.012, n: 5 }, { pos: [0.5, 0.815, 0], w: 0.22, h: 0.012, n: 5 }, { pos: [0.2, 0.885, 0], w: 0.215, h: 0.012, n: 5 }, { pos: [0.09, 0.918, 0], w: 0.16, h: 0.01, n: 5 }], { material: M.blackPlastic, caps: 'flat', samples: 24, ring: 28 });
  // retaining strap across the seat
  const strap = loft([0.293, 0.306, 0.319].map((x) => { const f = (x - 0.26) / 0.1; const t = lerp(0.99, 0.97, f), b = lerp(0.87, 0.846, f), w = lerp(0.252, 0.262, f); return { pos: [x, seatY, 0], dy: (t + b) / 2 - seatY, w: w + 0.006, top: (t - b) / 2 + 0.003, bottom: (t - b) / 2 + 0.003, nTop: 3, nBottom: 6 }; }), { material: plastic('#0c0c0c', { roughness: 0.4 }), caps: 'flat', samples: 4, ring: 56 });
  const seatG = G('seat', seat, seatPan, strap);
  for (const s of [-1, 1]) stick(seatG, seat, seatDecal(), 0.188, 0.943, 0.185, 0.042, s, [32, 6], -0.2);
  part('seat', 'Seat', 'bodywork', seatG, { ex: [-0.3, 0.55, 0], d: 0, mat: 'Urethane foam, vinyl cover, plastic base', kg: 2.4, desc: 'Long, flat dual-sport seat with the HONDA-lettered cover and a passenger strap — the 940 mm seat height is the XR650L’s trademark.', spec: `${K.specs.chassis.seat_height_mm} mm seat height` });

  // ═══ REAR FENDER, TAIL & TOOL BAG ═════════════════════════════════════════
  // crown line and skirts traced from the calibrated 2024 press photo (estimate): 1.0 m high under the tool bag, then a
  // straight fall to a tip at (−0.345, 0.88), with ≈ 6 cm deep skirts that run out towards the tip
  const rf = ribbedFender({ top: [[0.32, 0.9], [0.16, 0.945], [0.04, 0.984], [-0.06, 1.004], [-0.13, 0.997], [-0.19, 0.971], [-0.25, 0.937], [-0.305, 0.907], [-0.346, 0.883]], width: [0.15, 0.19, 0.206, 0.208, 0.204, 0.194, 0.18, 0.162, 0.13], skirt: [0.03, 0.05, 0.056, 0.064, 0.07, 0.062, 0.044, 0.024, 0.008], material: fenderRMat, name: 'rearFender' });
  part('rear_fender', 'Rear fender', 'bodywork', rf, { ex: [-0.48, 0.32, 0], d: 0, mat: 'Polypropylene', kg: 0.9, desc: 'Rear fender with its raised centre rib, bolted to the subframe; carries the tail-light stay and the tool bag.', spec: '' });
  // one-piece black moulding from the tool bag back to the light (fiche F26/12): a flat tongue that deepens into a
  // keel standing on the fender and ends in the rectangular light socket
  const stayY = 1.02;
  const stay = loft([[-0.055, 1.017, 1.006, 0.036], [-0.12, 1.022, 1.0, 0.05], [-0.17, 1.037, 0.984, 0.074], [-0.215, 1.052, 0.962, 0.1], [-0.24, 1.06, 0.982, 0.11], [-0.275, 1.064, 1.002, 0.114], [-0.325, 1.065, 1.003, 0.118]].map(([x, t, b, w]) => ({ pos: [x, stayY, 0], dy: (t + b) / 2 - stayY, w, top: (t - b) / 2, bottom: (t - b) / 2, nTop: 5, nBottom: 5 })), { material: blackPP, caps: 'flat', samples: 30, ring: 36 });
  part('tail_stay', 'Tail-light stay', 'bodywork', G('tailStay', stay), { ex: [-0.55, 0.45, 0], d: 0.04, mat: 'Black moulded rubber / plastic', kg: 0.6, desc: 'Black moulding on top of the fender that carries the tail light.', spec: '' });
  // tool bag strapped on the fender behind the seat: soft pouch with a domed lid and a flap seam
  const bagMat = plastic('#1a1a1b', { roughness: 0.92 });
  const bagLoft = (secs, m, cap) => loft(secs.map(([x, t, b, w]) => ({ pos: [x, 1.01, 0], dy: (t + b) / 2 - 1.01, w, top: (t - b) / 2, bottom: (t - b) / 2, n: 3.4 })), { material: m, capLength: cap, samples: 18, ring: 32 });
  // slouched pouch with one large flap: high at the back, dipped in the middle (traced from the 2024 photo, estimate)
  const bagG = G('toolBag',
    bagLoft([[-0.046, 1.03, 0.978, 0.18], [-0.022, 1.034, 0.965, 0.214], [0.03, 1.024, 0.958, 0.218], [0.074, 1.018, 0.964, 0.196]], bagMat, [0.012, 0.01]),
    bagLoft([[-0.05, 1.057, 1.01, 0.19], [-0.028, 1.058, 1.002, 0.224], [0.02, 1.046, 0.996, 0.23], [0.062, 1.043, 0.995, 0.222], [0.086, 1.043, 1.004, 0.194]], bagMat, [0.008, 0.01]));
  part('tool_bag', 'Tool bag', 'bodywork', merged(bagG), { ex: [-0.35, 0.65, 0], d: 0.04, mat: 'Vinyl pouch, rubber straps', kg: 0.6, desc: 'Owner’s tool kit in a vinyl pouch strapped to the rear fender behind the seat.', spec: '' });

  // number-plate bracket (fiche F26/11): black pressing hanging from the light, braced to the fender, reflector at its foot
  const npb = G('plateBracket');
  const strip = [[-0.322, 1.006], [-0.345, 0.965], [-0.366, 0.915], [-0.374, 0.865], [-0.386, 0.832], [-0.386, 0.802]];
  npb.add(plate(filletPolygon([...strip, ...strip.slice().reverse().map(([x, y]) => [x + 0.006, y + 0.001])], 0.001, 2), 0.1, { material: blackPP, bevel: 0.0008 }));
  for (const s of [-1, 1]) npb.add(at(plate(filletPolygon([[-0.31, 1.006], [-0.34, 1.002], [-0.37, 0.9], [-0.388, 0.834], [-0.388, 0.802], [-0.37, 0.8], [-0.35, 0.87], [-0.325, 0.93]], 0.006, 3), 0.004, { material: blackPP, bevel: 0.001 }), 0, 0, s * 0.048));
  npb.add(plate(filletPolygon([[-0.328, 0.985], [-0.342, 0.945], [-0.262, 0.915], [-0.255, 0.925]], 0.004, 3), 0.05, { material: blackPP, bevel: 0.001 }));
  npb.add(at(roundedBox(0.009, 0.028, 0.072, 0.003, { material: M.lensRed }), -0.392, 0.816, 0));
  const np = numberPlate({ w: 0.178, h: 0.102, text: 'XR 650L', material: M.blackPlastic });
  np.position.set(-0.375, 0.892, 0); np.rotation.z = -0.24;
  npb.add(np);
  part('licence_plate', 'Licence plate & bracket', 'bodywork', merged(npb), { ex: [-0.68, 0.1, 0], d: 0.05, mat: 'Plastic bracket, aluminium plate', kg: 0.35, desc: 'Plate bracket hanging from the tail light, with the red reflector at its lower end.', spec: '' });

  // ═══ FRONT FENDER (high-mount, on the lower triple clamp) ═════════════════
  // crown line and skirts traced from the calibrated 2024 / 2019 press photos (estimate, ±4 mm): highest at x ≈ 1.38,
  // tip at (1.70, 0.78), skirts 6–7 cm deep over the wheel
  const ffr = ribbedFender({
    top: [[1.04, 0.884], [1.11, 0.908], [1.18, 0.921], [1.26, 0.939], [1.34, 0.95], [1.42, 0.951], [1.5, 0.934], [1.58, 0.893], [1.645, 0.838], [1.7, 0.78]],
    width: [0.1, 0.13, 0.156, 0.17, 0.172, 0.168, 0.158, 0.144, 0.13, 0.1], skirt: [0.02, 0.04, 0.064, 0.07, 0.068, 0.062, 0.056, 0.048, 0.034, 0.012],
    map: (q) => K.toSteer(q), material: fenderFMat, name: 'frontFender', samples: 52,
  });
  const ffG = G('frontFender', ffr);
  // fender bolts under the clamp
  for (const [dx, dz] of [[-0.025, -0.035], [-0.025, 0.035], [0.035, -0.035], [0.035, 0.035]]) {
    const b = lathe([[0, 0], [0.007, 0], [0.007, 0.004], [0.005, 0.006], [0, 0.006]], { material: M.blackSteel, segments: 12 });
    const p = K.toSteer(V(1.11 + dx, 0.907 + dx * 0.25, 0));
    b.position.set(p.x, p.y + 0.003, dz);
    ffG.add(b);
  }
  part('front_fender', 'Front fender (high-mount)', 'bodywork', merged(ffG), { parent: steer, ex: [0.48, 0.18, 0], d: 0, mat: 'Polypropylene', kg: 0.6, desc: 'Ribbed motocross-style high fender bolted under the lower triple clamp — mud cannot pack between it and the tyre.', spec: '4 bolts' });

  // ═══ HEADLIGHT COWL / NUMBER BOARD ════════════════════════════════════════
  // Visor section traced from the calibrated 2019 / 2014 press photos (estimate, ±5 mm) in bike metres with the bars
  // straight: a shield that leans back to a rounded top at (1.09, 1.256), a vertical nose at x ≈ 1.225 holding the
  // lens, an undercut and a narrower chin above the fender. Widths and the two chin slots follow the 2024 brochure.
  // [front x, y, rear edge x, y, half width]
  const visor = [
    [1.2, 0.957, 1.156, 0.962, 0.06], [1.187, 0.985, 1.13, 0.99, 0.069], [1.186, 1.012, 1.112, 1.02, 0.078], [1.196, 1.024, 1.1, 1.044, 0.092], [1.219, 1.032, 1.097, 1.064, 0.106],
    [1.2235, 1.046, 1.106, 1.078, 0.112], [1.2245, 1.072, 1.142, 1.09, 0.115], [1.2245, 1.1, 1.153, 1.105, 0.116], [1.224, 1.126, 1.154, 1.13, 0.116], [1.2215, 1.146, 1.15, 1.152, 0.115],
    [1.21, 1.158, 1.141, 1.166, 0.114], [1.188, 1.172, 1.128, 1.182, 0.112], [1.16, 1.194, 1.112, 1.202, 0.109], [1.13, 1.225, 1.092, 1.224, 0.102], [1.108, 1.247, 1.077, 1.24, 0.09], [1.09, 1.256, 1.069, 1.246, 0.072],
  ];
  const lensHalf = 0.079, r0 = 5, r1 = 9; // window = rows r0…r1 (y 1.046–1.146) × ±lensHalf
  const cowlRow = ([fx, fy, rx, ry, hw], inset = 0) => {
    const w = hw - inset, x1 = fx - inset, rc = Math.min(0.03, w * 0.32), pts = [];
    const push = (k, z) => pts.push(V(lerp(rx, x1, k), lerp(ry, fy, k), z)); // k = 0 rear edge … 1 front face
    const len = Math.max(0.01, x1 - rx), kc = 1 - rc / len;
    for (let i = 0; i < 4; i++) push(kc * i / 4, -(w - 0.004 * (1 - i / 4)));
    for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; push(kc + (1 - kc) * Math.sin(a) - 0.006 / len, -(w - rc) - rc * Math.cos(a)); }
    const inner = Math.min(lensHalf, w - rc - 0.002);
    for (const f of [1, 0.75, 0.5, 0.25, 0]) push(1 - 0.006 * f * f / len, -inner * f);
    return [...pts, ...pts.slice(0, -1).reverse().map((q) => V(q.x, q.y, -q.z))];
  };
  const oRows = visor.map((r) => cowlRow(r)), iRows = visor.map((r) => cowlRow(r, 0.003));
  const nO = oRows[0].length, mid = (nO - 1) / 2;
  const cowlRows = oRows.map((r, i) => [...r, ...iRows[i].slice().reverse()].map((q) => K.toSteer(q)));
  const cgb = new GeoBuilder().grid(cowlRows, { closedV: true });
  const capRing = (row, src, inn, n) => cgb.cap(row, [...src.map((q) => [q.z, q.x]), ...inn.slice().reverse().map((q) => [q.z, q.x])], n);
  capRing(cowlRows[0], oRows[0], iRows[0], K.toSteer(V(0, -1, 0)).sub(K.toSteer(V())).normalize());
  capRing(cowlRows[visor.length - 1], oRows[visor.length - 1], iRows[visor.length - 1], K.toSteer(V(0, 1, 0)).sub(K.toSteer(V())).normalize());
  const cowlGeo = cgb.build();
  { // open the lens window: drop the quads of both skins between rows r0…r1 and columns mid ± 4
    const nv = cowlRows[0].length, ix = cowlGeo.index.array, keep = [];
    for (let t = 0; t < ix.length; t += 3) {
      const v = [ix[t], ix[t + 1], ix[t + 2]];
      const inside = v.every((q) => { if (q >= nv * visor.length) return false; const r = Math.floor(q / nv), c = q % nv, cc = c < nO ? c : 2 * nO - 1 - c; return r >= r0 && r <= r1 && Math.abs(cc - mid) <= 4; });
      if (!inside) keep.push(...v);
    }
    cowlGeo.setIndex(keep);
  }
  const cowlG = G('cowl', mesh(cowlGeo, cowlMat, 'cowl'));
  const local = (obj, x, y, z = 0, tilt = 0) => { obj.position.copy(K.toSteer(V(x, y, z))); obj.rotation.z = tilt - K.rake; return obj; };
  // black lamp bucket and the bracket arms to the fork tubes, seen from the side behind the visor
  cowlG.add(local(roundedBox(0.075, 0.125, 0.17, 0.014, { material: blackPP }), 1.122, 1.115, 0, 0.12));
  for (const s of [-1, 1]) cowlG.add(local(roundedBox(0.07, 0.03, 0.012, 0.004, { material: blackPP }), 1.062, 1.108, s * 0.082, 0.1));
  for (const y of [0.988, 1.004]) cowlG.add(tube([-1, -0.5, 0, 0.5, 1].map((f) => K.toSteer(V(1.1855 - 0.003 * f * f + (y - 0.988) * 0.02, y, f * 0.044)).toArray()), 0.0026, { material: blackPP }));
  if (scheme.kind !== 'red') { // small black HONDA on the slope above the lens
    const t = blockLetters('HONDA', 0.012, blackPP, { depth: 0.0008 });
    t.rotation.set(0, Math.PI / 2, 0);
    cowlG.add(local(G('cowlName', t), 1.1765, 1.1845, 0, 0.93));
  }
  part('headlight_cowl', 'Headlight cowl / front visor', 'bodywork', cowlG, { parent: steer, ex: [0.6, 0.5, 0], d: 0, mat: 'Polypropylene', kg: 0.45, desc: 'Visor and headlight surround on a bracket at the fork tubes; turns with the bars.', spec: '' });
  const hl = headlight({ shape: 'rect', w: 0.158, h: 0.1, depth: 0.06, shellMaterial: M.blackPlastic, bezelMaterial: M.blackPlastic });
  local(hl, 1.217, 1.096);
  part('headlight', 'Headlight (rectangular H4)', 'electrical', hl, { parent: steer, ex: [0.78, 0.42, 0], d: 0.05, mat: 'Glass lens, steel reflector', kg: 0.6, desc: 'Rectangular 60/55 W H4 halogen headlight in the cowl.', spec: K.specs.electrical.headlight });
  K.headlightW = V(1.2215, 1.096, 0);
  // amber side reflectors on short stays at the lower fork clamp
  for (const s of [-1, 1]) {
    const rg = G('reflector', at(lathe([[0, 0], [0.029, 0], [0.029, 0.006], [0, 0.006]], { axis: 'z', material: M.blackPlastic, segments: 32 }), 0, 0, 0), lathe([[0, 0.0055], [0.027, 0.0055], [0.026, 0.0085], [0.012, 0.0105], [0, 0.011]], { axis: 'z', material: M.lensAmber, segments: 32 }));
    if (s < 0) rg.rotation.y = Math.PI;
    rg.position.copy(K.toSteer(V(1.18, 0.922, s * 0.128)));
    const a = K.toSteer(V(1.118, 0.93, 0)), b = K.toSteer(V(1.18, 0.922, 0));
    const sty = plate(roundedHull([[a.x, a.y, 0.01], [b.x, b.y, 0.012]], null, 8), 0.004, { material: M.blackSteel });
    sty.position.z = s * 0.1255;
    part(`reflector_front_${sideName(s)}`, `Front side reflector — ${sideName(s)}`, 'electrical', merged(G('reflectorAll', rg, sty)), { parent: steer, ex: [0.5, 0.05, s * 0.4], d: 0.1, mat: 'Amber acrylic, steel stay', kg: 0.05, desc: 'Round amber reflex reflector on a stay beside the lower fork clamp (US equipment).', spec: '' });
  }

  // ═══ ENGINE GUARD (skid pipe) ═════════════════════════════════════════════
  // OEM: separate tubular skid pipe (50360-MY6-670). Press photos: it leaves the cradle rail below the engine, climbs
  // outside the case front and crosses ahead of the downtube at y ≈ 0.43 (traced, estimate).
  const skG = G('skidPipe');
  const skHalf = (s) => [[0.69, 0.336, s * 0.074], [0.745, 0.34, s * 0.084], [0.8, 0.388, s * 0.09], [0.9, 0.416, s * 0.088], [0.95, 0.434, s * 0.066]];
  skG.add(bentTube([...skHalf(-1), ...skHalf(1).reverse()], 0.0105, { bendRadius: 0.03, material: K.frameMat }));
  skG.add(at(lathe([[0, -0.076], [0.008, -0.076], [0.008, 0.076], [0, 0.076]], { axis: 'z', material: K.frameMat, segments: 12 }), 0.7, 0.334, 0));
  part('skid_plate', 'Engine guard (skid pipe)', 'bodywork', merged(skG), { ex: [0.05, -0.28, 0], d: 0.05, mat: 'Steel tube, silver', kg: 1.0, desc: 'Tubular guard under the crankcase that loops up in front of the engine — the XR650L’s stock “skid pipe”.', spec: 'Ø21 mm tube (estimate)' });

  // chain guard on the swingarm
  const sw = model.rig.swingarm;
  const ang = K.armAng;
  const cgPts = [];
  for (let i = 0; i <= 4; i++) { const t = lerp(0.08, 0.42, i / 4); cgPts.push([-t * Math.cos(ang), -t * Math.sin(ang) + 0.055, K.chainZ - 0.006]); }
  const cgd = shell(cgPts, { width: 0.05, crown: 0.012, lip: 0.014, thickness: 0.003, up: [0, 1, -0.4], material: M.blackPlastic, samples: 16 });
  part('chain_guard', 'Chain guard', 'bodywork', cgd, { parent: sw, ex: [-0.25, 0.08, -0.45], d: 0.05, mat: 'Polypropylene', kg: 0.15, desc: 'Black guard over the top chain run on the swingarm.', spec: '' });

  // accessories in the reference photo (red scheme): rear rack + tail bag, handguards
  if (scheme.accessories) {
    const rk = rackGroup();
    part('rear_rack', 'Rear luggage rack (accessory)', 'bodywork', merged(rk), { ex: [-0.55, 0.55, 0], d: 0, mat: 'Aluminium tube', kg: 1.2, desc: 'Aftermarket rack on the subframe as on the reference bike.', spec: '' });
    const bagMat = plastic('#b0141e', { roughness: 0.85 });
    const tb = G('tailBag', at(roundedBox(0.34, 0.15, 0.32, 0.04, { material: bagMat }), -0.15, 1.14, 0), at(roundedBox(0.3, 0.02, 0.3, 0.008, { material: M.blackPlastic }), -0.15, 1.22, 0));
    for (const s of [-1, 1]) tb.add(at(roundedBox(0.2, 0.012, 0.03, 0.004, { material: M.blackPlastic }), -0.15, 1.09, s * 0.16));
    part('tail_bag', 'Tail bag (accessory)', 'bodywork', merged(tb), { ex: [-0.7, 0.85, 0], d: 0, mat: 'Coated nylon', kg: 1.5, desc: 'Red soft luggage strapped to the rack, as in reference photo 1.', spec: '' });
  }
}

// ═══ FUEL / INTAKE / EXHAUST / LUBRICATION ══════════════════════════════════
export function buildFuelExhaust(K) {
  const { part, model, scheme } = K;
  // carburettor positioned on the intake port via the insulator
  const ip = K.intakePort;
  const flow = ip.dir.clone().negate(); // toward the engine
  const carbRot = Math.atan2(flow.y, flow.x);
  const carb = carburetor({ type: 'cv', bore: 0.0425 });
  // the primitive's two short bowl vent stubs would end in open air behind the frame upright
  carb.getObjectByName('ventHoses').removeFromParent();
  const outL = carb.userData.outlet.pos.clone(), inL = carb.userData.inlet.pos.clone();
  const target = ip.pos.clone().addScaledVector(ip.dir, 0.042);
  const rot = (v) => v.clone().applyAxisAngle(V(0, 0, 1), carbRot);
  carb.position.copy(target.clone().sub(rot(outL)));
  carb.rotation.z = carbRot;
  const carbIn = carb.position.clone().add(rot(inL));
  const pul = carb.getObjectByName('throttlePulley');
  part('carburettor', 'Carburettor — Keihin 42.5 mm CV', 'fuel', carb, { ex: [-0.15, 0.25, 0.4], d: 0.3, mat: 'Die-cast aluminium, brass jets', kg: 1.6, desc: 'Constant-velocity carburettor: the throttle opens a butterfly, the vacuum-operated diaphragm slide follows — smooth, forgiving fuelling.', spec: K.specs.engine.carb });
  K.carbPulley = pul;
  const ib = intakeBoot(ip.pos, target, { r: 0.027, rEnd: 0.026, ribs: 1 });
  part('intake_insulator', 'Intake insulator (carb boot)', 'fuel', merged(ib), { ex: [-0.08, 0.2, 0.32], d: 0.3, mat: 'Heat-resistant rubber, band clamps', kg: 0.2, desc: 'Rubber manifold isolating the carburettor from head heat and vibration.', spec: '' });
  // airbox + filter + boot
  const abC = V(0.272, 0.812, 0.018);
  const ab = airbox({ w: 0.21, h: 0.14, d: 0.1, r: 0.03, outletDia: 0.064, snorkel: false, material: M.blackPlastic });
  ab.position.copy(abC);
  const abOut = ab.userData.outlet.pos.clone().add(abC);
  part('airbox', 'Airbox', 'fuel', merged(ab), { ex: [-0.2, 0.3, 0.0], d: 0.2, mat: 'Polypropylene', kg: 1.1, desc: 'Sealed airbox under the seat, breathing from behind the side panels.', spec: '' });
  const foam = G('filter', at(roundedBox(0.12, 0.105, 0.085, 0.02, { material: M.airFilterFoam }), 0.03, 0.0, 0), at(lathe([[0, -0.042], [0.024, -0.042], [0.024, 0.042], [0, 0.042]], { axis: 'z', material: M.blackPlastic, segments: 16 }), 0.03, 0, 0));
  foam.position.copy(abC);
  part('air_filter', 'Air filter (oiled foam)', 'fuel', merged(foam), { ex: [-0.2, 0.3, 0.32], d: 0.3, mat: 'Oiled polyurethane foam on a plastic cage', kg: 0.15, desc: 'Washable oiled-foam element.', spec: '' });
  const abb = intakeBoot(carbIn, abOut, { r: 0.032, rEnd: 0.035, via: [carbIn.clone().addScaledVector(ip.dir, 0.035)], ribs: 2 });
  part('airbox_boot', 'Airbox-to-carb boot', 'fuel', merged(abb), { ex: [-0.15, 0.25, 0.2], d: 0.3, mat: 'Rubber', kg: 0.2, desc: 'Flexible air duct from the airbox to the carb bell-mouth.', spec: '' });
  // fuel line petcock → carb
  const fl = tube([[0.729, 0.778, -0.108], [0.705, 0.752, -0.1], [0.665, 0.747, -0.075], [0.628, 0.755, -0.05], [0.61, 0.76, -0.024]], 0.0045, { material: plastic('#202020', { roughness: 0.5 }) });
  part('fuel_line', 'Fuel line', 'fuel', fl, { ex: [-0.15, 0.35, -0.3], d: 0.15, mat: 'Fuel-rated rubber hose', kg: 0.04, desc: 'Gravity feed from the petcock to the float bowl.', spec: '' });
  // throttle cables (bar → carb pulley, right side) and choke cable
  carb.updateMatrixWorld(true);
  const pw = pul.getWorldPosition(V()); // cables wrap onto the rim of the pulley
  const tc = G('throttleCables',
    cable([...K.throttleOutlets[0], [1.03, 1.165, 0.17], [1.075, 1.095, 0.1], [1.066, 1.02, 0.058], [1.0, 0.955, 0.058], [0.92, 0.93, 0.075], [0.79, 0.9, 0.085], [pw.x + 0.05, pw.y + 0.03, 0.044], [pw.x + 0.001, pw.y + 0.0185, 0.0385]], { adjuster: true }),
    cable([...K.throttleOutlets[1], [1.035, 1.155, 0.157], [1.082, 1.085, 0.09], [1.074, 1.01, 0.05], [1.0, 0.942, 0.05], [0.92, 0.918, 0.067], [0.79, 0.888, 0.075], [pw.x + 0.055, pw.y + 0.014, 0.05], [pw.x + 0.001, pw.y - 0.0185, 0.0385]], {}));
  part('throttle_cables', 'Throttle cables (pull & return)', 'fuel', merged(tc), { ex: [0.0, 0.5, 0.35], d: 0.15, mat: 'Steel inner, PTFE-lined outer', kg: 0.1, desc: 'Push-pull pair from the twist grip to the carb throttle pulley.', spec: '' });
  const ch = cable([...K.chokeOutlet, [1.03, 1.16, -0.155], [1.075, 1.09, -0.095], [1.066, 1.015, -0.056], [1.0, 0.95, -0.056], [0.92, 0.925, -0.072], [0.79, 0.89, -0.085], [carb.position.x - 0.01, carb.position.y + 0.0, -0.06]], {});
  part('choke_cable', 'Choke (enricher) cable', 'fuel', merged(ch), { ex: [0.0, 0.5, -0.35], d: 0.15, mat: 'Steel inner, plastic outer', kg: 0.04, desc: 'From the bar-mounted choke lever to the carb starter (enricher) valve.', spec: '' });

  // exhaust (OEM layout, 2024 press photo + OM drawing): both headers leave the front of the RFVC head, drop in front
  // of the barrel, turn back along the right side at the cylinder base under a black perforated guard, merge behind
  // the cylinder and run into the long silencer hidden behind the right side cover; only its black tail shows behind
  // the cover, ending at ≈ (−0.27, 0.835).
  const [pR, pL] = K.exhaustPorts[0].pos.z > 0 ? K.exhaustPorts : [K.exhaustPorts[1], K.exhaustPorts[0]];
  const col = V(0.672, 0.641, 0.13);
  // 2009-on bikes (press photos 2022/2024) have matt-black heat-painted headers and link pipe; the 1990s red bike
  // (1993 photo) still had bare stainless headers with heat tint.
  const blackPipes = scheme.kind !== 'red';
  const pipeMat = blackPipes ? powder('#1a1b1c', { roughness: 0.62 }) : null;
  const pipeOpt = blackPipes ? { tint: false, material: pipeMat } : { tint: true, tintLength: 0.32 };
  const hR = headerPipe([pR.pos, pR.pos.clone().addScaledVector(pR.dir, 0.04), V(0.93, 0.66, 0.066), V(0.985, 0.6, 0.112), V(0.91, 0.598, 0.15), V(0.8, 0.62, 0.153), V(0.73, 0.636, 0.147), col], 0.0185, { bendRadius: 0.035, ...pipeOpt });
  const hL = headerPipe([pL.pos, pL.pos.clone().addScaledVector(pL.dir, 0.04), V(0.915, 0.665, -0.03), V(0.917, 0.612, 0.03), V(0.982, 0.55, 0.105), V(0.91, 0.55, 0.152), V(0.8, 0.58, 0.156), V(0.73, 0.604, 0.15), col.clone().add(V(0.0, -0.008, 0.0))], 0.0185, { bendRadius: 0.035, ...pipeOpt });
  part('header_pipe_right', 'Header pipe — right port', 'exhaust', merged(hR), { ex: [0.3, 0.0, 0.28], d: 0.1, mat: blackPipes ? 'Steel, matt-black heat-resistant paint' : 'Stainless steel (heat-tinted)', kg: 0.7, desc: 'One of the two RFVC exhaust headers; it curves down the front of the barrel and back along the right side.', spec: '≈ 38 mm OD' });
  part('header_pipe_left', 'Header pipe — left port', 'exhaust', merged(hL), { ex: [0.36, -0.06, 0.22], d: 0.1, mat: blackPipes ? 'Steel, matt-black heat-resistant paint' : 'Stainless steel (heat-tinted)', kg: 0.75, desc: 'Left-port header crossing under the front of the engine to run back beside the right one.', spec: '≈ 38 mm OD' });
  const sil0 = V(0.445, 0.655, 0.145);
  const colm = loft([{ pos: [col.x + 0.035, col.y - 0.004, col.z], w: 0.04, top: 0.022, bottom: 0.034, n: 2 }, { pos: [col.x - 0.012, col.y, col.z - 0.004], w: 0.046, top: 0.028, bottom: 0.028, n: 2 }, { pos: [col.x - 0.038, col.y + 0.003, col.z - 0.016], w: 0.046, top: 0.024, bottom: 0.024, n: 2 }], { material: pipeMat ?? M.stainless, samples: 10, ring: 24, capLength: [0.012, 0.004] });
  // the link pipe passes inboard of the frame upright, as in the photos
  const midPts = [col.clone().add(V(-0.034, 0.003, -0.014)), V(0.585, 0.65, 0.077), V(0.525, 0.654, 0.092), sil0.clone()];
  const mid = bentTube(midPts, 0.022, { bendRadius: 0.05, material: pipeMat ?? M.stainless });
  part('exhaust_collector', 'Collector & mid-pipe', 'exhaust', merged(G('mid', mid, colm)), { ex: [0.15, 0.0, 0.42], d: 0.12, mat: 'Stainless steel', kg: 1.1, desc: '2-into-1 collector behind the cylinder and the short link pipe into the silencer.', spec: '' });
  // black perforated guard (traced from the 2024 press photo, estimate): x 0.60–0.86, ≈ 7 cm deep, falling to the
  // front, with two staggered rows of large holes, curved round the pipes on three stand-offs; the pipes show bare ahead
  {
    const L = 0.258, Hh = 0.068, holes = [];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) holes.push(circlePoints(0.0084 - 0.0014 * r, 16, -L / 2 + 0.026 + i * 0.0325 + r * 0.01, 0.015 - r * 0.031));
    const guardMat = powder('#1b1c1e', { roughness: 0.55 });
    const guard = mesh(plateGeometry(roundedRectPoints2(L, Hh, 0.02), 0.0016, { holes, bevel: 0.0005 }), guardMat, 'guard');
    const hg = G('heatGuard', guard);
    // folded long edges
    for (const e of [-1, 1]) hg.add(at(roundedBox(L - 0.036, 0.017, 0.0016, 0.0007, { material: guardMat }), 0, e * (Hh / 2 + 0.0045), -0.0062, -e * 0.95));
    for (const [x, y] of [[-0.112, -0.001], [0.0, -0.001], [0.115, -0.001]]) hg.add(at(lathe([[0, -0.012], [0.006, -0.012], [0.006, 0.004], [0.0045, 0.0055], [0, 0.0055]], { axis: 'z', material: M.blackSteel, segments: 12 }), x, y, 0.0008));
    hg.position.set(0.731, 0.614, 0.1815); hg.rotation.z = -0.17;
    part('exhaust_heat_shield', 'Exhaust heat guard (perforated)', 'exhaust', merged(hg), { ex: [0.12, 0.08, 0.56], d: 0.15, mat: 'Black-painted steel', kg: 0.3, desc: 'Perforated guard over both header pipes where they cross the right side of the engine — protects the rider’s right leg.', spec: '' });
  }
  // silencer, traced from the calibrated 2024 press photo (estimate, ±5 mm): a deep black body (16 cm tall at the axle)
  // mostly behind the side cover, stepping down to a slightly rising Ø72 mm tail pipe that ends at x ≈ −0.27
  const mufMat = powder('#1d1e20', { roughness: 0.48 });
  const sAx = V(-0.13, 0.828, 0.124), sFr = V(0.4, 0.672, 0.136), mufY = 0.77;
  const muf = loft([[sil0.x - 0.01, 0.68, 0.634, 0.046, sil0.z], [0.4, 0.7, 0.624, 0.07, 0.137], [0.33, 0.738, 0.63, 0.086, 0.131], [0.22, 0.79, 0.65, 0.094, 0.127], [0.11, 0.836, 0.687, 0.097, 0.125], [0.02, 0.866, 0.71, 0.097, 0.123], [-0.045, 0.866, 0.732, 0.094, 0.122], [-0.095, 0.857, 0.768, 0.082, 0.122], [-0.122, 0.853, 0.779, 0.074, 0.122]]
    .map(([x, t, b, w, z]) => ({ pos: [x, mufY, z], dy: (t + b) / 2 - mufY, w, top: (t - b) / 2, bottom: (t - b) / 2, n: x < -0.11 ? 2 : x > 0.42 ? 2 : 2.6 })), { material: mufMat, samples: 48, ring: 40, capLength: [0.004, 0.003], caps: 'round' });
  const tpL = 0.142, tpA = 0.13;
  const tp = lathe([[0.0, -0.012], [0.034, -0.012], [0.0365, 0.0], [0.036, 0.012], [0.0345, 0.016], [0.0345, tpL - 0.01], [0.0365, tpL - 0.008], [0.0365, tpL], [0.034, tpL + 0.002], [0.0, tpL + 0.002]], { axis: 'x', material: mufMat, segments: 36 });
  tp.rotation.y = Math.PI;
  const tpG = G('tailPipe', tp);
  const tp0 = V(-0.122, 0.816, 0.122), tpD = V(-Math.cos(tpA), Math.sin(tpA), 0);
  tpG.position.copy(tp0); tpG.rotation.z = -tpA;
  const capTip = tp0.clone().addScaledVector(tpD, tpL);
  const silG = G('silencer', muf, tpG);
  silG.add(at(roundedBox(0.09, 0.03, 0.03, 0.006, { material: M.blackSteel }), 0.045, 0.882, 0.1)); // hanger under the subframe rail
  K.exhaustOutletW = capTip.clone();
  // stock exhaust geometry for the configurator exhaust slot (xr650l/slots.js), bike-root space
  K.exhaustGeom = {
    ports: [pR, pL].map((p) => ({ pos: p.pos.clone(), dir: p.dir.clone() })),
    headerRight: (hR.userData.path || []).map((p) => p.clone()), headerLeft: (hL.userData.path || []).map((p) => p.clone()),
    collector: col.clone(), slipJoint: sil0.clone(), canAxisEnd: sAx.clone(), canFront: sFr.clone(), outlet: capTip.clone(),
    midPath: midPts.map((p) => p.clone()),
    headerR: 0.0185, midR: 0.022, blackPipes, pipeMat,
    rearBracket: V(-0.08, 0.87, 0.11), frontBracket: V(0.05, 0.823, 0.11),
  };
  part('silencer', 'Silencer (muffler)', 'exhaust', merged(silG), { ex: [-0.35, 0.1, 0.5], d: 0.1, mat: 'Black-painted steel shell', kg: 3.6, desc: 'Long EPA-quiet silencer tucked behind the right side cover and under the rear fender, angled up to the tail; only the black tail pipe shows.', spec: 'USFS-approved spark arrester' });
  const arr = G('arrestor',
    at(lathe([[0, 0], [0.031, 0], [0.031, 0.004], [0.022, 0.006], [0.014, 0.006], [0.014, 0.012], [0, 0.012]], { axis: 'x', material: M.blackCastAlu, segments: 32 }), 0, 0, 0, 0, Math.PI, 0),
    at(lathe([[0, 0], [0.0085, 0], [0.0085, 0.003], [0.005, 0.006], [0, 0.006]], { axis: 'x', material: M.blackSteel, segments: 12 }), -0.012, 0.0, 0.0, 0, Math.PI, 0));
  arr.position.copy(capTip); arr.rotation.z = -tpA;
  part('spark_arrestor', 'Spark arrester end cap', 'exhaust', merged(arr), { ex: [-0.62, 0.15, 0.5], d: 0.12, mat: 'Steel, removable screen', kg: 0.15, desc: 'Removable USFS-approved spark-arrester screen in the tail pipe.', spec: '' });
  const ec = G('clamps');
  const c1 = exhaustClamp({ dia: 0.047 }); c1.position.copy(sil0); c1.quaternion.setFromUnitVectors(V(0, 0, 1), V(-1, 0.1, 0).normalize()); ec.add(c1);
  const c2 = exhaustClamp({ dia: 0.044 }); c2.position.copy(col.clone().add(V(-0.038, 0.003, -0.017))); c2.quaternion.setFromUnitVectors(V(0, 0, 1), V(0.8, -0.05, 0.6).normalize()); c2.rotateZ(Math.PI); ec.add(c2);
  part('exhaust_clamps', 'Exhaust clamps', 'exhaust', merged(ec), { ex: [0.0, 0.05, 0.62], d: 0.15, mat: 'Stainless steel', kg: 0.1, desc: 'Band clamps at the collector and silencer slip joints.', spec: '' });

  // oil lines: frame tank ⇄ engine (dry sump) + filler/dipstick cap
  const lm = M.steel;
  const feed = G('oilFeed', tube([[0.935, 0.49, 0.0], [0.932, 0.465, 0.01], [0.91, 0.462, 0.025], [0.9, 0.465, 0.03]], 0.0055, { material: lm }), tube([[0.9, 0.465, 0.03], [0.888, 0.465, 0.03]], 0.0075, { material: M.rubber }));
  part('oil_feed_line', 'Oil feed line (frame tank → pump)', 'cooling', merged(feed), { ex: [0.3, -0.25, 0.3], d: 0.15, mat: 'Steel pipe, rubber joint', kg: 0.15, desc: 'Carries oil from the bottom of the frame downtube to the feed side of the oil pump.', spec: '' });
  const ret = G('oilReturn', tube([[0.878, 0.525, 0.04], [0.915, 0.545, 0.044], [0.968, 0.61, 0.044], [0.997, 0.75, 0.036], [1.03, 0.86, 0.026]], 0.0055, { material: lm }));
  part('oil_return_line', 'Oil return line (scavenge → frame)', 'cooling', merged(ret), { ex: [0.36, -0.1, 0.32], d: 0.15, mat: 'Steel pipe', kg: 0.15, desc: 'Scavenge oil goes back up to the top of the frame reservoir.', spec: '' });
  const hp = K.headFront;
  const hop = tube([[0.848, 0.485, 0.112], [0.853, 0.55, 0.112], [hp.x - 0.02, hp.y - 0.04, 0.1], [hp.x - 0.04, hp.y + 0.0, 0.075]], 0.004, { material: M.steel });
  part('head_oil_pipe', 'External head oil pipe', 'cooling', hop, { ex: [0.3, 0.2, 0.5], d: 0.2, mat: 'Steel pipe, banjo unions', kg: 0.08, desc: 'Feeds pressurised oil to the camshaft and rockers.', spec: '' });
  const fcap = G('oilCap', at(lathe([[0, 0], [0.016, 0], [0.016, 0.03], [0, 0.03]], { material: K.frameMat, segments: 20 }), 0.952, 1.0, 0), at(lathe([[0, 0], [0.022, 0], [0.022, 0.008], [0.018, 0.014], [0, 0.015]], { material: M.blackPlastic, segments: 24 }), 0.952, 1.03, 0));
  part('oil_filler_cap', 'Oil filler cap / dipstick', 'cooling', merged(fcap), { ex: [0.1, 0.62, 0], d: 0.1, mat: 'Plastic cap, steel dipstick', kg: 0.06, desc: 'Filler neck on top of the frame spine behind the steering head — the oil level is read on the dipstick.', spec: '≈ 2.6 L oil (10W-40)' });
}

// ═══ ELECTRICS ═══════════════════════════════════════════════════════════════
export function buildElectrics(K) {
  const { part, model } = K;
  const bt = battery({ w: 0.15, h: 0.094, d: 0.087 });
  bt.position.set(0.235, 0.725, -0.075);
  bt.rotation.y = Math.PI;
  part('battery', 'Battery', 'electrical', merged(bt), { ex: [-0.25, 0.32, -0.3], d: 0.2, mat: 'AGM lead-acid', kg: 3.1, desc: 'Sealed 12 V battery behind the left side cover, beside the airbox, for the electric starter.', spec: K.specs.electrical.battery });
  const cdi = cdiBox({ w: 0.085, h: 0.055, d: 0.024 });
  cdi.position.set(0.1, 0.862, 0.03);
  part('cdi_unit', 'CDI ignition control module', 'electrical', merged(cdi), { ex: [-0.45, 0.32, 0.2], d: 0.2, mat: 'Potted electronics', kg: 0.2, desc: 'Capacitor-discharge ignition with electronic advance.', spec: K.specs.engine.ignition });
  const rr = regulator();
  rr.position.set(0.108, 0.82, -0.085); rr.rotation.y = Math.PI;
  part('regulator_rectifier', 'Regulator / rectifier', 'electrical', merged(rr), { ex: [-0.15, 0.2, -0.45], d: 0.2, mat: 'Finned aluminium heatsink', kg: 0.25, desc: 'Converts the alternator’s AC to regulated 14 V DC.', spec: '' });
  const coil = ignitionCoil();
  coil.position.set(0.68, 0.872, 0.05); coil.rotation.y = Math.PI;
  part('ignition_coil', 'Ignition coil', 'electrical', merged(coil), { ex: [0.05, 0.42, 0.35], d: 0.2, mat: 'Epoxy-potted windings', kg: 0.35, desc: 'HT coil hidden under the tank on the frame spine.', spec: '' });
  const fb = roundedBox(0.05, 0.03, 0.035, 0.005, { material: M.blackPlastic });
  fb.position.set(0.128, 0.8, -0.05);
  part('fuse_box', 'Fuse box', 'electrical', fb, { ex: [-0.25, 0.35, 0.35], d: 0.2, mat: 'Plastic', kg: 0.05, desc: 'Main and circuit fuses next to the battery.', spec: '20 A main' });
  const rel = roundedBox(0.035, 0.035, 0.03, 0.005, { material: plastic('#262626') });
  rel.position.set(0.37, 0.715, -0.075);
  part('starter_relay', 'Starter relay (solenoid)', 'electrical', rel, { ex: [-0.25, 0.35, -0.38], d: 0.2, mat: 'Plastic case, copper contacts', kg: 0.1, desc: 'Switches the high starter-motor current from the battery.', spec: '' });
  const hn = horn({ dia: 0.065 });
  hn.position.set(1.06, 0.86, -0.055); hn.rotation.y = -0.3;
  part('horn', 'Horn', 'electrical', merged(hn), { ex: [0.4, 0.1, -0.3], d: 0.2, mat: 'Steel', kg: 0.25, desc: 'Disc horn on the front of the frame.', spec: '12 V' });
  const loom = wireLoom([[1.06, 0.98, 0.035], [0.97, 0.955, 0.032], [0.8, 0.925, 0.03], [0.62, 0.9, 0.05], [0.44, 0.89, 0.07], [0.22, 0.855, 0.055], [0.04, 0.915, 0.02], [-0.1, 0.96, 0.0], [-0.2, 0.99, 0.0], [-0.3, 1.03, 0.0]], { wires: 5 });
  part('wiring_loom', 'Main wiring loom', 'electrical', merged(loom), { ex: [0, 0.3, 0.25], d: 0.15, mat: 'PVC-insulated copper, tape', kg: 0.9, desc: 'Main harness from the headlight/cockpit along the frame spine to the electrics under the seat and the tail light.', spec: '' });
  const ht = tube([K.plugTop.toArray(), [K.plugTop.x - 0.03, K.plugTop.y + 0.03, 0.05], [0.72, 0.875, 0.06], [0.7, 0.872, 0.055]], 0.0035, { material: M.wire });
  part('ht_lead', 'HT lead', 'electrical', ht, { ex: [0.1, 0.4, 0.42], d: 0.2, mat: 'Silicone-insulated carbon core', kg: 0.03, desc: 'High-tension lead from the coil to the plug cap.', spec: '' });
  // tail light + rear signals
  const tl = G('tailLight', at(loft([{ pos: [-0.012, 0, 0], w: 0.128, h: 0.07, n: 7 }, { pos: [0.014, 0, 0], w: 0.126, h: 0.068, n: 7 }], { material: M.blackPlastic, caps: 'flat', samples: 3, ring: 36 }), 0, 0, 0),
    loft([{ pos: [-0.055, 0, 0], w: 0.104, h: 0.048, n: 7 }, { pos: [-0.046, 0, 0], w: 0.114, h: 0.056, n: 7 }, { pos: [-0.011, 0, 0], w: 0.116, h: 0.058, n: 7 }], { material: M.lensRed, caps: 'flat', samples: 8, ring: 36 }));
  tl.position.set(-0.336, 1.034, 0);
  K.tailLightW = V(-0.38, 1.034, 0);
  part('tail_light', 'Tail / brake light', 'electrical', merged(tl), { ex: [-0.62, 0.2, 0], d: 0.1, mat: 'Polycarbonate lens', kg: 0.3, desc: 'Deep rectangular tail/stop light on the end of the black stay, above the number-plate bracket.', spec: '12 V 21/5 W' });
  for (const s of [-1, 1]) {
    let tw = winker('rear', 0.04);
    tw.add(at(roundedBox(0.075, 0.022, 0.006, 0.003, { material: K.frameMat }), 0.034, 0.002, 0.002)); // stay from the subframe rail
    if (s < 0) tw = mirrorZ(tw);
    tw.position.set(-0.085, 0.934, s * 0.088);
    part(`turn_signal_rear_${sideName(s)}`, `Rear turn signal — ${sideName(s)}`, 'electrical', merged(tw), { ex: [-0.55, 0.22, s * 0.25], d: 0.12, mat: 'Amber lens, rubber stalk', kg: 0.08, desc: 'Flexible-stalk indicator (survives a tip-over).', spec: '12 V 10 W' });
  }
  // front signals on the cowl sides (steer node)
  for (const s of [-1, 1]) {
    let ts = winker('front', 0.03);
    ts.add(at(roundedBox(0.05, 0.02, 0.006, 0.003, { material: M.blackSteel }), -0.03, 0.0, 0.0)); // bracket to the fork tube
    if (s < 0) ts = mirrorZ(ts);
    ts.position.copy(K.toSteer(V(1.114, 1.111, s * 0.122))); ts.rotation.z = -K.rake;
    part(`turn_signal_front_${sideName(s)}`, `Front turn signal — ${sideName(s)}`, 'electrical', merged(ts), { parent: model.rig.steer, ex: [0.65, 0.3, s * 0.35], d: 0.12, mat: 'Amber lens, rubber stalk', kg: 0.08, desc: 'Front indicator on a rubber stalk beside the headlight cowl.', spec: '12 V 10 W' });
  }
}

// ═══ COCKPIT (handlebar, controls, instruments) ══════════════════════════════
export function buildCockpit(K) {
  const { part, model, scheme } = K;
  const steer = model.rig.steer;
  const hbN = model.node('handlebar', steer, K.barCenterL.toArray());
  hbN.rotation.z = -K.rake; // bar node level with the bike
  const hb = handlebar({ width: 0.83, rise: 0.095, sweep: 0.12, dia: 0.0222, crossbar: false, endLength: 0.2, material: M.blackSteel });
  // the bend comes from the calibrated 2024 photo, mean of both grips because its bars are turned a few degrees
  // (estimate, ±15 mm): grip ends 0.10 m behind the clamp and hardly above it
  const barE = (s) => V(-0.097, 0.014, s * 0.415), barB = (s) => V(-0.046, 0.036, s * 0.215);
  const bar = G('bar', bentTube([barE(-1), barB(-1), V(0, 0, -0.07), V(0, 0, 0.07), barB(1), barE(1)], 0.0111, { bendRadius: 0.055, material: M.blackSteel, radial: 18, hollow: 0.0016, name: 'bar' }));
  for (const [k, s] of [['left', -1], ['right', 1]]) { hb.userData.ends[k].pos.copy(barE(s)); hb.userData.ends[k].dir.copy(barE(s).sub(barB(s)).normalize()); }
  part('handlebar', 'Handlebar', 'controls', bar, { parent: hbN, ex: [0.25, 0.7, 0], d: 0.1, mat: 'Steel tube, black', kg: 1.1, desc: 'Wide 7/8" (22.2 mm) dirt bar — about 830 mm wide.', spec: '22.2 mm, 830 mm' });
  // bar-mount helper kept for the configurator slots (xr650l/slots.js): returns obj placed in the handlebar node frame
  K.handlebarNode = hbN;
  K.mountOnBar = (obj, side, dist, roll = 0) => { const o = hb.mount(obj, side, dist, roll); hb.remove(o); return o; };
  const mountPart = (obj, side, dist, roll, id, name, group, info, ex) => {
    const o = hb.mount(obj, side, dist, roll);
    hb.remove(o);
    part(id, name, group, o, { parent: hbN, ex, d: 0.12, ...info });
    return o;
  };
  const gR = mountPart(grip({ length: 0.125 }), 'right', 0.125, 0, 'grip_right', 'Throttle grip — right', 'controls', { mat: 'Rubber on plastic throttle tube', kg: 0.12, desc: 'Twist grip on the throttle tube.', spec: '' }, [0.25, 0.72, 0.42]);
  gR.userData.baseQ = gR.quaternion.clone();
  K.throttleGrip = gR;
  mountPart(grip({ length: 0.125 }), 'left', 0.125, 0, 'grip_left', 'Grip — left', 'controls', { mat: 'Rubber', kg: 0.1, desc: 'Left bar grip.', spec: '' }, [0.25, 0.72, -0.42]);
  const th = mountPart(throttleHousing(), 'right', 0.161, 0, 'throttle_housing', 'Throttle housing', 'controls', { mat: 'Plastic', kg: 0.08, desc: 'Twist-grip housing with pull/return cable outlets.', spec: '' }, [0.3, 0.75, 0.36]);
  const bl = lever({ type: 'brake', length: 0.17 });
  const mc = take(bl, ['masterCylinder'], 'mc');
  mc.traverse((o) => { if (o.isMesh && [M.castAlu, M.aluminum, M.steel, M.stainless].includes(o.material)) o.material = M.blackCastAlu; }); // black in every Honda photo
  const blO = hb.mount(bl, 'right', 0.175, -36); hb.remove(blO);
  const mcO = hb.mount(mc, 'right', 0.175, -36); hb.remove(mcO);
  part('front_brake_lever', 'Front brake lever', 'controls', blO, { parent: hbN, ex: [0.42, 0.72, 0.36], d: 0.12, mat: 'Forged aluminium', kg: 0.1, desc: 'Right-hand lever for the front disc.', spec: '' });
  part('front_master_cylinder', 'Front brake master cylinder', 'brakes', mcO, { parent: hbN, ex: [0.32, 0.82, 0.32], d: 0.12, mat: 'Cast aluminium, integral reservoir', kg: 0.3, desc: 'Bar-mounted master cylinder with sight glass.', spec: '11 mm bore' });
  K.brakeBlade = blO.getObjectByName('blade');
  // handlebar().mount() counts roll the other way round on the left bar end
  const cl = lever({ type: 'clutch', length: 0.175 });
  const clO = mountPart(cl, 'left', 0.145, 36, 'clutch_lever', 'Clutch lever & perch', 'controls', { mat: 'Forged aluminium, cast perch', kg: 0.18, desc: 'Cable clutch lever with barrel adjuster and starter-interlock switch.', spec: '' }, [0.42, 0.72, -0.36]);
  K.clutchBlade = clO.getObjectByName('blade');
  mountPart(switchHousing({ buttons: 3 }), 'left', 0.208, 0, 'switch_left', 'Left switchgear (lights / horn / indicators)', 'controls', { mat: 'Plastic', kg: 0.15, desc: 'Dip switch, horn button and turn-signal switch.', spec: '' }, [0.3, 0.82, -0.32]);
  mountPart(switchHousing({ buttons: 2, width: 0.034 }), 'right', 0.226, 0, 'switch_right', 'Right switchgear (start / kill)', 'controls', { mat: 'Plastic', kg: 0.1, desc: 'Engine stop switch and electric-start button.', spec: '' }, [0.3, 0.82, 0.3]);
  const chk = G('choke', at(roundedBox(0.02, 0.02, 0.016, 0.004, { material: M.blackPlastic }), 0.0, 0.018, 0.0), at(roundedBox(0.032, 0.006, 0.008, 0.002, { material: M.blackPlastic }), 0.018, 0.03, 0.0));
  const ck = mountPart(chk, 'left', 0.225, 0, 'choke_lever', 'Choke lever', 'controls', { mat: 'Plastic', kg: 0.03, desc: 'Bar-mounted enricher lever.', spec: '' }, [0.3, 0.85, -0.25]);
  for (const s of [-1, 1]) {
    // black stalk and five-sided housing (press photos: head 1.30–1.41 m high, estimate), toed in towards the rider
    const m = mirror({ shape: 'rect', stemLength: 0.153, headW: 0.12, headH: 0.085, stemMaterial: M.blackSteel });
    const mh = m.getObjectByName('head');
    if (mh) {
      mh.clear();
      const out = filletPolygon([[-0.05, -0.038], [0.03, -0.044], [0.07, -0.012], [0.056, 0.036], [0.004, 0.05], [-0.052, 0.03]], 0.014, 4); // (z, y)
      const ring = (x, k, dy = 0) => out.map((q) => V(x, (q.y ?? q[1]) * k + dy, (q.x ?? q[0]) * k));
      mh.add(mesh(loftRingsGeometry([ring(0, 0.97), ring(0.006, 1), ring(0.02, 0.95), ring(0.034, 0.78), ring(0.044, 0.45)]), M.blackPlastic, 'housing'));
      const glass = mesh(loftRingsGeometry([ring(-0.0012, 0.92), ring(0.001, 0.93)]), M.chrome, 'glass');
      mh.add(glass);
      mh.rotation.y = -0.3; mh.rotation.z = 0.3; mh.position.x -= 0.02; mh.position.y -= 0.004;
    }
    mountPart(m, s < 0 ? 'left' : 'right', 0.165, s * -27, `mirror_${sideName(s)}`, `Mirror — ${sideName(s)}`, 'controls', { mat: 'Plastic housing, glass, steel stem', kg: 0.2, desc: 'Road-legal mirror on a long stalk.', spec: '' }, [0.25, 0.95, s * 0.5]);
  }
  model.root.updateMatrixWorld(true);
  K.gripRightW = hbN.localToWorld(hb.userData.ends.right.pos.clone());
  K.gripLeftW = hbN.localToWorld(hb.userData.ends.left.pos.clone());
  // cable outlets: each pair is [outer end at the housing wall, next point along the outlet], world space
  const outlet = (o, c, d) => [0.03, 0.055].map((k) => o.localToWorld(V(...c).addScaledVector(V(...d).normalize(), k)).toArray());
  K.throttleOutlets = [outlet(th, [0.004, -0.004, 0], [0.8, -0.35, -0.45]), outlet(th, [-0.004, -0.008, -0.004], [0.75, -0.55, -0.45])];
  K.chokeOutlet = outlet(ck, [0, 0.012, 0], [0.9, -0.1, 0.4]);
  K.clutchOutlet = outlet(clO, [0.022, 0.002, 0.004], [0.75, 0, 0.65]);
  K.mcFrontL = steer.worldToLocal(mcO.localToWorld(V(0.022, -0.02, -0.04)));
  // white knuckle guards, standard on every XR650L in the Honda photos (the part numbers are in fiches F03 and F04)
  for (const s of [-1, 1]) {
    const hgG = knuckleGuardShell(plastic('#f1f1ee', { gloss: true }));
    mountPart(hgG, s < 0 ? 'left' : 'right', GUARD_DIST, s * GUARD_ROLL, `handguard_${sideName(s)}`, `Knuckle guard — ${sideName(s)}`, 'bodywork', { mat: 'Polypropylene', kg: 0.2, desc: 'Open knuckle guard bolted to the lever perch.', spec: '' }, [0.4, 0.8, s * 0.55]);
  }
  // instruments: speedometer + indicator console + key switch, on a bracket on the top clamp
  const gN = G('gauges');
  // rectangular clock (reference photo 3): black case, flat glass, the needle pivots a little left of the centre
  const sp = G('speedo');
  const spFace = mesh(new THREE.PlaneGeometry(0.1, 0.082), speedoFace(), 'face'); spFace.position.z = 0.0002;
  const needle = G('needle', at(roundedBox(0.004, 0.034, 0.0012, 0.0004, { material: plastic('#f2f2ee') }), 0, 0.015, 0), lathe([[0, 0], [0.008, 0], [0.007, 0.004], [0, 0.0045]], { axis: 'z', material: M.blackPlastic, segments: 20 }));
  needle.position.set(-0.002, 0, 0.0015);
  sp.add(spFace, needle);
  sp.setValue = (v) => { needle.rotation.z = speedoAngle(5 + 110 * clamp((v * K.speedoMax - 5) / 110, -0.03, 1)) - Math.PI / 2; return sp; };
  K.speedoMax = 115; sp.setValue(0);
  const nW = V(-0.62, 0.78, 0).normalize();
  const nL = nW.clone().applyAxisAngle(V(0, 0, 1), -K.rake);
  const upL = V(0.78, 0.62, 0).normalize().applyAxisAngle(V(0, 0, 1), -K.rake);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(upL, nL).normalize(), upL, nL));
  const spHouse = roundedBox(0.116, 0.098, 0.044, 0.014, { material: M.blackPlastic });
  spHouse.position.z = -0.0225;
  const spRim = roundedBox(0.106, 0.004, 0.005, 0.0015, { material: M.blackPlastic });
  for (const s of [-1, 1]) sp.add(at(spRim.clone(), 0, s * 0.0425, 0.0015), at(roundedBox(0.004, 0.088, 0.005, 0.0015, { material: M.blackPlastic }), s * 0.052, 0, 0.0015));
  const spW = G('speedoW', sp, spHouse);
  spW.position.set(0.055, K.clampGap + 0.09, -0.012); spW.quaternion.copy(q);
  part('speedometer', 'Speedometer (mph / km/h, odometer)', 'controls', spW, { parent: steer, ex: [0.35, 0.95, 0], d: 0.12, mat: 'Plastic case, glass, mechanical drive', kg: 0.4, desc: 'Cable-driven rectangular speedometer (5–115 mph) with odometer and resettable trip — no tachometer on the XR650L.', spec: '5–115 mph' });
  K.speedo = sp;
  const ic = G('indicators', roundedBox(0.075, 0.03, 0.032, 0.006, { material: M.blackPlastic }));
  const icFace = mesh(new THREE.PlaneGeometry(0.068, 0.022), indicatorFace());
  icFace.position.z = 0.0165; ic.add(icFace);
  ic.position.set(0.035, K.clampGap + 0.07, 0.088); ic.quaternion.copy(q);
  part('indicator_console', 'Indicator light console', 'electrical', merged(ic), { parent: steer, ex: [0.35, 0.95, 0.25], d: 0.12, mat: 'Plastic, LED/bulb windows', kg: 0.1, desc: 'Turn, high-beam and neutral warning lights beside the speedo.', spec: '' });
  const ign = ignitionSwitch();
  ign.position.set(0.0, K.clampGap + 0.03, 0.075); ign.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), nL));
  part('ignition_switch', 'Ignition key switch', 'electrical', merged(ign), { parent: steer, ex: [0.35, 0.85, 0.35], d: 0.12, mat: 'Zinc die-cast, plastic', kg: 0.15, desc: 'Key switch on the instrument bracket (with steering lock).', spec: '' });
  // flat plate bolted on the top clamp (steer-local x–z plane) + an upright tab under the speedo
  const brk = plate(roundedHull([[0.004, -0.05, 0.012], [0.004, 0.055, 0.012], [0.058, -0.035, 0.018], [0.05, 0.055, 0.014]], null, 8), 0.003, { material: M.blackSteel });
  brk.rotation.x = Math.PI / 2; brk.position.y = K.clampGap + 0.028;
  const tab = plate(roundedHull([[0.045, K.clampGap + 0.025, 0.012], [0.055, K.clampGap + 0.07, 0.016]], null, 8), 0.003, { material: M.blackSteel });
  tab.position.z = -0.014;
  const brG = G('instrBracket', brk, tab);
  part('instrument_bracket', 'Instrument bracket', 'controls', brG, { parent: steer, ex: [0.3, 0.8, 0], d: 0.12, mat: 'Pressed steel', kg: 0.2, desc: 'Bracket carrying speedometer and indicator console on the top clamp.', spec: '' });
  // speedo cable down the left fork
  const fa = K.frontAxleL;
  const scab = cable([[0.05, K.clampGap + 0.03, -0.02], [0.1, K.clampGap - 0.06, -0.06], [0.07, -0.25, -0.15], [fa.x - 0.065, fa.y + 0.12, -0.14], [fa.x - 0.05, fa.y + 0.05, -0.1], [fa.x - 0.035, fa.y + 0.03, -0.082]], { r: 0.003 });
  part('speedo_cable', 'Speedometer cable', 'controls', merged(scab), { parent: steer, ex: [0.45, 0.4, -0.38], d: 0.15, mat: 'Steel inner, plastic outer', kg: 0.08, desc: 'Driven by the gearbox in the front hub.', spec: '' });
  // clutch cable (left lever → right-side lifter)
  const lw = K.clutchLifter;
  const cc = cable([...K.clutchOutlet, [1.05, 1.155, -0.16], [1.095, 1.075, -0.07], [1.112, 1.015, 0.0], [1.07, 0.968, 0.056], [0.98, 0.93, 0.07], [0.92, 0.915, 0.084], [0.79, 0.88, 0.094], [0.705, 0.825, 0.09], [0.667, 0.73, 0.072], [0.65, 0.64, 0.068], [0.622, 0.604, 0.08], [lw.x + 0.004, lw.y + 0.008, lw.z]], {});
  part('clutch_cable', 'Clutch cable', 'controls', merged(cc), { ex: [0.1, 0.4, 0.45], d: 0.15, mat: 'Steel inner, lined outer', kg: 0.08, desc: 'From the left lever to the clutch lifter arm.', spec: '' });
}

function roundedRectPoints2(w, h, r) {
  const pts = [];
  const c = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, 1.5 * Math.PI]];
  for (const [x, y, a0] of c) for (let i = 0; i <= 5; i++) { const a = a0 + (i / 5) * (Math.PI / 2); pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return pts;
}
