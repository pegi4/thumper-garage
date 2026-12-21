// Offline verification for the Vitpilen 401 Gen 1 (MY2020–23) OEM map.
// Checks every mapping against research/husqvarna-vitpilen401/parts.json, exercises
// applyFiche on a mock, and builds the real full src/bikes/vit401g1.js bike for
// both paint schemes. No browser, GPU, network or raw source docs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vit401g1 from '../src/bikes/vit401g1.js';
import { fiche, white, silver, applyFiche } from '../src/bikes/vit401g1/oem.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parts = JSON.parse(fs.readFileSync(path.join(root, 'research/husqvarna-vitpilen401/parts.json'), 'utf8'));
const C20 = 'C8-WCM-2020-VIT';
const C23 = 'C8-WCM-2023-VIT';

const assemblies = new Map();
for (const a of parts.assemblies) {
  if (a.catalogue === C20) assemblies.set(a.slug, a);
}

function parseLoc(loc) {
  const m = /^(C8-WCM-(2020|2023)-VIT) ([a-z]+) ([a-z0-9-]+) #(\d+)$/.exec(loc);
  if (!m) throw new Error(`bad location ${JSON.stringify(loc)}`);
  return { catalogue: m[1], group: m[3], assembly: m[4], ref: m[5] };
}

const failures = [];
const fail = (msg) => { failures.push(msg); console.error('FAIL:', msg); };
const ok = (msg) => console.log('ok  ', msg);

// Index MY2023-only rows from the MY2020-vs-MY2023 cross-check for white panels.
const rows2023 = new Map();
for (const d of parts.yearDifferences.MY2020_vs_MY2023) {
  for (const s of d['onlyIn_' + C23] || []) {
    const m = /^ref (\d+) (\S+) (.+)$/.exec(s);
    if (!m) continue;
    const key = `${d.assembly}#${m[1]}#${m[2]}`;
    rows2023.set(key, { assembly: d.assembly, ref: m[1], partNo: m[2], name: m[3] });
  }
}

const forbiddenName = /screw|bolt|washer|o-ring|circlip/i;
function checkEntry(id, entry, kind) {
  if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || typeof entry[1] !== 'string') {
    fail(`${id}: entry must be [partNo, location]`); return;
  }
  const [partNo, loc] = entry;
  let p;
  try { p = parseLoc(loc); } catch (e) { fail(`${id}: ${e.message}`); return; }
  const asm = assemblies.get(p.assembly);
  if (!asm) { fail(`${id}: unknown MY2020–23 assembly ${p.assembly}`); return; }
  if (p.group !== asm.group) fail(`${id}: group ${p.group} != ${asm.group}`);
  if (kind === 'base' || kind === 'silver') {
    if (p.catalogue !== C20) fail(`${id}: ${kind} must cite ${C20}, got ${p.catalogue}`);
    const rows = asm.items.filter(r => r.ref === p.ref);
    if (!rows.length) { fail(`${id}: no ${C20} row at ${p.assembly} #${p.ref}`); return; }
    const match = rows.find(r => r.partNo === partNo);
    if (!match) {
      fail(`${id}: ${partNo} not at ${p.assembly} #${p.ref} (have ${rows.map(r => r.partNo).join(', ')})`); return;
    }
    const distinct = new Set(rows.map(r => r.partNo));
    if (distinct.size > 1) {
      const vit = /vitpilen/i.test(match.oemName) || /vitpilen/i.test(match.fitmentNote || '');
      if (!vit) fail(`${id}: ambiguous ref ${p.assembly} #${p.ref}: ${[...distinct].join(', ')}`);
    }
    if (forbiddenName.test(match.oemName)) fail(`${id}: maps to fastener ${match.oemName}`);
    if (!match.applicability?.years?.includes('2020-2023') && asm.modelYears !== '2020-2023')
      fail(`${id}: row/assembly is not MY2020–23 (${asm.modelYears})`);
  } else {
    if (p.catalogue !== C23) fail(`${id}: white must cite ${C23}, got ${p.catalogue}`);
    const hit = rows2023.get(`${p.assembly}#${p.ref}#${partNo}`);
    if (!hit) fail(`${id}: ${partNo} ${p.assembly} #${p.ref} not in documented MY2023 added rows`);
  }
}

