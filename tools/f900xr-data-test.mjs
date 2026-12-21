// Node regression test for the 2020 BMW F 900 XR (K84, 0K21 EU) data module.
//   node tools/f900xr-data-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { engineDef, engineFor } from '../src/audio/physical/bikes.js';
import { multiNetworkOptions } from '../src/audio/physical/networks-multi.js';
import { makeLayout } from '../src/bikes/f900xr/layout.js';
import { f900xr, f900xrValveTimingDeg } from '../src/data/f900xr.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const close = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${a} ~ ${b})`);
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const svc = readJson('research/bmw-f900xr/service-data.json');
const dims = readJson('research/bmw-f900xr/dimensions.json');
const colours = readJson('research/bmw-f900xr/colours.json');
const chart = readJson('research/bmw-f900xr/references/power-torque-presskit2019-digitised.json');
const svcRows = Object.values(svc.sections).flat();
const findSvc = (prefix) => svcRows.find((r) => r.item.startsWith(prefix));
const dimRow = (key) => dims.entries.find((e) => e.key === key);

// Identity and target variant
ok(f900xr.id === 'f900xr' && f900xr.name === 'BMW F 900 XR' && f900xr.maker === 'BMW', 'id, name and maker');
ok(/K84/.test(f900xr.modelCode) && /0K21/.test(f900xr.modelCode) && f900xr.market === 'EU', 'K84 0K21 EU target');
ok(/full-power/i.test(f900xr.variant) && /77 kW/.test(f900xr.variant) && /895/.test(f900xr.variant), 'full-power 77 kW 895 cc variant');
ok(/MY2020/.test(f900xr.years) && /0K21/.test(f900xr.sources.join(' ')), 'MY2020 target and sources');
ok(f900xr.transmission.gears === 6, 'six gears');
ok(f900xr.colors.length === 2, 'two documented MY2020 colour sets');

