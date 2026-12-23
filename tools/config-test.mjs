// Configurator unit tests (Node): option data, OEM part numbers vs the catalogues, URL encoding, parts lists,
// slot inference + apply/revert on the real bike models (headless: canvas/Path2D are stubbed).
//   node tools/config-test.mjs            (exit code 1 on failure)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

// ── minimal DOM stubs so bike modules (decals) and canvases build in Node ──
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create(Linear|Radial)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
const mem = new Map();
globalThis.localStorage ??= { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { fails++; console.log(`  FAIL ${msg}`); } };
const section = (s) => console.log(`\n── ${s}`);

const { SPECS } = await imp('src/data/specs.js');
await (await imp('src/config/shop.js')).loadShop();
const { buildOptions, stockConfig, resolveConfig, CONFIG_BIKES } = await imp('src/config/options.js');
const { encodeConfig, decodeConfig, normalizeConfig, saveBuild, listBuilds, deleteBuild, shareUrl, isStock } = await imp('src/config/state.js');
const { buildPartsList, schemeParts, partsListText } = await imp('src/config/parts-list.js');
const { loadCatalog, findByPartNo, CATALOG_BIKES } = await imp('src/data/catalog/index.js');
const { BIKE_DATA } = await imp('src/config/data/bikes.js');
const { exhaustVisualSpec } = await imp('src/core/aftermarket/visual.js');

section('option data (all bikes)');
for (const bike of CATALOG_BIKES) {
  const specs = SPECS[bike];
  const o = buildOptions(bike, specs);
  const cat = await loadCatalog(bike);
  ok(o.paint.length === specs.colors.length, `${bike}: paint options = specs.colors (${o.paint.length} vs ${specs.colors.length})`);
  ok(BIKE_DATA[bike].paintMap.length === specs.colors.length, `${bike}: paintMap covers every specs colour scheme`);
  for (const p of o.paint) if (p.oemScheme) ok(cat.schemes.some((s) => s.id === p.oemScheme), `${bike}: paint ${p.index} → catalogue scheme ${p.oemScheme} exists`);
  ok(o.rims.length >= 4, `${bike}: ≥4 rim finishes`);
  ok(o.tyres.length >= 4 && o.tyres[0].id === 'oem', `${bike}: OEM + ≥3 tyre alternatives`);
  for (const t of o.tyres) for (const sz of [t.front, t.rear]) ok(/^(\d{2,3}\/\d{2,3}-\d{2}|\d\.\d{2}-\d{2})( \d{2}[A-Z])?$/.test(sz), `${bike}: tyre size "${sz}" is ISO/inch formatted`);
  const rimInch = (s) => +s.split('×')[0];
  for (const t of o.tyres) {
    ok(+t.front.split('-')[1].split(' ')[0] === rimInch(BIKE_DATA[bike].rims.front.size), `${bike}: ${t.id} front fits the ${BIKE_DATA[bike].rims.front.size} rim`);
    ok(+t.rear.split('-')[1].split(' ')[0] === rimInch(BIKE_DATA[bike].rims.rear.size), `${bike}: ${t.id} rear ${t.rear} fits the ${BIKE_DATA[bike].rims.rear.size} rim`);
  }
  ok(o.exhaust.length >= 8 && o.exhaust[0].kind === 'stock', `${bike}: exhaust list from exhausts.js (${o.exhaust.length})`);
  ok(o.intake.length >= 4, `${bike}: ≥4 intake options`);
  // every OEM part number we quote exists in the catalogue
  const D = BIKE_DATA[bike];
  const nums = [D.rims.front.partNo, D.rims.rear.partNo, D.tyres.oem.frontPartNo, D.tyres.oem.rearPartNo,
    ...D.stockExhaustParts.map((p) => p.partNo), ...D.stockIntakeParts.map((p) => p.partNo),
    ...Object.values(D.accessories).flat().flatMap((c) => (c.parts || []).map((p) => p.partNo))];
  for (const n of nums) ok(findByPartNo(cat, n).length > 0, `${bike}: OEM part ${n} is in the catalogue`);
  for (const g of o.accessories) for (const c of g.choices) ok(c.oem || (c.source && (c.generic ? !c.brand : c.brand)), `${bike}: aftermarket ${g.id}/${c.id} names brand + source, or says it is generic`);
}

