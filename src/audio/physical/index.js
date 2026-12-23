// ─────────────────────────────────────────────────────────────────────────────
// PhysicalEngineSound — WebAudio front-end for the physics-based single-cylinder engine + exhaust model
// (model.js, design: research/sounds/SYNTH-DESIGN.md). Drop-in for EngineSound (ARCHITECTURE.md → Audio):
//
//   const snd = new PhysicalEngineSound();
//   button.onclick = () => snd.unlock();              // user gesture
//   snd.setBike('xr650l', SPECS.xr650l);
//   snd.setExhaust('xr650l-fmf-q4');                  // ids from exhaustOptions(bike) (src/audio/exhausts.js)
//   snd.playStart('electric');  every frame: snd.update({ rpm, throttle, load, gear, clutch, speed, running, limiter });
//
// Extras: setKit({ cyl, carb, restrict }) + kitOptions() (two-strokes, kits-2t.js), setIntake(id), setListener('rear'|'rider'|'front'|'side'|'onboard'|'exhaust'), setPhysicsParams(partial),
// setMode('follow'|'free') (follow: EngineSim owns mean rpm, the model adds the in-cycle physics; free: the model's
// own crank ODE decides rpm — Engine Lab), getVisualState(), getCrank(), setGainMode('comfort'|'honest'),
// setEnvironment('outdoor'|'garage'), startPreview() (silent main-thread model for visuals before unlock),
// dispose(); fields ready, context, mode ('worklet'|'script'|'preview'|'none'), output, analyser, cpu, stats.
//
// Multi-cylinder engines (bikes.js LAB_ENGINES, cylinders > 1 or graph exhaust/intake networks) run MultiEngine
// (multicyl.js) through the same transport; createEngine() picks the class, setQuality('high'|'low'|'verylow') picks the
// phase-cloned tier. Single-cylinder configs keep the untouched PhysicalEngine code path. Two-stroke engines
// (engine def type '2T', bikes.js Tomos entries) run TwoStrokeEngine (twostroke.js), picked by the same createEngine().
//
// The AudioWorklet has its own global scope. Bundle its model dependencies into a
// single script with Vite's worker pipeline. If worklets are unavailable, the
// same model still runs on the main thread in a ScriptProcessorNode.
// ─────────────────────────────────────────────────────────────────────────────
import { VIZ, LISTENER_PRESETS } from './model.js';
import { createEngine, engineMatches } from './multicyl.js';
import { compileConfig } from './config.js';
import { engineFor } from './bikes.js';
import { buildExhaust, buildIntake, exhaustOptions, intakeOptions, findExhaust } from '../exhausts.js';
import { twoStrokeKits } from './kits-2t.js';
import { OutputBuffer } from './output-buffer.js';
import { SPEAKER, savedSpeaker, rememberSpeaker } from '../speaker.js';
import { LiveDrive } from './live.js';

// The eager URL import is just a string. Only addModule fetches the processor.
// Plain Node physics tests and unbundled modules can still import this file.
const WORKLET_URL = import.meta.env
  ? import.meta.glob('./engine.worklet.js', { query: '?worker&url', eager: true, import: 'default' })['./engine.worklet.js']
  : new URL(/* @vite-ignore */ './engine.worklet.js', import.meta.url).href;
const PARAM_NAMES = ['rpm', 'throttle', 'load', 'gear', 'clutch', 'speed', 'running', 'limiter', 'loadTorque', 'extraInertia'];
const NP = PARAM_NAMES.length;
// gain staging: the model outputs calibrated pressure × MASTER_GAIN (1.0 FS = 120 dB SPL at the listener).
// 'honest' keeps relative loudness (stock vs open pipe) with only a safety limiter; 'comfort' adds a gentle
// compressor so a stock idle is audible on laptop speakers while a straight pipe at the limiter does not clip.
const GAIN = {
  honest: { trim: 0.5, thr: 0, ratio: 1, knee: 0 },
  comfort: { trim: 2.0, thr: -26, ratio: 3, knee: 14 },
};

const SHELF_HZ = 220; // bass turned down for a phone speaker (../speaker.js)
/** Time the audio thread may spend compiling the model before the first note (engine.worklet.js _warmUp). */
const WARM_MS = 180;

/**
 * Resolves once the audio clock keeps pace with real time. Building and warming the model holds the audio thread up for a
 * quarter of a second; the browser then renders the backlog in a burst, and a start inside it would lose its first strokes.
 */
