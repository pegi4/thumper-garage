// Regression: Tomos A35 two-speed automatic in the real browser (rolling road + Ride free).
//   node tools/a35-browser-test.mjs [--shots] [--out build/a35-browser]
// Uses tools/chrome-lock.mjs and a real Vite loopback server. Logs/results (and optional shots)
// go under ignored build/ only. No browser is started at import time.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
let outArg = 'build/a35-browser', SHOTS = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--shots') SHOTS = true;
  else if (args[i] === '--out') outArg = args[++i];
  else throw new Error(`Unknown argument: ${args[i]}`);
}
const OUT = path.resolve(root, outArg);
if (!OUT.startsWith(path.resolve(root, 'build') + path.sep)) throw new Error('--out must be inside build/');
fs.mkdirSync(OUT, { recursive: true });
const logs = [];
const log = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); logs.push(s); console.log(s); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = {};
let fatal = null, errors = [];
let release = null, server = null, browser = null;

async function tap(page, selector) {
  const h = await page.$(selector);
  assert.ok(h, `missing ${selector}`);
  await h.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  await sleep(80);
  await h.tap();
}
async function shot(page, name) {
  if (!SHOTS) return;
  const f = path.join(OUT, `${name}.jpg`);
  await page.screenshot({ path: f, quality: 82 });
  log(`shot ${name}`);
}

async function installSpy(page, mode) {
  await page.evaluate((mode) => {
    const app = window.__app, v = app.viewer, snd = app.sound;
    if (window.__a35Spy?.orig) v.frame = window.__a35Spy.orig;
    if (snd && !snd.__a35SfxOrig) {
      snd.__a35SfxOrig = snd.sfx.bind(snd);
      snd.sfx = function (name, ...rest) {
        try { window.__a35Spy?.sfx?.push(String(name)); } catch { /* */ }
        return snd.__a35SfxOrig(name, ...rest);
      };
    }
    const orig = v.frame;
    const spy = window.__a35Spy = { mode, orig, active: true, frames: [], shifts: [], sfx: [] };
    let prevGear, prevRpm, prevKmh;
    v.frame = function (...a) {
      const r = orig.apply(this, a);
      const s = window.__a35Spy;
      if (!s || !s.active || s.mode !== mode) return r;
      const ride = app.ride, eng = app.engine;
      let gear, kmh, rpm, running;
      if (mode === 'garage') {
        const d = eng?.dyno;
        gear = d?.gear; kmh = d?.kmh; rpm = eng?.sim?.rpm; running = !!eng?.sim?.running;
      } else {
        const p = ride?.phys;
        gear = p?.gear; kmh = (p?.forwardSpeed ?? p?.speed ?? 0) * 3.6; rpm = ride?.engine?.rpm; running = !!ride?.engine?.running;
      }
      const snd = app.sound, inner = snd?.inner;
      const vf = inner?.getVisualState?.()?.frame;
      const st = inner?.stats, c = snd?.controls;
      const check = (x) => (typeof x === 'number' && !Number.isFinite(x) ? 1 : 0);
      let nonfin = check(gear) + check(kmh) + check(rpm);
      if (vf) for (let i = 0; i < vf.length; i++) nonfin += check(vf[i]);
      if (c) for (const k in c) nonfin += check(c[k]);
      if (st) for (const k in st) if (typeof st[k] === 'number') nonfin += check(st[k]);
      const rec = {
        t: performance.now(), gear, kmh, rpm, running,
        c: c ? [c.rpm, c.throttle, c.load, c.gear, c.clutch, c.speed, c.running] : null,
        ft: vf ? vf[1] : null, w: vf ? vf[4] : null,
        ready: !!inner?.ready, kind: snd?.kind, mode: snd?.mode,
        ctx: inner?.context?.state, stN: st ? Object.keys(st).length : 0,
        layered: snd?.stats?.layered ?? null, fallback: snd?.stats?.fallbacks ?? null, nonfin,
      };
      spy.frames.push(rec);
      if (spy.frames.length > 8000) spy.frames.shift();
      if (prevGear !== undefined && gear !== prevGear) {
        spy.shifts.push({ t: rec.t, from: prevGear, to: gear, kmh, rpmBefore: prevRpm, rpmAfter: rpm, kmhBefore: prevKmh });
      }
      prevGear = gear; prevRpm = rpm; prevKmh = kmh;
      return r;
    };
  }, mode);
}

