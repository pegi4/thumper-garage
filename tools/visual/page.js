// Runs inside the garage page (imported by lib.mjs session.open). Uses the app's own viewer, so the
// materials and lighting are the ones the player sees.
import * as THREE from 'three';

const app = () => window.__app;
const V = (a) => new THREE.Vector3(...a);
const D = Math.PI / 180;

/** Numbers the camera solver needs: axles, tyre profiles and the steering axis, all in bike space. */
export function geometry() {
  const { model } = app();
  model.root.updateMatrixWorld(true);
  const steer = model.rig.steer;
  const profile = (node) => {
    const inv = node.matrixWorld.clone().invert(), c = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
    const bins = new Map(), v = new THREE.Vector3(), m = new THREE.Matrix4(), im = new THREE.Matrix4();
    node.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const p = o.geometry.attributes.position, n = o.isInstancedMesh ? o.count : 1;
      for (let k = 0; k < n; k++) {
        m.multiplyMatrices(inv, o.matrixWorld);
        if (o.isInstancedMesh) { o.getMatrixAt(k, im); m.multiply(im); }
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m);
          const z = Math.round(v.z / 0.004) * 0.004, r = Math.hypot(v.x, v.y);
          if (r > (bins.get(z) || 0)) bins.set(z, r);
        }
      }
    });
    const R = Math.max(...bins.values());
    return { c: c.toArray(), R, prof: [...bins].filter(([, r]) => r > R * 0.78).map(([z, r]) => [r, z]).sort((a, b) => a[1] - b[1]) };
  };
  const q = steer.getWorldQuaternion(new THREE.Quaternion());
  return {
    front: profile(model.rig.frontWheel), rear: profile(model.rig.rearWheel),
    steer: { o: new THREE.Vector3().setFromMatrixPosition(steer.matrixWorld).toArray(), a: V([0, 1, 0]).applyQuaternion(q).toArray() },
  };
}

let hidden = null;
/** 'white' hides the studio so the bike stands alone on a plain background; 'studio' restores it. */
function background(kind) {
  const { viewer: v } = app();
  hidden ??= [];
  for (const o of hidden) o.visible = true;
  hidden.length = 0;
  v.scene.background = null;
  if (kind === 'studio') return;
  v.garage.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible) { o.visible = false; hidden.push(o); } });
  v.scene.background = new THREE.Color(kind === 'white' ? 0xffffff : kind);
}

/** cam: {yaw,pitch,roll,dist,fov,target}. yaw 0 = right side, +90 = front, -90 = rear, 180 = left. */
export function place(cam, w, h, region = [0, 0, 1, 1]) {
  const { viewer: v } = app();
  v.setCameraLocked(true);
  const c = v.camera, y = cam.yaw * D, p = cam.pitch * D, t = V(cam.target);
  c.position.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(cam.dist).add(t);
  c.up.set(0, 1, 0);
  c.lookAt(t);
  c.rotateZ((cam.roll || 0) * D);
  c.fov = cam.fov;
  const fw = w / (region[2] - region[0]), fh = h / (region[3] - region[1]);
  c.aspect = fw / fh;
  c.setViewOffset(fw, fh, region[0] * fw, region[1] * fh, w, h);
  c.near = Math.max(0.02, cam.dist - 3); c.far = 400;
  c.updateProjectionMatrix();
  c.updateMatrixWorld(true);
}

