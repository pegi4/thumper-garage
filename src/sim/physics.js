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
//    and massless wheels. Wheel contact (bike/contact.js) = ball vs. the analytic
//    height function: the suspension sees the raw profile, the force direction
//    comes from a tyre-footprint envelope with a clamped step tilt (Easy/Normal),
//    so wheels roll UP logs/steps instead of being shoved back.
//  • Steering (Easy/Normal, bike/arcade.js): YAW-FIRST arcade controller — the
//    input asks for a yaw rate (speed-scheduled, grip-limited), the lean follows
//    the path; slides are progressive, low speed is kinematic with a pivot and a
//    paddle-back reverse. Sim keeps the physical rider controller (_lateral).
//  • Props (bike/collide.js, PropCollider): 2D shape solver — depenetrate along
//    the contact normal, keep the tangential speed, crash only on the NORMAL speed
//    (Easy never: a bobble), so glancing contact slides you off instead of snagging.
//  • Fixed 480 Hz step with render interpolation: applyToRoot(obj, alpha) and
//    rpos/ryaw are the pose at (now − 1 substep), so the rendered bike and the
//    chase camera never jitter with the frame-to-substep remainder. The drivetrain
//    and engine (the crank the sound is made from) are never interpolated.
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
//   new BikePhysics({ geometry, specs, engine, ground, assist = 'arcade' })
//   ground: { height(x,z) | heightAt(x,z), surface?(x,z), queryProps?|props?|obstacles|collide?(x,z,r) }
//   reset({ position, heading, speed = 0 })   (legacy: reset(vec3, heading, {speed}))
//   respawn({x,y,z,heading}, { speed, gear })  rolling respawn (engine side untouched)
//   recover()                                  pick the bike up where it lies
//   step(dt)  alpha  applyToRoot(obj, alpha)  setGear(g)  shiftUp()  shiftDown()
//   input { throttle, frontBrake, rearBrake, lean (= steer, + right), pitch, clutch, curvature }
//   config { assist: 'arcade'|'sport'|'sim' (aliases easy|normal), autoClutch, autoBalance }; setAssist(name)
//   state → { pos, vel, yaw, lean, pitch, speed, gear, rpm, airborne, wheelieAngle,
//             crashed, onGround:{front,rear}, slip:{front,rear}, surface, drift, … }
//   on(name, fn) / off(name, fn) events (emitted after each step()):
//     'shift'(gear, from) 'neutral'() 'shiftDenied'(gear) 'land'(impactSpeed, info)
//     'airborne'() 'crash'(reason, info) 'wheelie'('start'|'end', info)
//     'stoppie'('start'|'end', info) 'drift'('start'|'end', info) 'skid'() 'scrape'()
//     'contact'({kind, id, vn, vt, soft, speedKept}) (prop contact; replaces the old 'bump')
//   takeEvents() → [{type, …}] (same events as objects, for polling code)
//
// Coordinates: ARCHITECTURE.md (+X forward, +Y up, +Z right). Root origin of the
// BikeModel = ground point under the rear axle in the rest pose. yaw + = left,
// lean + = right, pitch + = nose up.
// ─────────────────────────────────────────────────────────────────────────────
import { autoGear } from './auto-drive.js';
import * as THREE from 'three';
import { ShiftPedal } from '../core/shift-pedal.js';
import { chassisParams, transmissionParams, characterParams } from './params.js';
import { clamp, smoothstep } from './noise.js';
import { installDrivetrain, tyreCurve } from './bike/drivetrain.js';
import { installContact } from './bike/contact.js';
import { installArcade } from './bike/arcade.js';
import { PropCollider } from './bike/collide.js';

export { tyreCurve };

const G = 9.81;
// Rebound damping of the skid plate on the arcade presets, N s/m. Without it a steep
// jump face landed on the plate like a trampoline and threw the bike 9-17 m up.
// Only faster than 3.5 m/s, so whoops keep their light skip.
const BASH = 12000;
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
 * Assist presets (settings keys kept for storage compatibility):
 *   arcade = EASY (default): yaw-first steering τr 0.07 s, can't fall from steering/braking, prop hits
 *            bobble instead of crashing, tyre envelope on, compressed surface grip, linked brakes + ABS,
 *            reverse/pivot, 60 % of the engine braking reaches the chassis (the engine sound is unchanged).
 *            stepRise/crestStick: trail-edge lips don't launch the bike; slipAround: throttle held nose-
 *            first into a trunk/rock slides the bike round it (never pinned); sideBias: off-centre hits
 *            on round props push the bike sideways past them (side-swipe); minShare 0.85: braking
 *            while turned widens the line but steering keeps most of the grip.
 *   sport  = NORMAL: yaw-first τr 0.10 s, real grip table, ABS, half envelope, crash on a head-on
 *            prop hit > 7 m/s or a huge overload held > 0.5 s; slipAround 1.2 m/s, sideBias 0.35.
 *   sim    = SIM: today's physical rider controller (roll loop), raw contact, crash > 4 m/s.
 */
