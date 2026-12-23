// CHROME_SLOTS=1 node tools/clip-browser-test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { build, preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const dir = resolve('build/iteration-03/clips');
mkdirSync(dir, { recursive: true });
const downloads = mkdtempSync(dir + '/takes-');
const config = { base: '/garage/', logLevel: 'error', build: { outDir: dir + '/site' } };
await build(config);
const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } });
const release = await acquireChromeSlot();
let browser;
try {
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
  console.log(await assertGpu(page));
  await page.evaluateOnNewDocument(() => {
    navigator.mediaDevices.getUserMedia = () => { throw new Error('Unexpected microphone request'); };
  });
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/garage/?bike=tomos_apn6&preload=0';
  await page.goto(url);
  await page.waitForFunction(() => window.__ready);
  await page.tap('#right-tab');
  await sleep(350);
  await page.tap('.start-btn');
  await page.waitForFunction(() => __app.engine.sim.running && __app.sound?.ready);
  const record = '.clip button:first-child', play = '.clip button:nth-child(3)', save = '.clip button:last-child';
  const label = () => page.$eval('.clip p:last-child', p => p.textContent);
  const ready = () => page.waitForFunction(() => document.querySelector('.clip button').textContent === 'Start recording');
  const capturing = () => page.waitForFunction(() => parseFloat(document.querySelector('.clip [role=timer]').textContent) >= 0.4 &&
    document.querySelector('.clip button').textContent === 'Stop recording', { timeout: 5000 });
  const screen = name => page.screenshot({ path: dir + '/' + name + '.png' });
  const checkLayout = async () => {
    await page.$eval('.clip', el => el.scrollIntoView({ block: 'center' }));
    await sleep(250);
    assert.ok(await page.$$eval('.clip button', buttons => buttons.length === 3 && buttons.every(b => {
      const r = b.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
        b.scrollWidth <= b.clientWidth && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b;
    })), 'Recorder buttons must be fully visible and tappable');
  };
  await checkLayout();
  await page.tap(record);
  await capturing();
  await screen('mobile-record');
  await page.tap(record);
  await ready();
  await checkLayout();
  await screen('mobile-preview');
  const first = await label();
  assert.match(first, /^garage-tomos_apn6-[\w-]+\.wav/);
  assert.deepEqual(readdirSync(downloads), []);
  await page.tap(play);
  await page.waitForFunction(selector => document.querySelector(selector).textContent === 'Pause', {}, play);
  await page.waitForFunction(selector => document.querySelector(selector).textContent === 'Play', {}, play);
  await page.$eval(record, b => { b.click(); b.click(); });
  await ready();
  assert.equal(await label(), first, 'Cancelled take keeps the first WAV');

  await page.evaluate(() => { window.savedNode = AudioWorkletNode; window.AudioWorkletNode = undefined; });
  await page.tap(record);
  await ready();
  assert.match(await page.$eval('.clip [role=status]', p => p.textContent), /AudioWorklet/);
  assert.equal(await label(), first);
  await page.evaluate(() => { window.AudioWorkletNode = window.savedNode; });
  await page.keyboard.press('m');
  await page.tap(record);
  await ready();
  assert.match(await page.$eval('.clip [role=status]', p => p.textContent), /Turn up/);
  assert.equal(await label(), first);
  await page.keyboard.press('m');
  console.log('Mobile capture, playback, rapid cancellation, unsupported API and mute passed.');

  await page.evaluate(() => localStorage.setItem('tg.right', '0')); // the engine panel starts closed
  await page.setViewport({ width: 1366, height: 768 });
  await page.goto(url);
  await page.waitForFunction(() => window.__ready);
  await page.click('.start-btn');
  await page.waitForFunction(() => __app.engine.sim.running && __app.sound?.ready);
  await checkLayout();
  await page.click(record);
  await capturing();
  await page.keyboard.down('Space');
  await page.waitForFunction(() => __app.engine.throttle > 0.5);
  await page.keyboard.up('Space');
  await ready();
  assert.match(await label(), /20\.0 s$/);
  await screen('desktop');
  const { rate, running, finalTap } = await page.evaluate(() => ({
    rate: __app.sound.context.sampleRate, running: __app.engine.running,
    finalTap: __app.sound.recordingOutput === __app.sound._clip && __app.sound.output !== __app.sound.recordingOutput,
  }));
  assert.ok(running && finalTap);
  assert.deepEqual(readdirSync(downloads), []);
  await page.click(save);
  let name;
  for (let i = 0; i < 50 && !name; i++) {
    await sleep(100);
    name = readdirSync(downloads).find(f => f.endsWith('.wav'));
  }
  assert.equal(name, 'garage-tomos_apn6-stock.wav');
  const data = readFileSync(downloads + '/' + name);
  assert.equal(data.toString('ascii', 0, 4), 'RIFF');
  assert.equal(data.toString('ascii', 8, 12), 'WAVE');
  assert.equal(data.readUInt32LE(24), rate);
  assert.equal(data.length, 44 + 20 * rate * 4);
  assert.equal(data.readUInt32LE(40), data.length - 44);
  let peak = 0;
  for (let i = 44; i < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)));
  assert.ok(peak > 100 && peak < 32767);
  console.log({ name, rate, frames: (data.length - 44) / 4, peak });

  for (const change of [
    () => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    () => __app.setMode('explode'),
    async () => {
      const port = __app.sound.inner._node.port;
      await __app.sound.setEngine('legacy');
      if (port.onmessage) throw new Error('Disposed physical engine still receives frame messages');
    },
    () => __app.sound.setEngine('physical'),
    () => __app.switchBike('dr650se'),
  ]) {
    await page.click(record);
    await capturing();
    await page.evaluate(change);
    await ready();
    assert.match(await label(), /^garage-tomos_apn6-/);
  }
  assert.equal(await page.$$eval('.clip', els => els.length), 1);
  assert.deepEqual(errors, []);
  console.log('Page hide, mode, engine and bike switches stopped recording cleanly.');
} finally {
  await browser?.close();
  await server.close();
  release();
}
