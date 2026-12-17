// NX650 bodywork surface builders. Both are driven by SIDE-VIEW boundary curves measured off the
// calibrated 1991 studio photo (research/nx650/fiche/model-photos/cmsnl-…-3898.jpg), so the
// silhouette from the side is exact, while the plan-view shape comes from a half-width function.
//
//   sideSolid  closed, smooth volume (fuel tank, seat, cowl nose) — vertical columns, each a
//              superellipse ring spanning exactly yBottom(x)…yTop(x)
//   panel      thin moulded plastic panel with real thickness and ROLLED edges (side covers,
//              tank cowls / flanks, number-plate hanger) — outer skin z = zOut(x, y)
import * as THREE from 'three';
import { GeoBuilder } from '../../core/primitives.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sgnPow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * y(x) lookup through a Catmull-Rom curve of [x, y] control points (x must be monotonic).
 * Returns a function plus the curve's x range.
 */
export function curveY(points, n = 200) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => V(p[0], p[1], 0)), false, 'centripetal');
  const s = c.getPoints(n).sort((a, b) => a.x - b.x);
  const f = (x) => {
    if (x <= s[0].x) return s[0].y;
    if (x >= s[s.length - 1].x) return s[s.length - 1].y;
    let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m].x <= x) lo = m; else hi = m; }
    const t = (x - s[lo].x) / Math.max(1e-9, s[hi].x - s[lo].x);
    return s[lo].y + (s[hi].y - s[lo].y) * t;
  };
  f.x0 = s[0].x; f.x1 = s[s.length - 1].x;
  return f;
}

/** column stations between x0 and x1, denser toward both ends (where the outline turns) */
function stations(x0, x1, nu, endBias = 0.55) {
  const out = [];
  for (let i = 0; i < nu; i++) {
    const u = i / (nu - 1);
    const w = u - (endBias * Math.sin(2 * Math.PI * u)) / (2 * Math.PI); // slower at the ends
    out.push(x0 + (x1 - x0) * w);
  }
  return out;
}

/**
 * Closed smooth solid from side-view top / bottom curves.
 * @param {{top:number[][], bottom:number[][], hw:(x:number, v:number)=>number, n?:number|((x:number)=>number),
 *   nTop?:number, nBottom?:number, nu?:number, ring?:number, zc?:(x:number)=>number, endRound?:number}} o
 *   hw(x, v): half width at station x, v = 0 bottom … 1 top.  endRound: fraction of the length over which
 *   the plan shape is rounded into the ends (half width → 0 like a pebble), default 0.08.
 * @returns {THREE.BufferGeometry}
 */
export function sideSolidGeometry(o) {
  const yt = curveY(o.top), yb = curveY(o.bottom);
  const x0 = Math.max(yt.x0, yb.x0), x1 = Math.min(yt.x1, yb.x1);
  const nu = o.nu ?? 48, ring = (o.ring ?? 48) & ~1;
  const nT = o.nTop ?? o.n ?? 3, nB = o.nBottom ?? o.n ?? 3;
  const er = o.endRound ?? 0.08, L = x1 - x0;
  const xs = stations(x0, x1, nu);
  const rows = [];
  for (let i = 0; i < nu; i++) {
    const x = xs[i];
    let top = yt(x), bot = yb(x);
    // end rounding: pinch the column toward the mid height and the centre plane
    const e = Math.min(x - x0, x1 - x) / Math.max(1e-6, er * L);
    const k = e >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
    const ym = (top + bot) / 2, hh = Math.max(1e-5, ((top - bot) / 2));
    const zc = o.zc ? o.zc(x) : 0;
    const r = [];
    for (let j = 0; j < ring; j++) {
      // right half bottom→top, left half top→bottom (same ordering as primitives.sectionRing)
      const t = -Math.PI / 2 + (2 * Math.PI * j) / ring;
      const s = Math.sin(t), c = Math.cos(t);
      const n = s >= 0 ? nT : nB;
      const v = (s + 1) / 2;
      const y = ym + hh * sgnPow(s, 2 / n);
      const z = zc + Math.max(1e-5, o.hw(x, v) * k) * sgnPow(c, 2 / n);
      r.push(V(x, y, z));
    }
    rows.push(r);
  }
  const gb = new GeoBuilder().grid(rows, { closedV: true, flip: !!o.flip });
  return gb.build();
}

