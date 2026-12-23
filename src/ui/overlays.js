// Bike picker, colour picker, toasts, loading veil and keyboard help overlay.
import { h, clear, icon, fmtNum } from './dom.js';
import { BIKES } from '../bikes/registry.js';
import { bikeKeyForIndex, bikeShortcutLabel } from './bike-keys.js';
import { t, tc, tn, power } from './i18n.js';

export class Toasts {
  constructor(root) { this.root = root; }
  show(msg, { kind = 'info', title = null, timeout = 5000, detail = null } = {}) {
    const el = h('div.toast', { class: `toast ${kind}` },
      h('div.toast-body', title ? h('b', title) : null, h('span', msg), detail ? h('pre', detail) : null),
      h('button.icon-btn', { type: 'button', 'aria-label': t('Close'), html: icon('close'), onclick: () => close() }));
    this.root.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
    const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); };
    if (timeout) setTimeout(close, timeout);
    return close;
  }
}

export class Loading {
  constructor(root) {
    this.root = root;
    this.title = root.querySelector('.load-title');
    this.sub = root.querySelector('.load-sub');
  }
  show(title, sub = '') { this.title.textContent = title; this.sub.textContent = sub; this.root.classList.add('on'); }
  hide() { this.root.classList.remove('on'); }
}

const KINDS = [['moped', 'Mopeds'], ['enduro', 'Enduro'], ['motard', 'Supermoto'], ['road', 'Road']];
const KIND_OF = { tomos_apn6: 'moped', tomos_a35: 'moped', sm610: 'motard', sx125: 'motard', vit401g1: 'road', vit401g2: 'road', fz6: 'road', f900xr: 'road' };
const kindOf = (id) => KIND_OF[id] || 'enduro';
const figure = (v) => fmtNum(v, v < 100 && !Number.isInteger(v) ? 1 : 0);

/** The three numbers people ask for first: ["49 cc", "2.5 hp", "58.5 kg"]. */
export function keyFacts(s) {
  const e = s?.engine || {}, kg = s?.chassis?.wet_weight_kg ?? s?.chassis?.dry_weight_kg;
  return [[e.displacement_cc, 'cc'], [power(e.power_hp), t('hp')], [kg, 'kg']].filter(([v]) => v != null).map(([v, u]) => `${figure(v)} ${u}`);
}

export class BikePicker {
  /** @param {HTMLElement} root  @param {{onPick:(id:string)=>void}} cb */
  constructor(root, cb) {
    this.root = root;
    this.cb = cb;
    this.filter = 'all';
    root.addEventListener('click', (e) => { if (e.target === root) this.close(); });
    root.addEventListener('keydown', (e) => this._onKey(e));
  }

