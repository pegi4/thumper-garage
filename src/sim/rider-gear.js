// Rider outfits: which mesh a bike's rider wears, its one material and the painted atlas.
//
// Three outfits, chosen by the bike: 'mx' (off-road and supermoto kit), 'moped' (open helmet, leather
// jacket, jeans) and 'road' (full-face helmet, jacket, jeans). Each is one skinned mesh and one draw.
// Vertex colour carries baked sky occlusion in RGB and roughness in alpha; the atlas carries the colour.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ATLAS, CHARTS, SWATCHES } from './rider-charts.js';
import { BONES } from './rider-skeleton.js';

const SOURCES = {
  mx: [() => import('./rider-mesh/mx-high.js'), () => import('./rider-mesh/mx-low.js')],
  moped: [() => import('./rider-mesh/moped-high.js'), () => import('./rider-mesh/moped-low.js')],
  road: [() => import('./rider-mesh/road-high.js'), () => import('./rider-mesh/road-low.js')],
};
const cache = new Map();

// Lying on the tank: how far the hips slide back from the seat point (m) and the lean of the chest (radians).
// Fitted per bike so the chin comes down to the tank just behind the bars, clear of caps, hoses and dials.
const LIE = {
  xr650r: [0.32, 1.03], xr650l: [0.24, 0.95], xt600: [0.27, 1], dr650se: [0.29, 1.08], nx650: [0.17, 1.03], tomos_apn6: [0, 1.1], tomos_a35: [0.03, 1.1],
  sm610: [0.24, 1.05], sx125: [0.31, 0.94], vit401g1: [0.27, 1.15], fz6: [0.27, 1.05], vit401g2: [0.21, 1.15], f900xr: [0.24, 1.05],
};

/**
 * Outfit and riding style. `tuck` is the speed (m/s) at which the rider starts to tuck, `lie` his place on the
 * seat and his lean when he lies down.
 */
export function outfitFor(specs) {
  const id = specs?.id || '', maker = (specs?.maker || '').toLowerCase(), lie = LIE[id] || [0.1, 1.05];
  if (id.startsWith('tomos')) return { wear: 'moped', style: 'moped', tuck: 14.5, lie };
  if (/^(vit|fz6|f900)/.test(id)) return { wear: 'road', style: 'road', tuck: 36, lie };
  if (id === 'sm610') return { wear: 'mx', style: 'supermoto', tuck: 30, lie };
  if (id === 'nx650' || maker.includes('bmw')) return { wear: 'road', style: 'road', tuck: 32, lie };
  return { wear: 'mx', style: 'mx', tuck: 27, lie };
}

const bytes = b64 => {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(b64);
  const s = atob(b64), a = new Uint8Array(s.length);
  for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i);
  return a;
};

/** Load and decode an outfit at one detail level. Shared by later rides. */
export function loadOutfit(wear, low) {
  const key = wear + (low ? '-low' : '-high');
  if (!cache.has(key)) {
    const entry = { data: null };
    entry.ready = Promise.all([SOURCES[wear][low ? 1 : 0](), MeshoptDecoder.ready]).then(([m]) => {
      const d = m.default, raw = new Uint8Array(d.n * 24), index = new Uint8Array(d.count * 4);
      MeshoptDecoder.decodeGltfBuffer(raw, d.n, 24, bytes(d.v), 'ATTRIBUTES', 'NONE');
      MeshoptDecoder.decodeGltfBuffer(index, d.count, 4, bytes(d.i), 'TRIANGLES', 'NONE');
      return (entry.data = { d, raw, index: Uint16Array.from(new Uint32Array(index.buffer)) });
    });
    entry.ready.catch(() => cache.delete(key));
    cache.set(key, entry);
  }
  return cache.get(key);
}

