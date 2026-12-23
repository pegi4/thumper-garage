// Offline configurator regression for the 2005 Yamaha FZ6-S Fazer S1 (5VX6, id fz6):
// registry/share compatibility, 2005 SL/LGB wheel part numbers in BOM + model,
// exhaust/intake round trips, retained twin-tip stock 3D exhaust, acoustic outlets,
// keyboard shortcut ceiling and SoundHub isolation.
// Run: node tools/fz6-config-test.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SPECS, soundHints } from '../src/data/specs.js';
import { BIKES, bikeById } from '../src/bikes/registry.js';
import { buildOptions, stockConfig, resolveConfig, CONFIG_BIKES } from '../src/config/options.js';
import { encodeConfig, decodeConfig, normalizeConfig, isStock } from '../src/config/state.js';
import { buildPartsList } from '../src/config/parts-list.js';
import { applyConfig, resetModel, configuredExhaustOutlet } from '../src/config/slots.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { engineFor } from '../src/audio/physical/bikes.js';
import { SoundHub } from '../src/ui/sound-hub.js';
import * as audioExhausts from '../src/audio/exhausts.js';
import { bikeKeyForIndex, bikeIndexForEvent, bikeShortcutLabel } from '../src/ui/bike-keys.js';

const BIKE = 'fz6';
const OLD_BIKES = ['xr650r', 'xr650l', 'xt600', 'dr650se', 'nx650', 'tomos_apn6', 'tomos_a35', 'sm610', 'sx125', 'vit401g1'];
const RIM_PART = {
  0: ['5SL-25168-00-35', '5SL-25338-00-35'],
  1: ['5SL-25168-00-98', '5SL-25338-00-98'],
  2: ['5SL-25168-00-98', '5SL-25338-00-98'],
};
const STOCK_EXHAUST_PARTS = ['header', 'exhaust_gasket', 'exhaust_catalyst', 'exhaust_link', 'exhaust_clamp',
  'muffler', 'silencer_protection', 'silencer_hanger'];
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const point = (p, a) => { near(p.x, a[0]); near(p.y, a[1]); near(p.z, a[2]); };
const visible = (obj) => { for (let o = obj; o; o = o.parent) if (o.visible === false) return false; return true; };

// ── registry, v1 share codes and keyboard shortcuts ─────────────────────────
assert.ok(BIKES.length >= 11, 'registry includes at least eleven bikes');
assert.equal(BIKES[10].id, BIKE, 'FZ6 is registration 11');
assert.ok(/FZ6|Fazer/i.test(BIKES[10].name), 'registry names the FZ6/Fazer');
assert.equal(bikeById(BIKE), BIKES[10]);
assert.deepEqual(CONFIG_BIKES.slice(0, 10), OLD_BIKES, 'existing bikes keep their v1 order');
assert.equal(CONFIG_BIKES[10], BIKE, 'FZ6 is appended as the eleventh v1 bike');
assert.deepEqual(CONFIG_BIKES, BIKES.map((b) => b.id));

assert.equal(encodeConfig(stockConfig(BIKE)), '1.a.0.0.0.0.0.00000', 'FZ6 stock v1 code uses index a');
assert.equal(decodeConfig('1.a.0.0.0.0.0.00000').bike, BIKE);
for (const [index, bike] of OLD_BIKES.entries()) {
  const code = encodeConfig(stockConfig(bike));
  assert.equal(code.split('.')[1], index.toString(36), `${bike}: old share-code index preserved`);
  assert.equal(decodeConfig(code).bike, bike, `${bike}: old share code still decodes`);
  assert.ok(Number.parseInt(code.split('.')[1], 36) < 10, `${bike}: old index stays below the shortcut range`);
}
assert.equal(encodeConfig(stockConfig('vit401g1')), '1.9.0.0.0.0.0.00000', 'Vitpilen remains index 9');
assert.equal(decodeConfig('1.9.0.0.0.0.0.00000').bike, 'vit401g1');

