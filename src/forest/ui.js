// What the forest ride writes on the screen: almost nothing while riding (the dash on the bike shows speed and gear),
// one short line when something happens, the clock during a timed run, and the menu on Esc.
import { dec } from '../ui/i18n.js';
import { isTextTarget } from '../sim/input.js';

const CSS = `
#app.fr-quiet #topbar{opacity:0;transform:translateY(-70%);pointer-events:none}#app.fr-quiet .fr-canvas{cursor:none}
#topbar{transition:opacity .3s,transform .3s}
.fr-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;background:#1a2122;touch-action:none}
.fr{position:absolute;inset:0;pointer-events:none!important;font-family:var(--font,system-ui,sans-serif);color:#eef2f1;user-select:none;-webkit-user-select:none}
.fr-dark{position:absolute;inset:0;background:#0b0f0f;opacity:0;transition:opacity .28s}
.fr-dark.on{opacity:1}
.fr-top{position:absolute;top:calc(16px + env(safe-area-inset-top,0px));left:0;right:0;display:grid;justify-items:center;gap:6px;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.75),0 0 18px rgba(0,0,0,.35)}
.fr-clock{font-size:30px;line-height:36px;font-weight:650;font-variant-numeric:tabular-nums}
.fr-split{font-size:17px;line-height:22px;font-weight:600;font-variant-numeric:tabular-nums}
.fr-split.good{color:#8fe3ad}.fr-split.bad{color:#ffb59a}
.fr-count{font-size:84px;line-height:92px;font-weight:700;margin-top:12vh}
.fr-speed{position:absolute;right:calc(26px + env(safe-area-inset-right,0px));bottom:calc(20px + env(safe-area-inset-bottom,0px));display:none;align-items:baseline;gap:7px;font-variant-numeric:tabular-nums;text-shadow:0 1px 3px rgba(0,0,0,.8),0 0 16px rgba(0,0,0,.45)}
.fr-speed.on{display:flex}.fr-speed b{font-size:34px;line-height:38px;font-weight:650;min-width:1.2em;text-align:right}.fr-speed small{font-size:14px;font-weight:550;color:#d5dddb}.fr-speed i{font:650 20px/26px var(--font,system-ui);margin-left:8px;padding:0 9px;border-radius:7px;background:rgba(10,14,14,.55)}
@media (pointer:coarse){.fr-speed{right:auto;left:50%;translate:-50% 0;bottom:auto;top:calc(14px + env(safe-area-inset-top,0px))}.fr-top{top:calc(60px + env(safe-area-inset-top,0px))}}
.fr-line{position:absolute;left:50%;top:27%;translate:-50% 0;width:max-content;box-sizing:border-box;max-width:min(88vw,620px);padding:9px 18px;border-radius:10px;background:rgba(10,14,14,.62);font-size:17px;line-height:24px;font-weight:550;text-align:center;opacity:0;transition:opacity .25s}
.fr-line.on{opacity:1}
.fr-line kbd{display:inline-block;min-width:22px;margin:0 3px;padding:0 6px;border-radius:5px;background:rgba(255,255,255,.14);font:600 14px/22px var(--font,system-ui)}
.fr-menu{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(6,9,9,.52);pointer-events:auto}
.fr-menu.on{display:flex}
.fr-card{box-sizing:border-box;width:min(460px,calc(100vw - 24px));max-height:calc(100% - 24px);overflow:auto;overscroll-behavior:contain;padding:20px;border-radius:14px;background:rgba(17,20,21,.95);box-shadow:0 18px 60px rgba(0,0,0,.5)}
.fr-card h2{margin:0 0 2px;font-size:25px;line-height:31px;font-weight:700}
.fr-card p{margin:0 0 14px;color:#b4bfbe;font-size:15px;line-height:21px}
.fr-list{display:grid;gap:4px}
.fr-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;box-sizing:border-box;padding:5px 12px;border:0;border-radius:9px;background:none;color:inherit;font:550 16px/22px var(--font,system-ui);text-align:left;width:100%}
button.fr-row{cursor:pointer}
.fr-row.sel{background:rgba(255,255,255,.09)}
.fr-row.main{background:var(--accent,#ffb12b);color:#1c1303;font-weight:700;justify-content:center}
.fr-row.main.sel{box-shadow:0 0 0 2px #fff}
.fr-row small{color:#a9b5b4;font-size:14px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
.fr-row.set>span small{display:block;white-space:normal;line-height:18px}
.fr-row kbd{display:inline-block;min-width:18px;margin:0 2px;padding:0 5px;border-radius:5px;background:rgba(255,255,255,.14);font:600 12px/18px var(--font,system-ui);text-align:center;color:#e6ecea}
.fr-opts{display:flex;gap:2px;flex-wrap:wrap;justify-content:flex-end}
.fr-opts button{min-height:34px;padding:0 11px;border:0;border-radius:8px;background:none;color:#b9c4c3;font:550 14.5px/20px var(--font,system-ui);cursor:pointer}
.fr-opts button.on{background:rgba(255,177,43,.18);color:#ffc55c}
.fr-sep{height:1px;margin:8px 12px;background:rgba(255,255,255,.09)}
.fr-times{width:100%;border-collapse:collapse;margin:2px 0 14px;font-size:16px;line-height:30px;font-variant-numeric:tabular-nums}
.fr-times td{padding:0 12px}.fr-times td+td{text-align:right}
.fr-big{font-size:44px;line-height:52px;font-weight:700;font-variant-numeric:tabular-nums;padding:0 12px}
@media (pointer:coarse){.fr-opts button{min-height:40px}}
@media (max-width:520px){.fr-line{top:34%}.fr-count{margin-top:8vh}.fr-row.set{flex-wrap:wrap;gap:0 12px}.fr-opts{justify-content:flex-start;margin-left:-11px}}
@media (max-height:480px){.fr-card{padding:12px 14px}.fr-card h2{font-size:20px;line-height:25px}.fr-top{top:6px}.fr-count{margin-top:4vh;font-size:60px;line-height:64px}}
@media (max-height:480px) and (pointer:coarse){.fr:has(.fr-speed.on) .fr-top{top:54px}.fr:has(.fr-speed.on) .fr-count{margin-top:0}.fr:has(.fr-speed.on) .fr-line{top:40%}}
`;
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; parent?.appendChild(e); return e; };