/** Known-answer defects for critic.mjs: change one part, return an undo function. */
export function applyTweak(model, { part, op, value = 1 }) {
  const node = op === 'wheel' ? model.rig[part] : model.partById.get(part)?.object;
  if (!node) throw new Error(`tweak: no part ${part}`);
  const undo = [];
  if (op === 'double') node.traverse((o) => { // show both sides of every face: tells reversed winding from a real gap
    if (!o.isMesh) return;
    const old = o.material;
    o.material = Array.isArray(old) ? old.map((m) => Object.assign(m.clone(), { side: THREE.DoubleSide })) : Object.assign(old.clone(), { side: THREE.DoubleSide });
    undo.push(() => { o.material = old; });
  });
  else if (op === 'rewind') node.traverse((o) => { // turn faces and normals round together
    if (!o.isMesh) return;
    const old = o.geometry, g = old.clone(), n = g.attributes.normal, ix = g.index ? g.index.array : null;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    if (ix) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    else for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const t = a.array[i * a.itemSize + k]; a.array[i * a.itemSize + k] = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = t; }
    o.geometry = g; undo.push(() => { o.geometry = old; g.dispose(); });
  });
  else if (op === 'color') node.traverse((o) => {
    if (!o.isMesh) return;
    const old = o.material, list = Array.isArray(old) ? old : [old];
    o.material = list.map((m) => { const c = m.clone(); c.color?.set(value); c.map = null; return c; });
    if (!Array.isArray(old)) o.material = o.material[0];
    undo.push(() => { o.material = old; });
  });
  else {
    const pos = node.position.clone(), scale = node.scale.clone(), vis = node.visible, wasAuto = node.matrixAutoUpdate;
    undo.push(() => { node.position.copy(pos); node.scale.copy(scale); node.visible = vis; node.matrixAutoUpdate = wasAuto; node.updateMatrix(); });
    if (op === 'remove') node.visible = false;
    else if (op === 'wheel') node.scale.multiplyScalar(value);
    else { // shift (metres, [x,y,z]) or flip (mirror front-to-back about the part's own centre), in bike space
      const c = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
      const w = op === 'flip'
        ? new THREE.Matrix4().makeTranslation(c.x, 0, 0).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-c.x, 0, 0))
        : new THREE.Matrix4().makeTranslation(...value);
      const local = node.parent.matrixWorld.clone().invert().multiply(w).multiply(node.matrixWorld);
      node.matrixAutoUpdate = false; node.matrix.copy(local);
    }
  }
  return () => undo.forEach((f) => f());
}

const png = (canvas, q) => canvas.toDataURL(q ? 'image/jpeg' : 'image/png', q);
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Colour per part, no shading. Returns Uint16 part index per pixel (0 = background), top row first. */
export function idBuffer(w, h) {
  const { viewer: v, model } = app(), r = v.renderer;
  const index = new Map(model.parts.map((p, i) => [p.id, i + 1]));
  const saved = [], mats = new Map();
  model.root.traverse((o) => {
    if (!o.isMesh) return;
    let a = o; while (a && !index.has(a.userData.partId)) a = a.parent;
    const id = a ? index.get(a.userData.partId) : 0;
    if (!mats.has(id)) mats.set(id, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((id >> 8) / 255, (id & 255) / 255, 1, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide, toneMapped: false, fog: false }));
    saved.push([o, o.material]);
    o.material = mats.get(id);
  });
  const bg = v.scene.background, rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.NoColorSpace });
  v.scene.background = null;
  const oldClear = r.getClearColor(new THREE.Color()), oldA = r.getClearAlpha();
  r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(v.scene, v.camera);
  const px = new Uint8Array(w * h * 4), out = new Uint16Array(w * h);
  r.readRenderTargetPixels(rt, 0, 0, w, h, px);
  r.setRenderTarget(null); r.setClearColor(oldClear, oldA);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 4 * ((h - 1 - y) * w + x);
    out[y * w + x] = px[i + 2] > 127 ? px[i] * 256 + px[i + 1] : 0;
  }
  for (const [o, m] of saved) o.material = m;
  for (const m of mats.values()) m.dispose();
  rt.dispose();
  v.scene.background = bg;
  return out;
}

const luma = (d, n) => { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]; return g; };
function edges(canvas, w, h) {
  const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.filter = 'blur(1.3px)'; x.drawImage(canvas, 0, 0, w, h);
  const g = luma(x.getImageData(0, 0, w, h).data, w * h), m = new Float32Array(w * h);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const k = j * w + i;
    const gx = g[k + 1] - g[k - 1], gy = g[k + w] - g[k - w];
    m[k] = Math.hypot(gx, gy);
  }
  const s = Float32Array.from(m).sort(), t = Math.max(6, s[Math.floor(s.length * 0.9)]);
  return m.map((v) => Math.min(1, Math.max(0, v / t - 0.4)));
}

