// ─────────────────────────────────────────────────────────────────────────────
// Sound Compare smoke test.   node tools/sound-compare-test.mjs [--no-browser] [--out build/sound-realism/compare-page]
//  N1  refs.json: every card ships a licence-checked excerpt ≤ 15 s (CC0 / CC BY / PD) with an attribution line, the file
//      exists and is small; fs-699628 carries the dibko + freesound.org credit
//  N2  renderClip (the worker's code path) for every card: no NaN, finite peak, follows the trace (rendered clip length)
//  B1  headless Chrome (vite dev server, chrome-lock): page boots, every card decodes its excerpt and gets a model clip from
//      the worker, loudness finite, no page errors; BS.1770 self-check (997 Hz sine, one channel, 0 dBFS → −3.01 LUFS)
//  B2  synchronised A/B player: real → switch → model → switch, recorded at the page master: no NaN / clipping, D3 steps 0
//  B3  live model (AudioWorklet, follow mode) along the old-Tomos trace for 6 s: NaN 0, clip 0, D3 steps 0, worklet CPU
//      per 128-sample block (mean / peak, % of the real-time budget, ≤ 25 % mean)
//  B4  blind trial: shuffle, pick, rate, submit → one localStorage record with the hidden order; export object shape
//  Screenshots: <out>/compare-open.png, <out>/compare-blind.png
// Exit code 1 on any failure.
// ─────────────────────────────────────────────────────────────────────────────
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderClip } from './sound-compare-drive.js';
import * as D from './artifact-detect.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const outDir = path.resolve(root, (args.find((a) => a.startsWith('--out=')) || '--out=build/sound-realism/compare-page').slice(6));
fs.mkdirSync(outDir, { recursive: true });
const failures = [];
const ok = (cond, msg) => { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failures.push(msg); };

// ── N1 ──
console.log('N1 shipped excerpts');
const refs = JSON.parse(fs.readFileSync(path.join(root, 'public/sound-refs/refs.json'), 'utf8'));
let bytes = 0;
for (const c of refs.cards) {
  const f = path.join(root, 'public/sound-refs', c.file), st = fs.existsSync(f) ? fs.statSync(f) : null;
  bytes += st ? st.size : 0;
  const lic = c.recording.licence;
  ok(st && st.size < 400e3 && c.seconds <= 15 && /^(CC0|CC BY [34]\.0|Public domain)$/.test(lic) && c.recording.attribution && c.recording.url,
    `${c.id}: ${c.file} ${st ? (st.size / 1024).toFixed(0) + ' kB' : 'MISSING'}, ${c.seconds} s, ${lic}, attribution "${(c.recording.credit || c.recording.attribution).slice(0, 60)}…"`);
}
const old = refs.cards.find((c) => c.recording.id === 'fs-699628');
ok(old && /dibko/.test(old.recording.credit) && /freesound\.org/.test(old.recording.credit), 'fs-699628 credit names dibko and freesound.org');
// realism-review: klankbeeld's Freesound page carries the same conditions (credit klankbeeld + freesound.org, no stock use)
const auto = refs.cards.find((c) => c.recording.id === 'fs-787922');
ok(!auto || (/klankbeeld/.test(auto.recording.credit) && /freesound\.org/.test(auto.recording.credit) && auto.recording.conditions), 'fs-787922 credit names klankbeeld and freesound.org, conditions recorded');
console.log(`  total shipped ${(bytes / 1024).toFixed(0)} kB`);

// ── N2 ──
console.log('N2 model clips (renderClip, Node)');
for (const c of refs.cards) {
  const r = renderClip({ bike: c.model.bike, exhaust: c.model.exhaust, kit: c.model.kit, listener: c.model.listener, drive: c.drive, trace: c.trace, seconds: c.seconds, seed: 7 });
  ok(r.stats.nan === 0 && Number.isFinite(r.stats.peak) && r.stats.peak > 1e-4 && r.L.length === Math.round(c.seconds * 48000),
    `${c.id}: ${r.stats.engine} ${c.model.exhaust}, peak ${r.stats.peak.toFixed(3)}, NaN ${r.stats.nan}, ${r.stats.ms} ms (${(r.stats.rtf * 100).toFixed(0)} % real time)`);
}