// Ten single-character shortcuts only: bike #11 has no digit key.
assert.equal(bikeKeyForIndex(10), null, 'eleventh bike has no digit shortcut');
assert.equal(bikeKeyForIndex(9), '0');
assert.equal(bikeShortcutLabel(BIKES.length), '1–9, 0');
for (const [i, key] of [...'1234567890'].entries()) {
  assert.equal(bikeIndexForEvent({ key }, BIKES.length), i, `key ${key} maps to the tenth bike or earlier`);
  assert.notEqual(bikeIndexForEvent({ key }, BIKES.length), 10, `key ${key} never opens FZ6`);
}
assert.equal(bikeIndexForEvent({ code: 'Digit0' }, BIKES.length), 9);
assert.equal(bikeIndexForEvent({ key: 'a' }, BIKES.length), -1, 'letter key does not open FZ6');

// ── options: three paints, OEM rims, every audio exhaust and intake ──────────
const specs = SPECS[BIKE];
assert.ok(specs, 'SPECS includes fz6');
assert.equal(soundHints(BIKE).firingHzAtIdle, 43.33);
assert.equal(soundHints('tomos_apn6').firingHzAtIdle, Math.round(SPECS.tomos_apn6.engine.idle_rpm / 60 * 100) / 100);
const o = buildOptions(BIKE, specs);
assert.ok(o, 'FZ6 has configurator options');
assert.equal(o.paint.length, 3);
assert.match(o.paint[0].label, /Galaxy Blue.*SL 0035/i);
assert.match(o.paint[1].label, /Diamond Black.*LGB 0098/i);
assert.match(o.paint[2].label, /Silver Storm.*LGB 0098/i);
assert.equal(o.paint[0].rimsHex.toLowerCase(), specs.colors[0].rims.toLowerCase());
assert.equal(o.paint[1].rimsHex.toLowerCase(), specs.colors[1].rims.toLowerCase());
assert.equal(o.paint[2].rimsHex.toLowerCase(), specs.colors[2].rims.toLowerCase());
assert.deepEqual(o.rims.map((r) => r.id), ['oem', 'silver', 'low-gloss-black', 'black', 'polished']);
assert.equal(o.data.rims.front.size, '17 × MT3.50');
assert.equal(o.data.rims.rear.size, '17 × MT5.50');
const sourced = (list) => list.every((t) => t.source && (t.generic ? /tread preview/.test(t.model) : t.brand)); // real tyres name their source; the rest are labelled tread previews
assert.ok(sourced(o.tyres.slice(1)), 'no invented road-tyre alternatives');
assert.equal(o.exhaust.length, 11, 'all 11 FZ6 exhaust options exposed');
assert.equal(o.exhaust[0].id, 'fz6-stock', 'stock 2005 exhaust is first/default');
assert.deepEqual(o.intake.map((x) => x.id), ['fz6-intake-stock', 'fz6-intake-panel-filter']);
assert.equal(o.data.defaultExhaustId, 'fz6-stock');
assert.equal(o.exhaust[0].visual.kind, 'stock');
assert.match(o.exhaust[0].visual.label, /5VX-14710-00/);
assert.match(o.exhaust[0].visual.label, /twin.outlet/i);
for (const ex of o.exhaust.slice(1)) {
  assert.equal(ex.visual.kind, 'sound-only', `${ex.id}: visual is sound-only`);
  assert.match(ex.visual.label, /sound-only/i, `${ex.id}: label says sound-only`);
  assert.ok(ex.visual.label.includes('stock 2005 5VX6 3D exhaust retained'), `${ex.id}: stock 3D assembly retained`);
}

const stock = stockConfig(BIKE);
assert.equal(stock.bike, BIKE);
assert.equal(stock.paint, 0);
assert.equal(stock.rims, 'oem');
assert.equal(stock.tyres, 'oem');
assert.equal(stock.exhaust, 'fz6-stock');
assert.equal(stock.intake, 'fz6-intake-stock');
assert.ok(isStock(stock));

