#!/usr/bin/env node
// Render bikes from the same camera as a reference photo and write comparison sheets.
//
//   node tools/visual/match.mjs all                      # every matched view of every bike
//   node tools/visual/match.mjs xr650r fz6/right         # one bike, or one view
//   node tools/visual/match.mjs xr650r/right --region 0.3,0.4,0.7,0.8   # zoom (fractions of the photo), full detail
//   node tools/visual/match.mjs xr650r/right --fit       # solve the camera from the tyre boxes in the ref JSON and save it
//   node tools/visual/match.mjs xr650r --orbit           # 10 standard views on white, no photo needed
//   options: --out build/visual/match  --w 1000 (width of one panel)  --bg studio|white  --labels (part-id map)
//            --grid (100 mm grid on photo and render, plane z = --z 0, --step 0.1)
//            --tweak "front_rim:double;seat:remove;muffler:shift:0,0.05,0" (try a change without editing the bike; also flip, rewind, color:#hex)
//            --where mirror_left,mirror_right  print where those parts sit on the render's grid (metres), so nobody reads it by eye
//            --color N (override the colour in the ref)  --query "cfg=..." (extra app parameters)
//
//   node tools/visual/match.mjs --selftest               # does a known move show up with the right size and direction?
//
// Output per view: <name>.jpg = render | photo / blend | edges (red = model only, cyan = photo only),
// <name>.render.png, <name>.photo.png, and matches.json with silhouette numbers and the part ids in view.
// One Chrome for the whole run. Ref format and how to add a photo: research/VISUAL-QA.md.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadRefs, saveRef, photoDataUrl, photoSize, decode, session, writeDataUrl, refPhoto } from './lib.mjs';
import { solve } from './camera.mjs';

const args = process.argv.slice(2), sel = [], o = { out: 'build/visual/match', w: 1000, bg: 'white' };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith('--')) sel.push(a);
  else if (['fit', 'fitonly', 'regeo', 'orbit', 'labels', 'nosheet', 'grid', 'selftest'].includes(a.slice(2))) o[a.slice(2)] = true;
  else o[a.slice(2)] = args[++i];
}
if (o.selftest) sel.push('vit401g1/right', 'vit401g1/left');
if (!sel.length) { console.error(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 21).join('\n')); process.exit(2); }
const out = path.resolve(ROOT, o.out), region = o.region ? o.region.split(',').map(Number) : null;
const ORBIT = { right: [0, 4], 'right-front': [38, 12], front: [90, 6], 'left-front': [142, 12], left: [180, 4], 'left-rear': [218, 14], rear: [270, 8], 'right-rear': [322, 14], top: [0, 86], cockpit: [270, 48] };

