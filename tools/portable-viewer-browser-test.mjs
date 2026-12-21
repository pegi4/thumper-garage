import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { defaultAuditionDir, defaultModelsDir, portableModel, portableModelIds } from './portable-models.mjs';

const models = resolve(process.env.PORTABLE_VIEWER_MODELS_DIR || defaultModelsDir);
const audition = resolve(process.env.PORTABLE_VIEWER_AUDIO_DIR || defaultAuditionDir);
const screenshots = resolve(models, 'viewer-qa');
const bikes = (process.argv.length > 2 ? process.argv.slice(2) : portableModelIds).map(portableModel);
await mkdir(screenshots, { recursive: true });

function payload(html, id) {
  const match = new RegExp('<script type="application/octet-stream" id="' + id + '">([^<]+)</script>').exec(html);
  assert.ok(match, 'Missing ' + id);
  const bytes = Buffer.from(match[1], 'base64');
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes;
}

const release = await acquireChromeSlot();
let browser;
try {
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  console.log('GPU:', await assertGpu(page));
  await page.setOfflineMode(true);
  const errors = [];
  let resourceUrls = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', request => resourceUrls.push(request.url()));

  async function snapshot(id, tag, frameOnly = false) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const canvas = await page.$('#stage canvas');
    const clip = frameOnly ? await canvas.boundingBox() : undefined;
    const path = tag && resolve(screenshots, id + '-' + tag + '.png');
    return Buffer.from(await page.screenshot({ path, clip }));
  }

  for (const { id, bikeId, name, colorIndex, expectedParts, variant } of bikes) {
    const [html, glb, wav] = await Promise.all([
      readFile(resolve(models, id + '.html'), 'utf8'),
      readFile(resolve(models, id + '.glb')),
      readFile(resolve(audition, bikeId + '.wav')),
    ]);
    assert.ok(payload(html, 'model-bytes').equals(glb), id + ' embedded geometry');
    assert.ok(payload(html, 'audio-bytes').equals(wav), id + ' embedded recording');
    const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    const metadata = doc.nodes.filter(node => node.extras?.partId).map(node => node.extras);
    if (variant) {
      const root = doc.nodes.find(node => node.extras?.bikeId);
      assert.equal(root.name, name);
      assert.equal(root.extras.bikeId, bikeId);
      assert.equal(root.extras.modelId, id);
      assert.equal(root.extras.variant, variant);
      assert.equal(root.extras.colorIndex, colorIndex);
    }
    const parts = new Map(metadata.map(part => [part.partId, part]));
    if (id === 'sm610-road') {
      assert.equal(parts.get('headlight').partName, 'Twin road lamps');
      assert.ok(!parts.has('numberBoard'));
    }
    if (id === 'sm610-track') {
      assert.equal(parts.get('numberBoard').partName, 'Front number board');
      assert.ok(!parts.has('headlight'));
    }
    if (id === 'vit401g2') assert.equal(parts.get('tank_cover_l').partNo, undefined);
    if (id === 'vit401g2-white') assert.equal(parts.get('tank_cover_l').partNo, 'A61708062010ACA');
    if (id === 'f900xr') assert.equal(parts.get('front_rim').partNo, '36318531205');
    if (id === 'f900xr-sport') assert.equal(parts.get('front_rim').partNo, '36318550395');
    const url = pathToFileURL(resolve(models, id + '.html')).href;
    const viewports = [['desktop', 1280, 900, 1], ['phone', 320, 680, 3], ['landscape', 844, 390, 2]];
    if (id === 'tomos_apn6') viewports.push(['compact', 568, 320, 2]);
    for (const [mode, width, height, dpr] of viewports) {
      const touch = mode !== 'desktop';
      const press = selector => touch ? page.tap(selector) : page.click(selector);
      const pointer = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
      await page.setViewport({ width, height, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch });
      resourceUrls = [];
      await page.goto(url);
      await page.waitForFunction(() => document.getElementById('model-status').hidden);
      assert.equal(await page.title(), name + ' · Thumper Garage');
      assert.equal(await page.$eval('h1', el => el.textContent), name);
      const layout = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        const audio = document.getElementById('recording');
        return {
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
          canvas: { left: rect.left, top: rect.top, width: rect.width, height: rect.height, pixels: canvas.width },
          parts: document.getElementById('part').options.length - 1,
          audioUnloaded: audio.paused && !audio.getAttribute('src'),
        };
      });
      assert.equal(layout.scrollWidth, width);
      assert.equal(layout.scrollHeight, height);
      assert.equal(layout.parts, expectedParts, id + " selectable part count");
      assert.ok(layout.audioUnloaded);
      assert.ok(layout.canvas.pixels / layout.canvas.width <= (touch ? 1.4 : 1.8));

      const { left, top, width: wide, height: high } = layout.canvas;
      const at = (x, y) => ({ x: Math.round(left + wide * x), y: Math.round(top + high * y) });
      const center = at(.5, .52);
      await snapshot(id, mode + '-assembled');
      const assembled = await snapshot(id, undefined, true);
      let part = '';
      for (const [x, y] of [[.5, .52], [.48, .55], [.53, .42], [.43, .6], [.56, .57], [.36, .58], [.6, .59]]) {
        const point = at(x, y);
        await pointer(point.x, point.y);
        part = await page.$eval('#part', el => el.value);
        if (part) break;
      }
      assert.ok(part, id + ' did not select a visible part in ' + mode);
      assert.ok(await page.$eval('#part', el => el.hasAttribute('data-selected') &&
        el.selectedOptions[0].textContent === document.getElementById('part-heading').textContent));
      if (mode === 'phone') await snapshot(id, mode + '-selected');
      const selected = await snapshot(id, undefined, true);
      assert.ok(!assembled.equals(selected));

      if (touch) {
        const start = center;
        for (const [type, dx] of [['touchStart', 0], ['touchMove', 22], ['touchMove', 44], ['touchEnd', 0]]) {
          const points = type === 'touchEnd' ? [] : [{ x: start.x + dx, y: start.y + dx / 4 }];
          await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
        }
      } else {
        await page.mouse.move(center.x, center.y);
        await page.mouse.down();
        await page.mouse.move(center.x + 70, center.y + 20, { steps: 4 });
        await page.mouse.up();
      }
      assert.equal(await page.$eval('#part', el => el.value), part, 'Orbit must preserve selected part');
      const orbited = await snapshot(id, undefined, true);
      assert.ok(!selected.equals(orbited));

      if (touch) {
        for (const [type, offset] of [['touchStart', 26], ['touchMove', 41], ['touchMove', 63], ['touchEnd', 0]]) {
          const points = type === 'touchEnd' ? [] : [center.x - offset, center.x + offset].map((x, id) => ({ x, y: center.y, id }));
          await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
        }
        const zoomed = await snapshot(id, undefined, true);
        assert.ok(!orbited.equals(zoomed));
        assert.equal(await page.$eval('#part', el => el.value), part, 'Pinch must preserve selected part');
      }

      await press('#reset');
      assert.equal(await page.$eval('#part', el => el.value), '');
      const range = await page.$('#explode');
      const rect = await range.boundingBox();
      const rangeY = Math.floor(rect.y + rect.height / 2);
      await pointer(Math.floor(rect.x + rect.width * .55), rangeY);
      const step = await page.$eval('#explode', el => Number(el.value));
      assert.ok(step > 40 && step < 65, 'Explode view should support intermediate poses');
      const partial = await snapshot(id, undefined, true);
      assert.ok(!assembled.equals(partial));
      if (touch) {
        await pointer(Math.floor(rect.x + rect.width - 4), rangeY);
      } else {
        await page.keyboard.press('End');
      }
      assert.equal(await page.$eval('#explode', el => el.value), '100');
      assert.equal(await page.$eval('#explode', el => el.getAttribute('aria-valuetext')), 'Exploded');
      await snapshot(id, mode + '-exploded');
      const exploded = await snapshot(id, undefined, true);
      assert.ok(!assembled.equals(exploded) && !partial.equals(exploded));
      await press('#reset');
      assert.equal(await page.$eval('#explode', el => el.value), '0');
      const reassembled = await snapshot(id, undefined, true);
      if (!assembled.equals(reassembled)) {
        const disagreement = await page.evaluate(async (first, last) => {
          async function pixels(base64) {
            const bytes = Uint8Array.fromBase64(base64);
            const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            image.close();
            return context.getImageData(0, 0, canvas.width, canvas.height).data;
          }
          const [a, b] = await Promise.all([pixels(first), pixels(last)]);
          if (a.length !== b.length) return 1;
          let different = 0;
          for (let i = 0; i < a.length; i += 4) {
            if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 8) different++;
          }
          return different * 4 / a.length;
        }, assembled.toString('base64'), reassembled.toString('base64'));
        if (disagreement > .0025) {
          await Promise.all([
            writeFile(resolve(screenshots, id + '-' + mode + '-before-reset.png'), assembled),
            writeFile(resolve(screenshots, id + '-' + mode + '-after-reset.png'), reassembled),
          ]);
        }
        assert.ok(disagreement <= .0025, 'Reset should restore the original view, pixel disagreement ' + disagreement);
      }

      await press('#sound');
      await page.waitForFunction(() => document.getElementById('recording').currentTime > .1);
      const paused = await page.$eval('#sound', el => el.getAttribute('aria-label'));
      assert.equal(paused, 'Pause engine recording');
      await press('#sound');
      assert.ok(await page.$eval('#recording', el => el.paused && el.duration > 10));
      assert.equal(await page.$eval('#sound', el => el.getAttribute('aria-label')), 'Play engine recording');

      const fields = [
        ['partNo', 'OEM part number'],
        ['oemParent', 'Parent assembly'],
        ['oemComponents', 'Assembly components'],
        ['oemNote', 'Note'],
      ];
      if (mode === 'phone' || mode === 'desktop') {
        const samples = new Set(fields.map(([key]) => metadata.find(part => part[key])).filter(Boolean));
        for (const sample of samples) {
          await page.select('#part', sample.partId);
          if (touch) {
            await press('#part-details');
          } else {
            await page.focus('#part-details');
            await page.keyboard.press('Enter');
          }
          const dialog = await page.$eval('#part-dialog', el => {
            const rect = el.getBoundingClientRect();
            return {
              open: el.open, fits: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
              title: el.querySelector('h2').textContent,
              fields: Array.from(el.querySelectorAll('dt'), term => [term.textContent, term.nextElementSibling.textContent]),
            };
          });
          assert.ok(dialog.open && dialog.fits);
          assert.equal(dialog.title, sample.partName);
          assert.deepEqual(dialog.fields, fields.filter(([key]) => sample[key]).map(([key, label]) => [
            label, key === 'oemComponents' ? sample[key].replaceAll(' · ', '\n') : sample[key],
          ]));
          if (touch) await press('#part-dialog-close');
          else await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.getElementById('part-dialog').open);
        }
      }

      assert.deepEqual(resourceUrls.filter(request => request !== url && !/^(data:|blob:)/.test(request)), []);
      assert.deepEqual(errors, []);
      console.log(id, mode, width + '×' + height, layout.parts + ' parts', 'selection, orbit, scrub, reset, audio and offline passed');
    }
  }
} finally {
  try {
    await browser?.close();
  } finally {
    release();
  }
}
