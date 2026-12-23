// ─────────────────────────────────────────────────────────────────────────────
// SLOT CONTRACT — runtime side (see ARCHITECTURE.md "Configurator & slots").
//
// A bike module MAY expose `model.slots` (all optional, bike-root space, metres):
//   exhaust:     { side:'right'|'left'|'both', headerExit:{pos,dir}, canMount:{pos,dir,up}, stockNodes:[partIds],
//                  headerNodes?:[partIds], linkNodes?:[partIds], headerPath?:Vector3[], headerPaths?:[{points,kind,side}],
//                  ports?:[{pos,dir}], cans?:[{side, headerExit, canMount, stockNodes}] }   // cans[] for twin silencers
//   rims:        { materialsFront:[Material], materialsRear:[Material] } | { setRimFinish(finish|null) }
//   tyres:       { setTyre(spec|null) } | { frontTyrePartId, rearTyrePartId, frontRimWidth?, rearRimWidth? }
//   accessories: { [groupId]: { attach(choice, ctx) → {objects, hide} } | { partIds:[...] } }
//   paint:       { setScheme(index) }
// resolveSlots(model) merges what the bike declares with slots INFERRED from part ids / groups / geometry (so all
// five current bikes work without bike-side changes); missing slots resolve to null and the configurator degrades
// gracefully (option shown, visual unchanged, note in the UI).
//
// applyConfig(model, slots, cfg, ctx) applies one configuration idempotently (every change is reversible: stock
// parts are hidden, never deleted; runtime parts are registered with addPart-compatible records so explode, the
// inspector and the parts tree can see them).
// ─────────────────────────────────────────────────────────────────────────────
import { a35Slots } from '../bikes/tomos_a35/workshop.js';
import { apnSlots } from '../bikes/tomos_apn6/workshop.js';
import { sm610Slots } from '../bikes/sm610/workshop.js';
import * as THREE from 'three';
import { lathe, tire as tirePrim } from '../core/primitives.js';
import { M } from '../core/materials.js';
import { buildExhaustSystem } from '../core/aftermarket/exhaust.js';
import { exhaustVisualSpec } from '../core/aftermarket/visual.js';
import { handguard, guardFit, bashPlate, rearRack } from '../core/aftermarket/accessories.js';
import { plasticMat, rimMaterial } from '../core/aftermarket/materials.js';
import { zonesOf } from './custom.js';
import { needsShop, ownMeshes, shop } from './shop.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4();

// ── geometry helpers (bike-root space) ───────────────────────────────────────
function rootMatrix(model, obj) {
  model.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.root.matrixWorld).invert();
  return new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
}
/** vertices of a part's meshes in root space (subsampled to ≤ max) */
export function partPoints(model, part, max = 6000) {
  const pts = [];
  const meshes = [];
  part.object.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o); });
  const total = meshes.reduce((a, m) => a + m.geometry.attributes.position.count, 0) || 1;
  const step = Math.max(1, Math.floor(total / max));
  for (const m of meshes) {
    const mat = rootMatrix(model, m), pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += step) pts.push(V3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mat));
  }
  return pts;
}
export function partBox(model, part) { return new THREE.Box3().setFromPoints(partPoints(model, part, 3000)); }

/** principal axis by power iteration on the covariance */
function pca(pts) {
  const c = pts.reduce((a, p) => a.add(p), V3()).divideScalar(Math.max(1, pts.length));
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) { const d = [p.x - c.x, p.y - c.y, p.z - c.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j]; }
  let v = V3(1, 0.1, 0.05).normalize();
  for (let k = 0; k < 40; k++) v = V3(C[0][0] * v.x + C[0][1] * v.y + C[0][2] * v.z, C[1][0] * v.x + C[1][1] * v.y + C[1][2] * v.z, C[2][0] * v.x + C[2][1] * v.y + C[2][2] * v.z).normalize();
  return { c, a: v };
}

const ids = (model, re, filter = () => true) => model.parts.filter((p) => re.test(p.id) && filter(p)).map((p) => p.id);
const isUnder = (obj, node) => { for (let o = obj; o; o = o.parent) if (o === node) return true; return false; };

// ── inference ────────────────────────────────────────────────────────────────
const CAN_RE = /silencer|muffler|spark_arrest|end_cap|tail_?pipe/;
const CAN_BODY_RE = /silencer|muffler/;
const CAN_EXCL = /bracket|guard|shield|protect|stay|band|clamp|hanger|mount/;
const LINK_RE = /link/;
const HEADER_RE = /header|collector|mid_?pipe|ex_pipe|exhaust_pipe|heat_shield|pipe_guard|exhaust_clamp|clamps?$|protector|head_?pipe/;

