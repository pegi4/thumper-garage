// ─────────────────────────────────────────────────────────────────────────────
// GLBPartLoader — loads a baked part GLB (tools/asset-pipeline, MODELING-PLAN §2) and
// registers every tagged node as a BikeModel part (DATA-MODEL §4.7 / §6).
//
//   const loader = new GLBPartLoader();
//   const res = await loader.loadInto(model, '/models/dr650se_front_wheel.glb', { catalog });
//   model.finalize();
//
// What it does
//   * rig: nodes with extras.rig (steer, forkSlider, frontWheel, ...) map onto model.rig.<key>.
//     A rig slot the model does not have yet is adopted from the GLB (the empty itself, with its
//     transform); an existing rig node is reused and the parts are re-expressed relative to it.
//     extras.rig cam / intakeValve / exhaustValve are pushed onto model.rig.cams / intakeValves /
//     exhaustValves (one GLB node each); any other extras.rig id is adopted into model.rig.extra.<id>.
//   * engine kinematics: extras.engineParams (object or JSON text, on the engine rig node; metres /
//     crank degrees in engine-group space) are copied onto model.engineParams. Rig nodes with
//     extras.kin (object or JSON text) are driven from model.onPose (chained after any existing hook):
//       {type:'spin', ratio}            rotation.z = base + ratio x crankAngle
//       {type:'rocker', valve:'in'|'ex', table:[[liftMm, deg]...], clearanceMm, rampDeg}
//                                       rotation.z = base + table(valve lift + clearance x ramp)
//   * parts: every node with extras.partId (and no extras.partOf naming a node of the GLB, which marks pieces that belong to
//     their parent part, e.g. a caliper housing or spoke families) becomes one addPart():
//       id = node name, name = catalogue name (catalog item oemName, or extras.oemName),
//       group = extras.group, parent = nearest part / rig ancestor, explode = extras.explode,
//       explodeDelay = extras.explodeDelay, info = { spec, partNo, ref, fiche, qty, ... }.
//     World placement in bike-root space is preserved whatever the parent.
//   * materials: a GLB material with extras.lib = a materials.js name (castAlu, discSteel, ...) is
//     swapped for the shared library material (M.<lib>); paint_/plastic_/powder_ factories use
//     extras.hex. Unknown names keep the GLB material and are reported.
//   * instancing: EXT_mesh_gpu_instancing nodes load as THREE.InstancedMesh; extras.instances lists
//     the catalogue node ids of the instances (index = instanceId) for picking.
//   * colour schemes: materialVariants(gltf) (below) switches the GLB's KHR_materials_variants (one variant per
//     catalogue ColourScheme.gltfVariant); call it before register().
// The GLB's own extras stay on object.userData (three.js GLTFLoader behaviour).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GROUPS } from './bike-model.js';
import { M, paint, plastic, powder } from './materials.js';

const RIG_KEYS = ['steer', 'forkSlider', 'frontWheel', 'swingarm', 'rearWheel', 'engine', 'crank', 'piston', 'conrod'];
const ARRAY_RIGS = { cam: 'cams', intakeValve: 'intakeValves', exhaustValve: 'exhaustValves' };
const _inv = new THREE.Matrix4();

/** extras value that may be an object or JSON text (Blender custom props carry nested data as text). */
function jsonExtra(v) {
  if (v == null) return null;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return null; }
}

const _smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** BikeModel valve-lift curve (lmax sin(pi x)^1.5 over open..close crank degrees), wrapped over 720 deg. */
function liftAt(deg, open, close, lmax) {
  const a = ((deg % 720) + 720) % 720;
  for (const off of [0, 720, -720]) {
    const b = a + off;
    if (b >= open && b <= close) return lmax * Math.pow(Math.sin(Math.PI * (b - open) / (close - open)), 1.5);
  }
  return 0;
}
/** 0..1 lash take-up ramp: 1 while the valve is open, smoothstep over `ramp` deg before opening / after closing. */
function rampAt(deg, open, close, ramp) {
  const a = ((deg % 720) + 720) % 720;
  let best = 0;
  for (const off of [-720, 0, 720]) {
    const b = a + off;
    if (b >= open && b <= close) return 1;
    if (b >= open - ramp && b < open) best = Math.max(best, _smooth((b - (open - ramp)) / ramp));
    if (b > close && b <= close + ramp) best = Math.max(best, _smooth((close + ramp - b) / ramp));
  }
  return best;
}
function interp(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) {
    if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0 || 1); }
  }
  return tab[tab.length - 1][1];
}