async function clockSettled(ctx, limit = 250) {
  const t0 = performance.now();
  for (let calm = 0, lag = NaN; calm < 4 && performance.now() - t0 < limit && ctx.state === 'running';) {
    await new Promise((r) => setTimeout(r, 15));
    const d = performance.now() - 1000 * ctx.currentTime;
    calm = Math.abs(d - lag) < 12 ? calm + 1 : 0; lag = d;
  }
}

function makeImpulse(ctx, seconds, decay, seed) {
  const sr = ctx.sampleRate, len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  let s = seed >>> 0 || 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      const n = (s / 4294967296) * 2 - 1, t = i / sr;
      lp += (n - lp) * (0.25 + 0.5 * Math.exp(-t * 6));
      d[i] = lp * (t < 0.03 ? 0 : 1) * Math.exp(-t * decay) * 0.5;
    }
  }
  return buf;
}

export class PhysicalEngineSound {
  constructor(opts = {}) {
    this.opts = opts;
    this.context = null;
    this.mode = 'none';
    this.ready = false;
    this.volume = 0.8;
    this.muted = false;
    this.environment = opts.environment || 'outdoor';
    this.gainMode = opts.gainMode || 'comfort';
    this.speaker = SPEAKER[opts.speaker] ? opts.speaker : savedSpeaker();
    this.simMode = opts.mode === 'free' ? 'free' : 'follow';
    this.bikeId = null; this.specs = null;
    this.exhaustId = null; this.intakeId = null; this.knobs = {}; this.listener = opts.listener || 'rear';
    this.kit = null;              // two-stroke engine kit { cyl, carb, restrict } (kits-2t.js); null = stock
    this.physics = {}; this.quality = opts.quality || 'high';
    // automatic quality fallback (multi-cylinder engines only; MULTI-CYLINDER-DESIGN §9.3): opts.autoQuality === false disables
    this.autoQuality = opts.autoQuality !== false; this.qualityAuto = false; this._qHot = 0; this._qT = 0; this._qUser = this.quality;
    this.cfg = null; this.engine = null; this.geometry = null;
    this._shadow = null;          // main-thread PhysicalEngine used for describe() (geometry) — never rendered
    this._local = null;           // main-thread PhysicalEngine (script fallback / silent preview)
    this._live = new LiveDrive(); // controls and starting for a main-thread model (the worklet has its own)
    this._node = null; this._params = null; this._spN = 0;
    this._vals = new Float64Array(NP).fill(NaN);
    this._cur = new Float64Array(NP); this._cur[4] = 1;
    this._ctl = new Float64Array(NP);
    this._unlocking = null; this._pending = [];
    this._hidden = false; this._lastResumeTry = 0;
    // visual state (latest buffers from the worklet / local model)
    this.vis = { frame: new Float64Array(VIZ.FRAME_LEN), cycle: new Float32Array(VIZ.CYCLE_LEN), strobe: null, frameT: -1, cycleN: 0, strobeN: 0, frameWall: 0 };
    this.stats = null; this.cpu = { mean: 0, max: 0 };
    this._sab = null;
    this._crank = { theta: 0, deg: 0, omega: 0, rpm: 0, cycle: 0, time: 0 };
    this._onVis = this._onVis.bind(this);
    this._previewRAF = 0;
    this._ring = new Float32Array(16384); this._ringW = 0; // mono output of a main-thread model (preview / script)
  }

  // ── configuration ─────────────────────────────────────────────────────────
  setBike(id, specs) {
    this.bikeId = id; this.specs = specs || null;
    const opts = exhaustOptions(id);
    if (!this.exhaustId || !opts.some((o) => o.id === this.exhaustId))
      this.exhaustId = specs?.sound?.stockExhaustId || `${id}-stock`;
    const ins = intakeOptions(id);
    if (!this.intakeId || !ins.some((o) => o.id === this.intakeId)) this.intakeId = ins[0] ? ins[0].id : null;
    this.cfg = compileConfig(id, specs, { exhaust: this.exhaustId, intake: this.intakeId, knobs: this.knobs, listener: this.listener, kit: this.kit });
    this.engine = this.cfg.engine;
    this._qT = performance.now(); this._qHot = 0;
    this._refreshGeometry('config');
    this._send({ type: 'config', cfg: this.cfg, mode: this.simMode });
    if (Object.keys(this.physics).length) this._send({ type: 'physics', p: this.physics });
    if (this.qualityAuto) this.setQuality(this._qUser); // a bike change undoes an automatic tier step
  }

