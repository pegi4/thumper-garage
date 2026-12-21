// Bounded offline checks for the Husqvarna Vitpilen 401 Gen 1 workshop data against the saved fiche.
// Run: node tools/vit-catalog-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const { vit401g1 } = await import('../src/data/vit401g1.js');
const { vit401g1Workshop: D } = await import('../src/config/data/vit401g1.js');
const { exhaustOptions } = await import('../src/audio/exhausts.js');
const parts = readJson('research/husqvarna-vitpilen401/parts.json');

// Index the saved fiche rows by primary BOM (MY2018–19 E4, MY2020–23 Gen 1, MY2024 Gen 2).
const GEN1 = 'C8-WCM-2020-VIT';
const E4 = 'C8-WCM-2018-VIT';
const GEN2 = 'C8-WCM-2024-VIT';
const rows = [];
for (const a of parts.assemblies) {
  for (const r of a.items || []) {
    rows.push({ ...r, assembly: a.slug, assemblyId: a.id, catalogue: a.catalogue, modelYears: a.modelYears });
  }
}
const find = (partNo, assembly, catalogue) => rows.filter((r) =>
  r.partNo === partNo && r.assembly === assembly && (!catalogue || r.catalogue === catalogue));
const assertFiche = (partNo, assembly, catalogue, label) => {
  const hit = find(partNo, assembly, catalogue)[0];
  assert.ok(hit, `${label}: ${partNo} must exist in ${assembly} (${catalogue})`);
  return hit;
};

// ── data shape / colours ──
assert.equal(D.colors, vit401g1.colors, 'workshop colours come from the vit401g1 data module');
assert.ok(D.colors.length >= 2, 'white MY22 and silver MY20 colours expected');
assert.ok(D.colors.some((c) => /white/i.test(c.name)), 'white MY22 scheme present');
assert.ok(D.colors.some((c) => /silver/i.test(c.name)), 'silver MY20 scheme present');
assert.equal(D.paintMap.length, D.colors.length);
assert.ok(D.paintTitle && D.paintBadge && /estimated/i.test(D.paintBadge));
assert.ok(D.paintMap.every((p) => p.match === 'estimate' && /photo estimates/i.test(p.note) && /colours\.json/.test(p.note)));
assert.ok(D.paintMap.some((p) => /MY2022–23 white/.test(p.note) && /ABA \/ BH/.test(p.note)));
assert.ok(D.paintMap.some((p) => /MY2020–21 adventure silver/.test(p.note) && /BGA \/ KDA/.test(p.note)));
assert.ok(D.paintMap.every((p) => !/Gen 2|2024|ACA|CCB/.test(p.note)), 'no Gen 2 paint scheme borrowed');

// ── rims / finish previews ──
assert.deepEqual(
  [D.rims.front.size, D.rims.front.holes, D.rims.front.partNo],
  ['17 × 3.00', 36, '28609001033JAA'],
);
assert.deepEqual(
  [D.rims.rear.size, D.rims.rear.holes, D.rims.rear.partNo],
  ['17 × 4.00', 36, '28610001033JAA'],
);
for (const [cat, label] of [[GEN1, 'Gen 1'], [E4, 'E4']]) {
  assertFiche('28609001033JAA', 'front-wheel', cat, `${label} front wheel cpl.`);
  assertFiche('28610001033JAA', 'rear-wheel', cat, `${label} rear wheel cpl.`);
}
assertFiche('28109071169', 'front-wheel', GEN1, '36 front spokes');
assertFiche('28110071170', 'rear-wheel', GEN1, '18 rear 170 mm spokes');
assertFiche('28110071182', 'rear-wheel', GEN1, '18 rear 182 mm spokes');
assert.ok(/front-wheel ref 1/.test(D.rims.front.src) && /front-wheel ref 11/.test(D.rims.front.src));
assert.ok(/rear-wheel ref 1/.test(D.rims.rear.src) && /rear-wheel ref 18/.test(D.rims.rear.src) && /rear-wheel ref 32/.test(D.rims.rear.src));
assert.ok(D.rims.front.name.includes('3.00 × 17') && D.rims.rear.name.includes('4.00 × 17'));
assert.ok(/estimate/i.test(D.rims.front.src) && /estimate/i.test(D.rims.rear.src), 'rim widths flagged as estimates');
assert.ok(/Svartpilen 401 MY2018/.test(D.rims.front.src) && /Svartpilen 401 MY2018/.test(D.rims.rear.src));
assert.equal(D.rims.finishes[0].id, 'oem');
assert.match(D.rims.finishes[0].label, /beige-gray anodised/i);
assert.equal(D.rims.finishes[0].hex.toLowerCase(), '#7b6357');
assert.deepEqual(D.rims.finishes.map((f) => f.id), ['oem', 'black', 'silver', 'gold', 'polished']);
assert.ok(/finish-only/i.test(D.rims.note) && /documented estimates/i.test(D.rims.note));

