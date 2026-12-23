// Real-browser acceptance for the Husqvarna Vitpilen 401 Gen 1 (id vit401g1, 10th bike, key 0):
// touch picker, physical worklet sound, garage neutral/X-ray gear, full factory paint/rim/intake/exhaust
// round trip with retained stock 3D exhaust, share/restore, ride touch upshift, pause and return,
// plus desktop key 0 and cross-bike isolation from SX 125.
//   CHROME_SLOTS=1 node tools/vit-browser-test.mjs [--out build/iteration-04/vit/phone]
// Artifacts stay under ignored build/.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let outArg = 'build/iteration-04/vit/phone';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') outArg = args[++i];
  else throw new Error(`Unknown argument: ${args[i]}`);
}
const OUT = path.resolve(root, outArg);
if (!OUT.startsWith(path.resolve(root, 'build') + path.sep)) throw new Error('--out must be inside build/');
fs.mkdirSync(OUT, { recursive: true });

const BIKE = 'vit401g1';
const STOCK = 'vit401g1-stock';
const LEO = 'vit401g1-leovince-lv10';
const INTAKE_STOCK = 'vit401g1-intake-stock';
const INTAKE_OPEN = 'vit401g1-intake-snorkel-out';
const FULL_CODE = '1.9.1.3.0.3.1.00000';
const VIT_CARD_INDEX = 9; // tenth bike, key 0
const WAIT = { timeout: 30000 };

const logs = [];
const log = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); logs.push(s); console.log(s); };
const results = {};
const errors = [];
let release = null, server = null, browser = null;

