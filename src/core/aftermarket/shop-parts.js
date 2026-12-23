// Generators for the custom-shop parts (bars, mirrors, screens, seats, guards, lamps, luggage, mudguards …).
// Every function returns a THREE.Group built in the frame its comment names; src/config/shop-fit.js measures the bike
// and places the result. Sizes are typical for the kind of part (estimates, not one maker's drawing) unless noted.
import * as THREE from 'three';
import { GeoBuilder, bentTube, lathe, plate, roundedBox, tube } from '../primitives.js';
import { M, withFinish } from '../materials.js';
import { aluMat, bracketMat, plasticMat } from './materials.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = m.receiveShadow = true; return m; };
const group = (name, ...kids) => { const g = new THREE.Group(); g.name = name; for (const k of kids) if (k) g.add(k); return g; };
const cache = new Map();
const memo = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
const std = (o, finish) => withFinish(new THREE.MeshStandardMaterial(o), finish);

export const softMat = (hex, rough = 0.72) => memo(`soft:${hex}:${rough}`, () => std({ color: hex, metalness: 0, roughness: rough }, 'vinyl'));
export const canvasMat = (hex) => memo(`canvas:${hex}`, () => std({ color: hex, metalness: 0, roughness: 0.93, side: THREE.DoubleSide }, 'fibre'));
export const woodMat = () => memo('wood', () => std({ color: 0x9a6a3c, metalness: 0, roughness: 0.75 }, 'plasticMatte'));
/** plain painted shell: repainted by the zone it asks for (info.paintZone) */
export const shellMat = (hex = 0x16171a) => memo(`shell:${hex}`, () => { const m = std({ color: hex, metalness: 0.05, roughness: 0.4, side: THREE.DoubleSide }, 'plasticGloss'); return m; });
export const anodMat = (hex) => memo(`anod:${hex}`, () => std({ color: hex, metalness: 0.9, roughness: 0.34 }, 'anodised'));
export const tintMat = (hex, opacity = 0.42) => memo(`tint:${hex}:${opacity}`, () => new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0, roughness: 0.06, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, specularIntensity: 1 }));

/** Grid of rows → double-skinned sheet of the given thickness (offset along the vertex normals), edges closed. */
export function sheet(rows, thickness, mat, name) {
  const inner = new GeoBuilder().grid(rows, { closedV: false }).build();
  inner.computeVertexNormals();
  const n = inner.attributes.normal, p = inner.attributes.position, R = rows.length, C = rows[0].length;
  const find = memoIndex(p);
  const outer = rows.map((r) => r.map((v) => { const i = find(v), q = V3().fromBufferAttribute(n, i); return v.clone().addScaledVector(q, thickness); }));
  const gb = new GeoBuilder();
  gb.grid(rows.map((r) => [...r].reverse()), { closedV: false });
  gb.grid(outer, { closedV: false });
  const rim = (a, b) => gb.grid([a, b], { closedV: false });
  rim(rows[0], outer[0]); rim(outer[R - 1], rows[R - 1]);
  rim(outer.map((r) => r[0]), rows.map((r) => r[0])); rim(rows.map((r) => r[C - 1]), outer.map((r) => r[C - 1]));
  return mesh(gb.build(), mat, name);
}
function memoIndex(p) {
  const map = new Map(), key = (x, y, z) => `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`;
  for (let i = 0; i < p.count; i++) { const k = key(p.getX(i), p.getY(i), p.getZ(i)); if (!map.has(k)) map.set(k, i); }
  return (v) => map.get(key(v.x, v.y, v.z)) ?? 0;
}

// ── cockpit ──────────────────────────────────────────────────────────────────
/** Bar-end mirror (bar frame: origin = bar end, +Z outward, +X forward, +Y up; glass faces −X). */
export function barEndMirror({ mat = anodMat(0x17181a), dia = 0.078, drop = 1 } = {}) {
  const g = group('barEndMirror');
  g.add(lathe([[0, 0], [0.0135, 0], [0.0145, 0.002], [0.0145, 0.012], [0.012, 0.015], [0, 0.015]], { axis: 'z', material: mat, segments: 20, name: 'plug' }));
  const top = V3(0.012, 0.052 * drop, 0.036);
  g.add(bentTube([V3(0, 0, 0.012), V3(0.004, 0.012 * drop, 0.034), top], 0.0045, { bendRadius: 0.014, material: mat, name: 'arm' }));
  const head = group('head');
  head.add(lathe([[0, 0.013], [dia * 0.32, 0.011], [dia * 0.46, 0.005], [dia * 0.5, -0.002], [dia * 0.5, -0.006], [0, -0.006]].reverse(), { axis: 'x', material: mat, segments: 36, name: 'housing' }));
  head.add(lathe([[0, -0.0066], [dia * 0.46, -0.0066], [dia * 0.46, -0.0058], [0, -0.0058]], { axis: 'x', material: M.chrome, segments: 36, name: 'glass' }));
  head.position.copy(top).add(V3(0.002, dia * 0.42 * drop, 0.012)); head.rotation.y = 0.12;
  g.add(head);
  return g;
}

