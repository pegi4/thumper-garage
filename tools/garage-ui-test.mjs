// The garage as a visitor uses it: every control reachable and big enough at the review sizes, in both languages;
// no layout jump while loading; the engine dial, the take-apart slider, the bike picker, share links and reduced motion.
//   node tools/garage-ui-test.mjs [--sizes 390x844,...]
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const at = process.argv.indexOf('--sizes');
const sizes = (at > 0 ? process.argv[at + 1] : '320x568,390x844,568x320,844x390,768x1024,1280x800,1440x900,1600x1000').split(',').map((s) => s.split('x').map(Number));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const release = await acquireChromeSlot();
const server = await createServer({ logLevel: 'error', cacheDir: 'build/.vite-garage-ui', server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
const problems = [];
const check = (name, ok, detail = '') => { if (!ok) { problems.push(`${name} ${detail}`); console.log('FAIL', name, detail); } };

/** Every visible control: size, inside the window, on top at its centre, text not cut off, clear of its neighbours. */
const audit = (min) => {
  const out = [], shown = [];
  // an open dialog or menu lies over the rest on purpose: check what it offers
  const scope = document.querySelector('#picker.on, #help.on') ? '.modal.on' : document.querySelector('.menu-open') ? '#menu' : '#app';
  for (const el of document.querySelectorAll(`${scope} :is(button, input, select, a)`)) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!r.width || cs.visibility === 'hidden' || el.closest('[inert]') || el.matches('.callout')) continue;
    let clipped = false, scroller = false;
    for (let p = el.parentElement; p && p.id !== 'app'; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (Number(ps.opacity) === 0) clipped = true;
      if (/auto|scroll|hidden/.test(ps.overflowY + ps.overflowX)) {
        scroller = true;
        const b = p.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        // a pinned header is the real top edge: a card scrolled under it is out of view like one above the edge
        const pin = [...p.children].find((c) => getComputedStyle(c).position === 'sticky' && !c.contains(el));
        const edge = pin ? pin.getBoundingClientRect().bottom : b.top;
        if (cx < b.left || cx > b.right || r.top < edge || r.bottom > b.bottom || cy > innerHeight) clipped = true;
      }
    }
    if (clipped) continue;
    const name = el.id || el.getAttribute('aria-label') || el.textContent.trim() || el.className;
    const box = `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`;
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) if (!scroller) out.push(`${name} leaves the window (${box})`);
    const w = min > 40 ? 40 : 24;
    if (r.height < min - 0.5 || r.width < w - 0.5) if (!el.matches('a, input[type=range], .spec-source summary')) out.push(`${name} is small (${box})`);
    if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1 && !el.closest('.snd-ab') && !el.matches('.gt-start')) out.push(`${name} text is cut off`);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!el.disabled && !(hit && (el === hit || el.contains(hit) || hit.contains(el)))) out.push(`${name} is covered by ${hit ? hit.outerHTML.slice(0, 90) : 'nothing'} (${box})`);
    if (!el.getAttribute('aria-label') && !el.textContent.trim() && !el.title && !el.closest('label')) out.push(`${el.outerHTML.slice(0, 80)} has no name`);
    shown.push([name, r, el]);
  }
  for (const [i, [a, p, ea]] of shown.entries()) for (const [b, q, eb] of shown.slice(i + 1)) {
    if (ea.contains(eb) || eb.contains(ea) || ea.type === 'range' || eb.type === 'range') continue;
    // the stop switch sits on the shoulder of the round dial, whose square box it touches
    if (/gt-/.test(ea.className) && /gt-/.test(eb.className)) continue;
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(`${a} overlaps ${b}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
  return out;
};

try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'] });
  for (const [width, height] of sizes) {
    const size = `${width}x${height}`, touch = width < 1000;
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewport({ width, height, isMobile: touch, hasTouch: touch });
    await assertGpu(page);
    await page.evaluateOnNewDocument(() => {
      window.__shift = 0; window.__shifted = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__shift += e.value; for (const s of e.sources || []) window.__shifted.push(`${s.node?.parentElement?.className?.baseVal ?? s.node?.parentElement?.className}>${s.node?.id || s.node?.nodeName}`); } }).observe({ type: 'layout-shift', buffered: true });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { window.__copied = x; } } });
      Object.defineProperty(navigator, 'share', { value: async (x) => { window.__copied = x.url; } });
    });
    const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
    const open = async (q) => { await page.goto(base + q); await page.waitForFunction(() => window.__ready === true, { timeout: 60000 }); await sleep(500); };
    const look = async (name) => { const found = await page.evaluate(audit, touch ? 44 : 34); check(`${size} ${name}`, !found.length, found.join(' | ')); };

    await open('?preload=0');
    const first = await page.evaluate(() => ({ bike: window.__app.state.bikeId, shift: window.__shift, nodes: [...new Set(window.__shifted)], start: document.elementFromPoint(...(({ left, top, width: w, height: h }) => [left + w / 2, top + h / 2])(document.querySelector('.gt-start').getBoundingClientRect()))?.closest('.gt-start') != null }));
    assert.equal(first.bike, 'tomos_apn6', 'a first visit opens on the Tomos');
    check(`${size} start button on top`, first.start);
    check(`${size} layout stays put while loading`, first.shift < 0.02, `${first.shift.toFixed(3)} ${first.nodes}`);
    await look('garage');

    // start, hold to rev, stop
    await press('.gt-start');
    await page.waitForFunction(() => window.__app.engine.running && !window.__app.engine.sim.starting, { timeout: 20000 });
    await sleep(1500);
    await look('running');
    const idle = await page.evaluate(() => window.__app.engine._rpm);
    const rev = await (await page.$('.gt-rev')).boundingBox();
    await page.mouse.move(rev.x + rev.width / 2, rev.y + rev.height / 2); await page.mouse.down(); await sleep(700);
    const held = await page.evaluate(() => ({ rpm: window.__app.engine._rpm, text: +document.querySelector('.gt-rpm').textContent.replace(/\D/g, '') }));
    await page.mouse.up();
    check(`${size} hold to rev`, held.rpm > idle * 1.6 && Math.abs(held.text - held.rpm) < 600, `${idle | 0} to ${held.rpm | 0}, dial ${held.text}`);
    await press('.gt-stop');
    await page.waitForFunction(() => !window.__app.engine.running, { timeout: 5000 });

    // take it apart: slider stop, camera, a part and its card
    await press('#modes [data-mode="explode"]'); await sleep(900);
    await look('take apart');
    await press('#layer-stops button:nth-child(5)'); await sleep(1600);
    const inside = await page.evaluate(() => { const a = window.__app, m = a.model, st = (r) => m.parts.filter((p) => r(p)).map((p) => a.styler.styleOf(p.id)); return { piston: st((p) => p.id === 'piston'), body: st((p) => p.group === 'bodywork'), layer: a.strip.stop }; });
    check(`${size} inside the engine`, inside.layer === 4 && inside.piston.every((s) => s === 'normal') && inside.body.every((s) => s === 'hidden'), JSON.stringify(inside));
    await look('inside');
    await page.evaluate(() => window.__app.select('piston')); await sleep(900);
    check(`${size} part card in plain words`, await page.$eval('.insp-plain p', (p) => p.textContent.length > 30).catch(() => false));
    await look('part card');
    // a part that was peeled off long ago: search and links reach it, so the slider goes back to it and the camera finds it
    const shown = (id) => page.evaluate((id) => {
      const a = window.__app, c = a.explode.partCenter(id).project(a.viewer.camera), v = a.viewer.renderer.domElement.getBoundingClientRect();
      const x = v.left + (c.x * 0.5 + 0.5) * v.width, y = v.top + (0.5 - c.y * 0.5) * v.height;
      return { style: a.styler.styleOf(id), layer: a.strip.stop, card: document.querySelector('.insp-name')?.textContent, free: c.z < 1 && document.elementFromPoint(x, y) === a.viewer.renderer.domElement, at: [x | 0, y | 0] };
    }, id);
    const reached = (r) => r.style === 'normal' && r.layer < 4 && r.free && !!r.card;
    await page.evaluate(() => { window.__app.select(null); window.__app.setLayer(4); }); await sleep(1600);
    await page.evaluate(() => window.__app.select('seat')); await sleep(1800);
    const seat = await shown('seat');
    check(`${size} a peeled-off part comes back when chosen`, reached(seat) && seat.layer === 1, JSON.stringify(seat));
    // sliding on past it puts it down again
    await page.evaluate(() => window.__app.setLayer(3)); await sleep(1600);
    check(`${size} sliding past a part puts it down`, await page.evaluate(() => window.__app.state.selected === null && window.__app.styler.styleOf('seat') === 'hidden' && window.__app.strip.stop === 3));
    if (width === 390 || width === 1280) {
      await open('?bike=xt600&mode=explode&layer=4&part=seat&preload=0'); await sleep(600);
      const linked = await shown('seat');
      check(`${size} a link to a peeled-off part shows it`, reached(linked), JSON.stringify(linked));
      await open('?bike=tomos_apn6&mode=explode&preload=0');
    }
    await page.evaluate(() => window.__app.select('piston')); await sleep(900);
    await press(touch ? '.insp-close' : '#right .collapse'); await sleep(400);
    await press('#modes [data-mode="garage"]'); await sleep(700);

    // panels and Slovenian
    await press('#btn-more'); await sleep(250); await look('menu');
    await press('#btn-lang'); await sleep(500);
    check(`${size} Slovenian`, await page.evaluate(() => document.documentElement.lang === 'sl' && document.querySelector('#modes [data-mode=ride] span').textContent === 'Vožnja'));
    if (await page.$eval('#app', (a) => a.classList.contains('menu-open'))) await press('#btn-more');
    await look('garaža');
    await press('#right-tab'); await sleep(500); await look('motor in zvok');
    await press('.tab[data-tab="specs"]'); await sleep(300); await look('podatki');
    await press('#right .collapse'); await sleep(400);
    await press('#modes [data-mode="explode"]'); await sleep(900); await look('razstavi');
    await press('#modes [data-mode="garage"]'); await sleep(400);

    // picker: filter, focus stays inside and comes back
    await press('#bike-btn'); await page.waitForSelector('#picker.on'); await sleep(400);
    await look('picker');
    await press('.chip[data-f="maker:Tomos"]');
    check(`${size} picker filter`, await page.$$eval('.bike-card:not([hidden])', (c) => c.length) === 2);
    if (!touch) {
      await page.focus('.bike-card:not([hidden])'); await page.keyboard.press('ArrowRight');
      check(`${size} arrows walk the bikes`, await page.evaluate(() => /A35/.test(document.activeElement.textContent)));
      for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => !!document.activeElement.closest('#picker')), 'Tab left the picker'); }
    }
    await page.keyboard.press('Escape');
    check(`${size} focus returns to the bike button`, await page.evaluate(() => document.activeElement?.id === 'bike-btn'));

    if (width === 390 || width === 1280) {
      // a shared link brings back bike, colour, exhaust, x-ray and the camera, also for someone with another language
      await open('?bike=sx125&color=1&preload=0');
      const wanted = await page.evaluate(async () => {
        const a = window.__app; a.setXray(true);
        const exhaust = a.config.options.exhaust.find((x) => x.id !== a.config.config.exhaust).id;
        a.config.setConfig({ exhaust });
        a.viewer.controls.dispatchEvent({ type: 'start' }); a.viewer.controls.dispatchEvent({ type: 'end' });
        a.viewer.camera.position.set(-1.2, 1.1, -2.1); a.viewer.controls.target.set(0.5, 0.5, 0); a.viewer.controls.update();
        await new Promise((r) => setTimeout(r, 1500));
        const d = a.viewer.camera.position.clone().sub(a.viewer.controls.target).normalize();
        return { exhaust, color: a.state.colorIndex, d: d.toArray() };
      });
      await press('#btn-share'); await sleep(400);
      const link = await page.evaluate(() => window.__copied);
      assert.ok(link?.includes('eye='), `the link carries the camera: ${link}`);
      await open(link.slice(link.indexOf('?')));
      const got = await page.evaluate(() => { const a = window.__app; const d = a.viewer.camera.position.clone().sub(a.viewer.controls.target).normalize(); return { bike: a.state.bikeId, color: a.state.colorIndex, xray: a.state.xray, exhaust: a.config.config.exhaust, d: d.toArray() }; });
      const cos = got.d.reduce((s, v, i) => s + v * wanted.d[i], 0);
      check(`${size} share link`, got.bike === 'sx125' && got.color === wanted.color && got.exhaust === wanted.exhaust && got.xray && cos > 0.999, `${JSON.stringify(got)} cos ${cos.toFixed(4)}`);

      // the custom shop: Slovenian, one Escape closes one layer, a new part keeps the tab, a language change keeps the panel
      await open('?bike=xr650l&config=1&lang=sl&preload=0');
      await page.waitForSelector('.cfg.open .cfg-body h4', { timeout: 20000 }); await sleep(800);
      const wide = () => page.evaluate(() => [...document.querySelectorAll('.cfg-body > *, .cfg-ab, .cfg-ab .slot')].filter((e) => { const r = e.getBoundingClientRect(), b = document.querySelector('.cfg-body').getBoundingClientRect(); return r.width && (r.left < b.left - 1 || r.right > b.right + 1); }).map((e) => e.className));
      for (const tab of ['paint', 'acc', 'wheels', 'exhaust', 'intake', 'builds', 'parts']) {
        await page.evaluate((x) => window.__app.config.panel.show(x), tab); await sleep(400);
        const out = await wide(); check(`${size} shop ${tab} fits`, !out.length, out.join());
      }
      const kept = await page.evaluate(async () => {
        const a = window.__app, p = a.config.panel, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
        a.select(a.model.parts[0].id); p.show('exhaust');
        a.config.setConfig({ exhaust: a.config.options.exhaust.find((x) => x.id !== a.config.config.exhaust).id }); await wait(1500);
        out.tab = p.isOpen && p.tab; a.select(null);
        // a colour changed in place on a still bike is drawn at once
        await wait(1200); const { render } = a.viewer.renderer.info, before = render.frame;
        await wait(500); out.idle = render.frame - before;
        a.config.setConfig({ custom: { t: { c: '2255aa', f: 0 } } }); await wait(600);
        const mid = render.frame; a.config.setConfig({ custom: { t: { c: '22aa55', f: 0 } } }); await wait(500); out.redrawn = render.frame - mid;
        p.show('builds'); p.body.querySelector('[data-form="save"] input').value = 'Test'; const cfg = JSON.stringify(a.config.config);
        document.querySelector('#btn-lang').click(); await wait(600);
        out.en = document.documentElement.lang === 'en' && /Save this build/.test(p.body.textContent) && /Builds/.test(p.el.querySelector('.cfg-tab.on').textContent);
        out.state = p.isOpen && p.tab === 'builds' && p.body.querySelector('[data-form="save"] input').value === 'Test' && cfg === JSON.stringify(a.config.config);
        document.querySelector('#btn-lang').click(); await wait(400);
        return out;
      });
      check(`${size} choosing a pipe keeps the tab`, kept.tab === 'exhaust', kept.tab);
      check(`${size} a colour change is drawn at once`, kept.redrawn > 0, JSON.stringify(kept));
      check(`${size} language switch keeps the open shop`, kept.en && kept.state, JSON.stringify(kept));
      await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('#bike-btn').click(); }); await page.waitForSelector('#picker.on'); await sleep(300);
      const layers = () => page.evaluate(() => [!!document.querySelector('#picker.on'), window.__app.config.panel.isOpen]);
      await page.keyboard.press('Escape'); await sleep(200); const one = await layers();
      await page.keyboard.press('Escape'); await sleep(200); const two = await layers();
      check(`${size} one Escape, one layer`, !one[0] && one[1] && !two[1], JSON.stringify([one, two]));

      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await open('?bike=tomos_apn6&preload=0');
      const calm = await page.evaluate(async () => { const a = window.__app; a.setView('rear'); a.setMode('explode'); await new Promise((r) => setTimeout(r, 120)); return { fly: !!a.viewer._fly, ex: a.explode.value, want: a.state.explodeAmount }; });
      check(`${size} reduced motion`, !calm.fly && calm.ex === calm.want, JSON.stringify(calm));
      await page.emulateMediaFeatures([]);
    }
    if (width === 390 || width === 1280) {
      // take apart, then ride: the whole bike goes out on the trail and the whole bike comes back
      const missing = () => page.evaluate(() => { const a = window.__app; return a.model.parts.filter((p) => a.styler.styleOf(p.id) !== 'normal').length; });
      const riding = () => page.waitForFunction(() => window.__app.rideActive, { timeout: 90000 });
      await open('?bike=tomos_apn6&preload=0');
      for (const stop of [2, 3, 4]) {
        await press('#modes [data-mode="explode"]'); await sleep(500);
        await press(`#layer-stops button:nth-child(${stop + 1})`); await sleep(1600);
        const peeled = await missing();
        await press('#modes [data-mode="ride"]'); await riding(); await sleep(300);
        const out = await missing();
        await page.evaluate(() => window.__app.setMode('garage')); await sleep(600);
        const back = await missing();
        check(`${size} ride from stop ${stop}: whole bike`, peeled > 0 && out === 0 && back === 0, `${peeled} peeled, ${out} missing in the ride, ${back} after it`);
      }
      await open('?bike=vit401g1&mode=ride&layer=3&preload=0'); await riding();
      check(`${size} a ride link with a layer has the whole bike`, await missing() === 0, `${await missing()} missing`);
      await open('?bike=tomos_apn6&mode=garage&layer=3&preload=0');
      check(`${size} a garage link with a layer has the whole bike`, await missing() === 0, `${await missing()} missing`);

      // a working part chosen on the whole bike shows through the covers, and they are solid again after it
      await open('?bike=nx650&mode=garage&part=piston&preload=0');
      const covers = () => page.evaluate(() => { const a = window.__app; return a.model.parts.filter((p) => a.styler.isShell(p.id) && a.styler.styleOf(p.id) !== 'xray').length; });
      check(`${size} the covers are glass over a chosen piston`, await covers() === 0 && await page.evaluate(() => window.__app.styler.styleOf('piston') === 'normal' && !window.__app.state.xray), `${await covers()} solid`);
      await page.evaluate(() => window.__app.select(null)); await sleep(200);
      check(`${size} the covers are solid again`, await missing() === 0);
    }
    if (width === 1280) {
      // the configurator beside a taken-apart bike: no label under the bar, and a part card takes its place
      await page.setViewport({ width, height: 720 });
      await open('?bike=sx125&mode=explode&preload=0');
      await page.click('#modes .cfg-mode'); await sleep(1500);
      const side = await page.evaluate(() => {
        const bar = document.querySelector('#explode-bar').getBoundingClientRect();
        return { names: document.querySelectorAll('.callout').length, bar: Math.round(bar.height), under: [...document.querySelectorAll('.callout')].filter((c) => c.getBoundingClientRect().bottom > bar.top).map((c) => c.textContent) };
      });
      check(`${size} names stay above the bar beside the configurator`, side.names >= 8 && !side.under.length, JSON.stringify(side));
      const panels = () => page.evaluate(() => ({ cfg: document.body.classList.contains('cfg-open'), card: !document.querySelector('#app').classList.contains('right-collapsed'), part: window.__app.state.selected }));
      await page.evaluate(() => window.__app.select('piston')); await sleep(1200);
      const card = await panels();
      check(`${size} a part card replaces the configurator`, !card.cfg && card.card && card.part === 'piston', JSON.stringify(card));
      check(`${size} a part card does not open the panel on the next visit`, await page.evaluate(() => localStorage.getItem('tg.right') !== '0'));
      await page.click('#modes .cfg-mode'); await sleep(1200);
      const again = await panels();
      check(`${size} the configurator replaces the part card`, again.cfg && !again.card && !again.part, JSON.stringify(again));
      await page.click('#modes .cfg-mode'); await page.setViewport({ width, height });

      await open('?preload=0');
      for (const [key, want] of [['e', () => window.__app.state.mode === 'explode'], ['g', () => window.__app.state.mode === 'garage'], ['x', () => window.__app.state.xray], ['p', () => document.querySelector('#btn-specs').classList.contains('on')], ['p', () => !document.querySelector('#btn-specs').classList.contains('on')],
        ['v', () => window.__app.state.view === 'side'], ['t', () => window.__app.viewer.turntable], ['m', () => window.__app.state.muted], ['c', () => document.body.classList.contains('cfg-open')], ['c', () => !document.body.classList.contains('cfg-open')], ['/', () => document.activeElement.matches('.tree-search')]]) {
        await page.keyboard.press(key); await sleep(250);
        check(`${size} key ${key}`, await page.evaluate(want));
      }
      await page.keyboard.press('Escape');
      // Space on a button reached with Tab presses that button, not the throttle
      await page.focus('body'); await page.evaluate(() => document.querySelector('#btn-share').focus({ focusVisible: true }));
      await page.keyboard.press('Tab'); await page.keyboard.press('Space'); await sleep(200);
      check(`${size} Space presses a focused button`, await page.evaluate(() => document.querySelector('#app').classList.contains('menu-open') && !window.__app.engine.sim.starting && !window.__app.engine.running));
      await page.keyboard.press('Escape');
      // after a click on the start button, Space is the throttle and must not press that button again
      await page.click('.gt-start');
      await page.waitForFunction(() => window.__app.engine.running && !window.__app.engine.sim.starting, { timeout: 20000 });
      await sleep(800);
      await page.click('#btn-xray');
      await page.keyboard.down('Space'); await sleep(700);
      const spaced = await page.evaluate(() => ({ space: window.__app.engine.space, xray: window.__app.state.xray }));
      await page.keyboard.up('Space'); await sleep(100);
      const after = await page.evaluate(() => ({ space: window.__app.engine.space, xray: window.__app.state.xray, on: window.__app.engine.running }));
      check(`${size} Space revs after a click`, spaced.space && !after.space && after.xray === spaced.xray && after.on, JSON.stringify([spaced, after]));
    }
    check(`${size} no page errors`, !errors.length, errors.join(' | '));
    console.log(size, 'checked');
    await context.close();
  }
} finally {
  await browser?.close();
  await server.close();
  release();
}
assert.equal(problems.length, 0, `${problems.length} problems`);
