// Run against isolated production builds on loopback. Alternate builds in one GPU session.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

import { startProfile, profileRenderer, finishProfile } from './ride-entry-profile.mjs';

const profile = process.env.PROFILE === '1';
const root = profile ? 'build/ride-entry' : 'build/iteration-03/entry-overlap';
const builds = process.argv.slice(2);
assert.ok(builds.length, 'Pass one or more production build names under ' + root);
for (const name of builds) assert.match(name, /^[a-z0-9-]+$/);
const rounds = Number(process.env.ROUNDS || 3);
const bikes = (process.env.BIKES || 'sm610,tomos_apn6,xr650r').split(',');
const rates = (process.env.CPU_RATES || '1,4').split(',').map(Number);
const cold = process.env.PRELOAD === '0';
const throttle = '#ride-hud [data-action="throttle"]';
const mode = '#modes [data-mode="ride"]';

mkdirSync(root, { recursive: true });
const release = await acquireChromeSlot();
const servers = new Map();
const runs = [];
let browser;
try {
  for (const [i, name] of builds.entries()) {
    const server = await preview({
      configFile: false, build: { outDir: root + '/' + name },
      preview: { host: '127.0.0.1', port: 4191 + i }, logLevel: 'error',
    });
    servers.set(name, server);
  }
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  for (let round = 0; round < rounds; round++) {
    for (const cpu of rates) for (const bike of bikes) {
      const order = round % 2 ? [...builds].reverse() : builds;
      for (const name of order) {
        const quality = process.env.QUALITY || (profile && cpu === 1 ? 'high' : 'low');
        const context = await browser.createBrowserContext();
        try {
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
          await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
          const gpu = await assertGpu(page);
          await page.emulateCPUThrottling(cpu);
          const port = servers.get(name).httpServer.address().port;
          if (profile) await page.evaluateOnNewDocument(startProfile);
          await page.goto(`http://127.0.0.1:${port}/?bike=${bike}&quality=${quality}${cold ? '&preload=0' : ''}`);
          await page.waitForFunction(() => window.__ready, { timeout: 90000 });
          assert.equal(await page.evaluate(() => window.__app.model?.id), bike);
          await page.evaluate(() => {
            const app = window.__app, v = app.viewer, originalRender = v.render;
            const elapsed = () => performance.now() - window.entry.tap;
            window.entry = {};
            window.addEventListener('pointerdown', e => {
              if (e.target.closest('#modes [data-mode="ride"]')) {
                window.entry = { tap: performance.now(), trusted: e.isTrusted };
              }
              if (e.target.closest('#ride-hud [data-action="throttle"]')) window.entry.gas = elapsed();
            }, true);
            // Capture CPU time after real rendered frames. Throttle is sent by CDP
            // after the first unlocked frame, using the existing mobile control.
            v.render = function (...args) {
              originalRender.apply(this, args);
              const row = window.entry, r = app.ride;
              if (row.tap == null || !app.rideActive || document.querySelector('#loading.on')) return;
              if (row.frame == null) {
                row.frame = elapsed();
                row.firstAudio = { ready: app.sound?.ready, state: app.sound?.context?.state };
              }
              if (r.input.state.throttle > 0.15 && row.gas != null) {
                row.response ??= elapsed();
                if (r.phys.speed > 0.5) row.moving ??= elapsed();
              }
            };
            const lock = v.setCameraLocked;
            v.setCameraLocked = function (locked) {
              if (locked && window.entry.tap != null) window.entry.worldStart ??= elapsed();
              return lock.call(this, locked);
            };
            const originalAdd = Worklet.prototype.addModule;
            Worklet.prototype.addModule = async function (...args) {
              window.entry.workletStart = elapsed();
              try { return await originalAdd.apply(this, args); }
              finally { window.entry.workletEnd = elapsed(); }
            };
          });
          if (profile) await page.evaluate(profileRenderer);
          const times = [];
          for (let j = 0; j < (profile ? 1 : 2); j++) {
            await page.tap(mode);
            await page.waitForFunction(() => window.entry.frame != null, { timeout: 30000 });
            const free = '#ride-hud .thg-menu .list button';
            if (await page.evaluate(() => window.__app.ride.menu?.open)) {
              assert.match(await page.$eval(free, el => el.textContent), /free ride/i);
              await page.tap(free);
              await page.waitForFunction(() => !window.__app.ride.menu?.open);
            }
            await page.waitForFunction(selector => document.querySelector(selector)?.getClientRects().length > 0,
              { timeout: 5000 }, throttle);
            const gas = await page.$(throttle);
            assert.ok(gas, 'Expected mobile throttle control');
            const button = await gas.evaluate(el => {
              const r = el.getBoundingClientRect();
              const x = r.x + r.width / 2, y = r.y + r.height / 2;
              return { x, y, width: r.width, hit: document.elementFromPoint(x,y) === el,
                menu: window.__app.ride.menu?.kind, size: [innerWidth, innerHeight],
                panel: el.closest('.ride-touch')?.hidden, entry: window.entry };
            });
            assert.ok(button.hit, JSON.stringify(button));
            const { x, y } = button;
            const press = await page.touchscreen.touchStart(x, y);
            await page.waitForFunction(() => window.entry.moving != null, { timeout: 30000 });
            if (profile) await page.waitForFunction(() => {
              const frames = window.events;
              return frames.at(-1).end >= window.entry.tap + window.entry.frame + 5000;
            });
            await press.end();
            const row = await page.evaluate(() => {
              const { ride, sound } = window.__app;
              return {
                ...window.entry, prepared: ride.prepared, build: ride.world.buildTimes,
                buildMs: ride.world.buildMs, compile: ride.compileMs, warmUp: ride.precompileMs,
                audio: sound?.context?.state, engine: sound?.engine, worklet: sound?.inner?.mode,
              };
            });
            assert.ok(row.trusted && row.frame < row.gas && row.gas < row.response && row.response <= row.moving);
            assert.deepEqual(row.firstAudio, { ready: true, state: 'running' });
            assert.equal(row.audio, 'running');
            assert.equal(row.engine, 'physical');
            assert.equal(row.worklet, 'worklet');
            assert.ok(row.build.textureWorker && (cold || row.build.groundWorker));
            if (profile) {
              row.profile = await page.evaluate(finishProfile);
              assert.ok(row.build.photos && row.profile.jobs['world-textures'].decode);
              assert.ok(row.profile.marks.dressed && (quality !== 'low' || row.profile.distant));
            }
            times.push(row);
            await page.evaluate(() => window.__app.setMode('garage'));
          }
          assert.deepEqual(errors, []);
          runs.push({ name, round, bike, cpu, quality, gpu, times });
          console.log(name, round, bike, cpu, times.map(t => [t.frame, t.response, t.moving].map(Math.round)));
          writeFileSync(root + '/' + (process.env.REPORT || 'timings') + '.json', JSON.stringify(runs, null, 2));
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser?.close();
  for (const server of servers.values()) await server.close();
  release();
}
