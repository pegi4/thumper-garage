// ─────────────────────────────────────────────────────────────────────────────
// Engine Lab — standalone page for the physical engine + exhaust sound model (src/audio/physical/).
// Visuals come from PhysicalEngineSound.getVisualState(): the model publishes a 60 Hz frame (instantaneous
// state + pipe pressure profiles), the last full 720° cycle (1° bins) and, on request, a strobe of 120
// snapshots every 6° of one cycle (slow motion). Before audio is enabled the same model runs silently on the
// main thread ("preview"), so every visual works without sound (and in screenshot mode).
// URL: ?bike=xr650l&exhaust=<id>&b=<id>&listener=rear&rpm=3200&thr=0.45&deg=20&slow=1&shot=1
// ─────────────────────────────────────────────────────────────────────────────
import { PhysicalEngineSound } from '../src/audio/physical/index.js';
import { BIKE_ENGINES, LAB_ENGINES } from '../src/audio/physical/bikes.js';
import { LISTENER_PRESETS, VIZ } from '../src/audio/physical/model.js';
import { SPECS } from '../src/data/specs.js';

const Q = new URLSearchParams(location.search);
const SHOT = Q.get('shot') === '1';
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2, P4 = 4 * Math.PI, R2D = 180 / Math.PI;
const NPTS = VIZ.NPTS, NIPTS = VIZ.NIPTS, STRIDE = 8 + NPTS * 2 + NIPTS;
const PATM = 101325;

const snd = new PhysicalEngineSound({ mode: 'free', gainMode: 'comfort', seed: 0x5eed, listener: Q.get('listener') || 'rear' });
window.__lab = { snd };

// ── UI state ────────────────────────────────────────────────────────────────
const ui = { bike: BIKE_ENGINES[Q.get('bike')] || LAB_ENGINES[Q.get('bike')] ? Q.get('bike') : 'xr650l', exA: Q.get('exhaust'), exB: Q.get('b'), ab: 'A',
  thr: 0, hold: false, snap: 1, gear: 0, extra: 0, slow: Q.get('slow') === '1', slowF: 0.02, clutch: 1, running: false };
const ctl = { rpm: 0, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: true, limiter: false, loadTorque: 0, extraInertia: 0 };

function fillSelect(sel, items, value) {
  sel.innerHTML = '';
  for (const it of items) { const o = document.createElement('option'); o.value = it.id; o.textContent = it.name; sel.appendChild(o); }
  if (value && items.some((i) => i.id === value)) sel.value = value;
}

// app bikes, then the sound-only Engine Lab bikes (multi-cylinder / graph exhaust networks, multicyl.js)
for (const [label, set] of [['Game bikes', BIKE_ENGINES], ['Sound only (Engine Lab)', LAB_ENGINES]]) {
  const g = document.createElement('optgroup'); g.label = label;
  for (const id of Object.keys(set)) {
    const o = document.createElement('option'); o.value = id;
    const n = set[id].cylinders > 1 ? ` (${set[id].cylinders} cyl)` : '';
    // sound-only singles carry the model year / homologation variant they default to (e.g. SX 125 "E4 (2018–20, KX1)")
    const vr = set[id].variant ? ` — ${set[id].variant}` : '';
    o.textContent = ((SPECS[id] && SPECS[id].name) || set[id].name || id) + vr + n; g.appendChild(o);
  }
  $('bike').appendChild(g);
}
if (Q.get('quality')) { snd.setQuality(Q.get('quality')); $('quality').value = snd.quality; }
fillSelect($('listener'), Object.entries(LISTENER_PRESETS).map(([id, p]) => ({ id, name: p.label })), snd.listener);

// two-stroke engine kits (kits-2t.js): cylinder / carb / factory version, only for the Tomos defs that have them
function fillKits(id) {
  const k = snd.kitOptions(id);
  for (const [key, el] of [['cyl', 'kitCyl'], ['carb', 'kitCarb'], ['restrict', 'kitRestrict']]) {
    const show = !!(k && k[key] && k[key].length > 1);
    $('k-' + key).classList.toggle('show', show);
    if (k && k[key]) fillSelect($(el), k[key], k[key][0].id);
    if (k && k[key]) for (const o of $(el).options) { const it = k[key].find((x) => x.id === o.value); if (it) o.title = it.provenance; }
  }
  const pre = Q.get('kit'); // URL preset e.g. kit=airsal65+sha1616+r25 (used once)
  if (k && pre && !ui.kitPreset) { ui.kitPreset = true; for (const p of pre.split(/[+, ]/)) for (const el of ['kitCyl', 'kitCarb', 'kitRestrict']) if ([...$(el).options].some((o) => o.value === p.replace(/^r(?=\d)/, ''))) $(el).value = p.replace(/^r(?=\d)/, ''); }
  snd.kit = k ? { cyl: $('kitCyl').value, carb: $('kitCarb').value, restrict: $('kitRestrict').value } : null;
  $('k-auto').classList.toggle('show', !!(LAB_ENGINES[id] && LAB_ENGINES[id].drive && LAB_ENGINES[id].drive.type === 'auto2'));
}
function setKit() {
  snd.setKit({ cyl: $('kitCyl').value, carb: $('kitCarb').value, restrict: $('kitRestrict').value });
  applyExhaust(true);
  if (ui.running) restartAfterChange();
}
function isAuto() { const e = snd.engine; return !!(e && e.drive && e.drive.type === 'auto2'); }

function setBike(id) {
  ui.bike = id; $('bike').value = id;
  fillKits(id);
  snd.setBike(id, SPECS[id]);
  const opts = snd.exhaustOptions(id);
  const list = opts.map((o) => ({ id: o.id, name: (o.virtual && !o.id.endsWith('-straight') ? '[VIRTUAL] ' : '') + o.name }));
  const a = ui.exA && opts.some((o) => o.id === ui.exA) ? ui.exA : `${id}-stock`;
  const pref = opts.find((o) => /akrapovic/.test(o.id)) || opts.find((o) => o.core === 'straight-through' && !o.id.endsWith('-straight')) || opts[1];
  const b = ui.exB && opts.some((o) => o.id === ui.exB) ? ui.exB : (pref ? pref.id : a);
  fillSelect($('exA'), list, a); fillSelect($('exB'), list, b);
  ui.exA = a; ui.exB = b; ui.ab = 'A';
  fillSelect($('intake'), snd.intakeOptions(id), null);
  applyExhaust(true);
  ui.exA = null; ui.exB = null; // URL preset used once
  ui.exA = $('exA').value; ui.exB = $('exB').value;
}

function currentEx() { return ui.ab === 'A' ? $('exA').value : $('exB').value; }

