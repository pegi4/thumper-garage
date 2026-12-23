// Suzuki DR650SE — "OEM build (beta)": the part-per-part CAD model from factory documents
// (public/models/dr650se.glb, MODELING-PLAN milestones M1 rolling chassis + M2 engine / intake / exhaust /
// drivetrain + M3 bodywork / electrical / controls / cables / fasteners / colour schemes), loaded through
// GLBPartLoader into a BikeModel. Opt-in: ?bike=dr650se&oem=1 or the garage toggle (src/bikes/dr650se.js); the
// hand-built DR stays the default.
//
// What this module adds on top of the loader:
//   * rig: steer / forkSlider / frontWheel / swingarm / rearWheel / engine > crank, piston, conrod, cams[], valves
//     all come from the GLB rig empties (extras.rig); engine kinematics from rig_engine extras.engineParams; rocker /
//     balancer / clutch / gear / pump spinners from extras.kin (loader hook).
//   * onPose: rear linkage + shock from public/models/dr650se_swingarm_shock.kinematics.json (the same table the
//     asset pipeline's chassis_check.py sweeps: swingarm, cushion lever, rods, shock angle, shock length, spring),
//     countershaft sprocket spin (rear wheel angle x 42/15), runtime 525 drive chain (110 links, D2 run data in
//     public/models/dr650se_drivetrain.chain.json) following the rear axle.
//   * geometry for the simulator / camera from the rig nodes (axles, pivot, steering axis -> rake and trail).
//   * explode by assembly level: the engine unit (exterior + internals + front sprocket) leaves the frame as one
//     block first (rig_engine moves), then its parts open up with their own package vectors; the intake rises and
//     the exhaust swings out on the right.
//   * part info: OEM part number, catalogue name, fiche figure and ref from the GLB extras / catalogue.
//   * colour schemes 1996 -> current: the GLB's KHR_materials_variants (one per catalogue scheme) through the loader's
//     materialVariants(); ./oem-schemes.js keeps the state (model.userData.schemes) and the garage selector;
//     ?scheme=<id> picks one at load (default: the catalogue's default scheme, 2021 M1 white).
//   * cables / hoses / harness: re-swept at runtime when steering, fork or swingarm move (./oem-cables.js), hidden
//     while exploded.
import * as THREE from 'three';
import { BikeModel } from '../../core/bike-model.js';
import { GLBPartLoader, materialVariants } from '../../core/glb-part-loader.js';
import { loadCatalog } from '../../data/catalog/index.js';
import { chain } from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { layout } from './layout.js';
import { attachSchemes } from './oem-schemes.js';
import { cableResweep } from './oem-cables.js';
import { forkGaiters } from './fork-gaiters.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
export const OEM_MODEL_URL = `${BASE}models/dr650se.glb`;
export const OEM_KIN_URL = `${BASE}models/dr650se_swingarm_shock.kinematics.json`;
export const OEM_CHAIN_URL = `${BASE}models/dr650se_drivetrain.chain.json`;

// assembly-level explode (MODELING-PLAN 6.5: body -> sub-frame / exhaust -> systems -> engine), metres, bike root.
// Each level starts at `delay` of the explode slider (BikeModel.setExplode: a part moves over [delay, 1]); the
// bodywork goes first with its package vectors (tank up, covers out, fenders off), then intake / exhaust, then the
// electrical systems, then the engine unit as one block.
const LEVELS = {
  bodywork: { vec: [0, 0, 0], delay: 0.0 },
  fuel: { vec: [-0.04, 0.26, 0.0], delay: 0.18 },               // carburettor, air box, fuel cock: up
  exhaust: { vec: [0.0, 0.06, 0.3], delay: 0.18 },              // header + muffler: out to the right
  electrical: { vec: [0, 0, 0], delay: 0.32 },                  // lamps, battery, CDI, switches: their package vectors
  engine: { vec: [0.06, -0.04, -0.62], from: 0.5, to: 0.95 },   // whole engine unit out to the left (chain side)
};

const smooth = (k) => k * k * (3 - 2 * k);
const fetchJson = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json(); };

