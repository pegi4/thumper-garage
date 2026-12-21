// Bounded offline checks for the 2005 Yamaha FZ6-S Fazer S1 (5VX6, EU/UK, non-ABS) workshop data
// against the saved real 2005 5VX6 parts catalogue and the neighbouring variants on disk.
// Run: node tools/fz6-catalog-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const { fz6 } = await import('../src/data/fz6.js');
const { fz6Workshop: D } = await import('../src/config/data/fz6.js');
const { exhaustOptions } = await import('../src/audio/exhausts.js');

const CAT = 'research/yamaha-fz6-fazer/data/catalogue_fz6fazer_2005_5vx6.json';
const catalog = readJson(CAT);
const rows = catalog.rows.filter((r) => (r.models || []).includes('5VX6') && r.qty?.hasOwnProperty('5VX6'));
const byPart = (partNo) => rows.filter((r) => r.partNo === partNo);

const assertOemRow = (partNo, qty, label, where = {}) => {
  const hits = byPart(partNo);
  assert.ok(hits.length > 0, `${label}: ${partNo} must exist in the real 2005 5VX6 catalogue`);
  const hit = hits.find((r) => r.qty['5VX6'] === qty && (!where.fig || r.fig === String(where.fig)) && (!where.ref || r.ref === String(where.ref)));
  assert.ok(hit, `${label}: ${partNo} qty ${qty}${where.fig ? ` at FIG ${where.fig} ref ${where.ref}` : ''} must match the 2005 5VX6 catalogue (found ${hits.map((r) => `${r.fig}/${r.ref} qty ${r.qty['5VX6']}`).join(', ')})`);
  return hit;
};

const colours = readJson('research/yamaha-fz6-fazer/colours.json');
const colour = (abbrev) => colours.colourCodes.find((c) => c.abbrev === abbrev);

// ── identity / three documented 2005 paint schemes ──
assert.equal(D.colors, fz6.colors, 'workshop colours come from the fz6 data module');
assert.equal(D.colors.length, 3, 'three documented 2005 colour types A/B/C');
assert.equal(D.defaultExhaustId, fz6.sound.stockExhaustId);
assert.equal(D.paintMap.length, D.colors.length);
assert.ok(/5VX6/.test(D.paintTitle) && /2005/.test(D.paintTitle));
assert.ok(/OEM/.test(D.paintBadge) && /estimated/i.test(D.paintBadge));

const schemed = [
  ['A', 'Galaxy Blue', 'DPBML', '0865', 'silver', 'SL', '0035'],
  ['B', 'Diamond Black', 'DNMB', '0853', 'low-gloss black', 'LGB', '0098'],
  ['C', 'Silver Storm', 'BS4', '0820', 'low-gloss black', 'LGB', '0098'],
];
for (const [i, [type, name, abbrev, code, wheelFinish, wheelAbbrev, wheelCode]] of schemed.entries()) {
  const c = colour(abbrev);
  const w = colour(wheelAbbrev);
  assert.ok(c && c.colourCode === code && c.marketingName === name, `${abbrev} ${code} is the documented ${name} code`);
  assert.ok(w && w.colourCode === wheelCode, `${wheelAbbrev} ${wheelCode} exists in colours.json`);
  assert.match(D.colors[i].name, new RegExp(`\\b${type}\\b.*${name}.*${abbrev} ${code}.*${wheelFinish} wheels.*${wheelAbbrev} ${wheelCode}`, 'i'));
  assert.equal(D.colors[i].primary, c.rgbHint.hex, `${type} body hex follows colours.json estimate`);
  assert.equal(D.colors[i].rims, w.rgbHint.hex, `${type} wheel hex follows ${wheelAbbrev} rgbHint`);
  const note = D.paintMap[i].note;
  assert.equal(D.paintMap[i].match, 'estimate');
  assert.ok(note.includes(name) && note.includes(`${abbrev} ${code}`), `paint note ${i} names the documented colour/code`);
  assert.ok(new RegExp(`${wheelFinish}.*5-spoke|5-spoke.*${wheelFinish}`, 'i').test(note), `paint note ${i} states the 2005 wheel finish rule`);
  assert.ok(/hex is a photo estimate/i.test(note) && /rgbHint/i.test(note) && /no published paint chip/i.test(note), `paint note ${i} honestly labels estimated hex`);
  assert.ok(note.includes('2005 press photos'), `paint note ${i} cites the 2005 finish evidence`);
}