// 1. Base 2020–23 map and both paint schemes.
for (const [id, entry] of Object.entries(fiche)) checkEntry(id, entry, 'base');
for (const [id, entry] of Object.entries(white)) checkEntry(id, entry, 'white');
for (const [id, entry] of Object.entries(silver)) checkEntry(id, entry, 'silver');

// Paint numbers must be distinct and match the documented colour families.
for (const id of ['side_panel_-1', 'side_panel_1', 'front_fender']) {
  const w = white[id], s = silver[id];
  if (!w || !s) { fail(`${id}: missing from one paint scheme`); continue; }
  if (w[0] === s[0]) fail(`${id}: white and silver use the same part number ${w[0]}`);
  if (!/(?:ABA|BH)$/.test(w[0])) fail(`${id}: white part ${w[0]} is not a documented ABA/BH white/light panel`);
  if (!/(?:BGA|KDA|KDB|BG)$/.test(s[0])) fail(`${id}: silver MY2020 part ${s[0]} is not a documented MY2020 silver/dark part`);
  if (white[id] && fiche[id]) fail(`${id}: paint part should only come from one paint map`);
}
ok(`${Object.keys(fiche).length} base + ${Object.keys(white).length} white + ${Object.keys(silver).length} silver rows match primary fiche rows`);

// 1b. Independently check the newly added cockpit, electrical, ABS and brake
// service part numbers, diagram references and OEM names.
const verifiedControls = {
  clipon_left: ['93802001000', /^HANDLEBAR L\/S$/i],
  clipon_right: ['93802001100', /^HANDLEBAR R\/S$/i],
  mirror_left: ['28112040000', /^Mirror left$/i],
  mirror_right: ['28112041000', /^Mirror right$/i],
  switch_left: ['28511070000', /^LH Handlebar switch$/i],
  switch_right: ['28611012044', /^Switch Control RH$/i],
  grip_left: ['28102039000', /^Fixed grip without heating$/i],
  bar_end_left: ['28102004000', /^Handlebar weight$/i],
  bar_end_right: ['28102004000', /^Handlebar weight$/i],
  clutch_perch: ['28102031033', /^Clutch assembly, cmpl\.$/i],
  clutch_lever: ['93502031100', /^Clutch lever$/i],
  clutch_cable: ['28502090000', /^CLUTCH CABLE$/i],
  speedometer: ['28514069100', /^Dashboard$/i],
  speedometer_bracket: ['28114060000', /^Combination instrument support$/i],
  ignition_switch: ['28111066044', /^Lock kit cmpl\.$/i],
  headlight: ['28114001000', /^LED headlight$/i],
  headlight_bracket: ['28114010000', /^Headlight bracket$/i],
  front_indicator_left: ['28114025000', /^Turn signal left$/i],
  front_indicator_right: ['28114026000', /^Turn signal right$/i],
  abs_modulator: ['28142031044', /^ABS modulator$/i],
  front_master_hose: ['28642003044', /^BR HOSE KIT ABS TO M CYL\. FR$/i],
  rear_master_hose: ['28142001044', /^BR HOSE REAR MC TO ABS$/i],
  rear_brake_hose: ['28142002044', /^BR HOSE REAR CALIPER TO ABS$/i],
  front_master_cylinder: ['28513001033', /^Front master cylinder PAU$/i],
  front_brake_lever: ['93713002033', /^Brake lever cpl\.$/i],
  rear_master_cylinder: ['28113060033', /^Rear master cylinder cmpl\.$/i],
  rear_brake_reservoir: ['90113009000', /^BRAKE FLUID RESERVOIR CPL\.$/i],
};
for (const [id, [partNo, namePattern]] of Object.entries(verifiedControls)) {
  const entry = fiche[id];
  if (!entry) { fail(`${id}: verified control part missing from fiche`); continue; }
  if (entry[0] !== partNo) { fail(`${id}: expected part ${partNo}, got ${entry[0]}`); continue; }
  let p;
  try { p = parseLoc(entry[1]); } catch (e) { fail(`${id}: ${e.message}`); continue; }
  if (p.catalogue !== C20) { fail(`${id}: controls part must cite ${C20}`); continue; }
  const asm = assemblies.get(p.assembly);
  if (!asm) { fail(`${id}: controls assembly ${p.assembly} not in MY2020–23 primary catalogue`); continue; }
  const rows = asm.items.filter(r => r.ref === p.ref && r.partNo === partNo);
  if (rows.length !== 1) { fail(`${id}: expected one ${p.assembly} #${p.ref} row for ${partNo}, got ${rows.length}`); continue; }
  const row = rows[0];
  if (!namePattern.test(row.oemName)) fail(`${id}: ${partNo} name "${row.oemName}" does not match ${namePattern}`);
  if (!row.applicability?.years?.includes('2020-2023')) fail(`${id}: row years ${row.applicability?.years} not MY2020–23`);
  if (forbiddenName.test(row.oemName)) fail(`${id}: controls mapping hits fastener ${row.oemName}`);
}
ok(`${Object.keys(verifiedControls).length} cockpit/electrical/ABS/brake refs match ${C20} part numbers, refs and names`);

