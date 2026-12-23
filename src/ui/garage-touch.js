// The engine dial: one round control at the bottom of Garage and Take apart, on every screen size.
// Engine off: an amber Start / Kick start button. Running: the same disc is the throttle (press and hold)
// with the live rpm inside a rev-counter ring, and a red stop switch sits on its shoulder.
// Reuses EngineController.start/stop/setSpace and never touches the slider or keyboard-owned state.
import { h, icon, fmtNum } from './dom.js';
import { t, onLang } from './i18n.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const A0 = 135, SWEEP = 270, R = 72, C = 80; // gauge geometry in a 160 × 160 box
const polar = (deg, r) => [C + Math.cos(deg * Math.PI / 180) * r, C + Math.sin(deg * Math.PI / 180) * r].map((v) => v.toFixed(2));
const arc = (a, b, r) => `M${polar(a, r)}A${r},${r} 0 ${b - a > 180 ? 1 : 0} 1 ${polar(b, r)}`;
const LEN = 2 * Math.PI * R * SWEEP / 360;

export class GarageTouch {
  constructor({ engine, app, state, shot = false, onLayout = () => {} }) {
    this.engine = engine; this.app = app; this.state = state; this.shot = shot; this.onLayout = onLayout;
    this._revHeld = false; this._revPointer = null; this._keySpace = false; this._busy = false;
    this._visible = false; this._lastCheck = -Infinity; this._key = ''; this._gaugeKey = ''; this._rpm = -1;
    this._learned = shot; try { this._learned ||= localStorage.getItem('tg.revved') === '1'; } catch { /* private mode */ }

    this.el = document.querySelector('#garage-touch');
    this.el.setAttribute('role', 'group');
    this.gauge = document.createElementNS(SVGNS, 'svg');
    this.gauge.setAttribute('viewBox', '0 0 160 160'); this.gauge.setAttribute('aria-hidden', 'true');
    this.gauge.classList.add('dial-gauge');
    this.startBtn = h('button.gt-btn.gt-start', { type: 'button', disabled: true });
    this.rpmEl = h('b.gt-rpm', '0'); this.revLabel = h('span');
    this.revBtn = h('button.gt-btn.gt-rev', { type: 'button', 'aria-pressed': 'false' }, this.rpmEl, this.rpmUnit = h('i'), this.revLabel);
    this.stopBtn = h('button.gt-stop', { type: 'button', html: icon('stop') });
    this.hint = h('div.gt-hint', { 'aria-hidden': 'true' });
    this.el.replaceChildren(this.gauge, this.startBtn, this.revBtn, this.stopBtn, this.hint);
    this._bind();
    onLang(() => { this._key = ''; this.sync(true); });
    this.sync(true);
  }

  _bind() {
    this.startBtn.addEventListener('click', () => this._onStart());
    this.stopBtn.addEventListener('click', () => { this.cancelHold(); this.engine.stop(); this.sync(true); });
    this.revBtn.addEventListener('pointerdown', (e) => this._onRevDown(e));
    this.revBtn.addEventListener('lostpointercapture', (e) => {
      if (this._revHeld && (this._revPointer == null || e.pointerId === this._revPointer)) this._endRev(true);
    });
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());

    const end = (force) => (e) => {
      if (this._revHeld && (this._revPointer == null || e.pointerId === this._revPointer)) this._endRev(force);
    };
    window.addEventListener('pointerup', end(false), true);
    window.addEventListener('pointercancel', end(true), true);

