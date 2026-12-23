// Fits the custom-shop parts (src/core/aftermarket/shop-parts.js) to a loaded bike.
//
// Positions are measured on the model at rest (grips, bar clamp, lamp, seat surface, fork legs, tyre, tail lamp), so one
// fitter serves every bike. A fitter is `(ctx, choice) => void`:
//   ctx.model, ctx.add(def)      register a runtime part (def.object is built in bike space; def.parent is the rig node)
//   ctx.hide(ids)                hide the stock parts it replaces
//   ctx.undo(fn)                 how to take a change to a stock part back
//   ctx.note(text)               warning shown in the panel
import * as THREE from 'three';
import { GeoBuilder, bentTube, spokeWheel, tube } from '../core/primitives.js';
import { M } from '../core/materials.js';
import { area, idsIn, numberSpot, restMatrix, ownMeshes } from '../core/aftermarket/paintwork.js';
import { zonesOf } from './custom.js';
import { bracketMat, plasticMat, rimMaterial } from '../core/aftermarket/materials.js';
import * as P from '../core/aftermarket/shop-parts.js';
const { anodMat } = P;

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const under = (o, node) => { for (; o; o = o.parent) if (o === node) return true; return false; };
const { clamp, smoothstep } = THREE.MathUtils;

// ── measuring ────────────────────────────────────────────────────────────────
export function restPoints(model, part, max = 3000) {
  const out = [], list = ownMeshes(part), total = list.reduce((a, m) => a + m.geometry.attributes.position.count, 0) || 1, step = Math.max(1, Math.floor(total / max));
  for (const o of list) { const m = restMatrix(model, o), p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += step) out.push(V3().fromBufferAttribute(p, i).applyMatrix4(m)); }
  return out;
}
export const restBox = (model, ...parts) => new THREE.Box3().setFromPoints(parts.filter(Boolean).flatMap((p) => restPoints(model, p)));
const find = (model, re, ok = () => true) => model.parts.filter((p) => !p.runtime && re.test(p.id) && ok(p));
const one = (model, re, ok) => find(model, re, ok)[0] || null;
const shown = (p) => !p.configHidden;

/** Both grips: centre, axis pointing outboard, inner and outer end, radius, rig parent. */
export function gripsOf(model) {
  const out = {};
  for (const part of find(model, /^grip_(left|right)$|^throttle_(grip|tube)$/)) {
    const pts = restPoints(model, part, 1500), c = pts.reduce((a, p) => a.add(p), V3()).divideScalar(pts.length), side = c.z < 0 ? 'left' : 'right';
    // axis: towards the mean of the outermost points from the mean of the innermost
    const by = [...pts].sort((a, b) => Math.abs(a.z) - Math.abs(b.z)), n = Math.max(6, Math.floor(by.length * 0.12)), mean = (l) => l.reduce((a, p) => a.add(p), V3()).divideScalar(l.length);
    const a = mean(by.slice(-n)).sub(mean(by.slice(0, n))).normalize();
    let t0 = Infinity, t1 = -Infinity, r = 0;
    for (const p of pts) { const d = p.clone().sub(c), t = d.dot(a); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const rs = pts.map((p) => { const d = p.clone().sub(c); return d.addScaledVector(a, -d.dot(a)).length(); }).sort((x, y) => x - y); r = rs[Math.floor(rs.length * 0.6)];
    out[side] = { part, c, a, r, inner: c.clone().addScaledVector(a, t0), outer: c.clone().addScaledVector(a, t1), parent: part.parentObject };
  }
  return out.left && out.right ? out : null;
}
/** Attach a group built in bike space to a rig node. */
function into(model, parent, object) {
  if (parent && parent !== model.root) { const m = restMatrix(model, parent).invert(); object.applyMatrix4(m); }
  return object;
}
/** highest point of a part's surface under (x, z), or null (own ray cast in rest space; works without a scene).
 *  With `side` = ±1 it looks from that side instead: (x, y) → |z| of the outermost surface. */
function surfaceOf(model, parts, side = 0, only = () => true) {
  const tris = [];
  for (const part of parts) for (const o of ownMeshes(part)) {
    if (!only(o)) continue;
    const m = restMatrix(model, o), p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, q = [];
    for (let i = 0; i < p.count; i++) q.push(V3().fromBufferAttribute(p, i).applyMatrix4(m));
    if (side) for (const v of q) { const y = v.y; v.y = v.z * side; v.z = y; }
    for (let i = 0; i + 2 < n; i += 3) { const g = (k) => q[ix ? ix.getX(i + k) : i + k]; tris.push([g(0), g(1), g(2)]); }
  }
  const cell = 0.02, grid = new Map(), key = (i, j) => `${i},${j}`;
  tris.forEach((t, n) => { const x0 = Math.min(t[0].x, t[1].x, t[2].x), x1 = Math.max(t[0].x, t[1].x, t[2].x), z0 = Math.min(t[0].z, t[1].z, t[2].z), z1 = Math.max(t[0].z, t[1].z, t[2].z);
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n); } });
  return (x, z) => {
    let y = null;
    for (const n of grid.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []) {
      const [a, b, c] = tris[n], d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(d) < 1e-12) continue;
      const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d, w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const h = u * a.y + v * b.y + w * c.y; if (y == null || h > y) y = h;
    }
    return y;
  };
}
/** widest |z| of everything visible inside a side-view window (bike space), one side */
function reach(model, x0, x1, y0, y1, sgn, skip = () => false) {
  let z = 0;
  for (const p of model.parts) { if (p.configHidden || skip(p)) continue; for (const q of restPoints(model, p, 20000)) if (q.x > x0 && q.x < x1 && q.y > y0 - (under(p.object, model.rig.swingarm) ? model.geometry.rearTravel || 0 : 0) && q.y < y1 && q.z * sgn > z) z = q.z * sgn; }
  return z;
}
/** the material that covers most of a part (decals and glass do not count) */
const mainMat = (part) => { const sum = new Map(); for (const o of ownMeshes(part)) if (!Array.isArray(o.material) && !(o.material.map && o.material.transparent)) sum.set(o.material, (sum.get(o.material) || 0) + area(o)); return [...sum].sort((a, b) => b[1] - a[1])[0]?.[0] || null; };
/** the bike's own body colour for a new shell: factory colours need no paint job */
const bodyMat = (model, re, zone = /^(fuel_)?tank($|_cover)|^fuel_tank/) => { const p = one(model, re) || one(model, zone), m = p && mainMat(p); return m?.color ? P.shellMat(m.color.getHex()) : P.shellMat(); };
const seatParts = (model) => find(model, /^seat$|^pillion$/, shown);
const info = (c, extra = {}) => ({ desc: c.desc || `${c.brand || ''} ${c.model || ''}`.trim() || c.label, source: c.source, aftermarket: !c.oem, ...extra });

/** The rows of a swept tube, if vertices from..to are one: [[first, count per row, rows]], each row a circle round its middle. */
function tubeRows(q, from, to) {
  const n = to - from;
  for (let k = 5; k <= 40 && k * 4 <= n; k++) {
    const rows = Math.floor(n / k); let ok = 0, r0 = 0; const mids = [], r = V3();
    for (let i = 0; i < rows; i++) {
      const c = V3(); for (let a = 0; a < k; a++) c.add(q[from + i * k + a]);
      // the seam repeats the first point of a row: leave it out of the middle
      const twin = q[from + i * k].distanceTo(q[from + i * k + k - 1]) < 1e-6; if (twin) c.sub(q[from + i * k + k - 1]); c.divideScalar(twin ? k - 1 : k);
      let lo = 9, hi = 0; for (let a = 0; a < k; a++) { const d = r.copy(q[from + i * k + a]).sub(c).length(); lo = Math.min(lo, d); hi = Math.max(hi, d); }
      if (!i) r0 = hi; if (hi > 0.0148 || hi < 0.0004 || lo < hi * 0.9 || Math.abs(hi - r0) > r0 * 0.12) break;
      ok++; mids.push(c);
    }
    if (ok >= 4 && ok * k >= n * 0.6) return { k, mids };
  }
  return null;
}
/** A cable, hose or loom whose control end moved with the grip: the run up to its first fixed guide is led again in one
 *  smooth line, square out of its fitting as before; everything past that point stays where it is.
 *  @returns {{shift:Float32Array, turn:(THREE.Quaternion|null)[]}|null} per vertex, in the mesh's own space; null: nothing moves */
