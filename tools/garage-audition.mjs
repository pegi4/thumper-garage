// CHROME_SLOTS=1 node tools/garage-audition.mjs [--stills-only] [bike ...]
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

import { defaultAuditionDir as dir, portableInventory, auditionShiftRatio } from './portable-models.mjs';

const bikes = Object.keys(portableInventory);
const stockExhaust = bike => bike === 'sx125' ? 'sx125-stock-e5' : `${bike}-stock`;
const args = process.argv.slice(2);
const stillsOnly = args.includes('--stills-only');
const requested = args.filter(arg => arg !== '--stills-only');
for (const id of requested) assert.ok(bikes.includes(id), `Unknown audition bike ${id}. Choose ${bikes.join(', ')}.`);
const selected = requested.length ? [...new Set(requested)] : bikes;
const record = '.clip button:first-child';
const save = '.clip button:last-child';
const viewport = { width: 1050, height: 660 };
await mkdir(dir, { recursive: true });

function audioStats(wav) {
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  const rate = wav.readUInt32LE(24);
  const frames = (wav.length - 44) / 4;
  let peak = 0, squares = 0, different = 0, quietQuanta = 0, quantumPeak = 0;
  let silentFrames = 0, maxSilentFrames = 0;
  let minimumWindowSquares = Infinity, windowSquares = 0;
  const windowSize = Math.round(rate / 10);
  for (let frame = 0; frame < frames; frame++) {
    const l = wav.readInt16LE(44 + frame * 4);
    const r = wav.readInt16LE(46 + frame * 4);
    const magnitude = Math.max(Math.abs(l), Math.abs(r));
    peak = Math.max(peak, magnitude);
    quantumPeak = Math.max(quantumPeak, magnitude);
    silentFrames = magnitude === 0 ? silentFrames + 1 : 0;
    maxSilentFrames = Math.max(maxSilentFrames, silentFrames);
    different += Number(l !== r);
    squares += l * l + r * r;
    windowSquares += l * l + r * r;
    if (frame % 128 === 127) {
      quietQuanta += Number(quantumPeak === 0);
      quantumPeak = 0;
    }
    if (frame % windowSize === windowSize - 1) {
      minimumWindowSquares = Math.min(minimumWindowSquares, windowSquares);
      windowSquares = 0;
    }
  }
  const rmsDbfs = 10 * Math.log10(squares / (2 * frames * 32768 ** 2));
  const min100msDbfs = 10 * Math.log10(minimumWindowSquares / (2 * windowSize * 32768 ** 2));
  assert.ok(frames / rate >= 12 && frames / rate < 20);
  assert.ok(peak > 100 && peak < 32767, `Bad PCM peak ${peak}`);
  assert.ok(different > frames * 0.1, 'Expected a stereo mix');
  assert.equal(quietQuanta, 0, 'Silent 128-frame quanta');
  assert.ok(maxSilentFrames < 128, `Unexpected gap of ${maxSilentFrames} silent frames`);
  assert.ok(min100msDbfs > -65, `Inaudible 100 ms window at ${min100msDbfs} dBFS`);
  return { rate, frames, duration: frames / rate, channels: 2, peak, rmsDbfs, min100msDbfs,
    different, quietQuanta, maxSilentFrames };
}