/** Domed round mirror head facing −X, origin = centre of the rim plane. */
export function mirrorHead(dia, mat) {
  const r = dia / 2, h = group('head');
  h.add(lathe([[0, 0.019], [r * 0.5, 0.0165], [r * 0.85, 0.009], [r, 0], [r, -0.004], [r - 0.003, -0.005], [0, -0.005]].reverse(), { axis: 'x', material: mat, segments: 40, name: 'housing' }));
  h.add(lathe([[0, -0.0062], [r - 0.004, -0.0062], [r - 0.004, -0.0048], [0, -0.0048]], { axis: 'x', material: M.chrome, segments: 40, name: 'glass' }));
  return h;
}
/** Threaded base and lock nut under a mirror stem (origin = foot of the stem, +Y up). */
export const screwBase = (mat) => lathe([[0, -0.012], [0.0085, -0.012], [0.0085, 0.004], [0.0065, 0.006], [0.0065, 0.013], [0, 0.013]], { axis: 'y', material: mat, segments: 6, name: 'nut' });
/** Clamp around a frame tube, axis Z, centred. */
export const tubeClamp = () => lathe([[0.0105, -0.012], [0.0205, -0.012], [0.0205, 0.012], [0.0105, 0.012]], { axis: 'z', closed: true, material: bracketMat(), segments: 22, name: 'clamp' });
/** Bar riser with its cap, from the crown to the bar centre. */
export function riser(foot, bar) {
  const g = new THREE.Group(), h = bar.y - foot.y; g.name = 'riser';
  g.add(lathe([[0, 0], [0.015, 0], [0.0135, h - 0.008], [0, h - 0.008]], { axis: 'y', material: bracketMat(), segments: 24, name: 'post' }));
  const cl = tubeClamp(); cl.position.y = h; g.add(cl); g.position.copy(foot);
  return g;
}
/** Split clamp on a fork leg of radius r, axis Y, centred. */
export const forkClamp = (r) => lathe([[r + 0.0004, -0.009], [r + 0.006, -0.009], [r + 0.006, 0.009], [r + 0.0004, 0.009]], { axis: 'y', closed: true, material: bracketMat(), segments: 32, name: 'clamp' });

/**
 * Curved screen. Frame: origin = bottom centre of the sheet, +Y up, +X forward; the sheet leans back.
 * `stays` = points (same frame) the brackets run to.
 */
export function screen({ w = 0.3, h = 0.24, lean = 0.55, bulge = 0.05, tint = 0x9db4bf, opacity = 0.3, solid = null, stays = [] } = {}) {
  const nu = 18, nv = 12, rows = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, top = v > 0.78 ? Math.sqrt(1 - ((v - 0.78) / 0.22) ** 2 * 0.72) : 1, half = (w / 2) * (0.82 + 0.18 * Math.sin(v * Math.PI * 0.75)) * top, row = [];
    for (let i = 0; i <= nu; i++) { const u = (i / nu) * 2 - 1; row.push(V3(-lean * h * v ** 1.15 - bulge * u * u, h * v - 0.018 * u * u * (1 - v), u * half)); }
    rows.push(row);
  }
  const g = group('screen');
  g.add(solid ? sheet(rows, 0.003, solid, 'sheet') : sheet(rows, 0.0028, tintMat(tint, opacity), 'sheet'));
  if (!solid) g.children[0].castShadow = false;
  for (const s of stays) {
    const z = s.z, u = THREE.MathUtils.clamp(z / (w / 2 * 0.82), -0.8, 0.8), a = V3(-lean * h * 0.2 ** 1.15 - bulge * u * u - 0.004, h * 0.2, z);
    g.add(bentTube([a, V3(a.x - 0.02, a.y - 0.012, z), s], 0.0042, { bendRadius: 0.012, material: bracketMat(), name: 'stay' }));
    const b = lathe([[0, 0], [0.0075, 0], [0.0075, 0.003], [0.004, 0.0065], [0, 0.0065]], { axis: 'x', material: M.zincBolt, segments: 14, name: 'bolt' }); b.position.set(a.x + 0.006, a.y, a.z); g.add(b);
  }
  return g;
}