  open(bikes, specsFor, currentId) {
    const wasOpen = this.isOpen;
    if (!wasOpen) this._from = document.activeElement;
    clear(this.root);
    const keys = bikeShortcutLabel(bikes.length);
    const makerOf = (b) => specsFor(b.id)?.maker || b.name.split(' ')[0];
    this.cards = bikes.map((b, i) => {
      const s = specsFor(b.id);
      const e = s?.engine || {};
      const c = s?.colors?.[0], maker = makerOf(b);
      const stripe = c ? `linear-gradient(90deg, ${c.primary || '#888'} 0 55%, ${c.secondary || c.primary || '#666'} 55% 80%, ${c.accent || c.secondary || '#444'} 80%)` : 'linear-gradient(90deg,#555,#333)';
      const model = s?.name?.replace(s?.maker || '', '').trim() || b.name.split(' ').slice(1).join(' ');
      return h('button.bike-card', {
        type: 'button', class: `bike-card${b.id === currentId ? ' current' : ''}`,
        dataset: { maker, kind: kindOf(b.id) },
        'aria-current': b.id === currentId ? 'true' : null,
        'aria-label': [`${maker} ${model}`, shortYears(s?.years), ...keyFacts(s)].filter(Boolean).join(', '),
        title: [s?.years, s?.variant].filter(Boolean).join(' · '),
        onclick: () => { this.close(); this.cb.onPick(b.id); },
      },
      h('img.bike-preview', {
        alt: '', width: 512, height: 320, loading: 'lazy', decoding: 'async', draggable: 'false',
        onerror: event => event.currentTarget.remove(),
        src: `${import.meta.env.BASE_URL}bikes/${b.id}.webp`,
      }),
      h('div.bike-stripe', { style: { background: stripe } }),
      h('div.bike-num', bikeKeyForIndex(i) || ''),
      h('div.bike-meta', h('span.bike-maker', maker), h('span.bike-years', shortYears(s?.years))),
      h('div.bike-title', model),
      h('div.bike-figs',
        fig(e.displacement_cc, 'cc'), fig(power(e.power_hp), t('hp')), fig(e.torque_nm, 'N·m'),
        fig(s?.chassis?.wet_weight_kg ?? s?.chassis?.dry_weight_kg, 'kg')),
      h('div.bike-tags', e.cylinders > 1 ? h('span', tn(e.cylinders, 'cylinder')) : null,
        h('span', e.cycle === 2 ? t('2-stroke') : t('4-stroke')), h('span', /kick/.test(e.starter || '') ? t('Kick starter') : t('Electric start'))),
      );
    });
    const makers = [...new Set(bikes.map(makerOf))].map((m) => [m, bikes.filter((b) => makerOf(b) === m).length]).filter(([, n]) => n > 1);
    const chip = (value, label, n) => h('button.chip', { type: 'button', dataset: { f: value }, 'aria-pressed': 'false', onclick: () => this.setFilter(value) }, label, h('i', String(n)));
    this.chips = h('div.picker-filters', { role: 'group', 'aria-label': t('Filter') },
      chip('all', t('All'), bikes.length),
      KINDS.map(([id, label]) => chip(`kind:${id}`, t(label), bikes.filter((b) => kindOf(b.id) === id).length)),
      h('span.vsep'), makers.map(([m, n]) => chip(`maker:${m}`, m, n)));
    this.grid = h('div.picker-grid', this.cards);
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true'); this.root.setAttribute('aria-labelledby', 'picker-title');
    this.root.append(h('div.picker-card',
      h('div.picker-top',
        h('div.picker-head', h('h2#picker-title', t('Choose a bike')), keys ? h('span.muted.keys', t('or press {keys}', { keys })) : null,
          h('button.icon-btn', { type: 'button', 'aria-label': t('Close'), html: icon('close'), onclick: () => this.close() })),
        this.chips),
      this.grid));
    this.root.classList.add('on');
    this.setFilter(this.filter);
    const start = this.cards.find((c) => c.matches('.current') && !c.hidden) || this.cards.find((c) => !c.hidden);
    start?.focus({ preventScroll: true });
    if (start && !wasOpen) start.scrollIntoView({ block: 'nearest' });
  }

  setFilter(value) {
    this.filter = value;
    const [key, want] = value.split(':');
    let shown = 0;
    for (const c of this.cards) { c.hidden = key !== 'all' && c.dataset[key] !== want; shown += !c.hidden; }
    if (!shown) return this.setFilter('all');
    for (const b of this.chips.querySelectorAll('.chip')) { const on = b.dataset.f === value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    this.grid.parentElement.scrollTop = 0;
  }

  /** Arrows walk the grid, Tab stays inside the dialog. */
  _onKey(e) {
    if (e.key === 'Tab') {
      const all = [...this.root.querySelectorAll('button')].filter((b) => b.offsetParent);
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement === edge) { (e.shiftKey ? all.at(-1) : all[0]).focus(); e.preventDefault(); }
      return;
    }
    const cards = this.cards.filter((c) => !c.hidden), i = cards.indexOf(document.activeElement);
    if (i < 0) return;
    const cols = cards.filter((c) => c.offsetTop === cards[0].offsetTop).length;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: cards.length - 1 }[e.key];
    if (to == null) return;
    cards[Math.min(cards.length - 1, Math.max(0, to))].focus();
    e.preventDefault(); e.stopPropagation();
  }

  close() {
    if (!this.isOpen) return;
    this.root.classList.remove('on');
    if (this._from?.isConnected && this._from !== document.body) this._from.focus({ preventScroll: true, focusVisible: false }); else document.activeElement?.blur?.();
    this._from = null;
  }
  get isOpen() { return this.root.classList.contains('on'); }
}

