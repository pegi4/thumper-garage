// Honda XR650L — bodywork, fuel & intake, exhaust, lubrication plumbing, electrics and cockpit.
import * as THREE from 'three';
import {
  loft, shell, lathe, roundedBox, roundedHull, circlePoints, plate, plateGeometry, latheGeometry, GeoBuilder, tube,
  bentTube, carburetor, airbox, intakeBoot, headerPipe, muffler, exhaustClamp, hose, fuelTap, handlebar, grip, lever,
  switchHousing, throttleHousing, mirror, headlight, tailLight, turnSignal, gauge, ignitionSwitch, battery, regulator,
  cdiBox, ignitionCoil, wireLoom, horn, numberPlate, skidPlate, cable, decalPlane, mirrorZ, bolt, filletPolygon,
} from '../../core/primitives.js';
import { M, powder, plastic } from '../../core/materials.js';
import { V, G, at, take, merged, mesh, wrap, sidePanel, DEG, lerp, clamp, sstep, outlinePanel, holedPanel, profileSweep } from './util.js';
import { tankDecal, shroudDecal, sidePanelDecal, seatDecal, speedoFace, indicatorFace } from './graphics.js';

const sideName = (s) => (s < 0 ? 'left' : 'right');

/** Tubular aluminium rack on the subframe rails (reference photo 1); bike-root space. Also used by the configurator. */
export function rackGroup(material = M.aluminum) {
  const rk = G('rack');
  for (const s of [-1, 1]) rk.add(bentTube([[0.12, 0.975, s * 0.085], [-0.03, 1.045, s * 0.09], [-0.31, 1.06, s * 0.08], [-0.34, 1.06, 0]], 0.008, { bendRadius: 0.05, material }));
  for (const x of [-0.08, -0.2]) rk.add(at(lathe([[0, -0.085], [0.006, -0.085], [0.006, 0.085], [0, 0.085]], { axis: 'z', material, segments: 10 }), x, 1.055, 0));
  return rk;
}

