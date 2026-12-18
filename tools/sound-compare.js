// ─────────────────────────────────────────────────────────────────────────────
// Sound Compare: A/B the physical engine model against real recordings at matched operating points.
//   • cards + shipped excerpts: public/sound-refs/refs.json + *.ogg (built by tools/sound-compare-refs.py: licence-checked
//     CC0 / CC BY excerpts ≤ 15 s, rpm trace derived from each recording)
//   • model clip: tools/sound-compare.worker.js → sound-compare-drive.js renderClip(): src/audio/physical (compileConfig +
//     createEngine, i.e. exactly what engine.worklet.js runs) along the recording's rpm trace, off the main thread
//   • loudness match: ITU-R BS.1770-4 integrated loudness (K-weighting, 400 ms blocks, −70 LUFS absolute and −10 LU
//     relative gates) → both clips to TARGET_LUFS, then one common gain if a peak would pass −1 dBFS (keeps the match)
//   • live: one PhysicalEngineSound (AudioWorklet, follow mode, 'honest' gain staging) per page, configured to the active
//     card, its output routed through a page gain = the card's model loudness gain (so live ≈ model clip level)
//   • blind A/B/X: random order (crypto RNG), X = A or B at random; results in localStorage, exportable as JSON
// URL: ?card=<id> scrolls to a card; ?blind=1 starts in blind mode; ?shot=1 = headless smoke test (sets window.__report).
// ─────────────────────────────────────────────────────────────────────────────
import { PhysicalEngineSound } from '../src/audio/physical/index.js';
import { LAB_ENGINES } from '../src/audio/physical/bikes.js';
import { LISTENER_PRESETS } from '../src/audio/physical/model.js';
import { SPECS } from '../src/data/specs.js';
import { exhaustOptions } from '../src/audio/exhausts.js';
import { twoStrokeKits } from '../src/audio/physical/kits-2t.js';
import { controlsAt } from './sound-compare-drive.js';

const Q = new URLSearchParams(location.search);
const SHOT = Q.get('shot') === '1';
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const REFS = `${BASE}sound-refs/`;
const FS = 48000, TARGET_LUFS = -20, PEAK_MAX = 0.89, FADE = 0.03;
const STORE = 'thumperGarage.soundCompare.results.v1';
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// CC BY asks for a link to the licence: every licence name on the page links to its deed
const LIC_URL = { 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/', 'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/' };
const licLink = (l) => LIC_URL[l] ? `<a href="${LIC_URL[l]}" target="_blank" rel="noopener noreferrer">${esc(l)}</a>` : esc(l);
const db = (x) => 20 * Math.log10(Math.max(1e-12, x));
const rnd = () => { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] / 4294967296; };

// ── loudness (BS.1770-4) ────────────────────────────────────────────────────
function kCoefs(fs) {
  // libebur128 formulation (exact at any fs; at 48 kHz gives the BS.1770 table values)
  let f0 = 1681.974450955533, G = 3.999843853973347, Qf = 0.7071752369554196;
  let K = Math.tan(Math.PI * f0 / fs);
  const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Qf + K * K;
  const s1 = { b: [(Vh + Vb * K / Qf + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Qf + K * K) / a0], a: [2 * (K * K - 1) / a0, (1 - K / Qf + K * K) / a0] };
  f0 = 38.13547087602444; Qf = 0.5003270373238773; K = Math.tan(Math.PI * f0 / fs); a0 = 1 + K / Qf + K * K;
  const s2 = { b: [1, -2, 1], a: [2 * (K * K - 1) / a0, (1 - K / Qf + K * K) / a0] };
  return [s1, s2];
}
function biquad(x, { b, a }) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i]; const o = b[0] * v + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  return y;
}
/** integrated loudness (LUFS) of channels [L, R?] at fs */
export function loudness(chs, fs) {
  const [s1, s2] = kCoefs(fs);
  const w = chs.map((c) => biquad(biquad(c, s1), s2));
  const n = w[0].length, blk = Math.round(0.4 * fs), hop = Math.round(0.1 * fs);
  const z = [];
  for (let i = 0; i + blk <= n; i += hop) {
    let s = 0;
    for (const c of w) { let e = 0; for (let j = i; j < i + blk; j++) e += c[j] * c[j]; s += e / blk; }
    z.push(s);
  }
  if (!z.length) return -70;
  const L = (v) => -0.691 + 10 * Math.log10(Math.max(1e-30, v));
  const g1 = z.filter((v) => L(v) > -70);
  if (!g1.length) return -70;
  const rel = L(g1.reduce((a, b) => a + b, 0) / g1.length) - 10;
  const g2 = g1.filter((v) => L(v) > rel);
  return L(g2.reduce((a, b) => a + b, 0) / g2.length);
}
function peakOf(chs) { let p = 0; for (const c of chs) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > p) p = v; } return p; }

