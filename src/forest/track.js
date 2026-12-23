// The forest road as ground for the ride simulation (src/sim/physics.js): height, what the tyre stands on, and the
// things a motorcycle can run into. Pure numbers, no three.js, so tools/forest-ride-test.mjs reads it without a browser.
import { noise, smooth } from './path.js';

/** What a tyre finds here, on top of the table in physics.js. Estimates for enduro tyres in the rain. */
export const SURFACES = {
  wet: { label: 'Wet road', mu: 0.74, kp: 0.1, slide: 0.78, crr: 0.018 },
  puddle: { label: 'Puddle', mu: 0.52, kp: 0.14, slide: 0.85, crr: 0.055, wet: true },
  verge: { label: 'Wet grass', mu: 0.46, kp: 0.18, slide: 0.85, crr: 0.085 },
  litter: { label: 'Forest floor', mu: 0.5, kp: 0.2, slide: 0.9, crr: 0.12 },
};

// The puddles are drawn by the tarmac shader (ground.js). These are the same noise functions in the same precision,
// without the fine detail of the stones, so the splash comes where the water is.
const F = Math.fround, fr = (x) => F(x - Math.floor(x));
function h21(x, y) {
  let a = fr(F(x * F(0.1031))), b = fr(F(y * F(0.1031))), c = a;
  const d = F(F(a * F(b + F(33.33))) + F(b * F(c + F(33.33))) + F(c * F(a + F(33.33))));
  a = F(a + d); b = F(b + d); c = F(c + d);
  return fr(F(F(a + b) * c));
}
function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (h21(i, j) * (1 - u) + h21(i + 1, j) * u) * (1 - v) + (h21(i, j + 1) * (1 - u) + h21(i + 1, j + 1) * u) * v;
}
/** How deep the water stands at s along the road and d across it: `depth` in ground.js without the grain of the stones and
 *  the repairs. The picture shows water from about 0 on, and a flat mirror from 0.1. */
export function depth(s, d, half) {
  const g = Math.sign(d), e = half - Math.abs(d) + (vn(s * 1.3, g * 5) - 0.5) * 0.34 + (vn(s * 6, g * 9) - 0.5) * 0.12, tr = Math.exp(-(((Math.abs(d) - 0.95) / 0.42) ** 2));
  const x = (s + (vn(s * 1.3 + 5, d * 1.3 + 5) - 0.5) * 0.9 + (vn(s * 5 + 25, d * 5 + 25) - 0.5) * 0.12) * 0.15, y = (d + (vn(s * 1.7 + 15, d * 1.7 + 15) - 0.5) * 0.34 + (vn(s * 6 + 35, d * 6 + 35) - 0.5) * 0.12) * 0.95;
  const low = vn(x + 11, y + 2) * 0.5 + vn((0.8 * x - 0.6 * y) * 2.3 + 30, (0.6 * x + 0.8 * y) * 2.3 + 30) * 0.32 + vn((0.6 * x + 0.8 * y) * 5.1 + 61, (0.6 * y - 0.8 * x) * 5.1 + 61) * 0.18;
  return low + tr * 0.075 + smooth(0.9, 0.1, e) * 0.085 - 0.612;
}
/** 0 damp stone .. 1 water that pushes back and splashes. A wheel only feels the deeper part of what is drawn. */
export const puddle = (s, d, half) => (half - Math.abs(d) < 0.05 ? 0 : smooth(0.03, 0.1, depth(s, d, half)));

/** Unevenness of the tarmac under a wheel, metres: long waves, old repairs, now and then a hole. */
export function bump(s, d) {
  const n = (x, y) => noise(x, y) - 0.5, cell = Math.floor(s / 23), h = noise(cell * 7.7, 3), u = s - (cell + 0.2 + 0.6 * h) * 23;
  return n(s * 0.16, d * 0.3) * 0.05 + n(s * 0.55, d + 9) * 0.02 + n(s * 2.1, d * 2 + 20) * 0.006 + (h > 0.42 ? -0.026 * Math.exp(-u * u * 7) : 0.016 * Math.exp(-u * u * 1.4));
}

