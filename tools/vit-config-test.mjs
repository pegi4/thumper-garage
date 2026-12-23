// Offline acceptance for the playable Husqvarna Vitpilen 401 Gen 1 (id vit401g1):
// registry/share-code compatibility, symmetric paint/rim/intake/exhaust round trips,
// retained stock 3D exhaust for sound-only choices, physical acoustic selection,
// parts lists, SoundHub isolation and live model apply/reset.
// Run: node tools/vit-config-test.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SPECS } from '../src/data/specs.js';
import { BIKES, bikeById } from '../src/bikes/registry.js';
import { buildOptions, stockConfig, resolveConfig, CONFIG_BIKES } from '../src/config/options.js';
import { encodeConfig, decodeConfig, normalizeConfig, isStock, shareUrl } from '../src/config/state.js';
import { buildPartsList } from '../src/config/parts-list.js';
import { createConfigurator } from '../src/config/index.js';
import { applyConfig, resetModel, configuredExhaustOutlet } from '../src/config/slots.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { engineDef } from '../src/audio/physical/bikes.js';
import { SoundHub } from '../src/ui/sound-hub.js';
import * as audioExhausts from '../src/audio/exhausts.js';
import { bikeKeyForIndex, bikeIndexForEvent, bikeShortcutLabel } from '../src/ui/bike-keys.js';
import { fiche, white, silver } from '../src/bikes/vit401g1/oem.js';

const BIKE = 'vit401g1';
const STOCK = 'vit401g1-stock';
const E4 = 'vit401g1-stock-e4';
const LEO = 'vit401g1-leovince-lv10';
const STRAIGHT = 'vit401g1-straight';
const INTAKE_STOCK = 'vit401g1-intake-stock';
const INTAKE_OPEN = 'vit401g1-intake-snorkel-out';
const OLD_BIKES = ['xr650r', 'xr650l', 'xt600', 'dr650se', 'nx650', 'tomos_apn6', 'tomos_a35', 'sm610', 'sx125'];
const STOCK_EXHAUST_IDS = ['header', 'exhaust_gasket', 'exhaust_clamp', 'premuffler', 'heat_shield',
  'lambda_sensor', 'exhaust_link', 'muffler', 'silencer_protection', 'silencer_hanger'];
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const point = (p, a) => { near(p.x, a[0]); near(p.y, a[1]); near(p.z, a[2]); };
const visible = (obj) => { for (let o = obj; o; o = o.parent) if (o.visible === false) return false; return true; };

// ── registration, keyboard shortcut and v1 share-code compatibility ─────────
assert.ok(BIKES.length >= 10, 'garage registry includes at least ten bikes');
assert.equal(BIKES[9].id, BIKE, 'Vitpilen is registration 10');
assert.equal(BIKES[9].name, 'Husqvarna Vitpilen 401');
assert.equal(bikeById(BIKE), BIKES[9]);
assert.equal(bikeKeyForIndex(9), '0', 'tenth bike is key 0');
assert.equal(bikeIndexForEvent({ key: '0' }, BIKES.length), 9);
assert.equal(bikeIndexForEvent({ code: 'Digit0' }, BIKES.length), 9);
assert.equal(bikeIndexForEvent({ code: 'Numpad0' }, BIKES.length), 9);
assert.equal(bikeIndexForEvent({ key: '0' }, 9), -1, 'key 0 is not assigned when only nine bikes exist');
assert.equal(bikeShortcutLabel(BIKES.length), '1–9, 0');

assert.deepEqual(CONFIG_BIKES.slice(0, 9), OLD_BIKES, 'older bikes keep v1 order');
assert.equal(CONFIG_BIKES[9], BIKE, 'Vitpilen appended as the tenth v1 bike');
assert.deepEqual(CONFIG_BIKES, BIKES.map(b => b.id));
assert.equal(encodeConfig(stockConfig(BIKE)), '1.9.0.0.0.0.0.00000');
assert.equal(encodeConfig(stockConfig('sx125')), '1.8.0.0.0.0.0.00000', 'SX 125 index unchanged');
assert.equal(encodeConfig(stockConfig('sm610')), '1.7.0.0.0.0.0.00000', 'SM 610 index unchanged');
for (const [index, bike] of OLD_BIKES.entries()) {
  const code = encodeConfig(stockConfig(bike));
  assert.equal(code.split('.')[1], index.toString(36), `${bike}: old share-code index preserved`);
  assert.equal(decodeConfig(code).bike, bike, `${bike}: old share code still decodes`);
}
assert.equal(decodeConfig('1.9.0.0.0.0.0.00000').bike, BIKE);

