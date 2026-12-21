#!/usr/bin/env node
// AI listener: blind A/B "which clip sounds more real" critic for the physical engine sound (research/sounds/AI-LISTENER.md).
//
//   node tools/ai-listen.mjs --idx 21,13                      # listen to two matched operating points (idx_spec.json)
//   node tools/ai-listen.mjs --idx 21,13 --dry-run            # print the planned calls and cost, send nothing
//   node tools/ai-listen.mjs --select-model                   # known-answer controls on 3 models, pick by J per $
//   node tools/ai-listen.mjs --detect --control-src 05 --dry-run  # identify which copy has an added defect
//   node tools/ai-listen.mjs --identify --idx 04,05 --repeats 1 --dry-run  # choose the actual recording in each order
//   node tools/ai-listen.mjs --idx 21,13 --spectrogram        # side-by-side spectrogram PNGs only (no API calls)
//   node tools/ai-listen.mjs --list                           # list the matched operating points
//
// Usage, options and how to read the report: research/sounds/AI-LISTENER.md §usage.
//
// Inputs: pairs (model render, real recording) at a matched rpm / condition. The default source is the YouTube reference
// index (research/sounds/scripts/yt/idx/idx_spec.json + the renders of idx_render.mjs), or --pairs <file.json>.
// Both clips of a pair go through the same chain: ffmpeg decode (real files are untrusted data: decoded by ffmpeg only),
// mono, the same high-pass, 16 kHz, EBU R128 integrated loudness matched, a common peak guard, 20 ms fades, <= 8 s,
// 16-bit WAV. Each pair is asked in both orders x --repeats, with a JSON answer schema (--layout concat = both clips in
// one file with a beep gap [default], separate = two audio parts, single = pointwise). Known-answer controls run in
// every run (real vs real, render vs itself, injected clicks, narrow resonance, +-1 semitone); they are scored paired
// (both orders must be right) and summarised as discrimination J. The default listener did NOT pass them (2026-12-18):
// treat verdicts as hints and check them with --spectrogram (AI-LISTENER.md §10).
//
// Money: OpenRouter, key read at runtime from ~/.config/thumper-garage/openrouter.key (never printed, logged or
// written anywhere). Every call is first reserved in build/ai-listen/ledger.jsonl at its worst-case cost, then settled
// with usage.cost. A call is refused if it could push this run over --budget (default $1) or the ledger total over the
// global cap in ~/.config/thumper-garage/ai-budget.json ({"capUSD": 6}).
//
// No npm packages. Needs Node 20+ (fetch) and ffmpeg.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_BASE = path.join(ROOT, 'build/ai-listen');
const LEDGER = path.join(OUT_BASE, 'ledger.jsonl');
const CFG_DIR = path.join(os.homedir(), '.config/thumper-garage');
const KEY_FILE = path.join(CFG_DIR, 'openrouter.key');
const CAP_FILE = path.join(CFG_DIR, 'ai-budget.json');
const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const MODELS_URL = 'https://openrouter.ai/api/v1/models';
const IDX_SPEC = path.join(ROOT, 'research/sounds/scripts/yt/idx/idx_spec.json');
const IDX_RENDER = path.join(ROOT, 'research/sounds/scripts/yt/idx/idx_render.mjs');
const IDX_RENDERS = path.join(ROOT, 'build/yt-index-renders');
const YT_RAW = path.join(ROOT, 'research/sounds/yt-raw');

// Default listener + layout, chosen by `--select-model` runs on 2026-12-18 (build/ai-listen/pool-concat/model-select.md):
// separate-file pairs were slot-locked on every model (J -1); with one concatenated file gemini-4-carbon was the only
// model that got a defect control right in both orders (resonance 2/2). PROVISIONAL: no model passed J >= 0.3.
// See AI-LISTENER.md §usage, "Model choice".
const DEFAULT_MODEL = 'google/gemini-4-carbon';
const DEFAULT_LAYOUT = 'concat';
const SELECT_MODELS = ['google/gemini-4-hydrogen', 'google/gemini-4-carbon', 'google/gemini-3.8-flash'];
// Fallback prices (USD per token, OpenRouter /models, 2026-12-18) if the live list cannot be fetched.
const PRICE_FALLBACK = {
  'google/gemini-4-hydrogen': { prompt: 1.5e-6, completion: 7.5e-6, audio: 1.5e-6 },
  'google/gemini-4-carbon': { prompt: 4e-6, completion: 2e-5, audio: 4e-6 },
  'google/gemini-4-neon': { prompt: 3e-6, completion: 1.5e-5, audio: 3e-6 },
  'google/gemini-3.8-flash': { prompt: 8.25e-7, completion: 4.125e-6, audio: 8.25e-7 },
};

const SR = 16000;
const HARD_MAX_CLIP_S = 8; // never send more than 8 s of any clip
const TELL_KINDS = ['ringing', 'clicks', 'too_regular', 'hiss', 'metallic', 'buzzy', 'missing_low', 'missing_high', 'wrong_rhythm', 'other'];
const BASE_CONTROLS = ['realreal', 'self', 'clicks', 'resonance', 'pitch'];
const EXT_CONTROLS = ['hiss', 'lowpass', 'highpass']; // also available by name: pitch_down (-1 semitone)
// Which tell kinds each "defect" control is expected to elicit on the modified clip.
const CONTROL_KINDS = { clicks: ['clicks'], resonance: ['ringing', 'metallic'], hiss: ['hiss'], lowpass: ['missing_high'], highpass: ['missing_low'] };
const NULL_CONTROLS = ['self', 'realreal']; // identical / same-recording clips: the expected answer is "same", any tell is a false alarm

// ---------------------------------------------------------------- args
function parseArgs(argv) {
  const a = { repeats: 2, budget: 1, hp: 50, lufs: -23, clip: 8, maxTokens: 3000, concurrency: 2, controls: null,
    model: null, run: null, idx: null, pairs: null, dryRun: false, spectrogram: false, list: false, selectModel: null,
    rerender: false, layout: DEFAULT_LAYOUT, ctlStrength: 1, pool: null, reanalyse: null, maxCalls: Infinity, controlRepeats: null, controlSrc: null, partial: false, renders: null, noSchema: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => { if (i + 1 >= argv.length) die(`missing value for ${k}`); return argv[++i]; };
    switch (k) {
      case '--idx': a.idx = v(); break;
      case '--pairs': a.pairs = v(); break;
      case '--model': a.model = v(); break;
      case '--repeats': a.repeats = Math.max(1, parseInt(v(), 10)); break;
      case '--control-repeats': a.controlRepeats = Math.max(1, parseInt(v(), 10)); break;
      case '--budget': a.budget = parseFloat(v()); break;
      case '--run': a.run = v().replace(/[^\w.-]/g, '_'); break;
      case '--controls': a.controls = v(); break;
      case '--control-src': a.controlSrc = v(); break;
      case '--hp': a.hp = parseFloat(v()); break;
      case '--lufs': a.lufs = parseFloat(v()); break;
      case '--clip': a.clip = Math.min(HARD_MAX_CLIP_S, parseFloat(v())); break;
      case '--max-tokens': a.maxTokens = Math.max(2000, parseInt(v(), 10)); break;
      case '--concurrency': a.concurrency = Math.max(1, Math.min(4, parseInt(v(), 10))); break;
      case '--max-calls': a.maxCalls = parseInt(v(), 10); break;
      case '--renders': a.renders = path.resolve(v()); break;
      case '--rerender': a.rerender = true; break;
      case '--pool': a.pool = v(); break;
      case '--reanalyse': a.reanalyse = v(); break;
      case '--ctl-strength': a.ctlStrength = Math.max(0.25, Math.min(8, parseFloat(v()))); break;
      case '--layout': a.layout = v(); if (!['separate', 'concat', 'single'].includes(a.layout)) die('--layout separate|concat|single'); break;
      case '--dry-run': a.dryRun = true; break;
      case '--spectrogram': a.spectrogram = true; break;
      case '--list': a.list = true; break;
      case '--partial': a.partial = true; break;
      case '--no-schema': a.noSchema = true; break;
      case '--detect': a.detect = true; break;
      case '--identify': a.identify = true; break;
      case '--retry-from': a.retryFrom = v(); break;
      case '--select-model': a.selectModel = (argv[i + 1] && !argv[i + 1].startsWith('--')) ? argv[++i].split(',') : SELECT_MODELS; break;
      case '-h': case '--help': console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 32).join('\n')); process.exit(0);
      default: die(`unknown option ${k} (see research/sounds/AI-LISTENER.md §usage)`);
    }
  }
  if (!(a.budget > 0)) die('--budget must be > 0');
  if (!(a.clip >= 2)) die('--clip must be 2..8 s');
  if (a.retryFrom && (!a.identify || !/^[\w-]+$/.test(a.retryFrom) || a.retryFrom === a.run))
    die('--retry-from needs --identify and a different source run name');
  if (a.identify) {
    if (a.layout !== 'concat' || !(a.idx || a.pairs) || a.detect || a.controls || a.selectModel || a.spectrogram || a.pool || a.reanalyse)
      die('--identify requires --idx or --pairs and uses only real vs simulated pairs in concat layout');
    a.controls = 'none';
  }
  if (a.detect) {
    if (a.layout !== 'concat' || a.idx || a.pairs || a.controls || a.spectrogram || a.pool || a.reanalyse)
      die('--detect uses only the built-in self, clicks and resonance controls in a concatenated file');
    a.controls = 'self,clicks,resonance';
  }
  return a;
}
function die(msg, code = 2) { console.error('ai-listen: ' + msg); process.exit(code); }
const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000, r4 = (x) => Math.round(x * 1e4) / 1e4;
const usd = (x) => '$' + (x < 0.1 ? x.toFixed(4) : x.toFixed(3));
const rel = (p) => path.relative(ROOT, p);

// ---------------------------------------------------------------- licence policy (AI-LISTENER.md §7)
// Allowed: our renders, CC0, public domain, CC BY, CC BY-SA, and <= 8 s excerpts of the YouTube reference clips
// (user-directed analysis on the paid tier, no training). Never: CC BY-NC (any NC), ND, BBC RemArc, anything unknown.
function licenceAllowed(lic) {
  const s = String(lic || '').trim();
  if (!s) return false;
  if (/\bNC\b|non-?commercial|BBC|RemArc|\bND\b|personal/i.test(s)) return false;
  return /^(own render|CC0|CC BY(-SA)?(\s+\d(\.\d)?)?$|CC BY(-SA)?\s+\d|public domain|PD$|YouTube-ref)/i.test(s);
}

