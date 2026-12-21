// Real-browser regression for the Husqvarna SM 610 i.e. garage/configurator phone flows.
//   node tools/sm610-browser-test.mjs [--out build/iteration-03/sm610-phone]
// Uses tools/chrome-lock.mjs GPU args and a loopback Vite server. No Chrome is started at import time;
// all screenshots/results stay under ignored build/.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { BIKES } from '../src/bikes/registry.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
let outArg = 'build/iteration-03/sm610-phone';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') outArg = args[++i];
  else throw new Error(`Unknown argument: ${args[i]}`);
}
const OUT = path.resolve(root, outArg);
if (!OUT.startsWith(path.resolve(root, 'build') + path.sep)) throw new Error('--out must be inside build/');
fs.mkdirSync(OUT, { recursive: true });

const logs = [];
const log = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); logs.push(s); console.log(s); };
const results = {};
const errors = [];
let release = null, server = null, browser = null;

const SM = 'sm610';
const FULL = 'sm610-gpr-furore-poppy-midfull';
const STOCK = 'sm610-stock';
const INTAKE_STOCK = 'sm610-intake-stock';

const nextFrames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function tap(page, selector) {
  const h = await page.waitForSelector(selector, { visible: true, timeout: 30000 });
  await h.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  // The right drawer can have its final classes while its buttons are still
  // moving. Wait until the centre is actually tappable at a stable location.
  await page.waitForFunction(async el => {
    if (!el.isConnected) return false;
    const r = el.getBoundingClientRect();
    await new Promise(resolve => requestAnimationFrame(resolve));
    const next = el.getBoundingClientRect();
    if (Math.abs(next.left - r.left) + Math.abs(next.top - r.top) > .1) return false;
    const hit = document.elementFromPoint(next.left + next.width / 2, next.top + next.height / 2);
    return !!hit && (el.contains(hit) || el.closest('button')?.contains(hit));
  }, { timeout: 6000 }, h).catch(() => { throw Error('Could not tap '+selector); });
  await h.tap();
}

async function shot(page, name) {
  await nextFrames(page);
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 82 });
  log(`shot ${name}`);
}

function attachErrors(page, label) {
  page.on('pageerror', (e) => errors.push(`[${label} pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label} console.error] ${m.text()}`); });
}

async function phonePage(width, height, label) {
  const page = await browser.newPage();
  attachErrors(page, label);
  await page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
  return page;
}

async function waitBike(page, id) {
  await page.waitForFunction((id) => {
    const a = window.__app;
    return window.__ready === true && a?.model?.id === id && a?.state?.bikeId === id &&
      window.__report?.bike === id && !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 }, id);
}

async function waitStock(page) {
  await page.waitForFunction(({ stock, intake }) => {
    const a = window.__app, c = a.config?.config, m = a.model, s = a.sound;
    if (!c || !m || m.id !== 'sm610') return false;
    const stockParts = m.partById?.has('muffler') && !m.partById.get('muffler').configHidden;
    return c.bike === 'sm610' && c.rims === 'oem' && c.tyres === 'oem' && c.exhaust === stock &&
      c.intake === intake && stockParts && !m.parts.some((p) => p.runtime || p.configHidden) &&
      (!s || s.exhaustId === stock);
  }, { timeout: 30000 }, { stock: STOCK, intake: INTAKE_STOCK });
}

async function waitFullExhaust(page) {
  await page.waitForFunction((id) => {
    const a = window.__app, c = a.config?.config, m = a.model;
    if (!c || !m) return false;
    const runtime = m.parts.some((p) => p.id === 'am_exhaust_can' && p.runtime) &&
      m.parts.some((p) => p.id === 'am_exhaust_header' && p.runtime);
    const hidden = m.parts.some((p) => p.id === 'muffler' && p.configHidden) &&
      m.parts.some((p) => p.id === 'collector' && p.configHidden);
    const hub = a.sound || a.config?.sound;
    const sound = !!hub && hub.exhaustId === id && (!hub.inner ||
      (hub.inner.exhaustId === id && hub.inner.cfg?.exhaust?.meta?.optionId === id));
    return c.exhaust === id && runtime && hidden && sound;
  }, { timeout: 30000 }, FULL);
}