if (!args.includes('--no-browser')) {
  const { createServer } = await import('vite');
  const puppeteer = (await import('puppeteer-core')).default;
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', strictPort: false, hmr: false } });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  const release = await (await import('./chrome-lock.mjs')).acquireChromeSlot();
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1500, height: 1100 });
    const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    // ── B1 ──
    console.log('B1 page boot');
    await page.goto(base + 'tools/sound-compare.html?shot=1', { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => localStorage.removeItem('thumperGarage.soundCompare.results.v1'));
    await page.waitForFunction('window.__ready === true', { timeout: 240000 });
    const rep = await page.evaluate(() => window.__report);
    for (const c of rep.cards) ok(c.real && c.model && Number.isFinite(c.lufsReal) && Number.isFinite(c.lufsModel) && c.nan === 0 && !c.error,
      `${c.id}: real ${c.lufsReal} LUFS, model ${c.lufsModel} LUFS → gains ${c.gReal} / ${c.gModel} dB, render ${c.ms} ms, hash ${c.hash}${c.error ? ' ERROR ' + c.error : ''}`);
    const lu = await page.evaluate(() => { const n = 480000, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = Math.sin(2 * Math.PI * 997 * i / 48000); return window.__cmp.loudness([L, R], 48000); });
    ok(Math.abs(lu + 3.01) < 0.1, `BS.1770 self-check: 997 Hz 0 dBFS sine in one channel → ${lu.toFixed(2)} LUFS (expected −3.01)`);
    // attribution on the page: every card names its recording + licence deed link; the credits list has every recording once
    const att = await page.evaluate(() => ({ cards: [...document.querySelectorAll('.card .att')].filter((e) => /^Recording:/.test(e.textContent)).map((e) => ({ t: e.textContent, lic: !!e.querySelector('a[href*="creativecommons.org"]') })),
      credits: [...document.querySelectorAll('#credits li')].map((e) => ({ t: e.textContent, lic: !!e.querySelector('a[href*="creativecommons.org"]') })) }));
    const nRec = new Set(rep.cards.map((c) => (refs.cards.find((x) => x.id === c.id) || {}).recording?.id)).size;
    ok(att.cards.length === refs.cards.length && att.cards.every((a) => a.lic && /Recording:/.test(a.t)) && att.credits.length === nRec && att.credits.every((a) => a.lic),
      `attribution shown: ${att.cards.length} cards with a licence link, ${att.credits.length} credit lines (${nRec} recordings), all linked to the CC deed`);
    await page.screenshot({ path: path.join(outDir, 'compare-open.png'), fullPage: true });

    // recorder tap on the page master (post-mix, what the user hears)
    await page.evaluate(async () => {
      document.getElementById('audio').click();
      const S = window.__cmp.S, ctx = S.ctx;
      const code = 'class R extends AudioWorkletProcessor{constructor(){super();this.on=false;this.port.onmessage=(e)=>{this.on=!!e.data;};}process(inp){if(this.on&&inp[0]&&inp[0].length){const a=inp[0][0],b=inp[0][1]||inp[0][0];this.port.postMessage([new Float32Array(a),new Float32Array(b)]);}return true;}}registerProcessor("cmp-rec",R);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const node = new AudioWorkletNode(ctx, 'cmp-rec', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' });
      const sink = ctx.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(ctx.destination);
      S.master.connect(node);
      window.__rec = { node, chunks: [] };
      node.port.onmessage = (e) => window.__rec.chunks.push(e.data);
    });
    const recOn = () => page.evaluate(() => { window.__rec.chunks = []; window.__rec.node.port.postMessage(true); });
    const recOff = () => page.evaluate(() => {
      const R = window.__rec; R.node.port.postMessage(false);
      const n = R.chunks.length * 128, L = new Float32Array(n), Rr = new Float32Array(n);
      R.chunks.forEach((c, k) => { L.set(c[0], k * 128); Rr.set(c[1], k * 128); });
      const enc = (a) => { const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
      return [enc(L), enc(Rr)];
    }).then((a) => a.map((s) => new Float32Array(Buffer.from(s, 'base64').buffer.slice(0))));
    const check = (name, [L, R]) => {
      const x = D.mono(L, R);
      let nan = 0, clip = 0, pk = 0; for (let i = 0; i < x.length; i++) { if (x[i] !== x[i]) nan++; const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a >= 0.999) clip++; if (a > pk) pk = a; }
      const st = D.steps(x, 48000);
      ok(nan === 0 && clip === 0 && st.length === 0 && x.length > 48000, `${name}: ${(x.length / 48000).toFixed(1)} s recorded, peak ${D.db(pk).toFixed(1)} dBFS, NaN ${nan}, clipped ${clip}, D3 steps ${st.length}`);
      return x;
    };
    const writeWav = async (f, [L, R]) => { const { writeWav: w } = await import('./audio-analyze.mjs'); w(f, L, R, 48000); };

    // ── B2 ──
    console.log('B2 synchronised A/B player');
    await recOn();
    await page.evaluate(() => { const C = window.__cmp.S.cards[0]; C.play('real'); });
    await sleep(2500); await page.keyboard.press('KeyS'); await sleep(2500); await page.keyboard.press('KeyS'); await sleep(1500);
    await page.evaluate(() => { const C = window.__cmp.S.cards[0]; C.bStop.click(); });
    await sleep(300);
    const ab = await recOff();
    check('old-tomos real → S → model → S → real', ab);
    await writeWav(path.join(outDir, 'b2-ab-player.wav'), ab);

    // ── B3 ──
    console.log('B3 live model along the trace (AudioWorklet)');
    await page.evaluate(() => { const C = window.__cmp.S.cards[0]; C.live.open = true; C.bLiveTr.click(); });
    await page.waitForFunction(() => { const s = window.__cmp.S.snd; return s && s.mode === 'worklet'; }, { timeout: 20000 });
    await sleep(2500); // warm-up (JIT, PLL lock)
    await page.evaluate(() => { window.__cpuLog = []; window.__cpuPoll = setInterval(() => { const s = window.__cmp.S.snd; if (s.cpu) window.__cpuLog.push([s.cpu.mean, s.cpu.max]); }, 250); });
    await recOn(); await sleep(6000);
    const live = await recOff();
    const cpu = await page.evaluate(() => { clearInterval(window.__cpuPoll); return window.__cpuLog; });
    check('live old-tomos trace (APN 6 stock, side listener)', live);
    await writeWav(path.join(outDir, 'b3-live-trace.wav'), live);
    const cm = cpu.length ? cpu.reduce((a, c) => a + c[0], 0) / cpu.length : NaN, cx = Math.max(0, ...cpu.map((c) => c[1]));
    const load = fs.readFileSync('/proc/loadavg', 'utf8').split(' ').slice(0, 3).join(' ');
    ok(cm <= 0.25, `worklet CPU mean ${(cm * 100).toFixed(1)} % of a 128-sample block, peak ${(cx * 100).toFixed(0)} % (machine load avg ${load})`);
    await page.evaluate(() => { const C = window.__cmp.S.cards[0]; C.bLiveTr.click(); });
    await page.screenshot({ path: path.join(outDir, 'compare-live.png'), clip: await page.evaluate(() => { const r = document.getElementById('card-old-tomos').getBoundingClientRect(); return { x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height }; }) });

    // ── B4 ──
    console.log('B4 blind trial + export');
    await page.evaluate(() => { const b = document.getElementById('blind'); b.checked = true; b.onchange(); });
    await page.evaluate(() => { const C = window.__cmp.S.cards[0]; C.playBlind('A'); });
    await sleep(800); await page.keyboard.press('KeyS'); await sleep(800);
    const trial = await page.evaluate(() => {
      const C = window.__cmp.S.cards[0], T = C.trial;
      T.picked = 'A'; T.ratings.A = 4; T.ratings.B = 3; T.xAns = 'B';
      C.submitBlind(); window.__cmp.S.player && C.bStop.click();
      return { map: T.map, x: T.x, correct: T.correct, stored: JSON.parse(localStorage.getItem('thumperGarage.soundCompare.results.v1') || '[]'), exp: window.__cmp.exportObj() };
    });
    const rec = trial.stored[trial.stored.length - 1];
    ok(trial.stored.length === 1 && rec.blind && rec.correct === (trial.map.A === 'real') && rec.order.A === trial.map.A && rec.ratingReal === (trial.map.A === 'real' ? 4 : 3) && rec.renderHash,
      `blind record stored: order A=${rec.order.A}, picked A → correct ${rec.correct}, realism real ${rec.ratingReal} / model ${rec.ratingModel}, X ${rec.x} answered ${rec.xAnswer}`);
    ok(trial.exp.results.length === 1 && trial.exp.summary.length === 1 && trial.exp.summary[0].blindTrials === 1, `export: ${trial.exp.results.length} result, summary ${JSON.stringify(trial.exp.summary[0])}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(outDir, 'compare-blind.png'), fullPage: false });
    await page.evaluate(() => localStorage.removeItem('thumperGarage.soundCompare.results.v1'));
    ok(errs.length === 0, `page errors: ${errs.length ? errs.slice(0, 5).join(' | ') : 'none'}`);
  } finally {
    await browser.close(); release(); await server.close();
  }
}
console.log(failures.length ? `\n${failures.length} FAILED` : '\nall ok');
process.exit(failures.length ? 1 : 0);
