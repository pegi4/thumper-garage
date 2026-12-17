// Calibration report for the MULTI-CYLINDER engines (BMW F 900 XR, Yamaha FZ6 Fazer) against their proxy recordings
// (research/sounds/RECORDINGS-FRIENDS.md) and the OEM torque data. Companion of tools/engine-lab.calibrate.mjs (singles).
//   node tools/engine-lab.calibrate-multi.mjs [--bikes f900xr,fz6] [--parts torque,orders,loud,pairing] [--out build/friends-sound/cal]
//        [--quick]                       (shorter renders)
// Needs ffmpeg + python3 with numpy (research/sounds/scripts/orders_multicyl.py, run with -I on data files only).
//
// No freely licensed recording of either bike exists, so every comparison is against a PROXY of the same layout:
//   FZ6: Yamaha R6 (the FZ6's parent engine) idle + cruise, Kawasaki ZX-6R stock idle, ZX-6R + Lextek slip-on (close),
//        Suzuki Bandit 650 + LeoVince (mic under the seat); F 900 XR: 270° parallel twins (Royal Enfield 650 ×2, CFMOTO
//        450MT, Honda Africa Twin) and the 360° F 800 GS as the "must NOT sound like" contrast.
// Model and recording go through the SAME analyser (orders_multicyl.py): cycle harmonics k = 1…4N (dB re strongest),
// non-firing/firing energy (twins: odd/even), centroid 60 Hz–8 kHz and band tilt re 60–200 Hz. The model is rendered
// with ONE point microphone (earHalf = 0) at the proxy's rpm: idles free-running on the idle-air trim loop (engine.idle
// set to the recording's rpm), cruise held in follow mode at part throttle.
// Scores (0 = identical): dH = RMS dB difference of the harmonics ≥ 40 Hz (floored at −40), dNF = |Δ non-firing dB|,
// dC = |log2 centroid ratio|, dT = RMS dB difference of the tilt bands. Mic distance/position of every proxy is unknown,
// so dC/dT are indicative; the layout fingerprints (dNF, the comb zeros, which orders dominate) are the real targets.
// Also: M7 WOT torque vs OEM (F 900: digitised BMW curve; FZ6: brochure peaks), M9 loudness ordering (A-weighted level at
// the ISO 5130-style 'exhaust' listener at the stationary-test speed, re stock, vs the research files' expectations), and
// the FZ6 4→2 pairing bracket ('12-34' default vs '14-23').
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig, exhaustOptions } from '../src/audio/physical/config.js';
import { MASTER_GAIN } from '../src/audio/physical/model.js';
import { writeWav } from './engine-lab-render.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORDERS = path.join(root, 'research/sounds/scripts/orders_multicyl.py');
const PY = process.env.PY || 'python3';
const R = (p) => path.join(root, p);