/** Kinematics-table row at rear travel t (m), linear interpolation (common/chassis_pose.py row_at). */
function rowAt(rows, t) {
  if (t <= rows[0].travel) return rows[0];
  const last = rows[rows.length - 1];
  if (t >= last.travel) return last;
  let lo = 0, hi = rows.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m].travel <= t) lo = m; else hi = m; }
  const a = rows[lo], b = rows[hi], f = (t - a.travel) / Math.max(1e-9, b.travel - a.travel);
  const out = {};
  for (const k of Object.keys(a)) out[k] = Array.isArray(a[k]) ? a[k].map((x, i) => x + (b[k][i] - x) * f) : a[k] + (b[k] - a[k]) * f;
  return out;
}

/** Part description for the inspector (the GLB carries catalogue data, not prose). */
function describe(p, ass) {
  const i = p.info;
  const bits = [];
  if (i.oemName) bits.push(`${i.oemName}${i.partNo ? ` (${i.partNo})` : ''}`);
  if (ass) bits.push(`${ass.ficheCode} ${ass.title.toLowerCase()}${i.ref ? `, ref ${i.ref}` : ''}`);
  if (i.qty > 1 || i.instances?.length > 1) bits.push(`${i.instances?.length || i.qty} pieces`);
  const how = i.modelled === 'simplified' ? 'simplified' : 'modelled';
  const est = i.estimated?.length ? ` ${i.estimated.length} dimension${i.estimated.length > 1 ? 's' : ''} estimated (±tol).` : '';
  return `${bits.join(' · ')}. OEM build (beta): ${how} part-per-part from the Suzuki parts catalogue and service manual.${est}`;
}

