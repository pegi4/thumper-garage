// DR650SE bodywork, rebuilt against the calibrated 2027 side-view CGI (scales.json, 0.9129 px/mm) and the
// fiche drawings (420A tank, 445A frame covers, 451A front fender / headlamp housing, 474A rear fender, 505A seat):
// exact-silhouette lofts (tank, seat), thin rolled-edge shells (tank shrouds, side covers, cowl, fenders),
// tail-light stay, plate hanger, grab handles, folding pillion pegs.
import * as THREE from 'three';
import { shell, decalPlane, bentTube, rectTube, roundedBox, plate, lathe, latheGeometry, mirrorZ, roundedHull, numberPlate, bolt, headlight, tube } from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { loftRingsGeometry } from '../../core/primitives.js';
import { V, G, at, mesh, worldTo, panelGeometry, DEG, clamp } from './util.js';
import { curveFn, sideLoft, shellFromSections, mergeToMesh } from './shapes.js';
import { shroudDecal, sideCoverDecal, seatDecal, tankEmblem, cowlEmblem } from './graphics.js';

const sgnPow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/**
 * Conform a decal grid onto a panel, then CLIP it to the panel: grid vertices whose ray missed the panel (they would
 * stay on the flat plane and drag long smeared triangles off the edge — the "torn graphic" look) are snapped onto the
 * nearest vertex that did land on the panel, so the decal simply ends at the panel's outline.
 */
function conformClip(dp, target, opts) {
  const pos = dp.geometry.attributes.position;
  const before = Float32Array.from(pos.array);
  dp.conformTo(target, opts);
  const prm = dp.geometry.parameters || {}, nx = (prm.widthSegments ?? 0) + 1, ny = (prm.heightSegments ?? 0) + 1, hit = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) hit[i] = (pos.array[i * 3] !== before[i * 3] || pos.array[i * 3 + 1] !== before[i * 3 + 1] || pos.array[i * 3 + 2] !== before[i * 3 + 2]) ? 1 : 0;
  if (!hit.some((h) => h) || pos.count !== nx * ny) return dp;
  for (let i = 0; i < pos.count; i++) {
    if (hit[i]) continue;
    const ix = i % nx, iy = (i / nx) | 0;
    let best = -1, bd = Infinity;
    for (let j = 0; j < pos.count; j++) { if (!hit[j]) continue; const dx = (j % nx) - ix, dy = ((j / nx) | 0) - iy, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j; } }
    pos.setXYZ(i, pos.getX(best), pos.getY(best), pos.getZ(best));
  }
  pos.needsUpdate = true; dp.geometry.computeVertexNormals(); dp.geometry.computeBoundingSphere();
  return dp;
}

