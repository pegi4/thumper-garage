// Bounded offline checks for the 2020 BMW F 900 XR (K84, 0K21 EU full-power) workshop data
// against the saved early EU/ECE dealer fiche, colours.json and the actual audio options.
// Run: node tools/f900xr-catalog-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const { f900xr } = await import('../src/data/f900xr.js');
const { f900xrWorkshop: D } = await import('../src/config/data/f900xr.js');
const { exhaustOptions, intakeOptions } = await import('../src/audio/exhausts.js');

const EU = 'f-900-xr-0k21-0k23-ece';
const NEW = 'f-900-xr-25-0r01-0r03-ece';
const parts = readJson('research/bmw-f900xr/parts.json');
const colours = readJson('research/bmw-f900xr/colours.json');

const assemblies = new Map(parts.assemblies.filter((a) => a.catalogue === EU).map((a) => [a.code, a]));
const earlyRows = parts.assemblies.filter((a) => a.catalogue === EU).flatMap((a) => a.parts.map((p) => ({ ...p, code: a.code, title: a.name })));
const newOnlyParts = new Set(
  parts.assemblies.filter((a) => a.catalogue === NEW).flatMap((a) => a.parts.map((p) => p.partNo)),
);
for (const a of parts.assemblies.filter((x) => x.catalogue === NEW)) {
  for (const p of a.parts) if (earlyRows.some((r) => r.partNo === p.partNo)) newOnlyParts.delete(p.partNo);
}

const rowsByPart = (partNo) => earlyRows.filter((r) => r.partNo === partNo);

const assertOemRow = (partNo, qty, label, where = {}) => {
  const hits = rowsByPart(partNo);
  assert.ok(hits.length > 0, `${label}: ${partNo} must exist in the early EU fiche ${EU}`);
  const hit = hits.find((r) =>
    r.qty === qty
    && (!where.code || r.code === where.code)
    && (!where.ref || r.ref === where.ref)
    && (!where.title || r.title === where.title)
    && (r.years || []).some((y) => /MY2020-2024/.test(y)));
  assert.ok(
    hit,
    `${label}: ${partNo} qty ${qty}${where.code ? ` at ${where.code} ref ${where.ref}` : ''} must match the early EU fiche (found ${hits.map((r) => `${r.code}/${r.ref} qty ${JSON.stringify(r.qty)} years ${JSON.stringify(r.years)}`).join(', ')})`,
  );
  return hit;
};

// ── identity / generation: 2020 0K21 EU full-power ──
assert.equal(f900xr.id, 'f900xr');
assert.equal(f900xr.modelCode, '0K21 (K84)');
assert.equal(f900xr.market, 'EU');
assert.match(f900xr.variant, /0K21 EU.*full-power/i);
assert.match(f900xr.variant, /not the A2/i);
assert.equal(f900xr.engine.torque_nm, 92);
assert.equal(f900xr.engine.torque_rpm, 6500);
assert.equal(f900xr.engine.power_rpm, 8500);
assert.equal(f900xr.engine.limiter_rpm, 9000);
assert.ok(Math.abs(f900xr.engine.power_hp * 0.7457 - 77) < 0.01);
assert.match(f900xr.years, /MY2020.2024/);
assert.ok(!JSON.stringify(D).includes(NEW), 'workshop data does not cite the 2025+ catalogue');

// ── two documented 2020 paint schemes (index 0 Light White, 1 Racing Red Sport) ──
assert.equal(D.colors, f900xr.colors, 'workshop colours come from the f900xr data module');
assert.equal(D.colors.length, 2, 'two documented 2020 paint schemes');
assert.equal(D.defaultExhaustId, f900xr.sound.stockExhaustId);
assert.equal(D.defaultExhaustId, 'f900xr-stock');
assert.equal(D.paintMap.length, D.colors.length);
assert.match(D.paintTitle, /F 900 XR/);
assert.match(D.paintTitle, /2020/);
assert.match(D.paintTitle, /0K21/);
assert.match(D.paintTitle, /Light White/);
assert.match(D.paintTitle, /Racing Red/);
assert.match(D.paintBadge, /YNB5/);
assert.match(D.paintBadge, /YNA5/);
assert.match(D.paintBadge, /estimated/i);

