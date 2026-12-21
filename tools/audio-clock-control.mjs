// Synthetic browser negative control for real-time audio clock anomalies.
// Two game Chrome runs showed currentFrame going backward by one 128-frame quantum and
// forward again later, despite different PCM buffers. This runs an independent, engine-free
// audio loopback in headless Chrome to separate a Chrome clock issue from real lost samples.
//
//   node tools/audio-clock-control.mjs [--rate 44100|48000] [--seconds 1..1200] [--out FILE] [--cpu 1..8]
//
// A deterministic AudioWorklet source emits an exact monotonic low-range integer sequence (mod
// 2^20, float32-exact) on two channels. A separate observer worklet consumes it sample-by-sample,
// independent of currentFrame, using a SIGNED modular delta so a frozen sample or a whole replay
// of a 128-frame block counts as repeats (not ~1e6 misses), while a forward jump counts lost
// samples. It tracks per-block currentFrame stalls (backward) vs catch-up jumps (forward, summed)
// separately with the first event records, and outputs silence. An offline self-check proves the
// observer against a whole-block replay (+128), a one-sample replay (+1), a +5 skip, and an
// independent cross-channel mismatch; a clean offline pass is compared with the live context.
import { CLOCK_WORKLET_SOURCE as WORKLET } from './audio-clock-worklet.mjs';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS } from './chrome-lock.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { values } = parseArgs({ options: {
  rate: { type: 'string', default: '44100' },
  seconds: { type: 'string', default: '5' },
  cpu: { type: 'string', default: '1' },
  out: { type: 'string', default: 'build/audio-clock-control.json' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log('node tools/audio-clock-control.mjs [--rate 44100|48000] [--seconds 1..1200] [--out build/report.json] [--cpu 1..8]');
  process.exit(0);
}
const opt = { rate: Number(values.rate), seconds: Number(values.seconds), cpu: Number(values.cpu) };
const OUT = path.resolve(ROOT, values.out);
if (![44100, 48000].includes(opt.rate) || !(opt.seconds >= 1 && opt.seconds <= 1200) ||
    !Number.isInteger(opt.cpu) || opt.cpu < 1 || opt.cpu > 8 ||
    !OUT.startsWith(path.resolve(ROOT, 'build') + path.sep) || path.extname(OUT) !== '.json') {
  throw new Error('Invalid arguments. Run with --help for the supported options.');
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });

// ── Page-side orchestration, injected as a script (no page files) ──
const CLIENT = `
(() => {
  const WORKLET = ${JSON.stringify(WORKLET)};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function addNodes(ctx, seconds, inject) {
    const src = new AudioWorkletNode(ctx, 'acc-source', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { inject: inject || [] } });
    const obs = new AudioWorkletNode(ctx, 'acc-observer', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit', processorOptions: { seconds } });
    return { src, obs };
  }
  async function live(rate, seconds) {
    const ctx = new AudioContext({ sampleRate: rate });
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })));
    const { src, obs } = addNodes(ctx, seconds, []);
    const sink = ctx.createGain(); sink.gain.value = 0; // extra quiet safety
    const st = { flow: null, result: null };
    obs.port.onmessage = (e) => { const m = e.data; if (m && m.t === 'done') st.result = m.stats; };
    src.port.onmessage = (e) => { const m = e.data; if (m && m.t === 'flow') st.flow = m; };
    src.connect(obs); obs.connect(sink); sink.connect(ctx.destination);
    await ctx.resume();
    const info = { sampleRate: ctx.sampleRate, baseLatency: ctx.baseLatency, outputLatency: ctx.outputLatency, state: ctx.state };
    const flowDeadline = Date.now() + 20000;
    while (!st.flow) { if (Date.now() > flowDeadline) { await ctx.close(); return { error: 'timeout waiting for steady source flow', info }; } await sleep(20); }
    const doneDeadline = Date.now() + Math.max(20000, seconds * 1000 + 15000);
    while (!st.result) { if (Date.now() > doneDeadline) break; await sleep(25); }
    const red = { info, ...(st.result || { timedOut: true }) };
    await ctx.close();
    return red;
  }
  async function offline(rate, seconds, inject) {
    try {
      const octx = new OfflineAudioContext({ numberOfChannels: 2, length: Math.round(rate * seconds), sampleRate: rate });
      await octx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })));
      const { src, obs } = addNodes(octx, seconds, inject);
      let res = null;
      obs.port.onmessage = (e) => { const m = e.data; if (m && m.t === 'done') res = m.stats; };
      src.connect(obs); obs.connect(octx.destination);
      await octx.startRendering();
      const deadline = Date.now() + 3000;
      while (!res && Date.now() < deadline) await sleep(10);
      return res || { error: 'no offline result' };
    } catch (e) { return { error: String((e && e.message) || e) }; }
  }
  async function run(rate, seconds) {
    const out = { live: null, clean: null, self: null };
    out.live = await live(rate, seconds);
    out.clean = await offline(rate, Math.min(seconds, 1.0), []);
    out.self = {
      replay: await offline(rate, 0.5, [{ b: 4, mode: 'repeat' }]),
      freeze: await offline(rate, 0.5, [{ b: 6, mode: 'freeze', at: 3 }]),
      skip: await offline(rate, 0.5, [{ b: 9, mode: 'skip', n: 5 }]),
      cross: await offline(rate, 0.5, [{ b: 12, mode: 'cross', at: 40 }]),
    };
    return out;
  }
  window.__acc = { run };
})();
`;