// ---------------------------------------------------------------- audio helpers (ffmpeg + plain JS DSP)
function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { input, maxBuffer: 512 << 20 });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + String(r.stderr).split('\n').filter(Boolean).slice(-3).join(' | '));
  return r;
}
// Decode [t0, t0+dur) of any audio/video file -> mono float32 at 16 kHz with the common high-pass.
function decodeClip(file, t0, dur, hp) {
  const af = [`highpass=f=${hp}:poles=2`, `aresample=${SR}`].join(',');
  const r = ffmpeg(['-v', 'error', '-ss', String(t0), '-t', String(dur), '-i', file, '-map', '0:a:0', '-vn', '-ac', '1', '-af', af, '-f', 'f32le', '-']);
  const b = r.stdout;
  const x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)));
  if (x.length < SR) throw new Error(`decoded only ${x.length} samples from ${rel(file)} @${t0}s`);
  return x;
}
// EBU R128 integrated loudness (LUFS) via ffmpeg's ebur128 scanner (works at 16 kHz: checked equal to 48 kHz).
function lufs(x) {
  const buf = Buffer.from(x.buffer, x.byteOffset, x.length * 4);
  const r = ffmpeg(['-v', 'info', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', 'pipe:0', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], buf);
  const m = [...String(r.stderr).matchAll(/I:\s+(-?[\d.]+|-inf)\s+LUFS/g)].pop();
  const v = m ? parseFloat(m[1]) : NaN;
  return Number.isFinite(v) ? v : -70;
}
const gainDb = (x, db) => { const g = Math.pow(10, db / 20), y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] * g; return y; };
const peak = (x) => { let p = 0; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); return p; };
const rms = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, x.length)); };
function pct(x, q) { const a = Float32Array.from(x, Math.abs).sort(); return a[Math.min(a.length - 1, Math.floor(q * a.length))]; }
function normLufs(x, target) { return gainDb(x, target - lufs(x)); }
function fades(x, ms = 20) {
  const n = Math.min(Math.floor(SR * ms / 1000), x.length >> 2), y = Float32Array.from(x);
  for (let i = 0; i < n; i++) { const g = i / n; y[i] *= g; y[y.length - 1 - i] *= g; }
  return y;
}
// Loudness-match a set of clips to the target and apply one common gain so that none exceeds -1 dBFS.
function matchSet(clips, target) {
  const n = clips.map((c) => normLufs(c, target));
  const pk = Math.max(...n.map(peak)), lim = Math.pow(10, -1 / 20);
  const g = pk > lim ? 20 * Math.log10(lim / pk) : 0;
  return { clips: n.map((c) => fades(g ? gainDb(c, g) : c)), lufs: r2(target + g) };
}
function encodeWav16(x) {
  const N = x.length, b = Buffer.alloc(44 + N * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + N * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(N * 2, 40);
  for (let i = 0; i < N; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  return b;
}
function writeWav16(file, x) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, encodeWav16(x));
}
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// RBJ biquads.
function biquad(x, type, f0, q, dbGain = 0) {
  const w = 2 * Math.PI * f0 / SR, cw = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, dbGain / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; }
  else if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
function resampleLinear(x, ratio, n) { // read x at ratio x speed (ratio > 1 = higher pitch), n output samples
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * ratio, k = Math.floor(p), f = p - k; y[i] = (x[k] ?? 0) * (1 - f) + (x[k + 1] ?? x[k] ?? 0) * f; }
  return y;
}

// ---------------------------------------------------------------- pair sources
function loadIdx(renderDir) {
  const spec = JSON.parse(fs.readFileSync(IDX_SPEC, 'utf8')).items;
  const rf = path.join(renderDir, 'renders.json');
  const rend = fs.existsSync(rf) ? JSON.parse(fs.readFileSync(rf, 'utf8')) : {};
  return spec.map((it, i) => ({ i, key: `${String(i).padStart(2, '0')}_${it.model}_${it.vid}`, it, rr: rend[`${String(i).padStart(2, '0')}_${it.model}_${it.vid}`] }));
}
function findYt(ref, vid) {
  const d = path.join(YT_RAW, ref);
  if (!fs.existsSync(d)) return null;
  const fn = fs.readdirSync(d).sort().find((f) => f.startsWith(vid + '.') && !f.endsWith('.json'));
  return fn ? path.join(d, fn) : null;
}
function selectIdx(all, sel) {
  const toks = sel.split(',').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const t of toks) {
    const hit = all.filter((e) => (/^\d+$/.test(t) ? e.i === parseInt(t, 10) : e.key.startsWith(t) || e.key.includes(t)));
    if (!hit.length) die(`--idx ${t}: no matching operating point (try --list)`);
    for (const h of hit) if (!out.includes(h)) out.push(h);
  }
  return out;
}
function idxPair(e, clipMax) {
  const { it, rr } = e;
  if (!rr || rr.error) throw new Error(`${e.key}: no render (${rr ? rr.error.slice(0, 80) : 'missing'}); run with --rerender`);
  const realFile = findYt(it.ref, it.vid);
  if (!realFile) throw new Error(`${e.key}: YouTube audio not found under ${rel(YT_RAW)}/${it.ref}/ (local only)`);
  const L = Math.min(clipMax, it.a1 - it.a0, rr.a1 - rr.a0);
  const realT0 = it.a0 + ((it.a1 - it.a0) - L) / 2;
  return {
    id: e.key, source: 'idx',
    meta: { model: it.model, exhaust: it.ex, listener: it.lst, kind: it.kind, cond: it.cond, grade: it.grade, video: it.vid, ref: it.ref,
      rpmReal: it.rpm, rpmModel: rr.modelRpm, renderMode: rr.mode, exNote: it.exNote },
    render: { file: path.resolve(ROOT, rr.file), t0: rr.a0, dur: L, licence: 'own render' },
    real: { file: realFile, t0: realT0, dur: L, licence: 'YouTube-ref', seg: [it.t0, it.t1] },
  };
}
function loadPairsFile(f) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  return (j.pairs || j).map((p, k) => ({
    id: String(p.id || `pair${k}`).replace(/[^\w.-]/g, '_'), source: 'file', meta: p.meta || {},
    render: { file: path.resolve(ROOT, p.render.file), t0: p.render.t0 || 0, dur: p.render.dur, licence: p.render.licence || 'own render' },
    real: { file: path.resolve(ROOT, p.real.file), t0: p.real.t0 || 0, dur: p.real.dur, licence: p.real.licence, seg: p.real.seg },
  }));
}

// ---------------------------------------------------------------- clip preparation
function prepPair(p, A, dir) {
  for (const side of ['render', 'real']) {
    if (!licenceAllowed(p[side].licence)) throw new Error(`${p.id}: ${side} licence "${p[side].licence}" may not be sent (AI-LISTENER.md §7)`);
    if (!fs.existsSync(p[side].file)) throw new Error(`${p.id}: missing ${rel(p[side].file)}`);
  }
  const L = Math.min(A.clip, HARD_MAX_CLIP_S, p.render.dur || A.clip, p.real.dur || A.clip);
  const ren = decodeClip(p.render.file, p.render.t0, L, A.hp), real = decodeClip(p.real.file, p.real.t0, L, A.hp);
  const n = Math.min(ren.length, real.length);
  const m = matchSet([ren.subarray(0, n), real.subarray(0, n)], A.lufs);
  const fr = path.join(dir, `${p.id}__render.wav`), fl = path.join(dir, `${p.id}__real.wav`);
  writeWav16(fr, m.clips[0]); writeWav16(fl, m.clips[1]);
  return { kind: 'pair', id: p.id, meta: p.meta, roles: ['render', 'real'], files: { render: fr, real: fl }, durS: r2(n / SR), lufs: m.lufs,
    src: { render: { file: rel(p.render.file), t0: r2(p.render.t0) }, real: { file: rel(p.real.file), t0: r2(p.real.t0), licence: p.real.licence } } };
}
// Known-answer controls, built from one pair (its render and its real recording).
function prepControls(p, list, A, dir) {
  const out = [];
  const L = Math.min(A.clip, HARD_MAX_CLIP_S, p.render.dur || A.clip);
  const ren = decodeClip(p.render.file, p.render.t0, L, A.hp);
  const base = normLufs(ren, A.lufs);
  const rnd = mulberry32(1234);
  const emit = (name, roles, clips, info) => {
    const m = matchSet(clips, A.lufs), files = {};
    roles.forEach((r, k) => { files[r] = path.join(dir, `ctl_${name}__${r}.wav`); writeWav16(files[r], m.clips[k]); });
    out.push({ kind: 'control', id: `ctl_${name}`, control: name, roles, files, durS: r2(m.clips[0].length / SR), lufs: m.lufs, info: { ...info, srcPair: p.id } });
  };
  for (const c of list) {
    if (c === 'realreal') {
      const seg = p.real.seg || [p.real.t0, p.real.t0 + p.real.dur];
      const segLen = seg[1] - seg[0];
      const Lc = Math.min(L, Math.floor(segLen / 2 * 10) / 10);
      if (Lc < 2.5) { console.warn(`ai-listen: control realreal skipped: ${p.id} real segment only ${r2(segLen)} s (use --control-src with a longer one)`); continue; }
      const s1 = seg[0], s2 = seg[1] - Lc;
      emit('realreal', ['seg1', 'seg2'], [decodeClip(p.real.file, s1, Lc, A.hp), decodeClip(p.real.file, s2, Lc, A.hp)],
        { expect: 'same', t0s: [r2(s1), r2(s2)], dur: Lc, licence: p.real.licence, file: rel(p.real.file) });
    } else if (c === 'self') {
      emit('self', ['copy1', 'copy2'], [base, Float32Array.from(base)], { expect: 'same' });
    } else if (c === 'clicks') {
      const y = Float32Array.from(base), ref = pct(base, 0.999), times = [0.23, 0.51, 0.79].map((f) => r2(f * base.length / SR)), sizes = [1.5, 3, 5].map((v) => r2(v * A.ctlStrength));
      times.forEach((t, k) => {
        const i0 = Math.round(t * SR), n = Math.round(0.002 * SR);
        for (let i = 0; i < n * 3 && i0 + i < y.length; i++) y[i0 + i] += sizes[k] * ref * (2 * rnd() - 1) * Math.exp(-i / n);
      });
      emit('clicks', ['orig', 'mod'], [base, y], { expect: 'orig', clickTimes: times, clickSizesRelP999: sizes, burstMs: 2 });
    } else if (c === 'resonance') {
      { const gdb = Math.min(40, 20 * A.ctlStrength); emit('resonance', ['orig', 'mod'], [base, biquad(base, 'peak', 2000, 30, gdb)], { expect: 'orig', f0Hz: 2000, q: 30, gainDb: gdb }); }
    } else if (c === 'pitch' || c === 'pitch_down') {
      for (const sgn of [c === 'pitch' ? 1 : -1]) {
        const ratio = Math.pow(2, sgn / 12), n = Math.min(base.length, Math.floor((base.length - 2) / ratio));
        emit(sgn > 0 ? 'pitch_up' : 'pitch_down', ['orig', 'mod'], [base.subarray(0, n), resampleLinear(base, ratio, n)],
          { expect: 'same', semitones: sgn, note: 'informational: pitch shift is not a defect; we never ask for pitch' });
      }
    } else if (c === 'hiss') {
      const nz = new Float32Array(base.length); for (let i = 0; i < nz.length; i++) nz[i] = 2 * rnd() - 1;
      const hpz = biquad(biquad(nz, 'hp', 2000, 0.707), 'hp', 2000, 0.707), hissDb = -12 + 6 * Math.log2(A.ctlStrength), g = rms(base) * Math.pow(10, hissDb / 20) / (rms(hpz) + 1e-12);
      emit('hiss', ['orig', 'mod'], [base, Float32Array.from(base, (v, i) => v + g * hpz[i])], { expect: 'orig', noise: `white, high-passed 2 kHz, ${r2(hissDb)} dB re RMS` });
    } else if (c === 'lowpass') {
      emit('lowpass', ['orig', 'mod'], [base, biquad(biquad(base, 'lp', 1000, 0.707), 'lp', 1000, 0.707)], { expect: 'orig', cutoffHz: 1000, order: 4 });
    } else if (c === 'highpass') {
      emit('highpass', ['orig', 'mod'], [base, biquad(biquad(base, 'hp', 300, 0.707), 'hp', 300, 0.707)], { expect: 'orig', cutoffHz: 300, order: 4 });
    } else die(`unknown control ${c}`);
  }
  return out;
}
function controlList(spec, def) {
  const s = spec ?? def;
  if (s === 'none') return [];
  if (s === 'base') return BASE_CONTROLS;
  if (s === 'extended' || s === 'all') return [...BASE_CONTROLS, ...EXT_CONTROLS];
  return s.split(',').map((x) => x.trim()).filter(Boolean);
}