// ── spectrum (long-term average, Welch) ─────────────────────────────────────
function fft(re, im) {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function ltas(chs, gain) {
  const N = 4096, hop = 2048, n = chs[0].length, P = new Float64Array(N / 2 + 1);
  const win = new Float64Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
  const re = new Float64Array(N), im = new Float64Array(N);
  let frames = 0;
  for (let s = 0; s + N <= n; s += hop) {
    for (let i = 0; i < N; i++) { let v = 0; for (const c of chs) v += c[s + i]; re[i] = v / chs.length * gain * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= N / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  // 1/6-octave smoothing on a log grid 30 Hz … 12 kHz
  const out = [];
  for (let f = 30; f <= 12000; f *= Math.pow(2, 1 / 12)) {
    const lo = Math.max(1, Math.floor(f * Math.pow(2, -1 / 12) * N / FS)), hi = Math.min(N / 2, Math.ceil(f * Math.pow(2, 1 / 12) * N / FS));
    let e = 0; for (let k = lo; k <= hi; k++) e += P[k];
    out.push([f, 10 * Math.log10(e / Math.max(1, hi - lo + 1) / Math.max(1, frames) + 1e-20)]);
  }
  return out;
}
function hashClip(L) { // FNV-1a over every 7th sample's float bits → identifies the model version that rendered a clip
  const u = new Uint32Array(L.buffer, L.byteOffset, L.length);
  let h = 0x811c9dc5;
  for (let i = 0; i < u.length; i += 7) { h ^= u[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
function fades(chs) { const n = Math.round(FADE * FS); for (const c of chs) for (let i = 0; i < n && i < c.length; i++) { const g = i / n; c[i] *= g; c[c.length - 1 - i] *= g; } }

// ── state ───────────────────────────────────────────────────────────────────
const S = { cards: [], ctx: null, master: null, snd: null, live: null, player: null, blind: Q.get('blind') === '1', worker: null, jobs: new Map(), jobN: 0, renderQ: Promise.resolve(), active: null };
const TOMOS = Object.keys(LAB_ENGINES).filter((id) => LAB_ENGINES[id].type === '2T');

function ensureCtx() {
  if (S.ctx) { if (S.ctx.state !== 'running') S.ctx.resume().catch(() => {}); return S.ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx; try { ctx = new AC({ latencyHint: 'interactive', sampleRate: FS }); } catch { ctx = new AC(); }
  S.ctx = ctx;
  S.master = ctx.createGain(); S.master.gain.value = +$('vol').value; S.master.connect(ctx.destination);
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  $('audio').textContent = 'Audio on'; $('audio').classList.remove('primary');
  return ctx;
}
$('vol').oninput = () => { if (S.master) S.master.gain.setTargetAtTime(+$('vol').value, S.ctx.currentTime, 0.02); };
$('audio').onclick = () => ensureCtx();

// ── worker renders ──────────────────────────────────────────────────────────
function worker() {
  if (S.worker) return S.worker;
  S.worker = new Worker(new URL('./sound-compare.worker.js', import.meta.url), { type: 'module' });
  S.worker.onmessage = (ev) => { const j = S.jobs.get(ev.data.id); if (j) { S.jobs.delete(ev.data.id); j(ev.data); } };
  S.worker.onerror = (e) => { for (const [, j] of S.jobs) j({ ok: false, error: 'worker error: ' + (e.message || e) }); S.jobs.clear(); };
  return S.worker;
}
function renderJob(job) {
  return new Promise((res) => { const id = ++S.jobN; S.jobs.set(id, res); worker().postMessage({ ...job, id }); });
}
let pending = 0, doneN = 0;
function updRenderPill() { $('p-render').textContent = pending ? `rendering model… ${doneN}/${doneN + pending}` : `model clips ${doneN} rendered`; $('p-render').className = 'pill' + (pending ? ' warn' : ' run'); }
function queueRender(C) {
  pending++; updRenderPill();
  C.status('rendering the model clip…');
  S.renderQ = S.renderQ.then(async () => {
    const m = C.model, d = C.drive;
    const r = await renderJob({ bike: m.bike, exhaust: m.exhaust, kit: m.kit, listener: m.listener, drive: d, trace: C.card.trace, seconds: C.card.seconds, seed: 7 });
    pending--; doneN++; updRenderPill();
    if (!r.ok) { C.status('model render failed: ' + r.error.split('\n')[0], true); return; }
    fades([r.L, r.R]);
    C.mod = { chs: [r.L, r.R], stats: r.stats, hash: hashClip(r.L), lufs: loudness([r.L, r.R], FS), peak: peakOf([r.L, r.R]), buf: null };
    C.mod.spec = null;
    C.match();
  });
  return S.renderQ;
}

// ── synchronised player (one card at a time) ────────────────────────────────
// Both clips start together, each through its own gain; Switch crossfades in 15 ms, so A/B flips at the same instant.
class Player {
  constructor(C, which) {
    const ctx = ensureCtx();
    this.C = C; this.which = which; // 'real' | 'model'
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(S.master);
    this.g = {}; this.src = {};
    const len = Math.min(C.real.buf.duration, C.mod.buf.duration);
    const t0 = ctx.currentTime + 0.05;
    for (const k of ['real', 'model']) {
      const s = ctx.createBufferSource(); s.buffer = k === 'real' ? C.real.buf : C.mod.buf;
      s.loop = true; s.loopStart = 0; s.loopEnd = len;
      const g = ctx.createGain(); g.gain.value = (k === which ? 1 : 0) * (k === 'real' ? C.gReal : C.gModel);
      s.connect(g); g.connect(this.out); s.start(t0);
      this.src[k] = s; this.g[k] = g;
    }
    this.out.gain.setTargetAtTime(1, t0, 0.01);
    this.t0 = t0; this.len = len;
  }
  set(which) {
    const t = S.ctx.currentTime;
    this.which = which;
    for (const k of ['real', 'model']) this.g[k].gain.setTargetAtTime((k === which ? 1 : 0) * (k === 'real' ? this.C.gReal : this.C.gModel), t, 0.005);
  }
  pos() { return ((S.ctx.currentTime - this.t0) % this.len + this.len) % this.len; }
  stop() {
    const t = S.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.01);
    for (const k of ['real', 'model']) this.src[k].stop(t + 0.08);
    setTimeout(() => this.out.disconnect(), 200);
  }
}
function stopAll() {
  if (S.player) { S.player.stop(); const C = S.player.C; S.player = null; C.refresh(); }
}

// ── live model (AudioWorklet) ───────────────────────────────────────────────
async function liveStart(C, mode) {
  const ctx = ensureCtx();
  stopAll();
  if (!S.snd) {
    S.snd = new PhysicalEngineSound({ mode: 'follow', gainMode: 'honest', seed: 0x5eed, listener: C.model.listener });
    S.snd.kit = C.model.kit ? { ...C.model.kit } : null;
    S.snd.setBike(C.model.bike, SPECS[C.model.bike]);
    const ok = await S.snd.unlock(ctx);
    if (!ok) { C.status('live model: audio init failed', true); return; }
    // page-local level: route the engine's output (post safety limiter) through our gain instead of straight out
    S.liveGain = ctx.createGain(); S.liveGain.gain.value = 0;
    try { S.snd.output.disconnect(); } catch { /* not connected */ }
    S.snd.output.connect(S.liveGain); S.liveGain.connect(S.master);
  }
  const snd = S.snd;
  if (S.live && S.live.C !== C) liveStop();
  snd.setGainMode('honest');
  snd.kit = C.model.kit ? { ...C.model.kit } : null;
  snd.setBike(C.model.bike, SPECS[C.model.bike]);
  snd.setExhaust(C.model.exhaust, { instant: true });
  snd.setListener(C.model.listener);
  snd.setMode('follow');
  const rpm0 = mode === 'trace' ? C.card.trace[0][1] : +C.liveRpm.value;
  snd.setState({ w: rpm0 * Math.PI / 30 });
  snd.event({ type: 'warm', value: 1 });
  snd.playStart('electric');
  // live level = the model clip's loudness gain (honest staging trims the model by 0.5 before the limiter)
  // Loud close-mic cards: also lower the pre-limiter trim so the safety limiter never colours the live sound.
  const pk = C.mod ? C.mod.peak * 0.5 : 0.1, trim = pk > 0.7 ? 0.5 * 0.7 / pk : 0.5;
  if (snd._trim) snd._trim.gain.setTargetAtTime(trim, ctx.currentTime, 0.02);
  const g = (C.mod ? C.gModel : 1) / trim;
  S.liveGain.gain.setTargetAtTime(g, ctx.currentTime + 0.05, 0.05);
  S.live = { C, mode, t0: performance.now() };
  C.refresh();
  if (!S.liveRAF) S.liveRAF = requestAnimationFrame(liveLoop);
}
function liveStop() {
  if (!S.live) return;
  const C = S.live.C; S.live = null;
  if (S.liveGain) S.liveGain.gain.setTargetAtTime(0, S.ctx.currentTime, 0.03);
  if (S.snd) setTimeout(() => { if (!S.live) S.snd.playStop(); }, 150);
  C.refresh();
}
const ctl = { rpm: 0, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: true, limiter: false };
function liveLoop() {
  S.liveRAF = 0;
  const L = S.live;
  if (S.snd && S.snd.cpu && S.snd.mode === 'worklet') {
    const c = S.snd.cpu;
    $('p-cpu').textContent = `live CPU ${(c.mean * 100).toFixed(1)} % (max ${(c.max * 100).toFixed(0)} %) of block`;
    $('p-cpu').className = 'pill' + (c.mean > 0.25 ? ' warn' : ' run');
  }
  if (!L) return;
  const C = L.C;
  let c;
  if (L.mode === 'trace') {
    const t = ((performance.now() - L.t0) / 1000) % C.card.seconds;
    c = controlsAt(C.drive, C.card.trace, t);
    C.liveRpm.value = Math.round(c[0]); C.liveThr.value = c[1].toFixed(2);
  } else {
    const thr = +C.liveThr.value;
    c = [+C.liveRpm.value, thr, thr, C.drive.gear | 0, 1, +C.drive.speed || 0];
  }
  C.liveOut();
  ctl.rpm = c[0]; ctl.throttle = c[1]; ctl.load = c[2]; ctl.gear = c[3]; ctl.clutch = 1; ctl.speed = c[5];
  S.snd.update(ctl);
  S.liveRAF = requestAnimationFrame(liveLoop);
}

// ── results ─────────────────────────────────────────────────────────────────
function loadResults() { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } }
function saveResult(r) {
  const a = loadResults(), last = a[a.length - 1];
  // an open (non-blind) rating changed within 20 s replaces the previous one instead of adding a second entry
  if (!r.blind && last && !last.blind && last.card === r.card && Date.parse(r.ts) - Date.parse(last.ts) < 20000) a.pop();
  a.push(r); localStorage.setItem(STORE, JSON.stringify(a)); renderSummary();
}
function exportObj() {
  const results = loadResults();
  return { page: 'tools/sound-compare.html', version: 1, exported: new Date().toISOString(), userAgent: navigator.userAgent,
    targetLufs: TARGET_LUFS, summary: summarize(results), results };
}
function summarize(results) {
  const by = {};
  for (const r of results) {
    const s = by[r.card] || (by[r.card] = { card: r.card, blindTrials: 0, correct: 0, realism: { model: [], real: [] } });
    if (r.blind) { s.blindTrials++; if (r.correct) s.correct++; }
    if (r.ratingModel != null) s.realism.model.push(r.ratingModel);
    if (r.ratingReal != null) s.realism.real.push(r.ratingReal);
  }
  const avg = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null);
  return Object.values(by).map((s) => ({ card: s.card, blindTrials: s.blindTrials, identifiedReal: s.correct, identifiedPct: s.blindTrials ? Math.round(100 * s.correct / s.blindTrials) : null,
    modelRealismMean: avg(s.realism.model), realRealismMean: avg(s.realism.real), ratings: s.realism.model.length }));
}
function renderSummary() {
  const res = loadResults(), sum = summarize(res);
  if (!res.length) { $('summary').textContent = 'no trials yet'; return; }
  const title = (id) => { const C = S.cards.find((c) => c.card.id === id); return C ? C.card.title : id; };
  $('summary').innerHTML = `<table><tr><th>card</th><th>blind trials</th><th>real picked correctly</th><th>model realism (1–5)</th><th>recording realism</th><th>ratings</th></tr>${
    sum.map((s) => `<tr><td>${esc(title(s.card))}</td><td>${s.blindTrials}</td><td>${s.blindTrials ? `${s.identifiedReal} (${s.identifiedPct} %)` : '—'}</td><td>${s.modelRealismMean ?? '—'}</td><td>${s.realRealismMean ?? '—'}</td><td>${s.ratings}</td></tr>`).join('')
  }</table><div style="margin-top:4px">${res.length} entries · 50 % correct = the model cannot be told from the recording</div>`;
}
$('exp').onclick = () => {
  const blob = new Blob([JSON.stringify(exportObj(), null, 1)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `sound-compare-results-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json` });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(exportObj(), null, 1)); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Copy failed'; } setTimeout(() => { $('copy').textContent = 'Copy JSON'; }, 1500); };
$('clear').onclick = () => { if (confirm('Delete all stored Sound Compare results in this browser?')) { localStorage.removeItem(STORE); renderSummary(); } };

// ── cards ───────────────────────────────────────────────────────────────────
function rateRow(onPick) {
  const wrap = el('span', { class: 'rate' });
  let v = null;
  const btns = [1, 2, 3, 4, 5].map((n) => el('button', { text: String(n), title: ['', 'clearly synthetic', 'gamey', 'plausible', 'close to real', 'indistinguishable from real'][n], onclick: () => { v = n; btns.forEach((b, i) => b.classList.toggle('on', i + 1 === n)); onPick(n); } }));
  wrap.append(...btns);
  wrap.reset = () => { v = null; btns.forEach((b) => b.classList.remove('on')); };
  wrap.value = () => v;
  return wrap;
}

class Card {
  constructor(card) {
    this.card = card;
    this.model = { ...card.model, kit: card.model.kit ? { ...card.model.kit } : null };
    this.drive = { ...card.drive };
    this.real = null; this.mod = null; this.gReal = 1; this.gModel = 1;
    this.trial = null; this.trialN = 0;
    this.build();
  }
  status(msg, err) { this.st.textContent = msg || ''; this.st.className = 'status' + (err ? ' err' : ''); }
  build() {
    const c = this.card, r = c.recording;
    const att = r.credit ? `${esc(r.credit)}` : `${esc(r.attribution)}`;
    const lic = licLink(r.licence);
    this.root = el('div', { class: 'card', id: 'card-' + c.id });
    this.st = el('div', { class: 'status' });
    // normal-mode controls
    this.bReal = el('button', { class: 'real', text: '▶ Real', title: 'Play the recording (loops)', onclick: () => this.play('real') });
    this.bModel = el('button', { class: 'model', text: '▶ Model', title: 'Play the model clip (loops)', onclick: () => this.play('model') });
    this.bSwitch = el('button', { text: '⇄ Switch', title: 'Flip real ↔ model at the same moment (key S)', onclick: () => this.switchAB() });
    this.bStop = el('button', { text: '■ Stop', onclick: () => { stopAll(); liveStop(); } });
    this.openRate = rateRow((n) => saveResult(this.result({ blind: false, ratingModel: n })));
    this.normal = el('div', { class: 'row' }, this.bReal, this.bModel, this.bSwitch, this.bStop, el('span', { class: 'grow' }),
      el('span', { class: 'meta', text: 'model realism ' }), this.openRate);
    // blind mode
    this.blindBox = el('div', { class: 'blind' });
    // plots
    this.cvTrace = el('canvas', { title: 'rpm trace read from the recording (60 × firing frequency); the model follows it' });
    this.cvSpec = el('canvas', { title: 'Long-term average spectrum after loudness match: real (blue) vs model (orange)' });
    // model setup
    this.setup = this.buildSetup();
    // live
    this.liveRpm = el('input', { type: 'range', min: 1000, max: 14000, step: 10, value: c.drive.rpm || c.rpmStats.p50 });
    this.liveThr = el('input', { type: 'range', min: 0, max: 1, step: 0.01, value: c.drive.thr != null ? c.drive.thr : 0.3 });
    this.oRpm = el('output'); this.oThr = el('output');
    this.liveRpm.oninput = () => this.liveOut(); this.liveThr.oninput = () => this.liveOut();
    this.bLive = el('button', { text: '● Live', title: 'Run the model live (AudioWorklet) at the slider rpm / throttle', onclick: () => (S.live && S.live.C === this && S.live.mode === 'manual' ? liveStop() : liveStart(this, 'manual')) });
    this.bLiveTr = el('button', { text: '● Live trace', title: 'Run the model live along the recording\'s rpm trace (loops)', onclick: () => (S.live && S.live.C === this && S.live.mode === 'trace' ? liveStop() : liveStart(this, 'trace')) });
    this.live = el('details', { class: 'live' }, el('summary', { text: 'Live model (real time, AudioWorklet)' }),
      el('div', { class: 'row' }, this.bLive, this.bLiveTr, el('span', { class: 'meta', text: 'level = model clip loudness gain' })),
      el('div', { class: 'row' }, el('label', { text: 'rpm' }), el('span', { class: 'grow' }, this.liveRpm), this.oRpm),
      el('div', { class: 'row' }, el('label', { text: 'throttle' }), el('span', { class: 'grow' }, this.liveThr), this.oThr));
    this.liveRpm.style.width = this.liveThr.style.width = '100%';
    this.liveOut();
    this.metaEl = el('div', { class: 'meta' });
    const lab = `./engine-lab.html?bike=${encodeURIComponent(this.model.bike)}&exhaust=${encodeURIComponent(this.model.exhaust)}&listener=${encodeURIComponent(this.model.listener)}${this.model.kit ? '&kit=' + encodeURIComponent([this.model.kit.cyl, this.model.kit.carb, 'r' + this.model.kit.restrict].join('+')) : ''}`;
    this.root.append(
      el('h2', { text: c.title }),
      el('div', { class: 'what', text: c.what }),
      el('div', { class: 'att', html: `Recording: ${att} · <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">source</a> · ${lic} · excerpt ${c.window[0]}–${c.window[1]} s` }),
      this.normal, this.blindBox, this.st,
      this.plots = el('div', { class: 'plots' }, this.cvTrace, this.cvSpec),
      this.metaEl,
      el('div', { class: 'note', text: c.note }),
      this.setup, this.live,
      el('div', { class: 'att', html: `<a href="${lab}">Open this setup in the Engine Lab</a>` }),
    );
    this.root.addEventListener('pointerdown', () => { S.active = this; });
    this.refresh();
  }
  liveOut() { this.oRpm.textContent = `${this.liveRpm.value} rpm`; this.oThr.textContent = `${Math.round(this.liveThr.value * 100)} %`; }
  buildSetup() {
    const d = el('details', {}, el('summary', { text: 'Model setup (closest configuration) — change and re-render' }));
    const g = el('div', { class: 'grid2' });
    const sel = (opts, v) => { const s = el('select'); for (const o of opts) s.append(el('option', { value: o.id, text: o.name })); if (v != null) s.value = v; return s; };
    this.sBike = sel(TOMOS.map((id) => ({ id, name: LAB_ENGINES[id].name })), this.model.bike);
    this.sEx = el('select'); this.sCyl = el('select'); this.sCarb = el('select'); this.sVer = el('select');
    this.sList = sel(Object.entries(LISTENER_PRESETS).map(([id, p]) => ({ id, name: p.label })), this.model.listener);
    this.sDrive = sel([{ id: 'trace', name: 'follow the recording\'s rpm trace' }, { id: 'steady', name: 'steady rpm / throttle' }], this.drive.mode);
    this.iRpm = el('input', { type: 'number', min: 800, max: 15000, step: 50, value: this.drive.rpm });
    this.iThr = el('input', { type: 'number', min: 0, max: 1, step: 0.05, value: this.drive.thr });
    this.iBase = el('input', { type: 'number', min: 0, max: 1, step: 0.05, value: this.drive.thrBase, title: 'trace mode: throttle at constant rpm (rising rpm opens it, falling shuts it)' });
    this.bRe = el('button', { class: 'primary', text: 'Re-render model clip', onclick: () => this.applySetup() });
    const fillEx = () => {
      const kits = this.kitOpts();
      this.sEx.innerHTML = '';
      for (const o of exhaustOptions(this.sBike.value)) this.sEx.append(el('option', { value: o.id, text: (o.virtual && !o.id.endsWith('-straight') ? '[VIRTUAL] ' : '') + o.name }));
      if ([...this.sEx.options].some((o) => o.value === this.model.exhaust)) this.sEx.value = this.model.exhaust;
      for (const [k, s] of [['cyl', this.sCyl], ['carb', this.sCarb], ['restrict', this.sVer]]) {
        s.innerHTML = '';
        const list = kits && kits[k] ? kits[k] : [{ id: '', name: '—' }];
        for (const o of list) s.append(el('option', { value: o.id, text: o.name }));
        const cur = this.model.kit && this.model.kit[k];
        if (cur && list.some((o) => o.id === cur)) s.value = cur;
        s.disabled = !kits;
      }
    };
    this.sBike.onchange = () => { this.model.kit = null; fillEx(); };
    fillEx();
    for (const [l, e] of [['Engine', this.sBike], ['Exhaust', this.sEx], ['Cylinder', this.sCyl], ['Carb', this.sCarb], ['Version', this.sVer], ['Listener', this.sList], ['Drive', this.sDrive]]) g.append(el('label', { text: l }), e);
    g.append(el('label', { text: 'Steady' }), el('span', { class: 'row' }, this.iRpm, el('span', { class: 'meta', text: 'rpm' }), this.iThr, el('span', { class: 'meta', text: 'throttle' })));
    g.append(el('label', { text: 'Trace thr.' }), el('span', { class: 'row' }, this.iBase, el('span', { class: 'meta', text: `base (+ ${(this.drive.thrGain * 1000).toFixed(2)} per 1000 rpm/s)` })));
    d.append(g, el('div', { class: 'row' }, this.bRe));
    return d;
  }
  kitOpts() { return twoStrokeKits(this.sBike.value); }
  applySetup() {
    const kits = this.kitOpts();
    this.model = { bike: this.sBike.value, exhaust: this.sEx.value, listener: this.sList.value,
      kit: kits ? { cyl: this.sCyl.value, carb: this.sCarb.value, restrict: this.sVer.value } : null };
    this.drive = { ...this.drive, mode: this.sDrive.value, rpm: +this.iRpm.value, thr: +this.iThr.value, thrBase: +this.iBase.value };
    stopAll(); if (S.live && S.live.C === this) liveStop();
    this.mod = null; this.trial = null; this.refresh();
    queueRender(this);
  }
  async loadReal() {
    const res = await fetch(REFS + this.card.file);
    if (!res.ok) throw new Error(`${this.card.file}: HTTP ${res.status}`);
    const ab = await res.arrayBuffer();
    const oc = new OfflineAudioContext({ numberOfChannels: 2, length: 1, sampleRate: FS });
    const b = await oc.decodeAudioData(ab);
    const L = new Float32Array(b.getChannelData(0)), R = b.numberOfChannels > 1 ? new Float32Array(b.getChannelData(1)) : new Float32Array(L);
    this.real = { chs: [L, R], lufs: loudness([L, R], FS), peak: peakOf([L, R]), buf: null };
    this.match();
  }
  /** loudness match: both clips to TARGET_LUFS; one common trim if a peak would pass PEAK_MAX */
  match() {
    if (!this.real || !this.mod) { this.refresh(); return; }
    let gR = Math.pow(10, (TARGET_LUFS - this.real.lufs) / 20), gM = Math.pow(10, (TARGET_LUFS - this.mod.lufs) / 20);
    const pk = Math.max(this.real.peak * gR, this.mod.peak * gM);
    this.trim = pk > PEAK_MAX ? PEAK_MAX / pk : 1;
    this.gReal = gR * this.trim; this.gModel = gM * this.trim;
    this.real.spec = ltas(this.real.chs, this.gReal); this.mod.spec = ltas(this.mod.chs, this.gModel);
    this.status('');
    this.refresh(); this.draw();
  }
  makeBuffers() {
    const ctx = ensureCtx();
    for (const x of [this.real, this.mod]) {
      if (x.buf) continue;
      const b = ctx.createBuffer(2, x.chs[0].length, FS);
      b.copyToChannel(x.chs[0], 0); b.copyToChannel(x.chs[1], 1); x.buf = b;
    }
  }
  ready() { return !!(this.real && this.mod); }
  play(which) {
    if (!this.ready()) return;
    liveStop();
    this.makeBuffers();
    if (S.player && S.player.C === this) { S.player.set(which); this.refresh(); return; }
    stopAll();
    S.player = new Player(this, which); S.active = this;
    this.refresh();
  }
  switchAB() { if (S.player && S.player.C === this) { S.player.set(S.player.which === 'real' ? 'model' : 'real'); if (this.trial) this.trial.plays.switches++; this.refresh(); } }
  result(extra) {
    return { v: 1, ts: new Date().toISOString(), card: this.card.id, recording: this.card.recording.id, model: { ...this.model }, drive: { ...this.drive },
      renderHash: this.mod && this.mod.hash, renderStats: this.mod && this.mod.stats, lufs: { real: this.real && +this.real.lufs.toFixed(1), model: this.mod && +this.mod.lufs.toFixed(1) }, ...extra };
  }
  // ── blind A/B/X ──
  newTrial() {
    const realIsA = rnd() < 0.5;
    this.trial = { n: ++this.trialN, map: { A: realIsA ? 'real' : 'model', B: realIsA ? 'model' : 'real' }, x: rnd() < 0.5 ? 'A' : 'B', picked: null, xAns: null,
      ratings: { A: null, B: null }, plays: { A: 0, B: 0, X: 0, switches: 0 }, t0: performance.now(), done: false };
  }
  playBlind(slot) {
    if (!this.ready()) return;
    if (!this.trial) this.newTrial();
    const T = this.trial;
    T.plays[slot]++;
    const lab = slot === 'X' ? T.x : slot;
    this.play(T.map[lab]);
    T.playing = slot;
    this.refresh();
  }
  buildBlind() {
    const T = this.trial || (this.newTrial(), this.trial);
    const b = this.blindBox; b.innerHTML = '';
    const pb = (slot, title) => el('button', { class: T.playing === slot && S.player && S.player.C === this ? 'on' : '', text: `▶ ${slot}`, title, onclick: () => this.playBlind(slot) });
    const pick = (slot) => el('button', { class: T.picked === slot ? 'on' : '', text: slot, disabled: T.done, onclick: () => { T.picked = slot; this.buildBlind(); } });
    const xa = (slot) => el('button', { class: T.xAns === slot ? 'on' : '', text: slot, disabled: T.done, onclick: () => { T.xAns = slot; this.buildBlind(); } });
    const rA = rateRow((n) => { T.ratings.A = n; }), rB = rateRow((n) => { T.ratings.B = n; });
    if (T.ratings.A) rA.querySelectorAll('button')[T.ratings.A - 1].classList.add('on');
    if (T.ratings.B) rB.querySelectorAll('button')[T.ratings.B - 1].classList.add('on');
    const sub = el('button', { class: 'primary', text: 'Submit', disabled: T.done, onclick: () => this.submitBlind() });
    b.append(
      el('div', { class: 'row' }, el('b', { text: `Blind trial ${T.n}` }), pb('A', 'Clip A'), pb('B', 'Clip B'), pb('X', 'X = A or B, at random'),
        el('button', { text: '⇄ A/B', title: 'Flip A ↔ B at the same moment (key S)', onclick: () => { if (S.player && S.player.C === this) { this.switchAB(); T.playing = T.map.A === S.player.which ? 'A' : 'B'; this.buildBlind(); } } }),
        el('button', { text: '■', title: 'Stop', onclick: () => stopAll() })),
      el('div', { class: 'row q' }, el('span', { text: 'Which one is the real recording?' }), pick('A'), pick('B'), el('span', { class: 'meta', text: '  X was:' }), xa('A'), xa('B'), el('span', { class: 'meta', text: '(optional)' })),
      el('div', { class: 'row q' }, el('span', { text: 'How real does A sound?' }), rA, el('span', { text: '  B?' }), rB),
    );
    this.noteBox = this.noteBox || el('textarea', { placeholder: 'What gives it away? (optional: pops, hiss, too smooth, rhythm, tone…)' });
    b.append(this.noteBox);
    const foot = el('div', { class: 'row' }, sub);
    if (T.done) {
      foot.append(el('span', { class: 'verdict ' + (T.correct ? 'ok' : 'no'), text: T.correct ? `Correct: ${T.picked} was the real one.` : `Not quite: ${T.picked} was the model.` }),
        el('span', { class: 'meta', text: T.xAns ? ` X was ${T.x} (${T.xAns === T.x ? 'right' : 'wrong'}).` : '' }),
        el('button', { text: 'Next trial', onclick: () => { stopAll(); this.newTrial(); this.noteBox.value = ''; this.buildBlind(); } }));
    } else foot.append(el('span', { class: 'meta', text: 'Pick the real one; ratings optional. Stored in this browser.' }));
    b.append(foot);
  }
  submitBlind() {
    const T = this.trial;
    if (!T || !T.picked) { this.status('pick A or B first', true); return; }
    T.done = true;
    T.correct = T.map[T.picked] === 'real';
    const slotOf = (k) => (T.map.A === k ? 'A' : 'B');
    saveResult(this.result({ blind: true, trial: T.n, order: { ...T.map }, pickedReal: T.picked, correct: T.correct, x: T.x, xAnswer: T.xAns, xCorrect: T.xAns ? T.xAns === T.x : null,
      ratingA: T.ratings.A, ratingB: T.ratings.B, ratingReal: T.ratings[slotOf('real')], ratingModel: T.ratings[slotOf('model')], plays: { ...T.plays }, ms: Math.round(performance.now() - T.t0),
      note: (this.noteBox && this.noteBox.value.trim()) || null }));
    this.status('');
    this.buildBlind();
  }
  refresh() {
    const ready = this.ready(), mine = S.player && S.player.C === this;
    const blind = S.blind;
    this.root.classList.toggle('active', !!mine || !!(S.live && S.live.C === this));
    this.normal.style.display = blind ? 'none' : '';
    this.blindBox.style.display = blind ? '' : 'none';
    this.setup.style.display = blind ? 'none' : '';
    this.live.style.display = blind ? 'none' : '';
    this.metaEl.style.display = blind ? 'none' : '';
    this.plots.style.display = blind ? 'none' : '';
    for (const bt of [this.bReal, this.bModel, this.bSwitch]) bt.disabled = !ready;
    this.bReal.classList.toggle('on', !!mine && S.player.which === 'real');
    this.bModel.classList.toggle('on', !!mine && S.player.which === 'model');
    this.bLive.classList.toggle('on', !!(S.live && S.live.C === this && S.live.mode === 'manual'));
    this.bLiveTr.classList.toggle('on', !!(S.live && S.live.C === this && S.live.mode === 'trace'));
    if (blind && ready) this.buildBlind();
    else if (blind) this.blindBox.textContent = 'loading…';
    const c = this.card, m = this.model, k = m.kit ? ` + ${[m.kit.cyl, m.kit.carb, m.kit.restrict].join(' / ')}` : '';
    const lst = LISTENER_PRESETS[m.listener] ? LISTENER_PRESETS[m.listener].label : m.listener;
    this.metaEl.innerHTML = `Recording rpm (derived) p10 / p50 / p90 <b>${c.rpmStats.p10} / ${c.rpmStats.p50} / ${c.rpmStats.p90}</b>${c.rpmScale !== 1 ? ` (×${c.rpmScale}: read as 4-stroking)` : ''} · model <b>${esc(LAB_ENGINES[m.bike] ? LAB_ENGINES[m.bike].name : m.bike)}${esc(k)}</b>, ${esc(m.exhaust)}, ${esc(lst)}, ${this.drive.mode === 'steady' ? `steady ${this.drive.rpm} rpm @ ${Math.round(this.drive.thr * 100)} %` : 'follows the trace'}` +
      (ready ? `<br>Loudness real <b>${this.real.lufs.toFixed(1)}</b> / model <b>${this.mod.lufs.toFixed(1)}</b> LUFS → both ${TARGET_LUFS} LUFS${this.trim < 1 ? ` (${db(this.trim).toFixed(1)} dB common peak guard)` : ''} · model clip ${this.mod.stats.ms} ms render (${(this.mod.stats.rtf * 100).toFixed(0)} % real time), NaN ${this.mod.stats.nan}, hash ${this.mod.hash}` : '');
  }
  draw() {
    this._clean = null;
    if (S.blind) return;
    // rpm trace
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const prep = (cv) => { const r = cv.getBoundingClientRect(), W = Math.max(50, r.width), H = Math.max(40, r.height); cv.width = W * dpr; cv.height = H * dpr; const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); return [x, W, H]; };
    {
      const [x, W, H] = prep(this.cvTrace), tr = this.card.trace;
      let lo = Infinity, hi = -Infinity; for (const p of tr) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
      lo = Math.floor(lo / 1000) * 1000; hi = Math.ceil(hi / 1000) * 1000; if (hi - lo < 2000) { lo -= 1000; hi += 1000; }
      const L = 36, R = W - 6, T = 14, Bm = H - 16, X = (t) => L + t / this.card.seconds * (R - L), Y = (v) => Bm - (v - lo) / (hi - lo) * (Bm - T);
      x.font = '10px system-ui'; x.fillStyle = '#5d646f'; x.textAlign = 'right';
      for (let v = lo; v <= hi; v += (hi - lo > 6000 ? 2000 : 1000)) { x.fillText((v / 1000) + 'k', L - 4, Y(v) + 3); x.fillStyle = '#20252c'; x.fillRect(L, Y(v), R - L, 1); x.fillStyle = '#5d646f'; }
      x.textAlign = 'left'; x.fillStyle = '#8b929d'; x.fillText('rpm (derived from the recording) vs time', L, 10);
      x.beginPath(); tr.forEach((p, i) => (i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1])))); x.strokeStyle = '#4fa3ff'; x.lineWidth = 1.4; x.stroke();
      if (this.drive.mode === 'steady') { x.strokeStyle = '#ff8a4a'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(L, Y(this.drive.rpm)); x.lineTo(R, Y(this.drive.rpm)); x.stroke(); x.setLineDash([]); }
      this._trCv = { X, H, T, Bm };
    }
    {
      const [x, W, H] = prep(this.cvSpec);
      if (!this.real || !this.real.spec || !this.mod || !this.mod.spec) return;
      const all = [...this.real.spec, ...this.mod.spec].map((p) => p[1]);
      const hi = Math.ceil(Math.max(...all) / 10) * 10, lo = hi - 60;
      const L = 30, R = W - 6, T = 14, Bm = H - 14;
      const X = (f) => L + Math.log(f / 30) / Math.log(12000 / 30) * (R - L), Y = (v) => Bm - (Math.max(lo, v) - lo) / (hi - lo) * (Bm - T);
      x.font = '10px system-ui'; x.fillStyle = '#5d646f'; x.textAlign = 'center';
      for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { x.fillStyle = '#20252c'; x.fillRect(X(f), T, 1, Bm - T); x.fillStyle = '#5d646f'; x.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), X(f), H - 3); }
      x.textAlign = 'right'; for (let v = lo; v <= hi; v += 20) x.fillText(String(v - hi), L - 3, Y(v) + 3);
      const line = (sp, col) => { x.beginPath(); sp.forEach((p, i) => (i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1])))); x.strokeStyle = col; x.lineWidth = 1.4; x.stroke(); };
      line(this.real.spec, '#4fa3ff'); line(this.mod.spec, '#ff8a4a');
      x.textAlign = 'left'; x.fillStyle = '#8b929d'; x.fillText('spectrum (dB, loudness-matched):', L, 10);
      if (!S.blind) { x.fillStyle = '#4fa3ff'; x.fillText('real', L + 170, 10); x.fillStyle = '#ff8a4a'; x.fillText('model', L + 196, 10); }
    }
  }
}

