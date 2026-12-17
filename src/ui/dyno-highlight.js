// X-ray highlight of the engaged gear pair (rolling-road mode). Works with the two ways the bikes name their
// gearbox: separate parts per gear (`main_gear_<n>` / `counter_gear_<n>`, XR650L) or a gear-shaft part whose
// gears are children named `gear<i>` (primitives.gearShaft(), i = 0 → 1st: `gearbox_mainshaft` /
// `gearbox_countershaft` or `mainshaft` / `countershaft`). The glow is an additive overlay mesh that shares the
// gear's geometry, parented to it (turns with the shaft, follows the explode), never pickable, never shadowed.
import * as THREE from 'three';

const SHAFT_IDS = [['gearbox_mainshaft', 'gearbox_countershaft'], ['mainshaft', 'countershaft']];

export class GearHighlight {
  constructor() {
    this.model = null;
    this.gear = -1;
    this.overlays = [];
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffb12b, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false,
    });
    this.mat.name = 'dynoGearGlow';
  }

  /** The gear objects (one per shaft) for gear g on this model, or []. */
  static gearObjects(model, g) {
    if (!model || !(g > 0)) return [];
    const byId = model.partById;
    const out = [];
    for (const id of [`main_gear_${g}`, `counter_gear_${g}`]) { const r = byId?.get(id); if (r?.object) out.push(r.object); }
    if (out.length) return out;
    for (const ids of SHAFT_IDS) {
      for (const id of ids) {
        const o = byId?.get(id)?.object?.getObjectByName?.(`gear${g - 1}`);
        if (o) out.push(o);
      }
      if (out.length) break;
    }
    return out;
  }

  /** Show the glow on gear g (0 / null = none). Rebuilt only when the model or the gear changes. */
  set(model, g) {
    g = g > 0 ? g : 0;
    if (model === this.model && g === this.gear) return this.overlays.length;
    this.clear();
    this.model = model; this.gear = g;
    for (const obj of GearHighlight.gearObjects(model, g)) {
      const meshes = [];
      obj.traverse((o) => { if (o.isMesh && !o.userData.dynoGlow) meshes.push(o); });
      for (const m of meshes) {
        const ov = new THREE.Mesh(m.geometry, this.mat);
        ov.name = 'dynoGearGlow';
        ov.userData.dynoGlow = true;
        ov.raycast = () => {};
        ov.castShadow = false; ov.receiveShadow = false;
        ov.renderOrder = 20;
        m.add(ov);
        this.overlays.push(ov);
      }
    }
    return this.overlays.length;
  }

  clear() {
    for (const ov of this.overlays) ov.parent?.remove(ov);
    this.overlays = [];
    this.model = null; this.gear = -1;
  }

  /** Pulse (called per frame while visible). */
  tick(t) { this.mat.opacity = 0.3 + 0.12 * Math.sin(t * 5); }
}
