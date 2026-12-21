// Cold production A/B for the garage module waterfall. Run with CHROME_SLOTS=1.
// Default: test the current app. --compare=<revision> measures the current sources
// against the serial loader. --baseline=<revision> also recreates both prototypes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build, preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { BIKES } from '../../src/bikes/registry.js';
import { encodeConfig } from '../../src/config/state.js';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from '../chrome-lock.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { baseline: { type: 'string' }, compare: { type: 'string' }, current: { type: 'boolean' }, base: { type: 'string' } },
});
const { compare, base: requestedBase } = values;
const baseline = compare ?? values.baseline;
const current = !baseline;
assert.ok(positionals.length <= 1 && !(baseline && values.current) && !(compare && values.baseline) && (!requestedBase || current));
assert.ok(!baseline?.startsWith('-'));
const scratch = 'build/iteration-03/startup-parallel';
const out = resolve(positionals[0] || (current ? join(scratch, 'current') : compare ? join(scratch, 'comparison') : scratch));
const variants = current ? ['current'] : compare ? ['serial', 'integrated'] : ['serial', 'paired', 'early-bike'];
const bases = current ? [{ name: 'current', base: requestedBase || '/' }] : [
  { name: 'root', base: '/' },
  { name: 'pages', base: '/motors3d/' },
];
assert.ok(bases.every(({ base }) => base.startsWith('/') && base.endsWith('/')));
const repeats = Number(process.env.GARAGE_REPEATS || 3);
assert.ok(Number.isInteger(repeats) && repeats > 0);
const checkout = Object.fromEntries(['src/main.js', 'src/config/index.js'].map(file => [
  file, readFileSync(file, 'utf8'),
]));
const sources = baseline ? Object.fromEntries(Object.keys(checkout).map(file => {
  const result = spawnSync('git', ['show', `${baseline}:${file}`], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return [file, result.stdout];
})) : checkout;
const network = { latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750, connectionType: 'cellular3g' };
const viewport = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };

function replaceOnce(source, oldText, newText) {
  assert.equal(source.split(oldText).length, 2, `Expected one occurrence of ${oldText}`);
  return source.replace(oldText, newText);
}

function prototype(variant) {
  let main = sources['src/main.js'];
  let config = sources['src/config/index.js'];
  if (variant === 'serial') return { 'src/main.js': main, 'src/config/index.js': config };
  config = replaceOnce(config, '  const { ConfiguratorPanel } = await import(\'../ui/configurator.js\');',
    '  const { ConfiguratorPanel } = await (opts.panelModule ?? loadConfiguratorPanel());');
  config = replaceOnce(config, '/**\n * Create the configurator and its UI panel.',
    "export const loadConfiguratorPanel = () => import('../ui/configurator.js');\n\n/**\n * Create the configurator and its UI panel.");
  config = replaceOnce(config, 'url?:boolean, persist?:boolean, pollMs?:number}}',
    'url?:boolean, persist?:boolean, pollMs?:number, panelModule?:Promise<object>}}');

  main = replaceOnce(main, 'import { initConfigurator, decodeConfig', 'import { initConfigurator, loadConfiguratorPanel, decodeConfig');
  main = replaceOnce(main, 'async function switchBike(id, { colorIndex = 0, keepCamera = false } = {}) {',
    'async function switchBike(id, { colorIndex = 0, keepCamera = false } = {}, startupImports) {');
  main = replaceOnce(main, '    const mod = await entry.load();', `    const bikeModule = ${variant === 'early-bike' ? 'startupImports?.bikeModule ?? ' : ''}entry.load();
    if (startupImports) startupImports.panelModule = observeImport(loadConfiguratorPanel());
    const mod = await bikeModule;`);
  main = replaceOnce(main, 'async function startConfigurator() {', 'async function startConfigurator(panelModule) {');
  main = replaceOnce(main, "      mount: app, button: false, dock: 'left', url: !SHOT, persist: !SHOT,",
    "      mount: app, button: false, dock: 'left', url: !SHOT, persist: !SHOT, panelModule,");
  main = replaceOnce(main, 'async function boot() {', `// Attach the rejection handler immediately. The startup consumer still gets the original failure.
function observeImport(promise) {
  void promise.catch(() => {});
  return promise;
}

async function boot() {`);
  const urlCfgLine = "  const urlCfg = Q.has('cfg') ? decodeConfig(Q.get('cfg')) : null;\n";
  const idLine = '  const id = bikeById(P.bike) ? P.bike : urlCfg && bikeById(urlCfg.bike) ? urlCfg.bike : BIKES[0].id;\n';
  const gate = `  const connection = navigator.connection;
  const startupImports = !SHOT && !connection?.saveData && !/2g/.test(connection?.effectiveType || '') ? {} : null;
`;
  if (variant === 'early-bike') {
    main = replaceOnce(main, urlCfgLine, '');
    main = replaceOnce(main, idLine, '');
    main = replaceOnce(main, '  const [specMod, simMod, soundMod, physMod, exMod] = await Promise.all([',
      '  const bootModules = Promise.all([');
    main = replaceOnce(main, '  SPECS_MOD = specMod;', `${urlCfgLine}${idLine}${gate}  if (startupImports) startupImports.bikeModule = observeImport(bikeById(id).load());
  const [specMod, simMod, soundMod, physMod, exMod] = await bootModules;
  SPECS_MOD = specMod;`);
  } else {
    main = replaceOnce(main, '  await switchBike(id, { colorIndex: Math.max(0, startColor || 0) });',
      `${gate}  await switchBike(id, { colorIndex: Math.max(0, startColor || 0) }, startupImports);`);
  }
  if (variant === 'early-bike') {
    main = replaceOnce(main, '  await switchBike(id, { colorIndex: Math.max(0, startColor || 0) });',
      '  await switchBike(id, { colorIndex: Math.max(0, startColor || 0) }, startupImports);');
  }
  main = replaceOnce(main, '  await startConfigurator();', '  await startConfigurator(startupImports?.panelModule);');
  return { 'src/main.js': main, 'src/config/index.js': config };
}

