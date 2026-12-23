// ─────────────────────────────────────────────────────────────────────────────
// EngineSound — WebAudio front-end for the synthesized single-cylinder engine.
// Contract: see ARCHITECTURE.md → "Audio".
//
//   const snd = new EngineSound();
//   button.onclick = () => snd.unlock();          // must be inside a user gesture
//   snd.setBike('xr650r', SPECS.xr650r);
//   snd.playStart('kick');                        // with EngineSim.start()
//   every frame: snd.update({ rpm, throttle, load, gear, clutch, speed, running, limiter });
//   snd.sfx('shift'); snd.playStop(); snd.setVolume(0.8); snd.setMuted(true);
//
// Synthesis runs in an AudioWorklet (thumper.worklet.js). If AudioWorklet is
// unavailable (old browser, insecure http:// origin on a LAN IP) the same synth
// runs in a ScriptProcessorNode. update() is allocation-free.
//
// Extras (additive, optional): constructor({ forceFallback, seed }),
// unlock(existingContext) — e.g. an OfflineAudioContext for tests,
// sfx(name, strength 0..1+), setEnvironment('garage'|'outdoor'), dispose(),
// fields: ready, context, mode ('worklet'|'script'|'none'), output (master GainNode).
// ─────────────────────────────────────────────────────────────────────────────
import { buildVoice } from './voices.js';
import { ThumperSynth } from './thumper.worklet.js'; // already bundled via voices.js; used by the ScriptProcessor fallback

const WORKLET_URL = new URL('./thumper.worklet.js', import.meta.url);
const PARAM_NAMES = ['rpm', 'throttle', 'load', 'gear', 'clutch', 'speed', 'running', 'limiter'];
const N = PARAM_NAMES.length;
const MASTER_TRIM = 0.9;

function makeImpulse(ctx, seconds, decay, seed) {
  const sr = ctx.sampleRate, len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  let s = seed >>> 0 || 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      const n = (s / 4294967296) * 2 - 1;
      const t = i / sr;
      lp += (n - lp) * (0.25 + 0.5 * Math.exp(-t * 6)); // darker tail
      const early = t < 0.03 ? 0 : 1; // pre-delay → slap of garage walls
      d[i] = lp * early * Math.exp(-t * decay) * 0.5;
    }
  }
  return buf;
}

export class EngineSound {
  constructor(opts = {}) {
    this.opts = opts;
    this.context = null;
    this.mode = 'none';
    this.ready = false;
    this.volume = 0.8;
    this.muted = false;
    this.bikeId = null;
    this.voice = null;
    this.environment = 'garage';
    this._node = null;
    this._params = null;            // AudioParam[] (worklet) — indexed like PARAM_NAMES
    this._synth = null;             // ThumperSynth (script fallback)
    this._vals = new Float64Array(N); // last values sent
    this._vals.fill(NaN);
    this._cur = new Float64Array(N);
    this._unlocking = null;
    this._pending = [];
    this._hidden = false;
    this._lastResumeTry = 0;
    this._onVis = this._onVis.bind(this);
  }

