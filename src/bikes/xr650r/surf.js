// Surface builders for the XR650R bodywork: moulded plastic panels with real wall thickness and a
// rolled (turned-in) edge, so shrouds / side covers / number plates read as injection-moulded parts
// instead of flat extrusions.
import * as THREE from 'three';
import { GeoBuilder } from '../../core/primitives.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Evenly resample a closed 2D outline ([[x,y],...]) to n points, CCW. */
export function resampleClosed(outline, n) {
  let pts = outline.map((p) => (Array.isArray(p) ? new THREE.Vector2(p[0], p[1]) : new THREE.Vector2(p.x, p.y)));
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
  if (area < 0) pts = pts.slice().reverse();
  const segs = []; let per = 0;
  for (let i = 0; i < pts.length; i++) { const l = pts[i].distanceTo(pts[(i + 1) % pts.length]); segs.push(l); per += l; }
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const d = (k / n) * per;
    while (i < segs.length - 1 && acc + segs[i] < d) { acc += segs[i]; i++; }
    const f = segs[i] > 0 ? (d - acc) / segs[i] : 0;
    out.push(pts[i].clone().lerp(pts[(i + 1) % pts.length], f));
  }
  return out;
}

/** Closed Catmull-Rom smoothing of a 2D polygon (keeps it passing through the control points). */
export function smoothClosed(outline, perSeg = 6) {
  const p = outline.map((q) => V3(q[0], q[1], 0));
  const c = new THREE.CatmullRomCurve3(p, true, 'centripetal');
  return c.getPoints(p.length * perSeg).slice(0, -1).map((v) => [v.x, v.y]);
}

/**
 * Moulded panel. `outline` = side-view outline (bike x/y), star-shaped about `center` (default centroid).
 * zFn(x, y) = outer-face lateral offset (> 0, built for the RIGHT side; side = -1 mirrors to the left).
 * The outer face is a smooth radial grid; at the boundary the skin rolls inwards (towards the bike) with
 * radius `roll` and continues as a `flange` deep return; the inner face is offset by `thickness`.
 */
export function panelShell(outline, zFn, { thickness = 0.003, roll = 0.005, flange = 0.008, samples = 160, rings = 18, side = 1, center = null, edgeBias = 1.7 } = {}) {
  const B = resampleClosed(outline, samples);
  const n = B.length;
  const c = center ? new THREE.Vector2(center[0], center[1]) : B.reduce((a, p) => a.add(p), new THREE.Vector2()).multiplyScalar(1 / n);
  // outward 2D normals at the boundary
  const N = B.map((p, i) => {
    const a = B[(i - 1 + n) % n], b = B[(i + 1) % n];
    const t = b.clone().sub(a).normalize();
    return new THREE.Vector2(t.y, -t.x); // CCW → right normal points outward
  });
  const ringsT = [];
  for (let r = 0; r <= rings; r++) { const u = r / rings; ringsT.push(1 - Math.pow(1 - u, edgeBias)); }
  ringsT[0] = 0.002;
  const outer = [], inner = [];
  const zb = B.map((p) => zFn(p.x, p.y));
  for (const t of ringsT) {
    outer.push(B.map((b) => { const x = c.x + (b.x - c.x) * t, y = c.y + (b.y - c.y) * t; return V3(x, y, zFn(x, y)); }));
    inner.push(B.map((b) => { const x = c.x + (b.x - c.x) * t, y = c.y + (b.y - c.y) * t; return V3(x, y, zFn(x, y) - thickness); }));
  }
  // roll: quarter circle turning inward, then flange straight in
  const K = 5;
  for (let k = 1; k <= K; k++) {
    const ph = (k / K) * Math.PI / 2;
    outer.push(B.map((b, i) => V3(b.x + N[i].x * roll * Math.sin(ph), b.y + N[i].y * roll * Math.sin(ph), zb[i] - roll * (1 - Math.cos(ph)))));
    const ri = Math.max(0.0005, roll - thickness);
    inner.push(B.map((b, i) => V3(b.x + N[i].x * (roll - ri + ri * Math.sin(ph)) - N[i].x * 0, b.y + N[i].y * (roll - ri + ri * Math.sin(ph)), zb[i] - thickness - ri * (1 - Math.cos(ph)))));
  }
  outer.push(B.map((b, i) => V3(b.x + N[i].x * roll, b.y + N[i].y * roll, zb[i] - roll - flange)));
  inner.push(B.map((b, i) => V3(b.x + N[i].x * (roll - thickness), b.y + N[i].y * (roll - thickness), zb[i] - roll - flange)));
  const gb = new GeoBuilder();
  // outer: rows from centre outwards; inner reversed winding
  gb.grid(outer, { closedV: true, flip: false });
  gb.grid(inner, { closedV: true, flip: true });
  // flange lip (bottom of the return)
  gb.grid([outer[outer.length - 1], inner[inner.length - 1]], { closedV: true, flip: false });
  const g = gb.build();
  if (side < 0) mirror(g);
  g.computeBoundingSphere();
  return g;
}

function flip(g) {
  const idx = g.index;
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
  const nr = g.attributes.normal;
  for (let i = 0; i < nr.count; i++) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
  idx.needsUpdate = true; nr.needsUpdate = true;
}
function mirror(g) {
  const p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setZ(i, -p.getZ(i)); nr.setZ(i, -nr.getZ(i)); }
  const idx = g.index;
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
  p.needsUpdate = true; nr.needsUpdate = true; idx.needsUpdate = true;
}

/** smoothstep helper */
export const sstep = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
/** piecewise-linear interpolation y(x) through sorted [[x,y],...] */
export function pl(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  return pts[pts.length - 1][1];
}