// ── workshop options and configurator metadata ──────────────────────────────
const specs = SPECS[BIKE];
const o = buildOptions(BIKE, specs);
assert.ok(o, 'Vitpilen has configurator options');
assert.deepEqual(o.paint.map((p) => p.label), [
  'White (MY2022 graphics)',
  'Adventure silver satin / dark galvano (MY2020)',
]);
assert.ok(o.paint.every((p) => p.match === 'estimate' && /colours\.json/.test(p.note) && /MY20/.test(p.note)));
assert.equal(o.rims.length, 5);
assert.deepEqual(o.rims.map((r) => r.id), ['oem', 'black', 'silver', 'gold', 'polished']);
assert.equal(o.rims[0].hex.toLowerCase(), '#7b6357');
assert.equal(o.data.rims.front.size, '17 × 3.00');
assert.equal(o.data.rims.rear.size, '17 × 4.00');
assert.equal(o.data.rims.front.holes, 36);
assert.equal(o.data.rims.rear.holes, 36);
const sourced = (list) => list.every((t) => t.source && (t.generic ? /tread preview/.test(t.model) : t.brand)); // real tyres name their source; the rest are labelled tread previews
assert.ok(sourced(o.tyres.slice(1)), 'no invented tyre alternatives');
assert.equal(o.tyres[0].id, 'oem');
assert.equal(o.tyres[0].front, '110/70-17');
assert.equal(o.tyres[0].rear, '150/60-17');
assert.match(o.tyres[0].brand, /Metzeler Sportec M5/);
assert.equal(o.exhaust.length, 16, 'all 16 existing Gen 1 audio exhausts are exposed');
assert.equal(o.exhaust[0].id, STOCK, 'stock 2020–23 exhaust is first');
assert.equal(o.exhaust.filter((x) => x.visual.kind === 'stock').length, 1);
for (const ex of o.exhaust.slice(1)) {
  assert.equal(ex.visual.kind, 'sound-only', `${ex.id}: visual is sound-only`);
  assert.match(ex.visual.label, /sound-only/i, `${ex.id}: label says sound-only`);
  assert.match(ex.visual.label, /stock 2020–23 3D exhaust retained/i, `${ex.id}: stock 3D exhaust retained`);
}
assert.equal(o.exhaust.find((x) => x.id === E4).visual.kind, 'sound-only');
assert.match(o.exhaust.find((x) => x.id === E4).visual.label, /2018–19 Euro 4 exhaust fitment/i);
assert.match(o.exhaust.find((x) => x.id === STRAIGHT).visual.label, /open header/i);
assert.deepEqual(o.intake.map((x) => x.id), [INTAKE_STOCK, INTAKE_OPEN]);
assert.equal(o.data.defaultExhaustId, STOCK);
assert.ok(o.accessories.every((g) => g.choices.every((c) => c.stock || c.generic)), 'no borrowed accessories: only the generic custom-shop parts');

const stock = stockConfig(BIKE);
assert.equal(stock.bike, BIKE);
assert.equal(stock.paint, 0);
assert.equal(stock.rims, 'oem');
assert.equal(stock.tyres, 'oem');
assert.equal(stock.exhaust, STOCK);
assert.equal(stock.intake, INTAKE_STOCK);
assert.ok(isStock(stock));

