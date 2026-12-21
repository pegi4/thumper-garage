// Compact real-browser integration harness for newer motorcycles.
//   CHROME_SLOTS=1 node tools/multi-browser-test.mjs fz6 [--out build/multi-browser/fz6]
// Covers: 320x568 touch picker last-card scroll/tap, no digit shortcut for bike #11+,
// live 3D assembly, workshop paint change, alternative exhaust + available intake with the
// stock 3D geometry retained, matching parts list, share-link reload, key 0 switch-away
// and return, plus a basic real Ride touch input and Garage return.
// Supported cases: fz6 (Yamaha FZ6-S Fazer), f900xr (BMW F 900 XR), vit401g2.
// Audio limiter, dyno and HUD are covered separately.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawArgs = process.argv.slice(2);
let bikeArg = null, outArg = null;
for (let i = 0; i < rawArgs.length; i++) {
  const a = rawArgs[i];
  if (a === '--out') outArg = rawArgs[++i];
  else if (a === '--bike') bikeArg = rawArgs[++i];
  else if (!a.startsWith('-') && !bikeArg) bikeArg = a;
  else throw new Error(`Unknown argument: ${a}`);
}
const CASES = {
  fz6: {
    name: /FZ6|Fazer/i,
    paintCount: 3,
    paintLabels: [/Galaxy Blue/i, /Diamond Black/i, /Silver Storm/i],
    paintSteps: [
      { v: 1, label: /Diamond Black/i, frontRimNo: '5SL-25168-00-98', rearRimNo: '5SL-25338-00-98' },
      { v: 2, label: /Silver Storm/i, frontRimNo: '5SL-25168-00-98', rearRimNo: '5SL-25338-00-98' },
    ],
    wheelNos: { 0: ['5SL-25168-00-35', '5SL-25338-00-35'], 1: ['5SL-25168-00-98', '5SL-25338-00-98'], 2: ['5SL-25168-00-98', '5SL-25338-00-98'] },
    stockExhaust: 'fz6-stock', stockIntake: 'fz6-intake-stock',
    altExhaust: 'fz6-leovince-lvone', altIntake: 'fz6-intake-panel-filter',
    exhaustCount: 11, intakeCount: 2,
    retained: /stock 2005 5VX6 3D exhaust retained/i,
    retainedNote: /uses the stock Fazer exhaust geometry/i,
    modified: [/LeoVince/i, /panel filter/i, /2005 5VX6/],
    stockOems: ['5VX-14710-00', '5VX-13750-01'],
    partsSource: 'research/yamaha-fz6-fazer/data/catalogue_fz6fazer_2005_5vx6.json',
    forbidden: /tomos|sx125|vitpilen/i,
  },
  f900xr: {
    name: /F\s?900\s?XR/i,
    paintCount: 2,
    paintLabels: [/Light White/i, /Racing Red/i],
    paintSteps: [{ v: 1, label: /Racing Red/i, frontRimNo: '36318550395', rearRimNo: '36319457007' }],
    wheelNos: { 0: ['36 31 8 531 205', '36 31 8 567 893'], 1: ['36 31 8 550 395', '36 31 9 457 007'] },
    stockExhaust: 'f900xr-stock', stockIntake: 'f900xr-intake-stock',
    altExhaust: 'f900xr-akrapovic-ti', altIntake: null, intakeCount: 1, exhaustCount: 10,
    retained: /stock 2020–24 0K21 3D exhaust retained/i,
    retainedNote: /stock right-side exhaust/i,
    modified: [/2020–24 0K21/, /Akrap|LeoVince|SC-Project|Mivv|Arrow|Remus|decat|straight/i],
    stockOems: ['18 51 8 394 361', '18 51 8 565 022', '13 71 8 404 341'],
    partsSource: 'research/bmw-f900xr/parts.json',
    forbidden: /tomos|sx125|vitpilen/i,
  },
  vit401g2: {
    name: /Vitpilen 401 Gen 2/i,
    paintCount: 2, paintLabels: [/Midnight/i, /Factory white/i],
    paintSteps: [{ v: 1, label: /Factory white/i, frontRimNo: 'A61609001044C1', rearRimNo: 'A61610001044C1' }],
    wheelNos: { 1: ['A61609001044C1', 'A61610001044C1'] },
    stockExhaust: 'vit401g2-stock', stockIntake: 'vit401g2-intake-stock',
    altExhaust: 'vit401g2-gpr-gp-revo', altIntake: 'vit401g2-intake-duct-off', intakeCount: 2, exhaustCount: 4,
    retained: /3D exhaust retained/i,
    retainedNote: /retains the stock Vitpilen 401 exhaust geometry/i,
    modified: [/GPR/i, /Front intake channel removed/i, /A61708062010ACA/],
    stockOems: ['96305107000', '96305050000', '96306015000', '96341190000', '96341090000'],
    partsSource: 'research/husqvarna-vitpilen401',
    forbidden: /tomos|sx125|fz6|f900/i,
  },
};
const bikeId = bikeArg || 'fz6';
const cfg = CASES[bikeId];
if (!cfg) throw new Error(`Unknown bike '${bikeId}'. Choose: ${Object.keys(CASES).join(', ')}`);
const outArgResolved = outArg || `build/multi-browser/${bikeId}`;
const OUT = path.resolve(root, outArgResolved);
if (!OUT.startsWith(path.resolve(root, 'build') + path.sep)) throw new Error('--out must be inside build/');
fs.mkdirSync(OUT, { recursive: true });