function applyExhaust(instant) {
  const id = currentEx();
  const o = snd.exhaustOptions(ui.bike).find((x) => x.id === id);
  const knobs = {};
  $('k-discs').classList.toggle('show', !!(o && o.knobs && o.knobs.discs != null));
  $('k-pack').classList.toggle('show', !!(o && o.knobs && o.knobs.packing != null));
  if (o && o.knobs && o.knobs.discs != null) knobs.discs = +$('discs').value;
  if (o && o.knobs && o.knobs.packing != null) knobs.packing = +$('pack').value;
  // multi-cylinder networks (networks-multi.js): removable dB killer, FZ6 4→2 header pairing
  for (const [k, el] of [['killer', 'killer'], ['pairing', 'pairing']]) {
    const has = !!(o && o.knobs && o.knobs[k] != null);
    $('k-' + el).classList.toggle('show', has);
    if (has) { if (!$(el).dataset.touched) $(el).value = String(o.knobs[k]); knobs[k] = k === 'killer' ? +$(el).value : $(el).value; }
  }
  snd.setExhaust(id, { instant: !!instant, knobs });
  $('abBtn').textContent = ui.ab === 'A' ? 'A ▸ B' : 'B ▸ A';
  $('abBtn').classList.toggle('on', ui.ab === 'B');
  renderExInfo(o, snd.cfg.exhaust.meta);
  layoutPipe = null;
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function renderExInfo(o, meta) {
  if (!o) { $('exinfo').textContent = ''; return; }
  const g = o.geometry || {};
  const geo = [g.header_od_mm && `header Ø${g.header_od_mm}`, g.header_len_mm && `${g.header_len_mm} mm`, g.canister_len_mm && `can ${g.canister_len_mm}×${g.canister_od_mm || '?'}`, g.outlet_mm && `outlet Ø${g.outlet_mm}`].filter(Boolean).join(' · ');
  const urls = (o.urls || []).slice(0, 3).map((u) => { let h = u; try { h = new URL(u).hostname.replace(/^www\./, ''); } catch { /* keep */ } return `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(h)}</a>`; }).join(' · ');
  const isVirtual = o.virtual && !o.id.endsWith('-straight');
  $('exinfo').innerHTML = `
    <div class="nm">${esc(o.name)}</div>
    <div class="meta">${isVirtual ? '<span class="vir">VIRTUAL — simulated, not a real product for this bike</span> · ' : ''}${esc(o.type || o.kind || '')}${o.core ? ' · ' + esc(o.core) : ''}${o.confidence ? ' · data ' + esc(o.confidence) : ''}</div>
    ${o.sound ? `<div class="snd">“${esc(o.sound)}”</div>` : ''}
    <details><summary>geometry &amp; provenance</summary>
      <div>${esc(geo)}</div>
      <ul style="padding-left:16px;margin:4px 0">${(meta && meta.assumptions || []).slice(0, 6).map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      <div>${esc(o.provenance || '')}</div>${urls ? `<div>${urls}</div>` : ''}
    </details>`;
}

// ── controls ────────────────────────────────────────────────────────────────
$('bike').onchange = () => { setBike($('bike').value); if (ui.running) restartAfterChange(); };
$('exA').onchange = () => { ui.ab = 'A'; applyExhaust(false); };
$('exB').onchange = () => { ui.ab = 'B'; applyExhaust(false); };
$('abBtn').onclick = () => { ui.ab = ui.ab === 'A' ? 'B' : 'A'; applyExhaust(false); };
$('discs').oninput = () => { $('o-discs').textContent = $('discs').value; applyExhaust(false); };
$('killer').onchange = () => { $('killer').dataset.touched = '1'; applyExhaust(false); };
$('pairing').onchange = () => { $('pairing').dataset.touched = '1'; applyExhaust(false); };
$('pack').oninput = () => { $('o-pack').textContent = Math.round($('pack').value * 100) + '%'; applyExhaust(false); };
$('intake').onchange = () => snd.setIntake($('intake').value);
for (const el of ['kitCyl', 'kitCarb', 'kitRestrict']) $(el).onchange = setKit;
$('listener').onchange = () => snd.setListener($('listener').value);
$('quality').onchange = () => snd.setQuality($('quality').value);
$('thr').oninput = () => { ui.thr = +$('thr').value; $('o-thr').textContent = Math.round(ui.thr * 100) + '%'; };
$('snap').oninput = () => { ui.snap = +$('snap').value; $('o-snap').textContent = Math.round(ui.snap * 100) + '%'; };
$('gear').oninput = () => { ui.gear = +$('gear').value; $('o-gear').textContent = ui.gear ? String(ui.gear) : 'N'; if (snd.ready) snd.sfx(ui.gear ? 'shift' : 'neutral', 0.7); };
$('load').oninput = () => { ui.extra = +$('load').value; $('o-load').textContent = Math.round(ui.extra * 100) + '%'; if (isAuto()) snd.event({ type: 'road', grade: ui.extra * 0.18 }); };
$('elec').onclick = () => start('electric');
$('kick').onclick = () => start('kick');
$('kill').onclick = () => { snd.playStop(); ui.running = false; };
const hold = $('hold');
const setHold = (b) => { ui.hold = b; hold.classList.toggle('on', b); };
hold.addEventListener('pointerdown', (e) => { hold.setPointerCapture(e.pointerId); setHold(true); });
hold.addEventListener('pointerup', () => setHold(false));
hold.addEventListener('pointercancel', () => setHold(false));
$('slow').onclick = () => setSlow(!ui.slow);
$('slowf').onchange = () => { ui.slowF = +$('slowf').value; };
$('audio').onclick = async () => {
  const wasRunning = ui.running;
  $('audio').disabled = true; $('audio').textContent = 'Loading…';
  const ok = await snd.unlock();
  $('audio').textContent = ok ? 'Audio on' : 'Audio failed';
  if (ok) {
    snd.setBike(ui.bike, SPECS[ui.bike]); applyExhaust(true);
    snd.setIntake($('intake').value); snd.setListener($('listener').value);
    if (wasRunning) { snd.setState({ w: Math.max(80, lastRpm * Math.PI / 30) }); snd.event({ type: 'warm', value: 1 }); snd.playStart('electric'); }
  }
};
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { setHold(true); e.preventDefault(); }
  else if (e.code === 'KeyB' && !e.repeat) $('abBtn').click();
  else if (e.code === 'KeyM' && !e.repeat) setSlow(!ui.slow);
  else if (e.code === 'KeyE' && !e.repeat) start();
  else if (e.code === 'KeyK' && !e.repeat) $('kill').click();
  else if (/^Digit[0-5]$/.test(e.code) || e.code === 'KeyN') { $('gear').value = e.code === 'KeyN' ? 0 : +e.code.slice(5); $('gear').oninput(); }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') setHold(false); });

function start(kind) {
  if (!kind) kind = snd.engine && snd.engine.starter === 'kick' ? 'kick' : 'electric';
  snd.playStart(kind); ui.running = true;
}
function restartAfterChange() { snd.setState({ w: 0 }); ui.running = false; }

// road load: bike + rider 200 kg, rear wheel r 0.33 m; gear → reflected inertia and load torque at the crank
function roadLoad(w) {
  const e = snd.engine; if (!e || ui.gear === 0) return { T: 0, J: 0, clutch: 1, v: 0 };
  // two-speed centrifugal automatic: the engine model drives its own rolling road through both clutches (twostroke.js)
  if (isAuto()) return { T: 0, J: 0, clutch: 1, v: (snd.vis.frame[56] || 0) / 3.6 };
  const fd = e.finalDrive, prim = +e.primaryRatio || 2.2, fin = (typeof fd === 'number' ? fd : fd && fd.front ? fd.rear / fd.front : 0) || 3.0, gr = (e.ratios && e.ratios[ui.gear - 1]) || 1;
  const R = prim * gr * fin, rw = 0.33, m = 200;
  const v = Math.max(0, w) * rw / R;
  const F = 0.015 * m * 9.81 + 0.5 * 1.2 * 0.62 * v * v + ui.extra * m * 9.81 * 0.18;
  return { T: F * rw / R, J: (m * rw * rw + 1.2) / (R * R), v };
}

// ── visual state helpers ────────────────────────────────────────────────────
let lastRpm = 0, layoutPipe = null;
const slow = { buf: null, n: 0, pos: 0, gotN: -1, waiting: false, rpm: 1300 };
function setSlow(b) {
  ui.slow = b; $('slow').classList.toggle('on', b);
  slow.buf = null; slow.waiting = false;
  if (b) requestStrobe();
}
function requestStrobe() { slow.gotN = snd.vis.strobeN; slow.waiting = true; snd.captureStrobe(); }

/** instantaneous state used by all visualisers: { deg, p, T, V, Lin, Lex, xb, spark, pipes(k), stroke } */
const S = { deg: 0, p: PATM, T: 300, V: 0, Lin: 0, Lex: 0, xb: 0, spark: 0, pipeA: new Float32Array(NPTS), pipeB: new Float32Array(NPTS), pipeI: new Float32Array(NIPTS), rpm: 0 };
function sampleState(dtWall) {
  const vs = snd.getVisualState(), g = vs.geometry, f = vs.frame, cyc = vs.cycle;
  if (!g) return vs;
  if (ui.slow) {
    if (slow.waiting && vs.strobeN !== slow.gotN && vs.strobe) {
      slow.buf = Float32Array.from(vs.strobe); slow.n = slow.buf[1]; slow.rpm = Math.max(60, slow.buf[5]); slow.pos = 0; slow.waiting = false;
    }
    if (slow.buf) {
      // one 720° cycle lasts 120/rpm s in real time → slowed by slowF
      const cycT = 120 / slow.rpm / ui.slowF;
      slow.pos += dtWall / cycT * slow.n;
      if (slow.pos >= slow.n - 1) { slow.pos = slow.n - 1.001; if (!slow.waiting) requestStrobe(); }
      if (slow.pos >= slow.n - 1.001 && !slow.waiting) { /* hold last frame until the next capture arrives */ }
      if (!slow.waiting && slow.pos >= slow.n - 1.001) slow.pos = 0;
      const i = Math.floor(slow.pos), fr = slow.pos - i, b = slow.buf, a0 = 8 + i * STRIDE, a1 = 8 + Math.min(slow.n - 1, i + 1) * STRIDE;
      const L = (k) => b[a0 + k] + (b[a1 + k] - b[a0 + k]) * fr;
      let d0 = b[a0], d1 = b[a1]; if (d1 < d0) d1 += 720;
      S.deg = (d0 + (d1 - d0) * fr) % 720; S.p = L(1); S.Lin = L(2); S.Lex = L(3); S.xb = L(4); S.T = L(5); S.V = L(6) * 1e-6; S.spark = b[a0 + 7];
      for (let k = 0; k < NPTS; k++) { S.pipeA[k] = L(8 + k); S.pipeB[k] = L(8 + NPTS + k); }
      for (let k = 0; k < NIPTS; k++) S.pipeI[k] = L(8 + 2 * NPTS + k);
      S.rpm = slow.rpm;
      return vs;
    }
  }
  const cr = vs.crank;
  const deg = cr.deg % 720, bin = Math.min(719, Math.max(0, deg | 0));
  S.deg = deg; S.rpm = f[21] || cr.rpm;
  const havePCycle = vs.cycleN > 0 && cyc[16 + bin] > 0;
  S.p = havePCycle ? cyc[16 + bin] : f[5] || PATM;
  S.T = havePCycle ? cyc[16 + 3600 + bin] : f[6] || 300;
  S.V = g.V[bin]; S.Lin = g.liftIn[bin]; S.Lex = g.liftEx[bin]; // mm
  // burn fraction from the stroke position (frame xb is a 60 Hz snapshot)
  S.xb = deg < 150 && S.T > 900 ? Math.min(1, deg / 50) : deg >= 690 && S.T > 900 ? 0.05 : 0;
  S.spark = deg > 700 || deg < 6 ? (f[34] ? 1 : 0) : 0;
  for (let k = 0; k < NPTS; k++) { S.pipeA[k] = f[64 + k]; S.pipeB[k] = f[64 + NPTS + k]; }
  for (let k = 0; k < NIPTS; k++) S.pipeI[k] = f[64 + 2 * NPTS + k];
  return vs;
}

// ── canvas plumbing ─────────────────────────────────────────────────────────
const cards = {};
for (const id of ['c-xs', 'c-crank', 'c-pv', 'c-spec', 'c-pipe']) {
  const cv = $(id).querySelector('canvas');
  cards[id] = { cv, ctx: cv.getContext('2d'), w: 0, h: 0 };
}
function fit(c) {
  const r = c.cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(10, Math.round(r.width * dpr)), H = Math.max(10, Math.round(r.height * dpr));
  if (c.cv.width !== W || c.cv.height !== H) { c.cv.width = W; c.cv.height = H; }
  c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); c.w = r.width; c.h = r.height;
  c.ctx.clearRect(0, 0, c.w, c.h);
  return c.ctx;
}
const COL = { grid: '#222831', axis: '#3a414c', dim: '#8b929d', txt: '#c9cdd3', p: '#ffb340', ex: '#ff5a4a', in: '#4fa3ff', acc: '#ff6a2b', ok: '#5fd38d', spark: '#fff7b0', vir: '#c77dff' };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
function strokeOf(deg) { return deg < 180 ? 'POWER' : deg < 360 ? 'EXHAUST' : deg < 540 ? 'INTAKE' : 'COMPRESSION'; }

