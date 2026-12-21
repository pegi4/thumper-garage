// Production-browser entry lifecycle checks, including a stalled worklet.
import assert from 'node:assert/strict';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

const build = process.argv[2] || 'spinner-fixed';
assert.match(build, /^[a-z0-9-]+$/);
const trail = '#modes [data-mode="ride"]';
function stallWorklet() {
  const add = Worklet.prototype.addModule;
  const pending = new Promise(resolve => { window.releaseWorklet = resolve; });
  Worklet.prototype.addModule = async function (...args) {
    window.workletWaiting = true;
    await pending;
    return add.apply(this, args);
  };
}

const release = await acquireChromeSlot();
let server, browser;
try {
  server = await preview({
    configFile: false, build: { outDir: 'build/iteration-03/entry-overlap/' + build },
    preview: { host: '127.0.0.1', port: 4196 }, logLevel: 'error',
  });
  const base = `http://127.0.0.1:${server.httpServer.address().port}/?bike=tomos_apn6&quality=low`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  async function check(name, url, install, run) {
    if (process.env.CASE && !name.includes(process.env.CASE)) return;
    const context = await browser.createBrowserContext();
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
      await assertGpu(page);
      if (install) await page.evaluateOnNewDocument(install);
      // CDP evaluations can grant user activation. Let the app reach ready on
      // its own before any evaluation in the navigated document.
      await page.evaluateOnNewDocument(() => {
        const boot = setInterval(() => {
          if (!window.__ready) return;
          clearInterval(boot);
          const app = window.__app;
          window.bootAudio = {
            active: app.rideActive, engineAudio: app.sound?.context?.state ?? null,
            unlocked: app.soundUnlocked,
          };
          console.info('ride-entry-test-ready');
        }, 20);
      });
      let readyTimeout;
      const booted = new Promise((resolve, reject) => {
        readyTimeout = setTimeout(() => reject(new Error('The app did not report ready')), 30000);
        const listener = event => {
          if (event.text() !== 'ride-entry-test-ready') return;
          page.off('console', listener);
          resolve();
        };
        page.on('console', listener);
      });
      try { await Promise.all([page.goto(url), booted]); }
      finally { clearTimeout(readyTimeout); }
      await run(page);
      assert.deepEqual(errors, []);
      console.log(name, 'passed');
    } finally {
      await context.close();
    }
  }

  await check('direct entry leaves engine audio unopened', base + '&mode=ride', null, async page => {
    assert.deepEqual(await page.evaluate(() => window.bootAudio),
      { active: true, engineAudio: null, unlocked: false });
  });

  await check('garage URL updates keep requested ride settings',
    base + '&game=trial&cam=helmet&assist=normal&tod=day&internals=1&menu=0', null, async page => {
    // Wait for the debounced URL rewrite before opening the lazy ride module.
    await page.evaluate(() => window.__app.setView('left'));
    await page.waitForFunction(() => new URLSearchParams(location.search).get('view') === 'left');
    const params = new URL(page.url()).searchParams;
    for (const [key, expected] of Object.entries({
      game: 'trial', cam: 'helmet', assist: 'normal', tod: 'day', internals: '1', menu: '0',
    })) assert.equal(params.get(key), expected, key);
    await page.tap(trail);
    await page.waitForFunction(() => window.__app.rideActive);
    assert.deepEqual(await page.evaluate(() => {
      const { ride } = window.__app;
      return [ride.game.mode, ride.cam.mode, ride.phys.config.assist, !!ride.menu?.open,
        ride._hiddenInternals?.length || 0];
    }), ['trial', 'helmet', 'sport', false, 0]);
  });

  await check('slow worklet, Garage, switch bike, re-enter and release audio', base + '&preload=0', stallWorklet, async page => {
    await page.tap(trail);
    await page.waitForFunction(() => window.workletWaiting && !window.__app.ride, { timeout: 4000 });
    const replaced = await page.evaluate(async () => {
      const app = window.__app, abandoned = app.ride;
      await app.setMode('garage');
      const clean = app.viewer.garage.visible && !app.ride &&
        !document.querySelector('#ride-hud .ride-touch') && !document.querySelector('#loading.on') &&
        (!abandoned || (abandoned.world.group.parent == null && !abandoned._building));
      await app.switchBike('xr650r');
      return { clean, bike: app.model.id };
    });
    assert.deepEqual(replaced, { clean: true, bike: 'xr650r' });
    await page.tap(trail);
    await page.waitForFunction(() => window.__app.rideActive && !document.querySelector('#loading.on'), { timeout: 5000 });
    const silent = await page.evaluate(() => {
      const app = window.__app;
      return !app.sound.ready && app.ride.model === app.model &&
        app.ride.world.group.parent === app.viewer.scene && window.__ride === app.ride;
    });
    assert.ok(silent);
    await page.evaluate(() => window.releaseWorklet());
    await page.waitForFunction(() => window.__app.sound?.mode === 'worklet' &&
      window.__app.sound?.context?.state === 'running' && window.__app.sound?.controls.running);
    const sound = await page.evaluate(() => ({
      bike: window.__app.sound.bikeId, env: window.__app.sound.environment,
    }));
    assert.deepEqual(sound, { bike: 'xr650r', env: 'outdoor' });

    await page.evaluate(async () => {
      const app = window.__app;
      await app.setMode('garage');
      // Keep the garage's engine tick from resuming audio before the next tap.
      app.engine.paused = true;
      await app.sound.context.suspend();
    });
    assert.equal(await page.evaluate(() => window.__app.sound.context.state), 'suspended');
    await page.tap(trail);
    await page.waitForFunction(() => window.__app.rideActive && window.__app.sound.context.state === 'running');
  });

  await check('an abandoned Ride entry preserves the new bike spinner', base, stallWorklet, async page => {
    await page.setRequestInterception(true);
    let resolveRequest;
    const bikeRequest = new Promise(resolve => { resolveRequest = resolve; });
    page.on('request', request => {
      if (/\/assets\/xr650r-[^/]+\.js$/.test(new URL(request.url()).pathname)) resolveRequest(request);
      else void request.continue();
    });
    await page.evaluate(selector => {
      document.querySelector(selector).addEventListener('click', event => {
        event.stopImmediatePropagation();
        window.enterRace = window.__app.setMode('ride');
      }, { capture: true, once: true });
    }, trail);
    await page.tap(trail);
    await page.waitForFunction(() => window.workletWaiting && window.enterRace && !window.__app.ride);
    await page.evaluate(() => { window.switchRace = window.__app.switchBike('xr650r'); });
    let watchdog;
    const request = await Promise.race([
      bikeRequest,
      new Promise((_, reject) => { watchdog = setTimeout(() => reject(new Error('XR650R module was not requested')), 5000); }),
    ]).finally(() => clearTimeout(watchdog));
    try {
      await page.evaluate(async () => {
        window.releaseWorklet();
        await window.enterRace;
      });
      const loader = await page.evaluate(() => ({
        visible: document.querySelector('#loading').classList.contains('on'),
        title: document.querySelector('#loading .load-title').textContent,
        active: window.__app.rideActive,
      }));
      assert.match(loader.title, /XR650R/i);
      assert.equal(loader.active, false);
      assert.equal(loader.visible, true, 'An overtaken Ride entry hid the replacement bike loader');
    } finally {
      await request.continue();
    }
    await page.evaluate(() => window.switchRace);
    assert.deepEqual(await page.evaluate(() => ({
      bike: window.__app.model.id, active: window.__app.rideActive,
      visible: document.querySelector('#loading').classList.contains('on'),
    })), { bike: 'xr650r', active: true, visible: false });
  });

  await check('a missing Ride module clears its own spinner', base + '&preload=0', null, async page => {
    await page.setRequestInterception(true);
    page.on('request', request => {
      if (/\/assets\/ride-[^/]+\.js$/.test(new URL(request.url()).pathname)) {
        void request.respond({ contentType: 'text/javascript', body: 'export const RideMode = undefined;' });
      } else void request.continue();
    });
    await page.tap(trail);
    await page.waitForFunction(() => document.querySelector('#ride-msg.on') &&
      !document.querySelector('#loading.on'));
    await page.tap('#ride-msg button');
    await page.waitForFunction(() => window.__app.state.mode === 'garage' && window.__app.viewer.garage.visible);
  });

  await check('worklet failure uses classic audio before riding', base, () => {
    Worklet.prototype.addModule = () => Promise.reject(new Error('test worklet unavailable'));
  }, async page => {
    await page.tap(trail);
    await page.waitForFunction(() => window.__app.rideActive);
    const audio = await page.evaluate(() => ({
      ready: window.__app.sound.ready, unlocked: window.__app.soundUnlocked,
      engine: window.__app.sound.engine, context: window.__app.sound.context?.state,
    }));
    assert.deepEqual(audio, { ready: true, unlocked: true, engine: 'legacy', context: 'running' });
  });
} finally {
  await browser?.close();
  await server?.close();
  release();
}