section('visual spec derivation');
{
  const ex = (b, id) => buildOptions(b).exhaust.find((x) => x.id === id);
  const ak = exhaustVisualSpec(ex('xr650r', 'xr650r-akrapovic-ti-slipon'));
  ok(ak.canister.material === 'titanium' && ak.canister.shape === 'hex', `Akrapovič XR650R → titanium hex (${ak.canister.material}/${ak.canister.shape})`);
  const st = exhaustVisualSpec(ex('xr650r', 'xr650r-supertrapp-4in-universal'));
  ok(st.endCap.type === 'disc-stack' && st.endCap.discs === 8, `SuperTrapp → disc stack, 8 discs (${st.endCap.type}/${st.endCap.discs})`);
  const bg = exhaustVisualSpec(ex('xr650r', 'xr650r-biggun-evor-slipon'));
  ok(bg.canister.shape === 'oval' && bg.canister.material === 'alu-black', `Big Gun EVO R → black oval (${bg.canister.material}/${bg.canister.shape})`);
  const lv = exhaustVisualSpec(ex('xr650l', 'xr650l-leovince-x3evo'));
  ok(lv.endCap.type === 'carbon', `LeoVince X3 EVO → carbon end cap (${lv.endCap.type})`);
  const v = exhaustVisualSpec(ex('dr650se', 'dr650-akrapovic-style-virtual'));
  ok(v.virtual && v.badge.text === '' && v.badge.blank, `virtual Akrapovič-style option: blank engraved plate on the can, no text (${JSON.stringify(v.badge)})`);
  ok(!ak.badge.blank && ak.badge.text === 'AKRAPOVIC', `real option keeps its brand text badge (${ak.badge.text})`);
  {
    const { buildCanister } = await imp('src/core/aftermarket/exhaust.js');
    const names = (vis) => { const n = []; buildCanister(vis, { badgeSign: 1 }).traverse((o) => o.isMesh && n.push(o.name)); return n; };
    const nv = names(v), na = names(ak);
    ok(nv.includes('badgePlate') && !nv.includes('badge'), `virtual can: blank plate mesh, no text badge (${nv.filter((x) => /badge/.test(x)).join(',')})`);
    ok(na.includes('badge') && !na.includes('badgePlate'), `real can: brand text badge (${na.filter((x) => /badge/.test(x)).join(',')})`);
  }
  const nx = exhaustVisualSpec(ex('nx650', 'nx650-akrapovic-style-virtual'), { bikeSilencers: 2 });
  ok(nx.silencers === 2, 'NX650 twin virtual → 2 silencers');
  ok(exhaustVisualSpec(ex('dr650se', 'dr650-fmf-q4-powerbomb')).header.bomb, 'FMF PowerBomb → bomb chamber');
}

section('tyres: alternatives vs the OEM fitment (tread / size)');
{
  const { tire } = await imp('src/core/primitives.js');
  const sig = (size, pat) => { const g = tire({ size: size.replace(/ ZR(\d\d).*/, '-$1').split(' ')[0], knobby: true, knobPattern: pat }).geometry; return `${g.attributes.position.count}`; };
  const look = (t) => `${t.knobPattern} ${t.front.split(' ')[0]}/${t.rear.split(' ')[0]}`; // load/speed index doesn't change the shape
  const lookalikes = [];
  for (const bike of CONFIG_BIKES) {
    const o = buildOptions(bike, SPECS[bike]);
    const oem = o.tyres[0];
    for (const t of o.tyres.slice(1)) {
      const same = look(t) === look(oem);
      if (bike === 'xr650r') ok(!same, `${bike}: tyre ${t.id} differs from OEM in tread or size (${look(t)} vs ${look(oem)})`);
      else if (same) lookalikes.push(`${bike}/${t.id}`);
      if (t.knobPattern !== oem.knobPattern && !t.wall) ok(sig(t.rear, t.knobPattern) !== sig(oem.rear, oem.knobPattern), `${bike}: tyre ${t.id} tread geometry differs from OEM`);
    }
  }
  if (lookalikes.length) console.log(`  note: same tread + size as the OEM fitment (looks identical): ${lookalikes.join(', ')}`);
  const soft = tire({ size: '110/100-18', knobby: true, knobPattern: 'mx-soft' }), mx = tire({ size: '110/100-18', knobby: true, knobPattern: 'mx' });
  const knobH = (m) => { const p = m.geometry.attributes.position; let rmax = 0; for (let i = 0; i < p.count; i++) rmax = Math.max(rmax, Math.hypot(p.getX(i), p.getY(i))); return rmax; };
  ok(Math.abs(knobH(soft) - knobH(mx)) < 0.002, `mx-soft keeps the real outside diameter (${(knobH(soft) * 2000).toFixed(0)} vs ${(knobH(mx) * 2000).toFixed(0)} mm)`);
  ok(soft.geometry.attributes.position.count < mx.geometry.attributes.position.count * 0.95, `mx-soft is more open (fewer knobs): ${soft.geometry.attributes.position.count} vs ${mx.geometry.attributes.position.count} verts`);
}

