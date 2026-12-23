// ─────────────────────────────────────────────────────────────────────────────
// Configurator core — wires option data + slots + sound + URL/storage to the running app.
//
//   import { initConfigurator } from './config/index.js';
//   const cfg = initConfigurator(app, { mount: document.body, open: false, button: '#topbar .top-right' });
//
// `app` (duck-typed; everything optional except `model`):
//   model            (getter) current BikeModel            specs (getter) SPECS[id] of the current bike
//   state.bikeId     current bike id                       state.colorIndex  current colour scheme index
//   sound            (getter) PhysicalEngineSound | EngineSound | null   → setExhaust(id,{instant,knobs}), setIntake(id)
//   switchBike(id, { colorIndex, keepCamera })             used for paint (rebuild) and ?cfg= links to another bike
//   setColorScheme?(index)                                 preferred over switchBike for paint if present
//   viewer?.requestShadowUpdate?()                         called after visual changes
//   onModelChange?(cb) → unsubscribe                       optional; otherwise app.model is polled (5×/s)
//   onConfigPartsChanged?(info)                            called after runtime parts were added/removed (parts tree refresh)
//   beforeConfigApply?()                                   called right before the scene is edited (restore picking/x-ray
//                                                          materials first, so a styler reset can't undo a rim finish)
// A sound with abState()/setAB()/toggleAB() (SoundHub) owns the A/B pair: the configurator, the engine panel and the
// A / Y keys then share one pair. opts.persist: remember the current build per bike (localStorage, restored on load).
// Returns a controller: { config, options, slots, notes, open(), close(), toggle(), setConfig(partial), reset(),
//   setAB(slot,id), toggleAB(), encode(), shareUrl(), undo(), redo(), random(seed), stats(), on(evt, cb), refresh(), dispose() }
// Events: 'change' (cfg), 'applied' ({notes, hidden, runtime}), 'sound' ({ok, reason}), 'model' (model).
// ─────────────────────────────────────────────────────────────────────────────
import { buildOptions, resolveConfig, stockConfig, CONFIG_BIKES } from './options.js';
import { normalizeConfig, encodeConfig, decodeConfig, shareUrl, isStock, loadLast, saveLast, yieldTo } from './state.js';
import { resolveSlots, applyConfig, recolourConfig, resetModel } from './slots.js';
import { loadShop, needsShop, shop } from './shop.js';
import { buildStats } from './stats.js';

export { buildOptions, resolveConfig, stockConfig, CONFIG_BIKES } from './options.js';
export { loadShop } from './shop.js';
export { normalizeConfig, encodeConfig, decodeConfig, saveBuild, listBuilds, deleteBuild, shareUrl, isStock, loadLast, saveLast } from './state.js';
export { resolveSlots, applyConfig, resetModel, registerRuntimePart, unregisterRuntimePart, configuredExhaustOutlet } from './slots.js';
export { buildPartsList, schemeParts, partsListText } from './parts-list.js';

