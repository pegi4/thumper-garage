// ─────────────────────────────────────────────────────────────────────────────
// Thumper Garage — app shell. Wires the studio viewer, bike loading, modes
// (Garage / Exploded / Ride), part picking, x-ray/isolation, engine & sound,
// UI panels, keyboard shortcuts, URL params and the screenshot report.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { prepareRide, releasePreparation } from './sim/world-jobs.js';
import { Viewer, VIEW_NAMES, boxOf } from './core/viewer.js';
import { ExplodeController } from './core/explode.js';
import { Picker, PartStyler } from './core/picking.js';
import { GROUPS } from './core/bike-model.js';
import { BIKES, bikeById } from './bikes/registry.js';
import { bikeIndexForEvent } from './ui/bike-keys.js';
import { buildPlaceholder } from './bikes/_placeholder.js';
import { h, $, clear, icon, groupName, groupColor, GROUP_META, GROUP_KEYS } from './ui/dom.js';
import { PartTree } from './ui/part-tree.js';
import { Inspector } from './ui/inspector.js';
import { SpecSheet } from './ui/spec-sheet.js';
import { EngineController } from './ui/engine.js';
import { GarageTouch } from './ui/garage-touch.js';
import { Labels } from './ui/labels.js';
import { Toasts, Loading, BikePicker, HelpOverlay, shortYears } from './ui/overlays.js';
import { SoundHub } from './ui/sound-hub.js';
import { initConfigurator, loadConfiguratorPanel, decodeConfig, isStock, loadLast, configuredExhaustOutlet } from './config/index.js';

// Optional modules written by other agents — resolved lazily so a missing file never breaks the app.
const OPTIONAL = import.meta.glob(['./sim/ride.js', './sim/engine-sim.js', './audio/engine-sound.js', './audio/physical/index.js', './audio/exhausts.js', './data/specs.js']);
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
  sound: ['physical', 'legacy'].includes(Q.get('sound')) ? Q.get('sound') : null, // engine-sound model (default: saved choice → physical)
};
const SHOT = P.shot;

// ───────────────────────────── DOM / components ─────────────────────────────
const app = $('#app');
if (SHOT) app.classList.add('shot');
const viewer = new Viewer($('#stage'), { shot: SHOT });
const explode = new ExplodeController();
const styler = new PartStyler();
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
  if (ev === 'stalled') toasts.show(msg || 'Engine stalled — hit Start again.', { kind: 'warn', timeout: msg ? 6000 : 2500 });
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
    toasts.show('The drawing could not be opened. Your bike is still in the garage.', {
      kind: 'error', title: 'Drawing unavailable', detail: String(error?.message || error),
    });
  } finally {
    if (request === drawingRequest || !drawingDialog) button.removeAttribute('aria-busy');
  }
}
const specSheet = new SpecSheet($('#specs'), showDrawing);

// tabs
for (const t of document.querySelectorAll('.tab')) t.addEventListener('click', () => showTab(t.dataset.tab));
function showTab(name) {
  for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', t.dataset.tab === name);
  for (const b of document.querySelectorAll('.tabbody')) b.classList.toggle('on', b.dataset.tab === name);
  $('#btn-specs').classList.toggle('on', name === 'specs');
  if (app.classList.contains('right-collapsed')) setCollapsed('right', false);
  syncUrl();
}

// collapse
const compact = window.matchMedia('(max-width: 1000px), (max-height: 540px)');
function setCollapsed(side, on) {
  if (compact.matches && !on) app.classList.add(side === 'right' ? 'left-collapsed' : 'right-collapsed');
  app.classList.toggle(`${side}-collapsed`, on);
  garageTouch?.cancelHold();
  if (!SHOT && !compact.matches) try { localStorage.setItem(`tg.${side}`, on ? '1' : '0'); } catch {}
  updateInsets();
}
for (const b of document.querySelectorAll('[data-collapse]')) {
  b.addEventListener('click', () => setCollapsed(b.dataset.collapse, !app.classList.contains(`${b.dataset.collapse}-collapsed`)));
}
{
  // initial panel state
  let left = false, right = false;
  if (SHOT) { left = P.ui !== 'full'; right = P.ui !== 'full' && !P.part; }
  else {
    try { left = localStorage.getItem('tg.left') === '1'; right = localStorage.getItem('tg.right') === '1'; } catch {}
    if (innerWidth < 1100) left = true;
    if (compact.matches) left = right = true;
  }
  app.classList.toggle('left-collapsed', left);
  app.classList.toggle('right-collapsed', right);
  if (P.ui === '0') app.classList.add('ui-hidden');
}