function inferExhaust(model) {
  const exParts = model.parts.filter((p) => p.group === 'exhaust' || CAN_BODY_RE.test(p.id));
  if (!exParts.length) return null;
  const bodies = exParts.filter((p) => CAN_BODY_RE.test(p.id) && !CAN_EXCL.test(p.id));
  if (!bodies.length) return null;
  const canIds = exParts.filter((p) => CAN_RE.test(p.id)).map((p) => p.id);
  const cans = bodies.map((p) => {
    const pts = partPoints(model, p);
    const { c, a } = pca(pts);
    if (a.x > 0) a.negate(); // gas flows rearwards
    let tmin = Infinity, tmax = -Infinity, rmax = 0;
    const rs = [];
    for (const q of pts) { const d = q.clone().sub(c), t = d.dot(a); tmin = Math.min(tmin, t); tmax = Math.max(tmax, t); rs.push(d.addScaledVector(a, -t).length()); }
    rs.sort((x, y) => x - y); rmax = rs[Math.floor(rs.length * 0.95)] || 0.05;
    const front = c.clone().addScaledVector(a, tmin);
    const up = V3(0, 1, 0).addScaledVector(a, -a.y).normalize();
    const side = c.z < -0.02 ? 'left' : 'right';
    return { side, partId: p.id, centre: c, headerExit: { pos: front, dir: a.clone() }, canMount: { pos: c.clone(), dir: a.clone(), up, length: tmax - tmin, od: 2 * rmax }, stockNodes: [p.id] };
  });
  // attach the other can-related parts (spark arrestor, bracket) to the nearest can
  for (const id of canIds) {
    if (cans.some((k) => k.stockNodes.includes(id))) continue;
    const b = partBox(model, model.partById.get(id)).getCenter(V3());
    let best = cans[0], bd = Infinity;
    for (const k of cans) { const d = k.centre.distanceTo(b); if (d < bd) { bd = d; best = k; } }
    best.stockNodes.push(id);
  }
  const linkNodes = exParts.filter((p) => LINK_RE.test(p.id) && !canIds.includes(p.id)).map((p) => p.id);
  const headerNodes = exParts.filter((p) => !canIds.includes(p.id) && !linkNodes.includes(p.id) && (HEADER_RE.test(p.id) || /pipe|shield|clamp/.test(p.id))).map((p) => p.id);
  // stock routing: meshes that carry a sampled centreline (primitives.headerPipe / tube set userData.path)
  const headerPaths = [];
  for (const id of [...headerNodes, ...linkNodes]) {
    const part = model.partById.get(id);
    const found = [];
    part.object.traverse((o) => { if (Array.isArray(o.userData.path) && o.userData.path.length >= 2) found.push(o); });
    // prefer the deepest carrier of a path (headerPipe() puts the same centreline on the group and its pipe mesh)
    const leaves = found.filter((o) => !found.some((q) => q !== o && isUnder(q, o)));
    for (const o of leaves) {
      const mat = rootMatrix(model, o);
      const points = o.userData.path.map((p) => (p.isVector3 ? p.clone() : V3(...p)).applyMatrix4(mat));
      const end = points[points.length - 1];
      headerPaths.push({ partId: id, kind: linkNodes.includes(id) ? 'link' : (/shield|guard|clamp/.test(id) ? 'other' : 'header'), points, side: end.z < -0.02 ? 'left' : 'right' });
    }
  }
  const ports = headerPaths.filter((p) => p.kind === 'header').map((p) => ({ pos: p.points[0].clone(), dir: p.points[1].clone().sub(p.points[0]).normalize() }))
    .filter((p, i, arr) => arr.findIndex((q) => q.pos.distanceTo(p.pos) < 0.03) === i && p.pos.x > 0.6);
  const right = cans.find((k) => k.side === 'right') || cans[0];
  return {
    inferred: true,
    side: cans.length > 1 ? 'both' : right.side,
    cans,
    headerExit: right.headerExit, canMount: right.canMount, stockNodes: cans.flatMap((k) => k.stockNodes),
    headerNodes, linkNodes, headerPaths: headerPaths.filter((p) => p.kind !== 'other'), headerPath: headerPaths.find((p) => p.kind === 'header')?.points, ports,
  };
}

function inferWheel(model, re, exclude) {
  const out = { front: [], rear: [] };
  for (const p of model.parts) {
    if (p.group !== 'wheels' || !re.test(p.id) || exclude.test(p.id)) continue;
    const front = (model.rig.frontWheel && isUnder(p.object, model.rig.frontWheel)) || /front|fr_|_f$/.test(p.id);
    out[front ? 'front' : 'rear'].push(p.id);
  }
  return out;
}

function inferAccessories(model) {
  const bySide = (list) => {
    const r = { left: null, right: null };
    for (const id of list) { const b = partBox(model, model.partById.get(id)).getCenter(V3()); r[b.z < 0 ? 'left' : 'right'] ??= id; }
    return r;
  };
  const grips = bySide(ids(model, /grip|throttle_tube/, (p) => p.group === 'controls' && !/housing|heater/.test(p.id)));
  return {
    handguards: { partIds: ids(model, /hand_?guard|kn(uckle)?_guard|knuckle|brush_guard/), grips },
    skid: { partIds: ids(model, /skid|bash/) },
    rack: { partIds: ids(model, /(^|_)rack($|_)|carrier/) },
    tank: { partIds: ids(model, /(^|_)fuel_tank($|_(?!cap|tap|mount|cush|bracket|breath))|^tank($|_(decal|stripe|tape|graphic|emblem|mark|badge|pad))/, (p) => p.group === 'fuel' || p.group === 'bodywork') },
    seat: model.parts.find((p) => /^seat($|_)/.test(p.id))?.id || null,
  };
}

/** Merge the bike's declared slots with inferred ones. */
export function resolveSlots(model) {
  if (!model) return null;
  if (model.id === 'tomos_apn6') return apnSlots;
  if (model.id === 'tomos_a35') return a35Slots;
  if (model.id === 'sm610') return sm610Slots;
  // Keep complete workshop definitions in the bike's lazy-loaded module.
  if (model.completeSlots) return model.completeSlots;
  const declared = model.slots || {};
  const s = {};
  s.paint = declared.paint || null;
  s.exhaust = declared.exhaust ? normaliseExhaust(declared.exhaust, model) : safe(() => inferExhaust(model));
  s.rims = declared.rims || (() => { const w = inferWheel(model, /rim/, /lock|flap|tape|band|strip/); return w.front.length || w.rear.length ? { frontPartIds: w.front, rearPartIds: w.rear, inferred: true } : null; })();
  s.tyres = declared.tyres || (() => { const w = inferWheel(model, /tyre|tire/, /tube|flap|valve|press|lever/); return w.front.length || w.rear.length ? { frontTyrePartId: w.front[0], rearTyrePartId: w.rear[0], inferred: true } : null; })();
  s.accessories = { ...safe(() => inferAccessories(model)), ...(declared.accessories || {}) };
  return s;
}
const safe = (f) => { try { return f(); } catch (e) { console.warn('[config] slot inference failed', e); return null; } };
function normaliseExhaust(e, model) {
  const v = (p) => (p?.isVector3 ? p.clone() : Array.isArray(p) ? V3(...p) : V3());
  const can = (c) => ({ side: c.side || 'right', headerExit: { pos: v(c.headerExit?.pos), dir: v(c.headerExit?.dir || [-1, 0, 0]).normalize() }, canMount: { ...c.canMount, pos: v(c.canMount?.pos), dir: v(c.canMount?.dir || [-1, 0, 0]).normalize(), up: v(c.canMount?.up || [0, 1, 0]) }, stockNodes: c.stockNodes || [] });
  const cans = (e.cans || [e]).map(can);
  const fallback = safe(() => inferExhaust(model)) || {};
  const headerPaths = e.headerPaths || (e.headerPath ? [{ points: e.headerPath.map(v), kind: 'header', side: cans[0].side }] : fallback.headerPaths || []);
  return { ...e, cans, headerExit: cans[0].headerExit, canMount: cans[0].canMount, stockNodes: cans.flatMap((c) => c.stockNodes), headerNodes: e.headerNodes || fallback.headerNodes || [], linkNodes: e.linkNodes || fallback.linkNodes || [], headerPaths, ports: e.ports || fallback.ports || [] };
}

