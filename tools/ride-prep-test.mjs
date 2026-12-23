// Confirm that prepared and direct entry create the same world on the same GPU.
// The second entry must reuse terrain buffers but not gameplay state or meshes.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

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
  await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?bike=xr650r&quality=low&game=free');
  await page.waitForFunction(()=>window.__ready,{timeout:60000});
  const results=await page.evaluate(async () => {
    const app=window.__app;
    const {releasePreparation,prepareRide}=await import('/src/sim/world-jobs.js');
    const hash=async array=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',array))).join('.');
    const results=[];
    for(const mode of ['first','repeat','fallback','high','high-fallback']) {
      if(mode==='first') prepareRide(7,'low');
      if(mode==='high') {
        app.viewer.setQuality('high');
        prepareRide(7,'high');
      }
      if(mode.endsWith('fallback')) releasePreparation();
      const start=performance.now();
      await app.setMode('ride');
      if(!app.rideActive) throw Error('Could not enter ride');
      const ms=Math.round(performance.now()-start);
      // the ride starts with small copies of the photo textures: compare the full set
      const ride=app.ride, w=ride.world;
      if (mode.startsWith('high') && ride._shadowBatch?.detail) throw Error('Low detail enabled at high quality');
      await w.photoJob.settled;
      w.adoptPhotos();
      if(w._photoWait.size) throw Error('Photo textures missing: '+[...w._photoWait]);
      const arrays=[w.holeMask.tex.image.data];
      for(const mesh of [w.terrain,w.trailMesh,w.hillMesh,w.creekMesh,w.parkMesh]){
        const geo=mesh.geometry;
        for(const name of ['position','uv','normal','splat','color']) arrays.push(geo.attributes[name].array);
        arrays.push(geo.index.array);
      }
      // photo textures arrive as ImageBitmaps: hash their decoded pixels
      const pixels=image=>{const c=new OffscreenCanvas(image.width,image.height).getContext('2d');c.drawImage(image,0,0);return new Uint8Array(c.getImageData(0,0,image.width,image.height).data.buffer);};
      for(const tex of [w.foliageTex,w.treeTex,...Object.values(w.groundTex),...Object.values(w.slopeTex||{}),...Object.values(w.misc)]) arrays.push(tex.image.data??pixels(tex.image));
      const hashes=await Promise.all(arrays.map(hash));
      hashes.push(await hash(new TextEncoder().encode(JSON.stringify(w.obstacles))));
      results.push({mode,ms,hashes,prepared:ride.prepared,worker:w.buildTimes.groundWorker,
        quality:w.quality,fresh:w.brokenProps===undefined,bytes:arrays.reduce((s,x)=>s+x.byteLength,0)});
      w.brokenProps=10;
      await app.setMode('garage');
    }
    return results;
  });
  for (const {hashes,...row} of results){
    console.log(row);
    assert.equal(row.worker,!row.mode.endsWith('fallback'));
    assert.equal(row.quality,row.mode.startsWith('high')?'high':'low');
    assert.ok(row.fresh);
    assert.deepEqual(hashes,results[row.quality==='high'?4:2].hashes);
  }
  assert.ok(results[1].prepared);
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
  release();
}