  /**
   * Create / resume the AudioContext and load the synth. Call from a user gesture.
   * @param {BaseAudioContext} [existingCtx] optional context to render into (e.g. OfflineAudioContext)
   */
  unlock(existingCtx) {
    if (this.ready) {
      if (this.context && this.context.state === 'suspended' && !this._hidden && !this.muted && this.context.resume) this.context.resume().catch(() => {});
      return Promise.resolve(true);
    }
    if (this._unlocking) return this._unlocking;
    let ctx = existingCtx || null;
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) { console.warn('[audio] Web Audio not supported'); return Promise.resolve(false); }
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); }
      // resume synchronously inside the gesture (Safari/iOS)
      if (ctx.state !== 'running' && ctx.resume) ctx.resume().catch(() => {});
    }
    this.context = ctx;
    this._offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    this._unlocking = this._init(ctx).then(
      () => true,
      (err) => { console.warn('[audio] init failed', err); this._unlocking = null; return false; },
    );
    return this._unlocking;
  }

  async _init(ctx) {
    // ── master chain: synth → [dry + small-room reverb] → compressor → limiter → master gain → out
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.volume * MASTER_TRIM;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.18;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    const bus = ctx.createGain();
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const verb = ctx.createConvolver();
    verb.normalize = true;
    verb.buffer = makeImpulse(ctx, 0.9, 6.5, 0xabcdef);
    dry.connect(bus); verb.connect(wet); wet.connect(bus);
    bus.connect(comp); comp.connect(lim); lim.connect(master); master.connect(ctx.destination);
    this._master = master; this._dry = dry; this._wet = wet; this._verb = verb; this._comp = comp; this._lim = lim;
    this._applyEnvironment();

    const voice = this.voice || buildVoice(this.bikeId || 'xr650l', null);
    this.voice = voice;
    let src = null;
    if (!this.opts.forceFallback && ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        await ctx.audioWorklet.addModule(WORKLET_URL.href);
        src = new AudioWorkletNode(ctx, 'thumper-engine', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
          processorOptions: { voice, seed: this.opts.seed || ((Math.random() * 0xffffffff) >>> 0) },
        });
        this._params = PARAM_NAMES.map((n) => src.parameters.get(n));
        src.onprocessorerror = (e) => console.warn('[audio] worklet processor error', e);
        this.mode = 'worklet';
      } catch (err) {
        console.warn('[audio] AudioWorklet unavailable, using ScriptProcessor fallback:', err && err.message);
        src = null;
      }
    }
    if (!src) {
      if (!ctx.createScriptProcessor) throw new Error('no ScriptProcessorNode');
      const synth = new ThumperSynth(ctx.sampleRate, this.opts.seed || ((Math.random() * 0xffffffff) >>> 0));
      synth.applyVoice(voice);
      const sp = ctx.createScriptProcessor(1024, 0, 2);
      const cur = this._cur;
      sp.onaudioprocess = (ev) => {
        const ob = ev.outputBuffer;
        const L = ob.getChannelData(0), R = ob.numberOfChannels > 1 ? ob.getChannelData(1) : L;
        synth.setParams(cur[0], cur[1], cur[2], cur[3], cur[4], cur[5], cur[6], cur[7]);
        synth.render(L, R, 0, L.length);
      };
      this._synth = synth;
      src = sp;
      this.mode = 'script';
    }
    this._cur[4] = 1; // clutch engaged by default
    src.connect(dry); src.connect(verb);
    this._node = src;
    this.ready = true;
    if (this.voice !== voice) this._post({ type: 'voice', voice: this.voice }); // setBike() during loading
    for (const m of this._pending.splice(0)) this._post(m);
    if (!this._offline && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVis);
      this._onVis();
    }
  }

  _post(msg) {
    if (!this.ready) {
      // unlock() still loading (e.g. Start pressed in the same gesture): replay once ready
      if (this._unlocking && msg.type !== 'voice' && this._pending.length < 16) this._pending.push(msg);
      return;
    }
    if (this.mode === 'worklet') this._node.port.postMessage(msg);
    else if (this._synth) this._synth.event(msg);
  }

  /** Master output node (post limiter/volume) — tap it with an AnalyserNode for meters/scopes. */
  get output() { return this._master || null; }

  /** Per-bike voice. specs = SPECS[id] (optional). */
  setBike(id, specs) {
    this.bikeId = id;
    this.voice = buildVoice(id, specs);
    this._post({ type: 'voice', voice: this.voice });
  }

  /** 'kick' | 'electric' — starter / kick-start sound; pair with EngineSim.start(). */
  playStart(kind) {
    const v = this.voice;
    if (!kind) kind = v && v.starter === 'kick' ? 'kick' : 'electric';
    this._post({ type: 'start', kind: kind === 'kick' ? 'kick' : 'electric' });
  }

  /** Engine stop (kill switch / key off): combustion stops, crank runs down. */
  playStop() { this._post({ type: 'stop' }); }

  /**
   * Call every frame. Allocation-free.
   * @param {{rpm:number, throttle:number, load?:number, gear?:number, clutch?:number, speed?:number, running?:boolean, limiter?:boolean}} s
   *   rpm crank rpm · throttle 0..1 · load −1..1 (engine torque demand; <0 = engine braking) · gear 0 = neutral ·
   *   clutch 1 = engaged, 0 = lever pulled · speed m/s · running = combustion on · limiter = ignition cut active
   */
  update(s) {
    if (!this.ready || !s) return;
    const c = this._cur;
    const rpm = +s.rpm, thr = +s.throttle, load = +s.load, cl = s.clutch == null ? 1 : +s.clutch, spd = Math.abs(+s.speed);
    c[0] = rpm > 0 ? (rpm < 30000 ? rpm : 30000) : 0;          // NaN / negative (rock-back) → 0
    c[1] = thr > 0 ? (thr < 1 ? thr : 1) : 0;
    c[2] = load > -1 ? (load < 1 ? load : 1) : load <= -1 ? -1 : 0;
    c[3] = s.gear > 0 ? s.gear | 0 : 0;
    c[4] = cl > 0 ? (cl < 1 ? cl : 1) : 0;
    c[5] = spd > 0 ? (spd < 300 ? spd : 300) : 0;
    c[6] = s.running ? 1 : 0;
    c[7] = s.limiter ? 1 : 0;
    if (this.mode === 'worklet') {
      const p = this._params, last = this._vals;
      for (let i = 0; i < N; i++) {
        const x = c[i];
        if (x !== last[i] && x === x) { p[i].value = x; last[i] = x; }
      }
    }
    // auto-recover a context the browser suspended/interrupted (not while hidden/muted)
    const ctx = this.context;
    if (!this._offline && ctx.state !== 'running' && !this._hidden && !this.muted) {
      const now = performance.now();
      if (now - this._lastResumeTry > 1000) { this._lastResumeTry = now; ctx.resume().catch(() => {}); }
    }
  }

  /** One-shot effects: 'shift' | 'neutral' | 'clutch' | 'land' | 'skid' | 'backfire' | 'horn' | 'kill'. strength ≈ 0..1.5 */
  sfx(name, strength = 1) {
    if (name === 'kill') { this.playStop(); return; }
    this._post({ type: 'sfx', name, strength });
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1.5, +v || 0));
    this._applyGain();
  }

  setMuted(b) {
    this.muted = !!b;
    this._applyGain();
    this._suspendIfIdle();
  }

  /** 'garage' (small room ambience) | 'outdoor' (dry, faint slap-back). */
  setEnvironment(name) {
    this.environment = name === 'outdoor' ? 'outdoor' : 'garage';
    this._applyEnvironment();
  }

  _applyEnvironment() {
    if (!this._wet || !this.context) return;
    const t = this.context.currentTime;
    const out = this.environment === 'outdoor';
    this._wet.gain.setTargetAtTime(out ? 0.05 : 0.22, t, 0.1);
    this._dry.gain.setTargetAtTime(out ? 1 : 0.92, t, 0.1);
  }

  _applyGain() {
    if (!this._master || !this.context) return;
    const g = this.muted || this._hidden ? 0 : this.volume * MASTER_TRIM;
    const t = this.context.currentTime;
    this._master.gain.cancelScheduledValues(t);
    this._master.gain.setTargetAtTime(g, t, 0.03);
  }

  _suspendIfIdle() {
    const ctx = this.context;
    if (!ctx || this._offline || !ctx.suspend) return;
    clearTimeout(this._suspTimer);
    if (this.muted || this._hidden) {
      this._suspTimer = setTimeout(() => { if (this.muted || this._hidden) ctx.suspend().catch(() => {}); }, 150);
    } else if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }
  }

  _onVis() {
    this._hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    this._applyGain();
    this._suspendIfIdle();
  }

  dispose() {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._onVis);
    clearTimeout(this._suspTimer);
    try {
      if (this.mode === 'worklet') {
        this._node.port.postMessage({ type: 'dispose' });
        this._node.onprocessorerror = null; // Chrome keeps the node until the page closes: do not let it hold this engine
      }
      else if (this._node) this._node.onaudioprocess = null;
      if (this._node) this._node.disconnect();
    } catch { /* ignore */ }
    if (this.context && !this._offline && this.context.close) this.context.close().catch(() => {});
    this.ready = false; this._node = null; this._synth = null; this.context = null; this.mode = 'none'; this._unlocking = null;
  }
}

export default EngineSound;
