// XT600 controls & cockpit: Renthal-style braced bar with white handguards, levers, switchgear, twin round
// instruments in the fairing, footpegs, shift/brake pedals, kick-start lever, sidestand, cables & hoses.
import * as THREE from 'three';
import {
  handlebar as mkBar, grip, lever, throttleHousing, switchHousing, gauge, ignitionSwitch, footpeg, shiftLever, brakePedal,
  kickstarter, sidestand, mirrorZ, cable, hose, shell, plate, lathe, roundedBox, roundedHull, tube, bentTube, masterCylinder,
} from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V3, DEG, wrap, mesh, take } from './kit.js';
import { sweepShell, thickSheet } from './surf.js';

export function buildControls(K) {
  const { add, L, pal, model } = K;
  const steer = model.rig.steer;
  const out = {};

  // ═══════════════ HANDLEBAR ═══════════════
  const barNode = model.node('barFrame', steer, K.barCenterSteer.toArray());
  barNode.rotation.z = -L.rake + 4 * DEG; // bar roughly level, rolled slightly back
  const bar = mkBar({ width: 0.8, rise: 0.031, sweep: 0.055, crossbar: true, material: K.pal.blackPaint }); // 47N-26111 Yamaha Black
  take(bar, 'pad'); take(bar, 'crossbar');
  // fiche 0030 item 1: a plain brace welded between the bends, no pad
  const cross = tube([V3(-0.017, 0.031, -0.168), V3(-0.017, 0.031, 0.168)], 0.008, { material: K.pal.blackPaint });
  add('handlebar', 'Handlebar', 'controls', bar, {
    parent: barNode, explode: [0.25, 0.68, 0], delay: 0.12,
    desc: 'Wide braced 7/8" steel handlebar in Yamaha Black.', material: 'Steel tube, black paint', mass: 0.95, spec: '800 mm wide, rise about 31 mm (photo estimate)',
  });
  add('handlebar_crossbar', 'Handlebar cross-brace', 'controls', wrap('crossbarG', [cross]), {
    parent: barNode, explode: [0.25, 0.8, 0], delay: 0.1, desc: 'Plain cross-brace between the bends of the handlebar.', material: 'Steel tube', mass: 0.15, spec: 'Ø 16 mm brace',
  });
  const ends = bar.userData.ends;
  out.barNode = barNode; out.barEnds = ends; // configurator handguard slot (xt600/slots.js)
  // grips
  const gR = bar.mount(grip({ length: 0.12 }), 'right', 0.12);
  bar.remove(gR); gR.userData.baseQ = gR.quaternion.clone();
  add('grip_right', 'Throttle grip (right)', 'controls', gR, { parent: barNode, explode: [0.25, 0.68, 0.22], delay: 0.12, desc: 'Throttle sleeve with rubber grip — twisting it pulls the carburettor slide via two cables.', material: 'Rubber on nylon sleeve', mass: 0.12, spec: 'twin-cable push/pull' });
  out.throttleGrip = gR;
  const gL = bar.mount(grip({ length: 0.12 }), 'left', 0.12);
  bar.remove(gL);
  add('grip_left', 'Grip (left)', 'controls', gL, { parent: barNode, explode: [0.25, 0.68, -0.22], delay: 0.12, desc: 'Left rubber grip.', material: 'Rubber', mass: 0.1, spec: '7/8" bar, glued' });
  // front brake lever + master cylinder (right)
  const bl = lever({ type: 'brake' });
  const mc = take(bl, 'masterCylinder');
  const blM = bar.mount(bl, 'right', 0.165, -18); bar.remove(blM);
  out.brakeBlade = blM.getObjectByName('blade');
  add('front_brake_lever', 'Front brake lever', 'controls', blM, { parent: barNode, explode: [0.42, 0.66, 0.3], delay: 0.13, desc: 'Forged aluminium front brake lever pivoting on the master-cylinder body.', material: 'Forged aluminium', mass: 0.1, spec: 'span adjustable by shim' });
  const mcM = bar.mount(mc, 'right', 0.165, -18); bar.remove(mcM);
  add('front_master_cylinder', 'Front brake master cylinder', 'brakes', mcM, { parent: barNode, explode: [0.36, 0.78, 0.26], delay: 0.14, desc: 'Handlebar master cylinder with integral fluid reservoir and sight glass.', material: 'Cast aluminium body', mass: 0.35, spec: 'Ø 12.7 mm, DOT 3/4' });
  // clutch lever (left) + decompressor lever beneath
  const cl = bar.mount(lever({ type: 'clutch' }), 'left', 0.165, -18); bar.remove(cl);
  out.clutchBlade = cl.getObjectByName('blade');
  add('clutch_lever', 'Clutch lever & perch', 'controls', cl, { parent: barNode, explode: [0.42, 0.66, -0.3], delay: 0.13, desc: 'Cable clutch lever with adjuster on a cast perch.', material: 'Forged aluminium', mass: 0.15, spec: '10–15 mm free play' });
  const dl = bar.mount(lever({ type: 'clutch', length: 0.08 }), 'left', 0.2, 10); bar.remove(dl);
  add('decompressor_hand_lever', 'Decompressor lever', 'controls', dl, { parent: barNode, explode: [0.42, 0.55, -0.36], delay: 0.13, desc: 'Small left-bar lever operating the manual decompressor for easy kick starting.', material: 'Aluminium', mass: 0.05, spec: 'cable' });
  const th = bar.mount(throttleHousing(), 'right', 0.155); bar.remove(th);
  add('throttle_housing', 'Throttle housing', 'controls', th, { parent: barNode, explode: [0.34, 0.6, 0.36], delay: 0.13, desc: 'Twin-cable throttle housing.', material: 'Nylon', mass: 0.06, spec: 'pull + return cable' });
  const sl = bar.mount(switchHousing({ buttons: 3 }), 'left', 0.21); bar.remove(sl);
  add('switchgear_left', 'Left switchgear', 'controls', sl, { parent: barNode, explode: [0.34, 0.75, -0.42], delay: 0.13, desc: 'Lights dip/high, indicators, horn and pass switches.', material: 'ABS', mass: 0.12, spec: '12 V switch block' });
  const sr = bar.mount(switchHousing({ buttons: 1, width: 0.03 }), 'right', 0.205); bar.remove(sr);
  add('switchgear_right', 'Right switchgear (engine stop)', 'controls', sr, { parent: barNode, explode: [0.34, 0.75, 0.42], delay: 0.13, desc: 'Engine stop (kill) switch.', material: 'ABS', mass: 0.06, spec: 'RUN / OFF' });
  // handguards (white brush guards 1LN-26141/42, brochure + reference photos): a thin, flat-ish plastic
  // deflector in front of the hand — low at the lever perch, rising to a swept-back "fin" ahead of the
  // knuckles and curling round to the bar end. 3 mm sheet (not a closed pod).
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const e = ends[side].pos, a = ends[side].dir.clone();
    const fw = V3(1, 0, 0).addScaledVector(a, -a.x).normalize();
    const up = a.clone().cross(fw).multiplyScalar(s).normalize(); // ≈ +Y on both sides
    if (up.y < 0) up.negate();
    // photo: a tall flat shield 0.12–0.16 m ahead of the grip, pointed at the top, leaning back above the lever
    const P = (u, v) => {
      const yb = -0.06 + 0.018 * u, yt = 0.025 + 0.042 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.66)), 1.5);
      const y = yb + (yt - yb) * v;
      const f = 0.152 - 0.03 * u * u - (y > -0.02 ? 0.62 * (y + 0.02) : -0.5 * (y + 0.02));
      return e.clone().addScaledVector(a, -0.17 + 0.165 * u).addScaledVector(fw, f).addScaledVector(up, y);
    };
    const geo = thickSheet(P, { nu: 36, nv: 12, thick: 0.0032 });
    const hg = new THREE.Group();
    hg.add(mesh(geo, pal.whitePlastic, 'guard'));
    // inner mounting strap from the bar (inboard of the perch) to the guard, and the bar-end bolt
    const pin = e.clone().addScaledVector(a, -0.155);
    hg.add(tube([pin, pin.clone().addScaledVector(fw, 0.05).addScaledVector(up, -0.006), P(0.06, 0.4)], 0.0075, { material: pal.whitePlastic })); // fiche 0030: one moulded arm to the perch
    const be = lathe([[0, 0], [0.0125, 0], [0.0125, 0.012], [0.009, 0.016], [0, 0.016]], { material: M.blackSteel, segments: 20 });
    be.quaternion.setFromUnitVectors(V3(0, 1, 0), a); be.position.copy(e); hg.add(be);
    add(`handguard_${side}`, `Handguard (${side})`, 'bodywork', hg, { parent: barNode, explode: [0.45, 0.85, s * 0.42], delay: 0.08, desc: 'White brush guard (1LN-26141/42) carried on one moulded arm from the lever perch.', material: 'Polypropylene, white', mass: 0.18, spec: 'open-type' });
  }
  // mirrors (round, on the perches)
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const mrr = gaugeMirror();
    const p = ends[side].pos.clone(); p.z -= s * 0.17; p.x += 0.025; p.y += 0.02;
    const m = s > 0 ? mrr : mirrorZ(mrr);
    m.position.copy(p);
    add(`mirror_${side}`, `Mirror (${side})`, 'controls', m, { parent: barNode, explode: [0.3, 1.0, s * 0.35], delay: 0.1, desc: 'Round rear-view mirror on the lever perch.', material: 'Steel stem, glass', mass: 0.2, spec: 'M10' });
  }

  // ═══════════════ INSTRUMENTS (behind the fairing screen) ═══════════════
  const instr = model.node('instruments', steer, L.toSteer(V3(1.098, 1.088, 0)).toArray()); // tucked behind the cowl face (the case rims poked through at x 1.14)
  instr.rotation.z = -L.rake;
  const tilt = -0.55; // dials face the rider (up/back)
  const sp = gauge({ kind: 'speedo', max: 180, dia: 0.088, label: 'km/h' });
  const tc = gauge({ kind: 'tach', max: 10, dia: 0.08, redFrom: 7.5, label: 'x1000 r/min' });
  for (const [g, z, id, name, desc] of [[sp, -0.052, 'speedometer', 'Speedometer', 'Cable-driven speedometer with odometer and trip.'], [tc, 0.05, 'tachometer', 'Tachometer', 'Cable-driven rev counter, red zone from 7,500 r/min.']]) {
    const w = new THREE.Group(); w.add(g);
    g.rotation.y = -Math.PI / 2; // dial (+Z) → −X (toward rider)
    w.rotation.z = tilt + Math.PI / 2 - 0.9;
    w.position.z = z;
    add(id, name, 'controls', w, { parent: instr, explode: [0.42, 0.95, z * 3], delay: 0.12, desc, material: 'Steel case, glass', mass: 0.3, spec: id === 'speedometer' ? '0–180 km/h' : '0–10,000 r/min' });
  }
  out.speedo = sp; out.tach = tc;
  const ibr = plate(roundedHull([[0, -0.06, 0.02], [0, 0.06, 0.02], [0.03, 0, 0.02]]), 0.004, { material: M.blackSteel });
  ibr.rotation.x = Math.PI / 2; ibr.position.set(-0.01, -0.03, 0);
  add('instrument_bracket', 'Instrument bracket', 'controls', ibr, { parent: instr, explode: [0.42, 0.85, 0], delay: 0.12, desc: 'Steel bracket carrying the instruments and ignition switch.', material: 'Steel', mass: 0.2, spec: 'rubber-mounted' });
  const ign = ignitionSwitch(); ign.position.set(-0.02, -0.03, 0.0); ign.rotation.z = 0.4;
  add('ignition_switch', 'Ignition switch', 'electrical', ign, { parent: instr, explode: [0.42, 0.9, 0.08], delay: 0.12, desc: 'Key switch: OFF / ON / P (parking) with steering-lock position.', material: 'Zinc body', mass: 0.15, spec: '3 positions' });

  // ═══════════════ FOOT CONTROLS ═══════════════
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const fp = footpeg({ serrated: true, rubber: false, length: 0.095, width: 0.05, material: pal.uniBlack });
    const f = s > 0 ? fp : mirrorZ(fp);
    f.position.set(L.footpeg.x, L.footpeg.y, s * 0.125);
    add(`footpeg_${side}`, `Footpeg (${side})`, 'controls', f, { explode: [0, -0.05, s * 0.38], delay: 0.12, desc: 'Spring-loaded folding steel footpeg with serrated teeth (rubber inserts removable).', material: 'Steel', mass: 0.35, spec: 'folding' });
  }
  // shift lever (left), pivot on the shift spindle
  const shl = mirrorZ(shiftLever({ length: 0.125 }));
  const shP = L.crank.clone().add(V3(-0.14, -0.07, 0)); // on the shift spindle; toe-piece ~15 cm ahead of the peg
  shl.position.set(shP.x, shP.y, -0.125); shl.rotation.z = 0.32;
  add('shift_lever', 'Gear-shift lever', 'controls', shl, { explode: [0.2, -0.2, -0.45], delay: 0.15, desc: 'Forged gear-change lever on the left; 1-N-2-3-4-5.', material: 'Forged steel', mass: 0.25, spec: '5-speed, 1 down 4 up' });
  // rear brake pedal (right)
  const bpd = brakePedal({ length: 0.19, material: pal.uniBlack });
  const bpPivot = model.node('brakePedalPivot', model.root, [L.footpeg.x - 0.02, L.footpeg.y - 0.02, 0.188]); // outboard of the deep clutch cover
  bpd.rotation.z = -0.12;
  add('rear_brake_pedal', 'Rear brake pedal', 'controls', bpd, { parent: bpPivot, explode: [0.2, -0.25, 0.42], delay: 0.15, desc: 'Steel rear brake pedal pivoting on the right footpeg bracket.', material: 'Forged steel', mass: 0.3, spec: 'height-adjustable stop bolt' });
  out.brakePedal = bpPivot;
  // rear master cylinder & reservoir
  const rmc = new THREE.Group();
  rmc.add(lathe([[0, 0], [0.011, 0], [0.011, 0.07], [0.008, 0.075], [0, 0.075]], { material: M.castAlu, segments: 20 }));
  const rres = lathe([[0, 0], [0.015, 0], [0.015, 0.04], [0.012, 0.045], [0, 0.046]], { material: new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.4, transparent: true, opacity: 0.85 }), segments: 20 });
  rres.position.set(-0.05, 0.325, 0.005); rmc.add(rres); // tucked up behind the right side cover (it hung below it)
  rmc.add(tube([[0, 0.075, 0], [-0.02, 0.17, 0.0], [-0.045, 0.28, 0.004], [-0.05, 0.325, 0.005]], 0.003, { material: M.rubber }));
  rmc.position.set(L.footpeg.x - 0.03, L.footpeg.y + 0.02, 0.112); rmc.rotation.z = 0.25;
  add('rear_master_cylinder', 'Rear brake master cylinder & reservoir', 'brakes', rmc, { explode: [0.1, -0.05, 0.55], delay: 0.16, desc: 'Rear master cylinder behind the right footpeg with remote reservoir under the side panel.', material: 'Aluminium, translucent reservoir', mass: 0.3, spec: 'DOT 3/4' });
  // kick start lever (right)
  const kickPivot = model.node('kickPivot', model.engine ?? model.rig.engine, [-0.075, -0.075, K.engineParts.caseDepth + K.engineParts.ccDepth + 0.018]);
  const ks = kickstarter({ length: 0.21, material: pal.uniBlack });
  add('kickstart_lever', 'Kick-start lever', 'controls', ks, { parent: kickPivot, explode: [0.0, -0.05, 0.5], delay: 0.14, desc: 'Folding kick-start lever on the right — the 2KF has no electric starter.', material: 'Forged steel, folding pedal', mass: 0.6, spec: 'with decompressor' });
  out.kickPivot = kickPivot;
  // sidestand (left)
  const ssNode = model.node('sidestandPivot', model.root, [0.615, 0.272, -0.09]);
  const ss = mirrorZ(sidestand({ length: 0.3 }));
  add('sidestand', 'Sidestand', 'controls', ss, { parent: ssNode, explode: [0.05, -0.12, -0.5], delay: 0.15, desc: 'Spring-loaded side stand on the left cradle rail.', material: 'Forged steel', mass: 0.8, spec: 'over-centre return spring' });
  out.sidestand = ssNode;
  ssNode.rotation.z = -1.82; // rest pose (retracted); onPose drives it
  // Passenger pegs on cast-alloy brackets bolted to the rear-frame stays. Fiche 0032 items 18 and 20: the two castings differ.
  // Left: a slim tapered arm with one long window and a slotted finger behind the peg. Right: a second, open arm above it.
  // Outlines are photo estimates.
  const FLANGE = [[0.362, 0.628], [0.405, 0.548], [0.392, 0.528]], bolts = [{ x: 0.342, y: 0.606, r: 0.004 }, { x: 0.379, y: 0.547, r: 0.004 }];
  const CAST = {
    right: [[[0.345, 0.636], ...FLANGE, [0.205, 0.474], [0.172, 0.476], [0.157, 0.494], [0.14, 0.565], [0.147, 0.585], [0.222, 0.618], [0.25, 0.617], [0.288, 0.602]],
      [[[0.162, 0.569], [0.228, 0.599], [0.246, 0.597], [0.272, 0.582], [0.186, 0.524], [0.173, 0.528]], [[0.312, 0.592], [0.334, 0.586], [0.356, 0.546], [0.348, 0.533], [0.214, 0.495], [0.204, 0.508]]]],
    left: [[[0.345, 0.636], ...FLANGE, [0.205, 0.474], [0.172, 0.476], [0.157, 0.494], [0.138, 0.588], [0.146, 0.6], [0.158, 0.598], [0.177, 0.536], [0.19, 0.53], [0.325, 0.628]],
      [[[0.318, 0.604], [0.332, 0.594], [0.356, 0.548], [0.348, 0.533], [0.214, 0.495], [0.204, 0.51]], [[0.149, 0.583], [0.155, 0.583], [0.168, 0.535], [0.159, 0.531]]]],
  };
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const g = new THREE.Group();
    const br = plate(CAST[side][0], 0.013, { material: pal.swingarm, bevel: 0.0035, holes: [...CAST[side][1], ...bolts] });
    br.position.z = s * 0.1475 - 0.0065; g.add(br);
    for (const [x, y] of [[0.342, 0.606], [0.379, 0.547]]) { const b = mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.046, 6).rotateX(Math.PI / 2), M.blackSteel, 'bolt'); b.position.set(x, y, s * 0.132); g.add(b); }
    const pp = footpeg({ serrated: false, rubber: true, length: 0.075, width: 0.04 });
    pp.peg.rotation.z = Math.PI; // rubber faces out when folded
    const p = s > 0 ? pp : mirrorZ(pp);
    // folded up, as on both brochure photos and the 2012 photo
    const fold = new THREE.Group(); fold.add(p); p.position.set(0, 0, 0); fold.position.set(0.18, 0.499, s * 0.172); fold.rotation.set(-s * 1.32, 0, 0); g.add(fold);
    add(`passenger_peg_${side}`, `Pillion footrest & bracket (${side})`, 'controls', g, { explode: [-0.1, -0.05, s * 0.4], delay: 0.14, desc: 'Rubber-covered folding pillion peg on a cast-alloy bracket bolted to the rear-frame stay.', material: 'Cast aluminium, steel, rubber', mass: 0.45, spec: 'folding, detent ball' });
  }

  // ═══════════════ CABLES & HOSES ═══════════════
  const bc = K.barCenterSteer;
  const toRoot = (p) => { steer.updateMatrixWorld(true); return steer.localToWorld(p.clone()); };
  model.root.updateMatrixWorld(true);
  const barW = (p) => { barNode.updateMatrixWorld(true); return model.root.worldToLocal(barNode.localToWorld(p.clone())); };
  const rEnd = ends.right.pos.clone(); rEnd.z -= 0.16; const lEnd = ends.left.pos.clone(); lEnd.z += 0.165;
  const thr = cable([barW(rEnd.clone().add(V3(0.03, -0.015, 0))), V3(1.05, 1.02, 0.056), V3(0.97, 0.955, 0.04), V3(0.82, 0.925, 0.038), V3(0.72, 0.865, 0.045), V3(K.carbC.x + 0.02, K.carbC.y + 0.06, 0.04)], { adjuster: true });
  add('throttle_cables', 'Throttle cables', 'fuel', thr, { explode: [0.15, 0.55, 0.3], delay: 0.12, desc: 'Push-pull throttle cables from the twist grip to the primary-barrel throttle pulley.', material: 'Steel inner, PVC outer', mass: 0.1, spec: 'pull + return' });
  const clc = cable([barW(lEnd.clone().add(V3(0.04, -0.01, 0))), V3(1.065, 0.98, -0.062), V3(1.005, 0.77, -0.085), V3(0.945, 0.61, -0.115), V3(0.85, 0.52, -0.125), L.crank.clone().add(V3(L.mainshaft.x + 0.05, L.mainshaft.y + 0.03, -0.09))], { adjuster: true });
  add('clutch_cable', 'Clutch cable', 'controls', clc, { explode: [0.15, 0.4, -0.35], delay: 0.12, desc: 'Clutch cable from the left lever to the push-lever on the left crankcase.', material: 'Steel inner, PVC outer', mass: 0.1, spec: 'adjuster both ends' });
  const dc = cable([barW(lEnd.clone().add(V3(0.04, -0.03, -0.035))), V3(1.05, 1.0, -0.058), V3(0.96, 0.935, -0.045), V3(0.89, 0.875, -0.07), L.crank.clone().add(L.along(L.deckDist + 0.11, 0.03)).setZ(-0.09)], {});
  add('decompressor_cable', 'Decompressor cable', 'controls', dc, { explode: [0.15, 0.55, -0.3], delay: 0.12, desc: 'Cable from the bar lever to the decompressor shaft in the cylinder head.', material: 'Steel inner, PVC outer', mass: 0.05, spec: 'Bowden cable' });
  out.steerCables = [thr, clc, dc]; // bar ends follow the steering (xt600.js → makeSteerFollower)
  const spdC = cable([toRoot(V3(L.axleSteer.x - 0.02, L.axleSteer.y + 0.03, 0.066)), toRoot(V3(L.axleSteer.x - 0.034, L.axleSteer.y + 0.35, 0.06)), V3(1.08, 0.92, 0.05), V3(1.12, 1.06, -0.05)], {});
  add('speedo_cable', 'Speedometer cable', 'controls', inFrameOf(spdC, steer), { parent: steer, explode: [0.6, 0.3, 0.2], delay: 0.12, desc: 'Speedometer drive cable from the front hub gearbox to the speedometer.', material: 'Steel inner, PVC outer', mass: 0.08, spec: 'square-drive inner' });
  const fh = hose([barW(rEnd.clone().add(V3(0.03, -0.03, -0.05))), V3(1.12, 1.0, 0.0), toRoot(V3(L.fork.offset - 0.062, -0.03, -0.12)), toRoot(V3(L.fork.offset - 0.054, -0.1, -0.12)), toRoot(V3(L.axleSteer.x - 0.06, L.axleSteer.y + 0.2, -0.1)), toRoot(V3(L.axleSteer.x - 0.09, L.axleSteer.y + 0.07, -0.085))], 0.0045, { material: M.rubber, clamps: false });
  add('front_brake_hose', 'Front brake hose', 'brakes', inFrameOf(fh, steer), { parent: steer, explode: [0.6, 0.3, -0.3], delay: 0.14, desc: 'Rubber hydraulic hose from master cylinder to caliper, routed down the left fork leg.', material: 'Reinforced rubber, banjo ends', mass: 0.15, spec: 'banjo unions' });
  // routed from the master cylinder (beside the pivot) along the top of the right swingarm arm → rides with the swingarm
  const rh = hose([V3(L.footpeg.x - 0.03, L.footpeg.y + 0.1, 0.12), V3(0.49, 0.475, 0.158), V3(0.4, 0.455, 0.155), V3(0.3, 0.44, 0.136), V3(0.12, 0.415, 0.13), V3(0.03, 0.43, 0.115)], 0.004, { material: M.rubber, clamps: false });
  add('rear_brake_hose', 'Rear brake hose', 'brakes', inFrameOf(rh, model.rig.swingarm), { parent: model.rig.swingarm, explode: [-0.2, 0.0, 0.6], delay: 0.14, desc: 'Rear brake hose along the swingarm to the caliper.', material: 'Reinforced rubber', mass: 0.12, spec: 'banjo unions, DOT 3/4' });
  return out;
}