// gas colour: fresh charge blue → compressed violet → flame orange/yellow (by T) → burnt brown-grey
function gasColour(deg, T, p, xb) {
  const fresh = [70, 140, 255], burnt = [120, 100, 90], flame = [255, 150, 40], hot = [255, 235, 160];
  if (deg >= 360 && deg < 540) return mix(fresh, burnt, 0.12);
  if (deg >= 540 && xb < 0.02) return mix(fresh, [170, 110, 255], clamp((p / PATM - 1) / 20, 0, 1));
  if (T > 1500) return mix(flame, hot, clamp((T - 1500) / 1000, 0, 1));
  if (T > 800) return mix(burnt, flame, clamp((T - 800) / 700, 0, 1));
  return mix(burnt, [90, 90, 95], 0.3);
}

// ── cross-section ───────────────────────────────────────────────────────────
function drawXS(g) {
  const c = cards['c-xs'], x = fit(c), W = c.w, H = c.h;
  const B = g.bore, Sk = g.stroke, r = Sk / 2, l = g.rod;
  const scale = Math.min((W - 40) / (B * 1.9), (H - 70) / (Sk + l + r + B * 0.75));
  const cx = W / 2, deckY = 54 + B * 0.32 * scale;
  const th = S.deg / R2D; // 0 = firing TDC
  const sx = r * Math.sin(th), pinDrop = r * (1 - Math.cos(th)) + l - Math.sqrt(l * l - sx * sx);
  const clr = g.Vc / (Math.PI / 4 * B * B); // clearance height
  const pistonTop = deckY + (clr + pinDrop) * scale;
  const crankY = deckY + (clr + r + l + 0.012) * scale;
  const bw = B * scale;
  // block
  x.fillStyle = '#1b1f26'; x.fillRect(cx - bw / 2 - 14, deckY - 6, bw + 28, crankY - deckY + 6);
  x.fillStyle = '#20252d'; x.beginPath(); x.arc(cx, crankY, (r + 0.02) * scale, 0, TAU); x.fill();
  // gas
  const col = gasColour(S.deg, S.T, S.p, S.xb);
  x.fillStyle = rgb(col, 0.9); x.fillRect(cx - bw / 2, deckY - 4, bw, pistonTop - deckY + 4);
  // head (pent-roof)
  const roofH = B * 0.3 * scale;
  x.fillStyle = '#2a3039';
  x.beginPath(); x.moveTo(cx - bw / 2 - 14, deckY - 4); x.lineTo(cx - bw / 2, deckY - 4); x.lineTo(cx, deckY - 4 - roofH * 0.55); x.lineTo(cx + bw / 2, deckY - 4); x.lineTo(cx + bw / 2 + 14, deckY - 4);
  x.lineTo(cx + bw / 2 + 14, 24); x.lineTo(cx - bw / 2 - 14, 24); x.closePath(); x.fill();
  // combustion chamber gas under the roof
  x.fillStyle = rgb(col, 0.9);
  x.beginPath(); x.moveTo(cx - bw / 2, deckY - 3); x.lineTo(cx, deckY - 4 - roofH * 0.55 + 2); x.lineTo(cx + bw / 2, deckY - 3); x.closePath(); x.fill();
  // ports
  const portW = B * 0.33 * scale;
  x.fillStyle = '#0f1216';
  x.fillRect(cx - bw / 2 - 14, 30, bw * 0.3 + 14, portW * 0.7);
  x.fillRect(cx + bw / 2 - bw * 0.3, 30, bw * 0.3 + 14, portW * 0.7);
  // port flow tint
  const inFlow = S.Lin > 0.2, exFlow = S.Lex > 0.2;
  if (inFlow) { x.fillStyle = 'rgba(79,163,255,0.45)'; x.fillRect(cx - bw / 2 - 14, 30, bw * 0.3 + 14, portW * 0.7); }
  if (exFlow) { x.fillStyle = rgb(col, 0.55); x.fillRect(cx + bw / 2 - bw * 0.3, 30, bw * 0.3 + 14, portW * 0.7); }
  // valves (lift exaggerated ×2.5 for visibility)
  const vlv = (side, lift, colr) => {
    const vx = cx + side * bw * 0.27, seatY = deckY - 4 - roofH * 0.25, d = (side < 0 ? 0.36 : 0.31) * B * scale * 0.9;
    const y = seatY + lift * 1e-3 * 2.2 * scale; // lift in mm, drawn ×2.2
    x.strokeStyle = colr; x.lineWidth = 3; x.beginPath(); x.moveTo(vx - side * 0.2 * d, 22); x.lineTo(vx, y); x.stroke();
    x.fillStyle = colr; x.beginPath(); x.moveTo(vx - d / 2, y); x.lineTo(vx + d / 2, y); x.lineTo(vx + d * 0.18, y - 6); x.lineTo(vx - d * 0.18, y - 6); x.closePath(); x.fill();
  };
  vlv(-1, S.Lin, COL.in); vlv(1, S.Lex, COL.ex);
  // spark plug
  x.fillStyle = '#d8d8d8'; x.fillRect(cx - 3, 16, 6, deckY - 4 - roofH * 0.55 - 14);
  const sparkOn = S.spark && (S.deg > 690 || S.deg < 12);
  if (sparkOn) {
    const gy = deckY - 4 - roofH * 0.55 + 2;
    const grd = x.createRadialGradient(cx, gy, 0, cx, gy, 26); grd.addColorStop(0, 'rgba(255,250,200,1)'); grd.addColorStop(1, 'rgba(255,220,120,0)');
    x.fillStyle = grd; x.beginPath(); x.arc(cx, gy, 26, 0, TAU); x.fill();
  }
  // flame front during combustion
  if (S.deg < 120 && S.T > 1200 && !ui.slow) { /* colour already carries it */ }
  // piston
  const ph = B * 0.42 * scale;
  x.fillStyle = '#b8bec6'; x.fillRect(cx - bw / 2 + 1, pistonTop, bw - 2, ph);
  x.fillStyle = '#7f8792'; for (let i = 0; i < 3; i++) x.fillRect(cx - bw / 2 + 1, pistonTop + 4 + i * 5, bw - 2, 1.5);
  const pinY = pistonTop + ph * 0.55;
  // crank + rod
  const cpx = cx + sx * scale, cpy = crankY - r * Math.cos(th) * scale;
  x.fillStyle = '#3a414c'; x.beginPath(); x.arc(cx, crankY, r * scale * 1.35, 0, TAU); x.fill();
  x.fillStyle = '#4b535f'; x.beginPath(); x.arc(cx - sx * scale * 0.9, crankY + r * Math.cos(th) * scale * 0.9, r * scale * 0.75, 0, TAU); x.fill(); // counterweight
  x.strokeStyle = '#9aa3ae'; x.lineWidth = Math.max(5, B * 0.14 * scale); x.lineCap = 'round';
  x.beginPath(); x.moveTo(cx, pinY); x.lineTo(cpx, cpy); x.stroke();
  x.fillStyle = '#d0d5db'; x.beginPath(); x.arc(cpx, cpy, 5, 0, TAU); x.fill(); x.beginPath(); x.arc(cx, pinY, 4, 0, TAU); x.fill();
  x.fillStyle = '#5d646f'; x.beginPath(); x.arc(cx, crankY, 4, 0, TAU); x.fill();
  // labels
  x.font = '600 12px system-ui'; x.fillStyle = COL.txt; x.textAlign = 'center';
  x.fillText(strokeOf(S.deg), cx, H - 30);
  x.font = '11px system-ui'; x.fillStyle = COL.dim;
  x.fillText(`${S.deg.toFixed(0)}° · ${(S.p / 1e5).toFixed(1)} bar · ${S.T.toFixed(0)} K`, cx, H - 14);
  x.textAlign = 'left'; x.fillStyle = COL.in; x.fillText('IN', 8, 46); x.textAlign = 'right'; x.fillStyle = COL.ex; x.fillText('EX', W - 8, 46);
  x.textAlign = 'left';
}

