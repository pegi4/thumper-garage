// Honda XR650L — chassis: steel semi-double-cradle frame (oil-tank downtube/backbone), bolt-on subframe,
// 43 mm Showa leading-axle fork, aluminium Pro-Link swingarm + piggyback shock, 21/18 wire wheels, disc brakes.
import * as THREE from 'three';
import {
  bentTube, tube, plate, lathe, roundedBox, roundedHull, circlePoints, plateGeometry, latheGeometry, GeoBuilder,
  forkLeg, tripleClamp, swingarmBox, shock, linkPlate, dogbone, spokeWheel, brakeDisc, caliper, sprocket,
  chainGuide, mirrorZ, placeOnCircle, bolt, nut, hose, footpeg, brakePedal, shiftLever, sidestand, filletPolygon,
} from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, G, at, take, merged, mesh, wrap, DEG, tubeGeo } from './util.js';

// ═══ FRAME ═══════════════════════════════════════════════════════════════════
export function buildFrame(K) {
  const { part } = K;
  const fm = K.frameMat;
  const axisPt = K.axisPt;
  // steering head
  const h0 = axisPt(0.712), h1 = axisPt(0.888);
  const head = lathe([[0.019, 0], [0.028, 0], [0.028, 0.012], [0.026, 0.016], [0.026, 0.16], [0.028, 0.164], [0.028, 0.176], [0.019, 0.176], [0.019, 0]], { closed: true, material: fm, segments: 32 });
  head.position.copy(h0); head.quaternion.setFromUnitVectors(V(0, 1, 0), h1.clone().sub(h0).normalize());
  part('steering_head', 'Steering head tube', 'frame', head, { ex: [0.1, 0.25, 0], d: 0.05, mat: 'Steel tube, pressed bearing cups', kg: 0.8, desc: 'Head tube carrying the taper-roller steering bearings; sets the 27° rake.', spec: `${K.rakeDeg}° rake, ${K.trailMm} mm trail` });

  // backbone (main top tube) — part of the dry-sump oil reservoir together with the downtube
  const bb = bentTube([[1.012, 1.06, 0], [0.9, 0.955, 0], [0.72, 0.893, 0], [0.6, 0.872, 0]], 0.022, { bendRadius: 0.16, material: fm });
  part('frame_backbone', 'Frame backbone (main spine)', 'frame', bb, { ex: [0, 0.32, 0], d: 0.05, mat: 'Steel tube (STKM), silver paint', kg: 2.4, desc: 'Large-diameter spine from the steering head over the engine; on the XR650L it is part of the frame oil reservoir.', spec: '≈ 45 mm OD' });
  // oil-tank downtube
  const dt = bentTube([[1.032, 0.975, 0], [1.0, 0.72, 0], [0.935, 0.5, 0]], 0.026, { bendRadius: 0.3, material: fm });
  const dtCap = lathe([[0, 0], [0.027, 0], [0.027, 0.01], [0, 0.012]], { material: fm, segments: 24 });
  dtCap.position.set(0.935, 0.5, 0); dtCap.rotation.z = Math.PI;
  const dtg = G('downtube', dt, dtCap);
  part('frame_downtube', 'Front downtube / oil tank', 'frame', merged(dtg), { ex: [0.28, 0.1, 0], d: 0.05, mat: 'Steel tube, internally baffled', kg: 2.2, desc: 'Single large front downtube that doubles as the dry-sump oil tank (≈2.6 L total system); splits into twin cradle rails under the engine.', spec: '≈ 52 mm OD' });
  // cradle rails (left/right)
  for (const s of [-1, 1]) {
    const rail = bentTube([[0.94, 0.53, 0], [0.918, 0.43, s * 0.05], [0.862, 0.346, s * 0.062], [0.585, 0.343, s * 0.066], [0.52, 0.385, s * 0.095], [0.5, 0.465, s * 0.108]], 0.0145, { bendRadius: 0.05, material: fm });
    part(`cradle_rail_${s < 0 ? 'left' : 'right'}`, `Cradle rail — ${s < 0 ? 'left' : 'right'}`, 'frame', rail, { ex: [0, -0.22, s * 0.2], d: 0.05, mat: 'Steel tube', kg: 1.1, desc: 'Lower cradle rail running under the crankcase from the downtube split to the pivot area.', spec: '29 mm OD' });
  }
  // rear uprights + pivot plates (left/right)
  for (const s of [-1, 1]) {
    const g = G('pivotSide');
    g.add(bentTube([[0.656, 0.88, 0], [0.636, 0.835, s * 0.07], [0.615, 0.73, s * 0.116], [0.519, 0.458, s * 0.113]], 0.0165, { bendRadius: 0.06, material: fm }));
    const pl = plate(filletPolygon([[0.462, 0.45], [0.53, 0.42], [0.55, 0.45], [0.55, 0.525], [0.5, 0.556], [0.462, 0.53]], 0.014, 4), 0.006, { holes: [{ x: K.pivot.x, y: K.pivot.y, r: 0.009 }], material: fm });
    pl.position.z = s * 0.118;
    g.add(pl);
    // drilled gusset behind the pivot, carrying the lower strut (press photo)
    const gs = plate(filletPolygon([[0.482, 0.545], [0.44, 0.575], [0.4, 0.562], [0.39, 0.5], [0.42, 0.468], [0.48, 0.468]], 0.01, 4), 0.004, { holes: [[0.41, 0.503], [0.414, 0.528], [0.42, 0.552], [0.436, 0.491], [0.438, 0.516], [0.443, 0.542], [0.462, 0.518]].map(([x, y]) => ({ x, y, r: 0.0065 })), material: fm });
    gs.position.z = s * 0.1235;
    g.add(gs);
    const boss = lathe([[0.009, -0.012], [0.022, -0.012], [0.022, 0.012], [0.009, 0.012], [0.009, -0.012]], { axis: 'z', closed: true, material: fm, segments: 24 });
    boss.position.set(K.pivot.x, K.pivot.y, s * 0.118);
    g.add(boss);
    part(`pivot_plate_${s < 0 ? 'left' : 'right'}`, `Rear upright & swingarm pivot plate — ${s < 0 ? 'left' : 'right'}`, 'frame', merged(g), { ex: [-0.05, 0.05, s * 0.3], d: 0.05, mat: 'Steel tube & pressed plate', kg: 1.4, desc: 'Rear frame upright from the backbone down to the swingarm pivot, with the pivot boss plate.', spec: '' });
  }
  // cross members: shock mount + linkage mount
  const sm = G('shockMount');
  const smC = V(K.shockTop.x + 0.012, K.shockTop.y + 0.024, 0);
  sm.add(at(lathe([[0, -0.1], [0.013, -0.1], [0.013, 0.1], [0, 0.1]], { axis: 'z', material: fm, segments: 18 }), smC.x, smC.y, 0));
  for (const s of [-1, 1]) { const p = plate(roundedHull([[smC.x, smC.y, 0.016], [K.shockTop.x, K.shockTop.y, 0.014]], null, 8), 0.005, { holes: [{ x: K.shockTop.x, y: K.shockTop.y, r: 0.006 }], material: fm }); p.position.z = s * 0.022; sm.add(p); }
  for (const s of [-1, 1]) { const p = plate(roundedHull([[smC.x, smC.y, 0.016], [0.612, 0.735, 0.012], [0.618, 0.765, 0.012]], null, 8), 0.004, { material: fm }); p.position.z = s * 0.098; sm.add(p); }
  part('shock_mount', 'Shock upper mount cross-member', 'frame', merged(sm), { ex: [0, 0.1, 0.25], d: 0.08, mat: 'Steel', kg: 0.5, desc: 'Cross tube between the rear uprights with the clevis for the Pro-Link shock’s upper eye.', spec: '' });
  const lm = G('linkMount');
  lm.add(at(lathe([[0, -0.09], [0.013, -0.09], [0.013, 0.09], [0, 0.09]], { axis: 'z', material: fm, segments: 18 }), K.linkF.x + 0.038, K.linkF.y - 0.024, 0));
  for (const s of [-1, 1]) { const p = plate(roundedHull([[K.linkF.x + 0.038, K.linkF.y - 0.024, 0.016], [K.linkF.x, K.linkF.y, 0.014]], null, 8), 0.006, { holes: [{ x: K.linkF.x, y: K.linkF.y, r: 0.005 }], material: fm }); p.position.z = s * 0.028; lm.add(p); }
  part('link_mount', 'Pro-Link frame bracket', 'frame', merged(lm), { ex: [0, -0.2, 0.25], d: 0.08, mat: 'Steel', kg: 0.35, desc: 'Lower cross-member carrying the frame end of the Pro-Link connecting rods.', spec: '' });
  // head gussets
  const gus = G('gussets');
  for (const s of [-1, 1]) {
    const p = plate(filletPolygon([[1.05, 1.04], [1.03, 0.96], [0.94, 0.955], [0.99, 1.02]], 0.01, 3), 0.004, { holes: [{ x: 1.0, y: 0.985, r: 0.012 }], material: fm });
    p.position.z = s * 0.024; gus.add(p);
    const p2 = plate(filletPolygon([[1.075, 0.96], [1.04, 0.83], [1.02, 0.83], [1.035, 0.95]], 0.006, 3), 0.004, { material: fm });
    p2.position.z = s * 0.02; gus.add(p2);
  }
  part('head_gussets', 'Steering-head gussets', 'frame', merged(gus), { ex: [0.08, 0.3, 0], d: 0.06, mat: 'Pressed steel plate', kg: 0.4, desc: 'Gusset plates bracing the head tube to the backbone and downtube.', spec: '' });
  // subframe (bolt-on)
  const sf = G('subframe');
  for (const s of [-1, 1]) {
    sf.add(bentTube([[0.615, 0.874, s * 0.05], [0.42, 0.878, s * 0.086], [0.08, 0.9, s * 0.082], [-0.16, 0.935, s * 0.05]], 0.0125, { bendRadius: 0.12, material: fm }));
    // lower strut from the pivot plate, visible below the side cover (traced from the 2024 press photo, estimate)
    sf.add(bentTube([[0.505, 0.512, s * 0.11], [0.35, 0.665, s * 0.1], [0.22, 0.82, s * 0.088], [0.16, 0.89, s * 0.084]], 0.011, { bendRadius: 0.1, material: fm }));
  }
  sf.add(at(lathe([[0, -0.08], [0.009, -0.08], [0.009, 0.08], [0, 0.08]], { axis: 'z', material: fm, segments: 14 }), 0.02, 0.905, 0));
  sf.add(at(lathe([[0, -0.058], [0.009, -0.058], [0.009, 0.058], [0, 0.058]], { axis: 'z', material: fm, segments: 14 }), -0.155, 0.933, 0));
  part('subframe', 'Rear subframe', 'frame', merged(sf), { ex: [-0.3, 0.12, 0], d: 0.08, mat: 'Steel tube, bolt-on', kg: 2.0, desc: 'Bolt-on rear subframe carrying seat, airbox, rear fender, tail light and passenger pegs.', spec: '4-point bolt-on' });
  // engine mounts (plates + through-bolts)
  const em = G('engineMounts');
  const cf = K.crankPoints.caseFront;
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[0.935, 0.53, 0.02], [cf.x - 0.01, cf.y + 0.01, 0.014], [cf.x, cf.y - 0.05, 0.014]], null, 8), 0.005, { holes: [{ x: cf.x - 0.01, y: cf.y + 0.01, r: 0.005 }, { x: cf.x, y: cf.y - 0.05, r: 0.005 }], material: fm });
    p.position.z = s * 0.079; em.add(p);
  }
  part('engine_mount_front', 'Front engine hangers', 'frame', merged(em), { ex: [0.25, -0.05, 0.1], d: 0.1, mat: 'Steel plate', kg: 0.3, desc: 'Plates between the downtube split and the front of the crankcase.', spec: 'M10 bolts' });
  const hh = G('headHangers');
  const ht = K.headMount, hx = ht.x + 0.022, hy = 0.892;
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[hx, hy, 0.014], [ht.x, ht.y, 0.014]], null, 8), 0.005, { holes: [{ x: ht.x, y: ht.y, r: 0.005 }], material: fm });
    p.position.z = s * 0.096; hh.add(p);
  }
  hh.add(at(lathe([[0, -0.098], [0.011, -0.098], [0.011, 0.098], [0, 0.098]], { axis: 'z', material: fm, segments: 16 }), hx, hy, 0));
  const bbY = 0.955 - (0.955 - 0.893) * ((0.9 - hx) / 0.18);
  hh.add(plate(roundedHull([[hx, hy, 0.012], [hx + 0.006, bbY, 0.014]], null, 8), 0.006, { material: fm }));
  part('engine_mount_upper', 'Upper engine (head) hangers', 'frame', merged(hh), { ex: [0.1, 0.38, 0.1], d: 0.1, mat: 'Steel plate', kg: 0.25, desc: 'Head-steady plates tying the cylinder head to the backbone — the engine is a stressed member.', spec: '' });
  const rm = G('rearMounts');
  const cr = K.crankPoints.rearMount;
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[cr.x, cr.y, 0.014], [0.53, 0.47, 0.014]], null, 8), 0.005, { holes: [{ x: cr.x, y: cr.y, r: 0.005 }], material: fm });
    p.position.z = s * 0.112; rm.add(p);
  }
  part('engine_mount_rear', 'Rear engine mount plates', 'frame', merged(rm), { ex: [-0.1, 0.0, 0.25], d: 0.1, mat: 'Steel plate', kg: 0.2, desc: 'Rear engine mount plates: the rear through-bolt passes the case boss inside the chain loop, ahead of the swingarm pivot.', spec: '' });
  // footpeg brackets + passenger-peg mounts + sidestand bracket
  const fb = G('pegBrackets');
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[0.526, 0.418, 0.013], [K.peg.x, K.peg.y, 0.016]], null, 8), 0.008, { material: fm });
    p.position.z = s * 0.106; fb.add(p);
  }
  part('footpeg_brackets', 'Footpeg mounting brackets', 'frame', merged(fb), { ex: [0, -0.18, 0.32], d: 0.1, mat: 'Forged steel', kg: 0.4, desc: 'Welded clevis lugs for the rider footpegs below the swingarm pivot.', spec: '' });
  const ssb = plate(roundedHull([[0.515, 0.39, 0.014], [K.standPivot.x, K.standPivot.y, 0.018]], null, 8), 0.008, { material: fm });
  ssb.position.z = -0.092;
  part('sidestand_bracket', 'Sidestand bracket', 'frame', ssb, { ex: [0, -0.2, -0.3], d: 0.1, mat: 'Forged steel', kg: 0.2, desc: 'Lug on the left cradle rail for the sidestand pivot bolt and spring.', spec: '' });
}