// ── reversible scene edits ───────────────────────────────────────────────────
/** Hide a part (group-level, so the picking styler's per-mesh visibility cannot bring it back). */
function hidePart(model, id, st) {
  const p = model.partById.get(id);
  if (!p || st.hidden.has(id)) return;
  const o = p.object;
  const mine = model.parts.some((q) => q !== p && isUnder(q.object, o)) ? ownMeshes(p) : null;
  if (mine) {
    // other parts hang on this one (grips on a handlebar): put away only its own meshes
    const undo = mine.map((m) => { const parent = m.parent, wrap = new THREE.Group(); wrap.name = `__cfgHidden_${id}`; wrap.visible = false; parent.add(wrap); wrap.add(m); return () => { parent.add(m); parent.remove(wrap); }; });
    st.hidden.set(id, () => { for (const u of undo) u(); });
  } else if (o.isMesh) {
    // wrap the mesh in an invisible identity group (a mesh's own .visible is owned by the picking styler)
    const parent = o.parent;
    const wrap = new THREE.Group(); wrap.name = `__cfgHidden_${id}`; wrap.visible = false;
    parent.add(wrap); wrap.add(o);
    st.hidden.set(id, () => { parent.add(o); parent.remove(wrap); });
  } else {
    const was = o.visible; o.visible = false;
    st.hidden.set(id, () => { o.visible = was; });
  }
  p.configHidden = true; // UI hint: replaced by a configured part
}
function unhideAll(model, st, keep = new Set()) {
  for (const [id, undo] of [...st.hidden]) { if (keep.has(id)) continue; undo(); st.hidden.delete(id); const p = model.partById.get(id); if (p) delete p.configHidden; }
}

/** Register a runtime part after finalize() (same record shape addPart/finalize produce). */
export function registerRuntimePart(model, { id, name, group, object, parent = null, explode = [0, 0, 0], explodeDelay = 0, info = {} }) {
  if (model.partById.has(id)) unregisterRuntimePart(model, id);
  model.addPart({ id, name, group, object, parent, explode, explodeDelay, info: { ...info, runtime: true } });
  const rec = model.partById.get(id);
  rec.basePos.copy(object.position);
  model.root.updateMatrixWorld(true);
  const rel = new THREE.Matrix4().multiplyMatrices(_m.copy(model.root.matrixWorld).invert(), rec.parentObject.matrixWorld);
  const q = new THREE.Quaternion(), s = V3(); rel.decompose(V3(), q, s);
  rec.explodeLocal.set(explode[0], explode[1], explode[2]).applyQuaternion(q.invert()).divide(s);
  rec.runtime = true;
  // follow the current explode amount
  const t = model.explodeT || 0, d = explodeDelay || 0;
  let k = THREE.MathUtils.clamp((t - d) / Math.max(1e-3, 1 - d), 0, 1); k = k * k * (3 - 2 * k);
  rec.k = k;
  object.position.copy(rec.basePos).addScaledVector(rec.explodeLocal, k);
  return rec;
}
export function unregisterRuntimePart(model, id) {
  const rec = model.partById.get(id);
  if (!rec) return;
  rec.object.parent?.remove(rec.object);
  rec.object.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
  model.partById.delete(id);
  const i = model.parts.indexOf(rec); if (i >= 0) model.parts.splice(i, 1);
}

function stateOf(model) {
  model.userData ??= {};
  return (model.userData.__cfg ??= { hidden: new Map(), runtime: new Map(), applied: {}, undo: {} });
}
function clearCategory(model, st, cat) {
  for (const id of st.runtime.get(cat) || []) unregisterRuntimePart(model, id);
  st.runtime.delete(cat);
  const u = st.undo[cat]; if (u) { u(); delete st.undo[cat]; }
}
function addRuntime(model, st, cat, def) {
  // an oversize tank and the moulded knuckle guards wear the bike's colours like the parts they replace
  if (def.id === 'am_fuel_tank') def.info = { paintZone: 't', ...def.info };
  registerRuntimePart(model, def);
  if (!st.runtime.has(cat)) st.runtime.set(cat, []);
  st.runtime.get(cat).push(def.id);
}

// ── can fit search (slot.exhaust.fit) ────────────────────────────────────────
// A bike may declare `exhaust.fit = { clearance, pitch:[deg], toe:[deg], ignore:[partIds] }`: every generated can is
// then swung about its slip joint (pitch = outlet up, toe = outlet outboard; the inlet sleeve stays on the pipe) to
// the candidate closest to the declared line that keeps `clearance` to every other visible part, at rest and with
// the swingarm-mounted parts (wheel, disc, caliper, chain guard …) at full rear wheel travel. Candidates are tried in
// order of |pitch| + |toe|; when none is clear the one with the most clearance wins and the caller adds a note.

/** root-space rotation (about the pivot, about +Z) that takes the swingarm from the current pose to `travel` */
function swingDelta(model, travel) {
  const g = model.geometry;
  if (!g?.swingarmPivot || !g?.rearAxle) return 0;
  const L = Math.hypot(g.swingarmPivot.x - g.rearAxle.x, g.swingarmPivot.y - g.rearAxle.y);
  const yRest = Math.sin(Math.atan2(g.rearAxle.y - g.swingarmPivot.y, g.rearAxle.x - g.swingarmPivot.x)) * L;
  const y = (t) => Math.asin(THREE.MathUtils.clamp((yRest + t) / L, -1, 1));
  return y(model.state?.rearTravel || 0) - y(travel); // same maths as BikeModel.pose()
}

/** slice solid of a canister in its own frame: clearance(local point) > 0 outside */
function canisterSolid(can, sleeve = 0.075) {
  const pts = [];
  can.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(can.matrixWorld).invert();
  can.traverse((o) => {
    if (!o.isMesh || /badge|mountTab|mountBush|strap|bracket|stay|lug|hanger/i.test(o.name)) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pts.push(V3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m));
  });
  if (!pts.length) return null;
  let x0 = Infinity, x1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); }
  const N = 80, hy = new Float64Array(N), hz = new Float64Array(N), bin = (x) => Math.min(N - 1, Math.max(0, Math.floor((x - x0) / (x1 - x0) * N)));
  for (const p of pts) { const i = bin(p.x); hy[i] = Math.max(hy[i], Math.abs(p.y)); hz[i] = Math.max(hz[i], Math.abs(p.z)); }
  const lo = x0 + sleeve, rMax = Math.max(...hy, ...hz);
  return {
    x0, x1, rMax,
    clr(q) { // q in canister space
      const xc = Math.min(x1, Math.max(lo, q.x)), i = bin(xc), a = hy[i], c = hz[i];
      if (a <= 0 || c <= 0) return 1;
      const r = Math.hypot(q.y, q.z), th = Math.atan2(q.y, q.z);
      const dr = r - 1 / Math.sqrt((Math.cos(th) / c) ** 2 + (Math.sin(th) / a) ** 2), dx = q.x - xc;
      return dx === 0 ? dr : Math.hypot(dx, Math.max(0, dr));
    },
  };
}

