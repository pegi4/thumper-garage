// XT600 2KF bodywork, traced from the 1988 UK brochure side photo (MC-XT600-88E, ~2 mm/px after
// perspective correction) and shaped after the parts fiche (fuel tank 0025, scoops W2131/2132, seat 0026,
// side covers 0020, fenders 0019, cowling 0034): white 13 l steel tank with the big outline "XT", red air
// scoops with moulded strakes, red Chappy-Red seat with YAMAHA lettering, white side covers with the red
// trim stripe, "600 4-VALVES" badge and vent slots, white rear fender/tail, high white front fender,
// tall fork-mounted cowl with red upper face, carrier & bag, lighting and electrics.
import * as THREE from 'three';
import {
  decalPlane, plate, lathe, roundedBox, roundedRectPoints, plateGeometry, bentTube, tube,
  headlight as mkHeadlight, tailLight as mkTail, turnSignal, battery as mkBattery, regulator, cdiBox, ignitionCoil, wireLoom, horn as mkHorn,
  mirrorZ, mergeGeometryList,
} from '../../core/primitives.js';
import { M, decal } from '../../core/materials.js';
import { V3, DEG, wrap, mesh } from './kit.js';
import { sectionLoft, sweepShell, coonsPanel, smoothTable, mirrorGeoZ } from './surf.js';

