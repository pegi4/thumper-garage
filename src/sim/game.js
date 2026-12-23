// ─────────────────────────────────────────────────────────────────────────────
// Ride GAME logic: modes, checkpoints, lap/sector timing, stunt scoring + combos,
// medals, respawn decisions, best times. No DOM, no rendering, so node can test it
// (tools/game-test.mjs).
//
//   const track = resolveTrack(world);            // world.getTrack() or a fallback
//   const game = new Game({ track, bikeId, specs, storage, onRespawn });
//   game.start('trial');                          // 'free' | 'trial' | 'mx' | 'stunt' | 'climb'
//   each frame: game.update(dt, snapshot(phys, input));
//   for (const ev of game.takeEvents()) …         // popups, sfx, HUD flashes
//   game.hud()                                    // what the HUD shows
//
// Snapshot (built by ride.js from the physics object; every field optional except pos):
//   { pos:Vector3, vel:Vector3, yaw, speed, lean, pitch, groundPitch, airborne,
//     onGround:{front,rear}, wheelieAngle, crashed, crashReason, drift, throttle,
//     gear, engineRunning, jumpDist, braking, frontBrake }
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { pilotAutoshift } from './autoshift.js';
import { GoalBook, medalKey } from './goals.js';
import { t as say, lang } from '../ui/i18n.js';

const num = (v, d) => (lang === 'sl' ? v.toFixed(d).replace('.', ',') : v.toFixed(d));

export const GAME_MODES = {
  free: { id: 'free', name: 'Free Ride', short: 'FREE RIDE', desc: 'Ride the valley at your own pace: the trail loop, the hill climb, the jump park next to the start. Nothing is timed.' },
  trial: { id: 'trial', name: 'Time Trial', short: 'TIME TRIAL', desc: 'Laps of the trail through every checkpoint in order. Beat your best lap and race its ghost.' },
  mx: { id: 'mx', name: 'Motocross', short: 'MOTOCROSS', desc: 'Gate drop, whoops, tables, a gap and bermed corners: short laps of the motocross course in the jump park. Beat your best lap and race its ghost.' },
  stunt: { id: 'stunt', name: 'Stunt Challenge', short: 'STUNTS', desc: '90 seconds in the jump park: wheelies, stoppies, big air, clean landings. Chain tricks for a combo multiplier.' },
  climb: { id: 'climb', name: 'Hill Climb', short: 'HILL CLIMB', desc: 'Sprint up the climb section to the summit flag against the clock.' },
};
export const MODE_ORDER = ['free', 'trial', 'mx', 'stunt', 'climb'];
/** Modes ridden in laps with splits, a ghost and a best lap. */
export const isLapMode = (mode) => mode === 'trial' || mode === 'mx';

export const SETTINGS_VERSION = 2;
export const DEFAULT_SETTINGS = {
  v: SETTINGS_VERSION,
  assist: 'arcade',       // 'arcade' (Easy) | 'sport' (Normal) | 'sim' — storage keys kept (PLAN §2.4)
  autoClutch: true,
  gearbox: 'assisted',    // 'assisted' (you shift; it saves you on the limiter / lugging) | 'manual' (E/Q) | 'auto'
  hud: 'game',            // 'game' (compact) | 'sim' (full dashboard) | 'min' | 'off'
  camera: 'chase',        // chase | helmet | trackside | orbit
  units: 'kmh',           // 'kmh' | 'mph'
  volume: 0.8,
  showControls: true,
  laps: 2,                // time-trial laps
  ghost: true,
  slowmo: true,
};

export const STUNT_SECONDS = 90;
export const CRASH_RESPAWN_S = 1.5;      // auto respawn after a crash (game-driven detection)
export const EXTERNAL_RESPAWN_S = 1.2;   // Respawner.crashDelay (ride.js detection, PLAN §4.4)
export const ROAM_RADIUS = 900;          // beyond this from the valley centre: "return to the trail", rolling respawn after 5 s
export const STUCK_RESPAWN_S = 3;        // stuck / upside down / lost for this long
export const COMBO_WINDOW_S = 4;
export const MAX_MULT = 8;
const FADE_S = 0.35;

// ───────────────────────────── storage ─────────────────────────────
export function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

export function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('thg.__t', '1'); localStorage.removeItem('thg.__t');
      return localStorage;
    }
  } catch (e) { /* private mode */ }
  return memoryStorage();
}

