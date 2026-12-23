// Focused SM 610 workshop checks, including the mandatory live-model config apply/reset path.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SPECS } from '../src/data/specs.js';
import { buildOptions, stockConfig, resolveConfig, CONFIG_BIKES } from '../src/config/options.js';
import { encodeConfig, decodeConfig, normalizeConfig, isStock } from '../src/config/state.js';
import { buildPartsList } from '../src/config/parts-list.js';
import { createConfigurator } from '../src/config/index.js';
import { applyConfig, resetModel } from '../src/config/slots.js';
import { sm610Slots } from '../src/bikes/sm610/workshop.js';
import { buildExhaustSystem } from '../src/core/aftermarket/exhaust.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { parseTireSize, tire } from '../src/core/primitives.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const point = (p, a) => { near(p.x, a[0]); near(p.y, a[1]); near(p.z, a[2]); };

assert.deepEqual(CONFIG_BIKES.slice(0, 8), ['xr650r', 'xr650l', 'xt600', 'dr650se', 'nx650', 'tomos_apn6', 'tomos_a35', 'sm610']);
assert.equal(encodeConfig(stockConfig('sm610')).split('.')[1], '7', 'SM 610 is the eighth v1 bike');
for (const bike of CONFIG_BIKES.slice(0, 7)) {
  const code = encodeConfig(stockConfig(bike));
  assert.equal(decodeConfig(code).bike, bike, `${bike}: old share-code index preserved`);
}

const o = buildOptions('sm610', SPECS.sm610);
assert.deepEqual(o.paint.map(p => p.badge), ['OEM colours', 'OEM colours', 'Photo estimate', 'Photo estimate']);
for (const paint of [0, 1, 2, 3]) {
  const code = encodeConfig({ ...stockConfig('sm610'), paint });
  assert.equal(decodeConfig(code).paint, paint);
}
const sourced = (list) => list.every((t) => t.source && (t.generic ? /tread preview/.test(t.model) : t.brand)); // real tyres name their source; the rest are labelled tread previews
assert.ok(sourced(o.tyres.slice(1)), 'no invented tyre alternatives');
assert.equal(o.tyres[0].front, '120/70-17');
assert.equal(o.tyres[0].rear, '150/60-17');
assert.equal(o.tyres[0].knobPattern, 'street');
assert.equal(o.data.rims.front.partNo, '800091525');
assert.equal(o.data.rims.rear.partNo, '800092612');
assert.equal(o.data.rims.front.holes, 36);
assert.equal(o.data.rims.rear.holes, 36);
assert.equal(o.exhaust.length, 7);
assert.equal(o.intake.length, 3);
assert.deepEqual(o.exhaust.map((x) => x.id), [
  'sm610-stock', 'sm610-fullpower', 'sm610-gpr-furore-nero', 'sm610-gpr-furore-poppy-midfull',
  'sm610-leovince-x3', 'sm610-akrapovic-style', 'sm610-straight',
]);
assert.ok(o.exhaust.every((x) => !/650|Barkbusters|D606/i.test(`${x.id} ${x.name} ${x.model}`)));
assert.ok(o.exhaust.every((x) => x.visual.header.od === 0.033), 'visual primaries match the 33 mm model tubes');
assert.equal(o.exhaust.find((x) => x.id === 'sm610-straight').visual.kind, 'sound-only');
assert.equal(o.exhaust.find((x) => x.id === 'sm610-akrapovic-style').visual.badge.blank, true);
assert.equal(o.exhaust.find((x) => x.id === 'sm610-fullpower').visual.kind, 'stock');

near(parseTireSize(o.tyres[0].front).diameter, .5998);
near(parseTireSize(o.tyres[0].rear).diameter, .6118);
for (const [size, diameter] of [[o.tyres[0].front, .5998], [o.tyres[0].rear, .6118]]) {
  const t = tire({ size, knobby: false, knobPattern: 'street', rimWidth: .09 });
  near(t.userData.radius * 2, diameter);
  assert.ok(t.geometry.attributes.position.count > 0);
}

