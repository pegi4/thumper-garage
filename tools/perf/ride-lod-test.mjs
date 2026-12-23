import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

const release = await acquireChromeSlot();
const server = await createServer({ cacheDir: 'build/.vite-ride-detail',logLevel:'error', server:{host:'127.0.0.1',port:0,hmr:false}});
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:GPU_ARGS});
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  await assertGpu(page);
  await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:3});
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?bike=vit401g2&quality=low&game=free');
  await page.waitForFunction(()=>window.__ready,{timeout:60000});
  const rows = await page.evaluate(async () => {
    const app = window.__app;
    const { viewer, model, config } = app;
    const { renderer, scene } = viewer;
    const gl = renderer.getContext();
    viewer.stop();
    const check = (v, msg) => { if (!v) throw Error(msg); };
    const read = () => {
      renderer.shadowMap.needsUpdate = true;
      viewer.render();
      const p = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,p);
      return p;
    };
    const {updateRideBatches} = await import('/src/sim/ride-detail.js');
    const before = scene.onBeforeRender, after = scene.onAfterRender;
    const rows = [];
    const rim = config.options.rims.find(o=>o.id!=='oem').id;
    config.setConfig({rims:rim});
    check(config.config.rims===rim, 'Rim option missing');
    const code = config.encode();
    for (let cycle=0; cycle<5; cycle++) {
      const flags = new Map();
      model.root.traverse(o=>flags.set(o,[o.parent,o.visible,o.layers.mask,o.matrixAutoUpdate,o.castShadow,o.material]));
      await app.setMode('ride');
      const ride = app.ride;
      const detail = ride._shadowBatch.detail;
      check(await detail.ready, 'No detail worker');
      const live = new Set();
      for (const {mesh} of detail.batches) {
        for (const item of [mesh.material,mesh.geometry,mesh.customDepthMaterial].filter(Boolean)) {
          live.add(item);
          item.addEventListener('dispose',()=>live.delete(item));
        }
      }
      const compare = () => {
        detail.enabled = false;
        const a = read();
        detail.enabled = true;
        const b = read();
        let changed = 0, over8 = 0, error = 0;
        for (let i=0;i<a.length;i+=4) {
          const d = Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
          if (d) changed++;
          if (d>8) over8++;
          error+=d;
        }
        return {changed,over8,error};
      };
      ride.cam.setMode('chase');
      ride.cam.snap();
      ride.cam.update(0,ride._camCtx());
      read();
      check(detail.active,'Missing chase LOD');
      const fixed = [...flags.keys()].find(o=>o.isMesh && flags.get(o)[3] && !o.matrixAutoUpdate && !o.layers.mask);
      check(fixed, 'Expected frozen leaf');
      model.pose({steer:.25,frontTravel:.05,rearTravel:.05,throttle:.6,frontBrake:.3,clutch:1,
        gear:2,shiftPedal:1,crankAngle:2,frontWheelAngle:2,rearWheelAngle:3});
      updateRideBatches(ride._batches);
      read();
      const pose = compare();
      check(pose.over8 < 400 && pose.error < 15000,'Posed mismatch '+JSON.stringify(pose));
      ride.cam.setMode('helmet');
      ride.rider.setFirstPerson(true);
      ride.cam.snap();
      ride.cam.update(0,ride._camCtx());
      const helmet = compare();
      check(!detail.active && helmet.changed===0, 'Helmet detail mismatch');
      ride.cam.setMode('chase');
      ride.rider.setFirstPerson(false);
      ride.cam.snap();
      ride.cam.update(0,ride._camCtx());
      read();
      check(detail.active, 'Failed to resume chase');
      const mirror = [...flags.keys()].find(o=>o!==fixed && o.isMesh && flags.get(o)[3] && !o.matrixAutoUpdate && !o.layers.mask);
      check(mirror, 'Expected another frozen leaf');
      mirror.scale.x *= -1;
      read();
      check(mirror.matrixAutoUpdate && mirror.layers.mask===flags.get(mirror)[2], 'Mirrored source not restored');
      mirror.scale.x *= -1;
      fixed.geometry.attributes.position.needsUpdate = true;
      read();
      check(fixed.layers.mask===flags.get(fixed)[2], 'Edited source not restored');
      await app.setMode('garage');
      check(live.size===0 && detail.batches.length===0,'Undisposed ride resources');
      check(config.encode()===code,'Configuration changed');
      check(scene.onBeforeRender===before && scene.onAfterRender===after, 'Scene hooks leaked');
      let n=0;
      model.root.traverse(o=>{
        n++;
        const [parent,visible,mask,auto,cast,mat]=flags.get(o);
        check(o.parent===parent && o.visible===visible && o.layers.mask===mask &&
          o.matrixAutoUpdate===auto && o.castShadow===cast && o.material===mat, 'Garage changed '+o.name);
      });
      check(n===flags.size,'Lost objects');
      viewer.render();
      rows.push({cycle,...pose,...renderer.info.memory,programs:renderer.info.programs.length});
    }
    await app.setMode('ride');
    const pending = app.ride._shadowBatch.detail;
    await app.setMode('garage');
    check(!await pending.ready && scene.onBeforeRender===before && scene.onAfterRender===after, 'Pending job survived');
    return rows;
  });
  console.table(rows);
  for(const metric of ['geometries','textures','programs']) assert.equal(new Set(rows.map(r=>r[metric])).size,1,metric);
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
  release();
}
