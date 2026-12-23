// Hard gear (helmets, boots, gloves) as signed distance fields, meshed with surface nets and then
// projected on the exact surface. Units are metres in the part's own frame.
export const len = Math.hypot;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Smooth union / intersection / subtraction with blend radius k. */
export const U = (a, b, k = 0) => { if (!k) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
export const X = (a, b, k = 0) => -U(-a, -b, k);
export const D = (a, b, k = 0) => X(a, -b, k);

export const ellipsoid = (x, y, z, a, b, c) => { const k0 = len(x / a, y / b, z / c), k1 = len(x / a / a, y / b / b, z / c / c); return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; };
export const box = (x, y, z, a, b, c, r = 0) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r; return len(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r; };
/** Round cone between two points with end radii; `flat` squashes it along `n` (unit). */
export const cone = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return len(px - bx * h, py - by * h, pz - bz * h) - mix(ra, rb, h);
};
/** Ellipse in the plane (radii a, b), signed distance estimate. */
export const ellipse = (x, y, a, b) => { const k0 = len(x / a, y / b), k1 = len(x / a / a, y / b / b); return k1 < 1e-9 ? -Math.min(a, b) : k0 * (k0 - 1) / k1; };
/** Linear interpolation through [t, v...] rows with smooth easing. */
export function rows(t, R) {
  if (t <= R[0][0]) return R[0].slice(1);
  for (let i = 1; i < R.length; i++) if (t <= R[i][0]) { const f = (t - R[i - 1][0]) / (R[i][0] - R[i - 1][0]), k = f * f * (3 - 2 * f) * 0.5 + f * 0.5; return R[i].slice(1).map((v, j) => mix(R[i - 1][j + 1], v, k)); }
  return R[R.length - 1].slice(1);
}

/** Mesh f = 0 inside the box [lo, hi] at cell size h. */
export function mesh(f, lo, hi, h) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), [nx, ny, nz] = n;
  const v = new Float32Array(nx * ny * nz);
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) v[q] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const id = new Int32Array(v.length).fill(-1), pos = [], idx = [], at = (i, j, k) => i + nx * (j + ny * k);
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const ED = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = C.map(o => v[at(i + o[0], j + o[1], k + o[2])]); let m = 0; c.forEach((q, b) => { if (q < 0) m |= 1 << b; });
    if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, e = 0;
    for (const [a, b] of ED) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); x += mix(C[a][0], C[b][0], t); y += mix(C[a][1], C[b][1], t); z += mix(C[a][2], C[b][2], t); e++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / e) * h, lo[1] + (j + y / e) * h, lo[2] + (k + z / e) * h);
  }
  const quad = (a, b, c, d, s) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (s) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s);
  }
  // settle on the surface; normals from the gradient
  const P = Float32Array.from(pos), N = new Float32Array(P.length), e = h * 0.2;
  const grad = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = len(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
  for (let i = 0; i < P.length; i += 3) {
    for (let r = 0; r < 2; r++) { const g = grad(P[i], P[i + 1], P[i + 2]), d = clamp(f(P[i], P[i + 1], P[i + 2]) / Math.max(0.5, g[3]), -h * 0.6, h * 0.6); for (let j = 0; j < 3; j++) P[i + j] -= g[j] * d; }
    const g = grad(P[i], P[i + 1], P[i + 2]); N.set(g.slice(0, 3), i);
  }
  return { pos: P, nrm: N, idx: Uint32Array.from(idx) };
}
