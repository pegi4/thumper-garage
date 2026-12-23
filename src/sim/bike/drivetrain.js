// ─────────────────────────────────────────────────────────────────────────────
// Drivetrain of BikePhysics (moved out of physics.js, behaviour-identical apart from
// the assist hooks marked "arcade"): gearbox (real ratios, shift cut, dog sync, auto
// blip, over-rev protection), clutch (lever + auto-clutch, stick/slip with lock
// detection), semi-implicit wheel/tyre solve (slip-ratio curve), brakes (ABS, linked
// in Easy) and the engine coupling that feeds EngineSim — i.e. the crank speed the
// physical engine sound is synthesised from. Installed as a mixin on BikePhysics.
// ─────────────────────────────────────────────────────────────────────────────
import { autoDrive, autoGear } from '../auto-drive.js';
import { shiftTiming, easeIn } from '../shift-timing.js';
import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

/** Tyre longitudinal friction curve: normalised force vs slip ratio. */
export function tyreCurve(k, kp = 0.12, slide = 0.8) {
  const a = Math.abs(k);
  let f;
  if (a <= kp) f = (a / kp) * (2 - a / kp); // smooth rise to the peak
  else f = 1 - (1 - slide) * smoothstep(kp, kp + 0.8, a);
  return Math.sign(k) * f;
}

