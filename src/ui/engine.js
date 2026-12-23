// Engine control for Garage / Exploded modes: start/stop, throttle, blip, slow-motion,
// manual crank, tachometer & cycle indicator, and the Sound section (exhaust / intake /
// listener / A-B / live view — src/ui/sound-panel.js). Drives model.pose() each frame.
// Uses EngineSim (src/sim/engine-sim.js) when available; otherwise FallbackEngine.
// Crank sync: while the physical engine sound runs, the displayed crank angle (crank, piston, rod,
// cams, valves) is locked to the crank angle being HEARD (SoundHub.crankAngle → audio clock); in slow
// motion, with the classic synth or muted, it integrates the EngineSim rpm as before.
// Rolling road ("In gear", src/ui/dyno.js): gear selector N/1–N (↑ ↓ N), clutch (hold Z / button / slider),
// rider load and drum brake. The bike's rear wheel sits on a chassis-dyno drum: road load + bike/rider inertia
// go into EngineSim.step through the clutch, the wheels (and chain/sprockets) spin at road speed, the speedo
// shows km/h, the shift clunk plays on every shift and the engaged gear pair glows in x-ray. Default: neutral.
import { h, icon, fmtNum } from './dom.js';
import { createClipRecorder } from '../audio/clip.js';
import { SoundPanel } from './sound-panel.js';
import { RollingRoad, DYNO_LOADS, gearLabel } from './dyno.js';
import { GearHighlight } from './dyno-highlight.js';
import { engineDef } from '../audio/physical/bikes.js';
import './dyno.css';
import { t, dec } from './i18n.js';

const STATE_TEXT = { OFF: 'Off', DEMO: 'Demo', STALLED: 'Stalled', KICKING: 'Kicking…', CRANKING: 'Starting…', LIMITER: 'Rev limiter', OVERREV: 'Over-revving', REVVING: 'Revving', RUNNING: 'Running', IDLE: 'Idling' };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

/** Minimal stand-in implementing the EngineSim interface (ARCHITECTURE.md). */
export class FallbackEngine {
  constructor(specs) {
    const e = specs?.engine || {};
    this.idle = e.idle_rpm || 1300;
    this.redline = e.redline_rpm || 7000;
    this.limiter = e.limiter_rpm || this.redline + 300;
    this.sparkCut = e.spark_cut !== false;
    this.cycleAngle = e.cycle === 2 ? Math.PI * 2 : Math.PI * 4;
    this.curve = Array.isArray(e.torque_curve) && e.torque_curve.length > 1 ? e.torque_curve : null;
    this.peakTq = e.torque_nm || 50;
    this.running = false; this.starting = false;
    this.rpm = 0; this.crankAngle = 0; this.throttle = 0;
    this._t = 0; this._cut = 0;
    this.isFallback = true;
  }
  start() { if (this.running || this.starting) return; this.starting = true; this._t = 0; }
  stop() { this.running = false; this.starting = false; }
  torqueAt(rpm, thr = 1) {
    let t;
    if (this.curve) {
      const c = this.curve;
      if (rpm <= c[0][0]) t = c[0][1];
      else if (rpm >= c[c.length - 1][0]) t = c[c.length - 1][1];
      else for (let i = 1; i < c.length; i++) if (rpm <= c[i][0]) { const k = (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); t = c[i - 1][1] + k * (c[i][1] - c[i - 1][1]); break; }
    } else {
      const x = rpm / (this.redline * 0.7);
      t = this.peakTq * Math.max(0.3, 1 - (x - 0.75) * (x - 0.75) * 0.8);
    }
    return t * thr - (1 - thr) * 0.002 * rpm;
  }
  step(dt, { throttle = 0 } = {}) {
    this.throttle = throttle;
    let fired = false;
    if (this.starting) {
      this._t += dt;
      this.rpm += (320 - this.rpm) * (1 - Math.exp(-8 * dt));
      if (this._t > 0.9) { this.starting = false; this.running = true; this.rpm = this.idle * 1.5; }
    } else if (this.running) {
      if (this._cut > 0) this._cut -= dt;
      const target = this.idle + Math.pow(throttle, 1.15) * (this.limiter + 200 - this.idle);
      const k = target > this.rpm ? 3.2 + 4 * throttle : 1.8;
      this.rpm += (target - this.rpm) * (1 - Math.exp(-k * dt));
      if (this.sparkCut && this.rpm > this.limiter) { this.rpm = this.limiter - 250; this._cut = 0.05; }
    } else {
      this.rpm = Math.max(0, this.rpm - dt * (this.rpm * 2.5 + 200));
    }
    const prev = this.crankAngle;
    this.crankAngle += (this.rpm / 60) * Math.PI * 2 * dt;
    if (Math.floor(prev / this.cycleAngle) !== Math.floor(this.crankAngle / this.cycleAngle)) fired = this.running;
    return { rpm: this.rpm, torque: this.running ? this.torqueAt(this.rpm, throttle) : 0, fired };
  }
}

const SLOWMO = [[1, '1×'], [0.25, '¼'], [0.1, '1/10'], [0.02, '1/50']];
// stroke order from the gas-exchange TDC (BikeModel crankAngle 0 — the valve timing in engineParams
// opens the intake at −10° and closes the exhaust at 730°, i.e. 0° is the overlap TDC)
const PHASES = ['Intake', 'Squeeze', 'Power', 'Exhaust'];
const PHASES_2T = ['Power', 'Exhaust', 'Transfer', 'Squeeze'];