const myColours = (code) => colours.modelYearColours.filter((c) => c.code === code);
const lightWhite = myColours('YNB5');
const racingRed = myColours('YNA5');
assert.ok(lightWhite.some((c) => /MY2020/.test(c.year) && /Light White/i.test(c.name) && /silver rims/i.test(c.secondary)), 'YNB5 Light White MY2020 with silver rims');
assert.ok(racingRed.some((c) => /MY2020/.test(c.year) && /Racing Red/i.test(c.name) && /black rims/i.test(c.secondary) && /gold.*fork/i.test(c.secondary)), 'YNA5 Racing Red MY2020 with black rims and gold fork');
assert.equal(D.colors[0].primary, '#e7e7e7');
assert.equal(D.colors[1].primary, '#db2d2b');
assert.match(D.colors[0].name, /YNB5.*Light White.*silver wheels.*black fork/i);
assert.match(D.colors[1].name, /YNA5.*Racing Red.*black wheels.*gold/i);
assert.equal(D.colors[0].rims, '#b9bcc0');
assert.equal(D.colors[1].rims, '#18191b');
const forkBlack = assertOemRow('31 42 8 358 765', 2, 'black fork tube', { code: '31_1410', ref: '01' });
const forkGold = assertOemRow('31 42 9 467 894', 2, 'gold fork tube', { code: '31_1410', ref: '01' });
assert.match(forkBlack.name, /Fork tube, black/i);
assert.match(forkGold.name, /Fork tube, gold/i);

const paint0 = D.paintMap[0];
const paint1 = D.paintMap[1];
assert.equal(paint0.match, 'estimate');
assert.equal(paint1.match, 'estimate');
assert.ok(paint0.note.includes('Light White') && paint0.note.includes('YNB5') && /silver cast rims/i.test(paint0.note) && /black fork tubes/i.test(paint0.note));
assert.ok(paint0.note.includes('31 42 8 358 765') && paint0.note.includes('31_1410'));
assert.ok(paint1.note.includes('Racing Red') && paint1.note.includes('YNA5') && /black cast rims/i.test(paint1.note) && /gold anodised fork tubes/i.test(paint1.note));
assert.ok(paint1.note.includes('31 42 9 467 894') && paint1.note.includes('31_1410'));
for (const note of [paint0.note, paint1.note]) {
  assert.match(note, /hex is an approximate studio-photo sample/i);
  assert.match(note, /not a published paint chip/i);
  assert.match(note, /Granite Grey metallic matt/i);
}

