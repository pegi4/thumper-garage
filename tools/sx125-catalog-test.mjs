// Bounded offline checks for the Aprilia SX 125 4T E5 workshop data against the saved E5 fiche.
// Run: node tools/sx125-catalog-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const { sx125 } = await import('../src/data/sx125.js');
const { sx125Workshop: D } = await import('../src/config/data/sx125.js');
const { exhaustOptions } = await import('../src/audio/exhausts.js');
const parts = readJson('research/aprilia-sx125/parts.json');

const E5 = '2021-sx-125-e5-eu-off-road';
const E4 = '2018-sx-125-e4-eu-off-road';

// Build an index of fiche rows; a row is only valid for SX when it lists SX 125 and the requested variant.
const rows = [];
for (const a of parts.assemblies) {
  for (const r of a.parts || []) rows.push({ assembly: a.id, ...r });
}
const find = (partNo, assembly) => rows.filter((r) => r.partNo === partNo && (!assembly || r.assembly === assembly));
const applies = (r, variant) => (r.appliesTo || []).includes(variant);
const isSx = (r) => (r.models || []).includes('SX 125');
const assertFiche = (partNo, assembly, variant, label) => {
  const hit = find(partNo, assembly).find((r) => isSx(r) && applies(r, variant));
  assert.ok(hit, `${label}: ${partNo} must exist in ${assembly} for SX ${variant}`);
  return hit;
};

// ── data shape / colours ──
assert.equal(D.colors, sx125.colors, 'workshop colours come from sx125.colors');
assert.deepEqual(sx125.colors.map((c) => c.name), ['Red Raceway', 'Rally Tribute']);
assert.equal(D.paintMap.length, sx125.colors.length);
assert.equal(D.defaultExhaustId, 'sx125-stock-e5');
assert.ok(D.paintTitle && D.paintBadge && D.paintMap.every((p) => p.match === 'estimate' && /estimate/i.test(p.note)));

// ── rims ──
assert.deepEqual(
  [D.rims.front.size, D.rims.front.holes, D.rims.front.partNo],
  ['17 × 2.50', 36, '2R000442'],
);
assert.deepEqual(
  [D.rims.rear.size, D.rims.rear.holes, D.rims.rear.partNo],
  ['17 × 3.50', 36, '2R000432'],
);
assertFiche('2R000442', 'a_front_wheel', E5, 'E5 front rim');
assert.equal(assertFiche('2R000432', 'a_rear_wheel', E5, 'E5 rear rim').name, 'Felge');
assert.match(assertFiche('2R000434', 'a_rear_wheel', E5, 'E5 wheel assembly').name, /3\.5×17/);
assert.equal(D.rims.finishes[0].id, 'oem');
assert.ok(D.rims.finishes[0].hex.toLowerCase() === '#161616' && /black/i.test(D.rims.finishes[0].label));
assert.ok(D.rims.front.name.includes('2.50 × 17') && D.rims.rear.name.includes('3.50 × 17'));
assert.ok(/a_front_wheel ref 18/.test(D.rims.front.src) && /a_rear_wheel ref 26/.test(D.rims.rear.src));

// ── tyres ──
assert.equal(D.tyres.oem.front, '100/80-17');
assert.equal(D.tyres.oem.rear, '130/70-17');
assert.equal(D.tyres.oem.knobPattern, 'street');
assert.equal(D.tyres.oem.street, true);
assert.deepEqual(D.tyres.alternatives, []);
assertFiche('2R000354', 'a_front_wheel', E5, 'E5 front tyre');
assertFiche('2R000355', 'a_rear_wheel', E5, 'E5 rear tyre');
assert.equal(D.tyres.oem.frontPartNo, '2R000354');
assert.equal(D.tyres.oem.rearPartNo, '2R000355');

// ── E5 stock exhaust ──
assert.deepEqual(D.stockExhaustParts.map((p) => p.partNo), ['2B007781', '2B007007']);
assertFiche('2B007781', 'a_exhaust', E5, 'E5 complete pipe');
assertFiche('2B007007', 'a_exhaust', E5, 'E5 silencer');
for (const p of D.stockExhaustParts) {
  const hit = assertFiche(p.partNo, 'a_exhaust', E5, p.name);
  assert.equal(p.qty, 1);
  assert.equal(hit.qty, 1);
  assert.ok(p.src.includes(`a_exhaust ref ${hit.ref}`), `${p.partNo} cites the fiche ref`);
}

// ── E5 intake ──
assert.deepEqual(D.stockIntakeParts.map((p) => p.partNo), ['2B007500', '861130', '2B007389']);
for (const p of D.stockIntakeParts) {
  const hit = assertFiche(p.partNo, 'a_air_box', E5, p.name);
  assert.equal(p.qty, 1);
  assert.equal(hit.qty, 1);
  assert.ok(p.src.includes(`a_air_box ref ${hit.ref}`), `${p.partNo} cites the fiche ref`);
}
assert.ok(!D.stockIntakeParts.some((p) => p.partNo === '2B004169'), 'E4 airbox not used for E5');

// ── stock variants / no invented or borrowed parts ──
for (const p of D.stockExhaustVariants['sx125-stock']) {
  const hit = assertFiche(p.partNo, 'a_exhaust', E4, p.name);
  assert.ok(!applies(hit, E5), `${p.partNo} is E4-only, not claimed for E5`);
  assert.equal(p.qty, 1);
}
assert.deepEqual(D.stockExhaustVariants['sx125-stock-e5plus'], [], 'E5+ has no fiche, so no invented part numbers');
assert.deepEqual(D.accessories, {}, 'no borrowed accessories');

const options = exhaustOptions('sx125');
const optionIds = new Set(options.map((o) => o.id));
assert.ok(optionIds.has(D.defaultExhaustId), 'default exhaust id exists in the existing audio options');
assert.ok(optionIds.has('sx125-stock-e5'));
for (const key of Object.keys(D.stockExhaustVariants)) assert.ok(optionIds.has(key), `variant id ${key} is an existing audio option`);
for (const o of options) {
  const v = D.exhaustVisual(o);
  if (o.id === D.defaultExhaustId) {
    assert.equal(v.kind, 'stock');
    assert.ok(/2B007781/.test(v.label) && /2B007007/.test(v.label));
  } else {
    assert.equal(v.kind, 'sound-only', `${o.id}: differing/unsupported fitment is sound-only`);
    assert.ok(/sound-only/i.test(v.label) && /stock E5 3D exhaust retained/.test(v.label), `${o.id}: clear sound-only label`);
  }
}

console.log(`sx125-catalog-test: ok (${options.length} audio options, E5 stock parts 2B007781/2B007007, 2.50/3.50×17 black rims, E5 intake)`);
