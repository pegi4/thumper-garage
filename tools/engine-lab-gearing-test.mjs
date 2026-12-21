// Node regression test for Engine Lab gearing / road load (no browser, no audio).
//   node tools/engine-lab-gearing-test.mjs
import assert from 'node:assert/strict';
import { compileConfig } from '../src/audio/physical/config.js';
import { gearRange, clampGear, computeRoadLoad } from './engine-lab-gearing.mjs';

const eng = (bike) => compileConfig(bike, null).engine;
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('ok', msg); };

// gear ranges from the actual engine definitions
const apn = eng('tomos_apn6'), d7 = eng('tomos_d7'), a35 = eng('tomos_a35'), xr = eng('xr650l');
const ga = gearRange(apn), gd = gearRange(d7), g35 = gearRange(a35), gx = gearRange(xr);
ok(!ga.auto && ga.max === 4 && apn.ratios.length === 4, 'APN 6 is 4-speed manual (no fake 5th)');
ok(!gd.auto && gd.max === 7 && d7.ratios.length === 7, 'D7 is 7-speed manual');
ok(g35.auto && g35.max === 1 && g35.label(0) === 'N' && g35.label(1) === 'D', 'A35 automatic offers N and D only');
ok(!gx.auto && gx.max === xr.ratios.length, 'big single keeps its own ratio count');
ok(ga.label(0) === 'N' && ga.label(1) === '1' && ga.label(4) === '4', 'manual labels are N / gear number');
ok(clampGear(apn, 6) === 4 && clampGear(d7, 0) === 0 && clampGear(a35, 5) === 1 && clampGear(d7, -2) === 0, 'gear clamping preserves N and limits per bike');

// APN 6 manual road load uses drive block: mass 130, rollout 1.79, CdA 0.45, Crr 0.018, eta 0.9
const rpm = 5000, w = rpm * Math.PI / 30, extra = 0.25;
const R1 = apn.primaryRatio * apn.ratios[0] * (apn.finalDrive.rear / apn.finalDrive.front);
const rw = 1.79 / (2 * Math.PI), m = 130;
const v1 = w * rw / R1;
const F1 = 0.018 * m * 9.81 + 0.5 * 1.2 * 0.45 * v1 * v1 + extra * m * 9.81 * 0.18;
const rl = computeRoadLoad(apn, { gear: 1, extra, w });
ok(Math.abs(rl.v - v1) < 1e-12 && Math.abs(rl.T - F1 * rw / (R1 * 0.9)) < 1e-9, 'APN 6 road load uses drive mass/rollout/CdA/Crr/eta');
ok(Math.abs(rl.J - (m * rw * rw + 1.2) / (R1 * R1)) < 1e-12, 'APN 6 reflected inertia uses drive mass and rollout wheel');

// neutral is truly unloaded and at zero road speed
for (const [name, e] of [['APN', apn], ['D7', d7], ['A35', a35], ['XR', xr]]) {
  const z = computeRoadLoad(e, { gear: 0, extra: 1, w, autoSpeedKmh: 45 });
  ok(z.T === 0 && z.J === 0 && z.v === 0 && z.clutch === 1, `${name} neutral has no load/inertia/speed`);
}

// top speed in 4th on the APN 6 at redline is in the TN-APN6 48 km/h ballpark
const v4 = computeRoadLoad(apn, { gear: 4, w: 6500 * Math.PI / 30 }).v * 3.6;
ok(v4 > 46 && v4 < 51, `APN 6 4th at 6500 rpm ≈ ${v4.toFixed(1)} km/h (TN-APN6 48)`);

// big single fallback matches the previous generic 200 kg / 0.33 m / CdA 0.62 / Crr 0.015 / eta 1 formula
const Rf = (+xr.primaryRatio || 2.2) * xr.ratios[0] * (xr.finalDrive.rear / xr.finalDrive.front);
const vf = w * 0.33 / Rf;
const Ff = 0.015 * 200 * 9.81 + 0.5 * 1.2 * 0.62 * vf * vf + extra * 200 * 9.81 * 0.18;
const rxf = computeRoadLoad(xr, { gear: 1, extra, w });
ok(Math.abs(rxf.v - vf) < 1e-12 && Math.abs(rxf.T - Ff * 0.33 / Rf) < 1e-9 && Math.abs(rxf.J - (200 * 0.33 * 0.33 + 1.2) / (Rf * Rf)) < 1e-12, 'big single keeps legacy fallback road load');

// auto2 delegates to the engine's own clutches/rolling road: only road speed is reported
const ra = computeRoadLoad(a35, { gear: 1, extra: 1, w, autoSpeedKmh: 36 });
ok(ra.T === 0 && ra.J === 0 && Math.abs(ra.v - 10) < 1e-12, 'A35 automatic keeps separate clutch drive and reports speed');

console.log(`\n${n} gearing checks passed`);
