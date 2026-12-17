// Ride menus (DOM): mode select on entering ride, pause (Esc), settings, results.
// Keyboard: ↑ ↓ choose · ← → change a setting · Enter select · Esc back / resume.
// On the entry menu, simply starting to ride (W, E, A, D) picks Free Ride.
// Also a tiny WebAudio UI synth (countdown beeps, checkpoint chime, best-lap
// fanfare) that is independent of src/audio.
import { GAME_MODES, MODE_ORDER, fmtTime } from './game.js';

const CSS = `
.thg-menu{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:auto;z-index:15;
  background:radial-gradient(ellipse at 50% 60%,rgba(6,8,10,.35),rgba(4,5,7,.78));font-family:"Inter","Segoe UI",system-ui,sans-serif;color:#eef2f6;
  opacity:0;transition:opacity .22s;user-select:none;-webkit-user-select:none}
.thg-menu.on{opacity:1}
.thg-menu.entry{background:linear-gradient(90deg,rgba(4,5,7,.82) 0%,rgba(4,5,7,.55) 46%,rgba(4,5,7,0) 75%)}
.thg-menu.entry{justify-content:flex-start;padding-left:6vw}
.thg-menu .card{width:min(560px,92vw);max-height:calc(100% - 76px);overflow:auto;margin-top:30px;padding:22px 24px 18px;border-radius:16px;background:linear-gradient(180deg,rgba(18,21,26,.9),rgba(11,13,16,.88));
  border:1px solid rgba(255,255,255,.09);box-shadow:0 24px 70px rgba(0,0,0,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transform:translateY(8px);transition:transform .25s}
.thg-menu.on .card{transform:none}
.thg-menu .kick{font-size:11px;letter-spacing:.22em;color:#ff8a3d;font-weight:700;text-transform:uppercase}
.thg-menu h2{margin:4px 0 2px;font-size:30px;font-weight:800;letter-spacing:.01em;line-height:1.1}
.thg-menu .sub{color:#9fa9b4;font-size:13px;margin-bottom:14px}
.thg-menu .list{display:flex;flex-direction:column;gap:7px}
.thg-menu .mi{display:flex;align-items:center;gap:14px;width:100%;text-align:left;padding:11px 14px;border-radius:11px;border:1px solid rgba(255,255,255,.07);
  background:rgba(255,255,255,.035);color:inherit;font:inherit;cursor:pointer;transition:background .12s,border-color .12s,transform .12s}
.thg-menu .mi:hover,.thg-menu .mi.sel{background:rgba(255,138,61,.14);border-color:rgba(255,138,61,.65);transform:translateX(3px)}
.thg-menu .mi .ic{width:38px;height:38px;flex:none;border-radius:9px;display:grid;place-items:center;background:rgba(255,255,255,.06);font-size:19px}
.thg-menu .mi.sel .ic{background:#ff8a3d;color:#111}
.thg-menu .mi .tx{flex:1;min-width:0}
.thg-menu .mi .nm{font-weight:700;font-size:15.5px}
.thg-menu .mi .ds{font-size:12px;color:#9aa5b1;margin-top:2px;line-height:1.35}
.thg-menu .mi .bs{font-size:12px;color:#cfd6dd;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.thg-menu .mi .bs small{display:block;color:#7f8a95;font-size:10px;letter-spacing:.08em}
.thg-menu .mi.small{padding:7px 14px}
.thg-menu .mi.set{padding:5px 12px 5px 14px}
.thg-menu .mi.small .nm{font-size:13.5px;font-weight:600}
.thg-menu .row2{display:flex;gap:7px;margin-top:9px}
.thg-menu .row2 .mi{justify-content:center}
.thg-menu .foot{margin-top:12px;font-size:11px;color:#77828d;display:flex;gap:14px;flex-wrap:wrap}
.thg-menu kbd{display:inline-block;padding:0 5px;border-radius:4px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);font:600 10px/1.6 ui-monospace,Menlo,monospace;color:#dfe5ea}
.thg-menu .medal{display:inline-block;width:12px;height:12px;border-radius:50%;vertical-align:-1px;margin-left:5px;box-shadow:inset 0 -2px 3px rgba(0,0,0,.35)}
.thg-menu .medal.gold{background:radial-gradient(circle at 35% 30%,#fff6b0,#e2b114 60%,#9a6f00)}
.thg-menu .medal.silver{background:radial-gradient(circle at 35% 30%,#ffffff,#b9c2cc 60%,#6c7680)}
.thg-menu .medal.bronze{background:radial-gradient(circle at 35% 30%,#ffd9b0,#c27a3a 60%,#7a4316)}
.thg-menu .set{display:flex;align-items:center;justify-content:space-between;gap:12px}
.thg-menu .opts{display:flex;gap:4px}
.thg-menu .opt{padding:4px 9px;border-radius:7px;font-size:12px;background:rgba(255,255,255,.06);color:#aab4be;border:1px solid transparent;cursor:pointer}
.thg-menu .opt.on{background:#ff8a3d;color:#14110e;font-weight:700}
.thg-menu .res-medal{width:84px;height:84px;border-radius:50%;margin:6px auto 6px;display:grid;place-items:center;font-size:30px;font-weight:900;color:rgba(0,0,0,.55);
  box-shadow:0 8px 30px rgba(0,0,0,.5),inset 0 -6px 12px rgba(0,0,0,.3);animation:thgMedal .7s cubic-bezier(.2,1.6,.4,1) both}
.thg-menu .res-medal.gold{background:radial-gradient(circle at 35% 30%,#fff6b0,#e2b114 55%,#9a6f00)}
.thg-menu .res-medal.silver{background:radial-gradient(circle at 35% 30%,#fff,#b9c2cc 55%,#6c7680)}
.thg-menu .res-medal.bronze{background:radial-gradient(circle at 35% 30%,#ffd9b0,#c27a3a 55%,#7a4316)}
.thg-menu .res-medal.none{background:rgba(255,255,255,.08);color:#9aa5b1;font-size:13px;font-weight:700}
@keyframes thgMedal{from{transform:scale(.2) rotate(-30deg);opacity:0}to{transform:none;opacity:1}}
.thg-menu .res-main{text-align:center;font-size:44px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:.01em}
.thg-menu .res-nb{text-align:center;color:#ffd23d;font-weight:800;letter-spacing:.18em;font-size:12px;margin-top:-2px;animation:thgPulse 1s ease-in-out infinite alternate}
@keyframes thgPulse{from{opacity:.55}to{opacity:1}}
.thg-menu .res-tab{width:100%;border-collapse:collapse;margin:12px 0 4px;font-size:13px;font-variant-numeric:tabular-nums}
.thg-menu .res-tab td{padding:4px 6px;border-top:1px solid rgba(255,255,255,.06)}
.thg-menu .res-tab td:last-child{text-align:right;color:#fff}
.thg-menu .res-tab td.g{color:#ffd23d}.thg-menu .res-tab td.s{color:#d4dbe2}.thg-menu .res-tab td.b{color:#e0975a}
.thg-menu .res-tab tr.hit td{background:rgba(255,255,255,.05)}
`;

