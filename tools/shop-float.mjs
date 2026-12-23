// Which parts hang in the air? Parts are drawn into a 5 mm grid; two parts touch when they fill the same or neighbouring
// cells (a gap up to about 5 mm always counts as touching, one over 17 mm never does). Whatever has no chain of touching
// parts to the main body of the bike is loose. The grid of the stock bike is kept, so a build costs only its new parts.
import * as THREE from 'three';
import { ownMeshes } from '../src/core/aftermarket/meshes.js';

const S = 0.005, X = 4194304, Y = 2048, NEAR = [0];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) NEAR.push(x * X + y * Y + z);

function cells(part, back) {
  const out = new Set(), v = [0, 1, 2].map(() => new THREE.Vector3()), w = new THREE.Matrix4();
  for (const m of ownMeshes(part)) {
    w.multiplyMatrices(back, m.matrixWorld);
    const a = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : a.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(a, ix ? ix.getX(i + k) : i + k).applyMatrix4(w);
      const [p, q, r] = v, N = Math.min(120, Math.ceil(Math.max(p.distanceTo(q), q.distanceTo(r), r.distanceTo(p)) / S * 1.2)) || 1;
      for (let j = 0; j <= N; j++) for (let k = 0; j + k <= N; k++) {
        const s = j / N, t = k / N, u = 1 - s - t;
        out.add((Math.round((p.x * s + q.x * t + r.x * u) / S) + 500) * X + (Math.round((p.y * s + q.y * t + r.y * u) / S) + 500) * Y + Math.round((p.z * s + q.z * t + r.z * u) / S) + 500);
      }
    }
  }
  return out;
}

export function floatCheck(model) {
  // in the frame of the bike: other wheels lift and pitch all of it
  const body = model.parts.find((p) => /^(main_)?frame/.test(p.id)) || model.parts.find((p) => p.parentObject === model.root), home = (model.root.updateMatrixWorld(true), body.object.matrixWorld.clone());
  const back = new THREE.Matrix4(), w = new THREE.Matrix4(), pose = (p) => ownMeshes(p).map((m) => [m.geometry, w.multiplyMatrices(back, m.matrixWorld).elements.slice()]);
  const same = (a, b) => a?.length === b.length && a.every(([g, m], i) => g === b[i][0] && m.every((e, k) => Math.abs(e - b[i][1][k]) < 0.003));
  const visible = () => { model.root.updateMatrixWorld(true); back.multiplyMatrices(home, body.object.matrixWorld.clone().invert()); return model.parts.filter((p) => !p.configHidden && p.object.visible && ownMeshes(p).length); };
  const stock = new Map(visible().map((p) => [p.id, { pose: pose(p), cells: cells(p, back) }])), grid = new Map(), touch = new Map();
  for (const [id, s] of stock) { touch.set(id, new Set()); for (const c of s.cells) { const g = grid.get(c); if (g) g.push(id); else grid.set(c, [id]); } }
  for (const [c, g] of grid) for (const d of NEAR) for (const b of grid.get(c + d) || []) for (const a of g) if (a !== b) touch.get(a).add(b);
  const loose = (skip = () => false) => {
    const parts = visible().filter((p) => !skip(p)), old = new Set(), added = new Map();
    for (const p of parts) if (same(stock.get(p.id)?.pose, pose(p))) old.add(p.id); else added.set(p.id, cells(p, back));
    // the main body: the largest group of touching stock parts
    let held = new Set(); const seen = new Set();
    for (const id of old) if (!seen.has(id)) {
      const group = new Set([id]); for (const a of group) for (const b of touch.get(a)) if (old.has(b)) group.add(b);
      for (const a of group) seen.add(a); if (group.size > held.size) held = group;
    }
    // what touches it is held too, and so on until nothing more joins
    const mine = new Set(), open = new Set(parts.map((p) => p.id).filter((id) => !held.has(id)));
    const holds = (id) => {
      if (old.has(id)) for (const b of touch.get(id)) if (held.has(b)) return true;
      for (const c of added.get(id) || stock.get(id).cells) for (const d of NEAR) {
        if (mine.has(c + d)) return true;
        if (added.has(id)) for (const b of grid.get(c + d) || []) if (held.has(b) && old.has(b)) return true;
      }
      return false;
    };
    for (let more = true; more;) { more = false; for (const id of open) if (holds(id)) { open.delete(id); held.add(id); if (added.has(id)) for (const c of added.get(id)) mine.add(c); more = true; } }
    return [...open];
  };
  // Matters for the bike's own model: what is loose on the stock bike already (`known`), and what only a silencer beside it
  // holds there (`hung`), as long as such a group stays together.
  const exhaust = (p) => p.group === 'exhaust', pipes = new Set(model.parts.filter(exhaust).map((p) => p.id)), known = new Set(loose()), hung = new Set(loose(exhaust));
  return { known, loose() {
    const now = new Set(visible().map((p) => p.id));
    return loose().filter((id) => {
      if (!stock.has(id)) return true;
      const mates = [...touch.get(id)]; if (known.has(id) || (hung.has(id) && mates.some((b) => now.has(b) && !pipes.has(b)))) return false;
      return mates.some((b) => !now.has(b)); // at fault when a part it touched has gone
    });
  } };
}