// ── OEM 5-spoke cast wheels, 2005-specific SL / LGB part numbers ──
assert.deepEqual([D.rims.front.size, D.rims.rear.size], ['17 × MT3.50', '17 × MT5.50']);
assert.deepEqual([D.rims.front.spokes, D.rims.rear.spokes], [5, 5]);
assert.equal(D.rims.front.partNo, '5SL-25168-00-35');
assert.equal(D.rims.front.lgbPartNo, '5SL-25168-00-98');
assert.equal(D.rims.rear.partNo, '5SL-25338-00-35');
assert.equal(D.rims.rear.lgbPartNo, '5SL-25338-00-98');
const fSL = assertOemRow('5SL-25168-00-35', 1, 'front SL wheel', { fig: 29, ref: 1 });
const fLGB = assertOemRow('5SL-25168-00-98', 1, 'front LGB wheel', { fig: 29, ref: 1 });
const rSL = assertOemRow('5SL-25338-00-35', 1, 'rear SL wheel', { fig: 31, ref: 1 });
const rLGB = assertOemRow('5SL-25338-00-98', 1, 'rear LGB wheel', { fig: 31, ref: 1 });
assert.match(fSL.remarks, /SL PARA DPBML/);
assert.match(fLGB.remarks, /LGB PARA DNMB,BS4/);
assert.match(rSL.remarks, /SL PARA DPBML/);
assert.match(rLGB.remarks, /LGB PARA DNMB,BS4/);
for (const [rim, label] of [[D.rims.front, 'front'], [D.rims.rear, 'rear']]) {
  assert.ok(/5-spoke/.test(rim.name) && /cast aluminium/i.test(rim.name), `${label} rim is named as a 5-spoke cast aluminium wheel`);
  assert.ok(rim.src.includes(CAT) && rim.src.includes('SL PARA DPBML') && rim.src.includes('LGB PARA DNMB,BS4'), `${label} rim cites both 2005 catalogue colour remarks`);
  assert.ok(/17 × MT/.test(rim.src) && /5-spoke/.test(rim.src), `${label} rim cites OEM dimensions/spoke count`);
}
const finishIds = D.rims.finishes.map((f) => f.id);
assert.equal(finishIds[0], 'oem', 'OEM finish follows the paint scheme');
assert.ok(finishIds.includes('silver') && finishIds.includes('low-gloss-black'), 'both documented OEM wheel finishes are available');
assert.ok(D.rims.finishes.length >= 4, 'realistic finish choices beyond OEM follow-scheme');
const silverFinish = D.rims.finishes.find((f) => f.id === 'silver');
const lgbFinish = D.rims.finishes.find((f) => f.id === 'low-gloss-black');
assert.equal(silverFinish.hex.toLowerCase(), colour('SL').rgbHint.hex.toLowerCase());
assert.equal(lgbFinish.hex.toLowerCase(), colour('LGB').rgbHint.hex.toLowerCase());
assert.ok(/finish-only/i.test(D.rims.note) && /estimate/i.test(D.rims.note) && /5-spoke/.test(D.rims.note));