async function readSpy(page, mode) {
  return page.evaluate((mode) => {
    const spy = window.__a35Spy;
    if (!spy || spy.mode !== mode) return null;
    spy.active = false;
    const frames = spy.frames.slice(), uniq = (k) => [...new Set(frames.map((f) => f[k]))];
    let ftChanges = 0, minFt = null, maxFt = null;
    for (let i = 0; i < frames.length; i++) {
      const ft = frames[i].ft;
      if (typeof ft !== 'number') continue;
      if (minFt == null || ft < minFt) minFt = ft;
      if (maxFt == null || ft > maxFt) maxFt = ft;
      if (i && ft !== frames[i - 1].ft) ftChanges++;
    }
    return {
      mode, n: frames.length, shifts: spy.shifts.slice(), sfx: spy.sfx.slice(), frames,
      nonfin: frames.reduce((s, f) => s + f.nonfin, 0),
      bad: frames.filter((f) => !f.ready || f.kind !== 'physical' || f.mode !== 'worklet' || f.ctx !== 'running').length,
      kinds: uniq('kind'), modes: uniq('mode'), ctx: uniq('ctx'),
      ftChanges, minFt, maxFt,
      statsFrames: frames.filter((f) => f.stN > 0).length,
      layered: uniq('layered'), fallbacks: uniq('fallback'),
    };
  }, mode);
}

function checkSound(label, s) {
  assert.ok(s.n > 10, `${label}: too few frames (${s.n})`);
  assert.equal(s.nonfin, 0, `${label}: non-finite frame/sound values`);
  assert.equal(s.bad, 0, `${label}: sound left physical/worklet/running (${JSON.stringify({ kind: s.kinds, mode: s.modes, ctx: s.ctx })})`);
  assert.deepEqual(s.kinds, ['physical']);
  assert.deepEqual(s.modes, ['worklet']);
  assert.deepEqual(s.ctx, ['running']);
  assert.ok(s.statsFrames > 0, `${label}: no finite worklet stats arrived`);
  assert.ok(s.ftChanges > 5 && s.maxFt > s.minFt, `${label}: sound visual frames did not advance`);
  assert.ok(s.layered.every((v) => v === 0), `${label}: synthetic layers observed ${JSON.stringify(s.layered)}`);
  assert.ok(!s.sfx.some((n) => n === 'shift' || n === 'neutral'), `${label}: shift/neutral sfx was played`);
  assert.ok(s.fallbacks.every((v) => v === 0), `${label}: physical audio fell back ${JSON.stringify(s.fallbacks)}`);
  log(`PASS ${label}: ${s.n} frames, ${s.statsFrames} stats frames, ${s.ftChanges} worklet frame updates, no synthetic layers, finite`);
}

