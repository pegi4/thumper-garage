// Fixed-scene Chrome profile. Run with CHROME_SLOTS=1 node tools/perf/ride-frame.mjs.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

const directory = process.argv[2] || 'build/iteration-03/ride-frame';
const quality = process.env.QUALITY || 'low';
const cpu = Number(process.env.CPU || 1);
const probesOnly = process.env.PROBES_ONLY === '1';
const interleave = process.env.INTERLEAVE === '1';
const framesPerBlock = Number(process.env.FRAMES || 12);
const candidates = (process.env.CANDIDATES ?? 'lateTerrain').split(',').filter(Boolean);
const knownCandidates = ['lateTerrain', 'tiles', 'pureGrass', 'skipGrass', 'ranges', 'earlyTrees', 'lateStrict', 'shadowPalette', 'leanPalette', 'cacheTerrain', 'runtimePalette', 'sceneryFar', 'sceneryAll'];
assert.ok(candidates.every(candidate => knownCandidates.includes(candidate)), 'Unknown frame probe');
assert.ok(!interleave || probesOnly, 'Interleaving requires PROBES_ONLY=1, since cachedShadow depends on a warm baseline');
// A production entry build has no dev-only shader probes. Profile the
// unmodified scene and save a PNG with a deterministic camera instead.
const entry = process.env.ENTRY_BUILD;
if (entry) {
  assert.match(entry, /^[a-z0-9-]+$/);
  assert.ok(probesOnly && !candidates.length, 'Entry captures need PROBES_ONLY=1 CANDIDATES=');
  mkdirSync(directory, { recursive: true });
}
const release = await acquireChromeSlot();
const server = entry ? await preview({
  configFile: false, build: { outDir: 'build/ride-entry/' + entry },
  preview: { host: '127.0.0.1', port: 4194 }, logLevel: 'error',
}) : await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;