const nextFrames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function tap(page, selector) {
  const h = await page.waitForSelector(selector, { visible: true, timeout: 30000 });
  await h.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  await page.waitForFunction(async el => {
    if (!el.isConnected || el.matches(':disabled')) return false;
    const r = el.getBoundingClientRect();
    await new Promise(resolve => requestAnimationFrame(resolve));
    const next = el.getBoundingClientRect();
    if (Math.abs(next.left - r.left) + Math.abs(next.top - r.top) > 0.1) return false;
    const hit = document.elementFromPoint(next.left + next.width / 2, next.top + next.height / 2);
    return !!hit && (el.contains(hit) || el.closest('button')?.contains(hit));
  }, { timeout: 6000 }, h).catch(() => { throw Error('Could not tap ' + selector); });
  if (page.viewport()?.hasTouch) await h.tap();
  else await h.click();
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

async function phonePage(context, label) {
  const page = await context.newPage();
  attachErrors(page, label);
  await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
  return page;
}

async function desktopPage(context, label) {
  const page = await context.newPage();
  attachErrors(page, label);
  await page.setViewport({ width: 1280, height: 800, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  return page;
}

async function openConfigurator(page) {
  if (!await page.evaluate(() => !!window.__app?.config?.panel?.isOpen))
    await tap(page, '#modes .cfg-mode');
  await page.waitForFunction(() => {
    const p = window.__app?.config?.panel;
    const panel = document.querySelector('.cfg.open');
    return !!p?.isOpen && panel && document.body.classList.contains('cfg-open') &&
      !panel.getAnimations().some(a => a.playState === 'running');
  }, { timeout: 15000 });
}

async function waitBike(page, id) {
  await page.waitForFunction((id) => {
    const a = window.__app;
    return window.__ready === true && a?.model?.id === id && a?.state?.bikeId === id &&
      window.__report?.bike === id && !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 }, id);
}

async function waitStockExhaustModel(page, count, outlet) {
  return page.evaluate(({ count, outlet }) => {
    const a = window.__app, m = a.model;
    if (!m || m.id !== 'vit401g1') return { ok: false, why: 'model' };
    const ids = ['header', 'exhaust_gasket', 'exhaust_clamp', 'premuffler', 'heat_shield', 'lambda_sensor',
      'exhaust_link', 'muffler', 'silencer_protection', 'silencer_hanger'];
    const vis = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
    const stockVisible = ids.every(id => { const p = m.partById.get(id); return p && vis(p.object) && !p.configHidden; });
    const noCfgParts = !m.parts.some(p => p.runtime || p.configHidden || /^am_/.test(p.id));
    const o = m.geometry.exhaustOutlet;
    const outletOk = outlet.every((v, i) => Math.abs(o.getComponent(i) - v) < 1e-7);
    return { ok: m.parts.length === count && stockVisible && noCfgParts && outletOk,
      why: { parts: m.parts.length, count, stockVisible, noCfgParts, outlet: o.toArray(), expected: outlet } };
  }, { count, outlet });
}

async function waitRim(page, id, hex) {
  await page.waitForFunction(({ id, hex }) => {
    const { config, model } = window.__app;
    const mats = [];
    model.partById.get('front_rim')?.object.traverse(o => {
      if (o.isMesh && o.material && !Array.isArray(o.material) && o.material.color) mats.push(o.material.color.getHexString());
    });
    return config.config.rims === id &&
      document.querySelector(`.cfg-chip[data-set="rims"][data-v="${id}"].on`) &&
      (id === 'oem' ? mats.length > 0 : mats.includes(hex));
  }, { timeout: 30000 }, { id, hex });
}

async function waitSound(page, id, slot, intake) {
  await page.waitForFunction(({ id, slot, intake }) => {
    const { engine, sound, soundUnlocked, config } = window.__app;
    const ab = sound?.abState();
    const inner = sound?.inner;
    return engine.sim?.running && !engine.sim.starting && soundUnlocked === true &&
      sound.engine === 'physical' && sound.mode === 'worklet' && sound.ready === true &&
      inner?.context?.state === 'running' &&
      /Gen 1/.test(inner?.engine?.variant || '') &&
      inner?.cfg?.engine?.id === 'vit401g1' &&
      sound.exhaustId === id && inner.exhaustId === id &&
      inner.cfg.exhaust?.meta?.optionId === id &&
      sound.intakeId === intake && inner.intakeId === intake &&
      inner.cfg.intake?.meta?.intakeId === intake &&
      config.config.exhaust === id && config.config.intake === intake &&
      ab.active === slot && ab[slot] === id;
  }, { timeout: 30000 }, { id, slot, intake });
}

async function ensureRunningSound(page, id, slot, intake) {
  const state = await page.evaluate(() => ({
    running: !!window.__app.engine.sim?.running,
    starting: !!window.__app.engine.sim?.starting,
  }));
  if (!state.running && !state.starting) {
    await tap(page, '.cfg-eng [data-act="eng-toggle"]');
  }
  await waitSound(page, id, slot, intake);
}

async function waitStockConfig(page, { paint = 1, count, outlet }) {
  await page.waitForFunction(({ paint, count, outlet }) => {
    const a = window.__app, c = a.config?.config, m = a.model, hub = a.config?.sound;
    if (!c || !m || m.id !== 'vit401g1' || c.paint !== paint || a.state.colorIndex !== paint) return false;
    const vis = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
    const ids = ['header', 'exhaust_gasket', 'exhaust_clamp', 'premuffler', 'heat_shield', 'lambda_sensor',
      'exhaust_link', 'muffler', 'silencer_protection', 'silencer_hanger'];
    const stockVisible = ids.every(id => { const p = m.partById.get(id); return p && vis(p.object) && !p.configHidden; });
    const noCfgParts = !m.parts.some(p => p.runtime || p.configHidden || /^am_/.test(p.id));
    let rimHex = '';
    const rimMats = [];
    for (const id of ['front_rim', 'rear_rim']) {
      m.partById.get(id)?.object.traverse(o => {
        if (!o.isMesh || !o.material?.color) return;
        rimHex = o.material.color.clone().set(a.specs.colors[paint].rims).multiplyScalar(.9).getHexString();  // anodised metal, wheels.js
        rimMats.push(o.material.color.getHexString());
      });
    }
    const rimOk = rimMats.includes(rimHex);
    const o = m.geometry.exhaustOutlet;
    const outletOk = outlet.every((v, i) => Math.abs(o.getComponent(i) - v) < 1e-7);
    const soundOk = hub && hub.exhaustId === 'vit401g1-stock' && hub.intakeId === 'vit401g1-intake-stock' &&
      (!hub.inner || (hub.inner.exhaustId === 'vit401g1-stock' &&
        hub.inner.cfg?.exhaust?.meta?.optionId === 'vit401g1-stock' &&
        hub.inner.intakeId === 'vit401g1-intake-stock'));
    return c.rims === 'oem' && c.tyres === 'oem' && c.intake === 'vit401g1-intake-stock' &&
      c.exhaust === 'vit401g1-stock' && m.parts.length === count && stockVisible && noCfgParts &&
      rimOk && outletOk && soundOk && !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 30000 }, { paint, count, outlet });
}

async function run() {
  release = await acquireChromeSlot();
  server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });

  // ── Page A: 320×568 touch phone, picker → sound → garage/X-ray → config → ride → garage ──
  const context = await browser.createBrowserContext();
  const page = await phonePage(context, '320-touch');
  const gpu = await assertGpu(page);
  results.gpu = gpu;
  log('GPU', gpu);
  await page.goto(`${base}?bike=xr650r&preload=0`, { waitUntil: 'load', timeout: 90000 });
  await waitBike(page, 'xr650r');

  // Actual touch picker card for the 10th bike (key 0).
  await tap(page, '#bike-btn');
  await page.waitForFunction(() => document.querySelector('#picker')?.classList.contains('on'));
  const picker = await page.evaluate(() => [...document.querySelectorAll('#picker .bike-card')].map((el, i) => ({
    i, num: el.querySelector('.bike-num')?.textContent || '', text: el.innerText,
  })));
  assert.ok(picker.length >= 10, 'real picker includes all original ten bikes');
  const vit = picker[VIT_CARD_INDEX];
  assert.match(vit.text, /Husqvarna/i);
  assert.match(vit.text, /Vitpilen 401/i);
  assert.equal(vit.num, '0', 'picker shows key 0 on the tenth bike');
  assert.match(await page.$eval('#picker .picker-head .muted', el => el.textContent), /1–9, 0/);
  await tap(page, `#picker .bike-card:nth-child(${VIT_CARD_INDEX + 1})`);
  await waitBike(page, BIKE);
  const picked = await page.evaluate(() => ({
    model: window.__app.model.id,
    title: document.querySelector('#topbar .bb-name')?.textContent || '',
    warnings: window.__report?.warnings || [],
    parts: window.__app.model.parts.length,
    placeholder: !window.__app.model.partById.has('muffler'),
  }));
  assert.equal(picked.model, BIKE);
  assert.match(picked.title, /Vitpilen 401/);
  assert.ok(!picked.warnings.some(w => /build failed/i.test(String(w))), `Vitpilen build failed: ${picked.warnings.join(' | ')}`);
  assert.equal(picked.placeholder, false, 'real Vitpilen model built, not placeholder');
  const stockCount = picked.parts;
  const stockOutlet = await page.evaluate(() => window.__app.model.geometry.exhaustOutlet.toArray());
  log('PASS touch picker selects Vitpilen 401 as bike 10 / key 0', { stockCount, stockOutlet });

  // Physical AudioWorklet start from the garage touch strip.
  await tap(page, '#garage-touch.on .gt-start');
  await waitSound(page, STOCK, 'A', INTAKE_STOCK);
  const soundStart = await page.evaluate(() => {
    const { sound } = window.__app;
    return {
      engine: sound.engine, mode: sound.mode, context: sound.inner.context.state,
      variant: sound.inner.engine.variant, exhaust: sound.inner.cfg.exhaust.meta.optionId,
      intake: sound.inner.cfg.intake.meta.intakeId,
    };
  });
  assert.equal(soundStart.engine, 'physical');
  assert.equal(soundStart.mode, 'worklet');
  assert.equal(soundStart.context, 'running');
  assert.match(soundStart.variant, /Gen 1/);
  log('PASS physical worklet starts for Vitpilen stock exhaust/intake', soundStart);

  // Garage selector includes 0 (neutral); X-ray glows the engaged gear pair and clears in neutral.
  // On a phone the open sheet covers the dock, so X-ray is switched before opening and after closing it.
  await tap(page, '#btn-xray');
  await page.waitForFunction(() => window.__app.state.xray && document.querySelector('#btn-xray')?.classList.contains('on'), WAIT);
  await tap(page, '#right-tab');
  await page.waitForFunction(() => document.querySelectorAll('.dyno .gear-segs .gear-seg').length === 7, WAIT);
  const gearUi = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.dyno .gear-segs .gear-seg')];
    return { labels: btns.map(x => x.textContent), gs: btns.map(x => x.dataset.g), on: btns.filter(x => x.classList.contains('on')).map(x => x.textContent) };
  });
  assert.deepEqual(gearUi.labels, ['1', 'N', '2', '3', '4', '5', '6']);
  assert.deepEqual(gearUi.gs, ['1', '0', '2', '3', '4', '5', '6']);
  assert.deepEqual(gearUi.on, ['N']);
  await tap(page, '.dyno .gear-seg[data-g="2"]');
  await page.waitForFunction(() => {
    const a = window.__app, h = a.engine.highlight;
    if (a.engine.dyno?.gear !== 2 || !document.querySelector('.dyno .gear-seg[data-g="2"]')?.classList.contains('on')) return false;
    const ids = new Set();
    for (const ov of h.overlays) {
      let x = ov;
      while (x && !x.userData?.partId) x = x.parent;
      if (x?.userData?.partId) ids.add(x.userData.partId);
    }
    return h.overlays.length > 0 && ids.has('gear_2_input') && ids.has('gear_2_output');
  }, WAIT);
  const glow = await page.evaluate(() => {
    const h = window.__app.engine.highlight;
    const ids = new Set();
    for (const ov of h.overlays) {
      let x = ov;
      while (x && !x.userData?.partId) x = x.parent;
      if (x?.userData?.partId) ids.add(x.userData.partId);
    }
    return { overlays: h.overlays.length, ids: [...ids].sort(), gear: window.__app.engine.dyno.gear };
  });
  assert.ok(glow.overlays > 0);
  assert.ok(glow.ids.includes('gear_2_input') && glow.ids.includes('gear_2_output'));
  await shot(page, 'garage-xray-gear2');
  await tap(page, '.dyno .gear-seg[data-g="0"]');
  await page.waitForFunction(() => {
    const a = window.__app;
    return a.engine.dyno?.gear === 0 && document.querySelector('.dyno .gear-seg[data-g="0"]')?.classList.contains('on') &&
      document.querySelector('.dyno .gear-big')?.textContent === 'N' && a.engine.highlight.overlays.length === 0;
  }, WAIT);
  await tap(page, '#right .collapse');
  await tap(page, '#btn-xray');
  await page.waitForFunction(() => !window.__app.state.xray && !document.querySelector('#btn-xray')?.classList.contains('on'), WAIT);
  log('PASS 1-N-2-3-4-5-6 selector includes neutral 0; X-ray glows gear 2 pair and clears on 0', glow);

  // Configurator: factory paint (both schemes), gold rim, open intake, sound-only LV-10.
  await openConfigurator(page);
  await page.waitForSelector('.cfg-card[data-set="paint"]', { visible: true });
  assert.deepEqual(await page.$$eval('.cfg-card[data-set="paint"] .t', ns => ns.map(n => n.textContent.trim())),
    ['White (MY2022 graphics)', 'Adventure silver satin / dark galvano (MY2020)']);
  await tap(page, '.cfg-card[data-set="paint"][data-v="1"]');
  await page.waitForFunction(() => {
    const a = window.__app, c = a.config.config, m = a.model;
    return a.state.colorIndex === 1 && c.paint === 1 && m.id === 'vit401g1' &&
      m.partById.get('front_fender')?.info?.partNo === '28108010000KDB' &&
      document.querySelector('.cfg-card[data-set="paint"][data-v="1"]')?.classList.contains('on') &&
      !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 });
  await shot(page, 'paint-silver');
  log('PASS factory paint switches to MY2020 silver with rebuilt model');

  await tap(page, '.cfg-tab[data-tab="wheels"]');
  await page.waitForSelector('.cfg-chip[data-set="rims"][data-v="gold"]', { visible: true });
  await tap(page, '.cfg-chip[data-set="rims"][data-v="gold"]');
  await waitRim(page, 'gold', 'c9a13b');
  log('PASS gold rim finish applies to both rims');

  await tap(page, '.cfg-tab[data-tab="intake"]');
  await page.waitForSelector('.cfg-card[data-set="intake"]', { visible: true });
  await tap(page, `.cfg-card[data-set="intake"][data-v="${INTAKE_OPEN}"]`);
  await page.waitForFunction((id) => {
    const a = window.__app, hub = a.config?.sound;
    return a.config.config.intake === id && document.querySelector(`.cfg-card[data-set="intake"][data-v="${id}"]`)?.classList.contains('on') &&
      hub?.intakeId === id && (!hub.inner || hub.inner.intakeId === id);
  }, WAIT, INTAKE_OPEN);
  log('PASS acoustic-only snorkel-out intake applies without adding 3D parts');

  await tap(page, '.cfg-tab[data-tab="exhaust"]');
  await page.waitForFunction(() => document.querySelectorAll('.cfg-card[data-set="exhaust"]').length === 16, WAIT);
  await tap(page, '.cfg-filter [data-filter="decat"]');
  assert.deepEqual(await page.$$eval('.cfg-card[data-set="exhaust"]', cards => cards.map(c => c.dataset.v)),
    ['vit401g1-premuffler-delete']);
  await tap(page, '.cfg-filter [data-filter="all"]');
  await tap(page, `.cfg-card[data-set="exhaust"][data-v="${LEO}"] .t`);
  await page.waitForFunction((id) => {
    const a = window.__app, hub = a.config?.sound;
    return a.config.config.exhaust === id && hub?.exhaustId === id && document.querySelector(`.cfg-card[data-set="exhaust"][data-v="${id}"]`)?.classList.contains('on');
  }, WAIT, LEO);
  await ensureRunningSound(page, LEO, 'A', INTAKE_OPEN);
  assert.match(await page.$eval(`.cfg-card[data-set="exhaust"][data-v="${LEO}"]`, el => el.innerText), /sound-only/i);
  assert.match(await page.$eval(`.cfg-card[data-set="exhaust"][data-v="${LEO}"]`, el => el.innerText), /stock 2020–23 3D exhaust retained/i);
  const comboSound = await page.evaluate(() => {
    const a = window.__app, s = a.sound;
    return {
      configExhaust: a.config.config.exhaust, hubExhaust: s.exhaustId, innerExhaust: s.inner.exhaustId,
      acousticOption: s.inner.cfg.exhaust.meta.optionId, configIntake: a.config.config.intake,
      hubIntake: s.intakeId, innerIntake: s.inner.intakeId, acousticIntake: s.inner.cfg.intake.meta.intakeId,
      engine: s.engine, mode: s.mode, context: s.inner.context.state,
    };
  });
  assert.equal(comboSound.configExhaust, LEO);
  assert.equal(comboSound.hubExhaust, LEO);
  assert.equal(comboSound.innerExhaust, LEO);
  assert.equal(comboSound.acousticOption, LEO);
  assert.equal(comboSound.configIntake, INTAKE_OPEN);
  assert.equal(comboSound.hubIntake, INTAKE_OPEN);
  assert.equal(comboSound.innerIntake, INTAKE_OPEN);
  assert.equal(comboSound.acousticIntake, INTAKE_OPEN);
  assert.equal(comboSound.engine, 'physical');
  assert.equal(comboSound.mode, 'worklet');
  assert.equal(comboSound.context, 'running');

  // A/B with stock keeps the same 3D exhaust meshes and stock outlet while sound swaps.
  if (await page.evaluate((id) => window.__app.sound.abState().B !== id, STOCK)) {
    await tap(page, `.cfg-card[data-set="exhaust"][data-v="${STOCK}"] [data-setb="${STOCK}"]`);
    await page.waitForFunction((id) => window.__app.sound.abState().B === id, WAIT, STOCK);
  }
  await tap(page, '.cfg-ab [data-act="ab"]');
  await waitSound(page, STOCK, 'B', INTAKE_OPEN);
  await tap(page, '.cfg-ab [data-act="ab"]');
  await waitSound(page, LEO, 'A', INTAKE_OPEN);
  const retained = await page.evaluate(() => {
    const a = window.__app, m = a.model;
    const vis = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
    const ids = ['header', 'exhaust_gasket', 'exhaust_clamp', 'premuffler', 'heat_shield', 'lambda_sensor',
      'exhaust_link', 'muffler', 'silencer_protection', 'silencer_hanger'];
    return {
      parts: m.parts.length,
      runtime: m.parts.filter(p => p.runtime).map(p => p.id),
      hidden: m.parts.filter(p => p.configHidden).map(p => p.id),
      allVisible: ids.every(id => { const p = m.partById.get(id); return p && vis(p.object) && !p.configHidden; }),
      outlet: m.geometry.exhaustOutlet.toArray(),
      notes: a.config.notes.slice(),
      config: a.config.config,
    };
  });
  assert.equal(retained.parts, stockCount);
  assert.deepEqual(retained.runtime, []);
  assert.deepEqual(retained.hidden, []);
  assert.equal(retained.allVisible, true, 'all stock 2020–23 exhaust meshes retained');
  assert.deepEqual(retained.outlet, stockOutlet, 'sound-only exhaust keeps the stock 3D outlet');
  assert.ok(retained.notes.some(n => /stock MY2020–23 3D exhaust retained/i.test(n)));
  assert.equal(retained.config.rims, 'gold');
  assert.equal(retained.config.intake, INTAKE_OPEN);
  assert.equal(retained.config.exhaust, LEO);
  assert.equal(retained.config.paint, 1);
  await shot(page, 'exhaust-lv10-stock-meshes');
  log('PASS LV-10/stock A/B swaps physical acoustic option while retaining all stock 3D exhaust meshes and outlet', comboSound);

  // Modified parts list.
  await tap(page, '.cfg-tab[data-tab="parts"]');
  await page.waitForFunction(() => !!document.querySelector('.cfg-body table.cfg-pl') &&
    !document.querySelector('.cfg-body')?.innerText.includes('Building parts list'), WAIT);
  const modParts = await page.evaluate(() => document.querySelector('.cfg-body').innerText);
  assert.match(modParts, /LeoVince/i);
  assert.match(modParts, /stock 2020–23 3D exhaust retained/i);
  assert.match(modParts, /Airbox snorkel removed/i);
  assert.ok(modParts.includes('research/husqvarna-vitpilen401/parts.json'));
  assert.match(modParts, /2020–23 Vitpilen 401/);
  assert.ok(!/tomos|sx125/i.test(modParts), 'Vitpilen parts list has no unrelated bike text');
  await shot(page, 'parts-modified');
  log('PASS modified parts list shows LV-10 sound-only note, titanium/aftermarket and intake change');

  // Share URL captures the full applied build.
  await tap(page, '.cfg-foot [data-act="share"]');
  await page.waitForFunction(() => {
    const v = document.querySelector('.cfg-share.on input')?.value || '';
    return v.includes('bike=vit401g1') && v.includes('cfg=');
  }, { timeout: 15000 });
  const shareUrl = await page.$eval('.cfg-share.on input', el => el.value);
  const shared = new URL(shareUrl);
  assert.equal(shared.searchParams.get('bike'), BIKE);
  assert.equal(shared.searchParams.get('color'), '1');
  assert.equal(shared.searchParams.get('cfg'), FULL_CODE);
  results.shareUrl = shareUrl;
  log('PASS share link carries bike=vit401g1, color=1 and compatible code', FULL_CODE);

  // Reset restores rim/intake/exhaust while preserving the selected factory paint.
  await tap(page, '.cfg-foot [data-act="reset"]');
  await waitStockConfig(page, { paint: 1, count: stockCount, outlet: stockOutlet });
  await shot(page, 'stock-restored-touch');
  const resetState = await waitStockExhaustModel(page, stockCount, stockOutlet);
  assert.equal(resetState.ok, true, `stock meshes restored: ${JSON.stringify(resetState.why)}`);
  log('PASS touch Reset restores stock rims/intake/exhaust 3D and sound while keeping silver paint');

  // Paint back to white (full factory paint round trip) and stock parts list.
  await tap(page, '.cfg-tab[data-tab="paint"]');
  await tap(page, '.cfg-card[data-set="paint"][data-v="0"]');
  await page.waitForFunction(() => {
    const a = window.__app, m = a.model;
    return a.state.colorIndex === 0 && a.config.config.paint === 0 && m.id === 'vit401g1' &&
      m.partById.get('front_fender')?.info?.partNo === '28108010000ABA' &&
      document.querySelector('.cfg-card[data-set="paint"][data-v="0"]')?.classList.contains('on') &&
      !new URL(location.href).searchParams.has('cfg') && !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 });
  await tap(page, '.cfg-tab[data-tab="parts"]');
  await page.waitForFunction(() => !!document.querySelector('.cfg-body table.cfg-pl') &&
    !document.querySelector('.cfg-body')?.innerText.includes('Building parts list'), WAIT);
  const stockParts = await page.evaluate(() => document.querySelector('.cfg-body').innerText);
  for (const pn of ['94305007031', '28105050044', '28605083033', '94306001000', '93006015000',
    '93006001060', '28609001033JAA', '28610001033JAA']) {
    assert.ok(stockParts.includes(pn), `stock Vitpilen parts list missing ${pn}`);
  }
  assert.match(stockParts, /research\/husqvarna-vitpilen401\/parts\.json/);
  assert.match(stockParts, /2020–23 Vitpilen 401 catalogue/);
  assert.ok(!/tomos/i.test(stockParts), 'stock Vitpilen parts list has no Tomos text');
  await shot(page, 'parts-stock');
  log('PASS paint returns to MY2022 white and stock parts list has all OEM Vitpilen numbers');

  await tap(page, '.cfg-x');
  await page.waitForFunction(() => !window.__app.config.panel.isOpen && !document.querySelector('.cfg.open'), WAIT);

  // Ride: real touch upshift, pause menu, Garage return.
  await page.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.waitForFunction(() => matchMedia('(orientation: landscape)').matches, WAIT);
  await tap(page, '#modes [data-mode="ride"]');
  await page.waitForFunction(() => window.__app.rideActive && window.__app.ride.menu?.open, { timeout: 90000 });
  const freeRide = '.thg-menu.entry .list .mi:first-child';
  assert.equal(await page.$eval(freeRide + ' .nm', el => el.textContent), 'Free Ride');
  await tap(page, freeRide);
  await page.waitForFunction(() => {
    const { ride, rideActive } = window.__app;
    return rideActive && ride?.model.id === 'vit401g1' && ride.game.mode === 'free' && !ride.menu?.open;
  }, { timeout: 90000 });
  await page.waitForFunction(() => {
    const { ride, sound } = window.__app;
    return ride.engine.running && !ride.engine.starting && !!ride.touch &&
      sound?.engine === 'physical' && sound.mode === 'worklet' && sound.inner?.context?.state === 'running' &&
      ride.phys.gear === 0;
  }, WAIT);
  await tap(page, '.ride-touch [data-action="gearUp"]');
  await page.waitForFunction(() => window.__app.ride.phys.gear === 1, WAIT);
  await tap(page, '.ride-touch [data-action="gearUp"]');
  await page.waitForFunction(() => {
    const r = window.__app.ride;
    return r.phys.gear === 2 && r.engine.running && r.shiftLog.some(s => s.from === 1 && s.gear === 2);
  }, WAIT);
  const upshift = await page.evaluate(() => {
    const r = window.__app.ride;
    const last = r.shiftLog.filter(s => s.gear === 2 && s.from === 1).at(-1);
    return { gear: r.phys.gear, shift: last, soundEngine: window.__app.sound?.engine, soundMode: window.__app.sound?.mode };
  });
  assert.equal(upshift.gear, 2);
  assert.equal(upshift.shift.from, 1);
  assert.equal(upshift.soundEngine, 'physical');
  assert.equal(upshift.soundMode, 'worklet');
  await shot(page, 'ride-gear2');

  await tap(page, '.ride-touch [data-action="pause"]');
  await page.waitForFunction(() => {
    const r = window.__app.ride;
    return r.menu?.open && r.menu.kind === 'pause' && r.paused && document.querySelector('.thg-menu.on');
  }, WAIT);
  const pauseText = await page.$eval('.thg-menu.on', el => el.innerText);
  assert.match(pauseText, /paused/i);
  assert.match(pauseText, /Garage/);
  await shot(page, 'ride-paused');
  const garageBtn = '.thg-menu.on .row2 .mi:last-child';
  assert.equal(await page.$eval(garageBtn + ' .nm', el => el.textContent), 'Garage');
  await tap(page, garageBtn);
  await page.waitForFunction(() => {
    const a = window.__app;
    return document.querySelector('#app[data-mode="garage"]') && !a.ride && !a.rideActive &&
      a.model.id === 'vit401g1' && a.model.root.parent === a.viewer.bikeHolder && a.viewer.garage.visible &&
      a.config.config.paint === 0 && a.config.config.rims === 'oem' &&
      a.config.config.intake === 'vit401g1-intake-stock' && a.config.config.exhaust === 'vit401g1-stock' &&
      !a.model.parts.some(p => p.runtime || p.configHidden);
  }, WAIT);
  log('PASS Ride touch gearUp 1→2 logs a real upshift; paused Ride menu returns to Garage with stock model', upshift);
  await context.close();

  // ── Page B: clean desktop boot from the shared build URL; key 8/0 isolation; restore/reset ──
  const clean = await browser.createBrowserContext();
  const pageB = await desktopPage(clean, 'desktop-share');
  await pageB.goto(shareUrl, { waitUntil: 'load', timeout: 90000 });
  await waitBike(pageB, BIKE);
  await pageB.waitForFunction(({ count, outlet }) => {
    const a = window.__app, c = a.config?.config, m = a.model, hub = a.config?.sound;
    if (!c || !m || m.id !== 'vit401g1') return false;
    const vis = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
    const ids = ['header', 'exhaust_gasket', 'exhaust_clamp', 'premuffler', 'heat_shield', 'lambda_sensor',
      'exhaust_link', 'muffler', 'silencer_protection', 'silencer_hanger'];
    const stockVisible = ids.every(id => { const p = m.partById.get(id); return p && vis(p.object) && !p.configHidden; });
    const noCfgParts = !m.parts.some(p => p.runtime || p.configHidden || /^am_/.test(p.id));
    const rimMats = [];
    for (const id of ['front_rim', 'rear_rim']) {
      m.partById.get(id)?.object.traverse(o => {
        if (!o.isMesh || !o.material?.color) return;
        rimMats.push(o.material.color.getHexString());
      });
    }
    const o = m.geometry.exhaustOutlet;
    const outletOk = outlet.every((v, i) => Math.abs(o.getComponent(i) - v) < 1e-7);
    const hubOk = hub && hub.exhaustId === 'vit401g1-leovince-lv10' && hub.intakeId === 'vit401g1-intake-snorkel-out';
    return c.paint === 1 && c.rims === 'gold' && c.intake === 'vit401g1-intake-snorkel-out' && c.exhaust === 'vit401g1-leovince-lv10' &&
      a.state.colorIndex === 1 && m.partById.get('front_fender')?.info?.partNo === '28108010000KDB' &&
      rimMats.includes('c9a13b') && m.parts.length === count && stockVisible && noCfgParts && outletOk && hubOk &&
      a.config.notes.some(n => /stock MY2020–23 3D exhaust retained/i.test(n)) &&
      !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 }, { count: stockCount, outlet: stockOutlet });
  const restored = await pageB.evaluate(() => {
    const a = window.__app;
    return {
      bike: a.model.id, paint: a.config.config.paint, rims: a.config.config.rims,
      intake: a.config.config.intake, exhaust: a.config.config.exhaust,
      code: a.config.encode(), url: new URL(location.href).searchParams.get('cfg'),
      parts: a.model.parts.length, runtime: a.model.parts.filter(p => p.runtime).map(p => p.id),
      hidden: a.model.parts.filter(p => p.configHidden).map(p => p.id),
      outlet: a.model.geometry.exhaustOutlet.toArray(),
    };
  });
  assert.equal(restored.bike, BIKE);
  assert.equal(restored.paint, 1);
  assert.equal(restored.rims, 'gold');
  assert.equal(restored.intake, INTAKE_OPEN);
  assert.equal(restored.exhaust, LEO);
  assert.equal(restored.code, FULL_CODE);
  assert.equal(restored.url, FULL_CODE);
  assert.equal(restored.parts, stockCount);
  assert.deepEqual(restored.runtime, []);
  assert.deepEqual(restored.hidden, []);
  assert.deepEqual(restored.outlet, stockOutlet);
  log('PASS clean desktop share link restores silver paint, gold rims, open intake, LV-10 sound and stock 3D meshes', restored);

  // Key 9 -> SX 125 stays stock; key 0 -> Vitpilen restores its applied build (no contamination).
  await pageB.evaluate(() => document.activeElement?.blur?.());
  await pageB.keyboard.press('9');
  await waitBike(pageB, 'sx125');
  await pageB.waitForFunction(() => {
    const a = window.__app, c = a.config?.config, m = a.model, hub = a.config?.sound;
    return c?.bike === 'sx125' && a.config.encode() === '1.8.0.0.0.0.0.00000' &&
      c.paint === 0 && c.rims === 'oem' && c.intake === 'sx125-intake-stock' && c.exhaust === 'sx125-stock-e5' &&
      !m.parts.some(p => p.runtime || p.configHidden) &&
      hub?.exhaustId === 'sx125-stock-e5' && hub?.intakeId === 'sx125-intake-stock' &&
      !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 });
  const sxState = await pageB.evaluate(() => ({ bike: window.__app.model.id, code: window.__app.config.encode(), hub: window.__app.config.sound.exhaustId }));
  assert.equal(sxState.code, '1.8.0.0.0.0.0.00000');
  log('PASS key 9 selects clean stock SX 125; Vitpilen build did not contaminate it', sxState);

  await pageB.keyboard.press('0');
  await waitBike(pageB, BIKE);
  await pageB.waitForFunction(({ count, outlet }) => {
    const a = window.__app, c = a.config?.config, m = a.model;
    if (!c || !m || m.id !== 'vit401g1' || c.paint !== 1 || a.state.colorIndex !== 1) return false;
    const vis = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
    const stockVisible = ['muffler', 'premuffler', 'header'].every(id => {
      const p = m.partById.get(id); return p && vis(p.object) && !p.configHidden;
    });
    const o = m.geometry.exhaustOutlet;
    return c.rims === 'gold' && c.intake === 'vit401g1-intake-snorkel-out' && c.exhaust === 'vit401g1-leovince-lv10' &&
      m.partById.get('front_fender')?.info?.partNo === '28108010000KDB' &&
      m.parts.length === count && stockVisible && !m.parts.some(p => p.runtime || p.configHidden) &&
      outlet.every((v, i) => Math.abs(o.getComponent(i) - v) < 1e-7) &&
      a.config.encode() === '1.9.1.3.0.3.1.00000' && !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 }, { count: stockCount, outlet: stockOutlet });
  log('PASS key 0 selects Vitpilen in garage and restores its applied silver/gold/open-intake/LV-10 build');

  // UI reflects the restored build; reset via button restores stock parts, then paint returns to white.
  await openConfigurator(pageB);
  await pageB.waitForSelector('.cfg-card[data-set="paint"]', { visible: true });
  assert.ok(await pageB.$eval('.cfg-card[data-set="paint"][data-v="1"]', el => el.classList.contains('on')));
  await tap(pageB, '.cfg-tab[data-tab="wheels"]');
  await pageB.waitForSelector('.cfg-chip[data-set="rims"][data-v="gold"].on', { visible: true });
  await tap(pageB, '.cfg-tab[data-tab="intake"]');
  await pageB.waitForSelector(`.cfg-card[data-set="intake"][data-v="${INTAKE_OPEN}"].on`, { visible: true });
  await tap(pageB, '.cfg-tab[data-tab="exhaust"]');
  await pageB.waitForSelector(`.cfg-card[data-set="exhaust"][data-v="${LEO}"].on`, { visible: true });
  assert.match(await pageB.$eval(`.cfg-card[data-set="exhaust"][data-v="${LEO}"]`, el => el.innerText), /sound-only/i);
  await shot(pageB, 'share-restored-ui');
  await tap(pageB, '.cfg-foot [data-act="reset"]');
  await waitStockConfig(pageB, { paint: 1, count: stockCount, outlet: stockOutlet });
  await tap(pageB, '.cfg-tab[data-tab="parts"]');
  await pageB.waitForFunction(() => !!document.querySelector('.cfg-body table.cfg-pl') &&
    !document.querySelector('.cfg-body')?.innerText.includes('Building parts list'), WAIT);
  const cleanStockParts = await pageB.evaluate(() => document.querySelector('.cfg-body').innerText);
  for (const pn of ['94305007031', '28105050044', '28605083033', '94306001000', '93006015000', '93006001060']) {
    assert.ok(cleanStockParts.includes(pn), `desktop stock parts list missing ${pn}`);
  }
  assert.ok(cleanStockParts.includes('research/husqvarna-vitpilen401/parts.json'));
  await tap(pageB, '.cfg-tab[data-tab="paint"]');
  await tap(pageB, '.cfg-card[data-set="paint"][data-v="0"]');
  await pageB.waitForFunction(() => {
    const a = window.__app, m = a.model;
    return a.state.colorIndex === 0 && a.config.config.paint === 0 && m.id === 'vit401g1' &&
      m.partById.get('front_fender')?.info?.partNo === '28108010000ABA' &&
      document.querySelector('.cfg-card[data-set="paint"][data-v="0"]')?.classList.contains('on') &&
      !new URL(location.href).searchParams.has('cfg') && !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 });
  log('PASS desktop Reset restores stock rims/intake/exhaust/parts; paint returns to white and URL clears cfg');
  await pageB.goto(base + '?bike=sx125&game=free&quality=low');
  await waitBike(pageB, 'sx125');
  await openConfigurator(pageB);
  await tap(pageB, '.cfg-tab[data-tab="exhaust"]');
  await tap(pageB, '.cfg-filter [data-filter="decat"]');
  assert.deepEqual(await pageB.$$eval('.cfg-card[data-set="exhaust"]', cards => cards.map(c => c.dataset.v)),
    ['sx125-gpr-decat']);
  await tap(pageB, '.cfg-x');
  await pageB.keyboard.press('r');
  await pageB.waitForFunction(() => __app.rideActive && !__app.ride.menu.open, WAIT);
  await pageB.keyboard.press('Escape');
  await pageB.waitForFunction(() => __app.ride.paused && __app.ride.menu.kind === 'pause', WAIT);
  await pageB.keyboard.press('0');
  await pageB.waitForFunction(() => __app.rideActive && __app.ride.model.id === 'vit401g1', WAIT);
  await pageB.keyboard.press('9');
  await pageB.waitForFunction(() => __app.rideActive && __app.ride.model.id === 'sx125', WAIT);
  log('PASS both workshops list pipe variants and paused and active Ride accept 0 and 9');
  results.ok = true;
  results.checks = logs;
  await clean.close();

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  fs.writeFileSync(path.join(OUT, 'test.log'), logs.join('\n') + '\n');
  console.log(`vit-browser-test: PASS (artifacts in ${path.relative(root, OUT)})`);
}

try {
  await run();
} catch (e) {
  const pages = browser ? await browser.pages() : [];
  const active = pages.at(-1);
  if (active && !active.isClosed()) {
    await active.screenshot({ path: path.join(OUT, 'failure.jpg'), type: 'jpeg', quality: 82 }).catch(() => {});
    results.atFailure = await active.evaluate(() => ({
      bike: window.__app?.model?.id, mode: window.__app?.state?.mode,
      config: window.__app?.config?.config, exhaust: window.__app?.sound?.exhaustId,
      gear: window.__app?.ride?.phys?.gear ?? window.__app?.engine?.dyno?.gear,
      selected: window.__app?.state?.selected,
      hit: document.activeElement?.className,
    })).catch(() => null);
    console.error('Failure state', results.atFailure);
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