// ── OEM cast wheels: silver for YNB5, black for YNA5, 3.50 / 5.50 × 17 ──
assert.deepEqual([D.rims.front.size, D.rims.rear.size], ['17 × MT3.50', '17 × MT5.50']);
assert.equal(D.rims.front.partNo, '36 31 8 531 205');
assert.equal(D.rims.front.blackPartNo, '36 31 8 550 395');
assert.equal(D.rims.rear.partNo, '36 31 8 567 893');
assert.equal(D.rims.rear.blackPartNo, '36 31 9 457 007');
const frontSilver = assertOemRow('36 31 8 531 205', 1, 'front silver rim', { code: '36_2476', ref: '01' });
const frontBlack = assertOemRow('36 31 8 550 395', 1, 'front black rim', { code: '36_2476', ref: '01' });
const rearSilver = assertOemRow('36 31 8 567 893', 1, 'rear silver rim', { code: '36_2480', ref: '01' });
const rearBlack = assertOemRow('36 31 9 457 007', 1, 'rear black rim', { code: '36_2480', ref: '01' });
assert.match(frontSilver.name, /Cast iron rim silver front/i);
assert.match(frontBlack.name, /Cast wheel, black, front/i);
assert.match(rearSilver.name, /Cast iron rim silver rear/i);
assert.match(rearBlack.name, /Cast rim, black rear/i);
assert.match(frontSilver.supplement, /3[.,]5X17/);
assert.match(frontBlack.supplement, /3[.,]5X17/);
assert.match(rearSilver.supplement, /5\.5X17/);
assert.match(rearBlack.supplement, /5\.5X17/);
for (const [rim, label, code, title] of [
  [D.rims.front, 'front', '36_2476', 'Cast rim, front'],
  [D.rims.rear, 'rear', '36_2480', 'Cast rim, rear'],
]) {
  assert.ok(rim.name.includes('cast aluminium wheel'), `${label} rim named as cast aluminium`);
  assert.ok(rim.src.includes(EU) && rim.src.includes(code) && rim.src.includes(title) && rim.src.includes('ref 01'), `${label} rim cites early fiche assembly/ref`);
  assert.ok(rim.src.includes(rim.partNo) && rim.src.includes(rim.blackPartNo), `${label} rim cites both silver and black part numbers`);
  assert.ok(/Cast iron rim silver/i.test(rim.src) && /black/i.test(rim.src), `${label} rim cites catalogue silver/black names`);
  assert.ok(/3\.50|5\.50/.test(rim.src) && /MODELING-SHEET\.md/.test(rim.src) && /colours\.json/.test(rim.src));
}
const finishIds = D.rims.finishes.map((f) => f.id);
assert.equal(finishIds[0], 'oem', 'OEM finish follows the paint scheme');
assert.ok(finishIds.includes('silver') && finishIds.includes('black'), 'both documented OEM wheel finishes are available');
assert.ok(D.rims.finishes.length >= 4, 'realistic finish choices beyond OEM follow-scheme');
assert.equal(D.rims.finishes.find((f) => f.id === 'silver').hex.toLowerCase(), D.colors[0].rims);
assert.equal(D.rims.finishes.find((f) => f.id === 'black').hex.toLowerCase(), D.colors[1].rims);
assert.match(D.rims.note, /finish-only preview/i);
assert.match(D.rims.note, /estimate/i);
assert.match(D.rims.note, /spoke count is not stated/i);
assert.ok(D.rims.note.includes('36 31 8 531 205') && D.rims.note.includes('36 31 8 550 395'));

// ── OE road tyres: fitment sizes only; no invented part numbers ──
assert.equal(D.tyres.oem.front, '120/70 ZR17 M/C (58W)');
assert.equal(D.tyres.oem.rear, '180/55 ZR17 M/C (73W)');
assert.match(D.tyres.oem.brand, /OEM road tyre fitment/i);
assert.match(D.tyres.oem.brand, /supplier.*not listed/i);
assert.equal(D.tyres.oem.knobPattern, 'street');
assert.equal(D.tyres.oem.street, true);
assert.equal(D.tyres.oem.frontPartNo, undefined, 'no fabricated front tyre part number');
assert.equal(D.tyres.oem.rearPartNo, undefined, 'no fabricated rear tyre part number');
assert.deepEqual(D.tyres.alternatives, [], 'no invented road-tyre alternatives');
assert.ok(D.tyres.oem.src.includes('MODELING-SHEET.md') && D.tyres.oem.src.includes('VERIFICATION.md'));
assert.match(D.tyres.oem.src, /no separate tyre rows/i);
assert.match(D.tyres.oem.src, /without part numbers/i);
assert.ok(D.tyres.oem.front.includes(f900xr.wheels.front_tire.split(',')[0]));
assert.ok(D.tyres.oem.rear.includes(f900xr.wheels.rear_tire.split(',')[0]));
assert.equal(earlyRows.filter((r) => /reifen|120\/70|180\/55|\btyre\b/i.test(r.name + ' ' + (r.supplement || ''))).length, 0, 'early fiche has no tyre rows');

