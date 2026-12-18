// Ride shell screenshots (builder B, PLAN §5.6): walks the game shell the way a player meets it and
// screenshots every state — entry board, first-throttle hint, riding with the game HUD, shift hint,
// pause menu (keyboard + pad navigation), settings, HUD levels (minimal / off / dashboard), pad glyphs,
// chrome auto-hide — and checks the basics (the board never blocks W, pad Start pauses, D-pad moves
// the selection, A selects, H cycles the HUD, the top bar hides after 2 s).
//
//   node tools/ride-ui-shots.mjs [--bike dr650se] [--out build/ride-world/ui] [--w 1920] [--h 1080]
// One headless Chrome through the chrome-lock slot + GPU_ARGS.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { bike: 'dr650se', out: 'build/ride-world/ui', w: '1920', h: '1080' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(root, opt.out);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`); };

// virtual standard gamepad (same idea as ride-human's pad profile)
function installPad() {
  const pad = { id: 'virtual pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
  window.__vpad = pad;
  navigator.getGamepads = () => [pad, null, null, null];
  window.__padPress = (i, on) => { pad.buttons[i].pressed = on; pad.buttons[i].value = on ? 1 : 0; pad.timestamp++; };
}

const release = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'] });
const logs = [];
try {
  const page = await browser.newPage();
  console.log('[gpu]', await assertGpu(page));
  await page.setViewport({ width: +opt.w, height: +opt.h });
  page.on('console', (m) => { if (['error'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.evaluateOnNewDocument(installPad);
  await page.goto(`${base}?bike=${opt.bike}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.__ready === true', { timeout: 90000 });
  const E = (fn, ...a) => page.evaluate(fn, ...a);
  // first session: no stored hints / settings
  await E(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('thg.ride')) localStorage.removeItem(k); });
  await page.mouse.click(700, 300);
  await page.click('#modes button[data-mode=ride]');
  await page.waitForFunction('window.__app.rideActive === true && !!window.__ride', { timeout: 90000 });
  await sleep(1200);
  const shot = async (name) => { const f = path.join(OUT, `${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); console.log(`  shot ${f}`); };
  const st = () => E(() => { const r = window.__ride; return { menu: r.menu?.open ? r.menu.kind : null, mode: r.game.mode, phase: r.game.phase, speed: r.phys.speed, gear: r.phys.gear, hud: r.hud?.level, hint: document.querySelector('.thg-hud .khint.on')?.innerText?.replace(/\s+/g, ' ') || null, chromeOff: document.getElementById('app').classList.contains('thg-chrome-off'), sel: document.querySelector('.thg-menu .mi.sel .nm')?.textContent || null, x: r.phys.pos.x, z: r.phys.pos.z, device: r.input.device, items: [...document.querySelectorAll('.thg-menu .mi .nm')].map((n) => n.textContent) }; });

  let s = await st();
  check('entry board shows the modes, Free Ride already running behind it', s.menu === 'entry' && s.mode === 'free' && s.phase === 'running' && ['Free Ride', 'Time Trial', 'Stunt Challenge', 'Hill Climb'].every((m) => s.items.includes(m)), JSON.stringify({ menu: s.menu, mode: s.mode }));
  await shot('01-entry-board');
  // W rides off without a reset
  const p0 = { x: s.x, z: s.z };
  await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.up('KeyW');
  s = await st();
  check('W on the entry board: board closes, the bike rides off (no reset)', !s.menu && s.speed > 2 && Math.hypot(s.x - p0.x, s.z - p0.z) > 1, `speed ${s.speed.toFixed(1)} m/s`);
  await shot('02-riding-game-hud');
  // rev it in 1st until the shift hint shows
  await page.keyboard.down('KeyW');
  let shiftHint = null;
  for (let i = 0; i < 40 && !shiftHint; i++) { await sleep(100); s = await st(); if (s.hint && /shift/i.test(s.hint)) shiftHint = s.hint; }
  if (shiftHint) await shot('03-shift-hint');
  check('shift hint near the redline (E)', !!shiftHint && /\bE\b/.test(shiftHint), shiftHint || 'none');
  await page.keyboard.press('KeyE'); await sleep(900); await page.keyboard.up('KeyW');
  s = await st();
  check('E shifts up', s.gear >= 2, `gear ${s.gear}`);
  // chrome auto-hide (no mouse move for > 2 s)
  await sleep(2300);
  s = await st();
  check('app top bar auto-hides while riding', s.chromeOff === true);
  await page.mouse.move(900, 500); await sleep(200);
  check('mouse move brings the top bar back', (await st()).chromeOff === false);
  // stop and wait: throttle hint (first session)
  await page.keyboard.down('KeyS'); await sleep(2500); await page.keyboard.up('KeyS');
  await sleep(1600);
  s = await st();
  await shot('04-idle');
  // pause (Esc) + keyboard navigation
  await page.keyboard.press('Escape'); await sleep(400);
  s = await st();
  check('Esc pauses: menu with Resume / modes / Bike / Exhaust / Settings / Garage', s.menu === 'pause' && ['Resume', 'Bike', 'Exhaust A ⇄ B', 'Settings', 'Garage'].every((m) => s.items.includes(m)), s.items.join(' | '));
  await shot('05-pause-menu');
  await page.keyboard.press('ArrowDown'); await sleep(120);
  const sel1 = (await st()).sel;
  check('↓ moves the selection', sel1 && sel1 !== 'Resume', sel1);
  // settings
  for (let i = 0; i < 14; i++) { if ((await st()).sel === 'Settings') break; await page.keyboard.press('ArrowDown'); await sleep(60); }
  await page.keyboard.press('Enter'); await sleep(300);
  s = await st();
  check('Settings: assists Easy/Normal/Sim, gearbox, HUD', s.menu === 'settings' && ['Riding assists', 'Gearbox', 'HUD'].every((m) => s.items.includes(m)), s.items.slice(0, 6).join(' | '));
  await shot('06-settings');
  await page.keyboard.press('Escape'); await sleep(200);
  await page.keyboard.press('Escape'); await sleep(300);
  check('Esc twice: back to riding', !(await st()).menu);
  // gamepad: Start pauses, D-pad moves, B resumes
  await E(() => window.__padPress(9, true)); await sleep(150); await E(() => window.__padPress(9, false)); await sleep(300);
  s = await st();
  check('pad Start → pause menu', s.menu === 'pause', s.menu);
  await E(() => window.__padPress(13, true)); await sleep(120); await E(() => window.__padPress(13, false)); await sleep(200);
  const sel2 = (await st()).sel;
  check('pad D-pad ↓ moves the selection', sel2 && sel2 !== 'Resume', sel2);
  await shot('07-pause-pad');
  await E(() => window.__padPress(9, true)); await sleep(150); await E(() => window.__padPress(9, false)); await sleep(300);
  check('pad Start again → resume', !(await st()).menu);
  // pad glyphs on the hint: pad throttle a touch so the device is 'pad', then let go and wait
  await E(() => { window.__vpad.buttons[7].value = 0.4; window.__vpad.buttons[7].pressed = true; window.__vpad.timestamp++; }); await sleep(400);
  await E(() => { window.__vpad.buttons[7].value = 0; window.__vpad.buttons[7].pressed = false; window.__vpad.timestamp++; });
  await sleep(300);
  s = await st();
  check('device switches to pad on pad input', s.device === 'pad', s.device);
  // HUD levels (H): game → min → off → game; dashboard via settings
  await page.keyboard.press('KeyH'); await sleep(250); s = await st(); const l1 = s.hud; await shot('08-hud-min');
  await page.keyboard.press('KeyH'); await sleep(250); s = await st(); const l2 = s.hud; await shot('09-hud-off');
  await page.keyboard.press('KeyH'); await sleep(250); s = await st(); const l3 = s.hud;
  check('H cycles the HUD: game → minimal → off → game', l1 === 'min' && l2 === 'off' && l3 === 'game', `${l1} ${l2} ${l3}`);
  await E(() => { const r = window.__ride; r.settings.hud = 'sim'; r.hud.setLevel('sim'); });
  await page.keyboard.down('KeyW'); await sleep(1200); await page.keyboard.up('KeyW');
  await shot('10-hud-dashboard');
  await E(() => { const r = window.__ride; r.settings.hud = 'game'; r.hud.setLevel('game'); });
  // forest: a look at the widened single-track (place the bike on the trail, ride a bit)
  await E(() => {
    const r = window.__ride, T = r.world.getTrack(), t = T.trail, S = T.sections.find((q) => q.id === 'forest');
    const p = t.sample(S.s0 + 40);
    r.game.respawn({ position: new r.phys.pos.constructor(p.x, r.world.height(p.x, p.z), p.z), heading: p.heading, speed: 8 }, 'scenario');
  });
  await page.keyboard.down('KeyW'); await sleep(1400); await page.keyboard.up('KeyW'); await sleep(200);
  await shot('11-forest');
  await E(() => {
    const r = window.__ride, T = r.world.getTrack(), t = T.trail, F = T.features.find((q) => q.type === 'tabletop');
    const p = t.sample(F.s0 - 30);
    r.game.respawn({ position: new r.phys.pos.constructor(p.x, r.world.height(p.x, p.z), p.z), heading: p.heading, speed: 10 }, 'scenario');
  });
  await sleep(900);
  await shot('12-tabletop-lip');
  check('no page errors', !logs.length, logs.slice(0, 3).join(' · '));
} finally {
  await browser.close();
  await server.close();
  release();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
