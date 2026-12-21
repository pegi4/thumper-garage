// Test the production build at the same subpath used by GitHub Pages.
// BASE_PATH=/thumper-garage/ npm run build
// CHROME_SLOTS=1 node tools/bike-picker-test.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { BIKES } from '../src/bikes/registry.js';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const base = '/thumper-garage/';
const out = 'build/picker';
mkdirSync(out, { recursive: true });
const release = await acquireChromeSlot();
let server, browser;
try {
  server = await preview({ configFile: false, base, preview: { host: '127.0.0.1', port: 0 } });
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + base;
  for (const [width, height] of [[1440, 900], [390, 844], [320, 568], [844, 390]]) {
    const page = await browser.newPage();
    const phone = width < 1000;
    await page.setViewport({ width, height, isMobile: phone, hasTouch: phone });
    await assertGpu(page);
    const images = new Set(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
      if (req.url().endsWith('.webp')) images.add(new URL(req.url()).pathname);
    });
    const click = selector => phone ? page.tap(selector) : page.click(selector);
    const ready = id => page.waitForFunction(id => window.__ready && window.__app.model?.id === id &&
      !document.querySelector('#loading.on, #picker.on'), { timeout: 60000 }, id);
    await page.goto(url + '?bike=fz6&preload=0');
    await ready('fz6');
    assert.equal(images.size, 0, 'No picker downloads during startup');
    const open = async () => {
      await click('#bike-btn');
      await page.waitForSelector('#picker.on .bike-preview');
      await page.evaluate(async () => {
        await Promise.all([...document.querySelectorAll('.bike-preview')].map(img => img.decode()));
        await Promise.all(document.querySelector('#picker').getAnimations().map(anim => anim.finished));
      });
    };
    await open();
    const cards = await page.$$eval('#picker .bike-card', els => els.map(el => {
      const img = el.querySelector('img');
      return {
        src: img && new URL(img.currentSrc).pathname,
        decoded: img?.naturalWidth === 512 && img.naturalHeight === 320,
        fits: el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1,
        current: el.matches('.current[aria-current="true"]'),
      };
    }));
    assert.equal(cards.length, BIKES.length);
    for (const [i, bike] of BIKES.entries()) {
      const src = base + 'bikes/' + bike.id + '.webp';
      assert.deepEqual(cards[i], { src, decoded: true, fits: true, current: bike.id === 'fz6' }, width + ' ' + bike.id);
      assert.ok(images.has(src));
    }
    await page.screenshot({ path: out + '/' + width + '.png' });
    const indices = phone ? [BIKES.length - 1] : BIKES.map((_, i) => i);
    for (const i of indices) {
      if (i !== indices[0]) await open();
      const selector = '#picker .bike-card:nth-child(' + (i + 1) + ') .bike-preview';
      await page.$eval(selector, img => img.scrollIntoView({ block: 'center' }));
      await click(selector);
      await ready(BIKES[i].id);
    }
    if (!phone) {
      await page.keyboard.press('b');
      await page.waitForSelector('#picker.on .bike-preview');
      await page.keyboard.press('6');
      await ready('tomos_apn6');
      // A broken image must leave a usable button with the bike's name.
      await open();
      await page.$eval('.bike-card img', el => { el.src = 'data:image/webp,invalid'; });
      await page.waitForSelector('.bike-card:first-child img', { hidden: true });
      await click('.bike-card:first-child .bike-title');
      await ready(BIKES[0].id);
    }
    assert.deepEqual(errors, []);
    console.log(width, 'all previews loaded on demand, selected', indices.length, 'bikes');
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  release();
}
