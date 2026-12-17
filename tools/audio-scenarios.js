// Shared test/demo scenarios for the engine sound (used by tools/audio-test.html,
// tools/audio-render.mjs and tools/audio-demo.html). Plain JS, no DOM, runs in Node too.
//
// LiteEngine is a deliberately tiny rpm model (NOT the real src/sim/engine-sim.js)
// so the audio can be exercised standalone: idle hunting, throttle response,
// rev limiter bounce, start (kick / electric) and run-down.

export class LiteEngine {
  constructor(voice) {
    this.idle = voice.idleRpm || 1300;
    this.red = voice.redlineRpm || 7000;
    this.lim = voice.limiterRpm || 7400;
    this.starter = voice.starter || 'electric';
    this.ratios = voice.ratios || [2.5, 1.7, 1.3, 1.05, 0.88];
    this.primary = voice.primaryRatio || 2.6;
    this.rpm = 0; this.running = false; this.starting = false; this.kind = 'electric';
    this.t = 0; this.cut = 0; this.limiter = false; this.flare = 0;
    this.catchAt = 1;
  }
  start(kind) {
    if (this.running || this.starting) return;
    this.kind = kind || (this.starter === 'kick' ? 'kick' : 'electric');
    this.starting = true; this.t = 0;
    // kick: first kick doesn't catch, second does; electric: ~0.9 s of cranking
    this.catchAt = this.kind === 'kick' ? 1.02 : 0.95;
  }
  stop() { this.running = false; this.starting = false; }
  /** free-revving / generic step. drag = extra decel (rpm/s) from load. */
  step(dt, throttle, drag = 0) {
    const thr = Math.max(0, Math.min(1, throttle));
    this.limiter = false;
    if (this.starting) {
      this.t += dt;
      if (this.kind === 'kick') {
        const t = this.t % 0.9;
        this.rpm = t < 0.06 ? 560 * t / 0.06 : t < 0.42 ? 560 * (1 - 0.75 * (t - 0.06) / 0.36) : Math.max(0, 140 * (1 - (t - 0.42) / 0.1));
      } else this.rpm = Math.min(380, this.t / 0.12 * 380);
      if (this.t >= this.catchAt) { this.starting = false; this.running = true; this.rpm = Math.max(this.rpm, 600); this.flare = 1; }
      return this.rpm;
    }
    if (this.running) {
      let target = this.idle * (1 + 0.55 * this.flare) + Math.pow(thr, 0.9) * (this.lim * 1.08 - this.idle);
      this.flare *= Math.exp(-dt / 0.45);
      if (this.cut > 0) {
        this.cut -= dt; this.limiter = true;
        this.rpm -= 2600 * dt;
      } else {
        const tau = target > this.rpm ? 0.26 - 0.1 * thr : 0.5;
        this.rpm += (target - this.rpm) * (1 - Math.exp(-dt / tau)) - drag * dt;
        if (this.rpm >= this.lim) { this.rpm = this.lim; this.cut = 0.04; this.limiter = true; }
      }
      if (this.rpm < 400) { this.running = false; }
    } else {
      this.rpm = Math.max(0, this.rpm - (500 + 0.9 * this.rpm) * dt);
    }
    return this.rpm;
  }
}

/** Wraps the real src/sim/engine-sim.js EngineSim in the LiteEngine interface used by the scenarios. */
export class SimAdapter {
  constructor(EngineSim, specs, voice) {
    this.sim = new EngineSim(specs, { seed: 4242 });
    this.idle = this.sim.idleRpm || voice.idleRpm; this.red = this.sim.redlineRpm || voice.redlineRpm; this.lim = this.sim.limiterRpm || voice.limiterRpm;
    this.starter = voice.starter; this.ratios = voice.ratios; this.primary = voice.primaryRatio;
  }
  get rpm() { return this.sim.rpm; }
  set rpm(r) { this.sim.rpm = r; this.sim.omega = (r * Math.PI) / 30; }
  get running() { return this.sim.running; }
  set running(b) { this.sim.running = b; }
  get starting() { return this.sim.starting; }
  get limiter() { return this.sim.limiter; }
  set limiter(b) { this.sim.limiter = b; }
  get load() { return this.sim.load; }
  start(kind) { return this.sim.start(kind); }
  stop() { this.sim.stop(); }
  step(dt, throttle) { this.sim.step(dt, { throttle }); if (this.sim.takeEvents) this.sim.takeEvents(); return this.sim.rpm; }
}

