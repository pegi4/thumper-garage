// Memory soak of the whole app in one page (run by hand, about 15 minutes, real GPU; not in the quick suite):
//
//   node tools/memory-soak.mjs [--only bikes,ride,sound,quality,shop,long] [--seconds 240] [--out soak.json] [--heap DIR]
//
// Every cycle ends in the same state, then forces a full GC over CDP and reads the JS heap, ArrayBuffers, DOM nodes,
// listeners, live audio contexts / worklet nodes / workers, renderer.info, the WebGL bytes the page has allocated
// and not deleted (counted at the WebGL calls: textures, render targets, renderbuffers, buffers) and the resident
// size of the renderer and GPU processes. A leak is growth that goes on after the first (warm-up) cycle.
// Exit code 1 when a counter climbs in every later cycle of a phase. --heap writes snapshots after the warm-up and
// at the end of each phase.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';
import { BIKES } from '../src/bikes/registry.js';

const opt = { only: 'bikes,ride,sound,quality,shop,long', seconds: '240', out: '', heap: '' };
for (let i = 2; i < process.argv.length; i += 2) opt[process.argv[i].slice(2)] = process.argv[i + 1];
const phases = opt.only.split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const root = path.resolve(import.meta.dirname, '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
await server.listen();
const release = await acquireChromeSlot();
let browser;
const errors = [], rows = [], report = { rows, sizes: {}, errors };
let bad = 0;

/** Runs in the page before the app: counts what is alive without keeping it alive. */
function instrument() {
  const live = window.__live = { contexts: new Set(), nodes: [], workers: new Set(), gl: new Map() };
  for (const name of ['AudioContext', 'AudioWorkletNode', 'Worker']) {
    const Base = window[name];
    if (!Base) continue;
    window[name] = class extends Base {
      constructor(...a) {
        super(...a);
        const ref = new WeakRef(this);
        if (name === 'AudioWorkletNode') live.nodes.push(ref);
        else live[name === 'Worker' ? 'workers' : 'contexts'].add(ref);
        if (name === 'Worker') this.__ref = ref;
      }
      terminate() { live.workers.delete(this.__ref); return super.terminate(); }
    };
    if (name !== 'Worker') delete window[name].prototype.terminate;
  }
  const P = WebGL2RenderingContext.prototype, bound = new Map(), wrap = (k, f) => { const o = P[k]; P[k] = function (...a) { const r = o.apply(this, a); f(this, a, r); return r; }; };
  const face = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  let unit = 0;
  const texels = {
    0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x8229: 1, 0x822b: 2, 0x822d: 2, 0x822f: 4, 0x822e: 4, 0x8230: 8, 0x8051: 3, 0x8c41: 3, 0x8c3a: 4, 0x8c3d: 4,
    0x81a5: 2, 0x81a6: 4, 0x88f0: 4, 0x8cac: 4, 0x8cad: 8, 0x8d48: 1, 0x8059: 4, 0x8d7c: 4, 0x8d70: 16, 0x8d76: 8, 0x8235: 4, 0x8236: 4,
  };
  const other = live.unknown = {};
  const px = (f) => texels[f] ?? (other[f.toString(16)] = 4);
  const put = (obj, kind, bytes, info, key = 0) => {
    if (!obj) return;
    let e = live.gl.get(obj.__id ??= ++unit + ':' + kind);
    if (!e || e.kind !== kind) live.gl.set(obj.__id, e = { kind, parts: {}, info });
    e.parts[key] = bytes; e.info = info; e.bytes = Object.values(e.parts).reduce((a, b) => a + b, 0);
  };
  let active = 0x84c0;
  wrap('activeTexture', (g, [u]) => { active = u; });
  wrap('bindTexture', (g, [t, o]) => bound.set(active + ':' + t, o));
  const tex = (t) => bound.get(active + ':' + face(t));
  wrap('texStorage2D', (g, [t, levels, f, w, h]) => { let n = 0; for (let l = 0; l < levels; l++) n += Math.max(1, w >> l) * Math.max(1, h >> l); put(tex(t), 'texture', n * px(f) * (t === 0x8513 ? 6 : 1), `${w}x${h} f${f.toString(16)} mips${levels}`); });
  wrap('texStorage3D', (g, [t, levels, f, w, h, d]) => { let n = 0; for (let l = 0; l < levels; l++) n += Math.max(1, w >> l) * Math.max(1, h >> l) * d; put(tex(t), 'texture', n * px(f), `${w}x${h}x${d} f${f.toString(16)}`); });
  wrap('texImage2D', (g, a) => { const [t, l, f] = a, w = a.length > 6 ? a[3] : a[5]?.width, h = a.length > 6 ? a[4] : a[5]?.height; put(tex(t), 'texture', (w * h || 0) * px(f), `${w}x${h} f${f.toString(16)}`, t + ':' + l); });
  wrap('generateMipmap', (g, [t]) => { const e = live.gl.get(tex(t)?.__id); if (e && !/mips/.test(e.info)) { e.parts.mips = (e.parts[t + ':0'] || 0) / 3; e.bytes = Object.values(e.parts).reduce((a, b) => a + b, 0); } });
  wrap('bindRenderbuffer', (g, [t, o]) => bound.set('rb', o));
  wrap('renderbufferStorage', (g, [, f, w, h]) => put(bound.get('rb'), 'renderbuffer', w * h * px(f), `${w}x${h} f${f.toString(16)}`));
  wrap('renderbufferStorageMultisample', (g, [, s, f, w, h]) => put(bound.get('rb'), 'renderbuffer', w * h * px(f) * Math.max(1, s), `${w}x${h} f${f.toString(16)} msaa${s}`));
  wrap('bindBuffer', (g, [t, o]) => bound.set('b' + t, o));
  wrap('bufferData', (g, [t, d]) => put(bound.get('b' + t), 'buffer', typeof d === 'number' ? d : d?.byteLength || 0, ''));
  for (const k of ['deleteTexture', 'deleteRenderbuffer', 'deleteBuffer']) wrap(k, (g, [o]) => { if (o) live.gl.delete(o.__id); });
}

try {
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: [...GPU_ARGS, '--enable-precise-memory-info'] });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(instrument);
  await page.setViewport({ width: 1728, height: 1117, deviceScaleFactor: 2 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const E = (fn, ...a) => page.evaluate(fn, ...a);
  const cdp = await page.createCDPSession();
  await cdp.send('HeapProfiler.enable'); await cdp.send('Performance.enable');

  // ── measuring ──
  const processes = () => {
    const kids = new Map();
    for (const pid of fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
      try { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'), pp = s.slice(s.lastIndexOf(')') + 2).split(' ')[1]; kids.set(pp, [...(kids.get(pp) || []), pid]); } catch { /* gone */ }
    }
    const out = { renderer: 0, gpu: 0 }, walk = (pid) => {
      for (const k of kids.get(pid) || []) {
        try {
          const cmd = fs.readFileSync(`/proc/${k}/cmdline`, 'utf8'), rss = +/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${k}/status`, 'utf8'))?.[1] / 1024;
          if (cmd.includes('--type=renderer')) out.renderer = Math.max(out.renderer, rss); else if (cmd.includes('--type=gpu-process')) { out.gpu = Math.max(out.gpu, rss); out.gpuPid = k; }
        } catch { /* gone */ }
        walk(k);
      }
    };
    walk(String(browser.process().pid));
    try { out.vram = +new RegExp(`\\s${out.gpuPid}\\s.*?(\\d+)MiB`).exec(execFileSync('nvidia-smi', { encoding: 'utf8' }))?.[1] || null; } catch { out.vram = null; }
    return out;
  };
  const measure = async (phase, cycle) => {
    await sleep(1200);
    for (let i = 0; i < 4; i++) { await cdp.send('HeapProfiler.collectGarbage'); await sleep(200); }
    const heap = await cdp.send('Runtime.getHeapUsage'), m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const p = await E(() => {
      const l = window.__live, r = window.__app.viewer.renderer, sum = { texture: 0, renderbuffer: 0, buffer: 0 };
      for (const e of l.gl.values()) sum[e.kind] += e.bytes;
      l.nodes = l.nodes.filter((x) => x.deref());
      for (const x of l.workers) if (!x.deref()) l.workers.delete(x);
      const mb = (n) => +(n / 1048576).toFixed(1);
      return { geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs.length, glTex: mb(sum.texture), glRb: mb(sum.renderbuffer), glBuf: mb(sum.buffer),
        contexts: [...l.contexts].filter((x) => x.deref() && x.deref().state !== 'closed').length, worklets: l.nodes.length, workers: l.workers.size,
        pr: window.__app.viewer.pixelRatio, quality: window.__app.viewer.quality };
    });
    const proc = processes(), mb = (n) => +(n / 1048576).toFixed(1);
    const row = { phase, cycle, heap: mb(heap.usedSize), arrays: mb(heap.backingStorageSize ?? 0), nodes: m.Nodes, listeners: m.JSEventListeners, ...p, rss: Math.round(proc.renderer), gpuRss: Math.round(proc.gpu), vram: proc.vram };
    rows.push(row);
    console.log(Object.entries(row).map(([k, v]) => (k === 'phase' || k === 'cycle' ? v : `${k}=${v}`)).join(' '));
    if (opt.out) fs.writeFileSync(opt.out, JSON.stringify(report, null, 1));
    return row;
  };
  const snapshot = async (name) => {
    if (!opt.heap) return;
    fs.mkdirSync(opt.heap, { recursive: true });
    const file = fs.createWriteStream(path.join(opt.heap, `${name}.heapsnapshot`)), chunk = ({ chunk: c }) => file.write(c);
    cdp.on('HeapProfiler.addHeapSnapshotChunk', chunk);
    await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    cdp.off('HeapProfiler.addHeapSnapshotChunk', chunk);
    await new Promise((r) => file.end(r));
  };
  /** Steady GPU bytes by owner: textures found by walking the app's objects, geometry by scene branch. */
  const sizes = async (name) => {
    const s = report.sizes[name] = await E(() => {
      const app = window.__app, v = app.viewer, gl = window.__live.gl, props = v.renderer.properties, named = new Map();
      const seen = new Set(), queue = [[v, 'viewer'], [app.ride, 'ride']];
      for (let i = 0; i < queue.length && i < 400000; i++) {
        const [o, at] = queue[i];
        if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o) || o instanceof Node || o === window) continue;
        seen.add(o);
        if (o.isTexture || o.isRenderTarget) for (const x of Object.values(props.get(o) || {}).flat()) if (x?.__id && !named.has(x.__id)) named.set(x.__id, at + (o.name ? ` "${o.name}"` : ''));
        const entries = o instanceof Map ? [...o].map(([k, x]) => [typeof k === 'string' ? k : '*', x]) : o instanceof Set ? [...o].map((x) => ['*', x]) : Object.keys(o).map((k) => [k, o[k]]);
        for (const [k, x] of entries) if (x && typeof x === 'object' && k !== 'parent') queue.push([x, x.isObject3D && x.name ? `${at.split('/')[0]}/${x.name}` : `${at}.${k}`.slice(-90)]);
      }
      const list = [...gl].filter(([, e]) => e.kind !== 'buffer').map(([id, e]) => ({ mb: +(e.bytes / 1048576).toFixed(1), kind: e.kind, info: e.info, owner: named.get(id) || '?' }));
      const branch = (node) => { const a = new Set(); node?.traverse((o) => { if (o.geometry) for (const x of [o.geometry.index, ...Object.values(o.geometry.attributes)]) a.add((x?.isInterleavedBufferAttribute ? x.data : x)?.array); if (o.instanceMatrix) a.add(o.instanceMatrix.array); }); a.delete(undefined); return +([...a].reduce((n, x) => n + x.byteLength, 0) / 1048576).toFixed(1); };
      list.push({ mb: branch(app.model.root), kind: 'geometry', info: '', owner: 'bike' });
      if (app.ride?.world) list.push({ mb: branch(app.ride.world.group), kind: 'geometry', info: '', owner: 'world' });
      const c = v.renderer.domElement;
      list.push({ mb: +(c.width * c.height * 4 * 3 / 1048576).toFixed(1), kind: 'canvas (estimate, no msaa)', info: `${c.width}x${c.height}`, owner: 'swap chain + depth', antialias: v.renderer.getContext().getContextAttributes().antialias });
      list.sort((a, b) => b.mb - a.mb);
      const total = {}; for (const e of gl.values()) total[e.kind] = (total[e.kind] || 0) + e.bytes / 1048576;
      return { total, unknownFormats: window.__live.unknown, top: list.slice(0, 24) };
    });
    console.log(`\n${name}: ${JSON.stringify(s.total)} unknown ${JSON.stringify(s.unknownFormats)}`);
    for (const x of s.top) console.log(`  ${String(x.mb).padStart(6)} MB  ${x.kind}  ${x.info}  ${x.owner}${x.antialias ? ' antialias' : ''}`);
  };

  /** Counters that keep climbing after the warm-up cycle. Rows are compared at the same state only. */
  const verdict = (phase, rs) => {
    // heap: V8 keeps compiling code for a few rounds (about 1.5 MB per round of 13 bikes, no new objects in a snapshot).
    // worklets: Chrome holds every AudioWorkletNode until the page closes, so what they retain (arrays, listeners) counts.
    const limits = { heap: 3, arrays: 0.5, nodes: 5, listeners: 0.5, geometries: 0.5, textures: 0, programs: 0, glTex: 0.1, glRb: 0.1, glBuf: 0.1, contexts: 0, worklets: Infinity, workers: 0 };
    const s = rs.slice(1), leaks = [];
    for (const [k, slack] of Object.entries(limits)) {
      const d = s.slice(1).map((r, i) => r[k] - s[i][k]), total = s.at(-1)[k] - s[0][k];
      if (d.length && total / d.length > slack && d.every((x) => x > 0)) leaks.push(`${k} +${(total / d.length).toFixed(1)}/cycle`);
    }
    const drift = Object.keys(limits).map((k) => `${k} ${s[0][k]}→${s.at(-1)[k]}`).join(' · ');
    console.log(`${leaks.length ? 'LEAK' : 'OK  '} ${phase}: ${leaks.join(', ') || 'no steady growth'}  (${drift})\n`);
    if (leaks.length) bad++;
  };

  // ── driving ──
  const sw = (id) => E((id) => window.__app.switchBike(id), id);
  const mode = async (m) => { await E((m) => window.__app.setMode(m), m); await page.waitForFunction((m) => window.__app.state.mode === m && (m !== 'ride' || window.__app.rideActive), { timeout: 90000 }, m); };
  const url = `http://127.0.0.1:${server.httpServer.address().port}/?quality=high&bike=${BIKES[0].id}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready, { timeout: 120000 });
  console.log(await assertGpu(page));
  await page.mouse.click(900, 60); // the gesture that allows sound
  await E(() => window.__app.engine.start()); await sleep(2500);
  console.log('engine running', await E(() => [window.__app.engine.sim.running, window.__app.sound?.kind]));
  await E(() => window.__app.engine.stop());
  await sleep(3000);
  await measure('start', 0);
  await sizes('garage');

  if (phases.includes('bikes')) {
    const rs = [];
    for (let c = 0; c < 4; c++) {
      if (c === 1) await snapshot('bikes-a');
      for (const b of [...BIKES.slice(1), BIKES[0]]) { await sw(b.id); await sleep(350); }
      rs.push(await measure('bikes', c));
    }
    await snapshot('bikes-b');
    verdict('bikes', rs);
  }

  if (phases.includes('ride')) {
    const by = [[], []], pair = [BIKES[0].id, 'xr650r'].map((id, i) => (i && id === BIKES[0].id ? BIKES[1].id : id));
    for (let c = 0; c < 8; c++) {
      if (c === 2) await snapshot('ride-a');
      await sw(pair[c % 2]); await mode('ride');
      for (const m of ['trial', 'free', 'trial']) {
        await E((m) => { const r = window.__app.ride; r.startMode(m); }, m);
        await page.keyboard.down('ArrowUp'); await sleep(4000); await page.keyboard.up('ArrowUp');
        await E(() => window.__app.ride.phys._crash('soak')); await sleep(2600);
        await E(() => window.__app.ride.reset()); await sleep(400);
      }
      if (c === 1) await sizes('ride');
      await mode('garage'); await sleep(1500);
      by[c % 2].push(await measure('ride', `${c} ${pair[c % 2]}`));
    }
    await snapshot('ride-b');
    by.forEach((rs, i) => verdict(`ride ${pair[i]}`, rs));
  }

  if (phases.includes('sound')) {
    const rs = [];
    await sw(BIKES[0].id);
    for (let c = 0; c < 10; c++) {
      if (c === 1) await snapshot('sound-a');
      await E(() => window.__app.engine.start()); await sleep(2200);
      await E(async (c) => {
        const s = window.__app.sound, wait = (ms) => new Promise((r) => setTimeout(r, ms));
        s.setVolume(0.3 + 0.05 * c); s.setMuted(true); s.setMuted(false);
        for (const l of ['side', 'rider', 'exhaust', s.prefListener]) { s.setListener(l); await wait(150); }
        for (const sp of ['phone', 'full']) { s.setSpeaker(sp); await wait(100); }
        for (const o of s.exhaustOptions().slice(0, 3).reverse()) { s.setExhaust(o.id); await wait(250); }
        for (const o of s.intakeOptions().slice(0, 2).reverse()) { s.setIntake(o.id); await wait(250); }
        for (const x of ['backfire', 'shift', 'land']) s.sfx(x, 0.8);
        await s.setEngine('legacy'); await wait(500); await s.setEngine('physical'); await wait(500);
      }, c);
      await E(() => window.__app.engine.stop()); await sleep(2500);
      rs.push(await measure('sound', c));
    }
    await snapshot('sound-b');
    verdict('sound', rs);
  }

  if (phases.includes('quality')) { // a slow machine steps the quality down and up again by itself
    const rs = [];
    for (let c = 0; c < 5; c++) {
      for (const q of ['medium', 'low', 'high']) { await E((q) => window.__app.viewer.setQuality(q), q); await sleep(900); }
      rs.push(await measure('quality', c));
    }
    verdict('quality', rs);
  }

  if (phases.includes('shop')) {
    const rs = [];
    await sw('xr650r');
    for (let c = 0; c < 10; c++) {
      if (c === 1) await snapshot('shop-a');
      await E(async () => {
        const a = window.__app, wait = (ms) => new Promise((r) => setTimeout(r, ms));
        a.config.open(); await wait(400);
        for (const seed of [1, 2, 3]) { await a.config.random(seed); await wait(700); } // the same three builds every cycle
        a.config.reset(); await wait(700); a.config.close();
        await a.setMode('explode');
        for (const l of [1, 2, 3, 4, 0]) { a.setLayer(l); await wait(200); }
        for (const p of a.model.parts.slice(0, 5)) { a.select(p.id); await wait(80); }
        a.select(null); a.isolateGroup('engine'); await wait(150); a.clearIsolation();
        await a.setMode('garage'); a.setXray(true); await wait(300); a.setXray(false); await wait(1200);
      });
      await sleep(1500);
      rs.push(await measure('shop', c));
    }
    await snapshot('shop-b');
    verdict('shop', rs);
  }

  if (phases.includes('long')) {
    const rs = [];
    await sw(BIKES[0].id); await mode('ride');
    await E(() => { const r = window.__app.ride; r.startMode('free'); r.setAutopilot(true); });
    const cycles = Math.round(+opt.seconds / 30);
    for (let c = 0; c <= cycles; c++) {
      if (c === 1) await snapshot('long-a');
      await sleep(c ? 30000 : 8000);
      rs.push(await measure('long', c));
    }
    await snapshot('long-b');
    console.log('ride', await E(() => ({ trip: window.__app.ride.trip, fps: window.__app.viewer.stats.fps, crashes: window.__app.ride.game.crashes })));
    await sizes('ride-long');
    await mode('garage'); await sleep(1500); await measure('after', 0);
    verdict('long', rs);
  }
  if (errors.length) console.log(`page errors (${errors.length}):\n${[...new Set(errors)].slice(0, 10).join('\n')}`);
} finally {
  if (opt.out) fs.writeFileSync(opt.out, JSON.stringify(report, null, 1));
  await browser?.close(); release(); await server.close();
}
process.exit(bad ? 1 : 0);
