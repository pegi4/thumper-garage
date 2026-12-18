// ─────────────────────────────────────────────────────────────────────────────
// PropCollider — 2D shape solver for the bike against world props (trees, rocks,
// posts, bales, arches, vans…). Props are vertical extrusions, so the problem is 2D:
// the bike body is a capsule along its heading (three query circles: rear axle, CoM,
// front axle), each prop is a circle / capsule / oriented box.
//
//   build(world)                       index the props (world.props() / world.obstacles)
//   resolveBody(pos, vel, yaw, body)   push the body out of every overlap ALONG THE CONTACT
//                                      NORMAL (no teleport to the previous position), remove the
//                                      normal velocity with a little restitution, keep the
//                                      tangential velocity (scrape loss ∝ normal speed) →
//                                      {hit, kind, id, vn, vt, soft, breakable, nx, nz}
//                                      body.sideBias (Easy 0.6 / Normal 0.35): off-centre hits on
//                                      round props push the bike sideways past them (side-swipe)
//   cast(from, to, radius)             free fraction 0..1 of a sphere moved from → to against
//                                      trunks (+ canopies when the world exposes sphereCast)
//
// Uses world.queryProps(x, z, r, out) when the world provides it (builder B's prop registry);
// otherwise its own 8 m spatial hash built from world.props() or world.obstacles (circles), and
// as the last resort a boolean world.collide(x, z, r) (test grounds) with a probed normal.
// The Rapier backend (PLAN §1.2) would implement this same interface.
// ─────────────────────────────────────────────────────────────────────────────

/** Kinds that give way (no crash below Sim, low restitution) when the world doesn't flag them. */
export const SOFT_KINDS = new Set(['gate', 'arch', 'sign', 'hay bale', 'bale', 'tent', 'post', 'flag', 'tape', 'cone', 'banner']);
const NON_COLLIDE = new Set(['tape', 'flag']);
const CS = 8;
const key = (i, j) => (i * 73856093) ^ (j * 19349663);

export class PropCollider {
  constructor() {
    this.world = null;
    this.mode = 'none';
    this._grid = new Map();
    this._hits = [];
    this._res = { hit: false, kind: null, id: -1, vn: 0, vn0: 0, vt: 0, soft: false, breakable: false, nx: 0, nz: 0, depth: 0, restitution: 0.25 };
    this._q = [];
    this._broken = new Set(); // grid mode: knocked / broken prop ids (the registry tracks its own)
  }

