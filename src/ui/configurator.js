// Configurator panel — tabs Paint · Parts · Wheels · Exhaust · Intake · Builds · Parts list, plus a live summary
// (weight, power, sound), undo / redo, a random build, saved builds (localStorage), share link (?cfg=…) and an exhaust
// A/B sound compare.
// Pure DOM; all state lives in the controller from src/config/index.js (createConfigurator).
import './configurator.css';
import { listBuilds, saveBuild, deleteBuild, decodeConfig, isStock } from '../config/state.js';
import { buildPartsList, schemeParts, partsListText } from '../config/parts-list.js';
import { CATALOG_BIKES, loadCatalog } from '../data/catalog/index.js';
import { GRAPHICS, PALETTE, SEAT_PALETTE, ZONES, cleanHex, cleanNumber, cleanPlate, finishesFor, graphicOf, zonesOf } from '../config/custom.js';
import { loadShop, shop } from '../config/shop.js';
import { effectOf } from '../config/stats.js';
import { t, lang, addPack, applyStatic, onLang, power } from './i18n.js';

/** The Slovenian text of the shop is a chunk of its own; the panel opens when it is here. */
export const textReady = addPack(() => import('./lang-sl-shop.js'));

const TABS = [
  { id: 'paint', label: 'Paint' },
  { id: 'acc', label: 'Parts' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'exhaust', label: 'Exhaust' },
  { id: 'intake', label: 'Intake' },
  { id: 'builds', label: 'Builds' },
  { id: 'parts', label: 'Parts list' },
];
/** order of the part groups in the panel (the share code keeps its own order) */
const GROUP_ORDER = ['bars', 'grips', 'levers', 'mirrors', 'handguards', 'screen', 'cowl', 'lights', 'signals', 'tank', 'seat', 'fender', 'plate', 'rack', 'luggage', 'guards', 'skid', 'carb', 'stickers'];
const num = (n, d = 0) => (lang === 'sl' ? n.toFixed(d).replace('.', ',') : n.toFixed(d));
const kgText = (kg) => (kg == null ? '' : `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${num(Math.abs(kg), 1)} kg`);
const ICON = { undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', dice: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01' };
const icon = (k) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
const KIND_LABEL = { stock: 'Stock', 'stock-variant': 'Stock variants', 'slip-on': 'Slip-ons', 'full-system': 'Full systems', header: 'Headers', decat: 'Pipe variants', virtual: 'Virtual references' };
const KIND_ORDER = Object.keys(KIND_LABEL);
const tread = (t, stock) => { const l = TREAD_LABEL[t.knobPattern || stock.knobPattern || 'mx'] || t.knobPattern; return l ? ` · ${T('tread')}: ${T(l)}` : ''; };
const TREAD_LABEL = { street: 'road / supermoto tread', mx: 'MX knobs (intermediate)', 'mx-soft': 'MX knobs, tall + open (soft terrain)', dualsport: '50/50 dual-sport blocks', trail: '80/20 trail blocks' };
const MAT_LABEL = {
  titanium: 'titanium (heat-blued)', carbon: 'carbon fibre', 'alu-black': 'black anodised alu', 'alu-gold': 'gold anodised alu', 'alu-brushed': 'brushed alu',
  'alu-silver': 'silver alu', chrome: 'chrome', 'stainless-polished': 'polished stainless', 'stainless-brushed': 'brushed stainless', 'steel-black': 'black steel',
};
const SHAPE_LABEL = { round: 'round', oval: 'oval', hex: 'hex' };
const CAP_LABEL = { cone: 'cone cap', carbon: 'carbon cap', cnc: 'CNC cap', cast: 'cast cap', 'disc-stack': 'disc stack' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** translated and safe to put into HTML */
const T = (text, vars) => esc(t(text, vars));
const tyreName = (x) => (x.generic ? T(`${x.brand} ${x.model}`) : `${T(x.brand)} ${T(x.model)}`);
/** "research/….json what it shows": the file stays, the remark is translated */
const sourceText = (s) => { const m = String(s).match(/^(\S+\.json),? *(.*)$/); return m ? `${m[1]}${m[2] ? ` · ${t(m[2])}` : ''}` : t(s); };
/** Catalogue text (OEM part and colour names, makers' product names) and source references stay as printed. */
const cited = (s) => `<span lang="en">${esc(s)}</span>`;
const SLOT_LABEL = { paint_body: 'Bodywork', paint_frame: 'Frame', paint_swingarm: 'Swingarm', seat: 'Seat', hub: 'Hubs', rim: 'Rims', exhaust_finish: 'Exhaust', plastic_trim: 'Black plastic' };

// Notes from the fitters carry names and measurements: the sentence is translated around them.
const NOTES = [
  [/^(.+): tight fit — ([\d.]+) mm to (\S+)( at full rear travel)?$/, (m) => t(m[4] ? '{name}: tight fit, {mm} mm to {part} at full rear travel' : '{name}: tight fit, {mm} mm to {part}', { name: t(m[1]), mm: num(+m[2], 1), part: partName(m[3]) })],
  [/^(.+): no interference-free position found .*$/, (m) => t('{name}: no position clears every part, the closest fit is shown', { name: t(m[1]) })],
  [/^(.+): no position clears the right side cover's lower edge .*$/, (m) => t('{name}: no position clears the right side cover, the closest fit is shown', { name: t(m[1]) })],
  [/^(.+): long can — outlet (\d+) mm behind the usual position$/, (m) => t('{name}: long can, the outlet sits {mm} mm further back', { name: t(m[1]), mm: m[2] })],
  [/^(.+?)(?:: | uses the | retains the )(?:sound-only|physical fitment not modelled|stock)[ ;].*$/, (m) => t('{name}: this option changes the sound, the 3D bike keeps its stock exhaust.', { name: t(m[1]) })],
  [/^(apply failed|tyre generator failed): (.+)$/, (m) => `${t('This change could not be fitted')}: ${m[2]}`],
  [/^sound: (.+)$/, (m) => `${t('The engine sound could not follow this build')}: ${m[1]}`],
];
let partName = (id) => id;
export function noteText(note) { for (const [re, say] of NOTES) { const m = note.match(re); if (m) return say(m); } return t(note); }
const hexCss = (h) => (h == null ? null : typeof h === 'number' ? `#${h.toString(16).padStart(6, '0')}` : String(h).startsWith('#') ? h : `#${h}`);
const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s)·,;]+)/g, (url) => `<a href="${url}" target="_blank" rel="noopener">${T('link')}</a>`);
const h = (html) => { const box = document.createElement('template'); box.innerHTML = html.trim(); return box.content.firstElementChild; };

/**
 * Knows when a press on `el` is over, so that a redraw never takes a button away before its click. A mouse sends
 * pointerdown, blur, pointerup, click; a finger sends pointerdown, pointerup, blur, click. The click ends both. A press
 * without one (a drag, a scroll) ends shortly after the pointer has gone.
 */
export function pressTracker(el, win = window) {
  let on = false, timer = 0; const waiting = new Set();
  const end = () => { on = false; const list = [...waiting]; waiting.clear(); for (const f of list) f(); };
  const endIn = (ms) => { if (!on) return; clearTimeout(timer); timer = setTimeout(end, ms); };
  el.addEventListener('pointerdown', () => { clearTimeout(timer); on = true; }, true);
  win.addEventListener('pointerup', () => endIn(400), true);
  win.addEventListener('pointercancel', () => endIn(0), true);
  win.addEventListener('click', () => endIn(0), true); // after every handler of this click
  return { get on() { return on; }, after: (f) => { if (on) waiting.add(f); else f(); } };
}