// ═════════════════════════ canvas graphics ═════════════════════════
function drawXT(red, barsRight = false) {
  // 2KF graphic set 2KF-24240: three speed bars on the tail side of a big outlined italic "XT"
  // (barsRight: artwork for the left-hand side, where the tail is to the viewer's right)
  return (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.transform(1, 0, -0.34, 1, h * 0.3, 0);
    ctx.fillStyle = red;
    for (let i = 0; i < 3; i++) ctx.fillRect(w * ((barsRight ? 0.74 : 0.02) + i * 0.055), h * 0.3, w * 0.03, h * 0.5);
    ctx.font = `900 ${h * 0.96}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const tx = w * (barsRight ? 0.06 : 0.2), ty = h * 0.56;
    ctx.lineWidth = h * 0.09; ctx.strokeStyle = red; ctx.strokeText('XT', tx, ty);
    ctx.lineWidth = h * 0.035; ctx.strokeStyle = '#ffffff'; ctx.strokeText('XT', tx, ty);
    ctx.fillStyle = red; ctx.fillText('XT', tx, ty);
    ctx.restore();
  };
}
function drawText(text, color, { weight = 900, italic = true, size = 0.72, stroke = null, font = '"Arial Black", Arial, sans-serif', align = 'center', spacing = 0 } = {}) {
  return (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `${italic ? 'italic ' : ''}${weight} ${h * size}px ${font}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing * h}px`;
    const x = align === 'center' ? w / 2 : align === 'left' ? w * 0.03 : w * 0.97;
    if (stroke) { ctx.lineWidth = h * 0.08; ctx.strokeStyle = stroke; ctx.strokeText(text, x, h * 0.55); }
    ctx.fillStyle = color; ctx.fillText(text, x, h * 0.55);
  };
}
// side cover artwork — panel UV: u = x along the bike (0 = rear), v = up. Drawn in side-view metres.
function drawSideCover(red, X0, X1, Y0, Y1, mirror = false) {
  return (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const px = (x) => (mirror ? (X1 - x) : (x - X0)) / (X1 - X0) * w, py = (y) => h - ((y - Y0) / (Y1 - Y0)) * h;
    // red trim stripe (fiche 0020 item 12), re-traced on the brochure close-up: a closed rounded "window"
    // over the rear half — broad stripe along the bottom that sweeps up into the front edge just behind
    // the "600", thin keyline back along the top (parallel to the seat edge) to the pointed rear tip.
    ctx.strokeStyle = red; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = h * 0.05;
    ctx.beginPath();
    ctx.moveTo(px(0.026), py(0.792));
    ctx.bezierCurveTo(px(0.038), py(0.762), px(0.062), py(0.745), px(0.098), py(0.739));
    ctx.lineTo(px(0.27), py(0.708));
    ctx.bezierCurveTo(px(0.322), py(0.7), px(0.346), py(0.716), px(0.346), py(0.752));
    ctx.lineTo(px(0.344), py(0.772));
    ctx.stroke();
    ctx.lineWidth = h * 0.017;
    ctx.beginPath();
    ctx.moveTo(px(0.344), py(0.762));
    ctx.bezierCurveTo(px(0.342), py(0.792), px(0.328), py(0.802), px(0.295), py(0.807));
    ctx.lineTo(px(0.06), py(0.846));
    ctx.bezierCurveTo(px(0.035), py(0.85), px(0.022), py(0.845), px(0.016), py(0.832));
    ctx.stroke();
    // lighter inner pin-stripe along the broad stripe (two-tone on the brochure bike)
    ctx.strokeStyle = red; ctx.globalAlpha = 0.75; ctx.lineWidth = h * 0.01;
    ctx.beginPath(); ctx.moveTo(px(0.05), py(0.79)); ctx.bezierCurveTo(px(0.062), py(0.768), px(0.078), py(0.76), px(0.105), py(0.756)); ctx.lineTo(px(0.27), py(0.726)); ctx.bezierCurveTo(px(0.31), py(0.72), px(0.325), py(0.734), px(0.326), py(0.762)); ctx.stroke();
    ctx.globalAlpha = 1;
    // "600" badge
    ctx.save();
    const bx = mirror ? px(0.515) : px(0.375), by = py(0.775);
    ctx.translate(bx, by); ctx.transform(1, 0, -0.28, 1, 0, 0);
    ctx.font = `900 ${h * 0.25}px "Arial Black", Arial, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.lineJoin = 'round'; ctx.lineWidth = h * 0.05; ctx.strokeStyle = '#ffffff'; ctx.strokeText('600', 0, 0);
    ctx.lineWidth = h * 0.02; ctx.strokeStyle = '#111'; ctx.strokeText('600', 0, 0);
    ctx.fillStyle = red; ctx.fillText('600', 0, 0);
    ctx.font = `italic 900 ${h * 0.085}px "Arial Black", Arial, sans-serif`; ctx.fillStyle = '#111';
    ctx.fillText('4-VALVES', w * 0.01, h * 0.16);
    ctx.restore();
  };
}
function drawPlate(text) {
  return (ctx, w, h) => {
    ctx.fillStyle = '#f2c800'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#222'; ctx.lineWidth = h * 0.03; ctx.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06);
    ctx.fillStyle = '#111'; ctx.font = `bold ${h * 0.34}px "Arial Narrow", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const [a, b] = text.split(' ');
    ctx.fillText(a, w / 2, h * 0.3); ctx.fillText(b, w / 2, h * 0.72);
  };
}

function conform(dec, target, offset = 0.0009, maxDist = 0.12) {
  const g = new THREE.Group(); const p1 = target.parent, p2 = dec.parent;
  g.add(target); g.add(dec); g.updateMatrixWorld(true);
  dec.conformTo(target, { offset, maxDist });
  g.remove(target); g.remove(dec);
  if (p1) p1.add(target); if (p2) p2.add(dec);
}

// ═════════════════════════ tank geometry ═════════════════════════
// Section table traced from the brochure (side) + fiche proportions (0.56 L × 0.36 W × 0.24 H m, top ≈ y 1.06).
// [x, yTop, yBot, wMax, yMaxWidth, wTop, tunnelW, tunnelTop]
const TANK = [
  [0.612, 0.925, 0.902, 0.13, 0.914, 0.08, 0.05, 0.906],
  [0.655, 0.958, 0.896, 0.21, 0.928, 0.14, 0.07, 0.91],
  [0.73, 1.024, 0.89, 0.27, 0.94, 0.19, 0.08, 0.95],
  [0.82, 1.058, 0.882, 0.315, 0.945, 0.215, 0.082, 0.985],
  [0.9, 1.064, 0.872, 0.345, 0.942, 0.215, 0.086, 1.012],
  [0.96, 1.054, 0.866, 0.352, 0.938, 0.2, 0.092, 1.022],
  [1.0, 1.028, 0.872, 0.34, 0.938, 0.165, 0.1, 1.012],
  [1.026, 0.984, 0.892, 0.29, 0.936, 0.11, 0.102, 0.966],
];
const tankHalfW = (x) => smoothTable(TANK.map((r) => [r[0], r[3] / 2]), x);
function tankSection([x, yT, yB, wM, yM, wT, tW, tT]) {
  const hw = wM / 2, ht = wT / 2, tw = tW / 2;
  // Keep every profile monotonic even for the short rear sections (where the tunnel is only a few mm
  // tall and yM + 55 mm would overshoot the tank top): a self-intersecting profile there produced a torn
  // ledge at the back of the tank.
  const tH = Math.max(0.002, tT - yB), uH = Math.max(0.004, yT - yM);
  const y2 = tT - Math.min(0.008, 0.3 * tH), y3 = yB + Math.min(0.014, 0.5 * tH);
  const y6 = Math.max(yB + 0.006, Math.min(yM - 0.004, yM - 0.035));
  const y8 = yM + Math.min(0.055, 0.5 * uH), y9 = Math.max(y8 + 0.3 * (yT - y8), yT - 0.028);
  const x9 = Math.min(ht + 0.02, hw * 0.86), x10 = Math.min(ht * 0.55, x9 * 0.7);
  return {
    x, half: [
      [0, tT], [tw * 0.6, tT], [tw, y2], [tw + 0.004, y3], [tw + 0.016, yB], [Math.max(hw * 0.72, tw + 0.022), yB + 0.004],
      [hw * 0.95, y6], [hw, yM], [hw * 0.93, y8], [x9, y9], [x10, yT - 0.004], [0, yT],
    ],
  };
}

export function buildBody(K) {
  const { add, L, pal, model } = K;
  const red = pal.secondary;
  const steer = model.rig.steer;

  // ═══════════════ FUEL TANK ═══════════════
  const tankGeo = sectionLoft(TANK.map(tankSection), { ring: 72, along: 64, capStart: 0.018, capEnd: 0.016 });
  const tankMesh = mesh(tankGeo, pal.white, 'tankShell');
  const tank = new THREE.Group(); tank.add(tankMesh);
  for (const s of [-1, 1]) {
    const xtMat = decal(drawXT(red, s < 0), { width: 768, height: 220, key: `xt600-xt3-${red}-${s}` });
    const d = decalPlane(xtMat, 0.27, 0.078, { segW: 28, segH: 10 });
    d.position.set(0.845, 0.975, s * 0.2);
    d.rotation.z = -0.03;
    if (s < 0) d.rotation.y = Math.PI;
    tank.add(d);
    // rays must reach the narrow rear of the tank (half-width ≈ 0.11 at x 0.71): vertices that missed
    // with the old 0.12 m reach stayed on the flat plane and floated off the tank as red shards
    conform(d, tankMesh, 0.0009, 0.2);
  }
  // tank mounting tabs & rubber (front) + rear strap bolt
  const tabs = new GeoBuilderLite();
  for (const s of [-1, 1]) tabs.add(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 16).rotateX(Math.PI / 2), [0.985, 0.905, s * 0.06]);
  tabs.add(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 14), [0.62, 0.9, 0]);
  tank.add(mesh(tabs.build(), M.rubber, 'tankRubbers'));
  add('fuel_tank', 'Fuel tank', 'fuel', tank, {
    explode: [0.05, 0.78, 0], delay: 0.06,
    desc: 'Clean White 13-litre steel tank (2KF-24110) with the 2KF outline "XT" graphic; it straddles the backbone on rubber mounts and drops low at the front around the steering head — the brochure\'s "new-style tank".',
    material: 'Pressed steel, white paint', mass: 4.8, spec: `${K.specs.chassis.fuel_l} l incl. reserve`,
  });
  // filler cap: black ribbed bayonet cap on a chrome neck (fiche item 11)
  const cap = new THREE.Group();
  cap.add(lathe([[0, 0], [0.04, 0], [0.04, 0.004], [0.036, 0.008], [0, 0.008]], { material: M.chrome, segments: 40 }));
  const capG = lathe([[0, 0.006], [0.036, 0.006], [0.037, 0.02], [0.033, 0.026], [0, 0.027]], { material: M.blackPlastic, segments: 48 });
  cap.add(capG);
  const ribs = new GeoBuilderLite();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ribs.add(new THREE.BoxGeometry(0.008, 0.016, 0.006), [Math.cos(a) * 0.037, 0.016, Math.sin(a) * 0.037], [0, -a, 0]); }
  cap.add(mesh(ribs.build(), M.blackPlastic, 'capRibs'));
  cap.position.set(0.865, 1.058, 0); cap.rotation.z = 0.04;
  add('fuel_cap', 'Fuel filler cap', 'fuel', cap, { explode: [0.05, 1.02, 0], delay: 0.04, desc: 'Lockable ribbed bayonet filler cap with breather.', material: 'ABS cap, chromed neck', mass: 0.25, spec: 'key-locking' });

  // ═══════════════ AIR SCOOPS (red, 2KF-W2131/2132) ═══════════════
  // Outline traced from the brochure; the panel hugs the tank flank at the top and flares outward at the
  // lower front to shroud the cylinder head ("enlarged air scoops").
  const scoopCurves = {
    bottom: [[0.634, 0.80], [0.70, 0.765], [0.80, 0.712], [0.90, 0.676], [0.985, 0.662]],
    top: [[0.63, 0.912], [0.74, 0.912], [0.86, 0.906], [0.97, 0.896], [1.045, 0.884]],
    rear: [[0.634, 0.80], [0.628, 0.86], [0.63, 0.912]],
    front: [[0.985, 0.662], [1.025, 0.715], [1.046, 0.79], [1.045, 0.884]],
  };
  const scoopZ = (x, y, u, v) => tankHalfW(Math.min(1.0, x)) + 0.006 + 0.032 * Math.pow(1 - v, 1.3) * Math.min(1, u * 1.6) + 0.007 * Math.sin(Math.PI * v) - 0.02 * Math.max(0, u - 0.86) / 0.14;
  const scoopGeo = coonsPanel({ ...scoopCurves, z: scoopZ, thickness: 0.0035, nu: 48, nv: 20, roll: 0.012, rollDepth: 0.007 });
  const P = scoopGeo.userData.P;
  // moulded strakes on the front of the scoop + 2 mounting screws
  const strakes = new GeoBuilderLite();
  for (let k = 0; k < 3; k++) {
    const v = 0.42 + k * 0.13;
    const [x0, y0] = P(0.7, v), [x1, y1] = P(0.93, v + 0.02);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const g = new THREE.CapsuleGeometry(0.0035, len, 4, 10).rotateZ(Math.PI / 2);
    g.scale(1, 1, 0.8);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    strakes.add(g, [cx, cy, scoopZ(cx, cy, 0.8, v) + 0.0012], [0, 0, Math.atan2(y1 - y0, x1 - x0)]);
  }
  const screws = new GeoBuilderLite();
  for (const [u, v] of [[0.78, 0.72], [0.66, 0.35]]) {
    const [x, y] = P(u, v);
    screws.add(new THREE.CylinderGeometry(0.0075, 0.0085, 0.004, 16).rotateX(Math.PI / 2), [x, y, scoopZ(x, y, u, v) + 0.001]);
  }
  const scoopR = new THREE.Group();
  scoopR.add(mesh(scoopGeo, pal.redPlastic, 'scoop'), mesh(strakes.build(), pal.redPlastic, 'strakes'), mesh(screws.build(), M.blackSteel, 'screws'));
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const g = s > 0 ? scoopR : mirrorZ(scoopR);
    add(`tank_shroud_${side}`, `Air scoop (${side})`, 'bodywork', g, {
      explode: [0.15, 0.42, s * 0.45], delay: 0.0,
      desc: 'Red moulded air scoop (2KF-W2131/2132) covering the lower tank flank and the steering-head area; its strakes guide cooling air onto the cylinder head.', material: 'Polypropylene, red', mass: 0.35, spec: '2 screws + grommet',
    });
  }

  // ═══════════════ SEAT (Chappy Red, 2KF-24770) ═══════════════
  // [x, yTop, yBottom, width]
  // The nose rides ~8–10 mm proud of the tank's rear crown and ends in a domed tip at x ≈ 0.67 (brochure:
  // the red/white junction sits at x ≈ 0.65). The old nose followed the tank crown within 1–3 mm and dived
  // into it at x 0.69, which z-fought into a jagged red patch on the white tank.
  const SEAT = [[-0.055, 0.976, 0.912, 0.17], [-0.02, 0.995, 0.874, 0.235], [0.1, 0.99, 0.864, 0.255], [0.26, 0.952, 0.85, 0.25], [0.4, 0.908, 0.838, 0.24], [0.5, 0.893, 0.835, 0.225], [0.575, 0.916, 0.85, 0.2], [0.62, 0.941, 0.878, 0.165], [0.655, 0.967, 0.928, 0.118]];
  const seatSec = ([x, yt, yb, w]) => ({ x, half: [[0, yb], [w * 0.42, yb], [w / 2 - 0.004, yb + 0.01], [w / 2 + 0.002, yb + (yt - yb) * 0.45], [w / 2 - 0.008, yt - 0.018], [w * 0.3, yt - 0.003], [0, yt]] });
  const seatGeo = sectionLoft(SEAT.map(seatSec), { ring: 56, along: 64, capStart: 0.02, capEnd: 0.016 });
  const seatMesh = mesh(seatGeo, pal.seat, 'seatCover');
  const seat = new THREE.Group(); seat.add(seatMesh);
  // piping seam along the top edge + black base pan
  const seam = [];
  for (const s of [-1, 1]) seam.push(SEAT.slice(1, -1).map(([x, yt, yb, w]) => V3(x, yt - 0.017, s * (w / 2 - 0.006))));
  for (const pts of seam) seat.add(tube(pts, 0.0022, { material: pal.seat }));
  const panGeo = sectionLoft(SEAT.slice(1, -1).map(([x, , yb, w]) => ({ x, half: [[0, yb - 0.012], [w * 0.4, yb - 0.012], [w / 2 - 0.012, yb - 0.006], [w / 2 - 0.01, yb + 0.002], [0, yb + 0.002]] })), { ring: 24, along: 32 });
  seat.add(mesh(panGeo, M.blackPlastic, 'seatPan'));
  const seatTxt = decal(drawText('YAMAHA', '#ffffff', { size: 0.8, italic: false, spacing: 0.06 }), { width: 640, height: 112, key: 'xt600-yamaha-seat2' });
  for (const s of [-1, 1]) {
    const d = decalPlane(seatTxt, 0.19, 0.036, { segW: 16, segH: 4 });
    d.position.set(0.13, 0.935, s * 0.16); if (s < 0) d.rotation.y = Math.PI;
    d.rotation.z = s > 0 ? -0.05 : 0.05;
    seat.add(d); conform(d, seatMesh, 0.001);
  }
  add('seat', 'Seat', 'bodywork', seat, {
    explode: [-0.12, 0.98, 0], delay: 0.0,
    desc: 'Lockable motocross-style dual seat (2KF-24770) in Chappy Red vinyl with white YAMAHA lettering; it rides up over the back of the tank.', material: 'Vinyl cover, PU foam, ABS base', mass: 2.4, spec: `seat height ${(K.specs.chassis.seat_height_mm)} mm`,
  });

  // ═══════════════ SIDE COVERS (white, red trim, 600 4-VALVES, vent slots) ═══════════════
  // outline re-traced on the perspective-corrected brochure (2 mm/px grid): the cover ends in a blunt
  // point at the back (≈ x 0.0, y 0.76) with the lower edge rising toward it and the upper-rear corner
  // tucked forward under the seat — not a rectangle.
  const scC = {
    bottom: [[0.004, 0.762], [0.05, 0.722], [0.13, 0.694], [0.3, 0.68], [0.45, 0.67], [0.585, 0.661]],
    top: [[0.05, 0.862], [0.2, 0.846], [0.4, 0.822], [0.6, 0.802]],
    rear: [[0.004, 0.762], [0.014, 0.818], [0.05, 0.862]],
    front: [[0.585, 0.661], [0.596, 0.732], [0.6, 0.802]],
  };
  const X0 = 0.0, X1 = 0.61, Y0 = 0.66, Y1 = 0.86;
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const coverMat = decal(drawSideCover(red, X0, X1, Y0, Y1, s < 0), { width: 1024, height: 340, key: `xt600-sc4-${red}-${s}` });
    const z0 = s > 0 ? 0.158 : 0.142;
    const zf = (x, y, u, v) => z0 + 0.012 * Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, u * 1.3)) - 0.012 * u;
    let geo = coonsPanel({ ...scC, z: zf, thickness: 0.0035, nu: 44, nv: 16, roll: 0.01, rollDepth: 0.006 });
    const g = new THREE.Group();
    const m0 = mesh(s > 0 ? geo : mirrorGeoZ(geo), pal.whitePlastic, 'sideCover');
    g.add(m0);
    const d = decalPlane(coverMat, X1 - X0, Y1 - Y0, { segW: 30, segH: 10 });
    d.position.set((X0 + X1) / 2, (Y0 + Y1) / 2, s * 0.25); if (s < 0) d.rotation.y = Math.PI;
    g.add(d); conform(d, m0, 0.0008);
    // louvred vent slots along the lower front edge (black recesses)
    const slots = new GeoBuilderLite();
    for (let i = 0; i < 7; i++) { // seven slanted slots (brochure)
      const x = 0.362 + i * 0.031, y = 0.693 - i * 0.0022;
      const sh = new THREE.Shape([new THREE.Vector2(-0.011, -0.009), new THREE.Vector2(0.006, -0.009), new THREE.Vector2(0.012, 0.009), new THREE.Vector2(-0.005, 0.009)]);
      const sg = new THREE.ShapeGeometry(sh);
      slots.add(sg, [x, y, s * (zf(x, y, 0.75, 0.15) + 0.0011)], s > 0 ? [0, 0, 0] : [0, Math.PI, 0]);
    }
    g.add(mesh(slots.build(), new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 }), 'vents'));
    add(`side_panel_${side}`, `Side cover (${side})`, 'bodywork', g, {
      explode: [-0.05, 0.25, s * 0.5], delay: 0.02,
      desc: `White side cover (fiche 0020) with the red trim stripe, "600 4-VALVES" badge and seven vent slots; the ${s > 0 ? 'right one hides the dry-sump oil tank and the silencer' : 'left one hides the battery box and the air box'}.`, material: 'Polypropylene, white', mass: 0.3, spec: 'grommets + 1 screw',
    });
  }

  // ═══════════════ REAR FENDER / TAIL (white) & inner mudguard ═══════════════
  const tailPath = [V3(0.06, 0.903, 0), V3(-0.05, 0.915, 0), V3(-0.18, 0.918, 0), V3(-0.3, 0.912, 0), V3(-0.35, 0.906, 0)];
  const tailGeo = sweepShell(tailPath, {
    width: (s) => 0.245 - 0.075 * s, crown: (s) => 0.032 - 0.012 * s, skirt: (s) => 0.034 - 0.012 * s, thick: 0.0035, up: [0, 1, 0], side: [0, 0, 1], samples: 44, prof: 30, square: 3.2,
  });
  const tail = new THREE.Group(); tail.add(mesh(tailGeo, pal.whitePlastic, 'rearFender'));
  add('tail_section', 'Rear fender / tail', 'bodywork', tail, {
    explode: [-0.42, 0.62, 0], delay: 0.03,
    desc: 'White rear fender (fiche 0019) running from under the seat to the tail light, carrying the tail light and the number-plate stay.', material: 'Polyethylene, white', mass: 0.6, spec: '4 bolts to the seat rails',
  });
  const innerPath = [V3(0.33, 0.705, 0), V3(0.2, 0.76, 0), V3(0.06, 0.84, 0), V3(0.0, 0.875, 0)];
  const inner = mesh(sweepShell(innerPath, { width: 0.17, crown: 0.02, skirt: 0.025, thick: 0.003, up: [0.3, 1, 0], samples: 24, prof: 20 }), M.blackPlastic, 'innerFender');
  add('rear_fender', 'Inner rear mudguard', 'bodywork', inner, {
    explode: [-0.4, 0.3, 0], delay: 0.05,
    desc: 'Black inner mudguard under the seat keeping wheel spray off the air-box intake and the battery.', material: 'Polypropylene, black', mass: 0.2, spec: 'clip-on',
  });
  // licence plate & stay
  const plateMat = decal(drawPlate('F203 MNE'), { width: 512, height: 400, key: 'xt600-plate', transparent: false });
  const np = new THREE.Group();
  const npBase = mesh(plateGeometry(roundedRectPoints(0.21, 0.165, 0.008, 3), 0.003, { bevel: 0.0006 }), M.blackPlastic, 'backing');
  const npFace = mesh(new THREE.PlaneGeometry(0.2, 0.155), plateMat, 'face'); npFace.position.z = 0.0018;
  np.add(npBase, npFace);
  np.rotation.order = 'YXZ'; np.rotation.y = -Math.PI / 2; np.rotation.x = -0.22;
  np.position.set(-0.36, 0.715, 0);
  const stay = new THREE.Group();
  const stayPl = plate([[0, 0], [0.03, 0.0], [0.085, 0.2], [0.06, 0.205]], 0.004, { material: M.blackSteel, bevel: 0.001 });
  stayPl.rotation.y = Math.PI / 2; stayPl.position.set(-0.29, 0.69, -0.025);
  const stayPl2 = stayPl.clone(); stayPl2.position.z = 0.025;
  stay.add(stayPl, stayPl2);
  const npLamp = roundedBox(0.03, 0.02, 0.06, 0.004, { material: M.blackPlastic }); npLamp.position.set(-0.33, 0.81, 0); stay.add(npLamp);
  const npG = wrap('numberPlate', [np, stay]);
  add('licence_plate', 'Licence plate & stay', 'bodywork', npG, {
    explode: [-0.85, 0.05, 0], delay: 0.02, desc: 'UK yellow rear registration plate on a black steel stay hanging from the rear fender, with the plate lamp.', material: 'Acrylic plate, steel stay', mass: 0.35, spec: 'F203 MNE',
  });

  // ═══════════════ CARRIER & BAG ═══════════════
  const rack = new THREE.Group();
  const rm = pal.rack;
  for (const s of [-1, 1]) {
    rack.add(bentTube([V3(0.02, 0.86, s * 0.085), V3(-0.005, 0.975, s * 0.085), V3(-0.18, 0.982, s * 0.075), V3(-0.245, 0.975, s * 0.05), V3(-0.25, 0.975, 0)], 0.0085, { material: rm, bendRadius: 0.035 }));
    rack.add(bentTube([V3(-0.15, 0.98, s * 0.076), V3(-0.17, 0.89, s * 0.07)], 0.007, { material: rm }));
  }
  for (const x of [-0.06, -0.12, -0.18]) rack.add(bentTube([V3(x, 0.982, -0.078), V3(x, 0.982, 0.078)], 0.0055, { material: rm }));
  // grab handle loop each side
  for (const s of [-1, 1]) rack.add(bentTube([V3(-0.02, 0.97, s * 0.087), V3(-0.06, 0.95, s * 0.115), V3(-0.13, 0.95, s * 0.112), V3(-0.15, 0.975, s * 0.08)], 0.008, { material: rm, bendRadius: 0.025 }));
  add('rear_rack', 'Carrier & grab handles', 'bodywork', rack, {
    explode: [-0.42, 1.05, 0], delay: 0.0, desc: 'Black tubular carrier with integral pillion grab handles, bolted to the seat rails behind the seat.', material: 'Steel tube, black paint', mass: 1.4, spec: 'max 5 kg',
  });
  const bag = new THREE.Group();
  const bagBody = roundedBox(0.15, 0.075, 0.2, 0.022, { material: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.82 }) });
  bagBody.position.set(-0.09, 1.022, 0); bag.add(bagBody);
  for (const z of [-0.06, 0.06]) { const st = roundedBox(0.17, 0.004, 0.022, 0.0015, { material: M.rubber }); st.position.set(-0.09, 1.06, z); bag.add(st); }
  const zip = tube([V3(-0.165, 1.04, -0.1), V3(-0.165, 1.04, 0.1)], 0.002, { material: M.steel }); bag.add(zip);
  add('rack_bag', 'Carrier tool bag', 'bodywork', bag, { explode: [-0.42, 1.3, 0], delay: 0.0, desc: 'Black vinyl tool/rack bag strapped to the carrier (as on the brochure bike).', material: 'Vinyl, webbing straps', mass: 0.6, spec: 'strapped' });

  // ═══════════════ FRONT FENDER (high mount, white) ═══════════════
  const ffRoot = [[1.1, 0.852], [1.2, 0.868], [1.32, 0.874], [1.44, 0.86], [1.54, 0.822], [1.61, 0.765], [1.645, 0.712]];
  const ffPath = ffRoot.map(([x, y]) => { const p = L.toSteer(V3(x, y, 0)); return V3(p.x, p.y, 0); });
  const ffGeo = sweepShell(ffPath, {
    width: (s) => 0.13 - 0.03 * s * s, crown: (s) => 0.02 - 0.008 * s, skirt: (s) => 0.04 - 0.024 * s, thick: 0.0035,
    up: (s) => { const i = Math.min(ffPath.length - 2, Math.floor(s * (ffPath.length - 1))); const t = ffPath[i + 1].clone().sub(ffPath[i]); const ax = V3(L.axleSteer.x, L.axleSteer.y, 0); const mid = ffPath[i].clone().add(ffPath[i + 1]).multiplyScalar(0.5); return mid.sub(ax).toArray(); },
    samples: 64, prof: 30, square: 3.4,
  });
  const ffBr = plate(roundedRectPoints(0.07, 0.16, 0.012, 3), 0.005, { material: M.blackPlastic }); ffBr.rotation.x = Math.PI / 2;
  ffBr.position.set(L.fork.offset, L.fork.bottomClampY - 0.03, 0);
  const ff = wrap('frontFender', [mesh(ffGeo, pal.whitePlastic, 'fenderShell'), ffBr]);
  add('front_fender', 'Front fender (high mount)', 'bodywork', ff, {
    parent: steer, explode: [0.72, 0.38, 0], delay: 0.0,
    desc: 'Long white high-mount front fender (fiche 0019) bolted under the lower triple clamp.', material: 'Polypropylene, white', mass: 0.5, spec: '4 bolts',
  });

  // ═══════════════ HEADLIGHT COWL (fork-mounted, fiche 0034) ═══════════════
  // swept U-section: front face with a forward crown, sides wrapping back; the top leans back.
  const cowlRoot = [[1.198, 0.858], [1.214, 0.92], [1.218, 1.0], [1.205, 1.07], [1.168, 1.135], [1.118, 1.19]];
  const cwPath = cowlRoot.map(([x, y]) => { const p = L.toSteer(V3(x, y, 0)); return V3(p.x, p.y, 0); });
  const fwd = V3(Math.cos(L.rake), Math.sin(L.rake), 0); // root +X in steer space
  const cowlW = (s) => 0.225 + 0.07 * Math.sin(Math.PI * Math.min(1, s * 1.25)) - 0.06 * Math.max(0, s - 0.75) / 0.25;
  const cowlGeo = sweepShell(cwPath, { width: cowlW, crown: (s) => 0.024 - 0.008 * s, skirt: (s) => 0.075 + 0.07 * Math.sin(Math.PI * s), thick: 0.0035, up: fwd.toArray(), side: [0, 0, 1], samples: 56, prof: 34, square: 4 });
  const cowlG = new THREE.Group();
  cowlG.add(mesh(cowlGeo, pal.whitePlastic, 'cowlShell'));
  // red upper face (painted section above the lamp) — thin skin on the front of the shell
  const redPath = cwPath.slice(2).map((p) => p.clone().addScaledVector(fwd, 0.0018));
  const redGeo = sweepShell(redPath, { width: (s) => cowlW(0.4 + 0.6 * s) + 0.003, crown: (s) => 0.024 - 0.008 * (0.4 + 0.6 * s), skirt: (s) => 0.04 - 0.01 * s, thick: 0.002, up: fwd.toArray(), side: [0, 0, 1], samples: 40, prof: 34, square: 4 });
  cowlG.add(mesh(redGeo, pal.redPlastic, 'cowlRedFace'));
  add('headlight_cowl', 'Headlight cowl', 'bodywork', cowlG, {
    parent: steer, explode: [0.7, 0.55, 0], delay: 0.0,
    desc: 'Tall fork-mounted "Paris-Dakar" headlight cowl (fiche 0034): white shell with the red upper face carrying the YAMAHA lettering, the quartz-halogen lamp and the front indicators.', material: 'ABS, white / red', mass: 0.7, spec: '4 screws to the fork brackets',
  });
  // YAMAHA on the red face
  const yamMat = decal(drawText('YAMAHA', '#ffffff', { size: 0.78, italic: false, spacing: 0.08 }), { width: 512, height: 96, key: 'xt600-yamaha-cowl' });
  const yam = decalPlane(yamMat, 0.15, 0.028, { segW: 12, segH: 3 });
  const yamP = L.toSteer(V3(1.24, 1.072, 0));
  yam.position.set(yamP.x, yamP.y, 0); yam.rotation.order = 'ZYX'; yam.rotation.set(0, Math.PI / 2, -L.rake + 0.45);
  const yamG = new THREE.Group(); yamG.add(yam);
  conform(yam, cowlG.children[1], 0.0008);
  add('cowl_top_panel', 'Cowl lettering', 'bodywork', yamG, {
    parent: steer, explode: [0.78, 0.62, 0], delay: 0.0, desc: 'White YAMAHA lettering on the red upper face of the cowl.', material: 'Vinyl decal', mass: 0.01, spec: 'decal',
  });
  // headlight (rectangular quartz-halogen) & bezel
  const hl = mkHeadlight({ shape: 'rect', w: 0.175, h: 0.125, depth: 0.1 });
  // aluminised (vacuum-metallised) reflector behind a fluted lens reads silver-white from outside; the
  // shared mirror-chrome reflector only mirrored the black studio and made the lamp look like a dead screen
  const reflSatin = new THREE.MeshStandardMaterial({ color: 0xe4e7ea, metalness: 1, roughness: 0.22 });
  hl.traverse((o) => { if (o.isMesh && o.name === 'reflector') o.material = reflSatin; });
  const hlP = L.toSteer(V3(1.246, 0.954, 0)); // proud of the cowl face (at x 1.232 the surround's top corners cut through the red face)
  const hlp = new THREE.Group(); hlp.position.set(hlP.x, hlP.y, 0); hlp.rotation.z = -L.rake + 0.04; hlp.add(hl);
  const bez = mesh(plateGeometry(roundedRectPoints(0.2, 0.15, 0.016, 4), 0.006, { holes: [roundedRectPoints(0.172, 0.122, 0.012, 4)], bevel: 0.002 }), M.blackPlastic, 'lampSurround');
  bez.rotation.y = Math.PI / 2; bez.position.x = 0.002; hlp.add(bez);
  add('headlight', 'Headlight', 'electrical', hlp, {
    parent: steer, explode: [0.95, 0.4, 0], delay: 0.08, desc: 'Rectangular quartz-halogen headlight (UK 43F-84303) in a rubber surround.', material: 'Glass lens, steel reflector', mass: 0.6, spec: K.specs.electrical.headlight,
  });
  // diamond-mesh grille legs under the lamp
  const grHoles = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const x = -0.1 + i * 0.028 + (j % 2) * 0.014, y = -0.018 + j * 0.017; if (Math.abs(x) > 0.035 || y < -0.01) grHoles.push([[x, y - 0.007], [x + 0.008, y], [x, y + 0.007], [x - 0.008, y]]); }
  const grOut = [[-0.115, -0.03], [-0.05, -0.03], [-0.04, 0.005], [0.04, 0.005], [0.05, -0.03], [0.115, -0.03], [0.115, 0.03], [-0.115, 0.03]];
  const grille = mesh(plateGeometry(grOut, 0.004, { holes: grHoles.filter((h) => h.every(([x, y]) => Math.abs(x) < 0.11 && y > -0.028 && y < 0.028 && !(Math.abs(x) < 0.045 && y < 0.008))), bevel: 0.0006 }), M.blackPlastic, 'grille');
  const grP = L.toSteer(V3(1.222, 0.865, 0));
  const gp = new THREE.Group(); gp.position.set(grP.x, grP.y, 0); gp.rotation.z = -L.rake + 0.12; gp.add(grille); grille.rotation.y = Math.PI / 2;
  add('cowl_grille', 'Cowl grille', 'bodywork', gp, { parent: steer, explode: [0.8, 0.25, 0], delay: 0.05, desc: 'Black diamond-mesh grille under the headlight (fiche 0034 item 2).', material: 'ABS, black', mass: 0.03, spec: 'clip-in' });
  // front indicators on the cowl sides
  const tsF = turnSignal({ facing: 'front', stalk: 0.07 });
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const t = s > 0 ? tsF.clone(true) : mirrorZ(tsF);
    const p = L.toSteer(V3(1.15, 1.085, 0));
    t.position.set(p.x, p.y, s * 0.115); t.rotation.z = -L.rake;
    add(`turn_signal_front_${side}`, `Front indicator (${side})`, 'electrical', t, { parent: steer, explode: [0.7, 0.35, s * 0.35], delay: 0.06, desc: 'Amber front indicator on a flexible rubber stalk from the cowl side.', material: 'Plastic, amber lens', mass: 0.08, spec: '12 V 21 W' });
  }

  // ═══════════════ DOWNTUBE STONE GUARD (white, serrated) ═══════════════
  const sgOut = [[1.1, 0.84], [1.072, 0.842], [1.035, 0.79], [0.995, 0.70], [0.972, 0.6], [0.985, 0.565]];
  for (let k = 0; k < 8; k++) { const t = k / 8; const x = 1.0 + t * 0.098, y = 0.57 + t * 0.26; sgOut.push([x, y], [x + 0.02, y + 0.014]); }
  const sgd = mesh(plateGeometry(sgOut, 0.005, { bevel: 0.0015 }), pal.whitePlastic, 'stoneGuard');
  sgd.position.z = -0.0025;
  add('downtube_guard', 'Downtube stone guard', 'bodywork', sgd, { explode: [0.4, 0.05, 0], delay: 0.04, desc: 'White plastic guard with a serrated leading edge on the front of the downtube, deflecting stones thrown up by the front wheel.', material: 'Polyethylene, white', mass: 0.12, spec: '2 clamps' });

  // ═══════════════ REAR LIGHTS ═══════════════
  const tl = mkTail({ w: 0.12, h: 0.045, d: 0.07 });
  tl.position.copy(L.tailLight); tl.rotation.z = -0.1;
  add('tail_light', 'Tail / brake light', 'electrical', tl, { explode: [-0.68, 0.5, 0], delay: 0.05, desc: 'Combined tail/brake light at the tip of the rear fender.', material: 'ABS, acrylic lens', mass: 0.25, spec: '12 V 21/5 W' });
  const tsR = turnSignal({ facing: 'rear', stalk: 0.075 });
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const t = s > 0 ? tsR.clone(true) : mirrorZ(tsR);
    t.position.set(-0.13, 0.9, s * 0.1);
    add(`turn_signal_rear_${side}`, `Rear indicator (${side})`, 'electrical', t, { explode: [-0.62, 0.35, s * 0.42], delay: 0.05, desc: 'Amber rear indicator on a rubber stalk from the carrier mount.', material: 'Plastic, amber lens', mass: 0.08, spec: '12 V 21 W' });
  }
  // rear reflectors (side, amber/red)
  const refl = new THREE.Group();
  for (const s of [-1, 1]) { const r = roundedBox(0.04, 0.018, 0.004, 0.002, { material: M.lensRed }); r.position.set(-0.3, 0.885, s * 0.072); refl.add(r); }
  add('rear_reflectors', 'Rear side reflectors', 'electrical', refl, { explode: [-0.7, 0.4, 0], delay: 0.05, desc: 'Red side reflectors on the rear fender.', material: 'Acrylic', mass: 0.02, spec: 'pair' });

  // ═══════════════ ELECTRICS ═══════════════
  const bat = mkBattery({ w: 0.07, h: 0.13, d: 0.12 });
  bat.position.set(0.24, 0.73, -0.065);
  add('battery', 'Battery', 'electrical', bat, { explode: [-0.35, 0.3, -0.55], delay: 0.15, desc: 'Small 12 V lead-acid battery in its box on the left behind the side cover; lights and indicators only (kick start).', material: 'Polypropylene case, lead plates', mass: 1.9, spec: K.specs.electrical.battery });
  const cdi = cdiBox(); cdi.position.set(0.08, 0.8, -0.075);
  add('cdi_unit', 'CDI ignition unit', 'electrical', cdi, { explode: [-0.3, 0.42, -0.55], delay: 0.15, desc: 'Capacitor-discharge ignition unit with electronic advance.', material: 'Potted electronics', mass: 0.25, spec: 'CDI, magneto-fed' });
  const reg = regulator(); reg.position.set(0.06, 0.79, 0.075);
  add('regulator_rectifier', 'Regulator / rectifier', 'electrical', reg, { explode: [-0.35, 0.25, 0.62], delay: 0.15, desc: 'Finned regulator-rectifier converting magneto AC to regulated 14 V DC.', material: 'Aluminium heat sink', mass: 0.2, spec: '14.5 V' });
  const coil = ignitionCoil(); coil.position.set(0.82, 0.9, 0.048);
  add('ignition_coil', 'Ignition coil', 'electrical', coil, { explode: [0.0, 0.45, 0.45], delay: 0.12, desc: 'HT coil mounted under the tank on the backbone.', material: 'Epoxy-potted windings', mass: 0.4, spec: '12 V CDI coil' });
  const plugP = K.ports.plug.pos.clone().add(L.crank);
  const ht = tube([V3(0.79, 0.895, 0.07), V3(0.81, 0.86, 0.11), plugP.clone().addScaledVector(K.ports.plug.dir, 0.12).setZ(0.14), plugP.clone().addScaledVector(K.ports.plug.dir, 0.075)], 0.0035, { material: M.wire });
  const capM = lathe([[0, 0], [0.009, 0], [0.011, 0.012], [0.011, 0.045], [0.008, 0.058], [0, 0.06]], { material: M.rubber, segments: 18 });
  capM.position.copy(plugP.clone().addScaledVector(K.ports.plug.dir, 0.018)); capM.quaternion.setFromUnitVectors(V3(0, 1, 0), K.ports.plug.dir);
  add('ht_lead_plug_cap', 'HT lead & plug cap', 'electrical', wrap('htLead', [ht, capM]), { explode: [0.15, 0.5, 0.55], delay: 0.14, desc: 'High-tension lead and suppressor plug cap.', material: 'Silicone/rubber', mass: 0.08, spec: '5 kΩ cap' });
  const hornM = mkHorn({ dia: 0.07 }); hornM.position.set(1.0, 0.66, 0.045); hornM.rotation.y = 0.6;
  add('horn', 'Horn', 'electrical', hornM, { explode: [0.6, 0.0, 0.25], delay: 0.1, desc: 'Disc horn on a bracket beside the downtube.', material: 'Steel', mass: 0.3, spec: '12 V' });
  const fuse = roundedBox(0.04, 0.025, 0.035, 0.004, { material: M.blackPlastic }); fuse.position.set(0.16, 0.82, -0.07);
  add('fuse_box', 'Fuse holder', 'electrical', fuse, { explode: [-0.3, 0.45, -0.45], delay: 0.15, desc: 'Main fuse holder near the battery.', material: 'Plastic', mass: 0.02, spec: '20 A main' });
  // main loom with taped joints, connector blocks and zip ties
  const loomPts = [[1.02, 0.95, -0.05], [0.93, 0.955, -0.035], [0.8, 0.915, -0.035], [0.66, 0.86, -0.06], [0.45, 0.82, -0.075], [0.25, 0.805, -0.075], [0.12, 0.815, -0.06]];
  const loom = wireLoom(loomPts, { wires: 5 });
  const ties = new GeoBuilderLite();
  for (const [x, y, z] of [[0.88, 0.94, -0.036], [0.72, 0.885, -0.045], [0.55, 0.832, -0.075], [0.35, 0.81, -0.075]]) ties.add(new THREE.TorusGeometry(0.0085, 0.0014, 4, 14).rotateY(Math.PI / 2), [x, y, z]);
  loom.add(mesh(ties.build(), M.blackPlastic, 'zipTies'));
  for (const [x, y, z] of [[0.66, 0.86, -0.075], [0.2, 0.808, -0.09]]) { const c = roundedBox(0.03, 0.016, 0.02, 0.003, { material: new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.6 }) }); c.position.set(x, y, z); loom.add(c); }
  add('wiring_loom', 'Main wiring loom', 'electrical', loom, { explode: [0.0, 0.3, -0.42], delay: 0.15, desc: 'Main harness along the left of the backbone from the headlight to the electrics under the seat, with connector blocks and zip ties.', material: 'PVC-insulated copper, tape', mass: 0.6, spec: '12 V' });
  // the 3-wire magneto lead runs in a black PVC sleeve (bare red/green/yellow strands read as a toy here)
  const stLead = new THREE.Group();
  stLead.add(tube([[0.73, 0.5, -0.14], [0.712, 0.585, -0.118], [0.675, 0.7, -0.092], [0.652, 0.78, -0.076], [0.64, 0.82, -0.07]].map((p) => V3(...p)), 0.0048, { material: M.rubber }));
  const grom = lathe([[0, 0], [0.009, 0], [0.009, 0.014], [0.006, 0.02], [0, 0.02]], { material: M.rubber, segments: 16 });
  grom.position.set(0.73, 0.49, -0.14); stLead.add(grom);
  add('stator_lead', 'Magneto / pick-up lead', 'electrical', stLead, { explode: [0.0, 0.1, -0.55], delay: 0.2, desc: 'Generator and pick-up wires from the magneto cover to the harness connectors.', material: 'PVC-insulated copper', mass: 0.1, spec: '3-pin + 2-pin couplers' });
}

/** Tiny geometry accumulator: add(geo, pos, rotEuler) → one merged geometry. */
class GeoBuilderLite {
  constructor() { this.g = []; this.m = []; }
  add(geo, pos = [0, 0, 0], rot = [0, 0, 0]) {
    const m = new THREE.Matrix4().compose(V3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V3(1, 1, 1));
    this.g.push(geo.index ? geo.toNonIndexed() : geo); this.m.push(m); return this;
  }
  build() { return mergeGeometryList(this.g, this.m); }
}
