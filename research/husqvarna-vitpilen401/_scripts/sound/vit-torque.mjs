// WOT brake torque / power of the Vitpilen model vs OEM peaks and the digitised dyno shapes (rear wheel, scaled to the OEM
// peak torque: the two magazine dynos read 4 % (Gen 1) and 20 % (Gen 2) under the OEM crank figures).
//   node vit-torque.mjs [vit401g1|vit401g2] [exhaust] [overrides.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../../../src/audio/physical/multicyl.js';
import { compileConfig } from '../../../../src/audio/physical/config.js';
const here = path.dirname(fileURLToPath(import.meta.url));
const SE = JSON.parse(fs.readFileSync(path.join(here, '../../sound-exhaust.json'), 'utf8'));
const deepMerge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; };
export function dynoShape(bike) {
  const g = SE.engine[bike === 'vit401g1' ? 'gen1_2018_2023' : 'gen2_2024_on'];
  let rows;
  if (g.torqueCurve) rows = g.torqueCurve.v.slice(1).map((r) => [r[0], r[2]]);
  else rows = g.powerCurve.v.slice(1).map((r) => [r[0], r[2] * 1000 / (r[0] * Math.PI / 30)]);
  const pk = Math.max(...rows.map((r) => r[1])), oem = (g.power.v || g.power).torque_Nm;
  return rows.map(([rpm, t]) => [rpm, +(t * oem / pk).toFixed(1)]);
}
export function wot(bike, ex, rpm, over = null, seed = 3) {
  const cfg = compileConfig(bike, null, { exhaust: ex });
  if (over && over.engine) deepMerge(cfg.engine, over.engine);
  const m = createEngine(48000, seed, cfg); m.configure(cfg); m.setMode('follow');
  m.cycleLog = [];
  m.w = rpm * Math.PI / 30; m.primeCylinder(); m.event({ type: 'warm', value: 1 });
  const L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < 1.4 * 48000 / 128; i++) { m.setControls(rpm, 1, 1, 3, 1, 20, 1, 0); m.render(L, R, 0, 128); }
  const cyc = m.cycleLog.filter((c) => c.t > 0.7);
  const tq = cyc.reduce((s, c) => s + c.torque, 0) / cyc.length;
  const ve = cyc[0] && cyc[0].ve != null ? cyc.reduce((s, c) => s + c.ve, 0) / cyc.length : null;
  return { rpm, torque: +tq.toFixed(1), kW: +(tq * rpm * Math.PI / 30 / 1000).toFixed(1), ve: ve != null ? +ve.toFixed(2) : null };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const bike = process.argv[2] || 'vit401g1', ex = process.argv[3] || `${bike}-stock`;
  const over = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')) : null;
  const shape = dynoShape(bike);
  const at = (r) => { for (let i = 1; i < shape.length; i++) if (r <= shape[i][0]) { const f = (r - shape[i - 1][0]) / (shape[i][0] - shape[i - 1][0]); return shape[i - 1][1] + f * (shape[i][1] - shape[i - 1][1]); } return shape[shape.length - 1][1]; };
  const rows = [];
  for (const rpm of [3000, 4000, 5000, 6000, 7000, 8000, 8500, 9000, 9500, 10000]) {
    const r = wot(bike, ex, rpm, over); const t = at(rpm);
    rows.push({ ...r, target: +t.toFixed(1), ratio: +(r.torque / t).toFixed(2) });
  }
  const pk = rows.reduce((a, b) => (b.torque > a.torque ? b : a)), pp = rows.reduce((a, b) => (b.kW > a.kW ? b : a));
  console.log(`${bike} ${ex}: ` + rows.map((r) => `${r.rpm}:${r.torque}/${r.target}`).join(' '));
  const rms = Math.sqrt(rows.reduce((s, r) => s + (r.torque - r.target) ** 2, 0) / rows.length);
  console.log(`   peak ${pk.torque} Nm @${pk.rpm}, ${pp.kW} kW @${pp.rpm}; shape RMS err ${rms.toFixed(2)} Nm; VE ${rows.map((r) => r.ve).join(' ')}`);
  console.log(JSON.stringify({ bike, ex, rows, rms }));
}