// 2. Coverage by top-level group.
function coveredGroups(maps) {
  return new Set(Object.values(maps).flatMap(m => Object.values(m)).map(([, loc]) => parseLoc(loc).group));
}
const groups = coveredGroups([fiche, white, silver]);
for (const g of ['engine', 'drivetrain', 'frame', 'wheels', 'brakes', 'exhaust', 'cooling', 'fuel', 'electrical', 'bodywork', 'rear', 'front', 'controls'])
  if (!groups.has(g)) fail(`no mappings in group ${g}`);
ok(`groups covered: ${[...groups].sort().join(', ')}`);

// 3. Required engine IDs are present and point at real 2020–23 catalogue rows.
const requiredEngine = [
  'crankshaft', 'piston', 'conrod', 'cylinder', 'cylinder_head', 'valve_cover',
  'clutch_cover', 'stator_cover', 'valve_intake_left', 'valve_intake_right',
  'valve_exhaust_left', 'valve_exhaust_right', 'camshaft_intake', 'camshaft_exhaust',
  'cam_chain', 'mainshaft', 'countershaft', 'balancer', 'magneto_rotor', 'stator',
  'starter_motor', 'spark_plug', 'oil_pump',
];
for (const id of requiredEngine) if (!fiche[id]) fail(`required engine id ${id} missing`);

// 4. Explicit omissions stay absent (no fastener/assembly stand-ins).
const omitted = [
  'crankcase_left', 'crankcase_right', 'cam_chain_guides', 'exhaust_link', 'exhaust_clamp',
  'silencer_hanger', 'heat_shield', 'coolant_hoses', 'front_rim', 'rear_rim', 'front_hub',
  'rear_hub', 'front_tire', 'rear_tire', 'front_inner_tube', 'rear_inner_tube',
  'front_spokes', 'rear_spokes', 'frame_fasteners', 'plate_bracket', 'tail_cowl',
  'passenger_peg_left', 'passenger_peg_right', 'shift_lever', 'fork_outer_left',
  'fork_outer_right', 'fork_inner_left', 'fork_inner_right', 'gear_1_input', 'shift_forks',
  'clutch_friction_plates', 'clutch_pack',
];
for (const id of omitted) if (id in fiche || id in white || id in silver) fail(`omitted ${id} is mapped`);
ok(`explicit omissions: ${omitted.length} ambiguous/multi-part IDs absent`);

