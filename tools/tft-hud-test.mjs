// Exercise both TFT dashboards against their live cockpit textures in Ride.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = process.argv[2] || 'build/tft-hud';
mkdirSync(out, { recursive: true });

async function readDashboard(page, units, moving) {
  const match = await page.waitForFunction((units, moving) => {
    const r = window.__ride, h = r.hud;
    if (h._t !== 0 || !r.engine.running || r.phys.crashed) return false;
    const readout = h.sr.textContent;
    const parsed = readout.match(/^(\d+) (km\/h|mph) · gear ([N1-6]) · (\d+) rpm$/);
    if (!parsed || parsed[2] !== units) return false;
    const speed = Math.round(r.phys.speed * (units === 'mph' ? 2.236936 : 3.6));
    const gear = r.phys.gear || 'N';
    const rpm = Math.round(r.engine.rpm / 100) * 100;
    if (+parsed[1] !== speed || parsed[3] !== String(gear) || +parsed[4] !== rpm) return false;
    if (moving ? r.phys.speed <= 5 || gear === 'N' || rpm < 1700 : speed !== 0 || gear !== 'N' || rpm < 800) return false;
    const face = r.model.partById.get('speedometer').object.getObjectByName('tft_face');
    const reading = face.userData.instrument;
    if (reading.speed !== speed || reading.gear !== r.phys.gear || reading.unit.toLowerCase() !== units ||
        Math.abs(reading.rpm - r.engine.rpm) > 50) return false;
    const overlay = h.speedC.toDataURL();
    return { readout, overlay, matchesCockpit: overlay === face.material.map.image.toDataURL() };
  }, { timeout: 25000 }, units, moving);
  try { return await match.jsonValue(); } finally { await match.dispose(); }
}

