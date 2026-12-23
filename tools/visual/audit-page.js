// Model-free geometry and material checks, run inside the garage page on the live scene (see audit.mjs).
import * as THREE from 'three';
import { place, applyTweak } from '/tools/visual/page.js';

const VIEWS = { right: [0, 4], 'right-front': [38, 14], front: [90, 6], 'left-front': [142, 14], left: [180, 4], 'left-rear': [218, 14], rear: [270, 8], 'right-rear': [322, 14], top: [10, 70], low: [30, -8], lowleft: [205, -8] };
const W = 1100, H = 800;

function meshes(model) {
  const out = [];
  const shown = (o) => { for (let a = o; a; a = a.parent) if (!a.visible) return false; return true; };
  model.root.traverse((o) => {
    if (!o.isMesh || !shown(o)) return;
    let a = o; while (a && !model.partById.has(a.userData.partId)) a = a.parent;
    out.push({ o, part: a?.userData.partId || '(none)', mat: Array.isArray(o.material) ? o.material[0] : o.material });
  });
  return out;
}

/** World-space triangles of a mesh, instances included: Float32Array of 9 per triangle. */
function triangles(o) {
  const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, k = o.isInstancedMesh ? o.count : 1;
  const out = new Float32Array(Math.floor(n / 3) * 9 * k), v = new THREE.Vector3(), m = new THREE.Matrix4(), im = new THREE.Matrix4();
  let j = 0;
  for (let q = 0; q < k; q++) {
    m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(q, im); m.multiply(im); }
    for (let i = 0; i + 2 < n; i += 3) for (let c = 0; c < 3; c++) { v.fromBufferAttribute(p, ix ? ix.getX(i + c) : i + c).applyMatrix4(m); out[j++] = v.x; out[j++] = v.y; out[j++] = v.z; }
  }
  return out;
}

const key = (x, y, z) => (Math.round(x) + 2048) * 16777216 + (Math.round(y) + 2048) * 4096 + Math.round(z) + 2048;