// ── cfg round trips, share links and cross-bike isolation ───────────────────
const full = { ...stock, paint: 1, rims: 'gold', exhaust: LEO, intake: INTAKE_OPEN };
const roundTrips = [
  stock,
  { ...stock, paint: 1 },
  ...o.rims.map((r) => ({ ...stock, rims: r.id })),
  ...o.exhaust.map((x) => ({ ...stock, exhaust: x.id })),
  ...o.intake.map((x) => ({ ...stock, intake: x.id })),
  full,
];
for (const cfg of roundTrips) {
  const code = encodeConfig(cfg);
  const back = decodeConfig(code);
  assert.deepEqual(back, normalizeConfig(cfg), `cfg round trip ${code}`);
  assert.equal(encodeConfig(back), code, `cfg canonical ${code}`);
  assert.equal(decodeConfig(code).bike, BIKE);
}
const fullCode = encodeConfig(full);
assert.equal(fullCode, '1.9.1.3.0.3.1.00000', 'paint 1, gold rims, LV-10, open intake code');
assert.deepEqual(decodeConfig(fullCode), normalizeConfig(full));
const noPaint = shareUrl({ ...full, paint: 0 }, 'http://localhost/?bike=sx125&color=2&shot=1');
assert.equal(new URL(noPaint).searchParams.get('bike'), BIKE);
assert.equal(new URL(noPaint).searchParams.get('color'), null, 'paint 0 clears color param');
assert.equal(new URL(noPaint).searchParams.get('shot'), null);
assert.equal(new URL(noPaint).searchParams.get('cfg'), encodeConfig({ ...full, paint: 0 }));
const withPaint = new URL(shareUrl(full, 'http://localhost/?bike=sm610'));
assert.equal(withPaint.searchParams.get('bike'), BIKE);
assert.equal(withPaint.searchParams.get('color'), '1');
assert.equal(withPaint.searchParams.get('cfg'), fullCode);

// A Vitpilen code/option cannot leak into another bike and vice versa.
assert.equal(normalizeConfig({ bike: 'sx125', exhaust: LEO }).exhaust, 'sx125-stock-e5');
assert.equal(normalizeConfig({ bike: BIKE, exhaust: 'sx125-arrow-thunder' }).exhaust, STOCK);
assert.equal(normalizeConfig({ bike: 'sm610', exhaust: 'vit401g1-leovince-lv10' }).exhaust, 'sm610-stock');
assert.equal(normalizeConfig({ bike: BIKE, intake: 'sx125-intake-lid-off' }).intake, INTAKE_STOCK);
assert.equal(decodeConfig('1.8.0.0.0.0.0.00000').bike, 'sx125');
assert.equal(decodeConfig('1.7.0.0.0.0.0.00000').bike, 'sm610');
assert.equal(encodeConfig(stockConfig('sx125')), '1.8.0.0.0.0.0.00000', 'SX 125 stock code unchanged after Vitpilen changes');
assert.equal(encodeConfig(stockConfig('sm610')), '1.7.0.0.0.0.0.00000', 'SM 610 stock code unchanged after Vitpilen changes');

// ── physical engine/acoustic model resolves every option ───────────────────
const def = engineDef(BIKE);
assert.equal(def.soundOnly, false);
assert.deepEqual(def.specs.finalDrive, { front: 15, rear: 45 });
assert.equal(def.idle, 1680);
assert.equal(def.specs.ratios.length, 6);
const stockPhysical = compileConfig(BIKE, specs);
assert.equal(stockPhysical.engine.id, BIKE);
assert.equal(stockPhysical.exhaust.meta.optionId, STOCK);
assert.equal(stockPhysical.intake.meta.intakeId, INTAKE_STOCK);
assert.ok(stockPhysical.exhaust.branches.length >= 1);
assert.ok(stockPhysical.exhaust.ports.length === 1);
const acousticSignatures = new Map();
for (const ex of o.exhaust) {
  const compiled = compileConfig(BIKE, specs, { exhaust: ex.id, intake: INTAKE_STOCK });
  assert.equal(compiled.engine.id, BIKE);
  assert.equal(compiled.exhaust.meta.optionId, ex.id, `${ex.id}: acoustic option selected`);
  assert.ok(compiled.exhaust.branches.length >= 1, `${ex.id}: physical exhaust path exists`);
  assert.equal(compiled.exhaust.ports.length, 1, `${ex.id}: one exhaust port`);
  assert.equal(compiled.intake.meta.intakeId, INTAKE_STOCK);
  const branch = compiled.exhaust.branches[0];
  const outlet = compiled.exhaust.outlets?.[0]?.d;
  assert.ok(branch.segs.length > 0 && Number.isFinite(branch.length) && branch.length > 0.2, `${ex.id}: finite physical path`);
  assert.ok(Number.isFinite(outlet) && outlet > 0.01 && outlet < 0.15, `${ex.id}: finite acoustic outlet ${outlet}`);
  const sig = `${branch.segs.length}:${branch.length.toFixed(3)}:${outlet.toFixed(4)}`;
  acousticSignatures.set(ex.id, sig);
}
assert.notEqual(acousticSignatures.get(STOCK), acousticSignatures.get(E4), 'E4 sound-only reference has its own acoustic path');
assert.notEqual(acousticSignatures.get(STOCK), acousticSignatures.get(LEO), 'LV-10 sound-only reference has its own acoustic path');
assert.notEqual(acousticSignatures.get(STOCK), acousticSignatures.get(STRAIGHT), 'straight pipe has its own acoustic path');
for (const intake of o.intake) {
  const compiled = compileConfig(BIKE, specs, { exhaust: STOCK, intake: intake.id });
  assert.equal(compiled.intake.meta.intakeId, intake.id);
  assert.ok(compiled.intake.branches.length > 0 && compiled.intake.branches.every((b) => b.segs.length > 0));
}

