// Verify the selectable BMW F 900 XR service references without network access.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import model from '../src/bikes/f900xr.js';
import {
  applyFiche, catalogue, fiche, groupedFiche, paintFiche, paintGroupedFiche, parentFiche,
} from '../src/bikes/f900xr/oem.js';

const research = new URL('../research/bmw-f900xr/', import.meta.url);
const read = file => JSON.parse(readFileSync(new URL(file, research), 'utf8'));
assert.equal(catalogue, 'f-900-xr-0k21-0k23-ece');
const parts = read('parts.json');
const early = parts.assemblies.filter(a => a.catalogue === catalogue);
const later = parts.assemblies.filter(a => a.catalogue === 'f-900-xr-25-0r01-0r03-ece');
assert.equal(early.length, 283);
assert.equal(early.reduce((count, a) => count + a.parts.length, 0), 1518);
assert.equal(later.length, 249);
const original = read(`fiche/${catalogue}/fiche.json`);
assert.equal(original.model, catalogue);
const assemblies = new Map(early.map(a => [a.code, a]));
const originalAssemblies = new Map(original.groups.flatMap(g => g.diagrams.map(a => [a.id, a])));
const referencedRows = new Set();

function checkRow(id, [partNo, location, label], isContext = false) {
  const match = /^f-900-xr-0k21-0k23-ece (\d{2}_[a-z0-9]{4}) #(\d{2})$/.exec(location);
  assert.ok(match, `${id} has an invalid early-catalogue location: ${location}`);
  const [, code, ref] = match;
  const assembly = assemblies.get(code);
  assert.ok(assembly, `${id} references missing early diagram ${code}`);
  assert.match(partNo, /^\d{4}[A-Z0-9]{7}$/);
  // Side, specification or finish may distinguish rows with the same callout.
  // The citation must resolve to one row by both callout and part number.
  const matches = assembly.parts.filter(r => r.ref === ref && r.partNo.replaceAll(' ', '') === partNo);
  assert.equal(matches.length, 1, `${id}: ${partNo} must resolve to one row at ${location}`);
  const originalAssembly = originalAssemblies.get(code);
  const originalRows = originalAssembly.rows.filter(r => r.ref === ref && r.partNo === partNo);
  assert.equal(originalRows.length, 1, `${id}: ${partNo} missing from original ${location}`);
  assert.equal(originalRows[0].name, matches[0].name);
  assert.ok(assembly.diagram, `${id}: missing diagram reference`);
  if (process.argv.includes('--diagrams')) {
    assert.ok(existsSync(new URL(assembly.diagram, research)), `${id}: diagram image is missing`);
  }
  if (isContext) assert.ok(label, `${id} requires a descriptive reference label`);
  if (!isContext) assert.doesNotMatch(matches[0].name, /\b(screw|bolt|washer|o-ring|circlip)\b/i);
  referencedRows.add(`${location} ${partNo}`);
}

for (const table of [fiche, ...paintFiche]) {
  for (const [id, entry] of Object.entries(table)) checkRow(id, entry);
}
for (const [id, entry] of Object.entries(parentFiche)) checkRow(id, entry, true);
for (const table of [groupedFiche, ...paintGroupedFiche]) {
  for (const [id, entries] of Object.entries(table)) {
    assert.ok(entries.length > 0);
    for (const entry of entries) checkRow(id, entry, true);
  }
}

// Check selected source decisions independently of the mapping tables.
const exact = {
  fork_inner_left: ['31429467921', '31_1866 #01'],
  fork_inner_right: ['31429467922', '31_1866 #02'],
  front_left_caliper: ['34118556205', '34_2289 #01'],
  front_right_caliper: ['34118556206', '34_2289 #02'],
  front_abs_ring: ['34529480186', '34_2530 #01'],
  rear_abs_ring: ['34529480186', '34_2531 #01'],
  front_abs_sensor: ['34528404803', '34_2530 #02'],
  rear_abs_sensor: ['34528404803', '34_2531 #02'],
  rear_shock: ['33548394307', '33_2086 #01'],
  front_sprocket: ['23008404494', '33_2083 #14'],
  rear_sprocket: ['33818522841', '33_2083 #09'],
  drive_chain: ['33818522842', '33_2083 #01'],
  muffler: ['18518565022', '18_1765 #08'],
  front_master_hose: ['34328402050', '34_2527 #02'],
  rear_master_hose: ['34328402046', '34_2528 #01'],
  rear_brake_hose: ['34328564350', '34_2528 #05'],
};
for (const [id, [partNo, suffix]] of Object.entries(exact)) {
  assert.deepEqual(fiche[id].slice(0, 2), [partNo, `${catalogue} ${suffix}`]);
}
for (const id of ['header', 'exhaust_catalyst', 'exhaust_link']) {
  assert.deepEqual(parentFiche[id].slice(0, 2), ['18518394361', `${catalogue} 18_1765 #01`]);
  assert.equal(fiche[id], undefined);
}
for (const id of ['front_abs_output', 'front_brake_hose_joint', 'front_brake_hose_left', 'front_brake_hose_right']) {
  assert.deepEqual(parentFiche[id].slice(0, 2), ['34328402049', `${catalogue} 34_2527 #01`]);
  assert.equal(fiche[id], undefined);
}
assert.deepEqual(groupedFiche.oxygen_sensors.map(([no]) => no), ['11788405117', '11788393838']);
assert.equal(parentFiche.main_gear_1, parentFiche.mainshaft);
assert.equal(parentFiche.counter_gear_6, parentFiche.countershaft);
assert.equal(parentFiche.front_abs_sensor_lead, fiche.front_abs_sensor);
assert.equal(parentFiche.rear_abs_sensor_lead, fiche.rear_abs_sensor);