export async function buildOem({ specs, colorIndex = 0 } = {}) {
  const S = specs || {};
  const D = layout(S);
  const b = new BikeModel({ id: 'dr650se', name: S.name || 'Suzuki DR650SE' });
  b.userData = { oem: true, variant: 'OEM build (beta)' };
  const [catalog, kin, chainData] = await Promise.all([
    loadCatalog('dr650se').catch(() => null),
    fetchJson(OEM_KIN_URL).catch((e) => { console.warn(`[dr650se oem] kinematics: ${e.message}`); return null; }),
    fetchJson(OEM_CHAIN_URL).catch((e) => { console.warn(`[dr650se oem] chain: ${e.message}`); return null; }),
  ]);
  const loader = new GLBPartLoader();
  const t0 = performance.now();
  const gltf = await loader.load(OEM_MODEL_URL);
  const scene = gltf.scene;
  const sceneExtras = { ...(scene.userData || {}) };
  // colour-scheme variants: collected before register() moves the nodes; a mesh the PartStyler is ghosting / x-raying
  // gets the scheme material in the styler's cache (restored when the style ends)
  const variants = await materialVariants(gltf, {
    onSwap: (mesh, m) => {
      const o = globalThis.window?.__app?.styler?._orig?.get(mesh);
      if (o && globalThis.window.__app.model === b) o.material = m; else mesh.material = m;
    },
  });

  // ── pre-pass on the GLB scene (before registration) ──
  const byName = new Map();
  scene.traverse((o) => { if (o.name) byName.set(o.name, o); });
  // the front sprocket, its plate, bolts and damper turn with the countershaft: hang them under rig_countershaft
  const cs = byName.get('rig_countershaft');
  if (cs) {
    scene.updateMatrixWorld(true);
    for (const n of ['engine_sprocket_l', 'engine_sprocket_plate_l', 'bolt_hex_m6x13_206a', 'damper']) {
      const o = byName.get(n);
      if (o && o.parent !== cs) cs.attach(o);
    }
  }
  // assembly-level explode for the root-level intake / exhaust parts (engine moves as a unit, see setExplode below)
  const isPartNode = (o) => o.userData?.partId && !o.userData.rig;
  scene.traverse((o) => {
    if (!isPartNode(o) || o.parent !== scene) return;
    const L = LEVELS[o.userData.group];
    if (!L || o.userData.group === 'engine') return;
    const e = o.userData.explode || [0, 0, 0];
    o.userData.explode = e.map((v, k) => v + L.vec[k]);
  });
  scene.traverse((o) => {                       // level start: every part of a levelled group (any depth)
    if (!isPartNode(o)) return;
    const L = LEVELS[o.userData.group];
    if (L && L.delay != null) o.userData.explodeDelay = Math.max(L.delay, Math.min(0.8, Number(o.userData.explodeDelay) || 0));
  });

  const res = loader.register(b, gltf, { catalog, source: OEM_MODEL_URL });
  b.userData.load = { ms: Math.round(performance.now() - t0), parts: res.parts.length, triangles: res.triangles, rig: res.rig, kin: res.kin, warnings: res.warnings };
  if (res.warnings.length) console.warn(`[dr650se oem] ${res.warnings.length} loader warnings: ${res.warnings.slice(0, 4).join(' | ')}`);

  // ── part info: descriptions + catalogue assembly ──
  const ass = new Map();
  for (const a of catalog?.assemblies || []) for (const it of a.items || []) ass.set(it.id, a);
  for (const p of b.parts) {
    const a = p.info.item ? ass.get(p.info.item) : null;
    if (a) p.info.fiche = `${a.ficheCode} ${a.title}`;
    if (p.object.userData?.cable) p.info.routing = 'runtime re-sweep with steering / fork / swingarm (SM 7-12 .. 7-21 routing)';
    if (p.info.lod === 'internal') p.info.internal = 'yes (x-ray / explode)';
    p.info.desc = describe(p, a);
    if (!p.info.spec && p.info.partNo) p.info.spec = p.info.partNo;
  }

  // ── geometry from the rig ──
  b.root.updateMatrixWorld(true);
  const r = b.rig;
  const wp = (o) => (o ? o.getWorldPosition(new THREE.Vector3()) : null);
  const g = b.geometry;
  const fa = wp(r.frontWheel), ra = wp(r.rearWheel), pv = wp(r.swingarm);
  if (fa && ra) {
    g.frontAxle.copy(fa); g.rearAxle.copy(ra);
    g.wheelbase = fa.x - ra.x;
    g.frontWheelRadius = fa.y; g.rearWheelRadius = ra.y;   // rest pose: tyres touch y = 0 (G10)
  }
  if (pv) g.swingarmPivot.copy(pv);
  if (r.steer) {
    const q = r.steer.getWorldQuaternion(new THREE.Quaternion());
    const ax = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const so = wp(r.steer);
    g.rakeDeg = THREE.MathUtils.radToDeg(Math.atan2(-ax.x, ax.y));
    if (fa) g.trail = so.x - so.y * ax.x / ax.y - fa.x;
  }
  g.frontTravel = D.frontTravel;
  g.rearTravel = D.rearTravel;
  g.seat.copy(D.seatPt);
  const peg = b.partById.get('footrest_r')?.object;
  if (peg) { const p = wp(peg); g.footpeg.set(p.x, p.y + 0.02, Math.abs(p.z) || 0.19); } else g.footpeg.set(D.footpeg.x, D.footpeg.y + 0.02, 0.19);
  g.grip.set(0.93, 1.15, 0.4);
  const bar = b.partById.get('handlebar')?.object;
  if (bar) { const bb = new THREE.Box3().setFromObject(bar); g.grip.set(bb.getCenter(new THREE.Vector3()).x - 0.02, bb.max.y - 0.01, bb.max.z - 0.06); }
  g.headlight.set(1.25, 1.026, 0);
  g.tailLight.set(-0.337, 0.975, 0);
  const hl = b.partById.get('headlamp_assy')?.object, tl = b.partById.get('tail_lamp')?.object;
  if (hl) { const bb = new THREE.Box3().setFromObject(hl); g.headlight.set(bb.max.x, bb.getCenter(new THREE.Vector3()).y, 0); }
  if (tl) { const bb = new THREE.Box3().setFromObject(tl); g.tailLight.set(bb.min.x, bb.getCenter(new THREE.Vector3()).y, 0); }
  const muf = b.partById.get('muffler_body_r')?.object;
  if (muf) { const bb = new THREE.Box3().setFromObject(muf); g.exhaustOutlet.set(bb.min.x, bb.getCenter(new THREE.Vector3()).y, bb.getCenter(new THREE.Vector3()).z); } else g.exhaustOutlet.set(-0.302, 0.846, 0.15);
  g.massKg = S.chassis?.wet_weight_kg ?? 166;
  g.comHeight = 0.6;

  // ── runtime drive chain (catalogue item a_206a_transmission__r36, binding "runtime") ──
  let driveChain = null, chainR = 0.106;
  const csn = r.extra?.countershaft;
  if (chainData && csn && r.rearWheel) {
    const c = wp(csn);
    const fs = chainData.frontSprocket?.teeth ?? 15, rs = 42;
    driveChain = chain({ frontCenter: [c.x, c.y], frontTeeth: fs, rearCenter: [ra.x, ra.y], rearTeeth: rs,
      side: (chainData.chainLineZMm ?? -80) / 1000, material: M.chain, outerMaterial: M.steel });
    driveChain.name = 'drive_chain';
    chainR = driveChain.userData.rearPitchRadius ?? chainR;
    b.addPart({ id: 'drive_chain', name: 'Chain, drive (525, 110 links)', group: 'drivetrain', object: driveChain,
      explode: [-0.25, -0.12, -0.42], explodeDelay: 0.15, info: {
        partNo: '27600-32C90-110', oemName: 'CHAIN, DRIVE', fiche: 'FIG.206A ref 36', item: 'a_206a_transmission__r36',
        spec: `525 x ${chainData.links ?? 110} links, ${fs}/${rs}`, modelled: 'runtime',
        desc: `CHAIN, DRIVE (27600-32C90-110) · FIG.206A ref 36. Runtime chain (BikeModel onPose): ${chainData.links ?? 110} links of 15.875 mm pitch on the 15T / 42T sprockets, follows the rear axle through the suspension travel.` } });
  }

  // ── onPose: rear linkage + shock (kinematics table), countershaft, chain ──
  const rows = kin?.table ? [...kin.table].sort((x, y) => x.travel - y.travel) : null;
  const node = (n) => b.root.getObjectByName(n);
  const lever = node('cushion_lever'), rodL = node('cushion_rod_l'), rodR = node('cushion_rod_r');
  const shock = node('rear_shock'), shockLower = node('rear_shock_lower'), spring = node('rear_shock_spring');
  const linkO = r.extra?.linkage ? wp(r.extra.linkage) : null;
  const rest = new Map();
  for (const o of [r.swingarm, lever, rodL, rodR, shock, shockLower, spring]) if (o) rest.set(o, { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  const springRest = Number(spring?.userData?.springRestMm) / 1000 || null;
  const restShock = kin?.restPose?.shock ?? null;
  const tA = new THREE.Vector3(), qz = new THREE.Quaternion(), zAx = new THREE.Vector3(0, 0, 1);
  const prevHook = b.onPose;
  const rearCenter = [ra?.x ?? 0, ra?.y ?? 0];
  const ratio = (chainData?.rearSprocket ? 42 : 42) / (chainData?.frontSprocket?.teeth ?? 15);
  b.onPose = (s, m) => {
    if (prevHook) prevHook(s, m);
    if (rows) {
      const row = rowAt(rows, s.rearTravel || 0);
      const sw = rest.get(r.swingarm);
      if (sw) r.swingarm.quaternion.copy(sw.q).multiply(qz.setFromAxisAngle(zAx, row.swingarm));
      if (lever) lever.quaternion.copy(rest.get(lever).q).multiply(qz.setFromAxisAngle(zAx, row.lever));
      if (linkO) {
        for (const rod of [rodL, rodR]) {
          if (!rod) continue;
          rod.position.set(row.rodPos[0] - linkO.x, row.rodPos[1] - linkO.y, rest.get(rod).p.z);
          rod.quaternion.setFromAxisAngle(zAx, row.rodAngle);
        }
      }
      if (shock) shock.quaternion.setFromAxisAngle(zAx, row.shockAngle);
      if (shockLower && restShock != null) { const p = rest.get(shockLower).p; shockLower.position.set(p.x, p.y + restShock - row.shock, p.z); }
      if (spring && springRest) { const k = (springRest + row.dShock) / springRest; spring.scale.copy(rest.get(spring).s).setY(rest.get(spring).s.y * k); }
    }
    if (csn) csn.rotation.z = (s.rearWheelAngle || 0) * ratio;
    if (driveChain && r.rearWheel && r.swingarm) {
      r.swingarm.updateMatrixWorld(true);
      r.rearWheel.getWorldPosition(tA);
      b.root.worldToLocal(tA);
      rearCenter[0] = tA.x; rearCenter[1] = tA.y;
      driveChain.update(-(s.rearWheelAngle || 0) * chainR, { rearCenter });
    }
  };

  // ── internals on demand (perf budget MODELING-PLAN 6.4: garage view <= 600k triangles with internals hidden) ──
  // Parts tagged lod=internal (crank, piston, gears, valves, ... ~0.5M triangles, invisible behind the cases) are
  // hidden in the plain garage / ride view and shown for x-ray, explode, isolation or when one is selected (parts
  // tree). Only part objects without a non-internal part below them are toggled. The toggle sits on an identity
  // wrapper Group above each top-most such part: a part node is often the Mesh itself, whose .visible the PartStyler
  // caches and restores (ghost / x-ray / hidden), so the two must not share a flag. Outside the app (glb-test,
  // tools) everything stays visible.
  const internalObjs = [];   // { id, object: wrapper }
  {
    const nonInternal = new Set(b.parts.filter((p) => p.info.lod !== 'internal').map((p) => p.object));
    const clean = [];
    for (const p of b.parts) {
      if (p.info.lod !== 'internal' || !p.object.parent) continue;
      let ok = true;
      p.object.traverse((o) => { if (o !== p.object && nonInternal.has(o)) ok = false; });
      if (ok) clean.push(p);
    }
    const cleanObjs = new Set(clean.map((p) => p.object));
    for (const p of clean) {
      let nested = false;
      for (let a = p.object.parent; a; a = a.parent) if (cleanObjs.has(a)) { nested = true; break; }
      if (nested) { internalObjs.push({ id: p.id, object: null }); continue; }
      const o = p.object, par = o.parent, w = new THREE.Group();
      w.name = `${o.name || p.id}__internals`;
      w.userData.internalsWrapper = true;
      const i = par.children.indexOf(o);
      par.remove(o); w.add(o);
      par.children.splice(i, 0, w); w.parent = par;
      internalObjs.push({ id: p.id, object: w });
    }
  }
  let internalsShown = true;
  const internalIds = new Set(internalObjs.map((p) => p.id));
  const forceInternals = typeof location !== 'undefined' && new URLSearchParams(location.search).get('internals') === '1';
  const wantInternals = () => {
    const app = typeof window !== 'undefined' ? window.__app : null;
    if (!app?.state || app.model !== b) return true;
    const st = app.state;
    return !!(st.xray || st.mode === 'explode' || (app.explode?.value ?? 0) > 1e-3 || st.isoGroups?.size || st.isoParts?.size
      || (st.selected && internalIds.has(st.selected)) || forceInternals);
  };
  const syncInternals = () => {
    const want = wantInternals();
    if (want === internalsShown) return;
    internalsShown = want;
    for (const p of internalObjs) if (p.object) p.object.visible = want;
    const v = window.__app?.viewer; v?.requestShadowUpdate?.(); v?.invalidate?.();
  };
  b.userData.internals = { parts: internalObjs.length, wrappers: internalObjs.filter((p) => p.object).length, get shown() { return internalsShown; }, sync: syncInternals };
  // ── cables / hoses / harness: runtime re-sweep after the rig moved (steer, fork, swingarm), hidden when exploded ──
  const cables = cableResweep(b);
  b.userData.cables = cables.stats;
  // ── fork gaiters: the boot's bottom cuff follows the fork slider through frontTravel, top cuff stays fixed ──
  const gaiters = forkGaiters(b);
  b.userData.gaiters = gaiters.stats;
  const poseHook = b.onPose;
  b.onPose = (s, m) => { syncInternals(); poseHook(s, m); cables.update(); gaiters.update(s.frontTravel || 0); };

  // ── explode by assembly level: the engine unit (rig_engine subtree) moves as one block ──
  const eng = r.engine;
  const engBase = eng ? eng.position.clone() : null;
  const setExplode = b.setExplode.bind(b);
  const L = LEVELS.engine;
  b.setExplode = (t, groups = null) => {
    setExplode(t, groups);
    cables.setHidden(t > 1e-3);
    if (!eng) return;
    const on = !groups || groups.has('engine');
    const k = on ? smooth(THREE.MathUtils.clamp((t - L.from) / (L.to - L.from), 0, 1)) : 0;
    eng.position.set(engBase.x + L.vec[0] * k, engBase.y + L.vec[1] * k, engBase.z + L.vec[2] * k);
  };

  b.finalize();
  // ── colour schemes (KHR_materials_variants): state + part-info colour rows; initial scheme from ?scheme= ──
  attachSchemes(b, variants, catalog, sceneExtras);
  b.userData.load.variants = variants.names.length;
  b.userData.load.variantTargets = variants.targets.length;
  b.root.userData.oem = { url: OEM_MODEL_URL, ...b.userData.load, colorIndex, scheme: b.userData.schemes?.current };
  return b;
}
