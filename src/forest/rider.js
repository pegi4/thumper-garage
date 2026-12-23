// The ride itself: the game's motorcycle simulation (src/sim/physics.js) on the forest road, ridden by the player.
// It fills the same state object as the autopilot in ride.js (`out`), so the bike, the camera and the forest do not
// care who is riding. No DOM and no renderer: tools/forest-ride-test.mjs rides it in Node.
import * as THREE from 'three';
import { BikePhysics, ASSISTS } from '../sim/physics.js';
import { noise } from './path.js';
import { ForestTrack, puddle } from './track.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Help with riding: 'full' follows the road and eases the gas before bends, 'steer' only follows the road, 'off' neither.
 *  On the clock (rider.clock) the first two change hands: the rider turns the bars and brakes, the help only shapes the bend he asks for. */
export const HELPS = ['full', 'steer', 'off'];
/** The trail's Easy rider in a wet wood: real grip instead of the levelled one, calmer hands, and a tree is a tree. */
const PRESET = { ...ASSISTS.arcade, compress: false, latGrip: 1.12, leanMax: 42 * Math.PI / 180, tauR: 0.13, rollWn: 9.5, berm: 0.5,
  powerSlide: 9 * Math.PI / 180, brakeSlide: 16 * Math.PI / 180, slideMax: 12 * Math.PI / 180, trailAssist: 0, taTrim: 0, engineBrakeShare: 0.85, engineBrakeMax: 1,
  tcSlip: 0.25, headOnVn: 5.5, bobbleVn: 4, minShare: 0.55, stepRise: 0.25, wheelieHold: 1 };
export const AWAY = 24; // metres beside the road where the ride turns back
export const CRASH_S = 2; // from the hit to standing on the road again

export class ForestRider {
  /** @param {{road:any, trunks?:any[], geometry:any, specs:any, engine:any}} o */
  constructor({ road, trunks = [], geometry, specs, engine }) {
    this.road = road; this.engine = engine; this.track = new ForestTrack(road, trunks);
    this.phys = new BikePhysics({ geometry, specs, engine, ground: this.track, assist: 'arcade' });
    this.phys.P = { ...PRESET }; this.phys._surfCache.clear();
    this.track.onBreak = (i, info) => { this.phys._bobT = 0.45; this.knocked.push({ i, vx: info.vx, vz: info.vz, vn: info.vn }); }; this.knocked = [];
    this.auto2 = !!this.phys.tr.auto2; this.help = 'full'; this.clock = false; this.gearbox = 'auto';
    this.root = new THREE.Object3D(); this.e = new THREE.Euler(0, 0, 0, 'YZX'); this.pose = {}; this.c = {};
    this.out = { s: 0, d: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lean: 0, speed: 0, kmh: 0, gear: 0, rpm: 0, throttle: 0, clutch: 0, frontBrake: 0, steer: 0, frontTravel: 0.08, rearTravel: 0.08,
      wheelF: 0, wheelR: 0, accel: 0, yawRate: 0, rough: 0, jolt: 0, shift: 0, wet: 0.5, sun: 1, slope: 0, k: 0, crashed: false, floor: 0, puddle: 0, onRoad: true };
    this.out.keepOut = (p) => this.track.keepOut(p); this.out.lookout = (x, z, fx, fz, far) => this.track.lookout(x, z, fx, fz, far);
    this.reset(40);
  }

  /** Stand (or roll at `speed` m/s) on the road at s metres, in the rider's own lane. */
  reset(s, { speed = 0, d = 0.75 } = {}) {
    const L = this.road.length, p = this.phys, o = this.out; s = ((s % L) + L) % L; this.track.seek(s);
    const pose = this.track.pose(s, d); let gear = 0;
    if (speed > 3 && !this.auto2) { gear = 1; while (gear < p.tr.gears && this._rpm(speed, gear) > this._up(0.35)) gear++; }
    p.respawn(pose, { speed, gear }); p.takeEvents(); const i = p.input; i.throttle = i.frontBrake = i.rearBrake = i.lean = i.pitch = i.clutch = 0; i.curvature = null; i.guide = null;
    this.psi = 0; this.bend = 0; this.care = 1; this.hold = 0; this.wait = 0; this.neutral = 0; this.stall = 0; this.crashT = 0; this.stuckT = 0; this.wantClutch = false;
    this.lastV = speed; this.lastY = null; this.jolt = 0; this.accel = 0; this.dry = this.wasDry = 0; this.splash = 0; o.sun = 1; this.v0 = speed;
    this.safe = s; this._write(1 / 60, true);
  }

