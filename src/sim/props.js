// ─────────────────────────────────────────────────────────────────────────────
// PropRegistry — every collidable thing standing in the ride world (PLAN §3 / §4.2), owned by
// the world builder. Props are vertical extrusions of a 2D shape, so all queries are 2D:
//
//   const reg = new PropRegistry();
//   const id = reg.add({ kind: 'tree', shape: 'circle', x, z, r, height });        // flags from KIND_DEFAULTS
//   reg.add({ kind: 'log', shape: 'capsule', ax, az, bx, bz, r });
//   reg.add({ kind: 'van', shape: 'box', x, z, hx, hz, yaw });                     // yaw: 0 = +X, + = left (like the bike)
//   reg.query(x, z, r, out = [])  → PropHit[]   overlaps of a circle (out reused; a fresh hit object
//                                               per overlap only — the no-hit path allocates nothing)
//   reg.list                      → the records ({id, kind, shape, x, z, r, ax…, hx…, yaw, height, soft,
//                                   restitution, friction, breakable, collidable, base})
//   reg.break(id)                 → a breakable prop stops colliding (onBreak callback animates it)
//   reg.first(x, z, r)            → kind of the first overlap or false (legacy world.collide)
//   reg.segment(from, to, radius) → free fraction 0..1 of a swept sphere against the props (vertical extent
//                                   base … base + height is respected, so the camera passes over low rocks)
//
// PropHit: { id, kind, shape, nx, nz (unit, prop → query centre), depth (> 0), height, base, soft,
//            restitution, friction, breakable }
// Spatial hash: 8 m cells, a prop is stored in every cell its bounding circle touches.
// No DOM, no THREE: node-safe (tools/world-audit.mjs, feel-test).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Per-kind defaults (PLAN §5.4, GAME-DESIGN §7.4): only trees, rocks, logs and buildings are solid;
 * signs, arch legs, posts and bales give way (soft, low restitution); tape and flags never collide.
 */
export const KIND_DEFAULTS = {
  tree: { shape: 'circle', height: 12, soft: false, restitution: 0.25, friction: 0.35 },
  rock: { shape: 'circle', height: 1.2, soft: false, restitution: 0.3, friction: 0.3 },
  log: { shape: 'capsule', height: 0.5, soft: false, restitution: 0.2, friction: 0.4 },
  van: { shape: 'box', height: 2.4, soft: false, restitution: 0.25, friction: 0.25 },
  building: { shape: 'box', height: 3, soft: false, restitution: 0.25, friction: 0.25 },
  // bales get knocked over (r3 B1: a box that never gives way stopped the bike dead): the hit takes
  // `knock` of the approach (normal) speed off the bike and the bale tumbles away (world.js animates it)
  bale: { shape: 'box', height: 0.5, soft: true, restitution: 0.1, friction: 0.5, breakable: true, knock: 0.3 },
  gate: { shape: 'circle', height: 4.8, soft: true, restitution: 0.1, friction: 0.3 },
  arch: { shape: 'circle', height: 0.6, soft: true, restitution: 0.1, friction: 0.3 },
  sign: { shape: 'circle', height: 1.7, soft: true, restitution: 0.1, friction: 0.3 },
  post: { shape: 'circle', height: 1.1, soft: true, restitution: 0.1, friction: 0.3 },
  fence: { shape: 'capsule', height: 1.1, soft: true, restitution: 0.15, friction: 0.3 },
  tent: { shape: 'circle', height: 2.2, soft: true, restitution: 0.1, friction: 0.5 },
  bike: { shape: 'circle', height: 1.2, soft: true, restitution: 0.1, friction: 0.4 },
  tape: { shape: 'capsule', height: 1, soft: true, restitution: 0, friction: 0, breakable: true, collidable: false },
  flag: { shape: 'circle', height: 1.5, soft: true, restitution: 0, friction: 0, collidable: false },
  cone: { shape: 'circle', height: 0.5, soft: true, restitution: 0.1, friction: 0.2, breakable: true },
};
const LEGACY_KIND = { 'hay bale': 'bale' };

const CS = 8;
const key = (i, j) => (i * 73856093) ^ (j * 19349663);

/** Hit prototype (fields read by bike/collide.js, camera and tools). */
const HIT = { id: -1, kind: '', shape: 'circle', nx: 0, nz: 0, depth: 0, height: 0, base: 0, soft: false, restitution: 0.25, friction: 0.3, breakable: false, knock: 0 };

export class PropRegistry {
  constructor() {
    this.list = [];
    this._grid = new Map();
    this._stamp = 0;
    this._seen = null; // Uint32Array per prop id (query de-duplication without a Set)
    this.onBreak = null;
  }

