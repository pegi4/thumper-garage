// Ride messages never cover each other, the timer, the checkpoint / back-to-trail label or a touch control, and the
// countdown stays clear of the bike and rider. Reads the real element rectangles on every frame of a real countdown and
// of a pile-up of goals, tricks, splits and notes, on three phone sizes and a desktop window.
//   node tools/ride-messages-test.mjs [--bike dr650se] [--lang en,sl] [--out build/ride-messages] [--root dir] [--sizes 390x844,…]
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const opt = { bike: 'dr650se', lang: 'en,sl', out: 'build/ride-messages', root: process.cwd(), sizes: '390x844,360x640,844x390,1280x720' };
for (let i = 2; i < process.argv.length; i += 2) opt[process.argv[i].slice(2)] = process.argv[i + 1];
fs.mkdirSync(opt.out, { recursive: true });
let fail = 0;
const check = (name, ok, detail = '') => { if (!ok) fail++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`); };

/** In the page: watch every frame, note what was seen, which pairs overlapped and what lay over the bike. */
function install() {
  const names = { count: '.thg-hud .count', popup: '.thg-hud .pop', note: '.thg-hud .htoast.on', centre: '.thg-hud .center', wrong: '.thg-hud .wrong.on', timer: '.thg-hud .gbar', label: '.thg-hud .cp', gauge: '.thg-hud .gcl canvas', hint: '.thg-hud .khint.on', button: '.ride-touch button' };
  const shown = (e) => { if (!e.textContent && e.tagName !== 'CANVAS') return false; for (let n = e; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false; } return true; };
  const boxes = () => { const out = []; for (const [k, q] of Object.entries(names)) for (const e of document.querySelectorAll(q)) if (shown(e)) { const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1) out.push([k === 'button' ? `button ${e.dataset.action}` : k, r.left, r.top, r.right, r.bottom]); } return out; };
  // screen box of the bike's meshes and the rider's bones (12 cm of flesh, 20 cm of helmet around them)
  const bike = (head = true) => {
    const r = window.__ride, cam = r.viewer.camera, V = r.phys.pos.constructor, v = new V(), b = [1e9, 1e9, -1e9, -1e9];
    cam.updateMatrixWorld(); r.model.root.updateMatrixWorld(true);
    const add = (x, y, z) => { v.set(x, y, z).project(cam); const X = (v.x + 1) / 2 * innerWidth, Y = (1 - v.y) / 2 * innerHeight; b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Y); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Y); };
    for (const [n, o] of Object.entries(r.rider.bones)) { if (!head && /head/i.test(n)) continue; const m = o.matrixWorld.elements, p = /head/i.test(n) ? 0.2 : 0.12; for (const s of [-p, p]) { add(m[12] + s, m[13], m[14]); add(m[12], m[13] + s, m[14]); add(m[12], m[13], m[14] + s); } }
    r.model.root.traverseVisible((o) => { if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes.position) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const { min, max } = g.boundingBox; if (max.x - min.x > 5) return; for (let i = 0; i < 8; i++) { v.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld); add(v.x, v.y, v.z); } });
    return b;
  };
  const hit = (a, b, o = 0) => Math.min(a[o + 2], b[o + 2]) - Math.max(a[o], b[o]) > 0.5 && Math.min(a[o + 3], b[o + 3]) - Math.max(a[o + 1], b[o + 1]) > 0.5;
  window.__watch = { on: true, frames: 0, seen: {}, pairs: {}, body: {}, gap: 1e9, out: {} };
  const tick = () => {
    const w = window.__watch; if (!w.on) return;
    requestAnimationFrame(tick);
    if (!window.__ride?.active) return;
    const B = boxes(); w.frames++;
    for (const [i, a] of B.entries()) {
      w.seen[a[0]] = (w.seen[a[0]] || 0) + 1;
      if (a[1] < -0.5 || a[2] < -0.5 || a[3] > innerWidth + 0.5 || a[4] > innerHeight + 0.5) w.out[a[0]] = a.slice(1).map(Math.round).join();
      for (const b of B.slice(i + 1)) if (hit(a, b, 1)) w.pairs[`${a[0]} + ${b[0]}`] = (w.pairs[`${a[0]} + ${b[0]}`] || 0) + 1;
    }
    // a phone held upright: the note about shifting must not lie on the rider's back
    const note = innerHeight > innerWidth && document.querySelector('.thg-hud .msgs .pk-toast'), n = note && B.find((x) => x[0] === 'popup');
    if (n) { const b = bike(false); w.notes = (w.notes || 0) + 1; w.noteGap = Math.min(w.noteGap ?? 1e9, Math.round(b[1] - n[4])); }
    const c = B.filter((x) => x[0] === 'count' || (x[0] === 'centre' && window.__ride.game.phase === 'countdown'));
    if (c.length) { const b = bike(); for (const x of c) { if (hit([0, ...b], x, 1)) w.body[x[0]] = (w.body[x[0]] || 0) + 1; w.gap = Math.min(w.gap, Math.round(b[1] - x[4])); } }
  };
  requestAnimationFrame(tick);
}

const release = await acquireChromeSlot();
const server = await createServer({ root: opt.root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  for (const touch of [true, false]) {
    const sizes = opt.sizes.split(',').map((s) => s.split('x').map(Number)).filter(([w]) => (w < 1000) === touch);
    for (const lang of sizes.length ? opt.lang.split(',') : []) {
      const page = await browser.newPage(), errors = [];
      await assertGpu(page);
      page.on('pageerror', (e) => errors.push(e.message));
      const size = (w, h) => page.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
      await size(...sizes[0]);
      await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${opt.bike}&quality=low&game=mx&lang=${lang}`);
      await page.waitForFunction('window.__ready', { timeout: 90000 });
      await page.evaluate(() => window.__app.setMode('ride'));
      await page.waitForFunction('window.__app.rideActive && window.__ride', { timeout: 90000 });
      for (const [w, h] of sizes) {
        const id = `${opt.bike}-${lang}-${w}x${h}`, shot = (n) => page.screenshot({ path: `${opt.out}/${id}-${n}.png` });
        console.log(id);
        await size(w, h); await sleep(300);
        await page.evaluate(() => { window.__ride.startMode('mx'); });
        await page.evaluate(install);
        await sleep(1300); await shot('count');
        await page.waitForFunction("window.__ride.game.phase === 'running'", { timeout: 20000 }); await sleep(150); await shot('go');
        // the shift advice (ride.js sends it through the same hud.toast)
        await page.evaluate(() => { const r = window.__ride; if (r.input.device === 'touch') r.hud.toast(document.documentElement.lang === 'sl' ? 'Prestavi gor s +' : 'Shift up with +', 1.2); });
        if (h > w) await page.waitForSelector('.thg-hud .msgs .pk-toast', { timeout: 5000 }); await sleep(250); await shot('shift');
        // everything at once
        await page.evaluate(() => { const u = window.__ride.ui; u.onGameEvent({ type: 'goal', id: 'medals', count: 3, total: 11, name: 'All-rounder' }); u.onGameEvent({ type: 'trick', text: 'BIG AIR 1.4 s · 22 m · NOSE HIGH · WHIP 34°', sub: '+410' }); u.onGameEvent({ type: 'popup', text: 'x3 COMBO', kind: 'combo' }); u.onGameEvent({ type: 'checkpoint', index: 1, total: 8, split: 12.3 }); u.toast('Exhaust B: Akrapovic Slip-On Line (Titanium) without the baffle', 2.2); });
        await sleep(1000); await shot('note'); await sleep(1300); await shot('goal');
        // off the trail: the label turns into the way back, with a goal on top
        await page.evaluate(() => { const r = window.__ride; r._wayBack = () => ({ x: r.phys.pos.x + 9, z: r.phys.pos.z + 9, dist: 13 }); r.ui.onGameEvent({ type: 'goal', id: 'lap', count: 4, total: 11, name: 'Round the valley' }); r.ui.onGameEvent({ type: 'goal', id: 'x', count: 5, total: 11, name: 'Rubber side down' }); });
        await sleep(3200); await shot('back');
        await page.evaluate(() => { const r = window.__ride; r.engine.stop(); r.ui.onGameEvent({ type: 'popup', text: 'COMBO LOST', kind: 'bad' }); });
        await sleep(900); await shot('stopped');
        await page.evaluate(() => { const r = window.__ride; r.phys._crash('Over the bars'); r.ui.onGameEvent({ type: 'trick', text: 'WHEELIE 24 m', sub: '+190' }); });
        await sleep(2600);
        const r = await page.evaluate(() => { window.__watch.on = false; delete window.__ride._wayBack; return window.__watch; });
        const list = (o) => Object.entries(o).map(([k, n]) => `${k}: ${n}`).join(', ');
        check('every kind of message was on screen', ['count', 'popup', 'timer', 'label', 'centre'].every((k) => r.seen[k] > 0) && (!touch || r.seen['button throttle'] > 0), `${r.frames} frames; ${['count', 'popup', 'centre', 'label'].map((k) => `${k} ${r.seen[k] || 0}`).join(', ')}`);
        check('nothing overlaps', !Object.keys(r.pairs).length, list(r.pairs));
        check('nothing runs off the screen', !Object.keys(r.out).length, list(r.out));
        if (h > w) check('the shift note is clear of the rider\'s back', r.notes > 0 && r.noteGap > 0, `${r.notes || 0} frames, smallest gap ${r.noteGap} px`);
        check('the countdown is clear of bike and rider', !Object.keys(r.body).length, `${list(r.body)}${list(r.body) ? '; ' : ''}smallest gap ${r.gap} px`);
      }
      check('no page errors', !errors.length, errors.slice(0, 2).join(' · '));
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
  release();
}
console.log(fail ? `\n${fail} failed` : '\nride messages: all clear');
process.exit(fail ? 1 : 0);
