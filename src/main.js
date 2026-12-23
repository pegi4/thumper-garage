// ─────────────────────────────────────────────────────────────────────────────
// Thumper Garage — app shell. Wires the studio viewer, bike loading, modes
// (Garage / Exploded / Ride), part picking, x-ray/isolation, engine & sound,
// UI panels, keyboard shortcuts, URL params and the screenshot report.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { prepareRide, releasePreparation } from './sim/world-jobs.js';
import { Viewer, VIEW_NAMES, boxOf } from './core/viewer.js';
import { setBikeDetail } from './core/primitives.js';
import { ExplodeController } from './core/explode.js';
import { Picker, PartStyler } from './core/picking.js';
import { GROUPS } from './core/bike-model.js';
import { BIKES, bikeById } from './bikes/registry.js';
import { bikeIndexForEvent } from './ui/bike-keys.js';
import { buildPlaceholder } from './bikes/_placeholder.js';
import { h, $, clear, icon, groupColor, GROUP_META } from './ui/dom.js';
import { PartTree } from './ui/part-tree.js';
import { Inspector } from './ui/inspector.js';
import { SpecSheet } from './ui/spec-sheet.js';
import { EngineController } from './ui/engine.js';
import { GarageTouch } from './ui/garage-touch.js';
import { StripDown, LAYERS } from './ui/strip-down.js';
import { t, tc, tn, lang, setLang, preferredLang, onLang } from './ui/i18n.js';
import { eyeParam, applyEye, shareLink } from './ui/share.js';
import { Labels } from './ui/labels.js';
import { Toasts, Loading, BikePicker, HelpOverlay, shortYears, keyFacts } from './ui/overlays.js';
import { SoundHub, reasonText } from './ui/sound-hub.js';
import { initConfigurator, loadConfiguratorPanel, decodeConfig, isStock, loadLast, configuredExhaustOutlet } from './config/index.js';

// Optional modules written by other agents — resolved lazily so a missing file never breaks the app.
const OPTIONAL = import.meta.glob(['./sim/ride.js', './forest/game.js', './sim/engine-sim.js', './audio/engine-sound.js', './audio/physical/index.js', './audio/exhausts.js', './data/specs.js']);
async function loadOptional(path) {
  const f = OPTIONAL[path];
  if (!f) return null;
  try { return await f(); } catch (e) {
    console.warn(`[app] optional module ${path} failed to load:`, e);
    optionalErrors[path] = String(e?.message || e);
    return null;
  }
}
const optionalErrors = {};

// ───────────────────────────── URL params ─────────────────────────────
const Q = new URLSearchParams(location.search);
const num = (k) => (Q.has(k) && Q.get(k) !== '' && !Number.isNaN(+Q.get(k)) ? +Q.get(k) : null);
const P = {
  bike: Q.get('bike') || null,
  mode: ['garage', 'explode', 'ride'].includes(Q.get('mode')) ? Q.get('mode') : null,
  forest: Q.get('ride') === 'forest', // ?ride=forest&bike=xr650r&mood=sun: one Ride button over the garage
  mood: ['rain', 'sun'].includes(Q.get('mood')) ? Q.get('mood') : null,
  view: Q.get('view') || null,
  explode: num('explode'),
  groups: Q.get('groups') ? Q.get('groups').split(',').map((s) => s.trim()).filter(Boolean) : null,
  part: Q.get('part') || null,
  crank: num('crank'),
  rpm: num('rpm'),
  xray: Q.get('xray') === '1' || Q.get('xray') === 'true',
  t: num('t'),
  shot: Q.get('shot') === '1',
  color: num('color'),
  ui: Q.get('ui'),
  tab: Q.get('tab'),
  layer: num('layer'),
  eye: Q.get('eye'),
  sound: ['physical', 'legacy'].includes(Q.get('sound')) ? Q.get('sound') : null, // engine-sound model (default: saved choice → physical)
};
const SHOT = P.shot;
const FLAGSHIP = 'tomos_apn6'; // what a first-time visitor sees when the link names no bike
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
await setLang(preferredLang({ shot: SHOT }), { save: false });

