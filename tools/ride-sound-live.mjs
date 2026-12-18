// LIVE ride-sound probe: the real app in headless Chrome (real rAF loop, GPU rendering, real-time AudioContext with
// the physical engine worklet), driven by keyboard like a player, with the audio OUTPUT recorded from the hub's final
// stage (an AudioWorklet tap after the soft clipper — exactly what goes to the speakers).
//
//   node tools/ride-sound-live.mjs [--bikes all|dr650se,xr650r] [--out build/ride-sound/live] [--secs 1]
//
// Per bike:
//   1. garage → audio unlocked by a click → the configurator's exhaust choice (SoundHub.setExhaust(id, {knobs}), what
//      the configurator / engine panel call) set to an AFTERMARKET pipe → `R` (setMode('ride'))
//      ✓ the ride's sound is the physical worklet, on this bike, with that exhaust (hub + inner worklet config)
//   2. a keyboard 1 → 2 → 3 → 4 run (autopilot steers only; W / E / S / Q / X are the "player"), then stop, idle,
//      clutch-in blips; virtual gamepad with a logging vibrationActuator for a short RT / RB segment (rumble on
//      shifts + the idle heartbeat in the real game)
//   3. cameras: chase → helmet → trackside → orbit → chase, ✓ listener preset follows (rear / rider / side + spatial)
//   4. Y (exhaust A/B) → the worklet's exhaust swaps and back
//   Measured: fps (rAF p50 / p99 / hitches > 33 ms), worklet CPU (mean / max of the block budget, 2 Hz reports),
//   hub.update() main-thread cost, sound gear == physics gear, recorded output: peak, clipped samples, click score,
//   dropouts (≥ 10 ms digital silence while running), level per phase. Writes <out>/<bike>.wav, <out>/live.{json,md}.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { writeWav } from './audio-analyze.mjs';

