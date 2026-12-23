// The custom shop on a phone, with real touches: type a race number, then tap something else once. Both must count.
//   node tools/shop-touch-test.mjs [bike]
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const bike = process.argv[2] || 'sx125', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const release = await acquireChromeSlot();
let server, browser;
try {
  server = await createServer({ root: path.resolve(import.meta.dirname, '..'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } }); await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: GPU_ARGS });
  const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); await assertGpu(page);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${bike}&config=1&quality=low&lang=en`, { timeout: 120000 });
  await page.waitForFunction('window.__ready === true && !!document.querySelector(\'[data-text="n"]\')', { timeout: 120000 }); await sleep(1500);
  const custom = () => page.evaluate(() => structuredClone(window.__app.config.config.custom) || null);
  const tap = async (sel) => {
    await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await sleep(150);
    const at = await page.evaluate((q) => { const b = document.querySelector(q), r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, hit: b.contains(document.elementFromPoint(x, y)) }; }, sel);
    assert.ok(at.hit, `${sel} can be reached`); await page.touchscreen.tap(at.x, at.y);
  };
  const type = async (sel, text, pause) => { await tap(sel); await sleep(200); await page.evaluate((q) => document.querySelector(q).select(), sel); await page.keyboard.type(text); await sleep(pause); };
  for (const pause of [900, 20]) { // after a rest, and at once
    await type('[data-text="n"]', '46', pause); await tap('[data-gfx="retro"]'); await sleep(900);
    let c = await custom(); assert.ok(c?.n === '46' && c.g?.id === 'retro', `number, then a graphic (${pause} ms): ${JSON.stringify(c)}`);
    assert.ok(await page.evaluate(() => document.querySelector('[data-gfx="retro"]').matches('.on, [aria-pressed="true"]') && document.querySelector('[data-text="n"]').value === '46'), 'the panel shows both');
    await type('[data-text="n"]', '7', pause); await tap('[data-act="paint-stock"]'); await sleep(900);
    c = await custom(); assert.equal(c, null, `number, then factory paint (${pause} ms): ${JSON.stringify(c)}`);
    if (await page.$('[data-text="r"]')) { await type('[data-text="r"]', 'LJ 50', pause); await tap('[data-gfx="blocks"]'); await sleep(900); c = await custom(); assert.ok(c?.r === 'LJ 50' && c.g?.id === 'blocks', `plate, then a graphic (${pause} ms): ${JSON.stringify(c)}`); await tap('[data-act="paint-stock"]'); await sleep(600); }
  }
  assert.deepEqual(errors, []);
  console.log(`${bike}: every first tap counts after typing`);
} finally { await browser?.close(); await server?.close(); release(); }
