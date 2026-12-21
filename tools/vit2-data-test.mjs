// Node regression test for the Gen 2 Husqvarna Vitpilen 401 (MY2024+ EU) data module.
//   node tools/vit2-data-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compileConfig, exhaustOptions } from '../src/audio/physical/config.js';
import { engineDef, engineFor } from '../src/audio/physical/bikes.js';
import { makeLayout } from '../src/bikes/vit401g2/layout.js';
import { vit401g2, vit401g2ValveTimingDeg } from '../src/data/vit401g2.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const close = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${a} ~ ${b})`);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const base = 'research/husqvarna-vitpilen401/';
const svc = readJson(base + 'service-data.json');
const dims = readJson(base + 'dimensions.json');
const colours = readJson(base + 'colours.json');
const sound = readJson(base + 'sound-exhaust.json');
const dyno = readJson(base + 'text/dyno-digitised.json').gen2_2024_cycleworld;
const svcRows = Object.values(svc.sections).flat();
const svcFind = (item, gen = 'Gen 2') => svcRows.find((r) => r.item === item && (String(r.applies || '').includes(gen) || /both generations/i.test(String(r.applies || ''))));
const dim = (key) => dims.entries.find((e) => e.key === key);

// Identity / target variant
ok(vit401g2.id === 'vit401g2' && vit401g2.name === 'Husqvarna Vitpilen 401 Gen 2' && vit401g2.maker === 'Husqvarna', 'id, name and maker');
ok(/MY2024\+/.test(vit401g2.years) && /Gen 2/.test(vit401g2.years) && /399/.test(vit401g2.variant), 'MY2024+ Gen 2 399 cc variant');
ok(vit401g2.market === 'EU' && /2024/.test(vit401g2.modelCode), 'EU MY2024+ identity');
ok(vit401g2.transmission.gears === 6, 'six gears');

// Engine physical values match engineDef('vit401g2') and source data
const physical = engineDef('vit401g2');
ok(!!physical && physical.bore === 89 && physical.stroke === 64 && physical.cr === 12.59, 'engineDef(vit401g2) is 89×64 12.59');
ok(vit401g2.engine.cycle === 4 && vit401g2.engine.bore_mm === physical.bore && vit401g2.engine.stroke_mm === physical.stroke, 'bore/stroke 89×64');
close(vit401g2.engine.displacement_cc, Math.PI / 4 * 89 ** 2 * 64 / 1000, 1e-9, 'displacement from bore/stroke');
close(vit401g2.engine.displacement_cc, 398.2, 0.15, 'displacement ~398.2 cc (399 class)');
ok(vit401g2.engine.compression === physical.cr && vit401g2.engine.compression === 12.59, 'compression 12.59:1');
ok(vit401g2.engine.valves === 4 && vit401g2.engine.valves === physical.valves.nIn + physical.valves.nEx, 'DOHC four valves');
ok(vit401g2.engine.power_rpm === 8500 && vit401g2.engine.torque_rpm === 7000, 'rated rpms 8500 / 7000');
close(vit401g2.engine.power_hp, 33 / 0.7457, 1e-12, '33 kW converted to mechanical hp');
ok(vit401g2.engine.torque_nm === 39, 'rated torque 39 Nm');
ok(vit401g2.engine.idle_rpm === physical.idle && vit401g2.engine.redline_rpm === physical.redline && vit401g2.engine.limiter_rpm === physical.limiter, 'idle/redline/limiter match engineDef');
ok(vit401g2.engine.idle_rpm === 1600 && vit401g2.engine.redline_rpm === 9500 && vit401g2.engine.limiter_rpm === 10400, 'idle 1600, redline 9500, limiter 10400');
ok(vit401g2.engine.valve_lift_in_mm === physical.valves.liftIn && vit401g2.engine.valve_lift_ex_mm === physical.valves.liftEx, 'valve lifts match engineDef');
ok(vit401g2.engine.valve_head_in_mm === 36 && vit401g2.engine.valve_head_ex_mm === 29, 'valve head diameters 36/29 mm');
ok(vit401g2.engine.cylinder_tilt_deg === 14, 'cylinder tilt 14 deg');
ok(JSON.stringify(vit401g2.engine.crank_center_m) === JSON.stringify([0.822, 0.355, 0]), 'crank centre [0.822, 0.355, 0]');
ok(vit401g2.engine.inertia_kgm2 === physical.J, 'crank inertia matches engineDef');
ok(vit401g2.engine.balancer === (physical.balanceShafts > 0) && vit401g2.engine.balancer === true, 'balancer shaft present');
ok(/Dell.?Orto/.test(vit401g2.engine.carb) && /46 mm/.test(vit401g2.engine.carb) && /ride-by-wire/.test(vit401g2.engine.carb), "Dell'Orto 46 mm ride-by-wire");
ok(vit401g2.engine.cooling === 'liquid' && vit401g2.engine.starter === 'electric' && vit401g2.engine.oil_system === 'wet-sump', 'liquid, electric start, wet sump');
ok(vit401g2.engine.conrod_mm === physical.rod, 'conrod matches engineDef estimate');
ok(svcFind('Spark plug').value === 'BOSCH VR6NEU' && /Bosch VR6NEU/.test(vit401g2.service.spark_plug), 'VR6NEU recorded');

