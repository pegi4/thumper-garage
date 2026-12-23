// Offline integration regression for the 2021 Aprilia SX 125 4T (Euro 5) in the local garage.
// Uses the real registry model, config/options, state, slots, parts-list, SoundHub and physical config.
// Run: node tools/sx125-config-test.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SPECS } from '../src/data/specs.js';
import { BIKES, bikeById } from '../src/bikes/registry.js';
import { buildOptions, stockConfig, resolveConfig, CONFIG_BIKES } from '../src/config/options.js';
import { encodeConfig, decodeConfig, normalizeConfig, isStock } from '../src/config/state.js';
import { buildPartsList } from '../src/config/parts-list.js';
import { createConfigurator } from '../src/config/index.js';
import { applyConfig, resetModel } from '../src/config/slots.js';
import { sx125Slots } from '../src/bikes/sx125/workshop.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SoundHub } from '../src/ui/sound-hub.js';
import * as audioExhausts from '../src/audio/exhausts.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const visible = (obj) => { for (let o = obj; o; o = o.parent) if (o.visible === false) return false; return true; };

// ── registry and v1 share-code compatibility ────────────────────────────────
const OLD_BIKES = ['xr650r', 'xr650l', 'xt600', 'dr650se', 'nx650', 'tomos_apn6', 'tomos_a35', 'sm610'];
assert.deepEqual(CONFIG_BIKES.slice(0, 8), OLD_BIKES, 'older bikes keep their order');
assert.equal(CONFIG_BIKES[8], 'sx125', 'SX 125 appended as the ninth v1 bike');
assert.deepEqual(CONFIG_BIKES, BIKES.map(b => b.id));
assert.equal(encodeConfig(stockConfig('sx125')).split('.')[1], '8', 'SX 125 v1 index is 8');
for (const [index, bike] of OLD_BIKES.entries()) {
  const code = encodeConfig(stockConfig(bike));
  assert.equal(code.split('.')[1], index.toString(36), `${bike}: old share-code index preserved`);
  assert.equal(decodeConfig(code).bike, bike, `${bike}: old share code still decodes`);
}
assert.ok(BIKES.some((b) => b.id === 'sx125'), 'SX 125 is registered in the garage');
assert.equal(BIKES.findIndex((b) => b.id === 'sx125'), 8);

// ── options, default build, paint, rims, tyres, exhausts and intakes ────────
const o = buildOptions('sx125', SPECS.sx125);
assert.ok(o, 'SX 125 has configurator options');
assert.deepEqual(o.paint.map((p) => p.label), ['Red Raceway', 'Rally Tribute']);
assert.equal(o.paint.length, 2);
assert.deepEqual(o.rims.map((r) => r.id), ['oem', 'black', 'silver', 'gold', 'polished']);
const sourced = (list) => list.every((t) => t.source && (t.generic ? /tread preview/.test(t.model) : t.brand)); // real tyres name their source; the rest are labelled tread previews
assert.ok(sourced(o.tyres.slice(1)), 'no invented tyre alternatives');
assert.equal(o.tyres[0].front, '100/80-17');
assert.equal(o.tyres[0].rear, '130/70-17');
assert.equal(o.tyres[0].knobPattern, 'street');
assert.equal(o.data.rims.front.size, '17 × 2.50');
assert.equal(o.data.rims.rear.size, '17 × 3.50');
assert.equal(o.data.rims.front.partNo, '2R000442');
assert.equal(o.data.rims.rear.partNo, '2R000432', 'bare rim, distinct from the complete rear wheel');
assert.equal(o.data.rims.front.holes, 36);
assert.equal(o.data.rims.rear.holes, 36);
assert.equal(o.data.rims.front.name.includes('2.50 × 17'), true);
assert.equal(o.data.rims.rear.name.includes('3.50 × 17'), true);

const EXHAUST_IDS = [
  'sx125-stock-e5', 'sx125-stock', 'sx125-stock-e5plus', 'sx125-arrow-thunder',
  'sx125-arrow-thunder-race', 'sx125-gpr-furore-evo4', 'sx125-leovince-lv-one-evo',
  'sx125-giannelli-ipersport', 'sx125-gpr-decat', 'sx125-straight',
];
assert.equal(o.exhaust.length, 10, 'all 10 audio exhaust choices are exposed');
assert.deepEqual(o.exhaust.map((x) => x.id), EXHAUST_IDS);
assert.deepEqual(o.intake.map((x) => x.id), ['sx125-intake-stock', 'sx125-intake-lid-off']);
assert.equal(o.intake.length, 2, 'both SX 125 intake options are exposed');

