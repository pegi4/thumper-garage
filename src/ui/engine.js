// Engine control for Garage / Exploded modes: start/stop, throttle, blip, slow-motion,
// manual crank, tachometer & 4-stroke cycle indicator, and the Sound section (exhaust / intake /
// listener / A-B / live view — src/ui/sound-panel.js). Drives model.pose() each frame.
// Uses EngineSim (src/sim/engine-sim.js) when available; otherwise FallbackEngine.
// Crank sync: while the physical engine sound runs, the displayed crank angle (crank, piston, rod,
// cams, valves) is locked to the crank angle being HEARD (SoundHub.crankAngle → audio clock); in slow
// motion, with the classic synth or muted, it integrates the EngineSim rpm as before.
import { h, icon, fmtNum } from './dom.js';
import { SoundPanel } from './sound-panel.js';

/** Minimal stand-in implementing the EngineSim interface (ARCHITECTURE.md). */
export class FallbackEngine {
  constructor(specs) {
    const e = specs?.engine || {};
    this.idle = e.idle_rpm || 1300;
    this.redline = e.redline_rpm || 7000;
    this.limiter = e.limiter_rpm || this.redline + 300;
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
      if (this.rpm > this.limiter) { this.rpm = this.limiter - 250; this._cut = 0.05; }
    } else {
      this.rpm = Math.max(0, this.rpm - dt * (this.rpm * 2.5 + 200));
    }
    const prev = this.crankAngle;
    this.crankAngle += (this.rpm / 60) * Math.PI * 2 * dt;
    if (Math.floor(prev / (4 * Math.PI)) !== Math.floor(this.crankAngle / (4 * Math.PI))) fired = this.running;
    return { rpm: this.rpm, torque: this.running ? this.torqueAt(this.rpm, throttle) : 0, fired };
  }
}

const SLOWMO = [[1, '1×'], [0.25, '¼'], [0.1, '1/10'], [0.02, '1/50']];
// stroke order from the gas-exchange TDC (BikeModel crankAngle 0 — the valve timing in engineParams
// opens the intake at −10° and closes the exhaust at 730°, i.e. 0° is the overlap TDC)
const PHASES = [['INT', 'Intake'], ['CMP', 'Compression'], ['PWR', 'Power'], ['EXH', 'Exhaust']];

export class EngineController {
  /**
   * @param {{ getSound:()=>any, unlockSound:()=>Promise<any>, onState?:Function }} o
   */
  constructor({ getSound, unlockSound, getHub = null, shot = false } = {}) {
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
  }

  setSimClass(C) { this.SimClass = C; }

  /** BikeModel.engineParams → which crank degree starts the intake stroke (for the cycle indicator). */
  setEngineParams(ep) {
    const ivo = Number.isFinite(ep?.ivo) ? ep.ivo : -10;
    this._phase0 = (Math.round((((ivo % 720) + 720) % 720) / 360) * 360) % 720;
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
    this._limiterRpm = specs?.engine?.limiter_rpm || (specs?.engine?.redline_rpm || 7000) + 300;
    this._redline = specs?.engine?.redline_rpm || 7000;
    this._idle = specs?.engine?.idle_rpm || 1300;
    this.starter = specs?.engine?.starter || 'kick';
    if (this.el) this._buildPanelBody();
  }

  get running() { return !!(this.sim?.running || this.sim?.starting) || this.forcedRpm != null; }
  get rpm() { return this.forcedRpm ?? (this.sim?.rpm || 0); }

  async toggle(kind) { if (this.sim?.running || this.sim?.starting) this.stop(); else await this.start(kind); }