// ── lamps and signals ────────────────────────────────────────────────────────
/** Small round auxiliary lamp facing +X, origin = lens centre; bracket hangs down/up to `mount` (same frame). */
export function auxLamp({ dia = 0.078, mount = V3(-0.04, 0.05, 0), yellow = false } = {}) {
  const r = dia / 2, g = group('auxLamp');
  g.add(lathe([[0, -0.052], [r * 0.45, -0.05], [r * 0.8, -0.034], [r, -0.012], [r + 0.002, 0], [r - 0.002, 0.002], [r - 0.004, -0.002], [0, -0.004]].reverse(), { axis: 'x', material: plasticMat(0x141416), segments: 36, name: 'shell' }));
  g.add(lathe([[0, 0.006], [r * 0.6, 0.0045], [r - 0.003, 0], [r - 0.004, -0.003], [0, -0.003]].reverse(), { axis: 'x', material: yellow ? yellowLens() : ledLens(), segments: 36, name: 'lens' }));
  g.add(lathe([[r - 0.002, -0.004], [r + 0.003, -0.004], [r + 0.003, 0.003], [r - 0.002, 0.003]], { axis: 'x', closed: true, material: aluMat(), segments: 36, name: 'bezel' }));
  if (Math.abs(mount.y) < 0.01) { // carried from the side
    const z = Math.sign(mount.z) || 1; g.add(bentTube([V3(-0.018, 0, z * (r - 0.006)), V3(-0.018, 0, z * (r + 0.004)), mount], 0.0052, { bendRadius: 0.004, material: bracketMat(), name: 'arm' }));
    return g;
  }
  const s = Math.sign(mount.y) || 1;
  g.add(bentTube([V3(-0.026, s * (r - 0.004), 0), V3(-0.026, s * (r + 0.012), 0), mount], 0.0052, { bendRadius: 0.01, material: bracketMat(), name: 'arm' }));
  return g;
}
export const ledLens = () => memo('ledLens', () => new THREE.MeshPhysicalMaterial({ color: 0xf6f8ff, roughness: 0.08, metalness: 0.1, clearcoat: 1, emissive: 0xdfe8ff, emissiveIntensity: 0.55 }));
export const yellowLens = () => memo('yellowLens', () => new THREE.MeshPhysicalMaterial({ color: 0xffd21c, roughness: 0.1, metalness: 0.1, clearcoat: 1, emissive: 0xffb400, emissiveIntensity: 0.4 }));

/** Stone guard in front of a headlamp. Frame: origin = lens centre, faces +X. */
export function lampGuard({ w = 0.17, h = 0.17, round = true, depth = 0.03 } = {}) {
  const g = group('lampGuard'), r = 0.0026, mat = bracketMat(), a = w / 2, b = h / 2, rim = [];
  const N = round ? 40 : 4;
  if (round) { for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2; rim.push(V3(0, b * Math.sin(t), a * Math.cos(t))); } g.add(tube(rim, r * 1.5, { closed: true, material: mat, segments: 72, radial: 8, name: 'rim' })); }
  else g.add(bentTube([V3(0, b, 0), V3(0, b, a), V3(0, -b, a), V3(0, -b, -a), V3(0, b, -a), V3(0, b, 0)], r * 1.5, { bendRadius: 0.02, material: mat, radial: 8, name: 'rim' }));
  const bars = new GeoBuilder(), half = (y) => (round ? a * Math.sqrt(Math.max(0, 1 - (y / b) ** 2)) : a);
  for (let i = -3; i <= 3; i++) { const y = (i / 3.6) * b, z = half(y); bars.add(tube([V3(0, y, -z), V3(0, y, z)], r * 0.8, { radial: 6 }).geometry); }
  for (const s of [-1, 1]) { const z = s * a * 0.42, y = round ? b * Math.sqrt(1 - 0.42 ** 2) : b; bars.add(tube([V3(-0.001, -y, z), V3(-0.001, y, z)], r * 0.8, { radial: 6 }).geometry); }
  g.add(mesh(bars.build(), mat, 'bars'));
  for (const s of [-1, 1]) for (const t of [-1, 1]) { const z = s * a * (round ? 0.72 : 0.94), y = t * b * (round ? 0.72 : 0.7); g.add(tube([V3(0, y, z), V3(-depth, y, z)], r, { material: mat, radial: 8, name: 'clip' })); }
  return g;
}

/** Bullet LED indicator. Frame: origin = mount, stalk along +Z (outboard); lens faces ±X. */
export function miniSignal({ front = true, stalk = 0.022 } = {}) {
  const g = group('miniSignal'), s = front ? 1 : -1;
  g.add(lathe([[0, -0.004], [0.0075, -0.004], [0.0075, 0.003], [0.005, 0.006], [0.005, stalk], [0, stalk]], { axis: 'z', material: M.blackPlastic, segments: 14, name: 'stalk' }));
  const p = [[0, -0.022], [0.005, -0.019], [0.0105, -0.008], [0.0118, 0.004], [0.0118, 0.012], [0, 0.012]];
  const body = lathe(p, { axis: 'x', material: anodMat(0x17181a), segments: 24, name: 'body' }), lens = lathe([[0, 0.012], [0.0112, 0.012], [0.0104, 0.0155], [0.006, 0.0175], [0, 0.018]], { axis: 'x', material: amber(), segments: 24, name: 'lens' });
  const head = group('head', body, lens); if (s < 0) head.rotation.y = Math.PI; head.position.z = stalk + 0.006; g.add(head);
  return g;
}
const amber = () => memo('amberLed', () => new THREE.MeshPhysicalMaterial({ color: 0xff8a10, roughness: 0.15, clearcoat: 1, emissive: 0x6a2c00, emissiveIntensity: 0.6 }));