  /**
   * Register a prop. Missing fields come from KIND_DEFAULTS[kind].
   * @returns {number} id
   */
  add(o) {
    const kind = LEGACY_KIND[o.kind] || o.kind || 'rock';
    const d = KIND_DEFAULTS[kind] || KIND_DEFAULTS.rock;
    const p = {
      id: this.list.length, kind, shape: o.shape || d.shape,
      x: o.x ?? 0, z: o.z ?? 0, r: o.r ?? 0.4,
      height: o.height ?? d.height, base: o.base ?? 0,
      soft: o.soft ?? d.soft, restitution: o.restitution ?? d.restitution, friction: o.friction ?? d.friction,
      breakable: o.breakable ?? !!d.breakable, collidable: o.collidable ?? d.collidable ?? true,
      knock: o.knock ?? d.knock ?? 0,
      broken: false, tag: o.tag || null,
    };
    if (p.shape === 'capsule') {
      if (!Number.isFinite(o.ax)) { p.shape = 'circle'; } else {
        p.ax = o.ax; p.az = o.az; p.bx = o.bx; p.bz = o.bz;
        p.x = (o.ax + o.bx) / 2; p.z = (o.az + o.bz) / 2;
      }
    } else if (p.shape === 'box') {
      p.hx = o.hx ?? p.r; p.hz = o.hz ?? p.r; p.yaw = o.yaw ?? 0;
      p.r = Math.min(p.hx, p.hz);
    }
    p.bound = p.shape === 'capsule' ? Math.hypot(p.bx - p.ax, p.bz - p.az) / 2 + p.r : p.shape === 'box' ? Math.hypot(p.hx, p.hz) : p.r;
    this.list.push(p);
    if (p.collidable) this._insert(p);
    return p.id;
  }

  _insert(p) {
    const R = p.bound;
    const i0 = Math.floor((p.x - R) / CS), i1 = Math.floor((p.x + R) / CS);
    const j0 = Math.floor((p.z - R) / CS), j1 = Math.floor((p.z + R) / CS);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = key(i, j);
      let c = this._grid.get(k);
      if (!c) this._grid.set(k, (c = []));
      c.push(p);
    }
  }

  /** A breakable prop stops colliding (tape, cones, bales). `info` ({vx, vz} of the hitter) goes to onBreak. */
  break(id, info = null) {
    const p = this.list[id];
    if (!p || p.broken || !p.breakable) return false;
    p.broken = true;
    try { this.onBreak?.(p, info); } catch (e) { /* presentation only */ }
    return true;
  }

  /** A broken prop collides again (a knocked bale put back once nobody is looking). */
  restore(id) {
    const p = this.list[id];
    if (!p || !p.broken) return false;
    p.broken = false;
    return true;
  }

  /** Remove a prop from collision (world builder: clearing the riding corridor). */
  remove(id) {
    const p = this.list[id];
    if (!p || !p.collidable) return;
    p.collidable = false;
    const R = p.bound;
    for (let i = Math.floor((p.x - R) / CS); i <= Math.floor((p.x + R) / CS); i++) for (let j = Math.floor((p.z - R) / CS); j <= Math.floor((p.z + R) / CS); j++) {
      const c = this._grid.get(key(i, j));
      if (c) { const ix = c.indexOf(p); if (ix >= 0) c.splice(ix, 1); }
    }
  }

  /** Overlaps of the circle (x, z, r) with every collidable prop. */
  query(x, z, r, out = []) {
    out.length = 0;
    const i0 = Math.floor((x - r) / CS), i1 = Math.floor((x + r) / CS);
    const j0 = Math.floor((z - r) / CS), j1 = Math.floor((z + r) / CS);
    const multi = i0 !== i1 || j0 !== j1;
    if (multi) this._stamp++;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = this._grid.get(key(i, j));
      if (!c) continue;
      for (let n = 0; n < c.length; n++) {
        const p = c[n];
        if (p.broken) continue;
        // cheap reject on the bounding circle
        const bx = x - p.x, bz = z - p.z, br = p.bound + r;
        if (bx * bx + bz * bz >= br * br) continue;
        if (multi) { if (p._q === this._stamp) continue; p._q = this._stamp; }
        const h = overlap(p, x, z, r);
        if (h) out.push(h);
      }
    }
    return out;
  }

  /** Legacy world.collide(): kind of the first overlap, or false. */
  first(x, z, r = 0.4) {
    const i0 = Math.floor((x - r) / CS), i1 = Math.floor((x + r) / CS);
    const j0 = Math.floor((z - r) / CS), j1 = Math.floor((z + r) / CS);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = this._grid.get(key(i, j));
      if (!c) continue;
      for (const p of c) {
        if (p.broken) continue;
        const bx = x - p.x, bz = z - p.z, br = p.bound + r;
        if (bx * bx + bz * bz >= br * br) continue;
        if (overlapDepth(p, x, z, r) > 0) return p.kind;
      }
    }
    return false;
  }

  /**
   * Swept sphere from → to against the props (2D shapes extruded over base … base + height).
   * @returns {number} free fraction 0..1
   */
  segment(from, to, radius = 0.3) {
    const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y;
    const L = Math.hypot(dx, dz);
    if (L < 1e-5) return 1;
    const n = Math.max(2, Math.ceil(L / 0.35));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const x = from.x + dx * t, z = from.z + dz * t, y = from.y + dy * t;
      const i = Math.floor(x / CS), j = Math.floor(z / CS);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const c = this._grid.get(key(i + a, j + b));
        if (!c) continue;
        for (const p of c) {
          if (p.broken) continue;
          if (y - radius > p.base + p.height || y + radius < p.base - 0.2) continue;
          const bx = x - p.x, bz = z - p.z, br = p.bound + radius;
          if (bx * bx + bz * bz >= br * br) continue;
          if (overlapDepth(p, x, z, radius) > 0) return Math.max(0, (k - 1) / n);
        }
      }
    }
    return 1;
  }
}