export class EngineController {
  /**
   * @param {{ getSound:()=>any, unlockSound:()=>Promise<any>, onState?:Function }} o
   */
  constructor({ getSound, unlockSound, getHub = null, shot = false, getModel = null, getXray = null } = {}) {
    this.getSound = getSound;
    this.getHub = getHub || getSound;
    this.soundPanel = new SoundPanel({ getHub: () => this.getHub?.(), shot });
    this.crankSynced = false;
    this._phase0 = 0; // crank degrees of the intake TDC in BikeModel angles
    this.unlockSound = unlockSound;
    this.shot = shot;
    this.sim = null;
    this.specs = null;
    this.SimClass = null;
    this.timeScale = 1;
    this.slider = 0;
    this.space = false;
    this.blipT = -1;
    this.throttle = 0;
    this.displayCrank = 0;  // radians fed to pose()
    this.forcedRpm = null;  // URL rpm=n → constant spin
    this.kick = 0;
    this.paused = false;
    this._wasStarting = false;
    this._kickT = 0;
    this.el = null;
    // rolling road
    this.getModel = getModel;
    this.getXray = getXray;
    this.dyno = null;
    this.dynoLoad = DYNO_LOADS.some((l) => l.id === lsGet('tg.dynoLoad')) ? lsGet('tg.dynoLoad') : 'rider';
    this.lever = 0;          // clutch lever 0 = out (engaged) … 1 = pulled in
    this.clutchKey = false;  // Z held
    this.clutchBtn = false;  // panel button held
    this.clutchSlider = 0;   // panel slider
    this.brakeBtn = false;   // drum brake held
    this.wheelR = 0; this.wheelF = 0; // accumulated wheel angles (forward roll = negative about Z)
    this.highlight = new GearHighlight();
    this.dynoStats = { shift: 0, neutral: 0, denied: 0, sfx: 0, hints: [] };
  }

  get paused() { return !!this._paused; }
  set paused(b) {
    b = !!b;
    // ride mode takes the EngineSim over (its own gearbox): leave the rollers in neutral, stopped
    if (b && !this._paused) this._resetDyno();
    this._paused = b;
  }

  setSimClass(C) { this.SimClass = C; }

  /** BikeModel.engineParams → which crank degree starts the intake stroke (for the cycle indicator). */
  setEngineParams(ep) {
    const ivo = Number.isFinite(ep?.ivo) ? ep.ivo : this._twoStroke ? 0 : -10;
    const cyc = this._cycleDeg || 720;
    this._phase0 = (Math.round((((ivo % cyc) + cyc) % cyc) / (cyc / 2)) * (cyc / 2)) % cyc;
    this._degShown = null;
  }

  setBike(specs) {
    this.specs = specs;
    try { this.stop(); } catch {}
    let sim = null;
    if (this.SimClass) {
      try { sim = new this.SimClass(specs); } catch (e) { console.warn('[engine] EngineSim failed, using fallback', e); }
    }
    this.sim = sim || new FallbackEngine(specs);
    this.throttle = 0; this.slider = 0; this.kick = 0;
    this._sparkCut = specs?.engine?.spark_cut !== false;
    this._twoStroke = specs?.engine?.cycle === 2;
    this._cycleDeg = this._twoStroke ? 360 : 720;
    this._portWindows = null;
    if (this._twoStroke) {
      const p = engineDef(specs?.id)?.ports || {};
      const exDur = p.ex?.dur || 135, trDur = p.tr?.dur || 94;
      const exOpen = 180 - exDur / 2, trOpen = 180 - trDur / 2;
      this._portWindows = { exOpen, exClose: 360 - exOpen, trOpen, trClose: 360 - trOpen };
    }
    this._limiterRpm = specs?.engine?.limiter_rpm || (specs?.engine?.redline_rpm || 7000) + 300;
    this._redline = specs?.engine?.redline_rpm || 7000;
    this._idle = specs?.engine?.idle_rpm || 1300;
    this.starter = specs?.engine?.starter || 'kick';
    this.highlight.clear();
    try { this.dyno = new RollingRoad(specs, this.getModel?.()?.geometry, { load: this.dynoLoad }); } catch (e) { console.warn('[engine] rolling road unavailable', e); this.dyno = null; }
    this.lever = 0; this.clutchKey = false; this.clutchBtn = false; this.clutchSlider = 0; this.brakeBtn = false; this._clutchLatched = false;
    if (this.el) this._buildPanelBody();
  }

  _resetDyno() {
    if (!this.dyno) return;
    this.dyno.reset();
    this.lever = 0; this.clutchKey = false; this.clutchBtn = false; this.clutchSlider = 0; this.brakeBtn = false; this._clutchLatched = false;
    this.highlight.clear();
  }

  // ───────────────────────────── rolling road / gearbox ─────────────────────────────
  _isAuto() { return this.specs?.transmission?.type === 'auto2' || this.dyno?.p?.auto2 === true; }
  get gear() { return this.dyno?.gear || 0; }
  get speedKmh() { return this.dyno?.kmh || 0; }

  _shiftCtx(direct = false) {
    return { throttle: this.throttle, lever: this.lever, rpm: this.rpm, running: !!this.sim?.running, limiterRpm: this._limiterRpm, direct };
  }