function writePatch(variant, changed) {
  const dir = join(out, 'patches', variant);
  for (const [prefix, files] of [['original', sources], ['candidate', changed]]) {
    mkdirSync(join(dir, prefix, 'src/config'), { recursive: true });
    for (const [file, content] of Object.entries(files)) writeFileSync(join(dir, prefix, file), content);
  }
  const diff = spawnSync('git', ['diff', '--no-index', 'original', 'candidate'], { cwd: dir, encoding: 'utf8' });
  assert.equal(diff.status, 1, diff.stderr);
  writeFileSync(join(out, `${variant}.patch`), diff.stdout.replaceAll('a/original/src/', 'a/src/').replaceAll('b/candidate/src/', 'b/src/'));
}

function markMain(main) {
  main = replaceOnce(main, '  loading.hide();\n  updateInsets();', "  loading.hide();\n  performance.mark('garage-model');\n  updateInsets();");
  return replaceOnce(main, '  appReady = true;', "  appReady = true;\n  performance.mark('garage-ready');");
}

const builds = new Map();
for (const variant of variants) {
  const src = current ? null : variant === 'integrated' ? { ...checkout } : prototype(variant);
  if (src) {
    if (!compare && variant !== 'serial') writePatch(variant, src);
    src['src/main.js'] = markMain(src['src/main.js']);
  }
  for (const { name, base } of bases) {
    const outDir = join(out, `${name}-${variant}`);
    const plugin = {
      name: 'garage-waterfall',
      enforce: 'pre',
      transform(code, id) {
        for (const [file, contents] of Object.entries(src)) {
          if (id === resolve(file)) {
            assert.equal(code, checkout[file], `${file} changed during benchmark builds`);
            return { code: contents, map: null };
          }
        }
      },
    };
    if (!process.env.GARAGE_SKIP_BUILD) {
      await build({ base, plugins: src ? [plugin] : [], build: { outDir, manifest: true, emptyOutDir: true }, logLevel: 'error' });
    }
    const manifest = JSON.parse(readFileSync(join(outDir, '.vite/manifest.json'), 'utf8'));
    builds.set(`${name}-${variant}`, { base, outDir, manifest });
  }
}
if (process.env.GARAGE_BUILD_ONLY) process.exit(0);

assert.equal(process.env.CHROME_SLOTS, '1', 'Run with CHROME_SLOTS=1');
const release = await acquireChromeSlot();
const runs = [];
const servers = new Map();
const cfg = encodeConfig({ bike: 'sx125', paint: 1 });
const probes = [
  { profile: 'root', name: 'default', query: '', bike: 'xr650r' },
  { profile: 'pages', name: 'config-link', query: `cfg=${cfg}&cfgtab=wheels`, bike: 'sx125', open: true },
];
let browser;

function unique(sources, value, count) {
  assert.equal(sources.filter(source => source === value).length, count, value);
}