/** "1987–1989 (2KF); XT600 family…" → "1987–1989" */
export function shortYears(y) {
  if (!y) return '';
  const m = String(y).match(/\d{4}\s*[–—-]\s*(?:(?:c|ca)\.?\s*)?(?:\d{4}|\d{2}|present|now|today)|\d{4}/i);
  return m ? m[0].replace(/\s+/g, '').replace(/present|now|today/i, t('present')) : String(y).slice(0, 14);
}

function fig(v, u) { return h('div.fig', h('b', v != null ? figure(v) : '—'), h('span', u)); }

export class HelpOverlay {
  constructor(root) {
    this.root = root;
    root.addEventListener('click', (e) => { if (e.target === root) this.close(); });
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    this.render();
  }
  render() {
    const rows = [
      ['Bikes & modes', [[bikeShortcutLabel(BIKES.length), 'switch bike'], ['B', 'bike picker'], ['G', 'garage mode'], ['E', 'take apart'], ['R', 'ride mode'], ['C', 'configurator (paint, wheels, exhaust…)'], ['P', 'spec sheet']]],
      ['Camera', [['Drag', 'orbit'], ['Right-drag / Shift-drag', 'pan'], ['Wheel', 'zoom'], ['V / Shift-V', 'next / prev view'], ['T', 'turntable'], ['F', 'frame selected part / bike']]],
      ['Parts', [['Click', 'select'], ['Double-click', 'fly to part'], ['I', 'isolate selection'], ['Shift-I', 'isolate its group'], ['X', 'x-ray'], ['H', 'ghost / hide others'], ['Esc', 'clear selection & isolation'], ['/', 'search parts'], ['L', 'callout labels']]],
      ['Engine', [['S', 'start / stop'], ['Space (hold)', 'rev'], ['Q', 'blip'], ['A', 'exhaust A ⇄ B'], [', / .', 'slow motion −/+'], ['[ / ]', 'spread −/+'], ['↑ ↓ · N', 'gear up / down · neutral'], ['Z (hold)', 'clutch'], ['M', 'mute']]],
      ['Ride', [['W / S', 'throttle / brake (hold S stopped: back up)'], ['A D', 'steer (tap = correct, hold = turn)'], ['Space', 'rear brake · pivot turn'], ['E / Q', 'gear up / down'], ['I / K', 'body back / forward'], ['Y', 'exhaust A ⇄ B'], ['C · B (hold)', 'camera · look back'], ['R (hold: restart)', 'rolling respawn'], ['H', 'HUD game → minimal → off'], ['Esc / P', 'pause · modes · bike · settings'], ['F1', 'ride controls']]],
      ['Gamepad (ride)', [['RT / LT', 'throttle / brake'], ['Left stick', 'steer'], ['RB / LB', 'gear up / down'], ['B · X', 'rear brake · clutch'], ['Y', 'camera'], ['D-pad ↑', 'exhaust A ⇄ B'], ['D-pad ↓ (hold)', 'respawn'], ['Start', 'pause (menus: D-pad + A / B)']]],
      ['Interface', [['Tab', 'toggle side panels'], ['?', 'this help'], ['G (in ride)', 'back to the garage'], ['Esc (in ride)', 'pause · modes · settings']]],
    ];
    clear(this.root).append(h('div.help-card',
      h('div.picker-head', h('h2', t('Keyboard and mouse')), h('button.icon-btn', { type: 'button', 'aria-label': t('Close'), html: icon('close'), onclick: () => this.close() })),
      h('div.help-grid', rows.map(([title, list]) => h('div.help-sec', h('h4', t(title)), list.map(([k, v]) => h('div.help-row', h('span', t(v)), h('kbd', tc(k, 'key')))))))));
  }
  toggle() { this.root.classList.toggle('on'); }
  close() { this.root.classList.remove('on'); }
  get isOpen() { return this.root.classList.contains('on'); }
}
