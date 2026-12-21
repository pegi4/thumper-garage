// Bike picker, colour picker, toasts, loading veil and keyboard help overlay.
import { h, clear, icon, fmtNum } from './dom.js';
import { BIKES } from '../bikes/registry.js';
import { bikeKeyForIndex, bikeShortcutLabel } from './bike-keys.js';

export class Toasts {
  constructor(root) { this.root = root; }
  show(msg, { kind = 'info', title = null, timeout = 5000, detail = null } = {}) {
    const el = h('div.toast', { class: `toast ${kind}` },
      h('div.toast-body', title ? h('b', title) : null, h('span', msg), detail ? h('pre', detail) : null),
      h('button.icon-btn', { html: icon('close'), onclick: () => close() }));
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
    this.title = h('div.load-title');
    this.sub = h('div.load-sub');
    root.append(h('div.load-card', h('div.load-spinner', h('i'), h('i'), h('i')), this.title, this.sub));
  }
  show(title, sub = '') { this.title.textContent = title; this.sub.textContent = sub; this.root.classList.add('on'); }
  hide() { this.root.classList.remove('on'); }
}

export class BikePicker {
  /** @param {HTMLElement} root  @param {{onPick:(id:string)=>void}} cb */
  constructor(root, cb) {
    this.root = root;
    this.cb = cb;
    root.addEventListener('click', (e) => { if (e.target === root) this.close(); });
  }
  open(bikes, specsFor, currentId) {
    clear(this.root);
    const keys = bikeShortcutLabel(bikes.length);
    const cards = bikes.map((b, i) => {
      const s = specsFor(b.id);
      const e = s?.engine || {};
      const c = s?.colors?.[0];
      const travel = s?.suspension?.rear?.travel_mm;
      const stripe = c ? `linear-gradient(90deg, ${c.primary || '#888'} 0 55%, ${c.secondary || c.primary || '#666'} 55% 80%, ${c.accent || c.secondary || '#444'} 80%)` : 'linear-gradient(90deg,#555,#333)';
      return h('button.bike-card', {
        class: `bike-card${b.id === currentId ? ' current' : ''}`,
        'aria-current': b.id === currentId ? 'true' : null,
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
      h('div.bike-meta',
        h('span.bike-maker', s?.maker || b.name.split(' ')[0]),
        h('span.bike-years', shortYears(s?.years))),
      h('div.bike-title', s?.name?.replace(s?.maker || '', '').trim() || b.name.split(' ').slice(1).join(' ')),
      h('div.bike-figs',
        fig(e.displacement_cc, 'cc'), fig(e.power_hp, 'hp'), fig(e.torque_nm, 'N·m'),
        fig(s?.chassis?.wet_weight_kg ?? s?.chassis?.dry_weight_kg, 'kg')),
      h('div.bike-tags',
        e.cooling ? h('span', e.cooling) : null,
        e.starter ? h('span', e.starter) : null,
        e.valves ? h('span', `${e.valves}v`) : null,
        travel ? h('span', { title: 'Rear suspension travel' }, `${travel} mm`) : null),
      );
    });
    this.root.append(h('div.picker-card',
      h('div.picker-head', h('span.panel-title', 'Choose your thumper'), h('span.muted', `${bikes.length} bikes${keys ? ` · press ${keys}` : ''}`), h('button.icon-btn', { 'aria-label': 'Close bike picker', html: icon('close'), onclick: () => this.close() })),
      h('div.picker-grid', cards)));
    this.root.classList.add('on');
  }
  close() { this.root.classList.remove('on'); }
  get isOpen() { return this.root.classList.contains('on'); }
}

/** "1987–1989 (2KF); XT600 family…" → "1987–1989" */
export function shortYears(y) {
  if (!y) return '';
  const m = String(y).match(/\d{4}\s*[–—-]\s*(?:(?:c|ca)\.?\s*)?(?:\d{4}|\d{2}|present|now|today)|\d{4}/i);
  return m ? m[0].replace(/\s+/g, '') : String(y).slice(0, 14);
}

function fig(v, u) { return h('div.fig', h('b', v != null ? fmtNum(v, v < 100 && !Number.isInteger(v) ? 1 : 0) : '—'), h('span', u)); }

export class HelpOverlay {
  constructor(root) {
    this.root = root;
    root.addEventListener('click', (e) => { if (e.target === root) this.close(); });
    const rows = [
      ['Bikes & modes', [[bikeShortcutLabel(BIKES.length), 'switch bike'], ['B', 'bike picker'], ['G', 'garage mode'], ['E', 'exploded view'], ['R', 'ride mode'], ['C', 'configurator (paint, wheels, exhaust…)'], ['P', 'spec sheet']]],
      ['Camera', [['Drag', 'orbit'], ['Right-drag / Shift-drag', 'pan'], ['Wheel', 'zoom'], ['V / Shift-V', 'next / prev view'], ['T', 'turntable'], ['F', 'frame selected part / bike']]],
      ['Parts', [['Click', 'select'], ['Double-click', 'fly to part'], ['I', 'isolate selection'], ['Shift-I', 'isolate its group'], ['X', 'x-ray'], ['H', 'ghost / hide others'], ['Esc', 'clear selection & isolation'], ['/', 'search parts'], ['L', 'callout labels']]],
      ['Engine', [['S', 'start / stop'], ['Space (hold)', 'rev'], ['Q', 'blip'], ['A', 'exhaust A ⇄ B'], [', / .', 'slow-motion −/+'], ['[ / ]', 'explode −/+'], ['M', 'mute']]],
      ['Ride', [['W / S', 'throttle / brake (hold S stopped: back up)'], ['A D', 'steer (tap = correct, hold = turn)'], ['Space', 'rear brake · pivot turn'], ['E / Q', 'gear up / down'], ['I / K', 'body back / forward'], ['Y', 'exhaust A ⇄ B'], ['C · B (hold)', 'camera · look back'], ['R (hold: restart)', 'rolling respawn'], ['H', 'HUD game → minimal → off'], ['Esc / P', 'pause · modes · bike · settings'], ['F1', 'ride controls']]],
      ['Gamepad (ride)', [['RT / LT', 'throttle / brake'], ['Left stick', 'steer'], ['RB / LB', 'gear up / down'], ['B · X', 'rear brake · clutch'], ['Y', 'camera'], ['D-pad ↑', 'exhaust A ⇄ B'], ['D-pad ↓ (hold)', 'respawn'], ['Start', 'pause (menus: D-pad + A / B)']]],
      ['Interface', [['Tab', 'toggle side panels'], ['?', 'this help'], ['G (in ride)', 'back to the garage'], ['Esc (in ride)', 'pause · modes · settings']]],
    ];
    root.append(h('div.help-card',
      h('div.picker-head', h('span.panel-title', 'Keyboard & mouse'), h('button.icon-btn', { html: icon('close'), onclick: () => this.close() })),
      h('div.help-grid', rows.map(([t, list]) => h('div.help-sec', h('h4', t), list.map(([k, v]) => h('div.help-row', h('kbd', k), h('span', v))))))));
  }
  toggle() { this.root.classList.toggle('on'); }
  close() { this.root.classList.remove('on'); }
  get isOpen() { return this.root.classList.contains('on'); }
}