const logs = [], results = { bike: bikeId }, errors = [];
const log = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); logs.push(s); console.log(s); };
const WAIT = { timeout: 30000 };
let release = null, server = null, browser = null;

const nextFrames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function tap(page, selector) {
  const h = await page.waitForSelector(selector, { visible: true, timeout: 30000 });
  await h.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  await page.waitForFunction(async (el) => {
    if (!el.isConnected || el.matches(':disabled')) return false;
    const r = el.getBoundingClientRect();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const next = el.getBoundingClientRect();
    if (Math.abs(next.left - r.left) + Math.abs(next.top - r.top) > 0.1) return false;
    const hit = document.elementFromPoint(next.left + next.width / 2, next.top + next.height / 2);
    return !!hit && (el.contains(hit) || el.closest('button')?.contains(hit));
  }, { timeout: 6000 }, h).catch(() => { throw new Error('Could not tap ' + selector); });
  if (page.viewport()?.hasTouch) await h.tap();
  else await h.click();
}

async function shot(page, name) {
  await nextFrames(page);
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 82 });
  log('shot', name);
}

function attachErrors(page, label) {
  page.on('pageerror', (e) => errors.push(`[${label} pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label} console.error] ${m.text()}`); });
}

async function newPage(context, label, viewport) {
  const page = await context.newPage();
  attachErrors(page, label);
  await page.setViewport(viewport);
  if (viewport.hasTouch) await page.setUserAgent('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36');
  return page;
}

async function waitBike(page, id) {
  await page.waitForFunction((id) => {
    const a = window.__app;
    return window.__ready === true && a?.model?.id === id && a?.state?.bikeId === id &&
      window.__report?.bike === id && !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 }, id);
}

async function openConfigurator(page) {
  if (!await page.evaluate(() => !!window.__app?.config?.panel?.isOpen)) await tap(page, '#modes .cfg-mode');
  await page.waitForFunction(() => {
    const p = window.__app?.config?.panel;
    const panel = document.querySelector('.cfg.open');
    return !!p?.isOpen && panel && document.body.classList.contains('cfg-open') &&
      !panel.getAnimations().some((a) => a.playState === 'running');
  }, { timeout: 15000 });
}

async function waitParts(page) {
  await page.waitForFunction(() => !!document.querySelector('.cfg-body table.cfg-pl') &&
    !document.querySelector('.cfg-body')?.innerText.includes('Building parts list'), WAIT);
  return page.$eval('.cfg-body', (el) => el.innerText);
}

async function cardList(page, set) {
  return page.$$eval(`.cfg-card[data-set="${set}"]`, (cards) => cards.map((el) => ({
    id: el.dataset.v, text: el.innerText.trim(), virtual: /virtual/i.test(el.innerText),
  })));
}

