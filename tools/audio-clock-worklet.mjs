// Test-only, silent worklets. The counter travels through a separate branch
// from the engine so that PCM order can be compared with worklet timestamps.
export const CLOCK_WORKLET_SOURCE = `
const MOD = 1 << 20; // low-range, exact in float32; wraps so the run stays monotonic
const HALF = MOD >> 1;
const signedDelta = (v0, last) => ((v0 - last + MOD + HALF) % MOD) - HALF;

class AccSource extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    const inj = (opts && opts.processorOptions && opts.processorOptions.inject) || [];
    this.inj = new Map(inj.map((x) => [x.b, x]));
    this.n = MOD - 7; // start just below a wrap so the observer exercises one clean wrap early
    this.B = 0;
    this.prev = new Float32Array(128);
    this.lastOut = MOD - 8;
    this.havePrev = false;
  }
  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || !out.length) return true;
    const o0 = out[0];
    const injFor = this.inj.get(this.B);
    if (injFor && injFor.mode === 'repeat' && this.havePrev) { // replay the last quantum verbatim
      for (let i = 0; i < 128; i++) { o0[i] = this.prev[i]; if (out[1]) out[1][i] = (this.prev[i] + HALF) % MOD; }
      this.B++;
      return true;
    }
    if (injFor && injFor.mode === 'skip') this.n = (this.n + (injFor.n || 5)) % MOD; // jump ahead -> lost values
    for (let i = 0; i < 128; i++) {
      let v;
      if (injFor && injFor.mode === 'freeze' && i === injFor.at) v = this.lastOut; // one-sample replay
      else { this.n = (this.n + 1) % MOD; v = this.n; }
      o0[i] = v;
      if (out[1]) {
        let c1 = (v + HALF) % MOD;
        if (injFor && injFor.mode === 'cross' && i === injFor.at) c1 = (c1 + 3) % MOD; // independent channel mismatch
        out[1][i] = c1;
      }
      this.prev[i] = v;
      this.lastOut = v;
    }
    this.havePrev = true;
    this.B++;
    if (this.B === 4) this.port.postMessage({ t: 'flow', rate: sampleRate, b: this.B });
    return true;
  }
}

class AccObserver extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    const po = (opts && opts.processorOptions) || {};
    this.seconds = po.seconds || 3;
    this.target = Math.round(sampleRate * this.seconds);
    this.consumed = 0;
    this.first = true; this.last = 0;
    this.repeats = 0; this.repeatedBlocks = 0; this.repeatBlocks = new Set();
    this.misses = 0; this.missSamples = 0; this.missBlocks = new Set();
    this.cross = 0;
    this.cfValue = -1; this.cfActive = false;
    this.stalls = 0; this.stallSamples = 0; this.jumps = 0; this.jumpSamples = 0;
    this.events = [];
    this.block = 0;
    this.donePost = false;
    this.port.onmessage = event => {
      if (event.data === 'snapshot') this.report();
    };
  }
  process(inputs, outputs) {
    const out = outputs[0];
    if (out) for (const ch of out) if (ch) for (let i = 0; i < ch.length; i++) ch[i] = 0; // silence to device
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const ch0 = inp[0], ch1 = inp[1] || ch0;
    const n = ch0.length;
    // per-block currentFrame check, independent of the sample values
    const cf = currentFrame;
    if (this.block === 0) this.firstFrame = cf;
    if (this.cfActive && this.block > 0) {
      const exp = this.cfValue + 128;
      if (cf !== exp) {
        const d = cf - exp, kind = d <= 0 ? 'stall' : 'jump';
        if (d <= 0) { this.stalls++; this.stallSamples += -d; }
        else { this.jumps++; this.jumpSamples += d; } // summed across events
        if (this.events.length < 8) this.events.push({ b: this.block, cf, exp, d, kind });
        this.cfValue = cf;
      } else this.cfValue = exp;
    } else if (this.block === 0) { this.cfValue = cf; this.cfActive = true; }
    // sample-level monotonicity via signed modular delta
    for (let i = 0; i < n; i++) {
      const v0 = ch0[i], v1 = ch1[i];
      if (!Number.isInteger(v0) || v0 < 0 || v0 >= MOD || ((v0 + HALF) % MOD) !== v1) this.cross++;
      if (this.first) { this.last = v0; this.first = false; continue; }
      const d = signedDelta(v0, this.last);
      if (d === 1) { this.last = v0; }                       // clean monotonic advance (incl. the wrap)
      else if (d <= 0) {                                     // frozen or replayed (backward) sample
        this.repeats++;
        if (!this.repeatBlocks.has(this.block)) { this.repeatBlocks.add(this.block); this.repeatedBlocks++; }
      } else {                                               // forward jump: d-1 samples lost
        this.misses++;
        this.missSamples += Math.max(0, d - 1);
        if (!this.missBlocks.has(this.block)) this.missBlocks.add(this.block);
        this.last = v0;
      }
    }
    this.block++;
    this.consumed += n;
    if (!this.donePost && this.consumed >= this.target) {
      this.donePost = true;
      this.report();
    }
    return true;
  }
  report() {
    this.port.postMessage({ t: 'done', stats: {
      repeats: this.repeats, repeatedBlocks: this.repeatedBlocks,
      misses: this.misses, missSamples: this.missSamples, missBlocks: this.missBlocks.size,
      cross: this.cross, stalls: this.stalls, stallSamples: this.stallSamples,
      jumps: this.jumps, jumpSamples: this.jumpSamples,
      firstFrame: this.firstFrame, endFrame: this.cfValue + 128, events: this.events, samples: this.consumed, blocks: this.block, rate: sampleRate, seconds: this.seconds,
    } });
  }
}
registerProcessor('acc-source', AccSource);
registerProcessor('acc-observer', AccObserver);
`;


// Passed directly to Puppeteer. Call before attaching the engine meter,
// then snapshot after draining it to cover the same browser audio interval.
export async function installClockControl(worklet) {
  const ctx = window.__app.sound.context;
  const url = URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const src = new AudioWorkletNode(ctx, 'acc-source', {
    numberOfInputs: 0, outputChannelCount: [2],
  });
  const obs = new AudioWorkletNode(ctx, 'acc-observer', {
    channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [1],
    processorOptions: { seconds: 1200 },
  });
  const sink = ctx.createGain();
  sink.gain.value = 0;
  src.connect(obs).connect(sink).connect(ctx.destination);
  window.readClockControl = () => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Clock control did not report')), 5000);
    obs.port.onmessage = ({ data }) => {
      clearTimeout(timeout);
      src.disconnect();
      obs.disconnect();
      sink.disconnect();
      src.port.close();
      obs.port.close();
      resolve(data.stats);
    };
    obs.port.postMessage('snapshot');
  });
}
