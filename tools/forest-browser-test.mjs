// The forest road in the real app: in from the garage's Ride menu, a minute by keys, a fall, the timed run, both kinds of
// weather, out again. Listens to what the page plays and looks at what is left in memory.
//   node tools/forest-browser-test.mjs [folder for pictures]          one Chrome, about three minutes
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = process.argv[2] || 'build/forest-browser';
mkdirSync(out, { recursive: true });
const release = await acquireChromeSlot();
let server, browser;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  server = await createServer({ cacheDir: 'build/.vite-forest-browser', logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: [...GPU_ARGS, '--mute-audio', '--js-flags=--expose-gc'], protocolTimeout: 240000 });
  const page = await browser.newPage(), errors = [], asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => { if (/\/src\/forest\//.test(r.url())) asked.push(r.url()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => { // everything the page plays, in blocks of 1024 samples: loudness and the sharpest corner in the wave
    // (in the audio thread: a listener on the page's own thread would hear its pauses as pops)
    const connect = AudioNode.prototype.connect, code = `registerProcessor('ear', class extends AudioWorkletProcessor { constructor() { super(); this.a = this.b = this.s = this.k = this.m = this.n = 0; }
      process([i]) { const c = i[0]; if (c) { for (const x of c) { this.s += x * x; this.k = Math.max(this.k, Math.abs(x - 2 * this.a + this.b)); this.m = Math.max(this.m, Math.abs(x)); this.b = this.a; this.a = x; } if ((this.n += c.length) >= 1024) { this.port.postMessage([this.s / this.n, this.k, this.m]); this.s = this.k = this.m = this.n = 0; } } return true; } })`;
    window.__heard = [];
    AudioNode.prototype.connect = function (d, ...a) {
      const r = connect.call(this, d, ...a), c = this.context; if (!(d instanceof AudioDestinationNode) || c instanceof OfflineAudioContext ) return r; const before = c.__last, first = !before; c.__last = this; if (c.__ear) { try { before.disconnect(c.__ear); } catch { /* gone already */ } connect.call(this, c.__ear); } if (!first) return r; // the sound hub puts its limiter behind the engine later: the last one in line counts
      c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))).then(() => { const n = new AudioWorkletNode(c, 'ear', { numberOfOutputs: 0 }); n.port.onmessage = (e) => { window.__heard.push([performance.now(), Math.sqrt(e.data[0]), e.data[1], e.data[2]]); if (window.__heard.length > 9000) window.__heard.splice(0, 3000); }; c.__ear = n; connect.call(c.__last, n); }, () => {}); // (the page went away)
      return r;
    };
  });
  const open = async (query) => { await page.goto(base + query); await page.waitForFunction(() => window.__ready, { timeout: 90000 }); };
  const riding = () => page.waitForFunction(() => window.__forest && !window.__forest.loading && window.__forest.rider, { timeout: 120000 });
  const st = () => page.evaluate(() => { const f = window.__forest, o = f.rider.out; return { s: o.s, d: o.d, kmh: o.kmh, gear: o.gear, rpm: o.rpm, crashed: o.crashed, running: f.engine.running, mood: f.set.mood, fps: f.fps, open: f.ui.open, clock: f.ui.time.textContent, ...f.stats, splashes: f.wx?.splashes || 0 }; });
  const heard = (seconds) => page.evaluate((s) => { const t = performance.now() - s * 1000, L = window.__heard.filter((x) => x[0] > t); return { n: L.length, rms: Math.sqrt(L.reduce((a, x) => a + x[1] ** 2, 0) / Math.max(1, L.length)), kink: Math.max(0, ...L.map((x) => x[2])), top: Math.max(0, ...L.map((x) => x[3])) }; }, seconds);
  const kept = async () => { for (let i = 0; i < 3; i++) { await page.evaluate(() => window.gc?.()); await wait(400); } const m = await page.metrics(); return { heap: m.JSHeapUsedSize / 1e6, nodes: m.Nodes, canvases: await page.evaluate(() => document.querySelectorAll('canvas').length), ...(await page.evaluate(() => ({ geometries: window.__app.viewer.renderer.info.memory.geometries, textures: window.__app.viewer.renderer.info.memory.textures }))) }; };
  const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

  // ── from the garage, through the Ride menu ──
  await open('?bike=xr650r&lang=en');
  await assertGpu(page);
  assert.equal(asked.length, 0, 'the garage loads nothing of the forest');
  await wait(1500); const before = await kept();
  await page.evaluate(() => window.__app.setMode('ride'));
  await page.waitForFunction(() => window.__app.rideActive, { timeout: 120000 }); await wait(800);
  assert.equal(asked.length, 0, 'the trail neither'); await shot('ride-menu');
  await page.click('.thg-menu .forest'); await wait(300);
  await riding(); assert.ok(asked.length > 5); await wait(1500);
  let s = await st(); assert.ok(s.running, 'the engine starts by itself'); assert.ok(s.kmh < 1 && !s.open); assert.equal(await page.evaluate(() => window.__app.viewer._running), false, 'the garage rests'); await shot('rain');
  assert.match(page.url(), /ride=forest/);
  let ear = await heard(1); assert.ok(ear.n > 5 && ear.rms > 0.01, `engine at idle ${ear.rms}`);

  // ── a minute by keys, a little steering ──
  await page.keyboard.down('KeyW'); const from = await st(); let top = 0, wide = 0, seen = new Set();
  for (let i = 0; i < 20; i++) { await wait(2600); const key = i % 2 ? 'KeyA' : 'KeyD'; await page.keyboard.down(key); await wait(350); await page.keyboard.up(key); s = await st(); top = Math.max(top, s.kmh); wide = Math.max(wide, Math.abs(s.d)); seen.add(s.gear); if (i === 9) await shot('riding'); }
  ear = await heard(20); const way = (s.s - from.s + 2916) % 2916;
  console.log(`60 s: ${way.toFixed(0)} m, top ${top.toFixed(0)} km/h, gears ${[...seen].join(' ')}, ${s.crashes} falls, ${s.fps?.toFixed(0)} pictures/s, ${s.splashes} splashes, sound ${(20 * Math.log10(ear.rms)).toFixed(1)} dBFS, sharpest corner ${ear.kink.toFixed(3)}`);
  assert.ok(way > 700 && top > 60 && seen.size >= 3); assert.equal(s.crashes, 0, 'short presses do not throw anybody off'); assert.ok(s.splashes > 0); assert.ok(ear.rms > 0.03); assert.ok(s.fps > 50, `${s.fps} pictures/s`); const drive = ear.kink, pops = {};

  // ── off the road, down, and on again ──
  await page.evaluate(() => { window.__forest._place(1440, { speed: 18 }); }); await wait(500); // where the wood stands close on both sides
  await page.keyboard.down('KeyD'); await page.waitForFunction(() => window.__forest.stats.crashes > 0, { timeout: 12000 }); await page.keyboard.up('KeyD'); await wait(700); await shot('fall');
  await page.waitForFunction(() => window.__forest.stats.restarts > 0, { timeout: 4000 }); await wait(3500); s = await st(); assert.ok(!s.crashed && s.kmh > 15, 'riding again'); ear = await heard(2.5); pops.on = ear.kink; const loud = (await heard(7)).top; assert.ok(loud <= 1, `the thump of the fall clips: ${loud}`);
  await page.keyboard.up('KeyW');

  // ── menu: still picture, quiet engine, other weather, R ──
  await page.keyboard.press('Escape'); await wait(700); assert.ok((await st()).open); const still = (await st()).menuDraws; await wait(1200); s = await st(); assert.equal(s.menuDraws, still, 'an open menu draws nothing new'); await shot('menu');
  ear = await heard(3); assert.ok(ear.rms > 0.005); pops.menu = ear.kink; const frozen = s.s; await wait(500); assert.equal((await st()).s, frozen, 'nobody rides under the menu');
  await page.click('.fr-menu [data-set=sun]'); await wait(1200); assert.equal((await st()).mood, 'sun'); await page.keyboard.press('Escape'); await wait(400); assert.ok(!(await st()).open); await page.keyboard.down('KeyW'); await wait(5000); await shot('sun'); await page.keyboard.up('KeyW');
  // the water the wheels feel is the water the tarmac shader draws: the same lines of ground.js, run on the graphics card at 512 places
  const water = await page.evaluate(async () => {
    const [{ depth }, { COMMON }] = await Promise.all([import('/src/forest/track.js'), import('/src/forest/shade.js')]), src = await (await fetch('/src/forest/ground.js')).text(), line = (a, b) => { const i = src.indexOf(a); return i < 0 ? 'missing' : src.slice(i, src.indexOf(b, i) + b.length); };
    const N = 512, c = document.createElement('canvas'), gl = c.getContext('webgl2'), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, '#version 300 es\n' + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, `${COMMON} in vec2 a; out float vD; const float uHalf=2.35; void main(){ float s=a.x,d=a.y,e=uHalf-abs(d); vec2 p=a; ${line('float wob=', 'e+=wob;')} float tr=exp(-pow((abs(d)-.95)/.42,2.)); ${line('vec2 pw=p', ';')} ${line('vec2 lw=', 'edge=smoothstep(.9,.1,e);')} vD=low+tr*.075+edge*.085-.612; gl_Position=vec4(0.); }`)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision highp float; out vec4 o; void main(){ o=vec4(0.); }')); gl.transformFeedbackVaryings(p, ['vD'], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
    const at = new Float32Array(N * 2); for (let i = 0; i < N; i++) { at[i * 2] = (i * 5.61) % 2916; at[i * 2 + 1] = ((i * 0.618) % 1 - 0.5) * 4.2; } gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW); const l = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    const out = gl.createBuffer(); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, N * 4, gl.STREAM_READ); gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, N); gl.endTransformFeedback(); const got = new Float32Array(N); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, got); gl.getExtension('WEBGL_lose_context')?.loseContext();
    let off = 0, wet = 0; for (let i = 0; i < N; i++) { const d = depth(at[i * 2], at[i * 2 + 1], 2.35); if (Math.abs(d - got[i]) > 0.03) off++; if (got[i] > 0) wet++; } return { off, wet };
  });
  console.log(`water: ${water.wet} of 512 places wet, ${water.off} differ from the picture`); assert.ok(water.wet > 50 && water.off < 20); // the noise is not the same to the last bit on every card
  const again = (await st()).restarts; await page.keyboard.down('KeyR'); await wait(600); await page.keyboard.up('KeyR'); await wait(300); assert.ok((await st()).restarts > again, 'R held puts the bike back');

  // ── the timed run and the demo ──
  await page.keyboard.press('Escape'); await wait(300); await page.click('.fr-menu [data-go=timed]'); await wait(1500); await page.keyboard.down('KeyW'); await shot('countdown'); s = await st(); assert.ok(s.kmh < 2 && Math.abs(s.s - 40) < 0.5, 'held at the line'); assert.ok(await page.evaluate(() => { const f = window.__forest; return f.rider.clock === true && f.stage.world.ground.marks.value.w === 1; }), 'his own hands, and lines on the road'); await wait(5000); s = await st(); assert.ok(s.kmh > 15 && /^0:0[2-9]/.test(s.clock), s.clock); await page.keyboard.up('KeyW');
  await page.evaluate(() => { const f = window.__forest; f.run.p = f.road.length / 3 - 2; }); await wait(1500); await shot('split'); await page.evaluate(() => { const f = window.__forest; f.run.p = f.road.length * 2 / 3 - 2; }); await wait(1500); await page.evaluate(() => { const f = window.__forest; f.run.p = f.road.length - 2; }); await page.keyboard.down('KeyW'); await page.waitForFunction(() => window.__forest.results, { timeout: 12000 }); await page.keyboard.up('KeyW'); await shot('result');
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('thg.forest.best.v2.xr650r.hands')).time > 3)); await page.click('.fr-menu [data-go=free]'); await wait(300); assert.ok(await page.evaluate(() => { const f = window.__forest; return !f.rider.clock && f.stage.world.ground.marks.value.w === 0; }), 'free again');
  await page.keyboard.press('Escape'); await wait(300); await page.click('.fr-menu [data-go=watch]'); await wait(6000); s = await st(); assert.ok(s.kmh > 20 && await page.evaluate(() => window.__forest.watch), 'it rides alone'); await page.keyboard.down('KeyW'); await wait(500); await page.keyboard.up('KeyW'); assert.ok(!(await page.evaluate(() => window.__forest.watch)), 'gas takes over');

  // ── home ──
  const leave = async () => { if (!(await page.evaluate(() => window.__forest.ui.open))) { await page.keyboard.press('Escape'); await wait(300); } await page.click('.fr-menu [data-go=garage]'); await wait(1500); };
  await leave(); ear = await heard(1.8); pops.leaving = ear.kink; console.log('sharpest corners', JSON.stringify(pops)); for (const k in pops) assert.ok(pops[k] < Math.max(0.12, drive * 1.6), `a pop: ${k} ${pops[k]}, riding ${drive}`);
  assert.ok(await page.evaluate(() => !window.__forest && window.__app.state.mode === 'garage' && window.__app.viewer._running && window.__app.viewer.garage.visible && !window.__app.ride)); assert.ok(!/ride=forest/.test(page.url())); await shot('garage-after');
  const drawn = await page.evaluate(async () => { const v = window.__app.viewer, r = v.render; let n = 0; v.render = function () { n++; return r.call(this); }; v.setTurntable(true); await new Promise((ok) => setTimeout(ok, 1000)); v.setTurntable(false); delete v.render; return n; }); assert.ok(drawn > 15, 'the garage draws again');
  const dirt = () => page.evaluate(() => { let n = 0; window.__app.model.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.userData.rained) n++; }); return n; }); assert.equal(await dirt(), 0, 'the garage bike comes back clean');
  const once = await kept();
  // twice more: nothing piles up
  for (let i = 0; i < 2; i++) { await page.evaluate(() => { window.__app.rideForest(); }); await riding(); await wait(1200); await leave(); }
  const after = await kept(); const show = (m) => `${m.heap.toFixed(0)} MB, ${m.geometries} geometries, ${m.textures} textures, ${m.nodes} nodes, ${m.canvases} canvases`; console.log(`before ${show(before)}\nonce   ${show(once)}\nagain  ${show(after)}`);
  assert.ok(after.heap - once.heap < 30, 'memory comes back'); assert.equal(after.canvases, before.canvases); assert.ok(after.geometries <= once.geometries + 5 && after.textures <= once.textures + 5);

  // leaving while it still loads, and changing the bike on the road
  await page.evaluate(() => { window.__app.rideForest(); }); await wait(400); await page.evaluate(() => window.__app.setMode('garage')); await wait(4000); assert.ok(await page.evaluate(() => !window.__forest && window.__app.viewer._running && document.querySelectorAll('.fr-canvas').length === 0));
  // the moped: its own eyes, bars and speed, through a fall
  await page.evaluate(() => { window.__app.switchBike('tomos_apn6'); }); await page.waitForFunction(() => window.__app.state.bikeId === 'tomos_apn6' && window.__app.model?.id === 'tomos_apn6', { timeout: 60000 }); await wait(1500); await page.evaluate(() => { window.__app.rideForest(); }); await riding();
  assert.equal(await page.evaluate(() => { const S = window.__forest.stage; return `${S.bike.id} ${S.view.eye.y} ${S.view.fov}`; }), 'tomos_apn6 1.405 60'); await page.keyboard.down('KeyW'); await wait(14000); s = await st(); assert.ok(s.kmh > 30 && s.kmh < 70 && s.gear >= 3 && s.crashes === 0, `the moped does ${s.kmh} km/h in gear ${s.gear}`); await shot('apn6');
  // (the undergrowth stops a moped before most trees: this one stands five metres in front of him)
  await page.evaluate(() => { const f = window.__forest, k = f.stage.world.plants.trunks.find((x) => x.s > 1400 && Math.abs(x.d) > 4 && Math.abs(x.d) < 9); f._place(k.s - 5, { speed: 11, d: k.d }); }); await page.waitForFunction(() => window.__forest.stats.crashes > 0, { timeout: 5000 }); await wait(600); await shot('apn6-fall'); await page.waitForFunction(() => window.__forest.stats.restarts > 0, { timeout: 4000 }); await wait(3000); s = await st(); assert.ok(!s.crashed && s.kmh > 10); await page.keyboard.up('KeyW');
  assert.ok(await page.evaluate(() => { const c = window.__forest.stage.bike.cockpit; return c.handR.visible && c.handL.visible && c.arms.every((a) => a.o.visible); }), 'the hands are back on the bars'); await leave();
  const other = await page.evaluate(async () => { const { FOREST_BIKES } = await import('/src/forest/bikes.js'); return ['fz6', 'xt600'].find((b) => !FOREST_BIKES.includes(b)); });
  await page.evaluate((b) => { window.__app.switchBike(b); }, other); await page.waitForFunction((b) => window.__app.model?.id === b || window.__app.state.bikeId === b, { timeout: 60000 }, other); await wait(1500); await page.evaluate(() => { window.__app.rideForest(); }); await page.waitForSelector('.fr-menu.on [data-go=xr650r]', { timeout: 30000 }); await wait(400); await shot('other-bike');
  await page.click('.fr-menu [data-go=xr650r]'); await riding(); await wait(800); assert.equal((await st()).crashed, false); assert.equal(await page.evaluate(() => window.__app.state.bikeId), 'xr650r'); await leave();

  // ── a link from outside, in Slovenian ──
  await open('?ride=forest&bike=xr650r&mood=sun&lang=sl'); await wait(500); assert.equal(await page.$eval('.forest-invite .primary', (b) => b.textContent), 'Pelji'); await shot('link'); await page.click('.forest-invite .primary'); await riding(); await wait(800); assert.equal((await st()).mood, 'sun'); await page.keyboard.press('Escape'); await wait(400); assert.match(await page.$eval('.fr-menu', (e) => e.textContent), /Gozdna cesta.*Nadaljuj.*Vreme.*Garaža/); await shot('menu-sl');
  // no thanks: the cross and Escape both leave him in the garage; a bike without a cockpit is offered those that have one
  for (const no of ['.icon-btn', 'Escape']) { await open('?ride=forest&bike=xr650r&lang=en'); await page.waitForSelector('.forest-invite .primary'); if (no === 'Escape') await page.keyboard.press('Escape'); else await page.click(`.forest-invite ${no}`); await wait(500); assert.ok(await page.evaluate(() => !document.querySelector('.forest-invite') && !window.__forest && window.__app.state.mode === 'garage'), no); }
  await open(`?ride=forest&bike=${other}&lang=en`); await page.waitForSelector('.forest-invite .primary'); await wait(300); assert.match(await page.$eval('.forest-invite', (e) => e.textContent), /XR650R/); await shot('link-other'); await page.click('.forest-invite .primary'); await riding(); assert.equal(await page.evaluate(() => window.__app.state.bikeId), 'xr650r');
  assert.deepEqual(errors, []);
  console.log('forest-browser-test: passed');
} finally { await browser?.close().catch(() => {}); await server?.close(); release(); }
process.exit(0);