/** Swing a generated can holder (root-space group) about its slip joint to the best clear position. */
function fitCan(model, holder, can, fit) {
  const canister = holder.getObjectByName('canister') || holder;
  holder.position.set(0, 0, 0); holder.quaternion.identity(); holder.updateMatrix();
  model.root.updateMatrixWorld(true);
  holder.updateMatrixWorld(true);
  const solid = canisterSolid(canister);
  if (!solid) return null;
  // the holder is not parented yet: its own space is bike-root space (it is added to model.root)
  const toRoot = holder.parent ? rootMatrix(model, canister) : canister.matrixWorld.clone(), toLocal = toRoot.clone().invert();
  const J = can.headerExit.pos.clone(), d = can.headerExit.dir.clone().normalize();
  const sgn = can.side === 'left' ? -1 : 1;
  const lat = V3().crossVectors(d, V3(0, 1, 0)).normalize(); // horizontal, ⟂ to the can axis
  // obstacle points near the can (root space); swingarm-mounted ones also at full travel
  const reach = solid.x1 + 0.03, box = new THREE.Box3().setFromPoints([J.clone(), J.clone().addScaledVector(d, reach)]).expandByScalar(solid.rMax + 0.05);
  const ignore = new Set(fit.ignore || []);
  const swingNode = model.rig?.swingarm;
  const piv = model.geometry?.swingarmPivot;
  const dRest = swingDelta(model, 0), dFull = swingDelta(model, model.geometry?.rearTravel || 0);
  const pts = [], ids = [], travel = [];
  const rot = (v, a) => { const x = v.x - piv.x, y = v.y - piv.y, c = Math.cos(a), s = Math.sin(a); return V3(piv.x + x * c - y * s, piv.y + x * s + y * c, v.z); };
  for (const p of model.parts) {
    if (p.group === 'exhaust' || p.id.startsWith('am_') || p.configHidden || ignore.has(p.id)) continue;
    let vis = true; for (let o = p.object; o && o !== model.root; o = o.parent) if (o.visible === false) { vis = false; break; }
    if (!vis) continue;
    const swing = !!(swingNode && piv && isUnder(p.object, swingNode));
    for (const v of partPoints(model, p, 2500)) {
      const poses = swing ? [[rot(v, dRest), 0], [rot(v, dFull), 1]] : [[v, 0]];
      for (const [w, t] of poses) if (box.containsPoint(w)) { pts.push(w); ids.push(p.id); travel.push(t); }
    }
  }
  const need = fit.clearance ?? 0.003;
  const cands = [];
  for (const pd of fit.pitch || [0]) for (const td of fit.toe || [0]) cands.push([pd, td, Math.abs(pd) + Math.abs(td)]);
  cands.sort((a, b) => a[2] - b[2]);
  const R = new THREE.Quaternion(), Rinv = new THREE.Quaternion(), M = new THREE.Matrix4(), q = V3();
  let best = null;
  for (const [pd, td] of cands) {
    // pitch about d × up raises the outlet for either side; toe about +Y moves a rearward outlet towards +Z
    R.setFromAxisAngle(lat, pd * Math.PI / 180).premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), sgn * td * Math.PI / 180 * Math.sign(-d.x || 1)));
    Rinv.copy(R).invert();
    // root point → undo the candidate rotation about J → canister space
    M.copy(toLocal).multiply(new THREE.Matrix4().makeTranslation(J.x, J.y, J.z)).multiply(new THREE.Matrix4().makeRotationFromQuaternion(Rinv)).multiply(new THREE.Matrix4().makeTranslation(-J.x, -J.y, -J.z));
    let min = Infinity, at = -1;
    for (let i = 0; i < pts.length; i++) {
      const c = solid.clr(q.copy(pts[i]).applyMatrix4(M));
      if (c < min) { min = c; at = i; if (best && min <= best.clearance && min < need) break; }
    }
    if (!best || min > best.clearance) best = { pitch: pd, toe: td, clearance: min, partId: ids[at], travel: !!travel[at], q: R.clone() };
    if (min >= need) { best = { pitch: pd, toe: td, clearance: min, partId: ids[at], travel: !!travel[at], q: R.clone() }; break; }
  }
  if (!best) return null;
  holder.quaternion.copy(best.q);
  holder.position.copy(J).sub(J.clone().applyQuaternion(best.q));
  holder.updateMatrixWorld(true);
  holder.userData.fit = { pitchDeg: best.pitch, toeDeg: best.toe, clearanceMm: +(best.clearance * 1000).toFixed(1), nearest: best.partId };
  return best;
}

