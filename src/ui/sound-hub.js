// ─────────────────────────────────────────────────────────────────────────────
// SoundHub — the app's ONE engine-sound object (window.__app.sound). Implements the EngineSound
// contract (ARCHITECTURE.md → Audio) and picks the engine behind it:
//
//   'physical'  PhysicalEngineSound (src/audio/physical/index.js): 0-D cylinder + exhaust/intake
//               waveguides in an AudioWorklet. Exhaust / intake / listener choices, crank angle on the
//               audio clock, visual state (PV loop, pipe pressures). DEFAULT.
//   'legacy'    the old EngineSound (src/audio/engine-sound.js). Automatic FALLBACK when there is no
//               AudioWorklet (insecure origin, old browser), the physical worklet fails to load / stalls /
//               errors, the worklet's CPU use stays too high, or the machine is low-end (≤ 2 cores).
//               Also selectable by the user (engine panel → Sound → "Classic") and `?sound=legacy`.
//
// On top of the physical engine the hub adds (src/ui/sound-layers.js):
//   • (removed 2026-12-17 at the user's request: the gear-change click layer; shift/neutral sfx are dropped)
//     (A/B in tools/shift-ab.mjs: the physical shift transient alone is ~5 dB less crisp),
//   • ride ambience: tyre hum / surface noise (dirt, gravel crackle, grass swish, rock clatter, mud/water
//     slosh, sand hiss, asphalt) and helmet wind buffeting, by speed and surface,
//   • a spatial stage after the engine: distance gain + air absorption + a propagation DelayNode whose
//     changing delay produces a true doppler shift for the trackside / orbit cameras (setSpatial()).
//
// Extra API (no-ops / null on the legacy engine where it makes no sense):
//   setExhaust(id, {instant, knobs}) setIntake(id) setListener(name) exhaustOptions(bike) intakeOptions(bike)
//   setAB('A'|'B', exhaustId) toggleAB() → id      getVisualState() getCrank()
//   crankAngle(prevAccumulated, dt) → accumulated BikeModel crank angle locked to the audio clock (or null)
//   setSpatial({ distance, enabled } | null)  setEngine('physical'|'legacy')  controls (last update(), for tests)
// Events: window 'tg:sound' CustomEvent { detail: { type: 'exhaust'|'intake'|'listener'|'engine'|'ab', … } }
// so the configurator / HUD can follow exhaust changes made elsewhere.
// ─────────────────────────────────────────────────────────────────────────────
// sound-layers.js pulls in the classic synth (ThumperSynth) to render the clunk: loaded lazily with the physical engine
let LAYERS = null;
const loadLayers = () => import('./sound-layers.js').then((m) => { LAYERS = m; return m; }).catch((e) => { console.warn('[sound] layers', e); return null; });

/**
 * BikeModel crank angle = audio crank angle + offset. The physical model counts from the FIRING TDC; the bike
 * modules differ (xr650l: 0 = gas-exchange TDC, ivo −10°; dr650se / xr650r / nx650 / xt600: 0 = firing TDC,
 * ivo ≈ 330–350°), so the offset is derived from the model's own valve timing: the TDC nearest to the intake
 * opening is the gas-exchange TDC, which the audio model puts at 360°.
 */
export function crankOffsetFor(ep) {
  const ivo = Number.isFinite(ep?.ivo) ? ep.ivo : 350;
  const tdcIn = (Math.round((((ivo % 720) + 720) % 720) / 360) * 360) % 720; // 0 or 360 (BikeModel degrees)
  return ((((tdcIn - 360) % 720) + 720) % 720) * Math.PI / 180;
}
/** Ride camera → listener preset of the physical model. */
export const CAM_LISTENER = { chase: 'rear', helmet: 'rider', trackside: 'side', orbit: 'side' };
export const LISTENER_LABELS = { rear: 'Behind (3 m)', side: 'Side (3.5 m)', rider: 'Rider (helmet)', front: 'Front (4 m)', onboard: 'Onboard cam', exhaust: 'At the outlet (0.5 m)' };
const SPEED_OF_SOUND = 343;
const TAU4 = 4 * Math.PI;

