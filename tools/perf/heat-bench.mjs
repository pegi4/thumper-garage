// What one browser window costs in the garage and on the trail, for work on heat and battery.
//   node tools/perf/heat-bench.mjs <built app folder> <output folder>
// HZ=120 drives requestAnimationFrame from a worker clock, because headless Chrome only offers 60 Hz.
// QUERY=quality=high adds URL options · SCENES=still,turntable limits the list · SECONDS=15 · SHOTS=0 skips the pictures.
// SIZE=1440x900 and DPR=2 set the window. GRAPHICS=cool|balanced|best stores that choice first.
// GPU power is only comparable while nothing else uses the card, so the run takes every Chrome slot.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

const [build, out] = process.argv.slice(2).map((p) => resolve(p));
const HZ = Number(process.env.HZ || 60), SECONDS = Number(process.env.SECONDS || 15);
const [W, H] = (process.env.SIZE || '1728x1117').split('x').map(Number), DPR = Number(process.env.DPR || 2);
const only = process.env.SCENES?.split(',');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });

/** Chrome processes on the GPU that are not this run's (Chrome started outside the slots). */
const others = () => {
  const apps = execFileSync('nvidia-smi', ['pmon', '-c', '1', '-s', 'u']).toString().split('\n').filter((l) => /chrome/i.test(l)).length;
  return Math.max(0, apps - 1);
};

function probe(hz) {
  const n = (window.__gl = { draws: 0, tris: 0, ticks: 0, frames: 0 });
  const P = WebGL2RenderingContext.prototype;
  const count = (mode, c, inst = 1) => { n.draws++; if (mode === 4) n.tris += c / 3 * inst; else if (mode === 5 || mode === 6) n.tris += Math.max(0, c - 2) * inst; };
  for (const [name, get] of [['drawArrays', (a) => [a[0], a[2]]], ['drawElements', (a) => [a[0], a[1]]], ['drawArraysInstanced', (a) => [a[0], a[2], a[3]]], ['drawElementsInstanced', (a) => [a[0], a[1], a[4]]]]) {
    const f = P[name];
    P[name] = function (...a) { count(...get(a)); return f.apply(this, a); };
  }
  if (hz === 60) return;
  const src = `let next=performance.now();const s=1000/${hz};(function go(){next+=s;while(performance.now()<next);postMessage(0);setTimeout(go,Math.max(0,s-5));})()`;
  let cbs = new Map(), id = 0;
  window.requestAnimationFrame = (f) => { cbs.set(++id, f); return id; };
  window.cancelAnimationFrame = (i) => cbs.delete(i);
  new Worker(URL.createObjectURL(new Blob([src]))).onmessage = () => {
    const run = cbs; cbs = new Map();
    const t = performance.now();
    n.ticks++;
    for (const f of run.values()) f(t);
  };
}