const tweak = o.tweak ? o.tweak.split(';').map((t) => { const [part, op, v] = t.split(':'); return { part, op, value: v?.includes(',') ? v.split(',').map(Number) : v }; }) : null;
const refs = o.orbit ? [] : loadRefs(sel);
const bikes = o.orbit ? sel.map((b) => ({ bike: b, color: +(o.color || 0) })) : [...new Map(refs.map((r) => [`${r.bike}:${o.color ?? r.color ?? 0}`, { bike: r.bike, color: +(o.color ?? r.color ?? 0) }])).values()];
if (!bikes.length) { console.error('no matching refs'); process.exit(2); }
const results = {}, bikeGeo = {}, where = o.where ? o.where.split(',') : [];
if (o.fit || refs.some((r) => !r.camera)) { // solve first, with Chrome closed: the solver is CPU only
  const gf = path.join(ROOT, 'build/visual/geometry.json'); // wheel and steering numbers; --regeo after changing those
  if (!o.regeo) try { Object.assign(bikeGeo, JSON.parse(fs.readFileSync(gf, 'utf8'))); } catch { /* first run */ }
  const need = [...new Set(refs.map((r) => r.bike))].filter((id) => !bikeGeo[id]);
  const g = need.length ? await session() : { close() {} };
  try { for (const id of need) { const p = await g.open(id); bikeGeo[id] = await p.evaluate(() => window.__vq.geometry()); await p.close(); } } finally { await g.close(); }
  fs.mkdirSync(path.dirname(gf), { recursive: true }); fs.writeFileSync(gf, JSON.stringify(bikeGeo));
  for (const ref of refs) {
    const file = refPhoto(ref);
    if (!file || !ref.fit || !(o.fit || !ref.camera)) continue;
    const size = photoSize(file);
    const r = solve(ref.fit, bikeGeo[ref.bike], size.w, size.h, ref.fit.edges === false ? null : decode(file, { gray: true }));
    ref.camera = r.camera; ref.steer = r.steer; ref.residual = { boxes: r.boxes, edge: r.edge };
    saveRef(ref);
    console.log(`${ref.bike}/${ref.name} fit`, JSON.stringify(r));
  }
}
if (o.fitonly) process.exit(0);
const s = await session();
let bad = 0;
try {
  if (o.selftest) { // both sides, because x runs the other way in a left photo
    const page = await s.open(refs[0].bike), w = 1000, h = 700, move = [0.085, 0.02, 0];
    await page.setViewport({ width: w, height: h });
    for (const ref of refs) {
      const part = `mirror_${ref.name}`; // the near mirror: nothing in front of it. It is 0.3 m nearer than the grid plane, so it reads up to 10% large
      const shot = (tw) => page.evaluate((q) => window.__vq.view(q).then((r) => r.parts), { cam: ref.camera, w, h, tweak: tw });
      const [a, b] = [await shot(null), await shot([{ part, op: 'shift', value: move }])].map((l) => l.find((p) => p.id === part)?.mid);
      const d = a && b ? [b[0] - a[0], b[1] - a[1]] : [NaN, NaN], ok = Math.abs(d[0] - move[0]) < 0.015 && Math.abs(d[1] - move[1]) < 0.015;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${ref.name}: ${part} moved ${move.slice(0, 2)} m forward,up; the grid says ${d.map((n) => n.toFixed(3))}`);
      if (!ok) bad++;
    }
    await page.close();
    bikes.length = 0;
  }
  for (const b of bikes) {
    const page = await s.open(b.bike, { color: b.color, query: o.query || '' });
    if (o.orbit) {
      for (const [name, [yaw, pitch]] of Object.entries(ORBIT)) {
        const w = +o.w, h = Math.round(w * 0.72), cam = { yaw, pitch, roll: 0, dist: 7, fov: 17, target: [0.68, 0.58, 0] };
        await page.setViewport({ width: w, height: h });
        const r = await page.evaluate((q) => window.__vq.view(q), { cam, w, h, bg: o.bg, tweak, labels: !!o.labels, region: region || undefined });
        writeDataUrl(path.join(out, b.bike, `orbit-${name}.png`), r.render);
        if (r.idmap) writeDataUrl(path.join(out, b.bike, `orbit-${name}.ids.png`), r.idmap);
      }
    }
    const mine = refs.filter((r) => r.bike === b.bike && +(o.color ?? r.color ?? 0) === b.color);
    for (const ref of mine) {
      const file = refPhoto(ref);
      if (!file) { console.log(`${ref.bike}/${ref.name}: photo missing (${ref.photo}); see "source" in the ref`); bad++; continue; }
      const size = photoSize(file);
      if (!ref.camera) { console.log(`${ref.bike}/${ref.name}: no camera and no "fit" block`); bad++; continue; }
      const rg = region || ref.region || [0, 0, 1, 1];
      const w = +o.w, h = Math.round(w * (rg[3] - rg[1]) * size.h / ((rg[2] - rg[0]) * size.w));
      await page.setViewport({ width: w, height: h });
      const base0 = { cam: ref.camera, steer: ref.steer || 0, w, h, region: rg, photo: photoDataUrl(file, w, h, rg), bg: o.bg, plain: ref.plain || 0 };
      // a tried change is only worth listing if it brings the outline closer to the photo: show the number without it as well
      const before = tweak && ref.plain ? await page.evaluate((q) => window.__vq.view(q).then((r) => r.metrics.silhouetteIoU), base0) : null;
      const r = await page.evaluate((q) => window.__vq.view(q), { ...base0, tweak, labels: !!o.labels, label: `${ref.bike}/${ref.name}${ref.approx ? "  (approximate camera)" : ""}`, grid: o.grid ? { z: +(o.z || 0), step: +(o.step || 0.1) } : null });
      if (before !== null) r.metrics.untouchedIoU = before;
      const tag = ref.name + (o.tag ? `+${o.tag}` : tweak ? '+tweak' : '') + (region ? `@${region.join('_')}` : ''), base = path.join(out, ref.bike, tag);
      if (!o.nosheet) writeDataUrl(`${base}.jpg`, r.sheet);
      writeDataUrl(`${base}.render.png`, r.render); writeDataUrl(`${base}.photo.png`, r.photo);
      if (r.idmap) writeDataUrl(`${base}.ids.png`, r.idmap);
      if (r.grid) writeDataUrl(`${base}.grid.jpg`, r.grid);
      results[`${ref.bike}/${tag}`] = { ...r.metrics, parts: r.parts.slice(0, 120) };
      console.log(`${ref.bike}/${tag}`, JSON.stringify(r.metrics), path.relative(ROOT, base) + '.jpg');
      for (const id of where) { const p = r.parts.find((q) => q.id === id); console.log(`  ${id}: ${p?.at ? `x ${p.at[0]}..${p.at[2]}  y ${p.at[1]}..${p.at[3]}  centre (${p.mid})` : p ? 'no side view' : 'not in view'}`); }
    }
    for (const e of new Set(page.errors)) { console.log(`[${b.bike}] page error: ${e}`); bad++; }
    await page.close();
  }
} finally { await s.close(); }
if (o.selftest) process.exit(bad ? 1 : 0);
const mf = path.join(out, 'matches.json');
fs.mkdirSync(out, { recursive: true });
let old = {}; try { old = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch { /* first run */ }
fs.writeFileSync(mf, JSON.stringify({ ...old, ...results }));
process.exit(bad ? 1 : 0);
