// XT600 rolling chassis: steering head & 41 mm fork, 21"/18" gold-rim spoked wheels, disc brakes front
// (267 mm) and rear (220 mm), aluminium swingarm with Monocross rising-rate linkage, #520 chain.
import * as THREE from 'three';
import {
  tripleClamp, forkLeg, spokeWheel, caliper, swingarmBox, shock as mkShock, linkPlate, dogbone, chain as mkChain,
  chainGuide, plate, lathe, roundedBox, roundedHull, bentTube, tube, hose, decalPlane, placeOnCircle, mirrorZ, nut, bolt, plateGeometry, circlePoints,
} from '../../core/primitives.js';
import { M, decal } from '../../core/materials.js';
import { V3, DEG, take, wrap, mesh } from './kit.js';
import { ringsToGeometry } from './surf.js';

export function buildChassis(K) {
  const { model, add, L, pal } = K;
  const g = model.geometry;
  // ═══════════════ STEERING ═══════════════
  const steer = model.node('steer', model.root, L.headBottom.toArray());
  steer.rotation.z = L.rake;
  model.rig.steer = steer;
  const forkSlider = model.node('forkSlider', steer, [0, 0, 0]);
  model.rig.forkSlider = forkSlider;
  const ax = L.axleSteer; // front axle in steer space
  const frontWheel = model.node('frontWheel', forkSlider, [ax.x, ax.y, 0]);
  model.rig.frontWheel = frontWheel;
  const F = L.fork;
  const S = (o) => ({ parent: steer, ...o });

  const bot = tripleClamp({ kind: 'bottom', spacing: F.spacing, offset: F.offset, tubeDia: F.innerDia, stemDia: 0.028, stemLength: L.headLen + 0.05, thickness: 0.04, material: M.castAlu });
  bot.position.y = F.bottomClampY;
  add('bottom_triple_clamp', 'Lower triple clamp & steering stem', 'front', bot, S({
    explode: [0.32, -0.18, 0], delay: 0.3,
    desc: 'Forged lower yoke with pressed-in steering stem; pinch-clamps both 41 mm fork tubes and carries the front fender.', material: 'Forged aluminium / steel stem', mass: 1.3, spec: `${(F.offset * 1000).toFixed(0)} mm offset, ${(F.spacing * 1000).toFixed(0)} mm tube centres`,
  }));
  const top = tripleClamp({ kind: 'top', spacing: F.spacing, offset: F.offset, tubeDia: F.innerDia, barMounts: true, barMountSpacing: 0.075, barX: -0.004, riserHeight: 0.03, material: M.castAlu });
  top.position.y = F.topClampY;
  add('top_triple_clamp', 'Upper triple clamp & bar risers', 'front', top, S({
    explode: [0.3, 0.42, 0], delay: 0.22,
    desc: 'Upper yoke with integral handlebar risers and clamps; holds the ignition switch and instrument bracket.', material: 'Cast aluminium', mass: 0.8, spec: '7/8" (22 mm) bar clamps',
  }));
  K.barCenterSteer = top.userData.barCenter.clone().add(V3(0, F.topClampY, 0));
  for (const [id, name, y] of [['steering_bearing_lower', 'Lower steering bearing', -0.004], ['steering_bearing_upper', 'Upper steering bearing', L.headLen + 0.004]]) {
    const b = lathe([[0.0145, -0.007], [0.026, -0.007], [0.026, 0.007], [0.0145, 0.007], [0.0145, -0.007]], { material: M.stainless, closed: true, segments: 32 });
    b.position.y = y;
    add(id, name, 'front', b, S({ explode: [0.3, y < 0 ? -0.3 : 0.6, 0], delay: 0.35, desc: 'Taper-roller steering-head bearing and races.', material: 'Bearing steel', mass: 0.1, spec: '30 × 52 × 16 mm' }));
  }
  const stemNut = lathe([[0.0, 0], [0.022, 0], [0.022, 0.012], [0.019, 0.015], [0.0, 0.015]], { material: M.chrome, segments: 6 });
  stemNut.position.y = F.topClampY + 0.011;
  add('steering_stem_nut', 'Steering-stem nut', 'hardware', stemNut, S({ explode: [0.3, 0.6, 0], delay: 0.2, desc: 'Large chromed crown nut on top of the steering stem.', material: 'Chromed steel', mass: 0.05, spec: 'M24, 110 Nm' }));

  // ── fork legs ──
  const legs = {};
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const leg = forkLeg({ innerDia: F.innerDia, outerDia: F.outerDia, length: F.length, sliderLength: F.sliderLength, axleDrop: 0.10, gaiter: true, caliperLugs: side === 'left', side, sliderMaterial: pal.forkLeg });
    const z = s * F.spacing / 2;
    const stan = take(leg, 'stanchion'), sl = take(leg, 'slider'), gai = forkBoot(F, ax, pal.gaiter); leg.gaiter?.removeFromParent();
    const cap = take(stan, 'cap');
    const wS = wrap(`forkTube_${side}`, [stan], [ax.x, ax.y, z]);
    add(`fork_tube_${side}`, `Fork inner tube (${side})`, 'front', wS, S({
      explode: [0.45, 0.12, s * 0.2], delay: 0.3,
      desc: '41 mm hard-chromed fork stanchion clamped in both yokes; damper rod and spring inside.', material: 'Hard-chromed steel tube', mass: 1.2, spec: `Ø ${(F.innerDia * 1000).toFixed(0)} mm, ${(F.travel * 1000).toFixed(0)} mm travel`,
    }));
    const wC = wrap(`forkCap_${side}`, [cap], [ax.x, ax.y, z]);
    add(`fork_cap_${side}`, `Fork top cap (${side})`, 'front', wC, S({
      explode: [0.45, 0.55, s * 0.2], delay: 0.25, desc: 'Fork top cap / spring seat with air-bleed valve.', material: 'Aluminium', mass: 0.05, spec: 'air valve',
    }));
    const wL = wrap(`forkSlider_${side}`, [sl], [ax.x, ax.y, z]);
    add(`fork_slider_${side}`, `Fork lower leg / slider (${side})`, 'front', wL, {
      parent: forkSlider, explode: [0.55, -0.1, s * 0.22], delay: 0.3,
      desc: side === 'left' ? 'Cast-aluminium lower leg with axle lug and the twin caliper-mounting ears (disc on the left).' : 'Cast-aluminium lower leg with axle pinch clamp.',
      material: 'Cast aluminium alloy', mass: 1.1, spec: 'damper-rod fork, SAE 10 oil',
    });
    if (gai) {
      gai.position.set(ax.x, ax.y + gai.position.y, z);
      add(`fork_gaiter_${side}`, `Fork gaiter (${side})`, 'front', gai, {
        parent: forkSlider, explode: [0.5, 0.05, s * 0.3], delay: 0.2,
        desc: 'Concertina fork boot (43F-23191, Chappy Red on the red/white bike as in the 1988 brochure) protecting the stanchion and seal from grit.', material: 'Rubber', mass: 0.12, spec: 'concertina',
      });
    }
    legs[side] = { gai, z };
  }
  K.gaiters = [legs.left.gai, legs.right.gai].filter(Boolean);

  // ═══════════════ FRONT WHEEL ═══════════════
  const fw = spokeWheel({ rimInch: L.tF.rimInch, rimWidth: 1.6, tireSize: L.tireF, spokes: K.specs.wheels.spokes_front || 36, hubLength: 0.128 /* leaves room for the disc cover between disc and fork leg */, knobby: true, knobPattern: 'dualsport',
    rimMaterial: pal.rim, spokeMaterial: pal.spokes, hubMaterial: pal.hub, disc: { diameter: (K.specs.brakes.front.disc_mm || 267) / 1000, pattern: 'holes', carrierBolts: 6, side: 'left', thickness: 0.004, material: pal.disc } });
  splitWheel(K, fw, 'front', frontWheel, [0.62, -0.02, 0], 0.2);
  const discZ = fw.userData.discZ;
  // axle & speedo drive (non-rotating, on the slider)
  const fAxle = wrap('frontAxle', [mesh(new THREE.CylinderGeometry(0.0085, 0.0085, F.spacing + 0.06, 16).rotateX(Math.PI / 2), M.steel, 'axle'), placeNut(F.spacing / 2 + 0.028)], [ax.x, ax.y, 0]);
  add('front_axle', 'Front axle & nut', 'front', fAxle, { parent: forkSlider, explode: [0.62, -0.25, 0.25], delay: 0.35, desc: 'Hollow 17 mm front axle with castellated nut and split pin.', material: 'Steel', mass: 0.35, spec: 'Ø 17 mm, 105 Nm' });
  const spd = new THREE.Group();
  spd.add(lathe([[0.012, 0], [0.034, 0], [0.034, 0.018], [0.012, 0.018], [0.012, 0]], { axis: 'z', material: M.castAlu, closed: true, segments: 28 }));
  const spdOut = lathe([[0, 0], [0.006, 0], [0.006, 0.03], [0, 0.03]], { material: M.castAlu, segments: 12 });
  spdOut.position.set(-0.02, 0.02, 0.01); spdOut.rotation.z = 0.5; spd.add(spdOut);
  spd.position.set(ax.x, ax.y, 0.064);
  add('speedo_drive', 'Speedometer drive gearbox', 'front', spd, { parent: forkSlider, explode: [0.62, -0.1, 0.32], delay: 0.3, desc: 'Worm-gear speedometer drive clamped between the hub and the right fork leg; drives the speedo cable.', material: 'Cast aluminium, nylon gears', mass: 0.12, spec: 'cable drive' });

  // front caliper — behind the left leg
  const eff = ((K.specs.brakes.front.disc_mm || 267) / 1000) / 2 - 0.017;
  const cal = caliper({ pistons: 1, type: 'floating', pistonDia: 0.038, discThickness: 0.004, material: pal.engineBlack }) /* black in the brochure */;
  const pads = take(cal, 'padPlates'); const padsF = take(cal, 'padFriction') || take(cal, 'pads');
  const calAng = 155 * DEG;
  const calG = wrap('frontCaliper', [cal]);
  // caliper is a +Z-piston design; disc on the left → mirror so the piston is inboard
  const calM = mirrorZ(calG, { mirrorPosition: false });
  placeOnCircle(calM, eff, calAng, discZ);
  calM.position.add(V3(ax.x, ax.y, 0));
  add('front_caliper', 'Front brake caliper', 'brakes', calM, { parent: forkSlider, explode: [0.45, -0.05, -0.38], delay: 0.3, desc: 'Single-piston sliding (floating) caliper on the left fork leg.', material: 'Cast aluminium, steel piston', mass: 0.75, spec: 'Ø 38 mm piston, sliding' });
  const padG = wrap('frontPads', [pads, padsF].filter(Boolean));
  const padM = mirrorZ(padG, { mirrorPosition: false });
  placeOnCircle(padM, eff, calAng, discZ); padM.position.add(V3(ax.x, ax.y, 0));
  add('front_brake_pads', 'Front brake pads', 'brakes', padM, { parent: forkSlider, explode: [0.45, -0.05, -0.5], delay: 0.36, desc: 'Pair of sintered/organic brake pads.', material: 'Organic friction compound on steel backing', mass: 0.08, spec: 'pair' });
  const calBr = plate(roundedHull([[0, 0, 0.022], [0.07, -0.02, 0.012], [0.05, 0.05, 0.01]]), 0.007, { material: M.castAlu, holes: [{ x: 0, y: 0, r: 0.009 }] });
  calBr.position.set(ax.x, ax.y, -F.spacing / 2 + 0.02); calBr.rotation.z = calAng - Math.PI / 2 - 0.3;
  add('front_caliper_bracket', 'Front caliper bracket', 'brakes', calBr, { parent: forkSlider, explode: [0.45, -0.18, -0.3], delay: 0.32, desc: 'Bracket locating the sliding caliper on the left fork leg (via the slide pins).', material: 'Cast aluminium', mass: 0.18, spec: '2 × M8 slide pins' });
  // Chappy Red disc cover 1VJ-25715. Both brochure photos and the 2012 photo show a channel over the front half of the
  // disc: a wide face outside, a narrower one inside, open at the rear for the caliper. Angles and widths are photo estimates.
  const rO = (K.specs.brakes.front.disc_mm || 267) / 2000 + 0.0075, zO = discZ - 0.0077, zI = discZ + 0.0095, tG = 0.0022;
  const sec = [[0.086, zO], [0.112, zO], [rO - 0.003, zO], [rO - 0.0008, zO + 0.0008], [rO, zO + 0.003], [rO, zI - 0.003], [rO - 0.0008, zI - 0.0008], [rO - 0.003, zI], [0.102, zI], [0.102, zI - tG], [rO - tG - 0.0012, zI - tG], [rO - tG, zI - tG - 0.0012],
    [rO - tG, zO + tG + 0.0012], [rO - tG - 0.0012, zO + tG], [0.112, zO + tG], [0.086, zO + tG]];
  const gRings = Array.from({ length: 65 }, (_, i) => { const a = (-98 + (212 * i) / 64) * DEG, r = sec.map(([q, z]) => V3(q * Math.cos(a), q * Math.sin(a), z)); r.profile2D = sec; return r; });
  const dg = mesh(ringsToGeometry(gRings, sec.length, true), pal.redPlastic, 'discCover');
  dg.position.set(ax.x, ax.y, 0);
  add('front_disc_guard', 'Front disc guard', 'brakes', dg, { parent: forkSlider, explode: [0.45, -0.25, -0.55], delay: 0.08, desc: 'Chappy Red moulded disc cover (1VJ-25715): a channel over the front half of the disc, open at the rear where the caliper sits.', material: 'Polypropylene, red', mass: 0.15, spec: 'Ténéré style' });

  // ═══════════════ SWINGARM ═══════════════
  const sa = model.node('swingarm', model.root, L.pivot.toArray());
  model.rig.swingarm = sa;
  const armAng = Math.atan2(L.pivot.y - L.rearAxle.y, L.pivot.x - L.rearAxle.x);
  const arm = swingarmBox({ length: L.armLen, pivotWidth: 0.212, axleWidth: 0.236, height: 0.058, heightAxle: 0.044, armWidth: 0.03, braceX: 0.235, style: 'alu', linkMount: false, chainSlider: true, material: pal.swingarm });
  arm.rotation.z = armAng;
  const slider = take(arm, 'chainSlider');
  const adjusters = take(arm, 'chainAdjusters');
  // MONOCROSS decal on both arms
  const mono = decal((ctx, w, h) => {
    // brochure close-up (MC-XT600-88E): wide upright solid red capitals and a red
    // underline bar, straight on the silver-painted arm
    ctx.clearRect(0, 0, w, h);
    ctx.font = `900 ${h * 0.98}px Arial Black, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${h * 0.04}px`;
    ctx.fillStyle = ctx.strokeStyle = pal.secondary; ctx.lineWidth = h * 0.07; ctx.lineJoin = 'miter'; // wide and heavy in the photo
    ctx.save(); ctx.translate(w / 2, h * 0.41); ctx.scale(Math.min(2, (w * 0.95) / (ctx.measureText('MONO CROSS').width || 1)), 0.9); ctx.fillText('MONO CROSS', 0, 0); ctx.strokeText('MONO CROSS', 0, 0); ctx.restore();
    ctx.fillRect(w * 0.02, h * 0.84, w * 0.96, h * 0.12);
  }, { width: 1024, height: 112, key: `xt600-mono6-${pal.secondary}` });
  // brochure: ~300 mm red outlined lettering along the middle of each arm. The arm's outer face is
  // kinked and tapered (z 0.124 → 0.118), so project the decal onto it instead of a fixed z.
  const armMeshes = arm.children.filter((o) => o.isMesh);
  arm.updateMatrixWorld(true);
  for (const s of [-1, 1]) {
    const d = decalPlane(mono, 0.27, 0.036, { segW: 24, segH: 2 });
    d.position.set(-0.325, 0.001, s * 0.16);
    if (s < 0) d.rotation.y = Math.PI;
    arm.add(d);
    d.conformTo(armMeshes, { offset: 0.0007, maxDist: 0.06 });
  }
  add('swingarm', 'Swingarm', 'rear', arm, { parent: sa, explode: [-0.28, -0.12, 0], delay: 0.3, desc: 'Box-section high-tensile steel swingarm in silver with red MONO CROSS decals; pivots on needle bearings with grease nipples, carries the relay-arm mount underneath.', material: 'High-tensile steel, silver paint', mass: 4.2, spec: `${(L.armLen * 1000).toFixed(0)} mm pivot-axle` });
  const sl2 = wrap('chainSliderPart', [slider]); sl2.rotation.z = armAng;
  add('chain_slider', 'Chain slider', 'drivetrain', sl2, { parent: sa, explode: [-0.12, 0.05, -0.32], delay: 0.25, desc: 'Plastic rubbing block protecting the swingarm from the chain near the pivot.', material: 'UHMW polyethylene', mass: 0.08, spec: 'replaceable' });
  const adj2 = wrap('chainAdjusterPart', [adjusters]); adj2.rotation.z = armAng;
  add('chain_adjusters', 'Chain adjusters', 'rear', adj2, { parent: sa, explode: [-0.62, -0.08, 0.32], delay: 0.35, desc: 'Snail/bolt-type adjusters at the axle ends for setting chain slack (30–40 mm).', material: 'Steel', mass: 0.12, spec: '30–40 mm slack' });
  const pivShaft = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.265, 16).rotateX(Math.PI / 2), M.steel, 'pivotShaft');
  pivShaft.add(placeNut(0.124));
  add('swingarm_pivot_shaft', 'Swingarm pivot shaft', 'rear', pivShaft, { parent: sa, explode: [-0.1, -0.12, 0.55], delay: 0.35, desc: 'Through-bolt pivot shaft running in needle bearings and bushes.', material: 'Steel', mass: 0.4, spec: 'Ø 17 mm, 85 Nm' });
  const pivBr = new THREE.Group();
  for (const s of [-1, 1]) { const b = lathe([[0.009, -0.012], [0.02, -0.012], [0.02, 0.012], [0.009, 0.012], [0.009, -0.012]], { axis: 'z', material: M.stainless, closed: true, segments: 24 }); b.position.z = s * 0.085; pivBr.add(b); }
  add('swingarm_pivot_bearings', 'Swingarm pivot bearings', 'rear', pivBr, { parent: sa, explode: [-0.1, -0.2, 0.45], delay: 0.4, desc: 'Needle-roller bearings and dust seals in the swingarm pivot tube.', material: 'Bearing steel', mass: 0.08, spec: '2 × needle bearing' });

  // ── rear wheel ──
  const rwPos = L.rearAxle.clone().sub(L.pivot);
  const rearWheel = model.node('rearWheel', sa, [rwPos.x, rwPos.y, 0]);
  model.rig.rearWheel = rearWheel;
  const rw = spokeWheel({ rimInch: L.tR.rimInch, rimWidth: 2.5, tireSize: L.tireR, spokes: K.specs.wheels.spokes_rear || 36, hubLength: 0.17, knobby: true, knobPattern: 'dualsport',
    rimMaterial: pal.rim, spokeMaterial: pal.spokes, hubMaterial: pal.hub,
    disc: { diameter: (K.specs.brakes.rear.disc_mm || 220) / 1000, pattern: 'holes', carrierBolts: 4, side: 'right', thickness: 0.0045, material: pal.disc },
    sprocket: { teeth: L.fd.rear, side: 'left', thickness: 0.007, material: pal.sprocket } });
  splitWheel(K, rw, 'rear', rearWheel, [-0.62, -0.02, 0], 0.2);
  const rDiscZ = rw.userData.discZ, rSprZ = rw.userData.sprocketZ;
  K.rearSprocketZ = rSprZ;
  const rAxle = wrap('rearAxle', [mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.29, 16).rotateX(Math.PI / 2), M.steel, 'axle'), placeNut(0.135)], [rwPos.x, rwPos.y, 0]);
  add('rear_axle', 'Rear axle & nut', 'rear', rAxle, { parent: sa, explode: [-0.75, -0.25, 0.3], delay: 0.35, desc: 'Rear axle through the swingarm end plates and chain adjusters.', material: 'Steel', mass: 0.5, spec: 'Ø 20 mm, 105 Nm' });
  // rear caliper on top of the disc (right side), torque-arm bracket
  const effR = ((K.specs.brakes.rear.disc_mm || 220) / 1000) / 2 - 0.016;
  const rcal = caliper({ pistons: 1, type: 'floating', pistonDia: 0.034, discThickness: 0.0045, material: pal.engineBlack });
  const rpads = take(rcal, 'padPlates'); const rpadsF = take(rcal, 'padFriction') || take(rcal, 'pads');
  const rcalAng = 78 * DEG;
  placeOnCircle(rcal, effR, rcalAng, rDiscZ); rcal.position.add(V3(rwPos.x, rwPos.y, 0));
  add('rear_caliper', 'Rear brake caliper', 'brakes', rcal, { parent: sa, explode: [-0.55, 0.32, 0.42], delay: 0.3, desc: 'Single-piston floating caliper sitting on top of the rear disc, mounted on a bracket that slides with the axle.', material: 'Cast aluminium', mass: 0.6, spec: 'Ø 34 mm piston' });
  const rpadG = wrap('rearPads', [rpads, rpadsF].filter(Boolean));
  placeOnCircle(rpadG, effR, rcalAng, rDiscZ); rpadG.position.add(V3(rwPos.x, rwPos.y, 0));
  add('rear_brake_pads', 'Rear brake pads', 'brakes', rpadG, { parent: sa, explode: [-0.55, 0.32, 0.55], delay: 0.36, desc: 'Rear brake pad pair.', material: 'Organic compound, steel backing', mass: 0.06, spec: 'pair' });
  const rcb = plate(roundedHull([[0, 0, 0.022], [0.075, 0.035, 0.012], [0.02, 0.085, 0.014]]), 0.007, { material: M.castAlu, holes: [{ x: 0, y: 0, r: 0.010 }] });
  rcb.position.set(rwPos.x, rwPos.y, rDiscZ + 0.016);
  add('rear_caliper_bracket', 'Rear caliper bracket & torque arm', 'brakes', rcb, { parent: sa, explode: [-0.6, 0.2, 0.3], delay: 0.32, desc: 'Caliper carrier pivoting on the axle, located by a slot on the swingarm.', material: 'Cast aluminium', mass: 0.25, spec: 'axle mounted' });

  // ═══════════════ LINKAGE & SHOCK ═══════════════
  const lk = L.link;
  const rot = (v, a) => V3(v.x * Math.cos(a) - v.y * Math.sin(a), v.x * Math.sin(a) + v.y * Math.cos(a), v.z);
  const rockerNode = model.node('rocker', sa, lk.rockerPivot.clone().sub(L.pivot).toArray());
  model.rig.extra.rocker = rockerNode;
  const rk = linkPlate({ pivots: [[0, 0], [lk.rockerShock.x - lk.rockerPivot.x, lk.rockerShock.y - lk.rockerPivot.y], [lk.rockerDog.x - lk.rockerPivot.x, lk.rockerDog.y - lk.rockerPivot.y]], radius: 0.016, thickness: 0.01, boss: 0.05, double: 0.034, material: pal.engineBlack });
  add('linkage_rocker', 'Linkage rocker (relay arm)', 'rear', rk, { parent: rockerNode, explode: [0.0, -0.42, 0], delay: 0.4, desc: 'Triangular relay arm under the swingarm: shock bottom, swingarm and dog-bones meet here to give the Monocross its rising rate.', material: 'Forged aluminium, needle bearings', mass: 0.6, spec: '3 pivots, needle bearings' });
  const rmb = new THREE.Group();
  for (const s of [-1, 1]) { const p = plate(roundedHull([[0, 0, 0.014], [0.015, 0.055, 0.016], [-0.03, 0.05, 0.012]]), 0.006, { material: pal.engineBlack, holes: [{ x: 0, y: 0, r: 0.006 }] }); p.position.z = s * 0.031; rmb.add(p); }
  rmb.position.copy(lk.rockerPivot.clone().sub(L.pivot));
  add('swingarm_link_mount', 'Swingarm linkage lug', 'rear', rmb, { parent: sa, explode: [-0.28, -0.24, 0], delay: 0.3, desc: 'Lug welded under the swingarm carrying the rocker-arm pivot.', material: 'Aluminium', mass: 0.15, spec: 'M12 pivot' });
  const dogNode = model.node('dogbones', model.root, lk.frameDog.toArray());
  model.rig.extra.dogbones = dogNode;
  const dlen = lk.frameDog.distanceTo(lk.rockerDog);
  const dogAng0 = Math.atan2(lk.rockerDog.y - lk.frameDog.y, lk.rockerDog.x - lk.frameDog.x);
  const db = dogbone({ length: dlen, gap: 0.052, material: pal.engineBlack });
  db.rotation.z = dogAng0;
  add('linkage_dogbones', 'Linkage connecting rods (dog-bones)', 'rear', db, { parent: dogNode, explode: [0.12, -0.5, 0], delay: 0.42, desc: 'Pair of connecting links from the frame bracket to the relay arm.', material: 'Forged aluminium', mass: 0.3, spec: `${(dlen * 1000).toFixed(0)} mm centres` });
  const shockNode = model.node('shock', model.root, lk.rockerShock.toArray());
  model.rig.extra.shock = shockNode;
  const shLen0 = lk.rockerShock.distanceTo(lk.shockTop);
  shockNode.quaternion.setFromUnitVectors(V3(0, 1, 0), lk.shockTop.clone().sub(lk.rockerShock).normalize());
  const sh = mkShock({ length: shLen0, bodyDia: 0.044, springDia: 0.07, wire: 0.0105, coils: 8, reservoir: 'none', springColor: K.pal.shockSpring, bodyMaterial: M.anodizedBlack });
  K.shockObj = sh;
  add('rear_shock', 'Rear shock absorber (Monocross)', 'rear', sh, { parent: shockNode, explode: [0.05, -0.05, 0.0], delay: 0.45, desc: 'De Carbon-type gas/oil monoshock (2KF-22210, Yamaha Black body and spring) and threaded preload collars, working through the rising-rate linkage.', material: 'Steel body, chromed shaft, steel spring', mass: 3.2, spec: `${(shLen0 * 1000).toFixed(0)} mm eye-to-eye, ${(K.specs.suspension.rear.travel_mm)} mm wheel travel` });

  // ═══════════════ CHAIN ═══════════════
  const ch = mkChain({ pitch: 0.015875, frontCenter: [L.csWorld.x, L.csWorld.y], frontTeeth: L.fd.front, rearCenter: [L.rearAxle.x, L.rearAxle.y], rearTeeth: L.fd.rear, side: L.chainZ });
  K.chainObj = ch;
  add('drive_chain', 'Drive chain', 'drivetrain', ch, { explode: [-0.25, -0.33, -0.5], delay: 0.22, desc: 'Final-drive roller chain, left side.', material: 'Steel, O-ring sealed', mass: 1.7, spec: `${K.specs.transmission.chain || '#520'}, ${ch.userData.links} links, ${L.fd.front}/${L.fd.rear}` });
  const cg = chainGuide({ length: 0.13, height: 0.05, gap: 0.022 });
  const cgP = L.rearAxle.clone().lerp(L.pivot, 0.4).sub(L.pivot);
  cg.position.set(cgP.x, cgP.y - 0.04, L.chainZ); cg.rotation.z = armAng;
  add('chain_guide', 'Chain guide', 'drivetrain', cg, { parent: sa, explode: [-0.4, -0.3, -0.42], delay: 0.25, desc: 'Plastic guide under the swingarm keeping the lower chain run aligned with the rear sprocket.', material: 'Nylon, steel bracket', mass: 0.15, spec: 'bolt-on' });
  // chain guard on top of the chain
  const guard = mesh(plateGeometry([[0.0, 0.0], [-0.44, 0.0], [-0.46, 0.022], [-0.02, 0.03]], 0.05, { bevel: 0.002 }), M.blackPlastic, 'chainGuard');
  guard.position.set(-0.06, 0.04, L.chainZ - 0.005); guard.rotation.z = armAng;
  const guardWrap = wrap('chainGuardPart', [guard]);
  add('chain_guard', 'Chain guard', 'bodywork', guardWrap, { parent: sa, explode: [-0.4, 0.25, -0.45], delay: 0.05, desc: 'Black plastic guard over the top chain run, bolted to the swingarm.', material: 'Polypropylene', mass: 0.2, spec: '2 bolts' });

  return { steer, forkSlider, frontWheel, sa, rearWheel, rockerNode, dogNode, shockNode, armAng, dogAng0, dlen, shLen0 };
}