// ---------------------------------------------------------------- spectrograms
function spectrogram(item, dir) {
  const pngs = item.roles.map((r) => {
    const f = path.join(dir, `${item.id}__${r}.png`);
    ffmpeg(['-v', 'error', '-y', '-i', item.files[r], '-lavfi', 'showspectrumpic=s=1200x360:legend=1:scale=log:fscale=lin:color=intensity:drange=90:win_func=hann', f]);
    return f;
  });
  const out = path.join(dir, `${item.id}__spec.png`);
  const lab = item.roles.map((r, k) => `[${k}:v]drawtext=text='${r.replace(/[^\w ]/g, '')}':fontcolor=white:fontsize=22:x=w-tw-20:y=8:box=1:boxcolor=black@0.6[v${k}]`).join(';');
  try {
    ffmpeg(['-v', 'error', '-y', ...pngs.flatMap((f) => ['-i', f]), '-filter_complex', `${lab};${item.roles.map((_, k) => `[v${k}]`).join('')}vstack=inputs=${pngs.length}`, out]);
  } catch {
    ffmpeg(['-v', 'error', '-y', ...pngs.flatMap((f) => ['-i', f]), '-filter_complex', `vstack=inputs=${pngs.length}`, out]);
  }
  pngs.forEach((f) => fs.rmSync(f, { force: true }));
  return out;
}