// ───────────────────────────── DOM / components ─────────────────────────────
const app = $('#app');
if (SHOT) app.classList.add('shot');
const savedGraphics = () => { try { return localStorage.getItem('tg.graphics'); } catch { return null; } };
const viewer = new Viewer($('#stage'), { shot: SHOT, graphics: savedGraphics() });
const explode = new ExplodeController();
const styler = new PartStyler();
const strip = new StripDown({ explode, styler });
for (const el of document.querySelectorAll('[data-ico]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.ico));
const labels = new Labels($('#overlay'));
const toasts = new Toasts($('#toasts'));
const loading = new Loading($('#loading'));
const help = new HelpOverlay($('#help'));
// picking the bike that is already loaded keeps it (and its colour scheme) instead of rebuilding it
const picker = new BikePicker($('#picker'), { onPick: (id) => { if (id !== state.bikeId) switchBike(id); } });

let SPECS_MOD = null;
const specsFor = (id) => { try { return SPECS_MOD?.specsFor?.(id) ?? SPECS_MOD?.SPECS?.[id] ?? null; } catch { return null; } };

const state = {
  bikeId: null,
  colorIndex: 0,
  mode: 'garage',
  view: 'iso',
  explodeAmount: 0.75,     // remembered explode amount for Exploded mode
  isoGroups: new Set(),
  isoParts: new Set(),
  hideOthers: false,
  xray: false,
  selected: null,
  hovered: null,
  labels: true,
  volume: 0.8,
  muted: false,
};
let model = null;
let specs = null;
let loadToken = 0;
let firstBikeLoad = null;
let buildWarnings = [];

// sound: one SoundHub (src/ui/sound-hub.js) — physical engine model by default, the classic EngineSound as
// automatic fallback. The hub exists from boot (exhaust / intake choices work before audio); its
// AudioContext is only created on a user gesture, and never in shot mode (shot=1 stays silent).
let SoundClass = null;
let sound = null;   // the SoundHub once unlocked-capable (null in shot mode)
let hub = null;     // the SoundHub (also in shot mode, for the panel's option lists)
let soundUnlocked = false;
let soundUnlocking = null;
function ensureSound() {
  if (SHOT || !hub || !SoundClass) return null;
  if (!sound) {
    sound = hub;
    sound.setVolume(state.volume);
    sound.setMuted(state.muted);
    if (state.bikeId) sound.setBike(state.bikeId, specs);
  }
  return sound;
}
async function unlockSound() {
  if (SHOT || !SoundClass) return null;
  try {
    if (!ensureSound()) return null;
    if (!soundUnlocked) {
      if (!soundUnlocking) soundUnlocking = Promise.resolve(sound.unlock()).then(() => { soundUnlocked = true; }).finally(() => { soundUnlocking = null; });
      await soundUnlocking;
    }
  } catch (e) {
    console.warn('[app] sound unlock failed', e);
    return null;
  }
  return sound;
}
const getSound = () => (soundUnlocked ? sound : null);

const engine = new EngineController({ getSound, unlockSound, getHub: () => hub, shot: SHOT, getModel: () => model, getXray: () => state.xray });
let garageTouch = null;
engine.mount($('#engine'));
engine.onEvent = (ev, msg) => {
  if (ev === 'stalled') toasts.show(msg || t('The engine stalled. Press Start again.'), { kind: 'warn', timeout: msg ? 6000 : 2500 });
  else if (ev === 'hint' && msg) toasts.show(msg, { kind: 'warn', timeout: 4000 });
};

// ───────────────────────────── panels ─────────────────────────────
const tree = new PartTree($('#tree'), {
  onSelect: (id, { fly } = {}) => { select(id); if (fly) flyToPart(id); },
  onHover: (id) => setHover(id, null, true),
  onIsolateGroup: (g, add) => isolateGroup(g, add),
  onExplodeGroup: (g, on) => { explode.setGroupEnabled(g, on); tree.setExplodeGroups(explode.enabledGroups); },
  onClearIsolation: () => clearIsolation(),
});
const inspector = new Inspector($('#inspector'), {
  onFly: (id) => flyToPart(id),
  onIsolate: (id) => isolateParts([id]),
  onIsolateGroup: (g) => isolateGroup(g, false),
  onClose: () => select(null),
});
// Import the technical sheet only when requested. A selection made while it
// downloads must never open the previous bike or keep that bike's GPU state.
let drawingDialog = null, drawingRequest = 0;
function closeDrawing() {
  drawingRequest++;
  drawingDialog?.close();
  drawingDialog = null;
}
async function showDrawing(button) {
  if (!model || !specs || state.mode === 'ride' || drawingDialog?.open) return;
  const request = ++drawingRequest;
  const target = model;
  button.setAttribute('aria-busy', 'true');
  garageTouch?.cancelHold();
  engine.setSpace(false);
  engine.setClutchKey(false);
  try {
    const { openDrawingSheet } = await import('./ui/drawing-sheet.js');
    await nextPaint();
    if (request !== drawingRequest || target !== model || !button.isConnected || state.mode === 'ride') return;
    drawingDialog = openDrawingSheet({ viewer, model, specs, styler, colorIndex: state.colorIndex,
      onClose: () => {
        if (request === drawingRequest) drawingDialog = null;
        viewer.requestShadowUpdate();
      },
    });
    // Let the browser handle Tab, Enter and Escape inside the modal without
    // sending key presses to the engine, garage or configurator.
    drawingDialog.addEventListener('keydown', event => event.stopPropagation());
  } catch (error) {
    if (request !== drawingRequest) return;
    closeDrawing();
    toasts.show(t('The drawing could not be opened. Your bike is still in the garage.'), {
      kind: 'error', title: t('Drawing unavailable'), detail: String(error?.message || error),
    });
  } finally {
    if (request === drawingRequest || !drawingDialog) button.removeAttribute('aria-busy');
  }
}
const specSheet = new SpecSheet($('#specs'), showDrawing);

// tabs: engine and sound · part · specs share one panel (right column on desktop, bottom sheet on phones)
const tabs = [...document.querySelectorAll('.tab')];
for (const b of tabs) b.addEventListener('click', () => showTab(b.dataset.tab));
$('#right .tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step || !e.target.matches('.tab')) return;
  const next = tabs[(tabs.indexOf(e.target) + step + tabs.length) % tabs.length];
  next.click(); next.focus(); e.preventDefault(); e.stopPropagation();
});
let openTab = 'engine';
function markTab(name) {
  openTab = name;
  app.dataset.tab = name;
  for (const b of tabs) { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
  for (const b of document.querySelectorAll('.tabbody')) b.classList.toggle('on', b.dataset.tab === name);
  syncPanelButtons();
}
const isShut = (side) => app.classList.contains(`${side}-collapsed`);
/** Below this width the configurator and a part card together leave a taken-apart bike no room: the newer one stays. */
const tight = window.matchMedia('(max-width: 1440px)');
function makeRoom(newer) {
  if (compact.matches || !tight.matches || state.mode !== 'explode' || !cfg?.panel?.isOpen) return;
  if (newer === 'card') cfg.toggle();
  else if (openTab === 'part' && !isShut('right')) { cardOpened = true; select(null); }
}
function syncPanelButtons() {
  $('#btn-specs').classList.toggle('on', openTab === 'specs' && !isShut('right'));
  $('#right-tab').classList.toggle('on', openTab === 'engine' && !isShut('right'));
  $('#btn-parts').classList.toggle('on', !isShut('left'));
}
function showTab(name) {
  markTab(name);
  if (isShut('right')) setCollapsed('right', false); else updateInsets();
  syncUrl();
}
/** Dock buttons open their tab, and a second press closes the panel again. */
function toggleTab(name) { if (openTab === name && !isShut('right')) setCollapsed('right', true); else showTab(name); }
$('#right-tab').addEventListener('click', () => toggleTab('engine'));

// collapse
const compact = window.matchMedia('(max-width: 1000px), (max-height: 540px)');
function setCollapsed(side, on, { save = true } = {}) {
  if (compact.matches && !on) { app.classList.add(side === 'right' ? 'left-collapsed' : 'right-collapsed'); setViews(false); }
  app.classList.toggle(`${side}-collapsed`, on);
  for (const [id, key] of [['#left', 'left'], ['#right', 'right']]) $(id).inert = isShut(key);
  syncPanelButtons();
  garageTouch?.cancelHold();
  // closing the part sheet on a phone puts the part down again
  if (side === 'right' && on && compact.matches && openTab === 'part' && state.selected) select(null);
  if (save && !SHOT && !compact.matches) try { localStorage.setItem(`tg.${side}`, on ? '1' : '0'); } catch {}
  updateInsets();
}
for (const b of document.querySelectorAll('[data-collapse]')) {
  b.addEventListener('click', () => {
    const side = b.dataset.collapse;
    setCollapsed(side, true);
    if (side === 'right' && openTab === 'part') select(null); // closing the card puts the part down
  });
}
{
  // initial panel state: the bike has the stage until someone asks for more
  let left = true, right = true;
  if (SHOT) { left = P.ui !== 'full'; right = P.ui !== 'full' && !P.part; }
  else {
    try { left = localStorage.getItem('tg.left') !== '0'; right = localStorage.getItem('tg.right') !== '0'; } catch {}
    if (innerWidth < 1100) left = true;
    if (compact.matches) left = right = true;
  }
  app.classList.toggle('left-collapsed', left);
  app.classList.toggle('right-collapsed', right);
  $('#left').inert = left; $('#right').inert = right;
  markTab('engine');
  if (P.ui === '0') app.classList.add('ui-hidden');
}

compact.addEventListener('change', () => {
  if (SHOT) return;
  for (const side of ['left', 'right']) {
    let closed = compact.matches || (side === 'left' && innerWidth < 1100);
    try { closed ||= localStorage.getItem('tg.' + side) !== '0'; } catch {}
    app.classList.toggle(side + '-collapsed', closed);
    $('#' + side).inert = closed;
  }
  setViews(false); syncPanelButtons();
  updateInsets();
});

// What the UI covers, so the camera frames the bike in the part of the stage that is left.
function updateInsets() {
  const cs = getComputedStyle(document.documentElement);
  const px = (name, fallback) => parseFloat(cs.getPropertyValue(name)) || fallback;
  const gap = px('--gap', 12), top = $('#topbar').offsetHeight || 64;
  if (app.classList.contains('ui-hidden') || state.mode === 'ride') { viewer.setSafeInsets({ left: 0, right: 0, top: 0, bottom: 0 }); return; }
  const cfgEl = cfg?.panel?.isOpen ? cfg.panel.el : null;
  let left = 0, right = 0, bottom = ($('#bottom').offsetHeight || 40) + (parseFloat(getComputedStyle($('#bottom')).bottom) || 0);
  if (compact.matches) {
    const rail = matchMedia('(max-height: 540px)').matches;
    // the open sheet (or the configurator, when it comes up from the bottom) decides how much stage is left
    const sheet = !isShut('right') ? $('#right') : !isShut('left') ? $('#left') : cfgEl;
    const box = sheet && { w: sheet.offsetWidth, h: sheet.offsetHeight, top: sheet.offsetTop };
    if (rail) {
      left = $('#modes').offsetWidth;
      right = box ? (sheet === cfgEl ? 0 : box.w) : $('#bottom .dock').offsetWidth;
      if (sheet === cfgEl && box) left = box.w + left;
      bottom = state.mode === 'explode' && !box ? innerHeight - $('#explode-bar').getBoundingClientRect().top : 0;
    } else if (box && box.w > innerWidth * 0.8) bottom = Math.max(bottom, innerHeight - box.top);
  } else {
    if (cfgEl) left = (cfgEl.offsetWidth || 400) + gap * 1.5;
    else if (!isShut('left')) left = $('#left').offsetWidth + gap * 1.5;
    if (!isShut('right')) right = $('#right').offsetWidth + gap * 1.5;
  }
  viewer.minFree = compact.matches ? { w: 200, h: 130 } : { w: 360, h: 260 }; // panels leave a small stage, and the bike moves into it
  viewer.setSafeInsets({ left, right, top, bottom });
}
window.addEventListener('resize', () => updateInsets());
new ResizeObserver(() => updateInsets()).observe($('#bottom')); // the take-apart bar wraps when a side panel narrows it

// top bar
$('#btn-xray').addEventListener('click', () => setXray(!state.xray));
$('#btn-turn').addEventListener('click', () => setTurntable(!viewer.turntable));
$('#btn-specs').addEventListener('click', () => toggleTab('specs'));
$('#btn-help').addEventListener('click', () => help.toggle());
$('#btn-lang').addEventListener('click', () => setLang(lang === 'sl' ? 'en' : 'sl'));
$('#btn-share').addEventListener('click', () => share());
const popup = (button, on) => { button.setAttribute('aria-expanded', String(on)); button.classList.toggle('on', on); };
function setViews(on) { app.classList.toggle('views-open', on); popup($('#btn-view'), on); }
function setMenu(on) { app.classList.toggle('menu-open', on); popup($('#btn-more'), on); }
$('#btn-view').addEventListener('click', () => setViews(!app.classList.contains('views-open')));
$('#btn-more').addEventListener('click', () => setMenu(!app.classList.contains('menu-open')));
window.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#menu, #btn-more')) setMenu(false);
  if (!e.target.closest('#views, #btn-view')) setViews(false);
}, true);
// bottom sheets on phones close with a pull down on their header
for (const sheet of [$('#left'), $('#right')]) {
  let y0 = null, dy = 0;
  const head = sheet.querySelector('.panel-head'), grab = sheet.querySelector('.grab');
  const down = (e) => { if (compact.matches && sheet.offsetWidth > innerWidth * 0.8) { y0 = e.clientY; dy = 0; } };
  for (const el of [head, grab]) el?.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transition = 'none'; sheet.style.translate = `0 ${dy}px`; });
  const up = () => { if (y0 == null) return; y0 = null; sheet.style.transition = ''; sheet.style.translate = ''; if (dy > 70) setCollapsed(sheet.id, true); };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
// how much work the graphics chip gets; the ride settings have the same choice
const PICTURES = [
  ['cool', 'Cool', 'Heats least. Motion is less smooth.'],
  ['balanced', 'Balanced', 'Smooth and sharp without much heat.'],
  ['best', 'Best looking', 'Full resolution and every effect. Heats more.'],
];
function renderGraphics() {
  const now = viewer.graphicsChoice;
  clear($('#graphics')).append(...PICTURES.map(([id, name]) => h('button', { type: 'button', class: `seg${id === now ? ' on' : ''}`, 'aria-pressed': String(id === now), dataset: { graphics: id }, onclick: () => { viewer.setGraphics(id); $(`#graphics [data-graphics=${id}]`).focus(); } }, t(name))));
  $('#graphics-note').textContent = t(PICTURES.find(([id]) => id === now)?.[2] || '');
}
renderGraphics();
viewer.onGraphics = (mode) => { savePref('tg.graphics', mode); renderGraphics(); };
const muteBtn = $('#btn-mute');
muteBtn.addEventListener('click', () => setMuted(!state.muted));
const savePref = (k, v) => { if (!SHOT) try { localStorage.setItem(k, String(v)); } catch {} };
$('#vol').addEventListener('input', (e) => {
  state.volume = +e.target.value; getSound()?.setVolume?.(state.volume);
  if (state.muted && state.volume > 0) setMuted(false);
  savePref('tg.volume', state.volume);
});
$('#bike-btn').addEventListener('click', () => picker.open(BIKES, specsFor, state.bikeId));
for (const b of document.querySelectorAll('#modes button[data-mode]')) b.addEventListener('click', () => {
  // on a phone the mode bar also puts away whatever sheet is up
  if (compact.matches) { if (cfg?.panel?.isOpen) cfg.toggle(); setCollapsed('left', true); setCollapsed('right', true); }
  setMode(b.dataset.mode);
});

function setMuted(m) {
  // un-muting with the slider at 0 would still be silent: bring the volume back up
  if (!m && state.muted && state.volume <= 0.001) { state.volume = 0.5; $('#vol').value = '0.5'; getSound()?.setVolume?.(state.volume); savePref('tg.volume', state.volume); }
  state.muted = m;
  savePref('tg.muted', m ? '1' : '0');
  muteBtn.innerHTML = icon(m ? 'mute' : 'sound');
  muteBtn.title = `${m ? t('Unmute') : t('Mute')} (M)`; muteBtn.setAttribute('aria-label', m ? t('Unmute') : t('Mute'));
  muteBtn.classList.toggle('on', m);
  getSound()?.setMuted?.(m);
}
function setTurntable(on) {
  viewer.setTurntable(on);
  $('#btn-turn').classList.toggle('on', viewer.turntable);
  $('#btn-turn').setAttribute('aria-pressed', String(viewer.turntable));
}