const S = () => ({ rpm: 0, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: false, limiter: false });

/**
 * Scenario factory. Returns { dur, frame(t, dt, api) } where api = { update(state), playStart(kind), playStop(), sfx(name, s) }.
 * `holds` (optional) lists steady segments [{t0, t1, rpm}] for periodicity analysis.
 */
export function makeScenario(name, voice, opts = {}) {
  const useSim = opts.EngineSim && opts.specs && ['idle', 'rev', 'decel', 'start'].includes(name);
  const eng = useSim ? new SimAdapter(opts.EngineSim, opts.specs, voice) : new LiteEngine(voice);
  const st = S();
  const idle = eng.idle;
  const push = (api, thr, extra) => {
    st.rpm = eng.rpm; st.throttle = thr; st.running = eng.running; st.limiter = eng.limiter;
    if (useSim) st.load = eng.load;
    if (extra) Object.assign(st, extra);
    api.update(st);
  };
  const runningAtIdle = () => { eng.running = true; eng.rpm = idle; };

  switch (name) {
    case 'idle': {
      runningAtIdle();
      return { dur: 6, holds: [{ t0: 0.5, t1: 6, rpm: idle }], frame(t, dt, api) { eng.step(dt, 0); push(api, 0); } };
    }
    case 'rev': {
      runningAtIdle();
      const thrAt = (t) => (t < 1.2 ? 0 : t < 2.5 ? 1 : t < 4.4 ? 0 : t < 4.75 ? 0.5 : t < 5.8 ? 0 : t < 6.9 ? 0.6 : 0);
      return { dur: 9, frame(t, dt, api) { const th = thrAt(t); eng.step(dt, th); push(api, th); } };
    }
    case 'decel': {
      runningAtIdle();
      const thrAt = (t) => { const k = t % 3; return t < 0.6 ? 0 : k > 0.6 && k < 1.7 ? 0.85 : 0; };
      return { dur: 9, frame(t, dt, api) { const th = thrAt(t); eng.step(dt, th); push(api, th); } };
    }
    case 'start': {
      let started = false, stopped = false;
      return {
        dur: 7.5,
        frame(t, dt, api) {
          if (!started && t >= 0.4) { started = true; const k = voice.starter === 'kick' ? 'kick' : 'electric'; eng.start(k); api.playStart(k); }
          if (!stopped && t >= 5.4) { stopped = true; eng.stop(); api.playStop(); }
          const th = t > 3.6 && t < 3.85 ? 0.55 : t > 4.4 && t < 4.6 ? 0.3 : 0;
          eng.step(dt, th); push(api, th);
        },
      };
    }
    case 'kickfail': { // kick sequence without catching (3 kicks)
      let started = false;
      return { dur: 3.5, frame(t, dt, api) { if (!started && t >= 0.2) { started = true; api.playStart('kick'); } push(api, 0, { rpm: 0, running: false }); } };
    }
    case 'sweep': {
      // direct rpm control (no LiteEngine): steady holds for periodicity + slow ramps for continuity
      const pts = [[0, idle, 0], [2, idle, 0], [2.6, 2500, 0.2], [4.1, 2500, 0.2], [4.7, 4000, 0.4], [6.2, 4000, 0.4], [6.8, 5500, 0.65], [8.3, 5500, 0.65], [9.3, idle, 0.08], [10.5, idle, 0]];
      const at = (t) => {
        for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) {
          const a = pts[i - 1], b = pts[i], u = (t - a[0]) / (b[0] - a[0] || 1);
          return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
        }
        return [pts[pts.length - 1][1], pts[pts.length - 1][2]];
      };
      return {
        dur: 10.5,
        holds: [{ t0: 0.4, t1: 2, rpm: idle }, { t0: 2.7, t1: 4.1, rpm: 2500 }, { t0: 4.8, t1: 6.2, rpm: 4000 }, { t0: 6.9, t1: 8.3, rpm: 5500 }],
        ramps: [[2, 2.6], [4.1, 4.7], [6.2, 6.8], [8.3, 9.3]],
        rpmAt: (t) => at(t)[0],
        frame(t, dt, api) { const [r, th] = at(t); push(api, th, { rpm: r, running: true, limiter: false }); },
      };
    }
    case 'ride': {
      runningAtIdle();
      let gear = 0, clutch = 1, speed = 0, shiftT = -1, landed = false, skidded = false;
      const fin = 3.0, rw = 0.33;
      const overall = (g) => eng.primary * eng.ratios[g - 1] * fin;
      return {
        dur: 13,
        frame(t, dt, api) {
          let th = 0;
          if (t > 0.4 && gear === 0) { clutch = 0; api.sfx('clutch'); gear = 1; api.sfx('shift'); }
          if (gear >= 1 && t < 1.2) { clutch = Math.min(1, (t - 0.4) / 0.8); th = 0.45; }
          else if (t < 9) th = shiftT >= 0 ? 0 : 0.9;
          else if (t < 12) th = 0;
          if (gear >= 1 && t >= 1.2 && t < 9 && eng.rpm > eng.red - 600 && gear < eng.ratios.length && shiftT < 0) { shiftT = 0; }
          if (shiftT >= 0) { shiftT += dt; if (shiftT > 0.1 && shiftT - dt <= 0.1) { const r0 = overall(gear); gear++; api.sfx('shift'); eng.rpm *= overall(gear) / r0; } if (shiftT > 0.18) shiftT = -1; }
          if (t > 10 && t < 12 && eng.rpm < 3000 && gear > 1) { const r0 = overall(gear); gear--; api.sfx('shift'); eng.rpm = Math.min(eng.lim - 200, eng.rpm * overall(gear) / r0); }
          if (!landed && t > 7.5) { landed = true; api.sfx('land', 1); }
          if (!skidded && t > 9.6) { skidded = true; api.sfx('skid', 1); }
          // drivetrain: wheel speed ↔ rpm when clutch engaged
          if (gear > 0 && clutch > 0.95) {
            const accel = th * 26 / Math.pow(gear, 0.9) - 0.004 * speed * speed - 0.8 - (t > 9.6 && t < 12 ? 6 : 0);
            speed = Math.max(0, speed + accel * dt);
            eng.rpm = Math.max(idle * 0.9, (speed / (Math.PI * 2 * rw)) * overall(gear) * 60);
            if (eng.rpm >= eng.lim) { eng.rpm = eng.lim; eng.limiter = true; } else eng.limiter = false;
          } else if (gear > 0) { // clutch slipping: engine revs, bike starts rolling
            eng.step(dt, th);
            speed += 4 * clutch * dt;
            const wheelRpm = Math.max(idle * 0.9, (speed / (Math.PI * 2 * rw)) * overall(gear) * 60);
            eng.rpm += (wheelRpm - eng.rpm) * clutch * 0.15;
          } else {
            eng.step(dt, th);
            speed = Math.max(0, speed - 0.8 * dt);
          }
          const load = gear > 0 && clutch > 0.5 ? (th > 0.05 ? th : -0.4) : 0;
          push(api, th, { gear, clutch, speed, load });
        },
      };
    }
  }
  throw new Error('unknown scenario ' + name);
}

export const SCENARIO_NAMES = ['idle', 'rev', 'decel', 'start', 'sweep', 'ride', 'kickfail'];
/** Scenarios exported as WAV samples for the user. */
export const SAMPLE_SCENARIOS = ['idle', 'rev', 'start', 'decel'];