const args = process.argv.slice(2);
const opt = { bikes: 'all', out: 'build/ride-sound/live', w: '1600', h: '900' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const ALL = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'];
const BIKES = opt.bikes === 'all' ? ALL : opt.bikes.split(',');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(ROOT, opt.out);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── page-side instrumentation (installed after the ride is up) ──
function installProbe() {
  const r = window.__ride, snd = window.__app.sound;
  const S = (window.__rsl = { ft: [], sndMs: [], samples: [], hap: [], gearMis: 0, sndFrames: 0, rec: null, chunks: [], recOn: false, phase: '' });
  let last = performance.now();
  const raf = (t) => { if (S.ftOn) S.ft.push(t - last); last = t; requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  const su = snd.update.bind(snd);
  snd.update = (f) => {
    const t0 = performance.now(); const x = su(f); const dt = performance.now() - t0;
    if (S.ftOn) { S.sndMs.push(dt); S.sndFrames++; if (f && f.gear !== r.phys.gear) S.gearMis++; }
    return x;
  };
  // virtual pad (standard mapping) with a logging dual-rumble actuator
  const pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), connected: false, mapping: 'standard', id: 'virtual pad', index: 0, timestamp: 0,
    vibrationActuator: { type: 'dual-rumble', playEffect: (type, o) => { S.hap.push({ t: performance.now(), type, s: o.strongMagnitude, w: o.weakMagnitude, d: o.duration, phase: S.phase }); return Promise.resolve('complete'); }, reset: () => { S.hap.push({ t: performance.now(), reset: true, phase: S.phase }); return Promise.resolve('complete'); } } };
  const realGet = navigator.getGamepads?.bind(navigator);
  navigator.getGamepads = () => (pad.connected ? [pad] : realGet ? realGet() : []);
  S.setPad = (o) => {
    pad.connected = true; pad.timestamp = performance.now();
    if (o.rt != null) pad.buttons[7] = { pressed: o.rt > 0.1, value: o.rt };
    if (o.lt != null) pad.buttons[6] = { pressed: o.lt > 0.1, value: o.lt };
    if (o.rb != null) pad.buttons[5] = { pressed: !!o.rb, value: o.rb ? 1 : 0 };
    if (o.lb != null) pad.buttons[4] = { pressed: !!o.lb, value: o.lb ? 1 : 0 };
  };
  S.padOff = () => { pad.connected = false; r.input.usingGamepad = false; };
  S.shiftEv = [];
  if (r.haptics) { const he = r.haptics.event.bind(r.haptics); r.haptics.event = (ev) => { if (ev?.type === 'shift') S.shiftEv.push({ t: performance.now(), from: ev.from, gear: ev.gear, phase: S.phase }); return he(ev); }; }
  // autopilot steers; the player's keys own throttle / brakes / clutch / gears (the pilot may not shift)
  r.setAutopilot(true);
  const ap = r.ap, apU = ap.update.bind(ap), p = r.phys;
  let block = false;
  for (const k of ['setGear', 'shiftUp', 'shiftDown']) { const f0 = p[k].bind(p); p[k] = (...a) => (block ? false : f0(...a)); }
  ap.update = (dt, cb) => {
    block = true; try { apU(dt, cb); } finally { block = false; }
    const st = r.input.state, pi = p.input;
    pi.throttle = st.throttle; pi.frontBrake = st.frontBrake; pi.rearBrake = st.rearBrake; pi.clutch = st.clutch;
  };
  // recorder tap after the hub's final stage
  S.startRec = async () => {
    const ctx = snd.context;
    const code = 'class R extends AudioWorkletProcessor{constructor(){super();this.on=true;this.port.onmessage=(e)=>{this.on=!!e.data;};}process(i){const x=i[0];if(this.on&&x&&x.length){this.port.postMessage([x[0].slice(0),(x[1]||x[0]).slice(0),currentFrame]);}return true;}}registerProcessor("rsl-rec",R);';
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const node = new AudioWorkletNode(ctx, 'rsl-rec', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' });
    const sink = ctx.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(ctx.destination);
    (snd._clip || snd._safe || snd.output).connect(node);
    S.lastFrame = null; S.gaps = 0;
    node.port.onmessage = (e) => { if (S.recOn) { const [L, R, cf] = e.data; if (S.lastFrame != null && cf !== S.lastFrame + 128) S.gaps++; S.lastFrame = cf; S.chunks.push(L, R); } };
    S.rec = node; S.recOn = true; S.recT0 = performance.now();
    return { sampleRate: ctx.sampleRate, baseLatency: ctx.baseLatency, outputLatency: ctx.outputLatency, state: ctx.state };
  };
  S.takeRec = () => {
    S.recOn = false;
    const n = S.chunks.length / 2 * 128, L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0, o = 0; i < S.chunks.length; i += 2, o += 128) { L.set(S.chunks[i], o); R.set(S.chunks[i + 1], o); }
    S.chunks = [];
    const enc = (a) => { const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
    return { L: enc(L), R: enc(R), n, gaps: S.gaps, sr: snd.context.sampleRate, recT0: S.recT0 };
  };
  S.sample = () => {
    const e = r.engine, c = snd.inner?.cpu || {};
    return { t: performance.now(), phase: S.phase, rpm: Math.round(e.rpm), gear: p.gear, kmh: +(p.speed * 3.6).toFixed(1), thr: +p.input.throttle.toFixed(2), lim: !!e.limiter, cam: r.cam.mode, listener: snd.listener, innerListener: snd.inner?.listener || snd.inner?.cfg?.listener || null,
      spatial: snd.spatial ? +snd.spatial.distance.toFixed(1) : null, amb: snd.ambienceOn, crank: snd.crankLive, cpu: c.mean != null ? +c.mean.toFixed(3) : null, cpuMax: c.max != null ? +c.max.toFixed(3) : null,
      ctx: snd.context?.state, exhaust: snd.inner?.exhaustId, hubExhaust: snd.exhaustId, running: e.running, crashed: p.crashed, usingPad: r.input.usingGamepad, hapSends: r.haptics?.stats?.sends ?? null };
  };
  return true;
}

async function runBike(browser, base, bike, rep) {
  const page = await browser.newPage();
  await page.setViewport({ width: +opt.w, height: +opt.h });
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 240)); });
  await page.evaluateOnNewDocument(() => { try { localStorage.clear(); localStorage.setItem('thg.ride.settings', JSON.stringify({ assist: 'arcade', camera: 'chase', gearbox: 'manual' })); } catch (e) { /* */ } });
  await page.goto(`${base}?bike=${bike}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__ready === true && window.__app', { timeout: 120000 });
  await page.mouse.click(+opt.w / 2, +opt.h / 2); // first gesture → the app creates + unlocks the sound hub
  await page.waitForFunction('window.__app.sound', { timeout: 30000 });
  await sleep(300);
  // engine sound up (the garage starts it on the first gesture or via the S key / start button)
  await page.evaluate(async () => { const s = window.__app.sound; if (!s.ready) await s.unlock(); });
  await page.waitForFunction('window.__app.sound.ready === true', { timeout: 30000 });
  // the configurator's exhaust pick: an aftermarket pipe (with its knobs) — exactly the call configurator/index.js makes
  const pick = await page.evaluate((bike) => {
    const s = window.__app.sound, opts = s.exhaustOptions(bike);
    const o = opts.find((x) => !x.virtual && x.id !== opts[0].id) || opts[1] || opts[0];
    s.setExhaust(o.id, { instant: true, knobs: o.knobs || {} });
    return { id: o.id, name: o.name, n: opts.length, engine: s.engine, mode: s.mode };
  }, bike);
  // into the ride
  await page.evaluate(() => window.__app.setMode('ride'));
  await page.waitForFunction('window.__ride && window.__ride.active && window.__app.rideActive', { timeout: 120000 });
  await sleep(500);
  await page.evaluate(() => { const r = window.__ride; if (r.menu?.open) r.startMode('free'); if (r.game.mode !== 'free') r.startMode('free'); r.cam.setMode?.('chase'); });
  await sleep(1500);
  const entry = await page.evaluate((pickId) => {
    const s = window.__app.sound, r = window.__ride;
    return { engine: s.engine, mode: s.mode, bikeId: s.bikeId, modelId: r.model.id, hubExhaust: s.exhaustId, innerExhaust: s.inner?.exhaustId, innerBike: s.inner?.bikeId ?? s.inner?.bike ?? null,
      cfgEngine: s.inner?.cfg?.engine?.name || s.inner?.cfg?.engine?.id || null, ok: s.exhaustId === pickId && s.inner?.exhaustId === pickId, hudExhaust: r._exhaustName?.(), environment: s.environment, listener: s.listener };
  }, pick.id);
  await page.evaluate(installProbe);
  const rec0 = await page.evaluate(() => window.__rsl.startRec());
  const E = (fn, ...a) => page.evaluate(fn, ...a);
  const samples = [];
  const phase = async (name) => { await E((n) => { window.__rsl.phase = n; }, name); };
  const sample = async () => { const s = await E(() => window.__rsl.sample()); samples.push(s); return s; };
  const kd = (k) => page.keyboard.down(k), ku = (k) => page.keyboard.up(k);
  const tap = async (k, ms = 70) => { await kd(k); await sleep(ms); await ku(k); };
  await E(() => { const S = window.__rsl; S.ftOn = true; });
  const red = await E(() => window.__ride.engine.redlineRpm);
  // engine running? (free ride starts it; else Enter)
  for (let i = 0; i < 20; i++) { const s = await sample(); if (s.running) break; if (i === 2) await tap('Enter'); await sleep(250); }
  const t0 = Date.now();
  // ── idle in N, then 1st, WOT 1→2→3→4 ──
  await phase('idleN'); for (let i = 0; i < 6; i++) { await sample(); await sleep(200); }
  await phase('first'); await tap('KeyE'); await sleep(300);
  await phase('wot'); await kd('KeyW');
  let top = 0;
  for (let i = 0; i < 400; i++) {
    const s = await sample();
    if (s.crashed) break;
    if (s.gear >= 1 && s.gear < 4 && s.rpm > red - 350) { await tap('KeyE', 60); await sleep(150); }
    if (s.gear >= 4) { top = top || Date.now(); if (Date.now() - top > 900) break; }
    await sleep(40);
  }
  await phase('overrun'); await ku('KeyW'); for (let i = 0; i < 8; i++) { await sample(); await sleep(200); }
  await phase('brake'); await kd('KeyS');
  for (let i = 0; i < 80; i++) { const s = await sample(); if (s.gear > 1 && i % 6 === 2) await tap('KeyQ', 60); if (s.kmh < 1 && s.gear <= 1) break; await sleep(100); }
  await ku('KeyS');
  await phase('stopIdle'); for (let i = 0; i < 8; i++) { await sample(); await sleep(200); }
  await phase('clutchRev'); await kd('KeyX'); await sleep(300); await kd('KeyW'); await sleep(350); await ku('KeyW'); await sleep(700); await kd('KeyW'); await sleep(450); await ku('KeyW'); await sleep(600); await ku('KeyX');
  for (let i = 0; i < 4; i++) { await sample(); await sleep(150); }
  // ── pad segment: RT pull in 1st, RB shifts → rumble ──
  await phase('pad');
  await E(() => window.__rsl.setPad({ rt: 0, lt: 0 })); await sleep(200);
  await E(() => window.__rsl.setPad({ rt: 1 }));
  for (let i = 0; i < 60; i++) {
    const s = await sample();
    if (s.gear >= 1 && s.gear < 3 && s.rpm > red - 350) { await E(() => window.__rsl.setPad({ rb: 1 })); await sleep(80); await E(() => window.__rsl.setPad({ rb: 0 })); }
    if (s.gear >= 3) break;
    await sleep(60);
  }
  await E(() => window.__rsl.setPad({ rt: 0, lt: 0.9 })); for (let i = 0; i < 25; i++) { const s = await sample(); if (s.kmh < 2) break; await sleep(120); }
  await phase('padIdle'); await E(() => window.__rsl.setPad({ rt: 0, lt: 0 })); await sleep(1500); await sample();
  await E(() => window.__rsl.padOff());
  // ── cameras ──
  const cams = [];
  for (const want of ['helmet', 'trackside', 'orbit', 'chase']) {
    await phase(`cam-${want}`);
    for (let k = 0; k < 4; k++) { const m = await E(() => window.__ride.cam.mode); if (m === want) break; await tap('KeyC'); await sleep(250); }
    await kd('KeyW'); await sleep(900); await ku('KeyW'); await sleep(300);
    const s = await sample();
    cams.push({ cam: s.cam, listener: s.listener, spatial: s.spatial });
  }
  // ── exhaust A/B (Y) ──
  await phase('ab');
  const ab0 = await E(() => window.__app.sound.inner?.exhaustId);
  await tap('KeyY'); await sleep(400);
  const ab1 = await E(() => window.__app.sound.inner?.exhaustId);
  await tap('KeyY'); await sleep(400);
  const ab2 = await E(() => window.__app.sound.inner?.exhaustId);
  const durS = (Date.now() - t0) / 1000;
  const recd = await E(() => window.__rsl.takeRec());
  const stats = await E(() => { const S = window.__rsl, r = window.__ride; return { ft: S.ft, sndMs: S.sndMs, gearMis: S.gearMis, sndFrames: S.sndFrames, hap: S.hap, shiftEv: S.shiftEv, hapStats: r.haptics?.stats, shiftLog: r.shiftLog.slice(-40), layered: window.__app.sound.stats }; });
  await page.close();
  // ── analysis ──
  const dec = (b64) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const L = dec(recd.L), R = dec(recd.R), sr = recd.sr;
  writeWav(path.join(OUT, `${bike}.wav`), L, R, sr);
  const q = (a, p) => { const s = Float32Array.from(a).sort(); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; };
  const ft = stats.ft.slice(10);
  let pk = 0, clip = 0; for (let i = 0; i < L.length; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > pk) pk = a; if (a >= 0.999) clip++; }
  // click score per 0.5 s window (max step / 99.9th pct step), dropouts = ≥ 10 ms of exact digital silence
  let worst = 0, over6 = 0, rawWorst = 0;
  const clickList = [];
  const phaseAt = (ts) => { let ph = ''; for (const x of samples) { if ((x.t - recd.recT0) / 1000 <= ts) ph = x.phase; else break; } return ph; };
  for (let a = sr; a + sr / 2 < L.length; a += sr / 2) {
    const d = new Float32Array(sr / 2); for (let i = 0; i < d.length; i++) d[i] = Math.abs(L[a + i] - L[a + i - 1]);
    const s = d.slice().sort(), p999 = s[Math.floor(s.length * 0.999)] || 1e-9;
    // a CLICK is an isolated one-sample jump (a splice / discontinuity): every other step within ±3 samples < 30 % of it.
    // A thumper's exhaust pulse rises and falls over 3–5 samples (several large steps close together): not counted.
    let im = -1, r = 0;
    const iso = (i) => { for (let k = -3; k <= 3; k++) if (k && i + k >= 0 && i + k < d.length && d[i + k] >= 0.3 * d[i]) return false; return true; };
    for (let i = 1; i < d.length - 1; i++) if (d[i] > 6 * p999 && d[i] / p999 > r && iso(i)) { r = d[i] / p999; im = i; }
    const rawR = s[s.length - 1] / p999; if (rawR > rawWorst) rawWorst = rawR;
    if (r > worst) worst = r; if (r > 6) over6++;
    if (r > 6) clickList.push({ t: +((a + im) / sr).toFixed(3), ratio: +r.toFixed(1), phase: phaseAt((a + im) / sr) });
  }
  let run = 0, drops = 0; for (let i = 0; i < L.length; i++) { if (L[i] === 0 && R[i] === 0) { run++; if (run === Math.round(sr * 0.01)) drops++; } else run = 0; }
  const cpu = samples.filter((s) => s.cpu != null);
  // every shift made while the pad is in use → a dual-rumble send with the "clack" (weak ≥ 0.5) within 20 ms
  const padSh = stats.shiftEv.filter((e) => e.phase === 'pad');
  const padShifts = padSh.length;
  const hapShift = padSh.filter((e) => stats.hap.some((h) => h.t >= e.t - 1 && h.t <= e.t + 20 && h.w >= 0.5)).length;
  const idleBeats = stats.hap.filter((h) => h.phase === 'padIdle' && h.d === 40).length;
  const camOk = cams.every((c) => (c.cam === 'chase' ? c.listener === 'rear' : c.cam === 'helmet' ? c.listener === 'rider' : c.listener === 'side' && c.spatial != null));
  const res = {
    pick, entry, rec: { ...rec0, seconds: +(L.length / sr).toFixed(1), gaps: recd.gaps },
    fps: { frames: ft.length, p50ms: q(ft, 0.5), p99ms: q(ft, 0.99), hitches33: ft.filter((x) => x > 33).length, meanFps: +(1000 / (ft.reduce((a, b) => a + b, 0) / Math.max(1, ft.length))).toFixed(1) },
    sndUpdateMs: { mean: +(stats.sndMs.reduce((a, b) => a + b, 0) / Math.max(1, stats.sndMs.length)).toFixed(3), p99: q(stats.sndMs, 0.99), max: q(stats.sndMs, 1) },
    workletCpu: { mean: cpu.length ? +(cpu.reduce((a, s) => a + s.cpu, 0) / cpu.length).toFixed(3) : null, max: cpu.length ? Math.max(...cpu.map((s) => s.cpuMax)) : null },
    gearSync: { frames: stats.sndFrames, mismatch: stats.gearMis },
    output: { peakDb: +(20 * Math.log10(pk + 1e-12)).toFixed(1), clipped: clip, clickWorst: +worst.toFixed(1), clickWindowsOver6: over6, stepRatioRaw: +rawWorst.toFixed(1), clicks: clickList, dropouts10ms: drops, recorderGaps: recd.gaps },
    samples: samples.map((x) => ({ ...x, tRec: +((x.t - recd.recT0) / 1000).toFixed(2) })),
    shifts: stats.shiftLog.length, layered: stats.layered,
    haptics: { sends: stats.hap.length, padShifts, shiftRumbles: hapShift, idleBeats, stats: stats.hapStats },
    cams, camOk, ab: { before: ab0, toggled: ab1, back: ab2, ok: ab0 !== ab1 && ab2 === ab0 },
    topKmh: Math.max(...samples.map((s) => s.kmh)), crashed: samples.some((s) => s.crashed), durS, errors: errs.slice(0, 8),
  };
  rep.bikes[bike] = res;
  console.log(`${bike.padEnd(8)} entry ${entry.engine}/${entry.mode} bike ${entry.bikeId} exhaust ${entry.innerExhaust} ${entry.ok ? 'OK' : 'MISMATCH'} · fps ${res.fps.meanFps} (p99 ${res.fps.p99ms} ms, ${res.fps.hitches33} hitches) · worklet cpu ${res.workletCpu.mean}/${res.workletCpu.max} · hub.update ${res.sndUpdateMs.mean} ms (p99 ${res.sndUpdateMs.p99}) · gear sync ${stats.sndFrames - stats.gearMis}/${stats.sndFrames} · out peak ${res.output.peakDb} dBFS clip ${clip} click ${res.output.clickWorst} drop ${drops} gaps ${recd.gaps} · cams ${camOk ? 'OK' : JSON.stringify(cams)} · A/B ${res.ab.ok ? 'OK' : JSON.stringify(res.ab)} · pad rumble ${hapShift}/${padShifts} shifts, ${idleBeats} idle beats · top ${res.topKmh} km/h${res.crashed ? ' (crashed)' : ''}`);
  if (clickList.length) console.log('  clicks > 6:', clickList.map((c) => `${c.t}s ×${c.ratio} (${c.phase})`).join(', '));
  if (errs.length) console.log('  errors:', errs.slice(0, 4).join(' | '));
}

const release = await acquireChromeSlot();
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', `--window-size=${opt.w},${opt.h}`] });
const rep = { date: new Date().toISOString(), gpu: null, bikes: {} };
try {
  const pr = await browser.newPage(); rep.gpu = await assertGpu(pr); await pr.close();
  for (const bike of BIKES) {
    try { await runBike(browser, base, bike, rep); } catch (e) { console.log(`${bike}: ERROR ${e.message}`); rep.bikes[bike] = { error: e.message }; }
    fs.writeFileSync(path.join(OUT, 'live.json'), JSON.stringify(rep, null, 1));
  }
} finally { await browser.close(); await server.close(); release(); }
const md = ['# Live ride-sound probe', '', `${rep.date} · GPU ${rep.gpu}`, '', '| bike | exhaust into ride | fps (p99 ms) | worklet CPU mean/max | hub.update ms | gear sync | out peak dBFS / clip | click / dropouts / gaps | cameras→listener | A/B | pad rumble (shifts / idle beats) |', '|---|---|---|---|---|---|---|---|---|---|---|'];
for (const [b, r] of Object.entries(rep.bikes)) {
  if (r.error) { md.push(`| ${b} | ERROR ${r.error} |`); continue; }
  md.push(`| ${b} | ${r.entry.innerExhaust} ${r.entry.ok ? '✓' : '✗'} | ${r.fps.meanFps} (${r.fps.p99ms}) | ${r.workletCpu.mean} / ${r.workletCpu.max} | ${r.sndUpdateMs.mean} (p99 ${r.sndUpdateMs.p99}) | ${r.gearSync.frames - r.gearSync.mismatch}/${r.gearSync.frames} | ${r.output.peakDb} / ${r.output.clipped} | ${r.output.clickWorst} / ${r.output.dropouts10ms} / ${r.output.recorderGaps} | ${r.cams.map((c) => `${c.cam}→${c.listener}${c.spatial != null ? `@${c.spatial}m` : ''}`).join(', ')} ${r.camOk ? '✓' : '✗'} | ${r.ab.ok ? '✓' : '✗'} | ${r.haptics.shiftRumbles}/${r.haptics.padShifts} · ${r.haptics.idleBeats} |`);
}
fs.writeFileSync(path.join(OUT, 'live.md'), md.join('\n') + '\n');
console.log(`→ ${OUT}`);