// ── stock exhaust: 2-into-1 manifold + clamp + right underfloor silencer, every row checked ──
const exhaustExpected = [
  ['18 51 8 394 361', 1, '18_1765', '01'],
  ['11 78 8 405 117', 1, '18_1765', '02'],
  ['11 78 8 393 838', 1, '18_1765', '03'],
  ['18 21 7 676 551', 4, '18_1765', '04'],
  ['18 51 9 899 020', 1, '18_1765', '05'],
  ['18 51 8 529 128', 5, '18_1765', '06'],
  ['46 63 7 694 548', 5, '18_1765', '07'],
  ['18 51 8 565 022', 1, '18_1765', '08'],
  ['18 51 8 358 802', 1, '18_1765', '09'],
  ['18 51 8 358 801', 1, '18_1765', '10'],
  ['18 51 8 553 721', 1, '18_1765', '11'],
  ['18 21 7 717 852', 2, '18_1765', '12'],
  ['18 51 8 393 198', 1, '18_1765', '15'],
  ['07 12 9 907 383', 4, '18_1765', '16'],
  ['18 51 8 358 803', 1, '18_1765', '17'],
  ['18 51 8 563 059', 1, '18_1765', '18'],
  ['07 12 9 907 404', 2, '18_1765', '19'],
  ['11 78 9 457 295', 1, '18_1765', '20'],
  ['07 12 9 908 527', 1, '18_1765', '21'],
  ['18 51 8 542 088', 1, '18_1765', '22'],
];
assert.deepEqual(D.stockExhaustParts.map((p) => p.partNo), exhaustExpected.map(([partNo]) => partNo));
for (const [i, p] of D.stockExhaustParts.entries()) {
  const [partNo, qty, code, ref] = exhaustExpected[i];
  assert.equal(p.partNo, partNo);
  assert.equal(p.qty, qty, `${partNo} quantity`);
  const hit = assertOemRow(partNo, qty, p.name, { code, ref });
  assert.ok(p.src.includes(EU) && p.src.includes(`${code} ${hit.title} ref ${ref}`), `${partNo} cites the early fiche assembly title and fig/ref`);
}
const manifold = D.stockExhaustParts.find((p) => p.partNo === '18 51 8 394 361');
assert.match(manifold.name, /EU5/);
assert.match(manifold.name, /2-into-1|pre-silencer/i);
assert.match(manifold.name, /catalyst/i);
assert.equal(assertOemRow('18 51 8 394 361', 1, 'EU5 manifold', { code: '18_1765', ref: '01' }).supplement, 'EU5');
assert.match(manifold.src, /Exhaust manifold with end muffler/);
const silencer = D.stockExhaustParts.find((p) => p.partNo === '18 51 8 565 022');
assert.match(silencer.name, /Rear muffler/i);
assert.match(silencer.name, /underfloor|silencer/i);
const clamp = D.stockExhaustParts.find((p) => p.partNo === '18 51 8 553 721');
assert.match(clamp.name, /D=53MM/i);
const clampHit = assertOemRow('18 51 8 553 721', 1, 'clamp', { code: '18_1765', ref: '11' });
assert.match(clampHit.name, /Clamp/);
assert.match(clampHit.supplement, /D=53MM/);

// ── stock intake: airbox/filter/snorkels/throttles/injectors/manifolds/clamps ──
const intakeExpected = [
  ['13 71 8 404 341', 1, '13_1962', '01'],
  ['13 72 8 561 572', 1, '13_1962', '02'],
  ['13 71 8 561 571', 1, '13_1962', '03'],
  ['13 71 8 558 947', 1, '13_1962', '11'],
  ['13 71 8 558 948', 1, '13_1962', '11'],
  ['13 54 8 564 772', 1, '13_1968', '01'],
  ['13 64 8 546 484', 2, '13_1968', '02'],
  ['13 64 1 437 476', 2, '13_1968', '03'],
  ['13 64 7 675 557', 2, '13_1968', '04'],
  ['13 54 8 552 534', 2, '13_1968', '05'],
  ['11 00 8 569 335', 2, '11_6779', '01'],
  ['11 61 7 680 689', 2, '13_1962', '07'],
];
assert.deepEqual(D.stockIntakeParts.map((p) => p.partNo), intakeExpected.map(([partNo]) => partNo));
for (const [i, p] of D.stockIntakeParts.entries()) {
  const [partNo, qty, code, ref] = intakeExpected[i];
  assert.equal(p.partNo, partNo);
  assert.equal(p.qty, qty, `${partNo} quantity`);
  const hit = assertOemRow(partNo, qty, p.name, { code, ref });
  assert.ok(p.src.includes(EU) && p.src.includes(`${code} ${hit.title} ref ${ref}`), `${partNo} cites the early fiche assembly title and ref`);
}
const clampRow = D.stockIntakeParts.find((p) => p.partNo === '11 61 7 680 689');
assert.ok(clampRow.src.includes('11_6779 Intake manifold ref 03'), 'intake clamp cites both fiche assemblies');
const snorkelL = D.stockIntakeParts.find((p) => p.partNo === '13 71 8 558 947');
const snorkelR = D.stockIntakeParts.find((p) => p.partNo === '13 71 8 558 948');
assert.match(snorkelL.name, /left/i);
assert.match(snorkelR.name, /right/i);
assert.match(snorkelR.name, /NLA/i);
const throttle = D.stockIntakeParts.find((p) => p.partNo === '13 54 8 564 772');
assert.match(throttle.name, /Throttle Housing Assy/i);
assert.match(throttle.name, /2 × 48 mm/);

