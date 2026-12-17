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
//   * parts: every node with extras.partId (and no extras.partOf, which marks pieces that belong to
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
// The GLB's own extras stay on object.userData (three.js GLTFLoader behaviour).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GROUPS } from './bike-model.js';
import { M, paint, plastic, powder } from './materials.js';

const RIG_KEYS = ['steer', 'forkSlider', 'frontWheel', 'swingarm', 'rearWheel', 'engine', 'crank', 'piston', 'conrod'];
const _inv = new THREE.Matrix4();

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
  if (hex && /^paint/.test(lib)) return paint(hex);
  if (hex && /^plastic/.test(lib)) return plastic(hex);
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
    scene.traverse((o) => { if (o.userData?.rig && RIG_KEYS.includes(o.userData.rig)) rigNodes.push(o); });
    for (const o of rigNodes) {             // traverse order = parents first
      const key = o.userData.rig;
      const existing = model.rig[key];
      if (existing && existing.isObject3D) {
        target.set(o, existing);
        report.rig[key] = `mapped onto existing model.rig.${key}`;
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
      model.rig[key] = o;
      if (!model.nodes.has(o.name)) model.nodes.set(o.name, o);
      target.set(o, o);
      report.rig[key] = `adopted GLB node ${o.name}`;
    }
    model.root.updateMatrixWorld(true);

    // ---- parts (parents first)
    const isPart = (o) => o.userData?.partId && !o.userData.partOf && !o.userData.rig;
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

/** Catalogue item ids of an instanced pick: (InstancedMesh, instanceId) -> node id. */
export function instanceNodeId(object, instanceId) {
  const list = object?.userData?.instances;
  return Array.isArray(list) && instanceId != null ? list[instanceId] ?? null : null;
}