// ── rear end ─────────────────────────────────────────────────────────────────
/** Registration plate on a short arm. Frame: origin = under the tail lamp; the plate hangs back and down, facing −X. */
export function tailTidy({ w = 0.17, h = 0.115, text = '', reach = 0.05, tilt = 0.42, drop = 0.03 } = {}) {
  const g = group('tailTidy');
  g.add(bentTube([V3(0.02, 0.012, 0), V3(-reach * 0.3, -drop * 0.6, 0), V3(-reach + 0.007, -drop - 0.012, 0)], 0.0075, { bendRadius: 0.02, material: bracketMat(), name: 'arm' }));
  const p = group('plate'), O = roundedRect(w, h, 0.008);
  const back = plate(O, 0.0025, { material: bracketMat(), name: 'backing' }); back.rotation.y = Math.PI / 2; p.add(back);
  const face = new THREE.PlaneGeometry(w * 0.97, h * 0.95); const f = mesh(face, plateFace(text, w / h), 'face'); f.rotation.y = -Math.PI / 2; f.position.x = -0.0019; p.add(f);
  p.position.set(-reach - Math.sin(tilt) * h * 0.38, -drop - Math.cos(tilt) * h * 0.38, 0); p.rotation.z = -tilt;
  const lamp = roundedBox(0.018, 0.01, 0.034, 0.004, { material: M.blackPlastic, name: 'plateLamp' }); lamp.position.set(-reach - 0.008, -drop + 0.008, 0); g.add(lamp);
  g.add(p);
  return g;
}
/** Cross bar for two indicators, with a stem to `to`. */
export const signalBar = ({ x, y, half, to }) => group('signalBar', tube([V3(x, y, -half), V3(x, y, half)], 0.006, { material: bracketMat(), radial: 10, name: 'bar' }), tube([V3(x, y, 0), to], 0.0055, { material: bracketMat(), radial: 8, name: 'stem' }));
/** Beam that carries the tail lamp: sections [x, y centre, height, width] from front to back. */
export function lampCarrier(sections) {
  const row = ([x, y, h, w]) => { const r = Math.min(h, w) * 0.22; return roundedRect(w, h, r).map(([z, v]) => V3(x, y + v, z)); };
  const rows = sections.map(row), g = rows[0].length, pos = [], idx = [];
  rows.forEach((r) => r.forEach((v) => pos.push(v.x, v.y, v.z)));
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < g; k++) { const a = i * g + k, c = i * g + (k + 1) % g; idx.push(a, c, a + g, c, c + g, a + g); }
  for (const [o, flip] of [[0, true], [(rows.length - 1) * g, false]]) for (let k = 1; k + 1 < g; k++) idx.push(o, ...(flip ? [o + k + 1, o + k] : [o + k, o + k + 1]));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  return mesh(flat, M.blackPlastic, 'lampCarrier');
}
const roundedRect = (w, h, r) => { const o = []; for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180], [w / 2 - r, -h / 2 + r, 270]]) for (let i = 0; i <= 4; i++) { const a = (a0 + i * 22.5) * Math.PI / 180; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
function plateFace(text, aspect) {
  if (typeof document === 'undefined') return M.gaugeFace;
  return memo(`plate:${text}:${aspect.toFixed(2)}`, () => {
    const W = 512, H = Math.round(W / aspect), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#eeefee'; g.fillRect(0, 0, W, H); g.strokeStyle = '#17181a'; g.lineWidth = 8; g.strokeRect(12, 12, W - 24, H - 24);
    const words = text ? (text.length > 5 && /[ -]/.test(text) ? text.split(/[ -](.+)/).filter(Boolean) : [text]) : [];
    g.fillStyle = '#17181a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    words.forEach((t, i) => { let fs = (H * 0.72) / words.length; const font = () => { g.font = `700 ${fs}px "Arial Narrow", Arial, sans-serif`; }; font(); while (g.measureText(t).width > W - 70 && fs > 20) { fs -= 4; font(); } g.fillText(t, W / 2, H * (i + 0.5 + 0.05) / words.length * (words.length > 1 ? 0.92 : 1) + (words.length > 1 ? H * 0.03 : 0)); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 });
  });
}

/** Roll bag lying across the bike (axis Z), origin = its centre. */
export function rollBag({ r = 0.1, len = 0.5, color = 0x4b4d33, strapDown = 0.06 } = {}) {
  const g = group('rollBag'), L = len / 2, prof = [[0, -L - 0.006], [r * 0.55, -L - 0.004], [r * 0.93, -L + 0.012], [r, -L + 0.035]];
  for (let i = 1; i < 16; i++) { const z = -L + 0.035 + (len - 0.07) * i / 16; prof.push([r * (1 - 0.018 * Math.abs(Math.sin(i * 1.7))), z]); }
  prof.push([r, L - 0.035], [r * 0.93, L - 0.012], [r * 0.55, L + 0.004], [0, L + 0.006]);
  const body = lathe(prof, { axis: 'z', material: canvasMat(color), segments: 40, name: 'bag' }); body.scale.y = 0.9; g.add(body);
  for (const s of [-1, 1]) {
    const pts = [], z = s * len * 0.22; for (let i = 0; i <= 28; i++) { const a = -Math.PI * 0.42 + (i / 28) * Math.PI * 1.84; pts.push(V3((r + 0.002) * Math.sin(a), (r + 0.002) * 0.9 * -Math.cos(a) * -1, z)); }
    const rows = pts.map((p) => [V3(p.x, p.y, z - 0.0125), V3(p.x, p.y, z + 0.0125)]); g.add(sheet(rows, 0.002, softMat(0x3a2415), 'strap'));
    for (const e of [pts[0], pts.at(-1)]) g.add(tube([e, V3(e.x * 1.0, e.y - strapDown, z)], 0.0032, { material: softMat(0x3a2415), radial: 6, name: 'strapEnd' }));
    const b = roundedBox(0.03, 0.006, 0.03, 0.002, { material: M.steel, name: 'buckle' }); b.position.set(r * 0.5, r * 0.9 * 0.86 + 0.003, z); b.rotation.z = -0.52; g.add(b);
  }
  return g;
}
/** Soft pannier for the right side: origin = top inner edge, bag hangs down and outward (+Z). */
export function pannier({ l = 0.32, h = 0.25, d = 0.115, color = 0x26282b } = {}) {
  const g = group('pannier');
  const bag = roundedBox(l, h, d, 0.032, { material: canvasMat(color), segments: 5, name: 'bag' }); bag.position.set(0, -h / 2, d / 2); g.add(bag);
  const flap = roundedBox(l * 1.02, h * 0.34, d * 1.05, 0.03, { material: canvasMat(color), segments: 4, name: 'flap' }); flap.position.set(0, -h * 0.15, d / 2 + 0.002); g.add(flap);
  const pocket = roundedBox(l * 0.62, h * 0.38, 0.03, 0.012, { material: canvasMat(color), name: 'pocket' }); pocket.position.set(0, -h * 0.66, d + 0.006); g.add(pocket);
  for (const s of [-1, 1]) {
    const st = roundedBox(0.026, h * 0.52, 0.005, 0.002, { material: softMat(0x111214), name: 'strap' }); st.position.set(s * l * 0.3, -h * 0.26, d * 1.05 + 0.004); g.add(st);
    const b = roundedBox(0.034, 0.026, 0.007, 0.002, { material: M.blackPlastic, name: 'buckle' }); b.position.set(s * l * 0.3, -h * 0.46, d * 1.05 + 0.008); g.add(b);
  }
  return g;
}
/** Aluminium top case, origin = bottom centre, latches to the rear (−X). */
export function topCase({ l = 0.3, w = 0.36, h = 0.26 } = {}) {
  const g = group('topCase');
  const body = roundedBox(l, h * 0.78, w, 0.014, { material: aluMat(), name: 'case' }); body.position.y = h * 0.39; g.add(body);
  const lid = roundedBox(l + 0.008, h * 0.2, w + 0.008, 0.014, { material: aluMat(), name: 'lid' }); lid.position.y = h * 0.89; g.add(lid);
  const band = roundedBox(l + 0.004, 0.012, w + 0.004, 0.003, { material: M.blackPlastic, name: 'seal' }); band.position.y = h * 0.785; g.add(band);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = roundedBox(0.03, h * 0.8, 0.03, 0.008, { material: M.blackPlastic, name: 'corner' }); c.position.set(sx * (l / 2 - 0.0115), h * 0.38, sz * (w / 2 - 0.0115)); g.add(c); }
  for (const s of [-1, 1]) { const c = roundedBox(0.01, 0.05, 0.034, 0.003, { material: M.steel, name: 'latch' }); c.position.set(-l / 2 - 0.007, h * 0.78, s * w * 0.27); g.add(c); }
  return g;
}
/** Slatted wooden crate, origin = bottom centre. */
export function crate({ l = 0.32, w = 0.24, h = 0.19 } = {}) {
  const g = group('crate'), gb = new GeoBuilder(), t = 0.009, add = (a, b, c, x, y, z) => { const q = new THREE.BoxGeometry(a, b, c); q.translate(x, y, z); gb.add(q); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(0.022, h, 0.022, sx * (l / 2 - 0.013), h / 2, sz * (w / 2 - 0.013));
  for (let i = 0; i < 3; i++) { const y = h * (0.17 + i * 0.33); for (const s of [-1, 1]) { add(l, h * 0.23, t, 0, y, s * (w / 2 + t / 2 - 0.002)); add(t, h * 0.23, w, s * (l / 2 + t / 2 - 0.002), y, 0); } }
  for (let i = -2; i <= 2; i++) add(l, t, w * 0.17, 0, t / 2, i * w * 0.2);
  g.add(mesh(gb.build(), woodMat(), 'slats'));
  for (const s of [-1, 1]) g.add(tube([V3(s * l * 0.28, h * 0.95, -w / 2 - 0.012), V3(s * l * 0.28, h * 0.995, -w * 0.25), V3(s * l * 0.28, h * 0.995, w * 0.25), V3(s * l * 0.28, h * 0.95, w / 2 + 0.012)], 0.0035, { material: softMat(0x111214), radial: 6, name: 'bungee' }));
  return g;
}

/** Upholstered bench: origin = front bottom centre, runs towards −X. */
export function bench({ l = 0.55, w = 0.2, h = 0.075, nose = 0.75, tail = 0.9, rise = 0, piping = 0xe8e4d8, color = 0x141416 } = {}) {
  const rings = [], N = 26, K = 28;
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = -l * t, end = Math.min(1, Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t / 0.09)) ** 2)), Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, (1 - t) / 0.07)) ** 2)));
    const half = (w / 2) * THREE.MathUtils.lerp(nose, 1, Math.min(1, t * 2.6)) * THREE.MathUtils.lerp(1, tail, Math.max(0, t * 2 - 1)) * (0.86 + 0.14 * end), top = h * (0.55 + 0.45 * end) * (1 + 0.1 * Math.sin(t * Math.PI)) + rise * t * t, ring = [];
    for (let k = 0; k < K; k++) { const a = (k / K) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.42; ring.push(V3(x, s > 0 ? top * 0.45 + top * 0.55 * Math.abs(s) ** e : top * 0.45 - top * 0.45 * Math.abs(s) ** 0.2, half * Math.sign(c) * Math.abs(c) ** e)); }
    rings.push(ring);
  }
  const gb = new GeoBuilder(); gb.grid(rings.map((r) => [...r].reverse()), { closedV: true });
  for (const [ring, flip] of [[rings[0], true], [rings[N], false]]) { const c = ring.reduce((s, p) => s.add(p), V3()).divideScalar(K), fan = ring.map((p) => p.clone()); const a = flip ? fan.map(() => c) : fan, b = flip ? fan : fan.map(() => c); gb.grid([[...a, a[0]].reverse(), [...b, b[0]].reverse()], { closedV: false }); }
  const g = group('bench', mesh(gb.build(), softMat(color), 'cushion'));
  const pipe = []; for (const s of [1, -1]) for (let i = 1; i < N; i++) { const j = s > 0 ? i : N - i, half = Math.max(...rings[j].map((p) => p.z)); pipe.push(V3(-l * j / N, rings[j][0].y * 1.0, s * (half + 0.0005))); }
  if (piping != null) g.add(tube(pipe, 0.0028, { closed: true, material: softMat(piping), radial: 6, segments: 120, name: 'piping' }));
  const pan = roundedBox(l * 0.94, 0.012, w * 0.82, 0.005, { material: M.blackSteel, name: 'pan' }); pan.position.set(-l / 2, 0.002, 0); g.add(pan);
  return g;
}
/** Sprung solo saddle: origin = mounting plane under the saddle centre, `height` to the underside of the cushion. */
export function saddle({ height = 0.05, color = 0x3b2417 } = {}) {
  const rows = [], nx = 20, nz = 18, L = 0.27;
  for (let i = 0; i <= nx; i++) {
    const t = i / nx, x = L * 0.52 - L * t, half = 0.03 + 0.092 * THREE.MathUtils.smoothstep(t, 0.12, 0.72) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2)), row = [];
    for (let k = 0; k <= nz; k++) { const u = (k / nz) * 2 - 1; row.push(V3(x, height + 0.03 + 0.03 * t * t + 0.018 * Math.cos(t * 5) * 0.4 - 0.028 * Math.abs(u) ** 3.2 + 0.012 * u * u * t, u * half)); }
    rows.push(row);
  }
  const g = group('saddle', sheet(rows, 0.016, softMat(color, 0.6), 'leather'));
  const pan = roundedBox(0.16, 0.006, 0.07, 0.003, { material: M.blackSteel, name: 'pan' }); pan.position.set(0, height + 0.024, 0); g.add(pan);
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 90; i++) { const a = (i / 90) * Math.PI * 2 * 5; pts.push(V3(-0.075 + 0.016 * Math.cos(a), 0.002 + (height + 0.026) * i / 90, s * 0.055 + 0.016 * Math.sin(a))); }
    g.add(tube(pts, 0.0028, { material: M.chrome, radial: 8, segments: 180, name: 'spring' }));
  }
  g.add(bentTube([V3(0.085, 0, 0), V3(0.092, height * 0.6, 0), V3(0.075, height + 0.026, 0)], 0.007, { bendRadius: 0.02, material: M.blackSteel, name: 'pivot' }));
  const base = roundedBox(0.2, 0.006, 0.13, 0.003, { material: M.blackSteel, name: 'base' }); base.position.set(0, 0, 0); g.add(base);
  return g;
}