class Drivetrain {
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
    if (this.tr.auto2) {
      if (!!g === !!this.gear) return false;
      this.gear = g ? autoGear(1, this.forwardSpeed * 3.6) : 0;
      this.engagement = this.clutchSlipRpm = this.slipRpm = this.loadTorque = 0;
      this.locked = false;
      return true;
    }
    if (g === this.gear) return false;
    const prev = this.gear;
    // over-rev protection (arcade): refuse a downshift that would blow past the limiter
    if (this.P.shiftProtect && g > 0 && g < prev && !this.crashed && this.rpmInGear(g) > this.engine.limiterRpm + 250) {
      this._event({ type: 'shiftDenied', gear: g, from: prev }, [g, prev]);
      return false;
    }
    this.gear = g;
    this.locked = false;
    // drive open and throttle shut, then the clutch bites: per bike, see shift-timing.js
    const S = (this._shiftS ||= shiftTiming(this.specs?.id));
    const cut = prev !== 0 && g !== 0 ? (g > prev ? S.up : S.down) : 0.0;
    this._shiftT = cut;
    this._biteT = cut > 0 ? Math.max(S.bite, S.gas) : 0;
    this._ignCut = !!S.cut && g > prev;
    this._syncT = prev !== 0 && g !== 0 ? 0.2 : 0; // dogs + clutch bite hard: crisp rpm drop / kick
    this._blipT = g > 0 && g < prev && this.P.blip && this.config.autoClutch ? 0.16 : 0;
    if (g === 0) this._event({ type: 'neutral', gear: 0, from: prev }, []);
    else this._event({ type: 'shift', gear: g, from: prev, cutMs: Math.round(cut * 1000) }, [g, prev]);
    return true;
  }
  shiftUp() { return this.gear < this.tr.gears ? this.setGear(this.gear + 1) : false; }
  /** Down from 1st stays in 1st (like the real box: N sits between 1st and 2nd, reached with N only);
   *  down from N clicks into 1st. */
  shiftDown() { return this.gear > 1 ? this.setGear(this.gear - 1) : this.gear === 0 ? this.setGear(1) : false; }

  /** Contact-patch velocity along the ground tangent. */
  _contactSpeed(w, fh, l) {
    if (!w.contact) return this.vel.dot(fh);
    const t = _v2.copy(fh).addScaledVector(w.normal, -fh.dot(w.normal)).normalize();
    const r = _v3.copy(w.contactPoint).sub(this.pos);
    const vc = _v1.copy(l).multiplyScalar(this.pitchRate).cross(r).add(this.vel);
    return vc.dot(t);
  }

  /**
   * Semi-implicit wheel solve. Returns new omega and sets w.Fx (tyre force along the ground).
   * T = driving torque on the wheel, I = effective inertia, Tf = friction torque magnitude (brake + rolling).
   */
  /**
   * Load the tyre can use for longitudinal force. Easy/Normal: transient spikes (a wheel slamming
   * into a log face or a bank toe) are capped against the quasi-static load, so a suspension spike
   * doesn't turn into a 30 g tyre "grab"; braking load transfer (slower) is untouched.
   */
  _tyreLoad(w) {
    const env = this.P.envelope || 0;
    if (!env) return w.N;
    const cap = 2 * (w.Nq || 0) + 500;
    return w.N > cap ? cap : w.N;
  }

  _wheel(w, v, T, I, Tf, dt) {
    const omega0 = w.omega;
    let omega;
    const Nt = this._tyreLoad(w);
    let resistanceInertia = I;
    if (w.contact && w.N > 1) {
      const Fpk = w.mu * Nt;
      const vden = Math.max(Math.abs(v), 2.5);
      const kp = w.kp;
      const a = (2 * Fpk) / (kp * vden); // initial slope of the curve
      const r = w.r;
      omega = (I * omega0 + dt * (T + r * a * v)) / (I + dt * r * r * a);
      // Light APN wheels: brake and rolling torques must see the same implicit
      // tyre reaction as drive torque. Applying them to I alone multiplies
      // braking as speed falls and pitches the bike over on a full stop.
      if (this.c.implicitBrakes) resistanceInertia += dt * r * r * a;
      const braked = this.c.implicitBrakes
        ? Math.sign(omega) * Math.max(0, Math.abs(omega) - dt * Tf / resistanceInertia)
        : omega;
      const k1 = (braked * r - v) / vden;
      // At sustained high drive torque the linear tangent overstates the
      // tyre reaction seen by the wheel relative to Fx on the chassis.
      // Solve tyreCurve's rising quadratic branch exactly for the Fazer and F 900 XR.
      // |k1| = |k| - b*k². Use the smaller root, stable near zero.
      let saturated = Math.abs(k1) > kp;
      if (this.c.quadraticTyre) {
        const b = (1 - I / resistanceInertia) / (2 * kp);
        saturated = Math.abs(k1) > kp * (1 - b * kp);
        if (!saturated) {
          const k = 2 * k1 / (1 + Math.sqrt(Math.max(0, 1 - 4 * b * Math.abs(k1))));
          omega += (k - k1) * vden / r;
        }
      }
      if (saturated) {
        // saturated: explicit with the sliding force at the current slip
        const k0 = (omega0 * r - v) / vden;
        const F = Fpk * tyreCurve(Math.abs(k0) > kp ? k0 : Math.sign(k1) * kp * 1.0001, kp, w.slide);
        omega = omega0 + (dt * (T - r * F)) / I;
        resistanceInertia = I;
      }
    } else {
      omega = omega0 + (dt * T) / I;
    }
    // brakes / rolling resistance (friction: can hold the wheel at zero)
    const dw = (dt * Tf) / resistanceInertia;
    w.locked = false;
    if (Math.abs(omega) <= dw) { omega = 0; w.locked = Tf > 30; }
    else omega -= Math.sign(omega) * dw;
    // final tyre force for the chassis
    if (w.contact && w.N > 1) {
      const vden = Math.max(Math.abs(v), 2.5);
      w.kappa = (omega * w.r - v) / vden;
      w.Fx = w.mu * Nt * tyreCurve(w.kappa, w.kp, w.slide);
    } else { w.kappa = 0; w.Fx = 0; }
    w.domega = (omega - omega0) / dt;
    w.omega = omega;
    w.angle -= omega * dt;
    return omega;
  }

  /** The rear wheel stops within ~50 ms and slides on (the implicit solve above holds it just under lock). */
  _lockRear(w, v, dt) {
    const omega0 = w.omega;
    w.omega *= Math.exp(-dt / 0.05);
    if (Math.abs(w.omega) < 1) w.omega = 0;
    w.kappa = (w.omega * w.r - v) / Math.max(Math.abs(v), 2.5);
    w.Fx = w.mu * this._tyreLoad(w) * tyreCurve(w.kappa, w.kp, w.slide);
    w.locked = w.omega === 0;
    w.domega = 0; // the brake reacts against the frame: no pitch kick
    w.angle -= (w.omega - omega0) * dt;
  }

  _drivetrain(dt, f, u, l, fh) {
    const inp = this.input, eng = this.engine, c = this.c, P = this.P;
    const rear = this.rear, front = this.front;
    if (this._shiftT > 0) this._shiftT = Math.max(0, this._shiftT - dt);
    if (this._blipT > 0) this._blipT = Math.max(0, this._blipT - dt);
    if (this._syncT > 0 && this._shiftT <= 0) this._syncT = Math.max(0, this._syncT - dt);
    if (this._biteT > 0 && this._shiftT <= 0) this._biteT = Math.max(0, this._biteT - dt);
    // arcade: twist the throttle in neutral at a standstill → it clicks into 1st
    // Countdown may hold both brakes while the rider revs in neutral.
    const hold = this.tr.auto2 && (inp.clutch >= 0.99 ||
      (!this.gear && inp.frontBrake >= 0.99 && inp.rearBrake >= 0.99 && inp.throttle <= 0.25));
    if (this.tr.auto2 && !hold && !this.reversing && eng.running && inp.throttle > 0.02 && !this.gear) this.setGear(1);
    if (!this.tr.auto2 && P.autoFirst && this.gear === 0 && eng.running && inp.throttle > 0.25 && this.speed < 2.5 && this.config.autoClutch && !this.reversing) this.setGear(1);
    eng.shiftCut = this._shiftT > 0 && this._ignCut === true;
    const Gr = this.G;
    const eff = this.tr.efficiency;

    // clutch engagement: lever (friction zone 0.22..0.82) and auto-clutch
    const lever = clamp(inp.clutch, 0, 1);
    let e = 1 - smoothstep(0.22, 0.82, lever);
    const idle = eng.idleRpm;
    if (!this.tr.auto2 && this.config.autoClutch && Gr > 0) {
      if (this._acEngaged && (eng.rpm < idle + 80 || !eng.running)) this._acEngaged = false;
      let ea = this._acEngaged ? 1 : smoothstep(idle + 300, idle + 2600, eng.rpm) * (eng.running ? 1 : 0);
      // rolling in gear: engage from the wheel side too (engine braking, no free-wheeling)
      const wheelRpm = (Gr * rear.omega * 30) / Math.PI;
      if (eng.running) ea = Math.max(ea, smoothstep(idle + 450, idle + 1500, wheelRpm));
      if (!this._acEngaged && this.locked && eng.rpm > idle + 400) this._acEngaged = true;
      // never let it stall: slip the clutch when the engine is dragged under idle
      if (eng.running) ea *= smoothstep(eng.p.stallRpm + 60, idle - 50, eng.rpm) * 0.85 + 0.15 * (eng.rpm > idle ? 1 : 0);
      // arcade: paddling backwards / pivoting at a standstill — the clutch stays out
      if (this.reversing) ea = 0;
      e = Math.min(e, ea);
    }
    // a gear change: clutch out while the drive is open, then it slips home (shift-timing.js)
    let gas = 1;
    if (this._shiftT > 0) e = 0;
    else if (this._biteT > 0) {
      const S = this._shiftS, into = Math.max(S.bite, S.gas) - this._biteT;
      e *= easeIn(S.bite - into, S.bite); gas = easeIn(S.gas - into, S.gas);
    }
    // Easy/Normal: rear brake alone while steering (both brakes = just stop hard) = clutch in, rear locked, the bike swings round (arcade.js, brake
    // slide). Letting go bites the clutch again, so gas right after it carries on as a power slide
    const slideBrake = P.brakeLock && !c.rearAbs && rear.contact && inp.rearBrake > 0.5 && inp.frontBrake < 0.3 && Math.abs(inp.lean) > 0.2 && this.forwardSpeed > 3.5;
    if (slideBrake && !this.tr.auto2) { e = 0; this._acEngaged = false; }
    this.engagement = e;
    let thr = this._shiftT > 0 && !(this._blipT > 0) ? 0 : inp.throttle * gas;
    // auto-blip on a down-shift: lift the revs to the new gear's speed
    if (this._blipT > 0 && eng.running && eng.rpm < this.rpmInGear(this.gear) - 150) thr = Math.max(thr, 0.7);
    const wheelieA = this.config.autoBalance && P.wheelieHold > 0;
    const bal = this.balanceAngle;
    if (wheelieA && rear.contact && !front.contact) thr *= 1 - smoothstep(bal - 0.3 * P.wheelieHold, bal - 0.02, this.wheelieAngle);
    if (rear.contact && rear.kappa > P.tcSlip) thr *= Math.max(0.1, 1 - (rear.kappa - P.tcSlip) * 3);
    // dogs + clutch bite hard after a shift: the revs drop onto the new ratio within ~100 ms of the press
    const Tcap = e * 1.7 * eng.p.peakTorque * (this._syncT > 0 ? Math.max(this.tr.syncBoost, this._shiftS?.grip || 1) : 1);

    const vR = this._contactSpeed(rear, fh, l);
    const vF = this._contactSpeed(front, fh, l);
    let fb = clamp(inp.frontBrake, 0, 1);
    let rb = clamp(inp.rearBrake, 0, 1);
    // arcade (Easy): linked brakes — the brake key/trigger also works the rear
    if (P.linked) rb = Math.max(rb, 0.47 * fb);
    // arcade: paddling backwards — S is the "go back" control, not a brake
    if (this.reversing) { fb = 0; rb = 0; }
    // wheelie assist: dab the rear brake near the balance point (as a rider would)
    if (wheelieA && rear.contact && !front.contact) rb = Math.max(rb, smoothstep(bal - 0.18, bal + 0.06, this.wheelieAngle));
    // rider assists: ease the front brake in a big stoppie
    if (P.abs && rear.contact === false && front.contact) { const ask = Math.max(0, -(inp.pitch || 0)) * 0.3; fb *= 1 - smoothstep(0.1 + ask, 0.3 + ask, -this.wheelieAngle); }
    let TbF = fb * c.frontBrakeMax;
    // cornering ABS: never more brake torque than the (lean-reduced) tyre grip can take
    if (P.abs && front.contact) TbF = Math.min(TbF, 0.97 * front.mu * front.N * front.r + 20);
    // Factory front ABS also works in Sim, without linked braking or pitch assistance.
    else if (c.frontAbs && front.contact) TbF = Math.min(TbF, 0.97 * front.mu * front.N * front.r);
    let TbR = rb * c.rearBrakeMax;
    // linked + ABS (Easy): the rear is held just under lock too (skids only from the pedal alone)
    if (P.linked && P.abs && rear.contact && inp.rearBrake < 0.5) TbR = Math.min(TbR, 0.95 * rear.mu * rear.N * rear.r + 10);
    // Factory rear channel also covers pedal-only stops, independently of ride assists.
    if (c.rearAbs && rear.contact) TbR = Math.min(TbR, 0.95 * rear.mu * this._tyreLoad(rear) * rear.r);
    let TfR = TbR + (rear.contact ? rear.crr * rear.N * rear.r : 2);
    let TfF = TbF + (front.contact ? front.crr * front.N * front.r : 2);

    // The quadratic solve reaches peak grip at the actual tyre force.
    // On mud, rolling resistance alone consumes nearly 30% of that budget.
    // Leave room for it before the ABS channels reach sliding friction.
    if (c.quadraticTyre) {
      if (c.frontAbs && front.contact) TfF = Math.min(TfF, 0.97 * front.mu * this._tyreLoad(front) * front.r);
      if (c.rearAbs && rear.contact) TfR = Math.min(TfR, 0.95 * rear.mu * this._tyreLoad(rear) * rear.r);
    }

    // front wheel: free
    this._wheel(front, vF, 0, front.inertia, TfF, dt);

    // arcade (Easy): only part of the engine-braking torque reaches the chassis; the engine
    // still follows the wheel exactly, so overrun rpm, decel pops and the sound are unchanged
    const ebShare = P.engineBrakeShare ?? 1;
    const wE0 = eng.omega;
    if (this.tr.auto2) {
      const axle = autoDrive(this, eng, dt, thr, rear.omega, rear.r, rear.inertia, eff, hold || this.reversing);
      this._wheel(rear, vR, axle, rear.inertia, TfR, dt);
    } else if (Gr <= 0 || e < 0.005 || Tcap < 0.5) {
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
        let Tw = Gr * Te * eff * (Te < 0 ? ebShare : 1);
        if (Te < 0 && P.engineBrakeMax) Tw = Math.max(Tw, -P.engineBrakeMax * this.c.mass * rear.r);
        const w1 = this._wheel(rear, vR, Tw, Ieff, TfR, dt);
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
        let Tw = Gr * Tc * (Tc > 0 ? eff : ebShare / eff);
        if (Tc < 0 && P.engineBrakeMax) Tw = Math.max(Tw, -P.engineBrakeMax * this.c.mass * rear.r);
        // shift shock: the dogs slam the flywheel onto the new ratio; what the tyre can't take
        // is lost in the chain/cush drive (crisp rpm drop without a silly wheelspin)
        if (this._syncT > 0 && rear.contact) { const lim = rear.mu * rear.N * rear.r * 1.1 + 30; Tw = clamp(Tw, -lim, lim); }
        this._wheel(rear, vR, Tw, rear.inertia, TfR, dt);
        const slip1 = eng.omega - Gr * rear.omega;
        if (Math.sign(slip1) !== Math.sign(slip0) || Math.abs(slip1) < 2) this.locked = true;
      }
    }
    if (slideBrake) this._lockRear(rear, vR, dt);
    this._dOmegaE = (eng.omega - wE0) / dt;
    this.clutchSlipRpm = this.tr.auto2 ? Math.abs(this.slipRpm) : Gr > 0 ? Math.abs(eng.omega - Gr * rear.omega) * 30 / Math.PI : 0;
    this.limiter = eng.limiter;

    // skid detection for sound/effects
    const skid = (rear.contact && (rear.locked || rear.kappa < -0.35) && Math.abs(vR) > 2) || (front.contact && front.locked && Math.abs(vF) > 2) || (rear.contact && Math.abs(this.drift) > 0.25 && this.speed > 3);
    if (skid && !this._skidding) this._event({ type: 'skid', strength: Math.min(1, this.speed / 15) }, []);
    this._skidding = skid;
  }
}

/** Install the drivetrain methods/getters on a class (BikePhysics). */
export function installDrivetrain(cls) {
  const d = Object.getOwnPropertyDescriptors(Drivetrain.prototype);
  delete d.constructor;
  Object.defineProperties(cls.prototype, d);
}
