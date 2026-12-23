// Small local helpers for the XR650R build (kept private to this bike).
import * as THREE from 'three';
import { plateGeometry, GeoBuilder } from '../../core/primitives.js';
import { materialCache } from '../../core/shared-materials.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const D2R = Math.PI / 180;

const memo = materialCache();
/** cached MeshStandardMaterial by key */
export const stdMat = (key, o) => memo(key, () => new THREE.MeshStandardMaterial(o));

/** Make a mesh, cast/receive shadows. */
export function mk(geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name || '';
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function group(name, ...kids) {
  const g = new THREE.Group();
  g.name = name;
  for (const k of kids) if (k) g.add(k);
  return g;
}

/** position helper */
export function at(o, p, rot = null) {
  if (Array.isArray(p)) o.position.set(p[0], p[1], p[2] ?? 0); else o.position.copy(p);
  if (rot) o.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
  return o;
}

/**
 * Curved thin panel: 2D outline in bike side view (x fwd, y up) extruded by `thickness`, then every
 * vertex pushed along Z by zFn(x, y) (outward bulge). Built for the RIGHT side (outer face +Z);
 * pass side = -1 for the left (mirrored, winding fixed).
 */
export function panelGeometry(outline, thickness, zFn, { side = 1, holes = [], bevel = 0.0012 } = {}) {
  const g = plateGeometry(outline, thickness, { holes, bevel, bevelSegments: 2, creaseAngle: 50 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setZ(i, z + zFn(x, y));
  }
  if (side < 0) {
    for (let i = 0; i < p.count; i++) p.setZ(i, -p.getZ(i));
    const idx = g.index;
    if (idx) for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
  }
  p.needsUpdate = true;
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

/** quaternion that rotates +Y onto dir */
export function qY(dir) { return new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()); }

/** World (= bike-root) position of a local point of obj (call root.updateMatrixWorld first). */
export function wpos(obj, p) { obj.updateWorldMatrix(true, false); return obj.localToWorld(p.clone()); }

/** convert a bike-space point into obj-local space */
export function lpos(obj, p) { obj.updateWorldMatrix(true, false); return obj.worldToLocal(p.clone()); }

/** take the named child out of a primitive group (keeping its local transform relative to the group) */
export function take(grp, name) {
  const c = grp.getObjectByName(name);
  if (c && c.parent) c.parent.remove(c);
  return c;
}

/** merge a list of [geometry, matrix] into one geometry */
export function mergeGeos(list) {
  const gb = new GeoBuilder();
  for (const [g, m] of list) gb.add(g, m || null);
  return gb.build();
}
export const M4 = (pos = [0, 0, 0], rot = [0, 0, 0], s = [1, 1, 1]) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...s));

/**
 * "Skin" decal: copies the triangles of `src` (a mesh) whose normals face the viewer side (`side` = +1 right / −1 left,
 * test on normal.z) and maps a planar side-view projection of the graphic onto them. Unlike a conformed plane,
 * nothing can float off the part: the decal only ever exists where the panel surface is.
 * Graphic frame: centre (cx, cy) in the mesh's local XY, size w × h, rotated by `rot` (rad, + = rising to the front).
 * Texture u runs rearwards→forwards on the right side and is mirrored on the left (canvas drawn for a right-side view).
 */