const full = { ...stock, paint: 2, rims: 'low-gloss-black', exhaust: 'fz6-leovince-lvone', intake: 'fz6-intake-panel-filter' };
for (const cfg of [
  stock, { ...stock, paint: 1 }, { ...stock, paint: 2 },
  ...o.rims.map((r) => ({ ...stock, rims: r.id })),
  ...o.exhaust.map((x) => ({ ...stock, exhaust: x.id })),
  ...o.intake.map((x) => ({ ...stock, intake: x.id })),
  full,
]) {
  const code = encodeConfig(cfg);
  const back = decodeConfig(code);
  assert.deepEqual(back, normalizeConfig(cfg), `cfg round trip ${code}`);
  assert.equal(encodeConfig(back), code, `cfg canonical ${code}`);
  assert.equal(back.bike, BIKE);
}
assert.equal(normalizeConfig({ bike: BIKE, exhaust: 'vit401g1-leovince-lv10' }).exhaust, 'fz6-stock');
assert.equal(normalizeConfig({ bike: 'vit401g1', exhaust: 'fz6-leovince-lvone' }).exhaust, 'vit401g1-stock');
assert.equal(normalizeConfig({ bike: BIKE, intake: 'xr650r-intake-pod' }).intake, 'fz6-intake-stock');

// ── acoustic model and stock twin-outlet pair ────────────────────────────────
const def = engineFor(BIKE, specs);
assert.equal(def.id, BIKE, 'engineFor uses the FZ6 definition, not a fallback');
assert.deepEqual(def.pos.outlet, specs.sound.outlet_m);
assert.deepEqual(def.pos.outletB, specs.sound.outlet_b_m);
near(def.pos.outlet[0], def.pos.outletB[0]);
near(def.pos.outlet[1], def.pos.outletB[1]);
near(def.pos.outlet[2], -def.pos.outletB[2]);
const stockCompiled = compileConfig(BIKE, specs);
assert.equal(stockCompiled.engine.id, BIKE);
assert.equal(stockCompiled.exhaust.meta.optionId, stock.exhaust);
assert.equal(stockCompiled.intake.meta.intakeId, stock.intake);
assert.equal(stockCompiled.exhaust.ports.length, 4, 'inline-four four exhaust ports');
assert.equal(stockCompiled.exhaust.outlets.length, 2, 'stock muffler has two acoustic outlets');
assert.deepEqual(stockCompiled.exhaust.outlets.map((x) => x.src).sort(), [0, 1]);
assert.ok(stockCompiled.exhaust.outlets.every((x) => Number.isFinite(x.d) && x.d > 0.01 && x.d < 0.15));
for (const ex of o.exhaust) {
  const c = compileConfig(BIKE, specs, { exhaust: ex.id, intake: stock.intake });
  assert.equal(c.engine.id, BIKE);
  assert.equal(c.exhaust.meta.optionId, ex.id, `${ex.id}: acoustic option selected`);
  assert.equal(c.exhaust.branches.length > 0, true, `${ex.id}: exhaust branches exist`);
  assert.equal(c.exhaust.ports.length, 4, `${ex.id}: four-cylinder ports`);
}
for (const intake of o.intake) {
  const c = compileConfig(BIKE, specs, { exhaust: stock.exhaust, intake: intake.id });
  assert.equal(c.intake.meta.intakeId, intake.id);
  assert.ok(c.intake.branches.length > 0 && c.intake.branches.every((b) => b.segs.length > 0));
}

// ── stock BOM: 2005 colour-specific wheel part numbers ───────────────────────
const stockList = await buildPartsList(stock, { specs });
assert.ok(stockList.sections.find((s) => s.id === 'exhaust').lines.some((l) => l.partNo === '5VX-14710-00'));
assert.ok(stockList.sections.find((s) => s.id === 'intake').lines.some((l) => l.partNo === '5VX-13750-01'));
for (const paint of [0, 1, 2]) {
  const list = await buildPartsList({ ...stock, paint }, { specs });
  const wheels = list.sections.find((s) => s.id === 'wheels').lines;
  assert.deepEqual(wheels.slice(0, 2).map((x) => [x.kind, x.partNo]), [
    ['oem', RIM_PART[paint][0]], ['oem', RIM_PART[paint][1]],
  ], `paint ${paint}: ${paint === 0 ? 'SL -35' : 'LGB -98'} wheel part numbers`);
  assert.ok(wheels.slice(0, 2).every((x) => x.partNo.endsWith(paint === 0 ? '-35' : '-98')));
}
for (const finish of o.rims.slice(1)) {
  const list = await buildPartsList({ ...stock, rims: finish.id }, { specs });
  const rims = list.sections.find((s) => s.id === 'wheels').lines.slice(0, 2);
  assert.ok(rims.every((x) => x.kind === 'fitment' && !x.partNo && x.colour === finish.label), `${finish.id}: finish is preview only`);
}