// ── 720° crank chart ────────────────────────────────────────────────────────
function drawCrank(g, vs) {
  const c = cards['c-crank'], x = fit(c), W = c.w, H = c.h;
  const L = 44, R = W - 50, T = 30, Bm = H - 22;
  const lift0 = Bm - 6, liftH = (Bm - T) * 0.26, portT = T + (Bm - T) * 0.52, portB = Bm - (Bm - T) * 0.3;
  const X = (d) => L + (d / 720) * (R - L);
  const cyc = vs.cycle, have = vs.cycleN > 0;
  // strokes
  const names = g.twoStroke ? ['expansion · blowdown', 'scavenge · compression', 'expansion · blowdown', 'scavenge · compression'] : ['power', 'exhaust', 'intake', 'compression'];
  for (let i = 0; i < 4; i++) {
    x.fillStyle = i % 2 ? '#14181e' : '#171b22'; x.fillRect(X(i * 180), T, X(180) - X(0), Bm - T);
    x.fillStyle = '#a3aab4'; x.font = '600 10px system-ui'; x.textAlign = 'center'; x.fillText(names[i].toUpperCase(), X(i * 180 + 90), Bm + 14); x.font = '10px system-ui';
  }
  x.textAlign = 'center';
  for (const d of [0, 180, 360, 540, 720]) { x.fillStyle = '#2b313a'; x.fillRect(X(d), T, 1, Bm - T); x.fillStyle = '#6b727d'; x.fillText(d === 0 || d === 720 || (d === 360 && g.twoStroke) ? 'TDC firing' : d === 360 ? 'TDC overlap' : 'BDC', clamp(X(d), L + 24, R - 20), Bm + 14); }
  // valve lift curves
  let maxL = 1e-9; for (let d = 0; d < 720; d++) maxL = Math.max(maxL, g.liftIn[d], g.liftEx[d]);
  const lift = (arr, colr) => {
    x.beginPath(); x.moveTo(X(0), lift0);
    for (let d = 0; d < 720; d++) x.lineTo(X(d), lift0 - arr[d] / maxL * liftH);
    x.lineTo(X(720), lift0); x.closePath(); x.fillStyle = colr + '33'; x.fill(); x.strokeStyle = colr; x.lineWidth = 1.2; x.stroke();
  };
  lift(g.liftEx, COL.ex); lift(g.liftIn, COL.in);
  // valve events
  x.font = '9.5px system-ui'; x.textAlign = 'center';
  const ev = g.exEvents, evs = [['EVO', ev.evo, COL.ex], ['EVC', ev.evc, COL.ex], ['IVO', ev.ivo, COL.in], ['IVC', ev.ivc, COL.in]];
  for (const [n, d, colr] of evs) { x.fillStyle = colr; x.fillRect(X(d) - 0.5, lift0 - liftH - 8, 1, liftH + 8); x.fillText(n, X(d), lift0 - liftH - 11); }
  // spark advance marker
  const adv = vs.frame[21] ? advanceAt(vs.frame[21]) : 12;
  x.fillStyle = COL.spark; x.fillRect(X(720 - adv) - 0.5, T, 1, (Bm - T) * 0.45); x.fillText('spark', X(720 - adv) - 14, T + 10);
  if (have) {
    // port pressures (band)
    const mid = (portT + portB) / 2, sc = (portB - portT) / 2 / 0.6e5;
    x.strokeStyle = '#2b313a'; x.beginPath(); x.moveTo(L, mid); x.lineTo(R, mid); x.stroke();
    const port = (off, colr) => { x.beginPath(); for (let d = 0; d < 720; d++) { const y = clamp(mid - cyc[16 + off + d] * sc, portT, portB); d ? x.lineTo(X(d), y) : x.moveTo(X(d), y); } x.strokeStyle = colr; x.lineWidth = 1.1; x.stroke(); };
    port(2160, COL.ex + 'cc'); port(2880, COL.in + 'cc');
    x.fillStyle = COL.dim; x.textAlign = 'right'; x.font = '9.5px system-ui';
    x.fillText('port ±0.6 bar', R + 46, mid + 3);
    // cylinder pressure (log axis 0.2 … pmax)
    let pm = PATM * 2; for (let d = 0; d < 720; d++) pm = Math.max(pm, cyc[16 + d]);
    const lo = Math.log(0.2e5), hi = Math.log(pm * 1.15);
    const Y = (p) => portT - 4 - (Math.log(Math.max(0.2e5, p)) - lo) / (hi - lo) * (portT - 4 - T - 6);
    x.beginPath(); for (let d = 0; d < 720; d++) { const y = Y(cyc[16 + d]); d ? x.lineTo(X(d), y) : x.moveTo(X(d), y); }
    x.strokeStyle = COL.p; x.lineWidth = 1.8; x.stroke();
    x.fillStyle = COL.dim; x.textAlign = 'right';
    for (const pb of [1, 5, 20, 50]) { if (pb * 1e5 > pm * 1.15) continue; const y = Y(pb * 1e5); x.fillText(pb + ' bar', L - 4, y + 3); x.fillStyle = '#262c35'; x.fillRect(L, y, R - L, 1); x.fillStyle = COL.dim; }
    x.textAlign = 'left'; x.fillStyle = COL.p; x.font = '600 11px system-ui';
    x.fillText(`cylinder pressure (log)   pmax ${(cyc[3] / 1e5).toFixed(1)} bar @ ${cyc[4].toFixed(0)}° ATDC   IMEP ${(cyc[2] / 1e5).toFixed(2)} bar`, L + 56, T + 12);
  }
  // cursor
  x.fillStyle = '#ffffff'; x.globalAlpha = 0.85; x.fillRect(X(S.deg) - 0.75, T, 1.5, Bm - T); x.globalAlpha = 1;
  x.textAlign = 'left';
}
function advanceAt(rpm) {
  const a = snd.engine && snd.engine.advance; if (!a || !a.length) return 12;
  if (rpm <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) if (rpm <= a[i][0]) { const f = (rpm - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); return lerp(a[i - 1][1], a[i][1], f); }
  return a[a.length - 1][1];
}