assert.equal(sm610Slots.exhaust.side, 'left');
assert.equal(sm610Slots.exhaust.cans.length, 1);
assert.equal(sm610Slots.exhaust.cans[0].side, 'left');
assert.equal(sm610Slots.exhaust.headerPaths.length, 3);
assert.deepEqual(sm610Slots.exhaust.headerNodes, ['header_left', 'header_right', 'collector']);
assert.deepEqual(sm610Slots.exhaust.stockNodes, ['muffler']);
assert.equal(sm610Slots.exhaust.ports.length, 2);
point(sm610Slots.exhaust.ports[0].pos, [.956, .692, -.040]);
point(sm610Slots.exhaust.ports[1].pos, [.956, .692, .040]);
point(sm610Slots.exhaust.headerPaths[0].points.at(-1), [.62, .48, -.145]);
point(sm610Slots.exhaust.headerPaths[1].points.at(-1), [.62, .48, -.145]);
point(sm610Slots.exhaust.headerPaths[2].points.at(-1), [.395, .615, -.15]);
point(sm610Slots.exhaust.cans[0].headerExit.pos, [.395, .615, -.15]);
assert.ok(sm610Slots.exhaust.cans[0].headerExit.dir.x < -.8);
assert.ok(sm610Slots.exhaust.cans[0].headerExit.dir.y > .4);
assert.deepEqual(sm610Slots.rims.frontPartIds, ['front_rim']);
assert.deepEqual(sm610Slots.rims.rearPartIds, ['rear_rim']);
assert.equal(sm610Slots.tyres.frontTyrePartId, 'front_tire');
assert.equal(sm610Slots.tyres.rearTyrePartId, 'rear_tire');

const full = o.exhaust.find((x) => x.id === 'sm610-gpr-furore-poppy-midfull');
const sys = buildExhaustSystem(full.visual, sm610Slots.exhaust, { label: full.name });
assert.ok(sys.objects.some((x) => x.id === 'am_exhaust_can'));
assert.ok(sys.objects.some((x) => x.id === 'am_exhaust_header'));
assert.equal(sys.objects.find((x) => x.id === 'am_exhaust_header').object.children.length, 3, 'two primaries plus collector');
assert.ok(!sys.notes.some((n) => /synthesised|no stock/.test(n)), 'uses declared physical routing, not a fallback bridge');
assert.ok(sys.hide.includes('muffler') && sys.hide.includes('header_left') && sys.hide.includes('header_right') && sys.hide.includes('collector'));
const slip = buildExhaustSystem(o.exhaust.find((x) => x.id === 'sm610-gpr-furore-nero').visual, sm610Slots.exhaust);
assert.deepEqual(slip.objects.map((x) => x.id), ['am_exhaust_can']);
assert.deepEqual(slip.hide, ['muffler']);

for (const ex of o.exhaust) {
  const cfg = compileConfig('sm610', SPECS.sm610, { exhaust: ex.id, intake: 'sm610-intake-stock' });
  assert.equal(cfg.exhaust.meta.optionId, ex.id, `${ex.id}: physical network selected`);
  assert.ok(cfg.exhaust.branches.length >= 2 && cfg.exhaust.ports.length === 2, `${ex.id}: two physical header branches compiled`);
}
for (const intake of o.intake) {
  const cfg = compileConfig('sm610', SPECS.sm610, { exhaust: 'sm610-stock', intake: intake.id });
  assert.equal(cfg.intake.meta.intakeId, intake.id);
}

