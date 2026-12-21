// Run from the repository root with rustc and the wasm32-unknown-unknown target.
// Compare in Chrome, including input and output copies, on actual world grids.
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS } from '../chrome-lock.mjs';

const dir='build/grid-bench', cpu=Number(process.env.CPU || 4);
mkdirSync(dir,{recursive:true});
writeFileSync(dir+'/test.html','<!doctype html><title>Grid benchmark</title>');
execFileSync(process.env.RUSTC || 'rustc', ['tools/perf/grid.rs','--edition=2021','--crate-type=cdylib',
  '--target=wasm32-unknown-unknown','-O','-C','panic=abort','-C','strip=symbols','-o',dir+'/grid.wasm']);
const release=await acquireChromeSlot();
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}});
let browser;
try {
  await server.listen();
  browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:GPU_ARGS});
  const page=await browser.newPage();
  const cdp=await page.createCDPSession();
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/'+dir+'/test.html');
  await page.evaluate(async()=>{
    const {World}=await import('/src/sim/world.js');
    const {terrainNormals}=await import('/src/sim/terrain-normals.js');
    const presets=['low','high'].map(quality=>{
      const w=new World({quality,seed:7});
      w.build(null);
      const positions=w.terrain.geometry.attributes.position.array.slice();
      w.dispose();
      return {quality,positions};
    });
    window.experiment={presets,terrainNormals,bytes:await (await fetch('./grid.wasm')).arrayBuffer()};
  });
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  const result=await page.evaluate(async()=>{
    const {presets,terrainNormals,bytes}=window.experiment;
    const t0=performance.now();
    const {instance}=await WebAssembly.instantiate(bytes);
    const compileMs=performance.now()-t0;
    const {memory,reserve_grid,normals}=instance.exports;
    const rows=[];
    for (const {quality,positions} of presets) {
      const n=Math.sqrt(positions.length/3);
      const js=()=>terrainNormals(positions,n);
      function wasm() {
        const pos=reserve_grid(n,n);
        new Float32Array(memory.buffer,pos,positions.length).set(positions);
        const dst=normals(n);
        return new Float32Array(memory.buffer,dst,positions.length).slice();
      }
      const expected=js(),actual=wasm();
      if(!actual.every((v,i)=>Object.is(v,expected[i])))throw Error('Float32 parity failed');
      const times={js:[],wasm:[]};
      for(let r=0;r<24;r++)for(const fn of r%2?[js,wasm]:[wasm,js]){
        const start=performance.now(),out=fn(),elapsed=performance.now()-start;
        if(out[r]!==expected[r])throw Error('output changed');
        if(r>=3) times[fn.name].push(elapsed);
      }
      const median=arr=>+arr.slice().sort((a,b)=>a-b)[10].toFixed(2);
      rows.push({quality,vertices:n*n,jsMs:median(times.js),wasmMs:median(times.wasm),times});
    }
    return {compileMs,rows};
  });
  const report={cpu,bytes:statSync(dir+'/grid.wasm').size,browser:await browser.version(),...result};
  writeFileSync(dir+'/results.json',JSON.stringify(report,null,2));
  console.log(report);
}finally{await browser?.close();await server.close();release();}