// view buttons
const VIEW_LABEL = { side: 'Right', left: 'Left', front: 'Front', rear: 'Rear', top: 'Top', iso: 'Classic', engine: 'Engine', cockpit: 'Cockpit' };
function renderViews() {
  clear($('#views')).append(...VIEW_NAMES.map((v) => h('button', { type: 'button', class: v === state.view ? 'on' : '', dataset: { view: v }, onclick: () => setView(v) }, t(VIEW_LABEL[v]))),
    h('button', { type: 'button', title: `${t('Fit to screen')} (F)`, 'aria-label': t('Fit to screen'), onclick: () => frameSelection(), html: `${icon('target')}<span>${t('Fit')}</span>` }));
}
renderViews();
function setView(v, { instant = calm.matches } = {}) {
  state.view = v;
  for (const b of document.querySelectorAll('#views button[data-view]')) b.classList.toggle('on', b.dataset.view === v);
  viewer.frameView(v, { instant });
  syncUrl();
}

// take-apart bar: the layer slider peels the bike, the spread slider sets how far parts move
const exSlider = $('#explode'), layerSlider = $('#layers');
function setSpread(v) { state.explodeAmount = Math.min(1, Math.max(0, v)); explode.set(state.explodeAmount, { instant: calm.matches }); syncUrl(); }
exSlider.addEventListener('input', () => setSpread(+exSlider.value));
explode.onChange = (v) => {
  const text = `${Math.round(v * 100)}%`;
  if ($('#explode-val').textContent !== text) $('#explode-val').textContent = text;
  if (document.activeElement !== exSlider) exSlider.value = explode.target;
};
layerSlider.addEventListener('input', () => setLayer(+layerSlider.value, { fit: false }));
layerSlider.addEventListener('change', () => setLayer(Math.round(+layerSlider.value)));
let layerFit = 0;
function setLayer(v, { instant = calm.matches, fit = true } = {}) {
  const before = strip.stop;
  strip.set(v, { instant });
  if (fit || document.activeElement !== layerSlider) layerSlider.value = v;
  renderLayers();
  updateInsets(); // the note can take another line
  // moving on past the chosen part puts it down
  const held = state.selected && model?.partById.get(state.selected);
  if (held && strip.stop !== before && strip.style(held, strip.stop) === 'hidden') select(null);
  if (instant) { strip.styleKey(); refreshStyles(); }
  if (fit || strip.stop !== before) { clearTimeout(layerFit); if (instant) fitLayers(true); else layerFit = setTimeout(fitLayers, 60); }
  if (strip.stop !== before) labels.clear();
  syncUrl();
}
/** Everything back on the bike, at once. Part styles follow the slider, so they are refreshed with it. */
function putTogether() {
  strip.set(0, { instant: true }); strip.styleKey();
  layerSlider.value = 0;
  refreshStyles();
}
function renderLayers() {
  const n = strip.stop, layer = LAYERS[n];
  if (!$('#layer-stops').children.length) $('#layer-stops').append(...LAYERS.map((l, i) => h('button', { type: 'button', dataset: { layer: i }, onclick: () => setLayer(i) })));
  [...$('#layer-stops').children].forEach((b, i) => { b.textContent = t(LAYERS[i].name); b.classList.toggle('on', i === n); b.setAttribute('aria-pressed', String(i === n)); });
  const count = model ? (n ? model.parts.filter((p) => strip.layerOf(p) === n).length : model.parts.length) : 0;
  $('#strip-name').textContent = `${t(layer.name)} · ${tn(count, 'part')}`;
  $('#strip-note').textContent = t(layer.text);
  layerSlider.setAttribute('aria-valuetext', t(layer.name));
  app.dataset.layer = String(n);
}
/** Measure with the parts where they will end up, not where they are on the way. */
function settled(measure) {
  if (state.mode !== 'explode' || (!explode.animating && strip.value === strip.target)) { model.root.updateMatrixWorld(true); return measure(); }
  const ev = explode.value, sv = strip.value;
  strip.value = strip.target; explode.value = explode.target; strip.apply();
  model.root.updateMatrixWorld(true);
  const out = measure();
  strip.value = sv; explode.value = ev; strip.apply();
  model.root.updateMatrixWorld(true);
  return out;
}
/** Frame what the slider leaves on show. */
function fitLayers(instant = false) {
  if (!model || state.mode !== 'explode' || state.selected) return;
  const box = settled(() => { const ids = focusIds(); return ids ? partsBox(ids) : viewer.bikeBox(); });
  const dir = state.view === 'cockpit' ? new THREE.Vector3(0.95, 0.52, 1.05) : viewer.camera.position.clone().sub(viewer.controls.target);
  viewer.fitBox(box, { dir, padding: 1.04, instant: instant || calm.matches });
}
$('#btn-slow').addEventListener('click', () => { engine.setTimeScale(engine.timeScale === 1 ? 0.1 : 1); $('#btn-slow').classList.toggle('on', engine.timeScale !== 1); });
$('#btn-parts').addEventListener('click', () => { const open = isShut('left'); setCollapsed('left', !open); if (open) tree.focusSearch(); });
$('#btn-labels').addEventListener('click', () => setLabels(!state.labels));
$('#btn-ghost').addEventListener('click', () => setHideOthers(!state.hideOthers));
function setLabels(on) { state.labels = on; $('#btn-labels').classList.toggle('on', on); if (!on) labels.clear(); }
function setHideOthers(on) { state.hideOthers = on; $('#btn-ghost').classList.toggle('on', on); refreshStyles(); }

// ───────────────────────────── picking ─────────────────────────────
const partPicker = new Picker(viewer, {
  canPick: (id) => { const s = styler.styleOf(id); return s === 'hidden' || s === 'ghost' ? 0 : s === 'xray' ? 1 : 2; },
  onHover: (id, hit) => setHover(id, hit, false),
  onSelect: (id) => select(id),
  onDouble: (id) => { select(id); flyToPart(id); },
});

function setHover(id, hit, fromTree) {
  if (state.mode === 'ride') id = null;
  if (id !== state.hovered) {
    state.hovered = id;
    viewer.setOutline('hover', id && id !== state.selected ? styler.meshesOf(id) : []);
    tree.setHovered(id);
    viewer.renderer.domElement.style.cursor = id ? 'pointer' : '';
  }
  if (!id || fromTree) labels.hideTip();
  else if (!fromTree && partPicker.pointer.inside) {
    const p = model?.partById.get(id);
    if (p) labels.showTip(partPicker.pointer.x, partPicker.pointer.y, p.name, t(GROUP_META[p.group]?.short || p.group), groupColor(p.group));
  }
}

function select(id) {
  if (id && !model?.partById.has(id)) { console.warn(`[app] unknown part "${id}"`); id = null; }
  state.selected = id;
  viewer.setOutline('select', id ? styler.meshesOf(id) : []);
  if (id === state.hovered) viewer.setOutline('hover', []);
  tree.setSelected(id);
  if (id) {
    const p = model.partById.get(id);
    // search, the list and links reach every part: go to the stop that shows it
    const stop = strip.active ? strip.stopFor(p) : strip.stop, moved = stop !== strip.stop;
    if (moved) setLayer(stop, { instant: calm.matches || !appReady });
    inspector.show(p, describePart(p));
    if (isShut('right') && !SHOT) cardOpened = true;
    if (openTab !== 'part') markTab('part');
    if (!SHOT) makeRoom('card');
    if (!SHOT) { if (isShut('right')) setCollapsed('right', false, { save: false }); else updateInsets(); }
    // on a phone the card covers the lower half, so bring the part into view above it; and follow the slider anywhere
    if ((compact.matches || moved) && !SHOT && appReady) setTimeout(() => { if (state.selected === id) flyToPart(id); }, 60);
  } else {
    inspector.clear();
    // the part card came up for this part: give the stage back when the part is put down
    if (openTab === 'part' && !SHOT) { if (cardOpened) setCollapsed('right', true, { save: false }); markTab('engine'); updateInsets(); }
    cardOpened = false;
  }
  refreshStyles();
  syncUrl();
}
let cardOpened = false;
/** The selected part may have new meshes and details: renew its outline and card, and leave the open tab, panels and camera alone. */
function refreshSelection() {
  const p = model.partById.get(state.selected);
  viewer.setOutline('select', styler.meshesOf(p.id));
  tree.setSelected(p.id);
  inspector.show(p, describePart(p));
}

function describePart(p) {
  const r = model.rig || {};
  const animNodes = [r.crank, r.piston, r.conrod, r.steer, r.forkSlider, r.frontWheel, r.swingarm, r.rearWheel, ...(r.cams || []), ...(r.intakeValves || []), ...(r.exhaustValves || []), ...Object.values(r.extra || {})].filter((n) => n && n.isObject3D);
  let animated = false;
  for (let o = p.object.parent; o; o = o.parent) if (animNodes.includes(o)) { animated = true; break; }
  const parentPart = p.parentObject?.userData?.partId && p.parentObject.userData.partId !== p.id ? model.partById.get(p.parentObject.userData.partId)?.name : null;
  const ex = p.explode || [0, 0, 0];
  return {
    animated,
    explodes: Math.hypot(ex[0], ex[1], ex[2]) > 1e-4,
    siblings: model.partsByGroup().get(p.group)?.length || 0,
    parentName: parentPart || (p.parentObject && p.parentObject !== model.root && !p.parentObject.userData.partId ? `${p.parentObject.name} (rig)` : null),
  };
}

function partsBox(ids) {
  const box = new THREE.Box3();
  for (const id of ids) for (const m of styler.meshesOf(id)) box.union(boxOf(m, true));
  return box;
}
function flyToPart(id, { instant = calm.matches } = {}) {
  const box = settled(() => partsBox([id]));
  if (box.isEmpty()) return;
  // make sure very small parts still get a sensible frame
  const size = box.getSize(new THREE.Vector3());
  const minSize = 0.3;
  if (Math.max(size.x, size.y, size.z) < minSize) box.expandByVector(new THREE.Vector3(minSize, minSize, minSize).sub(size).multiplyScalar(0.5).max(new THREE.Vector3()));
  const dir = viewer.camera.position.clone().sub(viewer.controls.target);
  viewer.fitBox(box, { dir, padding: 1.9, instant });
}
function frameSelection() {
  if (state.selected) flyToPart(state.selected);
  else if (focusIds()) viewer.fitBox(partsBox(focusIds()), { dir: viewer.camera.position.clone().sub(viewer.controls.target), padding: 1.15 });
  else if (state.mode === 'explode') fitLayers();
  else viewer.frameView(state.view === 'cockpit' ? 'iso' : state.view, { instant: calm.matches });
}

