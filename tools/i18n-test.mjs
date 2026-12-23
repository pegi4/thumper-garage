// Every English UI string must have a Slovenian counterpart, and the part notes must cover (nearly) every part.
// Reads the sources as text, so it needs neither a browser nor a bike model.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sl from '../src/ui/lang-sl.js';
import { DETAILS } from '../src/ui/inspector.js';
import { explainPart, partAlias } from '../src/ui/part-glossary.js';
import './i18n-shop-test.mjs'; // the custom shop: a new option, note or button without Slovenian text fails there

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const files = ['main.js', 'audio/clip.js', ...['engine', 'sound-panel', 'spec-sheet', 'overlays', 'inspector', 'part-tree', 'garage-touch', 'share', 'drawing-sheet'].map((f) => `ui/${f}.js`)];

test('every t() string and every data-t in index.html has Slovenian text', () => {
  const missing = new Set();
  const need = (s) => { if (!(s in sl)) missing.add(s); };
  for (const file of files) {
    const src = read(`src/${file}`);
    for (const m of src.matchAll(/\bt\((?=['"])(['"])((?:\\.|(?!\1).)*)\1/g)) need(m[2].replace(/\\(.)/g, '$1'));
    for (const m of src.matchAll(/\bt\([^()]*\? (['"])([^'"]+)\1 : (['"])([^'"]+)\3\)/g)) { need(m[2]); need(m[4]); }
  }
  const html = read('index.html');
  for (const m of html.matchAll(/data-tl?="([^"]+)"/g)) need(m[1].split('|')[0]);
  assert.deepEqual([...missing], []);
});

// ── the ride ──
const RIDE = ['game', 'hud', 'ride-ui', 'ride', 'touch', 'menu', 'world'];
/** Source without comments and the injected stylesheets. */
const code = (path) => read(path).replace(/const CSS = `[^`]*`;/, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '');
/** The arguments of every call of `fn`, found by counting brackets. */
function calls(src, fn) {
  const out = [];
  for (const m of src.matchAll(new RegExp(`(?<![\\w.$])${fn}\\(`, 'g'))) {
    let i = m.index + m[0].length, depth = 1;
    while (depth && i < src.length) { if (src[i] === '(') depth++; else if (src[i] === ')') depth--; i++; }
    out.push(src.slice(m.index + m[0].length, i - 1));
  }
  return out;
}

test('messages while riding have Slovenian text', async () => {
  const need = new Set();
  for (const f of RIDE) {
    const src = code(`src/sim/${f}.js`);
    // every branch of say(a ? 'x' : 'y') and tc('word', 'context'); a comparison in it is not text
    for (const args of calls(src, 'say')) for (const m of args.replace(/[!=]== '[^']*'/g, '').replace(/\{[^{}]*\}\s*$/, '').matchAll(/(?<=^|[?:|] ?|\(|, )'((?=[^']*[A-Za-z])(?:\\.|[^'\\])+)'/g)) need.add(m[1]);
    for (const args of calls(src, 'tc')) { const [, word, context] = args.match(/^'([^']+)', '([^']+)'$/) || []; if (word) need.add(`${word}|${context}`); }
    for (const args of calls(src, 'tn')) need.add(`#${args.match(/'(\w+)'/)[1]}`);
  }
  for (const medal of ['Gold', 'Silver', 'Bronze']) need.add(`${medal}|medal`);
  assert.ok(need.size > 150, 'found the messages');
  // names that reach say() through a variable
  const { goalsFor } = await import('../src/sim/goals.js');
  const { GAME_MODES } = await import('../src/sim/game.js');
  const { CAM_LABELS } = await import('../src/sim/camera.js');
  const { SURFACES } = await import('../src/sim/physics.js');
  const { CONTROLS_HELP } = await import('../src/sim/input.js');
  for (const hp of [2, 15, 60]) for (const abs of [false, true]) for (const g of goalsFor({ engine: { power_hp: hp }, brakes: { abs } })) { need.add(g.name); need.add(g.desc); }
  for (const m of Object.values(GAME_MODES)) { need.add(m.name); need.add(m.short); }
  for (const c of Object.values(CAM_LABELS)) { need.add(c); need.add(c.replace(/ cam$/, '')); }
  for (const s of Object.values(SURFACES)) need.add(`${s.label}|ground`);
  for (const [, v] of CONTROLS_HELP) need.add(v);
  const touch = read('src/sim/touch.js').split("group('ride-actions'")[1].split('const clutch =')[0];
  for (const m of touch.matchAll(/\['\w+', '([^']+)', '([^']+)'/g)) { need.add(m[2]); if (/\w/.test(m[1])) need.add(m[1]); }
  for (const f of ['physics', 'bike/arcade']) for (const m of read(`src/sim/${f}.js`).matchAll(/_crash\('([^']+)'\)/g)) need.add(m[1]);
  for (const m of read('src/sim/onboarding.js').matchAll(/(?:_hint\('\w+', dev|=> \['\w+', dev), '([^']+)', '([^']+)'/g)) { need.add(m[1]); need.add(m[2]); }
  for (const m of read('src/sim/track.js').split('mx = {')[0].matchAll(/^ {2}\w+: \{ name: '([^']+)', kind:/gm)) need.add(m[1]);
  assert.deepEqual([...need].filter((s) => !(s in sl)), []);
});

test('a ride string that skips the translation fails here', () => {
  // text handed straight to something the rider can see, instead of through say() / tc() / tn()
  const text = String.raw`(?:'(?:\\.|[^'\\\n])*[A-Za-z]{2}(?:\\.|[^'\\\n])*'|\x60[^\x60]*\x60)`;
  const sinks = [
    String.raw`\.(?:textContent|innerHTML|title|placeholder)\s*=[^;=\n]*?(${text})`, String.raw`\b(?:fillText|toast|popup)\??\.?\((?:[^,;]*? \? )?(${text})`,
    String.raw`\bel\([^,;]+, [^,;]+, [^,;]+, (?:[^;]*? \? )?(${text})`, String.raw`\b(?:_item\([^;]*?\bname|_item\([^;]*?\bdesc|emit\('(?:popup|trick)', \{ text|setText\([^,]+,): (${text})`,
    String.raw`setAttribute\('aria-label', (${text})`, String.raw`\btr\((${text})`, String.raw`\bdraw\(\w+, (${text})`,
  ].map((s) => new RegExp(s, 'g'));
  const plain = (lit) => /[A-Za-z]{2}/.test(lit.slice(1, -1).replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '').replace(/<[^>]*>/g, '').replace(/\b(?:km\/h|km|mph|mi|yd)\b/gi, ''));
  const scan = (src) => { const bad = []; for (const re of sinks) for (const m of src.matchAll(re)) if (plain(m[1]) && (m[0].slice(0, -m[1].length).match(/'/g) || []).length % 2 === 0 && !/(?:say|tc|tn|keys)\((?:[^()]*, )?$|^el\(.*\), $/.test(m[0].slice(0, -m[1].length)) && !/[!=]== $/.test(m[0].slice(0, -m[1].length))) bad.push(m[1]); return bad; };
  // the scan itself: these must be caught, these must pass
  for (const s of ["this.hud?.toast('Tyres cold');", "hud.popup(`${n} flips`, '');", "x.textContent = 'Gone';", "g.fillText('FUEL', 1, 2);", "el('div', 'kick', c, 'Paused');", "this._item(row, { icon: '⚙', name: 'Settings', cls });", "tr('Gold', 1);"]) assert.equal(scan(s).length, 1, s);
  for (const s of ["hud.toast(say('Tyres cold'));", "x.textContent = say('Gone');", "g.fillText(say('FUEL'), 1, 2);", "el('div', 'kick', c, say('Paused'));", "g.fillText('N', 1, 2);", 'el(\'div\', `pop pk-${k}`, c, m.text);']) assert.deepEqual(scan(s), [], s);
  for (const f of RIDE) assert.deepEqual(scan(code(`src/sim/${f}.js`)), [], `src/sim/${f}.js`);
});

// ── drawn for real, on a DOM just big enough: whatever reads the same in both languages was never translated ──
const drawn = []; // canvas text since the last look
class El {
  constructor(tag) { Object.assign(this, { tagName: tag.toUpperCase(), children: [], dataset: {}, attrs: {}, hidden: false, own: '', names: new Set(), parentElement: null }); this.style = { setProperty() {}, removeProperty() {} }; }
  appendChild(c) { this.children.push(c); c.parentElement = this; return c; }
  append(...cs) { for (const c of cs) this.appendChild(c); }
  replaceChildren() { this.children = []; this.own = ''; }
  remove() {} addEventListener() {} removeAttribute() {}
  setAttribute(k, v) { this.attrs[k] = v; }
  get firstChild() { return this.children[0] || (this.children[0] = new El('i')); }
  get className() { return [...this.names].join(' '); }
  set className(v) { this.names = new Set(v.split(/\s+/)); }
  get classList() { const n = this.names; return { add: (...c) => c.forEach((x) => n.add(x)), remove: (...c) => c.forEach((x) => n.delete(x)), contains: (x) => n.has(x), toggle: (x, on = !n.has(x)) => (on ? n.add(x) : n.delete(x)) }; }
  get textContent() { return this.own; }
  set textContent(v) { this.own = String(v); this.children = []; }
  set innerHTML(v) { this.textContent = v; }
  get all() { return this.children.flatMap((c) => [c, ...c.all]); }
  querySelectorAll(q) { const m = /^\[data-action=(\w+)\]$/; const parts = q.split(', '); return this.all.filter((e) => parts.some((p) => (p[0] === '.' ? e.names.has(p.slice(1)) : p === 'button' ? e.tagName === 'BUTTON' : e.dataset.action === m.exec(p.replaceAll('"', ''))?.[1]))); }
  querySelector(q) { return this.querySelectorAll(q)[0]; }
  getContext() { return new Proxy({}, { get: (o, k) => o[k] ?? (k === 'fillText' ? (s) => drawn.push(String(s)) : k === 'measureText' ? () => ({ width: 9 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }); }
}
/** Everything readable under an element, one entry per text; key caps left out. */
const texts = (root) => root.all.filter((e) => e.tagName !== 'KBD' && !e.names.has('bike') && e.own).map((e) => e.own.replace(/<kbd>.*?<\/kbd>/g, '').replace(/<[^>]+>/g, ' ').trim())
  .concat(root.all.flatMap((e) => [e.attrs['aria-label'], e.dataset.rear, e.dataset.fwd, e.dataset.back].filter(Boolean)));
// i18n-shop-test marks every translation with ⟦ ⟧ (counted nouns excepted): a word outside the marks was never translated
const counted = Object.entries(sl).filter(([k]) => k[0] === '#').flatMap(([, f]) => f).join('|');
const english = (s) => { for (let was; was !== s;) { was = s; s = s.replace(/⟦[^⟦⟧]*⟧/g, ' '); } return /[A-Za-z]{2}/.test(s.replace(new RegExp(`\\d (?:${counted})(?!\\p{L})`, 'gu'), '').replace(/◀ .* ▶|Bike X|Honda XR650R|\b(?:km\/h|mph|k?m|mi)\b/gi, '')); };

test('menu, dashboard and touch buttons are all Slovenian after a language change, and switch back', async () => {
  globalThis.window = { devicePixelRatio: 1, matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} };
  globalThis.document = { body: new El('body'), head: new El('head'), documentElement: {}, createElement: (t) => new El(t), getElementById: () => null, querySelectorAll: () => [], addEventListener() {} };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const { setLang } = await import('../src/ui/i18n.js');
  const { RideMenu } = await import('../src/sim/menu.js');
  const { RideHud } = await import('../src/sim/hud.js');
  const { GoalBook } = await import('../src/sim/goals.js');
  const { attachTouch } = await import('../src/sim/touch.js');
  const views = [];
  await setLang('en', { save: false });
  /** Shows `paint` in English, switches, and compares text by text. */
  const compare = async (name, root, relabel, extra = () => []) => {
    const look = () => [...texts(root), ...extra()];
    const en = look();
    await setLang('sl', { save: false }); relabel();
    const si = look();
    assert.equal(si.length, en.length, `${name}: the same texts`);
    assert.deepEqual(si.filter(english), [], `${name}: still English`);
    await setLang('en', { save: false }); relabel();
    assert.deepEqual(look(), en, `${name}: back to English`);
    views.push(si.length);
  };

  for (const device of ['kb', 'pad', 'touch']) for (const hp of [2, 15, 60]) {
    const root = new El('div');
    const settings = { assist: 'sport', gearbox: 'auto', autoClutch: true, camera: 'chase', hud: 'game', units: 'kmh', volume: 1, speaker: 'phone', laps: 3, ghost: true, showControls: true };
    const book = new GoalBook({ specs: { engine: { power_hp: hp } } });
    const menu = new RideMenu(root, { bikeName: 'Bike X', settings, device: () => device, goals: () => book, bestFor: () => ({ text: '1:02.00', medal: 'gold' }), exhaust() {}, exhaustLabel: () => '—', cameraLabels: { chase: 'Chase cam', helmet: 'Helmet cam', trackside: 'Cinematic cam', orbit: 'Free orbit' } });
    const cards = { entry: () => menu.showMain(), pause: () => menu.showMain({ pause: true, current: 'free' }), 'pause, timed': () => menu.showMain({ pause: true, current: 'trial' }), settings: () => menu.showSettings(() => {}), goals: () => menu.showGoals(() => {}) };
    for (const [mode, medal] of [['trial', 'gold'], ['mx', 'silver'], ['climb', 'bronze'], ['stunt', null]]) cards[`results ${mode}`] = () => menu.showResults({ mode, medal, kind: mode === 'stunt' ? 'score' : 'time', value: 1234, best: 1234, newBest: true, laps: [{ lap: 1, time: 60 }], targets: { gold: 2000, silver: 1500, bronze: 1000 }, crashes: 1, respawns: 2, tricks: 3 }, {});
    for (const [name, open] of Object.entries(cards)) { open(); await compare(`${name} (${device})`, root, () => menu.relabel()); }
  }

  const { SURFACES } = await import('../src/sim/physics.js');
  for (const id of ['dr650se', 'xr650r', 'sm610']) for (const level of ['game', 'sim']) {
    const root = new El('div');
    const hud = new RideHud(root, { specs: { id, name: 'Bike X' }, model: {}, world: {}, engine: { p: { redline: 6500, limiter: 7000 } } });
    hud.setLevel(level);
    const base = { speed: 10, rpm: 3000, gear: 2, gears: 5, trip: 1200, running: true, surface: 'dirt', cam: 'chase', gearbox: 'manual', device: 'kb', time: 5, throttle: 0, frontBrake: 0, rearBrake: 0, clutch: 0, exhaust: '—', phys: { pos: { x: 0, z: 0 }, yaw: 0 }, force: true };
    const states = [...['kb', 'pad', 'touch'].map((device) => ({ device, rpm: 6900 })), { autoShift: true }, { running: false }, { running: false, device: 'pad' }, { running: false, starting: true }, { crashed: true, crashReason: 'Over the bars' }, ...Object.keys(SURFACES).map((surface) => ({ surface })),
      ...['trial', 'climb', 'stunt'].map((mode) => ({ game: { mode, name: 'TIME TRIAL', phase: 'running', lap: 1, laps: 3, lapTime: 9, time: 9, score: 1500, best: 1700, mult: 1, climb: { rise: 40 }, next: { position: { x: 9, z: 0 }, index: 0, total: 3, dist: 40 } } }))];
    for (const over of states) {
      // the gauge must redraw by itself: relabel() and one normal frame, nothing else changed
      const frame = () => { drawn.length = 0; hud.update(0.05, { ...base, ...over }); return [...drawn]; };
      hud.showHint({ id: `air${JSON.stringify(over)}`, device: over.device === 'pad' ? 'pad' : 'kb', keys: ['Space'], text: 'Lean back in the air', sub: 'hold to lift the front for the landing' });
      frame(); hud._blink = 0; hud._surfT = 75; hud.relabel();
      let canvas = frame();
      await compare(`${id} ${level} ${JSON.stringify(over)}`, root, () => { hud._blink = 0; hud._surfT = 75; hud.relabel(); canvas = frame(); }, () => canvas);
      assert.ok(canvas.length > 3, 'the gauge was drawn');
    }
  }
  const pad = new El('div'), touch = attachTouch(pad, { events: [], touch: new Set() });
  await compare('touch buttons', pad, () => touch.relabel());
  assert.ok(views.length > 100 && Math.max(...views) > 40, 'looked at real cards');
});

test('counted words and numbers', async () => {
  const { setLang, tn, tc, count } = await import('../src/ui/i18n.js');
  await setLang('en', { save: false });
  assert.deepEqual([1, 2, 1234].map((n) => tn(n, 'pt', count(n))), ['1 pt', '2 pts', '1,234 pts']);
  assert.equal(tc('Off', 'setting'), 'Off');
  await setLang('sl', { save: false });
  assert.deepEqual([1, 2, 3, 5, 101, 1234].map((n) => tn(n, 'pt', count(n))), ['1 točka', '2 točki', '3 točke', '5 točk', '101 točka', '1.234 točk']);
  assert.equal(tc('Off', 'setting'), sl['Off|setting']); assert.equal(tc('Off', 'elsewhere'), sl.Off);
  await setLang('en', { save: false });
});

test('text reached through tables is translated too', () => {
  const table = (src, from) => [...src.split(from)[1].split('\n};')[0].matchAll(/(?:short|:) ?:? '([A-Z][^']+)'/g)].map((m) => m[1]);
  const names = [...table(read('src/ui/dom.js'), 'GROUP_META = {'), ...table(read('src/core/bike-model.js'), 'GROUPS = {'),
    ...[...read('src/ui/strip-down.js').matchAll(/(?:name|text): '([^']+)'/g)].map((m) => m[1])];
  assert.ok(names.length > 35, 'found the group and layer names');
  assert.deepEqual(names.filter((s) => !(s in sl)), []);
  const help = read('src/ui/overlays.js').split('class HelpOverlay')[1];
  const rows = [...help.matchAll(/\['[^']+', '([^']+)'\]|\[bikeShortcutLabel\(BIKES\.length\), '([^']+)'\]/g)].map((m) => m[1] || m[2]);
  assert.ok(rows.length > 40, 'found the shortcut rows');
  assert.deepEqual(rows.filter((s) => !(s in sl)), []);
  const words = [...help.matchAll(/\['([^']+)', '[^']+'\]/g)].map((m) => m[1]).filter((k) => /[a-z]{3}/.test(k) && !/^(?:Esc|Shift-\w|V \/ Shift-V|Esc \/ P|Tab|Start)$/.test(k)); // the words on the keys
  assert.ok(words.length > 12, 'found the key names');
  assert.deepEqual(words.filter((s) => !(s in sl)), []);
  const labels = read('src/ui/spec-sheet.js').match(/const LABELS = \{([\s\S]*?)\n\};/)[1];
  assert.deepEqual([...labels.matchAll(/: '([^']+)'/g)].map((m) => m[1]).filter((s) => !(s in sl)), []);
  assert.deepEqual(Object.values(DETAILS).filter((s) => !(s in sl)), []);
});

test('recorder, drawing sheet and sound fallback', async () => {
  const need = (list, least) => { assert.ok(list.length >= least, `found ${list.length}`); assert.deepEqual(list.filter((s) => !(s in sl)), []); };
  const grab = (path, re) => [...read(path).matchAll(re)].map((m) => m[1]);
  need(grab('src/audio/clip.js', /(?:say\(\w+, |finish\((?:session|take), |message = |UNAVAILABLE = )'([^']+)'/g), 14);
  need([...grab('src/ui/drawing-sheet.js', /\bt\(side \+ '( elevation)'/g)].flatMap((s) => [`right${s}`, `left${s}`]), 4);
  need(grab('src/data/measurement-sources.js', /^ {2}\w+: '([^']+)',$/gm).concat('No reference').map((s) => `${s}|source`), 9);
  // the number in a reason is a placeholder, and an unknown reason comes through as it is
  const { reasonText } = await import('../src/ui/sound-hub.js');
  const { setLang } = await import('../src/ui/i18n.js');
  const why = grab('src/ui/sound-hub.js', /(?:return |_fallback\(|\? )['`]((?:physical|no Audio|AudioWorklet|low-end|audio CPU)[^'`]+)['`]/g).map((s) => s.replace(/\$\{(?:[^{}])*\}/, '4'));
  assert.equal(why.length, 7);
  await setLang('en', { save: false });
  for (const s of why) assert.equal(reasonText(s), s);
  await setLang('sl', { save: false });
  for (const s of why) assert.notEqual(reasonText(s), s, s);
  assert.equal(reasonText('Failed at 12'), 'Failed at 12');
  await setLang('en', { save: false });
});

test('no text is listed twice', () => {
  const keys = [...read('src/ui/lang-sl.js').matchAll(/(?:^ {2}|, )(?:'((?:\\.|[^'\\])+)'|([A-Za-z]\w*)): (?=['\[])/gm)].map((m) => m[1] || m[2]);
  assert.ok(keys.length > 700, 'found the entries');
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

test('placeholders survive translation', () => {
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [en, text] of Object.entries(sl)) if (typeof text === 'string') assert.equal(holes(text), holes(en), en);
  for (const [key, forms] of Object.entries(sl)) if (key[0] === '#') assert.equal(new Set(forms).size, 4, key);
  // one English word, two meanings: the command on a button and the noun on a card are separate keys
  assert.notEqual(sl['Kick starter'], sl['Kick start']); assert.notEqual(sl['Piston stroke'], sl.Stroke);
});

test('part notes pick the right kind of part', () => {
  const kinds = {
    'Piston': 'Piston', 'Piston rings': 'Piston rings', 'Gudgeon pin': 'Piston pin', 'Connecting rod': 'Connecting rod', 'Crankshaft': 'Crankshaft',
    'Cylinder head': 'Cylinder head', 'Cylinder barrel': 'Cylinder', 'Front brake master cylinder': 'Brake control', 'Steering head tube': 'Steering head',
    'Mainshaft gear 3': 'Gear', 'Clutch lever': 'Clutch control', 'Four-spring wet clutch': 'Clutch', 'Countershaft sprocket': 'Front sprocket', 'Rear sprocket': 'Rear sprocket',
    'Twist grip': 'Throttle', 'Left grip': 'Grip', 'Tail / brake light': 'Tail section', 'Spark plug': 'Spark plug', 'Rear brake pads': 'Brake pads', 'Passenger pad': 'Seat',
    'Pro-Link rocker arm': 'Suspension linkage', 'Rocker arm, intake left': 'Rocker', 'Front valve': 'Tyre valve', 'Intake valve (left)': 'Intake valve',
    'Upper crankcase and mounts': 'Engine case', 'Crankcase lugs': 'Engine case', 'Front mask and stay': 'Panel', 'Crankcase drain bolt': 'Fixings',
    'Coolant impeller': '', 'Starter battery': 'Battery', 'Reed block': '', 'Tapered silencer': 'Silencer', 'Bing slide carburettor': 'Carburettor', 'Magneto flywheel': 'Flywheel and magnets',
  };
  for (const [name, kind] of Object.entries(kinds)) if (kind) assert.equal(partAlias({ id: '', name }), kind, name);
  assert.equal(explainPart({ id: 'reed_valve', name: 'Reed block' }).name, 'Reed valve');
  assert.equal(explainPart({ id: 'water_pump_rotor', name: 'Coolant impeller' }, 'sl').name, 'Vodna črpalka');
  assert.equal(explainPart({ id: 'step_mat', name: 'Step-through mat' }), null);
});
