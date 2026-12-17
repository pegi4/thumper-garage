// Random + local search of the EST valve timing / intake runner (inside their ± ranges) against the dyno torque SHAPE
// scaled to the OEM peak (vit-torque.mjs). node vit-timing-search.mjs <bike> <n> [seed]
import { compileConfig } from '../../../../src/audio/physical/config.js';
import { createEngine } from '../../../../src/audio/physical/multicyl.js';
import { dynoShape } from './vit-torque.mjs';
const bike = process.argv[2] || 'vit401g1', N = +(process.argv[3] || 40);
let s = +(process.argv[4] || 1); const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const shape = dynoShape(bike), lo = bike === 'vit401g1' ? 2750 : 5500;
const at = (r) => { for (let i = 1; i < shape.length; i++) if (r <= shape[i][0]) { const f = (r - shape[i - 1][0]) / (shape[i][0] - shape[i - 1][0]); return shape[i - 1][1] + f * (shape[i][1] - shape[i - 1][1]); } return shape[shape.length - 1][1]; };
const RPMS = bike === 'vit401g1' ? [3000, 4500, 6000, 7000, 8000, 9000, 10000] : [5500, 6500, 7000, 8000, 9000, 10000];
function wotP(p, rpm) {
  const cfg = compileConfig(bike, null, {});
  Object.assign(cfg.engine.timing, { ivo: p.ivo, ivc: p.ivc, evo: p.evo, evc: p.evc });
  cfg.engine.valves.liftIn = p.liftIn; cfg.engine.valves.liftEx = p.liftEx;
  for (const b of cfg.intake.branches) for (const sg of b.segs) if (sg.role === 'runner') sg.L = p.runL;
  const m = createEngine(48000, 3, cfg); m.configure(cfg); m.setMode('follow'); m.cycleLog = [];
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < 1.1 * 48000 / 128; i++) { m.setControls(rpm, 1, 1, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
  const cyc = m.cycleLog.filter((c) => c.t > 0.55);
  return cyc.reduce((a, c) => a + c.torque, 0) / cyc.length;
}
function score(p) {
  const t = RPMS.map((r) => wotP(p, r)), tg = RPMS.map(at);
  // shape error after scaling to the target mean (the model's VE ceiling is a level offset, not a shape error) + level term
  const k = tg.reduce((a, b) => a + b, 0) / t.reduce((a, b) => a + b, 0);
  const shapeE = Math.sqrt(t.reduce((a, v, i) => a + (v * k - tg[i]) ** 2, 0) / t.length);
  return { e: shapeE + 0.3 * Math.abs(1 - 1 / k) * 37, t: t.map((v) => +v.toFixed(1)), k: +k.toFixed(3) };
}
// start from the engine def as it is now (timing / lifts / runner length)
const c0 = compileConfig(bike, null, {}), t0 = c0.engine.timing, v0 = c0.engine.valves;
const r0 = c0.intake.branches.flatMap((b) => b.segs).find((g) => g.role === 'runner');
const base = { ivo: t0.ivo, ivc: t0.ivc, evo: t0.evo, evc: t0.evc, liftIn: v0.liftIn, liftEx: v0.liftEx, runL: r0 ? +r0.L.toFixed(3) : 0.11 };
const R = { ivo: [5, 25], ivc: [40, 60], evo: [40, 60], evc: [5, 25], liftIn: [8, 10], liftEx: [7, 9], runL: [0.08, 0.20] };
let best = { p: base, ...score(base) };
console.log('base', JSON.stringify(best));
for (let i = 0; i < N; i++) {
  const local = i > N / 2;
  const p = {};
  for (const [k, [a, b]] of Object.entries(R)) {
    const v = local ? best.p[k] + (rnd() - 0.5) * 0.3 * (b - a) : a + rnd() * (b - a);
    p[k] = Math.min(b, Math.max(a, k.startsWith('lift') ? +v.toFixed(1) : k === 'runL' ? +v.toFixed(3) : Math.round(v)));
  }
  const r = score(p);
  if (r.e < best.e) { best = { p, ...r }; console.log(i, JSON.stringify(best)); }
}
console.log('target', RPMS.map((r) => +at(r).toFixed(1)).join(' '));
console.log('BEST', JSON.stringify(best));
