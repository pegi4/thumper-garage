// Rolling-road ("In gear") test: drives the garage engine panel like a user, per bike, in headless Chrome (GPU).
//
//   node tools/dyno-test.mjs [--bikes xr650r,dr650se] [--out build/dyno]
//
// Per bike: start the engine (S) → hold Z (clutch) → ↓ into 1st → Space (full throttle) → let Z go → shift
// 1→2→3→4→5 at the redline (↑; 1→2, 3→4, 4→5 clutchless with the throttle-cut, 2→3 with the clutch and a roll-off)
// and checks: the rpm drop on each up-shift matches the ratio step, road speed rises gear after gear, the 3D rear
// and front wheels turn at road speed (rig rotation = ∫ v/r dt), a 'shift' sfx fired on every shift (SoundHub
// wrapped), SoundHub.update got gear/clutch/speed, the engaged gear glows in x-ray, slow motion slows the wheels,
// the A/B exhaust toggle works in gear, engine braking with the throttle shut, neutral via the panel button
// (sfx 'neutral') + coast-down, ↓ from neutral at speed refused when 1st would over-rev, a gear button at a
// standstill latching the clutch in (mouse users: no instant stall), a stall when the clutch is let out in 3rd at a
// standstill (with the hint), the starter interlock in gear, a held ↑ (key auto-repeat) = one shift, no console errors. Screenshots + results.json → --out (default build/dyno/).
// Uses tools/chrome-lock.mjs (max 2 Chromes on fado, GPU only).
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const args = process.argv.slice(2);
const opt = { out: 'build/dyno', bikes: 'xr650r,xr650l,xt600,dr650se,nx650', w: 1500, h: 920 };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const BIKES = opt.bikes.split(',').filter(Boolean);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(root, opt.out);
fs.mkdirSync(OUT, { recursive: true });