/** Everything connected to the image border stays background: holes (spokes, frame gaps) are filled. */
function fillOutside(isBg, w, h, seeds = []) {
  const out = new Uint8Array(w * h), st = [];
  const push = (i) => { if (!out[i] && isBg(i)) { out[i] = 1; st.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  for (const i of seeds) push(i);
  while (st.length) { const i = st.pop(), x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
  return out.map((b) => 1 - b);
}

async function image(url) { const im = new Image(); im.src = url; await im.decode(); return im; }

/** Pixel -> [x, y] in metres on the plane z, i.e. what the --grid lines read at that pixel. Null when the plane is seen edge-on. */
function gridInverse(cam, z, w, h) {
  if (Math.abs(cam.getWorldDirection(new THREE.Vector3()).z) < 0.6) return null;
  const e = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
  const row = (r) => [e[r], e[4 + r], e[8 + r] * z + e[12 + r]];
  const m = new THREE.Matrix3().set(...row(0), ...row(1), ...row(3)).invert(), q = new THREE.Vector3();
  return (x, y) => { q.set(2 * x / w - 1, 1 - 2 * y / h, 1).applyMatrix3(m); return [q.x / q.z, q.y / q.z]; };
}

/**
 * Render one matched view. Returns { render, sheet, metrics, parts }.
 * photo: data URL of the same region; plain: background tolerance (0..255) when the photo has a plain backdrop.
 */
export async function view({ cam, w, h, region = [0, 0, 1, 1], photo = null, steer = 0, bg = 'white', plain = 0, label = '', labels = false, tweak = null, grid = null }) {
  const { viewer: v, model } = app();
  model.pose({ steer: steer * D });
  model.root.updateMatrixWorld(true);
  const undos = tweak ? [tweak].flat().map((t) => applyTweak(model, t)) : [], undo = () => undos.forEach((f) => f());
  if (tweak) model.root.updateMatrixWorld(true);
  background(bg);
  v.resize();
  place(cam, w, h, region);
  v.requestShadowUpdate();
  v.render(); v.render();
  const render = canvasOf(w, h), rx = render.getContext('2d', { willReadFrequently: true });
  rx.drawImage(v.renderer.domElement, 0, 0, w, h);
  const ids = idBuffer(w, h);
  undo();
  const counts = new Map(), toGrid = gridInverse(v.camera, grid?.z || 0, w, h);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]; if (!id) continue;
    let c = counts.get(id); if (!c) counts.set(id, c = [0, w, h, 0, 0, 9, 9, -9, -9, 0, 0]);
    const x = i % w, y = (i / w) | 0;
    c[0]++; c[1] = Math.min(c[1], x); c[2] = Math.min(c[2], y); c[3] = Math.max(c[3], x); c[4] = Math.max(c[4], y);
    if (!toGrid) continue;
    const [gx, gy] = toGrid(x + 0.5, y + 0.5);
    c[5] = Math.min(c[5], gx); c[6] = Math.min(c[6], gy); c[7] = Math.max(c[7], gx); c[8] = Math.max(c[8], gy); c[9] += gx; c[10] += gy;
  }
  const mm = (a) => a.map((n) => +n.toFixed(3));
  const parts = [...counts].sort((a, b) => b[1][0] - a[1][0]).map(([id, c]) => ({ id: model.parts[id - 1].id, px: c[0], box: c.slice(1, 5), ...(toGrid && { at: mm(c.slice(5, 9)), mid: mm([c[9] / c[0], c[10] / c[0]]) }) }));
  const res = { render: png(render), parts, metrics: {} };
  if (labels) res.idmap = png(labelMap(ids, parts, model, w, h));
  if (!photo) return res;

  const ph = canvasOf(w, h), px = ph.getContext('2d', { willReadFrequently: true });
  px.drawImage(await image(photo), 0, 0, w, h);
  const sheet = canvasOf(w * 2, h * 2), s = sheet.getContext('2d');
  s.drawImage(render, 0, 0); s.drawImage(ph, w, 0);
  s.drawImage(ph, 0, h); s.globalAlpha = 0.5; s.drawImage(render, 0, h); s.globalAlpha = 1;

  // edge difference: photo cyan, render red, agreement white
  const ea = edges(render, w, h), eb = edges(ph, w, h), diff = canvasOf(w, h), dx = diff.getContext('2d'), im = dx.createImageData(w, h);
  // The floor shadow closes the gap under the bike: start the background there too, and ignore everything
  // below the line through the two contact points.
  const at = (x, y) => { const q = new THREE.Vector3(x, y, 0).project(v.camera); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]; };
  const wb = model.geometry.wheelbase, seeds = [], c0 = at(0, 0.012), c1 = at(wb, 0.012);
  for (const up of [0.05, 0.09, 0.13, 0.17]) for (let k = 0.32; k < 0.68; k += 0.02) { const [x, y] = at(wb * k, up); if (x > 0 && x < w && y > 0 && y < h) seeds.push(Math.round(y) * w + Math.round(x)); }
  const below = (i) => { const x = i % w; return ((i / w) | 0) > c0[1] + (c1[1] - c0[1]) * (x - c0[0]) / (c1[0] - c0[0] || 1); };
  const rm = fillOutside((i) => !ids[i], w, h, seeds);
  let pm = null;
  if (plain) {
    const d = px.getImageData(0, 0, w, h).data;
    // backdrop colour per row (studio gradients), from both borders
    const row = new Float32Array(h * 3);
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) { let a = 0; for (let k = 0; k < 8; k++) a += d[4 * (y * w + k) + c] + d[4 * (y * w + w - 1 - k) + c]; row[y * 3 + c] = a / 16; }
    pm = fillOutside((i) => { const y = (i / w) | 0; return Math.max(Math.abs(d[4 * i] - row[3 * y]), Math.abs(d[4 * i + 1] - row[3 * y + 1]), Math.abs(d[4 * i + 2] - row[3 * y + 2])) < plain; }, w, h, seeds);
    for (let i = 0; i < w * h; i++) if (below(i)) pm[i] = rm[i] = 0;
    let a = 0, b = 0, onlyR = 0, onlyP = 0;
    for (let i = 0; i < w * h; i++) { if (rm[i] && pm[i]) a++; if (rm[i] || pm[i]) b++; if (rm[i] && !pm[i]) onlyR++; if (!rm[i] && pm[i]) onlyP++; }
    res.metrics.silhouetteIoU = +(a / b).toFixed(4);
    res.metrics.modelOnlyPct = +(100 * onlyR / b).toFixed(2);
    res.metrics.photoOnlyPct = +(100 * onlyP / b).toFixed(2);
  }
  for (let i = 0; i < w * h; i++) {
    let r = 255 * ea[i], g = 255 * eb[i], b = 255 * eb[i];
    if (pm && rm[i] !== pm[i]) { if (rm[i]) r = Math.max(r, 120); else { b = Math.max(b, 150); g = Math.max(g, 60); } }
    im.data.set([r, g, b, 255], 4 * i);
  }
  dx.putImageData(im, 0, 0);
  s.drawImage(diff, w, h);
  s.font = `${Math.round(w / 55)}px sans-serif`;
  for (const [t, x, y] of [[`render  ${label}`, 0, 0], ['photo', w, 0], ['blend', 0, h], ['edges / silhouette: red = model only, cyan-blue = photo only', w, h]]) {
    s.fillStyle = 'rgba(0,0,0,.65)'; s.fillRect(x, y, s.measureText(t).width + 16, w / 38); s.fillStyle = '#fff'; s.fillText(t, x + 8, y + w / 52);
  }
  res.sheet = png(sheet, 0.9);
  res.photo = png(ph, 0.93);
  if (grid) { // 100 mm lines of the plane z = grid.z on both images: read x (from the rear axle) and y (from the ground) off the photo
    const g = canvasOf(w, h * 2), c = g.getContext('2d'), k = Math.max(1, w / 1000);
    c.drawImage(ph, 0, 0); c.drawImage(render, 0, h);
    const at3 = (x, y) => { const q = new THREE.Vector3(x, y, grid.z).project(v.camera); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]; };
    c.font = `600 ${Math.round(11 * k)}px sans-serif`; c.lineWidth = k * 0.8;
    const step = grid.step, X0 = -0.8, X1 = 2.3, Y1 = 1.5;
    for (const oy of [0, h]) {
      c.save(); c.beginPath(); c.rect(0, oy, w, h); c.clip();
      const line = (a, b, major) => { for (const [col, lw] of [['rgba(255,255,255,.45)', 2.2], [major ? 'rgba(220,0,160,.85)' : 'rgba(0,110,220,.5)', 0.8]]) { c.strokeStyle = col; c.lineWidth = lw * k; c.beginPath(); c.moveTo(a[0], a[1] + oy); c.lineTo(b[0], b[1] + oy); c.stroke(); } };
      const tag = (t, [x, y]) => { x = Math.min(w - 32 * k, Math.max(2, x)); y = Math.min(h - 3, Math.max(11 * k, y)); c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(x - 1, y + oy - 10 * k, c.measureText(t).width + 2, 12 * k); c.fillStyle = '#a0006e'; c.fillText(t, x, y + oy); };
      for (let i = Math.round(X0 / step); i * step <= X1 + 1e-6; i++) line(at3(i * step, 0), at3(i * step, Y1), Math.abs(i * step * 2 % 1) < 1e-6);
      for (let j = 0; j * step <= Y1 + 1e-6; j++) line(at3(X0, j * step), at3(X1, j * step), Math.abs(j * step * 2 % 1) < 1e-6);
      for (let i = Math.round(X0 / step); i * step <= X1 + 1e-6; i++) { const [a, b] = [at3(i * step, 0), at3(i * step, Y1)], t = Math.min(1, Math.max(0, (h - 4 - a[1]) / (b[1] - a[1] || 1))); tag((i * step).toFixed(step < 0.1 ? 2 : 1), [a[0] + (b[0] - a[0]) * t, h - 4]); }
      for (let j = 0; j * step <= Y1 + 1e-6; j++) { const [a, b] = [at3(X0, j * step), at3(X1, j * step)], t = Math.min(1, Math.max(0, (2 - a[0]) / (b[0] - a[0] || 1))); tag((j * step).toFixed(step < 0.1 ? 2 : 1), [2, a[1] + (b[1] - a[1]) * t - 1]); }
      c.restore();
    }
    res.grid = png(g, 0.9);
  }
  return res;
}

