// Playtest-r1 fix check in the REAL app (real rAF loop, GPU rendering, real CDP key events):
//   neutral   B1 — rolling 35 km/h in 3rd, Q ×6 (the novice "mash down before a corner"), then hold W 4 s:
//             gear must never read N, the bike must pull again. Plus N at 30 km/h then W → back in a gear.
//   keys      B2 — Ctrl / Alt pressed for real do nothing; Ctrl+D/S/A/W and Alt+D chords are defaultPrevented.
//   pause     N1 — P pauses, P resumes (and Esc / Esc).
//   forest    B3 — rider visibility through the trees, measured in PIXELS: every ~0.15 s of chase camera the
//             frame is rendered off-screen three ways — bike+rider mask, the scene, the scene with the trees'
//             colour switched off (their shadows kept) — and the share of bike/rider pixels the trees change
//             is the occluded share. Done with the view cut ON (what the player sees) and OFF (the r1 state)
//             on the same frame. Lines: 'center' (a decent pad line) and 'wide' (a novice running 2.5 m
//             outside the trail edge, among the trunks); the hairpin (tightest corner) too.
// Playtest-r2 fix check (same harness):
//   board     B1 — entry board up: hold ↑ 2 s rides off (speed > 0, board gone), → steers, Space brakes and stays in Ride;
//             Tab gives the board the keyboard (↓ moves the selection instead of riding).
//   focus     B3 — hold W, click the app-bar volume slider, release W → throttle 0 (not stuck); Tab ×12 never lands on a
//             control; slider focused → W / D still ride, the volume doesn't move.
//   qwertz    N1 — the key LABELLED Y on QWERTZ (code KeyZ, key 'y') toggles exhaust A/B; the one labelled Z doesn't.
//   padA      B2 — virtual pad: hold A 1.5 s at speed → the engine keeps running; engine off → the prompt says "Hold A".
//   node tools/ride-fixcheck.mjs [--bikes all|xr650r,...] [--tests neutral,keys,pause,forest,board,focus,qwertz,padA] [--out build/ride-fixcheck]
// One headless Chrome (acquireChromeSlot + GPU_ARGS), one page per bike. Writes <out>/report.json + JPEGs.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { bikes: 'all', tests: 'neutral,keys,pause,forest', out: 'build/ride-fixcheck', w: '1920', h: '1080' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const ALL = ['xr650r', 'xr650l', 'nx650', 'xt600', 'dr650se'];
const BIKES = opt.bikes === 'all' ? ALL : opt.bikes.split(',');
const TESTS = opt.tests.split(',');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(root, opt.out);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r2 = (x, d = 2) => (x == null || !Number.isFinite(+x) ? x : +(+x).toFixed(d));