// ═══ FRONT END ═══════════════════════════════════════════════════════════════
export function buildFront(K) {
  const { part, model } = K;
  const steer = model.rig.steer = model.node('steer', model.root, K.steerO.toArray());
  steer.rotation.z = K.rake;
  const slider = model.rig.forkSlider = model.node('forkSlider', steer);
  const axL = K.frontAxleL; // steer-local axle
  const fw = model.rig.frontWheel = model.node('frontWheel', slider, axL.toArray());
  const legX = axL.x - K.axleLead;

  // triple clamps & stem
  const bot = tripleClamp({ kind: 'bottom', spacing: K.forkSpacing, offset: legX, tubeDia: 0.043, stemDia: 0.03, stemLength: 0.205, material: M.castAlu });
  const stem = take(bot, ['steeringStem'], 'stem');
  part('triple_clamp_lower', 'Lower triple clamp', 'front', merged(bot), { parent: steer, ex: [0.35, -0.05, 0], d: 0.12, mat: 'Forged aluminium', kg: 1.4, desc: 'Lower yoke with double pinch bolts; also carries the high-mount front fender.', spec: `${(legX * 1000).toFixed(0)} mm clamp offset` });
  part('steering_stem', 'Steering stem & bearings', 'front', merged(stem), { parent: steer, ex: [0.35, -0.28, 0], d: 0.18, mat: 'Steel stem, taper-roller bearings', kg: 0.7, desc: 'Stem pressed into the lower clamp, running in two taper-roller bearings in the head tube.', spec: '' });
  const top = tripleClamp({ kind: 'top', spacing: K.forkSpacing, offset: legX, tubeDia: 0.043, barMounts: true, barMountSpacing: 0.08, riserHeight: 0.01, barDia: 0.0222, material: M.castAlu });
  top.position.y = K.clampGap;
  const barC = top.userData.barCenter.clone().add(V(0, K.clampGap, 0));
  part('triple_clamp_upper', 'Upper triple clamp & bar mounts', 'front', merged(top), { parent: steer, ex: [0.3, 0.45, 0], d: 0.15, mat: 'Forged aluminium', kg: 0.9, desc: 'Top yoke with integral handlebar risers and clamps.', spec: '22.2 mm bar' });
  K.barCenterL = barC;
  const sn = nut({ d: 0.024, type: 'flange' });
  sn.rotation.x = -Math.PI / 2; sn.position.set(0, K.clampGap + 0.011, 0);
  part('steering_stem_nut', 'Steering stem nut', 'hardware', sn, { parent: steer, ex: [0.3, 0.55, 0], d: 0.2, mat: 'Steel', kg: 0.05, desc: 'Top nut clamping the upper yoke onto the stem.', spec: 'M24' });

  // fork legs
  K.gaiters = [];
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'left' : 'right';
    const leg = forkLeg({ innerDia: 0.043, outerDia: 0.057, length: K.forkLen, sliderLength: K.sliderLen, axleDrop: 0.11, axleOffset: K.axleLead, axleDia: 0.017, gaiter: true, caliperLugs: s < 0, side, sliderMaterial: M.castAlu });
    const pos = [legX, axL.y, s * K.forkSpacing / 2];
    const stan = leg.stanchion, sl = leg.slider, gai = leg.gaiter;
    const capM = stan.getObjectByName('cap');
    const capG = G('cap'); if (capM) capG.add(capM);
    for (const o of [stan, sl, capG]) o.position.set(...pos);
    const gw = G(`gaiter_${side}`, gai); gw.position.set(...pos);
    part(`fork_tube_${side}`, `Fork tube (stanchion) — ${side}`, 'front', stan, { parent: steer, ex: [0.22, 0.12, s * 0.26], d: 0.15, mat: 'Hard-chromed steel tube', kg: 1.6, desc: 'Ø43 mm chromed inner tube clamped in both yokes; Showa cartridge damper inside.', spec: '43 mm, 295 mm travel' });
    part(`fork_cap_${side}`, `Fork cap & air valve — ${side}`, 'front', capG, { parent: steer, ex: [0.22, 0.55, s * 0.26], d: 0.2, mat: 'Aluminium', kg: 0.1, desc: 'Top cap with the air-pressure valve and compression-damping adjuster.', spec: '16 clicks' });
    part(`fork_slider_${side}`, `Fork slider (lower leg) — ${side}`, 'front', sl, { parent: slider, ex: [0.32, -0.16, s * 0.3], d: 0.15, mat: 'Cast aluminium', kg: 1.5, desc: 'Leading-axle outer leg carrying the axle clamp' + (s < 0 ? ' and the caliper lugs.' : '.'), spec: 'Leading axle' });
    part(`fork_gaiter_${side}`, `Fork gaiter — ${side}`, 'front', gw, { parent: slider, ex: [0.27, -0.0, s * 0.36], d: 0.18, mat: 'Rubber', kg: 0.12, desc: 'Black rubber boot protecting the stanchion and seal from mud.', spec: '' });
    K.gaiters.push(gai);
  }
  // front axle + nut
  const axle = lathe([[0, -0.12], [0.0085, -0.12], [0.0085, 0.11], [0.012, 0.112], [0.012, 0.12], [0, 0.12]], { axis: 'z', material: M.steel, segments: 18 });
  part('front_axle', 'Front axle', 'front', axle, { parent: fw, ex: [0.6, -0.12, 0.45], d: 0.25, mat: 'Steel', kg: 0.45, desc: 'Ø17 mm axle clamped by pinch bolts in the leading-axle lugs.', spec: '17 mm' });
  const an = nut({ d: 0.017, type: 'flange' }); an.rotation.y = Math.PI; an.position.z = -0.118;
  part('front_axle_nut', 'Front axle nut', 'hardware', an, { parent: fw, ex: [0.6, -0.12, -0.45], d: 0.3, mat: 'Steel', kg: 0.03, desc: 'Axle nut (left).', spec: 'M17, 88 Nm' });
  return { steer, slider, fw };
}