/** Knuckle-guard shell in the handlebar MOUNT frame of one bar end (see handlebar().mount, dist 0). */
export function knuckleGuardShell(material) {
  const hg = shell([[0.02, 0.0, 0.015], [0.07, 0.012, -0.035], [0.085, 0.012, -0.11], [0.06, 0.0, -0.18]], { up: [1, 0.1, 0], width: [0.07, 0.12, 0.11, 0.06], crown: 0.02, lip: 0.02, thickness: 0.004, material: material ?? plastic('#161616', { roughness: 0.6 }), samples: 20 });
  return G('hg', hg);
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
  const stick = (holder, target, mat, x, y, w, h, s, seg = [28, 14]) => {
    const d = decalPlane(mat, w, h, { segW: seg[0], segH: seg[1] });
    d.position.set(x, y, s * 0.45);
    if (s < 0) d.rotation.y = Math.PI;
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
  // OEM side drawing (OM18 p.16): flat top at ≈1.105 between x 0.76–0.87, filler cap ≈ (0.815, 1.11), front face falls
  // to the steering head at ≈ (0.965, 0.99); flanks drop to ≈0.80 either side of the frame backbone (2024 press photo) over a wide, deep tunnel that clears the head.
  const tank = loft([
    { pos: [0.655, 0.952, 0], w: 0.15, top: 0.03, bottom: 0.06, n: 3 },
    { pos: [0.70, 0.958, 0], w: 0.25, top: 0.055, bottom: 0.135, nTop: 2.6, nBottom: 4.5, tunnelW: 0.2, tunnelH: 0.1 },
    { pos: [0.775, 0.97, 0], w: 0.3, top: 0.107, bottom: 0.165, nTop: 2.7, nBottom: 4.5, tunnelW: 0.24, tunnelH: 0.13 },
    { pos: [0.862, 0.978, 0], w: 0.305, top: 0.124, bottom: 0.17, nTop: 2.9, nBottom: 4.5, tunnelW: 0.24, tunnelH: 0.135 },
    { pos: [0.925, 0.994, 0], w: 0.25, top: 0.088, bottom: 0.15, nTop: 3, nBottom: 4.2, tunnelW: 0.2, tunnelH: 0.12 },
    { pos: [0.948, 0.998, 0], w: 0.215, top: 0.066, bottom: 0.122, nTop: 3, nBottom: 4, tunnelW: 0.15, tunnelH: 0.085 },
    { pos: [0.966, 1.001, 0], w: 0.15, top: 0.04, bottom: 0.09, nTop: 3, nBottom: 3.6, tunnelW: 0.09, tunnelH: 0.045 },
  ], { material: tankMat, capLength: [0.03, 0.014], samples: 48, ring: 72 });
  tank.name = 'tankShell';
  const tankG = G('fuelTank', tank);
  for (const s of [-1, 1]) stick(tankG, tank, tankDecal(scheme, s > 0), is24 ? 0.8 : 0.812, is24 ? 0.9475 : 0.955, is24 ? 0.3 : 0.27, is24 ? 0.205 : 0.19, s, [36, 24]);
  part('fuel_tank', `Fuel tank (${K.specs.chassis.fuel_l} L)`, 'fuel', tankG, { ex: [-0.15, 0.6, 0], d: 0, mat: 'Blow-moulded HDPE plastic', kg: 2.6, desc: 'Narrow plastic dual-sport tank straddling the frame backbone; includes the reserve.', spec: `${K.specs.chassis.fuel_l} L incl. 2.3 L reserve` });
  // filler cap: flat black screw cap with a breather hose looping down behind the steering head
  const fc = G('fuelCap',
    lathe([[0, 0], [0.036, 0], [0.037, 0.004], [0.036, 0.012], [0.033, 0.015], [0, 0.015]], { material: M.blackPlastic, segments: 40 }),
    at(roundedBox(0.05, 0.009, 0.012, 0.003, { material: M.blackPlastic }), 0, 0.018, 0));
  const ribs = new GeoBuilder();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ribs.add(new THREE.BoxGeometry(0.004, 0.009, 0.0025), new THREE.Matrix4().makeRotationY(-a).premultiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.0365, 0.007, Math.sin(a) * 0.0365))); }
  fc.add(mesh(ribs.build(), M.blackPlastic));
  fc.add(tube([[0.0, 0.017, 0.0], [0.0, 0.035, 0.0], [0.03, 0.045, 0.005], [0.085, 0.02, 0.02], [0.13, -0.06, 0.03]], 0.0035, { material: M.rubber }));
  fc.position.set(0.835, 1.094, 0); fc.rotation.z = -0.03;
  part('fuel_cap', 'Fuel filler cap & breather', 'fuel', merged(fc), { ex: [-0.15, 0.78, 0], d: 0.05, mat: 'Plastic, vented, rubber breather hose', kg: 0.1, desc: 'Screw-on filler cap; its breather hose runs down past the steering head.', spec: '' });
  const pc = mirrorZ(fuelTap());
  pc.position.set(0.71, 0.865, -0.07);
  part('petcock', 'Fuel petcock (ON/OFF/RES)', 'fuel', merged(pc), { ex: [-0.15, 0.45, -0.25], d: 0.08, mat: 'Aluminium body, brass outlet', kg: 0.12, desc: 'Manual fuel tap on the left underside of the tank with reserve position.', spec: 'ON / OFF / RES' });

  // ═══ SHROUDS ══════════════════════════════════════════════════════════════
  // Outline traced from the calibrated 2024 press photo (research/_3d-references/ortho, 2.615 mm/px): a narrow top
  // tucked under the tank nose behind the steering head (≈ y 0.96), a leading edge raked roughly parallel to the
  // fork gaiter down to its forward point at ≈ (1.13, 0.85), then sweeping back to a rounded bottom at ≈ y 0.60
  // in front of the cylinder; the rear edge rises past the head (bolt to the tank) and closes under the tank side.
  // The panel flares outward toward the front so the fork gaiters and lower clamp clear it at full lock.
  const shroudOutline = [[0.968, 0.962], [1.0, 0.955], [1.048, 0.916], [1.104, 0.874], [1.128, 0.848], [1.116, 0.802], [1.054, 0.684], [1.005, 0.616], [0.97, 0.6], [0.93, 0.607], [0.903, 0.636], [0.887, 0.71], [0.883, 0.776], [0.889, 0.83], [0.928, 0.86], [0.96, 0.884]];
  // leading edge (raked) as x(y); below the clamp the last ≈ 4 cm before it fold inward ≈ 2 cm (moulded return);
  // the upper front stays flared (≥ 0.15 m half-width) so gaiters and lower clamp clear it at the 38° lock
  const shroudLead = (y) => (y < 0.848 ? 1.128 - 0.53 * (0.848 - y) : 1.128 - 1.12 * (y - 0.848));
  const shroudZ = (x, y) => 0.149 + 0.012 * Math.sin(clamp((y - 0.6) / 0.36, 0, 1) * Math.PI) + 0.011 * sstep(0.95, 1.1, x) - 0.004 * sstep(0.66, 0.6, y)
    - 0.019 * sstep(-0.045, 0.0, x - shroudLead(y)) * sstep(0.79, 0.72, y);
  for (const s of [-1, 1]) {
    let sh = outlinePanel({ outline: shroudOutline, zFn: shroudZ, center: [0.99, 0.775], material: shroudMat, name: 'shroud', roll: 0.007, flange: 0.012 });
    if (s < 0) sh = mirrorZ(sh);
    const shG = G('shroud', sh);
    if (!is24) stick(shG, sh, shroudDecal(scheme, s > 0), 1.0, 0.77, 0.15, 0.1, s, [24, 14]);
    // shroud mounting bolt (collared, into the tank tab) near the upper rear corner, as in the press photo
    const sb = lathe([[0, 0], [0.0085, 0], [0.0085, 0.0025], [0.0065, 0.005], [0, 0.0055]], { axis: 'z', material: M.zincBolt, segments: 16 });
    sb.position.set(0.902, 0.79, s * (shroudZ(0.902, 0.79) - 0.001));
    if (s < 0) sb.rotation.y = Math.PI;
    shG.add(sb);
    part(`shroud_${sideName(s)}`, `Tank shroud — ${sideName(s)}`, 'bodywork', shG, { ex: [0.05, 0.42, s * 0.42], d: 0, mat: 'Injection-moulded polypropylene', kg: 0.45, desc: 'Shroud flanking the front of the tank and the cylinder head (the air-cooled XR650L has no radiator behind it).', spec: '' });
  }

  // ═══ SIDE PANELS ══════════════════════════════════════════════════════════
  // Big covers from the tail of the seat to the tank, lower edge sweeping down to ≈0.655 over the silencer.
  // rear-lower edge traced from the 2024 press photo: a concave sweep from the rear corner (0.0, 0.885) down to the
  // bottom at x ≈ 0.3, leaving the big black silencer body exposed below/behind the panel
  const spOutline = [[0.004, 0.884], [0.012, 0.858], [0.03, 0.815], [0.06, 0.776], [0.1, 0.749], [0.15, 0.725], [0.21, 0.698], [0.27, 0.673], [0.32, 0.662], [0.38, 0.668], [0.46, 0.707], [0.55, 0.758], [0.625, 0.805], [0.668, 0.842], [0.63, 0.86], [0.5, 0.872], [0.32, 0.885], [0.16, 0.895], [0.05, 0.89]];
  const crease = (x) => 0.836 - 0.075 * clamp(x / 0.62, 0, 1);
  const spZ = (x, y) => {
    const u = (y - crease(x)) / 0.012;
    const soft = 0.012 * Math.log1p(Math.exp(clamp(u, -30, 30))); // smooth "max(0, y - crease)"
    // lower-rear band swells outward over the silencer (its top edge runs ≈ y 0.85 − 0.33·x), so the panel edge laps
    // over the black can as in the press photo instead of disappearing behind it
    const yTop = 0.85 - 0.33 * x;
    const swell = 0.016 * sstep(yTop + 0.035, yTop - 0.01, y) * sstep(0.46, 0.33, x);
    return 0.168 - 0.42 * soft - 0.028 * sstep(0.5, 0.67, x) + 0.006 * Math.sin(clamp((x + 0.01) / 0.68, 0, 1) * Math.PI) - 0.012 * sstep(0.72, 0.66, y) + swell;
  };
  for (const s of [-1, 1]) {
    let sp = outlinePanel({ outline: spOutline, zFn: spZ, center: [0.36, 0.79], material: panelMat, name: 'sidePanel', roll: 0.0065, flange: 0.012 });
    if (s < 0) sp = mirrorZ(sp);
    const spG = G('sidePanel', sp);
    stick(spG, sp, sidePanelDecal(scheme, s > 0), 0.3, 0.775, 0.36, 0.15, s, [36, 16]);
    // panel screw (one quick-release screw low in the middle, as in the photo)
    const scr = lathe([[0, 0], [0.008, 0], [0.008, 0.002], [0.006, 0.004], [0, 0.0045]], { axis: 'z', material: M.blackSteel, segments: 16 });
    scr.position.set(0.32, 0.72, s * (spZ(0.32, 0.72) - 0.001));
    if (s < 0) scr.rotation.y = Math.PI;
    spG.add(scr);
    part(`side_panel_${sideName(s)}`, `Side panel — ${sideName(s)}`, 'bodywork', spG, { ex: [-0.1, 0.25, s * 0.45], d: 0, mat: 'Injection-moulded polypropylene', kg: 0.55, desc: `${s < 0 ? 'Left' : 'Right'} side cover; ${s < 0 ? 'hides the tool kit and the electrical components' : 'covers the airbox and the front of the silencer'}.`, spec: '' });
  }

  // ═══ SEAT ═════════════════════════════════════════════════════════════════
  // OEM drawing: top 0.985 at the tail → 0.95 low point at x≈0.52 → climbs the tank to the nose at ≈ (0.745, 1.065).
  const seatSecs = [
    [0.072, 0.996, 0.935, 0.175], [0.11, 1.0, 0.912, 0.215], [0.24, 0.986, 0.893, 0.245], [0.38, 0.968, 0.873, 0.255],
    [0.5, 0.951, 0.852, 0.25], [0.585, 0.957, 0.86, 0.225], [0.645, 0.978, 0.895, 0.185], [0.7, 1.012, 0.945, 0.14], [0.748, 1.047, 1.0, 0.085], [0.772, 1.062, 1.03, 0.05],
  ];
  const seatLoft = (secs, grow = 0) => loft(secs.map(([x, t, b, w]) => ({ pos: [x, (t + b) / 2, 0], w: w + 2 * grow, top: (t - b) / 2 + grow, bottom: (t - b) / 2 + grow, nTop: 2.3, nBottom: 6 })), { material: seatMat, capLength: [0.03, 0.02], samples: 56, ring: 56 });
  const seat = seatLoft(seatSecs);
  seat.name = 'seatCover';
  const seatPan = loft([{ pos: [0.7, 0.975, 0], w: 0.1, h: 0.01, n: 5 }, { pos: [0.5, 0.858, 0], w: 0.22, h: 0.012, n: 5 }, { pos: [0.2, 0.893, 0], w: 0.215, h: 0.012, n: 5 }, { pos: [0.08, 0.936, 0], w: 0.16, h: 0.01, n: 5 }], { material: M.blackPlastic, caps: 'flat', samples: 24, ring: 28 });
  // retaining strap across the seat
  const strapSecs = seatSecs.filter((r) => r[0] > 0.23 && r[0] < 0.39);
  const strap = loft([0.3, 0.312, 0.324].map((x) => { const f = (x - 0.24) / 0.14; const t = lerp(0.986, 0.968, f), b = lerp(0.893, 0.873, f), w = lerp(0.245, 0.255, f); return { pos: [x, (t + b) / 2, 0], w: w + 0.006, top: (t - b) / 2 + 0.003, bottom: (t - b) / 2 + 0.003, nTop: 2.3, nBottom: 6 }; }), { material: plastic('#0c0c0c', { roughness: 0.4 }), caps: 'flat', samples: 4, ring: 56 });
  void strapSecs;
  const seatG = G('seat', seat, seatPan, strap);
  for (const s of [-1, 1]) stick(seatG, seat, seatDecal(), 0.19, 0.935, 0.19, 0.04, s, [32, 6]);
  part('seat', 'Seat', 'bodywork', seatG, { ex: [-0.3, 0.55, 0], d: 0, mat: 'Urethane foam, vinyl cover, plastic base', kg: 2.4, desc: 'Long, flat dual-sport seat with the HONDA-lettered cover and a passenger strap — the 940 mm seat height is the XR650L’s trademark.', spec: `${K.specs.chassis.seat_height_mm} mm seat height` });

  // ═══ REAR FENDER, TAIL & TOOL BAG ═════════════════════════════════════════
  // fender droops from under the seat (≈0.98 at x 0) to its tip at ≈ (−0.385, 0.885); deep turned-down flanks
  const rf = shell([[0.32, 0.9, 0], [0.16, 0.945, 0], [0.02, 0.976, 0], [-0.1, 0.972, 0], [-0.22, 0.948, 0], [-0.32, 0.916, 0], [-0.388, 0.888, 0]],
    { width: [0.15, 0.19, 0.205, 0.2, 0.18, 0.15, 0.1], crown: 0.028, lip: [0.03, 0.045, 0.048, 0.042, 0.032, 0.022, 0.012], lipWidth: 0.38, thickness: 0.0035, up: [0, 1, 0], material: fenderRMat, samples: 48 });
  part('rear_fender', 'Rear fender', 'bodywork', rf, { ex: [-0.48, 0.32, 0], d: 0, mat: 'Polypropylene', kg: 0.9, desc: 'Long white rear fender bolted to the subframe; carries the tail-light stay, tool bag, licence plate and rear turn signals.', spec: '' });
  // black tail-light stay / grab rail looping over the fender to the light (photo: black, ≈3 cm section)
  const railProf = roundedRectPoints2(0.022, 0.03, 0.008);
  const railPath = [[0.07, 0.962, 0.072], [-0.05, 0.99, 0.07], [-0.17, 1.028, 0.064], [-0.27, 1.048, 0.05], [-0.328, 1.05, 0.022], [-0.338, 1.05, 0], [-0.328, 1.05, -0.022], [-0.27, 1.048, -0.05], [-0.17, 1.028, -0.064], [-0.05, 0.99, -0.07], [0.07, 0.962, -0.072]];
  const rail = profileSweep(railProf, railPath, { material: blackPP, name: 'tailRail' });
  const railG = G('tailRail', rail);
  for (const s of [-1, 1]) railG.add(at(roundedBox(0.05, 0.03, 0.012, 0.004, { material: blackPP }), -0.25, 1.012, s * 0.056, 0, 0, 0.45));
  part('tail_stay', 'Tail-light stay / grab rail', 'bodywork', merged(railG), { ex: [-0.55, 0.45, 0], d: 0.04, mat: 'Glass-filled nylon over steel', kg: 0.6, desc: 'Black moulded stay that carries the tail light behind the fender and doubles as a grab handle.', spec: '' });
  // tool bag strapped on the fender behind the seat
  const bag = loft([{ pos: [-0.088, 1.002, 0], w: 0.13, top: 0.03, bottom: 0.03, n: 4 }, { pos: [0.0, 1.0, 0], w: 0.15, top: 0.04, bottom: 0.032, n: 4 }, { pos: [0.088, 0.998, 0], w: 0.13, top: 0.034, bottom: 0.03, n: 4 }], { material: plastic('#1a1a1b', { roughness: 0.92 }), capLength: [0.012, 0.012], samples: 16, ring: 32 });
  const bagG = G('toolBag', bag);
  for (const x of [-0.05, 0.05]) bagG.add(loft([-1, 0, 1].map((k) => ({ pos: [x + k * 0.006, 1.0, 0], w: 0.158, top: 0.043, bottom: 0.036, n: 4 })), { material: M.blackPlastic, caps: 'flat', samples: 2, ring: 32 }));
  part('tool_bag', 'Tool bag', 'bodywork', merged(bagG), { ex: [-0.35, 0.65, 0], d: 0.04, mat: 'Vinyl pouch, rubber straps', kg: 0.6, desc: 'Owner’s tool kit in a vinyl pouch strapped to the rear fender behind the seat.', spec: '' });

  // licence-plate holder hanging from the tail-light stay, plate low behind the silencer
  const npb = G('plateBracket');
  const stay = plate(filletPolygon([[-0.33, 1.02], [-0.355, 1.028], [-0.392, 0.79], [-0.398, 0.772], [-0.378, 0.772], [-0.37, 0.8]], 0.006, 3), 0.05, { material: blackPP, bevel: 0.002 });
  npb.add(stay);
  const np = numberPlate({ w: 0.178, h: 0.102, text: 'XR 650L', material: M.blackPlastic });
  np.position.set(-0.4, 0.86, 0); np.rotation.z = -0.17;
  npb.add(np);
  part('licence_plate', 'Licence plate & bracket', 'bodywork', merged(npb), { ex: [-0.68, 0.1, 0], d: 0.05, mat: 'Plastic bracket, aluminium plate', kg: 0.35, desc: 'Plate holder hanging off the tail-light stay.', spec: '' });

  // ═══ FRONT FENDER (high-mount, on the lower triple clamp) ═════════════════
  // centreline + skirt depth checked against the calibrated 2024 press photo (tip ≈ (1.68, 0.79); side skirts
  // ≈ 4–5 cm deep over the wheel, shallower toward the tip)
  const ffW = [[1.02, 0.872], [1.12, 0.912], [1.25, 0.93], [1.39, 0.922], [1.51, 0.895], [1.605, 0.85], [1.676, 0.79]];
  const ffPts = ffW.map(([x, y]) => K.toSteer(V(x, y, 0)).toArray());
  const ffr = shell(ffPts, { width: [0.085, 0.13, 0.15, 0.152, 0.145, 0.125, 0.095], crown: 0.026, lip: [0.02, 0.034, 0.042, 0.04, 0.034, 0.024, 0.013], lipWidth: 0.34, thickness: 0.004, up: [0, 1, 0], material: fenderFMat, samples: 56 });
  const ffG = G('frontFender', ffr);
  // fender bolts under the clamp
  for (const [dx, dz] of [[-0.025, -0.035], [-0.025, 0.035], [0.035, -0.035], [0.035, 0.035]]) {
    const b = lathe([[0, 0], [0.007, 0], [0.007, 0.004], [0.005, 0.006], [0, 0.006]], { material: M.zincBolt, segments: 12 });
    const p = K.toSteer(V(1.11 + dx, 0.912, 0));
    b.position.set(p.x, p.y + 0.003, dz);
    ffG.add(b);
  }
  part('front_fender', 'Front fender (high-mount)', 'bodywork', merged(ffG), { parent: steer, ex: [0.48, 0.18, 0], d: 0, mat: 'Polypropylene', kg: 0.6, desc: 'Motocross-style high fender bolted under the lower triple clamp — mud cannot pack between it and the tyre.', spec: '4 bolts' });

  // ═══ HEADLIGHT COWL / NUMBER BOARD ════════════════════════════════════════
  // steer-local (x = ahead of the steering axis, y = up the axis). Front face ≈ 0.19–0.21 ahead of the axis,
  // top ≈ 1.25 m, wrapping back around the headlight with deep side flanks.
  // front face modelled in (u = lateral, v = up the steering axis) with a rectangular cut-out for the headlight,
  // deep wrapped flanks and moulded rolled edges; face leans back ≈16° from vertical (photo / OEM drawing).
  const cowlZ = (u, v) => 0.128 + 0.2 * v + 0.01 * (1 - (u / 0.12) ** 2) - 0.026 * Math.pow(Math.abs(u) / 0.116, 4) - 0.012 * sstep(0.2, 0.258, v);
  const cowlOut = [[0, 0.022], [0.06, 0.026], [0.092, 0.045], [0.108, 0.08], [0.115, 0.14], [0.11, 0.2], [0.09, 0.238], [0.05, 0.252], [0, 0.256], [-0.05, 0.252], [-0.09, 0.238], [-0.11, 0.2], [-0.115, 0.14], [-0.108, 0.08], [-0.092, 0.045], [-0.06, 0.026]];
  const cowlHole = roundedRectPoints2(0.15, 0.094, 0.016).map(([x, y]) => [x, y + 0.118]);
  const cowl = holedPanel({ outline: cowlOut, hole: cowlHole, zFn: cowlZ, material: cowlMat, name: 'cowl', roll: 0.006, flange: 0.014, holeRoll: 0.005, holeFlange: 0.02 });
  cowl.rotation.y = Math.PI / 2; // (u, v, w) → steer-local (x = w forward, y = v, z = −u)
  const cowlG = G('cowl', cowl);
  // black inner housing behind the light
  const back = plate(filletPolygon([[0.06, 0.03], [0.1, 0.03], [0.13, 0.225], [0.07, 0.215]], 0.012, 4), 0.17, { material: blackPP, bevel: 0.004 });
  cowlG.add(back);
  // side flanks: the real cowl is box-like from the side (≈ 12 cm deep, press photo) — moulded wings carry the face
  // back to just ahead of the fork tubes (tubes at x 0.045 ± 0.022 steer-local) and are strapped to them.
  const flankOut = [[0.074, 0.036], [0.09, 0.03], [0.106, 0.032], [0.112, 0.06], [0.128, 0.14], [0.142, 0.21], [0.145, 0.235], [0.13, 0.25], [0.105, 0.25], [0.092, 0.215], [0.082, 0.13]];
  const flankZ = (x, y) => 0.103 + 0.008 * sstep(0.08, 0.13, x) + 0.003 * Math.sin(clamp((y - 0.03) / 0.22, 0, 1) * Math.PI);
  for (const s of [-1, 1]) {
    let fl = outlinePanel({ outline: flankOut, zFn: flankZ, center: [0.105, 0.14], material: cowlMat, name: 'cowlFlank', n: 72, rings: 8, roll: 0.005, flange: 0.008 });
    if (s < 0) fl = mirrorZ(fl);
    cowlG.add(fl);
    // rubber strap to the fork tube
    const st = roundedBox(0.03, 0.022, 0.012, 0.004, { material: M.rubber });
    st.position.set(0.068, 0.2, s * 0.1);
    cowlG.add(st);
  }
  part('headlight_cowl', 'Headlight cowl / front number board', 'bodywork', cowlG, { parent: steer, ex: [0.6, 0.5, 0], d: 0, mat: 'Polypropylene', kg: 0.45, desc: 'Number-board style headlight shroud mounted to the fork tubes; turns with the bars.', spec: '' });
  const hl = headlight({ shape: 'rect', w: 0.15, h: 0.095, depth: 0.07, shellMaterial: M.blackPlastic, bezelMaterial: M.blackPlastic });
  const hlL = V(cowlZ(0, 0.118) - 0.012, 0.118, 0);
  hl.position.copy(hlL); hl.rotation.z = -Math.atan(0.2);
  part('headlight', 'Headlight (rectangular H4)', 'electrical', hl, { parent: steer, ex: [0.78, 0.42, 0], d: 0.05, mat: 'Glass lens, steel reflector', kg: 0.6, desc: 'Rectangular 60/55 W H4 halogen headlight in the cowl.', spec: K.specs.electrical.headlight });
  K.headlightW = V(hlL.x * Math.cos(K.rake) - hlL.y * Math.sin(K.rake), hlL.x * Math.sin(K.rake) + hlL.y * Math.cos(K.rake), 0).add(K.steerO);

  // ═══ ENGINE GUARD (skid pipe) ═════════════════════════════════════════════
  // OEM: separate tubular skid pipe under the crankcase (50360-MY6-670), looping up in front of the engine.
  const skG = G('skidPipe');
  for (const s of [-1, 1]) skG.add(bentTube([[0.585, 0.345, s * 0.072], [0.62, 0.33, s * 0.074], [0.88, 0.338, s * 0.074], [0.935, 0.37, s * 0.07], [0.952, 0.45, s * 0.055], [0.94, 0.5, s * 0.04]], 0.011, { bendRadius: 0.035, material: K.frameMat }));
  for (const x of [0.66, 0.86]) skG.add(at(lathe([[0, -0.074], [0.008, -0.074], [0.008, 0.074], [0, 0.074]], { axis: 'z', material: K.frameMat, segments: 12 }), x, 0.332, 0));
  part('skid_plate', 'Engine guard (skid pipe)', 'bodywork', merged(skG), { ex: [0.05, -0.28, 0], d: 0.05, mat: 'Steel tube, silver', kg: 1.0, desc: 'Tubular guard under the crankcase that loops up in front of the engine — the XR650L’s stock “skid pipe”.', spec: 'Ø22 mm tube' });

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
  const fl = tube([[0.724, 0.843, -0.07], [0.70, 0.815, -0.062], [0.66, 0.79, -0.055], carb.position.clone().add(V(-0.01, -0.03, -0.045)).toArray()], 0.0045, { material: plastic('#202020', { roughness: 0.5 }) });
  part('fuel_line', 'Fuel line', 'fuel', fl, { ex: [-0.15, 0.35, -0.3], d: 0.15, mat: 'Fuel-rated rubber hose', kg: 0.04, desc: 'Gravity feed from the petcock to the float bowl.', spec: '' });
  // throttle cables (bar → carb pulley, right side) and choke cable
  const pw = carb.position.clone().add(rot(V(0.004, 0.006, 0)));
  const gR = K.gripRightW;
  const tc = G('throttleCables',
    cable([[gR.x + 0.03, gR.y - 0.02, gR.z - 0.15], [1.0, 1.08, 0.2], [0.93, 0.96, 0.13], [0.76, 0.88, 0.085], [pw.x + 0.02, pw.y + 0.04, 0.05]], { adjuster: true }),
    cable([[gR.x + 0.035, gR.y - 0.025, gR.z - 0.14], [1.01, 1.07, 0.18], [0.94, 0.95, 0.11], [0.77, 0.875, 0.075], [pw.x + 0.03, pw.y + 0.02, 0.048]], {}));
  part('throttle_cables', 'Throttle cables (pull & return)', 'fuel', merged(tc), { ex: [0.0, 0.5, 0.35], d: 0.15, mat: 'Steel inner, PTFE-lined outer', kg: 0.1, desc: 'Push-pull pair from the twist grip to the carb throttle pulley.', spec: '' });
  const gL = K.gripLeftW;
  const ch = cable([[gL.x + 0.03, gL.y - 0.03, gL.z + 0.2], [1.0, 1.05, -0.17], [0.92, 0.94, -0.12], [0.76, 0.875, -0.085], [carb.position.x - 0.01, carb.position.y + 0.0, -0.06]], {});
  part('choke_cable', 'Choke (enricher) cable', 'fuel', merged(ch), { ex: [0.0, 0.5, -0.35], d: 0.15, mat: 'Steel inner, plastic outer', kg: 0.04, desc: 'From the bar-mounted choke lever to the carb starter (enricher) valve.', spec: '' });

  // exhaust (OEM layout, 2024 press photo + OM drawing): both headers leave the front of the RFVC head, drop in front
  // of the barrel, turn back along the right side at the cylinder base under a black perforated guard, merge behind
  // the cylinder and run into the long silencer hidden behind the right side cover; only its black tail shows behind
  // the cover, ending at ≈ (−0.27, 0.835).
  const [pR, pL] = K.exhaustPorts[0].pos.z > 0 ? K.exhaustPorts : [K.exhaustPorts[1], K.exhaustPorts[0]];
  const col = V(0.625, 0.646, 0.152);
  // 2009-on bikes (press photos 2022/2024) have matt-black heat-painted headers and link pipe; the 1990s red bike
  // (1993 photo) still had bare stainless headers with heat tint.
  const blackPipes = scheme.kind !== 'red';
  const pipeMat = blackPipes ? powder('#1a1b1c', { roughness: 0.62 }) : null;
  const pipeOpt = blackPipes ? { tint: false, material: pipeMat } : { tint: true, tintLength: 0.32 };
  const hR = headerPipe([pR.pos, pR.pos.clone().addScaledVector(pR.dir, 0.04), V(0.93, 0.66, 0.06), V(0.938, 0.632, 0.118), V(0.885, 0.622, 0.152), V(0.77, 0.632, 0.156), V(0.68, 0.645, 0.154), col], 0.0185, { bendRadius: 0.035, ...pipeOpt });
  const hL = headerPipe([pL.pos, pL.pos.clone().addScaledVector(pL.dir, 0.04), V(0.935, 0.66, -0.035), V(0.958, 0.6, 0.015), V(0.94, 0.583, 0.1), V(0.875, 0.586, 0.155), V(0.76, 0.597, 0.158), V(0.68, 0.618, 0.156), col.clone().add(V(0.0, -0.008, 0.0))], 0.0185, { bendRadius: 0.035, ...pipeOpt });
  part('header_pipe_right', 'Header pipe — right port', 'exhaust', merged(hR), { ex: [0.3, 0.0, 0.28], d: 0.1, mat: blackPipes ? 'Steel, matt-black heat-resistant paint' : 'Stainless steel (heat-tinted)', kg: 0.7, desc: 'One of the two RFVC exhaust headers; it curves down the front of the barrel and back along the right side.', spec: '≈ 38 mm OD' });
  part('header_pipe_left', 'Header pipe — left port', 'exhaust', merged(hL), { ex: [0.36, -0.06, 0.22], d: 0.1, mat: blackPipes ? 'Steel, matt-black heat-resistant paint' : 'Stainless steel (heat-tinted)', kg: 0.75, desc: 'Left-port header crossing under the front of the engine to run back beside the right one.', spec: '≈ 38 mm OD' });
  const sil0 = V(0.445, 0.655, 0.145);
  const colm = loft([{ pos: [col.x + 0.035, col.y - 0.004, col.z], w: 0.04, top: 0.034, bottom: 0.034, n: 2 }, { pos: [col.x - 0.02, col.y, col.z], w: 0.046, top: 0.028, bottom: 0.028, n: 2 }, { pos: [col.x - 0.05, col.y + 0.002, col.z], w: 0.046, top: 0.024, bottom: 0.024, n: 2 }], { material: pipeMat ?? M.stainless, samples: 10, ring: 24, capLength: [0.012, 0.004] });
  const mid = bentTube([col.clone().add(V(-0.045, 0.002, 0)), V(0.53, 0.652, 0.15), sil0], 0.022, { bendRadius: 0.06, material: pipeMat ?? M.stainless });
  part('exhaust_collector', 'Collector & mid-pipe', 'exhaust', merged(G('mid', mid, colm)), { ex: [0.15, 0.0, 0.42], d: 0.12, mat: 'Stainless steel', kg: 1.1, desc: '2-into-1 collector behind the cylinder and the short link pipe into the silencer.', spec: '' });
  // black perforated guard over both pipes (press photo: x 0.56–0.945, ≈ 6.5 cm tall, dipping ≈ 4 cm toward the
  // front; three staggered rows of ≈ 13 mm holes), curved around the pipes, on three stand-offs
  {
    const L = 0.39, Hh = 0.066, holes = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 11 - (r % 2); i++) holes.push(circlePoints(0.0066, 16, -L / 2 + 0.03 + i * 0.033 + (r % 2) * 0.0165, (r - 1) * 0.0185));
    const g = plateGeometry(roundedRectPoints2(L, Hh, 0.024), 0.0016, { holes, bevel: 0.0005 });
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { const y = pa.getY(i), x = pa.getX(i); pa.setZ(i, pa.getZ(i) - (y * y) / (2 * 0.045) - 0.012 * Math.pow(Math.abs(x) / (L / 2), 4)); }
    pa.needsUpdate = true; g.computeVertexNormals();
    const guard = mesh(g, powder('#1b1c1e', { roughness: 0.55 }), 'guard');
    const hg = G('heatGuard', guard);
    for (const x of [-0.15, 0.0, 0.15]) hg.add(at(lathe([[0, 0], [0.006, 0], [0.006, 0.004], [0.0045, 0.0055], [0, 0.0055]], { axis: 'z', material: M.zincBolt, segments: 12 }), x, 0, 0.0008));
    hg.position.set(0.753, 0.614, 0.181); hg.rotation.z = Math.atan2(-0.04, 0.38);
    part('exhaust_heat_shield', 'Exhaust heat guard (perforated)', 'exhaust', merged(hg), { ex: [0.12, 0.08, 0.56], d: 0.15, mat: 'Black-painted steel', kg: 0.3, desc: 'Perforated guard over both header pipes where they cross the right side of the engine — protects the rider’s right leg.', spec: '' });
  }
  // silencer: long oval can angled up to the tail (front under the right side cover), separate tail pipe + end cap
  const mufMat = powder('#1d1e20', { roughness: 0.48 });
  const sAx = V(-0.13, 0.828, 0.124), sFr = V(0.4, 0.672, 0.136);
  const muf = loft([
    { pos: [sil0.x - 0.01, sil0.y + 0.002, sil0.z], w: 0.046, top: 0.023, bottom: 0.023, n: 2 },
    { pos: [sFr.x, sFr.y, sFr.z], w: 0.076, top: 0.05, bottom: 0.05, n: 2.3 },
    { pos: [0.3, 0.697, 0.129], w: 0.088, top: 0.056, bottom: 0.068, n: 2.5 },
    { pos: [0.08, 0.762, 0.126], w: 0.09, top: 0.062, bottom: 0.066, n: 2.5 },
    { pos: [-0.06, 0.81, 0.123], w: 0.088, top: 0.062, bottom: 0.058, n: 2.5 },
    { pos: [sAx.x, sAx.y, sAx.z], w: 0.082, top: 0.05, bottom: 0.054, n: 2.4 },
  ], { material: mufMat, samples: 40, ring: 40, capLength: [0.004, 0.018], caps: 'round' });
  // tail pipe (Ø ≈ 68 mm black outer sleeve) + end cap with the spark-arrester screen bolt
  const tpL = 0.14, tpA = -0.04;
  const tp = lathe([[0.0, -0.012], [0.03, -0.012], [0.034, 0.0], [0.034, tpL], [0.031, tpL + 0.004], [0.0, tpL + 0.004]], { axis: 'x', material: mufMat, segments: 36 });
  tp.position.set(sAx.x + 0.004, 0.833, sAx.z); tp.rotation.set(0, Math.PI, 0); void tpA;
  const capTip = V(sAx.x - tpL - 0.002, 0.833 + Math.sin(-tpA) * tpL * 0.0, sAx.z);
  const silG = G('silencer', muf, tp);
  for (const x of [0.05, -0.08]) silG.add(at(roundedBox(0.03, 0.024, 0.04, 0.005, { material: M.blackSteel }), x, (x > 0 ? 0.758 : 0.805) + 0.065, 0.11));
  K.exhaustOutletW = capTip.clone();
  // stock exhaust geometry for the configurator exhaust slot (xr650l/slots.js), bike-root space
  K.exhaustGeom = {
    ports: [pR, pL].map((p) => ({ pos: p.pos.clone(), dir: p.dir.clone() })),
    headerRight: (hR.userData.path || []).map((p) => p.clone()), headerLeft: (hL.userData.path || []).map((p) => p.clone()),
    collector: col.clone(), slipJoint: sil0.clone(), canAxisEnd: sAx.clone(), canFront: sFr.clone(), outlet: capTip.clone(),
    midPath: [col.clone().add(V(-0.045, 0.002, 0)), V(0.53, 0.652, 0.15), sil0.clone()],
    headerR: 0.0185, midR: 0.022, blackPipes, pipeMat,
    rearBracket: V(-0.08, 0.87, 0.11), frontBracket: V(0.05, 0.823, 0.11),
  };
  part('silencer', 'Silencer (muffler)', 'exhaust', merged(silG), { ex: [-0.35, 0.1, 0.5], d: 0.1, mat: 'Black-painted steel shell', kg: 3.6, desc: 'Long EPA-quiet silencer tucked behind the right side cover and under the rear fender, angled up to the tail; only the black tail pipe shows.', spec: 'USFS-approved spark arrester' });
  const arr = G('arrestor',
    at(lathe([[0, 0], [0.031, 0], [0.031, 0.004], [0.022, 0.006], [0.014, 0.006], [0.014, 0.012], [0, 0.012]], { axis: 'x', material: M.blackCastAlu, segments: 32 }), 0, 0, 0, 0, Math.PI, 0),
    at(lathe([[0, 0], [0.0085, 0], [0.0085, 0.003], [0.005, 0.006], [0, 0.006]], { axis: 'x', material: M.zincBolt, segments: 12 }), -0.012, 0.0, 0.0, 0, Math.PI, 0));
  arr.position.copy(capTip).add(V(0.003, 0, 0));
  part('spark_arrestor', 'Spark arrester end cap', 'exhaust', merged(arr), { ex: [-0.62, 0.15, 0.5], d: 0.12, mat: 'Steel, removable screen', kg: 0.15, desc: 'Removable USFS-approved spark-arrester screen in the tail pipe.', spec: '' });
  const ec = G('clamps');
  const c1 = exhaustClamp({ dia: 0.047 }); c1.position.copy(sil0); c1.quaternion.setFromUnitVectors(V(0, 0, 1), V(-1, 0.1, 0).normalize()); ec.add(c1);
  const c2 = exhaustClamp({ dia: 0.044 }); c2.position.copy(col.clone().add(V(-0.04, 0.002, 0))); c2.quaternion.setFromUnitVectors(V(0, 0, 1), V(1, 0, 0)); ec.add(c2);
  part('exhaust_clamps', 'Exhaust clamps', 'exhaust', merged(ec), { ex: [0.0, 0.05, 0.62], d: 0.15, mat: 'Stainless steel', kg: 0.1, desc: 'Band clamps at the collector and silencer slip joints.', spec: '' });

  // oil lines: frame tank ⇄ engine (dry sump) + filler/dipstick cap
  const lm = M.steel;
  const feed = G('oilFeed', tube([[0.935, 0.49, 0.0], [0.932, 0.465, 0.01], [0.91, 0.462, 0.025], [0.9, 0.465, 0.03]], 0.0055, { material: lm }), tube([[0.9, 0.465, 0.03], [0.888, 0.465, 0.03]], 0.0075, { material: M.rubber }));
  part('oil_feed_line', 'Oil feed line (frame tank → pump)', 'cooling', merged(feed), { ex: [0.3, -0.25, 0.3], d: 0.15, mat: 'Steel pipe, rubber joint', kg: 0.15, desc: 'Carries oil from the bottom of the frame downtube to the feed side of the oil pump.', spec: '' });
  const ret = G('oilReturn', tube([[0.878, 0.525, 0.04], [0.915, 0.545, 0.044], [0.968, 0.61, 0.044], [0.997, 0.75, 0.036], [1.03, 0.86, 0.026]], 0.0055, { material: lm }));
  part('oil_return_line', 'Oil return line (scavenge → frame)', 'cooling', merged(ret), { ex: [0.36, -0.1, 0.32], d: 0.15, mat: 'Steel pipe', kg: 0.15, desc: 'Scavenge oil goes back up to the top of the frame reservoir.', spec: '' });
  const hp = K.headFront;
  const hop = tube([[0.82, 0.49, 0.146], [0.83, 0.56, 0.12], [hp.x - 0.02, hp.y - 0.04, 0.1], [hp.x - 0.04, hp.y + 0.0, 0.075]], 0.004, { material: M.steel });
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
  const loom = wireLoom([[1.06, 0.98, 0.035], [0.97, 0.955, 0.032], [0.8, 0.925, 0.03], [0.62, 0.9, 0.05], [0.44, 0.89, 0.07], [0.22, 0.875, 0.065], [0.04, 0.89, 0.03], [-0.2, 0.935, 0.02], [-0.32, 0.955, 0.0]], { wires: 5 });
  part('wiring_loom', 'Main wiring loom', 'electrical', merged(loom), { ex: [0, 0.3, 0.25], d: 0.15, mat: 'PVC-insulated copper, tape', kg: 0.9, desc: 'Main harness from the headlight/cockpit along the frame spine to the electrics under the seat and the tail light.', spec: '' });
  const ht = tube([K.plugTop.toArray(), [K.plugTop.x - 0.03, K.plugTop.y + 0.03, 0.05], [0.72, 0.875, 0.06], [0.7, 0.872, 0.055]], 0.0035, { material: M.wire });
  part('ht_lead', 'HT lead', 'electrical', ht, { ex: [0.1, 0.4, 0.42], d: 0.2, mat: 'Silicone-insulated carbon core', kg: 0.03, desc: 'High-tension lead from the coil to the plug cap.', spec: '' });
  // tail light + rear signals
  const tl = tailLight({ w: 0.11, h: 0.058, d: 0.05 });
  tl.position.set(-0.362, 1.03, 0);
  K.tailLightW = tl.position.clone();
  part('tail_light', 'Tail / brake light', 'electrical', merged(tl), { ex: [-0.62, 0.2, 0], d: 0.1, mat: 'Polycarbonate lens', kg: 0.3, desc: 'Square tail/stop light under the up-swept fender tip, above the hanging licence-plate holder.', spec: '12 V 21/5 W' });
  for (const s of [-1, 1]) {
    let ts = turnSignal({ facing: 'rear', stalk: 0.05, dia: 0.036 });
    if (s < 0) ts = mirrorZ(ts);
    ts.position.set(-0.095, 0.955, s * 0.072);
    part(`turn_signal_rear_${sideName(s)}`, `Rear turn signal — ${sideName(s)}`, 'electrical', merged(ts), { ex: [-0.55, 0.22, s * 0.25], d: 0.12, mat: 'Amber lens, rubber stalk', kg: 0.08, desc: 'Flexible-stalk indicator (survives a tip-over).', spec: '12 V 10 W' });
  }
  // front signals on the cowl sides (steer node)
  for (const s of [-1, 1]) {
    let ts = turnSignal({ facing: 'front', stalk: 0.04, dia: 0.036 });
    if (s < 0) ts = mirrorZ(ts);
    ts.position.set(0.118, 0.115, s * 0.1); ts.rotation.z = -K.rake;
    part(`turn_signal_front_${sideName(s)}`, `Front turn signal — ${sideName(s)}`, 'electrical', merged(ts), { parent: model.rig.steer, ex: [0.65, 0.3, s * 0.35], d: 0.12, mat: 'Amber lens, rubber stalk', kg: 0.08, desc: 'Front indicator on a rubber stalk beside the headlight cowl.', spec: '12 V 10 W' });
  }
}