// ───────────────────────────── isolation / x-ray ─────────────────────────────
function focusIds() {
  if (!model) return null;
  if (state.isoParts.size) return [...state.isoParts];
  if (state.isoGroups.size) return model.parts.filter((p) => state.isoGroups.has(p.group)).map((p) => p.id);
  if (state.mode === 'explode' && strip.stop) return strip.visibleIds(model);
  return null;
}
viewer.focusBox = () => { const ids = focusIds(); return ids ? partsBox(ids) : null; };

function refreshStyles() {
  if (!model) return;
  const iso = state.isoParts.size ? state.isoParts : null;
  const isoG = state.isoGroups.size ? state.isoGroups : null;
  // a chosen part that works inside the engine is seen through the covers on the whole bike, like with the x-ray
  const held = state.mode === 'garage' && state.selected && model.partById.get(state.selected);
  const glass = state.xray || (!!held && strip.layerOf(held) === 4);
  styler.apply((p) => {
    const inIso = iso ? iso.has(p.id) : isoG ? isoG.has(p.group) : true;
    if (!inIso && p.id !== state.selected) return state.hideOthers ? 'hidden' : 'ghost';
    if (strip.active && !iso && !isoG) { const style = strip.style(p); if (style === 'xray' || (style !== 'normal' && p.id !== state.selected)) return style; }
    if (glass && styler.isShell(p.id) && p.id !== state.selected) return 'xray';
    return 'normal';
  });
  viewer.setContactVisible(!iso && !isoG && strip.value < 2);
  viewer.requestShadowUpdate();
  tree.setIsolation(state.isoGroups, state.isoParts);
}

function isolateGroup(g, add = false) {
  state.isoParts.clear();
  if (add) { if (state.isoGroups.has(g)) state.isoGroups.delete(g); else state.isoGroups.add(g); }
  else if (state.isoGroups.size === 1 && state.isoGroups.has(g)) state.isoGroups.clear();
  else state.isoGroups = new Set([g]);
  refreshStyles();
  if (focusIds()) viewer.fitBox(partsBox(focusIds()), { dir: viewer.camera.position.clone().sub(viewer.controls.target), padding: 1.15 });
  syncUrl();
}
function isolateParts(ids) {
  state.isoGroups.clear();
  const same = ids.length === state.isoParts.size && ids.every((i) => state.isoParts.has(i));
  state.isoParts = same ? new Set() : new Set(ids);
  refreshStyles();
  if (state.isoParts.size) flyToPart(ids[0]);
  syncUrl();
}
function clearIsolation() {
  const had = state.isoGroups.size || state.isoParts.size;
  state.isoGroups.clear(); state.isoParts.clear();
  refreshStyles();
  if (had && state.mode === 'explode') fitLayers();
  else if (had) viewer.frameView(state.view === 'cockpit' ? 'iso' : state.view);
  syncUrl();
}
function setXray(on) {
  state.xray = on;
  $('#btn-xray').classList.toggle('on', on);
  $('#btn-xray').setAttribute('aria-pressed', String(on));
  refreshStyles();
  syncUrl();
}

// ───────────────────────────── modes ─────────────────────────────
function markMode(mode) {
  for (const b of document.querySelectorAll('#modes button[data-mode]')) {
    const on = b.dataset.mode === mode;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  }
}
let ride = null;
let rideActive = false;
let rideStatus = 'idle';
let rideKind = 'trail';    // where Ride goes: the valley trail (src/sim) or the forest road (src/forest)

async function setMode(mode, { instant = false } = {}) {
  if (!model) { state.mode = mode; return; }
  const prev = state.mode;
  if (mode === prev && !instant) return;
  closeDrawing();
  if (prev === 'ride' && mode !== 'ride') exitRide();
  if (mode !== 'ride') rideKind = 'trail';
  forestInvite?.remove(); forestInvite = null;
  state.mode = mode;
  app.dataset.mode = mode;
  garageTouch?.cancelHold();
  markMode(mode);
  setViews(false); setMenu(false);
  tree.setExplodeMode(mode === 'explode');
  if (mode === 'garage') {
    explode.set(0, { instant: instant || calm.matches });
    putTogether();
    engine.setTimeScale(1); $('#btn-slow').classList.remove('on');
    labels.clear();
    if (prev === 'explode' && !instant) viewer.frameView(state.view === 'cockpit' ? 'iso' : state.view, { instant: calm.matches });
  } else if (mode === 'explode') {
    exSlider.value = state.explodeAmount;
    if (!SHOT) tree.loadNames();
    renderLayers();
    refreshStyles();
    makeRoom('cfg');
    updateInsets();
    explode.set(state.explodeAmount, { instant: instant || calm.matches });
    // frame the fully-exploded bike so the camera pulls back as it opens
    if (!P.view || !instant) fitLayers(instant);
  } else if (mode === 'ride') {
    if (!SHOT) loading.show(...(rideKind === 'forest' ? [t('Opening the forest road…'), '0 %'] : [t('Building the trail…'), t('Terrain, trees and light')]));
    const tok = ++rideToken;
    try { await enterRide(tok); }
    finally { if (tok === rideToken && state.mode === 'ride') loading.hide(); }
  }
  setTimeout(updateInsets, 0);
  syncUrl();
}

/** The forest road: from the Ride menu, or from a link. A change of bike keeps the road. */
async function rideForest() {
  if (!model || (state.mode === 'ride' && rideKind === 'forest')) return;
  if (state.mode === 'ride') await setMode('garage');
  releasePreparation(); // the trail's ground, if it was being prepared, is not needed now
  rideKind = 'forest';
  await setMode('ride');
}
/** A ?ride=forest link opens the garage with one thing to press: that press also lets the browser play sound. */
let forestInvite = null;
function closeInvite() { forestInvite?.remove(); forestInvite = null; }
function inviteForest() {
  const go = h('button.btn.primary', { type: 'button', onclick: () => rideForest() }, tc('Ride', 'hint'));
  const card = forestInvite = h('div.forest-invite', { role: 'dialog', 'aria-label': t('Forest road') }, h('h2', t('Forest road')), h('p', specs?.name || model.name), go,
    h('button.icon-btn', { type: 'button', 'aria-label': t('Close'), html: icon('close'), onclick: closeInvite }));
  app.append(card);
  go.focus({ preventScroll: true });
  // not every bike has the cockpit this view needs: say so here, and offer the ones that do
  void loadOptional('./forest/game.js').then((mod) => {
    if (forestInvite !== card || !mod?.FOREST_BIKES || mod.FOREST_BIKES.includes(state.bikeId)) return;
    card.querySelector('p').textContent = t('This bike has no cockpit for the forest road yet');
    const other = mod.FOREST_BIKES.map((id, i) => h(i ? 'button.btn' : 'button.btn.primary', { type: 'button', onclick: async () => { closeInvite(); await switchBike(id); if (state.bikeId === id) await rideForest(); } }, t('Ride the {bike}', { bike: specsFor(id)?.name || bikeById(id).name })));
    go.replaceWith(...other);
    other[0].focus({ preventScroll: true });
  });
}

function rideMessage(title, text, detail) {
  const el = $('#ride-msg');
  clear(el);
  if (!title) { el.classList.remove('on'); return; }
  el.append(h('div.ride-card', h('h3', title), h('p', text), detail ? h('pre', detail) : null,
    h('button.btn.primary', { onclick: () => setMode('garage') }, t('Back to the garage'))));
  el.classList.add('on');
}

/** What the forest needs from the garage besides the bike itself. */
function forestOptions() {
  const mood = P.mood; P.mood = null; // the link chooses the weather once; after that the player does
  return {
    bikeId: state.bikeId, colorIndex: state.colorIndex, mood,
    loadBike: (id) => bikeById(id).load(), bikeName: (id) => specsFor(id)?.name || bikeById(id)?.name || id,
    loading: (share) => { if (share == null) loading.hide(); else loading.show(t('Opening the forest road…'), `${Math.round(share * 100)} %`); },
    onGarage: () => setMode('garage'),
    onTrail: async () => { await setMode('garage'); await setMode('ride'); },
    onBike: (id) => switchBike(id),
    onMood: () => syncUrl(),
    onError: async (e) => {
      console.error('[app] forest ride failed', e);
      await setMode('garage');
      toasts.show(t('You can keep using the garage.'), { kind: 'error', title: t('The ride stopped'), detail: String(e?.message || e), timeout: 8000 });
    },
  };
}

let rideToken = 0;       // bumped on every enter/exit: a ride start that was overtaken (G, bike switch, R again) bails out
async function enterRide(tok) {
  const stale = () => tok !== rideToken || state.mode !== 'ride';
  // reset garage-only state
  select(null);
  setHover(null);
  state.isoGroups.clear(); state.isoParts.clear();
  const wasX = state.xray; setXray(false); state._xrayBeforeRide = wasX;
  putTogether();
  explode.set(0, { instant: true });
  labels.clear(); labels.hideTip();
  partPicker.enabled = false;
  // only try to unlock audio inside a user gesture; never let it block entering the ride
  if (navigator.userActivation?.hasBeenActive ?? true) await Promise.race([unlockSound(), new Promise((r) => setTimeout(r, 1200))]);
  if (stale()) return;
  rideStatus = 'loading';
  // Give the browser a paint before synchronous world generation, even on a cached re-entry.
  if (!SHOT && !document.hidden) await nextPaint();
  if (stale()) return;
  const forest = rideKind === 'forest', file = forest ? './forest/game.js' : './sim/ride.js';
  const mod = await loadOptional(file);
  if (stale()) return;
  if (!mod?.RideMode) {
    rideStatus = 'missing';
    rideMessage(t('Ride mode is not in this build'), t('The rest of the garage works.'), optionalErrors[file]);
    return;
  }
  let r = null;
  try {
    const sim = engine.sim;
    engine.paused = true;
    r = ride = new mod.RideMode({ viewer, sound: ensureSound(), hudRoot: $('#ride-hud'), ...(forest ? forestOptions() : null) });
    const autopilot = () => { if (P.t != null && appReady === false) { r.autopilot = true; r.setAutopilot?.(true); } };
    autopilot();
    viewer.setCameraLocked(true);
    viewer.setShadowAutoUpdate(true);
    state._rootSave = { p: model.root.position.clone(), q: model.root.quaternion.clone() };
    await r.enter(model, specs, sim);
    if (stale() || ride !== r) {
      // overtaken while the ride was warming up: exitRide() already ran for it (or a newer ride owns the
      // scene) — make sure this instance is fully torn down and leaves nothing in the scene / DOM
      if (r.active) { try { r.exit(); } catch (e) { console.warn('[app] stale ride.exit failed', e); } }
      if (window.__ride === r) window.__ride = ride;
      return;
    }
    autopilot();
    try { sound?.setEnvironment?.('outdoor'); } catch {} // dry outdoor acoustics while riding (garage reverb restored on exit)
    rideActive = true;
    rideStatus = 'active';
    updateInsets();
  } catch (e) {
    console.error('[app] ride mode failed', e);
    try { r?.exit(); } catch {}
    if (ride !== r) return;
    rideStatus = `error: ${e.message}`;
    ride = null; rideActive = false;
    viewer.setCameraLocked(false); viewer.setShadowAutoUpdate(false);
    engine.paused = false;
    rideMessage(t('The ride did not start'), t('You can keep using the garage.'), String(e?.stack || e));
  }
}