// ── p–V ─────────────────────────────────────────────────────────────────────
function drawPV(g, vs) {
  const c = cards['c-pv'], x = fit(c), W = c.w, H = c.h;
  const L = 42, R = W - 12, T = 26, Bm = H - 24;
  const vMin = g.Vc, vMax = g.Vc + g.Vd;
  const lv0 = Math.log(vMin * 0.9), lv1 = Math.log(vMax * 1.05);
  const cyc = vs.cycle;
  let pm = 30e5; if (vs.cycleN) for (let d = 0; d < 720; d++) pm = Math.max(pm, cyc[16 + d]);
  const lp0 = Math.log(0.15e5), lp1 = Math.log(pm * 1.2);
  const X = (v) => L + (Math.log(v) - lv0) / (lv1 - lv0) * (R - L);
  const Y = (p) => Bm - (Math.log(Math.max(0.15e5, p)) - lp0) / (lp1 - lp0) * (Bm - T);
  x.strokeStyle = COL.grid; x.lineWidth = 1; x.font = '9.5px system-ui'; x.fillStyle = COL.dim;
  for (const pb of [0.3, 1, 3, 10, 30, 60]) { if (pb * 1e5 > pm * 1.2) continue; const y = Y(pb * 1e5); x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke(); x.textAlign = 'right'; x.fillText(pb + ' bar', L - 4, y + 3); }
  x.textAlign = 'center';
  x.fillText('Vc', X(vMin), Bm + 13); x.fillText('Vc+Vd', X(vMax), Bm + 13);
  x.fillText(`log V   (${(g.Vd * 1e6).toFixed(0)} cm³ swept, CR ${((g.Vd + g.Vc) / g.Vc).toFixed(1)})`, (L + R) / 2, Bm + 13);
  // atmosphere
  x.strokeStyle = '#2f3640'; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(L, Y(PATM)); x.lineTo(R, Y(PATM)); x.stroke(); x.setLineDash([]);
  if (vs.cycleN) {
    // loop coloured by stroke
    const segCol = [COL.p, '#c98b5a', COL.in, '#a88bff'];
    for (let s = 0; s < 4; s++) {
      x.beginPath();
      for (let d = s * 180; d <= s * 180 + 180; d++) { const dd = d % 720; const px = X(g.V[dd]), py = Y(cyc[16 + dd]); d === s * 180 ? x.moveTo(px, py) : x.lineTo(px, py); }
      x.strokeStyle = segCol[s]; x.lineWidth = 1.6; x.stroke();
    }
    x.textAlign = 'left'; x.font = '10px system-ui';
    const lab = [['power', COL.p], ['exhaust', '#c98b5a'], ['intake', COL.in], ['compression', '#a88bff']];
    lab.forEach(([n, colr], i) => { x.fillStyle = colr; x.fillText(n, R - 72, T + 12 + i * 12); });
  }
  // current point
  const px = X(Math.max(vMin, S.V)), py = Y(S.p);
  x.fillStyle = '#fff'; x.beginPath(); x.arc(px, py, 4, 0, TAU); x.fill();
  x.textAlign = 'left';
}