/** Flat colour per part with the part ids written on the largest ones. */
function labelMap(ids, parts, model, w, h) {
  const c = canvasOf(w, h), x = c.getContext('2d'), im = x.createImageData(w, h);
  const col = (id) => { const k = id * 0.61803 % 1, f = (n) => { const a = (n + k * 12) % 12; return 200 - 85 * Math.max(-1, Math.min(a - 3, 9 - a, 1)); }; return [f(0), f(8), f(4)]; };
  for (let i = 0; i < ids.length; i++) im.data.set(ids[i] ? [...col(ids[i]), 255] : [255, 255, 255, 255], 4 * i);
  x.putImageData(im, 0, 0);
  const at = new Map(model.parts.map((p, i) => [p.id, i + 1])), used = [];
  x.font = `600 ${Math.round(w / 110)}px sans-serif`;
  for (const p of parts.slice(0, 70)) {
    if (p.px < w * h * 0.00025) continue;
    // label at the pixel of this part nearest to its centroid
    let sx = 0, sy = 0, n = 0; const id = at.get(p.id);
    for (let yy = p.box[1]; yy <= p.box[3]; yy++) for (let xx = p.box[0]; xx <= p.box[2]; xx++) if (ids[yy * w + xx] === id) { sx += xx; sy += yy; n++; }
    sx /= n; sy /= n; let best = 1e9, bx = sx, by = sy;
    for (let yy = p.box[1]; yy <= p.box[3]; yy += 2) for (let xx = p.box[0]; xx <= p.box[2]; xx += 2) if (ids[yy * w + xx] === id) { const d = (xx - sx) ** 2 + (yy - sy) ** 2; if (d < best) { best = d; bx = xx; by = yy; } }
    const tw = x.measureText(p.id).width, th = w / 95; let ly = by;
    for (let k = 0; k < 40; k++) { const hit = used.some((u) => bx - tw / 2 < u[2] && bx + tw / 2 > u[0] && ly - th < u[3] && ly > u[1]); if (!hit) break; ly = by + (k % 2 ? 1 : -1) * Math.ceil((k + 1) / 2) * th; }
    used.push([bx - tw / 2, ly - th, bx + tw / 2, ly]);
    x.strokeStyle = '#000'; x.lineWidth = 1; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx, ly - th / 3); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(bx - tw / 2 - 2, ly - th, tw + 4, th + 2);
    x.fillStyle = '#000'; x.fillText(p.id, bx - tw / 2, ly - 1);
  }
  return c;
}