// ═══ WHEELS ══════════════════════════════════════════════════════════════════
function splitWheel(K, wheel, node, pre, label, exBase, z) {
  const { part } = K;
  const tyre = take(wheel, ['tire'], 'tire');
  const rim = take(wheel, ['rim'], 'rim');
  const spokes = take(wheel, ['spokes', 'nipples'], 'spokes');
  const hub = take(wheel, ['hub'], 'hub');
  const locks = take(wheel, ['rimLocks'], 'rimLocks');
  const valve = take(wheel, ['valve'], 'valve');
  const ts = wheel.userData.tire;
  part(`${pre}_tire`, `${label} tyre`, 'wheels', tyre, { parent: node, ex: [exBase, 0, z.tire], d: 0.12, mat: 'Rubber compound, nylon carcass (tube type)', kg: pre === 'front' ? 4.2 : 6.8, desc: `Dual-sport ${pre} tyre with block tread for road and trail.`, spec: pre === 'front' ? K.specs.wheels.front_tire : K.specs.wheels.rear_tire });
  part(`${pre}_rim`, `${label} rim`, 'wheels', rim, { parent: node, ex: [exBase, 0, z.rim], d: 0.14, mat: 'Aluminium alloy', kg: pre === 'front' ? 1.2 : 1.5, desc: 'Drop-centre aluminium rim.', spec: pre === 'front' ? K.specs.wheels.front_rim : K.specs.wheels.rear_rim });
  part(`${pre}_spokes`, `${label} spokes & nipples`, 'wheels', merged(spokes), { parent: node, ex: [exBase, 0, z.spokes], d: 0.16, mat: 'Steel spokes, plated nipples', kg: pre === 'front' ? 0.9 : 1.1, desc: 'Cross-3 laced wire spokes.', spec: `${pre === 'front' ? K.specs.wheels.spokes_front : K.specs.wheels.spokes_rear} spokes` });
  part(`${pre}_hub`, `${label} hub`, 'wheels', hub, { parent: node, ex: [exBase, 0, z.hub], d: 0.16, mat: 'Cast aluminium, sealed bearings', kg: pre === 'front' ? 0.9 : 1.6, desc: `${label} hub with twin spoke flanges${pre === 'rear' ? ' and the cush-free sprocket mount' : ''}.`, spec: '' });
  part(`${pre}_rim_lock`, `${label} rim lock`, 'wheels', locks, { parent: node, ex: [exBase, 0.06, z.rim + 0.08], d: 0.18, mat: 'Steel & rubber', kg: 0.1, desc: 'Clamps the tyre bead to the rim to stop it creeping at low pressure.', spec: '' });
  part(`${pre}_valve_stem`, `${label} tube valve`, 'wheels', valve, { parent: node, ex: [exBase, -0.06, z.rim + 0.08], d: 0.18, mat: 'Brass & rubber', kg: 0.01, desc: 'Inner-tube valve stem.', spec: 'TR4' });
  return ts;
}