function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
function emit(detail) { try { window.dispatchEvent(new CustomEvent('tg:sound', { detail })); } catch { /* node */ } }

// ─────────────────────────────── ride ambience ───────────────────────────────
// Per surface: tyre hum band (knob pitch), rumble, hiss, crackle (sparse impulses), slosh (low AM noise).
const SURF = {
  dirt:    { hum: 1.0, rumble: 1.0, hiss: 0.35, crackle: 0.25, slosh: 0, hissHz: 2200 },
  gravel:  { hum: 0.7, rumble: 1.1, hiss: 0.6, crackle: 1.0, slosh: 0, hissHz: 3200 },
  grass:   { hum: 0.5, rumble: 0.6, hiss: 0.8, crackle: 0.05, slosh: 0, hissHz: 1600 },
  rock:    { hum: 0.9, rumble: 1.4, hiss: 0.25, crackle: 0.7, slosh: 0, hissHz: 2600 },
  mud:     { hum: 0.4, rumble: 0.9, hiss: 0.3, crackle: 0, slosh: 1.0, hissHz: 900 },
  water:   { hum: 0.2, rumble: 0.6, hiss: 0.9, crackle: 0, slosh: 1.3, hissHz: 1800 },
  sand:    { hum: 0.4, rumble: 0.7, hiss: 1.0, crackle: 0.1, slosh: 0, hissHz: 4200 },
  asphalt: { hum: 1.3, rumble: 0.5, hiss: 0.2, crackle: 0, slosh: 0, hissHz: 1500 },
};
const LISTENER_AMB = { rear: 0.8, side: 0.7, rider: 1.0, front: 0.7, onboard: 1.2, exhaust: 0.5 };

class Ambience {
  constructor(ctx, dest) {
    this.ctx = ctx;
    const sr = ctx.sampleRate, n = Math.round(sr * 2.3);
    // decorrelated stereo white noise + a sparse crackle impulse train (both looped)
    const noise = ctx.createBuffer(2, n, sr), crk = ctx.createBuffer(2, Math.round(sr * 1.7), sr);
    let s = 0x2545F491;
    const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let c = 0; c < 2; c++) {
      const d = noise.getChannelData(c); for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
      const k = crk.getChannelData(c);
      for (let i = 0; i < k.length; i++) if (rnd() < 0.0016) { const a = 0.3 + rnd() * 0.7, len = 24 + (rnd() * 90) | 0; for (let j = 0; j < len && i + j < k.length; j++) k[i + j] += a * (rnd() * 2 - 1) * Math.exp(-j / (len * 0.25)); }
    }
    const src = (buf) => { const b = ctx.createBufferSource(); b.buffer = buf; b.loop = true; b.start(); return b; };
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    const chain = (srcNode, nodes, gain0 = 0) => { let x = srcNode; for (const nd of nodes) { x.connect(nd); x = nd; } const g = ctx.createGain(); g.gain.value = gain0; x.connect(g); g.connect(this.out); return g; };
    const bq = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    this.nz = src(noise); this.cr = src(crk);
    this.humF = bq('bandpass', 300, 2.2);
    this.hum = chain(this.nz, [this.humF]);
    this.rumble = chain(this.nz, [bq('lowpass', 180, 0.8)]);
    this.hissF = bq('bandpass', 2200, 0.6);
    this.hiss = chain(this.nz, [this.hissF]);
    this.crackle = chain(this.cr, [bq('highpass', 900, 0.7)]);
    // slosh: low noise amplitude-modulated by a slow LFO
    this.sloshAM = ctx.createGain(); this.sloshAM.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 3.3; const lfoG = ctx.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG); lfoG.connect(this.sloshAM.gain); lfo.start();
    this.lfo = lfo;
    this.slosh = chain(this.nz, [bq('lowpass', 520, 1.4), this.sloshAM]);
    // helmet wind buffeting (the physical model already has broadband wind; this is the low gusty roar)
    this.windAM = ctx.createGain(); this.windAM.gain.value = 0.7;
    const gust = ctx.createOscillator(); gust.frequency.value = 0.37; const gustG = ctx.createGain(); gustG.gain.value = 0.3; gust.connect(gustG); gustG.connect(this.windAM.gain); gust.start();
    this.gust = gust;
    this.wind = chain(this.nz, [bq('lowpass', 260, 0.6), this.windAM]);
    this.sources = [this.nz, this.cr, lfo, gust];
  }
  set(speed, surface, airborne, listener, on) {
    const t = this.ctx.currentTime, T = 0.08;
    const v = Math.max(0, speed || 0), S = SURF[surface] || SURF.dirt, L = LISTENER_AMB[listener] ?? 0.8;
    const road = on && !airborne ? Math.min(1.4, v / 18) * L : 0;
    const set = (g, x) => g.gain.setTargetAtTime(x, t, T);
    this.out.gain.setTargetAtTime(on ? 1 : 0, t, 0.15);
    set(this.hum, 0.020 * road * S.hum);
    set(this.rumble, 0.045 * road * S.rumble);
    set(this.hiss, 0.010 * road * S.hiss);
    set(this.crackle, 0.030 * road * S.crackle);
    set(this.slosh, 0.050 * road * S.slosh);
    this.humF.frequency.setTargetAtTime(Math.min(1800, 60 + v * 16), t, T); // knob pitch ≈ v / tread pitch
    this.hissF.frequency.setTargetAtTime(S.hissHz, t, 0.2);
    this.cr.playbackRate.setTargetAtTime(Math.max(0.2, Math.min(3, v / 10)), t, T);
    const wv = on ? Math.min(1.6, (v / 28) ** 2) : 0;
    set(this.wind, 0.05 * wv * (listener === 'rider' ? 1 : listener === 'onboard' ? 0.6 : 0.15));
  }
  dispose() { for (const s of this.sources) { try { s.stop(); } catch { /* */ } } try { this.out.disconnect(); } catch { /* */ } }
}

