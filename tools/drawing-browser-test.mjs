// Browser regression for the garage drawing sheet.
// Uses the Node Puppeteer loopback Vite helper and the shared Chrome slot.
// Artifacts (screenshots and the downloaded SVG) stay under ignored build/.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.resolve(root, 'build/iteration-04/drawing');
mkdirSync(out, { recursive: true });

const nextFrames = page => page.evaluate(() =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function tap(page, selector) {
  const h = await page.waitForSelector(selector, { visible: true, timeout: 30000 });
  await h.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center' }));
  await page.waitForFunction(async el => {
    if (!el.isConnected || el.matches(':disabled')) return false;
    const r = el.getBoundingClientRect();
    await new Promise(resolve => requestAnimationFrame(resolve));
    const next = el.getBoundingClientRect();
    if (Math.abs(next.left - r.left) + Math.abs(next.top - r.top) > 0.1) return false;
    const hit = document.elementFromPoint(next.left + next.width / 2, next.top + next.height / 2);
    return !!hit && (el.contains(hit) || el.closest('button')?.contains(hit));
  }, { timeout: 6000 }, h).catch(() => { throw Error('Could not tap ' + selector); });
  if (page.viewport()?.hasTouch) await h.tap();
  else await h.click();
}

function pngInfoFromBase64(base64) {
  const bytes = Buffer.from(base64, 'base64');
  const sig = bytes.length >= 24 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return {
    bytes: bytes.length,
    sig,
    width: sig ? bytes.readUInt32BE(16) : 0,
    height: sig ? bytes.readUInt32BE(20) : 0,
  };
}

async function inspectSheet(page) {
  const info = await page.evaluate(() => {
    const dialog = document.querySelector('#drawing-sheet[open]');
    if (!dialog) return { missing: true };
    const svg = dialog.querySelector('.ds-chart svg');
    const image = svg?.querySelector('image');
    const href = image?.getAttribute('href') || image?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
    const base64 = href.startsWith('data:image/png;base64,') ? href.slice('data:image/png;base64,'.length) : '';
    const imgBox = image?.getBoundingClientRect();
    const svgBox = svg?.getBoundingClientRect();
    const box = dialog.getBoundingClientRect();
    const dsScroll = dialog.querySelector('.ds-scroll');
    const rows = [...dialog.querySelectorAll('tr[data-dimension]')].map(tr => ({
      key: tr.dataset.dimension,
      label: tr.querySelector('th')?.textContent.trim() || '',
      cells: [...tr.querySelectorAll('td')].map(td => td.textContent.trim()),
      sourceLabel: tr.querySelector('small[data-source]')?.textContent.trim() || '',
      sourceKind: tr.querySelector('small[data-source]')?.dataset.source || '',
    }));
    const axles = [...(svg?.querySelectorAll('circle[r="8"]') || [])].map(circle => {
      const group = circle.parentElement;
      const match = /translate\(\s*([-0-9.]+)[ ,]+([-0-9.]+)\s*\)/.exec(group?.getAttribute('transform') || '');
      return {
        x: match ? +match[1] : null,
        y: match ? +match[2] : null,
        stroke: (group?.getAttribute('stroke') || '').toLowerCase(),
      };
    });
    return {
      tag: svg?.tagName || '',
      namespace: svg?.namespaceURI || '',
      ariaLabel: svg?.getAttribute('aria-label') || '',
      title: dialog.querySelector('#drawing-title')?.textContent.trim() || '',
      unitHeading: dialog.querySelector('.ds-comparison h3 span')?.textContent.trim() || '',
      base64,
      svgBox: svgBox ? { w: svgBox.width, h: svgBox.height } : null,
      imageBox: imgBox ? { w: imgBox.width, h: imgBox.height } : null,
      axles,
      rows,
      texts: [...(svg?.querySelectorAll('text') || [])].map(t => t.textContent.trim()),
      toggles: {
        right: dialog.querySelector('[data-side="right"]')?.getAttribute('aria-pressed'),
        left: dialog.querySelector('[data-side="left"]')?.getAttribute('aria-pressed'),
        mm: dialog.querySelector('[data-unit="mm"]')?.getAttribute('aria-pressed'),
        in: dialog.querySelector('[data-unit="in"]')?.getAttribute('aria-pressed'),
      },
      overflow: {
        viewport: [innerWidth, innerHeight],
        document: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
        dialog: [box.left, box.top, box.right, box.bottom, dialog.scrollWidth, dialog.clientWidth],
        scroll: [dsScroll.scrollWidth, dsScroll.clientWidth],
      },
    };
  });
  if (!info.missing) info.png = pngInfoFromBase64(info.base64);
  return info;
}

function assertNoOverflow(info, label) {
  const { document: doc, dialog, scroll, viewport } = info.overflow;
  assert.ok(doc[0] <= doc[1] + 1, `${label}: document horizontal overflow ${doc[0]} > ${doc[1]}`);
  assert.ok(dialog[0] >= -0.5 && dialog[1] >= -0.5 &&
    dialog[2] <= viewport[0] + 0.5 && dialog[3] <= viewport[1] + 0.5,
    `${label}: drawing sheet outside viewport ${JSON.stringify(dialog)} in ${viewport}`);
  assert.ok(dialog[4] <= dialog[5] + 1, `${label}: drawing sheet horizontal overflow ${dialog[4]} > ${dialog[5]}`);
  assert.ok(scroll[0] <= scroll[1] + 1, `${label}: scroll area horizontal overflow ${scroll[0]} > ${scroll[1]}`);
}

function assertSheet(info, label) {
  assert.ok(!info.missing, `${label}: drawing dialog missing`);
  assert.equal(info.tag, 'svg');
  assert.equal(info.namespace, 'http://www.w3.org/2000/svg');
  assert.ok(info.title.length > 0, `${label}: missing title`);
  assert.ok(info.svgBox.w > 0 && info.svgBox.h > 0, `${label}: SVG has no rendered size`);
  assert.ok(info.imageBox.w > 0 && info.imageBox.h > 0, `${label}: SVG image has no rendered size`);
  assert.ok(info.png.sig, `${label}: embedded image is not a PNG`);
  assert.ok(info.png.bytes > 1000, `${label}: embedded PNG is empty (${info.png.bytes} bytes)`);
  assert.ok(info.png.width > 0 && info.png.height > 0, `${label}: embedded PNG has invalid dimensions`);
  assert.ok(info.axles.length === 2, `${label}: expected two axle markers, got ${info.axles.length}`);
  for (const axle of info.axles) {
    assert.ok(axle.x != null && axle.y != null, `${label}: axle marker missing position`);
    assert.ok(axle.stroke.includes('af5908'), `${label}: axle marker is not amber`);
  }
  const spacing = Math.abs(info.axles[0].x - info.axles[1].x);
  assert.ok(spacing > 100, `${label}: axle spacing missing (${spacing})`);
  assert.equal(info.rows.length, 5, `${label}: expected 5 dimension rows`);
  assert.deepEqual(info.rows.map(r => r.key),
    ['wheelbase_mm', 'length_mm', 'height_mm', 'width_mm', 'seat_height_mm']);
  for (const row of info.rows) {
    assert.ok(row.label.length > 0, `${label}: row ${row.key} label empty`);
    assert.equal(row.cells.length, 3, `${label}: row ${row.key} cells missing`);
    assert.match(row.cells[0], /^\d+$/, `${label}: invalid model measurement`);
    if (row.sourceKind === 'missing') {
      assert.deepEqual(row.cells.slice(1), ['—','—'], `${label}: missing reference must have no delta`);
    } else {
      assert.match(row.cells[1], /^\d+$/);
      assert.match(row.cells[2], /^[+−]?\d+$/);
    }
    assert.ok(row.sourceLabel.length > 0, `${label}: row ${row.key} source label empty`);
    assert.ok(row.sourceKind.length > 0, `${label}: row ${row.key} source kind empty`);
  }
  const wheelbase = info.rows.find(r => r.key === 'wheelbase_mm');
  assert.ok(info.texts.includes(wheelbase.cells[0]),
    `${label}: wheelbase dimension ${wheelbase.cells[0]} not drawn in SVG`);
  assert.ok(/^\d+$/.test(wheelbase.cells[0]), `${label}: initial wheelbase is not mm`);
  assert.equal(info.ariaLabel.includes('right elevation'), true, `${label}: expected right elevation`);
  assert.equal(info.ariaLabel.endsWith(' in millimetres'), true, `${label}: expected mm label`);
  assert.deepEqual(info.toggles, { right: 'true', left: 'false', mm: 'true', in: 'false' });
  assertNoOverflow(info, label);
}

async function openSpecs(page, touch) {
  if (touch) {
    await tap(page, '#right-tab');
    await tap(page, '.tab[data-tab="specs"]');
  } else {
    await page.keyboard.press('p');
  }
  await page.waitForFunction(() => {
    const specs = document.querySelector('#specs');
    const button = document.querySelector('#spec-drawing');
    return specs?.classList.contains('on') && button && button.getClientRects().length > 0;
  }, { timeout: 15000 });
}

async function runCase(browser, baseUrl, spec) {
  const { id, name, width, height, touch, color, track, expectParts } = spec;
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(`[${name} pageerror] ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`[${name} console.error] ${message.text()}`);
  });
  await page.setViewport({ width, height, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
  const gpu = await assertGpu(page);
  const query = new URLSearchParams({ bike: id, preload: '0' });
  if (color != null) query.set('color', String(color));
  await page.goto(baseUrl + '?' + query.toString());
  await page.waitForFunction(({ id, color }) => {
    const app = window.__app;
    return window.__ready === true && app?.model?.id === id && app?.state?.bikeId === id &&
      (color == null || app.state.colorIndex === color);
  }, { timeout: 90000 }, { id, color: color ?? null });
  assert.equal(await page.evaluate(() => window.__app.state.mode), 'garage');
  if (track) {
    assert.equal(await page.evaluate(() => window.__app.state.colorIndex), 3, `${name}: track scheme not selected`);
    const parts = await page.evaluate(() => ({
      numberBoard: window.__app.model.partById.has('numberBoard'),
      headlight: window.__app.model.partById.has('headlight'),
    }));
    assert.deepEqual(parts, expectParts, `${name}: track model parts mismatch`);
  }

  await openSpecs(page, touch);

  // Reference sources must load into the wheelbase measurement cell with text.
  await tap(page, '#spec-sources');
  await page.waitForFunction(() => {
    const button = document.querySelector('#spec-sources');
    const details = document.querySelector('td[data-measure="chassis.wheelbase_mm"] details.spec-source');
    return button?.getAttribute('aria-pressed') === 'true' && !button.hasAttribute('aria-busy') &&
      document.querySelector('#specs')?.classList.contains('show-sources') && details;
  }, { timeout: 30000 });
  const source = await page.evaluate(() => {
    const details = document.querySelector('td[data-measure="chassis.wheelbase_mm"] details.spec-source');
    return {
      visible: getComputedStyle(details).display !== 'none',
      kind: details.dataset.kind || '',
      summary: details.querySelector('summary')?.textContent.trim() || '',
      detail: details.querySelector('div')?.textContent.trim() || '',
    };
  });
  assert.ok(source.visible, `${name}: wheelbase source details hidden`);
  assert.equal(source.kind, 'manual', `${name}: expected the wheelbase from the manual`);
  assert.ok(source.summary.length > 0 && source.detail.length > 0, `${name}: wheelbase source details empty`);
  const wheelbaseDetails = 'td[data-measure="chassis.wheelbase_mm"] details.spec-source';
  await tap(page, wheelbaseDetails + ' summary');
  await nextFrames(page);
  assert.ok(await page.$eval(wheelbaseDetails, el => el.open && el.querySelector('div').offsetHeight > 0));
  assert.ok(await page.$eval('#specs', el => el.scrollWidth <= el.clientWidth + 1), name + ': source overflow');
  await tap(page, '#spec-sources');
  assert.equal(await page.$eval(wheelbaseDetails, el => el.offsetHeight), 0);

  // Open the drawing sheet and inspect the real SVG, embedded PNG and table.
  await tap(page, '#spec-drawing');
  await page.waitForFunction(() => {
    const button = document.querySelector('#spec-drawing');
    const dialog = document.querySelector('#drawing-sheet[open]');
    return dialog && dialog.querySelector('.ds-chart svg image') && !button?.hasAttribute('aria-busy');
  }, { timeout: 60000 });
  const initial = await inspectSheet(page);
  assertSheet(initial, name);
  const measured = +initial.rows[0].cells[0];
  assert.equal(measured, spec.wheelbase);
  assert.equal(initial.rows[0].cells[1], String(spec.wheelbase));
  if (id === 'tomos_apn6') {
    assert.deepEqual(initial.rows.filter(r => r.sourceKind === 'missing').map(r => r.key), ['height_mm', 'width_mm']);
  }
  await nextFrames(page);
  await page.screenshot({ path: path.join(out, `${name}-drawing.png`) });

  // Unit toggle: mm → in, including formatted values and SVG label.
  await tap(page, '#drawing-sheet [data-unit="in"]');
  await page.waitForFunction(() => {
    const dialog = document.querySelector('#drawing-sheet[open]');
    return dialog?.querySelector('[data-unit="in"]')?.getAttribute('aria-pressed') === 'true' &&
      dialog.querySelector('.ds-chart svg')?.getAttribute('aria-label')?.endsWith(' in inches');
  });
  const inches = await inspectSheet(page);
  assert.deepEqual(inches.toggles, { right: 'true', left: 'false', mm: 'false', in: 'true' });
  assert.equal(inches.unitHeading, 'in', `${name}: unit heading did not switch to in`);
  const inWb = inches.rows.find(r => r.key === 'wheelbase_mm').cells[0];
  assert.ok(/^\d+\.\d{2}$/.test(inWb), `${name}: wheelbase not formatted in inches (${inWb})`);
  assert.equal(inWb, (measured / 25.4).toFixed(2));
  assert.ok(inches.texts.includes(inWb), `${name}: inch wheelbase not drawn in SVG`);
  assertNoOverflow(inches, `${name} (in)`);

  // Elevation toggle: right → left mirrors the axle positions and raster plate.
  const spacing = Math.abs(initial.axles[0].x - initial.axles[1].x);
  await tap(page, '#drawing-sheet [data-side="left"]');
  await page.waitForFunction(() => {
    const dialog = document.querySelector('#drawing-sheet[open]');
    return dialog?.querySelector('[data-side="left"]')?.getAttribute('aria-pressed') === 'true' &&
      dialog.querySelector('.ds-chart svg')?.getAttribute('aria-label')?.includes('left elevation');
  });
  const left = await inspectSheet(page);
  assert.deepEqual(left.toggles, { right: 'false', left: 'true', mm: 'false', in: 'true' });
  assert.ok(left.ariaLabel.includes('left elevation') && left.ariaLabel.endsWith(' in inches'));
  assert.ok(left.png.sig && left.png.bytes > 1000);
  assert.ok(left.base64 !== initial.base64, `${name}: side toggle did not change embedded plate`);
  assert.ok(inches.base64 === initial.base64, `${name}: changing units altered the plate`);
  assert.ok(Math.abs(Math.abs(left.axles[0].x - left.axles[1].x) - spacing) < 0.01,
    `${name}: axle spacing changed between sides`);
  const rightXs = initial.axles.map(a => a.x).sort((a, b) => a - b);
  const leftXs = left.axles.map(a => a.x).sort((a, b) => a - b);
  assert.ok(Math.abs(rightXs[0] + leftXs[1] - 1000) < 0.01 &&
    Math.abs(rightXs[1] + leftXs[0] - 1000) < 0.01, `${name}: left elevation did not mirror right`);
  assertNoOverflow(left, `${name} (left/in)`);

  // Use Chrome's download path so the file itself is checked on touch devices too.
  {
    await tap(page, '#drawing-sheet [data-side="right"]');
    await tap(page, '#drawing-sheet [data-unit="mm"]');
    await page.waitForFunction(() => {
      const dialog = document.querySelector('#drawing-sheet[open]');
      const svg = dialog?.querySelector('.ds-chart svg');
      return dialog?.querySelector('[data-side="right"]')?.getAttribute('aria-pressed') === 'true' &&
        dialog?.querySelector('[data-unit="mm"]')?.getAttribute('aria-pressed') === 'true' &&
        svg?.getAttribute('aria-label')?.includes('right elevation') &&
        svg?.getAttribute('aria-label')?.endsWith(' in millimetres');
    });
    const restored = await inspectSheet(page);
    const filename = id + (color ? '-c' + color : '') + '-right-mm.svg';
    const target = path.join(out, filename);
    rmSync(target, { force: true });
    const cdp = await page.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', {
      behavior: 'allow', downloadPath: out, eventsEnabled: true,
    });
    await tap(page, '#drawing-export');
    let downloaded = false;
    for (let i = 0; i < 100; i++) {
      if (existsSync(target) && statSync(target).size > 0) { downloaded = true; break; }
      await sleep(100);
    }
    assert.ok(downloaded, `${name}: SVG download not found at ${filename}`);
    const text = readFileSync(target, 'utf8');
    assert.ok(text.length > 1000, `${name}: downloaded SVG is empty`);
    assert.ok(/<svg\b/.test(text) && text.includes('xmlns="http://www.w3.org/2000/svg"'),
      `${name}: downloaded file is not an SVG`);
    assert.ok(text.includes('right elevation'), `${name}: downloaded SVG missing elevation title`);
    assert.ok(text.includes('TECHNICAL DRAWING'), `${name}: downloaded SVG missing header`);
    assert.ok(text.includes('Do not scale for fabrication'), `${name}: downloaded SVG missing caution`);
    for (const label of ['Wheelbase', 'Length', 'Height', 'Width', 'Seat point']) {
      assert.ok(text.includes(label), `${name}: downloaded SVG missing ${label} row`);
    }
    const match = /<image\b[^>]*\bhref="data:image\/png;base64,([^"]+)"/.exec(text);
    assert.ok(match, `${name}: downloaded SVG missing embedded PNG`);
    const png = pngInfoFromBase64(match[1]);
    assert.ok(png.sig && png.bytes > 1000, `${name}: downloaded SVG embedded PNG is empty`);
    assert.equal(png.bytes, restored.png.bytes, `${name}: downloaded PNG differs from dialog PNG`);
    assert.equal(png.width, restored.png.width, `${name}: downloaded PNG width differs`);
    assert.equal(png.height, restored.png.height, `${name}: downloaded PNG height differs`);
    assert.ok(match[1] === restored.base64, `${name}: downloaded SVG plate differs from dialog`);
    if (spec.finish) assert.ok(text.includes(spec.finish), name + ': finish missing in export');
    await cdp.detach();
    console.log(`${name}: downloaded ${filename} (${text.length} bytes)`);
  }

  // Keyboard inside the modal must not reach garage shortcuts or bike digits.
  const beforeKeys = await page.evaluate(() => ({
    bikeId: window.__app.state.bikeId,
    modelId: window.__app.model.id,
    mode: window.__app.state.mode,
  }));
  await page.keyboard.press('1');
  await page.keyboard.press('r');
  await sleep(250);
  const afterKeys = await page.evaluate(() => ({
    bikeId: window.__app.state.bikeId,
    modelId: window.__app.model.id,
    mode: window.__app.state.mode,
    dialogOpen: !!document.querySelector('#drawing-sheet[open]'),
  }));
  assert.deepEqual(afterKeys, { ...beforeKeys, dialogOpen: true },
    `${name}: keyboard escaped the drawing dialog`);

  // Escape closes and restores the garage.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#drawing-sheet'));
  const afterEscape = await page.evaluate(() => ({
    bikeId: window.__app.state.bikeId,
    modelId: window.__app.model.id,
    mode: window.__app.state.mode,
    dialog: !!document.querySelector('#drawing-sheet'),
    rideHud: getComputedStyle(document.querySelector('#ride-hud')).display,
    canvas: !!document.querySelector('#stage canvas'),
  }));
  assert.deepEqual(afterEscape, {
    ...beforeKeys, dialog: false, rideHud: 'none', canvas: true,
  }, `${name}: Escape did not restore garage`);

  // Reopen and close with the button as well.
  await tap(page, '#spec-drawing');
  await page.waitForFunction(() => {
    const dialog = document.querySelector('#drawing-sheet[open]');
    return dialog && dialog.querySelector('.ds-chart svg image');
  }, { timeout: 60000 });
  await tap(page, '#drawing-close');
  await page.waitForFunction(() => !document.querySelector('#drawing-sheet'));
  const afterClose = await page.evaluate(() => ({
    bikeId: window.__app.state.bikeId,
    modelId: window.__app.model.id,
    mode: window.__app.state.mode,
    dialog: !!document.querySelector('#drawing-sheet'),
    rideHud: getComputedStyle(document.querySelector('#ride-hud')).display,
    canvas: !!document.querySelector('#stage canvas'),
    pageOverflow: [document.documentElement.scrollWidth, innerWidth],
  }));
  const { pageOverflow, ...garage } = afterClose;
  assert.deepEqual(garage, { ...beforeKeys, dialog: false, rideHud: 'none', canvas: true }, `${name}: Close did not restore garage`);
  assert.ok(pageOverflow[0] <= pageOverflow[1] + 1,
    `${name}: horizontal overflow after close`);

  assert.deepEqual(errors, [], `${name}: page or console errors`);
  console.log(`${name}: PASS · ${width}×${height} · ${gpu}`);
  await page.close();
}

const release = await acquireChromeSlot();
let server, browser;
try {
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  const baseUrl = server.resolvedUrls.local[0];
  const cases = [
    {
      id: 'tomos_apn6', name: 'desktop-tomos_apn6', wheelbase: 1180,
      width: 1440, height: 900, touch: false,
    },
    {
      id: 'vit401g2', name: 'phone-vit401g2', wheelbase: 1368, finish: 'Midnight',
      width: 320, height: 568, touch: true,
    },
    {
      id: 'sm610', name: 'landscape-sm610-track', wheelbase: 1485, finish: 'Track trim',
      width: 844, height: 390, touch: true, color: 3, track: true,
      expectParts: { numberBoard: true, headlight: false },
    },
    {
      id: 'sm610', name: 'phone-sm610-road', wheelbase: 1485, finish: 'Road trim',
      width: 390, height: 844, touch: true, color: 2,
    },
  ];
  for (const spec of cases) await runCase(browser, baseUrl, spec);
  console.log(`drawing-browser-test: PASS (artifacts in ${path.relative(root, out)})`);
} finally {
  await browser?.close();
  await server?.close();
  release();
}