export const ASSISTS = {
  arcade: {
    controller: 'arcade', tauR: 0.07, kA: 1.0, rCap: 1.05, slideMax: 22 * DEG, slideRecover: 3.2,
    // rollWn: roll quickness (rad/s, × character.roll); berm: share of a banked turn's support the rider
    // can use; powerSlide / brakeSlide: how far the rear steps out on the gas / on the rear brake while
    // steering; slideHold: share of a power slide kept with the bars straight; brakeTurn: extra turn while backing it in; hookUp: share of a slide that ends up as heading
    rollWn: 21, berm: 1, powerSlide: 27 * DEG, brakeSlide: 36 * DEG, brakeTurn: 0.75, hookUp: 0.2, brakeLock: true, slideHold: 0.1,
    // whip: sideways / laid-over angle a held steer gives in the air; whipReturn: 1 = always straight for the landing
    whip: 38 * DEG, whipLean: 34 * DEG, whipReturn: 1,
    preload: 1.35,          // m/s of extra take-off speed from a loaded lip (body forward, then back)
    compress: true, envelope: 1, stepPush: 1.2, stepRise: 0.25, crestStick: 0.8, slipAround: 1.6, sideBias: 0.6, squareSwipe: true, engineBrakeShare: 0.6, engineBrakeMax: 0.45, linked: true, reverse: true, reverseMax: 1.6,
    // trail assist (trail-assist.js + bike/arcade.js): tops a turn the rider makes TOWARD the trail line
    // up by ≤ taCap·rMax, holds ≤ taGrip more grip paid in speed (taScrub). Keys only: a stick already
    // steers proportionally and pad riders were inside every target without it — with it (taPad 1 / 0.4)
    // their off-track rejoin got 0.1–0.15 s slower in the browser harness, so taPad = 0
    trailAssist: 1, legPush: 420, taCap: 0.6, taGrip: 0.25, taScrub: 1, taPad: 0,
    // late release of a held key (bike/arcade.js _lateRelease): taTrim = share of the turn eased off, for taLate s
    // after a key that was steering toward a line more than taFollow rad away has brought the bike past it
    taTrim: 0.65, taLate: 0.5, taFollow: 0.16,
    // a head-on hit above headOnVn (m/s square on) still throws the rider: 60 km/h into a trunk is a crash
    propCrashVn: Infinity, headOnVn: 16.5, bobbleVn: 7, softCrashVn: Infinity, washHold: Infinity,
    autoClutch: true, autoBalance: true,
    latGrip: 1.25,          // knobblies dig in: lateral μ multiplier
    leanMax: 45 * DEG,      // most the rider controller will ever lean
    margin: 0.92,           // (physical controller) fraction of the static grip the controller asks for
    protect: true,          // stand the bike up to what the grip supports (no lowsides)
    minShare: 0.85,         // lateral grip left at full braking/drive (friction circle floor; Easy: steering keeps priority —
                            // r2: 0.7 made a full-throttle turn 50 % wider than a coasting one, "it won't turn")
    leanWn: 6.5,            // (physical controller) roll loop natural frequency (rad/s)
    maxYawRate: 1.35,       // (physical controller) full input never asks for more than this (rad/s)
    abs: true, autoFirst: true, shiftProtect: true, blip: true, keepEngine: true,
    tcSlip: 0.7,            // traction control: lets the rear step out, stops endless burnouts
    riderPitch: 780,        // body-English torque on the ground (Nm)
    // air control: the rider's body asks for a pitch RATE (airRate rad/s at full input, at most
    // airPitch Nm), tapering to nothing at airMaxUp / airMaxDn relative to the landing slope;
    // takeoffRate = pitch rate the legs let through off a lip (the rest is soaked up in ~0.15 s);
    // airLimit = how hard the assist stops the bike rotating past the limits
    airPitch: 320, airRate: 1.3, airMaxUp: 0.6, airMaxDn: 0.5, takeoffRate: 0.6, airLimit: 1, airAssist: 0.8, airYaw: 0.45,
    loopHold: Infinity,     // a wheelie past the loop-out angle must be held this long (s) to go over (Easy: never)
    wheelieHold: 1.0,       // balance-point wheelie assist strength
    endoHold: 1.0,          // rider throws his weight back when the rear kicks up (logs, steps)
    driftMax: 0.38, driftTurn: 0.8, driftRecover: 3.2,
    // landings: only a nose-first hit above noseImpact crashes in Easy
    crashImpact: Infinity, noseImpact: 13, noseCrash: -0.95, overBars: -1.15, loopLand: Infinity, landLean: Infinity, washout: Infinity,
  },
  sport: {
    controller: 'arcade', tauR: 0.10, kA: 0.95, rCap: 1.05, slideMax: 30 * DEG, slideRecover: 2.5,
    rollWn: 17, berm: 0.9, powerSlide: 34 * DEG, brakeSlide: 42 * DEG, brakeTurn: 0.6, hookUp: 0.4, brakeLock: true,
    whip: 46 * DEG, whipLean: 40 * DEG, whipReturn: 0.75, preload: 1.5, legPush: 340,
    compress: false, envelope: 0.5, stepPush: 2.0, stepRise: 0, slipAround: 1.2, sideBias: 0.35, engineBrakeShare: 1, linked: false, reverse: true, reverseMax: 1.6,
    propCrashVn: 7, bobbleVn: Infinity, softCrashVn: Infinity, washHold: 0.5,
    autoClutch: true, autoBalance: true,
    latGrip: 1.1, leanMax: 45 * DEG, margin: 0.96, protect: true, minShare: 0.35, leanWn: 6.0, maxYawRate: 1.45,
    abs: true, autoFirst: false, shiftProtect: false, blip: true, keepEngine: true, tcSlip: 1.2,
    riderPitch: 700, airPitch: 340, airRate: 1.5, airMaxUp: 0.75, airMaxDn: 0.6, takeoffRate: 0.9, airLimit: 1, airAssist: 0.3, airYaw: 0.35,
    wheelieHold: 0.45, endoHold: 0.85, loopHold: 0.3,
    driftMax: 0.52, driftTurn: 1.6, driftRecover: 2.6,
    crashImpact: 11.5, noseImpact: 3, noseCrash: -0.8, overBars: -0.95, loopLand: 0.95, landLean: 0.95, washout: 2.2,
  },
  sim: {
    controller: 'physical', envelope: 0, stepPush: Infinity, stepRise: 0, engineBrakeShare: 1, linked: false, reverse: false, compress: false,
    propCrashVn: 4, bobbleVn: Infinity, softCrashVn: 8, washHold: Infinity, slideMax: 60 * DEG,
    autoClutch: false, autoBalance: false,
    latGrip: 1.0, leanMax: 52 * DEG, margin: 1.0, protect: false, minShare: 0.15, leanWn: 5.0, maxYawRate: 1.6,
    abs: false, autoFirst: false, shiftProtect: false, blip: false, keepEngine: false, tcSlip: Infinity,
    riderPitch: 330, airPitch: 300, airRate: 1.7, airMaxUp: 1.0, airMaxDn: 0.8, takeoffRate: 1.4, airLimit: 0, airAssist: 0, airYaw: 0.25,
    wheelieHold: 0, endoHold: 0, loopHold: 0.15,
    driftMax: 0.95, driftTurn: 1.6, driftRecover: 2.0,
    crashImpact: 9.5, noseImpact: 3, noseCrash: -0.65, overBars: -0.85, loopLand: 0.8, landLean: 0.7, washout: 1.4,
  },
};
/** Assist names the UI / PLAN use → preset keys. */
export const ASSIST_ALIASES = { easy: 'arcade', normal: 'sport', arcade: 'arcade', sport: 'sport', sim: 'sim' };
/** Easy: surface differences readable but moderate (μ_eff = 0.6 + 0.4·μ), gentler rolling resistance. */
const EASY_CRR = { grass: 0.035, mud: 0.07 };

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

