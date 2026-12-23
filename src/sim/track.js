// ─────────────────────────────────────────────────────────────────────────────
// Track — the designed enduro trail loop of the ride world ("Thumper Valley").
//
//   import { createTrack } from './track.js';
//   const track = createTrack(world);   // world.getTrack() returns the same object
//
// Contract (consumed by game.js / ride.js / physics):
//   track.name
//   track.spline            THREE.CatmullRomCurve3 — centre line (closed loop, y = ridden height)
//   track.length            loop length (m, horizontal)
//   track.widthAt(u)        ridden width (m) at loop fraction u ∈ [0,1)
//   track.checkpoints       [{ index, position:Vector3, forward:Vector3 (unit, horizontal, along
//                            the direction of travel), width, u, s, name }]  — index 0 = start/finish
//   track.start             { position:Vector3, heading (yaw about +Y, rad; forward = (cos h, 0, −sin h)),
//                            u, s }  — a few metres behind the start/finish line
//   track.nearestU(pos)     → u of the closest centre-line point (pos: {x,z} / Vector3)
//   track.surfaceAt(x,z)    → 'dirt'|'grass'|'gravel'|'rock'|'mud'|'water'
//   track.jumps             [{ u, uEnd, s, len, kind:'tabletop'|'double'|'stepup'|'whoops'|'rollers'|'kicker', height }]
//   track.sections          [{ id, name, kind, u0, u1, s0, s1 }]   (named parts of the loop, in order)
//   track.autopilotTarget(pos, { yaw, speed }) → { target:Vector3, u, s, lateral, curvature,
//                            targetSpeed, heading, pitch, feature, section }
//   track.pointAt(u)        → { x, y, z, heading, s }
//   track.sectionAt(u)      → section
//   track.freeRide          { name, center:Vector3, heading, bounds:{x0,z0,x1,z1}, spawn:{position, heading} }
//                            (jump park / playground next to the start)
//   track.paddock           { center:Vector3, bounds, heading }
//   track.hillClimb         { path, start:{position, heading}, top:Vector3 }  (side path off the loop)
// Friction table for physics: SURFACE_GRIP (also world.surfaceTable).
// u is the arc-length fraction of the horizontal centre line (u = s / length); the
// spline is parametrised the same way to within ~1 m (getPointAt(u) is arc-length based).
// All geometry is deterministic. No DOM; node-safe.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mulberry32, clamp, lerp, smoothstep } from './noise.js';

/**
 * Grip / rolling-resistance table per surface (shared by world, physics, effects).
 * mu = peak friction, kp = slip ratio at the peak, slide = force fraction left at full
 * spin/lock, crr = rolling resistance coeff, dust = roost/dust factor, color = particle colour,
 * wet = splashes instead of dust, drag = extra speed-dependent drag (water).
 */
export const SURFACE_GRIP = {
  dirt: { label: 'Dirt', mu: 0.88, kp: 0.18, slide: 0.9, crr: 0.035, dust: 1.0, color: [0.47, 0.35, 0.23] },
  grass: { label: 'Grass', mu: 0.62, kp: 0.15, slide: 0.82, crr: 0.06, dust: 0.25, color: [0.33, 0.38, 0.17] },
  gravel: { label: 'Gravel', mu: 0.72, kp: 0.2, slide: 0.9, crr: 0.04, dust: 0.85, color: [0.6, 0.56, 0.49] },
  rock: { label: 'Rock', mu: 0.92, kp: 0.1, slide: 0.8, crr: 0.025, dust: 0.15, color: [0.52, 0.5, 0.47] },
  mud: { label: 'Mud', mu: 0.42, kp: 0.25, slide: 0.95, crr: 0.12, dust: 0, color: [0.27, 0.21, 0.14], wet: true },
  water: { label: 'Water', mu: 0.5, kp: 0.22, slide: 0.9, crr: 0.2, dust: 0, color: [0.55, 0.6, 0.6], wet: true, water: true, drag: 0.9 },
  sand: { label: 'Sand', mu: 0.55, kp: 0.3, slide: 1.0, crr: 0.16, dust: 0.9, color: [0.76, 0.66, 0.48] },
};

// trail-point surface flags
export const F_DIRT = 0, F_ROCK = 1, F_MUD = 2, F_GRAVEL = 3, F_WATER = 4;
const FLAG_NAME = ['dirt', 'rock', 'mud', 'gravel', 'water'];

// ───────────────────────────── layout ─────────────────────────────
// Hand-designed control points [x, z, section?] (metres, +X east, +Z south = right of
// a rider heading east). Ridden clockwise on the minimap. Scaled & centred below.
const SCALE = 0.9;
const RAW = [
  // A — start / finish straight (gate at x = 0), paddock + jump park to the north (−Z)
  [-95, 0, 'start'], [-40, 0], [20, 0], [70, 0],
  // B — flowing berms
  [112, 8, 'berms'], [146, 38], [154, 84], [134, 122], [138, 164], [176, 192], [232, 196],
  // C — tabletop straight
  [280, 196, 'table'], [340, 198], [395, 204],
  // D/E — right-hander into the whoops
  [438, 226, 'whoopsTurn'], [462, 268], [470, 310, 'whoops'], [471, 360], [470, 410],
  // F — fast gravel fire road
  [478, 450, 'fireroad'], [508, 505], [520, 570], [500, 630], [452, 676], [385, 700], [318, 708],
  // G — creek crossing
  [270, 708, 'creek'], [232, 706],
  // H — doubles
  [196, 704, 'doubles'], [140, 702], [84, 700],
  // I — forest single-track
  [46, 694, 'forest'], [22, 664], [-8, 652], [-34, 676], [-68, 690], [-100, 668], [-108, 630], [-136, 604],
  [-170, 614], [-196, 596],
  // J — rocky climb onto the ridge
  [-206, 560, 'rocks'], [-208, 510], [-210, 462],
  // K — ridge-top berms & descent
  [-228, 424, 'descent'], [-262, 388], [-256, 340], [-218, 310], [-214, 268],
  // L — mud & puddles
  [-224, 232, 'mud'], [-222, 186], [-212, 146],
  // M — logs, step-up & big tabletop
  [-204, 112, 'jumps'], [-198, 66], [-186, 28],
  // N — last berm onto the straight
  [-160, 6, 'final'], [-130, 0],
];
const CENTER = [190, 350]; // centroid of RAW (moved to the origin)
const P = (x, z) => [(x - CENTER[0]) * SCALE, (z - CENTER[1]) * SCALE];

// hw = ridable half-width (m). PLAN §5.1: ridable width ≥ 6 m everywhere, the forest ≥ 5 m, the start
// ≥ 8 m (onboarding: the first berm and the fire road are 8 m wide too, GAME-DESIGN §4 / §7.1).
const SECTION_INFO = {
  start: { name: 'Start / Finish', kind: 'straight', hw: 4.5, speed: 16 },
  berms: { name: 'Flow Berms', kind: 'berms', hw: 4.0, speed: 13 },
  table: { name: 'Tabletop Straight', kind: 'jump', hw: 3.5, speed: 15 },
  whoopsTurn: { name: 'Hairpin Berm', kind: 'berms', hw: 3.4, speed: 11 },
  whoops: { name: 'Whoops', kind: 'whoops', hw: 3.3, speed: 11 },
  fireroad: { name: 'Fire Road', kind: 'gravel', hw: 4.0, speed: 19 },
  creek: { name: 'Creek Crossing', kind: 'water', hw: 3.4, speed: 9 },
  doubles: { name: 'The Doubles', kind: 'jump', hw: 3.5, speed: 13 },
  forest: { name: 'Forest Single-Track', kind: 'forest', hw: 2.75, speed: 9 },
  rocks: { name: 'Rocky Climb', kind: 'rock', hw: 3.3, speed: 7 },
  descent: { name: 'Ridge Descent', kind: 'berms', hw: 3.4, speed: 11 },
  mud: { name: 'Mud Bog', kind: 'mud', hw: 3.3, speed: 9 },
  jumps: { name: 'Step-Up & Big Table', kind: 'jump', hw: 3.5, speed: 13 },
  final: { name: 'Last Berm', kind: 'berms', hw: 3.8, speed: 12 },
};

