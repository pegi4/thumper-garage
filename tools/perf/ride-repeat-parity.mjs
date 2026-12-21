import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

const release = await acquireChromeSlot();
const server = await createServer({
  root: process.env.ROOT || '.',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const gpu = await assertGpu(page);
  for (const quality of ['low', 'high']) {
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=tomos_apn6&game=free&quality=${quality}`);
    await page.waitForFunction(() => window.__ready, { timeout: 90000 });
    const result = await page.evaluate(async () => {
      const app = window.__app;
      const { World } = await import('/src/sim/world.js');
      const { restoreScenery } = await import('/src/sim/scenery-buffers.js');
      const viewer = app.viewer;
      const renderer = viewer.renderer;
      const gl = renderer.getContext();
      const require = (condition, message) => { if (!condition) throw new Error(message); };
      const equal = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
      const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const memory = () => JSON.stringify(renderer.info.memory);

      await app.setMode('ride');
      viewer.stop();
      const { ride } = app;
      const { world } = ride;
      const scenery = ride._rideBuffers.ground.data.scenery;
      require(scenery.furniture?.meshes.length > 0, 'Expected prepared furniture');
      const fallback = new World({ seed: world.seed, quality: world.quality });
      restoreScenery(fallback, scenery);
      fallback.misc = world.misc;
      fallback._buildFurniture();
      fallback.misc = null; // borrowed textures belong to the live world
      fallback.setTimingText('1:36.8', 'PARITY TEST');
      world.setTimingText('1:36.8', 'PARITY TEST');
      fallback.setCheckpointState(1, 'next');
      world.setCheckpointState(1, 'next');
      const furniture = fallback.group.children.slice();
      const names = new Set(furniture.map(mesh => mesh.name));
      const live = world.group.children.filter(mesh => names.has(mesh.name));
      require(equal(furniture.map(o => o.name), live.map(o => o.name)), 'Furniture draw order changed');
      for (let i = 0; i < live.length; i++) {
        const a = live[i], b = furniture[i];
        require(a.castShadow === b.castShadow && a.receiveShadow === b.receiveShadow, a.name + ' shadow flags');
        require(equal(a.position.toArray(), b.position.toArray()), a.name + ' position');
        require(equal(a.rotation.toArray(), b.rotation.toArray()), a.name + ' orientation');
        require(equal(Object.keys(a.geometry.attributes), Object.keys(b.geometry.attributes)), a.name + ' attributes');
        for (const key of Object.keys(a.geometry.attributes)) {
          require(equal(a.geometry.attributes[key].array, b.geometry.attributes[key].array), a.name + ' ' + key);
        }
        if (a.geometry.index) require(equal(a.geometry.index.array, b.geometry.index.array), a.name + ' indices');
        if (a.isInstancedMesh) require(equal(a.instanceMatrix.array, b.instanceMatrix.array), a.name + ' instances');
      }
      require(JSON.stringify(world.props().slice(0, fallback.props().length)) === JSON.stringify(fallback.props()), 'Course collisions changed');

      const bytes = scenery.furniture.meshes.reduce((sum, mesh) => sum + (mesh.matrices?.byteLength || 0) +
        (mesh.geometry.index?.byteLength || 0) + mesh.geometry.attributes.reduce((total, a) => total + a.array.byteLength, 0), 0);
      const capture = () => {
        viewer.render();
        const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
      };
      const positions = [0, world.track.checkpoints[1].s - 12, world.track.checkpoints[2].s - 12];
      for (const distance of positions) {
        const pose = world.trail.sample(world.track.intS(distance));
        ride._placeBike({ position: { x: pose.x, y: world.height(pose.x, pose.z), z: pose.z }, heading: pose.heading }, 'parity');
        ride._apply(0);
        ride.cam.snap();
        ride.cam.update(0, ride._camCtx());
        world._camPos.copy(viewer.camera.position);
        world.update(0, ride.model.root.position);
        ride._viewCut();
        const expected = capture();
        live.forEach(mesh => { mesh.visible = false; });
        world.group.add(...furniture);
        require(equal(expected, capture()), 'Framebuffer changed at trail distance ' + distance);
        fallback.group.add(...furniture);
        live.forEach(mesh => { mesh.visible = true; });
      }
      fallback.dispose();
      const id = world._baleFx.items.keys().next().value;
      const { first } = world._baleFx.items.get(id);
      const matrix = world._baleFx.im.instanceMatrix.array.slice(first * 16, (first + 1) * 16);
      require(world.breakProp(id, { vx: 4, vn: 4, nx: 1 }), 'Bale did not break');
      world.update(1 / 60, ride.model.root.position);
      require(!equal(matrix, world._baleFx.im.instanceMatrix.array.subarray(first * 16, (first + 1) * 16)), 'Bale did not animate');
      await app.setMode('garage');
      viewer.start();
      await nextFrame();
      await nextFrame();
      const garage = memory();

      await app.setMode('ride');
      require(app.ride.prepared, 'Repeat Ride did not reuse prepared buffers');
      const reset = app.ride.world;
      require(!reset.props()[id].broken && equal(matrix, reset._baleFx.im.instanceMatrix.array.subarray(first * 16, (first + 1) * 16)), 'New Ride inherited bale damage');
      await app.setMode('garage');
      await nextFrame();
      await nextFrame();
      const originalBuild = World.prototype.buildStages;
      let entered, resume;
      const pending = new Promise(resolve => { entered = resolve; });
      const block = new Promise(resolve => { resume = resolve; });
      World.prototype.buildStages = function* (...args) {
        entered();
        yield block;
        yield* originalBuild.apply(this, args);
      };
      const cancelled = app.setMode('ride');
      await pending;
      const abandoned = app.ride;
      try { await app.setMode('garage'); }
      finally { World.prototype.buildStages = originalBuild; resume(); }
      await cancelled;
      require(!app.rideActive && !abandoned.world.group.parent, 'Cancelled build attached to the scene');

      await nextFrame();
      await nextFrame();
      require(garage === memory(), 'Ride furniture graphics resources grew across returns');
      return { bytes, exactScenes: positions.length, garage: JSON.parse(garage), baleCount: reset.baleCount };
    });
    console.log(quality, gpu, result);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
  release();
}