// ── live model: all three paints, 2005 rim part numbers + colours, retention ─
{
  const { default: bike } = await bikeById(BIKE).load();
  const buildLive = (colorIndex) => bike.build({ THREE, specs, colorIndex });
  const models = [0, 1, 2].map(buildLive);
  const counts = models.map((m) => m.parts.length);
  assert.ok(counts.every((n) => n === counts[0]), 'all paints build the same part set');
  const rimColours = (model, id) => {
    const mats = new Set();
    model.partById.get(id).object.traverse((x) => {
      if (x.isMesh && x.material && !Array.isArray(x.material)) mats.add(x.material.color.getHexString());
    });
    return [...mats];
  };
  for (const paint of [0, 1, 2]) {
    const model = models[paint];
    assert.equal(model.id, BIKE);
    assert.equal(model.parts.some((p) => p.runtime || p.configHidden), false);
    assert.equal(model.partById.get('front_rim').info.partNo, RIM_PART[paint][0], `paint ${paint}: front rim part number`);
    assert.equal(model.partById.get('rear_rim').info.partNo, RIM_PART[paint][1], `paint ${paint}: rear rim part number`);
    const expectedHex = specs.colors[paint].rims.slice(1).toLowerCase();
    for (const id of ['front_rim', 'rear_rim']) {
      assert.ok(rimColours(model, id).includes(expectedHex), `paint ${paint}: ${id} rendered in ${expectedHex}`);
    }
    for (const id of STOCK_EXHAUST_PARTS) assert.ok(model.partById.has(id), `live model part ${id}`);
    assert.equal(model.partById.get('muffler').object.userData.outlets?.length, 2, 'stock muffler carries the twin-tip outlet pair');
  }
  assert.notEqual(rimColours(models[0], 'front_rim').join(','), rimColours(models[1], 'front_rim').join(','), 'SL silver differs from LGB black');
  assert.equal(rimColours(models[1], 'rear_rim').join(','), rimColours(models[2], 'rear_rim').join(','), 'paint 1 and 2 share LGB wheels');

  // Every exhaust (including every sound-only option) leaves the complete stock
  // twin-tip assembly visible and generates no replacement 3D exhaust.
  const live = models[0];
  const slots = live.completeSlots;
  const count = live.parts.length;
  assert.equal(slots.exhaust.cans.length, 2, 'declared twin can/outlet pair');
  const stockOutlet = live.geometry.exhaustOutlet.clone();
  point(stockOutlet, [-0.249, 0.887, 0.068]);
  for (const ex of o.exhaust) {
    const cfg = normalizeConfig({ ...stock, exhaust: ex.id });
    const r = applyConfig(live, slots, resolveConfig(cfg, specs));
    assert.deepEqual(r.hidden, [], `${ex.id}: no stock parts hidden`);
    assert.deepEqual(r.runtime, [], `${ex.id}: no runtime 3D exhaust generated`);
    assert.equal(live.parts.length, count, `${ex.id}: part count unchanged`);
    assert.ok(!live.parts.some((p) => p.runtime || p.configHidden || /^am_/.test(p.id)), `${ex.id}: model stays as-built`);
    for (const id of STOCK_EXHAUST_PARTS) assert.ok(visible(live.partById.get(id).object), `${ex.id}: ${id} stays visible`);
    assert.equal(configuredExhaustOutlet(live), null);
    assert.ok(live.geometry.exhaustOutlet.distanceTo(stockOutlet) < 1e-9, `${ex.id}: stock outlet geometry unchanged`);
  }
  for (const intake of o.intake) {
    const cfg = normalizeConfig({ ...stock, intake: intake.id });
    const r = applyConfig(live, slots, resolveConfig(cfg, specs));
    assert.deepEqual(r.hidden, [], `${intake.id}: intake is acoustic only`);
    assert.deepEqual(r.runtime, [], `${intake.id}: no intake 3D parts`);
    assert.equal(live.parts.length, count);
  }
  resetModel(live);
  assert.equal(live.parts.length, count);
  assert.ok(!live.parts.some((p) => p.runtime || p.configHidden));
  for (const id of STOCK_EXHAUST_PARTS) assert.ok(visible(live.partById.get(id).object), `${id} visible after reset`);
  assert.ok(live.geometry.exhaustOutlet.distanceTo(stockOutlet) < 1e-9);
}

