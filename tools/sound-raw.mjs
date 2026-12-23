// The real engine worklet processor on a Node host: 128-frame quanta, k-rate parameters set once per video frame and
// port messages at the block they would arrive. Deterministic for (stream, seed, fps), so an event found here is
// reproducible without a browser:
//   node tools/sound-raw.mjs fz6 [seed 12648430] [fps 60]    lists the steps, sparks and one-sample glitches of a session
// renderRaw(stream, { seed, fps, listener, exhaust }) → { L, R, fs, log }.
import { compileConfig } from '../src/audio/physical/config.js';
import { SPECS } from '../src/data/specs.js';
import { buildExhaust } from '../src/audio/exhausts.js';

let Processor = null;
async function host(fs) {
  globalThis.sampleRate = fs; globalThis.currentFrame = 0; globalThis.currentTime = 0;
  globalThis.AudioWorkletProcessor ??= class { port = { postMessage() {} }; };
  globalThis.registerProcessor ??= (name, C) => { if (name === 'thumper-physical') Processor = C; };
  const m = await import('../src/audio/physical/engine.worklet.js');
  return m.PARAM_NAMES;
}
export const CAM = { chase: 'rear', helmet: 'rider', trackside: 'side', orbit: 'side' };

export async function renderRaw(st, { seed = 0xC0FFEE, fps = 60, fs = 48000, listener = 'rear', quality = 'high', t1 = st.dur, onBlock = null } = {}) {
  const names = await host(fs), specs = SPECS[st.bike];
  const cfg = compileConfig(st.bike, specs, { listener });
  const proc = new Processor({ processorOptions: { cfg, mode: 'follow', viz: false, seed, quality } });
  const params = Object.fromEntries(names.map((n) => [n, new Float32Array([n === 'clutch' ? 1 : 0])]));
  const n = Math.ceil(t1 * fs / 128) * 128, L = new Float32Array(n), R = new Float32Array(n), log = [];
  const send = (data) => proc.port.onmessage({ data });
  let ei = 0, last = -1;
  for (let i = 0; i < n; i += 128) {
    const t = i / fs;
    globalThis.currentFrame = i; globalThis.currentTime = t;
    const fi = Math.min(st.frames.length - 1, Math.floor(Math.floor(t * fps + 1e-6) / fps * 60 + 1e-6));
    if (fi !== last) {
      last = fi;
      const f = st.frames[fi];
      while (ei < st.events.length && st.events[ei].t <= f.t + 1e-6) {
        const ev = st.events[ei++];
        if (ev.type === 'start') send({ type: 'start', kind: ev.kind });
        else if (ev.type === 'stop') send({ type: 'stop' });
        else if (ev.type === 'exhaust') send({ type: 'exhaust', ex: buildExhaust(cfg.engine, ev.id, {}), instant: !!ev.instant });
        else if (ev.type === 'cam') send({ type: 'listener', name: CAM[ev.mode] });
        else if (ev.type === 'sfx' && ev.name !== 'shift' && ev.name !== 'neutral') send({ type: 'sfx', name: ev.name, strength: ev.strength });
      }
      const v = [f.rpm, f.throttleEff, f.load, f.gear, f.clutch, f.speed, f.running ? 1 : 0, f.limiterDuty ?? (f.limiter ? 1 : 0), 0, 0];
      names.forEach((nm, k) => { params[nm][0] = Math.max(nm === 'load' ? -1 : 0, v[k] || 0); });
    }
    const a = L.subarray(i, i + 128), b = R.subarray(i, i + 128);
    proc.process([], [[a, b]], params);
    onBlock?.(proc, t);
  }
  return { L, R, fs, log, eng: proc.eng };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [bike = 'fz6', seed = '12648430', fps = '60'] = process.argv.slice(2);
  const { recordSession } = await import('./sound-stream.mjs'), { glitches } = await import('./sound-events.mjs');
  const { steps, sparksNP, mono } = await import('./artifact-detect.mjs');
  const st = recordSession(bike), r = await renderRaw(st, { seed: +seed, fps: +fps }), x = mono(r.L, r.R);
  const f = (t) => st.frames[Math.min(st.frames.length - 1, Math.round(t * 60))];
  const list = [...steps(x, r.fs).map((e) => ['step', e.t, e.ratio, e.dbFS]), ...sparksNP(x, r.fs, (t) => f(t).rpm, { thrDb: 12 }).map((e) => ['spark', e.t, e.re, e.dbFS]), ...glitches(r.L, r.fs).map((e) => ['glitch', e.t, e.ratio, e.dbFS])];
  console.log(`${bike} seed ${seed} ${fps} fps: ${list.length} events`);
  for (const [k, t, a, d] of list) console.log(`  ${t.toFixed(4)} s ${k.padEnd(6)} ${a} ${d} dBFS ${f(t).phase} ${Math.round(f(t).rpm)} rpm`);
}