  _rpm(v, g) { return v * this.phys.ratioFor(g) / this.phys.rear.r * 30 / Math.PI; }
  /** Engine speed at which the automatic box takes the next gear: early when dawdling, near the top on full gas. */
  _up(gas) { const r = this.engine.redlineRpm, i = this.engine.idleRpm; return i + (r - i) * (0.42 + 0.52 * gas); }

  shift(n) {
    const p = this.phys; if (this.auto2 || p.crashed) return; this.hold = 3;
    if (n > 0) { if (p.gear === 0) p.setGear(1); else p.shiftUp(); } else if (p.gear > 1) p.shiftDown();
  }
  _box(dt, gas) {
    const p = this.phys, e = this.engine; this.wait = Math.max(0, this.wait - dt); this.hold = Math.max(0, this.hold - dt);
    if (this.auto2 || !e.running || p.crashed) return;
    // rolled or stood in neutral: opening the gas picks the gear that fits
    if (p.gear === 0) { this.neutral = gas > 0.12 && p.input.clutch < 0.5 ? this.neutral + dt : 0; if (this.neutral > 0.05) { let g = 1; while (g < p.tr.gears && this._rpm(p.forwardSpeed, g) > this._up(0.4)) g++; p.setGear(g); this.wait = 0.4; } return; }
    this.gas = (this.gas ?? gas) + (gas - (this.gas ?? gas)) * Math.min(1, dt * (gas > this.gas ? 3 : 0.45)); // no change up in the middle of every bend
    if (this.wait > 0 || (p._shiftT || 0) > 0 || !p.grounded) return;
    const v = p.forwardSpeed, r = this._rpm(v, p.gear), up = this._up(this.gas), manual = this.gearbox === 'manual' || this.hold > 0;
    // his own gearbox: only the last word, when the engine is at its limit for long or about to die
    if (manual) { this.lim = r > e.redlineRpm && gas > 0.5 ? (this.lim || 0) + dt : 0; if (this.gearbox !== 'manual' && this.lim > 1.2 && p.gear < p.tr.gears) { p.shiftUp(); this.wait = 0.8; this.lim = 0; } else if (p.gear > 1 && r < e.idleRpm * 1.05) { p.shiftDown(); this.wait = 0.35; } return; }
    if (r > up && p.gear < p.tr.gears && e.rpm < r * 1.25) { p.shiftUp(); this.wait = 0.7; } else if (p.gear > 1) { const lower = this._rpm(v, p.gear - 1); if (lower < Math.max(up * 0.74, this._up(0) * 0.86)) { p.shiftDown(); this.wait = 0.45; } }
  }

  /** The fastest the road ahead allows with some grip to spare (m/s). */
  _pace(s, v) {
    let best = 60; const R = this.road, c = this.c;
    for (let a = 0; a < 25 + v * 2.6; a += 5) { R.at(s + a, c); const m = Math.sqrt(5.6 / (Math.abs(c.k) + 1e-4)); best = Math.min(best, Math.sqrt(m * m + 2 * 2.8 * Math.max(0, a - v * 0.35))); }
    return best;
  }

  /** Turn A / D into a path. With help the keys choose a direction against the road, and the road does the rest. */
  _steer(dt, u, q) {
    const p = this.phys, v = p.forwardSpeed, R = this.road, inp = p.input; inp.lean = u; inp.curvature = null;
    if (this.help === 'off' || v < 0.6 || p.reversing) { this.psi = 0; return; }
    if (this.clock) return this._hands(dt, u, q, v);
    const h = R.at(q.s + 0.6 + v * 0.12, this.c), k = h.k, off = wrap(p.yaw - Math.atan2(-h.tz, h.tx)), e = Math.abs(q.d) - R.half;
    // the help lets go of somebody who rides across the road, turns round, or has gone off into the wood
    const w = (1 - ease(0.7, 1.1, Math.abs(off))) * (1 - ease(1.2, 3, e)), man = -u * Math.min(1.05, 6.4 / Math.max(v, 3)); if (w < 0.02) { this.psi = 0; return; }
    const side = Math.sign(q.d) || 1, edge = e + 0.75;
    let want = -u * Math.min(0.34, 3.6 / Math.max(v, 4)); // the angle to the road: about 3 m/s sideways
    if (Math.abs(u) < 0.05) want += clamp((q.d - clamp(q.d, -1.15, 1.15)) * 0.10 + side * Math.max(0, edge) * 0.10, -0.14, 0.14); // hands off: back from the edge
    else if (Math.sign(u) === side) want *= 1 - 0.55 * ease(-0.6, 0.1, e) * (1 - ease(0.5, 0.9, Math.abs(u) * this.press)); // the edge pushes back until he means it
    this.psi += (want - this.psi) * (1 - Math.exp(-dt / 0.16));
    const need = -k * v / Math.max(0.5, 1 - k * q.d) * Math.cos(off) + clamp((this.psi - off) * 2.6, -0.9, 0.9), low = 1 - ease(1, 3.5, v);
    const r = w * need + (1 - w) * man; inp.curvature = clamp((r / Math.max(v, 1)) * (1 - low * 0.4), -0.45, 0.45);
  }

