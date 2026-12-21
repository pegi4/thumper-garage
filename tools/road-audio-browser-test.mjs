// CHROME_SLOTS=1 node tools/road-audio-browser-test.mjs --bike f900xr
// Records the final Web Audio speaker feed. Device/OS underruns after that feed are invisible.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { db, sparksNP, steps } from './artifact-detect.mjs';
import { TAP_WORKLET_SOURCE } from './road-tap-test.mjs';

const { values } = parseArgs({ options: {
  bike: { type: 'string', default: 'vit401g2' },
  exhaust: { type: 'string' },
  listener: { type: 'string', default: 'rider' },
  'sample-rate': { type: 'string' },
  out: { type: 'string' },
  help: { type: 'boolean' },
} });
if (values.help) {
  console.log('CHROME_SLOTS=1 node tools/road-audio-browser-test.mjs [--bike vit401g2|f900xr] [--exhaust ID] [--listener rear|side|rider|front|onboard|exhaust] [--sample-rate 44100|48000] [--out build/subdirectory]');
  process.exit(0);
}

const { bike, listener, exhaust = bike + '-stock' } = values;
const sampleRate = values['sample-rate'] == null ? null : Number(values['sample-rate']);
assert.ok(sampleRate === null || [44100, 48000].includes(sampleRate), 'unsupported sample rate');
assert.ok(['vit401g2', 'f900xr'].includes(bike), 'unknown bike ' + bike);
assert.ok(['rear', 'side', 'rider', 'front', 'onboard', 'exhaust'].includes(listener), 'unknown listener ' + listener);
const twin = bike === 'f900xr';