/** Close-fitting road mudguard about the wheel axis (origin = axle, Z = axle direction), with stays to `mounts` (±z mirrored). */
export function lowFender({ R = 0.32, half = 0.065, from = 25, to = 165, mounts = [], mat = shellMat() } = {}) {
  const rows = [], n = 34, c = 14;
  for (let i = 0; i <= n; i++) {
    const a = THREE.MathUtils.degToRad(from + (to - from) * i / n), e = Math.min(1, Math.sin(Math.min(1, Math.min(i, n - i) / 4) * Math.PI / 2) * 0.1 + 0.9), row = [];
    for (let k = 0; k <= c; k++) { const u = (k / c) * 2 - 1, r = R - 0.036 * Math.abs(u) ** 5.5; row.push(V3(r * Math.cos(a), r * Math.sin(a), u * half * e)); }
    rows.push(row);
  }
  const g = group('lowFender', sheet(rows.map((r) => [...r].reverse()), 0.0026, mat, 'shell'));
  for (const m of mounts) for (const s of [-1, 1]) {
    const a = THREE.MathUtils.degToRad(m.at), r = R - 0.034, p = V3(r * Math.cos(a), r * Math.sin(a), s * (half + 0.002)), q = V3(m.x, m.y, s * m.z);
    g.add(tube([p, q], 0.0042, { material: M.aluminum, radial: 8, name: 'stay' }));
    const b = lathe([[0, -0.003], [0.008, -0.003], [0.008, 0.004], [0, 0.004]], { axis: 'z', material: M.zincBolt, segments: 6, name: 'bolt' }); b.position.copy(p); g.add(b);
  }
  return g;
}