function injectCss() {
  if (typeof document === 'undefined' || document.getElementById('thg-menu-css')) return;
  const st = document.createElement('style');
  st.id = 'thg-menu-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};

const ICONS = { free: '⛰', trial: '⏱', stunt: '★', climb: '⚑' };
const RIDE_KEYS = new Set(['KeyW', 'KeyE', 'KeyA', 'KeyD', 'ShiftLeft', 'ShiftRight']);

// ───────────────────────────── UI sound ─────────────────────────────
export class UiSfx {
  constructor() { this.enabled = true; this.volume = 0.8; this.ctx = null; }
  _ctx() {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; this.ctx = new AC(); }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch (e) { return null; }
  }
  _tone(f, t0, dur, { type = 'square', gain = 0.12, glide = 0 } = {}) {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t0 + dur);
    const v = gain * this.volume;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  play(name) {
    if (this.volume <= 0) return;
    const c = this._ctx(); if (!c) return;
    const t = c.currentTime + 0.01;
    try {
      switch (name) {
        case 'move': this._tone(880, t, 0.04, { type: 'triangle', gain: 0.05 }); break;
        case 'select': this._tone(660, t, 0.06, { type: 'triangle', gain: 0.08 }); this._tone(990, t + 0.05, 0.08, { type: 'triangle', gain: 0.08 }); break;
        case 'back': this._tone(520, t, 0.07, { type: 'triangle', gain: 0.07, glide: 0.7 }); break;
        case 'count': this._tone(620, t, 0.16, { type: 'square', gain: 0.07 }); break;
        case 'go': this._tone(1240, t, 0.42, { type: 'square', gain: 0.08 }); break;
        case 'checkpoint': this._tone(1046, t, 0.09, { type: 'sine', gain: 0.14 }); this._tone(1568, t + 0.08, 0.18, { type: 'sine', gain: 0.14 }); break;
        case 'lap': [784, 988, 1175].forEach((f, i) => this._tone(f, t + i * 0.09, 0.16, { type: 'triangle', gain: 0.12 })); break;
        case 'best': [784, 988, 1175, 1568].forEach((f, i) => this._tone(f, t + i * 0.1, i === 3 ? 0.5 : 0.14, { type: 'square', gain: 0.06 })); break;
        case 'finish': [523, 659, 784, 1046, 1318].forEach((f, i) => this._tone(f, t + i * 0.11, i === 4 ? 0.6 : 0.16, { type: 'triangle', gain: 0.12 })); break;
        case 'trick': this._tone(740, t, 0.07, { type: 'triangle', gain: 0.07, glide: 1.5 }); break;
        case 'combo': this._tone(880, t, 0.08, { type: 'square', gain: 0.05, glide: 1.6 }); this._tone(1320, t + 0.07, 0.1, { type: 'square', gain: 0.05 }); break;
        case 'wrong': this._tone(220, t, 0.25, { type: 'sawtooth', gain: 0.05 }); this._tone(196, t + 0.25, 0.3, { type: 'sawtooth', gain: 0.05 }); break;
        case 'crash': this._tone(150, t, 0.35, { type: 'sawtooth', gain: 0.06, glide: 0.45 }); this._tone(95, t + 0.05, 0.4, { type: 'triangle', gain: 0.1, glide: 0.6 }); break;
        case 'respawn': this._tone(330, t, 0.18, { type: 'sine', gain: 0.08, glide: 2 }); break;
        default: break;
      }
    } catch (e) { /* ignore */ }
  }
}

