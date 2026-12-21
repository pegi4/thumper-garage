// node tools/fz6-audio-browser-test.mjs — real garage keyboard controls and speaker bus.
// The tap runs in the same graph as the engine. Device/OS underruns after the graph are invisible.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { steps, sparksNP } from './artifact-detect.mjs';

async function installTap() {
  const hub = window.__app.sound, inner = hub.inner, ctx = hub.context;
  if (hub.kind !== 'physical' || inner.mode !== 'worklet' || !hub._clip || hub.recordingOutput !== hub._clip)
    throw Error('Expected physical speaker output. ' + hub.fallbackReason);
  hub.setListener('rider');
  // Send 32 quanta together to keep message traffic low. Leave the monitor output silent.
  const source = `
    class Tap extends AudioWorkletProcessor {
      constructor() {
        super();
        this.n = 0;
        this.gaps = 0;
        this.allocate();
      }
      allocate() { this.l = new Float32Array(4096); this.r = new Float32Array(4096); }
      process(inputs) {
        const [l, r] = inputs[0];
        if (!l || !r) { this.gaps++; return true; }
        if (this.next !== undefined && currentFrame !== this.next) this.gaps++;
        this.next = currentFrame + l.length;
        this.l.set(l, this.n); this.r.set(r, this.n);
        this.n += l.length;
        if (this.n === this.l.length) {
          this.port.postMessage([this.next - this.n, this.l, this.r, this.gaps], [this.l.buffer, this.r.buffer]);
          this.n = 0;
          this.allocate();
        }
        return true;
      }
    }
    registerProcessor('fz6-tap', Tap);`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const tap = new AudioWorkletNode(ctx, 'fz6-tap', { channelCount: 2, channelCountMode: 'explicit' });
  const chunks = [], frames = [], marks = [];
  const original = inner._onMsg;
  inner._onMsg = function (msg) {
    if (msg.type === 'frame') {
      const f = msg.buf;
      frames.push({ i: f[45], rpm: f[21], throttle: f[27], target: f[44], tier: f[47], cut: f[36],
        duty: inner._node.parameters.get('limiter').value });
    }
    return original.call(this, msg);
  };
  tap.port.onmessage = ({ data }) => chunks.push(data);
  tap.connect(ctx.destination);
  hub.recordingOutput.connect(tap);
  window.capture = {
    chunks, frames, marks,
    mark(label) { marks.push({ label, i: Math.round(ctx.currentTime * ctx.sampleRate) }); },
    finish() {
      inner._onMsg = original;
      hub.recordingOutput.disconnect(tap);
      tap.disconnect();
      tap.port.close();
      const encode = channel => {
        let s = '';
        for (const chunk of chunks) s += String.fromCharCode(...new Uint8Array(chunk[channel].buffer));
        return btoa(s);
      };
      return { rate: ctx.sampleRate, start: chunks[0][0], gaps: chunks.at(-1)[3], marks, frames,
        channels: [encode(1), encode(2)], listener: hub.listener, volume: hub.volume,
        mode: inner.mode, gain: inner.gainMode, fallbacks: hub.stats.fallbacks };
    },
  };
}

function check(record) {
  const { rate, start, marks, frames, gaps, volume, gain, listener, mode, fallbacks } = record;
  const stereo = record.channels.map(s => new Float32Array(Uint8Array.from(Buffer.from(s, 'base64')).buffer));
  console.log({ rate, start, listener, volume, gain, mode, fallbacks, gaps });
  assert.equal(gaps + fallbacks, 0, 'capture gaps or engine fallback');
  assert.equal(mode, 'worklet');
  assert.equal(listener, 'rider');
  assert.equal(gain, 'comfort');
  assert.equal(volume, 0.8);
  assert.ok(frames.some(f => f.tier !== 2), 'tier never changed');
  const end = marks.at(-1).i;
  assert.ok(marks[0].i >= start && end <= start + stereo[0].length, 'incomplete recording');
  const issues = [];
  for (let k = 0; k < marks.length - 1; k++) {
    const { label, i } = marks[k], stop = marks[k + 1].i;
    const log = frames.filter(f => f.i >= i && f.i < stop);
    assert.ok(log.length && stop > i, 'missing worklet frames in ' + label);
    const peaks = [], rms = [];
    for (const x of stereo) {
      let peak = 0, energy = 0;
      for (let j = i - start; j < stop - start; j++) {
        const v = x[j];
        peak = Math.max(peak, Math.abs(v));
        energy += v * v;
      }
      assert.ok(energy > 0 && Number.isFinite(energy), label + ' has invalid or silent output');
      peaks.push(peak.toFixed(5));
      rms.push((10 * Math.log10(energy / (stop - i))).toFixed(1));
    }
    console.log(label, 'at', ((i - start) / rate).toFixed(3), 's, L/R peak', peaks.join('/'),
      'RMS dBFS', rms.join('/'), 'max rpm', Math.round(Math.max(...log.map(f => f.rpm))));
    if (label === 'limiter') {
      const hot = log.filter(f => f.tier === 2 && f.rpm > 13750 && f.target > 13750 && f.throttle > 0.95);
      const fractional = hot.filter(f => f.duty > 0 && f.duty < 1).length;
      console.log('verylow hot frames', hot.length, 'cut flags', hot.filter(f => f.cut).length, 'fractional controls', fractional);
      assert.ok(fractional, 'limiter AudioParam received no fractional cut command');
      assert.ok(hot.length && hot.some(f => f.cut) && hot.some(f => !f.cut), 'missing rider cut or re-fire feedback');
    }
    if (label === 'shift') assert.ok(log.some(f => f.throttle < 0.5), 'shift cut missing in worklet');
  }
  for (const [channel, all] of stereo.entries()) {
    const x = all.subarray(marks[0].i - start, end - start);
    let silent = 0, live = false, clip = 0, invalid = 0, first;
    for (let j = 0; j < x.length; j++) {
      if (!Number.isFinite(x[j])) { invalid++; first ??= j; }
      if (Math.abs(x[j]) >= 1) { clip++; first ??= j; }
      if (Math.abs(x[j]) > 1e-6) { live = true; silent = 0; }
      else if (live && ++silent === 128) issues.push({ channel, gap: marks[0].i + j - 127 });
    }
    assert.ok(live, 'silent channel ' + channel);
    if (clip || invalid) issues.push({ channel, clip, invalid, i: first + marks[0].i });
    // Analyze continuously across shifts and tier transitions. Indices use the context sample clock.
    let index = 0;
    const rpmAt = t => {
      while (index + 1 < frames.length && frames[index + 1].i <= marks[0].i + t * rate) index++;
      return frames[index].rpm;
    };
    const d2 = sparksNP(x, rate, rpmAt), d3 = steps(x, rate, { t0: 0 });
    console.log(channel ? 'R' : 'L', { clip, invalid, D2: d2.length, D3: d3.length });
    for (const s of d2) issues.push({ channel, D2: s.re, i: marks[0].i + s.f * Math.round(rate / 2000) });
    for (const s of d3) issues.push({ channel, D3: s.ratio, i: marks[0].i + s.i });
  }
  assert.ok(!issues.length, issues.length + ' incidents, first ' + JSON.stringify(issues.slice(0, 5)));
}