  /** On the clock: nothing turns by itself. Steering into a bend takes the bend, and a little more; letting go stands the bike up again. */
  _hands(dt, u, q, v) {
    const p = this.phys, h = this.road.at(q.s + 0.6 + v * 0.12, this.c), k = h.k, off = wrap(p.yaw - Math.atan2(-h.tz, h.tx)), near = (1 - ease(0.7, 1.1, Math.abs(off))) * (1 - ease(1.2, 3, Math.abs(q.d) - this.road.half)), into = u * Math.sign(k) > 0.05 ? Math.min(1, Math.abs(u) * 1.2) : 0;
    this.bend += (into - this.bend) * (1 - Math.exp(-dt / (into > this.bend ? 0.1 : 0.4))); this.psi = 0;
    const man = -u * Math.min(1.05, 6.4 / Math.max(v, 3)), straight = Math.abs(u) < 0.05 ? 1 - ease(0.002, 0.006, Math.abs(k)) : 0;
    const turn = clamp((-u * Math.min(0.32, 3.4 / Math.max(v, 4)) - off) * 2.6, -0.9, 0.9) * Math.min(1, Math.abs(u) * 1.4); // the angle to the road he asks for
    const r = near * (-k * v * this.bend / Math.max(0.5, 1 - k * q.d) - off * 1.1 * straight + turn) + (1 - near) * man, low = 1 - ease(1, 3.5, v); p.input.curvature = clamp((r / Math.max(v, 1)) * (1 - low * 0.4), -0.45, 0.45);
  }

  /** keys: {throttle, frontBrake, rearBrake, steer, pitch, clutch} from RideInput (src/sim/input.js). */
  step(dt, keys) {
    const p = this.phys, i = p.input, e = this.engine, q = this.track.find(p.pos.x, p.pos.z), v = Math.max(0, p.forwardSpeed); this.splash = 0;
    let gas = keys.throttle, brake = keys.frontBrake; const u = clamp(keys.steer || 0, -1, 1);
    this.press = Math.abs(u) > 0.5 ? Math.min(1, (this.press || 0) + dt * 1.4) : 0;
    if (this.help === 'full' && !this.clock && !p.crashed && Math.abs(q.d) < this.road.half + 1 && v > 6) {
      // before a bend a careful hand closes the gas and lightly brakes; nothing happens on a straight or when he brakes himself
      const over = v - this._pace(q.s, v), limit = 1 - ease(-2.2, 0.4, over); this.care += (limit - this.care) * (1 - Math.exp(-dt / 0.14)); gas = Math.min(gas, Math.max(this.care, 0)); if (gas < 0.05 || over > 0.5) brake = Math.max(brake, clamp(over * 0.09, 0, 0.42));
    } else this.care = 1;
    i.throttle = gas; i.frontBrake = brake; i.rearBrake = keys.rearBrake; i.pitch = keys.pitch || 0; i.clutch = this.auto2 ? 0 : keys.clutch || 0;
    if (!p.crashed) this._steer(dt, u, q); this._box(dt, gas);
    if (!e.running && !e.starting && !p.crashed && !this.off) { this.stall += dt; if (this.stall > 0.7) { if (p.gear) p.setGear(0); e.start(); this.stall = 0; } } else this.stall = 0;
    // undergrowth takes the speed out of any motorcycle, long before the end of the wood
    const wood = p.crashed ? 0 : this.track.thicket(q.s, q.d); if (wood > 0 && p.speed > 1) { const f = Math.max(0, 1 - wood * Math.min(9, 0.35 + 0.030 * p.speed * p.speed) * dt / p.speed); p.vel.x *= f; p.vel.z *= f; }
    p.step(dt); if (p.crashed) { const x = p.pos.x, z = p.pos.z; this.track.keepOut(p.pos, 0.5); const nx = p.pos.x - x, nz = p.pos.z - z, l = Math.hypot(nx, nz); if (l > 1e-5) { const vn = Math.min(0, (p.vel.x * nx + p.vel.z * nz) / l); p.vel.x -= nx / l * vn * 1.2; p.vel.z -= nz / l * vn * 1.2; } } // a falling machine does not slide through a trunk
    this._write(dt);
    // where a restart would put him: the last place he was properly on the road
    if (p.crashed) this.crashT += dt; else if (this.out.onRoad) this.safe = this.out.s;
    this.stuckT = !p.crashed && keys.throttle > 0.4 && i.clutch < 0.5 && keys.frontBrake < 0.3 && keys.rearBrake < 0.3 && Math.abs(p.forwardSpeed) < 0.5 && e.running ? this.stuckT + dt : 0;
    if (Math.abs(p.lean) > 1.2 && !p.crashed) this.stuckT += dt * 3;
    return this.out;
  }
  /** Too far from the road to find anything but more wood: the game turns him back. */
  get away() { return !this.out.crashed && Math.abs(this.out.d) > AWAY; }
  /** True when the ride should start again from the last good place. */
  get lost() { return this.crashT > CRASH_S || this.stuckT > 3 || Math.abs(this.out.d) > AWAY + 10; }
  /** All the posts stand again. */
  mend() { this.phys.collider._broken.clear(); this.knocked.length = 0; }