function rerouted(model, o, G, move) {
  const NEAR = 0.1, FREE = 0.22, m = restMatrix(model, o), inv = m.clone().invert(), pos = o.geometry.attributes.position, q = [], ix = o.geometry.index;
  for (let i = 0; i < pos.count; i++) q.push(V3().fromBufferAttribute(pos, i).applyMatrix4(m));
  const line = Object.fromEntries(['left', 'right'].map((s) => [s, new THREE.Line3(G[s].inner.clone(), G[s].inner.clone().addScaledVector(G[s].a, -0.13))])), t3 = V3();
  const off = (p, s) => line[s].closestPointToPoint(p, true, t3).distanceTo(p), side = (p) => (off(p, 'left') < off(p, 'right') ? 'left' : 'right');
  if (!q.some((p) => off(p, side(p)) < FREE)) return null;
  // separate pieces (a merged mesh can hold two cables and their ferrules)
  const root = q.map((_, i) => i), top = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  if (ix) for (let i = 0; i + 2 < ix.count; i += 3) { const a = top(ix.getX(i)); root[top(ix.getX(i + 1))] = a; root[top(ix.getX(i + 2))] = a; }
  const runs = []; for (let i = 0, a = 0; i < q.length; i++) if (i + 1 === q.length || top(i + 1) !== top(i)) { runs.push([a, i + 1]); a = i + 1; }
  const lines = [];
  for (const [a, b] of runs) {
    const t = tubeRows(q, a, b); if (!t) continue;
    let mids = t.mids; const e0 = Math.min(off(mids[0], 'left'), off(mids[0], 'right')), e1 = Math.min(off(mids.at(-1), 'left'), off(mids.at(-1), 'right')), back = e1 < e0;
    if (Math.min(e0, e1) > NEAR) { lines.push({ a, k: t.k, back, mids, to: mids, turn: null }); continue; }
    if (back) mids = [...mids].reverse();
    const s = [0]; for (let i = 1; i < mids.length; i++) s.push(s[i - 1] + mids[i].distanceTo(mids[i - 1]));
    const sd = side(mids[0]), d = move[sd]; let n = mids.findIndex((c) => off(c, sd) > FREE); if (n < 0) n = mids.length - 1; if (n < 2) continue;
    // cubic from the moved end to the guide, both tangents kept. A short move bends the old run instead, which keeps the clearances it was drawn with.
    const tan = (l, i) => V3().subVectors(l[Math.min(l.length - 1, i + 1)], l[Math.max(0, i - 1)]).normalize(), p0 = mids[0].clone().add(d), p1 = mids[n], L = s[n], chord = p0.distanceTo(p1), t0 = tan(mids, 0), t1 = tan(mids, n), big = smoothstep(d.length() / L, 0.12, 0.3), to = mids.map((c, i) => {
      if (i >= n) return c.clone();
      const u = s[i] / L, w = 1 - u * u * (3 - 2 * u), bend = c.clone().addScaledVector(d, w); if (!big) return bend;
      const h = chord * 1.15, u2 = u * u, u3 = u2 * u; return bend.lerp(p0.clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(t0, h * (u3 - 2 * u2 + u)).addScaledVector(p1, 3 * u2 - 2 * u3).addScaledVector(t1, h * (u3 - u2)), big);
    });
    lines.push({ a, k: t.k, back, mids, to, turn: mids.map((_, i) => new THREE.Quaternion().setFromUnitVectors(tan(mids, i), tan(to, i))) });
  }
  const at = new Array(q.length).fill(null); for (const l of lines) for (let r = 0; r < l.mids.length; r++) for (let j = 0; j < l.k; j++) at[l.a + (l.back ? l.mids.length - 1 - r : r) * l.k + j] = [l, r];
  const shift = new Float32Array(q.length * 3), turn = new Array(q.length).fill(null), spin = new THREE.Quaternion().setFromRotationMatrix(inv), back = spin.clone().invert(), local = new Map(); let moved = false;
  for (let i = 0; i < q.length; i++) {
    let hit = at[i]; const p = q[i].clone();
    if (!hit) { let best = 0.02; for (const l of lines) for (let r = 0; r < l.mids.length; r++) { const d = l.mids[r].distanceTo(p); if (d < best) { best = d; hit = [l, r]; } } } // caps, ferrules, ties
    if (hit?.[0].turn) { const [l, r] = hit, w = l.turn[r]; p.sub(l.mids[r]).applyQuaternion(w).add(l.to[r]); if (!local.has(w)) local.set(w, spin.clone().multiply(w).multiply(back)); turn[i] = local.get(w); }
    else if (!hit && !lines.length) { const sd = side(p), w = 1 - smoothstep(off(p, sd), 0.06, 0.34); p.addScaledVector(move[sd], w); }
    if (p.distanceToSquared(q[i]) < 1e-12) continue;
    moved = true; p.applyMatrix4(inv).sub(V3().fromBufferAttribute(pos, i)).toArray(shift, i * 3);
  }
  return moved ? { shift, turn } : null;
}
/** Lead every line with its control again, and keep doing so when the bike itself bends the line (steering, fork travel). */
function rerouteLines(ctx, G, move) {
  const { model } = ctx, list = [], steer = model.rig.steer, a = V3(), r = new THREE.Quaternion(), n = V3();
  for (const p of model.parts) if (!p.runtime && /cable|hose|loom|wiring/.test(p.id) && !/^(speedo|meter|tacho|dash|display)/.test(p.id) /* those end at the clocks */) for (const o of ownMeshes(p)) { const to = rerouted(model, o, G, move); if (to) list.push({ o, g: o.geometry, ...to, turns: !under(o, steer) }); }
  const lay = (l) => {
    const pos = l.g.attributes.position, nor = l.g.attributes.normal;
    l.pos = pos.array.slice(); l.nor = nor.array.slice(); // as the bike drew it
    // the bent run turns with the bar; lines on the fork already do
    if (l.turns) r.copy(steer.quaternion).multiply(model._steerBaseQ ? model._steerBaseQ.clone().invert() : new THREE.Quaternion()); else r.identity();
    const ri = r.clone().invert();
    for (let i = 0; i < pos.count; i++) {
      a.fromArray(l.shift, i * 3).applyQuaternion(r); pos.setXYZ(i, pos.getX(i) + a.x, pos.getY(i) + a.y, pos.getZ(i) + a.z);
      if (l.turn[i]) { n.fromBufferAttribute(nor, i).applyQuaternion(ri).applyQuaternion(l.turn[i]).applyQuaternion(r); nor.setXYZ(i, n.x, n.y, n.z); }
    }
    pos.needsUpdate = nor.needsUpdate = true; l.v = pos.version; l.g.computeBoundingSphere(); l.g.computeBoundingBox();
  };
  list.forEach(lay);
  const pose = model.onPose;
  model.onPose = (s, m) => { pose?.(s, m); for (const l of list) if (l.g.attributes.position.version !== l.v) lay(l); };
  ctx.undo(() => {
    model.onPose = pose;
    for (const l of list) { const { position, normal } = l.g.attributes; if (position.version === l.v) { position.array.set(l.pos); normal.array.set(l.nor); position.needsUpdate = normal.needsUpdate = true; } l.g.computeBoundingSphere(); l.g.computeBoundingBox(); }
  });
}

// ── bars ─────────────────────────────────────────────────────────────────────
const ON_BAR = /grip|lever|switch|perch|throttle_housing|throttle_grip|^mirror|bar_end|hand_?guard|knuckle|multicontroller|choke|master_cyl|throttle_sensor/;
const NOT_BAR = /cable|hose|loom|rear_(?!brake_lever)|foot|shift|kick|ignition|bracket|pedal/;
function bars(ctx, c) {
  const { model } = ctx, posed = model.state && { ...model.state }; if (posed) model.pose({ steer: 0, frontTravel: 0, rearTravel: 0 }); // lines are measured straight ahead
  const G = gripsOf(model), clips = find(model, /^clipon_/), stock = one(model, /^handlebar$/) || clips[0];
  if (!G || !stock) { if (posed) model.pose(posed); ctx.note('Handlebar: no bar to replace on this bike.'); return; }
  const all = restPoints(model, stock, 12000), inner = Math.max(0.05, Math.min(...all.map((p) => Math.abs(p.z))) + 0.004), mid = all.filter((p) => Math.abs(p.z) < inner), hub = mid.reduce((a, p) => a.add(p), V3()).divideScalar(Math.max(1, mid.length)); hub.z = 0;
  const crown = clips.length ? restBox(model, one(model, /top_triple|triple_(clamp_)?(upper|top)/)) : null;
  if (crown) hub.set((crown.min.x + crown.max.x) / 2 - 0.01, crown.max.y + 0.032, 0);
  const move = { left: V3(c.dx, c.dy, -c.dz), right: V3(c.dx, c.dy, c.dz) };
  // the controls travel with the grips
  const steer = model.rig.steer, moved = [];
  for (const p of model.parts) {
    if (p.runtime || !under(p.object, steer) || !ON_BAR.test(p.id) || NOT_BAR.test(p.id)) continue;
    const b = restBox(model, p), z = (b.min.z + b.max.z) / 2; if (Math.abs(z) < 0.09) continue;
    const inv = restMatrix(model, p.parentObject).invert(), d = move[z < 0 ? 'left' : 'right'].clone().transformDirection(inv).multiplyScalar(move.right.length());
    p.basePos.add(d); p.object.position.add(d); moved.push([p, d]);
  }
  // cables and hoses follow with their upper end and stay put at the other
  rerouteLines(ctx, G, move);
  const g0 = model.geometry.grip.clone(); model.geometry.grip.add(move.right);
  ctx.undo(() => { for (const [p, d] of moved) { p.basePos.sub(d); p.object.position.sub(d); } model.geometry.grip.copy(g0); });
  // the tube itself
  const end = (s) => G[s].outer.clone().add(move[s]), mat = c.finish === 'black' ? M.anodizedBlack : c.finish === 'gold' ? M.anodizedGold : c.finish === 'chrome' ? M.chrome : mainMat(stock) || M.chrome;
  const knee = (s) => { const sg = s === 'left' ? -1 : 1, e = end(s), len = Math.min(0.235, Math.abs(e.z) * 0.62); return e.clone().addScaledVector(G[s].a, -len).add(V3(0, c.flat ? 0 : -0.004, 0)); };
  const cl = (s) => V3(hub.x, hub.y, (s === 'left' ? -1 : 1) * Math.min(0.062, Math.abs(end(s).z) * 0.2));
  const pts = [end('left'), knee('left'), cl('left'), cl('right'), knee('right'), end('right')], r = 0.0111, g = new THREE.Group(); g.name = 'customBar';
  g.add(bentTube(pts, r, { bendRadius: c.flat ? 0.09 : 0.05, material: mat, radial: 18, hollow: 0.0016, name: 'bar' }));
  if (crown) for (const z of [-0.036, 0.036]) g.add(P.riser(V3(hub.x, crown.max.y - 0.004, z), V3(hub.x, hub.y, z)));
  else { // clamps that are part of the stock bar go with it: the new bar brings its own
    const yoke = one(model, /top_triple|triple_(clamp_)?(upper|top)|triple_top/), ys = mid.map((p) => p.y);
    if (yoke && Math.max(...ys) - Math.min(...ys) > 0.045) for (const s of ['left', 'right']) {
      const at = cl(s), z = at.z * 0.62, seat = surfaceOf(model, [yoke])(hub.x, z); if (seat != null && hub.y - seat > 0.004 && hub.y - seat < 0.09) g.add(P.riser(V3(hub.x, seat - 0.003, z), V3(hub.x, hub.y, z)));
    }
  }
  if (c.crossbar) {
    const a = cl('left').lerp(knee('left'), 0.66), b = cl('right').lerp(knee('right'), 0.66); g.add(bentTube([a, b], 0.0085, { material: mat, name: 'crossbar' }));
    const pad = tube([a.clone().lerp(b, 0.24), a.clone().lerp(b, 0.76)], 0.021, { material: plasticMat(c.pad ?? 0x141416), radial: 18, name: 'pad' }); g.add(pad);
  }
  ctx.hide([stock.id, ...clips.map((p) => p.id), ...find(model, /^bar_pad$|handlebar_crossbar/).map((p) => p.id)]);
  ctx.add({ id: 'am_handlebar', name: c.label, group: 'controls', object: into(model, stock.parentObject, g), parent: stock.parentObject, explode: stock.explode, explodeDelay: stock.explodeDelay, info: info(c, { spec: `${Math.round((end('right').z - end('left').z) * 1000)} mm wide · grips ${c.dy >= 0 ? '+' : '−'}${Math.abs(Math.round(c.dy * 1000))} mm · Ø22.2 mm` }) });
  if (posed) model.pose(posed);
}