function install() {
  window.r2 = (x, d = 2) => (x == null || !Number.isFinite(+x) ? x : +(+x).toFixed(d)); // same rounding in the page
  const r = window.__ride;
  if (!r || !r.phys) return false;
  if (window.__fc && window.__fc.r === r) return true;
  const RT = r.world.getTrack(), t = RT.trail;
  const A = (window.__fc = { r, RT, cutOff: false });
  const W = r.world, setCut = W.setViewCut.bind(W);
  W.setViewCut = (tg, o) => setCut(A.cutOff ? null : tg, o);
  A.at = (s, lat = 0) => { const P = t.sample(s); return { x: P.x + Math.sin(P.heading) * lat, z: P.z + Math.cos(P.heading) * lat, heading: P.heading }; };
  A.place = ({ x, z, heading, speed = 0, gear = null }) => {
    const p = r.phys, eng = r.engine;
    r._placeBike({ position: p.pos.clone().set(x, W.height(x, z), z), heading, speed }, 'scenario');
    if (gear) { p.setGear(gear); const om = p.ratioFor(gear) * p.rear.omega; eng.omega = Math.max(om, eng.omega); eng.rpm = (eng.omega * 30) / Math.PI; r._autoFirst = false; }
    if (!eng.running && !eng.starting) eng.start();
    r.cam?.snap?.();
  };
  const q = {};
  A.sense = (look = 6, lat = 0) => {
    const p = r.phys; const h = t.nearest(p.pos.x, p.pos.z, q);
    const s = h ? q.s : t.nearestGlobal(p.pos.x, p.pos.z).s, d = h ? q.d : 99;
    const L = Math.max(6, look + Math.abs(p.speed) * 0.7);
    const P = t.sample(s + L), lx = P.x + Math.sin(P.heading) * lat, lz = P.z + Math.cos(P.heading) * lat;
    const want = Math.atan2(-(lz - p.pos.z), lx - p.pos.x);
    let err = want - p.yaw; err = Math.atan2(Math.sin(err), Math.cos(err));
    return { s, d, hw: t.at(RT.hw, s), err, v: p.speed, gear: p.gear, rpm: r.engine.rpm, red: r.engine.redlineRpm, k: t.sample(s + 20).kappa, paused: r.paused, menu: r.menu?.open ? r.menu.kind : null, running: r.engine.running };
  };
  // virtual standard pad
  A.pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), connected: false, mapping: 'standard', id: 'virtual pad', index: 0, timestamp: 0 };
  const realGet = navigator.getGamepads?.bind(navigator);
  navigator.getGamepads = () => (A.pad.connected ? [A.pad] : realGet ? realGet() : []);
  A.setPad = (o) => {
    A.pad.connected = true; A.pad.timestamp = performance.now();
    if (o.sx != null) A.pad.axes[0] = o.sx;
    if (o.rt != null) A.pad.buttons[7] = { pressed: o.rt > 0.1, value: o.rt };
    if (o.lt != null) A.pad.buttons[6] = { pressed: o.lt > 0.1, value: o.lt };
    if (o.rb != null) A.pad.buttons[5] = { pressed: !!o.rb, value: o.rb ? 1 : 0 };
    if (o.a != null) A.pad.buttons[0] = { pressed: !!o.a, value: o.a ? 1 : 0 };
  };
  A.padOff = () => { A.pad.connected = false; };
  // ── pixel occlusion of the bike + rider by the trees ──
  A.occl = null;
  A.measure = () => {
    const v = r.viewer, R = v.renderer, scene = v.scene, cam = v.camera;
    if (!W.treeMat) return null;
    const w = Math.round(R.domElement.width / 3), h = Math.round(R.domElement.height / 3);
    if (!A._rt || A._rt.width !== w) {
      const Ctor = A._RTCtor;
      A._rt = new Ctor(w, h);
      A._px = [new Uint8Array(w * h * 4), new Uint8Array(w * h * 4), new Uint8Array(w * h * 4), new Uint8Array(w * h * 4)];
    }
    const rt = A._rt, px = A._px;
    const prevRT = R.getRenderTarget(), prevAuto = R.shadowMap.autoUpdate;
    const render = (i) => { R.setRenderTarget(rt); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, w, h, px[i]); };
    // mask: only the bike + rider (layer 7), white on black
    const mark = [];
    const tag = (o) => o?.traverse?.((m) => { if (m.isMesh || m.isSkinnedMesh) { mark.push([m, m.layers.mask]); m.layers.enable(7); } });
    tag(r.model.root); tag(r.rider?.group);
    const bg = scene.background, fog = scene.fog, ov = scene.overrideMaterial, cl = cam.layers.mask;
    const cc = R.getClearColor(A._cc || (A._cc = scene.fog?.color?.clone?.() || r.world.treeMat.color.clone())).clone(), ca = R.getClearAlpha();
    scene.background = null; scene.fog = null; scene.overrideMaterial = A._white; cam.layers.set(7); R.setClearColor(0x000000, 1);
    render(0);
    scene.background = bg; scene.fog = fog; scene.overrideMaterial = ov; cam.layers.mask = cl; R.setClearColor(cc, ca);
    for (const [m, l] of mark) m.layers.mask = l;
    R.shadowMap.autoUpdate = true;
    const cutOn = !A.cutOff && W.viewCut;
    render(1);                                   // what the player sees
    const U = W._cutU.uCutP.value, w0 = U.w;
    U.w = 0; render(2); U.w = w0;                // the r1 state: no view cut
    const tm = W.treeMat; tm.colorWrite = false; tm.depthWrite = false;
    render(3);                                   // no trees (shadows kept)
    tm.colorWrite = true; tm.depthWrite = true;
    R.setRenderTarget(prevRT); R.shadowMap.autoUpdate = prevAuto;
    let n = 0, oOn = 0, oOff = 0;
    const M = px[0], S = px[1], X = px[2], B = px[3];
    for (let i = 0; i < w * h; i++) {
      const j = i * 4;
      if (M[j] < 128) continue;
      n++;
      if (Math.abs(S[j] - B[j]) + Math.abs(S[j + 1] - B[j + 1]) + Math.abs(S[j + 2] - B[j + 2]) > 30) oOn++;
      if (Math.abs(X[j] - B[j]) + Math.abs(X[j + 1] - B[j + 1]) + Math.abs(X[j + 2] - B[j + 2]) > 30) oOff++;
    }
    return { n, on: n ? oOn / n : 0, off: n ? oOff / n : 0, cutOn };
  };
  return true;
}

