// ─────────────────────────────────────────────────────────────────────────────
// BikePhysics — motorcycle dynamics for the ride simulator (no DOM).
//
// Model (fixed 480 Hz internal step, sub-stepped from any frame dt):
//  • Chassis = one rigid body (bike + rider) with full 3D position/velocity,
//    pitch dynamics (pitch inertia, wheel/crank gyroscopic reaction), yaw and
//    lean.
//  • Steering = a RIDER CONTROLLER, not a raw lean command: stick/keys ask for a
//    lateral acceleration (a fraction of what the speed, the steering lock and
//    the tyre grip allow); the matching balance lean atan(a/g) is the target of
//    a critically-damped 2nd-order roll loop (automatic countersteer + roll
//    damping). Yaw rate = g·tan(lean)/v at speed, blended with kinematic
//    steering (v·tanδ·cosε / wb) at walking pace, so the two always agree and
//    the bike can't "fall" at low speed. Feet down at a standstill.
//  • Grip: lateral capacity μ·N·cosφ shared with the longitudinal tyre forces
//    (friction circle). Asking for more than the tyres give makes the bike run
//    wide / slide — the rider assist (arcade/sport) stands it up to the lean the
//    grip supports instead of crashing. Wheelspin on a loose surface steps the
//    rear out (drift angle β, the thrust then bends the path: power slides);
//    a locked rear lets you back it in.
//  • Suspension = spring-damper (progressive, hard bump stop) between chassis
//    and massless wheels. Wheel contact = circle vs. heightfield: 7 samples under
//    each tyre so wheels roll up logs/steps; contact normal from the gradient.
//  • Tyres: longitudinal force from slip ratio (peak μ at κ≈kp, sliding
//    ≈slide·μ), μ & rolling resistance from the surface under each wheel.
//  • Drivetrain: EngineSim ↔ clutch (capacity ∝ engagement, stick/slip with
//    lock detection) ↔ 5/6-speed box (real ratios) ↔ primary ↔ chain. Shifts:
//    short torque cut while the dogs swap, rpm re-syncs through the clutch
//    (drop = ratio change), auto-blip on downshifts, over-rev protection
//    (arcade), auto-clutch (no stalls), clutch-kick wheelies.
//  • Brakes: friction torques on each wheel → stoppies, rear lock skids,
//    cornering ABS on the front (arcade/sport).
//  • Wheelies/stoppies/jumps: rider weight shift (pitch input), throttle/brake
//    gyro reaction, balance-point assist, air control and (arcade) auto-level
//    for the landing.
//  • Crashes only on hard events: tree/rock hits at speed, nose-first or very
//    hard landings, looping a wheelie, front wash-out (sim). Thresholds depend
//    on the assist preset.
//
// Public interface (ride/game code):
//   new BikePhysics({ geometry, specs, engine, ground })
//   ground: { height(x,z) | heightAt(x,z), surface?(x,z), collide?(x,z,r) }
//   reset({ position, heading, speed = 0 })   (legacy: reset(vec3, heading, {speed}))
//   recover()                                  pick the bike up where it lies
//   step(dt)  setGear(g)  shiftUp()  shiftDown()
//   input { throttle, frontBrake, rearBrake, lean, pitch, clutch, curvature }
//   config { assist: 'arcade'|'sport'|'sim', autoClutch, autoBalance }; setAssist(name)
//   state → { pos, vel, yaw, lean, pitch, speed, gear, rpm, airborne, wheelieAngle,
//             crashed, onGround:{front,rear}, slip:{front,rear}, surface, drift, … }
//   on(name, fn) / off(name, fn) events (emitted after each step()):
//     'shift'(gear, from) 'neutral'() 'shiftDenied'(gear) 'land'(impactSpeed, info)
//     'airborne'() 'crash'(reason, info) 'wheelie'('start'|'end', info)
//     'stoppie'('start'|'end', info) 'drift'('start'|'end', info) 'skid'() 'scrape'()
//     'bump'(kind)
//   takeEvents() → [{type, …}] (same events as objects, for polling code)
//
// Coordinates: ARCHITECTURE.md (+X forward, +Y up, +Z right). Root origin of the
// BikeModel = ground point under the rear axle in the rest pose. yaw + = left,
// lean + = right, pitch + = nose up.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { chassisParams, transmissionParams } from './params.js';
import { clamp, smoothstep } from './noise.js';

const G = 9.81;
const H = 1 / 480; // internal step
const DEG = Math.PI / 180;

export const SURFACES = {
  // mu = peak friction, kp = slip ratio at the peak, slide = force fraction left at full spin/lock
  dirt: { label: 'Dirt', mu: 0.88, kp: 0.18, slide: 0.9, crr: 0.035, dust: 1.0, color: [0.42, 0.31, 0.2] },
  grass: { label: 'Grass', mu: 0.62, kp: 0.15, slide: 0.82, crr: 0.06, dust: 0.25, color: [0.3, 0.36, 0.16] },
  gravel: { label: 'Gravel', mu: 0.72, kp: 0.2, slide: 0.9, crr: 0.04, dust: 0.85, color: [0.56, 0.52, 0.45] },
  rock: { label: 'Rock', mu: 0.92, kp: 0.1, slide: 0.8, crr: 0.025, dust: 0.15, color: [0.5, 0.49, 0.46] },
  mud: { label: 'Mud / water', mu: 0.42, kp: 0.25, slide: 0.95, crr: 0.12, dust: 0, color: [0.25, 0.2, 0.14], wet: true },
  water: { label: 'Water', mu: 0.45, kp: 0.25, slide: 0.95, crr: 0.2, dust: 0, color: [0.22, 0.24, 0.24], wet: true },
  sand: { label: 'Sand', mu: 0.55, kp: 0.3, slide: 1.0, crr: 0.16, dust: 0.9, color: [0.76, 0.66, 0.48] },
  asphalt: { label: 'Asphalt', mu: 1.0, kp: 0.1, slide: 0.8, crr: 0.017, dust: 0, color: [0.2, 0.2, 0.2] },
};

/**
 * Assist presets. arcade = very forgiving (default), sport = realistic limits with a
 * safety net, sim = raw (you can overcook it, wash the front, loop wheelies).
 */
export const ASSISTS = {
  arcade: {
    autoClutch: true, autoBalance: true,
    latGrip: 1.25,          // knobblies dig in: lateral μ multiplier
    leanMax: 45 * DEG,      // most the rider controller will ever lean
    margin: 0.92,           // fraction of the static grip the controller asks for
    protect: true,          // stand the bike up to what the grip supports (no lowsides)
    minShare: 0.5,          // lateral grip left at full braking/drive (friction circle floor)
    leanWn: 6.5,            // roll loop natural frequency (rad/s)
    maxYawRate: 1.35,       // full input never asks for more than this (rad/s) — keeps 20 km/h turns sane
    abs: true, autoFirst: true, shiftProtect: true, blip: true, keepEngine: true,
    tcSlip: 0.7,            // traction control: lets the rear step out, stops endless burnouts
    riderPitch: 780,        // body-English torque on the ground (Nm)
    // air control: the rider's body asks for a pitch RATE (airRate rad/s at full input, at most
    // airPitch Nm), tapering to nothing at airMaxUp / airMaxDn relative to the landing slope;
    // takeoffRate = pitch rate the legs let through off a lip (the rest is soaked up in ~0.15 s);
    // airLimit = how hard the assist stops the bike rotating past the limits
    airPitch: 320, airRate: 1.3, airMaxUp: 0.6, airMaxDn: 0.5, takeoffRate: 0.6, airLimit: 1, airAssist: 0.8, airYaw: 0.45,
    loopHold: 0.45,         // a wheelie past the loop-out angle must be held this long (s) to go over
    wheelieHold: 1.0,       // balance-point wheelie assist strength
    endoHold: 1.0,          // rider throws his weight back when the rear kicks up (logs, steps)
    driftMax: 0.6, driftTurn: 2.4, driftRecover: 3.2,
    crashImpact: 13.5, noseCrash: -0.95, overBars: -1.15, loopLand: 1.05, landLean: Infinity, collideSpeed: 7.5, washout: Infinity,
  },
  sport: {
    autoClutch: true, autoBalance: true,
    latGrip: 1.1, leanMax: 45 * DEG, margin: 0.96, protect: true, minShare: 0.35, leanWn: 6.0, maxYawRate: 1.45,
    abs: true, autoFirst: false, shiftProtect: false, blip: true, keepEngine: true, tcSlip: 1.2,
    riderPitch: 700, airPitch: 340, airRate: 1.5, airMaxUp: 0.75, airMaxDn: 0.6, takeoffRate: 0.9, airLimit: 1, airAssist: 0.3, airYaw: 0.35,
    wheelieHold: 0.45, endoHold: 0.85, loopHold: 0.3,
    driftMax: 0.75, driftTurn: 2.0, driftRecover: 2.6,
    crashImpact: 11.5, noseCrash: -0.8, overBars: -0.95, loopLand: 0.95, landLean: 0.95, collideSpeed: 5.5, washout: 2.2,
  },
  sim: {
    autoClutch: false, autoBalance: false,
    latGrip: 1.0, leanMax: 52 * DEG, margin: 1.0, protect: false, minShare: 0.15, leanWn: 5.0, maxYawRate: 1.6,
    abs: false, autoFirst: false, shiftProtect: false, blip: false, keepEngine: false, tcSlip: Infinity,
    riderPitch: 330, airPitch: 300, airRate: 1.7, airMaxUp: 1.0, airMaxDn: 0.8, takeoffRate: 1.4, airLimit: 0, airAssist: 0, airYaw: 0.25,
    wheelieHold: 0, endoHold: 0, loopHold: 0.15,
    driftMax: 0.95, driftTurn: 1.6, driftRecover: 2.0,
    crashImpact: 9.5, noseCrash: -0.65, overBars: -0.85, loopLand: 0.8, landLean: 0.7, collideSpeed: 3.5, washout: 1.4,
  },
};