// Paint schema and required Light White / Racing Red Sport details
const colorKeys = 'accent,fork,frame,name,primary,rims,seat,secondary,swingarm';
for (const [i, c] of f900xr.colors.entries()) {
  ok(Object.keys(c).sort().join(',') === colorKeys, `paint ${i} matches project colour schema incl. fork/swingarm`);
  for (const k of ['primary', 'secondary', 'accent', 'frame', 'swingarm', 'fork', 'rims', 'seat']) {
    ok(/^#[0-9a-f]{6}$/i.test(c[k]), `colour ${i}.${k} is #rrggbb`);
  }
}
ok(/^0\b.*Light White.*YNB5.*silver wheels.*black fork/i.test(f900xr.colors[0].name), 'colour 0 is Light White with silver wheels / black fork');
ok(/^1\b.*Racing Red.*Sport.*YNA5.*black wheels.*gold.*fork/i.test(f900xr.colors[1].name), 'colour 1 is Racing Red Sport with black wheels / gold fork');
ok(f900xr.colors[0].primary === '#e7e7e7' && f900xr.colors[1].primary === '#db2d2b', 'body hexes match research photo samples');
ok(f900xr.colors[0].secondary === '#515254' && f900xr.colors[1].secondary === '#515254', 'Granite Grey metallic matt trim');
ok(f900xr.colors[0].fork !== f900xr.colors[1].fork && f900xr.colors[0].rims !== f900xr.colors[1].rims, 'fork and wheel colours differ by variant');
ok(colours.modelYearColours.some((r) => r.code === 'YNB5' && /Light White/.test(r.name)) && colours.modelYearColours.some((r) => r.code === 'YNA5' && /Racing Red/.test(r.name) && /Sport/.test(r.variant)), 'codes agree with colours.json');
ok(f900xr.estimated.includes('colors') && f900xr.estimated.includes('colors[0]') && f900xr.estimated.includes('colors[1]'), 'paint hexes labelled estimated');

// Engine physical values, units and engineDef agreement
const physical = engineDef('f900xr');
ok(!!physical && physical.cylinders === 2 && physical.firing.length === 2, 'engineDef(f900xr) is the 270 twin');
ok(f900xr.engine.cycle === 4 && f900xr.engine.cylinders === 2, 'four-stroke inline twin');
ok(f900xr.engine.bore_mm === physical.bore && f900xr.engine.bore_mm === 86, 'bore 86 mm');
ok(f900xr.engine.stroke_mm === physical.stroke && f900xr.engine.stroke_mm === 77, 'stroke 77 mm');
close(f900xr.engine.displacement_cc, Math.PI / 4 * 86 ** 2 * 77 * 2 / 1000, 1e-9, 'displacement calculated from bore/stroke × 2');
close(f900xr.engine.displacement_cc, 894.56, 0.05, 'displacement ~894.6 cc');
const dispRow = dimRow('engine.displacement');
ok(dispRow && dispRow.value === 895 && /895/.test(findSvc('Displacement').value), 'OEM 895 cm3 agrees');
ok(f900xr.engine.compression === 13.1 && f900xr.engine.compression === physical.cr, 'compression 13.1:1');
ok(f900xr.engine.valves === 8 && f900xr.engine.valves === f900xr.engine.cylinders * (physical.valves.nIn + physical.valves.nEx), 'valve count from 2 cyl × (2+2)');
ok(f900xr.engine.power_rpm === 8500 && f900xr.engine.torque_rpm === 6500, 'rated power/torque rpms 8500/6500');
close(f900xr.engine.power_hp, 77 / 0.7457, 1e-12, '77 kW converted to mechanical hp');
close(f900xr.engine.power_hp * 0.7457, 77, 1e-9, 'power_hp converts back to 77 kW');
ok(f900xr.engine.torque_nm === 92, 'rated torque 92 Nm');
ok(f900xr.engine.idle_rpm === physical.idle && f900xr.engine.redline_rpm === physical.redline && f900xr.engine.limiter_rpm === physical.limiter, 'idle/redline/limiter match engineDef');
ok(f900xr.engine.idle_rpm === 1250 && f900xr.engine.redline_rpm === 9000 && f900xr.engine.limiter_rpm === 9000, 'idle 1250, redline/limiter 9000');
ok(f900xr.engine.valve_lift_in_mm === physical.valves.liftIn && f900xr.engine.valve_lift_ex_mm === physical.valves.liftEx, 'valve lifts match engineDef');
ok(f900xr.engine.valve_head_in_mm === 33.5 && f900xr.engine.valve_head_ex_mm === 27.2, 'valve head diameters 33.5/27.2 mm');
ok(f900xr.engine.cylinder_tilt_deg === 28, 'cylinder tilt 28°');
ok(JSON.stringify(f900xr.engine.crank_center_m) === JSON.stringify([0.924, 0.367, 0]), 'crank centre [0.924, 0.367, 0] m');
ok(f900xr.engine.inertia_kgm2 === physical.J, 'crank inertia matches engineDef');
ok(f900xr.engine.balancer === (physical.balanceShafts > 0) && f900xr.engine.balancer === true, 'two balance shafts flag');
ok(f900xr.engine.fuel_system === 'Fuel injection' && /48 mm/.test(f900xr.engine.carb) && /ride-by-wire/.test(f900xr.engine.carb), 'EFI with 2 × 48 mm ride-by-wire bodies');
ok(f900xr.engine.cooling === 'liquid' && f900xr.engine.starter === 'electric' && f900xr.engine.oil_system === 'dry-sump', 'liquid cooling, electric start, dry sump');

// Firing [0,270] 270/450° and valve timing estimate
ok(JSON.stringify(f900xr.engine.firing) === JSON.stringify([0, 270]), '270/450 firing phases [0,270]');
ok(JSON.stringify(f900xr.engine.firing) === JSON.stringify(physical.firing), 'firing matches engineDef');
ok(JSON.stringify(f900xr.engine.firing_interval_deg) === JSON.stringify([270, 450]), '270/450 interval declared');
ok(Object.isFrozen(f900xrValveTimingDeg), 'valve timing frozen');
ok(f900xrValveTimingDeg.ivo === 360 - physical.timing.ivo && f900xrValveTimingDeg.ivc === 540 + physical.timing.ivc, 'intake timing derived from engineDef');
ok(f900xrValveTimingDeg.evo === 180 - physical.timing.evo && f900xrValveTimingDeg.evc === 360 + physical.timing.evc, 'exhaust timing derived from engineDef');
ok(JSON.stringify(f900xrValveTimingDeg) === JSON.stringify({ ivo: 343, ivc: 584, evo: 136, evc: 371 }), 'exported timing 343/584/136/371 deg');
ok(f900xr.estimated.includes('f900xrValveTimingDeg'), 'valve timing listed as estimated');

// Exact digitised 3k–9k curve plus labelled idle extrapolation
const curve = f900xr.engine.torque_curve;
ok(curve.length === 26, 'idle + 25 digitised chart points');
ok(JSON.stringify(curve[0]) === JSON.stringify([1250, 66]), 'idle extrapolation point at 1250 rpm');
ok(/idle extrapolation/i.test(f900xr.engine.notes) && f900xr.estimated.some((s) => /torque_curve\[0\]/.test(s)), 'idle point explicitly labelled as extrapolation estimate');
for (let i = 0; i < curve.length; i++) {
  ok(curve[i][1] > 0 && curve[i][0] > 0, `positive curve point at ${curve[i][0]} rpm`);
  if (i) ok(curve[i][0] > curve[i - 1][0], `rpm ascending at index ${i}`);
}
ok(curve[0][0] === f900xr.engine.idle_rpm && curve[curve.length - 1][0] === f900xr.engine.limiter_rpm, 'curve spans idle to limiter');
const digit = Object.fromEntries(chart.torque_Nm.map(([r, t]) => [r, t]));
for (const [rpm, nm] of curve.slice(1)) {
  ok(rpm >= 3000 && rpm <= 9000 && rpm % 250 === 0, `digitised point ${rpm} rpm on 250 rpm grid`);
  ok(digit[rpm] === nm, `exact chart torque at ${rpm} rpm (${nm} Nm)`);
}
ok(chart.torque_Nm.length === 25 && curve.slice(1).length === chart.torque_Nm.length, 'all 25 chart points present 3000–9000');
const peakTorque = curve.reduce((a, b) => (b[1] > a[1] ? b : a));
ok(peakTorque[0] === 6500 && peakTorque[1] === 92, 'curve peak torque 92 Nm at 6500 rpm');
const powerPoints = curve.map(([rpm, nm]) => ({ rpm, kw: nm * rpm / 9549.2965855137 }));
const peakPower = powerPoints.reduce((a, b) => (b.kw > a.kw ? b : a));
close(peakPower.kw, 77, 0.2, 'curve peak power consistent with 77 kW');
ok(peakPower.rpm === 8500, 'curve peak power at 8500 rpm');
close(curve.find(([r]) => r === 8500)[1], 77 * 9549.2965855137 / 8500, 0.3, '8500 rpm torque agrees with 77 kW');
for (const [rpm, kw] of chart.power_kW) {
  const fromCurve = digit[rpm] * rpm / 9549.2965855137;
  close(fromCurve, kw, 0.5, `torque curve power agrees with digitised power at ${rpm} rpm`);
}
ok(f900xr.estimated.includes('engine.torque_curve') && f900xr.sourceTags.torque_curve.includes('estimated'), 'torque curve listed as estimated');
ok(f900xr.sourceTags.torque_curve.includes('derived'), 'torque curve tagged derived from digitised chart');

// Transmission: OEM primary/gear ratios and 17/44 final drive
ok(f900xr.transmission.primary_ratio === 1.821, 'OEM primary ratio 1.821');
ok(JSON.stringify(f900xr.transmission.primary_teeth) === JSON.stringify(physical.primaryTeeth) && JSON.stringify(f900xr.transmission.primary_teeth) === JSON.stringify([28, 51]), 'primary teeth [28,51] match engineDef');
const gearRatios = [2.833, 2.067, 1.6, 1.308, 1.103, 0.968];
ok(JSON.stringify(f900xr.transmission.ratios) === JSON.stringify(gearRatios), 'six OEM gear ratios');
for (let i = 0; i < 6; i++) {
  close(f900xr.transmission.ratios[i], Number(findSvc(`Gear ${i + 1} ratio`).value), 1e-12, `gear ${i + 1} agrees with service-data`);
}
ok(f900xr.transmission.final_drive.front === 17 && f900xr.transmission.final_drive.rear === 44, 'final drive 17/44');
close(f900xr.transmission.final_drive_ratio, 44 / 17, 1e-12, 'final ratio 44/17');
ok(/122/.test(f900xr.transmission.chain) && /525/.test(f900xr.transmission.chain), '122-link chain, 525 pitch noted as assumed');
const overall = f900xr.transmission.ratios.map((r) => f900xr.transmission.primary_ratio * r * f900xr.transmission.final_drive_ratio);
const documentedOverall = [13.352, 9.742, 7.541, 6.165, 5.199, 4.562];
for (let i = 0; i < 6; i++) close(overall[i], documentedOverall[i], 0.002, `overall ratio gear ${i + 1}`);
const speedAt = (rpm) => (rpm / overall[5]) * 2 * Math.PI * f900xr.wheels.rear_radius_m * 0.06;
close(speedAt(9000), 233.8, 1.0, '6th gear at 9000 rpm gives ~234 km/h raw / ~227 km/h road speed note');

// Service and chassis match documented MY2020 EU values
ok(f900xr.chassis.wet_weight_kg === 219 && f900xr.chassis.kerb_weight_kg === 219, 'kerb weight 219 kg');
ok(f900xr.chassis.wheelbase_mm === 1521 && f900xr.chassis.seat_height_mm === 825, 'wheelbase 1521 mm / seat 825 mm');
ok(f900xr.chassis.fuel_l === 15.5 && f900xr.chassis.length_mm === 2160 && f900xr.chassis.width_mm === 860, 'fuel 15.5 L, 2160 × 860 mm');
ok(f900xr.chassis.rake_deg === 25 && f900xr.chassis.trail_mm === 105.2, 'rake 25° / trail 105.2 mm model');
ok(/steel bridge/i.test(f900xr.chassis.frame) && /load-bearing/.test(f900xr.chassis.frame), 'steel bridge frame, load-bearing engine');
close(f900xr.chassis.weight_distribution_front_pct, 112 / 219 * 100, 0.06, 'front weight 112/219 kg');
ok(f900xr.service.engine_oil_l === 3 && f900xr.service.engine_oil_max_l === 4, 'oil 3 L change / 4 L max');
ok(f900xr.service.coolant_l === 1.8 && f900xr.service.fuel_reserve_l === 3.5, 'coolant 1.8 L and 3.5 L reserve');
ok(JSON.stringify(f900xr.service.chain_slack_mm) === JSON.stringify([35, 45]), 'chain slack 35–45 mm');
ok(f900xr.service.tyre_pressure_bar.front === 2.5 && f900xr.service.tyre_pressure_bar.rear === 2.9, 'tyre pressures 2.5/2.9 bar');
ok(/LMAR8J-9E/.test(f900xr.service.spark_plug) && /LMAR9J-9E/.test(f900xr.service.spark_plug), 'both MY2020 plug editions recorded');
ok(f900xr.service.fork_oil_interval_km === 30000 && f900xr.service.brake_disc_min_mm.front === 4 && f900xr.service.brake_disc_min_mm.rear === 4.5, 'fork oil interval and brake wear limits');

// Suspension, wheels and brakes
ok(f900xr.suspension.front.dia_mm === 43 && f900xr.suspension.front.travel_mm === 170, '43 mm USD fork, 170 mm travel');
ok(/upside-down/i.test(f900xr.suspension.front.type) && /non-adjustable/.test(f900xr.suspension.front.type), 'MY2020–24 fork type');
ok(f900xr.suspension.rear.travel_mm === 172 && f900xr.suspension.rear.linkage === false, '172 mm rear travel, direct central strut');
ok(f900xr.suspension.rear.swingarm_length_mm === 607, 'swingarm length 607 mm from layout pivot');
ok(/120\/70 ZR17/.test(f900xr.wheels.front_tire) && /180\/55 ZR17/.test(f900xr.wheels.rear_tire), 'tyres 120/70 and 180/55 ZR17');
ok(/3\.50/.test(f900xr.wheels.front_rim) && /5\.50/.test(f900xr.wheels.rear_rim), 'rims 17 × 3.50 / 5.50');
close(f900xr.wheels.front_radius_m, 0.5998 / 2, 1e-12, 'front nominal radius 0.2999 m');
close(f900xr.wheels.rear_radius_m, 0.6298 / 2, 1e-12, 'rear nominal radius 0.3149 m');
ok(f900xr.brakes.abs === true && f900xr.brakes.front.abs === true && f900xr.brakes.rear.abs === true, 'ABS standard');
ok(f900xr.brakes.front.disc_mm === 320 && f900xr.brakes.front.pistons === 4 && f900xr.brakes.front.discs === 2, 'front dual 320 mm four-piston radial discs');
ok(f900xr.brakes.rear.disc_mm === 265 && f900xr.brakes.rear.pistons === 1, 'rear 265 mm single-piston disc');
ok(/LED/.test(f900xr.electrical.headlight) && /12 Ah/.test(f900xr.electrical.battery) && f900xr.electrical.generator_w === 416, 'LED, 12 Ah battery, 416 W alternator');

// Agreement with research service-data.json
const expectSvc = (prefix, re) => {
  const r = findSvc(prefix);
  ok(!!r, `service-data has row starting ${prefix}`);
  ok(re.test(`${r.value ?? r.standard} ${r.unit || ''}`.trim()), `service-data ${prefix} matches ${re}`);
};
expectSvc('Bore', /^86 mm/);
expectSvc('Stroke', /^77 mm/);
expectSvc('Compression ratio', /^13\.1/);
expectSvc('Idle speed', /^1250/);
expectSvc('Maximum engine speed (2020-2024)', /^9000/);
expectSvc('Rated power (EU 0K21)', /^77 kW @ 8500/);
expectSvc('Peak torque (EU 0K21)', /^92 Nm @ 6500/);
expectSvc('Primary ratio', /^1\.821/);
expectSvc('Final drive sprockets', /^17\/44/);
expectSvc('Front wheel travel', /^170 mm/);
expectSvc('Rear wheel travel', /^172 mm/);
expectSvc('Kerb weight DIN, 90 % fuel (2020-2024)', /^219 kg/);
expectSvc('Seat height (2020-2024)', /^825 mm/);
expectSvc('Length over rear wheel', /^2160 mm/);
expectSvc('Engine oil capacity with filter change', /^3 l/);
expectSvc('Coolant circuit total', /^1\.8 l/);
expectSvc('Front brake', /320 mm/);
expectSvc('Rear brake', /265 mm/);
expectSvc('Alternator (2019 kit)', /416 W/);

// Hard points coordinate with src/bikes/f900xr/layout.js
const L = makeLayout();
close(f900xr.engine.crank_center_m[0], L.crank.x, 1e-12, 'crank x matches layout');
close(f900xr.engine.crank_center_m[1], L.crank.y, 1e-12, 'crank y matches layout');
close(f900xr.engine.crank_center_m[2], L.crank.z, 1e-12, 'crank z matches layout');
close(f900xr.engine.cylinder_tilt_deg, L.tilt * 180 / Math.PI, 1e-9, 'cylinder tilt matches layout');
ok(near(f900xr.chassis.wheelbase_mm, L.WB * 1000, 1e-9), 'wheelbase matches layout');
ok(near(f900xr.chassis.rake_deg, L.rakeDeg, 1e-12) && near(f900xr.chassis.trail_mm, L.trail * 1000, 1e-9), 'rake/trail match layout');
close(f900xr.chassis.seat_height_mm, L.seatH * 1000, 1e-9, 'seat height matches layout');
close(f900xr.chassis.footpeg_height_mm, L.peg.y * 1000, 1e-9, 'footpeg height matches layout');
close(f900xr.suspension.front.travel_mm, L.frontTravel * 1000, 1e-9, 'front travel matches layout');
close(f900xr.suspension.rear.travel_mm, L.rearTravel * 1000, 1e-9, 'rear travel matches layout');
close(f900xr.suspension.rear.swingarm_length_mm, L.pivot.x * 1000, 1e-9, 'swingarm length matches layout pivot');
close(f900xr.wheels.front_radius_m, L.rF, 1e-12, 'front radius matches layout');
close(f900xr.wheels.rear_radius_m, L.rR, 1e-12, 'rear radius matches layout');
close(f900xr.transmission.final_drive.front, L.sprocketF, 1e-12, 'front sprocket matches layout');
close(f900xr.transmission.final_drive.rear, L.sprocketR, 1e-12, 'rear sprocket matches layout');
ok(f900xr.sound.outlets_m.length === 1 && f900xr.sound.outlets === 1, 'single stock outlet');
close(f900xr.sound.outlet_m[0], L.outlet.x, 1e-12, 'outlet x matches layout');
close(f900xr.sound.outlet_m[1], L.outlet.y, 1e-12, 'outlet y matches layout');
close(f900xr.sound.outlet_m[2], L.outlet.z, 1e-12, 'outlet z matches layout');
close(f900xr.sound.outlet_m[2], physical.pos.outlet[2], 1e-12, 'right-side outlet agrees with engineDef');
ok(f900xr.sound.outlet_b_m === null && physical.pos.outletB === null, 'no second outlet');

// Stock 2-into-1 right exhaust and audio-network integration
ok(f900xr.sound.stockExhaustId === 'f900xr-stock', 'stockExhaustId f900xr-stock');
ok(f900xr.sound.exhaust === 'single' && /2-into-1/i.test(f900xr.sound.muffler) && /RIGHT/.test(f900xr.sound.muffler), '2-into-1 single right exhaust');
ok(/18 51 8 394 361/.test(f900xr.sound.muffler) && /18 51 8 565 022/.test(f900xr.sound.muffler), 'OEM manifold/silencer part numbers');
const exOptions = multiNetworkOptions('f900xr');
const stock = exOptions.find((o) => o.id === f900xr.sound.stockExhaustId);
ok(!!stock && stock.kind === 'stock', 'stock exhaust exists in actual repo F900XR network options');
ok(stock.weightKg === f900xr.sound.stock_exhaust_weight_kg && stock.weightKg === 6.8, 'stock exhaust weight 6.8 kg matches repo exhaust data');
const wired = engineFor('f900xr', f900xr);
ok(wired.id === 'f900xr' && wired.idle === f900xr.engine.idle_rpm && wired.redline === f900xr.engine.redline_rpm && wired.limiter === f900xr.engine.limiter_rpm, 'engineFor picks up idle/redline/limiter');
ok(JSON.stringify(wired.pos.outlet) === JSON.stringify(f900xr.sound.outlet_m), 'engineFor carries right outlet');
ok(wired.pos.outletB === null && JSON.stringify(wired.torqueCurve) === JSON.stringify(f900xr.engine.torque_curve), 'engineFor carries null outletB and exact torque curve');
close(wired.primaryRatio, f900xr.transmission.primary_ratio, 1e-12, 'engineFor carries primary ratio');
ok(JSON.stringify(wired.ratios) === JSON.stringify(f900xr.transmission.ratios), 'engineFor carries six ratios');
ok(JSON.stringify(wired.finalDrive) === JSON.stringify(f900xr.transmission.final_drive), 'engineFor carries 17/44 final drive');

// Sources and estimate coverage
ok(f900xr.sources.some((s) => s.includes('MODELING-SHEET.md')) && f900xr.sources.some((s) => s.includes('VERIFICATION.md')) && f900xr.sources.some((s) => s.includes('service-data.json')), 'sources cite research documentation and extracts');
ok(f900xr.sources.some((s) => s.includes('power-torque-presskit2019-digitised.json')) && f900xr.sources.some((s) => s.includes('networks-multi.js')) && f900xr.sources.some((s) => s.includes('layout.js')), 'sources cite chart, network and layout');
ok(f900xr.sourceTags && f900xr.sourceTags.engine.includes('oem-manual') && f900xr.sourceTags.engine.includes('CAL'), 'engine source tags include OEM manual and CAL');
for (const p of ['engine.torque_curve', 'engine.torque_curve[0] (1250 rpm idle extrapolation)', 'engine.conrod_mm', 'engine.cylinder_tilt_deg', 'engine.inertia_kgm2', 'f900xrValveTimingDeg', 'sound.outlet_m', 'colors[0]', 'colors[1]']) {
  ok(f900xr.estimated.includes(p), `estimated list covers ${p}`);
}
ok(/unpublished/i.test(f900xr.estimated.join(' ')) && /extrapolation/i.test(f900xr.estimated.join(' ')), 'unpublished and extrapolated values labelled');

console.log(`\n${n} BMW F 900 XR (K84 0K21 EU MY2020) data checks passed`);
