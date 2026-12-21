// Locked browser smoke test for tools/device-check.html.
// node tools/device-smoke.mjs [output-dir] · set PRODUCTION=1 to test a built subdirectory deployment.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { build, createServer, preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { BIKES } from '../src/bikes/registry.js';

const dir = process.argv[2] || 'build/device-smoke';
mkdirSync(dir, { recursive: true });
const prod = process.env.PRODUCTION === '1';
const config = { logLevel:'error', base:prod?'/garage/':'/', build:{ outDir:dir+'/site' },
  preview:{host:'127.0.0.1',port:0},server:{host:'127.0.0.1',port:0,hmr:false} };
if (prod) await build(config);
const release = await acquireChromeSlot();
let browser, server;
try {
  server = prod ? await preview(config) : await createServer(config);
  if (!prod) await server.listen();
  const base = 'http://127.0.0.1:' + server.httpServer.address().port + config.base;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await assertGpu(page);

  await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(base + 'tools/device-check.html?bike=tomos_apn6', { timeout: 90000 });
  await page.waitForSelector('#bike option');
  const initial = await page.evaluate(() => ({
    bike: document.getElementById('bike').value,
    options: [...document.getElementById('bike').options].map(option => option.value),
    width: innerWidth,
    scrollWidth: document.scrollingElement.scrollWidth,
  }));
  assert.equal(initial.bike, 'tomos_apn6');
  assert.deepEqual(initial.options, BIKES.map(b => b.id));
  assert.ok(initial.scrollWidth <= initial.width, 'intro overflows narrow viewport');

  await page.select('#quality', 'low');
  await page.select('#seconds', '30');
  await page.tap('#start');
  await page.waitForSelector('iframe');
  await page.tap('#stop');
  await page.waitForFunction(() => !document.querySelector('iframe'));
  const stopped = await page.evaluate(() => ({
    message: document.getElementById('message').textContent,
    introHidden: document.getElementById('intro').hidden,
    resultHidden: document.getElementById('result').hidden,
    bike: document.getElementById('bike').value,
    quality: document.getElementById('quality').value,
    seconds: document.getElementById('seconds').value,
  }));
  console.log('stopped', stopped);
  assert.equal(stopped.message, 'Stopped.');
  assert.equal(stopped.introHidden, false);
  assert.equal(stopped.resultHidden, true);
  assert.deepEqual([stopped.bike, stopped.quality, stopped.seconds], ['tomos_apn6', 'low', '30']);

  await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.tap('#start');
  await page.waitForFunction(() => !document.getElementById('result').hidden || !document.getElementById('intro').hidden,
    { timeout: 123000 });
  const data = await page.evaluate(() => ({
    message: document.getElementById('message').textContent,
    resultHidden: document.getElementById('result').hidden,
    introHidden: document.getElementById('intro').hidden,
    first: document.getElementById('first-window').textContent,
    final: document.getElementById('final-window').textContent,
    audio: document.getElementById('audio').textContent,
    audioStatus: document.getElementById('audio').dataset.status,
    summary: document.getElementById('summary').value,
    bike: document.getElementById('bike').value,
    quality: document.getElementById('quality').value,
  }));
  console.log({ ...data, summary: data.summary.split('\n') });
  assert.equal(data.resultHidden, false, data.message || 'result did not appear');
  assert.equal(data.message, '');
  assert.match(data.summary, /tomos_apn6/);
  assert.match(data.summary, /Garage load \d+ ms, ride entry \d+ ms/);
  assert.match(data.summary, /audio engine physical \(worklet\), state running/);
  assert.match(data.summary, /First 10 s \d+\.\d FPS · p95 \d+\.\d ms · final 10 s \d+\.\d FPS · p95 \d+\.\d ms/);
  assert.match(data.summary, /Audio continuous: \d+\.\d s monitored, peak 0\.\d+, 0 gaps ≥ 10 ms/);
  assert.equal(data.audioStatus, 'ok');
  assert.equal(data.audio, 'Continuous');
  assert.match(data.first, /^\d+\.\d FPS · p95 \d+\.\d ms$/);
  assert.match(data.final, /^\d+\.\d FPS · p95 \d+\.\d ms$/);

  await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await new Promise(resolve => setTimeout(resolve, 220));
  const narrow = await page.evaluate(() => {
    const cards = ['first-window', 'final-window', 'audio'].map(id => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      return { id, left: r.left, right: r.right, width: r.width };
    });
    return { width: innerWidth, scrollWidth: document.scrollingElement.scrollWidth, cards };
  });
  console.log('narrow', narrow);
  assert.ok(narrow.scrollWidth <= narrow.width, 'result overflows narrow viewport');
  for (const card of narrow.cards) {
    assert.ok(card.width > 0 && card.left >= 0 && card.right <= narrow.width + 0.5, card.id + ' clipped at 320 px');
  }
  await page.screenshot({ path: dir + '/result-320.png', fullPage: true });
  writeFileSync(dir + '/summary.txt', data.summary);

  await page.tap('#again');
  const again = await page.evaluate(() => ({
    introHidden: document.getElementById('intro').hidden,
    resultHidden: document.getElementById('result').hidden,
    iframe: document.querySelectorAll('iframe').length,
    bike: document.getElementById('bike').value,
    quality: document.getElementById('quality').value,
  }));
  assert.deepEqual(again, { introHidden: false, resultHidden: true, iframe: 0, bike: 'tomos_apn6', quality: 'low' });

  // A bike can keep producing audio and frames after it stops. Freeze only the
  // disposable test frame after a real moving start and require a failed run.
  await page.select('#bike','tomos_a35');
  await page.tap('#start');
  await page.waitForFunction(() => {
    const app = document.querySelector('iframe')?.contentWindow?.__app;
    return app?.rideActive && app.model?.id === 'tomos_a35' && app.ride.trip >= 15;
  }, {timeout:90000});
  const startTrip = await page.evaluate(() => {
    const ride = document.querySelector('iframe').contentWindow.__app.ride;
    ride._step = () => {};
    return ride.trip;
  });
  await page.waitForFunction(() => !document.querySelector('iframe'), {timeout:35000});
  const frozen = await page.evaluate(() => ({
    message:document.getElementById('message').textContent,
    resultHidden:document.getElementById('result').hidden,
    canRetry:!document.getElementById('start').disabled && !document.getElementById('intro').hidden,
  }));
  assert.ok(startTrip>=15);
  assert.match(frozen.message,/stopped moving/);
  assert.ok(frozen.resultHidden && frozen.canRetry);
  console.log('Moving then frozen A35 rejected', frozen.message);
  assert.deepEqual(errors, []);
  writeFileSync(dir + '/smoke.json', JSON.stringify({ data, stopped, narrow, again, frozen, errors }, null, 2));
  console.log('device-smoke: PASS');
} finally {
  await browser?.close();
  await server?.close();
  release();
}
