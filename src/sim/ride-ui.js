// ─────────────────────────────────────────────────────────────────────────────
// RideUI — the ride's menus, HUD and game-event presentation (moved out of ride.js, PLAN §4.4 / Phase 0).
// Owned by builder B from here on; ride.js only talks to it through this interface:
//
//   const ui = new RideUI({ root, ride, game, menu?, hud?, input });   // builds RideMenu / RideHud / UiSfx when not given
//   ui.handleEvent(ev) → boolean      // input events first: consumes 'ui', 'pause', 'help', 'hud' (and anything while a menu is open)
//   ui.onGameEvent(ev)                // countdown, checkpoint, lap, finish, trick, popup, wrongWay, respawn
//   ui.onPhysEvent(ev)                // contact / crash / land feedback (popups)
//   ui.update(dt, hudState)           // RideHud.update(dt, state)
//   ui.blocking                       // a pause / settings / results menu is open: ride.js freezes the world
//   ui.cue(name) · ui.toast(text, s) · ui.pause() · ui.resume() · ui.dispose()
//
// Game-shell behaviour (PLAN §5.6, GAME-DESIGN §4 / §9.4):
//   · the entry board never blocks riding: W / RT / steering just rides off (Free Ride is already running)
//   · ONE contextual key hint at a time (onboarding.js HintCoach), glyphs of the device last used
//   · HUD levels game → minimal → off (H), the full dashboard as a setting ('sim'); settings.hud
//   · the app top bar auto-hides 2 s after the last mouse move while riding (back on mouse move / pause)
//   · prop contacts pulse the screen edge; crashes cue a sound
// ─────────────────────────────────────────────────────────────────────────────
import { RideHud } from './hud.js';
import { RideMenu, UiSfx } from './menu.js';
import { fmtTime } from './game.js';
import { HintCoach } from './onboarding.js';
import { isTextTarget } from './input.js';
import { t as say, onLang } from '../ui/i18n.js';

const HUD_CYCLE = { game: 'min', min: 'off', off: 'game', sim: 'min' };
const HUD_NAMES = { game: 'HUD: game', min: 'HUD: minimal', off: 'HUD: off (H)', sim: 'HUD: dashboard' };

// pad 'ui' actions → the menu's keyboard codes
const UI_KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', confirm: 'Enter', back: 'Escape' };