  /** @param {any} world */
  build(world) {
    this.world = world;
    this._grid.clear();
    this._broken.clear();
    if (!world) { this.mode = 'none'; return this; }
    if (typeof world.queryProps === 'function') { this.mode = 'query'; return this; }
    let list = null;
    try { list = typeof world.props === 'function' ? world.props() : null; } catch (e) { list = null; }
    if (!list && Array.isArray(world.obstacles)) list = world.obstacles;
    if (list && list.length) {
      this.mode = 'grid';
      let id = 0;
      for (const o of list) {
        const p = normProp(o, id++);
        if (!p || NON_COLLIDE.has(p.kind)) continue;
        // insert into every cell its bounding circle touches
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
      this._count = list.length;
      return this;
    }
    this.mode = typeof world.collide === 'function' ? 'bool' : 'none';
    return this;
  }

  /** Overlaps of a circle (x, z, r) → this._q [{kind, id, nx, nz, depth, soft, restitution, friction, breakable}] */
  query(x, z, r) {
    const out = this._q; out.length = 0;
    const W = this.world;
    if (this.mode === 'query') {
      const hits = W.queryProps(x, z, r, this._hits) || [];
      for (const h of hits) if (h && h.depth > 0 && !NON_COLLIDE.has(h.kind)) out.push(h);
      return out;
    }
    if (this.mode === 'grid') {
      const i0 = Math.floor((x - r) / CS), i1 = Math.floor((x + r) / CS);
      const j0 = Math.floor((z - r) / CS), j1 = Math.floor((z + r) / CS);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const c = this._grid.get(key(i, j));
        if (!c) continue;
        for (const p of c) {
          if (out.some((h) => h.id === p.id) || this._broken.has(p.id)) continue;
          const h = overlap(p, x, z, r);
          if (h) out.push(h);
        }
      }
      return out;
    }
    if (this.mode === 'bool') {
      const k = W.collide(x, z, r);
      if (!k) return out;
      // probe the free direction (no normal from a boolean world): 12 directions, 0.25 m
      let bx = 0, bz = 0;
      for (let a = 0; a < 12; a++) {
        const th = (a / 12) * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th);
        if (!W.collide(x + dx * 0.25, z + dz * 0.25, r)) { bx += dx; bz += dz; }
      }
      const l = Math.hypot(bx, bz);
      if (l < 1e-6) return out;
      const kind = k === true ? 'obstacle' : String(k);
      out.push({ kind, id: -2, nx: bx / l, nz: bz / l, depth: 0.05, soft: SOFT_KINDS.has(kind), restitution: 0.25, friction: 0.3, breakable: false, shape: 'circle', height: 3 });
      return out;
    }
    return out;
  }

  /**
   * Depenetrate the body (capsule along the heading through pos) and reflect its velocity.
   * @param {{x:number,y:number,z:number}} pos CoM (modified)
   * @param {{x:number,y:number,z:number}} vel (modified)
   * @param {number} yaw heading (0 = +X, + = left)
   * @param {{r:number, front:number, rear:number}} body
   */
  resolveBody(pos, vel, yaw, body) {
    const res = this._res;
    res.hit = false; res.kind = null; res.id = -1; res.vn = 0; res.vn0 = 0; res.vt = 0; res.soft = false; res.breakable = false; res.depth = 0;
    if (this.mode === 'none') return res;
    const fx = Math.cos(yaw), fz = -Math.sin(yaw);
    const offs = [-body.rear, 0, body.front];
    const sb = body.sideBias || 0;
    for (let pass = 0; pass < 2; pass++) {
      // gather every overlap of the three body circles, push out along each normal, then reflect the
      // velocity ONCE about the depth-weighted mean normal: a row of trunks / a scalloped edge acts
      // like the smooth wall it looks like (a graze stays a graze, no snag on the gap between trees)
      let nx = 0, nz = 0, deepest = null, any = false, dcx = 0, dcz = 0, ids = 0, lastId = null;
      for (const o of offs) {
        const cx = pos.x + fx * o, cz = pos.z + fz * o;
        const hits = this.query(cx, cz, body.r);
        for (const h of hits) {
          if (h.breakable) {
            res.hit = true; res.breakable = true; res.kind = h.kind; res.id = h.id; res.soft = true;
            // knockable (hay bales): the bike shoves it out of the way and loses `knock` of its approach
            // speed — a thump, never a wall (r3 B1: bales stopped the bike dead from 35–50 km/h)
            const vn = vel.x * h.nx + vel.z * h.nz;
            if (h.knock > 0 && vn < 0) {
              const tx = vel.x - vn * h.nx, tz = vel.z - vn * h.nz;
              vel.x -= h.knock * vn * h.nx; vel.z -= h.knock * vn * h.nz;
              if (vn < res.vn) { res.vn = vn; res.vt = Math.hypot(tx, tz); res.nx = h.nx; res.nz = h.nz; res.restitution = 0; }
            }
            if (this.mode === 'grid') this._broken.add(h.id);
            try { this.world?.breakProp?.(h.id, { vx: vel.x, vz: vel.z, vn: -vn, nx: h.nx, nz: h.nz }); } catch (e) { /* */ }
            continue;
          }
          if (!(h.depth > 0)) continue;
          any = true;
          let push = h.depth;
          const n0x = h.nx, n0z = h.nz; // the true contact normal (side-swipe bends h.nx/nz)
          // soft round props (signs, posts, gate / arch legs, tents) give way: the bike brushes past them
          // (side-swipe ≥ 0.75, square hits too) instead of stopping dead on a thin pole
          const softRound = h.shape !== 'box' && (h.soft ?? SOFT_KINDS.has(h.kind));
          // Easy (body.squareSwipe): a square-on trunk / rock is a glance too — the bike is bent off to
          // the steered side (else the side it is on) and carries on at the bobble speed (r3 N3: a
          // head-on tree kept 15 % of the speed, a dead stop)
          if (softRound) push = sideSwipe(h, fx, fz, Math.max(sb, 0.75), true, body.steerSide);
          else if (sb > 0 && h.shape !== 'box') push = sideSwipe(h, fx, fz, sb, !!body.squareSwipe, body.steerSide);
          pos.x += h.nx * push; pos.z += h.nz * push;
          nx += h.nx * h.depth; nz += h.nz * h.depth;
          if (!deepest || h.depth > deepest.depth) { deepest = h; dcx = cx; dcz = cz; }
          { const v0n = vel.x * n0x + vel.z * n0z; if (v0n < res.vn0) res.vn0 = v0n; } // head-on severity
          if (h.id !== lastId) { ids++; lastId = h.id; }
        }
      }
      if (!any) break;
      res.hit = true;
      // broad normal: what the props around the contact look like from half a metre away (a row of
      // trunks reads as a wall; a lone tree stays a round trunk)
      {
        const R = body.r + 0.45;
        const near = this.query(dcx, dcz, R);
        if (near.length > 1) {
          let bx = 0, bz = 0;
          for (const q of near) { const w = q.depth * q.depth; bx += q.nx * w; bz += q.nz * w; }
          const bl = Math.hypot(bx, bz);
          if (bl > 1e-9) { nx = bx; nz = bz; }
        }
      }
      void ids;
      const nl = Math.hypot(nx, nz);
      if (nl < 1e-9) continue;
      nx /= nl; nz /= nl;
      const h = deepest;
      res.depth = Math.max(res.depth, h.depth);
      const soft = h.soft ?? SOFT_KINDS.has(h.kind);
      if (!res.kind || pass === 0) { res.kind = h.kind; res.id = h.id; res.soft = soft; res.nx = nx; res.nz = nz; }
      const vn = vel.x * nx + vel.z * nz;
      if (vn < 0) {
        const e = h.restitution ?? (soft ? 0.1 : 0.25);
        // tangential part (keeps the bike sliding along) with a scrape loss ∝ the normal speed
        const tx = vel.x - vn * nx, tz = vel.z - vn * nz;
        const sp = Math.hypot(vel.x, vel.z);
        const keep = 1 - Math.min(0.5, 0.12 * Math.abs(vn) / Math.max(sp, 1));
        vel.x = tx * keep - e * vn * nx;
        vel.z = tz * keep - e * vn * nz;
        if (vn < res.vn) { res.vn = vn; res.vt = Math.hypot(tx, tz); res.kind = h.kind; res.id = h.id; res.soft = soft; res.nx = nx; res.nz = nz; res.restitution = e; }
      }
    }
    return res;
  }

  /**
   * Free fraction (0..1) of a sphere of `radius` swept from → to against props (trunks; canopies
   * when the world has sphereCast). Terrain is the caller's job (camera already lifts over it).
   */
  cast(from, to, radius = 0.3) {
    const W = this.world;
    if (W && typeof W.sphereCast === 'function') {
      try { const f = W.sphereCast(from, to, radius); if (Number.isFinite(f)) return f; } catch (e) { /* fall through */ }
    }
    if (this.mode !== 'grid' && this.mode !== 'query') return 1;
    const dx = to.x - from.x, dz = to.z - from.z;
    const L = Math.hypot(dx, dz);
    if (L < 1e-4) return 1;
    let best = 1;
    // sample the segment in 0.5 m steps (props are ≥ 0.17 m radius + the sphere radius)
    const n = Math.max(2, Math.ceil(L / 0.5));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = from.x + dx * t, z = from.z + dz * t, y = from.y + (to.y - from.y) * t;
      const hits = this.query(x, z, radius);
      for (const h of hits) {
        if ((h.height ?? 3) < y - (h.base ?? this._baseY(x, z))) continue; // passes over a low prop
        // back off to just before this sample
        best = Math.min(best, Math.max(0, (i - 1) / n));
      }
      if (best < 1) break;
    }
    return best;
  }

  _baseY(x, z) { try { return this.world?.height ? this.world.height(x, z) : 0; } catch (e) { return 0; } }
}