/** first free stretch of bar inboard of the grip: distance from the grip's inner end to its middle */
function freeOnBar(model, g, width = 0.024) {
  const used = [], q = V3();
  for (const p of model.parts) if (shown(p) && !/handlebar|cable|hose|loom|harness|mirror/.test(p.id) && under(p.object, model.rig.steer)) for (const v of restPoints(model, p, 5000)) { q.copy(v).sub(g.inner); const t = -q.dot(g.a); if (t > 0.002 && t < 0.2 && q.addScaledVector(g.a, t).length() < 0.034) used.push(t); }
  used.sort((a, b) => a - b); let t = 0.004; for (const u of used) { if (u - t > width) break; t = Math.max(t, u); }
  return t + width / 2 + 0.001;
}

// ── mirrors, grips, levers ───────────────────────────────────────────────────
const barFrame = (g, at) => { const Z = g.a.clone(), X = V3(1, 0, 0).addScaledVector(Z, -Z.x).normalize(), Y = V3().crossVectors(Z, X); if (Y.y < 0) { Y.negate(); } return new THREE.Matrix4().makeBasis(X, Y, V3().crossVectors(X, Y)).setPosition(at); };
const MIRROR = /^mirror(s|_left|_right)?$/;
function mirrors(ctx, c) {
  const { model } = ctx, G = gripsOf(model); if (!G) return;
  ctx.hide(find(model, MIRROR).map((p) => p.id));
  for (const side of c.sides || ['left', 'right']) {
    const g = G[side], sg = side === 'left' ? -1 : 1; let obj;
    if (c.kind === 'barend') {
      ctx.hide(find(model, new RegExp(`^bar_end_${side}$`)).map((p) => p.id));
      obj = P.barEndMirror({ mat: c.chrome ? M.chrome : undefined, drop: c.under ? -1 : 1 });
      if (sg < 0) flipZ(obj);
      obj.applyMatrix4(barFrame(sg < 0 ? { a: g.a.clone().negate() } : g, g.outer));
    } else {
      obj = roundMirror(c); if (sg < 0) flipZ(obj);
      const stock = one(model, new RegExp(`^mirror_${side}$`)), at = g.inner.clone().addScaledVector(g.a, -freeOnBar(model, g)).add(V3(0.006, g.r * 0.7, 0));
      if (stock && under(stock.object, model.rig.steer)) { const pts = restPoints(model, stock, 4000), low = Math.min(...pts.map((p) => p.y)), foot = pts.filter((p) => p.y < low + 0.02); at.copy(foot.reduce((a, p) => a.add(p), V3()).divideScalar(foot.length)); at.y = low; }
      obj.position.copy(at);
    }
    const parent = g.parent;
    ctx.add({ id: `am_mirror_${side}`, name: `${c.label} (${side})`, group: 'controls', object: into(model, parent, obj), parent, explode: [0, 0.22, sg * 0.2], info: info(c) });
  }
}
function roundMirror({ stem = 0.15, dia = 0.098, chrome = true }) {
  const g = new THREE.Group(), mat = chrome ? M.chrome : M.blackPlastic, top = V3(-0.02, stem, 0.075); g.name = 'roundMirror';
  g.add(bentTube([V3(0, -0.004, 0), V3(-0.004, stem * 0.56, 0.002), top], 0.0045, { bendRadius: 0.045, material: M.chrome, name: 'stem' }));
  g.add(P.screwBase(M.chrome));
  const head = P.mirrorHead(dia, mat); head.position.copy(top).add(V3(0, 0.012, 0.026)); head.rotation.set(-0.12, 0.1, 0); g.add(head);
  return g;
}
/** mirror a group's content across z = 0 (geometry is baked, winding fixed) */
function flipZ(obj) {
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert(), list = []; obj.traverse((o) => o.isMesh && list.push(o));
  for (const o of list) {
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, -1)), ix = g.index;
    if (ix) for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); }
    else for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const t = a.array[i * a.itemSize + k]; a.array[i * a.itemSize + k] = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = t; }
    o.geometry = g; o.userData.flat = true;
  }
  const flat = list.map((o) => { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); return o; });
  obj.clear(); obj.add(...flat);
  return obj;
}
function recolour(ctx, parts, pick, mat) {
  const saved = [];
  for (const p of parts) { const best = pick(p); for (const o of ownMeshes(p)) if (best.includes(o.material)) { saved.push([o, o.material]); o.material = mat; } }
  ctx.undo(() => { for (const [o, m] of saved) o.material = m; });
  return saved.length;
}
const grips = (ctx, c) => recolour(ctx, find(ctx.model, /^grip_(left|right)$|^throttle_(grip|tube)$/), (p) => [mainMat(p)], c.soft ? P.softMat(c.color, 0.7) : plasticMat(c.color));
const levers = (ctx, c) => recolour(ctx, find(ctx.model, /(clutch|brake|decompressor.*)_lever$/, (p) => !/arm|pedal/.test(p.id)), (p) => [...new Set(ownMeshes(p).map((o) => o.material))].filter((m) => (m.metalness ?? 0) > 0.55 && !m.map && ownMeshes(p).some((o) => o.material === m && o.geometry.attributes.position.count > 500)), anodMat(c.color));

// ── screens ──────────────────────────────────────────────────────────────────
function screens(ctx, c) {
  const { model } = ctx, own = one(model, /^windscreen$/);
  if (c.tint != null && own && !c.size) {
    const saved = []; for (const o of ownMeshes(own)) if (o.material.transparent && o.material.opacity < 0.9) { saved.push([o, o.material]); o.material = P.tintMat(c.tint, c.opacity ?? 0.5); }
    ctx.undo(() => { for (const [o, m] of saved) o.material = m; }); return;
  }
  const lamp = find(model, /^headlight(_cowl|Mask|_mask)?$|^headlight_(left|right)$|^cowl_front$/, shown); if (!lamp.length) return;
  const b = restBox(model, ...lamp), parent = under(lamp[0].object, model.rig.steer) ? model.rig.steer : model.root, w = c.size[0], h = c.size[1];
  // the sheet starts on the lamp's upper front, the stays run back to the upper fork clamp
  const top = [...lamp.flatMap((p) => restPoints(model, p, 3000))].filter((p) => Math.abs(p.z) < 0.03 && p.y > b.max.y - 0.03), x = Math.max(...top.map((p) => p.x)), foot = V3(x - 0.004 + (c.fwd ?? 0), b.max.y - (c.sink ?? 0.012), 0);
  const clampTop = find(model, /triple.*(top|upper)|top_triple|triple_clamp_upper|triple_top/)[0], tb = clampTop && restBox(model, clampTop);
  const stays = tb ? [-1, 1].map((s) => V3(tb.max.x - 0.012, tb.max.y - 0.014, s * (c.spread ?? Math.min(0.075, tb.max.z * 0.62))).sub(foot)) : [];
  const g = P.screen({ w, h, lean: c.lean ?? 0.55, bulge: c.bulge ?? 0.045, tint: c.tint ?? 0x9db4bf, opacity: c.opacity ?? 0.3, solid: c.solid ? bodyMat(model, /^(headlight_?(cowl|mask)|front_?fender)$/i) : null, stays: stays.filter((s) => s.x < -0.03) });
  g.position.copy(foot);
  ctx.hide(find(model, /^front_number_plate$/).map((p) => p.id)); // same mounting place
  ctx.add({ id: 'am_screen', name: c.label, group: 'bodywork', object: into(model, parent, g), parent, explode: [0.32, 0.2, 0], info: info(c, { paintZone: c.solid ? 'p' : null }) });
}

