// Run tools/garage-audition.mjs and tools/garage-audition-page.mjs first.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

import { defaultAuditionDir as dir, portableInventory } from './portable-models.mjs';

const read = file => readFileSync(resolve(dir, file));
const report = JSON.parse(read('report.json'));
const bikes = Object.keys(portableInventory);
const release = await acquireChromeSlot();
let browser, downloads;
try {
  downloads = await mkdtemp(resolve(dir, 'player-downloads-'));
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {
    if (/^https?:/i.test(req.url())) external.push(req.url().split('?')[0]);
  });
  await assertGpu(page);
  await page.setOfflineMode(true);
  for (const [width, height] of [[1080, 840], [320, 844], [390, 844], [844, 390]]) {
    const mobile = width !== 1080;
    const press = selector => mobile ? page.tap(selector) : page.click(selector);
    await page.setViewport({ width, height, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(resolve(dir, 'listen.html')).href);
    assert.equal(await page.$$eval('#bikes button', buttons => buttons.length), bikes.length);
    for (const [i, id] of bikes.entries()) {
      const target = report.bikes[id];
      await press('#bikes button:nth-child(' + (i + 1) + ')');
      await page.waitForFunction(id => {
        const audio = document.querySelector('#sound');
        const photo = document.querySelector('#photo');
        return document.querySelector('#save').download === id + '-stock.wav' && audio.readyState >= 1 &&
          photo.complete && photo.naturalWidth === 1050;
      }, {}, id);
      const info = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        playBottom: document.querySelector('#play').getBoundingClientRect().bottom + scrollY,
        cropped: [...document.querySelectorAll('#bikes button, #bikes button span')].some(b=>b.scrollWidth>b.clientWidth+1),
        seconds: document.querySelector('#sound').duration,
        photo: document.querySelector('#photo').src,
      }));
      assert.equal(info.width, width);
      assert.equal(info.cropped, false, 'all bike labels fit their buttons');
      assert.ok(info.playBottom <= height, 'play control reachable before scrolling on '+width+'px');
      assert.ok(Math.abs(info.seconds - target.audio.duration) < .005);
      assert.ok(read(id + '-garage.jpg').equals(Buffer.from(info.photo.split(',')[1], 'base64')));
      const download = resolve(downloads, id + '-stock.wav');
      await press('#save');
      for (let tries = 0; tries < 50 && !existsSync(download); tries++) await sleep(100);
      assert.ok(read(id + '.wav').equals(readFileSync(download)), 'Downloaded WAV differs for ' + id);
      await rm(download);
      if (!mobile && i === 0) await page.screenshot({ path: resolve(dir, 'desktop.png'), fullPage: true });
      await press('#play');
      await page.waitForFunction(() => document.querySelector('#sound').currentTime > .08);
      await press('#views button:last-child');
      await page.waitForFunction(() => document.querySelector('#photo').complete);
      assert.equal(await page.$eval('#sound', el => el.paused), false);
      const photo = await page.$eval('#photo', el => el.src);
      assert.ok(read(id + '-exploded.jpg').equals(Buffer.from(photo.split(',')[1], 'base64')));
      await press('#views button:first-child');
      await press('#play');
      assert.ok(await page.$eval('#sound', el => el.paused));
      const shifts = target.shifts.filter(s => s.from > 0 && s.to > s.from);
      for (const [j, shift] of shifts.entries()) {
        const cue = '#cues button:nth-child(' + (j + 4) + ')';
        const label = (id === 'tomos_a35' ? 'Auto ' : '') + shift.from + ' → ' + shift.to;
        assert.equal(await page.$eval(cue, el => el.textContent), label);
        await press(cue);
        await page.waitForFunction(({ from, t }, auto) => {
          const sound = document.querySelector('#sound');
          return !sound.paused && !sound.seeking && sound.currentTime >= t - .5 && sound.currentTime < t &&
            document.querySelector('#gear').textContent === (auto ? 'D' : '') + from;
        }, { timeout: 5000 }, shift, id === 'tomos_a35');
        await page.waitForFunction(({ to, t }, auto) => {
          const sound = document.querySelector('#sound');
          return sound.currentTime >= t - .05 && sound.currentTime < t + .8 &&
            document.querySelector('#gear').textContent === (auto ? 'D' : '') + to;
        }, { timeout: 5000 }, shift, id === 'tomos_a35');
      }
      await press('#play');
      const data = await page.evaluate(() => ({
        rpm: Number(document.querySelector('#rpm').textContent.replaceAll(',', '')),
        speed: Number(document.querySelector('#speed').textContent),
        message: document.querySelector('#error').textContent,
      }));
      assert.ok(data.rpm > 500 && data.speed > 5);
      assert.equal(data.message, '');
      if (mobile && width === 390) {
        await page.screenshot({ path: resolve(dir, id + '-player.png'), fullPage: true });
      }
      await page.focus('#seek');
      await page.keyboard.press('End');
      await page.waitForFunction(() => {
        const el = document.querySelector('#sound');
        return !el.seeking && Math.abs(el.duration - el.currentTime) < .0001;
      }, { timeout: 5000 });
      await page.keyboard.press('Home');
      await page.waitForFunction(() => document.querySelector('#sound').currentTime < .02);
    }
    console.log(width + 'px', bikes.join(', '), 'play, pause, seek, views and shifts OK');
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('Offline listening checks passed. All downloaded WAVs are byte-identical.');
} finally {
  try {
    try { await browser?.close(); }
    finally { if (downloads) await rm(downloads, { recursive: true, force: true }); }
  } finally {
    release();
  }
}