// 5. Mock applyFiche: writes both schemes, preserves existing info, skips absent IDs.
function capture(colorIndex) {
  const store = new Map();
  const b = { partById: new Map() };
  b.partById.get = (id) => {
    if (!store.has(id)) store.set(id, { info: {} });
    return store.get(id);
  };
  applyFiche(b, colorIndex);
  return Object.fromEntries([...store].map(([id, p]) => [id, [p.info.partNo, p.info.fiche]]));
}
const capWhite = capture(0), capSilver = capture(1);
for (const id of Object.keys(fiche)) {
  if (!capWhite[id] && !white[id]) fail(`white capture missing ${id}`);
  if (!capSilver[id] && !silver[id]) fail(`silver capture missing ${id}`);
}
for (const [id, entry] of Object.entries(white)) if (capWhite[id]?.[0] !== entry[0]) fail(`white capture wrong ${id}`);
for (const [id, entry] of Object.entries(silver)) if (capSilver[id]?.[0] !== entry[0]) fail(`silver capture wrong ${id}`);
const sparse = new Map([
  ['frame', { info: { desc: 'keep', partNo: 'old' } }],
  ['front_fender', { info: {} }],
]);
applyFiche({ partById: sparse }, 0);
if (sparse.size !== 2) fail(`sparse mock changed size to ${sparse.size}`);
if (sparse.get('frame').info.partNo !== '28103001000C1' || sparse.get('frame').info.desc !== 'keep') fail('sparse frame mapping wrong');
if (sparse.get('front_fender').info.partNo !== '28108010000ABA') fail('sparse white fender wrong');
for (const id of ['crankshaft', 'swingarm', 'muffler']) if (sparse.has(id)) fail(`sparse created absent ${id}`);
applyFiche({ partById: sparse }, 1);
if (sparse.get('front_fender').info.partNo !== '28108010000KDB') fail('silver overwrite on sparse fender wrong');
ok('mock applyFiche writes correct white/silver fields, preserves info and skips absent IDs');

// 6. Full real bike from src/bikes/vit401g1.js for both colour schemes,
// including engine, chassis, wheel/brake, body, controls and hydraulics modules.
for (const [colorIndex, paint, label] of [[0, white, 'white MY2022'], [1, silver, 'silver MY2020']]) {
  const b = vit401g1.build({ colorIndex });
  const selected = { ...fiche, ...paint };
  for (const [id, [partNo, loc]] of Object.entries(selected)) {
    const part = b.partById.get(id);
    if (!part) { fail(`${label}: full model has no part id ${id}`); continue; }
    if (part.info.partNo !== partNo || part.info.fiche !== loc) {
      fail(`${label}: ${id} info mismatch ${JSON.stringify(part.info)}`);
    }
  }
  for (const id of Object.keys(verifiedControls)) {
    const part = b.partById.get(id);
    if (!part) fail(`${label}: full model has no verified control id ${id}`);
  }
  for (const id of omitted) {
    const part = b.partById.get(id);
    if (part?.info?.partNo) fail(`${label}: omitted ${id} unexpectedly got partNo`);
  }
  ok(`${label}: full BikeModel has ${b.parts.length} parts; ${Object.keys(selected).length} mapped IDs present with exact info`);
  const mapped = new Set(Object.keys(selected));
  const unmapped = b.parts.map(p => p.id).filter(id => !mapped.has(id));
  console.log(`     unmapped selectable parts (${unmapped.length}): ${unmapped.join(', ')}`);
}

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log(`\nAll Vitpilen 401 Gen 1 OEM checks passed (${Object.keys(fiche).length} base, ${Object.keys(white).length} white, ${Object.keys(silver).length} silver).`);