// ── appliers ─────────────────────────────────────────────────────────────────
function applyExhaust(model, slots, opt, st, notes) {
  const slot = slots.exhaust;
  st.outlet = null;
  if (slot && typeof slot.apply === 'function') {
    // bike-specific placement hook: apply(opt, ctx) → undo function (legacy) | { hide:[partIds], notes:[], undo? };
    // runtime parts go through ctx.register(def) so they are tracked, reported and removed like generated ones.
    const vis = opt?.visual || (opt ? exhaustVisualSpec(opt, { bikeSilencers: slot.cans?.length || 1 }) : null);
    const r = slot.apply(opt, { model, vis, notes, register: (def) => addRuntime(model, st, 'exhaust', def) });
    if (typeof r === 'function' || r == null) { st.undo.exhaust = r || null; return []; }
    if (r.outlet) st.outlet = V3(...r.outlet);
    st.undo.exhaust = r.undo || null; notes.push(...(r.notes || []));
    return r.hide || [];
  }
  if (!opt) return [];
  const vis = opt.visual || exhaustVisualSpec(opt, { bikeSilencers: slot?.cans?.length || 1 });
  if (vis.kind === 'stock') return [];
  if (vis.kind === 'sound-only') {
    notes.push(`${opt.name}: sound-only reference; the stock 3D exhaust is retained.`);
    return [];
  }
  if (!slot) { notes.push('No exhaust slot on this bike: sound changes, visual stays stock.'); return []; }
  const label = opt.virtual ? `${opt.name}` : `${opt.brand} ${String(opt.model || '').split(/[(,]/)[0].trim()}`;
  const sys = buildExhaustSystem(vis, slot, { label });
  notes.push(...sys.notes);
  if (slot.fit) {
    for (const o of sys.objects) {
      if (!/^am_exhaust_can/.test(o.id)) continue;
      const side = o.id.endsWith('_l') ? 'left' : 'right';
      const can = slot.cans.find((c) => c.side === side) || slot.cans[0];
      const r = safe(() => fitCan(model, o.object, can, slot.fit));
      if (r && r.clearance < (slot.fit.clearance ?? 0.003)) notes.push(`${label}: tight fit — ${(r.clearance * 1000).toFixed(1)} mm to ${r.partId}${r.travel ? ' at full rear travel' : ''}`);
    }
  }
  for (const o of sys.objects) {
    const ref = model.partById.get(o.replaces);
    addRuntime(model, st, 'exhaust', {
      id: o.id, name: o.name, group: 'exhaust', object: o.object, parent: model.root,
      explode: ref?.explode || [0, 0.1, 0.4], explodeDelay: ref?.explodeDelay || 0,
      info: { desc: `${opt.name}. ${opt.sound || ''}`.trim(), material: opt.materials || vis.canister.material, spec: `${Math.round(vis.canister.length * 1000)} mm × Ø${Math.round(vis.canister.od * 1000)} mm can · ${vis.canister.shape} · ${vis.endCap.type}${vis.endCap.discs ? ` (${vis.endCap.discs} discs)` : ''}`, source: opt.provenance, aftermarket: true },
    });
  }
  return sys.hide;
}

function rimTargets(model, partIds) {
  // the rim body = the material carrying most triangles in the rim part
  const out = [];
  for (const id of partIds || []) {
    const p = model.partById.get(id); if (!p) continue;
    const tri = new Map();
    p.object.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) { const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; tri.set(o.material, (tri.get(o.material) || 0) + n); } });
    let best = null, bn = -1; for (const [m, n] of tri) if (n > bn) { bn = n; best = m; }
    p.object.traverse((o) => { if (o.isMesh && o.material === best) out.push(o); });
  }
  return out;
}
/** meshes that carry the rim finish (for the custom rim colour) */
function rimMeshes(model, slots) {
  const s = slots.rims || {}, road = model.parts.filter((p) => p.runtime && p.info?.rimBody).map((p) => p.id);
  if (s.materialsFront || s.materialsRear) {
    const set = new Set([...(s.materialsFront || []), ...(s.materialsRear || [])]), out = [];
    model.root.traverse((o) => { if (o.isMesh && set.has(o.material)) out.push(o); });
    return [...out, ...rimTargets(model, road)];
  }
  const w = s.frontPartIds || s.rearPartIds ? { front: s.frontPartIds || [], rear: s.rearPartIds || [] } : inferWheel(model, /rim/, /lock|flap|tape|band|strip/);
  return rimTargets(model, [...w.front, ...w.rear].filter((id) => !/spoke|hub/.test(id)).concat(road));
}
function applyRims(model, slots, finish, st, notes) {
  const s = slots.rims;
  if (!finish || finish.id === 'oem') { if (s?.setRimFinish) s.setRimFinish(null); return; }
  if (!s) { notes.push('No rim slot on this bike.'); return; }
  if (s.setRimFinish) { s.setRimFinish(finish); st.undo.rims = () => s.setRimFinish(null); return; }
  const mat = rimMaterial(finish);
  if (s.materialsFront || s.materialsRear) {
    const mats = [...(s.materialsFront || []), ...(s.materialsRear || [])];
    const saved = mats.map((m) => ({ m, c: m.color.clone(), me: m.metalness, r: m.roughness }));
    for (const m of mats) { m.color.copy(mat.color); m.metalness = mat.metalness; m.roughness = mat.roughness; }
    st.undo.rims = () => { for (const x of saved) { x.m.color.copy(x.c); x.m.metalness = x.me; x.m.roughness = x.r; } };
    return;
  }
  const meshes = rimTargets(model, [...(s.frontPartIds || []), ...(s.rearPartIds || [])]);
  const saved = meshes.map((m) => [m, m.material]);
  for (const m of meshes) m.material = mat;
  st.undo.rims = () => { for (const [m, orig] of saved) m.material = orig; };
}