/** Cone air filter: origin = carburettor mouth, opens towards −X. */
export function coneFilter({ r0 = 0.027, r1 = 0.019, len = 0.062, color = 0xa01818 } = {}) {
  const g = group('coneFilter'), prof = [[0.012, 0.004], [r0 * 0.8, 0.004], [r0, 0]], n = 12;
  const gauze = memo(`gauze:${color}`, () => std({ color, metalness: 0.1, roughness: 0.85 }, 'fibre'));
  g.add(lathe([[0.010, 0], [r0 * 0.86, 0], [r0 * 0.86, -0.012], [0.010, -0.012]].reverse(), { axis: 'x', closed: true, material: M.rubber, segments: 28, name: 'neck' }));
  const p2 = []; for (let i = 0; i <= n * 4; i++) { const t = i / (n * 4); p2.push([r0 + (r1 - r0) * t - (i % 2 ? 0.0022 : 0), -0.010 - (len - 0.012) * t]); }
  g.add(lathe([[0, -0.010], ...p2, [0, -0.010 - (len - 0.012)]].reverse(), { axis: 'x', material: gauze, segments: 36, name: 'pleats' }));
  g.add(lathe([[0, -len + 0.004], [r1 + 0.002, -len + 0.004], [r1 + 0.002, -len - 0.002], [r1 * 0.7, -len - 0.006], [0, -len - 0.006]].reverse(), { axis: 'x', material: M.chrome, segments: 28, name: 'cap' }));
  const band = lathe([[r0 * 0.88, -0.004], [r0 * 0.93, -0.004], [r0 * 0.93, -0.009], [r0 * 0.88, -0.009]], { axis: 'x', closed: true, material: M.steel, segments: 28, name: 'clamp' }); g.add(band);
  return g;
}
/** Turned nylon crash bobbin on an aluminium spacer: origin on the frame/axle end, +Z outward. */
export function bobbin({ r = 0.021, len = 0.045, color = 0x17181a, spacer = 0.012 } = {}) {
  return group('bobbin',
    lathe([[0, 0], [0.011, 0], [0.011, spacer], [0, spacer]], { axis: 'z', material: aluMat(), segments: 20, name: 'spacer' }),
    lathe([[0, spacer], [r * 0.8, spacer], [r, spacer + 0.004], [r, spacer + len * 0.7], [r * 0.82, spacer + len], [0.008, spacer + len], [0.008, spacer + len - 0.006], [0, spacer + len - 0.006]], { axis: 'z', material: plasticMat(color), segments: 28, name: 'bobbin' }));
}

