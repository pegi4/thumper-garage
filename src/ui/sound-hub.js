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
//   • ride layers from the SoundFrame (Ambience, 30 Hz): tyre hum / surface noise (dirt, gravel crackle, grass
//     swish, rock clatter, mud/water slosh, sand hiss, asphalt), helmet wind buffeting, wheelspin roost, skid /
//     cornering / braking scrub, asphalt squeal, water splash, prop scrape — calibrated to sit 8–25 dB under
//     the engine (tools/ride-sound.mjs --scen cal); a landing body one-shot on sfx('land'),
//   • a spatial stage after the engine: distance gain + air absorption + a propagation DelayNode whose
//     changing delay produces a true doppler shift for the trackside / orbit cameras (setSpatial()); a camera
//     CUT (≥ 7 m jump) is bridged with a 20 ms dip instead of a delay sweep (that spliced → a click),
//   • a per-listener trim (helmet / onboard −3 dB) and a soft clipper behind the safety compressor (no output
//     sample reaches 0 dBFS — before, a helmet-cam WOT pull clipped up to 15 samples per run).
//
// Extra API (no-ops / null on the legacy engine where it makes no sense):
//   setExhaust(id, {instant, knobs}) setIntake(id) setListener(name) exhaustOptions(bike) intakeOptions(bike)
//   setAB('A'|'B', exhaustId) toggleAB() → id      getVisualState() getCrank()
//   crankAngle(prevAccumulated, dt) → accumulated BikeModel crank angle locked to the audio clock (or null)
//   setSpeaker('full'|'phone')
//   setSpatial({ distance, enabled } | null)  setEngine('physical'|'legacy')  controls (last update(), for tests)
// Events: window 'tg:sound' CustomEvent { detail: { type: 'exhaust'|'intake'|'listener'|'engine'|'speaker'|'ab', … } }
// so the configurator / HUD can follow exhaust changes made elsewhere.
// ─────────────────────────────────────────────────────────────────────────────
import { Space, Glide } from '../audio/space.js';
import { SPEAKER, savedSpeaker, rememberSpeaker } from '../audio/speaker.js';
import { t } from './i18n.js';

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
/** Why the classic synth took over, for the reader. The reason itself stays English for the console; its number is a placeholder. */
export function reasonText(reason = '') { const n = reason.match(/\d+/)?.[0]; return n ? t(reason.replace(n, '{n}'), { n }) : t(reason); }

export const LISTENER_LABELS = { rear: 'Behind (3 m)', side: 'Side (3.5 m)', rider: 'Rider (helmet)', front: 'Front (4 m)', onboard: 'Onboard cam', exhaust: 'At the outlet (0.5 m)' };
const SPEED_OF_SOUND = 343;
const TAU4 = 4 * Math.PI;

function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
function emit(detail) { try { window.dispatchEvent(new CustomEvent('tg:sound', { detail })); } catch { /* node */ } }

// ─────────────────────────────── ride ambience ───────────────────────────────
// Per surface: tyre hum band (knob pitch), rumble, hiss, crackle (sparse impulses), slosh (low AM noise),
// loose = how much a spinning / sliding tyre throws (roost spray), squeal = rubber on a hard surface.
const SURF = {
  dirt:    { hum: 1.0, rumble: 1.0, hiss: 0.35, crackle: 0.25, slosh: 0, hissHz: 2200, loose: 1.0, squeal: 0 },
  gravel:  { hum: 0.7, rumble: 1.1, hiss: 0.6, crackle: 1.0, slosh: 0, hissHz: 3200, loose: 1.3, squeal: 0 },
  grass:   { hum: 0.5, rumble: 0.6, hiss: 0.8, crackle: 0.05, slosh: 0, hissHz: 1600, loose: 0.6, squeal: 0 },
  rock:    { hum: 0.9, rumble: 1.4, hiss: 0.25, crackle: 0.7, slosh: 0, hissHz: 2600, loose: 0.5, squeal: 0.25 },
  mud:     { hum: 0.4, rumble: 0.9, hiss: 0.3, crackle: 0, slosh: 1.0, hissHz: 900, loose: 0.8, squeal: 0 },
  water:   { hum: 0.2, rumble: 0.6, hiss: 0.9, crackle: 0, slosh: 1.3, hissHz: 1800, loose: 0.5, squeal: 0 },
  sand:    { hum: 0.4, rumble: 0.7, hiss: 1.0, crackle: 0.1, slosh: 0, hissHz: 4200, loose: 1.2, squeal: 0 },
  asphalt: { hum: 1.3, rumble: 0.5, hiss: 0.2, crackle: 0, slosh: 0, hissHz: 1500, loose: 0.1, squeal: 1.0 },
  wet:     { hum: 0.9, rumble: 0.5, hiss: 0.6, crackle: 0, slosh: 0, hissHz: 2600, loose: 0.15, squeal: 0 }, // tarmac in the rain (src/forest)
};
const LISTENER_AMB = { rear: 0.8, side: 0.7, rider: 1.0, front: 0.7, onboard: 1.2, exhaust: 0.5 };
/**
 * Listener trim (dB) applied after the engine: the helmet / onboard positions sit next to the intake and the
 * cases and run ≈ 6 dB hotter than the chase position — enough to drive the output past 0 dBFS on a WOT pull
 * (tools/ride-sound.mjs: up to 15 clipped samples per run before). Keeps the character, loses the overload.
 */
