// ─────────────────────────────────────────────────────────────────────────────
// Parametric aftermarket exhaust generator (slip-on can, full system, header-only, straight pipe).
//
//   buildCanister(vis, { badgeSign })            → THREE.Group in CAN space: +X = gas flow (inlet sleeve at x = 0,
//                                                   outlet at x = userData.length), +Y up, badge on ±Z
//   buildExhaustSystem(vis, slot, { label })     → { objects: [{ id, name, object, replaces }], hide: [partIds], notes: [] }
//                                                   objects are in BIKE-ROOT space (parent them to model.root)
//
// `vis` = exhaustVisualSpec(option) (./visual.js); `slot` = the runtime exhaust slot (src/config/slots.js:
// { cans:[{side, headerExit:{pos,dir}, canMount:{pos,dir,up}, stockNodes}], headerNodes, linkNodes,
//   headerPaths:[{partId, points, kind:'header'|'link', side}], ports }).
// Canister shapes: round / oval / hex (rounded) with optional conical taper or reverse cone; end caps: cone
// (stainless), cast / CNC, slanted carbon, SuperTrapp-style disc stack with N discs, spark-arrestor screen;
// rivet rings, strap clamp + mounting tab, text badge (brand name in a neutral font, no trademark artwork;
// virtual references: a blank engraved plate, the "virtual" marking is UI-only).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { GeoBuilder, circlePoints, filletPolygon, samplePolygon, superellipsePoints, sweepGeometry, latheGeometry } from '../primitives.js';
import { exhaustMaterial, capMaterial, discMaterial, screenMaterial, bracketMat, carbonMaterial, badgeMaterial, blankPlateMaterial, heatTint } from './materials.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const RING = 48;
const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };

// ── 2D section profiles (x = lateral, y = up), all RING points, CCW, starting at +x ──
function profile(shape, W, H) {
  if (shape === 'oval') return superellipsePoints(2 * W, 2 * H, 2.2, RING);
  if (shape === 'hex') {
    // flat faces on the sides (outward face carries the badge), rounded corners
    const pts = [];
    for (let k = 0; k < 6; k++) { const a = (-30 + 60 * k) * Math.PI / 180; pts.push(new THREE.Vector2((W / Math.cos(Math.PI / 6)) * Math.cos(a), H * Math.sin(a))); }
    const f = filletPolygon(pts, Math.min(W, H) * 0.28, 6);
    const ring = samplePolygon(f, RING);
    // rotate start to +x
    let i0 = 0, best = -Infinity;
    ring.forEach((p, i) => { const s = p.x - Math.abs(p.y) * 4; if (s > best) { best = s; i0 = i; } });
    return ring.slice(i0).concat(ring.slice(0, i0));
  }
  return circlePoints(1, RING).map((p) => new THREE.Vector2(p.x * W, p.y * H));
}
/** max lateral half-width of a closed 2D ring at height y */
function halfWidthAt(ring, y) {
  let best = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) { const t = (y - a.y) / (b.y - a.y); best = Math.max(best, a.x + t * (b.x - a.x)); }
  }
  return best;
}

/** grid through rings of 3D points with outward normals (+ optional per-ring colours) */
function ringsGeo(rings, colors = null) {
  const c0 = rings[0].reduce((a, p) => a.add(p), V3()).divideScalar(rings[0].length);
  const c1 = rings[1].reduce((a, p) => a.add(p), V3()).divideScalar(rings[1].length);
  const n = V3();
  const r = rings[0];
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; n.x += (p.y - q.y) * (p.z + q.z); n.y += (p.z - q.z) * (p.x + q.x); n.z += (p.x - q.x) * (p.y + q.y); }
  const auto = n.dot(c1.sub(c0)) > 0;
  return new GeoBuilder().grid(rings, { closedV: true, flip: auto, colors }).build();
}
const ringAt = (prof, x, s = 1, dy = 0, slant = 0, H = 1) => prof.map((p) => V3(x + slant * (p.y / H), p.y * s + dy, p.x * s));

