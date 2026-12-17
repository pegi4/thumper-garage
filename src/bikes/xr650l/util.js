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
  const C = center ?? P.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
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
  const rowsOuter = tj.map((t) => (i) => { const b = Bp(i); const x = C[0] + (b[0] - C[0]) * t, y = C[1] + (b[1] - C[1]) * t; return V(x, y, zFn(x, y)); });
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
  for (let j = 4; j >= 0; j--) { const t = j / 4; innerRows.push((i) => { const b = Bp(i); const x = C[0] + (b[0] - C[0]) * t, y = C[1] + (b[1] - C[1]) * t; return V(x, y, zFn(x, y) - thickness); }); }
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
 * Like outlinePanel() but with an opening (e.g. a headlight cut-out): `hole` is a closed outline inside `outline`.
 * Both edges get the moulded roll + return flange; the panel is a closed shell. Right-side / +z facing.
 */
export function holedPanel({ outline, hole, zFn, material, name = 'panel', n = 112, rings = 10, roll = 0.006, flange = 0.008, holeRoll = 0.004, holeFlange = 0.012, thickness = 0.0028, rollSteps = 5 }) {
  const P = resampleOutline(outline, n);
  let H = resampleOutline(hole, n);
  const cx = H.reduce((a, p) => a + p[0] / n, 0), cy = H.reduce((a, p) => a + p[1] / n, 0);
  // align the hole's start with the outline's start (by angle about the hole centre)
  const a0 = Math.atan2(P[0][1] - cy, P[0][0] - cx);
  let best = 0, bd = Infinity;
  H.forEach((p, i) => { const d = Math.abs(Math.atan2(Math.sin(Math.atan2(p[1] - cy, p[0] - cx) - a0), Math.cos(Math.atan2(p[1] - cy, p[0] - cx) - a0))); if (d < bd) { bd = d; best = i; } });
  H = H.slice(best).concat(H.slice(0, best));
  const normals = (Q, inward) => Q.map((p, i) => {
    const a = Q[(i - 1 + n) % n], b = Q[(i + 1) % n];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    return inward ? [-ty / l, tx / l] : [ty / l, -tx / l];
  });
  const NP = normals(P, true), NH = normals(H, false); // both point INTO the material
  const insP = (i, d) => [P[i][0] + NP[i][0] * d, P[i][1] + NP[i][1] * d];
  const insH = (i, d) => [H[i][0] + NH[i][0] * d, H[i][1] + NH[i][1] * d];
  const Z = (q, dz = 0) => V(q[0], q[1], zFn(q[0], q[1]) - dz);
  const rows = [];
  const push = (f) => { const r = []; for (let i = 0; i < n; i++) r.push(f(i)); rows.push(r); };
  const between = (t, dz) => (i) => { const a = insH(i, holeRoll), b = insP(i, roll); return Z([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dz); };
  for (let j = 0; j <= rings; j++) push(between(j / rings, 0)); // outer skin: hole band → outer band
  const rollEdge = (ins, r, ri, outer) => {
    for (let k = rollSteps - 1; k >= 0; k--) { const ph = (k / rollSteps) * Math.PI / 2; push((i) => { const q = ins(i, r - r * Math.cos(ph)); return Z(q, r - r * Math.sin(ph)); }); }
    push((i) => Z(ins(i, 0), r)); push((i) => Z(ins(i, 0), r + (outer ? flange : holeFlange))); push((i) => Z(ins(i, 0), r + (outer ? flange : holeFlange)));
    push((i) => Z(ins(i, thickness), r + (outer ? flange : holeFlange))); push((i) => Z(ins(i, thickness), r + (outer ? flange : holeFlange))); push((i) => Z(ins(i, thickness), r));
    for (let k = 1; k <= rollSteps; k++) { const ph = (k / rollSteps) * Math.PI / 2; push((i) => { const q = ins(i, r - ri * Math.cos(ph)); return Z(q, r - ri * Math.sin(ph)); }); }
  };
  rollEdge(insP, roll, Math.max(0.0005, roll - thickness), true);
  for (let j = rings; j >= 0; j--) push(between(j / rings, thickness)); // inner skin back to the hole
  // hole edge (reverse direction of the outer one: from inner skin up over the hole lip)
  const hr = holeRoll, hri = Math.max(0.0005, holeRoll - thickness), hf = holeFlange;
  for (let k = rollSteps; k >= 1; k--) { const ph = (k / rollSteps) * Math.PI / 2; push((i) => Z(insH(i, hr - hri * Math.cos(ph)), hr - hri * Math.sin(ph))); }
  push((i) => Z(insH(i, thickness), hr)); push((i) => Z(insH(i, thickness), hr + hf)); push((i) => Z(insH(i, thickness), hr + hf));
  push((i) => Z(insH(i, 0), hr + hf)); push((i) => Z(insH(i, 0), hr + hf)); push((i) => Z(insH(i, 0), hr));
  for (let k = 1; k < rollSteps; k++) { const ph = (k / rollSteps) * Math.PI / 2; push((i) => Z(insH(i, hr - hr * Math.cos(ph)), hr - hr * Math.sin(ph))); }
  const g = new GeoBuilder().grid(rows, { closedU: true, closedV: true });
  return mesh(g.build(), material, name);
}