// Valve timing scalar follows engineDef
ok(Object.isFrozen(vit401g2ValveTimingDeg), 'valve timing frozen');
ok(vit401g2ValveTimingDeg.ivo === 360 - physical.timing.ivo && vit401g2ValveTimingDeg.ivc === 540 + physical.timing.ivc, 'intake timing derived from engineDef');
ok(vit401g2ValveTimingDeg.evo === 180 - physical.timing.evo && vit401g2ValveTimingDeg.evc === 360 + physical.timing.evc, 'exhaust timing derived from engineDef');
ok(JSON.stringify(vit401g2ValveTimingDeg) === JSON.stringify({ ivo: 351, ivc: 591, evo: 134, evc: 367 }), 'exported timing 351/591/134/367 deg');

// Keep reliable wheel measurements separate from the modelled crank curve.
const rawTorque = dyno.torque.samples250rpm.filter(([rpm]) => rpm >= 5500);
const curve = vit401g2.engine.torque_curve;
const scale = 39 / Math.max(...rawTorque.map(([, t]) => t));
const byRpm = new Map(curve);
assert.equal(curve[0][0], physical.idle);
assert.equal(curve.at(-1)[0], physical.limiter);
for (let i=0; i<curve.length; i++) {
  const [rpm,nm]=curve[i];
  ok(nm>0 && nm<=39, 'bounded positive torque at '+rpm);
  if (i) ok(rpm > curve[i-1][0], 'rpm ascending at index '+i);
}
for (const [rpm, nm] of [[1600,28], [2250,29.4], [3000,34], [4000,33.9], [5000,33]]) {
  close(byRpm.get(rpm),nm,0.1,'low-speed physical-model anchor '+rpm);
}
for (const [rpm,raw] of rawTorque) {
  const gain = byRpm.get(rpm) / (scale * raw);
  ok(Math.abs(gain-1) <= (rpm < 8000 ? 0.011 : 0.065), 'shape error at '+rpm);
}
close(byRpm.get(7000),39,1e-9,'crank torque at 7000');
const peakPower = curve.map(([rpm, nm]) => ({ rpm, kw: nm * rpm * Math.PI / 30000 })).reduce((a, b) => (b.kw > a.kw ? b : a));
close(peakPower.kw,33,0.01,'crank power peak kW');
assert.equal(peakPower.rpm,8500);
ok(/rear-wheel/i.test(vit401g2.engine.notes) && /not a published crank curve/i.test(vit401g2.engine.notes), 'notes distinguish rear-wheel source from crank');
ok(/23\.90 lb-ft/.test(vit401g2.engine.notes) && /38\.92 hp/.test(vit401g2.engine.notes), 'raw wheel peaks recorded distinctly from crank rating');
ok(/5,500 rpm/.test(vit401g2.engine.notes) && /unreliable|invalid/i.test(vit401g2.engine.notes), 'low-rpm dyno invalidity flagged');
ok(vit401g2.estimated.includes('engine.torque_curve') && vit401g2.sourceTags.torque_curve.includes('estimated'), 'torque curve labelled estimated');