export class ConfiguratorPanel {
  constructor(ctl, { mount = document.body, button, app, dock = 'right' } = {}) {
    this.ctl = ctl; this.app = app; this.tab = 'paint'; this.exFilter = 'all'; this.zone = 't'; this.slot = 'c';
    this.el = h(`<aside class="cfg panel${dock === 'left' ? ' dock-left' : ''}" aria-label="${T('Custom shop')}">
      <button class="cfg-grab" data-act="grab" data-tl="Make the panel lower or taller"></button>
      <div class="cfg-head"><div class="ttl"><b data-t="Custom shop"></b><span class="bike">—</span></div><span class="state"></span>
        <button class="cfg-ic" data-act="undo" data-tl="Undo|Ctrl+Z">${icon('undo')}</button><button class="cfg-ic" data-act="redo" data-tl="Redo|Ctrl+Shift+Z">${icon('redo')}</button>
        <button class="cfg-x" data-tl="Close|C">×</button></div>
      <button class="cfg-stats" data-act="stats" aria-expanded="false"></button>
      <div class="cfg-statx" hidden></div>
      <nav class="cfg-tabs">${TABS.map((x) => `<button class="cfg-tab" data-tab="${x.id}"><span data-t="${x.label}"></span><i class="m" hidden></i></button>`).join('')}</nav>
      <div class="cfg-body"></div>
      <div class="cfg-share"><input class="cfg-in" readonly /><button class="btn tiny" data-act="copy-url" data-t="Copy"></button></div>
      <div class="cfg-foot">
        <button class="btn tiny" data-act="reset" data-t="Stock"></button>
        <button class="btn tiny" data-act="random">${icon('dice')}<span data-t="Random"></span></button>
        <span class="sp"></span>
        <button class="btn tiny" data-act="builds" data-t="Save"></button>
        <button class="btn tiny primary" data-act="share" data-t="Share"></button>
      </div>
      <div class="cfg-toast"></div>
    </aside>`);
    applyStatic(this.el);
    mount.appendChild(this.el);
    partName = (id) => this.app?.model?.partById?.get(id)?.name || id;
    this.body = this.el.querySelector('.cfg-body');
    this.el.querySelector('.cfg-x').onclick = () => this.close();
    this.el.querySelector('.cfg-tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) this.show(b.dataset.tab); };
    for (const q of ['.cfg-head', '.cfg-grab', '.cfg-stats']) this.el.querySelector(q).addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) this.onFoot(b.dataset.act); });
    this.el.querySelector('.cfg-foot').onclick = (e) => this.onFoot(e.target.closest('[data-act]')?.dataset.act);
    this.el.querySelector('[data-act="copy-url"]').onclick = () => this.copy(this.el.querySelector('.cfg-share input').value, t('Link copied'));
    this.body.addEventListener('click', (e) => this.onBody(e));
    this.body.addEventListener('input', (e) => this.onInput(e));
    this.press = pressTracker(this.body); const draw = () => this.render(); this.redraw = () => this.press.after(draw);
    this.body.addEventListener('submit', (e) => { e.preventDefault(); this.onSubmit(e.target); });

    // launcher
    if (button !== false) {
      const host = typeof button === 'string' ? document.querySelector(button) : button instanceof HTMLElement ? button : null;
      this.launch = h(`<button class="cfg-launch${host ? ' inline' : ''}" data-tl="Custom shop|C"><i class="dot"></i><span data-t="Configure"></span></button>`);
      applyStatic(this.launch);
      this.launch.onclick = () => this.toggle();
      (host || mount).appendChild(this.launch);
    }
    this.onKey = (e) => {
      if (e.target.closest?.('input,textarea,select')) return;
      if (this.app?.state?.mode === 'ride') return; // ride owns the keyboard (C = camera there)
      if (this.isOpen && (e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key)) { this.onFoot(e.shiftKey || /y/i.test(e.key) ? 'redo' : 'undo'); e.preventDefault(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'c' || e.key === 'C') { this.toggle(); e.preventDefault(); } // Escape belongs to the app: it knows what lies on top
    };
    window.addEventListener('keydown', this.onKey);
    this.offs = [ctl.on('change', () => { this.hideShare(); this.redraw(); }), ctl.on('sound', () => { if (this.tab === 'exhaust' || this.tab === 'intake') this.redraw(); }),
      ctl.on('applied', () => { if (this.tab === 'acc' || this.tab === 'exhaust') this.renderNotes(); this.renderStats(); }),
      onLang(() => this.relabel())];
    this.render();
    // engine Start/Stop label follows the engine while the panel is open
    this._engT = setInterval(() => {
      if (!this.isOpen) return;
      const b = this.body.querySelector('[data-act="eng-toggle"]'), e = this.app?.engine;
      if (b && e) { const on = !!e.running; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.textContent = t(on ? 'Stop engine' : 'Start engine'); } }
    }, 300);
  }

  get isOpen() { return this.el.classList.contains('open'); }
  open(tab) { if (tab && TABS.some((t) => t.id === tab)) this.tab = tab; this.el.classList.add('open'); document.body.classList.add('cfg-open'); this.body.scrollTop = 0; this.render(); this.revealSelected(); this.onToggle?.(true); }
  /** The link in the box belongs to one state of the build. */
  hideShare() { this.el.querySelector('.cfg-share').classList.remove('on'); }
  close() { this.hideShare(); this.el.classList.remove('open'); document.body.classList.remove('cfg-open'); this.onToggle?.(false); }
  toggle() { this.isOpen ? this.close() : this.open(); }
  show(tab) { this.tab = tab; this.body.scrollTop = 0; this.render(); this.revealSelected(); }
  revealSelected() {
    const on = this.body.querySelector('.cfg-card.on');
    if (!on) return;
    const y = on.getBoundingClientRect().top - this.body.getBoundingClientRect().top + this.body.scrollTop;
    if (y > this.body.clientHeight * 0.6) this.body.scrollTop = y - 140;
  }
  /** Another language: setLang has already redone the frame of the panel, this redraws the rest and keeps what was typed. */
  relabel() {
    this.el.setAttribute('aria-label', t('Custom shop'));
    const typed = [...this.body.querySelectorAll('input[name]')].map((e) => [e.closest('form')?.dataset.form, e.value, e.value !== e.defaultValue]);
    this.live = null;
    this.render();
    for (const [form, value, own] of typed) { const e = own && this.body.querySelector(`[data-form="${form}"] input`); if (e) e.value = value; }
  }
  dispose() { clearInterval(this._engT); window.removeEventListener('keydown', this.onKey); this.offs.forEach((f) => f()); this.el.remove(); this.launch?.remove(); }

  toast(msg) {
    const el = this.el.querySelector('.cfg-toast');
    el.textContent = msg; el.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('on'), 1800);
  }
  async copy(text, msg) {
    try { await navigator.clipboard.writeText(text); this.toast(msg); }
    catch { this.toast(t('Copy failed — select the text and copy manually')); }
  }

  // ── render ────────────────────────────────────────────────────────────────
  render() {
    const c = this.ctl.config, o = this.ctl.options;
    if (this.renderedBike !== c?.bike) {
      this.renderedBike = c?.bike;
      this.exFilter = 'all';
      this.lastList = null;
      clearTimeout(this._kt); clearTimeout(this._tx); this._text = null; // typed for the bike before
      this.el.querySelector('.cfg-share').classList.remove('on');
      this.body.scrollTop = 0;
    }
    const specs = this.app?.specs;
    this.el.querySelector('.bike').textContent = specs ? `${specs.name || c?.bike || ''}` : c?.bike || t('No configurable bike');
    for (const b of this.el.querySelectorAll('.cfg-tab')) b.classList.toggle('on', b.dataset.tab === this.tab);
    for (const b of this.el.querySelectorAll('.cfg-foot button, .cfg-tab, .cfg-stats')) b.disabled = !c || !o;
    this.el.querySelector('[data-act="undo"]').disabled = !c || !this.ctl.canUndo?.(); this.el.querySelector('[data-act="redo"]').disabled = !c || !this.ctl.canRedo?.();
    if (!c || !o) {
      this.el.querySelector('.state').textContent = '';
      this.launch?.classList.remove('mod'); this.renderStats();
      for (const mark of this.el.querySelectorAll('.cfg-tab .m')) mark.hidden = true;
      this.body.innerHTML = `<p class="cfg-note">${T('This bike has no configurator data.')}</p>`; return; }
    const stock = isStock(c);
    const photo = o.paint[c.paint]?.photo;
    this.el.querySelector('.state').innerHTML = stock
      ? photo ? `<span class="cfg-badge estimate">${T('Photo build')}</span>` : `<span class="cfg-badge stock">${T('Stock')}</span>`
      : `<span class="cfg-badge mod">${T('Modified')}</span>`;
    this.launch?.classList.toggle('mod', !stock);
    const diff = (g) => c.acc[g.id] !== (g.choices.find((x) => x.stock)?.id || g.choices[0].id);
    const st = { paint: !!c.custom, rims: c.rims !== 'oem' || c.tyres !== 'oem' || o.accessories.some((g) => g.id === 'wheels' && diff(g)), exhaust: c.exhaust !== o.exhaust[0]?.id, intake: c.intake !== o.intake[0]?.id,
      acc: o.accessories.some((g) => g.id !== 'wheels' && diff(g)) };
    for (const b of this.el.querySelectorAll('.cfg-tab')) b.querySelector('.m').hidden = !({ paint: st.paint, wheels: st.rims, exhaust: st.exhaust, intake: st.intake, acc: st.acc }[b.dataset.tab]);
    this.renderStats();
    if (!this.isOpen) return;
    const strip = this.el.querySelector('.cfg-tabs'), on = strip.querySelector('.on');
    if (on) strip.scrollLeft = Math.max(0, on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2);
    if (!shop()) {
      this.body.innerHTML = `<p class="cfg-note">${T('Opening the shop…')}</p>`;
      this.shopWait ??= loadShop().then(() => { this.render(); this.revealSelected(); }, () => { this.body.innerHTML = `<p class="cfg-note">${T('The custom shop could not be loaded. Check the connection and open it again.')}</p>`; }).finally(() => { this.shopWait = null; });
      return;
    }
    // typing in a field or dragging the colour picker: keep the control, the bike has already changed
    if (this.live && this.live.tab === this.tab && this.body.contains(this.live.el)) return;
    const keep = this.body.scrollTop, strips = [...this.body.querySelectorAll('[data-keep]')].map((e) => [e.dataset.keep, e.scrollLeft]);
    this.body.innerHTML = '';
    this[`tab_${this.tab}`](c, o);
    this.body.scrollTop = keep;
    for (const [k, x] of strips) { const e = this.body.querySelector(`[data-keep="${k}"]`); if (e) e.scrollLeft = x; }
  }

  renderStats() {
    const s = this.ctl.config && this.ctl.stats?.(), el = this.el.querySelector('.cfg-stats'), x = this.el.querySelector('.cfg-statx');
    el.hidden = !s; if (!s) { x.hidden = true; return; }
    const K = s.kg, hp = power(s.power.hp), cell = (k, v, d, cls = '') => `<span class="cell"><i>${k}</i><b>${v}</b><u class="${cls}">${d}</u></span>`;
    el.innerHTML = cell(T(K.wet ? 'Weight' : 'Dry weight'), K.total ? `${num(K.total, K.delta ? 1 : 0)} kg` : '—', K.delta ? kgText(K.delta) : K.items.length ? '±0 kg' : T('stock'), K.delta < 0 ? 'good' : K.delta > 0 ? 'more' : '')
      + cell(T('power'), hp ? `${num(hp, hp < 20 ? 1 : 0)} ${T('hp')}` : '—', hp && K.total ? `${num(K.total / hp, K.total / hp < 10 ? 2 : 1)} kg/${T('hp')}` : '')
      + cell(T('Sound'), s.sound.stock ? T('Stock') : s.sound.dB ? `≈ ${s.sound.dB > 0 ? '+' : '−'}${num(Math.abs(s.sound.dB), s.sound.dB % 1 ? 1 : 0)} dB` : T('Changed'), s.sound.intakeStock ? '' : T('open intake'));
    if (x.hidden) return;
    x.innerHTML = `${K.items.length ? `<ul>${K.items.map((i) => `<li><span>${T(i.label)}</span><b>${i.est ? '≈ ' : ''}${kgText(i.kg)}</b></li>`).join('')}</ul>` : `<p class="cfg-note">${T('No fitted part changes the weight.')}</p>`}
      ${s.ride.length ? `<p class="cfg-note ok">${T('In Ride: {list}.', { list: s.ride.join(', ') })}</p>` : ''}
      <p class="cfg-note">${T(K.est ? 'Ride uses this weight; ≈ marks an estimate.' : 'Ride uses this weight.')}${K.unknown.length ? ` ${T('Not weighed: {list}.', { list: K.unknown.map((x) => t(x)).join(', ') })}` : ''}</p>
      <p class="cfg-note">${s.power.rpm ? T('Power stays at the factory figure ({rpm} rpm): no part changes the torque curve in Ride.', { rpm: s.power.rpm }) : T('Power stays at the factory figure: no part changes the torque curve in Ride.')}${s.power.claim ? ` ${T('For this pipe the {claim}.', { claim: t(s.power.claim) })}` : ''}</p>
      ${s.sound.stock ? '' : `<p class="cfg-note">${T(s.sound.dB ? 'The engine sound uses {name}; the level is estimated against the stock pipe.' : 'The engine sound uses {name}.', { name: t(s.sound.exhaust) })}</p>`}`;
  }

  renderNotes() {
    const n = this.body.querySelector('.cfg-notes');
    if (n) n.innerHTML = this.notesHtml();
  }
  notesHtml() {
    const notes = (this.ctl.notes || []).filter(Boolean);
    return notes.map((x) => `<p class="cfg-note warn">${esc(noteText(x))}</p>`).join('');
  }

  async ensureCatalog(bike) {
    if (!CATALOG_BIKES.includes(bike)) return null;
    // The loader already caches promises per bike, including in-flight reads.
    try { return await loadCatalog(bike); } catch { return null; }
  }

  /** colours a build card shows: tank, panels, mudguards, frame, seat */
  swatchOf(cfg, o) {
    const k = cfg.custom || {}, base = o.paint[cfg.paint ?? 0]?.swatch || [];
    return [k.t ? `#${k.t.c}` : hexCss(base[0]), k.g && graphicOf(k.g.id).colours ? `#${k.g.c}` : k.p ? `#${k.p.c}` : hexCss(base[1] || base[0]), k.f ? `#${k.f.c}` : hexCss(base[2] || base[0]), k.s ? `#${k.s.c}` : '#17181a'].filter(Boolean);
  }
  presetCards(o, keep) {
    const code = this.ctl.encode();
    return `<div class="cfg-strip" data-keep="${keep}">${shop().presetsFor(o.bike).map((p) => `<button class="cfg-card cfg-preset${this.ctl.encode(p.cfg) === code ? ' on' : ''}" data-preset="${p.id}" title="${esc(p.desc)}">
      <div class="cfg-sw">${this.swatchOf(p.cfg, o).map((s) => `<i style="background:${esc(s)}"></i>`).join('')}</div><div class="t">${esc(p.label)}</div><div class="d">${esc(p.desc)}</div></button>`).join('')}</div>`;
  }

  tab_paint(c, o) {
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Ready builds')}</h4>${this.presetCards(o, 'presets')}</div>`));
    const years = shop().factorySchemes(c.bike), code = this.ctl.encode();
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T(o.paint[0].match === 'estimate' ? 'Model colour' : 'Factory colours')}</h4><div class="cfg-grid">${o.paint.map((p) => `
      <button class="cfg-card${p.index === c.paint && !c.custom ? ' on' : ''}" data-set="paint" data-v="${p.index}">
        <div class="cfg-sw">${p.swatch.map((s) => `<i style="background:${esc(hexCss(s))}"></i>`).join('')}</div>
        <div class="t">${T(p.label)}</div>
        <div class="row"><span class="cfg-badge ${p.match}">${T(p.badge || (p.match === 'exact' ? 'OEM scheme' : p.match === 'closest' ? 'closest OEM' : 'no catalogue'))}</span></div>
      </button>`).join('')}${years.map((y) => `
      <button class="cfg-card${JSON.stringify(this.ctl.normalize?.({ ...c, ...y.cfg, custom: y.cfg.custom })?.custom) === JSON.stringify(c.custom) && c.paint === y.cfg.paint ? ' on' : ''}" data-year="${y.id}" title="${esc(sourceText(y.source))}">
        <div class="cfg-sw">${this.swatchOf(y.cfg, o).map((s) => `<i style="background:${esc(s)}"></i>`).join('')}</div>
        <div class="t">${T(y.label)}</div><div class="row"><span class="cfg-badge">${esc(y.year)}</span></div>
      </button>`).join('')}</div>${years.length ? `<p class="cfg-note">${T('Schemes with a year are repainted from the notes in research/. The screen shades are estimates.')}</p>` : ''}</div>`));
    void code;
    this.shop(c, o);
    if (o.data.paintTitle) {
      this.body.appendChild(h(`<div class="cfg-sec"><h4>${T(o.data.paintTitle)}</h4><p class="cfg-note">${T(o.paint[c.paint].note)}</p></div>`));
      return;
    }
    const det = h(`<div class="cfg-sec"><h4>${T('OEM colour codes')}</h4><div class="cfg-codes"><p class="cfg-note">${T('Loading parts catalogue…')}</p></div></div>`);
    this.body.appendChild(det);
    const P = o.paint[c.paint];
    this.ensureCatalog(c.bike).then((cat) => {
      if (this.tab !== 'paint' || this.ctl.config !== c) return;
      const box = det.querySelector('.cfg-codes');
      if (!P?.oemScheme) { box.innerHTML = `<p class="cfg-note">${T(P?.note || 'This scheme is not in the transcribed parts catalogue.')}</p>`; return; }
      const sp = cat ? schemeParts(cat, P.oemScheme) : null;
      if (!sp) { box.innerHTML = `<p class="cfg-note">${T('Parts catalogue not available.')}</p>`; return; }
      box.innerHTML = `<div class="cfg-note">${T('Catalogue scheme')} <b>${cited(sp.label)}</b>${P.match !== 'exact' ? ` <span class="cfg-badge closest">${T('closest')}</span>` : ''}${P.note ? ` — ${T(P.note)}` : ''}</div>
        ${sp.codes.map((k) => `<div class="cfg-code"><i class="chip" style="background:${esc(hexCss(k.hex) || 'transparent')}"></i><span class="slot">${T(SLOT_LABEL[k.slot] || k.slot)}</span>
          <span><span class="cfg-mono">${esc(k.code)}</span> ${cited(k.name || '')}</span><span class="cfg-note" style="margin:0">${k.finish ? T(k.finish) : ''}${k.hexEstimated ? ` · ${T('shade estimated')}` : ''}</span></div>`).join('')}
        <p class="cfg-note">${T('Colour-coded OEM parts for this scheme: {n}.', { n: sp.items.length })} <a href="#" data-goto="parts">${T('Parts list')}</a></p>`;
    });
  }

  /** the paint booth: pick a zone, then its colour and finish; then graphics, race number and plate */
  shop(c, o) {
    const Z = zonesOf(c.bike), k = c.custom || {}, zones = ZONES.filter((z) => Z[z.id]);
    if (!Z[this.zone]) this.zone = 't';
    const z = this.zone, cur = k[z], pal = z === 's' ? SEAT_PALETTE : PALETTE, fins = z === 'b' ? [] : finishesFor(z);
    const sw = (list, value, attr) => `<div class="cfg-pal">${list.map((p) => `<button class="${value === p.hex ? 'on' : ''}" ${attr}="${p.hex}" style="--c:#${p.hex}" title="${T(p.label)}" aria-label="${T(p.label)}"></button>`).join('')}
      <label class="any${value && !list.some((p) => p.hex === value) ? ' on' : ''}" style="--c:#${value || '808080'}" title="${T('Any colour')}"><input type="color" data-any="${attr}" value="#${value || '808080'}" aria-label="${T('Any colour')}"></label></div>`;
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Paint booth')}</h4>
      <div class="cfg-zones">${zones.map((q) => `<button class="cfg-chip${q.id === z ? ' on' : ''}" data-zone="${q.id}"><i class="dot${k[q.id] ? '' : ' none'}" style="${k[q.id] ? `background:#${k[q.id].c}` : ''}"></i>${T(Z[q.id].label)}</button>`).join('')}</div>
      ${sw(pal, cur?.c, 'data-hex')}
      <div class="cfg-row">${fins.length ? `<div class="cfg-seg fin">${fins.map((f, i) => `<button data-fin="${i}" class="${cur && cur.f === i ? 'on' : ''}" ${cur ? '' : 'disabled'}>${T(f.label)}</button>`).join('')}</div>` : ''}</div>
      <div class="cfg-row"><button class="btn tiny" data-act="zone-stock" ${cur ? '' : 'disabled'}>${T('Factory {zone}', { zone: t(Z[z].label).toLowerCase() })}</button>
        ${'tpm'.includes(z) ? `<button class="btn tiny" data-act="zone-body" ${cur ? '' : 'disabled'} title="${T('Same colour and finish on tank, panels and mudguards')}">${T('Match all bodywork')}</button>` : ''}
        <button class="btn tiny" data-act="paint-stock" ${c.custom ? '' : 'disabled'}>${T('Strip to factory')}</button></div></div>`));
    const g = graphicOf(k.g?.id), n = g.colours, slot = n > 1 ? this.slot : 'c';
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Graphics')}</h4><div class="cfg-chips">${GRAPHICS.map((x) => `<button class="cfg-chip tight${x.id === g.id ? ' on' : ''}" data-gfx="${x.id}">${T(x.label)}</button>`).join('')}</div>
      ${n > 1 ? `<div class="cfg-seg" style="margin-top:8px"><button data-slot="c" class="${slot === 'c' ? 'on' : ''}">${T('First colour')}</button><button data-slot="d" class="${slot === 'd' ? 'on' : ''}">${T('Second colour')}</button></div>` : ''}
      ${n ? sw(PALETTE, k.g[slot], 'data-ghex') : ''}
      <div class="cfg-form"><label>${T('Race number')}<input class="cfg-in" data-text="n" maxlength="3" inputmode="numeric" placeholder="${T('none')}" value="${esc(k.n || '')}"></label>
      ${o.accessories.some((q) => q.id === 'plate') ? `<label>${T('Plate text')}<input class="cfg-in" data-text="r" maxlength="9" placeholder="${T('none')}" value="${esc(k.r || '')}"></label>` : ''}</div>
      ${k.r && c.acc.plate !== 'compact' && o.accessories.some((q) => q.id === 'plate' && q.choices.some((x) => x.id === 'compact')) ? `<p class="cfg-note">${T('The text shows on the compact plate.')} <a href="#" data-act="fit-plate">${T('Fit it')}</a></p>` : ''}</div>`));
  }

  tab_wheels(c, o) {
    const D = o.data, W = o.accessories.find((g) => g.id === 'wheels');
    if (W) this.body.appendChild(h(this.groupHtml(W, c)));
    if (c.custom?.w) this.body.appendChild(h(`<p class="cfg-note">${T('The rims wear the colour from the paint booth.')} <a href="#" data-zone="w">${T('Change it')}</a></p>`));
    const R = o.rims.find((r) => r.id === c.rims);
    const paint = o.paint[c.paint];
    const oemHex = paint.rimsHex;
    const wheel = (rim, index) => {
      const number = R?.id === 'oem' && paint.wheelNumbers[index];
      return T(rim.size) + (rim.holes ? ` · ${T('{n} holes', { n: rim.holes })}` : '') +
        (number ? ` <span class="cfg-mono">${esc(number)}</span>` : '');
    };
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Rim finish')}</h4><div class="cfg-chips">${o.rims.map((r) => `
      <button class="cfg-chip${r.id === c.rims ? ' on' : ''}" data-set="rims" data-v="${r.id}"><i class="dot" style="background:${esc(hexCss(r.hex) || hexCss(oemHex) || '#8a8d91')}"></i>${T(r.id === 'oem' && paint.rimLabel || r.label)}</button>`).join('')}</div>
      <div class="cfg-note">${T('Front')} ${wheel(D.rims.front, 0)} · ${T('Rear')} ${wheel(D.rims.rear, 1)}</div>
      ${R && R.id !== 'oem' ? `<div class="cfg-note">${T(D.rims.note || 'Generic anodised rim in the OEM size and spoke count (no brand implied).')}</div>` : ''}</div>`));
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Tyres')}</h4><div class="cfg-list">${o.tyres.map((x) => `
      <button class="cfg-card${x.id === c.tyres ? ' on' : ''}" data-set="tyres" data-v="${x.id}">
        <div class="t">${x.id === 'oem' ? `${T(x.brand || 'OEM')} (${T('factory fitment')})` : tyreName(x)}${x.id === 'oem' ? '<span class="cfg-badge oem">OEM</span>' : `<span class="cfg-badge fx-look">${T('visual only')}</span>`}</div>
        <div class="s"><span class="cfg-mono">${esc(x.front)}</span> ${T('front')} · <span class="cfg-mono">${esc(x.rear)}</span> ${T('rear')}</div>
        <div class="d">${x.category ? T(x.category) : ''}${x.street === false ? ` · ${T('not road legal')}` : ''} ${tread(x, o.tyres[0])}</div>
      </button>`).join('')}</div><p class="cfg-note">${T('Ride keeps the factory grip with every tyre.')}</p></div>`));
  }

  tab_exhaust(c, o) {
    const ab = this.ctl.ab;
    const name = (id) => t(o.exhaust.find((x) => x.id === id)?.name || '— pick one —');
    const ss = this.ctl.soundStatus || {};
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('A/B sound compare')}</h4>
      <div class="cfg-ab">
        <div class="slot${ab.active === 'A' ? ' on' : ''}"><b>A</b><div>${esc(name(ab.A))}</div></div>
        <button class="btn tiny swap" data-act="ab" ${ab.B ? '' : 'disabled'} title="${T('Swap A ⇄ B instantly')}">A ⇄ B</button>
        <div class="slot${ab.active === 'B' ? ' on' : ''}"><b>B</b><div>${esc(name(ab.B))}</div></div>
      </div>
      ${this.engineRow()}
      <p class="cfg-note ${ss.ok ? 'ok' : 'warn'}">${T(ss.ok ? 'Sound follows the selected exhaust and intake.' : ss.reason || 'Sound not available.')}</p></div>`));
    this.wireRev();
    const counts = Object.create(null);
    for (const x of o.exhaust) counts[x.kind] = (counts[x.kind] || 0) + 1;
    // Keep every sound selectable, even if a new pipe category has no display label yet.
    const kinds = [...new Set([...KIND_ORDER, ...Object.keys(counts)])].filter(k => counts[k]);
    this.body.appendChild(h(`<div class="cfg-seg cfg-filter">${['all', ...kinds].map((k) => `<button data-filter="${esc(k)}" class="${this.exFilter === k ? 'on' : ''}">${k === 'all' ? `${T('All')} ${o.exhaust.length}` : `${T(KIND_LABEL[k] || k)} ${counts[k]}`}</button>`).join('')}</div>`));
    for (const k of kinds) {
      if (this.exFilter !== 'all' && this.exFilter !== k) continue;
      const list = o.exhaust.filter((x) => x.kind === k);
      this.body.appendChild(h(`<div class="cfg-sec"><h4>${T(KIND_LABEL[k] || k)}</h4><div class="cfg-list">${list.map((x) => this.exCard(x, c, ab)).join('')}</div></div>`));
    }
    this.body.appendChild(h(`<div class="cfg-notes">${this.notesHtml()}</div>`));
  }

  exCard(x, c, ab) {
    const on = x.id === c.exhaust, V = x.visual || {}, G = x.geometry || {}, can = V.canister || {};
    const dims = [
      G.canister_len_mm ? [t('len'), `${Math.round(G.canister_len_mm)} mm`] : null,
      G.canister_od_mm ? ['Ø', `${Math.round(G.canister_od_mm)}${G.canister_minor_mm ? `×${Math.round(G.canister_minor_mm)}` : ''} mm`] : null,
      G.outlet_mm ? [t('out'), `${Math.round(G.outlet_mm)} mm`] : null,
      G.header_od_mm ? [t('hdr'), `${num(+G.header_od_mm, 1)} mm`] : null,
    ].filter(Boolean);
    const look = V.label ? t(V.label) : (V.kind === 'stock' ? t('stock silencer') : V.kind === 'header' ? t('header pipe only') : V.kind === 'straight' ? t('open pipe')
      : [SHAPE_LABEL[can.shape], MAT_LABEL[can.material] || can.material, CAP_LABEL[V.endCap?.type], V.endCap?.sparkArrestor ? 'spark arrestor' : null, V.silencers === 2 ? 'twin' : null].filter(Boolean).map((x) => t(x)).join(' · '));
    const badges = [x.status ? `<span class="cfg-badge ${esc(x.status)}">${T(x.status)}</span>` : '', x.virtual ? `<span class="cfg-badge virtual">${T('virtual')}</span>` : '',
      ab.A === x.id ? '<span class="cfg-badge ab">A</span>' : '', ab.B === x.id ? '<span class="cfg-badge ab">B</span>' : ''].join('');
    const disc = on && V.endCap?.type === 'disc-stack' ? `<div class="cfg-range" data-stop><span class="cfg-note" style="margin:0">${T('Diffuser discs')}</span>
      <input type="range" data-knob="discs" min="${V.endCap.discsMin || 1}" max="${V.endCap.discsMax || 30}" step="1" value="${c.discs ?? V.endCap.discs}"><output>${c.discs ?? V.endCap.discs}</output></div>
      <div class="cfg-note">${T('More discs = more outlet area: louder, freer-flowing, needs richer jetting.')}</div>` : '';
    return `<div class="cfg-card has-act${on ? ' on' : ''}" data-set="exhaust" data-v="${esc(x.id)}" role="button" tabindex="0">
      <div class="act" data-stop>${ab.B !== x.id && !on ? `<button class="btn tiny" data-setb="${esc(x.id)}" title="${T('Put in slot B for A/B compare')}">B</button>` : ''}</div>
      <div class="t">${T(x.name)}</div>
      <div class="row">${badges}<span class="cfg-note" style="margin:0">${esc(look)}</span></div>
      ${dims.length ? `<div class="cfg-dims">${dims.map(([k, v]) => `<span>${k}</span>${esc(v)}`).join('')}</div>` : ''}
      ${on && x.virtual && !V.label ? `<div class="d"><span class="cfg-badge virtual">${T('virtual')}</span> ${T('Sound-simulation reference, not a real product: the 3D can carries a blank plate, no maker name.')}</div>` : ''}
      ${on && x.sound ? `<div class="d">${T(x.sound)}</div>` : ''}
      ${on && x.materials ? `<div class="d">${T('Materials')}: ${T(x.materials)}</div>` : ''}
      ${on && V.kind !== 'stock' && V.derived?.length ? `<div class="d">${T('Visual derived from')}: ${V.derived.map((x) => T(x)).join(', ')}</div>` : ''}
      ${on && (x.urls?.length || x.provenance) ? `<div class="d">${x.urls?.length ? x.urls.slice(0, 2).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${T('source')}</a>`).join(' · ') + ' · ' : ''}<span class="cfg-mono">${esc(String(x.provenance || '').slice(0, 160))}</span></div>` : ''}
      ${disc}
    </div>`;
  }

  engineRow() {
    const e = this.app?.engine;
    if (!e) return '';
    const on = !!e.running;
    return `<div class="cfg-eng"><button class="btn tiny${on ? ' on' : ''}" data-act="eng-toggle" title="${T('Start or stop the engine')} (S)">${T(on ? 'Stop engine' : 'Start engine')}</button>
      <button class="btn tiny" data-act="eng-rev" title="${T('Hold to rev')} (${T('Space')})">${T('Hold to rev')}</button>
      <span class="cfg-note" style="margin:0">${T('Space')}: ${T('rev')} · <b>A</b>: ${T('swap A ⇄ B')}</span></div>`;
  }
  wireRev() {
    const b = this.body.querySelector('[data-act="eng-rev"]'), e = this.app?.engine;
    if (!b || !e) return;
    const up = () => { e.setSpace?.(false); window.removeEventListener('pointerup', up); };
    b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); e.setSpace?.(true); window.addEventListener('pointerup', up); });
  }

  tab_intake(c, o) {
    const ss = this.ctl.soundStatus || {};
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Intake (sound only)')}</h4>${this.engineRow()}<div class="cfg-list">${o.intake.map((x) => `
      <button class="cfg-card${x.id === c.intake ? ' on' : ''}" data-set="intake" data-v="${esc(x.id)}">
        <div class="t">${T(x.name)}${/stock/.test(x.id) ? '<span class="cfg-badge oem">OEM</span>' : ''}</div>
        ${x.sound ? `<div class="s">${T(x.sound)}</div>` : ''}
        ${x.jetting ? `<div class="d">${T('Jetting')}: ${T(x.jetting === 'stock' ? 'as stock' : x.jetting)}</div>` : ''}
      </button>`).join('')}</div>
      <p class="cfg-note ${ss.ok ? 'ok' : 'warn'}">${ss.ok ? T('Intake changes are audible only — the airbox looks the same.') : ss.reason ? T(ss.reason) : ''}</p></div>`));
    this.wireRev();
  }

  /** one part group: every choice is one tap; the fitted one explains itself underneath */
  groupHtml(g, c) {
    const cur = g.choices.find((x) => x.id === c.acc[g.id]) || g.choices[0], fx = effectOf(g.id, cur), kg = cur.kg;
    const parts = cur.oem ? (cur.parts || []).map((p) => `<span class="cfg-mono">${esc(p.partNo)}</span> ${cited(p.name)}`).join('<br>') : cur.generic ? '' : `${cur.brand ? T(cur.brand) : ''}${cur.model ? ` — ${T(cur.model)}` : ''}`;
    const vis = cur.stock ? '' : !cur.visual || cur.visual === 'none' ? 'parts list only (no 3D change)' : fx === 'ride' ? 'changes the ride' : 'visual only';
    const req = Object.entries(cur.needs || {}).map(([k, ids]) => this.ctl.options.accessories.find((x) => x.id === k)?.choices.find((x) => ids.includes(x.id))?.label).filter(Boolean).map((x) => t(x));
    const line = [vis && `<span class="cfg-badge fx-${fx}">${T(vis)}</span>`, kg ? `≈ ${kgText(kg)}` : '', cur.capacityL ? `${num(cur.capacityL, cur.capacityL % 1 ? 1 : 0)} L` : ''].filter(Boolean).join(' ');
    const more = [parts, cur.desc && T(cur.desc), cur.note && T(cur.note), req.length && T('Goes with: {list}.', { list: req.join(', ') }), cur.source && !cur.generic && linkify(t(String(cur.source)))].filter(Boolean).join('<br>');
    return `<div class="cfg-sec grp"><h4>${T(g.label)}</h4><div class="cfg-opts">${g.choices.map((x) => `<button class="cfg-card cfg-opt${x.id === cur.id ? ' on' : ''}" data-acc="${esc(g.id)}" data-v="${esc(x.id)}">${T(x.label)}${x.oem && !x.stock && x.visual !== 'hide' ? '<span class="cfg-badge oem">OEM</span>' : ''}</button>`).join('')}</div>
      ${cur.stock ? '' : `<div class="cfg-fit">${line}${more ? `<div class="d">${more}</div>` : ''}</div>`}</div>`;
  }

  tab_acc(c, o) {
    const at = (id) => { const i = GROUP_ORDER.indexOf(id); return i < 0 ? 99 : i; };
    for (const g of o.accessories.filter((x) => x.id !== 'wheels' && x.choices.length > 1).sort((x, y) => at(x.id) - at(y.id))) this.body.appendChild(h(this.groupHtml(g, c)));
    this.body.appendChild(h(`<p class="cfg-note">${T('Parts without a maker’s name are generic: typical sizes, modelled here and fitted to this bike. Weights marked ≈ are estimates.')}</p>`));
    this.body.appendChild(h(`<div class="cfg-notes">${this.notesHtml()}</div>`));
  }

  tab_builds(c, o) {
    const list = listBuilds(), mine = list.filter((x) => x.bike === c.bike), rest = list.filter((x) => x.bike !== c.bike);
    const row = (x) => { const k = decodeConfig(x.cfg), po = x.bike === c.bike ? o : null; return `<div class="cfg-build"><div class="cfg-sw">${k ? this.swatchOf(k, po || { paint: [] }).map((s) => `<i style="background:${esc(s)}"></i>`).join('') : ''}</div><div class="n"><b>${esc(x.name)}</b><span>${esc(x.bike)}${x.savedAt ? ` · ${esc(String(x.savedAt).slice(0, 10))}` : ''}</span></div>
      <button class="btn tiny" data-load="${esc(x.name)}">${T('Load')}</button><button class="btn tiny" data-del="${esc(x.name)}" title="${T('Delete')}" aria-label="${T('Delete')}: ${esc(x.name)}">×</button></div>`; };
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Save this build')}</h4><form class="cfg-line" data-form="save"><input class="cfg-in" name="n" placeholder="${T('Name')}" maxlength="60" value="${esc(defaultName(c, o))}" aria-label="${T('Build name')}"><button class="btn tiny primary">${T('Save')}</button></form></div>`));
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('My builds')}</h4><div class="cfg-list">${mine.map(row).join('') || `<p class="cfg-note">${T('No saved builds of this bike yet.')}</p>`}${rest.length ? `<p class="cfg-note">${T('Other bikes')}</p>${rest.map(row).join('')}` : ''}</div></div>`));
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Open a shared build')}</h4><form class="cfg-line" data-form="code"><input class="cfg-in" name="n" placeholder="${T('Paste a link or a code')}" aria-label="${T('Link or code')}"><button class="btn tiny">${T('Open')}</button></form><p class="cfg-note">${T('This build')}: <span class="cfg-mono">${esc(this.ctl.encode())}</span></p></div>`));
    this.body.appendChild(h(`<div class="cfg-sec"><h4>${T('Ready builds')}</h4>${this.presetCards(o, 'presets2').replace('cfg-strip', 'cfg-grid')}</div>`));
  }

  tab_parts(c) {
    const box = h(`<div class="cfg-sec"><h4>${T('Bill of materials')}</h4><p class="cfg-note">${T('Building parts list…')}</p></div>`);
    this.body.appendChild(box);
    (async () => {
      const cat = await this.ensureCatalog(c.bike);
      if (this.tab !== 'parts' || this.ctl.config !== c) return;
      const list = await buildPartsList(c, { specs: this.app?.specs, catalog: cat });
      if (this.tab !== 'parts' || this.ctl.config !== c) return;
      this.lastList = list;
      const rows = [];
      for (const s of list.sections) {
        rows.push(`<tr class="sec"><td colspan="3">${esc(s.label)}</td></tr>`);
        if (s.note) rows.push(`<tr><td colspan="3" class="sub">${esc(s.note)}${s.cite ? ` ${cited(s.cite)}` : ''}</td></tr>`);
        if (!s.lines.length && !s.note) rows.push('<tr><td colspan="3" class="sub">—</td></tr>');
        for (const l of s.lines) {
          const pn = l.kind === 'oem' ? esc(l.partNo) : l.kind === 'aftermarket' ? `<span class="cfg-badge">${l.brand ? esc(l.brand) : T('aftermarket')}</span>` : `<span class="cfg-badge ${l.kind === 'virtual' ? 'virtual' : ''}">${T(l.kind)}</span>`;
          const sub = [l.colour && (l.kind === 'oem' ? cited(l.colour) : esc(l.colour)), l.note && esc(l.note), l.replaces && T('replaces {parts}', { parts: l.replaces })].filter(Boolean).join(' · ');
          rows.push(`<tr><td class="pn">${pn}</td><td>${l.kind === 'oem' || l.product ? cited(l.name) : esc(l.name)}${sub ? `<div class="sub">${sub}</div>` : ''}${l.source ? `<div class="sub" lang="en">${linkify(String(l.source).slice(0, 200))}</div>` : ''}</td><td class="q">${esc(l.qty ?? '')}</td></tr>`);
        }
      }
      const n = list.sections.reduce((a, s) => a + s.lines.filter((l) => l.kind === 'oem').length, 0);
      const na = list.sections.reduce((a, s) => a + s.lines.filter((l) => l.kind === 'aftermarket').length, 0);
      const sourceNote = c.bike === 'sm610'
        ? 'Part numbers come from the 2008–09 Husqvarna SM 610 i.e. catalogue. The rim numbers apply to the factory silver finish. Colours are approximate.'
        : c.bike === 'sx125'
          ? 'Part numbers use the Aprilia SX 125 Euro 5 catalogue. The 2021 paint colours are estimates. Other exhaust sounds keep the 3D Euro 5 pipe.'
        : c.bike === 'vit401g1'
          ? 'The 2020–23 Vitpilen 401 catalogue covers the stock parts. Paint colours and rim widths are estimates. Alternative exhausts change the sound while the 3D bike keeps its factory silencer.'
        : c.bike === 'fz6'
          ? 'Yamaha’s 2005 5VX6 catalogue pairs Galaxy Blue with silver wheels and the other two paints with black wheels. Paint colours are estimates. Exhaust options keep the factory twin outlets on the model.'
        : c.bike === 'vit401g2'
          ? 'The 2024 EU F1303X1 catalogue covers the stock parts. Only the white model has confirmed panel numbers. Both keep the under-engine silencer when comparing exhaust sounds.'
        : c.bike === 'f900xr'
          ? 'The early BMW K84 catalogue covers the 2020 EU model. Wheel references follow the chosen paint. Alternative sounds keep the right-side silencer on the model.'
        : CATALOG_BIKES.includes(c.bike)
          ? 'OEM numbers from the transcribed parts catalogues. Colour values are approximate.'
          : 'Fitment rows give dimensions where part numbers are unverified. See the Tomos modelling sheet for source keys.';
      box.innerHTML = `<h4>${T('Bill of materials')}</h4>
        <div class="cfg-chips" style="margin-bottom:6px"><button class="btn tiny" data-act="copy-parts">${T('Copy as text')}</button><button class="btn tiny" data-act="dl-parts">${T('Download .txt')}</button>
        <span class="cfg-note" style="margin:0;align-self:center">${T('OEM part numbers: {n} · aftermarket items: {m}', { n, m: na })}</span></div>
        <table class="cfg-pl"><colgroup><col class="c-pn"><col><col class="c-q"></colgroup><thead><tr><th>${T('Part no.')}</th><th>${T('Description')}</th><th style="text-align:right">${T('Qty')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>
        <p class="cfg-note">${T(sourceNote)} ${T('Part names are shown as the catalogue prints them.')}</p>`;
    })().catch((e) => { box.innerHTML = `<p class="cfg-note warn">${T('Parts list failed')}: ${esc(e.message)}</p>`; });
  }

  // ── events ────────────────────────────────────────────────────────────────
  onBody(e) {
    const goto = e.target.closest('[data-goto]');
    if (goto) { e.preventDefault(); this.show(goto.dataset.goto); return; }
    if (e.target.closest('a')) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'ab') { this.ctl.toggleAB(); return; }
    if (act === 'eng-toggle') { this.app?.engine?.toggle?.(); return; }
    if (act === 'eng-rev') return;
    if (act === 'copy-parts' && this.lastList) { this.copy(partsListText(this.lastList, this.title()), t('Parts list copied')); return; }
    if (act === 'dl-parts' && this.lastList) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([partsListText(this.lastList, this.title())], { type: 'text/plain' }));
      a.download = `${this.ctl.config.bike}-build-${this.ctl.encode()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    }
    if (act && this.onPaintAct(act)) { e.preventDefault(); return; }
    const hit = (k) => e.target.closest(`[data-${k}]`)?.dataset[k];
    const pre = hit('preset'); if (pre) { const p = shop().presetsFor(this.ctl.config.bike).find((x) => x.id === pre); this.ctl.replaceConfig(p.cfg); this.toast(t('{name} fitted', { name: p.label })); return; }
    const yr = hit('year'); if (yr) { const y = shop().factorySchemes(this.ctl.config.bike).find((x) => x.id === yr); this.ctl.setConfig({ ...y.cfg }); return; }
    const zn = hit('zone'); if (zn) { e.preventDefault(); this.zone = zn; if (this.tab !== 'paint') { this.tab = 'paint'; this.body.scrollTop = 0; } this.live = null; this.render(); this.body.querySelector('.cfg-zones')?.scrollIntoView({ block: 'nearest' }); return; }
    const hex = hit('hex'); if (hex) { this.paintZone({ c: hex }); return; }
    const fin = hit('fin'); if (fin) { this.paintZone({ f: +fin }); return; }
    const gx = hit('gfx'); if (gx) { this.setGraphic({ id: gx }); return; }
    const sl = hit('slot'); if (sl) { this.slot = sl; this.render(); return; }
    const gh = hit('ghex'); if (gh) { this.setGraphic({ [graphicOf(this.ctl.config.custom?.g?.id).colours > 1 ? this.slot : 'c']: gh }); return; }
    const ld = hit('load'); if (ld) { const rec = listBuilds().find((x) => x.name === ld); if (rec && this.ctl.loadCode(rec.cfg)) this.toast(t('Loaded: {name}', { name: rec.name })); else this.toast(t('This build cannot be read')); return; }
    const dl = hit('del'); if (dl) { deleteBuild(dl); this.render(); return; }
    const f = e.target.closest('[data-filter]');
    if (f) { this.exFilter = f.dataset.filter; this.render(); return; }
    const sb = e.target.closest('[data-setb]');
    if (sb) { this.ctl.setAB('B', sb.dataset.setb); this.toast(t('Slot B set — press A ⇄ B to compare')); return; }
    if (e.target.closest('[data-stop]')) return;
    const acc = e.target.closest('[data-acc]');
    if (acc) { this.ctl.setConfig({ acc: { [acc.dataset.acc]: acc.dataset.v } }); return; }
    const s = e.target.closest('[data-set]');
    if (!s) return;
    const k = s.dataset.set, v = k === 'paint' ? +s.dataset.v : s.dataset.v;
    if (k === 'paint' && this.ctl.config.custom) { this.ctl.setConfig({ paint: v, custom: null }); return; } // a factory colour replaces the custom paint
    if (this.ctl.config[k] === v) return;
    this.ctl.setConfig(k === 'exhaust' ? { exhaust: v, discs: null } : { [k]: v });
  }
  /** change the zone in the booth; a finish needs a colour first */
  paintZone(patch, zones = [this.zone], o = {}) {
    const k = this.ctl.config.custom || {}, next = { ...k };
    for (const z of zones) next[z] = { ...(k[z] || { f: z === 'b' ? 1 : 0 }), ...patch };
    this.ctl.setConfig({ custom: next }, o);
  }
  setGraphic(patch, o = {}) {
    const k = this.ctl.config.custom || {}, tank = k.t?.c, c = k.g?.c || (tank && parseInt(tank.slice(0, 2), 16) + parseInt(tank.slice(2, 4), 16) + parseInt(tank.slice(4), 16) > 420 ? '101113' : 'f4f3ee');
    this.ctl.setConfig({ custom: { ...k, g: { c, d: '101113', ...k.g, ...patch } } }, o);
  }
  onPaintAct(act) {
    const k = this.ctl.config?.custom;
    if (act === 'zone-stock' && k) { const { [this.zone]: _, ...rest } = k; this.ctl.setConfig({ custom: rest }); }
    else if (act === 'zone-body' && k?.[this.zone]) this.paintZone(k[this.zone], ['t', 'p', 'm']);
    else if (act === 'paint-stock') this.ctl.setConfig({ custom: null });
    else if (act === 'fit-plate') this.ctl.setConfig({ acc: { plate: 'compact' } });
    else return false;
    return true;
  }
  onSubmit(form) {
    const v = form.n.value.trim();
    if (form.dataset.form === 'save') { const n = v || t('My build'); saveBuild(n, this.ctl.config); this.live = null; this.render(); this.toast(t('Saved: {name}', { name: n })); return; }
    let code = v; try { code = new URL(v).searchParams.get('cfg') || v; } catch { /* a bare code */ }
    this.toast(t(this.ctl.loadCode(code) ? 'Build opened' : 'That is not a build link or code'));
  }
  /** live edits: colour pickers and text fields change the bike while the control stays in place */
  /** what was typed last goes on the bike now, not after the pause: the next press must find it there */
  flushText() { clearTimeout(this._tx); const f = this._text; this._text = null; f?.(); }
  liveEdit(el, fn) {
    this.live = { el, tab: this.tab };
    if (!el._live) {
      el._live = true;
      const done = () => {
        this.live = null;
        this.flushText();
        this.redraw();
      };
      el.addEventListener(el.type === 'color' ? 'change' : 'blur', done, { once: true });
    }
    fn();
  }
  onInput(e) {
    const el = e.target, any = el.dataset?.any, text = el.dataset?.text;
    if (any) {
      const c = cleanHex(el.value); el.parentElement.style.setProperty('--c', el.value);
      this.liveEdit(el, () => (any === 'data-hex' ? this.paintZone({ c }, undefined, { edit: `hex:${this.zone}` }) : this.setGraphic({ [graphicOf(this.ctl.config.custom?.g?.id).colours > 1 ? this.slot : 'c']: c }, { edit: 'ghex' })));
      return;
    }
    if (text) {
      const v = text === 'n' ? cleanNumber(el.value) : cleanPlate(el.value);
      this.liveEdit(el, () => {
        clearTimeout(this._tx);
        this._text = () => this.ctl.setConfig({ custom: { ...(this.ctl.config.custom || {}), [text]: v } }, { edit: `text:${text}` });
        this._tx = setTimeout(() => this.flushText(), 180);
      });
      return;
    }
    const k = el.dataset?.knob;
    if (k !== 'discs') return;
    const v = +e.target.value;
    e.target.nextElementSibling.textContent = v;
    clearTimeout(this._kt);
    this._kt = setTimeout(() => this.ctl.setConfig({ discs: v }), 120);
  }
  title() { const s = this.app?.specs; return `${t('Thumper Garage build')} — ${s ? `${s.name?.startsWith(s.maker) ? '' : s.maker || ''} ${s.name || ''}`.trim() : this.ctl.config.bike} — cfg ${this.ctl.encode()}`; }

  onFoot(act) {
    if (act === 'reset') { this.ctl.reset(); this.toast(t('Back to stock')); }
    else if (act === 'random') { this.ctl.random(Math.floor(Math.random() * 2 ** 31)); this.toast(t('Random build · undo brings the last one back')); }
    else if (act === 'undo') this.ctl.undo?.();
    else if (act === 'redo') this.ctl.redo?.();
    else if (act === 'grab') { this.el.classList.toggle('low'); this.onToggle?.(true); }
    else if (act === 'stats') { const x = this.el.querySelector('.cfg-statx'); x.hidden = !x.hidden; this.el.querySelector('.cfg-stats').setAttribute('aria-expanded', String(!x.hidden)); this.renderStats(); }
    else if (act === 'share') {
      const url = this.ctl.shareUrl();
      const box = this.el.querySelector('.cfg-share');
      box.querySelector('input').value = url; box.classList.add('on');
      this.copy(url, t('Share link copied'));
    } else if (act === 'builds') { this.show('builds'); const i = this.body.querySelector('[data-form="save"] input'); if (i && matchMedia('(pointer: fine)').matches) { i.focus(); i.select(); } }
  }
}

function defaultName(cfg, o) {
  const pre = o && shop().presetsFor(cfg.bike).find((p) => p.cfg.custom && JSON.stringify(p.cfg.custom.t) === JSON.stringify(cfg.custom?.t) && p.cfg.custom.g?.id === cfg.custom?.g?.id);
  if (pre) return `${cfg.bike.toUpperCase()} ${pre.label}`;
  const ex = o?.exhaust.find((x) => x.id === cfg.exhaust);
  return `${cfg.bike.toUpperCase()} ${ex && ex.kind !== 'stock' ? ex.brand || t(ex.name) : t('stock')}`.slice(0, 60);
}

export { decodeConfig };