try {
  if (!entry) await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const gpu = await assertGpu(page);
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });

  const results = [];
  for (const bike of (process.env.BIKES || 'sm610,xr650r').split(',')) {
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${bike}&quality=${quality}&game=free`, { timeout: 90000 });
    await page.waitForFunction(() => window.__ready, { timeout: 90000 });
    assert.equal(await page.evaluate(() => window.__app.model.id), bike);
    if (entry) await page.evaluate(() => window.__app.viewer.stop());
    await page.evaluate(() => window.__app.setMode('ride'));
    if (entry && quality === 'low') assert.ok(await page.evaluate(() => window.__app.ride._shadowBatch.detail.ready));
    assert.equal(await page.evaluate(() => window.__app.rideActive), true);
    for (const section of ['fireroad', 'forest']) {
      const row = await page.evaluate(async (section, candidates, probesOnly, framesPerBlock, interleave, entry) => {
        const { viewer, ride, model } = window.__app;
        viewer.stop();
        viewer._setPixelRatio(viewer.maxPixelRatio);
        const { world } = ride;
        const track = world.getTrack();
        const segment = track.sections.find(s => s.id === section);
        const pose = track.trail.sample(segment.s0 + 35);
        ride._placeBike({ position: { x: pose.x, y: world.height(pose.x, pose.z), z: pose.z }, heading: pose.heading }, 'scenario');
        ride._apply(1 / 60);
        ride.cam.snap();
        ride.cam.update(0, ride._camCtx());
        world._camPos.copy(viewer.camera.position);
        world.update(0, model.root.position);
        ride._viewCut();

        const runtime = ride._shadowBatch;
        const scenery = candidates.some(c => c.startsWith('scenery')) &&
          (await import('/tools/perf/ride-scenery-visibility.mjs')).sceneryVisibility(world, viewer.scene, viewer.camera);
        if (candidates.includes('runtimePalette') && !runtime) throw new Error('Bike shadow batch unavailable');
        const renderer = viewer.renderer;
        const gl = renderer.getContext();
        const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        renderer.info.autoReset = false;
        const casters = [];
        model.root.traverseVisible(object => { if (object.castShadow) casters.push(object); });

        const { bikeShadowPalette } = entry ? {} : await import('/tools/perf/ride-frame-shadow.mjs');
        const palette = candidates.includes('shadowPalette') && bikeShadowPalette(viewer, model, world);
        const leanPalette = candidates.includes('leanPalette') && bikeShadowPalette(viewer, model, world, 1024 * 1024);
        const ground = [world.terrain, world.trailMesh, world.hillMesh, world.creekMesh, world.parkMesh];
        const groundMaterials = ground.map(mesh => mesh.material);
        const groundOrder = ground.map(mesh => mesh.renderOrder);
        const { terrainProbe, grassOnlyGround, terrainTiles, cacheTerrain, terrainDrawRange, LessDepth } = entry ? {} : await import('/tools/perf/ride-frame-ground.mjs');
        const variants = ['plainGround', 'gradGround', 'skipGrass'];
        const shaders = entry ? {} : Object.fromEntries(variants.map(variant =>
          [variant, groundMaterials.map(original => terrainProbe(original, variant))]));
        const grassOnly = entry ? [] : grassOnlyGround(ground, world.groundTex);
        const tiles = !probesOnly && terrainTiles(world.terrain);
        const cache = candidates.includes('cacheTerrain') && cacheTerrain(world.terrain);
        const rangeHooks = candidates.includes('ranges') ? ground.map(mesh => terrainDrawRange(mesh)) : [];
        const baseHooks = ground.map(mesh => mesh.onBeforeRender);
        const baseDepth = groundMaterials.map(material => material.depthFunc);
        const trees = world.group.children.filter(mesh => /^trees-|^rocks$|^grass$/.test(mesh.name));
        const treeOrders = trees.map(mesh => mesh.renderOrder);
        let split = false;
        const setMode = mode => {
          if (runtime) runtime.enabled = !!entry || !!scenery || mode === 'runtimePalette';
          if (scenery) scenery.mode = mode === 'sceneryFar' ? 'far' : mode === 'sceneryAll' ? 'all' : false;
          palette && palette.use(false);
          leanPalette && leanPalette.use(false);
          const useSplit = mode === 'pureGrass';
          tiles && tiles.use(mode === 'tiles');
          cache && cache.use(mode === 'cacheTerrain');
          trees.forEach((mesh, i) => { mesh.renderOrder = mode === 'earlyTrees' ? -1 : treeOrders[i]; });
          for (const [i, mesh] of ground.entries()) {
            // Opaque obstacles and the raised ribbons populate depth before
            // the coarse terrain. Keep the existing opaque/transparent passes.
            mesh.renderOrder = ['lateTerrain', 'lateStrict'].includes(mode) ? (mesh === world.terrain ? 21 : 20) : groundOrder[i];
            groundMaterials[i].depthFunc = mode === 'lateStrict' ? LessDepth : baseDepth[i];
            if (rangeHooks.length) {
              mesh.onBeforeRender = mode === 'ranges' ? (renderer, scene, camera) => rangeHooks[i](camera) : baseHooks[i];
              if (mode !== 'ranges') mesh.geometry.setDrawRange(0, Infinity);
            }
          }
          if (split !== useSplit) for (const entry of grassOnly) entry.use(useSplit);
          split = useSplit;
          for (const object of casters) object.castShadow = mode !== 'noBikeShadow';
          if (mode === 'shadowPalette') palette.use(true);
          if (mode === 'leanPalette') leanPalette.use(true);
          if (!useSplit) for (const [i, mesh] of ground.entries()) mesh.material = (shaders[mode] ?? groundMaterials)[i];
          renderer.shadowMap.autoUpdate = mode !== 'cachedShadow';
          renderer.shadowMap.needsUpdate = mode !== 'cachedShadow';
        };

        const capture = mode => {
          setMode(mode);
          viewer.render();
          const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          return pixels;
        };
        const difference = (first, second) => {
          let pixels = 0, maximum = 0, overOne = 0;
          for (let i = 0; i < first.length; i += 4) {
            const delta = Math.max(...[0, 1, 2, 3].map(channel => Math.abs(first[i + channel] - second[i + channel])));
            pixels += delta > 0;
            overOne += delta > 1;
            maximum = Math.max(maximum, delta);
          }
          return { pixels, maximum, overOne };
        };
        const base = capture('base');
        const png = entry && renderer.domElement.toDataURL();
        const comparisons = { repeat: difference(base, capture('base')) };
        // Isolate texture storage from timing-sensitive bike and scenery
        // changes between page loads. Keep every other object and uniform.
        let fullMaskPng;
        if (entry && world.holeMask.tex.image.width !== 2048) {
          const uniform = renderer.properties.get(world.terrain.material).uniforms.tHole;
          const packed = uniform.value, { data, width } = packed.image;
          const pixels = new Uint8Array(2048 * 2048);
          for (let tile = 0; tile < 1024; tile++) {
            const code = data[tile], page = code - 1;
            const source = (2 + (page >> 4) * 66) * width + (page % 16) * 66 + 1;
            const dest = (tile >> 5) * 64 * 2048 + (tile % 32) * 64;
            for (let y = 0; y < 64; y++) {
              const offset = dest + y * 2048;
              if (code === 0 || code === 255) pixels.fill(code, offset, offset + 64);
              else pixels.set(data.subarray(source + y * width, source + y * width + 64), offset);
            }
          }
          const full = new packed.constructor(pixels, 2048, 2048, packed.format);
          full.minFilter = packed.minFilter;
          full.magFilter = packed.magFilter;
          full.needsUpdate = true;
          uniform.value = full;
          comparisons.fullMask = difference(base, capture('base'));
          fullMaskPng = renderer.domElement.toDataURL();
          uniform.value = packed;
          full.dispose();
        }
        if (!probesOnly) {
          const gradient = capture('gradGround');
          const candidate = capture('skipGrass');
          Object.assign(comparisons, {
            gradient: difference(base, gradient),
            candidate: difference(base, candidate),
            skipped: difference(gradient, candidate),
            pureGrass: difference(base, capture('pureGrass')),
            tiles: difference(base, capture('tiles')),
            lateTerrain: difference(base, capture('lateTerrain')),
          });
        }
        for (const mode of candidates) comparisons[mode] ??= difference(base, capture(mode));

        // A warm baseline always precedes cachedShadow, even in reverse order.
        const tick = () => new Promise(requestAnimationFrame);
        const warm = mode => {
          setMode('base');
          viewer.render();
          setMode(mode);
          for (let i = 0; i < 4; i++) viewer.render();
          gl.finish();
        };
        const frame = async mode => {
          await tick();
          if (mode) setMode(mode);
          renderer.info.reset();
          const query = timer && gl.createQuery();
          if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          const start = performance.now();
          viewer.render();
          const cpu = performance.now() - start;
          if (query) gl.endQuery(timer.TIME_ELAPSED_EXT);
          gl.finish();
          return { cpu, wall: performance.now() - start, query,
            calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
        };
        const finish = frames => {
          const disjoint = timer && gl.getParameter(timer.GPU_DISJOINT_EXT);
          return frames.map(({ query, ...frame }) => {
            const gpu = query && !disjoint && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)
              ? gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6 : null;
            if (query) gl.deleteQuery(query);
            return { ...frame, gpu };
          });
        };
        const modes = probesOnly ? ['base', ...candidates] : ['base', 'noBikeShadow', 'cachedShadow', 'plainGround', ...candidates];
        const samples = {};
        if (interleave) {
          for (const mode of modes) warm(mode);
          for (let block = 0; block < 2; block++) {
            const raw = Object.fromEntries(modes.map(mode => [mode, []]));
            for (let i = 0; i < framesPerBlock; i++) {
              const order = (i + block) % 2 ? modes.toReversed() : modes;
              for (const mode of order) raw[mode].push(await frame(mode));
            }
            await tick();
            for (const mode of modes) (samples[mode] ??= []).push(finish(raw[mode]));
          }
        } else {
          for (const mode of [...modes, ...modes.toReversed()]) {
            warm(mode);
            const raw = [];
            for (let i = 0; i < framesPerBlock; i++) raw.push(await frame());
            await tick();
            (samples[mode] ??= []).push(finish(raw));
          }
        }

        // One frame with per-object submissions yields the work inventory without
        // adding instrumentation overhead to the timing runs.
        setMode('base');
        if (world.sun.shadow.map === null) viewer.render();
        const direct = renderer.renderBufferDirect;
        const inventory = {};
        renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
          const shadow = camera === world.sun.shadow.camera;
          const name = model.root.getObjectById(object.id) ? 'bike' : object.name || '(unnamed)';
          const key = `${shadow ? 'shadow' : 'visible'} / ${name}`;
          const entry = inventory[key] ??= { draws: 0, triangles: 0 };
          entry.draws++;
          entry.triangles += Math.min(group?.count ?? Infinity, geometry.drawRange.count,
            geometry.index?.count ?? geometry.attributes.position.count) / 3 * (object.isInstancedMesh ? object.count : 1);
          return direct.call(this, camera, scene, geometry, material, object, group);
        };
        try { viewer.render(); } finally { renderer.renderBufferDirect = direct; }
        tiles && tiles.dispose();
        scenery && scenery.dispose();
        cache && cache.dispose();
        palette && palette.dispose();
        leanPalette && leanPalette.dispose();
        for (const entry of grassOnly) entry.dispose();
        for (const material of Object.values(shaders).flat()) material.dispose();
        renderer.info.autoReset = true;
        return { section, png, fullMaskPng, programs: renderer.info.programs.length, x: pose.x, z: pose.z, countBikeCasters: casters.length, timer: !!timer,
          pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight], inventory, samples, comparisons, shadowPalette: palette && palette.stats, leanPalette: leanPalette && leanPalette.stats, groundSplit: grassOnly.map(({ mixedTriangles, pureTriangles }) => ({ mixedTriangles, pureTriangles })) };
      }, section, candidates, probesOnly, framesPerBlock, interleave, entry);
      if (entry) {
        writeFileSync(`${directory}/${bike}-${quality}-${section}-${entry}.png`, Buffer.from(row.png.split(',')[1], 'base64'));
        delete row.png;
        if (row.fullMaskPng) {
          writeFileSync(`${directory}/${bike}-${quality}-${section}-full-mask.png`, Buffer.from(row.fullMaskPng.split(',')[1], 'base64'));
          delete row.fullMaskPng;
        }
      }
      assert.equal(row.comparisons.repeat.pixels, 0, 'Baseline reads must be deterministic');
      for (const mode of ['runtimePalette', 'sceneryFar', 'sceneryAll']) {
        if (row.comparisons[mode]) assert.equal(row.comparisons[mode].pixels, 0, mode + ' changed the image');
      }
      results.push({ bike, ...row });
      const median = values => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
      console.log(bike, section, row.comparisons, Object.fromEntries(Object.entries(row.samples).map(([mode, runs]) => [
        mode,
        runs.map(frames => Object.fromEntries(['cpu','wall','gpu','calls','triangles'].map(key =>
          [key, frames[0][key] === null ? null : +median(frames.map(frame => frame[key])).toFixed(3)]))),
      ])));
    }
  }
  mkdirSync(directory, { recursive: true });
  writeFileSync(`${directory}/${quality}-cpu${cpu}${entry ? "-" + entry : ""}.json`, JSON.stringify({ gpu, quality, cpu, candidates, framesPerBlock, interleave, results }, null, 2));
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
  release();
}
