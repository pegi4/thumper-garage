// Garments: a strip of the body's surface, let out, then draped over the body while it moves from
// the A-pose into the riding pose. Position-based cloth; the folds come from the spare length.
import { adjacency, normals, skin } from './body.mjs';

/** The body surface where keep(x, y, z, vertex) >= 0, cut exactly on the zero line, then subdivided. */
export function cut(body, w, keep, levels = 1) {
  const map = new Map(), pos = [], wi = [], ww = [], idx = [];
  const add = i => {
    if (map.has(i)) return map.get(i);
    const k = pos.length / 3; map.set(i, k);
    for (let j = 0; j < 3; j++) pos.push(body.pos[i * 3 + j]);
    for (let j = 0; j < 4; j++) { wi.push(w.wi[i * 4 + j]); ww.push(w.ww[i * 4 + j]); }
    return k;
  };
  const val = Float32Array.from({ length: body.pos.length / 3 }, (_, i) => keep(body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2], i)), cuts = new Map();
  const between = (a, b) => { // a kept, b not
    const key = a + '_' + b; if (cuts.has(key)) return cuts.get(key);
    const k = pos.length / 3; cuts.set(key, k);
    const t = val[a] / (val[a] - val[b]), m = new Map();
    for (let j = 0; j < 3; j++) pos.push(body.pos[a * 3 + j] + t * (body.pos[b * 3 + j] - body.pos[a * 3 + j]));
    for (const [v, f] of [[a, 1 - t], [b, t]]) for (let j = 0; j < 4; j++) { const q = w.ww[v * 4 + j] * f; if (q) m.set(w.wi[v * 4 + j], (m.get(w.wi[v * 4 + j]) || 0) + q); }
    const top = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0);
    for (let j = 0; j < 4; j++) { wi.push(top[j]?.[0] || 0); ww.push((top[j]?.[1] || 0) / sum); }
    return k;
  };
  for (let k = 0; k < body.idx.length; k += 3) {
    const t = [0, 1, 2].map(j => body.idx[k + j]), poly = [];
    for (let j = 0; j < 3; j++) {
      const a = t[j], b = t[(j + 1) % 3];
      if (val[a] >= 0) { poly.push(add(a)); if (val[b] < 0) poly.push(between(a, b)); } else if (val[b] >= 0) poly.push(between(b, a));
    }
    for (let j = 2; j < poly.length; j++) idx.push(poly[0], poly[j - 1], poly[j]);
  }
  let g = { pos, wi, ww, idx };
  for (let l = 0; l < levels; l++) g = split(g);
  return { pos: Float32Array.from(g.pos), wi: Uint8Array.from(g.wi), ww: Float32Array.from(g.ww), idx: Uint32Array.from(g.idx) };
}

function split(g) {
  const pos = [...g.pos], wi = [...g.wi], ww = [...g.ww], idx = [], mid = new Map();
  const half = (a, b) => {
    const key = a < b ? a * 1e6 + b : b * 1e6 + a;
    if (mid.has(key)) return mid.get(key);
    const k = pos.length / 3; mid.set(key, k);
    for (let j = 0; j < 3; j++) pos.push((pos[a * 3 + j] + pos[b * 3 + j]) / 2);
    const m = new Map();
    for (const v of [a, b]) for (let j = 0; j < 4; j++) { const q = ww[v * 4 + j]; if (q) m.set(wi[v * 4 + j], (m.get(wi[v * 4 + j]) || 0) + q / 2); }
    const top = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0);
    for (let j = 0; j < 4; j++) { wi.push(top[j]?.[0] || 0); ww.push((top[j]?.[1] || 0) / sum); }
    return k;
  };
  for (let k = 0; k < g.idx.length; k += 3) {
    const [a, b, c] = [g.idx[k], g.idx[k + 1], g.idx[k + 2]], ab = half(a, b), bc = half(b, c), ca = half(c, a);
    idx.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { pos, wi, ww, idx };
}

export function relax(pos, adj, rounds, amount = 0.5, fixed = null) {
  const t = new Float32Array(pos.length);
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < adj.length; i++) {
      let x = 0, y = 0, z = 0; const n = adj[i].size || 1;
      for (const j of adj[i]) { x += pos[j * 3]; y += pos[j * 3 + 1]; z += pos[j * 3 + 2]; }
      const a = fixed?.[i] ? 0 : amount;
      t[i * 3] = pos[i * 3] + a * (x / n - pos[i * 3]); t[i * 3 + 1] = pos[i * 3 + 1] + a * (y / n - pos[i * 3 + 1]); t[i * 3 + 2] = pos[i * 3 + 2] + a * (z / n - pos[i * 3 + 2]);
    }
    pos.set(t);
  }
}