// ── parts list / BOM ────────────────────────────────────────────────────────
const stockList = await buildPartsList(stock, { specs });
assert.match(stockList.sections.find((s) => s.id === 'paint').label, /White \(MY2022 graphics\)/);
assert.match(stockList.sections.find((s) => s.id === 'paint').note, /MY2022–23 white scheme/);
const stockWheels = stockList.sections.find((s) => s.id === 'wheels').lines;
assert.deepEqual(stockWheels.slice(0, 2).map((x) => [x.kind, x.partNo, x.name.includes('3.00') || x.name.includes('4.00')]), [
  ['oem', '28609001033JAA', true], ['oem', '28610001033JAA', true],
]);
assert.deepEqual(stockWheels.slice(2).map((x) => [x.kind, x.name]), [
  ['fitment', 'Front tyre 110/70-17'], ['fitment', 'Rear tyre 150/60-17'],
]);
assert.deepEqual(stockList.sections.find((s) => s.id === 'exhaust').lines.map((x) => [x.kind, x.partNo, x.qty]), [
  ['oem', '94305007031', 1], ['oem', '28105050044', 1], ['oem', '28605083033', 1],
]);
assert.deepEqual(stockList.sections.find((s) => s.id === 'intake').lines.map((x) => [x.kind, x.partNo, x.qty]), [
  ['oem', '94306001000', 1], ['oem', '93006015000', 1], ['oem', '93006001060', 1],
]);
const silverList = await buildPartsList({ ...stock, paint: 1 }, { specs });
assert.match(silverList.sections.find((s) => s.id === 'paint').label, /Adventure silver satin/);
assert.match(silverList.sections.find((s) => s.id === 'paint').note, /MY2020–21 adventure silver/);

for (const finish of o.rims.slice(1)) {
  const list = await buildPartsList({ ...stock, rims: finish.id }, { specs });
  const lines = list.sections.find((s) => s.id === 'wheels').lines.slice(0, 2);
  assert.ok(lines.every((x) => x.kind === 'fitment' && !x.partNo && x.colour === finish.label), `${finish.id}: rim preview`);
  assert.ok(lines.every((x) => /3\.00|4\.00/.test(x.name)), `${finish.id}: OEM rim dimensions retained`);
}