// ── OE road tyres ──
assert.equal(D.tyres.oem.front, '120/70 ZR17 M/C (58W)');
assert.equal(D.tyres.oem.rear, '180/55 ZR17 M/C (73W)');
assert.ok(/Bridgestone/.test(D.tyres.oem.brand) && /BT020/.test(D.tyres.oem.brand) && /Dunlop/.test(D.tyres.oem.brand) && /D252/.test(D.tyres.oem.brand));
assert.equal(D.tyres.oem.knobPattern, 'street');
assert.equal(D.tyres.oem.street, true);
assert.deepEqual(D.tyres.alternatives, [], 'no invented road-tyre alternatives');
assert.equal(D.tyres.oem.frontPartNo, '94112-17066');
assert.equal(D.tyres.oem.rearPartNo, '94118-17041');
assertOemRow('94112-17066', 1, 'OEM front Bridgestone tyre', { fig: 29, ref: 5 });
assertOemRow('94112-17067', 1, 'OEM front Dunlop tyre', { fig: 29, ref: 5 });
assertOemRow('94118-17041', 1, 'OEM rear Bridgestone tyre', { fig: 31, ref: 9 });
assertOemRow('94118-17053', 1, 'OEM rear Dunlop tyre', { fig: 31, ref: 9 });
assert.ok(D.tyres.oem.src.includes('94112-17067') && D.tyres.oem.src.includes('94118-17053'), 'source records both catalogue tyre suppliers');
assert.ok(/BT020 GG or D252/.test(D.tyres.oem.src) && /MODELING-SHEET\.md/.test(D.tyres.oem.src));

// ── stock exhaust (including twin-outlet underseat can), every row checked against 5VX6 ──
const exhaustExpected = ['5VX-14602-00', '3YF-14613-01', '90179-08410', '5VX-14740-00', '3XW-14714-00', '5VX-14710-00', '5EB-14714-01', '5VX-1467K-00', '5VX-14708-10', '5VX-21446-10', '5VX-21446-00'];
assert.deepEqual(D.stockExhaustParts.map((p) => p.partNo), exhaustExpected);
const expectedExhaustQty = { '5VX-14602-00': 1, '3YF-14613-01': 4, '90179-08410': 8, '5VX-14740-00': 1, '3XW-14714-00': 1, '5VX-14710-00': 1, '5EB-14714-01': 1, '5VX-1467K-00': 1, '5VX-14708-10': 1, '5VX-21446-10': 1, '5VX-21446-00': 1 };
for (const p of D.stockExhaustParts) {
  assert.equal(p.qty, expectedExhaustQty[p.partNo], `${p.partNo} quantity`);
  const hit = assertOemRow(p.partNo, p.qty, p.name);
  assert.ok(p.src.includes(CAT) && p.src.includes(`FIG ${hit.fig}`) && p.src.includes(`ref ${hit.ref}`), `${p.partNo} cites the 5VX6 fig/ref`);
  assert.ok(p.src.includes(hit.figTitle), `${p.partNo} cites the 5VX6 assembly title`);
}
const muffler = D.stockExhaustParts.find((p) => p.partNo === '5VX-14710-00');
assert.match(muffler.name, /twin outlet|two round outlet/i, 'stock muffler row names the twin outlet can');
assert.match(muffler.name, /underseat|shell/i);

// ── stock intake, every row checked against 5VX6 ──
const intakeExpected = ['5VX-13750-01', '5VX-14411-00', '5VX-14421-00', '5VX-14451-00', '5SL-13586-01', '5SL-13596-01', '5VX-14840-00'];
assert.deepEqual(D.stockIntakeParts.map((p) => p.partNo), intakeExpected);
const expectedIntakeQty = { '5VX-13750-01': 1, '5VX-14411-00': 1, '5VX-14421-00': 1, '5VX-14451-00': 1, '5SL-13586-01': 2, '5SL-13596-01': 2, '5VX-14840-00': 1 };
for (const p of D.stockIntakeParts) {
  assert.equal(p.qty, expectedIntakeQty[p.partNo], `${p.partNo} quantity`);
  const hit = assertOemRow(p.partNo, p.qty, p.name);
  assert.ok(p.src.includes(CAT) && p.src.includes(`FIG ${hit.fig}`) && p.src.includes(`ref ${hit.ref}`), `${p.partNo} cites the 5VX6 fig/ref`);
  assert.ok(p.src.includes(hit.figTitle), `${p.partNo} cites the 5VX6 assembly title`);
}

