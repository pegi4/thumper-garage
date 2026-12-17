// Fast offline render of the thumper synth core in Node (no browser, no WebAudio master chain).
// Development / regression tool. The authoritative test is tools/audio-test.mjs (real Chrome).
//   node tools/audio-render.mjs [--out DIR (default: $TMPDIR/thumper-audio)] [--png] [--bikes xr650r,xt600] [--scen idle,rev]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ThumperSynth } from '../src/audio/thumper.worklet.js';
import { buildVoice, VOICE_IDS } from '../src/audio/voices.js';
import { makeScenario, SCENARIO_NAMES } from './audio-scenarios.js';
import { writeWav, analyze, spectrogramPng } from './audio-analyze.mjs';

const args = process.argv.slice(2);
const opt = { out: path.join(os.tmpdir(), 'thumper-audio'), bikes: VOICE_IDS.join(','), scen: SCENARIO_NAMES.join(','), png: false, sr: 44100 };
for (let i = 0; i < args.length; i++) { const a = args[i].replace(/^--/, ''); if (a === 'png') opt.png = true; else opt[a] = args[++i]; }
fs.mkdirSync(opt.out, { recursive: true });

let SPECS = {};
try { SPECS = (await import('../src/data/specs.js')).SPECS || {}; } catch (e) { console.log('(specs.js not available:', e.message.split('\n')[0], ')'); }

let EngineSim = null;
try { ({ EngineSim } = await import('../src/sim/engine-sim.js')); } catch { /* LiteEngine only */ }

export function renderScenario(bike, name, sr = 44100, { lite = false } = {}) {
  const voice = buildVoice(bike, SPECS[bike]);
  const synth = new ThumperSynth(sr, 0xC0FFEE);
  synth.applyVoice(voice);
  const scen = makeScenario(name, voice, lite ? {} : { EngineSim, specs: SPECS[bike] });
  const n = Math.round(scen.dur * sr), L = new Float32Array(n), R = new Float32Array(n);
  const api = {
    update: (s) => synth.setParams(s.rpm, s.throttle, s.load, s.gear, s.clutch, s.speed, s.running, s.limiter),
    playStart: (kind) => synth.event({ type: 'start', kind }),
    playStop: () => synth.event({ type: 'stop' }),
    sfx: (name, strength = 1) => synth.event({ type: 'sfx', name, strength }),
  };
  const fps = 60, frame = Math.round(sr / fps);
  let t = 0;
  for (let i = 0; i < n; i += frame) {
    scen.frame(t, frame / sr, api);
    synth.render(L, R, i, Math.min(frame, n - i));
    t += frame / sr;
  }
  return { L, R, scen, voice };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const bike of opt.bikes.split(',')) {
    for (const name of opt.scen.split(',')) {
      const t0 = performance.now();
      const { L, R, scen } = renderScenario(bike, name, +opt.sr);
      const ms = performance.now() - t0;
      writeWav(path.join(opt.out, `${bike}_${name}.wav`), L, R, +opt.sr);
      if (opt.png) {
        const mono = new Float32Array(L.length); for (let i = 0; i < L.length; i++) mono[i] = 0.5 * (L[i] + R[i]);
        spectrogramPng(path.join(opt.out, `${bike}_${name}.png`), mono, +opt.sr);
      }
      const res = analyze(name, L, R, +opt.sr, scen);
      console.log(bike, JSON.stringify(res), `rt=${(scen.dur * 1000 / ms).toFixed(1)}x`);
    }
  }
}