// position cursor on the rpm plot while playing
function cursorLoop() {
  const P = S.player;
  if (P && !S.blind) {
    const C = P.C; if (!C._trCv) C.draw();
    const { X, T, Bm } = C._trCv, cv = C.cvTrace, x = cv.getContext('2d');
    if (!C._clean) C._clean = x.getImageData(0, 0, cv.width, cv.height);
    x.putImageData(C._clean, 0, 0);
    const px = X(P.pos());
    x.fillStyle = P.which === 'real' ? '#4fa3ff' : '#ff8a4a'; x.fillRect(px - 0.75, T, 1.5, Bm - T);
  }
  for (const C of S.cards) if (C._clean && (!P || P.C !== C)) { const x = C.cvTrace.getContext('2d'); x.putImageData(C._clean, 0, 0); C._clean = null; }
  requestAnimationFrame(cursorLoop);
}

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  const C = (S.player && S.player.C) || S.active;
  if (!C) return;
  if (e.code === 'KeyS') { if (S.blind) { if (S.player && S.player.C === C) { C.switchAB(); if (C.trial) C.trial.playing = C.trial.map.A === S.player.which ? 'A' : 'B'; C.buildBlind(); } } else C.switchAB(); e.preventDefault(); }
  else if (e.code === 'Space') { if (S.player) stopAll(); else if (!S.blind) C.play('real'); e.preventDefault(); }
  else if (!S.blind && e.code === 'KeyR') C.play('real');
  else if (!S.blind && e.code === 'KeyM') C.play('model');
  else if (S.blind && ['KeyA', 'KeyB', 'KeyX'].includes(e.code)) C.playBlind(e.code.slice(3));
});

