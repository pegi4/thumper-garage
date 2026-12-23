// The custom shop in Slovenian: renders every tab of the panel for every bike, colour, pipe, tyre and part, and fails on
// any text that did not come out of the dictionary. A new option therefore needs a translation in src/ui/lang-sl-shop.js,
// or a line in tools/i18n-shop-keep.json when it is a name that stays as it is (makers, products, colour codes).
// Part of tools/i18n-test.mjs; on its own: node tools/i18n-shop-test.mjs [--list]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { take, visibleText } from './shop-panel-dom.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const base = (await import('../src/ui/lang-sl.js')).default, pack = (await import('../src/ui/lang-sl-shop.js')).default;
const keep = JSON.parse(read('tools/i18n-shop-keep.json')), original = { ...pack };
// every translation gets a mark, so whatever comes out unmarked was never looked up or never translated
for (const dict of [base, pack]) for (const k in dict) if (typeof dict[k] === 'string') dict[k] = `⟦${dict[k]}⟧`;
for (const k of keep) pack[k] = `⟦${k}⟧`;
const { setLang } = await import('../src/ui/i18n.js');
const { ConfiguratorPanel, noteText, textReady } = await import('../src/ui/configurator.js');
const { SPECS } = await import('../src/data/specs.js');
const { loadShop } = await import('../src/config/shop.js'); await loadShop();
const { CONFIG_BIKES, buildOptions, stockConfig } = await import('../src/config/options.js');
const { normalizeConfig, encodeConfig, saveBuild } = await import('../src/config/state.js');
const { buildStats } = await import('../src/config/stats.js');
const { zonesOf, GRAPHICS } = await import('../src/config/custom.js');
await setLang('sl'); await textReady;

const OWN = /^(?:[\s\d.,:;+±−–—≈×·/#%()°ØA⇄B]|kg|mm|dB|L|OEM|[a-z0-9]*\d[a-z0-9_]*-stock)*$/;
// counted nouns are translated by form, not marked: "4 diski", "12 diskov"
const COUNTED = new RegExp(`(?<![\\p{L}\\d])\\d+ (?:${Object.entries(base).filter(([k]) => k[0] === '#').flatMap(([, f]) => f).join('|')})(?!\\p{L})`, 'gu');
const NAME = 'Zzz', left = new Map();
const scan = (where) => {
  for (const html of take()) for (let s of visibleText(html)) {
    if (s.key) { if (!(s.key in base) && !(s.key in pack)) left.set(s.key, where); continue; }
    s = s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
    const whole = s; for (let was; was !== s;) { was = s; s = s.replace(/⟦[^⟦⟧]*⟧/g, ' '); }
    // a note with a link in it comes out in pieces: the mark opens in one and closes in another
    s = s.replace(/⟦[^⟦⟧]*$/, ' ').replace(/^[^⟦⟧]*⟧/, ' ');
    // file names, colour values, part numbers, tyre sizes, the key of a button the name of the saved build, its bike and its date
    for (const re of [COUNTED, /^\w+ · \d{4}-\d\d-\d\d$/, /research\/\S+\.json/g, /#[0-9a-f]{6}/g, /\(?\b\d+(?:[./]\d+)?(?:-| ZR)\d\d (?:M\/C )?\(?\d\d[A-Z]\)?(?: TL)?/g, /\bMT(?=\d\.\d\d)/g,
      /\b(?=[0-9A-Z-]*\d)[0-9A-Z]+(?:-[0-9A-Z]+)+\b/g, /\b(?=[0-9A-Z]*\d{5})[0-9A-Z]{8,}\b/g, /\([A-Z]\)/g, NAME]) s = s.replace(re, '');
    if (!OWN.test(s) && !keep.includes(whole) && !left.has(whole)) left.set(whole, where);
  }
};

for (const bike of CONFIG_BIKES) {
  const specs = SPECS[bike], o = buildOptions(bike, specs), st = stockConfig(bike), listeners = [];
  const ctl = { options: o, notes: [], ab: { A: o.exhaust[0].id, B: null, active: 'A' }, soundStatus: { ok: true }, on: () => () => {}, canUndo: () => false, canRedo: () => false,
    encode: (c) => encodeConfig(normalizeConfig(c ? { ...st, ...c, acc: { ...st.acc, ...c.acc } } : ctl.config, specs)), normalize: (c) => normalizeConfig({ ...c, bike }, specs), stats: () => buildStats(ctl.config, specs) };
  const set = (patch = {}) => { ctl.config = normalizeConfig({ ...st, ...patch, acc: { ...st.acc, ...patch.acc } }, specs); };
  set(); saveBuild(NAME, ctl.config);
  const panel = new ConfiguratorPanel(ctl, { button: bike === CONFIG_BIKES[0] ? undefined : false, app: { specs: { ...specs, name: '7' }, engine: { running: false } } });
  clearInterval(panel._engT);
  panel.el.classList.add('open'); panel.el.querySelector('.cfg-statx').hidden = false;
  const show = async (tab, what) => {
    panel.tab = tab; panel.render();
    // the parts list and the colour codes arrive later
    if (tab === 'parts' || tab === 'paint') for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, i ? 1 : 0));
    scan(`${bike} · ${tab} · ${what}`);
  };
  const zones = Object.keys(zonesOf(bike)).filter((z) => z.length === 1), custom = { ...Object.fromEntries(zones.map((z, i) => [z, { c: 'c4161c', f: i }])), g: { id: 'retro', c: 'f4f3ee', d: '101113' }, n: '46', r: '46' };
  for (const p of o.paint) { set({ paint: p.index }); await show('paint', p.label); await show('parts', p.label); }
  for (const z of zones) { set({ custom }); panel.zone = z; await show('paint', `zone ${z}`); }
  for (const g of GRAPHICS) { set({ custom: { ...custom, g: { ...custom.g, id: g.id } } }); await show('parts', g.id); }
  for (const x of o.exhaust) { set({ exhaust: x.id }); await show('exhaust', x.id); await show('parts', x.id); }
  for (const x of o.intake) { set({ intake: x.id }); await show('intake', x.id); await show('parts', x.id); }
  for (const x of o.rims) { set({ rims: x.id }); await show('wheels', x.id); await show('parts', x.id); }
  for (const x of o.tyres) { set({ tyres: x.id }); await show('wheels', x.id); await show('parts', x.id); }
  // one group at a time would be a long walk: put the i-th choice of every group on together (the links between groups are kept)
  for (let i = 0; i < Math.max(...o.accessories.map((g) => g.choices.length)); i++) {
    set(); ctl.config = { ...ctl.config, acc: Object.fromEntries(o.accessories.map((g) => [g.id, g.choices[Math.min(i, g.choices.length - 1)].id])) };
    for (const tab of ['acc', 'wheels', 'parts']) await show(tab, `choices ${i}`);
  }
  await show('builds', 'builds');
  panel.dispose();
}