export function buildWheels(K) {
  const { model } = K;
  const rimMat = K.rimMat;
  const fwh = spokeWheel({ rimInch: 21, rimWidth: 1.6, spokes: K.specs.wheels.spokes_front ?? 32, lacing: 'cross3', hubLength: 0.14, hubDia: 0.055, tireSize: '3.00-21', knobby: true, knobPattern: 'dualsport', rimLocks: 1, valveStem: true, rimMaterial: rimMat, hubMaterial: M.castAlu, spokeMaterial: M.stainless });
  splitWheel(K, fwh, model.rig.frontWheel, 'front', 'Front', 0.62, { tire: 0.32, rim: 0.08, spokes: -0.04, hub: -0.16 });
  const rwh = spokeWheel({ rimInch: 18, rimWidth: 2.15, spokes: K.specs.wheels.spokes_rear ?? 36, lacing: 'cross3', hubLength: 0.17, hubDia: 0.06, flangeDia: 0.13, tireSize: '4.60-18', knobby: true, knobPattern: 'dualsport', rimLocks: 1, valveStem: true, rimMaterial: rimMat, hubMaterial: M.castAlu, spokeMaterial: M.stainless });
  splitWheel(K, rwh, model.rig.rearWheel, 'rear', 'Rear', -0.62, { tire: 0.32, rim: 0.08, spokes: -0.04, hub: -0.16 });
}

