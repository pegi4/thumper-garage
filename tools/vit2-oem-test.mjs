// Verify the selectable MY2024 EU Vitpilen 401 service references offline.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vit401g2 from '../src/bikes/vit401g2.js';
import {
  applyFiche, fiche, groupedFiche, parentFiche, stockPaint,
} from '../src/bikes/vit401g2/oem.js';

const research = new URL('../research/husqvarna-vitpilen401/', import.meta.url);
const read = file => JSON.parse(readFileSync(new URL(file, research), 'utf8'));
const catalogue = 'C8-WCM-2024-VIT';
const original = read('parts/c8-wcm-2024-vitpilen-401-eu.json');
const gen2 = read('parts.json').assemblies.filter(a => a.generation === 2);
assert.equal(gen2.length, 43);
assert.equal(gen2.reduce((count, a) => count + a.items.length, 0), 866);
const assemblies = new Map(gen2.map(a => [a.slug, a]));
const originalAssemblies = new Map(original.assemblies.map(a => [a.sourceUrl, a]));
const referencedRows = new Set();

function checkRow(id, [partNo, location, label], isContext = false) {
  const match = /^C8-WCM-2024-VIT ([a-z]+) ([a-z0-9-]+) #(\d+)$/.exec(location);
  assert.ok(match, `${id} has an invalid location: ${location}`);
  const [, group, slug, ref] = match;
  const assembly = assemblies.get(slug);
  assert.ok(assembly, `${id} references missing assembly ${slug}`);
  assert.equal(assembly.catalogue, catalogue);
  assert.equal(assembly.group, group);
  const rows = assembly.items.filter(r => r.ref === ref);
  assert.ok(rows.some(r => r.partNo === partNo), `${id}: ${partNo} missing at ${location}`);
  assert.equal(new Set(rows.map(r => r.partNo)).size, 1, `${id}: ambiguous ref at ${location}`);
  const originalAssembly = originalAssemblies.get(assembly.sourceUrl);
  const originalRow = originalAssembly.rows.find(r => r.ref === ref && r.partNo === partNo);
  assert.ok(originalRow, `${id}: ${partNo} missing from original ${location}`);
  assert.ok(assembly.diagram, `${id}: missing diagram reference`);
  // The source images are local research material, excluded from Git.
  if (process.argv.includes('--diagrams')) {
    assert.ok(existsSync(new URL(assembly.diagram, research)), `${id}: diagram image is missing`);
  }
  if (isContext) assert.ok(label, `${id} requires a descriptive reference label`);
  if (!isContext && id !== 'swingarm_pivot_bolt') {
    assert.doesNotMatch(originalRow.oemName, /\b(screw|bolt|washer|o-ring|circlip)\b/i);
  }
  referencedRows.add(`${location} ${partNo}`);
}

for (const [id, entry] of Object.entries({ ...fiche, ...stockPaint })) checkRow(id, entry);
for (const [id, entry] of Object.entries(parentFiche)) checkRow(id, entry, true);
for (const [id, entries] of Object.entries(groupedFiche)) {
  assert.ok(entries.length > 0);
  for (const entry of entries) checkRow(id, entry, true);
}