section('URL encoding');
{
  let n = 0;
  for (const bike of CONFIG_BIKES) {
    const o = buildOptions(bike, SPECS[bike]);
    for (let k = 0; k < 40; k++) {
      const pick = (l) => l[(k * 7 + l.length * 3 + n) % l.length].id;
      const cfg = normalizeConfig({ bike, paint: k % o.paint.length, rims: pick(o.rims), tyres: pick(o.tyres), exhaust: pick(o.exhaust), intake: pick(o.intake),
        discs: 4 + (k % 9), acc: Object.fromEntries(o.accessories.map((g) => [g.id, g.choices[(k + n) % g.choices.length].id])) }, SPECS[bike]);
      const code = encodeConfig(cfg);
      const back = decodeConfig(code);
      ok(JSON.stringify(back) === JSON.stringify(cfg), `${bike} round-trip ${code}`);
      // seven fields and one character per part group (20 of them since the custom shop; 5 before)
      ok(code.length <= 44 && /^[0-9a-z.]+$/.test(code), `compact url-safe code (${code})`);
      n++;
    }
  }
  ok(decodeConfig('garbage') === null && decodeConfig('2.0.0.0.0.0.0.0') === null && decodeConfig('1.z.0.0.0.0.0.0') === null, 'invalid codes → null');
  const clamped = decodeConfig('1.3.zz.zz.zz.zz.zz.zzzzz');
  ok(clamped && clamped.bike === 'dr650se' && clamped.paint === 0 && clamped.exhaust === 'dr650se-stock', 'out-of-range fields fall back to stock');
  ok(isStock(stockConfig('xt600')) && !isStock({ ...stockConfig('xt600'), rims: 'black' }), 'isStock()');
  const s = saveBuild('Test build', { ...stockConfig('nx650'), exhaust: 'nx650-arrow-paris-dakar' });
  ok(listBuilds()[0].name === 'Test build' && decodeConfig(s.cfg).exhaust === 'nx650-arrow-paris-dakar', 'saved build round-trip (localStorage)');
  deleteBuild('Test build'); ok(!listBuilds().some((b) => b.name === 'Test build'), 'delete build');
  const u = new URL(shareUrl({ ...stockConfig('dr650se'), paint: 4 }, 'http://x/?bike=xr650r&view=side&shot=1'));
  ok(u.searchParams.get('bike') === 'dr650se' && u.searchParams.get('color') === '4' && u.searchParams.get('view') === 'side' && !u.searchParams.has('shot') && decodeConfig(u.searchParams.get('cfg')), 'share URL keeps view, sets bike/color/cfg');
}