const STOCK_EXHAUST_PART_NOS = ['94305007031', '28105050044', '28605083033'];
for (const ex of o.exhaust.slice(1)) {
  const list = await buildPartsList({ ...stock, exhaust: ex.id }, { specs });
  const sec = list.sections.find((s) => s.id === 'exhaust');
  assert.match(sec.note, /sound-only/i, `${ex.id}: parts note says sound-only`);
  assert.match(sec.note, /stock 2020–23 3D exhaust retained/i, `${ex.id}: parts note says stock 3D retained`);
  assert.ok(!sec.lines.some((l) => STOCK_EXHAUST_PART_NOS.includes(l.partNo)), `${ex.id}: does not claim 2020–23 stock parts for another exhaust`);
  if (ex.id === E4) {
    assert.deepEqual(sec.lines.map((l) => l.partNo), ['93805007000', '93605008000', '93505050000', '28505083000'], 'E4 cites its own four parts');
  } else if (ex.id === STRAIGHT || ex.virtual) {
    assert.equal(sec.lines.length, 1);
    assert.equal(sec.lines[0].kind, 'virtual', `${ex.id}: virtual reference is labelled virtual`);
  } else {
    assert.equal(sec.lines.length, 1);
    assert.equal(sec.lines[0].kind, 'aftermarket');
    assert.equal(sec.lines[0].brand, ex.brand);
  }
}
const openIntakeList = await buildPartsList({ ...stock, intake: INTAKE_OPEN }, { specs });
const openIntake = openIntakeList.sections.find((s) => s.id === 'intake').lines;
assert.equal(openIntake.length, 1);
assert.equal(openIntake[0].kind, 'modification');
assert.ok(!openIntake.some((l) => ['94306001000', '93006015000', '93006001060'].includes(l.partNo)), 'open intake does not claim stock airbox parts');
for (const list of [stockList, silverList, openIntakeList]) {
  const text = JSON.stringify(list);
  assert.ok(!/tomos|sx125|sm610/i.test(text.replace(/research\/husqvarna-vitpilen401\/[^"']+/g, '')), 'Vitpilen parts list has no other-bike contamination');
  assert.ok(text.includes('research/husqvarna-vitpilen401/'), 'parts list cites the saved Vitpilen research');
}

// ── SoundHub: sound follows every exhaust/intake, remembered per bike ───────
const hub = new SoundHub({ exhausts: audioExhausts });
hub.setBike(BIKE, specs);
assert.equal(hub.exhaustId, STOCK);
assert.equal(hub.intakeId, INTAKE_STOCK);
assert.equal(hub.exhaustOptions().length, 16);
assert.equal(hub.intakeOptions().length, 2);
const initialAB = hub.abState();
assert.equal(initialAB.A, STOCK);
assert.equal(initialAB.active, 'A');
assert.notEqual(initialAB.B, STOCK);
for (const ex of o.exhaust) {
  assert.equal(hub.setExhaust(ex.id).id, ex.id);
  assert.equal(hub.exhaustId, ex.id);
  assert.equal(hub.describeExhaust(ex.id).id, ex.id);
}
for (const intake of o.intake) {
  hub.setIntake(intake.id);
  assert.equal(hub.intakeId, intake.id);
}
hub.setExhaust(LEO);
hub.setIntake(INTAKE_OPEN);
hub.setBike('sx125', SPECS.sx125);
assert.equal(hub.exhaustId, 'sx125-stock-e5', 'SX 125 keeps its own E5 stock exhaust');
assert.equal(hub.intakeId, 'sx125-intake-stock', 'SX 125 keeps its own stock intake');
hub.setExhaust('sx125-arrow-thunder');
hub.setIntake('sx125-intake-lid-off');
hub.setBike(BIKE, specs);
assert.equal(hub.exhaustId, LEO, 'Vitpilen remembers its own exhaust after switching away');
assert.equal(hub.intakeId, INTAKE_OPEN, 'Vitpilen remembers its own intake after switching away');
hub.setBike('sx125', SPECS.sx125);
assert.equal(hub.exhaustId, 'sx125-arrow-thunder', 'SX 125 selection is not overwritten by Vitpilen');
assert.equal(hub.intakeId, 'sx125-intake-lid-off');
hub.setBike(BIKE, specs);
hub.setAB('B', STOCK);
assert.deepEqual({ ...hub.abState() }, { A: LEO, B: STOCK, active: 'A' });
assert.equal(hub.toggleAB(), STOCK);
assert.equal(hub.exhaustId, STOCK);
assert.equal(hub.toggleAB(), LEO);
assert.equal(hub.exhaustId, LEO);

// ── live model: retained stock meshes, paint/rims/intake/exhaust, reset ─────
{
  const { default: bike } = await bikeById(BIKE).load();
  const buildLive = colorIndex => bike.build({ THREE, specs, colorIndex });
  const live0 = buildLive(0);
  const live1 = buildLive(1);
  assert.ok(live0 && live0.id === BIKE, 'live model built');
  assert.equal(live0.parts.length, live1.parts.length, 'both factory paints build the same part set');
  assert.equal(live0.parts.some((p) => p.runtime || p.configHidden), false);
  for (const id of ['header', ...STOCK_EXHAUST_IDS, 'front_rim', 'rear_rim', 'front_tire', 'rear_tire',
    'tank', 'seat', 'tail_cowl', 'side_panel_-1', 'side_panel_1', 'front_fender',
    'mainshaft', 'countershaft', 'gear_1_input', 'gear_1_output', 'gear_6_input', 'gear_6_output']) {
    assert.ok(live0.partById.has(id), `live model part ${id}`);
  }
  assert.equal(live0.partById.get('front_fender').info.partNo, white.front_fender[0]);
  assert.equal(live1.partById.get('front_fender').info.partNo, silver.front_fender[0]);
  assert.equal(live1.partById.get('side_panel_1').info.partNo, silver.side_panel_1[0]);
  assert.equal(live0.partById.get('gear_2_input').info.partNo, fiche.gear_2_input[0]);
  const paintColours = (m) => {
    const out = new Set();
    m.partById.get('side_panel_1').object.traverse((x) => {
      if (x.isMesh && x.material?.color) out.add(x.material.color.getHexString());
    });
    return [...out].sort().join(',');
  };
  assert.notEqual(paintColours(live0), paintColours(live1), 'factory paints change rendered bodywork');
  assert.ok(visible(live0.partById.get('front_fender').object));

  const count = live0.parts.length;
  const stockOutlet = live0.geometry.exhaustOutlet.clone();
  point(stockOutlet, [-0.047, 0.481, 0.181]);
  const rimColours = (model, id) => {
    const mats = new Set();
    model.partById.get(id).object.traverse((x) => {
      if (x.isMesh && x.material && !Array.isArray(x.material)) mats.add(x.material);
    });
    return [...mats].map((m) => [m.color.getHexString(), m.metalness, m.roughness]);
  };
  const rimSnapshot = (model) => JSON.stringify([
    rimColours(model, 'front_rim').map((x) => x[0]).sort(),
    rimColours(model, 'rear_rim').map((x) => x[0]).sort(),
  ]);
  const originalRims = rimSnapshot(live0);
  const resetModelState = (model) => {
    resetModel(model);
    assert.equal(model.parts.length, count);
    assert.ok(!model.parts.some((p) => p.runtime || p.configHidden));
    for (const id of [...STOCK_EXHAUST_IDS, 'front_rim', 'rear_rim', 'front_tire', 'rear_tire']) {
      assert.ok(visible(model.partById.get(id).object), `${id} visible after reset`);
    }
    assert.equal(configuredExhaustOutlet(model), null, 'stock 3D outlet after reset');
    point(model.geometry.exhaustOutlet, stockOutlet.toArray());
  };

  // Every sound-only exhaust keeps the complete stock 2020–23 3D system and outlet.
  for (const ex of o.exhaust) {
    const cfg = normalizeConfig({ ...stock, exhaust: ex.id });
    const r = applyConfig(live0, live0.completeSlots, resolveConfig(cfg, specs));
    assert.deepEqual(r.hidden, [], `${ex.id}: no stock parts hidden`);
    assert.deepEqual(r.runtime, [], `${ex.id}: no fake 3D exhaust generated`);
    assert.equal(live0.parts.length, count, `${ex.id}: part count unchanged`);
    assert.ok(!live0.parts.some((p) => p.runtime || p.configHidden || /^am_/.test(p.id)), `${ex.id}: model stays as-built`);
    for (const id of STOCK_EXHAUST_IDS) assert.ok(visible(live0.partById.get(id).object), `${ex.id}: ${id} stays visible`);
    assert.equal(configuredExhaustOutlet(live0), null, `${ex.id}: no configured 3D exhaust outlet`);
    point(live0.geometry.exhaustOutlet, stockOutlet.toArray());
    if (ex.id === STOCK) {
      assert.deepEqual(r.notes, [], 'stock exhaust adds no retention note');
    } else {
      assert.ok(r.notes.some((n) => /stock MY2020–23 3D exhaust retained/i.test(n)), `${ex.id}: explains retained stock exhaust`);
    }
  }
  resetModelState(live0);

  // Rim finishes apply to both rims and restore cleanly; OEM is the build finish.
  for (const finish of o.rims) {
    const cfg = normalizeConfig({ ...stock, rims: finish.id });
    const r = applyConfig(live0, live0.completeSlots, resolveConfig(cfg, specs));
    assert.deepEqual(r.hidden, [], `${finish.id}: rim finish hides nothing`);
    assert.deepEqual(r.runtime, [], `${finish.id}: rim finish adds no runtime part`);
    assert.deepEqual(r.notes, [], `${finish.id}: rim finish has no warning`);
    if (finish.id === 'oem') {
      assert.equal(rimSnapshot(live0), originalRims, 'OEM finish restores original rim materials');
    } else {
      for (const id of ['front_rim', 'rear_rim']) {
        const colours = rimColours(live0, id).map((x) => x[0]);
        assert.ok(colours.includes(finish.hex.slice(1).toLowerCase()), `${finish.id}: ${id} colour applied (${colours})`);
      }
    }
    point(live0.geometry.exhaustOutlet, stockOutlet.toArray());
  }
  resetModelState(live0);
  assert.equal(rimSnapshot(live0), originalRims);

  // Full combined configuration on the silver model: paint + rim + intake + exhaust.
  const liveCount1 = live1.parts.length;
  const originalRims1 = rimSnapshot(live1);
  const silverOutlet = live1.geometry.exhaustOutlet.clone();
  point(silverOutlet, stockOutlet.toArray());
  const fullCfg = normalizeConfig(full);
  const fullApplied = applyConfig(live1, live1.completeSlots, resolveConfig(fullCfg, specs));
  assert.deepEqual(fullApplied.hidden, []);
  assert.deepEqual(fullApplied.runtime, []);
  assert.equal(live1.parts.length, liveCount1);
  assert.ok(fullApplied.notes.some((n) => /stock MY2020–23 3D exhaust retained/i.test(n)));
  for (const id of ['header', ...STOCK_EXHAUST_IDS]) assert.ok(visible(live1.partById.get(id).object), `${id} visible in full build`);
  assert.equal(configuredExhaustOutlet(live1), null);
  point(live1.geometry.exhaustOutlet, silverOutlet.toArray());
  for (const id of ['front_rim', 'rear_rim']) {
    assert.ok(rimColours(live1, id).some((x) => x[0] === 'c9a13b'), `${id} gold in full build`);
  }
  assert.equal(live1.partById.get('front_fender').info.partNo, silver.front_fender[0], 'silver paint remains applied');
  // The intake option is acoustic only: no extra 3D parts or hidden airbox parts.
  assert.equal(live1.partById.get('airbox').configHidden, undefined);
  resetModel(live1);
  assert.equal(live1.parts.length, liveCount1);
  assert.ok(!live1.parts.some((p) => p.runtime || p.configHidden));
  point(live1.geometry.exhaustOutlet, silverOutlet.toArray());

  // Controller round trip: factory paint switch, rim/intake/exhaust, share code, A/B, reset, reload.
  const ctlHub = new SoundHub({ exhausts: audioExhausts });
  ctlHub.setBike(BIKE, specs);
  const state = { bikeId: BIKE, colorIndex: 0 };
  const models = [live0, live1];
  const app = {
    model: live0, specs, state, sound: ctlHub,
    setColorScheme(i) { state.colorIndex = i; app.model = models[i]; },
  };
  const ctl = createConfigurator(app, { url: false, pollMs: 100000 });
  assert.ok(isStock(ctl.config));
  assert.equal(ctl.config.exhaust, STOCK);
  ctl.setConfig({ paint: 1, rims: 'gold', intake: INTAKE_OPEN, exhaust: LEO });
  assert.equal(state.colorIndex, 1, 'paint 1 selected');
  assert.equal(ctl.config.paint, 1);
  assert.equal(ctl.config.rims, 'gold');
  assert.equal(ctl.config.intake, INTAKE_OPEN);
  assert.equal(ctl.config.exhaust, LEO);
  assert.equal(app.model, live1);
  assert.equal(ctlHub.exhaustId, LEO);
  assert.equal(ctlHub.intakeId, INTAKE_OPEN);
  assert.equal(ctl.encode(), fullCode, 'controller emits the compatible v1 code');
  assert.equal(new URL(ctl.shareUrl(), 'http://localhost/?bike=xr650r').searchParams.get('bike'), BIKE);
  assert.equal(new URL(ctl.shareUrl(), 'http://localhost/').searchParams.get('color'), '1');
  assert.ok(ctl.notes.some((n) => /stock MY2020–23 3D exhaust retained/i.test(n)));
  assert.equal(live1.parts.length, count);
  assert.ok(!live1.parts.some((p) => p.runtime || p.configHidden));
  assert.ok(rimColours(live1, 'front_rim').some((x) => x[0] === 'c9a13b'));
  assert.ok(visible(live1.partById.get('muffler').object));
  point(live1.geometry.exhaustOutlet, stockOutlet.toArray());

  ctl.setAB('B', STOCK);
  assert.deepEqual({ ...ctl.ab }, { A: LEO, B: STOCK, active: 'A' });
  ctl.toggleAB();
  assert.equal(ctl.config.exhaust, STOCK, 'A/B swap to stock updates config');
  assert.equal(ctlHub.exhaustId, STOCK);
  assert.ok(!live1.parts.some((p) => p.runtime || p.configHidden));
  ctl.toggleAB();
  assert.equal(ctl.config.exhaust, LEO, 'A/B returns to LV-10');
  assert.equal(ctlHub.exhaustId, LEO);
  assert.ok(ctl.notes.some((n) => /stock MY2020–23 3D exhaust retained/i.test(n)));
  point(live1.geometry.exhaustOutlet, stockOutlet.toArray());

  ctl.reset();
  assert.equal(ctl.config.paint, 1, 'reset keeps the selected factory paint');
  assert.equal(ctl.config.rims, 'oem');
  assert.equal(ctl.config.tyres, 'oem');
  assert.equal(ctl.config.intake, INTAKE_STOCK);
  assert.equal(ctl.config.exhaust, STOCK);
  assert.equal(ctlHub.exhaustId, STOCK);
  assert.equal(ctlHub.intakeId, INTAKE_STOCK);
  assert.equal(live1.parts.length, count);
  assert.ok(!live1.parts.some((p) => p.runtime || p.configHidden));
  for (const id of ['header', ...STOCK_EXHAUST_IDS]) assert.ok(visible(live1.partById.get(id).object));
  point(live1.geometry.exhaustOutlet, stockOutlet.toArray());
  assert.equal(rimSnapshot(live1), originalRims1, 'silver paint OEM rim colour restored');

  assert.equal(ctl.loadCode(fullCode), true);
  assert.equal(ctl.config.paint, 1);
  assert.equal(ctl.config.rims, 'gold');
  assert.equal(ctl.config.intake, INTAKE_OPEN);
  assert.equal(ctl.config.exhaust, LEO);
  assert.equal(ctlHub.exhaustId, LEO);
  assert.equal(ctlHub.intakeId, INTAKE_OPEN);
  assert.equal(ctl.encode(), fullCode);
  assert.ok(visible(live1.partById.get('muffler').object));
  point(live1.geometry.exhaustOutlet, stockOutlet.toArray());
  ctl.reset();
  ctl.dispose();
  assert.equal(live1.parts.length, count);
  assert.ok(!live1.parts.some((p) => p.runtime || p.configHidden));
  point(live1.geometry.exhaustOutlet, stockOutlet.toArray());
  assert.equal(rimSnapshot(live1), originalRims1);

  console.log('vit-config-test: ok (10th bike/key 0, 2 paints, 5 rim finishes, 2 intakes, 16 exhausts, full cfg/share round trip, physical acoustic options, BOM, no cross-bike leak, live stock-mesh retention and controller apply/reset)');
}