// ───────────────────────────── menu ─────────────────────────────
export class RideMenu {
  /**
   * @param {HTMLElement} root
   * @param {{ bikeName:string, settings:object, cameraModes:string[], cameraLabels:object,
   *   bestFor:(mode:string)=>{text:string, medal:string|null}|null,
   *   onStart:(mode:string)=>void, onResume:()=>void, onRestart:()=>void, onGarage:()=>void,
   *   onSettings:(settings:object, key:string)=>void, sfx?:UiSfx }} o
   */
  constructor(root, o) {
    injectCss();
    this.o = o;
    this.sfx = o.sfx || null;
    this.el = el('div', 'thg-menu', root);
    this.el.style.display = 'none';
    this.open = false;
    this.kind = null; // 'entry' | 'pause' | 'settings' | 'results'
    this._items = [];
    this._sel = 0;
    this._onKey = (e) => this._key(e);
    window.addEventListener('keydown', this._onKey, { capture: true });
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
  }

  get paused() { return this.open && this.kind !== 'entry'; }

  _show(kind) {
    this.kind = kind;
    this.open = true;
    this.el.className = `thg-menu ${kind === 'entry' ? 'entry' : ''}`;
    this.el.style.display = 'flex';
    // next frame → fade in
    requestAnimationFrame(() => this.el.classList.add('on'));
    this.el.replaceChildren();
    this._items = [];
    return el('div', 'card', this.el);
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    this.kind = null;
    this.el.classList.remove('on');
    this.el.style.display = 'none';
    this.el.replaceChildren();
    this._items = [];
  }

  _item(parent, { icon, name, desc, best, medal, onClick, cls = '' }) {
    const b = el('button', `mi ${cls}`, parent);
    b.type = 'button';
    if (icon) el('div', 'ic', b, icon);
    const tx = el('div', 'tx', b);
    el('div', 'nm', tx, name);
    if (desc) el('div', 'ds', tx, desc);
    if (best != null || medal) {
      const bs = el('div', 'bs', b);
      el('small', null, bs, 'BEST');
      const v = el('span', null, bs, best ?? '—');
      if (medal) el('i', `medal ${medal}`, v);
    }
    const idx = this._items.length;
    b.addEventListener('mouseenter', () => this._select(idx, false));
    b.addEventListener('click', () => { this.sfx?.play('select'); onClick(); });
    this._items.push({ el: b, onClick });
    return b;
  }

  _select(i, sound = true) {
    if (!this._items.length) return;
    i = (i + this._items.length) % this._items.length;
    if (sound && i !== this._sel) this.sfx?.play('move');
    this._sel = i;
    this._items.forEach((it, k) => it.el.classList.toggle('sel', k === i));
  }