  /** Apply a gear request (keyboard / buttons): sound + hints for the events it produced. */
  _gearReq(fn) {
    const d = this.dyno;
    if (!d || this.forcedRpm != null) return null;
    fn(d);
    this._dynoEvents(d.takeEvents());
    this._updatePanel(true);
    return d.gear;
  }
  shiftUp() {
    if (this._isAuto()) return this.gear === 0 ? this._gearReq((d) => d.select(1, this._shiftCtx(true))) : this.gear;
    return this._gearReq((d) => d.shiftUp(this._shiftCtx()));
  }
  shiftDown() {
    if (this._isAuto()) return this.gear > 0 ? this._gearReq((d) => d.select(0, this._shiftCtx(true))) : 0;
    return this._gearReq((d) => d.shiftDown(this._shiftCtx()));
  }
  shiftNeutral() {
    if (this._isAuto()) return this.gear > 0 ? this._gearReq((d) => d.select(0, this._shiftCtx(true))) : 0;
    return this._gearReq((d) => d.neutral(this._shiftCtx()));
  }
  /**
   * Gear button (mouse). A rider clicks into gear from neutral at a standstill with the clutch pulled — a mouse user
   * can't hold the clutch and click at the same time, so the panel pulls it for them (the Clutch slider latches in)
   * instead of dropping the gear in with the clutch out (instant stall). Let it out with the slider, or tap Z.
   */
  selectGear(g) {
    const d = this.dyno;
    if (d && this._isAuto()) return this._gearReq((dd) => dd.select(g ? 1 : 0, this._shiftCtx(true)));
    if (d && g > 0 && d.gear === 0 && d.v < 0.5 && this.sim?.running && this.forcedRpm == null && this.lever < 0.5 && !this.clutchKey && !this.clutchBtn) {
      this.clutchSlider = 1; this.lever = 1; this._clutchLatched = true;
      this._hint(t('The clutch is in. Give it some throttle and let the clutch out slowly with the slider, or tap Z.'));
    }
    return this._gearReq((dd) => dd.select(g, this._shiftCtx(true)));
  }

  _dynoEvents(evs) {
    const s = this.getSound?.();
    const auto = this._isAuto();
    for (const ev of evs) {
      if (ev.type === 'shift' || ev.type === 'neutral') {
        if (auto) continue; // automatic gearbox: no shift clunk/sfx
        this.dynoStats[ev.type]++;
        try { if (s?.sfx) { s.sfx(ev.type, ev.strength ?? 1); this.dynoStats.sfx++; } } catch (e) { /* sound must not break shifting */ }
        this.onEvent?.('shift', ev);
      } else if (ev.type === 'denied') {
        this.dynoStats.denied++;
        this._hint(ev.msg);
      }
    }
  }

  _hint(msg) {
    if (!msg) return;
    this.dynoStats.hints.push(msg);
    if (this.dynoStats.hints.length > 20) this.dynoStats.hints.shift();
    this.onEvent?.('hint', msg);
  }

  // a latched clutch (gear button at a standstill) is handed over to Z / the Pull button: releasing them eases it out
  setClutchKey(b) {
    if (this._isAuto()) { this.clutchKey = false; this.lever = 0; return; }
    this.clutchKey = !!b; if (b && this._clutchLatched) { this._clutchLatched = false; this.clutchSlider = 0; }
  }
  setClutchButton(b) {
    if (this._isAuto()) { this.clutchBtn = false; this.lever = 0; return; }
    this.clutchBtn = !!b; if (b && this._clutchLatched) { this._clutchLatched = false; this.clutchSlider = 0; }
  }
  setClutchSlider(v) {
    if (this._isAuto()) { this.clutchSlider = 0; this.lever = 0; this._clutchLatched = false; return; }
    this.clutchSlider = Math.min(1, Math.max(0, +v || 0)); this._clutchLatched = false;
  }
  setBrake(b) { this.brakeBtn = !!b; }
  setDynoLoad(id) {
    if (!this.dyno) return;
    this.dynoLoad = this.dyno.setLoad(id);
    lsSet('tg.dynoLoad', this.dynoLoad);
    this._syncPanel();
  }

  /** Clutch lever follows key / button / slider like a hand would: quick pull, slow through the friction zone. */
  _updateLever(dt) {
    if (this._isAuto()) {
      this.lever = 0; this.clutchKey = false; this.clutchBtn = false; this.clutchSlider = 0; this._clutchLatched = false;
      return 0;
    }
    const held = this.clutchKey || this.clutchBtn;
    const target = held ? 1 : this.clutchSlider;
    let l = this.lever;
    if (target > l) l = Math.min(target, l + dt * 9);
    else if (target < l) {
      // a slider is followed directly; a released key/button eases out: fast to the bite, ≈0.75 s through it
      const fz = !held && this._sliderDriven ? 6 : l > 0.82 || l < 0.22 ? 5 : 0.8;
      l = Math.max(target, l - dt * fz);
    }
    this._sliderDriven = !held && document?.activeElement === this.clutchSliderEl;
    this.lever = l;
    return l;
  }

  _stallHint() {
    if (this._isAuto()) return null;
    const d = this.dyno, c = this._stallCtx;
    if (!d || !c || c.gear === 0) return null;
    const g = c.gear;
    if (c.engagement < 0.05) return null; // clutch was in: an ordinary stall (a slipping clutch that bogs it down still counts)
    if (g === 1 && c.kmh < 4) return t('Stalled: the clutch came out too fast. Pull it, give some throttle, then let it out slowly.');
    if (g >= 2 && c.kmh < d.kmhAt(this._idle * 1.6, g)) return t('Stalled: gear {n} is too tall for this speed. Pull the clutch, go down to first and pull away again.', { n: g });
    return t('Stalled in gear {n}. Pull the clutch or select neutral, then start again.', { n: g });
  }