export const LISTENER_TRIM_DB = { rear: 0, side: 0, rider: -3, front: 0, onboard: -3, exhaust: -2 };
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Ride layer update rate (Hz): gains glide with τ = 60 ms, so 30 Hz is click-free and onsets land in ≤ 0.1 s. */
const AMB_HZ = 30;

class Ambience {
  constructor(ctx, dest) {
    this.ctx = ctx;
    const sr = ctx.sampleRate, n = Math.round(sr * 2.3);
    // decorrelated stereo white noise + a sparse crackle impulse train + a dense grit train (all looped)
    const noise = ctx.createBuffer(2, n, sr), crk = ctx.createBuffer(2, Math.round(sr * 1.7), sr), grit = ctx.createBuffer(2, Math.round(sr * 1.3), sr);
    let s = 0x2545F491;
    const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let c = 0; c < 2; c++) {
      const d = noise.getChannelData(c); for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
      const k = crk.getChannelData(c);
      for (let i = 0; i < k.length; i++) if (rnd() < 0.0016) { const a = 0.3 + rnd() * 0.7, len = 24 + (rnd() * 90) | 0; for (let j = 0; j < len && i + j < k.length; j++) k[i + j] += a * (rnd() * 2 - 1) * Math.exp(-j / (len * 0.25)); }
      // roost / scrape grit: many short stone hits (≈ 900 /s), 0.2–1 ms each
      const g = grit.getChannelData(c);
      for (let i = 0; i < g.length; i++) if (rnd() < 0.019) { const a = 0.2 + rnd() * 0.8, len = 10 + (rnd() * 40) | 0; for (let j = 0; j < len && i + j < g.length; j++) g[i + j] += a * (rnd() * 2 - 1) * Math.exp(-j / (len * 0.3)); }
    }
    const src = (buf) => { const b = ctx.createBufferSource(); b.buffer = buf; b.loop = true; b.start(); return b; };
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    // everything outside the helmet passes through its shell; the wind roar is made at the shell and does not
    this.shell = ctx.createBiquadFilter(); this.shell.type = 'lowpass'; this.shell.frequency.value = 20000; this.shell.Q.value = -3; this.shell.connect(this.out);
    const chain = (srcNode, nodes, gain0 = 0, to = this.shell) => { let x = srcNode; for (const nd of nodes) { x.connect(nd); x = nd; } const g = ctx.createGain(); g.gain.value = gain0; x.connect(g); g.connect(to); return g; };
    const bq = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    this.nz = src(noise); this.cr = src(crk); this.gr = src(grit);
    this.humF = bq('bandpass', 300, 2.2);
    this.hum = chain(this.nz, [this.humF]);
    this.rumble = chain(this.nz, [bq('lowpass', 180, 0.8)]);
    // chain rollers landing on the sprocket teeth: the second harmonic of the tooth rate, just above the tyre hum
    this.chainF = bq('bandpass', 400, 6);
    this.chain = chain(this.nz, [this.chainF]);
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
    this.wind = chain(this.nz, [bq('lowpass', 260, 0.6), this.windAM], 0, this.out);
    // ── tyre-at-the-limit layers (driven by the SoundFrame: wheelspin, skid, waterDepth, scrape) ──
    // roost: a spinning rear wheel throwing dirt / stones (grit train, bright) + the knobs tearing the surface (mid noise)
    this.roostF = bq('bandpass', 2600, 0.8);
    this.roost = chain(this.gr, [this.roostF]);
    this.roostBody = chain(this.nz, [bq('bandpass', 750, 1.1)]);
    // skid: a locked / sliding tyre scrubbing — a low "shhrr" plus loose-surface grit
    this.scrub = chain(this.nz, [bq('bandpass', 520, 0.9)]);
    this.scrubGrit = chain(this.gr, [bq('bandpass', 1500, 0.9)]);
    // squeal: rubber on a hard surface (asphalt / rock slab) — narrow resonant band
    this.squealF = bq('bandpass', 1050, 14);
    this.squeal = chain(this.nz, [this.squealF]);
    // splash: wheels in water — bright spray + the slosh body, AM'd by the slosh LFO
    this.splashAM = ctx.createGain(); this.splashAM.gain.value = 0.6; lfoG.connect(this.splashAM.gain);
    this.splash = chain(this.nz, [bq('bandpass', 1400, 0.6), this.splashAM]);
    // scrape: bars / footpeg / plate dragging on a prop — metallic band + grit
    this.scrapeG = chain(this.gr, [bq('bandpass', 3200, 2.5)]);
    this.sources = [this.nz, this.cr, this.gr, lfo, gust];
    this._last = new Map();
    this._skid = 0;
  }
  /** param glide; skipped when the target did not move (each call adds an automation event) */
  _to(param, x, T = 0.06) {
    const prev = this._last.get(param);
    if (prev !== undefined && Math.abs(prev - x) <= 1e-4 + Math.abs(x) * 0.01) return;
    this._last.set(param, x);
    param.setTargetAtTime(x, this.ctx.currentTime, T);
  }
  /**
   * @param f SoundFrame (speed, surface, airborne, wheelspin, skid, lean, tyreSlip, waterDepth, scrape)
   * Levels (layers alone, 'rear' listener, dBFS RMS — tools/ride-sound.mjs --scen cal --layersOnly 1; the engine sits
   * at ≈ −16 on a WOT pull): dirt 40 / 90 / 120 km/h ≈ −39 / −31 / −30 · gravel 60 ≈ −34 · wheelspin (launch / 40 km/h)
   * ≈ −29 / −28 · locked-tyre skid ≈ −27 (asphalt squeal −24) · hard-cornering scrub ≈ −32 · braking slip ≈ −34 ·
   * wading ≈ −26 · prop scrape ≈ −28 · helmet ('rider') wind in the air at 20 m/s ≈ −35 · landing body peak ≈ −3 dBFS.
   * (Before the ride-sound pass the same layers measured −53 … −76 dBFS: under the engine, i.e. inaudible.)
   */
  set(f, listener, on) {
    const v = Math.max(0, +f.speed || 0), S = SURF[f.surface] || SURF.dirt, L = LISTENER_AMB[listener] ?? 0.8;
    const air = !!f.airborne;
    const road = on && !air ? Math.min(1.4, v / 18) * L : 0;
    this._to(this.out.gain, on ? 1 : 0, 0.15);
    this._to(this.hum.gain, 0.22 * road * S.hum);
    this._to(this.rumble.gain, 0.50 * road * S.rumble);
    this._to(this.hiss.gain, 0.11 * road * S.hiss);
    this._to(this.crackle.gain, 0.33 * road * S.crackle);
    this._to(this.slosh.gain, 0.55 * road * S.slosh);
    this._to(this.humF.frequency, Math.min(1800, 60 + v * 16), 0.08); // knob pitch ≈ v / tread pitch
    this._to(this.hissF.frequency, S.hissHz, 0.2);
    this._to(this.chain.gain, on ? 0.13 * Math.min(1.2, v / 14) * L : 0);
    this._to(this.chainF.frequency, Math.min(2400, 90 + v * 48), 0.08); // 15.9 mm pitch, sprocket at 0.38 of the wheel radius
    this._to(this.shell.frequency, listener === 'rider' ? 1500 : 20000, 0.05);
    this._to(this.cr.playbackRate, Math.max(0.2, Math.min(3, v / 10)), 0.08);
    // wind = air speed past the listener (f.airSpeed, default the road speed); the garage rolling road sends 0
    const va = f.airSpeed != null ? Math.max(0, +f.airSpeed || 0) : v;
    const wv = on ? Math.min(1.6, (va / 28) ** 2) : 0;
    this._to(this.wind.gain, 1.25 * wv * (listener === 'rider' ? 1 : listener === 'onboard' ? 0.6 : 0.15));
    // tyre at the limit: wheelspin (rear slip past the peak) throws roost on loose ground, chirps on hard ground
    const grounded = on && !air;
    const spin = grounded ? Math.max(0, Math.min(1, +f.wheelspin || 0)) : 0;
    const slipV = Math.min(1, (v + 2.5) / 9); // a launch spins at walking pace and still throws dirt
    // skid: the boolean from physics, smoothed into an amount with a short release (no chatter on the flag)
    this._skid = grounded && f.skid ? 1 : this._skid * 0.6;
    const vk = Math.min(1, v / 7);
    // the knobs scrubbing short of a full slide: hard cornering (lean) and braking slip past the tyre's peak
    const ln = Math.abs(+f.lean || 0), corner = grounded ? sstep(0.3, 0.75, ln) * Math.min(1, v / 10) : 0;
    const brk = grounded ? sstep(0.08, 0.3, +f.tyreSlip || 0) * Math.min(1, v / 8) : 0;
    const sk = Math.max(this._skid * vk, 0.4 * corner, 0.5 * brk);
    this._to(this.roost.gain, 1.8 * spin * slipV * S.loose * L, 0.04);
    this._to(this.roostBody.gain, 1.0 * spin * slipV * Math.min(1, S.loose) * L, 0.04);
    this._to(this.roostF.frequency, 1900 + 1600 * Math.min(1, v / 20), 0.1);
    this._to(this.gr.playbackRate, 0.7 + 0.8 * Math.min(1, v / 15), 0.1);
    this._to(this.scrub.gain, 0.84 * sk * L, 0.04);
    this._to(this.scrubGrit.gain, 0.63 * sk * S.loose * L, 0.04);
    const sq = Math.max(sk, spin * slipV) * S.squeal;
    this._to(this.squeal.gain, 1.4 * sq * L, 0.03);
    this._to(this.squealF.frequency, 950 + 250 * Math.min(1, v / 25), 0.1);
    // water: depth (m) × speed — the bow wave and the spray off both tyres
    const wd = on ? Math.max(0, Math.min(1, (+f.waterDepth || 0) / 0.25)) * Math.min(1, v / 5) : 0;
    this._to(this.splash.gain, 0.9 * wd * L, 0.05);
    // prop scrape (bars / pegs / skid plate on a trunk, rock, bale)
    const sc = on ? Math.max(0, Math.min(1, +f.scrape || 0)) : 0;
    this._to(this.scrapeG.gain, 2.4 * sc * L, 0.03);
  }
  get skidding() { return this._skid > 0.05; }
  dispose() { for (const s of this.sources) { try { s.stop(); } catch { /* */ } } try { this.out.disconnect(); } catch { /* */ } }
}

