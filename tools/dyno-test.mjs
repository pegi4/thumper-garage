// Rolling-road ("In gear") test: drives the garage engine panel like a user, per bike, in headless Chrome (GPU).
//
//   node tools/dyno-test.mjs [--bikes xr650r,dr650se] [--out build/dyno]
//
// Per bike: start the engine (S) → hold Z (clutch) → ↓ into 1st → Space (full throttle) → let Z go → shift
// through the gearbox to top gear at the redline (↑; 1→2, 3→4, 4→5… clutchless with the throttle-cut, 2→3 with the clutch and a roll-off)
// and checks: the rpm drop on each up-shift matches the ratio step, road speed rises gear after gear, the 3D rear
// and front wheels turn at road speed (rig rotation = ∫ v/r dt), shift events reach the hub without triggering
// an artificial click, SoundHub.update got gear/clutch/speed, the engaged gear glows in x-ray, slow motion slows the wheels,
// the A/B exhaust toggle works in gear, engine braking with the throttle shut, neutral via the panel button
// + coast-down, ↓ from neutral at speed refused when 1st would over-rev, a gear button at a
// standstill latching the clutch in (mouse users: no instant stall), a stall when the clutch is let out in 3rd at a
// standstill (with the hint), the starter interlock in gear, a held ↑ (key auto-repeat) = one shift, no console errors.
// Top speed (WOT held in top gear until the speed settles, --topRec 7 s recorded from the hub output + the engine voice):
// drag-limited bikes hold a steady rpm with no ignition cut; limiter-bound ones (XR650R in 5th) cut the same share of
// cycles in the sound as in the physics; no level stutter in the engine voice; clean output → <bike>-topspeed.wav/.png.
// Six-speed SM 610 i.e.: the selector, shift ledger, ratio drops and top-gear checks use its 6-speed box.
// Tomos APN 6 (4-speed magneto two-stroke): shifts at the factory 15/25/35 km/h points, 48 ±2 km/h target under load,
// no artificial shift sounds reach the engine, physical worklet sound continues at top with no ignition cuts/NaN/stutter.
// Screenshots + results.json → --out (default build/dyno/).
// Uses tools/chrome-lock.mjs (max 2 Chromes on fado, GPU only).
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { writeWav, spectrogramPng } from './audio-analyze.mjs';

const args = process.argv.slice(2);
// The automatic A35 has a dedicated Drive test in a35-browser-test.mjs.
const opt = { out: 'build/dyno', bikes: 'xr650r,xr650l,xt600,dr650se,nx650,tomos_apn6,sm610,sx125,vit401g1,fz6,vit401g2,f900xr', w: 1500, h: 920 };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const BIKES = opt.bikes.split(',').filter(Boolean);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(root, opt.out);
fs.mkdirSync(OUT, { recursive: true });

const ordinalG = (g) => `${g}${['st', 'nd', 'rd'][g - 1] || 'th'}`;

/**
 * Record `sec` s of what the user hears at the current state: the hub's final stage (after the soft clipper) and the
 * engine voice alone (the physical engine's trim node, before the compressor / ride layers), plus a per-update log of
 * the physics' ignition cut (EngineSim._cut) and the sound's (worklet viz frame [36] = limitCut).
 */