const stockList = await buildPartsList(stockConfig('sm610'), { specs: SPECS.sm610 });
const frontAndRear = list => list.sections.find(s => s.id === 'wheels').lines.slice(0, 2);
for (const paint of [2,3]) {
  const photo = await buildPartsList({ ...stockConfig('sm610'), paint }, { specs: SPECS.sm610 });
  const rims = frontAndRear(photo);
  assert.ok(rims.every(r => r.kind === 'fitment' && !r.partNo));
  assert.equal(rims[0].colour, paint === 2 ? 'Red and silver split rims' : 'Silver front · split rear');
  assert.match(photo.sections.find(s => s.id === 'exhaust').note, /unconfirmed/);
}
assert.deepEqual(frontAndRear(stockList).map(x => [x.kind, x.partNo]), [
  ['oem', '800091525'], ['oem', '800092612'],
]);
const goldPreview = await buildPartsList({ ...stockConfig('sm610'), rims:'gold' }, { specs:SPECS.sm610 });
assert.ok(frontAndRear(goldPreview).every(x => x.kind === 'fitment' && !x.partNo && /gold/i.test(x.colour)));
const stockEx = stockList.sections.find((s) => s.id === 'exhaust').lines;
assert.deepEqual(stockEx.map((x) => x.partNo), ['8000A5251', '8000A5252', '8000A7907', '8000A7909']);
assert.deepEqual(stockList.sections.find((s) => s.id === 'intake').lines.map((x) => x.partNo), ['800092948', '8000A8143']);
const fullPowerList = await buildPartsList({ ...stockConfig('sm610'), exhaust: 'sm610-fullpower' }, { specs: SPECS.sm610 });
assert.deepEqual(fullPowerList.sections.find((s) => s.id === 'exhaust').lines.map((x) => x.partNo), ['8000A5251', '8000A5252', '8000A7907', '8000A8485']);
const virtualList = await buildPartsList({ ...stockConfig('sm610'), exhaust: 'sm610-akrapovic-style' }, { specs: SPECS.sm610 });
assert.equal(virtualList.sections.find((s) => s.id === 'exhaust').lines[0].kind, 'virtual');