section('parts lists');
{
  const cat = await loadCatalog('xt600');
  const sp = schemeParts(cat, '1988_eu_white_firered');
  ok(sp.items.some((i) => i.partNo === '2KF-21110-00-FH'), 'XT600 white/red scheme lists FRAME COMP. 2KF-21110-00-FH (Fire Red)');
  ok(sp.items.every((i) => i.colourCode), 'scheme items all carry a colour code');
  const dr = schemeParts(await loadCatalog('dr650se'), '2021_e24_black_019');
  ok(dr.items.some((i) => i.partNo === '49100-32E60-019'), 'DR650SE 2021 black scheme lists TANK ASSY 49100-32E60-019');
  const xr = schemeParts(await loadCatalog('xr650r'), '2000_2007_all_fighting_red');
  ok(xr.items.some((i) => /R-134/.test(i.colour) && /Fighting Red/.test(i.colour)), 'XR650R scheme items named "R-134 Fighting Red"');
  const nx = schemeParts(await loadCatalog('nx650'), '1991_m_eu_white_blue');
  ok(nx.items.length >= 20, `NX650 1991 scheme: ${nx.items.length} colour parts`);
  for (const bike of CATALOG_BIKES) {
    const o = buildOptions(bike, SPECS[bike]);
    const cfg = normalizeConfig({ ...stockConfig(bike), exhaust: o.exhaust[4].id, rims: 'gold', tyres: 'ds5050', intake: o.intake[3].id, acc: { handguards: o.accessories[0].choices.at(-1).id } }, SPECS[bike]);
    const pl = await buildPartsList(cfg, { specs: SPECS[bike] });
    const lines = pl.sections.flatMap((s) => s.lines);
    ok(pl.sections.length === 5 && lines.length >= 7, `${bike}: parts list has 5 sections, ${lines.length} lines`);
    ok(lines.some((l) => l.kind === 'aftermarket' && /D606/.test(l.name)), `${bike}: aftermarket tyre in list`);
    ok(partsListText(pl).includes('## Exhaust'), `${bike}: text export`);
    const stock = await buildPartsList(stockConfig(bike, { colorIndex: 0 }), { specs: SPECS[bike] });
    ok(stock.sections.find((s) => s.id === 'exhaust').lines.every((l) => l.kind === 'oem'), `${bike}: stock exhaust = OEM part numbers`);
  }
}

