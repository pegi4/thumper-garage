// ─────────────────────────────────────────────────────────────────────────────
// EngineSim — mean-torque engine model shared by the garage
// "rev" feature and the ride simulator (contract: ARCHITECTURE.md).
//
//  • crank + flywheel inertia (heavy-flywheel 650 single, crank-referred)
//  • throttle → air "fill" model (carb throttle area vs. rpm-dependent demand),
//    so part throttle gives lots of torque at low rpm and little at high rpm
//  • friction (FMEP-style, rises with rpm²) + pumping loss at closed throttle
//    → realistic engine braking
//  • idle screw + gentle idle governor, fast-idle flare after starting
//  • rev limiter = the CDI's spark cut (params.js CDI): the last crank revolution's period is
//    compared with the threshold at every cycle; analogue units cut each spark above it (zero
//    hysteresis → a regular fire-k / cut-1 buzz in gear, fire-1 / cut-2..3 bounce in neutral),
//    digital units also skip 1 spark in N over a 150 rpm soft band below it. Deterministic.
//    `limiter` is true exactly while the current cycle is a cut one (the sound follows it 1:1);
//    `limiterActive` holds 0.25 s after the last cut (HUD lamp, haptics, gear assist).
//  • stalls below ~stallRpm when running (e.g. clutch dumped in gear at a stop)
//  • kick or electric start sequence with cranking rpm; kick stroke exposed
//    as `kick` (0..1) for the kickstarter animation
//  • crankAngle accumulates (rad, 0 = TDC compression); `fired` is true for a
//    step in which a combustion event happened (one per cylinder per cycle unless cut);
//    `fires` / `cuts` count fired / cut cycles (callers diff them across sub-steps)
//
// step(dt, { throttle, loadTorque, clutch, extraInertia }):
//   loadTorque  Nm at the crank resisting rotation (drivetrain / clutch torque)
//   clutch      0..1 engagement multiplier applied to loadTorque & extraInertia
//               (1 = fully coupled; NOTE: the opposite sense of BikeModel
//               state.clutch, which is the lever position)
//   extraInertia  kg·m² crank-referred inertia coupled through the clutch
// No DOM / three.js dependency (node-testable).
// ─────────────────────────────────────────────────────────────────────────────
import { engineParams, interpTable } from './params.js';
import { mulberry32 } from './noise.js';
import { ignitionOrdinal, unevenFiringPhases } from './ignition-schedule.js';

const TAU = Math.PI * 2;
const RPM2W = Math.PI / 30;
// A leg turns a kick-started crank at roughly 500 rpm near the end of the stroke. The stroke takes about a third of a
// second on a 50 cc moped and longer against a 650's compression. Estimates from start clips; no measured lever data.
const KICK_RPM = 540, KICK_S = { small: 0.34, big: 0.44 }, KICK_AGAIN = 1.0; // s, s

