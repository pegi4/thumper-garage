// One Chrome on the forest ride, through the shared Chrome queue. open(query) -> page; always call done().
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';
export async function browser() {
  const free = await acquireChromeSlot(), { server, url } = await serve(0), b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS, '--window-size=1920,1080'], protocolTimeout: 180000 });
  return {
    async open(query, w = 1920, h = 1080) {
      const p = await b.newPage(); await p.setViewport({ width: w, height: h }); p.on('console', m => { const t = m.text(); if (['error', 'warn'].includes(m.type()) && !/404/.test(t)) console.log('[page]', (t.match(/ERROR: .*/g) || [t.slice(0, 400)]).join(' | ')); }); p.on('pageerror', e => console.log('[error]', String(e.stack || e).slice(0, 800)));
      await assertGpu(p); await p.goto(`${url}?still&${query}`); await p.waitForFunction('window.__ready', { timeout: 90000 }); await p.evaluate(() => { const t = document.querySelector('p'); if (t) t.style.display = 'none'; const c = document.querySelector('canvas'); c.style.transition = 'none'; c.style.opacity = 1; }); return p;
    },
    async done() { await b.close().catch(() => {}); await server.close(); free(); },
  };
}
/** Put the rider at s, optionally at a fixed speed (km/h), and draw. */
export const go = (p, s, kmh) => p.evaluate(async (s, v) => {
  const f = window.__fa; f.jump(v ? s - v / 3.6 * 2 : s); if (v) { const r = f.ride; const t = r._target.bind(r); r._target = x => Math.min(t(x), v / 3.6) / Math.max(.2, r.pace); r.out.speed = v / 3.6; for (let i = 0; i < 119; i++) f.step(1 / 60); r._target = t; }
  f.draw(); await new Promise(r => requestAnimationFrame(r)); f.step(1 / 60); f.draw(); return [f.ride.out.s, f.ride.out.kmh].map(Math.round);
}, s, kmh);
