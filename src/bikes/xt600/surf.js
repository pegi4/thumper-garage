// Smooth-surface helpers for the XT600 bodywork: section lofts (tank, seat, muffler), swept thin shells
// with real thickness and rolled edges (fenders, cowl, hand guards, tail), and crowned Coons-patch panels
// (scoops, side covers). All return indexed BufferGeometry with smooth normals (no faceting).
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Centripetal Catmull-Rom through 2D/3D points (arrays), resampled to n points by arc length. */
export function resample(points, n, { closed = false } = {}) {
  const P = points.map((p) => (p.isVector3 ? p.clone() : V(p[0], p[1], p[2] ?? 0)));
  const curve = new THREE.CatmullRomCurve3(P, closed, 'centripetal');
  return curve.getSpacedPoints(closed ? n : n - 1).slice(0, n);
}

/** Linear interpolation in a sorted [[x, v], ...] table (clamped). */
export function lerpTable(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) {
    if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  }
  return tab[tab.length - 1][1];
}

/** Smooth (Catmull-Rom) interpolation in a sorted [[x, v], ...] table. */
export function smoothTable(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  if (x >= tab[tab.length - 1][0]) return tab[tab.length - 1][1];
  let i = 1; while (x > tab[i][0]) i++;
  const p0 = tab[Math.max(0, i - 2)], p1 = tab[i - 1], p2 = tab[i], p3 = tab[Math.min(tab.length - 1, i + 1)];
  const t = (x - p1[0]) / (p2[0] - p1[0]);
  const m1 = (p2[1] - p0[1]) / Math.max(1e-6, p2[0] - p0[0]) * (p2[0] - p1[0]);
  const m2 = (p3[1] - p1[1]) / Math.max(1e-6, p3[0] - p1[0]) * (p2[0] - p1[0]);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
}

/**
 * Loft through cross-sections lying in planes x = const (bike-root X).
 * sections: [{ x, half: [[z, y], ...] }] — right half profile from the bottom centre-line (z = 0) round the
 * outside to the top centre-line (z = 0). Mirrored to a full ring. ring = vertices per ring, along = rings.
 * Ends are closed with a smooth dome (the first/last section shrinks to its centroid over capLen).
 */
export function sectionLoft(sections, { ring = 64, along = 60, capStart = 0.012, capEnd = 0.012, capRings = 5, aligned = false } = {}) {
  const halfN = ring / 2 + 1;
  const rings = sections.map((s) => {
    // aligned: the same vertex sits at the same profile point in every section (arc-length spacing drifts and ripples the flanks)
    const h = aligned ? alignedProfile(s, halfN) : resample(s.half.map(([z, y]) => [s.x, y, z]), halfN);
    const full = h.slice();
    for (let i = halfN - 2; i >= 1; i--) full.push(V(h[i].x, h[i].y, -h[i].z));
    return full; // ring points (length = ring)
  });
  // along-x interpolation per ring index
  const out = [];
  for (let j = 0; j < ring; j++) {
    const pts = rings.map((r) => r[j]);
    out.push(resampleParam(pts, along));
  }
  const grid = []; // grid[k][j]
  for (let k = 0; k < along; k++) grid.push(out.map((col) => col[k]));
  // dome caps
  const capped = [];
  const centroid = (r) => r.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / r.length);
  const first = grid[0], last = grid[grid.length - 1];
  const c0 = centroid(first), c1 = centroid(last);
  const dir0 = grid[0][0].clone().sub(grid[1][0]); dir0.y = 0; dir0.z = 0; dir0.normalize();
  const dir1 = last[0].clone().sub(grid[grid.length - 2][0]); dir1.y = 0; dir1.z = 0; dir1.normalize();
  for (let c = capRings; c >= 1; c--) {
    const a = (c / (capRings + 1)) * Math.PI / 2, k = Math.cos(a), e = Math.sin(a);
    capped.push(first.map((p) => c0.clone().lerp(p, k).addScaledVector(dir0, capStart * e)));
  }
  capped.push(...grid);
  for (let c = 1; c <= capRings; c++) {
    const a = (c / (capRings + 1)) * Math.PI / 2, k = Math.cos(a), e = Math.sin(a);
    capped.push(last.map((p) => c1.clone().lerp(p, k).addScaledVector(dir1, capEnd * e)));
  }
  const pos = [], idx = [];
  for (const r of capped) for (const p of r) pos.push(p.x, p.y, p.z);
  const R = capped.length;
  for (let k = 0; k < R - 1; k++) for (let j = 0; j < ring; j++) {
    const a = k * ring + j, b = k * ring + ((j + 1) % ring), c = (k + 1) * ring + j, d = (k + 1) * ring + ((j + 1) % ring);
    idx.push(a, c, b, b, c, d);
  }
  // tip vertices
  const t0 = pos.length / 3; const tp0 = c0.clone().addScaledVector(dir0, capStart); pos.push(tp0.x, tp0.y, tp0.z);
  const t1 = pos.length / 3; const tp1 = c1.clone().addScaledVector(dir1, capEnd); pos.push(tp1.x, tp1.y, tp1.z);
  for (let j = 0; j < ring; j++) {
    idx.push(t0, j, (j + 1) % ring);
    idx.push(t1, (R - 1) * ring + ((j + 1) % ring), (R - 1) * ring + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  fixWinding(g);
  return g;
}

function alignedProfile(s, n) {
  const c = new THREE.CatmullRomCurve3(s.half.map(([z, y]) => V(s.x, y, z)), false, 'centripetal');
  return Array.from({ length: n }, (_, i) => c.getPoint(i / (n - 1)));
}

/** Catmull-Rom through pts, sampled at n parameter-uniform points (keeps sections aligned across columns). */
function resampleParam(pts, n) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const res = [];
  for (let i = 0; i < n; i++) res.push(curve.getPoint(i / (n - 1)));
  return res;
}