const FENCES = [[-1, 20, 88], [1, 1330, 1392], [-1, 2330, 2400]]; // the old ones beside the fields' own (props.js)

export class ForestTrack {
  /** @param road Road (path.js) @param trunks [{s, d}] grown trees (plants.js) */
  constructor(road, trunks = []) {
    this.road = road; this.trunks = trunks; this.surfaces = SURFACES; this.hint = 0; this.c = {}; this.q = { s: 0, d: 0 }; this.onBreak = null;
  }

  /** World point → {s, d}: the same object every time. Fast near the last answer, safe after a jump (seek). */
  find(x, z, out = this.q) {
    const R = this.road, c = this.c; let s = this.hint, ds = 0;
    for (let i = 0; i < 8; i++) { R.at(s, c); const px = x - c.x, pz = z - c.z; ds = (px * c.tx + pz * c.tz) / Math.max(0.2, 1 - c.k * (pz * c.tx - px * c.tz)); s += Math.max(-20, Math.min(20, ds)); if (Math.abs(ds) < 0.03) break; }
    // the last few centimetres go in a straight line
    out.d = -(x - c.x) * c.tz + (z - c.z) * c.tx; out.s = ((s % R.length) + R.length) % R.length; this.hint = out.s;
    return out;
  }
  /** Start looking from here (metres along the road), or with no number from the nearest of all. */
  seek(s, x, z) {
    if (Number.isFinite(s)) { this.hint = s; return; }
    const R = this.road; let best = Infinity;
    for (let i = 0; i < R.length; i += 12) { R.at(i, this.c); const q = (this.c.x - x) ** 2 + (this.c.z - z) ** 2; if (q < best) { best = q; this.hint = i; } }
  }

  height(x, z) {
    const q = this.find(x, z), c = this.c, e = Math.abs(q.d) - this.road.half;
    c.y += c.slope * ((x - c.x) * c.tx + (z - c.z) * c.tz);
    // off the tarmac the old surface ends and the ground's own shape takes over
    const y = this.road.ground(q.s, q.d, c);
    return e > 0.6 ? y : y + bump(q.s, q.d) * (e < 0 ? 1 : 1 - e / 0.6);
  }
  surface(x, z) {
    const q = this.find(x, z), e = Math.abs(q.d) - this.road.half;
    if (e < 0.05) return puddle(q.s, q.d, this.road.half) > 0.5 ? 'puddle' : 'wet';
    return e < 2.2 || this.road.open(q.s, q.d > 0 ? 1 : -1) > 0.5 ? 'verge' : 'litter';
  }

  /** 0 on the road and its verge .. 1 deep in the undergrowth: how hard stalks and boughs hold a motorcycle back. */
  thicket(s, d) { const side = d > 0 ? 1 : -1; return smooth(1.1, 4.5, Math.abs(d) - this.road.half) * (1 - 0.6 * this.road.open(s, side)); }

  /** Called by the collider when something thin is ridden over. id: place in props(). */
  breakProp(id, info) { const o = (this._solid || (this._solid = this.props()))[id]; if (o?.post != null) this.onBreak?.(o.post, info); }