const readJSON = (st, k) => { try { const v = st.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
const writeJSON = (st, k, v) => { try { st.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

/**
 * Stored settings merged over the defaults. v1 → v2 (ride overhaul): Easy + assisted manual + game HUD
 * become the defaults; a deliberate Sim choice is kept.
 */
export function loadSettings(storage = defaultStorage()) {
  const raw = readJSON(storage, 'thg.ride.settings') || {};
  const s = { ...DEFAULT_SETTINGS, ...raw };
  if (!(raw.v >= 2)) {
    s.v = SETTINGS_VERSION;
    if (s.assist !== 'sim') s.assist = 'arcade';
    if (s.gearbox === 'manual' && s.assist !== 'sim') s.gearbox = 'assisted';
    s.hud = 'game';
  }
  if (!['game', 'sim', 'min', 'off'].includes(s.hud)) s.hud = 'game';
  return s;
}
export function saveSettings(settings, storage = defaultStorage()) { writeJSON(storage, 'thg.ride.settings', settings); }

export const bestKey = (mode, bikeId) => `thg.ride.best.v1.${mode}.${bikeId || 'bike'}`;
export const ghostKey = (bikeId, mode = 'trial') => `thg.ride.ghost.v1.${mode === 'trial' ? '' : `${mode}.`}${bikeId || 'bike'}`;
export function loadBest(storage, mode, bikeId) { return readJSON(storage, bestKey(mode, bikeId)); }

// ───────────────────────────── formatting ─────────────────────────────
export function fmtTime(t, { plus = false, dec = 2 } = {}) {
  if (t == null || !Number.isFinite(t)) return '--:--.--';
  const neg = t < 0; t = Math.abs(t);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  const sec = s.toFixed(dec).padStart(dec ? dec + 3 : 2, '0');
  const body = m > 0 ? `${m}:${sec}` : (plus ? sec.replace(/^0(?=\d)/, '') : `0:${sec}`);
  return (neg ? '−' : plus ? '+' : '') + body;
}

// ───────────────────────────── track adapter ─────────────────────────────
const wrap01 = (u) => ((u % 1) + 1) % 1;
/** forward distance from a to b in u (0..1) on a closed loop */
export const du = (a, b) => wrap01(b - a);

/**
 * Build a contract-shaped track from a closed CatmullRomCurve3 (fallback when the
 * world has no getTrack(), and for tests).
 * @param {THREE.CatmullRomCurve3} spline
 * @param {{width?:number, checkpoints?:number, startU?:number, heightAt?:(x:number,z:number)=>number, surfaceAt?:Function, nearestU?:Function, name?:string, jumps?:any[]}} [o]
 */
export function makeTrack(spline, o = {}) {
  const heightAt = o.heightAt || (() => 0);
  const width = o.width ?? 7;
  const length = spline.getLength();
  const N = Math.max(64, Math.ceil(length / 2));
  const pts = spline.getSpacedPoints(N); // arc-length spaced, pts[N] == pts[0]
  const lx = new Float32Array(N), lz = new Float32Array(N);
  for (let i = 0; i < N; i++) { lx[i] = pts[i].x; lz[i] = pts[i].z; }
  const nearestU = o.nearestU || ((pos) => {
    let best = Infinity, bi = 0;
    for (let i = 0; i < N; i++) { const d = (lx[i] - pos.x) ** 2 + (lz[i] - pos.z) ** 2; if (d < best) { best = d; bi = i; } }
    // refine on the two neighbouring segments
    let bu = bi / N, bd = best;
    for (const j of [bi - 1, bi]) {
      const a = ((j % N) + N) % N, b = (a + 1) % N;
      const dx = lx[b] - lx[a], dz = lz[b] - lz[a];
      const L2 = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((pos.x - lx[a]) * dx + (pos.z - lz[a]) * dz) / L2));
      const d = (lx[a] + dx * t - pos.x) ** 2 + (lz[a] + dz * t - pos.z) ** 2;
      if (d < bd) { bd = d; bu = (a + t) / N; }
    }
    return wrap01(bu);
  });
  const pointAt = (u) => { const p = spline.getPointAt(wrap01(u)); p.y = heightAt(p.x, p.z); return p; };
  const fwdAt = (u) => { const t = spline.getTangentAt(wrap01(u)); t.y = 0; return t.normalize(); };
  const startU = wrap01(o.startU ?? 0);
  const nCp = Math.max(2, o.checkpoints ?? 10);
  const checkpoints = [];
  for (let i = 0; i < nCp; i++) {
    const u = wrap01(startU + (i + 1) / nCp); // the last one lands on the start/finish line
    checkpoints.push({ index: i, u, position: pointAt(u), forward: fwdAt(u), width });
  }
  const f0 = fwdAt(startU);
  return {
    name: o.name || 'Valley loop',
    spline,
    length,
    widthAt: () => width,
    checkpoints,
    start: { position: pointAt(startU), heading: Math.atan2(-f0.z, f0.x), u: startU },
    nearestU,
    surfaceAt: o.surfaceAt || (() => 'dirt'),
    jumps: o.jumps || [],
  };
}

/** Fallback track from the legacy World.trail (a Path with sample()/nearest()). */
function trackFromLegacyWorld(world) {
  const tr = world.trail;
  const L = tr.length;
  const n = Math.max(48, Math.round(L / 8));
  const pts = [];
  for (let i = 0; i < n; i++) { const q = tr.sample((i / n) * L); pts.push(new THREE.Vector3(q.x, 0, q.z)); }
  const spline = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
  const heightAt = (x, z) => (world.heightAt ? world.heightAt(x, z) : world.height(x, z));
  const startS = world.spawn ? world.spawn(6).s ?? 6 : 6;
  const q = {};
  return makeTrack(spline, {
    name: 'Valley loop',
    heightAt,
    width: 6,
    checkpoints: 12,
    startU: startS / L,
    surfaceAt: world.surface ? (x, z) => world.surface(x, z) : undefined,
    nearestU: (pos) => {
      const r = tr.nearest(pos.x, pos.z, q) || tr.nearestGlobal(pos.x, pos.z);
      return wrap01(r.s / L); // Path s is arc length on (almost) the same centre line
    },
  });
}

/**
 * The game's view of the track: world.getTrack() (contract) if present, otherwise a
 * fallback built from the legacy trail. Adds helpers without mutating the source.
 */
export function resolveTrack(world) {
  let src = null;
  try { src = world?.getTrack?.() || null; } catch (e) { src = null; }
  if (!src || !src.spline) src = world?.trail ? trackFromLegacyWorld(world) : null;
  if (!src) throw new Error('resolveTrack: world has neither getTrack() nor trail');
  return augmentTrack(src, world);
}

/**
 * Wrap a contract track with the helpers the game needs. Returns a separate object
 * (the source is never mutated or shadowed); `t.src` is the original track.
 */
export function augmentTrack(src, world = null) {
  const heightAt = (x, z) => {
    if (world?.heightAt) return world.heightAt(x, z);
    if (world?.height) return world.height(x, z);
    return src.heightAt ? src.heightAt(x, z) : 0;
  };
  const t = {
    src,
    name: src.name || 'Trail',
    spline: src.spline,
    checkpoints: src.checkpoints || [],
    jumps: src.jumps || [],
    freeRide: src.freeRide || null,
    heightAt,
    length: src.length || src.spline.getLength(),
    widthAt: (u) => (src.widthAt ? src.widthAt(u) : 7),
    surfaceAt: (x, z) => (src.surfaceAt ? src.surfaceAt(x, z) : 'dirt'),
    world, // respawnPose / trackFrame / queryProps when the world has them (PLAN §4.2)
  };
  t.pointAt = (u) => { const p = src.spline.getPointAt(wrap01(u)); p.y = heightAt(p.x, p.z); return p; };
  t.forwardAt = (u) => { const v = src.spline.getTangentAt(wrap01(u)); v.y = 0; return v.normalize(); };
  t.headingAt = (u) => { const f = t.forwardAt(u); return Math.atan2(-f.z, f.x); };
  t.uOf = (pos) => wrap01(src.nearestU(pos));
  if (typeof src.autopilotTarget === 'function') t.autopilotTarget = (pos, o) => src.autopilotTarget(pos, o);
  const sw = src.start || {};
  const startPos = sw.position ? sw.position.clone() : t.pointAt(0);
  t.startU = sw.u ?? t.uOf(startPos);
  t.startPose = { position: startPos, heading: sw.heading ?? t.headingAt(t.startU) };
  // ordered gate list for a lap: checkpoints sorted by distance from the start; the
  // last gate is the start/finish line (a checkpoint just ahead of the start, or the start itself)
  const cps = t.checkpoints.map((c) => ({ ...c, u: c.u ?? t.uOf(c.position) }));
  const ahead = (c) => du(t.startU, c.u);
  const lineTol = 25 / t.length;
  const line = cps.filter((c) => ahead(c) <= lineTol).sort((x, y) => ahead(x) - ahead(y))[0];
  const gates = cps.filter((c) => c !== line && ahead(c) > lineTol && ahead(c) < 1 - 0.004).sort((x, y) => ahead(x) - ahead(y))
    .map((c) => mkGate(c.position, c.forward || t.forwardAt(c.u), c.width ?? t.widthAt(c.u), c.u, false, c.name));
  if (line) gates.push(mkGate(line.position, line.forward || t.forwardAt(line.u), line.width ?? t.widthAt(line.u), line.u, true, line.name));
  else gates.push(mkGate(startPos, t.forwardAt(t.startU), t.widthAt(t.startU), t.startU, true, 'Start / Finish'));
  t.lapGates = gates;
  t.climbInfo = () => (t._climb ||= (src.hillClimb?.path ? climbFromPath(t, src.hillClimb) : findClimb(t, src.climb)));
  // free-ride park (jump park next to the start), if the world has one
  const fr = src.freeRide;
  t.park = fr?.spawn?.position ? { spawn: { position: fr.spawn.position.clone(), heading: fr.spawn.heading ?? 0 }, bounds: fr.bounds || null, name: fr.name || 'Park', center: fr.center ? fr.center.clone() : null } : null;
  t.parkLoop = () => (t._parkLoop ||= parkLoop(t));
  // the motocross course is a track of its own (gates, laps, respawns on its centre line)
  t.mx = src.mx?.spline ? augmentTrack(src.mx, world) : null;
  t.course = (mode) => (mode === 'mx' && t.mx) || t;
  t.inPark = (pos) => { const B = t.park?.bounds; return !!B && pos.x >= B.x0 && pos.x <= B.x1 && pos.z >= B.z0 && pos.z <= B.z1; };
  return t;
}

/**
 * Demo line through the jump park (autopilot in stunts and motocross): the motocross lap as a closed polyline
 * of { x, z, v (target speed m/s from the bend ahead) } in world coordinates, or null.
 */
export function parkLoop(t) {
  const path = t.src.mx?.path;
  if (!path) return null;
  const pts = [], n = Math.round(path.length / 5), smp = {};
  for (let i = 0; i < n; i++) {
    const s = (i * path.length) / n;
    let k = 0;
    for (let a = 0; a <= 16; a += 2) k = Math.max(k, Math.abs(path.at(path.kappa, s + a)));
    path.sample(s, smp);
    pts.push({ x: smp.x, z: smp.z, v: Math.min(13, Math.sqrt((0.55 * 9.81) / Math.max(k, 1e-3))) });
  }
  return pts;
}

function mkGate(position, forward, width, u, finish = false, name = '') {
  const f = forward.clone(); f.y = 0; f.normalize();
  return { position: position.clone(), forward: f, width: width || 7, u, finish, name };
}

/**
 * Hill climb on a dedicated side path (track.hillClimb = { path:{sample(s)→{x,z,heading}, length},
 * start:{position, heading}, top:Vector3, rise? }): gates every quarter, summit = finish.
 */
export function climbFromPath(t, hc) {
  const P = hc.path, L = hc.length ?? P.length;
  const s0 = 4, s1 = Math.max(s0 + 10, L - 2);
  const at = (s) => { const q = P.sample(s, {}); const h = q.heading ?? 0; return { pos: new THREE.Vector3(q.x, t.heightAt(q.x, q.z), q.z), fwd: new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), heading: h }; };
  const gates = [];
  const nG = 4;
  for (let i = 1; i <= nG; i++) {
    const g = at(s0 + ((s1 - s0) * i) / nG);
    gates.push(mkGate(g.pos, g.fwd, 12, null, i === nG, i === nG ? 'Summit' : `Climb ${i}`));
  }
  const st = hc.start?.position ? { position: hc.start.position.clone(), heading: hc.start.heading } : (() => { const g = at(s0); return { position: g.pos, heading: g.heading }; })();
  st.position.y = t.heightAt(st.position.x, st.position.z);
  const top = hc.top ? hc.top.clone() : at(s1).pos;
  const points = [];
  for (let s = 0; s <= L; s += 5) { const q = P.sample(s, {}); points.push(q.x, q.z); }
  return { name: hc.name || 'Hill Climb', side: true, length: s1 - s0, rise: hc.rise ?? top.y - st.position.y, gates, start: st, top, points };
}

/**
 * Hill-climb section on the loop: the track's own `climb` description if it has one
 * ({startU, endU} or {start:{u}, end:{u}}), otherwise the stretch of the loop
 * (250–650 m) with the biggest rise.
 */
export function findClimb(t, given) {
  let startU = given?.startU ?? given?.start?.u, endU = given?.endU ?? given?.end?.u;
  if (startU == null || endU == null) {
    const L = t.length, step = 10, n = Math.floor(L / step);
    const h = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = t.pointAt(i / n); h[i] = p.y; }
    let best = -Infinity, bi = 0, bj = 1;
    for (let i = 0; i < n; i++) {
      for (let len = Math.round(250 / step); len <= Math.round(650 / step); len++) {
        const j = (i + len) % n;
        const rise = h[j] - h[i];
        const score = rise - len * step * 0.004;
        if (score > best) { best = score; bi = i; bj = j; }
      }
    }
    startU = bi / n; endU = bj / n;
  }
  const len = du(startU, endU);
  const nG = 4;
  const gates = [];
  for (let i = 1; i <= nG; i++) {
    const u = wrap01(startU + (len * i) / nG);
    gates.push(mkGate(t.pointAt(u), t.forwardAt(u), 8, u, i === nG, i === nG ? 'Summit' : `Climb ${i}`));
  }
  const p0 = t.pointAt(startU), p1 = t.pointAt(endU);
  const points = [];
  for (let i = 0; i <= 40; i++) { const p = t.pointAt(startU + (len * i) / 40); points.push(p.x, p.z); }
  return { name: given?.name || 'Hill Climb', side: false, startU, endU, length: len * t.length, rise: p1.y - p0.y, gates, start: { position: p0, heading: t.headingAt(startU) }, top: p1, points };
}

