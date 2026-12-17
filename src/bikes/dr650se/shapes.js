// DR650SE shape helpers: exact-silhouette lofts for organic bodywork (tank, seat, cowl…), U-section
// plastic shells, curve sampling, instanced hardware merging.
import * as THREE from 'three';
import { loftRingsGeometry, mergeGeometryList, GeoBuilder } from '../../core/primitives.js';
import { V, mesh, clamp } from './util.js';

const sgnPow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

/**
 * Sample a 2D polyline [[x,y],…] (any x order) as a smooth function y(x). Catmull-Rom through the points,
 * densely sampled, then linear interpolation in x. Clamped outside the range.
 */
export function curveFn(pts) {
  const sorted = [...pts].sort((a, b) => a[0] - b[0]);
  const c = new THREE.CatmullRomCurve3(sorted.map(([x, y]) => V(x, y, 0)), false, 'centripetal');
  const S = c.getPoints(Math.max(64, sorted.length * 24));
  return (x) => {
    if (x <= S[0].x) return S[0].y;
    if (x >= S[S.length - 1].x) return S[S.length - 1].y;
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].x <= x) lo = m; else hi = m; }
    const t = (x - S[lo].x) / Math.max(1e-9, S[hi].x - S[lo].x);
    return S[lo].y + (S[hi].y - S[lo].y) * t;
  };
}

/**
 * Closed organic body whose SIDE VIEW is exactly bounded by `top(x)` and `bottom(x)`.
 * Every station is a vertical superellipse ring in the plane x = const.
 * @param {{x0:number, x1:number, top:Function|Array, bottom:Function|Array, halfW:(x:number,v:number)=>number,
 *   nTop?:number, nBot?:number, zc?:(x)=>number, stations?:number, ring?:number, endLen?:[number,number], capH?:boolean,
 *   squash?:(x:number,v:number)=>number}} o
 *   halfW(x, v): half width at station x, relative height v ∈ [0 bottom, 1 top].
 *   endLen: length over which the body rounds off in plan (and in height if capH) at the rear / front end.
 */
export function sideLoftGeometry(o) {
  const top = typeof o.top === 'function' ? o.top : curveFn(o.top);
  const bot = typeof o.bottom === 'function' ? o.bottom : curveFn(o.bottom);
  const { x0, x1, halfW, nTop = 2.6, nBot = 3, zc = () => 0, stations = 56, ring = 48, endLen = [0.03, 0.03], capH = true } = o;
  const rings = [];
  const n = stations;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * (1 - Math.cos(Math.PI * t)) / 2;
    const d0 = (x - x0) / Math.max(1e-6, endLen[0]), d1 = (x1 - x) / Math.max(1e-6, endLen[1]);
    const u = clamp(Math.min(d0, d1), 0, 1);
    const e = Math.max(0.02, Math.sqrt(1 - (1 - u) * (1 - u)));
    const yt = top(x), yb = bot(x);
    const yc = (yt + yb) / 2, hh = ((yt - yb) / 2) * (capH ? e : 1);
    const r = [];
    for (let k = 0; k < ring; k++) {
      const th = -Math.PI / 2 + (k / ring) * Math.PI * 2;
      const s = Math.sin(th), c = Math.cos(th);
      const nn = s >= 0 ? nTop : nBot;
      const sy = sgnPow(s, 2 / nn), sx = sgnPow(c, 2 / nn);
      const v = (sy + 1) / 2;
      const y = yc + sy * hh;
      const w = Math.max(1e-4, halfW(x, v, y) * e);
      r.push(V(x, y, zc(x, v) + sx * w));
    }
    rings.push(r);
  }
  return loftRingsGeometry(rings, { caps: true });
}
export const sideLoft = (o, material, name = 'sideLoft') => mesh(sideLoftGeometry(o), material, name);

/**
 * Thin plastic shell with rolled edges from a set of open cross-section curves (one per station).
 * `sections[i]` is an array of Vector3 points (open curve, consistent direction); the shell gets thickness
 * `t` along the local normal (toward `inside` = the side the normals of the curve-to-curve grid point away from)
 * and a rounded rim on every free edge.
 */
export function shellFromSections(sections, t = 0.003, { flip = false } = {}) {
  const nS = sections.length, nP = sections[0].length;
  // per-vertex normals from the grid
  const nor = sections.map(() => new Array(nP));
  for (let i = 0; i < nS; i++) {
    for (let j = 0; j < nP; j++) {
      const a = sections[Math.min(nS - 1, i + 1)][j].clone().sub(sections[Math.max(0, i - 1)][j]);
      const b = sections[i][Math.min(nP - 1, j + 1)].clone().sub(sections[i][Math.max(0, j - 1)]);
      const nn = a.cross(b).normalize();
      nor[i][j] = flip ? nn.negate() : nn;
    }
  }
  // closed ring per station: outer (j 0→n), rim, inner (j n→0), rim
  const rows = [];
  for (let i = 0; i < nS; i++) {
    const out = sections[i], ring = [];
    for (let j = 0; j < nP; j++) ring.push(out[j].clone());
    const endRim = (j, sgn) => {
      const p = out[j], q = p.clone().addScaledVector(nor[i][j], -t);
      const tang = out[j].clone().sub(out[j - sgn]).normalize();
      ring.push(p.clone().lerp(q, 0.5).addScaledVector(tang, t * 0.5));
    };
    endRim(nP - 1, 1);
    for (let j = nP - 1; j >= 0; j--) ring.push(out[j].clone().addScaledVector(nor[i][j], -t));
    endRim(0, -1);
    rows.push(ring);
  }
  return loftRingsGeometry(rows, { caps: true });
}

/** Instanced-style merge of one geometry placed by many matrices → a single geometry. */
export function repeatGeometry(geo, matrices) {
  return mergeGeometryList(matrices.map(() => geo), matrices);
}

/** Matrix from position + quaternion aligning local +Z to dir. */
export function matAt(pos, dir = null, scale = 1) {
  const q = new THREE.Quaternion();
  if (dir) q.setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
  return new THREE.Matrix4().compose(pos.clone(), q, new THREE.Vector3(scale, scale, scale));
}

/** Merge every mesh under `group` (in group space) into one mesh with `material`. */
export function mergeToMesh(group, material, name) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const geos = [], mats = [];
  group.traverse((o) => { if (o.isMesh) { geos.push(o.geometry); mats.push(inv.clone().multiply(o.matrixWorld)); } });
  return mesh(mergeGeometryList(geos, mats), material, name);
}

export { GeoBuilder };
