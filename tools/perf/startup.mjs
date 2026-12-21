// Production smoke test. Use npm run build first. Set the same BASE_PATH as the build.
// Independent browser contexts have cold caches. All traffic stays on loopback.
// BUILD_DIR selects the build output directory (default dist). BIKE selects a registered bike ID (default xr650r).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';
import { BIKES, bikeById } from '../../src/bikes/registry.js';

const bike = process.env.BIKE || 'xr650r';
if (!bikeById(bike)) throw new Error(`Unknown BIKE "${bike}". Registered bikes: ${BIKES.map(b=>b.id).join(', ')}`);
const outDir = process.env.BUILD_DIR || 'dist';
const dir = process.argv[2] || 'build/startup';
mkdirSync(dir, {recursive:true});
async function assertExpectedBike(page) {
  const selected = await page.evaluate(() => ({
    model: window.__app.model?.id,
    state: window.__app.state.bikeId,
    name: window.__app.model?.name,
    warnings: window.__report?.warnings || [],
  }));
  assert.equal(selected.model, bike, `Expected loaded model ${bike}, got ${selected.model}`);
  assert.equal(selected.state, bike, `Expected selected bike ${bike}, got ${selected.state}`);
  assert.ok(!/placeholder/i.test(selected.name || ''), `Bike ${bike} loaded placeholder model "${selected.name}"`);
  assert.ok(!selected.warnings.some(w => /build failed/i.test(String(w))), `Bike ${bike} build failed: ${selected.warnings.join(' | ')}`);
  return selected;
}
const release = await acquireChromeSlot();
let server, browser;
try {
  const base = process.env.BASE_PATH || '/';
  server = await preview({base, build:{outDir}, preview:{host:'127.0.0.1',port:0},logLevel:'error'});
  browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:GPU_ARGS});
  const runs = [];
  for (const cpu of [1,4,1,4,1,4]) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
    const gpu = await assertGpu(page);
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3});
    const start = performance.now();
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+base+'?bike='+encodeURIComponent(bike),{timeout:90000});
    await page.waitForFunction(()=>window.__ready,{timeout:90000});
    const garageMs = Math.round(performance.now()-start);
    await assertExpectedBike(page);
    const times = [];
    for (let i=0; i<2; i++) {
      const before = performance.now();
      await page.tap('#modes [data-mode="ride"]');
      await page.waitForFunction(()=>window.__app.rideActive,{timeout:60000});
      const ms = Math.round(performance.now()-before);
      const data = await page.evaluate(()=>{
        const {ride,sound}=window.__app;
        return {prepared:ride.prepared,entry:ride.world.buildTimes,precompile:ride.precompileMs,audio:sound.context?.state};
      });
      times.push({ms,...data});
      assert.ok(data.entry.groundWorker && data.entry.textureWorker);
      assert.equal(data.audio,'running');
      if (i===1) assert.ok(data.prepared);
      await page.evaluate(()=>window.__app.setMode('garage'));
      await page.waitForFunction(()=>!window.__app.rideActive);
    }
    assert.deepEqual(errors,[]);
    runs.push({bike,cpu,gpu,garageMs,times});
    console.log(cpu,garageMs,times.map(t=>t.ms));
    writeFileSync(dir+'/production.json',JSON.stringify(runs,null,2));
    await context.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  release();
}