test('every text in the shop panel is translated', () => {
  if (process.argv.includes('--list')) console.log(JSON.stringify([...left.keys()], null, 0));
  const bad = [...left].map(([s, where]) => `${s}   (${where})`);
  assert.equal(bad.length, 0, `${bad.length} untranslated:\n${bad.slice(0, 40).join('\n')}`);
});

test('messages, and notes from the fitters, are translated', () => {
  const missing = new Set(), need = (s) => { if (!(s in base) && !(s in pack)) missing.add(s); };
  const src = read('src/ui/configurator.js') + read('src/config/parts-list.js') + read('src/config/stats.js') + read('src/config/presets.js');
  for (const m of src.matchAll(/\b[tT]\((?=['"])(['"])((?:\\.|(?!\1).)*)\1/g)) need(m[2].replace(/\\(.)/g, '$1'));
  for (const m of src.matchAll(/\b[tT]\([^'"\n]*\? '([^']+)' : '([^']+)'/g)) { need(m[1]); need(m[2]); }
  assert.deepEqual([...missing], []);
  assert.doesNotMatch(read('src/ui/configurator.js'), /toast\(['"`]/, 'a toast goes through t()');
  const files = ['src/config/index.js', 'src/config/slots.js', 'src/config/shop-fit.js', 'src/core/aftermarket/exhaust.js', ...['vit401g1/workshop', 'vit401g2/workshop', 'fz6/workshop', 'sm610/workshop', 'sx125/workshop', 'f900xr/workshop', 'xt600/slots', 'nx650/slots', 'xr650l/slots', 'dr650se/slots'].map((f) => `src/bikes/${f}.js`)];
  const notes = files.flatMap((f) => [...read(f).matchAll(/(?:notes\.push\(|\.note\(|notes = \[|notes: \[|const note = |reason: )(['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\(.)/g, '$1')));
  assert.ok(notes.length > 20, `${notes.length} notes found`);
  const english = notes.map((n) => n.replace(/\$\{retained\}/, 'stock E5 3D exhaust retained: complete pipe').replace(/\$\{\(?(?:r\.clearance|Math)[^}]*\}/g, '3').replace(/\$\{r\.travel.*/, ' at full rear travel').replace(/\$\{[^}]*\}/g, NAME))
    .filter((n) => !noteText(n).startsWith('⟦'));
  assert.deepEqual(english, []);
});

test('the shop dictionary does not redefine or repeat the main one', () => {
  assert.deepEqual(Object.keys(original).filter((k) => k in base), []);
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [en, si] of Object.entries(original)) { assert.ok(si && !/\s$/.test(si), en); assert.equal(holes(si), holes(en), en); }
  assert.deepEqual(keep.filter((k) => k in original), [], 'kept or translated, not both');
});
