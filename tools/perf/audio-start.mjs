// Confirm a cold unlock in the *built* Engine Lab loads the audio processor in
// one step. A running AudioContext alone can hide a failed module or a fallback.
import assert from 'node:assert/strict';
import { preview, createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS } from '../chrome-lock.mjs';

const release = await acquireChromeSlot();
const dev = process.argv.includes('--dev');
const base = process.env.BASE_PATH || '/';
const host = {host:'127.0.0.1', port:0};
const outDir = process.env.BUILD_DIR || 'dist';
let server, browser;
try {
  server = dev ? await createServer({base,server:{...host,hmr:false},logLevel:'error'})
    : await preview({base,build:{outDir},preview:host,logLevel:'error'});
  if (dev) await server.listen();
  browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:GPU_ARGS});
  for (const bike of ['tomos_apn6', 'xr650r', 'fz6']) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
      if (m.type()==='error' || m.text().includes('[physical-audio]')) errors.push(m.text());
    });
    await page.setViewport({width:1280,height:840,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await page.evaluateOnNewDocument(()=>{
      const proto = Worklet.prototype, add = proto.addModule;
      window.attempts = [];
      proto.addModule = async function(url, options) {
        const a = {url:String(url).replace(location.origin,''),ms:0,ok:false};
        window.attempts.push(a);
        const t = performance.now();
        try { const r = await add.call(this,url,options); a.ok = true; return r; }
        finally { a.ms = Math.round(performance.now()-t); }
      };
    });
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+base+'tools/engine-lab.html?bike='+bike);
    await page.waitForFunction(()=>window.__ready);
    await page.tap('#audio');
    await page.waitForFunction(()=>document.querySelector('#audio').textContent!=='Loading…');
    await page.waitForFunction(()=>window.__lab.snd.vis.frameT > 0.6 && window.__lab.snd.stats);
    const result = await page.evaluate(()=>{
      const s=window.__lab.snd;
      const frame=s.vis.frame;
      return {id:s.bikeId, mode:s.mode, nan:s.stats.nan,rpm:Math.round(frame[21]), attempts:window.attempts};
    });
    console.log(result,errors);
    assert.deepEqual(errors,[]);
    assert.equal(result.id,bike);
    assert.equal(result.mode,'worklet');
    assert.equal(result.nan,0);
    assert.ok(result.rpm>400);
    assert.equal(result.attempts.length,1);
    assert.ok(result.attempts[0].ok);
    await context.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  release();
}