function exitRide() {
  rideToken++;
  loading.hide();
  rideMessage(null);
  if (ride) { try { ride.exit(); } catch (e) { console.warn('[app] ride.exit failed', e); } }
  ride = null; rideActive = false;
  rideStatus = 'idle';
  engine.paused = false;
  partPicker.enabled = true;
  viewer.setCameraLocked(false);
  viewer.setShadowAutoUpdate(false);
  if (model) {
    // make sure the bike is back where the studio expects it
    if (state._rootSave) { model.root.position.copy(state._rootSave.p); model.root.quaternion.copy(state._rootSave.q); }
    if (model.root.parent !== viewer.bikeHolder) viewer.bikeHolder.add(model.root);
    model.pose({ steer: 0, frontTravel: 0, rearTravel: 0, frontBrake: 0, rearBrake: 0, clutch: 0, gear: 0,
      shiftPedal: 0, trip: undefined, running: undefined, daytimeLight: undefined });
  }
  viewer.garage.visible = true;
  try { sound?.setEnvironment?.('garage'); sound?.setSpatial?.(null); sound?.setListener?.(sound.prefListener); } catch {}
  if (state._xrayBeforeRide) setXray(true);
  clear($('#ride-hud'));
  setTimeout(() => viewer.frameView(state.view === 'cockpit' ? 'iso' : state.view), 0);
}

// ───────────────────────────── bikes ─────────────────────────────
function renderBikeHeader(id = state.bikeId, s = specs) {
  const entry = bikeById(id);
  const name = s?.name || entry?.name || id;
  const maker = s?.maker || name.split(' ')[0];
  const short = name.replace(maker, '').trim() || name;
  $('#bike-btn .bb-maker').textContent = maker;
  $('#bike-btn .bb-name').textContent = short;
  $('#bike-btn .bb-name').classList.toggle('long', short.length > 12);
  $('#bike-btn .bb-name').classList.toggle('xlong', short.length > 16);
  $('#bike-btn .bb-years').textContent = shortYears(s?.years);
  $('#bike-btn .bb-facts').textContent = keyFacts(s).join(' · ') || '\u00a0';
  $('#bike-btn').title = `${t('Choose a bike')} (B)`;
  $('#bike-btn').setAttribute('aria-label', `${name}. ${t('Choose a bike')}`);
  document.title = `${name} · Thumper Garage`;
}
function renderColors() {
  const colors = clear($('#colors'));
  const list = Array.isArray(specs?.colors) ? specs.colors : [];
  if (list.length < 2) return;
  list.forEach((c, i) => colors.append(h('button.swatch', {
    type: 'button', class: `swatch${i === state.colorIndex ? ' on' : ''}`, title: c.name || `${t('Colour')} ${i + 1}`,
    'aria-label': c.name || `${t('Colour')} ${i + 1}`, 'aria-pressed': String(i === state.colorIndex),
    onclick: () => { if (i !== state.colorIndex) switchBike(state.bikeId, { colorIndex: i, keepCamera: true }); },
  }, h('i', { style: { background: `conic-gradient(${c.primary || '#888'} 0 50%, ${c.secondary || c.primary || '#555'} 50% 75%, ${c.frame || c.accent || '#222'} 75%)` } }),
  c.reference && h('b', { 'aria-hidden': 'true' }, c.reference[0].toUpperCase()))));
}

const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

function switchBike(id, options, startupImports) {
  const token = ++loadToken;
  const job = installBike(token, id, options, startupImports);
  // During boot a new selection can win before the first loading frame,
  // or while its module is still in flight. Only the winning selection
  // opens the workshop, without waiting for any older network requests.
  const first = firstBikeLoad;
  if (first) job.then(
    () => { if (token === loadToken) first.resolve(); },
    err => { if (token === loadToken) first.reject(err); },
  );
  return job;
}

async function installBike(token, id, { colorIndex, keepCamera = false } = {}, startupImports) {
  closeDrawing();
  const entry = bikeById(id) || BIKES[0];
  id = entry.id;
  // The configurator adopts the paint that was actually built. Load it with
  // the rest of the saved build when returning via the picker or a shortcut.
  colorIndex ??= SHOT ? 0 : loadLast(id)?.paint ?? 0;
  const prevMode = state.mode;
  garageTouch?.cancelHold();
  if (prevMode === 'ride') exitRide();
  const s = specsFor(id);
  // clamp the colour scheme to the ones this bike has (URL color=99 / switching to a bike with fewer schemes)
  const nColors = Array.isArray(s?.colors) ? s.colors.length : 0;
  colorIndex = nColors ? Math.min(nColors - 1, Math.max(0, colorIndex | 0)) : 0;
  const sameBike = state.bikeId === id;
  if (!sameBike) renderBikeHeader(id, s);
  loading.show(sameBike ? t('Changing the paint…') : t('Building the {bike}…', { bike: s?.name || entry.name }), colorIndex ? s?.colors?.[colorIndex]?.name || '' : '');
  await nextPaint();
  if (token !== loadToken) return;

  // build
  const warnings = [];
  let m = null;
  const t0 = performance.now();
  try {
    const bikeModule = startupImports?.bikeModule ?? entry.load();
    if (startupImports) startupImports.panelModule = observeImport(loadConfiguratorPanel());
    const mod = await bikeModule;
    if (token !== loadToken) return;
    const def = mod.default || mod;
    if (typeof def.build !== 'function') throw new Error(`module for ${id} has no build()`);
    // A module download must not capture another bike's build warnings.
    const origWarn = console.warn;
    try {
      console.warn = (...a) => { warnings.push(a.map((x) => (x instanceof Error ? x.message : String(x))).join(' ')); origWarn.apply(console, a); };
      // Keep geometry stable through manual and automatic quality changes.
      // Match the next build (including its configurable parts) to the current tier.
      setBikeDetail(viewer.quality);
      m = def.build({ THREE, specs: s, colorIndex });
    } finally { console.warn = origWarn; }
    if (m && typeof m.then === 'function') m = await m;
    if (!m || !m.root || !Array.isArray(m.parts)) throw new Error('build() did not return a BikeModel');
    if (!m._finalized) m.finalize();
  } catch (e) {
    if (token !== loadToken) return;
    console.error(`[app] building ${id} failed`, e);
    warnings.push(`build failed: ${e.message}`);
    toasts.show(t('{bike} could not be built. Showing a stand-in.', { bike: entry.name }), { kind: 'error', title: t('Something broke'), detail: String(e?.stack || e).split('\n').slice(0, 5).join('\n'), timeout: 12000 });
    try { m = buildPlaceholder({ id, name: `${entry.name} (placeholder)`, specs: s }); } catch (e2) { console.error(e2); }
  }
  const buildMs = performance.now() - t0;
  if (token !== loadToken) { m?.dispose?.(); return; }

  // tear down the old bike
  select(null);
  setHover(null);
  styler.dispose();
  labels.clear();
  viewer.clearBike();

  model = m;
  specs = s;
  poseErrorShown = false;
  state.bikeId = id;
  state.colorIndex = colorIndex;
  buildWarnings = warnings.concat(validateModel(m, s));
  viewer.setBike(m);
  styler.setModel(m);
  explode.setModel(m);
  explode.setEnabledGroups(explode.enabledGroups);
  partPicker.setModel(m);
  tree.setModel(m);
  tree.setExplodeGroups(explode.enabledGroups);
  inspector.clear();
  specSheet.render(s, entry.name);
  if (hub) { try { hub.setBike(id, s); hub.setEngineParams(m.engineParams); } catch (e) { console.warn(e); } }
  engine.setBike(s);
  engine.setEngineParams(m.engineParams);
  renderBikeHeader();
  renderColors();
  renderLayers();
  if (forestInvite) { closeInvite(); inviteForest(); } // the link's card names the bike
  strip._bucket = '';
  if (strip.active) strip.apply();
  // keep part isolation only if the ids exist on this bike
  state.isoParts = new Set([...state.isoParts].filter((pid) => m.partById.has(pid)));
  refreshStyles();
  model.pose({ crankAngle: engine.displayCrank, rpm: 0, throttle: 0 });
  // configurator: re-apply the build (paint rebuilds keep the rest; a new bike restores its last build) before the
  // explode / ride modes are restored, so aftermarket parts explode and ride along
  for (const cb of [...modelListeners]) { try { cb(m); } catch (e) { console.error('[app] model listener', e); } }
  loading.hide();
  updateInsets();

  if (prevMode === 'explode') { state.mode = 'garage'; await setMode('explode', { instant: true }); }
  else if (prevMode === 'ride') { state.mode = 'garage'; app.dataset.mode = 'garage'; await setMode('ride'); }
  else { state.mode = 'garage'; app.dataset.mode = 'garage'; markMode('garage'); }
  if (!keepCamera && state.mode === 'garage') setView(state.view, { instant: !appReady || calm.matches });
  if (!SHOT) console.info(`[app] ${id}: ${m.parts.length} parts built in ${buildMs.toFixed(0)} ms`);
  updateReport();
  syncUrl();
}

function validateModel(m, s) {
  const w = [];
  if (!m) return ['no model'];
  const noDesc = m.parts.filter((p) => !p.info?.desc).length;
  if (noDesc) w.push(`${noDesc}/${m.parts.length} parts have no info.desc`);
  const noMesh = m.parts.filter((p) => { let n = 0; p.object.traverse((o) => { if (o.isMesh && o.userData.partId === p.id) n++; }); return n === 0; });
  if (noMesh.length) w.push(`parts without own meshes: ${noMesh.slice(0, 8).map((p) => p.id).join(', ')}${noMesh.length > 8 ? '…' : ''}`);
  const still = m.parts.filter((p) => p.group !== 'frame' && !(p.explode && Math.hypot(...p.explode) > 1e-4) && p.parentObject === m.root).length;
  if (still > 3) w.push(`${still} root-level non-frame parts have no explode vector`);
  for (const k of ['crank', 'piston', 'conrod']) if (!m.rig?.[k]) w.push(`rig.${k} missing (engine animation limited)`);
  if (s?.engine?.cycle !== 2 && !m.rig?.cams?.length) w.push('rig.cams empty');
  return w;
}