export class EngineSim {
  /** @param {object} specs SPECS[id] @param {{rng?:Function, seed?:number}} [opts] */
  constructor(specs, opts = {}) {
    this.specs = specs;
    // At redline the Fazer has ~471 ignition decisions/s. Track the last 16
    // (~34 ms) independent of video frames, including frames with no spark.
    this._cutHistory = 0;
    this._recentCuts = 0;
    this.p = engineParams(specs);
    this.rng = opts.rng || mulberry32(opts.seed ?? 1234);
    this.running = false;
    this.starting = false;
    this.rpm = 0;
    this.omega = 0;           // rad/s
    this.crankAngle = 0;      // accumulated rad
    this.throttle = 0;        // rider throttle 0..1 (last step)
    this.effThrottle = 0;     // throttle after idle screw/governor
    this.torque = 0;          // last net crank torque (Nm)
    this.load = 0;            // 0..1 indicated load (for sound)
    this.limiter = false;     // true while the current cycle is cut by the limiter
    this.limiterActive = false; // limiter cut within the last 0.25 s
    this.fires = 0;           // fired cycles so far
    this.cuts = 0;            // limiter-cut cycles so far
    this.revRpm = 0;          // rpm of the last full crank revolution (what the CDI measures)
    this.fired = false;
    this.kick = 0;            // kickstarter stroke 0..1 (animation)
    this.startKind = this.p.starter;
    this.stalled = false;
    this.events = [];         // 'started' | 'stalled' | 'stopped' | 'kick' (drained by the caller)
    this._cycle = 0;
    this._cut = false;
    this._cutHard = false;
    this.shiftCut = this._assistCut = false; // the shift assistant's ignition cut: asked for, and in this step
    this._fireRun = 0;
    this._limHold = 0;
    this._t = 0;
    this._revAt = null;
    this._idleI = 0;
    this._flare = 0;
    this._startT = 0;
    this._kicks = 0;
    this._catchAt = 0;
    this._kickT0 = 0;
    // Swept volume → friction scale (Nm per bar of mean effective pressure)
    this._auto2 = specs?.transmission?.type === 'auto2';
    this.cycleAngle = this.p.cycle * Math.PI;
    // Firing TDCs are indexed by cylinder number. Keep the engine cycle
    // and total displacement for friction and mean torque.
    const phases = specs?.engine?.firing;
    this.firingOrder = Array.isArray(phases) && phases.length > 1
      ? phases.map((_, i) => i + 1).sort((a, b) => phases[a - 1] - phases[b - 1])
      : [1];
    this.sparkAngle = this.cycleAngle / this.firingOrder.length;
    this._ignitionPhases = unevenFiringPhases(phases, this.firingOrder, this.p.cycle * 180);
    this._trackLimiterDuty = specs?.id === 'fz6' || this._ignitionPhases !== null;
    this.lastCylinder = null;
    this._nmPerBar = (this.p.cc * 1e-6 * 1e5) / this.cycleAngle;
    this._stroke = this.p.cc < 150 ? KICK_S.small : KICK_S.big;
    this._compression = this.p.cycle === 2 ? 0.45 : 6;
    this.idleThrottle = this._solveIdleThrottle();
  }

  /**
   * Share of the recent ignition decisions that were cut, 0..1: the last 16 on the multi-cylinder engines, the last 4
   * on a single (67 ms at 7,200 rpm). The sound places the cut cycles from it, so the limiter sounds the same at any
   * frame rate. undefined = this engine has no spark cut.
   */
  get limiterDuty() {
    if (!this.p.sparkCut) return undefined;
    if (!this.running) return 0;
    if (this._assistCut) return 1;
    if (this._trackLimiterDuty) return this._recentCuts / 16;
    const h = this._cutHistory;
    return ((h & 1) + (h >> 1 & 1) + (h >> 2 & 1) + (h >> 3 & 1)) / 4;
  }
  get idleRpm() { return this.p.idle; }
  get redlineRpm() { return this.p.redline; }
  get limiterRpm() { return this.p.limiter; }
  get inertia() { return this.p.inertia; }

  /** Full-throttle net torque from the curve (Nm). */
  wotTorque(rpm) {
    const c = this.p.curve;
    if (rpm < c[0][0]) return c[0][1] * Math.max(0.45, rpm / c[0][0]);
    return interpTable(c, rpm);
  }

  /** Friction torque (Nm, ≥0) – rings, bearings, valvetrain, oil pump, primary. */
  friction(rpm) {
    if (this.p.cycle === 2) {
      // Match twostroke.js: FMEP uses mean piston speed (m/s). Fan and
      // accessory torque at 6000 rpm: APN fan + drive 0.15 Nm, A35 drive 0.09 Nm.
      const speed = 2 * (this.p.stroke / 1000) * Math.abs(rpm) / 60;
      return (0.3 + 0.02 * speed + 0.0035 * speed * speed) * this._nmPerBar + (this._auto2 ? 0.09 : 0.15) * (rpm / 6000) ** 2;
    }
    // Scale the big single's speed term by mean piston speed for the short-stroke four.
    const n = Math.max(0, rpm) / 1000 * (this.firingOrder.length > 1 ? this.p.stroke / 82 : 1);
    return (0.72 + 0.12 * n + 0.04 * n * n) * this._nmPerBar;
  }

