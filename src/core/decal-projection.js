// Broad-phase accelerated decal projection for `decalPlane().conformTo()`.
//
// `conformTo` casts many rays that all share one direction (every vertex of a
// decal grid projects onto the same target surfaces with the same `dir`). The
// naive implementation runs three's `Raycaster` per vertex, which re-tests the
// whole mesh triangle list for every ray — O(vertices × triangles). For the
// detailed XR650L targets (tank, shrouds, seat) that dominated build time.
//
// Here we pre-bin target triangles once into a uniform 2D grid in the plane
// perpendicular to the shared ray direction. A whole ray is then a single
// (u, v) point in that plane, so one cell lookup gathers the only triangles
// that can possibly be hit. For each candidate we call three's *own*
// `Ray.intersectTriangle` with the mesh-local ray, the real material side and
// the same near/far filter the `Raycaster` uses, then keep the nearest hit.
// The candidate set is a conservative superset (a triangle is stored in every
// grid cell its 2D footprint overlaps). Unsupported geometry falls back to the
// caller's existing `Raycaster` path.

import * as THREE from 'three';

const GRID = 40;
// Bound the scratch data when a target consists of large, overlapping faces.
const MAX_REFERENCES = 1 << 19;

function supported(mesh) {
  const g = mesh.geometry;
  const pos = g?.attributes?.position;
  const count = g?.index?.count ?? pos?.count;
  return mesh.isMesh && pos && !pos.isInterleavedBufferAttribute && pos.itemSize === 3 &&
    count > 0 && count % 3 === 0 && !g.morphAttributes?.position?.length &&
    mesh.material && !Array.isArray(mesh.material) && mesh.layers.isEnabled(0) &&
    mesh.raycast === THREE.Mesh.prototype.raycast &&
    mesh.getVertexPosition === THREE.Mesh.prototype.getVertexPosition &&
    mesh._computeIntersections === THREE.Mesh.prototype._computeIntersections &&
    g.drawRange.start === 0 && (g.drawRange.count === Infinity || g.drawRange.count === count);
}

/** Per-mesh geometry reader with precomputed world/inverse matrices. */
class MeshReader {
  constructor(mesh) {
    this.mesh = mesh;
    this.geom = mesh.geometry;
    // Mesh.raycast fills this lazy bound on the first query. Keep the
    // same state for later culling, picking and assembly fingerprints.
    if (this.geom.boundingSphere === null) this.geom.computeBoundingSphere();
    this.pos = this.geom.attributes.position;
    this.idx = this.geom.index;
    this.matrixWorld = mesh.matrixWorld;
    this.sphere = this.geom.boundingSphere.clone().applyMatrix4(this.matrixWorld);
    this.inv = new THREE.Matrix4().copy(this.matrixWorld).invert();
    this._v = new THREE.Vector3();
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._c = new THREE.Vector3();
  }
  get elementCount() {
    return this.idx ? this.idx.count : this.pos.count;
  }
  /** World-space vertex i (reuses its own scratch; consume before next call). */
  world(i) {
    return this._v.fromBufferAttribute(this.pos, this.idx ? this.idx.getX(i) : i).applyMatrix4(this.matrixWorld);
  }
  /** a, b, c local vertices of triangle at index `i` (all distinct). */
  localTri(i) {
    this._a.fromBufferAttribute(this.pos, this.idx ? this.idx.getX(i) : i);
    this._b.fromBufferAttribute(this.pos, this.idx ? this.idx.getX(i + 1) : i + 1);
    this._c.fromBufferAttribute(this.pos, this.idx ? this.idx.getX(i + 2) : i + 2);
  }
}

export class DecalProjector {
  constructor(meshes, direction) {
    this.fallback = true;
    if (!meshes.length || direction.lengthSq() === 0 || !meshes.every(supported)) return;
    this.direction = direction;
    const u = this.u = new THREE.Vector3();
    const v = this.v = new THREE.Vector3();
    const axis = Math.abs(direction.x) < .8 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0);
    u.crossVectors(direction, axis).normalize();
    v.crossVectors(direction, u).normalize();
    this._worldRay = new THREE.Ray();
    this._meshLocalRay = new THREE.Ray();
    this._hitPt = new THREE.Vector3();
    this._best = new THREE.Vector3();
    const readers = meshes.map(mesh => new MeshReader(mesh));