// ── spectrum ────────────────────────────────────────────────────────────────
const NFFT = 8192, wf = new Float32Array(NFFT), re = new Float64Array(NFFT), im = new Float64Array(NFFT), mag = new Float32Array(NFFT / 2), win = new Float64Array(NFFT);
for (let i = 0; i < NFFT; i++) win[i] = 0.5 - 0.5 * Math.cos(TAU * i / (NFFT - 1));
const spec = new Float32Array(NFFT / 2).fill(-120);
let specInit = false;
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -TAU / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui2 = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui2 + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui2 - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function drawSpec() {
  const c = cards['c-spec'], x = fit(c), W = c.w, H = c.h;
  const L = 34, R = W - 10, T = 26, Bm = H - 22;
  const fs = snd.getWaveform(wf);
  for (let i = 0; i < NFFT; i++) { re[i] = wf[i] * win[i]; im[i] = 0; }
  fft(re, im);
  const a = specInit ? 0.45 : 1; specInit = true;
  for (let k = 0; k < NFFT / 2; k++) { const m = 10 * Math.log10((re[k] * re[k] + im[k] * im[k]) / (NFFT * NFFT / 16) + 1e-14); spec[k] = spec[k] * (1 - a) + m * a; }
  const f0 = 20, f1 = 16000, lf0 = Math.log(f0), lf1 = Math.log(f1);
  const X = (f) => L + (Math.log(f) - lf0) / (lf1 - lf0) * (R - L);
  const dbTop = -10, dbBot = -100;
  const Y = (db) => T + (dbTop - db) / (dbTop - dbBot) * (Bm - T);
  x.font = '9.5px system-ui'; x.fillStyle = COL.dim; x.strokeStyle = COL.grid;
  for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const px = X(f); x.beginPath(); x.moveTo(px, T); x.lineTo(px, Bm); x.stroke(); x.textAlign = 'center'; x.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), px, Bm + 13); }
  for (let db = -20; db >= dbBot; db -= 20) { const y = Y(db); x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke(); x.textAlign = 'right'; x.fillText(String(db), L - 4, y + 3); }
  // firing harmonics
  // cycle orders k·rpm/120; on a multi-cylinder engine the mean firing order (k = N) is drawn brighter
  // two-strokes fire every revolution: 2 firings per 720° cycle (geometry.firingsPer720, twostroke.js)
  const ff = (S.rpm || 0) / 120, nC = (snd.geometry && (snd.geometry.firingsPer720 || snd.geometry.cylinders)) || 1;
  if (ff > 2) {
    for (let k = 1; k <= 24 * nC; k++) {
      const f = ff * k; if (f > f1) break;
      x.fillStyle = k % nC ? 'rgba(255,106,43,0.10)' : 'rgba(255,106,43,0.25)'; x.fillRect(X(f) - 0.5, T, 1, Bm - T);
    }
    x.fillStyle = COL.acc; x.textAlign = 'left';
    x.fillText(snd.geometry && snd.geometry.twoStroke ? `two-stroke: firing ${(ff * 2).toFixed(1)} Hz (cycle order k = 2m; odd k = 4-stroking)` : nC > 1 ? `cycle ${ff.toFixed(1)} Hz × k (firing order k = ${nC}m)` : `firing ${ff.toFixed(1)} Hz × k`, L + 6, Bm - 6);
  }
  // curve (max-hold per pixel column)
  const df = fs / NFFT;
  x.beginPath(); let first = true;
  let k = Math.max(1, Math.floor(f0 / df));
  for (let px = L; px <= R; px++) {
    const fEnd = Math.exp(lf0 + (px + 1 - L) / (R - L) * (lf1 - lf0));
    let m = -200; const kEnd = Math.min(NFFT / 2 - 1, Math.max(k, Math.floor(fEnd / df)));
    for (; k <= kEnd; k++) if (spec[k] > m) m = spec[k];
    const y = clamp(Y(m), T, Bm);
    if (first) { x.moveTo(px, y); first = false; } else x.lineTo(px, y);
  }
  x.lineTo(R, Bm); x.lineTo(L, Bm); x.closePath();
  const grd = x.createLinearGradient(0, T, 0, Bm); grd.addColorStop(0, 'rgba(255,179,64,0.55)'); grd.addColorStop(1, 'rgba(255,106,43,0.05)');
  x.fillStyle = grd; x.fill(); x.strokeStyle = COL.p; x.lineWidth = 1.2; x.stroke();
  x.fillStyle = COL.dim; x.textAlign = 'right'; x.fillText(snd.mode === 'worklet' ? 'output dBFS' : 'model output dB', R - 4, T + 10);
  x.textAlign = 'left';
}