// Transmission: exact OEM teeth and 14/43 final, 118 links
ok(JSON.stringify(vit401g2.transmission.primary_teeth) === JSON.stringify([33, 86]), 'primary teeth 33:86');
ok(JSON.stringify(vit401g2.transmission.primary_teeth) === JSON.stringify(physical.primaryTeeth), 'primary teeth match engineDef');
close(vit401g2.transmission.primary_ratio, 86 / 33, 1e-12, 'primary ratio 86/33');
const pairs = ['12:32', '14:26', '19:27', '21:24', '23:22', '25:21'];
ok(JSON.stringify(vit401g2.transmission.gear_teeth) === JSON.stringify(pairs), 'six OEM gear pairs');
for (let i = 0; i < 6; i++) {
  const [drive, driven] = pairs[i].split(':').map(Number);
  close(vit401g2.transmission.ratios[i], driven / drive, 1e-12, `gear ${i + 1} tooth ratio`);
  const row = svcRows.find((r) => r.item.startsWith(`Gear ratio ${i + 1}th gear`) || r.item.startsWith(`Gear ratio ${['1st', '2nd', '3rd', '4th', '5th', '6th'][i]} gear`));
  ok(!!row && row.value.teeth === pairs[i], `service-data gear ${i + 1} ${pairs[i]}`);
}
ok(vit401g2.transmission.final_drive.front === 14 && vit401g2.transmission.final_drive.rear === 43, 'final drive 14/43');
close(vit401g2.transmission.final_drive_ratio, 43 / 14, 1e-12, 'final ratio 43/14');
ok(svcRows.some((r) => /Final drive Gen 2/.test(r.item) && r.value.front === 14 && r.value.rear === 43 && r.value.chainLinks === 118), 'service-data Gen 2 final 14/43 118 links');
ok(/118/.test(vit401g2.transmission.chain) && /520/.test(vit401g2.transmission.chain), '520 chain 118 links');
ok(/15:45/.test(vit401g2.transmission.notes) && /BA26/.test(vit401g2.transmission.notes), 'OM 15/45 conflict documented');
const overall = vit401g2.transmission.ratios.map((r) => vit401g2.transmission.primary_ratio * r * vit401g2.transmission.final_drive_ratio);
const documentedOverall = [21.345, 14.865, 11.375, 9.148, 7.656, 6.724];
for (let i = 0; i < 6; i++) close(overall[i], documentedOverall[i], 0.002, `overall ratio gear ${i + 1}`);
const kmhPer1000 = (rpm) => (rpm / overall[5]) * 2 * Math.PI * vit401g2.wheels.rear_radius_m * 0.06;
close(kmhPer1000(1000), 17.15, 0.05, '6th gear 17.15 km/h per 1000 rpm');
close(kmhPer1000(9500), 162.9, 0.6, '6th at redline ~163 km/h');