const release = await acquireChromeSlot();
let server, browser;
try {
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const bikes = [{ id: 'vit401g2', height: 254 }, { id: 'f900xr', height: 240 }];
  const sizes = [[320, 568, true], [568, 320, true], [1440, 900, false]];
  for (const bike of bikes) {
    for (const [width, height, touch] of sizes) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setViewport({ width, height, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
      const gpu = await assertGpu(page);
      await page.goto(server.resolvedUrls.local[0] + '?bike=' + bike.id + '&game=free');
      await page.waitForFunction(() => window.__ready, { timeout: 90000 });
      assert.equal(await page.evaluate(() => window.__app.model?.id), bike.id);
      assert.equal(await page.$('#ride-hud .tft-cluster'), null, 'Garage has no Ride overlay');
      await page.click('#modes [data-mode="ride"]');
      await page.waitForFunction(id => {
        const r = window.__ride;
        return r?.hud && r.model.id === id && r.game.mode === 'free' && !r.menu?.open && r.engine.running;
      }, { timeout: 45000 }, bike.id);

      const layout = await page.evaluate(() => {
        const r = window.__ride, h = r.hud;
        const cluster = h.speedC.parentElement;
        const visible = node => getComputedStyle(node).display !== 'none';
        const modes = ['game', 'min', 'off', 'sim'].map(level => {
          h.setLevel(level);
          return [visible(cluster), visible(h.gcl), visible(h.gearEl)];
        });
        h.toggleHelp(false);
        h.setUnits('kmh');
        const box = cluster.getBoundingClientRect();
        const canvas = h.speedC.getBoundingClientRect();
        const touchButtons = [...document.querySelectorAll('.ride-touch button')].flatMap(b => {
          const rect = b.getBoundingClientRect();
          if (!rect.width || !rect.height) return [];
          const overlap = box.left < rect.right && box.right > rect.left &&
            box.top < rect.bottom && box.bottom > rect.top;
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === b;
          const inView = rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
          return [{ action: b.dataset.action, overlap, hit, inView }];
        });
        const face = r.model.partById.get('speedometer').object.getObjectByName('tft_face');
        return {
          modes, touchButtons, aspect: r.model.instrumentAspect, hasDraw: typeof h.drawTft === 'function',
          source: [h.speedC.width, h.speedC.height], texture: face.material.map?.isCanvasTexture,
          bounds: [box.left, box.top, box.right, box.bottom],
          canvas: [canvas.width, canvas.height], box: [box.width, box.height],
          style: h.st.style, pointerEvents: getComputedStyle(cluster).pointerEvents,
        };
      });
      assert.equal(layout.style, 'tft');
      assert.ok(layout.hasDraw && layout.texture);
      assert.equal(layout.aspect, 400 / bike.height);
      assert.deepEqual(layout.source, [400, bike.height]);
      assert.deepEqual(layout.modes, [[false, true, false], [false, true, false], [false, false, false], [true, false, false]]);
      assert.deepEqual(layout.canvas, layout.box);
      assert.ok(Math.abs(layout.box[0] / layout.aspect - layout.box[1]) < 1, 'Display keeps its native aspect ratio');
      assert.ok(layout.box[0] <= (touch ? 208 : 320), 'Full dashboard remains compact');
      assert.equal(layout.pointerEvents, 'none');
      const [left, top, right, bottom] = layout.bounds;
      assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height && right > left && bottom > top,
        'Dashboard fits viewport');
      assert.equal(layout.touchButtons.length > 0, touch);
      if (touch) {
        assert.ok(top >= (width < height ? 64 : 8) && top < (width < height ? 90 : 30));
        for (const btn of layout.touchButtons) assert.ok(btn.hit && btn.inView && !btn.overlap, btn.action + ' stays clear');
      } else {
        const changes = await page.evaluate(() => {
          const r = window.__ride;
          const canvas = document.createElement('canvas');
          canvas.width = 400;
          canvas.height = Math.round(400 / r.model.instrumentAspect);
          const draw = r.model.createInstrumentDisplay(canvas, r.hud.redline, r.hud.limiter);
          const sample = (rpm, gear, flags) => {
            draw(52, rpm, gear, 'km/h', { running: true, ...flags });
            return canvas.toDataURL();
          };
          const baseline = sample(3500, 3, { abs: false });
          return {
            cached: !draw(52, 3500, 3, 'km/h', { running: true, abs: false }),
            rpm: baseline !== sample(7500, 3, { abs: false }),
            gear: baseline !== sample(3500, 4, { abs: false }),
            abs: baseline !== sample(3500, 3, { abs: true }),
            beam: baseline !== sample(3500, 3, { abs: false, highBeam: true }),
            ignition: baseline !== sample(3500, 3, { ignition: false }),
          };
        });
        assert.deepEqual(changes, { cached: true, rpm: true, gear: true, abs: true, beam: true, ignition: true });
      }

      const idle = await readDashboard(page, 'km/h', false);
      assert.ok(idle.matchesCockpit, 'Neutral overlay matches cockpit TFT pixels');
      await page.screenshot({ path: `${out}/${bike.id}-${width}x${height}-neutral.png` });

      const gas = touch ? await page.$('.ride-touch [data-action="throttle"]') : null;
      const finger = gas ? await gas.touchStart() : null;
      if (!touch) await page.keyboard.down('w');
      const kmh = await readDashboard(page, 'km/h', true);
      assert.ok(kmh.matchesCockpit && kmh.overlay !== idle.overlay, 'Moving km/h overlay reflects the cockpit');
      await page.evaluate(() => window.__ride.hud.setUnits('mph'));
      const mph = await readDashboard(page, 'mph', true);
      assert.ok(mph.matchesCockpit && mph.overlay !== kmh.overlay, 'Moving mph overlay reflects the cockpit');
      await page.screenshot({ path: `${out}/${bike.id}-${width}x${height}-moving.png` });
      if (finger) await finger.end();
      if (!touch) await page.keyboard.up('w');

      await page.evaluate(() => window.__app.setMode('garage'));
      await page.waitForFunction(() => !window.__ride && getComputedStyle(document.getElementById('ride-hud')).display === 'none');
      assert.equal(await page.evaluate(() => window.__app.model?.id), bike.id);
      assert.deepEqual(errors, []);
      console.log(`${bike.id} · ${width}×${height} · ${gpu} · ${Math.round(right - left)}×${Math.round(bottom - top)} TFT · ${mph.readout} · ${layout.touchButtons.length} touch buttons clear`);
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server?.close();
  release();
}