/**
 * Easy / Normal "side-swipe": an off-centre hit on a round trunk / rock / log end (normal more than
 * 15° off the bike's nose) has its normal bent toward the bike's side by `k`, so the bike is pushed
 * sideways past the prop and keeps most of its speed (a 12° graze of a tree line reads like a wall,
 * not a row of posts). A square-on hit (< 15°) is unchanged (bobble / slip-around / crash rules).
 * Mutates h.nx/h.nz; returns the push distance along the new normal that clears the overlap.
 */
function sideSwipe(h, fx, fz, k, square = false, pref = 0) {
  const back = -(h.nx * fx + h.nz * fz); // cos of the angle between the normal and the bike's tail direction
  if (back <= 0) return h.depth;          // hit from the side / behind: as is
  const lx = fz, lz = -fx;                // left of the heading
  const sl = h.nx * lx + h.nz * lz;
  if (Math.abs(sl) < 0.26) {
    if (!square) return h.depth; // square on (a soft pole / Easy trunk: brushed aside anyway)
    k = Math.max(k, 0.75);       // a shallow (~20°) deflection off the side, not a 45° ricochet
  }
  // dead centre: the side the rider is steering to (pref +1 = left), else the side the bike is on
  const s = Math.abs(sl) < 0.1 && pref ? (pref > 0 ? 1 : -1) : sl >= 0 ? 1 : -1;
  let mx = h.nx + k * (s * lx - h.nx), mz = h.nz + k * (s * lz - h.nz);
  const ml = Math.hypot(mx, mz) || 1;
  mx /= ml; mz /= ml;
  const c = mx * h.nx + mz * h.nz;
  const push = h.depth / Math.max(0.5, c);
  h.nx = mx; h.nz = mz;
  return push;
}