// ───────────────────────────── medals ─────────────────────────────
const RIDER_KG = 75;
/** Power, mass with the rider and the share of a big bike's lap speed this bike can hold (1 = 45 hp and more). */
export function bikePace(specs) {
  const hp = specs?.engine?.power_hp || 45;
  const kg = (specs?.chassis?.wet_weight_kg || (specs?.chassis?.dry_weight_kg ? specs.chassis.dry_weight_kg + 12 : 160)) + RIDER_KG;
  const w = hp / kg;
  // fitted to laps ridden by the scripted players of tools/ride-sim.mjs: 45 to 105 hp within 5 %, 15 hp 0.86, Tomos 0.55 to 0.64
  return { hp, kg, w, lap: 1.058 / (1 + 0.0145 / w) };
}

/** Medal targets for this bike: times (lower is better) or stunt scores (higher is better). */
export function medalTargets(mode, { specs, track } = {}) {
  const b = bikePace(specs);
  if (mode === 'trial' || mode === 'mx') {
    const gold = mode === 'mx' ? (track?.length || 890) / (14.4 * b.lap) : (track?.length || 2400) / (18.2 * b.lap);
    // motocross bronze: about the lap of the sloppy scripted novice of tools/ride-sim.mjs (--course mx)
    return { kind: 'time', gold, silver: gold * 1.13, bronze: gold * (mode === 'mx' ? 1.42 : 1.33) };
  }
  if (mode === 'climb') {
    // run-up and gear changes, plus the time the engine needs to lift bike and rider to the summit
    const c = track?.climbInfo?.();
    const gold = 0.92 * ((c?.length || 210) / 26 + ((c?.rise || 39) * 9.81 * b.kg) / (0.6 * b.hp * 745.7));
    return { kind: 'time', gold, silver: gold * 1.15, bronze: gold * 1.4 };
  }
  if (mode === 'stunt') { const f = Math.min(1.15, (b.w / 0.2) ** 0.35); return { kind: 'score', gold: Math.round(9000 * f), silver: Math.round(6000 * f), bronze: Math.round(3000 * f) }; }
  return null;
}

export function medalFor(value, targets) {
  if (!targets || value == null) return null;
  const better = targets.kind === 'score' ? (a, b) => a >= b : (a, b) => a <= b;
  for (const m of ['gold', 'silver', 'bronze']) if (better(value, targets[m])) return m;
  return null;
}

// ───────────────────────────── trick detector ─────────────────────────────
/**
 * Watches the physics snapshot and reports finished tricks:
 *   { kind:'wheelie'|'stoppie'|'air'|'slide'|'clean', points, label, … }
 */
export class TrickDetector {
  constructor() { this.reset(); }

  reset() {
    this.wh = { on: false, dist: 0, t: 0, off: 0 };
    this.st = { on: false, dist: 0, t: 0, off: 0 };
    this.sl = { on: false, t: 0, off: 0 };
    this.air = { on: false, t: 0, start: null, maxH: 0, whip: 0 };
    this.pendingLanding = null;
    this.inTrick = false;
  }