// ─────────────────────────────────── hub ─────────────────────────────────────
export class SoundHub {
  /**
   * @param {{ Physical?:Function, Legacy?:Function, exhausts?:object, prefer?:'physical'|'legacy', onEngineChange?:Function }} o
   *   exhausts: the src/audio/exhausts.js module (options for the selectors even before audio is unlocked)
   */
  constructor({ Physical = null, Legacy = null, exhausts = null, prefer = null, onEngineChange = null } = {}) {
    this.Physical = Physical; this.Legacy = Legacy; this.exhausts = exhausts;
    this.onEngineChange = onEngineChange;
    const pref = prefer || lsGet('tg.soundEngine') || 'physical';
    this.prefer = pref === 'legacy' ? 'legacy' : 'physical';
    this.inner = null; this.kind = 'none'; this.fallbackReason = '';
    this.bikeId = null; this.specs = null;
    this.volume = 0.8; this.muted = false; this.environment = 'garage';
    this.listener = 'rear'; this.prefListener = lsGet('tg.listener') || 'rear';
    this.listener = this.prefListener;
    this.exhaustByBike = {}; this.intakeByBike = {}; this.ab = {}; // ab[bike] = { A, B, active }
    try { Object.assign(this.exhaustByBike, JSON.parse(lsGet('tg.exhausts') || '{}')); Object.assign(this.intakeByBike, JSON.parse(lsGet('tg.intakes') || '{}')); } catch { /* */ }
    this.shiftLayer = lsGet('tg.shiftLayer') !== '0';
    this.controls = { rpm: 0, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: 0, limiter: 0 };
    this._unlocking = null; this._wd = { t: 0, cpuStrikes: 0, lastFrameT: -1, lastFrameWall: 0 };
    this._spatial = null; this._sfxBuf = {}; this._crankLive = false;
    this.stats = { layered: 0, fallbacks: 0 }; // for tests / debugging
    this.crankOffset = 0;
  }