// Check key OEM identities independently of the model's mapping tables.
const exact = {
  horn: ['28111060000', 'electrical wiring-harness #17'],
  horn_bracket: ['A61711061033', 'frame frame #7'],
  piston: ['90230007200', 'engine crankshaft-piston #17'],
  front_rim: ['A61609001044C1', 'wheels front-wheel #1'],
  rear_rim: ['A61610001044C1', 'wheels rear-wheel #1'],
  oxygen_sensor_upstream: ['96341190000', 'exhaust exhaust-system #9'],
  oxygen_sensor_downstream: ['96341090000', 'exhaust exhaust-system #10'],
  front_abs_ring: ['94542020000', 'wheels front-wheel #10'],
  rear_abs_ring: ['94542020000', 'wheels rear-wheel #7'],
  front_abs_sensor: ['96342025000', 'electrical abs #16'],
  rear_abs_sensor: ['96342025000', 'electrical abs #16'],
  header: ['96305107000', 'exhaust exhaust-system #12'],
  muffler: ['96305050000', 'exhaust exhaust-system #1'],
  front_master_hose: ['A61742001010', 'electrical abs #3'],
  front_brake_hose: ['A61742003010', 'electrical abs #5'],
  rear_master_hose: ['A61742002010', 'electrical abs #4'],
  rear_brake_hose: ['96342004010', 'electrical abs #6'],
};
for (const [id, [partNo, suffix]] of Object.entries(exact)) {
  assert.deepEqual(fiche[id].slice(0, 2), [partNo, `${catalogue} ${suffix}`]);
}
const stockNumbers = {
  tank_cover_l: 'A61708062010ACA',
  tank_cover_r: 'A61708063010ACA',
  radiator_trim_l: 'A61735031000CCB',
  radiator_trim_r: 'A61735032000CCB',
};
assert.deepEqual(Object.fromEntries(Object.entries(stockPaint).map(([id, [no]]) => [id, no])), stockNumbers);
assert.equal(parentFiche.gear_1_input[0], fiche.mainshaft[0]);
assert.equal(parentFiche.balancer_drive[0], fiche.crankshaft[0]);
assert.equal(parentFiche.gear_3_input[0], '96333003000');
assert.equal(parentFiche.gear_3_input, parentFiche.gear_4_input);
assert.equal(parentFiche.fork_inner_left[0], 'A61701001000');
assert.equal(parentFiche.fork_inner_right[0], 'A61701002000');
assert.equal(parentFiche.rear_brake_reservoir[0], 'A61713060033');
assert.equal(parentFiche.fuel_cap[0], 'A61711066044');
assert.deepEqual(groupedFiche.signals_front.map(([no]) => no), ['28114025000', '28114026000']);
assert.deepEqual(groupedFiche.signals_rear, groupedFiche.signals_front);

const omissions = new Set([
  'frame_bolts', 'front_tire', 'rear_tire', 'belly_pan', 'front_brake_hose_guide',
]);

for (const colorIndex of [0, 1]) {
  const bike = vit401g2.build({ colorIndex });
  const selected = colorIndex === 1 ? { ...fiche, ...stockPaint } : fiche;
  const before = new Map(bike.parts.map(part => [part.id, part.info.desc]));
  applyFiche(bike, colorIndex);
  const mappedIds = new Set([...Object.keys(selected), ...Object.keys(parentFiche), ...Object.keys(groupedFiche)]);
  for (const id of mappedIds) assert.ok(bike.partById.has(id), `Missing selectable ID ${id}`);
  const unmapped = [];
  for (const { id, info } of bike.parts) {
    assert.equal(info.desc, before.get(id), `Changed model description for ${id}`);
    assert.equal(info.partNo, selected[id]?.[0], `Part number mismatch for ${id}`);
    assert.equal(info.fiche, selected[id]?.[1], `Fiche mismatch for ${id}`);
    assert.equal(Boolean(info.OEM_parent), Boolean(parentFiche[id]), `Parent reference mismatch for ${id}`);
    if (parentFiche[id]) {
      const [partNo, location] = parentFiche[id];
      assert.ok(info.OEM_parent.includes(`${partNo} (${location})`));
    }
    assert.equal(Boolean(info.OEM_components), Boolean(groupedFiche[id]), `Component reference mismatch for ${id}`);
    for (const [partNo, location] of groupedFiche[id] || []) {
      assert.ok(info.OEM_components.includes(`${partNo} (${location})`));
    }
    if (!mappedIds.has(id)) unmapped.push(id);
  }
  const expectedOmissions = colorIndex === 1 ? omissions : new Set([...omissions, ...Object.keys(stockPaint)]);
  assert.deepEqual(new Set(unmapped), expectedOmissions);
  for (const id of ['oxygen_sensor_upstream', 'oxygen_sensor_downstream']) {
    assert.match(bike.partById.get(id).info.OEM_note, /inferred/);
  }
  console.log(`Paint ${colorIndex}: ${mappedIds.size} of ${bike.parts.length} selections carry OEM references (${Object.keys(selected).length} direct, ${Object.keys(parentFiche).length} parent, ${Object.keys(groupedFiche).length} grouped)`);
}
console.log(`${referencedRows.size} distinct F1303X1 catalogue rows verified against both data files.`);
