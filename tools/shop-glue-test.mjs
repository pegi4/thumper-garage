// Where the custom shop meets the rest of the garage: redraws, the studio finish, the ride batches, the menu data.
//   node tools/shop-glue-test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : /ImageData/.test(String(k)) ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
const THREE = await import('three');
const { SPECS } = await import('../src/data/specs.js');
const { loadShop } = await import('../src/config/shop.js'); await loadShop();
const { createConfigurator } = await import('../src/config/index.js');
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const build = async (bike) => {
  const mod = await import(`../src/bikes/${bike}.js`), warn = console.warn; console.warn = () => {};
  const model = await (mod.default || mod).build({ THREE, specs: SPECS[bike], colorIndex: 0 }); console.warn = warn;
  if (!model._finalized) model.finalize();
  return model;
};
const drive = (model, bike, viewer = { invalidate() {} }) => createConfigurator({ model, specs: SPECS[bike], viewer, state: { bikeId: bike, colorIndex: 0 }, onModelChange() {} }, { url: false });
const apn = await build('tomos_apn6');

test('a paint change in place asks for a new picture', () => {
  const calls = { invalidate: 0, shadow: 0 };
  const ctl = drive(apn, 'tomos_apn6', { invalidate() { calls.invalidate++; }, requestShadowUpdate() { calls.shadow++; } });
  ctl.setConfig({ custom: { t: { c: 'c4161c', f: 0 } } });
  const before = { ...calls };
  ctl.setConfig({ custom: { t: { c: '1546b0', f: 0 } } });
  assert.equal(calls.shadow, before.shadow, 'nothing was rebuilt');
  assert.ok(calls.invalidate > before.invalidate, 'the viewer draws again');
  ctl.dispose();
  // an optional call to a method that does not exist fails silently: every viewer method the shop uses has to be real
  const viewer = read('src/core/viewer.js');
  for (const [, name] of read('src/config/index.js').matchAll(/viewer\??\.(\w+)(?:\?\.)?\(/g)) assert.match(viewer, new RegExp(`^  ${name}\\(`, 'm'), `viewer.${name}`);
});

test('fitted parts get the studio finish, and nothing else is touched', async () => {
  const { enhanceMaterials, enhanceAdded } = await import('../src/core/materials.js');
  const model = apn, mats = () => { const out = new Set(); model.root.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) out.add(m); }); return out; };
  enhanceMaterials(model.root);
  const before = new Map([...mats()].map((m) => [m, `${m.version}|${m.customProgramCacheKey()}`]));
  const ctl = drive(model, 'tomos_apn6');
  ctl.setConfig({ acc: { screen: 'fly', lights: 'aux-yellow', stickers: 'mix', mirrors: 'round', luggage: 'crate', plate: 'compact' } });
  const plain = (m) => m.isMeshStandardMaterial && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const bare = [...mats()].filter(plain).length;
  assert.ok(bare > 0, 'the shop brings materials of its own');
  assert.ok(enhanceAdded(model.root) > 0);
  assert.equal([...mats()].filter(plain).length, 0, 'every fitted part has the finish');
  assert.equal([...before].filter(([m, key]) => key !== `${m.version}|${m.customProgramCacheKey()}`).length, 0, 'no old material has to compile again');
  const versions = [...mats()].map((m) => m.version).join();
  assert.equal(enhanceAdded(model.root), 0, 'a second pass finds nothing to do');
  assert.equal([...mats()].map((m) => m.version).join(), versions);
  ctl.dispose();
});

test('the ride batches refuse paint they cannot reproduce', async () => {
  const { rideFinish, setDetailQuality } = await import('../src/core/materials.js');
  setDetailQuality('low');
  const ctl = drive(apn, 'tomos_apn6');
  const painted = (custom, zone = 't') => { ctl.setConfig({ custom }); const out = new Set(); apn.root.traverse((o) => { if (o.isMesh && o.material.name === `custom-${zone}`) out.add(o.material); }); assert.ok(out.size, 'something is painted'); return [...out].map((m) => !!rideFinish(m)); };
  const t = (f) => ({ t: { c: 'c4161c', f } });
  for (const [name, custom] of Object.entries({ stripes: { ...t(0), g: { id: 'twin', c: 'f4f3ee' } }, 'race number': { ...t(0), n: '46' }, patina: t(5), carbon: t(6), candy: t(3) })) assert.ok(painted(custom).every((x) => !x), name);
  assert.ok(painted({ s: { c: '8f5a30', f: 2 } }, 's').every((x) => !x), 'a stitched seat');
  for (const [name, custom] of Object.entries({ gloss: t(0), matte: t(1), metallic: t(2) })) assert.ok(painted(custom).every(Boolean), `${name} still batches`);
  ctl.dispose(); setDetailQuality('high');
});

test('the XR650L menu knows the guards the bike wears', async () => {
  const { buildOptions, stockConfig } = await import('../src/config/options.js');
  const { buildStats } = await import('../src/config/stats.js');
  const { decodeConfig } = await import('../src/config/state.js');
  const model = await build('xr650l'), ctl = drive(model, 'xr650l');
  const list = buildOptions('xr650l').accessories.find((g) => g.id === 'handguards').choices;
  assert.doesNotMatch(list[0].label, /^no /i); assert.equal(list[0].parts.length, 2);
  const worn = (id) => { ctl.setConfig({ acc: { handguards: id } }); return model.parts.filter((p) => /handguard_/.test(p.id) && !p.configHidden).map((p) => p.id.startsWith('am_')).join(); };
  assert.equal(worn('stock'), 'false,false', 'the bike as built wears its guards');
  assert.equal(worn('none'), '', 'removed means a bare bar');
  assert.equal(worn('oem'), 'true,true'); assert.equal(worn('wrap'), 'true,true'); assert.equal(worn('stock'), 'false,false');
  const kg = (id) => buildStats({ ...stockConfig('xr650l'), acc: { ...stockConfig('xr650l').acc, handguards: id } }, SPECS.xr650l).kg.delta;
  assert.deepEqual(['stock', 'oem', 'wrap', 'none'].map(kg), [0, 0, 0.3, -0.4]);
  assert.equal(decodeConfig('1.1.0.0.0.0.0.10000').acc.handguards, 'oem', 'old links keep their meaning');
  assert.equal(decodeConfig('1.1.0.0.0.0.0.20000').acc.handguards, 'wrap');
  ctl.dispose();
});

test('Escape and an open tab: one owner each', () => {
  assert.doesNotMatch(read('src/ui/configurator.js'), /'Escape'/, 'the shop panel leaves Escape to main.js');
  const main = read('src/main.js'), esc = main.split("if (k === 'Escape') {")[1].split('\n  }\n')[0];
  const order = ['help.isOpen', 'picker.isOpen', 'menu-open', 'cfg?.panel?.isOpen', 'clearIsolation'].map((s) => esc.indexOf(s));
  assert.ok(order.every((at, i) => at >= 0 && (!i || at > order[i - 1])), 'topmost layer first');
  const after = main.split('function refreshAfterConfig() {')[1].split('\n}\n')[0];
  assert.doesNotMatch(after, /select\(state\.selected\)/, 'a new part does not switch the tab');
});
