// XT600 2KF bodywork, traced from the 1988 UK brochure side photo (MC-XT600-88E, ~2 mm/px after
// perspective correction) and shaped after the parts fiche (fuel tank 0025, scoops W2131/2132, seat 0026,
// side covers 0020, fenders 0019, cowling 0034): white 13 l steel tank with the big outline "XT", red air
// scoops with moulded strakes, red Chappy-Red seat with YAMAHA lettering, white side covers with the red
// trim stripe, "600 4-VALVES" badge and vent slots, white rear fender/tail, high white front fender,
// tall fork-mounted cowl with red upper face, carrier & bag, lighting and electrics.
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import {
  decalPlane, plate, lathe, roundedBox, roundedRectPoints, plateGeometry, bentTube, tube,
  headlight as mkHeadlight, battery as mkBattery, regulator, cdiBox, ignitionCoil, wireLoom, horn as mkHorn,
  mirrorZ, mergeGeometryList,
} from '../../core/primitives.js';
import { M, decal } from '../../core/materials.js';
import { V3, DEG, wrap, mesh } from './kit.js';
import { sectionLoft, sweepShell, coonsPanel, thickSheet, smoothTable, mirrorGeoZ } from './surf.js';

// ═════════════════════════ canvas graphics ═════════════════════════
// Contours below marked "photo" were read off the factory side photo of MC-XT600-88E after a four-point
// perspective correction on both tyres. Heights are scaled by 0.97 so that the lowest seat point matches
// the OEM 885 mm seat height. They are estimates (about ±10 mm), not factory dimensions.

// 2KF graphic set 2KF-24240: solid red slanted "XT" with three speed bars on the tail side. Outlines in
// photo pixels (505 × 215 window).
const XT_X = [[712, 482], [770, 490], [782, 530], [820, 505], [903, 526], [826, 576], [836, 663], [765, 648], [752, 605], [700, 636], [632, 617], [716, 562]];
const XT_T = [[914, 529], [1056, 570], [1022, 605], [972, 596], [918, 684], [848, 667], [905, 581], [836, 571]];
function drawXT(red, left = false) {
  return (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const k = w / 505;
    const poly = (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x - 555) * k, (y - 475) * k));
      ctx.closePath();
      ctx.lineJoin = 'miter'; ctx.lineWidth = 6 * k; ctx.strokeStyle = '#241012'; ctx.stroke();
      ctx.fillStyle = red; ctx.fill();
    };
    // the left artwork keeps the letters readable and still falls towards the front of the bike
    const map = left ? ([x, y]) => [x - 72, y - 0.37 * (x - 807)] : (p) => p;
    for (let i = 0; i < 3; i++) {
      const x = left ? 930 + i * 34 : 563 + i * 34, y = left ? 588 - i * 4 : 600 + i * 7, d = left ? 94 : 75;
      poly([[x, y], [x + 23, y + (left ? -2 : 5)], [x + 23 + d * 0.5, y - d + (left ? -2 : 5)], [x + d * 0.5, y - d]]);
    }
    poly(XT_X.map(map)); poly(XT_T.map(map));
  };
}
/** Bold lettering stretched to fill the decal (the real letters are tall and condensed). */
function drawFit(text, color, { skew = 0 } = {}) {
  return (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    fitText(ctx, text, color, skew * h * 0.5, h * 0.5, w - Math.abs(skew) * h, h * 0.96, skew);
  };
}
/** The heavy, wide, slanted "600" of the graphic set (fiche 0020 item 10), drawn as thick strokes. (x, y) = left end, mid height. */
function draw600(ctx, color, x, y, w, h) {
  const t = h * 0.29, sk = 0.25, gap = h * 0.09, dw = (w - sk * h - 2 * gap) / 3, r = h * 0.2, W = dw - t, H = h - t;
  ctx.save(); ctx.translate(x + sk * h * 0.5, y); ctx.transform(1, 0, -sk, 1, 0, 0);
  ctx.strokeStyle = color; ctx.lineWidth = t; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  const box = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0 + r, y0); ctx.lineTo(x1 - r, y0); ctx.quadraticCurveTo(x1, y0, x1, y0 + r); ctx.lineTo(x1, y1 - r); ctx.quadraticCurveTo(x1, y1, x1 - r, y1); ctx.lineTo(x0 + r, y1); ctx.quadraticCurveTo(x0, y1, x0, y1 - r); ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0); ctx.closePath(); ctx.stroke(); };
  for (let i = 0; i < 3; i++) {
    const x0 = i * (dw + gap) + t / 2, x1 = x0 + W, y0 = -H / 2, y1 = H / 2;
    if (i) box(x0, y0, x1, y1);
    else { // the 6: closed lower bowl, open top
      ctx.lineWidth = t * 0.86; const ym = y0 + H * 0.42;
      ctx.beginPath(); ctx.moveTo(x1 + t * 0.4, y0); ctx.lineTo(x0 + r, y0); ctx.quadraticCurveTo(x0, y0, x0, y0 + r); ctx.lineTo(x0, y1 - r); ctx.quadraticCurveTo(x0, y1, x0 + r, y1);
      ctx.lineTo(x1 - r, y1); ctx.quadraticCurveTo(x1, y1, x1, y1 - r); ctx.lineTo(x1, ym + r); ctx.quadraticCurveTo(x1, ym, x1 - r, ym); ctx.lineTo(x0, ym); ctx.stroke();
      ctx.lineWidth = t;
    }
  }
  ctx.restore();
}
function fitText(ctx, text, color, x, y, w, h, skew = 0, heavy = 0) {
  ctx.save();
  ctx.font = '900 100px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width || 1;
  ctx.translate(x, y); ctx.transform(1, 0, -skew, 1, 0, 0); ctx.scale(w / tw, h / 74);
  ctx.fillStyle = color; ctx.fillText(text, 0, 4);
  if (heavy) { ctx.strokeStyle = color; ctx.lineWidth = heavy; ctx.lineJoin = 'miter'; ctx.strokeText(text, 0, 4); }
  ctx.restore();
}
// side cover artwork — panel UV: u = x along the bike (0 = rear), v = up. Drawn in side-view metres.
// photo: closed red band, thin at the rear and broad round the front lower corner
const SC_BAND = [[0, 0.766], [0.05, 0.734], [0.12, 0.698], [0.17, 0.679], [0.22, 0.675], [0.285, 0.684], [0.315, 0.708], [0.35, 0.752], [0.356, 0.776], [0.34, 0.797], [0.3, 0.815], [0.2, 0.842], [0.1, 0.865], [0.05, 0.875],
  [0.05, 0.872], [0.1, 0.861], [0.2, 0.835], [0.29, 0.809], [0.325, 0.786], [0.328, 0.766], [0.3, 0.723], [0.275, 0.698], [0.22, 0.691], [0.17, 0.695], [0.12, 0.709], [0.05, 0.74], [0.005, 0.765]];