  _write(dt, first) {
    const p = this.phys, o = this.out, R = this.road, r = this.root, P = this.pose; p.applyToRoot(r, p.alpha, false); p.poseState(P); this.e.setFromQuaternion(r.quaternion, 'YZX');
    o.x = r.position.x; o.y = r.position.y; o.z = r.position.z; o.lean = this.e.x; o.yaw = this.e.y; o.pitch = this.e.z;
    const q = this.track.find(o.x, o.z), c = R.at(q.s, this.c), k = (n) => (first ? 1 : 1 - Math.exp(-dt * n)); o.s = q.s; o.d = q.d; o.slope = c.slope; o.k = c.k; o.onRoad = Math.abs(q.d) < R.half; o.crashed = p.crashed;
    if (p.crashed) { o.floor = this.track.height(o.x, o.z); this.track.find(o.x, o.z); R.at(q.s, c); }
    const v = p.crashed ? p.speed : p.forwardSpeed; o.speed = Math.max(0, v); o.kmh = Math.abs(v) * 3.6; o.gear = p.gear; o.rpm = P.rpm; o.throttle = P.throttle; o.clutch = P.clutch; o.frontBrake = P.frontBrake; o.steer = P.steer;
    o.frontTravel = P.frontTravel; o.rearTravel = P.rearTravel; o.wheelF = P.frontWheelAngle; o.wheelR = P.rearWheelAngle; o.yawRate = p.yawRate; o.shift = p._shiftT || 0;
    if (first) { this.lastV = v; this.lastY = o.y; this.jolt = 0; }
    const a = clamp((v - this.lastV) / dt, -9, 9), up = clamp((o.y - this.lastY) / dt - v * c.slope * Math.cos(o.yaw - Math.atan2(-c.tz, c.tx)), -1.5, 1.5); this.lastV = v; this.lastY = o.y;
    o.accel += (a - o.accel) * k(7); this.jolt += (up - this.jolt) * k(30); o.jolt = this.jolt; o.rough += (Math.min(1, Math.abs(this.jolt) * 1.6) - o.rough) * k(20);
    o.wet = noise(o.s * 0.13, o.d * 0.7 + 9); const dap = noise(o.s * 0.42, 51) * 0.6 + noise(o.s * 1.3, 52) * 0.4, sw = Math.max(clamp((dap - 0.44) * 7, 0.06, 1), Math.max(R.open(o.s, 1), R.open(o.s, -1)) * 0.9); o.sun += (sw - o.sun) * k(26);
    // the front wheel meets water
    const w = puddle(o.s + p.c.wheelbase, o.d, R.half); this.dry = w < 0.2 ? (this.dry || 0) + dt : w > 0.7 ? 0 : this.dry; if (w > 0.7 && this.wasDry > 1 && o.speed > 3) this.splash = Math.min(1.4, o.speed / 20); this.wasDry = this.dry; o.puddle = w; if (w > 0.5) o.wet = Math.max(o.wet, 0.9);
  }
}