let release, server, browser, phase = 'setup';
const errors = [];
try {
  release = await acquireChromeSlot();
  server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS] });
  const page = await browser.newPage();
  console.log('[gpu]', await assertGpu(page));
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  const wait = async (label, fn, timeout = 20000) => {
    phase = label;
    const handle = await page.waitForFunction(fn, { timeout });
    await handle.dispose();
  };
  const mark = label => page.evaluate(name => window.capture.mark(name), label);
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?bike=fz6&preload=0&sound=physical', { timeout: 90000 });
  await wait('Fazer ready', () => window.__ready && window.__app?.model?.id === 'fz6' && window.__app.engine.dyno, 90000);
  const kb = page.keyboard;
  await kb.down('z'); // trusted gesture unlocks audio and pulls clutch before starting
  await wait('audio unlock', () => window.__app.soundUnlocked && window.__app.engine.lever > 0.9);
  await page.evaluate(installTap);
  await wait('speaker tap', () => window.capture.chunks.length > 0);
  await mark('start');
  await kb.press('s');
  await wait('electric start', () => window.__app.engine.sim.running && window.capture.frames.at(-1)?.rpm > 1000);
  await mark('launch');
  await kb.press('ArrowDown');
  await kb.down('Space');
  await wait('first gear', () => window.__app.engine.dyno.gear === 1 && window.__app.engine.throttle > 0.99);
  await kb.up('z');
  await wait('loaded pull', () => {
    const d = window.__app.engine.dyno;
    return d.locked && d.kmh > 60 && window.__app.engine.sim.rpm >= 12000;
  });
  await mark('shift');
  await kb.press('ArrowUp');
  await wait('second gear', () => {
    const d = window.__app.engine.dyno;
    return d.gear === 2 && d.locked && d.shiftLog.some(s => s.to === 2) && window.capture.frames.at(-1)?.throttle > 0.95;
  });
  await mark('tier change');
  await page.evaluate(() => window.__app.sound.inner.setQuality('verylow'));
  await kb.down('z');
  await wait('redline', () => {
    const f = window.capture.frames.at(-1);
    return f?.tier === 2 && f.rpm > 13750 && window.__app.engine.sim.limiterActive;
  });
  await mark('limiter');
  await wait('limiter hold', () => {
    const c = window.capture;
    return c.frames.at(-1).i >= c.marks.at(-1).i + 2 * window.__app.sound.context.sampleRate;
  });
  await mark('roll off');
  await kb.up('Space');
  await wait('limiter release', () => {
    const f = window.capture.frames.at(-1);
    return f.throttle < 0.02 && f.rpm < 10000 && !window.__app.engine.sim.limiterActive;
  });
  await mark('end');
  await wait('drain', () => window.capture.chunks.at(-1)[0] >= window.capture.marks.at(-1).i);
  phase = 'speaker analysis';
  check(await page.evaluate(() => window.capture.finish()));
  assert.ok(!errors.length, errors[0]);
  console.log('PASS FZ6 speaker output');
} catch (e) {
  console.error('FAIL', phase, String(e.message).slice(0, 500), errors.slice(0, 2).join(' ').slice(0, 250));
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } finally {
    try { await server?.close(); } finally { release?.(); }
  }
}