export function createConfigurator(app, opts = {}) {
  const listeners = new Map();
  const emit = (e, d) => { for (const cb of listeners.get(e) || []) { try { cb(d); } catch (err) { console.error(err); } } };
  const bikeOf = () => app.state?.bikeId || app.model?.id || null;
  const specsOf = () => { try { return app.specs || null; } catch { return null; } };
  const ctl = {
    config: null, options: null, slots: null, notes: [], model: null, sound: null, soundStatus: { ok: false, reason: 'engine sound not started yet' },
    on(e, cb) { if (!listeners.has(e)) listeners.set(e, new Set()); listeners.get(e).add(cb); return () => listeners.get(e).delete(cb); },
  };
  ctl._emit = emit;

  // ── initial config: ?cfg= (if it is for this bike) else stock with the app's colour scheme ──
  let pendingUrl = null;
  // A/B pair: the sound hub's (shared with the engine panel / keys) when it has one, else a local pair
  let localAB = { A: null, B: null, active: null };
  const hubAB = () => { const s = app.sound; return s && typeof s.abState === 'function' && typeof s.toggleAB === 'function' && (!s.bikeId || s.bikeId === ctl.config?.bike) ? s : null; };
  Object.defineProperty(ctl, 'ab', { enumerable: true, get() { const s = hubAB(); if (s) { try { return s.abState(); } catch { /* */ } } return localAB; } });
  const persist = () => { if (opts.persist && ctl.config) saveLast(ctl.config); };
  try {
    const q = new URLSearchParams(globalThis.location?.search || '');
    if (q.has('cfg')) pendingUrl = decodeConfig(q.get('cfg'));
  } catch {}

  function ensureBike() {
    const bike = bikeOf();
    if (!app.model || !CONFIG_BIKES.includes(bike) || (app.model?.id && app.model.id !== bike)) {
      if (ctl.config) {
        ctl.config = ctl.model = ctl.options = ctl.slots = ctl.sound = sent = null;
        ctl.notes = [];
        ctl.soundStatus = { ok: false, reason: 'No configurable bike' };
        localAB = { A: null, B: null, active: null };
        emit('change', null);
      }
      return false;
    }
    if (!ctl.config || ctl.config.bike !== bike) {
      const colorIndex = app.state?.colorIndex ?? 0;
      const last = opts.persist && !(pendingUrl && pendingUrl.bike === bike) ? loadLast(bike) : null;
      if (pendingUrl && pendingUrl.bike === bike) { ctl.config = normalizeConfig({ ...pendingUrl, paint: pendingUrl.paint }, specsOf()); pendingUrl = null; touched = true; }
      else if (last) { ctl.config = normalizeConfig({ ...last, paint: colorIndex }, specsOf()); touched = true; } // the bike's last build (paint = what was built)
      else { ctl.config = normalizeConfig(stockConfig(bike, { colorIndex }), specsOf()); touched = false; }
      if (ctl.config.paint !== colorIndex && ctl.config.bike === bike) {
        // URL asked for another scheme than the one built: rebuild once
        applyPaint(ctl.config.paint);
      }
      ctl.options = buildOptions(bike, specsOf());
      localAB = { A: ctl.config.exhaust, B: null, active: 'A' };
      if (!touched) adoptSoundChoice();
      emit('change', ctl.config);
    }
    return true;
  }

  // The sound hub remembers an exhaust/intake per bike (engine panel, localStorage). Until the user picks one in the
  // configurator (or a ?cfg= link does), the configurator adopts the hub's choice instead of overriding it.
  let touched = false;
  function adoptSoundChoice() {
    const s = app.sound;
    if (touched || !s || !ctl.config || (s.bikeId && s.bikeId !== ctl.config.bike)) return false;
    const o = buildOptions(ctl.config.bike, specsOf());
    const ex = s.exhaustId, ins = s.intakeId;
    const patch = {};
    if (ex && ex !== ctl.config.exhaust && o.exhaust.some((x) => x.id === ex)) patch.exhaust = ex;
    if (ins && ins !== ctl.config.intake && o.intake.some((x) => x.id === ins)) patch.intake = ins;
    if (!Object.keys(patch).length) return false;
    ctl.config = normalizeConfig({ ...ctl.config, ...patch }, specsOf());
    localAB.A = ctl.config.exhaust;
    return true;
  }

  function applyPaint(index) {
    const m = app.model;
    if (m?.slots?.paint?.setScheme) { m.slots.paint.setScheme(index); return; }
    if (typeof app.setColorScheme === 'function') { app.setColorScheme(index); return; }
    if (typeof app.switchBike === 'function') { app.switchBike(ctl.config.bike, { colorIndex: index, keepCamera: true }); return; }
    ctl.notes.push('Paint: the app exposes no colour-scheme switch.');
  }

  function applyVisual() {
    const m = app.model;
    if (!m || !ctl.config || m.id !== ctl.config.bike && bikeOf() !== ctl.config.bike) return;
    if (ctl.model !== m) {
      ctl.model = m; ctl.slots = resolveSlots(m);
      m.geometry.stock ??= { rearWheelRadius: m.geometry.rearWheelRadius, seatY: m.geometry.seat?.y ?? 0 }; // stock stance, for the summary
      emit('model', m);
    }
    const R = resolveConfig(ctl.config, specsOf());
    if (needsShop(R) && !shop()) { // first custom build of this visit: the bike changes as soon as the shop has arrived
      ctl.settled = loadShop().then(applyVisual, (e) => { console.error('[config] custom shop failed to load', e); ctl.notes = ['The custom shop could not be loaded. Check the connection and try again.']; emit('applied', { notes: ctl.notes, hidden: [], runtime: [] }); });
      return;
    }
    if (ctl.slots && recolourConfig(m, R)) { app.viewer?.invalidate(); return; } // only colours moved: nothing was rebuilt, the picture still has to be drawn
    let res = { notes: [], hidden: [], runtime: [] };
    try { app.beforeConfigApply?.(); } catch (e) { console.warn(e); }
    try { res = applyConfig(m, ctl.slots, R); } catch (e) { console.error('[config] apply failed', e); res.notes.push(`apply failed: ${e.message}`); }
    ctl.notes = res.notes;
    m.geometry.buildKg = buildStats(ctl.config, specsOf())?.kg.delta || 0; // Ride rides the built weight
    try { app.viewer?.requestShadowUpdate?.(); } catch {}
    try { app.onConfigPartsChanged?.(res); } catch (e) { console.warn(e); }
    emit('applied', res);
  }

  // what was last sent to the sound, so a pick that came FROM the sound (engine panel, A/B key) is not echoed back
  // (an echo would restart the exhaust crossfade right after an instant A/B swap)
  let sent = null, echo = false;
  function applySound(instant = false) {
    const s = app.sound;
    ctl.sound = s || null;
    if (!s) { ctl.soundStatus = { ok: false, reason: 'engine sound not started yet (press Start / S)' }; emit('sound', ctl.soundStatus); return; }
    if (typeof s.setExhaust !== 'function') { ctl.soundStatus = { ok: false, reason: 'the active engine-sound module has no exhaust model (needs PhysicalEngineSound)' }; emit('sound', ctl.soundStatus); return; }
    try {
      const R = resolveConfig(ctl.config, specsOf());
      if (s.bikeId && s.bikeId !== ctl.config.bike) { ctl.soundStatus = { ok: false, reason: 'sound is on another bike' }; emit('sound', ctl.soundStatus); return; }
      const knobs = R.exhaust.knobs || {};
      const kk = JSON.stringify(knobs);
      const same = (cur, id) => cur != null && cur === id;
      if (!echo && !(same(s.exhaustId, R.exhaust.id) && sent?.s === s && sent.knobs === kk)) s.setExhaust(R.exhaust.id, { instant, knobs });
      if (!echo && R.intake && typeof s.setIntake === 'function' && !same(s.intakeId, R.intake.id)) s.setIntake(R.intake.id);
      sent = { s, knobs: kk };
      ctl.soundStatus = s.engine === 'legacy'
        ? { ok: false, exhaust: R.exhaust.id, intake: R.intake?.id, reason: 'The classic engine sound is playing (physical model unavailable or switched off) — it ignores the exhaust and intake.' }
        : { ok: true, exhaust: R.exhaust.id, intake: R.intake?.id };
    } catch (e) { ctl.soundStatus = { ok: false, reason: `sound: ${e.message}` }; }
    emit('sound', ctl.soundStatus);
  }

  function syncUrl() {
    if (opts.url === false || !globalThis.history?.replaceState) return;
    try {
      const u = new URL(location.href);
      if (isStock(ctl.config) && !opts.alwaysUrl) u.searchParams.delete('cfg'); else u.searchParams.set('cfg', encodeConfig(ctl.config));
      history.replaceState(history.state, '', u);
    } catch {}
  }

  // ── undo / redo: whole configurations of this bike, newest last. Quick changes of the same thing (dragging a colour)
  // collapse into one step. ──
  const past = [], future = [];
  let lastEdit = { what: null, at: 0 };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const remember = (prev, what) => {
    const now = Date.now();
    if (!(what && what === lastEdit.what && now - lastEdit.at < 1200)) { past.push(prev); if (past.length > 60) past.shift(); }
    lastEdit = { what, at: now }; future.length = 0;
  };
  ctl.canUndo = () => past.some((c) => c.bike === ctl.config?.bike);
  ctl.canRedo = () => future.some((c) => c.bike === ctl.config?.bike);
  const step = (from, to) => {
    while (from.length && from.at(-1).bike !== ctl.config?.bike) from.pop();
    const c = from.pop();
    if (!c) return false;
    to.push(ctl.config); lastEdit = { what: null, at: 0 };
    ctl.replaceConfig(c, { history: false });
    return true;
  };
  ctl.undo = () => step(past, future);
  ctl.redo = () => step(future, past);

  /** Change some fields. `custom` replaces the whole paint job (null = factory paint); left out, it stays. */
  ctl.setConfig = (partial = {}, { instantSound = false, history = true, edit = null } = {}) => {
    if (!ensureBike()) return null;
    const prev = ctl.config;
    if (partial.exhaust || partial.intake || partial.discs != null) touched = true;
    const picks = Object.entries(partial.acc || {}), give = picks.length === 1 ? yieldTo(prev, ...picks[0]) : partial.intake && !picks.length ? yieldTo(prev, 'intake', partial.intake) : {};
    const next = normalizeConfig({ ...prev, ...partial, acc: { ...prev.acc, ...give, ...(partial.acc || {}) }, bike: prev.bike }, specsOf());
    if (history && !same(prev, next)) remember(prev, edit);
    ctl.config = next;
    if (partial.exhaust && !hubAB() && localAB.active) localAB[localAB.active] = next.exhaust;
    if (next.paint !== prev.paint) applyPaint(next.paint); // rebuild → model change → applyVisual
    applyVisual();
    if (next.exhaust !== prev.exhaust || next.intake !== prev.intake || next.discs !== prev.discs) applySound(instantSound);
    syncUrl();
    persist();
    emit('change', next);
    return next;
  };
  /** Fit a complete build: everything it does not mention goes back to stock. */
  ctl.replaceConfig = (cfg, o) => {
    const st = stockConfig(ctl.config?.bike || bikeOf());
    return ctl.setConfig({ ...st, ...cfg, acc: { ...st.acc, ...(cfg.acc || {}) }, custom: cfg.custom || null }, o);
  };
  ctl.reset = () => ctl.replaceConfig(stockConfig(ctl.config?.bike || bikeOf(), { colorIndex: ctl.config?.paint ?? 0 }));
  ctl.random = async (seed) => { const { randomConfig } = await loadShop(); return ctl.config && ctl.replaceConfig(randomConfig(ctl.config.bike, seed, specsOf())); };
  ctl.setAB = (slot, id) => {
    const s = hubAB();
    if (s) { touched = true; s.setAB(slot, id); } // the hub swaps the sound if `slot` is the active one → 'tg:sound' → setConfig
    else localAB[slot] = id;
    emit('change', ctl.config);
  };
  ctl.toggleAB = () => {
    const s = hubAB();
    if (s) {
      touched = true;
      const id = s.toggleAB(); // instant swap in the hub → 'tg:sound' → onSound → setConfig (visual follows)
      if (id && id !== ctl.config?.exhaust) ctl.setConfig({ exhaust: id, discs: null });
      emit('change', ctl.config);
      return ctl.config;
    }
    const nextSlot = localAB.active === 'A' ? 'B' : 'A';
    const id = localAB[nextSlot];
    if (!id) return null;
    localAB.active = nextSlot;
    return ctl.setConfig({ exhaust: id }, { instantSound: true });
  };
  /** @param {object} [cfg] a partial build (a preset); left out: the current one */
  ctl.encode = (cfg) => ctl.config && encodeConfig(cfg ? ctl.normalize({ ...stockConfig(ctl.config.bike), ...cfg, acc: { ...stockConfig(ctl.config.bike).acc, ...cfg.acc } }) : ctl.config);
  ctl.normalize = (cfg) => normalizeConfig({ ...cfg, bike: ctl.config.bike }, specsOf());
  /** weight, power, sound and stance of the current build */
  ctl.stats = () => ctl.config && buildStats(ctl.config, specsOf(), app.model?.id === ctl.config.bike ? app.model.geometry : null);
  ctl.shareUrl = () => ctl.config && shareUrl(ctl.config);
  ctl.loadCode = (code) => {
    const c = decodeConfig(code);
    if (!c) return false;
    if (c.bike !== bikeOf()) { pendingUrl = c; app.switchBike?.(c.bike, { colorIndex: c.paint, keepCamera: false }); return true; }
    ctl.replaceConfig(c);
    return true;
  };
  ctl.refresh = () => { if (!ensureBike()) return; ctl.model = null; applyVisual(); applySound(true); };

  // ── follow the app (bike switches, paint rebuilds, sound unlock) ──
  let lastModel = null, lastSound = null, lastBike = null;
  const tick = () => {
    const m = app.model, s = app.sound;
    if (m !== lastModel || lastBike !== bikeOf()) {
      lastBike = bikeOf();
      lastModel = m;
      if (ensureBike()) {
        // a rebuild for paint keeps the rest of the build
        if (ctl.config.paint !== (app.state?.colorIndex ?? ctl.config.paint)) ctl.config = normalizeConfig({ ...ctl.config, paint: app.state.colorIndex }, specsOf());
        ctl.options = buildOptions(ctl.config.bike, specsOf());
        applyVisual(); applySound(true); lastSound = s; persist(); emit('change', ctl.config);
      }
    }
    if (s !== lastSound) {
      lastSound = s;
      if (ctl.config) { if (adoptSoundChoice()) { applyVisual(); syncUrl(); emit('change', ctl.config); } applySound(true); }
    }
  };
  // keep in step with exhaust / intake changes made elsewhere (engine panel → SoundHub broadcasts 'tg:sound')
  const onSound = (e) => {
    const d = e.detail || {};
    if (d.type === 'ab' && ctl.config && d.bike === ctl.config.bike) { emit('change', ctl.config); return; }
    if (!ctl.config || d.bike !== ctl.config.bike || !d.id) return;
    echo = true;
    try { onSoundPick(d); } finally { echo = false; }
  };
  const onSoundPick = (d) => {
    if (d.type === 'exhaust' && d.id !== ctl.config.exhaust && ctl.options?.exhaust.some((x) => x.id === d.id)) ctl.setConfig({ exhaust: d.id, discs: null });
    if (d.type === 'intake' && d.id !== ctl.config.intake && ctl.options?.intake.some((x) => x.id === d.id)) ctl.setConfig({ intake: d.id });
  };
  globalThis.addEventListener?.('tg:sound', onSound);
  const unsub = typeof app.onModelChange === 'function' ? app.onModelChange(() => tick()) : null;
  const timer = setInterval(tick, opts.pollMs ?? 200);
  tick();

  ctl.dispose = () => { clearInterval(timer); unsub?.(); globalThis.removeEventListener?.('tg:sound', onSound); if (app.model) resetModel(app.model); listeners.clear(); };
  return ctl;
}