  // ── engine selection / lifecycle ────────────────────────────────────────────
  get engine() { return this.kind; }
  get ready() { return !!this.inner?.ready; }
  get context() { return this.inner?.context || null; }
  get mode() { return this.inner?.mode || 'none'; }
  /** final output node (after the spatial stage) — tap it for meters */
  get output() { return this._bus || this.inner?.output || null; }
  get isPhysical() { return this.kind === 'physical'; }

  _physicalOk() {
    if (!this.Physical) return 'physical engine module not available';
    if (typeof window === 'undefined') return '';
    if (typeof AudioWorkletNode === 'undefined') return 'no AudioWorklet in this browser';
    if (window.isSecureContext === false) return 'AudioWorklet needs https or localhost';
    const cores = navigator.hardwareConcurrency || 4;
    if (cores <= 2) return `low-end CPU (${cores} cores)`;
    return '';
  }

  /** @param {BaseAudioContext} [existingCtx] e.g. an OfflineAudioContext (tools/shift-ab.html renders through the hub) */
  unlock(existingCtx) {
    if (this.inner?.ready) return this.inner.unlock();
    this._ctxArg = existingCtx || null;
    if (this._unlocking) return this._unlocking;
    let kind = this.prefer;
    if (kind === 'physical') { const why = this._physicalOk(); if (why) { this.fallbackReason = why; kind = 'legacy'; } }
    if (kind === 'legacy' && !this.Legacy) kind = this.Physical ? 'physical' : 'none';
    this._unlocking = this._start(kind).finally(() => { this._unlocking = null; });
    return this._unlocking;
  }

  async _start(kind) {
    if (kind === 'none') return false;
    const C = kind === 'physical' ? this.Physical : this.Legacy;
    let inner = null;
    try {
      inner = kind === 'physical' ? new C({ gainMode: 'comfort', listener: this.listener, environment: this.environment }) : new C();
      inner.setVolume?.(this.volume); inner.setMuted?.(this.muted);
      if (this.bikeId) inner.setBike(this.bikeId, this.specs);
      inner.setEnvironment?.(this.environment);
      if (kind === 'physical' && this.bikeId) this._applyChoices(inner);
      this.inner = inner; this.kind = kind;
      const ok = await inner.unlock(this._ctxArg || undefined);
      if (this.inner !== inner) return false; // switched while loading
      if (kind === 'physical' && (!ok || inner.mode !== 'worklet')) {
        const why = !ok ? 'physical engine failed to start' : `no AudioWorklet (ran as ${inner.mode})`;
        return this._fallback(why);
      }
      if (!ok) { this.inner = null; this.kind = 'none'; return false; }
      this._buildGraph();
      this._wd = { t: 0, cpuStrikes: 0, lastFrameT: -1, lastFrameWall: performance.now() };
      emit({ type: 'engine', engine: kind, reason: this.fallbackReason });
      this.onEngineChange?.(kind, this.fallbackReason);
      return true;
    } catch (e) {
      console.warn(`[sound] ${kind} engine failed`, e);
      if (kind === 'physical') return this._fallback(String(e?.message || e));
      this.inner = null; this.kind = 'none';
      return false;
    }
  }

  async _fallback(reason) {
    console.info(`[sound] physical engine → classic fallback: ${reason}`);
    this.fallbackReason = reason; this.stats.fallbacks++;
    this._teardown();
    if (!this.Legacy) { this.kind = 'none'; return false; }
    const ok = await this._start('legacy');
    if (ok && this.controls.running) this.inner.update(this.controls); // carry on where the engine was
    return ok;
  }

  _teardown() {
    const inner = this.inner;
    this._amb?.dispose(); this._amb = null;
    try { this._bus?.disconnect(); this._safe?.disconnect(); } catch { /* */ }
    this._bus = null; this._delay = null; this._air = null; this._sfxBuf = {};
    this.inner = null; this.kind = 'none';
    try { inner?.dispose?.(); } catch { /* */ }
  }

