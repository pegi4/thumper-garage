// Objective audio test in real headless Chrome.
//   node tools/audio-test.mjs [--bikes xr650r,...] [--scen idle,rev,...] [--wav audio-samples] [--png DIR] [--no-wav]
// Renders every bike × scenario through the real EngineSound (AudioWorklet + master chain) in an
// OfflineAudioContext, checks: no NaN, not silent, no clipping, firing periodicity = rpm/120,
// level continuity across rpm ramps, click outliers; also runs the ScriptProcessor fallback and a
// live-context API smoke test. Exports WAVs of the sample scenarios to audio-samples/<bike>_<scenario>.wav.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { analyze, writeWav, spectrogramPng, silentFraction } from './audio-analyze.mjs';
import { SAMPLE_SCENARIOS } from './audio-scenarios.js';

const args = process.argv.slice(2);
const opt = { bikes: 'xr650r,xr650l,xt600,dr650se,nx650', scen: 'idle,rev,decel,start,sweep,ride', wav: 'audio-samples', png: '', 'no-wav': false };
for (let i = 0; i < args.length; i++) {
  const a = args[i].replace(/^--/, '');
  if (a === 'no-wav') opt['no-wav'] = true; else opt[a] = args[++i];
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const wavDir = path.resolve(root, opt.wav);
if (!opt['no-wav']) fs.mkdirSync(wavDir, { recursive: true });
if (opt.png) fs.mkdirSync(opt.png, { recursive: true });

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
await (await import('./chrome-lock.mjs')).acquireChromeSlot(); // one headless Chrome at a time on fado
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const failures = [];
const fail = (m) => { failures.push(m); console.log('  FAIL', m); };
const decode = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };

try {
  const page = await browser.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  const missing = [];
  page.on('response', (r) => { if (r.status() >= 400) missing.push(r.url()); });
  await page.goto(base + 'tools/audio-test.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.__audioReady === true', { timeout: 30000 });

  const run = async (bike, name, o = {}) => {
    const r = await page.evaluate((b, n, oo) => window.runScenario(b, n, oo), bike, name, o);
    return { ...r, L: decode(r.L), R: decode(r.R) };
  };
  // scenario reference (holds/ramps) from the same module, evaluated in Node
  const { makeScenario } = await import('./audio-scenarios.js');
  const { buildVoice } = await import('../src/audio/voices.js');
  let SPECS = {};
  try { SPECS = (await import('../src/data/specs.js')).SPECS || {}; } catch { /* not yet */ }

  for (const bike of opt.bikes.split(',')) {
    console.log(`\n=== ${bike}`);
    for (const name of opt.scen.split(',')) {
      const r = await run(bike, name);
      const scen = makeScenario(name, buildVoice(bike, SPECS[bike]));
      const res = analyze(name, r.L, r.R, r.sr, scen);
      const mono = new Float32Array(r.L.length);
      for (let i = 0; i < mono.length; i++) mono[i] = 0.5 * (r.L[i] + r.R[i]);
      console.log(`  ${name.padEnd(6)} mode=${r.mode} render=${r.renderMs}ms peak=${res.peakDb}dB rms=${res.rmsDb}dB clip=${res.clip} nan=${res.nan} silent=${res.silentFrac} click=${res.click}`);
      if (res.periodicity) for (const p of res.periodicity) console.log(`         firing @${p.rpm}rpm expected ${p.expectedHz} Hz measured ${p.measuredHz} Hz (${p.errPct}%), ac=${p.acPeak}`);
      if (res.rampMaxStepDb) console.log(`         ramp max cycle-to-cycle level step dB: ${res.rampMaxStepDb.join(', ')}  ramp click: ${res.rampClick.join(', ')}`);
      if (res.bands) for (const b of res.bands) console.log(`         ${b}`);
      // ── assertions ──
      if (res.nan) fail(`${bike}/${name}: ${res.nan} NaN samples`);
      if (res.clip) fail(`${bike}/${name}: ${res.clip} clipped samples`);
      if (res.peak > 0.99) fail(`${bike}/${name}: peak ${res.peak}`);
      const runSeg = name === 'start' ? [1.8, 5.2] : [0.3, scen.dur - 0.1];
      const sf = silentFraction(mono, r.sr, runSeg[0], runSeg[1]);
      if (sf > 0.02) fail(`${bike}/${name}: silent ${(sf * 100).toFixed(0)}% of the running segment`);
      if (name === 'start') {
        const pre = silentFraction(mono, r.sr, 0, 0.35), post = silentFraction(mono, r.sr, 6.9, 7.5);
        if (pre < 0.9) fail(`${bike}/start: not silent before start (${pre})`);
        if (post < 0.6) fail(`${bike}/start: not silent after stop/run-down (${post})`);
        const crank = silentFraction(mono, r.sr, 0.45, 1.2);
        if (crank > 0.2) fail(`${bike}/start: starter/kick sequence inaudible`);
      }
      if (res.periodicity) for (const p of res.periodicity) if (Math.abs(p.errPct) > 5) fail(`${bike}/${name}: firing frequency off by ${p.errPct}% at ${p.rpm} rpm`);
      if (res.rampMaxStepDb) res.rampMaxStepDb.forEach((d, i) => { if (d > 6) fail(`${bike}/${name}: ramp ${i} level jump ${d} dB`); });
      if (res.rampClick) res.rampClick.forEach((c, i) => { if (c > 4) fail(`${bike}/${name}: ramp ${i} click score ${c}`); });
      if (!opt['no-wav'] && SAMPLE_SCENARIOS.includes(name)) writeWav(path.join(wavDir, `${bike}_${name}.wav`), r.L, r.R, r.sr);
      if (opt.png) spectrogramPng(path.join(opt.png, `${bike}_${name}.png`), mono, r.sr);
    }
  }

  // ScriptProcessor fallback path
  console.log('\n=== fallback (ScriptProcessorNode)');
  {
    const r = await run('xt600', 'rev', { fallback: true });
    const res = analyze('rev', r.L, r.R, r.sr, {});
    console.log(`  mode=${r.mode} peak=${res.peakDb}dB rms=${res.rmsDb}dB nan=${res.nan} clip=${res.clip} silent=${res.silentFrac}`);
    if (r.mode !== 'script') fail(`fallback mode is ${r.mode}`);
    if (res.nan || res.clip || res.silentFrac > 0.1) fail('fallback render bad');
  }
  // live context smoke test (real-time AudioContext, API surface)
  console.log('\n=== live AudioContext smoke');
  {
    const r = await page.evaluate(() => window.liveSmoke());
    console.log('  ', JSON.stringify(r));
    if (!r.ok || r.mode !== 'worklet') fail('live smoke: ' + JSON.stringify(r));
  }
  // a 404 for src/data/specs.js is tolerated (written concurrently by another agent; audio uses defaults)
  const bad404 = missing.filter((u) => !u.includes('/src/data/specs.js') && !u.endsWith('/favicon.ico'));
  for (const u of missing) console.log(`[http>=400] ${u}${bad404.includes(u) ? '' : ' (tolerated)'}`);
  const errs = logs.filter((l) => l.startsWith('[pageerror]') || (l.startsWith('[error]') && !(l.includes('Failed to load resource') && !bad404.length)));
  for (const l of logs) console.log(l);
  if (errs.length || bad404.length) fail('page errors');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures.length ? `\n${failures.length} FAILURE(S)` : '\nALL AUDIO CHECKS PASSED');
process.exit(failures.length ? 1 : 0);