  async start(kind) {
    this.forcedRpm = null;
    if (!this.sim || this.sim.running || this.sim.starting) return;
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
      try {
        sim.step(dt, { throttle: this.throttle, loadTorque: 0, clutch: 1, extraInertia: 0 });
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
    // sound
    const s = this.getSound?.();
    if (s && !this.paused) {
      try {
        const load = typeof this.sim?.load === 'number' ? this.sim.load : this.throttle * 0.3;
        const limiter = typeof this.sim?.limiter === 'boolean' ? this.sim.limiter : rpm >= this._limiterRpm - 60;
        s.update({ rpm, throttle: this.throttle, load, gear: 0, clutch: 1, speed: 0, running, limiter });
      } catch (e) { /* sound errors must not break the frame */ }
    }
    this._rpm = rpm; this._running = running; this._starting = starting;
    if (this.sim?.takeEvents && !this.paused) {
      for (const ev of this.sim.takeEvents()) if (ev === 'stalled') this.onEvent?.('stalled');
    }
    this._updatePanel();
    try { this.soundPanel.update(); } catch (e) { /* live view must not break the frame */ }
    return { crankAngle: this.displayCrank, rpm, throttle: this.throttle, kick: this.kick };
  }

  // ───────────────────────────── panel ─────────────────────────────
  mount(root) {
    this.el = root;
    this._buildPanelBody();
  }

  _buildPanelBody() {
    const root = this.el;
    root.innerHTML = '';
    const kickOnly = this.starter === 'kick';
    const both = this.starter === 'electric+kick';
    this.stateEl = h('span.eng-state', 'OFF');
    this.rpmEl = h('span.rpm-num', '0');
    this.thrEl = h('span.thr-num', '0%');
    this.tach = h('canvas.tach', { width: 220, height: 132 });
    this.startBtn = h('button.btn.primary.start-btn', { onclick: () => this.toggle(), title: 'Start / stop engine (S)' });
    this.kickBtn = both ? h('button.btn.kick-btn', { onclick: () => this.toggle('kick'), title: 'Kick-start' }, 'Kick') : null;
    this.blipBtn = h('button.btn.blip-btn', { onpointerdown: (e) => { e.preventDefault(); this.blip(); }, title: 'Blip the throttle (or hold Space)', html: `${icon('bolt')}<span>Blip</span>` });
    this.thrSlider = h('input.thr-slider', { type: 'range', min: 0, max: 1, step: 0.01, value: 0, oninput: (e) => { this.slider = +e.target.value; if (this.slider > 0.02 && !this.sim?.running && !this.sim?.starting) this.start(); } });
    this.slowBtns = SLOWMO.map(([v, l]) => h('button.seg', { onclick: () => this.setTimeScale(v), dataset: { v } }, l));
    this.phaseEls = PHASES.map(([s, l]) => h('span.ph', { title: l }, s));
    this.crankEl = h('span.crank-deg', '0°');
    this.crankSlider = h('input.crank-slider', {
      type: 'range', min: 0, max: 720, step: 1, value: 0, title: 'Turn the crank by hand (engine off)',
      oninput: (e) => { if (!this.running) this.setManualCrankDeg(+e.target.value); },
    });
    root.append(
      h('div.eng-head', h('span.panel-title', { html: `${icon('gauge')} Engine` }), this.stateEl),
      h('div.eng-gauge', this.tach, h('div.eng-readout', this.rpmEl, h('span.rpm-u', 'rpm'), h('div.thr-line', 'throttle ', this.thrEl))),
      h('div.eng-btns', this.startBtn, this.kickBtn, this.blipBtn),
      h('label.eng-row', h('span.lab', 'Throttle'), this.thrSlider, h('kbd', 'Space')),
      h('div.eng-row', h('span.lab', 'Speed'), h('div.segs', this.slowBtns), h('kbd', ', .')),
      h('div.eng-row.phase-row', h('span.lab', 'Cycle'), h('div.phases', this.phaseEls), this.crankEl),
      h('label.eng-row.crank-row', h('span.lab', 'Crank'), this.crankSlider),
      h('div.eng-note', kickOnly ? 'Kick-start only — like the real thing.' : both ? 'Electric start, kick-start backup.' : 'Electric start.'),
    );
    this.soundPanel.mount(root);
    this._lastTach = -1;
    this._st = this._rpmShown = this._thrShown = this._degShown = null;
    this._syncPanel();
    this._updatePanel(true);
  }

  _syncPanel() {
    if (!this.slowBtns) return;
    for (const b of this.slowBtns) b.classList.toggle('on', +b.dataset.v === this.timeScale);
  }

  _updatePanel(force = false) {
    if (!this.el || (!force && this.el.offsetParent === null)) return;
    const rpm = Math.max(0, this._rpm || 0); // the crank rocks back briefly at shutdown (negative rpm) — never show “-0”
    const on = this._running || this._starting;
    const st = this.forcedRpm != null ? 'DEMO' : this.sim?.stalled && !on ? 'STALLED' : this._starting ? (this._startKind === 'kick' ? 'KICKING' : 'CRANKING') : this._running ? (rpm >= this._limiterRpm - 80 ? 'LIMITER' : this.throttle > 0.05 ? 'REVVING' : rpm > this._idle + 900 ? 'RUNNING' : 'IDLE') : 'OFF';
    if (st !== this._st) {
      this._st = st;
      this.stateEl.textContent = st;
      this.stateEl.className = `eng-state s-${st.toLowerCase()}`;
      const kickOnly = this.starter === 'kick';
      this.startBtn.innerHTML = on ? `${icon('stop')}<span>Stop</span><kbd>S</kbd>` : `${icon('play')}<span>${kickOnly ? 'Kick start' : 'Start'}</span><kbd>S</kbd>`;
      this.startBtn.classList.toggle('running', !!on);
      this.crankSlider.disabled = !!on;
      this.el.classList.toggle('running', !!on);
    }
    const r = Math.round(rpm / 10) * 10;
    if (r !== this._rpmShown) { this._rpmShown = r; this.rpmEl.textContent = fmtNum(r); }
    const tp = Math.round(this.throttle * 100);
    if (tp !== this._thrShown) { this._thrShown = tp; this.thrEl.textContent = `${tp}%`; if (document.activeElement !== this.thrSlider && !this.slider) this.thrSlider.value = 0; }
    const deg = ((this.displayCrank * 180 / Math.PI) % 720 + 720) % 720;
    const di = Math.floor(deg);
    if (di !== this._degShown) {
      this._degShown = di;
      this.crankEl.textContent = `${di}°`;
      this.crankEl.title = this.crankSynced ? 'Crank locked to the engine sound (audio clock)' : '';
      const ph = Math.min(3, Math.floor((((deg - this._phase0) % 720) + 720) % 720 / 180));
      this.phaseEls.forEach((e, i) => e.classList.toggle('on', i === ph));
      if (!on && document.activeElement !== this.crankSlider) this.crankSlider.value = di;
    }
    if (Math.abs(rpm - this._lastTach) > 8 || force) { this._lastTach = rpm; this._drawTach(rpm); }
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
