// Tiny DOM helpers + shared UI metadata.
import { lang } from './i18n.js';
import { GROUPS } from '../core/bike-model.js';

/** h('div.cls#id', {attrs/on*}, ...children) */
export function h(sel, attrs = {}, ...children) {
  if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) { children.unshift(attrs); attrs = {}; }
  const m = sel.match(/^([a-z0-9-]*)/i);
  const el = document.createElement(m[1] || 'div');
  for (const part of sel.slice(m[1].length).match(/[.#][^.#]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

export const GROUP_META = {
  frame: { color: '#9aa7b6', short: 'Frame' },
  engine: { color: '#ff9f1c', short: 'Engine' },
  drivetrain: { color: '#ffd166', short: 'Drivetrain' },
  fuel: { color: '#ef476f', short: 'Fuel & intake' },
  exhaust: { color: '#d08a52', short: 'Exhaust' },
  cooling: { color: '#4cc9f0', short: 'Cooling & oil' },
  electrical: { color: '#f2e65a', short: 'Electrical' },
  front: { color: '#7bd389', short: 'Front susp.' },
  rear: { color: '#3fbf9f', short: 'Rear susp.' },
  wheels: { color: '#c7ccd4', short: 'Wheels' },
  brakes: { color: '#ff5d5d', short: 'Brakes' },
  controls: { color: '#a78bfa', short: 'Controls' },
  bodywork: { color: '#f472b6', short: 'Bodywork' },
  hardware: { color: '#8d99ae', short: 'Hardware' },
};
export const GROUP_KEYS = Object.keys(GROUPS);
export const groupName = (g) => GROUPS[g] || g;
export const groupColor = (g) => GROUP_META[g]?.color || '#999';

export const fmtNum = (n, d = 0) => (n == null || Number.isNaN(+n) ? '—' : (+n).toLocaleString(lang === 'sl' ? 'sl-SI' : 'en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 }));

export function icon(name) {
  const P = {
    eye: '<path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2.2"/>',
    eyeOff: '<path d="M2 2l12 12M6.6 3.2A7 7 0 0 1 8 3c4.5 0 7 5 7 5a12 12 0 0 1-2 2.6M4 4.6A12 12 0 0 0 1 8s2.5 5 7 5a7 7 0 0 0 3-.7"/>',
    target: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="1.5"/><path d="M8 0v3M8 13v3M0 8h3M13 8h3"/>',
    explode: '<path d="M8 1v4M8 11v4M1 8h4M11 8h4M3 3l2.5 2.5M10.5 10.5L13 13M13 3l-2.5 2.5M5.5 10.5L3 13"/>',
    chevron: '<path d="M5 3l5 5-5 5"/>',
    close: '<path d="M3 3l10 10M13 3L3 13"/>',
    search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
    sound: '<path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11.5 5.5a4 4 0 0 1 0 5M13.5 3.5a7 7 0 0 1 0 9"/>',
    mute: '<path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 6l4 4M15 6l-4 4"/>',
    help: '<circle cx="8" cy="8" r="6.5"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.7-.8 1.3V10"/><circle cx="8" cy="12" r=".5"/>',
    xray: '<path d="M2 5V3a1 1 0 0 1 1-1h2M11 2h2a1 1 0 0 1 1 1v2M14 11v2a1 1 0 0 1-1 1h-2M5 14H3a1 1 0 0 1-1-1v-2"/><circle cx="8" cy="8" r="2.8"/><path d="M8 6.6v2.8M6.6 8h2.8"/>',
    turntable: '<path d="M4.6 10.8C2.9 10.3 1.8 9.4 1.8 8.4c0-1.6 2.8-2.9 6.2-2.9s6.2 1.3 6.2 2.9-2.8 2.9-6.2 2.9"/><path d="M9.8 9.3l-2 2 2 2"/>',
    panel: '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M5.5 2.5v11"/>',
    specs: '<path d="M3 2h10v12H3z"/><path d="M5.5 5h5M5.5 8h5M5.5 11h3"/>',
    play: '<path d="M4 2.5l9 5.5-9 5.5z"/>',
    stop: '<rect x="4" y="4" width="8" height="8" rx="1.2" fill="currentColor"/>',
    power: '<path d="M8 1.8v5.4"/><path d="M4.6 4.2a5.2 5.2 0 1 0 6.8 0"/>',
    share: '<path d="M8 10V1.8M5.2 4.4L8 1.8l2.8 2.6"/><path d="M4.5 7H3v7h10V7h-1.5"/>',
    more: '<circle cx="3" cy="8" r=".9" fill="currentColor"/><circle cx="8" cy="8" r=".9" fill="currentColor"/><circle cx="13" cy="8" r=".9" fill="currentColor"/>',
    view: '<path d="M8 1.6l5.6 3.1v6.6L8 14.4l-5.6-3.1V4.7z"/><path d="M2.4 4.7L8 7.9l5.6-3.2M8 7.9v6.5"/>',
    tune: '<path d="M2 4.5h6M12 4.5h2M2 11.5h2M8 11.5h6"/><circle cx="10" cy="4.5" r="1.8"/><circle cx="6" cy="11.5" r="1.8"/>',
    slow: '<circle cx="8" cy="9" r="5.2"/><path d="M8 6.2V9l1.9 1.4M6.4 1.6h3.2"/>',
    together: '<path d="M1.8 8h3.7M14.2 8h-3.7M4 5.8L6.2 8 4 10.2M12 5.8L9.8 8l2.2 2.2"/>',
    globe: '<circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c2 1.9 2.8 4 2.8 6.2S10 12.3 8 14.2C6 12.3 5.2 10.2 5.2 8S6 3.7 8 1.8"/>',
    garage: '<path d="M1.8 7L8 2.5 14.2 7v6.5H1.8z"/><path d="M4.5 13.5V8.8h7v4.7M4.5 11.1h7"/>',
    wrench: '<path d="M13.6 4.7l-2.2 2.1-2.1-.5-.5-2.1 2.1-2.2a3.6 3.6 0 0 0-4.7 4.5L2 10.7a1.8 1.8 0 0 0 2.6 2.6l4.3-4.2a3.6 3.6 0 0 0 4.7-4.4z"/>',
    moto: '<circle cx="3.4" cy="10.8" r="2.3"/><circle cx="12.6" cy="10.8" r="2.3"/><path d="M3.4 10.8l2.4-3.6h4.6l2.2 3.6M10.4 7.2L9.3 4.4h2.2M3.6 6.3h2.7l1.7 3.9h2.2"/>',
    bolt: '<path d="M9 1L3 9h4l-1 6 6-8H8z"/>',
    camera: '<path d="M2 5h3l1.5-2h3L11 5h3v8H2z"/><circle cx="8" cy="9" r="2.5"/>',
    isolate: '<circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r="6.5" stroke-dasharray="2 2"/>',
    layers: '<path d="M8 2l6 3-6 3-6-3z"/><path d="M2 8l6 3 6-3M2 11l6 3 6-3"/>',
    label: '<path d="M2 3h7l5 5-5 5H2z"/><circle cx="5" cy="8" r="1"/>',
    reset: '<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9"/><path d="M2 2v3.5h3.5"/>',
    gauge: '<path d="M2 11a6 6 0 1 1 12 0"/><path d="M8 11l3-4"/>',
  };
  return `<svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
}

export function iconEl(name, cls = '') {
  const s = document.createElement('span');
  s.className = `ico-wrap ${cls}`;
  s.innerHTML = icon(name);
  return s;
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