    // World-space 2D bounds over every triangle vertex.
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const r of readers) {
      for (let i = 0; i < r.elementCount; i++) {
        const w = r.world(i);
        const uu = w.dot(u), vv = w.dot(v);
        if (uu < minU) minU = uu; if (uu > maxU) maxU = uu;
        if (vv < minV) minV = vv; if (vv > maxV) maxV = vv;
      }
    }
    if (!(maxU > minU) || !(maxV > minV)) return;

    // Expand on both sides. A point on a cell edge must see triangles
    // touching either side despite roundoff in the transformed origin.
    const pad = 1e-10 * Math.max(1, Math.abs(minU), Math.abs(maxU), Math.abs(minV), Math.abs(maxV));
    this.oU = minU - pad;
    this.oV = minV - pad;
    this.cellU = (maxU - minU + 2 * pad) / GRID;
    this.cellV = (maxV - minV + 2 * pad) / GRID;
    const bins = this.bins = new Array(GRID * GRID);
    let references = 0;
    for (const r of readers) {
      const n = r.elementCount;
      for (let i = 0; i < n; i += 3) {
        const a = r.world(i), ua = a.dot(u), va = a.dot(v);
        const b = r.world(i+1), ub = b.dot(u), vb = b.dot(v);
        const c = r.world(i+2), uc = c.dot(u), vc = c.dot(v);
        const x0 = Math.max(0, Math.floor((Math.min(ua, ub, uc) - this.oU - pad) / this.cellU));
        const x1 = Math.min(GRID-1, Math.floor((Math.max(ua, ub, uc) - this.oU + pad) / this.cellU));
        const y0 = Math.max(0, Math.floor((Math.min(va, vb, vc) - this.oV - pad) / this.cellV));
        const y1 = Math.min(GRID-1, Math.floor((Math.max(va, vb, vc) - this.oV + pad) / this.cellV));
        references += (x1 - x0 + 1) * (y1 - y0 + 1);
        if (references > MAX_REFERENCES) { this.bins = null; return; }
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            // Alternating reader/index preserves the original mesh and face order.
            (bins[y * GRID + x] ??= []).push(r, i);
          }
        }
      }
    }
    this.fallback = false;
  }

  // The returned vector is scratch space and is valid until the next ray.
  nearest(origin, far) {
    const i = Math.floor((origin.dot(this.u) - this.oU) / this.cellU);
    const j = Math.floor((origin.dot(this.v) - this.oV) / this.cellV);
    if (i < 0 || i >= GRID || j < 0 || j >= GRID) return null;
    const cell = this.bins[j * GRID + i];
    if (!cell) return null;
    let last = null, eligible = false, bestD = Infinity;
    const world = this._worldRay.set(origin, this.direction);
    const ray = this._meshLocalRay;
    for (let k = 0; k < cell.length; k += 2) {
      const r = cell[k];
      if (r !== last) {
        last = r;
        // Match Mesh.raycast's bounds tests as well as its triangle test.
        // Rounding at a tangent can reject a plane's exact corner.
        eligible = r.sphere.containsPoint(origin) ||
          (world.intersectSphere(r.sphere, this._hitPt) !== null && origin.distanceToSquared(this._hitPt) <= far * far);
        if (eligible) {
          ray.copy(world).applyMatrix4(r.inv);
          if (r.geom.boundingBox && !ray.intersectsBox(r.geom.boundingBox)) eligible = false;
        }
      }
      if (!eligible) continue;
      r.localTri(cell[k + 1]);
      const side = r.mesh.material.side;
      const hit = side === THREE.BackSide
        ? ray.intersectTriangle(r._c, r._b, r._a, true, this._hitPt)
        : ray.intersectTriangle(r._a, r._b, r._c, side === THREE.FrontSide, this._hitPt);
      if (!hit) continue;
      hit.applyMatrix4(r.matrixWorld);
      const dist = origin.distanceTo(hit);
      if (dist > far || dist >= bestD) continue;
      bestD = dist;
      this._best.copy(hit);
    }
    return bestD < Infinity ? this._best : null;
  }
}