function placeNut(z) {
  const n = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 6).rotateX(Math.PI / 2), M.zincBolt, 'nut');
  n.position.z = z;
  return n;
}

/** Rubber fork boot: 21 folds from low on the slider up to the lower clamp (photo: y 0.86 to 0.56). Origin = lower end. */
function forkBoot(F, ax, material) {
  const y0 = 0.25, y1 = F.bottomClampY - 0.021 - ax.y, H = y1 - y0, n = 21, rb = F.outerDia / 2 + 0.0012;
  const pr = [[rb, 0], [rb + 0.0055, 0], [rb + 0.0055, 0.012]], pitch = (H - 0.024) / n;
  for (let i = 0; i < n; i++) { const y = 0.012 + pitch * i; pr.push([rb + 0.0025, y + pitch * 0.18], [rb + 0.0088, y + pitch * 0.5], [rb + 0.0088, y + pitch * 0.72]); }
  pr.push([rb + 0.004, H - 0.012], [rb + 0.004, H], [F.innerDia / 2 + 0.0008, H], [F.innerDia / 2 + 0.0008, H - 0.004], [rb, H - 0.012], [rb, 0]);
  const boot = lathe(pr, { material, segments: 36, closed: true, creaseAngle: 60 });
  const g = new THREE.Group(); g.name = 'gaiter'; g.position.y = y0; g.userData.length = H; g.add(boot);
  return g;
}