function chooseAlt(cards, preferredId, stockId, label) {
  let card = preferredId ? cards.find((c) => c.id === preferredId) : null;
  if (!card) card = cards.find((c) => c.id !== stockId && !c.virtual && !/straight/i.test(c.id))
    || cards.find((c) => c.id !== stockId);
  assert.ok(card, `${label} option is present (found: ${cards.map((c) => c.id).join(', ')})`);
  return card;
}

async function waitConfig(page, o) {
  const ok = await page.waitForFunction((o) => {
    const a = window.__app, m = a.model, c = a.config?.config, hub = a.config?.sound || a.sound;
    if (!m || m.id !== o.bike || !c) return false;
    if (o.paint != null && (c.paint !== o.paint || a.state.colorIndex !== o.paint)) return false;
    if (o.exhaust && c.exhaust !== o.exhaust) return false;
    if (o.intake && c.intake !== o.intake) return false;
    if (o.stock) {
      if (c.rims !== 'oem' || c.tyres !== 'oem') return false;
      if (hub && hub.exhaustId && hub.exhaustId !== o.exhaust) return false;
      if (hub && hub.intakeId && hub.intakeId !== o.intake) return false;
      if (hub?.inner && hub.inner.exhaustId && hub.inner.exhaustId !== o.exhaust) return false;
      if (hub?.inner && hub.inner.intakeId && hub.inner.intakeId !== o.intake) return false;
      const vis = (obj) => { for (let x = obj; x; x = x.parent) if (x.visible === false) return false; return true; };
      if (m.parts.length !== o.parts) return false;
      if (m.parts.some((p) => p.runtime || p.configHidden || /^am_/.test(p.id))) return false;
      for (const id of o.allPartIds) {
        const p = m.partById.get(id);
        if (!p || !vis(p.object)) return false;
      }
      const out = m.geometry.exhaustOutlet.toArray();
      if (!out.every((v, i) => Math.abs(v - o.outlet[i]) < 1e-9)) return false;
    }
    if (o.colorOn && !document.querySelector(`.cfg-card[data-set="paint"][data-v="${o.paint}"]`)?.classList.contains('on')) return false;
    return !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: o.timeout || 30000 }, o).then(() => true).catch(() => false);
  const state = await page.evaluate(() => {
    const a = window.__app, m = a.model, hub = a.config?.sound || a.sound;
    return {
      bike: m?.id, parts: m?.parts.length, config: a.config?.config?.bike ? { ...a.config.config } : null,
      outlet: m?.geometry?.exhaustOutlet?.toArray?.(), notes: (a.config?.notes || []).slice(),
      runtime: (m?.parts || []).filter((p) => p.runtime).map((p) => p.id),
      hidden: (m?.parts || []).filter((p) => p.configHidden).map((p) => p.id),
      hub: hub ? { exhaustId: hub.exhaustId, intakeId: hub.intakeId, inner: hub.inner ? { exhaustId: hub.inner.exhaustId, intakeId: hub.inner.intakeId } : null } : null,
      code: a.config?.encode?.(), url: new URL(location.href).searchParams.get('cfg'),
      colorIndex: a.state?.colorIndex,
      rimNos: ['front_rim', 'rear_rim'].map((id) => m?.partById?.get(id)?.info?.partNo ?? null),
    };
  });
  assert.ok(ok, `waitConfig timed out (${JSON.stringify({ o, state })}).`);
  return state;
}