/** 83.46 → "1:23.46", in Slovenian "1:23,46" */
export function clock(s) { const v = Math.max(0, s), m = Math.floor(v / 60), r = Math.floor((v - m * 60) * 100) / 100; return `${m}:${r < 10 ? '0' : ''}${dec(r, 2)}`; }
const keyed = (text) => text.split(/(\[[^\]]+\])/).filter(Boolean).map((p) => (p[0] === '[' ? el('kbd', '', null, p.slice(1, -1)) : document.createTextNode(p)));
export const gap = (d) => `${d < 0 ? '−' : '+'}${dec(Math.abs(d), 2)}`;

export class ForestUI {
  /** @param {HTMLElement} root @param {{menu:()=>any, isOpen?:()=>boolean, onPause:()=>void, onResume:()=>void}} o menu(): what the open card shows (see _draw) */
  constructor(root, o) {
    if (!document.getElementById('fr-css')) { const s = el('style', '', document.head, CSS); s.id = 'fr-css'; }
    this.o = o; this.el = el('div', 'fr', root); this.dark = el('div', 'fr-dark', this.el); const top = el('div', 'fr-top', this.el); this.time = el('div', 'fr-clock', top); this.split = el('div', 'fr-split', top); this.count = el('div', 'fr-count', top);
    this.line = el('div', 'fr-line', this.el); this.line.setAttribute('role', 'status'); this.menu = el('div', 'fr-menu', this.el); this.menu.setAttribute('role', 'dialog'); this.items = []; this.sel = 0; this.open = false; this.lineT = 0; this.splitT = 0; this.shown = {};
    this.speed = el('div', 'fr-speed', this.el); this.speed.setAttribute('aria-hidden', 'true'); this.kmh = el('b', '', this.speed); el('small', '', this.speed, 'km/h'); this.gear = el('i', '', this.speed);
    // before RideInput, so a menu keeps its keys to itself
    this._key = (e) => this._onKey(e); window.addEventListener('keydown', this._key, { capture: true });
  }
  _set(node, text) { if (this.shown[node.className] !== text) { this.shown[node.className] = text; node.textContent = text; } }
  /** Speed and gear in figures, for a motorcycle that has only a small round clock. null: put away. */
  setSpeed(kmh, gear) { const on = kmh != null, k = on ? `${kmh}|${gear}` : ''; if (this._speed === k) return; this._speed = k; this.speed.classList.toggle('on', on); if (on) { this.kmh.textContent = kmh; this.gear.textContent = gear || 'N'; } }
  get talking() { return this.lineT > 0; }
  setClock(text) { this._set(this.time, text); }
  setCount(text) { this._set(this.count, text); }
  setSplit(text, good) { this.split.textContent = text; this.split.className = `fr-split ${good == null ? '' : good ? 'good' : 'bad'}`; this.splitT = 4; }
  /** One line in the middle: words, with key caps for whatever stands in [brackets]. */
  say(text, seconds = 2.2) {
    this.line.replaceChildren(...keyed(text)); this.line.classList.add('on'); this.lineT = seconds;
  }
  hush() { this.lineT = 0; this.line.classList.remove('on'); }
  fade(on) { this.dark.classList.toggle('on', on); }
  update(dt) {
    if (this.lineT > 0 && (this.lineT -= dt) <= 0) this.line.classList.remove('on');
    if (this.splitT > 0 && (this.splitT -= dt) <= 0) this.split.textContent = '';
  }