/**
 * Canister in CAN space. @param vis exhaustVisualSpec() @param {{badgeSign?:1|-1, label?:string}} o
 */
export function buildCanister(vis, o = {}) {
  const badgeSign = o.badgeSign ?? 1;
  const C = vis.canister, E = vis.endCap;
  const R = C.od / 2;
  const H = R, W = C.shape === 'oval' ? (C.minor ? C.minor / 2 : R * 0.74) : R;
  const prof = profile(C.shape, W, H);
  const rp = Math.max(0.017, (vis.header.od / 2) * 1.04);
  const ro = Math.max(0.012, Math.min(R * 0.55, (E.outletD || 0.04) / 2));
  const sleeveL = 0.07;
  const frontL = Math.min(R * 1.1, C.length * 0.2);
  const rearL = E.type === 'cone' ? R * 0.55 : E.type === 'carbon' ? R * 0.42 : E.type === 'disc-stack' ? 0.008 : 0.025;
  const x0 = sleeveL + frontL, x1 = sleeveL + C.length - rearL;
  const g = new THREE.Group(); g.name = 'canister';
  const bodyMat = exhaustMaterial(C.material);
  const isTi = C.material === 'titanium';
  const taper = Math.abs(C.taper || 0);
  const sOf = (t) => 1 - taper * (1 - t);

  // body
  const nb = 18, rings = [], cols = [];
  for (let i = 0; i <= nb; i++) {
    const t = i / nb, x = x0 + (x1 - x0) * t;
    rings.push(ringAt(prof, x, sOf(t)));
    if (isTi) cols.push(heatTint(Math.min(1, 0.55 + t * 1.6), 'titanium'));
  }
  let bm = bodyMat;
  if (C.material === 'carbon') bm = carbonMaterial([Math.max(4, Math.round((TAU * R) / 0.03)), Math.max(6, Math.round((x1 - x0) / 0.03))]);
  g.add(mesh(ringsGeo(rings, isTi ? cols : null), bm, 'body'));

  // front cap (cone to the inlet sleeve)
  const capMat = capMaterial(E.type === 'carbon' ? 'carbon' : E.type === 'cnc' ? 'cnc' : 'cast');
  const frontMat = isTi ? bodyMat : (C.material === 'carbon' ? capMaterial('cnc') : capMat);
  const circ = circlePoints(1, RING).map((p) => new THREE.Vector2(p.x * rp, p.y * rp));
  const fr = [], fc = [];
  const s0 = sOf(0);
  for (let k = 0; k <= 8; k++) {
    const t = k / 8, e = 1 - (1 - t) * (1 - t);
    const x = sleeveL + frontL * t;
    fr.push(prof.map((p, i) => V3(x, circ[i].y + (p.y * s0 - circ[i].y) * e, circ[i].x + (p.x * s0 - circ[i].x) * e)));
    if (isTi) fc.push(heatTint(0.15 + t * 0.4, 'titanium'));
  }
  g.add(mesh(ringsGeo(fr, isTi ? fc : null), frontMat, 'frontCap'));
  // inlet sleeve (slips over the link pipe)
  const sleeve = new THREE.CylinderGeometry(rp, rp, sleeveL + frontL * 0.3, 32, 1, true).rotateZ(-Math.PI / 2);
  sleeve.translate((sleeveL + frontL * 0.3) / 2, 0, 0);
  g.add(mesh(sleeve, isTi ? exhaustMaterial('stainless-polished') : exhaustMaterial('stainless-polished'), 'inletSleeve'));
  const lip = new THREE.TorusGeometry(rp, 0.0022, 8, 32).rotateY(Math.PI / 2); lip.translate(0.004, 0, 0);
  g.add(mesh(lip, exhaustMaterial('stainless-polished'), 'inletLip'));

  // rear cap
  const s1 = sOf(1);
  let outletX = x1;
  if (E.type === 'cone') {
    const rr = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, e = t * t;
      rr.push(prof.map((p) => { const ang = Math.atan2(p.y, p.x); return V3(x1 + rearL * t, p.y * s1 + (Math.sin(ang) * ro - p.y * s1) * e, p.x * s1 + (Math.cos(ang) * ro - p.x * s1) * e); }));
    }
    g.add(mesh(ringsGeo(rr), capMat, 'rearCap'));
    outletX = x1 + rearL;
  } else if (E.type === 'carbon') {
    // slanted carbon end cap (longer at the top), flat end face
    const slant = R * 0.5;
    const cm = carbonMaterial([Math.max(4, Math.round((TAU * R) / 0.03)), 3]);
    const rr = [ringAt(prof, x1, s1), ringAt(prof, x1 + rearL * 0.5, s1 * 0.98, 0, slant * 0.5, H), ringAt(prof, x1 + rearL, s1 * 0.94, 0, slant, H)];
    g.add(mesh(ringsGeo(rr), cm, 'rearCap'));
    const gb = new GeoBuilder();
    const last = rr[2];
    gb.cap(last, prof.map((p) => new THREE.Vector2(p.x, p.y)), V3(1, 0, -0).normalize());
    g.add(mesh(gb.build(), cm, 'rearFace'));
    outletX = x1 + rearL + slant * 0.0;
  } else if (E.type === 'disc-stack') {
    // SuperTrapp / White Bros: N stainless discs on through-bolts at the rear, end plate + centre nut
    const n = Math.max(1, E.discs | 0), t = 0.0012, gap = 0.0024;
    const dprof = profile(C.shape, W * s1 * 1.03, H * s1 * 1.03);
    const gb = new GeoBuilder();
    for (let i = 0; i < n; i++) {
      const x = x1 + 0.004 + i * (t + gap);
      const ra = ringAt(dprof, x, 1), rb = ringAt(dprof, x + t, 1);
      gb.add(ringsGeo([ra, rb]));
      gb.cap(ra, dprof.map((p) => new THREE.Vector2(-p.x, p.y)), V3(-1, 0, 0));
      gb.cap(rb, dprof.map((p) => new THREE.Vector2(p.x, p.y)), V3(1, 0, 0));
    }
    g.add(mesh(gb.build(), discMaterial(), 'discStack'));
    const endX = x1 + 0.004 + n * (t + gap) + 0.002;
    const ep = profile(C.shape, W * s1 * 1.06, H * s1 * 1.06);
    const plate = new GeoBuilder();
    const pa = ringAt(ep, endX, 1), pb = ringAt(ep, endX + 0.003, 1);
    plate.add(ringsGeo([pa, pb]));
    plate.cap(pa, ep.map((p) => new THREE.Vector2(-p.x, p.y)), V3(-1, 0, 0));
    plate.cap(pb, ep.map((p) => new THREE.Vector2(p.x, p.y)), V3(1, 0, 0));
    g.add(mesh(plate.build(), capMaterial('cnc'), 'endPlate'));
    // through-bolts + centre nut
    const bolts = new GeoBuilder();
    const bolt = new THREE.CylinderGeometry(0.0028, 0.0028, endX - x1 + 0.01, 10).rotateZ(-Math.PI / 2);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; bolts.add(bolt, new THREE.Matrix4().makeTranslation((x1 + endX) / 2 + 0.004, Math.sin(a) * H * s1 * 0.72, Math.cos(a) * W * s1 * 0.72)); }
    bolts.add(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 6).rotateZ(-Math.PI / 2), new THREE.Matrix4().makeTranslation(endX + 0.007, 0, 0));
    g.add(mesh(bolts.build(), exhaustMaterial('stainless-polished'), 'discBolts'));
    outletX = endX + 0.011;
  } else {
    // cast / CNC flat cap with a slight chamfer
    const rr = [ringAt(prof, x1, s1), ringAt(prof, x1 + rearL * 0.6, s1 * 0.97), ringAt(prof, x1 + rearL, s1 * 0.9)];
    g.add(mesh(ringsGeo(rr), capMat, 'rearCap'));
    const face = new GeoBuilder();
    face.cap(rr[2], prof.map((p) => new THREE.Vector2(p.x * s1 * 0.9, p.y * s1 * 0.9)), V3(1, 0, 0));
    g.add(mesh(face.build(), capMat, 'rearFace'));
    // CNC cap bolts
    const bolts = new GeoBuilder();
    const head = new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 6).rotateZ(-Math.PI / 2);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; bolts.add(head, new THREE.Matrix4().makeTranslation(x1 + rearL + 0.0015, Math.sin(a) * H * s1 * 0.75, Math.cos(a) * W * s1 * 0.75)); }
    g.add(mesh(bolts.build(), exhaustMaterial('stainless-polished'), 'capBolts'));
    outletX = x1 + rearL;
  }
  // outlet tube (except disc stack, which vents radially)
  if (E.type !== 'disc-stack') {
    const tubeL = 0.03;
    const tube = new THREE.CylinderGeometry(ro, ro, tubeL, 28, 1, true).rotateZ(-Math.PI / 2);
    tube.translate(outletX + tubeL / 2 - 0.012, 0, 0);
    g.add(mesh(tube, exhaustMaterial('stainless-polished'), 'outlet'));
    const roll = new THREE.TorusGeometry(ro, 0.0018, 8, 28).rotateY(Math.PI / 2); roll.translate(outletX + tubeL - 0.012, 0, 0);
    g.add(mesh(roll, exhaustMaterial('stainless-polished'), 'outletLip'));
    // inner darkness
    const dark = new THREE.CircleGeometry(ro * 0.98, 24).rotateY(Math.PI / 2); dark.translate(outletX - 0.01, 0, 0);
    g.add(mesh(dark, screenMaterial(), 'outletDark'));
    if (E.sparkArrestor) {
      // spark-arrestor screen: perforated cone visible in the outlet + 2 retaining screws
      const sc = latheGeometry([[0, -0.012], [ro * 0.92, 0]], { segments: 24, axis: 'y' });
      sc.rotateZ(-Math.PI / 2); sc.translate(outletX + 0.004, 0, 0);
      g.add(mesh(sc, screenMaterial(), 'sparkArrestor'));
      const sb = new GeoBuilder();
      for (const a of [0.4, 0.4 + Math.PI]) sb.add(new THREE.CylinderGeometry(0.0025, 0.0025, 0.004, 6).rotateZ(-Math.PI / 2), new THREE.Matrix4().makeTranslation(outletX + 0.003, Math.sin(a) * (ro + 0.006), Math.cos(a) * (ro + 0.006)));
      g.add(mesh(sb.build(), exhaustMaterial('stainless-polished'), 'arrestorScrews'));
    }
    outletX += tubeL - 0.012;
  }

  // rivet rings at both body seams
  const rv = new GeoBuilder();
  const rivet = new THREE.SphereGeometry(0.0022, 8, 4, 0, TAU, 0, Math.PI / 2);
  const nrv = 14;
  for (const [x, s] of [[x0 + 0.007, sOf(0.02)], [x1 - 0.007, sOf(0.98)]]) {
    for (let k = 0; k < nrv; k++) {
      const p = prof[Math.round((k / nrv) * RING) % RING];
      const pos = V3(x, p.y * s, p.x * s);
      const nrm = V3(0, p.y / (H * H), p.x / (W * W)).normalize();
      rv.add(rivet, new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), nrm), V3(1, 1, 1)));
    }
  }
  g.add(mesh(rv.build(), isTi ? exhaustMaterial('titanium-rivet') : exhaustMaterial('stainless-polished'), 'rivets'));

  // strap clamp + mounting tab (towards the subframe = +Y)
  const xs = x0 + (x1 - x0) * 0.32, ss = sOf(0.32) * 1.025;
  const band = ringsGeo([ringAt(prof, xs - 0.011, ss), ringAt(prof, xs + 0.011, ss)]);
  g.add(mesh(band, bracketMat(), 'strap'));
  const tabH = 0.045;
  const tab = new THREE.BoxGeometry(0.03, tabH, 0.005);
  tab.translate(xs, H * ss + tabH / 2 - 0.004, 0);
  const tabHole = new THREE.CylinderGeometry(0.0055, 0.0055, 0.007, 16).rotateX(Math.PI / 2);
  tabHole.translate(xs, H * ss + tabH - 0.012, 0);
  g.add(mesh(tab, bracketMat(), 'mountTab'));
  g.add(mesh(tabHole, exhaustMaterial('stainless-polished'), 'mountBush'));

  // badge (neutral text plate, curved onto the outward face); virtual references get a blank engraved plate
  if (vis.badge?.text || vis.badge?.blank) {
    const bw = Math.min(0.12, (x1 - x0) * 0.34), bh = Math.min(0.032, H * 0.55);
    const geo = new THREE.PlaneGeometry(bw, bh, 16, 2);
    if (badgeSign < 0) geo.rotateY(Math.PI); // face -Z, text still reads left-to-right from outside
    const pos = geo.attributes.position;
    const xc = x0 + (x1 - x0) * 0.6, sc = sOf(0.6);
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getY(i);
      const z = badgeSign * (halfWidthAt(prof, v / sc) * sc + 0.0011);
      pos.setXYZ(i, xc + u, v, z);
    }
    geo.computeVertexNormals();
    const light = vis.badge.plate === 'light';
    g.add(mesh(geo, vis.badge.text ? badgeMaterial(vis.badge.text, { light }) : blankPlateMaterial({ light }), vis.badge.text ? 'badge' : 'badgePlate'));
  }
  g.userData = { length: outletX, inlet: V3(0, 0, 0), outlet: V3(outletX, 0, 0), bodyRadius: R, x0, x1 };
  return g;
}