// ───────────────────────────── configurator ─────────────────────────────
// Paint · wheels · tyres · exhaust (3D + sound) · intake · accessories (src/config, src/ui/configurator.js). Opened
// with the "Configure" button in the mode switcher or C; docked left (where the parts list is) so the engine panel
// stays usable for listening. The build lives on the BikeModel, so the Exploded view explodes the aftermarket parts
// and Ride rides them; the sound goes through the SoundHub (same exhaust in garage, explode and ride).
const modelListeners = new Set();
let cfg = null;
const cfgApp = {
  get model() { return model; }, get specs() { return specs; }, state, viewer, engine,
  get sound() { return hub; }, // the hub exists from boot (also in shot mode) and remembers picks before audio starts
  switchBike: (id, o) => switchBike(id, o),
  setColorScheme: (i) => { if (i !== state.colorIndex) switchBike(state.bikeId, { colorIndex: i, keepCamera: true }); },
  onModelChange: (cb) => { modelListeners.add(cb); return () => modelListeners.delete(cb); },
  // restore styler materials before the scene is edited (a later styler reset would otherwise undo a rim finish)
  beforeConfigApply: () => { styler.reset(); },
  onConfigPartsChanged: () => refreshAfterConfig(),
};
function refreshAfterConfig() {
  if (!model) return;
  viewer.finishAddedParts();
  // explode: cache centres of the new parts (keep the current amount), re-apply per-group explode toggles
  const v = explode.value, t = explode.target;
  explode.setModel(model);
  explode.value = v; explode.target = t;
  explode.setEnabledGroups(explode.enabledGroups);
  partPicker.setModel(model);
  styler.setModel(model);
  const open = new Set(tree.expanded || []);
  tree.setModel(model);
  if (open.size && tree.expanded) { for (const g of open) tree.expanded.add(g); tree.render?.(); }
  tree.setExplodeGroups(explode.enabledGroups);
  if (state.selected && !model.partById.has(state.selected)) select(null);
  else if (state.selected) refreshSelection();
  refreshStyles();
  // ride: exhaust puffs / trackside sound distance come from the configured silencer's outlet
  const g = model.geometry;
  if (g) {
    model.userData.__stockOutlet ??= g.exhaustOutlet?.clone?.() || null;
    const o = configuredExhaustOutlet(model);
    if (o) g.exhaustOutlet = o; else if (model.userData.__stockOutlet) g.exhaustOutlet = model.userData.__stockOutlet.clone();
  }
  labels.clear();
  viewer.requestShadowUpdate();
  updateCfgButton();
  if (appReady) { updateReport(); syncUrl(); }
}
const cfgBtn = $('#modes .cfg-mode');
cfgBtn.addEventListener('click', async () => {
  if (!cfg) return;
  if (state.mode === 'ride') { await setMode('garage'); cfg.open(); return; }
  cfg.toggle();
});
function updateCfgButton() {
  cfgBtn.classList.toggle('on', !!cfg?.panel?.isOpen);
  cfgBtn.classList.toggle('mod', !!cfg?.config && !isStock(cfg.config));
}
async function startConfigurator(panelModule) {
  try {
    cfg = await initConfigurator(cfgApp, {
      mount: app, button: false, dock: 'left', url: !SHOT, persist: !SHOT, panelModule,
      onToggle: (open) => {
        if (open && compact.matches) { setCollapsed('left', true); setCollapsed('right', true); }
        else if (open) makeRoom('cfg');
        updateCfgButton(); updateInsets(); syncUrl();
      },
    });
    cfg.on('change', () => { updateCfgButton(); if (appReady) syncUrl(); });
    updateCfgButton();
    updateInsets();
  } catch (e) {
    console.error('[app] configurator failed to start', e);
    cfgBtn.disabled = true; cfgBtn.title = `${t('Configurator unavailable')}: ${e.message}`;
  }
}

// the engine dial (Start, hold to rev, live rev counter, stop)
garageTouch = new GarageTouch({ engine, app, state, shot: SHOT, onLayout: () => updateInsets() });

// ───────────────────────────── report / URL ─────────────────────────────
let appReady = false;
function updateReport() {
  if (!model) return;
  const groups = {};
  for (const p of model.parts) groups[p.group] = (groups[p.group] || 0) + 1;
  const bikeStats = viewer.sceneStats(model.root);
  const all = viewer.sceneStats(viewer.scene);
  window.__report = {
    bike: state.bikeId,
    name: model.name,
    mode: state.mode,
    parts: model.parts.length,
    groups,
    triangles: bikeStats.triangles,
    drawCalls: bikeStats.drawCalls,
    meshes: bikeStats.meshes,
    sceneTriangles: all.triangles,
    sceneDrawCalls: all.drawCalls,
    explode: +explode.value.toFixed(3),
    crankDeg: +((engine.displayCrank * 180) / Math.PI).toFixed(1),
    selected: state.selected,
    xray: state.xray,
    isolated: { groups: [...state.isoGroups], parts: [...state.isoParts] },
    engineSim: engine.sim?.isFallback ? 'fallback' : engine.sim ? 'EngineSim' : 'none',
    sound: SoundClass ? 'available' : 'missing',
    soundEngine: hub ? (hub.engine !== 'none' ? hub.engine : `${hub.prefer} (not started)`) : 'none',
    exhaust: hub?.exhaustId || null,
    config: cfg?.config ? { code: cfg.encode(), stock: isStock(cfg.config), runtimeParts: model.parts.filter((p) => p.runtime).map((p) => p.id), hidden: model.parts.filter((p) => p.configHidden).map((p) => p.id), notes: cfg.notes } : null,
    specs: !!specs,
    ride: rideStatus,
    optionalErrors,
    warnings: buildWarnings,
  };
}

/** Everything a link needs to bring back what is on screen. */
function currentQuery() {
  const q = new URLSearchParams();
  q.set('bike', state.bikeId);
  if (Q.has('quality')) q.set('quality', Q.get('quality'));
  if (Q.get('preload') === '0') q.set('preload', '0');
  if (Q.has('lang')) q.set('lang', lang);
  // The lazy ride module reads these at entry, after the garage may have
  // rewritten the URL for a view change, paint selection or inspection.
  for (const key of ['game', 'cam', 'assist', 'menu', 'tod', 'internals']) {
    if (Q.has(key)) q.set(key, Q.get(key));
  }
  if (state.mode === 'ride' && rideKind === 'forest') { q.set('ride', 'forest'); if (ride?.set?.mood) q.set('mood', ride.set.mood); } else if (state.mode !== 'garage') q.set('mode', state.mode);
  if (state.view && state.view !== 'iso') q.set('view', state.view);
  if (state.mode === 'explode') q.set('explode', String(+state.explodeAmount.toFixed(2)));
  if (state.mode === 'explode' && strip.stop) q.set('layer', String(strip.stop));
  if (state.isoGroups.size) q.set('groups', [...state.isoGroups].join(','));
  if (state.selected) q.set('part', state.selected);
  if (state.xray) q.set('xray', '1');
  if (state.colorIndex) q.set('color', String(state.colorIndex));
  if (openTab === 'specs' && !isShut('right')) q.set('tab', 'specs');
  // the configurator's build (?cfg=… — written by the configurator too; this rebuild must keep it)
  if (cfg?.config && cfg.config.bike === state.bikeId && !isStock(cfg.config)) q.set('cfg', cfg.encode());
  if (cfg?.panel?.isOpen) q.set('config', '1');
  return q;
}
let urlTimer = 0;
function syncUrl() {
  if (SHOT || !appReady) return;
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => history.replaceState(null, '', `${location.pathname}?${currentQuery()}`), 250);
}
async function share() {
  if (!model) return;
  const q = currentQuery();
  for (const key of ['preload', 'lang', 'config', 'quality']) q.delete(key);
  const eye = state.mode === 'ride' ? null : eyeParam(viewer, model);
  if (eye) q.set('eye', eye);
  const name = specs?.name || model.name;
  await shareLink({ url: `${location.origin}${location.pathname}?${q}`, title: `${name} · Thumper Garage`, text: t('Look at this {bike}. You can start it and take it apart.', { bike: name }), toasts });
}