async function run() {
  release = await acquireChromeSlot();
  server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console.error] ${m.text()}`); });
  const cdp = await page.createCDPSession();
  const phone = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
  await page.setViewport(phone);
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
  // Seed a deliberate user setting before the app boots: the A35 is automatic in effect,
  // but returning to a manual bike must keep the stored choice untouched.
  await page.evaluateOnNewDocument(() => {
    try { localStorage.setItem('thg.ride.settings', JSON.stringify({ v: 2, assist: 'sim', gearbox: 'manual', autoClutch: false })); } catch { /* */ }
  });

  const gpu = await assertGpu(page);
  results.gpu = gpu;
  log('GPU', gpu);
  await page.goto(`${base}?bike=tomos_a35`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__ready === true, { timeout: 90000 });
  const boot = await page.evaluate(() => {
    const a = window.__app, raw = localStorage.getItem('thg.ride.settings');
    return {
      model: a.model?.id, state: a.state.bikeId, name: a.model?.name, raw,
      warnings: window.__report?.warnings || [],
      setting: JSON.parse(raw || '{}'),
    };
  });
  assert.equal(boot.model, 'tomos_a35');
  assert.equal(boot.state, 'tomos_a35');
  assert.ok(!/placeholder/i.test(boot.name || ''), `a35 placeholder model: ${boot.name}`);
  assert.ok(!boot.warnings.some((w) => /build failed/i.test(String(w))), `a35 build failed: ${boot.warnings.join(' | ')}`);
  assert.equal(boot.setting.gearbox, 'manual');
  assert.equal(boot.setting.assist, 'sim');
  const initialRaw = boot.raw;
  log('PASS registered tomos_a35 loaded in a fresh phone-sized page');

  await tap(page, '#right-tab');
  await page.waitForFunction(() => !document.querySelector('#app').classList.contains('right-collapsed'), { timeout: 10000 });
  await sleep(350);
  const selector = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.dyno .gear-segs .gear-seg')];
    return {
      labels: btns.map((b) => b.textContent), gs: btns.map((b) => b.dataset.g), n: btns.length,
      nOn: !!document.querySelector('.dyno .gear-seg[data-g="0"]')?.classList.contains('on'),
      clutchRow: !!document.querySelector('.dyno .clutch-row'),
      clutchBtn: !!document.querySelector('.clutch-btn'),
      clutchSlider: !!document.querySelector('.clutch-slider'),
    };
  });
  assert.deepEqual(selector.labels, ['N', 'D']);
  assert.deepEqual(selector.gs, ['0', '1']);
  assert.equal(selector.n, 2);
  assert.equal(selector.nOn, true);
  assert.equal(selector.clutchRow, false);
  assert.equal(selector.clutchBtn, false);
  assert.equal(selector.clutchSlider, false);
  log('PASS exact N/D selector, clutch hidden');
  await shot(page, 'garage-a35-n');

  await tap(page, '.start-btn');
  await page.waitForFunction(() => {
    const a = window.__app, s = a.sound;
    return !!a.engine.sim?.running && a.soundUnlocked === true && s?.kind === 'physical' &&
      s.mode === 'worklet' && !!s.inner?.ready && s.inner.context?.state === 'running';
  }, { timeout: 25000 });
  log('PASS genuine audio unlock: running physical worklet');

  await tap(page, '.dyno .gear-seg[data-g="1"]');
  await page.waitForFunction(() => {
    const a = window.__app;
    return a.engine.dyno?.gear === 1 && !!document.querySelector('.dyno .gear-seg[data-g="1"]')?.classList.contains('on');
  }, { timeout: 10000, polling: 'raf' });

  await installSpy(page, 'garage');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.__a35Spy?.shifts?.some((s) => s.from === 1 && s.to === 2), { timeout: 30000, polling: 'raf' });
  await sleep(1150);
  const gs = await readSpy(page, 'garage');
  const trans = gs.shifts.find((s) => s.from === 1 && s.to === 2);
  assert.ok(trans, 'rolling road 1->2 shift not captured at frame level');
  assert.ok(Math.abs(trans.kmh - 19) <= 1.5, `automatic shift speed ${trans.kmh.toFixed(2)} km/h not near 19`);
  assert.ok(trans.kmhBefore == null || trans.kmhBefore < trans.kmh, `shift cadence did not rise: ${trans.kmhBefore} -> ${trans.kmh}`);
  const idx = gs.frames.findIndex((f) => f.gear === 2);
  assert.ok(idx >= 0);
  const sf = gs.frames[idx];
  const after = gs.frames.filter((f) => f.t >= sf.t && f.t <= sf.t + 1400);
  const oneSec = after.find((f) => f.t >= sf.t + 950) || after.at(-1);
  assert.ok(oneSec && oneSec.t - sf.t >= 900, 'missing frame ~1 s after the shift');
  const preRpm = trans.rpmBefore ?? sf.rpm;
  assert.ok(oneSec.rpm < preRpm - 250, `rpm did not drop over the following 1 s: ${preRpm} -> ${oneSec.rpm}`);
  assert.ok(Math.min(...after.map((f) => f.rpm)) < preRpm - 500, 'no clear rpm drop after 1->2');
  checkSound('rolling road launch', gs);

  const postDom = await page.evaluate(() => ({
    gear: window.__app.engine.dyno.gear,
    readout: document.querySelector('.dyno .gear-big')?.textContent,
    labels: [...document.querySelectorAll('.dyno .gear-segs .gear-seg')].map((b) => b.textContent),
    dOn: !!document.querySelector('.dyno .gear-seg[data-g="1"]')?.classList.contains('on'),
    nOn: !!document.querySelector('.dyno .gear-seg[data-g="0"]')?.classList.contains('on'),
  }));
  assert.equal(postDom.gear, 2);
  assert.equal(postDom.readout, '2');
  assert.deepEqual(postDom.labels, ['N', 'D']);
  assert.equal(postDom.dOn, true);
  assert.equal(postDom.nOn, false);
  log(`PASS automatic 1->2 at ${trans.kmh.toFixed(2)} km/h, readout 2, D remains active, rpm ${preRpm.toFixed(0)} -> ${oneSec.rpm.toFixed(0)}`);
  await shot(page, 'rolling-road-2nd');

  await page.keyboard.up('Space');
  await tap(page, '.dyno .gear-seg[data-g="0"]');
  await page.waitForFunction(() => {
    const a = window.__app;
    return a.engine.dyno?.gear === 0 && document.querySelector('.dyno .gear-big')?.textContent === 'N' &&
      !!document.querySelector('.dyno .gear-seg[data-g="0"]')?.classList.contains('on');
  }, { timeout: 10000, polling: 'raf' });
  log('PASS throttle released, N selected');

  // Close the mobile inspector before switching modes (same drawer flow as mobile-bench).
  await tap(page, '#right .collapse');
  await page.setViewport({ ...phone, width: 844, height: 390 });
  await tap(page, '#modes [data-mode="ride"]');
  await page.waitForFunction(() => window.__app.rideActive === true && !!window.__app.ride?.active, { timeout: 90000 });
  if (await page.evaluate(() => window.__app.ride?.menu?.open === true)) {
    const items = await page.$$('.thg-menu .list .mi');
    let free = null;
    for (const h of items) if (/free ride/i.test(await h.evaluate((el) => el.textContent))) free = h;
    assert.ok(free, 'Free Ride entry missing from ride menu');
    await free.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await sleep(80);
    await free.tap();
  }
  await page.waitForFunction(() => {
    const a = window.__app, r = a.ride, t = document.querySelector('.ride-touch');
    return r && r.game?.mode === 'free' && r.game?.phase === 'running' && !r.menu?.open &&
      r.model?.id === 'tomos_a35' && r.engine?.running && !!t && !t.hidden;
  }, { timeout: 25000, polling: 'raf' });
  await sleep(200);
  const touchState = await page.evaluate(() => {
    const panel = document.querySelector('.ride-touch');
    if (!panel) return null;
    const shifts = panel.querySelector('.ride-shifts');
    const clutchRow = panel.querySelector('.ride-clutch');
    const btns = [...panel.querySelectorAll('[data-action="clutch"], [data-action="gearUp"], [data-action="gearDown"]')];
    const info = btns.map((b) => {
      const cs = getComputedStyle(b), r = b.getBoundingClientRect();
      const csRow = b.parentElement ? getComputedStyle(b.parentElement) : null;
      return {
        action: b.dataset.action, hidden: b.hidden, disabled: b.disabled,
        display: cs.display, rowDisplay: csRow?.display, w: r.width, h: r.height,
        hit: r.width > 0 && r.height > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b,
      };
    });
    const row = (el) => {
      if (!el) return null;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      return { display: cs.display, visibility: cs.visibility, w: r.width, h: r.height };
    };
    return { n: btns.length, info, shifts: row(shifts), clutch: row(clutchRow), aside: window.__app.ride.auto2 };
  });
  assert.ok(touchState, 'touch controls missing');
  assert.equal(touchState.aside, true);
  assert.equal(touchState.n, 3);
  assert.equal(touchState.shifts.display, 'none');
  assert.equal(touchState.clutch.display, 'none');
  assert.ok(!touchState.shifts.w && !touchState.shifts.h && !touchState.clutch.w && !touchState.clutch.h);
  for (const b of touchState.info) {
    assert.ok(b.hidden && b.disabled, `${b.action} not hidden+disabled`);
    assert.equal(b.display, 'none', `${b.action} display`);
    assert.equal(b.rowDisplay, 'none', `${b.action} row display`);
    assert.equal(b.w, 0, `${b.action} width`);
    assert.equal(b.h, 0, `${b.action} height`);
    assert.equal(b.hit, false, `${b.action} still hit-testable`);
  }
  const sameBike = await page.evaluate(() => {
    const r = window.__app.ride, raw = localStorage.getItem('thg.ride.settings');
    return { model: r.model.id, auto2: r.auto2, gearbox: r.gearbox, setting: r.settings.gearbox, raw, coarse: matchMedia('(pointer: coarse)').matches };
  });
  assert.equal(sameBike.model, 'tomos_a35');
  assert.equal(sameBike.auto2, true);
  assert.equal(sameBike.gearbox, 'auto');
  assert.equal(sameBike.setting, 'manual');
  assert.equal(sameBike.raw, initialRaw);
  log('PASS Ride free landscape: same A35, +/- and clutch controls invisible to touch');
  await shot(page, 'ride-free-landscape-a35');

  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const gas = await page.$eval('.ride-touch [data-action="throttle"]', (b) => {
    const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (document.elementFromPoint(x, y) !== b) throw new Error('Throttle unreachable');
    return { x, y, id: 1 };
  });
  await installSpy(page, 'ride');
  await touch('touchStart', gas);
  await page.waitForFunction(() => {
    const r = window.__app.ride;
    return r.phys?.gear === 2 && window.__a35Spy?.shifts?.some((s) => s.from === 1 && s.to === 2);
  }, { timeout: 30000, polling: 'raf' });
  await sleep(350);
  await touch('touchCancel');
  const rs = await readSpy(page, 'ride');
  const rtrans = rs.shifts.find((s) => s.from === 1 && s.to === 2);
  assert.ok(rtrans, 'Ride free 1->2 shift not captured at frame level');
  assert.ok(Math.abs(rtrans.kmh - 19) <= 2, `Ride 1->2 at ${rtrans.kmh.toFixed(2)} km/h not near 19`);
  checkSound('Ride free touch acceleration', rs);
  const rideAfter = await page.evaluate(() => ({
    gear: window.__app.ride.phys.gear, auto2: window.__app.ride.auto2, running: window.__app.ride.engine.running,
    touch: window.__app.ride.input.touch.size,
  }));
  assert.equal(rideAfter.gear, 2);
  assert.equal(rideAfter.running, true);
  assert.equal(rideAfter.touch, 0);
  log(`PASS Ride free touch acceleration reaches 2nd at ${rtrans.kmh.toFixed(2)} km/h`);
  await shot(page, 'ride-free-a35-2nd');

  await page.evaluate(async () => { await window.__app.switchBike('xr650r'); });
  await page.waitForFunction(() => {
    const a = window.__app, r = a.ride;
    return a.model?.id === 'xr650r' && r?.model?.id === 'xr650r' && a.rideActive === true;
  }, { timeout: 90000, polling: 'raf' });
  const manual = await page.evaluate(() => {
    const a = window.__app, r = a.ride, raw = localStorage.getItem('thg.ride.settings');
    return { model: a.model.id, state: a.state.bikeId, auto2: r.auto2, gearbox: r.gearbox, setting: r.settings.gearbox,
      assist: r.settings.assist, autoClutch: r.settings.autoClutch, raw };
  });
  assert.equal(manual.model, 'xr650r');
  assert.equal(manual.state, 'xr650r');
  assert.equal(manual.auto2, false);
  assert.equal(manual.gearbox, 'manual');
  assert.equal(manual.setting, 'manual');
  assert.equal(manual.assist, 'sim');
  assert.equal(manual.autoClutch, false);
  assert.equal(manual.raw, initialRaw, 'user manual setting changed after the automatic bike');
  log('PASS manual bike returns with the stored manual setting untouched');

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  log('PASS no page errors');
  results.ok = true;
  results.a35ShiftKmh = +trans.kmh.toFixed(2);
  results.a35RpmDrop = +(preRpm - oneSec.rpm).toFixed(0);
  results.rideShiftKmh = +rtrans.kmh.toFixed(2);
}

try {
  await run();
  console.log('PASS a35 browser regression');
} catch (e) {
  fatal = String(e?.stack || e);
  console.log('FAIL', String(e?.message || e));
  if (errors.length) console.log('browser errors:', errors);
  process.exitCode = 1;
} finally {
  try { if (browser) await browser.close(); } catch { /* */ }
  try { if (server) await server.close(); } catch { /* */ }
  try { if (release) release(); } catch { /* */ }
  results.errors = errors;
  if (fatal) results.error = fatal;
  try { fs.writeFileSync(path.join(OUT, 'a35-browser.log'), logs.join('\n') + '\n'); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2)); } catch { /* */ }
}