// ── seats ────────────────────────────────────────────────────────────────────
/** least-squares polynomial through [x, y] points, raised until no point lies above it */
function over(pts, deg) {
  const x0 = pts.reduce((a, p) => a + p[0], 0) / pts.length, sc = Math.max(...pts.map((p) => Math.abs(p[0] - x0))) || 1, n = deg + 1, A = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (const [x, y] of pts) { const u = (x - x0) / sc; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += u ** (i + j); A[i][n] += y * u ** i; } }
  for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } }
  const f = (x) => { const u = (x - x0) / sc; let y = 0; for (let i = 0; i < n; i++) y += A[i][n] / A[i][i] * u ** i; return y; };
  const up = Math.max(...pts.map(([x, y]) => y - f(x))); return (x) => f(x) + up;
}
/** A painted cowl over the rear of the seat: one smooth moulded shell, sized from the measured cushion (top line, width,
 *  depth of the side) but not copying its creases. Its lower edge is one clean line, the back is closed. */
function seatCowl(ctx, c) {
  const { model } = ctx, seats = seatParts(model); if (!seats.length) return;
  const b = restBox(model, ...seats), top = surfaceOf(model, seats), sides = [surfaceOf(model, seats, 1), surfaceOf(model, seats, -1)], x0 = c.x0 ?? b.min.x + 0.006, x1 = c.x1 ?? x0 + (b.max.x - b.min.x) * (c.part ?? 0.4);
  const st = []; for (let i = 0; i <= 24; i++) {
    const x = x0 + (x1 - x0) * i / 24, y = top(x, 0); if (y == null) continue;
    const wide = (d) => Math.max(...sides.map((f) => f(x, y - d) ?? 0)); let deep = 0; for (let d = 0.008; d < 0.12 && wide(d) > 0.04; d += 0.004) deep = d;
    if (deep > 0.012) st.push({ x, y, deep, wide });
  }
  if (st.length < 8) { ctx.note('Seat cowl: the seat surface could not be measured.'); return; }
  const deeps = st.map((q) => q.deep).sort((p, q) => p - q), D = clamp(deeps[Math.floor(deeps.length * 0.2)] * 0.8, 0.022, c.deep ?? 0.05), xa = st[0].x, xb = st.at(-1).x;
  const Y = over(st.map((q) => [q.x, q.y]), 3), W = over(st.map((q) => { let w = 0; for (let d = 0.004; d <= Math.min(D, q.deep); d += 0.004) w = Math.max(w, q.wide(d)); return [q.x, w]; }), 2);
  const K = 32, N = 5, rows = [], row = (x, rise, inset = 0, y1 = null) => {
    const half = W(x) + 0.0045 - inset, base = Y(x) - D, H = D + 0.005 + rise, r = [];
    for (let j = 0; j <= K; j++) { const a = Math.PI * j / K, u = -Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / N), v = Math.sin(a) ** (2 / N); r.push(V3(x, y1 != null ? base + (y1 - base) * v : base + H * v, u * half)); }
    return r;
  };
  const n = 26, hump = c.hump ?? 0.058;
  for (let i = 0; i <= n; i++) { const t = i / n; rows.push(row(xb + (xa - xb) * t, smoothstep(t, 0, 0.2) * (1 - 0.84 * smoothstep(t, 0.22, 1)) * hump)); }
  // rounded over and closed behind
  const tail = rows.at(-1), h = tail[K / 2].y - (Y(xa) - D);
  for (const [dx, k, inset] of [[0.004, 0.965, 0.0015], [0.008, 0.88, 0.005], [0.010, 0.7, 0.009], [0.011, 0.35, 0.011], [0.0115, 0.02, 0.012]]) { const r = row(xa, 0, inset, Y(xa) - D + h * k); for (const p of r) p.x -= dx; rows.push(r); }
  const g = new THREE.Group(); g.name = 'seatCowl'; g.add(P.sheet(rows, 0.0025, bodyMat(model, /^(fuel_tank|tank|tank_cover_l)$/), 'shell'));
  // print on the cushion under the shell would show past its edge
  const print = seats.flatMap((p) => ownMeshes(p)).filter((o) => o.visible && o.material.map && o.material.transparent && (() => { const q = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(restMatrix(model, o)); return q.min.x < xb && q.max.x > xa; })());
  for (const o of print) o.visible = false; ctx.undo(() => { for (const o of print) o.visible = true; });
  ctx.hide(find(model, /^(rack_bag|tool_bag|grab_rail)$/).map((p) => p.id)); // no passenger, so nothing to hold on to
  ctx.add({ id: 'am_seat_cowl', name: c.label, group: 'bodywork', object: g, parent: model.root, explode: [-0.12, 0.34, 0], info: info(c, { paintZone: 't' }) });
}
function benchSeat(ctx, c) {
  const { model } = ctx, seats = seatParts(model); if (!seats.length) return;
  const g = c.kind === 'saddle' ? P.saddle({ height: c.h ?? 0.05, color: c.color ?? 0x3b2417 }) : P.bench({ l: c.l, w: c.w, h: c.h, rise: c.rise ?? 0, piping: c.piping, tail: c.tailW ?? 0.92 });
  g.position.set(...c.at); g.rotation.z = -Math.atan(c.climb || 0); // climbs towards the back with the rack under it
  ctx.hide([...seats.map((p) => p.id), ...(c.hide || [])]);
  // rubber feet from the seat base down to the frame wherever the base does not already lie on it
  const pan = (x) => c.at[1] - 0.004 + (c.at[0] - x) * (c.climb || 0), ground = surfaceOf(model, find(model, /./, (p) => shown(p) && p.parentObject === model.root && /^(frame|bodywork)$/.test(p.group) && !/fender|cover|badge|decal|mat$/.test(p.id))), [from, to] = c.kind === 'saddle' ? [c.at[0] + 0.09, c.at[0] - 0.09] : [c.at[0] - 0.03, c.at[0] - c.l + 0.03], spots = [];
  for (const z of [-1, 1]) for (let i = 0; i <= 40; i++) { const x = from + (to - from) * i / 40, w = c.foot ?? 0.03, y = ground(x, z * w); if (y != null && pan(x) - y > 0.001 && pan(x) - y < 0.018) spots.push([x, y, z * w]); }
  for (const z of [-1, 1]) { const l = spots.filter((q) => q[2] * z > 0); for (const q of l.length > 1 ? [l[0], l.at(-1)] : l) g.add(tube([V3(q[0], q[1] - 0.003, q[2]), V3(q[0], pan(q[0]) + 0.003, q[2])].map((v) => v.sub(g.position).applyQuaternion(g.quaternion.clone().invert())), 0.011, { material: M.rubber, radial: 14, name: 'foot' })); }
  const stock = surfaceOf(model, seats), s0 = model.geometry.seat.clone();
  ctx.add({ id: 'am_seat', name: c.label, group: 'bodywork', object: g, parent: model.root, explode: [0, 0.32, 0], info: info(c, { paintZone: c.kind === 'saddle' ? null : 's', spec: `${Math.round((c.l || 0.27) * 1000)} mm long` }) });
  // the rider sits on the new cushion
  const y0 = stock(s0.x, 0), y1 = surfaceOf(model, [model.partById.get('am_seat')])(s0.x, 0);
  if (y0 != null && y1 != null) { model.geometry.seat.y += clamp(y1 - y0, -0.08, 0.08); ctx.undo(() => model.geometry.seat.copy(s0)); }
}

// ── guards ───────────────────────────────────────────────────────────────────
/** Middle of the frame tube nearest to `near`, cut at that height (from the frame's triangles), or null. */
function frameTubeAt(model, near) {
  const cut = [], v = [V3(), V3(), V3()], y = near.y;
  for (const p of model.parts) if (!p.runtime && shown(p) && p.group === 'frame' && p.parentObject === model.root) for (const o of ownMeshes(p)) {
    const m = restMatrix(model, o), a = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : a.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(a, ix ? ix.getX(i + k) : i + k).applyMatrix4(m);
      for (let k = 0; k < 3; k++) { const q = v[k], w = v[(k + 1) % 3]; if ((q.y - y) * (w.y - y) >= 0) continue; const e = q.clone().lerp(w, (y - q.y) / (w.y - q.y)); if (e.distanceTo(near) < 0.09 && e.z * near.z > 0) cut.push(e); }
    }
  }
  if (cut.length < 6) return null;
  let c = cut.reduce((a, b) => (a.distanceTo(near) < b.distanceTo(near) ? a : b));
  for (const r of [0.034, 0.026, 0.022]) { const l = cut.filter((q) => q.distanceTo(c) < r); if (l.length) c = new THREE.Box3().setFromPoints(l).getCenter(V3()); }
  return c;
}
/** The hand-measured loop of data/shop.js, moved to suit what is on the bike now: its upper leg passes under a header pipe
 *  that crosses in front of the frame, its lower clamp sits above the edge of an engine guard. */
