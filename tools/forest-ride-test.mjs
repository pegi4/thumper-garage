// The forest road without a browser: the ground the physics rides on, the player's ride, a fall and the restart, the
// timed run, the weather sound and the Slovenian text. The picture and the real sound: tools/forest-browser-test.mjs.
//   npm run worker:test -- tools/forest-ride-test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { EngineSim } from '../src/sim/engine-sim.js';
import { RideInput } from '../src/sim/input.js';
import { specsFor } from '../src/data/specs.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';
import * as THREE from 'three';
import { ownMaterials } from '../src/core/shared-materials.js';
import { Ground } from '../src/forest/ground.js';
import { HelmetView } from '../src/forest/camera.js';
import { Road, rng } from '../src/forest/path.js';
import { ForestTrack } from '../src/forest/track.js';
import { FOREST_BIKES } from '../src/forest/bikes.js';
import { AWAY, ForestRider } from '../src/forest/rider.js';
import { bestKey, COUNTDOWN, loadBest, LoopRun, PENALTY, SPLITS } from '../src/forest/run.js';
import { mix } from '../src/forest/weather-sound.js';
import { sameScene, SETTINGS, stageFor } from '../src/forest/settings.js';
import base from '../src/ui/lang-sl.js';
import pack from '../src/forest/lang-sl.js';

const read = (p) => readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8');
const road = new Road();
// a wood about as dense as the drawn one; the drawn trunks need the browser
const wood = () => { const R = rng(4), out = []; for (let s = 0; s < road.length; s += 2.2) out.push({ s, d: (R() < 0.5 ? -1 : 1) * (road.half + 1.6 + R() * 12) }); return out; };
function bike(id = 'xr650r', help = 'full') {
  const specs = specsFor(id), engine = new EngineSim(specs, { seed: 3 }), r = new ForestRider({ road, trunks: wood(), geometry: buildPlaceholder({ id, specs }).geometry, specs, engine });
  r.help = help; engine.start(); for (let i = 0; i < 240 && !engine.running; i++) engine.step(1 / 60, {}); return r;
}
/** Ride with held keys; restarts like the game does. */
function ride(r, seconds, keys, each) {
  const input = new RideInput(null); let falls = 0;
  for (let i = 0; i < seconds * 60; i++) { input.down = new Set(keys(i / 60, r.out)); r.step(1 / 60, input.update(1 / 60, { speed: r.out.speed })); each?.(i / 60, r.out); if (r.lost) { falls++; r.reset(r.safe - 4, { speed: 6 }); } }
  return falls;
}

test('the ground under the wheels is the drawn road', () => {
  const T = new ForestTrack(road), names = new Set(); let off = 0, step = 0, up = 0, water = 0, all = 0;
  for (let s = 3; s < road.length; s += 7.3) for (const d of [-9, -2.9, -1, 0, 0.8, 2, 3.4, 6]) {
    const p = T.pose(s, d); T.seek(s); const q = T.find(p.x, p.z); off = Math.max(off, Math.abs(q.d - d), Math.abs(q.s - s));
    const y = T.height(p.x, p.z); up = Math.max(up, Math.abs(y - road.ground(s, d))); step = Math.max(step, Math.abs(T.height(p.x + 0.05, p.z) - y));
    const n = T.surface(p.x, p.z); names.add(n); if (Math.abs(d) < road.half) { all++; if (n === 'puddle') water++; assert.ok(n === 'wet' || n === 'puddle'); } else if (Math.abs(d) > road.half + 0.1) assert.ok(n === 'verge' || n === 'litter');
  }
  assert.ok(off < 0.002, `find() misses by ${off}`); assert.ok(up < 0.07, `bumps of ${up} m`); assert.ok(step < 0.06, `a step of ${step} m`);
  assert.equal(names.size, 4); assert.ok(water / all > 0.03 && water / all < 0.35, `${water / all} of the tarmac is water`);
  for (const n of names) assert.ok(T.surfaces[n].mu > 0.4 && T.surfaces[n].mu < 0.8);
  // a point far from the last one is still found
  const p = T.pose(1800, 1); T.seek(null, p.x, p.z); assert.ok(Math.abs(T.find(p.x, p.z).s - 1800) < 0.01);
});

for (const [id, low, high] of [['xr650r', 60, 130], ['tomos_apn6', 35, 70]]) test(`${id}: somebody who only holds W gets round the loop`, () => {
  const r = bike(id); let far = 0, way = 0, top = 0, last = r.out.s, steps = 0, box = r.out.gear, bent = 0;
  const falls = ride(r, 180, () => ['KeyW'], (t, o) => { far = Math.max(far, Math.abs(o.d)); top = Math.max(top, o.kmh); way += ((o.s - last + road.length * 1.5) % road.length) - road.length / 2; last = o.s; if (o.gear !== box) { steps++; box = o.gear; } bent = Math.max(bent, Math.abs(o.lean)); });
  assert.equal(falls, 0); assert.ok(far < road.half, `${far} m from the middle`); assert.ok(way / 180 * 3.6 > low * 0.75, `${(way / 50).toFixed(0)} km/h on average`); assert.ok(top > low && top < high, `${top} km/h`); assert.ok(steps < 60, `${steps} gear changes`); assert.ok(bent < 0.75);
});

test('A and D cross the road, letting go brings the bike back in line', () => {
  const r = bike(); ride(r, 8, () => ['KeyW']); let at = r.out.d; ride(r, 0.8, () => ['KeyW', 'KeyA']); assert.ok(r.out.d < at - 0.5, 'A goes left'); at = r.out.d;
  ride(r, 1.3, () => ['KeyW', 'KeyD'], (t, o) => { at = Math.min(at, o.d); }); assert.ok(r.out.d > at + 0.4, 'D goes right'); assert.equal(ride(r, 6, () => ['KeyW']), 0); assert.ok(Math.abs(r.out.d) < road.half - 0.4);
});

test('on the clock the road does not ride for him', () => {
  // only W: out of the first bends. Somebody who steers with the slow hands of a person (0.2 s) and brakes for bends gets round, and faster when he dares more
  const lost = bike(); lost.clock = true; assert.ok(ride(lost, 40, () => ['KeyW']) >= 2, 'holding W alone leaves the road');
  const lap = (grip) => {
    const r = bike(), hist = []; r.clock = true; let key = null, next = 0, way = 0, last = r.out.s, time = 0, c = {};
    const falls = ride(r, 60, (t, o) => {
      hist.push([o.s, o.d, o.speed, o.yaw]); const [s, d, v, yaw] = hist[Math.max(0, hist.length - 13)]; road.at(s + v * 0.25, c); const off = yaw - Math.atan2(-c.tz, c.tx), ahead = d - Math.sin(off) * v * 0.75 - 0.5 * c.k * (v * 0.75) ** 2, err = 0.3 - ahead;
      if (t >= next) { key = err > 0.3 ? 'KeyD' : err < -0.3 ? 'KeyA' : null; next = t + 0.16; } let lim = 60; for (let a = 0; a < 70; a += 5) { const m = Math.sqrt(grip / (Math.abs(road.at(s + a + v * 0.2, c).k) + 1e-4)); lim = Math.min(lim, Math.sqrt(m * m + 7 * Math.max(0, a - 3))); }
      return [...(key ? [key] : []), ...(v < lim ? ['KeyW'] : v > lim + 1.2 ? ['KeyS'] : [])];
    }, (t, o) => { way += ((o.s - last + road.length * 1.5) % road.length) - road.length / 2; last = o.s; time = t; }); return { falls, way, time };
  };
  const calm = lap(2.5), brisk = lap(5); assert.equal(calm.falls, 0); assert.equal(brisk.falls, 0); assert.ok(brisk.way > calm.way * 1.08, `${brisk.way.toFixed(0)} m against ${calm.way.toFixed(0)} m in a minute`);
});

test('the undergrowth stops him before the wood ends, and a marker post only falls over', () => {
  const r = bike(); r.track.trunks.length = 0; r.track._solid = []; r.phys.collider.mode = 'none'; r.reset(2400, { speed: 21 }); let far = 0, slow = 0, t = 0; for (; t < 12 && !r.away; t += 1 / 60) { r.step(1 / 60, { throttle: 1, frontBrake: 0, rearBrake: 0, steer: 0.8, pitch: 0, clutch: 0 }); if (Math.abs(r.out.d) > 9 && !slow) slow = r.out.kmh; far = Math.max(far, Math.abs(r.out.d)); }
  assert.ok(slow > 0 && slow < 50, `${slow.toFixed(0)} km/h nine metres in the wood`); assert.ok(far < AWAY + 1 && !r.lost);
  for (const id of ['xr650r', 'tomos_apn6']) { const n = road.posts.findIndex(([s]) => [0, 4, 8, 12].every((a) => Math.abs(road.at(s - a, {}).k) < 0.0015)), q = bike(id), [s, side, e] = road.posts[n]; q.phys.collider._grid.clear(); q.phys.collider.build({ props: () => q.track.props().map((o) => (o.kind === 'marker post' ? o : { ...o, r: 0, x: 1e5, z: 1e5, ax: 1e5, az: 1e5, bx: 1e5, bz: 1e5 })), breakProp: (i, info) => q.track.breakProp(i, info) }); q.help = 'off'; q.reset(s - 12, { speed: 11, d: side * (road.half + e) }); for (let i = 0; i < 90; i++) q.step(1 / 60, { throttle: 0.4, frontBrake: 0, rearBrake: 0, steer: 0, pitch: 0, clutch: 0 }); assert.equal(q.knocked[0]?.i, n, `${id} rides over post ${n}`); assert.ok(!q.out.crashed && q.out.kmh > 18, `${id} goes on at ${q.out.kmh.toFixed(0)} km/h`); q.mend(); assert.equal(q.knocked.length, 0); }
});

test('after a fall there is a place to stand and see the machine', () => {
  const T = new ForestTrack(road, wood()); let bad = 0, n = 0;
  for (let s = 20; s < road.length; s += 37) for (const d of [-8, -4, 4, 8]) { const p = T.pose(s, d); T.seek(s); const v = T.lookout(p.x, p.z, p.x + 1, p.z, 3.2); n++; assert.ok(v.y > T.height(v.x, v.z) + 1.1 && Math.hypot(v.x - p.x, v.z - p.z) > 2.4 && Math.abs(T.find(p.x, p.z).s - s) < 1); if (!v.clear) bad++; }
  assert.ok(bad < n * 0.02, `${bad} of ${n} places are blocked`);
});

test('off the road: a tree, a quick fall and on again from the last good place', () => {
  const r = bike(); ride(r, 8, () => ['KeyW']); let hit = null, down = 0, at = 0, kind = null;
  for (let i = 0; i < 1200 && !hit; i++) { r.step(1 / 60, { throttle: 0.7, frontBrake: 0, rearBrake: 0, steer: 1, pitch: 0, clutch: 0 }); for (const e of r.phys.takeEvents()) { if (e.type === 'contact') kind = e.kind; if (e.type === 'crash') hit = { kind, s: r.out.s }; } }
  assert.ok(hit, 'a rider who holds D hits something'); assert.ok(['tree', 'fence', 'stack of logs', null].includes(hit.kind)); assert.ok(r.out.crashed);
  while (!r.lost && down < 5) { r.step(1 / 60, { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, pitch: 0, clutch: 0 }); down += 1 / 60; } assert.ok(down < 2.2, `${down} s on the ground`);
  at = r.safe; r.reset(r.safe - 4, { speed: 6 }); assert.ok(Math.abs(r.out.s - at + 4) < 1 && Math.abs(r.out.d - 0.75) < 0.05 && !r.out.crashed); assert.ok(Math.abs(at - hit.s) < 60, 'near where he left the road');
  assert.equal(ride(r, 12, () => ['KeyW']), 0); assert.ok(r.out.kmh > 40 && r.out.onRoad);
});

test('a thrown rider lands beside the tree, not inside it', () => {
  const T = new ForestTrack(road, wood()); for (const o of T.props().filter((x) => x.kind === 'tree').slice(0, 40).concat(T.props().filter((x) => x.kind === 'stack of logs'))) { const x = o.x ?? (o.ax + o.bx) / 2, z = o.z ?? (o.az + o.bz) / 2; T.seek(null, x, z); const p = { x: x + 0.1, y: road.at(T.hint, {}).y, z }; T.keepOut(p); assert.ok(Math.hypot(p.x - x, p.z - z) > o.r + 0.2); }
});

test('a second engine start by itself, and none after the rider switched it off', () => {
  const r = bike(), idle = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, pitch: 0, clutch: 0 }; r.engine.stop(); for (let i = 0; i < 300; i++) r.step(1 / 60, idle); assert.ok(r.engine.running);
  r.off = true; r.engine.stop(); for (let i = 0; i < 300; i++) r.step(1 / 60, idle); assert.ok(!r.engine.running);
});

test('waiting on the brake with the engine turning is not being stuck', () => {
  const r = bike(); for (let i = 0; i < 360; i++) { r.step(1 / 60, { throttle: i > 90 ? 1 : 0, frontBrake: 0, rearBrake: 1, steer: 0, pitch: 0, clutch: 1 }); assert.ok(!r.lost); } assert.ok(Math.abs(r.out.s - 40) < 0.3);
});

test('the timed run: three seconds, two times on the way, own best kept', () => {
  const mem = new Map(), storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }, key = bestKey('xr650r', 'full');
  const go = (v) => { const run = new LoopRun({ length: road.length, storage, key }), seen = []; let s = 40, t = 0; while (run.phase !== 'done' && t < 600) { if (!run.holding) s = (s + v / 60) % road.length; for (const e of run.update(1 / 60, s)) seen.push(e); t += 1 / 60; } return { run, seen }; };
  const a = go(20); assert.equal(a.seen.filter((e) => e.type === 'split').length, SPLITS); assert.ok(Math.abs(a.run.time - road.length / 20) < 0.05); assert.ok(a.seen.at(-1).best); assert.ok(COUNTDOWN === 3);
  const b = go(18); assert.ok(!b.seen.at(-1).best && b.seen.at(-1).delta > 0); const c = go(25); assert.ok(c.seen.at(-1).best && c.seen.find((e) => e.type === 'split').delta < 0); assert.ok(Math.abs(loadBest(storage, key).time - road.length / 25) < 0.05);
  assert.equal(loadBest(storage, bestKey('xr650r', 'off')), null); // riding without help is a list of its own
  assert.equal(bestKey('xr650r', 'steer'), key); const p = new LoopRun({ length: road.length, storage, key }); assert.equal(p.back(true), 0, 'nothing to pay before the start'); for (let i = 0; i < 200; i++) p.update(1 / 60, 40); const t0 = p.t; assert.equal(p.back(true), PENALTY); assert.equal(p.back(false), PENALTY); assert.ok(Math.abs(p.t - t0 - 2 * PENALTY) < 1e-9 && p.falls === 1 && p.backs === 2);
  // back over the start line gives nothing
  const run = new LoopRun({ length: road.length, storage, key }); let s = 40; for (let i = 0; i < 200; i++) run.update(1 / 60, s); for (let i = 0; i < 600; i++) run.update(1 / 60, (s = (s - 0.4 + road.length) % road.length)); assert.equal(run.phase, 'run');
});

test('the weather stays quieter than the engine and follows the road', () => {
  const still = mix({ v: 0 }), fast = mix({ v: 25 }), dry = mix({ v: 25, rain: 0 }), pool = mix({ v: 12, puddle: 1 }), air = mix({ v: 25, ground: 0 });
  assert.equal(still.air, 0); assert.equal(still.hiss, 0); assert.ok(still.drops > 0); assert.ok(fast.air > 0 && fast.hiss > 0 && fast.rate > still.rate); assert.equal(dry.drops, 0); assert.ok(dry.leaves < still.leaves / 4); assert.ok(pool.under > 0); assert.equal(air.hiss, 0);
  for (const m of [still, fast, pool, mix({ v: 60 })]) for (const k of ['leaves', 'drops', 'air', 'hiss', 'under']) assert.ok(m[k] >= 0 && m[k] < 0.75);
});

test('the Picture setting chooses the work, a phone gets its own', () => {
  assert.equal(stageFor('cool', false), 'cool'); assert.equal(stageFor('balanced', false), 'light'); assert.equal(stageFor('best', false), 'best'); assert.equal(stageFor('best', true), 'phone'); assert.ok(sameScene(stageFor('cool', true), 'phone') && !sameScene('phone', 'light'));
  assert.ok(SETTINGS.phone.megapixels < SETTINGS.cool.megapixels && SETTINGS.cool.megapixels < SETTINGS.light.megapixels && SETTINGS.light.megapixels < SETTINGS.best.megapixels); assert.ok(SETTINGS.cool.fps < SETTINGS.light.fps && SETTINGS.best.fps <= 60);
  assert.ok(sameScene('cool', 'light') && !sameScene('best', 'light'));
});

test('rain and mud stay off the garage bikes', async () => {
  const ctx2d = new Proxy({}, { get: (o, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(4 * a.at(-1) * a.at(-2)) }) : o[k] ?? (() => ({ addColorStop() {} }))), set: (o, k, v) => ((o[k] = v), true) });
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) }; // dials and stickers draw on a canvas
  const used = (m) => { const all = new Set(); m.root.traverse((o) => { if (o.isMesh) for (const x of [].concat(o.material)) all.add(x); }); return all; };
  for (const id of FOREST_BIKES) {
    const def = (await import(`../src/bikes/${id}.js`)).default, specs = specsFor(id), garage = used(def.build({ specs, colorIndex: 0 })), wet = used(ownMaterials(() => def.build({ specs, colorIndex: 0 }))), again = used(def.build({ specs, colorIndex: 0 }));
    assert.ok(garage.size > 20 && wet.size > 20, `${id} has materials`); assert.equal([...wet].filter((x) => garage.has(x) || again.has(x)).length, 0, `${id}: materials of the forest bike that the garage also uses`);
  }
});

test('the land has a clean surface everywhere, also inside the tight bends', () => {
  const g = new Ground(road, { c: null, n: null }, { texture: { value: null }, matrix: { value: null }, on: { value: 0 } }); let bad = 0, n = 0;
  for (const m of g.group.children) { const N = m.geometry.attributes.normal; for (let i = 0; i < N.count; i++) { n++; const l = Math.hypot(N.getX(i), N.getY(i), N.getZ(i)); if (!(Math.abs(l - 1) < 1e-3 && N.getY(i) > 0)) bad++; } }
  assert.ok(n > 1e5); assert.equal(bad, 0, `${bad} of ${n} points have no usable normal`);
});

test('the neck takes up a bump and comes to rest', () => {
  const view = new HelmetView({ x: 0, y: 1.4, z: 0 }), cam = new THREE.PerspectiveCamera(60, 1.6), root = new THREE.Object3D(), st = { accel: 0, jolt: 0, lean: 0, yawRate: 0, speed: 15, pitch: 0, yaw: 0 }; let top = 0;
  for (let i = 0; i < 240; i++) { st.jolt = i > 10 && i < 14 ? 1 : 0; view.update(cam, st, root, i / 60, 1 / 60); top = Math.max(top, Math.abs(view.y)); }
  assert.ok(top > 0.004 && top <= 0.05, `moved ${top} m`); assert.ok(Math.abs(view.y) < 1e-3);
});

test('every text of the forest is there in Slovenian', () => {
  const need = new Set(); for (const f of ['game', 'ui']) { const src = read(`src/forest/${f}.js`); for (const m of src.matchAll(/(?<![\w.$])t\((?:[^()'"]*\? )?'([^']+)'(?: : '([^']+)')?/g)) { need.add(m[1]); if (m[2]) need.add(m[2]); } for (const m of src.match(/const FELL = \{([^}]+)\}/)?.[1].matchAll(/: '([^']+)'/g) || []) need.add(m[1]); }
  assert.ok(need.size > 40, `${need.size} texts found`); assert.deepEqual([...need].filter((s) => !(s in pack) && !(s in base)), []); assert.deepEqual(Object.keys(pack).filter((s) => !need.has(s) && !read('src/forest/game.js').includes(`'${s}'`)), []);
  // the app's own dictionary wins where both have a word: it has to say the same
  assert.deepEqual(Object.keys(pack).filter((s) => s in base && base[s] !== pack[s]).map((s) => `${s}: ${base[s]} / ${pack[s]}`), []);
});