const results = [];
let failed = 0;
function check(bike, name, ok, detail = '', soft = false) {
  results.push({ bike, name, ok: !!ok, soft, detail });
  if (!ok && !soft) failed++;
  console.log(`${ok ? 'PASS' : soft ? 'WARN' : 'FAIL'}  [${bike}] ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const releaseSlot = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
// no --autoplay-policy flag: the audio unlocks from the real (trusted) key press that starts the engine
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...GPU_ARGS] });

try {
  {
    const probe = await browser.newPage();
    console.log('[gpu]', await assertGpu(probe));
    await probe.close();
  }
  for (const bike of BIKES) {
    const page = await browser.newPage();
    await page.setViewport({ width: +opt.w, height: +opt.h });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console.error] ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
    const E = (fn, ...a) => page.evaluate(fn, ...a);
    const until = (expr, timeout = 10000) => page.waitForFunction(expr, { timeout, polling: 30 }).then(() => true, () => false);
    const shot = async (label) => { const f = path.join(OUT, `${bike}-${label}.png`); await page.screenshot({ path: f }); return f; };
    const snap = () => E(() => {
      const a = window.__app, e = a.engine, d = e.dyno, c = a.sound?.controls || {};
      return {
        rpm: e.sim.rpm, running: e.sim.running, stalled: !!e.sim.stalled, gear: d.gear, kmh: d.kmh, v: d.v, lever: e.lever, eng: d.engagement, locked: d.locked,
        wheelR: e.wheelR, wheelF: e.wheelF, rigR: a.model.rig.rearWheel?.rotation.z, rigF: a.model.rig.frontWheel?.rotation.z,
        sGear: c.gear, sClutch: c.clutch, sSpeed: c.speed, sRunning: c.running, sfx: (window.__sfx || []).slice(), stats: { ...e.dynoStats, hints: e.dynoStats.hints.slice() },
        glow: e.highlight.overlays.length, timeScale: e.timeScale,
      };
    });
    try {
      // fresh state: no remembered rider load; left side (chain side), x-ray on
      await page.goto(`${base}?bike=${bike}&view=left&xray=1`, { waitUntil: 'load', timeout: 60000 });
      await E(() => { try { localStorage.removeItem('tg.dynoLoad'); } catch { /* */ } });
      await until('window.__ready === true', 60000);
      await sleep(400);
      if (await E(() => window.__app.viewer.turntable)) await page.keyboard.press('t');
      const p = await E(() => { const d = window.__app.engine.dyno; return { ratios: d.p.ratios, primary: d.p.primary, final: d.p.final, rR: d.p.rR, rF: d.p.rF, gears: d.p.gears, redline: window.__app.engine._redline, limiter: window.__app.engine._limiterRpm, idle: window.__app.engine._idle, gear: d.gear }; });
      check(bike, 'default is neutral', p.gear === 0, `${p.gears} gears ${p.ratios.join('/')}, primary ${p.primary}, final ${p.final.toFixed(3)}, rR ${p.rR.toFixed(3)} m`);
      check(bike, 'gear selector shows 1 N 2 3 4 5', (await E(() => [...document.querySelectorAll('.gear-seg')].map((b) => b.textContent).join(' '))) === ['1', 'N', ...p.ratios.slice(1).map((_, i) => String(i + 2))].join(' '));

      // ── start (trusted key press = audio unlock) ──
      await page.keyboard.press('s');
      let ok = await until('window.__app.engine.sim.running === true', 9000);
      if (!ok) { await page.keyboard.press('s'); ok = await until('window.__app.engine.sim.running === true', 9000); }
      check(bike, 'engine starts', ok);
      await until('window.__app.soundUnlocked === true', 5000);
      await E(() => {
        window.__sfx = [];
        const h = window.__app.sound;
        if (h && !h.__dynoWrapped) { const o = h.sfx.bind(h); h.sfx = (n, s) => { window.__sfx.push(n); return o(n, s); }; h.__dynoWrapped = true; }
      });
      await sleep(1800); // settle at idle

      // ── 1st: clutch in, ↓, throttle, clutch out ──
      await page.keyboard.down('z');
      await sleep(150);
      await page.keyboard.press('ArrowDown');
      check(bike, '↓ from neutral selects 1st', (await snap()).gear === 1);
      await page.keyboard.down('Space');
      await sleep(250);
      await page.keyboard.up('z');
      const s1 = await snap();
      const w0 = s1.rigR;
      const shiftsAt = [];
      for (let g = 1; g < p.gears; g++) {
        const target = p.redline - 250;
        const reached = await until(`window.__app.engine.sim.rpm > ${target} && window.__app.engine.dyno.gear === ${g} && window.__app.engine.dyno.locked`, 20000);
        if (!reached) { check(bike, `reach ${target} rpm in gear ${g}`, false, JSON.stringify(await snap())); break; }
        if (g === 3) {
          await shot('3rd-xray');
          await E(() => window.__app.setView('engine')); await sleep(900);
          await shot('3rd-xray-engine-closeup');
          await E(() => window.__app.setView('left'));
        }
        const before = await snap();
        if (g === 2) { // clutch shift: roll off, clutch, ↑, clutch out, back on the gas
          await page.keyboard.up('Space');
          await page.keyboard.down('z');
          await sleep(90);
          await page.keyboard.press('ArrowUp');
          await sleep(60);
          await page.keyboard.up('z');
          await page.keyboard.down('Space');
        } else await page.keyboard.press('ArrowUp'); // clutchless, throttle pinned (shift cut)
        await until(`window.__app.engine.dyno.shiftLog.length >= ${g + 1}`, 4000);
        shiftsAt.push(before);
      }
      // let 5th pull for a moment
      await sleep(1500);
      const s5 = await snap();
      await shot('5th');
      const log = await E(() => window.__app.engine.dyno.shiftLog.map((e) => ({ from: e.from, to: e.to, kind: e.kind, rpmBefore: e.rpmBefore, rpmAfter: e.rpmAfter, vBefore: e.vBefore, vAfter: e.vAfter, t: e.t })));
      check(bike, 'reached top gear', s5.gear === p.gears, `gear ${s5.gear}, ${s5.kmh.toFixed(1)} km/h @ ${s5.rpm.toFixed(0)} rpm`);
      const ups = log.filter((e) => e.from > 0 && e.to === e.from + 1);
      check(bike, `${p.gears - 1} up-shifts logged`, ups.length === p.gears - 1, ups.map((e) => `${e.from}→${e.to} ${e.kind}`).join(', '));
      for (const e of ups) {
        const step = p.ratios[e.to - 1] / p.ratios[e.from - 1];
        const drop = e.rpmAfter / e.rpmBefore;
        const exp = e.rpmBefore * step * (e.vAfter / Math.max(0.1, e.vBefore));
        const err = Math.abs(e.rpmAfter - exp) / exp;
        // clutchless: the dogs snap the rpm onto the new ratio within ~80 ms (raw drop ≈ ratio step); with the clutch it
        // slips back in over the friction zone while the bike keeps pulling, so only the speed-corrected rpm is compared
        check(bike, `${e.from}→${e.to} rpm drop matches the ratio step`, err < 0.05 && (e.kind === 'clutch' || Math.abs(drop - step) < 0.09),
          `${e.rpmBefore.toFixed(0)}→${e.rpmAfter.toFixed(0)} rpm (×${drop.toFixed(3)} vs ratio ×${step.toFixed(3)}; speed-corrected ${exp.toFixed(0)}, err ${(err * 100).toFixed(1)} %) ${(e.vBefore * 3.6).toFixed(1)}→${(e.vAfter * 3.6).toFixed(1)} km/h, ${e.kind}, settled in ${(e.t * 1000).toFixed(0)} ms`);
      }
      const speeds = ups.map((e) => e.vAfter);
      check(bike, 'road speed rises gear after gear', speeds.every((v, i) => i === 0 || v > speeds[i - 1]) && s5.v > speeds[speeds.length - 1] * 0.98, speeds.map((v) => (v * 3.6).toFixed(0)).join(' → ') + ` → ${s5.kmh.toFixed(0)} km/h`);
      const dW = s5.rigR - w0;
      check(bike, 'rear wheel rotates forward (pose = engine wheel angle)', dW < -2 * Math.PI * 5 && Math.abs(s5.rigR - s5.wheelR) < 1e-6, `Δ ${(dW / (2 * Math.PI)).toFixed(1)} turns`);
      check(bike, 'front wheel rotates too (on its roller)', s5.rigF < -2 * Math.PI * 3, `${(s5.rigF / (2 * Math.PI)).toFixed(1)} turns`);
      const nShift = s5.sfx.filter((n) => n === 'shift').length;
      check(bike, 'shift sfx fired on every shift', nShift >= p.gears && s5.stats.shift >= p.gears, `sfx log: ${s5.sfx.join(',')}`);
      check(bike, 'SoundHub gets gear / clutch / speed', s5.sGear === p.gears && s5.sClutch > 0.95 && Math.abs(s5.sSpeed - s5.v) < 2 && s5.sRunning === 1, `gear ${s5.sGear} clutch ${s5.sClutch?.toFixed(2)} speed ${s5.sSpeed?.toFixed(1)} m/s`);
      check(bike, 'engaged gear pair glows in x-ray', s5.glow > 0, `${s5.glow} overlay meshes`, true);

      // ── slow motion: wheels slow down with the crank (sim stays real time) ──
      await page.keyboard.press(','); await page.keyboard.press(',');
      const sm0 = await snap(); const t0 = Date.now();
      await sleep(1000);
      const sm1 = await snap(); const dt = (Date.now() - t0) / 1000;
      const expW = -((sm0.v + sm1.v) / 2 / p.rR) * dt * sm1.timeScale;
      const gotW = sm1.wheelR - sm0.wheelR;
      check(bike, 'slow motion 1/10 slows the wheels', sm1.timeScale === 0.1 && Math.abs(gotW - expW) < Math.abs(expW) * 0.35 + 0.05, `Δ ${gotW.toFixed(2)} rad vs ${expW.toFixed(2)} expected at ×${sm1.timeScale}`);
      await page.keyboard.press('.'); await page.keyboard.press('.');

      // ── A/B exhaust in gear ──
      const ab0 = await E(() => window.__app.sound?.abState?.().active);
      await page.keyboard.press('a'); await sleep(250);
      const ab1 = await E(() => ({ active: window.__app.sound?.abState?.().active, gear: window.__app.sound?.controls?.gear, running: window.__app.engine.sim.running }));
      check(bike, 'A/B exhaust toggle works in gear', ab1.active !== ab0 && ab1.gear === p.gears && ab1.running, `${ab0} → ${ab1.active}`);
      await page.keyboard.press('a'); await sleep(150);

      // ── neutral is between 1st and 2nd: N from top gear is refused ──
      const den0 = (await snap()).stats.denied;
      await page.keyboard.press('n');
      const sd = await snap();
      check(bike, 'N from top gear refused (neutral sits between 1 and 2)', sd.gear === p.gears && sd.stats.denied === den0 + 1, sd.stats.hints.at(-1) || '');

      // ── engine braking ──
      await page.keyboard.up('Space');
      await sleep(300);
      const eb0 = await snap(); await sleep(1500); const eb1 = await snap();
      check(bike, 'engine braking with the throttle shut in gear', eb1.kmh < eb0.kmh - 3 && eb1.gear === p.gears && eb1.locked && eb1.rpm > p.idle, `${eb0.kmh.toFixed(1)} → ${eb1.kmh.toFixed(1)} km/h in 1.5 s, ${eb1.rpm.toFixed(0)} rpm`);
      const decelGear = (eb0.kmh - eb1.kmh) / 1.5;

      // ── neutral through the panel button: sfx + coast-down ──
      await page.click('.gear-seg[data-g="0"]');
      await sleep(300);
      const n0 = await snap(); await sleep(1500); const n1 = await snap();
      const decelN = (n0.kmh - n1.kmh) / 1.5;
      check(bike, 'neutral button: neutral sfx, speed coasts down slower than engine braking', n1.gear === 0 && n1.sfx.includes('neutral') && n1.kmh < n0.kmh && decelN < decelGear, `${n0.kmh.toFixed(1)} → ${n1.kmh.toFixed(1)} km/h (${decelN.toFixed(1)} vs ${decelGear.toFixed(1)} km/h/s in gear), idle ${n1.rpm.toFixed(0)} rpm`);
      // ↓ from neutral while the rollers still turn fast: 1st would over-rev → refused (it used to drag the engine to 10–13k rpm)
      {
        const need = await E(() => { const e = window.__app.engine; return e.dyno.rpmInGear(1) - e._limiterRpm; });
        const dn0 = (await snap()).stats.denied;
        await page.keyboard.press('ArrowDown'); await sleep(250);
        const q = await snap();
        if (need > 400) check(bike, '↓ from N at speed refused when 1st would over-rev', q.gear === 0 && q.stats.denied === dn0 + 1 && q.rpm < p.limiter + 200, `${q.kmh.toFixed(0)} km/h, ${q.rpm.toFixed(0)} rpm — ${q.stats.hints.at(-1) || ''}`);
        else { check(bike, '↓ from N at speed (1st fits)', q.rpm < p.limiter + 400, `${q.kmh.toFixed(0)} km/h gear ${q.gear} ${q.rpm.toFixed(0)} rpm`, true); await page.click('.gear-seg[data-g="0"]'); }
      }

      // ── stop the rollers, drop 3rd in at a standstill → stall + hint ──
      await E(() => window.__app.engine.setBrake(true));
      await until('window.__app.engine.dyno.v < 0.05', 20000);
      await E(() => window.__app.engine.setBrake(false));
      await sleep(400);
      // mouse user: a gear button at a standstill pulls the clutch in for them (no instant stall), slider latched
      await page.click('.gear-seg[data-g="1"]');
      await sleep(700);
      const la = await snap();
      check(bike, 'gear button at a standstill latches the clutch in (no stall)', la.gear === 1 && la.running && la.lever > 0.95 && /Clutch pulled in for you/.test(la.stats.hints.at(-1) || ''), `gear ${la.gear} lever ${la.lever.toFixed(2)} running ${la.running}`);
      await page.click('.gear-seg[data-g="0"]'); await sleep(200);
      // clutch let out in 3rd at a standstill (Z held while clicking 3rd, then released, no throttle) → stall + hint
      await page.keyboard.down('z'); await sleep(150);
      await page.click('.gear-seg[data-g="3"]');
      await sleep(150);
      await page.keyboard.up('z');
      const stalled = await until('window.__app.engine.sim.stalled === true && !window.__app.engine.sim.running', 5000);
      await sleep(250);
      const st = await snap();
      check(bike, 'clutch let out in 3rd at a standstill stalls the engine, with a hint', stalled && /too tall/.test(st.stats.hints.join(' ') + (await E(() => document.querySelector('.toast, .toasts')?.textContent || ''))), st.stats.hints.at(-1) || '(no hint)');
      await shot('stalled');
      // starter interlock: in gear with the clutch out the starter won't turn
      const h0 = st.stats.hints.length;
      await page.keyboard.press('s'); await sleep(400);
      const si = await snap();
      check(bike, 'starter interlock in gear (hint, no start)', !si.running && !(await E(() => window.__app.engine.sim.starting)) && si.stats.hints.length > h0, si.stats.hints.at(-1) || '');
      // with the clutch held it starts in gear
      await page.keyboard.down('z'); await sleep(200);
      await page.keyboard.press('s');
      const restarted = await until('window.__app.engine.sim.running === true', 9000);
      check(bike, 'starts in gear with the clutch pulled', restarted);
      await page.click('.gear-seg[data-g="0"]');
      // holding ↑ (key auto-repeat) is one click of the shift lever, not a run through the box
      await sleep(200);
      await page.keyboard.down('ArrowUp'); await sleep(60);
      for (let i = 0; i < 10; i++) { await page.keyboard.down('ArrowUp'); await sleep(35); } // repeat=true keydowns
      await page.keyboard.up('ArrowUp'); await sleep(150);
      check(bike, 'held ↑ (auto-repeat) = one shift', (await snap()).gear === 2, `gear ${(await snap()).gear}`);
      await page.click('.gear-seg[data-g="0"]'); await page.keyboard.up('z');
      await sleep(300);
      const errs = errors.filter((e) => !/favicon|AudioContext was not allowed/i.test(e));
      check(bike, 'no console errors', errs.length === 0, errs.slice(0, 5).join(' | '));
    } catch (e) {
      check(bike, 'test run', false, String(e?.stack || e).slice(0, 600));
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
  releaseSlot();
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ when: new Date().toISOString(), failed, results }, null, 1));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed, ${failed} failed${results.some((r) => !r.ok && r.soft) ? ' (+ warnings)' : ''} → ${OUT}`);
process.exit(failed ? 1 : 0);