/** model.onPose hook driving the extras.kin rig nodes (spinners, rockers) from state.crankAngle. */
function kinHook(model, list) {
  return (s) => {
    const th = s.crankAngle || 0;
    const deg = THREE.MathUtils.radToDeg(th);
    const e = model.engineParams;
    for (const { obj, kin, base } of list) {
      if (kin.type === 'spin') obj.rotation.z = base + (kin.ratio || 0) * th;
      else if (kin.type === 'rocker' && Array.isArray(kin.table) && kin.table.length > 1) {
        const inV = kin.valve !== 'ex';
        const [o, c] = inV ? [e.ivo, e.ivc] : [e.evo, e.evc];
        const lmax = (inV ? e.valveLiftIn : e.valveLiftEx) * 1000;
        const x = liftAt(deg, o, c, lmax) + (kin.clearanceMm || 0) * rampAt(deg, o, c, kin.rampDeg || 0);
        obj.rotation.z = base + THREE.MathUtils.degToRad(interp(kin.table, x));
      }
    }
  };
}

/** "DISC,FRONT BRAKE" -> "Disc, front brake"; "OIL SEAL (23X35X6)" -> "Oil seal (23x35x6)". */
export function prettyName(oem) {
  if (!oem) return '';
  const s = String(oem).replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function catalogIndex(catalog) {
  const items = new Map();
  if (!catalog) return items;
  for (const a of catalog.assemblies || []) for (const it of a.items || []) items.set(it.id, { a, it });
  return items;
}

function libMaterial(mat, report) {
  const u = mat?.userData || {};
  const lib = u.lib;
  if (!lib) return null;
  if (lib in M) return M[lib];
  const hex = u.hex;
  if (hex && /^paint/.test(lib)) return paint(hex, { metallic: u.metallic === true || u.metallic === 'true' });
  if (hex && /^plastic/.test(lib)) return plastic(hex, { gloss: u.gloss === true || u.gloss === 'true' });
  if (hex && /^powder/.test(lib)) return powder(hex);
  report.unknownMaterials.add(lib);
  return null;
}

/** Matrix of `obj` relative to `root` (both in the same scene graph). */
function relMatrix(obj, root, out = new THREE.Matrix4()) {
  root.updateWorldMatrix(true, false);
  obj.updateWorldMatrix(true, false);
  return out.copy(_inv.copy(root.matrixWorld).invert()).multiply(obj.matrixWorld);
}

function setLocal(obj, m) {
  m.decompose(obj.position, obj.quaternion, obj.scale);
  obj.updateMatrix();
}

export class GLBPartLoader {
  /** @param {{ loader?: GLTFLoader, libraryMaterials?: boolean }} [opts] */
  constructor({ loader = null, libraryMaterials = true } = {}) {
    this.loader = loader || new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.libraryMaterials = libraryMaterials;
  }

  /** Fetch + parse a GLB. @returns {Promise<import('three/addons/loaders/GLTFLoader.js').GLTF>} */
  load(url) {
    return this.loader.loadAsync(url);
  }

  /** Load a GLB and register its parts on `model`. */
  async loadInto(model, url, opts = {}) {
    const gltf = await this.load(url);
    return this.register(model, gltf, { ...opts, source: url });
  }

  /**
   * Register the tagged nodes of a parsed GLB on a BikeModel.
   * @param {import('./bike-model.js').BikeModel} model
   * @param {{scene: THREE.Object3D}} gltf
   * @param {{ catalog?: object, source?: string, explodeScale?: number }} [opts]
   * @returns {{ parts: string[], rig: Record<string,string>, instanced: Record<string,string[]>, warnings: string[], triangles: number }}
   */
  register(model, gltf, { catalog = null, source = '', explodeScale = 1 } = {}) {
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const items = catalogIndex(catalog);
    const report = { parts: [], rig: {}, instanced: {}, warnings: [], unknownMaterials: new Set(), triangles: 0 };

    // ---- snapshot GLB-scene-relative matrices before anything is re-parented
    const glbMat = new Map();
    scene.traverse((o) => glbMat.set(o, relMatrix(o, scene)));

    // ---- materials: swap for the shared library materials
    if (this.libraryMaterials) {
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const swap = (m) => libMaterial(m, report) || m;
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
      });
    }
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
      report.triangles += tris * (o.isInstancedMesh ? o.count : 1);
    });

    // ---- rig: adopt or map
    const target = new Map();              // GLB object -> model object that now stands for it
    const rigNodes = [];
    scene.traverse((o) => { if (typeof o.userData?.rig === 'string' && o.userData.rig) rigNodes.push(o); });
    const kinList = [];
    let engineGlb = null;
    for (const o of rigNodes) {             // traverse order = parents first
      const key = o.userData.rig;
      const arr = ARRAY_RIGS[key];
      const scalar = RIG_KEYS.includes(key);
      if (key === 'engine') engineGlb = o;
      const existing = arr ? null : scalar ? model.rig[key] : model.rig.extra?.[key];
      if (existing && existing.isObject3D) {
        target.set(o, existing);
        report.rig[key] = `mapped onto existing model.rig.${scalar ? '' : 'extra.'}${key}`;
        continue;
      }
      // adopt: parent = the model object standing for the nearest GLB rig ancestor, else root
      let p = o.parent;
      while (p && !target.has(p)) p = p.parent;
      const parentObj = p ? target.get(p) : model.root;
      const local = new THREE.Matrix4();
      if (p) local.copy(_inv.copy(glbMat.get(p)).invert()).multiply(glbMat.get(o));
      else local.copy(glbMat.get(o));
      parentObj.add(o);
      setLocal(o, local);
      if (arr) {
        (model.rig[arr] ||= []).push(o);
        report.rig[`${arr}[${model.rig[arr].length - 1}]`] = `adopted GLB node ${o.name}`;
      } else if (scalar) {
        model.rig[key] = o;
        report.rig[key] = `adopted GLB node ${o.name}`;
      } else {
        (model.rig.extra ||= {})[key] = o;
        report.rig[`extra.${key}`] = `adopted GLB node ${o.name}`;
      }
      if (!model.nodes.has(o.name)) model.nodes.set(o.name, o);
      target.set(o, o);
      const kin = jsonExtra(o.userData.kin);
      if (kin && (kin.type === 'spin' || kin.type === 'rocker') && (kin.axis || 'z') === 'z') {
        kinList.push({ obj: o, kin, base: o.rotation.z });
      }
    }
    model.root.updateMatrixWorld(true);

    // ---- engine kinematic parameters (engine-group space; re-expressed if mapped onto an existing engine)
    const ep = engineGlb && jsonExtra(engineGlb.userData.engineParams);
    if (ep) {
      const e = model.engineParams;
      const eng = target.get(engineGlb);
      const toEng = new THREE.Matrix4();
      if (eng !== engineGlb) {             // GLB engine space -> existing engine-group space
        const engRel = new THREE.Matrix4().multiplyMatrices(_inv.copy(model.root.matrixWorld).invert(), eng.matrixWorld);
        toEng.copy(engRel.invert()).multiply(glbMat.get(engineGlb));
      }
      if (Array.isArray(ep.crankCenter)) e.crankCenter.fromArray(ep.crankCenter).applyMatrix4(toEng);
      if (Array.isArray(ep.cylinderAxis)) e.cylinderAxis.fromArray(ep.cylinderAxis).transformDirection(toEng);
      for (const k of ['stroke', 'rodLength', 'valveLiftIn', 'valveLiftEx', 'ivo', 'ivc', 'evo', 'evc']) {
        if (Number.isFinite(ep[k])) e[k] = ep[k];
      }
      e.meta = ep;                          // provenance, per-valve geometry, clearances (read-only info)
      report.engineParams = Object.keys(ep);
    }
    if (kinList.length) {
      const prev = model.onPose;
      const hook = kinHook(model, kinList);
      model.onPose = prev ? (s, m) => { prev(s, m); hook(s, m); } : hook;
      report.kin = kinList.map((k) => `${k.obj.name}:${k.kin.type}`);
    }

    // ---- parts (parents first)
    // extras.partOf names the GLB node this piece belongs to; a partOf that is no node of this GLB (a catalogue
    // item id: the two crankcase halves of the CRANKCASE SET, the head + cam housing of HEAD ASSY) keeps the piece
    // a part of its own (else it would be an orphan mesh with no part record)
    const nodeNames = new Set();
    scene.traverse((o) => { if (o.name) nodeNames.add(o.name); });
    for (const r of rigNodes) r.traverse((o) => { if (o.name) nodeNames.add(o.name); });
    const isPart = (o) => o.userData?.partId && !(o.userData.partOf && nodeNames.has(o.userData.partOf)) && !o.userData.rig;
    const partNodes = [];
    scene.traverse((o) => { if (isPart(o)) partNodes.push(o); });
    // GLB nodes moved out of `scene` by adoption are no longer reached by scene.traverse:
    for (const r of rigNodes) r.traverse((o) => { if (isPart(o) && !partNodes.includes(o)) partNodes.push(o); });
    const depth = (o) => { let d = 0; for (let p = o.parent; p; p = p.parent) d++; return d; };
    partNodes.sort((a, b) => depth(a) - depth(b));

    const rootInv = new THREE.Matrix4();
    for (const o of partNodes) {
      const u = o.userData;
      const id = o.name || u.partId;
      let p = o.parent;
      while (p && !target.has(p)) p = p.parent;
      const parentObj = p ? target.get(p) : model.root;
      // bike-root-space placement: GLB scene space == bike root space
      model.root.updateMatrixWorld(true);
      rootInv.copy(model.root.matrixWorld).invert();
      const parentRel = new THREE.Matrix4().multiplyMatrices(rootInv, parentObj.matrixWorld);
      const local = new THREE.Matrix4().copy(parentRel).invert().multiply(glbMat.get(o));
      const ref = u.item ? items.get(u.item) : null;
      const it = ref?.it;
      let group = u.group || it?.group || ref?.a?.group;
      if (!GROUPS[group]) {
        report.warnings.push(`${id}: group "${group}" not in GROUPS, using hardware`);
        group = 'hardware';
      }
      const oem = it?.oemName || u.oemName || '';
      const est = (u.prov || []).filter((r) => r.tag === 'estimated').map((r) => `${r.key} ±${r.tol}`);
      const info = {
        spec: [oem, u.partNo || it?.partNo].filter(Boolean).join(' · ') || undefined,
        partNo: u.partNo || it?.partNo,
        oemName: oem || undefined,
        fiche: u.fiche,
        ref: u.ref,
        qty: u.qty ?? it?.qty,
        item: u.item,
        side: u.side,
        modelled: u.modelled,
        lod: u.lod,
        instances: u.instances,
        estimated: est.length ? est : undefined,
        source,
      };
      if (o.parent) o.parent.remove(o);
      setLocal(o, local);
      const explode = (u.explode || [0, 0, 0]).map((v) => v * explodeScale);
      model.addPart({ id, name: prettyName(oem) || id, group, object: o, parent: parentObj, explode,
        explodeDelay: Math.min(0.8, Math.max(0, u.explodeDelay || 0)), info });
      target.set(o, o);
      report.parts.push(id);
      // instanced meshes of this part (not of its sub-parts): node ids per instance, for picking
      const own = (c) => { for (let n = c; n && n !== o; n = n.parent) if (isPart(n)) return false; return true; };
      o.traverse((c) => {
        if (c.isInstancedMesh && own(c)) (report.instanced[id] ||= []).push(...(c.userData.instances || []));
      });
    }
    if (report.unknownMaterials.size) report.warnings.push(`materials without a library match: ${[...report.unknownMaterials].join(', ')}`);
    delete report.unknownMaterials;
    return report;
  }
}

