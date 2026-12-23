// Ride menus (DOM): mode board on entering ride, pause (Esc / pad Start), settings, results.
// Keyboard: ↑ ↓ choose · ← → change a setting · Enter select · Esc back / resume.
// Gamepad (via RideUI 'ui' events): D-pad / stick move · A select · B back.
// The entry board never blocks riding: W / RT (or E, A, D) just rides off in Free Ride.
// Pause menu (GAME-DESIGN §8.6): Resume · Restart · modes · Bike (← → pick, Enter switch) · Exhaust A/B ·
// Settings (assists Easy/Normal/Sim, gearbox, camera, HUD, units, volume…) · Garage.
// Also a tiny WebAudio UI synth (countdown beeps, checkpoint chime, best-lap
// fanfare) that is independent of src/audio.
import { GAME_MODES, MODE_ORDER, fmtTime, isLapMode } from './game.js';
import { BIKES } from '../bikes/registry.js';
import { isTextTarget } from './input.js';
import { bikeIndexForEvent, bikeShortcutLabel } from '../ui/bike-keys.js';
import { t as say, tc, tn, count, lang } from '../ui/i18n.js';

const CSS = `
.thg-menu{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:auto;z-index:15;
  background:radial-gradient(ellipse at 50% 60%,rgba(6,8,10,.35),rgba(4,5,7,.78));font-family:"Inter","Segoe UI",system-ui,sans-serif;color:#eef2f6;
  opacity:0;transition:opacity .22s;user-select:none;-webkit-user-select:none}
.thg-menu.on{opacity:1}
.thg-menu.entry{background:linear-gradient(90deg,rgba(4,5,7,.82) 0%,rgba(4,5,7,.55) 46%,rgba(4,5,7,0) 75%)}
.thg-menu.entry{justify-content:flex-start;padding-left:4vw;background:linear-gradient(90deg,rgba(4,5,7,.7) 0%,rgba(4,5,7,.35) 34%,rgba(4,5,7,0) 55%)}
.thg-menu.entry .card{width:min(400px,90vw);padding:16px 18px 14px}
.thg-menu.entry h2{font-size:24px}
.thg-menu.entry .mi{padding:8px 12px}
.thg-menu.entry .mi .ic{width:30px;height:30px;font-size:16px}
.thg-menu .go{display:flex;align-items:center;gap:10px;margin:2px 0 12px;padding:10px 12px;border-radius:11px;background:rgba(61,255,122,.1);border:1px solid rgba(61,255,122,.45);font-weight:800;font-size:15px;letter-spacing:.02em;animation:thgGo 1.1s ease-in-out infinite alternate}
.thg-menu .go kbd{font-size:13px;padding:2px 8px}
.thg-menu .go span{white-space:nowrap;display:inline-flex;align-items:center;gap:5px}
.thg-menu .go .dot{opacity:.45}
@keyframes thgGo{from{box-shadow:0 0 0 rgba(61,255,122,0)}to{box-shadow:0 0 22px rgba(61,255,122,.28)}}
.thg-menu .mi .val{font-size:12.5px;color:#ffb21f;font-weight:700;white-space:nowrap}
.thg-menu .card{width:min(560px,92vw);max-height:calc(100% - 76px);overflow:auto;margin-top:30px;padding:22px 24px 18px;border-radius:16px;background:linear-gradient(180deg,rgba(18,21,26,.9),rgba(11,13,16,.88));
  border:1px solid rgba(255,255,255,.09);box-shadow:0 24px 70px rgba(0,0,0,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transform:translateY(8px);transition:transform .25s}
.thg-menu.on .card{transform:none}
.thg-menu .kick{font-size:11px;letter-spacing:.22em;color:#ff8a3d;font-weight:700;text-transform:uppercase}
.thg-menu h2{margin:4px 0 2px;font-size:30px;font-weight:800;letter-spacing:.01em;line-height:1.1}
.thg-menu .sub{color:#9fa9b4;font-size:13px;margin-bottom:14px}
.thg-menu .list{display:flex;flex-direction:column;gap:7px}
.thg-menu .mi{display:flex;align-items:center;gap:14px;width:100%;text-align:left;padding:11px 14px;border-radius:11px;border:1px solid rgba(255,255,255,.07);
  background:rgba(255,255,255,.035);color:inherit;font:inherit;cursor:pointer;transition:background .12s,border-color .12s,transform .12s}
.thg-menu .mi.sel{background:rgba(255,138,61,.14);border-color:rgba(255,138,61,.65);transform:translateX(3px)}
.thg-menu .mi:hover:not(.sel){background:rgba(255,255,255,.07)}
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
.thg-menu .row2 .mi{justify-content:center;flex:1 1 0;min-width:0}
@media (min-width:481px){.thg-menu.entry .row2 .mi{flex:1 1 auto;width:auto;gap:6px;padding:8px 6px}}
@media (max-width:480px){.thg-menu .row2 .mi{flex-direction:column;gap:4px;padding:7px 4px;text-align:center}.thg-menu .row2 .mi .tx{flex:none}}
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
.thg-menu .res-medal{width:84px;height:84px;border-radius:50%;margin:6px auto 6px;display:grid;place-items:center;text-align:center;line-height:1.15;font-size:30px;font-weight:900;color:rgba(0,0,0,.55);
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
.thg-menu .goals{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:9px 18px;margin-top:12px}
.thg-menu .goal{display:flex;gap:10px;align-items:flex-start;font-size:12.5px;line-height:1.35}
.thg-menu .goal i{flex:none;width:18px;height:18px;margin-top:1px;border-radius:5px;border:1.5px solid rgba(255,255,255,.3);display:grid;place-items:center;font-style:normal;font-size:12px;font-weight:800}
.thg-menu .goal.done i{background:#ff8a3d;border-color:#ff8a3d;color:#14110e}
.thg-menu .goal b{display:block;font-size:13.5px}
.thg-menu .row2.stick{position:sticky;bottom:-6px;z-index:1;background:rgba(14,16,20,.94);border-radius:11px}
/* a low screen scrolls the card under the pinned row: nothing may show through or below it */
@media (max-height:480px){.thg-menu .row2.stick{background:#0e1014;box-shadow:0 22px 0 #0e1014}.thg-menu .row2.stick+.foot{position:relative;z-index:2}}
.thg-menu .goal span{color:#aeb8c2}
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

/** Key caps and what they do, for the hint lines: keys('↑ ↓', 'choose'). */
const keys = (caps, text) => `<span>${caps.split(' ').map((k) => `<kbd>${k}</kbd>`).join('')} ${text}</span>`;
const MEDAL_NAMES = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const ICONS = { free: '⛰', trial: '⏱', mx: '∞', stunt: '★', climb: '⚑' };
// Entry board: every riding key rides off (Free Ride) and still reaches the bike — the arrows, Space and
// S are riding keys too (↑ throttle, ← → steer, Space rear brake), so the board never steals them.
// Keyboard navigation of the board needs focus first: Tab (then ↑ ↓ Tab Enter), the mouse, or the pad D-pad.
const RIDE_KEYS = new Set(['KeyW', 'KeyE', 'KeyA', 'KeyD', 'KeyS', 'KeyQ', 'ShiftLeft', 'ShiftRight',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const NAV_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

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
    this._view = null; // draws the open card again (language change)
    this._onKey = (e) => this._key(e);
    window.addEventListener('keydown', this._onKey, { capture: true });
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
  }

  get paused() { return this.open && this.kind !== 'entry'; }

  _show(kind) {
    // moving between the entry board's own cards (board ⇄ settings) keeps the keyboard focus a Tab gave it:
    // otherwise ↓ on the settings card just opened from the board rode off into Free Ride
    const keepNav = this.open && this.kind === 'entry' && kind === 'entry' && !!this._kbNav;
    this.kind = kind;
    this.open = true;
    this._kbNav = keepNav; // entry board: keyboard navigation only after Tab (arrows are riding keys)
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

  /** The language changed while a card is open: draw the same card again, same row selected. */
  relabel() {
    if (!this.open || !this._view) return;
    const sel = this._sel;
    this._view();
    this._select(sel, false);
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
      el('small', null, bs, say('BEST'));
      const v = el('span', null, bs, best ?? '—');
      if (medal) el('i', `medal ${medal}`, v);
    }
    const idx = this._items.length;
    b.addEventListener('mousemove', (e) => { if ((e.movementX || e.movementY) && this._sel !== idx) this._select(idx, false); }); // real pointer motion only: a menu opening under a resting cursor keeps its keyboard selection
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

  /** Mode board (entry: on entering ride, never blocks riding) or the pause menu (Esc / Start). */
  showMain({ pause = false, current = null, last = 'free' } = {}) {
    this._back = null;
    this._view = () => this.showMain({ pause, current, last });
    const c = this._show(pause ? 'pause' : 'entry');
    el('div', 'kick', c, pause ? say('Paused') : say('Ride'));
    el('h2', null, c, this.o.bikeName || say('Ride'));
    const pad = this.o.device?.() === 'pad';
    if (!pause) {
      const go = el('div', 'go', c);
      if (this.o.device?.() === 'touch') go.textContent = say('Hold Gas and slide ↑ forward or ↓ back · Shift with − and +');
      else go.innerHTML = [pad ? keys('RT', say('ride now')) : keys('W ↑', say('ride now')), pad ? keys('D-pad A', say('pick a mode')) : keys('Tab', say('pick a mode'))].join('<span class="dot">·</span>');
    } else el('div', 'sub', c, say('{mode} · the world is paused, the engine idles', { mode: say(GAME_MODES[current]?.name || 'Free Ride') }));
    const list = el('div', 'list', c);
    let sel = 0;
    if (pause) {
      this._item(list, { icon: '▶', name: say('Resume'), desc: null, onClick: () => this.o.onResume(), cls: 'small' });
      if (current && current !== 'free') this._item(list, { icon: '↻', name: say('Restart {mode}', { mode: say(GAME_MODES[current].name) }), desc: null, onClick: () => this.o.onRestart(), cls: 'small' });
      else this._item(list, { icon: '↻', name: say('Back to the start line'), desc: null, onClick: () => this.o.onRestart(), cls: 'small' });
    }
    for (const id of MODE_ORDER) {
      const m = GAME_MODES[id];
      const b = this.o.bestFor?.(id);
      const it = this._item(list, { icon: ICONS[id], name: say(m.name), desc: !pause && id === 'free' ? say('The whole valley, no clock') : null, best: id === 'free' ? null : (b?.text ?? '—'), medal: b?.medal, onClick: () => this.o.onStart(id), cls: 'small' });
      if (!pause && id === last) sel = this._items.length - 1;
      void it;
    }
    if (this.o.onForest) this._item(list, { icon: '🌲', name: say('Forest road'), desc: pause ? null : say('Through a wet wood, seen from the helmet'), onClick: () => this.o.onForest(), cls: 'small forest' });
    if (pause) {
      this._bikeRow(list);
      if (this.o.exhaust) this._exhaustRow(list);
    }
    const row = el('div', 'row2', c);
    this._item(row, { icon: '⚙', name: say('Settings'), onClick: () => this.showSettings(() => this.showMain({ pause, current, last })), cls: 'small' });
    const goals = this.o.goals?.();
    if (goals) this._item(row, { icon: '✓', name: say('Goals {n}/{total}', { n: goals.count, total: goals.total }), onClick: () => this.showGoals(() => this.showMain({ pause, current, last })), cls: 'small' });
    this._item(row, { icon: '⌂', name: say('Garage'), onClick: () => this.o.onGarage(), cls: 'small' });
    const f = el('div', 'foot', c);
    const keyHint = bikeShortcutLabel(BIKES.length).replace(/\d/g, '<kbd>$&</kbd>');
    f.innerHTML = pause
      ? (pad ? keys('D-pad', say('choose')) + keys('A', tc('select', 'menu')) + keys('B Start', say('resume'))
        : keys('↑ ↓', say('choose')) + keys('← →', say('bike')) + keys('Enter', tc('select', 'menu')) + keys('Esc', say('resume')))
      : `${keyHint ? `<span>${keyHint} ${say('switch bike')}</span>` : ''}${keys('Esc', say('pause any time'))}${keys('F1', say('controls'))}`;
    this._select(sel, false);
  }

  /** Pause menu: bike quick switch (← → choose, Enter rides it). */
  _bikeRow(list) {
    const cur = this.o.bikeId?.() || null;
    let i = Math.max(0, BIKES.findIndex((b) => b.id === cur));
    const b = el('button', 'mi small set', list);
    b.type = 'button';
    el('div', 'ic', b, '🏍');
    const tx = el('div', 'tx', b);
    el('div', 'nm', tx, say('Bike'));
    const v = el('div', 'val', b, '');
    const paint = () => { v.textContent = `◀ ${BIKES[i].name} ▶`; };
    paint();
    const idx = this._items.length;
    const step = (d) => { i = (i + d + BIKES.length) % BIKES.length; this.sfx?.play('move'); paint(); };
    const go = () => { if (BIKES[i].id !== cur) this.o.onBike?.(BIKES[i].id); else this.o.onResume(); };
    b.addEventListener('mousemove', (e) => { if ((e.movementX || e.movementY) && this._sel !== idx) this._select(idx, false); }); // real pointer motion only: a menu opening under a resting cursor keeps its keyboard selection
    if (this.o.device?.() === 'touch') {
      v.textContent = BIKES[i].name;
      b.addEventListener('click', () => document.getElementById('bike-btn')?.click());
    } else b.addEventListener('click', go);
    this._items.push({ el: b, onClick: go, step });
  }

  /** Pause menu: exhaust A ⇄ B (the configurator pair, SoundHub) without leaving the ride. */
  _exhaustRow(list) {
    const b = el('button', 'mi small set', list);
    b.type = 'button';
    el('div', 'ic', b, '♫');
    const tx = el('div', 'tx', b);
    el('div', 'nm', tx, say('Exhaust A ⇄ B'));
    const v = el('div', 'val', b, '');
    const paint = () => { v.textContent = this.o.exhaustLabel?.() || '—'; };
    paint();
    const idx = this._items.length;
    const go = () => { this.o.exhaust(); paint(); };
    b.addEventListener('mousemove', (e) => { if ((e.movementX || e.movementY) && this._sel !== idx) this._select(idx, false); }); // real pointer motion only: a menu opening under a resting cursor keeps its keyboard selection
    b.addEventListener('click', go);
    this._items.push({ el: b, onClick: go, step: () => go() });
  }

  showSettings(back) {
    const c = this._show(this.kind === 'entry' ? 'entry' : 'settings');
    this._back = back;
    this._view = () => this.showSettings(back);
    el('div', 'kick', c, say('Settings'));
    el('h2', null, c, say('Ride settings'));
    el('div', 'sub', c, this.o.device?.() === 'touch' ? say('Tap an option to save it') : say('← → to change · saved for next time'));
    const list = el('div', 'list', c);
    const s = this.o.settings;
    const camOpts = (this.o.cameraModes || ['chase', 'helmet', 'trackside', 'orbit']).map((m) => [m, tc((this.o.cameraLabels?.[m] || m).replace(/ cam$/i, ''), 'setting')]);
    const onOff = [[true, say('On')], [false, tc('Off', 'setting')]];
    const rows = [
      ['assist', say('Riding assists'), [['arcade', say('Easy')], ['sport', say('Normal')], ['sim', say('Sim')]]],
      ['gearbox', say('Gearbox'), [['auto', say('Automatic')], ['assisted', say('Assisted')], ['manual', say('Manual')]]],
      ['autoClutch', say('Auto-clutch'), onOff],
      ['camera', say('Camera'), camOpts],
      ['hud', say('HUD'), [['game', say('Game')], ['sim', say('Dashboard')], ['min', say('Minimal')], ['off', tc('Off', 'none')]]],
      ...(this.o.graphics ? [['graphics', say('Picture'), [['cool', say('Cool')], ['balanced', say('Balanced')], ['best', say('Best looking')]]]] : []),
      ['units', say('Units'), [['kmh', 'km/h'], ['mph', 'mph']]],
      ['volume', say('Sound volume'), [[0, tc('Off', 'none')], [0.4, '40%'], [0.7, '70%'], [1, '100%']]],
      ...(s.speaker ? [['speaker', say('Sound output'), [['phone', say('Phone speaker')], ['full', say('Headphones')]]]] : []),
      ['laps', say('Laps (trial, motocross)'), [[1, '1'], [2, '2'], [3, '3'], [5, '5']]],
      ['ghost', say('Ghost of best lap'), onOff],
      ['showControls', say('Control hints'), onOff],
    ];
    for (const [key, label, opts] of rows) {
      const b = el('button', 'mi small set', list);
      b.type = 'button';
      el('div', 'nm', b, label);
      const o = el('div', 'opts', b);
      const paint = () => {
        o.replaceChildren();
        const cur = key === 'graphics' ? this.o.graphics.get() : s[key];
        let ci = opts.findIndex(([v]) => v === cur);
        if (ci < 0 && typeof cur === 'number') ci = opts.reduce((bi, [v], i) => (Math.abs(v - cur) < Math.abs(opts[bi][0] - cur) ? i : bi), 0);
        opts.forEach(([v, t], i) => {
          const x = el('span', `opt${i === ci ? ' on' : ''}`, o, t);
          x.addEventListener('click', (e) => { e.stopPropagation(); set(v); });
        });
        return ci;
      };
      const set = (v) => {
        if (key === 'graphics') { this.o.graphics.set(v); this.sfx?.play('move'); paint(); return; } // the garage keeps this one
        s[key] = v; this.sfx?.play('move'); paint(); this.o.onSettings?.(s, key);
      };
      const step = (d) => { const ci = paint(); const ni = Math.min(opts.length - 1, Math.max(0, (ci < 0 ? 0 : ci) + d)); if (ni !== ci) set(opts[ni][0]); };
      paint();
      const idx = this._items.length;
      b.addEventListener('mousemove', (e) => { if ((e.movementX || e.movementY) && this._sel !== idx) this._select(idx, false); }); // real pointer motion only: a menu opening under a resting cursor keeps its keyboard selection
      b.addEventListener('click', () => step(1 - (paint() === opts.length - 1 ? opts.length : 0)));
      this._items.push({ el: b, onClick: () => step(1), step });
    }
    const row = el('div', 'row2', c);
    this._item(row, { icon: '←', name: say('Back'), onClick: () => this._goBack(), cls: 'small' });
    el('div', 'foot', c).innerHTML = keys('↑ ↓', say('choose')) + keys('← →', say('change')) + keys('Esc', say('back'));
    this._select(0, false);
  }

  /** Checklist of this bike's goals (read only; nothing is locked). */
  showGoals(back) {
    const c = this._show(this.kind === 'entry' ? 'entry' : 'settings');
    this._back = back;
    this._view = () => this.showGoals(back);
    const book = this.o.goals?.();
    el('div', 'kick', c, say('Goals · {n} of {total}', { n: book?.count ?? 0, total: book?.total ?? 0 }));
    el('h2', null, c, this.o.bikeName || say('Goals'));
    const list = el('div', 'goals', c);
    for (const g of book?.list?.() || []) {
      const r = el('div', `goal${g.done ? ' done' : ''}`, list);
      el('i', null, r, g.done ? '✓' : '');
      const tx = el('div', null, r);
      el('b', null, tx, say(g.name));
      el('span', null, tx, say(g.desc, g.vars && { n: g.vars.n.toLocaleString(lang) }));
    }
    const row = el('div', 'row2 stick', c);
    this._item(row, { icon: '←', name: say('Back'), onClick: () => this._goBack(), cls: 'small' });
    this._select(0, false);
  }

  _goBack() { const b = this._back; this._back = null; this.sfx?.play('back'); if (b) b(); else this.o.onResume(); }

  /**
   * @param {object} r  Game.result
   * @param {{onRetry:()=>void, onMenu:()=>void, onFree:()=>void, units?:string}} cb
   */
  showResults(r, cb, { again = false } = {}) {
    this._back = null;
    this._view = () => this.showResults(r, cb, { again: true });
    const c = this._show('results');
    const m = GAME_MODES[r.mode];
    el('div', 'kick', c, say('{mode} · finished', { mode: say(m.name) }));
    el('h2', null, c, this.o.bikeName || '');
    const medal = el('div', `res-medal ${r.medal || 'none'}`, c, r.medal ? tc(MEDAL_NAMES[r.medal], 'medal')[0] : say('NO MEDAL'));
    void medal;
    const fmt = (v) => (r.kind === 'score' ? count(v) : fmtTime(v));
    el('div', 'res-main', c, r.value == null ? '—' : r.kind === 'score' ? tn(Math.round(r.value), 'pt', count(r.value)) : fmtTime(r.value));
    if (r.newBest) el('div', 'res-nb', c, isLapMode(r.mode) ? say('NEW BEST LAP') : r.kind === 'score' ? say('NEW HIGH SCORE') : say('NEW RECORD'));
    const tab = el('table', 'res-tab', c);
    const tr = (a, b, cls = '', hit = false) => { const t = el('tr', hit ? 'hit' : '', tab); el('td', null, t, a); el('td', cls, t, b); };
    if (isLapMode(r.mode)) r.laps.forEach((l) => tr(say('Lap {n}', { n: l.lap }), fmtTime(l.time), '', l.time === r.value));
    tr(r.kind === 'score' ? say('High score') : say('Best'), r.best == null ? '—' : fmt(r.best));
    if (r.targets) {
      tr(tc('Gold', 'medal'), fmt(r.targets.gold), 'g', r.medal === 'gold');
      tr(tc('Silver', 'medal'), fmt(r.targets.silver), 's', r.medal === 'silver');
      tr(tc('Bronze', 'medal'), fmt(r.targets.bronze), 'b', r.medal === 'bronze');
    }
    tr(say('Crashes · respawns'), `${r.crashes} · ${r.respawns}`);
    if (r.mode === 'stunt') tr(say('Tricks'), String(r.tricks));
    const row = el('div', 'row2 stick', c);
    this._item(row, { icon: '↻', name: say('Retry'), onClick: cb.onRetry, cls: 'small' });
    this._item(row, { icon: '☰', name: say('Modes'), onClick: cb.onMenu, cls: 'small' });
    this._item(row, { icon: '⛰', name: say('Free Ride'), onClick: cb.onFree, cls: 'small' });
    el('div', 'foot', c).innerHTML = keys('Enter', say('retry')) + keys('Esc', say('modes'));
    this._select(0, false);
    this._resultsCb = cb;
    if (!again) this.sfx?.play(r.medal || r.newBest ? 'finish' : 'lap');
  }

  _key(e) {
    if (!this.open) return;
    const code = e.code;
    if (isTextTarget(e.target)) return;
    if (this.kind === 'entry') {
      // Tab gives the board the keyboard (first press only shows the focus); pad 'ui' events are always navigation
      if (code === 'Tab') {
        if (!this._kbNav) { this._kbNav = true; this.sfx?.play('move'); } else this._select(this._sel + (e.shiftKey ? -1 : 1));
        e.preventDefault(); e.stopImmediatePropagation();
        return;
      }
      const nav = !!e.pad || this._kbNav;
      // just start riding → Free Ride (the key still reaches the ride input): WASD / arrows / Space / E / Q / Shift,
      // except the arrows / Space once the board has the keyboard (Tab) or come from the pad D-pad
      if (RIDE_KEYS.has(code) && !(nav && NAV_KEYS.has(code))) { this.o.onStart('free', { fromKey: true }); return; }
    }
    let handled = true;
    switch (code) {
      case 'ArrowUp': this._select(this._sel - 1); break;
      case 'ArrowDown': this._select(this._sel + 1); break;
      case 'Tab': this._select(this._sel + (e.shiftKey ? -1 : 1)); break;
      case 'ArrowLeft': this._items[this._sel]?.step?.(-1); break;
      case 'ArrowRight': this._items[this._sel]?.step?.(1); break;
      case 'Enter': case 'NumpadEnter': case 'Space': if (!e.repeat) { this.sfx?.play('select'); this._items[this._sel]?.onClick(); } break;
      case 'Escape':
        if (this._back) this._goBack();
        else if (this.kind === 'pause') { this.sfx?.play('back'); this.o.onResume(); }
        else if (this.kind === 'results') { this.sfx?.play('back'); this._resultsCb?.onMenu(); }
        else if (this.kind === 'entry') { this.o.onStart('free', { fromKey: true }); }
        break;
      case 'KeyP': // P paused → P resumes (same key both ways, like Esc / pad Start)
        if ((this.kind === 'pause' || this.kind === 'settings') && !e.repeat) { this.sfx?.play('back'); this.o.onResume(); }
        else handled = this.kind !== 'entry';
        break;
      default: handled = false;
    }
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (this.kind !== 'entry' && bikeIndexForEvent(e, BIKES.length) < 0 && !/^Key[GMB]$/.test(code)) {
      // Keep riding inputs paused while passing through the same bike
      // shortcuts and garage keys handled by the app shell.
      e.stopImmediatePropagation();
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onKey, { capture: true });
    this.el.remove();
  }
}