// ── all part references exist in 5VX6 and none come only from variants/other bikes ──
const variantOnlyDiff = new Set();
const parts = readJson('research/yamaha-fz6-fazer/parts.json');
for (const list of Object.values(parts.variantDifferences || {})) {
  for (const r of list) if (!byPart(r.partNo).length) variantOnlyDiff.add(r.partNo);
}
const otherCatalogs = fs.readdirSync(path.join(root, 'research/yamaha-fz6-fazer/data'))
  .filter((f) => /^catalogue_fz6.*\.json$/.test(f) && f !== path.basename(CAT));
const variantOnly = new Set();
for (const f of otherCatalogs) {
  const c = readJson(`research/yamaha-fz6-fazer/data/${f}`);
  for (const r of c.rows || []) if (r.partNo && !byPart(r.partNo).length) variantOnly.add(r.partNo);
}
const usedPartNos = [];
(function walk(v) {
  if (!v || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v) walk(x); return; }
  for (const [k, x] of Object.entries(v)) {
    if (/partNo$|^partNo/.test(k) && typeof x === 'string') usedPartNos.push(x);
    walk(x);
  }
})(D);
assert.ok(usedPartNos.length >= 20, 'workshop export carries real OEM part references');
for (const partNo of usedPartNos) {
  assert.ok(byPart(partNo).length > 0, `${partNo} exists in the 2005 5VX6 catalogue`);
  assert.ok(!variantOnlyDiff.has(partNo), `${partNo} is not a variant-only part from parts.json`);
  assert.ok(!variantOnly.has(partNo), `${partNo} is not borrowed from another FZ6 variant catalogue`);
}
const serialized = JSON.stringify(D);
for (const forbidden of ['5VX-21110-08', '5VX-13750-02', '5VX-13750-00', '5VX-14710-01', '4S8-14610-00', '4S8-14740-00', '5S3-13750-00', '5VX-2581T-01']) {
  assert.ok(!serialized.includes(forbidden), `no other-variant part ${forbidden}`);
}
assert.deepEqual(D.stockExhaustVariants, {}, 'no later variant stock exhaust claimed for 5VX6');
assert.deepEqual(D.accessories, {}, 'no borrowed accessories');

// ── actual audio options exposed; every non-stock option is sound-only with stock 3D retained ──
const options = exhaustOptions('fz6');
const optionIds = options.map((o) => o.id);
assert.deepEqual([...optionIds], ['fz6-stock', 'fz6-leovince-lvone', 'fz6-twobrothers-m2', 'fz6-gpr-ghost', 'fz6-gpr-m3-poppy', 'fz6-scorpion-factory', 'fz6-leovince-full', 'fz6-akrapovic-style-virtual', 'fz6-decat', 'fz6-slipon', 'fz6-straight']);
assert.ok(optionIds.includes(D.defaultExhaustId), 'default exhaust id exists in exhaustOptions(fz6)');
let checked = 0;
for (const o of options) {
  const v = D.exhaustVisual(o);
  checked++;
  if (o.id === D.defaultExhaustId) {
    assert.equal(v.kind, 'stock');
    for (const partNo of ['5VX-14602-00', '5VX-14740-00', '5VX-14710-00', '5VX-14708-10']) {
      assert.ok(v.label.includes(partNo), `stock visual label names ${partNo}`);
    }
    assert.match(v.label, /twin.outlet/i);
  } else {
    assert.equal(v.kind, 'sound-only', `${o.id}: non-stock option keeps stock 3D assembly`);
    assert.match(v.label, /sound-only/i, `${o.id}: label states sound-only`);
    assert.ok(v.label.includes('stock 2005 5VX6 3D exhaust retained'), `${o.id}: label states stock 3D exhaust retained`);
  }
}
assert.equal(checked, 11, 'all actual exhaustOptions(fz6) entries checked');

console.log(`fz6-catalog-test: ok (${options.length} audio options; 3 paints; OEM 5-spoke MT3.50/MT5.50 wheels SL/LGB; 120/70 + 180/55 road tyres; ${D.stockExhaustParts.length} exhaust rows incl. twin-outlet 5VX-14710-00; ${D.stockIntakeParts.length} intake rows; ${usedPartNos.length} 5VX6-verified part refs)`);