/** Terrain shaping (added to the noise terrain by World.base): gaussian hills [x, z, height, sigma]. */
export const TERRAIN_SHAPES = [
  [...P(-214, 430), 15, 52],   // ridge for the rocky climb
  [...P(-205, 392), 6, 40],
  [...P(-372, 740), 34, 70],   // hill-climb hill
  [...P(-330, 680), 10, 55],
];

// side paths (not part of the loop)
const HILL_RAW = [[-196, 596], [-226, 612], [-262, 636], [-300, 668], [-336, 702], [-362, 730], [-378, 748]];
const CREEK_RAW = [[262, 900], [268, 820], [252, 760], [250, 708], [240, 650], [212, 590], [178, 540], [150, 498], [128, 462]];
// areas (raw coords): start/paddock flat, jump park
const START_ZONE = { x0: -125, x1: 95, z0: -64, z1: 14 };
const PADDOCK = { x0: -88, x1: 6, z0: -54, z1: -16 };
const PARK = { x0: -150, x1: 110, z0: -230, z1: -78 };

// Motocross course in the jump park (metres from the park centre; it links the three jump lines into one lap):
// start straight west with whoops → north along the edge → east over the first line → fast sweeper → west over
// the big table and the gap → left-hander → rhythm section and step-up → hairpin back to the start straight.
const MX_START = { x: 52, z: 57 };
const MX_HW = 4.5;
const MX_RUTS = [[1.9, 0.1], [-1.9, 0.12]]; // [metres to the outside of the centre line, depth]
const mxArc = (cx, cz, R, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(a) * R, cz + Math.sin(a) * R];
});
const mxLine = (x0, z0, x1, z1) => {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 12));
  return Array.from({ length: n - 1 }, (_, i) => [x0 + ((x1 - x0) * (i + 1)) / n, z0 + ((z1 - z0) * (i + 1)) / n]);
};
const mxPoints = () => [
  [MX_START.x, MX_START.z],
  ...mxLine(MX_START.x, 57, -89, 57), ...mxArc(-89, 41, 16, 90, 180, 5),       // right 90
  ...mxLine(-105, 41, -105, -34), ...mxArc(-89, -34, 16, 180, 270, 5),         // right 90
  ...mxLine(-89, -50, 70, -50), ...mxArc(70, -25, 25, -90, 90, 10),            // right-hand sweeper
  ...mxLine(70, 0, -66, 0), ...mxArc(-66, 18, 18, 270, 90, 8),                 // left-hander
  ...mxLine(-66, 36, 74, 36), ...mxArc(74, 46.5, 10.5, -90, 90, 6),            // hairpin right
  ...mxLine(74, 57, MX_START.x, 57),
];

// ───────────────────────────── path helper ─────────────────────────────
export class Path {
  /**
   * @param {number[][]} ctrl  control points [x,z]
   * @param {{closed:boolean, step:number}} o
   */
  constructor(ctrl, { closed = true, step = 1 } = {}) {
    this.closed = closed;
    const pts = ctrl.map((p) => new THREE.Vector3(p[0], 0, p[1]));
    const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal', 0.5);
    this.curve2 = curve;
    const approxLen = curve.getLength();
    const n = Math.max(8, Math.floor(approxLen / step));
    const raw = curve.getSpacedPoints(n);
    if (closed) raw.pop();
    const N = raw.length;
    this.N = N;
    this.x = new Float32Array(N); this.z = new Float32Array(N);
    for (let i = 0; i < N; i++) { this.x[i] = raw[i].x; this.z[i] = raw[i].z; }
    this.step = approxLen / (closed ? N : N - 1);
    this.length = closed ? N * this.step : (N - 1) * this.step;
    this.heading = new Float32Array(N);
    this.kappa = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = this._idx(i - 1), b = this._idx(i + 1);
      this.heading[i] = Math.atan2(-(this.z[b] - this.z[a]), this.x[b] - this.x[a]);
    }
    for (let i = 0; i < N; i++) {
      const a = this._idx(i - 2), b = this._idx(i + 2);
      let d = this.heading[b] - this.heading[a];
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.kappa[i] = d / (Math.max(1, b - a) * this.step);
    }
    const k2 = new Float32Array(N);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < N; i++) {
        let s = 0, c = 0;
        for (let j = -4; j <= 4; j++) { const ii = this._idx(i + j); s += this.kappa[ii]; c++; }
        k2[i] = s / c;
      }
      this.kappa.set(k2);
    }
  }

  _idx(i) {
    if (this.closed) return ((i % this.N) + this.N) % this.N;
    return clamp(i, 0, this.N - 1);
  }

  wrapS(s) { return this.closed ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length); }

  /** Interpolate a per-point Float32Array at arc length s. */
  at(arr, s) {
    s = this.wrapS(s);
    const f = s / this.step;
    const i = Math.floor(f), t = f - i;
    const a = arr[this._idx(i)], b = arr[this._idx(i + 1)];
    return a + (b - a) * t;
  }

  /** Position/heading/curvature at arc length s. */
  sample(s, out = {}) {
    s = this.wrapS(s);
    const f = s / this.step;
    const i = Math.floor(f), t = f - i;
    const i0 = this._idx(i), i1 = this._idx(i + 1);
    out.x = this.x[i0] + (this.x[i1] - this.x[i0]) * t;
    out.z = this.z[i0] + (this.z[i1] - this.z[i0]) * t;
    let dh = this.heading[i1] - this.heading[i0];
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    out.heading = this.heading[i0] + dh * t;
    out.kappa = this.kappa[i0] + (this.kappa[i1] - this.kappa[i0]) * t;
    out.s = s;
    return out;
  }

  /** Spatial grid of segments for nearest-point queries within `radius`. */
  buildGrid(radius, cell = 8) {
    this.cell = cell;
    this.radius = radius;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < this.N; i++) {
      minX = Math.min(minX, this.x[i]); maxX = Math.max(maxX, this.x[i]);
      minZ = Math.min(minZ, this.z[i]); maxZ = Math.max(maxZ, this.z[i]);
    }
    this.gx0 = minX - radius - cell; this.gz0 = minZ - radius - cell;
    this.gw = Math.ceil((maxX - minX + 2 * radius + 2 * cell) / cell);
    this.gh = Math.ceil((maxZ - minZ + 2 * radius + 2 * cell) / cell);
    const lists = new Array(this.gw * this.gh);
    const closest = new Float64Array(lists.length).fill(Infinity);
    const segs = this.closed ? this.N : this.N - 1;
    // The path is fixed between grid builds. Keep the original precision and
    // divide by length squared at query time so ties at junctions are unchanged.
    this.segDx = new Float64Array(segs);
    this.segDz = new Float64Array(segs);
    this.segL2 = new Float64Array(segs);
    const r = radius + cell * 0.75;
    for (let i = 0; i < segs; i++) {
      const j = this._idx(i + 1);
      const dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i];
      this.segDx[i] = dx;
      this.segDz[i] = dz;
      this.segL2[i] = dx * dx + dz * dz || 1;
      const x0 = Math.min(this.x[i], this.x[j]) - r, x1 = Math.max(this.x[i], this.x[j]) + r;
      const z0 = Math.min(this.z[i], this.z[j]) - r, z1 = Math.max(this.z[i], this.z[j]) + r;
      const cx0 = Math.floor((x0 - this.gx0) / cell), cx1 = Math.floor((x1 - this.gx0) / cell);
      const cz0 = Math.floor((z0 - this.gz0) / cell), cz1 = Math.floor((z1 - this.gz0) / cell);
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
        if (cx < 0 || cz < 0 || cx >= this.gw || cz >= this.gh) continue;
        const px = this.gx0 + (cx + 0.5) * cell, pz = this.gz0 + (cz + 0.5) * cell;
        const distance = segDist(px, pz, this.x[i], this.z[i], this.x[j], this.z[j]);
        if (distance > r) continue;
        const k = cz * this.gw + cx;
        closest[k] = Math.min(closest[k], distance);
        (lists[k] ||= []).push(i, distance);
      }
    }
    // At any point in a cell, each distance differs from its centre value
    // by at most half the diagonal. A segment farther behind than the full
    // diagonal can never win. Keep ties in the original order at switchbacks.
    const diagonal = Math.SQRT2 * cell + 1e-8;
    this.grid = lists.map((list, k) => {
      const limit = closest[k] + diagonal;
      let n = 0;
      for (let i = 0; i < list.length; i += 2) {
        if (list[i + 1] <= limit) list[n++] = list[i];
      }
      list.length = n;
      return Int32Array.from(list);
    });
  }

  /**
   * Nearest point on the path to (x,z) if within the grid radius.
   * @returns {{s:number, d:number, dist:number}|null} d = signed lateral offset (+ = right of travel)
   */
  nearest(x, z, out = {}) {
    const cx = Math.floor((x - this.gx0) / this.cell), cz = Math.floor((z - this.gz0) / this.cell);
    if (cx < 0 || cz < 0 || cx >= this.gw || cz >= this.gh) return null;
    const list = this.grid[cz * this.gw + cx];
    if (!list) return null;
    let best = Infinity, bi = -1, bt = 0, side = 0, length2 = 1;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      const ax = this.x[i], az = this.z[i];
      const dx = this.segDx[i], dz = this.segDz[i], L2 = this.segL2[i];
      let t = ((x - ax) * dx + (z - az) * dz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t - x, qz = az + dz * t - z;
      const d2 = qx * qx + qz * qz;
      if (d2 < best) {
        best = d2; bi = i; bt = t;
        length2 = L2;
        side = (x - ax) * -dz + (z - az) * dx; // right = (-dz, dx)
      }
    }
    if (bi < 0) return null;
    out.s = (bi + bt) * this.step;
    out.d = side / Math.sqrt(length2);
    out.dist = Math.sqrt(best);
    return out;
  }

  /** Global nearest (slow, for resets): scan all points. */
  nearestGlobal(x, z) {
    let best = Infinity, bi = 0;
    for (let i = 0; i < this.N; i++) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    // refine on the two adjacent segments
    let s = bi * this.step, dist = Math.sqrt(best);
    for (const j of [bi - 1, bi]) {
      if (!this.closed && (j < 0 || j >= this.N - 1)) continue;
      const a = this._idx(j), b = this._idx(j + 1);
      const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a];
      const L2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - this.x[a]) * dx + (z - this.z[a]) * dz) / L2, 0, 1);
      const d = Math.hypot(this.x[a] + dx * t - x, this.z[a] + dz * t - z);
      if (d < dist) { dist = d; s = (j + t) * this.step; }
    }
    return { s: this.wrapS(s), dist };
  }

  /** Box-filter a per-point array along the path (wraps for closed paths). */
  smooth(src, win, passes = 2) {
    const N = this.N;
    let a = Float32Array.from(src), b = new Float32Array(N);
    const hw = Math.max(1, Math.round(win / this.step / 2));
    for (let p = 0; p < passes; p++) {
      for (let i = 0; i < N; i++) {
        let s = 0;
        for (let j = -hw; j <= hw; j++) s += a[this._idx(i + j)];
        b[i] = s / (2 * hw + 1);
      }
      [a, b] = [b, a];
    }
    return a;
  }
}