/** proxies: recording file + segment + rpm, the model exhaust/listener/condition it is compared with */
export const PROXIES = {
  fz6: [
    { id: 'R6 idle 1586', file: 'research/sounds/raw/friends/fs-855305-yamaha-r6-ride/855305-hq.ogg', seg: [420, 424], rpm: 1586, ex: 'fz6-stock', listener: 'exhaust', idle: true, target: [-24, -13] },
    { id: 'R6 idle 1514', file: 'research/sounds/raw/friends/fs-855305-yamaha-r6-ride/855305-hq.ogg', seg: [460, 464], rpm: 1514, ex: 'fz6-stock', listener: 'exhaust', idle: true, target: [-24, -13] },
    { id: 'ZX-6R idle 1144', file: 'research/sounds/raw/friends/fs-211668-kawasaki-zx6r-start-idle/211668-hq.ogg', seg: [8.5, 11.5], rpm: 1144, ex: 'fz6-stock', listener: 'exhaust', idle: true, target: [-24, -13] },
    { id: 'R6 cruise 4471', file: 'research/sounds/raw/friends/fs-855305-yamaha-r6-ride/855305-hq.ogg', seg: [2030, 2034], rpm: 4471, ex: 'fz6-stock', listener: 'exhaust', thr: 0.0283, load: 0.05, target: [-12.5, -10.5] },
    { id: 'R6 cruise 4966', file: 'research/sounds/raw/friends/fs-855305-yamaha-r6-ride/855305-hq.ogg', seg: [2180, 2184], rpm: 4966, ex: 'fz6-stock', listener: 'exhaust', thr: 0.033, load: 0.05, target: [-12.5, -10.5] },
    // cruise throttles = ROAD LOAD (fz6-cruise-tone 2026-12-17): steady 6th gear = 73 / 81 / 106 km/h → 6.8 / 7.9 / 12 Nm at
    // the crank (CdA 0.4, Crr 0.015, 270 kg, 90 % driveline); the throttle giving that torque is solved by
    // tools/engine-lab.calibrate-fz6.mjs (roadLoadThrottle). Before: 0.22–0.32 = 32–33 Nm (half load, k4 ≈ 9 dB too strong).
    // R6 ride, steady 6th-gear cruise ≈ 6430 rpm (k4 SNR 29 dB, k8 28 dB): the highest steady-rpm stock inline-4 segment
    // found in the free recordings (fz6-fix 2026-12-17; the 420–470 Hz "dominant line" stretches of the r6 scan are k8 at
    // 6400–7100 rpm, not k4 at 13,000: the odd orders k1/k3/k5 of the 6.5k cycle are present)
    { id: 'R6 cruise 6429', file: 'research/sounds/raw/friends/fs-855305-yamaha-r6-ride/855305-hq.ogg', seg: [2166, 2169], rpm: 6429, ex: 'fz6-stock', listener: 'exhaust', thr: 0.0584, load: 0.08, target: [-16, -9] },
    { id: 'ZX-6R Lextek slip-on idle 1306', file: 'research/sounds/raw/friends/wc-kawasaki-zx6r-2014-lextek-xp13c/file.ogg', seg: [46, 49], rpm: 1306, ex: 'fz6-slipon', listener: 'exhaust', idle: true, target: [-6.5, -2.5] },
    { id: 'Bandit 650 LeoVince idle 1404', file: 'research/sounds/raw/friends/fs-734195-suzuki-bandit650-leovince-onboard/734195-hq.ogg', seg: [50, 54], rpm: 1404, ex: 'fz6-leovince-lvone', listener: 'onboard', idle: true, target: [-20, -11] },
  ],
  f900xr: [
    { id: 'Continental GT 650 idle 1469', file: 'research/sounds/raw/friends/fs-825379-royal-enfield-continental-gt650/825379-hq.ogg', seg: [2.75, 5.75], rpm: 1469, ex: 'f900xr-stock', listener: 'exhaust', idle: true, target: [-9, 5] },
    { id: 'Interceptor 650 idle 1428', file: 'research/bmw-f900xr/raw/sounds/fs-544617/544617-hq.ogg', seg: [226.5, 230.5], rpm: 1428, ex: 'f900xr-stock', listener: 'exhaust', idle: true, target: [-9, 5] },
    { id: 'CFMOTO 450MT idle 1968', file: 'research/bmw-f900xr/raw/sounds/fs-881965/881965-hq.ogg', seg: [261.5, 265.5], rpm: 1968, ex: 'f900xr-stock', listener: 'onboard', idle: true, target: [-9, 5] },
    { id: 'Africa Twin idle 1044', file: 'research/bmw-f900xr/raw/sounds/fs-515105/515105-hq.ogg', seg: [3, 7], rpm: 1044, ex: 'f900xr-stock', listener: 'exhaust', idle: true, target: [-9, 5] },
    { id: 'CONTRAST F 800 GS (360°) idle 1380 vs F 900 pipes on a 360° crank', file: 'research/bmw-f900xr/raw/sounds/fs-724080/724080-hq.ogg', seg: [4, 8], rpm: 1380, ex: 'f900xr-stock', listener: 'exhaust', idle: true, firing: [0, 360], target: [-30, -20] },
  ],
};
// OEM torque: F 900 digitised BMW press-kit curve (research/bmw-f900xr/references/power-torque-presskit2019-digitised.json);
// FZ6 brochure peaks only (63.1 Nm @ 10,000; 57.3 Nm @ 12,000 = 72 kW) — the other FZ6 points are not targets.
export const TORQUE = {
  f900xr: [[3000, 76.9], [4500, 87.1], [5500, 90.1], [6500, 92.0], [7500, 89.2], [8500, 86.7]],
  fz6: [[6000, null], [8000, null], [10000, 63.1], [12000, 57.3], [13500, null]],
};
// stationary noise test speed (ECE R41 / ISO 5130: ½ of rated-power rpm) and the options checked for loudness
const STATIONARY = { f900xr: 4250, fz6: 6000 };