export const loadConfiguratorPanel = () => import('../ui/configurator.js').then(async (m) => { await m.textReady; return m; });

/**
 * Create the configurator and its UI panel. The UI module is loaded lazily (keeps CSS out of Node tests).
 * @param {object} app see createConfigurator
 * @param {{mount?:HTMLElement, open?:boolean, button?:string|HTMLElement|false, dock?:'right'|'left', onToggle?:(open)=>void,
 *          url?:boolean, persist?:boolean, pollMs?:number, panelModule?:Promise<object>}} [opts]
 * @returns {Promise<object>} controller with `.panel`
 */
export async function initConfigurator(app, opts = {}) {
  const ctl = createConfigurator(app, opts);
  if (typeof document === 'undefined') return ctl;
  const wantOpen = opts.open || /[?&](config=1|cfgtab=)/.test(globalThis.location?.search || '');
  await Promise.all([ctl.settled, wantOpen && loadShop().catch(() => {})]);
  const { ConfiguratorPanel } = await (opts.panelModule ?? loadConfiguratorPanel());
  ctl.panel = new ConfiguratorPanel(ctl, { mount: opts.mount || document.body, button: opts.button, app, dock: opts.dock });
  ctl.panel.onToggle = (on) => { try { opts.onToggle?.(on); } catch (e) { console.warn(e); } ctl._emit?.('panel', on); };
  ctl.open = (tab) => ctl.panel.open(tab);
  ctl.close = () => ctl.panel.close();
  ctl.toggle = () => ctl.panel.toggle();
  const q = new URLSearchParams(globalThis.location?.search || '');
  if (opts.open || q.get('config') === '1' || q.has('cfgtab')) ctl.panel.open(q.get('cfgtab') || undefined);
  return ctl;
}