// ───────────────────────────── frame loop ─────────────────────────────
const _tmp = new THREE.Vector3();
let frozen = false;
let lastCrank = 0, lastShiftPedal = 0;
let poseErrorShown = false;
viewer.onFrame((dt) => {
  garageTouch?.sync();
  if (!model || frozen) return;
  if (rideActive && ride) {
    try { ride.update(dt); } catch (e) {
      console.error('[app] ride.update failed', e);
      rideMessage(t('The ride stopped'), t('You can keep using the garage.'), String(e?.stack || e));
      rideActive = false;
    }
    viewer.resting = rideActive && !!ride.menu?.open;
    return;
  }
  partPicker.update();
  if (explode.update(dt)) viewer.requestShadowUpdate();
  const peel = strip.update(dt);
  if (peel === 'style') refreshStyles(); else if (peel) viewer.requestShadowUpdate();
  const st = engine.update(dt);
  try { model.pose(st); } catch (e) {
    if (!poseErrorShown) { poseErrorShown = true; console.error('[app] model.pose() threw (bike onPose bug?)', e); toasts.show(String(e?.message || e), { kind: 'error', title: t('Bike animation error'), timeout: 8000 }); }
  }
  // keep rendering while anything in the engine moves (sim rpm decays asymptotically → thresholds)
  if (Math.abs(st.rpm) > 1 || st.kick > 0.001 || Math.abs(st.crankAngle - lastCrank) > 1e-4 ||
      st.throttle > 0.001 || st.speed > 0.01 || st.shiftPedal !== lastShiftPedal) {
    viewer.requestShadowUpdate({ floor: false, spin: st.rpm > 300 && !(st.kick > 0.001) && st.shiftPedal === lastShiftPedal });
    if (st.kick > 0.001) viewer.invalidate(); // the kick is quick: draw it at the full rate
    lastCrank = st.crankAngle;
    lastShiftPedal = st.shiftPedal;
  }
  // callouts
  const items = [];
  const exMode = state.mode === 'explode';
  const narrow = viewer.size.w < 700;
  // a phone has no room for names around the whole bike: they appear from the first layer on
  const covered = compact.matches && (!isShut('left') || !isShut('right')); // an open sheet leaves no room for names
  if (covered) { /* the sheet says it all */ }
  else if (exMode && state.labels && strip.stop && !state.isoGroups.size && !state.isoParts.size) {
    if (!state.selected && Math.abs(strip.value - strip.target) < 0.05) for (const p of layerLabels(narrow ? 6 : 12)) items.push(p);
  } else if (exMode && state.labels && explode.value > 0.12 && !(narrow && !focusIds()) && !(narrow && state.selected)) {
    const vis = (p) => { const s = styler.styleOf(p.id); return s !== 'hidden' && s !== 'ghost'; };
    const { w, h: hh } = viewer.size;
    for (const a of explode.groupAnchors(vis)) {
      _tmp.copy(a.anchor).project(viewer.camera);
      const sx = (_tmp.x * 0.5 + 0.5) * w, sy = (-_tmp.y * 0.5 + 0.5) * hh;
      if (_tmp.z > 1 || sx < viewer._insets.left || sx > w - viewer._insets.right || sy < viewer._insets.top || sy > hh - viewer._insets.bottom) continue;
      items.push({ key: `g:${a.group}`, title: t(GROUP_META[a.group]?.short || a.group), sub: `${a.count}`, color: groupColor(a.group), anchor: a.anchor });
    }
  }
  if (state.selected && state.labels && !narrow && !covered) {
    const p = model.partById.get(state.selected);
    const anchor = explode.partCenter(p.id, _tmp).clone();
    // no callout for a selected part that is off screen (e.g. the handlebar in the engine close-up):
    // it used to pin to the top edge with its leader line running out of the view
    _tmp.copy(anchor).project(viewer.camera);
    if (_tmp.z <= 1 && Math.abs(_tmp.x) <= 1 && Math.abs(_tmp.y) <= 1) items.push({ key: `p:${p.id}`, title: p.name, sub: '', color: '#ffb12b', anchor, highlight: true });
  }
  if (items.length) labels.update(viewer.camera, viewer.size, items, viewer._insets, (key) => {
    if (key.startsWith('g:')) isolateGroup(key.slice(2), false);
    else if (key.startsWith('p:')) { const id = key.slice(2); if (state.selected !== id) select(id); else flyToPart(id); }
  }, screenRectOf(labelBox()));
  else labels.clear();
  if (state.hovered && state.hovered === state.selected && state.labels) labels.hideTip();
  else if (state.hovered && partPicker.pointer.inside && partPicker.lastHit) {
    const p = model.partById.get(state.hovered);
    if (p) labels.showTip(partPicker.pointer.x, partPicker.pointer.y, p.name, t(GROUP_META[p.group]?.short || p.group), groupColor(p.group));
  }
});

/** The biggest parts of the current layer, one callout per kind (left and right halves share a name). */
let _llKey = '', _llIds = [];
const plainName = (p) => (tree.names && (lang === 'sl' || viewer.size.w < 700) && tree.names(p, lang)) || p.name;
function layerLabels(max) {
  const key = `${state.bikeId}|${strip.stop}|${max}|${model.parts.length}|${lang}|${!!tree.names}`;
  if (key !== _llKey) {
    _llKey = key;
    const seen = new Set();
    _llIds = model.parts.filter((p) => strip.layerOf(p) === strip.stop && !p.configHidden && p.group !== 'hardware' &&
      !/cable|hose|line\b|harness|loom|script|decal|sticker|nipple|hardware|fixing|bolt|sensor|pickup|speed|\babs\b/i.test(`${p.name} ${tree.names?.(p, 'en') || ''}`))
      .sort((a, b) => explode.partSize(b.id) - explode.partSize(a.id))
      .filter((p) => { const k = plainName(p).toLowerCase().replace(/\b(left|right|front|rear|upper|lower|intake|inlet|exhaust|l|r|\d+)\b|[^\p{L}]/gu, ''); return seen.has(k) ? false : seen.add(k); })
      .slice(0, max).map((p) => p.id);
  }
  const { w, h: hh } = viewer.size, out = [];
  for (const id of _llIds) {
    const p = model.partById.get(id);
    if (!p) continue;
    const anchor = explode.partCenter(id, new THREE.Vector3());
    _tmp.copy(anchor).project(viewer.camera);
    const sx = (_tmp.x * 0.5 + 0.5) * w, sy = (-_tmp.y * 0.5 + 0.5) * hh;
    if (_tmp.z > 1 || sx < 0 || sx > w || sy < viewer._insets.top || sy > hh - viewer._insets.bottom) continue;
    out.push({ key: `p:${id}`, title: plainName(p), sub: '', color: groupColor(p.group), anchor });
  }
  return out;
}

// model footprint used to keep callout columns clear of the bike (recomputed when the explode changes)
let _lbBox = null, _lbKey = '';
function labelBox() {
  const key = `${explode.value.toFixed(3)}|${strip.value.toFixed(2)}|${state.isoGroups.size}|${state.isoParts.size}|${state.hideOthers}`;
  if (key !== _lbKey || !_lbBox) { _lbKey = key; _lbBox = viewer.focusBox() || viewer.bikeBox(); }
  return _lbBox;
}
function screenRectOf(box) {
  if (!box || box.isEmpty()) return null;
  let minX = Infinity, maxX = -Infinity;
  const { w } = viewer.size;
  for (let k = 0; k < 8; k++) {
    _tmp.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(viewer.camera);
    const x = (_tmp.x * 0.5 + 0.5) * w;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
  }
  return { minX, maxX };
}

// ───────────────────────────── keyboard ─────────────────────────────
let pointerUser = false;
window.addEventListener('pointerdown', () => { pointerUser = true; tabbed = false; }, true);
// (:focus-visible cannot tell them apart: any key press after a mouse click turns it on)
let tabbed = false;
window.addEventListener('keydown', (e) => { if (e.key === 'Tab') tabbed = !pointerUser || e.shiftKey || help.isOpen; }, true);
const VIEW_CYCLE = ['iso', 'side', 'front', 'left', 'rear', 'top', 'engine', 'cockpit'];
window.addEventListener('keydown', (e) => {
  if (drawingDialog?.open || (e.target.closest?.('#specs') && ['Enter', ' ', 'Tab'].includes(e.key))) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if ((tag === 'input' && e.target.type !== 'range') || tag === 'textarea') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  // Space and Enter belong to a button reached with Tab; after a mouse click Space is the throttle
  if ((k === ' ' || k === 'Enter') && tabbed && e.target.closest?.('button, a, summary, select')) return;
  if (picker.isOpen && k !== 'Escape' && k.toLowerCase() !== 'b' && bikeIndexForEvent(e, BIKES.length) < 0) return;
  const bikeIndex = bikeIndexForEvent(e, BIKES.length);
  // ride mode owns the keyboard except: G / Esc (back to garage), M (mute), B (bike picker), number keys (switch bike)
  if (state.mode === 'ride' && rideActive && !['g', 'm', 'b', 'G', 'M', 'B', 'Escape'].includes(k) && bikeIndex < 0) return;
  if (k === '?' || (k === '/' && e.shiftKey)) { help.toggle(); e.preventDefault(); return; }
  if (k === 'Escape') { // one press, one layer: the topmost open thing closes (the shop panel has no Escape of its own)
    if (help.isOpen) return help.close();
    if (forestInvite) return closeInvite();
    if (picker.isOpen) return picker.close();
    if (app.classList.contains('menu-open') || app.classList.contains('views-open')) { setMenu(false); setViews(false); return; }
    if (state.mode === 'ride') { setMode('garage'); return; }
    if (cfg?.panel?.isOpen) return cfg.close();
    if (state.selected) select(null); else clearIsolation();
    return;
  }
  if (state.mode === 'ride' && !['g', 'm', 'b', 'e', 'G', 'M', 'B', 'E'].includes(k) && bikeIndex < 0) return;
  if (bikeIndex >= 0) {
    if (picker.isOpen) picker.close();
    const bike = BIKES[bikeIndex];
    if (!e.repeat && bike.id !== state.bikeId) switchBike(bike.id);
    return;
  }
  switch (k.toLowerCase()) {
    case ' ': if (!e.repeat) engine.setSpace(true); e.preventDefault(); break;
    case 'g': setMode('garage'); break;
    case 'e': setMode(state.mode === 'explode' ? 'garage' : 'explode'); break;
    case 'r': setMode('ride'); break;
    case 'b': picker.isOpen ? picker.close() : picker.open(BIKES, specsFor, state.bikeId); break;
    case 'p': $('#btn-specs').click(); break;
    case 'x': setXray(!state.xray); break;
    case 't': setTurntable(!viewer.turntable); break;
    case 'l': setLabels(!state.labels); break;
    case 'h': setHideOthers(!state.hideOthers); break;
    case 'f': frameSelection(); break;
    case 'i': if (state.selected) { if (e.shiftKey) isolateGroup(model.partById.get(state.selected).group); else isolateParts([state.selected]); } break;
    case 'v': { const i = VIEW_CYCLE.indexOf(state.view); setView(VIEW_CYCLE[(i + (e.shiftKey ? -1 : 1) + VIEW_CYCLE.length) % VIEW_CYCLE.length]); break; }
    case 's': engine.toggle(); break;
    case 'q': engine.blip(); break;
    // gearbox (rolling road in the engine panel): ↑ / ↓ shift, N neutral, hold Z = clutch
    // (key auto-repeat ignored: holding ↑ is one click of the lever, not a run through the box; preventDefault keeps
    // a focused <select> / slider from also taking the key — type-ahead 'n'/'z', arrows changing the exhaust)
    case 'arrowup': if (!picker.isOpen && !help.isOpen) { if (!e.repeat) engine.shiftUp(); e.preventDefault(); } break;
    case 'arrowdown': if (!picker.isOpen && !help.isOpen) { if (!e.repeat) engine.shiftDown(); e.preventDefault(); } break;
    case 'n': if (!e.repeat) engine.shiftNeutral(); e.preventDefault(); break;
    case 'z': engine.setClutchKey(true); e.preventDefault(); break;
    case 'a': { // A/B exhaust compare
      if (!hub) break;
      const id = hub.toggleAB(), ab = hub.abState(), o = hub.describeExhaust(id);
      toasts.show(`${ab.active}: ${o?.name || id}${o?.virtual ? ` (${t('virtual')})` : ''}`, { timeout: 1800 });
      break;
    }
    case 'm': setMuted(!state.muted); break;
    case ',': engine.cycleSlowmo(1); break;
    case '.': engine.cycleSlowmo(-1); break;
    case '[': case ']': {
      if (state.mode !== 'explode') setMode('explode');
      setSpread(state.explodeAmount + (k === ']' ? 0.1 : -0.1)); exSlider.value = state.explodeAmount;
      break;
    }
    case '/': if (isShut('left')) setCollapsed('left', false); tree.focusSearch(); e.preventDefault(); break;
    case 'tab': {
      // with a mouse in play Tab opens and closes the panels; a keyboard visitor (or Shift+Tab) walks the controls
      if (e.shiftKey) pointerUser = false;
      if (!pointerUser || help.isOpen) return;
      e.preventDefault();
      const both = app.classList.contains('left-collapsed') && app.classList.contains('right-collapsed');
      setCollapsed('left', !both); setCollapsed('right', !both);
      break;
    }
    default: return;
  }
});
window.addEventListener('keyup', (e) => { if (e.key === ' ') engine.setSpace(false); if (e.key === 'z' || e.key === 'Z') engine.setClutchKey(false); });
window.addEventListener('blur', () => { engine.setSpace(false); engine.setClutchKey(false); });
// first gesture → create the AudioContext (silent until the engine starts)
const firstGesture = () => { unlockSound(); window.removeEventListener('pointerdown', firstGesture); window.removeEventListener('keydown', firstGesture); };
if (!SHOT) { window.addEventListener('pointerdown', firstGesture); window.addEventListener('keydown', firstGesture); }