// ── tyres ──
assert.equal(D.tyres.oem.front, '110/70-17');
assert.equal(D.tyres.oem.rear, '150/60-17');
assert.match(D.tyres.oem.brand, /Metzeler Sportec M5 Interact/);
assert.equal(D.tyres.oem.knobPattern, 'street');
assert.equal(D.tyres.oem.street, true);
assert.equal(D.tyres.oem.frontPartNo, undefined, 'fiche has no separate OEM tyre part number');
assert.equal(D.tyres.oem.rearPartNo, undefined, 'fiche has no separate OEM tyre part number');
assert.deepEqual(D.tyres.alternatives, []);
assert.match(D.tyres.oem.src, /dimensions\.json wheels\.tyres\.gen1/);
assert.match(D.tyres.oem.src, /no separate OEM tyre part number/);

// ── 2020–23 stock exhaust ──
assert.deepEqual(D.stockExhaustParts.map((p) => p.partNo), ['94305007031', '28105050044', '28605083033']);
for (const p of D.stockExhaustParts) {
  const hit = assertFiche(p.partNo, 'exhaust-system', GEN1, p.name);
  assert.equal(p.qty, 1);
  assert.equal(hit.qty, 1);
  assert.ok(p.src.includes(`C8-WCM-2020-VIT`) && p.src.includes(`exhaust-system ref ${hit.ref}`), `${p.partNo} cites the 2020–23 fiche ref`);
}
const gen2Exhaust = new Set(rows.filter((r) => r.catalogue === GEN2 && r.assembly === 'exhaust-system').map((r) => r.partNo));
assert.ok(!D.stockExhaustParts.some((p) => gen2Exhaust.has(p.partNo)), 'no Gen 2 exhaust parts');

// ── 2020–23 stock intake ──
assert.deepEqual(D.stockIntakeParts.map((p) => p.partNo), ['94306001000', '93006015000', '93006001060']);
for (const p of D.stockIntakeParts) {
  const hit = assertFiche(p.partNo, 'air-filter', GEN1, p.name);
  assert.equal(p.qty, 1);
  assert.equal(hit.qty, 1);
  assert.ok(p.src.includes(`C8-WCM-2020-VIT`) && p.src.includes(`air-filter ref ${hit.ref}`), `${p.partNo} cites the 2020–23 fiche ref`);
}
assert.ok(!find('93306001044', 'air-filter', GEN1).length, '2018–19 airbox kit is not claimed for the 2020–23 model');
assert.ok(!D.stockIntakeParts.some((p) => p.partNo === '93306001044'), 'E4 airbox not used');

// ── E4 variant / no invented or borrowed parts ──
assert.deepEqual(Object.keys(D.stockExhaustVariants), ['vit401g1-stock-e4']);
const e4 = D.stockExhaustVariants['vit401g1-stock-e4'];
assert.deepEqual(e4.map((p) => p.partNo), ['93805007000', '93605008000', '93505050000', '28505083000']);
for (const p of e4) {
  const hit = assertFiche(p.partNo, 'exhaust-system', E4, p.name);
  assert.equal(p.qty, 1);
  assert.equal(hit.qty, 1);
  assert.ok(p.src.includes(`C8-WCM-2018-VIT`) && p.src.includes(`exhaust-system ref ${hit.ref}`), `${p.partNo} cites the E4 fiche ref`);
  assert.ok(!find(p.partNo, 'exhaust-system', GEN1).length, `${p.partNo} is not claimed as a 2020–23 stock part`);
}
assert.deepEqual(D.accessories, {}, 'no borrowed accessories');