/** Flat test ground (optionally a constant slope along +X: grade = rise/run). */
export class TestGround {
  constructor({ grade = 0, surface = 'asphalt' } = {}) { this.grade = grade; this.surf = surface; }
  height(x) { return x * this.grade; }
  surface() { return this.surf; }
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const Y_UP = new THREE.Vector3(0, 1, 0);
const SAMPLE_DX = [-0.8, -0.58, -0.32, 0, 0.32, 0.58, 0.8];

/** Tyre longitudinal friction curve: normalised force vs slip ratio. */
function tyreCurve(k, kp = 0.12, slide = 0.8) {
  const a = Math.abs(k);
  let f;
  if (a <= kp) f = (a / kp) * (2 - a / kp); // smooth rise to the peak
  else f = 1 - (1 - slide) * smoothstep(kp, kp + 0.8, a);
  return Math.sign(k) * f;
}

export class BikePhysics {
  /**
   * @param {{geometry:object, specs:object, engine:import('./engine-sim.js').EngineSim, ground:{height?:Function, heightAt?:Function, surface?:Function, collide?:Function}}} o
   */
  constructor({ geometry, specs, engine, ground }) {
    this.geo = geometry;
    this.specs = specs;
    this.engine = engine;
    this.ground = ground;
    const c = (this.c = chassisParams(specs, geometry));
    this.tr = transmissionParams(specs);

    // wheel definitions in body (root-local) coordinates
    const rx = geometry?.rearAxle?.x ?? 0;
    const fx = geometry?.frontAxle?.x ?? c.wheelbase;
    const restF = 0.1 * c.travelFv, restR = 0.1 * c.travelR; // model rest pose ≈ unladen sag
    const Nf = (c.mass * G * (c.cgX - rx)) / (fx - rx);
    const Nr = c.mass * G - Nf;
    const mk = (x, r, travel, rest, N, inertia, profile, name) => {
      const sag = 0.3 * travel;
      const k = N / sag;
      const mc = N / G;
      return {
        name, x, r, travel, rest, k,
        cComp: 2 * 0.5 * Math.sqrt(k * mc), cReb: 2 * 1.4 * Math.sqrt(k * mc),
        inertia, profile,
        s: rest, sPrev: rest, sv: 0, approach: 0,
        omega: 0, angle: 0, contact: false, N: 0, Fx: 0, kappa: 0, mu: 1, muS: 1, kp: 0.15, slide: 0.85, crr: 0.03,
        surface: 'dirt', contactPoint: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0),
        axle: new THREE.Vector3(), domega: 0, locked: false, Fs: 0,
      };
    };
    this.rear = mk(rx, c.rR, c.travelR, restR, Nr, c.wheelInertiaR, c.tyreProfileR, 'rear');
    this.front = mk(fx, c.rF, c.travelFv, restF, Nf, c.wheelInertiaF, c.tyreProfileF, 'front');
    this.wheels = [this.rear, this.front];
    // skid plate / frame bottom contact (prevents high-centering through crests)
    this.belly = { x: (rx + fx) * 0.5, y: Math.max(0.24, (geometry?.swingarmPivot?.y ?? 0.45) - 0.17) };
    // wheelie balance point: CoG straight above the rear contact
    this.balanceAngle = Math.atan2(c.cgX - rx, c.cgY);

    this.input = { throttle: 0, frontBrake: 0, rearBrake: 0, lean: 0, pitch: 0, clutch: 0, curvature: null };
    this.config = { assist: 'arcade', autoClutch: true, autoBalance: true };
    this.setAssist('arcade');
    this.tuck = 0;
    this.gear = 0;
    this.events = [];
    this._emitQ = [];
    this._listeners = new Map();

    // state
    this.pos = new THREE.Vector3();   // CoM world position
    this.vel = new THREE.Vector3();
    this._prevPos = new THREE.Vector3();
    this.yaw = 0; this.yawRate = 0;
    this.pitch = 0; this.pitchRate = 0;
    this.lean = 0; this.leanRate = 0; this.leanTarget = 0;
    this.drift = 0;                    // chassis yaw relative to the path (rear stepped out), rad
    this.steer = 0;                    // handlebar angle for pose (rad, + = left)
    this.engagement = 1;               // clutch engagement 0..1
    this.locked = false;               // clutch locked
    this.clutchSlipRpm = 0;
    this._acEngaged = false;
    this._shiftT = 0; this._blipT = 0; this._syncT = 0;
    this.airTime = 0; this.lastAirTime = 0; this.lastJumpDist = 0;
    this._airStart = null;
    this.crashed = false; this.crashReason = ''; this.crashT = 0; this._crashSide = 1;
    this.slideT = 0; this.lateralSlip = 0; this.overload = 0; this._washT = 0;
    this.slipFront = 0; this.slipRear = 0;
    this.distance = 0;
    this.time = 0;
    this._acc = 0;
    this.speed = 0; this.forwardSpeed = 0;
    this.surface = 'dirt';
    this.grounded = true;
    this.limiter = false;
    this.wheelieAngle = 0;
    this.groundPitch = 0;
    this._skidding = false;
    this._aCapF = 9;
    this._dLow = 0;
    this._wh = null; this._st = null; this._dr = null; // wheelie / stoppie / drift trackers
    this._state = { onGround: { front: false, rear: false }, slip: { front: 0, rear: 0 } };
    this.reset(new THREE.Vector3(0, 0, 0), 0);
  }

  // ───────────────────────────── config ─────────────────────────────
  /** Apply an assist preset ('arcade' | 'sport' | 'sim'); also sets autoClutch/autoBalance to its defaults. */
  setAssist(name) {
    if (!ASSISTS[name]) name = 'arcade';
    this.P = ASSISTS[name];
    this._assistName = name;
    this.config.assist = name;
    this.config.autoClutch = this.P.autoClutch;
    this.config.autoBalance = this.P.autoBalance;
    this.assists = { stoppie: this.P.abs, wheelie: this.P.wheelieHold > 0 };
    return this;
  }
  get assist() { return this._assistName; }
  get autoClutch() { return this.config.autoClutch; }
  set autoClutch(v) { this.config.autoClutch = !!v; }

