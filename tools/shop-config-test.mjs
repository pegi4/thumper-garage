// Custom shop tests (Node): custom paint codes, factory schemes, ready builds, random builds, linked parts, live figures,
// undo/redo, and the fit of every choice on every bike (nothing throws, no broken geometry, the stock bike comes back).
//   node tools/shop-config-test.mjs [--bikes a,b]
// Every bike runs in a process of its own, two at a time: in one process the memory of thirteen bikes slows the last ones
// down many times over.
import { spawn } from 'node:child_process';
if (!process.argv.includes('--bikes') || process.argv[process.argv.indexOf('--bikes') + 1].includes(',')) {
  const { CONFIG_BIKES } = await import('../src/config/options.js'), i = process.argv.indexOf('--bikes'), left = i > 0 ? process.argv[i + 1].split(',') : [...CONFIG_BIKES]; let passed = 0, failed = 0, broken = 0;
  const run = (bike) => new Promise((done) => {
    let out = ''; const child = spawn(process.execPath, [...process.execArgv, import.meta.filename, '--bikes', bike], { stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', (code) => { const m = out.match(/(\d+) passed, (\d+) failed/); process.stdout.write(`${bike}: ${out}`); if (m) { passed += +m[1]; failed += +m[2]; } if (!m || (code && !+m[2])) { broken++; console.log(`  FAIL ${bike}: the test stopped (exit ${code})`); } done(); });
  });
  await Promise.all([0, 1].map(async () => { while (left.length) await run(left.shift()); }));
  console.log(`${passed} passed, ${failed + broken} failed`); process.exit(failed + broken ? 1 : 0);
}
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : /ImageData/.test(String(k)) ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
const mem = new Map();
globalThis.localStorage ??= { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const THREE = await import('three');
const { existsSync } = await import('node:fs');
const { SPECS } = await import('../src/data/specs.js');
const { loadShop } = await import('../src/config/shop.js'); await loadShop();
const { CONFIG_BIKES, buildOptions, stockConfig, resolveConfig } = await import('../src/config/options.js');
const { normalizeConfig, encodeConfig, decodeConfig, isStock, saveBuild, listBuilds, deleteBuild } = await import('../src/config/state.js');
const { ZONES, FINISH_LIST, GRAPHICS, zonesOf } = await import('../src/config/custom.js');
const { presetsFor, factorySchemes, randomConfig } = await import('../src/config/presets.js');
const { resolveSlots, applyConfig, resetModel } = await import('../src/config/slots.js');
const { buildStats } = await import('../src/config/stats.js');
const { createConfigurator } = await import('../src/config/index.js');
const { ownMeshes } = await import('../src/core/aftermarket/meshes.js');
const { applyPaintwork, numberSpot } = await import('../src/core/aftermarket/paintwork.js');
const { finishUniforms } = await import('../src/core/materials.js');
const { floatCheck } = await import('./shop-float.mjs');
const { boxOf, trisOf, crossings, sizeOf } = await import('./config-clash.mjs');
const { chassisParams } = await import('../src/sim/params.js');

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { fails++; console.log(`  FAIL ${msg}`); } };
const at = process.argv.indexOf('--bikes'), BIKES = at > 0 ? process.argv[at + 1].split(',') : CONFIG_BIKES;

const acc = (g, c) => ({ acc: { [g]: c } }), shows = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const CLEAR = {
  xr650r: [[acc('tank', 'large'), /^am_fuel_tank$/, /^shroud_/, 5, /^fuel_tank$/], [acc('tank', 'large'), /^am_fuel_cap$/, /^bar_pad$/, 5], [acc('skid', 'bash'), /^am_/, /header/, 5], ...['fly', 'touring', 'cafe'].map((c) => [acc('screen', c), /^am_screen$/, /^front_number_plate$/, 0])],
  xr650l: [[acc('rack', 'rack'), /^am_rear_rack$/, /^tool_bag$/, 0], [acc('luggage', 'topcase'), /^am_/, /^tool_bag$/, 0], [acc('guards', 'crash'), /^am_crash/, /header/, 5]],
  xt600: [[acc('guards', 'crash'), /^am_crash/, /header/, 5], ...['xt600-delkevic', 'xt600-gpr'].map((e) => [{ exhaust: e }, /^am_exhaust_hanger$/, /^turn_signal_rear_right$/, 5])],
  nx650: [...['nx650-arrow-paris-dakar', 'nx650-gpr-midline-2in1', 'nx650-akrapovic-style-virtual'].flatMap((e) => [[{ exhaust: e }, /^am_exhaust_can/, /^seat$/, 38, /silencer|muffler/], [{ exhaust: e }, /^am_exhaust_can/, /^side_cover/, 5]]), [acc('skid', 'bash'), /^am_bash_plate$/, /^sidestand/, 5]],
  sx125: [[acc('guards', 'crash'), /^am_crash/, /^engine_guard$/, 5]],
  dr650se: [[acc('tank', 'large'), /^am_fuel_tank$/, /shroud/, 5, /^fuel_tank$/], [acc('signals', 'mini'), /^am_signal_front/, /^fork_tube/, 16]],
  tomos_apn6: ['cone-red', 'stack', 'big'].map((c) => [acc('carb', c), /^am_cone_filter$/, /^(carburettor|fuel_petcock|petcock|side_cover)$/, 5]),
  fz6: [[acc('rack', 'rack'), /^am_rear_rack$/, /^grab_rail$/, 0], [acc('seat', 'cowl'), /^am_seat_cowl$/, /^grab_rail$/, 0]],
  f900xr: ['cc', 'mix'].map((c) => [acc('stickers', c), /^am_sticker/, /^radiator_trim/, 5]),
};

// ── share codes: these strings are out in the world, so each must keep its meaning ──
const GOLDEN = [
  ['1.3.0.2.1.b.0.01000.c', (c) => c.bike === 'dr650se' && !c.custom && c.rims === 'silver' && c.exhaust === 'dr650-procycle-gsxr-midpipe' && c.acc.skid === 'bash' && c.acc.stickers === 'stock'],
  ['1.5.0.0.1.0.0.00000200000000000001..T07nfoc.S25ld0w.G27nfoc.N46.RLJ_50', (c) => c.bike === 'tomos_apn6' && c.tyres === 'whitewall' && c.acc.bars === 'low' && c.acc.stickers === 'cc' && c.custom.t.c === 'c4161c' && c.custom.t.f === 0 && c.custom.s.c === '8f5a30' && c.custom.s.f === 2 && c.custom.g.id === 'twin' && c.custom.n === '46' && c.custom.r === 'LJ 50'],
];
for (const [code, meaning] of GOLDEN) { const c = decodeConfig(code); ok(c && meaning(c), `code ${code} keeps its meaning`); }
ok(FINISH_LIST.slice(0, 8).map((f) => f.id).join() === 'gloss,matte,metallic,candy,chrome,patina,carbon,satin', 'finish order is part of the code');
ok(GRAPHICS.slice(0, 10).map((g) => g.id).join() === 'factory,plain,twin,pinstripe,twotone,retro,blocks,slash,scallop,chequer', 'graphic order is part of the code');
ok(ZONES.map((z) => z.id).join('') === 'tpmfsweb', 'zone letters are part of the code');
ok(decodeConfig('1.5.0.0.0.0.0.00000..Tzz.Gzzzzzzz.N<b>.Qq')?.bike === 'tomos_apn6', 'a damaged paint segment never breaks the bike');

for (const bike of BIKES) {
  const specs = SPECS[bike], o = buildOptions(bike, specs), st = stockConfig(bike), norm = (cfg) => normalizeConfig({ ...st, ...cfg, acc: { ...st.acc, ...cfg.acc } }, specs);
  const trip = (cfg, what) => { const n = norm(cfg), code = encodeConfig(n), back = decodeConfig(code); ok(JSON.stringify(back) === JSON.stringify(n) && encodeConfig(back) === code && /^[0-9A-Za-z._-]+$/.test(code), `${bike}: ${what} round-trips (${code})`); return code; };

  // ── the ready builds ──
  const presets = presetsFor(bike), codes = presets.map((p) => trip(p.cfg, p.id));
  ok(new Set(codes).size === presets.length && presets.length >= 6, `${bike}: ${presets.length} ready builds, all different`);
  for (const id of ['factory', 'showroom', 'rat', 'cafe', 'supermoto', 'adventure']) ok(presets.some((p) => p.id === id), `${bike}: ready build ${id}`);
  ok(isStock(norm(presets[0].cfg)), `${bike}: the factory build is stock`);
  for (const p of presets) {
    const n = norm(p.cfg);
    for (const [g, id] of Object.entries(p.cfg.acc || {})) ok(n.acc[g] === id, `${bike} ${p.id}: ${g}:${id} survives its own neighbours`);
  }
  // ── factory colours: each one names a research file that exists ──
  for (const s of factorySchemes(bike)) { ok(existsSync(new URL(`../${s.source.split(/[ ,]/)[0]}`, import.meta.url)), `${bike}: ${s.label} source ${s.source}`); trip(s.cfg, s.label); }
  // ── random builds ──
  const seen = new Set(); for (let i = 1; i <= 25; i++) seen.add(trip(randomConfig(bike, i, specs), `random ${i}`));
  ok(seen.size >= 24 && encodeConfig(randomConfig(bike, 7, specs)) === encodeConfig(randomConfig(bike, 7, specs)), `${bike}: random builds differ, and a seed repeats`);
  // ── groups ──
  const need = /^tomos/.test(bike) ? ['bars', 'mirrors', 'screen', 'seat', 'lights', 'grips', 'levers', 'plate', 'fender', 'luggage', 'carb', 'stickers'] : ['bars', 'mirrors', 'screen', 'seat', 'guards', 'lights', 'grips', 'levers', 'fender', 'luggage', 'stickers'];
  for (const g of need) ok((o.accessories.find((a) => a.id === g)?.choices.length || 0) >= 2, `${bike}: offers ${g}`);
  for (const g of o.accessories) {
    ok(g.choices[0].stock, `${bike}: ${g.id} starts with stock`);
    ok(new Set(g.choices.map((c) => c.id)).size === g.choices.length, `${bike}: ${g.id} ids are unique`);
    for (const c of g.choices) for (const [other, ids] of [...Object.entries(c.needs || {}), ...Object.entries(c.clears || {})]) ok(ids.every((id) => o.accessories.find((x) => x.id === other)?.choices.some((x) => x.id === id)), `${bike}: ${g.id}:${c.id} links to real ${other} choices`);
  }

  // ── every choice on the model ──
  const mod = await import(`../src/bikes/${bike}.js`), warn = console.warn; console.warn = () => {};
  const model = await (mod.default || mod).build({ THREE, specs, colorIndex: 0 }); console.warn = warn; if (!model._finalized) model.finalize();
  const slots = resolveSlots(model);
  const print = () => { let s = ''; for (const p of model.parts) { let n = 0; p.object.traverse((x) => { if (x.isMesh) n += x.geometry.attributes.position.count * 7 + x.material.id; }); s += `${p.id}|${n}|${p.object.visible}|${p.object.position.toArray().map((v) => v.toFixed(5))}|${p.object.scale.toArray()}\n`; } return s + JSON.stringify(model.geometry); };
  const before = print(), air = floatCheck(model);
  const fit = (cfg, what) => {
    let r; try { r = applyConfig(model, slots, resolveConfig(norm(cfg), specs)); } catch (e) { ok(false, `${bike} ${what}: ${e.message}`); resetModel(model); return; }
    let broken = 0, lost = 0;
    for (const id of r.runtime) {
      const p = model.partById.get(id); p.object.traverse((x) => { if (x.isMesh) { const a = x.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { broken++; break; } } });
      if (!p.name || !p.explode || ![p.explode].flat().every((v) => typeof v === 'number' || v?.isVector3)) lost++;
    }
    ok(!broken && !lost, `${bike} ${what}: sound geometry, a name and an explode direction on every new part`);
    const loose = air.loose(); ok(!loose.length, `${bike} ${what}: every part is held by another one (${loose})`);
  };
  for (const g of o.accessories) for (const c of g.choices.slice(1)) { fit({ acc: { [g.id]: c.id } }, `${g.id}:${c.id}`); }
  if (o.accessories.some((g) => g.id === 'signals')) for (const c of o.accessories.find((g) => g.id === 'plate')?.choices.slice(1) || []) for (const s of ['mini', 'off']) fit({ acc: { plate: c.id, signals: s } }, `plate:${c.id} with signals:${s}`);
  for (const r of o.accessories.find((g) => g.id === 'rack')?.choices.slice(1) || []) for (const l of o.accessories.find((g) => g.id === 'luggage')?.choices.slice(1) || []) fit({ acc: { rack: r.id, luggage: l.id } }, `luggage:${l.id} with rack:${r.id}`);
  resetModel(model); ok(print() === before, `${bike}: every part goes back to stock`);
  for (const p of presets) { fit(p.cfg, p.id); }

  // ── lines keep their fitting: at the bar and with the bar turned, no worse than on the stock bike ──
  {
    const pts = (p) => { const out = []; for (const o of ownMeshes(p)) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); } return out; };
    const ctl = model.parts.filter((p) => /lever$|perch|switch|housing|^grip|throttle_(grip|tube)|master|barrel/.test(p.id) && !/rear|foot|kick|shift|pedal/.test(p.id) && !p.runtime), lines = model.parts.filter((p) => /cable|hose|loom/.test(p.id) && !/^rear/.test(p.id) && !p.runtime), clock = lines.filter((p) => /^(speedo|meter|tacho)/.test(p.id)); // the last end at the instruments, not at the bar
    const ends = new Map(), stockGap = new Map(), was = new Map();
    for (const bar of o.accessories.find((g) => g.id === 'bars').choices) {
      applyConfig(model, slots, resolveConfig(norm({ acc: { bars: bar.id } }), specs));
      for (const steer of [0, 0.5]) {
        model.pose({ steer }); model.root.updateMatrixWorld(true);
        const near = ctl.flatMap((p) => pts(p).filter((_, i) => i % 3 === 0)), gap = (v) => { let d = 9; for (const c of near) d = Math.min(d, c.distanceToSquared(v)); return Math.sqrt(d) * 1000; };
        for (const p of clock) { const v = pts(p), key = `${p.id}:${steer}`; if (bar.stock) was.set(key, v); else ok(v.every((q, i) => q.distanceTo(was.get(key)[i]) < 1e-5), `${bike} ${bar.id}: ${p.id} stays with the instruments at steer ${steer}`); }
        for (const p of lines) if (!clock.includes(p)) {
          const v = pts(p); if (bar.stock && !steer) { const l = v.map((q, i) => [gap(q), i]).sort((a, b) => a[0] - b[0]).slice(0, 5); if (l[0][0] < 30) ends.set(p.id, l.map((q) => q[1])); }
          if (!ends.has(p.id)) continue;
          const d = Math.max(...ends.get(p.id).map((i) => gap(v[i]))), key = `${p.id}:${steer}`; if (bar.stock) stockGap.set(key, d);
          else ok(d <= stockGap.get(key) + 12, `${bike} ${bar.id}: ${p.id} stays with its control at steer ${steer} (${d.toFixed(0)} mm, stock ${stockGap.get(key).toFixed(0)})`);
        }
      }
      model.pose({ steer: 0 });
    }
    resetModel(model);
  }
  // ── nothing hangs in the air, nothing cuts a plate or a number ──
  const surf = (list, side, low) => { // highest / outermost (low: lowest) surface point per 4 mm cell of the ground or side plan
    const S = 0.004, map = new Map(), v = [0, 1, 2].map(() => new THREE.Vector3());
    for (const [id, o] of list) { const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); if (side) { const y = v[k].y; v[k].y = v[k].z * side; v[k].z = y; } }
      const [a, b, c] = v, d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(d) < 1e-12) continue;
      for (let I = Math.ceil(Math.min(a.x, b.x, c.x) / S); I <= Math.max(a.x, b.x, c.x) / S; I++) for (let J = Math.ceil(Math.min(a.z, b.z, c.z) / S); J <= Math.max(a.z, b.z, c.z) / S; J++) {
        const x = I * S, z = J * S, u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, w = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d; if (u < 0 || w < 0 || u + w > 1) continue;
        const y = u * a.y + w * b.y + (1 - u - w) * c.y, key = `${I},${J}`, h = map.get(key); if (!h || (low ? y < h.y : y > h.y)) map.set(key, { y, id, m: o.material });
      }
    } }
    return map;
  };
  const drawn = (skip = () => false) => { model.root.updateMatrixWorld(true); return model.parts.filter((p) => !p.configHidden && p.object.visible && !skip(p)).flatMap((p) => ownMeshes(p).map((q) => [p.id, q])); };
  if (/^tomos/.test(bike)) for (const seat of ['long', 'single', 'sprung']) {
    applyConfig(model, slots, resolveConfig(norm({ acc: { seat } }), specs));
    const own = drawn((p) => p.id !== 'am_seat'), below = surf(drawn((p) => p.id === 'am_seat' || p.group === 'fuel')); let low = 9; const box = new THREE.Box3(); for (const [, q] of own) box.expandByObject(q);
    for (const [k, h] of below) { const [I, J] = k.split(',').map(Number), x = I * 0.004, z = J * 0.004; if (x > box.min.x && x < box.max.x && Math.abs(z) < 0.06) low = Math.min(low, box.min.y - h.y); }
    ok(low < 0.002, `${bike}: the ${seat} seat stands on the frame (${(low * 1000).toFixed(0)} mm)`);
    resetModel(model);
  }
  { // stickers are found a place on both sides, beside the number, where they can be seen
    const ctx2d = new Proxy({}, { get: (t, p) => (p === 'measureText' ? () => ({ width: 10 }) : t[p] ?? (() => ({ addColorStop() {} }))), set: (t, p, v) => ((t[p] = v), true) }), had = globalThis.document;
    globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
    try {
      for (const c of o.accessories.find((g) => g.id === 'stickers').choices.slice(1)) for (const n of [null, '13']) {
        applyConfig(model, slots, resolveConfig(norm({ acc: { stickers: c.id }, ...(n && { custom: { n } }) }), specs));
        for (const [name, side] of [['left', -1], ['right', 1]]) {
          const own = model.partById.get(`am_sticker_${name}`), Z = zonesOf(bike), panels = (p) => Z.t?.ids?.test(p.id) || Z.p?.ids?.test(p.id), top = own && surf(drawn((p) => !panels(p)), side); let seen = 0, all = 0;
          if (own) for (const [k, h] of surf(drawn((p) => p !== own), side)) { all++; if (!(top.get(k)?.y > h.y + 0.002)) seen++; }
          ok(all && seen / all > 0.95, `${bike}: ${c.id} sticker ${n ? 'beside a number ' : ''}can be seen on the ${name} (${own ? Math.round(seen / all * 100) + '%' : 'none'})`);
        }
      }
    } finally { resetModel(model); if (had === undefined) delete globalThis.document; else globalThis.document = had; }
  }
  if (model.partById.has('tool_bag')) { applyConfig(model, slots, resolveConfig(norm({ acc: { rack: 'rack' } }), specs)); ok(!drawn().some(([id]) => id === 'tool_bag'), `${bike}: the rack takes the place of the tool bag`); resetModel(model); }
  for (const c of o.accessories.find((g) => g.id === 'luggage').choices) if (['roll', 'crate', 'topcase'].includes(c.id)) { // what lies on the bike touches it
    applyConfig(model, slots, resolveConfig(norm({ acc: { luggage: c.id } }), specs));
    const bag = model.partById.get(`am_${c.id}`), below = surf(drawn((p) => p === bag)); let gap = 9;
    for (const [k, h] of surf(ownMeshes(bag).filter((q) => !/^strap/.test(q.name)).map((q) => [bag.id, q]), 0, true)) if (below.has(k)) gap = Math.min(gap, h.y - below.get(k).y);
    ok(gap < 0.004, `${bike}: the ${c.id} lies on the bike (${(gap * 1000).toFixed(0)} mm)`);
    resetModel(model);
  }
  for (const p of presets.slice(1)) {
    applyConfig(model, slots, resolveConfig(norm(p.cfg), specs)); const plateP = model.partById.get('am_plate'); model.root.updateMatrixWorld(true);
    if (plateP) { // the mudguard and what else hangs at the back stay in front of the plate face
      const face = ownMeshes(plateP).find((q) => q.name === 'face'), inv = face.matrixWorld.clone().invert(), fb = (face.geometry.computeBoundingBox(), face.geometry.boundingBox), v = new THREE.Vector3(); let cut = '';
      for (const [id, q] of drawn((x) => x === plateP)) { const a = q.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(q.matrixWorld).applyMatrix4(inv); if (v.z > 0.001 && v.z < 0.12 && Math.abs(v.x) < fb.max.x && Math.abs(v.y) < fb.max.y - 0.012) cut = id; } }
      ok(!cut, `${bike} ${p.id}: nothing sticks out of the plate (${cut})`);
    }
  }
  resetModel(model);
  // ── refitted parts stay clear of the bike they were refitted to ──
  // [choice, one part, the other part, largest crossing in mm, the stock part whose own crossing sets the limit instead]
  for (const [cfg, mine, other, max, stock] of CLEAR[bike] || []) {
    const worstOf = (re) => { const A = boxes(re), B = boxes(other); let worst = 0; for (const a of A) for (const b of B) if (a.box.intersectsBox(b.box)) { const pts = crossings(trisOf(a, [b.box]), trisOf(b, [a.box])); if (pts.length) worst = Math.max(worst, sizeOf(pts)); } return worst; };
    const boxes = (re) => model.parts.filter((p) => re.test(p.id) && shows(p.object)).map((p) => boxOf(model, p)).filter((x) => x.list.length);
    model.root.updateMatrixWorld(true); const limit = Math.max(max, stock ? worstOf(stock) * 1.06 + 2 : 0); // no more than the maker's own part does there
    applyConfig(model, slots, resolveConfig(norm(cfg), specs)); model.root.updateMatrixWorld(true);
    ok(boxes(mine).length, `${bike} ${JSON.stringify(cfg)}: ${mine} is there`); const worst = worstOf(mine);
    ok(worst <= limit, `${bike} ${JSON.stringify(cfg)}: ${mine} stays out of ${other} (${worst.toFixed(0)} mm, at most ${limit.toFixed(0)})`);
    resetModel(model);
  }
  const verts = (p) => { const out = []; model.root.updateMatrixWorld(true); for (const q of ownMeshes(p)) { const a = q.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(q.matrixWorld)); } return out; };
  if (bike === 'xr650l') for (const e of o.exhaust.slice(1)) { // the hanger of every can ends on the subframe
    applyConfig(model, slots, resolveConfig(norm({ exhaust: e.id }), specs)); model.root.updateMatrixWorld(true);
    const can = model.partById.get('am_exhaust_can'), rail = can && verts(model.partById.get('subframe')); let gap = 0;
    can?.object.traverse((q) => { if (q.name !== 'hangerStay') return; const end = new THREE.Vector3(0, q.geometry.parameters.height, 0).applyMatrix4(q.matrixWorld); let d = 9; for (const v of rail) d = Math.min(d, v.distanceTo(end)); gap = Math.max(gap, d); });
    ok(gap < 0.012, `${bike} ${e.id}: the hanger reaches the subframe (${(gap * 1000).toFixed(0)} mm)`); resetModel(model);
  }
  if (bike === 'xt600') {
    applyConfig(model, slots, resolveConfig(norm({ acc: { rack: 'sub' } }), specs)); model.root.updateMatrixWorld(true);
    const rack = verts(model.partById.get('rear_rack')), feet = []; model.partById.get('am_sub_carrier').object.traverse((q) => { if (q.name === 'stand') feet.push(new THREE.Box3().setFromObject(q)); });
    ok(feet.length === 4 && feet.every((f) => rack.some((v) => f.clone().expandByScalar(0.004).containsPoint(v))), `${bike}: all four feet of the sub carrier stand on the stock carrier`); resetModel(model);
    // the lamp grille lies in front of the cowl everywhere (seen from ahead, 1 mm cells)
    const front = (id) => { const S = 0.001, map = new Map(), v = [0, 1, 2].map(() => new THREE.Vector3()); for (const q of ownMeshes(model.partById.get(id))) { const p = q.geometry.attributes.position, ix = q.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(q.matrixWorld); const [a, b, c] = v, d = (b.y - c.y) * (a.z - c.z) + (c.z - b.z) * (a.y - c.y); if (Math.abs(d) < 1e-13) continue;
      for (let I = Math.ceil(Math.min(a.z, b.z, c.z) / S); I <= Math.max(a.z, b.z, c.z) / S; I++) for (let J = Math.ceil(Math.min(a.y, b.y, c.y) / S); J <= Math.max(a.y, b.y, c.y) / S; J++) { const z = I * S, y = J * S, u = ((b.y - c.y) * (z - c.z) + (c.z - b.z) * (y - c.y)) / d, w = ((c.y - a.y) * (z - c.z) + (a.z - c.z) * (y - c.y)) / d; if (u < 0 || w < 0 || u + w > 1) continue; const x = u * a.x + w * b.x + (1 - u - w) * c.x, k = `${I},${J}`; if (!(map.get(k) > x)) map.set(k, x); } } } return map; };
    model.root.updateMatrixWorld(true); const cowl = front('headlight_cowl'); let through = 0; for (const [k, x] of front('cowl_grille')) if (cowl.get(k) > x) through++;
    ok(!through, `${bike}: the cowl does not show through the lamp grille (${through} mm²)`);
  }
  // ── paint: a race number lands whole on painted surface, and patterns survive the distant ride batches on phones ──
  const wear = (custom, what) => {
    const c = norm({ custom }).custom, zones = zonesOf(bike), job = applyPaintwork(model, c, zones), spot = c.n && numberSpot(model, zones); model.root.updateMatrixWorld(true);
    const shown = []; model.root.traverse((q) => { if (q.isMesh && q.material.name?.startsWith('custom-')) shown.push(q.material); });
    ok(shown.some((m) => m.customProgramCacheKey() === 'tg-paintwork-v1'), `${bike} ${what}: something is drawn`);
    ok(shown.filter((m) => m.customProgramCacheKey() === 'tg-paintwork-v1').every((m) => finishUniforms(m) === undefined && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile), `${bike} ${what}: patterned paint is not taken for a plain finish`);
    if (spot) for (const side of [1, -1]) {
      let n = 0, hit = 0; const over = new Set(); for (const [k, h] of surf(drawn().filter(([, q]) => q.material.visible), side)) { const [I, J] = k.split(',').map(Number); if (Math.hypot(I * 0.004 - spot.x, J * 0.004 - spot.y) > spot.r) continue; n++; if (h.m.name?.startsWith('custom-') || h.m.map && h.m.transparent) hit++; else over.add(h.id); }
      ok(n > 50 && hit / n > 0.97, `${bike} ${what}: the number is whole on the ${side > 0 ? 'right' : 'left'} (${(hit / n * 100).toFixed(0)}%${over.size ? `, ${[...over]}` : ''})`);
    }
    job.undo();
  };
  wear({ n: '46' }, 'number on factory paint'); wear({ t: { c: 'c4161c', f: 0 }, p: { c: 'c4161c', f: 0 }, g: { id: 'blocks', c: 'f4f3ee' }, n: '7' }, 'blocks and number');
  { // a new body colour lands on the panels people see, and leaves trim and badges alone
    const zones = zonesOf(bike), c = norm({ custom: { t: { c: 'c4161c', f: 0 }, p: { c: 'c4161c', f: 0 }, g: { id: 'blocks', c: 'f4f3ee' } } }).custom, stockMat = new Map(); for (const [, q] of drawn()) stockMat.set(q, q.material);
    const job = applyPaintwork(model, c, zones); for (const [q, m] of stockMat) for (const z of ['t', 'p']) for (const hex of zones[z]?.trim || []) if (m.color?.getHexString(THREE.SRGBColorSpace) === hex && zones[z].ids.test(q.userData.partId ?? q.parent?.userData.partId ?? '')) ok(q.material === m, `${bike}: trim ${hex} keeps its colour`);
    job.undo();
  }
  resetModel(model); ok(print() === before, `${bike}: the ready builds go back to stock`);

  // ── figures ──
  const base = buildStats(norm({}), specs, model.geometry), rat = buildStats(norm(presets.find((p) => p.id === 'adventure').cfg), specs, model.geometry);
  ok(base.kg.delta === 0 && base.kg.total === base.kg.base, `${bike}: the stock bike weighs its published weight`);
  ok(rat.kg.delta > 0 && rat.kg.items.every((i) => Number.isFinite(i.kg)), `${bike}: luggage adds weight (${rat.kg.delta} kg)`);
  ok(rat.power.hp === base.power.hp, `${bike}: no invented horsepower`);

  // ── the controller: undo, redo, ride weight, linked parts ──
  const sound = { bikeId: bike, setExhaust() {}, setIntake() {} };
  const app = { model, specs, sound, state: { bikeId: bike, colorIndex: 0 }, onModelChange() {} };
  const ctl = createConfigurator(app, { url: false }), c0 = ctl.encode();
  ctl.setConfig({ custom: { t: { c: 'c4161c', f: 2 } } }); const c1 = ctl.encode();
  const lug = o.accessories.find((g) => g.id === 'luggage').choices.find((c) => c.id === 'panniers'); ctl.setConfig({ acc: { luggage: lug.id } }); const c2 = ctl.encode();
  ok(c0 !== c1 && c1 !== c2 && ctl.canUndo() && !ctl.canRedo(), `${bike}: changes are recorded`);
  const mass = (geo) => chassisParams(specs, geo).bikeMass ?? chassisParams(specs, geo).mass ?? chassisParams(specs, geo).m;
  ok(Math.abs(mass(model.geometry) - mass({ ...model.geometry, buildKg: 0 }) - lug.kg) < 1e-6, `${bike}: Ride carries the extra ${lug.kg} kg`);
  ctl.undo(); ok(ctl.encode() === c1, `${bike}: undo`); ctl.undo(); ok(ctl.encode() === c0 && !ctl.canUndo(), `${bike}: undo to the start`);
  ctl.redo(); ctl.redo(); ok(ctl.encode() === c2 && !ctl.canRedo(), `${bike}: redo`);
  ctl.reset(); ok(isStock(ctl.config) && !model.geometry.buildKg, `${bike}: reset`);
  // the part picked last wins over the one it cannot live with
  for (const g of o.accessories) for (const c of g.choices) for (const [other, ids] of Object.entries(c.clears || {})) {
    ctl.setConfig({ acc: { [g.id]: c.id } }); ok(ctl.config.acc[g.id] === c.id, `${bike}: ${g.id}:${c.id} fits`);
    ctl.setConfig({ acc: { [other]: ids[0] } }); ok(ctl.config.acc[other] === ids[0] && ctl.config.acc[g.id] !== c.id, `${bike}: ${other}:${ids[0]} takes the place of ${g.id}:${c.id}`);
    ctl.reset();
  }
  // named builds
  saveBuild(`test ${bike}`, norm(presets[2].cfg)); const saved = listBuilds().find((b) => b.name === `test ${bike}`);
  ok(saved && saved.cfg === codes[2], `${bike}: a saved build opens as it was`); deleteBuild(`test ${bike}`);
  ctl.dispose();
}
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