  /** @returns {object[]} finished tricks */
  update(dt, s) {
    const out = [];
    const on = s.onGround || { front: !s.airborne, rear: !s.airborne };
    const speed = s.speed || 0;
    if (s.crashed) {
      // whatever was in progress is lost
      this.wh.on = this.st.on = this.sl.on = this.air.on = false;
      this.wh.dist = this.st.dist = this.sl.t = this.air.t = 0;
      this.pendingLanding = null;
      this.inTrick = false;
      return out;
    }
    const wa = s.wheelieAngle || 0;
    // wheelie: rear down, front up
    const W = on.rear && !on.front && wa > 0.1 && speed > 1.5;
    this._seg(this.wh, W, dt, speed, 0.18, (d) => {
      if (d.dist >= 3) out.push({ kind: 'wheelie', dist: d.dist, time: d.t, points: Math.round(d.dist * 8), label: say('WHEELIE {n} m', { n: num(d.dist, 0) }) });
    });
    // stoppie: front down, rear up, on the front brake (a nose-first landing is not a stoppie)
    const S = on.front && !on.rear && wa < -0.06 && speed > 1 && (s.frontBrake ?? 1) > 0.2 && !this.pendingLanding;
    this._seg(this.st, S, dt, speed, 0.12, (d) => {
      if (d.dist >= 1) out.push({ kind: 'stoppie', dist: d.dist, time: d.t, points: Math.round(d.dist * 40), label: say('STOPPIE {n} m', { n: num(d.dist, 1) }) });
    });
    // power slide (rear stepping out on the gas)
    const drift = Math.abs(s.drift || 0);
    const SL = on.front && on.rear && drift > 0.18 && speed > 5;
    this._seg(this.sl, SL, dt, speed, 0.2, (d) => {
      if (d.t >= 0.8) out.push({ kind: 'slide', time: d.t, points: Math.round(d.t * 60), label: say('POWERSLIDE {n} s', { n: num(d.t, 1) }) });
    });
    // airtime
    const airborne = s.airborne ?? !(on.front || on.rear);
    if (airborne) {
      if (!this.air.on) { this.air.on = true; this.air.t = 0; this.air.whip = 0; this.air.start = s.pos ? { x: s.pos.x, z: s.pos.z } : null; }
      this.air.t += dt;
      this.air.whip = Math.max(this.air.whip, Math.abs(s.whip || 0));
    } else if (this.air.on) {
      this.air.on = false;
      const t = this.air.t;
      const dist = s.jumpDist ?? (this.air.start && s.pos ? Math.hypot(s.pos.x - this.air.start.x, s.pos.z - this.air.start.z) : 0);
      if (t >= 0.4) { // rollers / whoops give a lot of tiny hops: not a trick
        // confirm after a short delay: crashing on landing scores nothing
        // Compare with the landing slope, so a downhill touchdown can be clean.
        // Capture at first contact, before the suspension brings the bike level.
        const angle = (s.pitch ?? 0) - (s.groundPitch ?? 0);
        this.pendingLanding = { t, dist, wait: 0.5, angle, lean: Math.abs(s.lean || 0), whip: this.air.whip };
      }
    }
    if (this.pendingLanding) {
      const L = this.pendingLanding;
      L.wait -= dt;
      L.lean = Math.max(L.lean, Math.abs(s.lean || 0));
      if (L.wait <= 0) {
        this.pendingLanding = null;
        const big = L.t >= 1.0;
        let label = `${big ? say('BIG AIR') : say('AIR')} ${num(L.t, 1)} s`;
        let points = Math.round(100 * Math.pow(L.t, 1.6) + L.dist * 4);
        const bigJump = L.dist >= 18;
        if (bigJump) { label += ` · ${L.dist.toFixed(0)} m`; points += Math.round((L.dist - 15) * 10); }
        const level = Math.abs(L.angle) <= Math.PI / 10;
        if (!level && L.t >= 0.5) label += L.angle > 0 ? ` · ${say('NOSE HIGH')}` : ` · ${say('NOSE LOW')}`;
        // thrown sideways and brought back: worth most of a big jump
        const whip = L.whip > 0.26;
        if (whip) { label += ` · ${say('WHIP')} ${Math.round((L.whip * 180) / Math.PI)}°`; points += Math.round(L.whip * 400); }
        out.push({ kind: 'air', time: L.t, dist: L.dist, points, whip: L.whip, big: big || bigJump, label });
        if (L.t >= 0.5 && level && L.lean < 0.35 && on.front && on.rear && !airborne)
          out.push({ kind: 'clean', points: 50, label: say('CLEAN LANDING') });
      }
    }
    this.inTrick = this.wh.on || this.st.on || this.sl.on || this.air.on || !!this.pendingLanding;
    return out;
  }

  _seg(seg, cond, dt, speed, grace, done) {
    if (cond) {
      if (!seg.on) { seg.on = true; seg.dist = 0; seg.t = 0; }
      seg.off = 0;
      seg.dist += speed * dt; seg.t += dt;
    } else if (seg.on) {
      seg.off += dt;
      if (seg.off > grace) { seg.on = false; done(seg); seg.dist = 0; seg.t = 0; }
    }
  }
}

// ───────────────────────────── the game ─────────────────────────────
const _v = new THREE.Vector3();

export class Game {
  /**
   * @param {{track:any, bikeId?:string, specs?:object, storage?:any,
   *          onRespawn?:(pose:{position:THREE.Vector3, heading:number, speed:number}, reason:string)=>void,
   *          bounds?:number}} o
   */
  constructor({ track, bikeId = 'bike', specs = null, storage = null, onRespawn = null, bounds = 1500 } = {}) {
    this.valley = track;        // the whole valley; `track` is the course of the current mode (the loop or the motocross lap)
    this.track = track;
    this.bikeId = bikeId;
    this.specs = specs;
    this.storage = storage || defaultStorage();
    this.onRespawn = onRespawn;
    this.bounds = bounds;
    this.settings = loadSettings(this.storage);
    this.goals = new GoalBook({ bikeId, specs, storage: this.storage });
    this.usePark = true;        // the stunt challenge starts in the jump park when the track has one
    // crash / stuck / flipped / off-map detection lives in ride.js's Respawner (PLAN §4.4); the game keeps the
    // crash bookkeeping (combo lost, counts, fade) and decides WHERE a respawn goes (respawnPose)
    this.externalRespawn = true;
    this.respawnDelay = EXTERNAL_RESPAWN_S;
    this.events = [];
    this.tricks = new TrickDetector();
    this.mode = null;
    this.phase = 'idle'; // idle | countdown | running | finished
    this._resetRun();
  }

  _resetRun() {
    this.time = 0;            // running time since GO
    this.countdown = 0;
    this._cdLast = 0;
    this.lap = 0; this.lapStart = 0; this.laps = [];
    this.lapCrashes = 0; this.lapBrakes = 0;
    this.gateIdx = 0; this.splits = []; this.lastGate = null;
    this.splitDelta = null; this.splitShowT = 0;
    this.score = 0; this.mult = 1; this.comboN = 0; this.comboKinds = new Set(); this.comboT = 0; this.trickCount = 0;
    this.crashT = 0; this.crashes = 0; this.respawns = 0;
    this.stuckT = 0; this.flipT = 0; this.lostT = 0; this.wrongT = 0; this.wrongWay = false; this.roamT = 0;
    this.fade = 0; this._fadeDir = 0;
    this.prevPos = null;
    this.result = null;
    this.climbMaxY = -Infinity;
    this.tricks.reset();
    this._wasCrashed = false;
  }

