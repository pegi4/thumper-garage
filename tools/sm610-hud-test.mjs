// Exercise the live dashboard and draw deterministic states with the actual bike calibration.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = 'build/iteration-03/sm610-hud';
mkdirSync(out, { recursive:true });
const release = await acquireChromeSlot();
let server, browser;
try {
  server = await createServer({ logLevel:'error', server:{ host:'127.0.0.1', port:0, hmr:false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', args:GPU_ARGS });
  for (const [width, height, touch] of [[320,568,true], [568,320,true], [844,390,true], [1440,900,false]]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewport({ width, height, isMobile:touch, hasTouch:touch, deviceScaleFactor:1 });
    await assertGpu(page);
    await page.goto(server.resolvedUrls.local[0]+'?bike=sm610&game=free');
    await page.waitForFunction(() => window.__ready, { timeout:90000 });
    await page.tap('#modes [data-mode="ride"]');
    await page.waitForFunction(() => window.__app.rideActive && window.__ride?.hud && window.__ride.engine.running);
    const state = await page.evaluate(() => {
      const h = window.__ride.hud;
      const visible = element => getComputedStyle(element).display !== 'none';
      const generic = ['game','min'].map(level => {
        h.setLevel(level);
        return [visible(h.speedC.parentElement), visible(h.gclC.parentElement)];
      });
      h.setLevel('sim');
      h.toggleHelp(false);
      const canvas = document.createElement('canvas');
      canvas.width = h.speedC.width;
      canvas.height = h.speedC.height;
      const g = canvas.getContext('2d'), texts = [], draw = g.fillText.bind(g);
      g.fillText = (...args) => { texts.push(args[0]); draw(...args); };
      const sample = (x,y) => [...g.getImageData(x*h.dpr,y*h.dpr,1,1).data];
      const render = (units,speed,rpm,gear,trip) => {
        h.setUnits(units);
        texts.length = 0;
        h._sm610(canvas, { speed, rpm, gear, trip });
        const neutral = h.sm610Touch ? sample(343,99) : sample(332,138);
        const led = h.sm610Touch ? sample(336,15) : sample(322,54);
        return { labels:[...texts], neutral, led };
      };
      const prior = h.units;
      const metric = render('kmh',100,8500,'N',1000);
      const imperial = render('mph',62,3000,'3',1609.34);
      h.setUnits(prior);
      const rect = h.speedC.parentElement.getBoundingClientRect();
      const clipped = rect.width <= 0 || rect.height <= 0 || rect.left < -.5 ||
        rect.top < -.5 || rect.right > innerWidth+.5 || rect.bottom > innerHeight+.5;
      const overlaps = [...document.querySelectorAll('.ride-actions,.ride-steer,.ride-pedals,.ride-shifts')]
        .filter(el => {
          const b = el.getBoundingClientRect();
          return b.width && b.height && b.left < rect.right && b.right > rect.left &&
            b.top < rect.bottom && b.bottom > rect.top;
        }).map(el => el.className);
      return { bike:h.specs.id, style:h.st.style, compact:h.sm610Touch, generic, metric, imperial,
        clipped, overlaps, w:Math.round(rect.width), h:Math.round(rect.height) };
    });
    assert.equal(state.bike,'sm610');
    assert.equal(state.style,'sm610');
    assert.equal(state.compact,touch);
    assert.deepEqual(state.generic,[[false,true],[false,true]]);
    assert.ok(!state.clipped, 'Gauge outside viewport at '+width);
    assert.deepEqual(state.overlaps,[], 'Gauge covers touch controls at '+width);
    for (const t of ['100','1.00','KM/H','N']) assert.ok(state.metric.labels.includes(t),t);
    for (const t of ['62','1.00','MPH','3']) assert.ok(state.imperial.labels.includes(t),t);
    assert.ok(state.metric.neutral[1] > state.imperial.neutral[1], 'Neutral indicator');
    assert.ok(state.metric.led[0] > state.imperial.led[0], 'Redline indicator');
    await page.waitForFunction(() => /gear N.*rpm/i.test(window.__ride.hud.sr.textContent));
    await page.screenshot({path:out+'/live-'+width+'.png'});
    assert.deepEqual(errors,[]);
    console.log(width+'×'+height, state.w+'×'+state.h, 'SM 610 dashboard clear');
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  release();
}