async function recordTopSpeed(page, sec) {
  const r = await page.evaluate(async (sec) => {
    const a = window.__app, snd = a.sound, inner = snd.inner, ctx = inner.context, eng = a.engine;
    if (!window.__dynoRecMod) {
      const code = 'class R extends AudioWorkletProcessor{process(i){const x=i[0];if(x&&x.length){this.port.postMessage([x[0].slice(0),(x[1]||x[0]).slice(0),currentFrame]);}return true;}}registerProcessor("dyno-rec",R);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      window.__dynoRecMod = true;
    }
    const mk = (src) => {
      const node = new AudioWorkletNode(ctx, 'dyno-rec', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' });
      const sink = ctx.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(ctx.destination);
      src.connect(node);
      const S = { L: [], R: [], last: null, gaps: 0, node, src, sink };
      node.port.onmessage = (e) => { const [l, r, cf] = e.data; if (S.last != null && cf !== S.last + 128) S.gaps++; S.last = cf; S.L.push(l); S.R.push(r); };
      return S;
    };
    const out = mk(snd._clip || inner.output), engTap = mk(inner._trim || inner.output);
    const log = [];
    const su = snd.update;
    snd.update = function (f) { const x = su.call(this, f); const fr = this.getVisualState?.()?.frame; log.push([eng.sim.rpm, eng.sim._cut ? 1 : 0, fr ? fr[36] : 0, eng.dyno.kmh, eng.dyno.gear]); return x; };
    await new Promise((res) => setTimeout(res, sec * 1000));
    snd.update = su;
    for (const S of [out, engTap]) { try { S.src.disconnect(S.node); S.node.disconnect(); S.sink.disconnect(); } catch { /* */ } }
    const cat = (arr) => { const n = arr.length * 128, o = new Float32Array(n); arr.forEach((b, i) => o.set(b, i * 128)); return o; };
    const enc = (x) => { const b = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
    return { sr: ctx.sampleRate, L: enc(cat(out.L)), R: enc(cat(out.R)), E: enc(cat(engTap.L)), gaps: out.gaps, log };
  }, sec);
  const dec = (s) => new Float32Array(new Uint8Array(Buffer.from(s, 'base64')).buffer);
  return { sr: r.sr, L: dec(r.L), R: dec(r.R), E: dec(r.E), gaps: r.gaps, log: r.log };
}

/** Top-speed hold: drag-limited vs limiter-bound, physics vs sound cut duty, engine-voice stutter, output sanity. */
function analyzeTopSpeed(top, p) {
  const lg = top.log.slice(Math.floor(top.log.length * 0.1)); // skip the first frames (taps settling)
  const rpm = lg.map((r) => r[0]);
  const physDuty = lg.filter((r) => r[1]).length / lg.length, audioDuty = lg.filter((r) => r[2] === 1).length / lg.length;
  const last = lg.at(-1) || [0, 0, 0, 0, 0];
  const ratio = p.primary * p.ratios[last[4] - 1] * p.final;
  const kmhAtLimiter = last[4] > 0 ? ((p.limiter * Math.PI / 30) / ratio) * p.rR * 3.6 : 0;
  const rpmMax = Math.round(Math.max(...rpm)), rpmMin = Math.round(Math.min(...rpm));
  const limiterBound = physDuty > 0.02 || rpmMax > p.limiter - 250;
  // engine voice: 100 ms RMS (dB), linear trend removed (the speed may still creep up), SD over the hold
  const x = top.E, sr = top.sr, w = Math.round(0.1 * sr), Rr = [];
  for (let i = Math.round(0.3 * sr); i + w <= x.length; i += w) { let e = 0; for (let j = i; j < i + w; j++) e += x[j] * x[j]; Rr.push(10 * Math.log10(e / w + 1e-12)); }
  const n = Rr.length, mx = (n - 1) / 2, my = Rr.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0; Rr.forEach((v, i) => { sxy += (i - mx) * (v - my); sxx += (i - mx) ** 2; });
  const b = sxx > 0 ? sxy / sxx : 0;
  const stutterDb = Math.sqrt(Rr.reduce((s, v, i) => s + (v - my - b * (i - mx)) ** 2, 0) / Math.max(1, n));
  let nan = 0, peak = 0, e2 = 0;
  for (const ch of [top.L, top.R]) for (const v of ch) { if (!Number.isFinite(v)) { nan++; continue; } const a = Math.abs(v); if (a > peak) peak = a; e2 += v * v; }
  let logNan = 0;
  for (const r of top.log) for (const v of r) if (!Number.isFinite(v)) logNan++;
  const minWinDb = Rr.length ? Math.min(...Rr) : -Infinity;
  return { physDuty, audioDuty, rpmMin, rpmMax, kmh: last[3], gear: last[4], kmhAtLimiter, limiterBound, stutterDb, minWinDb, nan, logNan, peak, peakDb: 20 * Math.log10(peak + 1e-12), outDb: 10 * Math.log10(e2 / (2 * top.L.length) + 1e-12), gaps: top.gaps };
}

const results = [];
let failed = 0;
function check(bike, name, ok, detail = '', soft = false) {
  results.push({ bike, name, ok: !!ok, soft, detail });
  if (!ok && !soft) failed++;
  console.log(`${ok ? 'PASS' : soft ? 'WARN' : 'FAIL'}  [${bike}] ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const releaseSlot = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
// no --autoplay-policy flag: the audio unlocks from the real (trusted) key press that starts the engine
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS] });

try {
  {
    const probe = await browser.newPage();
    console.log('[gpu]', await assertGpu(probe));
    await probe.close();
  }
  for (const bike of BIKES) {
    const page = await browser.newPage();
    await page.setViewport({ width: +opt.w, height: +opt.h });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console.error] ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
    const E = (fn, ...a) => page.evaluate(fn, ...a);
    const until = (expr, timeout = 10000) => page.waitForFunction(expr, { timeout, polling: 30 }).then(() => true, () => false);
    const shot = async (label) => { const f = path.join(OUT, `${bike}-${label}.png`); await page.screenshot({ path: f }); return f; };
    const snap = () => E(() => {
      const a = window.__app, e = a.engine, d = e.dyno, c = a.sound?.controls || {};
      return {
        rpm: e.sim.rpm, running: e.sim.running, stalled: !!e.sim.stalled, gear: d.gear, kmh: d.kmh, v: d.v, lever: e.lever, eng: d.engagement, locked: d.locked,
        wheelR: e.wheelR, wheelF: e.wheelF, rigR: a.model.rig.rearWheel?.rotation.z, rigF: a.model.rig.frontWheel?.rotation.z,
        sGear: c.gear, sClutch: c.clutch, sSpeed: c.speed, sRunning: c.running, sfx: (window.__sfx || []).slice(), innerSfx: (window.__innerSfx || []).slice(), layered: a.sound?.stats?.layered ?? 0,
        soundKind: a.sound?.kind, soundMode: a.sound?.mode, stats: { ...e.dynoStats, hints: e.dynoStats.hints.slice() },
        glow: e.highlight.overlays.length, timeScale: e.timeScale,
      };
    });
    try {
      // fresh state: no remembered rider load; left side (chain side), x-ray on
      await page.goto(`${base}?bike=${bike}&view=left&xray=1`, { waitUntil: 'load', timeout: 60000 });
      await E(() => { try { localStorage.removeItem('tg.dynoLoad'); } catch { /* */ } });
      await until('window.__ready === true', 60000);
      await sleep(400);
      if (await E(() => window.__app.viewer.turntable)) await page.keyboard.press('t');
      const p = await E(() => { const d = window.__app.engine.dyno; return { ratios: d.p.ratios, primary: d.p.primary, final: d.p.final, rR: d.p.rR, rF: d.p.rF, gears: d.p.gears, redline: window.__app.engine._redline, limiter: window.__app.engine._limiterRpm, idle: window.__app.engine._idle, gear: d.gear }; });
      const isApn = bike === 'tomos_apn6';
      const factoryShiftKmh = isApn ? [15, 25, 35] : null;
      check(bike, 'default is neutral', p.gear === 0, `${p.gears} gears ${p.ratios.join('/')}, primary ${p.primary}, final ${p.final.toFixed(3)}, rR ${p.rR.toFixed(3)} m`);
      const expectedGears = isApn ? 4 : ['sm610', 'sx125', 'vit401g1', 'fz6', 'vit401g2', 'f900xr'].includes(bike) ? 6 : 5;
      const segLabel = ['1', 'N', ...Array.from({ length: expectedGears - 1 }, (_, i) => String(i + 2))].join(' ');
      check(bike, 'gearbox matches the model', p.gears === expectedGears && p.ratios.length === expectedGears, `${p.gears} gears`);
      check(bike, `gear selector shows ${segLabel}`, (await E(() => [...document.querySelectorAll('.gear-seg')].map((b) => b.textContent).join(' '))) === segLabel);
      if (isApn) {
        const overall = p.ratios.map((r) => p.primary * r * p.final);
        check(bike, 'measured gearing is the 4-speed APN box (overall 50 / 26 / 18.5 / 14.3)', p.gears === 4 && [50, 26, 18.5, 14.3].every((v, i) => Math.abs(overall[i] - v) < 0.2), overall.map((v) => v.toFixed(2)).join(' / '));
      }
      if (bike === 'sx125') {
        const ratios = [33 / 11, 30 / 15, 27 / 18, 24 / 20, 27 / 25, 22 / 23];
        check(bike, 'Euro 5 six-speed ratios and 13/62 sprockets',
          ratios.every((r, i) => Math.abs(r - p.ratios[i]) < 1e-6) &&
          Math.abs(p.primary - 69 / 29) < 1e-6 && Math.abs(p.final - 62 / 13) < 1e-6);
      }

      if (bike === 'vit401g1') {
        const ratios = [32 / 12, 26 / 14, 27 / 19, 24 / 21, 22 / 23, 21 / 25];
        check(bike, 'Gen 1 six-speed ratios, primary drive and 15/45 sprockets',
          ratios.every((r, i) => Math.abs(r - p.ratios[i]) < 1e-6) &&
          Math.abs(p.primary - 80 / 30) < 1e-6 && p.final === 3);
      }

      if (bike === 'fz6') {
        const ratios = [37 / 13, 37 / 19, 28 / 18, 32 / 24, 25 / 21, 26 / 24];
        check(bike, '5VX6 six-speed ratios, primary drive and 16/46 sprockets',
          ratios.every((r, i) => Math.abs(r - p.ratios[i]) < 1e-6) &&
          Math.abs(p.primary - 86 / 44) < 1e-6 && p.final === 46 / 16);
      }

      if (bike === 'vit401g2' || bike === 'f900xr') {
        const vit = bike === 'vit401g2';
        const ratios = vit ? [32 / 12, 26 / 14, 27 / 19, 24 / 21, 22 / 23, 21 / 25]
          : [2.833, 2.067, 1.600, 1.308, 1.103, 0.968];
        check(bike, vit ? 'F1303X1 gearbox and 14/43 sprockets' : '0K21 gearbox and 17/44 sprockets',
          ratios.every((r,i) => Math.abs(r - p.ratios[i]) < 1e-6) &&
          Math.abs(p.primary - (vit ? 86 / 33 : 1.821)) < 1e-6 && p.final === (vit ? 43 / 14 : 44 / 17));
      }

      // ── start (trusted key press = audio unlock) ──
      await page.keyboard.press('s');
      let ok = await until('window.__app.engine.sim.running === true', 9000);
      if (!ok) { await page.keyboard.press('s'); ok = await until('window.__app.engine.sim.running === true', 9000); }
      check(bike, 'engine starts', ok);
      await until('window.__app.soundUnlocked === true', 5000);
      await E(() => {
        window.__sfx = []; window.__innerSfx = [];
        const h = window.__app.sound;
        if (h && !h.__dynoWrapped) { const o = h.sfx.bind(h); h.sfx = (n, s) => { window.__sfx.push(n); return o(n, s); }; h.__dynoWrapped = true; }
        const inner = h?.inner;
        if (inner && !inner.__dynoWrapped) { const o = inner.sfx.bind(inner); inner.sfx = (n, s) => { window.__innerSfx.push(n); return o(n, s); }; inner.__dynoWrapped = true; }
      });
      await sleep(1800); // settle at idle

      // ── 1st: clutch in, ↓, throttle, clutch out ──
      await page.keyboard.down('z');
      await sleep(150);
      await page.keyboard.press('ArrowDown');
      check(bike, '↓ from neutral selects 1st', (await snap()).gear === 1);
      await page.keyboard.down('Space');
      await sleep(250);
      await page.keyboard.up('z');
      const s1 = await snap();
      const w0 = s1.rigR;
      const shiftsAt = [];
      for (let g = 1; g < p.gears; g++) {
        // The road bikes can balance drag before redline. Shift close to
        // peak power or the configured automatic shift point in Ride.
        const target = bike === 'fz6' ? 12000 : bike === 'vit401g2' ? 8500 :
          bike === 'f900xr' ? (g === 1 ? 7000 : 8100) : p.redline - 250;
        const reached = isApn
          ? await until(`window.__app.engine.dyno.kmh >= ${factoryShiftKmh[g - 1]} && window.__app.engine.dyno.gear === ${g} && window.__app.engine.dyno.locked`, 20000)
          : await until(`window.__app.engine.sim.rpm > ${target} && window.__app.engine.dyno.gear === ${g} && window.__app.engine.dyno.locked`, 20000);
        if (!reached) { check(bike, isApn ? `reach ${factoryShiftKmh[g - 1]} km/h factory shift point in gear ${g}` : `reach ${target} rpm in gear ${g}`, false, JSON.stringify(await snap())); break; }
        if (g === 3 && !isApn) {
          await shot('3rd-xray');
          await E(() => window.__app.setView('engine')); await sleep(900);
          await shot('3rd-xray-engine-closeup');
          await E(() => window.__app.setView('left'));
        }
        const before = await snap();
        if (g === 2) { // clutch shift: roll off, clutch, ↑, clutch out, back on the gas
          await page.keyboard.up('Space');
          await page.keyboard.down('z');
          await sleep(90);
          await page.keyboard.press('ArrowUp');
          await sleep(60);
          await page.keyboard.up('z');
          await page.keyboard.down('Space');
        } else await page.keyboard.press('ArrowUp'); // clutchless, throttle pinned (shift cut)
        await until(`window.__app.engine.dyno.shiftLog.length >= ${g + 1}`, 4000);
        shiftsAt.push(before);
      }
      if (isApn) {
        await shot('4th-xray');
        await E(() => window.__app.setView('engine')); await sleep(900);
        await shot('4th-xray-engine-closeup');
        await E(() => window.__app.setView('left'));
      }
      // let top gear pull for a moment
      await sleep(1500);
      const s5 = await snap();
      await shot(ordinalG(p.gears));
      const log = await E(() => window.__app.engine.dyno.shiftLog.map((e) => ({ from: e.from, to: e.to, kind: e.kind, rpmBefore: e.rpmBefore, rpmAfter: e.rpmAfter, vBefore: e.vBefore, vAfter: e.vAfter, t: e.t })));
      check(bike, 'reached top gear', s5.gear === p.gears, `gear ${s5.gear}, ${s5.kmh.toFixed(1)} km/h @ ${s5.rpm.toFixed(0)} rpm`);
      const ups = log.filter((e) => e.from > 0 && e.to === e.from + 1);
      check(bike, `${p.gears - 1} up-shifts logged`, ups.length === p.gears - 1, ups.map((e) => `${e.from}→${e.to} ${e.kind}`).join(', '));
      if (isApn) {
        const pts = ups.map((e) => e.vBefore * 3.6);
        check(bike, 'upshifts select gears at factory 15 / 25 / 35 km/h points', ups.length === 3 && pts.every((v, i) => Math.abs(v - factoryShiftKmh[i]) <= 2), `${pts.map((v) => v.toFixed(1)).join(' → ')} km/h (${ups.map((e) => `${e.from}→${e.to}`).join(', ')})`);
      }
      for (const e of ups) {
        const step = p.ratios[e.to - 1] / p.ratios[e.from - 1];
        const drop = e.rpmAfter / e.rpmBefore;
        const exp = e.rpmBefore * step * (e.vAfter / Math.max(0.1, e.vBefore));
        const err = Math.abs(e.rpmAfter - exp) / exp;
        // clutchless: the dogs snap the rpm onto the new ratio within ~80 ms (raw drop ≈ ratio step); with the clutch it
        // slips back in over the friction zone while the bike keeps pulling, so only the speed-corrected rpm is compared
        check(bike, `${e.from}→${e.to} rpm drop matches the ratio step`, err < 0.05 && (e.kind === 'clutch' || Math.abs(drop - step) < 0.09),
          `${e.rpmBefore.toFixed(0)}→${e.rpmAfter.toFixed(0)} rpm (×${drop.toFixed(3)} vs ratio ×${step.toFixed(3)}; speed-corrected ${exp.toFixed(0)}, err ${(err * 100).toFixed(1)} %) ${(e.vBefore * 3.6).toFixed(1)}→${(e.vAfter * 3.6).toFixed(1)} km/h, ${e.kind}, settled in ${(e.t * 1000).toFixed(0)} ms`);
      }
      const speeds = ups.map((e) => e.vAfter);
      check(bike, 'road speed rises gear after gear', speeds.every((v, i) => i === 0 || v > speeds[i - 1]) && s5.v > speeds[speeds.length - 1] * 0.98, speeds.map((v) => (v * 3.6).toFixed(0)).join(' → ') + ` → ${s5.kmh.toFixed(0)} km/h`);
      const dW = s5.rigR - w0;
      check(bike, 'rear wheel rotates forward (pose = engine wheel angle)', dW < -2 * Math.PI * 5 && Math.abs(s5.rigR - s5.wheelR) < 1e-6, `Δ ${(dW / (2 * Math.PI)).toFixed(1)} turns`);
      check(bike, 'front wheel rotates too (on its roller)', s5.rigF < -2 * Math.PI * 3, `${(s5.rigF / (2 * Math.PI)).toFixed(1)} turns`);
      const nShift = s5.sfx.filter((n) => n === 'shift').length;
      check(bike, 'hub receives each shift event', nShift >= p.gears && s5.stats.shift >= p.gears, `hub events: ${s5.sfx.join(',')}`);
      check(bike, 'engine sound is the physical AudioWorklet', s5.soundKind === 'physical' && s5.soundMode === 'worklet', `${s5.soundKind}/${s5.soundMode}`);
      check(bike, 'SoundHub gets gear / clutch / speed', s5.sGear === p.gears && s5.sClutch > 0.95 && Math.abs(s5.sSpeed - s5.v) < 2 && s5.sRunning === 1, `gear ${s5.sGear} clutch ${s5.sClutch?.toFixed(2)} speed ${s5.sSpeed?.toFixed(1)} m/s`);
      check(bike, 'engaged gear pair glows in x-ray', s5.glow >= 2, `${s5.glow} overlay meshes`);

      // ── top speed: WOT in top gear until the speed settles, then record what the user hears ──
      {
        let k0 = (await snap()).kmh; const tS = Date.now();
        for (;;) { await sleep(1000); const k1 = (await snap()).kmh; if (Math.abs(k1 - k0) < 0.3 || Date.now() - tS > 16000) break; k0 = k1; }
        const top = await recordTopSpeed(page, +opt.topRec || 7);
        const st = analyzeTopSpeed(top, p);
        writeWav(path.join(OUT, `${bike}-topspeed.wav`), top.L, top.R, top.sr);
        spectrogramPng(path.join(OUT, `${bike}-topspeed.png`), top.L.subarray(0, Math.min(top.L.length, 3 * top.sr)), top.sr, { hop: 96, N: 2048, h: 300 });
        const head = `${st.kmh.toFixed(1)} km/h in ${ordinalG(st.gear)}, ${st.rpmMin}–${st.rpmMax} rpm (limiter ${p.limiter}; ${st.kmhAtLimiter.toFixed(0)} km/h at the limiter)`;
        if (st.limiterBound) {
          // geared short (e.g. XR650R in 5th): a real bike holds the limiter — the CDI cuts the sparks the drag doesn't need.
          // The sound must cut the cycles the physics cuts (it used to latch the cut until 180 rpm under the limiter:
          // 2× the cuts + dead spells up to 1.3 s of motoring at full speed — build/topspeed-sound/FIX.md)
          check(bike, 'top speed: limiter-bound — the sound cuts the cycles the physics cuts', st.audioDuty <= 1.35 * st.physDuty + 0.02 && st.audioDuty >= 0.6 * st.physDuty - 0.02,
            `${head}; cut duty physics ${(st.physDuty * 100).toFixed(1)} % vs sound ${(st.audioDuty * 100).toFixed(1)} %`);
        } else {
          // drag-limited: power = road load below the limiter → a steady rpm and a steady sound, no cut at all
          check(bike, 'top speed: drag-limited — steady rpm, no ignition cut in the sound', st.rpmMax - st.rpmMin < 90 && st.audioDuty < 0.01 && st.physDuty === 0,
            `${head}; sound cut duty ${(st.audioDuty * 100).toFixed(1)} %`);
        }
        // the engine voice itself (tapped before the hub's compressor / ride layers): level stutter over 100 ms windows
        // (stock: steady 0.2–0.3 dB, limiter-bound ≈ 0.4–0.5 dB; the latched cut measured 0.7–1.0 dB)
        check(bike, 'top speed: no stutter in the engine sound', st.stutterDb < 0.6, `100 ms level SD ${st.stutterDb.toFixed(2)} dB (engine tap), output ${st.outDb.toFixed(1)} dBFS, peak ${st.peakDb.toFixed(1)} dBFS → ${bike}-topspeed.wav`);
        check(bike, 'top speed: output clean (no NaN, no clipping, no dropped blocks)', st.nan === 0 && st.peak < 0.999 && st.gaps === 0, `NaN ${st.nan}, peak ${st.peak.toFixed(3)}, recorder gaps ${st.gaps}`, st.gaps > 0 && st.nan === 0 && st.peak < 0.999);
        if (isApn) {
          check(bike, 'APN top speed target 48 ±2 km/h under load', Math.abs(st.kmh - 48) <= 2, `${st.kmh.toFixed(1)} km/h in gear ${st.gear}`);
          check(bike, 'APN top speed: continued physical sound (no silent 100 ms windows)', st.minWinDb > -50 && st.outDb > -45 && st.peak > 0.02, `min window ${st.minWinDb.toFixed(1)} dB, output ${st.outDb.toFixed(1)} dBFS, peak ${st.peakDb.toFixed(1)} dBFS`);
          check(bike, 'APN top speed: no ignition cuts (magneto, no limiter)', st.physDuty === 0 && st.audioDuty < 0.01, `physics cut ${(st.physDuty * 100).toFixed(1)} %, sound cut ${(st.audioDuty * 100).toFixed(1)} %`);
          check(bike, 'APN top speed: no NaN in sound or telemetry, no stutter', st.nan === 0 && st.logNan === 0 && st.stutterDb < 0.6, `audio NaN ${st.nan}, telemetry NaN ${st.logNan}, 100 ms SD ${st.stutterDb.toFixed(2)} dB`);
        }
      }

      // ── slow motion: wheels slow down with the crank (sim stays real time) ──
      await page.keyboard.press(','); await page.keyboard.press(',');
      const sm0 = await snap(); const t0 = Date.now();
      await sleep(1000);
      const sm1 = await snap(); const dt = (Date.now() - t0) / 1000;
      const expW = -((sm0.v + sm1.v) / 2 / p.rR) * dt * sm1.timeScale;
      const gotW = sm1.wheelR - sm0.wheelR;
      check(bike, 'slow motion 1/10 slows the wheels', sm1.timeScale === 0.1 && Math.abs(gotW - expW) < Math.abs(expW) * 0.35 + 0.05, `Δ ${gotW.toFixed(2)} rad vs ${expW.toFixed(2)} expected at ×${sm1.timeScale}`);
      await page.keyboard.press('.'); await page.keyboard.press('.');

      // ── A/B exhaust in gear ──
      const ab0 = await E(() => window.__app.sound?.abState?.().active);
      await page.keyboard.press('a'); await sleep(250);
      const ab1 = await E(() => ({ active: window.__app.sound?.abState?.().active, gear: window.__app.sound?.controls?.gear, running: window.__app.engine.sim.running }));
      check(bike, 'A/B exhaust toggle works in gear', ab1.active !== ab0 && ab1.gear === p.gears && ab1.running, `${ab0} → ${ab1.active}`);
      await page.keyboard.press('a'); await sleep(150);

      // ── neutral is between 1st and 2nd: N from top gear is refused ──
      const den0 = (await snap()).stats.denied;
      await page.keyboard.press('n');
      const sd = await snap();
      check(bike, 'N from top gear refused (neutral sits between 1 and 2)', sd.gear === p.gears && sd.stats.denied === den0 + 1, sd.stats.hints.at(-1) || '');

      // ── engine braking ──
      await page.keyboard.up('Space');
      await sleep(300);
      const eb0 = await snap(); await sleep(1500); const eb1 = await snap();
      check(bike, 'engine braking with the throttle shut in gear', eb1.kmh < eb0.kmh - 3 && eb1.gear === p.gears && eb1.locked && eb1.rpm > p.idle, `${eb0.kmh.toFixed(1)} → ${eb1.kmh.toFixed(1)} km/h in 1.5 s, ${eb1.rpm.toFixed(0)} rpm`);
      const decelGear = (eb0.kmh - eb1.kmh) / 1.5;

      // ── neutral through the panel button and coast-down ──
      await page.click('.gear-seg[data-g="0"]');
      await sleep(300);
      const n0 = await snap(); await sleep(1500); const n1 = await snap();
      const decelN = (n0.kmh - n1.kmh) / 1.5;
      check(bike, 'neutral button: speed coasts down slower than engine braking', n1.gear === 0 && n1.sfx.includes('neutral') && n1.kmh < n0.kmh && decelN < decelGear, `${n0.kmh.toFixed(1)} → ${n1.kmh.toFixed(1)} km/h (${decelN.toFixed(1)} vs ${decelGear.toFixed(1)} km/h/s in gear), idle ${n1.rpm.toFixed(0)} rpm`);
      // ↓ from neutral while the rollers still turn fast: 1st would over-rev → refused (it used to drag the engine to 10–13k rpm)
      {
        const need = await E(() => { const e = window.__app.engine; return e.dyno.rpmInGear(1) - e._limiterRpm; });
        const dn0 = (await snap()).stats.denied;
        await page.keyboard.press('ArrowDown'); await sleep(250);
        const q = await snap();
        if (need > 400) check(bike, '↓ from N at speed refused when 1st would over-rev', q.gear === 0 && q.stats.denied === dn0 + 1 && q.rpm < p.limiter + 200, `${q.kmh.toFixed(0)} km/h, ${q.rpm.toFixed(0)} rpm — ${q.stats.hints.at(-1) || ''}`);
        else { check(bike, '↓ from N at speed (1st fits)', q.rpm < p.limiter + 400, `${q.kmh.toFixed(0)} km/h gear ${q.gear} ${q.rpm.toFixed(0)} rpm`, true); await page.click('.gear-seg[data-g="0"]'); }
      }

      // ── stop the rollers, drop 3rd in at a standstill → stall + hint ──
      await E(() => window.__app.engine.setBrake(true));
      await until('window.__app.engine.dyno.v < 0.05', 20000);
      await E(() => window.__app.engine.setBrake(false));
      await sleep(400);
      // mouse user: a gear button at a standstill pulls the clutch in for them (no instant stall), slider latched
      await page.click('.gear-seg[data-g="1"]');
      await sleep(700);
      const la = await snap();
      check(bike, 'gear button at a standstill latches the clutch in (no stall)', la.gear === 1 && la.running && la.lever > 0.95 && /Clutch pulled in for you/.test(la.stats.hints.at(-1) || ''), `gear ${la.gear} lever ${la.lever.toFixed(2)} running ${la.running}`);
      await page.click('.gear-seg[data-g="0"]'); await sleep(200);
      // clutch let out in 3rd at a standstill (Z held while clicking 3rd, then released, no throttle) → stall + hint
      await page.keyboard.down('z'); await sleep(150);
      await page.click('.gear-seg[data-g="3"]');
      await sleep(150);
      await page.keyboard.up('z');
      const stalled = await until('window.__app.engine.sim.stalled === true && !window.__app.engine.sim.running', 5000);
      await sleep(250);
      const st = await snap();
      check(bike, 'clutch let out in 3rd at a standstill stalls the engine, with a hint', stalled && /too tall/.test(st.stats.hints.join(' ') + (await E(() => document.querySelector('.toast, .toasts')?.textContent || ''))), st.stats.hints.at(-1) || '(no hint)');
      await shot('stalled');
      // starter interlock: in gear with the clutch out the starter won't turn
      const h0 = st.stats.hints.length;
      await page.keyboard.press('s'); await sleep(400);
      const si = await snap();
      check(bike, 'starter interlock in gear (hint, no start)', !si.running && !(await E(() => window.__app.engine.sim.starting)) && si.stats.hints.length > h0, si.stats.hints.at(-1) || '');
      // with the clutch held it starts in gear
      await page.keyboard.down('z'); await sleep(200);
      await page.keyboard.press('s');
      const restarted = await until('window.__app.engine.sim.running === true', 9000);
      check(bike, 'starts in gear with the clutch pulled', restarted);
      await page.click('.gear-seg[data-g="0"]');
      // holding ↑ (key auto-repeat) is one click of the shift lever, not a run through the box
      await sleep(200);
      await page.keyboard.down('ArrowUp'); await sleep(60);
      for (let i = 0; i < 10; i++) { await page.keyboard.down('ArrowUp'); await sleep(35); } // repeat=true keydowns
      await page.keyboard.up('ArrowUp'); await sleep(150);
      check(bike, 'held ↑ (auto-repeat) = one shift', (await snap()).gear === 2, `gear ${(await snap()).gear}`);
      await page.click('.gear-seg[data-g="0"]'); await page.keyboard.up('z');
      await sleep(300);
      const end = await snap();
      const observed = await E(() => window.__app.sound?.inner?.__dynoWrapped === true);
      check(bike, 'no artificial shift or neutral sounds reach the engine or layer',
        observed && !end.innerSfx.some((n) => n === 'shift' || n === 'neutral') && end.layered === 0,
        `observed engine: ${observed}, engine effects: ${end.innerSfx.join(',') || '(none)'}, layered ${end.layered}`);
      const errs = errors.filter((e) => !/favicon|AudioContext was not allowed/i.test(e));
      check(bike, 'no console errors', errs.length === 0, errs.slice(0, 5).join(' | '));
    } catch (e) {
      check(bike, 'test run', false, String(e?.stack || e).slice(0, 600));
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
  releaseSlot();
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ when: new Date().toISOString(), failed, results }, null, 1));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed, ${failed} failed${results.some((r) => !r.ok && r.soft) ? ' (+ warnings)' : ''} → ${OUT}`);
process.exit(failed ? 1 : 0);