async function run() {
  release = await acquireChromeSlot();
  server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });

  // ── Phone 320x568: picker last card, paint, exhaust/intake, parts, share, ride ──
  const context = await browser.createBrowserContext();
  const page = await newPage(context, '320-touch', { width: 320, height: 568, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  results.gpu = await assertGpu(page);
  log('GPU', results.gpu);
  await page.goto(`${base}?bike=xr650r&preload=0`, { waitUntil: 'load', timeout: 90000 });
  await waitBike(page, 'xr650r');

  await tap(page, '#bike-btn');
  await page.waitForFunction(() => document.querySelector('#picker')?.classList.contains('on'));
  const cards = await page.$$eval('#picker .bike-card', (els) => els.map((el, i) => ({
    i, num: el.querySelector('.bike-num')?.textContent || '', text: el.innerText,
  })));
  const target = cards.find((c) => cfg.name.test(c.text));
  assert.ok(target, `${bikeId} card present in picker`);
  assert.ok(cards.length >= 11, 'picker includes FZ6 and later bikes');
  const head = await page.$eval('#picker .picker-head .muted', (el) => el.textContent);
  assert.match(head, /1–9, 0/, 'picker advertises only ten digit shortcuts');
  assert.equal(head, `${cards.length} bikes · press 1–9, 0`, 'bike count and ten digit shortcuts');
  for (const c of cards) if (c.i >= 10) assert.equal(c.num, '', `bike #${c.i + 1} has no bogus digit label`);
  const lastReach = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#picker .bike-card')];
    const last = cards.at(-1), wrap = last.closest('.picker-card');
    last.scrollIntoView({ block: 'center', inline: 'center' });
    const r = last.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      index: cards.length - 1, num: last.querySelector('.bike-num')?.textContent || '',
      scrollTop: wrap.scrollTop, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
      hit: !!hit && last.contains(hit),
    };
  });
  assert.ok(lastReach.inView && lastReach.hit, 'actual last picker card is reachable after scrolling');
  assert.ok(lastReach.scrollTop > 0, 'picker scrolled to reach its last card at 320x568');
  if (lastReach.index >= 10) assert.equal(lastReach.num, '', 'last card has no digit shortcut');
  await tap(page, `#picker .bike-card:nth-child(${target.i + 1})`);
  await waitBike(page, bikeId);
  const boot = await page.evaluate(() => {
    const a = window.__app, m = a.model;
    let meshes = 0;
    m.root.traverse((o) => { if (o.isMesh) meshes++; });
    return {
      title: document.querySelector('#bike-btn')?.innerText || document.querySelector('#topbar .bb-name')?.textContent || '',
      warnings: window.__report?.warnings || [],
      parts: m.parts.length, meshes, ids: m.parts.map((p) => p.id),
      outlet: m.geometry.exhaustOutlet.toArray(),
    };
  });
  assert.match(boot.title, cfg.name);
  assert.ok(!boot.warnings.some((w) => /build failed/i.test(String(w))), `build failed: ${boot.warnings.join(' | ')}`);
  assert.ok(boot.parts > 20 && boot.meshes > 20, `live 3D assembly built (${boot.parts} parts, ${boot.meshes} meshes)`);
  assert.ok(boot.outlet.every(Number.isFinite), 'exhaust outlet exists');
  const baseGeom = { bike: bikeId, parts: boot.parts, outlet: boot.outlet, allPartIds: boot.ids };
  log('PASS 320x568 picker last-card scroll/tap selects', bikeId, { lastIndex: lastReach.index, scrollTop: lastReach.scrollTop, parts: boot.parts, meshes: boot.meshes });

  await openConfigurator(page);
  await page.waitForSelector('.cfg-card[data-set="paint"]', { visible: true });
  const paintLabels = await page.$$eval('.cfg-card[data-set="paint"] .t', (ns) => ns.map((n) => n.textContent.trim()));
  if (cfg.paintCount != null) assert.equal(paintLabels.length, cfg.paintCount, 'expected paint count');
  if (cfg.paintLabels) cfg.paintLabels.forEach((re, i) => assert.match(paintLabels[i], re, `paint ${i} label`));
  const paintSteps = cfg.paintSteps;
  let lastPaint = 0;
  for (const step of paintSteps) {
    await tap(page, `.cfg-card[data-set="paint"][data-v="${step.v}"]`);
    await page.waitForFunction(({ v, frontRimNo, rearRimNo }) => {
      const a = window.__app, m = a.model, c = a.config?.config;
      if (!c || !m || c.paint !== v || a.state.colorIndex !== v) return false;
      if (frontRimNo && m.partById.get('front_rim')?.info?.partNo !== frontRimNo) return false;
      if (rearRimNo && m.partById.get('rear_rim')?.info?.partNo !== rearRimNo) return false;
      const hex = a.specs?.colors?.[v]?.primary?.replace('#', '').toLowerCase();
      let seen = false;
      for (const p of m.parts) p.object.traverse((o) => {
        if (hex && o.isMesh && o.material && !Array.isArray(o.material) && o.material.color?.getHexString() === hex) seen = true;
      });
      return seen && document.querySelector(`.cfg-card[data-set="paint"][data-v="${v}"]`)?.classList.contains('on') &&
        !document.querySelector('#loading')?.classList.contains('on');
    }, { timeout: 90000 }, { v: step.v, frontRimNo: step.frontRimNo || null, rearRimNo: step.rearRimNo || null });
    assert.match(paintLabels[step.v], step.label);
    lastPaint = step.v;
    log('PASS paint applied live', { paint: step.v, label: paintLabels[step.v] });
    await shot(page, `paint-${step.v}`);
  }

  if (cfg.wheelNos?.[lastPaint]) {
    await tap(page, '.cfg-tab[data-tab="wheels"]');
    const wheels = await page.$eval('.cfg-body', el => el.innerText);
    for (const pn of cfg.wheelNos[lastPaint]) assert.ok(wheels.includes(pn), 'paint-specific wheel reference ' + pn);
  }
  await tap(page, '.cfg-tab[data-tab="intake"]');
  await page.waitForSelector('.cfg-card[data-set="intake"]', { visible: true });
  const intakeCards = await cardList(page, 'intake');
  if (cfg.intakeCount != null) assert.equal(intakeCards.length, cfg.intakeCount, 'expected intake count');
  const intake = cfg.intakeCount === 1 ? intakeCards[0] :
    chooseAlt(intakeCards, cfg.altIntake, cfg.stockIntake, 'alternative/open intake');
  assert.equal(intake.id, cfg.altIntake ?? cfg.stockIntake);
  await tap(page, `.cfg-card[data-set="intake"][data-v="${intake.id}"]`);
  await waitConfig(page, { ...baseGeom, stock: true, paint: lastPaint, exhaust: cfg.stockExhaust, intake: intake.id });

  await tap(page, '.cfg-tab[data-tab="exhaust"]');
  await page.waitForSelector('.cfg-card[data-set="exhaust"]', { visible: true });
  const exCards = await cardList(page, 'exhaust');
  if (cfg.exhaustCount != null) assert.equal(exCards.length, cfg.exhaustCount, 'expected exhaust count');
  const exhaust = chooseAlt(exCards, cfg.altExhaust, cfg.stockExhaust, 'alternative exhaust');
  await tap(page, `.cfg-card[data-set="exhaust"][data-v="${exhaust.id}"] .t`);
  const modifiedState = await waitConfig(page, { ...baseGeom, stock: true, paint: lastPaint, exhaust: exhaust.id, intake: intake.id });
  assert.match(await page.$eval(`.cfg-card[data-set="exhaust"][data-v="${exhaust.id}"]`, (el) => el.innerText), cfg.retained);
  assert.ok(modifiedState.notes.some((n) => (cfg.retainedNote ?? cfg.retained).test(n)), `retention note present: ${modifiedState.notes.join(' | ')}`);
  assert.deepEqual(modifiedState.runtime, []);
  assert.deepEqual(modifiedState.hidden, []);
  assert.deepEqual(modifiedState.outlet, boot.outlet);
  log('PASS exhaust and intake choices keep stock 3D assembly/outlet', { exhaust: exhaust.id, intake: intake.id, parts: modifiedState.parts, hub: modifiedState.hub });
  await shot(page, 'exhaust-intake-stock-geometry');

  await tap(page, '.cfg-tab[data-tab="parts"]');
  const modText = await waitParts(page);
  for (const re of cfg.modified) assert.match(modText, re, `modified parts list missing ${re}`);
  assert.match(modText, cfg.retained);
  assert.ok(modText.includes(cfg.partsSource), `modified parts list cites ${cfg.partsSource}`);
  if (intake.id !== cfg.stockIntake)
    assert.ok(modText.includes(intake.text.split('\n')[0].trim()), 'modified parts list names the selected intake');
  else assert.ok(modText.includes('13 71 8 404 341'), 'BMW stock airbox retained');
  if (cfg.wheelNos?.[lastPaint]) for (const pn of cfg.wheelNos[lastPaint]) assert.ok(modText.includes(pn), `modified parts list wheel ${pn}`);
  assert.ok(!cfg.forbidden.test(modText), 'modified parts list has no unrelated bike text');
  log('PASS modified parts list matches selected paint/exhaust/intake');

  await tap(page, '.cfg-foot [data-act="share"]');
  await page.waitForFunction(() => {
    const v = document.querySelector('.cfg-share.on input')?.value || '';
    return v.includes('bike=') && v.includes('cfg=');
  }, { timeout: 15000 });
  const shareUrl = await page.$eval('.cfg-share.on input', (el) => el.value);
  const shared = new URL(shareUrl);
  assert.equal(shared.searchParams.get('bike'), bikeId);
  assert.ok(shared.searchParams.get('cfg'));
  assert.equal(shared.searchParams.get('color'), lastPaint ? String(lastPaint) : null);
  assert.equal(modifiedState.code, shared.searchParams.get('cfg'));
  results.shareUrl = shareUrl;
  log('PASS share link captures applied build', shared.searchParams.get('cfg'));

  await tap(page, '.cfg-foot [data-act="reset"]');
  const stockState = await waitConfig(page, { ...baseGeom, stock: true, paint: lastPaint, exhaust: cfg.stockExhaust, intake: cfg.stockIntake });
  assert.deepEqual(stockState.runtime, []);
  const stockText = await waitParts(page);
  for (const oem of cfg.stockOems) assert.ok(stockText.includes(oem), `stock parts list missing ${oem}`);
  if (cfg.wheelNos?.[lastPaint]) for (const pn of cfg.wheelNos[lastPaint]) assert.ok(stockText.includes(pn), `stock parts list wheel ${pn}`);
  assert.ok(stockText.includes(cfg.partsSource), `stock parts list cites ${cfg.partsSource}`);
  assert.ok(!cfg.forbidden.test(stockText), 'stock parts list has no unrelated bike text');
  log('PASS Reset restores stock exhaust/intake/parts while keeping paint', { paint: lastPaint });
  await tap(page, '.cfg-x');
  await page.waitForFunction(() => !window.__app.config.panel.isOpen && !document.querySelector('.cfg.open'), WAIT);

  // Real Ride touch input, pause and return to Garage.
  await page.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.waitForFunction(() => matchMedia('(orientation: landscape)').matches, WAIT);
  await tap(page, '#modes [data-mode="ride"]');
  await page.waitForFunction(() => window.__app.rideActive && window.__app.ride.menu?.open, { timeout: 90000 });
  assert.equal(await page.$eval('.thg-menu.entry .list .mi:first-child .nm', (el) => el.textContent), 'Free Ride');
  await tap(page, '.thg-menu.entry .list .mi:first-child');
  await page.waitForFunction((id) => {
    const { ride, rideActive } = window.__app;
    return rideActive && ride?.model.id === id && ride.game.mode === 'free' && !ride.menu?.open;
  }, { timeout: 90000 }, bikeId);
  await page.waitForFunction(() => {
    const { ride } = window.__app;
    return ride.engine.running && !ride.engine.starting && !!ride.touch && ride.phys.gear === 0;
  }, WAIT);
  await tap(page, '.ride-touch [data-action="gearUp"]');
  await page.waitForFunction(() => window.__app.ride.phys.gear === 1, WAIT);
  await tap(page, '.ride-touch [data-action="gearUp"]');
  await page.waitForFunction(() => {
    const r = window.__app.ride;
    return r.phys.gear === 2 && r.shiftLog.some((s) => s.from === 1 && s.gear === 2);
  }, WAIT);
  const rideState = await page.evaluate(() => {
    const r = window.__app.ride;
    return { bike: r.model.id, gear: r.phys.gear, lastShift: r.shiftLog.filter((s) => s.gear === 2 && s.from === 1).at(-1) };
  });
  assert.equal(rideState.gear, 2);
  await shot(page, 'ride-gear2');
  await tap(page, '.ride-touch [data-action="pause"]');
  await page.waitForFunction(() => {
    const r = window.__app.ride;
    return r.menu?.open && r.menu.kind === 'pause' && r.paused && document.querySelector('.thg-menu.on');
  }, WAIT);
  assert.match(await page.$eval('.thg-menu.on', (el) => el.innerText), /Garage/);
  await tap(page, '.thg-menu.on .row2 .mi:last-child');
  await page.waitForFunction((id) => {
    const a = window.__app;
    return document.querySelector('#app[data-mode="garage"]') && !a.ride && !a.rideActive &&
      a.model.id === id && a.model.root.parent === a.viewer.bikeHolder && a.viewer.garage.visible &&
      a.config.config.exhaust && a.config.config.intake;
  }, WAIT, bikeId);
  const returned = await page.evaluate(() => {
    const a = window.__app;
    return { bike: a.model.id, mode: a.state.mode, paint: a.config.config.paint, exhaust: a.config.config.exhaust, intake: a.config.config.intake };
  });
  assert.equal(returned.bike, bikeId);
  assert.equal(returned.paint, lastPaint);
  assert.equal(returned.exhaust, cfg.stockExhaust);
  assert.equal(returned.intake, cfg.stockIntake);
  log('PASS Ride touch gearUp 1->2, pause, Garage return', { ride: rideState, returned });
  await context.close();

  // ── Clean desktop: share URL reload, key 0 switch-away, picker return ──
  const clean = await browser.createBrowserContext();
  const pageB = await newPage(clean, 'desktop-share', { width: 1280, height: 800, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await pageB.goto(shareUrl, { waitUntil: 'load', timeout: 90000 });
  await waitBike(pageB, bikeId);
  const restored = await waitConfig(pageB, { ...baseGeom, stock: true, paint: lastPaint, exhaust: exhaust.id, intake: intake.id, timeout: 90000 });
  assert.equal(restored.code, shared.searchParams.get('cfg'));
  assert.equal(restored.url, shared.searchParams.get('cfg'));
  assert.ok(restored.notes.some((n) => (cfg.retainedNote ?? cfg.retained).test(n)));
  if (cfg.wheelNos?.[lastPaint]) assert.deepEqual(restored.rimNos.map(n => n.replaceAll(' ', '')),
    cfg.wheelNos[lastPaint].map(n => n.replaceAll(' ', '')));
  log('PASS clean desktop share-link reload restores paint/exhaust/intake with stock geometry', { code: restored.code, paint: restored.config.paint });

  await pageB.evaluate(() => document.activeElement?.blur?.());
  await pageB.keyboard.press('0');
  await waitBike(pageB, 'vit401g1');
  await pageB.waitForFunction(() => {
    const a = window.__app;
    return a.model.id === 'vit401g1' && a.config?.config?.bike === 'vit401g1' &&
      String(a.config.config.exhaust).startsWith('vit401') &&
      !document.querySelector('#loading')?.classList.contains('on');
  }, { timeout: 90000 });
  log('PASS key 0 selects Vitpilen 401, not bike #11/#12');

  await tap(pageB, '#bike-btn');
  await pageB.waitForFunction(() => document.querySelector('#picker')?.classList.contains('on'));
  const cardsB = await pageB.$$eval('#picker .bike-card', (els) => els.map((el, i) => ({ i, text: el.innerText })));
  const targetB = cardsB.find((c) => cfg.name.test(c.text));
  assert.ok(targetB, `${bikeId} card present on desktop picker`);
  await tap(pageB, `#picker .bike-card:nth-child(${targetB.i + 1})`);
  await waitBike(pageB, bikeId);
  const back = await waitConfig(pageB, { ...baseGeom, stock: true, paint: lastPaint, exhaust: exhaust.id, intake: intake.id, timeout: 90000 });
  assert.equal(back.code, shared.searchParams.get('cfg'));
  log('PASS picker switch back from key 0 restores the applied build');
  await clean.close();

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  results.ok = true;
  results.checks = logs;
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  fs.writeFileSync(path.join(OUT, 'test.log'), logs.join('\n') + '\n');
  console.log(`multi-browser-test ${bikeId}: PASS (artifacts in ${path.relative(root, OUT)})`);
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
      config: window.__app?.config?.config, gear: window.__app?.ride?.phys?.gear,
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