compact.addEventListener('change', () => {
  if (SHOT) return;
  for (const side of ['left', 'right']) {
    let closed = compact.matches || (side === 'left' && innerWidth < 1100);
    try { closed ||= localStorage.getItem('tg.' + side) === '1'; } catch {}
    app.classList.toggle(side + '-collapsed', closed);
  }
  updateInsets();
});

function updateInsets() {
  const cs = getComputedStyle(document.documentElement);
  const gap = parseFloat(cs.getPropertyValue('--gap')) || 12;
  const top = parseFloat(cs.getPropertyValue('--top-h')) || 56;
  const hidden = app.classList.contains('ui-hidden') || state.mode === 'ride';
  const cfgOpen = !!cfg?.panel?.isOpen;
  const left = hidden || compact.matches ? 0 : cfgOpen ? (cfg.panel.el.offsetWidth || 400) + gap * 1.5
    : app.classList.contains('left-collapsed') ? 0 : (parseFloat(cs.getPropertyValue('--left-w')) || 280) + gap * 1.5;
  const right = hidden || compact.matches || app.classList.contains('right-collapsed') ? 0 : (parseFloat(cs.getPropertyValue('--right-w')) || 330) + gap * 1.5;
  const bottom = hidden ? 0 : ($('#bottom').offsetHeight || 40) + gap;
  viewer.setSafeInsets({ left, right, top: hidden ? 0 : top, bottom });
}
window.addEventListener('resize', () => updateInsets());

