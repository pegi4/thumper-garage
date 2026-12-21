// Exercise the compact garage and check the time-trial HUD after rotating a small phone.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const dir = process.argv[2] || 'build/mobile-review';
mkdirSync(dir, { recursive: true });
const release = await acquireChromeSlot();
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await assertGpu(page);
  const orient = (width, height) => page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const screen = name => page.screenshot({path: dir + '/' + name + '.png'});
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  await orient(320, 568);
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?bike=dr650se&oem=1');
  await page.waitForFunction(()=>window.__ready);
  assert.ok(await page.$eval('#topbar .bb-name', el =>
    el.textContent.includes('DR650SE') && el.scrollWidth <= el.clientWidth
  ), 'Selected bike name is clipped');
  await screen('garage');
  await page.tap('#modes [data-mode="ride"]');
  await page.waitForFunction(()=>window.__app.rideActive);
  await page.tap('.thg-menu .list .mi:nth-child(2)');
  await page.waitForFunction(()=>window.__app.ride.game.mode === 'trial');
  await sleep(900);
  await screen('countdown');
  await page.waitForFunction(()=>window.__app.ride.game.phase === 'running');
  await sleep(1300);
  for (const [width, height] of [[320,568],[568,320],[667,375],[844,390]]) {
    await orient(width,height);
    await sleep(300);
    await screen('trial-'+width);
    const boxes = await page.evaluate(() => {
      const selectors = ['.ride-actions', '.ride-steer', '.ride-shifts', '.ride-pedals', '.gbar', '.cp', '.gcl'];
      return selectors.map(name => {
        const { left, top, right, bottom } = document.querySelector(name).getBoundingClientRect();
        return { name, left, top, right, bottom };
      });
    });
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.left >= 0 && a.top >= 0 && a.right <= width && a.bottom <= height &&
        a.right > a.left && a.bottom > a.top, width + ' missing or clipped ' + a.name);
      for (const b of boxes.slice(i + 1)) {
        assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          width + ' overlap between ' + a.name + ' and ' + b.name);
      }
    }
    console.log(width, height, 'time trial HUD and controls clear');
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
  release();
}