export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2;
  t = clamp(t, 0, 1);
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
}

const rect = (r) => { const [x0, z0] = P(r.x0, r.z0), [x1, z1] = P(r.x1, r.z1); return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }; };
/** 0..1 weight of a rectangle with a soft margin. */
function rectW(r, x, z, margin) {
  const dx = Math.max(r.x0 - x, 0, x - r.x1), dz = Math.max(r.z0 - z, 0, z - r.z1);
  const d = Math.hypot(dx, dz);
  return 1 - smoothstep(0, margin, d);
}

// ── feature profiles (height along the track, d = metres from feature start) ──
const env = (x, e = 0.12) => smoothstep(0, e, x) * (1 - smoothstep(1 - e, 1, x));
/** Tabletop: concave take-off, flat top, convex-then-straight landing. */
const tableFn = (H, up, top, down) => (d) => {
  if (d < 0) return 0;
  if (d < up) { const u = d / up; return H * (u * u * (1.35 - 0.35 * u)); }
  if (d < up + top) return H + 0.04 * Math.sin(((d - up) / top) * Math.PI);
  if (d < up + top + down) { const u = (d - up - top) / down; return H * (1 - u * u * (3 - 2 * u)); }
  return 0;
};
/** Double: take-off, a filled (rollable) gap, landing ramp. */
const doubleFn = (H, up, gap, gapH, down) => (d) => {
  if (d < 0) return 0;
  const back = 3.2;
  if (d < up) { const u = d / up; return H * (u * u * (1.35 - 0.35 * u)); }
  if (d < up + back) { const u = (d - up) / back; return lerp(H, gapH, u * u * (3 - 2 * u)); }
  if (d < up + back + gap) return gapH;
  if (d < up + back * 2 + gap) { const u = (d - up - back - gap) / back; return lerp(gapH, H, u * u * (3 - 2 * u)); }
  const e = d - up - back * 2 - gap;
  if (e < 1.5) return H;
  if (e < 1.5 + down) { const u = (e - 1.5) / down; return H * (1 - u * u * (3 - 2 * u)); }
  return 0;
};
const stepUpFn = (H, up, top, down) => (d) => {
  if (d < 0) return 0;
  if (d < up) { const u = d / up; return H * u * u; }
  if (d < up + top) return H + 0.025 * (d - up);
  if (d < up + top + down) { const u = (d - up - top) / down; return (H + 0.025 * top) * (1 - u * u * (3 - 2 * u)); }
  return 0;
};
const wavesFn = (len, amp, wl, e = 0.1) => (d) => (d < 0 || d > len ? 0 : amp * env(d / len, e) * (0.5 - 0.5 * Math.cos((2 * Math.PI * d) / wl)));
const dipFn = (len, depth) => (d) => (d < 0 || d > len ? 0 : -depth * Math.sin((Math.PI * d) / len) ** 0.8);

export class Track {
  /** @param {{base:(x:number,z:number)=>number, seed?:number}} world */
  constructor(world) {
    this.world = world;
    this.name = 'Thumper Valley Enduro Loop';
    this.seed = world?.seed ?? 7;
    this._q = {}; this._qh = {}; this._qc = {}; this._qm = {};
    // areas
    this.startZone = rect(START_ZONE);
    this.paddockRect = rect(PADDOCK);
    this.parkRect = rect(PARK);
    this._genLayout();
    this._genSideLayout();
    this._genAreas();
    this._genProfiles();
    this._genFeatures();
    this._genSideProfiles();
    this._genMeta();
  }