/** Make the geometry's normals point away from its centroid on average (flip index order if not). */
export function fixWinding(g) {
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(V());
  const p = g.attributes.position, n = g.attributes.normal;
  let s = 0;
  for (let i = 0; i < p.count; i += 7) s += (p.getX(i) - c.x) * n.getX(i) + (p.getY(i) - c.y) * n.getY(i) + (p.getZ(i) - c.z) * n.getZ(i);
  if (s < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    g.index.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Thin shell swept along a path. At each station the profile is an arch in the (N, Z) plane:
 * crowned top of half-width w/2 and crown height c, skirts hanging down by d on both sides, with a
 * rolled (rounded) edge, and real thickness t. path: Vector3[] (any plane); up: function(i) or vector
 * giving the "outside" direction used to build N (projected ⟂ to the tangent). Params can be numbers
 * or functions of s ∈ [0,1] along the path.
 * Returns an indexed, closed (end-capped) geometry.
 */
export function sweepShell(path, { width = 0.12, crown = 0.015, skirt = 0.02, thick = 0.003, up = [0, 1, 0], side = [0, 0, 1], samples = 60, prof = 24, edgeR = null, zShift = 0, square = 3 } = {}) {
  const F = (v, s) => (typeof v === 'function' ? v(s) : v);
  const P = resample(path, samples);
  const ups = typeof up === 'function' ? null : V(...up).normalize();
  const sideV = V(...side).normalize();
  const rings = [];
  let profN = 0;
  for (let i = 0; i < P.length; i++) {
    const s = i / (P.length - 1);
    const T = (i < P.length - 1 ? P[i + 1].clone().sub(P[i]) : P[i].clone().sub(P[i - 1])).normalize();
    let U = ups ? ups.clone() : V(...up(s)).normalize();
    U.addScaledVector(T, -U.dot(T)).normalize();
    let Z = sideV.clone().addScaledVector(T, -sideV.dot(T)).addScaledVector(U, -sideV.dot(U)).normalize();
    const w = F(width, s), c = F(crown, s), d = F(skirt, s), t = F(thick, s), zs = F(zShift, s);
    const r = edgeR ?? Math.min(t * 0.5, 0.0025);
    // outer profile, left skirt bottom → arch → right skirt bottom  (n = along U, z = along Z)
    const outer = [];
    const hw = w / 2;
    const archN = Math.max(8, Math.round(prof * 0.7));
    const skN = Math.max(2, Math.round(prof * 0.15));
    // superellipse arch: skirts hang straight down by d at z = ±w/2, crown c above the path, rounded shoulders
    const nP = archN + 2 * skN;
    for (let k = 0; k <= nP; k++) {
      const th = Math.PI * (1 - k / nP); // π → 0 : left (−z) → right (+z)
      const cs = Math.cos(th), sn = Math.sin(th);
      const zz = hw * Math.sign(cs) * Math.pow(Math.abs(cs), 2 / square);
      const nn = (c + d) * Math.pow(Math.abs(sn), 2 / square) - d;
      outer.push([nn, zz]);
    }
    // inner = offset of outer by t (2D normals)
    const inner = offset2D(outer, -t);
    // rolled edges: semicircles joining outer→inner at both ends
    const prof2 = [];
    const dirOf = (p, q) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; };
    const capArc = (a, b, dir) => {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], rad = Math.hypot(a[0] - m[0], a[1] - m[1]); const arr = [];
      for (let k = 1; k < 4; k++) { const ang = (Math.PI * k) / 4, c = Math.cos(ang), sn = Math.sin(ang); arr.push([m[0] + (a[0] - m[0]) * c + dir[0] * rad * sn, m[1] + (a[1] - m[1]) * c + dir[1] * rad * sn]); }
      return arr;
    };
    prof2.push(...outer);
    prof2.push(...capArc(outer[outer.length - 1], inner[inner.length - 1], dirOf(outer[outer.length - 1], outer[outer.length - 2])));
    for (let k = inner.length - 1; k >= 0; k--) prof2.push(inner[k]);
    prof2.push(...capArc(inner[0], outer[0], dirOf(outer[0], outer[1])));
    profN = prof2.length;
    rings.push(prof2.map(([n, z]) => P[i].clone().addScaledVector(U, n).addScaledVector(Z, z + zs)));
    rings.at(-1).profile2D = prof2;
  }
  return ringsToGeometry(rings, profN, true);
}