const stock = stockConfig('sx125');
assert.equal(stock.bike, 'sx125');
assert.equal(stock.paint, 0);
assert.equal(stock.rims, 'oem');
assert.equal(stock.tyres, 'oem');
assert.equal(stock.exhaust, 'sx125-stock-e5', 'workshop default is the E5 stock exhaust');
assert.equal(stock.intake, 'sx125-intake-stock');
assert.equal(o.data.defaultExhaustId, 'sx125-stock-e5');

const stockEx = o.exhaust.find((x) => x.id === 'sx125-stock-e5');
assert.equal(stockEx.visual.kind, 'stock');
assert.ok(/2B007781/.test(stockEx.visual.label) && /2B007007/.test(stockEx.visual.label));
for (const ex of o.exhaust.slice(1)) {
  assert.equal(ex.visual.kind, 'sound-only', `${ex.id}: other-generation/aftermarket reference is sound-only`);
  assert.match(ex.visual.label, /sound-only/i, `${ex.id}: label says sound-only`);
  assert.match(ex.visual.label, /stock E5 3D exhaust retained/i, `${ex.id}: label says E5 3D exhaust stays`);
}
assert.match(o.exhaust.find((x) => x.id === 'sx125-stock').visual.label, /E4.*fitment differs|fitment differs.*E5/i);
assert.match(o.exhaust.find((x) => x.id === 'sx125-stock-e5plus').visual.label, /E5\+.*no public fiche/i);
assert.match(o.exhaust.find((x) => x.id === 'sx125-giannelli-ipersport').visual.label, /E4-only/i);

// ── slots match the declared E5 layout ──────────────────────────────────────
assert.equal(sx125Slots.exhaust.side, 'right');
assert.equal(sx125Slots.exhaust.ports.length, 1);
assert.equal(sx125Slots.exhaust.headerPaths.length, 1);
assert.equal(sx125Slots.exhaust.headerPaths[0].kind, 'header');
assert.equal(sx125Slots.exhaust.headerPaths[0].side, 'right');
assert.deepEqual(sx125Slots.exhaust.stockNodes, ['muffler']);
assert.deepEqual(sx125Slots.exhaust.cans[0].stockNodes, ['muffler']);
assert.equal(sx125Slots.exhaust.cans.length, 1);
assert.equal(sx125Slots.exhaust.cans[0].side, 'right');
near(sx125Slots.exhaust.cans[0].canMount.length, .615, .002);
near(sx125Slots.exhaust.cans[0].headerExit.pos.distanceTo(sx125Slots.exhaust.headerPaths[0].points.at(-1)), 0);
near(sx125Slots.exhaust.ports[0].pos.distanceTo(sx125Slots.exhaust.headerPaths[0].points[0]), 0);
assert.deepEqual(sx125Slots.rims.frontPartIds, ['front_rim']);
assert.deepEqual(sx125Slots.rims.rearPartIds, ['rear_rim']);
assert.equal(sx125Slots.tyres.frontTyrePartId, 'front_tire');
assert.equal(sx125Slots.tyres.rearTyrePartId, 'rear_tire');
assert.equal(sx125Slots.tyres.frontRimWidth, 2.50);
assert.equal(sx125Slots.tyres.rearRimWidth, 3.50);

// ── cfg round trips across paint, finishes, exhausts and intakes ────────────
for (const cfg of [
  stock,
  { ...stock, paint: 1 },
  ...o.rims.map((r) => ({ ...stock, rims: r.id })),
  ...o.exhaust.map((x) => ({ ...stock, exhaust: x.id })),
  ...o.intake.map((x) => ({ ...stock, intake: x.id })),
  { ...stock, paint: 1, rims: 'gold', exhaust: 'sx125-arrow-thunder', intake: 'sx125-intake-lid-off' },
]) {
  const code = encodeConfig(cfg);
  const back = decodeConfig(code);
  assert.deepEqual(back, normalizeConfig(cfg), `cfg round trip ${code}`);
  assert.equal(encodeConfig(back), code);
}