function geometryChecks(model, list) {
  const parts = new Map();
  let zero = 0; const zeroBy = {};
  for (const { o, part } of list) {
    if (part === '(none)') continue;
    let p = parts.get(part); if (!p) parts.set(part, p = { id: part, tris: [], box: new THREE.Box3() });
    const t = triangles(o); p.tris.push(t);
    let z = 0;
    for (let i = 0; i < t.length; i += 9) {
      const ax = t[i + 3] - t[i], ay = t[i + 4] - t[i + 1], az = t[i + 5] - t[i + 2], bx = t[i + 6] - t[i], by = t[i + 7] - t[i + 1], bz = t[i + 8] - t[i + 2];
      if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 1e-11) z++;
      p.box.expandByPoint(new THREE.Vector3(t[i], t[i + 1], t[i + 2])); p.box.expandByPoint(new THREE.Vector3(t[i + 3], t[i + 4], t[i + 5])); p.box.expandByPoint(new THREE.Vector3(t[i + 6], t[i + 7], t[i + 8]));
    }
    zero += z; if (z) zeroBy[part] = (zeroBy[part] || 0) + z;
  }
  // surface samples on a 3 mm voxel grid
  const S = 0.003, grid = new Map(), all = [...parts.values()];
  all.forEach((p, pi) => {
    const seen = new Set(); p.pts = [];
    for (const t of p.tris) for (let i = 0; i < t.length; i += 9) {
      const e = Math.max(Math.hypot(t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]), Math.hypot(t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]), Math.hypot(t[i + 6] - t[i + 3], t[i + 7] - t[i + 4], t[i + 8] - t[i + 5]));
      const n = Math.min(200, Math.max(1, Math.ceil(e / (S * 0.9))));
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
        const u = a / n, v = b / n, w = 1 - u - v, x = t[i] * w + t[i + 3] * u + t[i + 6] * v, y = t[i + 1] * w + t[i + 4] * u + t[i + 7] * v, z = t[i + 2] * w + t[i + 5] * u + t[i + 8] * v;
        const k = key(x / S, y / S, z / S); if (seen.has(k)) continue; seen.add(k);
        p.pts.push(x, y, z);
        let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(pi);
      }
    }
    p.vox = seen;
  });
  // connectivity: parts closer than about 5 mm touch
  const up = all.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const near = (pi, r, stop) => { // smallest voxel distance <= r to another component
    const p = all[pi], me = find(pi); let best = null;
    const step = Math.max(3, Math.floor(p.pts.length / 3 / 1500) * 3);
    for (let i = 0; i < p.pts.length; i += step) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
      const g = grid.get(key(p.pts[i] / S + a, p.pts[i + 1] / S + b, p.pts[i + 2] / S + c)); if (!g) continue;
      for (const q of g) if (find(q) !== me) { const d = Math.hypot(a, b, c); if (!best || d < best.d) { best = { d, q }; if (stop) return best; } }
    }
    return best;
  };
  for (const [k, g] of grid) {
    for (let i = 1; i < g.length; i++) up[find(g[i])] = find(g[0]);
    for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, -1, 0], [1, 0, -1], [0, 1, -1]]) { const h = grid.get(k + a * 16777216 + b * 4096 + c); if (h) up[find(h[0])] = find(g[0]); }
  }
  const size = new Map(); all.forEach((p, i) => { const r = find(i); size.set(r, (size.get(r) || 0) + p.pts.length); });
  const main = [...size].sort((a, b) => b[1] - a[1])[0][0], floating = [];
  for (const r of size.keys()) {
    if (r === main) continue;
    const ids = all.map((_, i) => i).filter((i) => find(i) === r); let gap = null;
    for (const i of ids) { const n = near(i, 7); if (n && (!gap || n.d < gap.d)) gap = n; }
    floating.push({ parts: ids.map((i) => all[i].id), gapMm: gap ? +(gap.d * S * 1000).toFixed(0) : '>21', nearest: gap ? all[gap.q].id : null });
  }
  // deep intersections: samples of A inside closed part B and more than 6 mm from B's surface
  const deep = [], C = 0.006;
  for (const p of all) p.closed = null;
  const bins = (p) => p.bins ??= (() => { const m = new Map(); for (const t of p.tris) for (let i = 0; i < t.length; i += 9) {
    const y0 = Math.min(t[i + 1], t[i + 4], t[i + 7]), y1 = Math.max(t[i + 1], t[i + 4], t[i + 7]), z0 = Math.min(t[i + 2], t[i + 5], t[i + 8]), z1 = Math.max(t[i + 2], t[i + 5], t[i + 8]);
    for (let a = Math.floor(y0 / C); a <= Math.floor(y1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) { const k = a * 65536 + b; let g = m.get(k); if (!g) m.set(k, g = []); g.push(t, i); }
  } return m; })();
  const inside = (p, x, y, z) => { // x-ray parity both ways; an open shell fails the even-total test
    y += 1.3e-5; z += 0.9e-5; const g = bins(p).get(Math.floor(y / C) * 65536 + Math.floor(z / C)); if (!g) return false;
    let l = 0, r = 0;
    for (let n = 0; n < g.length; n += 2) {
      const t = g[n], i = g[n + 1], ay = t[i + 1] - y, az = t[i + 2] - z, by = t[i + 4] - y, bz = t[i + 5] - z, cy = t[i + 7] - y, cz = t[i + 8] - z;
      const w0 = by * cz - bz * cy, w1 = cy * az - cz * ay, w2 = ay * bz - az * by, s = w0 + w1 + w2; if (Math.abs(s) < 1e-14) continue;
      if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) { if ((w0 * t[i] + w1 * t[i + 3] + w2 * t[i + 6]) / s > x) r++; else l++; }
    }
    return l % 2 === 1 && r % 2 === 1;
  };
  const clear = (p, x, y, z, r) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) if (p.vox.has(key(x / S + a, y / S + b, z / S + c))) return false; return true; };
  for (const A of all) for (const B of all) {
    if (A === B || !A.box.intersectsBox(B.box)) continue;
    const n = A.pts.length / 3, step = Math.max(1, Math.floor(n / 220)) * 3; let hit = 0, tot = 0, c = [0, 0, 0];
    for (let i = 0; i < A.pts.length; i += step) {
      tot++; const x = A.pts[i], y = A.pts[i + 1], z = A.pts[i + 2];
      if (x < B.box.min.x || x > B.box.max.x || y < B.box.min.y || y > B.box.max.y || z < B.box.min.z || z > B.box.max.z) continue;
      if (inside(B, x, y, z) && clear(B, x, y, z, 2)) { hit++; c[0] += x; c[1] += y; c[2] += z; }
    }
    if (hit >= 3 && hit / tot > 0.02) deep.push({ part: A.id, inside: B.id, share: +(hit / tot).toFixed(2), at: c.map((v) => +(v / hit).toFixed(3)) });
  }
  // left/right pairs by name
  const pairs = [], ids = new Set(all.map((p) => p.id)), swap = [['left', 'right'], ['_l', '_r'], ['lh', 'rh']];
  for (const p of all) for (const [l, r] of swap) for (const [a, b] of [[l, r], [r, l]]) {
    const re = new RegExp(`(^|_)${a.replace('_', '')}(?=_|$)`); if (!re.test(p.id)) continue;
    const q = p.id.replace(re, `$1${b.replace('_', '')}`);
    if (!ids.has(q)) pairs.push({ part: p.id, missing: q });
    else if (a === l) {
      const o = parts.get(q), d = Math.max(Math.abs(p.box.min.x - o.box.min.x), Math.abs(p.box.max.x - o.box.max.x), Math.abs(p.box.min.y - o.box.min.y), Math.abs(p.box.max.y - o.box.max.y), Math.abs(p.box.min.z + o.box.max.z), Math.abs(p.box.max.z + o.box.min.z));
      if (d > 0.012) pairs.push({ part: p.id, partner: q, boxDiffMm: Math.round(d * 1000) });
    }
  }
  return { parts: all.length, floating, deep, pairs, zeroArea: { total: zero, by: Object.entries(zeroBy).sort((a, b) => b[1] - a[1]).slice(0, 12) } };
}

