// Screens of the garage UI at the four review sizes, for looking at (before/after sheets).
//   node tools/ui-shots.mjs OUT [--sizes 390x844,...] [--states garage,...] [--bike tomos_apn6] [--lang sl] [--root DIR]
// One page per size; states are reached through the same DOM a visitor uses where possible.
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { sizes: '390x844,844x390,768x1024,1600x1000', states: 'garage,running,picker,explode,part,sound,specs', bike: 'tomos_apn6', lang: '', root: '.' };
let out = 'build/ui/shots';
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i]; else out = args[i];
out = path.resolve(out);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const release = await acquireChromeSlot();
const server = await createServer({ root: path.resolve(opt.root), logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser, failed = false;
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'] });
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  for (const size of opt.sizes.split(',')) {
    const [width, height] = size.split('x').map(Number);
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    const phone = width < 1000;
    await page.setViewport({ width, height, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
    await assertGpu(page);
    const go = async (q) => {
      await page.goto(`${base}?bike=${opt.bike}&preload=0${opt.lang ? `&lang=${opt.lang}` : ''}${q}`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
      await sleep(1100);
    };
    for (const state of opt.states.split(',')) {
      await go(state === 'explode' ? '&mode=explode&explode=0.75' : state === 'part' ? '&part=' + (opt.part || 'cylinder') : state === 'specs' ? '&tab=specs' : '');
      if (state === 'running') { await page.keyboard.press('s'); await page.waitForFunction(() => window.__app.engine.sim.running, { timeout: 15000 }).catch(() => {}); await sleep(900); await page.keyboard.down(' '); await sleep(500); }
      if (state === 'picker') { await page.click('#bike-btn'); await page.waitForSelector('#picker.on'); await sleep(700); }
      if (state === 'part') { await page.evaluate(() => { const a = window.__app; const m = a.model; const p = m.partById.get('cylinder') || m.parts.find((q) => /cylinder/i.test(q.name)) || m.parts.find((q) => q.group === 'engine'); a.select(p.id); a.flyToPart(p.id); }); await sleep(1200); }
      if (state === 'specs' && phone) { await sleep(300); }
      if (state === 'sound') {
        const b = await page.evaluate(() => { const x = document.querySelector('[data-open="sound"]') || (document.querySelector('#app').classList.contains('right-collapsed') ? document.querySelector('#right-tab') : null); x?.click(); return !!x; });
        await sleep(600);
        await page.evaluate(() => document.querySelector('.snd')?.scrollIntoView({ block: 'nearest' }));
        await sleep(300);
        void b;
      }
      // extra states, each reached with the control a visitor would use
      const layer = /^layer(\d)$/.exec(state);
      if (layer) { await page.evaluate(() => window.__app.setMode('explode')); await sleep(900); await page.click(`#layer-stops button:nth-child(${+layer[1] + 1})`); await sleep(2200); }
      if (state === 'views') await page.click('#btn-view');
      if (state === 'menu') await page.click('#btn-more');
      if (state === 'config') { await page.click('#modes .cfg-mode'); await sleep(900); }
      if (state === 'engine') { await page.click('#right-tab'); await sleep(900); }
      if (state === 'tree') { await page.evaluate(() => window.__app.setMode('explode')); await sleep(500); await page.click('#btn-parts'); await sleep(600); await page.keyboard.type(opt.find || 'pis'); await sleep(700); }
      if (state === 'help') await page.keyboard.press('?');
      if (state === 'ride') { await page.click('#modes [data-mode=ride]'); await page.waitForFunction(() => window.__app.rideActive, { timeout: 60000 }); await sleep(1500); }
      if (state === 'loading') { await page.evaluate(() => { window.__app.switchBike('fz6'); }); await sleep(30); }
      if (['views', 'menu', 'help'].includes(state)) await sleep(400);
      await page.screenshot({ path: path.join(out, `${state}-${size}.png`) });
      if (state === 'running') await page.keyboard.up(' ');
    }
    if (errs.length) { failed = true; console.log(size, 'errors:', [...new Set(errs)].slice(0, 6)); }
    console.log(size, 'done');
    await ctx.close();
  }
} finally {
  await browser?.close();
  await server.close();
  release();
}
process.exit(failed ? 1 : 0);
