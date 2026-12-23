// The ride: a rider who follows the road by himself at believable speed. W/S change the pace, A/D the line.
// Output is one plain state object (see `out`), so the game's real physics can take this file's place.
import { noise } from './path.js';
const G = 9.81, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
// gears: engine turns per turn of the rear wheel · pace: slowest, usual top and most (m/s) · pull: hardest acceleration (m/s²)
const BIKES = {
  xr650r: { gears: [3.083, 2.125, 1.666, 1.333, 1.115].map((g) => g * 1.651 * 48 / 14), up: [6200, 5650, 5300, 5000, 1e9], down: [0, 2700, 2950, 3150, 3350], front: 0.345, rear: 0.325, pace: [17.2, 27.8, 36], pull: 2.6, idle: 1400 },
  tomos_apn6: { gears: [17.647, 9.176, 6.529, 5.047].map((g) => g * 34 / 12), up: [5200, 5000, 4800, 1e9], down: [0, 2300, 2900, 3100], front: 0.285, rear: 0.285, pace: [8.5, 12.4, 13.6], pull: 0.9, idle: 1700 },
};

export class Ride {
  constructor(road, id = 'xr650r') {
    this.road = road; this.b = BIKES[id]; this.c = {}; this.keys = { fast: 0, side: 0 };
    this.out = { s: 0, d: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lean: 0, speed: 24, kmh: 0, gear: 4, rpm: 4000, throttle: .3, clutch: 0, frontBrake: 0, steer: 0, frontTravel: .08, rearTravel: .08, wheelF: 0, wheelR: 0, accel: 0, yawRate: 0, rough: 0, jolt: 0, shift: 0, wet: .5, sun: 1 };
    this.reset(0);
  }
  reset(s) {
    const o = this.out; o.s = s; this.d = .15; this.dv = 0; this.t = 0; this.pace = 1; this.line = 0; this.lean = 0; this.leanV = 0; this.zf = 0; this.vf = 0; this.zr = 0; this.vr = 0; this.shiftT = 0; this.acc = 0; this.steer = 0; this.steerV = 0;
    o.speed = this._target(s); const B = this.b, top = B.gears.length; let g = 1; while (g < top && this._rpm(o.speed, g) > B.up[g - 1] * .93) g++; o.gear = g;
    for (let i = 0; i < 90; i++) this.step(1 / 60, true); o.s = s; this.step(1e-4, true); this.t = s * .1;
  }
  _rpm(v, g) { return Math.max(this.b.idle, v / this.b.rear / TAU * 60 * this.b.gears[g - 1]); }
  /** The pace a careful rider picks: looks ahead for bends, brakes early on a wet road. */
  _target(s) {
    const [low, high] = this.b.pace; let v = high; const c = {};
    for (let a = 0; a < 90; a += 6) { this.road.at(s + a, c); const k = Math.abs(c.k) + 1e-5, corner = Math.sqrt(5.3 / k); v = Math.min(v, Math.sqrt(corner * corner + 2 * 2.6 * Math.max(0, a - 8))); }
    return clamp(v, low, high);
  }
  /** Tarmac roughness under a wheel, metres: long waves, old patches, now and then a hole. */
  bump(s, d) {
    const n = (x, y) => noise(x, y) - .5; const cell = Math.floor(s / 23), h = noise(cell * 7.7, 3), u = s - (cell + .2 + .6 * h) * 23;
    return n(s * .16, d * .3) * .055 + n(s * .55, d + 9) * .022 + n(s * 2.1, d * 2 + 20) * .007 + (h > .42 ? -.030 * Math.exp(-u * u * 7) : .018 * Math.exp(-u * u * 1.4));
  }
  step(dt, quiet) {
    const o = this.out, R = this.road, c = this.c, B = this.b; this.t += dt; const k = r => 1 - Math.exp(-dt * r);
    if (!quiet) this.pace = clamp(this.pace + this.keys.fast * dt * .28, .45, 1.28);
    const want = clamp(this._target(o.s) * this.pace * (1 + .025 * Math.sin(this.t * .37)), Math.min(8, B.pace[0]), B.pace[2]);
    let a = clamp((want - o.speed) * .9, -4.2, B.pull * (1 - this.shiftT * 2)); this.acc += (a - this.acc) * k(5); o.speed += this.acc * dt; o.accel = this.acc; o.s = (o.s + o.speed * dt + R.length) % R.length;
    // gearbox
    const rpm = this._rpm(o.speed, o.gear); if (this.shiftT <= 0) { if (o.gear < B.gears.length && rpm > B.up[o.gear - 1] * (this.acc > B.pull * .4 ? 1 : .86)) this._shift(1); else if (o.gear > 1 && rpm < B.down[o.gear - 1]) this._shift(-1); }
    this.shiftT = Math.max(0, this.shiftT - dt); const sh = this.shiftT / .24; o.clutch = sh > 0 ? Math.sin(Math.PI * Math.min(1, sh)) : 0;
    o.rpm += (this._rpm(o.speed, o.gear) * (1 + o.clutch * .05) - o.rpm) * k(o.clutch > .1 ? 14 : 40); o.throttle = clamp(.22 + this.acc * .28 + o.speed * .004, 0, 1) * (1 - o.clutch * .8); o.frontBrake = clamp(-this.acc * .22 - .08, 0, .6);
    // line on the road: cuts bends a little, breathes, listens to A/D
    R.at(o.s + o.speed * .9, c); if (!quiet) this.line = clamp(this.line + this.keys.side * dt * 1.5, -1.75, 1.75); if (!this.keys.side) this.line *= Math.exp(-dt * .15);
    const idle = .42 * Math.sin(this.t * .43) + .16 * Math.sin(this.t * 1.13 + 1), goal = clamp(this.line + clamp(c.k * 42, -.75, .75) + idle * .7, -1.85, 1.85), w = 1.9, da = w * w * (goal - this.d) - 2 * w * this.dv; this.dv += da * dt; this.d += this.dv * dt; o.d = this.d;
    R.at(o.s, c); const lat = o.speed * o.speed * c.k + da * .8, lean = Math.atan(lat / G) * .96, W = 7; this.leanV += (W * W * (lean - this.lean) - 2 * W * this.leanV) * dt; this.lean += this.leanV * dt; o.lean = this.lean;
    o.yawRate = -c.k * o.speed; o.x = c.x - c.tz * o.d; o.z = c.z + c.tx * o.d; const base = c.y + o.d * R.cant(c.k) - .018 * Math.abs(o.d);
    o.yaw = Math.atan2(-c.tz, c.tx) - Math.atan2(this.dv, o.speed);
    // two wheels on springs
    const bf = this.bump(o.s + .75, o.d), br = this.bump(o.s - .75, o.d); const n = Math.max(1, Math.ceil(dt * 480)), h = dt / n;
    for (let i = 0; i < n; i++) { this.vf += (-210 * (this.zf - bf) - 15 * this.vf - this.acc * .9 * .3) * h; this.zf += this.vf * h; this.vr += (-190 * (this.zr - br) - 15 * this.vr + this.acc * .7 * .3) * h; this.zr += this.vr * h; }
    o.frontTravel = clamp(.085 + (bf - this.zf) - this.acc * .006 + Math.abs(lat) * .003, 0, .26); o.rearTravel = clamp(.085 + (br - this.zr) + this.acc * .005 + Math.abs(lat) * .003, 0, .26);
    const heave = (this.zf + this.zr) / 2 - .075; o.y = base + heave; o.pitch = Math.atan(c.slope) + (this.zf - this.zr) / 1.485 + this.acc * .0045; o.jolt = (this.vf + this.vr) / 2; o.rough = Math.min(1, Math.abs(this.vf) * 1.2);
    // bars: into the bend, against it while tipping in, and never quite still
    const st = -Math.atan(1.485 * c.k) * .8 + this.leanV * .035 + (bf - this.zf) * .22 * Math.sin(o.s * .7) + .004 * Math.sin(this.t * 7.3); this.steer += (st - this.steer) * k(16); o.steer = this.steer;
    o.wheelF -= o.speed * dt / B.front; o.wheelR -= o.speed * dt / B.rear; o.kmh = o.speed * 3.6; o.slope = c.slope; o.k = c.k; o.wet = noise(o.s * .13, o.d * .7 + 9) ; const dap = noise(o.s * .42, 51) * .6 + noise(o.s * 1.3, 52) * .4, sw = Math.max(clamp((dap - .44) * 7, .06, 1), Math.max(R.open(o.s, 1), R.open(o.s, -1)) * .9); o.sun += (sw - o.sun) * k(26); return o;
  }
  _shift(n) { this.out.gear += n; this.shiftT = .24; }
}
