// ─────────────────────────────────────────────────────────────────────────────
// LiveDrive — what sits between the game's per-frame controls and the engine model while the ride (or the garage)
// drives it ('follow' mode). Runs on the audio thread (engine.worklet.js) and in the ScriptProcessor fallback.
//
//  1. Control ramps. The page sets rpm / throttle / load / clutch / speed once per animation frame. Each new value is
//     reached in a straight line over the measured frame interval (one frame of lag, at most 80 ms), so a phone at
//     20 fps no longer turns a pull into pitch steps.
//  2. Rev limiter. A single cuts whole cycles. Sampling "is this cycle cut" once per frame turned fire-cut-fire-cut
//     into one long cut below 40 fps. `limiter` may be a duty 0..1 (EngineSim.limiterDuty): the cut cycles are then
//     placed here, one decision per engine cycle, whatever the frame rate. Multi-cylinder models place their own.
//  3. Starting. EngineSim decides when the engine catches. Until then the ignition stays off and the starter or the
//     rider's leg turns the crank against the model's own compression, so you hear the compression strokes pass and
//     the first real firing. (Before, the model fired from the first revolution: an XR650R kick revved to 3,300 rpm
//     before the simulator had it running, then fell to 300 and hunted.)
//  4. Idle. The injected engines carry their own idle-speed controller. EngineSim already holds the idle, so there were
//     two governors with two targets on one crank and the FZ6 idle hunted by ±280 rpm three times a second. Off here;
//     release() gives it back to the Engine Lab.
//
// render(eng, v, L, R, offset, n) is allocation-free. Free mode (Engine Lab) does not use this file.
// ─────────────────────────────────────────────────────────────────────────────
const TAU = Math.PI * 2, RPM = TAU / 60;
const RAMPED = [0, 1, 2, 4, 5]; // rpm, throttle, load, clutch, speed; gear, running and limiter switch at once
const SUB = 16;                 // samples per crank-torque step while starting (a compression passes in ≈ 1000)
const TEETH = 17;               // kick gear teeth passing the ratchet per crank turn (order of magnitude, estimate)

export class LiveDrive {
  constructor() {
    this.cur = new Float64Array(10); this.to = new Float64Array(10); this.raw = new Float64Array(10).fill(NaN);
    this.left = 0; this.since = 0; this.T = 0;
    this.acc = 0.75; this.cycle = NaN; this.cut = 0; this.duty = 0;
    this.crank = false; this.kind = ''; this.t = 0; this.dead = 0; this.lastRpm = 0; this.push = 0; this.tooth = 0; this.wm = 0; this.help = 0; this.knock = null; this.isc = false;
    this.seed = 0x1D872B41;
  }

  _rnd() { let s = this.seed; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.seed = s >>>= 0; return s / 4294967296; }

  /** 'start': the model sets itself up; its own kick, starter knock and ignition are taken over until it catches. */
  start(eng, kind) {
    const lever = eng.excLever, head = eng.excHead, thump = eng.excThump, block = eng.excBlock;
    eng.event({ type: 'start', kind });
    eng.excLever = lever; eng.excHead = head; eng.excThump = thump; eng.excBlock = block; // single-sample knocks at t = 0
    if (eng.misc) eng.misc.e1 = eng.misc.e2 = 0;
    this.kind = eng.startKind; eng.kickT = -1; eng.ign = false;
    // The two-stroke model primes a hot cylinder, so a large first charge detonated with a single loud ping. Parts are
    // cold here: no end-gas knock until the engine has run for half a second.
    if (this.knock == null && 'knockOn' in eng) this.knock = eng.knockOn;
    this.crank = true; this.t = 0; this.dead = 0; this.lastRpm = 0; this.push = 0; this.wm = Math.max(0, eng.w);
  }
  /** the model runs on its own again (free mode) */
  release(eng) { if (this.isc) { eng.isc = true; this.isc = false; } }
  stop() { this.crank = false; this.help = 0; }
  _knock(eng, on) { if (this.knock == null || !('knockOn' in eng)) return; eng.knockOn = on ? this.knock : false; if (on) this.knock = null; }

  render(eng, v, L, R, offset, n) {
    this.block(eng, v, n);
    if (!this.crank && !(this.help > 0)) { eng.render(L, R, offset, n); return; }
    for (let i = 0; i < n; i += SUB) {
      const m = Math.min(SUB, n - i);
      if (this.crank) eng.c.rpm = this._cranking(eng, v, m / eng.fs); else this._helping(eng, v, m / eng.fs);
      eng.render(L, R, offset + i, m);
    }
  }