// ═══ REAR SUSPENSION ═════════════════════════════════════════════════════════
export function buildRear(K) {
  const { part, model } = K;
  const piv = K.pivot;
  const sw = model.rig.swingarm = model.node('swingarm', model.root, piv.toArray());
  const axRel = K.rearAxle.clone().sub(piv);
  const rw = model.rig.rearWheel = model.node('rearWheel', sw, axRel.toArray());
  const armLen = axRel.length();
  const ang = Math.atan2(-axRel.y, -axRel.x);
  const sa = swingarmBox({ length: armLen, style: 'alu', pivotWidth: 0.22, axleWidth: 0.262, height: 0.064, heightAxle: 0.058, armWidth: 0.032, braceX: 0.17, linkMount: false, chainSlider: true, axleSlot: 0.03, material: M.aluminum });
  sa.rotation.z = ang;
  const slid = take(sa, ['chainSlider'], 'chainSlider');
  const adj = take(sa, ['chainAdjusters'], 'chainAdjusters');
  // Pro-Link bracket under the arm
  const A = K.linkA.clone().sub(piv);
  const br = linkPlate({ pivots: [[A.x + 0.03, A.y + 0.045], [A.x - 0.02, A.y + 0.04], [A.x, A.y]], radius: 0.014, thickness: 0.006, double: 0.05, material: M.aluminum });
  const sag = G('swingarmAll', sa, br);
  part('swingarm', 'Swingarm (aluminium, Pro-Link)', 'rear', merged(sag), { parent: sw, ex: [-0.25, -0.22, 0], d: 0.2, mat: 'Aluminium box-section extrusion & castings', kg: 4.6, desc: 'Box-section aluminium swingarm with the Pro-Link shock-arm bracket welded underneath and snail-cam chain adjusters at the axle.', spec: `${(armLen * 1000).toFixed(0)} mm pivot–axle` });
  part('chain_slider', 'Swingarm chain slider', 'drivetrain', slid, { parent: sw, ex: [-0.2, -0.1, -0.3], d: 0.25, mat: 'Polyethylene', kg: 0.1, desc: 'Wear pad protecting the swingarm from the chain’s top run near the pivot.', spec: '' });
  part('chain_adjusters', 'Chain adjusters (L/R)', 'rear', adj, { parent: sw, ex: [-0.5, -0.12, 0], d: 0.3, mat: 'Steel', kg: 0.15, desc: 'Bolt-and-locknut axle-block adjusters at the swingarm ends.', spec: '' });
  // chain guide (lower run, near the rear sprocket)
  const cg = chainGuide({ length: 0.14, height: 0.05, gap: 0.024 });
  const cgW = G('chainGuideW', cg);
  const gx = -armLen * 0.62;
  cgW.position.set(gx * Math.cos(ang), -gx * Math.sin(ang) * -1 - 0.025, K.chainZ);
  cgW.position.set(-armLen * 0.62 * Math.cos(ang), -armLen * 0.62 * Math.sin(ang) - 0.032, K.chainZ);
  cgW.rotation.z = ang;
  part('chain_guide', 'Chain guide', 'drivetrain', merged(cgW), { parent: sw, ex: [-0.35, -0.25, -0.3], d: 0.25, mat: 'Plastic guide, steel bracket', kg: 0.2, desc: 'Keeps the lower chain run aligned with the rear sprocket.', spec: '' });
  // pivot bolt
  const pb = bolt({ d: 0.016, len: 0.29, head: 'flange' });
  pb.position.set(piv.x, piv.y, 0.145);
  part('swingarm_pivot_bolt', 'Swingarm pivot bolt', 'hardware', pb, { ex: [0, 0, 0.55], d: 0.3, mat: 'Steel', kg: 0.45, desc: 'Through-bolt for the swingarm pivot (needle bearings in the swingarm).', spec: 'M16' });
  // rear axle + nut
  const axle = lathe([[0, -0.15], [0.0095, -0.15], [0.0095, 0.14], [0.013, 0.142], [0.013, 0.15], [0, 0.15]], { axis: 'z', material: M.steel, segments: 18 });
  part('rear_axle', 'Rear axle', 'rear', axle, { parent: rw, ex: [-0.6, -0.12, 0.5], d: 0.3, mat: 'Steel', kg: 0.6, desc: 'Ø20 mm rear axle through the hub and adjuster blocks.', spec: '20 mm' });
  const an = nut({ d: 0.019, type: 'flange' }); an.rotation.y = Math.PI; an.position.z = -0.147;
  part('rear_axle_nut', 'Rear axle nut', 'hardware', an, { parent: rw, ex: [-0.6, -0.12, -0.5], d: 0.32, mat: 'Steel', kg: 0.04, desc: 'Castle/flange axle nut.', spec: 'M20, 93 Nm' });

  // ── Pro-Link: shock arm (rocker) on the swingarm, connecting rods to the frame, shock to the frame ──
  const rocker = model.node('proLinkArm', sw, A.toArray());
  const C0 = K.linkC.clone().sub(K.linkA), B0 = K.linkB.clone().sub(K.linkA);
  const rk = linkPlate({ pivots: [[0, 0], [C0.x, C0.y], [B0.x, B0.y]], radius: 0.017, thickness: 0.032, holeDia: 0.012, material: M.castAlu });
  part('shock_arm', 'Pro-Link shock arm (rocker)', 'rear', merged(rk), { parent: rocker, ex: [-0.1, -0.3, 0], d: 0.3, mat: 'Forged aluminium, needle bearings', kg: 0.7, desc: 'Triangular rocker that gives the rising-rate Pro-Link leverage between swingarm, connecting rods and shock.', spec: 'Rising rate' });
  const rodN = model.node('proLinkRod', model.root, K.linkF.toArray());
  const rodLen = K.linkB.distanceTo(K.linkF);
  const db = dogbone({ length: rodLen, gap: 0.04, radius: 0.013, thickness: 0.007, material: M.castAlu });
  part('shock_link_rods', 'Pro-Link connecting rods', 'rear', merged(db), { parent: rodN, ex: [0.05, -0.32, 0], d: 0.3, mat: 'Forged aluminium', kg: 0.35, desc: 'Twin “dog-bone” rods from the shock arm to the frame bracket.', spec: `${(rodLen * 1000).toFixed(0)} mm centres` });
  rodN.rotation.z = Math.atan2(K.linkB.y - K.linkF.y, K.linkB.x - K.linkF.x);
  // shock
  const shN = model.node('shockNode', model.root, K.linkC.toArray());
  const sLen = K.shockTop.distanceTo(K.linkC);
  shN.rotation.z = Math.atan2(K.shockTop.y - K.linkC.y, K.shockTop.x - K.linkC.x) - Math.PI / 2;
  const sh = shock({ length: sLen, bodyDia: 0.046, springDia: 0.07, wire: 0.0105, coils: 9, reservoir: 'piggyback', springColor: '#c9a227' });
  const lower = sh.lower, upper = sh.upper, spr = sh.spring;
  const lowW = G('shockLower', lower), upW = G('shockUpper', upper), spW = G('shockSpring', spr);
  part('rear_shock_body', 'Rear shock body & reservoir', 'rear', upW, { parent: shN, ex: [-0.12, 0.45, 0.3], d: 0.3, mat: 'Aluminium body, nitrogen piggyback', kg: 2.4, desc: 'Showa single shock with piggyback reservoir; rebound and compression adjusters (20 clicks each).', spec: `${(sLen * 1000).toFixed(0)} mm eye-to-eye` });
  part('rear_shock_spring', 'Rear shock spring', 'rear', spW, { parent: shN, ex: [-0.12, 0.3, 0.45], d: 0.32, mat: 'Chrome-silicon steel, gold powder coat', kg: 1.4, desc: 'Coil spring with threaded preload collars.', spec: 'Preload adjustable' });
  part('rear_shock_shaft', 'Shock shaft & lower clevis', 'rear', lowW, { parent: shN, ex: [-0.12, 0.15, 0.3], d: 0.32, mat: 'Hard-chrome shaft, alloy clevis', kg: 0.5, desc: 'Damper rod and lower eye bolted to the shock arm.', spec: '' });
  K.shock = { node: shN, sh, len: sLen };
  K.rocker = rocker; K.rodN = rodN; K.rodLen = rodLen; K.armAng = ang;
  return { sw, rw };
}