/** Break a spokeWheel into its individually selectable parts. */
function splitWheel(K, w, which, node, explodeBase, delay) {
  const { add, L } = K;
  const ex = (dx = 0, dy = 0, dz = 0) => [explodeBase[0] + dx, explodeBase[1] + dy, explodeBase[2] + dz];
  const sizeStr = which === 'front' ? L.tireF : L.tireR;
  const tireMesh = take(w, 'tire');
  add(`${which}_tire`, `${which === 'front' ? 'Front' : 'Rear'} tyre`, 'wheels', tireMesh, { parent: node, explode: ex(which === 'front' ? 0.12 : -0.12, 0, 0), delay,
    desc: `Dual-sport knobbly tyre ${sizeStr} on a tubed rim.`, material: 'Rubber compound, nylon carcass', mass: which === 'front' ? 4.2 : 6.5, spec: which === 'front' ? K.specs.wheels.front_tire : K.specs.wheels.rear_tire });
  const rim = take(w, 'rim');
  add(`${which}_rim`, `${which === 'front' ? 'Front' : 'Rear'} rim`, 'wheels', rim, { parent: node, explode: ex(0, 0, 0), delay,
    desc: 'Gold-anodised aluminium alloy rim (Takasago/DID style) — a period XT600 hallmark.', material: 'Aluminium alloy, gold anodised', mass: which === 'front' ? 0.85 : 1.1, spec: which === 'front' ? K.specs.wheels.front_rim : K.specs.wheels.rear_rim });
  const sp = wrap(`${which}Spokes`, [take(w, 'spokes'), take(w, 'nipples')]);
  add(`${which}_spokes`, `${which === 'front' ? 'Front' : 'Rear'} spokes & nipples`, 'wheels', sp, { parent: node, explode: ex(0, 0, which === 'front' ? 0.0 : 0.0), delay: delay + 0.05,
    desc: '36 bright plated steel spokes, cross-3 lacing, as on both brochure bikes.', material: 'Steel, zinc plated', mass: 0.7, spec: `${which === 'front' ? K.specs.wheels.spokes_front : K.specs.wheels.spokes_rear} spokes, 3-cross` });
  const hub = take(w, 'hub');
  add(`${which}_hub`, `${which === 'front' ? 'Front' : 'Rear'} hub`, 'wheels', hub, { parent: node, explode: ex(0, 0, 0.0), delay: delay + 0.1,
    desc: `Cast aluminium ${which} hub with sealed ball bearings${which === 'rear' ? ' and the rubber-damped sprocket carrier' : ''}.`, material: 'Cast aluminium', mass: which === 'front' ? 1.0 : 1.8, spec: 'sealed bearings' });
  const locks = take(w, 'rimLocks');
  if (locks) add(`${which}_rim_lock`, `${which === 'front' ? 'Front' : 'Rear'} rim lock`, 'wheels', locks, { parent: node, explode: ex(0, 0.08, 0.15), delay: delay + 0.1, desc: 'Rim lock (security bolt) preventing the tyre slipping on the rim at low pressures.', material: 'Steel/aluminium', mass: 0.07, spec: '1 per rim' });
  const valve = take(w, 'valve');
  if (valve) add(`${which}_valve_stem`, `${which === 'front' ? 'Front' : 'Rear'} tube valve`, 'wheels', valve, { parent: node, explode: ex(0, -0.08, 0.15), delay: delay + 0.1, desc: 'Inner-tube valve stem (Schrader).', material: 'Brass, rubber', mass: 0.01, spec: 'TR4' });
  const disc = take(w, 'disc');
  if (disc) add(`${which}_brake_disc`, `${which === 'front' ? 'Front' : 'Rear'} brake disc`, 'brakes', disc, { parent: node, explode: ex(0, 0, disc.position.z < 0 ? -0.28 : 0.28), delay: delay + 0.05,
    desc: which === 'front' ? 'Large drilled solid disc on the left of the front hub.' : 'Drilled solid rear disc on the right of the hub.', material: 'Stainless steel', mass: which === 'front' ? 1.1 : 0.7, spec: `Ø ${which === 'front' ? K.specs.brakes.front.disc_mm : K.specs.brakes.rear.disc_mm} mm` });
  const spr = take(w, 'sprocket');
  if (spr) add('rear_sprocket', 'Rear sprocket', 'drivetrain', spr, { parent: node, explode: ex(0, 0, -0.3), delay: delay + 0.05, desc: 'Rear sprocket bolted to the hub carrier, left side.', material: 'Steel', mass: 0.8, spec: `${L.fd.rear} T, 520 pitch` });
  return w;
}
