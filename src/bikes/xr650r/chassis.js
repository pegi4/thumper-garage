// Honda XR650R chassis: aluminium semi-double-cradle frame + bolt-on alu subframe, KYB 46 mm conventional
// leading-axle fork, Pro-Link rear (alu swingarm, shock arm + connecting rods), wheels and brakes.
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, D2R, mk, group, take, stdMat, M4, mergeGeos, panelGeometry } from './util.js';
import { panelShell, pl, smoothClosed } from './surf.js';

export function buildChassis(ctx) {
  const { b, L, C } = ctx;
  const add = ctx.add;
  const frameMat = stdMat(`xr650r:frame:${C.frame}`, { color: new THREE.Color(C.frame), metalness: 0.62, roughness: 0.32 });
  const castMat = stdMat(`xr650r:frameCast:${C.frame}`, { color: new THREE.Color(C.frame).multiplyScalar(1.02), metalness: 0.58, roughness: 0.42 });
  ctx.frameMat = frameMat;
  const rim = stdMat(`xr650r:rim:${C.rims}`, { color: new THREE.Color(C.rims), metalness: 0.72, roughness: 0.28 });
  ctx.rimMat = rim; // configurator rim-finish slot (src/bikes/xr650r/slots.js) swaps this on the rim meshes only
  const hubMat = stdMat('xr650r:hub', { color: 0xc4c7c9, metalness: 0.9, roughness: 0.38 });
  const s = (z, k) => z * k;

  // ════════════════════ FRAME ════════════════════
  const hb = L.headBottom, ht = L.headTop;
  const headTube = P.lathe([[0.019, -0.012], [0.032, -0.012], [0.032, 0.004], [0.029, 0.01], [0.029, L.headLen - 0.01], [0.032, L.headLen - 0.004], [0.032, L.headLen + 0.012], [0.019, L.headLen + 0.012], [0.019, -0.012]], { closed: true, segments: 32, material: castMat });
  headTube.position.copy(hb); headTube.rotation.z = L.rake;
  // cast head junction (gusset block joining spars & downtube)
  const hj = new THREE.Group();
  const hjo = [[hb.x + 0.01, hb.y + 0.02], [ht.x + 0.005, ht.y - 0.02], [ht.x - 0.05, ht.y - 0.06], [hb.x - 0.12, hb.y + 0.03], [hb.x - 0.07, hb.y - 0.035]];
  const hjm = mk(P.plateGeometry(P.filletPolygon(hjo, 0.015, 4), 0.07, { bevel: 0.008, bevelSegments: 3 }), castMat, 'junction');
  hj.add(headTube, hjm);
  add({ id: 'steering_head', name: 'Steering head (cast)', group: 'frame', object: hj, parent: b.root, explode: [0, 0, 0],
    info: { desc: `Cast-aluminium steering head and gusset block; the twin spars and the downtube are welded to it. Rake ${L.rakeDeg}°, trail ${(L.trail * 1000).toFixed(0)} mm.`, material: 'Cast aluminium (A356-T6)', massKg: 1.6, spec: `Rake ${L.rakeDeg}° / trail ${(L.trail * 1000).toFixed(0)} mm` } });

  for (const side of [-1, 1]) {
    const nm = side < 0 ? 'left' : 'right';
    const pts = [[ht.x - 0.025, ht.y - 0.065, side * 0.034], [0.96, 0.95, side * 0.088], [0.83, 0.885, side * 0.113], [0.7, 0.832, side * 0.118], [0.605, 0.79, side * 0.118], [0.563, 0.735, side * 0.116]];
    const spar = P.rectTube(pts, 0.03, 0.068, { material: frameMat, cornerRadius: 0.007, bendRadius: 0.12, scaleH: (t) => 1.1 - 0.25 * t });
    add({ id: `frame_spar_${nm}`, name: `Main spar (${nm})`, group: 'frame', object: spar, parent: b.root,
      info: { desc: 'Extruded aluminium box-section spar running from the steering head over the cylinder head to the swingarm pivot section.', material: 'Extruded aluminium alloy (6000 series)', massKg: 1.7, spec: '30 × 68 mm box' } });
    // pivot section (cast). Realism review: the old plate was a ~150 mm-wide flat slab that read as a block of
    // billet in every side view. Re-traced from the 2003 Commons close-up + studio photo: the spar drops behind
    // the carb as a ≈75–90 mm box section, swells only round the pivot boss / peg mount, and keeps a lower lobe
    // for the Pro-Link connecting-rod mount. The face is crowned (box section, not a slab) and carries raised
    // bosses at the pivot and rear engine mount.
    // Bike pass: photo + OM 2007 p56/57 show the upright standing almost vertical (x 0.51 to 0.565 at y 0.67), not
    // leaning forward to the carburettor. Contour is a photo estimate; pivot, mounts and link points are unchanged.
    const front = [[0.304, 0.534], [0.33, 0.553], [0.38, 0.566], [0.44, 0.558], [0.485, 0.561], [0.515, 0.582], [0.545, 0.584], [0.575, 0.564], [0.64, 0.556], [0.69, 0.562], [0.74, 0.586], [0.775, 0.625]];
    const rear = [[0.304, 0.507], [0.318, 0.488], [0.36, 0.468], [0.43, 0.455], [0.5, 0.464], [0.55, 0.489], [0.62, 0.506], [0.69, 0.516], [0.74, 0.527], [0.775, 0.544]];
    const po = [...front.map(([y, x]) => [x, y]), ...rear.slice().reverse().map(([y, x]) => [x, y])];
    const zCrown = (x, y) => {
      const xf = pl(front, y), xr = pl(rear, y);
      const u = Math.min(1, Math.abs((x - (xf + xr) / 2) / Math.max(0.02, (xf - xr) / 2)));
      return 0.006 * (1 - u * u);
    };
    // Realism review: built as a cast shell (smooth radial grid + 8 mm rolled edge) instead of an extruded
    // slab whose long cap triangles showed faceted, streaky shading in every close-up; the pivot / mount
    // holes are covered by the raised bosses and their bolts.
    const plate = mk(panelShell(P.filletPolygon(po, 0.012, 4), (x, y) => 0.013 + 1.5 * zCrown(x, y), { thickness: 0.004, roll: 0.008, flange: 0.018, side, samples: 150, rings: 16 }), castMat, 'pivotPlate');
    plate.position.z = side * (0.118 - 0.003);
    // raised cast bosses: swingarm pivot and rear-upper engine mount
    const bossG = [];
    for (const [x, y, r, h] of [[L.pivot.x, L.pivot.y, 0.03, 0.01], [0.566, 0.535, 0.02, 0.007]]) {
      bossG.push([P.latheGeometry([[r * 0.45, 0], [r, 0], [r, h * 0.6], [r - h * 0.4, h], [r * 0.45, h]], { segments: 32, axis: 'z', closed: true }), M4([x, y, side > 0 ? 0.012 : -0.012], side > 0 ? [0, 0, 0] : [0, Math.PI, 0])]);
    }
    const boss = mk(mergeGeos(bossG), castMat, 'pivotBosses');
    plate.add(boss);
    add({ id: `pivot_plate_${nm}`, name: `Swingarm pivot plate (${nm})`, group: 'frame', object: plate, parent: b.root,
      info: { desc: 'Cast pivot section carrying the swingarm pivot bolt, the rear engine mounts and the footpeg mount.', material: 'Cast aluminium', massKg: 1.4, spec: 'Pivot Ø17 mm bolt' } });
    // cradle rail under the engine
    const rail = P.bentTube([[0.962, 0.45, 0], [0.936, 0.388, side * 0.045], [0.872, 0.322, side * 0.056], [0.64, 0.322, side * 0.066], [0.545, 0.325, side * 0.106]], 0.016, { material: frameMat, bendRadius: 0.05 });
    add({ id: `cradle_rail_${nm}`, name: `Lower cradle rail (${nm})`, group: 'frame', object: rail, parent: b.root,
      info: { desc: 'Round aluminium tube splitting off the downtube and running under the engine back to the pivot section (semi-double cradle).', material: 'Aluminium tube', massKg: 0.6, spec: 'Ø32 mm' } });
    // subframe rails (bolt-on)
    const up = P.rectTube([[0.61, 0.772, side * 0.1], [0.45, 0.79, side * 0.092], [0.3, 0.845, side * 0.088], [0.15, 0.895, side * 0.083], [-0.11, 0.925, side * 0.075]], 0.022, 0.03, { material: frameMat, bendRadius: 0.1, cornerRadius: 0.005 });
    add({ id: `subframe_upper_${nm}`, name: `Subframe upper rail (${nm})`, group: 'frame', object: up, parent: b.root, explode: [-0.12, 0.18, side * 0.06], explodeDelay: 0.25,
      info: { desc: 'Bolt-on aluminium subframe rail supporting seat, rear fender and airbox.', material: 'Aluminium square tube', massKg: 0.45, spec: '22 × 30 mm' } });
    const lo = P.rectTube([[0.555, 0.55, side * 0.11], [0.38, 0.65, side * 0.098], [0.18, 0.82, side * 0.087], [0.11, 0.884, side * 0.083]], 0.02, 0.026, { material: frameMat, bendRadius: 0.1, cornerRadius: 0.005 });
    add({ id: `subframe_lower_${nm}`, name: `Subframe lower stay (${nm})`, group: 'frame', object: lo, parent: b.root, explode: [-0.12, 0.12, side * 0.06], explodeDelay: 0.25,
      info: { desc: 'Diagonal stay from the pivot section up to the subframe rail.', material: 'Aluminium tube', massKg: 0.3, spec: '20 × 26 mm' } });
    // footpeg bracket
    const fpb = mk(P.plateGeometry(P.filletPolygon([[0.515, 0.38], [0.6, 0.38], [0.6, 0.43], [0.515, 0.43]], 0.008, 3), 0.05, { bevel: 0.004 }), castMat, 'pegBracket');
    fpb.position.z = side * 0.135;
    add({ id: `footpeg_bracket_${nm}`, name: `Footpeg bracket (${nm})`, group: 'frame', object: fpb, parent: b.root,
      info: { desc: 'Steel-reinforced cast mount bolted to the bottom of the pivot section; carries the folding footpeg.', material: 'Cast aluminium / steel', massKg: 0.25, spec: '' } });
    // upper engine hangers
    const hang = mk(P.plateGeometry(P.roundedHull([[0.86, 0.87, 0.018], [0.835, 0.745, 0.014]]), 0.006, { holes: [{ x: 0.835, y: 0.745, r: 0.005 }], bevel: 0.0012 }), frameMat, 'hanger');
    hang.position.z = side * 0.088;
    add({ id: `engine_hanger_${nm}`, name: `Upper engine hanger (${nm})`, group: 'frame', object: hang, parent: b.root, explode: [0, 0.12, side * 0.18], explodeDelay: 0.2,
      info: { desc: 'Bolted plate linking the cylinder head to the frame spar.', material: 'Aluminium plate', massKg: 0.12, spec: 'M10 through-bolt' } });
    const fmb = mk(P.plateGeometry(P.roundedHull([[0.958, 0.39, 0.014], [0.915, 0.41, 0.013]]), 0.006, { holes: [{ x: 0.915, y: 0.41, r: 0.005 }] }), frameMat, 'frontMount');
    fmb.position.z = side * 0.062;
    add({ id: `engine_mount_front_${nm}`, name: `Front engine mount (${nm})`, group: 'frame', object: fmb, parent: b.root, explode: [0.1, 0, side * 0.15], explodeDelay: 0.2,
      info: { desc: 'Front-lower engine mounting plate between the cradle split and the crankcase.', material: 'Aluminium plate', massKg: 0.1, spec: 'M10' } });
  }
  const dt = P.bentTube([[ht.x + 0.005, hb.y + 0.05, 0], [0.988, 0.62, 0], [0.962, 0.45, 0]], 0.022, { material: frameMat, bendRadius: 0.2 });
  add({ id: 'downtube', name: 'Downtube / oil reservoir', group: 'frame', object: dt, parent: b.root,
    info: { desc: 'Large-diameter round downtube that doubles as the engine-oil reservoir for the dry-sump system, splitting into two cradle rails under the engine.', material: 'Aluminium tube', massKg: 1.1, spec: 'Ø44 mm, holds part of the 2.0 L oil' } });
  const cross = new THREE.Group();
  const ct = (p, len, r) => { const m = mk(new THREE.CylinderGeometry(r, r, len, 16).rotateX(Math.PI / 2), frameMat, 'cross'); m.position.copy(p); cross.add(m); };
  ct(V(0.585, 0.765, 0), 0.22, 0.014);
  ct(V(0.83, 0.895, 0), 0.2, 0.012);
  ct(V(L.linkF.x, L.linkF.y, 0), 0.19, 0.015);
  ct(V(-0.105, 0.93, 0), 0.165, 0.01);
  // shock top clevis
  const clev = mk(P.plateGeometry(P.roundedHull([[0.585, 0.765, 0.02], [L.shockTop.x, L.shockTop.y, 0.016]]), 0.006, { holes: [{ x: L.shockTop.x, y: L.shockTop.y, r: 0.006 }] }), castMat, 'clevis');
  clev.position.z = 0.022; cross.add(clev);
  const clev2 = clev.clone(); clev2.position.z = -0.022; cross.add(clev2);
  add({ id: 'frame_cross_members', name: 'Cross members & shock mount', group: 'frame', object: cross, parent: b.root,
    info: { desc: 'Welded cross tubes: upper shock mount behind the engine, spar brace over the head, lower link mount for the Pro-Link connecting rods, and the subframe rear loop.', material: 'Aluminium', massKg: 0.8, spec: '' } });

  // oil filler / dipstick on the frame
  const cap = P.lathe([[0, 0], [0.018, 0], [0.018, 0.012], [0.014, 0.016], [0.006, 0.018], [0.006, 0.03], [0, 0.03]], { material: M.blackPlastic, segments: 24 });
  cap.position.set(1.045, 0.935, 0);
  cap.rotation.z = 0.45;
  add({ id: 'oil_filler_cap', name: 'Oil filler cap & dipstick (frame)', group: 'cooling', object: cap, parent: b.root, explode: [0.0, 0.25, 0], explodeDelay: 0.1,
    info: { desc: 'Oil level is checked with the dipstick on top of the frame oil reservoir, just behind the steering head (engine warm, bike upright).', material: 'Plastic cap, steel dipstick', massKg: 0.05, spec: 'Oil capacity ≈ 2.0 L (SAE 10W-40)' } });

  // ════════════════════ STEERING & FRONT FORK ════════════════════
  const steer = b.node('steer', b.root, hb.toArray());
  steer.rotation.z = L.rake;
  b.rig.steer = steer;
  const fslider = b.node('forkSlider', steer);
  b.rig.forkSlider = fslider;
  b.root.updateMatrixWorld(true);
  const toSteer = (p) => { const d = p.clone().sub(hb); return V(d.x * Math.cos(L.rake) + d.y * Math.sin(L.rake), -d.x * Math.sin(L.rake) + d.y * Math.cos(L.rake), p.z); };
  ctx.toSteer = toSteer;
  const axleL = toSteer(L.frontAxle);
  const fw = b.node('frontWheel', fslider, axleL.toArray());
  b.rig.frontWheel = fw;
  const yBot = -0.03, yTop = L.headLen + 0.024;
  ctx.steerY = { yBot, yTop, axleL };
  const bot = P.tripleClamp({ kind: 'bottom', spacing: L.forkSpacing, offset: L.clampOffset, tubeDia: 0.046, stemDia: 0.028, stemLength: yTop - yBot - 0.01, material: castMat });
  bot.position.y = yBot;
  add({ id: 'triple_clamp_lower', name: 'Lower triple clamp & steering stem', group: 'front', object: bot, parent: steer, explode: [0.32, -0.05, 0], explodeDelay: 0.25,
    info: { desc: 'Forged aluminium lower yoke with pressed-in steering stem; two pinch bolts per leg. Front fender mounts underneath.', material: 'Forged aluminium, steel stem', massKg: 1.3, spec: `${(L.clampOffset * 1000).toFixed(0)} mm offset, ${(L.forkSpacing * 1000).toFixed(0)} mm spacing` } });
  const top = P.tripleClamp({ kind: 'top', spacing: L.forkSpacing, offset: L.clampOffset, tubeDia: 0.046, stemDia: 0.028, barMountSpacing: 0.1, barX: -0.004, riserHeight: 0.034, barDia: 0.0286, material: castMat });
  top.position.y = yTop;
  add({ id: 'triple_clamp_upper', name: 'Upper triple clamp & bar mounts', group: 'front', object: top, parent: steer, explode: [0.3, 0.32, 0], explodeDelay: 0.22,
    info: { desc: 'Upper yoke with rubber-damped handlebar risers for the 1⅛" tapered bar.', material: 'Forged aluminium', massKg: 0.8, spec: '28.6 mm bar clamps' } });
  const bearings = P.lathe([[0.015, 0], [0.026, 0], [0.026, 0.012], [0.015, 0.012], [0.015, 0]], { closed: true, segments: 24, material: M.steel });
  const brg = new THREE.Group(); brg.add(bearings); const b2 = bearings.clone(); b2.position.y = L.headLen - 0.012; brg.add(b2);
  add({ id: 'steering_bearings', name: 'Steering-head bearings', group: 'front', object: brg, parent: steer, explode: [0.18, 0.12, 0], explodeDelay: 0.4,
    info: { desc: 'Taper-roller bearings top and bottom of the steering head.', material: 'Bearing steel', massKg: 0.2, spec: '30 × 47 mm (approx.)' } });
  const stemNut = P.nut({ d: 0.024, type: 'flange', material: M.zincBolt });
  stemNut.rotation.x = -Math.PI / 2; stemNut.position.y = yTop + 0.011;
  add({ id: 'stem_nut', name: 'Steering-stem nut', group: 'hardware', object: stemNut, parent: steer, explode: [0.3, 0.42, 0], explodeDelay: 0.2,
    info: { desc: 'Large nut clamping the upper triple clamp onto the steering stem.', material: 'Steel', massKg: 0.06, spec: 'M24' } });

  const legTop = yTop + 0.013;
  const legLen = legTop - axleL.y;
  for (const side of [-1, 1]) {
    const nm = side < 0 ? 'left' : 'right';
    const leg = P.forkLeg({ innerDia: 0.046, outerDia: 0.058, length: legLen, sliderLength: 0.315, axleDrop: 0.07, axleOffset: L.axleOffset, axleDia: 0.02, gaiter: false, caliperLugs: side < 0, side: nm, sliderMaterial: stdMat('xr650r:slider2', { color: 0xd6d9db, metalness: 0.58, roughness: 0.34 }) /* bare cast-aluminium lowers (photo): bright, not dark grey */, capMaterial: M.aluminum });
    const pos = V(L.clampOffset, axleL.y, side * L.forkSpacing / 2);
    const stan = leg.stanchion, sl = leg.slider;
    leg.remove(stan); leg.remove(sl);
    const capM = take(stan, 'cap');
    stan.position.copy(pos); sl.position.copy(pos);
    add({ id: `fork_tube_${nm}`, name: `Fork tube / stanchion (${nm})`, group: 'front', object: stan, parent: steer, explode: [0.42, 0.18, side * 0.22], explodeDelay: 0.3,
      info: { desc: 'Hard-chromed 46 mm inner tube of the Kayaba cartridge fork, clamped in both yokes.', material: 'Hard-chromed steel tube', massKg: 1.5, spec: `Ø46 mm, ${(L.frontTravel * 1000).toFixed(0)} mm travel` } });
    const capG = new THREE.Group(); capG.add(capM); capG.position.copy(pos);
    add({ id: `fork_cap_${nm}`, name: `Fork cap / adjuster (${nm})`, group: 'front', object: capG, parent: steer, explode: [0.42, 0.42, side * 0.22], explodeDelay: 0.22,
      info: { desc: side < 0 ? 'Top cap with the rebound-damping clicker.' : 'Top cap with air-bleed screw and rebound clicker.', material: 'Aluminium', massKg: 0.08, spec: 'Rebound adjuster' } });
    add({ id: `fork_slider_${nm}`, name: `Fork lower leg / slider (${nm})`, group: 'front', object: sl, parent: fslider, explode: [0.42, 0.0, side * 0.22], explodeDelay: 0.3,
      info: { desc: 'Cast leading-axle lower leg with dust and oil seals; ' + (side < 0 ? 'carries the twin-piston front caliper on its rear lugs.' : 'compression clicker at the bottom.'), material: 'Cast aluminium', massKg: 1.3, spec: 'Leading-axle, 20 mm axle' } });
    // rubber fork boot (OEM 51415-MBN, fiche F-8 #21): clamped under the lower yoke and over the slider top;
    // parented to the steer frame, its length follows the fork compression in poseChassis.
    {
      const gTop = yBot - 0.024, gBot = axleL.y + 0.315 + 0.006, gl = gTop - gBot;
      const pr = [[0.0235, 0], [0.0262, 0], [0.0262, -0.016], [0.029, -0.022]];
      const nC = 24; // photo: fine, sharp folds, about 24 on the visible length
      for (let i = 0; i < nC; i++) { const y0 = -0.026 - ((gl - 0.05) * i) / nC, dy = (gl - 0.05) / nC; pr.push([0.0392, y0 - dy * 0.35], [0.0392, y0 - dy * 0.55], [0.0325, y0 - dy * 0.95]); }
      pr.push([0.0315, -gl + 0.02], [0.0315, -gl], [0.0295, -gl], [0.0235, -gl + 0.004]);
      pr.reverse(); // bottom to top, so that the outer skin faces outwards (it was culled: the boot read as a smooth tube)
      const boot = mk(P.latheGeometry(pr, { segments: 36, closed: true, creaseAngle: 70 }), stdMat('xr650r:boot', { color: 0x1b1b1c, roughness: 0.82, metalness: 0 }), 'forkBoot');
      const bands = new THREE.Group();
      for (const y of [-0.008, -gl + 0.01]) { const bd = mk(P.latheGeometry([[0.027 + (y < -0.02 ? 0.005 : 0), y - 0.004], [0.0292 + (y < -0.02 ? 0.005 : 0), y - 0.004], [0.0292 + (y < -0.02 ? 0.005 : 0), y + 0.004], [0.027 + (y < -0.02 ? 0.005 : 0), y + 0.004]], { segments: 28, closed: true }), M.stainless, 'bootClamp'); bands.add(bd); }
      const bootG = new THREE.Group(); bootG.add(boot); bootG.position.set(pos.x, gTop, pos.z);
      const bandG = new THREE.Group(); bandG.add(bands); bandG.position.set(pos.x, gTop, pos.z);
      ctx.forkBoots = ctx.forkBoots || [];
      ctx.forkBoots.push({ boot: bootG, len: gl, lowBand: bands.children[1] });
      add({ id: `fork_boot_${nm}`, name: `Fork boot (${nm})`, group: 'front', object: bootG, parent: steer, explode: [0.42, 0.08, side * 0.3], explodeDelay: 0.1,
        info: { desc: 'Concertina rubber boot keeping roost and grit off the 46 mm stanchion and fork seals; it squashes as the fork compresses.', material: 'Rubber', massKg: 0.12, spec: '' } });
      add({ id: `fork_boot_bands_${nm}`, name: `Fork-boot clamp bands (${nm})`, group: 'hardware', object: bandG, parent: steer, explode: [0.46, 0.08, side * 0.34], explodeDelay: 0.12,
        info: { desc: 'Stainless band clamps holding the fork boot on the stanchion and the slider.', material: 'Stainless steel', massKg: 0.01, spec: '' } });
    }
    // The gaitered XR has no plastic fork guard (none in the catalogue or in any photo). What does sit on the slider is
    // a black clamp at the top: speedometer cable on the right, front brake hose on the left (F-8 #1, #2, #3).
    const fg = new THREE.Group(), cz = side * 0.0385;
    fg.add(P.lathe([[0.0285, 0], [0.0325, 0], [0.0325, 0.012], [0.0285, 0.012]], { segments: 28, closed: true, material: M.blackPlastic }));
    const eye = P.lathe([[0.0035, -0.008], [0.008, -0.008], [0.008, 0.008], [0.0035, 0.008]], { segments: 16, closed: true, material: M.blackPlastic });
    eye.position.set(0, 0.006, cz); fg.add(eye);
    fg.position.set(pos.x, pos.y + 0.262, pos.z);
    add({ id: `fork_guard_${nm}`, name: side < 0 ? 'Front brake hose clamp (left leg)' : 'Speedometer cable clamp (right leg)', group: 'front', object: fg, parent: fslider, explode: [0.55, 0.0, side * 0.3], explodeDelay: 0.08,
      info: { desc: side < 0 ? 'Clamp that holds the front brake hose to the left fork slider.' : 'Clamp that holds the speedometer cable to the right fork slider.', material: 'Plastic', massKg: 0.03, spec: '' } });
  }
  // front axle + nut
  const axle = mk(new THREE.CylinderGeometry(0.01, 0.01, L.forkSpacing + 0.07, 16).rotateX(Math.PI / 2), M.steel, 'axle');
  axle.position.set(L.clampOffset + L.axleOffset, axleL.y, 0);
  add({ id: 'front_axle', name: 'Front axle', group: 'front', object: axle, parent: fslider, explode: [0.7, -0.1, 0.35], explodeDelay: 0.15,
    info: { desc: 'Hollow 20 mm axle clamped by pinch bolts in both leading-axle lugs.', material: 'Chrome-moly steel', massKg: 0.35, spec: 'Ø20 mm' } });
  const fan = P.nut({ d: 0.02, type: 'flange' });
  fan.position.set(L.clampOffset + L.axleOffset, axleL.y, -(L.forkSpacing / 2 + 0.03)); fan.rotation.y = Math.PI;
  add({ id: 'front_axle_nut', name: 'Front axle nut', group: 'hardware', object: fan, parent: fslider, explode: [0.7, -0.1, -0.4], explodeDelay: 0.15,
    info: { desc: 'Flange nut on the left end of the front axle.', material: 'Steel', massKg: 0.03, spec: 'M20 × 1.5' } });

  // ════════════════════ FRONT WHEEL & BRAKE ════════════════════
  // parts fiche F-10: 36 spokes front (specs.js lists an estimated 32). (Fix: this comment used to sit mid-line and
  // swallowed every option after `spokes` — scheme rim colour, hub size, rim locks.) Tread stays 'mx', which is what
  // the bike has always rendered with (the OEM IRC 80/100-21 51M / 110/100-18 64M are MX-pattern sizes).
  const fwheel = P.spokeWheel({ rimInch: 21, rimWidth: 1.6, spokes: 36, tireSize: '80/100-21', knobby: true, knobPattern: 'mx', hubLength: 0.148, flangeDia: 0.1, flangeSpacing: 0.075, rimMaterial: rim, hubMaterial: hubMat, rimLocks: 1,
    disc: { diameter: (ctx.S?.brakes?.front?.disc_mm ?? 240) / 1000, side: 'left', pattern: 'holes', carrierBolts: 6, thickness: 0.003 } });
  splitWheel(ctx, fwheel, fw, 'front', 'Front', '80/100-21 IRC TR8 (US) / 3.00-21', 21, 1.6, 0.7, -1);
  ctx.wheelSpec = { front: { size: '80/100-21', pattern: 'mx', rimInch: 21, rimWidth: 1.6 } };

  const cal = P.mirrorZ(P.caliper({ pistons: 2, type: 'floating', pistonDia: 0.027, discThickness: 0.003 }), { mirrorPosition: false });
  const dZ = fwheel.userData.discZ;
  const effR = 0.104;
  const calHolder = new THREE.Group();
  calHolder.position.copy(axleL).setZ(0);
  calHolder.position.x = L.clampOffset + L.axleOffset;
  P.placeOnCircle(cal, effR, 150 * D2R, dZ);
  calHolder.add(cal);
  add({ id: 'front_caliper', name: 'Front brake caliper (2-piston, Nissin)', group: 'brakes', object: calHolder, parent: fslider, explode: [0.55, 0.1, -0.35], explodeDelay: 0.2,
    info: { desc: 'Twin-piston floating caliper on the trailing lugs of the left lower leg, gripping the 240 mm disc.', material: 'Cast aluminium body, steel pistons', massKg: 0.6, spec: '2 × 27 mm pistons' } });
  // front brake hose: master cylinder (right bar) → caliper (left)
  ctx.frontCaliperLocal = V(calHolder.position.x + effR * Math.cos(150 * D2R), axleL.y + effR * Math.sin(150 * D2R) + 0.02, dZ - 0.03);

  // ════════════════════ SWINGARM & PRO-LINK ════════════════════
  const pv = L.pivot;
  const armVec = L.rearAxle.clone().sub(pv);
  const armLen = armVec.length();
  const armAng = Math.atan2(armVec.y, armVec.x) - Math.PI; // rotation so local −X → axle
  const sw = b.node('swingarm', b.root, pv.toArray());
  sw.rotation.z = armAng;
  b.rig.swingarm = sw;
  const toArm = (p) => p.clone().sub(pv).applyAxisAngle(V(0, 0, 1), -armAng);
  const rw = b.node('rearWheel', sw, [-armLen, 0, 0]);
  b.rig.rearWheel = rw;
  const swMat = stdMat('xr650r:swingarm', { color: 0xd3d6d8, metalness: 0.62, roughness: 0.36 });
  const arm = P.swingarmBox({ length: armLen, pivotWidth: 0.2, axleWidth: 0.252, height: 0.072, heightAxle: 0.046, armWidth: 0.036, braceX: 0.21, style: 'alu', linkMount: false, chainSlider: false, axleSlot: 0.034, material: swMat });
  const adjusters = take(arm, 'chainAdjusters');
  add({ id: 'swingarm', name: 'Swingarm (aluminium)', group: 'rear', object: arm, parent: sw, explode: [-0.32, -0.08, 0], explodeDelay: 0.3,
    info: { desc: 'Cast/extruded aluminium swingarm with box-section arms, pivoting on needle bearings in the frame; shock-arm bracket underneath.', material: 'Aluminium alloy', massKg: 4.2, spec: `${(armLen * 1000).toFixed(0)} mm pivot→axle` } });
  add({ id: 'chain_adjusters', name: 'Chain adjusters & axle blocks', group: 'rear', object: adjusters, parent: sw, explode: [-0.5, -0.05, 0], explodeDelay: 0.25,
    info: { desc: 'Snail-free block-and-bolt chain adjusters at the rear of each arm; set chain slack 35–45 mm.', material: 'Aluminium blocks, steel bolts', massKg: 0.15, spec: '' } });
  // linkage bracket under the swingarm
  const A = toArm(L.linkA);
  const lmb = mk(P.plateGeometry(P.roundedHull([[A.x, A.y, 0.016], [A.x - 0.03, -0.02, 0.02], [A.x + 0.04, -0.025, 0.02]]), 0.006, { holes: [{ x: A.x, y: A.y, r: 0.006 }] }), swMat, 'linkBracket');
  const lmbG = new THREE.Group(); for (const z of [-0.028, 0.028]) { const c = lmb.clone(); c.position.z = z; lmbG.add(c); }
  add({ id: 'swingarm_link_bracket', name: 'Shock-arm bracket (swingarm)', group: 'rear', object: lmbG, parent: sw, explode: [-0.32, -0.12, 0], explodeDelay: 0.3,
    info: { desc: 'Twin cast lugs under the swingarm carrying the Pro-Link shock-arm pivot.', material: 'Cast aluminium', massKg: 0.2, spec: '' } });

  // rocker (shock arm): node at A in swingarm space, plate through A,B,C
  const rk = b.node('shockArm', sw, A.toArray());
  b.rig.extra.shockArm = rk;
  const Bl = toArm(L.linkB).sub(A), Cl = toArm(L.linkC).sub(A);
  const rocker = P.linkPlate({ pivots: [[0, 0], [Bl.x, Bl.y], [Cl.x, Cl.y]], radius: 0.019, thickness: 0.012, boss: 0.05, holeDia: 0.012, double: 0.03, material: castMat });
  add({ id: 'shock_arm', name: 'Pro-Link shock arm (rocker)', group: 'rear', object: rocker, parent: rk, explode: [-0.12, -0.2, 0], explodeDelay: 0.35,
    info: { desc: 'Triangular cast shock arm: pivots on the swingarm, its front corner takes the shock lower eye and the lower corner the connecting rods — giving the rising-rate Pro-Link curve.', material: 'Forged/cast aluminium, needle bearings', massKg: 0.8, spec: 'Rising rate ≈ 1.6 : 1 progression' } });
  // connecting rods (dogbones): node at F (root)
  const dbNode = b.node('linkRods', b.root, L.linkF.toArray());
  b.rig.extra.linkRods = dbNode;
  const dbLen = L.linkF.distanceTo(L.linkB);
  const db = P.dogbone({ length: dbLen, gap: 0.054, radius: 0.014, thickness: 0.008, material: castMat });
  dbNode.rotation.z = Math.atan2(L.linkB.y - L.linkF.y, L.linkB.x - L.linkF.x);
  add({ id: 'link_rods', name: 'Pro-Link connecting rods', group: 'rear', object: db, parent: dbNode, explode: [-0.05, -0.26, 0], explodeDelay: 0.35,
    info: { desc: 'Pair of forged connecting rods ("dog bones") between the frame and the shock arm.', material: 'Forged aluminium', massKg: 0.4, spec: `${(dbLen * 1000).toFixed(0)} mm centres` } });
  // shock
  const shNode = b.node('shock', b.root, L.linkC.toArray());
  b.rig.extra.shock = shNode;
  const shLen = L.linkC.distanceTo(L.shockTop);
  const sh = P.shock({ length: shLen, bodyDia: 0.05, springDia: 0.07, wire: 0.0105, coils: 9, reservoir: 'piggyback', springColor: '#c9a227', bodyMaterial: M.anodizedBlack });
  shNode.quaternion.setFromUnitVectors(V(0, 1, 0), L.shockTop.clone().sub(L.linkC).normalize());
  add({ id: 'rear_shock', name: 'Rear shock (KYB, piggyback reservoir)', group: 'rear', object: sh, parent: shNode, explode: [0.05, 0.3, 0.32], explodeDelay: 0.3,
    info: { desc: 'Kayaba nitrogen-charged single shock with piggyback reservoir, adjustable spring preload, compression (on the reservoir) and rebound (at the clevis).', material: 'Aluminium body, steel spring', massKg: 4.3, spec: `${(shLen * 1000).toFixed(0)} mm eye-to-eye (model), ${(L.rearTravel * 1000).toFixed(0)} mm wheel travel` } });
  ctx.rearShock = sh; ctx.shockRestLen = shLen;

  const pivotBolt = P.bolt({ d: 0.017, len: 0.3, head: 'flange', material: M.zincBolt });
  pivotBolt.position.set(pv.x, pv.y, 0.15);
  add({ id: 'swingarm_pivot_bolt', name: 'Swingarm pivot bolt', group: 'hardware', object: pivotBolt, parent: b.root, explode: [0, 0, 0.55], explodeDelay: 0.25,
    info: { desc: 'Through-bolt passing the pivot plates, swingarm bearings and rear of the crankcase.', material: 'Steel', massKg: 0.45, spec: 'M17' } });

  // rear axle
  const raxle = mk(new THREE.CylinderGeometry(0.0105, 0.0105, 0.3, 16).rotateX(Math.PI / 2), M.steel, 'rearAxle');
  raxle.position.set(-armLen, 0, 0);
  add({ id: 'rear_axle', name: 'Rear axle', group: 'rear', object: raxle, parent: sw, explode: [-0.75, -0.1, 0.35], explodeDelay: 0.15,
    info: { desc: 'Rear axle through the adjuster blocks, hub and caliper bracket.', material: 'Chrome-moly steel', massKg: 0.5, spec: 'Ø20 mm' } });
  const ran = P.nut({ d: 0.02, type: 'flange' });
  ran.position.set(-armLen, 0, 0.145);
  add({ id: 'rear_axle_nut', name: 'Rear axle nut', group: 'hardware', object: ran, parent: sw, explode: [-0.75, -0.1, 0.42], explodeDelay: 0.12,
    info: { desc: 'Castellated/flange axle nut (right side).', material: 'Steel', massKg: 0.04, spec: 'M20, 88 Nm' } });

  // chain slider, guide, guard
  const csl = P.chainSlider({ length: 0.22, armH: 0.074, armW: 0.036 });
  csl.position.set(-0.14, 0.0, -(0.2 / 2 + 0.004));
  csl.rotation.y = Math.PI; csl.position.z = -(0.2 / 2 - 0.018);
  add({ id: 'chain_slider', name: 'Chain slider (swingarm)', group: 'drivetrain', object: csl, parent: sw, explode: [-0.2, 0.1, -0.25], explodeDelay: 0.15,
    info: { desc: 'Wear pad wrapped around the front of the left swingarm arm where the chain rubs.', material: 'UHMW polyethylene', massKg: 0.1, spec: '' } });
  const cgd = P.chainGuide({ length: 0.13, height: 0.055, gap: 0.024 });
  cgd.position.set(-armLen + 0.25, -0.04, L.chainZ);
  add({ id: 'chain_guide', name: 'Chain guide', group: 'drivetrain', object: cgd, parent: sw, explode: [-0.3, -0.15, -0.25], explodeDelay: 0.15,
    info: { desc: 'Guide under the swingarm that keeps the lower chain run on the rear sprocket.', material: 'Nylon with steel bracket', massKg: 0.15, spec: '' } });
  const cgu = P.shell([[-armLen + 0.2, 0.05, 0], [-armLen + 0.05, 0.075, 0], [-armLen - 0.02, 0.06, 0]], { width: 0.04, thickness: 0.003, crown: 0.01, lip: 0.012, up: [0, 1, 0], material: M.blackPlastic, samples: 12 });
  cgu.position.z = L.chainZ;
  add({ id: 'chain_guard', name: 'Chain guard (upper)', group: 'bodywork', object: cgu, parent: sw, explode: [-0.35, 0.2, -0.3], explodeDelay: 0.05,
    info: { desc: 'Small plastic guard over the top chain run near the rear sprocket.', material: 'Polypropylene', massKg: 0.06, spec: '' } });

  // ════════════════════ REAR WHEEL & BRAKE ════════════════════
  // parts fiche F-13: 32 spokes rear (16 + 16)
  const rwheel = P.spokeWheel({ rimInch: 18, rimWidth: 2.15, spokes: 32, tireSize: '110/100-18', knobby: true, knobPattern: 'mx', hubLength: 0.168, flangeDia: 0.12, flangeSpacing: 0.09, rimMaterial: rim, hubMaterial: hubMat, rimLocks: 2,
    disc: { diameter: (ctx.S?.brakes?.rear?.disc_mm ?? 240) / 1000, side: 'right', pattern: 'holes', carrierBolts: 6, thickness: 0.004 },
    sprocket: { teeth: L.sprocketR, side: 'left', material: stdMat('xr650r:sprocketR', { color: 0xbfc2c5, metalness: 0.9, roughness: 0.3 }) } });
  splitWheel(ctx, rwheel, rw, 'rear', 'Rear', '110/100-18 IRC TR8 (US) / 4.50-18', 18, 2.15, -0.75, 1);
  ctx.wheelSpec.rear = { size: '110/100-18', pattern: 'mx', rimInch: 18, rimWidth: 2.15 };
  const rcA = 60 * D2R - armAng; // photo + OM 2007 p56: the caliper sits ABOVE the axle, over the swingarm
  // piston side faces the wheel: only the thin outer half stands outside the disc, so the caliper and its guard pass the
  // inner face of the silencer when the swingarm reaches full travel
  const rcal = P.mirrorZ(P.caliper({ pistons: 1, type: 'floating', pistonDia: 0.027, discThickness: 0.004 }), { mirrorPosition: false });
  rcal.scale.z *= 0.8;
  const rcH = new THREE.Group();
  rcH.position.set(-armLen, 0, 0);
  P.placeOnCircle(rcal, 0.1, rcA, rwheel.userData.discZ);
  rcH.add(rcal);
  const rbr = mk(P.plateGeometry(P.roundedHull([[0, 0, 0.022], [0.1 * Math.cos(rcA), 0.1 * Math.sin(rcA), 0.03], [0.115, 0.055, 0.014]]), 0.006, { holes: [{ x: 0, y: 0, r: 0.011 }] }), castMat, 'bracket');
  rbr.position.z = rwheel.userData.discZ + 0.0095;
  rcH.add(rbr);
  add({ id: 'rear_caliper', name: 'Rear brake caliper & bracket', group: 'brakes', object: rcH, parent: sw, explode: [-0.6, -0.2, 0.35], explodeDelay: 0.2,
    info: { desc: 'Single-piston floating caliper on a bracket that slides on the axle and is located by a guide on the swingarm.', material: 'Cast aluminium', massKg: 0.55, spec: '1 × 27 mm piston' } });
  // caliper guard and disc cover (F-12 #10 and #9), outlines from the studio photo (photo estimate)
  const dzR = rwheel.userData.discZ, natural = stdMat('xr650r:naturalPP', { color: 0xdcdcd6, roughness: 0.5, metalness: 0 });
  const arm2 = (pts) => pts.map(([x, y]) => { const q = toArm(V(x, y + (L.rR - 0.336), 0)); return [q.x, q.y]; });
  const cgOut = arm2(P.filletPolygon([[0.0, 0.392], [0.012, 0.384], [0.06, 0.392], [0.122, 0.421], [0.127, 0.434], [0.075, 0.455], [0.036, 0.464], [0.02, 0.452]].map(([x, y]) => [x, y]), 0.005, 3).map((q) => (Array.isArray(q) ? q : [q.x, q.y])));
  const cgH = [[[0.03, 0.44], [0.046, 0.447], [0.05, 0.425], [0.036, 0.412]], [[0.06, 0.442], [0.083, 0.438], [0.076, 0.42], [0.06, 0.415]]].map((h) => P.filletPolygon(arm2(h), 0.003, 2));
  const cgM = mk(P.plateGeometry(cgOut, 0.004, { bevel: 0.001, holes: cgH }), natural, 'caliperGuard'); cgM.position.z = dzR + 0.0165;
  add({ id: 'rear_caliper_guard', name: 'Rear caliper guard', group: 'brakes', object: cgM, parent: sw, explode: [-0.6, 0.1, 0.5], explodeDelay: 0.12,
    info: { desc: 'Natural-coloured plastic guard bolted over the outside of the rear caliper.', material: 'Plastic (natural)', massKg: 0.05, spec: '' } });
  const dcOut = arm2(smoothClosed([[0.012, 0.36], [0.012, 0.3], [0.012, 0.25], [0.014, 0.208], [0.05, 0.206], [0.085, 0.222], [0.115, 0.25], [0.133, 0.29], [0.138, 0.33], [0.13, 0.36], [0.07, 0.364]], 4));
  const dcM = mk(P.plateGeometry(dcOut, 0.003, { bevel: 0.0008 }), natural, 'discCover'); dcM.position.z = dzR + 0.014;
  add({ id: 'rear_disc_cover', name: 'Rear disc cover', group: 'brakes', object: dcM, parent: sw, explode: [-0.6, -0.25, 0.45], explodeDelay: 0.12,
    info: { desc: 'Plastic cover under the right swingarm arm that shields the lower front part of the rear disc.', material: 'Plastic', massKg: 0.08, spec: '' } });
  // hose banjo on the upper edge of the caliper: outside the disc radius, above the guard outline and inboard of the guard
  const bjR = 0.145, bjZ = dzR + 0.002;
  ctx.rearCaliperArm = V(-armLen + bjR * Math.cos(rcA), bjR * Math.sin(rcA), bjZ);
  const bj = P.lathe([[0, -0.03], [0.006, -0.03], [0.006, -0.006], [0.0085, -0.006], [0.0085, 0.004], [0.006, 0.004], [0.006, 0.009], [0, 0.009]], { segments: 16, material: M.zincBolt });
  bj.position.copy(ctx.rearCaliperArm).setX(ctx.rearCaliperArm.x + armLen); bj.rotation.z = rcA - Math.PI / 2; rcH.add(bj);
  ctx.armLen = armLen; ctx.armAng = armAng; ctx.toArm = toArm;
  ctx.rearSprocketPitchR = 0.015875 / (2 * Math.sin(Math.PI / L.sprocketR));

  // ════════════════════ CHAIN ════════════════════
  const fsC = L.crank.clone().add(L.countershaft);
  const chainObj = P.chain({ frontCenter: [fsC.x, fsC.y], frontTeeth: L.sprocketF, rearCenter: [L.rearAxle.x, L.rearAxle.y], rearTeeth: L.sprocketR, side: 0, material: M.chain, outerMaterial: M.steel });
  const chG = new THREE.Group(); chG.position.z = L.chainZ; chG.add(chainObj);
  add({ id: 'drive_chain', name: 'Drive chain (#520 O-ring)', group: 'drivetrain', object: chG, parent: b.root, explode: [-0.1, -0.12, -0.5], explodeDelay: 0.18,
    info: { desc: `#520 O-ring chain, ${L.sprocketF}/${L.sprocketR} final drive.`, material: 'Steel, nitrile O-rings', massKg: 1.6, spec: ctx.S?.transmission?.chain ?? '#520 O-ring, 110 links' } });
  ctx.chain = chainObj; ctx.frontSprocketCenter = fsC;
  return { steer, sw };
}