/** Overlap depth only (no allocation). */
function overlapDepth(p, x, z, r) {
  if (p.shape === 'circle') return p.r + r - Math.hypot(x - p.x, z - p.z);
  if (p.shape === 'capsule') {
    const ex = p.bx - p.ax, ez = p.bz - p.az;
    const l2 = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - p.ax) * ex + (z - p.az) * ez) / l2));
    return p.r + r - Math.hypot(x - (p.ax + ex * t), z - (p.az + ez * t));
  }
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const dx = x - p.x, dz = z - p.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const ox = Math.max(Math.abs(lx) - p.hx, 0), oz = Math.max(Math.abs(lz) - p.hz, 0);
  if (ox === 0 && oz === 0) return r + Math.min(p.hx - Math.abs(lx), p.hz - Math.abs(lz));
  return r - Math.hypot(ox, oz);
}

/** Overlap of a query circle with a prop → a fresh hit object, or null. */
function overlap(p, x, z, r) {
  let nx, nz, depth;
  if (p.shape === 'circle') {
    const dx = x - p.x, dz = z - p.z;
    const d2 = dx * dx + dz * dz, rr = p.r + r;
    if (d2 >= rr * rr) return null;
    const d = Math.sqrt(d2);
    depth = rr - d;
    if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { nx = 1; nz = 0; }
  } else if (p.shape === 'capsule') {
    const ex = p.bx - p.ax, ez = p.bz - p.az;
    const l2 = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - p.ax) * ex + (z - p.az) * ez) / l2));
    const dx = x - (p.ax + ex * t), dz = z - (p.az + ez * t);
    const d2 = dx * dx + dz * dz, rr = p.r + r;
    if (d2 >= rr * rr) return null;
    const d = Math.sqrt(d2);
    depth = rr - d;
    if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { const l = Math.sqrt(l2); nx = -ez / l; nz = ex / l; }
  } else {
    // oriented box: local x along the yaw direction (cos, −sin), local z to its right (sin, cos)
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const dx = x - p.x, dz = z - p.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const qx = Math.max(-p.hx, Math.min(p.hx, lx)), qz = Math.max(-p.hz, Math.min(p.hz, lz));
    let ox = lx - qx, oz = lz - qz;
    const d = Math.hypot(ox, oz);
    if (d > 1e-6) { depth = r - d; ox /= d; oz /= d; } else {
      const px = p.hx - Math.abs(lx), pz = p.hz - Math.abs(lz);
      if (px < pz) { ox = Math.sign(lx) || 1; oz = 0; depth = r + px; } else { ox = 0; oz = Math.sign(lz) || 1; depth = r + pz; }
    }
    if (depth <= 0) return null;
    nx = ox * c + oz * s; nz = -ox * s + oz * c;
  }
  const h = Object.create(HIT);
  h.id = p.id; h.kind = p.kind; h.shape = p.shape; h.nx = nx; h.nz = nz; h.depth = depth;
  h.height = p.height; h.base = p.base; h.soft = p.soft; h.restitution = p.restitution; h.friction = p.friction; h.breakable = p.breakable; h.knock = p.knock || 0;
  return h;
}

export default PropRegistry;
