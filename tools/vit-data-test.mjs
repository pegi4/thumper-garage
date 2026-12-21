// Node regression test for the Gen 1 Husqvarna Vitpilen 401 specification module.
//   node tools/vit-data-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileConfig } from '../src/audio/physical/config.js';
import { engineDef } from '../src/audio/physical/bikes.js';
import { vit401g1, vit401g1ValveTimingDeg } from '../src/data/vit401g1.js';
import { sx125 } from '../src/data/sx125.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const close = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${a} ~ ${b})`);

// Exported shape and identity
ok(vit401g1.id === 'vit401g1' && vit401g1.maker === 'Husqvarna', 'id and maker exported');
ok(vit401g1.colors.length === 2, 'two paint sets');
ok(Object.keys(vit401g1.colors[0]).sort().join(',') === 'accent,frame,name,primary,rims,seat,secondary', 'paint 0 matches sx125 colour schema');
ok(Object.keys(vit401g1.colors[1]).sort().join(',') === 'accent,frame,name,primary,rims,seat,secondary', 'paint 1 matches sx125 colour schema');
ok(Object.keys(vit401g1.colors[0]).sort().join(',') === Object.keys(sx125.colors[0]).sort().join(','), 'paint keys equal sx125 keys');
ok(/white|white tanks/i.test(vit401g1.colors[0].name) && /2022/i.test(vit401g1.colors[0].name), 'index 0 is MY2022 white');
ok(/silver/i.test(vit401g1.colors[1].name) && /2020/i.test(vit401g1.colors[1].name), 'index 1 is MY2020 silver');
for (const c of vit401g1.colors) for (const k of ['primary', 'secondary', 'accent', 'frame', 'rims', 'seat']) ok(/^#[0-9a-f]{6}$/i.test(c[k]), `colour ${c.name}.${k} is #rrggbb`);

// Layout / engine physical values
ok(vit401g1.engine.cycle === 4 && vit401g1.engine.bore_mm === 89 && vit401g1.engine.stroke_mm === 60, 'bore/stroke 89×60');
close(vit401g1.engine.displacement_cc, Math.PI / 4 * 89 * 89 * 60 / 1000, 1e-9, 'displacement calculated from bore/stroke');
close(vit401g1.engine.displacement_cc, 373.3, 0.1, 'displacement cc ~373');
ok(vit401g1.engine.cylinder_tilt_deg === 15, 'cylinder tilt 15 deg');
ok(JSON.stringify(vit401g1.engine.crank_center_m) === JSON.stringify([0.817, 0.35, 0]), 'crank centre [.817,.35,0]');
ok(JSON.stringify(vit401g1.sound.outlet_m) === JSON.stringify([-0.047, 0.481, 0.181]), 'estimated right outlet clears the axle when compressed');
ok(vit401g1.sound.stockExhaustId === 'vit401g1-stock', 'stockExhaustId vit401g1-stock');

assert.deepEqual(compileConfig(vit401g1.id, vit401g1).engine.pos.outlet, vit401g1.sound.outlet_m);

// Unit conversions: 32 kW to hp; dyno lb-ft -> Nm and power consistency
close(vit401g1.engine.power_hp, 42.91, 0.01, '32 kW converted to hp');
ok(vit401g1.engine.power_rpm === 9000 && vit401g1.engine.torque_nm === 37 && vit401g1.engine.torque_rpm === 7000, 'rated power/torque and rpms');
const dyno = JSON.parse(fs.readFileSync('research/husqvarna-vitpilen401/text/dyno-digitised.json', 'utf8')).gen1_2018_motorcyclist;
const LBFT_NM = 0.45359237 * 9.80665 * 0.3048;
const rawTorque = dyno.torque.samples250rpm;
ok(vit401g1.engine.torque_curve.length === rawTorque.length, 'full dyno torque curve sample count');
for (let i = 0; i < rawTorque.length; i++) {
  assert.equal(vit401g1.engine.torque_curve[i][0], rawTorque[i][0]);
  ok(vit401g1.engine.torque_curve[i][1] > 0, `curve torque positive at ${rawTorque[i][0]}`);
}
const scale = 37 / (rawTorque.find(([r]) => r === 7000)[1] * LBFT_NM);
close(vit401g1.engine.torque_curve[17][1], 37, 1e-9, '7,000 rpm sample scaled to 37 Nm');
for (let i = 0; i < rawTorque.length; i++) {
  const expected = rawTorque[i][1] * LBFT_NM * scale;
  close(vit401g1.engine.torque_curve[i][1], expected, 0.006, `lb-ft -> Nm conversion at ${rawTorque[i][0]} rpm`);
}
let peakPower = { kw: 0 };
for (const [rpm, nm] of vit401g1.engine.torque_curve) {
  const kw = nm * rpm / 9549.2965855137;
  if (kw > peakPower.kw) peakPower = { rpm, kw, hp: kw / 0.7457 };
}
close(peakPower.kw, 32, 2.0, 'calculated peak power near rated 32 kW');
close(peakPower.hp, vit401g1.engine.power_hp, 2.0, 'calculated peak power hp near rated hp');
// Gen 1 dyno header P = T·rpm/5252 holds within 0.8% above 5,500 rpm (VERIFICATION.md)
const powerAt = (rpm) => dyno.power.samples250rpm.find(([r]) => r === rpm)[1];
for (const [rpm, lbft] of rawTorque.filter(([r]) => r >= 5500 && r <= 10000)) {
  const fromTorque = lbft * rpm / 5252;
  const hp = powerAt(rpm);
  ok(Math.abs(fromTorque - hp) / hp < 0.02, `dyno P/T consistency at ${rpm} rpm`);
}

// Valve timing / calibrated Engine Lab tone retained
const physical = engineDef('vit401g1');
ok(!!physical && physical.cal.eta === 0.99 && physical.cal.burnDeg === 42, 'calibrated Engine Lab tone definition intact');
ok(vit401g1ValveTimingDeg.ivo === 360 - physical.timing.ivo && vit401g1ValveTimingDeg.ivc === 540 + physical.timing.ivc, 'intake timing derived from engineDef');
ok(vit401g1ValveTimingDeg.evo === 180 - physical.timing.evo && vit401g1ValveTimingDeg.evc === 360 + physical.timing.evc, 'exhaust timing derived from engineDef');
ok(JSON.stringify(vit401g1ValveTimingDeg) === JSON.stringify({ ivo: 352, ivc: 591, evo: 124, evc: 370 }), 'exported timing 352/591/124/370 deg');
ok(vit401g1.engine.valve_lift_in_mm === physical.valves.liftIn && vit401g1.engine.valve_lift_ex_mm === physical.valves.liftEx, 'valve lifts match calibrated engineDef');
ok(vit401g1.engine.idle_rpm === physical.idle && vit401g1.engine.limiter_rpm === physical.limiter && vit401g1.engine.redline_rpm === physical.redline, 'idle/redline/limiter match engineDef');

// Powertrain real tooth pairs
ok(vit401g1.transmission.gears === 6, 'six gears');
ok(JSON.stringify(vit401g1.transmission.primary_teeth) === JSON.stringify([30, 80]), 'primary teeth 30:80');
close(vit401g1.transmission.primary_ratio, 80 / 30, 1e-12, 'primary ratio 80/30');
const expectedRatios = [32 / 12, 26 / 14, 27 / 19, 24 / 21, 22 / 23, 21 / 25];
for (let i = 0; i < 6; i++) close(vit401g1.transmission.ratios[i], expectedRatios[i], 1e-12, `gear ${i + 1} tooth ratio`);
ok(JSON.stringify(vit401g1.transmission.gear_teeth) === JSON.stringify(['12:32', '14:26', '19:27', '21:24', '23:22', '25:21']), 'gear tooth pairs match OM');
ok(vit401g1.transmission.final_drive.front === 15 && vit401g1.transmission.final_drive.rear === 45, 'final drive 15/45');
close(vit401g1.transmission.final_drive_ratio, 3, 1e-12, 'final ratio 45/15');

// Brakes, mass, service and evidence
ok(vit401g1.brakes.front.disc_mm === 320 && vit401g1.brakes.front.pistons === 4 && vit401g1.brakes.front.abs === true, 'front 320 mm four-piston ABS');
ok(vit401g1.brakes.rear.disc_mm === 230 && vit401g1.brakes.rear.pistons === 1, 'rear 230 mm single-piston');
ok(vit401g1.chassis.dry_weight_kg === 151 && vit401g1.chassis.fuel_l === 9.5 && vit401g1.chassis.ground_clearance_mm === 145, 'MY2020/22 mass, tank and clearance');
ok(vit401g1.service.engine_oil_l === 1.7 && vit401g1.service.coolant_l === 1.2 && vit401g1.service.fork_oil_ml === 440, 'service capacities');
ok(vit401g1.service.valve_clearance_in_mm[0] === 0.1 && vit401g1.service.valve_clearance_in_mm[1] === 0.15 && vit401g1.service.valve_clearance_ex_mm[1] === 0.2, 'valve clearances');
ok(vit401g1.sources.some((s) => s.includes('18_3402206_en_OM.pdf')) && vit401g1.sources.some((s) => s.includes('dyno-digitised.json')), 'sources include OM and dyno evidence');
ok(vit401g1.sourceTags && Array.isArray(vit401g1.sourceTags.engine) && vit401g1.sourceTags.engine.includes('CAL'), 'source tags include calibrated engine evidence');
ok(vit401g1.estimated.includes('engine.torque_curve') && vit401g1.estimated.includes('colors[0]') && vit401g1.estimated.includes('colors[1]'), 'estimated list covers curve and paints');

console.log(`\n${n} Vitpilen 401 Gen 1 data checks passed`);