// ── SoundHub: FZ6 choices are remembered without bleeding into other bikes ──
{
  const hub = new SoundHub({ exhausts: audioExhausts });
  hub.setBike(BIKE, specs);
  assert.equal(hub.exhaustId, stock.exhaust);
  assert.equal(hub.intakeId, stock.intake);
  assert.equal(hub.exhaustOptions().length, o.exhaust.length);
  assert.equal(hub.intakeOptions().length, o.intake.length);
  for (const ex of o.exhaust) {
    assert.equal(hub.setExhaust(ex.id).id, ex.id);
    assert.equal(hub.exhaustId, ex.id);
  }
  for (const intake of o.intake) {
    hub.setIntake(intake.id);
    assert.equal(hub.intakeId, intake.id);
  }
  const faveEx = 'fz6-leovince-lvone', faveIn = 'fz6-intake-panel-filter';
  hub.setExhaust(faveEx);
  hub.setIntake(faveIn);
  hub.setBike('xr650r', SPECS.xr650r);
  hub.setExhaust('xr650r-fmf-q4');
  hub.setIntake('xr650r-intake-lid-off');
  hub.setBike(BIKE, specs);
  assert.equal(hub.exhaustId, faveEx, 'FZ6 remembers its exhaust after switching away');
  assert.equal(hub.intakeId, faveIn, 'FZ6 remembers its intake after switching away');
  hub.setBike('xr650r', SPECS.xr650r);
  assert.equal(hub.exhaustId, 'xr650r-fmf-q4', 'XR650R selection is not overwritten by FZ6');
  assert.equal(hub.intakeId, 'xr650r-intake-lid-off');
  for (const bike of OLD_BIKES) {
    hub.setBike(bike, SPECS[bike]);
    assert.ok(!String(hub.exhaustId || '').startsWith('fz6-'), `${bike}: no FZ6 exhaust bleed`);
    assert.ok(!String(hub.intakeId || '').startsWith('fz6-'), `${bike}: no FZ6 intake bleed`);
    assert.ok(hub.exhaustOptions(bike).every((x) => !x.id.startsWith('fz6-')), `${bike}: option list has no FZ6 exhausts`);
    assert.ok(hub.intakeOptions(bike).every((x) => !x.id.startsWith('fz6-')), `${bike}: option list has no FZ6 intakes`);
    assert.equal(hub.setExhaust(faveEx), null, `${bike}: foreign FZ6 exhaust rejected`);
    assert.equal(hub.setIntake(faveIn), null, `${bike}: foreign FZ6 intake rejected`);
    assert.notEqual(hub.exhaustId, faveEx);
    assert.notEqual(hub.intakeId, faveIn);
  }
  hub.setBike(BIKE, specs);
  assert.equal(hub.exhaustId, faveEx);
  assert.equal(hub.intakeId, faveIn);

  console.log('fz6-config-test: ok (registry #11 code a, old indices 0–9 intact, no digit shortcut, 3 paints SL -35 / LGB -98 in BOM+model, 11 exhausts + 2 intakes round trip, twin-outlet acoustic pair, stock 3D retention, SoundHub isolated)');
}
