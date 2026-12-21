import assert from 'node:assert/strict';
import { SPECS } from '../src/data/specs.js';
import { measurementSource } from '../src/data/measurement-sources.js';

const wheelbases = {
  xr650r: ['manual', /1-4.*ED\/DK/],
  xr650l: ['manual', /2002 and 2018/],
  xt600: ['manual', /2KF-SI1/],
  dr650se: ['manual', /standard-height/],
  nx650: ['manual', /US.*1,442/],
  tomos_apn6: ['manual', /TN-APN6.*18-inch/],
  tomos_a35: ['estimate', /A3-family/],
  sm610: ['manual', /8000 A7918/],
  sx125: ['reference', /KTB00.*1,425/],
  vit401g1: ['manual', /1,357 ±15\.5/],
  fz6: ['manual', /SM04.*2-1/],
  vit401g2: ['manual', /OM24.*1,368/],
  f900xr: ['manufacturer', /PK2019.*1,535/],
};

function check(id, path, kind, detail) {
  const result = measurementSource(SPECS[id], path);
  assert.equal(result.kind, kind, id + ' ' + path);
  assert.equal(typeof result.label, 'string', id + ' ' + path);
  assert.match(result.detail, detail, id + ' ' + path);
}

assert.deepEqual(Object.keys(SPECS).sort(), Object.keys(wheelbases).sort());
for (const [id, [kind, detail]] of Object.entries(wheelbases)) {
  check(id, 'chassis.wheelbase_mm', kind, detail);
  assert.equal(measurementSource(SPECS[id], 'invented.path').kind, 'model');
  assert.equal(measurementSource(SPECS[id], 'engine.torque_curve[0][1]').kind, 'estimate');
  for (const entry of SPECS[id].estimated) {
    const [path] = entry.split(' (', 1);
    assert.equal(measurementSource(SPECS[id], path).kind, 'estimate', id + ' ' + path);
  }
  for (const path of ['engine.bore_mm', 'engine.stroke_mm', 'engine.power_hp', 'engine.torque_nm', 'chassis.seat_height_mm']) {
    assert.equal(typeof path.split('.').reduce((value, key) => value[key], SPECS[id]), 'number');
    assert.notEqual(measurementSource(SPECS[id], path).kind, 'model', id + ' ' + path);
  }
}

check('tomos_apn6', 'engine.power_hp', 'manufacturer', /1\.85 kW/);
check('tomos_apn6', 'chassis.seat_height_mm', 'estimate', /line art/);
check('tomos_a35', 'engine.bore_mm', 'manual', /WM-A35/);
for (const id of ['nx650', 'tomos_a35', 'vit401g2']) {
  const pair = measurementSource(SPECS[id], 'transmission.final_drive');
  assert.notEqual(pair.kind, 'model');
  for (const component of ['front', 'rear']) {
    assert.deepEqual(pair, measurementSource(SPECS[id], 'transmission.final_drive.' + component));
  }
}
check('tomos_a35', 'brakes.front.drum_mm', 'manual', /p\. 49/);
check('xr650l', 'engine.torque_nm', 'estimate', /spec databases/);
check('xt600', 'chassis.width_mm', 'secondary', /845 mm.*885 mm/);
check('dr650se', 'brakes.rear.pistons', 'reference', /twin-piston.*single-piston/);
check('nx650', 'brakes.rear.disc_mm', 'estimate', /fan site/);
check('nx650', 'brakes.rear.pistons', 'catalogue', /F__1300/);
check('nx650', 'chassis.width_mm', 'estimate', /890 mm/);
check('sx125', 'engine.power_rpm', 'secondary', /Visordown/);
check('sm610', 'brakes.rear.disc_mm', 'manual', /220 mm.*240 mm/);
check('vit401g1', 'engine.power_rpm', 'derived', /4,500 rpm/);
check('vit401g2', 'engine.power_rpm', 'derived', /4,250 rpm/);
check('vit401g2', 'engine.torque_rpm', 'estimate', /1000PS/);
check('fz6', 'engine.torque_rpm', 'estimate', /10,000 rpm/);
check('f900xr', 'chassis.rake_deg', 'derived', /offset and trail/);
check('f900xr', 'chassis.height_mm', 'estimate', /1,320–1,420/);
check('f900xr', 'engine.redline_rpm', 'manual', /RM-0K21-1119/);
check('f900xr', 'engine.conrod_mm', 'estimate', /Marked as estimated/);
check('f900xr', 'engine.crank_center_m[0]', 'estimate', /Marked as estimated/);
check('f900xr', 'engine.sourceTags', 'model', /without a field-level source/);

const override = { ...SPECS.f900xr, estimated: ['chassis (garage variation)'] };
assert.equal(measurementSource(override, 'chassis.wheelbase_mm').kind, 'estimate');
assert.match(measurementSource(override, 'chassis.wheelbase_mm').detail, /PK2019/);
assert.equal(measurementSource(override, 'chassisOther').kind, 'model');
assert.equal(measurementSource({ id: 'toString' }, 'toString').kind, 'model');
assert.equal(measurementSource(undefined, 'engine.bore_mm').kind, 'model');

console.log('Measurement sources verified for all 13 registered motorcycles');