// ═══ COCKPIT (handlebar, controls, instruments) ══════════════════════════════
export function buildCockpit(K) {
  const { part, model, scheme } = K;
  const steer = model.rig.steer;
  const hbN = model.node('handlebar', steer, K.barCenterL.toArray());
  hbN.rotation.z = -K.rake + 0.38; // bar rolled back in the clamps: grip ends ≈ 0.11 m behind the clamp (OEM drawing)
  const hb = handlebar({ width: 0.83, rise: 0.095, sweep: 0.12, dia: 0.0222, crossbar: false, endLength: 0.2, material: M.blackSteel });
  const bar = take(hb, ['bar'], 'bar');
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
  mountPart(throttleHousing(), 'right', 0.161, 0, 'throttle_housing', 'Throttle housing', 'controls', { mat: 'Plastic', kg: 0.08, desc: 'Twist-grip housing with pull/return cable outlets.', spec: '' }, [0.3, 0.75, 0.36]);
  const bl = lever({ type: 'brake', length: 0.17 });
  const mc = take(bl, ['masterCylinder'], 'mc');
  const blO = hb.mount(bl, 'right', 0.175, -36); hb.remove(blO);
  const mcO = hb.mount(mc, 'right', 0.175, -36); hb.remove(mcO);
  part('front_brake_lever', 'Front brake lever', 'controls', blO, { parent: hbN, ex: [0.42, 0.72, 0.36], d: 0.12, mat: 'Forged aluminium', kg: 0.1, desc: 'Right-hand lever for the front disc.', spec: '' });
  part('front_master_cylinder', 'Front brake master cylinder', 'brakes', mcO, { parent: hbN, ex: [0.32, 0.82, 0.32], d: 0.12, mat: 'Cast aluminium, integral reservoir', kg: 0.3, desc: 'Bar-mounted master cylinder with sight glass.', spec: '11 mm bore' });
  K.brakeBlade = blO.getObjectByName('blade');
  const cl = lever({ type: 'clutch', length: 0.175 });
  const clO = mountPart(cl, 'left', 0.145, -36, 'clutch_lever', 'Clutch lever & perch', 'controls', { mat: 'Forged aluminium, cast perch', kg: 0.18, desc: 'Cable clutch lever with barrel adjuster and starter-interlock switch.', spec: '' }, [0.42, 0.72, -0.36]);
  K.clutchBlade = clO.getObjectByName('blade');
  mountPart(switchHousing({ buttons: 3 }), 'left', 0.208, 0, 'switch_left', 'Left switchgear (lights / horn / indicators)', 'controls', { mat: 'Plastic', kg: 0.15, desc: 'Dip switch, horn button and turn-signal switch.', spec: '' }, [0.3, 0.82, -0.32]);
  mountPart(switchHousing({ buttons: 2, width: 0.034 }), 'right', 0.226, 0, 'switch_right', 'Right switchgear (start / kill)', 'controls', { mat: 'Plastic', kg: 0.1, desc: 'Engine stop switch and electric-start button.', spec: '' }, [0.3, 0.82, 0.3]);
  const chk = G('choke', at(roundedBox(0.02, 0.02, 0.016, 0.004, { material: M.blackPlastic }), 0.0, 0.018, 0.0), at(roundedBox(0.032, 0.006, 0.008, 0.002, { material: M.blackPlastic }), 0.018, 0.03, 0.0));
  mountPart(chk, 'left', 0.225, 0, 'choke_lever', 'Choke lever', 'controls', { mat: 'Plastic', kg: 0.03, desc: 'Bar-mounted enricher lever.', spec: '' }, [0.3, 0.85, -0.25]);
  for (const s of [-1, 1]) {
    // black stalk (press photo), rounded-rectangle head toed in so the glass looks back past the rider's elbow
    const m = mirror({ shape: 'rect', stemLength: 0.175, headW: 0.105, headH: 0.08, stemMaterial: M.blackSteel });
    const mh = m.getObjectByName('head');
    if (mh) mh.rotation.y = -0.42;
    mountPart(m, s < 0 ? 'left' : 'right', 0.165, s * -40, `mirror_${sideName(s)}`, `Mirror — ${sideName(s)}`, 'controls', { mat: 'Plastic housing, glass, steel stem', kg: 0.2, desc: 'Road-legal mirror on a long stalk.', spec: '' }, [0.25, 0.95, s * 0.5]);
  }
  model.root.updateMatrixWorld(true);
  K.gripRightW = hbN.localToWorld(hb.userData.ends.right.pos.clone());
  K.gripLeftW = hbN.localToWorld(hb.userData.ends.left.pos.clone());
  K.mcFrontL = steer.worldToLocal(mcO.localToWorld(V(0.022, -0.02, -0.04)));
  if (scheme.accessories) {
    for (const s of [-1, 1]) {
      const hgG = knuckleGuardShell();
      mountPart(hgG, s < 0 ? 'left' : 'right', 0.0, 0, `handguard_${sideName(s)}`, `Handguard — ${sideName(s)} (accessory)`, 'bodywork', { mat: 'Polypropylene', kg: 0.2, desc: 'Aftermarket hand guard as on the reference bike.', spec: '' }, [0.4, 0.8, s * 0.55]);
    }
  }
  // instruments: speedometer + indicator console + key switch, on a bracket on the top clamp
  const gN = G('gauges');
  const sp = gauge({ dia: 0.088, kind: 'speedo', max: 85, depth: 0.05, faceMaterial: speedoFace() });
  const nW = V(-0.62, 0.78, 0).normalize();
  const nL = nW.clone().applyAxisAngle(V(0, 0, 1), -K.rake);
  const upL = V(0.78, 0.62, 0).normalize().applyAxisAngle(V(0, 0, 1), -K.rake);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(upL, nL).normalize(), upL, nL));
  const spHouse = roundedBox(0.112, 0.1, 0.036, 0.014, { material: M.blackPlastic });
  spHouse.position.z = -0.026;
  const spW = G('speedoW', sp, spHouse);
  spW.position.set(0.055, K.clampGap + 0.09, -0.012); spW.quaternion.copy(q);
  part('speedometer', 'Speedometer (mph / km/h, odometer)', 'controls', spW, { parent: steer, ex: [0.35, 0.95, 0], d: 0.12, mat: 'Plastic case, glass, mechanical drive', kg: 0.4, desc: 'Cable-driven analogue speedometer (0–85 mph) with odometer and resettable trip — no tachometer on the XR650L.', spec: '0–85 mph / 0–140 km/h' });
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
  const cc = cable([[K.gripLeftW.x + 0.04, K.gripLeftW.y - 0.03, K.gripLeftW.z + 0.15], [1.06, 1.06, -0.1], [1.05, 0.99, 0.06], [0.93, 0.9, 0.1], [0.8, 0.76, 0.115], [0.72, 0.7, 0.112], [0.67, 0.6, 0.11], [lw.x + 0.015, lw.y + 0.04, lw.z]], {});
  part('clutch_cable', 'Clutch cable', 'controls', merged(cc), { ex: [0.1, 0.4, 0.45], d: 0.15, mat: 'Steel inner, lined outer', kg: 0.08, desc: 'From the left lever to the clutch lifter arm.', spec: '' });
}

function roundedRectPoints2(w, h, r) {
  const pts = [];
  const c = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, 1.5 * Math.PI]];
  for (const [x, y, a0] of c) for (let i = 0; i <= 5; i++) { const a = a0 + (i / 5) * (Math.PI / 2); pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return pts;
}