/** Geometry in the bind pose, bike-root metres. */
export function outfitGeometry({ d, raw, index }) {
  const n = d.n, src = new DataView(raw.buffer), pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), col = new Uint8Array(n * 4);
  const uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) {
    const b = k * 24;
    for (let j = 0; j < 3; j++) { pos[k * 3 + j] = d.org[j] + src.getUint16(b + j * 2, true) / 16383 * d.span; nrm[k * 4 + j] = src.getInt8(b + 8 + j); }
    col[k * 4] = col[k * 4 + 1] = col[k * 4 + 2] = raw[b + 6]; col[k * 4 + 3] = raw[b + 7];
    uv[k * 2] = src.getUint16(b + 12, true) / 8191; uv[k * 2 + 1] = src.getUint16(b + 14, true) / 8191;
    for (let j = 0; j < 4; j++) { si[k * 4 + j] = raw[b + 16 + j]; sw[k * 4 + j] = raw[b + 20 + j]; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData.ownBody = d.own; // first person draws only this many indices
  // the bones move the mesh about: one generous sphere instead of per-frame skinned bounds
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.6, 1, 0), 1.6);
  return g;
}

export function outfitMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map, vertexColors: true, roughness: 1, metalness: 0 });
  m.name = 'rider';
  m.onBeforeCompile = shader => {
    // alpha is roughness; lenses and visors (below 0.1) are coated
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max( vColor.a, 0.09 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vColor.a < 0.1 ? 0.55 : 0.0;');
  };
  m.customProgramCacheKey = () => 'rider-1';
  return m;
}

// ───────────────────────── paint ─────────────────────────
const lum = c => new THREE.Color(c).getHSL({}).l;

export function riderColors(specs) {
  const c = specs?.colors?.[0] || {}, maker = (specs?.maker || '').toLowerCase(), id = specs?.id;
  let main = c.primary || '#c8102e', accent = '#ffffff', dark = '#16181d';
  if (id === 'xt600') { main = '#1f4fa8'; accent = '#f4f4f0'; }
  else if (maker.includes('suzuki')) { main = '#f2c200'; accent = '#1a3c9c'; }
  else if (maker.includes('honda')) { main = '#c3121f'; accent = '#f3f1ea'; }
  else if (maker.includes('ktm')) { main = '#ee6410'; accent = '#f3f1ea'; }
  else if (id === 'sm610') { main = '#b3121b'; accent = '#f3f1ea'; }
  else if (maker.includes('husqvarna')) { main = '#1c3f86'; accent = '#f1d21c'; }
  else if (lum(main) < 0.15 || lum(main) > 0.85) main = '#c8102e';
  return { main, accent, dark };
}