  // ───────────────────────────── events ─────────────────────────────
  on(name, fn) {
    if (!this._listeners.has(name)) this._listeners.set(name, new Set());
    this._listeners.get(name).add(fn);
    return () => this.off(name, fn);
  }
  off(name, fn) { this._listeners.get(name)?.delete(fn); }
  /** Record an event: polled list (takeEvents) + emitter (flushed after step()). */
  _event(ev, args) {
    if (this.events.length < 256) this.events.push(ev);
    if (this._listeners.size) this._emitQ.push([ev.type, args]);
  }
  _flush() {
    if (!this._emitQ.length) return;
    const q = this._emitQ; this._emitQ = [];
    for (const [name, args] of q) {
      const set = this._listeners.get(name);
      if (!set) continue;
      for (const fn of set) { try { fn(...args); } catch (e) { console.error(e); } }
    }
  }
  takeEvents() { const e = this.events; this.events = []; return e; }

  // ───────────────────────────── gearbox ─────────────────────────────
  get G() { // total reduction crank → rear wheel for the current gear (0 = neutral)
    if (this.gear <= 0 || this._shiftT > 0) return 0;
    return this.tr.primary * this.tr.ratios[this.gear - 1] * this.tr.final;
  }
  ratioFor(g) { return g > 0 ? this.tr.primary * this.tr.ratios[g - 1] * this.tr.final : 0; }

  /** Engine rpm the box would ask for in gear g at the current rear-wheel speed. */
  rpmInGear(g) { return (this.ratioFor(g) * this.rear.omega * 30) / Math.PI; }

  setGear(g) {
    g = clamp(Math.round(g), 0, this.tr.gears);
    if (g === this.gear) return false;
    const prev = this.gear;
    // over-rev protection (arcade): refuse a downshift that would blow past the limiter
    if (this.P.shiftProtect && g > 0 && g < prev && !this.crashed && this.rpmInGear(g) > this.engine.limiterRpm + 250) {
      this._event({ type: 'shiftDenied', gear: g, from: prev }, [g, prev]);
      return false;
    }
    this.gear = g;
    this.locked = false;
    // dogs disengaged briefly: torque cut (crisp up-shift), a little longer on a down-shift
    this._shiftT = prev !== 0 && g !== 0 ? (g > prev ? 0.05 : 0.07) : 0.0;
    this._syncT = prev !== 0 && g !== 0 ? 0.2 : 0; // dogs + clutch bite hard: crisp rpm drop / kick
    this._blipT = g > 0 && g < prev && this.P.blip && this.config.autoClutch ? 0.16 : 0;
    if (g === 0) this._event({ type: 'neutral', gear: 0, from: prev }, []);
    else this._event({ type: 'shift', gear: g, from: prev }, [g, prev]);
    return true;
  }
  shiftUp() { return this.gear < this.tr.gears ? this.setGear(this.gear + 1) : false; }
  shiftDown() { return this.gear > 0 ? this.setGear(this.gear - 1) : false; }

  // ───────────────────────────── geometry ─────────────────────────────
  _h(x, z) { const g = this.ground; return g.height ? g.height(x, z) : g.heightAt ? g.heightAt(x, z) : 0; }
  _surf(x, z) {
    const g = this.ground;
    if (g.surface) return g.surface(x, z);
    const t = g.getTrack?.();
    return t?.surfaceAt ? t.surfaceAt(x, z) : 'dirt';
  }