/** ground stainless brake disc: both photos show it bright, close to white */
const discMat = () => stdMat('xr650r:disc', { color: 0xdde0e2, metalness: 0.62, roughness: 0.34 });

/** Split a primitive spokeWheel into separate parts parented to the rotating wheel node. */
function splitWheel(ctx, wheel, node, key, Name, tireSpec, rimInch, rimW, exX, sideDisc) {
  const add = ctx.add;
  const kids = {};
  for (const c of [...wheel.children]) { kids[c.name] = c; wheel.remove(c); }
  const radius = wheel.userData.radius;
  const def = (id, name, group, obj, ex, d, info) => obj && add({ id, name, group, object: obj, parent: node, explode: ex, explodeDelay: d, info });
  def(`${key}_tire`, `${Name} tyre`, 'wheels', kids.tire, [exX * 1.25, 0, 0], 0.12,
    { desc: `Knobby trail/enduro tyre with inner tube, real outside Ø ${(radius * 2000).toFixed(0)} mm.`, material: 'Rubber compound, nylon carcass', massKg: key === 'front' ? 4.0 : 6.2, spec: tireSpec });
  def(`${key}_rim`, `${Name} rim`, 'wheels', kids.rim, [exX, 0, 0], 0.15,
    { desc: `Silver anodised aluminium ${rimInch}" × ${rimW.toFixed(2)} rim (DID-type), double-wall with spoke dimples.`, material: 'Aluminium alloy', massKg: key === 'front' ? 1.1 : 1.5, spec: `${rimInch} × ${rimW.toFixed(2)}` } );
  def(`${key}_spokes`, `${Name} spokes & nipples`, 'wheels', (() => { const g = new THREE.Group(); if (kids.spokes) g.add(kids.spokes); if (kids.nipples) g.add(kids.nipples); return g; })(), [exX * 0.9, 0, 0], 0.18,
    { desc: `${key === 'front' ? 36 : 32} steel spokes laced 3-cross with plated nipples.`, material: 'Stainless/plated steel', massKg: key === 'front' ? 0.6 : 0.75, spec: `${key === 'front' ? 36 : 32} spokes` });
  def(`${key}_hub`, `${Name} hub`, 'wheels', kids.hub, [exX * 0.8, 0, 0], 0.2,
    { desc: 'Cast/machined aluminium hub with sealed ball bearings.', material: 'Aluminium', massKg: key === 'front' ? 0.9 : 1.4, spec: '' });
  if (kids.rimLocks) def(`${key}_rim_lock`, `${Name} rim lock${key === 'rear' ? 's' : ''}`, 'wheels', kids.rimLocks, [exX * 1.1, 0.12, 0], 0.15,
    { desc: 'Rim lock clamping the tyre bead so it cannot creep on the rim at low pressure.', material: 'Aluminium / rubber', massKg: 0.06, spec: '' });
  if (kids.valve) def(`${key}_valve`, `${Name} valve stem`, 'wheels', kids.valve, [exX * 1.1, -0.12, 0], 0.15,
    { desc: 'Inner-tube valve stem with cap.', material: 'Brass / rubber', massKg: 0.01, spec: 'Schrader' });
  kids.disc?.traverse((o) => { if (o.isMesh && o.material === M.discSteel) o.material = discMat(); });
  if (kids.disc) def(`${key}_disc`, `${Name} brake disc`, 'brakes', kids.disc, [exX * 0.9, 0, sideDisc * 0.25], 0.22,
    { desc: `${key === 'front' ? 240 : 240} mm drilled stainless disc bolted to the ${key === 'front' ? 'left' : 'right'} side of the hub.`, material: 'Stainless steel', massKg: key === 'front' ? 0.7 : 0.75, spec: `Ø240 mm, ${key === 'front' ? '3.0' : '4.0'} mm` });
  if (kids.sprocket) def('rear_sprocket', `Rear sprocket (${ctx.L.sprocketR}T)`, 'drivetrain', kids.sprocket, [exX * 0.9, 0, -0.25], 0.22,
    { desc: 'Aluminium rear sprocket bolted to the left side of the rear hub.', material: 'Aluminium 7075', massKg: 0.45, spec: `${ctx.L.sprocketR}T #520` });
}