const report = { date: new Date().toISOString(), opt, bikes: {} };
const save = () => fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
const releaseSlot = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', `--window-size=${opt.w},${opt.h}`] });

class Keys {
  constructor(page) { this.page = page; this.held = new Set(); }
  async set(k, on) { if (on && !this.held.has(k)) { this.held.add(k); await this.page.keyboard.down(k); } else if (!on && this.held.has(k)) { this.held.delete(k); await this.page.keyboard.up(k); } }
  async tap(k, ms = 60) { await this.page.keyboard.down(k); await sleep(ms); await this.page.keyboard.up(k); }
  async none() { for (const k of [...this.held]) await this.set(k, false); }
}

try {
  for (const bike of BIKES) {
    const page = await browser.newPage();
    await page.setViewport({ width: +opt.w, height: +opt.h });
    const errs = [];
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text().slice(0, 300)}`); });
    await page.goto(`${base}?bike=${bike}&mode=ride`, { waitUntil: 'load', timeout: 90000 });
    if (!report.gpu) report.gpu = await assertGpu(page);
    await page.waitForFunction('window.__ready === true && window.__ride && window.__ride.active', { timeout: 90000 });
    await sleep(800);
    const E = (fn, a) => page.evaluate(fn, a);
    if (await E(() => !!window.__ride.menu?.open)) { await page.keyboard.press('Enter'); await sleep(600); }
    await E(() => { const r = window.__ride; if (r.menu?.open) r.startMode('free'); });
    await E(install);
    // render-target class + mask material from the app's own three instance (no second copy in the page)
    const okRT = await E(() => {
      const A = window.__fc, r = A.r;
      A._RTCtor = r.world.sun?.shadow?.map?.constructor || null; // a WebGLRenderTarget
      const Std = r.world.treeMat.constructor;                    // MeshStandardMaterial
      A._white = new Std({ roughness: 1, metalness: 0, envMapIntensity: 0 });
      A._white.color.setRGB(0, 0, 0); A._white.emissive.setRGB(1, 1, 1);
      return !!A._RTCtor;
    });
    if (!okRT) console.log(bike, 'no render-target class found: forest pixel test skipped');
    const K = new Keys(page);
    const dir = path.join(OUT, bike); fs.mkdirSync(dir, { recursive: true });
    const shot = async (name) => { const f = path.join(dir, `${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 72 }); return path.relative(root, f); };
    const R = (report.bikes[bike] = {});
    for (const test of TESTS) {
      const res = {};
      try {
        await E(() => { const r = window.__ride; if (r.menu?.open) r.startMode('free'); if (r.cam.mode !== 'chase') r.cam.setMode('chase'); window.__fc.cutOff = false; });
        if (test === 'neutral') {
          const s0 = await E(() => { const A = window.__fc, st = A.RT.start || A.r.track.start; return A.RT.trail.nearest(st.position.x, st.position.z, {}).s; });
          await E((s) => window.__fc.place({ ...window.__fc.at(s + 60), speed: 35 / 3.6, gear: 3 }), s0);
          await sleep(300);
          for (let i = 0; i < 6; i++) await K.tap('KeyQ', 40);
          const a = await E(() => window.__fc.sense());
          await K.set('KeyW', true);
          const seq = []; let minGear = 9;
          for (let i = 0; i < 16; i++) { await sleep(250); const S = await E(() => window.__fc.sense()); seq.push([S.gear, r2(S.v * 3.6, 0), Math.round(S.rpm)]); minGear = Math.min(minGear, S.gear); if (i === 4) res.shot = await shot('neutral-q6-w'); }
          await K.none();
          res.afterQx6 = { gear: a.gear, kmh: r2(a.v * 3.6, 1) };
          res.holdW = seq; res.everNeutral = minGear === 0 || a.gear === 0;
          res.kmhGain4s = r2(seq[seq.length - 1][1] - a.v * 3.6, 1);
          // N pressed rolling, then throttle → engages a gear that fits the speed
          await E((s) => window.__fc.place({ ...window.__fc.at(s + 60), speed: 30 / 3.6, gear: 2 }), s0);
          await sleep(300);
          await K.tap('KeyN');
          const n0 = await E(() => window.__fc.sense());
          await K.set('KeyW', true); await sleep(900);
          const n1 = await E(() => window.__fc.sense());
          await sleep(1500);
          const n2 = await E(() => window.__fc.sense());
          await K.none();
          res.neutralThenW = { afterN: n0.gear, after0_9s: n1.gear, kmh0: r2(n0.v * 3.6, 1), kmh2_4s: r2(n2.v * 3.6, 1), gear2_4s: n2.gear };
          res.pass = !res.everNeutral && res.kmhGain4s > 0 && n0.gear === 0 && n1.gear > 0 && n2.v > n0.v;
        } else if (test === 'keys') {
          const s0 = await E(() => { const A = window.__fc, st = A.RT.start || A.r.track.start; return A.RT.trail.nearest(st.position.x, st.position.z, {}).s; });
          await E((s) => window.__fc.place({ ...window.__fc.at(s + 60), speed: 30 / 3.6, gear: 3 }), s0);
          await sleep(300);
          const g0 = await E(() => window.__ride.phys.gear);
          await K.tap('Control', 80); await sleep(150);
          const g1 = await E(() => window.__ride.phys.gear);
          await K.tap('Alt', 80); await sleep(100);
          const cl = await E(() => window.__ride.input.state.clutch);
          res.realCtrlTap = { gearBefore: g0, gearAfter: g1 };
          res.realAltClutch = cl;
          res.chords = await E(() => {
            const out = {};
            for (const [code, mod] of [['KeyD', 'ctrlKey'], ['KeyS', 'ctrlKey'], ['KeyW', 'ctrlKey'], ['KeyA', 'ctrlKey'], ['KeyD', 'altKey']]) {
              const ev = new KeyboardEvent('keydown', { code, key: code.slice(3).toLowerCase(), [mod]: true, bubbles: true, cancelable: true });
              document.body.dispatchEvent(ev);
              document.body.dispatchEvent(new KeyboardEvent('keyup', { code, key: code.slice(3).toLowerCase(), [mod]: true, bubbles: true, cancelable: true }));
              out[`${mod === 'ctrlKey' ? 'Ctrl' : 'Alt'}+${code.slice(3)}`] = ev.defaultPrevented ? 'prevented' : 'NOT prevented';
            }
            return out;
          });
          res.help = await E(() => document.body.innerText.includes('Ctrl') ? 'mentions Ctrl' : 'no Ctrl');
          res.pass = g1 === g0 && cl === 0 && Object.values(res.chords).every((x) => x === 'prevented');
        } else if (test === 'pause') {
          const tp = async (k) => { await K.tap(k); await sleep(300); return E(() => window.__ride.paused); };
          res.P = [await tp('KeyP'), await tp('KeyP')];
          res.Esc = [await tp('Escape'), await tp('Escape')];
          res.PthenEsc = [await tp('KeyP'), await tp('Escape')];
          if (await E(() => window.__ride.paused)) await tp('Escape');
          res.pass = res.P[0] && !res.P[1] && res.Esc[0] && !res.Esc[1] && res.PthenEsc[0] && !res.PthenEsc[1];
        } else if (test === 'perf') {
          // cost of the view cut: the same forest frame rendered 2×60 times (cut on / off interleaved), gl.finish()
          const sec = await E(() => { const S = window.__fc.RT.sections.find((x) => x.id === 'forest'); return S ? { s0: S.s0 } : null; });
          await E((s) => { const A = window.__fc; A.place({ ...A.at(s + 40, 2.5), speed: 0, gear: null }); }, sec.s0);
          await sleep(1500);
          res.ms = await E(() => {
            const A = window.__fc, r = A.r, R = r.viewer.renderer, gl = R.getContext(), U = r.world._cutU.uCutP.value;

            const on = [], off = [];
            const w0 = U.w;
            for (let i = 0; i < 120; i++) {
              const cut = i % 2 === 0; U.w = cut ? 1 : 0;
              gl.finish();
              const t0 = performance.now(); R.render(r.viewer.scene, r.viewer.camera); gl.finish();
              (cut ? on : off).push(performance.now() - t0);
            }
            U.w = w0;
            const med = (a) => { a.sort((x, y) => x - y); return +a[a.length >> 1].toFixed(2); };
            return { cutOn: med(on), cutOff: med(off), viewCut: r.world.viewCut };
          });
          res.pass = res.ms.cutOn <= res.ms.cutOff * 1.1 + 0.3;
        } else if (test === 'board') {
          const st = () => E(() => { const r = window.__ride, m = r.menu; return { inRide: !!r.active, appMode: window.__app?.state?.mode, menu: m?.open ? m.kind : null, sel: m?._sel ?? null, kmh: r2(r.phys.speed * 3.6, 1), thr: r2(r.input.state.throttle), steer: r2(r.input.state.steer), rb: r2(r.input.state.rearBrake) }; });
          const board = async () => { await E(() => { const r = window.__ride; r.startMode('free'); r.menu.showMain({ last: 'free' }); }); await sleep(600); };
          await board();
          res.atBoard = await st();
          await K.set('ArrowUp', true); await sleep(2000);
          res.afterUp2s = await st();
          await K.set('ArrowRight', true); await sleep(600);
          res.afterRight = await st();
          await K.none(); await K.set('Space', true); await sleep(400);
          res.duringSpace = await st();
          await K.none(); await sleep(400);
          res.afterSpace = await st();
          await board();
          await K.tap('Tab'); await K.tap('ArrowDown'); await sleep(200);
          res.tabThenDown = await st();
          res.shot = await shot('board-tab-down');
          await K.tap('Escape'); await sleep(300);
          res.pass = res.atBoard.menu === 'entry' && res.afterUp2s.menu === null && res.afterUp2s.kmh > 15 && res.afterRight.steer > 0.5
            && res.duringSpace.rb > 0.5 && res.afterSpace.inRide && res.afterSpace.appMode === 'ride' && res.tabThenDown.menu === 'entry' && res.tabThenDown.sel === 1 && res.tabThenDown.kmh < 1;
        } else if (test === 'focus') {
          const s0 = await E(() => { const A = window.__fc, st = A.RT.start || A.r.track.start; return A.RT.trail.nearest(st.position.x, st.position.z, {}).s; });
          await E((s) => window.__fc.place({ ...window.__fc.at(s + 60), speed: 40 / 3.6, gear: 3 }), s0);
          await sleep(300);
          // the app bar auto-hides while riding: move the mouse up to it first (as a player does)
          await page.mouse.move(900, 300); await sleep(80); await page.mouse.move(1800, 30, { steps: 8 }); await sleep(500);
          const box = await E(() => { const r = document.querySelector('#vol')?.getBoundingClientRect(); return r && r.width > 10 ? { x: r.x + r.width * 0.6, y: r.y + r.height / 2 } : null; });
          res.slider = box;
          await K.set('KeyW', true); await sleep(600);
          if (box) { await page.mouse.click(box.x, box.y); await sleep(100); }
          await K.set('KeyW', false); await sleep(700);
          res.afterRelease = await E(() => ({ thr: r2(window.__ride.input.state.throttle), wHeld: window.__ride.input.down.has('KeyW'), focus: document.activeElement?.tagName }));
          await E(() => document.activeElement?.blur?.());
          for (let i = 0; i < 12; i++) { await K.tap('Tab', 30); await sleep(40); }
          res.afterTab12 = await E(() => document.activeElement?.tagName || null);
          // force the slider focus (a click mid-drag), then ride with W / D
          const vol0 = await E(() => { const v = document.querySelector('#vol'); v?.focus(); return v ? v.value : null; });
          await K.set('KeyW', true); await K.set('KeyD', true); await sleep(800);
          res.sliderFocused = await E(() => ({ thr: r2(window.__ride.input.state.throttle), steer: r2(window.__ride.input.state.steer), focus: document.activeElement?.tagName }));
          await K.none(); await K.tap('ArrowLeft'); await sleep(100);
          res.volume = { before: vol0, after: await E(() => document.querySelector('#vol')?.value ?? null) };
          res.pass = !!box && box.y > 0 && res.afterRelease.thr === 0 && !res.afterRelease.wHeld && res.afterTab12 !== 'INPUT' && res.afterTab12 !== 'BUTTON'
            && res.sliderFocused.thr > 0.9 && res.sliderFocused.steer > 0.5 && res.volume.before === res.volume.after;
        } else if (test === 'qwertz') {
          const cdp = await page.target().createCDPSession();
          const press = async (code, key, vk) => { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, text: key, unmodifiedText: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await sleep(60); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await sleep(250); };
          const ab = () => E(() => window.__ride.sound?.abState?.()?.active ?? null);
          const a0 = await ab(); await press('KeyZ', 'y', 89); const a1 = await ab(); await press('KeyY', 'z', 90); const a2 = await ab(); await press('KeyY', 'y', 89); const a3 = await ab();
          await cdp.detach();
          res.ab = { before: a0, qwertzLabelledY: a1, qwertzLabelledZ: a2, qwertyY: a3 };
          res.pass = a0 != null && a1 !== a0 && a2 === a1 && a3 !== a2;
          if (a0 == null) res.note = 'no SoundHub A/B in this page';
        } else if (test === 'padA') {
          const s0 = await E(() => { const A = window.__fc, st = A.RT.start || A.r.track.start; return A.RT.trail.nearest(st.position.x, st.position.z, {}).s; });
          await E((s) => window.__fc.place({ ...window.__fc.at(s + 60), speed: 70 / 3.6, gear: 3 }), s0);
          await E(() => window.__fc.setPad({ rt: 0.6 })); await sleep(500);
          await E(() => window.__fc.setPad({ a: 1 })); await sleep(1500);
          res.holdAAtSpeed = await E(() => ({ running: window.__ride.engine.running, kmh: r2(window.__ride.phys.speed * 3.6, 1) }));
          await E(() => window.__fc.setPad({ a: 0, rt: 0, lt: 1 })); await sleep(2500);
          await E(() => window.__fc.setPad({ lt: 0 }));
          await E(() => { const r = window.__ride; r.phys.vel.set(0, 0, 0); for (const w of r.phys.wheels) w.omega = 0; });
          await sleep(300);
          await E(() => window.__fc.setPad({ a: 1 })); await sleep(900); await E(() => window.__fc.setPad({ a: 0 })); await sleep(600);
          res.holdAStopped = await E(() => ({ running: window.__ride.engine.running, prompt: document.querySelector('.thg-hud')?.innerText?.match(/(Hold A|Press Enter)[^\n]*/)?.[0] || null }));
          res.shot = await shot('padA-engine-off');
          await E(() => window.__fc.setPad({ a: 1 })); await sleep(900); await E(() => window.__fc.setPad({ a: 0 })); await sleep(1500);
          res.restarted = await E(() => window.__ride.engine.running || window.__ride.engine.starting);
          await E(() => window.__fc.padOff());
          res.pass = res.holdAAtSpeed.running && res.holdAAtSpeed.kmh > 20 && !res.holdAStopped.running && /Hold A/.test(res.holdAStopped.prompt || '') && res.restarted;
        } else if (test === 'forest') {
          // lines: centre (pad), wide (2.5 m outside the edge, alternating sides per bike), hairpin
          const sec = await E(() => { const S = window.__fc.RT.sections.find((x) => x.id === 'forest'); return S ? { s0: S.s0, s1: S.s1 } : null; });
          const hp = await E(() => { const A = window.__fc, t = A.RT.trail; let best = null; for (let s = 0; s < t.length; s += 2) { let k = 0; for (let u = 0; u <= 10; u++) k += t.sample(s + u).kappa; k = Math.abs(k / 11); if (!best || k > best.k) best = { s, k }; } return best; });
          res.section = sec; res.hairpin = hp && { s: hp.s, R: r2(1 / hp.k, 1) };
          const runs = [];
          if (sec) runs.push({ tag: 'forest-center', s0: sec.s0 - 12, s1: sec.s1 + 5, lat: 0, kmh: 35, maxS: 30 });
          if (sec) runs.push({ tag: 'forest-wide', s0: sec.s0 - 12, s1: sec.s1 + 5, lat: 'wide', kmh: 30, maxS: 30 });
          if (hp) runs.push({ tag: 'hairpin', s0: hp.s - 45, s1: hp.s + 35, lat: 0, kmh: 45, maxS: 14 });
          for (const run of runs) {
            await E((o) => { const A = window.__fc; A.place({ ...A.at(o.s0), speed: o.kmh / 3.6, gear: 2 }); }, run);
            await sleep(400);
            const samples = []; let si = 0;
            const t0 = Date.now(); let lastM = 0;
            while ((Date.now() - t0) / 1000 < run.maxS) {
              let lat = 0;
              if (run.lat === 'wide') { const S0 = await E(() => window.__fc.sense()); lat = (S0.hw + 2.5) * ((Math.floor(S0.s / 40) % 2) ? 1 : -1); }
              const S = await E((l) => window.__fc.sense(6, l), lat);
              if (S.menu) { await E(() => window.__ride.startMode?.('free')); }
              const x = Math.max(-1, Math.min(1, -S.err * 2.2));
              const tooFast = S.v > (run.tag === 'hairpin' ? 9 : 11) && Math.abs(S.k) > 1 / 30;
              await E((o) => window.__fc.setPad(o), { sx: x, rt: tooFast ? 0 : S.v < 12 ? 0.8 : 0.4, lt: tooFast ? 0.5 : 0, rb: 0 });
              if (S.rpm > S.red * 0.85 && S.gear < 3) { await E(() => window.__fc.setPad({ rb: 1 })); await sleep(50); await E(() => window.__fc.setPad({ rb: 0 })); }
              if (Date.now() - lastM > 150) {
                lastM = Date.now();
                const m = await E(() => window.__fc.measure());
                if (m && m.n > 30) {
                  samples.push([r2(m.on, 3), r2(m.off, 3), m.n]);
                  if (m.off > 0.5 && si < 3) {
                    // the same moment, r1 (cut off) vs now (cut on)
                    await E(() => { window.__fc.cutOff = true; }); await sleep(40);
                    const a = await shot(`${run.tag}-${si}-r1-nocut`);
                    await E(() => { window.__fc.cutOff = false; }); await sleep(40);
                    const b = await shot(`${run.tag}-${si}-fixed`);
                    (res.shots ||= []).push([a, b, r2(m.off, 2), r2(m.on, 2)]); si++;
                  }
                }
              }
              if (S.s > run.s1 || S.s < run.s0 - 30) break;
              await sleep(25);
            }
            await E(() => { window.__fc.setPad({ sx: 0, rt: 0, lt: 0 }); window.__fc.padOff(); });
            const n = samples.length;
            const frac = (k, thr) => (n ? r2((100 * samples.filter((x) => x[k] > thr).length) / n, 1) : null);
            const mean = (k) => (n ? r2((100 * samples.reduce((m, x) => m + x[k], 0)) / n, 1) : null);
            res[run.tag] = { samples: n, cutOn: { meanOccPct: mean(0), framesOver30Pct: frac(0, 0.3), framesOver60Pct: frac(0, 0.6), max: n ? r2(Math.max(...samples.map((x) => x[0])), 2) : null },
              r1NoCut: { meanOccPct: mean(1), framesOver30Pct: frac(1, 0.3), framesOver60Pct: frac(1, 0.6), max: n ? r2(Math.max(...samples.map((x) => x[1])), 2) : null } };
          }
          res.pass = ['forest-center', 'forest-wide', 'hairpin'].every((k) => !res[k] || res[k].cutOn.framesOver60Pct === 0);
        }
      } catch (e) {
        res.error = String(e?.stack || e).slice(0, 600);
        try { await K.none(); } catch { /* */ }
      }
      R[test] = res;
      console.log(bike, test, JSON.stringify(res).slice(0, 700));
      save();
    }
    R.pageErrors = errs.slice(0, 20);
    await page.close();
    save();
  }
} finally {
  save();
  await browser.close().catch(() => {});
  await server.close().catch(() => {});
  releaseSlot();
}
process.exit(0);