// ═══ BRAKES ══════════════════════════════════════════════════════════════════
export function buildBrakes(K) {
  const { part, model } = K;
  const fw = model.rig.frontWheel, rw = model.rig.rearWheel, slider = model.rig.forkSlider, sw = model.rig.swingarm;
  const fd = brakeDisc({ diameter: K.specs.brakes.front.disc_mm / 1000, thickness: 0.0035, pattern: 'holes', carrierBolts: 6, boltCircle: 0.034, bore: 0.05 });
  fd.position.z = -0.066;
  part('front_disc', `Front brake disc Ø${K.specs.brakes.front.disc_mm}`, 'brakes', merged(fd), { parent: fw, ex: [0.62, 0, -0.34], d: 0.16, mat: 'Stainless steel', kg: 0.8, desc: 'Drilled single disc on the left of the front hub.', spec: `${K.specs.brakes.front.disc_mm} mm × 3.5 mm` });
  const rd = brakeDisc({ diameter: K.specs.brakes.rear.disc_mm / 1000, thickness: 0.004, pattern: 'holes', carrierBolts: 6, boltCircle: 0.04, bore: 0.06 });
  rd.position.z = 0.081;
  part('rear_disc', `Rear brake disc Ø${K.specs.brakes.rear.disc_mm}`, 'brakes', merged(rd), { parent: rw, ex: [-0.62, 0, 0.42], d: 0.16, mat: 'Stainless steel', kg: 0.7, desc: 'Rear disc on the right of the hub.', spec: `${K.specs.brakes.rear.disc_mm} mm` });
  const rsp = sprocket({ teeth: K.rearTeeth, thickness: 0.0062, material: M.steel, bore: 0.1, boltCircle: 0.058, bolts: 6 });
  rsp.position.z = K.chainZ;
  part('rear_sprocket', `Rear sprocket ${K.rearTeeth} T`, 'drivetrain', rsp, { parent: rw, ex: [-0.62, 0, -0.42], d: 0.16, mat: 'Steel', kg: 0.9, desc: 'Driven sprocket bolted to the left side of the rear hub.', spec: `${K.rearTeeth} T, 520` });

  // front caliper (left, behind the leg)
  const fEff = fd.userData?.effectiveRadius ?? 0.111;
  const fc = mirrorZ(caliper({ pistons: 2, type: 'floating', pistonDia: 0.027, discThickness: 0.0035 }));
  const fcw = G('frontCaliper', fc);
  placeOnCircle(fcw, 0.111, 142 * DEG, -0.066);
  fcw.position.add(K.frontAxleL);
  part('front_caliper', 'Front brake caliper (2-piston)', 'brakes', merged(fcw), { parent: slider, ex: [0.45, 0.05, -0.45], d: 0.18, mat: 'Cast aluminium, sliding pins', kg: 0.75, desc: 'Nissin twin-piston floating caliper on the left fork slider.', spec: '2 × 27 mm pistons' });
  // rear caliper (right side, on top of the disc above the swingarm — as drawn in the owner's manual) + bracket
  const rcA = 84 * DEG;
  const rc = caliper({ pistons: 1, type: 'floating', pistonDia: 0.034, discThickness: 0.004 });
  const rcw = G('rearCaliper', rc);
  const ra = K.rearAxle.clone().sub(K.pivot);
  placeOnCircle(rcw, 0.095, rcA, 0.081);
  rcw.position.add(ra);
  const rbr = plate(roundedHull([[0, 0, 0.022], [0.095 * Math.cos(rcA), 0.095 * Math.sin(rcA), 0.022], [0.075, 0.035, 0.012]], null, 8), 0.006, { holes: [{ x: 0, y: 0, r: 0.01 }], material: M.castAlu });
  rbr.position.set(ra.x, ra.y, 0.1);
  const rcg = G('rearCaliperAll', rcw, rbr);
  part('rear_caliper', 'Rear brake caliper & bracket', 'brakes', merged(rcg), { parent: sw, ex: [-0.55, -0.2, 0.42], d: 0.2, mat: 'Cast aluminium', kg: 0.7, desc: 'Single-piston floating caliper riding on top of the disc, on a bracket that pivots on the axle and is located by a stop on the swingarm.', spec: '1 × 34 mm piston' });

  // moulded guard over the lower front of the rear disc (fiche F12, 43330-KZ1-670; outline traced from the 2024 photo)
  const dc = G('discCover');
  const dcp = plate(filletPolygon([[0.0, 0.196], [0.045, 0.206], [0.075, 0.224], [0.103, 0.248], [0.12, 0.29], [0.13, 0.326], [0.06, 0.304], [0.02, 0.288], [-0.004, 0.272]], 0.006, 3), 0.0025, { material: powder('#c9ccca', { roughness: 0.5 }), bevel: 0.0006 });
  dc.add(dcp);
  for (const [a, b] of [[[0.006, 0.255], [0.045, 0.214]], [[0.036, 0.276], [0.075, 0.234]], [[0.072, 0.29], [0.1, 0.258]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); dc.add(at(roundedBox(l, 0.007, 0.004, 0.0015, { material: powder('#c9ccca', { roughness: 0.5 }) }), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.002, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0]))); }
  dc.position.set(-K.pivot.x, -K.pivot.y, 0.107);
  const dcW = G('discCoverW', dc);
  part('rear_disc_cover', 'Rear brake disc cover', 'brakes', merged(dcW), { parent: sw, ex: [-0.45, -0.25, 0.55], d: 0.18, mat: 'Moulded plastic', kg: 0.1, desc: 'Ribbed guard over the lower front quarter of the rear disc.', spec: '' });

  // front brake hose: master cylinder (bars) → caliper (lower leg); modelled on the steer node
  const ft = K.frontAxleL;
  const fcPos = V(ft.x + 0.111 * Math.cos(142 * DEG), ft.y + 0.111 * Math.sin(142 * DEG) + 0.03, -0.066 - 0.03);
  const fh = hose([[K.mcFrontL.x, K.mcFrontL.y, K.mcFrontL.z], ...[[0.985, 1.225, 0.16], [1.03, 1.275, 0.085], [1.058, 1.255, 0.01], [1.066, 1.19, -0.05], [1.07, 1.1, -0.066], [1.1, 1.03, -0.1]].map((q) => K.toSteer(V(...q)).toArray()), [0.07, 0.0, -0.146], [0.02, -0.28, -0.135], [fcPos.x, fcPos.y + 0.08, -0.12], fcPos.toArray()], 0.0045, { material: M.rubber, clamps: false });
  part('front_brake_hose', 'Front brake hose', 'brakes', merged(fh), { parent: model.rig.steer, ex: [0.4, 0.2, -0.4], d: 0.2, mat: 'Reinforced rubber hose, steel banjos', kg: 0.15, desc: 'Hydraulic line from the bar master cylinder to the caliper, looping up behind the headlight cowl and down the left fork leg.', spec: 'DOT 4' });
  // rear master cylinder + reservoir + hose
  const rmc = G('rearMC');
  const mc = lathe([[0, 0], [0.011, 0], [0.011, 0.06], [0.009, 0.065], [0, 0.065]], { material: M.blackCastAlu, segments: 18 });
  mc.position.copy(K.rearMC); mc.rotation.z = 0.35;
  rmc.add(mc);
  const res = lathe([[0, 0], [0.016, 0], [0.016, 0.04], [0.012, 0.046], [0, 0.046]], { material: M.lensClear, segments: 18 });
  res.position.set(K.rearMC.x - 0.03, K.rearMC.y + 0.13, 0.1);
  const resCap = lathe([[0, 0], [0.017, 0], [0.017, 0.008], [0, 0.01]], { material: M.blackPlastic, segments: 18 });
  resCap.position.set(K.rearMC.x - 0.03, K.rearMC.y + 0.176, 0.1);
  rmc.add(res, resCap);
  rmc.add(tube([[K.rearMC.x - 0.03, K.rearMC.y + 0.13, 0.1], [K.rearMC.x - 0.01, K.rearMC.y + 0.09, 0.105], [K.rearMC.x + 0.01, K.rearMC.y + 0.07, K.rearMC.z]], 0.004, { material: M.lensClear }));
  part('rear_master_cylinder', 'Rear master cylinder & reservoir', 'brakes', merged(rmc), { ex: [0.0, -0.15, 0.45], d: 0.2, mat: 'Aluminium body, translucent reservoir', kg: 0.35, desc: 'Pedal-operated master cylinder behind the right footpeg with a remote fluid reservoir.', spec: 'DOT 4' });
  const rcpos = ra.clone().add(V(0.095 * Math.cos(rcA) + 0.012, 0.095 * Math.sin(rcA) + 0.03, 0.1));
  const mcL = K.rearMC.clone().sub(K.pivot);
  const rh = hose([[mcL.x - 0.01, mcL.y + 0.07, mcL.z], [mcL.x - 0.06, mcL.y + 0.07, 0.15], [-0.2, -0.018, 0.152], [-0.36, -0.07, 0.15], [rcpos.x + 0.06, rcpos.y + 0.02, 0.13], rcpos.toArray()], 0.0042, { material: M.rubber, clamps: false });
  part('rear_brake_hose', 'Rear brake hose', 'brakes', merged(rh), { parent: sw, ex: [-0.3, -0.18, 0.5], d: 0.2, mat: 'Reinforced rubber hose', kg: 0.12, desc: 'Line along the swingarm to the rear caliper.', spec: '' });
}