function wheelNodeFor(model, part) {
  for (const k of ['frontWheel', 'rearWheel']) if (model.rig[k] && isUnder(part.object, model.rig[k])) return model.rig[k];
  return part.object.parent;
}
function swapTyre(model, partId, size, pattern, rimWidthInch, undo) {
  const p = model.partById.get(partId); if (!p) return false;
  const node = wheelNodeFor(model, p);
  model.root.updateMatrixWorld(true);
  const rel = new THREE.Matrix4().copy(p.object.matrixWorld).invert().multiply(node.matrixWorld); // node frame in part-object frame
  const t = tirePrim({ size, knobby: pattern !== 'street', knobPattern: pattern, rimWidth: rimWidthInch ? rimWidthInch * 0.0254 : undefined, material: M.tire, name: 'cfg_tyre' });
  t.userData.partId = partId;
  if (p.object.isMesh) {
    const g0 = p.object.geometry, kids = [...p.object.children];
    const geo = t.geometry.clone().applyMatrix4(rel);
    p.object.geometry = geo;
    const stash = new THREE.Group(); stash.visible = false; stash.name = '__cfgStash'; for (const k of kids) stash.add(k); p.object.add(stash);
    undo.push(() => { p.object.geometry = g0; geo.dispose(); for (const k of [...stash.children]) p.object.add(k); p.object.remove(stash); });
  } else {
    const kids = [...p.object.children];
    const stash = new THREE.Group(); stash.visible = false; stash.name = '__cfgStash'; for (const k of kids) stash.add(k); p.object.add(stash);
    rel.decompose(t.position, t.quaternion, t.scale);
    p.object.add(t);
    undo.push(() => { p.object.remove(t); t.geometry.dispose(); for (const k of [...stash.children]) p.object.add(k); p.object.remove(stash); });
  }
  return true;
}
/** White side walls: two thin bands laid on the measured side wall of the fitted tyre. */
function whiteWalls(model, s, st) {
  for (const id of [s.frontTyrePartId, s.rearTyrePartId]) {
    const p = model.partById.get(id); if (!p) continue;
    const node = wheelNodeFor(model, p); model.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(node.matrixWorld).invert(), prof = new Map();
    let R = 0, r0 = Infinity; const pts = [];
    p.object.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const v = V3().fromBufferAttribute(a, i).applyMatrix4(m), r = Math.hypot(v.x, v.y); R = Math.max(R, r); r0 = Math.min(r0, r); pts.push([r, Math.abs(v.z)]); } });
    // outline |z|(r) of the carcass, from the rim to the shoulder
    const N = 26; for (const [r, z] of pts) { const k = Math.round((r - r0) / (R - r0) * N); prof.set(k, Math.max(prof.get(k) || 0, z)); }
    const ks = [...prof.keys()].sort((a, b) => a - b), at = (t) => { const k = t * N; let i = ks.findIndex((x) => x >= k); if (i <= 0) return prof.get(ks[0]); const a = ks[i - 1], b = ks[i]; return prof.get(a) + (prof.get(b) - prof.get(a)) * (k - a) / (b - a); };
    const rows = []; for (let i = 0; i <= 10; i++) { const t = 0.2 + 0.44 * i / 10; rows.push([r0 + (R - r0) * t, at(t) + 0.0006 + 0.0009 * Math.sin(Math.PI * i / 10)]); }
    const g = new THREE.Group(); g.name = 'whiteWall';
    for (const sg of [1, -1]) g.add(lathe(rows.map(([r, z]) => [r, sg * z]), { axis: 'z', material: plasticMat(0xe9e7dd), segments: 72, name: 'band' }));
    for (const m of g.children) m.material = m.material.side === THREE.DoubleSide ? m.material : Object.assign(whiteWalls.mat ??= m.material.clone(), { side: THREE.DoubleSide });
    addRuntime(model, st, 'tyres', { id: `am_whitewall_${id.startsWith('front') ? 'front' : 'rear'}`, name: `White side wall (${id.startsWith('front') ? 'front' : 'rear'})`, group: 'wheels', object: g, parent: node, explode: [...(p.explode || [0, 0, 0.2])], explodeDelay: p.explodeDelay || 0, info: { desc: 'White side wall of the fitted tyre.', material: 'Rubber' } });
  }
}
function applyTyres(model, slots, tyre, rimSizes, st, notes) {
  const s = slots.tyres;
  if (!tyre || tyre.id === 'oem') { if (s?.setTyre) s.setTyre(null); return; }
  if (!s) { notes.push('No tyre slot on this bike.'); return; }
  if (tyre.wall) { whiteWalls(model, s, st); return; }
  if (s.setTyre) { s.setTyre(tyre); st.undo.tyres = () => s.setTyre(null); return; }
  const undo = [];
  const rw = (sz) => (sz ? +String(sz).split('×')[1] : undefined);
  try {
    if (s.frontTyrePartId) swapTyre(model, s.frontTyrePartId, tyre.front, tyre.knobPattern, s.frontRimWidth ?? rw(rimSizes?.front), undo);
    if (s.rearTyrePartId) swapTyre(model, s.rearTyrePartId, tyre.rear, tyre.knobPattern, s.rearRimWidth ?? rw(rimSizes?.rear), undo);
  } catch (e) { notes.push(`tyre generator failed: ${e.message}`); }
  st.undo.tyres = () => { for (const u of undo.reverse()) u(); };
}

function scaleParts(model, partIds, scale, st, cat) {
  const parts = partIds.map((id) => model.partById.get(id)).filter(Boolean);
  if (!parts.length) return false;
  const box = new THREE.Box3();
  for (const p of parts) box.union(partBox(model, p));
  const pivotRoot = V3((box.min.x + box.max.x) / 2, box.min.y, 0); // scale about the bottom centre of the tank
  const saved = [];
  for (const p of parts) {
    const o = p.object, parent = p.parentObject;
    const offset = o.position.clone().sub(p.basePos);
    const pivot = parent.worldToLocal(model.root.localToWorld(pivotRoot.clone()));
    saved.push({ p, pos: o.position.clone(), base: p.basePos.clone(), scale: o.scale.clone() });
    const nb = p.basePos.clone().sub(pivot).multiply(V3(...scale)).add(pivot);
    p.basePos.copy(nb);
    o.scale.multiply(V3(...scale));
    o.position.copy(nb).add(offset);
  }
  st.undo[cat] = () => { for (const s of saved) { s.p.basePos.copy(s.base); s.p.object.position.copy(s.pos); s.p.object.scale.copy(s.scale); } };
  return true;
}

/**
 * Rebuild the generated hand guards around the controls that are on the bar now (the levers differ per bike and move with
 * a new bar): tube in front of the lever, clamp on a free stretch of bar, inboard leg over or under the perch.
 */
function fitGuards(model) {
  const near = model.parts.filter((p) => !p.configHidden && /lever|perch|master|throttle_h|throttle_s|switch|kill/.test(p.id));
  for (const part of model.parts) {
    if (!/^am_handguard_/.test(part.id)) continue;
    let node = null; part.object.traverse((o) => { if (o.userData.guard) node = o; });
    if (!node) continue;
    // some bikes mirror the left guard's geometry, so its bar runs along −Z: work in the unmirrored frame
    const pad = node.children.find((c) => c.name === 'deflector'); pad?.geometry.computeBoundingBox();
    const flip = pad && pad.geometry.boundingBox.min.z + pad.geometry.boundingBox.max.z > 0 ? -1 : 1;
    const inv = rootMatrix(model, node).scale(V3(1, 1, flip)).invert(), levers = [], rest = [];
    for (const q of near) for (const p of partPoints(model, q, 5000)) {
      p.applyMatrix4(inv);
      if (p.z > -0.3 && p.z < 0.08 && Math.abs(p.x) < 0.16 && Math.abs(p.y) < 0.12) (/lever/.test(q.id) ? levers : rest).push(p);
    }
    if (!levers.length && !rest.length) continue;
    const { style, span, color } = node.userData.guard, fit = guardFit(levers, rest, span), next = handguard({ style, color, ...fit });
    for (const c of node.children.slice()) { node.remove(c); c.geometry?.dispose(); }
    if (flip < 0) { next.scale.z = -1; next.userData = {}; node.add(next); } else node.add(...next.children.slice());
    if (part.info) part.info = { ...part.info, spec: `Ø22.2 mm bar clamp ${Math.round(fit.span * 1000)} mm in from the bar end${style === 'wrap' ? ', bar-end mount' : ''}` };
  }
}