  // ───────────────────────── layout ─────────────────────────
  _genLayout() {
    const ctrl = RAW.map(([x, z]) => P(x, z));
    const t = (this.trail = new Path(ctrl, { closed: true, step: 1 }));
    // find s of every control point (monotonic search)
    const cs = [];
    let i0 = 0;
    for (let k = 0; k < ctrl.length; k++) {
      let best = Infinity, bi = i0;
      const lim = k === 0 ? t.N : Math.min(t.N, i0 + 400);
      for (let i = k === 0 ? 0 : i0; i < lim; i++) {
        const d = (t.x[i] - ctrl[k][0]) ** 2 + (t.z[i] - ctrl[k][1]) ** 2;
        if (d < best) { best = d; bi = i; }
      }
      cs.push(bi * t.step); i0 = bi;
    }
    // sections
    this.sections = [];
    RAW.forEach((r, k) => {
      if (!r[2]) return;
      const info = SECTION_INFO[r[2]];
      this.sections.push({ id: r[2], name: info.name, kind: info.kind, s0: cs[k], hw: info.hw, speed: info.speed });
    });
    // the loop starts at the gate (x = 0 on the start straight): shift s so the gate is s = 0
    const gate = P(0, 0);
    const g = t.nearestGlobal(gate[0], gate[1]);
    this._gateS = g.s;
    this.sections.forEach((S, k) => { S.s1 = k + 1 < this.sections.length ? this.sections[k + 1].s0 : this.sections[0].s0 + t.length; });
    // per-point section index & half-width
    const N = t.N;
    this.secIdx = new Uint8Array(N);
    const hwRaw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const s = i * t.step;
      let si = this.sections.length - 1;
      for (let k = 0; k < this.sections.length; k++) if (s >= this.sections[k].s0) si = k;
      if (s < this.sections[0].s0) si = this.sections.length - 1;
      this.secIdx[i] = si;
      hwRaw[i] = this.sections[si].hw;
    }
    this.hw = t.smooth(hwRaw, 24, 2);
    // the Path's own s=0 is at the first control point; the public u is measured from the gate
    t.buildGrid(26, 8);
  }

  _genSideLayout() {
    this.hill = new Path(HILL_RAW.map(([x, z]) => P(x, z)), { closed: false, step: 1 });
    this.hill.buildGrid(22, 8);
    this.creek = new Path(CREEK_RAW.map(([x, z]) => P(x, z)), { closed: false, step: 1.5 });
    this.creek.buildGrid(16, 8);
  }

  // ───────────────────────── areas & pads ─────────────────────────
  _genAreas() {
    const w = this.world;
    const avg = (r) => {
      let s = 0, n = 0;
      for (let x = r.x0; x <= r.x1; x += 10) for (let z = r.z0; z <= r.z1; z += 10) { s += w.base(x, z); n++; }
      return s / n;
    };
    this.startH = avg(this.startZone);
    this.parkH = avg(this.parkRect);
    // keep the park within 3 m of the start area so the slope between them is gentle
    this.parkH = clamp(this.parkH, this.startH - 3, this.startH + 3);
    // jump park pads (local frame: lx along heading, lz to the right)
    const R = this.parkRect, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
    const pads = [];
    const pad = (x, z, heading, kind, o) => pads.push({ x: cx + x, z: cz + z, heading, kind, ...o });
    // jump lines of the motocross course (heading = its riding direction), all of them rideable on their own
    pad(-105, 22, Math.PI / 2, 'table', { H: 0.9, up: 6, top: 5, down: 8, hw: 4.2 });    // west edge
    pad(-66, -50, 0, 'table', { H: 0.9, up: 5, top: 6, down: 7, hw: 4.2 });              // beginner table
    pad(-26, -50, 0, 'kicker', { H: 1.0, up: 5, gap: 7, down: 8, hw: 4 });               // small gap jump
    pad(22, -50, 0, 'table', { H: 1.2, up: 6, top: 7, down: 8, hw: 4.2 });
    pad(46, 0, Math.PI, 'table', { H: 2.3, up: 9, top: 12, down: 13, hw: 4.4 });         // big table
    pad(-10, 0, Math.PI, 'kicker', { H: 1.5, up: 7, gap: 10, down: 10, hw: 4 });         // medium gap
    pad(-56, 36, 0, 'rollers', { H: 0.75, wl: 7, n: 7, hw: 4.2 });                       // rhythm section
    pad(16, 36, 0, 'step', { H: 1.8, up: 7, top: 14, down: 10, hw: 4.2 });               // step-up / drop
    pad(-28, 57, Math.PI, 'rollers', { H: 0.32, wl: 4.5, n: 7, hw: 4.4 });               // start-straight whoops
    for (const p of pads) {
      p.cos = Math.cos(p.heading); p.sin = Math.sin(p.heading);
      const len = p.kind === 'rollers' ? p.wl * p.n + 2 : (p.up + (p.top ?? p.gap + 6.4 + 1.5) + p.down + 2);
      p.len = len;
      p.fn = p.kind === 'table' ? tableFn(p.H, p.up, p.top, p.down)
        : p.kind === 'kicker' ? doubleFn(p.H, p.up, p.gap, 0, p.down)
          : p.kind === 'rollers' ? wavesFn(p.wl * p.n, p.H, p.wl, 0.06)
            : p.kind === 'step' ? stepUpFn(p.H, p.up, p.top, p.down) : null;
      const r = Math.max(len, p.hw + 4);
      p.box = { x0: p.x - r - 4, x1: p.x + r + 4, z0: p.z - r - 4, z1: p.z + r + 4 };
    }
    this.pads = pads;
    this._genMx(cx, cz);
  }

  /**
   * The motocross lap: a closed centre line with a half-width and, in every corner, a berm on the outside
   * and two shallow ruts (height function `_mxHeight`; the park mesh samples the same function).
   */
  _genMx(cx, cz) {
    const path = new Path(mxPoints().map(([x, z]) => [cx + x, cz + z]), { closed: true, step: 1 });
    path.buildGrid(15, 8);
    const N = path.N;
    this.mxHW = new Float32Array(N).fill(MX_HW);
    // corner strength 0…1 from the curvature (R 45 m and wider = flat, R 22 m and tighter = full berm)
    let berm = new Float32Array(N);
    for (let i = 0; i < N; i++) berm[i] = Math.sign(path.kappa[i]) * smoothstep(1 / 60, 1 / 27, Math.abs(path.kappa[i]));
    // no berm where a jump is: the take-offs stay straight and square
    for (const p of this.pads) for (let i = 0; i < N; i++) {
      const dx = path.x[i] - p.x, dz = path.z[i] - p.z;
      const lx = dx * p.cos - dz * p.sin, lz = dx * p.sin + dz * p.cos;
      if (Math.abs(lz) < 3 && lx > -5 && lx < p.len + 2) berm[i] = 0;
    }
    berm = path.smooth(berm, 5, 2);
    this.mxBerm = berm;
    this.mxPath = path;
  }

  /** Corner shaping of the motocross course at (x,z): berm outside, ruts on the two lines (m, 0 elsewhere). */
  _mxHeight(x, z) {
    const path = this.mxPath, q = path.nearest(x, z, this._qm);
    if (!q) return 0;
    const b = path.at(this.mxBerm, q.s), w = Math.abs(b);
    if (w < 0.01) return 0;
    const out = b > 0 ? q.d : -q.d; // + = outside of the bend (d is + to the right, a left bend turns left)
    let h = 1.75 * smoothstep(1.0, 6.4, out) * (1 - smoothstep(6.6, 10.2, out));
    // ruts: worn grooves on the outside line (foot of the berm) and on the inside line
    for (const [c, dep] of MX_RUTS) { const u = (out - c) / 1.0; if (u > -1 && u < 1) h -= dep * (1 - u * u) ** 2; }
    return h * w;
  }

  /** 1 on the motocross course and its berms, 0 on the grass infield between the lanes. */
  mxLane(x, z) {
    const q = this.mxPath.nearest(x, z, this._qm);
    return q ? 1 - smoothstep(MX_HW + 3.5, MX_HW + 7.5, Math.abs(q.d)) : 0;
  }

  /** How worn the motocross line is at (x,z): 0 = off the course, 1 = the groove everyone rides. */
  mxWear(x, z) {
    const q = this.mxPath.nearest(x, z, this._qm);
    if (!q) return 0;
    const b = this.mxPath.at(this.mxBerm, q.s), out = b > 0 ? q.d : -q.d;
    const edge = 1 - smoothstep(MX_HW - 0.8, MX_HW + 1.2, Math.abs(q.d));
    const line = Math.max(Math.exp(-((out / 1.6) ** 2)), Math.abs(b) * Math.exp(-(((out - 2.2) / 1.6) ** 2)));
    return edge * (0.35 + 0.65 * line);
  }

  /** Height of the park pads at (x,z) (0 outside). */
  padHeight(x, z) {
    let h = 0;
    for (const p of this.pads) {
      if (x < p.box.x0 || x > p.box.x1 || z < p.box.z0 || z > p.box.z1) continue;
      const dx = x - p.x, dz = z - p.z;
      // local: lx along heading (cos h, −sin h), lz right (sin h, cos h)
      const lx = dx * p.cos - dz * p.sin, lz = dx * p.sin + dz * p.cos;
      let v = 0;
      {
        const lat = 1 - smoothstep(p.hw, p.hw + 2.4 + p.H, Math.abs(lz)); // sides under 40°
        if (lat <= 0) continue;
        v = p.fn(lx) * lat;
      }
      if (v > h) h = v;
    }
    return h;
  }

  /** Flatten the start/paddock zone and the jump park; add park pads. */
  applyAreas(x, z, h) {
    const ws = rectW(this.startZone, x, z, 34);
    if (ws > 0) h = lerp(h, this.startH, ws);
    const R = this.parkRect;
    if (x > R.x0 - 40 && x < R.x1 + 40 && z > R.z0 - 40 && z < R.z1 + 40) {
      const wp = rectW(R, x, z, 36);
      if (wp > 0) {
        h = lerp(h, this.parkH + 0.4 * Math.sin(x * 0.05) * Math.sin(z * 0.07), wp);
        if (wp > 0.97) h += this.padHeight(x, z) + this._mxHeight(x, z);
      }
    }
    return h;
  }

  // ───────────────────────── profiles ─────────────────────────
  _preTrail(x, z) { return this.applyAreas(x, z, this.world.base(x, z)); }

  _genProfiles() {
    const t = this.trail, N = t.N;
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) raw[i] = this._preTrail(t.x[i], t.z[i]);
    this.rawH = raw;
    // centre height: terrain smoothed along the trail (cut & fill); less smoothing on the climbs
    this.trailH = t.smooth(raw, 34, 3);
    this.shoulder = new Float32Array(N);
    this.bank = new Float32Array(N);
    this.feat = new Float32Array(N);
    this.flags = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const cut = Math.abs(raw[i] - this.trailH[i]);
      const R = 1 / Math.max(1e-4, Math.abs(t.kappa[i]));
      // cut & fill shoulder wide enough for ≤ ~25° (smoothstep max slope = 1.5·cut / width)
      this.shoulder[i] = clamp(4 + 3.1 * cut, 4, Math.min(26, Math.max(9, 0.6 * R)));
      const sec = this.sections[this.secIdx[i]];
      const v = sec.speed;
      const k = t.kappa[i];
      const bank = Math.atan((k * v * v) / 9.81);
      const bankMax = sec.kind === 'berms' ? 0.36 : sec.kind === 'forest' ? 0.16 : sec.kind === 'gravel' ? 0.12 : 0.26;
      this.bank[i] = clamp(bank, -bankMax, bankMax) * smoothstep(1 / 220, 1 / 60, Math.abs(k));
      if (sec.kind === 'gravel') this.flags[i] = F_GRAVEL;
    }
    this.bank = t.smooth(this.bank, 14, 2);
    this.shoulder = t.smooth(this.shoulder, 20, 1);
  }

  _sec(id) { return this.sections.find((S) => S.id === id); }

  _addFeature(type, s0, len, fn, opts = {}) {
    const t = this.trail;
    s0 = t.wrapS(s0);
    const F = { type, s0, len, ...opts };
    this.features.push(F);
    if (fn) {
      const i0 = Math.round(s0 / t.step);
      const n = Math.round(len / t.step);
      for (let j = -4; j <= n + 4; j++) {
        const i = t._idx(i0 + j);
        const v = fn(j * t.step, F);
        if (v != null && Math.abs(v) > Math.abs(this.feat[i])) this.feat[i] = v;
      }
    }
    return F;
  }

  /** Straightest window of length len inside [a, b] (arc lengths). */
  _straightIn(a, b, len, avoid = []) {
    const t = this.trail;
    let best = Infinity, bs = a;
    for (let s0 = a; s0 + len <= b; s0 += 2) {
      let m = 0;
      for (let s = s0 - 6; s <= s0 + len + 6; s += 2) m = Math.max(m, Math.abs(t.at(t.kappa, s)));
      const clash = avoid.some(([x0, x1]) => s0 < x1 && s0 + len > x0);
      const score = m + (clash ? 1 : 0) + Math.abs(s0 - (a + b - len) / 2) * 2e-5;
      if (score < best) { best = score; bs = s0; }
    }
    return bs;
  }

  _genFeatures() {
    const t = this.trail;
    this.features = [];
    this.features.push({ type: 'start', s0: t.wrapS(this._gateS - 50), len: 140 });
    const S = (id) => this._sec(id);
    const secLen = (Sx) => Sx.s1 - Sx.s0;
    // C — tabletop
    {
      const Sx = S('table');
      const L = 9 + 10 + 13;
      const s0 = this._straightIn(Sx.s0 + 10, Sx.s1 - 4, L);
      this._addFeature('tabletop', s0, L, tableFn(1.6, 9, 10, 13), { kind: 'tabletop', height: 1.6, vmax: 13 });
    }
    // E — whoops
    {
      const Sx = S('whoops');
      const L = Math.min(72, secLen(Sx) - 16);
      const s0 = this._straightIn(Sx.s0 + 6, Sx.s1, L);
      this._addFeature('whoops', s0, L, wavesFn(L, 0.48, 5.6, 0.1), { kind: 'whoops', height: 0.48, vmax: 10.5 });
    }
    // F — fire road: gentle rollers
    {
      const Sx = S('fireroad');
      const L = 70;
      const s0 = Sx.s0 + secLen(Sx) * 0.35;
      this._addFeature('rollers', s0, L, wavesFn(L, 0.55, 23, 0.15), { kind: 'rollers', height: 0.55, vmax: 17 });
    }
    // G — creek (the creek path carves the ford; flags set in _genSideProfiles)
    {
      const Sx = S('creek');
      this._creekSec = Sx;
    }
    // H — two doubles
    {
      const Sx = S('doubles');
      const L1 = 7 + 3.2 * 2 + 4 + 1.5 + 9;
      const a = this._straightIn(Sx.s0 + 6, Sx.s0 + secLen(Sx) * 0.55, L1);
      this._addFeature('tabletop', a, L1, doubleFn(1.35, 7, 4, 0.55, 9), { kind: 'double', height: 1.35, vmax: 12.5 });
      const L2 = 8 + 3.2 * 2 + 5 + 1.5 + 10;
      const b = this._straightIn(a + L1 + 14, Sx.s1 + 10, L2);
      this._addFeature('tabletop', b, L2, doubleFn(1.6, 8, 5, 0.6, 10), { kind: 'double', height: 1.6, vmax: 12.5 });
    }
    // I — forest: two log crossings (autopilot knows logs at +3 / +11 m) & roots
    {
      const Sx = S('forest');
      const a = this._straightIn(Sx.s0 + 20, Sx.s0 + secLen(Sx) * 0.5, 16);
      this._addFeature('logs', a, 16, null, { kind: 'logs', vmax: 6.5 });
      this._addFeature('rollers', Sx.s0 + secLen(Sx) * 0.62, 40, wavesFn(40, 0.3, 8, 0.15), { kind: 'rollers', height: 0.3, vmax: 8 });
    }
    // J — rocky climb
    {
      const Sx = S('rocks');
      const L = secLen(Sx) - 8;
      const F = this._addFeature('rockgarden', Sx.s0 + 4, L, null, { kind: 'rocks', vmax: 6.5 });
      const i0 = Math.round(F.s0 / t.step);
      for (let j = 0; j < L; j++) this.flags[t._idx(i0 + j)] = F_ROCK;
    }
    // K — descent: step-down roller
    {
      const Sx = S('descent');
      this._addFeature('rollers', Sx.s0 + secLen(Sx) * 0.55, 36, wavesFn(36, 0.6, 12, 0.15), { kind: 'rollers', height: 0.6, vmax: 11 });
    }
    // L — mud: three puddles
    {
      const Sx = S('mud');
      const n = 3, Ls = [9, 12, 8];
      for (let k = 0; k < n; k++) {
        const s0 = Sx.s0 + 10 + k * ((secLen(Sx) - 30) / n);
        const F = this._addFeature('puddle', s0, Ls[k], dipFn(Ls[k], 0.26), { kind: 'puddle', puddle: true, vmax: 9 });
        const i0 = Math.round(F.s0 / t.step);
        for (let j = 1; j < F.len - 1; j++) this.flags[t._idx(i0 + j)] = F_MUD;
      }
      // a muddy stretch between the puddles
      for (let s = Sx.s0 + 4; s < Sx.s1 - 4; s += 1) if (this.flags[t._idx(Math.round(s / t.step))] === F_DIRT && Math.sin(s * 0.21) > 0.55) this.flags[t._idx(Math.round(s / t.step))] = F_MUD;
    }
    // M — step-up then big table
    {
      const Sx = S('jumps');
      const L1 = 7 + 12 + 11;
      const a = this._straightIn(Sx.s0 + 4, Sx.s0 + secLen(Sx) * 0.5, L1);
      this._addFeature('stepup', a, L1, stepUpFn(1.3, 7, 12, 11), { kind: 'stepup', height: 1.3, vmax: 12 });
      const L2 = 9 + 13 + 15;
      const b = this._straightIn(a + L1 + 10, Sx.s1 + 30, L2);
      this._addFeature('tabletop', b, L2, tableFn(2.0, 9, 13, 15), { kind: 'tabletop', height: 2.0, vmax: 13 });
    }
    // B — a little roller in the berm section
    {
      const Sx = S('berms');
      this._addFeature('rollers', Sx.s0 + secLen(Sx) * 0.45, 26, wavesFn(26, 0.5, 13, 0.2), { kind: 'rollers', height: 0.5, vmax: 12 });
    }
    // flatten the berm lip / bank under jump faces (banked jumps feel wrong)
    for (const F of this.features) {
      if (!['tabletop', 'stepup', 'whoops'].includes(F.type)) continue;
      const i0 = Math.round(F.s0 / t.step);
      for (let j = -12; j < F.len + 12; j++) this.bank[t._idx(i0 + j)] *= 0.15;
    }
    // transitions: smooth the feature heights slightly
    this.feat = t.smooth(this.feat, 2.2, 1);
    // the shoulder is wide enough for the height it has to blend away: a jump's sides (see carve: fw)
    // and a banked turn's raised outside / lowered inside edge (PLAN §5.2: ≤ 25° within 3 m of the edge)
    for (let i = 0; i < t.N; i++) {
      const b = Math.abs(this.bank[i]), bh = Math.tan(b) * (this.hw[i] + 1) + 1.6 * b;
      this.shoulder[i] = Math.min(28, Math.max(this.shoulder[i], 4 + 3 * Math.abs(this.feat[i]), 4 + 3 * bh));
    }
    this.shoulder = t.smooth(this.shoulder, 10, 1);
  }

  _genSideProfiles() {
    const t = this.trail;
    // hill climb: carved, steep (little smoothing); first point matches the loop
    {
      const h = this.hill, N = h.N;
      const raw = new Float32Array(N);
      for (let i = 0; i < N; i++) raw[i] = this._preTrail(h.x[i], h.z[i]);
      this.hillH = h.smooth(raw, 18, 2);
      const q = t.nearestGlobal(h.x[0], h.z[0]);
      const h0 = t.at(this.trailH, q.s);
      for (let i = 0; i < N; i++) {
        const s = i * h.step;
        const w = 1 - smoothstep(4, 34, s);
        this.hillH[i] = lerp(this.hillH[i], h0, w);
      }
      // summit plateau
      for (let i = N - 1, top = this.hillH[N - 1]; i >= 0 && (N - 1 - i) * h.step < 14; i--) this.hillH[i] = Math.max(this.hillH[i], top);
      this.hillShoulder = new Float32Array(N).fill(5);
      for (let i = 0; i < N; i++) this.hillShoulder[i] = clamp(4 + 1.6 * Math.abs(raw[i] - this.hillH[i]), 4, 16);
      this.hillHW = 2.3;
    }
    // creek: water level follows the smoothed valley floor; crossing matched to the trail
    {
      const c = this.creek, N = c.N;
      const raw = new Float32Array(N);
      for (let i = 0; i < N; i++) raw[i] = this._preTrail(c.x[i], c.z[i]);
      // water level: smoothed terrain minus 0.6, monotonic downstream
      const sm = c.smooth(raw, 40, 3);
      const lvl = new Float32Array(N);
      for (let i = 0; i < N; i++) lvl[i] = sm[i] - 0.65;
      // match the crossing
      let best = Infinity, bi = 0;
      for (let i = 0; i < N; i++) {
        const q = t.nearest(c.x[i], c.z[i]);
        if (q && q.dist < best) { best = q.dist; bi = i; }
      }
      const q = t.nearest(c.x[bi], c.z[bi]);
      const sx = q ? q.s : 0;
      this.creekCrossS = sx;
      const ht = t.at(this.trailH, sx) - 0.06;
      this.creekCrossLevel = ht;
      for (let i = 0; i < N; i++) {
        const d = Math.abs(i - bi) * c.step;
        const w = 1 - smoothstep(10, 60, d);
        lvl[i] = lerp(lvl[i], ht, w);
      }
      for (let i = 1; i < N; i++) lvl[i] = Math.min(lvl[i], lvl[i - 1] + 0.02); // flows to the end (gentle)
      this.creekLevel = c.smooth(lvl, 10, 1);
      this.creekHW = 3.2;   // water half-width at the surface
      this.creekDepth = 0.5;
      // flag the ford on the trail
      for (let s = sx - 9; s <= sx + 9; s++) {
        const i = t._idx(Math.round(s / t.step));
        this.flags[i] = Math.abs(s - sx) < 5.5 ? F_WATER : F_MUD;
      }
      const F = { type: 'puddle', kind: 'water', s0: t.wrapS(sx - 8), len: 16, puddle: true, water: true, vmax: 8 };
      this.features.push(F);
    }
  }

  // ───────────────────────── carving (used by World.heightNoBumps) ─────────────────────────
  /**
   * Carve the hill-climb path, the loop and the creek into a pre-trail height h.
   * @returns {number}
   */
  carve(x, z, h) {
    // hill-climb side path
    const hq = this.hill.nearest(x, z, this._qh);
    if (hq) {
      const ad = Math.abs(hq.d), hw = this.hillHW;
      const sh = this.hill.at(this.hillShoulder, hq.s);
      const w = 1 - smoothstep(hw, hw + sh, ad);
      if (w > 0) {
        let ht = this.hill.at(this.hillH, hq.s);
        if (ad < hw) ht -= 0.06 * (1 - (ad / hw) ** 2);
        // fade in from the loop junction
        h = lerp(h, ht, w * smoothstep(0, 3, hq.s + 3));
      }
    }
    // the loop
    const t = this.trail;
    const tq = t.nearest(x, z, this._q);
    let wTrail = 0;
    if (tq) {
      const ad = Math.abs(tq.d), s = tq.s;
      const hw = t.at(this.hw, s);
      const sh = t.at(this.shoulder, s);
      const w = 1 - smoothstep(hw, hw + sh, ad);
      wTrail = w;
      if (w > 0) {
        const hc = t.at(this.trailH, s);
        const feat = t.at(this.feat, s);
        const bank = t.at(this.bank, s);
        // jump sides fall off at ≤ ~26° (the fade widens with the feature height); no cliff off a table
        const fw = 1 - smoothstep(hw - 0.3, hw + 0.6 + 2.6 * Math.abs(feat), ad);
        let ht = hc + feat * fw + Math.tan(bank) * clamp(tq.d, -hw - 1, hw + 1);
        const out = tq.d * Math.sign(bank);
        // berm face: a rideable ramp on the outside of the turn (continuous curvature, no lip)
        if (Math.abs(bank) > 0.05) ht += 1.6 * Math.abs(bank) * smoothstep(hw - 1.6, hw + 1.6, out) * (1 - smoothstep(hw + 2.2, hw + 5.5, out));
        // dished surface with two worn tyre lines (ruts)
        if (ad < hw) {
          const rut = Math.exp(-(((ad - 0.42) / 0.16) ** 2));
          ht -= 0.06 * (1 - (ad / hw) ** 2) + 0.03 * rut;
        }
        h = lerp(h, ht, w);
      }
    }
    // creek channel (after the trail: the ford dips into the water)
    const cq = this.creek.nearest(x, z, this._qc);
    if (cq && cq.s > 0.5 && cq.s < this.creek.length - 0.5) {
      const ad = Math.abs(cq.d);
      const bankW = this.creekHW + 4.5;
      const lvl = this.creek.at(this.creekLevel, cq.s);
      // where the valley side stands higher than the channel rim (lvl + 0.9 m), the bank is laid back
      // out to 2.2 m per metre of excess (≤ 8 m more; ≤ ~30–40°) instead of ending in a vertical wall
      // at bankW — a 2–5 m cliff the bike's wheels and belly hit like a spring (launched it 60 m up)
      const ex = h - (lvl + 0.9);
      const W = bankW + clamp(2.2 * ex, 0, 8);
      if (ad < W) {
        const u = Math.min(1, ad / bankW);
        const bed = lvl - this.creekDepth + (this.creekDepth + 0.9) * smoothstep(0.25, 1, u) ** 1.4;
        // smooth-min with the existing ground (k = 0.4 m)
        const k = 0.4;
        const hh = clamp(0.5 + 0.5 * (bed - h) / k, 0, 1);
        const sm = lerp(bed, h, hh) - k * hh * (1 - hh);
        let c = Math.min(h, sm);
        // the laid-back bank (not on the loop's own cut: the ford approaches stay as graded)
        if (ex > 0 && W > bankW) {
          const old = ad < bankW ? c : h;
          const laid = lerp(c, h, smoothstep(bankW * 0.75, W, ad));
          c = lerp(laid, old, wTrail);
        } else if (ad >= bankW) c = h;
        // the creek ends in a pond: fade the channel at the ends
        const endW = smoothstep(0, 12, cq.s) * smoothstep(0, 6, this.creek.length - cq.s);
        h = lerp(h, c, endW);
      }
    }
    return h;
  }

  // ───────────────────────── queries ─────────────────────────
  /** loop s (internal) → public s (0 at the gate) */
  pubS(s) { return this.trail.wrapS(s - this._gateS); }
  intS(sp) { return this.trail.wrapS(sp + this._gateS); }

  widthAt(u) { return 2 * this.trail.at(this.hw, this.intS(u * this.length)); }

  /** Centre-line ridden height at internal s. */
  centreHeight(s) { return this.trail.at(this.trailH, s) + this.trail.at(this.feat, s); }

  pointAt(u, out = {}) {
    const s = this.intS(u * this.length);
    const p = this.trail.sample(s);
    out.x = p.x; out.z = p.z; out.heading = p.heading; out.s = u * this.length;
    out.y = this.world.heightNoBumps ? this.world.heightNoBumps(p.x, p.z) : this.centreHeight(s);
    return out;
  }

  /** u of the nearest centre-line point. */
  nearestU(pos) {
    const x = pos.x, z = pos.z;
    let q = this.trail.nearest(x, z, this._q);
    const s = q ? q.s : this.trail.nearestGlobal(x, z).s;
    return this.pubS(s) / this.length;
  }

  /** Nearest with lateral offset: { u, s (public), d (+right), dist }. */
  locate(pos) {
    const x = pos.x, z = pos.z;
    let q = this.trail.nearest(x, z, {});
    if (!q) { const g = this.trail.nearestGlobal(x, z); q = { s: g.s, d: 0, dist: g.dist }; }
    const sp = this.pubS(q.s);
    return { u: sp / this.length, s: sp, d: q.d, dist: q.dist };
  }

  sectionAt(u) {
    const s = this.intS(u * this.length);
    return this.sections[this.secIdx[this.trail._idx(Math.round(s / this.trail.step))]];
  }

  /** Surface type at (x,z). */
  surfaceAt(x, z) {
    const t = this.trail;
    const tq = t.nearest(x, z, this._q);
    if (tq) {
      const hw = t.at(this.hw, tq.s);
      if (Math.abs(tq.d) < hw + 0.9) {
        const f = this.flags[t._idx(Math.round(tq.s / t.step))];
        if (f === F_WATER) return this._inWater(x, z) ? 'water' : 'mud';
        return FLAG_NAME[f];
      }
    }
    const hq = this.hill.nearest(x, z, this._qh);
    if (hq && Math.abs(hq.d) < this.hillHW + 0.8) return hq.s > this.hill.length * 0.55 ? 'rock' : 'dirt';
    const cq = this.creek.nearest(x, z, this._qc);
    if (cq && Math.abs(cq.d) < this.creekHW + 1.5) return this._inWater(x, z) ? 'water' : 'mud';
    const R = this.parkRect;
    if (x > R.x0 - 2 && x < R.x1 + 2 && z > R.z0 - 2 && z < R.z1 + 2 && this.mxLane(x, z) > 0.4) return 'dirt';
    const Pd = this.paddockRect;
    if (x > Pd.x0 && x < Pd.x1 && z > Pd.z0 && z < Pd.z1) return 'gravel';
    return null; // let the world decide (grass / dirt patches / rock slopes)
  }

  _inWater(x, z) {
    const cq = this.creek.nearest(x, z, this._qc);
    if (!cq) return false;
    const lvl = this.creek.at(this.creekLevel, cq.s);
    const h = this.world.heightNoBumps ? this.world.heightNoBumps(x, z) : lvl;
    return h < lvl - 0.02;
  }

  /** Water surface height at (x,z) or null. */
  waterLevelAt(x, z) {
    const cq = this.creek.nearest(x, z, this._qc);
    if (!cq || Math.abs(cq.d) > this.creekHW + 3) return null;
    return this.creek.at(this.creekLevel, cq.s);
  }

  // ───────────────────────── meta: checkpoints, jumps, start ─────────────────────────
  _genMeta() {
    const t = this.trail, L = (this.length = t.length);
    // sections with public s / u (ordered from the gate)
    for (const S of this.sections) {
      S.ps0 = this.pubS(S.s0);
      S.ps1 = S.ps0 + (S.s1 - S.s0);
      S.u0 = S.ps0 / L; S.u1 = S.ps1 / L; // u1 may exceed 1 for the section that spans the gate
    }
    // jumps
    this.jumps = this.features.filter((F) => ['tabletop', 'stepup', 'whoops', 'rollers'].includes(F.type) || F.kind === 'double')
      .map((F) => ({ u: this.pubS(F.s0) / L, uEnd: this.pubS(F.s0 + F.len) / L, s: this.pubS(F.s0), len: F.len, kind: F.kind || F.type, height: F.height || 0 }))
      .sort((a, b) => a.u - b.u);
    // checkpoints: start/finish + every ~L/12, nudged off jump faces / water
    const n = 12;
    const busy = (sp) => this.features.some((F) => F.type !== 'start' && t.wrapS(this.intS(sp) - F.s0 + 8) < F.len + 16);
    this.checkpoints = [];
    for (let k = 0; k < n; k++) {
      let sp = (k * L) / n;
      if (k > 0) { let tries = 0; while (busy(sp) && tries++ < 60) sp += 3; }
      const s = this.intS(sp);
      const p = t.sample(s);
      const y = this.centreHeight(s);
      const sec = this.sections[this.secIdx[t._idx(Math.round(s / t.step))]];
      this.checkpoints.push({
        index: k, u: sp / L, s: sp,
        position: new THREE.Vector3(p.x, y, p.z),
        forward: new THREE.Vector3(Math.cos(p.heading), 0, -Math.sin(p.heading)),
        heading: p.heading,
        width: 2 * t.at(this.hw, s) + 1.5,
        name: k === 0 ? 'Start / Finish' : `${sec.name}`,
      });
    }
    // start: 1.5 m behind the line (front wheel on the line)
    {
      const s = this.intS(-1.5);
      const p = t.sample(s);
      this.start = { position: new THREE.Vector3(p.x, this.centreHeight(s), p.z), heading: p.heading, u: this.pubS(s) / L, s: this.pubS(s) };
    }
    // spline: centre line every ~4 m from the gate, y = ridden height
    {
      const pts = [];
      const m = Math.round(L / 4);
      for (let k = 0; k < m; k++) {
        const s = this.intS((k * L) / m);
        const p = t.sample(s);
        pts.push(new THREE.Vector3(p.x, this.centreHeight(s), p.z));
      }
      this.spline = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
      this.spline.arcLengthDivisions = Math.max(200, m * 2);
    }
    // free-ride park, paddock, hill climb
    const R = this.parkRect, Pd = this.paddockRect;
    this.freeRide = {
      name: 'Jump Park',
      center: new THREE.Vector3((R.x0 + R.x1) / 2, this.parkH, (R.z0 + R.z1) / 2),
      heading: 0,
      bounds: { ...R },
      spawn: { position: new THREE.Vector3((R.x0 + R.x1) / 2 + 76, this.parkH, (R.z0 + R.z1) / 2), heading: Math.PI }, // facing the big table
      pads: this.pads.map((p) => ({ x: p.x, z: p.z, heading: p.heading, kind: p.kind })),
    };
    this._mxMeta();
    this.paddock = { center: new THREE.Vector3((Pd.x0 + Pd.x1) / 2, this.startH, (Pd.z0 + Pd.z1) / 2), bounds: { ...Pd }, heading: 0 };
    {
      const h = this.hill;
      const p0 = h.sample(4), pe = h.sample(h.length - 2);
      this.hillClimb = {
        name: 'Hill Climb', path: h, length: h.length,
        start: { position: new THREE.Vector3(p0.x, h.at(this.hillH, 4), p0.z), heading: p0.heading },
        top: new THREE.Vector3(pe.x, h.at(this.hillH, h.length - 2), pe.z),
        junctionU: this.nearestU({ x: h.x[0], z: h.z[0] }),
        rise: h.at(this.hillH, h.length - 2) - h.at(this.hillH, 0),
      };
    }
    // on-loop climb (for a hill-climb game mode): run-up + rocky climb to the ridge top
    {
      const rs = this._sec('rocks'), ds = this._sec('descent');
      const wrap = (u) => ((u % 1) + 1) % 1;
      if (rs && ds) this.climb = { name: 'Rocky Climb', startU: wrap(rs.u0 - 25 / L), endU: wrap(ds.u0 + 12 / L) };
    }
  }

  /** Contract-shaped description of the motocross lap (game.js, ride.js): start gate, gates, spline, jumps. */
  _mxMeta() {
    const p = this.mxPath, L = p.length, h = (x, z) => this.applyAreas(x, z, this.world.base(x, z));
    const at = (s) => { const q = p.sample(s); return { position: new THREE.Vector3(q.x, h(q.x, q.z), q.z), forward: new THREE.Vector3(Math.cos(q.heading), 0, -Math.sin(q.heading)), heading: q.heading, u: q.s / L, s: q.s, width: MX_HW * 2 }; };
    // gates on the straights between the obstacles (metres from the park centre)
    const R = this.parkRect, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
    const near = (x, z) => p.nearestGlobal(cx + x, cz + z).s;
    const marks = [['First turn', -105, 34], ['West table', -86, -50], ['Back straight', 60, -50], ['Sweeper', 62, 0], ['Big table', -56, 0], ['Left-hander', -62, 36], ['Step-up', 64, 36]];
    const pts = [];
    for (let i = 0, m = Math.round(L / 4); i < m; i++) { const q = p.sample((i * L) / m); pts.push(new THREE.Vector3(q.x, h(q.x, q.z), q.z)); }
    const spline = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    const checkpoints = [{ ...at(0), index: 0, name: 'Finish' }, ...marks.map(([name, x, z], i) => ({ ...at(near(x, z)), index: i + 1, name }))];
    const st = at(L - 1.5);
    this.mx = {
      name: 'Motocross', path: p, hw: this.mxHW, halfWidth: MX_HW, length: L, spline, checkpoints,
      start: { position: st.position, heading: st.heading, u: st.u },
      nearestU: (pos) => { const q = p.nearest(pos.x, pos.z, this._qm); return (q ? q.s : p.nearestGlobal(pos.x, pos.z).s) / L; },
      widthAt: () => MX_HW * 2,
      surfaceAt: () => 'dirt',
      pads: this.pads,
    };
  }

  /**
   * Autopilot helper: pure-pursuit target on the loop + a target speed from the curvature
   * ahead and the features (jumps, whoops, rocks, water).
   * @param {{x:number,z:number}} pos
   * @param {{yaw?:number, speed?:number, lookAhead?:number}} [o]
   */
  autopilotTarget(pos, opts = {}) {
    if (typeof opts === 'number') opts = { lookAhead: opts };
    const { yaw = null, speed = 0, lookAhead = null } = opts || {};
    const t = this.trail;
    let q = t.nearest(pos.x, pos.z, {});
    if (!q) { const g = t.nearestGlobal(pos.x, pos.z); q = { s: g.s, d: 0 }; }
    const u = Math.max(0, speed);
    const L = lookAhead ?? clamp(5 + 0.75 * u, 6, 22);
    const tgt = t.sample(q.s + L);
    const ts = q.s + L;
    const target = new THREE.Vector3(tgt.x, this.centreHeight(ts), tgt.z);
    let curvature = 0;
    if (yaw != null) {
      const dx = tgt.x - pos.x, dz = tgt.z - pos.z;
      let alpha = Math.atan2(-dz, dx) - yaw;
      alpha = Math.atan2(Math.sin(alpha), Math.cos(alpha));
      curvature = (2 * Math.sin(alpha)) / Math.max(4, Math.hypot(dx, dz));
    }
    let kMax = 0;
    for (let s = q.s; s < q.s + 12 + u * 2.2; s += 2) kMax = Math.max(kMax, Math.abs(t.at(t.kappa, s)));
    let vT = Math.min(17, Math.sqrt((0.45 * 9.81) / Math.max(kMax, 1e-3)));
    let feature = null, pitch = 0;
    for (const F of this.features) {
      if (F.type === 'start' || !F.vmax) continue;
      const ahead = t.wrapS(F.s0 - q.s);
      const inside = t.wrapS(q.s - F.s0) < F.len;
      if (ahead < 35 || inside) { if (F.vmax < vT) { vT = F.vmax; feature = F; } }
      if (F.type === 'logs' || F.type === 'rockgarden') {
        for (const off of F.type === 'logs' ? [3, 11] : [0]) {
          const a2 = t.wrapS(F.s0 + off - q.s) - 1.9;
          if (a2 > 0 && a2 < 3.2) pitch = 1;
        }
      }
    }
    const sec = this.sections[this.secIdx[t._idx(Math.round(q.s / t.step))]];
    // x/y/z mirror the target so the result can be used directly as a point
    return { x: target.x, y: target.y, z: target.z, target, u: this.pubS(q.s) / this.length, s: this.pubS(q.s), lateral: q.d, curvature, targetSpeed: vT, heading: tgt.heading, pitch, feature, section: sec };
  }

  /** Minimap / overview data. */
  mapData(step = 6) {
    const pts = (p, st) => { const a = []; for (let s = 0; s < p.length; s += st) { const q = p.sample(s); a.push(q.x, q.z); } return a; };
    const t = this.trail;
    return {
      trail: (() => { const a = []; for (let sp = 0; sp < t.length; sp += step) { const q = t.sample(this.intS(sp)); a.push(q.x, q.z); } return a; })(),
      road: pts(this.hill, step),
      creek: pts(this.creek, step * 2),
      park: { ...this.parkRect },
      mx: pts(this.mxPath, step),
      paddock: { ...this.paddockRect },
      features: this.features.filter((f) => f.type !== 'start').map((f) => { const q = t.sample(f.s0 + f.len / 2); return { type: f.type, kind: f.kind, x: q.x, z: q.z }; }),
      checkpoints: this.checkpoints.map((c) => ({ x: c.position.x, z: c.position.z, index: c.index })),
    };
  }
}

/** Contract entry point. */
export function createTrack(world) { return new Track(world); }

export default createTrack;