  _goals(reached) { for (const g of reached) this.emit('goal', { id: g.id, name: g.name, count: this.goals.count, total: this.goals.total }); }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  get modeInfo() { return GAME_MODES[this.mode] || GAME_MODES.free; }
  get gates() { return this.mode === 'climb' ? this.track.climbInfo().gates : this.track.lapGates; }
  get lapsTotal() { return isLapMode(this.mode) ? Math.max(1, this.settings.laps | 0) : 1; }

  best(mode = this.mode) { return loadBest(this.storage, mode, this.bikeId); }
  targets(mode = this.mode) { return medalTargets(mode, { specs: this.specs, track: this.valley.course?.(mode) || this.valley }); }

  /** Start (or restart) a mode: places the bike and runs the countdown. */
  start(mode = 'free') {
    if (!GAME_MODES[mode] || (mode === 'mx' && !this.valley.mx)) mode = 'free';
    this.mode = mode;
    this.track = this.valley.course?.(mode) || this.valley;
    this._resetRun();
    this.bestRec = this.best(mode);
    this._bestAtStart = mode === 'stunt' ? this.bestRec?.score ?? null : this.bestRec?.time ?? null;
    this.runNewBest = false;
    this.respawn(this.startPose(), 'start');
    if (mode === 'free') { this.phase = 'running'; this.emit('modeStart', { mode }); }
    else { this.phase = 'countdown'; this.countdown = 3; this._cdLast = 4; this.emit('modeStart', { mode }); }
    this.fade = 1; this._fadeDir = -1; // fade in
  }

  startPose(mode = this.mode) {
    if (mode === 'climb') { const c = this.track.climbInfo(); return { position: c.start.position.clone(), heading: c.start.heading }; }
    // free ride starts on the start line like everything else (the park is right next to it)
    if (mode === 'stunt' && this.track.park && this.usePark) return { position: this.track.park.spawn.position.clone(), heading: this.track.park.spawn.heading };
    return { position: this.track.startPose.position.clone(), heading: this.track.startPose.heading };
  }

  /** True while the bike must be held on the line (countdown). */
  get holding() { return this.phase === 'countdown'; }
  /** Timed run in progress */
  get timing() { return this.phase === 'running' && this.mode !== 'free'; }

  /**
   * Where a respawn puts the rider (mode-aware, PLAN §4.4 / GAME-DESIGN §9.2):
   *  · on the trail: the centre line a few metres BEHIND, facing the direction of travel, clear of props
   *    (world.respawnPose) — also in a time trial (never past the next gate: you can't skip one)
   *  · hill climb: the last gate · jump park: right there (crash) or the park spawn
   *  · exploring off the trail: picked up where it fell (3 m back), else the nearest trail point
   */
  respawnPose(pos, reason = 'manual', yaw = null) {
    const T = this.track, W = T.world;
    const timed = this.phase !== 'idle' && (isLapMode(this.mode) || this.mode === 'climb');
    if (timed && this.mode === 'climb') {
      if (this.lastGate) return { position: this.lastGate.position.clone(), heading: Math.atan2(-this.lastGate.forward.z, this.lastGate.forward.x) };
      return this.startPose();
    }
    if (!pos) return timed && this.lastGate ? { position: this.lastGate.position.clone(), heading: Math.atan2(-this.lastGate.forward.z, this.lastGate.forward.x) } : this.startPose();
    // "where it fell", backed up a few metres (so a tree you hit is not still in the way)
    const here = () => ({ position: yaw == null ? pos.clone() : pos.clone().add(new THREE.Vector3(-Math.cos(yaw) * 3, 0, Math.sin(yaw) * 3)), heading: yaw ?? 0 });
    // in the jump park: crash → back up right there; stuck / lost → park spawn
    if (!timed && T.inPark?.(pos)) {
      if ((reason === 'crash' || reason === 'flipped') && yaw != null) return here();
      return { position: T.park.spawn.position.clone(), heading: T.park.spawn.heading };
    }
    const u = T.uOf(pos);
    if (timed && this.mode === 'mx') return this._mxRespawn(u);
    const onTrack = T.pointAt(u).setY(pos.y).distanceTo(pos) < 30;
    // exploring off the trail: pick the bike up where it fell
    if (!timed && !onTrack && (reason === 'crash' || reason === 'flipped') && yaw != null) return here();
    if (typeof W?.respawnPose === 'function') {
      // timed: always the loop direction; free ride: the way you were riding
      const r = W.respawnPose(pos.x, pos.z, { heading: timed ? null : yaw, back: 5, minClear: 1.5 });
      if (r && Number.isFinite(r.x)) {
        const pose = { position: new THREE.Vector3(r.x, r.y, r.z), heading: r.heading };
        return timed && r.path !== 'hill' ? this._beforeNextGate(pose) : pose;
      }
    }
    const back = 4 / this.track.length; // a few metres behind where you went off
    const uu = wrap01(u - back);
    const pose = { position: this.track.pointAt(uu), heading: this.track.headingAt(uu) };
    return timed ? this._beforeNextGate(pose) : pose;
  }

  /** Motocross: on the centre line behind, never on the face of a jump (the run-up is needed to clear it). */
  _mxRespawn(u) {
    const T = this.track, L = T.length;
    let s = u * L - 5;
    const flat = (x) => { const h = T.pointAt(x / L).y; return [-3, 1.5, 3, 5].every((d) => Math.abs(h - T.pointAt((x + d) / L).y) < 0.25); };
    for (let k = 0; k < 24 && !flat(s); k++) s -= 2;
    return this._beforeNextGate({ position: T.pointAt(s / L), heading: T.headingAt(s / L) });
  }

  /** Timed run: a respawn never lands past the next gate (it would skip it). */
  _beforeNextGate(pose) {
    const T = this.track, g = this.gates[this.gateIdx];
    if (!g) return pose;
    const from = this.lastGate ? this.lastGate.u : T.startU;
    const uu = T.uOf(pose.position);
    const ahead = du(from, uu);
    if (ahead > 0.5) return pose; // just behind the last gate: nothing skipped
    if (ahead > du(from, g.u) - 4 / T.length) {
      const ub = wrap01(g.u - 6 / T.length);
      return { position: T.pointAt(ub), heading: T.headingAt(ub) };
    }
    return pose;
  }

  respawn(pose, reason = 'manual') {
    const p = { position: pose.position.clone(), heading: pose.heading, speed: pose.speed || 0 };
    p.position.y = this.track.heightAt(p.position.x, p.position.z);
    this.prevPos = p.position.clone();
    this.crashT = 0; this.stuckT = 0; this.flipT = 0; this.lostT = 0; this.wrongT = 0; this.wrongWay = false;
    this._wasCrashed = false;
    this.tricks.reset();
    if (reason !== 'start') { this.respawns++; this.lapCrashes++; this.fade = Math.max(this.fade, 1); this._fadeDir = -1; }
    this.lastRespawn = { ...p, reason };
    this.onRespawn?.(p, reason);
    this.emit('respawn', { reason });
    return p;
  }

  /** Player pressed R. */
  requestRespawn(pos, yaw = null) { this.respawn(this.respawnPose(pos, 'manual', yaw), 'manual'); }