// ---------------------------------------------------------------- prompt + schema
const promptText = (layout) => `You are an expert motorcycle sound engineer doing a blind listening test.
${layout === 'concat' ? 'You will hear ONE audio file that holds two short mono clips, Clip A and then Clip B, separated by a gap with two short beeps (the beeps are not part of either clip). The exact times are given below the audio.' : 'You will hear two short mono clips, Clip A and Clip B,'} ${layout === 'concat' ? 'Both clips are' : ''} of a motorcycle engine at roughly the same engine speed and operating condition. Each clip may be a recording of a real motorcycle or computer-generated; both, one or neither may be real. The clips were loudness-matched and filtered identically, so level differences are not a cue.
Judge ONLY the engine and exhaust sound. Ignore background ambience, wind, road noise, birds, voices and microphone or recording quality.

Answer these questions:
1. which_more_real: which clip sounds more like a real motorcycle engine: "A", "B", or "same" if you cannot tell them apart or they are equally convincing. Do not guess: answer "same" when unsure.
2. confidence: 1 (guess) to 5 (certain).
3. tells: every specific audible cue that makes a clip sound artificial or defective. For each: clip ("A" or "B"); t_s = ${layout === 'concat' ? 'time in seconds from the start of the AUDIO FILE' : 'seconds from the start of THAT clip'} where it is most audible (first occurrence); kind; note (at most 20 words). kind is one of:
   ringing = a fixed tone or resonance that rings on and does not follow the firing;
   clicks = short clicks, ticks, pops or discontinuities;
   too_regular = firing too even, machine-like, looped;
   hiss = noise or hiss in the engine sound that does not follow the firing;
   metallic = tinny, metallic or hollow timbre;
   buzzy = harsh buzz, aliasing-like or distorted texture;
   missing_low = lacks low-frequency thump or body;
   missing_high = dull, muffled, lacks top end;
   wrong_rhythm = firing rhythm or cadence that does not fit this kind of engine;
   other = anything else (say what in the note).
   Use an empty list if you hear none. Report only tells you actually hear.
4. realism_A and realism_B: 1 (clearly synthetic or defective) to 5 (indistinguishable from a real recording).
Reply with the JSON object only.`;
const PROMPT = promptText('separate');
const PROMPT_SINGLE = `You are an expert motorcycle sound engineer doing a blind listening test.
You will hear one short mono clip of a motorcycle engine. It may be a recording of a real motorcycle or computer-generated. It was loudness-normalised and high-passed, so its level is not a cue.
Judge ONLY the engine and exhaust sound. Ignore background ambience, wind, road noise, birds, voices and microphone or recording quality.

Answer these questions:
1. realism: 1 (clearly synthetic or defective) to 5 (indistinguishable from a real recording).
2. confidence: 1 (guess) to 5 (certain).
3. tells: every specific audible cue that makes the clip sound artificial or defective. For each: t_s = seconds from the start of the clip where it is most audible (first occurrence); kind; note (at most 20 words). kind is one of:
   ringing = a fixed tone or resonance that rings on and does not follow the firing;
   clicks = short clicks, ticks, pops or discontinuities;
   too_regular = firing too even, machine-like, looped;
   hiss = noise or hiss in the engine sound that does not follow the firing;
   metallic = tinny, metallic or hollow timbre;
   buzzy = harsh buzz, aliasing-like or distorted texture;
   missing_low = lacks low-frequency thump or body;
   missing_high = dull, muffled, lacks top end;
   wrong_rhythm = firing rhythm or cadence that does not fit this kind of engine;
   other = anything else (say what in the note).
   Use an empty list if you hear none. Report only tells you actually hear.
Reply with the JSON object only.`;
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['which_more_real', 'confidence', 'tells', 'realism_A', 'realism_B'],
  properties: {
    which_more_real: { type: 'string', enum: ['A', 'B', 'same'] },
    confidence: { type: 'integer', minimum: 1, maximum: 5 },
    tells: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['clip', 't_s', 'kind', 'note'],
      properties: { clip: { type: 'string', enum: ['A', 'B'] }, t_s: { type: 'number' }, kind: { type: 'string', enum: TELL_KINDS }, note: { type: 'string' } } } },
    realism_A: { type: 'integer', minimum: 1, maximum: 5 },
    realism_B: { type: 'integer', minimum: 1, maximum: 5 },
  },
};
const SCHEMA_SINGLE = {
  type: 'object', additionalProperties: false, required: ['realism', 'confidence', 'tells'],
  properties: { realism: { type: 'integer', minimum: 1, maximum: 5 }, confidence: { type: 'integer', minimum: 1, maximum: 5 },
    tells: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['t_s', 'kind', 'note'],
      properties: { t_s: { type: 'number' }, kind: { type: 'string', enum: TELL_KINDS }, note: { type: 'string' } } } } },
};
const IDENTIFY_PROMPT = `You will hear two short clips of the same kind of motorcycle at similar engine speeds. Exactly one is a real microphone recording and one is a computer simulation. Choose the real recording, A or B, even if unsure. Focus on the engine and exhaust, ignoring the separator beeps and any speech, wind or background sounds. Return only JSON with "recording" ("A" or "B") and "cue" (one short observation about the engine, or "guess" if unsure).`;
const IDENTIFY_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['recording', 'cue'],
  properties: { recording: { type: 'string', enum: ['A', 'B'] }, cue: { type: 'string' } },
};
function parseIdentification(text) {
  try {
    const obj = JSON.parse(String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, ''));
    if (!['A', 'B'].includes(obj.recording) || typeof obj.cue !== 'string') return null;
    return { recording: obj.recording, which_more_real: obj.recording, cue: obj.cue.slice(0, 250), tells: [] };
  } catch { return null; }
}
const DIFFERENCES = ['unchanged', 'A_clicks', 'B_clicks', 'A_ringing', 'B_ringing'];
const DETECT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['difference'],
  properties: { difference: { type: 'string', enum: DIFFERENCES } },
};
const DETECT_PROMPT = `Compare two copies of the same engine sound. They may be identical. Otherwise exactly one copy has either brief sharp clicks or a narrow ringing tone added. Ignore the two beeps in the gap between copies. Listen for differences only, ignoring features common to both copies. Identify the changed copy and the added defect, or answer unchanged if you hear no difference. Return only {"difference":"..."} using one of ${DIFFERENCES.join(', ')}.`;
function parseDetection(text) {
  let value;
  try { value = JSON.parse(String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')).difference; }
  catch { return null; }
  if (!DIFFERENCES.includes(value)) return null;
  // The shared scorer represents a vote for the unmodified copy.
  const [clip, kind] = value.split('_');
  return { difference: value, which_more_real: !kind ? 'same' : clip === 'A' ? 'B' : 'A',
    tells: kind ? [{ clip, kind, t_s: null }] : [] };
}
const PROMPT_TOKENS_EST = 1300; // measured: 1222 non-audio prompt tokens (prompt + schema + framing) on gemini-4-hydrogen

// ---------------------------------------------------------------- money: prices, ledger, cap
async function loadPrices() {
  // The legacy cache contains only Google prices, even when it is fresh.
  const cache = path.join(OUT_BASE, 'audio-models-cache.json');
  try {
    const st = fs.existsSync(cache) ? fs.statSync(cache) : null;
    if (!st || Date.now() - st.mtimeMs > 24 * 3600e3) {
      const r = await fetch(MODELS_URL, { signal: AbortSignal.timeout(20000) });
      if (r.ok) {
        const j = await r.json();
        const models = j.data.filter(m => m.architecture?.input_modalities?.includes('audio'))
          .map(m => ({ id: m.id, pricing: m.pricing, input: m.architecture.input_modalities }));
        fs.mkdirSync(OUT_BASE, { recursive: true });
        fs.writeFileSync(cache, JSON.stringify(models));
      }
    }
    const list = JSON.parse(fs.readFileSync(cache, 'utf8'));
    const P = {};
    for (const m of list) P[m.id] = { prompt: +m.pricing.prompt, completion: +m.pricing.completion, audio: +(m.pricing.audio || m.pricing.prompt), audioIn: (m.input || []).includes('audio') };
    return P;
  } catch { return PRICE_FALLBACK; }
}
function priceOf(P, model) {
  const p = P[model] || PRICE_FALLBACK[model];
  if (!p || ![p.prompt, p.completion, p.audio].every(v => Number.isFinite(v) && v >= 0))
    die(`no valid price known for ${model}; refusing (cost could not be bounded)`);
  if (p.audioIn === false) die(`${model} does not take audio input`);
  return p;
}
function readLedger() {
  if (!fs.existsSync(LEDGER)) return { byCall: new Map(), total: 0 };
  const byCall = new Map();
  for (const line of fs.readFileSync(LEDGER, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const e = JSON.parse(line); byCall.set(e.callId, e); } catch { /* ignore torn line */ }
  }
  let total = 0; for (const e of byCall.values()) total += e.cost || 0; // a pending (unsettled) reservation counts at worst case
  return { byCall, total };
}
function ledgerAppend(e) { fs.mkdirSync(OUT_BASE, { recursive: true }); fs.appendFileSync(LEDGER, JSON.stringify(e) + '\n'); }
function readCap() {
  if (!fs.existsSync(CAP_FILE)) { fs.mkdirSync(CFG_DIR, { recursive: true }); fs.writeFileSync(CAP_FILE, JSON.stringify({ capUSD: 6.0 }, null, 1) + '\n', { mode: 0o600 }); }
  const c = JSON.parse(fs.readFileSync(CAP_FILE, 'utf8')).capUSD;
  if (!(c >= 0)) die(`bad capUSD in ${CAP_FILE}`);
  return c;
}
// Mean observed cost per call for this model (settled ledger entries), or null.
function observedCost(ledger, model) {
  const v = [...ledger.byCall.values()].filter((e) => e.model === model && e.status === 'done' && e.costSource === 'usage');
  return v.length ? v.reduce((s, e) => s + e.cost, 0) / v.length : null;
}
function callBounds(P, model, durS, maxTokens, ledger) {
  const p = priceOf(P, model);
  const audioTok = 32 * durS * 1.25 + 40; // 32 tok/s (Gemini docs; measured 30) + margin
  const inCost = PROMPT_TOKENS_EST * p.prompt + audioTok * Math.max(p.audio, p.prompt);
  const ub = (inCost + maxTokens * p.completion) * 1.2; // worst case: every allowed output token used, +20 %
  const est = observedCost(ledger, model) ?? (inCost + 1800 * p.completion);
  return { ub, est };
}

// ---------------------------------------------------------------- the call
let KEY = null;
function key() {
  if (KEY) return KEY;
  if (!fs.existsSync(KEY_FILE)) die(`OpenRouter key file missing: ${KEY_FILE}`);
  KEY = fs.readFileSync(KEY_FILE, 'utf8').trim();
  if (!KEY) die('OpenRouter key file is empty');
  return KEY;
}
function parseAnswer(text, single = false) {
  if (!text) return null;
  let s = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  if (single) {
    const i5 = (v) => (Number.isFinite(+v) ? Math.max(1, Math.min(5, Math.round(+v))) : null);
    if (i5(j.realism) == null) return null;
    return { realism: i5(j.realism), confidence: i5(j.confidence), tells: (Array.isArray(j.tells) ? j.tells : []).map((t) => ({ clip: 'A', t_s: Number.isFinite(+t.t_s) ? r2(+t.t_s) : null,
      kind: TELL_KINDS.includes(String(t.kind)) ? String(t.kind) : 'other', note: String(t.note ?? '').slice(0, 200) })) };
  }
  const w = String(j.which_more_real ?? '').trim();
  const which = /^a$/i.test(w) ? 'A' : /^b$/i.test(w) ? 'B' : /^same$/i.test(w) ? 'same' : null;
  if (!which) return null;
  const int15 = (v) => (Number.isFinite(+v) ? Math.max(1, Math.min(5, Math.round(+v))) : null);
  const tells = (Array.isArray(j.tells) ? j.tells : []).map((t) => ({
    clip: /^b$/i.test(String(t.clip)) ? 'B' : 'A', t_s: Number.isFinite(+t.t_s) ? r2(+t.t_s) : null,
    kind: TELL_KINDS.includes(String(t.kind)) ? String(t.kind) : 'other', note: String(t.note ?? '').slice(0, 200),
  }));
  return { which_more_real: which, confidence: int15(j.confidence), tells, realism_A: int15(j.realism_A), realism_B: int15(j.realism_B) };
}
// --layout concat: one WAV = clip A, a 1 s gap with two 1 kHz beeps (-20 dBFS, 80 ms), clip B.
const GAP_S = 1.0;
function readWav16(f) { const b = fs.readFileSync(f); return new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length)); }
function concatWav(fa, fb) {
  const a = readWav16(fa), b = readWav16(fb), g = Math.round(GAP_S * SR), y = new Float32Array(a.length + g + b.length);
  for (let i = 0; i < a.length; i++) y[i] = a[i] / 32767;
  for (const t0 of [0.3, 0.55]) { const i0 = a.length + Math.round(t0 * SR), n = Math.round(0.08 * SR); for (let i = 0; i < n; i++) y[i0 + i] = 0.1 * Math.sin(2 * Math.PI * 1000 * i / SR) * Math.sin(Math.PI * i / n); }
  for (let i = 0; i < b.length; i++) y[a.length + g + i] = b[i] / 32767;
  const data = encodeWav16(y);
  return { data, aEnd: r2(a.length / SR), bStart: r2((a.length + g) / SR), bEnd: r2(y.length / SR) };
}
async function callModel(model, call, A) {
  const b64 = (f) => fs.readFileSync(f).toString('base64');
  let content, cat = null;
  if (call.single) {
    content = [{ type: 'text', text: PROMPT_SINGLE }, { type: 'input_audio', input_audio: { data: b64(call.fileA), format: 'wav' } },
      { type: 'text', text: `The clip is ${call.durS} s long. Now answer with the JSON object.` }];
  } else if (A.layout === 'concat') {
    cat = concatWav(call.fileA, call.fileB);
    content = [
      { type: 'text', text: A.identify ? IDENTIFY_PROMPT : A.detect ? DETECT_PROMPT : promptText('concat') },
      { type: 'input_audio', input_audio: { data: cat.data.toString('base64'), format: 'wav' } },
      { type: 'text', text: `Clip A is 0.00-${cat.aEnd.toFixed(2)} s of the audio file; the beeps are in ${cat.aEnd.toFixed(2)}-${cat.bStart.toFixed(2)} s; Clip B is ${cat.bStart.toFixed(2)}-${cat.bEnd.toFixed(2)} s. Now answer with the JSON object.` },
    ];
  } else {
    content = [
      { type: 'text', text: PROMPT },
      { type: 'text', text: `Clip A (${call.durS} s):` }, { type: 'input_audio', input_audio: { data: b64(call.fileA), format: 'wav' } },
      { type: 'text', text: `Clip B (${call.durS} s):` }, { type: 'input_audio', input_audio: { data: b64(call.fileB), format: 'wav' } },
      { type: 'text', text: 'Now answer with the JSON object.' },
    ];
  }
  const body = { model, messages: [{ role: 'user', content }], max_tokens: A.maxTokens, usage: { include: true } };
  if (A.identify) body.provider = { data_collection: 'deny' };
  if (!A.noSchema) body.response_format = { type: 'json_schema', json_schema: {
    name: A.identify ? 'identify_recording' : A.detect ? 'audio_difference' : call.single ? 'single_clip_verdict' : 'ab_listening_verdict',
    strict: true, schema: A.identify ? IDENTIFY_SCHEMA : A.detect ? DETECT_SCHEMA : call.single ? SCHEMA_SINGLE : SCHEMA } };
  const t0 = Date.now();
  let res, j, txt;
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(240000) });
    txt = await res.text();
    try { j = JSON.parse(txt); } catch { j = null; }
  } catch (e) { return { ok: false, error: 'network: ' + String(e.message || e).slice(0, 200), ms: Date.now() - t0, costKnown: false }; }
  const ms = Date.now() - t0;
  const usage = j?.usage || null;
  const costKnown = usage?.cost != null && Number.isFinite(+usage.cost);
  if (!res.ok || !j || j.error) {
    return { ok: false, http: res.status, error: String(j?.error?.message || txt || '').slice(0, 300), usage, ms, costKnown: costKnown || res.status < 500 };
  }
  const ch = j.choices?.[0] || {};
  const text = typeof ch.message?.content === 'string' ? ch.message.content : (ch.message?.content || []).map((c) => c.text || '').join('');
  const answer = A.identify ? parseIdentification(text) : A.detect ? parseDetection(text) : parseAnswer(text, !!call.single);
  if (answer && cat) for (const tl of answer.tells) { // file time -> clip + clip-relative time; the time wins over the label when unambiguous
    if (tl.t_s == null) continue;
    if (tl.t_s >= cat.bStart - 0.05) { tl.clip = 'B'; tl.t_s = r2(Math.max(0, tl.t_s - cat.bStart)); }
    else if (tl.t_s <= cat.aEnd + 0.05) tl.clip = 'A';
  }
  return { ok: true, id: j.id, modelServed: j.model, provider: j.provider, finish: ch.finish_reason, text, answer, usage, ms, costKnown, layout: cat ? { aEnd: cat.aEnd, bStart: cat.bStart } : undefined };
}

