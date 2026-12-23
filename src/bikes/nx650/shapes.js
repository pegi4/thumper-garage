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

/**
 * Saddle-shaped body straddling the frame (fuel tank, seat): crowned outside spanning yBottom(x)…yTop(x) in the
 * side view, open tunnel underneath up to `tunnel(x)`, so the frame and engine pass through free air.
 * @param {{top:number[][], bottom:number[][], hw:(x:number,v:number)=>number, tunnel:(x:number)=>number,
 *   wall?:number, n?:number, nu?:number, ring?:number, endK?:number, endLen?:number}} o
 *   wall: skirt thickness; endK / endLen: the plan shape narrows to endK over the last endLen metres.
 */
export function saddleGeometry(o) {
  const yt = curveY(o.top), yb = curveY(o.bottom);
  const x0 = Math.max(yt.x0, yb.x0), x1 = Math.min(yt.x1, yb.x1);
  const nu = o.nu ?? 48, m = (o.ring ?? 40) >> 1, n = o.n ?? 3, wall = o.wall ?? 0.024, eK = o.endK ?? 0.8, eL = o.endLen ?? 0.03;
  const rows = stations(x0, x1, nu).map((x) => {
    const bot = yb(x), H = Math.max(1e-4, yt(x) - bot);
    const e = Math.min(1, Math.min(x - x0, x1 - x) / eL), k = eK + (1 - eK) * Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
    const Hi = Math.max(5e-5, Math.min(o.tunnel(x) - bot, H - 0.014, H * 0.96));
    const r = [];
    for (let j = 0; j <= m; j++) {
      const t = (Math.PI * j) / m, v = Math.pow(Math.max(0, Math.sin(t)), 2 / n);
      r.push(V(x, bot + H * v, o.hw(x, v) * k * sgnPow(Math.cos(t), 2 / n)));
    }
    const wi = Math.max(0.01, o.hw(x, 0) * k - wall), mi = Math.max(4, m >> 1);
    for (let j = mi; j >= 0; j--) {
      const t = (Math.PI * j) / mi;
      r.push(V(x, bot + Hi * Math.pow(Math.max(0, Math.sin(t)), 0.5), wi * sgnPow(Math.cos(t), 0.5)));
    }
    return r;
  });
  const gb = new GeoBuilder().grid(rows, { closedV: true });
  const two = (r) => r.map((q) => new THREE.Vector2(q.y, q.z));
  gb.cap(rows[0], two(rows[0]), V(-1, 0, 0));
  gb.cap(rows[nu - 1], two(rows[nu - 1]), V(1, 0, 0));
  return gb.build();
}

/**
 * Thin moulded panel with a free side-view outline: the surface runs from the `rear` boundary curve to the `front`
 * one, both lists of [x, y] knots from bottom to top with the same count (knot i of one joins knot i of the other).
 * Edges roll inward over `roll` metres wherever the surface comes near the outline. Right side; mirrorZ for the left.
 */
export function patchGeometry(rear, front, zOut, { thickness = 0.004, roll = 0.008, nu = 34, nv = 60 } = {}) {
  const curve = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0)), false, 'catmullrom', 0.4);
  const R = curve(rear), F = curve(front), edge = [];
  for (let i = 0; i <= nv * 2; i++) edge.push(R.getPoint(i / (nv * 2)));
  for (let i = nv * 2; i >= 0; i--) edge.push(F.getPoint(i / (nv * 2)));
  const dist = (x, y) => {
    let d = Infinity;
    for (let i = 0; i < edge.length; i++) {
      const a = edge[i], b = edge[(i + 1) % edge.length], ux = b.x - a.x, uy = b.y - a.y;
      const t = clamp(((x - a.x) * ux + (y - a.y) * uy) / Math.max(1e-12, ux * ux + uy * uy), 0, 1);
      d = Math.min(d, Math.hypot(x - a.x - ux * t, y - a.y - uy * t));
    }
    return d;
  };
  const rows = [];
  for (let i = 0; i <= nv; i++) {
    const a = R.getPoint(i / nv), b = F.getPoint(i / nv), outer = [], inner = [];
    for (let j = 0; j <= nu; j++) {
      const u = j / nu, w = u - (0.6 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
      const x = a.x + (b.x - a.x) * w, y = a.y + (b.y - a.y) * w, z = zOut(x, y), d = dist(x, y);
      const drop = d >= roll ? 0 : roll - Math.sqrt(Math.max(0, roll * roll - (roll - d) * (roll - d)));
      outer.push(V(x, y, z - drop * 0.95));
      inner.push(V(x, y, z - thickness - drop * 0.95));
    }
    rows.push([...outer, ...inner.reverse()]);
  }
  const gb = new GeoBuilder().grid(rows, { closedV: true, flip: true });
  const two = (r) => r.map((q) => new THREE.Vector2(q.x, q.z));
  gb.cap(rows[0], two(rows[0]), V(0, -1, 0));
  gb.cap(rows[nv], two(rows[nv]), V(0, 1, 0));
  return gb.build();
}