  /** Give up the current run and go back to free ride. */
  stop() { this.phase = 'idle'; }

  update(dt, s) {
    if (!this.mode) return;
    // fade
    if (this._fadeDir < 0) { this.fade = Math.max(0, this.fade - dt / FADE_S); if (!this.fade) this._fadeDir = 0; }
    else if (this._fadeDir > 0) this.fade = Math.min(1, this.fade + dt / FADE_S);
    if (this.splitShowT > 0) this.splitShowT -= dt;

    if (this.phase === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      if (n < this._cdLast && n > 0) { this._cdLast = n; this.emit('countdown', { n }); }
      if (this.countdown <= 0) {
        this.phase = 'running'; this.time = 0; this.lapStart = 0; this.lap = 1;
        this.emit('go');
        this.emit('lapStart', { lap: 1 });
      }
      this.prevPos = s.pos.clone();
      return;
    }
    if (this.phase === 'running') {
      this.time += dt;
      if (s.frontBrake > 0.1 || s.rearBrake > 0.1) this.lapBrakes += dt;
      this._goals(this.goals.ride(dt, s));
    }

    this._watchRespawn(dt, s);
    if (this.phase === 'running' && !s.crashed) {
      this._gates(s);
      this._wrongWay(dt, s);
    }
    this._stunts(dt, s);
    if (this.mode === 'climb' && this.phase === 'running') this.climbMaxY = Math.max(this.climbMaxY, s.pos.y);
    if (this.mode === 'stunt' && this.phase === 'running' && this.time >= STUNT_SECONDS) this._finish();
    if (!this.prevPos) this.prevPos = s.pos.clone(); else this.prevPos.copy(s.pos);
  }

  // ── crash / stuck / lost → respawn ──
  _watchRespawn(dt, s) {
    const ext = this.externalRespawn === true;
    if (s.crashed) {
      if (!this._wasCrashed) {
        this._wasCrashed = true; this.crashes++; this.lapCrashes++;
        if (this.comboN > 0 || this.mult > 1) this.emit('popup', { text: say('COMBO LOST'), kind: 'bad' });
        this.mult = 1; this.comboN = 0; this.comboT = 0;
        this.emit('crash', { reason: s.crashReason || '' });
      }
      this.crashT += dt;
      const delay = ext ? this.respawnDelay : CRASH_RESPAWN_S;
      if (this.crashT > delay - FADE_S && this._fadeDir === 0) this._fadeDir = 1;
      if (!ext && this.crashT >= CRASH_RESPAWN_S) this.respawn(this.respawnPose(s.pos, 'crash', s.yaw), 'crash');
      return;
    }
    this._wasCrashed = false;
    // a fade started for a crash the rider recovered from (Easy bobble): clear it
    if (this._fadeDir > 0 && this.crashT > 0) { this._fadeDir = -1; }
    this.crashT = 0;
    // roaming far from the valley: a nudge, then a rolling respawn to the nearest trail point
    if (this.phase === 'running' && Number.isFinite(s.pos.x)) {
      const far = Math.hypot(s.pos.x, s.pos.z) > ROAM_RADIUS;
      if (far) {
        if (this.roamT === 0) this.emit('popup', { text: say('RETURN TO THE TRAIL'), kind: 'bad' });
        this.roamT += dt;
        if (this.roamT > 5) { this.roamT = 0; this.respawn(this.respawnPose(s.pos, 'lost', s.yaw), 'lost'); return; }
      } else this.roamT = 0;
    }
    if (ext) return; // stuck / flipped / off-map: ride.js's Respawner
    // off the map / fell through the ground
    const gy = this.track.heightAt(s.pos.x, s.pos.z);
    if (Math.abs(s.pos.x) > this.bounds || Math.abs(s.pos.z) > this.bounds || !Number.isFinite(s.pos.y) || s.pos.y < gy - 6) {
      this.respawn(this.respawnPose(null, 'offmap'), 'offmap');
      return;
    }
    // upside down / looped over without the crash flag
    const rel = (s.pitch || 0) - (s.groundPitch || 0);
    if (Math.abs(s.lean || 0) > 1.2 || Math.abs(rel) > 1.35) this.flipT += dt; else this.flipT = 0;
    // stuck: trying to ride but not moving
    if (this.phase === 'running' && (s.throttle || 0) > 0.35 && !s.braking && (s.speed || 0) < 0.4 && s.engineRunning !== false && (s.gear ?? 1) !== 0) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    if (this.flipT > STUCK_RESPAWN_S) this.respawn(this.respawnPose(s.pos, 'flipped', s.yaw), 'flipped');
    else if (this.stuckT > STUCK_RESPAWN_S) this.respawn(this.respawnPose(s.pos, 'stuck'), 'stuck');
  }

  // ── checkpoints / laps ──
  _gates(s) {
    if (!isLapMode(this.mode) && this.mode !== 'climb') return;
    const gates = this.gates;
    const g = gates[this.gateIdx];
    if (!g || !this.prevPos) return;
    if (!crossed(this.prevPos, s.pos, g)) return;
    const lapT = this.time - this.lapStart;
    this.splits.push(lapT);
    this.lastGate = g;
    const bestSplits = this.bestRec?.splits;
    const ref = bestSplits && bestSplits.length === gates.length ? bestSplits[this.gateIdx] : null;
    this.splitDelta = ref != null ? lapT - ref : null;
    this.splitShowT = 3;
    const last = this.gateIdx === gates.length - 1;
    if (!last) {
      this.gateIdx++;
      this.emit('checkpoint', { index: this.gateIdx - 1, total: gates.length, split: lapT, delta: this.splitDelta });
      return;
    }
    // finish line
    if (this.mode === 'climb') { this._finish(lapT); return; }
    const lapTime = lapT;
    const prevBest = this.bestRec?.time ?? null;
    const isBest = prevBest == null || lapTime < prevBest - 1e-6;
    this.laps.push({ lap: this.lap, time: lapTime, splits: this.splits.slice() });
    if (isBest) {
      this.runNewBest = true;
      this.bestRec = { time: lapTime, splits: this.splits.slice(), date: Date.now(), bike: this.bikeId };
      writeJSON(this.storage, bestKey(this.mode, this.bikeId), this.bestRec);
    }
    this.emit('lap', { lap: this.lap, time: lapTime, best: this.bestRec.time, newBest: isBest, delta: prevBest != null ? lapTime - prevBest : null });
    this._goals(this.goals.lap({ mode: this.mode, time: lapTime, crashes: this.lapCrashes, brakes: this.lapBrakes > 0.15 }));
    this.lapCrashes = 0; this.lapBrakes = 0;
    this.splits = []; this.gateIdx = 0;
    this.lapStart = this.time;
    if (this.lap >= this.lapsTotal) { this._finish(); return; }
    this.lap++;
    this.emit('lapStart', { lap: this.lap });
  }

  _wrongWay(dt, s) {
    if (this.mode === 'stunt' || (this.mode === 'climb' && this.track.climbInfo().side) || !s.vel || (s.speed || 0) < 3) { this.wrongT = 0; this.wrongWay = false; return; }
    const u = this.track.uOf(s.pos);
    const f = this.track.forwardAt(u);
    const along = (s.vel.x * f.x + s.vel.z * f.z) / Math.max(0.1, s.speed);
    this.wrongT = along < -0.5 ? this.wrongT + dt : 0;
    const was = this.wrongWay;
    this.wrongWay = this.mode !== 'free' && this.wrongT > 1.5;
    if (this.wrongWay && !was) this.emit('wrongWay');
  }