/** Per-pixel mesh id + facing flags from several cameras. */
function renderChecks(model, list) {
  const { viewer: v } = window.__app, r = v.renderer, saved = list.map((m) => m.o.material);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  list.forEach((m, i) => {
    const s = m.mat;
    // Glass has depthWrite off in the app. Copying that would let the far wall of a closed lens draw over its front
    // and count as a culled back face, so every surface writes depth here: the nearest one decides.
    m.o.material = new THREE.ShaderMaterial({
      uniforms: { id: { value: i + 1 }, back: { value: s.side === THREE.BackSide ? 1 : 0 } }, side: THREE.DoubleSide,
      polygonOffset: s.polygonOffset, polygonOffsetFactor: s.polygonOffsetFactor, polygonOffsetUnits: s.polygonOffsetUnits, depthWrite: true, depthTest: true,
      vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ mat4 m = modelViewMatrix;
        #ifdef USE_INSTANCING
        m = m * instanceMatrix;
        #endif
        vec4 p = m * vec4(position,1.); vP = p.xyz; mat3 n3 = mat3(m); vN = n3 * (normal / vec3(dot(n3[0],n3[0]),dot(n3[1],n3[1]),dot(n3[2],n3[2]))); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float id; uniform float back; varying vec3 vN; varying vec3 vP; void main(){ float f = gl_FrontFacing ? 1. : 0.; vec3 g = normalize(cross(dFdx(vP), dFdy(vP))); gl_FragColor = vec4(id, f, dot(normalize(vN), g), -vP.z); }`,
    });
  });
  const bg = v.scene.background, gv = v.garage.visible; v.scene.background = null; v.garage.visible = false;
  const shot = (cam, jitter) => {
    place(cam, W, H); const c = v.camera;
    if (jitter) { c.near *= 0.37; c.far = 60; c.updateProjectionMatrix(); c.position.multiplyScalar(1.00007); c.updateMatrixWorld(true); }
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(v.scene, c);
    const px = new Float32Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(null); return px;
  };
  const seen = new Float64Array(list.length + 1), back = new Float64Array(list.length + 1), inv = new Float64Array(list.length + 1), inward = new Float64Array(list.length + 1), fights = new Map();
  for (const [name, [yaw, pitch]] of Object.entries(VIEWS)) {
    const cam = { yaw, pitch, roll: 0, dist: 7, fov: 17, target: [0.68, 0.55, 0] }, a = shot(cam), b = shot(cam, true);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x, id = a[4 * i]; if (!id) continue;
      seen[id]++;
      const m = list[id - 1], side = m.mat.side;
      if (side !== THREE.DoubleSide && (a[4 * i + 1] > 0.5) !== (side === THREE.FrontSide)) back[id]++;
      // three.js turns the normal round on back faces, so it must agree with the winding whichever side is shown
      else if (Math.abs(a[4 * i + 2]) > 0.3 && (a[4 * i + 2] > 0) !== (a[4 * i + 1] > 0.5)) inv[id]++;
      // Two-sided sheets wound inside out light correctly, but the shadow bias pushes the wrong way: patchy shadows.
      if (side === THREE.DoubleSide && a[4 * i + 2] < -0.3) inward[id]++;
      const jd = b[4 * i];
      if (jd && jd !== id && Math.abs(a[4 * i + 3] - b[4 * i + 3]) < 0.004) { // same depth, other mesh: flicker unless it is a silhouette edge
        let n = 0; for (const k of [i - 1, i + 1, i - W, i + W, i - 2, i + 2]) if (a[4 * k] !== b[4 * k]) n++;
        if (n >= 3) { const k = id < jd ? `${id}|${jd}` : `${jd}|${id}`; let f = fights.get(k); if (!f) fights.set(k, f = { px: 0, view: name, at: [x, H - y] }); f.px++; }
      }
    }
  }
  list.forEach((m, i) => { m.o.material.dispose(); m.o.material = saved[i]; });
  v.scene.background = bg; v.garage.visible = gv; rt.dispose();
  const tag = (i) => ({ part: list[i - 1].part, mesh: list[i - 1].o.name || list[i - 1].o.geometry.type, ...(list[i - 1].mat.polygonOffset ? { sticker: true } : list[i - 1].mat.transparent && { glass: true }) });
  const rank = (arr) => [...arr].map((n, i) => ({ n, i })).filter((q) => q.i && q.n > 40 && q.n / seen[q.i] > 0.03).sort((a, b) => b.n - a.n).slice(0, 25).map((q) => ({ ...tag(q.i), px: q.n, share: +(q.n / seen[q.i]).toFixed(2) }));
  const visible = {}; list.forEach((m, i) => { visible[m.part] = (visible[m.part] || 0) + seen[i + 1]; });
  return {
    zfight: [...fights].filter(([, f]) => f.px > 12).sort((a, b) => b[1].px - a[1].px).slice(0, 25).map(([k, f]) => { const [a, b] = k.split('|').map(Number); return { a: tag(a), b: tag(b), ...f }; }),
    // A sticker (polygonOffset) is one-sided on purpose, and its offset can pull its back in front of the thin panel it sits on:
    // only one that mostly faces away is a fault.
    culledBackFaces: rank(back).filter((q) => !q.sticker || q.share > 0.5), normalsAgainstFaces: rank(inv), inwardNormals: rank(inward).filter((q) => q.share > 0.4), visible,
    seenByMesh: seen,
  };
}

function materialChecks(list, seen) {
  const by = new Map();
  list.forEach((m, i) => { const k = m.mat.uuid; let e = by.get(k); if (!e) by.set(k, e = { mat: m.mat, px: 0, parts: new Set() }); e.px += seen[i + 1]; e.parts.add(m.part); });
  const out = [];
  for (const { mat, px, parts } of by.values()) {
    if (px < 400) continue;
    const hex = mat.color?.getHexString?.(), why = [];
    if (!mat.isMeshStandardMaterial) why.push(mat.type);
    else {
      if (mat.roughness === 1 && mat.metalness === 0) why.push('default roughness/metalness');
      if (hex === 'ffffff' && !mat.map) why.push('plain white');
      if (!mat.map && !mat.normalMap && !mat.bumpMap && !mat.roughnessMap && !mat.transparent) why.push('no surface texture at all');
    }
    if (why.length) out.push({ name: mat.name || '(unnamed)', color: hex, why, px, parts: [...parts].slice(0, 8), nParts: parts.size });
  }
  return out.sort((a, b) => b.px - a.px).slice(0, 25);
}

/** tweaks: known defects put in on purpose (audit.mjs --selftest) */
export function audit(tweaks = []) {
  const { model, viewer } = window.__app;
  viewer.resize(); model.pose({}); model.root.updateMatrixWorld(true);
  for (const t of tweaks) applyTweak(model, t);
  model.root.updateMatrixWorld(true);
  const list = meshes(model), g = geometryChecks(model, list), r = renderChecks(model, list), materials = materialChecks(list, r.seenByMesh);
  const vis = r.visible; delete r.seenByMesh; delete r.visible;
  for (const d of g.deep) d.visiblePx = Math.min(vis[d.part] || 0, vis[d.inside] || 0);
  g.deep.sort((a, b) => b.visiblePx * b.share - a.visiblePx * a.share);
  for (const f of g.floating) f.visiblePx = f.parts.reduce((s, p) => s + (vis[p] || 0), 0);
  g.floating.sort((a, b) => b.visiblePx - a.visiblePx);
  let tris = 0; for (const { o } of list) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
  return { bike: model.id, meshes: list.length, triangles: Math.round(tris), hiddenParts: Object.entries(vis).filter(([, n]) => n === 0).map(([k]) => k), ...g, ...r, materials };
}