function drawSideCover(red, X0, X1, Y0, Y1, mirror = false) {
  return (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const px = (x) => (mirror ? (X1 - x) : (x - X0)) / (X1 - X0) * w, py = (y) => h - ((y - Y0) / (Y1 - Y0)) * h;
    const P = SC_BAND.map(([x, y]) => [px(x), py(y)]);
    ctx.fillStyle = red; ctx.beginPath(); ctx.moveTo(...P[0]);
    for (let i = 1; i < P.length - 1; i++) ctx.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
    ctx.lineTo(...P[P.length - 1]); ctx.closePath(); ctx.fill();
    // moulded step above the vent row / the lower part of the cover
    ctx.strokeStyle = 'rgba(70,72,76,0.45)'; ctx.lineWidth = w * 0.0022; ctx.beginPath(); ctx.moveTo(px(0.33), py(0.689)); ctx.lineTo(px(0.562), py(0.694)); ctx.stroke();
    // "600 / 4-VALVES", parallel to the seat edge
    const m = w / (X1 - X0);
    ctx.save();
    ctx.translate(px(mirror ? 0.487 : 0.366), py(mirror ? 0.738 : 0.76)); ctx.rotate(mirror ? -0.17 : 0.17);
    draw600(ctx, red, 0, 0, 0.122 * m, 0.037 * m);
    fitText(ctx, '4-VALVES', '#141414', -0.005 * m, 0.031 * m, 0.114 * m, 0.0165 * m, 0.25, 9);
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
// photo: rear rises from the seat nose, flat crown x 0.80–0.92, then a straight slope down to the head tube.
// Widths from the fiche proportions (0.36 m).
// [x, yTop, yBot, wMax, yMaxWidth, wTop, tunnelW, tunnelTop]
const TANK = [
  [0.612, 0.905, 0.888, 0.13, 0.896, 0.08, 0.05, 0.892],
  [0.655, 0.942, 0.884, 0.21, 0.912, 0.14, 0.07, 0.9],
  [0.7, 0.984, 0.878, 0.255, 0.92, 0.175, 0.08, 0.93],
  [0.75, 1.026, 0.872, 0.29, 0.928, 0.205, 0.084, 0.94],
  [0.8, 1.05, 0.864, 0.315, 0.93, 0.225, 0.088, 0.952],
  [0.86, 1.057, 0.856, 0.338, 0.928, 0.235, 0.09, 0.962],
  [0.92, 1.052, 0.848, 0.352, 0.922, 0.225, 0.096, 0.976],
  [0.955, 1.034, 0.842, 0.35, 0.916, 0.2, 0.1, 0.982],
  [0.985, 0.998, 0.836, 0.334, 0.906, 0.17, 0.104, 0.974],
  [1.012, 0.94, 0.834, 0.3, 0.892, 0.15, 0.106, 0.922],
  [1.03, 0.894, 0.838, 0.25, 0.872, 0.14, 0.106, 0.88],
];
// even out the traced stations (the raw readings left shallow dents in the crown and flanks); the ends stay
for (const c of [1, 3, 5]) { const v = TANK.map((r) => r[c]); for (let i = 2; i < TANK.length - 2; i++) { const [a, b, d] = [TANK[i - 1][0], TANK[i][0], TANK[i + 1][0]], k = (b - a) / (d - a); TANK[i][c] = 0.5 * v[i] + 0.5 * (v[i - 1] + (v[i + 1] - v[i - 1]) * k); } }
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
  const tankGeo = sectionLoft(TANK.map(tankSection), { ring: 88, along: 64, capStart: 0.018, capEnd: 0.016, aligned: true });
  const tankMesh = mesh(tankGeo, pal.white, 'tankShell');
  const tank = new THREE.Group(); tank.add(tankMesh);
  for (const s of [-1, 1]) {
    const xtMat = decal(drawXT(red, s < 0), { width: 768, height: 327, key: `xt600-xt5-${red}-${s}` });
    const d = decalPlane(xtMat, 0.243, 0.1, { segW: 28, segH: 12 });
    d.position.set(0.838, 0.944, s * 0.21);
    if (s < 0) d.rotation.y = Math.PI;
    tank.add(d);
    // rays must reach the narrow rear of the tank (half-width ≈ 0.11 at x 0.71): vertices that missed
    // with the old 0.12 m reach stayed on the flat plane and floated off the tank as red shards
    conform(d, tankMesh, 0.0009, 0.2);
  }
  // tank mounting tabs & rubber (front) + rear strap bolt
  const tabs = new GeoBuilderLite();
  for (const s of [-1, 1]) tabs.add(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 16).rotateX(Math.PI / 2), [0.985, 0.915, s * 0.056]);
  tabs.add(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 14), [0.62, 0.893, 0]);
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
  // photo: the white/red joint falls towards the front, the rear edge rakes along the seat nose and the lower
  // front runs down to a point. A crease splits the flank from the front facet.
  const scoopCurves = {
    bottom: [[0.64, 0.795], [0.70, 0.776], [0.80, 0.737], [0.87, 0.70], [0.93, 0.648], [0.965, 0.605]],
    top: [[0.715, 0.912], [0.80, 0.893], [0.90, 0.868], [1.0, 0.836], [1.043, 0.815]],
    rear: [[0.64, 0.795], [0.662, 0.832], [0.715, 0.912]],
    front: [[0.965, 0.605], [0.998, 0.70], [1.046, 0.775], [1.043, 0.815]],
  };
  const ridge = (u) => 0.016 * Math.max(0, 1 - (u > 0.7 ? (u - 0.7) / 0.3 : (0.7 - u) / 0.6));
  const scoopZ = (x, y, u, v) => Math.max(tankHalfW(Math.min(0.955, x)), 0.128) + 0.005 + 0.026 * Math.pow(1 - v, 1.3) * Math.min(1, u * 1.6) + ridge(u) * (1 - 0.6 * v) - 0.02 * Math.max(0, u - 0.8) / 0.2;
  const scoopGeo = coonsPanel({ ...scoopCurves, z: scoopZ, thickness: 0.0035, nu: 48, nv: 20, roll: 0.012, rollDepth: 0.007 });
  const P = scoopGeo.userData.P;
  /** panel (u, v) under a side-view point */
  const locate = (x, y) => { let best = [0, 0], d = Infinity; for (let i = 0; i <= 50; i++) for (let j = 0; j <= 50; j++) { const p = P(i / 50, j / 50), e = Math.hypot(p[0] - x, p[1] - y); if (e < d) { d = e; best = [i / 50, j / 50]; } } return best; };
  // two shallow strakes behind the crease and the two black mounting screws (photo)
  const strakes = new GeoBuilderLite();
  for (const [x0, y0, x1, y1] of [[0.845, 0.838, 0.895, 0.824], [0.845, 0.797, 0.89, 0.784]]) {
    const a = locate(x0, y0), b = locate(x1, y1);
    const A = V3(x0, y0, scoopZ(x0, y0, ...a)), Bp = V3(x1, y1, scoopZ(x1, y1, ...b));
    const g = new THREE.CapsuleGeometry(0.0022, A.distanceTo(Bp), 4, 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), Bp.clone().sub(A).normalize()));
    strakes.add(g, A.lerp(Bp, 0.5).toArray());
  }
  const screws = new GeoBuilderLite();
  for (const [x, y] of [[0.905, 0.822], [0.858, 0.754]]) {
    screws.add(new THREE.CylinderGeometry(0.0085, 0.0095, 0.004, 18).rotateX(Math.PI / 2), [x, y, scoopZ(x, y, ...locate(x, y)) + 0.001]);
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
  // photo: a deep one-piece slab with a nearly square rear end; it slopes down to the 885 mm low point, climbs the
  // tank and wraps its flanks. The skirt reaches the side covers and hides the seat rails.
  // [x, yTop, yBottom, width, ySide (shoulder), yPan (channel over the rails)]
  const SEAT = [
    [0.012, 0.978, 0.912, 0.232, 0.955, 0.922], [0.05, 0.979, 0.896, 0.25, 0.957, 0.908], [0.12, 0.965, 0.876, 0.254, 0.943, 0.888], [0.2, 0.945, 0.85, 0.254, 0.923, 0.868],
    [0.3, 0.921, 0.82, 0.252, 0.9, 0.858], [0.4, 0.902, 0.788, 0.25, 0.88, 0.856], [0.5, 0.894, 0.767, 0.248, 0.872, 0.86], [0.55, 0.902, 0.757, 0.25, 0.88, 0.868],
    [0.59, 0.922, 0.758, 0.252, 0.898, 0.88], [0.632, 0.944, 0.79, 0.256, 0.92, 0.888], [0.664, 0.94, 0.83, 0.262, 0.922, 0.9], [0.692, 0.928, 0.868, 0.268, 0.916, 0.904], [0.71, 0.914, 0.894, 0.27, 0.908, 0.903],
  ];
  const seatSec = ([x, yt, yb, w, ys, yp]) => ({ x, half: [[0, yp], [w / 2 - 0.02, yp], [w / 2 - 0.014, yb + 0.002], [w / 2 - 0.004, yb], [w / 2, yb + (ys - yb) * 0.4], [w / 2 - 0.007, ys], [w / 2 - 0.028, yt - (yt - ys) * 0.35], [w * 0.22, yt - 0.001], [0, yt]] });
  const seatGeo = sectionLoft(SEAT.map(seatSec), { ring: 64, along: 68, capStart: 0.008, capEnd: 0.005 });
  const seatMesh = mesh(seatGeo, pal.seat, 'seatCover');
  const seat = new THREE.Group(); seat.add(seatMesh);
  // 2012 photo: one stitched seam across the seat, ahead of the pillion half, that slants back down the sides
  seatMesh.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), seam = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 14 - 1) * 1.95, x = 0.5 - 0.05 * Math.abs(i / 14 - 1), dir = V3(0, -Math.cos(a), -Math.sin(a));
    ray.set(V3(x, 0.852, 0).addScaledVector(dir, -0.3), dir);
    const hit = ray.intersectObject(seatMesh)[0]; if (hit) seam.push(hit.point.clone());
  }
  if (seam.length > 4) seat.add(tube(seam, 0.0011, { material: SEAM }));
  const panGeo = sectionLoft(SEAT.slice(1, -3).map(([x, , , w, , yp]) => ({ x, half: [[0, yp - 0.004], [w * 0.38, yp - 0.004], [w / 2 - 0.022, yp - 0.003], [w / 2 - 0.022, yp + 0.002], [0, yp + 0.002]] })), { ring: 24, along: 32 });
  seat.add(mesh(panGeo, M.blackPlastic, 'seatPan'));
  const seatTxt = decal(drawFit('YAMAHA', '#ffffff'), { width: 512, height: 144, key: 'xt600-yamaha-seat3' });
  for (const s of [-1, 1]) {
    const d = decalPlane(seatTxt, 0.178, 0.05, { segW: 16, segH: 6 });
    d.position.set(0.138, 0.914, s * 0.16); if (s < 0) d.rotation.y = Math.PI;
    d.rotation.z = s > 0 ? -0.25 : 0.25;
    seat.add(d); conform(d, seatMesh, 0.001);
  }
  add('seat', 'Seat', 'bodywork', seat, {
    explode: [-0.12, 0.98, 0], delay: 0.0,
    desc: 'Lockable motocross-style dual seat (2KF-24770) in Chappy Red vinyl with white YAMAHA lettering; it rides up over the back of the tank.', material: 'Vinyl cover, PU foam, ABS base', mass: 2.4, spec: `seat height ${(K.specs.chassis.seat_height_mm)} mm`,
  });

  // ═══════════════ SIDE COVERS (white, red trim, 600 4-VALVES, vent slots) ═══════════════
  // photo: raked rear edge, lower edge that dips under the red band, then the slim vented front section
  const scC = {
    bottom: [[0.0, 0.752], [0.05, 0.725], [0.15, 0.678], [0.2, 0.659], [0.3, 0.655], [0.42, 0.649], [0.545, 0.646]],
    top: [[0.05, 0.878], [0.2, 0.84], [0.33, 0.804], [0.37, 0.783], [0.46, 0.764], [0.585, 0.742]],
    rear: [[0.0, 0.752], [-0.006, 0.773], [0.02, 0.828], [0.05, 0.878]],
    front: [[0.545, 0.646], [0.565, 0.69], [0.585, 0.742]],
  };
  const X0 = -0.01, X1 = 0.595, Y0 = 0.64, Y1 = 0.885;
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const coverMat = decal(drawSideCover(red, X0, X1, Y0, Y1, s < 0), { width: 1024, height: 415, key: `xt600-sc6-${red}-${s}` });
    const z0 = s > 0 ? 0.158 : 0.142;
    const zf = (x, y, u, v) => z0 + 0.012 * Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, u * 1.3)) - 0.012 * u;
    let geo = coonsPanel({ ...scC, z: zf, thickness: 0.0035, nu: 44, nv: 16, roll: 0.01, rollDepth: 0.006 });
    const g = new THREE.Group();
    const m0 = mesh(s > 0 ? geo : mirrorGeoZ(geo), pal.whitePlastic, 'sideCover');
    g.add(m0);
    g.add(mesh(panelDecal(m0.geometry, 44, 16, (x, y) => [(s > 0 ? x - X0 : X1 - x) / (X1 - X0), (y - Y0) / (Y1 - Y0)]), coverMat, 'decal'));
    // fiche 0020 item 1 and the left brochure photo: the left cover carries on below the step as a tongue that fills the
    // gap between the rear down tube and the stay. Fiche 0020 shows vents on the right cover only.
    if (s < 0) {
      const tongue = coonsPanel({ bottom: [[0.44, 0.545], [0.47, 0.54], [0.512, 0.542]], top: [[0.374, 0.662], [0.46, 0.66], [0.547, 0.66]], rear: [[0.44, 0.545], [0.407, 0.603], [0.374, 0.662]], front: [[0.512, 0.542], [0.53, 0.601], [0.547, 0.66]],
        z: (x, y) => 0.1275 + 0.06 * Math.max(0, y - 0.6), thickness: 0.003, nu: 16, nv: 12, roll: 0.008, rollDepth: 0.005 });
      g.add(mesh(mirrorGeoZ(tongue), pal.whitePlastic, 'tongue'));
      const sc = mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 16).rotateX(Math.PI / 2), M.blackSteel, 'screw'); sc.position.set(0.412, 0.63, -0.1295); g.add(sc);
    }
    // six slanted vent slots along the lower front edge, right side only: the left cover in the factory photo has none
    if (s > 0) {
      const slots = new GeoBuilderLite();
      for (let i = 0; i < 6; i++) {
        const x = 0.374 + i * 0.0335, y = 0.669 + i * 0.0009;
        const sh = new THREE.Shape([[-0.004, -0.011], [i === 5 ? 0.002 : 0.012, -0.011], [i === 5 ? 0.013 : 0.004, 0.012], [-0.012, 0.012]].map((p) => new THREE.Vector2(...p)));
        slots.add(new THREE.ShapeGeometry(sh), [x, y, zf(x, y, 0.75, 0.15) + 0.002]);
      }
      g.add(mesh(slots.build(), new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 }), 'vents'));
    }
    add(`side_panel_${side}`, `Side cover (${side})`, 'bodywork', g, {
      explode: [-0.05, 0.25, s * 0.5], delay: 0.02,
      desc: `White side cover (fiche 0020) with the red trim stripe, "600 4-VALVES" badge${s > 0 ? ' and six vent slots' : ''}; the ${s > 0 ? 'right one hides the dry-sump oil tank and the silencer' : 'left one hides the battery box and the air box'}.`, material: 'Polypropylene, white', mass: 0.3, spec: 'grommets + 1 screw',
    });
  }

  // ═══════════════ REAR FENDER / TAIL (white) & inner mudguard ═══════════════
  // photo: narrow under the frame loop, then a kicked-up beak that tapers to a thin tip under the lamp
  const tailPath = [V3(0.06, 0.872, 0), V3(-0.02, 0.886, 0), V3(-0.09, 0.905, 0), V3(-0.15, 0.932, 0), V3(-0.21, 0.942, 0), V3(-0.28, 0.924, 0), V3(-0.366, 0.888, 0)];
  const ss = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const tailGeo = sweepShell(tailPath, {
    width: (s) => 0.14 + 0.07 * ss(s, 0.36, 0.52) - 0.035 * ss(s, 0.55, 0.9) - 0.05 * ss(s, 0.86, 1), crown: (s) => 0.015 - 0.01 * ss(s, 0.7, 1),
    skirt: (s) => 0.014 + 0.034 * ss(s, 0.34, 0.56) - 0.043 * ss(s, 0.62, 1), thick: 0.0035, up: [0, 1, 0], side: [0, 0, 1], samples: 48, prof: 30, square: 4,
  });
  const tail = new THREE.Group(); tail.add(mesh(tailGeo, pal.whitePlastic, 'rearFender'));
  add('tail_section', 'Rear fender / tail', 'bodywork', tail, {
    explode: [-0.42, 0.62, 0], delay: 0.03,
    desc: 'White rear fender (fiche 0019) running from under the seat to the tail light, carrying the tail light and the number-plate stay.', material: 'Polyethylene, white', mass: 0.6, spec: '4 bolts to the seat rails',
  });
  const innerPath = [V3(0.385, 0.58, 0), V3(0.365, 0.65, 0), V3(0.31, 0.72, 0), V3(0.2, 0.77, 0), V3(0.08, 0.822, 0), V3(0.03, 0.846, 0)];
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
  np.rotation.order = 'YXZ'; np.rotation.y = -Math.PI / 2; np.rotation.x = -0.54;
  np.position.set(-0.318, 0.795, 0);
  // photo + fiche 0019 item 9: one long black flap that leans back from the fender, the plate on its rear face
  const stay = new THREE.Group();
  stay.add(mesh(sweepShell([V3(-0.2, 0.888, 0), V3(-0.235, 0.855, 0), V3(-0.3, 0.756, 0), V3(-0.374, 0.64, 0)], {
    width: (s) => 0.16 - 0.035 * s, crown: 0.008, skirt: (s) => 0.045 - 0.028 * s, thick: 0.004, up: [-0.84, 0.54, 0], samples: 24, prof: 20, square: 5 }), M.blackPlastic, 'flap'));
  const npLamp = roundedBox(0.03, 0.018, 0.06, 0.004, { material: M.blackPlastic }); npLamp.position.set(-0.292, 0.888, 0); stay.add(npLamp);
  const npG = wrap('numberPlate', [np, stay]);
  add('licence_plate', 'Licence plate & stay', 'bodywork', npG, {
    explode: [-0.85, 0.05, 0], delay: 0.02, desc: 'UK yellow rear registration plate on the long black licence bracket / mudflap that hangs from the rear fender, with the plate lamp.', material: 'Acrylic plate, steel stay', mass: 0.35, spec: 'F203 MNE',
  });

  // ═══════════════ CARRIER & BAG ═══════════════
  const rack = new THREE.Group();
  const rm = pal.rack;
  // fiche 0026 item 11: a low pressed bracket with a row of holes, bolted across the frame loop. The brochure bike has
  // no separate tubular carrier; its grab rail is the red frame loop itself.
  const tilt = -0.2;
  for (const x of [-0.105, -0.02]) {
    const strip = mesh(plateGeometry(roundedRectPoints(0.03, 0.19, 0.006, 3), 0.004, { bevel: 0.001, holes: [-0.06, -0.03, 0, 0.03, 0.06].map((y) => ({ x: 0, y, r: 0.006 })) }), rm, 'strip');
    strip.rotation.set(Math.PI / 2, 0, 0); const h = new THREE.Group(); h.add(strip); h.rotation.z = tilt; h.position.set(x, 0.966 - (x + 0.055) * 0.2, 0); rack.add(h);
    for (const s of [-1, 1]) { const yT = h.position.y, yR = 0.888 + (-x) * 0.66; rack.add(tube([V3(x, yT, s * 0.088), V3(x, Math.min(yR, yT - 0.004), s * 0.091)], 0.006, { material: rm })); }
  }
  add('rear_rack', 'Tool-bag carrier bracket', 'bodywork', rack, {
    explode: [-0.42, 1.05, 0], delay: 0.0, desc: 'Low pressed-steel bracket behind the seat that carries the tool bag on the frame loop.', material: 'Pressed steel, black paint', mass: 0.5, spec: 'bolted to the frame loop',
  });
  const bag = new THREE.Group();
  const bagBody = roundedBox(0.172, 0.078, 0.205, 0.026, { material: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.72 }) });
  bag.add(bagBody);
  // flap edge and zip follow the wedge-shaped bag of the brochure
  for (const s of [-1, 1]) bag.add(tube([V3(-0.07, 0.03, s * 0.1035), V3(0.05, 0.012, s * 0.1035), V3(0.075, -0.02, s * 0.101)], 0.0018, { material: M.rubber }));
  bag.add(tube([V3(-0.087, 0.012, -0.075), V3(-0.087, 0.012, 0.075)], 0.002, { material: M.blackSteel }));
  bag.position.set(-0.058, 1.012, 0); bag.rotation.z = tilt;
  add('rack_bag', 'Carrier tool bag', 'bodywork', bag, { explode: [-0.42, 1.3, 0], delay: 0.0, desc: 'Black vinyl tool/rack bag strapped to the carrier (as on the brochure bike).', material: 'Vinyl, webbing straps', mass: 0.6, spec: 'strapped' });

  // ═══════════════ FRONT FENDER (high mount, white) ═══════════════
  const ffRoot = [[1.115, 0.832], [1.2, 0.868], [1.3, 0.883], [1.4, 0.878], [1.49, 0.848], [1.56, 0.8], [1.63, 0.725]]; // photo
  const ffPath = ffRoot.map(([x, y]) => { const p = L.toSteer(V3(x, y, 0)); return V3(p.x, p.y, 0); });
  const ffGeo = sweepShell(ffPath, {
    width: (s) => 0.125 + 0.01 * Math.sin(Math.PI * s) - 0.03 * s ** 4, crown: (s) => 0.018 - 0.008 * s, skirt: (s) => 0.048 - 0.03 * s * s, thick: 0.0035,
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
  // photo + fiche 0034: a flat raked shield above the lamp, a hard break at y 1.06, an upright lamp face below it and
  // side wings that reach back to the forks. The red panel is inset, with a white border all round.
  const cowlRoot = [[1.212, 0.868], [1.209, 0.915], [1.217, 0.93], [1.219, 0.99], [1.219, 1.048], [1.212, 1.064], [1.16, 1.122], [1.102, 1.192]];
  const toS = ([x, y]) => { const p = L.toSteer(V3(x, y, 0)); return V3(p.x, p.y, 0); };
  const cwPath = cowlRoot.map(toS);
  const fwd = V3(Math.cos(L.rake), Math.sin(L.rake), 0); // root +X in steer space
  // horizontal U-sections: face on the profile, wings straight back to the traced rear edge [y, depth]
  const wing = [[0.868, 0.045], [0.93, 0.074], [1.02, 0.116], [1.064, 0.098], [1.122, 0.05], [1.192, 0.012]];
  const cowlSide = [[0.868, 0.102], [0.93, 0.112], [1.0, 0.126], [1.06, 0.131], [1.122, 0.112], [1.192, 0.09]];
  const cowlCrv = new THREE.CatmullRomCurve3(cowlRoot.map(([x, y]) => V3(x, y, 0)), false, 'centripetal');
  const uAt = (y) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (cowlCrv.getPointAt(m).y < y) a = m; else b = m; } return a; };
  const cowlP = (u, v) => {
    const c = cowlCrv.getPointAt(u), th = Math.PI * (v - 0.5), sn = Math.sin(th), cs = Math.max(0, Math.cos(th));
    const p = V3(c.x - smoothTable(wing, c.y) * (1 - Math.pow(cs, 0.3)), c.y, smoothTable(cowlSide, c.y) * Math.sign(sn) * Math.pow(Math.abs(sn), 0.45));
    const q = L.toSteer(p); return V3(q.x, q.y, p.z);
  };
  const cowlGeo = thickSheet(cowlP, { nu: 52, nv: 44, thick: 0.0032, hole: [uAt(0.923), uAt(1.057), 0.33, 0.67] });
  const cowlG = new THREE.Group();
  cowlG.add(mesh(cowlGeo, pal.whitePlastic, 'cowlShell'));
  const redGeo = sweepShell([[1.206, 1.075], [1.158, 1.128], [1.112, 1.184]].map(toS), { width: (s) => 0.214 - 0.07 * s, crown: 0.0095, skirt: -0.002, thick: 0.003, up: fwd.toArray(), side: [0, 0, 1], samples: 24, prof: 34, square: 5 });
  cowlG.add(mesh(redGeo, pal.redPlastic, 'cowlRedFace'));
  add('headlight_cowl', 'Headlight cowl', 'bodywork', cowlG, {
    parent: steer, explode: [0.7, 0.55, 0], delay: 0.0,
    desc: 'Tall fork-mounted "Paris-Dakar" headlight cowl (fiche 0034): white shell with the red upper face carrying the YAMAHA lettering, the quartz-halogen lamp and the front indicators.', material: 'ABS, white / red', mass: 0.7, spec: '4 screws to the fork brackets',
  });
  // YAMAHA on the red face
  const yamMat = decal(drawFit('YAMAHA', '#ffffff'), { width: 512, height: 96, key: 'xt600-yamaha-cowl2' });
  const yam = decalPlane(yamMat, 0.15, 0.028, { segW: 12, segH: 3 });
  const yamP = L.toSteer(V3(1.2, 1.12, 0));
  yam.position.set(yamP.x, yamP.y, 0); yam.rotation.order = 'ZYX'; yam.rotation.set(0, Math.PI / 2, -L.rake + 0.72);
  const yamG = new THREE.Group(); yamG.add(yam);
  conform(yam, cowlG.children[1], 0.0008);
  add('cowl_top_panel', 'Cowl lettering', 'bodywork', yamG, {
    parent: steer, explode: [0.78, 0.62, 0], delay: 0.0, desc: 'White YAMAHA lettering on the red upper face of the cowl.', material: 'Vinyl decal', mass: 0.01, spec: 'decal',
  });
  // headlight (rectangular quartz-halogen) & bezel
  const hl = mkHeadlight({ shape: 'rect', w: 0.162, h: 0.116, depth: 0.08 });
  // aluminised (vacuum-metallised) reflector behind a fluted lens reads silver-white from outside; the
  // shared mirror-chrome reflector only mirrored the black studio and made the lamp look like a dead screen
  const reflSatin = new THREE.MeshStandardMaterial({ color: 0xe4e7ea, metalness: 1, roughness: 0.22 });
  hl.traverse((o) => { if (o.isMesh && o.name === 'reflector') o.material = reflSatin; });
  const hlP = L.toSteer(V3(1.2075, 0.99, 0)); // in the opening of the cowl, glass flush with the upright face (photo: no lamp visible from the side)
  const hlp = new THREE.Group(); hlp.position.set(hlP.x, hlP.y, 0); hlp.rotation.z = -L.rake; hlp.add(hl);
  const bez = mesh(plateGeometry(roundedRectPoints(0.196, 0.138, 0.016, 4), 0.004, { holes: [roundedRectPoints(0.158, 0.112, 0.012, 4)], bevel: 0.002 }), M.blackPlastic, 'lampSurround');
  bez.rotation.y = Math.PI / 2; bez.position.x = -0.002; hlp.add(bez);
  add('headlight', 'Headlight', 'electrical', hlp, {
    parent: steer, explode: [0.95, 0.4, 0], delay: 0.08, desc: 'Rectangular quartz-halogen headlight (UK 43F-84303) in a rubber surround.', material: 'Glass lens, steel reflector', mass: 0.6, spec: K.specs.electrical.headlight,
  });
  // diamond-mesh grille legs under the lamp
  const grHoles = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 8 - (j % 2); i++) {
    const x = -0.084 + i * 0.024 + (j % 2) * 0.012, y = -0.016 + j * 0.016;
    if (Math.abs(x) < (j ? 0.09 : 0.08) && (Math.abs(x) > 0.055 || y > 0.01)) grHoles.push([[x, y - 0.0065], [x + 0.0075, y], [x, y + 0.0065], [x - 0.0075, y]]);
  }
  const grOut = [[-0.091, -0.026], [-0.05, -0.026], [-0.04, 0.005], [0.04, 0.005], [0.05, -0.026], [0.091, -0.026], [0.098, 0.026], [-0.098, 0.026]];
  // long triangles would cut the corner of the rounded cowl and let it show through: split them before the bend
  const grGeo = new TessellateModifier(0.013, 5).modify(plateGeometry(grOut, 0.004, { holes: grHoles, bevel: 0.0006 }));
  grGeo.rotateY(Math.PI / 2);
  // bent round the lower lip of the cowl: every point sits on the shell skin, about 4 mm proud
  const grY = 0.896, grP = L.toSteer(V3(1.2135, grY, 0));
  {
    const pos = grGeo.attributes.position, p = V3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const y = grY + p.y, sn = Math.min(1, Math.abs(p.z) / smoothTable(cowlSide, y)) ** (1 / 0.45);
      const skin = cowlCrv.getPointAt(uAt(y)).x - smoothTable(wing, y) * (1 - Math.pow(Math.sqrt(1 - sn * sn), 0.3));
      const q = L.toSteer(V3(skin + p.x + 0.0038, y, 0));
      pos.setXYZ(i, q.x - grP.x, q.y - grP.y, p.z);
    }
    grGeo.computeBoundingBox(); grGeo.computeBoundingSphere();
  }
  const gp = new THREE.Group(); gp.position.set(grP.x, grP.y, 0); gp.add(mesh(grGeo, M.blackPlastic, 'grille'));
  add('cowl_grille', 'Cowl grille', 'bodywork', gp, { parent: steer, explode: [0.8, 0.25, 0], delay: 0.05, desc: 'Black diamond-mesh grille under the headlight (fiche 0034 item 2).', material: 'ABS, black', mass: 0.03, spec: 'clip-in' });
  // front indicators on the cowl sides
  const tsF = boxSignal({ facing: 'front', stalk: 0.06 });
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const t = s > 0 ? tsF.clone(true) : mirrorZ(tsF);
    const p = L.toSteer(V3(1.092, 1.09, 0));
    t.position.set(p.x, p.y, s * 0.1); t.rotation.z = -L.rake;
    add(`turn_signal_front_${side}`, `Front indicator (${side})`, 'electrical', t, { parent: steer, explode: [0.7, 0.35, s * 0.35], delay: 0.06, desc: 'Amber front indicator on a flexible rubber stalk from the cowl side.', material: 'Plastic, amber lens', mass: 0.08, spec: '12 V 21 W' });
  }

  // ═══════════════ FRONT FENDER REAR FLAP (white, serrated) ═══════════════
  // Fiche 0019 item 1 and the photo show the serrated piece as the rear end of the front fender, not as a guard on the
  // downtube: it hangs from the lower clamp, turns with the bars and has its teeth on the engine side.
  const flPath = [[1.133, 0.846], [1.1, 0.752], [1.06, 0.684], [1.012, 0.638]].map(toS);
  const flap = mesh(sweepShell(flPath, {
    width: (s) => 0.115 - 0.03 * s, crown: 0.01, skirt: (s) => 0.028 - 0.006 * s + (s > 0.36 && s < 0.96 ? 0.017 * Math.min(1, 1.25 * (1 - (((s - 0.36) / 0.12) % 1))) - 0.006 : 0), thick: 0.0035, // fiche 0019 item 1: five teeth on the lower half,
    up: L.toSteer(V3(0.85, -0.53, 0).add(L.headBottom)).setZ(0).toArray(), samples: 101, prof: 20, square: 4 }), pal.whitePlastic, 'fenderFlap');
  add('downtube_guard', 'Front fender rear flap', 'bodywork', flap, { parent: steer, explode: [0.4, 0.05, 0], delay: 0.04, desc: 'Rear end of the white front fender behind the fork, with the serrated edge towards the engine; it keeps stones and spray off the downtube.', material: 'Polypropylene, white', mass: 0.12, spec: 'part of the front fender' });

  // ═══════════════ REAR LIGHTS ═══════════════
  // photo: a red wedge on top of the tail beak, black base line underneath
  const tl = new THREE.Group();
  const wedge = (pts, w, mat, name) => tl.add(mesh(plateGeometry(pts, w, { bevel: 0.004 }), mat, name));
  wedge([[-0.35, 0.903], [-0.318, 0.951], [-0.252, 0.958], [-0.245, 0.948]], 0.118, RED_LENS, 'lens');
  wedge([[-0.354, 0.895], [-0.243, 0.95], [-0.228, 0.956], [-0.226, 0.94], [-0.3, 0.912]], 0.126, M.blackPlastic, 'housing');
  add('tail_light', 'Tail / brake light', 'electrical', tl, { explode: [-0.68, 0.5, 0], delay: 0.05, desc: 'Combined tail/brake light at the tip of the rear fender.', material: 'ABS, acrylic lens', mass: 0.25, spec: '12 V 21/5 W' });
  const tsR = boxSignal({ facing: 'rear', stalk: 0.05 });
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const t = s > 0 ? tsR.clone(true) : mirrorZ(tsR);
    t.position.set(-0.108, 0.907, s * 0.09);
    add(`turn_signal_rear_${side}`, `Rear indicator (${side})`, 'electrical', t, { explode: [-0.62, 0.35, s * 0.42], delay: 0.05, desc: 'Amber rear indicator on a rubber stalk from the frame loop.', material: 'Plastic, amber lens', mass: 0.08, spec: '12 V 21 W' });
  }
  // rear reflectors (side, amber/red)
  // photo (rear 3/4): one red reflector low on the rear face of the mudflap
  const refl = roundedBox(0.008, 0.036, 0.06, 0.003, { material: RED_LENS });
  refl.position.set(-0.3605, 0.688, 0); refl.rotation.z = -0.57;
  add('rear_reflectors', 'Rear reflector', 'electrical', refl, { explode: [-0.7, 0.4, 0], delay: 0.05, desc: 'Red reflector at the foot of the licence bracket / mudflap.', material: 'Acrylic', mass: 0.02, spec: '1 piece' });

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
  const hornM = mkHorn({ dia: 0.07 }); hornM.position.set(0.965, 0.72, 0.075); hornM.rotation.y = 0.6;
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

