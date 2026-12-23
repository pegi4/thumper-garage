// DR650SE rolling chassis: 43 mm conventional fork with gaiters & gold lowers, triple clamps, spoked
// 21"/17" wheels, 290/240 mm discs, aluminium swingarm with link-type single shock, 525 chain.
import * as THREE from 'three';
import {
  forkLeg, tripleClamp, spokeWheel, caliper, placeOnCircle, swingarmBox, shock, linkPlate, dogbone, chain, chainGuide,
  lathe, latheGeometry, bentTube, tube, roundedBox, plate, roundedHull, mirrorZ, bolt, nut, shell, hose, circlePoints, plateGeometry,
} from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V, G, at, mesh, worldTo, DEG } from './util.js';
import { trailTyre } from './tyre.js';

const take = (grp, name) => { const c = grp.getObjectByName(name); if (c && c.parent) c.parent.remove(c); return c; };

export function buildChassis(ctx) {
  const { b, D, part, mat, anim, specs } = ctx;
  const g = b.geometry;

  // ════════════════ FRONT END ════════════════
  const steer = b.node('steer', b.root, D.steerOrigin.toArray());
  steer.rotation.z = D.rake;
  b.rig.steer = steer;
  const fsl = b.node('forkSlider', steer); b.rig.forkSlider = fsl;
  const fw = b.node('frontWheel', fsl, [D.forkOffset, 0, 0]); b.rig.frontWheel = fw;
  const off = D.forkOffset, half = D.forkSpacing / 2;
  const EXF = (x, y, z) => [0.55 + x, 0.15 + y, z];

  for (const s of [-1, 1]) {
    const side = s < 0 ? 'left' : 'right';
    const leg = forkLeg({ innerDia: D.forkInner, outerDia: 0.058, length: D.sForkTop, sliderLength: 0.302, axleDrop: 0.07, gaiter: false, caliperLugs: s < 0, side,
      sliderMaterial: mat.forkCast, tubeMaterial: M.forkTube, capMaterial: M.blackCastAlu });
    const stan = leg.stanchion, sl = leg.slider;
    leg.remove(stan); leg.remove(sl);
    // CGI: silver cast foot past the axle up to y ≈ 0.36, champagne-gold tube, silver clamp ring under the gaiter
    take(sl, 'sliderTube')?.geometry.dispose();
    const rs = 0.029, ri0 = D.forkInner / 2;
    const seg = (pr, m, nm) => sl.add(mesh(latheGeometry(pr, { segments: 36, creaseAngle: 45 }), m, nm));
    seg([[0, -0.07], [rs * 0.88, -0.07], [rs * 0.98, -0.0675], [rs, -0.06], [rs, 0.034], [rs - 0.002, 0.038], [rs - 0.002, 0.04], [0, 0.04]], mat.forkCast, 'sliderFoot');
    seg([[rs - 0.002, 0.036], [rs - 0.002, 0.27]], mat.goldLeg, 'sliderTube');
    seg([[rs - 0.002, 0.262], [rs + 0.003, 0.262], [rs + 0.0042, 0.264], [rs + 0.0042, 0.3], [rs + 0.003, 0.302], [ri0 + 0.003, 0.302], [ri0 + 0.003, 0.272], [0, 0.272]], mat.forkCast, 'sliderClamp');
    stan.position.set(off, 0, s * half); sl.position.set(off, 0, s * half);
    part(`fork_tube_${side}`, `Fork tube (stanchion), ${side}`, 'front', stan, { parent: steer, ex: EXF(0, 0.35, s * 0.22), d: 0.1,
      desc: 'Hard-chromed 43 mm inner tube clamped in the triple clamps; houses the damper rod and coil spring, preload via the cap spacer.', mat: 'Hard-chromed steel tube', kg: 1.6, spec: `Ø${D.forkInner * 1000} mm, ${D.frontTravel * 1000} mm travel` });
    part(`fork_slider_${side}`, `Fork lower leg (slider), ${side}`, 'front', sl, { parent: fsl, ex: EXF(0.05, -0.05, s * 0.22), d: 0.1,
      desc: `Lower leg with a gold-finished tube between a silver clamp ring and the cast axle foot, sliding on the stanchion via bushings; carries the axle${s < 0 ? ' and the front brake caliper' : ''}.`, mat: 'Cast aluminium, gold anodised', kg: 1.3 });
    // gaiter (rubber boot) between the slider top and the bottom clamp
    const gb = 0.316, gt = D.sBot - 0.024, ri = D.forkInner / 2, ro = 0.031;
    const pr = [[ri + 0.0005, 0], [ro, 0]];
    const ribs = 16; // CGI: boot bottom at y ≈ 0.59 m
    for (let i = 0; i < ribs; i++) { const y = 0.012 + ((gt - gb - 0.03) * (i + 0.5)) / ribs; pr.push([ro + 0.0045, y - 0.0045], [ro + 0.0045, y + 0.0005], [ro - 0.001, y + 0.0045]); }
    pr.push([ri + 0.004, gt - gb - 0.006], [ri + 0.0025, gt - gb], [ri + 0.0005, gt - gb], [ri + 0.0005, 0]);
    const gm = mesh(latheGeometry(pr, { segments: 28, closed: true, creaseAngle: 60 }), mat.M.rubber, 'gaiter');
    const gg = G('gaiter', gm); gg.position.set(off, gb, s * half);
    part(`fork_gaiter_${side}`, `Fork gaiter, ${side}`, 'front', gg, { parent: fsl, ex: EXF(0.02, 0.18, s * 0.3), d: 0.12,
      desc: 'Black ribbed rubber boot protecting the stanchion and seal from grit.', mat: 'Rubber', kg: 0.1 });
    (anim.gaiters ??= []).push({ obj: gg, len: gt - gb });
  }

  const bot = tripleClamp({ kind: 'bottom', spacing: D.forkSpacing, offset: off, tubeDia: D.forkInner, stemLength: D.sTop - D.sBot, material: M.blackCastAlu, stemDia: 0.03 });
  bot.position.set(0, D.sBot, 0);
  part('triple_clamp_lower', 'Lower triple clamp & steering stem', 'front', bot, { parent: steer, ex: EXF(-0.05, 0.25, 0), d: 0.12,
    desc: 'Forged lower yoke with the pressed-in steering stem; also carries the front fender and brake-hose guide.', mat: 'Forged aluminium / steel stem', kg: 1.4, spec: `${(D.forkSpacing * 1000).toFixed(0)} mm fork spacing` });
  const top = tripleClamp({ kind: 'top', spacing: D.forkSpacing, offset: off, tubeDia: D.forkInner, material: M.blackCastAlu, barMountSpacing: 0.07, barX: 0.004, riserHeight: 0.032, stemDia: 0.03 });
  top.position.set(0, D.sTop, 0);
  part('triple_clamp_upper', 'Upper triple clamp & bar risers', 'front', top, { parent: steer, ex: EXF(-0.1, 0.55, 0), d: 0.12,
    desc: 'Cast upper yoke with integral handlebar risers and the steering-stem nut.', mat: 'Cast aluminium, black', kg: 0.9 });
  const brgs = new THREE.Group();
  for (const y of [D.sHeadLo + 0.004, D.sHeadHi - 0.004]) { const r = mesh(latheGeometry([[0.015, -0.007], [0.027, -0.007], [0.027, 0.007], [0.015, 0.007]], { segments: 28, closed: true }), M.steel); r.position.y = y; brgs.add(r); }
  part('steering_bearings', 'Steering head bearings', 'front', brgs, { parent: steer, ex: EXF(-0.2, 0.4, 0), d: 0.2, desc: 'Upper and lower taper-roller bearings in the headstock.', mat: 'Bearing steel', kg: 0.3, spec: 'Taper roller' });
  const stemNut = mesh(latheGeometry([[0.008, 0], [0.019, 0], [0.019, 0.012], [0.015, 0.016], [0.008, 0.016]], { segments: 6, closed: true }), M.zincBolt, 'stemNut');
  stemNut.position.y = D.sTop + 0.011;
  part('steering_stem_nut', 'Steering stem nut', 'hardware', stemNut, { parent: steer, ex: EXF(-0.1, 0.7, 0), d: 0.2, desc: 'Top nut clamping the upper yoke to the stem.', mat: 'Steel', kg: 0.05, spec: 'M22, 90 N·m' });
  // steering lock
  const lock = roundedBox(0.03, 0.025, 0.02, 0.005, { material: M.chrome }); lock.position.set(-0.04, D.sBot + 0.01, -0.035);
  part('steering_lock', 'Steering lock', 'front', lock, { parent: steer, ex: EXF(-0.2, 0.2, -0.2), d: 0.2, desc: 'Key lock engaging the frame stop with the bars turned left.', mat: 'Zinc die-cast', kg: 0.08 });

  // front axle & nut
  const axle = mesh(latheGeometry([[0, -0.13], [0.0085, -0.13], [0.0085, 0.12], [0.012, 0.122], [0.012, 0.132], [0, 0.132]], { axis: 'z', segments: 20 }), M.steel, 'axle');
  axle.position.set(off, 0, 0);
  part('front_axle', 'Front axle', 'front', axle, { parent: fsl, ex: EXF(0.35, -0.1, 0.25), d: 0.2, desc: 'Hollow 17 mm axle clamped by the right-leg pinch bolts.', mat: 'Steel', kg: 0.4, spec: 'Ø17 mm' });
  const an = nut({ d: 0.017, type: 'flange' }); an.rotation.y = Math.PI; an.position.set(off, 0, -half - 0.03);
  part('front_axle_nut', 'Front axle nut', 'hardware', an, { parent: fsl, ex: EXF(0.35, -0.1, -0.35), d: 0.2, desc: 'Flanged axle nut on the left leg.', mat: 'Steel', kg: 0.04, spec: '65 N·m' });

  // ── front wheel ──
  const fwg = spokeWheel({ rimInch: D.ft.rimInch, rimWidth: 1.6, tireSize: specs?.wheels?.front_tire ?? '90/90-21', spokes: specs?.wheels?.spokes_front ?? 36, lacing: 'cross3', knobby: true, knobPattern: 'dualsport', hubLength: 0.13,
    rimMaterial: mat.rim, hubMaterial: M.castAlu, spokeMaterial: M.stainless, rimLocks: 0, disc: { diameter: (specs?.brakes?.front?.disc_mm ?? 290) / 1000, material: mat.disc, side: 'left', pattern: 'holes', carrierBolts: 6, thickness: 0.004 } });
  splitWheel(fwg, 'front', fw, [1.05, -0.05, 0], [0.8, -0.05, 0], -1, 'left');

  // front caliper (rear of the left leg) on the slider
  const fDisc = { r: fwg.userData.discR, z: fwg.userData.discZ };
  const fcal = mirrorZ(caliper({ pistons: 2, type: 'floating', discThickness: 0.004, material: M.castAlu, bracketMaterial: M.castAlu }));
  placeOnCircle(fcal, fDisc.r, 140 * DEG, 0);
  fcal.position.add(V(off, 0, fDisc.z));
  part('front_brake_caliper', 'Front brake caliper (2-piston, sliding)', 'brakes', fcal, { parent: fsl, ex: EXF(0.5, 0.05, -0.35), d: 0.18,
    desc: 'Tokico twin-piston pin-slide caliper behind the left fork leg; sintered pads.', mat: 'Cast aluminium body', kg: 0.8, spec: `Ø${specs?.brakes?.front?.disc_mm ?? 290} mm disc, 2 pistons` });
  anim.frontCaliper = fcal;

  // ════════════════ REAR SUSPENSION ════════════════
  const sa = b.node('swingarm', b.root, D.pivot.toArray()); b.rig.swingarm = sa;
  const rwN = b.node('rearWheel', sa, [D.rearAxle.x - D.pivot.x, D.rearAxle.y - D.pivot.y, 0]); b.rig.rearWheel = rwN;
  const armRot = D.armAngle + Math.PI;
  const arm = swingarmBox({ length: D.armLen, style: 'alu', pivotWidth: 0.232, axleWidth: 0.25, height: 0.075, heightAxle: 0.066, armWidth: 0.036, braceX: 0.25, linkMount: false, chainSlider: true, axleSlot: 0.035, material: mat.swingarm });
  const adj = take(arm, 'chainAdjusters'), slider = take(arm, 'chainSlider');
  arm.rotation.z = armRot;
  const EXR = (x, y, z) => [-0.5 + x, -0.05 + y, z];
  part('swingarm', 'Swingarm (aluminium)', 'rear', arm, { parent: sa, ex: EXR(0, -0.05, 0), d: 0.12,
    desc: 'Box-section aluminium swingarm on needle bearings; snail-free slotted axle plates with chain adjusters.', mat: 'Aluminium alloy, extruded & cast', kg: 4.2, spec: `${(D.armLen * 1000).toFixed(0)} mm pivot–axle` });
  adj.rotation.z = armRot;
  part('chain_adjusters', 'Chain adjusters (bolt & locknut)', 'rear', adj, { parent: sa, ex: EXR(-0.25, -0.05, 0), d: 0.2, desc: 'Push-bolt chain adjusters with locknuts at each axle plate; 25–35 mm chain slack.', mat: 'Steel', kg: 0.15 });
  slider.rotation.z = 0; slider.position.applyAxisAngle(V(0, 0, 1), armRot); slider.rotation.z = armRot;
  part('chain_slider', 'Swingarm chain slider', 'drivetrain', slider, { parent: sa, ex: EXR(0.1, 0.1, -0.35), d: 0.25, desc: 'Replaceable polyurethane slider protecting the swingarm from the top chain run near the pivot.', mat: 'UHMW polyethylene', kg: 0.1 });

  // cushion-rod lugs under the arm
  const L = D.link;
  const aLocal = V(L.A.x - D.pivot.x, L.A.y - D.pivot.y, 0);
  const lugs = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[aLocal.x, aLocal.y, 0.014], [aLocal.x - 0.03, aLocal.y + 0.05, 0.016], [aLocal.x + 0.04, aLocal.y + 0.05, 0.016]]), 0.008, { bevel: 0.0015, material: mat.swingarm, holes: [{ x: aLocal.x, y: aLocal.y, r: 0.006 }] });
    p.position.z = s * 0.058; lugs.add(p);
  }
  part('swingarm_link_lugs', 'Swingarm cushion-rod lugs', 'rear', lugs, { parent: sa, ex: EXR(0, -0.12, 0), d: 0.15, desc: 'Cast lugs under the arm for the cushion-rod upper bolt.', mat: 'Aluminium', kg: 0.2 });
  const pb = mesh(latheGeometry([[0, -0.15], [0.0085, -0.15], [0.0085, 0.14], [0.014, 0.142], [0.014, 0.15], [0, 0.15]], { axis: 'z', segments: 18 }), M.zincBolt, 'pivotBolt');
  part('swingarm_pivot_bolt', 'Swingarm pivot bolt', 'hardware', pb, { parent: sa, ex: EXR(0.35, -0.1, 0.35), d: 0.2, desc: 'Through-bolt carrying the swingarm in the pivot plates.', mat: 'Steel', kg: 0.35, spec: 'M17, 100 N·m' });

  // cushion lever (frame mounted)
  const lever = b.node('cushionLever', b.root, L.B.toArray());
  const lp = linkPlate({ pivots: [[0, 0], [L.D.x - L.B.x, L.D.y - L.B.y], [L.S.x - L.B.x, L.S.y - L.B.y]], radius: 0.017, thickness: 0.01, boss: 0.05, holeDia: 0.012, double: 0.03, material: M.castAlu });
  part('cushion_lever', 'Cushion lever (rocker)', 'rear', lp, { parent: lever, ex: [-0.1, -0.22, 0], d: 0.2,
    desc: 'Triangular rocker pivoting on the frame; converts swingarm motion into a rising-rate shock stroke.', mat: 'Forged aluminium, needle bearings', kg: 0.55, spec: '≈3:1 wheel/shock ratio' });
  const rodN = b.node('cushionRod', b.root, L.D.toArray());
  const rodLen = L.A.distanceTo(L.D);
  const rods = dogbone({ length: rodLen, gap: 0.098, radius: 0.014, thickness: 0.008, material: M.castAlu });
  rodN.rotation.z = Math.atan2(L.A.y - L.D.y, L.A.x - L.D.x);
  part('cushion_rods', 'Cushion rods (dog-bones)', 'rear', rods, { parent: rodN, ex: [-0.16, -0.26, 0], d: 0.2, desc: 'Twin forged links tying the cushion lever to the swingarm.', mat: 'Forged aluminium', kg: 0.3 });
  const shN = b.node('shockLower', b.root, L.S.toArray());
  const shLen = L.S.distanceTo(L.T);
  const sh = shock({ length: shLen, bodyDia: 0.046, springDia: 0.07, wire: 0.0105, coils: 8, reservoir: 'none', springColor: '#2a2c2f', bodyMaterial: M.blackSteel });
  shN.rotation.z = Math.atan2(L.T.y - L.S.y, L.T.x - L.S.x) - Math.PI / 2;
  part('rear_shock', 'Rear shock absorber', 'rear', sh, { parent: shN, ex: [-0.15, 0.35, 0], d: 0.15,
    desc: 'Emulsion-type single shock (no reservoir) with threaded preload collar and compression adjuster; 88 mm stroke.', mat: 'Steel body, chromed shaft', kg: 2.7, spec: `${(shLen * 1000).toFixed(0)} mm eye-to-eye, ${D.rearTravel * 1000} mm wheel travel` });
  anim.link = { lever, rodN, shN, sh, rodLen, shLen, psi: 0 };

  // ── rear wheel ──
  const rwg = spokeWheel({ rimInch: D.rt.rimInch, rimWidth: 2.15, tireSize: specs?.wheels?.rear_tire ?? '120/90-17', spokes: specs?.wheels?.spokes_rear ?? 36, lacing: 'cross3', knobby: true, knobPattern: 'dualsport', hubLength: 0.166,
    rimMaterial: mat.rim, hubMaterial: M.castAlu, spokeMaterial: M.stainless, rimLocks: 0,
    disc: { diameter: (specs?.brakes?.rear?.disc_mm ?? 240) / 1000, material: mat.disc, side: 'right', pattern: 'holes', carrierBolts: 5, thickness: 0.0045 },
    sprocket: { teeth: D.rearTeeth, side: 'left', material: M.steel, bolts: 6 } });
  splitWheel(rwg, 'rear', rwN, [-1.15, -0.05, 0], [-0.9, -0.05, 0], 1, 'right');
  // rear caliper on its floating bracket (CGI: above the arm, at the upper front of the disc)
  const rDisc = { r: rwg.userData.discR, z: rwg.userData.discZ };
  const rcal = caliper({ pistons: 2, type: 'floating', discThickness: 0.0045, material: M.castAlu });
  placeOnCircle(rcal, rDisc.r, 76 * DEG, 0);
  rcal.position.add(V(D.rearAxle.x - D.pivot.x, D.rearAxle.y - D.pivot.y, rDisc.z));
  part('rear_brake_caliper', 'Rear brake caliper', 'brakes', rcal, { parent: sa, ex: EXR(-0.3, -0.1, 0.35), d: 0.2,
    desc: 'Pin-slide caliper on a bracket that floats on the rear axle, torque-stayed to the swingarm.', mat: 'Cast aluminium', kg: 0.7, spec: `Ø${specs?.brakes?.rear?.disc_mm ?? 240} mm disc` });
  const rbr = plate(roundedHull([[D.rearAxle.x - D.pivot.x, D.rearAxle.y - D.pivot.y, 0.022], [rcal.position.x, rcal.position.y, 0.02], [D.rearAxle.x - D.pivot.x + 0.075, D.rearAxle.y - D.pivot.y + 0.055, 0.012]]), 0.006, { bevel: 0.001, material: M.castAlu, holes: [{ x: D.rearAxle.x - D.pivot.x, y: D.rearAxle.y - D.pivot.y, r: 0.0105 }] });
  rbr.position.z = rDisc.z + 0.022;
  part('rear_caliper_bracket', 'Rear caliper bracket', 'brakes', rbr, { parent: sa, ex: EXR(-0.3, -0.1, 0.26), d: 0.2, desc: 'Cast bracket locating the rear caliper on the axle.', mat: 'Cast aluminium', kg: 0.25 });
  const raxle = mesh(latheGeometry([[0, -0.15], [0.0095, -0.15], [0.0095, 0.14], [0.014, 0.142], [0.014, 0.152], [0, 0.152]], { axis: 'z', segments: 18 }), M.steel, 'rearAxle');
  raxle.position.set(D.rearAxle.x - D.pivot.x, D.rearAxle.y - D.pivot.y, 0);
  part('rear_axle', 'Rear axle', 'rear', raxle, { parent: sa, ex: EXR(-0.55, -0.1, 0.3), d: 0.25, desc: 'Ø20 mm through-axle; slides in the swingarm slots for chain adjustment.', mat: 'Steel', kg: 0.55, spec: 'Ø20 mm' });
  const ran = nut({ d: 0.02, type: 'flange' }); ran.rotation.y = Math.PI; ran.position.set(D.rearAxle.x - D.pivot.x, D.rearAxle.y - D.pivot.y, -0.135);
  part('rear_axle_nut', 'Rear axle nut', 'hardware', ran, { parent: sa, ex: EXR(-0.55, -0.1, -0.4), d: 0.25, desc: 'Castle/flange nut with cotter pin.', mat: 'Steel', kg: 0.05, spec: '100 N·m' });

  // ── final-drive chain & guides ──
  const ch = chain({ frontCenter: [D.ctrWorld.x, D.ctrWorld.y], frontTeeth: D.frontTeeth, rearCenter: [D.rearAxle.x, D.rearAxle.y], rearTeeth: D.rearTeeth, side: D.z.sprocket, material: M.chain, outerMaterial: M.steel });
  part('drive_chain', 'Drive chain (525 O-ring)', 'drivetrain', ch, { ex: [-0.25, -0.12, -0.42], d: 0.15,
    desc: `DID 525V9 O-ring chain, ${ch.userData.links} links here (110 with stock adjustment), ${D.frontTeeth}/${D.rearTeeth} gearing.`, mat: 'Steel, nitrile O-rings', kg: 1.7, spec: specs?.transmission?.chain ?? '525 O-ring' });
  anim.driveChain = ch;
  const cg = chainGuide({ length: 0.13, height: 0.055 });
  // under the left arm, just ahead of the rear sprocket
  // lower chain run (rear sprocket bottom → front sprocket bottom); guide hangs from the arm just ahead of the sprocket
  const rrP = ch.userData.rearPitchRadius, frP = ch.userData.frontPitchRadius;
  const lo0 = V(D.rearAxle.x, D.rearAxle.y - rrP, 0), lo1 = V(D.ctrWorld.x, D.ctrWorld.y - frP, 0);
  const gx = 0.13, gy = lo0.y + (lo1.y - lo0.y) * ((gx - lo0.x) / (lo1.x - lo0.x));
  cg.position.set(gx - D.pivot.x, gy + 0.0275 - D.pivot.y, D.z.sprocket);
  cg.rotation.z = Math.atan2(lo1.y - lo0.y, lo1.x - lo0.x);
  part('chain_guide', 'Chain guide', 'drivetrain', cg, { parent: sa, ex: EXR(0, -0.2, -0.35), d: 0.25, desc: 'Plastic-lined guide keeping the lower chain run aligned with the rear sprocket.', mat: 'Steel bracket, nylon lining', kg: 0.15 });

  return { steer, fsl, sa, top, bot };

  // split a spokeWheel into separate parts under its rig node
  function splitWheel(wg, which, node, exTyre, exWheel, discSide, discSideName) {
    const ud = wg.userData;
    const genericTire = take(wg, 'tire'), rim = take(wg, 'rim'), spokes = take(wg, 'spokes'), nip = take(wg, 'nipples'), hub = take(wg, 'hub');
    const valveM = take(wg, 'valve'), disc = take(wg, 'disc'), spr = take(wg, 'sprocket');
    const sz = which === 'front' ? (specs?.wheels?.front_tire ?? '90/90-21') : (specs?.wheels?.rear_tire ?? '120/90-17');
    // swap the generic MX-style knobby for the OEM Trail Wing TW41 / TW42 (same outside diameter)
    const tire = trailTyre({ size: sz.split(' ')[0], front: which === 'front', rimWidth: (which === 'front' ? 1.6 : 2.15) * 0.0254 + 0.006, material: genericTire.children?.[0]?.material ?? genericTire.material ?? M.tire });
    tire.position.copy(genericTire.position); tire.quaternion.copy(genericTire.quaternion);
    genericTire.geometry?.dispose?.();
    const rimTxt = which === 'front' ? (specs?.wheels?.front_rim ?? '21 × 1.60') : (specs?.wheels?.rear_rim ?? '17 × 2.15');
    const W = which === 'front' ? 'Front' : 'Rear';
    part(`${which}_tyre`, `${W} tyre ${sz.split(' ')[0]}`, 'wheels', tire, { parent: node, ex: exTyre, d: 0.08,
      desc: `Dual-sport tube-type tyre (Bridgestone Trail Wing pattern), ${sz}.`, mat: 'Rubber compound, nylon carcass', kg: which === 'front' ? 4.1 : 6.0, spec: `${sz} — Ø${(ud.radius * 2000).toFixed(0)} mm` });
    const tubeM = mesh(latheGeometry([[ud.rimRadius + 0.006, -0.02], [ud.rimRadius + 0.03, -0.024], [ud.radius - 0.04, -0.02], [ud.radius - 0.04, 0.02], [ud.rimRadius + 0.03, 0.024], [ud.rimRadius + 0.006, 0.02]], { axis: 'z', segments: 48, closed: true }), new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 0.8 }), 'innerTube');
    part(`${which}_inner_tube`, `${W} inner tube`, 'wheels', tubeM, { parent: node, ex: [exTyre[0] * 0.88, exTyre[1] + 0.02, exTyre[2]], d: 0.1, desc: 'Butyl inner tube (tube-type rims).', mat: 'Butyl rubber', kg: 0.9 });
    const rimG = G('rim', rim, valveM);
    part(`${which}_rim`, `${W} rim ${rimTxt.split(',')[0]}`, 'wheels', rimG, { parent: node, ex: [exWheel[0] * 1.1, exWheel[1], exWheel[2]], d: 0.1,
      desc: 'Silver anodised aluminium rim with valve stem.', mat: 'Aluminium alloy', kg: which === 'front' ? 1.4 : 1.8, spec: rimTxt });
    const spG = G('spokes', spokes, nip);
    part(`${which}_spokes`, `${W} spokes & nipples (×36)`, 'wheels', spG, { parent: node, ex: exWheel, d: 0.12, desc: '36 stainless spokes, 3-cross lacing, chromed nipples.', mat: 'Stainless steel', kg: 0.9 });
    part(`${which}_hub`, `${W} hub`, 'wheels', hub, { parent: node, ex: [exWheel[0] * 0.95, exWheel[1], exWheel[2]], d: 0.12, desc: `Cast aluminium hub on sealed ball bearings${which === 'rear' ? ' with the sprocket carrier' : ''}.`, mat: 'Cast aluminium', kg: which === 'front' ? 1.1 : 1.9 });
    if (disc) {
      ud.discR = disc.userData?.effectiveRadius ?? 0.12; ud.discZ = disc.position.z;
      const dmm = which === 'front' ? (specs?.brakes?.front?.disc_mm ?? 290) : (specs?.brakes?.rear?.disc_mm ?? 240);
      part(`${which}_brake_disc`, `${W} brake disc Ø${dmm}`, 'brakes', disc, { parent: node, ex: [exWheel[0] * 0.9, exWheel[1], discSide * 0.3], d: 0.15,
        desc: `${dmm} mm drilled stainless rotor on the ${discSideName} side of the hub.`, mat: 'Stainless steel (martensitic)', kg: which === 'front' ? 1.1 : 0.8, spec: `Ø${dmm} mm` });
    }
    if (spr) {
      part('rear_sprocket', `Rear sprocket (${D.rearTeeth}T)`, 'drivetrain', spr, { parent: node, ex: [exWheel[0] * 0.9, exWheel[1], -0.32], d: 0.15,
        desc: 'Steel rear sprocket bolted to the hub carrier with cush-drive rubbers behind.', mat: 'Steel', kg: 0.9, spec: `${D.rearTeeth}T, 525` });
    }
    const hubNut = lathe([[0.01, -0.006], [0.02, -0.006], [0.02, 0.006], [0.01, 0.006]], { axis: 'z', segments: 6, closed: true, material: M.zincBolt });
    hubNut.position.z = -discSide * (ud.hubLength / 2 + 0.004);
    part(`${which}_wheel_spacers`, `${W} wheel spacers & seals`, 'wheels', hubNut, { parent: node, ex: [exWheel[0] * 0.95, exWheel[1], -discSide * 0.22], d: 0.18, desc: 'Machined axle spacers and dust seals.', mat: 'Steel / nitrile', kg: 0.1 });
  }
}