async function showTab(page, tab) {
  await tap(page, `.cfg-tab[data-tab="${tab}"]`);
  await page.waitForFunction((tab) => document.querySelector(`.cfg-tab[data-tab="${tab}"]`)?.classList.contains('on'), {}, tab);
}

async function waitParts(page) {
  await page.waitForFunction(() => !!document.querySelector('.cfg-body table.cfg-pl') &&
    !document.querySelector('.cfg-body')?.innerText.includes('Building parts list'), { timeout: 30000 });
}

async function openConfigurator(page) {
  // Share links already open the panel. Tapping the toggle again closes it.
  if (!await page.evaluate(() => window.__app?.config?.panel?.isOpen))
    await tap(page, '#modes .cfg-mode');
  await page.waitForFunction(() => {
    const p = window.__app?.config?.panel;
    const panel = document.querySelector('.cfg.open');
    return !!p?.isOpen && panel && document.body.classList.contains('cfg-open') &&
      !panel.getAnimations().some(a => a.playState === 'running');
  }, { timeout: 15000 });
}

async function run() {
  release = await acquireChromeSlot();
  server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });

  // ── Page A: 390×844 phone, real picker + key 8 + paint/exhaust/parts/selector/reset ──
  const page = await phonePage(390, 844, '390');
  const gpu = await assertGpu(page);
  results.gpu = gpu;
  log('GPU', gpu);
  await page.goto(`${base}?bike=xr650r&preload=0`, { waitUntil: 'load', timeout: 90000 });
  await waitBike(page, 'xr650r');

  // Real picker card selects the eighth bike.
  await tap(page, '#bike-btn');
  await page.waitForFunction(() => document.querySelector('#picker')?.classList.contains('on'));
  const picker = await page.evaluate(() => [...document.querySelectorAll('#picker .bike-card')].map((el, i) => ({ i, text: el.innerText })));
  assert.equal(picker.length, BIKES.length, 'real picker shows all registered bikes');
  const smCard = picker.find((c) => /Husqvarna/i.test(c.text) && /SM\s*610/i.test(c.text));
  assert.ok(smCard, 'SM 610 card present in the real picker');
  assert.equal(smCard.i, 7);
  await tap(page, `#picker .bike-card:nth-child(${smCard.i + 1})`);
  await waitBike(page, SM);
  const picked = await page.evaluate(() => ({
    model: window.__app.model.id, title: document.querySelector('#topbar .bb-name')?.textContent || '',
    warnings: window.__report?.warnings || [],
  }));
  assert.equal(picked.model, SM);
  assert.match(picked.title, /SM\s*610/i);
  assert.ok(!picked.warnings.some((w) => /build failed/i.test(String(w))), `SM 610 build failed: ${picked.warnings.join(' | ')}`);
  log('PASS real bike picker selects SM 610');

  // Garage hotkeys 1 and 8 switch away and back.
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('1');
  await waitBike(page, 'xr650r');
  await page.keyboard.press('8');
  await waitBike(page, SM);
  assert.equal(await page.evaluate(() => window.__app.model.id), SM);
  log('PASS garage key 8 selects SM 610');
  await shot(page, 'garage-sm610-390');

  // Two factory finishes followed by the two photographic references.
  await openConfigurator(page);
  await page.waitForFunction(() => document.querySelectorAll('.cfg-card[data-set="paint"]').length === 4, { timeout: 15000 });
  const paint = await page.evaluate(() => [...document.querySelectorAll('.cfg-card[data-set="paint"]')].map((el) => el.innerText.trim()));
  assert.equal(paint.length, 4, 'four SM 610 finishes');
  assert.match(paint[2], /Road trim/i);
  assert.match(paint[3], /Track trim/i);
  for (const text of paint.slice(2)) assert.match(text, /Photo estimate/i);
  assert.match(paint[0], /Red\s*\/\s*White/i);
  assert.match(paint[1], /Dark grey/i);
  assert.ok(paint.every((t) => !/tomos/i.test(t)), 'no Tomos paint labels');
  await shot(page, 'paint-four-options-390');
  for (const index of [2, 3]) {
    await tap(page, `.cfg-card[data-set="paint"][data-v="${index}"]`);
    await page.waitForFunction(i => {
      const { state, config, model } = window.__app;
      return state.colorIndex === i && config.config.paint === i &&
        model.partById.has('numberBoard') === (i === 3) &&
        !document.querySelector('#loading')?.classList.contains('on') &&
        document.querySelectorAll('#colors [aria-pressed=true]')[0]?.textContent === (i === 2 ? 'R' : 'T');
    }, { timeout: 60000 }, index);
    const trim = await page.evaluate(() => {
      const m = window.__app.model;
      return { label: document.querySelector('.cfg .state').textContent, parts: m.parts.length,
        front: m.partById.get('front_rim').object.material.vertexColors,
        rear: m.partById.get('rear_rim').object.material.vertexColors,
        light: m.partById.has('headlight'), mirror: m.partById.has('mirror_right') };
    });
    assert.deepEqual(trim, { label:'Photo build', parts:index === 2 ? 161 : 155,
      front:index === 2, rear:true, light:index === 2, mirror:index === 2 });
    await showTab(page, 'wheels');
    const wheels = await page.$eval('.cfg-body', el => el.innerText);
    assert.doesNotMatch(wheels, /OEM silver alloy|800091525|800092612/);
    assert.match(wheels, index === 2 ? /Red and silver split/ : /Silver front/);
    await showTab(page, 'parts');
    await waitParts(page);
    const bill = await page.$eval('.cfg-body', el => el.innerText);
    assert.match(bill, /unconfirmed/);
    assert.doesNotMatch(bill, /800091525|800092612/);
    await showTab(page, 'paint');
  }
  log('PASS phone applies both photo trims and separates custom wheels from OEM parts');
  await tap(page, '.cfg-card[data-set="paint"][data-v="1"]');
  await page.waitForFunction(() => {
    const a = window.__app, c = a.config?.config;
    return c?.paint === 1 && a.state?.colorIndex === 1 && a.model?.id === 'sm610' &&
      document.querySelector('.cfg-card[data-set="paint"][data-v="1"]')?.classList.contains('on') &&
      !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 60000 });
  log('PASS four SM 610 finishes, dark-grey scheme applies');

  // Parts list while stock: real OEM numbers + actual SM 610 sources, no Tomos wording.
  await showTab(page, 'parts');
  await waitParts(page);
  const stockPartsText = await page.evaluate(() => document.querySelector('.cfg-body').innerText);
  for (const pn of ['8000A7909', '8000A5251', '8000A5252', '8000A7907', '800092948', '8000A8143', '800091525', '800092612']) {
    assert.ok(stockPartsText.includes(pn), `stock SM 610 parts list missing ${pn}`);
  }
  assert.ok(stockPartsText.includes('research/husqvarna-sm610ie/parts.json'), 'SM 610 parts list cites MY2008–09 fiche transcription');
  assert.ok(stockPartsText.includes('research/husqvarna-sm610ie/MODELING-SHEET.md'), 'SM 610 parts list cites modelling sheet for estimates');
  assert.match(stockPartsText, /2008–09 Husqvarna SM 610/);
  assert.ok(!/tomos/i.test(stockPartsText), 'SM 610 parts list has no Tomos reference');
  await shot(page, 'parts-stock-390');
  log('PASS SM 610 parts list cites real fiche/sheet and 8000A7909; no Tomos text');

  // Exhaust: genuine audio unlock + full-system selection changes 3D parts and physical sound.
  await showTab(page, 'exhaust');
  await tap(page, '.cfg-eng [data-act="eng-toggle"]');
  await page.waitForFunction(() => {
    const a = window.__app, s = a.sound;
    return a.engine.sim?.running && a.soundUnlocked === true && s?.engine === 'physical' &&
      s.mode === 'worklet' && s.ready === true && s.inner?.context?.state === 'running';
  }, { timeout: 30000 });
  await tap(page, `.cfg-card[data-set="exhaust"][data-v="${FULL}"] .t`);
  await waitFullExhaust(page);
  const exState = await page.evaluate((id) => {
    const a = window.__app, s = a.sound;
    return {
      config: a.config.config.exhaust, hub: s.exhaustId, inner: s.inner.exhaustId,
      meta: s.inner.cfg.exhaust.meta.optionId, engine: s.engine, mode: s.mode,
      context: s.inner.context.state,
      runtime: a.model.parts.filter((p) => p.runtime).map((p) => p.id),
      hidden: a.model.parts.filter((p) => p.configHidden).map((p) => p.id),
    };
  }, FULL);
  assert.equal(exState.config, FULL);
  assert.equal(exState.hub, FULL);
  assert.equal(exState.inner, FULL);
  assert.equal(exState.meta, FULL);
  assert.equal(exState.engine, 'physical');
  assert.equal(exState.mode, 'worklet');
  assert.equal(exState.context, 'running');
  assert.ok(exState.runtime.includes('am_exhaust_can') && exState.runtime.includes('am_exhaust_header'));
  assert.ok(exState.hidden.includes('muffler') && exState.hidden.includes('collector'));
  log('PASS full-system exhaust changes 3D parts and running physical sound', exState);
  await shot(page, 'exhaust-full-390');
  await tap(page, '.cfg-eng [data-act="eng-toggle"]');
  await page.waitForFunction(() => !window.__app.engine.sim?.running, { timeout: 15000 });

  await showTab(page, 'parts');
  await waitParts(page);
  const modPartsText = await page.evaluate(() => document.querySelector('.cfg-body').innerText);
  assert.match(modPartsText, /GPR/i);
  assert.ok(modPartsText.includes('research/husqvarna-sm610ie/parts.json'), 'modified parts list keeps SM 610 source note');
  assert.ok(!/tomos/i.test(modPartsText), 'modified SM 610 parts list has no Tomos text');

  // Share URL through the real UI, then restore it on clean pages.
  await tap(page, '.cfg-foot [data-act="share"]');
  await page.waitForFunction(() => {
    const v = document.querySelector('.cfg-share input')?.value || '';
    return v.includes('bike=sm610') && v.includes('cfg=');
  }, { timeout: 15000 });
  const shareUrl = await page.$eval('.cfg-share input', (el) => el.value);
  assert.ok(shareUrl.includes('bike=sm610'));
  const sharedCfg = new URL(shareUrl).searchParams.get('cfg');
  assert.ok(sharedCfg, 'share URL has a cfg code');

  // Touch reset returns the live model and sound to stock.
  await tap(page, '.cfg-foot [data-act="reset"]');
  await waitStock(page);
  log('PASS touch Reset to stock restores 3D and sound', { sharedCfg });
  await shot(page, 'stock-restored-touch-390');

  // Gear selector: exact 1-N-2-3-4-5-6 order, touch gear selection.
  await tap(page, '.cfg-x');
  await page.waitForFunction(() => !window.__app.config.panel.isOpen && !document.querySelector('.cfg.open'));
  await tap(page, '#right-tab');
  await page.waitForFunction(() => !document.querySelector('#app').classList.contains('right-collapsed') &&
    document.querySelectorAll('.dyno .gear-segs .gear-seg').length > 0, { timeout: 15000 });
  const gear = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.dyno .gear-segs .gear-seg')];
    return {
      labels: btns.map((b) => b.textContent), gs: btns.map((b) => b.dataset.g),
      on: btns.filter((b) => b.classList.contains('on')).map((b) => b.textContent),
    };
  });
  assert.deepEqual(gear.labels, ['1', 'N', '2', '3', '4', '5', '6']);
  assert.deepEqual(gear.gs, ['1', '0', '2', '3', '4', '5', '6']);
  assert.deepEqual(gear.on, ['N']);
  await tap(page, '.dyno .gear-seg[data-g="2"]');
  await page.waitForFunction(() => window.__app.engine.dyno?.gear === 2 &&
    document.querySelector('.dyno .gear-seg[data-g="2"]')?.classList.contains('on'));
  assert.ok(await page.evaluate(() => !!document.querySelector('.dyno .clutch-btn:enabled')), 'manual clutch present on SM 610');
  log('PASS SM 610 1-N-2-3-4-5-6 selector and touch gear selection', gear);
  await shot(page, 'gear-selector-390');
  await page.close();

  // ── Page B: 390×844 clean boot from the shared build URL, keyboard reset ──
  const pageB = await phonePage(390, 844, '390-build');
  await pageB.goto(shareUrl, { waitUntil: 'load', timeout: 90000 });
  await waitBike(pageB, SM);
  await waitFullExhaust(pageB);
  const restored = await pageB.evaluate(() => {
    const a = window.__app;
    return {
      bike: a.model.id, paint: a.config.config.paint, exhaust: a.config.config.exhaust,
      urlCfg: new URL(location.href).searchParams.get('cfg'),
      runtime: a.model.parts.filter((p) => p.runtime).map((p) => p.id),
      hub: a.config?.sound?.exhaustId,
    };
  });
  assert.equal(restored.bike, SM);
  assert.equal(restored.paint, 1);
  assert.equal(restored.exhaust, FULL);
  assert.equal(restored.urlCfg, sharedCfg);
  assert.equal(restored.hub, FULL);
  assert.ok(restored.runtime.includes('am_exhaust_can') && restored.runtime.includes('am_exhaust_header'));
  log('PASS build URL restores paint 1, full exhaust 3D parts and sound choice', restored);
  await openConfigurator(pageB);
  await shot(pageB, 'build-url-restored-390');
  await pageB.focus('.cfg-foot [data-act="reset"]');
  await pageB.keyboard.press('Enter');
  await waitStock(pageB);
  await pageB.waitForFunction(() => !new URL(location.href).searchParams.has('cfg'), { timeout: 10000 });
  assert.ok(await pageB.evaluate(() => !window.__app.model.parts.some((p) => p.runtime || p.configHidden)));
  log('PASS keyboard Reset to stock restores stock 3D and sound');
  await shot(pageB, 'stock-restored-keyboard-390');
  await pageB.close();

  // ── Page C: 320 px compact case, build URL restore, stock parts text and touch reset ──
  const pageC = await phonePage(320, 568, '320');
  await pageC.goto(shareUrl, { waitUntil: 'load', timeout: 90000 });
  await waitBike(pageC, SM);
  await waitFullExhaust(pageC);
  assert.equal(await pageC.evaluate(() => window.__app.config.config.paint), 1);
  await openConfigurator(pageC);
  const fit = await pageC.evaluate(() => {
    const r = document.querySelector('.cfg').getBoundingClientRect();
    return {
      width: innerWidth, height: innerHeight,
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      docScrollWidth: document.documentElement.scrollWidth,
      paintCount: document.querySelectorAll('.cfg-card[data-set="paint"]').length,
    };
  });
  assert.equal(fit.paintCount, 4, '320 px layout offers both stock and photo builds');
  assert.ok(fit.left >= -0.5 && fit.right <= fit.width + 0.5 && fit.top >= -0.5 && fit.bottom <= fit.height + 0.5,
    `configurator clipped at 320 px: ${JSON.stringify(fit)}`);
  assert.ok(fit.right - fit.left >= 280, 'configurator remains usable at 320 px');
  assert.ok(fit.docScrollWidth <= fit.width, `document overflows horizontally at 320 px: ${fit.docScrollWidth} > ${fit.width}`);
  log('PASS 320 px layout fits all four SM 610 finishes', fit);
  await shot(pageC, 'configurator-320');

  await tap(pageC, '.cfg-foot [data-act="reset"]');
  await waitStock(pageC);
  await showTab(pageC, 'parts');
  await waitParts(pageC);
  const parts320 = await pageC.evaluate(() => {
    const body = document.querySelector('.cfg-body');
    const table = body.querySelector('table.cfg-pl');
    const br = body.getBoundingClientRect(), tr = table.getBoundingClientRect();
    return { text: body.innerText, bodyRight: br.right, tableRight: tr.right, width: innerWidth };
  });
  for (const code of ['8000A7909', '800091525', '800092612'])
    assert.ok(parts320.text.includes(code), '320 px stock SM 610 parts list includes '+code);
  assert.ok(parts320.text.includes('research/husqvarna-sm610ie/parts.json'));
  assert.ok(parts320.text.includes('research/husqvarna-sm610ie/MODELING-SHEET.md'));
  assert.ok(!/tomos/i.test(parts320.text), '320 px SM 610 parts list has no Tomos text');
  assert.ok(parts320.tableRight <= parts320.bodyRight + 1 && parts320.tableRight <= parts320.width + 1,
    `parts table clips at 320 px: ${JSON.stringify(parts320)}`);
  await shot(pageC, 'parts-stock-320');
  log('PASS 320 px stock SM 610 parts list, source note and touch reset');
  await showTab(pageC, 'paint');
  await tap(pageC, '.cfg-card[data-set="paint"][data-v="3"]');
  await pageC.waitForFunction(() => window.__app.model.partById.has('numberBoard') &&
    window.__app.config.config.paint === 3 && !document.querySelector('#loading')?.classList.contains('on'));
  await tap(pageC, '.cfg-x');
  await pageC.evaluate(() => window.__app.setMode('ride'));
  await pageC.waitForFunction(() => window.__app.rideActive && window.__ride?.active, { timeout: 90000 });
  const trackRide = await pageC.evaluate(() => {
    const ride = window.__ride;
    ride._onEvent('headlight');
    return { beam: !!ride.model.root.getObjectByName('ride-headlight'), light: ride.effects.headlightOn,
      board: ride.model.partById.has('numberBoard'), bike: ride.model.id };
  });
  assert.deepEqual(trackRide, { beam:false, light:false, board:true, bike:SM });
  log('PASS track number board remains fitted in Ride with no stray beam');
  await pageC.close();

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  results.ok = true;
  results.shareUrl = shareUrl;
  results.checks = logs;
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  fs.writeFileSync(path.join(OUT, 'test.log'), logs.join('\n') + '\n');
  console.log(`sm610-browser-test: PASS (artifacts in ${path.relative(root, OUT)})`);
}

try {
  await run();
} catch (e) {
  const active = browser && (await browser.pages()).at(-1);
  if (active && !active.isClosed()) {
    await shot(active,'failure').catch(() => {});
    results.atFailure = await active.evaluate(() => ({
      gear: window.__app?.engine?.dyno?.gear,
      selected: document.querySelector('.gear-seg.on')?.dataset.g,
      hit: document.activeElement?.className,
      bike: window.__app?.model?.id,
    })).catch(() => null);
    console.error('Failure state',results.atFailure);
  }
  results.error = String(e?.stack || e);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  fs.writeFileSync(path.join(OUT, 'test.log'), logs.join('\n') + '\n');
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  release?.();
}
