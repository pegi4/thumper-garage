// The ride must start without waiting for its photo textures, whatever the connection does.
//   node tools/ride-slow-network-test.mjs              no photo arrives at all; then all but one arrive
//   node tools/ride-slow-network-test.mjs --timing     entry time at 0 (unlimited), 1600 and 750 kbit/s
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'build/world/slow');
fs.mkdirSync(out, { recursive: true });
let hold = false, broken = '', kbps = 0, line = Promise.resolve(), waiting = [];
const network = { name: 'slow-photos', configureServer(server) {
  server.middlewares.use((req, res, next) => {
    const name = /assets\/([a-z-]+)-(?:lo|hi)\.webp/.exec(req.url)?.[1];
    if (!name) return next();
    if (name === broken) { res.statusCode = 503; return res.end(); }
    if (hold) return waiting.push(next);
    if (!kbps) return next();
    const bytes = fs.statSync(path.join(root, 'src/sim/world', /assets\/[\w-]+\.webp/.exec(req.url)[0])).size;
    line = line.then(() => new Promise(done => setTimeout(done, bytes * 8 / kbps))).then(() => next());
  });
} };
const release = await acquireChromeSlot();
const server = await createServer({ root, plugins: [network], cacheDir: path.join(root, 'build/.vite-slow'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS, protocolTimeout: 90000 });
  const errors = [];
  const open = async quality => {
    const page = await browser.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await assertGpu(page);
    await page.setCacheEnabled(false);
    await page.setViewport({ width: 844, height: 390 });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=tomos_apn6&quality=${quality}&game=free&preload=0`, { timeout: 60000 });
    await page.waitForFunction(() => window.__ready, { timeout: 60000 });
    return page;
  };
  const enter = page => page.evaluate(async () => { const t = performance.now(); await window.__app.setMode('ride'); return Math.round(performance.now() - t); });
  const state = page => page.evaluate(() => {
    const { ride, viewer } = window.__app, w = ride.world, size = {};
    for (const [name, tex] of Object.entries(w._photoTex || {})) size[name] = tex.image.width;
    return { active: window.__app.rideActive, photos: w.buildTimes.photos, wait: [...(w._photoWait || ['-'])].sort(), size, programs: viewer.renderer.info.programs.length };
  });
  if (process.argv.includes('--timing')) {
    for (const speed of [0, 1600, 750]) {
      kbps = speed; line = Promise.resolve();
      const page = await open('low'), rows = [];
      for (let i = 0; i < 2; i++) {
        const ms = await enter(page), at = await state(page);
        const all = await page.evaluate(async t => { while (window.__app.ride.world._photoWait?.size && performance.now() - t < 40000) await new Promise(r => setTimeout(r, 50)); return Math.round(performance.now() - t); }, await page.evaluate(() => performance.now()));
        rows.push(`entry ${ms} ms, ${at.wait.length} pictures still small, all full ${all} ms later`);
        await page.evaluate(() => window.__app.setMode('garage'));
      }
      console.log(speed || 'unlimited', 'kbit/s:', rows.join(' | '));
      await page.close();
    }
  } else for (const quality of ['low', 'high']) {
    const low = quality === 'low', names = ['cards', 'dirt', 'foliage', 'grass', 'gravel', 'litter', 'mountains', 'rock', 'sky', 'trees', ...(low ? [] : ['slopes-a', 'slopes-b'])].sort();
    hold = true; broken = '';
    const page = await open(quality);
    // as after a stay in the garage; the pictures never arrive
    await page.evaluate(async q => (await import('/src/sim/world-jobs.js')).prepareRide(7, q), quality);
    const ms = await enter(page), start = await state(page);
    console.log(quality, 'entry with no picture delivered:', ms, 'ms');
    assert.ok(ms < 8000, 'the ride waited for photo textures: ' + ms + ' ms');
    assert.ok(start.active && start.photos, 'small copies of the photos are in use');
    assert.deepEqual(start.wait, names);
    assert.ok(Object.values(start.size).every(w => w <= 256));
    await new Promise(r => setTimeout(r, 500));
    await page.screenshot({ path: path.join(out, `start-${quality}.png`) });
    // leave and come back: the download goes on for the next ride instead of starting again
    await page.evaluate(() => window.__app.setMode('garage'));
    await enter(page);
    // the garage visit adds its own shaders, so count right before the pictures arrive
    await new Promise(r => setTimeout(r, 1500));
    const programs = (await state(page)).programs;
    broken = 'rock'; hold = false;
    for (const next of waiting.splice(0)) next();
    const rest = low ? ['rock'] : ['rock', 'slopes-b'];
    await page.waitForFunction(n => window.__app.ride.world._photoWait.size <= n, { timeout: 30000 }, rest.length);
    let end = await state(page);
    assert.deepEqual(end.wait, rest);
    const scale = low ? 1 : 2;
    for (const [name, width] of Object.entries({ dirt: 512, grass: 512, gravel: 512, litter: 512, foliage: 1024, trees: 640, cards: 512, sky: 2048, mountains: 1024 })) assert.equal(end.size[name], width * scale, name);
    if (!low) assert.equal(end.size['slopes-a'], 1024);
    assert.ok(end.size.rock <= 64, 'a picture that fails keeps its small copy');
    await new Promise(r => setTimeout(r, 300));
    end = await state(page);
    assert.equal(end.programs, programs, 'swapping pictures must not compile shaders');
    await page.screenshot({ path: path.join(out, `full-${quality}.png`) });
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  await browser?.close();
  await server.close();
  release();
}