  /** User choice (engine panel / ?sound=): switches live if audio is already running. */
  async setEngine(kind) {
    kind = kind === 'legacy' ? 'legacy' : 'physical';
    this.prefer = kind; lsSet('tg.soundEngine', kind);
    this.fallbackReason = '';
    if (!this.inner || this.kind === kind) return this.kind;
    const running = this.controls.running;
    this._teardown();
    await this.unlock();
    if (running && this.inner) this.inner.update(this.controls);
    return this.kind;
  }

  _buildGraph() {
    // inner.output (its master gain, connected to destination by the engine) → air absorption → propagation delay
    // → distance gain (_bus) → destination. Ambience + layered SFX go INTO inner.output so volume / mute apply.
    const inner = this.inner, ctx = inner.context, out = inner.output;
    if (!out || !ctx) return;
    try { out.disconnect(ctx.destination); } catch { /* not connected that way */ }
    this._air = ctx.createBiquadFilter(); this._air.type = 'lowpass'; this._air.frequency.value = 20000; this._air.Q.value = 0.5;
    this._delay = ctx.createDelay(1.5); this._delay.delayTime.value = 0;
    this._bus = ctx.createGain(); this._bus.gain.value = this.muted ? 0 : 1;
    // safety limiter: the layered clunk / ambience join after the engine's own limiter
    this._safe = ctx.createDynamicsCompressor();
    this._safe.threshold.value = -1; this._safe.knee.value = 0; this._safe.ratio.value = 20; this._safe.attack.value = 0.001; this._safe.release.value = 0.08;
    out.connect(this._air); this._air.connect(this._delay); this._delay.connect(this._bus); this._bus.connect(this._safe); this._safe.connect(ctx.destination);
    if (this.kind === 'physical') {
      this._amb = new Ambience(ctx, out);
      // classic clunk for the shift layer: load + pre-render now so the first shift is not late
      loadLayers().then((m) => { if (m && this.kind === 'physical' && this.inner?.context === ctx) { } });
    }
    this._applySpatial(true);
  }

  // ── configuration (EngineSound contract + physical extras) ─────────────────
  setBike(id, specs) {
    const same = id === this.bikeId && this.inner;
    this.bikeId = id; this.specs = specs || this.specs;
    if (same) return;
    this._sfxBuf = {};
    if (!this.inner) return;
    try { this.inner.setBike(id, this.specs); } catch (e) { console.warn('[sound] setBike', e); }
    if (this.kind === 'physical') this._applyChoices(this.inner);
  }

  _applyChoices(inner) {
    const b = this.bikeId;
    const ex = this.exhaustFor(b), ins = this.intakeFor(b);
    try { if (ex && ex !== inner.exhaustId) inner.setExhaust(ex, { instant: true }); } catch (e) { console.warn('[sound] exhaust', e); }
    try { if (ins && ins !== inner.intakeId) inner.setIntake(ins); } catch (e) { console.warn('[sound] intake', e); }
    try { inner.setListener(this.listener); } catch { /* */ }
  }

  exhaustOptions(bike = this.bikeId) { try { return this.exhausts?.exhaustOptions(bike) || []; } catch { return []; } }
  intakeOptions(bike = this.bikeId) { try { return this.exhausts?.intakeOptions(bike) || []; } catch { return []; } }
  describeExhaust(id, bike = this.bikeId) { try { return this.exhausts?.findExhaust?.(bike, id) || this.exhaustOptions(bike).find((o) => o.id === id) || null; } catch { return null; } }
  exhaustFor(bike = this.bikeId) {
    const opts = this.exhaustOptions(bike), want = this.exhaustByBike[bike];
    return opts.some((o) => o.id === want) ? want : opts[0]?.id || `${bike}-stock`;
  }
  intakeFor(bike = this.bikeId) {
    const opts = this.intakeOptions(bike), want = this.intakeByBike[bike];
    return opts.some((o) => o.id === want) ? want : opts[0]?.id || null;
  }
  get exhaustId() { return this.exhaustFor(this.bikeId); }
  get intakeId() { return this.intakeFor(this.bikeId); }