function decodeHarm(j, nf) { return j.cycleHarmonics_dB.slice(0, 4 * nf); }
function runOrders(file, nf, ffmin, ffmax, seg) {
  const a = ['-I', ORDERS, file, String(nf), String(ffmin), String(ffmax)];
  if (seg) a.push('--seg', `${seg[0]}:${seg[1]}`);
  const r = spawnSync(PY, a, { encoding: 'utf8', maxBuffer: 1 << 24 });
  if (r.status !== 0) throw new Error(`orders_multicyl.py failed: ${r.stderr.slice(-600)}`);
  return JSON.parse(r.stdout.trim().split('\n').pop());
}

function deep(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { a[k] = a[k] || {}; deep(a[k], b[k]); } else a[k] = b[k]; } return a; }

/** render the model at a proxy condition with one point microphone; returns { L, R, model, rpm } */
export function renderProxy(bike, p, { dur = 4, pre = 3, seed = 11, knobs = {}, engine = null } = {}) {
  const cfg = compileConfig(bike, null, { exhaust: p.ex, knobs, listener: p.listener });
  if (engine) deep(cfg.engine, engine);
  if (p.firing) cfg.engine.firing = p.firing.slice();
  if (p.idle) cfg.engine.idle = p.rpm;
  const m = createEngine(48000, seed, cfg);
  m.earHalf = 0;
  m.configure(cfg);
  m.setMode(p.idle ? 'free' : 'follow');
  m.w = p.rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  if (p.idle) m.abyp = m.abyp0 * (p.rpm / cfg.engine.idle);
  const fsr = 48000, tl = new Float32Array(128), tr = new Float32Array(128);
  const ctl = () => (p.idle ? m.setControls(0, 0, 0, 0, 1, 0, 1, 0) : m.setControls(p.rpm, p.thr, p.load, 3, 1, 20, 1, 0));
  let okN = 0, t = 0;
  while (t < 25 && (t < pre || (p.idle && okN < 2))) {
    let sum = 0, n = 0;
    for (let i = 0; i < fsr; i += 128) { ctl(); m.render(tl, tr, 0, 128); sum += m.w; n++; }
    t++; okN = Math.abs(sum / n * 30 / Math.PI - p.rpm) < 0.015 * p.rpm ? okN + 1 : 0;
  }
  const N = dur * fsr, L = new Float32Array(N), Rr = new Float32Array(N);
  let ws = 0, wn = 0;
  for (let i = 0; i < N; i += 128) { ctl(); m.render(L, Rr, i, Math.min(128, N - i)); ws += m.w; wn++; }
  return { L, R: Rr, model: m, rpm: ws / wn * 30 / Math.PI, settleS: t };
}