  /** Mode select (entry: shown on entering ride; pause: Esc while riding). */
  showMain({ pause = false, current = null, last = 'free' } = {}) {
    this._back = null;
    const c = this._show(pause ? 'pause' : 'entry');
    el('div', 'kick', c, pause ? 'Paused' : 'Ride');
    el('h2', null, c, this.o.bikeName || 'Ride');
    el('div', 'sub', c, pause ? `${GAME_MODES[current]?.name || 'Free Ride'} · the clock is stopped` : 'Choose how you want to ride. Esc pauses at any time.');
    const list = el('div', 'list', c);
    let sel = 0;
    if (pause) {
      this._item(list, { icon: '▶', name: 'Resume', desc: 'Back to the ride', onClick: () => this.o.onResume(), cls: 'small' });
      if (current && current !== 'free') this._item(list, { icon: '↻', name: `Restart ${GAME_MODES[current].name}`, desc: 'From the start line, new countdown', onClick: () => this.o.onRestart(), cls: 'small' });
    }
    for (const id of MODE_ORDER) {
      const m = GAME_MODES[id];
      const b = this.o.bestFor?.(id);
      const it = this._item(list, { icon: ICONS[id], name: m.name, desc: pause ? null : m.desc, best: id === 'free' ? null : (b?.text ?? '—'), medal: b?.medal, onClick: () => this.o.onStart(id), cls: pause ? 'small' : '' });
      if (!pause && id === last) sel = this._items.length - 1;
      void it;
    }
    const row = el('div', 'row2', c);
    this._item(row, { icon: '⚙', name: 'Settings', onClick: () => this.showSettings(() => this.showMain({ pause, current, last })), cls: 'small' });
    this._item(row, { icon: '⌂', name: 'Garage', onClick: () => this.o.onGarage(), cls: 'small' });
    const f = el('div', 'foot', c);
    f.innerHTML = pause
      ? '<span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>Enter</kbd> select</span><span><kbd>Esc</kbd> resume</span><span><kbd>R</kbd> respawn</span>'
      : '<span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>Enter</kbd> select</span><span><kbd>W</kbd> just ride</span><span><kbd>1</kbd>–<kbd>5</kbd> switch bike</span>';
    this._select(sel, false);
  }

  showSettings(back) {
    const c = this._show(this.kind === 'entry' ? 'entry' : 'settings');
    this._back = back;
    el('div', 'kick', c, 'Settings');
    el('h2', null, c, 'Ride settings');
    el('div', 'sub', c, '← → to change · saved for next time');
    const list = el('div', 'list', c);
    const s = this.o.settings;
    const camOpts = (this.o.cameraModes || ['chase', 'helmet', 'trackside', 'orbit']).map((m) => [m, (this.o.cameraLabels?.[m] || m).replace(/ cam$/i, '')]);
    const rows = [
      ['assist', 'Riding assists', [['arcade', 'Arcade'], ['sport', 'Sport'], ['sim', 'Sim']]],
      ['autoClutch', 'Auto-clutch', [[true, 'On'], [false, 'Off']]],
      ['gearbox', 'Gear shifting', [['manual', 'Manual'], ['auto', 'Automatic']]],
      ['camera', 'Camera', camOpts],
      ['units', 'Units', [['kmh', 'km/h'], ['mph', 'mph']]],
      ['volume', 'Sound volume', [[0, 'Off'], [0.4, '40%'], [0.7, '70%'], [1, '100%']]],
      ['laps', 'Time-trial laps', [[1, '1'], [2, '2'], [3, '3'], [5, '5']]],
      ['ghost', 'Ghost of best lap', [[true, 'On'], [false, 'Off']]],
      ['showControls', 'Show controls', [[true, 'On'], [false, 'Off']]],
    ];
    for (const [key, label, opts] of rows) {
      const b = el('button', 'mi small set', list);
      b.type = 'button';
      el('div', 'nm', b, label);
      const o = el('div', 'opts', b);
      const paint = () => {
        o.replaceChildren();
        const cur = s[key];
        let ci = opts.findIndex(([v]) => v === cur);
        if (ci < 0 && typeof cur === 'number') ci = opts.reduce((bi, [v], i) => (Math.abs(v - cur) < Math.abs(opts[bi][0] - cur) ? i : bi), 0);
        opts.forEach(([v, t], i) => {
          const x = el('span', `opt${i === ci ? ' on' : ''}`, o, t);
          x.addEventListener('click', (e) => { e.stopPropagation(); set(v); });
        });
        return ci;
      };
      const set = (v) => { s[key] = v; this.sfx?.play('move'); paint(); this.o.onSettings?.(s, key); };
      const step = (d) => { const ci = paint(); const ni = Math.min(opts.length - 1, Math.max(0, (ci < 0 ? 0 : ci) + d)); if (ni !== ci) set(opts[ni][0]); };
      paint();
      const idx = this._items.length;
      b.addEventListener('mouseenter', () => this._select(idx, false));
      b.addEventListener('click', () => step(1 - (paint() === opts.length - 1 ? opts.length : 0)));
      this._items.push({ el: b, onClick: () => step(1), step });
    }
    const row = el('div', 'row2', c);
    this._item(row, { icon: '←', name: 'Back', onClick: () => this._goBack(), cls: 'small' });
    el('div', 'foot', c).innerHTML = '<span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>←</kbd><kbd>→</kbd> change</span><span><kbd>Esc</kbd> back</span>';
    this._select(0, false);
  }