function crashPath(model, f) {
  const path = f.path.map((q) => [...q]), r = f.r ?? 0.0125, wide = (w) => (Array.isArray(w) ? Math.max(...w) : w), [a, b, c, d] = path; let low = Infinity;
  for (const p of model.parts) if (shown(p) && p.group === 'exhaust') for (const q of restPoints(model, p, 20000)) if (q.x > Math.min(a[0], b[0]) - r - 0.03 && q.x < Math.max(a[0], b[0]) + r && Math.abs(q.z) > wide(a[2]) - r && Math.abs(q.z) < wide(b[2]) + r && q.y > a[1] - 0.05 && q.y < a[1] + 0.08) low = Math.min(low, q.y);
  const lift = low - r - 0.007 - Math.max(a[1], b[1]), clamp0 = (q) => { const t = frameTubeAt(model, V3(q[0], q[1], wide(q[2]))); if (t) { q[0] = t.x; q[2] = Math.max(0.012, t.z); } };
  if (lift < 0) { const h = a[1] - d[1]; a[1] += lift; b[1] += lift; clamp0(a); const more = Math.max(0, Math.min(h, 0.085) - (a[1] - d[1])); if (more) { c[1] -= more; d[1] -= more; clamp0(d); } }
  const guard = one(model, /^engine_guard$/, shown), top = guard && restBox(model, guard).max.y + r + 0.007;
  if (guard && d[1] < top) { const up = top - d[1]; d[1] += up; c[1] += up; clamp0(d); }
  return path;
}
function crashBars(ctx, c) {
  const { model } = ctx, f = c.frame, path = crashPath(model, f);
  for (const side of ['left', 'right']) {
    const s = side === 'left' ? -1 : 1, z = (v) => s * (Array.isArray(v) ? v[side === 'left' ? 0 : 1] : v), g = new THREE.Group(); g.name = 'crashBar';
    const pts = path.map(([x, y, w]) => V3(x, y, z(w)));
    g.add(bentTube(pts, f.r ?? 0.0125, { bendRadius: f.bend ?? 0.055, material: c.silver ? M.stainless : M.blackSteel, radial: 16, name: 'loop' }));
    for (const br of f.braces || []) g.add(tube(br.map(([x, y, w]) => V3(x, y, z(w))), 0.0095, { material: c.silver ? M.stainless : M.blackSteel, radial: 12, name: 'brace' }));
    g.userData.corner = pts[1].clone().lerp(pts[0], 0.3); for (const p of [pts[0], pts.at(-1)]) { const cl = P.tubeClamp(); cl.position.copy(p); g.add(cl); }
    ctx.add({ id: `am_crash_bar_${side}`, name: `${c.label} (${side})`, group: 'frame', object: g, parent: model.root, explode: [0.1, 0, s * 0.42], info: info(c, { spec: `Ø${Math.round((f.r ?? 0.0125) * 2000)} mm tube` }) });
  }
}
function axleBobbins(ctx, c) {
  const { model } = ctx, g = model.geometry;
  for (const [end, axle, node] of [['front', g.frontAxle, model.rig.forkSlider], ['rear', g.rearAxle, model.rig.swingarm]]) for (const side of ['left', 'right']) {
    const s = side === 'left' ? -1 : 1; let z = 0; if (c.skip === `${end} ${side}`) continue;
    for (const p of model.parts) if (!p.runtime && shown(p) && under(p.object, node)) for (const q of restPoints(model, p, 1500)) if (Math.hypot(q.x - axle.x, q.y - axle.y) < 0.021) z = Math.max(z, q.z * s);
    if (z < 0.05) continue;
    const o = P.bobbin({ color: c.color ?? 0x17181a, len: 0.034, spacer: 0.008 }); if (s < 0) flipZ(o); o.position.set(axle.x, axle.y, s * (z - 0.0005));
    ctx.add({ id: `am_axle_slider_${end}_${side}`, name: `${c.label} (${end} ${side})`, group: end === 'front' ? 'front' : 'rear', object: into(model, node, o), parent: node, explode: [0, 0, s * 0.3], info: info(c) });
  }
}

