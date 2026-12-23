// End-to-end UI test: drives the real app in headless Chrome the way a user would
// (clicks, keys — trusted input events, so the audio unlock path is the real one).
//
//   node tools/e2e-test.mjs [--bikes xr650r,xt600] [--quick] [--out DIR] [--only core|config]
//
// Checks: audio unlock on first gesture · physical engine sound (AudioWorklet) is the engine
// sound · engine start/rev/stop driving rpm + sound · crank animation locked to the audio crank ·
// exhaust selector / A-B toggle / listener / live view / Engine Lab link · mute · exploded mode
// (engine keeps running, crank still synced) · part picking · ride enter → ride (throttle, gears,
// no added shift click, listener follows the camera, trackside distance/doppler, tyre/surface
// ambience, lean, suspension, wheels on ground, HUD) → garage → ride again · bike switching through
// the picker (incl. while riding) with GPU/JS memory tracked for leaks · classic-synth fallback
// without AudioWorklet · shot=1 creates no AudioContext · DR650SE "OEM build (beta)" (?oem=1: GLB parts + rig +
// crank/piston, garage toggle, triangle budget with internals hidden, hand-built default) · console errors.
// Configurator (per bike, through the panel): paint · rim finish · tyres · two aftermarket exhausts with the A/B
// swap (visual + SoundHub.setExhaust + the physical model) · intake · accessory · pixel-diff of every visual step ·
// aftermarket parts explode · share URL round-trip · reload / revisit restores the build · ride uses the build
// (parts on the ridden model, sound exhaust, exhaust outlet) · reset to stock.
// Exit code 1 if any check fails. Writes a few screenshots to --out (default: /tmp/tg-e2e).
//
// Headless Chrome renders with a software rasteriser (~1 fps for a 700k-triangle bike), and the
// app clamps a frame's dt to 0.1 s, so the logic checks run with Viewer.render() stubbed out
// (the frame loop, sim, input, picking and audio all run normally); rendering is re-enabled for
// the screenshots. Use tools/shot.mjs for visual checks.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { BIKES as REGISTRY } from '../src/bikes/registry.js';

const args = process.argv.slice(2);
const opt = { out: '/tmp/tg-e2e', bikes: 'xr650r,xr650l,xt600,dr650se,nx650', quick: false, only: '' };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--quick') opt.quick = true;
  else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
}
const BIKES = opt.bikes.split(',');
fs.mkdirSync(opt.out, { recursive: true });

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
await (await import('./chrome-lock.mjs')).acquireChromeSlot(); // one headless Chrome at a time on fado
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  // NOTE: no --autoplay-policy flag: audio must unlock from a real user gesture.
  args: [...(await import('./chrome-lock.mjs')).GPU_ARGS, '--js-flags=--expose-gc'],
});

const results = [];
const logs = [];
let failed = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const page = await browser.newPage();
// panels start closed since the bike got the stage: open the engine panel the way a returning visitor has it
const openPanel = (p) => p.evaluateOnNewDocument(() => { try { localStorage.setItem('tg.right', '0'); } catch { /* opaque origin */ } });
await openPanel(page);
/** Camera names sit behind the View button when a panel leaves no room for the row. */
const pickView = async (v) => {
  if (await page.$eval('#btn-view', (b) => b.offsetParent !== null)) await page.click('#btn-view');
  await page.click(`#views button[data-view="${v}"]`);
};
await page.setViewport({ width: 1400, height: 900 });
page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const E = (fn, ...a) => page.evaluate(fn, ...a);
const waitFor = (fn, timeout = 60000, ...a) => page.waitForFunction(fn, { timeout, polling: 100 }, ...a);
const fast = (on) => E((on) => { const v = window.__app.viewer; if (on) { v.__render ??= v.render; v.render = () => {}; } else if (v.__render) { v.render = v.__render; } }, on);
const shot = async (name) => { await fast(false); await E(() => window.__app.viewer.render()); await page.screenshot({ path: path.join(opt.out, `${name}.png`) }); await fast(true); };
const until = (fn, timeout = 20000, ...a) => waitFor(fn, timeout, ...a).then(() => true, () => false);

// meter on the sound output (post master gain)
const meter = () => E(() => {
  const s = window.__app.sound;
  if (!s?.context || !s.output) return null;
  if (!window.__meter) { window.__meter = s.context.createAnalyser(); window.__meter.fftSize = 4096; s.output.connect(window.__meter); }
  const buf = new Float32Array(window.__meter.fftSize);
  window.__meter.getFloatTimeDomainData(buf);
  let e = 0; for (const x of buf) e += x * x;
  return Math.sqrt(e / buf.length);
});
// one real render first so GPU resources of the current scene are actually allocated (render is stubbed otherwise)
// (several full GCs with pauses in between: one gc() right after a bike switch leaves 30–40 MB of
// garbage that still has pending finalizers/rAF closures, so single samples alternate ±40 MB)
const memory = async () => { await E(() => { const v = window.__app.viewer; (v.__render || v.render).call(v); }); for (let i = 0; i < 3; i++) { await sleep(150); await E(() => window.gc?.()); } return E(() => { const r = window.__app.viewer.renderer; return { geo: r.info.memory.geometries, tex: r.info.memory.textures, prog: r.info.programs?.length ?? 0, heapMB: +(performance.memory?.usedJSHeapSize / 1048576).toFixed(1), sceneChildren: window.__app.viewer.scene.children.length }; }); };