// ── all part references exist in the early EU fiche and none come only from 2025+ ──
const usedPartNos = [];
(function walk(v) {
  if (!v || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v) walk(x); return; }
  for (const [k, x] of Object.entries(v)) {
    if (/partNo$/i.test(k) && typeof x === 'string') usedPartNos.push(x);
    walk(x);
  }
})(D);
assert.ok(usedPartNos.length >= 35, 'workshop export carries real OEM part references');
for (const partNo of usedPartNos) {
  assert.ok(rowsByPart(partNo).length > 0, `${partNo} exists in the early EU fiche ${EU}`);
  assert.ok(!newOnlyParts.has(partNo), `${partNo} is not a 2025+-only part`);
}
const serialized = JSON.stringify(D);
for (const partNo of newOnlyParts) {
  assert.ok(!serialized.includes(partNo), `no 2025+ only part ${partNo}`);
}
assert.deepEqual(D.stockExhaustVariants, {}, 'no later variant stock exhaust claimed for 0K21 EU');
assert.deepEqual(D.accessories, {}, 'no borrowed accessories');

// ── actual audio options exposed; aftermarket/decat/virtual are sound-only with stock 3D retained ──
const options = exhaustOptions('f900xr');
const optionIds = options.map((o) => o.id);
assert.deepEqual([...optionIds], [
  'f900xr-stock',
  'f900xr-akrapovic-ti',
  'f900xr-sc-conic',
  'f900xr-mivv-xm1',
  'f900xr-leovince-factory-s',
  'f900xr-arrow-indy-race',
  'f900xr-remus-nxt',
  'f900xr-decat',
  'f900xr-slipon',
  'f900xr-straight',
]);
assert.ok(optionIds.includes(D.defaultExhaustId), 'default exhaust id exists in exhaustOptions(f900xr)');
assert.deepEqual(intakeOptions('f900xr').map((o) => o.id), ['f900xr-intake-stock']);
let checked = 0;
for (const o of options) {
  const v = D.exhaustVisual(o);
  checked++;
  if (o.id === D.defaultExhaustId) {
    assert.equal(v.kind, 'stock');
    for (const partNo of ['18 51 8 394 361', '18 51 8 553 721', '18 51 8 565 022']) {
      assert.ok(v.label.includes(partNo), `stock visual label names ${partNo}`);
    }
    assert.match(v.label, /2-into-1/);
    assert.match(v.label, /D=53 mm/);
  } else {
    assert.equal(v.kind, 'sound-only', `${o.id}: non-stock option keeps stock 3D assembly`);
    assert.match(v.label, /sound-only/i, `${o.id}: label states sound-only`);
    assert.ok(v.label.includes('stock 2020–24 0K21 3D exhaust retained'), `${o.id}: label states stock 3D exhaust retained`);
  }
}
assert.equal(checked, 10, 'all actual exhaustOptions(f900xr) entries checked');

console.log(`f900xr-catalog-test: ok (${options.length} audio options; 2 paints YNB5/YNA5; cast MT3.50/MT5.50 wheels silver/black; 120/70 + 180/55 road tyres fitment-only; ${D.stockExhaustParts.length} exhaust rows incl. 18 51 8 394 361 + 18 51 8 565 022; ${D.stockIntakeParts.length} intake rows; ${usedPartNos.length} early-0K21-fiche-verified part refs)`);
