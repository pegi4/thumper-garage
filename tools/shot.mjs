// Headless screenshot + console-error harness.
// Usage:
//   node tools/shot.mjs [--out DIR] [--w 1400] [--h 900] [--wait 1500] [--page tools/gallery.html] "<query>" ["<query>" ...]
// Each <query> is the app URL query string, e.g. "bike=xr650r&view=side" or
// "bike=xr650r&mode=explode&explode=1&view=iso". Writes DIR/<sanitized-query>.png and
// prints console errors/warnings + window.__report (if the app sets it).
// The app must set window.__ready = true once the frame is rendered.
// Consecutive queries that differ only in `view` share one page load: the camera moves through the
// app's own setView, so list the views of one bike together. --reload 1 loads the page every time.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { out: 'shots', w: 1400, h: 900, wait: 1200, page: '', reload: '' };
const queries = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
  else queries.push(args[i]);
}
if (!queries.length) queries.push('');
fs.mkdirSync(opt.out, { recursive: true });

const releaseSlot = await acquireChromeSlot();
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const addr = server.httpServer.address();
const base = `http://127.0.0.1:${addr.port}/`;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'],
});
let failed = false;
try {
  {
    const probe = await browser.newPage();
    console.log('[gpu]', await assertGpu(probe));
    await probe.close();
  }
  // everything except the view decides whether the loaded page can be reused
  const split = (q) => { const u = new URLSearchParams(q); const view = u.get('view'); u.delete('view'); u.sort(); return { view, rest: u.toString() }; };
  let page = null, logs = [], loaded = null;
  for (const q of queries) {
    const { view, rest } = split(q);
    const t0 = Date.now();
    const reuse = page && !opt.page && !opt.reload && view && loaded === rest && !/(^|&)(mode=(ride|explode)|explode=|part=|groups=|t=)/.test(rest) && await page.evaluate(() => typeof window.__app?.setView === 'function').catch(() => false);
    if (reuse) {
      logs.length = 0;
      // a shot page has stopped its loop, so draw the new view here
      await page.evaluate((v) => { const a = window.__app; a.setView(v, { instant: true }); a.viewer.frame(0); a.viewer.frame(0); }, view);
    } else {
      await page?.close();
      page = await browser.newPage();
      await page.setViewport({ width: +opt.w, height: +opt.h });
      logs = []; loaded = rest;
      page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
      page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack || ''}`));
      page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
      const url = base + opt.page + (q ? `?${q}&shot=1` : '?shot=1');
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      try {
        await page.waitForFunction('window.__ready === true', { timeout: 45000 });
      } catch { logs.push('[timeout] window.__ready never became true'); failed = true; }
    }
    await new Promise((r) => setTimeout(r, reuse ? 60 : +opt.wait));
    const report = await page.evaluate(() => window.__report ?? null).catch(() => null);
    const name = (q || 'default').replace(/[^a-z0-9=_.-]+/gi, '_').slice(0, 120);
    const file = path.join(opt.out, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(`\n=== ${q || '(default)'} → ${file} (${Date.now() - t0} ms${reuse ? ', same page' : ''})`);
    if (report) console.log('report:', JSON.stringify(report).slice(0, 4000));
    for (const l of logs) console.log(l.slice(0, 2000));
    if (logs.some((l) => l.startsWith('[pageerror]') || l.startsWith('[error]'))) failed = true;
  }
} finally {
  await browser.close();
  await server.close();
  releaseSlot();
}
process.exit(failed ? 1 : 0);
