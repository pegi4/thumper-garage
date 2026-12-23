// Render the 1200x630 picture that X, LinkedIn and chat apps show for a link (public/og.jpg).
// It is our own garage: the red Tomos APN 6 with its engine pulled apart. Look at the result, then put the
// printed hash into tools/publish-snapshot.mjs, which only lets reviewed images out.
//   node tools/og-image.mjs [out.jpg]
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = process.argv[2] || 'public/og.jpg';
const release = await acquireChromeSlot();
let server, browser;
try {
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await assertGpu(page);
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?shot=1&ui=0&preload=0&bike=tomos_apn6&exposure=1.35`);
  await page.waitForFunction(() => window.__ready, { timeout: 60000 });
  await page.evaluate(() => {
    const { viewer: v, explode, model } = window.__app;
    explode.mix = (p) => (['engine', 'drivetrain', 'cooling'].includes(p.group) || /carb/.test(p.id) ? 1 : 0);
    explode.set(0.62, { instant: true }); explode.refresh();
    model.root.updateMatrixWorld(true);
    v.setSafeInsets({ left: 440, right: 0, top: 0, bottom: 0 });
    const dir = v.camera.position.clone().set(0.42, 0.2, 1).normalize();
    v.fitPoints(v.bikePoints(null, model.root), { dir, fill: 0.93, fov: 26, instant: true });
    v.rimLights[0].intensity *= 1.5;
    v.requestShadowUpdate(); v.frame(0); v.frame(0);
    const text = document.createElement('div');
    text.innerHTML = '<b>Thumper Garage</b><span>Start it.<br>Take it apart.<br>Ride it.</span>';
    text.style.cssText = 'position:fixed;left:56px;top:52px;bottom:48px;z-index:99;display:flex;flex-direction:column;justify-content:space-between;color:#fff;font-family:var(--font)';
    text.firstChild.style.cssText = 'font-size:30px;font-weight:700;color:#ffb12b';
    text.lastChild.style.cssText = 'font-size:62px;line-height:1.1;font-weight:800;letter-spacing:-.02em';
    document.body.append(text);
    const hide = document.createElement('style'); hide.textContent = '#app>*:not(#stage){display:none!important}';
    document.head.append(hide);
  });
  const bytes = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 84 }));
  writeFileSync(out, bytes);
  console.log(out, bytes.length, createHash('sha256').update(bytes).digest('hex'));
} finally {
  await browser?.close();
  await server?.close();
  release();
}
