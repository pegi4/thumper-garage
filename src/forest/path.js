// The road as pure numbers: a closed centre line, its height, banking and cross-section. No three.js, no DOM.
// The world is built from it and the ride drives on it; real physics can use project() and ground() instead.
const TAU = Math.PI * 2;
export const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth value noise, 0..1. */
export function noise(x, y = 0) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const WAVES = [[2, 34, 1.1], [3, 26, 4.0], [5, 22, 0.4], [7, 15, 2.2], [11, 10.5, 5.1], [16, 6.6, 3.3], [23, 3.1, 0.9]];
const HILLS = [[3, 5.5, 0.6], [7, 2.8, 2.9], [13, 1.55, 4.4], [24, 0.8, 1.3], [41, 0.34, 0.2]];

// How the stage changes: open fields on one side (+1 right, -1 left) and stretches of dense, dark wood. [side, from, to] / [from, to]
const FIELDS = [[1, 352, 462], [-1, 1078, 1186], [1, 1575, 1672], [-1, 1896, 1968], [1, 2556, 2668]], DARK = [[195, 320], [660, 790], [1400, 1540], [2030, 2190], [2740, 2850]];
export class Road {
  constructor() {
    this.fields = FIELDS; { const R = rng(5); this.posts = []; for (let s = 14, i = 0; s < 2890; s += 25 + R() * 8, i++) { const side = i % 2 ? 1 : -1; this.posts.push([s, side, .50 + R() * .22, R()]); } } this.stacks = [118, 212, 505, 640, 812, 985, 1255, 1470, 1545, 1760, 2052, 2255, 2445, 2745].map((s, i) => [s, (i % 2 ? -1 : 1) * (this.open(s, i % 2 ? -1 : 1) > .2 ? -1 : 1)]);  this.half = 2.35;                 // tarmac half width, metres
    const R = 430, N = 24000, r = t => WAVES.reduce((v, [k, a, p]) => v + a * Math.sin(k * t + p), R);
    let L = 0, px = r(0), pz = 0; const S = [0], T = [0];
    for (let i = 1; i <= N; i++) { const t = i / N * TAU, q = r(t), x = q * Math.cos(t), z = q * Math.sin(t); L += Math.hypot(x - px, z - pz); px = x; pz = z; S.push(L); T.push(t); }
    this.length = L; const n = this.n = Math.round(L), h = this.step = L / n;
    const X = this.X = new Float64Array(n), Z = this.Z = new Float64Array(n), Y = this.Y = new Float64Array(n);
    for (let i = 0, j = 0; i < n; i++) { const s = i * h; while (S[j + 1] < s) j++; const t = T[j] + (T[j + 1] - T[j]) * (s - S[j]) / (S[j + 1] - S[j]), q = r(t), f = s / L * TAU; X[i] = q * Math.cos(t); Z[i] = q * Math.sin(t); Y[i] = HILLS.reduce((v, [k, a, p]) => v + a * Math.sin(k * f + p), 0); }
    const w = i => (i + n) % n, der = A => Float64Array.from(A, (_, i) => (A[w(i + 1)] - A[w(i - 1)]) / 2);
    this.TX = der(X); this.TZ = der(Z); this.TY = der(Y);
    const K = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = w(i - 3), b = w(i + 3), la = Math.hypot(this.TX[a], this.TZ[a]), lb = Math.hypot(this.TX[b], this.TZ[b]); K[i] = (this.TX[a] * this.TZ[b] - this.TZ[a] * this.TX[b]) / la / lb / (6 * h); }
    this.K = K;                      // curvature, + = turns right (towards +d)
  }

  /** Centre line at s: position, unit heading (tx, tz), slope, curvature. The right-hand normal is (-tz, tx). */
  at(s, o = {}) {
    const n = this.n, f = ((s / this.step) % n + n) % n, i = Math.floor(f), j = (i + 1) % n, t = f - i, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = 3 * t2 - 2 * t3, d = t3 - t2;
    const H = (P, D) => a * P[i] + b * D[i] + c * P[j] + d * D[j];
    o.x = H(this.X, this.TX); o.z = H(this.Z, this.TZ); o.y = H(this.Y, this.TY);
    const tx = this.TX[i] + (this.TX[j] - this.TX[i]) * t, tz = this.TZ[i] + (this.TZ[j] - this.TZ[i]) * t, l = Math.hypot(tx, tz);
    o.tx = tx / l; o.tz = tz / l; o.slope = (this.TY[i] + (this.TY[j] - this.TY[i]) * t) / this.step; o.k = this.K[i] + (this.K[j] - this.K[i]) * t; o.s = s;
    return o;
  }

  /** 0 closed wood .. 1 open field on that side. */
  open(s, side) { let o = 0; for (const [d, a, b] of FIELDS) if (d === side) o = Math.max(o, smooth(a - 8, a + 14, s) * smooth(b + 8, b - 14, s)); return o; }
  /** 0 .. 1: how dense and dark the wood is. */
  dark(s) { let o = 0; for (const [a, b] of DARK) o = Math.max(o, smooth(a - 25, a + 25, s) * smooth(b + 25, b - 25, s)); return o; }

  /** Superelevation: the outside of a bend is higher. */
  cant(k) { return -Math.max(-0.055, Math.min(0.055, k * 4)); }

  /** Height of the ground at lateral offset d (+ right), including banks and ditches. c: at(s). */
  ground(s, d, c = this.at(s, this._c || (this._c = {}))) {
    const e = Math.abs(d), h = this.half, road = c.y + d * this.cant(c.k) - 0.018 * e;
    const t = e - h - 0.25; if (t <= 0) return road;
    const side = d > 0 ? 1 : -1, x = c.x - c.tz * d, z = c.z + c.tx * d, L = this.length, w = s / L * 38; // the noise along s closes on itself
    const lo = noise(w % 38 < 0 ? w + 38 : w % 38, side * 7.3 + 20), wrap = smooth(0, 1.5, w) * smooth(38, 36.5, w);
    const op = this.open(((s % L) + L) % L, side), A = (-0.9 + 4.6 * lo * lo) * wrap * (1 - op) - .55 * op, edge = c.y + side * (h + 0.25) * this.cant(c.k) - 0.018 * (h + 0.25);
    const rough = (noise(x * 0.33, z * 0.33) - 0.5) * 0.75 + (noise(x * 1.1 + 40, z * 1.1) - 0.5) * 0.22;
    return edge - 0.24 * smooth(0, 0.7, t) * smooth(2.4, 1.0, t) + A * smooth(0.7, 6.5, t) + Math.max(0, t - 5) * 0.05 * (A > 0 ? 1 : -0.6) + rough * smooth(0.2, 2.5, t) - 0.05 * smooth(0, 0.3, t);
  }

  /** World point -> {s, d}. hint: a near s. */
  project(x, z, hint = 0) {
    let s = hint; const c = {};
    for (let i = 0; i < 8; i++) { this.at(s, c); const ds = (x - c.x) * c.tx + (z - c.z) * c.tz; s += ds; if (Math.abs(ds) < 1e-3) break; }
    this.at(s, c); return { s, d: -(x - c.x) * c.tz + (z - c.z) * c.tx };
  }
}