    // Track keyboard Space separately so releasing a touch hold never cancels a held key (and vice versa).
    window.addEventListener('keydown', (e) => {
      if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type !== 'range') || el.isContentEditable)) return;
      this._keySpace = true;
    }, true);
    window.addEventListener('keyup', (e) => { if (e.key === ' ') this._keySpace = false; }, true);

    const reset = () => { this.cancelHold(); this.sync(true); };
    window.addEventListener('blur', () => { this._keySpace = false; reset(); });
    window.addEventListener('resize', reset);
    window.addEventListener('orientationchange', reset);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this._keySpace = false; reset(); } });
  }

  _isVisible() {
    return !this.shot && !this.engine.paused && this.app.dataset.mode !== 'ride' && !this.app.classList.contains('ui-hidden');
  }

  /** A dialog in front of the dial takes the finger away from the throttle. */
  _covered() { return !!document.querySelector('#picker.on, #help.on, #loading.on, #ride-msg.on'); }

  _canRev() {
    const e = this.engine;
    return !!e.sim?.running && !e.sim.starting && !e.paused && e.forcedRpm == null;
  }

  _onStart() {
    const e = this.engine;
    if (this._busy || !this._visible || !e.sim || e.sim.running || e.sim.starting) return;
    this._busy = true;
    navigator.vibrate?.(18);
    this.sync();
    Promise.resolve(e.start()).catch(() => {}).finally(() => { this._busy = false; this.sync(true); });
  }

  _onRevDown(e) {
    if (e.button != null && e.button !== 0) return;
    if (!this._visible || !this._canRev() || this._revHeld) return;
    e.preventDefault();
    this._revHeld = true;
    this._revPointer = e.pointerId ?? null;
    try { this.revBtn.setPointerCapture?.(e.pointerId); } catch { /* not supported */ }
    this.engine.setSpace(true);
    this._render();
  }

  _releaseRev(forceClear = false) {
    const had = this._revHeld;
    const pid = this._revPointer;
    this._revHeld = false;
    this._revPointer = null;
    if (had && pid != null) {
      try { if (this.revBtn.hasPointerCapture?.(pid)) this.revBtn.releasePointerCapture(pid); } catch { /* already released */ }
    }
    if (had && (forceClear || !this._keySpace)) this.engine.setSpace(false);
    if (had && !this._learned) { this._learned = true; try { localStorage.setItem('tg.revved', '1'); } catch { /* private mode */ } }
  }

  _endRev(forceClear) {
    if (this._revHeld) this._releaseRev(forceClear);
    this._render();
  }

  /** Reset and force-clear a held Rev on cancellation, without touching the throttle slider. */
  cancelHold() { this._endRev(true); }

  /** Ticks, numbers and the red zone for this bike's rev range. */
  _drawGauge() {
    const e = this.engine, limit = e._limiterRpm || 8000, red = e._redline || limit - 300;
    const key = `${limit}|${red}`;
    if (key === this._gaugeKey) return;
    this._gaugeKey = key;
    this.max = Math.ceil((limit + 400) / 1000) * 1000;
    const ang = (r) => A0 + SWEEP * r / this.max;
    const every = this.max > 10000 ? 2000 : 1000;
    let ticks = '';
    for (let r = 0; r <= this.max; r += every / 2) {
      const major = r % every === 0, a = ang(r);
      ticks += `<path class="${r >= red ? 'tick red' : 'tick'}" d="M${polar(a, 66)}L${polar(a, major ? 60 : 63)}"/>`;
      if (major) { const [x, y] = polar(a, 53); ticks += `<text x="${x}" y="${y}">${r / 1000}</text>`; }
    }
    this.gauge.innerHTML = `<path class="track" d="${arc(A0, A0 + SWEEP, R)}"/><path class="zone" d="${arc(ang(red), A0 + SWEEP, R)}"/>` +
      `<path class="value" d="${arc(A0, A0 + SWEEP, R)}" stroke-dasharray="0 ${LEN}"/>${ticks}`;
    this.valueArc = this.gauge.querySelector('.value');
    this.redline = red;
    this._rpm = -1;
  }

  _render() {
    const e = this.engine;
    const starting = !!(this._busy || e.sim?.starting);
    const running = !!e.running && !starting;
    const kick = e.starter === 'kick';
    const canRev = this._visible && this._canRev();
    const rpm = Math.max(0, Math.round((e._rpm || 0) / 10) * 10);
    if (rpm !== this._rpm && this.valueArc) {
      this._rpm = rpm;
      this.rpmEl.textContent = fmtNum(rpm);
      this.valueArc.setAttribute('stroke-dasharray', `${(LEN * Math.min(1, rpm / this.max)).toFixed(1)} ${LEN + 1}`);
      this.el.classList.toggle('red', rpm >= this.redline);
    }
    const mode = !e.sim || !this.state.bikeId ? 'wait' : starting ? 'starting' : running ? 'running' : 'off';
    const key = `${this._visible}|${mode}|${canRev}|${this._revHeld}|${kick}|${this._learned}|${e.gear > 0}`;
    if (key === this._key) return;
    this._key = key;
    this.el.classList.toggle('on', this._visible);
    this.el.dataset.state = mode;
    this.el.setAttribute('aria-label', t('Engine'));
    const label = mode === 'starting' ? (kick ? t('Kicking…') : t('Starting…')) : kick ? t('Kick start') : t('Start');
    this.startBtn.innerHTML = `${icon('power')}<span>${label}</span>`;
    this.startBtn.disabled = mode !== 'off' || !this._visible;
    this.startBtn.setAttribute('aria-label', kick ? t('Kick-start the engine') : t('Start the engine'));
    this.startBtn.title = `${kick ? t('Kick-start the engine') : t('Start the engine')} (S)`;
    this.revBtn.disabled = !canRev;
    this.revBtn.classList.toggle('on', this._revHeld && canRev);
    this.revBtn.setAttribute('aria-pressed', String(this._revHeld && canRev));
    this.revBtn.setAttribute('aria-label', t('Hold to rev'));
    this.revBtn.title = `${t('Hold to rev')} (${t('Space')})`;
    this.rpmUnit.textContent = t('rpm');
    this.revLabel.textContent = this._learned ? t('Rev') : t('Hold');
    this.stopBtn.setAttribute('aria-label', t('Stop the engine'));
    this.stopBtn.title = `${t('Stop the engine')} (S)`;
    this.hint.textContent = this._learned ? '' : mode === 'off' ? t('Sound on, then start it') : mode === 'running' ? t('Press and hold to rev') : '';
  }

  _checkVisibility() {
    const vis = this._isVisible();
    if (vis === this._visible) return;
    this._visible = vis;
    if (!vis && this._revHeld) this._releaseRev(true);
    this.onLayout();
  }

  /** Called from the render loop (throttled visibility checks) and events (force). */
  sync(force = false) {
    const now = performance.now();
    if (force || now - this._lastCheck >= 100) {
      this._lastCheck = now;
      this._checkVisibility();
      if (this._revHeld && this._covered()) this._releaseRev(true);
    }
    if (!this._visible) {
      if (this._revHeld) this._releaseRev(true);
      if (this.el.classList.contains('on')) this._render();
      return;
    }
    if (this._revHeld) {
      if (!this._canRev()) this._releaseRev(false);
      else if (!this.engine.space) this.engine.setSpace(true);
    }
    this._drawGauge();
    this._render();
  }
}