// ── physical model compiles every exhaust and intake ────────────────────────
for (const ex of o.exhaust) {
  const cfg = compileConfig('sx125', SPECS.sx125, { exhaust: ex.id, intake: 'sx125-intake-stock' });
  assert.equal(cfg.exhaust.meta.optionId, ex.id, `${ex.id}: physical network selected`);
  assert.ok(cfg.exhaust.branches.length >= 1 && cfg.exhaust.ports.length === 1, `${ex.id}: one-cylinder physical exhaust graph`);
}
for (const intake of o.intake) {
  const cfg = compileConfig('sx125', SPECS.sx125, { exhaust: 'sx125-stock-e5', intake: intake.id });
  assert.equal(cfg.intake.meta.intakeId, intake.id);
}

// ── parts list / bill of materials accuracy ─────────────────────────────────
const stockList = await buildPartsList(stock, { specs: SPECS.sx125 });
const wheels = stockList.sections.find((s) => s.id === 'wheels').lines;
assert.deepEqual(wheels.map((x) => [x.kind, x.partNo]), [
  ['oem', '2R000442'], ['oem', '2R000432'], ['oem', '2R000354'], ['oem', '2R000355'],
]);
const stockExLines = stockList.sections.find((s) => s.id === 'exhaust');
assert.match(stockExLines.note, /2B007781.*2B007007/);
assert.deepEqual(stockExLines.lines.map((x) => [x.kind, x.partNo, x.qty]), [
  ['oem', '2B007781', 1], ['oem', '2B007007', 1],
]);
assert.deepEqual(stockList.sections.find((s) => s.id === 'intake').lines.map((x) => [x.kind, x.partNo, x.qty]), [
  ['oem', '2B007500', 1], ['oem', '861130', 1], ['oem', '2B007389', 1],
]);
assert.ok(stockList.sections.find((s) => s.id === 'paint').note.includes('Red Raceway'));
const rallyList = await buildPartsList({ ...stock, paint: 1 }, { specs: SPECS.sx125 });
assert.ok(rallyList.sections.find((s) => s.id === 'paint').note.includes('Rally Tribute'));

for (const finish of o.rims.slice(1)) {
  const list = await buildPartsList({ ...stock, rims: finish.id }, { specs: SPECS.sx125 });
  const rims = list.sections.find((s) => s.id === 'wheels').lines.slice(0, 2);
  assert.ok(rims.every((x) => x.kind === 'fitment' && !x.partNo && x.colour === finish.label), `${finish.id}: rim finish preview only`);
  assert.ok(rims.every((x) => x.name.includes('2.50') || x.name.includes('3.50')), `${finish.id}: OEM rim dimensions`);
}
const e4List = await buildPartsList({ ...stock, exhaust: 'sx125-stock' }, { specs: SPECS.sx125 });
const e4Sec = e4List.sections.find((s) => s.id === 'exhaust');
assert.match(e4Sec.note, /sound-only/i);
assert.match(e4Sec.note, /stock E5 3D exhaust retained/i);
assert.deepEqual(e4Sec.lines.map((x) => x.partNo), ['2B004713', '2B004244'], 'E4 reference cites E4 parts only');
assert.ok(!e4Sec.lines.some((x) => /2B007781|2B007007/.test(x.partNo || '')), 'E4 reference does not claim E5 physical fit');
const e5plusList = await buildPartsList({ ...stock, exhaust: 'sx125-stock-e5plus' }, { specs: SPECS.sx125 });
const e5plusSec = e5plusList.sections.find((s) => s.id === 'exhaust');
assert.match(e5plusSec.note, /sound-only/i);
assert.equal(e5plusSec.lines.length, 0, 'E5+ has no public fiche and invents no part numbers');
const arrowList = await buildPartsList({ ...stock, exhaust: 'sx125-arrow-thunder' }, { specs: SPECS.sx125 });
const arrowSec = arrowList.sections.find((s) => s.id === 'exhaust');
assert.match(arrowSec.note, /sound-only/i);
assert.ok(arrowSec.lines.every((x) => x.kind === 'aftermarket' && !/^2B00/.test(x.partNo || '')), 'aftermarket reference does not borrow OEM E5 parts');
const lidList = await buildPartsList({ ...stock, intake: 'sx125-intake-lid-off' }, { specs: SPECS.sx125 });
const lidSec = lidList.sections.find((s) => s.id === 'intake');
assert.equal(lidSec.lines.length, 1);
assert.equal(lidSec.lines[0].kind, 'modification');
assert.ok(!lidSec.lines.some((x) => /2B007500|861130|2B007389/.test(x.partNo || '')));