// ── lamps, signals, plate ────────────────────────────────────────────────────
function lampYellow(ctx) {
  const saved = []; for (const p of find(ctx.model, /^headlight(_left|_right)?$/)) for (const o of ownMeshes(p)) { const m = o.material; if (!Array.isArray(m) && (m.transparent || m.emissiveIntensity > 1 && m.emissive?.getHex())) { saved.push([o, m]); o.material = m.transparent ? P.tintMat(0xffc400, 0.72) : P.yellowLens(); } }
  // lamps whose lens is one opaque moulding
  if (!saved.length) for (const p of find(ctx.model, /^headlight$/)) for (const o of ownMeshes(p)) if (!Array.isArray(o.material) && o.material.emissive?.getHex()) { saved.push([o, o.material]); o.material = P.yellowLens(); }
  if (!saved.length) ctx.note('Yellow lens: this lamp has no separate lens to tint.');
  ctx.undo(() => { for (const [o, m] of saved) o.material = m; });
}
function lampGrille(ctx, c) {
  const { model } = ctx, lamp = one(model, /^headlight$/); if (!lamp) return;
  const b = restBox(model, lamp), s = b.getSize(V3()), round = Math.abs(s.y - s.z) < 0.035, parent = under(lamp.object, model.rig.steer) ? model.rig.steer : model.root;
  const w = Math.min(s.z, 0.2) * 0.97, h = Math.min(s.y, 0.2) * 0.93, g = P.lampGuard({ w, h, round, depth: 0.026 });
  g.position.set(b.max.x + 0.014, (b.min.y + b.max.y) / 2, 0);
  ctx.add({ id: 'am_lamp_guard', name: c.label, group: 'electrical', object: into(model, parent, g), parent, explode: [0.3, 0, 0], info: info(c) });
}
/** Beside the fork legs, half-way between the triple clamps: the only stretch of leg no fork slider or gaiter reaches. */
function auxLamps(ctx, c) {
  const bar = ctx.model.parts.filter((p) => /^am_crash_bar_/.test(p.id));
  if (bar.length) { // bikes with an engine guard carry the lamps on its upper outer corner, clear of the steering
    for (const p of bar) {
      const pts = p.object.userData.corner, s = p.id.endsWith('left') ? -1 : 1, dia = c.dia ?? 0.074; if (!pts) continue;
      const up = c.below ? -1 : 1; // under the bar where the bodywork comes down to it
      const g = P.auxLamp({ dia, yellow: c.yellow, mount: V3(-0.012, -up * (dia / 2 + 0.022), 0) }); g.position.copy(pts).add(V3(0.012, up * (dia / 2 + 0.022), -s * 0.012));
      ctx.add({ id: `am_aux_lamp_${s < 0 ? 'left' : 'right'}`, name: `${c.label} (${s < 0 ? 'left' : 'right'})`, group: 'electrical', object: g, parent: ctx.model.root, explode: [0.3, 0, s * 0.42], info: info(c) });
    }
    return;
  }
  const { model } = ctx, steer = model.rig.steer, low = one(model, /bottom_triple|triple_(clamp_)?(lower|bottom)/), top = one(model, /top_triple|triple_(clamp_)?(upper|top)/); if (!low || !top) return;
  const lb = restBox(model, low), tb = restBox(model, top), legs = find(model, /^fork_(tube|outer|left|right)(_left|_right|_l|_r)?$/, (p) => under(p.object, steer) && !under(p.object, model.rig.forkSlider));
  const ax = V3(0, 1, 0).applyQuaternion(model._steerBaseQ || steer.quaternion).normalize(), ty = tb.max.y - 0.035, y = lb.min.y + 0.05 + (ty - lb.min.y - 0.05) * (c.at ?? 0.5), dia = c.dia ?? 0.074;
  for (const side of ['left', 'right']) {
    const s = side === 'left' ? -1 : 1, pts = legs.flatMap((p) => restPoints(model, p, 3000)).filter((q) => q.z * s > 0.02 && q.y > y - 0.12); if (pts.length < 8) continue;
    const zs = pts.map((q) => q.z * s), cz = (Math.min(...zs) + Math.max(...zs)) / 2, r = (Math.max(...zs) - Math.min(...zs)) / 2, xs = pts.map((q) => q.x + (y - q.y) * (ax.x / ax.y)), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const at = V3(cx + (c.fwd ?? 0.062), y, s * (cz + r + dia / 2 + (c.out ?? 0.012)));
    const g = P.auxLamp({ dia, yellow: c.yellow, mount: V3(cx - at.x, 0, s * (cz + r + 0.004) - at.z) }); g.position.copy(at);
    const ring = P.forkClamp(r); ring.quaternion.setFromUnitVectors(V3(0, 1, 0), ax); ring.position.set(cx - at.x, 0, s * cz - at.z); g.add(ring);
    ctx.add({ id: `am_aux_lamp_${side}`, name: `${c.label} (${side})`, group: 'electrical', object: into(model, steer, g), parent: steer, explode: [0.3, 0, s * 0.2], info: info(c) });
  }
}
const SIGNAL = /turn_signal|(front|rear)_signal|indicator_(front|rear)|(front|rear)_indicator|^signals_(front|rear)$/;
function signals(ctx, c) {
  const { model } = ctx, list = find(model, SIGNAL, shown); ctx.hide(list.map((p) => p.id)); if (c.kind === 'none') { ctx.hide(model.parts.filter((p) => /^am_signal_/.test(p.id)).map((p) => p.id)); return; }
  let n = 0;
  for (const p of list) for (const s of [-1, 1]) {
    const pts = restPoints(model, p, 5000).filter((q) => q.z * s > 0.012); if (pts.length < 12) continue;
    let inner = Math.min(...pts.map((q) => q.z * s)); const near = pts.filter((q) => q.z * s < inner + 0.012), at = near.reduce((a, q) => a.add(q), V3()).divideScalar(near.length), front = at.x > model.geometry.wheelbase / 2;
    // a stock stalk that starts on the inside of the fork leg: the short one stands on the outside of it
    const legs = find(model, /^fork_(tube|outer|inner)(_|$)|^fork_(left|right)$/, (q) => shown(q) && q.parentObject === p.parentObject), wall = front && legs.length ? surfaceOf(model, legs, s) : null;
    if (wall) { const out = Math.max(...[-0.018, -0.009, 0, 0.009, 0.018].map((d) => wall(at.x + d, at.y) ?? -1)); if (out > inner && out < inner + 0.06) inner = out - 0.002; }
    const g = P.miniSignal({ front, stalk: c.stalk ?? 0.026 }); if (s < 0) flipZ(g); g.position.set(at.x, at.y, s * inner);
    ctx.add({ id: `am_signal_${front ? 'front' : 'rear'}_${s < 0 ? 'left' : 'right'}`, name: `${c.label} (${front ? 'front' : 'rear'} ${s < 0 ? 'left' : 'right'})`, group: 'electrical', object: into(model, p.parentObject, g), parent: p.parentObject, explode: [front ? 0.12 : -0.12, 0, s * 0.18], info: info(c) }); n++;
  }
  if (!n) ctx.note('Indicators: none fitted on this bike.');
}
const PLATE = /licen[cs]e_plate|plate_(bracket|holder)|number_plate_holder|^tailTidy$|^rear_reflectors$/; // the red reflector sits on the plate's mudflap
function platePart(ctx, c) {
  const { model, text } = ctx, tail = one(model, /^tail_?light$/i); if (!tail) return;
  const b = restBox(model, tail); ctx.hide(find(model, PLATE).map((p) => p.id));
  const hung = c.holdsSignals ? model.parts.filter((p) => shown(p) && (SIGNAL.test(p.id) || /^am_signal_/.test(p.id)) && restBox(model, p).max.x < 0.2) : [];
  if (c.kind === 'none') { ctx.hide(hung.map((p) => p.id)); return; } // indicators on the holder go with it
  // rear indicators that hang on the plate holder move to the tail
  if (c.tailSignals) {
    ctx.hide(find(model, SIGNAL, (p) => shown(p) && restBox(model, p).max.x < 0.2).map((p) => p.id));
    for (const s of [-1, 1]) { const g = P.miniSignal({ front: false, stalk: 0.03 }); if (s < 0) flipZ(g); const [x, y, z] = c.tailSignals; g.position.set(x, y, s * z);
      ctx.add({ id: `am_signal_rear_${s < 0 ? 'left' : 'right'}`, name: `Mini LED indicator (rear ${s < 0 ? 'left' : 'right'})`, group: 'electrical', object: g, parent: model.root, explode: [-0.12, 0, s * 0.18], info: info(c) }); }
  }
  const parent = under(tail.object, model.rig.swingarm) ? model.rig.swingarm : model.root, tilt = c.tilt ?? 0.42;
  // indicators on the tail keep their place: the plate hangs below them
  let drop = c.drop ?? 0.02;
  if (!c.tailSignals) for (const p of find(model, SIGNAL)) { const q = restBox(model, p), y = b.min.y + (c.dy ?? 0) - drop; if (q.max.x < b.min.x + 0.15 && Math.min(Math.abs(q.min.z), Math.abs(q.max.z)) < c.w / 2 + 0.01 && q.max.y > y - c.h && q.min.y < y) drop += clamp(y - q.min.y + 0.014, 0, 0.08); }
  let arm = c.reach ?? 0.04;
  if (parent === model.root) { // long enough for the tyre to pass in front of the plate at full travel
    const geo = model.geometry, R = geo.rearWheelRadius + 0.012, x0 = b.min.x + (c.dx ?? 0.035) - arm, y0 = b.min.y + (c.dy ?? 0) - drop, ty = geo.rearAxle.y + (geo.rearTravel || 0); let more = 0;
    for (let i = 0; i <= 10; i++) { const d = c.h * (i / 10 - 0.88), x = x0 + Math.sin(tilt) * d, y = y0 + Math.cos(tilt) * d, k = R * R - (y - ty) ** 2; if (k > 0) more = Math.max(more, x - geo.rearAxle.x + Math.sqrt(k)); }
    arm += more;
    // and behind whatever hangs down there: a mudguard that reaches past the lamp, a silencer end
    const dy = c.h * 0.88 * Math.cos(tilt), slope = Math.tan(tilt); let past = 0; const xp = b.min.x + (c.dx ?? 0.035) - arm;
    for (const p of model.parts) if (shown(p) && p !== tail && !under(p.object, model.rig.swingarm) && !SIGNAL.test(p.id)) for (const q of restPoints(model, p, 12000)) if (Math.abs(q.z) < c.w / 2 + 0.006 && q.y < y0 + 0.02 && q.y > y0 - dy - 0.006 && q.x < x0 + 0.1) past = Math.max(past, xp + slope * (q.y - y0) - q.x + 0.008);
    arm += Math.min(past, 0.16);
  }
  const g = P.tailTidy({ w: c.w, h: c.h, text, reach: arm, drop, tilt });
  g.position.set(b.min.x + (c.dx ?? 0.035), b.min.y + (c.dy ?? 0), 0);
  if (hung.length) { // a bar between the stalks, on a stem from the arm
    const pts = hung.flatMap((p) => restPoints(model, p)), z = Math.min(...pts.map((q) => Math.abs(q.z))), root = pts.filter((q) => Math.abs(q.z) < z + 0.004), at = new THREE.Box3().setFromPoints(root).getCenter(V3()).sub(g.position);
    g.add(P.signalBar({ x: at.x, y: at.y, half: z + 0.003, to: V3(0.02, 0.012, 0) }));
  }
  if (c.carrier) g.add(P.lampCarrier(c.carrier.map(([x, y, h, w]) => [x - g.position.x, y - g.position.y, h, w]))); // the stock holder carried the lamp too
  ctx.add({ id: 'am_plate', name: c.label, group: 'bodywork', object: into(model, parent, g), parent, explode: [-0.35, 0, 0], info: info(c, { spec: `${Math.round(c.w * 1000)} × ${Math.round(c.h * 1000)} mm plate` }) });
}

// ── mudguards ────────────────────────────────────────────────────────────────
function fender(ctx, c) {
  const { model } = ctx, stock = find(model, /^front_?fender$/i); ctx.hide(stock.map((p) => p.id)); if (c.kind === 'none') return;
  const g = model.geometry, tyres = model.parts.filter((p) => shown(p) && /tyre|tire/.test(p.id) && under(p.object, model.rig.frontWheel)), slider = model.rig.forkSlider; if (!tyres.length) return;
  let R = 0, half = 0; for (const p of tyres) for (const q of restPoints(model, p, 6000)) { R = Math.max(R, Math.hypot(q.x - g.frontAxle.x, q.y - g.frontAxle.y)); half = Math.max(half, Math.abs(q.z)); }
  // inside of the fork legs beside the tyre
  let leg = 0.2; const ax = g.rakeDeg * Math.PI / 180; for (const p of model.parts) if (!p.runtime && /^fork_(slider|inner|outer|guard)/.test(p.id) && under(p.object, slider)) for (const q of restPoints(model, p, 2500)) if (Math.hypot(q.x - g.frontAxle.x, q.y - g.frontAxle.y) < R + 0.06) leg = Math.min(leg, Math.abs(q.z));
  const w = Math.max(half + 0.005, Math.min(half + 0.009, leg - 0.004)), along = R * 0.72, m = { at: 72, x: -Math.sin(ax) * along, y: Math.cos(ax) * along, z: leg + 0.012 }, m2 = { at: 148, x: -Math.sin(ax) * along * (c.stay ?? 0.45), y: Math.cos(ax) * along * (c.stay ?? 0.45), z: leg + 0.012 };
  const o = P.lowFender({ R: R + 0.026, half: w, from: c.from ?? 38, to: c.to ?? 168, mounts: [m, m2], mat: bodyMat(model, /^front_?fender$/i) }); o.position.set(g.frontAxle.x, g.frontAxle.y, 0);
  ctx.add({ id: 'am_front_fender', name: c.label, group: 'bodywork', object: into(model, slider, o), parent: slider, explode: [0.36, 0.1, 0], info: info(c, { paintZone: 'm' }) });
}

