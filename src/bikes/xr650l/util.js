// Honda XR650L — small local helpers (geometry plumbing shared by the XR650L build modules only).
import * as THREE from 'three';
import { shell, mergeByMaterial, GeoBuilder, sweepGeometry, splinePath, circlePoints } from '../../core/primitives.js';

export const DEG = Math.PI / 180;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Group helper. */
export function G(name, ...children) {
  const g = new THREE.Group();
  g.name = name || '';
  for (const c of children) if (c) g.add(c);
  return g;
}

/** Position / euler (radians) setter returning obj. */
export function at(obj, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  obj.position.set(x, y, z);
  obj.rotation.set(rx, ry, rz);
  return obj;
}

/** Wrap obj in a group whose transform equals obj's, obj reset to identity (part object = wrapper). */
export function wrap(obj, name) {
  const g = new THREE.Group();
  g.name = name || obj.name;
  g.position.copy(obj.position); g.quaternion.copy(obj.quaternion); g.scale.copy(obj.scale);
  obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.scale.set(1, 1, 1);
  g.add(obj);
  return g;
}

/**
 * Detach named children from a primitive group into a new group that carries the source's transform.
 * (Used to split one primitive into several separately-pickable parts.)
 */
export function take(src, names, name) {
  const g = new THREE.Group();
  g.name = name || names.join('+');
  g.position.copy(src.position); g.quaternion.copy(src.quaternion); g.scale.copy(src.scale);
  for (const n of names) {
    const c = src.getObjectByName(n);
    if (c) g.add(c);
  }
  return g;
}

/** Merge a static multi-mesh part into one mesh per material (fewer draw calls). */
export function merged(obj, name) {
  const m = mergeByMaterial(obj, { name: name || obj.name });
  return m;
}

/** Mesh helper. */
export function mesh(geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/**
 * Vertical body panel (side panel / shroud / number board) as a crowned thin shell that runs fore-aft.
 * top(x), bottom(x) give the panel's upper/lower edge heights; zFn(x) its lateral position (outer face side),
 * side = +1 right / -1 left (outward normal). x0 > x1 or x0 < x1 both work. n = control points.
 */
export function sidePanel({ x0, x1, top, bottom, zFn, side = 1, crown = 0.012, lip = 0.006, thickness = 0.003, n = 10, material, name = 'panel', lipWidth = 0.14 }) {
  const pts = [], widths = [];
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n);
    const t = top(x), b = bottom(x);
    pts.push([x, (t + b) / 2, zFn(x)]);
    widths.push(Math.max(0.004, t - b));
  }
  const m = shell(pts, { width: widths, thickness, crown, lip, lipWidth, up: [0, 0, side], material, samples: 40 });
  m.name = name;
  return m;
}

/** Thin smooth tube geometry through points (for merging into GeoBuilders). */
export function tubeGeo(points, r, radial = 10) {
  const pts = splinePath(points.map((p) => (p.isVector3 ? p : V(p[0], p[1], p[2] ?? 0))), null);
  return sweepGeometry(circlePoints(r, radial), pts, { creaseAngle: 180 });
}

