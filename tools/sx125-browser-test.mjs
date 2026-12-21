// CHROME_SLOTS=1 node tools/sx125-browser-test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = root + 'build/iteration-03/sx/phone';
const e5 = 'sx125-stock-e5';
const e4 = 'sx125-stock';
const arrow = 'sx125-arrow-thunder';
const errors = [];
const log = [];
const wait = { timeout: 30000 };
mkdirSync(out, { recursive: true });

function record(message) {
  log.push(message);
  console.log(message);
}

async function newPage(context, label, width, height, touch) {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`${label} pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${label} console.error: ${message.text()}`);
  });
  await page.setViewport({ width, height, isMobile: touch, hasTouch: touch, isLandscape: width > height });
  return page;
}

async function tap(page, selector) {
  const button = await page.waitForSelector(selector, { visible: true, ...wait });
  await button.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  try {
    await page.waitForFunction(async el => {
      if (!el.isConnected || el.matches(':disabled')) return false;
      const before = el.getBoundingClientRect();
      await new Promise(resolve => requestAnimationFrame(resolve));
      const after = el.getBoundingClientRect();
      if (Math.abs(before.left - after.left) + Math.abs(before.top - after.top) > 0.1) return false;
      const hit = document.elementFromPoint(after.left + after.width / 2, after.top + after.height / 2);
      return hit && el.contains(hit);
    }, { timeout: 6000 }, button);
  } catch (error) {
    throw new Error(`Touch target is not reachable: ${selector}`, { cause: error });
  }
  await button.tap();
}

async function waitBike(page, bike) {
  await page.waitForFunction(id => window.__ready && window.__app?.model?.id === id &&
    window.__report?.bike === id && !document.querySelector('#loading.on'), { timeout: 90000 }, bike);
}

async function waitPaint(page, index) {
  await page.waitForFunction(i => {
    const { state, config, model } = window.__app;
    const tailPaint = model.partById.get('tailPanel_right')?.object.material?.color?.getHex();
    return state.colorIndex === i && config.config.paint === i &&
      tailPaint === (i === 0 ? 0x17191b : 0xf5f5f3) &&
      document.querySelector(`.cfg-card[data-set="paint"][data-v="${i}"].on`) &&
      !document.querySelector('#loading.on');
  }, wait, index);
}

async function waitSound(page, id, slot) {
  await page.waitForFunction((id, slot) => {
    const { engine, sound, soundUnlocked, config } = window.__app;
    const ab = sound?.abState();
    return engine.sim?.running && !engine.sim.starting && soundUnlocked &&
      sound.engine === 'physical' && sound.mode === 'worklet' && sound.ready &&
      sound.inner?.context.state === 'running' && sound.inner.engine.variant.startsWith('E5 ') &&
      sound.exhaustId === id && sound.inner.exhaustId === id &&
      sound.inner.cfg.exhaust.meta.optionId === id && config.config.exhaust === id &&
      ab.active === slot && ab[slot] === id;
  }, wait, id, slot);
}

async function shiftGarage(page, gear) {
  const selector = `.dyno .gear-seg[data-g="${gear}"]`;
  await tap(page, selector);
  await page.waitForFunction((selector, gear) => window.__app.engine.dyno.gear === gear &&
    document.querySelector(`${selector}.on`), wait, selector, gear);
}

async function shot(page, name) {
  await page.screenshot({ path: `${out}/${name}.png` });
}

