// Repeated-entry and sustained ride smoke test on host Chrome.
// BIKE=tomos_apn6 CPU=4 SECONDS_RIDING=600 node tools/mobile-soak.mjs [output-dir]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { BIKES, bikeById } from '../src/bikes/registry.js';
import { PROGRESS_STALL_MS, PROGRESS_MIN_METRES } from './device-measure.js';

const bike = process.env.BIKE || 'xr650r';
if (!bikeById(bike)) throw new Error(`Unknown BIKE "${bike}". Registered bikes: ${BIKES.map(b=>b.id).join(', ')}`);
const dir = process.argv[2] || 'build/mobile-soak';
const seconds = Number(process.env.SECONDS_RIDING || 60);
const cpu = Number(process.env.CPU || 4);
const stallMs = Number(process.env.STALL_SECONDS || PROGRESS_STALL_MS / 1000) * 1000;
const minMetres = Number(process.env.MIN_PROGRESS_METRES || PROGRESS_MIN_METRES);
assert.ok(seconds > 0 && seconds <= 3600 && cpu >= 1 && stallMs > 0 && minMetres > 0);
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

async function monitorAudio() {
  const hub = window.__app.sound, ctx = hub.context;
  if (ctx.state !== 'running') throw Error('Audio did not start');
  // Count digital silence upstream of the device. Do not retain audio samples.
  const source = `class Monitor extends AudioWorkletProcessor {
    constructor() {
      super(); this.run=0; this.peak=0; this.gaps=0; this.frames=0;
      this.port.onmessage=()=>this.port.postMessage({peak:this.peak,gaps:this.gaps,seconds:this.frames/sampleRate});
    }
    process(inputs) {
      const left=inputs[0]?.[0], right=inputs[0]?.[1]||left;
      if(!left)return true;
      for(let i=0;i<left.length;i++){
        const amp=Math.max(Math.abs(left[i]),Math.abs(right[i]));
        this.peak=Math.max(this.peak,amp);
        this.run=amp<1e-7 ? this.run+1 : 0;
        if(this.run===Math.ceil(.01*sampleRate))this.gaps++;
      }
      this.frames+=left.length;
      return true;
    }
  }
  registerProcessor('soak-monitor',Monitor);`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const node=new AudioWorkletNode(ctx,'soak-monitor');
  const silent=ctx.createGain(); silent.gain.value=0;
  const output=hub._clip || hub._safe || hub.output;
  output.connect(node); node.connect(silent); silent.connect(ctx.destination);
  window.readSoakAudio=()=>new Promise(resolve=>{
    node.port.onmessage=e=>{
      output.disconnect(node); node.disconnect(); silent.disconnect(); resolve(e.data);
    };
    node.port.postMessage('done');
  });
}

// Only inspect simulation state on failure.
function captureRideDiagnosis(progress) {
  const num = v => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? +n.toFixed(4) : null;
  };
  const app = window.__app;
  const ride = app?.ride;
  const p = ride?.phys;
  const pos = p?.pos || ride?.model?.root?.position || null;
  const ctl = p?.input || {};
  const raw = ride?.input?.state || null;
  return {
    capturedAtMs: Math.round(performance.now()),
    rideTimeS: num(ride?.time),
    tripMetres: num(ride?.trip),
    position: pos ? { x: num(pos.x), y: num(pos.y), z: num(pos.z) } : null,
    speedMS: num(p?.speed),
    forwardSpeedMS: num(p?.forwardSpeed),
    gear: num(p?.gear),
    engine: { running: !!ride?.engine?.running, rpm: num(ride?.engine?.rpm) },
    riderControls: {
      throttle: num(ctl.throttle),
      frontBrake: num(ctl.frontBrake),
      rearBrake: num(ctl.rearBrake),
      clutch: num(ctl.clutch),
      lean: num(ctl.lean),
      pitch: num(ctl.pitch),
      curvature: num(ctl.curvature),
      reversing: !!p?.reversing,
      crashed: !!p?.crashed,
    },
    rawInput: raw ? {
      throttle: num(raw.throttle),
      frontBrake: num(raw.frontBrake),
      rearBrake: num(raw.rearBrake),
      steer: num(raw.steer),
      pitch: num(raw.pitch),
      clutch: num(raw.clutch),
    } : null,
    autopilot: !!ride?.autopilot,
    pilotRecoveryS: num(ride?.ap?._backT),
    pilotStuckS: num(ride?.ap?._stuckT),
    respawns: num(ride?.game?.respawns),
    paused: !!ride?.menu?.open,
    menu: ride?.menu?.open ? (ride.menu.kind || 'open') : null,
    rideActive: !!app?.rideActive,
    pageHidden: !!document.hidden,
    world: ride?.world?.quality ?? null,
    progress: progress ? {
      status: progress.status,
      elapsedMs: progress.elapsedMs,
      stationaryMs: progress.stationaryMs,
      maxStationaryMs: progress.maxStationaryMs,
      stallMs: progress.stallMs,
      minMetres: progress.minMetres,
      progressCount: progress.progressCount,
      progressMetres: num(progress.progressMetres),
      stationaryEvents: progress.stationaryEvents,
    } : null,
  };
}

