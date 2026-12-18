// Diagnostic: re-render matched follow-mode points of idx_spec.json with a slow rpm wobble on the target
// (rpm * (1 + A sin(2 pi 0.4 t) + A/2 sin(2 pi 1.3 t))), to see whether the model's prominent tones (ECMA-418-1 TNR)
// at steady revs come from the dead-steady rpm of the test harness or from the sound itself.
//   node research/sounds/scripts/psy/psy_wobble_probe.mjs <outDir> <amp e.g. 0.007> <key-prefix,...>
import fs from 'node:fs';
import path from 'node:path';
import { createEngine } from '../../../../src/audio/physical/multicyl.js';
import { compileConfig } from '../../../../src/audio/physical/config.js';
import { SPECS } from '../../../../src/data/specs.js';

const [outDir, ampS, keys] = process.argv.slice(2);
const A = +ampS, FS = 48000, B = 128;
const spec = JSON.parse(fs.readFileSync('research/sounds/scripts/yt/idx/idx_spec.json', 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const res = {};
spec.items.forEach((it, i) => {
  const key = `${String(i).padStart(2, '0')}_${it.model}_${it.vid}`;
  if (!keys.split(',').some((p) => key.startsWith(p))) return;
  if (it.kind === 'idle') return;
  const cfg = compileConfig(it.model, SPECS[it.model], { exhaust: it.ex, listener: it.lst });
  const m = createEngine(FS, 7, cfg); m.configure(cfg); if (m.setQuality) m.setQuality('high');
  m.setMode('follow'); m.w = it.rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const thr = it.kind === 'wot' ? 1 : (it.thr ?? (it.kind === 'fastidle' ? 0.08 : 0.4));
  const load = it.kind === 'wot' ? 1 : (it.load ?? (it.kind === 'fastidle' ? 0.05 : 0.4));
  const gear = it.kind === 'held' || it.kind === 'fastidle' ? 0 : (it.gear ?? 4), spd = it.kind === 'held' || it.kind === 'fastidle' ? 0 : (it.spd ?? 20);
  const pre = 2, len = Math.min(8, Math.max(3, it.a1 - it.a0)), N = Math.round((pre + len) * FS);
  const L = new Float32Array(N), R = new Float32Array(N);
  for (let s = 0; s < N; s += B) {
    const t = s / FS, r = it.rpm * (1 + A * Math.sin(2 * Math.PI * 0.4 * t) + 0.5 * A * Math.sin(2 * Math.PI * 1.3 * t));
    m.setControls(r, thr, load, gear, 1, spd, 1, 0); m.render(L, R, s, Math.min(B, N - s));
  }
  const x = new Float32Array(N); for (let k = 0; k < N; k++) x[k] = 0.5 * (L[k] + R[k]);
  const file = path.join(outDir, `${key}_w${ampS}.wav`), b = Buffer.alloc(44 + N * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(3, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(FS, 24); b.writeUInt32LE(FS * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(32, 34);
  b.write('data', 36); b.writeUInt32LE(N * 4, 40); for (let k = 0; k < N; k++) b.writeFloatLE(x[k], 44 + k * 4);
  fs.writeFileSync(file, b); res[key] = { file, pre, len, amp: A }; console.log(key, file);
});
fs.writeFileSync(path.join(outDir, `probe_w${ampS}.json`), JSON.stringify(res, null, 1));