  get running() { return !!(this.sim?.running || this.sim?.starting) || this.forcedRpm != null; }
  get rpm() { return this.forcedRpm ?? (this.sim?.rpm || 0); }

  async toggle(kind) { if (this.sim?.running || this.sim?.starting) this.stop(); else await this.start(kind); }

  async start(kind) {
    this.forcedRpm = null;
    if (!this.sim || this.sim.running || this.sim.starting) return;
    // starter interlock: in gear the clutch must be pulled (or the drum is turning the engine: bump start)
    // the automatic is disengaged at a standstill, so it can be started in Drive
    const d = this.dyno;
    if (d && !this._isAuto() && d.gear > 0 && this.lever < 0.5 && !this.clutchKey && !this.clutchBtn && d.v < 1.5) {
      const now = performance.now();
      if (!(now - (this._interlockT || 0) < 1500)) this._hint(t('It is in gear. Pull the clutch or select neutral to start.'));
      this._interlockT = now;
      return;
    }
    const k = kind || (this.starter === 'kick' ? 'kick' : 'electric');
    this._startKind = k;
    try { await Promise.race([this.unlockSound?.(), new Promise((r) => setTimeout(r, 800))]); } catch {}
    if (!this.sim || this.sim.running || this.sim.starting) return;
    const s = this.getSound?.();
    try { s?.playStart?.(k); } catch (e) { console.warn(e); }
    this.sim.start(k);
    this._kickT = 0;
  }

  stop() {
    this.forcedRpm = null;
    if (!this.sim) return;
    const was = this.sim.running || this.sim.starting;
    this.sim.stop();
    if (was) { try { this.getSound?.()?.playStop?.(); } catch {} }
  }

  blip() {
    this.blipT = 0;
    if (!this.sim?.running && !this.sim?.starting) this.start();
  }

  setSpace(b) {
    this.space = b;
    if (b && !this.sim?.running && !this.sim?.starting && this.forcedRpm == null) this.start();
  }

  setTimeScale(s) { this.timeScale = s; this._syncPanel(); }
  cycleSlowmo(dir = 1) {
    const i = SLOWMO.findIndex(([v]) => v === this.timeScale);
    // clamp (',' repeatedly = ever slower, stopping at 1/50 — it used to wrap back to full speed)
    const n = SLOWMO[Math.min(SLOWMO.length - 1, Math.max(0, (i < 0 ? 0 : i) + dir))];
    this.setTimeScale(n[0]);
  }

  setManualCrankDeg(deg) {
    this.displayCrank = (deg * Math.PI) / 180;
  }

  /** Advance the sim and return the pose state for the model. */
  update(dt) {
    const sim = this.sim;
    // throttle input
    let blip = 0;
    if (this.blipT >= 0) {
      this.blipT += dt;
      const t = this.blipT;
      blip = t < 0.07 ? t / 0.07 : t < 0.22 ? 1 : Math.max(0, 1 - (t - 0.22) / 0.12);
      if (t > 0.4) this.blipT = -1;
    }
    const want = Math.max(this.slider, this.space ? 1 : 0, blip);
    this.throttle += (want - this.throttle) * (1 - Math.exp(-dt * 25));
    if (this.throttle < 0.001) this.throttle = 0;

    let rpm = 0, running = false, starting = false;
    if (this.forcedRpm != null) {
      rpm = this.forcedRpm; running = true;
    } else if (sim) {
      const lever = this._updateLever(dt);
      const d = this.dyno;
      if (d) this._stallCtx = { gear: d.gear, kmh: d.kmh, engagement: d.engagement, lever };
      try {
        if (d && !this.paused) d.step(dt, sim, { throttle: this.throttle, lever, brake: this.brakeBtn ? 1 : 0 });
        else sim.step(dt, { throttle: this.throttle, loadTorque: 0, clutch: 1, extraInertia: 0 });
      } catch (e) {
        console.error('[engine] sim.step failed — switching to fallback', e);
        this.sim = new FallbackEngine(this.specs);
      }
      rpm = this.sim.rpm || 0; running = !!this.sim.running; starting = !!this.sim.starting;
    }
    // shot mode is deterministic: the crank stays where crank=<deg> put it
    const prevCrank = this.displayCrank;
    if (!this.shot) this.displayCrank += ((rpm / 60) * Math.PI * 2) * dt * this.timeScale;
    // lock the animation to the crank angle being heard (physical engine sound, real time only)
    this.crankSynced = false;
    if (!this.shot && !this.paused && this.timeScale === 1 && this.forcedRpm == null) {
      const hub = this.getHub?.();
      const c = hub?.crankAngle ? hub.crankAngle(prevCrank, dt) : null;
      if (c != null && Number.isFinite(c)) { this.displayCrank = c; this.crankSynced = true; }
    }
    // kickstarter animation while cranking with a kick starter
    if (this.forcedRpm == null && typeof this.sim?.kick === 'number') {
      this.kick = this.sim.kick;
    } else if (starting && this._startKind === 'kick') {
      this._kickT += dt;
      const ph = (this._kickT % 0.9) / 0.9;
      this.kick = ph < 0.3 ? Math.sin((ph / 0.3) * Math.PI / 2) : Math.max(0, 1 - (ph - 0.3) / 0.5);
    } else {
      this.kick += (0 - this.kick) * (1 - Math.exp(-dt * 8));
    }
    // rolling road: wheels turn at road speed (slow motion slows them with the crank)
    const d = this.dyno;
    const v = d && this.forcedRpm == null ? d.v : 0;
    if (!this.shot && v > 0) {
      this.wheelR -= (v / d.p.rR) * dt * this.timeScale;
      this.wheelF -= (v / d.p.rF) * dt * this.timeScale;
    }
    const gear = d && this.forcedRpm == null ? d.gear : 0;
    // sound (clutch: 1 = engaged — pulling the lever in neutral also silences the neutral rattle)
    const s = this.getSound?.();
    if (s && !this.paused) {
      try {
        const load = typeof this.sim?.load === 'number' ? this.sim.load : this.throttle * 0.3;
        const limiter = this._sparkCut && (typeof this.sim?.limiter === 'boolean' ? this.sim.limiter : rpm >= this._limiterRpm - 60);
        const st = { rpm, throttle: this.throttle, load, gear, clutch: d ? d.engagement : 1, speed: v, running, limiter, limiterDuty: this.forcedRpm == null ? this.sim?.limiterDuty : undefined };
        // tyre on the steel drum; the bike stands still in the room — no air past the listener, no wind
        if (d && v > 0.05) { st.surface = 'asphalt'; st.airSpeed = 0; }
        if (d && d._cutT > 0) st.throttleEff = d.thrEff; // shift cut: what the cylinder gets
        s.update(st);
      } catch (e) { /* sound errors must not break the frame */ }
    }
    this._rpm = rpm; this._running = running; this._starting = starting;
    if (this.sim?.takeEvents && !this.paused) {
      for (const ev of this.sim.takeEvents()) {
        if (ev !== 'stalled') continue;
        const hint = this._stallHint();
        if (hint) { this.dynoStats.hints.push(hint); if (this.dynoStats.hints.length > 20) this.dynoStats.hints.shift(); }
        this.onEvent?.('stalled', hint);
      }
    }
    if (d && !this.paused) this._dynoEvents(d.takeEvents());
    // x-ray: the engaged gear pair glows
    try {
      const want = gear > 0 && !this.paused && this.getXray?.() ? gear : 0;
      const model = this.getModel?.();
      if (want || this.highlight.overlays.length) this.highlight.set(model, want);
      if (want) this.highlight.tick(performance.now() / 1000);
    } catch (e) { /* cosmetic */ }
    this._updatePanel();
    try { this.soundPanel.update(); } catch (e) { /* live view must not break the frame */ }
    const auto = this._isAuto();
    return {
      crankAngle: this.displayCrank, rpm, throttle: this.throttle, kick: this.kick,
      shiftPedal: this.forcedRpm == null ? d?.shiftPedal ?? 0 : 0,
      gear, clutch: auto && d ? 1 - d.engagement : this.lever, rearWheelAngle: this.wheelR, frontWheelAngle: this.wheelF, speed: v,
    };
  }

