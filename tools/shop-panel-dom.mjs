// Runs the custom shop panel in Node with a stand-in for the DOM and keeps every piece of HTML and text it writes, so a
// test can read all of the panel for every bike without a browser.
import { registerHooks } from 'node:module';
registerHooks({ load: (url, ctx, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx)) });

/** what the panel wrote since the last take() */
let log = [];
export const take = () => { const out = log; log = []; return out; };

class El {
  constructor() {
    this.kids = new Map(); this.dataset = {}; this.style = { setProperty() {} }; this.value = ''; this.scrollTop = 0; this.clientHeight = 500; this.open = false;
    const names = new Set(); this.classList = { add: (n) => names.add(n), remove: (n) => names.delete(n), contains: (n) => names.has(n), toggle: (n, on = !names.has(n)) => (on ? names.add(n) : names.delete(n)) };
  }
  set innerHTML(v) { this.html = v; log.push(v); }
  get innerHTML() { return this.html || ''; }
  set textContent(v) { log.push(String(v)); }
  setAttribute(k, v) { log.push(`<i ${k}="${v}"></i>`); }
  querySelector(q) { if (/\.on$|cfg-notes|\[name\]|input"?$/.test(q) && !/cfg-share|copy-url/.test(q)) return null; if (!this.kids.has(q)) this.kids.set(q, new El()); return this.kids.get(q); }
  querySelectorAll() { return []; }
  get content() { return { firstElementChild: this }; }
  appendChild(x) { return x; }
  addEventListener() {} removeEventListener() {} remove() {} contains() { return false; } closest() { return null; }
  getBoundingClientRect() { return { top: 0 }; }
}
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : /ImageData/.test(String(k)) ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}), set: () => true });
const body = new El();
globalThis.document = { body, documentElement: {}, createElement: (n) => (n === 'canvas' ? { getContext: () => ctx2d, style: {} } : new El()), querySelector: () => null, querySelectorAll: () => [] };
globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
globalThis.HTMLElement ??= El;
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

/** The text a visitor can read or hear in a piece of HTML. Catalogue text (lang="en"), codes (.cfg-mono) and links are left out. */
export function visibleText(html) {
  const out = [], bare = html.replace(/<(\w+)[^>]*(?:lang="en"|class="cfg-mono")[^>]*>.*?<\/\1>/gs, '');
  for (const m of bare.matchAll(/\s(?:title|aria-label|placeholder)="([^"]*)"/g)) out.push(m[1]);
  for (const m of bare.matchAll(/\sdata-tl?="([^"]*)"/g)) out.push({ key: m[1].split('|')[0] });
  out.push(...bare.replace(/<[^>]*>/g, '\n').split('\n'));
  return out.filter((x) => x.key || /\p{L}/u.test(x));
}