/**
 * KHR_materials_variants of a parsed GLB (three.js' GLTFLoader reads the extension but has no switcher).
 * Call BEFORE loader.register() (register moves the GLB nodes out of gltf.scene). Variant materials are built the
 * way register() builds the default ones (extras.lib -> library material / paint / plastic / powder by extras.hex),
 * else loaded from the GLB. Returns { names, targets, select(name|null), current }; select(null) = default materials.
 * `onSwap(mesh, material)` (optional) applies a material: a host that caches materials per mesh (PartStyler ghost /
 * x-ray) can update its cache instead of the mesh.
 */
export async function materialVariants(gltf, { libraryMaterials = true, onSwap = null } = {}) {
  const parser = gltf.parser;
  const json = parser?.json || {};
  const names = (json.extensions?.KHR_materials_variants?.variants || []).map((v) => v.name);
  const ctl = { names, targets: [], current: null, select: () => false };
  if (!names.length) return ctl;
  const report = { unknownMaterials: new Set() };
  const cache = new Map();
  const matFor = async (mi) => {
    if (mi == null) return null;
    if (cache.has(mi)) return cache.get(mi);
    const ex = json.materials?.[mi]?.extras || {};
    let m = libraryMaterials ? libMaterial({ userData: ex }, report) : null;
    if (!m) m = await parser.getDependency('material', mi);
    cache.set(mi, m);
    return m;
  };
  const meshes = [];
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const a = parser.associations?.get(o);
    if (!a || a.meshes == null) continue;
    const prim = json.meshes?.[a.meshes]?.primitives?.[a.primitives ?? 0];
    const maps = prim?.extensions?.KHR_materials_variants?.mappings;
    if (!maps?.length) continue;
    const byVariant = new Map();
    for (const mp of maps) for (const v of mp.variants || []) byVariant.set(v, await matFor(mp.material));
    ctl.targets.push({ mesh: o, def: await matFor(prim.material) || o.material, byVariant });
  }
  const swap = onSwap || ((mesh, m) => { mesh.material = m; });
  ctl.select = (name) => {
    const vi = name == null ? -1 : names.indexOf(name);
    if (name != null && vi < 0) return false;
    for (const t of ctl.targets) swap(t.mesh, (vi >= 0 && t.byVariant.get(vi)) || t.def);
    ctl.current = vi >= 0 ? name : null;
    return true;
  };
  return ctl;
}

/** Catalogue item ids of an instanced pick: (InstancedMesh, instanceId) -> node id. */
export function instanceNodeId(object, instanceId) {
  const list = object?.userData?.instances;
  return Array.isArray(list) && instanceId != null ? list[instanceId] ?? null : null;
}