export class RideUI {
  /**
   * @param {{root?:HTMLElement, ride:any, game:any, menu?:any, hud?:any, input?:any,
   *          specs?:any, model?:any, settings?:any, shot?:boolean, camModes?:string[], camLabels?:object, hideHud?:boolean}} o
   */
  constructor({ root = null, ride, game, menu = null, hud = null, input = null, specs = null, model = null, settings = null, shot = false, camModes = [], camLabels = {}, hideHud = false }) {
    this.root = root;
    this.ride = ride;
    this.game = game;
    this.input = input;
    this.settings = settings || ride?.settings || {};
    this.hasDom = typeof document !== 'undefined';
    this.sfx = null;
    this.menu = menu;
    this.hud = hud;
    this._hudDisplay = null;
    this._hudHidden = false;
    if (!this.hasDom) return;
    // the menu must register its key handler before the ride input (it swallows menu keys)
    if (!this.menu) {
      this.sfx = new UiSfx();
      this.sfx.enabled = !shot;
      this.sfx.volume = this.settings.volume;
      this.menu = new RideMenu(root || document.body, {
        bikeName: specs?.name || model?.name || model?.id,
        settings: this.settings,
        cameraModes: camModes, cameraLabels: camLabels,
        graphics: ride.viewer?.setGraphics && { get: () => ride.viewer.graphicsChoice, set: (mode) => ride.viewer.setGraphics(mode) },
        sfx: this.sfx,
        bestFor: (mode) => ride._bestText(mode),
        goals: () => ride.game?.goals,
        onStart: (mode, o) => {
          // entry board: riding off (W / E / A / D) keeps the Free Ride that is already running — no reset
          if (o?.fromKey && mode === 'free' && this.game.mode === 'free' && this.game.phase === 'running') { this.menu.hide(); return; }
          ride.startMode(mode);
        },
        onResume: () => this.resume(),
        onRestart: () => ride.startMode(this.game.mode),
        onGarage: () => { this.menu.hide(); try { window.__app?.setMode?.('garage'); } catch (e) { /* */ } },
        onForest: () => { this.menu.hide(); try { window.__app?.rideForest?.(); } catch (e) { /* */ } },
        onSettings: (s, key) => this._settingChanged(s, key),
        device: () => this.input?.device || 'kb',
        bikeId: () => ride.model?.id || null,
        onBike: (id) => { this.menu.hide(); try { window.__app?.switchBike?.(id); } catch (e) { /* */ } },
        exhaust: () => ride._toggleExhaust?.(),
        exhaustLabel: () => {
          const ab = ride.sound?.abState?.();
          const name = ride._exhaustName?.() || '';
          return ab?.active ? `${ab.active} · ${name || '—'}` : name || say('set A/B in the garage');
        },
      });
    }
    this.coach = new HintCoach(ride.storage || null);
    this.coach.enabled = !shot && this.settings.showControls !== false;
    this._tf = {};
    this._ridingT = 0;
    this._onEsc = (e) => {
      if (e.code !== 'Escape' || !ride.active || this.menu.open) return;
      if (isTextTarget(e.target)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.pause();
    };
    window.addEventListener('keydown', this._onEsc, { capture: true });
    // alt-tab / another browser tab: pause like a PC game does (r3 N7 — the bike was back at 50 km/h
    // on return with no menu). Not for screenshots / the autopilot demo.
    this._onAway = (e) => {
      if (shot || !ride.active || ride._autopilot || this.menu?.open) return;
      if (e?.type === 'visibilitychange' && document.visibilityState !== 'hidden') return;
      this.pause();
    };
    window.addEventListener('blur', this._onAway);
    document.addEventListener('visibilitychange', this._onAway);
    // ui=0 (clean screenshots): hide the ride HUD + menus as well as the app chrome
    if (hideHud && root) { this._hudDisplay = root.style.display; root.style.display = 'none'; }
    if (!this.hud) {
      this.hud = new RideHud(root || document.body, { specs, model, world: ride.world, engine: ride.engine, track: ride.track, units: this.settings.units });
      this.hud.setLevel(this.settings.hud || 'game');
      if (shot || !this.settings.showControls || this.hud.level !== 'sim') this.hud.toggleHelp(false);
    }
    // the language button stays reachable while riding: menu, HUD, touch buttons and trail banners follow it
    this._offLang = onLang(() => { this.menu?.relabel?.(); this.hud?.relabel?.(); ride.touch?.relabel?.(); ride.world?.relabel?.(); });
    ride.world?.relabel?.(); // the valley is kept between rides
    // rpm sweet band (torque → power peak) on the hill climb
    const e = specs?.engine || {};
    this._band = Number.isFinite(e.torque_rpm) && Number.isFinite(e.power_rpm) && e.power_rpm > e.torque_rpm ? [e.torque_rpm, e.power_rpm] : null;
    // app chrome auto-hide
    this._app = document.getElementById('app');
    this._lastMove = performance.now();
    this._onMove = (e) => { if (e.movementX || e.movementY) this._lastMove = performance.now(); }; // Chrome fires zero-motion mousemoves on layout changes
    window.addEventListener('mousemove', this._onMove, { passive: true });
  }

  /** A setting changed in the menu: physics / camera via ride, presentation here. */
  _settingChanged(s, key) {
    this.ride._applySettings(key);
    if (key === 'hud') this.hud?.setLevel(s.hud);
    if (key === 'showControls') { this.coach.enabled = !!s.showControls; if (s.showControls) this.coach.reset(); }
  }

  /** H: game → minimal → off → game (the dashboard is a setting). */
  _cycleHud() {
    const h = this.hud;
    if (!h) return;
    const next = HUD_CYCLE[h.level] || 'game';
    h.setLevel(next);
    this.settings.hud = next;
    try { this.ride._applySettings?.('hud'); } catch (e) { /* */ }
    h.toast?.(say(HUD_NAMES[next]), 1.2);
  }

  /** A pause / settings / results menu is open: the world is frozen. */
  get blocking() { return !!this.menu?.open && (this.menu.kind === 'pause' || this.menu.kind === 'settings'); }
  get menuOpen() { return !!this.menu?.open; }

  pause() {
    if (!this.menu || !this.ride.active) return;
    this.sfx?.play('back');
    this.menu.showMain({ pause: true, current: this.game.mode });
  }

  resume() { this.menu?.hide(); }

  toast(text, secs) { this.hud?.toast(text, secs); }

  /**
   * Game cue (countdown beep, checkpoint chime, lap, finish, crash…): the engine-sound
   * module plays it if it says it can (sound.hasSfx(name)), otherwise the small UI synth.
   */
  cue(name) {
    const snd = this.ride.sound;
    try { if (snd?.hasSfx?.(name)) { snd.sfx(name, 1); return; } } catch (e) { /* optional */ }
    this.sfx?.play(name);
  }

  /** Input events go here first. Returns true when the event was consumed. */
  handleEvent(ev) {
    const m = this.menu;
    if (ev.type === 'ui') {
      if (m?.open) this._menuKey(UI_KEYS[ev.action]);
      return true;
    }
    if (ev.type === 'pause') {
      if (!m) return true;
      if (m.open && (m.kind === 'pause' || m.kind === 'settings')) { this.sfx?.play('back'); this.resume(); }
      else if (!m.open || m.kind === 'entry') this.pause();
      this.coach?.note('pause');
      return true;
    }
    const auto2 = !!this.ride?.auto2;
    if (ev.type === 'gearUp') { if (!auto2) this.coach?.note('gearUp'); }
    else if (ev.type === 'respawn') this.coach?.note('respawn');
    if (m?.open) {
      // entry menu: the pad's gear / throttle buttons just start riding (like W/E on the keyboard)
      if (m.kind === 'entry' && (ev.type === 'gearUp' || ev.type === 'engine')) { this.ride.startMode('free'); return ev.type !== 'gearUp'; }
      return m.kind !== 'entry' || ev.type === 'respawn' || ev.type === 'restart';
    }
    if (ev.type === 'help') { if (this.hud) { this.hud._helpPinned = true; this.hud.toggleHelp(); } return true; }
    if (ev.type === 'hud') { this._cycleHud(); return true; }
    return false;
  }

  _menuKey(code) {
    if (!code || !this.menu?._key) return;
    this.menu._key({ code, pad: true, repeat: false, target: null, preventDefault() {}, stopImmediatePropagation() {} });
  }

  /** Game events (countdown, checkpoints, laps, results…) → HUD popups, cues, menus. */
  onGameEvent(ev) {
    const hud = this.hud, ride = this.ride;
    switch (ev.type) {
      case 'countdown': hud?.countdown(ev.n); this.cue('count'); break;
      case 'go': hud?.countdown('GO'); this.cue('go'); break;
      case 'checkpoint':
        this.cue('checkpoint');
        hud?.popup(say('CHECKPOINT {n}/{total}', { n: ev.index + 1, total: ev.total - 1 }), fmtTime(ev.split), 'info');
        break;
      case 'lap':
        if (ev.newBest) {
          hud?.flash('#ffd23d'); this.cue('best'); this._lapCueT = ride.time;
          hud?.popup(say('NEW BEST LAP'), fmtTime(ev.time) + (ev.delta != null ? `  ${fmtTime(ev.delta, { plus: true })}` : ''), 'good');
        } else {
          this.cue('lap'); this._lapCueT = ride.time;
          hud?.popup(`${say('LAP')} ${ev.lap}  ${fmtTime(ev.time)}`, ev.delta != null ? fmtTime(ev.delta, { plus: true }) : '', ev.delta != null && ev.delta <= 0 ? 'good' : 'info');
        }
        break;
      case 'finish': {
        const r = ev.result;
        if (r.newBest) hud?.flash('#ffd23d');
        // let the lap / best-lap jingle of the same frame finish first
        if (this._lapCueT === ride.time) setTimeout(() => { if (ride.active) this.cue('finish'); }, 650);
        else this.cue('finish');
        if (this.menu && !ride.autopilot) {
          this.menu.showResults(r, {
            onRetry: () => ride.startMode(r.mode),
            onMenu: () => this.menu.showMain({ last: r.mode }),
            onFree: () => ride.startMode('free'),
          });
        } else if (ride.autopilot) {
          ride.startMode(r.mode); // demo: loop
        }
        break;
      }
      case 'respawn': this._respawnAt = performance.now(); if (ev.reason !== 'start' && ev.reason !== 'scenario') hud?.popup(ev.reason === 'manual' ? say('RESPAWN') : ev.reason === 'crash' ? say('BACK ON TRACK') : say('RESCUED'), '', 'info'); break;
      case 'trick': hud?.popup(ev.text, ev.sub, ''); this.cue('trick'); break;
      case 'popup': hud?.popup(ev.text, '', ev.kind || ''); if (ev.kind === 'combo') this.cue('combo'); break;
      case 'goal': hud?.popup(say('GOAL {n}/{total}', { n: ev.count, total: ev.total }), say(ev.name).toUpperCase(), 'goal'); this.cue('best'); break;
      case 'wrongWay': this.cue('wrong'); break;
      case 'modeStart': hud?.messages?.clear(); break; // the timer names the mode
      default: break;
    }
  }

  /** Physics events → presentation: crash cue, prop "brush" edge pulse, landing tip. */
  onPhysEvent(ev) {
    if (ev.type === 'crash') this.cue('crash');
    else if (ev.type === 'contact') { const vn = Math.abs(ev.vn || 0); if (vn > 1.2) this.hud?.edge?.(Math.min(1, vn / 6)); }
    // a real jump only — the short drop after a respawn / placement is not a landing worth a tip
    else if (ev.type === 'land') {
      const air = ev.airTime ?? this.ride?.phys?.lastAirTime ?? 0;
      if (air > 0.45 && performance.now() - (this._respawnAt || -1e9) > 2000) this.coach?.landed(ev.impact || 0);
    }
  }

  update(dt, hs) {
    const ride = this.ride, m = this.menu, g = this.game;
    const inp = this.input?.state;
    // entry board: a pad rider just pulls the trigger / steers to ride off
    if (m?.open && m.kind === 'entry' && inp && (inp.throttle > 0.25 || Math.abs(inp.steer || 0) > 0.5) && this.input?.device === 'pad') {
      if (g.mode === 'free' && g.phase === 'running') m.hide(); else ride.startMode('free');
    }
    if (hs) {
      hs.menuOpen = !!m?.open;
      if (g?.mode === 'climb' && this._band) hs.band = this._band;
      // contextual hint (one at a time; never in timed runs or under a menu)
      if (this.coach && this.hud && hs.device !== 'touch') {
        const p = hs.phys;
        let off = null;
        if (p?.pos && typeof ride.world?.trackFrame === 'function') {
          const f = ride.world.trackFrame(p.pos.x, p.pos.z, this._tf);
          off = Math.abs(f.d) - f.halfWidth;
        }
        if ((hs.throttle || 0) > 0.15) this._ridingT += dt;
        const e = ride.engine;
        const h = this.coach.update(dt, {
          device: hs.device, mode: g?.mode, phase: g?.phase, speed: hs.speed || 0, throttle: hs.throttle || 0,
          steer: inp?.steer ?? 0, gear: hs.gear, gears: hs.gears, rpm: hs.rpm, redline: e?.p?.redline || e?.redlineRpm || 7000,
          running: hs.running, crashed: hs.crashed, gearbox: hs.gearbox, auto2: hs.auto2 ?? !!ride.auto2, stuck: ride.respawner?.stuckT || 0,
          menuOpen: !!m?.open, offTrack: off,
        });
        this.hud.showHint(h);
        const t = this.coach.easyToast(this.settings.assist, this._ridingT);
        if (t) this.hud.toast(say(t), 3.5);
      }
    }
    this.hud?.update(dt, hs);
    // app chrome: hidden while riding, back on mouse move or under a menu
    if (this._app) {
      const off = ride.active && !m?.open && performance.now() - this._lastMove > 2000;
      if (off !== this._chromeOff) { this._chromeOff = off; this._app.classList.toggle('thg-chrome-off', off); }
    }
  }

  dispose() {
    this._offLang?.();
    if (this._onEsc && this.hasDom) window.removeEventListener('keydown', this._onEsc, { capture: true });
    if (this._onMove && this.hasDom) window.removeEventListener('mousemove', this._onMove);
    if (this._onAway && this.hasDom) { window.removeEventListener('blur', this._onAway); document.removeEventListener('visibilitychange', this._onAway); }
    this._app?.classList.remove('thg-chrome-off');
    this.menu?.dispose();
    this.hud?.dispose();
    if (this._hudDisplay != null && this.root) { this.root.style.display = this._hudDisplay; this._hudDisplay = null; }
    try { this.sfx?.ctx?.close?.(); } catch (e) { /* */ }
  }
}

export default RideUI;