  // ───────────────────────────── panel ─────────────────────────────
  mount(root) {
    this.el = root;
    this._buildPanelBody();
  }

  /** Rebuild the panel in the new language, keeping what the engine is doing. */
  relabel() { if (this.el) this._buildPanelBody(); }

  _buildPanelBody() {
    const root = this.el;
    root.innerHTML = '';
    const kickOnly = this.starter === 'kick';
    const both = this.starter === 'electric+kick';
    this.stateEl = h('span.eng-state');
    this.rpmEl = h('span.rpm-num', '0');
    this.thrEl = h('span.thr-num', '0%');
    this.tach = h('canvas.tach', { width: 220, height: 132 });
    this.startBtn = h('button.btn.primary.start-btn', { onclick: () => this.toggle(), title: `${t('Start or stop the engine')} (S)` });
    this.kickBtn = both ? h('button.btn.kick-btn', { onclick: () => this.toggle('kick'), title: t('Kick start') }, t('Kick')) : null;
    this.blipBtn = h('button.btn.blip-btn', { onpointerdown: (e) => { e.preventDefault(); this.blip(); }, title: `${t('Blip the throttle')} (Q)`, html: `${icon('bolt')}<span>${t('Blip')}</span>` });
    this.thrSlider = h('input.thr-slider', { type: 'range', min: 0, max: 1, step: 0.01, value: 0, oninput: (e) => { this.slider = +e.target.value; if (this.slider > 0.02 && !this.sim?.running && !this.sim?.starting) this.start(); } });
    this.slowBtns = SLOWMO.map(([v, l]) => h('button.seg', { onclick: () => this.setTimeScale(v), dataset: { v } }, l));
    this.phaseEls = (this._twoStroke ? PHASES_2T : PHASES).map((s) => h('span.ph', t(s)));
    this.crankEl = h('span.crank-deg', '0°');
    this.crankSlider = h('input.crank-slider', {
      type: 'range', min: 0, max: this._cycleDeg, step: 1, value: 0, title: t('Turn the crank by hand (engine off)'), 'aria-label': t('Crank'),
      oninput: (e) => { if (!this.running) this.setManualCrankDeg(+e.target.value); },
    });
    root.append(
      h('div.eng-gauge', this.tach, h('div.eng-readout', h('div.rpm-line', this.rpmEl, h('span.rpm-u', t('rpm'))), h('div.thr-line', `${t('Throttle')} `, this.thrEl), this.stateEl)),
      h('div.eng-btns', this.startBtn, this.kickBtn, this.blipBtn),
      h('label.eng-row', h('span.lab', t('Throttle')), this.thrSlider, h('kbd', t('Space'))),
      h('div.eng-note', [
        kickOnly ? t('Kick start only, like the real one.') : both ? t('Electric start with a kick starter as backup.') : null,
        this._sparkCut ? null : t('Points ignition, so nothing stops it over-revving. Shift by about {rpm} rpm.', { rpm: fmtNum(this._limiterRpm) }),
      ].filter(Boolean).join(' ')),
      h('h4.eng-sec', t('Gearbox')),
      this._buildDyno(),
      h('h4.eng-sec', t('Watch it slowly')),
      h('div.eng-row', h('span.lab', t('Speed')), h('div.segs', this.slowBtns), h('kbd', ', .')),
      h('div.eng-row.phase-row', h('span.lab', t('Stroke')), h('div.phases', this.phaseEls), this.crankEl),
      h('label.eng-row.crank-row', h('span.lab', t('Crank')), this.crankSlider),
    );
    this.soundPanel.mount(root);
    if (!this.soundPanel.shot) {
      this.clips?.stop();
      this.clips ??= createClipRecorder(this.unlockSound);
      this.soundPanel.el.append(this.clips.el);
    }
    this._lastTach = -1;
    this._lastSpeedo = -1; this._gearShown = this._kmhShown = this._dynoSt = this._leverShown = null;
    this._st = this._rpmShown = this._thrShown = this._degShown = null;
    this._syncPanel();
    this._updatePanel(true);
  }