/**
 * Thin moulded panel between a top and a bottom side-view curve (both [x, y] lists, x ascending,
 * covering the same x range). Outer skin at z = zOut(x, y, v) (v: 0 bottom … 1 top), inner skin
 * `thickness` further in (toward −Z for a right-side panel). Edges roll inward over `roll` metres,
 * like an injection-moulded ABS panel. Right-side panel: build with z > 0, mirrorZ for the left.
 * @returns {THREE.BufferGeometry}
 */
export function panelGeometry(top, bottom, zOut, { thickness = 0.0035, roll = 0.008, nu = 44, nv = 18, endRoll = null } = {}) {
  const yt = curveY(top), yb = curveY(bottom);
  const x0 = Math.max(yt.x0, yb.x0), x1 = Math.min(yt.x1, yb.x1);
  const xs = stations(x0, x1, nu, 0.35);
  const er = endRoll ?? roll;
  const rows = [];
  for (let i = 0; i < nu; i++) {
    const x = xs[i];
    const T = yt(x), B = Math.min(yb(x), T - 1e-4);
    const dxEnd = Math.min(x - x0, x1 - x);
    const outer = [], inner = [];
    for (let j = 0; j < nv; j++) {
      const u = j / (nv - 1);
      const v = 0.5 - 0.5 * Math.cos(Math.PI * u); // denser near both edges
      const y = B + (T - B) * v;
      const z = zOut(x, y, v);
      const d = Math.min(y - B, T - y);
      // quarter-round roll: drops the outer skin by up to (roll) at the very edge
      const rr = (dd, R) => (dd >= R ? 0 : R - Math.sqrt(Math.max(0, R * R - (R - dd) * (R - dd))));
      const drop = Math.max(rr(d, roll), rr(dxEnd, er));
      outer.push(V(x, y, z - Math.min(drop, roll * 0.95)));
      inner.push(V(x, y, z - thickness - Math.min(drop, roll) * 0.25));
    }
    rows.push([...outer, ...inner.reverse()]);
  }
  const gb = new GeoBuilder().grid(rows, { closedV: true });
  const capOf = (ring) => ring.map((q) => new THREE.Vector2(q.y, q.z));
  gb.cap(rows[0], capOf(rows[0]), V(-1, 0, 0));
  gb.cap(rows[nu - 1], capOf(rows[nu - 1]), V(1, 0, 0));
  return gb.build();
}

/** Bend a flat geometry (built in XY, thickness along Z) around an axis parallel to X at height
 *  z = −R: y becomes an arc length (perforated heat shields, guards). */
export function wrapAroundX(geo, R) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = R + z, a = y / R;
    p.setXYZ(i, x, r * Math.sin(a), r * Math.cos(a) - R);
  }
  p.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  // zero-area slivers from the hole triangulation get (0,0,0) normals → NaN in the shader, and one
  // NaN pixel is smeared over the whole frame by the bloom chain (black screen in the left view)
  fixZeroNormals(geo, (x, y, z) => [0, y, z + R]);
  return geo;
}

/** Replace zero-length / NaN vertex normals by `fallback(x, y, z)` (default +Z), normalised. */
export function fixZeroNormals(geo, fallback = () => [0, 0, 1]) {
  const n = geo.attributes.normal, p = geo.attributes.position;
  if (!n) return 0;
  let fixed = 0;
  for (let i = 0; i < n.count; i++) {
    const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i));
    if (l > 1e-6) continue;
    let [a, b, c] = fallback(p.getX(i), p.getY(i), p.getZ(i));
    let m = Math.hypot(a, b, c);
    if (!(m > 1e-9)) { a = 0; b = 0; c = 1; m = 1; }
    n.setXYZ(i, a / m, b / m, c / m); fixed++;
  }
  if (fixed) n.needsUpdate = true;
  return fixed;
}

export { clamp };