  // ── stunts / combo ──
  _stunts(dt, s) {
    const tricks = this.tricks.update(dt, s);
    if (!this.tricks.inTrick && this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) {
        if (this.comboN >= 2) this.emit('popup', { text: say('COMBO x{n} BANKED', { n: this.mult }), kind: 'combo' });
        this.comboN = 0; this.mult = 1;
      }
    }
    for (const tr of tricks) {
      // clean landing extends the combo but is not a combo step on its own
      if (tr.kind !== 'clean') {
        if (!this.comboN) this.comboKinds.clear();
        this.comboN++; this.comboKinds.add(tr.kind);
        this.mult = Math.min(MAX_MULT, Math.max(1, this.comboN));
      }
      this.comboT = COMBO_WINDOW_S;
      this._goals(this.goals.trick(tr, this.comboKinds.size));
      const pts = tr.points * this.mult;
      if (this.mode === 'stunt' && this.phase === 'running') this.score += pts;
      this.trickCount++;
      const showPts = this.mode === 'stunt';
      // in timed runs only the big moments pop up
      if (isLapMode(this.mode) || this.mode === 'climb') { if (!tr.big) continue; }
      this.emit('trick', { ...tr, mult: this.mult, total: pts, text: tr.label, sub: showPts ? `+${pts}` : '' });
      if (tr.kind !== 'clean' && this.mult >= 2) this.emit('popup', { text: say('x{n} COMBO', { n: this.mult }), kind: 'combo' });
      if (tr.kind === 'air' && tr.big) this.emit('bigAir', { time: tr.time, dist: tr.dist });
    }
  }

  _finish(climbTime) {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    const mode = this.mode;
    const targets = this.targets(mode);
    let value, prevBest = null, newBest = false;
    const rec = loadBest(this.storage, mode, this.bikeId);
    if (isLapMode(mode)) {
      value = this.laps.length ? Math.min(...this.laps.map((l) => l.time)) : null;
      prevBest = this._bestAtStart ?? null;
      newBest = !!this.runNewBest;
    } else if (mode === 'climb') {
      value = climbTime ?? this.time;
      prevBest = rec?.time ?? null;
      newBest = prevBest == null || value < prevBest;
      if (newBest) writeJSON(this.storage, bestKey('climb', this.bikeId), { time: value, splits: this.splits.slice(), date: Date.now() });
    } else if (mode === 'stunt') {
      value = this.score;
      prevBest = rec?.score ?? null;
      newBest = value > 0 && (prevBest == null || value > prevBest);
      if (newBest) writeJSON(this.storage, bestKey('stunt', this.bikeId), { score: value, date: Date.now() });
    }
    let best;
    if (mode === 'stunt') best = Math.max(value, prevBest ?? 0);
    else if (isLapMode(mode)) best = this.bestRec?.time ?? value;
    else best = prevBest != null ? Math.min(value, prevBest) : value;
    const medal = medalFor(value, targets);
    // remember the best medal ever per bike & mode
    const mk = medalKey(mode, this.bikeId);
    const rank = { gold: 3, silver: 2, bronze: 1 };
    const prevMedal = readJSON(this.storage, mk);
    if (medal && (!prevMedal || rank[medal] > rank[prevMedal])) writeJSON(this.storage, mk, medal);
    this.result = {
      mode, value, kind: mode === 'stunt' ? 'score' : 'time', best, newBest, medal, targets,
      laps: this.laps.slice(), total: this.time, crashes: this.crashes, respawns: this.respawns, tricks: this.trickCount,
    };
    this.emit('finish', { result: this.result });
    this._goals(this.goals.finish({ mode, medal }));
  }

  bestMedal(mode, bikeId = this.bikeId) { return readJSON(this.storage, medalKey(mode, bikeId)); }

  /** Next gate position + straight-line distance (for the HUD arrow). */
  nextGate(pos) {
    if (!isLapMode(this.mode) && this.mode !== 'climb') return null;
    if (this.phase === 'finished' || this.phase === 'idle') return null;
    const g = this.gates[this.gateIdx];
    if (!g) return null;
    return { position: g.position, index: this.gateIdx, total: this.gates.length, dist: pos ? _v.copy(g.position).sub(pos).setY(0).length() : 0, finish: g.finish };
  }

  _mxMap() {
    if (!this._mxPts) { const P = this.track.src.path, q = {}; this._mxPts = { rise: 0, points: [] }; for (let s = 0; s <= P.length; s += 6) { P.sample(s, q); this._mxPts.points.push(q.x, q.z); } }
    return this._mxPts;
  }

  /** Everything the HUD needs, in one object. */
  hud(pos) {
    const timeLeft = this.mode === 'stunt' ? Math.max(0, STUNT_SECONDS - this.time) : null;
    return {
      mode: this.mode, name: this.modeInfo.short, phase: this.phase,
      countdown: this.phase === 'countdown' ? Math.ceil(this.countdown) : 0,
      time: this.time, lapTime: this.phase === 'running' ? this.time - this.lapStart : (this.phase === 'countdown' ? 0 : null),
      lap: this.lap, laps: this.lapsTotal,
      best: this.mode === 'stunt' ? this.bestRec?.score ?? null : this.bestRec?.time ?? null,
      lastLap: this.laps.length ? this.laps[this.laps.length - 1].time : null,
      splitDelta: this.splitShowT > 0 ? this.splitDelta : undefined,
      score: this.score, mult: this.mult, comboT: this.comboT, comboN: this.comboN, timeLeft,
      next: this.nextGate(pos), wrongWay: this.wrongWay, fade: this.fade,
      climb: this.mode === 'climb' ? this.track.climbInfo() : this.mode === 'mx' ? this._mxMap() : null, // course line on the minimap
    };
  }
}

/** Did the segment a→b cross the gate plane (forwards) within its width (+ margin)? */
export function crossed(a, b, g, margin = 8) {
  const fa = (a.x - g.position.x) * g.forward.x + (a.z - g.position.z) * g.forward.z;
  const fb = (b.x - g.position.x) * g.forward.x + (b.z - g.position.z) * g.forward.z;
  if (!(fa < 0 && fb >= 0)) return false;
  const t = fa / (fa - fb);
  const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
  const lat = Math.abs((x - g.position.x) * -g.forward.z + (z - g.position.z) * g.forward.x);
  return lat <= g.width * 0.5 + margin;
}

// ───────────────────────────── track-following pilot ─────────────────────────────
/**
 * Minimal pure-pursuit autopilot along the track spline (used when the legacy
 * Autopilot cannot run, e.g. the world has no `trail`). Prefers
 * track.autopilotTarget(pos, lookahead) when the track provides it.
 * Writes phys.input; starts the engine; shifts 1↔3.
 * In the jump park (usePark): follows the park demo loop, rejoins it from anywhere in or near
 * the park, steers around walls it can't ride up (the sides of the tables / gap faces) and
 * backs off a slope it has stalled on instead of pinning the throttle against it.
 */
export class TrackPilot {
  constructor(track, phys) { this.track = track; this.phys = phys; this.t = 0; this.lastStart = -10; this.runT = 0; this.integ = 0; this.usePark = false; this._pi = -1; this._avoid = 0; this._avoidT = 0; this._stuckT = 0; this._backT = 0; }