/** Offset a 2D (n, z) polyline by d along its outward normal (tz, −tn); d < 0 moves inward. */
export function offset2D(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tn = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tn, tz) || 1; tn /= l; tz /= l;
    return [p[0] + d * tz, p[1] - d * tn];
  });
}

/** rings[i] = closed loop of Vector3 (same count). Builds the side surface + earcut end caps.
 *  Side orientation is fixed so normals point away from each ring's centroid on average; caps face −T0 / +T1. */
export function ringsToGeometry(rings, n, capEnds = true, T0 = null, T1 = null) {
  const pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < n; j++) {
    const a = k * n + j, b = k * n + ((j + 1) % n), c = (k + 1) * n + j, d = (k + 1) * n + ((j + 1) % n);
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // orientation test on the middle ring: signed area of the loop vs. the travel direction
  {
    const k = Math.floor(rings.length / 2), r = rings[k];
    const T = (rings[Math.min(rings.length - 1, k + 1)][0].clone().sub(rings[Math.max(0, k - 1)][0])).normalize();
    const c = r.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / r.length);
    let s = 0;
    for (let j = 0; j < n; j++) { const a = r[j].clone().sub(c), b = r[(j + 1) % n].clone().sub(c); s += a.cross(b).dot(T); }
    // loop counter-clockwise about +T ⇒ quad normals (b−a)×(c−a) point outward; clockwise ⇒ flip
    if (s < 0) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
      g.computeVertexNormals();
    }
  }
  if (!capEnds) return g;
  const parts = [g];
  for (const ri of [0, rings.length - 1]) {
    const r = rings[ri], p2 = r.profile2D;
    if (!p2) continue;
    const tri = THREE.ShapeUtils.triangulateShape(p2.map(([a, b]) => new THREE.Vector2(a, b)), []);
    const cg = new THREE.BufferGeometry();
    const cp = []; for (const p of r) cp.push(p.x, p.y, p.z);
    const ci = []; for (const t of tri) ci.push(t[0], t[1], t[2]);
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals();
    const want = ri === 0 ? -1 : 1;
    const Tn = (ri === 0 ? rings[1][0].clone().sub(rings[0][0]) : rings[ri][0].clone().sub(rings[ri - 1][0])).normalize();
    const nrm0 = V(cg.attributes.normal.getX(0), cg.attributes.normal.getY(0), cg.attributes.normal.getZ(0));
    if (Math.sign(nrm0.dot(Tn)) !== want) { for (let i = 0; i < ci.length; i += 3) { const t = ci[i + 1]; ci[i + 1] = ci[i + 2]; ci[i + 2] = t; } cg.setIndex(ci); cg.computeVertexNormals(); }
    parts.push(cg);
  }
  return mergeIndexed(parts);
}

