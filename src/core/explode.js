// ─────────────────────────────────────────────────────────────────────────────
// ExplodeController — animates BikeModel.setExplode(t, groups) toward a target,
// supports per-group explode toggles and computes label anchors per group/part.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { GROUPS } from './bike-model.js';
import { localBounds } from './viewer.js';

const _v = new THREE.Vector3();

export class ExplodeController {
  constructor() {
    this.model = null;
    this.value = 0;      // current (animated)
    this.target = 0;     // goal
    this.speed = 1.25;   // units per second (eased)
    this.enabledGroups = new Set(Object.keys(GROUPS)); // groups that explode
    this.onChange = null;
    this.mix = null;     // (part) → 0..1 scales one part's share of the spread (src/ui/strip-down.js)
    this._localCenters = new Map(); // partId → local-space centre of the part's meshes
  }

  setModel(model) {
    this.model = model;
    this.value = 0;
    this.target = 0;
    this._localCenters.clear();
    if (!model) return;
    model.setExplode(0);
    model.root.updateMatrixWorld(true);
    // cache per-part local bounding centres (part object space) for cheap per-frame anchors
    const inv = new THREE.Matrix4();
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    for (const p of model.parts) {
      box.makeEmpty();
      inv.copy(p.object.matrixWorld).invert();
      p.object.traverse((o) => {
        if (!o.isMesh || o.userData.partId !== p.id) return;
        const bb = localBounds(o);
        if (!bb || bb.isEmpty()) return;
        tmp.copy(bb).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
        box.union(tmp);
      });
      const size = box.isEmpty() ? 0 : box.getSize(_v).length();
      this._localCenters.set(p.id, { c: box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()), size });
    }
  }

  /** Set the explode goal. instant → jump. */
  set(t, { instant = false } = {}) {
    this.target = THREE.MathUtils.clamp(t, 0, 1);
    if (instant) { this.value = this.target; this._apply(); }
  }

  setGroupEnabled(group, on) {
    if (on) this.enabledGroups.add(group); else this.enabledGroups.delete(group);
    this._apply();
  }

  setEnabledGroups(set) {
    this.enabledGroups = new Set(set);
    this._apply();
  }

  get animating() { return Math.abs(this.value - this.target) > 1e-4; }

  update(dt) {
    if (!this.model) return false;
    if (!this.animating) return false;
    const d = this.target - this.value;
    // exponential approach with a minimum speed → smooth ease-out, never stalls
    const step = Math.sign(d) * Math.max(Math.abs(d) * (1 - Math.exp(-dt * 5)), this.speed * 0.15 * dt);
    this.value = Math.abs(step) >= Math.abs(d) ? this.target : this.value + step;
    this._apply();
    return true;
  }

  _apply() {
    if (!this.model) return;
    const all = this.enabledGroups.size === Object.keys(GROUPS).length;
    this.model.setExplode(this.value, all ? null : this.enabledGroups, this.mix);
    this.onChange?.(this.value);
  }

  /** Re-apply after `mix` changed. */
  refresh() { this._apply(); }

  /** World-space centre of a part (uses cached local centre). */
  partCenter(partId, out = new THREE.Vector3()) {
    const p = this.model?.partById.get(partId);
    if (!p) return out.set(0, 0, 0);
    const lc = this._localCenters.get(partId);
    return out.copy(lc ? lc.c : _v.set(0, 0, 0)).applyMatrix4(p.object.matrixWorld);
  }

  partSize(partId) { return this._localCenters.get(partId)?.size ?? 0; }

  /**
   * One anchor per group: the largest visible part closest to the group's centroid,
   * so the leader-line dot lands on real geometry.
   * @param {(part)=>boolean} visibleFn
   */
  groupAnchors(visibleFn = () => true) {
    const out = [];
    if (!this.model) return out;
    const by = this.model.partsByGroup();
    for (const [group, parts] of by) {
      const vis = parts.filter(visibleFn);
      if (!vis.length) continue;
      const centroid = new THREE.Vector3();
      let wsum = 0;
      const centers = vis.map((p) => {
        const c = this.partCenter(p.id);
        const w = 0.02 + this.partSize(p.id);
        centroid.addScaledVector(c, w); wsum += w;
        return { p, c, w };
      });
      centroid.multiplyScalar(1 / wsum);
      let best = null, bestScore = Infinity;
      for (const e of centers) {
        const score = e.c.distanceTo(centroid) / (0.15 + e.w);
        if (score < bestScore) { bestScore = score; best = e; }
      }
      out.push({ group, count: parts.length, anchor: best.c, partId: best.p.id });
    }
    return out;
  }
}