export function buildBodywork(ctx, C) {
  const { b, D, part, mat, specs, colorIndex } = ctx;
  const scheme = mat.c;
  const { steer } = C;

  // ════════════════ FUEL TANK (steel, 13 L) ════════════════
  // Side view from the CGI: seat nose joins at (0.79, 1.046), cap crown 1.064–1.075 at x 0.877, front lip
  // at (0.96, 1.01) dropping to the head tube; flanks hidden by the shrouds below ≈1.0 m.
  const tankTop = curveFn([[0.675, 0.918], [0.72, 0.978], [0.79, 1.031], [0.835, 1.056], [0.877, 1.064], [0.935, 1.054], [0.975, 1.026], [1.015, 0.99], [1.048, 0.95]]);
  const tankBot = curveFn([[0.675, 0.885], [0.75, 0.86], [0.85, 0.838], [0.95, 0.845], [1.02, 0.875], [1.048, 0.915]]);
  const tankW = curveFn([[0.675, 0.06], [0.74, 0.118], [0.84, 0.15], [0.92, 0.148], [0.99, 0.122], [1.048, 0.075]]);
  const tank = sideLoft({ x0: 0.675, x1: 1.048, top: tankTop, bottom: tankBot, halfW: (x, v) => tankW(x) * (1 - 0.34 * v * v * v) * (0.9 + 0.1 * Math.sin(Math.PI * Math.min(1, v * 1.2))),
    nTop: 2.1, nBot: 3.6, stations: 60, ring: 64, endLen: [0.05, 0.05] }, mat.tank, 'tank');
  // tank emblem (small S on the upper flank, ahead of the knee area)
  const tG = G('tankAssy', tank);
  tank.updateMatrixWorld(true);
  if (colorIndex === 4) for (const s of [1, -1]) { // no emblem on the tank in any of the photos of the other schemes
    const em = decalPlane(tankEmblem(scheme, colorIndex), 0.026, 0.026, { segW: 6, segH: 6 });
    em.position.set(0.915, 1.047, s * 0.2); if (s < 0) em.rotation.y = Math.PI;
    tG.add(em); em.updateMatrixWorld(true);
    em.conformTo(tank, { dir: [0, -0.35, -s], offset: 0.0008, maxDist: 0.2 });
  }
  part('fuel_tank', 'Fuel tank (13 L)', 'bodywork', tG, { ex: [0.05, 1.25, 0], d: 0,
    desc: 'Pressed-steel fuel tank (13 L, 3 L reserve) painted to the colour scheme; front rubber cushions on the cross-pin, bolted at the rear under the seat nose.', mat: 'Pressed steel, painted', kg: 4.8, spec: `${specs?.chassis?.fuel_l ?? 13} L` });
  const cap = lathe([[0, 0], [0.036, 0], [0.038, 0.004], [0.038, 0.009], [0.034, 0.013], [0.0, 0.014]], { segments: 40, material: M.blackPlastic, name: 'fuelCap' });
  const grip = new THREE.Group();
  for (let i = 0; i < 12; i++) { const r = roundedBox(0.006, 0.006, 0.012, 0.0015, { material: M.blackPlastic }); const a = (i / 12) * Math.PI * 2; r.position.set(0.036 * Math.cos(a), 0.007, 0.036 * Math.sin(a)); r.rotation.y = -a; grip.add(r); }
  const capRing = lathe([[0.034, -0.003], [0.043, -0.003], [0.045, 0.0], [0.043, 0.002], [0.034, 0.002]], { segments: 40, closed: true, material: M.chrome });
  const capG = G('fuelCap', cap, mergeToMesh(grip, M.blackPlastic, 'capGrip'), capRing);
  capG.position.set(0.877, tankTop(0.877) - 0.003, 0); capG.rotation.z = -0.04;
  part('fuel_cap', 'Fuel filler cap', 'fuel', capG, { ex: [0.05, 1.45, 0], d: 0, desc: 'Screw-type filler cap with a knurled grip ring and breather valve, centre-front of the tank.', mat: 'Plastic / aluminium', kg: 0.2 });

  // ════════════════ TANK SHROUDS (with the model graphic) ════════════════
  // Outline read off the 2027 right-side CGI (estimates, ±10 mm); the left-side drawing in the 2008 owner's manual shows
  // the same outline on the left. Rear edge under the seat skirt, straight lower edge at y ≈ 0.76, raked front edge up to
  // (1.09, 0.91). The oil cooler below it is fully open. The black lobe behind the fork is a separate part (44271-32E00).
  const shroudTop = [[0.634, 0.792], [0.7, 0.878], [0.76, 0.958], [0.797, 1.012], [0.85, 1.022], [0.92, 1.012], [0.985, 0.985], [1.045, 0.955], [1.082, 0.925], [1.092, 0.905]];
  const shroudBot = [[0.636, 0.786], [0.66, 0.772], [0.75, 0.765], [0.9, 0.758], [0.985, 0.756], [1.01, 0.768], [1.04, 0.812], [1.075, 0.868], [1.09, 0.898]];
  const rcT = new THREE.Raycaster();
  const tankZ = (x, y) => { rcT.set(V(x, y, 0.6), V(0, 0, -1)); rcT.far = 0.6; const h = rcT.intersectObject(tank, false)[0]; return h ? h.point.z : null; };
  // Flat flank, one crease falling from the seat nose to the front corner, and a flat facet above it that leans in to the
  // tank skin (the same three surfaces as in the CGI). Softplus ramps keep the surface C¹, so reflections stay clean.
  const sp = (u, w = 0.018) => w * Math.log1p(Math.exp(u / w));
  const shEdgeY = curveFn(shroudTop);
  const shEdgeZ = curveFn([[0.634, 0.145], [0.7, 0.14], [0.76, 0.118], [0.8, 0.084], [0.85, 0.09], [0.92, 0.092], [0.985, 0.092], [1.045, 0.1], [1.092, 0.112]]);
  const shZ = (x, y) => {
    const flank = 0.163 + 0.004 * Math.sin((Math.PI * clamp(y - 0.76, 0, 0.26)) / 0.26) - 0.2 * sp(x - 1.05) - 0.1 * sp(0.82 - y) - 0.22 * sp(0.74 - x);
    const yT = shEdgeY(clamp(x, 0.634, 1.092)), free = 1.02 - 0.42 * (x - 0.8), yc = free - sp(free - (yT - 0.032), 0.006);
    const z = flank - (flank - shEdgeZ(clamp(x, 0.634, 1.092))) * (sp((y - yc) / (yT - yc), 0.08) / sp(1, 0.08)), tz = tankZ(x, y);
    return tz === null ? z : Math.max(z, tz + 0.003);
  };
  const shGeo = panelGeometry(shroudTop, shroudBot, shZ, { thickness: 0.003, nu: 48, nv: 20, edgeRound: 0.0025 });
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left';
    let m = mesh(shGeo, mat.bodyGloss, 'shroud');
    if (s < 0) m = mirrorZ(m);
    const dp = decalPlane(shroudDecal(colorIndex, scheme, s < 0), 0.4, 0.2, { segW: 40, segH: 20 });
    dp.position.set(0.9, 0.88, s * 0.26); if (s < 0) dp.rotation.y = Math.PI;
    const sg = G('shroud', m, dp);
    m.updateMatrixWorld(true);
    dp.updateMatrixWorld(true);
    conformClip(dp, m, { dir: [0, 0, -s], offset: 0.0022, maxDist: 0.2 }); // projected along z: on the steep front lobe a 0.7 mm lift z-fought
    // black edge moulding (68241-32E00) round the lower and front edge
    const trim = [[0.638, 0.786, 0], [0.66, 0.772, 0], [0.75, 0.765, 0], [0.9, 0.758, 0], [0.985, 0.756, 0], [1.01, 0.768, 0], [1.04, 0.812, 0], [1.075, 0.868, 0], [1.09, 0.9, 0.5], [1.082, 0.925, 1], [1.045, 0.955, 1], [0.985, 0.985, 1]]
      .map(([x, y, t]) => [x, y, s * (shZ(x, y) - 0.0015)]);
    sg.add(tube(trim, 0.0052, { material: mat.satinBlack, radial: 8, name: 'edgeMoulding' }));
    part(`tank_shroud_${side}`, `Tank shroud with graphic, ${side}`, 'bodywork', sg, { ex: [0.1, 0.95, s * 0.55], d: 0,
      desc: 'Side panel of the tank flank with the DR graphic and the black edge moulding (68241-32E00) along its lower and front edge.', mat: 'Polypropylene, decal', kg: 0.35 });
  }

  // ════════════════ TANK FRONT COVER, LEFT LOBE (44271-32E00) ════════════════
  // Deep black scoop between the left fork leg and the downtube, with five slanted slots near its foot. Front edge and foot
  // from the CGI (seen past the fork), rear edge from the left-side drawing in the 2008 owner's manual: estimates, ±20 mm.
  {
    const fr = new THREE.CatmullRomCurve3([[1.1, 0.88], [1.126, 0.8], [1.118, 0.72], [1.092, 0.64], [1.066, 0.575], [1.05, 0.542]].map(([x, y]) => V(x, y, 0)), false, 'centripetal');
    const rr = new THREE.CatmullRomCurve3([[1.03, 0.86], [1.028, 0.78], [1.02, 0.7], [1.006, 0.62], [0.998, 0.565], [1.0, 0.54]].map(([x, y]) => V(x, y, 0)), false, 'centripetal');
    const P = (u, v) => { const p = rr.getPoint(clamp(u, 0, 1)).lerp(fr.getPoint(clamp(u, 0, 1)), v); return [p.x, p.y]; };
    const zC = (x, y) => 0.146 - 0.1 * Math.max(0, 0.8 - y) - 1.6 * Math.max(0, x - 1.06) ** 2 - 0.02 * smooth(0.8, 0.88, y);
    const cv = G('frontCover');
    const add = (u0, u1, v0, v1, nu, nv, lean = 0) => {
      const line = (v) => Array.from({ length: 7 }, (_, i) => P(u0 + ((u1 - u0) * i) / 6 - lean * (v - v0), v));
      cv.add(mirrorZ(mesh(panelGeometry(line(v1), line(v0), zC, { thickness: 0.003, nu, nv }), mat.bodyGloss, 'cover')));
    };
    const uA = 0.68, uB = 0.94, vA = 0.2, vB = 0.8, n = 5, pitch = (uB - uA) / n;
    add(0, uA, 0, 1, 22, 9);                                 // body
    add(uA, 1, 0, vA, 8, 4); add(uA, 1, vB, 1, 8, 4);        // frame round the slots
    add(uB, 1, vA, vB, 5, 4);
    for (let i = 0; i < n; i++) add(uA + pitch * (i + 0.55), uA + pitch * (i + 1), vA, vB, 3, 5, i === n - 1 ? 0 : pitch * 0.4); // louvre bars
    for (const y of [0.83, 0.665]) {
      const x = 1.045 - (0.83 - y) * 0.12, z = zC(x, y);
      cv.add(bentTube([[1.085 - (0.83 - y) * 0.35, y, -0.012], [x + 0.012, y, -z + 0.03], [x, y, -z + 0.002]], 0.005, { bendRadius: 0.02, material: mat.frame, name: 'bracket' }));
      const bt = bolt({ d: 0.006, len: 0.01, head: 'flange' }); bt.position.set(x, y, -z - 0.0005); bt.rotation.y = Math.PI; cv.add(bt);
    }
    part('tank_front_cover', 'Tank front cover, left scoop', 'bodywork', cv, { ex: [0.25, 0.8, -0.65], d: 0,
      desc: 'Deep moulded scoop in front of the left tank flank, between the fork and the downtube, with five slanted air slots; bolted to brackets on the frame.', mat: 'Polypropylene', kg: 0.3 });
  }

  // ════════════════ SEAT ════════════════
  // CGI: rear end (0.045, 0.965), lowest point ≈0.905 at x 0.50, nose climbs the tank to (0.80, 1.05). The vinyl sides are
  // deep skirts: their lower edge runs straight from (0.13, 0.873) down to (0.60, 0.750), then the front edge climbs along
  // the tank panel to the nose.
  const seatTop = curveFn([[0.025, 0.93], [0.06, 0.957], [0.14, 0.956], [0.32, 0.93], [0.5, 0.905], [0.6, 0.916], [0.68, 0.958], [0.745, 1.014], [0.79, 1.044], [0.808, 1.05]]);
  const seatBot = curveFn([[0.025, 0.9], [0.08, 0.875], [0.3, 0.858], [0.5, 0.838], [0.6, 0.848], [0.68, 0.915], [0.75, 0.985], [0.808, 1.03]]);
  const skirt = curveFn([[0.025, 0.915], [0.06, 0.898], [0.1, 0.881], [0.13, 0.871], [0.3, 0.822], [0.45, 0.777], [0.55, 0.75], [0.59, 0.746], [0.612, 0.758], [0.64, 0.796], [0.7, 0.872], [0.76, 0.952], [0.795, 1.008], [0.808, 1.03]]);
  const seatW = curveFn([[0.025, 0.098], [0.1, 0.112], [0.25, 0.128], [0.45, 0.14], [0.57, 0.143], [0.66, 0.139], [0.74, 0.122], [0.808, 0.088]]);
  const seatRings = [], NS = 76;
  for (let i = 0; i <= NS; i++) {
    const x = 0.025 + 0.783 * (1 - Math.cos((Math.PI * i) / NS)) / 2;
    const u = clamp(Math.min((x - 0.025) / 0.035, (0.808 - x) / 0.03), 0, 1), e = Math.max(0.04, Math.sqrt(1 - (1 - u) * (1 - u)));
    const yt = seatTop(x), ys = skirt(x), ym = (yt + ys) / 2, h = Math.min(0.042, (yt - ys) * 0.55), yc = yt - h;
    const w = seatW(x) * (0.35 + 0.65 * e), wi = w - Math.min(0.011, w * 0.3), yu = clamp(seatBot(x), ys + 0.003, Math.max(ys + 0.004, yc - 0.012));
    const Y = (y) => ym + (y - ym) * e, r = [], put = (y, z) => r.push(V(x, Y(y), z));
    const side = (y) => w * (0.985 + 0.015 * Math.sin((Math.PI * (y - ys)) / Math.max(1e-4, yt - ys))) - 0.003 * smooth(0.012, 0, y - ys);
    for (let k = 0; k <= 7; k++) put(ys + ((yc - ys) * k) / 7, side(ys + ((yc - ys) * k) / 7));
    const wc = side(yc);
    for (let k = 1; k < 28; k++) { const th = (Math.PI * k) / 28; put(yc + h * sgnPow(Math.sin(th), 2 / 2.9), wc * sgnPow(Math.cos(th), 2 / 2.9)); }
    for (let k = 7; k >= 0; k--) put(ys + ((yc - ys) * k) / 7, -side(ys + ((yc - ys) * k) / 7));
    put(ys, -side(ys)); put(ys, -wi); put(ys, -wi); put(yu, -wi); put(yu, -wi); put(yu, wi); put(yu, wi); put(ys, wi); put(ys, wi); put(ys, side(ys));
    seatRings.push(r);
  }
  const seat = mesh(loftRingsGeometry(seatRings, { caps: true }), mat.seat, 'seat');
  const base = sideLoft({ x0: 0.04, x1: 0.78, top: (x) => seatBot(x) + 0.012, bottom: (x) => seatBot(x) - 0.006, halfW: (x) => Math.max(0.02, seatW(x) * 0.88 - 0.004), nTop: 6, nBot: 6, stations: 30, ring: 24, endLen: [0.02, 0.02] }, mat.blackPlastic, 'seatBase');
  const seatG = G('seatAssy', seat, base);
  for (const s of [1, -1]) {
    // SUZUKI, 0.20 m long at (0.22, 0.878), following the skirt (≈12° down towards the front)
    const dp = decalPlane(seatDecal(colorIndex), 0.206, 0.0515, { segW: 20, segH: 6 });
    dp.position.set(0.222, 0.879, s * 0.2); dp.rotation.set(0, s < 0 ? Math.PI : 0, -s * 0.215);
    seatG.add(dp); seat.updateMatrixWorld(true); dp.updateMatrixWorld(true);
    conformClip(dp, seat, { dir: [0, 0, -s], offset: 0.0008, maxDist: 0.2 });
  }
  part('seat', 'Seat', 'bodywork', seatG, { ex: [-0.15, 1.15, 0], d: 0,
    desc: 'Long flat dual seat (885 mm seat height): moulded PP base, PU foam, grained vinyl cover with deep side skirts carrying the SUZUKI lettering; latched at the rear, hooked over the tank at the front.', mat: 'PU foam, vinyl cover, PP base', kg: 2.6, spec: `${specs?.chassis?.seat_height_mm ?? 885} mm seat height` });

  // ════════════════ SIDE COVERS (frame covers 445A) ════════════════
  // Outline read off the CGI (estimates, ±10 mm): rounded rear tip at (0.005, 0.785) over the silencer, up to the seat at
  // (0.13, 0.868), then straight along the seat skirt to the front tip (0.56, 0.74); from the tip the lower edge drops to
  // the flat bottom at y 0.63 (x 0.18–0.40) and climbs diagonally back over the silencer cone to the rear tip.
  // A shallow dish under the seat (10 mm) carries the model name; its lower crease fades out at (0.29, 0.797). A wedge-shaped
  // recess is moulded into the lower front corner.
  const scTop = [[0.006, 0.79], [0.02, 0.806], [0.05, 0.826], [0.1, 0.853], [0.132, 0.867], [0.2, 0.848], [0.3, 0.819], [0.42, 0.783], [0.52, 0.754], [0.556, 0.743]];
  const scBot = [[0.006, 0.782], [0.02, 0.757], [0.06, 0.716], [0.1, 0.673], [0.135, 0.645], [0.18, 0.63], [0.28, 0.627], [0.38, 0.63], [0.42, 0.637], [0.47, 0.663], [0.52, 0.7], [0.556, 0.735]];
  const wedge = [[0.392, 0.664], [0.472, 0.722], [0.53, 0.72], [0.43, 0.652]];
  const inWedge = (x, y) => { // smallest inward distance to the wedge outline (negative outside)
    let d = 1; for (let i = 0; i < 4; i++) { const [ax, ay] = wedge[i], [bx, by] = wedge[(i + 1) % 4], l = Math.hypot(bx - ax, by - ay); d = Math.min(d, ((by - ay) * (x - ax) - (bx - ax) * (y - ay)) / l); } return d; };
  const scZs = (flare) => (x, y, t) => {
    const crease = 0.853 - 0.295 * (x - 0.1);
    const dish = 0.01 * smooth(-0.002, 0.02, y - crease) * smooth(0.085, 0.135, x) * (1 - smooth(0.2, 0.3, x));
    return 0.13 + 0.008 * Math.sin(Math.PI * t) + 0.006 * Math.sin(Math.PI * clamp(x / 0.6, 0, 1))
      + flare * (1 - smooth(0.0, 0.25, x)) * (1 - 0.75 * smooth(0.55, 1, t) * smooth(0.02, 0.11, x)) - 0.012 * smooth(0.46, 0.56, x) - dish - 0.006 * smooth(0, 0.007, inWedge(x, y));
  };
  const scZ = scZs(0.056), scZL = scZs(0.004);
  const scGeo = panelGeometry(scTop, scBot, scZ, { thickness: 0.003, nu: 78, nv: 24, edgeRound: 0.0025 });
  const scGeoL = panelGeometry(scTop, scBot, scZL, { thickness: 0.003, nu: 78, nv: 24, edgeRound: 0.0025 });
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left';
    let m = mesh(s > 0 ? scGeo : scGeoL, mat.sideCover, 'sideCover');
    if (s < 0) m = mirrorZ(m);
    // model name in the dish, parallel to the seat edge
    const dp = decalPlane(sideCoverDecal(colorIndex, scheme), 0.112, 0.028, { segW: 16, segH: 5 });
    dp.position.set(0.19, 0.839, s * 0.25); dp.rotation.set(0, s < 0 ? Math.PI : 0, -s * 0.265);
    const g = G('sideCover', m, dp);
    m.updateMatrixWorld(true); dp.updateMatrixWorld(true);
    conformClip(dp, m, { dir: [0, 0, -s], offset: 0.0022, maxDist: 0.2 }); // projected along z: on the steep front lobe a 0.7 mm lift z-fought
    for (const [x, y] of [[0.083, 0.712], [0.314, 0.648]]) {
      const bt = bolt({ d: 0.006, len: 0.012, head: 'flange' }); bt.position.set(x, y, s * ((s > 0 ? scZ : scZL)(x, y, 0.5) + 0.002)); if (s < 0) bt.rotation.y = Math.PI; g.add(bt);
    }
    part(`side_cover_${side}`, `Side cover, ${side}`, 'bodywork', g, { ex: [-0.15, 0.7, s * 0.5], d: 0,
      desc: `Frame cover under the seat skirt with the model name in a shallow dish and a moulded wedge recess; ${s > 0 ? 'covers the battery, fuse box and tool kit, and wraps over the silencer front' : 'covers the CDI, regulator and airbox side'}.`, mat: 'Polypropylene', kg: 0.3 });
  }

  // ════════════════ FRONT FENDER (mounted under the lower triple clamp → steers) ════════════════
  const ffPts = [[1.15, 0.872, 0], [1.25, 0.893, 0], [1.35, 0.903, 0], [1.45, 0.889, 0], [1.55, 0.848, 0], [1.63, 0.803, 0], [1.69, 0.772, 0]];
  const ff = shell(ffPts, { center: D.frontAxle.toArray(), width: [0.118, 0.134, 0.14, 0.136, 0.126, 0.11, 0.09], thickness: 0.0032, crown: [0.01, 0.014, 0.016, 0.015, 0.013, 0.01, 0.008], lip: [0.018, 0.026, 0.028, 0.026, 0.02, 0.014, 0.008], lipWidth: 0.16, material: mat.fenderBlack });
  const ffG = G('frontFender', ff);
  // fender mounting bolts (4, into the lower clamp) and the round amber side reflectors on the fork-guard tabs
  for (const s of [-1, 1]) for (const x of [1.17, 1.215]) { const bt = bolt({ d: 0.006, len: 0.012, head: 'flange' }); bt.rotation.x = -Math.PI / 2; bt.position.set(x, 0.887, s * 0.035); ffG.add(bt); }
  worldTo(ffG, steer);
  part('front_fender', 'Front fender (high mount)', 'bodywork', ffG, { parent: steer, ex: [0.75, 0.3, 0], d: 0.02, desc: 'High fender bolted under the lower triple clamp — clears mud on the 21" wheel.', mat: 'Polypropylene', kg: 0.45 });

  // ════════════════ HEADLIGHT COWL (headlamp housing 451A) ════════════════
  // CGI: tall housing leaning back — front edge vertical at x≈1.25–1.27 from 0.93 to 1.085 m, then a long
  // sloped hood back up to (1.08, 1.195); rear edge in front of the fork tubes (1.205,0.905)→(1.085,1.195).
  const cf = curveFn([[0.9, 1.205], [0.93, 1.24], [0.97, 1.258], [1.03, 1.257], [1.085, 1.266], [1.12, 1.215], [1.16, 1.15], [1.19, 1.095]]);
  const cb = curveFn([[0.9, 1.19], [0.98, 1.168], [1.07, 1.148], [1.17, 1.102], [1.19, 1.085]]);
  // Plan section (reference photos 1 & 3): NOT a rounded box but a faceted mask — flat front face around the
  // lamp, chamfered corners, flat side planes sweeping back to the fork, a narrow V-chin below the lamp and
  // wide "ears" at the top either side of the visor that overhangs the lens.
  const Wf = curveFn([[0.9, 0.034], [0.935, 0.062], [0.975, 0.094], [1.06, 0.102], [1.1, 0.13], [1.14, 0.152], [1.175, 0.148], [1.195, 0.13]]);
  const Wr = curveFn([[0.9, 0.055], [0.98, 0.092], [1.08, 0.108], [1.14, 0.118], [1.195, 0.11]]);
  const lerp2 = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
  // right half of the plan polyline [x, z] from the face (at z = z0) round the front corner to the rear edge
  const cowlHalf = (y, z0 = 0, nFace = 4) => {
    const f = cf(y), bk = Math.min(cb(y), f - 0.006), wf = Wf(y), wr = Wr(y), ch = Math.min(0.014, (f - bk) * 0.3);
    const segs = [[[f, z0], [f, wf - ch], nFace], [[f, wf - ch], [f - ch, wf], 2], [[f - ch, wf], [bk + (f - bk) * 0.45, (wf + wr) / 2 + 0.006], 4], [[bk + (f - bk) * 0.45, (wf + wr) / 2 + 0.006], [bk, wr], 4]];
    const pts = [];
    for (const [a, c, n] of segs) for (let k = pts.length ? 1 : 0; k <= n; k++) pts.push(lerp2(a, c, k / n));
    return pts;
  };
  const cowlSection = (y, mode) => {
    if (mode === 'full') { const h = cowlHalf(y); return [...h.slice(1).reverse().map(([x, z]) => V(x, y, -z)), ...h.map(([x, z]) => V(x, y, z))]; }
    const h = cowlHalf(y, hlHalfW + 0.004, 1);
    return mode === 'R' ? h.map(([x, z]) => V(x, y, z)) : h.reverse().map(([x, z]) => V(x, y, -z));
  };
  const cowlPart = (y0, y1, mode, ns = 10) => { const secs = []; for (let i = 0; i <= ns; i++) secs.push(cowlSection(y0 + ((y1 - y0) * i) / ns, mode)); return shellFromSections(secs, 0.0035); };
  const hlHalfW = 0.088;
  const lowerG = cowlPart(0.9, 0.978, 'full', 6);
  const upperG = cowlPart(1.072, 1.19, 'full', 12);
  const sideR = cowlPart(0.97, 1.08, 'R', 6);
  const sideL = cowlPart(0.97, 1.08, 'L', 6);
  const cowlW = G('cowl');
  for (const [g, nm] of [[lowerG, 'cowlLower'], [upperG, 'cowlHood'], [sideR, 'cowlSideR'], [sideL, 'cowlSideL']]) cowlW.add(mesh(g, mat.bodyGloss, nm));
  // inner black liner behind the headlight opening
  const liner = roundedBox(0.012, 0.11, 0.19, 0.004, { material: mat.blackPlastic }); liner.position.set(1.2, 1.026, 0); cowlW.add(liner);
  if (colorIndex !== 5) { // silver "S" on the hood above the lamp (diagonal CGI)
    const hood = cowlW.getObjectByName('cowlHood'), em = decalPlane(cowlEmblem(), 0.04, 0.04, { segW: 10, segH: 10 });
    em.position.set(1.33, 1.21, 0); em.rotation.set(-0.96, Math.PI / 2, 0, 'YXZ'); cowlW.add(em);
    cowlW.updateMatrixWorld(true);
    em.conformTo(hood, { dir: [-0.574, -0.819, 0], offset: 0.0012, maxDist: 0.3 });
  }
  worldTo(cowlW, steer);
  part('headlight_cowl', 'Headlight housing (cowl)', 'bodywork', cowlW, { parent: steer, ex: [0.85, 0.55, 0], d: 0.02, desc: 'Tall fork-mounted headlamp housing with the hood sloping back over the instruments; frames the rectangular H4 headlight and carries the front indicators.', mat: 'ABS', kg: 0.55 });
  const hl = headlight({ shape: 'rect', w: 0.17, h: 0.098, depth: 0.08, shellMaterial: mat.blackPlastic });
  hl.position.set(1.246, 1.026, 0); hl.rotation.z = -0.04;
  worldTo(hl, steer);
  part('headlight', 'Headlight (H4 60/55 W)', 'electrical', hl, { parent: steer, ex: [1.05, 0.4, 0], d: 0.05, desc: 'Rectangular halogen H4 headlight, 60/55 W, with the position lamp.', mat: 'Glass lens, steel reflector', kg: 0.7, spec: specs?.electrical?.headlight ?? '12 V 60/55 W H4' });
  const hlb = new THREE.Group();
  for (const s of [-1, 1]) {
    hlb.add(bentTube([[1.19, 0.935, s * 0.07], [1.15, 0.925, s * 0.095], [1.115, 0.905, s * 0.098]], 0.005, { material: M.blackSteel }));
    hlb.add(bentTube([[1.14, 1.16, s * 0.08], [1.09, 1.12, s * 0.094], [1.06, 1.095, s * 0.094]], 0.005, { material: M.blackSteel }));
  }
  worldTo(hlb, steer);
  part('headlight_bracket', 'Headlight / cowl stays', 'bodywork', hlb, { parent: steer, ex: [0.6, 0.5, 0], d: 0.05, desc: 'Steel stays tying the housing to the fork tubes and the upper clamp.', mat: 'Steel rod', kg: 0.25 });

  // ════════════════ REAR FENDER, TAIL-LIGHT STAY, PLATE HANGER (474A) ════════════════
  // CGI: the fender proper is a slim black blade under the tail — top line (0.04, 0.95) → (−0.13, 0.958) →
  // (−0.365, 0.902), shallow 20–25 mm skirts; the moulded tail-light stay rides on top of it up to the lamp
  // (−0.28, 1.01), and the plate hanger drops from a stubby tip block at (−0.42…−0.33, 0.84…0.875).
  const rfPts = [[0.17, 0.885, 0], [0.04, 0.938, 0], [-0.08, 0.957, 0], [-0.17, 0.95, 0], [-0.27, 0.928, 0], [-0.365, 0.902, 0]];
  const rf = shell(rfPts, { width: [0.15, 0.158, 0.15, 0.135, 0.12, 0.105], thickness: 0.003, crown: 0.012, lip: [0.02, 0.026, 0.026, 0.024, 0.022, 0.02], lipWidth: 0.42, up: [0, 1, 0], material: mat.rearFender });
  // CGI: glossy flanks close the tail between the seat and the lamp stay, behind the grab handles
  const flTop = [[0.1, 0.884], [0.05, 0.91], [0.01, 0.932], [-0.05, 0.952], [-0.1, 0.956], [-0.15, 0.95]], flBot = [[0.105, 0.864], [0.06, 0.87], [0.02, 0.881], [-0.04, 0.9], [-0.09, 0.917], [-0.145, 0.938]];
  const flank = mesh(panelGeometry([...flTop].reverse(), [...flBot].reverse(), (x, y, t) => 0.1025 - 0.03 * smooth(0.6, 1, t) - 0.024 * smooth(-0.06, -0.15, x), { thickness: 0.0025, nu: 20, nv: 8 }), mat.rearFender, 'flank');
  const rfG = G('rearFender', rf, flank, mirrorZ(flank.clone()));
  part('rear_fender', 'Rear fender', 'bodywork', rfG, { ex: [-0.6, 0.75, 0], d: 0.02, desc: 'Long black rear fender bolted to the seat rails; carries the tail-light stay and the plate hanger.', mat: 'Polypropylene', kg: 0.7 });
  const inner = shell([[0.36, 0.69, 0], [0.24, 0.74, 0], [0.11, 0.79, 0]], { width: 0.14, thickness: 0.003, crown: 0.02, lip: 0.006, up: [0, 1, 0], material: mat.satinBlack });
  part('rear_inner_fender', 'Inner rear mudguard', 'bodywork', inner, { ex: [-0.35, 0.55, 0], d: 0.04, desc: 'Splash guard keeping wheel spray off the airbox and shock.', mat: 'Polypropylene', kg: 0.2 });
  // tail-light stay: tapered moulded box riding on the fender, rising rearward to the lamp
  // (CGI top edge (−0.13, 0.965) → (−0.24, 1.0) → (−0.28, 1.01); bottom on the fender top line)
  const stay = G('tailStayMoulding');
  stay.add(rectTube([[-0.1, 0.958, 0], [-0.2, 0.97, 0], [-0.262, 0.984, 0]], 0.07, 0.026, { bendRadius: 0.08, material: mat.blackPlastic, scaleW: (t) => 1.0 + 0.25 * t, scaleH: (t) => 0.6 + 1.25 * t, up: [0, 1, 0] }));
  const lampSeat = roundedBox(0.03, 0.074, 0.098, 0.008, { material: mat.blackPlastic }); lampSeat.position.set(-0.265, 0.976, 0); stay.add(lampSeat);
  const ph = G('plateHanger');
  // CGI: moulded blade from the fender tip (−0.285, 0.885) raked back to its foot (−0.41, 0.652), with the plate-lamp hood
  // reaching back to x −0.42 at y 0.86; the plate lies on the rear face, y 0.70–0.81
  const blade = plate([[-0.285, 0.889], [-0.284, 0.815], [-0.302, 0.77], [-0.355, 0.668], [-0.376, 0.654], [-0.412, 0.65], [-0.396, 0.672], [-0.35, 0.768], [-0.343, 0.81], [-0.345, 0.846], [-0.42, 0.846], [-0.421, 0.872], [-0.345, 0.881]], 0.07,
    { bevel: 0.006, material: mat.blackPlastic });
  ph.add(blade); // plate() is centred on z = 0
  // shallow vertical rib pockets on the outer faces (moulding detail)
  for (const s of [1, -1]) { const rp = plate([[-0.298, 0.865], [-0.298, 0.818], [-0.314, 0.778], [-0.36, 0.688], [-0.373, 0.69], [-0.337, 0.768], [-0.33, 0.812], [-0.332, 0.865]], 0.002, { bevel: 0.0005, material: mat.satinBlack }); rp.position.z = s * 0.0355; ph.add(rp); }
  const np = numberPlate({ w: 0.17, h: 0.11, text: null, material: new THREE.MeshStandardMaterial({ color: 0xd9d9d6, roughness: 0.35, metalness: 0.6 }) });
  np.position.set(-0.374, 0.748, 0); np.rotation.z = -0.45;
  ph.add(np);
  const refl = roundedBox(0.006, 0.026, 0.07, 0.003, { material: mat.reflectorRed }); refl.position.set(-0.349, 0.824, 0); ph.add(refl);
  part('license_plate_bracket', 'Number-plate hanger, lamp & reflector', 'bodywork', G('tailStay', stay, ph), { ex: [-0.85, 0.5, 0], d: 0.05, desc: 'Moulded tail-light stay and the plate hanger with licence lamp and rear reflector, bolted under the tail.', mat: 'Polypropylene', kg: 0.35 });

  // ════════════════ GRAB HANDLES (loops on the seat rails) ════════════════
  const gh = new THREE.Group();
  for (const s of [-1, 1]) {
    gh.add(bentTube([[0.08, 0.868, s * 0.098], [0.075, 0.875, s * 0.112], [0.02, 0.958, s * 0.12], [-0.11, 0.966, s * 0.118], [-0.14, 0.912, s * 0.1], [-0.14, 0.905, s * 0.085]], 0.0085, { bendRadius: [0.02, 0.03, 0.03, 0.03, 0.02], material: mat.frameSatin }));
    for (const x of [0.078, -0.14]) { const bt = bolt({ d: 0.008, len: 0.02, head: 'flange' }); bt.position.set(x, x > 0 ? 0.866 : 0.903, s * 0.125); if (s < 0) bt.rotation.y = Math.PI; gh.add(bt); }
  }
  part('rear_rack', 'Grab handles', 'bodywork', gh, { ex: [-0.45, 1.0, 0], d: 0.02, desc: 'Tubular passenger grab loops bolted to the seat rails either side of the tail.', mat: 'Steel tube, black', kg: 0.9 });

  return { tank, tankTop };
}