// ── pipes ──────────────────────────────────────────────────────────────────
const tintMat = (base) => exhaustMaterial(base === 'titanium' ? 'titanium' : 'stainless-tint');

/** Sweep a tinted pipe along root-space points. */
export function pipeAlong(points, r, { tint = 'stainless', tintFrom = 0, tintLen = 0.6, name = 'pipe' } = {}) {
  const pts = points.map((p) => (p.isVector3 ? p.clone() : V3(...p)));
  let L = 0; const cum = [0];
  for (let i = 1; i < pts.length; i++) { L += pts[i].distanceTo(pts[i - 1]); cum.push(L); }
  const cols = cum.map((s) => heatTint(tintFrom + (s / Math.max(1e-6, L)) / tintLen, tint === 'titanium' ? 'titanium' : 'stainless'));
  const geo = sweepGeometry(circlePoints(r, 20), pts, { colors: cols, hollow: 0.0012, creaseAngle: 180 });
  return mesh(geo, tintMat(tint), name);
}

/** Expansion chamber ("bomb") on a path at fraction f. */
function bombAt(points, f, r) {
  let L = 0; const cum = [0];
  for (let i = 1; i < points.length; i++) { L += points[i].distanceTo(points[i - 1]); cum.push(L); }
  const s = f * L; let i = 1; while (i < points.length - 1 && cum[i] < s) i++;
  const a = points[i - 1], b = points[i];
  const p = a.clone().lerp(b, (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]));
  const d = b.clone().sub(a).normalize();
  const len = 0.12, R = r * 1.9;
  const prof = [];
  for (let k = 0; k <= 12; k++) { const t = k / 12; prof.push([r + (R - r) * Math.sin(Math.PI * t) ** 0.7, -len / 2 + len * t]); }
  const geo = latheGeometry(prof, { segments: 32, axis: 'y' });
  const m = mesh(geo, exhaustMaterial('stainless-brushed'), 'bombChamber');
  m.quaternion.setFromUnitVectors(V3(0, 1, 0), d); m.position.copy(p);
  return m;
}