// Service / chassis / suspension agree with research service-data and dimensions
const expectSvc = (item, re, gen = 'Gen 2') => {
  const r = svcFind(item, gen);
  const val = r && typeof r.value === 'object' ? JSON.stringify(r.value) : r?.value ?? r?.standard ?? '';
  ok(!!r && re.test(`${val} ${r.unit || ''}`.trim()), `service-data ${item} matches ${re}`);
};
expectSvc('Bore', /^89 mm/);
expectSvc('Stroke', /^64 mm/);
expectSvc('Compression ratio', /^12\.59/);
expectSvc('Idle speed', /1600/);
expectSvc('Engine oil', /^1\.5 l/);
expectSvc('Coolant', /^1 l/);
expectSvc('Total fuel tank capacity, approx.', /^13 l/);
expectSvc('Front brake', /4.piston/i);
expectSvc('Rear brake', /single-pot/i);
expectSvc('Brake disc diameter front', /^320 mm/);
expectSvc('Brake disc diameter rear', /^240 mm/);
expectSvc('Steering head angle', /^66/);
expectSvc('Steering head angle', /^66 deg/);
expectSvc('Fork length', /753 mm/);
expectSvc('Shock inbuilt (eye-to-eye) length', /326 mm/);
expectSvc('Fork spring rate (standard)', /6\.5/);
expectSvc('Shock spring rate (standard)', /62/);
expectSvc('Fork oil per leg', /420/);
expectSvc('Tyre pressure solo front', /^2 bar/);
expectSvc('Tyre pressure solo rear', /^2 bar/);
expectSvc('Run-in maximum engine speed (first 1,000 km)', /7500/);
ok(vit401g2.service.engine_oil_l === 1.5 && vit401g2.service.coolant_l === 1 && vit401g2.service.fuel_reserve_l === 1.5, 'oil 1.5 / coolant 1.0 / reserve 1.5 L');
ok(vit401g2.service.fork_oil_ml === 420 && vit401g2.service.fork_spring_with_spacer_mm === 357 && vit401g2.service.rear_shock_eye_to_eye_mm === 326, 'fork oil/spring and shock length');
ok(JSON.stringify(vit401g2.service.valve_clearance_in_mm) === JSON.stringify([0.1, 0.15]) && JSON.stringify(vit401g2.service.valve_clearance_ex_mm) === JSON.stringify([0.15, 0.2]), 'valve clearances');
ok(vit401g2.service.spark_plug_gap_mm === 1.0 && vit401g2.service.tyre_pressure_bar.front === 2.0 && vit401g2.service.tyre_pressure_bar.rear === 2.0, 'plug gap and tyre pressures');
ok(JSON.stringify(vit401g2.service.brake_disc_min_mm) === JSON.stringify({ front: 4.5, rear: 4.5 }), 'disc wear limits');
ok(JSON.stringify(vit401g2.service.shift_light_range_rpm) === JSON.stringify([7000, 10000]), 'Gen 2 shift-light range');
ok(vit401g2.chassis.wheelbase_mm === 1368 && vit401g2.chassis.seat_height_mm === 820 && dim('vehicle.wheelbase.gen2').value === 1368 && dim('vehicle.seat_height.gen2').value === 820, 'wheelbase 1368 / seat 820');
ok(vit401g2.chassis.rake_deg === 24 && dim('vehicle.steering_head_angle.gen2').value === 66 && dim('derived.rake.gen2').value === 24, 'rake 24 from 66 deg head angle');
ok(vit401g2.chassis.trail_mm === 95 && dim('secondary.trail.gen2').value === 95 && dim('secondary.trail.gen2').verified === false, 'secondary trail 95 mm labelled unverified');
ok(vit401g2.chassis.dry_weight_kg === 159.37 && dim('vehicle.mass_dry_no_fuel.gen2').value === 159.37, 'OM weight without fuel 159.37 kg');
ok(vit401g2.chassis.wet_weight_kg === 165 && /RDW/.test(vit401g2.chassis.notes), 'RDW running-order 165 kg and conflicts noted');
ok(vit401g2.chassis.fuel_l === 13 && vit401g2.chassis.length_mm === 2080 && vit401g2.chassis.width_mm === 820 && vit401g2.chassis.height_mm === 1050, 'tank 13 L; dimensions 2080×820×1050');
ok(vit401g2.chassis.ground_clearance_mm === 180, 'ground clearance 180 mm WEB25');
ok(vit401g2.chassis.top_speed_kmh === 160 && /RDW/.test(vit401g2.chassis.notes), 'RDW design speed 160');
ok(vit401g2.suspension.front.dia_mm === 43 && vit401g2.suspension.front.travel_mm === 150 && vit401g2.suspension.front.length_mm === 753, '43 mm fork, 150 mm travel, 753 mm');
ok(vit401g2.suspension.front.spring_rate_n_per_mm === 6.5 && vit401g2.suspension.front.oil_ml === 420, 'fork rate and oil');
ok(vit401g2.suspension.rear.travel_mm === 150 && vit401g2.suspension.rear.linkage === false && vit401g2.suspension.rear.eye_to_eye_mm === 326 && vit401g2.suspension.rear.spring_rate_n_per_mm === 62, 'rear direct shock 150/326/62');
ok(vit401g2.suspension.rear.static_sag_mm === 14 && vit401g2.suspension.rear.riding_sag_mm === 58 && vit401g2.suspension.rear.shock_stroke_mm === 60, 'rear sag and stroke');