function applyAccessories(model, slots, resolved, st, notes) {
  const A = slots.accessories || {};
  const hide = [];
  const { SHOP_FIT = {}, FIT_ORDER = [], gripsOf } = shop() || {};
  const order = (g) => { const i = FIT_ORDER.indexOf(g); return i < 0 ? 99 : i; };
  for (const [group, choice] of Object.entries(resolved.accessories || {}).sort((a, b) => order(a[0]) - order(b[0]))) {
    if (!choice || choice.stock) continue;
    const slot = A[group];
    const fit = SHOP_FIT[choice.visual];
    if (fit) {
      // custom-shop part: fitted to the bike as it stands now, so a hidden stock part is out of the way at once
      const cat = `acc_${group}`, undo = [];
      st.undo[cat] = () => { for (const u of undo.reverse()) u(); };
      fit({
        model, number: resolved.custom?.n || '', text: resolved.custom?.r || '', rim: resolved.rimFinish,
        add: (def) => addRuntime(model, st, cat, def),
        hide: (list) => { for (const id of list) if (model.partById.has(id)) { hidePart(model, id, st); hide.push(id); } },
        undo: (f) => undo.push(f), note: (t) => notes.push(t), stance: (f) => { st.stance = f; },
      }, choice);
      continue;
    }
    if (slot && typeof slot.attach === 'function' && choice.visual !== 'hide') { // 'hide' fits nothing: the slot's stock parts come off below
      const r = slot.attach(choice, { model }) || {};
      for (const o of r.objects || []) addRuntime(model, st, `acc_${group}`, o);
      hide.push(...(r.hide || []));
      continue;
    }
    const vis = choice.visual;
    if (!vis || vis === 'none') continue;
    if (vis === 'hide') { hide.push(...(slot?.partIds || [])); continue; }
    if (vis.startsWith('handguards')) {
      const grips = slot?.grips || {};
      let n = 0, own;
      for (const side of ['left', 'right']) {
        const gid = grips[side] || (own ??= gripsOf?.(model))?.[side].part.id; if (!gid) continue;
        const gp = model.partById.get(gid);
        const pts = partPoints(model, gp, 2000);
        const sgn = side === 'left' ? -1 : 1;
        // outer bar end = extreme |z|; bar axis from the grip's PCA
        const { c, a } = pca(pts); if (a.z * sgn < 0) a.negate();
        let tmax = -Infinity; for (const q of pts) tmax = Math.max(tmax, q.clone().sub(c).dot(a));
        const end = c.clone().addScaledVector(a, tmax);
        const parentObj = gp.parentObject;
        // bar frame: Z along bar outward, X forward (projected), Y up
        const Z = a.clone();
        const X = V3(1, 0, 0).addScaledVector(Z, -Z.x).normalize();
        const Y = V3().crossVectors(Z, X);
        const g = handguard({ style: vis === 'handguards-wrap' ? 'wrap' : 'open', color: choice.color ?? 0x151515 });
        const mRoot = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(end);
        const mParent = new THREE.Matrix4().copy(rootMatrix(model, parentObj)).invert().multiply(mRoot);
        mParent.decompose(g.position, g.quaternion, g.scale);
        addRuntime(model, st, `acc_${group}`, { id: `am_handguard_${side}`, name: `${choice.label} (${side})`, group: 'controls', object: g, parent: parentObj, explode: [0.1, 0.3, sgn * 0.25], info: { desc: `${choice.brand || ''} ${choice.model || ''}`.trim(), source: choice.source, aftermarket: !choice.oem } });
        n++;
      }
      if (!n) notes.push('Handguards: no grips found on this bike.');
      hide.push(...(slot?.partIds || []));
    } else if (vis === 'skid-alu') {
      const eng = model.rig.engine;
      const box = eng ? new THREE.Box3() : null;
      if (box) { eng.updateMatrixWorld(true); const pts = []; model.parts.filter((p) => isUnder(p.object, eng)).forEach((p) => pts.push(...partPoints(model, p, 400))); box.setFromPoints(pts); }
      const skidIds = slot?.partIds || [];
      const skidBox = skidIds.length ? partBox(model, model.partById.get(skidIds[0])) : null;
      const ref = skidBox && !skidBox.isEmpty() ? skidBox : box;
      if (!ref || ref.isEmpty()) { notes.push('Skid plate: no engine geometry found.'); continue; }
      const L = THREE.MathUtils.clamp((ref.max.x - ref.min.x) * 1.05, 0.34, 0.5);
      const g = bashPlate({ length: L, width: THREE.MathUtils.clamp(ref.max.z - ref.min.z, 0.18, 0.26), frontRise: 0.16 });
      g.position.set((ref.min.x + ref.max.x) / 2 - 0.02, ref.min.y - 0.004, 0);
      addRuntime(model, st, `acc_${group}`, { id: 'am_bash_plate', name: choice.label, group: 'bodywork', object: g, parent: model.root, explode: [0, -0.35, 0], info: { desc: `${choice.brand || ''} — ${choice.model || ''}`, source: choice.source, aftermarket: !choice.oem } });
      hide.push(...skidIds);
    } else if (vis === 'rack-tube') {
      const seat = model.partById.get(A.seat || 'seat') || null;
      const sb = seat ? partBox(model, seat) : null;
      const tl = model.geometry?.tailLight;
      if (!sb || sb.isEmpty()) { notes.push('Rack: no seat found to locate the rack.'); continue; }
      const g = rearRack({ length: 0.3, width: 0.21, drop: 0.1 });
      const rackY = sb.min.y + (sb.max.y - sb.min.y) * 0.55;
      g.position.set(sb.min.x + 0.03, rackY, 0);
      if (tl && tl.x > sb.min.x - 0.4) g.position.y = Math.max(rackY, tl.y + 0.04);
      hide.push(...ids(model, /^grab_rail$/)); // the rack bolts to its mounts
      const tail = model.partById.get('tail'); if (tail) g.position.y = Math.max(g.position.y, partBox(model, tail).max.y + 0.012); // the deck lies above the tail unit
      addRuntime(model, st, `acc_${group}`, { id: 'am_rear_rack', name: choice.label, group: 'bodywork', object: g, parent: model.root, explode: [-0.3, 0.3, 0], info: { desc: `${choice.brand || ''} ${choice.model || ''}`.trim(), source: choice.source, aftermarket: !choice.oem } });
      hide.push(...(slot?.partIds || []));
    } else if (vis === 'tank-scale') {
      if (!scaleParts(model, slot?.partIds || [], choice.scale || [1.05, 1.12, 1.1], st, `acc_${group}`)) notes.push('Tank: no fuel-tank part found.');
    }
  }
  if (resolved.accessories?.handguards) fitGuards(model);
  return hide;
}