export function mergeIndexed(list) {
  const pos = [], nor = [], idx = []; let base = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    const ix = g.index ? g.index.array : [...Array(p.count).keys()];
    for (const i of ix) idx.push(i + base);
    base += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Point at arc-length fraction t along a 2D polyline. */
export function polyAt(pts, t) {
  const seg = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); tot += l; }
  let d = t * tot;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] > 0 ? Math.min(1, d / seg[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; }
    d -= seg[i];
  }
  return pts[pts.length - 1];
}

/** Smooth a polyline with Catmull-Rom to n points (2D arrays). */
export function smooth2D(pts, n) {
  return resample(pts.map(([a, b]) => [a, b, 0]), n).map((p) => [p.x, p.y]);
}

/**
 * Thin crowned panel bounded by four side-view (XY) curves — Coons patch — lifted to z = z(x,y,u,v) on
 * the +Z side, with a rolled edge (the outer surface turns inward over `roll` metres at the boundary)
 * and a back face `thickness` further inboard. bottom/top run rear→front, rear/front run bottom→top.
 * Curves are Catmull-Rom smoothed. holesFn(u,v) → true marks cells to drop (vents/slots).
 */
export function coonsPanel({ bottom, top, rear, front, z, thickness = 0.003, nu = 40, nv = 16, roll = 0.008, rollDepth = 0.006, smoothCurves = true }) {
  const sm = (c) => (smoothCurves && c.length > 2 ? smooth2D(c, 48) : c);
  bottom = sm(bottom); top = sm(top); rear = sm(rear); front = sm(front);
  const P = (u, v) => {
    const b = polyAt(bottom, u), t = polyAt(top, u), r = polyAt(rear, v), f = polyAt(front, v);
    const c00 = bottom[0], c10 = bottom[bottom.length - 1], c01 = top[0], c11 = top[top.length - 1];
    const k = (i) => (1 - v) * b[i] + v * t[i] + (1 - u) * r[i] + u * f[i]
      - ((1 - u) * (1 - v) * c00[i] + u * (1 - v) * c10[i] + (1 - u) * v * c01[i] + u * v * c11[i]);
    return [k(0), k(1)];
  };
  // edge distance estimate in metres (for the roll)
  const lenU = (polyLen(bottom) + polyLen(top)) / 2, lenV = (polyLen(rear) + polyLen(front)) / 2;
  // denser sampling near the edges for a crisp roll
  const dist = (n) => { const a = []; for (let i = 0; i <= n; i++) { const q = i / n; a.push(0.55 * q + 0.45 * (0.5 - 0.5 * Math.cos(Math.PI * q))); } return a; };
  const us = dist(nu), vs = dist(nv);
  const pos = [], idx = [];
  const grid = (off, flip) => {
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = us[i], v = vs[j]; const [x, y] = P(u, v);
      const e = Math.min(u * lenU, (1 - u) * lenU, v * lenV, (1 - v) * lenV);
      const rr = e < roll ? rollDepth * (1 - Math.sqrt(Math.max(0, 1 - Math.pow(1 - e / roll, 2)))) : 0;
      pos.push(x, y, z(x, y, u, v) - rr - off);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b2 = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) idx.push(a, c, b2, b2, c, d); else idx.push(a, b2, c, b2, d, c);
    }
    return base;
  };
  const outer = grid(0, false), inner = grid(thickness, true);
  const ring = [];
  for (let i = 0; i <= nu; i++) ring.push([i, 0]);
  for (let j = 1; j <= nv; j++) ring.push([nu, j]);
  for (let i = nu - 1; i >= 0; i--) ring.push([i, nv]);
  for (let j = nv - 1; j >= 1; j--) ring.push([0, j]);
  for (let k = 0; k < ring.length; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % ring.length];
    const o0 = outer + j0 * (nu + 1) + i0, o1 = outer + j1 * (nu + 1) + i1;
    const n0 = inner + j0 * (nu + 1) + i0, n1 = inner + j1 * (nu + 1) + i1;
    const base = pos.length / 3;
    for (const q of [o0, o1, n1, n0]) pos.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]);
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.P = P;
  return g;
}
const polyLen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };

