// Offline verification for the SX 125 (2021 Euro 5 KT) OEM map.
// Checks every mapping against research/aprilia-sx125/parts.json and exercises
// applyFiche on full and sparse mock models, including both colour schemes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fiche, applyFiche } from '../src/bikes/sx125/oem.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parts = JSON.parse(fs.readFileSync(path.join(root, 'research/aprilia-sx125/parts.json'), 'utf8'));
const VARIANT = '2021-sx-125-e5-eu-off-road';

const assemblies = new Map(parts.assemblies.map(a => [a.id, a]));
const rows2021 = new Map();
for (const a of parts.assemblies) {
  for (const p of a.parts) {
    if (!p.appliesTo?.includes(VARIANT)) continue;
    const key = `${a.id}#${p.ref}`;
    if (!rows2021.has(key)) rows2021.set(key, []);
    rows2021.get(key).push({ ...p, assembly: a.id, group: a.group });
  }
}

let failures = 0;
const fail = (msg) => { failures++; console.error('FAIL:', msg); };
const ok = (msg) => console.log('ok  ', msg);

function parseLoc(loc) {
  const m = /^(a_[a-z_]+) #(\d+)$/.exec(loc);
  if (!m) throw new Error(`bad location ${JSON.stringify(loc)}`);
  return { assembly: m[1], ref: m[2], key: `${m[1]}#${m[2]}` };
}

function checkMapping(id, entry, colourMap) {
  if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || typeof entry[1] !== 'string') {
    fail(`${id}: entry must be [partNo, location]`);
    return;
  }
  const [partNo, loc] = entry;
  let parsed;
  try { parsed = parseLoc(loc); } catch (e) { fail(`${id}: ${e.message}`); return; }
  const asm = assemblies.get(parsed.assembly);
  if (!asm) { fail(`${id}: unknown assembly ${parsed.assembly}`); return; }
  const rows = rows2021.get(parsed.key) || [];
  if (!rows.length) { fail(`${id}: no 2021 EU row at ${loc}`); return; }
  const match = rows.find(p => p.partNo === partNo);
  if (!match) {
    fail(`${id}: ${partNo} is not a 2021 EU row at ${loc} (have ${rows.map(r => r.partNo).join(', ')})`);
    return;
  }
  if (!match.gens?.includes('E5')) fail(`${id}: ${partNo} row is not marked E5`);
  if (!match.models?.includes('SX 125')) fail(`${id}: ${partNo} row is not marked SX 125`);
  if (colourMap) {
    // Colour-coded parts are alternatives on one reference; require an explicit suffix row.
    if (rows.length > 1) {
      if (!match.colourSuffix) fail(`${id}: multi-row colour choice ${partNo} lacks colourSuffix`);
      if (match.partNoBase && match.partNoBase === partNo) fail(`${id}: colour part ${partNo} has no suffix`);
    }
  } else if (rows.length > 1) {
    fail(`${id}: base mapping ${partNo} at ${loc} is ambiguous (rows: ${rows.map(r => r.partNo).join(', ')})`);
  }
}

// 1. Base fiche entries: each must be an unambiguous 2021 EU row.
const baseIds = Object.keys(fiche);
for (const [id, entry] of Object.entries(fiche)) checkMapping(id, entry, false);

// 2. Capture colour-specific maps by applying to a mock that records every write.
function capture(colourIndex) {
  const store = new Map();
  const b = {
    partById: new Map(),
  };
  // A getter-based map lets us capture any id without pre-listing it.
  b.partById.get = (id) => {
    if (!store.has(id)) store.set(id, { info: {} });
    return store.get(id);
  };
  applyFiche(b, colourIndex);
  return Object.fromEntries([...store].map(([id, p]) => [id, [p.info.partNo, p.info.fiche]]));
}
const appliedRed = capture(0);
const appliedRally = capture(1);
for (const id of ['frontFender', 'headlightMask']) {
  if (!appliedRed[id] || appliedRally[id]) fail(`${id} black-only service part must stay off Rally Tribute`);
}
const colourOnlyRed = Object.fromEntries(Object.entries(appliedRed).filter(([id]) => !(id in fiche)));
const colourOnlyRally = Object.fromEntries(Object.entries(appliedRally).filter(([id]) => !(id in fiche)));
if (!Object.keys(colourOnlyRed).length) fail('no Red Raceway (colourIndex 0) body mapping');
if (!Object.keys(colourOnlyRally).length) fail('no Rally Tribute (colourIndex 1) body mapping');

for (const [id, entry] of Object.entries(colourOnlyRed)) checkMapping(id, entry, true);
for (const [id, entry] of Object.entries(colourOnlyRally)) checkMapping(id, entry, true);