// ── luggage ──────────────────────────────────────────────────────────────────
/** Half a strap across the bike at `x`: from the middle over whatever is highest (`over`) down to a bag top at |z| = zEnd. */
function strapOver(over, x, zEnd, yEnd, s) {
  const pts = [], w = 0.012;
  for (let i = 0; i <= 60; i++) { const z = zEnd * i / 60, ys = [-w, 0, w].map((d) => over(x + d, s * z)).filter((y) => y != null); if (i === 60) pts.push([z, yEnd + 0.002]); else if (ys.length) pts.push([z, Math.max(...ys) + 0.004]); }
  // taut webbing = the upper hull of those points and their mirror image
  const all = [...pts.slice(1).reverse().map(([z, y]) => [-z, y]), ...pts], hull = [];
  for (const q of all) { while (hull.length > 1) { const [a, b] = hull.slice(-2); if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) < 0) break; hull.pop(); } hull.push(q); }
  const half = hull.filter(([z]) => z > 1e-6), y0 = (() => { const a = [...hull].reverse().find(([z]) => z <= 1e-6), b = half[0]; return a[1] + (b[1] - a[1]) * (0 - a[0]) / (b[0] - a[0] || 1); })();
  const rows = [[0.0008, y0], ...half].map(([z, y]) => [[-w, 0], [w, 0], [w, 0.003], [-w, 0.003]].map(([a, b]) => V3(a, y + b, s * z)));
  const m = new THREE.Mesh(new GeoBuilder().grid(rows, { closedV: true, flip: s > 0 }).build(), P.canvasMat(0x111214)); m.name = 'strap'; return m;
}
function luggage(ctx, c) {
  const { model } = ctx, seats = seatParts(model), sb = seats.length ? restBox(model, ...seats) : restBox(model, model.partById.get('am_seat')), rack = model.partById.get('am_rear_rack') || model.parts.find((p) => shown(p) && /rear_rack/.test(p.id)), rb = rack && restBox(model, rack);
  if (c.kind === 'panniers') {
    const x = c.x ?? sb.min.x + 0.12, l = c.l ?? 0.32, h = c.h ?? 0.25, top = c.y ?? sb.min.y + 0.01;
    const saddle = surfaceOf(model, model.parts.filter((p) => shown(p) && (/seat|side_?(cover|panel)|^tail|cowl|fairing|rack|pillion|subframe|grab|tool_bag|rear_?fender/i.test(p.id)) && !under(p.object, model.rig.steer) && !under(p.object, model.rig.swingarm)));
    for (const side of ['left', 'right']) {
      const s = side === 'left' ? -1 : 1; let z = reach(model, x - l / 2 - 0.03, x + l / 2 + 0.03, top - h - 0.02, top + 0.03, s, (p) => under(p.object, model.rig.rearWheel) && /rim|spoke|hub|tube/.test(p.id)) + 0.014;
      // side covers are drawn with long triangles, so their bulge is sampled between the vertices too
      const panel = surfaceOf(model, find(model, /side_?(cover|panel)|tail|fairing|cowl/, (p) => shown(p) && !under(p.object, model.rig.steer)), s);
      for (let i = -8; i <= 8; i++) for (let j = 0; j <= 12; j++) { const q = panel(x + i / 16 * (l + 0.03), top - j / 12 * (h + 0.01)); if (q != null) z = Math.max(z, q + 0.008); }
      const g = P.pannier({ l, h, d: c.d ?? 0.115, color: c.color }); if (s < 0) flipZ(g);
      g.position.set(x, top, s * z);
      // webbing over the seat, pulled taut from one bag to the other
      for (const dx of [-0.3, 0.3]) g.add(strapOver(saddle, x + dx * l, z + 0.03, top, s).translateX(dx * l).translateY(-top).translateZ(-s * z));
      ctx.add({ id: `am_pannier_${side}`, name: `${c.label} (${side})`, group: 'bodywork', object: g, parent: model.root, explode: [-0.1, 0, s * 0.45], info: info(c, { spec: `${Math.round(l * h * (c.d ?? 0.115) * 1000)} L per side (volume of the modelled bag)` }) });
    }
    return;
  }
  let g, x, y;
  if (c.kind === 'roll') {
    const on = surfaceOf(model, [...seats, rack, one(model, /^grab_rail$/, shown)].filter(Boolean)), r = c.r ?? 0.095; x = c.x ?? sb.min.x + 0.12; y = -Infinity;
    // a cylinder set down on whatever lies under it, pressed in by 6 mm and flattened a little by the straps
    const len = c.len ?? 0.46; for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) { const dx = i / 16 * r, s = on(x + dx, j / 16 * (len / 2 - 0.03)); if (s != null) y = Math.max(y, s + 0.9 * Math.sqrt(r * r - dx * dx) - 0.006); }
    g = P.rollBag({ r, len, color: c.color });
  } else {
    if (rb && c.kind === 'crate' && c.hide) ctx.hide(c.hide.filter((id) => model.partById.has(id)));
    x = c.x ?? (rb ? (rb.min.x + rb.max.x) / 2 : sb.min.x - 0.1); y = c.y ?? (rb ? rb.max.y : sb.max.y);
    if (rb) { const top = surfaceOf(model, [rack]), l = c.l ?? 0.3; let t = -Infinity; for (let dx = -l / 2; dx <= l / 2; dx += 0.008) for (let z = -0.1; z <= 0.1; z += 0.008) { const s = top(x + dx, z); if (s != null) t = Math.max(t, s); } if (Number.isFinite(t)) y = t; }
    g = c.kind === 'crate' ? P.crate({ l: c.l, w: c.w, h: c.h }) : P.topCase({ l: c.l, w: c.w, h: c.h });
  }
  g.position.set(x, y + 0.001, 0);
  ctx.add({ id: `am_${c.kind}`, name: c.label, group: 'bodywork', object: g, parent: model.root, explode: [-0.2, 0.4, 0], info: info(c) });
}

// ── moped carburettor ────────────────────────────────────────────────────────
function carburettor(ctx, c) {
  const { model } = ctx, carb = one(model, /^carburettor$/); if (!carb) return;
  const b = restBox(model, carb), at = V3(...(c.at || [b.min.x + 0.004, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2]));
  if (c.scale) { // a bigger carburettor on the stock manifold: grows away from the flange
    const o = carb.object, k = c.scale, inv = restMatrix(model, carb.parentObject).invert(), root = V3(b.max.x, (b.min.y + b.max.y) / 2, b.min.z), pivot = root.clone().applyMatrix4(inv), d = pivot.clone().sub(carb.basePos).multiplyScalar(1 - k), s0 = o.scale.clone();
    carb.basePos.add(d); o.position.add(d); o.scale.multiplyScalar(k); at.sub(root).multiplyScalar(k).add(root);
    ctx.undo(() => { carb.basePos.sub(d); o.position.sub(d); o.scale.copy(s0); });
  }
  if (c.hose) { // the filter stands clear of the float bowl on a short hose from the inlet, in place of the rubber to the filter box
    const k = c.scale || 1, root = V3(b.max.x, (b.min.y + b.max.y) / 2, b.min.z), inlet = V3(b.min.x + c.hose.inlet[0], b.min.y + c.hose.inlet[1], b.min.z + c.hose.inlet[2]).sub(root).multiplyScalar(k).add(root), out = V3(-Math.cos(c.turn), 0, Math.sin(c.turn));
    at.copy(inlet).add(V3(...c.hose.to));
    const pts = [inlet.clone().add(V3(0.006, 0, 0)), inlet.clone().add(V3(-0.008, 0.001, 0.002)), at.clone().addScaledVector(out, -0.012), at.clone().addScaledVector(out, 0.003)];
    ctx.add({ id: 'am_filter_hose', name: 'Filter hose', group: 'fuel', object: into(model, carb.parentObject, bentTube(pts, 0.0125, { bendRadius: 0.012, material: M.rubber, name: 'hose' })), parent: carb.parentObject, explode: [-0.12, 0.02, 0.08], info: info(c) });
    const old = find(model, /^intake_manifolds$/).flatMap((p) => ownMeshes(p)).filter((o) => o.visible && o.material === M.rubber); for (const o of old) o.visible = false; ctx.undo(() => { for (const o of old) o.visible = true; });
  }
  const f = P.coneFilter({ r0: c.r0 ?? 0.025, r1: 0.018, len: c.len ?? 0.056, color: c.color ?? 0xa01818 });
  ctx.hide(find(model, /^air_filter$/).map((p) => p.id));
  f.position.copy(at); if (c.turn) f.rotation.y = c.turn;
  ctx.add({ id: 'am_cone_filter', name: c.label, group: 'fuel', object: into(model, carb.parentObject, f), parent: carb.parentObject, explode: [-0.2, 0.02, 0.12], info: info(c) });
}