/** Rotate a 2D vector (x,y) by angle a. */
export function rot2(x, y, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

export { GeoBuilder };

// ── smooth step helpers ─────────────────────────────────────────────────────
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Closed Catmull-Rom (centripetal) resample of a 2D outline to n equally spaced points (CCW returned). */
export function resampleOutline(pts, n) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], 0)), true, 'centripetal');
  const out = c.getSpacedPoints(n).slice(0, n).map((p) => [p.x, p.y]);
  let a = 0;
  for (let i = 0; i < n; i++) { const p = out[i], q = out[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  return a < 0 ? out.reverse() : out;
}

/**
 * Moulded plastic body panel from a side-view OUTLINE (closed list of [x, y], any winding) and a lateral
 * surface function zFn(x, y) → outer-skin z (> 0, right side). Real plastic look: smooth crowned outer
 * skin, a rolled edge of radius `roll` that turns in towards the bike, a return flange of depth `flange`
 * and a thin inner skin, so silhouettes show a moulded edge with real thickness (no paper-thin shells).
 * The interior is gridded towards `center` (outline must be star-shaped from it).
 * Returns a right-side mesh; mirrorZ() it for the left.
 */
export function outlinePanel({ outline, zFn, center = null, material, name = 'panel', n = 120, rings = 14, roll = 0.006, flange = 0.008, thickness = 0.0028, rollSteps = 5 }) {
  const P = resampleOutline(outline, n);
  // `center` may be a point or a function (outline point → its spine point) for banana-shaped panels
  const mean = P.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  const CC = P.map((p) => (typeof center === 'function' ? center(p) : center ?? mean));
  // inward unit normals (outline is CCW → inward = left normal of the tangent)
  const N = P.map((p, i) => {
    const a = P[(i - 1 + n) % n], b = P[(i + 1) % n];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    return [-ty / l, tx / l];
  });
  const prof = []; // prof[k] = function(i) → Vector3 ; built as arrays of rows
  const ins = (i, d) => [P[i][0] + N[i][0] * d, P[i][1] + N[i][1] * d];
  const Bp = (i) => ins(i, roll);
  // interior rows from centre outwards (outer skin) — denser near the edge
  const tj = [];
  for (let j = 0; j <= rings; j++) tj.push(1 - Math.pow(1 - j / rings, 1.6));
  const rowsOuter = tj.map((t) => (i) => { const b = Bp(i), C = CC[i]; const x = C[0] + (b[0] - C[0]) * t, y = C[1] + (b[1] - C[1]) * t; return V(x, y, zFn(x, y)); });
  const rollRows = [];
  for (let k = rollSteps - 1; k >= 0; k--) {
    const ph = (k / rollSteps) * Math.PI / 2; // 90° → 0°
    rollRows.push((i) => { const q = ins(i, roll - roll * Math.cos(ph)); return V(q[0], q[1], zFn(q[0], q[1]) - roll + roll * Math.sin(ph)); });
  }
  const at0 = (dz, d = 0) => (i) => { const q = ins(i, d); return V(q[0], q[1], zFn(q[0], q[1]) - roll - dz); };
  const flangeRows = [at0(0), at0(flange), at0(flange), at0(flange, thickness), at0(flange, thickness), at0(0, thickness)];
  const innerRoll = [];
  const ri = Math.max(0.0005, roll - thickness);
  for (let k = 1; k <= rollSteps; k++) {
    const ph = (k / rollSteps) * Math.PI / 2;
    innerRoll.push((i) => { const q = ins(i, roll - ri * Math.cos(ph)); return V(q[0], q[1], zFn(q[0], q[1]) - roll + ri * Math.sin(ph)); });
  }
  const innerRows = [];
  for (let j = 4; j >= 0; j--) { const t = j / 4; innerRows.push((i) => { const b = Bp(i), C = CC[i]; const x = C[0] + (b[0] - C[0]) * t, y = C[1] + (b[1] - C[1]) * t; return V(x, y, zFn(x, y) - thickness); }); }
  const all = [...rowsOuter, ...rollRows, ...flangeRows, ...innerRoll, ...innerRows];
  const rows = all.map((f) => { const r = []; for (let i = 0; i < n; i++) r.push(f(i)); return r; });
  const g = new GeoBuilder().grid(rows, { closedV: true });
  const m = mesh(g.build(), material, name);
  return m;
}

/** Sweep a closed 2D profile (in the path's normal plane) along a smooth 3D path. */
export function profileSweep(profile2, points, { material, name = 'sweep', up = [0, 1, 0], segments = null } = {}) {
  const pts = splinePath(points.map((p) => (p.isVector3 ? p : V(p[0], p[1], p[2] ?? 0))), segments);
  const g = sweepGeometry(profile2, pts, { creaseAngle: 60, up });
  return mesh(g, material, name);
}

/**
 * Closed symmetric body (fuel tank) from its side-view outline: flat-ish flanks at z = ±halfW(x, y), an edge
 * rounded over `round(x, y)` metres and a slightly crowned rim across the bike. hollow(p) may move the rim
 * vertices, which is how the underside gets its tunnel over the frame spine without touching the silhouette.
 */
export function outlineBody({ outline, halfW, round, center, hollow = null, material, name = 'body', n = 144, rings = 9, arc = 6 }) {
  const P = resampleOutline(outline, n);
  const across = [1, 0.96, 0.9, 0.8, 0.72, 0.62, 0.4, 0];
  const cols = [];
  const inset = (i, d) => { const [x, y] = P[i], dx = center[0] - x, dy = center[1] - y, l = Math.hypot(dx, dy); return [x + dx * d / l, y + dy * d / l]; };
  const side = (s) => {
    const list = [];
    for (let j = 0; j < rings; j++) {
      const t = 1 - Math.pow(1 - j / rings, 1.4);
      list.push((i) => { const r = round(...P[i]), e = inset(i, r); const x = lerp(center[0], e[0], t), y = lerp(center[1], e[1], t); return V(x, y, s * halfW(x, y)); });
    }
    for (let k = 0; k <= arc; k++) {
      const a = (k / arc) * Math.PI / 2;
      list.push((i) => { const r = round(...P[i]), q = inset(i, r * (1 - Math.sin(a))); return V(q[0], q[1], s * (halfW(q[0], q[1]) - r * (1 - Math.cos(a)))); });
    }
    return list;
  };
  const rim = (c) => (i) => { const [x, y] = P[i]; const p = V(x, y, c * (halfW(x, y) - round(x, y))); return hollow ? hollow(p) : p; };
  cols.push(...side(1), ...across.slice(1).map(rim), ...across.slice(1, -1).reverse().map((c) => rim(-c)), ...side(-1).reverse());
  const rows = cols.map((f) => P.map((_, i) => f(i)));
  return mesh(new GeoBuilder().grid(rows, { closedV: true }).build(), material, name);
}

/**
 * Moulded trail-bike mudguard: raised centre rib, sloping shoulders and near-vertical skirts (closed thin shell).
 * top = [[x, y], …] along the crown, width / skirt = one value per point; map() places world points in the parent.
 */
export function ribbedFender({ top, width, skirt, map = (p) => p, thickness = 0.0032, samples = 44, material, name = 'fender' }) {
  const c = new THREE.CatmullRomCurve3(top.map(([x, y]) => V(x, y, 0)), false, 'centripetal');
  const N = top.length - 1;
  const val = (a, t) => { const f = clamp(t * N, 0, N - 1e-6), i = Math.floor(f), u = f - i; const g = (k) => a[clamp(k, 0, N)]; const m0 = (g(i + 1) - g(i - 1)) / 2, m1 = (g(i + 2) - g(i)) / 2; return (2 * u ** 3 - 3 * u * u + 1) * g(i) + (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) * g(i + 1) + (u ** 3 - u * u) * m1; };
  // half profile: [z / half width, drop in metres, extra drop as a share of the skirt depth]
  const half = [[0, 0, 0], [0.2, 0.0006, 0], [0.38, 0.0014, 0], [0.43, 0.0026, 0], [0.48, 0.0052, 0], [0.62, 0.0075, 0.02], [0.76, 0.0105, 0.07], [0.87, 0.0135, 0.18], [0.94, 0.017, 0.36], [0.975, 0.02, 0.62], [1, 0.022, 1]];
  const rows = [], profs = [], ends = [];
  for (let k = 0; k <= samples; k++) {
    const t = k / samples, p = c.getPoint(t), tg = c.getTangent(t);
    const nx = -tg.y * Math.sign(tg.x || 1), ny = Math.abs(tg.x);
    const w = val(width, t) / 2, sk = val(skirt, t);
    const pts = half.map(([z, d, s]) => [z * w, d * Math.min(1, sk / 0.03) + s * Math.max(0, sk - 0.022)]);
    const outer = [...pts.slice(1).reverse().map(([z, d]) => [-z, d]), ...pts], loop = [...outer, ...outer.slice().reverse().map(([z, d]) => [Math.sign(z) * Math.max(0, Math.abs(z) - thickness), d + thickness * (1 - 0.8 * (Math.abs(z) / w) ** 8)])];
    profs.push(loop.map(([z, d]) => new THREE.Vector2(z, -d)));
    rows.push(loop.map(([z, d]) => map(V(p.x - nx * d, p.y - ny * d, z))));
    if (k === 0 || k === samples) ends.push(map(p.clone().addScaledVector(tg, k ? 1 : -1)).sub(map(p.clone())).normalize());
  }
  const gb = new GeoBuilder().grid(top[N][0] > top[0][0] ? rows.map((r) => [...r].reverse()) : rows, { closedV: true });
  gb.cap(rows[0], profs[0], ends[0]); gb.cap(rows[samples], profs[samples], ends[1]);
  return mesh(gb.build(), material, name);
}

/** Raised block lettering (HONDA) as thin bars in the x–y plane, facing +z, centred on the origin. */
export function blockLetters(text, height, material, { depth = 0.0012, stroke = 0.17, gap = 0.28, aspect = 0.86 } = {}) {
  const GL = { H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]], O: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0, 1, 0], [0, 1, 1, 1]], N: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 1, 0]], D: [[0, 0, 0, 1], [1, 0.15, 1, 0.85], [0, 0, 0.85, 0], [0, 1, 0.85, 1]], A: [[0, 0, 0.5, 1], [1, 0, 0.5, 1], [0.2, 0.38, 0.8, 0.38]] };
  const gb = new GeoBuilder(), w = height * aspect, st = height * stroke, pitch = w + height * gap + st;
  const x0 = -((text.length - 1) * pitch + w) / 2;
  [...text].forEach((ch, k) => {
    for (const [ax, ay, bx, by] of GL[ch] ?? []) {
      const A = V(x0 + k * pitch + ax * w, (ay - 0.5) * (height - st), 0), B = V(x0 + k * pitch + bx * w, (by - 0.5) * (height - st), 0);
      const d = B.clone().sub(A);
      gb.add(new THREE.BoxGeometry(d.length() + st, st, depth), new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.atan2(d.y, d.x)), V(1, 1, 1)));
    }
  });
  return mesh(gb.build(), material, 'lettering');
}
