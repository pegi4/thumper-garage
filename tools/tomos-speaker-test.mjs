// CHROME_SLOTS=1 node tools/tomos-speaker-test.mjs --bike tomos_apn6 [--listener rider] [--sample-rate 48000] [--out build/sub]
// Rolling-road speaker test for the two-stroke Tomos singles: cold start, settled idle,
// centrifugal (A35, auto 1st→2nd, no lever) or manual (APN6, clutch-held 1st, speed-gated
// upshifts through 4th) launch, WOT to a genuinely steady terminal speed (plateau-confirmed,
// up to 90 s), release ramp and settled release. Traces the final post-protection stereo bus
// with the exact tap worklet from tools/road-tap-test.mjs. Trusted inputs mirror
// tools/garage-audition.mjs. D2 / D3 artifact detectors are fixed at revs 1 (two-stroke).
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { db, sparksNP, steps } from './artifact-detect.mjs';
import { TAP_WORKLET_SOURCE } from './road-tap-test.mjs';
import { CLOCK_WORKLET_SOURCE, installClockControl } from './audio-clock-worklet.mjs';

const IDLE_WIN = 0.8, TERM_WIN = 2.5, TERM_GAIN = 0.6;
const { values } = parseArgs({ options: {
  bike: { type: 'string', default: 'tomos_apn6' },
  listener: { type: 'string', default: 'rider' },
  'sample-rate': { type: 'string' },
  out: { type: 'string' },
  replay: { type: 'string' },
  clock: { type: 'boolean' },
  help: { type: 'boolean' },
} });
if (values.help) {
  console.log('CHROME_SLOTS=1 node tools/tomos-speaker-test.mjs [--bike tomos_a35|tomos_apn6] [--listener rider|rear|exhaust|onboard] [--sample-rate 44100|48000] [--clock] [--out build/subdir | --replay build/subdir]');
  process.exit(0);
}
const { bike, listener } = values;
const auto = bike === 'tomos_a35';
const sampleRate = values['sample-rate'] == null ? null : Number(values['sample-rate']);
assert.ok((auto || bike === 'tomos_apn6') && (sampleRate === null || [44100, 48000].includes(sampleRate)) &&
  ['rider', 'rear', 'exhaust', 'onboard'].includes(listener), 'invalid CLI arguments');
const exhaust = bike + '-stock';
assert.ok(!(values.replay && values.out), 'Choose one of --out or --replay');
const directory = path.resolve(values.replay || values.out || 'build/no-capture');
assert.ok(directory.startsWith(path.resolve('build') + path.sep), 'Store captures under build/');

