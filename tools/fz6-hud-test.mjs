// Exercise the live Yamaha FZ6-S S1 round LCD in Ride's full Dashboard,
// including narrow touch layouts, both speed units and the physical cockpit
// instrument it mirrors. Run with CHROME_SLOTS=1 when Chrome is available.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = process.argv[2] || 'build/fz6/hud';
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
    await page.goto(server.resolvedUrls.local[0] + '?bike=fz6&game=free');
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
      const face = instrument.getObjectByName('lcd_face');
      const faceTexture = face?.material?.map;
      function watch(canvas) {
        const g = canvas.getContext('2d');
        const state = { texts: [], writes: 0 };
        const fill = g.fillRect.bind(g), label = g.fillText.bind(g), clear = g.clearRect.bind(g);
        g.fillRect = (x, y, w, h) => {
          if (x === 0 && y === 0 && w === canvas.width && h === canvas.height) state.texts = [];
          state.writes++;
          fill(x, y, w, h);
        };
        g.clearRect = (x, y, w, h) => {
          if (x === 0 && y === 0 && w === canvas.width && h === canvas.height) state.texts = [];
          clear(x, y, w, h);
        };
        g.fillText = (...args) => { state.texts.push(args[0]); label(...args); };
        return state;
      }
      window.__fz6Hud = {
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
        hasDraw: typeof h.drawFz6 === 'function',
        gearText: h.gearD.textContent,
        background: cs.backgroundColor,
        border: cs.borderTopWidth,
        touchButtons,
        faceTexture: faceTexture?.isCanvasTexture === true,
      };
    });
    assert.equal(layout.bike, 'fz6');
    assert.equal(layout.style, 'fz6');
    assert.equal(layout.gearCount, 6);
    assert.equal(layout.hasDraw, true);
    assert.equal(layout.faceTexture, true);
    assert.equal(layout.gearText, 'N');
    assert.ok(!/\/6/.test(layout.gearText), 'S1 shows neutral without a gear count');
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
    for (const btn of layout.touchButtons) assert.ok(btn.hit && btn.inView && !btn.overlap, btn.action + ' stays clear');

    // Exercise the actual instrument renderer for units, gears, rpm and flags.
    const samples = await page.evaluate(() => {
      const r = window.__ride, h = r.hud;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      const log = [];
      const label = g.fillText.bind(g);
      g.fillText = (...args) => {
        log.push({ text: args[0], color: g.fillStyle });
        label(...args);
      };
      const draw = r.model.createInstrumentDisplay(canvas, h.redline, h.limiter);
      const render = (speed, rpm, gear, unit, flags) => {
        log.length = 0;
        const changed = draw(speed, rpm, gear, unit, flags);
        return { changed, labels: log.map(e => e.text), styled: [...log], url: canvas.toDataURL() };
      };
      const idle = render(0, 1300, 0, 'km/h', { running: true });
      const reuse = !draw(0, 1300, 0, 'km/h', { running: true });
      const first = render(0, 1300, 1, 'km/h', { running: true });
      const moving = render(100, 8000, 3, 'mph', { running: true });
      const rpmChanged = render(100, 11000, 3, 'mph', { running: true });
      const gearChanged = render(100, 8000, 4, 'mph', { running: true });
      const sameMovingFace = gearChanged.url === moving.url;
      const onlyGearChanged = !draw(100, 8000, 5, 'mph', { running: true });
      const all = [idle, first, moving, rpmChanged, gearChanged];
      const neutral = all.flatMap(s => s.styled).filter(e => e.text === 'N');
      return {
        idle, reuse, first, moving, rpmChanged, sameMovingFace, onlyGearChanged,
        neutralColors: [...new Set(neutral.map(e => e.color))],
        labels: all.flatMap(s => s.labels),
      };
    });
    assert.ok(samples.idle.changed);
    assert.ok(samples.idle.labels.includes('km/h'));
    assert.ok(samples.idle.labels.includes('N'), 'S1 neutral telltale is labelled');
    assert.ok(samples.moving.labels.includes('mph'));
    assert.ok(!samples.moving.labels.includes('km/h'));
    assert.ok(samples.reuse, 'Stable displays skip repaint');
    assert.notEqual(samples.idle.url, samples.moving.url, 'Speed, gear, rpm and units update');
    assert.notEqual(samples.idle.url, samples.first.url, 'Neutral and first gear render differently');
    assert.notEqual(samples.moving.url, samples.rpmChanged.url, 'RPM changes the tachometer');
    assert.ok(samples.sameMovingFace && samples.onlyGearChanged, 'The S1 has a neutral lamp, no numeric gear readout');
    assert.ok(samples.neutralColors.length > 1, 'S1 neutral telltale changes state with gear');
    assert.ok(!samples.labels.some(t => /ABS/i.test(String(t))), 'S1 has no ABS telltale');
    assert.ok(!samples.labels.some(t => /(?:GEAR\s*)?\d\s*\/\s*\d/.test(String(t))), 'S1 shows no gear count');

    // The cockpit updates on every pose and the HUD at 30 Hz. Take both
    // samples in the same animation callback, immediately after a HUD repaint.
    async function readDashboard(unit, moving) {
      const match = await page.waitForFunction((unit, moving) => {
        const r = window.__ride, v = window.__fz6Hud;
        const readout = r.hud.sr.textContent;
        const parsed = readout.match(/^(\d+) (km\/h|mph) · gear ([N1-6]) · (\d+) rpm$/);
        if (!parsed || parsed[2] !== unit) return false;
        if (moving) {
          if (r.phys.speed <= 5 || r.phys.gear === 0 || parsed[3] === 'N' || +parsed[4] < 2000) return false;
          if (!v.overlay.texts.includes(unit) || !v.cockpit.texts.includes(unit)) return false;
          const previous = unit === 'mph' ? 'km/h' : 'mph';
          if (v.overlay.texts.includes(previous) || v.cockpit.texts.includes(previous)) return false;
        } else if (parsed[3] !== 'N' || +parsed[1] !== 0 || +parsed[4] < 1000) return false;
        const error = Math.abs(+parsed[1] - r.phys.speed * (unit === 'mph' ? 2.236936 : 3.6));
        if (error > 1 || r.hud._t !== 0) return false;
        const overlay = v.overlayCanvas.toDataURL();
        const same = overlay === v.cockpitCanvas.toDataURL();
        if (!moving) v.idle = overlay;
        return { readout, same, changed: overlay !== v.idle, writes: [v.overlay.writes, v.cockpit.writes] };
      }, { timeout: 20000 }, unit, moving);
      try { return await match.jsonValue(); } finally { await match.dispose(); }
    }
    const idle = await readDashboard('km/h', false);
    assert.ok(idle.same, 'Neutral HUD matches the physical cockpit LCD');
    await page.screenshot({ path: `${out}/${width}x${height}-neutral.png` });

    const gas = touch ? await page.$('.ride-touch [data-action="throttle"]') : null;
    const finger = gas ? await gas.touchStart() : null;
    if (!touch) await page.keyboard.down('w');
    const kmh = await readDashboard('km/h', true);
    assert.ok(kmh.same && kmh.changed, 'Live km/h HUD matches the updated cockpit LCD');
    await page.evaluate(() => window.__ride.hud.setUnits('mph'));
    const moving = await readDashboard('mph', true);
    assert.ok(moving.same && moving.changed, 'Live mph HUD matches the updated cockpit LCD');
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
