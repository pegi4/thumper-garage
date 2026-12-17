// Render the physical model (src/audio/physical, read-only) at the operating points of idx_spec.json.
//   node research/sounds/scripts/yt/idx/idx_render.mjs <spec.json> <outDir> [filter-substring]
// Writes <outDir>/<i>_<model>_<vid>.wav (32-bit float mono = (L+R)/2, no gain, no limiter) and <outDir>/renders.json
// (window to analyse, measured model rpm). Same control layout as tools/engine-lab-render.mjs renderScenario().
import fs from 'node:fs';
import path from 'node:path';
import { createEngine } from '../../../../../src/audio/physical/multicyl.js';
import { compileConfig } from '../../../../../src/audio/physical/config.js';
import { SPECS } from '../../../../../src/data/specs.js';

const [specFile, outDir, filt] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const FS = 48000, B = 128;
const outIdx = path.join(outDir, 'renders.json');
const results = fs.existsSync(outIdx) ? JSON.parse(fs.readFileSync(outIdx, 'utf8')) : {};

function scen(it, eng) {
  const len = Math.min(8, Math.max(3, it.a1 - it.a0));
  const R = it.rpm;
  if (it.kind === 'idle') return { pre: 3, len, mode: 'free', w0: eng.idle, ctl: () => [0, 0, 0, 0, 1, 0, 1, 0] };
  if (it.kind === 'fastidle') return { pre: 2, len, mode: 'follow', w0: R, ctl: () => [R, 0.08, 0.05, 0, 1, 0, 1, 0] };
  if (it.kind === 'held') return { pre: 2, len, mode: 'follow', w0: R, ctl: () => [R, it.thr ?? 0.3, it.load ?? 0.1, 0, 1, 0, 1, 0] };
  if (it.kind === 'cruise') return { pre: 2, len, mode: 'follow', w0: R, ctl: () => [R, it.thr ?? 0.4, it.load ?? 0.4, it.gear ?? 4, 1, it.spd ?? 20, 1, 0] };
  if (it.kind === 'wot') return { pre: 2, len, mode: 'follow', w0: R, ctl: () => [R, 1, 1, it.gear ?? 4, 1, it.spd ?? 20, 1, 0] };
  throw new Error('kind ' + it.kind);
}

function wavF32(file, x, sr) {
  const N = x.length, b = Buffer.alloc(44 + N * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(3, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(32, 34);
  b.write('data', 36); b.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) b.writeFloatLE(x[i], 44 + i * 4);
  fs.writeFileSync(file, b);
}

spec.items.forEach((it, i) => {
  const key = `${String(i).padStart(2, '0')}_${it.model}_${it.vid}`;
  if (filt && !filt.split(",").some((p) => key.startsWith(p))) return;
  const t0 = Date.now();
  try {
    const cfg = compileConfig(it.model, SPECS[it.model], { exhaust: it.ex, listener: it.lst });
    const m = createEngine(FS, 7, cfg); m.configure(cfg);
    if (m.setQuality) m.setQuality('high');
    const sc = scen(it, cfg.engine);
    m.setMode(sc.mode);
    m.w = sc.w0 * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
    const N = Math.round((sc.pre + sc.len) * FS), L = new Float32Array(N), Rr = new Float32Array(N);
    let wS = 0, wN = 0;
    for (let s = 0; s < N; s += B) {
      const n = Math.min(B, N - s), c = sc.ctl(s / FS);
      m.setControls(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]);
      if (sc.mode === 'free') m.c.loadTorque = 0;
      m.render(L, Rr, s, n);
      if (s / FS >= sc.pre) { wS += m.w; wN++; }
    }
    const x = new Float32Array(N); for (let k = 0; k < N; k++) x[k] = 0.5 * (L[k] + Rr[k]);
    const file = path.join(outDir, key + '.wav'); wavF32(file, x, FS);
    const st = m.stats || {};
    results[key] = { idx: i, model: it.model, vid: it.vid, ex: it.ex, lst: it.lst, kind: it.kind, mode: sc.mode, file, a0: sc.pre, a1: sc.pre + sc.len,
      targetRpm: it.rpm, modelRpm: Math.round(wS / Math.max(1, wN) * 30 / Math.PI), engIdle: cfg.engine.idle, nan: st.nan || 0, misfires: st.misfire || 0, ms: Date.now() - t0 };
    console.log(key, sc.mode, 'rpm', results[key].modelRpm, 'ms', results[key].ms);
  } catch (e) {
    results[key] = { idx: i, model: it.model, vid: it.vid, error: String(e && e.stack || e).slice(0, 400) };
    console.log(key, 'ERROR', e.message);
  }
  fs.writeFileSync(outIdx, JSON.stringify(results, null, 1));
});
