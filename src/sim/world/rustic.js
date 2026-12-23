// Farm furniture of an alpine valley: split-rail pasture fences, kozolci (Slovenian hayracks), herdsmen's huts and
// round bales. Everything is vertex-coloured and goes into the track-props mesh, so it adds no draw calls.
import * as THREE from 'three';
import { mulberry32, lerp } from '../noise.js';

const WOOD = [0.21, 0.145, 0.092], GREY = [0.30, 0.262, 0.212], SHINGLE = [0.170, 0.146, 0.120], HAY = [0.345, 0.268, 0.115], STONE = [0.31, 0.295, 0.265], DARK = [0.05, 0.042, 0.035];

class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  quad(a, b, c, d, col, k = 1, kTop = k) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const [q, f] of [[a, k], [b, k], [c, kTop], [b, k], [d, kTop], [c, kTop]]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(col[0] * f, col[1] * f, col[2] * f); }
  }
  /** Beam from A to B with a w x h section (h upwards); open ends unless `caps`. */
  beam(A, B, w, h, col, { caps = true, bottom = true, k0 = 1, k1 = 1 } = {}) {
    const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = Math.hypot(dx, dz);
    // vertical beams take their section from X/Z
    const s = L > 1e-4 ? [-dz / L * w / 2, 0, dx / L * w / 2] : [w / 2, 0, 0], u = L > 1e-4 ? [0, h / 2, 0] : [0, 0, h / 2];
    const P = (E, a, b) => [E[0] + s[0] * a + u[0] * b, E[1] + s[1] * a + u[1] * b, E[2] + s[2] * a + u[2] * b];
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      if (!bottom && i === 0) continue;
      const [a, b] = ring[i], [c, d] = ring[(i + 1) % 4], f = L > 1e-4 ? [0.6, 0.95, 1.08, 0.95][i] : 1;
      const q = [P(A, a, b), P(A, c, d), P(B, a, b), P(B, c, d)];
      if (L > 1e-4) this.quad(q[1], q[0], q[3], q[2], col, f * k0, f * k1); else this.quad(q[0], q[1], q[2], q[3], col, f * k0, f * k1);
    }
    if (caps) { this.quad(P(A, -1, -1), P(A, -1, 1), P(A, 1, -1), P(A, 1, 1), col, k0 * 0.9); this.quad(P(B, -1, -1), P(B, 1, -1), P(B, -1, 1), P(B, 1, 1), col, k1 * 0.9); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** Single hayrack: a row of posts with drying laths, partly hung with hay, under a narrow shingle roof. */
function kozolec(K, place, rng, bays) {
  const step = 2.7, L = bays * step, H = 4.7, at = (x, y, z) => place(x - L / 2, y, z);
  for (let i = 0; i <= bays; i++) {
    K.beam(at(i * step, -0.6, 0), at(i * step, H, 0), 0.26, 0.26, shade(GREY, 0.85 + rng() * 0.25), { caps: false, k0: 0.55 });
    K.beam(at(i * step, H - 0.75, 0), at(i * step, H + 0.05, 0.72), 0.12, 0.12, WOOD, { caps: false });
    K.beam(at(i * step, H - 0.75, 0), at(i * step, H + 0.05, -0.72), 0.12, 0.12, WOOD, { caps: false });
  }
  for (let r = 0; r < 8; r++) K.beam(at(-0.2, 0.75 + r * 0.5, 0.05), at(L + 0.2, 0.75 + r * 0.5 + (rng() - 0.5) * 0.06, 0.05), 0.07, 0.07, shade(GREY, 0.8 + rng() * 0.5), { caps: false });
  for (let i = 0; i < bays; i++) {
    if (rng() < 0.25) continue;
    const lo = rng() < 0.4 ? 2 : 0;
    for (let r = lo; r < 7; r++) {
      const y = 0.55 + r * 0.5, t = 0.24 + rng() * 0.09, c = shade(HAY, 0.62 + rng() * 0.62), a = i * step + 0.16 + rng() * 0.12, b = (i + 1) * step - 0.16 - rng() * 0.12;
      for (const s of [-1, 1]) K.quad(at(s > 0 ? a : b, y, s * t), at(s > 0 ? b : a, y, s * t), at(s > 0 ? a : b, y + 0.52, s * 0.09), at(s > 0 ? b : a, y + 0.52, s * 0.09), c, 0.62, 1.05);
    }
  }
  roof(K, at, -0.7, L + 0.7, H, 1.05, 0.72, rng);
}
/** Gable roof along local X: ridge height = eaves + rise. */
function roof(K, at, x0, x1, y, half, rise, rng, rows = 3) {
  for (const s of [-1, 1]) for (let r = 0; r < rows; r++) {
    // each course overlaps the one below it
    const a = r / rows - (r ? 0.05 : 0), b = (r + 1) / rows, c = shade(SHINGLE, 0.72 + rng() * 0.55), za = s * half * (1 - a), zb = s * half * (1 - b);
    const A = at(s > 0 ? x0 : x1, y + rise * a + 0.07, za), B = at(s > 0 ? x1 : x0, y + rise * a + 0.07, za), C = at(s > 0 ? x0 : x1, y + rise * b, zb), D = at(s > 0 ? x1 : x0, y + rise * b, zb);
    K.quad(A, B, C, D, c, 1.2, 0.72);
    K.quad(B, A, D, C, WOOD, 0.35); // underside
  }
}
/** Herdsman's hut: stone footing, plank walls, steep shingle roof. */
function hut(K, place, rng, w = 6.2, d = 4.6) {
  const H = 2.5, at = place, x = w / 2, z = d / 2, plank = (a, b, y0, y1, n, col) => {
    for (let i = 0; i < n; i++) { const p = (t) => a.map((v, k) => lerp(v, b[k], t)), A = p(i / n), B = p((i + 1) / n), c = shade(col, 0.62 + rng() * 0.72); K.quad(at(A[0], y0, A[1]), at(B[0], y0, B[1]), at(A[0], y1, A[1]), at(B[0], y1, B[1]), c, 0.8, 1); }
  };
  const C = [[-x, z], [x, z], [x, -z], [-x, -z]];
  for (let i = 0; i < 4; i++) { plank(C[i], C[(i + 1) % 4], -0.9, 0.45, 5, STONE); plank(C[i], C[(i + 1) % 4], 0.45, H, i % 2 ? 9 : 12, WOOD); }
  const rise = 2.5;
  for (const s of [-1, 1]) K.quad(at(s * x, H, s > 0 ? z : -z), at(s * x, H, s > 0 ? -z : z), at(s * x, H + rise, 0), at(s * x, H + rise, 0), WOOD, 0.95);
  roof(K, at, -x - 0.6, x + 0.6, H - 0.38, z + 0.62, rise + 0.55, rng, 5);
  const e = 0.03;
  K.quad(at(-0.5, 0.1, z + e), at(0.5, 0.1, z + e), at(-0.5, 2.05, z + e), at(0.5, 2.05, z + e), DARK);
  for (const wx of [-1.95, 1.95]) { K.quad(at(wx - 0.5, 1.05, z + e), at(wx + 0.5, 1.05, z + e), at(wx - 0.5, 1.85, z + e), at(wx + 0.5, 1.85, z + e), [0.36, 0.34, 0.29]); K.quad(at(wx - 0.4, 1.13, z + 2 * e), at(wx + 0.4, 1.13, z + 2 * e), at(wx - 0.4, 1.77, z + 2 * e), at(wx + 0.4, 1.77, z + 2 * e), DARK); }
  K.beam(at(1.5, H + 0.9, -0.9), at(1.5, H + rise + 0.75, -0.9), 0.5, 0.5, STONE);
}
/** Round hay bale lying on its side. */
function roundBale(K, place, rng) {
  const R = 0.72, W = 0.62, N = 12, c = shade(HAY, 0.85 + rng() * 0.3), P = (i, s, r = R) => { const a = (i / N) * Math.PI * 2; return place(s * W, R * 0.94 + Math.sin(a) * r, Math.cos(a) * r); };
  for (let i = 0; i < N; i++) {
    const f = (k) => 0.55 + 0.5 * (0.5 + 0.5 * Math.sin((k / N) * Math.PI * 2));
    const a = P(i, -1), b = P(i, 1), d = P(i + 1, -1), e = P(i + 1, 1);
    K.quad(b, a, e, d, c, f(i), f(i + 1));
    for (const s of [-1, 1]) { const m = place(s * W, R * 0.94, 0), q = [P(i, s), P(i + 1, s)]; if (s < 0) q.reverse(); K.quad(q[0], q[1], m, m, shade(c, 0.86), f(i), 0.62); }
  }
}

/**
 * @param world  height / trail queries, collide()
 * @param addObstacle (x, z, r, kind, options)
 * @returns {THREE.BufferGeometry} one merged vertex-coloured geometry
 */
export function rusticGeometry(world, addObstacle) {
  const K = new Kit(), rng = mulberry32(world.seed * 23 + 5), T = world.track, t = world.trail, q = {};
  const H = (x, z) => world.heightNoBumps(x, z);
  const free = (x, z, r) => { const n = t.nearest(x, z, q); if (n && Math.abs(n.d) < t.at(T.hw, n.s) + r) return false; return !world.collide(x, z, r * 0.7); };
  const inRect = (R, x, z, m) => x > R.x0 - m && x < R.x1 + m && z > R.z0 - m && z < R.z1 + m;
  const open = (x, z, r) => free(x, z, r) && !inRect(T.parkRect, x, z, r) && !inRect(T.paddockRect, x, z, r) && !inRect(T.startZone, x, z, 2)
    && !(T.hill.nearest(x, z, q) && Math.abs(q.d) < T.hillHW + r) && !(T.creek.nearest(x, z, q) && Math.abs(q.d) < T.creekHW + r);
  const frame = (x, z, yaw, y0 = null) => { const c = Math.cos(yaw), s = Math.sin(yaw), y = y0 ?? H(x, z); return (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c]; };

  // ── split-rail fences beside the fire road, the start straight and the whoops
  const fence = (s0, s1, side, off) => {
    // free posts first: a stretch shorter than three spans is left out
    let run = [];
    const build = () => {
      const posts = run; run = [];
      if (posts.length < 4) return;
      posts.forEach((P, i) => {
        const [x, y, z] = P;
        K.beam([x, y - 0.3, z], [x + (rng() - 0.5) * 0.08, y + 1.12 + rng() * 0.14, z + (rng() - 0.5) * 0.08], 0.13, 0.13, shade(GREY, 0.7 + rng() * 0.45), { k0: 0.5, k1: 1.1 });
        const Q = posts[i - 1];
        if (Q) for (const h of [0.42, 0.92]) K.beam([Q[0], Q[1] + h + (rng() - 0.5) * 0.09, Q[2]], [x, y + h + (rng() - 0.5) * 0.09, z], 0.07, 0.11, shade(GREY, 0.7 + rng() * 0.5), { caps: false });
      });
      for (let i = 0; i < posts.length - 1; i += 4) {
        const a = posts[i], b = posts[Math.min(posts.length - 1, i + 4)];
        addObstacle((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 0.12, 'fence', { shape: 'capsule', ax: a[0], az: a[2], bx: b[0], bz: b[2], height: 1.15 });
      }
    };
    for (let s = s0; s < s1; s += 2.9) {
      const p = t.sample(s), d = side * (t.at(T.hw, s) + off), x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      if (open(x, z, off - 1)) run.push([x, H(x, z), z]); else build();
    }
    build();
  };
  const sec = (id) => T.sections.find((S) => S.id === id);
  const fr = sec('fireroad');
  if (fr) { fence(fr.s0 + 12, fr.s0 + 190, 1, 6.2); fence(fr.s0 + 70, fr.s1 - 16, -1, 6.6); }
  const wh = sec('whoops'); if (wh) fence(wh.s0, wh.s1 - 10, 1, 8);
  const ds = sec('descent'); if (ds) fence(ds.s0 + 60, ds.s1 - 8, -1, 8);
  const jp = sec('jumps'); if (jp) fence(jp.s0, jp.s1, 1, 9);

  // ── buildings and hayracks: first free, fairly level spot near a given place on the loop
  const site = (s, side, d0, r, yaw, build, box) => {
    for (let k = 0; k < 24; k++) {
      const p = t.sample(s + (k % 6) * 7), d = side * (d0 + Math.floor(k / 6) * 8), x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      if (!open(x, z, r)) continue;
      const hs = [H(x - r * 0.6, z), H(x + r * 0.6, z), H(x, z - r * 0.6), H(x, z + r * 0.6)], lo = Math.min(...hs), hi = Math.max(...hs);
      if (hi - lo > r * 0.22) continue;
      const a = p.heading + yaw;
      build(frame(x, z, a, (lo + hi) / 2));
      addObstacle(x, z, r, 'building', { shape: 'box', hx: box[0], hz: box[1], yaw: a, height: box[2] });
      return;
    }
  };
  site(120, 1, 26, 8, 0.25, (at) => kozolec(K, at, rng, 5), [6.9, 0.4, 5]);
  site(330, -1, 30, 8, 1.2, (at) => kozolec(K, at, rng, 4), [5.6, 0.4, 5]);
  site(540, 1, 24, 7, -0.35, (at) => kozolec(K, at, rng, 4), [5.6, 0.4, 5]);
  site(760, -1, 34, 7, 0.1, (at) => hut(K, at, rng), [3.3, 2.5, 5]);
  site(985, -1, 20, 8, 0.4, (at) => kozolec(K, at, rng, 5), [6.9, 0.4, 5]);
  site(1125, 1, 30, 7, 2.9, (at) => hut(K, at, rng), [3.3, 2.5, 5]);
  site(1350, -1, 22, 8, 0.3, (at) => kozolec(K, at, rng, 4), [5.6, 0.4, 5]);
  site(1960, 1, 24, 7, 0.5, (at) => hut(K, at, rng, 5.4, 4.2), [2.9, 2.3, 5]);
  site(2130, 1, 24, 8, -0.3, (at) => kozolec(K, at, rng, 5), [6.9, 0.4, 5]);
  site(2270, 1, 26, 8, 0.3, (at) => kozolec(K, at, rng, 4), [5.6, 0.4, 5]);
  // ── round bales left on the mown meadows
  for (let k = 0, n = 0; k < 160 && n < 26; k++) {
    const p = t.sample(rng() * t.length), d = (rng() < 0.5 ? -1 : 1) * (16 + rng() * 40), x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d, yaw = rng() * 6.28;
    if (!open(x, z, 9) || world._treeShade(x, z) > 0) continue;
    roundBale(K, frame(x, z, yaw), rng);
    addObstacle(x, z, 0.8, 'building', { shape: 'circle', height: 1.4 });
    n++;
  }
  return K.geometry();
}