// Wheels: Michelin road tyres, black six-spoke cast rims
ok(/110\/70 ZR 17/.test(vit401g2.wheels.front_tire) && /150\/60 ZR 17/.test(vit401g2.wheels.rear_tire) && /Michelin Power 6/.test(vit401g2.wheels.front_tire) && /Michelin Power 6/.test(vit401g2.wheels.rear_tire), 'Michelin Power 6 road tyres');
ok(/TL/.test(vit401g2.wheels.front_tire) && /TL/.test(vit401g2.wheels.rear_tire) && /tubeless/i.test(vit401g2.wheels.notes), 'tubeless on cast wheels');
ok(vit401g2.wheels.spokes_front === 6 && vit401g2.wheels.spokes_rear === 6 && /six-spoke/.test(vit401g2.wheels.front_rim) && /black/.test(vit401g2.wheels.front_rim), 'black six-spoke cast wheels');
ok(/3\.00/.test(vit401g2.wheels.front_rim) && /4\.00/.test(vit401g2.wheels.rear_rim) && dim('wheels.rim.gen2').value.join() === '3.00x17,4.00x17', 'rims 3.00/4.00 x 17');
close(vit401g2.wheels.front_radius_m, 0.5858 / 2, 1e-12, 'front nominal radius 0.2929 m');
close(vit401g2.wheels.rear_radius_m, 0.6118 / 2, 1e-12, 'rear nominal radius 0.3059 m');
ok(svcRows.some((r) => /Tyre make/.test(r.item) && r.value.front === 'Michelin Power 6' && r.value.rear === 'Michelin Power 6'), 'service-data Michelin Power 6');

// Brakes: ABS, right front rotor, 320/240, rear conflict flagged
ok(vit401g2.brakes.abs === true && vit401g2.brakes.front.abs === true && vit401g2.brakes.rear.abs === true, 'ABS standard on both brakes');
ok(vit401g2.brakes.front.disc_mm === 320 && vit401g2.brakes.front.pistons === 4 && vit401g2.brakes.front.side === 'right', 'front 320 four-piston on RIGHT');
ok(vit401g2.brakes.rear.disc_mm === 240 && vit401g2.brakes.rear.side === 'right', 'rear 240 mm on right');
ok(vit401g2.brakes.rear.pistons === 1 && /single-pot/.test(vit401g2.brakes.notes) && /twin-piston/.test(vit401g2.brakes.notes), 'rear piston conflict documented (OM single-pot vs MF24/WEB25 twin)');
ok(/RIGHT/.test(vit401g2.brakes.front.type) && /MF24/.test(vit401g2.brakes.notes), 'right rotor sourced to MF24/VERIFICATION');
ok(vit401g2.electrical.headlight === 'LED' && /etZ-9-bs/i.test(vit401g2.electrical.battery) && vit401g2.electrical.generator_w === 230, 'LED, ETZ-9-BS, 230 W');