  /** Gearbox / rolling-road block: speedo + big gear, gear selector, clutch, rider load + drum brake. */
  _buildDyno() {
    const d = this.dyno;
    if (!d) { this.gearBtns = null; return null; }
    const auto = this._isAuto();
    const n = d.maxGear;
    // manual: the real shift pattern left to right 1 · N · 2 · 3 · 4 · 5; automatic: selectable N / D only
    const order = auto ? [0, 1] : [1, 0, ...Array.from({ length: n - 1 }, (_, i) => i + 2)];
    this.gearBtns = order.map((g) => h('button.seg.gear-seg', {
      dataset: { g },
      title: g === 0 ? `${t('Neutral')} (N)` : auto ? t('Drive') : `${t('Gear {n}', { n: g })} · ${d.p.ratios[g - 1].toFixed(3)} : 1`,
      'aria-label': g === 0 ? t('Neutral') : auto ? t('Drive') : t('Gear {n}', { n: g }),
      onclick: (e) => { e.preventDefault(); this.selectGear(g); e.currentTarget.blur(); },
    }, auto ? (g === 0 ? 'N' : 'D') : gearLabel(g)));
    this.speedo = h('canvas.speedo', { width: 220, height: 132 });
    this.gearBig = h('span.gear-big', 'N');
    this.kmhEl = h('span.kmh-num', '0');
    this.dynoStEl = h('div.dyno-st', t('neutral'));
    const hold = (fn) => ({
      onpointerdown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); fn(true); },
      onpointerup: () => fn(false), onpointercancel: () => fn(false), onlostpointercapture: () => fn(false),
    });
    this.clutchBtnEl = h('button.btn.tiny.clutch-btn', { title: `${t('Hold to pull the clutch')} (Z)`, ...hold((b) => this.setClutchButton(b)), html: `${t('Pull')} <kbd>Z</kbd>` });
    this.clutchSliderEl = h('input.clutch-slider', {
      type: 'range', min: 0, max: 1, step: 0.01, value: 0, title: t('Clutch lever. It bites around the middle.'), 'aria-label': t('Clutch'),
      oninput: (e) => this.setClutchSlider(e.target.value),
    });
    if (auto) { this.clutchBtnEl.disabled = true; this.clutchSliderEl.disabled = true; }
    this.loadBtns = DYNO_LOADS.map((l) => h('button.seg', { dataset: { load: l.id }, title: t(l.title), onclick: () => this.setDynoLoad(l.id) }, t(l.label)));
    this.brakeBtnEl = h('button.btn.tiny.brake-btn', { title: t('Hold to stop the rollers'), ...hold((b) => this.setBrake(b)) }, t('Brake'));
    const p = d.p;
    this._dynoCompact = null; this._dynoShown = false; this._dynoIdleT = 0;
    this.dynoEl = h('div.dyno' + (auto ? '.auto' : ''), { title: t('Rolling road: {front}/{rear} sprockets, primary {primary}, rear tyre {dia} mm rolling Ø', { front: p.sprockets[0], rear: p.sprockets[1], primary: dec(p.primary, 3), dia: (p.rR * 2000).toFixed(0) }) },
      h('div.eng-gauge.dyno-gauge', this.speedo, h('div.eng-readout.dyno-readout',
        h('div.dyno-gear-line', this.gearBig, h('div.dyno-kmh', this.kmhEl, h('span.rpm-u', 'km/h'))),
        this.dynoStEl)),
      h('div.eng-row', h('span.lab', auto ? t('Drive') : t('Gear')), h('div.segs.gear-segs', this.gearBtns), h('kbd', '↑ ↓ N')),
      auto ? null : h('div.eng-row.clutch-row', h('span.lab', t('Clutch')), this.clutchSliderEl, this.clutchBtnEl),
      h('div.eng-row.dyno-load-row', h('span.lab', t('Rollers')), h('div.segs', this.loadBtns), this.brakeBtnEl),
    );
    return this.dynoEl;
  }

  _syncPanel() {
    if (!this.slowBtns) return;
    for (const b of this.slowBtns) b.classList.toggle('on', +b.dataset.v === this.timeScale);
    if (this.loadBtns) for (const b of this.loadBtns) b.classList.toggle('on', b.dataset.load === this.dyno?.load);
  }

  _updateDynoPanel(force) {
    const d = this.dyno;
    if (!d || !this.gearBtns) return;
    const auto = this._isAuto();
    const g = this.forcedRpm != null ? 0 : d.gear;
    if (g !== this._gearShown || force) {
      this._gearShown = g;
      this.gearBig.textContent = gearLabel(g);
      this.gearBig.classList.toggle('neutral', g === 0);
      const sel = auto ? (g > 0 ? 1 : 0) : g;
      for (const b of this.gearBtns) b.classList.toggle('on', +b.dataset.g === sel);
      this.el.classList.toggle('in-gear', g > 0);
      this._lastSpeedo = -1;
    }
    const kmh = d.kmh;
    // the speedo shows up once a gear is in or the drum turns (the default neutral panel stays compact)
    const idleNow = g === 0 && kmh < 0.3;
    this._dynoIdleT = idleNow ? (this._dynoIdleT || 0) + 1 : 0;
    const compact = idleNow && (this._dynoIdleT > 90 || !this._dynoShown);
    if (compact !== this._dynoCompact) { this._dynoCompact = compact; this.dynoEl.classList.toggle('compact', compact); if (!compact) this._dynoShown = true; }
    const k = Math.round(kmh);
    if (k !== this._kmhShown) { this._kmhShown = k; this.kmhEl.textContent = String(k); }
    const slip = d.slipRpm;
    const engPct = Math.round((d.engagement || 0) * 100);
    const slips = d.engagement >= 0.02 && !d.locked && Math.abs(slip) > 60;
    const slipN = { n: `${slip > 0 ? '+' : '−'}${fmtNum(Math.abs(Math.round(slip / 10) * 10))}` };
    const stalled = this.sim?.stalled && !this.sim?.running, braking = this.throttle < 0.04 && this._running && kmh > 3;
    const bite = () => t('clutch {n}%', { n: engPct });
    const st = g === 0 ? (!auto && this.lever > 0.6 ? `${t('neutral')} · ${t('clutch in')}` : kmh > 0.5 ? `${t('neutral')} · ${t('coasting')}` : t('neutral'))
      : auto ? (d.engagement < 0.02 ? t('auto clutch released')
        : slips ? `${bite()} · ${t('slip {n} rpm', slipN)}`
        : stalled ? t('stalled in gear')
        : `${bite()} · ${braking ? t('engine braking') : t('driving')}`)
      : d.shifting ? t('shifting…')
      : d.engagement < 0.02 ? t('clutch pulled in')
      : slips ? t('clutch slipping {n} rpm', slipN)
      : stalled ? t('stalled in gear')
      : braking ? t('engine braking') : `${t('clutch out')} · ${t('driving')}`;
    if (st !== this._dynoSt) { this._dynoSt = st; this.dynoStEl.textContent = st; this.dynoStEl.classList.toggle('slip', slips && g !== 0 && (auto || !d.shifting)); }
    const lv = Math.round(this.lever * 100);
    if (lv !== this._leverShown && document.activeElement !== this.clutchSliderEl) { this._leverShown = lv; this.clutchSliderEl.value = this.lever; }
    this.clutchBtnEl.classList.toggle('on', this.clutchKey || this.clutchBtn);
    this.brakeBtnEl.classList.toggle('on', this.brakeBtn);
    if (Math.abs(kmh - this._lastSpeedo) > 0.15 || force) { this._lastSpeedo = kmh; this._drawSpeedo(kmh); }
  }

  _drawSpeedo(kmh) {
    const cv = this.speedo, d = this.dyno;
    if (!cv || !d) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const max = Math.max(120, Math.ceil((d.p.topSpeedKmh * 1.12) / 20) * 20);
    const cx = W / 2, cy = H - 18, R = Math.min(W / 2 - 10, H - 26);
    const a0 = Math.PI, a1 = Math.PI * 2;
    const ang = (v) => a0 + (a1 - a0) * Math.min(1, Math.max(0, v / max));
    ctx.lineCap = 'butt'; ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
    // the speed band of the current gear (idle … redline), faint; red from the redline to the limiter
    const g = d.gear;
    if (g > 0) {
      const lo = d.kmhAt(this._idle, g), hi = d.kmhAt(this._redline, g), lim = d.kmhAt(this._limiterRpm, g);
      ctx.strokeStyle = 'rgba(126,200,255,0.22)';
      ctx.beginPath(); ctx.arc(cx, cy, R, ang(lo), ang(hi)); ctx.stroke();
      ctx.strokeStyle = this._sparkCut ? 'rgba(255,60,60,0.55)' : 'rgba(255,170,40,0.6)';
      ctx.beginPath(); ctx.arc(cx, cy, R, ang(hi), ang(lim)); ctx.stroke();
    }
    ctx.strokeStyle = '#7ec8ff';
    ctx.beginPath(); ctx.arc(cx, cy, R, a0, ang(kmh)); ctx.stroke();
    ctx.fillStyle = 'rgba(220,226,235,0.75)';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k <= max; k += 10) {
      const a = ang(k), big = k % 20 === 0;
      const r0 = R - 8, r1 = R - (big ? 16 : 12);
      ctx.strokeStyle = 'rgba(220,226,235,0.5)'; ctx.lineWidth = big ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
      if (k % 40 === 0) ctx.fillText(String(k), cx + Math.cos(a) * (R - 27), cy + Math.sin(a) * (R - 27));
    }
    const a = ang(kmh);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * 6, cy - Math.sin(a) * 6); ctx.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); ctx.stroke();
    ctx.fillStyle = '#7ec8ff';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,226,235,0.45)';
    ctx.font = '600 8px ui-monospace, monospace';
    ctx.fillText('km/h', cx, cy - R * 0.42);
  }

  _updatePanel(force = false) {
    if (!this.el || (!force && this.el.offsetParent === null)) return;
    const rpm = Math.max(0, this._rpm || 0); // the crank rocks back briefly at shutdown (negative rpm) — never show “-0”
    const on = this._running || this._starting;
    const st = this.forcedRpm != null ? 'DEMO' : this.sim?.stalled && !on ? 'STALLED' : this._starting ? (this._startKind === 'kick' ? 'KICKING' : 'CRANKING') : this._running ? (rpm >= this._limiterRpm - 80 ? (this._sparkCut ? 'LIMITER' : 'OVERREV') : this.throttle > 0.05 ? 'REVVING' : rpm > this._idle + 900 ? 'RUNNING' : 'IDLE') : 'OFF';
    if (st !== this._st) {
      this._st = st;
      this.stateEl.textContent = t(STATE_TEXT[st] || st);
      this.stateEl.className = `eng-state s-${st.toLowerCase()}`;
      const kickOnly = this.starter === 'kick';
      this.startBtn.innerHTML = on ? `${icon('stop')}<span>${t('Stop')}</span><kbd>S</kbd>` : `${icon('power')}<span>${kickOnly ? t('Kick start') : t('Start')}</span><kbd>S</kbd>`;
      this.startBtn.classList.toggle('running', !!on);
      this.crankSlider.disabled = !!on;
      this.el.classList.toggle('running', !!on);
    }
    const r = Math.round(rpm / 10) * 10;
    if (r !== this._rpmShown) { this._rpmShown = r; this.rpmEl.textContent = fmtNum(r); }
    const tp = Math.round(this.throttle * 100);
    if (tp !== this._thrShown) { this._thrShown = tp; this.thrEl.textContent = `${tp}%`; if (document.activeElement !== this.thrSlider && !this.slider) this.thrSlider.value = 0; }
    const cycleDeg = this._cycleDeg || 720;
    const deg = ((this.displayCrank * 180 / Math.PI) % cycleDeg + cycleDeg) % cycleDeg;
    const di = Math.floor(deg);
    if (di !== this._degShown) {
      this._degShown = di;
      this.crankEl.textContent = `${di}°`;
      this.crankEl.title = this.crankSynced ? 'Crank locked to the engine sound (audio clock)' : '';
      if (this._twoStroke) {
        const w = this._portWindows;
        const states = w ? [
          deg < w.exOpen,
          deg >= w.exOpen && deg < w.exClose,
          deg >= w.trOpen && deg < w.trClose,
          deg >= w.exClose,
        ] : [deg < 90, deg >= 90 && deg < 180, deg >= 90 && deg < 180, deg >= 180];
        this.phaseEls.forEach((e, i) => e.classList.toggle('on', states[i]));
      } else {
        const ph = Math.min(3, Math.floor(((((deg - this._phase0) % cycleDeg) + cycleDeg) % cycleDeg) / (cycleDeg / 4)));
        this.phaseEls.forEach((e, i) => e.classList.toggle('on', i === ph));
      }
      if (!on && document.activeElement !== this.crankSlider) this.crankSlider.value = di;
    }
    if (Math.abs(rpm - this._lastTach) > 8 || force) { this._lastTach = rpm; this._drawTach(rpm); }
    this._updateDynoPanel(force);
  }

  _drawTach(rpm) {
    const cv = this.tach;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const max = Math.ceil(((this._limiterRpm || 8000) + 500) / 1000) * 1000;
    const cx = W / 2, cy = H - 18, R = Math.min(W / 2 - 10, H - 26);
    const a0 = Math.PI * 1.0, a1 = Math.PI * 2.0;
    const ang = (r) => a0 + (a1 - a0) * Math.min(1, Math.max(0, r / max));
    // track
    ctx.lineCap = 'butt';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
    // red zone
    ctx.strokeStyle = 'rgba(255,60,60,0.55)';
    ctx.beginPath(); ctx.arc(cx, cy, R, ang(this._redline), a1); ctx.stroke();
    // value arc
    const grd = ctx.createLinearGradient(cx - R, 0, cx + R, 0);
    grd.addColorStop(0, '#ffb12b'); grd.addColorStop(0.75, '#ffcf6b'); grd.addColorStop(1, '#ff4d3d');
    ctx.strokeStyle = rpm >= this._redline ? '#ff4d3d' : grd;
    ctx.beginPath(); ctx.arc(cx, cy, R, a0, ang(rpm)); ctx.stroke();
    // ticks
    ctx.fillStyle = 'rgba(220,226,235,0.75)';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k <= max; k += 500) {
      const a = ang(k);
      const big = k % 1000 === 0;
      const r0 = R - 8, r1 = R - (big ? 16 : 12);
      ctx.strokeStyle = k >= this._redline ? 'rgba(255,90,80,0.9)' : 'rgba(220,226,235,0.5)';
      ctx.lineWidth = big ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
      if (big && (max <= 10000 || k % 2000 === 0)) ctx.fillText(String(k / 1000), cx + Math.cos(a) * (R - 26), cy + Math.sin(a) * (R - 26));
    }
    // needle
    const a = ang(rpm);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * 6, cy - Math.sin(a) * 6); ctx.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); ctx.stroke();
    ctx.fillStyle = '#ffb12b';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,226,235,0.45)';
    ctx.font = '600 8px ui-monospace, monospace';
    ctx.fillText('×1000 r/min', cx, cy - R * 0.42);
  }
}