// ── stickers ─────────────────────────────────────────────────────────────────
const CC = { xr650r: 650, xr650l: 650, xt600: 600, dr650se: 650, nx650: 650, tomos_apn6: 50, tomos_a35: 50, sm610: 610, sx125: 125, vit401g1: 401, fz6: 600, vit401g2: 401, f900xr: 900 };
/** One sticker per side, laid on the flattest free stretch of the tank or a panel, clear of the race number. */
function stickers(ctx, c) {
  if (typeof document === 'undefined') return;
  const { model } = ctx, S = P.STICKERS[c.kind], size = c.size ?? (/^tomos/.test(model.id) ? 0.78 : 1), Z = zonesOf(model.id), num = ctx.number ? numberSpot(model, Z) : null;
  const mat = P.stickerMat(c.kind, String(CC[model.id] || '')), list = [...idsIn(model, Z.t), ...idsIn(model, Z.p), ...model.parts.filter((p) => p.id === 'am_fuel_tank').map((p) => p.id)].map((id) => model.partById.get(id)).filter((p) => shown(p) && !/headlight|mask|cowl|guard/i.test(p.id));
  // whatever can hang over a panel: any part of the bike itself, but not what turns with the bar
  const all = new THREE.Box3(); for (const p of list) all.union(restBox(model, p));
  const cover = [...new Set([...list, ...model.parts.filter((p) => shown(p) && !under(p.object, model.rig.steer) && !under(p.object, model.rig.swingarm) && /bodywork|frame|cooling|fuel|electrical/.test(p.group) && restBox(model, p).intersectsBox(all))])];
  for (const side of ['left', 'right']) {
    const s = side === 'left' ? -1 : 1, outer = surfaceOf(model, cover, s), print = surfaceOf(model, list, s, (o) => o.visible && o.material.map && o.material.transparent), faces = new Map(); let best = null, w, h;
    for (const k of [1, 0.75, 0.55]) { // smaller where nothing bigger fits
      if (best) break; w = S.w * size * k; h = S.h * size * k;
      for (const p of list) {
        const b = restBox(model, p); if (b.max.x - b.min.x < w || b.max.y - b.min.y < h) continue;
        const z = faces.get(p) || surfaceOf(model, [p], s), nx = Math.max(12, Math.ceil((b.max.x - b.min.x - w) / 0.03)), ny = Math.max(8, Math.ceil((b.max.y - b.min.y - h) / 0.03));
        faces.set(p, z);
        for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
          const x = b.min.x + w / 2 + (b.max.x - b.min.x - w) * i / nx, y = b.min.y + h / 2 + (b.max.y - b.min.y - h) * j / ny;
          if (num && Math.abs(x - num.x) < num.r + w / 2 && Math.abs(y - num.y) < num.r + h / 2) continue;
          if (Z.badge && x + w / 2 > Z.badge[0] && x - w / 2 < Z.badge[1] && y + h / 2 > Z.badge[2] && y - h / 2 < Z.badge[3]) continue;
          const mid = z(x, y); if (mid == null || outer(x, y) > mid + 0.002) continue; // behind another panel nobody sees it
          const q = []; for (const u of [-0.55, -0.28, 0, 0.28, 0.55]) for (const v of [-0.55, 0, 0.55]) q.push(z(x + u * w, y + v * h)); if (q.some((d) => d == null || d < 0.02)) continue;
          if ([-0.55, 0, 0.55].some((u, a) => [-0.55, 0, 0.55].some((v, d) => outer(x + u * w, y + v * h) > q[a * 6 + d] + 0.002))) continue;
          // how far the surface leaves its own plane, plus how much it leans away from the side view
          const du = (q[13] - q[1]) / (w * 1.1), dv = (q[8] - q[6]) / (h * 1.1); let e = 0; [-0.55, -0.28, 0, 0.28, 0.55].forEach((u, a) => [-0.55, 0, 0.55].forEach((v, d) => { e = Math.max(e, Math.abs(q[a * 3 + d] - q[7] - du * u * w - dv * v * h)); }));
          const cost = e * 1000 + (Math.abs(du) + Math.abs(dv)) * 5 + (p.id === list[0].id ? 0 : 1.5) + ([-0.5, -0.25, 0, 0.25, 0.5].some((u) => [-0.5, -0.25, 0, 0.25, 0.5].some((v) => print(x + u * w, y + v * h) != null)) ? 8 : 0); // not over the maker's own lettering
          if (!best || cost < best.cost) best = { cost, x, y, z, part: p };
        }
      }
    }
    if (!best) continue;
    const { x, y, z, part } = best, rows = [], nu = 16, nv = 10;
    for (let j = 0; j <= nv; j++) { const row = []; for (let i = 0; i <= nu; i++) { const px = x + s * (i / nu - 0.5) * w, py = y + (0.5 - j / nv) * h; row.push(V3(px, py, s * ((z(px, py) ?? z(x, y)) + 0.0007))); } rows.push(row); }
    ctx.add({ id: `am_sticker_${side}`, name: `${c.label} (${side})`, group: 'bodywork', object: into(model, part.parentObject, P.stickerPatch(rows, mat)), parent: part.parentObject, explode: [(part.explode?.[0] || 0) * 1, part.explode?.[1] || 0, (part.explode?.[2] || 0) + s * 0.08], explodeDelay: part.explodeDelay, info: info(c, { spec: `${Math.round(w * 1000)} × ${Math.round(h * 1000)} mm` }) });
  }
}

// ── 17-inch road wheels ──────────────────────────────────────────────────────
const WHEEL_BITS = /_(tire|tyre|rim|spokes|inner_tube|rim_lock|valve)$/;
function wheelset(ctx, c) {
  const { model } = ctx, g = model.geometry, d = {}, old = {};
  for (const [end, node, spec] of [['front', model.rig.frontWheel, c.front], ['rear', model.rig.rearWheel, c.rear]]) {
    const parts = model.parts.filter((p) => !p.runtime && under(p.object, node) && WHEEL_BITS.test(p.id)), hub = one(model, new RegExp(`^${end}_hub$`)), hb = restPoints(model, hub, 5000), axle = end === 'front' ? g.frontAxle : g.rearAxle;
    const rad = Math.max(...hb.map((q) => Math.hypot(q.x - axle.x, q.y - axle.y))), rim = hb.filter((q) => Math.hypot(q.x - axle.x, q.y - axle.y) > rad - 0.004).map((q) => q.z), z0 = Math.min(...rim), z1 = Math.max(...rim);
    const w = spokeWheel({ rimInch: 17, rimWidth: spec.rim, tireSize: spec.tyre, knobby: false, spokes: 36, hubLength: 0.12, flangeDia: rad * 2, flangeSpacing: Math.max(0.03, z1 - z0 - 0.005), flangeOffset: (z0 + z1) / 2, rimLocks: 0, valveStem: true, rimMaterial: ctx.rim && ctx.rim.id !== 'oem' ? rimMaterial(ctx.rim) : M.anodizedBlack });
    ctx.hide(parts.map((p) => p.id));
    d[end] = (end === 'front' ? g.frontWheelRadius : g.rearWheelRadius) - w.userData.radius; old[end] = end === 'front' ? g.frontWheelRadius : g.rearWheelRadius;
    for (const [id, names, label, group] of [['tyre', ['tire'], `${spec.tyreName} ${spec.tyre}`, 'wheels'], ['rim', ['rim', 'nipples', 'valve'], `17 × ${spec.rim} rim`, 'wheels'], ['spokes', ['spokes'], 'Spokes', 'wheels']]) {
      const o = new THREE.Group(); o.name = `sm_${id}`; for (const n of names) { const k = w.getObjectByName(n); if (k) o.add(k); }
      const s = end === 'front' ? 1 : -1; ctx.add({ id: `am_${end}_${id}`, name: `${label} (${end})`, group, object: o, parent: node, explode: [s * (id === 'tyre' ? 0.32 : 0.18), 0, id === 'tyre' ? 0.32 : 0.16], info: info(c, { rimBody: id === 'rim' }) });
    }
  }
  // the bike sits lower on the smaller wheels: once every part is fitted, everything hangs in one stance group below the root
  ctx.stance(() => {
  const pitch = Math.atan2(d.rear - d.front, g.wheelbase), st = new THREE.Group(); st.name = '__stance'; st.userData.stance = true;
  const kids = [...model.root.children]; model.root.add(st); for (const k of kids) st.add(k);
  st.rotation.z = -pitch; st.position.y = -d.rear + (g.rearAxle.y - g.rearAxle.y * Math.cos(pitch)); st.position.x = g.rearAxle.x - (g.rearAxle.x * Math.cos(pitch) + g.rearAxle.y * Math.sin(pitch)); st.updateMatrix();
  const keys = ['frontAxle', 'rearAxle', 'swingarmPivot', 'seat', 'footpeg', 'grip', 'headlight', 'tailLight', 'exhaustOutlet'], saved = Object.fromEntries(keys.filter((k) => g[k]?.isVector3).map((k) => [k, g[k].clone()])), com = g.comHeight;
  for (const k of Object.keys(saved)) g[k].applyMatrix4(st.matrix);
  g.frontWheelRadius -= d.front; g.rearWheelRadius -= d.rear; if (Number.isFinite(com)) g.comHeight = com - (d.front + d.rear) / 2;
  model.stance = st;
  return () => {
    for (const k of [...st.children]) model.root.add(k); model.root.remove(st); model.stance = null;
    for (const [k, v] of Object.entries(saved)) g[k].copy(v); g.frontWheelRadius = old.front; g.rearWheelRadius = old.rear; g.comHeight = com;
  };
  });
}

/** choice.visual → fitter. `shop:` keeps them apart from the older generators in slots.js. */
export const SHOP_FIT = {
  'shop:bars': bars, 'shop:mirrors': mirrors, 'shop:mirrors-off': (ctx) => ctx.hide(find(ctx.model, MIRROR).map((p) => p.id)),
  'shop:grips': grips, 'shop:levers': levers, 'shop:screen': screens, 'shop:seat-cowl': seatCowl, 'shop:seat': benchSeat,
  'shop:crash': crashBars, 'shop:axle': axleBobbins, 'shop:lamp-yellow': lampYellow, 'shop:lamp-guard': lampGrille, 'shop:lamp-aux': auxLamps,
  'shop:signals': signals, 'shop:plate': platePart, 'shop:fender': fender, 'shop:luggage': luggage, 'shop:carb': carburettor, 'shop:wheels': wheelset, 'shop:stickers': stickers,
};
/** Fitting order: a part that moves or replaces others goes first. */
export const FIT_ORDER = ['wheels', 'tank', 'guards', 'bars', 'seat', 'fender', 'rack', 'handguards', 'mirrors', 'plate', 'signals', 'stickers'];