/**
 * Output safety stage: a soft clipper after the hub's compressor. Transparent below −4 dBFS (≈ 0.63), a smooth
 * tanh knee above, so a hot helmet-cam peak or the layered clunk on top of the limiter bends instead of hard-
 * clipping in the DAC. WaveShaper input is ±1 → the curve covers ±2 behind a 0.5 pre-gain.
 */
function softClipCurve(n = 2049, knee = 0.63) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= knee ? a : knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee)));
  }
  return c;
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
    this.listener = this.prefListener; this.speaker = savedSpeaker();
    this.exhaustByBike = {}; this.intakeByBike = {}; this.ab = {}; // ab[bike] = { A, B, active }
    this.knobsByExhaust = {}; // `${bike}|${exhaustId}` → configurator knobs (disc count, insert …), so they survive an unlock / A/B swap
    try { Object.assign(this.exhaustByBike, JSON.parse(lsGet('tg.exhausts') || '{}')); Object.assign(this.intakeByBike, JSON.parse(lsGet('tg.intakes') || '{}')); Object.assign(this.knobsByExhaust, JSON.parse(lsGet('tg.exhaustKnobs') || '{}')); } catch { /* */ }
    this.shiftLayer = lsGet('tg.shiftLayer') !== '0';
    this.controls = { rpm: 0, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: 0, limiter: 0 };
    this._unlocking = null; this._wd = { t: 0, cpuStrikes: 0, lastFrameT: -1, lastFrameWall: 0 };
    this._spatial = null; this._sfxBuf = {}; this._crankLive = false;
    this.stats = { layered: 0, landLayered: 0, fallbacks: 0 }; // for tests / debugging
    this.crankOffset = 0;
  }

  // ── engine selection / lifecycle ────────────────────────────────────────────
  get engine() { return this.kind; }
  get ready() { return !!this.inner?.ready; }
  get context() { return this.inner?.context || null; }
  get mode() { return this.inner?.mode || 'none'; }
  /** Mixed bus after the spatial stage, before the safety limiter — tap it for meters. */
  get output() { return this._bus || this.inner?.output || null; }
  /** Speaker feed after the safety limiter and soft clipper. */
  get recordingOutput() { return this._clip || this.output; }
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
      inner = kind === 'physical' ? new C({ gainMode: 'comfort', listener: this.listener, environment: this.environment, speaker: this.speaker }) : new C();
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
    this._amb?.dispose(); this._amb = null; this._space?.dispose(); this._space = null; this._glide = null;
    try { this._bus?.disconnect(); this._safe?.disconnect(); this._clip?.disconnect(); } catch { /* */ }
    this._bus = null; this._delay = null; this._air = null; this._clip = null; this._clipIn = null; this._sfxBuf = {};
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
    // …and a soft clipper behind it: the compressor's 1 ms attack lets the first peaks of a hot transient through
    this._clipIn = ctx.createGain(); this._clipIn.gain.value = 0.5;
    this._clip = ctx.createWaveShaper(); this._clip.curve = softClipCurve(); this._clip.oversample = '2x';
    this._glide = new Glide(this._delay.delayTime);
    this._space = new Space(ctx, this._bus, this._safe); this._space.setZone(this._zone || 'open', this.listener === 'rider');
    out.connect(this._air); this._air.connect(this._delay); this._delay.connect(this._bus); this._bus.connect(this._safe);
    this._safe.connect(this._clipIn); this._clipIn.connect(this._clip); this._clip.connect(ctx.destination);
    if (this.kind === 'physical') {
      this._amb = new Ambience(ctx, out);
      // classic clunk for the shift layer: load + pre-render now so the first shift is not late
      loadLayers().then((m) => { if (m && this.kind === 'physical' && this.inner?.context === ctx) { m.renderLandThud(ctx.sampleRate); } });
    }
    this._applySpatial(true);
  }

  // ── configuration (EngineSound contract + physical extras) ─────────────────
  setBike(id, specs) {
    const same = id === this.bikeId && this.inner;
    this.bikeId = id; this.specs = specs || null;
    if (same) return;
    this._sfxBuf = {};
    if (!this.inner) return;
    try { this.inner.setBike(id, this.specs); } catch (e) { console.warn('[sound] setBike', e); }
    if (this.kind === 'physical') this._applyChoices(this.inner);
  }

  _applyChoices(inner) {
    const b = this.bikeId;
    const ex = this.exhaustFor(b), ins = this.intakeFor(b);
    try { if (ex && ex !== inner.exhaustId) inner.setExhaust(ex, { instant: true, knobs: this.knobsByExhaust[`${b}|${ex}`] }); } catch (e) { console.warn('[sound] exhaust', e); }
    try { if (ins && ins !== inner.intakeId) inner.setIntake(ins); } catch (e) { console.warn('[sound] intake', e); }
    try { inner.setListener(this.listener); } catch { /* */ }
  }

  exhaustOptions(bike = this.bikeId) { try { return this.exhausts?.exhaustOptions(bike) || []; } catch { return []; } }
  intakeOptions(bike = this.bikeId) { try { return this.exhausts?.intakeOptions(bike) || []; } catch { return []; } }
  describeExhaust(id, bike = this.bikeId) { try { return this.exhausts?.findExhaust?.(bike, id) || this.exhaustOptions(bike).find((o) => o.id === id) || null; } catch { return null; } }
  exhaustFor(bike = this.bikeId) {
    const opts = this.exhaustOptions(bike), want = this.exhaustByBike[bike];
    if (opts.some((o) => o.id === want)) return want;
    const stock = bike === this.bikeId && this.specs?.sound?.stockExhaustId;
    return stock || opts[0]?.id || `${bike}-stock`;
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
    const kk = `${b}|${id}`;
    if (knobs && typeof knobs === 'object') { this.knobsByExhaust[kk] = knobs; lsSet('tg.exhaustKnobs', JSON.stringify(this.knobsByExhaust)); }
    else knobs = this.knobsByExhaust[kk]; // A/B swap / ride entry: the configurator's knobs for this pipe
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
    this._applySpatial(false); // listener trim
    this._space?.setZone(this._zone || 'open', name === 'rider');
    emit({ type: 'listener', listener: name });
  }

  /** what the player listens on: 'full' (headphones, speakers with bass) or 'phone' (src/audio/speaker.js); remembered */
  setSpeaker(name) {
    if (!Object.hasOwn(SPEAKER, name)) return;
    this.speaker = name; rememberSpeaker(name);
    try { this.inner?.setSpeaker?.(name); } catch { /* */ }
    emit({ type: 'speaker', speaker: name });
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
      c.limiterDuty = s.limiterDuty;
      const te = s.throttleEff;
      if (te != null && te === te) { const raw = c.throttle; c.throttle = Math.max(0, Math.min(1, +te)); inner.update(c); c.throttle = raw; }
      else inner.update(c);
      if (this._amb && (c.speed > 0.3 || this._ambOn || s.wheelspin > 0.05)) {
        // ride layers at AMB_HZ (gains glide; unchanged targets are skipped, so a cruise adds almost no automation)
        const now = performance.now(), on = c.speed > 0.3 || s.wheelspin > 0.05;
        if (now - (this._ambT || 0) > 1000 / AMB_HZ - 2) { this._ambT = now; this._amb.set(s, this.listener, on); this._ambOn = on; }
      }
      this._watchdog();
    } else inner.update(c);
    this._space?.setGround(s.surface, this.environment === 'outdoor' ? this.listener : '', this._spatial?.distance ?? null, this.kind === 'physical' && this.specs?.engine?.cycle === 2);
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
  /** the skid / scrub layer is sounding (tests) */
  get skidLayerOn() { return !!this._amb?.skidding; }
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
  /** Where the bike is: 'open' | 'forest' | 'valley' | 'rock' | 'tunnel', or { zone, wet 0..1 } (src/audio/space.js zoneAt). */
  setSpace(z) {
    this._zone = z && typeof z === 'object' ? { zone: z.zone, wet: z.wet } : z || 'open';
    this._space?.setZone(this._zone, this.listener === 'rider');
  }
  _applySpatial(instant) {
    if (!this._bus || !this.inner?.context) return;
    const t = this.inner.context.currentTime, sp = this._spatial;
    const d = sp ? sp.distance : 3.5;
    const g = (sp ? Math.min(1.6, 3.5 / d) : 1) * (this.kind === 'physical' ? 10 ** ((LISTENER_TRIM_DB[this.listener] || 0) / 20) : 1);
    const delay = sp && sp.doppler ? Math.min(1.4, Math.max(0, (d - 3.5) / SPEED_OF_SOUND)) : 0;
    const lp = sp ? Math.max(2500, 20000 - d * 120) : 20000;
    const mute = this.muted ? 0 : 1;
    const prevDelay = this._delayT ?? 0;
    this._delayT = delay;
    if (instant) { this._bus.gain.value = g * mute; this._delay.delayTime.value = delay; this._glide.jump(delay, t); this._air.frequency.value = lp; this._cutUntil = 0; return; }
    if (t < (this._cutUntil || 0)) return; // a camera cut is being bridged (below): its end state is already scheduled
    if (Math.abs(delay - prevDelay) > 0.02) {
      // camera CUT (trackside / orbit on or off, a new trackside spot): the listener jumped ≥ 7 m at once. Gliding that
      // much delay in a few ms reads the delay line backwards and splices (a click — tools/ride-sound.mjs --scen cams);
      // a cut has no doppler anyway. Dip the bus for 20 ms, jump delay + air filter while silent, fade back in.
      // The device renders a whole buffer ahead in one burst. A ramp that starts "now" may already be half over when the
      // burst reads it, and the dip starts with a step: start one buffer later.
      const bg = this._bus.gain, dl = this._delay.delayTime, af = this._air.frequency, s = t + Math.min(0.05, this.inner.context.baseLatency || 0);
      for (const prm of [bg, dl, af]) { const v = prm.value; prm.cancelScheduledValues(t); prm.setValueAtTime(v, s); }
      bg.linearRampToValueAtTime(0, s + 0.02);
      dl.setValueAtTime(delay, s + 0.021); this._glide.jump(delay, s + 0.021); af.setValueAtTime(lp, s + 0.021);
      bg.setValueAtTime(0, s + 0.022); bg.linearRampToValueAtTime(g * mute, s + 0.045);
      this._cutUntil = s + 0.05; this.stats.cuts = (this.stats.cuts || 0) + 1;
      return;
    }
    this._bus.gain.setTargetAtTime(g * mute, t, 0.05);
    // the delay must glide (an abrupt change is a click); its rate of change IS the doppler shift
    this._glide.to(delay, t);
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
    if (this.kind === 'physical' && name === 'land' && LAYERS && this.environment === 'outdoor') this._landLayer(strength);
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

  /** Landing / hit body: suspension bottoming + tyre slap (sound-layers.js renderLandThud), louder in the helmet. */
  _landLayer(strength) {
    const ctx = this.inner?.context, out = this.inner?.output;
    const offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    if (!ctx || !out || (ctx.state !== 'running' && !offline)) return;
    const s = Math.min(1.5, Math.max(0, +strength || 0));
    if (s < 0.08) return;
    let buf = this._sfxBuf.__land;
    if (!buf) {
      const r = LAYERS.renderLandThud(ctx.sampleRate);
      buf = ctx.createBuffer(2, r.L.length, ctx.sampleRate); buf.copyToChannel(r.L, 0); buf.copyToChannel(r.R, 1);
      this._sfxBuf.__land = buf;
    }
    const now = ctx.currentTime;
    if (now - (this._landT ?? -1) < 0.09) return; // one body per touchdown (front + rear land events)
    this._landT = now;
    const src = ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = 1.08 - 0.12 * Math.min(1, s); // a big hit is deeper
    const g = ctx.createGain();
    g.gain.value = LAYERS.LAND_GAIN * Math.pow(s, 0.8) * (LAYERS.LISTENER_SFX_SCALE[this.listener] ?? 1) * (this.inner.gainMode === 'honest' ? 0.25 : 1);
    src.connect(g); g.connect(out);
    src.onended = () => { try { g.disconnect(); } catch { /* */ } };
    src.start();
    this.stats.landLayered = (this.stats.landLayered || 0) + 1;
  }

  // ── output ─────────────────────────────────────────────────────────────────
  setVolume(v) { this.volume = Math.max(0, Math.min(1.5, +v || 0)); this.inner?.setVolume?.(this.volume); }
  setMuted(b) { this.muted = !!b; this.inner?.setMuted?.(this.muted); this._cutUntil = 0; this._applySpatial(false); }
  setEnvironment(name) {
    this.environment = name === 'outdoor' ? 'outdoor' : 'garage';
    if (this.environment === 'garage') { this.setSpace('open'); this._space?.setGround('dirt', ''); }
    this.inner?.setEnvironment?.(this.environment);
    if (this.environment === 'garage' && this._amb) { this._amb.set({ speed: 0, surface: 'dirt', airborne: true }, this.listener, false); this._ambOn = false; }
  }

  dispose() { this._teardown(); }
}

export default SoundHub;
