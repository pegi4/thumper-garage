// Fixed-pose, interleaved full scene. Count only the model subtree (including
// the rider and the sun pass) separately from the cost of the whole frame.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';
import { BIKES } from '../../src/bikes/registry.js';

const dir = process.argv[2] || 'build/lod';
const bikes = process.argv.slice(3);
const cpu = Number(process.env.CPU || 4);
const frames = Number(process.env.FRAMES || 12);
const release = await acquireChromeSlot();
// Remove the one scheduling call for the baseline entry. Leave the app's
// original batching, sun palette and warm-up intact on both sides.
const gate = {
  name: 'lod-entry-baseline',
  transform(code, id) {
    if (id.endsWith('/sim/ride-shadow.js')) return code.replace('detail: prepareRideDetail(',
      'detail: globalThis.skipDetail ? null : prepareRideDetail(');
  },
};
const server = await createServer({ cacheDir: 'build/.vite-ride-detail', logLevel:'error', plugins:[gate], server:{ host:'127.0.0.1', port:0, hmr:false } });
let browser;
try {
  mkdirSync(dir, {recursive:true});
  await server.listen();
  browser = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome',args:GPU_ARGS });
  const page = await browser.newPage();
  const gpu = await assertGpu(page);
  const errors = [];
  page.on('pageerror', e => {console.error(e);errors.push(String(e));});
  page.on('console', m => { if (m.type()==='error') {console.error(m.text());errors.push(m.text());} });
  await page.setViewport({width:844,height:390,deviceScaleFactor:3,isMobile:true,hasTouch:true});
  const cdp = await page.createCDPSession();
  const throttle = rate => cdp.send('Emulation.setCPUThrottlingRate',{rate});
  const ids = bikes.length ? bikes : BIKES.map(b => b.id);
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${ids[0]}&quality=low&game=free`);
  await page.waitForFunction(()=>window.__ready,{timeout:60000});
  await page.evaluate(async () => {
    window.skipDetail = true;
    await window.__app.setMode('ride');
    await window.__app.setMode('garage');
  });
  for (const id of ids) {
    await page.evaluate(async id=>{
      const app = window.__app;
      if (app.model.id !== id) await app.switchBike(id);
      if (app.model.id !== id) throw Error(id);
      app.viewer.stop();
    },id);
    await throttle(cpu);
    const baseline = () => page.evaluate(async () => {
      const app = window.__app;
      window.skipDetail = true;
      const t = performance.now();
      await app.setMode('ride');
      const ms = performance.now()-t;
      if (!app.rideActive || app.ride._shadowBatch.detail) throw Error('Invalid baseline');
      await app.setMode('garage');
      return ms;
    });
    let baseEntry = ids.indexOf(id)%2 ? null : await baseline();
    const result = await page.evaluate(async frames=>{
      window.skipDetail = false;
      const app = window.__app;
      const {viewer:v,model} = app;
      const r = v.renderer, gl = r.getContext();
      const start = performance.now();
      await app.setMode('ride');
      const entry = performance.now()-start;
      const ride = app.ride, detail = ride._shadowBatch.detail;
      v.stop();
      v._setPixelRatio(v.maxPixelRatio);
      if (!await detail?.ready) throw Error('LOD unavailable');
      const ready = performance.now()-start;
      const world = ride.world;
      const track = world.getTrack();
      const bytes = geometry => geometry.index.array.byteLength + Object.values(geometry.attributes).reduce((s,a)=>s+a.array.byteLength,0);
      const allocated = detail.batches.reduce((s,b)=>s+bytes(b.mesh.geometry),0);
      const arrays = new Set();
      model.root.traverse(o=>{
        if (!o.geometry || o.name==='ride-pivot') return;
        for (const a of Object.values(o.geometry.attributes)) arrays.add(a.array.buffer);
        if (o.geometry.index) arrays.add(o.geometry.index.array.buffer);
      });
      const baseBytes = [...arrays].reduce((n,a)=>n+a.byteLength,0);
      const modelObjects = new Set();
      model.root.traverse(o=>modelObjects.add(o));
      const rows = [];
      const draw = r.renderBufferDirect;
      const tick = ()=>new Promise(requestAnimationFrame);
      const frame = mode=>{
        detail.enabled = mode;
        r.info.reset();
        r.shadowMap.needsUpdate = true;
        const t = performance.now();
        v.render();
        const ms = performance.now()-t;
        gl.finish();
        return ms;
      };
      const capture = mode=>{
        const programs = new Set(), materials = new Set(), rest = {};
        let calls = 0, shadow = 0, triangles = 0;
        r.renderBufferDirect = function(cam,scene,geo,mat,o,group){
          const n = r.info.render.triangles;
          draw.call(this,cam,scene,geo,mat,o,group);
          if (!modelObjects.has(o)) return;
          calls++;
          if (cam === world.sun.shadow.camera) shadow++;
          triangles += r.info.render.triangles-n;
          programs.add(r.properties.get(mat).currentProgram);
          materials.add(mat);
          if (o.name!=='ride-pivot') {
            const name = o.userData.partId || o.name;
            rest[name]=(rest[name]||0)+1;
          }
        };
        try {frame(mode);} finally {r.renderBufferDirect=draw;}
        const pixels = new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return {calls,shadow,triangles,programs:programs.size,materials:materials.size,rest,
          totalCalls:r.info.render.calls,totalTriangles:r.info.render.triangles,
          textureCount:r.info.memory.textures,pixels,image:r.domElement.toDataURL()};
      };
      for (const section of ['fireroad','forest']) {
        const pose = track.trail.sample(track.sections.find(s=>s.id===section).s0+35);
        ride._placeBike({position:{x:pose.x,y:world.height(pose.x,pose.z),z:pose.z},heading:pose.heading},'scenario');
        ride._apply(1/60);
        ride.cam.snap();
        ride.cam.update(0,ride._camCtx());
        world._camPos.copy(v.camera.position);
        world.update(0,model.root.position);
        ride._viewCut();
        for (let i=0;i<3;i++) {frame(false);frame(true);}
        const before = capture(false), after = capture(true);
        if (!detail.active) throw Error('Near camera in '+section);
        let changed=0,over8=0,max=0,error=0;
        for (let i=0;i<before.pixels.length;i+=4) {
          let d=0;
          for(let j=i;j<i+3;j++) d=Math.max(d,Math.abs(before.pixels[j]-after.pixels[j]));
          if(d) changed++;
          if(d>8) over8++;
          max=Math.max(max,d);
          error+=d;
        }
        delete before.pixels;
        delete after.pixels;
        delete before.rest;
        const samples=[[],[]];
        for(let i=0;i<frames;i++) {
          for(const mode of [i%2,1-i%2]) {
            await tick();
            samples[mode].push(frame(!!mode));
          }
        }
        for(const [i,row] of [before,after].entries()){
          row.samples=samples[i];
          row.ms=Number(samples[i].slice().sort((a,b)=>a-b)[Math.floor(frames/2)].toFixed(2));
        }
        rows.push({section,before,after,changed,over8,max,error});
      }
      await app.setMode('garage');
      return {entry,ready,allocated,baseBytes,rows};
    },frames);
    result.baseEntry = baseEntry ?? await baseline();
    await throttle(1);
    for(const row of result.rows){
      const {section,before:a,after:b,changed,over8,max,error}=row;
      assert.equal(a.textureCount,b.textureCount);
      console.log(id,section,a.calls,b.calls,b.shadow,a.triangles,b.triangles,a.ms,b.ms,changed,over8,max,error);
      for(const mode of ['before','after']){
        writeFileSync(`${dir}/${id}-${section}-${mode}.png`,Buffer.from(row[mode].image.split(',')[1],'base64'));
        delete row[mode].image;
      }
    }
    writeFileSync(`${dir}/${id}.json`,JSON.stringify({id,cpu,gpu,...result},null,2));
    assert.deepEqual(errors,[]);
    for (const {before,after} of result.rows) {
      assert.ok(after.calls <= 60, id+' drew '+after.calls);
      assert.ok(after.triangles < before.triangles);
    }
  }
} finally {
  await browser?.close();
  await server.close();
  release();
}
