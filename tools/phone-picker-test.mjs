// Phone top-bar bike picker layout test.
// Covers every registered bike at 320×568 and 390×844 (plus the DR650SE OEM
// toggle / scheme states), with a real GPU-backed Puppeteer run through the
// shared Chrome slot. Only writes build/iteration-03/phone-picker/.
//
//   CHROME_SLOTS=1 node tools/phone-picker-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { BIKES } from '../src/bikes/registry.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(root, 'build/iteration-03/phone-picker');
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { width: 320, height: 568, label: '320' },
  { width: 390, height: 844, label: '390' },
];
const failures = [];
let checks = 0;
function check(caseName, ok, detail = '') {
  checks++;
  if (!ok) {
    failures.push({ case: caseName, detail });
    console.log(`FAIL ${caseName}${detail ? ` — ${detail}` : ''}`);
  } else {
    console.log(`ok   ${caseName}${detail ? ` — ${detail}` : ''}`);
  }
}

// Everything the layout assertions need, measured in the live page.
function measureLayout() {
  const q = (s) => document.querySelector(s);
  const visible = (el) => {
    if (!el) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0 && r.width > 0 && r.height > 0;
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      left: +r.left.toFixed(2), right: +r.right.toFixed(2), top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2),
      width: +r.width.toFixed(2), height: +r.height.toFixed(2),
      cx: +(r.left + r.width / 2).toFixed(2), cy: +(r.top + r.height / 2).toFixed(2),
    };
  };
  const textBox = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { left: +r.left.toFixed(2), right: +r.right.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2) };
  };
  const describe = (el) => {
    const r = box(el);
    const hit = document.elementFromPoint(r.cx, r.cy);
    return {
      label: el.id || el.dataset.mode || el.textContent.trim() || el.className,
      tag: el.tagName.toLowerCase(),
      box: r,
      visible: visible(el),
      hitOk: !!(hit && (hit === el || el.contains(hit))),
      hit: hit ? (hit.id || hit.tagName.toLowerCase() + '.' + String(hit.className || '').split(' ')[0]) : null,
    };
  };

  const bike = q('#bike-btn');
  const maker = bike?.querySelector('.bb-maker');
  const name = bike?.querySelector('.bb-name');
  const chev = bike?.querySelector('.bb-chev');
  const topbar = q('#topbar');
  const modes = q('#modes');
  const modeButtons = [...document.querySelectorAll('#modes button')].filter(visible).map(describe);
  const actions = [...document.querySelectorAll('#topbar button, #topbar select')].filter(visible).map(describe);
  const garageButtons = [...document.querySelectorAll('#garage-touch button')].filter(visible).map(describe);

  const elInfo = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      visible: visible(el),
      box: box(el),
      text: el.textContent.trim(),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      textOverflow: cs.textOverflow,
      whiteSpace: cs.whiteSpace,
      textBox: visible(el) ? textBox(el) : null,
    };
  };

  return {
    viewport: { width: innerWidth, height: innerHeight },
    docScrollWidth: document.scrollingElement.scrollWidth,
    topbar: visible(topbar) ? box(topbar) : null,
    modes: visible(modes) ? box(modes) : null,
    bike: {
      visible: visible(bike), box: visible(bike) ? box(bike) : null,
      maker: elInfo(maker), name: elInfo(name),
      chev: chev && visible(chev) ? box(chev) : null,
    },
    actions,
    modeButtons,
    garageButtons,
    garageTouchVisible: !!q('#garage-touch') && visible(q('#garage-touch')),
    oemToggle: elInfo(q('#oem-toggle')),
    oemScheme: elInfo(q('#oem-scheme')),
    activeMode: q('#app')?.dataset.mode || null,
  };
}

function rectsOverlap(a, b, tolerance = 0.5) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > tolerance && h > tolerance;
}