// top bar
const tb = (id, ic) => { const b = $(id); b.innerHTML = icon(ic); return b; };
tb('#btn-xray', 'xray').addEventListener('click', () => setXray(!state.xray));
tb('#btn-turn', 'turntable').addEventListener('click', () => setTurntable(!viewer.turntable));
tb('#btn-specs', 'specs').addEventListener('click', () => {
  const on = $('#specs').classList.contains('on') && !app.classList.contains('right-collapsed');
  showTab(on ? 'part' : 'specs');
});
tb('#btn-help', 'help').addEventListener('click', () => help.toggle());
const muteBtn = tb('#btn-mute', 'sound');
muteBtn.addEventListener('click', () => setMuted(!state.muted));
const savePref = (k, v) => { if (!SHOT) try { localStorage.setItem(k, String(v)); } catch {} };
$('#vol').addEventListener('input', (e) => {
  state.volume = +e.target.value; getSound()?.setVolume?.(state.volume);
  if (state.muted && state.volume > 0) setMuted(false);
  savePref('tg.volume', state.volume);
});
$('#bike-btn').addEventListener('click', () => picker.open(BIKES, specsFor, state.bikeId));
for (const b of document.querySelectorAll('#modes button[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));

function setMuted(m) {
  // un-muting with the slider at 0 would still be silent: bring the volume back up
  if (!m && state.muted && state.volume <= 0.001) { state.volume = 0.5; $('#vol').value = '0.5'; getSound()?.setVolume?.(state.volume); savePref('tg.volume', state.volume); }
  state.muted = m;
  savePref('tg.muted', m ? '1' : '0');
  muteBtn.innerHTML = icon(m ? 'mute' : 'sound');
  muteBtn.classList.toggle('on', m);
  getSound()?.setMuted?.(m);
}
function setTurntable(on) {
  viewer.setTurntable(on);
  $('#btn-turn').classList.toggle('on', viewer.turntable);
}

// view buttons
{
  const views = $('#views');
  const label = { side: 'Right', left: 'Left', front: 'Front', rear: 'Rear', top: 'Top', iso: '3/4', engine: 'Engine', cockpit: 'Cockpit' };
  VIEW_NAMES.forEach((v, i) => {
    if (v === 'engine') views.append(h('span.vsep'));
    views.append(h('button', { dataset: { view: v }, title: `${label[v]} view`, onclick: () => setView(v) }, label[v]));
  });
  views.append(h('span.vsep'), h('button', { title: 'Frame selection / whole bike (F)', onclick: () => frameSelection(), html: `${icon('target')}<span>Frame</span><kbd>F</kbd>` }));
}
function setView(v, { instant = false } = {}) {
  state.view = v;
  for (const b of document.querySelectorAll('#views button[data-view]')) b.classList.toggle('on', b.dataset.view === v);
  viewer.frameView(v, { instant });
  syncUrl();
}

// explode bar
const exSlider = $('#explode');
exSlider.addEventListener('input', () => { state.explodeAmount = +exSlider.value; explode.set(state.explodeAmount); syncUrl(); });
for (const b of document.querySelectorAll('[data-ex]')) b.addEventListener('click', () => { state.explodeAmount = +b.dataset.ex; explode.set(state.explodeAmount); exSlider.value = state.explodeAmount; syncUrl(); });
explode.onChange = (v) => { $('#explode-val').textContent = `${Math.round(v * 100)}%`; if (document.activeElement !== exSlider) exSlider.value = explode.target; };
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
    if (p) labels.showTip(partPicker.pointer.x, partPicker.pointer.y, p.name, GROUP_META[p.group]?.short || p.group, groupColor(p.group));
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
    inspector.show(p, describePart(p));
    if (!$('#inspector').classList.contains('on')) showTab('part');
    if (app.classList.contains('right-collapsed') && !SHOT) setCollapsed('right', false);
  } else inspector.clear();
  refreshStyles();
  syncUrl();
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
function flyToPart(id, { instant = false } = {}) {
  const box = partsBox([id]);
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
  else viewer.frameView(state.view === 'cockpit' ? 'iso' : state.view);
}

// ───────────────────────────── isolation / x-ray ─────────────────────────────
function focusIds() {
  if (!model) return null;
  if (state.isoParts.size) return [...state.isoParts];
  if (state.isoGroups.size) return model.parts.filter((p) => state.isoGroups.has(p.group)).map((p) => p.id);
  return null;
}
viewer.focusBox = () => { const ids = focusIds(); return ids ? partsBox(ids) : null; };

function refreshStyles() {
  if (!model) return;
  const iso = state.isoParts.size ? state.isoParts : null;
  const isoG = state.isoGroups.size ? state.isoGroups : null;
  styler.apply((p) => {
    const inIso = iso ? iso.has(p.id) : isoG ? isoG.has(p.group) : true;
    if (!inIso && p.id !== state.selected) return state.hideOthers ? 'hidden' : 'ghost';
    if (state.xray && styler.isShell(p.id) && p.id !== state.selected) return 'xray';
    return 'normal';
  });
  viewer.setContactVisible(!iso && !isoG);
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
  if (had) viewer.frameView(state.view === 'cockpit' ? 'iso' : state.view);
  syncUrl();
}
function setXray(on) {
  state.xray = on;
  $('#btn-xray').classList.toggle('on', on);
  refreshStyles();
  syncUrl();
}

// ───────────────────────────── modes ─────────────────────────────
let ride = null;
let rideActive = false;
let rideStatus = 'idle';

async function setMode(mode, { instant = false } = {}) {
  if (!model) { state.mode = mode; return; }
  const prev = state.mode;
  if (mode === prev && !instant) return;
  closeDrawing();
  if (prev === 'ride' && mode !== 'ride') exitRide();
  state.mode = mode;
  app.dataset.mode = mode;
  garageTouch?.cancelHold();
  for (const b of document.querySelectorAll('#modes button[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
  tree.setExplodeMode(mode === 'explode');
  if (mode === 'garage') {
    explode.set(0, { instant });
    labels.clear();
  } else if (mode === 'explode') {
    exSlider.value = state.explodeAmount;
    // frame the fully-exploded bike so the camera pulls back as it opens
    const keep = explode.value;
    explode.set(state.explodeAmount, { instant: true });
    model.root.updateMatrixWorld(true);
    const box = viewer.focusBox() || viewer.bikeBox();
    if (!instant) explode.set(keep, { instant: true });
    explode.set(state.explodeAmount, { instant });
    if (!P.view || !instant) {
      const dir = state.view === 'cockpit' ? new THREE.Vector3(0.95, 0.52, 1.05) : viewer.camera.position.clone().sub(viewer.controls.target);
      viewer.fitBox(box, { dir, padding: 1.08, instant });
    }
  } else if (mode === 'ride') {
    if (!SHOT) loading.show('Building the trail…', 'Terrain · trees · lighting');
    const tok = ++rideToken;
    try { await enterRide(tok); }
    finally { if (tok === rideToken && state.mode === 'ride') loading.hide(); }
  }
  setTimeout(updateInsets, 0);
  syncUrl();
}

function rideMessage(title, text, detail) {
  const el = $('#ride-msg');
  clear(el);
  if (!title) { el.classList.remove('on'); return; }
  el.append(h('div.ride-card', h('h3', title), h('p', text), detail ? h('pre', detail) : null,
    h('button.btn.primary', { onclick: () => setMode('garage') }, 'Back to the garage')));
  el.classList.add('on');
}

let rideToken = 0;       // bumped on every enter/exit: a ride start that was overtaken (G, bike switch, R again) bails out
async function enterRide(tok) {
  const stale = () => tok !== rideToken || state.mode !== 'ride';
  // reset garage-only state
  select(null);
  setHover(null);
  state.isoGroups.clear(); state.isoParts.clear();
  const wasX = state.xray; setXray(false); state._xrayBeforeRide = wasX;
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
  const mod = await loadOptional('./sim/ride.js');
  if (stale()) return;
  if (!mod?.RideMode) {
    rideStatus = 'missing';
    rideMessage('Ride mode is still in the workshop', 'The ride simulator module (src/sim/ride.js) is not available in this build yet. Everything else — garage, exploded view, engine — works.', optionalErrors['./sim/ride.js']);
    return;
  }
  let r = null;
  try {
    const sim = engine.sim;
    engine.paused = true;
    r = ride = new mod.RideMode({ viewer, sound: ensureSound(), hudRoot: $('#ride-hud') });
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
    rideMessage('Ride mode failed to start', 'The ride simulator threw an error while starting. You can keep using the garage.', String(e?.stack || e));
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
function renderBikeHeader() {
  const entry = bikeById(state.bikeId);
  const s = specs;
  const name = s?.name || entry?.name || state.bikeId;
  const maker = s?.maker || name.split(' ')[0];
  $('#bike-btn .bb-maker').textContent = maker;
  $('#bike-btn .bb-name').textContent = name.replace(maker, '').trim() || name;
  $('#bike-btn .bb-years').textContent = shortYears(s?.years);
  $('#bike-btn').title = `${[s?.years, s?.variant].filter(Boolean).join(' · ')}\n\nChoose bike (B)`;
  document.title = `${name} — Thumper Garage`;
  const colors = $('#colors');
  clear(colors);
  const list = Array.isArray(s?.colors) ? s.colors : [];
  if (list.length > 1) {
    list.forEach((c, i) => colors.append(h('button.swatch', {
      class: `swatch${i === state.colorIndex ? ' on' : ''}`, title: c.name || `Scheme ${i + 1}`,
      'aria-label': c.name || `Scheme ${i + 1}`, 'aria-pressed': String(i === state.colorIndex),
      onclick: () => { if (i !== state.colorIndex) switchBike(state.bikeId, { colorIndex: i, keepCamera: true }); },
    }, h('i', { style: { background: `conic-gradient(${c.primary || '#888'} 0 50%, ${c.secondary || c.primary || '#555'} 50% 75%, ${c.frame || c.accent || '#222'} 75%)` } }),
    c.reference && h('b', { 'aria-hidden': 'true' }, c.reference[0].toUpperCase()))));
  }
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
  loading.show(`Building ${s?.name || entry.name}…`, colorIndex ? (s?.colors?.[colorIndex]?.name || '') : 'machining parts · torquing bolts');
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
      m = def.build({ THREE, specs: s, colorIndex });
    } finally { console.warn = origWarn; }
    if (m && typeof m.then === 'function') m = await m;
    if (!m || !m.root || !Array.isArray(m.parts)) throw new Error('build() did not return a BikeModel');
    if (!m._finalized) m.finalize();
  } catch (e) {
    if (token !== loadToken) return;
    console.error(`[app] building ${id} failed`, e);
    warnings.push(`build failed: ${e.message}`);
    toasts.show(`${entry.name} failed to build — showing a placeholder instead.`, { kind: 'error', title: 'Bike module error', detail: String(e?.stack || e).split('\n').slice(0, 5).join('\n'), timeout: 12000 });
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
  else { state.mode = 'garage'; app.dataset.mode = 'garage'; for (const b of document.querySelectorAll('#modes button[data-mode]')) b.classList.toggle('on', b.dataset.mode === 'garage'); }
  if (!keepCamera && state.mode !== 'ride') setView(state.view, { instant: !appReady });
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
  else if (state.selected) select(state.selected); // outline + inspector on the (possibly regenerated) meshes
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
const cfgBtn = h('button.cfg-mode', { title: 'Configurator: paint, wheels, tyres, exhaust, intake, accessories (C)' }, 'Configure', h('i.dot'));
$('#modes').append(cfgBtn);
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
      onToggle: () => { updateCfgButton(); updateInsets(); syncUrl(); },
    });
    cfg.on('change', () => { updateCfgButton(); if (appReady) syncUrl(); });
    updateCfgButton();
    updateInsets();
  } catch (e) {
    console.error('[app] configurator failed to start', e);
    cfgBtn.disabled = true; cfgBtn.title = `Configurator unavailable: ${e.message}`;
  }
}

// compact portrait quick engine strip (Start / Stop + hold Rev)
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

let urlTimer = 0;
function syncUrl() {
  if (SHOT || !appReady) return;
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    const q = new URLSearchParams();
    q.set('bike', state.bikeId);
    if (Q.has('quality')) q.set('quality', Q.get('quality'));
    if (Q.get('preload') === '0') q.set('preload', '0');
    // The lazy ride module reads these at entry, after the garage may have
    // rewritten the URL for a view change, paint selection or inspection.
    for (const key of ['game', 'cam', 'assist', 'menu', 'tod', 'internals']) {
      if (Q.has(key)) q.set(key, Q.get(key));
    }
    if (state.mode !== 'garage') q.set('mode', state.mode);
    if (state.view && state.view !== 'iso') q.set('view', state.view);
    if (state.mode === 'explode') q.set('explode', String(+state.explodeAmount.toFixed(2)));
    if (state.isoGroups.size) q.set('groups', [...state.isoGroups].join(','));
    if (state.selected) q.set('part', state.selected);
    if (state.xray) q.set('xray', '1');
    if (state.colorIndex) q.set('color', String(state.colorIndex));
    if ($('#specs').classList.contains('on')) q.set('tab', 'specs');
    // the configurator's build (?cfg=… — written by the configurator too; this rebuild must keep it)
    if (cfg?.config && cfg.config.bike === state.bikeId && !isStock(cfg.config)) q.set('cfg', cfg.encode());
    if (cfg?.panel?.isOpen) q.set('config', '1');
    history.replaceState(null, '', `${location.pathname}?${q.toString()}`);
  }, 250);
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
      rideMessage('Ride mode crashed', 'The ride simulator threw an error.', String(e?.stack || e));
      rideActive = false;
    }
    return;
  }
  partPicker.update();
  if (explode.update(dt)) viewer.requestShadowUpdate();
  const st = engine.update(dt);
  try { model.pose(st); } catch (e) {
    if (!poseErrorShown) { poseErrorShown = true; console.error('[app] model.pose() threw (bike onPose bug?)', e); toasts.show(String(e?.message || e), { kind: 'error', title: 'Bike animation error', timeout: 8000 }); }
  }
  // keep rendering while anything in the engine moves (sim rpm decays asymptotically → thresholds)
  if (Math.abs(st.rpm) > 1 || st.kick > 0.001 || Math.abs(st.crankAngle - lastCrank) > 1e-4 ||
      st.throttle > 0.001 || st.speed > 0.01 || st.shiftPedal !== lastShiftPedal) {
    viewer.requestShadowUpdate();
    lastCrank = st.crankAngle;
    lastShiftPedal = st.shiftPedal;
  }
  // callouts
  const items = [];
  const exMode = state.mode === 'explode';
  if (exMode && state.labels && explode.value > 0.12) {
    const vis = (p) => { const s = styler.styleOf(p.id); return s !== 'hidden' && s !== 'ghost'; };
    const { w, h: hh } = viewer.size;
    for (const a of explode.groupAnchors(vis)) {
      _tmp.copy(a.anchor).project(viewer.camera);
      const sx = (_tmp.x * 0.5 + 0.5) * w, sy = (-_tmp.y * 0.5 + 0.5) * hh;
      if (_tmp.z > 1 || sx < viewer._insets.left || sx > w - viewer._insets.right || sy < viewer._insets.top || sy > hh - viewer._insets.bottom) continue;
      items.push({ key: `g:${a.group}`, title: GROUP_META[a.group]?.short || a.group, sub: `${a.count}`, color: groupColor(a.group), anchor: a.anchor });
    }
  }
  if (state.selected && state.labels) {
    const p = model.partById.get(state.selected);
    const anchor = explode.partCenter(p.id, _tmp).clone();
    // no callout for a selected part that is off screen (e.g. the handlebar in the engine close-up):
    // it used to pin to the top edge with its leader line running out of the view
    _tmp.copy(anchor).project(viewer.camera);
    if (_tmp.z <= 1 && Math.abs(_tmp.x) <= 1 && Math.abs(_tmp.y) <= 1) items.push({ key: `p:${p.id}`, title: p.name, sub: '', color: '#ffb12b', anchor, highlight: true });
  }
  if (items.length) labels.update(viewer.camera, viewer.size, items, viewer._insets, (key) => {
    if (key.startsWith('g:')) isolateGroup(key.slice(2), false);
    else if (key.startsWith('p:')) flyToPart(key.slice(2));
  }, screenRectOf(labelBox()));
  else labels.clear();
  if (state.hovered && state.hovered === state.selected && state.labels) labels.hideTip();
  else if (state.hovered && partPicker.pointer.inside && partPicker.lastHit) {
    const p = model.partById.get(state.hovered);
    if (p) labels.showTip(partPicker.pointer.x, partPicker.pointer.y, p.name, GROUP_META[p.group]?.short || p.group, groupColor(p.group));
  }
});