// Paint sets: index 0 Midnight photo estimate, index 1 factory white/yellow; full schema + bronze cases
const colorKeys = 'accent,cases,fork,frame,name,primary,rims,seat,secondary,swingarm';
for (const [i, c] of vit401g2.colors.entries()) {
  ok(Object.keys(c).sort().join(',') === colorKeys, `paint ${i} schema incl. swingarm/fork/cases`);
  for (const k of ['primary', 'secondary', 'accent', 'frame', 'swingarm', 'fork', 'rims', 'seat', 'cases']) ok(/^#[0-9a-f]{6}$/i.test(c[k]), `colour ${i}.${k} is #rrggbb`);
  ok(c.frame === '#141719' && c.swingarm === '#141719' && c.fork === '#141719' && c.rims === '#141719' && c.seat === '#141719', `colour ${i} dark chassis/running gear`);
  ok(c.cases === '#b29484', `colour ${i} bronze engine cases`);
}
ok(vit401g2.colors.length === 2, 'two paint sets');
ok(/^Midnight · photo estimate$/.test(vit401g2.colors[0].name), 'index 0 clearly labelled photo estimate');
ok(vit401g2.colors[0].primary === '#25323e' && vit401g2.colors[0].secondary === '#141719', 'index 0 Midnight #25323e / #141719');
const [ar, ag, ab] = [1, 3, 5].map((i) => parseInt(vit401g2.colors[0].accent.slice(i, i + 2), 16));
ok(ar > 220 && ag > 220 && ab > 220 && Math.max(ar, ag, ab) - Math.min(ar, ag, ab) < 30, 'index 0 accent is light white numeral, not yellow');
ok(/Midnight/.test(colours.modelYearColours.find((r) => r.generation === 2).name) === false, 'Midnight is not claimed as an OEM name in research colours');
ok(/factory white.*yellow stripe/i.test(vit401g2.colors[1].name), 'index 1 factory white/yellow');
ok(vit401g2.colors[1].primary === '#eaeff0' && vit401g2.colors[1].accent === '#ffed69' && vit401g2.colors[1].secondary === '#141719', 'index 1 white/yellow/black hexes');
const gen2Scheme = colours.modelYearColours.find((r) => r.generation === 2);
ok(/white tank side covers/i.test(gen2Scheme.description) && /yellow diagonal stripe/i.test(gen2Scheme.description) && /black cast 6-spoke/.test(gen2Scheme.description) && /CCB/.test(gen2Scheme.description), 'research Gen 2 scheme agrees with index 1');
ok(colours.colourCodes.some((c) => c.code === 'ACA') && colours.colourCodes.some((c) => c.code === 'CCB') && colours.colourCodes.some((c) => c.code === 'JA'), 'fiche suffixes ACA/CCB/JA present');
ok(vit401g2.estimated.includes('colors') && vit401g2.estimated.includes('colors[0]') && vit401g2.estimated.includes('colors[1]'), 'both paints listed as estimates');

// Sound: one under-engine outlet matching engineDef, layout and actual physical network
ok(vit401g2.sound.stockExhaustId === 'vit401g2-stock' && vit401g2.sound.exhaust === 'single' && vit401g2.sound.outlets === 1, 'single stock exhaust id');
ok(Array.isArray(vit401g2.sound.outlet_m) && vit401g2.sound.outlet_m.length === 3 && vit401g2.sound.outlet_b_m === null, 'one outlet_m, no outlet_b');
ok(JSON.stringify(vit401g2.sound.outlets_m) === JSON.stringify([vit401g2.sound.outlet_m]), 'outlets_m has exactly one entry');
ok(/under-engine/i.test(vit401g2.sound.muffler) && /96305107000/.test(vit401g2.sound.muffler) && /96305050000/.test(vit401g2.sound.muffler) && /right/i.test(vit401g2.sound.muffler), 'under-engine exhaust parts and right outlet recorded');
ok(/93 dB\(A\).*4,250|4,250.*93 dB\(A\)/.test(vit401g2.sound.notes) && /93 dB\(A\)/.test(sound.exhaust.stock.gen2_2024_on.homologation), 'RDW 93 dB(A) @ 4250 rpm');
const exOpts = exhaustOptions('vit401g2');
ok(exOpts.some((o) => o.id === 'vit401g2-stock'), 'actual repo physical exhaust options include vit401g2-stock');
const compiled = compileConfig('vit401g2', vit401g2);
ok(compiled.engine.id === 'vit401g2' && compiled.exhaust?.meta?.optionId === 'vit401g2-stock', 'compileConfig builds actual stock exhaust network');
ok(compiled.intake?.meta?.intakeId === 'vit401g2-intake-stock', 'compileConfig builds actual front-duct intake network');
ok(/PIPE ASSEMBLY A 96305107000/.test(compiled.exhaust.meta.name) && /one-piece under-engine silencer/.test(compiled.exhaust.meta.assumptions.join(' ')), 'physical stock network is Gen 2 double-cat under-engine box');
ok(JSON.stringify(compiled.engine.pos.outlet) === JSON.stringify(vit401g2.sound.outlet_m), 'compiled engine outlet equals sound.outlet_m');
const wired = engineFor('vit401g2', vit401g2);
ok(wired.id === 'vit401g2' && wired.idle === 1600 && wired.limiter === 10400 && wired.redline === 9500, 'engineFor carries Gen 2 limits');
ok(JSON.stringify(wired.finalDrive) === JSON.stringify({ front: 14, rear: 43 }) && JSON.stringify(wired.ratios) === JSON.stringify(vit401g2.transmission.ratios), 'engineFor carries 14/43 and ratios');

// Key layout hard points from original Gen 2 layout.js
const L = makeLayout();
close(vit401g2.engine.crank_center_m[0], L.crank.x, 1e-12, 'crank x matches layout');
close(vit401g2.engine.crank_center_m[1], L.crank.y, 1e-12, 'crank y matches layout');
close(vit401g2.engine.crank_center_m[2], L.crank.z, 1e-12, 'crank z matches layout');
close(vit401g2.engine.cylinder_tilt_deg, L.tilt * 180 / Math.PI, 1e-9, 'cylinder tilt matches layout');
ok(vit401g2.chassis.wheelbase_mm === L.WB * 1000, 'wheelbase matches layout');
ok(vit401g2.chassis.rake_deg === L.rakeDeg && vit401g2.chassis.trail_mm === Math.round(L.trail * 1000), 'rake/trail match layout');
ok(vit401g2.chassis.seat_height_mm === L.seatH * 1000 && vit401g2.chassis.footpeg_height_mm === Math.round(L.peg.y * 1000), 'seat/peg height match layout');
ok(vit401g2.suspension.front.travel_mm === L.frontTravel * 1000 && vit401g2.suspension.rear.travel_mm === L.rearTravel * 1000, 'travel matches layout');
ok(vit401g2.suspension.front.length_mm === 753 && /32 mm offset|32 mm/.test(vit401g2.suspension.notes) === false && L.offset > 0, 'fork length and derived offset from layout');
close(vit401g2.wheels.front_radius_m, L.rF, 0.001, 'front radius matches layout');
close(vit401g2.wheels.rear_radius_m, L.rR, 0.001, 'rear radius matches layout');
ok(vit401g2.transmission.final_drive.front === L.sprocketF && vit401g2.transmission.final_drive.rear === L.sprocketR, 'sprockets match layout');
ok(JSON.stringify(vit401g2.sound.outlet_m) === JSON.stringify([L.outlet.x, L.outlet.y, L.outlet.z]), 'outlet matches layout');
ok(JSON.stringify(vit401g2.sound.outlet_m) === JSON.stringify(physical.pos.outlet), 'outlet matches engineDef');
ok(vit401g2.sound.outlet_m[2] > 0, 'outlet is on the right (+z)');
ok(/14\/43/.test(L.sprocketF + '/' + L.sprocketR), 'layout gearing 14/43');

console.log(`\n${n} Husqvarna Vitpilen 401 Gen 2 (MY2024+ EU) data checks passed`);