function score(mod, rec, nf, rpm) {
  const hm = decodeHarm(mod, nf), hr = decodeHarm(rec, nf), fc = rpm / 120;
  let s = 0, n = 0;
  for (let k = 1; k <= hm.length; k++) { if (k * fc < 40) continue; const d = Math.max(-40, hm[k - 1]) - Math.max(-40, hr[k - 1]); s += d * d; n++; }
  const tm = Object.values(mod.tilt_dB_re_60_200), trr = Object.values(rec.tilt_dB_re_60_200);
  const dT = Math.sqrt(tm.reduce((a, v, i) => a + (v - trr[i]) ** 2, 0) / tm.length);
  return { dH: +Math.sqrt(s / Math.max(1, n)).toFixed(1), dNF: +Math.abs(mod.nonFiringOverFiring_dB - rec.nonFiringOverFiring_dB).toFixed(1), dC: +Math.abs(Math.log2(mod.centroid60_8k_Hz / rec.centroid60_8k_Hz)).toFixed(2), dT: +dT.toFixed(1) };
}

// ── A-weighted level (radix-2 FFT, Welch, Hann) ──────────────────────────────
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
const aW = (f) => { const f2 = f * f; const ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); return ra * ra * 1.2589; };
export function levelA(x, fsr = 48000) {
  const N = 8192, h = new Float64Array(N); for (let i = 0; i < N; i++) h[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const hp = h.reduce((a, v) => a + v * v, 0); let e = 0, cnt = 0;
  for (let s = 0; s + N <= x.length; s += N / 2) {
    const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[s + i] * h[i];
    fft(re, im); for (let k = 1; k < N / 2; k++) e += 2 * (re[k] ** 2 + im[k] ** 2) * aW(k * fsr / N) / (hp * N); cnt++;
  }
  return 10 * Math.log10(e / Math.max(1, cnt) / (MASTER_GAIN * 2e-5) ** 2 + 1e-30); // dB(A) re 20 µPa at the listener
}

// ── CLI ──────────────────────────────────────────────────────────────────────
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), o = { bikes: 'f900xr,fz6', parts: 'torque,orders,loud,pairing', out: 'build/friends-sound/cal' };
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); if (k === 'quick') o.quick = true; else o[k] = a[++i]; }
  const outDir = R(o.out); fs.mkdirSync(outDir, { recursive: true });
  const cacheF = path.join(outDir, 'recordings-cache.json');
  const cache = fs.existsSync(cacheF) ? JSON.parse(fs.readFileSync(cacheF, 'utf8')) : {};
  const report = { generated: new Date().toISOString(), bikes: {} };
  const parts = o.parts.split(',');
  for (const bike of o.bikes.split(',')) {
    const rep = report.bikes[bike] = {};
    const nf = bike === 'fz6' ? 4 : 2;
    console.log(`\n=== ${bike} ===`);
    if (parts.includes('torque')) {
      const rows = [];
      for (const [rpm, tgt] of TORQUE[bike]) {
        const cfg = compileConfig(bike, null, { exhaust: `${bike}-stock` });
        const m = createEngine(48000, 7, cfg); m.configure(cfg); m.setMode('follow'); m.cycleLog = [];
        m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
        const L = new Float32Array(128), Rr = new Float32Array(128);
        for (let i = 0; i < 1.2 * 48000 / 128; i++) { m.setControls(rpm, 1, 1, 3, 1, 20, 1, 0); m.render(L, Rr, 0, 128); }
        const cyc = m.cycleLog.filter((c) => c.t > 0.6), avg = (f) => cyc.reduce((s, c) => s + f(c), 0) / cyc.length;
        const tq = avg((c) => c.torque);
        rows.push({ rpm, torque: +tq.toFixed(1), target: tgt, ratio: tgt ? +(tq / tgt).toFixed(3) : null, kW: +(tq * rpm * Math.PI / 30 / 1000).toFixed(1), ve: +avg((c) => c.ve).toFixed(3), imepBar: +(avg((c) => c.imep) / 1e5).toFixed(2) });
      }
      rep.torque = rows;
      console.log('M7 WOT torque (stock): ' + rows.map((r) => `${r.rpm}: ${r.torque}${r.target ? `/${r.target} Nm (${Math.round(r.ratio * 100)} %)` : ' Nm'} ${r.kW} kW VE ${r.ve}`).join(' · '));
    }
    if (parts.includes('orders')) {
      rep.orders = [];
      for (const p of PROXIES[bike]) {
        const key = `${p.file}@${p.seg.join(':')}#${nf}`;
        const ff = p.rpm / 120 * nf;
        if (!cache[key]) { cache[key] = runOrders(R(p.file), nf, ff * 0.85, ff * 1.15, p.seg); fs.writeFileSync(cacheF, JSON.stringify(cache, null, 1)); }
        const rec = cache[key];
        // The ZX-6R idle proxy forces the FZ6 to a 1144 rpm idle target, below the model's stable idle (≈ 1200: it
        // hunts 500–1800 rpm there before and after fz6-cruise-tone) and it can stall within the 25 s settle. A stall
        // is reported and the next seed tried instead of crashing the pitch tracker on a silent file.
        let r = null, stalls = 0;
        for (const seed of [11, 23, 37]) { r = renderProxy(bike, p, { dur: o.quick ? 3 : 4, pre: o.quick ? 2 : 3, seed }); if (r.rpm > 0.5 * p.rpm) break; stalls++; }
        if (stalls) console.log(`STALL ${p.id}: ${stalls} of ${Math.min(3, stalls + 1)} seeds stalled at the forced ${p.rpm} rpm idle`);
        if (!(r.rpm > 0.5 * p.rpm)) { rep.orders.push({ proxy: p.id, ex: p.ex, stalled: true }); continue; }
        let pk = 0; for (let i = 0; i < r.L.length; i++) pk = Math.max(pk, Math.abs(r.L[i]), Math.abs(r.R[i]));
        const g = 0.5 / Math.max(pk, 1e-9); for (let i = 0; i < r.L.length; i++) { r.L[i] *= g; r.R[i] *= g; }
        const wav = path.join(outDir, bike, `${p.id.replace(/[^a-z0-9]+/gi, '_')}.wav`);
        writeWav(wav, r.L, r.R, 48000);
        const ffm = r.rpm / 120 * nf;
        const mod = runOrders(wav, nf, ffm * 0.93, ffm * 1.07, [0.2, r.L.length / 48000 - 0.2]);
        const sc = score(mod, rec, nf, r.rpm);
        const inT = mod.nonFiringOverFiring_dB >= p.target[0] && mod.nonFiringOverFiring_dB <= p.target[1];
        rep.orders.push({ proxy: p.id, ex: p.ex, rpm: Math.round(r.rpm), model: { nf: mod.nonFiringOverFiring_dB, k: decodeHarm(mod, nf), cen: mod.centroid60_8k_Hz, tilt: Object.values(mod.tilt_dB_re_60_200) }, recording: { nf: rec.nonFiringOverFiring_dB, k: decodeHarm(rec, nf), cen: rec.centroid60_8k_Hz, tilt: Object.values(rec.tilt_dB_re_60_200) }, target: p.target, inTarget: inT, score: sc, wav: path.relative(root, wav) });
        console.log(`${inT ? 'ok ' : 'off'} ${p.id.padEnd(34)} ${p.ex.padEnd(20)} ${nf === 2 ? 'odd/even' : 'non-firing'} model ${mod.nonFiringOverFiring_dB} / rec ${rec.nonFiringOverFiring_dB} dB (target ${p.target.join('…')}) · centroid ${mod.centroid60_8k_Hz}/${rec.centroid60_8k_Hz} Hz · tilt model ${Object.values(mod.tilt_dB_re_60_200).join(' ')} | rec ${Object.values(rec.tilt_dB_re_60_200).join(' ')} · dH ${sc.dH} dT ${sc.dT} dC ${sc.dC}`);
        console.log(`      k1..${4 * nf} model ${decodeHarm(mod, nf).join(' ')}\n      k1..${4 * nf} rec   ${decodeHarm(rec, nf).join(' ')}`);
      }
    }
    if (parts.includes('pairing') && bike === 'fz6') {
      rep.pairing = {};
      for (const pairing of ['12-34', '14-23']) {
        const res = [];
        for (const p of PROXIES.fz6.filter((q) => q.ex === 'fz6-stock')) {
          const r = renderProxy('fz6', p, { dur: 3, pre: 2, knobs: { pairing } });
          let pk = 0; for (let i = 0; i < r.L.length; i++) pk = Math.max(pk, Math.abs(r.L[i]));
          for (let i = 0; i < r.L.length; i++) { r.L[i] *= 0.5 / pk; r.R[i] *= 0.5 / pk; }
          const wav = path.join(outDir, 'fz6', `pairing_${pairing}_${p.id.replace(/[^a-z0-9]+/gi, '_')}.wav`);
          writeWav(wav, r.L, r.R, 48000);
          const ffm = r.rpm / 30;
          const mod = runOrders(wav, 4, ffm * 0.93, ffm * 1.07, [0.2, r.L.length / 48000 - 0.2]);
          const k = decodeHarm(mod, 4); let best = 0; for (let i = 1; i <= 16; i++) if (i % 4 && (!best || k[i - 1] > k[best - 1])) best = i;
          res.push({ proxy: p.id, nf: mod.nonFiringOverFiring_dB, strongest: best, kmod4: best % 4, target: p.target });
        }
        rep.pairing[pairing] = res;
        console.log(`pairing ${pairing}: ` + res.map((x) => `${x.proxy} NF ${x.nf} dB (target ${x.target.join('…')}), strongest non-firing k${x.strongest} (≡ ${x.kmod4} mod 4)`).join(' · '));
      }
    }
    if (parts.includes('loud')) {
      const rpm = STATIONARY[bike], rows = [];
      let ref = null;
      for (const opt of exhaustOptions(bike)) {
        if (opt.id.endsWith('-straight')) continue;
        const knobsList = opt.knobs && opt.knobs.killer != null ? [{ killer: 1 }, { killer: 0 }] : [{}];
        for (const kn of knobsList) {
          const r = renderProxy(bike, { ex: opt.id, listener: 'exhaust', rpm, thr: 0.12, load: 0.02 }, { dur: 2, pre: 1, knobs: kn });
          const mono = r.L.map((v, i) => 0.5 * (v + r.R[i]));
          const la = levelA(mono);
          if (ref == null) ref = la;
          const exp = opt.sim && opt.sim.dB != null ? opt.sim.dB : opt.id.endsWith('-stock') ? 0 : null;
          rows.push({ id: opt.id, knobs: kn, dBA: +la.toFixed(1), reStock: +(la - ref).toFixed(1), expected: kn.killer === 0 && exp != null ? exp + 4 : exp, virtual: opt.virtual });
        }
      }
      rep.loudness = { rpm, rows };
      console.log(`M9 loudness at ${rpm} rpm, 'exhaust' listener (dB(A) re stock; expected from the research files, killer out ≈ +4 dB):`);
      for (const x of rows) console.log(`    ${x.id.padEnd(34)} ${x.knobs.killer === 0 ? 'killer OUT' : x.knobs.killer === 1 ? 'killer in ' : '          '} ${String(x.dBA).padStart(6)} dB(A)  ${x.reStock >= 0 ? '+' : ''}${x.reStock} dB${x.expected != null ? ` (expected ≈ +${x.expected})` : ''}${x.virtual ? '  [virtual]' : ''}`);
    }
  }
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
  console.log(`\nreport → ${path.relative(root, path.join(outDir, 'report.json'))}`);
}
