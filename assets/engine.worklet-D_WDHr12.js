var e=`// ─────────────────────────────────────────────────────────────────────────────
// AudioWorkletProcessor 'thumper-physical' — runs the physical engine model (model.js) on the audio thread.
// The audio clock is the master: crank angle / speed / audio time are published every 128-sample block
// (SharedArrayBuffer when the page is cross-origin isolated, otherwise in the 60 Hz frame messages,
// which the main thread extrapolates with getOutputTimestamp()).
//
// Messages in  (port):  { type:'config', cfg }                 full config (compileConfig())
//                       { type:'exhaust', ex, instant }       buildExhaust() result — crossfaded swap
//                       { type:'intake', inCfg }  { type:'listener', name }  { type:'mode', mode }
//                       { type:'controls', v:Float64Array(10) } rpm, thr, load, gear, clutch, speed, running, limiter, loadTorque, extraInertia
//                       { type:'physics', p }  { type:'event', e }  { type:'start'|'stop'|'sfx' … } (EngineSound-style)
//                       { type:'params', on } (controls come from the k-rate AudioParams — default)
//                       { type:'viz', on }  { type:'ret', kind, buf } (buffer returned to the pool)  { type:'sab', sab }
//                       { type:'state', patch } (test hook: set model fields, e.g. { w: 130 })  { type:'dispose' }
//                       { type:'quality', q:'high'|'low'|'verylow' } (multi-cylinder engines: phase-cloned tiers)
// Engine class: createEngine() (multicyl.js) — single-cylinder configs run the untouched PhysicalEngine, multi-cylinder
// or graph-network configs run MultiEngine, two-stroke configs (type '2T') TwoStrokeEngine (twostroke.js); a config /
// exhaust / intake that needs another class rebuilds the engine.
// Messages out (port):  { type:'frame', buf:Float64Array }  { type:'cycle', buf:Float32Array }  { type:'strobe', buf }
//                       { type:'stats', stats, cpu }  (2 Hz)   { type:'ready' }
// ─────────────────────────────────────────────────────────────────────────────
import { VIZ } from './model.js';
import { createEngine, engineMatches } from './multicyl.js';

const POOL = 4;
export const PARAM_NAMES = ['rpm', 'throttle', 'load', 'gear', 'clutch', 'speed', 'running', 'limiter', 'loadTorque', 'extraInertia'];
const PARAM_RANGE = [[0, 30000], [0, 1], [-1, 1], [0, 9], [0, 1], [0, 300], [0, 1], [0, 1], [-500, 500], [0, 10]];

class PhysicalProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return PARAM_NAMES.map((name, i) => ({ name, defaultValue: name === 'clutch' ? 1 : 0, minValue: PARAM_RANGE[i][0], maxValue: PARAM_RANGE[i][1], automationRate: 'k-rate' }));
  }
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.seed = o.seed >>> 0 || 0xC0FFEE;
    this.cfg = o.cfg || null; this.simMode = o.mode || null; this.physics = {}; this.listener = null; this.quality = 'high';
    this.eng = createEngine(sampleRate, this.seed, o.cfg);
    this.alive = true;
    this.vizOn = o.viz !== false;
    this.pool = { frame: [], cycle: [], strobe: [] };
    for (let i = 0; i < POOL; i++) { this.pool.frame.push(new Float64Array(VIZ.FRAME_LEN)); this.pool.cycle.push(new Float32Array(VIZ.CYCLE_LEN)); }
    this.pool.strobe.push(new Float32Array(this.eng.strobe.length));
    this.sab = null;
    this.useParams = o.useParams !== false;
    this.statN = 0; this.cpuAcc = 0; this.cpuN = 0; this.cpuMax = 0;
    // performance.now() is not exposed in every AudioWorkletGlobalScope: fall back to Date.now() (ms resolution —
    // fine for a mean over ~190 blocks; the max is then only an upper-bound indicator)
    this.now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? () => performance.now() : () => Date.now();
    this.hasPerf = true;
    this.port.onmessage = (ev) => this._msg(ev.data);
    if (o.cfg) { this.eng.configure(o.cfg); if (o.mode) this.eng.setMode(o.mode); }
    if (o.quality && this.eng.setQuality) { this.quality = o.quality; this.eng.setQuality(o.quality); }
    this.port.postMessage({ type: 'ready' });
  }

  // swap the engine class (single ⇄ multi-cylinder) keeping seed, mode, physics, listener, quality and viz state
  _ensure(cfg) {
    if (engineMatches(this.eng, cfg)) return false;
    const old = this.eng, e = createEngine(sampleRate, this.seed, cfg);
    e.vizOn = this.vizOn;
    e.configure(cfg);
    if (this.simMode) e.setMode(this.simMode);
    if (Object.keys(this.physics).length) e.setPhysics(this.physics);
    if (this.listener) e.setListener(this.listener);
    if (e.setQuality) e.setQuality(this.quality);
    Object.assign(e.c, old.c);
    if (e.strobe.length !== this.pool.strobe[0]?.length) this.pool.strobe = [new Float32Array(e.strobe.length)];
    this.eng = e;
    return true;
  }

  _msg(m) {
    if (!m) return;
    let e = this.eng;
    switch (m.type) {
      case 'config':
        this.cfg = m.cfg; if (m.mode) this.simMode = m.mode;
        if (!this._ensure(m.cfg)) { e.configure(m.cfg); if (m.mode) e.setMode(m.mode); }
        break;
      case 'exhaust':
        if (this.cfg) { this.cfg = Object.assign({}, this.cfg, { exhaust: m.ex }); if (this._ensure(this.cfg)) break; }
        e.setExhaust(m.ex, !!m.instant); break;
      case 'intake':
        if (this.cfg) { this.cfg = Object.assign({}, this.cfg, { intake: m.inCfg }); if (this._ensure(this.cfg)) break; }
        e.setIntake(m.inCfg); break;
      case 'quality': this.quality = m.q || 'high'; if (e.setQuality) e.setQuality(this.quality); break;
      case 'listener': this.listener = m.name; e.setListener(m.name); break;
      case 'mode': this.simMode = m.mode; e.setMode(m.mode); break;
      case 'params': this.useParams = !!m.on; break;
      case 'controls': {
        this.useParams = false;
        const v = m.v;
        e.setControls(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7]);
        e.c.loadTorque = v[8] || 0; e.c.extraInertia = v[9] || 0;
        break;
      }
      case 'physics': Object.assign(this.physics, m.p || {}); e.setPhysics(m.p || {}); break;
      case 'event': e.event(m.e); break;
      case 'start': case 'stop': case 'sfx': case 'strobe': case 'reset': case 'warm': e.event(m); break;
      case 'viz': this.vizOn = !!m.on; e.vizOn = this.vizOn; break;
      case 'ret': { const p = this.pool[m.kind]; if (p && m.buf && p.length < POOL + 1) p.push(m.buf); break; }
      case 'sab': this.sab = m.sab ? new Float64Array(m.sab) : null; break;
      case 'state': for (const k in m.patch) if (typeof e[k] === 'number') e[k] = +m.patch[k]; break;
      case 'dispose': this.alive = false; break;
    }
  }

  process(inputs, outputs, params) {
    if (!this.alive) return false;
    if (this.useParams && params && params.rpm) {
      const e = this.eng;
      e.setControls(params.rpm[0], params.throttle[0], params.load[0], params.gear[0], params.clutch[0], params.speed[0], params.running[0], params.limiter[0]);
      e.c.loadTorque = params.loadTorque[0]; e.c.extraInertia = params.extraInertia[0];
    }
    const out = outputs[0];
    const L = out[0], R = out.length > 1 ? out[1] : out[0];
    const t0 = this.now();
    const e = this.eng;
    const mt0 = e.time; // model clock at the first frame of this block (currentTime is the context time of that frame)
    e.render(L, R, 0, L.length);
    if (R === L) { /* mono output: nothing to do */ }
    if (this.hasPerf) {
      const dt = this.now() - t0;
      this.cpuAcc += dt; this.cpuN++; if (dt > this.cpuMax) this.cpuMax = dt;
    }
    // per-block clock (allocation-free): [θ (rad, 0..4π), cycle index, ω (rad/s), audio frame index, context time OF θ, rpmMean]
    // θ is the crank angle after the block's last sample, i.e. at context time currentTime + blockLength/sampleRate
    // (stamping it with currentTime made getCrank() lead the heard sound by one block: 21° at idle, 80° at 5000 rpm)
    const s = this.sab;
    if (s) { s[0] = (e.th % (4 * Math.PI) + 4 * Math.PI) % (4 * Math.PI); s[1] = Math.floor(e.th / (4 * Math.PI)); s[2] = e.w; s[3] = currentFrame + L.length; s[4] = currentTime + L.length / sampleRate; s[5] = e.wMean * 30 / Math.PI; s[6] = (s[6] || 0) + 1; }
    if (this.vizOn) {
      if (e.frameReady) {
        const b = this.pool.frame.pop();
        // the frame was captured at some sample inside this block (model time frame[1]): map it onto the context clock
        if (b) { b.set(e.frame); b[1] = currentTime + (e.frame[1] - mt0); b[45] = currentFrame + L.length; this.port.postMessage({ type: 'frame', buf: b }, [b.buffer]); }
        e.frameReady = false;
      }
      if (e.cycleReady) {
        const b = this.pool.cycle.pop();
        if (b) { b.set(e.cycle); this.port.postMessage({ type: 'cycle', buf: b }, [b.buffer]); }
        e.cycleReady = false;
      }
      if (e.strobeReady) {
        const b = this.pool.strobe.pop();
        if (b) { b.set(e.strobe); this.port.postMessage({ type: 'strobe', buf: b }, [b.buffer]); }
        e.strobeReady = false;
      }
    } else { e.frameReady = e.cycleReady = false; }
    if (++this.statN >= 188) { // ≈ 2 Hz at 48 kHz
      this.statN = 0;
      const blockMs = L.length / sampleRate * 1000;
      this.port.postMessage({ type: 'stats', stats: e.stats, cpu: { mean: this.cpuAcc / Math.max(1, this.cpuN) / blockMs, max: this.cpuMax / blockMs } });
      this.cpuAcc = 0; this.cpuN = 0; this.cpuMax = 0;
    }
    return true;
  }
}

registerProcessor('thumper-physical', PhysicalProcessor);
`;export{e as default};