async function installTap({ exhaust, listener, tapSource, auto }) {
  const { sound: hub, engine } = window.__app;
  const { inner, context: ctx, recordingOutput: output } = hub;
  if (hub.kind !== 'physical' || inner.mode !== 'worklet' || !hub._safe || !hub._clip || output !== hub._clip)
    throw Error('Expected the physical worklet and final speaker bus. ' + hub.fallbackReason);
  if (!hub.setExhaust(exhaust, { instant: true }) || inner.exhaustId !== exhaust || inner.cfg.exhaust.meta?.optionId !== exhaust)
    throw Error('Physical exhaust selection failed for ' + exhaust);
  hub.setListener(listener);
  const url = URL.createObjectURL(new Blob([tapSource], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const tap = new AudioWorkletNode(ctx, 'road-audio-tap', { channelCountMode: 'max' });
  const chunks = [], frames = [], marks = [], samples = [];
  const original = inner._onMsg;
  inner._onMsg = function (msg) {
    if (msg.type === 'frame') {
      const f = msg.buf;
      frames.push({ i: f[45], rpm: f[21], starter: f[26], throttle: f[27], cut: f[36] });
    }
    return original.call(this, msg);
  };
  tap.port.onmessage = ({ data }) => chunks.push(data);
  output.connect(tap); // attach the final bus before arming the capture
  tap.connect(ctx.destination);
  let raf;
  function sample() {
    const e = engine, d = e.dyno;
    samples.push({ i: Math.round(ctx.currentTime * ctx.sampleRate), kmh: +((d?.kmh || 0).toFixed(2)),
      rpm: Math.round(e.rpm), gear: d?.gear ?? 0, throttle: +(e.throttle || 0).toFixed(3) });
    raf = requestAnimationFrame(sample);
  }
  raf = requestAnimationFrame(sample);
  window.capture = {
    chunks, frames, marks, samples,
    mark(label) { marks.push({ label, i: Math.round(ctx.currentTime * ctx.sampleRate),
      gear: window.__app.engine.dyno?.gear ?? 0, kmh: Math.round(window.__app.engine.dyno?.kmh ?? 0),
      rpm: Math.round(window.__app.engine.rpm), throttle: window.__app.engine.throttle }); },
    finish() {
      cancelAnimationFrame(raf);
      inner._onMsg = original;
      output.disconnect(tap); tap.disconnect(); tap.port.close();
      const last = marks.at(-1).i;
      const used = chunks.filter(([i]) => i < last);
      const encode = channel => btoa(used.map(c => String.fromCharCode(...new Uint8Array(c[channel].buffer))).join(''));
      return { rate: ctx.sampleRate, starts: used.map(([i]) => i), gaps: chunks.at(-1)[3], tap: chunks.at(-1)[4],
        marks, frames, samples, channels: [encode(1), encode(2)], listener: hub.listener, exhaust: hub.exhaustId,
        gain: inner.gainMode, volume: hub.volume, mode: hub.mode, fallbacks: hub.stats.fallbacks,
        firing: inner.cfg.engine.firing, cycleRevolutions: 1, idle: engine._idle, redline: engine._redline, auto,
        shifts: engine.dyno.shiftLog.map(s => ({ from: s.from, to: s.to, kind: s.kind, rpmBefore: s.rpmBefore, rpmAfter: s.rpmAfter })) };
    },
  };
}

function check(record) {
  const { rate, starts, marks, frames, tap, idle, samples } = record;
  assert.equal(record.auto, auto, 'wrong transmission for this bike');
  const stereo = record.channels.map(s => new Float32Array(Uint8Array.from(Buffer.from(s, 'base64')).buffer));
  if (values.out) {
    const dir = directory;
    mkdirSync(dir, { recursive: true });
    const { channels, ...telemetry } = record;
    writeFileSync(path.join(dir, 'telemetry.json'), JSON.stringify(telemetry));
    for (const [i, samples] of stereo.entries())
      writeFileSync(path.join(dir, i === 0 ? 'left.f32' : 'right.f32'), samples);
  }
  const start = starts[0], end = marks.at(-1).i;
  const describeTap = event => event && (`; first invalid ${event.kind} at frame ${event.frame} (${(+event.time.toFixed(6))} s), sides ${JSON.stringify(event.sides)}` + (event.lostFrames ? `, lost frames ${event.lostFrames}` : ''));
  console.log({ bike, rate, listener, exhaust, mode: record.mode, gain: record.gain, volume: record.volume, fallbacks: record.fallbacks, gaps: record.gaps, firing: record.firing, auto });
  if (tap) console.log('[tap]', { leadingEmptyQuanta: tap.leadingEmptyQuanta, stereoStartFrame: tap.stereoStartFrame, nonContiguousQuanta: tap.nonContiguousQuanta, lostFrames: tap.lostFrames, firstInvalid: tap.firstInvalid });

  if (sampleRate != null) assert.equal(rate, sampleRate, 'unexpected worklet sample rate');
  assert.deepEqual({ mode: record.mode, listener: record.listener, exhaust: record.exhaust, gain: record.gain, volume: record.volume },
    { mode: 'worklet', listener, exhaust, gain: 'comfort', volume: 0.8 }, 'mix/preset mismatch');
  assert.equal(record.fallbacks, 0, 'engine fallback');
  assert.ok(tap?.started && starts.length && stereo.length === 2 && stereo.every(x => x.length === starts.length * 4096),
    'missing or malformed stereo capture');
  assert.ok(tap.stereoStartFrame === start && marks[0].i - start >= 4096 && marks[0].i >= start && end <= start + stereo[0].length,
    'record not complete within the speaker capture (pre-roll or end out of range)');
  assert.deepEqual(record.firing, [0], 'unexpected firing order for the single-cylinder two-stroke');

  const issues = [];
  const report = (channel, i, detail) => { const ph = marks.findLast(m => m.i <= i)?.label; issues.push({ channel, phase: ph, seconds: +((i - marks[0].i) / rate).toFixed(4), ...detail }); };
  const active = stereo.map(s => s.subarray(marks[0].i - start, end - start));
  const winFaults = [];
  if (active[0].every((v, i) => Math.abs(v - active[1][i]) <= 1e-6)) winFaults.push('identical speaker channels');
  for (let k = 0; k < marks.length - 1; k++) {
    const { label, i } = marks[k], stop = marks[k + 1].i;
    const log = frames.filter(f => f.i >= i && f.i < stop);
    if (!(log.length && stop > i)) { winFaults.push(label + ': no worklet frames'); continue; }
    const levels = stereo.map((ch, index) => {
      let peak = 0, sum = 0;
      for (let j = i - start; j < stop - start; j++) {
        peak = Math.max(peak, Math.abs(ch[j]));
        sum += ch[j] * ch[j];
      }
      if (!Number.isFinite(sum) || peak >= 1 || peak <= 1e-6) winFaults.push(`${label} channel ${index} peak ${peak}`);
      return +db(Math.sqrt(sum / (stop - i))).toFixed(1);
    });
    console.log(label, { seconds: +((stop - i) / rate).toFixed(3), rmsDbFS: levels, rpm: [Math.min(...log.map(f => f.rpm)), Math.max(...log.map(f => f.rpm))].map(r => Math.round(r)), gear: marks[k].gear, kmh: marks[k].kmh });
    if (label === 'idle') {
      if (!(log.every(f => f.rpm >= idle * 0.6 && f.rpm <= idle * 1.6) && log.every(f => f.throttle < 0.05)))
        winFaults.push('idle: unstable rpm or throttle open');
    }
    if (label === 'settled release') {
      if (!log.every(f => f.throttle < 0.02)) winFaults.push('settled release: throttle not closed');
    }
  }
  for (const [channel, x] of active.entries()) {
    let index = 0;
    const rpmAt = t => {
      while (index + 1 < frames.length && frames[index + 1].i <= marks[0].i + t * rate) index++;
      return frames[index].rpm;
    };
    const d2 = sparksNP(x, rate, rpmAt, { revs: 1 }); // a two-stroke fires once per revolution
    const d3 = steps(x, rate, { t0: 0 });
    console.log(channel ? 'D2/D3 R' : 'D2/D3 L', { D2: d2.length, D3: d3.length });
    for (const s of d2) report(channel, marks[0].i + s.f * Math.round(rate / 2000), { D2: s.re, dbFS: s.dbFS });
    for (const s of d3) report(channel, marks[0].i + s.i, { D3: s.ratio, dbFS: s.dbFS });
  }
  // Keep the sample analysis even when the worklet clock has jumped. Report
  // such captures as failures separately. A timestamp discontinuity alone
  // does not establish that any samples were repeated or dropped.
  const continuity = { gaps: record.gaps, mono: tap.monoQuanta, missing: tap.missingSideQuanta,
    channelCount: tap.channelQuanta, timestamps: tap.nonContiguousQuanta, forwardFrames: tap.lostFrames,
    firstInvalid: tap.firstInvalid, contiguous: starts.every((f, i) => f === start + i * 4096) };
  if (values.out) writeFileSync(path.join(directory, 'analysis.json'), JSON.stringify({
    bike, listener, rate, marks, issues, winFaults, continuity, clock: record.clock,
  }, null, 2));
  if (issues.length) console.log('D2/D3 incidents', JSON.stringify(issues.slice(0, 12)));
  const by = name => marks.find(m => m.label === name);
  const launch = by('launch'), firstShift = marks.find(m => m.label.startsWith('shift')), topSpeed = by('top speed'), release = by('release');
  assert.ok(launch && firstShift && topSpeed && release &&
    samples.some(x => x.i >= launch.i && x.i <= firstShift.i && x.gear === 1 && x.kmh >= (auto ? 12 : 15)),
    'missing phase marks or no first-gear launch speed in telemetry');

  if (auto) {
    const gearSeq = [...new Set(marks.filter(m => m.label.startsWith('shift') || m.label === 'top speed').map(m => m.gear))];
    assert.deepEqual(gearSeq, [2], 'automatic did not settle in 2nd at top speed');
  } else {
    const up = record.shifts.filter(s => s.from >= 1);
    assert.ok(record.shifts.filter(s => s.from === 0).length === 1 &&
      up.map(s => s.from + '>' + s.to).join(',') === '1>2,2>3,3>4' &&
      up.every(s => s.rpmBefore && s.rpmAfter < s.rpmBefore),
      'launch neutral→1 plus upshifts not ordered through 4th');
  }

  const holdSamples = samples.filter(x => x.i >= topSpeed.i && x.i <= release.i);
  const spds = holdSamples.map(x => x.kmh);
  const allSpd = samples.map(x => x.kmh);
  assert.ok(holdSamples.length >= 30 && holdSamples.at(-1).i - holdSamples[0].i >= 2 * rate &&
    holdSamples.every(s => s.throttle > .9 && s.gear === (auto ? 2 : 4)) &&
    Math.max(...spds) - Math.min(...spds) <= TERM_GAIN + .25 &&
    topSpeed.kmh >= Math.max(...allSpd) * .95 && topSpeed.kmh >= (auto ? 40 : 45) && topSpeed.kmh > firstShift.kmh,
    'terminal speed not a genuine steady plateau held ≥2 s under load');
  console.log('PASS drive', bike, 'terminal', topSpeed.kmh, 'km/h');
  if (record.clock || values.clock) {
    const c = record.clock;
    assert.ok(c && c.rate === rate && c.firstFrame <= marks[0].i && c.endFrame >= end &&
      c.samples === c.blocks * 128 && c.samples > 0, 'clock control did not cover the engine run');
    console.log('clock control', JSON.stringify(c));
    assert.equal(c.repeats + c.misses + c.cross, 0, 'sample error in independent control');
    assert.equal(c.stalls + c.jumps, 0, 'worklet clock discontinuity in independent control');
  }
  assert.deepEqual(continuity, { gaps: 0, mono: 0, missing: 0, channelCount: 0, timestamps: 0,
    forwardFrames: 0, firstInvalid: null, contiguous: true }, 'tap continuity' + describeTap(tap.firstInvalid));
  assert.deepEqual(winFaults, [], winFaults.slice(0, 4).join('; '));

  assert.deepEqual(issues, [], issues.length + ' D2/D3 incidents, first ' + JSON.stringify(issues.slice(0, 12)));
}

if (values.replay) {
  const data = JSON.parse(readFileSync(path.join(directory, 'telemetry.json'), 'utf8'));
  data.channels = ['left', 'right'].map(k => readFileSync(path.join(directory, k + '.f32')).toString('base64'));
  check(data);
  console.log('PASS', bike, listener, 'replayed speaker capture');
  process.exit(0);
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
  if (sampleRate != null) await page.evaluateOnNewDocument(rate => {
    window.AudioContext = class extends window.AudioContext {
      constructor(options) { super({ ...options, sampleRate: rate }); }
    };
  }, sampleRate);

  const wait = async (label, fn, timeout = 20000, ...args) => { phase = label; return (await page.waitForFunction(fn, { timeout }, ...args)).dispose(); };
  const mark = label => page.evaluate(name => window.capture.mark(name), label);
  const hold = (label, s) => wait(label, (sec) => { const c = window.capture; return c.frames.at(-1)?.i >= c.marks.at(-1).i + sec * window.__app.sound.context.sampleRate; }, 20000, s);

  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?bike=' + bike + '&preload=0&sound=physical', { timeout: 90000 });
  await wait('garage ready', id => window.__ready && window.__app?.model?.id === id && window.__app.engine.dyno, 90000, bike);
  const kb = page.keyboard;
  await kb.down('z'); // also unlocks the AudioContext; an automatic ignores the clutch lever
  await wait('audio unlock', () => window.__app.soundUnlocked);
  if (!auto) await kb.up('z');
  phase = 'speaker tap setup';
  if (values.clock) await page.evaluate(installClockControl, CLOCK_WORKLET_SOURCE);
  await page.evaluate(installTap, { exhaust, listener, tapSource: TAP_WORKLET_SOURCE, auto });
  await wait('speaker tap', () => window.capture.chunks.length > 0 && window.capture.frames.length > 0);
  await mark('start');
  await kb.press('s');
  await wait('cold start', () => { const s = window.__app.engine.sim; return s.running && s.rpm > window.__app.engine._idle * 0.7; });
  await wait('settled idle', (win, idle) => {
    const c = window.capture, sm = c?.samples || []; const last = sm[sm.length - 1];
    if (!last || last.i === undefined) return false;
    const t0 = last.i - win * window.__app.sound.context.sampleRate; let n = 0;
    for (let k = sm.length - 1; k >= 0 && sm[k].i >= t0; k--, n++) { const sp = sm[k]; if (sp.throttle > 0.05 || !(sp.rpm >= idle * 0.6 && sp.rpm <= idle * 1.6)) return false; }
    return n >= 30;
  }, 30000, IDLE_WIN, await page.evaluate(() => window.__app.engine._idle));
  await mark('idle');
  await hold('idle steady', 0.6);
  await mark('launch'); // before any launch input — the launch span stays distinct from idle
  if (auto) {
    await kb.press('ArrowUp'); await kb.down('Space'); // select 1st, centrifugal clutches drive
    await wait('launched a35', () => { const d = window.__app.engine.dyno; return d.gear === 1 && d.kmh >= 12 && window.capture.frames.at(-1)?.throttle > 0.9; }, 30000);
  } else {
    await kb.down('z');
    await wait('clutch in', () => window.__app.engine.lever > 0.5); // hold clutch briefly for 1st
    await kb.press('ArrowDown'); await kb.down('Space'); await kb.up('z');
    await wait('launched apn', () => { const d = window.__app.engine.dyno; return d.gear === 1 && d.locked && d.kmh >= 15 && window.capture.frames.at(-1)?.throttle > 0.9; }, 30000);
  }
  if (auto) {
    await wait('auto upshift', () => window.__app.engine.dyno.gear === 2, 90000);
    await mark('shift 1');
  } else {
    for (const [gate, to] of [[15, 2], [25, 3], [35, 4]]) {
      await wait('rev gate ' + to, (gate, to) => { const e = window.__app.engine; return e.dyno.gear === to - 1 && e.dyno.kmh >= gate; }, 60000, gate, to);
      await kb.press('ArrowUp');
      await wait('gear ' + to, (gate, to) => { const e = window.__app.engine; return e.dyno.gear === to && e.dyno.kmh >= gate && e.dyno.shiftLog.some(s => s.from === to - 1 && s.to === to && s.kind && s.rpmAfter != null); }, 30000, gate, to);
      await mark('shift ' + (to - 1));
      await hold('gear settle', 0.15);
    }
  }
  // WOT to a genuinely steady terminal under load; up to 90 s for a two-stroke to approach terminal.
  await wait('terminal approach', (win, spread) => {
    const c = window.capture, sm = c?.samples || []; const last = sm[sm.length - 1];
    if (!last || last.i === undefined) return false;
    const t0 = last.i - win * window.__app.sound.context.sampleRate;
    let min = Infinity, max = -Infinity, n = 0, open = 0;
    for (let k = sm.length - 1; k >= 0 && sm[k].i >= t0; k--, n++) { const x = sm[k].kmh; if (x < min) min = x; if (x > max) max = x; if (sm[k].throttle < 0.9) open++; }
    return n >= 30 && (max - min) <= spread && open === 0;
  }, 90000, TERM_WIN, TERM_GAIN);
  await mark('top speed');
  await hold('top speed hold', 2.2);
  await mark('release'); // release ramp begins (throttle still high); settled release is separate
  await kb.up('Space');
  await wait('release ramp', () => window.capture.frames.at(-1)?.throttle < 0.02, 20000);
  await mark('settled release');
  await hold('settled release hold', 0.6);
  await mark('end');
  await wait('drain', () => window.capture.chunks.at(-1)?.[0] >= window.capture.marks.at(-1).i, 20000);
  phase = 'speaker analysis';
  const record = await page.evaluate(() => window.capture.finish());
  if (values.clock) {
    record.clock = await page.evaluate(() => window.readClockControl());
    record.clock.seconds = record.clock.samples / record.clock.rate;
  }
  check(record);
  assert.ok(!errors.length, errors[0]);
  console.log('PASS', bike, exhaust, listener, 'speaker output');
} catch (e) {
  console.error('FAIL', phase, e.message, errors.slice(0, 2));
  if (page && phase !== 'speaker analysis') {
    try { console.error(await page.evaluate(() => { const e = window.__app?.engine; return { gear: e?.gear, rpm: e?.rpm, throttle: e?.throttle, kmh: e?.dyno?.kmh, running: e?.sim?.running, frame: window.capture?.frames.at(-1), sample: window.capture?.samples.at(-1) }; })); } catch (e2) { /* browser stopped */ }
  }
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } finally { try { await server?.close(); } finally { release?.(); } }
}