/** World prop (B's registry record or a legacy {x,z,r,kind} obstacle) → internal shape. */
function normProp(o, id) {
  if (!o) return null;
  const kind = o.kind || 'obstacle';
  const shape = o.shape || 'circle';
  const soft = o.soft ?? SOFT_KINDS.has(kind);
  const base = {
    id: o.id ?? id, kind, shape, soft, restitution: o.restitution ?? (soft ? 0.1 : 0.25), friction: o.friction ?? 0.3,
    breakable: !!o.breakable || (o.knock ?? (kind === 'bale' || kind === 'hay bale' ? 0.3 : 0)) > 0,
    knock: o.knock ?? (kind === 'bale' || kind === 'hay bale' ? 0.3 : 0), height: o.height ?? (kind === 'tree' ? 12 : kind === 'rock' ? 1.2 : kind === 'log' ? 0.6 : 2.5),
    x: o.x, z: o.z, r: o.r ?? 0.4,
  };
  if (shape === 'capsule' && Number.isFinite(o.ax)) {
    Object.assign(base, { ax: o.ax, az: o.az, bx: o.bx, bz: o.bz });
    base.x = (o.ax + o.bx) / 2; base.z = (o.az + o.bz) / 2;
    base.bound = Math.hypot(o.bx - o.ax, o.bz - o.az) / 2 + base.r;
  } else if (shape === 'box' && Number.isFinite(o.hx)) {
    Object.assign(base, { hx: o.hx, hz: o.hz, yaw: o.yaw || 0 });
    base.bound = Math.hypot(o.hx, o.hz);
  } else {
    base.shape = 'circle';
    base.bound = base.r;
  }
  if (!Number.isFinite(base.x) || !Number.isFinite(base.z)) return null;
  return base;
}

const _hit = { kind: '', id: 0, nx: 0, nz: 0, depth: 0, soft: false, restitution: 0.25, friction: 0.3, breakable: false, knock: 0, shape: 'circle', height: 0 };
/** Overlap of a query circle with a prop → a fresh hit object or null. */
function overlap(p, x, z, r) {
  let nx, nz, depth;
  if (p.shape === 'circle') {
    const dx = x - p.x, dz = z - p.z;
    const d = Math.hypot(dx, dz);
    depth = p.r + r - d;
    if (depth <= 0) return null;
    if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { nx = 1; nz = 0; }
  } else if (p.shape === 'capsule') {
    const ex = p.bx - p.ax, ez = p.bz - p.az;
    const l2 = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - p.ax) * ex + (z - p.az) * ez) / l2));
    const cx = p.ax + ex * t, cz = p.az + ez * t;
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    depth = p.r + r - d;
    if (depth <= 0) return null;
    if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { nx = -ez; nz = ex; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
  } else {
    // oriented box (half extents hx along the yaw direction, hz across)
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const dx = x - p.x, dz = z - p.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c; // into box space (yaw + = left: forward (c, -s))
    const qx = Math.max(-p.hx, Math.min(p.hx, lx)), qz = Math.max(-p.hz, Math.min(p.hz, lz));
    let ox = lx - qx, oz = lz - qz;
    let d = Math.hypot(ox, oz);
    if (d > 1e-6) { depth = r - d; ox /= d; oz /= d; } else {
      // centre inside the box: push out through the nearest face
      const px = p.hx - Math.abs(lx), pz = p.hz - Math.abs(lz);
      if (px < pz) { ox = Math.sign(lx) || 1; oz = 0; depth = r + px; } else { ox = 0; oz = Math.sign(lz) || 1; depth = r + pz; }
    }
    if (depth <= 0) return null;
    nx = ox * c + oz * s; nz = -ox * s + oz * c; // back to world
  }
  return Object.assign(Object.create(_hit), { kind: p.kind, id: p.id, nx, nz, depth, soft: p.soft, restitution: p.restitution, friction: p.friction, breakable: p.breakable, knock: p.knock || 0, shape: p.shape, height: p.height });
}