// ── real registry model: both paint schemes, all finishes, live config/reset ─
const mod = await bikeById('sx125').load();
const buildLive = (colorIndex = 0) => (mod.default || mod).build({ THREE, specs: SPECS.sx125, colorIndex });
const live = buildLive(0);
const count = live.parts.length;
assert.equal(live.id, 'sx125');

for (const id of ['header', 'muffler', 'exhaust_gasket', 'exhaust_clamp', 'heat_shield',
  'muffler_protection', 'silencer_protection', 'airbox', 'air_filter', 'intake_boot',
  'front_rim', 'rear_rim', 'front_tire', 'rear_tire']) {
  assert.ok(live.partById.has(id), `live model part ${id}`);
}

// Both paint schemes build with distinct rendered bodywork colours.
const rallyLive = buildLive(1);
const shroudColours = (m) => {
  const out = new Set();
  m.partById.get('radiatorShroud_left').object.traverse((x) => {
    if (x.isMesh && x.material?.color) out.add(x.material.color.getHexString());
  });
  return [...out].sort();
};
assert.notDeepEqual(shroudColours(live), shroudColours(rallyLive), 'paint schemes change the model bodywork');
assert.equal(live.parts.some((p) => p.runtime || p.configHidden), false);
assert.equal(rallyLive.parts.length, count, 'both paint schemes build the same part set');

// All rim finishes apply to the live model and revert on reset.
const rimMaterials = () => {
  const mats = new Set();
  live.partById.get('front_rim').object.traverse((x) => { if (x.isMesh && x.material && !Array.isArray(x.material)) mats.add(x.material); });
  return [...mats];
};
const originalRim = rimMaterials().map((m) => [m.color.getHexString(), m.metalness, m.roughness]);
for (const finish of o.rims) {
  const r = applyConfig(live, sx125Slots, resolveConfig(normalizeConfig({ ...stock, rims: finish.id }), SPECS.sx125));
  assert.deepEqual(r.hidden, [], `${finish.id}: rim finish hides nothing`);
  assert.deepEqual(r.runtime, [], `${finish.id}: rim finish adds no runtime parts`);
  assert.deepEqual(r.notes, []);
  const mats = rimMaterials();
  assert.ok(mats.length > 0);
  if (finish.id === 'oem') {
    assert.deepEqual(mats.map((m) => [m.color.getHexString(), m.metalness, m.roughness]), originalRim);
  } else {
    assert.ok(mats.every((m) => m.color.getHexString() === finish.hex.slice(1).toLowerCase()), `${finish.id}: rim colour applied`);
  }
}
resetModel(live);

// Every exhaust leaves the stock E5 3D exhaust and all unrelated parts visible.
const STOCK_EXHAUST_VISIBLE = ['header', 'exhaust_gasket', 'exhaust_clamp', 'muffler',
  'muffler_protection', 'heat_shield', 'silencer_protection'];
for (const ex of o.exhaust) {
  const r = applyConfig(live, sx125Slots, resolveConfig(normalizeConfig({ ...stock, exhaust: ex.id }), SPECS.sx125));
  const generated = ex.visual.kind !== 'stock';
  assert.deepEqual(r.hidden, [], `${ex.id}: hides no stock or unrelated part`);
  assert.deepEqual(r.runtime, [], `${ex.id}: no fake 3D exhaust generated`);
  assert.ok(!live.parts.some((p) => p.runtime || p.configHidden || /^am_/.test(p.id)), `${ex.id}: model stays as-built`);
  assert.equal(live.parts.length, count, `${ex.id}: part count unchanged`);
  for (const id of STOCK_EXHAUST_VISIBLE) {
    assert.ok(visible(live.partById.get(id).object), `${ex.id}: ${id} remains visible`);
  }
  if (generated) {
    assert.ok(r.notes.length >= 2, `${ex.id}: explains stock E5 retained`);
    assert.ok(r.notes.some((n) => /sound-only reference/i.test(n)), `${ex.id}: says sound-only reference`);
  } else {
    assert.deepEqual(r.notes, []);
  }
}
resetModel(live);
assert.equal(live.parts.length, count);
assert.ok(!live.parts.some((p) => p.runtime || p.configHidden || /^am_/.test(p.id)));