// model footprint used to keep callout columns clear of the bike (recomputed when the explode changes)
let _lbBox = null, _lbKey = '';
function labelBox() {
  const key = `${explode.value.toFixed(3)}|${state.isoGroups.size}|${state.isoParts.size}|${state.hideOthers}`;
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
const VIEW_CYCLE = ['iso', 'side', 'front', 'left', 'rear', 'top', 'engine', 'cockpit'];
window.addEventListener('keydown', (e) => {
  if (drawingDialog?.open || (e.target.closest?.('#specs') && ['Enter', ' ', 'Tab'].includes(e.key))) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if ((tag === 'input' && e.target.type !== 'range') || tag === 'textarea') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  const bikeIndex = bikeIndexForEvent(e, BIKES.length);
  // ride mode owns the keyboard except: G / Esc (back to garage), M (mute), B (bike picker), number keys (switch bike)
  if (state.mode === 'ride' && rideActive && !['g', 'm', 'b', 'G', 'M', 'B', 'Escape'].includes(k) && bikeIndex < 0) return;
  if (k === '?' || (k === '/' && e.shiftKey)) { help.toggle(); e.preventDefault(); return; }
  if (k === 'Escape') {
    if (help.isOpen) return help.close();
    if (picker.isOpen) return picker.close();
    if (state.mode === 'ride') { setMode('garage'); return; }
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
      toasts.show(`${ab.active}: ${o?.name || id}${o?.virtual ? ' — virtual (sound-sim archetype)' : ''}`, { timeout: 1800 });
      break;
    }
    case 'm': setMuted(!state.muted); break;
    case ',': engine.cycleSlowmo(1); break;
    case '.': engine.cycleSlowmo(-1); break;
    case '[': case ']': {
      if (state.mode !== 'explode') setMode('explode');
      state.explodeAmount = Math.min(1, Math.max(0, state.explodeAmount + (k === ']' ? 0.1 : -0.1)));
      explode.set(state.explodeAmount); exSlider.value = state.explodeAmount; syncUrl();
      break;
    }
    case '/': tree.focusSearch(); if (app.classList.contains('left-collapsed')) setCollapsed('left', false); e.preventDefault(); break;
    case 'tab': {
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
  if (SHOT || document.hidden || state.mode === 'ride' || Q.get('preload') === '0') return;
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
  warmTrail();
  const bootModules = Promise.all([
    loadOptional('./data/specs.js'), loadOptional('./sim/engine-sim.js'), loadOptional('./audio/engine-sound.js'),
    loadOptional('./audio/physical/index.js'), loadOptional('./audio/exhausts.js'),
  ]);
  const urlCfg = Q.has('cfg') ? decodeConfig(Q.get('cfg')) : null;
  const id = bikeById(P.bike) ? P.bike : urlCfg && bikeById(urlCfg.bike) ? urlCfg.bike : BIKES[0].id;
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
      if (kind === 'legacy' && hub.prefer === 'physical' && reason) toasts.show(`Using the classic engine sound: ${reason}.`, { kind: 'warn', title: 'Physical sound unavailable', timeout: 5000 });
      updateReport();
    },
  });
  if (P.sound) hub.prefer = P.sound;

  // a ?cfg= build link names its bike + colour scheme (used when the URL has no bike / color of its own);
  // without one, the bike's last build (localStorage) gives the colour scheme, so the bike is built once
  if (Q.has('cfg') && !urlCfg) toasts.show('The build code in this link is not valid — showing the stock bike.', { kind: 'warn' });
  const lastCfg = !SHOT && !urlCfg ? loadLast(id) : null;
  const startColor = P.color != null ? P.color : urlCfg?.bike === id ? urlCfg.paint : lastCfg?.paint || 0;
  if (P.bike && !bikeById(P.bike)) toasts.show(`Unknown bike "${P.bike}" — loading ${BIKES[0].name}.`, { kind: 'warn' });
  if (P.view && VIEW_NAMES.includes(P.view)) state.view = P.view;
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
  const mode = P.mode || (P.explode != null && P.explode > 0 ? 'explode' : 'garage');
  if (mode === 'explode') await setMode('explode', { instant: true });
  if (P.rpm != null) engine.forcedRpm = Math.max(0, P.rpm);
  if (P.part) {
    if (model.partById.has(P.part)) select(P.part);
    else toasts.show(`No part "${P.part}" on this bike.`, { kind: 'warn' });
  }
  refreshStyles();
  model.root.updateMatrixWorld(true);
  if (mode !== 'ride') {
    if (P.part && model.partById.has(P.part) && !P.view) flyToPart(P.part, { instant: true });
    else if (state.isoGroups.size && !P.view) viewer.fitBox(partsBox(focusIds()), { dir: new THREE.Vector3(0.95, 0.52, 1.05), padding: 1.12, instant: true });
    else setView(state.view, { instant: true });
  }
  if (mode === 'ride') {
    await setMode('ride');
    if (rideActive && P.t) {
      const steps = Math.round(P.t * 60);
      for (let i = 0; i < steps; i++) { try { ride.update(1 / 60); } catch (e) { console.error(e); break; } }
    }
  }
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
  updateReport();
  window.__ready = true;
  syncUrl();
}

window.__app = {
  viewer, explode, styler, engine, state, get model() { return model; }, get specs() { return specs; }, get config() { return cfg; },
  get sound() { return sound; }, get soundUnlocked() { return soundUnlocked; }, get ride() { return ride; }, get rideActive() { return rideActive; },
  select, setMode, setView, switchBike, setXray, isolateGroup, isolateParts, clearIsolation, flyToPart, updateReport,
};

boot().catch((e) => {
  console.error('[app] boot failed', e);
  toasts.show(String(e?.message || e), { kind: 'error', title: 'Startup failed', timeout: 0 });
  window.__report = { error: String(e?.message || e) };
  window.__ready = true;
});