  /** Set the model's controls for the next n samples. v: rpm, throttle, load, gear, clutch, speed, running, limiter, loadTorque, extraInertia */
  block(eng, v, n) {
    const c = this.cur, to = this.to, raw = this.raw, fs = eng.fs, dt = n / fs;
    if (eng.isc) { eng.isc = false; eng.iscGain = 1; eng.iscIgn = 0; this.isc = true; }
    let fresh = false;
    for (let i = 0; i < 10; i++) if (v[i] !== raw[i]) { fresh = true; if (i === 0 && raw[0] !== raw[0]) this.T = -1; raw[i] = v[i]; }
    this.since += n;
    if (fresh) {
      const first = this.T < 0;
      // an idle page repeats the same values: a long gap is not a frame interval
      const gap = this.since;
      if (gap < 0.2 * fs) this.T = this.T > 0 ? this.T + 0.3 * (gap - this.T) : gap;
      this.since = 0;
      for (const i of RAMPED) { to[i] = v[i]; if (first) c[i] = v[i]; }
      this.left = first ? 0 : Math.max(n, Math.min(0.08 * fs, this.T));
      if (first) this.T = 0;
    }
    const k = this.left > n ? n / this.left : 1;
    for (const i of RAMPED) c[i] += (to[i] - c[i]) * k;
    this.left = Math.max(0, this.left - n);
    c[3] = v[3]; c[6] = v[6]; c[8] = v[8] || 0; c[9] = v[9] || 0;
    c[7] = eng.nCyl > 1 ? v[7] : this._limiter(eng, v[7]);
    eng.setControls(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]);
    eng.c.loadTorque = c[8]; eng.c.extraInertia = c[9];
  }

  /** duty → cut (1) or fire (0) for the engine cycle that sparks next */
  _limiter(eng, duty) {
    if (!(duty > 0)) { this.duty = this.cut = 0; this.acc = 0.75; return 0; } // the first cut comes on the next cycle
    if (duty >= 1) return 1;
    const cycle = Math.floor(eng.th / (2 * TAU) + 0.2); // decide 144° before the firing TDC, ahead of any spark advance
    if (cycle !== this.cycle) { this.cycle = cycle; this.acc += duty; this.cut = this.acc >= 1 ? 1 : 0; this.acc -= this.cut; }
    return this.cut;
  }

  _cranking(eng, v, dt) {
    const w = eng.w, simW = v[0] * RPM;
    this.t += dt;
    this.wm += (Math.max(0, w) - this.wm) * Math.min(1, dt / 0.06);
    if (v[6]) {
      // caught: the spark is on and the speed loop takes over from the speed the crank really has
      this.crank = false; eng.ign = true;
      this._seedSpeed(eng, Math.max(20, this.wm));
      eng.starterOn = false; // the freewheel lets go at once, no knock
      this.help = 0.5;
      return this.cur[0];
    }
    if (simW < 0.5 && this.t > 0.3) { this.dead += dt; if (this.dead > 0.6) { this.crank = false; eng.starterOn = false; return 0; } } else this.dead = 0;
    eng.ign = false; eng.kickT = -1; this._knock(eng, false);
    const J = this._J(eng);
    let dw = 0;
    if (this.kind === 'kick') {
      // the leg: pushes while the simulated stroke accelerates or holds the crank, limited by what a leg can do
      const going = simW > 8 && simW >= this.lastRpm - 0.02;
      this.push += ((going ? 1 : 0) - this.push) * Math.min(1, dt / 0.02);
      if (simW > w) dw = this.push * Math.min(this._leg(eng) / J * dt, (simW - w) * (1 - Math.exp(-dt / 0.004)));
      if (this.push > 0.3 && w > 3) { // kick gear teeth on the ratchet: a faint purr, not a knock
        this.tooth += w * dt / TAU * TEETH;
        if (this.tooth >= 1) { this.tooth %= 1; eng.excLever += 0.035 * this.push * (0.4 + this._rnd()); eng.excHead += 0.01 * this._rnd(); }
      }
    } else {
      // Starter motor: high torque at rest, free speed a third over the simulator's cranking speed. It pulls through
      // each compression and is overrun on each expansion. The model's own motor (which only knows 760 rpm) is replaced.
      eng.starterOn = true; eng.starterT = 0;
      const vol = eng.Vd * Math.max(1, eng.nCyl || 1) / 6.44e-4;
      const own = eng.nCyl > 1 ? 62 * Math.max(1, vol * 0.805) : 62;
      const free = Math.max(24, 1.45 * simW), on = Math.min(1, this.t / 0.05);
      const a = on * 150 * Math.max(0.6, vol) / J * dt;
      if (w < free) dw = (w + a) / (1 + a / free) - w;
      dw -= own * Math.max(0, 1 - w / 80) / J * dt;
    }
    this.lastRpm = simW;
    eng.w = w + dw;
    return Math.min(60, v[0]); // below the speed loop's threshold: nothing but torque turns the crank
  }

  /** The first weak firings do not carry the crank over compression alone: the leg or the starter is still on it. */
  _helping(eng, v, dt) {
    this.help = v[6] ? this.help - dt : 0;
    if (this.help > 0) this._knock(eng, false); else this._knock(eng, true);
    eng.starterAmp *= 1 - dt / 0.012;
    const w = eng.w, want = 0.85 * v[0] * RPM;
    if (want > w) eng.w = w + Math.min(0.5 * this._leg(eng) / this._J(eng) * dt, (want - w) * (1 - Math.exp(-dt / 0.012)));
  }
  _leg(eng) { return eng.kickTq > 0 ? 1.3 * eng.kickTq : 210 * eng.Vd * Math.max(1, eng.nCyl || 1) / 6.44e-4; }
  _J(eng) { return eng.J * (eng.phys?.flywheel || 1); }

  /** The follow loop compares the target with a one-cycle mean of the crank speed. At a start that mean is still zero. */
  _seedSpeed(eng, w) {
    if (eng.wBins) { eng.wBins.fill(w); eng.wSum = w * eng.wBins.length; }
    if (eng.wBins2) { eng.wBins2.fill(w); eng.wSum2 = w * eng.wBins2.length; }
    eng.Ipll = 0; eng.wTargetS = eng.wTargetPrev = w;
    this.cur[0] = w / RPM; this.to[0] = this.raw[0]; this.left = 0.05 * eng.fs;
  }
}

export default LiveDrive;