/**
 * Moulded cover round the outer half of a tube along +Y (fork slider guard), right side.
 * @param {number[][]} stations [y, xCentre, halfForeAft, outward] from bottom to top
 */
export function sleeveGeometry(stationList, { thickness = 0.003, seg = 18, nu = 26 } = {}) {
  const c = new THREE.CatmullRomCurve3(stationList.map(([y, x]) => V(x, y, 0)), false, 'catmullrom', 0.4);
  const s = new THREE.CatmullRomCurve3(stationList.map(([, , a, b]) => V(a, b, 0)), false, 'catmullrom', 0.4);
  const rows = [];
  for (let i = 0; i <= nu; i++) {
    const p = c.getPoint(i / nu), q = s.getPoint(i / nu), arc = (dr) => {
      const r = [];
      for (let j = 0; j <= seg; j++) {
        const t = -0.25 + ((Math.PI + 0.5) * j) / seg;
        r.push(V(p.x + (q.x - dr) * sgnPow(Math.cos(t), 0.8), p.y, (q.y - dr) * sgnPow(Math.sin(t), 0.8)));
      }
      return r;
    };
    rows.push([...arc(0), ...arc(thickness).reverse()]);
  }
  const gb = new GeoBuilder().grid(rows, { closedV: true });
  const two = (r) => r.map((k) => new THREE.Vector2(k.x, k.z));
  gb.cap(rows[0], two(rows[0]), V(0, -1, 0));
  gb.cap(rows[nu], two(rows[nu]), V(0, 1, 0));
  return gb.build();
}

/**
 * Bent shield, open at the back (visor, knuckle guards). Each knot is [cx, cy, sx, sy, hw, zc]: the middle of the shield
 * at (cx, cy) in the side view, its two side edges at (sx, sy), half width hw about zc. n > 2 squares the corners.
 * `span` keeps only the middle part of the arc and `lift` raises it off the surface, for a trim lying on the shield.
 */
export function hoodGeometry(knots, { n = 3, nu = 14, nv = 28, thickness = 0.0035, u0 = 0, u1 = 1, span = 1, lift = 0 } = {}) {
  const curve = (f) => new THREE.CatmullRomCurve3(knots.map(f), false, 'catmullrom', 0.3);
  const C = curve((k) => V(k[0], k[1], k[4])), S = curve((k) => V(k[2], k[3], k[5] || 0));
  const rows = [], flat = [];
  for (let i = 0; i <= nu; i++) {
    const u = u0 + ((u1 - u0) * i) / nu, c = C.getPoint(u), s = S.getPoint(u);
    const hw = c.z, zc = s.z, d = V(c.x - s.x, c.y - s.y, 0).normalize();
    const arc = (off) => Array.from({ length: nv + 1 }, (_, j) => {
      const t = (span * Math.PI * (j / nv - 0.5)), k = Math.pow(Math.max(0, Math.cos(t)), 2 / n), w = sgnPow(Math.sin(t), 2 / n);
      return V(s.x + (c.x - s.x) * k + d.x * off * k, s.y + (c.y - s.y) * k + d.y * off * k, zc + (hw + off) * w);
    });
    rows.push([...arc(lift), ...arc(lift - thickness).reverse()]);
    flat.push(rows[i].map((q) => new THREE.Vector2((q.x - s.x) * d.x + (q.y - s.y) * d.y, q.z)));
  }
  const vol = (r) => { let v = 0; for (let i = 0; i < nu; i++) for (let j = 0; j < r[0].length; j++) { const a = r[i][j], b = r[i + 1][j], c = r[i + 1][(j + 1) % r[0].length], e = r[i][(j + 1) % r[0].length]; v += a.dot(b.clone().cross(c)) + a.dot(c.clone().cross(e)); } return v; };
  const mid = rows.flat().reduce((a, b) => a.add(b), V()).divideScalar(rows.length * rows[0].length);
  const gb = new GeoBuilder().grid(rows, { closedV: true, flip: vol(rows.map((r) => r.map((q) => q.clone().sub(mid)))) < 0 });
  const along = C.getPoint(u1).sub(C.getPoint(u0)).setZ(0).normalize();
  gb.cap(rows[0], flat[0], along.clone().negate());
  gb.cap(rows[nu], flat[nu], along);
  return gb.build();
}