// ---------------------------------------------------------------- trials planning + execution
function planCalls(items, repeats, controlRepeats, layout) {
  const calls = [];
  for (const it of items) {
    const R = it.kind === 'control' ? controlRepeats : repeats;
    for (let rep = 0; rep < R; rep++) {
      if (layout === 'single') { // pointwise: each clip on its own, no slot to be biased toward
        for (const role of it.roles) calls.push({ itemId: it.id, rep, order: 'S', role, single: true, roleA: role, fileA: it.files[role], durS: it.durS });
        continue;
      }
      for (const order of ['AB', 'BA']) {
        const [x, y] = it.roles, roleA = order === 'AB' ? x : y, roleB = order === 'AB' ? y : x;
        calls.push({ itemId: it.id, rep, order, roleA, roleB, fileA: it.files[roleA], fileB: it.files[roleB], durS: it.durS });
      }
    }
  }
  return calls;
}
// Pointwise answers -> pseudo A/B trials (A = first role, B = second role; "more real" = higher realism score, tie = same).
function mergeSingles(results) {
  const out = results.filter((t) => !t.single), groups = new Map();
  for (const t of results.filter((t) => t.single)) { const k = `${t.itemId}|${t.rep}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  for (const g of groups.values()) {
    const it = g[0], roles = [...new Set(g.map((t) => t.role))];
    const [ta, tb] = [g.find((t) => t.role === roles[0]), g.find((t) => t.role === roles[1]) || g[1]];
    const ok = !!(ta && tb && ta.ok && tb.ok);
    const m = { itemId: it.itemId, rep: it.rep, order: 'S', roleA: ta?.role, roleB: tb?.role, model: it.model, callId: g.map((t) => t.callId).join(' + '), ok,
      cost: r4(g.reduce((s, t) => s + (t.cost || 0), 0)), ms: Math.max(...g.map((t) => t.ms || 0)), error: ok ? undefined : g.map((t) => t.error).filter(Boolean).join('; ') || 'missing half' };
    if (ok) {
      const a = ta.answer, b = tb.answer;
      m.answer = { which_more_real: a.realism > b.realism ? 'A' : a.realism < b.realism ? 'B' : 'same', confidence: Math.min(a.confidence ?? 1, b.confidence ?? 1),
        realism_A: a.realism, realism_B: b.realism, tells: [...a.tells.map((x) => ({ ...x, clip: 'A' })), ...b.tells.map((x) => ({ ...x, clip: 'B' }))] };
    }
    out.push(m);
  }
  return out;
}
async function execute(calls, model, A, runName, runDir, P) {
  const cap = readCap();
  let ledger = readLedger();
  const results = [];
  let runSpent = 0, reserved = 0, stopped = null, next = 0, done = 0, seq = 0;
  const starts = [];
  fs.mkdirSync(path.join(runDir, 'calls'), { recursive: true });
  const worker = async () => {
    while (next < calls.length && !stopped) {
      const c = calls[next];
      const { ub } = callBounds(P, model, c.durS * (c.single ? 1 : 2) + (A.layout === 'concat' ? GAP_S : 0), A.maxTokens, ledger);
      // Some new accounts allow just 20 starts per model per minute.
      // Recheck the queue after any wait, before claiming the next call.
      if (A.identify && starts.length >= 20) {
        const delay = starts[0] + 61000 - Date.now();
        if (delay > 0) { await new Promise(resolve => setTimeout(resolve, delay)); continue; }
        starts.shift();
      }
      ledger = readLedger();
      // Pending reservations are already in the global ledger.
      if (next > done && (runSpent + reserved + ub > A.budget || ledger.total + ub > cap)) {
        await new Promise(resolve => setTimeout(resolve, 300));
        continue;
      }
      if (runSpent + reserved + ub > A.budget) { stopped = `run budget ${usd(A.budget)} would be exceeded (spent ${usd(runSpent)} + in flight ${usd(reserved)} + worst case ${usd(ub)})`; break; }
      if (ledger.total + ub > cap) { stopped = `global cap ${usd(cap)} (${rel(CAP_FILE).startsWith('..') ? CAP_FILE : rel(CAP_FILE)}) would be exceeded (ledger ${usd(ledger.total)} + worst case ${usd(ub)})`; break; }
      next++;
      const callId = `${runName}/${c.itemId}/r${c.rep}${c.order}/${model}#${Date.now().toString(36)}${(seq++).toString(36)}`;
      reserved += ub;
      ledgerAppend({ ts: new Date().toISOString(), run: runName, callId, model, status: 'pending', cost: ub, costSource: 'reserved-upper-bound' });
      if (A.identify) starts.push(Date.now());
      const r = await callModel(model, c, A);
      reserved -= ub;
      const cost = r.costKnown ? +(r.usage?.cost || 0) : ub; // unknown cost (network error mid-call) stays at worst case
      runSpent += cost;
      ledgerAppend({ ts: new Date().toISOString(), run: runName, callId, model, status: r.ok ? 'done' : 'error', cost, costSource: r.costKnown ? 'usage' : 'upper-bound',
        promptTokens: r.usage?.prompt_tokens, completionTokens: r.usage?.completion_tokens, reasoningTokens: r.usage?.completion_tokens_details?.reasoning_tokens,
        genId: r.id, http: r.http, ms: r.ms });
      const tr = { ...c, model, callId, ok: r.ok && !!r.answer, cost: r4(cost), ms: r.ms, finish: r.finish, error: r.error || (r.ok && !r.answer ? 'unparseable or empty answer' : undefined), answer: r.answer, raw: r.text, usage: r.usage, modelServed: r.modelServed, provider: r.provider };
      tr.fileA = rel(c.fileA); if (c.fileB) tr.fileB = rel(c.fileB);
      fs.writeFileSync(path.join(runDir, 'calls', `${c.itemId}__r${c.rep}${c.order}${c.single ? '_' + c.role : ''}__${model.replace(/[^\w.-]/g, '_')}.json`), JSON.stringify(tr, null, 1));
      results.push(tr);
      done++;
      const a = tr.answer;
      const label = !a ? 'ERR ' + (tr.error || '').slice(0, 120)
        : a.recording ?? a.difference ?? `${a.which_more_real ?? 'realism ' + a.realism} c${a.confidence}${c.single ? '' : ` rA${a.realism_A} rB${a.realism_B}`} tells ${a.tells.map(t => `${t.clip}:${t.kind}@${t.t_s}`).join(' ') || '-'}`;
      console.log(`  [${done}/${calls.length}] ${c.itemId} r${c.rep} ${c.order} (${c.single ? c.role : 'A=' + c.roleA}) -> ${label}  ${usd(cost)} ${(r.ms / 1000).toFixed(1)}s`);
      if (!r.ok && r.http === 401) { stopped = 'HTTP 401 (key rejected)'; break; }
      if (!r.ok && r.http === 402) { stopped = 'HTTP 402 (insufficient credit)'; break; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(A.concurrency, calls.length) }, worker));
  return { results: mergeSingles(results), raw: results, runSpent, stopped, cap };
}

