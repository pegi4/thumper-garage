// The Picture choice in the garage menu and the ride settings, and the frame cap with a simulated 120 Hz screen.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = process.argv[2] || 'build/graphics-choice';
mkdirSync(out, { recursive: true });
const release = await acquireChromeSlot();
let server, browser;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  server = await createServer({ cacheDir: 'build/.vite-graphics-choice', logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: [...GPU_ARGS, '--mute-audio'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(() => { // a 120 Hz screen
    const src = 'let n=performance.now();(function go(){n+=1000/120;while(performance.now()<n);postMessage(0);setTimeout(go,3)})()';
    let jobs = new Map(), id = 0;
    window.requestAnimationFrame = (f) => { jobs.set(++id, f); return id; };
    window.cancelAnimationFrame = (i) => jobs.delete(i);
    new Worker(URL.createObjectURL(new Blob([src]))).onmessage = () => { const run = jobs; jobs = new Map(); const t = performance.now(); for (const f of run.values()) f(t); };
  });
  const open = async (query) => { await page.goto(base + query); await page.waitForFunction(() => window.__ready, { timeout: 90000 }); };
  const state = () => page.evaluate(() => { const v = window.__app.viewer, c = v.renderer.domElement; return { choice: v.graphicsChoice, quality: v.quality, mp: c.width * c.height / 1e6, ratio: c.width / 1440, saved: localStorage.getItem('tg.graphics') }; });
  const count = async (seconds = 3) => { // pictures and engine updates per second
    const n = await page.evaluate(async (s) => {
      const v = window.__app.viewer, render = v.render; let frames = 0, updates = 0;
      v.render = function () { frames++; return render.call(this); };
      const off = v.onFrame(() => { updates++; });
      await new Promise((r) => setTimeout(r, s * 1000));
      delete v.render; off();
      return { frames: frames / s, updates: updates / s };
    }, seconds);
    return n;
  };
  const near = (x, want, tolerance, what) => assert.ok(Math.abs(x - want) <= tolerance, `${what}: ${x.toFixed(1)}, expected about ${want}`);

  await open('?bike=tomos_apn6&lang=en');
  await assertGpu(page);
  let s = await state();
  assert.deepEqual([s.choice, s.quality, s.saved], ['balanced', 'medium', null]);
  assert.ok(s.mp <= 4.2 && s.mp > 3.5, `garage picture ${s.mp}`);
  await wait(4000);
  let n = await count();
  assert.equal(n.frames, 0, 'a still garage draws nothing');
  await page.evaluate(() => window.__app.viewer.setTurntable(true));
  n = await count();
  near(n.frames, 30, 2, 'turntable'); near(n.updates, 60, 3, 'updates');
  // a hand on the camera gets the full rate, and the turntable goes back to the slow one
  await page.mouse.move(720, 400); await page.mouse.down();
  const drag = count(1.5);
  for (let i = 0; i < 30; i++) { await page.mouse.move(720 + i * 4, 400); await wait(45); }
  near((await drag).frames, 60, 6, 'dragging');
  await page.mouse.up();
  await page.evaluate(() => { window.__app.viewer.setTurntable(false); window.__app.engine.start(); });
  await wait(3000);
  n = await count();
  near(n.frames, 30, 2, 'engine running'); near(n.updates, 60, 3, 'engine updates');
  await page.evaluate(() => window.__app.engine.stop());

  await page.click('#btn-more'); await wait(300);
  await page.screenshot({ path: `${out}/menu-en.png`, clip: { x: 1040, y: 0, width: 400, height: 340 } });
  await page.click('[data-graphics=best]');
  s = await state();
  assert.deepEqual([s.choice, s.quality, s.ratio, s.saved], ['best', 'high', 2, 'best']);
  await page.click('[data-graphics=cool]');
  s = await state();
  assert.deepEqual([s.choice, s.quality, s.saved], ['cool', 'medium', 'cool']);
  assert.ok(s.mp <= 2.6);

  await open('?bike=tomos_apn6&lang=sl&game=free');
  assert.equal((await state()).choice, 'cool', 'remembered');
  await page.click('#btn-more'); await wait(300);
  await page.screenshot({ path: `${out}/menu-sl.png`, clip: { x: 1040, y: 0, width: 400, height: 340 } });
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__app.setMode('ride'));
  await wait(3000);
  s = await state();
  assert.ok(s.mp <= 1.7, `ride picture ${s.mp}`);
  n = await count();
  near(n.frames, 40, 3, 'cool ride'); near(n.updates, 40, 3, 'cool ride updates');
  await page.evaluate(() => { const r = window.__app.ride; r.pause(); r.menu.showSettings(() => {}); });
  await wait(1200);
  await page.screenshot({ path: `${out}/ride-settings-sl.png` });
  assert.equal(await page.evaluate(() => window.__app.viewer.resting), true);
  await page.evaluate(() => window.__app.viewer.setGraphics('balanced'));
  near((await count()).frames, 30, 2, 'ride menu');
  await page.evaluate(() => window.__app.viewer.setGraphics('cool'));
  const pick = (text) => page.evaluate((t) => [...document.querySelectorAll('.thg-menu .opt')].find((x) => x.textContent === t).click(), text);
  await pick('Uravnoteženo');
  s = await state();
  assert.deepEqual([s.choice, s.saved], ['balanced', 'balanced']);
  assert.ok(s.mp <= 2.8 && s.mp > 2.2, `ride picture ${s.mp}`);
  await page.evaluate(() => { window.__app.ride.menu.hide(); });
  await wait(1000);
  n = await count();
  near(n.frames, 60, 3, 'balanced ride'); near(n.updates, 60, 3, 'balanced ride updates');
  await page.evaluate(() => { window.__app.ride.setAutopilot(true); window.dispatchEvent(new Event('blur')); });
  near((await count(2)).frames, 30, 2, 'window behind another one');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  near((await count(2)).frames, 60, 3, 'window in front again');
  await page.evaluate(() => window.__app.setMode('garage'));
  await wait(500);
  s = await state();
  assert.ok(s.mp > 3.5, `the garage has its own budget: ${s.mp}`);

  // the URL still pins the effects at full resolution, and the menu can take over
  await open('?bike=tomos_apn6&lang=en&quality=high');
  s = await state();
  assert.deepEqual([s.choice, s.quality, s.ratio], [null, 'high', 2]);
  await page.evaluate(() => window.__app.viewer.setGraphics('balanced'));
  assert.equal((await state()).quality, 'medium');
  await open('?bike=tomos_apn6&lang=en&quality=low');
  s = await state();
  assert.deepEqual([s.quality, s.ratio], ['low', 1.25]);
  assert.deepEqual(errors, []);
  console.log('graphics choice: ok');
} finally { await browser?.close(); await server?.close(); release(); }