  /** Swap exhaust (crossfaded; `instant` for A/B tests). knobs: { discs, packing, insert, sparkArrestor } */
  setExhaust(optionId, { instant = false, knobs } = {}) {
    if (!this.engine) return null;
    if (knobs) this.knobs = { ...this.knobs, ...knobs };
    const ex = buildExhaust(this.engine, optionId, this.knobs);
    this.exhaustId = optionId; this.cfg.exhaust = ex;
    this._refreshGeometry('exhaust', ex, instant);
    this._send({ type: 'exhaust', ex, instant });
    return ex.meta;
  }

  setIntake(optionId) {
    if (!this.engine) return null;
    const inCfg = buildIntake(this.engine, optionId);
    this.intakeId = optionId; this.cfg.intake = inCfg;
    this._refreshGeometry('intake', inCfg);
    this._send({ type: 'intake', inCfg });
    return inCfg.meta;
  }

  setListener(name) {
    this.listener = LISTENER_PRESETS[name] ? name : 'rear';
    if (this.cfg) this.cfg.listener = this.listener;
    this._send({ type: 'listener', name: this.listener });
  }

  /** { jetting, ignOffset, ccv, popScale, warm, mechGain, noiseGain, lashScale, flywheel } */
  setPhysicsParams(partial) {
    Object.assign(this.physics, partial);
    this._send({ type: 'physics', p: partial });
  }

  setMode(m) { this.simMode = m === 'free' ? 'free' : 'follow'; this._send({ type: 'mode', mode: this.simMode }); }

  /** Two-stroke engine kit (kits-2t.js): { cyl, carb, restrict } option ids from kitOptions(); null = stock. Rebuilds the
   *  engine + networks (a new cylinder is a new engine: the model restarts like a bike change). */
  setKit(kit) { this.kit = kit && Object.keys(kit).length ? { ...kit } : null; if (this.bikeId) this.setBike(this.bikeId, this.specs); return this.engine && this.engine.kit; }
  kitOptions(bikeId = this.bikeId) { return twoStrokeKits(bikeId); }
  exhaustOptions(bikeId = this.bikeId) { return exhaustOptions(bikeId); }
  intakeOptions(bikeId = this.bikeId) { return intakeOptions(bikeId); }
  describeExhaust(id) { return findExhaust(this.bikeId, id); }

  _refreshGeometry(kind, x, instant) {
    // single-cylinder configs use the untouched PhysicalEngine, multi-cylinder / graph ones MultiEngine (multicyl.js)
    if (!engineMatches(this._shadow, this.cfg)) { this._shadow = createEngine(48000, 1, this.cfg); kind = 'config'; }
    const s = this._shadow;
    if (kind === 'config') s.configure(this.cfg);
    else if (kind === 'exhaust') s.setExhaust(x, true);
    else if (kind === 'intake') s.setIntake(x);
    this.geometry = s.describe();
    if (this._local) {
      if (!engineMatches(this._local, this.cfg)) this._swapLocal();
      else if (kind === 'config') { this._local.configure(this.cfg); this._local.setMode(this.simMode); }
      // (exhaust / intake swaps reach the local model through _send)
    }
    void instant;
  }

  // ── transport ─────────────────────────────────────────────────────────────
  _send(msg) {
    if (this.mode === 'worklet') { this._node.port.postMessage(msg); return; }
    if (this._local) { this._applyLocal(msg); return; }
    if (this._unlocking && this._pending.length < 32) this._pending.push(msg);
  }

  /** main-thread model of the other class (single ⇄ multi-cylinder), keeping seed, mode, physics, listener, quality */
  _swapLocal() {
    const old = this._local;
    const e = this._makeLocal(old ? old.seed0 || 12345 : 12345);
    if (old) { Object.assign(e.c, old.c); e.vizOn = old.vizOn; e.setListener(this.listener); }
    return e;
  }

  /** multi-cylinder engines: 'high' (every cylinder physical) | 'low' | 'verylow' (phase-cloned cylinders, cheaper) */
  setQuality(q, { auto = false } = {}) {
    this.quality = q === 'low' || q === 'verylow' ? q : 'high';
    this.qualityAuto = auto; this._qT = performance.now(); this._qHot = 0;
    if (!auto) this._qUser = this.quality;
    if (this._shadow && this._shadow.setQuality) { this._shadow.setQuality(this.quality); this.geometry = this._shadow.describe(); }
    this._send({ type: 'quality', q: this.quality });
  }