function verifyLayout(caseName, layout, expected, opts = {}) {
  const { width, height } = layout.viewport;
  const tag = `${caseName} @ ${width}x${height}`;
  check(`${tag}: no horizontal overflow`, layout.docScrollWidth <= width + 0.5, `scrollWidth=${layout.docScrollWidth}`);
  check(`${tag}: topbar is visible`, !!layout.topbar, JSON.stringify(layout.topbar));
  check(`${tag}: garage mode active`, layout.activeMode === 'garage', `mode=${layout.activeMode}`);

  const { bike, topbar, modes } = layout;
  check(`${tag}: bike button visible`, bike.visible, JSON.stringify(bike.box));
  if (!bike.visible) return;

  check(`${tag}: bike button inside topbar`, bike.box.left >= topbar.left - 0.5 && bike.box.right <= topbar.right + 0.5 &&
    bike.box.top >= topbar.top - 0.5 && bike.box.bottom <= topbar.bottom + 0.5, JSON.stringify({ bike: bike.box, topbar }));
  check(`${tag}: bike button touchable size`, bike.box.width >= 44 && bike.box.height >= 38, `${bike.box.width}x${bike.box.height}`);

  const { maker, name, chev } = bike;
  check(`${tag}: maker visible`, maker?.visible === true, JSON.stringify(maker));
  check(`${tag}: maker text retained`, maker?.text === expected.maker, `got "${maker?.text}", expected "${expected.maker}"`);
  if (maker?.visible) {
    check(`${tag}: maker not truncated`, maker.scrollWidth <= maker.clientWidth + 1 && maker.textBox &&
      maker.textBox.left >= maker.box.left - 1 && maker.textBox.right <= maker.box.right + 1,
      `scroll=${maker.scrollWidth}/${maker.clientWidth} text=${JSON.stringify(maker.textBox)} box=${JSON.stringify(maker.box)}`);
    check(`${tag}: maker inside bike button`, maker.box.left >= bike.box.left - 0.5 && maker.box.right <= bike.box.right + 0.5,
      `maker=${JSON.stringify(maker.box)} bike=${JSON.stringify(bike.box)}`);
  }

  check(`${tag}: model name visible`, name?.visible === true, JSON.stringify(name));
  check(`${tag}: model name text complete`, name?.text === expected.name, `got "${name?.text}", expected "${expected.name}"`);
  if (name?.visible) {
    check(`${tag}: model name not truncated`, name.scrollWidth <= name.clientWidth + 1,
      `scrollWidth=${name.scrollWidth}, clientWidth=${name.clientWidth}, overflow=${name.textOverflow}`);
    check(`${tag}: model name rendered glyphs fit its box`, name.textBox &&
      name.textBox.left >= name.box.left - 1 && name.textBox.right <= name.box.right + 1,
      `text=${JSON.stringify(name.textBox)} box=${JSON.stringify(name.box)}`);
    check(`${tag}: model name not ellipsized`, name.textOverflow !== 'ellipsis', `textOverflow=${name.textOverflow}`);
    check(`${tag}: model name inside bike button`, name.box.left >= bike.box.left - 0.5 && name.box.right <= bike.box.right + 0.5,
      `name=${JSON.stringify(name.box)} bike=${JSON.stringify(bike.box)}`);
    if (chev) {
      check(`${tag}: model name clear of chevron`, name.textBox.right <= chev.left - 1,
        `textRight=${name.textBox.right}, chevLeft=${chev.left}`);
    }
  }

  if (maker?.visible && name?.visible) {
    check(`${tag}: two-line maker above model`, maker.box.bottom <= name.box.top + 1.5 && maker.box.top < name.box.top,
      `maker=${JSON.stringify(maker.box)} name=${JSON.stringify(name.box)}`);
    check(`${tag}: maker and model rows do not overlap`, !rectsOverlap(maker.box, name.box),
      `makerBottom=${maker.box.bottom}, nameTop=${name.box.top}`);
  }

  // the modes moved from the top bar to a thumb-height bar along the bottom edge
  check(`${tag}: modes bar visible`, !!modes, JSON.stringify(modes));
  if (modes) {
    check(`${tag}: modes bar along the bottom edge`, modes.left >= -0.5 && modes.right <= width + 0.5 &&
      modes.top > height * 0.75 && Math.abs(modes.bottom - height) < 1, `modes=${JSON.stringify(modes)}`);
    check(`${tag}: four modes`, layout.modeButtons.length === 4, layout.modeButtons.map((b) => b.label).join());
    for (const b of layout.modeButtons) check(`${tag}: mode "${b.label}" touchable`, b.box.width >= 44 && b.box.height >= 44 && b.hitOk, `${JSON.stringify(b.box)} hit=${b.hit}`);
  }

  const labels = layout.actions.map((a) => a.label);
  const required = ['bike-btn', 'btn-mute', 'btn-share', 'btn-more'];
  if (opts.expectToggle) required.push('oem-toggle');
  if (opts.expectScheme) required.push('oem-scheme');
  check(`${tag}: topbar actions present`, required.every((x) => labels.includes(x)),
    `actions=${labels.join(',')} required=${required.join(',')}`);
  if (opts.expectToggle) {
    check(`${tag}: OEM toggle visible`, layout.oemToggle?.visible === true, JSON.stringify(layout.oemToggle));
  } else {
    check(`${tag}: OEM toggle absent`, layout.oemToggle?.visible !== true, JSON.stringify(layout.oemToggle));
  }
  if (opts.expectScheme) {
    check(`${tag}: OEM scheme visible`, layout.oemScheme?.visible === true, JSON.stringify(layout.oemScheme));
  } else {
    check(`${tag}: OEM scheme absent`, layout.oemScheme?.visible !== true, JSON.stringify(layout.oemScheme));
  }

  for (const action of layout.actions) {
    check(`${tag}: action "${action.label}" inside viewport/topbar`, action.box.left >= -0.5 && action.box.right <= width + 0.5 &&
      action.box.top >= -0.5 && action.box.bottom <= topbar.bottom + 0.5 && action.box.bottom <= height + 0.5,
      JSON.stringify(action.box));
    check(`${tag}: action "${action.label}" touchable size`, action.box.width >= 40 && action.box.height >= 40,
      `${action.box.width}x${action.box.height}`);
    check(`${tag}: action "${action.label}" hit-testable`, action.hitOk, `hit=${action.hit}`);
  }
  for (let i = 0; i < layout.actions.length; i++) {
    for (let j = i + 1; j < layout.actions.length; j++) {
      const a = layout.actions[i], b = layout.actions[j];
      check(`${tag}: no overlap ${a.label} / ${b.label}`, !rectsOverlap(a.box, b.box),
        `${JSON.stringify(a.box)} vs ${JSON.stringify(b.box)}`);
    }
  }

  if (opts.expectGarageTouch) {
    check(`${tag}: engine dial offers Start`, layout.garageTouchVisible && layout.garageButtons.length === 1,
      JSON.stringify(layout.garageButtons.map((b) => b.label)));
    for (const b of layout.garageButtons) {
      check(`${tag}: garage action "${b.label}" touchable`, b.box.width >= 80 && b.box.height >= 80 &&
        b.box.left >= -0.5 && b.box.right <= width + 0.5 && b.box.bottom <= height + 0.5 && b.hitOk,
        `${JSON.stringify(b.box)} hit=${b.hit}`);
      check(`${tag}: garage action "${b.label}" clear of topbar`, b.box.top >= topbar.bottom - 0.5,
        `top=${b.box.top}, topbarBottom=${topbar.bottom}`);
    }
  }
}