/** Pose snapshot used for render interpolation (prev / cur substep). */
/** drift holds the slide angle plus the whip. */
function makeSnap() { return { pos: new THREE.Vector3(), yaw: 0, pitch: 0, lean: 0, drift: 0, sR: 0, sF: 0, aR: 0, aF: 0, steer: 0 }; }
const lerpA = (a, b, t) => a + (b - a) * t;
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class BikePhysics {
  /**
   * @param {{geometry:object, specs:object, engine:import('./engine-sim.js').EngineSim, ground:{height?:Function, heightAt?:Function, surface?:Function, collide?:Function}}} o
   */
  constructor({ geometry, specs, engine, ground, assist = 'arcade' }) {
    this.geo = geometry;
    this.specs = specs;
    this._moped = (this.specs?.engine?.power_hp ?? 99) < 5; // the rider helps with his feet on a climb (legPush)
    this.legs = 0;
    this.engine = engine;
    this.ground = ground;
    const c = (this.c = chassisParams(specs, geometry));
    this.tr = transmissionParams(specs);
    this._shiftPedal = ShiftPedal.forBike(specs?.id);
    this.character = characterParams(specs);
    this.collider = new PropCollider().build(ground);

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
        name, x, r, travel, rest, k, Nstatic: N, Nq: N,
        cComp: 2 * c.damping.compression * Math.sqrt(k * mc), cReb: 2 * c.damping.rebound * Math.sqrt(k * mc),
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

    // collision body (capsule along the heading through the CoM): rear axle … front tyre
    this.body = { r: 0.32, rear: Math.max(0.3, c.cgX - rx), front: Math.max(0.3, fx - c.cgX + 0.12) };
    // input (lean = steer, + = right; `steer` is an alias)
    this.input = {
      throttle: 0, frontBrake: 0, rearBrake: 0, lean: 0, pitch: 0, clutch: 0, curvature: null,
      get steer() { return this.lean; }, set steer(v) { this.lean = v; },
    };
    this.config = { assist: 'arcade', autoClutch: true, autoBalance: true };
    this._surfCache = new Map();
    this.setAssist(assist);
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
    this.engagement = this.tr.auto2 ? 0 : 1;               // clutch engagement 0..1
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
    this._dLow = 0; this._lrDir = 0; this._lrFollow = false; this._lrT = 0; // (arcade.js _lateRelease)
    this._wh = null; this._st = null; this._dr = null; // wheelie / stoppie / drift trackers
    // arcade controller state
    this.whip = 0; this._whipV = 0; this._ttg = -1; this._bank = 0; this._bankN = 0; this._hook = 0; this._brakeSlide = false;
    this._load = 0; this._push = 0; this._pushT = 0; this._lie = 0;
    this._rF = 0; this._pivot = 0; this._uSlow = 0; this._cYaw = 0; this._bobT = 0; this._jumpZone = true; this._slipHold = 0;
    this.reversing = false; this._revT = 0;
    this.contact = null;              // last prop contact {kind, id, vn, vt, soft, t}
    this._contactEvT = new Map();
    this._scrape = 0;                 // prop contact intensity (decays), for sound/rumble
    this._lAxis = new THREE.Vector3(0, 0, 1);
    // render interpolation
    this._prev = makeSnap(); this._cur = makeSnap();
    this.alpha = 1;
    this.rpos = new THREE.Vector3(); this.ryaw = 0;
    this._state = { onGround: { front: false, rear: false }, slip: { front: 0, rear: 0 }, contact: null, track: null, front: null, rear: null, tr: null };
    this.reset(new THREE.Vector3(0, 0, 0), 0);
  }

  // ───────────────────────────── config ─────────────────────────────
  /** Apply an assist preset ('arcade' | 'sport' | 'sim'); also sets autoClutch/autoBalance to its defaults. */
  setAssist(name) {
    name = ASSIST_ALIASES[name] || name;
    if (!ASSISTS[name]) name = 'arcade';
    this.P = ASSISTS[name];
    this._surfCache?.clear();
    this._assistName = name;
    this.config.assist = name;
    this.config.autoClutch = this.P.autoClutch;
    this.config.autoBalance = this.P.autoBalance;
    this.assists = { stoppie: this.P.abs, wheelie: this.P.wheelieHold > 0 };
    return this;
  }
  get assist() { return this._assistName; }
  get autoClutch() { return this.tr.auto2 || this.config.autoClutch; }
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
    if (ev.type === 'shift' || ev.type === 'neutral') this._shiftPedal?.shift(ev.from, ev.gear);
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

  // ───────────────────────────── geometry ─────────────────────────────
  _h(x, z) { const g = this.ground; return g.height ? g.height(x, z) : g.heightAt ? g.heightAt(x, z) : 0; }
  _surf(x, z) {
    const g = this.ground;
    if (g.surface) return g.surface(x, z);
    const t = g.getTrack?.();
    return t?.surfaceAt ? t.surfaceAt(x, z) : 'dirt';
  }
  /** Surface table entry for the current assist (Easy compresses the grip spread). */
  _surfaceProps(name) {
    let S = this._surfCache.get(name);
    if (S) return S;
    const B = this.ground?.surfaces?.[name] || SURFACES[name] || SURFACES.dirt; // a place can bring its own (the forest's wet road)
    S = B;
    if (this.P.compress) S = { ...B, mu: 0.6 + 0.4 * B.mu, crr: EASY_CRR[name] ?? B.crr };
    this._surfCache.set(name, S);
    return S;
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
    this.lean = 0; this.leanRate = 0; this.leanTarget = 0; this.drift = 0; this.steer = 0; this._dLow = 0; this._lrDir = 0; this._lrFollow = false; this._lrT = 0;
    this.crashed = false; this.crashReason = ''; this.crashT = 0; this.slideT = 0; this._washT = 0;
    this.lateralSlip = 0; this.overload = 0;
    this.airTime = 0; this._airStart = null; this._loopT = 0; this._wheelieOff = 0;
    this._wh = this._st = this._dr = null;
    this._aCapF = 9;
    this.whip = 0; this._whipV = 0; this._ttg = -1; this._bank = 0; this._bankN = 0; this._hook = 0; this._brakeSlide = false;
    this._load = 0; this._push = 0; this._pushT = 0; this._lie = 0;
    this._rF = 0; this._pivot = 0; this._uSlow = 0; this._cYaw = 0; this._bobT = 0; this._jumpZone = true; this._slipHold = 0;
    this.reversing = false; this._revT = 0; this._scrape = 0; this.contact = null;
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
      w.omega = speed / w.r; w.domega = 0; w.kappa = 0; w.Fx = 0; w.locked = false; w._gYok = false;
    }
    if (this.tr.auto2) {
      this.gear = speed > 0 ? autoGear(1, speed * 3.6) : 0;
      this.engagement = this.clutchSlipRpm = this.slipRpm = this.loadTorque = 0;
    }
    this.locked = false;
    this._acEngaged = false;
    this._shiftT = 0; this._blipT = 0; this._syncT = 0;
    if (this.engine) this.engine.shiftCut = false;
    this._shiftPedal?.reset();
    this._emitQ = [];
    this.groundPitch = this.pitch; this._gpS = this.pitch;
    this._acc = 0;
    this._snap(this._cur); this._snap(this._prev);
    this.alpha = 1; this.rpos.copy(this.pos); this.ryaw = this.yaw;
  }

  /**
   * Rolling respawn: put the bike at `pose` ({x,y,z,heading} or {position, heading}) moving at
   * `speed` m/s in `gear` (default: 2nd when rolling ≥ 4 m/s, else neutral). The engine keeps
   * running; its revs are matched to the gear so the sound picks up without a jump.
   */
  respawn(pose, { speed = 0, gear = null } = {}) {
    const p = pose?.position || pose || {};
    const heading = pose?.heading ?? 0;
    this.reset(new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0), heading, { speed });
    const g = this.tr.auto2 ? this.gear : gear ?? (speed >= 4 ? Math.min(2, this.tr.gears) : 0);
    this.gear = 0;
    if (g > 0) {
      this.gear = g; this._shiftT = 0; this._syncT = 0; this._blipT = 0;
      const eng = this.engine;
      const om = this.ratioFor(g) * (speed / this.rear.r);
      if (eng && Number.isFinite(om) && eng.running) { eng.omega = Math.max(om, eng.omega || 0); eng.rpm = (eng.omega * 30) / Math.PI; }
      this.locked = !this.tr.auto2; this._acEngaged = !this.tr.auto2;
    }
    return this;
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
    while (this._acc >= H && n < 60) {
      this._snap(this._prev);
      this._substep(H);
      this._acc -= H; n++;
    }
    if (n >= 60) this._acc = 0;
    if (n > 0) this._snap(this._cur);
    this._shiftPedal?.advance(n * H);
    // render pose = lerp(prev, cur, acc/H): the state one substep ago, sampled at the exact
    // frame time — no jitter from the frame-to-substep remainder
    this.alpha = clamp(this._acc / H, 0, 1);
    const a = this.alpha, P0 = this._prev, P1 = this._cur;
    this.rpos.lerpVectors(P0.pos, P1.pos, a);
    this.ryaw = P0.yaw + wrapPi(P1.yaw - P0.yaw) * a;
    this._scrape *= Math.exp(-Math.min(dt, 0.1) * 6);
    this._flush();
  }

  /** Copy the render-relevant pose into a snapshot. */
  _snap(o) {
    o.pos.copy(this.pos); o.yaw = this.yaw; o.pitch = this.pitch; o.lean = this.lean; o.drift = this.drift + this.whip;
    o.sR = this.rear.s; o.sF = this.front.s; o.aR = this.rear.angle; o.aF = this.front.angle; o.steer = this.steer;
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
    this._lAxis = l;
    const arcade = P.controller === 'arcade';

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
      // Easy/Normal: the horizontal share of the normal force from the quasi-static load (bump energy
      // goes into the suspension, not out of the forward speed)
      const env = P.envelope || 0;
      if (env > 0) { const k = env * (w.Nq - w.N); nForce.x += w.normal.x * k; nForce.z += w.normal.z * k; }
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
        // (Easy/Normal: a bash plate does not bounce, a light moped used to be thrown metres up by it)
        let Fn = 120000 * pen - 6000 * Math.min(0, vb.y) - (P.envelope ? BASH : 0) * Math.max(0, vb.y - 3.5);
        Fn = Math.max(0, Fn);
        // skid plate sliding over a crest / log: steel on dirt or wood (Easy/Normal: a smooth bash plate)
        const muB = P.envelope ? 0.1 : 0.3;
        const fr = -Math.sign(vb.dot(fh)) * Math.min(Fn * muB, Math.abs(vb.dot(fh)) * 3000);
        const bf = _v2.set(0, Fn, 0).addScaledVector(fh, fr);
        force.add(bf);
        torqueP += _cross(_v3.copy(bp).sub(this.pos), bf).dot(l);
        if (pen > 0.03 && Math.abs(vb.y) > 2) this._event({ type: 'scrape' }, []);
      }
    }

    // ── gravity (in-plane load grows in a leaned turn), aero, rider ──
    force.y -= c.mass * G * leanLoad;
    // Easy: crest stick — an UNINTENDED take-off (a crest or trail-edge lip, not a jump line or the
    // park) gets extra gravity for its first 0.7 s while the bike is still close to the ground, so it
    // follows the terrain instead of flying 20 m with the bars dead
    if (!anyContact && (P.crestStick || 0) > 0) {
      if (!wasAir) this._jumpZone = this._inJumpZone(this.pos.x, this.pos.z);
      const at = this._airStart ? this.time - this._airStart.t : 0;
      if (!this._jumpZone && at < 0.7 && this.vel.y < 6) {
        const clr = this.pos.y - this._h(this.pos.x, this.pos.z);
        if (clr < 2.2) force.y -= c.mass * G * P.crestStick * (1 - smoothstep(1.4, 2.2, clr));
      }
    }
    // arcade: paddling backwards (reverse)
    if (arcade) { const Fp = this._arcadeForce(dt, fh, anyContact); if (Fp) force.addScaledVector(fh, Fp); }
    // a moped on a wall of a hill: both feet down, the rider pushes along (full gas, walking pace, uphill only)
    if (P.legPush && this._moped && anyContact && inp.throttle > 0.7) {
      const up = smoothstep(0.08, 0.4, this.groundPitch);
      const v = this.vel.dot(fh);
      this.legs = up * smoothstep(-1, 0, v) * (1 - smoothstep(2.2, 4.2, v));
      if (this.legs > 0) force.addScaledVector(fh, P.legPush * this.legs);
    } else this.legs = 0;
    const sp = this.vel.length();
    if (sp > 0.01) {
      const tuck = smoothstep(22, 30, sp) * (inp.throttle > 0.8 ? 1 : 0);
      this.tuck += (tuck - this.tuck) * Math.min(1, dt * 2);
      // body forward with the gas held (K, thumb slid up): chin on the tank. Worth 3 to 4 km/h on the Tomos
      const lie = anyContact && inp.throttle > 0.6 ? clamp(-inp.pitch, 0, 1) * smoothstep(5, 9, sp) : 0;
      this._lie += (lie - this._lie) * Math.min(1, dt * 3);
      force.addScaledVector(this.vel, -0.5 * c.rhoAir * c.cdA * (1 - 0.13 * this.tuck) * (1 - 0.2 * this._lie) * sp);
    }
    // power-slide scrub: a sideways-sliding rear tyre costs speed
    if (anyContact && Math.abs(this.drift) > 0.05 && sp > 1) {
      const scrub = this.rear.N * this.rear.muS * (this._brakeSlide ? 0.9 : 0.35) * Math.abs(Math.sin(this.drift));
      force.addScaledVector(this.vel, -scrub / sp);
    }
    // rider body English: lean back/forward (I/K, ↑/↓ in the air)
    const pin = clamp(inp.pitch, -1, 1);
    if (anyContact) torqueP += pin * P.riderPitch * (1 - 0.6 * this._lie);
    if (P.preload) { const Fp = this._preload(dt, pin, anyContact); if (Fp) force.addScaledVector(u, Fp); }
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
      // (body forward + front brake asks for it: the balance point moves up to ~25°)
      const ask = Math.max(0, -pin) * 0.3;
      torqueP += P.endoHold * (1800 * smoothstep(-0.12 - ask, -0.5 - ask, wa) + 320 * Math.max(0, -this.pitchRate) * smoothstep(-0.05 - ask * 0.6, -0.25 - ask * 0.6, wa));
    }

    // ── integrate translation & pitch ──
    this.vel.addScaledVector(force, dt / c.mass);
    this.pos.addScaledVector(this.vel, dt);
    this.pitchRate += (torqueP / c.pitchInertia) * dt;
    this.pitch += this.pitchRate * dt;

    // ── lean / yaw / lateral grip ──
    if (arcade) this._lateralArcade(dt, fh, Nsum, muN, anyContact);
    else this._lateral(dt, fh, Nsum, muN, anyContact);
    if (this.crashed) return;

    // ── props: 2D shape solver (slide along, crash only on the normal speed) ──
    this._props(dt);
    this._slipAround(null, dt);
    this._unpin(dt);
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
    // smoothed slope (τ 0.3 s): the step absorb's "terrain rises with the hill" allowance — a lip
    // between the two height samples must not count as hill
    this._gpS = this._gpS == null ? this.groundPitch : this._gpS + (this.groundPitch - this._gpS) * Math.min(1, dt / 0.3);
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
        else if (rel < P.noseCrash && !this.rear.contact && impact > (P.noseImpact ?? 3)) this._crash('Nose-dived the landing');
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
  }

  /**
   * Loading the bike for a jump: body forward on the ground squats it (up to 0.4 s), pulling back within a
   * third of a second springs it up. The legs push for 0.1 s while a wheel is still down, so off a lip the
   * bike goes higher and on the flat it hops. Returns the push along the bike's up axis (N).
   */
  _preload(dt, pin, grounded) {
    if (this._pushT > 0) { this._pushT -= dt; return grounded ? this._push : this._push * 0.5; }
    if (pin < -0.5 && grounded) { this._load = Math.min(1, this._load + dt / 0.4); this._loadT = 0; return 0; }
    this._loadT = (this._loadT || 0) + dt;
    if (this._loadT > 0.35) this._load = 0;
    if (pin > 0.4 && this._load > 0.25 && grounded) {
      this._push = (this.c.mass * this.P.preload * this._load) / 0.1; this._pushT = 0.1;
      this._event({ type: 'preload', load: this._load }, [this._load]);
      this._load = 0;
    }
    return 0;
  }

  /**
   * Is (x, z) on a designed jump (tabletop / double / step-up / kicker + its landing) or in the
   * jump park? Uses the world's track description when there is one (else: everywhere is a jump).
   */
  _inJumpZone(x, z) {
    const W = this.ground;
    let RT = this._rt;
    if (RT === undefined) { try { RT = this._rt = typeof W?.getTrack === 'function' ? W.getTrack() : null; } catch (e) { RT = this._rt = null; } }
    if (!RT?.trail?.nearest) return true;
    const R = RT.parkRect;
    if (R && x > R.x0 - 6 && x < R.x1 + 6 && z > R.z0 - 6 && z < R.z1 + 6) return true;
    const q = RT.trail.nearest(x, z, this._jq || (this._jq = {}));
    if (!q) return false;
    if (Math.abs(q.d) > RT.trail.at(RT.hw, q.s) + 3) return false;
    for (const F of RT.features || []) {
      const k = F.kind || F.type;
      if (k !== 'tabletop' && k !== 'double' && k !== 'stepup' && k !== 'kicker' && k !== 'jump' && k !== 'gap') continue;
      const ds = RT.trail.wrapS ? RT.trail.wrapS(q.s - F.s0 + 8) : q.s - F.s0 + 8;
      if (ds >= 0 && ds < (F.len || 20) + 40) return true;
    }
    return false;
  }

  /** Prop contact: depenetrate + reflect (PropCollider), events, crash/bobble by the normal speed. */
  _props(dt) {
    const col = this.collider;
    if (!col || col.mode === 'none') return;
    const sp0 = Math.hypot(this.vel.x, this.vel.z);
    const vx0 = this.vel.x, vz0 = this.vel.z;
    this.body.sideBias = this.P.sideBias || 0;
    this.body.squareSwipe = !!this.P.squareSwipe;
    { const ln = this.input.lean || 0; this.body.steerSide = Math.abs(ln) > 0.15 ? -Math.sign(ln) : 0; } // + = left
    const res = col.resolveBody(this.pos, this.vel, this.yaw, this.body);
    if (!res.hit || res.breakable && !res.vn) { if (res.hit && res.breakable) this._contactEvent(res, sp0, sp0); return; }
    const vn = -res.vn; // approach speed into the prop (≥ 0)
    const P = this.P;
    const crashVn = res.soft ? P.softCrashVn : P.propCrashVn;
    if (vn > crashVn || (!res.soft && Math.max(vn, -(res.vn0 || 0)) > (P.headOnVn ?? Infinity))) {
      this.vel.x = vx0 * 0.3; this.vel.z = vz0 * 0.3;
      this._contactEvent(res, sp0, sp0 * 0.3);
      this._crash(`Hit ${/^[aeiou]/i.test(res.kind || 'x') ? 'an' : 'a'} ${res.kind || 'obstacle'}`, { kind: res.kind, vn });
      return;
    }
    // head-on severity: the approach speed along the TRUE contact normal (Easy's side-swipe bends the
    // normal, so `vn` of a square-on trunk is small although the bike hit it full on)
    const vnHead = Math.max(vn, -(res.vn0 || 0));
    if (Number.isFinite(P.bobbleVn) && !res.soft && vnHead > 3) {
      // Easy: a hit is a bobble — the bike comes out of it along the deflected path at up to −40 % of the
      // speed it went in with (PLAN: −40 % from bobbleVn + 2 m/s; less for a softer knock), a short wobble,
      // no crash. The old ×0.6 on top of the reflection left a head-on tree at 15 % (r3 N3: a dead stop);
      // a bounce straight back stays a bounce.
      const sp1 = Math.hypot(this.vel.x, this.vel.z), tgt = (1 - 0.4 * smoothstep(3, P.bobbleVn + 2, vnHead)) * sp0;
      const fwd1 = sp1 > 1e-3 ? (Math.cos(this.yaw) * this.vel.x - Math.sin(this.yaw) * this.vel.z) / sp1 : -1;
      const k = sp1 > tgt ? tgt / sp1 : fwd1 > 0.3 ? tgt / Math.max(sp1, 1e-3) : 1;
      this.vel.x *= k; this.vel.z *= k;
      if (vnHead > P.bobbleVn) this._bobT = 0.5;
    }
    // the path follows the deflected velocity: turn the heading toward it (the chassis keeps its
    // visual angle through `drift`, so the model doesn't snap), the wheels roll on at the new speed
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.8) {
      const fwd = Math.cos(this.yaw) * this.vel.x - Math.sin(this.yaw) * this.vel.z;
      const hv = Math.atan2(-this.vel.z, this.vel.x);
      let d = wrapPi(hv - this.yaw);
      if (fwd < 0) d = wrapPi(d + Math.PI); // rolling backwards off a head-on hit: keep facing it
      if (Math.abs(d) < 1.3) {
        this.yaw += d;
        this.drift = clamp(this.drift - d, -0.6, 0.6);
        this._rF *= 0.5;
      }
    }
    // Easy / Normal: never pinned nose-first against a trunk / rock with the throttle open — the bike
    // slides round it (side: steer input, else the side of the prop the bike is on, else the last side)
    this._slipAround(res, dt);
    const fh = Math.cos(this.yaw) * this.vel.x - Math.sin(this.yaw) * this.vel.z;
    for (const w of this.wheels) if (Math.abs(w.omega * w.r - fh) > 1) w.omega = fh / w.r;
    this._contactEvent(res, sp0, sp);
  }

  /**
   * Easy / Normal "never pinned": the throttle held nose-first into a trunk / rock / bale turns the
   * bike away from it and shuffles it sideways (the yaw-first controller can't turn at walking pace,
   * and the tyres won't slide sideways), so the drive carries it round the prop. Side: steer input, else the side of the prop
   * the bike is on, else the last side. on contact → arm (0.25 s); every substep → turn while pinned.
   */
  _slipAround(res, dt) {
    if (res) {
      const sa = this.P.slipAround || 0;
      if (!(sa > 0)) return;
      const fx = Math.cos(this.yaw), fz = -Math.sin(this.yaw);
      const nx = res.nx || 0, nz = res.nz || 0;
      if (-(fx * nx + fz * nz) < 0.3) return; // not facing into it
      const lean = this.input.lean || 0; // + = right
      let side;
      if (Math.abs(lean) > 0.15) side = lean > 0 ? -1 : 1;
      else if (this._slipHold > 0 && this._slipSide) side = this._slipSide;
      else { const nl = nx * fz - nz * fx; side = Math.abs(nl) > 0.03 ? Math.sign(nl) : (this._slipSide || 1); } // n · left
      this._slipSide = side; this._slipNx = nx; this._slipNz = nz; this._slipHold = 0.25;
      return;
    }
    if (!(this._slipHold > 0)) return;
    this._slipHold -= dt;
    const sa = this.P.slipAround || 0;
    if (this.reversing || this.crashed || !((this.input.throttle || 0) > 0.3)) return;
    const fx = Math.cos(this.yaw), fz = -Math.sin(this.yaw);
    const into = -(fx * this._slipNx + fz * this._slipNz);
    if (into < 0.2 || fx * this.vel.x + fz * this.vel.z > sa) return;
    // turn away (up to 2 rad/s when square on, easing out as the nose comes free) and shuffle
    // sideways along it (feet paddling) — the tyres alone won't slide the bike sideways
    const k = Math.min(1, (into - 0.2) / 0.4) * this._slipSide;
    this.yaw += 2.0 * k * dt;
    this.pos.x += fz * 0.8 * k * dt; this.pos.z += -fx * 0.8 * k * dt;
  }

  /**
   * Easy / Normal last resort against a pin (PLAN A-P5: never < 1 m/s for > 0.5 s with the throttle
   * open next to a prop): wedged between two trunks, a trunk and a rock, or nose-first in a row of
   * them, the slip-around turn alone can't get out (the other prop blocks it). After 0.05 s pinned the
   * bike looks for the nearest free direction (the body capsule moved 0.6 m that way overlaps no hard
   * prop; steer side first, then the side the nose already points to, the way back last) and paddles
   * toward it (2.5 m/s) while the nose turns toward it (≤ 2.5 rad/s; backwards = no turn).
   * Stress test (tools/ride-sim.mjs --scenarios wedge, 3 bikes × 60 gaps of 0.15–0.75 m between trunks /
   * rocks, throttle held, keys and pad): pins > 0.5 s 16 → 0, longest 1.38 → 0.48 s.
   */
  _unpin(dt) {
    const sa = this.P.slipAround || 0;
    const c = this.contact;
    const fx = Math.cos(this.yaw), fz = -Math.sin(this.yaw);
    const fwd = fx * this.vel.x + fz * this.vel.z;
    const pinned = sa > 0 && (this.P.unpin ?? 1) > 0 && !this.crashed && !this.reversing && c && !c.soft && this.time - c.t < 0.3 && (this.input.throttle || 0) > 0.3 && Math.abs(fwd) < 1.0;
    this._pinT = pinned ? (this._pinT || 0) + dt : Math.max(0, (this._pinT || 0) - dt * 2);
    if (this._pinT < (this.P.unpinAfter ?? 0.05)) { if (this._pinT === 0) this._unDir = null; return; }
    this._unAge = (this._unAge || 0) + dt;
    if (!this._unDir || this._unAge > 0.35) { this._unDir = this._freeDir(); this._unAge = 0; }
    const e = this._unDir;
    if (!e) return;
    // a real velocity toward the gap (camera, sound and the speed readout see the bike move), held against
    // the tyres' sideways grip while the pin lasts
    const ve = e.x * this.vel.x + e.z * this.vel.z, vT = this.P.unpinV ?? 2.5;
    if (ve < vT) { const k = (vT - ve) * Math.min(1, dt * 20); this.vel.x += e.x * k; this.vel.z += e.z * k; }
    if (Math.abs(e.a) < 2.0) this.yaw += clamp(e.a, -1, 1) * 2.5 * dt * Math.min(1, Math.abs(e.a) / 0.3);
    e.a -= clamp(e.a, -1, 1) * 2.5 * dt * Math.min(1, Math.abs(e.a) / 0.3);
  }

  /** Nearest free direction for the body capsule (0.6 m step) → {x, z, a: angle from the nose} or null. */
  _freeDir() {
    const col = this.collider, b = this.body;
    if (!col || col.mode === 'none') return null;
    const ln = this.input.lean || 0;
    const pref = Math.abs(ln) > 0.15 ? -Math.sign(ln) : (this._slipSide || 1); // + = left
    const offs = [-b.rear, 0, b.front];
    for (const deg of [0, 25, 50, 75, 100, 130, 155, 180]) {
      for (const sg of deg === 0 || deg === 180 ? [1] : [pref, -pref]) {
        const a = (sg * deg * Math.PI) / 180, h = this.yaw + a;
        const dx = Math.cos(h), dz = -Math.sin(h);
        const cx = this.pos.x + dx * 0.6, cz = this.pos.z + dz * 0.6;
        let blocked = false;
        for (const o of offs) {
          for (const q of col.query(cx + Math.cos(this.yaw) * o, cz - Math.sin(this.yaw) * o, b.r)) if (!q.soft && !q.breakable && q.depth > 0.01) { blocked = true; break; }
          if (blocked) break;
        }
        if (!blocked) return { x: dx, z: dz, a };
      }
    }
    return null;
  }

  _contactEvent(res, v0, v1) {
    const vn = Math.max(0, -res.vn);
    const intensity = clamp(vn / 6 + (res.vt || 0) / 25, 0, 1);
    this._scrape = Math.max(this._scrape, intensity);
    const t = this.time;
    const c = (this.contact ||= { kind: '', id: -1, vn: 0, vt: 0, soft: false, t: 0 });
    c.kind = res.kind; c.id = res.id; c.vn = vn; c.vt = res.vt || 0; c.soft = !!res.soft; c.t = t;
    c.nx = res.nx || 0; c.nz = res.nz || 0; // contact normal (out of the prop) — respawn nudge
    const last = this._contactEvT.get(res.id) ?? -1;
    if (t - last > 0.35 || vn > 2) {
      this._contactEvT.set(res.id, t);
      const ev = { type: 'contact', kind: res.kind, id: res.id, vn: +vn.toFixed(2), vt: +(res.vt || 0).toFixed(2), soft: !!res.soft, speedKept: v0 > 0.1 ? +(v1 / v0).toFixed(3) : 1, speed: v0 };
      this._event(ev, [ev]);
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

  // _contact → bike/contact.js · _contactSpeed/_wheel/_drivetrain/gearbox → bike/drivetrain.js
  // _lateralArcade/_arcadeForce → bike/arcade.js

  /** Sim: the physical rider controller (input → lateral accel → balance lean → yaw from lean). */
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

  _crash(reason, extra = null) {
    if (this.crashed) return;
    this.crashed = true;
    this.crashReason = reason;
    this.crashT = 0;
    this._crashSide = this.lean !== 0 ? Math.sign(this.lean) : 1;
    // the bike tumbles on: it keeps its speed, kicks up a little and spins about its length and its height
    const hit = Math.min(1, this.speed / 18), nose = /bars|dived|Hit/i.test(reason) ? 1 : 0;
    this.vel.y = Math.max(this.vel.y, 0.6 + (nose ? 2.6 : 1.1) * hit);
    this._rollV = this._crashSide * (2.2 + 5.5 * hit);
    this.pitchRate = nose ? -(1 + 3.2 * hit) : this.pitchRate * 0.4;
    this.yawRate = (this.yawRate || 0) * 0.5 + this._crashSide * -(0.5 + 2.2 * hit);
    this.drift += this.whip; this.whip = 0;
    this._crashAir = 0; this._crashHits = 0;
    this.reversing = false; this._pivot = 0;
    const info = { reason, speed: this.speed, assist: this._assistName, ...(extra || {}) };
    this._event({ type: 'crash', ...info }, [reason, info]);
    if (this.engine.running && !this.P.keepEngine) this.engine.stop();
    this.gear = 0; this._shiftT = 0; this._blipT = 0;
    this.engine.shiftCut = false; // only _drivetrain writes it, and it no longer runs: the spark would stay off
    this._shiftPedal?.reset();
    this.locked = false;
    this.drift *= 0.5;
    if (this._wh) this._wh.on = false;
    if (this._st) this._st.on = false;
    if (this._dr) this._dr.on = false;
  }

  /** True once the bike has slid to a stop (or ~1.5 s passed): good moment to recover()/respawn. */
  get canRecover() { return this.crashed && (this.crashT > 1.5 || (this.crashT > 0.6 && this.speed < 0.5)); }

  /**
   * How deep the lowest part of a fallen bike is in the ground (m, < 0 = clear of it). Whatever way up it is, it
   * rests on its tyres, bar ends, pegs, headlight, seat or tail, so it never sinks in while it rolls over its length.
   */
  _crashPen(root, f, u, l) {
    if (!this._hull) {
      const g = this.geo || {}, H = (this._hull = []);
      for (const k of ['grip', 'footpeg', 'headlight', 'seat', 'tailLight']) {
        const q = g[k]; if (!q || !Number.isFinite(q.x + q.y)) continue;
        const z = k === 'headlight' ? 0.1 : Math.abs(q.z || 0);
        H.push([q.x, q.y, z]); if (z) H.push([q.x, q.y, -z]);
      }
    }
    const c = Math.cos(this.lean), s = Math.sin(this.lean);
    let pen = -Infinity;
    const at = (x, y, z) => { // body point → leaned about the tyres' contact line → world
      const px = root.x + f.x * x + u.x * y + l.x * z, py = root.y + f.y * x + u.y * y, pz = root.z + f.z * x + u.z * y + l.z * z;
      return this._h(px, pz) - py;
    };
    const o = (this.rear.s - this.rear.rest + this.front.s - this.front.rest) / 2, yl = (this.rear.profile + this.front.profile) / 2 + o;
    for (const [x, y, z] of this._hull) pen = Math.max(pen, at(x, yl + (y - yl) * c - z * s, (y - yl) * s + z * c));
    // wheels: a ring in the bike's plane; its lowest point, in body axes (forward, "up" of the leaned bike)
    const nf = -f.y, nu = -u.y * c, n = Math.hypot(nf, nu) || 1;
    for (const w of this.wheels) {
      const R = w.r - w.profile, x = w.x + (R * nf) / n, k = w.r + o - yl + (R * nu) / n;
      pen = Math.max(pen, at(x, yl + k * c, k * s) + w.profile);
    }
    return pen;
  }

  /**
   * After a crash the bike tumbles: flies with what it had, hits the ground, bounces once or twice, rolls
   * over its bars / side and slides to a stop on its side. (The thrown rider is rider.js.)
   */
  _crashStep(dt) {
    this.crashT += dt;
    const f = _a.f, u = _a.u, l = _a.l;
    this._axes(f, u, l);
    const pen = this._crashPen(this._root(_a.root, f, u), f, u, l); // m the lowest part of the bike is in the ground
    const down = pen > -0.015;
    if (!down) this.vel.y -= G * dt;
    else {
      // lands: bounce, lose spin, scrape along
      if (this.vel.y < -1.2 && this._crashHits < 3) {
        this._crashHits++;
        const imp = -this.vel.y;
        this.vel.y = imp * 0.28;
        this._rollV *= 0.7; this.yawRate *= 0.75;
        this._event({ type: 'tumble', impact: imp }, [imp]);
      } else this.vel.y = Math.max(0, this.vel.y);
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (sp > 0.01) { const dec = Math.min(sp, 6.8 * dt) / sp; this.vel.x -= this.vel.x * dec; this.vel.z -= this.vel.z * dec; }
      this.pos.y += Math.max(0, pen) * Math.min(1, dt * 60);
    }
    this.pos.addScaledVector(this.vel, dt);
    // roll: spins freely in the air, on the ground gravity lays it on the side it is falling to
    const e = 0.5, bank = Math.atan((this._h(this.pos.x + l.x * e, this.pos.z + l.z * e) - this._h(this.pos.x - l.x * e, this.pos.z - l.z * e)) / (2 * e));
    const side = Math.sign(Math.sin(this.lean) || this._crashSide), flat = side * 1.36 - clamp(bank, -0.6, 0.6);
    const turns = Math.round((this.lean - flat) / (2 * Math.PI)) * 2 * Math.PI;
    if (down) this._rollV += ((flat + turns - this.lean) * 55 - this._rollV * 9) * dt;
    this.lean += this._rollV * dt;
    if (down) { const cy = Math.cos(this.yaw) * e, sy = Math.sin(this.yaw) * e; this.groundPitch = Math.atan((this._h(this.pos.x + cy, this.pos.z - sy) - this._h(this.pos.x - cy, this.pos.z + sy)) / (2 * e)); }
    this.pitchRate += down ? ((this.groundPitch - this.pitch) * 40 - this.pitchRate * 9) * dt : 0;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -1.25, 1.25);
    this.leanRate = this._rollV;
    this.yawRate *= Math.exp(-dt * (down ? 2.6 : 0.3));
    this.yaw += this.yawRate * dt;
    this.drift *= Math.exp(-dt * 2);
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
    s.yaw = this.yaw; s.visualYaw = this.visualYaw; s.whip = this.whip; s.yawRate = this.yawRate;
    s.lean = this.lean; s.pitch = this.pitch;
    s.speed = this.speed; s.forwardSpeed = this.forwardSpeed;
    s.gear = this.gear; s.rpm = this.engine.rpm; s.limiter = this.limiter;
    s.airborne = !this.grounded && !this.crashed; s.airTime = this.airTime; s.grounded = this.grounded;
    s.wheelieAngle = this.wheelieAngle; s.drift = this.drift; s.lateralSlip = this.lateralSlip;
    s.steer = this.steer; s.overload = this.overload;
    s.crashed = this.crashed; s.crashReason = this.crashReason; s.canRecover = this.canRecover;
    s.onGround.front = this.front.contact; s.onGround.rear = this.rear.contact;
    s.slip.front = this.slipFront; s.slip.rear = this.slipRear;
    s.front = this.front; s.rear = this.rear; s.tr = this.tr;
    s.surface = this.surface; s.assist = this._assistName;
    s.wheelie = !!this._wh?.on; s.stoppie = !!this._st?.on; s.drifting = !!this._dr?.on;
    s.shiftLight = !this.tr.auto2 && this.engine.running && this.gear > 0 && this.gear < this.tr.gears && this.engine.rpm > this.engine.redlineRpm - 350;
    s.reversing = this.reversing;
    s.contact = this.contact && this.time - this.contact.t < 0.5 ? this.contact : null;
    const tf = this.ground?.trackFrame;
    if (typeof tf === 'function') { try { s.track = tf.call(this.ground, this.pos.x, this.pos.z, s.track || {}); } catch (e) { s.track = null; } }
    return s;
  }

  /** Rear-wheel slip ratio 0..1 (sound: wheelspin layer). */
  get wheelspin() { return this.rear.contact ? clamp((this.rear.kappa - this.rear.kp) / 0.5, 0, 1) : 0; }
  /** Prop scrape intensity 0..1 (decays; sound / rumble). */
  get scrape() { return this._scrape; }

  /** State object for BikeModel.pose() (wheel spin + suspension interpolated for render). */
  poseState(out = {}) {
    const c = this.c, eng = this.engine;
    const a = this.alpha, P0 = this._prev, P1 = this._cur;
    out.steer = lerpA(P0.steer, P1.steer, a);
    out.frontTravel = (lerpA(P0.sF, P1.sF, a) - this.front.rest) / Math.cos(c.rake);
    out.rearTravel = lerpA(P0.sR, P1.sR, a) - this.rear.rest;
    out.frontWheelAngle = lerpA(P0.aF, P1.aF, a);
    out.rearWheelAngle = lerpA(P0.aR, P1.aR, a);
    out.crankAngle = eng.crankAngle;
    out.rpm = eng.rpm;
    out.throttle = this.input.throttle;
    out.clutch = clamp(Math.max(this.input.clutch, 1 - this.engagement), 0, 1);
    out.frontBrake = this.input.frontBrake;
    out.rearBrake = this.input.rearBrake;
    out.gear = this.gear;
    out.shiftPedal = this._shiftPedal?.value ?? 0;
    out.kick = eng.kick || 0;
    out.sidestand = 0;
    out.speed = this.speed;
    return out;
  }

  /**
   * World transform of the BikeModel root (includes lean about the tyre contact line and the
   * visual drift angle), INTERPOLATED between the last two substeps (alpha, default this.alpha).
   * @param {THREE.Object3D} obj
   * @param {number} [alpha]
   * @param {boolean} [updateMatrix=true] false: the caller updates the matrix (one pass per frame)
   */
  applyToRoot(obj, alpha = this.alpha, updateMatrix = true) {
    const P0 = this._prev, P1 = this._cur;
    const a = clamp(alpha, 0, 1);
    const pos = _a.ipos.lerpVectors(P0.pos, P1.pos, a);
    const yaw = P0.yaw + wrapPi(P1.yaw - P0.yaw) * a;
    const pitch = lerpA(P0.pitch, P1.pitch, a);
    const lean = lerpA(P0.lean, P1.lean, a);
    const drift = lerpA(P0.drift, P1.drift, a);
    const sR = lerpA(P0.sR, P1.sR, a), sF = lerpA(P0.sF, P1.sF, a);
    const f = _a.f2, u = _a.u2;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    f.set(cy * cp, sp, -sy * cp);
    u.set(-cy * sp, cp, sy * sp);
    const root = _a.root2.copy(pos).addScaledVector(f, -this.c.cgX).addScaledVector(u, -this.c.cgY);
    // physics orientation (yaw · pitch)
    const qUp = _q1.setFromRotationMatrix(_m1.makeBasis(f, u, _v1.crossVectors(f, u)));
    // drift: rotate about the vertical through the CoM
    const qD = _q2.setFromAxisAngle(Y_UP, drift);
    const R = _a.R.copy(root).sub(pos).applyQuaternion(qD).add(pos);
    const Q = _a.Q.copy(qD).multiply(qUp);
    // lean about the line through the tyre-profile centres
    const pr = _a.pr.set(this.rear.x, this.rear.profile, 0);
    const pf = _a.pf.set(this.front.x, this.front.profile, 0);
    // (in root-local coords the contact line at rest is y = 0; use the current wheel bottoms)
    pr.y += sR - this.rear.rest; pf.y += sF - this.front.rest;
    pr.applyQuaternion(Q).add(R); pf.applyQuaternion(Q).add(R);
    const axis = _v2.copy(pf).sub(pr).normalize();
    const qL = _q2.setFromAxisAngle(axis, lean);
    R.sub(pr).applyQuaternion(qL).add(pr);
    Q.premultiply(qL);
    obj.position.copy(R);
    obj.quaternion.copy(Q);
    if (updateMatrix) obj.updateMatrixWorld(true);
  }

  /** Heading of the visual bike (yaw + drift). */
  get visualYaw() { return this.yaw + this.drift + this.whip; }
}

// scratch vectors (module-level, single-threaded)
const _a = {
  f: new THREE.Vector3(), u: new THREE.Vector3(), l: new THREE.Vector3(), fh: new THREE.Vector3(), lh: new THREE.Vector3(),
  root: new THREE.Vector3(), force: new THREE.Vector3(), E: new THREE.Vector3(), bp: new THREE.Vector3(),
  R: new THREE.Vector3(), Q: new THREE.Quaternion(), ng: new THREE.Vector3(), pr: new THREE.Vector3(), pf: new THREE.Vector3(),
  ipos: new THREE.Vector3(), f2: new THREE.Vector3(), u2: new THREE.Vector3(), root2: new THREE.Vector3(),
};
installDrivetrain(BikePhysics);
installContact(BikePhysics);
installArcade(BikePhysics);
function _cross(a, b) { return a.cross(b); }