  _applyLocal(m) {
    const e = this._local;
    switch (m.type) {
      case 'config': if (e.E !== m.cfg.engine) e.configure(m.cfg); e.setMode(m.mode || this.simMode); break;
      case 'exhaust': e.setExhaust(m.ex, !!m.instant); break;
      case 'intake': e.setIntake(m.inCfg); break;
      case 'quality': if (e.setQuality) e.setQuality(m.q); break;
      case 'listener': e.setListener(m.name); break;
      case 'mode': e.setMode(m.mode); break;
      case 'physics': e.setPhysics(m.p); break;
      case 'event': e.event(m.e); break;
      case 'start': if (e.mode === 'follow') this._live.start(e, m.kind); else e.event(m); break;
      case 'stop': this._live.stop(); e.event(m); break;
      case 'sfx': case 'strobe': case 'reset': case 'warm': e.event(m); break;
      case 'state': for (const k in m.patch) if (typeof e[k] === 'number') e[k] = +m.patch[k]; break;
    }
  }

  /**
   * Create / resume the AudioContext and load the model. Call from a user gesture.
   * @param {BaseAudioContext} [existingCtx] e.g. an OfflineAudioContext for tests
   */
  unlock(existingCtx) {
    if (this.ready && this.mode !== 'preview') {
      if (this.context && this.context.state === 'suspended' && !this._hidden && !this.muted && this.context.resume) this.context.resume().catch(() => {});
      return Promise.resolve(true);
    }
    if (this._unlocking) return this._unlocking;
    let ctx = existingCtx || null;
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) { console.warn('[physical-audio] Web Audio not supported'); return Promise.resolve(false); }
      const latencyHint = (this._buffer = new OutputBuffer()).latencyHint;
      try { ctx = new AC({ latencyHint, sampleRate: 48000 }); } catch { try { ctx = new AC({ latencyHint }); } catch { ctx = new AC(); } }
      if (ctx.state !== 'running' && ctx.resume) ctx.resume().catch(() => {});
    }
    this.context = ctx;
    this._offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    this._unlocking = this._init(ctx).then(() => true, (err) => { console.warn('[physical-audio] init failed', err); this._unlocking = null; return false; });
    return this._unlocking;
  }

  async _init(ctx) {
    // chain: source → trim → compressor → limiter (−1 dBFS) → [dry + room] → master (volume) → out (+ analyser tap)
    const trim = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.attack.value = 0.005; comp.release.value = 0.3;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
    const dry = ctx.createGain(), wet = ctx.createGain(), verb = ctx.createConvolver();
    verb.normalize = true; verb.buffer = makeImpulse(ctx, 0.9, 6.5, 0xabcdef);
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.volume;
    const shelf = ctx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = SHELF_HZ; shelf.gain.value = 0;
    this._shelf = shelf; this._shelfOn = false; trim.connect(comp); comp.connect(lim); lim.connect(dry); verb.connect(wet); dry.connect(master); wet.connect(master);
    this._verb = verb; this._verbOn = false; // the convolver is only in the graph for 'garage' (it costs CPU even when silent)
    master.connect(ctx.destination);
    this._trim = trim; this._comp = comp; this._lim = lim; this._dry = dry; this._wet = wet; this._master = master;
    this._applyGainMode(); this._applyEnvironment();

    if (!this.cfg) this.setBike(this.bikeId || 'xr650l', this.specs);
    this._stopPreview(true);
    const seed = this.opts.seed || ((Math.random() * 0xffffffff) >>> 0);
    let src = null;
    if (!this.opts.forceFallback && ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        await ctx.audioWorklet.addModule(WORKLET_URL);
        src = new AudioWorkletNode(ctx, 'thumper-physical', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
          processorOptions: { seed, cfg: this.cfg, mode: this.simMode, viz: this.opts.viz !== false, quality: this.quality, warmMs: this._offline ? 0 : WARM_MS },
        });
      } catch (err) {
        console.warn('[physical-audio] worklet load failed:', err && err.message);
      }
      if (src) {
        this._params = PARAM_NAMES.map((n) => src.parameters.get(n));
        src.port.onmessage = (ev) => this._onMsg(ev.data);
        src.onprocessorerror = (e) => console.warn('[physical-audio] processor error', e);
        if (typeof SharedArrayBuffer !== 'undefined' && typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated) {
          this._sab = new Float64Array(new SharedArrayBuffer(8 * 8));
          src.port.postMessage({ type: 'sab', sab: this._sab.buffer });
        }
        this.mode = 'worklet'; this._node = src; // messages and exhaust choices may arrive while it warms up
        if (Object.keys(this.physics).length) src.port.postMessage({ type: 'physics', p: this.physics });
        // 'ready' comes once the model is built and compiled. Starting before that would put the first kick into the gap.
        // A suspended context (no gesture yet) never constructs the processor: do not wait for it.
        if (!this._offline && ctx.state === 'running') await new Promise((done) => { this._onReady = done; setTimeout(done, 1200); });
        if (!this._offline) await clockSettled(ctx);
        if (this.context !== ctx) throw new Error('disposed while loading');
      }
    }
    if (!src) {
      if (!ctx.createScriptProcessor) throw new Error('no ScriptProcessorNode');
      this._makeLocal(seed);
      const sp = ctx.createScriptProcessor(1024, 0, 2);
      sp.onaudioprocess = (ev) => {
        const e = this._local; // (rebuilt when the bike switches between single- and multi-cylinder)
        const ob = ev.outputBuffer;
        const L = ob.getChannelData(0), R = ob.numberOfChannels > 1 ? ob.getChannelData(1) : L;
        const t0 = performance.now();
        const mt0 = e.time;
        for (let i = 0; i < L.length; i += 128) this._renderLocal(L, R, i, 128);
        this._toRing(L, R, L.length);
        // this buffer is HEARD from ev.playbackTime on (currentTime is earlier by the ScriptProcessor's buffering)
        this._pollLocal(ev.playbackTime > 0 ? ev.playbackTime : ctx.currentTime, mt0);
        const dt = performance.now() - t0, budget = L.length / ctx.sampleRate * 1000;
        this.cpu.mean = this.cpu.mean * 0.9 + 0.1 * dt / budget; this.cpu.max = Math.max(this.cpu.max * 0.995, dt / budget);
        if (++this._spN % 24 === 0) this._autoQuality(); // ≈ 2 Hz at 1024-sample buffers, as the worklet's stats
      };
      src = sp; this.mode = 'script';
    }
    src.connect(trim);
    this._node = src;
    this.ready = true;
    for (const m of this._pending.splice(0)) this._send(m);
    if (!this._offline && typeof document !== 'undefined') { document.addEventListener('visibilitychange', this._onVis); this._onVis(); }
  }

  _makeLocal(seed) {
    const e = createEngine(this.context ? this.context.sampleRate : 48000, seed, this.cfg);
    e.seed0 = seed;
    if (this.cfg) e.configure(this.cfg);
    e.setMode(this.simMode);
    if (Object.keys(this.physics).length) e.setPhysics(this.physics);
    if (e.setQuality) e.setQuality(this.quality);
    this._local = e;
    return e;
  }

  /** one block of a main-thread model; follow mode goes through the same LiveDrive as the worklet */
  _renderLocal(L, R, offset, n) {
    const c = this._cur, e = this._local;
    if (e.mode === 'follow') { this._live.render(e, c, L, R, offset, n); return; }
    this._live.release(e);
    e.setControls(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]);
    e.c.loadTorque = c[8]; e.c.extraInertia = c[9];
    e.render(L, R, offset, n);
  }

  _pollLocal(t, mt0) {
    const e = this._local, v = this.vis;
    // mt0 = model clock at the block's first sample: the frame was captured inside the block at model time frame[1]
    if (e.frameReady) { const tf = mt0 == null ? t : t + (e.frame[1] - mt0); v.frame.set(e.frame); v.frame[1] = tf; v.frameT = tf; v.frameWall = performance.now(); e.frameReady = false; }
    if (e.cycleReady) { v.cycle.set(e.cycle); v.cycleN++; e.cycleReady = false; }
    if (e.strobeReady) { if (!v.strobe) v.strobe = new Float32Array(e.strobe.length); v.strobe.set(e.strobe); v.strobeN++; e.strobeReady = false; }
    this.stats = e.stats;
  }

  _onMsg(m) {
    const v = this.vis, node = this._node;
    switch (m.type) {
      case 'frame': v.frame.set(m.buf); v.frameT = m.buf[1]; v.frameWall = performance.now(); node.port.postMessage({ type: 'ret', kind: 'frame', buf: m.buf }, [m.buf.buffer]); break;
      case 'cycle': v.cycle.set(m.buf); v.cycleN++; node.port.postMessage({ type: 'ret', kind: 'cycle', buf: m.buf }, [m.buf.buffer]); break;
      case 'strobe': if (!v.strobe) v.strobe = new Float32Array(m.buf.length); v.strobe.set(m.buf); v.strobeN++; node.port.postMessage({ type: 'ret', kind: 'strobe', buf: m.buf }, [m.buf.buffer]); break;
      case 'ready': this._onReady?.(); this._onReady = null; break;
      case 'stats': this.stats = m.stats; this.cpu = m.cpu; this._autoQuality(); this._buffer?.watch(this.context?.playbackStats, performance.now(), this._cur[6] === 1); break;
    }
  }

  /**
   * Automatic tier fallback for multi-cylinder engines (the design's "automatic downgrade", MULTI-CYLINDER-DESIGN §9.3):
   * when the measured render cost stays above half the real-time block budget for ~1.5 s (3 stats messages at 2 Hz),
   * step down one tier (high → low → verylow). Never steps up by itself (no oscillation); a bike change or an explicit
   * setQuality() re-arms it. Single-cylinder engines (all app bikes) ignore quality, so nothing changes for them.
   * Grace period 3 s after a change (JIT warm-up). this.qualityAuto = true marks an automatic step.
   */
  _autoQuality() {
    if (!this.autoQuality || !this.cpu || !(this.geometry && this.geometry.cylinders > 1) || this.quality === 'verylow') return;
    if (performance.now() - this._qT < 3000) return;
    this._qHot = this.cpu.mean > 0.5 ? this._qHot + 1 : 0;
    if (this._qHot >= 3) this.setQuality(this.quality === 'high' ? 'low' : 'verylow', { auto: true });
  }

  /**
   * Silent main-thread run of the model for visuals (no AudioContext): used by the Engine Lab before the user
   * unlocks audio and in screenshot mode. `speed` < 1 runs the simulation slower than real time.
   */
  startPreview({ speed = 1, deterministic = false } = {}) {
    if (this.mode === 'worklet' || this.mode === 'script') return;
    if (!this.cfg) this.setBike(this.bikeId || 'xr650l', this.specs);
    if (!this._local) this._makeLocal(this.opts.seed || 12345);
    this.mode = 'preview'; this.ready = true; this.previewSpeed = speed;
    const e = this._local, fs = e.fs;
    const L = new Float32Array(fs / 10), R = new Float32Array(fs / 10);
    this._pv = { L, R, t: 0, last: performance.now() };
    if (deterministic) return;
    const tick = () => {
      if (this.mode !== 'preview') return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - this._pv.last) / 1000) * this.previewSpeed; this._pv.last = now;
      this.previewStep(dt);
      this._previewRAF = requestAnimationFrame(tick);
    };
    this._previewRAF = requestAnimationFrame(tick);
  }

  /** advance the silent preview model by dt seconds (also usable directly, e.g. deterministic screenshots) */
  previewStep(dt) {
    if (!this._local || !this._pv) return;
    const e = this._local, pv = this._pv;
    let n = Math.round(dt * e.fs);
    while (n > 0) {
      const k = Math.min(n, 128);
      this._renderLocal(pv.L, pv.R, 0, k);
      this._toRing(pv.L, pv.R, k);
      n -= k; pv.t += k / e.fs;
      this._pollLocal(pv.t);
    }
  }

  _toRing(L, R, n) {
    const r = this._ring, m = r.length - 1;
    let w = this._ringW;
    for (let i = 0; i < n; i++) { r[w] = 0.5 * (L[i] + R[i]); w = (w + 1) & m; }
    this._ringW = w;
  }

  /**
   * Most recent output samples (mono) into `out` (length ≤ 16384, ≤ analyser.fftSize in worklet mode).
   * Worklet: post-limiter analyser tap; preview/script: raw model output (calibrated Pa × MASTER_GAIN).
   * Returns the sample rate.
   */
  getWaveform(out) {
    if (this.mode === 'worklet' && this.analyser) {
      const a = this.analyser;
      if (!this._wf || this._wf.length !== a.fftSize) this._wf = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(this._wf);
      const n = Math.min(out.length, this._wf.length), off = this._wf.length - n;
      for (let i = 0; i < n; i++) out[i] = this._wf[off + i];
      for (let i = n; i < out.length; i++) out[i] = 0;
      return this.context.sampleRate;
    }
    const r = this._ring, m = r.length - 1, n = Math.min(out.length, r.length);
    let k = (this._ringW - n) & m;
    for (let i = 0; i < n; i++) { out[i] = r[k]; k = (k + 1) & m; }
    return this._local ? this._local.fs : 48000;
  }

  _stopPreview(keepLocal) {
    if (this._previewRAF) cancelAnimationFrame(this._previewRAF);
    this._previewRAF = 0;
    if (this.mode === 'preview') { this.mode = 'none'; this.ready = false; }
    this._local = null; // the audio transport builds its own model (the worklet's, or a fresh ScriptProcessor one)
    void keepLocal;
    this._pv = null;
  }

  // ── per-frame API (EngineSound contract) ─────────────────────────────────
  /**
   * Call every frame. Allocation-free.
   * {rpm, throttle, load, gear, clutch, speed, running, limiter, limiterDuty?, loadTorque?, extraInertia?}
   */
  update(s) {
    if (!s) return;
    const c = this._cur;
    const rpm = +s.rpm, thr = +s.throttle, load = +s.load, cl = s.clutch == null ? 1 : +s.clutch, spd = Math.abs(+s.speed);
    c[0] = rpm > 0 ? (rpm < 30000 ? rpm : 30000) : 0;
    c[1] = thr > 0 ? (thr < 1 ? thr : 1) : 0;
    c[2] = load > -1 ? (load < 1 ? load : 1) : load <= -1 ? -1 : 0;
    c[3] = s.gear > 0 ? s.gear | 0 : 0;
    c[4] = cl > 0 ? (cl < 1 ? cl : 1) : 0;
    c[5] = spd > 0 ? (spd < 300 ? spd : 300) : 0;
    c[6] = s.running ? 1 : 0;
    c[7] = Number.isFinite(s.limiterDuty) ? Math.min(1, Math.max(0, s.limiterDuty)) : s.limiter ? 1 : 0;
    const lt = +s.loadTorque, xi = +s.extraInertia;
    c[8] = lt === lt ? Math.max(-500, Math.min(500, lt)) : 0;
    c[9] = xi > 0 ? Math.min(10, xi) : 0;
    if (this.mode === 'worklet') {
      const p = this._params, last = this._vals;
      for (let i = 0; i < NP; i++) { const x = c[i]; if (x !== last[i] && x === x) { p[i].value = x; last[i] = x; } }
      const ctx = this.context;
      if (!this._offline && ctx.state !== 'running' && !this._hidden && !this.muted) {
        const now = performance.now();
        if (now - this._lastResumeTry > 1000) { this._lastResumeTry = now; ctx.resume().catch(() => {}); }
      }
    }
  }

  playStart(kind) {
    const e = this.engine;
    if (!kind) kind = e && e.starter === 'kick' ? 'kick' : 'electric';
    this._send({ type: 'start', kind: kind === 'kick' ? 'kick' : 'electric' });
  }
  playStop() { this._send({ type: 'stop' }); }
  sfx(name, strength = 1) {
    if (name === 'kill') { this.playStop(); return; }
    this._send({ type: 'sfx', name, strength });
  }
  /** capture one 720° cycle of 6° snapshots (slow-motion playback in the lab) */
  captureStrobe() { this._send({ type: 'strobe' }); }
  /** test / lab hook: set numeric model fields (e.g. { w: 130 } to spin the crank) */
  setState(patch) { this._send({ type: 'state', patch }); }
  event(e) { this._send({ type: 'event', e }); }

  setVolume(v) { this.volume = Math.max(0, Math.min(1.5, +v || 0)); this._applyGain(); }
  setMuted(b) { this.muted = !!b; this._applyGain(); this._suspendIfIdle(); }
  /** 'full' (headphones, desktop speakers) or 'phone' (../speaker.js) */
  setSpeaker(name, { remember = false } = {}) {
    if (!SPEAKER[name]) return;
    this.speaker = name;
    if (remember) rememberSpeaker(name);
    this._applyGainMode();
  }
  setGainMode(m) { this.gainMode = GAIN[m] ? m : 'comfort'; this._applyGainMode(); }
  setEnvironment(name) { this.environment = name === 'garage' ? 'garage' : 'outdoor'; this._applyEnvironment(); }

  _applyGainMode() {
    if (!this._trim) return;
    const g = GAIN[this.gainMode], t = this.context.currentTime;
    const sp = SPEAKER[this.speaker], shelf = sp.shelf !== 0 || this._shelfOn;
    if (shelf && !this._shelfOn) { this._trim.disconnect(this._comp); this._trim.connect(this._shelf); this._shelf.connect(this._comp); this._shelfOn = true; }
    this._shelf.gain.setTargetAtTime(sp.shelf, t, 0.05);
    this._trim.gain.setTargetAtTime(g.trim * sp.gain, t, 0.05);
    this._comp.threshold.value = g.thr; this._comp.ratio.value = g.ratio; this._comp.knee.value = g.knee;
  }
  _applyEnvironment() {
    if (!this._wet) return;
    const t = this.context.currentTime, garage = this.environment === 'garage';
    if (garage && !this._verbOn) { this._lim.connect(this._verb); this._verbOn = true; }
    else if (!garage && this._verbOn) { const v = this._verb, l = this._lim; setTimeout(() => { if (this.environment !== 'garage' && this._verbOn) { try { l.disconnect(v); } catch { /* */ } this._verbOn = false; } }, 400); }
    this._wet.gain.setTargetAtTime(garage ? 0.22 : 0.0, t, 0.1);
    this._dry.gain.setTargetAtTime(garage ? 0.92 : 1, t, 0.1);
  }
  _applyGain() {
    if (!this._master || !this.context) return;
    // start one output buffer later: the device may be rendering past currentTime already, and a late start is a step
    const g = this.muted || this._hidden ? 0 : this.volume, t = this.context.currentTime + Math.min(0.05, this.context.baseLatency || 0);
    this._master.gain.cancelScheduledValues(t);
    this._master.gain.setTargetAtTime(g, t, 0.02); // −65 dB when the context suspends 150 ms later (_suspendIfIdle)
  }
  _suspendIfIdle() {
    const ctx = this.context;
    if (!ctx || this._offline || !ctx.suspend) return;
    clearTimeout(this._suspTimer);
    if (this.muted || this._hidden) this._suspTimer = setTimeout(() => { if (this.muted || this._hidden) ctx.suspend().catch(() => {}); }, 150);
    else if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  _onVis() {
    this._hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    this._applyGain(); this._suspendIfIdle();
  }

  /** master output (post limiter / volume) */
  get output() { return this._master || null; }
  /** lazily created AnalyserNode on the output (for spectrum displays) */
  get analyser() {
    if (!this._an && this._master) { this._an = this.context.createAnalyser(); this._an.fftSize = 8192; this._an.smoothingTimeConstant = 0.6; this._master.connect(this._an); }
    return this._an || null;
  }

  /**
   * Crank state extrapolated to what is being heard now (audio clock is the master).
   * Returns a reused object { theta (rad, 0..4π), deg (0..720), omega (rad/s), rpm, cycle, time }.
   */
  getCrank() {
    const o = this._crank, f = this.vis.frame;
    let th, w, cyc, t0, now;
    if (this._sab && this.mode === 'worklet') { const s = this._sab; th = s[0]; cyc = s[1]; w = s[2]; t0 = s[4]; }
    else { th = f[2]; cyc = f[3]; w = f[4]; t0 = this.vis.frameT; }
    if (this.mode === 'worklet' && this.context) {
      const ts = this.context.getOutputTimestamp ? this.context.getOutputTimestamp() : null;
      now = ts && ts.contextTime ? ts.contextTime + (performance.now() - ts.performanceTime) / 1000 : this.context.currentTime;
    } else if (this.mode === 'preview') now = this._pv ? this._pv.t : t0;
    else now = this.context ? this.context.currentTime : t0;
    const dt = Math.max(-0.1, Math.min(0.1, now - t0));
    let x = th + w * dt; const P = 4 * Math.PI; x = ((x % P) + P) % P;
    o.theta = x; o.deg = x * 180 / Math.PI; o.omega = w; o.rpm = w * 30 / Math.PI; o.cycle = cyc; o.time = now;
    return o;
  }

  /**
   * Everything the visualisers need: { frame, cycle, strobe, geometry, crank, stats, cpu, mode }.
   * frame: Float64Array (see model.js _viz for the index map; [64…] exhaust A, B, intake pressure profiles, Pa gauge)
   * cycle: Float32Array 16 + 720×6 (p abs, ṁex, ṁin, port p ex/in gauge, T per crank degree, last full cycle;
   *   header [2] IMEP [3] pmax [4] θ@pmax [5] VE [6] xr [7] rpm [8] torque [9] burn completeness)
   * strobe: Float32Array of 120 snapshots per 6° (after captureStrobe())
   */
  getVisualState() {
    return { frame: this.vis.frame, cycle: this.vis.cycle, cycleN: this.vis.cycleN, strobe: this.vis.strobe, strobeN: this.vis.strobeN,
      geometry: this.geometry, crank: this.getCrank(), stats: this.stats, cpu: this.cpu, mode: this.mode,
      exhaust: this.cfg ? this.cfg.exhaust.meta : null, engine: this.engine };
  }

  dispose() {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._onVis);
    clearTimeout(this._suspTimer);
    this._stopPreview(false);
    try {
      if (this.mode === 'worklet') {
        // Queued visualization frames must not return buffers to a disposed node.
        this._node.port.onmessage = null;
        // Chrome keeps every AudioWorkletNode until the page closes: its handlers must not hold this engine too.
        this._node.onprocessorerror = null;
        this._node.port.postMessage({ type: 'dispose' });
      }
      else if (this._node) this._node.onaudioprocess = null;
      if (this._node) this._node.disconnect();
    } catch { /* ignore */ }
    if (this.context && !this._offline && this.context.close) this.context.close().catch(() => {});
    this.ready = false; this._node = null; this._local = null; this.context = null; this.mode = 'none'; this._unlocking = null;
  }
}

export { exhaustOptions, intakeOptions, LISTENER_PRESETS, engineFor };
export default PhysicalEngineSound;