async function sample(options) {
  const opts = typeof options === 'number' ? { duration: options } : (options || {});
  const duration = opts.duration;
  const { ride,viewer,sound }=window.__app;
  const frames=[];
  const tick=()=>new Promise(requestAnimationFrame);
  let prev=await tick(), start=prev, maxSpeed=0, stalled=0;
  const startTrip=ride.trip;
  let tracker=null, progress=null, motionStalled=false;
  if (opts.progress) {
    if (opts.resetProgress || !window.__soakProgress) window.__soakProgress=window.__createRideProgress(opts.progress);
    tracker=window.__soakProgress;
  }
  while(prev-start<duration*1000){
    const t=await tick();
    frames.push(t-prev); prev=t;
    maxSpeed=Math.max(maxSpeed,ride.phys.speed);
    if(!ride.engine.running) stalled++;
    if(tracker){
      const p=ride.phys||{};
      const pos=p.pos||null;
      progress=tracker.observe({
        now:t,
        rideId:opts.rideId,
        active:!!window.__app.rideActive,
        paused:!!ride.menu?.open,
        hidden:!!document.hidden,
        pos:pos?{x:pos.x,y:pos.y,z:pos.z}:null,
        trip:ride.trip,
      });
      if(progress.status==='stalled'){ motionStalled=true; break; }
    }
  }
  frames.sort((a,b)=>a-b);
  const pct=p=>+frames[Math.ceil(frames.length*p)-1].toFixed(2);
  const result={frames:frames.length,avgFps:+(frames.length*1000/(prev-start)).toFixed(1),p50:pct(.5),p95:pct(.95),p99:pct(.99),
    over50ms:frames.filter(t=>t>50.1).length, maxSpeed,stalled,metres:Math.round(ride.trip-startTrip),
    pixelRatio:viewer.pixelRatio,audio:sound.context?.state,world:ride.world.quality};
  if (progress) result.progress=progress;
  if (motionStalled) result.motionStalled=true;
  result.respawns=ride.game?.respawns;
  result.trackMetres=Math.round(ride.track.uOf(ride.phys.pos) * ride.track.length);
  return result;
}
const release=await acquireChromeSlot();
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}});
let browser;
const result={bike,seconds,cpu,stallSeconds:stallMs/1000,minProgressMetres:minMetres,cycles:[],samples:[],errors:[]};
const save=()=>writeFileSync(dir+'/soak.json',JSON.stringify(result,null,2));
try {
  await server.listen();
  browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:GPU_ARGS});
  const page=await browser.newPage();
  page.on('pageerror',e=>result.errors.push(String(e)));
  page.on('console',m=>{ if(m.type()==='error') result.errors.push(m.text()); });
  result.gpu=await assertGpu(page);
  await page.setViewport({width:844,height:390,deviceScaleFactor:3,isMobile:true,hasTouch:true});
  const cdp=await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?bike='+encodeURIComponent(bike)+'&game=free',{timeout:90000});
  await page.waitForFunction(()=>window.__ready,{timeout:90000});
  await page.evaluate(async () => {
    const {createRideProgress} = await import('/tools/device-measure.js');
    window.__createRideProgress = createRideProgress;
  });
  await assertExpectedBike(page);
  for(let i=0;i<5;i++){
    const t=performance.now();
    if(i===0) await page.tap('#modes [data-mode="ride"]');
    else await page.evaluate(()=>window.__app.setMode('ride'));
    await page.waitForFunction(()=>window.__app.rideActive,{timeout:60000});
    const enterMs=Math.round(performance.now()-t);
    await assertExpectedBike(page);
    await page.evaluate(()=>{const r=window.__app.ride;r.startMode('free');r.setAutopilot(true);});
    try {
      await page.waitForFunction(()=>window.__app.ride.phys.speed>2,{timeout:20000});
    } catch (error) {
      result.diagnosis=await page.evaluate(captureRideDiagnosis,null);
      result.failure={reason:'Ride could not start moving',cycle:i+1};
      throw error;
    }
    const worker=await page.evaluate(()=>window.__app.ride.world.buildTimes.textureWorker);
    if(i===4) {
      await page.evaluate(monitorAudio);
      let firstSample=true;
      for(let left=seconds;left>0;left-=30) {
        const sampleData=await page.evaluate(sample,{
          duration:Math.min(30,left),
          progress:{stallMs,minMetres},
          resetProgress:firstSample,
          rideId:'soak-'+bike+'-final',
        });
        firstSample=false;
        result.samples.push(sampleData);save();console.log(sampleData);
        if(sampleData.motionStalled){
          result.diagnosis=await page.evaluate(captureRideDiagnosis,sampleData.progress);
          result.failure={reason:`Ride made no progress for ${stallMs/1000} s`,sample:result.samples.length,progress:sampleData.progress};
          save();
          throw new Error(result.failure.reason+'; diagnosis saved to '+dir+'/soak.json');
        }
      }
      result.audio=await page.evaluate(()=>window.readSoakAudio());
    } else await page.evaluate(sample,2);
    await page.evaluate(()=>window.__app.setMode('garage'));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    await cdp.send('HeapProfiler.collectGarbage');
    const heap=await cdp.send('Runtime.getHeapUsage');
    const state=await page.evaluate(()=>{
      const {viewer:v,ride}=window.__app;
      const info=v.renderer.info;
      return {clean:!ride && v.garage.visible && !v.scene.getObjectByName('ride-world') && !document.querySelector('.ride-touch'),
        lost:v.renderer.getContext().isContextLost(), ...info.memory, programs:info.programs.length};
    });
    const cycle={enterMs,worker,heapMB:+(heap.usedSize/1048576).toFixed(2),...state};
    console.log('cycle',i+1,cycle);result.cycles.push(cycle);save();
    assert.ok(cycle.clean && !cycle.lost && worker);
  }
  const first=result.cycles[0],last=result.cycles.at(-1);
  assert.ok(last.geometries<=first.geometries+2 && last.textures<=first.textures+2,'GPU resources grew across cycles');
  assert.ok(result.samples.every(x=>x.world==='low' && x.audio==='running' && x.frames>0));
  assert.ok(result.samples.every(x=>x.progress?.status==='ok' && !x.motionStalled),'Ride stalled or monitoring was interrupted');
  assert.ok(result.samples.every(x=>x.metres>0 && x.maxSpeed>0),'Ride did not keep moving during each sample');
  assert.ok(result.audio.peak>0 && result.audio.seconds>=seconds*.9,'Audio monitor did not capture the ride');
  assert.equal(result.audio.gaps,0,'Unexpected audio gaps during soak ride');
  assert.deepEqual(result.errors,[]);
  console.log('Audio',result.audio,'PASS');
}finally{
  save();await browser?.close();await server.close();release();
}