async function observeRecorder(page) {
  await page.evaluate(() => {
    const sound = __app.sound;
    const context = sound.context;
    const check = window.audition = {
      frames: 0, blocks: 0, ended: false, nonfinite: 0, floatPeak: 0,
      start: null, stop: null, samples: [], events: [],
    };
    // Observe the existing recorder's raw PCM messages without making a second audio tap.
    const Native = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Native {
      constructor(ctx, name, options) {
        super(ctx, name, options);
        if (name !== 'garage-clip') return;
        check.connected = context.currentTime;
        this.port.addEventListener('message', ({ data }) => {
          const { left, right, frames, done } = data;
          if (!check.blocks) check.start = context.currentTime - frames / context.sampleRate;
          check.frames += frames;
          check.blocks++;
          for (let i = 0; i < frames; i++) {
            if (!Number.isFinite(left[i]) || !Number.isFinite(right[i])) check.nonfinite++;
            else check.floatPeak = Math.max(check.floatPeak, Math.abs(left[i]), Math.abs(right[i]));
          }
          if (done) check.ended = true;
        });
      }
    };
    let last = -Infinity, lastGear;
    const sample = () => {
      if (check.ended) return;
      if (check.start !== null) {
        const { engine } = __app;
        const t = context.currentTime - check.start;
        const gear = engine.dyno.gear;
        if (t - last >= 0.05 || gear !== lastGear) {
          check.samples.push({
            t, gear, kmh: engine.dyno.kmh, rpm: Math.round(engine.rpm),
            throttle: engine.throttle, running: engine.running,
            layered: sound.stats.layered, fallbacks: sound.stats.fallbacks,
            contextState: context.state,
          });
          last = t;
          lastGear = gear;
        }
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

async function drive(page, bike) {
  const wait = (fn, ...args) => page.waitForFunction(fn, { timeout: 20000 }, ...args);
  const until = t => wait(t => audition.start !== null && __app.sound.context.currentTime - audition.start >= t, t);
  const mark = name => page.evaluate(name => audition.events.push({
    name, t: __app.sound.context.currentTime - audition.start,
    gear: __app.engine.dyno.gear, kmh: __app.engine.dyno.kmh, rpm: Math.round(__app.engine.rpm),
  }), name);
  const auto = bike === 'tomos_a35';
  const sport = Object.hasOwn(auditionShiftRatio, bike);
  const shiftRatio = auditionShiftRatio[bike] ?? 0.76;
  await until(1.7);
  await mark('neutral blip');
  await page.keyboard.press('q');
  await until(sport ? 3.5 : 4.0);
  if (auto) {
    await page.click('.dyno .gear-seg[data-g="1"]');
    await page.keyboard.down('Space');
  } else {
    await page.keyboard.down('z');
    await sleep(175);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.down('Space');
    await sleep(bike === 'sm610' ? 100 : 185);
    await page.keyboard.up('z');
  }
  await mark('launch');
  if (auto) {
    await wait(() => __app.engine.dyno.gear === 2 || __app.sound.context.currentTime - audition.start > 11.8);
  } else {
    const shiftDeadline = sport ? 14.8 : 11.5;
    for (const gear of sport ? [1, 2, 3] : [1, 2]) {
      await wait((bike, gear, shiftDeadline, shiftRatio) => {
        const { engine } = __app;
        const { dyno } = engine;
        const rpmTarget = engine._redline * shiftRatio;
        return __app.sound.context.currentTime - audition.start > shiftDeadline ||
          (dyno.gear === gear && dyno.locked && (bike === 'tomos_apn6'
            ? dyno.kmh >= (gear === 1 ? 15 : 25)
            : engine.rpm >= rpmTarget));
      }, bike, gear, shiftDeadline, shiftRatio);
      if (await page.evaluate(deadline => __app.sound.context.currentTime - audition.start > deadline, shiftDeadline)) break;
      await page.keyboard.up('Space');
      await page.keyboard.down('z');
      await sleep(115);
      await page.keyboard.press('ArrowUp');
      await mark('manual upshift');
      await sleep(85);
      await page.keyboard.up('z');
      await page.keyboard.down('Space');
    }
  }
  await until(sport ? 15.6 : 12.2);
  await page.keyboard.up('Space');
  await mark('roll-off');
  await until(sport ? 18.7 : 15.5);
}

async function captureTake(page, bike, url, workDir) {
  await page.goto(url + '&sound=physical');
  await page.waitForFunction(() => window.__ready === true);
  assert.equal(await page.evaluate(() => __app.model.id), bike);
  await page.click('.start-btn');
  await page.waitForFunction(() => __app.engine.sim.running &&
    __app.sound?.ready && __app.sound.kind === 'physical' && __app.sound.mode === 'worklet' &&
    __app.sound.context.state === 'running');
  await sleep(1400);
  const mix = await page.evaluate(() => {
    const s = __app.sound;
    return {
      kind: s.kind, mode: s.mode, volume: s.volume, exhaust: s.exhaustId,
      finalTap: s.recordingOutput === s._clip && s.recordingOutput !== s.output,
    };
  });
  assert.equal(mix.finalTap, true);
  assert.equal(mix.exhaust, stockExhaust(bike));
  await observeRecorder(page);
  await page.click(record);
  await drive(page, bike);
  await page.evaluate(() => { audition.stop = __app.sound.context.currentTime; });
  await page.click(record);
  await page.waitForFunction(selector => !document.querySelector(selector).disabled &&
    document.querySelector(selector).textContent === 'Start recording', {}, record);
  assert.equal(await page.$eval('.clip [role=status]', el => el.textContent), '');
  const raw = await page.evaluate(() => audition);
  assert.equal(raw.nonfinite, 0);
  assert.ok(raw.floatPeak < 1);
  assert.ok(raw.ended);
  assert.ok(raw.samples.every(s => [s.t, s.gear, s.kmh, s.rpm, s.throttle].every(Number.isFinite) &&
    s.layered === 0 && s.fallbacks === 0 && s.contextState === 'running' && s.running));
  const shifts = [];
  for (let i = 1; i < raw.samples.length; i++) {
    const [before, after] = raw.samples.slice(i - 1, i + 1);
    if (before.gear !== after.gear) shifts.push({ from: before.gear, to: after.gear, ...after, rpmBefore: before.rpm });
  }
  assert.ok(shifts.some(s => s.from === 0 && s.to === 1), 'Launch did not engage first');
  assert.ok(shifts.some(s => s.from === 1 && s.to === 2), 'No 1→2 shift captured');
  assert.ok(Math.max(...raw.samples.map(s => s.kmh)) > 19, 'Launch did not gain speed');
  const idleRpm = raw.samples[0].rpm;
  assert.ok(raw.samples.some(s => s.gear === 0 && s.rpm > idleRpm * 1.3), 'Missing neutral rev');
  assert.ok(raw.samples.at(-1).throttle < 0.01, 'Missing closed-throttle finish');
  if (Object.hasOwn(auditionShiftRatio, bike)) {
    const rollOff = raw.events.find(event => event.name === 'roll-off');
    for (const gear of [1, 2, 3]) {
      const shift = shifts.find(s => s.from === gear && s.to === gear + 1);
      assert.ok(shift, `Missing ${gear}→${gear + 1} shift`);
      assert.ok(raw.samples.some(s => s.gear === gear && s.t < shift.t && s.t > shift.t - 1 &&
        s.throttle > 0.9 && s.rpm > 8000), `Missing loaded run-up to gear ${gear + 1}`);
      assert.ok(raw.samples.some(s => s.gear === gear + 1 && s.t > shift.t && s.t < shift.t + 0.75 &&
        s.rpm < shift.rpmBefore), `Missing RPM drop into gear ${gear + 1}`);
    }
    assert.ok(rollOff.gear === 4 && raw.samples.at(-1).kmh < rollOff.kmh, 'Missing engine braking in fourth');
    assert.ok(raw.samples.at(-1).t - rollOff.t > 2.5, 'Short closed-throttle finish');
  }
  console.log(bike, JSON.stringify({ shifts, events: raw.events }));

  const original = await page.$eval('.clip p:last-child', el => el.textContent.split(' · ')[0]);
  assert.match(original, new RegExp(`^garage-${bike}-.+\\.wav$`));
  await page.click(save);
  for (let tries = 0; tries < 50 && !(await readdir(workDir)).includes(original); tries++) await sleep(100);
  const download = resolve(workDir, original);
  const audio = audioStats(await readFile(download));
  assert.equal(audio.frames, raw.frames);
  const clockError = audio.duration - (raw.stop - raw.connected);
  assert.ok(Math.abs(clockError) < 0.15, `Recorder frame vs context-clock difference: ${clockError} s`);
  await rename(download, resolve(workDir, bike + '.wav'));
  return { mix, audio, clockError, shifts, ...raw };
}

const release = await acquireChromeSlot();
let server, browser, workDir;
try {
  workDir = await mkdtemp(resolve(dir, 'capture-'));
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  if (!stillsOnly) {
    const cdp = await page.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: workDir });
  }
  await page.setViewport(viewport);
  const gpu = await assertGpu(page);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  await page.evaluateOnNewDocument(() => {
    try { localStorage.setItem('tg.right', '0'); } catch { /* opaque origin */ } // engine panel open
    navigator.mediaDevices.getUserMedia = () => { throw new Error('Unexpected microphone request'); };
  });
  const reportPath = resolve(dir, 'report.json');
  const previous = stillsOnly ? null : await readFile(reportPath, 'utf8').then(JSON.parse, error => {
    if (error.code !== 'ENOENT') throw error;
    return { bikes: {} };
  });
  const report = {
    gpu, viewport, source: 'Native garage recorder, rolling road, stock physical worklet',
    timing: 'Trace time is relative to the first audio block, estimated from its frame count and audio-context delivery time. Allow for block delivery and simulation frame scheduling.',
    bikes: previous?.bikes,
  };
  for (const bike of selected) {
    const url = base + '?bike=' + bike + '&preload=0';
    // The SX components start spreading later. Open the cases far enough
    // to show the gearbox, keeping both spoke sets inside the frame.
    const spread = bike === 'sx125' ? .76 : .36;
    for (const view of [{ name: 'garage', query: '' }, { name: 'exploded', query: '&mode=explode&explode=' + spread }]) {
      await page.goto(url + '&shot=1&ui=0&view=iso' + view.query);
      await page.waitForFunction(() => window.__ready === true &&
        !document.querySelector('#loading').classList.contains('on'));
      assert.equal(await page.evaluate(() => __app.model.id), bike);
      assert.equal(await page.evaluate(() => __app.state.mode), view.name === 'garage' ? 'garage' : 'explode');
      if (view.name === 'exploded') await page.waitForFunction(value =>
        Math.abs(__app.explode.value - value) < .01, { timeout: 5000 }, spread);
      await page.screenshot({ path: resolve(workDir, `${bike}-${view.name}.jpg`), quality: 91 });
    }
    const files = [`${bike}-garage.jpg`, `${bike}-exploded.jpg`];
    if (!stillsOnly) {
      report.bikes[bike] = { ...await captureTake(page, bike, url, workDir), gpu, viewport };
      await writeFile(resolve(workDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
      files.push(`${bike}.wav`, 'report.json');
      console.log(bike, report.bikes[bike].audio, 'clock error', report.bikes[bike].clockError);
    }
    assert.deepEqual(errors, []);
    for (const name of files) {
      await rename(resolve(workDir, name), resolve(dir, name));
    }
    if (stillsOnly) console.log(bike, 'Captured garage and exploded views');
  }
  assert.deepEqual(errors, []);
} finally {
  try {
    try { await browser?.close(); }
    finally { await server?.close(); }
  } finally {
    try { if (workDir) await rm(workDir, { recursive: true, force: true }); }
    finally { release(); }
  }
}