/** Decal skin on the outer face of a coonsPanel: same vertices lifted 0.8 mm, so it cannot leave the panel. */
function panelDecal(geo, nu, nv, uvOf) {
  const n = (nu + 1) * (nv + 1), p = geo.attributes.position, nr = geo.attributes.normal, pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) {
    const N = [nr.getX(i), nr.getY(i), nr.getZ(i)];
    pos.push(p.getX(i) + N[0] * 0.0008, p.getY(i) + N[1] * 0.0008, p.getZ(i) + N[2] * 0.0008); nor.push(...N); uv.push(...uvOf(p.getX(i), p.getY(i)));
  }
  const src = geo.index.array;
  for (let i = 0; i < nu * nv * 6; i++) idx.push(src[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const SEAM = new THREE.MeshStandardMaterial({ color: 0x4a1410, roughness: 0.8 });
/** Rectangular indicator of the 2KF (black tapered housing, flat amber lens). Origin = mount, stalk along +Z. */
const AMBER = new THREE.MeshStandardMaterial({ color: 0xe07a10, roughness: 0.25 }), RED_LENS = new THREE.MeshStandardMaterial({ color: 0xb3121a, roughness: 0.22 }); // opaque: the clear lens turned pale over white plastic
function boxSignal({ facing = 'front', stalk = 0.06 } = {}) {
  const g = new THREE.Group(); g.name = 'turnSignal';
  const k = facing === 'front' ? 1 : -1, w = 0.068, h = 0.066;
  g.add(mesh(new THREE.CylinderGeometry(0.009, 0.011, stalk, 14).rotateX(Math.PI / 2).translate(0, 0, stalk / 2), M.rubber, 'stalk'));
  const body = mesh(new THREE.CylinderGeometry(0.5, 0.34, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed().scale(h * Math.SQRT2, 0.034, w * Math.SQRT2).rotateZ(-k * Math.PI / 2), M.blackPlastic, 'housing');
  body.geometry.computeVertexNormals();
  const lens = roundedBox(0.022, h, w, 0.006, { material: AMBER, name: 'lens' });
  body.position.set(0, 0, stalk + w * 0.42); lens.position.set(k * 0.026, 0, stalk + w * 0.42);
  g.add(body, lens);
  return g;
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