// ── stickers ─────────────────────────────────────────────────────────────────
// Drawn here, no real club, maker or sponsor. One 512-pixel texture per design and text, shared by both sides.
const FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const DESIGN = {
  /** big displacement with speed lines */
  cc(g, W, H, text) {
    g.transform(1, 0, -0.22, 1, H * 0.24, 0);
    g.fillStyle = '#f4f3ee'; g.font = `900 ${H * 0.62}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    const w = Math.min(W * 0.66, g.measureText(text).width || 1); g.lineWidth = 16; g.strokeStyle = '#121315'; g.lineJoin = 'round'; g.strokeText(text, W * 0.05, H * 0.46, w); g.fillText(text, W * 0.05, H * 0.46, w);
    g.font = `800 ${H * 0.24}px ${FONT}`; g.strokeText('cc', W * 0.07 + w, H * 0.6); g.fillStyle = '#e2581b'; g.fillText('cc', W * 0.07 + w, H * 0.6);
    ['#e2581b', '#f2b705', '#f4f3ee'].forEach((c, i) => { g.fillStyle = c; g.fillRect(W * 0.03, H * (0.8 + i * 0.055), W * (0.86 - i * 0.12), H * 0.036); });
  },
  /** round club badge */
  club(g, W, H) {
    const x = W / 2, y = H / 2, r = H * 0.47, ring = (k, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, Math.PI * 2); g.fill(); };
    ring(1, '#121315'); ring(0.95, '#f2b705'); ring(0.68, '#121315'); ring(0.64, '#f4f3ee');
    const arc = (t, a0, dir) => { g.font = `800 ${r * 0.21}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#121315'; const step = 0.185; [...t].forEach((ch, i) => { const a = a0 + dir * (i - (t.length - 1) / 2) * step; g.save(); g.translate(x + Math.cos(a) * r * 0.815, y + Math.sin(a) * r * 0.815); g.rotate(a + dir * Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); }); };
    arc('THUMPER GARAGE', -Math.PI / 2, 1); arc('BUILT AT HOME', Math.PI / 2, -1);
    // a piston and its rod
    g.fillStyle = '#c4161c'; g.fillRect(x - r * 0.27, y - r * 0.44, r * 0.54, r * 0.36); g.fillStyle = '#f4f3ee'; for (const k of [0.36, 0.28, 0.2]) g.fillRect(x - r * 0.27, y - r * k, r * 0.54, r * 0.022);
    g.fillStyle = '#121315'; g.beginPath(); g.moveTo(x - r * 0.07, y - r * 0.1); g.lineTo(x + r * 0.07, y - r * 0.1); g.lineTo(x + r * 0.1, y + r * 0.26); g.lineTo(x - r * 0.1, y + r * 0.26); g.fill(); g.beginPath(); g.arc(x, y + r * 0.34, r * 0.17, 0, Math.PI * 2); g.fill(); g.fillStyle = '#f4f3ee'; g.beginPath(); g.arc(x, y + r * 0.34, r * 0.09, 0, Math.PI * 2); g.fill();
  },
  /** a handful of small ones, stuck on over the years */
  mix(g, W, H, text) {
    const tag = (x, y, w, h, rot, bg, fg, t) => { g.save(); g.translate(x * W, y * H); g.rotate(rot); g.fillStyle = '#f4f3ee'; g.fillRect(-w * W / 2 - 5, -h * H / 2 - 5, w * W + 10, h * H + 10); g.fillStyle = bg; g.fillRect(-w * W / 2, -h * H / 2, w * W, h * H); g.fillStyle = fg; g.font = `900 ${h * H * 0.74}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, h * H * 0.04, w * W * 0.88); g.restore(); };
    tag(0.27, 0.22, 0.44, 0.24, -0.08, '#c4161c', '#f4f3ee', 'FULL GAS'); tag(0.72, 0.27, 0.36, 0.2, 0.1, '#121315', '#f2b705', `${text} cc`);
    tag(0.25, 0.57, 0.34, 0.2, 0.09, '#1546b0', '#f4f3ee', '2-WHEELS'); tag(0.7, 0.61, 0.46, 0.22, -0.05, '#f2b705', '#121315', 'KEEP IT RUNNING'); tag(0.4, 0.86, 0.42, 0.18, -0.03, '#2e9a43', '#f4f3ee', 'SUNDAY RIDE');
  },
};
export const STICKERS = { cc: { w: 0.115, h: 0.0575, W: 512, H: 256 }, club: { w: 0.066, h: 0.066, W: 256, H: 256 }, mix: { w: 0.13, h: 0.078, W: 512, H: 307 } };
export const stickerMat = (kind, text) => memo(`sticker:${kind}:${text}`, () => {
  const S = STICKERS[kind], c = document.createElement('canvas'); c.width = S.W; c.height = S.H;
  DESIGN[kind](c.getContext('2d'), S.W, S.H, text);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.35, roughness: 0.36, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.name = `sticker-${kind}`;
  return m;
});
/** rows[j][i] = points of the patch, top row first, left to right as read */
export function stickerPatch(rows, mat) {
  const R = rows.length, C = rows[0].length, pos = [], uv = [], ix = [];
  rows.forEach((r, j) => r.forEach((p, i) => { pos.push(p.x, p.y, p.z); uv.push(i / (C - 1), 1 - j / (R - 1)); }));
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < C - 1; i++) { const a = j * C + i, b = a + 1, c = a + C, d = c + 1; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = mesh(g, mat, 'sticker'); m.castShadow = false; return m;
}