const slots = [];
for (let i = 0; i < Number(process.env.CHROME_SLOTS || 2); i++) slots.push(await acquireChromeSlot());
let server, browser;
const rows = [];
try {
  server = await preview({ configFile: false, build: { outDir: build }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });

  async function open(bike, extra = '') {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error('page error', e.message));
    await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR });
    await page.evaluateOnNewDocument(probe, HZ);
    await page.evaluateOnNewDocument((g) => { try { if (g) localStorage.setItem('tg.graphics', g); localStorage.setItem('tg.volume', '0.5'); } catch {} }, process.env.GRAPHICS || '');
    await page.goto(`${base}?bike=${bike}&lang=en${process.env.QUERY ? '&' + process.env.QUERY : ''}${extra}`);
    await page.waitForFunction(() => window.__ready, { timeout: 90000 });
    await assertGpu(page);
    await page.evaluate(() => { const v = window.__app.viewer, r = v.render; v.render = function () { window.__gl.frames++; return r.call(this); }; });
    await page.mouse.click(W / 2, H * 0.35); // a visitor's first click; the sound may start
    await page.keyboard.press('Escape');
    return page;
  }

  async function measure(page, scene) {
    if (only && !only.includes(scene)) return;
    await wait(7000); // warm-up, shader compiles, the adaptation settles
    const cdp = await page.createCDPSession();
    await cdp.send('Performance.enable', { timeDomain: 'timeTicks' });
    const read = async () => {
      const { metrics } = await cdp.send('Performance.getMetrics');
      const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
      return { ...(await page.evaluate(() => ({ ...window.__gl }))), t: m.Timestamp, busy: m.TaskDuration, script: m.ScriptDuration };
    };
    const busyBefore = others();
    const smi = spawn('nvidia-smi', ['--query-gpu=power.draw,utilization.gpu,clocks.sm', '--format=csv,noheader,nounits', '-lms', '250']);
    let log = ''; smi.stdout.on('data', (d) => { log += d; });
    const a = await read(); await wait(SECONDS * 1000); const b = await read();
    smi.kill();
    const g = log.trim().split('\n').map((l) => l.split(',').map(Number)).filter((x) => x.length === 3 && x.every(Number.isFinite));
    const mean = (i) => g.reduce((s, x) => s + x[i], 0) / Math.max(1, g.length);
    const s = b.t - a.t, frames = b.frames - a.frames;
    const v = await page.evaluate(() => { const v = window.__app.viewer, c = v.renderer.domElement; return { w: c.width, h: c.height, q: v.quality, g: v.graphics ?? null, sound: window.__app.sound?.context?.state ?? null, cpu: window.__app.sound?.inner?.cpu?.mean ?? null, speed: window.__app.ride?.phys?.speed ?? null }; });
    const row = {
      scene, refresh: HZ, fps: +(frames / s).toFixed(1), megapixels: +(v.w * v.h / 1e6).toFixed(2), quality: v.q, graphics: v.g,
      drawsPerFrame: Math.round((b.draws - a.draws) / Math.max(1, frames)), drawsPerSecond: Math.round((b.draws - a.draws) / s), megaTrianglesPerSecond: +((b.tris - a.tris) / s / 1e6).toFixed(1),
      mainBusyPercent: +((b.busy - a.busy) / s * 100).toFixed(1), scriptPercent: +((b.script - a.script) / s * 100).toFixed(1),
      gpuWatts: +mean(0).toFixed(1), gpuPercent: +mean(1).toFixed(1), gpuMHz: Math.round(mean(2)), sound: v.sound, audioCpu: v.cpu && +v.cpu.toFixed(3), othersOnGpu: Math.max(busyBefore, others()),
    };
    rows.push(row);
    console.log(JSON.stringify(row));
    if (process.env.SHOTS !== '0') await page.screenshot({ path: `${out}/${scene}.png` });
    await cdp.detach();
  }

  const want = (...s) => !only || s.some((x) => only.includes(x));
  if (want('still', 'turntable', 'engine')) {
    const page = await open('xr650r');
    await measure(page, 'still');
    await page.evaluate(() => window.__app.viewer.setTurntable(true));
    await measure(page, 'turntable');
    await page.evaluate(() => { const a = window.__app; a.viewer.setTurntable(false); a.setView('iso', { instant: true }); return a.engine.start(); });
    await measure(page, 'engine');
    await page.close();
  }
  for (const [bike, name] of [['xr650r', 'ride-xr650r'], ['tomos_apn6', 'ride-apn6']]) {
    if (!want(name, ...(name === 'ride-xr650r' ? ['paused'] : []))) continue;
    const page = await open(bike, '&autopilot=1&coach=0');
    await page.evaluate(() => window.__app.setMode('ride'));
    await page.waitForFunction(() => window.__app.rideActive && window.__app.ride?.phys, { timeout: 90000 });
    await page.evaluate(() => { const r = window.__app.ride; r.startMode('free'); r.setAutopilot(true); });
    await measure(page, name);
    if (name === 'ride-xr650r') { await page.evaluate(() => window.__app.ride.pause()); await measure(page, 'paused'); }
    await page.close();
  }
} finally {
  await browser?.close(); await server?.close(); for (const release of slots) release();
}
const file = `${out}/heat.json`;
const load = existsSync('/proc/loadavg') ? readFileSync('/proc/loadavg', 'utf8').split(' ')[0] : null;
writeFileSync(file, JSON.stringify({ build, size: `${W}x${H}@${DPR}`, seconds: SECONDS, load, gpu: execFileSync('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader']).toString().trim(), rows }, null, 1));
console.log(file);