/** Draw helper bound to one chart: unit coordinates, clipped. */
function chartPainter(x, name) {
  const [cx, cy, w, h] = CHARTS[name];
  const S = {
    w, h,
    begin() { x.save(); x.beginPath(); x.rect(cx - 8, cy - 8, w + 16, h + 16); x.clip(); x.translate(cx, cy); },
    end() { x.restore(); },
    fill(c, u = -0.05, v = -0.05, du = 1.1, dv = 1.1) { x.fillStyle = c; x.fillRect(u * w, v * h, du * w, dv * h); },
    poly(c, pts) { x.fillStyle = c; x.beginPath(); pts.forEach(([u, v], i) => (i ? x.lineTo(u * w, v * h) : x.moveTo(u * w, v * h))); x.closePath(); x.fill(); },
    curve(c, pts, width) { x.strokeStyle = c; x.lineWidth = width; x.lineCap = 'butt'; x.beginPath(); x.moveTo(pts[0][0] * w, pts[0][1] * h); for (let i = 1; i < pts.length; i += 2) x.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, pts[i + 1][0] * w, pts[i + 1][1] * h); x.stroke(); },
    line(c, u, v, u2, v2, width = 1.5) { x.strokeStyle = c; x.lineWidth = width; x.beginPath(); x.moveTo(u * w, v * h); x.lineTo(u2 * w, v2 * h); x.stroke(); },
    text(t, u, v, size, c, font = 'italic 900', stroke = null) {
      x.font = `${font} ${size}px Arial, Helvetica, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (stroke) { x.lineJoin = 'round'; x.strokeStyle = stroke; x.lineWidth = size * 0.14; x.strokeText(t, u * w, v * h); }
      x.fillStyle = c; x.fillText(t, u * w, v * h);
    },
  };
  return S;
}

/** A cheap repeatable generator, so every ride looks the same. */
const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function mottle(x, name, amount, count, size, colors) {
  const [cx, cy, w, h] = CHARTS[name], r = random(name.length * 977 + count);
  x.save(); x.beginPath(); x.rect(cx - 8, cy - 8, w + 16, h + 16); x.clip();
  for (let i = 0; i < count; i++) {
    x.globalAlpha = amount * (0.3 + 0.7 * r()); x.fillStyle = colors[(r() * colors.length) | 0];
    const s = size * (0.3 + r()); x.beginPath(); x.ellipse(cx + r() * w, cy + r() * h, s, s * (0.4 + r() * 0.8), r() * 3, 0, 7); x.fill();
  }
  x.restore();
}
/** Trail dirt: dense at the bottom of a chart, thinning upwards. */
function dirt(x, name, from, color, count) {
  const [cx, cy, w, h] = CHARTS[name], r = random(4242 + count);
  x.save(); x.beginPath(); x.rect(cx - 8, cy, w + 16, h); x.clip();
  const g = x.createLinearGradient(0, cy + from * h, 0, cy + h); g.addColorStop(0, color + '00'); g.addColorStop(1, color + '70');
  x.fillStyle = g; x.fillRect(cx - 8, cy + from * h, w + 16, h * (1 - from));
  x.fillStyle = color;
  for (let i = 0; i < count; i++) { const v = 1 - (1 - from) * r() * r(); x.globalAlpha = 0.25 + 0.5 * r(); const s = 0.6 + 2.2 * r() * r(); x.beginPath(); x.ellipse(cx + r() * w, cy + v * h, s, s * (1 + r()), 0, 0, 7); x.fill(); }
  x.restore();
}
const seam = 'rgba(0,0,0,.42)', stitch = 'rgba(255,255,255,.16)';

function paintMx(x, C) {
  const { main, accent, dark } = C;
  let s = chartPainter(x, 'torso'); s.begin();
  s.fill(main);
  // dark flanks (u .25 and .75) sweep up into the shoulders; a pale blade between them and the body
  for (const m of [0.25, 0.75]) {
    s.poly(accent, [[m - 0.125, 1.05], [m - 0.085, 0.55], [m - 0.12, 0.3], [m - 0.03, 0.14], [m + 0.03, 0.14], [m + 0.12, 0.3], [m + 0.085, 0.55], [m + 0.125, 1.05]]);
    s.poly(dark, [[m - 0.108, 1.05], [m - 0.068, 0.56], [m - 0.1, 0.33], [m - 0.03, 0.18], [m + 0.03, 0.18], [m + 0.1, 0.33], [m + 0.068, 0.56], [m + 0.108, 1.05]]);
  }
  s.poly(dark, [[0.36, -0.05], [0.64, -0.05], [0.6, 0.12], [0.5, 0.17], [0.4, 0.12]]);
  s.fill('#101216', -0.05, 0.768, 1.1, 0.3);                      // the hem is worn inside the waistband
  s.text('64', 0.5, 0.43, 120, '#fbfaf4', 'italic 900', '#101216');
  s.text('THUMPER', 0.5, 0.215, 26, '#fbfaf4');
  for (const u of [0, 1]) {
    // high on the chest: lower down the jersey gathers over the waistband
    s.poly(accent, [[u - 0.13, 0.2], [u + 0.13, 0.2], [u + 0.11, 0.3], [u - 0.11, 0.3]]);
    s.text('THUMPER', u, 0.252, 28, dark);
  }
  s.end();
  s = chartPainter(x, 'arm'); s.begin();
  s.fill(main); s.fill(dark, 0.62, 0.12, 0.5, 1);
  s.poly(accent, [[-0.05, 0.3], [0.62, 0.22], [0.62, 0.27], [-0.05, 0.36]]);
  s.poly(dark, [[-0.05, 0.36], [0.66, 0.27], [0.66, 0.5], [-0.05, 0.62]]);
  s.poly(accent, [[-0.05, 0.64], [0.66, 0.53], [0.66, 0.55], [-0.05, 0.67]]);
  s.fill(dark, -0.05, 0.93, 1.1, 0.12);
  s.line(seam, 0.62, 0.1, 0.62, 0.95, 2);
  s.end();
  s = chartPainter(x, 'leg'); s.begin();
  const P = '#22252d', K = '#343944';
  s.fill(P);
  s.fill('#101216', -0.05, -0.05, 1.1, 0.083);                    // waistband
  s.fill('#17191f', -0.05, 0.3, 0.17, 0.8); s.fill('#17191f', 0.93, 0.3, 0.17, 0.8);  // leather inside the knee
  s.poly(K, [[0.13, 0.44], [0.4, 0.44], [0.37, 0.66], [0.16, 0.66]]);  // stretch panel over the knee
  for (let i = 0; i < 7; i++) s.line('#1a1c22', 0.14, 0.46 + i * 0.026, 0.39, 0.46 + i * 0.026, 3);
  s.poly(main, [[0.4, 0.12], [0.6, 0.1], [0.6, 0.62], [0.47, 0.66], [0.44, 0.42]]);
  s.poly(accent, [[0.4, 0.12], [0.44, 0.42], [0.47, 0.66], [0.45, 0.66], [0.415, 0.42], [0.375, 0.13]]);
  s.poly(P, [[0.49, 0.3], [0.6, 0.27], [0.6, 0.31], [0.49, 0.345]]);
  s.poly(K, [[0.72, 0.06], [0.97, 0.06], [0.9, 0.16], [0.78, 0.17]]); // yoke
  s.line(seam, 0.6, 0.04, 0.6, 1, 2); s.line(stitch, 0.606, 0.04, 0.606, 1, 1);
  s.end();
  mottle(x, 'torso', 0.05, 260, 26, ['#000', '#fff']); mottle(x, 'arm', 0.05, 120, 22, ['#000', '#fff']); mottle(x, 'leg', 0.07, 240, 24, ['#000', '#8a8f9c']);
  dirt(x, 'leg', 0.25, '#6d4c30', 620); dirt(x, 'arm', 0.5, '#6d4c30', 90); dirt(x, 'torso', 0.45, '#6d4c30', 260);
  shellPaint(x, C, '#f2f1ec');
  s = chartPainter(x, 'peak'); s.begin(); s.fill(main); s.fill(dark, 0, 0, 0.24, 1); s.poly(accent, [[0.3, -0.05], [0.42, -0.05], [0.95, 0.5], [0.95, 0.68]]); s.text('64', 0.62, 0.02, 1, dark); s.end();
  swatches(x, { liner: '#17181b', frame: '#1b1d22', lens: '#d9802a', strap: main, plastic: '#e6e4dc', plasticAlt: '#20222a', sole: '#141519', metal: '#b9bcc2', glove: '#1d1f25', gloveAlt: main, skin: '#c18d6d', rib: dark, visor: '#121418', rim: '#121418', shoe: '#222', lace: '#ddd' });
}

function shellPaint(x, { main, accent, dark }, base) {
  const s = chartPainter(x, 'shell'); s.begin();
  s.fill(base);
  // a broad crown stripe, a swept side blade and a dark base
  s.poly(main, [[-0.05, -0.05], [1.05, -0.05], [1.05, 0.2], [0.6, 0.2], [0.2, 0.3], [-0.05, 0.36]]);
  s.poly(dark, [[1.05, 0.2], [0.6, 0.2], [0.2, 0.3], [-0.05, 0.36], [-0.05, 0.385], [0.22, 0.33], [0.6, 0.235], [1.05, 0.235]]);
  s.poly(main, [[0.06, 0.8], [0.34, 0.6], [0.72, 0.52], [1.05, 0.5], [1.05, 0.62], [0.74, 0.66], [0.42, 0.78], [0.2, 0.98]]);
  s.poly(dark, [[0.2, 0.98], [0.42, 0.78], [0.74, 0.66], [1.05, 0.62], [1.05, 0.66], [0.76, 0.7], [0.48, 0.82], [0.3, 1.0]]);
  s.poly(accent, [[0.38, 0.55], [0.72, 0.47], [1.05, 0.455], [1.05, 0.475], [0.74, 0.49], [0.42, 0.575]]);
  s.end();
}

function paintJeans(x, blue, worn) {
  const s = chartPainter(x, 'leg'); s.begin(); s.fill(blue);
  // worn pale over the thigh, knee and seat
  for (const [u, v, ru, rv, a] of [[0.27, 0.32, 0.11, 0.2, 0.55], [0.27, 0.56, 0.09, 0.08, 0.6], [0.76, 0.17, 0.12, 0.1, 0.4], [0.74, 0.6, 0.07, 0.2, 0.25]]) {
    x.save(); x.translate(u * s.w, v * s.h); x.scale(ru * s.w, rv * s.h);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, worn + Math.round(a * 255).toString(16).padStart(2, '0')); g.addColorStop(1, worn + '00');
    x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
  }
  // whiskers at the hip and behind the knee
  for (let i = 0; i < 6; i++) s.curve(worn + '55', [[0.12, 0.13 + i * 0.018], [0.25, 0.12 + i * 0.02], [0.4, 0.1 + i * 0.016]], 2);
  const gold = '#b98a4c';
  s.fill('#1f2b40', -0.05, 0.0, 1.1, 0.012); s.line(gold, 0, 0.055, 1, 0.055, 1.2);
  s.line(seam, 0.5, 0, 0.5, 1, 2); s.line(gold + 'aa', 0.508, 0, 0.508, 1, 1.1); s.line(seam, 0.0, 0.1, 0.0, 1, 3);
  s.poly('rgba(10,20,45,.16)', [[0.66, 0.1], [0.84, 0.1], [0.84, 0.2], [0.75, 0.225], [0.66, 0.2]]);
  x.setLineDash?.([4, 2]); for (const o of [0, 0.006]) s.curve(gold, [[0.66 + o, 0.1], [0.66 + o, 0.15], [0.66 + o, 0.2], [0.7, 0.212], [0.75, 0.225 - o], [0.8, 0.212], [0.84 - o, 0.2], [0.84 - o, 0.15], [0.84 - o, 0.1]], 1.1); x.setLineDash?.([]);
  s.curve(gold, [[0.33, 0.05], [0.36, 0.1], [0.46, 0.11]], 1.2);
  s.line(gold + 'cc', 0, 0.965, 1, 0.965, 1.4);
  s.end();
  mottle(x, 'leg', 0.05, 340, 14, ['#000', '#cfd9ea']);
}

function paintMoped(x, C) {
  const L = '#5b3a24', D = '#3a2416';
  let s = chartPainter(x, 'torso'); s.begin(); s.fill(L);
  s.fill(D, -0.05, 0.86, 1.1, 0.2);                               // knitted hem
  for (let i = 0; i < 110; i++) s.line('rgba(0,0,0,.25)', i / 110, 0.865, i / 110, 1.02, 1.6);
  for (const u of [0, 1]) { s.fill('#241710', u - 0.012, 0, 0.024, 0.86); s.line('#b8b2a2', u, 0.02, u, 0.86, 3); }   // zip
  for (const m of [0.12, 0.88]) { s.line(seam, m - 0.035, 0.66, m + 0.035, 0.6, 5); s.line('rgba(255,220,180,.2)', m - 0.035, 0.652, m + 0.035, 0.592, 1.4); }
  s.line(seam, 0.33, 0.24, 0.67, 0.24, 2.4); s.line('rgba(255,220,180,.14)', 0.33, 0.247, 0.67, 0.247, 1.2);
  for (const m of [0.25, 0.75]) s.line(seam, m, 0.3, m, 0.86, 2);
  s.end();
  s = chartPainter(x, 'arm'); s.begin(); s.fill(L); s.fill(D, -0.05, 0.93, 1.1, 0.12); for (let i = 0; i < 40; i++) s.line('rgba(0,0,0,.25)', i / 40, 0.93, i / 40, 1.03, 1.6);
  s.line(seam, 0.98, 0, 0.98, 0.93, 3); s.end();
  // creases where the leather bends
  mottle(x, 'torso', 0.09, 460, 18, ['#1d0f06', '#8a5b38']); mottle(x, 'arm', 0.1, 260, 14, ['#1d0f06', '#8f603c']);
  paintJeans(x, '#33496e', '#9fb4d3');
  s = chartPainter(x, 'shell'); s.begin(); s.fill('#e9e2cf');
  s.poly('#c23222', [[-0.05, -0.05], [1.05, -0.05], [1.05, 0.1], [-0.05, 0.1]]);
  s.fill('#c23222', -0.05, 0.5, 1.1, 0.045); s.fill('#1d1d1f', -0.05, 0.555, 1.1, 0.012);
  s.end(); mottle(x, 'shell', 0.04, 60, 16, ['#5b4b30']);
  // face: from the front, u nose to ear, v brow (0) to neck (1)
  s = chartPainter(x, 'face'); s.begin(); s.fill('#c48f70');
  s.fill('#b27c5e', -0.05, 0.62, 1.1, 0.5);
  const blob = (u, v, ru, rv, c) => { x.save(); x.translate(u * s.w, v * s.h); x.scale(ru * s.w, rv * s.h); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, c); g.addColorStop(1, c.slice(0, 7) + '00'); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); };
  blob(0, 0.42, 0.24, 0.13, '#c0705880'); blob(0.45, 0.43, 0.3, 0.12, '#c4735a66');
  blob(0.2, 0.63, 0.75, 0.2, '#4a3a3050');                          // stubble
  blob(0, 0.525, 0.32, 0.03, '#9a5046cc'); blob(0, 0.498, 0.4, 0.028, '#4d3a30a0');
  s.curve('#3b2a20', [[0.12, 0.262], [0.32, 0.23], [0.58, 0.27]], 7);
  s.end();
  swatches(x, { liner: '#2a211b', frame: '#1b1d22', lens: '#1b1d22', strap: '#222', plastic: '#ddd', plasticAlt: '#222', sole: '#e4dfd2', metal: '#b9bcc2', glove: '#2a2019', gloveAlt: '#2a2019', skin: '#c08a6b', rib: '#3a2416', visor: '#0d0f11', rim: '#17181a', shoe: '#e3e0d6', lace: '#f5f3ee' });
}

function paintRoad(x, C) {
  const J = '#23262c', D = '#15171b', { main } = C;
  let s = chartPainter(x, 'torso'); s.begin(); s.fill(J);
  s.poly('#d8dadb', [[0.3, 0.12], [0.7, 0.12], [0.66, 0.3], [0.5, 0.35], [0.34, 0.3]]);
  s.poly(main, [[0.34, 0.3], [0.5, 0.35], [0.66, 0.3], [0.655, 0.335], [0.5, 0.385], [0.345, 0.335]]);
  for (const u of [0, 1]) { s.fill(D, u - 0.014, 0, 0.028, 1.02); s.line('#8f9499', u, 0.02, u, 1, 3); s.poly('#d8dadb', [[u - 0.2, 0.2], [u - 0.02, 0.24], [u - 0.02, 0.29], [u - 0.2, 0.25]]); s.poly('#d8dadb', [[u + 0.2, 0.2], [u + 0.02, 0.24], [u + 0.02, 0.29], [u + 0.2, 0.25]]); }
  for (const m of [0.25, 0.75]) { s.fill(D, m - 0.05, 0.28, 0.1, 0.8); s.line(seam, m - 0.05, 0.28, m - 0.05, 1, 2); s.line(seam, m + 0.05, 0.28, m + 0.05, 1, 2); }
  s.fill(D, -0.05, 0.93, 1.1, 0.12); s.text('THUMPER', 0.5, 0.22, 30, D); s.end();
  s = chartPainter(x, 'arm'); s.begin(); s.fill(J); s.fill(D, 0.66, -0.05, 0.4, 1.1); s.poly('#d8dadb', [[-0.05, 0.16], [0.5, 0.12], [0.5, 0.2], [-0.05, 0.26]]); s.poly(main, [[-0.05, 0.27], [0.5, 0.21], [0.5, 0.23], [-0.05, 0.3]]);
  s.fill(D, -0.05, 0.48, 0.5, 0.17); s.line(stitch, 0.45, 0.48, 0.45, 0.65); s.fill(D, -0.05, 0.94, 1.1, 0.1); s.end();
  mottle(x, 'torso', 0.05, 260, 22, ['#000', '#9aa0aa']); mottle(x, 'arm', 0.05, 140, 18, ['#000', '#9aa0aa']);
  paintJeans(x, '#1e2735', '#66788f');
  shellPaint(x, { ...C, main: lum(C.main) > 0.7 ? '#8b1a1a' : C.main, accent: '#8d949b' }, '#eceded');
  swatches(x, { liner: '#17181b', frame: '#1b1d22', lens: '#1b1d22', strap: '#222', plastic: '#ddd', plasticAlt: '#222', sole: '#0f1012', metal: '#b9bcc2', glove: '#1b1c20', gloveAlt: '#33363d', skin: '#c08a6b', rib: '#15171b', visor: '#0c0f14', rim: '#17181a', shoe: '#1f1c1a', lace: '#2c2825' });
}

function swatches(x, colors) {
  const [cx, cy, w, h] = CHARTS.swatch, s = w / SWATCHES.length;
  SWATCHES.forEach((n, i) => { x.fillStyle = colors[n] || '#888'; x.fillRect(cx + i * s - (i ? 0 : 8), cy - 8, s + 8, h + 16); });
}

/** The outfit's colour texture; null without a canvas. */
export function paintOutfit(wear, specs, low) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'), px = low ? 512 : ATLAS;
  c.width = c.height = px;
  const x = c.getContext('2d'), k = px / ATLAS;
  x.scale(k, k); x.fillStyle = '#333'; x.fillRect(0, 0, ATLAS, ATLAS);
  ({ mx: paintMx, moped: paintMoped, road: paintRoad })[wear](x, riderColors(specs));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = low ? 2 : 8;
  return t;
}

/** One skinned mesh over `bones` (by name), bound in the pose the bones hold now. */
export function dressRider(bones, data, wear, specs, low) {
  const mesh = new THREE.SkinnedMesh(outfitGeometry(data), outfitMaterial(paintOutfit(wear, specs, low)));
  mesh.name = 'rider_' + wear;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.skeleton = new THREE.Skeleton(BONES.map(n => bones[n]), BONES.map(n => bones[n].matrix.clone().invert()));
  mesh.boundingSphere = mesh.geometry.boundingSphere;
  return mesh;
}