const paintNumbers = [
  {
    tank_cover: '46639444484', front_rim: '36318531205', rear_rim: '36318567893',
    fairing_L: '46639444493', fairing_R: '46639444494', fairing_upper: '46639444480',
    radiator_trim_L: '46639444485', radiator_trim_R: '46639444486',
    tail: '46639444509', front_fender: '46619444428',
    fork_outer_left: '31428358765', fork_outer_right: '31428358765',
  },
  {
    tank_cover: '46639444484', front_rim: '36318550395', rear_rim: '36319457007',
    fairing_L: '46639444495', fairing_R: '46639444496', fairing_upper: '46639444481',
    radiator_trim_L: '46639444485', radiator_trim_R: '46639444486',
    tail: '46639444511', front_fender: '46619444477',
    fork_outer_left: '31429467894', fork_outer_right: '31429467894',
  },
];
const omissions = new Set([
  'conrod_1', 'conrod_2', 'spark_plug_1', 'spark_plug_2', 'balancer_rear', 'balancer_front',
  'pump_drive_gear', 'pump_chain', 'case_mounts', 'case_upper', 'case_lower', 'oil_pump_pickup',
  'cylinder_block', 'valve_cover', 'timing_cover', 'front_tire', 'rear_tire', 'radiator', 'radiator_fan',
  'ecu', 'fuse_box', 'ignition_coils', 'wire_loom', 'main_harness', 'fuel_cap', 'headlight',
  'taillight', 'rear_hugger', 'grip_left', 'switch_left', 'clutch_perch', 'clutch_lever',
  'grip_right', 'switch_right', 'throttle_sensor', 'rear_brake_pedal', 'shift_lever', 'abs_modulator',
  'abs_mount', 'switch_loom_left', 'switch_loom_right', 'throttle_loom', 'meter_loom',
]);

const format = ([partNo, location, label]) => `${label} ${partNo} (${location})`;
const bikePaints = [0, 1].map(colorIndex => {
  const bike = model.build({ colorIndex });
  const selected = { ...fiche, ...paintFiche[colorIndex] };
  const groups = { ...groupedFiche, ...paintGroupedFiche[colorIndex] };
  const mappedIds = new Set([...Object.keys(selected), ...Object.keys(parentFiche), ...Object.keys(groups)]);
  assert.equal(bike.partById.get('front_rim').info.partNo, paintNumbers[colorIndex].front_rim,
    'Bike build must apply the colour-specific fiche');
  const descBefore = new Map(bike.parts.map(({id, info}) => [id, info.desc]));
  applyFiche(bike, colorIndex);
  for (const id of mappedIds) assert.ok(bike.partById.has(id), `Missing selectable ID ${id}`);
  for (const { id, info } of bike.parts) {
    assert.equal(info.desc, descBefore.get(id), `Changed model description for ${id}`);
    assert.equal(info.partNo, selected[id]?.[0], `Part number mismatch for ${id}`);
    assert.equal(info.fiche, selected[id]?.[1], `Fiche mismatch for ${id}`);
    assert.equal(info.OEM_parent, parentFiche[id] && format(parentFiche[id]), `Parent reference mismatch for ${id}`);
    assert.equal(info.OEM_components, groups[id]?.map(format).join(' · '), `Components mismatch for ${id}`);
  }
  for (const [id, expected] of Object.entries(paintNumbers[colorIndex])) {
    const {info} = bike.partById.get(id);
    assert.ok((info.partNo ?? info.OEM_components).includes(expected), `Wrong colour or side for ${id}`);
    if (expected.startsWith('466')) {
      assert.match(info.fiche ?? info.OEM_components, colorIndex === 0 ? /51_z010/ : /51_a906/);
    }
  }
  const screen = bike.partById.get('windscreen').info;
  assert.equal(screen.OEM_components.includes('46638403847'), colorIndex === 0);
  assert.equal(Boolean(screen.OEM_note), colorIndex === 1);
  assert.deepEqual(new Set(bike.parts.map(p => p.id).filter(id => !mappedIds.has(id))), omissions);
  console.log(`Paint ${colorIndex}: ${mappedIds.size} of ${bike.parts.length} selections carry OEM references (${Object.keys(selected).length} direct, ${Object.keys(parentFiche).length} parent, ${Object.keys(groups).length} grouped)`);
  return bike;
});

applyFiche(bikePaints[0], 1);
assert.equal(bikePaints[0].partById.get('front_rim').info.partNo, '36318550395');
assert.ok(bikePaints[0].partById.get('fork_outer_left').info.OEM_components.includes('31429467894'));
assert.equal(bikePaints[0].partById.get('windscreen').info.OEM_components.includes('46638403847'), false);
console.log(`${referencedRows.size} distinct early catalogue rows verified against both data files.`);
