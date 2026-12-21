// Node regression test for the 2005 Yamaha FZ6-S Fazer S1 (5VX6) data module.
//   node tools/fz6-data-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { engineDef, engineFor } from '../src/audio/physical/bikes.js';
import { multiNetworkOptions } from '../src/audio/physical/networks-multi.js';
import { makeLayout } from '../src/bikes/fz6/layout.js';
import { fz6, fz6ValveTimingDeg } from '../src/data/fz6.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const close = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${a} ~ ${b})`);
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// Exported shape and identity
ok(fz6.id === 'fz6' && fz6.maker === 'Yamaha', 'id and maker exported');
ok(fz6.modelCode === '5VX6' && /non-ABS/i.test(fz6.variant) && /EU\/UK/.test(fz6.variant), 'target is 2005 5VX6 EU/UK non-ABS');
ok(fz6.transmission.gears === 6, 'six gears');
ok(fz6.colors.length === 3, 'three documented 2005 paint sets');
for (const [i, c] of fz6.colors.entries()) {
  ok(Object.keys(c).sort().join(',') === 'accent,frame,name,primary,rims,seat,secondary', `paint ${i} matches project colour schema`);
  for (const k of ['primary', 'secondary', 'accent', 'frame', 'rims', 'seat']) ok(/^#[0-9a-f]{6}$/i.test(c[k]), `colour ${i}.${k} is #rrggbb`);
}

// Engine physical values, units and engineDef agreement
const physical = engineDef('fz6');
ok(!!physical && physical.cylinders === 4, 'engineDef(fz6) is the inline-four');
ok(fz6.engine.cycle === 4 && fz6.engine.cylinders === 4, 'four-stroke inline-four');
ok(fz6.engine.bore_mm === physical.bore && fz6.engine.bore_mm === 65.5, 'bore 65.5 mm');
ok(fz6.engine.stroke_mm === physical.stroke && fz6.engine.stroke_mm === 44.5, 'stroke 44.5 mm');
close(fz6.engine.displacement_cc, Math.PI / 4 * 65.5 ** 2 * 44.5 * 4 / 1000, 1e-9, 'displacement calculated from bore/stroke × 4');
close(fz6.engine.displacement_cc, 599.8, 0.05, 'displacement ~599.8 cc');
ok(fz6.engine.compression === 12.2 && fz6.engine.compression === physical.cr, 'compression 12.2:1');
ok(fz6.engine.valves === 16, '16 valves');
ok(fz6.engine.valves === fz6.engine.cylinders * (physical.valves.nIn + physical.valves.nEx), 'valve count from engineDef 4 × (2+2)');
ok(fz6.engine.power_rpm === 12000 && fz6.engine.torque_rpm === 10000, 'rated power/torque rpms');
close(fz6.engine.power_hp, 72 / 0.7457, 1e-12, '72 kW converted to mechanical hp');
close(fz6.engine.power_hp * 0.7457, 72, 1e-9, 'power_hp converts back to 72 kW');
ok(fz6.engine.torque_nm === 63.1, 'rated torque 63.1 Nm');
ok(fz6.engine.idle_rpm === physical.idle && fz6.engine.redline_rpm === physical.redline && fz6.engine.limiter_rpm === physical.limiter, 'idle/redline/limiter match engineDef');
ok(fz6.engine.idle_rpm === 1300 && fz6.engine.redline_rpm === 14000 && fz6.engine.limiter_rpm === 14250, 'idle 1300, redline 14000, limiter 14250');
ok(fz6.engine.valve_lift_in_mm === physical.valves.liftIn && fz6.engine.valve_lift_ex_mm === physical.valves.liftEx, 'valve lifts match engineDef');
ok(fz6.engine.valve_head_in_mm === 25.0 && fz6.engine.valve_head_ex_mm === 22.0, 'valve head diameters 25/22 mm');
ok(fz6.engine.cylinder_tilt_deg === 30, 'cylinder tilt 30°');
ok(JSON.stringify(fz6.engine.crank_center_m) === JSON.stringify([0.88, 0.35, 0]), 'crank centre [0.88, 0.35, 0] m');
ok(fz6.engine.inertia_kgm2 === physical.J, 'crank inertia matches engineDef');
ok(fz6.engine.balancer === (physical.balanceShafts > 0), 'balancer flag matches engineDef');
ok(fz6.engine.fuel_system === 'Fuel injection' && /36EIDW/.test(fz6.engine.carb), 'EFI with Mikuni 36EIDW dual bodies');
ok(fz6.engine.cooling === 'liquid' && fz6.engine.starter === 'electric' && fz6.engine.oil_system === 'wet-sump', 'liquid cooling, electric start, wet sump');

// Firing as individual cylinder phases (1-2-4-3)
ok(Array.isArray(fz6.engine.firing) && fz6.engine.firing.length === 4, 'four individual firing phases');
ok(JSON.stringify(fz6.engine.firing) === JSON.stringify(physical.firing), 'firing phases match engineDef');
ok(JSON.stringify(fz6.engine.firing) === JSON.stringify([0, 180, 540, 360]), 'phases [0,180,540,360] indexed by cylinder #1..#4');
ok(fz6.engine.firing_order === '1-2-4-3', 'firing order 1-2-4-3');
ok(new Set(fz6.engine.firing).size === 4 && fz6.engine.firing.every((p) => p % 180 === 0), 'phases are distinct 180° steps');
const orderFromPhases = fz6.engine.firing.map((p, i) => [p, i + 1]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('-');
ok(orderFromPhases === '1-2-4-3', `sorted cylinder phases give firing order ${orderFromPhases}`);

// Valve timing (calibrated estimate at 1 mm lift)
ok(Object.isFrozen(fz6ValveTimingDeg), 'valve timing object frozen');
ok(fz6ValveTimingDeg.ivo === 360 - physical.timing.ivo && fz6ValveTimingDeg.ivc === 540 + physical.timing.ivc, 'intake timing derived from engineDef');
ok(fz6ValveTimingDeg.evo === 180 - physical.timing.evo && fz6ValveTimingDeg.evc === 360 + physical.timing.evc, 'exhaust timing derived from engineDef');
ok(JSON.stringify(fz6ValveTimingDeg) === JSON.stringify({ ivo: 321, ivc: 595, evo: 133, evc: 379 }), 'exported timing 321/595/133/379 deg');
ok(fz6.estimated.includes('fz6ValveTimingDeg'), 'valve timing listed as estimated');

// Estimated torque curve: anchored to published peaks, units Nm at rpm
const curve = fz6.engine.torque_curve;
ok(curve.length >= 10, 'torque curve has full rpm range');
for (let i = 0; i < curve.length; i++) {
  ok(curve[i][1] > 0 && curve[i][0] > 0, `positive curve point at ${curve[i][0]} rpm`);
  if (i) ok(curve[i][0] > curve[i - 1][0], `rpm ascending at index ${i}`);
}
ok(curve[0][0] === fz6.engine.idle_rpm && curve[curve.length - 1][0] === fz6.engine.limiter_rpm, 'curve spans idle to limiter');
const peakTorque = curve.reduce((a, b) => (b[1] > a[1] ? b : a));
close(peakTorque[1], 63.1, 1e-9, 'curve peak torque 63.1 Nm');
ok(peakTorque[0] === 10000, 'peak torque at 10,000 rpm');
const powerPoints = curve.map(([rpm, nm]) => ({ rpm, kw: nm * rpm / 9549.2965855137 }));
const peakPower = powerPoints.reduce((a, b) => (b.kw > a.kw ? b : a));
close(peakPower.kw, 72, 0.02, 'curve peak power 72 kW');
ok(peakPower.rpm === 12000, 'peak power at 12,000 rpm');
const ratedTorqueAtPeakPower = 72 * 9549.2965855137 / 12000;
close(curve.find(([r]) => r === 12000)[1], ratedTorqueAtPeakPower, 0.05, 'curve point at 12,000 rpm agrees with 72 kW');
ok(fz6.estimated.includes('engine.torque_curve'), 'torque curve listed as estimated');
ok(fz6.sourceTags.torque_curve.includes('estimated'), 'torque curve source tag estimated');

// Transmission: real tooth pairs, primary 44:86, final 16/46
ok(JSON.stringify(fz6.transmission.primary_teeth) === JSON.stringify([44, 86]), 'primary teeth [44,86]');
ok(JSON.stringify(fz6.transmission.primary_teeth) === JSON.stringify(physical.primaryTeeth), 'primary teeth match engineDef');
close(fz6.transmission.primary_ratio, 86 / 44, 1e-12, 'primary ratio 86/44 exact');
ok(fz6.transmission.final_drive.front === 16 && fz6.transmission.final_drive.rear === 46, 'final drive 16/46');
close(fz6.transmission.final_drive_ratio, 46 / 16, 1e-12, 'final ratio 46/16 = 2.875');
const manualGearTeeth = ['13:37', '19:37', '18:28', '24:32', '21:25', '24:26'];
ok(JSON.stringify(fz6.transmission.gear_teeth) === JSON.stringify(manualGearTeeth), 'real gear tooth pairs 13:37 etc.');
for (let i = 0; i < 6; i++) {
  const [drive, driven] = fz6.transmission.gear_teeth[i].split(':').map(Number);
  ok(drive > 0 && driven > 0 && /^\d+:\d+$/.test(fz6.transmission.gear_teeth[i]), `gear ${i + 1} string is drive:driven teeth`);
  close(fz6.transmission.ratios[i], driven / drive, 1e-12, `gear ${i + 1} ratio = teeth`);
  close(fz6.transmission.ratios[i], [37 / 13, 37 / 19, 28 / 18, 32 / 24, 25 / 21, 26 / 24][i], 1e-12, `gear ${i + 1} matches SM tooth ratio`);
}
ok(/50V4/.test(fz6.transmission.chain) && /118/.test(fz6.transmission.chain), 'DAIDO 50V4 118-link chain');
const overall = fz6.transmission.ratios.map((r) => fz6.transmission.primary_ratio * r * fz6.transmission.final_drive_ratio);
const documentedOverall = [15.997, 10.945, 8.743, 7.494, 6.691, 6.089];
for (let i = 0; i < 6; i++) close(overall[i], documentedOverall[i], 0.01, `overall ratio gear ${i + 1}`);
const speedAt = (rpm) => (rpm / overall[5]) * 2 * Math.PI * fz6.wheels.rear_radius_m * 0.06;
close(speedAt(12000), 234.0, 0.6, '6th gear at 12,000 rpm gives ~234 km/h');
close(speedAt(14000), 273.0, 0.8, '6th gear at 14,000 rpm gives ~273 km/h');

// Service and chassis match documented 2005 EU/UK non-ABS values
ok(fz6.chassis.wet_weight_kg === 207, 'wet weight 207 kg');
ok(fz6.chassis.dry_weight_kg === 187 && fz6.chassis.fuel_l === 19.4, 'dry 187 kg (brochure) and 19.4 L tank');
ok(fz6.chassis.length_mm === 2095 && fz6.chassis.width_mm === 750 && fz6.chassis.height_mm === 1215, 'overall dimensions 2095×750×1215 mm');
ok(fz6.chassis.wheelbase_mm === 1440 && fz6.chassis.seat_height_mm === 795 && fz6.chassis.ground_clearance_mm === 145, 'wheelbase/seat/clearance 1440/795/145');
ok(fz6.chassis.rake_deg === 25 && fz6.chassis.trail_mm === 97.5, 'caster 25° / trail 97.5 mm');
ok(/Diamond/.test(fz6.chassis.frame) && /aluminium/.test(fz6.chassis.frame), 'CF die-cast aluminium diamond frame');
ok(fz6.service.engine_oil_l === 2.8 && fz6.service.engine_oil_no_filter_l === 2.5 && fz6.service.engine_oil_total_l === 3.4, 'engine oil capacities 2.8/2.5/3.4 L');
ok(fz6.service.coolant_l === 2.0 && fz6.service.fuel_reserve_l === 3.6, 'coolant 2.0 L and 3.6 L reserve');
ok(JSON.stringify(fz6.service.valve_clearance_in_mm) === JSON.stringify([0.13, 0.20]), 'intake clearance 0.13–0.20 mm');
ok(JSON.stringify(fz6.service.valve_clearance_ex_mm) === JSON.stringify([0.23, 0.30]), 'exhaust clearance 0.23–0.30 mm');
ok(fz6.service.fork_oil_ml === 467 && fz6.service.fork_oil_level_mm === 134, 'fork oil 467 ml/leg, 134 mm level');
ok(fz6.service.spark_plug_gap_mm === 0.65 && /CR9EK/.test(fz6.service.spark_plug), 'CR9EK plugs, 0.65 mm gap');
ok(fz6.service.tyre_pressure_bar.front === 2.5 && fz6.service.tyre_pressure_bar.rear === 2.9, 'loaded tyre pressures 2.5/2.9 bar');

// Suspension, wheels and non-ABS brakes
ok(fz6.suspension.front.dia_mm === 43 && fz6.suspension.front.travel_mm === 130, '43 mm fork, 130 mm travel');
ok(fz6.suspension.front.spring_free_length_mm === 354 && fz6.suspension.front.fork_pitch_mm === 210, 'fork spring 354 mm and pitch 210 mm');
ok(fz6.suspension.rear.travel_mm === 130 && fz6.suspension.rear.stroke_mm === 50 && fz6.suspension.rear.linkage === false, 'link-less Monocross, 130 mm travel, 50 mm stroke');
ok(fz6.suspension.rear.spring_free_length_mm === 185 && fz6.suspension.rear.spring_installed_length_mm === 172, 'rear spring 185/172 mm');
ok(fz6.suspension.rear.swingarm_length_mm === 590, '590 mm swingarm');
ok(/120\/70 ZR17/.test(fz6.wheels.front_tire) && /180\/55 ZR17/.test(fz6.wheels.rear_tire), 'tyres 120/70 and 180/55 ZR17');
ok(/MT3\.50/.test(fz6.wheels.front_rim) && /MT5\.50/.test(fz6.wheels.rear_rim), 'rims 17×MT3.50 / MT5.50');
close(fz6.wheels.front_radius_m, 0.5998 / 2, 1e-12, 'front nominal radius 0.2999 m');
close(fz6.wheels.rear_radius_m, 0.6298 / 2, 1e-12, 'rear nominal radius 0.3149 m');
ok(fz6.brakes.abs === false && fz6.brakes.front.abs === false && fz6.brakes.rear.abs === false, 'non-ABS variant');
ok(fz6.brakes.front.disc_mm === 298 && fz6.brakes.front.pistons === 4 && fz6.brakes.front.discs === 2, 'front dual 298 mm four-piston discs');
ok(fz6.brakes.rear.disc_mm === 245 && fz6.brakes.rear.pistons === 1, 'rear 245 mm single-piston disc');
ok(fz6.electrical.generator_w === 310 && /GT12B-4/.test(fz6.electrical.battery) && /H4/.test(fz6.electrical.headlight), 'electrical 310 W, GT12B-4 battery, halogen headlight');

// Paint sets match colours.json and the 2005 wheel rule
const colours = JSON.parse(fs.readFileSync('research/yamaha-fz6-fazer/colours.json', 'utf8'));
const code = (abbrev) => colours.colourCodes.find((c) => c.abbrev === abbrev);
ok(code('DPBML').colourCode === '0865' && code('DNMB').colourCode === '0853' && code('BS4').colourCode === '0820', '2005 A/B/C colour codes 0865/0853/0820');
ok(code('SL').colourCode === '0035' && code('LGB').colourCode === '0098', 'wheel finish codes SL 0035 / LGB 0098');
ok(/\bA\b.*Galaxy Blue.*DPBML 0865.*silver wheels.*SL 0035/i.test(fz6.colors[0].name), 'paint 0 is A Galaxy Blue with silver wheels');
ok(/\bB\b.*Diamond Black.*DNMB 0853.*low-gloss black wheels.*LGB 0098/i.test(fz6.colors[1].name), 'paint 1 is B Diamond Black with LGB wheels');
ok(/\bC\b.*Silver Storm.*BS4 0820.*low-gloss black wheels.*LGB 0098/i.test(fz6.colors[2].name), 'paint 2 is C Silver Storm with LGB wheels');
ok(fz6.colors[0].primary === code('DPBML').rgbHint.hex, 'colour A primary matches research rgbHint');
ok(fz6.colors[1].primary === code('DNMB').rgbHint.hex, 'colour B primary matches research rgbHint');
ok(fz6.colors[2].primary === code('BS4').rgbHint.hex, 'colour C primary matches research rgbHint');
ok(fz6.colors[0].rims === code('SL').rgbHint.hex, 'A rims use SL silver hex');
ok(fz6.colors[1].rims === code('LGB').rgbHint.hex && fz6.colors[2].rims === code('LGB').rgbHint.hex, 'B/C rims use LGB low-gloss black hex');

// Agreement with research service-data.json
const svc = JSON.parse(fs.readFileSync('research/yamaha-fz6-fazer/service-data.json', 'utf8'));
const rows = Object.values(svc.sections).flat();
const findRow = (item, group = null) => rows.find((r) => r.item === item && (!group || String(r.group || '').includes(group)));
const expectRow = (item, group, value, tol = 1e-9) => {
  const r = findRow(item, group);
  ok(!!r, `service-data has row ${group}/${item}`);
  if (r && typeof value === 'number') close(r.value, value, tol, `service-data ${item}`);
  else if (r) ok(String(r.value ?? r.standard).includes(value), `service-data ${item} mentions ${value}`);
};
expectRow('Bore', 'Engine', 65.5);
expectRow('Stroke', 'Engine', 44.5);
expectRow('Compression ratio', 'Engine', 12.2);
expectRow('Overall length', 'Dimensions', 2095);
expectRow('Wet (with oil and a full fuel tank)', 'Weight', 207);
expectRow('Maximum power (brochure 2004)', 'engine', 72);
expectRow('Maximum torque (brochure 2004)', 'engine', 63.1);
expectRow('1st gear', 'Transmission/Gear ratios', 2.846, 0.001);
expectRow('6th gear', 'Transmission/Gear ratios', 1.083, 0.001);
expectRow('Primary reduction ratio', 'Transmission', 1.955, 0.001);
expectRow('Secondary reduction ratio', 'Transmission', 2.875);
expectRow('Front fork travel', 'Front suspension', 130);
expectRow('Rear shock absorber assembly travel', 'Rear suspension', 50);
expectRow('Link quantity', 'Drive chain', '118');
expectRow('Oil quantity, with oil filter cartridge replacement', 'Engine oil', 2.8);
expectRow('Radiator capacity', 'Cooling system', 2.0);

// Hard points coordinate with src/bikes/fz6/layout.js
const L = makeLayout();
close(fz6.engine.crank_center_m[0], L.crank.x, 1e-12, 'crank x matches layout');
close(fz6.engine.crank_center_m[1], L.crank.y, 1e-12, 'crank y matches layout');
close(fz6.engine.crank_center_m[2], L.crank.z, 1e-12, 'crank z matches layout');
close(fz6.engine.cylinder_tilt_deg, L.tilt * 180 / Math.PI, 1e-9, 'cylinder tilt matches layout');
ok(near(fz6.chassis.wheelbase_mm, L.WB * 1000, 1e-9), 'wheelbase matches layout');
ok(near(fz6.chassis.rake_deg, L.rakeDeg, 1e-12) && near(fz6.chassis.trail_mm, L.trail * 1000, 1e-9), 'rake/trail match layout');
close(fz6.wheels.front_radius_m, L.rF, 1e-12, 'front radius matches layout');
close(fz6.wheels.rear_radius_m, L.rR, 1e-12, 'rear radius matches layout');
close(fz6.transmission.final_drive.front, L.sprocketF, 1e-12, 'front sprocket matches layout');
close(fz6.transmission.final_drive.rear, L.sprocketR, 1e-12, 'rear sprocket matches layout');
for (const [label, got, v] of [
  ['outlet_m', fz6.sound.outlet_m, L.outlet],
  ['outlet_b_m', fz6.sound.outlet_b_m, L.outlets[0]],
  ['outlets_m[0]', fz6.sound.outlets_m[0], L.outlets[0]],
  ['outlets_m[1]', fz6.sound.outlets_m[1], L.outlets[1]],
]) {
  close(got[0], v.x, 1e-12, `${label} x matches layout`);
  close(got[1], v.y, 1e-12, `${label} y matches layout`);
  close(got[2], v.z, 1e-12, `${label} z matches layout`);
}

// Twin-outlet stock exhaust and audio-network integration
ok(fz6.sound.stockExhaustId === 'fz6-stock', 'stockExhaustId fz6-stock');
ok(fz6.sound.exhaust === 'dual' && fz6.sound.outlets === 2, 'twin exhaust outlets declared');
ok(fz6.sound.outlets_m.length === 2 && near(fz6.sound.outlet_m[2], -fz6.sound.outlet_b_m[2], 1e-12), 'two symmetric outlets at ±z');
ok(near(fz6.sound.outlet_m[0], physical.pos.outlet[0], 1e-12) && near(fz6.sound.outlet_m[1], physical.pos.outlet[1], 1e-12), 'outlet x/y agree with engineDef');
close(fz6.sound.outlet_m[2], physical.pos.outlet[2], 0.01, 'outlet z agrees with engineDef within layout refinement');
const exOptions = multiNetworkOptions('fz6');
const stock = exOptions.find((o) => o.id === fz6.sound.stockExhaustId);
ok(!!stock && stock.kind === 'stock', 'stock exhaust exists in actual repo FZ6 network options');
ok(stock.weightKg === fz6.sound.stock_exhaust_weight_kg && stock.weightKg === 5.9, 'stock exhaust weight 5.9 kg matches repo exhaust data');
const wired = engineFor('fz6', fz6);
ok(wired.id === 'fz6' && wired.idle === fz6.engine.idle_rpm && wired.redline === fz6.engine.redline_rpm && wired.limiter === fz6.engine.limiter_rpm, 'engineFor picks up idle/redline/limiter from fz6 data');
ok(JSON.stringify(wired.pos.outlet) === JSON.stringify(fz6.sound.outlet_m), 'engineFor carries outlet_m into physical engine position');
ok(JSON.stringify(wired.pos.outletB) === JSON.stringify(fz6.sound.outlet_b_m), 'second audio source follows the left silencer tip');
assert.notStrictEqual(wired.pos.outletB, fz6.sound.outlet_b_m);
ok(JSON.stringify(wired.torqueCurve) === JSON.stringify(fz6.engine.torque_curve), 'engineFor carries torque_curve');
close(wired.primaryRatio, fz6.transmission.primary_ratio, 1e-12, 'engineFor carries primary ratio');
close(wired.finalDrive.rear / wired.finalDrive.front, fz6.transmission.final_drive_ratio, 1e-12, 'engineFor carries final drive');

// Sources and estimate coverage
ok(fz6.sources.some((s) => s.includes('MODELING-SHEET.md')) && fz6.sources.some((s) => s.includes('VERIFICATION.md')) && fz6.sources.some((s) => s.includes('service-data.json')), 'sources cite research documentation and extracts');
ok(fz6.sources.some((s) => s.includes('5vx-28197-10')) && fz6.sources.some((s) => s.includes('networks-multi.js')), 'sources cite service manual and repo exhaust data');
ok(fz6.sourceTags && fz6.sourceTags.engine.includes('oem-manual') && fz6.sourceTags.engine.includes('CAL'), 'engine source tags include OEM manual and CAL');
for (const p of ['engine.torque_curve', 'engine.conrod_mm', 'engine.cylinder_tilt_deg', 'engine.inertia_kgm2', 'engine.limiter_rpm', 'sound.outlet_m', 'colors[0]', 'colors[1]', 'colors[2]']) {
  ok(fz6.estimated.includes(p), `estimated list covers ${p}`);
}

console.log(`\n${n} Yamaha FZ6-S Fazer S1 (5VX6) data checks passed`);