const release = await acquireChromeSlot();
let server, browser, page;
try {
  server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const context = await browser.createBrowserContext();
  page = await newPage(context, 'phone', 320, 568, true);
  record(await assertGpu(page));
  await page.goto(base + '?bike=xr650r&preload=0');
  await waitBike(page, 'xr650r');

  await tap(page, '#bike-btn');
  await page.waitForSelector('#picker.on .bike-card', { visible: true });
  const sxIndex = await page.$$eval('#picker .bike-card', cards => cards.findIndex(
    card => /Aprilia/i.test(card.innerText) && /SX 125/.test(card.innerText)));
  assert.ok(sxIndex >= 0, 'Aprilia SX 125 appears in the phone picker');
  await tap(page, `#picker .bike-card:nth-child(${sxIndex + 1})`);
  await waitBike(page, 'sx125');
  assert.match(await page.$eval('#bike-btn', el => el.innerText), /SX 125/);
  record('320×568 picker selects the Aprilia SX 125');

  await tap(page, '#garage-touch.on .gt-start');
  await waitSound(page, e5, 'A');
  await tap(page, '#right-tab');
  assert.deepEqual(await page.$$eval('.dyno .gear-seg', nodes => nodes.map(el => el.textContent)),
    ['1', 'N', '2', '3', '4', '5', '6']);
  await shiftGarage(page, 2);
  await shot(page, 'portrait-gear-2');
  await shiftGarage(page, 0);
  const labLink = new URL(await page.$eval('.snd-foot a', el => el.href));
  assert.equal(labLink.pathname, '/tools/engine-lab.html');
  assert.equal(labLink.searchParams.get('bike'), 'sx125');
  assert.equal(labLink.searchParams.get('exhaust'), e5);
  assert.equal(labLink.searchParams.get('variant'), 'e5');
  await tap(page, '#right .collapse');
  record('320×568 touch starts the E5 physical worklet and selects second gear and neutral');

  await tap(page, '#modes .cfg-mode');
  await page.waitForSelector('.cfg.open .cfg-card[data-set="paint"]', { visible: true });
  assert.deepEqual(await page.$$eval('.cfg-card[data-set="paint"] .t', nodes => nodes.map(el => el.textContent.trim())),
    ['Red Raceway', 'Rally Tribute']);
  await waitPaint(page, 0);
  await shot(page, 'portrait-red-raceway');
  await tap(page, '.cfg-card[data-set="paint"][data-v="1"]');
  await waitPaint(page, 1);
  await shot(page, 'portrait-rally-tribute');
  await tap(page, '.cfg-tab[data-tab="exhaust"]');
  await tap(page, `.cfg-card [data-setb="${arrow}"]`);
  await page.waitForFunction(id => window.__app.sound.abState().B === id, wait, arrow);
  // Paint changes rebuild the garage bike. Start the engine again if that rebuild stopped it.
  if (!await page.evaluate(() => window.__app.engine.sim.running)) {
    await tap(page, '.cfg-eng [data-act="eng-toggle"]');
    await waitSound(page, e5, 'A');
  }
  await tap(page, '.cfg-ab [data-act="ab"]');
  await waitSound(page, arrow, 'B');
  await tap(page, '.cfg-ab [data-act="ab"]');
  await waitSound(page, e5, 'A');
  await tap(page, '.cfg-ab [data-act="ab"]');
  await waitSound(page, arrow, 'B');
  assert.match(await page.$eval(`.cfg-card[data-v="${arrow}"].on`, el => el.innerText), /stock E5 3D exhaust retained/);
  assert.ok(await page.evaluate(() => ['header', 'muffler'].every(id => {
    const part = window.__app.model.partById.get(id);
    return part && !part.configHidden && !part.runtime;
  })));
  await tap(page, '.cfg-eng [data-act="eng-toggle"]');
  await page.waitForFunction(() => !window.__app.engine.sim.running, wait);
  await tap(page, '.cfg-tab[data-tab="wheels"]');
  await tap(page, '.cfg-chip[data-set="rims"][data-v="silver"]');
  await page.waitForFunction(() => window.__app.config.config.rims === 'silver' &&
    document.querySelector('.cfg-chip[data-set="rims"][data-v="silver"].on'), wait);
  await tap(page, '.cfg-foot [data-act="share"]');
  const shared = new URL(await page.$eval('.cfg-share.on input', el => el.value));
  assert.equal(shared.searchParams.get('bike'), 'sx125');
  assert.ok(shared.searchParams.get('cfg'));
  record('Both factory paints apply and running A/B changes the physical exhaust while retaining the E5 geometry');

  await tap(page, '.cfg-foot [data-act="reset"]');
  await page.waitForFunction(id => {
    const { config, sound } = window.__app;
    return config.config.exhaust === id && sound.exhaustId === id && sound.inner.exhaustId === id &&
      config.config.rims === 'oem' && config.config.tyres === 'oem';
  }, wait, e5);
  await tap(page, '.cfg-tab[data-tab="paint"]');
  await waitPaint(page, 1);
  await tap(page, '.cfg-x');

  await page.setViewport({ width: 568, height: 320, isMobile: true, hasTouch: true, isLandscape: true });
  await page.waitForFunction(() => matchMedia('(orientation: landscape)').matches, wait);
  await tap(page, '#right-tab');
  await shiftGarage(page, 6);
  await shot(page, 'landscape-gear-6');
  await shiftGarage(page, 0);
  await tap(page, '#right .collapse');
  await tap(page, '#modes [data-mode="ride"]');
  await page.waitForFunction(() => window.__app.rideActive && window.__app.ride.menu?.open,
    { timeout: 90000 });
  const freeRide = '.thg-menu.entry .list .mi:first-child';
  assert.equal(await page.$eval(freeRide + ' .nm', el => el.textContent), 'Free Ride');
  await tap(page, freeRide);
  await page.waitForFunction(() => {
    const { ride, rideActive } = window.__app;
    return rideActive && ride?.model.id === 'sx125' && ride.game.mode === 'free' && !ride.menu?.open;
  }, { timeout: 90000 });
  await tap(page, '.ride-touch [data-action="gearUp"]');
  await page.waitForFunction(() => window.__app.ride.phys.gear === 1, wait);
  await tap(page, '.ride-touch [data-action="gearUp"]');
  await page.waitForFunction(() => window.__app.ride.phys.gear === 2, wait);
  await tap(page, '.ride-touch [data-action="gearDown"]');
  await page.waitForFunction(() => window.__app.ride.phys.gear === 1, wait);
  await shot(page, 'landscape-ride');
  await tap(page, '.ride-touch [data-action="pause"]');
  const garage = '.thg-menu.on .row2 .mi:last-child';
  await page.waitForSelector(garage, { visible: true });
  assert.equal(await page.$eval(garage + ' .nm', el => el.textContent), 'Garage');
  await tap(page, garage);
  await page.waitForFunction(() => {
    const app = window.__app;
    return document.querySelector('#app[data-mode="garage"]') && !app.ride && !app.rideActive &&
      app.model.root.parent === app.viewer.bikeHolder && app.viewer.garage.visible;
  }, wait);
  record('568×320 garage selector reaches sixth, and touch shifts work through garage → ride → garage');
  await context.close();

  const clean = await browser.createBrowserContext();
  page = await newPage(clean, 'clean share', 320, 568, true);
  await page.goto(shared.href);
  await waitBike(page, 'sx125');
  await page.waitForSelector('.cfg.open', { visible: true });
  await tap(page, '.cfg-tab[data-tab="paint"]');
  await waitPaint(page, 1);
  await tap(page, '.cfg-tab[data-tab="wheels"]');
  await page.waitForSelector('.cfg-chip[data-set="rims"][data-v="silver"].on', { visible: true });
  await tap(page, '.cfg-tab[data-tab="exhaust"]');
  await page.waitForSelector(`.cfg-card[data-v="${arrow}"].on`, { visible: true });
  assert.equal(await page.evaluate(() => window.__app.sound.exhaustId), arrow);
  record('Share restores Rally Tribute, silver rims and Arrow on a clean phone. Reset restores stock finish and E5 sound while keeping paint');
  await clean.close();

  page = await newPage(browser.defaultBrowserContext(), 'desktop', 1440, 900, false);
  await page.goto(base + '?bike=xr650r&preload=0');
  await waitBike(page, 'xr650r');
  await page.keyboard.press('9');
  await waitBike(page, 'sx125');
  record('Desktop key 9 selects the Aprilia SX 125');
  for (const [url, variant, exhaust] of [
    [labLink.href, 'E5', e5],
    [base + 'tools/engine-lab.html?bike=sx125', 'E4', e4],
  ]) {
    await page.goto(url);
    await page.waitForFunction(() => window.__ready && window.__lab?.snd?.cfg, wait);
    const lab = await page.evaluate(() => ({
      bike: document.querySelector('#bike').value,
      label: document.querySelector('#bike').selectedOptions[0].textContent,
      selected: document.querySelector('#exA').value,
      engineVariant: window.__lab.snd.engine.variant,
      exhaust: window.__lab.snd.cfg.exhaust.meta.optionId,
    }));
    assert.equal(lab.bike, 'sx125');
    assert.match(lab.label, new RegExp(`\\b${variant}\\b`));
    assert.ok(lab.engineVariant.startsWith(variant + ' '));
    assert.equal(lab.selected, exhaust);
    assert.equal(lab.exhaust, exhaust);
    record(`Engine Lab loads ${variant} powertrain and ${exhaust}`);
  }
  assert.deepEqual(errors, [], 'Browser pages have no console errors');
  record('No page or console errors');
} catch (error) {
  record(error.stack);
  if (page && !page.isClosed()) await shot(page, 'failure').catch(() => {});
  throw error;
} finally {
  writeFileSync(`${out}/browser.log`, [...log, ...errors].join('\n') + '\n');
  await browser?.close();
  await server?.close();
  release();
}