$('blind').checked = S.blind;
$('blind').onchange = () => { S.blind = $('blind').checked; stopAll(); liveStop(); for (const C of S.cards) { C.refresh(); C.draw(); } };

// ── boot ────────────────────────────────────────────────────────────────────
async function boot() {
  let refs;
  try { const r = await fetch(REFS + 'refs.json'); if (!r.ok) throw new Error('HTTP ' + r.status); refs = await r.json(); }
  catch (err) { $('grid').textContent = 'Could not load the reference list (sound-refs/refs.json): ' + err.message; return; }
  const seen = new Set();
  for (const card of refs.cards) {
    const C = new Card(card); S.cards.push(C); $('grid').append(C.root);
    const r = card.recording;
    if (!seen.has(r.id)) { seen.add(r.id); $('credits').append(el('li', { html: `${esc(r.credit || r.attribution)} — <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a> · ${licLink(r.licence)}${r.conditions ? ` <i>(${esc(r.conditions)})</i>` : ''}` })); }
  }
  renderSummary();
  requestAnimationFrame(() => S.cards.forEach((C) => C.draw()));
  window.addEventListener('resize', () => S.cards.forEach((C) => { C._clean = null; C.draw(); }));
  requestAnimationFrame(cursorLoop);
  const want = Q.get('card');
  if (want && $('card-' + want)) $('card-' + want).scrollIntoView();
  // recordings first (small), then the model clips one by one in the worker (the visible / requested card first)
  await Promise.all(S.cards.map((C) => C.loadReal().catch((err) => C.status('recording failed to load: ' + err.message, true))));
  const order = [...S.cards].sort((a, b) => (b.card.id === want) - (a.card.id === want));
  for (const C of order) queueRender(C);
  await S.renderQ;
  if (SHOT) {
    window.__report = { cards: S.cards.map((C) => ({ id: C.card.id, real: !!C.real, model: !!C.mod, lufsReal: C.real && +C.real.lufs.toFixed(2), lufsModel: C.mod && +C.mod.lufs.toFixed(2),
      gReal: +db(C.gReal).toFixed(2), gModel: +db(C.gModel).toFixed(2), nan: C.mod ? C.mod.stats.nan : -1, peak: C.mod ? +C.mod.peak.toFixed(4) : -1, ms: C.mod ? C.mod.stats.ms : -1, hash: C.mod && C.mod.hash, error: C.st.classList.contains('err') ? C.st.textContent : null })) };
  }
  window.__ready = true;
}
window.__cmp = { S, loudness, exportObj };
boot();