// Loopback gives the worklets a secure origin without loading the game.
const release = await acquireChromeSlot();
const server = createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><meta charset="utf-8"><title>Audio clock control</title>');
});
let browser;
let rep = { tool: 'audio-clock-control', date: new Date().toISOString(), ...opt };
try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
  browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    protocolTimeout: (opt.seconds + 60) * 1000,
    args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  if (opt.cpu > 1) { // CPU throttle drive through CDP
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: opt.cpu });
  }
  await page.goto(base + 'audio-clock-control', { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(CLIENT);
  const run = await page.evaluate((r, s) => window.__acc.run(r, s), opt.rate, opt.seconds);
  rep = { ...rep, ...run };
} finally {
  try { await browser?.close(); } finally { server.close(); release(); }
}

const sampleOf = x => x.repeats + x.misses + x.cross;
const frameOf = x => x.stalls + x.jumps;
const valid = (x, duration) => x && !x.error && !x.timedOut &&
  x.rate === opt.rate && x.seconds === duration &&
  x.blocks === Math.ceil(Math.round(duration * opt.rate) / 128) && x.samples === x.blocks * 128 &&
  [x.repeats, x.misses, x.cross, x.missSamples, x.stalls, x.jumps].every(Number.isInteger);
const L = rep.live, self = rep.self;
let code = 0;
const notes = [];
if (!valid(L, opt.seconds) || !valid(rep.clean, 1)) {
  code = 4;
  notes.push('Missing, truncated or invalid measurement');
} else if (sampleOf(rep.clean) || frameOf(rep.clean)) {
  code = 2;
  notes.push('Clean offline control failed');
}
function detects(x, repeats, misses, missSamples, cross) {
  return valid(x, .5) && frameOf(x) === 0 && x.repeats === repeats &&
    x.misses === misses && x.missSamples === missSamples && x.cross === cross;
}
if (!detects(self.replay, 128, 0, 0, 0) || !detects(self.freeze, 1, 0, 0, 0) ||
    !detects(self.skip, 0, 1, 5, 0) || !detects(self.cross, 0, 0, 0, 1)) {
  code = Math.max(code, 2);
  notes.push('Injected faults were not correctly identified');
}
if (sampleOf(L) > 0) { code = Math.max(code, 1); notes.push(`LIVE SAMPLE CORRUPTION: repeats=${L.repeats} misses=${L.misses} missSamples=${L.missSamples} cross=${L.cross}`); }
if (frameOf(L) > 0) { code = Math.max(code, 1); notes.push(`LIVE FRAME GLITCHES (clock): stalls=${L.stalls} jumps=${L.jumps} jumpSamples=${L.jumpSamples}`); }
if (notes.length === 0) notes.push('clean negative control (no sample loss, no frame glitch)');

const summary = {
  live: { sampleCorruption: sampleOf(L), repeats: L.repeats, misses: L.misses, missSamples: L.missSamples, cross: L.cross, frame: frameOf(L), stalls: L.stalls, jumps: L.jumps, jumpSamples: L.jumpSamples, events: (L.events || []).slice(0, 8) },
  offlineClean: { sampleCorruption: sampleOf(rep.clean), frame: frameOf(rep.clean) },
  selfCheck: { replay128: (self.replay && self.replay.repeats) || 0, freeze1: (self.freeze && self.freeze.repeats) || 0, skip5: (self.skip && self.skip.missSamples) || 0, cross: (self.cross && self.cross.cross) || 0 },
  verdict: code, notes,
};
rep.summary = summary;
fs.writeFileSync(OUT, JSON.stringify(rep, null, 2));
console.log(JSON.stringify(summary));
console.log(code === 0 ? 'PASS' : code === 1 ? 'FINDING' : code === 2 ? 'SELF-CHECK FAIL' : 'MEASUREMENT FAIL', notes.join(' | '));
console.log(`→ ${OUT}`);
process.exitCode = code;