section('slots on real bike models (Node build)');
{
  const THREE = await import('three');
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
  const { resolveSlots, applyConfig, resetModel } = await imp('src/config/slots.js');
  for (const bike of CATALOG_BIKES) {
    const mod = await imp(`src/bikes/${bike}.js`);
    const m = (mod.default || mod).build({ THREE, specs: SPECS[bike], colorIndex: 0 });
    const nParts0 = m.parts.length;
    const visible0 = m.parts.filter((p) => p.object.visible).length;
    const slots = resolveSlots(m);
    ok(slots.exhaust && slots.exhaust.cans.length === (bike === 'nx650' ? 2 : 1), `${bike}: exhaust slot with ${slots.exhaust?.cans.length} can(s)`);
    ok(slots.exhaust.headerPaths.length >= 1, `${bike}: stock header routing found (${slots.exhaust.headerPaths.length} paths)`);
    const c0 = slots.exhaust.cans[0];
    ok(c0.headerExit.dir.x < -0.5 && c0.canMount.length > 0.3 && c0.canMount.length < 0.8, `${bike}: can axis points rearwards, length ${c0.canMount.length.toFixed(2)} m`);
    ok(slots.rims?.frontPartIds?.length && slots.rims?.rearPartIds?.length, `${bike}: rim parts ${slots.rims.frontPartIds}/${slots.rims.rearPartIds}`);
    ok(slots.tyres?.frontTyrePartId && slots.tyres?.rearTyrePartId, `${bike}: tyre parts ${slots.tyres.frontTyrePartId}/${slots.tyres.rearTyrePartId}`);
    ok(slots.accessories?.grips?.left !== undefined || slots.accessories?.handguards?.grips?.left, `${bike}: grips found`);
    const o = buildOptions(bike, SPECS[bike]);
    let errs = 0;
    for (const ex of o.exhaust) {
      try {
        const cfg = normalizeConfig({ ...stockConfig(bike), exhaust: ex.id }, SPECS[bike]);
        const r = applyConfig(m, slots, resolveConfig(cfg, SPECS[bike]));
        const kind = ex.visual.kind;
        if (kind === 'slipon' || kind === 'full') ok(r.runtime.some((id) => id.startsWith('am_exhaust_can')) && r.hidden.length > 0, `${bike}/${ex.id}: aftermarket can built, stock hidden`);
        if (kind === 'stock') ok(r.runtime.length === 0 && r.hidden.length === 0, `${bike}/${ex.id}: stock = no changes`);
      } catch (e) { errs++; console.log(`  ! ${bike}/${ex.id}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); }
    }
    ok(errs === 0, `${bike}: every exhaust option applies without error`);
    // everything at once
    const all = normalizeConfig({ bike, paint: 0, rims: 'black', tyres: 'mx', exhaust: o.exhaust.find((x) => x.visual.kind === 'full')?.id || o.exhaust[4].id,
      acc: Object.fromEntries(o.accessories.map((g) => [g.id, g.choices.find((c) => c.visual && c.visual !== 'none')?.id || g.choices[0].id])) }, SPECS[bike]);
    let r;
    try { r = applyConfig(m, slots, resolveConfig(all, SPECS[bike])); } catch (e) { console.log(e); }
    ok(r && r.runtime.length >= 3, `${bike}: full build → ${r?.runtime.join(', ')}${r?.notes.length ? ` (notes: ${r.notes.join(' / ')})` : ''}`);
    const tyreMesh = []; m.partById.get(slots.tyres.frontTyrePartId).object.traverse((x) => { if (x.name === 'cfg_tyre' || (x.isMesh && x.geometry?.userData)) tyreMesh.push(x); });
    ok(tyreMesh.length > 0, `${bike}: tyre regenerated`);
    resetModel(m);
    ok(m.parts.length === nParts0 && m.parts.filter((p) => p.object.visible).length === visible0, `${bike}: reset restores parts (${m.parts.length}/${nParts0})`);
    let hiddenWraps = 0; m.root.traverse((x) => { if (/^__cfg/.test(x.name)) hiddenWraps++; });
    ok(hiddenWraps === 0, `${bike}: no configurator wrappers left after reset`);
  }
}

section('Tomos workshops (no dealer JSON)');
ok(CONFIG_BIKES.join() === 'xr650r,xr650l,xt600,dr650se,nx650,tomos_apn6,tomos_a35,sm610,sx125,vit401g1,fz6,vit401g2,f900xr', 'v1 index order: new bikes are only ever appended');
{
  const legacy = [
    ['1.0.0.0.0.0.0.00000', 'xr650r'],
    ['1.1.0.0.0.0.0.00000', 'xr650l'],
    ['1.2.0.0.0.0.0.00000', 'xt600'],
    ['1.3.0.0.0.0.0.00000', 'dr650se'],
    ['1.4.0.0.0.0.0.00000', 'nx650'],
    ['1.5.0.0.0.0.0.00000', 'tomos_apn6'],
    ['1.6.0.0.0.0.0.00000', 'tomos_a35'],
    ['1.7.0.0.0.0.0.00000', 'sm610'],
    ['1.8.0.0.0.0.0.00000', 'sx125'],
    ['1.3.0.2.1.b.0.01000.c', 'dr650se'],
  ];
  for (const [code, bike] of legacy) {
    const d = decodeConfig(code);
    ok(d?.bike === bike, `legacy share code ${code} still decodes to ${bike}`);
  }
}
const tomos = [
  { bike: 'tomos_apn6', tyre: '2.50-18', exhausts: 7, oem: '217.748,222.651,217.655', elbow: .407, shell: -.143, end: -.30 },
  { bike: 'tomos_a35', tyre: '2.25-16', exhausts: 11, oem: '227571', elbow: .424, shell: -.152, end: -.26 },
];
for (const { bike, tyre, exhausts, oem, elbow, shell, end } of tomos) {
  const { createConfigurator, configuredExhaustOutlet } = await imp('src/config/index.js');
  const specs = SPECS[bike];
  const model = (await imp(`src/bikes/${bike}.js`)).default.build({ specs });
  const sound = { bikeId: bike, setExhaust(id) { this.exhaustId = id; }, setIntake(id) { this.intakeId = id; } };
  let changed;
  const app = { model, specs, sound, onModelChange(cb) { changed = cb; } };
  const ctl = createConfigurator(app, { url: false });
  const o = ctl.options;
  ok(o.paint.length === 1 && o.paint[0].label === specs.colors[0].name, bike + ' finish');
  // The factory tyre stays first. The custom shop adds white-wall and other tread choices in the same size,
  // each either sourced or labelled as a tread preview.
  ok(o.tyres[0].front === tyre && o.tyres[0].rear === tyre, bike + ' factory tube tyres first');
  ok(o.tyres.slice(1).every(t => t.source || /tread preview/i.test(t.label + (t.desc || '') + (t.note || ''))), bike + ' other tyres sourced or marked as preview');
  ok(o.exhaust.length === exhausts && o.intake.length === 2, 'two-stroke network options');
  const stock = await buildPartsList(ctl.config, { specs });
  const numbers = stock.sections.flatMap(s => s.lines).filter(l => l.kind === 'oem').map(l => l.partNo);
  ok(numbers.join() === oem && partsListText(stock).includes(tyre), 'only documented OEM numbers');
  const rim = model.partById.get('front_rim').object.children[0], original = rim.material;
  ctl.setConfig({ rims: 'paint-black', acc: { rack: 'removed' } });
  ok(rim.material !== original && model.partById.get('rear_rack').configHidden, 'rim paint and rack removal');
  if (bike === 'tomos_a35') ok(model.partById.get('pillion').configHidden, 'passenger pad follows carrier');
  for (const ex of o.exhaust) {
    ctl.setConfig({ exhaust: ex.id, intake: o.intake[1].id });
    const kind = ex.visual.kind, outlet = configuredExhaustOutlet(model);
    ok(sound.exhaustId === ex.id && sound.intakeId === o.intake[1].id, ex.id + ' reaches sound hub');
    ok(!!model.partById.get('silencer_baffle').configHidden === !!outlet, ex.id + ' baffle visibility');
    ok(model.partById.has('am_exhaust_can') === (kind === 'chamber'), ex.id + ' chamber visibility');
    if (kind === 'chamber') {
      ok(Math.abs(outlet.x - end) < 1e-6, 'tailpipe outlet at rear wheel');
      const mesh = model.partById.get('am_exhaust_can').object.children[0];
      const {normal, position} = mesh.geometry.attributes;
      // An open stinger starts on the inside wall. Check the outer belly instead.
      let outer = 0;
      const radius = i => Math.hypot(position.getY(i), position.getZ(i));
      for (let i = 1; i < position.count; i++) if (radius(i) > radius(outer)) outer = i;
      ok(normal.getY(outer)*position.getY(outer) + normal.getZ(outer)*position.getZ(outer) > 0, 'chamber faces out');
    }
    if (kind === 'straight') ok(outlet.x === elbow, 'open header outlet');
    if (kind === 'insert') ok(outlet.x === shell, 'shell outlet');
    const list = await buildPartsList(ctl.config, { specs });
    if (bike === 'tomos_a35') ok(!/APN|213\.280|211\.697|2\.50-18/.test(partsListText(list)), 'A35 parts only');
    ok(!/D606|undefined|Barkbusters/.test(partsListText(list)), ex.id + ' parts list');
  }
  const code = ctl.encode();
  ok(decodeConfig(new URL(ctl.shareUrl()).searchParams.get('cfg')).bike === bike, 'share URL');
  ctl.reset();
  ok(isStock(ctl.config) && rim.material === original && !model.parts.some(p => p.runtime || p.configHidden) && !configuredExhaustOutlet(model), bike + ' reset');
  ok(ctl.loadCode(code) && ctl.encode() === code, bike + ' reload code');
  const other = tomos.find(x => x.bike !== bike).bike;
  app.specs = SPECS[other];
  app.model = (await imp(`src/bikes/${other}.js`)).default.build({ specs: app.specs });
  sound.bikeId = other;
  changed();
  ok(ctl.config.bike === other && ctl.options.bike === other && sound.exhaustId === other + '-stock', bike + ' switches to ' + other);
  app.model = { id: 'unsupported' };
  changed();
  ok(!ctl.config && !ctl.options && !ctl.slots && !ctl.shareUrl() && !ctl.ab.A && !ctl.reset(), 'unsupported bike clears the workshop');
  app.model = model;
  app.specs = specs;
  sound.bikeId = bike;
  changed();
  ctl.dispose();
}

section('controller (createConfigurator) with a stub app');
{
  const THREE = await import('three');
  const { createConfigurator } = await imp('src/config/index.js');
  const mod = await imp('src/bikes/dr650se.js');
  const build = (ci) => (mod.default || mod).build({ THREE, specs: SPECS.dr650se, colorIndex: ci });
  const calls = [];
  const state = { bikeId: 'dr650se', colorIndex: 0 };
  let model = build(0);
  const sound = { bikeId: 'dr650se', setExhaust: (id, o) => calls.push(['ex', id, o?.knobs?.discs ?? null, !!o?.instant]), setIntake: (id) => calls.push(['in', id]) };
  const app = { state, get model() { return model; }, get specs() { return SPECS.dr650se; }, sound,
    switchBike: (id, { colorIndex }) => { state.colorIndex = colorIndex; model = build(colorIndex); } };
  const parts0 = model.parts.length;
  const ctl = createConfigurator(app, { url: false, pollMs: 50 });
  ok(ctl.config?.bike === 'dr650se' && isStock(ctl.config), 'controller starts at stock');
  ok(calls.some((c) => c[0] === 'ex' && c[1] === 'dr650se-stock'), 'sound gets the stock exhaust on init');
  const o = buildOptions('dr650se', SPECS.dr650se);
  const st = o.exhaust.find((x) => x.visual.endCap.type === 'disc-stack');
  ctl.setConfig({ exhaust: st.id });
  ok(model.parts.some((p) => p.id === 'am_exhaust_can'), 'setConfig(exhaust) builds the can on the live model');
  ok(calls.at(-2)?.[1] === st.id || calls.at(-1)?.[1] === st.id, 'setConfig(exhaust) calls sound.setExhaust');
  ctl.setConfig({ discs: st.visual.endCap.discsMax });
  ok(calls.some((c) => c[0] === 'ex' && c[2] === st.visual.endCap.discsMax), 'disc knob forwarded to the sound');
  ctl.setAB('B', 'dr650-gpr');
  const before = ctl.config.exhaust;
  ctl.toggleAB();
  ok(ctl.config.exhaust === 'dr650-gpr' && calls.at(-2)?.[3] === true, 'A/B toggle swaps to B instantly');
  ctl.toggleAB();
  ok(ctl.config.exhaust === before, 'A/B toggle back to A');
  ctl.setConfig({ intake: o.intake[1].id });
  ok(calls.at(-1)?.[0] === 'in' && calls.at(-1)?.[1] === o.intake[1].id, 'intake forwarded to the sound');
  const m0 = model;
  ctl.setConfig({ paint: 2 });
  ok(model !== m0 && state.colorIndex === 2, 'paint change rebuilds via switchBike');
  ok(model.parts.some((p) => p.id === 'am_exhaust_can'), 'exhaust re-applied to the rebuilt model');
  ok(ctl.config.paint === 2 && ctl.config.exhaust === before, 'rest of the build survives a paint rebuild');
  const code = ctl.encode();
  ok(decodeConfig(code)?.exhaust === before && decodeConfig(code)?.paint === 2, `encode round-trip (${code})`);
  ctl.reset();
  ok(isStock(ctl.config) && ctl.config.paint === 2, 'reset → stock (keeps the colour scheme)');
  ok(model.parts.length === model.parts.filter((p) => !p.runtime).length, 'reset removes every runtime part');
  ok(ctl.loadCode(code) && ctl.config.exhaust === before, 'loadCode applies a saved build');

  // adopts the sound hub's remembered exhaust when the configurator has not been touched
  {
    let m2 = build(0);
    const s2 = { bikeId: 'dr650se', exhaustId: 'dr650-gpr', intakeId: null, setExhaust(id) { this.exhaustId = id; }, setIntake(id) { this.intakeId = id; } };
    const app2 = { state: { bikeId: 'dr650se', colorIndex: 0 }, get model() { return m2; }, get specs() { return SPECS.dr650se; }, sound: s2, switchBike() {} };
    const c2 = createConfigurator(app2, { url: false, pollMs: 50 });
    ok(c2.config.exhaust === 'dr650-gpr' && m2.parts.some((p) => p.id === 'am_exhaust_can'), 'adopts the sound hub exhaust (and shows it in 3D)');
    c2.dispose();
  }
  ctl.dispose();
  ok(model.parts.length === parts0, `dispose restores the model (${model.parts.length}/${parts0})`);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
