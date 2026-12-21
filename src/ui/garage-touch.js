// Compact-portrait quick engine strip for Garage (Start / Stop + press-and-hold Rev).
// Only visible in normal Garage on narrow portrait screens with both drawers and menus closed.
// Reuses EngineController.start/stop/setSpace and never touches the slider or keyboard-owned state.
import { h, icon } from './dom.js';

const PORTRAIT = '(max-width: 680px) and (min-height: 530px) and (orientation: portrait)';

export class GarageTouch {
  constructor({ engine, app, state, shot = false, onLayout = () => {} }) {
    this.engine = engine;
    this.app = app;
    this.state = state;
    this.shot = shot;
    this.onLayout = onLayout;
    this.mq = window.matchMedia(PORTRAIT);

    this._revHeld = false;
    this._revPointer = null;
    this._keySpace = false;
    this._busy = false;
    this._visible = false;
    this._lastCheck = -Infinity;
    this._key = '';

    this.el = h('div#garage-touch.panel.bar.garage-touch', {
      role: 'group', 'aria-label': 'Engine quick controls',
    });
    this.startBtn = h('button.btn.primary.gt-btn.gt-start', { type: 'button' });
    this.revBtn = h('button.btn.gt-btn.gt-rev', {
      type: 'button', 'aria-pressed': 'false', html: `${icon('bolt')}<span>Rev</span>`,
    });
    this.el.append(this.startBtn, this.revBtn);

    const bottom = document.querySelector('#bottom');
    const views = document.querySelector('#views');
    if (bottom && views) bottom.insertBefore(this.el, views);
    else if (bottom) bottom.append(this.el);

    this._bind();
    this.sync(true);
  }

  _bind() {
    this.startBtn.addEventListener('click', () => this._onStart());

    this.revBtn.addEventListener('pointerdown', (e) => this._onRevDown(e));
    this.revBtn.addEventListener('lostpointercapture', (e) => {
      if (this._revHeld && (this._revPointer == null || e.pointerId === this._revPointer)) this._endRev(true);
    });
    this.revBtn.addEventListener('contextmenu', (e) => e.preventDefault());

    const end = (force) => (e) => {
      if (this._revHeld && (this._revPointer == null || e.pointerId === this._revPointer)) this._endRev(force);
    };
    window.addEventListener('pointerup', end(false), true);
    window.addEventListener('pointercancel', end(true), true);

    // Track keyboard Space separately so releasing a touch hold never cancels a held key (and vice versa).
    window.addEventListener('keydown', (e) => {
      if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'range') || t.isContentEditable)) return;
      this._keySpace = true;
    }, true);
    window.addEventListener('keyup', (e) => {
      if (e.key !== ' ') return;
      this._keySpace = false;
    }, true);

    const resetForLayout = () => {
      this.cancelHold();
      this.sync(true);
    };
    window.addEventListener('blur', () => {
      this._keySpace = false;
      resetForLayout();
    });
    window.addEventListener('resize', resetForLayout);
    window.addEventListener('orientationchange', resetForLayout);
    window.visualViewport?.addEventListener('resize', resetForLayout);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._keySpace = false;
        resetForLayout();
      }
    });
    this.mq.addEventListener?.('change', resetForLayout);
  }

  _isVisible() {
    if (this.shot || !this.mq.matches) return false;
    const e = this.engine;
    if (e.forcedRpm != null || e.paused) return false;
    if (this.state.mode !== 'garage' || this.app.dataset.mode !== 'garage') return false;
    if (!this.state.bikeId) return false;
    if (this.app.classList.contains('ui-hidden')) return false;
    if (!this.app.classList.contains('left-collapsed') || !this.app.classList.contains('right-collapsed')) return false;
    if (document.body.classList.contains('cfg-open')) return false;
    if (document.querySelector('#picker.on, #help.on, #loading.on, #ride-msg.on, .cfg.open, .menu.open, .popover.open, .dropdown.open')) return false;
    return true;
  }

  _canRev() {
    const e = this.engine;
    if (!e.sim || e.paused || e.forcedRpm != null) return false;
    if (!e.sim.running || e.sim.starting) return false;
    return e.gear === 0;
  }

  _onStart() {
    if (this._busy || !this._visible) return;
    const e = this.engine;
    if (!e.sim || e.forcedRpm != null || e.sim.starting) return;
    if (e.sim.running) {
      this.cancelHold();
      e.stop();
      this.sync(true);
      return;
    }
    this._busy = true;
    this.sync();
    Promise.resolve(e.toggle()).catch(() => {}).finally(() => {
      this._busy = false;
      this.sync(true);
    });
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
  }

  _endRev(forceClear) {
    if (this._revHeld) this._releaseRev(forceClear);
    this._render();
  }

  /** Reset and force-clear a held Rev on cancellation, without touching the throttle slider. */
  cancelHold() {
    this._endRev(true);
  }

  _render() {
    const e = this.engine;
    const vis = this._visible;
    const starting = !!(this._busy || e.sim?.starting);
    const running = !!e.sim?.running;
    const kick = e.starter === 'kick';
    const canRev = vis && this._canRev();
    const startDisabled = !vis || starting || !e.sim || e.forcedRpm != null;
    const startClass = starting ? (kick ? 'kicking' : 'starting') : running ? 'running' : 'off';
    const revTitle = !running || starting ? 'Start the engine first' : e.gear !== 0 ? 'Shift to neutral to rev' : 'Hold to rev (neutral)';
    const key = `${vis}|${startClass}|${startDisabled}|${canRev}|${this._revHeld}|${revTitle}|${kick}|${this.state.bikeId}`;
    if (key === this._key) return;
    this._key = key;

    this.el.classList.toggle('on', vis);
    const label = startClass === 'running' ? 'Stop'
      : startClass === 'kicking' ? 'Kicking…'
      : startClass === 'starting' ? 'Starting…'
      : kick ? 'Kick start' : 'Start';
    this.startBtn.innerHTML = `${icon(startClass === 'running' ? 'stop' : 'play')}<span>${label}</span>`;
    this.startBtn.classList.toggle('running', startClass === 'running');
    this.startBtn.disabled = startDisabled;
    this.startBtn.title = startClass === 'running' ? 'Stop engine (S)' : kick ? 'Kick-start engine (S)' : 'Start engine (S)';

    this.revBtn.disabled = !canRev;
    this.revBtn.classList.toggle('on', this._revHeld && canRev);
    this.revBtn.setAttribute('aria-pressed', this._revHeld && canRev ? 'true' : 'false');
    this.revBtn.title = revTitle;
  }

  _checkVisibility() {
    const vis = this._isVisible();
    if (vis === this._visible) return;
    this._visible = vis;
    this.el.classList.toggle('on', vis);
    if (!vis && this._revHeld) this._releaseRev(true);
    this.onLayout();
  }

  /** Called from the render loop (throttled visibility checks) and events (force). */
  sync(force = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (force || now - this._lastCheck >= 100) {
      this._lastCheck = now;
      this._checkVisibility();
    }
    if (!this._visible) {
      if (this._revHeld) this._releaseRev(true);
      return;
    }
    if (this._revHeld) {
      if (!this._canRev()) this._releaseRev(false);
      else if (!this.engine.space) this.engine.setSpace(true);
    }
    this._render();
  }
}
