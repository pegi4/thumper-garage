// Regenerate the picker artwork from the garage. Inspect all renders and the
// publication hashes together before committing. Run from the repository root.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { BIKES } from '../src/bikes/registry.js';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const release = await acquireChromeSlot();
let server, browser;
try {
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const base = 'http://127.0.0.1:' + server.httpServer.address().port;
  const hashes = {};
  mkdirSync('public/bikes', { recursive: true });
  for (const { id } of BIKES) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 640 });
    await page.goto(base + '/?shot=1&preload=0&lens=0&exposure=1.36&bike=' + id);
    await page.waitForFunction(() => window.__ready, { timeout: 60000 });
    const data = await page.evaluate(id => {
      const { viewer: v, model } = window.__app;
      if (model.id !== id) throw Error('Expected ' + id);
      v.setSafeInsets({ top: 0, bottom: 0, left: 0, right: 0 });
      const dir = v.camera.position.clone().set(0.52, 0.16, 1).normalize();
      v.fitPoints(v.bikePoints(), { dir, fill: 0.89, fov: 23, instant: true });
      // Keep dark paint and tyres distinct from the charcoal background.
      v.dome.material.uniforms.cLow.value.setHex(0x424957);
      v.dome.material.uniforms.glowCol.value.multiplyScalar(2);
      v.rimLights[0].intensity *= 1.4;
      v.requestShadowUpdate();
      v.render();
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 320;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(v.renderer.domElement, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.87);
    }, id);
    assert.ok(data.startsWith('data:image/webp;base64,'));
    const bytes = Buffer.from(data.split(',')[1], 'base64');
    writeFileSync('public/bikes/' + id + '.webp', bytes);
    hashes[id] = createHash('sha256').update(bytes).digest('hex');
    console.log(id, bytes.length);
    await page.close();
  }
  writeFileSync('tools/bike-preview-hashes.json', JSON.stringify(hashes, null, 2) + '\n');
} finally {
  await browser?.close();
  await server?.close();
  release();
}
