// NX650 chassis: steering + 41 mm leading-axle fork, Pro-Link rear suspension with the aluminium
// swingarm, 21"/17" spoked wheels with gold rims, front & rear discs, chain drive.
import * as THREE from 'three';
import { V, DEG, cyl } from './ctx.js';
import { hoodGeometry, sleeveGeometry } from './shapes.js';

/** Build a spoked wheel and split it into separately registered parts under `node`. */
function wheelParts(c, node, o, ids, exBase, delay) {
  const { P, add, mat } = c;
  const w = P.spokeWheel({ ...o, rimMaterial: mat.rim, hubMaterial: c.M.castAlu, spokeMaterial: c.M.stainless, knobPattern: 'trail', rimLocks: 0, valveStem: true });
  const get = (n) => c.take(w, n);
  const tire = get('tire'), rim = get('rim'), hub = get('hub'), spokes = get('spokes'), nip = get('nipples'), valve = get('valve');
  const S = o.tireSize, rimIn = o.rimInch;
  const e = (dz, dx = 0) => [exBase[0] + dx, exBase[1], exBase[2] + dz];
  add(ids.tire, ids.tireName, 'wheels', tire, { parent: node, ex: e(0), d: delay, desc: ids.tireDesc, mat: 'Rubber, nylon carcass', kg: ids.tireKg, spec: S });
  add(ids.rim, ids.rimName, 'wheels', rim, { parent: node, ex: e(0.16), d: delay + 0.05, desc: `${rimIn}" aluminium rim${mat.dark ? '' : ', gold anodised as on the early Dominators'}.`, mat: 'Aluminium alloy, anodised', kg: ids.rimKg, spec: ids.rimSpec });
  add(ids.spokes, ids.spokesName, 'wheels', c.wrap('spokes', spokes, nip), { parent: node, ex: e(0.26), d: delay + 0.1, desc: '32 steel spokes (OEM spoke set, 3.6 mm), 3-cross lacing, with plated 7 mm nipples.', mat: 'Plated steel', kg: 0.9, spec: '32 spokes, 3-cross' });
  add(ids.hub, ids.hubName, 'wheels', hub, { parent: node, ex: e(0.36), d: delay + 0.12, desc: ids.hubDesc, mat: 'Cast aluminium hub, sealed ball bearings', kg: ids.hubKg });
  add(ids.valve, ids.valveName, 'wheels', valve, { parent: node, ex: e(0.06, 0.05), d: delay + 0.1, desc: 'Inner-tube valve stem with cap (tubed spoked rim).', mat: 'Brass / rubber', kg: 0.02 });
  return w.userData;
}

