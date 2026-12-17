// Objective comparison of the PHYSICAL engine model against analysed real recordings.
//   PY=<python with numpy+scipy+matplotlib> node tools/engine-lab.compare.mjs [--out <dir>] [--bikes a,b] [--ex stock|all]
//        [--listeners exhaust,rear] [--json <file>]
// Renders a steady warm idle (free crank, 8 s) per bike / exhaust / listener with model.js, runs the SAME
// analyser that produced research/sounds/analysis/* (research/sounds/scripts/analyse_recording.py, isolated
// mode `-I`, reading only the WAVs this script writes) on the 2.5–7.5 s segment and prints the metrics next to
// the calibration targets taken from the clean close idle recordings (relation A/B, research/sounds/RECORDINGS.md):
//   robust period jitter (MAD-based SD) 1.4–4.3 %, median local (cycle-to-cycle) jitter 0.6–2.7 %, shimmer 3.5–12 %, strongest firing harmonic k = 4–9,
//   NHR < 500 Hz −12…−3 dB, 0.5–2 kHz +4…+19 dB, 2–8 kHz +12…+19 dB, HF-envelope duty50 0.05–0.20,
//   centroid of close exhaust mics 110–270 Hz (distance dependent — only used for the 'exhaust' listener).
// Exit code 0 always (this is a report, not a gate); scoring per metric: in range = ok, else distance in "range widths".
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PhysicalEngine } from '../src/audio/physical/model.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';
import { writeWav, SAMPLE_EXHAUSTS, BIKES } from './engine-lab-render.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = { out: path.join(process.env.TMPDIR || '/tmp', 'engine-lab-compare'), bikes: BIKES.join(','), ex: 'stock', listeners: 'exhaust,rear', json: '' };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
const PY = process.env.PY || 'python3';
const ANALYSER = path.join(root, 'research/sounds/scripts/analyse_recording.py');

export const TARGETS = {
  jitterPct: [1.4, 4.3], jitterLocalPct: [0.6, 2.7], shimmerPct: [3.5, 12],
  peakHarmonic: [4, 9], nhrLt500: [-12, -3], nhr500_2k: [4, 19], nhr2k_8k: [12, 19], duty50: [0.05, 0.2],
  centroidExhaustMic: [110, 270],
};

function renderIdle(bike, ex, listener, seed = 11, dur = 8) {
  const cfg = compileConfig(bike, SPECS[bike], { exhaust: ex, listener });
  const m = new PhysicalEngine(48000, seed);
  m.configure(cfg); m.setMode('free');
  m.w = cfg.engine.idle * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const N = 48000 * dur, L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i += 128) { m.setControls(0, 0, 0, 0, 1, 0, 1, 0); m.render(L, R, i, Math.min(128, N - i)); }
  // the analyser works on the waveform shape, not on absolute level: normalise to −6 dBFS peak for the 16-bit file
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.5 / Math.max(pk, 1e-9); for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
  return { L, R, cfg, model: m };
}

function analyse(wav, label) {
  const oj = wav.replace(/\.wav$/, '.json'), op = wav.replace(/\.wav$/, '.png');
  const r = spawnSync(PY, ['-I', ANALYSER, wav, oj, op, '--label', label, '--seg', '2.5:7.5:idle'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`analyser failed (${PY}): ${r.stderr.slice(-800)}`);
  const d = JSON.parse(fs.readFileSync(oj, 'utf8'));
  return d.segments[0];
}

function metrics(s) {
  const h = s.harmonicsSync_dB || [];
  let kmax = 1; for (let k = 0; k < h.length; k++) if (h[k] > h[kmax - 1]) kmax = k + 1;
  return {
    f0: s.f0Hz, rpm: s.rpmIf4StrokeSingle,
    jitterPct: s.jitterRobustPct, jitterLocalPct: s.jitterLocalMedianPct, jitterSdPct: s.jitterPct, shimmerPct: s.shimmerPct,
    peakHarmonic: kmax, h1_8: h.slice(0, 8).map((v) => Math.round(v)),
    nhrLt500: s.nhr_dB && s.nhr_dB.lt500, nhr500_2k: s.nhr_dB && s.nhr_dB['500_2k'], nhr2k_8k: s.nhr_dB && s.nhr_dB['2k_8k'],
    duty50: s.pulse && s.pulse.envDuty50, centroid: s.spectralCentroidHz, octave: s.octaveCheck && s.octaveCheck.verdict,
  };
}

const score = (k, v) => {
  const t = TARGETS[k]; if (!t || v == null) return null;
  if (v >= t[0] && v <= t[1]) return 0;
  return +((v < t[0] ? t[0] - v : v - t[1]) / (t[1] - t[0])).toFixed(2);
};

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  fs.mkdirSync(opt.out, { recursive: true });
  const rows = [];
  for (const bike of opt.bikes.split(',')) {
    const exs = opt.ex === 'stock' ? [`${bike}-stock`] : opt.ex === 'all' ? SAMPLE_EXHAUSTS[bike].concat(`${bike}-straight`) : opt.ex.split(',');
    for (const ex of exs) for (const li of opt.listeners.split(',')) {
      const r = renderIdle(bike, ex, li);
      const wav = path.join(opt.out, `${bike}_${ex}_${li}_idle.wav`);
      writeWav(wav, r.L, r.R, 48000);
      const m = metrics(analyse(wav, `${bike}/${ex}/${li}`));
      const sc = {};
      for (const k of ['jitterPct', 'jitterLocalPct', 'shimmerPct', 'peakHarmonic', 'nhrLt500', 'nhr500_2k', 'nhr2k_8k', 'duty50']) sc[k] = score(k, m[k]);
      if (li === 'exhaust') sc.centroid = score('centroidExhaustMic', m.centroid);
      const bad = Object.entries(sc).filter(([, v]) => v).map(([k, v]) => `${k}+${v}`);
      rows.push({ bike, ex, listener: li, ...m, misfires: r.model.stats.misfire, score: sc });
      console.log(`${bike.padEnd(8)} ${ex.padEnd(30)} ${li.padEnd(8)} f0 ${m.f0.toFixed(2)} (${m.rpm} rpm) jit ${m.jitterPct}/${m.jitterLocalPct} % shim ${m.shimmerPct} % kmax ${m.peakHarmonic} H ${m.h1_8.join(',')} NHR ${m.nhrLt500}/${m.nhr500_2k}/${m.nhr2k_8k} duty ${m.duty50} cen ${m.centroid} ${m.octave || ''}  ${bad.length ? 'OUT: ' + bad.join(' ') : 'all in range'}`);
    }
  }
  const out = opt.json || path.join(opt.out, 'compare.json');
  fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), targets: TARGETS, rows }, null, 1));
  const n = rows.length, inr = rows.reduce((s, r) => s + Object.values(r.score).filter((v) => v === 0).length, 0), tot = rows.reduce((s, r) => s + Object.values(r.score).filter((v) => v != null).length, 0);
  console.log(`\n${inr}/${tot} metrics in the real-recording range over ${n} renders → ${out}`);
}
