// Run with node tools/mobile-bench.mjs [output-dir]. Browser emulation, not a phone GPU.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { BIKES, bikeById } from '../src/bikes/registry.js';

// TOUCH=1 exercises real multi-touch instead of benchmarking. DESKTOP=1
// overrides the visible CPU count for a low-end laptop test. CPU sets slowdown.
// BIKE selects a registered bike ID (default xr650r).
const bike = process.env.BIKE || 'xr650r';
if (!bikeById(bike)) throw new Error(`Unknown BIKE "${bike}". Registered bikes: ${BIKES.map(b=>b.id).join(', ')}`);
const dir = process.argv[2] || 'build/mobile';
mkdirSync(dir, { recursive: true });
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
async function run() {
  const release = await acquireChromeSlot();
  const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  let browser;
  try {
    await server.listen();
    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const gpu = await assertGpu(page);
    const cdp = await page.createCDPSession();
    const cpu = Number(process.env.CPU || 4);
    const phone = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
    const screen = async name => page.screenshot({path: dir + '/' + name + '.jpg',quality:85});
    const desktop = process.env.DESKTOP === '1';
    if (desktop) {
      await cdp.send('Emulation.setHardwareConcurrencyOverride', {hardwareConcurrency:4});
      await page.setViewport({width:1366,height:768});
    } else {
      await page.setViewport(phone);
      await page.setUserAgent('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const bootStart = performance.now();
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?bike=' + encodeURIComponent(bike) + (process.env.QUERY || ''), {timeout:90000});
    await page.waitForFunction(() => window.__ready, {timeout:90000});
    const bootMs = Math.round(performance.now()-bootStart);
    await assertExpectedBike(page);
    await screen('garage');
    if (desktop) assert.equal(await page.evaluate(()=>window.__app.viewer.quality), 'low');
    const touchTest = process.env.TOUCH === '1';
    const wait = fn => page.waitForFunction(fn,{ timeout:30000 });
    const button = action => '.ride-touch [data-action="' + action + '"]';
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
    const point = async (action,id) => page.$eval(button(action), (b,id) => {
      const {x,y,width,height} = b.getBoundingClientRect();
      const cx = x+width/2, cy = y+height/2;
      if(document.elementFromPoint(cx,cy) !== b) throw new Error('Unreachable ' + b.dataset.action);
      return {x:cx, y:cy, id};
    },id);
    if (touchTest) {
      await page.tap('#right-tab');
      await wait(()=>!document.querySelector('#app').classList.contains('right-collapsed'));
      await new Promise(resolve=>setTimeout(resolve,350));
      await screen('engine');
      await page.tap('#right .collapse');
      await page.tap('#modes [data-mode="ride"]');
      await wait(()=>window.__app.rideActive);
      await page.evaluate(()=>{window.casters = window.__app.ride._smallCasters.slice();});
      await screen('entry');
      await page.tap('.thg-menu .list .mi');
      await wait(()=>!document.querySelector('.ride-touch').hidden && window.__app.ride.engine.running);
      await new Promise(resolve=>setTimeout(resolve,700));
      await screen('portrait');
      const gas = await point('throttle',1), left = await point('left',2);
      await touch('touchStart',gas);
      await wait(()=>window.__app.ride.phys.speed > 2);
      await touch('touchStart',gas,left);
      await wait(()=>window.__app.ride.input.state.throttle>.9 && window.__app.ride.input.state.steer<-.25);
      await touch('touchMove',{ ...gas, y:gas.y-42 },left);
      await wait(()=>window.__app.ride.phys.input.pitch<-.8 && window.__app.ride.input.state.throttle>.9);
      await touch('touchMove',{ ...gas, y:gas.y+36 },left);
      await wait(()=>window.__app.ride.phys.input.pitch>.8 && window.__app.ride.input.state.steer<-.25);
      assert.equal(await page.$eval('.ride-touch',el=>el.dataset.shift),'back');
      await screen('lean-back');
      await touch('touchCancel');
      await wait(()=>!window.__app.ride.input.touch.size && !window.__app.ride.input.state.throttle && !window.__app.ride.input.state.pitch);
      await page.setViewport({...phone,width:844,height:390});
      await page.tap(button('gearUp'));
      await wait(()=>window.__app.ride.phys.gear===2);
      await page.tap(button('gearDown'));
      await wait(()=>window.__app.ride.phys.gear===1);
      await touch('touchStart',await point('front',3));
      await wait(()=>window.__app.ride.input.state.frontBrake>.5);
      await touch('touchEnd');
      await wait(()=>window.__app.ride.input.state.frontBrake===0);
      await page.tap(button('camera'));
      await wait(()=>window.__app.ride.cam.mode!=='chase');
      await page.tap(button('respawn'));
      await wait(()=>window.__app.ride.lastRespawn.reason!=='start');
      await page.tap(button('pause'));
      await wait(()=>window.__app.ride.paused && document.querySelector('.ride-touch').hidden);
      await new Promise(resolve=>setTimeout(resolve,300));
      await screen('pause');
      await page.tap('.thg-menu .list .mi');
      await wait(()=>!window.__app.ride.paused && !document.querySelector('.ride-touch').hidden);
      await page.tap(button('pause'));
      await wait(()=>window.__app.ride.paused);
      await page.tap('.thg-menu .row2 .mi:last-child');
      await wait(()=>!window.__app.ride && !document.querySelector('.ride-touch'));
      await screen('landscape');
      assert.ok(await page.evaluate(()=>window.casters.length && window.casters.every(o=>o.castShadow)));
      // A cached build can finish between two animation frames. Cancel at the
      // first actual scheduler yield so the test cannot miss the build.
      const cancelled = await page.evaluate(async () => {
        const app = window.__app;
        const original = scheduler.yield;
        let interrupted = false;
        scheduler.yield = async function () {
          await original.call(this);
          if (!interrupted && app.ride?._building) {
            interrupted = true;
            await app.setMode('garage');
          }
        };
        try {
          await app.setMode('ride');
          return interrupted;
        } finally {
          delete scheduler.yield;
        }
      });
      assert.ok(cancelled, 'Expected a cancellable terrain build');
      assert.ok(await page.evaluate(()=>!window.__app.ride && window.__app.viewer.garage.visible &&
        !window.__app.viewer.scene.getObjectByName('ride-world') && !document.querySelector('.ride-touch')));
      assert.deepEqual(errors,[]);
      console.log('PASS touch drawers, menu, acceleration, steering, cancel, rotation, shifting, braking, camera, reset, pause, resume, garage');
      return;
    }
    const results = { bike, gpu, cpu, bootMs };
    async function measure() {
      return page.evaluate(async () => {
        const { viewer:v, ride } = window.__app;
        const r = v.renderer, info = r.info;
        const samples = [], work = [], calls = [], triangles = [];
        const old = v.frame;
        info.autoReset = false;
        v.frame = function(...args) {
          info.reset();
          const t = performance.now();
          old.apply(this,args);
          work.push(performance.now()-t);
          calls.push(info.render.calls);
          triangles.push(info.render.triangles);
        };
        const tick = () => new Promise(requestAnimationFrame);
        let prev = await tick();
        for (let i=0;i<100;i++) {
          const t = await tick();
          samples.push(t-prev);
          prev = t;
        }
        v.frame = old;
        info.autoReset = true;
        const pct = (a,p=.5) => +a.slice(10).sort((a,b)=>a-b)[Math.floor((a.length-10)*p)].toFixed(2);
        const heavy = [];
        ride?.world.group.traverseVisible(o=>{
          if (!o.isMesh) return;
          const n = (o.geometry.index?.count ?? o.geometry.attributes.position.count)/3 * (o.isInstancedMesh ? o.count : 1);
          if(n>20000) heavy.push([o.name,n]);
        });
        return { build:ride?.world.buildTimes, quality:v.quality, world:ride?.world.quality, pixels:r.domElement.width*r.domElement.height,
          frameMs:pct(samples), p95Ms:pct(samples,.95), mainMs:pct(work), calls:pct(calls), triangles:pct(triangles),
          bike:v.sceneStats(window.__app.model.root), heavy:heavy.sort((a,b)=>b[1]-a[1]).slice(0,12)};
      });
    }
    await page.evaluate(()=> {window.__app.viewer.continuous=true;});
    results.garage = await measure();
    console.log(results.garage);
    results.enterMs = await page.evaluate(async()=>{ const t=performance.now(); await window.__app.setMode('ride'); return Math.round(performance.now()-t); });
    await screen('menu');
    await page.evaluate(()=>window.__app.ride.startMode('free'));
    if (!desktop) await page.setViewport({...phone,width:844,height:390});
    await screen('ride');
    await page.keyboard.down('w');
    results.ride = await measure();
    if (results.garage.quality === 'low') {
      assert.equal(results.ride.world,'low');
      assert.ok(results.ride.calls < 900 && results.ride.triangles < 3000000, `${bike} low render budget`);
    }
    await page.keyboard.up('w');
    await screen('moving');
    console.log(results, errors);
    writeFileSync(dir+'/results.json', JSON.stringify(results,null,2));
    if(errors.length) process.exitCode = 1;
  } finally {
    await browser?.close();
    await server.close();
    release();
  }
}
await run();
