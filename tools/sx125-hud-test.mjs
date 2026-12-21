import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = 'build/iteration-03/sx/hud';
mkdirSync(out, { recursive: true });
const release = await acquireChromeSlot();
let server, browser;
try {
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const sizes = [[320, 568, true], [568, 320, true], [844, 390, true], [1440, 900, false]];
  for (const [width, height, touch] of sizes) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewport({ width, height, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
    const gpu = await assertGpu(page);
    await page.goto(server.resolvedUrls.local[0] + '?bike=sx125&game=free');
    await page.waitForFunction(() => window.__ready, { timeout: 90000 });
    await page.click('#modes [data-mode="ride"]');
    await page.waitForFunction(() => {
      const r = window.__ride;
      return r?.hud && r.game.mode === 'free' && !r.menu?.open && r.engine.running;
    }, { timeout: 45000 });

    const layout = await page.evaluate(() => {
      const r = window.__ride, h = r.hud;
      const cluster = h.speedC.parentElement;
      const visible = node => getComputedStyle(node).display !== 'none';
      const modes = ['game', 'min', 'sim'].map(level => {
        h.setLevel(level);
        return [visible(cluster), visible(h.gcl), visible(h.gearEl)];
      });
      h.toggleHelp(false);
      h.setUnits('kmh');
      const box = cluster.getBoundingClientRect();
      const bounds = [box.left, box.top, box.right, box.bottom];
      const touchButtons = [...document.querySelectorAll('.ride-touch button')].flatMap(b => {
        const rect = b.getBoundingClientRect();
        if (!rect.width || !rect.height) return [];
        const overlap = box.left < rect.right && box.right > rect.left &&
          box.top < rect.bottom && box.bottom > rect.top;
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === b;
        return [{ action: b.dataset.action, overlap, hit }];
      });
      const instrument = r.model.partById.get('speedometer').object;
      const lcd = instrument.children.find(child => child.material?.map?.isCanvasTexture);
      function watch(canvas) {
        const g = canvas.getContext('2d');
        const state = { texts: [] };
        const fill = g.fillRect.bind(g), label = g.fillText.bind(g);
        g.fillRect = (x, y, w, h) => {
          if (x === 0 && y === 0 && w === 240 && h === 112) state.texts = [];
          fill(x, y, w, h);
        };
        g.fillText = (...args) => { state.texts.push(args[0]); label(...args); };
        return state;
      }
      window.__sxHud = { overlay: watch(h.speedC), cockpit: watch(lcd.material.map.image) };
      return { bike: r.model.id, gearCount: r.phys.tr.gears, modes, bounds, touchButtons };
    });
    assert.equal(layout.bike, 'sx125');
    assert.equal(layout.gearCount, 6);
    assert.deepEqual(layout.modes, [[false, true, false], [false, true, false], [true, false, false]]);
    const [left, top, right, bottom] = layout.bounds;
    assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height && right > left && bottom > top,
      'Dashboard fits viewport');
    assert.equal(layout.touchButtons.length > 0, touch);
    for (const b of layout.touchButtons) assert.ok(b.hit && !b.overlap, b.action + ' stays clear');

    // Exercise the same painter used by the live HUD and texture with stable inputs.
    const samples = await page.evaluate(async () => {
      const { sx125Display } = await import('/src/bikes/sx125/controls.js');
      const h = window.__ride.hud;
      const c = document.createElement('canvas');
      c.width = 240; c.height = 112;
      const g = c.getContext('2d', { willReadFrequently: true });
      const draw = sx125Display(c, h.redline, h.limiter);
      const log = [];
      const label = g.fillText.bind(g);
      g.fillText = (...args) => { log.push(args[0]); label(...args); };
      const pixel = (x, y) => [...g.getImageData(x, y, 1, 1).data];
      function render(speed, rpm, gear, units) {
        log.length = 0;
        draw(speed, rpm, gear, units);
        return { labels: [...log], lowBar: pixel(20, 29), redBar: pixel(201, 29), fullBar: pixel(220, 29),
          background: pixel(100, 98) };
      }
      const idle = render(0, 1900, 0, 'km/h');
      const beforeRed = render(100, h.redline - 1, 6, 'km/h');
      const atRed = render(100, h.redline, 6, 'km/h');
      const sixth = render(100 / 3.6 * 2.236936, h.limiter, 6, 'mph');
      const reused = !draw(100 / 3.6 * 2.236936, h.limiter, 6, 'mph');
      return { idle, beforeRed, atRed, sixth, reused };
    });
    assert.deepEqual(samples.idle.labels, ['RPM', '0', 'km/h', 'GEAR', 'N']);
    assert.deepEqual(samples.beforeRed.labels, ['RPM', '100', 'km/h', 'GEAR', '6']);
    assert.deepEqual(samples.sixth.labels, ['RPM', '62', 'mph', 'GEAR', '6']);
    assert.ok(samples.idle.background[0] - samples.idle.lowBar[0] > 170, 'Amber and digits have strong contrast');
    assert.deepEqual(samples.idle.redBar, samples.beforeRed.redBar, 'Redline remains off below threshold');
    assert.notDeepEqual(samples.beforeRed.redBar, samples.atRed.redBar, 'Redline lights at threshold');
    assert.notDeepEqual(samples.atRed.fullBar, samples.sixth.fullBar, 'Limiter fills the last segment');
    assert.ok(samples.reused, 'Stable displays skip repaint');

    await page.waitForFunction(() => /0 km\/h · gear N/.test(window.__ride.hud.sr.textContent));
    await page.screenshot({ path: `${out}/${width}x${height}-neutral.png` });

    const gas = touch ? await page.$('.ride-touch [data-action="throttle"]') : null;
    const finger = gas ? await gas.touchStart() : null;
    if (!touch) await page.keyboard.down('w');
    await page.waitForFunction(() => {
      const r = window.__ride;
      return r.phys.speed > 5 && r.phys.gear > 0 &&
        /^\d{2,} km\/h/.test(r.hud.sr.textContent);
    }, { timeout: 20000 });
    await page.evaluate(() => window.__ride.hud.setUnits('mph'));
    await page.waitForFunction(() => {
      const r = window.__ride, { cockpit, overlay } = window.__sxHud;
      return r.phys.speed > 5 && overlay.texts.includes('mph') && cockpit.texts.includes('mph') &&
        Number(overlay.texts[1]) > 10 && Number(cockpit.texts[1]) > 10 &&
        Math.abs(Number(overlay.texts[1]) - r.phys.speed * 2.236936) <= 2 &&
        Math.abs(Number(cockpit.texts[1]) - r.phys.speed * 2.236936) <= 2 &&
        /gear [1-6] · [2-9]\d{3} rpm/.test(r.hud.sr.textContent);
    }, { timeout: 15000 });
    await page.screenshot({ path: `${out}/${width}x${height}-moving.png` });
    if (finger) await finger.end();
    if (!touch) await page.keyboard.up('w');
    const readout = await page.evaluate(() => window.__ride.hud.sr.textContent);
    if (!touch) {
      await page.keyboard.press('c');
      await page.waitForFunction(() => window.__ride.cam.mode === 'helmet');
      await page.screenshot({ path: `${out}/${width}x${height}-helmet.png` });
    }
    assert.deepEqual(errors, []);
    console.log(`${width}×${height} · ${gpu} · ${Math.round(right - left)}×${Math.round(bottom - top)} dashboard · ${readout} · ${layout.touchButtons.length} touch buttons clear`);
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  release();
}
