import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

const directory = 'build/iteration-04/repeat';
const bikes = (process.env.BIKES || 'sm610,xr650r,tomos_apn6,sx125').split(',');
const cpu = Number(process.env.CPU || 3);
const quality = process.env.QUALITY || 'low';
const repetitions = Number(process.env.ROUNDS || 3);
const report = process.env.REPORT || 'repeat';
const variants = (process.env.VARIANTS || 'baseline,worker').split(',');
const release = await acquireChromeSlot();
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
const samples = [];
let browser;

try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  for (const bike of bikes) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const gpu = await assertGpu(page);
    await page.emulateCPUThrottling(cpu);
    const query = new URLSearchParams({ bike, quality, game: 'free' });
    if (process.env.PRELOAD === '0') query.set('preload', '0');
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?${query}`);
    await page.waitForFunction(() => window.__ready, { timeout: 90000 });
    assert.equal(await page.evaluate(() => window.__app.model.id), bike);
    await page.evaluate(async () => {
      const app = window.__app;
      const { World } = await import('/src/sim/world.js');
      const { RideMode } = await import('/src/sim/ride.js');
      const wrap = (owner, key) => {
        const original = owner[key];
        if (!original) return;
        owner[key] = function (...args) {
          const t = performance.now();
          const result = original.apply(this, args);
          const record = () => {
            const row = window.entry;
            if (row && row.frame == null) row.phases[key] = performance.now() - t;
          };
          if (result instanceof Promise) return result.finally(record);
          record();
          return result;
        };
      };
      for (const key of ['_buildWater', '_buildFurniture', '_buildSkyAndLights', '_buildTrackCams', '_attachGround', '_buildRocksAndLogs', '_buildTrees', '_buildGrass', '_buildPaddock']) {
        wrap(World.prototype, key);
      }
      wrap(RideMode.prototype, 'enter');
      wrap(RideMode.prototype, '_warmUp');
      wrap(app.viewer.renderer, 'compile');
      const furniture = World.prototype._buildFurniture;
      World.prototype._buildFurniture = function (prepared) {
        return furniture.call(this, window.entryVariant === 'worker' ? prepared : null);
      };
      const warm = RideMode.prototype._warmUp;
      RideMode.prototype._warmUp = async function (...args) {
        const r = app.viewer.renderer, compile = r.compile;
        // Development control to estimate the maximum cost of redundant compile work.
        if (window.entryVariant === 'render-only') r.compile = () => new Set();
        try { return await warm.apply(this, args); }
        finally { r.compile = compile; }
      };
      const originalRender = app.viewer.render;
      app.viewer.render = function (...args) {
        const row = window.entry;
        const t = performance.now();
        const result = originalRender.apply(this, args);
        if (!row) return result;
        if (app.rideActive && !document.querySelector('#loading.on')) {
          if (row.frame == null) {
            row.frame = performance.now() - row.tap;
            row.audio = [app.sound?.context?.state, app.sound?.inner?.mode];
          }
          if (row.gas != null && app.ride.input.state.throttle > 0.15) {
            row.response ??= performance.now() - row.tap;
            if (app.ride.phys.speed > 0.5) row.moving ??= performance.now() - row.tap;
          }
        } else if (app.ride?.active && row.frame == null) {
          row.warmRender = performance.now() - t;
          row.warmFrames = (row.warmFrames || 0) + 1;
        }
        return result;
      };
      window.addEventListener('pointerdown', event => {
        if (event.target.closest('#modes [data-mode="ride"]')) {
          window.entry = { tap: performance.now(), phases: {}, trusted: event.isTrusted };
        } else if (event.target.closest('#ride-hud [data-action="throttle"]')) {
          window.entry.gas = performance.now() - window.entry.tap;
        }
      }, true);
    });
    const entries = [];
    const modes = ['baseline'];
    for (let round = 0; round < repetitions; round++) modes.push(...(round % 2 ? [...variants].reverse() : variants));
    for (const [cycle, variant] of modes.entries()) {
      await page.evaluate(variant => { window.entryVariant = variant; }, variant);
      await page.tap('#modes [data-mode="ride"]');
      await page.waitForFunction(() => window.entry?.frame != null, { timeout: 40000 });
      const throttle = await page.$('#ride-hud [data-action="throttle"]');
      assert.ok(throttle, 'Expected mobile throttle');
      const bounds = await throttle.boundingBox();
      const touch = await page.touchscreen.touchStart(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.waitForFunction(() => window.entry?.moving != null, { timeout: 12000 });
      await touch.end();
      const row = await page.evaluate(async () => {
        const { ride, viewer, setMode } = window.__app;
        const entry = {
          ...window.entry,
          prepared: ride.prepared, build: ride.world.buildTimes, worldMs: ride.world.buildMs,
          compile: ride.compileMs, warmUp: ride.precompileMs,
        };
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        const start = performance.now();
        await setMode('garage');
        entry.exit = performance.now() - start;
        await frame();
        await frame();
        entry.garage = { ...viewer.renderer.info.memory };
        return entry;
      });
      assert.ok(row.trusted && row.frame < row.gas && row.gas < row.response && row.response <= row.moving);
      assert.deepEqual(row.audio, ['running', 'worklet']);
      if (cycle) assert.deepEqual(row.garage, entries[0].garage);
      entries.push({ ...row, variant });
      console.log(bike, cycle, variant, Math.round(row.frame), Math.round(row.worldMs), row.warmUp, row.phases);
    }
    assert.deepEqual(errors, []);
    samples.push({ bike, cpu, quality, gpu, entries });
    mkdirSync(directory, { recursive: true });
    writeFileSync(`${directory}/${report}.json`, JSON.stringify(samples, null, 2));
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
  release();
}