/** Orthonormal frame for a can: X = flow dir, Y ≈ up. Returns { quat, badgeSign } so the badge faces outward. */
function canFrame(dir, up, side) {
  const X = dir.clone().normalize();
  const Y = up.clone().sub(X.clone().multiplyScalar(up.dot(X))).normalize();
  const Z = V3().crossVectors(X, Y);
  const m = new THREE.Matrix4().makeBasis(X, Y, Z);
  const outward = side === 'left' ? -1 : 1;
  return { quat: new THREE.Quaternion().setFromRotationMatrix(m), badgeSign: Math.sign(Z.z || 1) === outward ? 1 : -1 };
}

/**
 * Assemble an aftermarket system on the bike from its slot.
 * @returns {{objects:Array<{id,name,object,replaces}>, hide:string[], notes:string[]}}
 */
export function buildExhaustSystem(vis, slot, { label = 'Aftermarket exhaust' } = {}) {
  const out = { objects: [], hide: [], notes: [] };
  if (!slot || vis.kind === 'stock') return out;
  const cans = slot.cans || [];
  if (!cans.length) { out.notes.push('exhaust slot has no silencer mount: visual not changed'); return out; }
  const right = cans.find((c) => c.side !== 'left') || cans[0];
  const twinBike = cans.length >= 2;
  const headerR = vis.header.od / 2;

  const placeCan = (c, idSuffix) => {
    const { quat, badgeSign } = canFrame(c.headerExit.dir, c.canMount.up || V3(0, 1, 0), c.side);
    const can = buildCanister(vis, { badgeSign });
    can.quaternion.copy(quat);
    can.position.copy(c.headerExit.pos).addScaledVector(c.headerExit.dir.clone().normalize(), -0.03);
    const holder = new THREE.Group(); holder.add(can);
    out.objects.push({ id: `am_exhaust_can${idSuffix}`, name: `${label} — silencer${idSuffix === '_l' ? ' (left)' : idSuffix === '_r' && twinBike ? ' (right)' : ''}`, object: holder, replaces: c.stockNodes?.[0] });
  };

  if (vis.kind === 'header') {
    // header-only: re-sweep the stock header routing with the new OD; stock can stays
    const paths = (slot.headerPaths || []).filter((p) => p.kind === 'header');
    if (!paths.length) { out.notes.push('no stock header path found: header visual not changed'); return out; }
    const g = new THREE.Group();
    paths.forEach((p, i) => g.add(pipeAlong(p.points, headerR, { tint: vis.header.material === 'titanium' ? 'titanium' : 'stainless', name: `header_${i}` })));
    if (vis.header.bomb) g.add(bombAt(longest(paths).points, 0.62, headerR));
    out.objects.push({ id: 'am_exhaust_header', name: `${label} — header`, object: g, replaces: slot.headerNodes?.[0] });
    out.hide.push(...(slot.headerNodes || []).filter((id) => /header|collector|pipe/.test(id) && !/shield|guard|clamp|link/.test(id)));
    return out;
  }

  if (vis.kind === 'straight') {
    const g = new THREE.Group();
    for (const c of cans) {
      const a = c.headerExit.pos.clone(), d = c.headerExit.dir.clone().normalize();
      g.add(pipeAlong([a.clone().addScaledVector(d, -0.02), a.clone().addScaledVector(d, 0.2)], headerR * 1.05, { tintFrom: 0.45, name: `straight_${c.side}` }));
      out.hide.push(...(c.stockNodes || []));
    }
    out.objects.push({ id: 'am_exhaust_straight', name: 'Open pipe (virtual reference)', object: g, replaces: right.stockNodes?.[0] });
    return out;
  }

  // slip-on / full system
  const nCans = twinBike && vis.silencers >= 2 ? 2 : 1;
  for (const c of cans) out.hide.push(...(c.stockNodes || []));
  if (nCans === 2) {
    for (const c of cans) placeCan(c, c.side === 'left' ? '_l' : '_r');
  } else if (twinBike) {
    // 2-into-1 on a twin-silencer bike: right can only, re-route the right link pipe, drop the left one
    placeCan(right, '_r');
    out.hide.push(...(slot.linkNodes || []));
    const links = (slot.headerPaths || []).filter((p) => p.kind === 'link');
    const rl = links.find((p) => p.side !== 'left') || links[0];
    if (rl) { const lg = new THREE.Group(); lg.add(pipeAlong(rl.points, headerR, { tintFrom: 0.5, name: 'link_r' })); out.objects.push({ id: 'am_exhaust_link', name: `${label} — 2-into-1 link pipe`, object: lg, replaces: slot.linkNodes?.[0] }); }
    else out.notes.push('no link-pipe routing found for the 2-into-1 conversion');
  } else {
    placeCan(right, '');
  }

  if (vis.kind === 'full') {
    const paths = (slot.headerPaths || []).filter((p) => p.kind === 'header' || (p.kind === 'link' && nCans === 2));
    if (paths.length) {
      const g = new THREE.Group();
      paths.forEach((p, i) => g.add(pipeAlong(p.points, p.kind === 'link' ? headerR * 0.95 : headerR, { tint: vis.header.material === 'titanium' ? 'titanium' : 'stainless', tintFrom: p.kind === 'link' ? 0.5 : 0, name: `header_${i}` })));
      if (vis.header.bomb) g.add(bombAt(longest(paths.filter((p) => p.kind === 'header')).points, 0.62, headerR));
      // stock collector / mid-pipe without a recorded centreline: bridge the header ends to the can inlet
      const targets = nCans === 2 ? cans : [right];
      for (const c of targets) {
        const inlet = c.headerExit.pos.clone().addScaledVector(c.headerExit.dir.clone().normalize(), -0.02);
        const ends = paths.map((p) => p.points[p.points.length - 1]);
        const dmin = Math.min(...ends.map((e) => e.distanceTo(inlet)));
        if (dmin > 0.05) {
          const hdrEnds = paths.filter((p) => p.kind === 'header').map((p) => p.points[p.points.length - 1]);
          const start = hdrEnds.reduce((a, e) => a.add(e), V3()).divideScalar(Math.max(1, hdrEnds.length));
          const mid = start.clone().lerp(inlet, 0.5); mid.z = Math.max(Math.abs(start.z), Math.abs(inlet.z)) * Math.sign(inlet.z || 1);
          const pre = inlet.clone().addScaledVector(c.headerExit.dir.clone().normalize(), -0.08);
          const pts = new THREE.CatmullRomCurve3([start, mid, pre, inlet], false, 'centripetal').getPoints(40);
          g.add(pipeAlong(pts, headerR * 1.08, { tintFrom: 0.45, name: `collector_${c.side}` }));
          out.notes.push('collector routing synthesised (no stock centreline)');
        }
      }
      out.objects.push({ id: 'am_exhaust_header', name: `${label} — header / mid-pipe`, object: g, replaces: slot.headerNodes?.[0] });
      out.hide.push(...(slot.headerNodes || []).filter((id) => !/gasket/.test(id)));
      if (nCans === 2) out.hide.push(...(slot.linkNodes || []));
    } else out.notes.push('no stock header routing found: full system shown as slip-on (stock header kept)');
  }
  out.hide = [...new Set(out.hide)];
  return out;
}
const longest = (paths) => paths.reduce((a, p) => (len(p.points) > len(a.points) ? p : a), paths[0]);
const len = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; };
