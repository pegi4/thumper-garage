// DR650SE OEM build: runtime re-sweep of the cables / hoses / harness branches that span a moving part (MODELING-PLAN
// 5.2 step 14). The GLB carries the CAD sweep of every route at the rest pose plus its route in extras.cable
// (waypoints in bike mm, each tagged with the frame it rides on: frame | steer | slider | swingarm, and its kind:
// end / stub / guide / clamp = anchored, free = routed between anchors). When the steering, fork or swingarm leaves
// the rest pose, the routes that touch a moved frame are re-swept with the asset pipeline's rule
// (tools/asset-pipeline/cad/lib/cable_route.py: anchored points ride on their frame, free points blend between the
// transforms of the anchors either side of them by arc length); back at rest the exact CAD mesh is shown again.
// The runtime tube is a centripetal Catmull-Rom through the waypoints with the route's OD (no end boots / ferrules).
// In an exploded view the routes are hidden (they would hang between parts that moved apart).
import * as THREE from 'three';

const RIG_OF = { steer: 'steer', slider: 'forkSlider', swingarm: 'swingarm' };
const EPS = 1e-6;

function parse(v) {
  if (v == null) return null;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return null; }
}

/** Root-relative matrix of an object (root may move in ride mode). */
function rel(o, root, out) {
  root.updateWorldMatrix(true, false);
  o.updateWorldMatrix(true, false);
  return out.copy(root.matrixWorld).invert().multiply(o.matrixWorld);
}

export function cableResweep(model) {
  const root = model.root;
  const routes = [];
  for (const p of model.parts) {
    const c = parse(p.object.userData?.cable);
    if (!c?.waypoints?.length || !p.object.isMesh) continue;
    const frames = new Set(c.waypoints.map((w) => w.frame));
    const moving = [...frames].filter((f) => f !== 'frame');
    routes.push({ part: p, cable: c, moving, mesh: p.object, geo0: p.object.geometry, swept: null, wrap: null });
  }
  // visibility toggles on an identity wrapper above each route (the PartStyler caches / restores mesh.visible)
  for (const r of routes) {
    const o = r.mesh, par = o.parent;
    if (!par) continue;
    const w = new THREE.Group();
    w.name = `${o.name || r.part.id}__route`;
    w.userData.cableWrapper = true;
    const i = par.children.indexOf(o);
    par.remove(o); w.add(o);
    par.children.splice(i, 0, w); w.parent = par;
    r.wrap = w;
  }
  const rigs = {};
  const rest = {};
  for (const f of new Set(routes.flatMap((r) => r.moving))) {
    const o = model.rig[RIG_OF[f]];
    if (!o) continue;
    rigs[f] = o;
    rest[f] = rel(o, root, new THREE.Matrix4());
  }
  const live = routes.filter((r) => r.moving.length && r.moving.every((f) => rigs[f]));
  const cur = {}, T = {};
  const tmp = new THREE.Matrix4(), inv = new THREE.Matrix4();
  let lastKey = '';
  let hidden = false;
  const stats = { routes: routes.length, moving: live.length, sweeps: 0, lastMs: 0 };

  function transforms() {
    let key = '';
    for (const f of Object.keys(rigs)) {
      cur[f] = rel(rigs[f], root, cur[f] || new THREE.Matrix4());
      T[f] = (T[f] || new THREE.Matrix4()).copy(cur[f]).multiply(inv.copy(rest[f]).invert());
      key += T[f].elements.map((x) => x.toFixed(5)).join(',') + '|';
    }
    return key;
  }
  function atRest(f) {
    if (f === 'frame' || !T[f]) return true;
    const e = T[f].elements;
    for (let i = 0; i < 16; i++) if (Math.abs(e[i] - (i % 5 === 0 ? 1 : 0)) > EPS) return false;
    return true;
  }
  function sweep(r) {
    const W = r.cable.waypoints;
    const P = W.map((w) => new THREE.Vector3(w.mm[0], w.mm[1], w.mm[2]).multiplyScalar(0.001));
    const s = [0];
    for (let i = 1; i < P.length; i++) s.push(s[i - 1] + P[i].distanceTo(P[i - 1]));
    const anch = W.map((w, i) => (w.kind !== 'free' ? i : -1)).filter((i) => i >= 0);
    const Tm = (i) => (W[i].frame === 'frame' || !T[W[i].frame] ? null : T[W[i].frame]);
    const out = P.map((p, i) => {
      if (W[i].kind !== 'free') { const t = Tm(i); return t ? p.clone().applyMatrix4(t) : p.clone(); }
      let a = -1, b = -1;
      for (const k of anch) { if (k < i) a = k; else if (b < 0 && k > i) b = k; }
      const pa = a >= 0 && Tm(a) ? p.clone().applyMatrix4(Tm(a)) : p.clone();
      const pb = b >= 0 && Tm(b) ? p.clone().applyMatrix4(Tm(b)) : p.clone();
      const f = a >= 0 && b >= 0 ? (s[i] - s[a]) / Math.max(1e-9, s[b] - s[a]) : (a >= 0 ? 0 : 1);
      return pa.lerp(pb, f);
    });
    // drop coincident neighbours (end + stub at one spot) so the curve has no zero-length segment
    const pts = out.filter((p, i) => i === 0 || p.distanceToSquared(out[i - 1]) > 1e-8);
    if (pts.length < 2) return null;
    // into the cable mesh's local frame
    rel(r.mesh, root, tmp);
    inv.copy(tmp).invert();
    for (const p of pts) p.applyMatrix4(inv);
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const len = curve.getLength();
    const segs = THREE.MathUtils.clamp(Math.round(len / 0.008), 12, 360);
    return new THREE.TubeGeometry(curve, segs, (r.cable.od || 6) / 2000, 8, false);
  }

  return {
    stats,
    /** Re-sweep after a pose: rebuild the routes whose frames left the rest pose, restore the CAD mesh at rest. */
    update() {
      if (!live.length || hidden) return;
      const key = transforms();
      if (key === lastKey) return;
      lastKey = key;
      const t0 = performance.now();
      for (const r of live) {
        const restNow = r.moving.every((f) => atRest(f));
        if (restNow) {
          if (r.swept) { r.mesh.geometry = r.geo0; r.swept.dispose(); r.swept = null; }
          continue;
        }
        const g = sweep(r);
        if (!g) continue;
        if (r.swept) r.swept.dispose();
        r.swept = g;
        r.mesh.geometry = g;
        stats.sweeps++;
      }
      stats.lastMs = Math.round((performance.now() - t0) * 100) / 100;
    },
    /** Hide / show every route (explode). */
    setHidden(h) {
      if (h === hidden) return;
      hidden = h;
      for (const r of routes) if (r.wrap) r.wrap.visible = !h;
      if (!h) lastKey = '';
    },
    get hidden() { return hidden; },
    parts: routes.map((r) => r.part.id),
  };
}