/** Mirror a geometry across z = 0 (fix winding). */
export function mirrorGeoZ(g) {
  const m = g.clone();
  m.applyMatrix4(new THREE.Matrix4().makeScale(1, 1, -1));
  const ix = m.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  m.computeVertexNormals();
  return m;
}

/** Thin torus "weld bead" around a tube of radius r at point p, tube direction dir. */
export function weldBead(p, dir, r, bead = 0.0022) {
  const g = new THREE.TorusGeometry(r + bead * 0.35, bead, 6, 20);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
  g.applyQuaternion(q); g.translate(p.x, p.y, p.z);
  return g;
}

/**
 * Thin curved sheet with real thickness from a parametric mid-surface P(u, v) → Vector3 (u, v ∈ [0, 1]).
 * Faces are smooth-shaded; the four rim strips have their own vertices so the edges stay crisp. The
 * outer face is the side the (∂P/∂u × ∂P/∂v) normal points to. Used for the hand guards.
 */
export function thickSheet(P, { nu = 24, nv = 10, thick = 0.003, hole = null } = {}) {
  const pos = [], idx = [];
  // hole: [u0, u1, v0, v1] — the nearest grid lines are moved onto its edges, so the opening has straight sides
  const line = (n, a, b) => { const t = Array.from({ length: n + 1 }, (_, i) => i / n); if (a == null) return [t, 0, 0]; const i = Math.round(a * n), j = Math.round(b * n);
    return [t.map((_, k) => (k <= i ? (a * k) / i : k <= j ? a + ((b - a) * (k - i)) / (j - i) : b + ((1 - b) * (k - j)) / (n - j))), i, j]; };
  const [us, iA, iB] = line(nu, hole?.[0], hole?.[1]), [vs, jA, jB] = line(nv, hole?.[2], hole?.[3]);
  const grid = (sgn) => {
    const base = pos.length / 3, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = us[i], v = vs[j];
      const p = P(u, v);
      const du = P(Math.min(1, u + e), v).sub(P(Math.max(0, u - e), v));
      const dv = P(u, Math.min(1, v + e)).sub(P(u, Math.max(0, v - e)));
      const n = du.cross(dv).normalize();
      pos.push(p.x + n.x * sgn * thick / 2, p.y + n.y * sgn * thick / 2, p.z + n.z * sgn * thick / 2);
    }
    return base;
  };
  const W = nu + 1, at = (b, i, j) => b + j * W + i;
  const o = grid(1), n = grid(-1);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (hole && i >= iA && i < iB && j >= jA && j < jB) continue;
    idx.push(at(o, i, j), at(o, i + 1, j), at(o, i, j + 1), at(o, i + 1, j), at(o, i + 1, j + 1), at(o, i, j + 1));
    idx.push(at(n, i, j), at(n, i, j + 1), at(n, i + 1, j), at(n, i + 1, j), at(n, i, j + 1), at(n, i + 1, j + 1));
  }
  // rims: boundary loop (u along v=0, v along u=1, u back along v=1, v back along u=0), counter-clockwise
  // seen from the outer side, so (next − cur) × normal points outward
  const loop = [];
  for (let i = 0; i < nu; i++) loop.push([i, 0]);
  for (let j = 0; j < nv; j++) loop.push([nu, j]);
  for (let i = nu; i > 0; i--) loop.push([i, nv]);
  for (let j = nv; j > 0; j--) loop.push([0, j]);
  const P3 = (b, [i, j]) => { const k = at(b, i, j) * 3; return [pos[k], pos[k + 1], pos[k + 2]]; };
  const rim = (lp) => {
    for (let k = 0; k < lp.length; k++) {
      const a = lp[k], b = lp[(k + 1) % lp.length];
      const s = pos.length / 3;
      pos.push(...P3(o, a), ...P3(o, b), ...P3(n, a), ...P3(n, b));
      idx.push(s, s + 2, s + 1, s + 1, s + 2, s + 3);
    }
  };
  rim(loop);
  if (hole) { // the other way round: its faces look into the opening
    const h = [];
    for (let j = jA; j < jB; j++) h.push([iA, j]);
    for (let i = iA; i < iB; i++) h.push([i, jB]);
    for (let j = jB; j > jA; j--) h.push([iB, j]);
    for (let i = iB; i > iA; i--) h.push([i, jA]);
    rim(h);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