export function skinDecal(src, material, { cx, cy, w, h, rot = 0, side = 1, minN = 0.3, offset = 0.0012, name = 'decal', partId = null } = {}) {
  const g = src.geometry;
  const pos = g.attributes.position;
  if (!g.attributes.normal) g.computeVertexNormals();
  const nor = g.attributes.normal;
  const idx = g.index;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const P = [], N = [], U = [];
  const c = Math.cos(-rot), s = Math.sin(-rot);
  const uvOf = (x, y) => {
    const dx = x - cx, dy = y - cy;
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    return [(side > 0 ? lx : -lx) / w + 0.5, ly / h + 0.5];
  };
  const vi = [0, 0, 0];
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) vi[k] = idx ? idx.getX(t * 3 + k) : t * 3 + k;
    let ok = true; let uMin = 9, uMax = -9, vMin = 9, vMax = -9;
    const uvs = [];
    for (const i of vi) {
      if (nor.getZ(i) * side < minN) { ok = false; break; }
      const uv = uvOf(pos.getX(i), pos.getY(i)); uvs.push(uv);
      uMin = Math.min(uMin, uv[0]); uMax = Math.max(uMax, uv[0]); vMin = Math.min(vMin, uv[1]); vMax = Math.max(vMax, uv[1]);
    }
    if (!ok || uMax < 0 || uMin > 1 || vMax < 0 || vMin > 1) continue;
    vi.forEach((i, k) => {
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      P.push(pos.getX(i) + nx * offset, pos.getY(i) + ny * offset, pos.getZ(i) + nz * offset);
      N.push(nx, ny, nz); U.push(uvs[k][0], uvs[k][1]);
    });
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  dg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  dg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  dg.computeBoundingSphere();
  const m = new THREE.Mesh(dg, material);
  m.name = name; m.renderOrder = 2; m.castShadow = false; m.receiveShadow = true;
  if (partId) m.userData.partId = partId;
  src.add(m);
  return m;
}

/**
 * Smoothly tessellated thin panel for bodywork (shrouds, side covers). Like panelGeometry, but the face is a
 * ring grid from the outline centroid (outline must be star-shaped about it), so the zFn bulge shades smoothly.
 * Outer face at z = zFn(x, y) facing +Z (side = 1) or mirrored to −Z (side = −1); thickness inwards.
 */
export function smoothPanelGeometry(outline, thickness, zFn, { side = 1, samples = 140, rings = 16 } = {}) {
  // resample outline evenly, make it CCW
  let pts = outline.map((p) => (Array.isArray(p) ? new THREE.Vector2(p[0], p[1]) : new THREE.Vector2(p.x, p.y)));
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
  if (area < 0) pts.reverse();
  const segs = []; let per = 0;
  for (let i = 0; i < pts.length; i++) { const l = pts[i].distanceTo(pts[(i + 1) % pts.length]); segs.push(l); per += l; }
  const B = [];
  for (let k = 0; k < samples; k++) {
    let d = (k / samples) * per, i = 0;
    while (d > segs[i] && i < segs.length - 1) { d -= segs[i]; i++; }
    B.push(pts[i].clone().lerp(pts[(i + 1) % pts.length], segs[i] > 0 ? d / segs[i] : 0));
  }
  const c = new THREE.Vector2();
  for (const p of B) c.add(p);
  c.multiplyScalar(1 / B.length);
  const pos = [], index = [];
  const vert = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  const face = (dz) => {
    const ctr = vert(c.x, c.y, zFn(c.x, c.y) + dz);
    const ringIdx = [];
    for (let r = 1; r <= rings; r++) {
      const t = r / rings, row = [];
      for (const b of B) { const x = c.x + (b.x - c.x) * t, y = c.y + (b.y - c.y) * t; row.push(vert(x, y, zFn(x, y) + dz)); }
      ringIdx.push(row);
    }
    return { ctr, ringIdx };
  };
  const F = face(0), Bk = face(-thickness);
  const n = B.length;
  const tri = (a, b2, c2, flip) => (flip ? index.push(a, c2, b2) : index.push(a, b2, c2));
  for (const [S, flip] of [[F, false], [Bk, true]]) {
    for (let i = 0; i < n; i++) tri(S.ctr, S.ringIdx[0][i], S.ringIdx[0][(i + 1) % n], flip);
    for (let r = 0; r < rings - 1; r++) {
      const a = S.ringIdx[r], b2 = S.ringIdx[r + 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        tri(a[i], b2[i], b2[j], flip); tri(a[i], b2[j], a[j], flip);
      }
    }
  }
  // rim wall with its own vertices (crisp edge)
  const fw = [], bw = [];
  for (const b of B) { const z = zFn(b.x, b.y); fw.push(vert(b.x, b.y, z)); bw.push(vert(b.x, b.y, z - thickness)); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; index.push(fw[i], bw[i], bw[j], fw[i], bw[j], fw[j]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  if (side < 0) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -p.getZ(i));
    const idx = g.index;
    for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