// Every part number in the workshop export must exist in the fiche and never only in Gen 2.
const partNoIndex = new Set(rows.filter((r) => [E4, GEN1].includes(r.catalogue)).map((r) => r.partNo));
const gen2Only = new Set(rows.filter((r) => r.catalogue === GEN2).map((r) => r.partNo));
for (const n of partNoIndex) gen2Only.delete(n);
const seenPartNos = [];
(function walk(v, key) {
  if (!v || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
  if (typeof v.partNo === 'string') seenPartNos.push(v.partNo);
  for (const [k, x] of Object.entries(v)) walk(x, k);
})(D, '');
assert.ok(seenPartNos.length >= 12, 'workshop export has real part references');
for (const partNo of seenPartNos) {
  assert.ok(partNoIndex.has(partNo), `${partNo} exists in the Gen 1 fiche`);
  assert.ok(!gen2Only.has(partNo), `${partNo} is not a Gen 2-only part`);
  assert.ok(!/^(A6|963)/.test(partNo), `${partNo} is not a Gen 2 part number`);
}

// ── exhaust options: only the existing 2020–23 stock option stays physical ──
const options = exhaustOptions('vit401g1');
const optionIds = new Set(options.map((o) => o.id));
assert.equal(D.defaultExhaustId, 'vit401g1-stock');
assert.ok(optionIds.has(D.defaultExhaustId), 'default exhaust id exists in the existing audio options');
assert.ok(optionIds.has('vit401g1-stock-e4'));
assert.ok(optionIds.has('vit401g1-straight'));
for (const key of Object.keys(D.stockExhaustVariants)) assert.ok(optionIds.has(key), `variant id ${key} is an existing audio option`);
for (const o of options) {
  const v = D.exhaustVisual(o);
  if (o.id === D.defaultExhaustId) {
    assert.equal(v.kind, 'stock');
    assert.ok(/94305007031/.test(v.label) && /28105050044/.test(v.label) && /28605083033/.test(v.label));
  } else {
    assert.equal(v.kind, 'sound-only', `${o.id}: differing/unsupported fitment is sound-only`);
    assert.ok(/sound-only/i.test(v.label) && /stock 2020–23 3D exhaust retained/.test(v.label), `${o.id}: clear sound-only label`);
  }
}
assert.equal(options.length, 16, 'all 16 existing Vitpilen Gen 1 exhaust options checked');
assert.ok(!D.stockExhaustVariants['vit401g1-stock-e4'].some((p) => find(p.partNo, 'exhaust-system', GEN1).length));
assert.ok(/2018–19 Euro 4/.test(D.exhaustVisual(options.find((o) => o.id === 'vit401g1-stock-e4')).label));

// ── catalogue provenance and no unwanted Gen 2 items ──
assert.ok(parts.catalogueSources.some((s) => s.id === GEN1 && s.role === 'PRIMARY BOM 2020-2023'));
assert.ok(parts.catalogueSources.some((s) => s.id === E4 && s.role === 'PRIMARY BOM 2018-2019'));
const serialized = JSON.stringify(D);
for (const bad of ['96305107000', '96305050000', '96305090000', 'A61609001044C1', 'A61610001044C1', 'A61708063010ACA', 'CCB']) {
  assert.ok(!serialized.includes(bad), `no unwanted Gen 2 item ${bad}`);
}
for (const srcText of [
  ...D.stockExhaustParts.map((p) => p.src),
  ...D.stockIntakeParts.map((p) => p.src),
  ...e4.map((p) => p.src),
  D.rims.front.src, D.rims.rear.src, D.tyres.oem.src,
]) {
  assert.ok(srcText.includes('research/husqvarna-vitpilen401/'), 'source cites the saved research data');
}
assert.ok(!/\bvit401g2|2024|Gen 2/.test(D.paintTitle + D.stockIntakeParts.map((p) => p.name).join(' ')));

console.log(`vit-catalog-test: ok (${options.length} audio options; 2020–23 stock exhaust 94305007031/28105050044/28605083033, E4 sound-only 4 parts, 3.00/4.00×17 36-hole rims, ${seenPartNos.length} fiche-checked part refs)`);