  /** Exhaust swap (crossfaded; `instant` for A/B). Remembered per bike. Returns the option metadata. */
  setExhaust(id, { instant = false, knobs } = {}) {
    const b = this.bikeId;
    if (!b || !this.exhaustOptions(b).some((o) => o.id === id)) return null;
    this.exhaustByBike[b] = id; lsSet('tg.exhausts', JSON.stringify(this.exhaustByBike));
    const ab = this.ab[b];
    if (ab) {
      // the selector fills the slot you are listening to; if the other slot already holds this exhaust, it takes the
      // one you came from — so A/B always compares two different pipes
      const other = ab.active === 'A' ? 'B' : 'A';
      if (ab[other] === id && ab[ab.active] !== id) ab[other] = ab[ab.active];
      ab[ab.active] = id;
    }
    let meta = null;
    if (this.kind === 'physical' && this.inner) { try { meta = this.inner.setExhaust(id, { instant, knobs }); } catch (e) { console.warn('[sound] setExhaust', e); } }
    emit({ type: 'exhaust', bike: b, id });
    return meta || this.describeExhaust(id);
  }

  setIntake(id) {
    const b = this.bikeId;
    if (!b || !this.intakeOptions(b).some((o) => o.id === id)) return null;
    this.intakeByBike[b] = id; lsSet('tg.intakes', JSON.stringify(this.intakeByBike));
    let meta = null;
    if (this.kind === 'physical' && this.inner) { try { meta = this.inner.setIntake(id); } catch (e) { console.warn('[sound] setIntake', e); } }
    emit({ type: 'intake', bike: b, id });
    return meta;
  }

  /** A/B quick compare: two exhaust slots per bike; toggleAB() swaps instantly. */
  abState(bike = this.bikeId) {
    if (!this.ab[bike]) {
      const cur = this.exhaustFor(bike), opts = this.exhaustOptions(bike);
      const other = opts.find((o) => o.id !== cur && /akrapovi/i.test(o.brand + o.name)) || opts.find((o) => o.id !== cur);
      this.ab[bike] = { A: cur, B: other?.id || cur, active: 'A' };
    }
    return this.ab[bike];
  }
  setAB(slot, id) {
    const s = this.abState();
    if (slot !== 'A' && slot !== 'B') return;
    s[slot] = id;
    if (s.active === slot) this.setExhaust(id, { instant: true });
    emit({ type: 'ab', bike: this.bikeId, ...s });
  }
  toggleAB() {
    const s = this.abState();
    s.active = s.active === 'A' ? 'B' : 'A';
    this.setExhaust(s[s.active], { instant: true });
    emit({ type: 'ab', bike: this.bikeId, ...s });
    return s[s.active];
  }

  /** Listener position preset (physical model). */
  setListener(name, { remember = false } = {}) {
    if (!LISTENER_LABELS[name]) name = 'rear';
    if (remember) { this.prefListener = name; lsSet('tg.listener', name); }
    if (name === this.listener) return;
    this.listener = name;
    if (this.kind === 'physical') { try { this.inner.setListener(name); } catch { /* */ } }
    emit({ type: 'listener', listener: name });
  }

  /** BikeModel.engineParams of the current bike → crank-angle convention offset (see crankOffsetFor). */
  setEngineParams(ep) { this.crankOffset = crankOffsetFor(ep); }

  setShiftLayer(on) { this.shiftLayer = !!on; lsSet('tg.shiftLayer', on ? '1' : '0'); }