function assetPaths(manifest) {
  const panel = manifest['src/ui/configurator.js'];
  const bootKeys = [
    'src/sim/engine-sim.js', 'src/audio/engine-sound.js',
    ...['specs', 'physical', 'exhausts'].map(stem => {
      const match = Object.keys(manifest).filter(key => key.startsWith(`_${stem}-`));
      assert.equal(match.length, 1, stem);
      return match[0];
    }),
  ];
  return {
    bikes: Object.fromEntries(BIKES.map(({ id }) => [id, manifest[`src/bikes/${id}.js`].file])),
    panel: panel.file, css: panel.css[0],
    boot: bootKeys.map(key => manifest[key].file),
    ride: Object.values(manifest).filter(({ file }) => /(?:^|\/)(?:ride-|ground\.worker-|world-textures\.worker-)/.test(file)).map(({ file }) => file),
  };
}

async function test(variant, spec, pair) {
  if (process.env.GARAGE_CASE && process.env.GARAGE_CASE !== spec.name) return;
  const key = `${current ? 'current' : spec.profile}-${variant}`;
  const { base, manifest } = builds.get(key);
  const { origin } = servers.get(key);
  const assets = assetPaths(manifest);
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await page.setViewport(viewport);
    const gpu = await assertGpu(page);
    const cdp = await page.createCDPSession();
    const errors = [];
    const requests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.origin === origin) requests.push(url.pathname.slice(base.length));
    });
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const throttled = pair != null || spec.saveData;
    if (throttled) {
      await cdp.send('Network.emulateNetworkConditions', { offline: false, ...network });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    await page.evaluateOnNewDocument(({ saveData, slow, current, switchBeforePaint }) => {
      if (switchBeforePaint) {
        const observer = new MutationObserver(records => {
          const firstLoad = records.some(({ target }) => target.id === 'loading' && target.classList.contains('on') &&
            target.textContent.includes('Building Honda XR650R'));
          if (!firstLoad) return;
          observer.disconnect();
          performance.mark('garage-replacement-before-paint');
          window.__garageReplacement = window.__app.switchBike(switchBeforePaint);
        });
        observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
      }
      if (saveData) Object.defineProperty(navigator.connection, 'saveData', { value: true });
      if (slow) Object.defineProperty(navigator.connection, 'effectiveType', { value: '2g' });
      if (current) {
        const observer = new MutationObserver(records => {
          if (records.some(({ target }) => target.id === 'loading' && !target.classList.contains('on'))) {
            performance.mark('garage-model');
            observer.disconnect();
          }
        });
        observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
        function checkReady() {
          if (window.__ready) performance.mark('garage-ready');
          else requestAnimationFrame(checkReady);
        }
        requestAnimationFrame(checkReady);
      }
      window.__garageAudioContexts = 0;
      for (const name of ['AudioContext', 'webkitAudioContext']) {
        const Audio = window[name];
        if (!Audio) continue;
        window[name] = new Proxy(Audio, {
          construct(...args) {
            window.__garageAudioContexts++;
            return Reflect.construct(...args);
          },
        });
      }
    }, {
      saveData: !!spec.saveData, slow: !!spec.slow, current: !!current,
      switchBeforePaint: spec.raceBeforePaint ? spec.race : null,
    });

    let held;
    let waitForHeld;
    let waitForPostGuard;
    if (spec.race || spec.unlockWhileLoading) {
      const file = spec.race ? assets.bikes[spec.bike] : assets.panel;
      const url = origin + base + file;
      await page.setRequestInterception(true);
      waitForHeld = page.waitForRequest(url, { timeout: 20_000 });
      if (spec.race && !spec.raceBeforePaint && variant !== 'serial') {
        // Eligible startup requests the panel only after the initial paint and token check.
        waitForPostGuard = page.waitForRequest(origin + base + assets.css, { timeout: 20_000 });
      }
      page.on('request', request => {
        if (request.url() === url) held = request;
        else void request.continue();
      });
    }
    const blockedAsset = { bike: assets.bikes[spec.bike], panel: assets.panel, physical: assets.boot[3] }[spec.fail];
    if (blockedAsset) await cdp.send('Network.setBlockedURLs', { urls: [origin + base + blockedAsset] });
    await page.goto(`${origin}${base}?preload=0&${spec.query}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    if (spec.raceBeforePaint) {
      await page.waitForFunction(() => !!window.__garageReplacement, { timeout: 20_000 });
      await page.evaluate(() => window.__garageReplacement);
      await waitForHeld;
    } else if (spec.race) {
      await waitForHeld;
      await waitForPostGuard;
      await page.evaluate(id => window.__app.switchBike(id), spec.race);
    }
    if (spec.race) {
      if (current) {
        try {
          await page.waitForFunction(id => window.__ready && window.__app.config?.config?.bike === id,
            { timeout: 15_000 }, spec.race);
        } catch (error) {
          const state = await page.evaluate(() => ({
            ready: !!window.__ready, bike: window.__app.state.bikeId, config: window.__app.config?.config?.bike,
            marks: Object.fromEntries(performance.getEntriesByType('mark').map(e => [e.name, e.startTime])),
          }));
          console.error(key, spec.name, 'original request still held', state, errors);
          throw error;
        }
      }
      const originalUrl = held.url();
      await held.continue();
      await page.waitForFunction(url => performance.getEntriesByName(url, 'resource').length, { timeout: 15_000 }, originalUrl);
    }
    if (spec.unlockWhileLoading) {
      await waitForHeld;
      await page.waitForFunction(() => window.__app.model, { timeout: 20_000 });
      assert.deepEqual(await page.evaluate(() => [!!window.__ready, window.__garageAudioContexts]), [false, 0]);
      await page.keyboard.press('s');
      await page.waitForFunction(() => window.__app.soundUnlocked, { timeout: 15_000 });
      await held.continue();
    }

    try {
      await page.waitForFunction(() => window.__ready && performance.getEntriesByName('garage-ready').length, { timeout: 20_000 });
    } catch (error) {
      const startup = await page.evaluate(() => ({
        ready: window.__ready, model: window.__app?.state.bikeId,
        marks: Object.fromEntries(performance.getEntriesByType('mark').map(e => [e.name, e.startTime])),
      }));
      console.error(key, spec.name, startup, errors, requests);
      throw error;
    }
    const requestsAtReady = requests.slice();
    const data = await page.evaluate(() => {
      const app = window.__app;
      const config = app.config;
      return {
        marks: Object.fromEntries(performance.getEntriesByType('mark').map(e => [e.name, e.startTime])),
        resources: performance.getEntriesByType('resource').map(e => ({
          url: e.name, start: e.startTime, end: e.responseEnd, bytes: e.transferSize, body: e.encodedBodySize,
        })),
        model: app.model?.id,
        name: app.model?.name,
        state: app.state.bikeId,
        mode: app.state.mode,
        config: config?.config?.bike,
        cfgPaint: config?.config?.paint,
        color: app.state.colorIndex,
        cfgOpen: config?.panel?.isOpen,
        cfgTab: config?.panel?.tab,
        panelDisabled: document.querySelector('.cfg-mode').disabled,
        reportError: window.__report?.error,
        saveData: navigator.connection?.saveData,
        effectiveType: navigator.connection?.effectiveType,
        audio: { contexts: window.__garageAudioContexts, unlocked: app.soundUnlocked },
      };
    });
    assert.equal(data.reportError, undefined);
    if (spec.raceBeforePaint) assert.ok(data.marks['garage-replacement-before-paint'] < data.marks['garage-model']);
    if (spec.unlockWhileLoading) assert.deepEqual(data.audio, { contexts: 1, unlocked: true });
    else assert.deepEqual(data.audio, { contexts: 0, unlocked: false });
    assert.equal(data.model, spec.race || spec.bike);
    assert.equal(data.state, spec.race || spec.bike);
    assert.equal(data.mode, 'garage');
    assert.equal(/placeholder/i.test(data.name), spec.fail === 'bike');
    assert.equal(data.panelDisabled, spec.fail === 'panel');
    if (!spec.fail) assert.equal(data.config, data.state);
    if (spec.open) {
      assert.equal(data.cfgTab, 'wheels');
      assert.equal(data.cfgOpen, true);
      if (spec.bike === 'sx125') assert.equal(data.cfgPaint, 1);
    }
    if (!spec.fail) assert.deepEqual(errors, []);
    if (spec.fail === 'bike') assert.ok(errors.some(e => e.includes('[app] building')));
    if (spec.fail === 'panel') assert.ok(errors.some(e => e.includes('[app] configurator failed to start')));
    if (spec.fail === 'physical') {
      assert.ok(data.config, 'Missing the configurator after physical module failure');
      await page.keyboard.press('s');
      await page.waitForFunction(() => window.__app.soundUnlocked, { timeout: 15_000 });
      assert.equal(await page.evaluate(() => window.__app.sound.engine), 'legacy');
    }
    if (!spec.open && !spec.fail && !spec.race && !spec.shot) {
      await page.tap('.cfg-mode');
      assert.equal(await page.evaluate(() => window.__app.config.panel.isOpen), true);
    }
    for (const id of Object.keys(assets.bikes)) {
      if (assets.bikes[id] !== blockedAsset) unique(requests, assets.bikes[id], id === spec.bike || id === spec.race ? 1 : 0);
    }
    for (const file of [assets.panel, assets.css]) {
      if (file !== blockedAsset) unique(requests, file, 1);
    }
    for (const file of assets.ride) unique(requests, file, 0);

    const timing = file => data.resources.find(({ url }) => url === origin + base + file);
    const bike = timing(assets.bikes[spec.bike]);
    const panel = timing(assets.panel);
    const css = timing(assets.css);
    const optional = assets.boot.map(timing);
    const model = data.marks['garage-model'];
    const ready = data.marks['garage-ready'];
    const total = data.resources.reduce((bytes, e) => bytes + e.bytes, 0);
    assert.ok(model && ready);
    assert.ok(spec.fail || (bike && panel && css && optional.every(Boolean)));
    const starts = { bike: bike?.start, panel: panel?.start, css: css?.start, optional: Math.min(...optional.filter(Boolean).map(e => e.start)) };
    const ends = { bike: bike?.end, panel: panel?.end, css: css?.end, optional: Math.max(...optional.filter(Boolean).map(e => e.end)) };
    const cssOverlap = Math.max(0, Math.min(ends.bike, ends.css) - Math.max(starts.bike, starts.css)) || 0;
    const jsOverlap = Math.max(0, Math.min(ends.bike, ends.panel) - Math.max(starts.bike, starts.panel)) || 0;
    if (spec.saveData) assert.equal(data.saveData, true);
    if (spec.slow) assert.equal(data.effectiveType, '2g');
    if (spec.saveData || spec.slow || spec.shot) {
      assert.ok(starts.bike >= ends.optional && starts.css >= (current ? ends.bike : model));
    }
    if (pair != null && variant === 'serial') assert.ok(starts.bike >= ends.optional && starts.css >= model);
    if (pair != null && variant === 'paired') assert.ok(starts.bike >= ends.optional && cssOverlap > 0);
    if (pair != null && ['early-bike', 'integrated'].includes(variant)) assert.ok(starts.bike < ends.optional && starts.css >= ends.optional);
    const run = { key, pair, spec, gpu, network: throttled ? network : null, viewport, model, ready, starts, ends, cssOverlap, jsOverlap, total, requestsAtReady, requests, errors, data };
    runs.push(run);
    writeFileSync(join(out, 'waterfall.json'), JSON.stringify(runs, null, 2));
    console.log(`${key} ${spec.name} p${pair ?? '-'} model=${Math.round(model)} ready=${Math.round(ready)} cssOverlap=${Math.round(cssOverlap)} jsOverlap=${Math.round(jsOverlap)} bytes=${total} requests=${requestsAtReady.length}`);
    return run;
  } finally {
    await context.close();
  }
}

try {
  for (const [key, { base, outDir }] of builds) {
    const server = await preview({ base, build: { outDir }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
    servers.set(key, { server, origin: 'http://127.0.0.1:' + server.httpServer.address().port });
  }
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  if (current) {
    for (const spec of probes) await test('current', spec);
  }
  for (let pair = 0; !current && pair < repeats; pair++) {
    for (const spec of probes) {
      const order = Array.from({ length: variants.length }, (_, i) => variants[(pair + i) % variants.length]);
      for (const variant of order) await test(variant, spec, pair);
    }
  }
  // Use --current for the separate fault, cancellation and fallback probes.
  for (const variant of compare ? [] : variants) {
    await test(variant, { ...probes[1], name: 'save-data', saveData: true });
    await test(variant, { ...probes[0], name: 'slow-connection', slow: true });
    await test(variant, { ...probes[0], name: 'shot', query: 'shot=1', shot: true });
    await test(variant, { ...probes[1], name: 'explicit-bike', query: `bike=tomos_apn6&cfg=${cfg}&cfgtab=wheels`, bike: 'tomos_apn6' });
    await test(variant, { ...probes[0], name: 'cancelled-build', race: 'tomos_apn6' });
    if (current) await test(variant, { ...probes[0], name: 'cancelled-before-paint', race: 'tomos_apn6', raceBeforePaint: true });
    await test(variant, { ...probes[0], name: 'unlock-with-panel-pending', unlockWhileLoading: true });
    await test(variant, { ...probes[0], name: 'bad-bike-module', fail: 'bike' });
    await test(variant, { ...probes[0], name: 'bad-panel-module', fail: 'panel' });
    await test(variant, { ...probes[0], name: 'bad-physical-module', fail: 'physical' });
  }
  assert.ok(runs.length, 'No browser cases matched GARAGE_CASE');
} finally {
  await browser?.close();
  for (const { server } of servers.values()) await server.close();
  release();
}
