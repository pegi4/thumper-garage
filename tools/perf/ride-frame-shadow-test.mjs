import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';
import { BIKES } from '../../src/bikes/registry.js';

const directory = process.argv[2] || 'build/iteration-04/terrain/shadow-lifecycle';
const release = await acquireChromeSlot();
const server = await createServer({ cacheDir: 'build/.vite-ride-detail', logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;

try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  const results = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const gpu = await assertGpu(page);
  const bikes = process.argv.includes('--fleet') ? BIKES.map(b => b.id) : ['sm610', 'xr650r'];
  for (const bike of bikes) {
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${bike}&quality=low&game=free`, { timeout: 90000 });
    await page.waitForFunction(() => window.__ready, { timeout: 90000 });
    assert.equal(await page.evaluate(() => window.__app.model.id), bike);
    const row = await page.evaluate(async () => {
      const app = window.__app;
      const { viewer, model } = app;
      const { renderer } = viewer;
      const gl = renderer.getContext();
      const originalShadowRender = renderer.shadowMap.render;
      const samples = [];
      const assert = (condition, message) => { if (!condition) throw new Error(message); };
      const time = performance.now();

      for (let cycle = 0; cycle < 2; cycle++) {
        const start = performance.now();
        await app.setMode('ride');
        const entryMs = performance.now() - start;
        const { ride } = app;
        assert(app.rideActive && ride._shadowBatch, 'Low Ride should enable the shadow batch');
        viewer.stop();
        viewer._setPixelRatio(viewer.maxPixelRatio);
        const { world } = ride;
        const { camera } = world.sun.shadow;
        const proxies = model.root.children.filter(o => o.name === 'bike-shadow-batch');
        assert(proxies.length > 0, 'Expected shadow-only meshes');
        let disposals = 0;
        for (const mesh of proxies) {
          for (const resource of [mesh.geometry, mesh.material, mesh.customDepthMaterial]) {
            resource.addEventListener('dispose', () => disposals++);
          }
        }
        const originalDraw = renderer.renderBufferDirect;
        const capture = enabled => {
          ride._shadowBatch.enabled = enabled;
          const casters = new Set();
          renderer.renderBufferDirect = function (cam, scene, geometry, material, object, group) {
            if (cam === camera && model.root.getObjectById(object.id)) casters.add(object.id);
            return originalDraw.call(this, cam, scene, geometry, material, object, group);
          };
          try { viewer.render(); } finally { renderer.renderBufferDirect = originalDraw; }
          const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          assert(camera.layers.mask === 1 && proxies.every(mesh => !mesh.visible), 'Render should restore shadow state');
          return { casters, pixels };
        };
        const compare = label => {
          const base = capture(false);
          const batch = capture(true);
          let changedPixels = 0;
          for (let i = 0; i < base.pixels.length; i += 4) {
            if (base.pixels[i] !== batch.pixels[i] || base.pixels[i + 1] !== batch.pixels[i + 1] ||
                base.pixels[i + 2] !== batch.pixels[i + 2] || base.pixels[i + 3] !== batch.pixels[i + 3]) changedPixels++;
          }
          assert(changedPixels === 0, label + ' changed ' + changedPixels + ' pixels');
          assert(batch.casters.size < base.casters.size, label + ' expected fewer bike shadow draws');
          samples.push({ cycle, label, baseCasters: base.casters.size, batchCasters: batch.casters.size });
          for (const id of base.casters) assert(model.root.getObjectById(id).castShadow, 'Source flag not restored');
          return { base, batch };
        };

        const track = world.getTrack();
        const section = track.sections.find(s => s.id === (cycle ? 'forest' : 'fireroad'));
        const pose = track.trail.sample(section.s0 + 49);
        ride._placeBike({ position: { x: pose.x, y: world.height(pose.x, pose.z), z: pose.z }, heading: pose.heading }, 'scenario');
        ride._apply(1 / 60);
        ride.cam.snap();
        ride.cam.update(0, ride._camCtx());
        world._camPos.copy(viewer.camera.position);
        world.update(0, model.root.position);
        ride._viewCut();
        const moving = [
          { steer: 0.19, frontTravel: 0.064, rearTravel: 0.11, gear: 2, frontWheelAngle: 1.1, rearWheelAngle: 2.8 },
          { steer: -0.22, frontTravel: 0.13, rearTravel: 0.04, gear: 4, frontWheelAngle: 5.3, rearWheelAngle: 4.1 },
        ];
        for (const state of moving) {
          state.frontTravel = Math.min(state.frontTravel, model.geometry.frontTravel);
          state.rearTravel = Math.min(state.rearTravel, model.geometry.rearTravel);
          state.gear = Math.min(state.gear, ride.specs.transmission.gears);
          model.pose({ ...ride._pose, ...state, frontBrake: 0.4, throttle: 0.2, clutch: 0.3 });
          compare('gear ' + state.gear);
        }

        const { base, batch } = compare('test source');
        const original = model.root.getObjectById([...base.casters].find(id => !batch.casters.has(id)));
        const visibility = original.visible;
        original.visible = false;
        compare('hidden source');
        original.visible = visibility;
        original.scale.x *= -1;
        const mirrored = compare('mirrored source');
        assert(mirrored.batch.casters.has(original.id), 'Mirrored source must use the ordinary shadow pass');
        original.scale.x *= -1;
        original.geometry.attributes.position.needsUpdate = true;
        const invalid = compare('changed position version');
        assert(invalid.batch.casters.has(original.id), 'Edited position buffer must use the ordinary shadow pass');
        await app.setMode('garage');
        assert(!app.rideActive && renderer.shadowMap.render === originalShadowRender, 'Garage shadow renderer not restored');
        assert(proxies.every(mesh => !mesh.parent) && disposals === proxies.length * 3, 'Shadow batch resources not released');
        samples.push({ cycle, entryMs, disposedResources: disposals, bytes: proxies.reduce((sum, mesh) =>
          sum + mesh.geometry.index.array.byteLength + Object.values(mesh.geometry.attributes)
            .reduce((attributeBytes, attribute) => attributeBytes + attribute.array.byteLength, 0), 0) });
      }
      return { samples, elapsedMs: performance.now() - time };
    });
    results.push({ bike, ...row });
    console.log(bike, row.samples);
  }
  assert.deepEqual(errors, []);
  mkdirSync(directory, { recursive: true });
  writeFileSync(`${directory}/results.json`, JSON.stringify({ gpu, results }, null, 2));
} finally {
  await browser?.close();
  await server.close();
  release();
}