/** Re-express an object built in bike-root space in the frame of `node` (so it can be parented to a moving rig node). */
function inFrameOf(obj, node) {
  node.updateWorldMatrix(true, false);
  let root = node; while (root.parent) root = root.parent;
  const m = node.matrixWorld.clone().invert().multiply(root.matrixWorld);
  const g = new THREE.Group(); g.name = `${obj.name || 'part'}_local`;
  g.add(obj); g.applyMatrix4(m);
  return g;
}

function gaugeMirror() {
  const g = new THREE.Group();
  g.add(bentTube([V3(0, 0, 0), V3(0, 0.07, 0.01), V3(-0.02, 0.12, 0.07)], 0.0045, { material: M.chrome, bendRadius: 0.03 }));
  const head = new THREE.Group();
  head.add(lathe([[0, -0.014], [0.04, -0.014], [0.045, -0.006], [0.045, 0.0], [0, 0.0]], { axis: 'x', material: M.blackPlastic, segments: 32 }));
  const glass = mesh(new THREE.CircleGeometry(0.042, 32), M.chrome, 'glass'); glass.rotation.y = -Math.PI / 2; glass.position.x = -0.0005;
  head.add(glass);
  head.position.set(-0.022, 0.135, 0.085); head.rotation.z = 0.0; head.rotation.y = 0.15;
  g.add(head);
  return g;
}