// ── pipe (intake ← cylinder → exhaust) ──────────────────────────────────────
function pColour(dp) {
  // blue (suction) – grey (atm) – red (pressure) ; ±0.5 bar full scale, soft-saturating
  const t = Math.tanh(dp / 0.35e5);
  return t >= 0 ? mix([46, 52, 62], [255, 80, 50], t) : mix([46, 52, 62], [60, 140, 255], -t);
}
function drawPipe(g) {
  const c = cards['c-pipe'], x = fit(c), W = c.w, H = c.h;
  const top = 26, bot = H - 18;
  const exA = g.exhaust[0], exB = g.exhaust[1], inn = g.intake;
  const exLen = Math.max(exA.length, exB ? exB.length : 0), inLen = inn.length;
  const engW = 70, L = 14, R = W - 14;
  const mPerPx = (exLen + inLen) / (R - L - engW);
  const engX0 = L + inLen / mPerPx, engX1 = engX0 + engW;
  const lanes = exB ? 2 : 1;
  const laneH = (bot - top) / lanes;
  let maxD = 0.02; for (const ch of [exA, exB, inn]) if (ch) for (const s of ch.segs) maxD = Math.max(maxD, s.d);
  const dScale = Math.min(laneH * 0.4, (bot - top) * 0.4) / Math.pow(maxD, 0.8);
  const halfH = (d) => Math.max(2.5, Math.pow(d, 0.8) * dScale);
  // engine block
  x.fillStyle = '#20252d'; x.fillRect(engX0, top + 6, engW, bot - top - 12);
  x.fillStyle = rgb(gasColour(S.deg, S.T, S.p, S.xb), 0.85); x.fillRect(engX0 + 14, top + 18, engW - 28, (bot - top) * 0.45);
  x.fillStyle = COL.dim; x.font = '10px system-ui'; x.textAlign = 'center'; x.fillText(`${(S.p / 1e5).toFixed(1)} bar`, (engX0 + engX1) / 2, bot - 14);
  const drawChain = (ch, dir, x0, yMid, arr, nPts) => {
    // segments
    for (const s of ch.segs) {
      const xa = x0 + dir * s.x0 / mPerPx, xb = x0 + dir * (s.x0 + s.L) / mPerPx, h = halfH(s.d);
      x.fillStyle = '#1d2229'; x.fillRect(Math.min(xa, xb), yMid - h - 2, Math.abs(xb - xa), 2 * h + 4);
    }
    // pressure fill per point
    const pts = ch.ptX;
    for (let k = 0; k < nPts; k++) {
      const xk = pts[k], xn = k + 1 < nPts ? pts[k + 1] : ch.length;
      const xp = k > 0 ? pts[k - 1] : 0;
      const xa = x0 + dir * ((xp + xk) / 2) / mPerPx, xb = x0 + dir * ((xk + xn) / 2) / mPerPx;
      const s = ch.segs.find((q) => xk >= q.x0 - 1e-9 && xk <= q.x0 + q.L + 1e-9) || ch.segs[ch.segs.length - 1];
      const h = halfH(s.d);
      x.fillStyle = rgb(pColour(arr[k]));
      x.fillRect(Math.min(xa, xb), yMid - h, Math.abs(xb - xa) + 0.6, 2 * h);
    }
    // p(x) line
    x.beginPath();
    for (let k = 0; k < nPts; k++) { const px = x0 + dir * pts[k] / mPerPx, py = yMid - Math.tanh(arr[k] / 0.45e5) * (laneH * 0.42); k ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 1.2; x.stroke();
    // labels at segment roles
    x.font = '9.5px system-ui'; x.fillStyle = COL.dim; x.textAlign = 'center';
    let lastRole = '';
    for (const s of ch.segs) {
      const role = s.role || '';
      if (role && role !== lastRole) { const px = x0 + dir * (s.x0 + s.L / 2) / mPerPx; x.fillText(role, px, yMid + halfH(s.d) + 12); }
      lastRole = role;
    }
  };
  for (let li = 0; li < lanes; li++) {
    const yMid = top + laneH * (li + 0.5);
    const ch = li === 0 ? exA : exB;
    drawChain(withRoles(ch, 0, li), 1, engX1, yMid, li === 0 ? S.pipeA : S.pipeB, g.nPts);
    if (lanes === 2) { x.fillStyle = COL.dim; x.textAlign = 'right'; x.fillText(li ? 'pipe B' : 'pipe A', R, yMid - laneH * 0.36); }
  }
  drawChain(withRoles(inn, 1, 0), -1, engX0, top + (bot - top) / 2, S.pipeI, g.nIPts);
  // legend
  x.textAlign = 'left'; x.font = '10px system-ui';
  const lg = R - 200;
  x.fillStyle = COL.dim; x.fillText('suction', lg, top - 8);
  const grd = x.createLinearGradient(lg + 42, 0, lg + 140, 0);
  grd.addColorStop(0, rgb([60, 140, 255])); grd.addColorStop(0.5, rgb([46, 52, 62])); grd.addColorStop(1, rgb([255, 80, 50]));
  x.fillStyle = grd; x.fillRect(lg + 42, top - 16, 98, 9);
  x.fillStyle = COL.dim; x.fillText('pressure', lg + 146, top - 8);
}
// segment roles come from the exhaust/intake build (not in describe()): fetch once per layout
function withRoles(ch, isIntake, lane) {
  if (snd.cfg.exhaust.graph) return ch; // graph networks: describe() routes carry their segment roles
  if (!layoutPipe) {
    const ex = snd.cfg.exhaust.paths, inn = snd.cfg.intake;
    layoutPipe = { ex: ex.map((p) => p.segs.map((s) => s.role)), in: (inn.segs || []).map((s) => s.role) };
  }
  const roles = isIntake ? layoutPipe.in : layoutPipe.ex[lane] || layoutPipe.ex[0];
  ch.segs.forEach((s, i) => { s.role = roles && roles[i] ? roles[i] : ''; });
  return ch;
}

// ── readouts ────────────────────────────────────────────────────────────────
const kvEl = $('kv');
function readouts(vs) {
  const f = vs.frame, cyc = vs.cycle;
  const rpm = Math.max(0, f[21] || 0); lastRpm = rpm;
  $('r-rpm').textContent = Math.round(rpm).toString();
  const g = snd.geometry || {}, nC = g.cylinders || 1;
  if ($('quality').value !== snd.quality) $('quality').value = snd.quality; // follows automatic tier steps (index.js _autoQuality)
  $('r-f0').textContent = (rpm / 120 * (g.firingsPer720 || nC)).toFixed(1); // mean firing frequency (uneven 270° twin: the average; 2T: rpm/60)
  const st = vs.stats || {};
  kvEl.innerHTML = [
    ['IMEP', (cyc[2] / 1e5).toFixed(2) + ' bar'], ['torque', (st.torque || 0).toFixed(1) + ' Nm'],
    ['pmax', (cyc[3] / 1e5).toFixed(1) + ' bar'], ['@', (cyc[4] || 0).toFixed(0) + '° ATDC'],
    ['VE', ((cyc[5] || 0) * 100).toFixed(0) + ' %'], ['residual', ((cyc[6] || 0) * 100).toFixed(0) + ' %'],
    ['throttle', ((f[27] || 0) * 100).toFixed(0) + ' %'], ['port T', (f[15] || 0).toFixed(0) + ' K'],
    ['afterfires', String(f[32] | 0)], ['misfires', String(f[39] | 0)],
    ...(nC > 1 ? [['cylinders', `${nC} · firing ${g.firing.map((v) => Math.round(v)).join('/')}°`], ['quality', g.quality || 'high'],
      ['IMEP / cyl', Array.from({ length: nC }, (_, i) => ((f[54 + i] || 0) / 1e5).toFixed(1)).join(' ') + ' bar']] : []),
  ].map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('');
  $('p-db').textContent = `${(f[24] || 0).toFixed(0)} dB(A) @ listener`;
  if (isAuto()) {
    const st = (T, s, cap) => (cap < 0.05 ? '·' : Math.abs(s) < 60 ? '■' : '~') + ' ' + T.toFixed(1) + ' Nm';
    $('o-auto').textContent = ui.gear ? `D: ${(f[56] || 0).toFixed(1)} km/h · clutch 1 ${st(f[57] || 0, f[59] || 0, f[61] || 0)} · clutch 2 ${st(f[58] || 0, f[60] || 0, f[62] || 0)}` : 'on the stand (gear ≥ 1 = D, rolling road)';
  }
  const cpu = vs.cpu && vs.cpu.mean ? vs.cpu.mean : null;
  $('p-cpu').textContent = cpu != null ? `CPU ${(cpu * 100).toFixed(1)} % of block` : 'CPU —';
  $('p-mode').textContent = vs.mode === 'worklet' ? 'AudioWorklet' : vs.mode === 'script' ? 'ScriptProcessor' : 'preview (silent)';
  $('p-mode').className = 'pill' + (vs.mode === 'worklet' || vs.mode === 'script' ? ' run' : '');
}

// ── main loop ───────────────────────────────────────────────────────────────
let lastT = performance.now(), frameN = 0;
function pushControls() {
  const thr = ui.hold ? Math.max(ui.thr, ui.snap) : ui.thr;
  const w = lastRpm * Math.PI / 30;
  const rl = roadLoad(w);
  // auto-clutch: slip below 1.25 × idle with the throttle closed so the engine does not stall in gear
  const idle = snd.engine ? snd.engine.idle : 1300;
  const want = ui.gear === 0 || isAuto() ? 1 : thr > 0.08 || lastRpm > idle * 1.25 ? 1 : 0;
  ui.clutch += (want - ui.clutch) * 0.15;
  ctl.throttle = thr; ctl.gear = ui.gear; ctl.clutch = ui.gear ? ui.clutch : 1; ctl.loadTorque = rl.T; ctl.extraInertia = rl.J; ctl.speed = rl.v;
  ctl.rpm = lastRpm; ctl.running = true;
  snd.update(ctl);
}
function draw(dtWall) {
  const vs = sampleState(dtWall);
  const g = vs.geometry;
  if (!g) return;
  drawXS(g); drawCrank(g, vs); drawPV(g, vs); drawSpec(); drawPipe(g);
  if ((frameN++ & 7) === 0 || SHOT) readouts(vs);
}
function loop() {
  const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  pushControls();
  draw(dt);
  requestAnimationFrame(loop);
}

// ── boot ────────────────────────────────────────────────────────────────────
setBike(ui.bike);
if (Q.get('exhaust') && !$('exA').value) $('exA').value = Q.get('exhaust');
if (SHOT) {
  // deterministic: run the silent model to a defined operating point, freeze on a chosen crank angle
  snd.setMode('follow');
  snd.startPreview({ deterministic: true });
  const rpm = +(Q.get('rpm') || 3200), thr = +(Q.get('thr') || 0.45), wantDeg = +(Q.get('deg') || 22);
  const e = snd._local;
  e.w = rpm * Math.PI / 30; e.primeCylinder(); e.event({ type: 'warm', value: 1 });
  ui.thr = thr; $('thr').value = thr; $('o-thr').textContent = Math.round(thr * 100) + '%';
  ctl.rpm = rpm; ctl.throttle = thr; ctl.load = 0.5; ctl.running = true;
  snd.update(ctl);
  for (let i = 0; i < 30; i++) snd.previewStep(0.05);
  e.frameEvery = 1;
  for (let i = 0; i < 48000; i++) { snd.previewStep(1 / 48000); const d = snd.vis.frame[2] * R2D; if (Math.abs(d - wantDeg) < 0.6) break; }
  if (ui.slow) { $('slow').classList.add('on'); }
  ui.slow = false;
  lastRpm = rpm;
  const vs = sampleState(0);
  S.deg = snd.vis.frame[2] * R2D; S.p = snd.vis.frame[5]; S.T = snd.vis.frame[6]; S.xb = snd.vis.frame[8]; S.spark = snd.vis.frame[34];
  S.Lin = snd.vis.frame[9]; S.Lex = snd.vis.frame[10]; S.V = snd.vis.frame[7];
  const g = vs.geometry;
  drawXS(g); drawCrank(g, vs); drawPV(g, vs); drawSpec(); drawPipe(g); readouts(vs);
  window.__report = { bike: ui.bike, exhaust: currentEx(), rpm: Math.round(vs.frame[21]), imep: +(vs.cycle[2] / 1e5).toFixed(2), pmax: +(vs.cycle[3] / 1e5).toFixed(1), deg: +S.deg.toFixed(1), nan: snd.stats ? snd.stats.nan : -1, warnings: [] };
  requestAnimationFrame(() => { window.__ready = true; });
} else {
  snd.startPreview();
  const e = snd._local;
  e.w = (snd.engine.idle || 1300) * Math.PI / 30; e.primeCylinder(); e.event({ type: 'warm', value: 1 });
  ui.running = true;
  if (ui.slow) setSlow(true);
  requestAnimationFrame(loop);
  setTimeout(() => { window.__ready = true; }, 300);
}