  // ── per-frame ───────────────────────────────────────────────────────────────
  /**
   * EngineSound.update() plus optional ride fields: throttleEff (throttle after the shift cut / traction
   * control — what the cylinder actually gets), surface, airborne.
   */
  update(s) {
    if (!s) return;
    const c = this.controls;
    c.rpm = +s.rpm || 0; c.throttle = +s.throttle || 0; c.load = +s.load || 0; c.gear = s.gear | 0;
    c.clutch = s.clutch == null ? 1 : +s.clutch; c.speed = +s.speed || 0; c.running = s.running ? 1 : 0; c.limiter = s.limiter ? 1 : 0;
    const inner = this.inner;
    if (!inner?.ready) return;
    if (this.kind === 'physical') {
      const te = s.throttleEff;
      if (te != null && te === te) { const raw = c.throttle; c.throttle = Math.max(0, Math.min(1, +te)); inner.update(c); c.throttle = raw; }
      else inner.update(c);
      if (this._amb && (c.speed > 0.3 || this._ambOn)) {
        const now = performance.now(); // ~15 Hz is plenty for gains (each set adds automation events)
        if (now - (this._ambT || 0) > 66) { this._ambT = now; this._amb.set(c.speed, s.surface, !!s.airborne, this.listener, c.speed > 0.3); this._ambOn = c.speed > 0.3; }
      }
      this._watchdog();
    } else inner.update(c);
  }

  _watchdog() {
    const now = performance.now(), w = this._wd, gap = now - w.t;
    if (gap < 500) return;
    w.t = now;
    // the main thread itself was blocked (bike build, tab throttled): frame messages are still queued — start over
    if (gap > 1500) { w.lastFrameWall = now; w.cpuStrikes = 0; return; }
    const inner = this.inner, ctx = inner.context;
    const live = ctx && ctx.state === 'running' && !this.muted && (typeof document === 'undefined' || document.visibilityState !== 'hidden');
    if (!live) { w.lastFrameWall = now; return; }
    // stalled worklet (processor error / crash): frames stop arriving while the context runs
    const ft = inner.getVisualState?.().frame?.[1];
    if (ft !== w.lastFrameT) { w.lastFrameT = ft; w.lastFrameWall = now; }
    else if (now - w.lastFrameWall > 2500) { this._fallback('physical engine stopped responding'); return; }
    // CPU: the worklet reports mean block time / block budget (2 Hz); sustained > 85 % ⇒ crackles ahead
    const cpu = inner.cpu?.mean || 0;
    w.cpuStrikes = cpu > 0.85 ? w.cpuStrikes + 1 : Math.max(0, w.cpuStrikes - 1);
    if (w.cpuStrikes >= 8) this._fallback(`audio CPU too high (${Math.round(cpu * 100)} % of the block budget)`);
  }

  /**
   * Crank angle for BikeModel.pose(), locked to what is being HEARD (audio clock is the master).
   * prev = last accumulated display angle; returns the new accumulated angle, or null when the audio
   * crank is not available (legacy engine, not unlocked, muted/suspended, stale frames).
   */
  crankAngle(prev, dt) {
    this._crankLive = false;
    if (this.kind !== 'physical' || !this.inner?.ready || this.inner.mode !== 'worklet') return null;
    const ctx = this.inner.context;
    if (!ctx || ctx.state !== 'running' || this.muted) return null;
    const fw = this.inner.vis?.frameWall;
    if (fw != null && performance.now() - fw > 250) return null;
    const c = this.inner.getCrank();
    this.crankAt = performance.now(); // when the audio crank was sampled (tests compare against a later sample)
    if (!(c.omega > 5)) return null; // stopped: leave the crank where it is (manual crank slider)
    const target = c.theta + this.crankOffset;
    const pred = prev + c.omega * Math.max(0, dt || 0);
    let err = (target - pred) % TAU4; if (err > TAU4 / 2) err -= TAU4; else if (err < -TAU4 / 2) err += TAU4;
    this._crankLive = true;
    return pred + err;
  }
  get crankLive() { return this._crankLive; }
  /** ride ambience (tyre / surface / wind layers) currently audible */
  get ambienceOn() { return !!this._ambOn; }
  get spatial() { return this._spatial; }

  getCrank() { return this.kind === 'physical' && this.inner?.ready ? this.inner.getCrank() : null; }
  getVisualState() { return this.kind === 'physical' && this.inner?.ready ? this.inner.getVisualState() : null; }
  get geometry() { return this.kind === 'physical' ? this.inner?.geometry || null : null; }