// range inputs: paint the filled part of the track
function paintRange(el) {
  const min = +el.min || 0, max = +el.max || 1;
  el.style.setProperty('--p', `${(((+el.value - min) / (max - min)) * 100).toFixed(1)}%`);
}
document.addEventListener('input', (e) => { if (e.target.type === 'range') paintRange(e.target); }, true);
setInterval(() => { for (const r of document.querySelectorAll('input[type=range]')) paintRange(r); }, 250);

// ───────────────────────────── boot ─────────────────────────────
// The road layout and textures are independent of the selected bike. Prepare
// them once while the rider inspects the garage. No GPU work or audio starts.
function warmTrail() {
  if (SHOT || P.forest || document.hidden || state.mode === 'ride' || Q.get('preload') === '0') return;
  const connection = navigator.connection;
  if (connection?.saveData || /2g/.test(connection?.effectiveType || '') ||
      navigator.deviceMemory <= 2 || navigator.hardwareConcurrency < 4) return;
  prepareRide(7, viewer.quality === 'low' ? 'low' : 'high');
  void loadOptional('./sim/ride.js');
}
window.addEventListener('pagehide', releasePreparation);
document.addEventListener('visibilitychange', () => { if (document.hidden) releasePreparation(); });

// Attach the rejection handler immediately. The startup consumer still gets the original failure.
function observeImport(promise) {
  void promise.catch(() => {});
  return promise;
}

async function boot() {
  viewer.start();
  updateInsets();
  loading.show(t('Opening the garage…'));
  warmTrail();
  const bootModules = Promise.all([
    loadOptional('./data/specs.js'), loadOptional('./sim/engine-sim.js'), loadOptional('./audio/engine-sound.js'),
    loadOptional('./audio/physical/index.js'), loadOptional('./audio/exhausts.js'),
  ]);
  const urlCfg = Q.has('cfg') ? decodeConfig(Q.get('cfg')) : null;
  const id = bikeById(P.bike) ? P.bike : urlCfg && bikeById(urlCfg.bike) ? urlCfg.bike : P.bike ? BIKES[0].id : P.forest ? 'xr650r' : FLAGSHIP;
  const connection = navigator.connection;
  const startupImports = !SHOT && !connection?.saveData && !/2g/.test(connection?.effectiveType || '') ? {} : null;
  if (startupImports) startupImports.bikeModule = observeImport(bikeById(id).load());
  const [specMod, simMod, soundMod, physMod, exMod] = await bootModules;
  SPECS_MOD = specMod;
  if (simMod?.EngineSim) engine.setSimClass(simMod.EngineSim);
  const Physical = physMod?.PhysicalEngineSound || null, Legacy = soundMod?.EngineSound || null;
  SoundClass = Physical || Legacy;
  hub = new SoundHub({
    Physical, Legacy, exhausts: exMod, prefer: P.sound,
    onEngineChange: (kind, reason) => {
      if (kind === 'legacy' && hub.prefer === 'physical' && reason) toasts.show(t('Using the classic engine sound: {reason}.', { reason: reasonText(reason) }), { kind: 'warn', title: t('Physical sound unavailable'), timeout: 5000 });
      updateReport();
    },
  });
  if (P.sound) hub.prefer = P.sound;

  // a ?cfg= build link names its bike + colour scheme (used when the URL has no bike / color of its own);
  // without one, the bike's last build (localStorage) gives the colour scheme, so the bike is built once
  if (Q.has('cfg') && !urlCfg) toasts.show(t('The build in this link is not valid. Showing the stock bike.'), { kind: 'warn' });
  const lastCfg = !SHOT && !urlCfg ? loadLast(id) : null;
  const startColor = P.color != null ? P.color : urlCfg?.bike === id ? urlCfg.paint : lastCfg?.paint || 0;
  if (P.bike && !bikeById(P.bike)) toasts.show(t('No bike called "{id}". Showing the {bike}.', { id: P.bike, bike: BIKES[0].name }), { kind: 'warn' });
  if (P.view && VIEW_NAMES.includes(P.view)) state.view = P.view;
  if (P.layer) { strip.set(P.layer, { instant: true }); layerSlider.value = strip.target; }
  if (P.explode != null) state.explodeAmount = Math.min(1, Math.max(0, P.explode));
  state.xray = P.xray;
  $('#btn-xray').classList.toggle('on', state.xray);
  if (P.groups) state.isoGroups = new Set(P.groups.filter((g) => GROUPS[g]));
  if (P.crank != null) engine.setManualCrankDeg(P.crank);
  // volume / mute survive a reload (the ride settings' "Sound volume" is the same slider)
  if (!SHOT) try {
    const v = parseFloat(localStorage.getItem('tg.volume'));
    if (Number.isFinite(v)) { state.volume = Math.min(1, Math.max(0, v)); $('#vol').value = String(state.volume); }
    state.muted = localStorage.getItem('tg.muted') === '1';
  } catch {}
  setMuted(state.muted);
  setLabels(true);

  try {
    await new Promise((resolve, reject) => {
      firstBikeLoad = { resolve, reject };
      switchBike(id, { colorIndex: Math.max(0, startColor || 0) }, startupImports);
    });
  } finally { firstBikeLoad = null; }
  if (!model) return;
  await startConfigurator(startupImports?.panelModule);

  // apply URL state
  const mode = P.mode || ((P.explode != null && P.explode > 0) || P.layer ? 'explode' : 'garage');
  if (mode === 'explode') await setMode('explode', { instant: true });
  else if (strip.active) putTogether(); // a layer in the link means nothing outside take apart
  if (P.rpm != null) engine.forcedRpm = Math.max(0, P.rpm);
  if (P.part) {
    if (model.partById.has(P.part)) select(P.part);
    else toasts.show(t('This bike has no part "{id}".', { id: P.part }), { kind: 'warn' });
  }
  refreshStyles();
  model.root.updateMatrixWorld(true);
  if (mode !== 'ride') {
    if (P.part && model.partById.has(P.part) && !P.view) flyToPart(P.part, { instant: true });
    else if (state.isoGroups.size && !P.view) viewer.fitBox(partsBox(focusIds()), { dir: new THREE.Vector3(0.95, 0.52, 1.05), padding: 1.12, instant: true });
    else if (mode === 'explode' && !P.view) fitLayers(true);
    else setView(state.view, { instant: true });
    if (P.eye) applyEye(viewer, model, P.eye);
  }
  if (mode === 'ride') {
    await setMode('ride');
    if (rideActive && P.t) {
      const steps = Math.round(P.t * 60);
      for (let i = 0; i < steps; i++) { try { ride.update(1 / 60); } catch (e) { console.error(e); break; } }
    }
  }
  if (P.forest && mode === 'garage' && !SHOT) inviteForest();
  setTurntable(false);
  if (P.tab === 'specs' || P.tab === 'part') { showTab(P.tab); }

  // render a couple of frames with the final state, then report ready
  await nextPaint();
  if (SHOT) {
    viewer.frame(0);
    viewer.frame(0);
    frozen = true;           // deterministic: no further sim/explode/engine motion
    viewer.stop();
    viewer.frame(0);
  } else {
    await nextPaint();
  }
  for (const r of document.querySelectorAll('input[type=range]')) paintRange(r);
  appReady = true;
  app.classList.remove('booting');
  updateReport();
  window.__ready = true;
  syncUrl();
}

// everything written by code (not by data-t) follows a language change too
function relabel() {
  $('#btn-lang').title = lang === 'sl' ? 'English' : 'Slovenščina';
  $('#btn-lang').setAttribute('aria-label', $('#btn-lang').title);
  $('#btn-lang').querySelector('span').textContent = lang === 'sl' ? 'English' : 'Slovenščina';
  for (const [sel, name, key] of [['garage', 'Garage', 'G'], ['explode', 'Take apart', 'E'], ['ride', 'Ride', 'R']]) $(`#modes [data-mode=${sel}]`).title = `${t(name)} (${key})`;
  $('#modes .cfg-mode').title = `${t('Configure')} (C)`;
}
relabel();
onLang(() => {
  relabel(); renderViews(); renderGraphics(); setMuted(state.muted);
  if (!model) return;
  renderBikeHeader(); renderColors(); renderLayers();
  tree.relabel(); specSheet.render(specs, bikeById(state.bikeId)?.name);
  engine.relabel();
  if (state.selected) inspector.show(model.partById.get(state.selected), describePart(model.partById.get(state.selected))); else inspector.clear();
  help.render(); if (picker.isOpen) picker.open(BIKES, specsFor, state.bikeId);
  labels.clear(); updateInsets();
});

window.__app = {
  viewer, explode, strip, setLayer, query: currentQuery, styler, engine, state, get model() { return model; }, get specs() { return specs; }, get config() { return cfg; },
  get sound() { return sound; }, get soundUnlocked() { return soundUnlocked; }, get ride() { return ride; }, get rideActive() { return rideActive; },
  select, setMode, rideForest, get rideKind() { return rideKind; }, setView, switchBike, setXray, isolateGroup, isolateParts, clearIsolation, flyToPart, updateReport,
};

boot().catch((e) => {
  console.error('[app] boot failed', e);
  toasts.show(String(e?.message || e), { kind: 'error', title: t('The garage did not open'), timeout: 0 });
  window.__report = { error: String(e?.message || e) };
  window.__ready = true;
});