async function installTap({ exhaust, listener, tapSource }) {
  const { sound: hub, engine } = window.__app;
  const { inner, context: ctx, recordingOutput: output } = hub;
  if (hub.kind !== 'physical' || inner.mode !== 'worklet' || !hub._safe || !hub._clip || output !== hub._clip)
    throw Error('Expected the physical worklet and final speaker bus. ' + hub.fallbackReason);
  if (!hub.setExhaust(exhaust, { instant: true }) || inner.exhaustId !== exhaust || inner.cfg.exhaust.meta?.optionId !== exhaust)
    throw Error('Physical exhaust selection failed for ' + exhaust);
  hub.setListener(listener);
  const url = URL.createObjectURL(new Blob([tapSource], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }

  // The tap keeps its output silent and uses the input's channel count so mono cannot pass as stereo.
  const tap = new AudioWorkletNode(ctx, 'road-audio-tap', { channelCountMode: 'max' });
  const chunks = [], frames = [], marks = [];
  const original = inner._onMsg;
  const duty = inner._node.parameters.get('limiter');
  inner._onMsg = function (msg) {
    if (msg.type === 'frame') {
      const f = msg.buf;
      frames.push({ i: f[45], rpm: f[21], starter: f[26], throttle: f[27], cut: f[36],
        decomp: f[35], afterfires: f[32], spark: f[34], omega: f[4],
        target: f[44], cylinders: f[46], tier: f[47], duty: duty.value });
    }
    return original.call(this, msg);
  };
  tap.port.onmessage = ({ data }) => chunks.push(data);
  // Attach the feed first. Connecting an empty tap to the destination can
  // render one or two source-less quanta before the capture is armed.
  output.connect(tap);
  tap.connect(ctx.destination);
  window.capture = {
    chunks, frames, marks,
    mark(label) { marks.push({ label, i: Math.round(ctx.currentTime * ctx.sampleRate) }); },
    finish() {
      inner._onMsg = original;
      output.disconnect(tap);
      tap.disconnect();
      tap.port.close();
      const last = marks.at(-1).i;
      const used = chunks.filter(([i]) => i < last);
      const encode = channel => btoa(used.map(chunk => String.fromCharCode(...new Uint8Array(chunk[channel].buffer))).join(''));
      return { rate: ctx.sampleRate, starts: used.map(([i]) => i), gaps: chunks.at(-1)[3], tap: chunks.at(-1)[4], marks, frames,
        channels: [encode(1), encode(2)], listener: hub.listener, exhaust: hub.exhaustId,
        gain: inner.gainMode, volume: hub.volume, mode: hub.mode, fallbacks: hub.stats.fallbacks,
        firing: inner.cfg.engine.firing, simFiring: engine.sim._ignitionPhases,
        shift: engine.dyno.shiftLog.find(s => s.from === 1 && s.to === 2),
        limiter: engine.sim.limiterRpm, cuts: engine.sim.cuts };
    },
  };
}

function check(record) {
  const { rate, starts, marks, frames, tap } = record;
  const stereo = record.channels.map(s => new Float32Array(Uint8Array.from(Buffer.from(s, 'base64')).buffer));
  if (values.out) {
    const dir = path.resolve(values.out);
    assert.ok(dir.startsWith(path.resolve('build') + path.sep), 'Store captures under build/');
    mkdirSync(dir, { recursive:true });
    const { channels, ...telemetry } = record;
    writeFileSync(path.join(dir, 'telemetry.json'), JSON.stringify(telemetry));
    for (const [i, samples] of stereo.entries())
      writeFileSync(path.join(dir, i === 0 ? 'left.f32' : 'right.f32'), samples);
  }
  const start = starts[0], end = marks.at(-1).i;
  const describeTap = event => event && (
    `; first invalid ${event.kind} at frame ${event.frame} (${(+event.time.toFixed(6))} s), ` +
    `sides ${JSON.stringify(event.sides)}` +
    (event.expected !== undefined ? `, expected frame ${event.expected} (${(+event.expectedTime.toFixed(6))} s), delta ${event.delta}` : '') +
    (event.lostFrames ? `, lost frames ${event.lostFrames}` : ''));
  console.log({ bike, rate, listener, exhaust, mode: record.mode, gain: record.gain, volume: record.volume,
    fallbacks: record.fallbacks, gaps: record.gaps, firing: record.firing, limiter: record.limiter, cuts: record.cuts });
  if (tap) console.log('[tap]', { leadingEmptyQuanta: tap.leadingEmptyQuanta,
    leadingEmptyFrames: tap.leadingEmptyFrames, stereoStartFrame: tap.stereoStartFrame,
    monoQuanta: tap.monoQuanta, nonContiguousQuanta: tap.nonContiguousQuanta, lostFrames: tap.lostFrames,
    firstInvalid: tap.firstInvalid });
  assert.equal(record.mode, 'worklet');
  if (sampleRate != null) assert.equal(rate, sampleRate, 'unexpected worklet sample rate');
  assert.equal(record.listener, listener);
  assert.equal(record.exhaust, exhaust);
  assert.equal(record.gain, 'comfort');
  assert.equal(record.volume, 0.8);
  assert.equal(record.fallbacks, 0, 'engine fallback');
  assert.ok(tap, 'missing tap diagnostics');
  assert.equal(tap.gaps, record.gaps, 'tap gap count mismatch');
  assert.equal(record.gaps, 0, 'non-stereo input or render discontinuity' + describeTap(tap.firstInvalid));
  assert.equal(tap.monoQuanta, 0, 'mono input quanta' + describeTap(tap.firstByKind.mono));
  assert.equal(tap.missingSideQuanta, 0, 'missing input side' + describeTap(tap.firstByKind['missing-side']));
  assert.equal(tap.channelQuanta, 0, 'non-stereo input channels' + describeTap(tap.firstByKind['channel-count']));
  assert.equal(tap.nonContiguousQuanta, 0, 'non-contiguous input timestamps' + describeTap(tap.firstByKind.timestamp));
  assert.equal(tap.lostFrames, 0, 'lost input frames' + describeTap(tap.firstByKind.timestamp));
  assert.equal(tap.invalidQuanta, 0, 'invalid input quanta' + describeTap(tap.firstInvalid));
  assert.equal(tap.firstInvalid, null, 'first invalid input' + describeTap(tap.firstInvalid));
  assert.ok(tap.started, 'tap never saw stereo input');
  assert.equal(starts[0], tap.stereoStartFrame, 'first speaker block does not start at stereo pre-roll');
  assert.ok(marks[0].i - tap.stereoStartFrame >= 4096,
    `no established stereo pre-roll before start: ${marks[0].i - tap.stereoStartFrame} frames`);
  const badStart = starts.findIndex((i, k) => i !== start + k * 4096);
  assert.equal(badStart, -1,
    `missing speaker blocks in capture at block ${badStart}: frame ${starts[badStart]} (${(starts[badStart] / rate).toFixed(6)} s), ` +
    `expected frame ${start + badStart * 4096} (${((start + badStart * 4096) / rate).toFixed(6)} s)`);
  assert.ok(marks[0].i >= start && end <= start + stereo[0].length,
    `incomplete recording: start ${start}, mark start ${marks[0].i}, end ${end}, available end ${start + stereo[0].length}`);
  assert.deepEqual(record.firing, twin ? [0, 270] : [0]);
  if (twin) {
    assert.deepEqual(record.simFiring?.map(rad => Math.round(rad * 180 / Math.PI)), [0, 270]);
    assert.ok(frames.every(f => f.cylinders === 2), 'expected twin cylinder telemetry from the worklet');
  }

  const issues = [];
  const phaseAt = i => marks.findLast(mark => mark.i <= i)?.label;
  const report = (channel, i, detail) => issues.push({
    channel, phase: phaseAt(i), seconds: +((i - marks[0].i) / rate).toFixed(4), ...detail,
  });
  const active = stereo.map(samples => samples.subarray(marks[0].i - start, end - start));
  for (const [channel, x] of active.entries()) {
    let silent = 0, live = false, clip = 0, invalid = 0, gapCount = 0, firstGap, firstClip, firstInvalid;
    for (let j = 0; j < x.length; j++) {
      if (!Number.isFinite(x[j])) { invalid++; firstInvalid ??= j; }
      if (Math.abs(x[j]) >= 1) { clip++; firstClip ??= j; }
      if (Math.abs(x[j]) > 1e-6) { live = true; silent = 0; }
      else if (live && ++silent === 128) { gapCount++; firstGap ??= j - 127; }
    }
    assert.ok(live, 'silent channel ' + channel);
    if (gapCount) report(channel, marks[0].i + firstGap, { gapCount });
    if (clip) report(channel, marks[0].i + firstClip, { clip });
    if (invalid) report(channel, marks[0].i + firstInvalid, { invalid });

    // Both four-strokes repeat over two revolutions. In the BMW this covers both unequal firing gaps.
    let index = 0;
    const rpmAt = t => {
      while (index + 1 < frames.length && frames[index + 1].i <= marks[0].i + t * rate) index++;
      return frames[index].rpm;
    };
    const d2 = sparksNP(x, rate, rpmAt, { revs: 2 });
    const d3 = steps(x, rate, { t0: 0 });
    console.log(channel ? 'R' : 'L', { clip, invalid, gapCount, D2: d2.length, D3: d3.length });
    for (const s of d2) report(channel, marks[0].i + s.f * Math.round(rate / 2000), { D2: s.re, dbFS: s.dbFS });
    for (const s of d3) report(channel, marks[0].i + s.i, { D3: s.ratio, dbFS: s.dbFS });
  }

  assert.ok(active[0].some((v, i) => Math.abs(v - active[1][i]) > 1e-6), 'identical speaker channels');
  for (let k = 0; k < marks.length - 1; k++) {
    const { label, i } = marks[k], stop = marks[k + 1].i;
    const log = frames.filter(f => f.i >= i && f.i < stop);
    assert.ok(log.length && stop > i, 'missing worklet frames in ' + label);
    const levels = stereo.map(samples => {
      let peak = 0, energy = 0;
      for (let j = i - start; j < stop - start; j++) {
        const v = samples[j];
        peak = Math.max(peak, Math.abs(v));
        energy += v * v;
      }
      if (!(energy > 0) || !Number.isFinite(energy)) report('speaker', i, { energy });
      return { peak: +peak.toFixed(5), rmsDbFS: +db(Math.sqrt(energy / (stop - i))).toFixed(1) };
    });
    console.log(label, { seconds: +((stop - i) / rate).toFixed(3), levels, frames: log.length,
      minRpm: Math.round(Math.min(...log.map(f => f.rpm))), maxRpm: Math.round(Math.max(...log.map(f => f.rpm))),
      ...(twin ? { tiers: [...new Set(log.map(f => f.tier))] } : {}) });

    if (label === 'start') assert.ok(log.some(f => f.starter === 1), 'electric starter missing in worklet');
    if (label === 'shift') {
      assert.equal(record.shift?.kind, 'cut', 'loaded 1→2 shift did not complete');
      assert.ok(record.shift.rpmAfter < record.shift.rpmBefore, 'loaded shift did not drop rpm');
      assert.ok(log.some(f => f.throttle < 0.5), 'shift cut missing in worklet');
    }
    if (label === 'limiter') {
      const hot = log.filter(f => f.rpm > record.limiter * 0.95 && f.target > record.limiter * 0.95 && f.throttle > 0.95);
      const fractional = hot.filter(f => f.duty > 0 && f.duty < 1).length;
      console.log('limiter feedback', { hot: hot.length, cuts: hot.filter(f => f.cut).length, fractional });
      assert.ok(record.cuts > 0 && hot.some(f => f.cut) && hot.some(f => !f.cut), 'missing limiter cut or re-fire feedback');
      if (twin) {
        assert.ok(fractional, 'limiter AudioParam received no fractional cut command');
        assert.ok(hot.every(f => f.tier === 2), 'BMW limiter did not run in verylow tier');
      }
    }
    if (label === 'roll off') assert.ok(log.some(f => f.throttle < 0.02 && f.rpm < record.limiter * 0.8 && !f.cut), 'limiter did not release on roll-off');
  }
  assert.ok(!issues.length, issues.length + ' incidents, first ' + JSON.stringify(issues.slice(0, 12)));
}

let release, server, browser, page, phase = 'setup';
const errors = [];
try {
  release = await acquireChromeSlot();
  server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS] });
  page = await browser.newPage();
  console.log('[gpu]', await assertGpu(page));
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  // Exercise an alternate graph rate in Chrome without modifying the app's
  // normal context selection or resampling the captured stereo samples.
  if (sampleRate != null) await page.evaluateOnNewDocument(rate => {
    window.AudioContext = class extends window.AudioContext {
      constructor(options) { super({ ...options, sampleRate: rate }); }
    };
  }, sampleRate);

  const wait = async (label, fn, ...args) => {
    phase = label;
    const handle = await page.waitForFunction(fn, { timeout: label === 'garage ready' ? 90000 : 20000 }, ...args);
    await handle.dispose();
  };
  const mark = label => page.evaluate(name => window.capture.mark(name), label);
  const hold = (label, seconds) => wait(label, s => {
    const c = window.capture;
    return c.frames.at(-1)?.i >= c.marks.at(-1).i + s * window.__app.sound.context.sampleRate;
  }, seconds);

  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?bike=' + bike + '&preload=0&sound=physical', { timeout: 90000 });
  await wait('garage ready', id => window.__ready && window.__app?.model?.id === id && window.__app.engine.dyno, bike);
  const kb = page.keyboard;
  await kb.down('z');
  await wait('audio unlock', () => window.__app.soundUnlocked && window.__app.engine.lever > 0.9);
  phase = 'speaker tap setup';
  await page.evaluate(installTap, { exhaust, listener, tapSource: TAP_WORKLET_SOURCE });
  await wait('speaker tap', () => window.capture.chunks.length > 0 && window.capture.frames.length > 0);
  await mark('start');
  await kb.press('s');
  await wait('electric start', () => window.__app.engine.sim.running &&
    window.capture.frames.at(-1)?.rpm > window.__app.engine.sim.idleRpm * 0.7);
  await mark('idle');
  await hold('idle hold', 0.65);
  if (twin) await wait('BMW high quality', () => window.capture.frames.at(-1)?.tier === 0);
  await mark('first gear pull');
  await kb.press('ArrowDown');
  await kb.down('Space');
  await wait('first gear', () => window.__app.engine.dyno.gear === 1 && window.__app.engine.throttle > 0.99);
  await kb.up('z');
  await wait('loaded pull', () => {
    const { dyno, sim } = window.__app.engine;
    return dyno.locked && dyno.kmh > 25 && sim.rpm > sim.limiterRpm * 0.8;
  });
  await mark('shift');
  await kb.press('ArrowUp');
  await wait('second gear', () => {
    const { dyno } = window.__app.engine;
    return dyno.gear === 2 && dyno.locked && dyno.shiftLog.some(s => s.from === 1 && s.to === 2) &&
      window.capture.frames.at(-1)?.throttle > 0.95;
  });
  await hold('second gear hold', 0.35);
  await mark(twin ? 'tier change and rev up' : 'rev up');
  if (twin) await page.evaluate(() => window.__app.sound.inner.setQuality('verylow'));
  await kb.down('z');
  await wait('redline', isTwin => {
    const { sim, lever } = window.__app.engine, f = window.capture.frames.at(-1);
    return lever > 0.9 && f?.rpm > sim.limiterRpm * 0.95 && sim.limiterActive && (!isTwin || f.tier === 2);
  }, twin);
  await mark('limiter');
  await hold('limiter hold', 2);
  await mark('roll off');
  await kb.up('Space');
  await wait('limiter release', () => {
    const { sim } = window.__app.engine, f = window.capture.frames.at(-1);
    return f?.throttle < 0.02 && f.rpm < sim.limiterRpm * 0.8 && !f.cut && !sim.limiterActive;
  });
  await hold('roll-off hold', 0.4);
  if (twin) {
    await mark('tier restore');
    await page.evaluate(() => window.__app.sound.inner.setQuality('high'));
    await wait('restored high quality', () => window.capture.frames.at(-1)?.tier === 0);
    await hold('restored tier hold', 0.4);
  }
  await mark('end');
  await wait('drain', () => window.capture.chunks.at(-1)?.[0] >= window.capture.marks.at(-1).i);
  phase = 'speaker analysis';
  check(await page.evaluate(() => window.capture.finish()));
  assert.ok(!errors.length, errors[0]);
  console.log('PASS', bike, exhaust, listener, 'speaker output');
} catch (e) {
  console.error('FAIL', phase, e.message, errors.slice(0, 2));
  if (page && phase !== 'speaker analysis') {
    try {
      console.error(await page.evaluate(() => {
        const { engine, sound } = window.__app || {};
        return { gear: engine?.gear, rpm: engine?.sim?.rpm, lever: engine?.lever, throttle: engine?.throttle,
          kmh: engine?.dyno?.kmh, running: engine?.sim?.running, cuts: engine?.sim?.cuts, kind: sound?.kind,
          fallback: sound?.fallbackReason, frame: window.capture?.frames.at(-1) };
      }));
    } catch { /* The browser may have stopped. */ }
  }
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } finally {
    try { await server?.close(); } finally { release?.(); }
  }
}