// ---------------------------------------------------------------- analysis
function roleOf(t, slot) { return slot === 'A' ? t.roleA : t.roleB; }
function pickRole(t) { const w = t.answer.which_more_real; return w === 'same' ? 'same' : roleOf(t, w); }
function analyse(items, results, layout = 'separate') {
  const valid = results.filter((t) => t.ok);
  // Position bias, from every valid trial: share of picks of slot A vs slot B, and the realism score offset of slot A on
  // the null controls (identical or same-recording clips, where any offset is bias).
  const nA = valid.filter((t) => t.answer.which_more_real === 'A').length, nB = valid.filter((t) => t.answer.which_more_real === 'B').length;
  const nullT = valid.filter((t) => NULL_CONTROLS.some((c) => t.itemId === `ctl_${c}`) && t.answer.realism_A && t.answer.realism_B);
  const allR = valid.filter((t) => t.answer.realism_A && t.answer.realism_B);
  const offNull = nullT.length ? nullT.reduce((s, t) => s + t.answer.realism_A - t.answer.realism_B, 0) / nullT.length : null;
  // Across all items each content appears in both slots equally often, so the mean A-B offset over all trials also
  // estimates the slot bias; use the null-control estimate when it exists.
  const offAll = allR.length ? allR.reduce((s, t) => s + t.answer.realism_A - t.answer.realism_B, 0) / allR.length : 0;
  const delta = layout === 'single' ? 0 : (offNull ?? offAll); // pointwise: no slots, nothing to correct
  const position = { trials: valid.length, pickA: nA, pickB: nB, pickSame: valid.length - nA - nB,
    slotBiasIndex: nA + nB ? r2((nA - nB) / (nA + nB)) : 0, realismSlotOffset: r2(delta), offsetFrom: layout === 'single' ? 'n/a (pointwise layout)' : offNull != null ? 'null controls' : 'all trials' };
  const corrRealism = (t, role) => {
    const a = t.answer; if (!a.realism_A || !a.realism_B) return null;
    return role === t.roleA ? a.realism_A - delta / 2 : a.realism_B + delta / 2;
  };

  const perItem = {};
  for (const it of items) {
    const T = results.filter((t) => t.itemId === it.id), V = T.filter((t) => t.ok);
    const [x, y] = it.roles;
    // Order-balanced preference: average the per-order rates, so a slot bias cancels.
    const rate = (pred) => { const o = ['AB', 'BA'].map((ord) => V.filter((t) => t.order === ord)).filter((v) => v.length); return o.length ? o.reduce((s, v) => s + v.filter(pred).length / v.length, 0) / o.length : null; };
    const pX = rate((t) => pickRole(t) === x), pY = rate((t) => pickRole(t) === y), pSame = rate((t) => pickRole(t) === 'same');
    // Order consistency: for each repeat with both orders, did the content pick agree? slotLocked: both picked the same slot (not "same").
    let cons = 0, lock = 0, np = 0;
    const reps = [...new Set(V.map((t) => t.rep))];
    for (const r of reps) {
      const ab = V.find((t) => t.rep === r && t.order === 'AB'), ba = V.find((t) => t.rep === r && t.order === 'BA');
      if (!ab || !ba) continue; np++;
      if (pickRole(ab) === pickRole(ba)) cons++;
      if (ab.answer.which_more_real !== 'same' && ab.answer.which_more_real === ba.answer.which_more_real) lock++;
    }
    const mean = (a) => { const v = a.filter((z) => z != null); return v.length ? r2(v.reduce((s, z) => s + z, 0) / v.length) : null; };
    const realism = Object.fromEntries(it.roles.map((r) => [r, mean(V.map((t) => corrRealism(t, r)))]));
    const realismRaw = Object.fromEntries(it.roles.map((r) => [r, mean(V.map((t) => (r === t.roleA ? t.answer.realism_A : t.answer.realism_B)))]));
    const conf = mean(V.map((t) => t.answer.confidence));
    // Tells, mapped from slots to roles, grouped by (role, kind), counted once per trial.
    const groups = {};
    for (const t of V) for (const tl of t.answer.tells) {
      const role = roleOf(t, tl.clip), k = `${role}|${tl.kind}`;
      const g = groups[k] ||= { role, kind: tl.kind, trials: new Set(), times: [], notes: [] };
      g.trials.add(t.callId); if (tl.t_s != null) g.times.push(tl.t_s); if (tl.note && g.notes.length < 4) g.notes.push(tl.note);
    }
    const need = Math.max(2, Math.ceil(V.length / 2));
    const tells = Object.values(groups).map((g) => ({ role: g.role, kind: g.kind, n: g.trials.size, of: V.length, consensus: g.trials.size >= need && V.length >= 2,
      times: g.times.sort((a, b) => a - b), medianT: g.times.length ? g.times.sort((a, b) => a - b)[g.times.length >> 1] : null, notes: g.notes }))
      .sort((a, b) => b.n - a.n);
    let verdict = 'undecided';
    if (pX != null && np) {
      const d = pX - pY;
      const lead = d >= 0.5 ? x : d <= -0.5 ? y : null;
      if (pSame != null && pSame >= 0.5) verdict = 'same';
      else if (lead && cons / np >= 0.5) verdict = lead;
    }
    const identification = V.some(t => t.answer.recording) ? {
      correct: V.filter(t => pickRole(t) === 'real').length,
      both: reps.filter(r => ['AB','BA'].every(order => V.some(t =>
        t.rep === r && t.order === order && pickRole(t) === 'real'))).length,
      complete: np, slotLocked: lock,
    } : undefined;
    perItem[it.id] = { id: it.id, kind: it.kind, control: it.control, roles: it.roles, trials: T.length, valid: V.length, identification,
      cost: r4(T.reduce((s, t) => s + (t.cost || 0), 0)), pref: { [x]: pX == null ? null : r2(pX), [y]: pY == null ? null : r2(pY), same: pSame == null ? null : r2(pSame) },
      orderConsistency: np ? r2(cons / np) : null, slotLocked: np ? r2(lock / np) : null, meanConfidence: conf, realism, realismRaw, verdict, tells };
  }

  // Controls: verdict and tell hit rates per control; per tell kind: hit rate and false-alarm rate -> reliability.
  const controls = {};
  const ctlItems = items.filter((i) => i.kind === 'control');
  for (const it of ctlItems) {
    const V = results.filter((t) => t.itemId === it.id && t.ok), c = it.control, base = c.startsWith('pitch') ? 'pitch' : c;
    const expect = it.info.expect;
    const vHit = V.filter((t) => pickRole(t) === expect).length;
    // Paired scoring (position-bias proof): a repeat counts as a hit only if BOTH orders hit. A model locked on one slot
    // scores 0 here, while its per-trial rate would be 0.5 on the defect controls. Pointwise layout: per trial.
    const paired = (hit) => {
      if (V.every((t) => t.order === 'S')) return V.length ? V.filter(hit).length / V.length : null;
      let n = 0, h = 0;
      for (const r of new Set(V.map((t) => t.rep))) {
        const ab = V.find((t) => t.rep === r && t.order === 'AB'), ba = V.find((t) => t.rep === r && t.order === 'BA');
        if (!ab || !ba) continue; n++; if (hit(ab) && hit(ba)) h++;
      }
      return n ? h / n : null;
    };
    const pv = paired((t) => pickRole(t) === expect);
    const row = { control: c, trials: V.length, expect, verdictHits: vHit, verdictRate: V.length ? r2(vHit / V.length) : null, verdictPaired: pv == null ? null : r2(pv),
      picks: Object.fromEntries([...it.roles, 'same'].map((r) => [r, V.filter((t) => pickRole(t) === r).length])), info: it.info };
    const kinds = CONTROL_KINDS[base];
    if (kinds) {
      const tellHit = V.filter((t) => t.answer.tells.some((tl) => roleOf(t, tl.clip) === 'mod' && kinds.includes(tl.kind))).length;
      const wrongClip = V.filter((t) => t.answer.tells.some((tl) => roleOf(t, tl.clip) !== 'mod' && kinds.includes(tl.kind))).length;
      row.tellKinds = kinds; row.tellHits = tellHit; row.tellRate = V.length ? r2(tellHit / V.length) : null; row.tellOnWrongClip = wrongClip;
      const tp = paired((t) => t.answer.tells.some((tl) => roleOf(t, tl.clip) === 'mod' && kinds.includes(tl.kind))); row.tellPaired = tp == null ? null : r2(tp);
      if (base === 'clicks' && V.some(t => !t.answer.difference)) {
        const times = it.info.clickTimes; let th = 0;
        const perClick = times.map(() => 0);
        for (const t of V) {
          const ts = t.answer.tells.filter((tl) => roleOf(t, tl.clip) === 'mod' && tl.kind === 'clicks' && tl.t_s != null).map((tl) => tl.t_s);
          times.forEach((ct, k) => { if (ts.some((s) => Math.abs(s - ct) <= 0.6)) { perClick[k]++; th++; } });
        }
        row.clickTimeRate = V.length ? r2(th / (V.length * times.length)) : null;
        row.perClickSizeHits = Object.fromEntries(it.info.clickSizesRelP999.map((s, k) => [`${s}xP999@${times[k]}s`, perClick[k]]));
      }
    }
    row.tellsReported = V.reduce((s, t) => s + t.answer.tells.length, 0);
    controls[c] = row;
  }
  const nullV = results.filter((t) => t.ok && NULL_CONTROLS.some((c) => t.itemId === `ctl_${c}`));
  const kinds = {};
  for (const k of TELL_KINDS) {
    const fa = nullV.filter((t) => t.answer.tells.some((tl) => tl.kind === k)).length;
    const faRate = nullV.length ? fa / nullV.length : null;
    const hitCtl = Object.entries(CONTROL_KINDS).filter(([, ks]) => ks.includes(k)).map(([c]) => c).filter((c) => controls[c] && controls[c].trials);
    // Hit = THIS kind reported on the modified clip (ringing and metallic share the resonance control but are scored apart).
    const hitV = results.filter((t) => t.ok && hitCtl.some((c) => t.itemId === `ctl_${c}`));
    const hitT = hitV.length, hitN = hitV.filter((t) => t.answer.tells.some((tl) => tl.kind === k && roleOf(t, tl.clip) === 'mod')).length;
    const hitRate = hitT ? hitN / hitT : null;
    let status = 'untested';
    if (hitRate != null) status = hitRate >= 0.5 && (faRate == null || faRate <= 0.25) ? (hitT >= 4 && nullV.length >= 4 ? 'reliable' : 'low-n') : 'unreliable';
    else if (faRate != null && faRate > 0.25) status = 'unreliable';
    kinds[k] = { hitControl: hitCtl.join('+') || null, hitRate: hitRate == null ? null : r2(hitRate), hitTrials: hitT, falseAlarmRate: faRate == null ? null : r2(faRate), nullTrials: nullV.length, status,
      shared: (k === 'ringing' || k === 'metallic') ? 'ringing and metallic share the resonance control (each scored on its own)' : undefined };
  }
  // Overall control accuracy = mean of the PAIRED verdict and expected-tell hit rates (pitch excluded: informational only).
  const scored = [];
  for (const [c, r] of Object.entries(controls)) {
    if (c.startsWith('pitch') || !r.trials) continue;
    if (r.verdictPaired != null) scored.push(r.verdictPaired);
    if (r.tellPaired != null) scored.push(r.tellPaired);
  }
  const accuracy = scored.length ? r2(scored.reduce((s, v) => s + v, 0) / scored.length) : null;
  // Chance-corrected discrimination (Youden J = sensitivity + specificity - 1): specificity = paired "same" on the null
  // controls, sensitivity = paired verdict + expected tell on the defect controls. A slot-locked, constant or random
  // listener scores about 0; a perfect one 1.
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
  const spec = mean(NULL_CONTROLS.map((c) => controls[c]?.verdictPaired).filter((v) => v != null));
  const sens = mean(Object.keys(CONTROL_KINDS).flatMap((c) => (controls[c]?.trials ? [controls[c].verdictPaired, controls[c].tellPaired] : [])).filter((v) => v != null));
  const discrimination = spec != null && sens != null ? { sensitivity: r2(sens), specificity: r2(spec), J: r2(sens + spec - 1) } : null;
  return { position, perItem, controls, kinds, accuracy, discrimination };
}