export function buildChassis(c) {
  const { b, K, mat, add, P, M, localize, toLocal, toRoot, take, wrap } = c;
  const g = b.geometry;

  // ═══════════════ STEERING & FRONT ═══════════════
  const steer = b.node('steer', b.root, K.steerOrigin.toArray());
  steer.rotation.z = K.rake;
  b.rig.steer = steer;
  const fsl = b.node('forkSlider', steer, [0, 0, 0]);
  b.rig.forkSlider = fsl;
  const axleL = V(K.offset, -K.steerS, 0);
  const fwN = b.node('frontWheel', fsl, axleL.toArray());
  b.rig.frontWheel = fwN;
  const fSp = K.forkSpacing / 2;

  // triple clamps & stem
  const bot = P.tripleClamp({ kind: 'bottom', spacing: K.forkSpacing, offset: K.clampOffset, tubeDia: 0.041, stemLength: 0, material: M.castAlu });
  bot.position.y = -0.035;
  add('triple_clamp_lower', 'Lower triple clamp', 'front', bot, { parent: steer, ex: [0.18, 0.12, 0], d: 0.2, desc: 'Lower fork yoke with the pressed-in steering stem; carries the fork tubes and the steering lock tab.', mat: 'Forged aluminium / steel stem', kg: 1.3, spec: `${(K.clampOffset * 1000).toFixed(0)} mm offset` });
  const top = P.tripleClamp({ kind: 'top', spacing: K.forkSpacing, offset: K.clampOffset, tubeDia: 0.041, barMounts: true, barMountSpacing: 0.075, barX: -0.012, riserHeight: 0.028, material: M.castAlu });
  top.position.y = 0.225;
  const topRisers = take(top, 'barMounts'), capBolts = take(top, 'capBolts');
  add('triple_clamp_upper', 'Upper triple clamp', 'front', top, { parent: steer, ex: [0.2, 0.52, 0], d: 0.15, desc: 'Top yoke clamping the fork tubes, with the stem nut and handlebar risers.', mat: 'Cast aluminium', kg: 0.7 });
  const risers = wrap('risers', topRisers, capBolts); risers.position.y = 0.225;
  add('handlebar_clamps', 'Handlebar clamps & risers', 'controls', risers, { parent: steer, ex: [0.2, 0.6, 0], d: 0.12, desc: 'Rubber-damped risers with split upper clamps holding the 22 mm handlebar.', mat: 'Cast aluminium, zinc bolts', kg: 0.35 });
  const stem = P.steeringStem({ length: 0.29, dia: 0.03 });
  stem.position.y = -0.016;
  add('steering_stem', 'Steering stem & bearings', 'front', stem, { parent: steer, ex: [0.12, 0.3, 0], d: 0.2, desc: 'Steering stem running in taper-roller bearings in the head tube, preloaded by the adjusting nut.', mat: 'Steel, taper-roller bearings', kg: 0.6 });
  const lock = wrap('steerLock', P.roundedBox(0.03, 0.022, 0.03, 0.006, { material: M.blackCastAlu }), cyl(0.008, 0.004, { axis: 'x', material: M.chrome }));
  lock.children[1].position.x = 0.016;
  lock.position.set(-0.035, -0.05, 0.03);
  add('steering_lock', 'Steering lock', 'front', lock, { parent: steer, ex: [0.0, 0.18, 0.2], d: 0.2, desc: 'Key-operated fork lock on the lower clamp.', mat: 'Die-cast zinc', kg: 0.1 });

  // fork legs: stanchions on steer, sliders + gaiters on forkSlider
  const legY = -K.steerS;
  const legs = {};
  for (const [side, s] of [['l', -1], ['r', 1]]) {
    const leg = P.forkLeg({ innerDia: 0.041, outerDia: 0.054, length: K.forkLen, sliderLength: 0.36, axleDrop: 0.09, axleOffset: K.offset - K.clampOffset, gaiter: true, caliperLugs: s < 0, side: s < 0 ? 'left' : 'right', sliderMaterial: M.castAlu, capMaterial: M.zincBolt });
    const stan = leg.stanchion, sl = leg.slider, gai = leg.gaiter;
    leg.remove(stan); leg.remove(sl); if (gai) leg.remove(gai);
    const cap = take(stan, 'cap');
    const at = [K.clampOffset, legY, s * fSp];
    stan.position.set(...at); sl.position.set(...at);
    add(`fork_tube_${side}`, `Fork stanchion, ${s < 0 ? 'left' : 'right'}`, 'front', stan, { parent: steer, ex: [0.28, 0.3, s * 0.2], d: 0.2, desc: '41 mm hard-chromed inner fork tube held in both triple clamps; houses the damper rod and fork spring.', mat: 'Hard-chromed steel tube', kg: 1.3, spec: `Ø41 mm, ${c.specs.suspension.front.travel_mm} mm travel` });
    cap.position.set(...at);
    add(`fork_cap_${side}`, `Fork cap bolt, ${s < 0 ? 'left' : 'right'}`, 'front', cap, { parent: steer, ex: [0.28, 0.62, s * 0.2], d: 0.18, desc: 'Fork top plug retaining the spring and spacer; air valve on some years.', mat: 'Steel / aluminium', kg: 0.06 });
    add(`fork_slider_${side}`, `Fork slider, ${s < 0 ? 'left' : 'right'}`, 'front', sl, { parent: fsl, ex: [0.36, -0.05, s * 0.22], d: 0.22, desc: 'Cast aluminium lower leg with leading-axle lug' + (s < 0 ? ' and caliper mounting ears.' : '.'), mat: 'Cast aluminium', kg: 1.5 });
    gai.material = mat.gaiter;
    // the gaiter runs from the slider's dust seal right up to the underside of the lower clamp
    const gBot = gai.position.y;
    gai.geometry.computeBoundingBox();
    const gFree = gai.geometry.boundingBox.max.y - gai.geometry.boundingBox.min.y;
    const gWant = (K.steerS - 0.035 - 0.02 + 0.003) - gBot;
    gai.scale.y = gWant / gFree;
    c.gaiterLen = gWant; c.gaiterBase = gai.scale.y;
    gai.position.set(at[0], at[1] + gBot, at[2]);
    add(`fork_gaiter_${side}`, `Fork gaiter, ${s < 0 ? 'left' : 'right'}`, 'front', gai, { parent: fsl, ex: [0.32, 0.15, s * 0.3], d: 0.2, desc: 'Ribbed rubber gaiter protecting the stanchion and seals from grit' + (mat.dark ? '.' : ' — coloured to match the scheme.'), mat: 'Rubber', kg: 0.12 });
    legs[side] = { stan, sl, gai };
  }
  c.forkGaiters = [legs.l.gai, legs.r.gai];
  // fork springs (internal) — visible in x-ray / explode
  const fsg = new THREE.Group(); fsg.name = 'forkSprings';
  for (const s of [-1, 1]) { const sp = P.spring({ coils: 30, radius: 0.0155, wire: 0.0042, length: 0.48, material: M.darkSteel }); sp.position.set(K.clampOffset, legY + 0.35, s * fSp); fsg.add(sp); }
  add('fork_springs', 'Fork springs', 'front', fsg, { parent: steer, ex: [0.5, 0.42, 0], d: 0.25, desc: 'Progressive-wound coil springs inside each fork leg.', mat: 'Spring steel', kg: 0.9 });

  // front axle
  const fAx = wrap('frontAxle', cyl(0.0085, 0.25, { axis: 'z', material: M.steel }), P.nut({ d: 0.017, type: 'flange' }));
  fAx.children[1].position.z = 0.125;
  fAx.position.copy(axleL);
  add('front_axle', 'Front axle & nut', 'hardware', fAx, { parent: fsl, ex: [0.75, -0.04, 0.32], d: 0.25, desc: 'Hollow front axle clamped by the pinch bolts in the right fork lug.', mat: 'Steel', kg: 0.4, spec: 'Ø17 mm, 60 N·m' });

  // front wheel
  const fwUD = wheelParts(c, fwN, { rimInch: 21, rimWidth: 1.85, tireSize: c.specs.wheels.front_tire, hubLength: 0.14, spokes: 32 }, {
    tire: 'front_tire', tireName: 'Front tyre', tireDesc: 'Trail-pattern front tyre on the 21-inch rim.', tireKg: 3.8,
    rim: 'front_rim', rimName: 'Front rim', rimKg: 1.4, rimSpec: c.specs.wheels.front_rim,
    spokes: 'front_spokes', spokesName: 'Front spokes & nipples',
    hub: 'front_hub', hubName: 'Front hub', hubDesc: 'Single-sided-disc front hub with speedometer drive on the right.', hubKg: 1.2,
    valve: 'front_valve_stem', valveName: 'Front valve stem',
  }, [0.62, 0, 0], 0.05);
  // both calipers are black in the 1990 / 1991 photos
  const black = (o) => o.traverse((q) => { if (q.isMesh && q.material === M.castAlu) q.material = M.blackCastAlu; });
  // front disc + caliper (LEFT)
  const fDisc = P.brakeDisc({ diameter: c.specs.brakes.front.disc_mm / 1000, thickness: 0.004, pattern: 'holes', carrierBolts: 6, boltCircle: 0.036 });
  fDisc.position.z = -(0.14 / 2 - 0.004);
  add('front_brake_disc', 'Front brake disc', 'brakes', fDisc, { parent: fwN, ex: [0.62, 0, -0.26], d: 0.1, desc: 'Drilled stainless front disc on the left of the hub.', mat: 'Stainless steel', kg: 1.1, spec: `Ø${c.specs.brakes.front.disc_mm} mm` });
  const effR = fDisc.userData.effectiveRadius;
  const calHold = new THREE.Group(); calHold.name = 'frontCaliper';
  calHold.position.set(axleL.x, axleL.y, fDisc.position.z);
  const cal = P.mirrorZ(P.caliper({ pistons: 2, type: 'floating', discThickness: 0.004 }));
  P.placeOnCircle(cal, effR, 152 * DEG, 0);
  black(cal); calHold.add(cal);
  const pads = take(cal, 'pads');
  add('front_brake_caliper', 'Front brake caliper', 'brakes', calHold, { parent: fsl, ex: [0.42, 0.06, -0.36], d: 0.15, desc: 'Nissin twin-piston sliding caliper mounted behind the left fork leg.', mat: 'Cast aluminium, steel pistons', kg: 0.9, spec: '2 × 27 mm pistons' });
  if (pads) add('front_brake_pads', 'Front brake pads', 'brakes', pads, { parent: cal, ex: [0.05, 0.05, -0.1], d: 0.2, desc: 'Sintered/organic pads.', mat: 'Organic resin on steel backing', kg: 0.08, spec: 'Wear limit: groove' });
  // speedometer drive
  const sdr = wrap('speedoDrive', P.lathe([[0.012, -0.012], [0.034, -0.012], [0.034, 0.008], [0.02, 0.014], [0.012, 0.014]], { axis: 'z', material: M.castAlu, closed: true, segments: 28 }), cyl(0.007, 0.03, { axis: 'x', material: M.castAlu }));
  sdr.children[1].position.set(-0.03, 0.01, 0.0);
  sdr.position.set(axleL.x, axleL.y, 0.084);
  add('speedo_drive', 'Speedometer drive gearbox', 'electrical', sdr, { parent: fsl, ex: [0.6, -0.05, 0.38], d: 0.2, desc: 'Worm-gear speedometer drive on the right of the front hub, driving the speedo by cable.', mat: 'Die-cast aluminium', kg: 0.15 });

  // fork brace + low front fender (on the sliders)
  const brace = P.bentTube([[K.clampOffset, legY + 0.28, -fSp + 0.01], [K.clampOffset + 0.005, legY + 0.37, -0.05], [K.clampOffset + 0.005, legY + 0.37, 0.05], [K.clampOffset, legY + 0.28, fSp - 0.01]], 0.009, { bendRadius: 0.05, material: M.castAlu });
  add('fork_brace', 'Fork brace', 'front', brace, { parent: fsl, ex: [0.4, 0.3, 0], d: 0.2, desc: 'Arched brace tying the two sliders together; the front fender bolts to it.', mat: 'Cast aluminium', kg: 0.35 });
  // high white front fender (F-0700) hugging the tyre at r ≈ 0.395 m from 62° (tip, 1.63 / 0.70 m) over the
  // top (0.745 m) to a long tail behind the fork that drops to ≈0.47 m (1991 photo); slider-mounted
  const fAxR = K.frontAxle;
  const fendPts = [];
  // outer contour r ≈ 0.391 m (the crown adds 18 mm to these radii); tip and tail angles off the 1991 M photo
  for (const [aw, r] of [[63.5, 0.386], [72, 0.38], [84, 0.376], [98, 0.373], [116, 0.369], [134, 0.363], [150, 0.36], [167, 0.364]]) {
    const pr = V(fAxR.x + r * Math.cos(aw * DEG), fAxR.y + r * Math.sin(aw * DEG), 0);
    fendPts.push(toLocal(pr, fsl).toArray());
  }
  const fender = P.shell(fendPts, { center: axleL.toArray(), width: [0.05, 0.118, 0.146, 0.142, 0.13, 0.136, 0.146, 0.13], crown: [0.006, 0.014, 0.018, 0.018, 0.018, 0.018, 0.018, 0.014], lip: [0.002, 0.016, 0.034, 0.052, 0.078, 0.078, 0.064, 0.03], lipWidth: 0.24, thickness: 0.0035, material: mat.body });
  add('front_fender', 'Front fender', 'bodywork', fender, { parent: fsl, ex: [0.5, 0.42, 0], d: 0, desc: 'High white front mudguard bolted to the fork sliders, with a long tail behind the fork legs that keeps spray off the engine.', mat: 'Polypropylene', kg: 0.55 });
  // white covers over the outer half of each fork leg (F-0700 ref 6, 45340): from the foot of the gaiter to the axle
  // lug, wider at both ends. Outline off the 1991 M photo (estimate), wrapped round the 54 mm slider.
  // The foot runs on below the axle to the end of the slider and hides the axle nut; the top is a wider collar with a step.
  const sleeve = (outA, outF) => sleeveGeometry([[legY - 0.098, 0.004, 0.038, 0.036], [legY - 0.055, 0.014, 0.047, outF], [legY - 0.015, 0.027, 0.057, outA], [legY + 0.025, 0.022, 0.056, outA], [legY + 0.075, 0.005, 0.044, outF], [legY + 0.13, 0, 0.041, 0.036], [legY + 0.21, 0, 0.041, 0.036], [legY + 0.283, 0.002, 0.042, 0.038], [legY + 0.292, 0.003, 0.050, 0.044], [legY + 0.345, 0.004, 0.052, 0.046], [legY + 0.398, 0.005, 0.054, 0.047]], { nu: 40 });
  const guard = (geo) => { const m = new THREE.Mesh(geo, mat.body); m.castShadow = m.receiveShadow = true; m.name = 'forkGuard'; m.position.set(K.clampOffset, 0, fSp); return m; };
  const guardR = guard(sleeve(0.05, 0.043)), guardL = guard(sleeve(0.04, 0.038)); // the left one stays under the disc cover
  add('fork_guards', 'Fork slider guards', 'front', wrap('forkGuards', guardR, P.mirrorZ(guardL)), { parent: fsl, ex: [0.45, -0.1, 0], d: 0.05, desc: 'Moulded covers over the outer half of both fork sliders, from the gaiters down to the axle lugs (F-0700).', mat: 'Polypropylene', kg: 0.4 });
  // left front disc cover (F-0700 ref 2, with the mesh vents ref 3): the 1988 left-side photo shows the shape, the
  // 1990 L and 1991 M photos its rim behind the wheel, and stopper 45335-MW2-000 is listed for 1990–94. The RD08
  // photo shows a bare disc, so the black scheme goes without.
  if (!mat.dark) {
    const dcM = mat.colorIndex === 1 ? M.blackPlastic : mat.body;
    const cv = P.mirrorZ(P.lathe([[0, 0], [0.128, 0], [0.139, -0.004], [0.142, -0.012], [0.139, -0.012], [0.127, -0.004], [0, -0.004]].reverse(), { axis: 'z', segments: 56, material: dcM, name: 'cover' }));
    const vents = new THREE.Group(); vents.name = 'vents';
    // raised scoop with three slanted openings, and a block of small holes behind it (1988 left photo)
    const scoop = P.plate(P.roundedHull([[0.012, 0.075, 0.012], [0.03, -0.062, 0.012], [-0.05, -0.07, 0.012], [-0.075, 0.06, 0.016]]), 0.01, { material: dcM, bevel: 0.004 });
    scoop.position.z = -0.003; vents.add(scoop);
    for (const y of [0.05, 0.006, -0.038]) { const vt = P.plate([[0.016, y - 0.02], [-0.022, y - 0.006], [-0.028, y + 0.024], [0.01, y + 0.012]], 0.002, { material: mat.colorIndex === 1 ? M.greyPlastic : M.blackPlastic, bevel: 0.0004 }); vt.position.z = -0.0082; vents.add(vt); }
    const dots = new P.GeoBuilder();
    for (const [x, y] of [[-0.1, -0.012], [-0.118, 0.006], [-0.1, 0.02], [-0.118, 0.036], [-0.1, 0.05], [-0.114, -0.028], [-0.096, -0.044]]) dots.add(new THREE.CircleGeometry(0.0058, 14).rotateY(Math.PI), new THREE.Matrix4().makeTranslation(x, y, -0.0008));
    const dm = new THREE.Mesh(dots.build(), M.blackPlastic); dm.name = 'holes';
    const dc = wrap('frontDiscCover', cv, vents, dm);
    dc.position.set(axleL.x, axleL.y, -(fSp + 0.047)); dc.rotation.z = -K.rake;
    add('front_disc_cover', 'Front disc cover, left', 'front', dc, { parent: fsl, ex: [0.5, -0.05, -0.42], d: 0.05, desc: 'Round moulded cover over the front disc and caliper on the left fork leg, with three meshed air openings.', mat: 'Polypropylene', kg: 0.3 });
  }

  // ═══════════════ HANDLEBAR & CONTROLS ═══════════════
  const bc = top.userData.barCenter.clone().add(new THREE.Vector3(0, 0.225, 0));
  const hb = P.handlebar({ width: 0.80, rise: 0.022, sweep: 0.075, crossbar: false, material: M.blackSteel, endLength: 0.21 });
  hb.position.copy(bc);
  hb.rotation.z = -K.rake + 4 * DEG; // keep the bar upright in bike space (slightly rolled back)
  add('handlebar', 'Handlebar', 'controls', hb, { parent: steer, ex: [0.12, 0.72, 0], d: 0.1, desc: 'Black 22 mm steel handlebar (NH-105) — wide, flat touring bend.', mat: 'Steel, black', kg: 1.1, spec: '≈ 800 mm wide' });
  c.handlebar = hb;
  const mnt = (obj, side, dist, roll = 0) => hb.mount(obj, side, dist, roll);
  const gl = mnt(P.grip({ length: 0.12 }), 'left', 0.12);
  add('grip_left', 'Left grip', 'controls', gl, { parent: hb, ex: [0, 0.04, -0.14], d: 0.15, desc: 'Rubber hand grip.', mat: 'Rubber', kg: 0.08 });
  const gr = mnt(P.grip({ length: 0.12 }), 'right', 0.12);
  add('throttle_grip', 'Throttle grip', 'controls', gr, { parent: hb, ex: [0, 0.04, 0.14], d: 0.15, desc: 'Twist-grip on a plastic throttle tube pulling the push-pull cables.', mat: 'Rubber on ABS tube', kg: 0.1 });
  c.throttleGrip = gr;
  const th = mnt(P.throttleHousing(), 'right', 0.155);
  add('throttle_housing', 'Throttle housing', 'controls', th, { parent: hb, ex: [0.03, 0.08, 0.12], d: 0.15, desc: 'Two-piece throttle housing with pull and return cable outlets.', mat: 'Moulded plastic', kg: 0.06 });
  const lvR = P.lever({ type: 'brake', length: 0.17 });
  take(lvR, 'masterCylinder');
  const lr = mnt(lvR, 'right', 0.185, -18);
  add('front_brake_lever', 'Front brake lever', 'controls', lr, { parent: hb, ex: [0.08, 0.06, 0.1], d: 0.15, desc: 'Forged front brake lever acting on the bar-mounted master cylinder.', mat: 'Forged aluminium', kg: 0.1 });
  const mcy = mnt(P.masterCylinder(), 'right', 0.19, -18);
  add('front_master_cyl', 'Front brake master cylinder', 'brakes', mcy, { parent: hb, ex: [0.05, 0.16, 0.08], d: 0.15, desc: 'Front master cylinder with integral fluid reservoir and sight glass.', mat: 'Cast aluminium', kg: 0.35, spec: 'DOT 4, 1/2" bore' });
  const ll = mnt(P.lever({ type: 'clutch', length: 0.17 }), 'left', 0.185, -18);
  add('clutch_lever', 'Clutch lever & perch', 'controls', ll, { parent: hb, ex: [0.08, 0.06, -0.1], d: 0.15, desc: 'Cable clutch lever with barrel adjuster and starter-interlock switch.', mat: 'Forged aluminium', kg: 0.18 });
  c.levers = { brake: lr, clutch: ll };
  const swL = mnt(P.switchHousing({ buttons: 3 }), 'left', 0.235);
  add('switchgear_left', 'Left switchgear', 'electrical', swL, { parent: hb, ex: [0.02, 0.1, -0.06], d: 0.15, desc: 'Lights, dip, indicators and horn switches.', mat: 'ABS plastic', kg: 0.12 });
  const swR = mnt(P.switchHousing({ buttons: 2 }), 'right', 0.235);
  add('switchgear_right', 'Right switchgear (start / kill)', 'electrical', swR, { parent: hb, ex: [0.02, 0.1, 0.06], d: 0.15, desc: 'Engine stop switch and electric-start button.', mat: 'ABS plastic', kg: 0.1 });
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const mi = mnt(P.mirror({ shape: 'round', stemLength: 0.17, headW: 0.134, headH: 0.112, stemMaterial: M.blackSteel }), side, 0.2);
    mi.position.x += 0.02;
    { const mh = mi.getObjectByName('head'); if (mh) mh.position.x -= 0.008; } // stem ends inside the housing, behind the glass
    add(`mirror_${side}`, `Mirror, ${side}`, 'controls', mi, { parent: hb, ex: [0, 0.18, s * 0.12], d: 0.05, desc: 'Oval rear-view mirror on a long black stalk.', mat: 'ABS housing, glass', kg: 0.2 });
  }

  // blue Dakar-style handguards (53100-MW2 hand-guard set, photo 1991 M): a tall moulded blade
  // ahead of each grip, clamped at the lever perch and wrapping round to the bar end
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const e = hb.userData.ends[side].pos;
    const ez = Math.abs(e.z);
    // boxy shield: a broad front face and two side walls reaching back to the lever (1991 M side photo, 1990 L
    // three-quarter photo; outline is an estimate). The outer half of the grip stays open, as in the photos.
    const zc = s * (ez - 0.13);
    const blade = new THREE.Mesh(hoodGeometry([[-0.078, 0.104, 0.09, 0.04], [-0.046, 0.143, 0.086, 0.063], [0, 0.149, 0.085, 0.069], [0.034, 0.15, 0.085, 0.069], [0.072, 0.127, 0.085, 0.066], [0.108, 0.101, 0.087, 0.05]].map(([y, xf, xr, hw]) => [e.x + xf, e.y + y, e.x + xr, e.y + y, hw, zc]), { n: 5, nu: 20, nv: 30, thickness: 0.003 }), mat.colorIndex === 1 ? mat.body : mat.accentPlastic);
    blade.name = 'blade'; blade.castShadow = blade.receiveShadow = true;
    const clampB = P.roundedBox(0.03, 0.024, 0.024, 0.006, { material: M.blackPlastic });
    clampB.position.set(e.x + 0.018, e.y - 0.002, s * (ez - 0.172));
    const arm2 = P.roundedBox(0.112, 0.022, 0.016, 0.005, { material: M.blackPlastic });
    arm2.position.set(e.x + 0.086, e.y + 0.006, s * (ez - 0.158)); arm2.rotation.y = -s * 0.2;
    const hg = new THREE.Group(); hg.name = `handguard_${side}`; hg.add(blade, clampB, arm2);
    add(`handguard_${side}`, `Handguard, ${side}`, 'controls', hg, { parent: hb, ex: [0.08, 0.2, s * 0.2], d: 0.12, desc: 'Tall moulded knuckle guard (standard on the Dominator) on an arm from the lever perch, keeping wind and roost off the rider\'s fingers.', mat: 'Polypropylene, scheme colour', kg: 0.18 });
  }

  // brake hose: master cylinder → left caliper (route in steer space)
  const mcRoot = toRoot(new THREE.Vector3(0.022, -0.02, -0.04), mcy);
  const mcS = toLocal(mcRoot, steer);
  const calS = new THREE.Vector3(axleL.x + effR * Math.cos(152 * DEG) - 0.01, axleL.y + effR * Math.sin(152 * DEG) + 0.03, -fSp + 0.035);
  const hose = P.hose([mcS.toArray(), [mcS.x + 0.06, mcS.y - 0.1, 0.05], [0.07, 0.0, -0.02], [0.0, -0.1, -fSp + 0.04], [K.clampOffset - 0.035, -0.35, -fSp + 0.03], calS.toArray()], 0.004, { material: M.rubber, clamps: false });
  add('front_brake_hose', 'Front brake hose', 'brakes', hose, { parent: steer, ex: [0.3, 0.2, -0.3], d: 0.15, desc: 'Rubber hydraulic hose with banjo fittings from the master cylinder to the caliper, clipped to the left fork leg.', mat: 'Reinforced rubber', kg: 0.15 });

  // ═══════════════ REAR: SWINGARM, PRO-LINK, WHEEL ═══════════════
  const armVec = K.rearAxle.clone().sub(K.pivot);
  const armLen = armVec.length();
  const armAng = Math.atan2(-armVec.y, -armVec.x); // rotation so that local −X points to the axle
  const sa = b.node('swingarm', b.root, K.pivot.toArray());
  sa.rotation.z = armAng;
  b.rig.swingarm = sa;
  const rwN = b.node('rearWheel', sa, [-armLen, 0, 0]);
  b.rig.rearWheel = rwN;
  const arm = P.swingarmBox({ length: armLen, pivotWidth: 0.21, axleWidth: 0.245, height: 0.064, heightAxle: 0.046, armWidth: 0.036, braceX: 0.19, style: 'alu', linkMount: false, chainSlider: false, material: mat.swingarm, axleSlot: 0.034 });
  const adj = take(arm, 'chainAdjusters');
  add('swingarm', 'Swingarm', 'rear', arm, { parent: sa, ex: [-0.2, -0.2, 0], d: 0.15, desc: 'Box-section aluminium Pro-Link swingarm (with "PRO-LINK" decal) pivoting on needle bearings in the frame plates.', mat: 'Aluminium alloy extrusion', kg: 3.9, spec: `${(armLen * 1000).toFixed(0)} mm pivot–axle` });
  add('chain_adjusters', 'Chain adjusters', 'rear', adj, { parent: sa, ex: [-0.75, -0.12, 0.3], d: 0.2, desc: 'Snail/bolt-type chain adjusters at the swingarm ends with alignment marks.', mat: 'Steel', kg: 0.15 });
  // swingarm decal (PRO-LINK)
  const plDecal = c.decals?.prolink;
  if (plDecal) {
    for (const s of [-1, 1]) {
      const d = P.decalPlane(plDecal, 0.235, 0.044, { segW: 4, segH: 2 });
      // PRO-LINK sits towards the axle, x 0.07–0.29 (1991 M photo); the arm's flat flank slopes 9 mm/m in plan
      d.position.set(-0.34, 0, s * 0.1262); d.rotation.y = -0.0165 * s;
      if (s < 0) d.rotation.y += Math.PI;
      arm.add(d);
    }
  }
  // pivot bolt
  const pb = wrap('pivotBolt', cyl(0.009, 0.3, { axis: 'z', material: M.steel }), P.nut({ d: 0.016, type: 'flange' }));
  pb.children[1].position.z = 0.15;
  add('swingarm_pivot_bolt', 'Swingarm pivot bolt', 'hardware', pb, { parent: sa, ex: [0.05, -0.15, 0.4], d: 0.2, desc: 'Through-bolt for the swingarm needle bearings.', mat: 'Steel', kg: 0.5, spec: 'M16, 90 N·m' });
  // chain slider & guide
  const csl = P.chainSlider({ length: 0.24, armH: 0.064, armW: 0.036 });
  csl.position.set(-0.12, 0, -0.098);
  add('chain_slider', 'Chain slider', 'drivetrain', csl, { parent: sa, ex: [-0.15, 0.05, -0.32], d: 0.2, desc: 'Wear pad protecting the swingarm from the chain near the pivot.', mat: 'UHMW polyethylene', kg: 0.1 });
  const cgd = P.chainGuide({ length: 0.12, height: 0.05 });
  cgd.position.set(-armLen + 0.16, -0.034, K.chainZ);
  add('chain_guide', 'Chain guide', 'drivetrain', cgd, { parent: sa, ex: [-0.35, -0.2, -0.3], d: 0.2, desc: 'Guide on the lower chain run ahead of the rear sprocket.', mat: 'Nylon on steel bracket', kg: 0.12 });

  // Pro-Link: rocker on the swingarm, pull rods to the frame, shock between rocker and frame
  const A = toLocal(K.rockerA, sa), Sx = toLocal(K.rockerS, sa), Lx = toLocal(K.rockerL, sa);
  const rkN = b.node('nx_rocker', sa, A.toArray());
  const rocker = P.linkPlate({ pivots: [[0, 0], [Sx.x - A.x, Sx.y - A.y], [Lx.x - A.x, Lx.y - A.y]], radius: 0.017, thickness: 0.008, double: 0.034, boss: 0.05, material: M.castAlu });
  add('prolink_rocker', 'Pro-Link rocker arm', 'rear', rocker, { parent: rkN, ex: [-0.05, -0.32, 0.12], d: 0.25, desc: 'Triangular cast rocker pinned under the swingarm: the shock and the pull rods attach to it, giving the rising-rate Pro-Link action.', mat: 'Forged aluminium, needle bearings', kg: 0.8 });
  const brk = P.linkPlate({ pivots: [[0, 0], [0.025, 0.04], [-0.03, 0.04]], radius: 0.014, thickness: 0.005, double: 0.06, material: mat.swingarm });
  brk.position.copy(A);
  add('swingarm_link_bracket', 'Swingarm rocker bracket', 'rear', brk, { parent: sa, ex: [-0.2, -0.26, 0], d: 0.2, desc: 'Lugs welded under the swingarm carrying the rocker pivot.', mat: 'Aluminium', kg: 0.2 });
  const Fp = K.linkF, Lp = K.rockerL;
  const dbLen = Fp.distanceTo(Lp);
  const dbN = b.node('nx_pullrods', b.root, Fp.toArray());
  dbN.rotation.z = Math.atan2(Lp.y - Fp.y, Lp.x - Fp.x);
  const db = P.dogbone({ length: dbLen, gap: 0.05, radius: 0.014, thickness: 0.008, material: M.castAlu });
  add('prolink_pull_rods', 'Pro-Link pull rods (dog bones)', 'rear', db, { parent: dbN, ex: [0.05, -0.36, 0.12], d: 0.25, desc: 'Twin connecting rods from the rocker to the frame bracket under the swingarm pivot.', mat: 'Forged aluminium', kg: 0.4, spec: `${(dbLen * 1000).toFixed(0)} mm centres` });
  const shN = b.node('nx_shock', b.root, K.rockerS.toArray());
  const shLen = K.shockTop.distanceTo(K.rockerS);
  shN.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), K.shockTop.clone().sub(K.rockerS).normalize());
  const shk = P.shock({ length: shLen, bodyDia: 0.044, springDia: 0.062, wire: 0.0095, coils: 8, reservoir: 'piggyback', springColor: mat.dark ? '#c9a227' : '#d6b13a' });
  add('rear_shock', 'Rear shock absorber', 'rear', shk, { parent: shN, ex: [0.05, 0.22, 0.42], d: 0.25, desc: 'Showa gas-charged single shock with piggy-back reservoir and threaded spring-preload adjuster.', mat: 'Aluminium body, chrome shaft, steel spring', kg: 2.6, spec: `${c.specs.suspension.rear.travel_mm} mm wheel travel, ${c.specs.suspension.rear.adjust}` });
  c.shock = { node: shN, obj: shk, rocker: rkN, pullrods: dbN, A, S: Sx, L: Lx, dbLen, restLen: shLen };
  // pivot bolts ride on the members they pin: frame bolts on the root, rocker bolts on the rocker
  const boltAt = (name, pts) => { const g0 = new THREE.Group(); g0.name = name; for (const p of pts) { const bo = P.bolt({ d: 0.012, len: 0.08, head: 'flange' }); bo.position.set(p.x, p.y, 0.04); g0.add(bo); } return g0; };
  add('linkage_bolts', 'Linkage pivot bolts (frame side)', 'hardware', boltAt('linkBoltsFrame', [K.linkF, K.shockTop]), { ex: [0, -0.45, 0.5], d: 0.3, desc: 'Pivot bolts for the shock top eye and the pull-rod frame mount (grease the needle bearings at every tyre change).', mat: 'Steel', kg: 0.15, spec: 'M12' });
  add('rocker_bolts', 'Rocker pivot bolts', 'hardware', boltAt('linkBoltsRocker', [V(0, 0, 0), Sx.clone().sub(A), Lx.clone().sub(A)]), { parent: rkN, ex: [-0.05, -0.5, 0.5], d: 0.3, desc: 'Rocker pivot, shock lower-eye and pull-rod bolts running in needle bearings.', mat: 'Steel', kg: 0.15, spec: 'M12' });

  // rear axle
  const rAx = wrap('rearAxle', cyl(0.0095, 0.29, { axis: 'z', material: M.steel }), P.nut({ d: 0.019, type: 'flange' }));
  rAx.children[1].position.z = 0.145;
  rAx.position.set(-armLen, 0, 0);
  add('rear_axle', 'Rear axle & nut', 'hardware', rAx, { parent: sa, ex: [-0.8, -0.05, 0.4], d: 0.25, desc: 'Rear wheel spindle through the swingarm adjuster blocks.', mat: 'Steel', kg: 0.55, spec: 'Ø19 mm, 90 N·m' });

  // rear wheel
  wheelParts(c, rwN, { rimInch: 17, rimWidth: 2.5, tireSize: c.specs.wheels.rear_tire, hubLength: 0.17, spokes: 32 }, {
    tire: 'rear_tire', tireName: 'Rear tyre', tireDesc: 'Trail-pattern rear tyre on the 17-inch rim (a road-biased size for the Dominator).', tireKg: 5.6,
    rim: 'rear_rim', rimName: 'Rear rim', rimKg: 1.7, rimSpec: c.specs.wheels.rear_rim,
    spokes: 'rear_spokes', spokesName: 'Rear spokes & nipples',
    hub: 'rear_hub', hubName: 'Rear hub & cush drive', hubDesc: 'Rear hub with rubber cush-drive dampers in the sprocket carrier.', hubKg: 1.9,
    valve: 'rear_valve_stem', valveName: 'Rear valve stem',
  }, [-0.62, 0, 0], 0.05);
  const rDisc = P.brakeDisc({ diameter: c.specs.brakes.rear.disc_mm / 1000, thickness: 0.0045, pattern: 'holes', carrierBolts: 6, boltCircle: 0.036 });
  rDisc.position.z = 0.17 / 2 - 0.004;
  add('rear_brake_disc', 'Rear brake disc', 'brakes', rDisc, { parent: rwN, ex: [-0.62, 0, 0.3], d: 0.1, desc: 'Rear disc on the right of the hub (European RD02 — US NX had a drum).', mat: 'Stainless steel', kg: 0.9, spec: `Ø${c.specs.brakes.rear.disc_mm} mm` });
  const rSp = P.sprocket({ teeth: K.rearTeeth, material: M.aluminum });
  rSp.position.z = K.chainZ;
  add('rear_sprocket', 'Rear sprocket', 'drivetrain', rSp, { parent: rwN, ex: [-0.62, 0, -0.3], d: 0.1, desc: 'Rear sprocket bolted to the cush-drive carrier.', mat: 'Steel / aluminium', kg: 0.7, spec: `${K.rearTeeth} T, 520` });
  // rear caliper on a bracket (above the swingarm, ahead of the axle)
  const rEff = rDisc.userData.effectiveRadius;
  const rcH = new THREE.Group(); rcH.name = 'rearCaliper';
  rcH.position.set(-armLen, 0, rDisc.position.z);
  const rcal = P.caliper({ pistons: 1, type: 'floating', discThickness: 0.0045 });
  const rcAng = 62 * DEG - armAng;
  P.placeOnCircle(rcal, rEff, rcAng, 0);
  black(rcal); rcH.add(rcal);
  const rpads = take(rcal, 'pads');
  add('rear_brake_caliper', 'Rear brake caliper & bracket', 'brakes', rcH, { parent: sa, ex: [-0.6, 0.2, 0.42], d: 0.15, desc: 'Single-piston sliding caliper on a bracket that floats on the axle, located by the swingarm.', mat: 'Cast aluminium', kg: 0.7, spec: '1 × 34 mm piston' });
  if (rpads) add('rear_brake_pads', 'Rear brake pads', 'brakes', rpads, { parent: rcal, ex: [0, 0.05, 0.12], d: 0.2, desc: 'Rear disc pads.', mat: 'Organic resin', kg: 0.06 });

  // translucent cover under the rear disc (F-1300 ref 14): a sector plate with two windows. Outline off the 1991 M photo
  // (estimate). It runs up between the disc and the arm; the folded end lips of the fiche drawing are left out.
  {
    const v2 = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
    const out = P.filletPolygon(v2([[-0.008, 0.264], [-0.01, 0.194], [0.034, 0.194], [0.078, 0.211], [0.118, 0.244], [0.148, 0.29], [0.166, 0.343], [0.146, 0.35], [0.088, 0.325], [0.062, 0.297], [0.03, 0.27]]), 0.006, 3);
    const win = (p) => P.filletPolygon(v2(p), 0.003, 2).map((q) => [q.x, q.y]);
    const dcr = P.plate(out, 0.0016, { material: mat.discCover, bevel: 0, holes: [win([[0.014, 0.238], [0.014, 0.218], [0.056, 0.222], [0.066, 0.244]]), win([[0.09, 0.262], [0.078, 0.236], [0.1, 0.25], [0.122, 0.28], [0.116, 0.296]])] });
    dcr.position.z = 0.0853;
    const hold = wrap('rearDiscCover', dcr); c.localize(hold, sa);
    add('rear_disc_cover', 'Rear disc cover', 'brakes', hold, { parent: sa, ex: [-0.6, -0.16, 0.42], d: 0.15, desc: 'Pale plastic cover below the rear disc, screwed to the caliper bracket (F-1300 ref 14). Outline estimated from the 1991 side photo.', mat: 'Translucent plastic', kg: 0.06 });
  }

  // ═══════════════ FOOT CONTROLS ═══════════════
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    let fp = P.footpeg({ serrated: true, rubber: true });
    if (s < 0) fp = P.mirrorZ(fp);
    fp.position.set(K.footpeg.x, K.footpeg.y, s * 0.15);
    add(`footpeg_${side}`, `Rider footpeg, ${side}`, 'controls', fp, { ex: [0.02, -0.12, s * 0.35], d: 0.1, desc: 'Folding steel footpeg with removable rubber cover (serrated steel underneath for off-road).', mat: 'Steel, rubber', kg: 0.35 });
    let pp = P.footpeg({ serrated: false, rubber: true, length: 0.085 });
    if (s < 0) pp = P.mirrorZ(pp);
    pp.position.set(0.226, 0.4, s * 0.158); // on the cast step holder's rear boss (1991 photo)
    add(`pillion_peg_${side}`, `Pillion footrest, ${side}`, 'controls', pp, { ex: [-0.05, -0.1, s * 0.3], d: 0.1, desc: 'Folding rubber-covered passenger footrest.', mat: 'Steel, rubber', kg: 0.25 });
  }
  // brake pedal (right) + rear master cylinder
  const bpN = b.node('nx_brakePedal', b.root, [K.footpeg.x + 0.035, K.footpeg.y - 0.012, 0.142]);
  const bp = P.brakePedal({ length: 0.19 });
  bp.traverse((o) => { if (o.isMesh) o.material = M.blackSteel; });
  bp.rotation.z = -0.27; // forward and down UNDER the clutch dome (it used to cross the cover face)
  add('rear_brake_pedal', 'Rear brake pedal', 'controls', bp, { parent: bpN, ex: [0.12, -0.15, 0.32], d: 0.1, desc: 'Forged steel brake pedal pivoting below the right footpeg, pushing the rear master cylinder.', mat: 'Forged steel', kg: 0.45 });
  c.brakePedal = bp;
  const rmc = wrap('rearMC', cyl(0.011, 0.07, { material: M.blackCastAlu }), P.lathe([[0, 0], [0.017, 0], [0.017, 0.045], [0.014, 0.05], [0, 0.05]], { material: M.lensClear, segments: 20 }), cyl(0.003, 0.09, { material: M.darkSteel }));
  rmc.children[0].position.set(K.footpeg.x + 0.05, K.footpeg.y + 0.06, 0.128);
  rmc.children[0].rotation.z = -0.25;
  rmc.children[1].position.set(0.43, 0.56, 0.118); // reservoir top 15 mm below header B (it used to touch the pipe)
  rmc.children[2].position.set(K.footpeg.x + 0.07, K.footpeg.y + 0.01, 0.128);
  add('rear_master_cyl', 'Rear brake master cylinder & reservoir', 'brakes', rmc, { ex: [0.05, 0.1, 0.36], d: 0.15, desc: 'Rear master cylinder behind the right footpeg with a remote translucent reservoir.', mat: 'Cast aluminium / polypropylene reservoir', kg: 0.35 });
  const rcRoot = toRoot(new THREE.Vector3(-armLen + rEff * Math.cos(rcAng), rEff * Math.sin(rcAng) + 0.02, rDisc.position.z + 0.02), sa);
  const rhose = P.hose([[K.footpeg.x + 0.045, K.footpeg.y + 0.095, 0.128], [0.44, 0.46, 0.12], [0.3, 0.44, 0.118], [rcRoot.x + 0.05, rcRoot.y + 0.03, 0.115], rcRoot.toArray()], 0.0038, { material: M.rubber, clamps: false });
  add('rear_brake_hose', 'Rear brake hose', 'brakes', rhose, { ex: [-0.2, 0.05, 0.42], d: 0.15, desc: 'Hydraulic hose from the rear master cylinder along the swingarm to the caliper.', mat: 'Reinforced rubber', kg: 0.1 });
  // gear lever (left)
  const slN = b.node('nx_shiftLever', b.root, [K.crank.x - 0.11, K.crank.y + 0.035, -0.135]);
  const sl = P.mirrorZ(P.shiftLever({ length: 0.165 }));
  sl.rotation.z = -0.12;
  add('shift_lever', 'Gear-change lever', 'controls', sl, { parent: slN, ex: [0.1, -0.12, -0.36], d: 0.1, desc: 'Left-foot gear lever on the shift spindle (1-down, 4-up).', mat: 'Forged steel, rubber toe peg', kg: 0.3 });
  // side stand (left)
  const ssN = b.node('nx_sidestand', b.root, [0.63, 0.268, -0.104]);
  const ss = P.mirrorZ(P.sidestand({ length: 0.3 }));
  ss.position.z = 0; // node holds the pivot
  add('sidestand', 'Side stand', 'controls', ss, { parent: ssN, ex: [0.05, -0.22, -0.3], d: 0.1, desc: 'Spring-loaded side stand with ignition cut-off switch.', mat: 'Forged steel', kg: 0.9 });
  c.sidestandNode = ssN;

  // ═══════════════ CHAIN ═══════════════
  const fsRoot = K.crank.clone().add(K.countershaft);
  const ch = P.chain({ frontCenter: [fsRoot.x, fsRoot.y], frontTeeth: K.frontTeeth, rearCenter: [K.rearAxle.x, K.rearAxle.y], rearTeeth: K.rearTeeth, side: K.chainZ });
  add('drive_chain', 'Drive chain', 'drivetrain', ch, { ex: [-0.1, -0.32, -0.42], d: 0.2, desc: 'O-ring sealed #520 drive chain on the left.', mat: 'Steel, nitrile O-rings', kg: 1.8, spec: `${c.specs.transmission.chain}, ${ch.userData.links} links` });
  c.chain = { obj: ch, front: new THREE.Vector2(fsRoot.x, fsRoot.y), rr: ch.userData.rearPitchRadius };
  // chain guard (on the swingarm, top run)
  const cgPts = [[-0.08, 0.045, -0.105], [-0.25, 0.048, -0.108], [-0.42, 0.04, -0.108]];
  const cgg = P.shell(cgPts, { width: 0.06, crown: 0.008, lip: 0.02, lipWidth: 0.35, thickness: 0.003, up: [0, 1, -0.35], material: M.blackPlastic });
  add('chain_guard', 'Chain guard', 'bodywork', cgg, { parent: sa, ex: [-0.2, 0.15, -0.35], d: 0, desc: 'Plastic guard over the top chain run on the swingarm.', mat: 'Polypropylene', kg: 0.2 });

  // geometry for the sim / camera
  g.wheelbase = K.wb;
  g.frontWheelRadius = K.rF; g.rearWheelRadius = K.rR;
  g.frontAxle.copy(K.frontAxle); g.rearAxle.copy(K.rearAxle);
  g.swingarmPivot.copy(K.pivot);
  g.rakeDeg = c.specs.chassis.rake_deg; g.trail = K.trail;
  g.frontTravel = K.frontTravel; g.rearTravel = K.rearTravel;
  const gripRoot = toRoot(hb.userData.ends.right.pos.clone(), hb);
  g.grip.copy(gripRoot);
  g.footpeg.set(K.footpeg.x, K.footpeg.y + 0.01, 0.2);
}