/** Pro-Link kinematics + chain run; called from onPose. */
export function poseChassis(s, b, ctx) {
  const L = ctx.L, ex = b.rig.extra;
  if (ctx.forkBoots && b.rig.forkSlider) {
    const c = Math.max(0, b.rig.forkSlider.position.y - (b._forkBase ? b._forkBase.y : 0));
    for (const fb of ctx.forkBoots) {
      const k = Math.max(0.25, (fb.len - c) / fb.len);
      fb.boot.scale.y = k;
      if (fb.lowBand) fb.lowBand.position.y = (-fb.len) * (k - 1);
    }
  }
  const sw = b.rig.swingarm;
  if (!sw) return;
  const al = sw.rotation.z - ctx.armAng; // swingarm rotation relative to rest (negative = compression)
  const P0 = L.pivot;
  ctx.flexHose?.(al);
  const rot = (p, c, a) => { const dx = p.x - c.x, dy = p.y - c.y; return new THREE.Vector3(c.x + dx * Math.cos(a) - dy * Math.sin(a), c.y + dx * Math.sin(a) + dy * Math.cos(a), 0); };
  const A2 = rot(L.linkA, P0, al), B1 = rot(L.linkB, P0, al), C1 = rot(L.linkC, P0, al);
  const F = L.linkF, Ldb = ctx.dbLen ?? (ctx.dbLen = L.linkF.distanceTo(L.linkB));
  let be = ctx._beta ?? 0;
  const f = (x) => rot(B1, A2, x).distanceTo(F) - Ldb;
  for (let k = 0; k < 12; k++) { const v = f(be); const h = 1e-5; const d = (f(be + h) - v) / h; if (Math.abs(d) < 1e-9) break; be -= v / d; if (Math.abs(v) < 1e-9) break; }
  if (!Number.isFinite(be) || Math.abs(be) > 1.5) be = 0;
  ctx._beta = be;
  if (ex.shockArm) ex.shockArm.rotation.z = be;
  const B2 = rot(B1, A2, be), C2 = rot(C1, A2, be);
  if (ex.linkRods) ex.linkRods.rotation.z = Math.atan2(B2.y - F.y, B2.x - F.x);
  if (ex.shock) {
    ex.shock.position.set(C2.x, C2.y, 0);
    const d = L.shockTop.clone().sub(C2);
    ex.shock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    ctx.rearShock?.setLength?.(d.length());
  }
  // chain: rear sprocket centre follows the swingarm
  if (ctx.chain) {
    const ax = rot(L.rearAxle, P0, al);
    ctx.chain.update(-(s.rearWheelAngle || 0) * ctx.rearSprocketPitchR, { rearCenter: [ax.x, ax.y], frontCenter: [ctx.frontSprocketCenter.x, ctx.frontSprocketCenter.y] });
  }
}