class Grid {
  constructor(cell) { this.c = cell; this.m = new Map(); }
  key(x, y, z) { return ((x + 50) / this.c | 0) * 73856093 ^ ((y + 50) / this.c | 0) * 19349663 ^ ((z + 50) / this.c | 0) * 83492791; }
  build(pos) { this.m.clear(); this.pos = pos; for (let i = 0; i < pos.length / 3; i++) { const k = this.key(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(i); } }
  near(x, y, z, fn) {
    const c = this.c;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
      const a = this.m.get(this.key(x + i * c, y + j * c, z + k * c)); if (a) for (const b of a) fn(b);
    }
  }
}

/**
 * Drape a garment.
 * o.offset(x,y,z) let-out at the start · o.ease rest length factor · o.gap(x,y,z) least distance to the body
 * o.pin(x,y,z) 0..1 how firmly a point follows the body · o.bend stiffness · o.padding(x,y,z) armour under it
 * o.squeeze(x,y,z) rest length factor at bands
 */
export function drape(body, w, track, g, o) {
  const n = g.pos.length / 3, adj = adjacency(n, g.idx);
  const A = g.pos, at = (f, i, d) => f ? f(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]) : d;
  // let the cloth out along smoothed normals
  const start = A.slice(); relax(start, adj, 3, 0.5, edgeMask(g.idx, n));
  const N = normals(start, g.idx); relax(N, adj, 4, 0.7);
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1, d = at(o.offset, i, 0.01) / 1.06;
    for (let j = 0; j < 3; j++) start[i * 3 + j] += N[i * 3 + j] / l * d;
  }
  const gap = Float32Array.from({ length: n }, (_, i) => at(o.gap, i, 0.004));
  const pin = Float32Array.from({ length: n }, (_, i) => at(o.pin, i, 0));
  const sq = Float32Array.from({ length: n }, (_, i) => at(o.squeeze, i, 1));
  const x = skin(start, g.wi, g.ww, track(0), new Float32Array(n * 3)), prev = x.slice(), goal = x.slice();
  // constraints: edges and the diagonal over every edge
  const E = [], seen = new Map();
  for (let k = 0; k < g.idx.length; k += 3) for (let j = 0; j < 3; j++) {
    const a = g.idx[k + j], b = g.idx[k + (j + 1) % 3], c = g.idx[k + (j + 2) % 3], key = Math.min(a, b) * 1e6 + Math.max(a, b);
    if (seen.has(key)) E.push([seen.get(key), c, 1]); else { seen.set(key, c); E.push([a, b, 0]); }
  }
  // spare length runs along the limb, so it gathers into folds across it
  const along = (a, b) => {
    const e = [0, 1, 2].map(j => A[a * 3 + j] - A[b * 3 + j]), l = Math.hypot(...e) || 1, g = o.grain?.(A[a * 3], A[a * 3 + 1], A[a * 3 + 2]) || [0, 1, 0];
    return (e[0] * g[0] + e[1] * g[1] + e[2] * g[2]) / l;
  };
  // shuffled order keeps the relaxation from pulling one way
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = E.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [E[i], E[j]] = [E[j], E[i]]; }
  const ei = Uint32Array.from(E.flatMap(e => [e[0], e[1]])), kind = Uint8Array.from(E.map(e => e[2]));
  const rest = Float32Array.from(E, ([a, b]) => Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]) * (o.ease ?? 1.03) * (sq[a] + sq[b]) / 2 * (1 + (o.slack ?? 0) * (o.slackAt?.(A[a * 3], A[a * 3 + 1], A[a * 3 + 2]) ?? 1) * along(a, b) ** 2));
  const bend = o.bend ?? 0.12;

  const B = new Float32Array(body.pos.length), Bn = new Float32Array(body.pos.length), grid = new Grid(0.035);
  const pad = body.pos.length / 3, padding = new Float32Array(pad);
  if (o.padding) for (let i = 0; i < pad; i++) padding[i] = o.padding(body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2]);
  const MOVE = o.move ?? 40, SETTLE = o.settle ?? 45, SUB = 6, ITER = 5, dt = 1 / 30 / SUB;
  const last = B.slice();
  for (let f = 0; f <= MOVE + SETTLE; f++) {
    const t = Math.min(1, f / MOVE), e = t * t * (3 - 2 * t), M = track(e);
    skin(body.pos, w.wi, w.ww, M, B); normals(B, body.idx, Bn);
    for (let i = 0; i < pad; i++) if (padding[i]) for (let j = 0; j < 3; j++) B[i * 3 + j] += Bn[i * 3 + j] * padding[i];
    if (!f) last.set(B);
    grid.build(B); skin(start, g.wi, g.ww, M, goal);
    for (let s = 0; s < SUB; s++) {
      for (let i = 0; i < n * 3; i += 3) {
        const damp = 0.965;
        for (let j = 0; j < 3; j++) { const v = (x[i + j] - prev[i + j]) * damp; prev[i + j] = x[i + j]; x[i + j] += v - (j === 1 ? (o.gravity ?? 9.8) * dt * dt : 0); }
        const p = pin[i / 3] ** 2; // soft pull to the body's own motion
        const h = Math.max(p, f < MOVE ? (o.follow ?? 0.03) : 0);
        if (h) for (let j = 0; j < 3; j++) { const q = (goal[i + j] - x[i + j]) * h; x[i + j] += q; prev[i + j] += q * 0.9; }
      }
      for (let k = 0; k < ITER; k++) {
        for (let q = 0; q < rest.length; q++) {
          const a = ei[q * 2] * 3, b = ei[q * 2 + 1] * 3;
          const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = Math.hypot(dx, dy, dz) || 1e-6;
          // cloth buckles rather than shortens: compression is weak on bends
          const c = (l - rest[q]) / l * 0.5 * (kind[q] ? bend : 0.85);
          x[a] += dx * c; x[a + 1] += dy * c; x[a + 2] += dz * c; x[b] -= dx * c; x[b + 1] -= dy * c; x[b + 2] -= dz * c;
        }
      }
      for (let i = 0; i < n; i++) {
        const a = i * 3; let sw = 0, d = 0, nx = 0, ny = 0, nz = 0, best = 1;
        const gx = goal[a] - x[a], gy = goal[a + 1] - x[a + 1], gz = goal[a + 2] - x[a + 2];
        grid.near(x[a], x[a + 1], x[a + 2], b => {
          const k = b * 3, rx = x[a] - B[k], ry = x[a + 1] - B[k + 1], rz = x[a + 2] - B[k + 2], r2 = rx * rx + ry * ry + rz * rz;
          if (r2 > 0.0016) return;
          // ignore a surface facing away from this point's own side of the body (arm against ribs)
          const q = 1 / (r2 + 2e-5) ** 2; best = Math.min(best, r2);
          sw += q; d += q * (rx * Bn[k] + ry * Bn[k + 1] + rz * Bn[k + 2]); nx += q * Bn[k]; ny += q * Bn[k + 1]; nz += q * Bn[k + 2];
        });
        if (!sw) { if (Math.hypot(gx, gy, gz) > 0.09) { x[a] += gx * 0.2; x[a + 1] += gy * 0.2; x[a + 2] += gz * 0.2; } continue; }
        const l = Math.hypot(nx, ny, nz) || 1; d /= sw;
        if (d < gap[i]) {
          const q = Math.min(0.02, gap[i] - d) / l; x[a] += nx * q; x[a + 1] += ny * q; x[a + 2] += nz * q;
          const fr = o.friction ?? 0.35; for (let j = 0; j < 3; j++) prev[a + j] += (x[a + j] - prev[a + j]) * fr;
        }
      }
    }
    last.set(B);
  }
  return { x, adj };
}

export function edgeMask(idx, n) {
  const c = new Map(), m = new Uint8Array(n);
  for (let k = 0; k < idx.length; k += 3) for (let j = 0; j < 3; j++) { const a = idx[k + j], b = idx[k + (j + 1) % 3], q = Math.min(a, b) * 1e6 + Math.max(a, b); c.set(q, (c.get(q) || 0) + 1); }
  for (const [q, v] of c) if (v === 1) { m[q % 1e6] = 1; m[q / 1e6 | 0] = 1; }
  return m;
}