  /**
   * Trackside / orbit camera: distance (m) from the bike to the camera. Drives distance gain (re the 3.5 m 'side'
   * listener), air absorption and the propagation delay (→ doppler on a pass-by). null / enabled:false = off.
   */
  setSpatial(sp) {
    this._spatial = sp && sp.enabled !== false ? { distance: Math.max(0.5, +sp.distance || 3.5), doppler: sp.doppler !== false } : null;
    this._applySpatial(false);
  }
  _applySpatial(instant) {
    if (!this._bus || !this.inner?.context) return;
    const t = this.inner.context.currentTime, sp = this._spatial;
    const d = sp ? sp.distance : 3.5;
    const g = sp ? Math.min(1.6, 3.5 / d) : 1;
    const delay = sp && sp.doppler ? Math.min(1.4, Math.max(0, (d - 3.5) / SPEED_OF_SOUND)) : 0;
    const lp = sp ? Math.max(2500, 20000 - d * 120) : 20000;
    const mute = this.muted ? 0 : 1;
    if (instant) { this._bus.gain.value = g * mute; this._delay.delayTime.value = delay; this._air.frequency.value = lp; return; }
    this._bus.gain.setTargetAtTime(g * mute, t, 0.05);
    // the delay must glide (an abrupt change is a click); its rate of change IS the doppler shift
    this._delay.delayTime.setTargetAtTime(delay, t, sp ? 0.03 : 0.25);
    this._air.frequency.setTargetAtTime(lp, t, 0.1);
  }

  // ── events ─────────────────────────────────────────────────────────────────
  playStart(kind) { try { this.inner?.playStart(kind); } catch (e) { console.warn(e); } }
  playStop() { try { this.inner?.playStop(); } catch (e) { console.warn(e); } }
  sfx(name, strength = 1) {
    const inner = this.inner;
    if (!inner) return;
    if (name === 'shift' || name === 'neutral') return; // gear changes make no added sound (user request) — in every engine mode
    try { inner.sfx(name, strength); } catch (e) { console.warn(e); }
    // no layered gear-change click: the user asked for shifts without any added sound (2026-12-17)
  }
  /** game cues (countdown, lap, …) are played by the ride's UI synth */
  hasSfx() { return false; }

  _layer(name, strength) {
    const ctx = this.inner.context, out = this.inner.output;
    const offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    if (!ctx || !out || (ctx.state !== 'running' && !offline)) return;
    let buf = this._sfxBuf[name];
    if (!buf) {
      const r = LAYERS.renderLegacySfx(this.bikeId || 'xr650l', this.specs, name, ctx.sampleRate);
      buf = ctx.createBuffer(2, r.L.length, ctx.sampleRate);
      buf.copyToChannel(r.L, 0); buf.copyToChannel(r.R, 1);
      this._sfxBuf[name] = buf;
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain();
    const trim = this.inner.gainMode === 'honest' ? 0.25 : 1;
    g.gain.value = LAYERS.LEGACY_SFX_GAIN[name] * Math.min(2, Math.max(0, +strength || 0)) * (LAYERS.LISTENER_SFX_SCALE[this.listener] ?? 1) * trim;
    src.connect(g); g.connect(out);
    src.onended = () => { try { g.disconnect(); } catch { /* */ } };
    src.start();
    this.stats.layered++;
  }

  // ── output ─────────────────────────────────────────────────────────────────
  setVolume(v) { this.volume = Math.max(0, Math.min(1.5, +v || 0)); this.inner?.setVolume?.(this.volume); }
  setMuted(b) { this.muted = !!b; this.inner?.setMuted?.(this.muted); this._applySpatial(false); }
  setEnvironment(name) {
    this.environment = name === 'outdoor' ? 'outdoor' : 'garage';
    this.inner?.setEnvironment?.(this.environment);
    if (this.environment === 'garage' && this._amb) { this._amb.set(0, 'dirt', true, this.listener, false); this._ambOn = false; }
  }

  dispose() { this._teardown(); }
}

export default SoundHub;
