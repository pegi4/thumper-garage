// Model renders for the spectral comparison with the proxy recordings (rec-tilt.py windows). One point microphone
// (earHalf 0), the recorder's low-cut as a 2nd-order high-pass, written to <out>/<job>.wav (normalised; shape only).
//   node vit-spec-render.mjs <out dir> [job,job…] [overrides.json]
import fs from 'node:fs';
import path from 'node:path';
import { renderIdle } from '../../../../tools/engine-lab.calibrate-friends.mjs';
import { writeWav } from '../../../../tools/engine-lab-render.mjs';
import { createEngine } from '../../../../src/audio/physical/multicyl.js';
import { compileConfig } from '../../../../src/audio/physical/config.js';
const deepMerge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; };
function hp2(x, fsr, fc) { const w = 2 * Math.PI * fc / fsr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al; const b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, b2 = b0, a1 = -2 * c / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y; } }
/** steady follow-mode hold (rpm, throttle, load) at a listener, `dur` s after `settle` s */
export function renderHold(bike, ex, listener, rpm, thr, { dur = 3, settle = 1.5, seed = 11, hp = 0, over = null, intake = null } = {}) {
  const cfg = compileConfig(bike, null, { exhaust: ex, listener, intake });
  if (over && over.engine) deepMerge(cfg.engine, over.engine);
  const m = createEngine(48000, seed, cfg); m.earHalf = 0; m.configure(cfg); m.setMode('follow');
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const fsr = 48000, N = Math.round(dur * fsr), L = new Float32Array(N), R = new Float32Array(N), tl = new Float32Array(128), tr = new Float32Array(128);
  for (let i = 0; i < settle * fsr; i += 128) { m.setControls(rpm, thr, thr, 3, 1, 25, 1, 0); m.render(tl, tr, 0, 128); }
  for (let i = 0; i < N; i += 128) { m.setControls(rpm, thr, thr, 3, 1, 25, 1, 0); m.render(L, R, i, Math.min(128, N - i)); }
  if (hp > 0) for (const x of [L, R]) hp2(x, fsr, hp);
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.5 / Math.max(pk, 1e-9); for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
  return { L, R, model: m };
}
export const JOBS = {
  // idle vs the DR-Z400S close idle (stock, 1750 rpm, recorder low-cut ≈ 45 Hz) — exhaust listener (0.5 m / 45°)
  'g1-stock-idle1750': { bike: 'vit401g1', ex: 'vit401g1-stock', kind: 'idle', rpm: 1750, listener: 'exhaust', hp: 45, ref: 'drz400s-idle' },
  'g2-stock-idle1750': { bike: 'vit401g2', ex: 'vit401g2-stock', kind: 'idle', rpm: 1750, listener: 'exhaust', hp: 45, ref: 'drz400s-idle' },
  // aftermarket idle vs the CRF250 + LeoVince onboard idle (2220 rpm, backpack mic → 'onboard' listener)
  'g1-lv10-idle2220': { bike: 'vit401g1', ex: 'vit401g1-leovince-lv10', kind: 'idle', rpm: 2220, listener: 'onboard', hp: 45, ref: 'crf250-leovince-idle' },
  'g1-stock-idle2220': { bike: 'vit401g1', ex: 'vit401g1-stock', kind: 'idle', rpm: 2220, listener: 'onboard', hp: 45, ref: 'crf250-leovince-idle' },
  // high rpm, open race cans, side (pass-by line) listener
  'g1-lv10-9000': { bike: 'vit401g1', ex: 'vit401g1-leovince-lv10', kind: 'hold', rpm: 9000, thr: 1, listener: 'side', hp: 45, ref: 'yz450f-9000' },
  'g1-cwgp-9000': { bike: 'vit401g1', ex: 'vit401g1-competition-werkes-gp', kind: 'hold', rpm: 9000, thr: 1, listener: 'side', hp: 45, ref: 'yz450f-9000' },
  'g1-stock-9000': { bike: 'vit401g1', ex: 'vit401g1-stock', kind: 'hold', rpm: 9000, thr: 1, listener: 'side', hp: 45, ref: 'yz450f-9000' },
  'g2-stock-9000': { bike: 'vit401g2', ex: 'vit401g2-stock', kind: 'hold', rpm: 9000, thr: 1, listener: 'side', hp: 45, ref: 'yz450f-9000' },
  'g1-lv10-11500': { bike: 'vit401g1', ex: 'vit401g1-leovince-lv10', kind: 'hold', rpm: 10000, thr: 1, listener: 'side', hp: 45, ref: '250f-x2-11500' },
};
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
  const names = process.argv[3] ? process.argv[3].split(',') : Object.keys(JOBS);
  const over = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')) : null;
  const meta = {};
  for (const n of names) {
    const j = JOBS[n];
    const o = over && over[j.bike] ? over[j.bike] : null;
    const r = j.kind === 'idle' ? renderIdle(j.bike, j.ex, j.listener, j.rpm, { seed: 11, hp: j.hp, over: o }) : renderHold(j.bike, j.ex, j.listener, j.rpm, j.thr, { hp: j.hp, over: o });
    writeWav(path.join(out, `${n}.wav`), r.L, r.R, 48000);
    meta[n] = { ...j, meanRpm: r.meanRpm ? Math.round(r.meanRpm) : j.rpm, misfire: r.model.stats.misfire };
    console.log(n, JSON.stringify(meta[n]));
  }
  fs.writeFileSync(path.join(out, 'jobs.json'), JSON.stringify(meta, null, 1));
}
