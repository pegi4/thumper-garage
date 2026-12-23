// Record the real AudioWorklet output in Chrome while recorded rides play in real time, then trace every
// discontinuity in the speaker feed to the stage that made it.
//
//   node tools/sound-capture.mjs [--bikes tomos_apn6,tomos_a35,xr650r,fz6] [--throttle 1] [--seed 12648430]
//        [--out build/sound/live] [--t1 seconds] [--surface dirt] [--zone open] [--speaker full|phone]
//
// Three taps run on one clock: the engine worklet (raw), the ride layers (amb) and the speaker feed (out). An event in
// `out` that also stands out in `raw` belongs to the engine model, one that stands out in `amb` to the ride layers, and
// one in neither to the mixer. --throttle N slows the page's main thread N times (control updates arrive late).
import fs from 'node:fs';
import path from 'node:path';
import { recordSession } from './sound-stream.mjs';
import { classify } from './sound-events.mjs';
import { writeWav } from './audio-analyze.mjs';

const args = process.argv.slice(2);
const opt = { bikes: 'tomos_apn6,tomos_a35,xr650r,fz6', throttle: '1', seed: '12648430', out: 'build/sound/live', t1: '0', surface: 'dirt', zone: '', speaker: '' };
for (let i = 0; i < args.length; i += 2) opt[args[i].slice(2)] = args[i + 1];
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = path.resolve(ROOT, opt.out);
fs.mkdirSync(OUT, { recursive: true });
const streams = opt.bikes.split(',').map((b) => recordSession(b, { surface: opt.surface }));
const { createServer } = await import('vite');
const puppeteer = (await import('puppeteer-core')).default;
const { acquireChromeSlot, GPU_ARGS } = await import('./chrome-lock.mjs');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const release = await acquireChromeSlot();
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 400000, args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'] });
const report = {};
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) console.log(`  [page] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/tools/sound-capture.html`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction('window.__ready === true', { timeout: 90000 });
  if (+opt.throttle > 1) await page.emulateCPUThrottling(+opt.throttle);
  const res = await page.evaluate((s, o) => window.capture(s, o), streams, { seed: +opt.seed, t1: +opt.t1, zone: opt.zone, speaker: opt.speaker });
  await page.emulateCPUThrottling(1);
  for (const st of streams) {
    const r = res[st.bike];
    if (r.error) { console.log(st.bike, r.error); report[st.bike] = r; continue; }
    const x = {};
    for (const k of ['rawL', 'rawR', 'ambL', 'ambR', 'outL', 'outR']) { const b = Buffer.from(await page.evaluate((a, n) => window.take(a, n), st.bike, k), 'base64'); x[k] = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
    const a = classify(x, r, st);
    writeWav(path.join(OUT, `${st.bike}.wav`), x.outL, x.outR, r.sr);
    writeWav(path.join(OUT, `${st.bike}_raw.wav`), x.rawL, x.rawR, r.sr);
    writeWav(path.join(OUT, `${st.bike}_amb.wav`), x.ambL, x.ambR, r.sr);
    report[st.bike] = { ...r, stats: undefined, marks: st.marks, shifts: st.shifts, ...a };
    console.log(`${st.bike.padEnd(11)} cpu ${r.cpu.toFixed(3)} frame ${r.ftP50.toFixed(1)} ms · tap gaps ${r.gap} · underruns ${JSON.stringify(r.under)} · peak ${a.peakDb} dBFS clip ${a.clipped} · ${JSON.stringify(a.counts)}`);
    for (const e of a.events) console.log(`   ${e.t.toFixed(3)} s ${e.phase.padEnd(8)} ${e.stage.padEnd(7)} ${e.kind} +${e.ratio} ${e.dbFS} dBFS${e.near ? ` · ${e.near}` : ''}`);
  }
} finally { await browser.close(); await server.close(); release(); }
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(`→ ${OUT}`);
process.exit(0);