// ---------------------------------------------------------------- reports
function mdReport(rep) {
  const L = [];
  const A = rep.analysis;
  L.push(`# AI listener run \`${rep.run}\``, '');
  L.push(`- Date: ${rep.date}. Model: \`${rep.model}\`. Calls: ${rep.calls.done} ok / ${rep.calls.planned} planned${rep.stopped ? ` (**stopped: ${rep.stopped}**)` : ''}.`);
  L.push(`- Cost this run: **${usd(rep.cost.run)}** (budget ${usd(rep.cost.budget)}). Ledger total ${usd(rep.cost.ledgerTotal)} of the global cap ${usd(rep.cost.cap)}.`);
  L.push(`- Layout: ${rep.settings.layout}${rep.settings.ctlStrength && rep.settings.ctlStrength !== 1 ? `, control strength x${rep.settings.ctlStrength}` : ''}.`);
  L.push(`- Clips: mono, high-pass ${rep.settings.hp} Hz, 16 kHz, loudness-matched to ${rep.settings.lufs} LUFS (EBU R128 integrated; common peak guard -1 dBFS), 20 ms fades, <= ${rep.settings.clip} s. Repeats ${rep.settings.repeats} (controls ${rep.settings.controlRepeats}) x both orders.`);
  if (rep.settings.identify) {
    const rows = Object.values(A.perItem).filter(a => a.identification);
    const sum = key => rows.reduce((n,a) => n + a.identification[key], 0);
    L.push('', 'The model chose A or B as the recording. Every pair was presented in both orders. A fixed slot preference scores 50% on complete pairs.',
      '', `Correct on ${sum('correct')}/${A.position.trials} valid calls. Both orders correct on ${sum('both')}/${sum('complete')} complete pairs. Same slot picked on ${sum('slotLocked')} pairs.`,
      '', '| Pair | Real / sim RPM | Correct / valid | Both orders / complete | Same slot |',
      '|---|---|---|---|---|');
    for (const it of rep.items) {
      const a = A.perItem[it.id], r = a.identification;
      L.push(`| ${it.id} | ${it.meta?.rpmReal ?? '-'} / ${it.meta?.rpmModel ?? '-'} | ${r?.correct ?? 0}/${a.valid} | ${r?.both ?? 0}/${r?.complete ?? 0} | ${r?.slotLocked ?? 0} |`);
    }
    return L.join('\n') + '\n';
  }
  L.push(`- Position bias: picks A ${A.position.pickA} / B ${A.position.pickB} / same ${A.position.pickSame} of ${A.position.trials} (slot-bias index ${A.position.slotBiasIndex}, +1 = always A). Realism slot offset A-B ${A.position.realismSlotOffset} (from ${A.position.offsetFrom}); realism below is corrected by it; preferences are order-balanced.`);
  L.push(`- Control accuracy (paired verdicts + expected tells, pitch excluded): **${A.accuracy ?? 'n/a'}**. Discrimination: ${A.discrimination ? `sensitivity ${A.discrimination.sensitivity}, specificity ${A.discrimination.specificity}, **J ${A.discrimination.J}** (1 = perfect; 0 = constant "same"; -1 = locked on one slot; about -0.8 = random)` : 'n/a (needs null and defect controls)'}.`, '');
  const Jv = A.discrimination?.J;
  if (Jv == null || Jv < 0.3) L.push(`> **Insufficient evidence for reliable detection (J ${Jv ?? 'n/a'}).** Check the results against the spectrograms and audio measurements.`, '');
  if (rep.settings.detect) L.push('The task asks which copy changed and how. A vote goes to the unmodified copy. No timestamps or realism scores were requested.', '');
  L.push('How to read: a verdict is a hint, not a measurement. Act on a tell only if its kind is "reliable" below, it is a consensus tell (reported in at least half of the trials), and our own click score / spectrogram agree (AI-LISTENER.md §6.3).', '');
  if (Object.keys(A.controls).length) {
    L.push('## Known-answer controls', '', 'Hit rates are per trial and, in brackets, paired (both orders of a repeat must hit; a slot-locked listener scores 0 paired). Accuracy uses the paired rates.', '',
      '| control | trials | expected | picks | verdict hit (paired) | expected tell | tell hit (paired) | notes |', '|---|---|---|---|---|---|---|---|');
    for (const r of Object.values(A.controls)) {
      const notes = [];
      if (!rep.settings.detect && r.clickTimeRate != null) notes.push(`click times within 0.6 s: ${r.clickTimeRate} (per size ${Object.entries(r.perClickSizeHits).map(([k, v]) => `${k}: ${v}`).join(', ')})`);
      if (r.tellOnWrongClip) notes.push(`expected tell on the wrong clip in ${r.tellOnWrongClip}`);
      if (r.info.note) notes.push(r.info.note);
      if (NULL_CONTROLS.includes(r.control)) notes.push(`${r.tellsReported} tells reported (false alarms)`);
      L.push(`| ${r.control} | ${r.trials} | ${r.expect} | ${Object.entries(r.picks).map(([k, v]) => `${k} ${v}`).join(', ')} | ${r.verdictRate ?? '-'} (${r.verdictPaired ?? '-'}) | ${(r.tellKinds || []).join('/') || '-'} | ${r.tellRate ?? '-'}${r.tellPaired != null ? ` (${r.tellPaired})` : ''} | ${notes.join('; ')} |`);
    }
    L.push('', '## Tell kinds: reliability in this run', '', '| kind | control | hit rate | false alarms on null controls | status |', '|---|---|---|---|---|');
    for (const [k, v] of Object.entries(A.kinds)) L.push(`| ${k} | ${v.hitControl ?? '-'} | ${v.hitRate ?? '-'}${v.hitTrials ? ` (n ${v.hitTrials})` : ''} | ${v.falseAlarmRate ?? '-'}${v.nullTrials ? ` (n ${v.nullTrials})` : ''} | ${v.status === 'reliable' ? '**reliable**' : v.status === 'unreliable' ? '~~unreliable~~' : v.status} |`);
    L.push('', 'Status: reliable = this kind reported on the modified clip in >= 0.5 of its control trials and in <= 0.25 of the null-control trials (identical / same-recording clips), with >= 4 trials each; low-n = would pass but with fewer trials; unreliable = otherwise (or > 0.25 false alarms without a control); untested = no control for this kind in the run.', '');
  }
  const pairs = rep.items.filter((i) => i.kind === 'pair');
  if (pairs.length) {
    L.push('## Pairs (render vs real)', '', '| pair | bike / exhaust | kind / listener | rpm real / model | verdict | P(real) / P(render) / P(same) | order consistency | realism render / real | conf | cost |', '|---|---|---|---|---|---|---|---|---|---|');
    for (const it of pairs) {
      const a = A.perItem[it.id], m = it.meta || {};
      L.push(`| ${it.id} | ${m.model ?? ''} / ${m.exhaust ?? ''} | ${m.kind ?? ''} / ${m.listener ?? ''} | ${m.rpmReal ?? '?'} / ${m.rpmModel ?? '?'} | **${a.verdict}** | ${a.pref.real ?? '-'} / ${a.pref.render ?? '-'} / ${a.pref.same ?? '-'} | ${a.orderConsistency ?? '-'} | ${a.realism.render ?? '-'} / ${a.realism.real ?? '-'} | ${a.meanConfidence ?? '-'} | ${usd(a.cost)} |`);
    }
    L.push('');
    for (const it of pairs) {
      const a = A.perItem[it.id];
      L.push(`### ${it.id}`, '', `${it.meta?.cond ?? ''}. Real: \`${it.src.real.file}\` @ ${it.src.real.t0} s (${it.src.real.licence}); render: \`${it.src.render.file}\` @ ${it.src.render.t0} s; ${it.durS} s each.${it.spectrogram ? ` Spectrogram: \`${it.spectrogram}\`.` : ''}`, '');
      if (!a.tells.length) { L.push('No tells reported.', ''); continue; }
      L.push('| clip | kind | trials | times s | kind status | notes |', '|---|---|---|---|---|---|');
      for (const t of a.tells) L.push(`| ${t.role} | ${t.consensus ? '**' + t.kind + '**' : t.kind} | ${t.n}/${t.of} | ${t.times.join(', ')} | ${A.kinds[t.kind]?.status ?? '-'} | ${t.notes.join(' / ').replace(/\|/g, '/')} |`);
      L.push('');
    }
  }
  return L.join('\n');
}

// Model selection table + pick. Rule: among models with >= 80 % valid answers and control accuracy within 0.10 of the
// best, the highest accuracy per dollar. If even the best is below 0.5 the pick is "provisional" (no model is reliable).
function writeSelect(reports, runName, runDir, note = '') {
  const rows = reports.map((r) => ({ model: r.model, accuracy: r.analysis.accuracy, J: r.analysis.discrimination?.J ?? null, sens: r.analysis.discrimination?.sensitivity ?? null, spec: r.analysis.discrimination?.specificity ?? null, perCall: r.cost.perCall, cost: r.cost.run, valid: r.calls.done, planned: r.calls.planned,
    accPerDollar: r.cost.perCall ? r2((r.analysis.accuracy ?? 0) / r.cost.perCall) : null,
    jPerDollar: r.cost.perCall ? r2(Math.max(0, r.analysis.discrimination?.J ?? 0) / r.cost.perCall) : null,
    controls: Object.fromEntries(Object.entries(r.analysis.controls).map(([k, v]) => [k, { trials: v.trials, verdict: v.verdictPaired, tell: v.tellPaired ?? undefined, verdictPerTrial: v.verdictRate, tellPerTrial: v.tellRate ?? undefined, clickTimes: v.clickTimeRate ?? undefined }])),
    position: r.analysis.position }));
  // Score = chance-corrected discrimination J (accuracy alone rewards constant answers: "same" passes the null controls).
  const best = Math.max(...rows.map((r) => r.J ?? -1));
  const valid = rows.filter((r) => r.J != null && r.valid >= r.planned * 0.8);
  const elig = valid.filter((r) => r.J > 0 && r.J >= best - 0.1);
  let pick = elig.sort((a, b) => (b.jPerDollar ?? 0) - (a.jPerDollar ?? 0) || (b.J ?? 0) - (a.J ?? 0))[0] || null;
  // Nobody discriminates (J <= 0): fall back to the model that detected the most defects in both orders (paired
  // sensitivity), cheaper first on ties. A constant "same" or slot-locked answer has sensitivity 0 and is never picked.
  if (!pick) pick = valid.filter((r) => (r.sens ?? 0) > 0).sort((a, b) => (b.sens ?? 0) - (a.sens ?? 0) || (a.perCall ?? 0) - (b.perCall ?? 0))[0] || null;
  const out = { run: runName, date: new Date().toISOString(), note: note || undefined,
    rule: 'among models with >= 80 % valid answers, J > 0 and J >= best J - 0.10, the highest J per dollar (ties: higher J); if no model has J > 0, the highest paired defect sensitivity (ties: cheaper); provisional if the best J < 0.3',
    rows, pick: pick?.model ?? null, provisional: best < 0.3, totalCost: r4(reports.reduce((s, r) => s + r.cost.run, 0)) };
  fs.writeFileSync(path.join(runDir, 'model-select.json'), JSON.stringify(out, null, 1));
  const ck = Object.keys(rows[0]?.controls || {});
  const md = ['# AI listener model selection', '', `Run \`${runName}\`, ${out.date}. Rule: ${out.rule}.${note ? ' ' + note : ''}`, '',
    '| model | J (sens / spec) | control accuracy | valid / planned calls | cost per call | J per $ | slot picks A/B/same | ' + ck.join(' | ') + ' |',
    '|---|---|---|---|---|---|---|' + ck.map(() => '---|').join(''),
    ...rows.map((r) => `| ${r.model} | ${r.J ?? '-'} (${r.sens ?? '-'} / ${r.spec ?? '-'}) | ${r.accuracy} | ${r.valid}/${r.planned} | ${usd(r.perCall ?? 0)} | ${r.jPerDollar} | ${r.position.pickA}/${r.position.pickB}/${r.position.pickSame} | ` + ck.map((k) => { const c = r.controls[k] || {}; return `v ${c.verdict ?? '-'}${c.tell != null ? ` t ${c.tell}` : ''} (n ${c.trials ?? 0})`; }).join(' | ') + ' |'),
    '', 'v = paired verdict hit rate (both orders of a repeat right; expected answer: "same" for realreal / self / pitch, the unmodified clip for clicks / resonance); t = paired rate of the expected tell on the modified clip; n = trials. Accuracy = mean of v and t, pitch excluded.', '',
    `**Pick: ${out.pick ?? 'none'}${out.provisional ? ' (provisional: no model reached J 0.3, so no model is a reliable listener on these controls)' : ''}**. Total cost ${usd(out.totalCost)}.`, ''];
  fs.writeFileSync(path.join(runDir, 'model-select.md'), md.join('\n'));
  console.log(`\nmodel selection -> ${rel(path.join(runDir, 'model-select.md'))}: pick ${out.pick}${out.provisional ? ' (provisional)' : ''}`);
  return out;
}
// --pool dirA,dirB: re-analyse earlier runs together, offline (no calls). Repeats are renumbered per run.
function poolRuns(dirs, runName, inPlace = false) {
  const runDir = inPlace ? path.resolve(ROOT, dirs[0]) : path.join(OUT_BASE, runName); fs.mkdirSync(runDir, { recursive: true });
  const byModel = new Map();
  dirs.forEach((d, di) => {
    const dir = path.resolve(ROOT, d);
    for (const f of fs.readdirSync(dir).filter((f) => /^report.*\.json$/.test(f))) {
      const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const e = byModel.get(r.model) || { model: r.model, items: r.items, settings: [], layout: r.settings.layout || 'separate', raw: [], planned: 0, cost: 0, runs: [] };
      if (e.settings.length && ['detect','identify'].some(k => !!r.settings[k] !== !!e.settings[0][k]))
        die('cannot pool different listening tasks for the same model');
      e.settings.push({ run: r.run, ...r.settings }); e.planned += r.calls.planned; e.cost += r.cost.run; e.runs.push(r.run);
      byModel.set(r.model, e);
    }
    const cdir = path.join(dir, 'calls');
    if (fs.existsSync(cdir)) for (const f of fs.readdirSync(cdir)) {
      const t = JSON.parse(fs.readFileSync(path.join(cdir, f), 'utf8'));
      const e = byModel.get(t.model); if (!e) continue;
      t.rep = di * 100 + t.rep; e.raw.push(t);
    }
  });
  const reports = [];
  for (const e of byModel.values()) {
    const items = e.items.map((i) => ({ ...i, files: i.files }));
    const results = mergeSingles(e.raw), an = analyse(items, results, e.layout);
    const rep = { run: runName, date: new Date().toISOString(), model: e.model, mode: 'pool', pooled: e.runs, settings: e.settings,
      calls: { planned: e.planned, sent: e.raw.length, done: e.raw.filter((t) => t.ok).length, errors: [] },
      cost: { run: r4(e.cost), perCall: e.raw.length ? r4(e.raw.reduce((s, t) => s + (t.cost || 0), 0) / e.raw.length) : null, budget: 0, ledgerTotal: r4(readLedger().total), cap: readCap() },
      items, analysis: an };
    rep.settings = { ...e.settings[0], pooled: e.settings };
    if (inPlace) { rep.mode = 'reanalysed'; rep.run = path.basename(runDir); }
    const suffix = inPlace && byModel.size === 1 && fs.existsSync(path.join(runDir, 'report.json')) ? '' : `_${e.model.replace(/[^\w.-]/g, '_')}`;
    fs.writeFileSync(path.join(runDir, `report${suffix}.json`), JSON.stringify(rep, null, 1));
    fs.writeFileSync(path.join(runDir, `report${suffix}.md`), mdReport(rep));
    console.log(`${e.model}: ${e.raw.length} calls pooled from ${e.runs.join(', ')}: accuracy ${an.accuracy}`);
    reports.push(rep);
  }
  if (inPlace && reports.length === 1) return null;
  return writeSelect(reports, inPlace ? path.basename(runDir) : runName, runDir, `${inPlace ? 'Re-analysed' : 'Pooled'} offline from ${dirs.join(', ')}.`);
}

// ---------------------------------------------------------------- main
async function main() {
  const A = parseArgs(process.argv.slice(2));
  const renderDir = A.renders || (A.rerender ? path.join(OUT_BASE, 'renders') : IDX_RENDERS);
  let all = null;
  const idx = () => (all ||= loadIdx(renderDir));

  if (A.reanalyse) { poolRuns([A.reanalyse], null, true); return; }
  if (A.pool) { poolRuns(A.pool.split(','), A.run || `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}_pool`); return; }
  if (A.list) {
    for (const e of idx()) console.log(`${e.key.padEnd(30)} ${e.it.kind.padEnd(8)} ${e.it.grade} rpm ${e.it.rpm}/${e.rr?.modelRpm ?? '-'} ${e.it.lst.padEnd(7)} ${e.it.ex.padEnd(26)} ${findYt(e.it.ref, e.it.vid) ? '' : '(no audio)'} ${e.it.cond}`);
    return;
  }
  if (A.rerender) {
    if (!A.idx) die('--rerender needs --idx');
    const keys = selectIdx(loadIdx(renderDir), A.idx).map((e) => e.key.slice(0, 3)).join(',');
    console.log(`rendering ${keys} -> ${rel(renderDir)} (idx_render.mjs, MemoryMax=2G)`);
    const r = spawnSync('systemd-run', ['--user', '--scope', '-q', '-p', 'MemoryMax=2G', '-p', 'MemorySwapMax=0', process.execPath, IDX_RENDER, IDX_SPEC, renderDir, keys], { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) die('render failed');
    all = null;
  }

  const sel = A.selectModel ? 'select' : A.spectrogram ? 'spec' : 'listen';
  const runName = A.run || `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}${sel === 'select' ? '_select' : sel === 'spec' ? '_spec' : ''}`;
  const runDir = path.join(OUT_BASE, runName), clipDir = path.join(runDir, 'clips');
  fs.mkdirSync(clipDir, { recursive: true });

  // Pairs.
  let pairsRaw = [];
  if (A.idx) pairsRaw.push(...selectIdx(idx(), A.idx).map((e) => idxPair(e, A.clip)));
  if (A.pairs) pairsRaw.push(...loadPairsFile(A.pairs));
  // Control source: --control-src, else the selected pair with the longest real segment, else a default idx point.
  let ctlSrc = null;
  if (A.controlSrc) ctlSrc = idxPair(selectIdx(idx(), A.controlSrc)[0], A.clip);
  else if (pairsRaw.length) ctlSrc = [...pairsRaw].sort((p, q) => ((q.real.seg?.[1] - q.real.seg?.[0]) || 0) - ((p.real.seg?.[1] - p.real.seg?.[0]) || 0))[0];
  else ctlSrc = idxPair(selectIdx(idx(), '21_dr650se')[0], A.clip);
  if (sel === 'select') pairsRaw = [];
  const ctlNames = controlList(A.controls, sel === 'spec' ? 'none' : 'base');
  if (!pairsRaw.length && !ctlNames.length) die('nothing to do: give --idx / --pairs and/or --controls');

  console.log(`ai-listen ${sel}: run ${runName}; ${pairsRaw.length} pair(s); controls [${ctlNames.join(', ')}] from ${ctlSrc.id}`);
  const items = [];
  for (const p of pairsRaw) { try { items.push(prepPair(p, A, clipDir)); } catch (e) { die(e.message); } console.log(`  prepared ${p.id} (${items.at(-1).durS} s, ${items.at(-1).lufs} LUFS)`); }
  if (ctlNames.length) { const c = prepControls(ctlSrc, ctlNames, A, clipDir); items.push(...c); console.log(`  prepared ${c.length} control item(s)`); }

  if (sel === 'spec') {
    const specDir = path.join(runDir, 'spectrograms');
    fs.mkdirSync(specDir, { recursive: true });
    for (const it of items) { it.spectrogram = rel(spectrogram(it, specDir)); console.log(`  ${it.spectrogram}`); }
    fs.writeFileSync(path.join(runDir, 'spectrograms.json'), JSON.stringify(items.map((i) => ({ id: i.id, roles: i.roles, png: i.spectrogram, meta: i.meta, info: i.info })), null, 1));
    console.log(`wrote ${rel(specDir)} (top to bottom = ${items[0]?.roles.join(' / ')}; 0-8 kHz, log magnitude)`);
    return;
  }

  const P = await loadPrices();
  const models = sel === 'select' ? A.selectModel : [A.model || DEFAULT_MODEL];
  const ctlRep = A.controlRepeats ?? (sel === 'select' ? 1 : A.repeats);
  const ledger0 = readLedger(), cap = readCap();
  const plan = models.map((m) => {
    let calls = planCalls(items, A.repeats, ctlRep, A.layout);
    if (A.retryFrom) {
      const prev = JSON.parse(fs.readFileSync(path.join(OUT_BASE, A.retryFrom, 'report.json'), 'utf8'));
      if (!prev.settings.identify || prev.model !== m) die('retry source must be an identification run for the same model');
      const failed = new Set(prev.calls.errors.map(e => e.callId.split('/').slice(1, 3).join('/')));
      calls = calls.filter(c => failed.has(`${c.itemId}/r${c.rep}${c.order}`));
      if (!calls.length) die('no failed orders match this selection');
    }
    calls = calls.slice(0, A.maxCalls);
    let est = 0, ub = 0;
    for (const c of calls) { const b = callBounds(P, m, c.durS * (c.single ? 1 : 2) + (A.layout === 'concat' ? GAP_S : 0), A.maxTokens, ledger0); est += b.est; ub += b.ub; }
    return { model: m, calls, est, ub };
  });
  const estAll = plan.reduce((s, p) => s + p.est, 0), ubAll = plan.reduce((s, p) => s + p.ub, 0);
  console.log(`plan: ${plan.map((p) => `${p.model}: ${p.calls.length} calls, est ${usd(p.est)} (worst case ${usd(p.ub)})`).join('; ')}`);
  console.log(`money: run budget ${usd(A.budget)}; ledger so far ${usd(ledger0.total)} of cap ${usd(cap)} (${CAP_FILE})`);
  if (A.dryRun) {
    for (const p of plan) for (const c of p.calls) console.log(`  DRY ${p.model} ${c.itemId} r${c.rep} ${c.order}: A=${c.roleA} ${rel(c.fileA)}${c.fileB ? ` | B=${c.roleB} ${rel(c.fileB)}` : ' (pointwise)'} | ${c.durS} s${c.single ? '' : ' each'}`);
    console.log(`dry run: ${plan.reduce((s, p) => s + p.calls.length, 0)} calls, estimated ${usd(estAll)}, worst case ${usd(ubAll)}; nothing sent. Clips in ${rel(clipDir)}`);
    return;
  }
  if (estAll > A.budget && !A.partial) die(`estimated ${usd(estAll)} exceeds --budget ${usd(A.budget)}; raise --budget, lower --repeats, or pass --partial to run until the budget stops it`);
  if (ledger0.total + estAll > cap && !A.partial) die(`estimated ${usd(estAll)} would push the ledger (${usd(ledger0.total)}) over the cap ${usd(cap)}`);

  const reports = [];
  for (const p of plan) {
    console.log(`\n== ${p.model}: ${p.calls.length} calls`);
    const budgetLeft = A.budget - reports.reduce((s, r) => s + r.cost.run, 0);
    const ex = await execute(p.calls, p.model, { ...A, budget: budgetLeft }, runName, runDir, P);
    const an = analyse(items, ex.results, A.layout);
    const okN = ex.raw.filter((t) => t.ok).length;
    const rep = { run: runName, date: new Date().toISOString(), model: p.model, mode: sel,
      settings: { layout: A.layout, detect: !!A.detect, identify: !!A.identify, ctlStrength: A.ctlStrength, hp: A.hp, lufs: A.lufs, clip: A.clip, repeats: A.repeats, controlRepeats: ctlRep, maxTokens: A.maxTokens, schema: !A.noSchema },
      calls: { planned: p.calls.length, sent: ex.raw.length, done: okN, errors: ex.results.filter((t) => !t.ok).map((t) => ({ callId: t.callId, error: t.error, finish: t.finish })) },
      stopped: ex.stopped, cost: { run: r4(ex.runSpent), perCall: ex.raw.length ? r4(ex.runSpent / ex.raw.length) : null, budget: A.budget, ledgerTotal: r4(readLedger().total), cap: ex.cap },
      items: items.map((i) => ({ kind: i.kind, id: i.id, control: i.control, roles: i.roles, durS: i.durS, lufs: i.lufs, meta: i.meta, info: i.info, src: i.src, files: Object.fromEntries(Object.entries(i.files).map(([k, v]) => [k, rel(v)])) })),
      analysis: an, prompt: A.identify ? IDENTIFY_PROMPT : A.detect ? DETECT_PROMPT : promptText(A.layout) };
    const suffix = sel === 'select' ? `_${p.model.replace(/[^\w.-]/g, '_')}` : '';
    fs.writeFileSync(path.join(runDir, `report${suffix}.json`), JSON.stringify(rep, null, 1));
    fs.writeFileSync(path.join(runDir, `report${suffix}.md`), mdReport(rep));
    const outcome = A.identify ? `${ex.raw.filter(t => t.ok && pickRole(t) === 'real').length}/${okN} correct` : `accuracy ${an.accuracy}`;
    console.log(`-> ${rel(path.join(runDir, `report${suffix}.md`))}: ${outcome}, cost ${usd(ex.runSpent)}${ex.stopped ? `, STOPPED: ${ex.stopped}` : ''}`);
    reports.push(rep);
    if (ex.stopped) break;
  }

  if (sel === 'select') writeSelect(reports, runName, runDir);
  const tot = reports.reduce((s, r) => s + r.cost.run, 0);
  console.log(`done: ${usd(tot)} this run; ledger ${usd(readLedger().total)} of cap ${usd(cap)}`);
}

main().catch((e) => { console.error('ai-listen: ' + (process.env.AI_LISTEN_DEBUG ? (e && e.stack) : (e && e.message)) || e); process.exit(1); });