  /** Is the park (or the 40 m around it) where the bike is? */
  _nearPark(pos) {
    const B = this.track.park?.bounds;
    if (!B) return false;
    const m = 40;
    return pos.x > B.x0 - m && pos.x < B.x1 + m && pos.z > B.z0 - m && pos.z < B.z1 + m;
  }

  /** Pure-pursuit target on the park demo loop (null when not in/near the park). */
  _parkTarget(pos, v) {
    const loop = this.usePark && this._nearPark(pos) ? this.track.parkLoop?.() : null;
    if (!loop || !loop.length) return null;
    const n = loop.length;
    // nearest loop point, searched forward from the last one (so crossing lines never jumps)
    let bi = 0, bd = Infinity;
    const from = this._pi >= 0 ? this._pi : 0, span = this._pi >= 0 ? 8 : n;
    for (let k = 0; k < span; k++) { const i = (from + k) % n; const d = (loop[i].x - pos.x) ** 2 + (loop[i].z - pos.z) ** 2; if (d < bd) { bd = d; bi = i; } }
    if (bd > 30 * 30) { for (let i = 0; i < n; i++) { const d = (loop[i].x - pos.x) ** 2 + (loop[i].z - pos.z) ** 2; if (d < bd) { bd = d; bi = i; } } }
    this._pi = bi;
    const L = Math.min(18, Math.max(6, 4 + 0.7 * v));
    let i = bi, acc = 0;
    while (acc < L) { const a = loop[i], b = loop[(i + 1) % n]; acc += Math.hypot(b.x - a.x, b.z - a.z); i = (i + 1) % n; }
    let vT = Infinity;
    for (let k = 0; k < 5; k++) vT = Math.min(vT, loop[(bi + k) % n].v);
    // off the line (rejoining): easy does it
    if (bd > 6 * 6) vT = Math.min(vT, 8);
    const q = loop[i];
    return { x: q.x, y: 0, z: q.z, targetSpeed: vT, pitch: 0 };
  }

  /** Can the bike ride straight along heading `h` for `len` m from (x,z)? (no wall steeper than ≈32°) */
  _clear(x, z, h, len) {
    const H = this.track.heightAt;
    if (typeof H !== 'function') return true;
    const cx = Math.cos(h), cz = -Math.sin(h);
    let prev = H(x, z);
    for (let d = 1; d <= len; d++) {
      const y = H(x + cx * d, z + cz * d);
      if (y - prev > 0.62) return false;
      prev = y;
    }
    return true;
  }

  /** Heading offset (rad) to steer around a wall between the bike and its target (0 = go straight). */
  _avoidance(pos, hdg, dist) {
    const len = Math.max(4, Math.min(12, dist));
    if (this._clear(pos.x, pos.z, hdg, len)) return 0;
    for (let k = 1; k <= 8; k++) {
      // try the side we were already avoiding to first (no dithering)
      for (const sd of this._avoid >= 0 ? [1, -1] : [-1, 1]) {
        const off = sd * k * 0.2;
        if (this._clear(pos.x, pos.z, hdg + off, 8)) return off;
      }
    }
    return 0;
  }

  reset() { this.t = 0; this.runT = 0; this.integ = 0; this.lastStart = -10; this._pi = -1; this._avoid = 0; this._avoidT = 0; this._stuckT = 0; this._backT = 0; }
  update(dt, onReset) {
    const p = this.phys, e = p.engine, inp = p.input;
    this.t += dt;
    inp.clutch = 0; inp.lean = 0; inp.pitch = 0;
    if (p.crashed) { inp.throttle = 0; inp.frontBrake = 0; inp.rearBrake = 0; inp.curvature = 0; this.crashT = (this.crashT || 0) + dt; if (this.crashT > 2 && onReset) { this.crashT = 0; onReset(); } return; }
    this.crashT = 0;
    if (!e.running) {
      inp.throttle = 0; inp.frontBrake = 0.3; inp.curvature = 0;
      if (p.gear !== 0 && p.speed < 0.5) p.setGear(0);
      if (!e.starting && this.t - this.lastStart > 2.5) { e.start(); this.lastStart = this.t; }
      this.runT = 0; return;
    }
    this.runT += dt;
    if (this.runT < 0.9) { inp.throttle = 0; inp.curvature = 0; return; }
    if (p.gear === 0) p.setGear(1);
    const v = Math.max(0, p.forwardSpeed ?? p.speed);
    const L = Math.min(22, Math.max(6, 5 + 0.75 * v));
    let tgt = this._parkTarget(p.pos, v);
    const inPark = !!tgt;
    if (!tgt && typeof this.track.autopilotTarget === 'function') { try { tgt = this.track.autopilotTarget(p.pos, { yaw: p.yaw, speed: v }); } catch (err) { tgt = null; } }
    if (!tgt) { const u = this.track.uOf(p.pos); tgt = this.track.pointAt(u + L / this.track.length); }
    const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z;
    let aim = Math.atan2(-dz, dx);
    // park: steer around walls (the sides of the tables, gap faces) between us and the line
    if (inPark && (p.grounded ?? true)) {
      if ((this._avoidT -= dt) <= 0) { this._avoidT = 0.1; this._avoid = this._avoidance(p.pos, aim, Math.hypot(dx, dz)); }
      aim += this._avoid;
    }
    let alpha = aim - p.yaw;
    alpha = Math.atan2(Math.sin(alpha), Math.cos(alpha));
    inp.curvature = (2 * Math.sin(alpha)) / Math.max(4, Math.hypot(dx, dz));
    let vT = Math.min(15, tgt.targetSpeed ?? (Math.abs(alpha) > 0.5 ? 7 : 12));
    if (Math.abs(alpha) > 0.6) vT = Math.min(vT, 6);
    if (inPark && this._avoid) vT = Math.min(vT, 6);
    const err = vT - v;
    this.integ = Math.min(0.25, Math.max(-0.15, this.integ + err * dt * 0.05));
    let thr = Math.min(1, Math.max(0, 0.22 + 0.2 * err + this.integ));
    let fb = 0;
    if (err < -1.5) { fb = Math.min(0.5, -0.14 * (err + 1)); thr = 0; }
    const grounded = p.grounded ?? true;
    if (grounded) {
      if (p.wheelieAngle > 0.08) { thr *= 0.35; inp.pitch = -1; }
      else if (tgt.pitch > 0) { inp.pitch = 1; thr = Math.max(thr, 0.55); fb = 0; } // loft the front over logs / rocks
    } else {
      inp.pitch = Math.max(-1, Math.min(1, ((p.groundPitch ?? 0) * 0.6 - (p.pitch ?? 0)) * 3));
      thr = 0.35;
    }
    // Measure a failed drive attempt only while actually asking the bike to drive.
    // Measuring it during the planned coast re-arms the coast before it ends.
    if (this._backT <= 0) {
      if (grounded && thr > 0.3 && v < 0.8) this._stuckT += dt;
      else this._stuckT = Math.max(0, this._stuckT - dt);
      if (this._stuckT > 1.2) {
        this._stuckT = 0;
        this._backT = 1.6;
      }
    }
    if (this._backT > 0) {
      this._backT = Math.max(0, this._backT - dt);
      thr = 0;
      fb = 0;
      inp.curvature = inPark && this._avoid < 0 ? -0.15 : 0.15;
    }
    inp.throttle = thr; inp.frontBrake = fb; inp.rearBrake = 0;
    if ((p.grounded ?? true) && !(p._shiftT > 0)) pilotAutoshift(p, v, vT);
  }
}