  /** Pumping loss at fully closed throttle (Nm), scaled by (1 - fill). */
  pumping(rpm) {
    const n = Math.max(0, rpm) / 1000;
    if (this.p.cycle === 2) return (0.1 + 0.015 * n) * this._nmPerBar;
    return (0.55 + 0.06 * n) * this._nmPerBar;
  }

  /** Volumetric fill 0..1 for throttle position thr at rpm. */
  fill(rpm, thr) {
    const a = Math.pow(Math.min(1, Math.max(0, thr)), 1.4);
    const k = 0.035 + 0.24 * Math.max(0, rpm) / 7000;
    return (a / Math.sqrt(a * a + k * k)) * Math.sqrt(1 + k * k);
  }

  /** Steady-state net crank torque (Nm) for a running engine at rpm & throttle (no limiter/governor). */
  torqueAt(rpm, throttle = 1) {
    const f = Math.min(1, this.fill(rpm, throttle));
    const fr = this.friction(rpm);
    return (this.wotTorque(rpm) + fr) * f - fr - this.pumping(rpm) * (1 - f);
  }

  _solveIdleThrottle() {
    let lo = 0, hi = 0.4;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (this.torqueAt(this.p.idle, mid) > 0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  /** Throttle actually seen by the engine: rider throttle or idle screw + governor, whichever is larger. */
  _effThrottle(thr) {
    const target = this.p.idle + this._flare;
    const err = (target - this.rpm) / 1000;
    const gov = Math.min(this.idleThrottle + 0.06, Math.max(0, this.idleThrottle + 0.11 * err + this._idleI));
    return Math.max(thr, gov);
  }

  /** Net crank torque this engine produces right now (deterministic, no side effects). */
  netTorque(throttle = this.throttle) {
    const rpm = this.rpm;
    const sgn = Math.tanh(this.omega / 4);
    if (this.running) {
      const thr = this._effThrottle(throttle);
      if (this._cut) {
        const f = this.fill(rpm, thr);
        return -(this.friction(rpm) + this.pumping(rpm) * (1 - f));
      }
      return this.torqueAt(rpm, thr);
    }
    // not running: friction + compression (throttle closed) + starter/kick
    let t = -(this.friction(rpm) + this.pumping(rpm) * 0.8 + this._compression) * sgn;
    if (this.starting) t += this._starterTorque();
    return t;
  }

  _starterTorque() {
    const p = this.p;
    if (this.startKind === 'electric') return Math.max(0, 34 * (1 - this.rpm / 380));
    // kick: the lever takes up its slack, then the leg winds the crank up through the stroke
    const ph = (this._startT - this._kickT0) / this._stroke;
    if (ph >= 0 && ph < 1) {
      const wT = KICK_RPM * (0.35 + 0.65 * Math.sin(Math.min(1, ph / 0.7) * Math.PI / 2)) * RPM2W;
      return Math.max(0, this.friction(this.rpm) + this.pumping(this.rpm) + this._compression + (p.inertia * (wT - this.omega)) / 0.05);
    }
    return 0;
  }

  start(kind) {
    if (this.running || this.starting) return false;
    this.startKind = kind || this.p.starter;
    this._cutHistory = this._recentCuts = 0;
    this.starting = true;
    this.stalled = false;
    this._cut = false; this._cutHard = false; this._fireRun = 0; this._limHold = 0;
    this._startT = 0;
    this._kicks = 0;
    this._kickT0 = 0;
    const r = this.rng();
    if (this.startKind === 'electric') this._catchAt = 0.55 + r * 0.45;
    else { // the first kick usually catches, late in the stroke
      const at = this._stroke * (0.62 + 0.36 * (r < 0.8 ? r / 0.8 : (r - 0.8) / 0.2));
      this._catchAt = r < 0.8 ? at : KICK_AGAIN + at;
    }
    this.events.push(this.startKind === 'kick' ? 'kick' : 'crank');
    return true;
  }

  stop() {
    const was = this.running || this.starting;
    this.running = false;
    this.starting = false;
    this.kick = 0;
    if (was) this.events.push('stopped');
  }

  /**
   * Advance the engine.
   * @returns {{rpm:number, torque:number, fired:boolean}}
   */
  step(dt, { throttle = 0, loadTorque = 0, clutch = 1, extraInertia = 0 } = {}) {
    if (!(dt > 0)) return { rpm: this.rpm, torque: this.torque, fired: false };
    // The shift assistant asks for the ignition cut step by step (bike/drivetrain.js). Whoever steps the engine without
    // it, such as the pause menu, gets the spark back.
    const assist = this.shiftCut;
    this._assistCut = assist; this.shiftCut = false;
    // The free-rev panel can send a whole display frame. Run the same
    // feedback loop as the 480 Hz driveline and retain any fire in the frame.
    if (this.firingOrder.length > 1 && dt > 1 / 480) {
      const steps = Math.ceil(dt * 480), before = this.fires;
      for (let i = 0; i < steps; i++) this.step(dt / steps, { throttle, loadTorque, clutch, extraInertia });
      this.fired = this.fires > before; this._assistCut = assist;
      return { rpm: this.rpm, torque: this.torque, fired: this.fired };
    }
    const thr = Math.min(1, Math.max(0, throttle));
    this.throttle = thr;
    const p = this.p;

    // start sequence bookkeeping
    if (this.starting) {
      this._startT += dt;
      if (this.startKind === 'kick') {
        const ph = this._startT - this._kickT0;
        this.kick = ph < this._stroke ? Math.sin((ph / this._stroke) * Math.PI / 2) : Math.max(0, 1 - (ph - this._stroke) / 0.3);
        if (ph > KICK_AGAIN && this._startT < this._catchAt) { this._kickT0 = this._startT; this.events.push('kick'); }
      }
      if (this._startT >= this._catchAt && this.rpm > 160) {
        this.starting = false;
        this.running = true;
        this._flare = this._auto2 ? 0 : 650; // avoid driving the centrifugal clutch on startup
        this._idleI = 0;
        this._caught = false;
        this.events.push('started');
      } else if (this._startT > 4) {
        this.starting = false; // gave up
      }
    } else if (this.kick > 0) this.kick = Math.max(0, this.kick - dt / 0.3);

    const T = this.netTorque(thr);
    const k = Math.min(1, Math.max(0, clutch));
    const I = p.inertia + extraInertia * k;
    const w0 = this.omega;
    this.omega += (dt * (T - loadTorque * k)) / I;
    // A long frame can carry the light crank through zero on shutdown.
    if (p.cycle === 2 && !this.running && !this.starting && !loadTorque && w0 * this.omega < 0) this.omega = 0;
    if (!this.running && !this.starting && Math.abs(this.omega) < 3 && Math.abs(loadTorque * k) < 8) this.omega *= Math.max(0, 1 - dt * 20);
    if (this.omega < -30) this.omega = -30;
    this.rpm = this.omega / RPM2W;
    this.torque = T;
    this.effThrottle = this.running ? this._effThrottle(thr) : 0;
    const indicated = this.running && !this._cut ? (this.wotTorque(this.rpm) + this.friction(this.rpm)) * this.fill(this.rpm, this.effThrottle) : 0;
    this.load = Math.min(1, Math.max(0, indicated / (p.peakTorque + this.friction(p.peakTorqueRpm))));

    // crank angle & combustion events
    const th0 = this.crankAngle;
    this.crankAngle += 0.5 * (w0 + this.omega) * dt;
    const t0 = this._t;
    this._t += dt;
    this._measureRev(th0, this.crankAngle, t0, dt);
    this.fired = false;
    const phases = this._ignitionPhases;
    const cyc = phases
      ? ignitionOrdinal(this.crankAngle, this.cycleAngle, phases)
      : Math.floor(this.crankAngle / this.sparkAngle);
    const previous = phases
      ? ignitionOrdinal(th0, this.cycleAngle, phases)
      : this.firingOrder.length > 1 ? Math.floor(th0 / this.sparkAngle) : this._cycle;
    if (cyc !== previous) {
      const crossed = cyc - previous;
      this._cycle = cyc;
      if (crossed > 0 && this.running) {
        // Preserve the single-cylinder CDI's one decision per step.
        const count = this.firingOrder.length > 1 ? crossed : 1;
        for (let i = cyc - count + 1; i <= cyc; i++) {
          this.lastCylinder = this.firingOrder[((i % this.firingOrder.length) + this.firingOrder.length) % this.firingOrder.length];
          this._cut = p.sparkCut && this._limiterDecide();
          this._recentCuts += Number(this._cut) - (this._cutHistory >>> 15);
          this._cutHistory = ((this._cutHistory << 1) | Number(this._cut)) & 0xffff;
          if (this._cut) { this.cuts++; this._fireRun = 0; this._limHold = 0.25; }
          else {
            this.fired = true;
            this.fires += !p.sparkCut && this.firingOrder.length === 1 ? crossed : 1;
            this._fireRun++;
          }
        }
      } else { this._cut = false; this._cutHard = false; }
    }
    this._limHold = Math.max(0, this._limHold - dt);
    this.limiter = this.running && this._cut;
    this.limiterActive = this.running && (this._cut || this._limHold > 0);

    // idle governor integrator + flare decay
    if (this.running) {
      const target = p.idle + this._flare;
      // Avoid winding the idle trim down during a long two-stroke coast.
      if (thr < this.idleThrottle + 0.02 && (p.cycle !== 2 || Math.abs(target - this.rpm) < 400)) {
        this._idleI = Math.min(0.03, Math.max(-0.03, this._idleI + dt * 0.02 * (target - this.rpm) / 1000));
      }
      this._flare *= Math.exp(-dt / 1.4);
      if (!this._caught && this.rpm > p.stallRpm + 150) this._caught = true;
      if (this._caught && this.rpm < p.stallRpm) {
        this.running = false;
        this.stalled = true;
        this._cut = false;
        this._cutHard = false;
        this.limiter = false;
        this.limiterActive = false;
        this.events.push('stalled');
      }
    }
    return { rpm: this.rpm, torque: T, fired: this.fired };
  }

  /**
   * Revolution timing (the CDI's pickup, one pulse per crank revolution): crossing times are
   * interpolated inside the step so the measurement doesn't depend on the step size.
   */
  _measureRev(th0, th1, t0, dt) {
    if (!(th1 > th0)) { if (th1 < th0) this._revAt = null; return; }
    const r0 = Math.floor(th0 / TAU), r1 = Math.floor(th1 / TAU);
    for (let k = r0 + 1; k <= r1; k++) {
      const tc = t0 + (dt * (k * TAU - th0)) / (th1 - th0);
      if (this._revAt != null && tc > this._revAt) this.revRpm = 60 / (tc - this._revAt);
      this._revAt = tc;
    }
  }

  /** Cut this cycle's spark? (params.js CDI: threshold, hysteresis, digital soft band) */
  _limiterDecide() {
    const p = this.p, c = p.cdi || {};
    // a stale measurement (first revolution after a start / reverse) falls back to the crank speed
    const m = this._revAt != null && this._t - this._revAt < 0.2 && this.revRpm > 0 ? this.revRpm : this.rpm;
    const thr = p.limiter - (c.margin ?? 100);
    if (m >= thr || (this._cutHard && m >= thr - (c.hyst || 0))) { this._cutHard = true; return true; }
    this._cutHard = false;
    const soft = c.soft || 0;
    if (soft > 0 && m >= thr - soft) {
      const x = (m - (thr - soft)) / soft;
      const n = Math.max(2, Math.round((c.nMax || 5) + (2 - (c.nMax || 5)) * x)); // skip 1 spark in n
      return this._fireRun >= n - 1;
    }
    return false;
  }

  /** Drain pending events. */
  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}

export default EngineSim;