// ═══ FOOT CONTROLS & STANDS ══════════════════════════════════════════════════
export function buildFootControls(K) {
  const { part, model } = K;
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'left' : 'right';
    let fp = footpeg({ length: 0.105, width: 0.05, serrated: true, rubber: true });
    if (s < 0) fp = mirrorZ(fp);
    fp.position.set(K.peg.x, K.peg.y, s * 0.118);
    part(`footpeg_${side}`, `Rider footpeg — ${side}`, 'controls', fp, { ex: [0, -0.2, s * 0.5], d: 0.12, mat: 'Steel with removable rubber cover', kg: 0.45, desc: 'Folding serrated steel peg with a dual-sport rubber insert.', spec: 'Spring-return folding' });
  }
  // shift lever (left)
  const sl = mirrorZ(shiftLever({ length: 0.135, material: M.darkSteel }));
  const sp = K.shiftSpindle;
  sl.position.set(sp.x, sp.y, -0.145); sl.rotation.z = 0.12;
  part('shift_lever', 'Gear-shift lever', 'controls', sl, { ex: [0.05, -0.15, -0.5], d: 0.12, mat: 'Forged steel, rubber toe peg', kg: 0.3, desc: 'Left-foot shift lever on the shift spindle — 1-N-2-3-4-5.', spec: '5-speed' });
  // brake pedal (right)
  const bp = brakePedal({ length: 0.2, material: M.darkSteel });
  const bpN = model.node('brakePedal', model.root, [K.pedalPivot.x, K.pedalPivot.y, 0.128]);
  bpN.rotation.z = 0.08;
  part('rear_brake_pedal', 'Rear brake pedal', 'brakes', bp, { parent: bpN, ex: [0.05, -0.2, 0.55], d: 0.12, mat: 'Forged steel', kg: 0.45, desc: 'Right-foot pedal pushing the rear master cylinder.', spec: '' });
  K.brakePedalNode = bpN;
  // sidestand (left)
  const ssN = model.node('sidestand', model.root, [K.standPivot.x, K.standPivot.y, -0.102]);
  const ss = mirrorZ(sidestand({ length: 0.36 }));
  part('sidestand', 'Sidestand', 'controls', ss, { parent: ssN, ex: [0, -0.15, -0.55], d: 0.12, mat: 'Forged steel', kg: 0.9, desc: 'Spring-loaded side stand on the left with an ignition cut-off switch.', spec: '' });
  K.sidestandNode = ssN;
  // passenger pegs on the subframe
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'left' : 'right';
    // bar and rubber folded up beside the bracket, as in the press photos (position traced, estimate)
    let pp = G('pillionPeg', lathe([[0, 0], [0.009, 0], [0.009, 0.092], [0.013, 0.092], [0.013, 0.097], [0, 0.097]], { axis: 'z', material: M.darkSteel, segments: 18 }),
      lathe([[0.009, 0.006], ...Array.from({ length: 11 }, (_, i) => [[0.0165, 0.007 + i * 0.0075], [0.0165, 0.0115 + i * 0.0075], [0.0145, 0.0125 + i * 0.0075], [0.0145, 0.0138 + i * 0.0075]]).flat(), [0.009, 0.0905]], { axis: 'z', material: M.rubber, segments: 20 }));
    pp.quaternion.setFromUnitVectors(V(0, 0, 1), V(-0.64, 0.76, 0.1).normalize());
    pp = G('pillionPegW', pp);
    if (s < 0) pp = mirrorZ(pp);
    pp.position.set(0.252, 0.55, s * 0.137);
    // black V-shaped pillion bracket from the pivot plate and the lower strut back to the peg (fiche F20/7, F20/8)
    const vb = G('pillionBracket', bentTube([[0.452, 0.538, s * 0.124], [0.4, 0.55, s * 0.128], [0.26, 0.548, s * 0.137], [0.29, 0.585, s * 0.134], [0.352, 0.632, s * 0.122], [0.378, 0.632, s * 0.112]], 0.0065, { bendRadius: 0.014, material: M.blackSteel }));
    vb.add(at(roundedBox(0.022, 0.026, 0.02, 0.004, { material: M.blackSteel }), 0.256, 0.552, s * 0.137));
    part(`pillion_bracket_${side}`, `Pillion step bracket — ${side}`, 'frame', merged(vb), { ex: [-0.1, -0.12, s * 0.38], d: 0.12, mat: 'Steel tube, black', kg: 0.4, desc: 'Bolt-on V bracket carrying the folding passenger peg.', spec: '' });
    part(`passenger_peg_${side}`, `Passenger footpeg — ${side}`, 'controls', pp, { ex: [-0.1, -0.1, s * 0.45], d: 0.12, mat: 'Steel, rubber', kg: 0.3, desc: 'Folding pillion peg on the bolt-on bracket behind the swingarm pivot, shown folded.', spec: '' });
  }
}