  /** Body axes for the physics frame (no drift, no lean). */
  _axes(f, u, l) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // heading (horizontal) fh = (cy,0,-sy); body forward = fh·cp + up·sp
    f.set(cy * cp, sp, -sy * cp);
    u.set(-cy * sp, cp, sy * sp);
    l.set(sy, 0, cy);
  }

  /** Root-origin position (world) from the CoM state. */
  _root(out, f, u) {
    return out.copy(this.pos).addScaledVector(f, -this.c.cgX).addScaledVector(u, -this.c.cgY);
  }

  /**
   * Place the bike upright at (x, z) facing `heading` (rad, 0 = +X, + = left).
   *   reset({ position, heading, speed = 0 })   or legacy reset(vec3, heading, { speed })
   */
  reset(p, heading = 0, { speed = 0 } = {}) {
    if (p && p.position) { heading = p.heading ?? 0; speed = p.speed ?? 0; p = p.position; }
    p = p || _v1.set(0, 0, 0);
    const px = p.x || 0, pz = p.z || 0;
    this.yaw = heading; this.yawRate = 0;
    this.lean = 0; this.leanRate = 0; this.leanTarget = 0; this.drift = 0; this.steer = 0; this._dLow = 0;
    this.crashed = false; this.crashReason = ''; this.crashT = 0; this.slideT = 0; this._washT = 0;
    this.lateralSlip = 0; this.overload = 0;
    this.airTime = 0; this._airStart = null; this._loopT = 0; this._wheelieOff = 0;
    this._wh = this._st = this._dr = null;
    this._aCapF = 9;
    const fh = _v1.set(Math.cos(heading), 0, -Math.sin(heading));
    const hr = this._h(px, pz);
    const hf = this._h(px + fh.x * this.c.wheelbase, pz + fh.z * this.c.wheelbase);
    this.pitch = Math.atan2(hf - hr, this.c.wheelbase);
    this.pitchRate = 0;
    const f = new THREE.Vector3(), u = new THREE.Vector3(), l = new THREE.Vector3();
    this._axes(f, u, l);
    // root origin on the ground under the rear axle, sitting at ~ static sag
    const sagDrop = 0.2 * (this.rear.travel + this.front.travel) * 0.5;
    const root = new THREE.Vector3(px, hr + 0.02 - sagDrop, pz);
    this.pos.copy(root).addScaledVector(f, this.c.cgX).addScaledVector(u, this.c.cgY);
    this._prevPos.copy(this.pos);
    this.vel.copy(f).multiplyScalar(speed);
    this.speed = Math.abs(speed); this.forwardSpeed = speed;
    for (const w of this.wheels) {
      w.s = w.sPrev = w.rest + 0.2 * w.travel; w.sv = 0;
      w.omega = speed / w.r; w.domega = 0; w.kappa = 0; w.Fx = 0; w.locked = false;
    }
    this.locked = false;
    this._acEngaged = false;
    this._shiftT = 0; this._blipT = 0; this._syncT = 0;
    this._emitQ = [];
  }

  /** Pick the bike up where it lies (upright, stopped, facing the way it was going). */
  recover() {
    const f = _a.f, u = _a.u, l = _a.l;
    this._axes(f, u, l);
    const root = this._root(_a.root, f, u).clone();
    this.reset({ position: root, heading: this.yaw + this.drift, speed: 0 });
  }

  /** Advance by dt seconds (sub-stepped at 480 Hz). Emits queued events afterwards. */
  step(dt) {
    if (this.config.assist !== this._assistName) this.setAssist(this.config.assist); // preset defaults
    this._acc += Math.min(dt, 0.1);
    let n = 0;
    while (this._acc >= H && n < 60) { this._substep(H); this._acc -= H; n++; }
    if (n >= 60) this._acc = 0;
    this._flush();
  }

  // ───────────────────────────── core step ─────────────────────────────
  _substep(dt) {
    this.time += dt;
    if (this.crashed) { this._crashStep(dt); return; }
    const c = this.c, inp = this.input, eng = this.engine, P = this.P;
    this._prevPos.copy(this.pos);
    const f = _a.f, u = _a.u, l = _a.l;
    this._axes(f, u, l);
    const fh = _a.fh.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const root = this._root(_a.root, f, u);

    // ── suspension & contacts ──
    const force = _a.force.set(0, 0, 0);
    let torqueP = 0; // pitch torque about CoM (about +l)
    let Nsum = 0, muN = 0;
    const wasAir = !this.rear.contact && !this.front.contact;
    for (const w of this.wheels) this._contact(w, root, f, u, fh, dt);
    const anyContact = this.rear.contact || this.front.contact;
    const leanLoad = anyContact ? 1 / Math.max(0.35, Math.cos(this.lean)) : 1;

    // ── drivetrain + tyres ──
    this._drivetrain(dt, f, u, l, fh);

    for (const w of this.wheels) {
      if (!w.contact) continue;
      // normal + traction at the contact point
      const nForce = _v1.copy(w.normal).multiplyScalar(w.N);
      const t = _v2.copy(fh).addScaledVector(w.normal, -fh.dot(w.normal)).normalize();
      nForce.addScaledVector(t, w.Fx);
      force.add(nForce);
      const r = _v3.copy(w.contactPoint).sub(this.pos);
      torqueP += _cross(r, nForce).dot(l);
      Nsum += w.N; muN += w.N * w.muS;
    }

    // ── belly / skid-plate contact ──
    {
      const bp = _a.bp.copy(root).addScaledVector(f, this.belly.x).addScaledVector(u, this.belly.y - 0.12);
      const hb = this._h(bp.x, bp.z);
      const pen = hb - bp.y;
      if (pen > 0) {
        const vb = _v1.copy(this.vel).addScaledVector(_cross(_v2.copy(l).multiplyScalar(this.pitchRate), _v3.copy(bp).sub(this.pos)), 1);
        let Fn = 120000 * pen - 6000 * Math.min(0, vb.y);
        Fn = Math.max(0, Fn);
        const fr = -Math.sign(vb.dot(fh)) * Math.min(Fn * 0.3, Math.abs(vb.dot(fh)) * 3000);
        const bf = _v2.set(0, Fn, 0).addScaledVector(fh, fr);
        force.add(bf);
        torqueP += _cross(_v3.copy(bp).sub(this.pos), bf).dot(l);
        if (pen > 0.03 && Math.abs(vb.y) > 2) this._event({ type: 'scrape' }, []);
      }
    }

    // ── gravity (in-plane load grows in a leaned turn), aero, rider ──
    force.y -= c.mass * G * leanLoad;
    const sp = this.vel.length();
    if (sp > 0.01) {
      const tuck = smoothstep(22, 30, sp) * (inp.throttle > 0.8 ? 1 : 0);
      this.tuck += (tuck - this.tuck) * Math.min(1, dt * 2);
      force.addScaledVector(this.vel, -0.5 * c.rhoAir * c.cdA * (1 - 0.13 * this.tuck) * sp);
    }
    // power-slide scrub: a sideways-sliding rear tyre costs speed
    if (anyContact && Math.abs(this.drift) > 0.05 && sp > 1) {
      const scrub = this.rear.N * this.rear.muS * 0.35 * Math.abs(Math.sin(this.drift));
      force.addScaledVector(this.vel, -scrub / sp);
    }
    // rider body English: lean back/forward (I/K, ↑/↓ in the air)
    const pin = clamp(inp.pitch, -1, 1);
    if (anyContact) torqueP += pin * P.riderPitch;
    // gyroscopic / reaction torques of spinning wheels and crank
    torqueP += this.rear.inertia * this.rear.domega + this.front.inertia * this.front.domega + eng.inertia * (this._dOmegaE || 0);
    if (!anyContact) {
      const airT = this._airStart ? this.time - this._airStart.t : 0;
      // takeoff: the rider's legs soak up the pitch rate a lip / a wheelie gives the bike beyond
      // takeoffRate (≈0.15 s) — a wheelie is not carried into the air as a backflip
      if (airT < 0.2) {
        let lim = P.takeoffRate;
        // assisted: coming off a lip in a wheelie, the rider gets forward over the bars
        if (this.config.autoBalance && this._wheelieOff > 0.15) lim *= 0.5;
        const ex = this.pitchRate - clamp(this.pitchRate, -lim, lim);
        if (ex) this.pitchRate -= ex * (1 - Math.exp(-dt * 14));
      }
      torqueP -= this.pitchRate * 25; // body/air damping
      // landing slope ahead (where the bike will come down)
      const look = 0.3;
      const lx = this.pos.x + this.vel.x * look, lz = this.pos.z + this.vel.z * look;
      const slope = clamp(Math.atan2(this._h(lx + fh.x, lz + fh.z) - this._h(lx - fh.x, lz - fh.z), 2), -0.6, 0.5);
      // limits are measured against the landing slope, but never against a steep face ahead
      // (a lip / the back of a landing ramp): you still have to come down on the flat behind it
      const rel = this.pitch - clamp(slope, -0.45, 0.15);
      // body English in the air asks for a pitch RATE, limited torque, fading out at the limits
      if (Math.abs(pin) > 0.02) {
        let cmd = pin * P.airRate;
        if (cmd > 0) cmd *= 1 - smoothstep(P.airMaxUp * 0.5, P.airMaxUp, rel);
        else cmd *= 1 - smoothstep(P.airMaxDn * 0.5, P.airMaxDn, -rel);
        const tMax = P.airPitch * Math.abs(pin);
        torqueP += clamp(c.pitchInertia * 8 * (cmd - this.pitchRate), -tMax, tMax);
      }
      // assisted: the rider won't let it rotate past the limits (no backflips / nose-dives)
      if (this.config.autoBalance && P.airLimit > 0) {
        if (rel > P.airMaxUp) torqueP -= P.airLimit * (1400 * (rel - P.airMaxUp) + 260 * Math.max(0, this.pitchRate));
        else if (rel < -P.airMaxDn) torqueP += P.airLimit * (1400 * (-P.airMaxDn - rel) + 260 * Math.max(0, -this.pitchRate));
      }
      // arcade/sport: rider sets the bike up for the landing when the player doesn't
      if (this.config.autoBalance && P.airAssist > 0 && Math.abs(pin) < 0.25) {
        const target = slope + 0.04;
        torqueP += P.airAssist * (900 * (target - this.pitch) - 220 * this.pitchRate);
      }
    } else if (this.rear.contact && !this.front.contact && this.config.autoBalance && P.wheelieHold > 0) {
      // wheelie assist: rider shifts forward / covers the brake near the balance point
      const wa = this.pitch - this.groundPitch, bal = this.balanceAngle;
      const k = smoothstep(bal - 0.32, bal - 0.02, wa);
      torqueP -= P.wheelieHold * (1500 * k + 260 * Math.max(0, this.pitchRate) * smoothstep(bal - 0.5, bal - 0.2, wa));
    } else if (this.front.contact && !this.rear.contact && this.config.autoBalance && P.endoHold > 0) {
      // endo protection: rider throws his weight back when the rear kicks up (logs, steps, stoppies)
      const wa = this.pitch - this.groundPitch;
      torqueP += P.endoHold * (1800 * smoothstep(-0.12, -0.5, wa) + 320 * Math.max(0, -this.pitchRate) * smoothstep(-0.05, -0.25, wa));
    }

    // ── integrate translation & pitch ──
    this.vel.addScaledVector(force, dt / c.mass);
    this.pos.addScaledVector(this.vel, dt);
    this.pitchRate += (torqueP / c.pitchInertia) * dt;
    this.pitch += this.pitchRate * dt;

    // ── lean / yaw / lateral grip ──
    this._lateral(dt, fh, Nsum, muN, anyContact);
    if (this.crashed) return;

    // ── bookkeeping ──
    this.forwardSpeed = this.vel.dot(fh);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.distance += this.speed * dt;
    this.grounded = anyContact;
    const srf = this.rear.contact ? this.rear.surface : this.front.contact ? this.front.surface : this.surface;
    this.surface = srf;
    const hr = this._h(root.x, root.z);
    const hf = this._h(root.x + fh.x * c.wheelbase, root.z + fh.z * c.wheelbase);
    this.groundPitch = Math.atan2(hf - hr, c.wheelbase);
    this.wheelieAngle = this.pitch - this.groundPitch;
    if (anyContact) this._wheelieOff = this.rear.contact && !this.front.contact ? this.wheelieAngle : 0;
    this.slipRear = Math.max(Math.abs(this.rear.kappa) / Math.max(0.05, this.rear.kp) - 1, Math.abs(this.drift) / 0.35, 0);
    this.slipFront = Math.max(this.overload - 1, Math.abs(this.front.kappa) / Math.max(0.05, this.front.kp) - 1, 0);

    // air time / landings
    if (!anyContact) {
      if (this._airStart == null) this._airStart = { t: this.time, x: this.pos.x, z: this.pos.z, ev: false };
      this.airTime = this.time - this._airStart.t;
      if (!this._airStart.ev && this.airTime > 0.12) { this._airStart.ev = true; this._event({ type: 'airborne' }, []); }
    } else if (wasAir && this._airStart) {
      const air = this.time - this._airStart.t;
      if (air > 0.12) {
        const impact = Math.max(this.rear.contact ? this.rear.approach : 0, this.front.contact ? this.front.approach : 0);
        this.lastAirTime = air;
        this.lastJumpDist = Math.hypot(this.pos.x - this._airStart.x, this.pos.z - this._airStart.z);
        const info = { airTime: air, impact, dist: this.lastJumpDist, front: !this.rear.contact };
        this._event({ type: 'land', ...info }, [impact, info]);
        const rel = this.pitch - this.groundPitch;
        if (impact > P.crashImpact) this._crash('Cased it — hard landing');
        else if (Math.abs(this.lean) > P.landLean) this._crash('Landed leaned over');
        else if (rel < P.noseCrash && !this.rear.contact && impact > 3) this._crash('Nose-dived the landing');
        else if (rel > P.loopLand && this.rear.contact && !this.front.contact) this._crash('Looped out on landing');
      }
      this._airStart = null; this.airTime = 0;
    } else if (anyContact) { this._airStart = null; this.airTime = 0; }
    if (this.crashed) return;

    this._tricks(dt);

    // crash checks
    const rel = this.wheelieAngle, bal = this.balanceAngle;
    const loop = bal + (P.wheelieHold > 0 && this.config.autoBalance ? 0.6 : 0.42);
    // looping a wheelie takes holding it past the point of no return (on the ground; in the air
    // the landing decides) — a moment over the line is caught by the rider / rear brake
    const wheelieOnly = this.rear.contact && !this.front.contact;
    this._loopT = wheelieOnly && rel > loop ? (this._loopT || 0) + dt : 0;
    if (anyContact && Math.abs(rel) > 1.45 && !(rel > 0 && wheelieOnly && this._loopT < P.loopHold)) this._crash(rel > 0 ? 'Looped out' : 'Over the bars');
    else if (this._loopT > P.loopHold) this._crash('Looped the wheelie');
    else if (rel < P.overBars && this.front.contact && !this.rear.contact) this._crash('Over the bars');
    else if (Math.abs(this.lean) > 1.12) this._crash('Lowsided');
    if (!this.crashed && this.ground.collide) {
      const hit = this.ground.collide(this.pos.x, this.pos.z, 0.45);
      if (hit) {
        const kind = hit === true ? 'obstacle' : hit;
        if (this.speed > P.collideSpeed) this._crash(hit === true ? 'Hit an obstacle' : `Hit a ${hit}`);
        else {
          // low-speed bump: stop against it (no crash)
          this.pos.x = this._prevPos.x; this.pos.z = this._prevPos.z;
          const back = Math.min(0.6, this.speed * 0.25);
          this.vel.x = -fh.x * back; this.vel.z = -fh.z * back;
          for (const w of this.wheels) w.omega = -back / w.r;
          if (!this._bumpT || this.time - this._bumpT > 0.5) this._event({ type: 'bump', kind, speed: this.speed }, [kind]);
          this._bumpT = this.time;
        }
      }
    }
  }

  /** Wheelie / stoppie / drift start-end events (with duration & distance). */
  _tricks(dt) {
    const wheelie = this.rear.contact && !this.front.contact && this.wheelieAngle > 0.14 && this.speed > 1.5;
    const stoppie = this.front.contact && !this.rear.contact && this.wheelieAngle < -0.07 && this.speed > 1.5;
    const drifting = this.grounded && Math.abs(this.drift) > 0.16 && this.speed > 3;
    const track = (key, on, name, onHold, offHold, metric) => {
      let s = this[key];
      if (!s) s = this[key] = { on: false, t: 0, off: 0, dist: 0, max: 0 };
      if (on) {
        s.off = 0;
        s.t += dt; s.dist += this.speed * dt; s.max = Math.max(s.max, metric);
        if (!s.on && s.t > onHold) { s.on = true; this._event({ type: name, phase: 'start' }, ['start', { angle: s.max }]); }
      } else {
        s.off += dt;
        if (s.off > offHold || !s.on) {
          if (s.on) {
            const info = { duration: s.t, distance: s.dist, maxAngle: s.max };
            this._event({ type: name, phase: 'end', ...info }, ['end', info]);
          }
          s.on = false; s.t = 0; s.dist = 0; s.max = 0;
        }
      }
    };
    track('_wh', wheelie, 'wheelie', 0.2, 0.06, this.wheelieAngle);
    track('_st', stoppie, 'stoppie', 0.15, 0.05, -this.wheelieAngle);
    track('_dr', drifting, 'drift', 0.3, 0.15, Math.abs(this.drift));
  }

  _contact(w, root, f, u, fh, dt) {
    // axle at full extension
    const E = _a.E.copy(root).addScaledVector(f, w.x).addScaledVector(u, w.r - w.rest);
    const r = w.r;
    // circle vs heightfield along the heading
    let yReq = -Infinity, best = 0;
    for (let i = 0; i < SAMPLE_DX.length; i++) {
      const dx = SAMPLE_DX[i] * r;
      const h = this._h(E.x + fh.x * dx, E.z + fh.z * dx) + Math.sqrt(r * r - dx * dx);
      if (h > yReq) { yReq = h; best = dx; }
    }
    const s = (yReq - E.y) / Math.max(0.3, u.y);
    w.sPrev = w.s;
    if (s <= 0) {
      // in the air — wheel hangs at top-out
      w.contact = false;
      w.s = 0; w.sv = 0; w.N = 0; w.Fs = 0; w.approach = 0;
      w.axle.copy(E);
      w.contactPoint.copy(E).addScaledVector(u, -r);
      w.normal.set(0, 1, 0);
      return;
    }
    const wasContact = w.contact;
    w.contact = true;
    w.s = s;
    // compression speed: a sudden step in the ground (a wall / an edge the circle test jumps onto
    // between two sub-steps) must not read as a 400 m/s hit — the damper force would launch the bike
    const sv = clamp(wasContact ? (s - w.sPrev) / dt : Math.max(0, (s - w.sPrev) / dt), -20, 20);
    w.sv = sv;
    // spring: linear + progressive last 25 % + hard bump stop beyond full travel
    const T = w.travel;
    let Fs = w.k * s;
    const prog = s - 0.75 * T;
    if (prog > 0) Fs += w.k * 2.5 * (prog * prog) / (0.25 * T);
    if (s > T) Fs += w.k * 40 * (s - T); // bump stop / tyre squash
    // damper: compression digressive (sharp hits are absorbed, not "braked"), rebound linear
    const asv = Math.abs(sv);
    let fd = sv >= 0 ? w.cComp * (asv < 0.7 ? asv : 0.7 + 0.12 * (asv - 0.7)) : w.cReb * sv;
    if (s > T) fd += sv * 2 * Math.sqrt(w.k * 40 * (w.k * T * 0.3) / G); // bump stop: critically damped, no bounce
    Fs = clamp(Fs + fd, 0, this.c.mass * G * 40); // ≤ 40 g: beyond that it's a crash, not a launch
    w.Fs = Fs;
    // contact normal: terrain gradient at the dominating sample, unless that disagrees with the
    // circle-vs-point geometry (edges, logs, steps) — then use the geometric normal
    const px = E.x + fh.x * best, pz = E.z + fh.z * best;
    const e = 0.1;
    const hx1 = this._h(px + e, pz), hx0 = this._h(px - e, pz);
    const hz1 = this._h(px, pz + e), hz0 = this._h(px, pz - e);
    const n = w.normal.set(-(hx1 - hx0) / (2 * e), 1, -(hz1 - hz0) / (2 * e)).normalize();
    const dy = Math.sqrt(r * r - best * best);
    const ng = _a.ng.set(-fh.x * best, dy, -fh.z * best).multiplyScalar(1 / r);
    if (n.dot(ng) < 0.94) n.copy(ng);
    w.N = Fs / Math.max(0.45, n.dot(u));
    w.axle.copy(E).addScaledVector(u, s);
    w.contactPoint.copy(w.axle).addScaledVector(n, -r);
    // approach speed of the contact patch into the ground (landing severity)
    const rc = _v3.copy(w.contactPoint).sub(this.pos);
    const vc = _cross(_v1.copy(_a.l).multiplyScalar(this.pitchRate), rc).add(this.vel);
    w.approach = Math.max(0, -vc.dot(n));
    w.surface = this._surf(px, pz) || 'dirt';
    const S = SURFACES[w.surface] || SURFACES.dirt;
    // friction circle: cornering uses part of the grip, less is left for drive/braking
    // (this is what steps the rear out when you gas it leaned over on a loose surface)
    const latUse = Math.min(1, Math.abs(Math.tan(this.lean)) / (S.mu * this.P.latGrip));
    w.muS = S.mu;
    w.mu = S.mu * Math.max(0.45, Math.sqrt(Math.max(0, 1 - 0.7 * latUse * latUse)));
    w.crr = S.crr; w.kp = S.kp; w.slide = S.slide;
  }

  /** Contact-patch velocity along the ground tangent. */
  _contactSpeed(w, fh, l) {
    if (!w.contact) return this.vel.dot(fh);
    const t = _v2.copy(fh).addScaledVector(w.normal, -fh.dot(w.normal)).normalize();
    const r = _v3.copy(w.contactPoint).sub(this.pos);
    const vc = _cross(_v1.copy(l).multiplyScalar(this.pitchRate), r).add(this.vel);
    return vc.dot(t);
  }

  /**
   * Semi-implicit wheel solve. Returns new omega and sets w.Fx (tyre force along the ground).
   * T = driving torque on the wheel, I = effective inertia, Tf = friction torque magnitude (brake + rolling).
   */
  _wheel(w, v, T, I, Tf, dt) {
    const omega0 = w.omega;
    let omega;
    if (w.contact && w.N > 1) {
      const Fpk = w.mu * w.N;
      const vden = Math.max(Math.abs(v), 2.5);
      const kp = w.kp;
      const a = (2 * Fpk) / (kp * vden); // initial slope of the curve
      const r = w.r;
      omega = (I * omega0 + dt * (T + r * a * v)) / (I + dt * r * r * a);
      const k1 = (omega * r - v) / vden;
      if (Math.abs(k1) > kp) {
        // saturated: explicit with the sliding force at the current slip
        const k0 = (omega0 * r - v) / vden;
        const F = Fpk * tyreCurve(Math.abs(k0) > kp ? k0 : Math.sign(k1) * kp * 1.0001, kp, w.slide);
        omega = omega0 + (dt * (T - r * F)) / I;
      }
    } else {
      omega = omega0 + (dt * T) / I;
    }
    // brakes / rolling resistance (friction: can hold the wheel at zero)
    const dw = (dt * Tf) / I;
    w.locked = false;
    if (Math.abs(omega) <= dw) { omega = 0; w.locked = Tf > 30; }
    else omega -= Math.sign(omega) * dw;
    // final tyre force for the chassis
    if (w.contact && w.N > 1) {
      const vden = Math.max(Math.abs(v), 2.5);
      w.kappa = (omega * w.r - v) / vden;
      w.Fx = w.mu * w.N * tyreCurve(w.kappa, w.kp, w.slide);
    } else { w.kappa = 0; w.Fx = 0; }
    w.domega = (omega - omega0) / dt;
    w.omega = omega;
    w.angle -= omega * dt;
    return omega;
  }

  _drivetrain(dt, f, u, l, fh) {
    const inp = this.input, eng = this.engine, c = this.c, P = this.P;
    const rear = this.rear, front = this.front;
    if (this._shiftT > 0) this._shiftT = Math.max(0, this._shiftT - dt);
    if (this._blipT > 0) this._blipT = Math.max(0, this._blipT - dt);
    if (this._syncT > 0 && this._shiftT <= 0) this._syncT = Math.max(0, this._syncT - dt);
    // arcade: twist the throttle in neutral at a standstill → it clicks into 1st
    if (P.autoFirst && this.gear === 0 && eng.running && inp.throttle > 0.25 && this.speed < 2.5 && this.config.autoClutch) this.setGear(1);
    const Gr = this.G;
    const eff = this.tr.efficiency;

    // clutch engagement: lever (friction zone 0.22..0.82) and auto-clutch
    const lever = clamp(inp.clutch, 0, 1);
    let e = 1 - smoothstep(0.22, 0.82, lever);
    const idle = eng.idleRpm;
    if (this.config.autoClutch && Gr > 0) {
      if (this._acEngaged && (eng.rpm < idle + 80 || !eng.running)) this._acEngaged = false;
      let ea = this._acEngaged ? 1 : smoothstep(idle + 300, idle + 2600, eng.rpm) * (eng.running ? 1 : 0);
      // rolling in gear: engage from the wheel side too (engine braking, no free-wheeling)
      const wheelRpm = (Gr * rear.omega * 30) / Math.PI;
      if (eng.running) ea = Math.max(ea, smoothstep(idle + 450, idle + 1500, wheelRpm));
      if (!this._acEngaged && this.locked && eng.rpm > idle + 400) this._acEngaged = true;
      // never let it stall: slip the clutch when the engine is dragged under idle
      if (eng.running) ea *= smoothstep(eng.p.stallRpm + 60, idle - 50, eng.rpm) * 0.85 + 0.15 * (eng.rpm > idle ? 1 : 0);
      e = Math.min(e, ea);
    }
    this.engagement = e;
    let thr = this._shiftT > 0 && !(this._blipT > 0) ? 0 : inp.throttle;
    // auto-blip on a down-shift: lift the revs to the new gear's speed
    if (this._blipT > 0 && eng.running && eng.rpm < this.rpmInGear(this.gear) - 150) thr = Math.max(thr, 0.7);
    const wheelieA = this.config.autoBalance && P.wheelieHold > 0;
    const bal = this.balanceAngle;
    if (wheelieA && rear.contact && !front.contact) thr *= 1 - smoothstep(bal - 0.3 * P.wheelieHold, bal - 0.02, this.wheelieAngle);
    if (rear.contact && rear.kappa > P.tcSlip) thr *= Math.max(0.1, 1 - (rear.kappa - P.tcSlip) * 3);
    const Tcap = e * 1.7 * eng.p.peakTorque * (this._syncT > 0 ? 3.0 : 1);

    const vR = this._contactSpeed(rear, fh, l);
    const vF = this._contactSpeed(front, fh, l);
    let fb = clamp(inp.frontBrake, 0, 1);
    let rb = clamp(inp.rearBrake, 0, 1);
    // wheelie assist: dab the rear brake near the balance point (as a rider would)
    if (wheelieA && rear.contact && !front.contact) rb = Math.max(rb, smoothstep(bal - 0.18, bal + 0.06, this.wheelieAngle));
    // rider assists: ease the front brake in a big stoppie
    if (P.abs && rear.contact === false && front.contact) fb *= 1 - smoothstep(0.1, 0.3, -this.wheelieAngle);
    let TbF = fb * c.frontBrakeMax;
    // cornering ABS: never more brake torque than the (lean-reduced) tyre grip can take
    if (P.abs && front.contact) TbF = Math.min(TbF, 0.97 * front.mu * front.N * front.r + 20);
    const TfR = rb * c.rearBrakeMax + (rear.contact ? rear.crr * rear.N * rear.r : 2);
    const TfF = TbF + (front.contact ? front.crr * front.N * front.r : 2);

    // front wheel: free
    this._wheel(front, vF, 0, front.inertia, TfF, dt);

    const wE0 = eng.omega;
    if (Gr <= 0 || e < 0.005 || Tcap < 0.5) {
      this.locked = false;
      eng.step(dt, { throttle: thr, loadTorque: 0 });
      this._wheel(rear, vR, 0, rear.inertia, TfR, dt);
    } else {
      const Te = eng.netTorque(thr);
      const slip0 = eng.omega - Gr * rear.omega;
      let done = false;
      if (this.locked || Math.abs(slip0) < 6) {
        // try locked: engine + wheel as one inertia
        const Ieff = rear.inertia + Gr * Gr * eng.inertia;
        const save = { omega: rear.omega, angle: rear.angle, Fx: rear.Fx, kappa: rear.kappa, domega: rear.domega, locked: rear.locked };
        // keep the engine on the wheel speed exactly (absorb any residual slip)
        rear.omega = eng.omega / Gr;
        const w1 = this._wheel(rear, vR, Gr * Te * eff, Ieff, TfR, dt);
        const wE1 = Gr * w1;
        const Tc = Te - (eng.inertia * (wE1 - eng.omega)) / dt;
        if (Math.abs(Tc) <= Tcap) {
          eng.step(dt, { throttle: thr, loadTorque: Tc });
          this.locked = true;
          done = true;
        } else {
          Object.assign(rear, save);
          this.locked = false;
        }
      }
      if (!done) {
        const Tc = Tcap * Math.sign(slip0 || 1) * (Math.abs(slip0) < 1 ? Math.abs(slip0) : 1);
        eng.step(dt, { throttle: thr, loadTorque: Tc });
        let Tw = Gr * Tc * (Tc > 0 ? eff : 1 / eff);
        // shift shock: the dogs slam the flywheel onto the new ratio; what the tyre can't take
        // is lost in the chain/cush drive (crisp rpm drop without a silly wheelspin)
        if (this._syncT > 0 && rear.contact) { const lim = rear.mu * rear.N * rear.r * 1.1 + 30; Tw = clamp(Tw, -lim, lim); }
        this._wheel(rear, vR, Tw, rear.inertia, TfR, dt);
        const slip1 = eng.omega - Gr * rear.omega;
        if (Math.sign(slip1) !== Math.sign(slip0) || Math.abs(slip1) < 2) this.locked = true;
      }
    }
    this._dOmegaE = (eng.omega - wE0) / dt;
    this.clutchSlipRpm = Gr > 0 ? Math.abs(eng.omega - Gr * rear.omega) * 30 / Math.PI : 0;
    this.limiter = eng.limiter;

    // skid detection for sound/effects
    const skid = (rear.contact && (rear.locked || rear.kappa < -0.35) && Math.abs(vR) > 2) || (front.contact && front.locked && Math.abs(vF) > 2) || (rear.contact && Math.abs(this.drift) > 0.25 && this.speed > 3);
    if (skid && !this._skidding) this._event({ type: 'skid' }, []);
    this._skidding = skid;
  }

  _lateral(dt, fh, Nsum, muN, grounded) {
    const c = this.c, inp = this.input, P = this.P;
    const u = this.vel.dot(fh);
    const au = Math.abs(u);
    const mu = Nsum > 1 ? muN / Nsum : 0.8;
    const muLat = mu * P.latGrip;
    const w = smoothstep(1.0, 4.5, au);
    const kKin = (Math.tan(c.maxLock) * Math.cos(c.rake)) / c.wheelbase; // tightest path curvature (full lock)
    const protect = P.protect && this.config.autoBalance;

    // lateral grip capacity (horizontal accel), after drive/brake forces take their share
    const Fx = Math.abs(this.rear.Fx) + Math.abs(this.front.Fx);
    const capF = muLat * Nsum * Math.cos(this.lean);
    const share = Math.sqrt(Math.max(P.minShare * P.minShare, 1 - (Fx / Math.max(1, capF)) ** 2));
    const aCap = grounded ? (capF * share) / c.mass : 0;
    if (grounded) this._aCapF += (aCap - this._aCapF) * Math.min(1, dt * 5); // smoothed (bumps)

    // ── rider controller: input → demanded lateral accel → balance lean ──
    const inLean = clamp(inp.lean, -1, 1);
    let aR, deltaLow; // aR: lateral accel to the RIGHT (m/s²), deltaLow: bars (+ = left)
    if (inp.curvature != null) {
      const k = inp.curvature;
      aR = -k * u * Math.abs(u);
      deltaLow = Math.atan(k * c.wheelbase);
    } else {
      let aMax = Math.min(G * Math.tan(P.leanMax), muLat * G * P.margin, u * u * kKin + 0.05, au * P.maxYawRate + 0.05);
      if (protect) aMax = Math.min(aMax, Math.max(1.5, this._aCapF * 0.97));
      aR = inLean * aMax;
      deltaLow = -inLean * c.maxLock;
    }
    deltaLow = clamp(deltaLow, -c.maxLock, c.maxLock);
    this._dLow += (deltaLow - this._dLow) * Math.min(1, dt * 7);

    let phiT, wn = P.leanWn, zeta = 1.0;
    if (grounded) {
      phiT = clamp(Math.atan(aR / G), -P.leanMax, P.leanMax);
      if (protect && this.overload > 1) phiT = clamp(phiT, -Math.atan(this._aCapF / G), Math.atan(this._aCapF / G));
      // stopped: the rider's left foot goes down — the bike rests on it
      if (this.rear.contact) phiT += (-0.07 - phiT) * (1 - smoothstep(0.15, 0.7, au));
    } else if (this.config.autoBalance) {
      phiT = inLean * 0.15; wn = 2.6;        // stays level in the air (small whip)
    } else {
      phiT = this.lean + inLean * 0.12; wn = 2.0;
    }
    this.leanTarget = phiT;
    this.leanRate += (wn * wn * (phiT - this.lean) - 2 * zeta * wn * this.leanRate) * dt;
    this.leanRate = clamp(this.leanRate, -3, 3);
    this.lean += this.leanRate * dt;
    if (P.protect) this.lean = clamp(this.lean, -1.0, 1.0);

    // ── yaw / path ──
    let r;
    const lh = _a.lh.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (grounded) {
      const rLean = ((-G * Math.tan(this.lean)) / Math.max(au, 0.6)) * Math.sign(u || 1);
      const rKin = (u * Math.tan(this._dLow) * Math.cos(c.rake)) / c.wheelbase;
      const rDem = w * rLean + (1 - w) * rKin;
      const aReq = Math.abs(u * rDem);
      this.overload = aReq / Math.max(0.3, aCap);
      r = rDem;
      if (this.overload > 1 && au > 1) r = rDem / this.overload; // runs wide: path limited by grip
      // power slide: rear-wheel thrust along the stepped-out chassis bends the path
      r += (P.driftTurn * this.rear.Fx * Math.sin(this.drift)) / (c.mass * Math.max(au, 2.5));
      // handlebar angle: kinematic + countersteer transient + opposite lock in a slide
      const dKin = Math.atan((r * c.wheelbase) / (Math.max(au, 0.5) * Math.cos(c.rake)));
      const cs = clamp((this.leanTarget - this.lean) * 0.25, -0.08, 0.08) / (1 + au / 12);
      const target = w * (dKin + cs - this.drift * 0.8) + (1 - w) * this._dLow;
      this.steer += (clamp(target, -c.maxLock, c.maxLock) - this.steer) * Math.min(1, dt * 14);
      // slide metric (m/s of sideways scrub) + front wash-out (sim / extreme sport)
      const slideV = this.overload > 1 ? (this.overload - 1) * au * 0.5 : 0;
      if (this.overload > P.washout && au > 8 && Math.abs(this.lean) > 0.45) this._washT += dt;
      else this._washT = Math.max(0, this._washT - dt * 2);
      if (this._washT > (P.protect ? 0.6 : 0.35)) { this._crash('Lost the front — lowside'); return; }
      this.lateralSlip = slideV;
    } else {
      // in the air: keep spinning slowly, rider can whip/scrub the bike a little
      const rT = -inLean * P.airYaw * (inp.curvature != null ? 0 : 1);
      r = this.yawRate + (rT - this.yawRate) * Math.min(1, dt * 2.5);
      this.steer += (-inLean * 0.15 - this.steer) * Math.min(1, dt * 3);
      this.overload = 0; this._washT = 0; this.lateralSlip = 0;
    }
    this.yawRate = r;
    this.yaw += r * dt;
    if (grounded) {
      // the tyres carry the velocity round with the path (no speed lost to "projection")
      const a = r * dt, ca = Math.cos(a), sa = Math.sin(a);
      const vx = this.vel.x, vz = this.vel.z;
      this.vel.x = vx * ca + vz * sa;
      this.vel.z = -vx * sa + vz * ca;
      // residual sideways velocity (slopes, landings, impacts): removed within the grip left
      lh.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const vLat = this.vel.dot(lh);
      const aLeft = Math.max(0.3 * aCap, aCap - Math.abs(u * r));
      const dvMax = aLeft * dt;
      const dv = clamp(vLat, -dvMax, dvMax);
      this.vel.addScaledVector(lh, -dv);
      this.lateralSlip = Math.max(this.lateralSlip, Math.abs(vLat - dv));
      if (this.lateralSlip > 0.25) this.slideT += dt; else this.slideT = Math.max(0, this.slideT - dt * 2);
    }

    // ── drift: the rear steps out under power on a loose surface / when locked ──
    let bT = 0;
    const kr = this.rear.kappa;
    if (grounded && au > 2.5 && this.rear.contact) {
      const turn = clamp(this.lean / 0.35, -1, 1);
      const spin = smoothstep(this.rear.kp * 1.15, this.rear.kp + 0.35, kr);
      bT = -turn * spin * P.driftMax;
      if (this.rear.locked || kr < -0.35) bT = clamp(-inLean * 0.6 - Math.sign(this.lean) * 0.25 * Math.abs(turn), -1, 1) * P.driftMax * 0.75;
      bT += -Math.sign(this.lean) * clamp(this.lateralSlip * 0.06, 0, 0.15);
      bT *= smoothstep(2.5, 5, au);
    }
    const kd = !grounded ? 1.0 : Math.abs(bT) > Math.abs(this.drift) ? 3.0 : P.driftRecover;
    this.drift += (bT - this.drift) * Math.min(1, dt * kd);
    if (!P.protect && Math.abs(this.drift) > 1.05) this._crash('Spun out');
  }

  _crash(reason) {
    if (this.crashed) return;
    this.crashed = true;
    this.crashReason = reason;
    this.crashT = 0;
    this._crashSide = this.lean !== 0 ? Math.sign(this.lean) : 1;
    this._crashLean0 = this.lean;
    const info = { reason, speed: this.speed, assist: this._assistName };
    this._event({ type: 'crash', ...info }, [reason, info]);
    if (this.engine.running && !this.P.keepEngine) this.engine.stop();
    this.gear = 0; this._shiftT = 0; this._blipT = 0;
    this.locked = false;
    this.drift *= 0.5;
    if (this._wh) this._wh.on = false;
    if (this._st) this._st.on = false;
    if (this._dr) this._dr.on = false;
  }

  /** True once the bike has slid to a stop (or ~1.5 s passed): good moment to recover()/respawn. */
  get canRecover() { return this.crashed && (this.crashT > 1.5 || (this.crashT > 0.6 && this.speed < 0.5)); }

  _crashStep(dt) {
    // simple slide-to-a-stop: bike falls onto its side and slides on the ground
    this.crashT += dt;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.01) {
      const dec = Math.min(sp, 6.5 * dt);
      this.vel.x -= (this.vel.x / sp) * dec;
      this.vel.z -= (this.vel.z / sp) * dec;
    }
    this.vel.y = 0;
    this.pos.addScaledVector(this.vel, dt);
    const target = this._crashSide * 1.3;
    this.lean += (target - this.lean) * Math.min(1, dt * 5);
    this.pitch += (this.groundPitch - this.pitch) * Math.min(1, dt * 5);
    this.pitchRate = 0; this.leanRate = 0; this.yawRate *= Math.exp(-dt * 2);
    this.yaw += this.yawRate * dt;
    this.drift *= Math.exp(-dt * 2);
    // keep the CoM above ground (lying bike)
    const f = _a.f, u = _a.u, l = _a.l;
    this._axes(f, u, l);
    const root = this._root(_a.root, f, u);
    const h = this._h(root.x, root.z);
    this.pos.y += (h - root.y) * Math.min(1, dt * 10);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.forwardSpeed = this.speed;
    this.grounded = true;
    for (const w of this.wheels) { w.omega *= Math.exp(-dt * 0.8); w.angle -= w.omega * dt; w.contact = false; w.Fx = 0; w.kappa = 0; }
    this.engine.step(dt, { throttle: 0 });
    this.steer += (this._crashSide * -0.5 - this.steer) * Math.min(1, dt * 4);
  }

  // ───────────────────────────── outputs ─────────────────────────────
  /** Contract state snapshot (the same object is reused every call). */
  get state() {
    const s = this._state;
    s.pos = this.pos; s.vel = this.vel;
    s.yaw = this.yaw; s.visualYaw = this.yaw + this.drift; s.yawRate = this.yawRate;
    s.lean = this.lean; s.pitch = this.pitch;
    s.speed = this.speed; s.forwardSpeed = this.forwardSpeed;
    s.gear = this.gear; s.rpm = this.engine.rpm; s.limiter = this.limiter;
    s.airborne = !this.grounded && !this.crashed; s.airTime = this.airTime;
    s.wheelieAngle = this.wheelieAngle; s.drift = this.drift;
    s.crashed = this.crashed; s.crashReason = this.crashReason; s.canRecover = this.canRecover;
    s.onGround.front = this.front.contact; s.onGround.rear = this.rear.contact;
    s.slip.front = this.slipFront; s.slip.rear = this.slipRear;
    s.surface = this.surface; s.assist = this._assistName;
    s.wheelie = !!this._wh?.on; s.stoppie = !!this._st?.on; s.drifting = !!this._dr?.on;
    s.shiftLight = this.engine.running && this.gear > 0 && this.gear < this.tr.gears && this.engine.rpm > this.engine.redlineRpm - 350;
    return s;
  }

  /** State object for BikeModel.pose(). */
  poseState(out = {}) {
    const c = this.c, eng = this.engine;
    out.steer = this.steer;
    out.frontTravel = (this.front.s - this.front.rest) / Math.cos(c.rake);
    out.rearTravel = this.rear.s - this.rear.rest;
    out.frontWheelAngle = this.front.angle;
    out.rearWheelAngle = this.rear.angle;
    out.crankAngle = eng.crankAngle;
    out.rpm = eng.rpm;
    out.throttle = this.input.throttle;
    out.clutch = clamp(Math.max(this.input.clutch, 1 - this.engagement), 0, 1);
    out.frontBrake = this.input.frontBrake;
    out.rearBrake = this.input.rearBrake;
    out.gear = this.gear;
    out.kick = eng.kick || 0;
    out.sidestand = 0;
    out.speed = this.speed;
    return out;
  }

  /**
   * World transform of the BikeModel root (includes lean about the tyre contact
   * line and the visual drift angle).
   * @param {THREE.Object3D} obj
   */
  applyToRoot(obj) {
    const f = _a.f, u = _a.u, l = _a.l;
    this._axes(f, u, l);
    const root = this._root(_a.root, f, u);
    // physics orientation (yaw · pitch)
    const qUp = _q1.setFromRotationMatrix(_m1.makeBasis(f, u, _v1.crossVectors(f, u)));
    // drift: rotate about the vertical through the CoM
    const qD = _q2.setFromAxisAngle(Y_UP, this.drift);
    const R = _a.R.copy(root).sub(this.pos).applyQuaternion(qD).add(this.pos);
    const Q = _a.Q.copy(qD).multiply(qUp);
    // lean about the line through the tyre-profile centres
    const pr = _a.pr.set(this.rear.x, this.rear.profile, 0);
    const pf = _a.pf.set(this.front.x, this.front.profile, 0);
    // (in root-local coords the contact line at rest is y = 0; use the current wheel bottoms)
    pr.y += this.rear.s - this.rear.rest; pf.y += this.front.s - this.front.rest;
    pr.applyQuaternion(Q).add(R); pf.applyQuaternion(Q).add(R);
    const axis = _v2.copy(pf).sub(pr).normalize();
    const qL = _q2.setFromAxisAngle(axis, this.lean);
    R.sub(pr).applyQuaternion(qL).add(pr);
    Q.premultiply(qL);
    obj.position.copy(R);
    obj.quaternion.copy(Q);
    obj.updateMatrixWorld(true);
  }

  /** Heading of the visual bike (yaw + drift). */
  get visualYaw() { return this.yaw + this.drift; }
}

// scratch vectors (module-level, single-threaded)
const _a = {
  f: new THREE.Vector3(), u: new THREE.Vector3(), l: new THREE.Vector3(), fh: new THREE.Vector3(), lh: new THREE.Vector3(),
  root: new THREE.Vector3(), force: new THREE.Vector3(), E: new THREE.Vector3(), bp: new THREE.Vector3(),
  R: new THREE.Vector3(), Q: new THREE.Quaternion(), ng: new THREE.Vector3(), pr: new THREE.Vector3(), pf: new THREE.Vector3(),
};
function _cross(a, b) { return a.cross(b); }