  _goBack() { const b = this._back; this._back = null; this.sfx?.play('back'); if (b) b(); else this.o.onResume(); }

  /**
   * @param {object} r  Game.result
   * @param {{onRetry:()=>void, onMenu:()=>void, onFree:()=>void, units?:string}} cb
   */
  showResults(r, cb) {
    this._back = null;
    const c = this._show('results');
    const m = GAME_MODES[r.mode];
    el('div', 'kick', c, `${m.name} · finished`);
    el('h2', null, c, this.o.bikeName || '');
    const medal = el('div', `res-medal ${r.medal || 'none'}`, c, r.medal ? r.medal[0].toUpperCase() : 'NO MEDAL');
    void medal;
    const fmt = (v) => (r.kind === 'score' ? `${Math.round(v ?? 0).toLocaleString('en-US')}` : fmtTime(v));
    el('div', 'res-main', c, r.value == null ? '—' : fmt(r.value) + (r.kind === 'score' ? ' pts' : ''));
    if (r.newBest) el('div', 'res-nb', c, r.mode === 'trial' ? 'NEW BEST LAP' : r.kind === 'score' ? 'NEW HIGH SCORE' : 'NEW RECORD');
    const tab = el('table', 'res-tab', c);
    const tr = (a, b, cls = '', hit = false) => { const t = el('tr', hit ? 'hit' : '', tab); el('td', null, t, a); el('td', cls, t, b); };
    if (r.mode === 'trial') r.laps.forEach((l) => tr(`Lap ${l.lap}`, fmtTime(l.time), '', l.time === r.value));
    tr(r.kind === 'score' ? 'High score' : 'Best', r.best == null ? '—' : fmt(r.best));
    if (r.targets) {
      tr('Gold', fmt(r.targets.gold), 'g', r.medal === 'gold');
      tr('Silver', fmt(r.targets.silver), 's', r.medal === 'silver');
      tr('Bronze', fmt(r.targets.bronze), 'b', r.medal === 'bronze');
    }
    tr('Crashes · respawns', `${r.crashes} · ${r.respawns}`);
    if (r.mode === 'stunt') tr('Tricks', String(r.tricks));
    const row = el('div', 'row2', c);
    this._item(row, { icon: '↻', name: 'Retry', onClick: cb.onRetry, cls: 'small' });
    this._item(row, { icon: '☰', name: 'Modes', onClick: cb.onMenu, cls: 'small' });
    this._item(row, { icon: '⛰', name: 'Free ride', onClick: cb.onFree, cls: 'small' });
    el('div', 'foot', c).innerHTML = '<span><kbd>Enter</kbd> retry</span><span><kbd>Esc</kbd> modes</span>';
    this._select(0, false);
    this._resultsCb = cb;
    this.sfx?.play(r.medal || r.newBest ? 'finish' : 'lap');
  }

  _key(e) {
    if (!this.open) return;
    const code = e.code;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    // entry menu: just start riding → Free Ride (the key still reaches the ride input)
    if (this.kind === 'entry' && RIDE_KEYS.has(code)) { this.o.onStart('free', { fromKey: true }); return; }
    let handled = true;
    switch (code) {
      case 'ArrowUp': this._select(this._sel - 1); break;
      case 'ArrowDown': case 'Tab': this._select(this._sel + 1); break;
      case 'ArrowLeft': this._items[this._sel]?.step?.(-1); break;
      case 'ArrowRight': this._items[this._sel]?.step?.(1); break;
      case 'Enter': case 'NumpadEnter': case 'Space': if (!e.repeat) { this.sfx?.play('select'); this._items[this._sel]?.onClick(); } break;
      case 'Escape':
        if (this._back) this._goBack();
        else if (this.kind === 'pause') { this.sfx?.play('back'); this.o.onResume(); }
        else if (this.kind === 'results') { this.sfx?.play('back'); this._resultsCb?.onMenu(); }
        else if (this.kind === 'entry') { this.o.onStart('free'); }
        break;
      default: handled = false;
    }
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (this.kind !== 'entry' && !/^Digit[1-5]$|^Key[GMB]$/.test(code)) {
      // paused: keep riding keys away from the bike (garage keys G/M/B and 1–5 still work)
      e.stopImmediatePropagation();
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onKey, { capture: true });
    this.el.remove();
  }
}