// ───────────────────────────── configurator ─────────────────────────────
// in-page snapshot of the WebGL canvas (downscaled) right after a real render; diff = share of pixels that changed
const snap = (name) => E((name) => {
  const v = window.__app.viewer; (v.__render || v.render).call(v);
  const c = document.createElement('canvas'); c.width = 700; c.height = 450;
  const g = c.getContext('2d'); g.drawImage(v.renderer.domElement, 0, 0, c.width, c.height);
  (window.__snaps ??= {})[name] = g.getImageData(0, 0, c.width, c.height).data;
  return true;
}, name);
const diff = (a, b) => E((a, b) => {
  const A = window.__snaps[a], B = window.__snaps[b]; let n = 0;
  for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 30) n++;
  return n / (A.length / 4);
}, a, b);
const cfgState = () => E(() => {
  const a = window.__app, c = a.config, m = a.model;
  return { bike: m.id, code: c?.encode(), cfg: c?.config, runtime: m.parts.filter((p) => p.runtime).map((p) => p.id), hidden: m.parts.filter((p) => p.configHidden).map((p) => p.id),
    hubEx: a.sound?.exhaustId ?? null, innerEx: a.sound?.inner?.exhaustId ?? null, hubIn: a.sound?.intakeId ?? null, innerIn: a.sound?.inner?.intakeId ?? null, colorIndex: a.state.colorIndex, notes: c?.notes || [] };
});
const settle = async () => { await sleep(250); await E(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
const pct = (x) => `${(x * 100).toFixed(2)}%`;
// wait for the camera fly-to to finish (setView animates)
const camStill = async () => { let last = ''; for (let i = 0; i < 40; i++) { const p = await E(() => window.__app.viewer.camera.position.toArray().map((v) => v.toFixed(4)).join()); if (p === last) return; last = p; await sleep(150); } };
async function unlock() {
  if (await E(() => window.__app.soundUnlocked)) return;
  await page.mouse.click(700, 120);
  await waitFor('window.__app.soundUnlocked === true', 10000).catch(() => {});
}
async function openCfg(tab) {
  if (!(await E(() => !!window.__app.config?.panel?.isOpen))) { await page.click('#modes .cfg-mode'); await until('window.__app.config.panel.isOpen', 3000); await sleep(400); }
  if (tab) { await page.click(`.cfg-tab[data-tab="${tab}"]`); await sleep(120); }
}
async function loadBike(id) {
  if ((await E(() => window.__report?.bike)) === id) return;
  const idx = REGISTRY.findIndex((b) => b.id === id);
  await page.keyboard.press(String(idx + 1));
  await waitFor((id) => window.__report?.bike === id && !document.querySelector('#loading')?.classList.contains('on'), 90000, id).catch(() => {});
  await settle();
}
async function configTests() {
  await fast(true);
  await unlock();
  // spy on the sound hub: every exhaust the configurator (or the A/B swap) sends
  await E(() => { const h = window.__app.sound; if (h && !h.__spy) { const f = h.setExhaust.bind(h); h.__calls = []; h.setExhaust = (id, o) => { h.__calls.push(id); return f(id, o); }; h.__spy = true; } });
  for (const id of BIKES) {
    const L = `cfg ${id}`;
    await loadBike(id);
    await E(() => { window.__app.config?.reset(); });
    await page.click('#modes button[data-mode=garage]').catch(() => {});
    await settle();
    await openCfg('paint');
    const s0 = await cfgState();
    check(`${L}: configurator opens on a stock bike`, s0.bike === id && s0.cfg?.bike === id && s0.runtime.length === 0 && (await E(() => !!document.querySelector('.cfg.open .cfg-card'))), `code ${s0.code}`);
    await snap(`${id}-0`); await shot(`cfg_${id}_0_stock`);
    const O = await E(() => {
      const o = window.__app.config.options;
      const ex = o.exhaust.filter((x) => x.visual && !['stock', 'header', 'straight'].includes(x.visual.kind) && x.kind !== 'stock');
      const A = ex.find((x) => /akrapovi/i.test(`${x.brand} ${x.name}`)) || ex[0];
      const B = ex.find((x) => x.id !== A.id && x.kind === 'full-system') || ex.find((x) => x.id !== A.id && x.visual.canister?.shape !== A.visual.canister?.shape) || ex.find((x) => x.id !== A.id);
      const acc = o.accessories.map((g) => ({ g: g.id, c: g.choices.find((c) => c.visual === 'handguards-wrap') || g.choices.find((c) => !c.stock && c.visual && c.visual !== 'none' && c.visual !== 'hide') })).find((x) => x.c);
            const tyre = o.tyres.find((t) => t.id !== 'oem' && (t.knobPattern !== o.tyres[0].knobPattern || t.front !== o.tyres[0].front)) || o.tyres[1];
      return { paint: o.paint.length > 1 ? 1 : 0, nPaint: o.paint.length, tyre: tyre?.id, A: A?.id, B: B?.id, Aname: A?.name, Bname: B?.name, intake: o.intake[1]?.id, acc: acc ? { g: acc.g, c: acc.c.id } : null };
    });
    // ── paint (factory scheme → rebuild; the rest of the build must survive) ──
    if (O.nPaint > 1) {
      const m0 = await E(() => window.__app.model.uuid ?? window.__app.model.root.uuid);
      await page.click(`.cfg-card[data-set="paint"][data-v="${O.paint}"]`);
      await waitFor((m0) => (window.__app.model.root.uuid !== m0) && !document.querySelector('#loading')?.classList.contains('on'), 60000, m0).catch(() => {});
      await settle();
      const s1 = await cfgState();
      await snap(`${id}-paint`);
      const d = await diff(`${id}-0`, `${id}-paint`);
      check(`${L}: paint scheme ${O.paint} (rebuild) changes the bike`, s1.colorIndex === O.paint && s1.cfg.paint === O.paint && d > 0.001, `colour ${s1.colorIndex}, ${pct(d)} pixels changed`);
    }
    // ── wheels: rim finish + tyres ──
    await openCfg('wheels');
    await snap(`${id}-a`);
    // a finish that contrasts with this scheme's OEM rims (gold-rimmed bikes go black)
    const rim = await E(() => { const c = window.__app.config, hx = c.options.paint[c.config.paint]?.rimsHex || '#888888'; const n = parseInt(String(hx).replace('#', ''), 16); return ((n >> 16) & 255) - (n & 255) > 50 ? 'black' : 'gold'; });
    await page.click(`.cfg-chip[data-set="rims"][data-v="${rim}"]`); await settle();
    await snap(`${id}-rims`);
    let s = await cfgState(), d = await diff(`${id}-a`, `${id}-rims`);
    check(`${L}: rim finish (${rim} anodised) is visible`, s.cfg.rims === rim && d > 0.0015, `${pct(d)} pixels changed`);
    if (O.tyre) {
      await page.click(`.cfg-card[data-set="tyres"][data-v="${O.tyre}"]`); await settle();
      await snap(`${id}-tyre`);
      s = await cfgState(); d = await diff(`${id}-rims`, `${id}-tyre`);
      const tg = await E(() => { const st = window.__app.model.userData.__cfg; let n = 0; window.__app.model.root.traverse((o) => { if (o.name === 'cfg_tyre' || (o.isMesh && o.userData.partId && /tyre|tire/.test(o.userData.partId) && o.geometry.attributes.position.count > 0)) n++; }); return { undo: !!st?.undo?.tyres, n }; });
      check(`${L}: tyre swap (${O.tyre}) regenerates the tyres`, s.cfg.tyres === O.tyre && tg.undo && d > 0.0003, `${pct(d)} pixels changed (same-pattern knobbies change little)`);
    }
    // ── exhaust: pick A, put B in the B slot, A ⇄ B; 3D + sound follow ──
    await openCfg('exhaust');
    // the silencers sit at the back (behind the side plates on some bikes): judge them from the Rear view
    await pickView('rear'); await sleep(300); await camStill(); await snap(`${id}-exS`);
    const calls0 = await E(() => window.__app.sound.__calls.length);
    await page.click(`.cfg-card[data-set="exhaust"][data-v="${O.A}"]`); await settle();
    await snap(`${id}-exA`);
    s = await cfgState(); d = await diff(`${id}-exS`, `${id}-exA`);
    const callsA = await E(() => window.__app.sound.__calls.slice(-3));
    check(`${L}: exhaust A "${O.Aname}" — 3D can built, stock silencer hidden`, s.cfg.exhaust === O.A && s.runtime.some((r) => /exhaust|can|silencer|muffler/.test(r)) && s.hidden.length > 0 && d > 0.0008, `${s.runtime.filter((r) => !/handguard|bash|rack/.test(r)).join(',')} · hid ${s.hidden.join(',')} · ${pct(d)}`);
    check(`${L}: exhaust A reaches the sound (SoundHub.setExhaust → physical model)`, callsA.includes(O.A) && s.hubEx === O.A && s.innerEx === O.A, `calls +${(await E(() => window.__app.sound.__calls.length)) - calls0}, hub ${s.hubEx}, model ${s.innerEx}`);
    await shot(`cfg_${id}_1_exhaustA`);
    await page.click(`[data-setb="${O.B}"]`); await sleep(150);
    const ab1 = await E(() => ({ ...window.__app.config.ab }));
    await page.click('.cfg-ab [data-act="ab"]'); await settle();
    await snap(`${id}-exB`);
    s = await cfgState(); d = await diff(`${id}-exA`, `${id}-exB`);
    const engineAB = await E(() => document.querySelector('.snd-ex')?.value);
    check(`${L}: A ⇄ B swaps to "${O.Bname}" (3D + sound + engine panel)`, ab1.B === O.B && s.cfg.exhaust === O.B && s.hubEx === O.B && s.innerEx === O.B && engineAB === O.B && d > 0.0008, `ab ${JSON.stringify(ab1)} · ${pct(d)} · panel ${engineAB}`);
    await shot(`cfg_${id}_2_exhaustB`);
    await pickView('iso'); await sleep(300); await camStill();
    await page.keyboard.press('a'); await settle(); // the A key (engine panel pair = configurator pair) swaps back
    s = await cfgState();
    check(`${L}: key A swaps back to A (visual follows)`, s.cfg.exhaust === O.A && s.innerEx === O.A, `${s.cfg.exhaust}`);
    // ── intake (sound only) ──
    if (O.intake) {
      await openCfg('intake');
      await page.click(`.cfg-card[data-set="intake"][data-v="${O.intake}"]`); await settle();
      s = await cfgState();
      check(`${L}: intake reaches the sound`, s.cfg.intake === O.intake && s.hubIn === O.intake && s.innerIn === O.intake, `${s.hubIn} / ${s.innerIn}`);
    }
    // ── accessory ──
    if (O.acc) {
      await openCfg('acc');
      await snap(`${id}-acc0`);
      const r0 = s.runtime.length, h0 = s.hidden.length;
      await page.click(`.cfg-card[data-acc="${O.acc.g}"][data-v="${O.acc.c}"]`); await settle();
      await snap(`${id}-acc1`);
      s = await cfgState(); d = await diff(`${id}-acc0`, `${id}-acc1`);
      check(`${L}: accessory ${O.acc.g}=${O.acc.c} shown in 3D`, s.cfg.acc[O.acc.g] === O.acc.c && (s.runtime.length > r0 || s.hidden.length !== h0) && d > 0.0005, `runtime ${r0}→${s.runtime.length} · ${pct(d)}`);
    }
    await shot(`cfg_${id}_3_built`);
    // ── URL carries the build ──
    await sleep(400);
    const url = await E(() => ({ q: new URLSearchParams(location.search).get('cfg'), code: window.__app.config.encode(), share: window.__app.config.shareUrl(), stock: isFinite(0) && window.__report.config?.stock }));
    check(`${L}: URL ?cfg= follows the build`, url.q === url.code && !url.stock, `${url.q} vs ${url.code}`);
    // ── exploded view: aftermarket parts explode with the bike ──
    await page.click('#modes button[data-mode=explode]'); await until('window.__app.explode.value > 0.7', 15000);
    const exm = await E(() => { const m = window.__app.model; return m.parts.filter((p) => p.runtime).map((p) => ({ id: p.id, d: p.object.position.distanceTo(p.basePos) })); });
    check(`${L}: aftermarket parts explode`, exm.length > 0 && exm.every((p) => p.d > 0.02), exm.map((p) => `${p.id} ${(p.d * 100).toFixed(0)}cm`).join(', '));
    await shot(`cfg_${id}_4_explode`);
    await page.click('#modes button[data-mode=garage]'); await until('window.__app.explode.value < 0.02', 15000);
    const built = await cfgState();
    // ── share link round-trip (new tab, same profile) ──
    {
      const p2 = await browser.newPage(); await openPanel(p2);
      await p2.setViewport({ width: 1200, height: 800 });
      p2.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
      await p2.goto(url.share, { waitUntil: 'load', timeout: 60000 });
      await p2.waitForFunction('window.__ready === true', { timeout: 90000 });
      await sleep(300);
      const r = await p2.evaluate(() => ({ bike: window.__app.model.id, code: window.__app.config?.encode(), runtime: window.__app.model.parts.filter((p) => p.runtime).length, ex: window.__app.config?.config.exhaust }));
      check(`${L}: share link restores the build in a new tab`, r.bike === id && r.code === built.code && r.runtime === built.runtime.length, `${r.code} (${r.runtime} parts) vs ${built.code}`);
      await p2.close();
    }
    // ── reload / revisit without ?cfg=: the bike's last build comes back ──
    await page.goto(`${base}?bike=${id}`, { waitUntil: 'load', timeout: 60000 });
    await waitFor('window.__ready === true', 90000);
    await fast(true); await sleep(300);
    s = await cfgState();
    check(`${L}: revisiting ?bike=${id} restores the saved build`, s.code === built.code && s.runtime.length === built.runtime.length && s.colorIndex === built.colorIndex, `${s.code} (${s.runtime.length} parts, colour ${s.colorIndex})`);
    await page.reload({ waitUntil: 'load' }); await waitFor('window.__ready === true', 90000); await fast(true); await sleep(300);
    s = await cfgState();
    check(`${L}: reload keeps the build (URL)`, s.code === built.code && (await E(() => new URLSearchParams(location.search).get('cfg'))) === built.code, s.code);
    await unlock();
    await E(() => { const h = window.__app.sound; if (h && !h.__spy) { const f = h.setExhaust.bind(h); h.__calls = []; h.setExhaust = (id, o) => { h.__calls.push(id); return f(id, o); }; h.__spy = true; } });
    // ── ride uses the build ──
    await page.click('#modes button[data-mode=ride]');
    await waitFor('window.__app.rideActive === true', 60000).catch(() => {});
    await sleep(400);
    for (let i = 0; i < 8; i++) { if ((await E(() => document.querySelector('.thg-menu .mi.sel .nm')?.textContent)) === 'Free Ride') break; await page.keyboard.press('ArrowUp'); await sleep(60); }
    await page.keyboard.press('Enter');
    await until('window.__ride && !window.__ride.menu.open', 3000);
    await until('window.__ride && window.__ride.engine.running', 15000);
    await page.keyboard.down('KeyW'); await sleep(1500);
    const rd = await E(() => {
      const r = window.__ride, a = window.__app, m = r.model;
      const vis = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
      const rt = m.parts.filter((p) => p.runtime);
      return { same: m === a.model, runtime: rt.map((p) => p.id), visible: rt.every((p) => vis(p.object)), inScene: rt.every((p) => { let x = p.object; while (x.parent) x = x.parent; return x === a.viewer.scene; }),
        hidden: m.parts.filter((p) => p.configHidden).every((p) => !vis(p.object)), ex: a.sound.inner?.exhaustId, cfgEx: a.config.config.exhaust, outlet: m.geometry.exhaustOutlet.toArray().map((v) => +v.toFixed(3)), stockOutlet: m.userData.__stockOutlet?.toArray().map((v) => +v.toFixed(3)), speed: r.phys.speed };
    });
    await page.keyboard.up('KeyW');
    await E(() => { const r = window.__ride; r.cam.setMode('trackside'); r.rider.setFirstPerson?.(false); }); // a camera that shows the bike's side
    await sleep(800);
    await shot(`cfg_${id}_5_ride`);
    await E(() => { const r = window.__ride; r.cam.setMode(r.settings?.camera || 'chase'); r.rider.setFirstPerson?.(r.cam.mode === 'helmet'); });
    check(`${L}: ride rides the configured bike (aftermarket parts in the scene, stock ones hidden)`, rd.same && rd.runtime.length === built.runtime.length && rd.visible && rd.inScene && rd.hidden, `${rd.runtime.join(',')} · speed ${(rd.speed * 3.6).toFixed(0)} km/h`);
    check(`${L}: ride sound uses the configured exhaust; outlet moved to the new can`, rd.ex === rd.cfgEx && rd.ex === built.cfg.exhaust && JSON.stringify(rd.outlet) !== JSON.stringify(rd.stockOutlet), `${rd.ex} · outlet ${rd.outlet} (stock ${rd.stockOutlet})`);
    await page.keyboard.press('g');
    await waitFor('window.__app.rideActive === false && window.__app.state.mode === "garage"', 10000).catch(() => {});
    await sleep(400);
    // ── reset to stock ──
    await openCfg('paint');
    await page.click('.cfg-foot [data-act="reset"]'); await settle();
    s = await cfgState();
    const back = await E(() => ({ outlet: window.__app.model.geometry.exhaustOutlet.toArray().map((v) => +v.toFixed(3)), stock: window.__app.model.userData.__stockOutlet?.toArray().map((v) => +v.toFixed(3)), url: new URLSearchParams(location.search).get('cfg') }));
    await sleep(400);
    const urlAfter = await E(() => new URLSearchParams(location.search).get('cfg'));
    check(`${L}: reset to stock removes every aftermarket part (outlet + URL too)`, s.runtime.length === 0 && s.hidden.length === 0 && s.cfg.exhaust === (await E(() => window.__app.config.options.exhaust[0].id)) && JSON.stringify(back.outlet) === JSON.stringify(back.stock) && !urlAfter, `${s.code} · url ${urlAfter}`);
    await page.click('.cfg-x');
  }
}

try {
  const t0 = Date.now();
  await page.goto(`${base}?bike=${BIKES[0]}`, { waitUntil: 'load', timeout: 60000 });
  await waitFor('window.__ready === true', 90000);
  check('app boots (window.__ready)', true, `${Date.now() - t0} ms`);
  const rep = await E(() => window.__report);
  await fast(true);
  check('report: real EngineSim + sound + specs', rep.engineSim === 'EngineSim' && rep.sound === 'available' && rep.specs, JSON.stringify({ e: rep.engineSim, s: rep.sound, specs: rep.specs }));
  // fresh profile: start from the defaults (stock exhaust, physical engine, rear listener)
  await E(() => { for (const k of ['tg.exhausts', 'tg.intakes', 'tg.soundEngine', 'tg.listener', 'tg.shiftLayer', 'thumper.configurator.last.v1', 'thumper.configurator.builds.v1']) localStorage.removeItem(k); });
  if (opt.only !== 'config') {

  // ── audio unlock on first gesture ──
  check('no AudioContext before a gesture', await E(() => !window.__app.soundUnlocked));
  await page.mouse.click(700, 120); // empty stage area → pointerdown = first gesture
  await waitFor('window.__app.soundUnlocked === true', 10000).catch(() => {});
  const ctxState = await E(() => window.__app.sound?.context?.state);
  check('EngineSound unlocks on first click', await E(() => window.__app.soundUnlocked), `context ${ctxState}, mode ${await E(() => window.__app.sound?.mode)}`);
  const eng = await E(() => ({ engine: window.__app.sound?.engine, mode: window.__app.sound?.mode, reason: window.__app.sound?.fallbackReason }));
  check('physical engine sound is active (AudioWorklet)', eng.engine === 'physical' && eng.mode === 'worklet', JSON.stringify(eng));
  const rms0 = await meter();
  check('silent while engine off', rms0 != null && rms0 < 0.01, `rms ${rms0?.toFixed(4)}`);

  // ── engine start / rev / stop ──
  await page.click('.start-btn');
  await waitFor('window.__app.engine.sim.running === true', 15000).catch(() => {});
  await sleep(1500);
  const idle = await E(() => ({ rpm: window.__app.engine.sim.rpm, snd: window.__app.sound.controls.rpm, running: window.__app.sound.controls.running, crank: window.__app.model.rig.crank?.rotation.z }));
  const rmsIdle = await meter();
  check('engine starts from the Start button and idles', idle.rpm > 700 && idle.rpm < 2500, `rpm ${idle.rpm.toFixed(0)}`);
  check('sound follows rpm at idle', Math.abs(idle.snd - idle.rpm) < 300 && idle.running === 1, `sound rpm ${idle.snd.toFixed(0)}`);
  check('audible at idle', rmsIdle > 0.005, `rms ${rmsIdle?.toFixed(4)}`);
  const c1 = await E(() => window.__app.model.rig.crank?.rotation.z);
  await until((c1) => window.__app.model.rig.crank?.rotation.z !== c1, 5000, c1);
  const c2 = await E(() => window.__app.model.rig.crank?.rotation.z);
  check('crank animates while running', c1 !== c2, `${c1?.toFixed(2)} → ${c2?.toFixed(2)}`);
  // crank sync: the displayed crank angle (BikeModel convention of this bike) equals the audio crank
  // (0 = firing TDC) + the bike's convention offset, sampled in the same JS task right after a frame
  // (rAF callbacks run in registration order: the app's frame loop first, this one right after it in the same frame;
  // median of 9 frames — the audio clock extrapolation jitters by ~1 ms ≈ 11° at 1800 rpm)
  const sync = await E(() => new Promise((res) => {
    const errs = []; let synced = true, rpmAudio = 0;
    const one = () => requestAnimationFrame(() => {
      const a = window.__app, c = a.sound.getCrank(), P = 4 * Math.PI;
      // the frame loop sampled the audio crank at sound.crankAt; advance the displayed angle to now
      const disp = a.engine.displayCrank + c.omega * (performance.now() - a.sound.crankAt) / 1000;
      let d = ((disp - (c.theta + a.sound.crankOffset)) % P + P) % P; if (d > P / 2) d -= P;
      errs.push(d * 180 / Math.PI); synced = synced && a.engine.crankSynced; rpmAudio = c.rpm;
      if (errs.length < 9) one(); else { errs.sort((x, y) => x - y); res({ synced, errDeg: errs[4], spread: errs[8] - errs[0], rpmAudio }); }
    });
    one();
  }));
  const syncOk = sync.synced && Math.abs(sync.errDeg) < 15;
  check('3D crank locked to the audio crank (getCrank)', syncOk, `synced ${sync.synced}, median Δ ${sync.errDeg?.toFixed(1)}° (spread ${sync.spread?.toFixed(1)}°), audio ${sync.rpmAudio?.toFixed(0)} rpm`);
  // sound panel: exhaust list, A/B, live view, Engine Lab link
  const panel = await E(() => {
    const sel = document.querySelector('.snd-ex'), opts = sel ? [...sel.options].map((o) => o.value) : [];
    return { n: opts.length, akra: opts.find((v) => /akrapovic/.test(v)) || null, cur: sel?.value, lab: document.querySelector('.snd-foot a')?.getAttribute('href') || '' };
  });
  check('sound panel lists the exhausts for this bike', panel.n >= 8 && panel.cur === `${BIKES[0]}-stock`, `${panel.n} options, current ${panel.cur}`);
  check('Engine Lab link carries bike + exhaust', panel.lab.includes(`bike=${BIKES[0]}`) && panel.lab.includes(`exhaust=${panel.cur}`), panel.lab);
  await until('window.__app.sound.getVisualState()?.cycleN > 2', 5000);
  const viz = await E(() => { const v = window.__app.sound.getVisualState(); return { cycleN: v?.cycleN, imep: v?.cycle[2], pmax: v?.cycle[3], geo: !!v?.geometry?.V }; });
  check('live view gets visual state (PV loop data)', viz.cycleN > 2 && viz.geo && viz.pmax > 2.5e5, JSON.stringify(viz));
  await shot('garage_sound_panel');
  await page.keyboard.down('Space'); await until('window.__app.engine.sim.rpm > 5000', 8000); await sleep(150);
  const rev = await E(() => ({ rpm: window.__app.engine.sim.rpm, snd: window.__app.sound.controls.rpm, thr: window.__app.sound.controls.throttle }));
  const rmsRev = await meter();
  // exhaust swap while revving: pick the Akrapovič (real or -style virtual) in the selector, A/B back with key A
  let rmsAkra = null;
  if (panel.akra) {
    await page.select('.snd-ex', panel.akra); await sleep(900);
    rmsAkra = await meter();
    const ex1 = await E(() => ({ hub: window.__app.sound.exhaustId, inner: window.__app.sound.inner?.exhaustId, meta: window.__app.sound.getVisualState()?.exhaust?.id }));
    check('exhaust selector swaps the physical exhaust', ex1.hub === panel.akra && ex1.inner === panel.akra, `${JSON.stringify(ex1)}; rms stock ${rmsRev?.toFixed(3)} → ${rmsAkra?.toFixed(3)}`);
    await page.keyboard.up('Space'); await page.keyboard.press('a'); await sleep(150);
    const ab = await E(() => ({ ab: window.__app.sound.abState(), inner: window.__app.sound.inner?.exhaustId }));
    check('A/B toggle (key A) swaps between the two slots', ab.inner === ab.ab[ab.ab.active] && ab.ab.A !== ab.ab.B, JSON.stringify(ab));
    await page.keyboard.press('a'); await sleep(100);
    // back to stock for the rest of the test
    await page.select('.snd-ex', `${BIKES[0]}-stock`); await sleep(200);
  }
  await page.keyboard.up('Space');
  await page.select('.snd-ls', 'rider'); await sleep(100);
  check('listener selector reaches the model', await E(() => window.__app.sound.inner?.listener === 'rider'));
  await page.select('.snd-ls', 'rear');
  check('Space revs the engine', rev.rpm > 4000, `rpm ${rev.rpm.toFixed(0)}`);
  check('sound follows rpm/throttle when revving', Math.abs(rev.snd - rev.rpm) < 400 && rev.thr > 0.5, `sound rpm ${rev.snd.toFixed(0)} thr ${rev.thr.toFixed(2)}, rms ${rmsRev?.toFixed(3)}`);
  await page.keyboard.press('m'); await sleep(700);
  // (the context is suspended ~150 ms after muting, which freezes an analyser — so check the gain/context instead)
  const mute = await E(() => { const s = window.__app.sound; return { muted: s.muted, gain: s.output.gain.value, ctx: s.context.state }; });
  check('M mutes', mute.muted && (mute.gain < 0.01 || mute.ctx === 'suspended'), JSON.stringify(mute));
  await page.keyboard.press('m'); await sleep(300);
  const unmute = await E(() => { const s = window.__app.sound; return { muted: s.muted, ctx: s.context.state }; });
  check('M again unmutes (context resumes)', !unmute.muted && unmute.ctx === 'running', JSON.stringify(unmute));
  await page.click('.start-btn'); await until('!window.__app.engine.sim.running && window.__app.engine.sim.rpm < 300', 15000);
  const off = await E(() => ({ rpm: window.__app.engine.sim.rpm, running: window.__app.engine.sim.running, snd6: window.__app.sound.controls.running }));
  check('Stop button stops the engine (and sound)', !off.running && off.snd6 === 0 && off.rpm < 300, `rpm ${off.rpm.toFixed(0)}`);

  // ── exploded + picking ──
  await page.click('#modes button[data-mode=explode]'); await until('window.__app.explode.value > 0.7', 15000);
  const ex = await E(() => ({ v: window.__app.explode.value, mode: window.__app.state.mode }));
  check('Exploded mode opens the bike', ex.mode === 'explode' && ex.v > 0.5, `explode ${ex.v.toFixed(2)}`);
  // engine running in the exploded view: still the physical sound, crank still locked to the audio clock
  await page.click('.start-btn'); await waitFor('window.__app.engine.sim.running === true', 15000).catch(() => {});
  await sleep(1200);
  const exs = await E(() => ({ synced: window.__app.engine.crankSynced, snd: window.__app.sound.controls.running, engine: window.__app.sound.engine }));
  check('explode: engine runs with the physical sound, crank synced', exs.synced && exs.snd === 1 && exs.engine === 'physical', JSON.stringify(exs));
  await page.click('.start-btn'); await until('!window.__app.engine.sim.running', 5000);
  await shot('explode');
  // click the screen position of the cylinder head-ish part (first engine part centre)
  const target = await E(() => {
    const a = window.__app, cam = a.viewer.camera, el = a.viewer.renderer.domElement.getBoundingClientRect();
    const THREEv = a.viewer.camera.position.constructor;
    for (const p of a.model.parts.filter((q) => q.group === 'bodywork' || q.group === 'fuel')) {
      const meshes = a.styler.meshesOf(p.id); if (!meshes.length) continue;
      const v = new THREEv(); meshes[0].geometry.computeBoundingSphere(); v.copy(meshes[0].geometry.boundingSphere.center).applyMatrix4(meshes[0].matrixWorld).project(cam);
      if (Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.8) return { x: el.left + (v.x * 0.5 + 0.5) * el.width, y: el.top + (-v.y * 0.5 + 0.5) * el.height, id: p.id };
    }
    return null;
  });
  if (target) { await page.mouse.move(target.x - 3, target.y); await page.mouse.move(target.x, target.y); await until('!!window.__app.state.hovered', 5000); await page.mouse.click(target.x, target.y); await until('!!window.__app.state.selected', 5000); }
  const sel = await E(() => window.__app.state.selected);
  check('clicking a part selects it (inspector)', !!sel && (await E(() => document.querySelector('#inspector')?.textContent.length > 20)), `aimed ${target?.id}, selected ${sel}`);
  await shot('selected');
  await page.keyboard.press('Escape'); await sleep(200);
  await page.click('#modes button[data-mode=garage]'); await until('window.__app.explode.value < 0.02', 15000);
  check('back to Garage assembles the bike', (await E(() => window.__app.explode.value)) < 0.02);

  // ── ride ──
  const rideOnce = async (label) => {
    const mem0 = await memory();
    await page.click('#modes button[data-mode=ride]');
    await waitFor('window.__app.rideActive === true', 60000).catch(() => {});
    check(`${label}: ride mode becomes active`, await E(() => window.__app.rideActive));
    await sleep(500);
    // entry menu: mode select (Free Ride / Time Trial / Stunt Challenge / Hill Climb + Settings / Garage)
    const menu0 = await E(() => ({ kind: window.__ride?.menu?.kind, items: [...document.querySelectorAll('.thg-menu .mi .nm')].map((n) => n.textContent) }));
    check(`${label}: entry menu shows the game modes`, menu0.kind === 'entry' && ['Free Ride', 'Time Trial', 'Stunt Challenge', 'Hill Climb'].every((m) => menu0.items.includes(m)), `${menu0.kind}: ${menu0.items.join(' | ')}`);
    for (let i = 0; i < 8; i++) {
      if ((await E(() => document.querySelector('.thg-menu .mi.sel .nm')?.textContent)) === 'Free Ride') break;
      await page.keyboard.press('ArrowUp'); await sleep(60);
    }
    await page.keyboard.press('Enter');
    await until('window.__ride && !window.__ride.menu.open', 3000);
    const m1 = await E(() => ({ open: window.__ride.menu.open, mode: window.__ride.game.mode }));
    check(`${label}: menu → Free Ride (arrows + Enter)`, !m1.open && m1.mode === 'free', JSON.stringify(m1));
    // the engine fires up by itself on entering ride; Enter starts/stops it once the menu is closed
    await until('window.__ride && (window.__ride.engine.running || window.__ride.engine.starting)', 3000);
    const st0 = await E(() => ({ running: window.__ride.engine.running || window.__ride.engine.starting }));
    if (!st0.running) await page.keyboard.press('Enter');
    await waitFor('window.__ride && window.__ride.engine.running', 15000).catch(() => {});
    check(`${label}: engine runs in ride`, await E(() => window.__ride.engine.running), st0.running ? 'auto-started' : 'started with Enter');
    await sleep(800);
    // throttle with gear shifts
    await page.keyboard.press('KeyE'); await sleep(200);
    await page.keyboard.down('KeyW');
    const samples = [];
    const layered0 = await E(() => window.__app.sound.stats.layered);
    for (let i = 0; i < 16; i++) {
      await sleep(400);
      if (i === 6 || i === 11) await page.keyboard.press('KeyE');
      samples.push(await E(() => { const r = window.__ride, p = r.phys, s = window.__app.sound; return { v: p.speed, gear: p.gear, rpm: r.engine.rpm, snd: s?.controls.rpm, listener: s?.listener, amb: s?.ambienceOn, synced: s?.crankLive, ft: p.front.travel ?? r._pose.frontTravel, rt: r._pose.rearTravel, fa: r._pose.frontWheelAngle, grounded: p.grounded, y: p.pos.y, gy: r.world.height(p.pos.x, p.pos.z), lean: p.lean }; }));
    }
    const layered = (await E(() => window.__app.sound.stats.layered)) - layered0;
    await page.keyboard.down('KeyA'); await until('Math.abs(window.__ride.phys.lean) > 0.25', 4000);
    const lean = await E(() => window.__ride.phys.lean);
    await shot(`${label.replace(/\W+/g, '_')}_ride`);
    await page.keyboard.up('KeyA'); await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyS'); await sleep(800); await page.keyboard.up('KeyS');
    const last = samples[samples.length - 1];
    const maxV = Math.max(...samples.map((s) => s.v));
    const gears = [...new Set(samples.map((s) => s.gear))];
    check(`${label}: bike accelerates under throttle`, maxV > 5, `max ${(maxV * 3.6).toFixed(0)} km/h`);
    check(`${label}: gears change (E)`, gears.length >= 2 && Math.max(...gears) >= 2, `gears seen ${gears.join(',')}`);
    check(`${label}: wheels on the ground`, samples.every((s) => s.grounded !== false) || samples.filter((s) => s.grounded).length > samples.length * 0.7, `root y−ground ${(last.y - last.gy).toFixed(3)} m`);
    const susp = new Set(samples.map((s) => (s.rt ?? 0).toFixed(3))).size;
    check(`${label}: suspension moves`, susp > 2, `${susp} distinct rear-travel values, last ${(last.rt ?? 0).toFixed(3)} m`);
    check(`${label}: wheels spin`, Math.abs(samples[samples.length - 1].fa - samples[0].fa) > 1);
    check(`${label}: leans into a turn (A)`, Math.abs(lean) > 0.08, `lean ${(lean * 57.3).toFixed(1)}°`);
    const sndOk = samples.filter((s) => s.snd != null && Math.abs(s.snd - s.rpm) < 400).length;
    check(`${label}: sound follows ride rpm`, sndOk >= samples.length - 1, `${sndOk}/${samples.length}`);
    // the user asked for gear changes WITHOUT an added click (2026-12-17): no layered shift/neutral one-shots at all
    check(`${label}: gear shifts add no artificial click`, layered === 0, `${layered} layered shift/neutral clunks`);
    check(`${label}: chase cam → listener 'rear', crank synced, tyre/surface ambience on`, samples.slice(4).every((s) => s.listener === 'rear') && samples.filter((s) => s.synced).length >= samples.length - 3 && samples.slice(6).some((s) => s.amb), `listener ${samples[samples.length - 1].listener}, synced ${samples.filter((s) => s.synced).length}/${samples.length}, amb ${samples.filter((s) => s.amb).length}`);
    if (label === 'ride #1') {
      // cameras: chase → helmet → trackside → orbit (C) — listener and spatial stage follow
      const cams = [];
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('KeyC'); await sleep(250);
        cams.push(await E(() => ({ cam: window.__ride.cam.mode, listener: window.__app.sound.listener, spatial: window.__app.sound.spatial })));
      }
      await page.keyboard.press('KeyC'); await sleep(150);
      const want = { helmet: 'rider', trackside: 'side', orbit: 'side', chase: 'rear' };
      check(`${label}: listener follows the ride camera`, cams.every((c) => want[c.cam] === c.listener), cams.map((c) => `${c.cam}→${c.listener}`).join(', '));
      const ts = cams.find((c) => c.cam === 'trackside');
      check(`${label}: trackside cam drives distance/doppler`, !ts || (ts.spatial && ts.spatial.distance > 0.5 && ts.spatial.doppler), JSON.stringify(ts?.spatial));
      // Y flips the exhaust A/B pair while riding; the HUD shows it
      const y0 = await E(() => window.__app.sound.inner?.exhaustId);
      await page.keyboard.press('KeyY'); await sleep(300);
      const y1 = await E(() => ({ ex: window.__app.sound.inner?.exhaustId, hud: document.querySelector('#ride-hud')?.innerText.match(/Exhaust\s*\n?\s*([^\n]+)/)?.[1] || '' }));
      await page.keyboard.press('KeyY'); await sleep(150);
      check(`${label}: Y swaps the exhaust while riding (HUD shows it)`, y1.ex && y1.ex !== y0 && y1.hud && y1.hud !== '—', `${y0} → ${y1.ex}; HUD "${y1.hud}"`);
      // way-back cue: dropped 18 m off the trail, after ~2.5 s the checkpoint chip points back to it
      const wb0 = await E(() => {
        const r = window.__ride, T = r.world.getTrack(), p = r.phys, t = T.trail;
        const q = t.nearest(p.pos.x, p.pos.z, {}) || { s: t.nearestGlobal(p.pos.x, p.pos.z).s };
        const P = t.sample(q.s), x = P.x + Math.sin(P.heading) * 18, z = P.z + Math.cos(P.heading) * 18;
        r._wbHome = { x: P.x, z: P.z, heading: P.heading };
        p.respawn({ position: { x, y: r.world.height(x, z), z }, heading: P.heading }, { speed: 0 });
        return { x, z };
      });
      await sleep(3600);
      const wb = await E(() => {
        const h = window.__ride.hud, cp = h?.cp;
        return { on: !!cp && !cp.classList.contains('off') && cp.classList.contains('wb'), label: h?.cpLabel?.textContent || '', dist: h?.cpDist?.textContent || '', offT: +(window.__ride.trailAssist?.offT || 0).toFixed(1) };
      });
      check(`${label}: off the trail → HUD points the way back`, wb.on && /BACK TO TRAIL/.test(wb.label) && /\d+\s*(m|yd)/.test(wb.dist), `${JSON.stringify(wb)} at ${wb0.x.toFixed(0)},${wb0.z.toFixed(0)}`);
      await E(() => { const r = window.__ride, h = r._wbHome; r.phys.respawn({ position: { x: h.x, y: r.world.height(h.x, h.z), z: h.z }, heading: h.heading }, { speed: 0 }); });
      await sleep(1200);
      const wb2 = await E(() => window.__ride.hud?.cp?.classList.contains('wb'));
      check(`${label}: back on the trail → way-back cue gone`, !wb2, `wb ${wb2}`);
    }
    const hud = await E(() => document.querySelector('#ride-hud')?.innerText || '');
    const kmh = Math.round(await E(() => window.__ride.phys.speed * 3.6));
    // 'sim' HUD = text rows (km/h + Surface); 'game' HUD = the canvas cluster (rpm arc, gear digit, speed, surface chip)
    const cluster = await E(() => {
      const c = window.__ride?.hud?.gclC; if (!c || !c.width || !c.height) return null;
      const r = c.getBoundingClientRect(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let lit = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) lit++;
      return { visible: r.width > 50 && r.height > 50 && getComputedStyle(c).visibility !== 'hidden', lit: lit / (d.length / 4) };
    });
    const textOk = /km\/h/i.test(hud) && /Surface/i.test(hud), clusterOk = !!(cluster && cluster.visible && cluster.lit > 0.05);
    check(`${label}: HUD shows speed/gear/surface`, textOk || clusterOk, hud.replace(/\s+/g, ' ').slice(0, 100) + ` · cluster ${JSON.stringify(cluster)} (speed now ${kmh})`);
    // back to garage
    await page.keyboard.press('g');
    await waitFor('window.__app.rideActive === false && window.__app.state.mode === "garage"', 10000).catch(() => {});
    await sleep(600);
    const back = await E(() => { const a = window.__app, r = a.model.root; return { garage: a.viewer.garage.visible, pos: r.position.length(), q: Math.abs(r.quaternion.w), hud: document.querySelector('#ride-hud')?.children.length || 0, ride: !!window.__ride }; });
    check(`${label}: G returns to the garage cleanly`, back.garage && back.pos < 1e-6 && back.q > 0.99999 && back.hud === 0 && !back.ride, JSON.stringify(back));
    const mem1 = await memory();
    check(`${label}: no scene/GPU growth across ride`, mem1.sceneChildren === mem0.sceneChildren && mem1.geo <= mem0.geo + 4 && mem1.tex <= mem0.tex + 2, `${JSON.stringify(mem0)} → ${JSON.stringify(mem1)}`);
  };
  await rideOnce('ride #1');
  await rideOnce('ride #2');

  // ── bike switching through the picker (twice round), memory tracked ──
  const mems = [];
  for (let round = 0; round < (opt.quick ? 1 : 2); round++) {
    for (const id of BIKES) {
      await page.click('#bike-btn'); await until('!!document.querySelector("#picker.on .bike-card")', 5000);
      const idx = REGISTRY.findIndex((b) => b.id === id); // picker cards follow registry order
      const cards = await page.$$('.bike-card');
      await cards[idx].click();
      await waitFor((id) => window.__report?.bike === id && !document.querySelector('#loading')?.classList.contains('on'), 90000, id).catch(() => {});
      await sleep(400);
      const rep2 = await E(() => window.__report);
      if (round === 0) check(`switch → ${id}`, rep2.bike === id && rep2.parts > 150 && !rep2.warnings.some((w) => /fail/i.test(w)), `${rep2.parts} parts, ${rep2.triangles} tris, ${rep2.drawCalls} draw calls`);
      // quick engine blip on each bike
      if (round === 0) {
        await page.click('.start-btn'); await waitFor('window.__app.engine.sim.running', 15000).catch(() => {});
        await sleep(600); await page.keyboard.down('Space'); await until('window.__app.engine.sim.rpm > 4000', 6000);
        const r = await E(() => window.__app.engine.sim.rpm); await page.keyboard.up('Space');
        check(`${id}: engine starts and revs`, r > 3000, `rpm ${r.toFixed(0)}`);
        await page.click('.start-btn'); await sleep(300);
      }
      mems.push({ round, id, ...(await memory()) });
    }
  }
  console.log('memory per switch:', mems.map((m) => `${m.round}:${m.id} geo${m.geo} tex${m.tex} prog${m.prog} heap${m.heapMB}MB`).join(' | '));
  if (!opt.quick) {
    const a = mems[BIKES.length - 1], b = mems[mems.length - 1];
    check('no geometry leak over a full second round of bike switches', b.geo <= a.geo + 2, `geometries ${a.geo} → ${b.geo}`);
    check('no texture leak over a full second round of bike switches', b.tex <= a.tex + 1, `textures ${a.tex} → ${b.tex}`);
    // compare the lowest heap of each round (the floor after GC), not two single samples
    const floor = (r) => Math.min(...mems.filter((m) => m.round === r).map((m) => m.heapMB));
    check('JS heap stable over a second round of bike switches', floor(1) < floor(0) + 30, `heap floor ${floor(0)} → ${floor(1)} MB (last ${a.heapMB} → ${b.heapMB})`);
  }

  // ── switching bikes while riding ──
  await page.click('#modes button[data-mode=ride]');
  await waitFor('window.__app.rideActive === true', 60000).catch(() => {});
  await sleep(800);
  await page.keyboard.press('3');
  await waitFor('window.__report?.bike === "xt600" && window.__app.rideActive === true', 90000).catch(() => {});
  check('switching bike (key 3) while riding re-enters ride on the new bike', await E(() => window.__report.bike === 'xt600' && window.__app.rideActive && window.__ride?.model?.id === 'xt600'));
  await sleep(1000);
  await shot('ride_after_switch');
  await page.keyboard.press('g');
  await sleep(1000);
  check('garage after ride/switch', await E(() => window.__app.state.mode === 'garage' && window.__app.viewer.garage.visible));
  } // core
  if (opt.only !== 'core') await configTests();
  // ── classic-synth fallback: no AudioWorklet in this browser ──
  {
    const p2 = await browser.newPage(); await openPanel(p2);
    await p2.setViewport({ width: 1200, height: 800 });
    p2.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    await p2.evaluateOnNewDocument(() => { delete window.AudioWorkletNode; });
    await p2.goto(`${base}?bike=dr650se`, { waitUntil: 'load', timeout: 60000 });
    await p2.waitForFunction('window.__ready === true', { timeout: 90000 });
    await p2.evaluate(() => { const v = window.__app.viewer; v.render = () => {}; });
    await p2.mouse.click(600, 120);
    await p2.waitForFunction('window.__app.soundUnlocked === true', { timeout: 10000 }).catch(() => {});
    await p2.click('.start-btn');
    await p2.waitForFunction('window.__app.engine.sim.running === true', { timeout: 15000 }).catch(() => {});
    await sleep(1200);
    const fb = await p2.evaluate(() => { const s = window.__app.sound; return { engine: s.engine, mode: s.mode, reason: s.fallbackReason, running: s.controls.running, synced: window.__app.engine.crankSynced, chip: document.querySelector('.snd-chip')?.textContent }; });
    check('no AudioWorklet → classic synth fallback, engine still heard', fb.engine === 'legacy' && fb.running === 1 && !fb.synced, JSON.stringify(fb));
    await p2.close();
  }
  // ── shot=1 stays silent: no AudioContext at all ──
  {
    const p3 = await browser.newPage();
    await p3.evaluateOnNewDocument(() => { const A = window.AudioContext; window.__acN = 0; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__acN++; } }; });
    await p3.goto(`${base}?bike=dr650se&shot=1&ui=full`, { waitUntil: 'load', timeout: 60000 });
    await p3.waitForFunction('window.__ready === true', { timeout: 90000 });
    await p3.mouse.click(600, 120); await p3.keyboard.press('s'); await sleep(500);
    const sh = await p3.evaluate(() => ({ ac: window.__acN, sound: !!window.__app.sound, panel: !!document.querySelector('.snd-ex') }));
    check('shot=1: silent (no AudioContext), sound panel still rendered', sh.ac === 0 && !sh.sound && sh.panel, JSON.stringify(sh));
    await p3.close();
  }
  // ── DR650SE "OEM build (beta)": opt-in part-per-part GLB (?oem=1 / garage toggle); hand-built stays the default ──
  {
    const p4 = await browser.newPage();
    await p4.setViewport({ width: 1400, height: 900 });
    p4.on('console', (m) => { if (['error'].includes(m.type())) logs.push(`[${m.type()}] (oem) ${m.text()}`); });
    p4.on('pageerror', (e) => logs.push(`[pageerror] (oem) ${e.message}`));
    const t4 = Date.now();
    await p4.goto(`${base}?bike=dr650se&oem=1`, { waitUntil: 'load', timeout: 60000 });
    await p4.waitForFunction('window.__ready === true && window.__report?.bike === "dr650se"', { timeout: 120000 });
    const loadMs = Date.now() - t4;
    const E4 = (fn, ...a) => p4.evaluate(fn, ...a);
    await E4(() => window.__app.updateReport());
    const o = await E4(() => {
      const a = window.__app, m = a.model, r = m.rig, rep = window.__report, btn = document.querySelector('#oem-toggle');
      return { oem: !!m.userData?.oem, parts: m.parts.length, tris: rep.triangles, dc: rep.drawCalls, loadMs: m.userData?.load?.ms,
        rig: { crank: !!r.crank, piston: !!r.piston, conrod: !!r.conrod, cams: r.cams.length, iv: r.intakeValves.length, ev: r.exhaustValves.length, steer: !!r.steer, swingarm: !!r.swingarm },
        partNo: m.parts.filter((p) => /^\d{5}-/.test(p.info?.partNo || '')).length,
        toggle: !!btn && btn.classList.contains('show') && btn.classList.contains('on'), internals: m.userData?.internals?.shown };
    });
    check('OEM build: ?bike=dr650se&oem=1 loads the part-per-part GLB', o.oem && o.parts > 500 && o.partNo > 300, `${o.parts} parts (${o.partNo} with an OEM part number), page ${loadMs} ms, GLB build ${o.loadMs} ms`);
    check('OEM build: rig steer / swingarm / crank / piston / conrod / cam / 2+2 valves', o.rig.steer && o.rig.swingarm && o.rig.crank && o.rig.piston && o.rig.conrod && o.rig.cams >= 1 && o.rig.iv === 2 && o.rig.ev === 2, JSON.stringify(o.rig));
    check('OEM build: garage toggle shown and on', o.toggle);
    check('OEM build: garage view within the triangle budget (internals hidden, <= 600k)', o.internals === false && o.tris <= 600000, `${o.tris} triangles, ${o.dc} draw calls, internals shown ${o.internals}`);
    // crank pose drives the piston (TDC -> BDC moves it down by the stroke); x-ray shows the internals
    const pz = await E4(() => {
      const a = window.__app, m = a.model, V = m.rig.piston.position.constructor, at = (deg) => { m.pose({ crankAngle: (deg * Math.PI) / 180 }); m.root.updateMatrixWorld(true); return m.rig.piston.getWorldPosition(new V()); };
      const p0 = at(0), p180 = at(180); a.setXray(true); m.pose({ crankAngle: 0 }); const shown = m.userData.internals.shown; a.updateReport(); const tri = window.__report.triangles; a.setXray(false); m.pose({ crankAngle: 0 });
      return { travel: p0.distanceTo(p180), down: p0.y > p180.y, stroke: m.engineParams.stroke, shown, tri };
    });
    check('OEM build: crank pose moves the piston by the stroke; x-ray shows the internals (<= 1.5M triangles)', pz.down && Math.abs(pz.travel - pz.stroke) < 0.001 && pz.stroke > 0.05 && pz.shown && pz.tri <= 1500000, `piston TDC->BDC ${(pz.travel * 1000).toFixed(1)} mm vs engineParams.stroke ${(pz.stroke * 1000).toFixed(1)} mm, x-ray ${pz.tri} triangles`);
    // M3: complete bike (bodywork / electrical / cables bound with part info), colour schemes, explode by level, cable re-sweep
    const m3 = await E4(() => {
      const a = window.__app, m = a.model, P = (id) => m.partById.get(id);
      const grp = {}; for (const p of m.parts) grp[p.group] = (grp[p.group] || 0) + 1;
      const info = ['fuel_tank_420a', 'seat', 'headlamp_assy', 'tail_lamp', 'battery', 'front_fender_451a'].map((id) => ({ id, ok: !!P(id), pn: P(id)?.info?.partNo || '' }));
      const st = m.userData.schemes, sel = document.querySelector('#oem-scheme');
      const tank = P('fuel_tank_420a')?.object; let mesh = null; tank?.traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
      const col = () => (a.styler?._orig?.get(mesh)?.material || mesh.material).color.getHexString();
      const c0 = col(), s0 = st.current; st.select('2027_gy8'); const cy = col(), infoY = P('fuel_tank_420a').info.colour; const okB = st.select('2027_019'); const cb = col(); st.select(s0);
      // explode by level: at t = 0.3 the bodywork has left, the engine unit has not
      const W = (o) => o.getWorldPosition(new o.position.constructor());
      const eng = m.rig.engine, t0 = W(tank).clone(), e0 = W(eng).clone();
      m.setExplode(0.3); m.root.updateMatrixWorld(true); const t3 = W(tank).distanceTo(t0), e3 = W(eng).distanceTo(e0);
      const cabHid = m.userData.cables && m.parts.filter((p) => p.object.userData?.cable).every((p) => !p.object.parent.visible);
      m.setExplode(1); m.root.updateMatrixWorld(true); const e1 = W(eng).distanceTo(e0);
      m.setExplode(0); m.root.updateMatrixWorld(true);
      // cable re-sweep: full lock moves the throttle / clutch cables with the bar, back at rest restores the CAD route
      const thr = m.parts.find((p) => p.object.userData?.cable && /throttle/.test(p.id))?.object;
      const box = () => { thr.updateMatrixWorld(true); let g = null; thr.traverse((o) => { if (!g && o.isMesh) g = o; }); g.geometry.computeBoundingBox(); return g.geometry.boundingBox.clone().applyMatrix4(g.matrixWorld); };
      const b0 = box(); m.pose({ steer: 0.6 }); m.root.updateMatrixWorld(true); const b1 = box(); m.pose({ steer: 0 }); m.root.updateMatrixWorld(true); const b2 = box();
      const sweep = { moved: b1.getCenter(new b0.min.constructor()).distanceTo(b0.getCenter(new b0.min.constructor())), back: b2.getCenter(new b0.min.constructor()).distanceTo(b0.getCenter(new b0.min.constructor())), stats: m.userData.cables };
      return { grp, info, okB, n: st.list.length, cur: s0, sel: !!sel && sel.classList.contains('show') && sel.options.length === st.list.length, c0, cy, cb, infoY, t3, e3, e1, cabHid, sweep };
    });
    check('OEM build M3: complete bike (bodywork, electrics, cables) with OEM part info', m3.info.every((x) => x.ok && /^\d{5}-/.test(x.pn)) && (m3.grp.bodywork || 0) > 20 && (m3.grp.electrical || 0) > 50, `${JSON.stringify(m3.info.map((x) => `${x.id}:${x.pn}`))} groups ${JSON.stringify(m3.grp)}`);
    check('OEM build M3: colour schemes 1996 -> current as glTF material variants, selector in the garage', m3.n >= 25 && m3.sel && m3.okB && m3.cy !== m3.cb && /GY8/.test(m3.infoY || ''), `${m3.n} schemes, start ${m3.cur} tank #${m3.c0}, 2027 GY8 #${m3.cy}, 2027 019 #${m3.cb}, info "${m3.infoY}"`);
    check('OEM build M3: explode by assembly level (bodywork first, engine last), cables hidden while exploded', m3.t3 > 0.02 && m3.e3 < 1e-4 && m3.e1 > 0.3 && m3.cabHid, `t=0.3 tank ${(m3.t3 * 1000).toFixed(0)} mm, engine ${(m3.e3 * 1000).toFixed(1)} mm; t=1 engine ${(m3.e1 * 1000).toFixed(0)} mm; cables hidden ${m3.cabHid}`);
    check('OEM build M3: cable re-sweep follows the steering and restores at rest', m3.sweep.moved > 0.01 && m3.sweep.back < 1e-4, `throttle cable centre moved ${(m3.sweep.moved * 1000).toFixed(0)} mm at 0.6 rad lock, back ${(m3.sweep.back * 1000).toFixed(2)} mm; ${JSON.stringify(m3.sweep.stats)}`);
    // the toggle switches to the hand-built model and remembers it; reload without ?oem gives the hand-built default
    await p4.click('#oem-toggle');
    await p4.waitForFunction('window.__app.model && !window.__app.model.userData?.oem && window.__report?.bike === "dr650se"', { timeout: 60000 }).catch(() => {});
    const hb = await E4(() => ({ oem: !!window.__app.model.userData?.oem, parts: window.__app.model.parts.length, ls: localStorage.getItem('tg.dr650se.oem'), on: document.querySelector('#oem-toggle')?.classList.contains('on') }));
    check('OEM build: toggle switches back to the hand-built DR650SE (remembered)', !hb.oem && hb.ls === '0' && hb.on === false, JSON.stringify(hb));
    await E4(() => localStorage.removeItem('tg.dr650se.oem'));
    await p4.goto(`${base}?bike=dr650se`, { waitUntil: 'load', timeout: 60000 });
    await p4.waitForFunction('window.__ready === true && window.__report?.bike === "dr650se"', { timeout: 90000 });
    const def = await E4(() => ({ oem: !!window.__app.model.userData?.oem, toggle: document.querySelector('#oem-toggle')?.classList.contains('on') }));
    check('hand-built DR650SE stays the default (no ?oem)', !def.oem && def.toggle === false, JSON.stringify(def));
    await p4.close();
  }
} catch (e) {
  check('test harness', false, String(e?.stack || e));
} finally {
  const errs = logs.filter((l) => l.startsWith('[pageerror]') || l.startsWith('[error]'));
  check('no page/console errors', errs.length === 0, errs.slice(0, 5).join('\n'));
  const warns = logs.filter((l) => l.startsWith('[warn'));
  if (warns.length) console.log(`console warnings (${warns.length}):\n  ${[...new Set(warns)].slice(0, 12).join('\n  ')}`);
  await browser.close();
  await server.close();
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