// ── SoundHub choices, A/B changes, configurator changes/reset ───────────────
const hub = new SoundHub({ exhausts: audioExhausts });
hub.setBike('sx125', SPECS.sx125);
assert.equal(hub.exhaustId, 'sx125-stock-e5');
assert.equal(hub.intakeId, 'sx125-intake-stock');
assert.equal(hub.exhaustOptions().length, 10);
assert.equal(hub.intakeOptions().length, 2);
assert.deepEqual(hub.abState(), { A: 'sx125-stock-e5', B: 'sx125-stock', active: 'A' });
assert.equal(hub.setExhaust('sx125-arrow-thunder').id, 'sx125-arrow-thunder');
assert.equal(hub.exhaustId, 'sx125-arrow-thunder');
assert.equal(hub.setExhaust('not-a-real-exhaust'), null);
assert.equal(hub.exhaustId, 'sx125-arrow-thunder');
hub.setAB('B', 'sx125-gpr-decat');
assert.deepEqual(hub.abState(), { A: 'sx125-arrow-thunder', B: 'sx125-gpr-decat', active: 'A' });
assert.equal(hub.toggleAB(), 'sx125-gpr-decat');
assert.equal(hub.exhaustId, 'sx125-gpr-decat');
assert.equal(hub.toggleAB(), 'sx125-arrow-thunder');
assert.equal(hub.exhaustId, 'sx125-arrow-thunder');

const hub2 = new SoundHub({ exhausts: audioExhausts });
hub2.setBike('sx125', SPECS.sx125);
const app = { model: live, specs: SPECS.sx125, state: { bikeId: 'sx125', colorIndex: 0 }, sound: hub2 };
const ctl = createConfigurator(app, { url: false, pollMs: 10000 });
assert.ok(isStock(ctl.config));
ctl.setConfig({ exhaust: 'sx125-arrow-thunder', intake: 'sx125-intake-lid-off', rims: 'gold' });
assert.equal(hub2.exhaustId, 'sx125-arrow-thunder');
assert.equal(hub2.intakeId, 'sx125-intake-lid-off');
assert.ok(ctl.notes.some((n) => /sound-only reference/i.test(n)));
assert.equal(ctl.model, live);
assert.equal(live.parts.length, count);
assert.ok(!live.parts.some((p) => p.runtime || p.configHidden));

const code = ctl.encode();
assert.equal(decodeConfig(code).exhaust, 'sx125-arrow-thunder');
assert.equal(decodeConfig(code).intake, 'sx125-intake-lid-off');
assert.equal(new URL(ctl.shareUrl()).searchParams.get('bike'), 'sx125');

ctl.setAB('B', 'sx125-gpr-decat');
ctl.toggleAB();
assert.equal(ctl.config.exhaust, 'sx125-gpr-decat');
assert.equal(hub2.exhaustId, 'sx125-gpr-decat');
assert.ok(ctl.notes.some((n) => /sound-only reference/i.test(n)));
ctl.toggleAB();
assert.equal(ctl.config.exhaust, 'sx125-arrow-thunder');
assert.equal(hub2.exhaustId, 'sx125-arrow-thunder');

ctl.reset();
assert.ok(isStock(ctl.config));
assert.equal(hub2.exhaustId, 'sx125-stock-e5');
assert.equal(hub2.intakeId, 'sx125-intake-stock');
assert.equal(ctl.config.rims, 'oem');
assert.ok(ctl.loadCode(code));
assert.equal(ctl.encode(), code);
assert.equal(hub2.exhaustId, 'sx125-arrow-thunder');
assert.equal(hub2.intakeId, 'sx125-intake-lid-off');
ctl.reset();
assert.ok(isStock(ctl.config));
assert.equal(hub2.exhaustId, 'sx125-stock-e5');
ctl.dispose();
assert.equal(live.parts.length, count);
assert.ok(!live.parts.some((p) => p.runtime || p.configHidden));

console.log('sx125-config-test: ok (9th v1 bike, E5 default, 10 exhausts/2 intakes, paint/finishes, cfg round trips, physical graphs, BOM, SoundHub A/B, live visibility/reset)');
