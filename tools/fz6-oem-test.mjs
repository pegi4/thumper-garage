// Offline verification for the Yamaha FZ6-S Fazer 2005 5VX6 OEM map.
// Checks every mapping against the original 5VX6 catalogue rows and exercises
// applyFiche on the real Node build for all three 2005 colour schemes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fiche, blue, black, silver, applyFiche } from '../src/bikes/fz6/oem.js';
import bike from '../src/bikes/fz6.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cataloguePath = path.join(root, 'research/yamaha-fz6-fazer/data/catalogue_fz6fazer_2005_5vx6.json');
const { rows } = JSON.parse(fs.readFileSync(cataloguePath, 'utf8'));

let failures = 0;
const fail = msg => { failures++; console.error('FAIL:', msg); };
const ok = msg => console.log('ok  ', msg);

const parseLoc = loc => {
  assert.equal(typeof loc, 'string', `bad fiche location ${JSON.stringify(loc)}`);
  const m = /^5VX6 fig (\d+) (.+) #(\d+)$/.exec(loc);
  assert.ok(m, `bad fiche location ${JSON.stringify(loc)}`);
  return { fig: m[1], title: m[2], ref: m[3] };
};

function catalogueRows(partNo, loc) {
  const { fig, title, ref } = parseLoc(loc);
  const matching = rows.filter(r => r.fig === fig && r.ref === ref && r.partNo === partNo);
  assert.ok(matching.length > 0, `${partNo} not found at ${loc}`);
  assert.equal(matching[0].figTitle, title, `${partNo} title mismatch at ${loc}`);
  return matching;
}

function checkEntry(id, entry, colourCode) {
  assert.ok(Array.isArray(entry) && entry.length === 2, `${id}: entry must be [partNo, fiche]`);
  const [partNo, loc] = entry;
  const matching = catalogueRows(partNo, loc);
  if (colourCode) {
    assert.ok(matching.some(r => String(r.remarks || '').includes(colourCode)),
      `${id}: ${partNo} row at ${loc} does not carry ${colourCode}`);
  } else {
    assert.ok(!matching.some(r => /DPBML|DNMB|BS4|DNBME|S3/.test(String(r.remarks || ''))),
      `${id}: base mapping ${partNo} uses a colour-specific row`);
  }
}

// 1. Base fiche entries: exact 5VX6 fig/ref/partNo rows.
for (const [id, entry] of Object.entries(fiche)) checkEntry(id, entry, null);

// 2. Colour maps must cover the same IDs and match the remarks for each scheme.
const schemes = [
  [0, blue, 'DPBML'],
  [1, black, 'DNMB'],
  [2, silver, 'BS4'],
];
const paintIds = Object.keys(blue).sort();
for (const [index, map, code] of schemes) {
  assert.deepEqual(Object.keys(map).sort(), paintIds, `colour ${index} keys match`);
  for (const [id, entry] of Object.entries(map)) {
    assert.ok(!(id in fiche), `${id} must not also be in base fiche`);
    checkEntry(id, entry, code);
  }
  const applied = new Map();
  const mock = {
    partById: {
      get: id => {
        if (!applied.has(id)) applied.set(id, { info: { desc: 'keep' } });
        return applied.get(id);
      },
    },
  };
  applyFiche(mock, index);
  for (const [id, [partNo, loc]] of Object.entries({ ...fiche, ...map })) {
    const info = applied.get(id)?.info;
    assert.equal(info?.partNo, partNo, `mock colour ${index} ${id} partNo`);
    assert.equal(info?.fiche, loc, `mock colour ${index} ${id} fiche`);
    assert.equal(info?.desc, 'keep', `mock colour ${index} ${id} preserves existing info`);
  }
}
ok(`base ${Object.keys(fiche).length} entries + ${paintIds.length} paint entries x 3 schemes verified against ${rows.length} 5VX6 rows`);

// 3. Exercise the real bike build for all three paint schemes.
const expectedGaps = new Set([
  'air_induction', 'battery_holder', 'cam_chain_guides', 'cam_drive_sprocket',
  'case_lower', 'case_upper', 'coolant_hoses', 'cylinder_block',
  'exhaust_clamp', 'exhaust_link', 'frame_hardware',
  'fuel_hose', 'fuel_injectors', 'handlebar_riser_left', 'handlebar_riser_right',
  'ignition_coils', 'ignition_switch', 'intake_manifold', 'main_gear_1',
  'main_harness', 'meter_loom', 'meter_mounting_hardware', 'oil_filter',
  'primary_drive_gear',
  'primary_driven_gear', 'pump_drive_gear', 'shift_forks', 'silencer_hanger',
  'sump', 'switch_loom_left', 'switch_loom_right',
]);
let localIds;
for (const [index, map] of schemes) {
  const built = bike.build({ colorIndex: index });
  localIds ??= new Set(built.parts.map(p => p.id));
  const all = new Map(Object.entries({ ...fiche, ...map }));
  for (const [id, [partNo, loc]] of all) {
    const part = built.partById.get(id);
    assert.ok(part, `built bike has selectable id ${id}`);
    assert.equal(part.info?.partNo, partNo, `built colour ${index} ${id} partNo`);
    assert.equal(part.info?.fiche, loc, `built colour ${index} ${id} fiche`);
  }
  const mapped = built.parts.filter(p => p.info?.partNo).map(p => p.id);
  const gaps = built.parts.filter(p => !p.info?.partNo).map(p => p.id).sort();
  assert.deepEqual(new Set(gaps), expectedGaps, `colour ${index} gap list matches documented omissions`);
  assert.equal(gaps.length + mapped.length, built.parts.length);
  if (index === 0) ok(`real build: ${built.parts.length} selectable parts, ${mapped.length} mapped, ${gaps.length} documented gaps`);
}
for (const id of Object.keys({ ...fiche, ...blue })) {
  assert.ok(localIds.has(id), `mapping id ${id} exists in the FZ6 build`);
}
for (const id of expectedGaps) assert.ok(localIds.has(id), `gap id ${id} exists in the FZ6 build`);

// Colour-specific IDs must change part number where the catalogue allocates
// different colour rows (blue vs black/silver, and black vs silver where applicable).
for (const id of ['front_fender', 'fuel_tank', 'front_rim', 'rear_rim', 'fairing_upper', 'fairing_left', 'fairing_right', 'grab_rail', 'side_panel_left', 'side_panel_right']) {
  assert.notEqual(blue[id][0], black[id][0], `${id} DPBML differs from DNMB`);
}
for (const id of ['fuel_tank', 'fairing_left', 'fairing_right', 'grab_rail']) {
  assert.notEqual(black[id][0], silver[id][0], `${id} DNMB differs from BS4`);
}

if (failures) {
  console.error(`fz6-oem-test: ${failures} failure(s)`);
  process.exit(1);
}
console.log('fz6-oem-test: ok');
