// Exercise the live Vitpilen 401 round LCD in Ride's full Dashboard, including
// phone touch layouts and the physical cockpit instrument it mirrors.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = 'build/iteration-03/vit/hud';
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
    await page.goto(server.resolvedUrls.local[0] + '?bike=vit401g1&game=free');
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
      const cs = getComputedStyle(cluster);
      const canvasBox = h.speedC.getBoundingClientRect();
      const bounds = [box.left, box.top, box.right, box.bottom];
      const touchButtons = [...document.querySelectorAll('.ride-touch button')].flatMap(b => {
        const rect = b.getBoundingClientRect();
        if (!rect.width || !rect.height) return [];
        const overlap = box.left < rect.right && box.right > rect.left &&
          box.top < rect.bottom && box.bottom > rect.top;
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === b;
        const inView = rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
        return [{ action: b.dataset.action, overlap, hit, inView }];
      });
      const instrument = r.model.partById.get('speedometer').object;
      const lcd = instrument.getObjectByName('lcd_face');
      const faceTexture = lcd?.material?.map;
      function watch(canvas) {
        const g = canvas.getContext('2d');
        const state = { texts: [], writes: 0 };
        const fill = g.fillRect.bind(g), label = g.fillText.bind(g), clear = g.clearRect.bind(g);
        g.fillRect = (x, y, w, h) => {
          if (x === 0 && y === 0 && w === 256 && h === 256) state.texts = [];
          state.writes++;
          fill(x, y, w, h);
        };
        g.clearRect = (x, y, w, h) => {
          if (x === 0 && y === 0 && w === 256 && h === 256) state.texts = [];
          clear(x, y, w, h);
        };
        g.fillText = (...args) => { state.texts.push(args[0]); label(...args); };
        return state;
      }
      window.__vitHud = {
        overlay: watch(h.speedC),
        cockpit: watch(faceTexture.image),
        overlayCanvas: h.speedC,
        cockpitCanvas: faceTexture.image,
      };
      return {
        bike: r.model.id,
        style: h.st.style,
        gearCount: r.phys.tr.gears,
        modes,
        bounds,
        canvas: [canvasBox.width, canvasBox.height],
        box: [box.width, box.height],
        hasDraw: typeof h.drawVit === 'function',
        background: cs.backgroundColor,
        border: cs.borderTopWidth,
        touchButtons,
        faceTexture: faceTexture?.isCanvasTexture === true,
      };
    });
    assert.equal(layout.bike, 'vit401g1');
    assert.equal(layout.style, 'vit401');
    assert.equal(layout.gearCount, 6);
    assert.equal(layout.hasDraw, true);
    assert.equal(layout.faceTexture, true);
    assert.deepEqual(layout.modes, [[false, true, false], [false, true, false], [true, false, false]]);
    assert.ok(Math.abs(layout.box[0] - layout.box[1]) < 1, 'Round cluster is square');
    assert.ok(layout.box[0] <= (touch ? 152 : 252), 'No large black dashboard box');
    assert.ok(Math.abs(layout.canvas[0] - layout.box[0]) < 1 &&
      Math.abs(layout.canvas[1] - layout.box[1]) < 1, 'Canvas fills its round housing');
    assert.equal(layout.background, 'rgba(0, 0, 0, 0)');
    assert.equal(layout.border, '0px');
    const [left, top, right, bottom] = layout.bounds;
    assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height && right > left && bottom > top,
      'Dashboard fits viewport');
    assert.equal(layout.touchButtons.length > 0, touch);
    for (const b of layout.touchButtons) assert.ok(b.hit && b.inView && !b.overlap, b.action + ' stays clear');

    // Exercise the actual instrument renderer for units, gears, rpm and flags.
    const samples = await page.evaluate(() => {
      const r = window.__ride, h = r.hud;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      const log = [];
      const label = g.fillText.bind(g);
      g.fillText = (...args) => { log.push(args[0]); label(...args); };
      const draw = r.model.createInstrumentDisplay(canvas, h.redline, h.limiter);
      const render = (speed, rpm, gear, unit, flags) => {
        log.length = 0;
        const changed = draw(speed, rpm, gear, unit, flags);
        return { changed, labels: [...log], url: canvas.toDataURL() };
      };
      const idle = render(0, 1900, 0, 'km/h', { running: true, abs: true });
      const reuse = !draw(0, 1900, 0, 'km/h', { running: true, abs: true });
      const moving = render(64, 5200, 3, 'mph', { running: true, abs: false });
      const rpmChanged = render(64, 8000, 3, 'mph', { running: true, abs: false });
      const gearChanged = render(64, 5200, 4, 'mph', { running: true, abs: false });
      const absLit = render(0, 1900, 0, 'km/h', { running: true, abs: true });
      const absOff = render(0, 1900, 0, 'km/h', { running: true, abs: false });
      const engineOff = render(0, 1900, 0, 'km/h', { running: false, abs: true });
      return { idle, reuse, moving, rpmChanged, gearChanged, absLit, absOff, engineOff };
    });
    assert.ok(samples.idle.changed);
    assert.ok(samples.idle.labels.includes('km/h'));
    assert.ok(samples.idle.labels.includes('×1000 rpm'));
    assert.ok(samples.idle.labels.includes('GEAR'));
    assert.ok(samples.moving.labels.includes('mph'));
    assert.ok(!samples.moving.labels.includes('km/h'));
    assert.ok(samples.reuse, 'Stable displays skip repaint');
    assert.notEqual(samples.idle.url, samples.moving.url, 'Speed, gear, rpm and units update');
    assert.notEqual(samples.moving.url, samples.rpmChanged.url, 'RPM changes the tachometer');
    assert.notEqual(samples.moving.url, samples.gearChanged.url, 'Gear changes the gear digit');
    assert.notEqual(samples.absLit.url, samples.absOff.url, 'ABS telltale responds');
    assert.notEqual(samples.absLit.url, samples.engineOff.url, 'MIL telltale responds');

    await page.waitForFunction(() => /0 km\/h · gear N/.test(window.__ride.hud.sr.textContent));
    const idle = await page.evaluate(() => {
      const v = window.__vitHud;
      const state = {
        overlay: v.overlayCanvas.toDataURL(),
        cockpit: v.cockpitCanvas.toDataURL(),
        writes: [v.overlay.writes, v.cockpit.writes],
      };
      window.__vitIdle = state;
      return state;
    });
    assert.equal(idle.overlay, idle.cockpit, 'Idle HUD matches the physical cockpit LCD');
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
      const r = window.__ride, { overlay, cockpit, overlayCanvas, cockpitCanvas } = window.__vitHud;
      return r.phys.speed > 5 && overlay.texts.includes('mph') && cockpit.texts.includes('mph') &&
        /gear [1-6] · [2-9]\d{3} rpm/.test(r.hud.sr.textContent) &&
        overlayCanvas.toDataURL() === cockpitCanvas.toDataURL();
    }, { timeout: 15000 });
    const moving = await page.evaluate(() => {
      const r = window.__ride, v = window.__vitHud;
      return {
        readout: r.hud.sr.textContent,
        overlayMph: v.overlay.texts.includes('mph'),
        cockpitMph: v.cockpit.texts.includes('mph'),
        matched: v.overlayCanvas.toDataURL() === v.cockpitCanvas.toDataURL(),
        changed: v.overlayCanvas.toDataURL() !== window.__vitIdle.overlay,
        writes: [v.overlay.writes, v.cockpit.writes],
      };
    });
    assert.ok(moving.readout.includes('mph'));
    assert.ok(moving.overlayMph && moving.cockpitMph);
    assert.ok(moving.matched, 'Live HUD and physical cockpit render the same instrument');
    assert.ok(moving.changed, 'Live instrument updates while riding');
    assert.ok(moving.writes[0] > idle.writes[0] && moving.writes[1] > idle.writes[1]);
    await page.screenshot({ path: `${out}/${width}x${height}-moving.png` });
    if (finger) await finger.end();
    if (!touch) await page.keyboard.up('w');
    assert.deepEqual(errors, []);
    console.log(`${width}×${height} · ${gpu} · ${Math.round(right - left)}×${Math.round(bottom - top)} round LCD · ${moving.readout} · ${layout.touchButtons.length} touch buttons clear`);
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  release();
}