/** what a resolved configuration asks for, per category (compared with what is fitted) */
function wantOf(resolved) {
  const key = (x) => JSON.stringify(x ?? null, (k, v) => (v && v.isVector3 ? undefined : v));
  return {
    exhaust: key(resolved.exhaust?.id), rims: key(resolved.rimFinish?.id), tyres: key(resolved.tyre?.id),
    // a fitted plate carries the custom text, fitted road wheels the rim finish
    acc: key(Object.fromEntries(Object.entries(resolved.accessories || {}).map(([g, c]) => [g, c?.id + (c?.stock ? '' : g === 'plate' ? `:${resolved.custom?.r || ''}` : g === 'stickers' ? `:${!!resolved.custom?.n}` : g === 'wheels' ? `:${resolved.rimFinish?.id}` : '')]))),
  };
}
const paintKey = (want) => `${want.rims}|${want.acc}`;
/** Fast path while a colour is being picked: true when only paint colours differ and they were updated in place. */
export function recolourConfig(model, resolved) {
  const st = stateOf(model), want = wantOf(resolved);
  if (!st.paint || !resolved.custom || Object.keys(want).some((k) => want[k] !== st.applied[k])) return false;
  if (st.paint.key !== shop().paintSignature(resolved.custom, paintKey(want))) return false;
  st.paint.recolour(resolved.custom);
  return true;
}

/**
 * Apply a resolved configuration to a model.
 * @param {object} resolved { exhaust: option|null, rimFinish, tyre, accessories:{group: choice}, rimSizes }
 * @returns {{notes:string[]}}
 */
export function applyConfig(model, slots, resolved) {
  if (needsShop(resolved) && !shop()) throw new Error('this build uses custom shop parts: await loadShop() first');
  const st = stateOf(model);
  // Only rebuild the choices that changed. Keep, for example, the exhaust
  // fitment warning when switching the intake while the same pipe is fitted.
  const messages = st.categoryNotes ??= {};
  const want = wantOf(resolved);
  const hides = { exhaust: st.hides?.exhaust || [], acc: st.hides?.acc || [] };
  // stand the bike back on its own wheels while parts are measured and fitted
  const refit = Object.keys(want).some((k) => want[k] !== st.applied[k]);
  if (refit && st.unstance) { st.unstance(); st.unstance = null; }
  if (want.exhaust !== st.applied.exhaust) {
    clearCategory(model, st, 'exhaust');
    hides.exhaust = applyExhaust(model, slots, resolved.exhaust, st, messages.exhaust = []);
    st.applied.exhaust = want.exhaust;
  }
  // take the custom paint off before parts or rim materials change underneath it
  if (st.paint && (want.rims !== st.applied.rims || want.acc !== st.applied.acc)) { st.paint.undo(); st.paint = null; }
  if (want.rims !== st.applied.rims) {
    clearCategory(model, st, 'rims');
    applyRims(model, slots, resolved.rimFinish, st, messages.rims = []);
    st.applied.rims = want.rims;
  }
  if (want.tyres !== st.applied.tyres) {
    clearCategory(model, st, 'tyres');
    applyTyres(model, slots, resolved.tyre, resolved.rimSizes, st, messages.tyres = []);
    st.applied.tyres = want.tyres;
  }
  if (want.acc !== st.applied.acc) {
    for (const cat of [...st.runtime.keys(), ...Object.keys(st.undo)]) if (cat.startsWith('acc_')) clearCategory(model, st, cat);
    st.stance = null;
    unhideAll(model, st, new Set(hides.exhaust));
    for (const id of hides.exhaust) hidePart(model, id, st);
    hides.acc = applyAccessories(model, slots, resolved, st, messages.acc = []);
    st.applied.acc = want.acc;
  }
  st.hides = hides;
  const all = new Set([...hides.exhaust, ...hides.acc]);
  unhideAll(model, st, all);
  for (const id of all) hidePart(model, id, st);
  // paint goes on last, over whatever parts are fitted now
  if (shop()) st.paint = shop().applyPaintwork(model, resolved.custom || null, zonesOf(model.id), { rimMeshes: resolved.custom?.w ? rimMeshes(model, slots) : [], key: paintKey(want), prev: st.paint });
  if (refit && st.stance) st.unstance = st.stance();
  const notes = Object.values(messages).flat();
  return { notes, hidden: [...all], runtime: [...st.runtime.values()].flat() };
}

/** Remove every configurator change from a model (back to the bike as built). */
export function resetModel(model) {
  const st = stateOf(model);
  st.paint?.undo(); st.paint = null;
  st.unstance?.(); st.unstance = st.stance = null;
  for (const cat of new Set([...st.runtime.keys(), ...Object.keys(st.undo)])) clearCategory(model, st, cat);
  unhideAll(model, st);
  st.applied = {}; st.hides = {}; st.outlet = null;
  st.categoryNotes = {};
}

/**
 * Root-space outlet of the configured aftermarket silencer(s), or null when the stock silencer is in place.
 * (canisters from buildCanister() carry userData.outlet in their own frame; for twin cans the right-hand one.)
 * The app uses it to move model.geometry.exhaustOutlet (ride: exhaust puffs / pops, trackside sound distance).
 */
export function configuredExhaustOutlet(model) {
  const st = model?.userData?.__cfg;
  if (st?.outlet) return st.outlet.clone();
  const ids = st?.runtime?.get('exhaust') || [];
  if (!ids.length) return null;
  model.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.root.matrixWorld).invert();
  let best = null;
  for (const id of ids) {
    const p = model.partById.get(id);
    if (!p) continue;
    // measured assembled (explode offset removed) — the ride always runs at explode 0
    const keep = p.object.position.clone();
    p.object.position.copy(p.basePos); p.object.updateMatrixWorld(true);
    p.object.traverse((o) => {
      if (!o.userData?.outlet?.isVector3 || o.userData.bodyRadius == null) return;
      const w = o.userData.outlet.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv);
      if (!best || w.z > best.z + 0.05 || (Math.abs(w.z - best.z) <= 0.05 && w.x < best.x)) best = w;
    });
    p.object.position.copy(keep); p.object.updateMatrixWorld(true);
  }
  return best;
}
