// UI language: English lives in the code, Slovenian is a separate chunk loaded only when it is used.
// t('Start engine') looks the English text up in the loaded dictionary and falls back to the English itself,
// so a missing translation is readable instead of blank. Static HTML uses data-t (text) and data-tl (title + aria-label).
const KEY = 'tg.lang';
let dict = null, base = null;
const packs = []; // extra dictionaries of panels that load on their own
export let lang = 'en';
const listeners = new Set();

/** ?lang= wins, then the saved choice, then the browser's first language. */
export function preferredLang({ search = location.search, languages = navigator.languages, shot = false } = {}) {
  const q = new URLSearchParams(search).get('lang');
  if (q === 'sl' || q === 'en') return q;
  if (shot) return 'en';
  try { const saved = localStorage.getItem(KEY); if (saved === 'sl' || saved === 'en') return saved; } catch { /* private mode */ }
  return /^sl\b/i.test(languages?.[0] || '') ? 'sl' : 'en';
}

export function t(text, vars) {
  let s = dict?.[text] ?? text;
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]);
  return s;
}

/** One English word, two Slovenian ones: tc('Off', 'setting') looks up 'Off|setting' first, then plain 'Off'. */
export const tc = (text, context) => dict?.[`${text}|${context}`] ?? t(text);

/** Whole number with the thousands mark of the language: 1,234 / 1.234. */
export const count = (n) => Math.round(n || 0).toLocaleString(lang === 'sl' ? 'de-DE' : 'en-US'); // sl-SI leaves 1234 bare

/** Number with a fixed count of decimals: 1.50 / 1,50. */
export const dec = (n, d = 1) => (lang === 'sl' ? n.toFixed(d).replace('.', ',') : n.toFixed(d));

/** Counted noun: tn(5, 'part') → "5 parts" / "5 delov". Slovenian has four forms (1 del, 2 dela, 3 deli, 5 delov).
 *  `shown` is the number as written, when that is not plain digits. */
export function tn(n, noun, shown = n) {
  const forms = dict?.[`#${noun}`];
  const word = forms ? forms[{ one: 0, two: 1, few: 2 }[new Intl.PluralRules('sl').select(n)] ?? 3] : n === 1 ? noun : `${noun}s`;
  return `${shown} ${word}`;
}

/** Power for the reader: specs hold mechanical hp, Slovenian KM are metric (0.7355 kW). */
export const power = (hp) => (hp == null || lang !== 'sl' ? hp : hp * 0.7457 / 0.7355);

export function applyStatic(root = document) {
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll('[data-tl]')) {
    const [label, key] = el.dataset.tl.split('|');
    el.title = key ? `${t(label)} (${key})` : t(label);
    el.setAttribute('aria-label', t(label));
  }
}

async function loadPacks() {
  let got, n;
  do { // a panel may add its text while the others load
    n = packs.length;
    got = await Promise.all(packs.map((load) => load().then((m) => m.default, (e) => { console.warn('[i18n] a panel text did not load', e); return null; })));
  } while (packs.length !== n);
  if (packs.length) dict = Object.assign({}, ...got, base);
}
/** A lazily loaded panel brings its own Slovenian text: addPack(() => import('./lang-sl-shop.js')). Fetched only when it is used. */
export async function addPack(load) {
  packs.push(load);
  if (lang !== 'sl') return;
  await loadPacks();
  if (lang !== 'sl') dict = null; // switched back while it loaded
}

export async function setLang(next, { save = true } = {}) {
  if (next === 'sl') {
    try { base = (await import('./lang-sl.js')).default; dict = base; await loadPacks(); } catch (e) { console.warn('[i18n] Slovenian text did not load', e); next = 'en'; }
  }
  if (next !== 'sl') dict = null;
  lang = next;
  document.documentElement.lang = next;
  if (save) try { localStorage.setItem(KEY, next); } catch { /* private mode */ }
  applyStatic();
  for (const cb of listeners) cb(next);
}
export const onLang = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };
