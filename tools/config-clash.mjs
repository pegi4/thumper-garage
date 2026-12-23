// Do the configured parts cut through the bike? Triangle against triangle at rest, at both steering locks and at full
// suspension travel. Node only, no browser.
//   node tools/config-clash.mjs [--bikes a,b] [--groups bars,screen] [--presets 1] [--exhausts 1] [--min 2]
// --exhausts looks at the silencers and pipes instead of the accessories; --where adds the middle of each crossing (mm).
// For every fitted part it lists the parts it crosses and how deep: the depth is the length of the crossing measured
// along the smaller extent of the crossing points, so a clamp round its tube or a bag resting on a seat reads a few mm
// and a tube through a tank reads tens of mm.
import * as THREE from 'three';
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : /Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : /ImageData/.test(String(k)) ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.Path2D ??= class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} rect() {} ellipse() {} addPath() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }) };
const { SPECS } = await import('../src/data/specs.js');
const { loadShop } = await import('../src/config/shop.js'); await loadShop();
const { CONFIG_BIKES, buildOptions, stockConfig, resolveConfig } = await import('../src/config/options.js');
const { normalizeConfig } = await import('../src/config/state.js');
const { resolveSlots, applyConfig, resetModel } = await import('../src/config/slots.js');
const { presetsFor } = await import('../src/config/presets.js');

const args = process.argv.slice(2), opt = { bikes: CONFIG_BIKES.join(','), groups: '', presets: '', exhausts: '', where: '', min: 2 };
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];

const visible = (o, root) => { for (; o && o !== root; o = o.parent) if (!o.visible) return false; return true; };
/** the drawn meshes of a part, and its world box from their bounding boxes */
export function boxOf(model, part) {
  const list = [], box = new THREE.Box3();
  part.object.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.userData.partId && o.userData.partId !== part.id || !visible(o, model.root)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); list.push(o); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); });
  return { id: part.id, part, list, box };
}
/** world triangles of a part that reach into `near` */
export function trisOf(b, near) {
  const out = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], box = new THREE.Box3(), tb = new THREE.Box3();
  for (const o of b.list) {
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld);
      tb.setFromPoints(v); if (near && !near.some((q) => q.intersectsBox(tb))) continue;
      for (const q of v) out.push(q.x, q.y, q.z); box.union(tb);
    }
  }
  return { id: b.id, part: b.part, t: Float64Array.from(out), box };
}
const CELL = 0.02;
function gridOf(s) {
  if (s.grid) return s.grid;
  const g = new Map(), t = s.t;
  for (let i = 0; i < t.length; i += 9) {
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(t[i + k], t[i + 3 + k], t[i + 6 + k]) / CELL)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(t[i + k], t[i + 3 + k], t[i + 6 + k]) / CELL));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = (x + 512) * 1048576 + (y + 512) * 1024 + z + 512; let l = g.get(k); if (!l) g.set(k, l = []); l.push(i); }
  }
  return (s.grid = g);
}
/** where the edge p→q crosses the triangle at u+i, or null */
function cut(t, a, b, u, i, out) {
  const px = t[a], py = t[a + 1], pz = t[a + 2], dx = t[b] - px, dy = t[b + 1] - py, dz = t[b + 2] - pz;
  const ax = u[i], ay = u[i + 1], az = u[i + 2], e1x = u[i + 3] - ax, e1y = u[i + 4] - ay, e1z = u[i + 5] - az, e2x = u[i + 6] - ax, e2y = u[i + 7] - ay, e2z = u[i + 8] - az;
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-16) return;
  const f = 1 / det, sx = px - ax, sy = py - ay, sz = pz - az, m = f * (sx * hx + sy * hy + sz * hz); if (m < 0 || m > 1) return;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, n = f * (dx * qx + dy * qy + dz * qz); if (n < 0 || m + n > 1) return;
  const k = f * (e2x * qx + e2y * qy + e2z * qz); if (k < 0 || k > 1) return;
  out.push([px + dx * k, py + dy * k, pz + dz * k]);
}
export function crossings(a, b) {
  if (!a.box.intersectsBox(b.box)) return [];
  const [s, l] = a.t.length < b.t.length ? [a, b] : [b, a], g = gridOf(l), out = [], seen = new Set();
  for (let i = 0; i < s.t.length; i += 9) {
    const t = s.t, lo = [0, 1, 2].map((k) => Math.floor(Math.min(t[i + k], t[i + 3 + k], t[i + 6 + k]) / CELL)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(t[i + k], t[i + 3 + k], t[i + 6 + k]) / CELL)); seen.clear();
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const j of g.get((x + 512) * 1048576 + (y + 512) * 1024 + z + 512) || []) {
      if (seen.has(j)) continue; seen.add(j);
      for (const [p, q] of [[0, 3], [3, 6], [6, 0]]) { cut(t, i + p, i + q, l.t, j, out); cut(l.t, j + p, j + q, t, i, out); }
      if (out.length > 4000) return out;
    }
  }
  return out;
}
/** a crossing's size: the middle extent of its points (a tube through a panel leaves a ring of its own diameter) */
export const sizeOf = (pts) => { const e = new THREE.Box3().setFromPoints(pts.map((p) => new THREE.Vector3(...p))).getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b); return e[1] * 1000; };

// parts made to sit in, on or round one another
const CONTACT = [[/am_handlebar/, /grip|housing|switchgear|perch|lever$|clamp|riser|cap_|bar_end|handguard|knuckle|master|throttle|cables?$|instrument_bracket|switch|loom|harness|am_mirror/], [/am_handguard/, /grip|handlebar|bar_end/], [/am_mirror/, /grip|perch|bar_end|handlebar|housing|switch|clipon|lever$|master/], [/am_axle_slider/, /axle|fork_slider|swingarm|nut|adjuster|spacer|hub/],
  [/am_crash_bar/, /^frame|cradle|spar|downtube|engine_mount|bracket|skid|am_aux/], [/am_bash_plate/, /cradle|frame|engine_mount|downtube/], [/am_rear_rack/, /fender|subframe|frame|seat|tail|grab|topcase/], [/am_aux_lamp/, /fork_(tube|outer|left|right)/], [/am_seat|am_seat_cowl/, /^seat|pillion|frame|tail|fender/i], [/am_plate/, /tail|rear_?fender/i], [/am_signal/, /fender|cowl|mask|bracket|stay|frame|triple|tail|plate|fairing|headlight|trim/i], [/am_front_fender/, /fork_/], [/am_(roll|topcase|crate|pannier)/, /seat|rack|tail_stay|pillion/], [/^am_rear_(tyre|rim)$/, /valve_stem/], [/am_screen/, /headlight|cowl|mask|triple|clamp/i], [/am_cone_filter/, /carb/], [/am_.*_(tyre|rim|spokes)/, /am_.*_(tyre|rim|spokes)|hub/], [/am_lamp_guard/, /headlight|cowl|mask/i]];
const touching = (a, b) => CONTACT.some(([p, q]) => p.test(a) && q.test(b) || p.test(b) && q.test(a));
/** contact is allowed, but a clamp's depth of it, not a part buried in the other */
const ALLOW = 26;
const POSES = [['rest', {}], ['lock L', { steer: 1 }], ['lock R', { steer: -1 }], ['bump', { travel: 1 }]];
export async function loadBike(bike) {
  const mod = await import(`../src/bikes/${bike}.js`), warn = console.warn; console.warn = () => {};
  const model = await (mod.default || mod).build({ THREE, specs: SPECS[bike], colorIndex: 0 }); console.warn = warn; if (!model._finalized) model.finalize();
  return model;
}
let total = 0;
const run = process.argv[1]?.endsWith('config-clash.mjs');
if (run) for (const bike of opt.bikes.split(',')) {
  const model = await loadBike(bike), slots = resolveSlots(model), o = buildOptions(bike, SPECS[bike]), base = stockConfig(bike);
  const jobs = opt.exhausts ? o.exhaust.slice(1).map((e) => [`exhaust:${e.id}`, { exhaust: e.id }]) : opt.presets ? presetsFor(bike).map((p) => [p.id, p.cfg]) : o.accessories.filter((g) => !opt.groups || opt.groups.split(',').includes(g.id)).flatMap((g) => g.choices.slice(1).map((c) => [`${g.id}:${c.id}`, { acc: { [g.id]: c.id } }]));
  const lock = ({ xr650r: 33, vit401g2: 32, fz6: 35, sm610: 39 }[bike] ?? 38) * Math.PI / 180 /* src/sim/params.js maxLock */, base0 = new Map(), stockKey = (k) => k.replace(/am_(handguard_left|handguard_right|handlebar|mirror_left|mirror_right|seat|screen|front_fender|fuel_tank|fuel_cap)/g, '$1').replace(/am_(front|rear)_(tyre|rim|spokes)/g, '$1_$2').replace(/_tire\b/g, '_tyre').replace(/am_signal_(front|rear)_(left|right)|turn_signal_(front|rear)_(left|right)/g, (_, a, b, c, d) => `sig_${a || c}_${b || d}`)
    .replace(/am_exhaust_can\w*|\w*(silencer|muffler)\w*/g, 'can').replace(/am_exhaust_(link|mid|header|straight)\w*|\w*(header|mid_?pipe|exhaust_pipe|collector|link_pipe)\w*/g, 'pipe').replace(/am_cone_filter/, 'air_filter').split(' × ').sort().join(' × ');
  const measure = (mine, found) => {
    for (const [pose, k] of POSES) {
      model.pose({ steer: (k.steer || 0) * lock, frontTravel: (k.travel || 0) * model.geometry.frontTravel, rearTravel: (k.travel || 0) * model.geometry.rearTravel }); model.root.updateMatrixWorld(true);
      const boxes = model.parts.filter((p) => !p.configHidden && visible(p.object, model.root)).map((p) => boxOf(model, p)).filter((x) => x.list.length), near = boxes.filter((x) => mine.has(x.id)).map((x) => x.box);
      const all = boxes.filter((x) => near.some((q) => q.intersectsBox(x.box))).map((x) => trisOf(x, near)).filter((x) => x.t.length);
      for (const a of all) if (mine.has(a.id)) for (const b of all) { if (b.id === a.id || mine.has(b.id) && b.id < a.id) continue; const pts = crossings(a, b); if (pts.length) found(`${a.id} × ${b.id}`, sizeOf(pts), pose, pts); }
    }
    model.pose({ steer: 0, frontTravel: 0, rearTravel: 0 });
  };
  // what the stock bike does in the same places (steering stops, a bar over its tank): only more than that counts
  measure(new Set(model.parts.filter((p) => /lever|perch|switch|housing|master|handlebar$|clipon|^mirror|^seat$|fuel_tank|fuel_cap|fender|_t[iy]re$|_rim$|turn_signal|valve_stem|pillion|windscreen|^handguard|^air_filter$/.test(p.id) || opt.exhausts && p.group === 'exhaust').map((p) => p.id)), (k, d) => { k = stockKey(k); base0.set(k, Math.max(base0.get(k) || 0, d)); });
  for (const [label, cfg] of jobs) {
    applyConfig(model, slots, resolveConfig(normalizeConfig({ ...base, ...cfg, acc: { ...base.acc, ...cfg.acc } }, SPECS[bike]), SPECS[bike]));
    const mine = new Set(model.parts.filter((p) => p.runtime && p.id.startsWith('am_') && (opt.exhausts ? /^am_exhaust/ : /^am_(?!exhaust|\w*_(tyre|rim|spokes)$|whitewall)/).test(p.id)).map((p) => p.id)); if (/^bars|:sm$/.test(label)) for (const p of model.parts) if (/lever|perch|switch|housing|master|^am_.*_(tyre|rim)$/.test(p.id)) mine.add(p.id);
    const worst = new Map();
    measure(mine, (key, d, pose, pts) => {
      const [a, b] = key.split(' × '); if (d < +opt.min || touching(a, b) && d < (/handlebar|seat|crash|screen|rim|tyre|fender|guard|roll|topcase|crate|pannier|cowl|signal/.test(key) ? 1e9 : ALLOW)) return;
      if (d <= (base0.get(stockKey(key)) || 0) * 1.06 + 2) return;
      if (/am_(front_fender|screen)/.test(key) && /cable|hose/.test(key) && pose !== 'rest') return; // cables and hoses are drawn still; on the bike they swing aside
      if (d > (worst.get(key)?.d || 0) + (pose === 'rest' ? 0 : 1.5)) worst.set(key, { d, pose, at: [0, 1, 2].map((k) => { const l = pts.map((q) => q[k] * 1000); return `${Math.min(...l).toFixed(0)}..${Math.max(...l).toFixed(0)}`; }).join(' ') });
    });
    const list = [...worst].sort((a, b) => b[1].d - a[1].d); total += list.length;
    if (list.length) console.log(`${bike} ${label}: ${list.map(([k, v]) => `${k} ${v.d.toFixed(0)}${v.pose === 'rest' ? '' : ` (${v.pose})`}${opt.where ? ` [${v.at}]` : ''}`).join('; ')}`);
    resetModel(model);
  }
}
if (run) console.log(`${total} crossings of ${opt.min} mm or more`);