// Headless DOM stubs for the live model's decals/canvases; no fixture model is substituted.
const ctx2d = new Proxy({}, { get: (_t, k) => k === 'measureText' ? () => ({ width: 10 }) : /create(Linear|Radial)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
const mod = await import('../src/bikes/sm610.js');
const live = (mod.default || mod).build({ THREE, specs: SPECS.sm610, colorIndex: 0 });
const count = live.parts.length;

// Controller transitions on the registered live model.
const sound = { bikeId: 'sm610', setExhaust(id) { this.exhaustId = id; }, setIntake(id) { this.intakeId = id; } };
const app = { model: live, specs: SPECS.sm610, state: { bikeId: 'sm610', colorIndex: 0 }, sound };
const ctl = createConfigurator(app, { url: false, pollMs: 10000 });
assert.ok(isStock(ctl.config));
ctl.setConfig({ exhaust: 'sm610-straight', intake: 'sm610-intake-lid-off', rims: 'gold' });
assert.equal(sound.exhaustId, 'sm610-straight');
assert.equal(sound.intakeId, 'sm610-intake-lid-off');
assert.ok(ctl.notes.some((n) => /sound-only reference/.test(n)));
assert.equal(ctl.model, live);
const code = ctl.encode();
assert.equal(decodeConfig(code).exhaust, 'sm610-straight');
assert.equal(new URL(ctl.shareUrl()).searchParams.get('bike'), 'sm610');
ctl.reset();
assert.ok(isStock(ctl.config));
assert.equal(sound.exhaustId, 'sm610-stock');
assert.equal(sound.intakeId, 'sm610-intake-stock');
assert.ok(ctl.loadCode(code));
assert.equal(ctl.encode(), code);
ctl.reset();
assert.ok(isStock(ctl.config));
ctl.dispose();
assert.equal(live.parts.length, count);
assert.ok(!live.parts.some((p) => p.runtime || p.configHidden));

// Mandatory live-model integration: real parts, full-system routing, all exhaust options and reset.
for (const id of ['front_tire', 'rear_tire', 'front_rim', 'rear_rim', 'front_spokes', 'rear_spokes',
  'header_left', 'header_right', 'collector', 'muffler', 'intake_boot', 'fuel_tank', 'seat', 'frontFender',
  'headlightMask', 'headlight', 'tailLight', 'rearFender', 'sidePanel_left', 'sidePanel_right',
  'tailPanel_left', 'tailPanel_right', 'radiatorShroud_left', 'radiatorShroud_right']) assert.ok(live.partById.has(id), `live model part ${id}`);

for (const [index, id] of ['header_left','header_right'].entries()) {
  const stockPath = live.partById.get(id).object.userData.path;
  const workshopPath = sm610Slots.exhaust.headerPaths[index].points;
  assert.equal(stockPath.length, workshopPath.length, `${id}: same bend samples`);
  for (const [i, p] of stockPath.entries()) near(p.distanceTo(workshopPath[i]), 0);
}

function assertHeaderClear(pipe, side, obstacleIds) {
  const obstacles = obstacleIds.map(id => {
    const object = live.partById.get(id).object;
    return { id, object, box: new THREE.Box3().setFromObject(object) };
  });
  const ray = new THREE.Raycaster();
  const { position } = pipe.geometry.attributes;
  const index = pipe.geometry.index;
  const vertices = Array.from({ length: position.count }, (_, i) =>
    pipe.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i)));
  const direction = new THREE.Vector3();
  const edgeBox = new THREE.Box3();
  for (let i=0;i<(index?.count ?? vertices.length);i+=3) {
    const triangle = [0,1,2].map(j => vertices[index ? index.getX(i+j) : i+j]);
    for (const [j, start] of triangle.entries()) {
      const end = triangle[(j+1)%3];
      ray.far = direction.subVectors(end,start).length();
      if (ray.far<1e-10) continue;
      ray.set(start,direction.normalize());
      edgeBox.setFromPoints([start,end]);
      for (const { id, object, box } of obstacles) {
        if (!edgeBox.intersectsBox(box)) continue;
        const hit = ray.intersectObject(object,true)[0];
        assert.ok(!hit,`${side} header surface crosses ${id}`);
      }
    }
  }
}
function checkHeaders(pipes) {
  const moving = ['swingarm', 'front_tire', 'rear_tire'];
  const fixed = [
    'clutch_cover', 'stator_cover', 'clutch_basket', 'crankcase_left', 'crankcase_right',
    'frame', 'radiator_left', 'radiator_right', 'coolant_hoses',
  ];
  const lock = THREE.MathUtils.degToRad(39);
  for (const [steer, frontTravel, rearTravel] of [[0,0,0],[-lock,.25,.29],[lock,.25,.29]]) {
    live.pose({ steer, frontTravel, rearTravel });
    live.root.updateMatrixWorld(true);
    const obstacles = steer===0 ? [...fixed,...moving] : moving;
    for (const [index, side] of ['left','right'].entries()) assertHeaderClear(pipes[index], side, obstacles);
  }
  live.pose({ steer:0, frontTravel:0, rearTravel:0 });
}
checkHeaders(['left','right'].map(side => live.partById.get('header_'+side).object.getObjectByName('pipe')));
const result = applyConfig(live, sm610Slots, resolveConfig(normalizeConfig({ ...stockConfig('sm610'), exhaust: full.id, rims: 'black' }), SPECS.sm610));
assert.ok(result.runtime.includes('am_exhaust_can') && result.runtime.includes('am_exhaust_header'));
assert.ok(result.hidden.includes('muffler') && result.hidden.includes('collector'));
assert.ok(live.partById.get('am_exhaust_header').object.getObjectByName('collector'), 'full system uses the separate Ø46 mm collector sweep');
assert.ok(!live.partById.get('am_exhaust_header').object.getObjectByName('header_2'));
checkHeaders(['header_0','header_1'].map(id => live.partById.get('am_exhaust_header').object.getObjectByName(id)));
resetModel(live);
for (const ex of o.exhaust) {
  const r = applyConfig(live, sm610Slots, resolveConfig(normalizeConfig({ ...stockConfig('sm610'), exhaust: ex.id }), SPECS.sm610));
  const generated = ex.visual.kind === 'full' || ex.visual.kind === 'slipon';
  assert.ok(live.partById.has('am_exhaust_can') === generated, `${ex.id}: live can visibility`);
  assert.ok(!r.notes.some((n) => /apply failed|no stock|synthesised/.test(n)), `${ex.id}: no geometry fallback`);
}
resetModel(live);
assert.equal(live.parts.length, count);
assert.ok(!live.parts.some((p) => p.runtime || p.configHidden));
console.log('sm610-config-test: live model apply/reset ok');

console.log('sm610-config-test: ok (8th config, physical sound, exact routing, OEM fitment, share/reset, BOM)');