const releaseSlot = await acquireChromeSlot();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
let browser;
const evidence = [];
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[console.error] ${m.text().slice(0, 300)}`); });
  console.log('[gpu]', await assertGpu(page));

  async function loadCase(view, query, name) {
    const errorsBefore = pageErrors.length;
    await page.setViewport({ width: view.width, height: view.height, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.goto(`${base}?${query}`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction('window.__ready === true', { timeout: 90000 });
    await page.waitForFunction('window.__app?.model && window.__app.model.id === window.__app.state.bikeId', { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 150));
    const state = await page.evaluate(() => {
      const report = window.__report || {};
      const model = window.__app?.model;
      const specs = window.__app?.specs;
      const full = report.name || model?.name || '';
      const maker = specs?.maker || full.split(' ')[0];
      return {
        reportBike: report.bike,
        reportName: report.name,
        modelId: model?.id,
        modelName: model?.name,
        parts: model?.parts?.length || 0,
        specs: !!specs,
        maker,
        full,
        expectedName: full.replace(maker, '').trim() || full,
        loadingOn: document.getElementById('loading')?.classList.contains('on') || false,
        errorToasts: [...document.querySelectorAll('.toast.error')].map((t) => t.textContent.trim()).slice(0, 3),
        placeholderInModel: !!model && /placeholder/i.test(String(model.name || '')) || !model,
      };
    });
    const caseName = `${view.label}/${name}`;
    check(`${caseName}: report bike id`, state.reportBike === state.modelId, `${state.reportBike} vs ${state.modelId}`);
    check(`${caseName}: real bike model loaded (no placeholder)`, state.parts > 0 && state.specs && !state.placeholderInModel &&
      !/placeholder/i.test(state.full) && state.errorToasts.length === 0 && !state.loadingOn,
      JSON.stringify({ full: state.full, parts: state.parts, specs: state.specs, errorToasts: state.errorToasts, loadingOn: state.loadingOn }));
    check(`${caseName}: no page/console errors`, pageErrors.length === errorsBefore,
      pageErrors.slice(errorsBefore).join(' | '));

    const layout = await page.evaluate(measureLayout);
    const file = path.join(OUT, `${view.label}-${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
    evidence.push({
      case: caseName, viewport: layout.viewport, query,
      file: path.relative(root, file),
      maker: layout.bike.maker?.text, name: layout.bike.name?.text,
      bikeBox: layout.bike.box, makerBox: layout.bike.maker?.box, nameBox: layout.bike.name?.box,
      nameScrollWidth: layout.bike.name?.scrollWidth, nameClientWidth: layout.bike.name?.clientWidth,
      oemToggle: layout.oemToggle?.visible ? layout.oemToggle.box : null,
      oemScheme: layout.oemScheme?.visible ? layout.oemScheme.box : null,
      actions: layout.actions.map((a) => ({ label: a.label, box: a.box, hitOk: a.hitOk })),
    });
    return { state, layout };
  }

  for (const view of VIEWPORTS) {
    for (const bike of BIKES) {
      const { state, layout } = await loadCase(view, `bike=${bike.id}`, bike.id);
      verifyLayout(`${view.label}/${bike.id}`, layout,
        { maker: state.maker, name: state.expectedName },
        { expectToggle: bike.id === 'dr650se', expectScheme: false, expectGarageTouch: true });
    }

    // DR650SE OEM build: toggle + colour-scheme selector both present in the top bar.
    const oem = await loadCase(view, 'bike=dr650se&oem=1', 'dr650se_oem');
    verifyLayout(`${view.label}/dr650se_oem`, oem.layout,
      { maker: oem.state.maker, name: oem.state.expectedName },
      { expectToggle: true, expectScheme: true, expectGarageTouch: true });

    // Exercise the garage modes by touch while the OEM controls are shown, then return
    // to Garage and re-verify that the OEM toggle/scheme come back without overlapping.
    const tag = `${view.label}/dr650se_oem modes`;
    await page.tap('#modes [data-mode="explode"]');
    await page.waitForFunction('window.__app.state.mode === "explode"', { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 150));
    const explodeState = await page.evaluate(() => ({
      mode: window.__app.state.mode,
      oemVisible: (() => { const e = document.getElementById('oem-toggle'); if (!e) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && r.width > 0 && r.height > 0; })(),
      schemeVisible: (() => { const e = document.getElementById('oem-scheme'); if (!e) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && r.width > 0 && r.height > 0; })(),
    }));
    check(`${tag}: touch taps Exploded`, explodeState.mode === 'explode', JSON.stringify(explodeState));
    check(`${tag}: OEM controls hidden outside Garage`, !explodeState.oemVisible && !explodeState.schemeVisible, JSON.stringify(explodeState));
    await page.tap('#modes [data-mode="garage"]');
    await page.waitForFunction('window.__app.state.mode === "garage"', { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 150));
    const backLayout = await page.evaluate(measureLayout);
    verifyLayout(`${view.label}/dr650se_oem_back`, backLayout,
      { maker: oem.state.maker, name: oem.state.expectedName },
      { expectToggle: true, expectScheme: true, expectGarageTouch: true });
    const shot = path.join(OUT, `${view.label}-dr650se_oem_back.jpg`);
    await page.screenshot({ path: shot, type: 'jpeg', quality: 82 });
    evidence.push({ case: `${view.label}/dr650se_oem_back`, file: path.relative(root, shot), bikeBox: backLayout.bike.box });

    // The top bike picker itself opens by touch.
    await page.tap('#bike-btn');
    await page.waitForFunction('document.getElementById("picker")?.classList.contains("on")', { timeout: 10000 });
    check(`${view.label}: tapping bike button opens picker`, true);
    await page.evaluate(() => document.getElementById('picker')?.classList.remove('on'));
  }
} finally {
  const summary = { checks, failures, evidence, gpu: 'see console' };
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(summary, null, 2));
  await browser?.close();
  await server.close();
  releaseSlot();
}
console.log(`\n${checks - failures.length}/${checks} checks passed, ${failures.length} failed`);
if (failures.length) {
  console.log('FAILING CASES:');
  for (const f of failures) console.log(`- ${f.case}: ${f.detail}`);
  process.exitCode = 1;
}