  show() { this.open = true; this.menu.classList.add('on'); this.sel = 0; this.hush(); this._draw(); }
  hide() { this.open = false; this.menu.classList.remove('on'); this.menu.replaceChildren(); this.items = []; }
  relabel() { this.shown = {}; if (this.open) this._draw(); }
  /** menu() → { title, text?, big?, times?: [[a, b]…], rows: [{ name, note?, main?, run } | { name, options: [[id, name]…], value, set } | null] } */
  _draw() {
    const m = this.o.menu(), keep = this.sel; this.items = []; const c = el('div', 'fr-card'); el('h2', '', c, m.title); if (m.text) el('p', '', c, m.text); if (m.big) el('div', 'fr-big', c, m.big);
    if (m.times) { const tab = el('table', 'fr-times', c); for (const row of m.times) { const tr = el('tr', '', tab); for (const x of row) el('td', '', tr, x); } }
    const list = el('div', 'fr-list', c);
    for (const r of m.rows) {
      if (!r) { el('div', 'fr-sep', list); continue; } const i = this.items.length;
      if (r.options) {
        const b = el('div', 'fr-row set', list); const label = el('span', '', b, r.name); if (r.note) el('small', '', label).replaceChildren(...keyed(r.note)); const box = el('div', 'fr-opts', b), at = r.options.findIndex(([id]) => id === r.value); box.setAttribute('role', 'group'); box.setAttribute('aria-label', r.name);
        const pick = (n) => { this.sel = i; r.set(r.options[(n + r.options.length) % r.options.length][0]); if (this.open) this._draw(); };
        r.options.forEach(([id, name], n) => { const q = el('button', n === at ? 'on' : '', box, name); q.type = 'button'; q.dataset.set = id; q.setAttribute('aria-pressed', String(n === at)); q.addEventListener('click', () => pick(n)); });
        this.items.push({ el: b, run: () => pick(at + 1), step: (d) => pick(at + d) });
      } else {
        const b = el('button', `fr-row${r.main ? ' main' : ''}`, list); b.type = 'button'; if (r.id) b.dataset.go = r.id; el('span', '', b, r.name); if (r.note) el('small', '', b, r.note); b.addEventListener('click', () => r.run()); this.items.push({ el: b, run: r.run });
      }
      this.items[i].el.addEventListener('mousemove', (e) => { if ((e.movementX || e.movementY) && this.sel !== i) this._select(i); });
    }
    this.menu.replaceChildren(c); this._select(Math.min(keep, this.items.length - 1));
  }
  _select(i) { const n = this.items.length; if (!n) return; this.sel = (i + n) % n; this.items.forEach((x, k) => x.el.classList.toggle('sel', k === this.sel)); this.items[this.sel].el.scrollIntoView({ block: 'nearest' }); }
  /** up, down, left, right, confirm, back: from the keyboard or a gamepad */
  act(a) {
    const it = this.items[this.sel]; if (!this.open) return; if (a === 'up' || a === 'down') this._select(this.sel + (a === 'up' ? -1 : 1)); else if (a === 'left' || a === 'right') it?.step?.(a === 'left' ? -1 : 1); else if (a === 'confirm') it?.run(); else if (a === 'back') this.o.onResume();
  }
  _onKey(e) {
    if (isTextTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal.on')) return;
    if (!this.open) { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.o.onPause(); } return; }
    const a = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Escape: 'back', KeyP: 'back' }[e.code];
    if (!a) return; // M still mutes, G still goes home
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || a === 'up' || a === 'down') this.act(a);
  }
  dispose() { window.removeEventListener('keydown', this._key, { capture: true }); this.el.remove(); }
}