// Colour-dependent IDs must differ between schemes and keep distinct part numbers.
const colourIds = new Set([...Object.keys(colourOnlyRed), ...Object.keys(colourOnlyRally)]);
for (const id of colourIds) {
  if (!(id in colourOnlyRed) || !(id in colourOnlyRally)) fail(`${id}: missing from one colour scheme`);
  else if (colourOnlyRed[id][0] === colourOnlyRally[id][0]) fail(`${id}: both colours use ${colourOnlyRed[id][0]}`);
}
ok(`${baseIds.length} base + ${Object.keys(colourOnlyRed).length} Red + ${Object.keys(colourOnlyRally).length} Rally mappings match 2021 E5 EU transcription`);

// 3. Coverage across the requested groups.
const groups = new Set();
for (const [id, entry] of Object.entries({ ...fiche, ...colourOnlyRed, ...colourOnlyRally })) {
  const { assembly } = parseLoc(entry[1]);
  groups.add(assemblies.get(assembly).group);
}
for (const g of ['engine', 'wheels', 'frame', 'bodywork']) {
  if (!groups.has(g)) fail(`no mappings in ${g} group`);
}
ok(`groups covered: ${[...groups].sort().join(', ')}`);

// 4. applyFiche on a full mock: writes info and preserves existing fields.
const full = new Map();
for (const id of new Set([...Object.keys(appliedRed), ...Object.keys(appliedRally)])) {
  full.set(id, { info: { desc: `mock ${id}`, material: 'test' } });
}
const bFull = { partById: full };
applyFiche(bFull, 0);
for (const [id, [partNo, ref]] of Object.entries(appliedRed)) {
  const info = full.get(id).info;
  if (info.partNo !== partNo || info.fiche !== ref || info.desc !== `mock ${id}` || info.material !== 'test') {
    fail(`full mock red: ${id} info ${JSON.stringify(info)}`);
  }
}
applyFiche(bFull, 1);
for (const [id, [partNo, ref]] of Object.entries(appliedRally)) {
  const info = full.get(id).info;
  if (info.partNo !== partNo || info.fiche !== ref || info.desc !== `mock ${id}`) {
    fail(`full mock rally: ${id} info ${JSON.stringify(info)}`);
  }
  if (id in colourOnlyRed && info.partNo === colourOnlyRed[id][0]) fail(`rally did not overwrite red part on ${id}`);
}
ok('full mock receives correct Red and Rally fields and preserves existing info');

// 5. Sparse mock: unknown/absent IDs are skipped, present ones still mapped, no new parts created.
const sparse = new Map([
  ['frame', { info: { desc: 'keep' } }],
  ['radiatorShroud_right', { info: {} }],
]);
applyFiche({ partById: sparse }, 1);
if (sparse.size !== 2) fail(`sparse mock changed size to ${sparse.size}`);
if (sparse.get('frame').info.partNo !== '2B007469' || sparse.get('frame').info.fiche !== 'a_frame #1') {
  fail(`sparse mock frame mapping wrong: ${JSON.stringify(sparse.get('frame').info)}`);
}
if (sparse.get('radiatorShroud_right').info.partNo !== '86596000W0B') {
  fail(`sparse mock Rally shroud wrong: ${JSON.stringify(sparse.get('radiatorShroud_right').info)}`);
}
if (sparse.get('frame').info.desc !== 'keep') fail('sparse mock lost existing info');
for (const id of ['cylinder', 'swingarm', 'muffler']) if (sparse.has(id)) fail(`sparse mock created absent ${id}`);
ok('sparse mock skips absent IDs and maps present IDs without creating parts');

// 6. Explicit omissions are genuinely absent for 2021 EU rather than mapped by accident.
for (const id of ['crankshaft', 'conrod', 'gear_1_input', 'gear_1_output', 'front_disc', 'rear_disc', 'piston', 'base_gasket', 'seat']) {
  if (id in fiche) fail(`deliberately omitted ${id} is present in base fiche`);
}
for (const id of ['front_disc', 'rear_disc']) {
  const rows = [...rows2021.entries()].filter(([, list]) => list.some(p => /Brake Disc/i.test(p.name)));
  if (rows.length) fail(`expected 2021 EU wheel pages to omit brake discs, found ${rows.map(([k]) => k).join(', ')}`);
}
ok('omitted ambiguous/absent IDs are absent from base fiche (no 2021 EU brake-disc rows)');

if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log(`\nAll SX 125 OEM checks passed (${baseIds.length} base, ${colourIds.size} colour-coded).`);