  /**
   * Where to stand to look at a fallen motorcycle at (x, z): `far` metres from it, no trunk or log in the way, not behind
   * a bank, rather towards the road and not across from (fx, fz), where the rider is now. -> { x, y, z, clear }
   */
  lookout(x, z, fx, fz, far = 3.2) {
    const hint = this.hint, solid = (this._solid || (this._solid = this.props())).filter((o) => o.kind !== 'fence' && !o.breakable && Math.hypot(o.x - x, o.z - z) < far * 1.4 + 3), q = this.find(x, z), d0 = Math.abs(q.d), y = this.height(x, z);
    let best = null, top = -Infinity;
    for (const k of [1, 0.8, 1.25]) for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2, cx = x + Math.cos(a) * far * k, cz = z + Math.sin(a) * far * k, ground = this.height(cx, cz), d = Math.abs(this.q.d), cy = Math.max(ground + 1.25, y + 0.9); let block = 0;
      for (const o of solid) { const ax = o.ax ?? o.x, az = o.az ?? o.z, bx = o.bx ?? o.x, bz = o.bz ?? o.z; for (let j = 0; j <= 3; j++) { const ox = ax + (bx - ax) * j / 3, oz = az + (bz - az) * j / 3, t = Math.max(0, Math.min(1, ((ox - cx) * (x - cx) + (oz - cz) * (z - cz)) / (far * k) ** 2)), l = Math.hypot(cx + (x - cx) * t - ox, cz + (z - cz) * t - oz) - o.r; block = Math.max(block, l < 0.42 ? 1 - l * 0.4 : l < 0.85 ? 0.2 : 0); if (t === 0 && l < 0.7) block = 1.2; } }
      for (const t of [0.35, 0.7]) if (this.height(cx + (x - cx) * t, cz + (z - cz) * t) + 0.3 > cy + (y + 0.4 - cy) * t) block = Math.max(block, 0.6);
      const score = -100 * block - 0.45 * (d - d0) - 0.22 * Math.hypot(cx - fx, cz - fz) - (k === 1 ? 0 : 0.4) - Math.max(0, cy - y - 2.2); if (score > top) { top = score; best = { x: cx, y: cy, z: cz, clear: block < 0.5 }; }
    }
    this.hint = hint; return best;
  }

  /** The place on the road at s, d across it: { x, y, z, heading } (heading 0 = +X, + = left). */
  pose(s, d = 0) {
    const c = this.road.at(s, {}); return { x: c.x - c.tz * d, y: c.y, z: c.z + c.tx * d, heading: Math.atan2(-c.tz, c.tx) };
  }

  /** Moves a point (a thrown rider's head) out of the trunks and log stacks it would end up in. */
  keepOut(p, room = 0.6) {
    for (const o of this._solid || (this._solid = this.props())) {
      if (p.y > this.road.at(this.hint, this.c).y + o.height + room) continue;
      let x = o.x, z = o.z; if (o.shape === 'capsule') { if (o.kind === 'fence') continue; const bx = o.bx - o.ax, bz = o.bz - o.az, t = Math.max(0, Math.min(1, ((p.x - o.ax) * bx + (p.z - o.az) * bz) / (bx * bx + bz * bz))); x = o.ax + bx * t; z = o.az + bz * t; }
      const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz), r = o.r + room; if (l < r) { const k = r / Math.max(l, 1e-3); p.x = x + dx * k; p.z = z + dz * k; }
    }
  }

  /** Everything solid, in the form PropCollider reads. */
  props() {
    const R = this.road, H = R.half, out = [], p = (s, d) => { const q = this.pose(s, d); return [q.x, q.z]; };
    for (const t of this.trunks) { const [x, z] = p(t.s, t.d); out.push({ kind: 'tree', x, z, r: t.r ?? 0.24, height: 12, soft: false }); }
    let n = 0; // the posts are thin plastic: they go over and cost a little speed
    for (const [s, side, e] of R.posts) { const [x, z] = p(s, side * (H + e)); out.push({ kind: 'marker post', x, z, r: 0.06, height: 1, soft: true, breakable: true, knock: 0.22, post: n }); n++; }
    const bar = (kind, a, b, r, height) => out.push({ kind, shape: 'capsule', x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, ax: a[0], az: a[1], bx: b[0], bz: b[1], r, height, soft: false });
    for (const [s, side] of R.stacks) bar('stack of logs', p(s - 1.5, side * (H + 2.6)), p(s + 1.5, side * (H + 2.6)), 0.9, 1.6);
    for (const [side, from, to] of R.fields.map(([a, b, c]) => [a, b - 6, c + 6]).concat(FENCES)) {
      let last = null; for (let i = 0, n = Math.round((to - from) / 3); i <= n; i++) { const s = from + i * 3, a = p(s, side * (H + 1.75 + 0.22 * Math.sin(s * 0.13))); if (last) bar('fence', last, a, 0.07, 1.3); last = a; }
    }
    return out;
  }
}
