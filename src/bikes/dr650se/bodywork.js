// DR650SE bodywork, rebuilt against the calibrated 2027 side-view CGI (scales.json, 0.9129 px/mm) and the
// fiche drawings (420A tank, 445A frame covers, 451A front fender / headlamp housing, 474A rear fender, 505A seat):
// exact-silhouette lofts (tank, seat), thin rolled-edge shells (tank shrouds, side covers, cowl, fenders),
// tail-light stay, plate hanger, grab handles, folding pillion pegs.
import * as THREE from 'three';
import { shell, decalPlane, bentTube, rectTube, roundedBox, plate, lathe, latheGeometry, mirrorZ, roundedHull, numberPlate, bolt, headlight, tube } from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V, G, at, mesh, worldTo, panelGeometry, DEG, clamp } from './util.js';
import { curveFn, sideLoft, shellFromSections, mergeToMesh } from './shapes.js';
import { shroudDecal, sideCoverDecal, seatDecal, tankEmblem } from './graphics.js';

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
  const tankTop = curveFn([[0.675, 0.93], [0.72, 0.995], [0.79, 1.043], [0.877, 1.064], [0.935, 1.054], [0.975, 1.026], [1.015, 0.99], [1.048, 0.95]]);
  const tankBot = curveFn([[0.675, 0.885], [0.75, 0.86], [0.85, 0.838], [0.95, 0.845], [1.02, 0.875], [1.048, 0.915]]);
  const tankW = curveFn([[0.675, 0.06], [0.74, 0.118], [0.84, 0.156], [0.92, 0.158], [0.99, 0.13], [1.048, 0.075]]);
  const tank = sideLoft({ x0: 0.675, x1: 1.048, top: tankTop, bottom: tankBot, halfW: (x, v) => tankW(x) * (1 - 0.34 * v * v * v) * (0.9 + 0.1 * Math.sin(Math.PI * Math.min(1, v * 1.2))),
    nTop: 2.1, nBot: 3.6, stations: 60, ring: 64, endLen: [0.05, 0.05] }, mat.tank, 'tank');
  // tank emblem (small S on the upper flank, ahead of the knee area)
  const tG = G('tankAssy', tank);
  tank.updateMatrixWorld(true);
  for (const s of [1, -1]) {
    const em = decalPlane(tankEmblem(scheme, colorIndex), 0.045, 0.045, { segW: 6, segH: 6 });
    em.position.set(0.93, 1.03, s * 0.2); if (s < 0) em.rotation.y = Math.PI;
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
  // Outline from the CGI: upper seam (0.79,1.0)→(0.96,1.005), front edge down past the fork to a lower lobe
  // that runs down the front of the oil cooler, raked with the fork, to (1.09, 0.625) (it hides the downtube);
  // bottom edge ≈0.76 m; rear edge tucks under the seat nose.
  const shroudTop = [[0.64, 0.812], [0.71, 0.93], [0.79, 0.996], [0.88, 1.012], [0.955, 1.006], [1.02, 0.962], [1.075, 0.895], [1.11, 0.825], [1.135, 0.75], [1.125, 0.685], [1.1, 0.628]];
  const shroudBot = [[0.632, 0.8], [0.7, 0.775], [0.8, 0.764], [0.92, 0.76], [1.0, 0.758], [1.045, 0.752], [1.068, 0.73], [1.074, 0.69], [1.08, 0.645], [1.092, 0.626], [1.1, 0.624]];
  const rcT = new THREE.Raycaster();
  const tankZ = (x, y) => { rcT.set(V(x, y, 0.6), V(0, 0, -1)); rcT.far = 0.6; const h = rcT.intersectObject(tank, false)[0]; return h ? h.point.z : null; };
  const shZ = (x, y, t) => {
    // soft ramps (softplus) instead of max(0,·) kinks: a C¹ surface, so reflections and the conformed graphic stay clean
    const sp = (u, w = 0.018) => w * Math.log1p(Math.exp(u / w));
    const base = 0.168 + 0.012 * Math.sin(Math.PI * t) - 0.35 * sp(x - 1.05) - 0.1 * sp(0.82 - y) - 0.08 * sp(0.72 - x);
    const tz = tankZ(x, y);
    if (tz === null) return base;
    const k = smooth(0.55, 1, t);
    // hug the tank flank, but never dive more than 70 mm inside the base surface where the tank curves away (front lip,
    // narrow rear) — that dive made a crease which tore the conformed graphic; 9 mm clear of the tank skin
    const tzS = Math.max(tz, base - 0.07);
    return Math.max(base * (1 - k) + (tzS + 0.009) * k, tz + 0.009);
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
    // two mounting bolts with rubber grommets
    for (const [x, y] of [[0.69, 0.8], [1.1, 0.745]]) {
      const bt = bolt({ d: 0.006, len: 0.012, head: 'flange' }); bt.position.set(x, y, s * (shZ(x, y, 0.1) + 0.001)); if (s < 0) bt.rotation.y = Math.PI; sg.add(bt);
    }
    part(`tank_shroud_${side}`, `Tank shroud with graphic, ${side}`, 'bodywork', sg, { ex: [0.1, 0.95, s * 0.55], d: 0,
      desc: `Moulded side shroud over the tank flank${s < 0 ? ' and the oil cooler' : ''}, carrying the DR graphic; two grommeted bolts.`, mat: 'Polypropylene, decal', kg: 0.35 });
  }

  // ════════════════ SEAT ════════════════
  // CGI: rear end (0.03–0.06, 0.935–0.958), lowest point ≈0.905 at x 0.50, nose climbs the tank to (0.80, 1.05).
  const seatTop = curveFn([[0.025, 0.93], [0.06, 0.957], [0.14, 0.956], [0.32, 0.93], [0.5, 0.905], [0.6, 0.916], [0.68, 0.958], [0.745, 1.014], [0.79, 1.044], [0.808, 1.05]]);
  const seatBot = curveFn([[0.025, 0.9], [0.08, 0.875], [0.3, 0.858], [0.5, 0.838], [0.6, 0.848], [0.68, 0.915], [0.75, 0.985], [0.808, 1.03]]);
  const seatW = curveFn([[0.025, 0.098], [0.1, 0.108], [0.25, 0.124], [0.45, 0.138], [0.57, 0.135], [0.66, 0.112], [0.74, 0.075], [0.808, 0.045]]);
  const seat = sideLoft({ x0: 0.025, x1: 0.808, top: seatTop, bottom: seatBot, halfW: (x, v) => seatW(x) * (0.93 + 0.07 * Math.sin(Math.PI * clamp(v * 1.15, 0, 1))), nTop: 3.2, nBot: 6,
    stations: 64, ring: 56, endLen: [0.035, 0.045] }, mat.seat, 'seat');
  const seamPts = (s) => { const pts = []; for (let i = 0; i <= 28; i++) { const x = 0.05 + (0.74 * i) / 28; pts.push([x, seatTop(x) - 0.016 - 0.01 * smooth(0.6, 0.8, x), s * (seatW(x) * 0.985 - 0.004)]); } return pts; };
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.5 });
  const seamR = tube(seamPts(1), 0.0018, { material: seamMat, radial: 6 }), seamL = tube(seamPts(-1), 0.0018, { material: seamMat, radial: 6 });
  const base = sideLoft({ x0: 0.04, x1: 0.78, top: (x) => seatBot(x) + 0.012, bottom: (x) => seatBot(x) - 0.006, halfW: (x) => seatW(x) * 0.9, nTop: 6, nBot: 6, stations: 30, ring: 24, endLen: [0.02, 0.02] }, mat.blackPlastic, 'seatBase');
  const seatG = G('seatAssy', seat, base, seamR, seamL);
  if (seatDecal) {
    for (const s of [1, -1]) {
      const sd = seatDecal(colorIndex, scheme);
      if (!sd) break;
      const dp = decalPlane(sd, 0.2, 0.05, { segW: 20, segH: 4 });
      dp.position.set(0.24, 0.895, s * 0.2); if (s < 0) dp.rotation.y = Math.PI;
      seatG.add(dp); seat.updateMatrixWorld(true); dp.updateMatrixWorld(true);
      conformClip(dp, seat, { dir: [0, 0, -s], offset: 0.0008, maxDist: 0.2 });
    }
  }
  part('seat', 'Seat', 'bodywork', seatG, { ex: [-0.15, 1.15, 0], d: 0,
    desc: 'Long flat dual seat (885 mm seat height): moulded PP base, PU foam, grained vinyl cover with welted seams; latched at the rear, hooked over the tank at the front.', mat: 'PU foam, vinyl cover, PP base', kg: 2.6, spec: `${specs?.chassis?.seat_height_mm ?? 885} mm seat height` });

  // ════════════════ SIDE COVERS (frame covers 445A) ════════════════
  // CGI: top edge 0.876 → 0.84 under the seat, front edge at x≈0.585. The REAR edge is not vertical: it leaves the
  // seat at (0.03, 0.876), drops to the silencer's heat cover at (0.0, 0.815) and then runs diagonally down-forward
  // ACROSS the silencer to the lowest corner (0.14, 0.625) — the silencer's lower half, its front cone and the
  // mid-pipe show below that edge. The bottom edge then rises to (0.585, 0.75). Over the silencer the right cover
  // flares outward as a smooth ramp toward that rear edge (no bulge); the left one (no silencer) stays nearly flat.
  const scTop = [[0.03, 0.876], [0.15, 0.868], [0.32, 0.857], [0.47, 0.847], [0.585, 0.84]];
  const scBot = [[0.0, 0.815], [0.035, 0.768], [0.08, 0.7], [0.122, 0.64], [0.15, 0.626], [0.2, 0.628], [0.29, 0.644], [0.4, 0.677], [0.5, 0.712], [0.585, 0.75]];
  const scZs = (flare) => (x, y, t) => 0.122 + 0.016 * Math.sin(Math.PI * t) + 0.006 * Math.sin(Math.PI * clamp(x / 0.6, 0, 1))
    + flare * (1 - smooth(0.0, 0.26, x)) * (1 - 0.75 * smooth(0.55, 1, t)) - 0.03 * smooth(0.5, 0.6, x) * (1 - t);
  const scZ = scZs(0.058), scZL = scZs(0.008);
  const scGeo = panelGeometry(scTop, scBot, scZ, { thickness: 0.003, nu: 52, nv: 16, edgeRound: 0.0025 });
  const scGeoL = panelGeometry(scTop, scBot, scZL, { thickness: 0.003, nu: 52, nv: 16, edgeRound: 0.0025 });
  // moulded vent recess at the lower front (dark inset)
  const ventGeo = panelGeometry([[0.4, 0.795], [0.47, 0.79], [0.545, 0.79]], [[0.42, 0.762], [0.49, 0.758], [0.545, 0.768]], (x, y, t) => scZ(x, y, 0.3) - 0.006, { thickness: 0.002, nu: 10, nv: 4 });
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left';
    let m = mesh(s > 0 ? scGeo : scGeoL, mat.sideCover, 'sideCover');
    if (s < 0) m = mirrorZ(m);
    let vent = mesh(ventGeo, mat.satinBlack, 'vent'); if (s < 0) vent = mirrorZ(vent);
    const dp = decalPlane(sideCoverDecal(colorIndex, scheme), 0.3, 0.1125, { segW: 30, segH: 10 });
    dp.position.set(0.22, 0.81, s * 0.25); if (s < 0) dp.rotation.y = Math.PI;
    const g = G('sideCover', m, vent, dp);
    m.updateMatrixWorld(true); dp.updateMatrixWorld(true);
    conformClip(dp, m, { dir: [0, 0, -s], offset: 0.0022, maxDist: 0.2 }); // projected along z: on the steep front lobe a 0.7 mm lift z-fought
    for (const [x, y] of [[0.07, 0.79], [0.56, 0.77], [0.3, 0.845]]) {
      const bt = bolt({ d: 0.006, len: 0.012, head: 'flange' }); bt.position.set(x, y, s * ((s > 0 ? scZ : scZL)(x, y, 0.5) + 0.002)); if (s < 0) bt.rotation.y = Math.PI; g.add(bt);
    }
    part(`side_cover_${side}`, `Side cover, ${side}`, 'bodywork', g, { ex: [-0.15, 0.7, s * 0.5], d: 0,
      desc: `Frame cover under the seat with SUZUKI / model lettering and a moulded vent; ${s > 0 ? 'covers the battery, fuse box and tool kit, and wraps over the silencer front' : 'covers the CDI, regulator and airbox side'}.`, mat: 'Polypropylene', kg: 0.3 });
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
  part('rear_fender', 'Rear fender', 'bodywork', rf, { ex: [-0.6, 0.75, 0], d: 0.02, desc: 'Long black rear fender bolted to the seat rails; carries the tail-light stay and the plate hanger.', mat: 'Polypropylene', kg: 0.7 });
  const inner = shell([[0.36, 0.69, 0], [0.24, 0.74, 0], [0.11, 0.79, 0]], { width: 0.14, thickness: 0.003, crown: 0.02, lip: 0.006, up: [0, 1, 0], material: mat.satinBlack });
  part('rear_inner_fender', 'Inner rear mudguard', 'bodywork', inner, { ex: [-0.35, 0.55, 0], d: 0.04, desc: 'Splash guard keeping wheel spray off the airbox and shock.', mat: 'Polypropylene', kg: 0.2 });
  // tail-light stay: tapered moulded box riding on the fender, rising rearward to the lamp
  // (CGI top edge (−0.13, 0.965) → (−0.24, 1.0) → (−0.28, 1.01); bottom on the fender top line)
  const stay = G('tailStayMoulding');
  stay.add(rectTube([[-0.1, 0.958, 0], [-0.2, 0.97, 0], [-0.262, 0.984, 0]], 0.07, 0.026, { bendRadius: 0.08, material: mat.blackPlastic, scaleW: (t) => 1.0 + 0.25 * t, scaleH: (t) => 0.6 + 1.25 * t, up: [0, 1, 0] }));
  const lampSeat = roundedBox(0.03, 0.074, 0.098, 0.008, { material: mat.blackPlastic }); lampSeat.position.set(-0.265, 0.976, 0); stay.add(lampSeat);
  const ph = G('plateHanger');
  // CGI: one broad moulded blade, not a thin strut — ≈130 mm deep (side view) under the fender tip, tapering to
  // ≈40 mm at its foot (−0.40, 0.655); ≈70 mm wide, with the plate on its rear face and the plate lamp on top
  const blade = plate([[-0.29, 0.889], [-0.297, 0.85], [-0.33, 0.78], [-0.365, 0.705], [-0.382, 0.66], [-0.405, 0.65], [-0.425, 0.662], [-0.423, 0.76], [-0.428, 0.85], [-0.418, 0.884]], 0.07,
    { bevel: 0.006, material: mat.blackPlastic });
  ph.add(blade); // plate() is centred on z = 0
  // shallow vertical rib pockets on the outer faces (moulding detail)
  for (const s of [1, -1]) { const rp = plate([[-0.335, 0.83], [-0.365, 0.76], [-0.39, 0.7], [-0.405, 0.7], [-0.405, 0.83]], 0.002, { bevel: 0.0005, material: mat.satinBlack }); rp.position.z = s * 0.0355; ph.add(rp); }
  const tip = roundedBox(0.03, 0.022, 0.06, 0.006, { material: mat.blackPlastic }); tip.position.set(-0.42, 0.878, 0); ph.add(tip); // plate-lamp hood
  const np = numberPlate({ w: 0.17, h: 0.11, text: null, material: new THREE.MeshStandardMaterial({ color: 0xd9d9d6, roughness: 0.35, metalness: 0.6 }) });
  np.position.set(-0.44, 0.75, 0); np.rotation.z = -0.45;
  ph.add(np);
  const refl = roundedBox(0.006, 0.035, 0.07, 0.003, { material: mat.reflectorRed }); refl.position.set(-0.405, 0.672, 0); refl.rotation.z = -0.4; ph.add(refl);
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
