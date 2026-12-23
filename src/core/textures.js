// ─────────────────────────────────────────────────────────────────────────────
// Procedural textures for the studio renderer (no downloads — everything is
// generated once in the browser and cached).
//
//   detailTexture()        tileable 512² RGBA "surface detail atlas" (linear data):
//                            R  fine isotropic grain (cast metal, rubber, matte plastic)
//                            G  low-frequency mottling (roughness / colour variation)
//                            B  brushed streaks (long along U, fine across V)
//                            A  cellular pebble (vinyl grain, orange peel, textured plastic)
//   softboxTexture()       radial/linear falloff used on the environment's light panels
//
// All data textures are tileable (periodic noise), mip-mapped, RepeatWrapping,
// anisotropic, and tagged NoColorSpace (they hold data, not colour).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const cache = new Map();
const memo = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };

/** Deterministic PRNG (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Periodic value-noise lattice: returns f(x,y) with period (px,py) cells. */
function periodicNoise(px, py, seed) {
  const r = rng(seed);
  const lat = new Float32Array(px * py);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const s = (t) => t * t * t * (t * (t * 6 - 15) + 10); // quintic
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = s(x - xi), fy = s(y - yi);
    // fbmTile samples exactly one period, so only the upper neighbors wrap.
    const right = xi + 1 === px ? 0 : xi + 1;
    const top = yi * px, bottom = yi + 1 === py ? 0 : top + px;
    const a = lat[top+xi], b = lat[top+right], c = lat[bottom+xi], d = lat[bottom+right];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/** Periodic fbm over a S×S tile. octaves: [{cx, cy, amp}] cells per tile on each axis. */
function fbmTile(S, octaves, seed) {
  const out = new Float32Array(S * S);
  const layers = octaves.map((o, k) => ({ ...o, f: periodicNoise(o.cx, o.cy, seed * 131 + k * 17) }));
  let norm = 0;
  for (const l of layers) norm += l.amp;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let v = 0;
      for (const l of layers) v += l.f((x / S) * l.cx, (y / S) * l.cy) * l.amp;
      out[y * S + x] = v / norm;
    }
  }
  return out;
}

/** Periodic Worley (F1) noise, smooth-bumped: returns 0..1 dome-shaped cells. */
function cellularTile(S, cells, seed) {
  const r = rng(seed);
  const pts = new Float32Array(cells * cells * 2);
  for (let i = 0; i < cells * cells; i++) { pts[i * 2] = r(); pts[i * 2 + 1] = r(); }
  const out = new Float32Array(S * S);
  const cs = S / cells;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const gx = x / cs, gy = y / cs;
      const ix = Math.floor(gx), iy = Math.floor(gy);
      let d1 = 1e9, d2 = 1e9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const cx = ix + i, cy = iy + j;
          const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
          const k = (wy * cells + wx) * 2;
          const dx = cx + 0.15 + pts[k] * 0.7 - gx, dy = cy + 0.15 + pts[k + 1] * 0.7 - gy;
          const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
      }
      // F2-F1 gives crisp cell borders; use a soft dome so the bump reads as pebbles
      const e = Math.sqrt(d2) - Math.sqrt(d1);
      out[y * S + x] = Math.min(1, Math.pow(Math.min(1, e * 1.6), 0.6));
    }
  }
  return out;
}

function normalise(a) {
  let lo = Infinity, hi = -Infinity;
  for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = hi > lo ? 1 / (hi - lo) : 1;
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k;
  return a;
}

/** The shared tileable surface-detail atlas (see header). */
export function detailTexture(size = 512) {
  return memo(`detail:${size}`, () => {
    const S = size;
    const fine = normalise(fbmTile(S, [
      { cx: 128, cy: 128, amp: 0.5 }, { cx: 256, cy: 256, amp: 0.35 }, { cx: 64, cy: 64, amp: 0.25 },
    ], 11));
    const mott = normalise(fbmTile(S, [
      { cx: 4, cy: 4, amp: 0.55 }, { cx: 8, cy: 8, amp: 0.3 }, { cx: 16, cy: 16, amp: 0.18 }, { cx: 32, cy: 32, amp: 0.08 },
    ], 23));
    // brushed: long along x (few cells), very short along y (many cells)
    const brush = normalise(fbmTile(S, [
      { cx: 3, cy: 256, amp: 0.6 }, { cx: 6, cy: 512, amp: 0.3 }, { cx: 2, cy: 128, amp: 0.25 }, { cx: 64, cy: 512, amp: 0.05 },
    ], 37));
    const cell = normalise(cellularTile(S, 40, 53));
    const data = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) {
      data[i * 4] = Math.round(fine[i] * 255);
      data[i * 4 + 1] = Math.round(mott[i] * 255);
      data[i * 4 + 2] = Math.round(brush[i] * 255);
      data[i * 4 + 3] = Math.round(cell[i] * 255);
    }
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    t.name = 'thumper-detail';
    t.needsUpdate = true;
    return t;
  });
}

/**
 * Soft-box luminance texture for environment light panels: bright flat centre with a
 * diffusion-fabric falloff towards the edges (what you see reflected in chrome & paint).
 * kind: 'box' (rectangular falloff) | 'strip' / 'strip_v' (long thin along U / V) | 'round' |
 * 'grad' (box that fades towards its lower edge: smooth gradients on flat vertical panels).
 */
export function softboxTexture(kind = 'box') {
  return memo(`softbox:${kind}`, () => {
    const W = kind === 'strip_v' ? 64 : 256, H = kind === 'strip' ? 64 : 256;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W * 2 - 1, v = (y + 0.5) / H * 2 - 1;
        let e;
        if (kind === 'round') e = Math.sqrt(u * u + v * v);
        else if (kind === 'strip') e = Math.max(Math.pow(Math.abs(u), 6), Math.abs(v));
        else if (kind === 'strip_v') e = Math.max(Math.pow(Math.abs(v), 6), Math.abs(u));
        else e = Math.pow(Math.pow(Math.abs(u), 4) + Math.pow(Math.abs(v), 4), 0.25);
        // flat-ish centre, soft edge, thin bright inner rim like a real diffusion panel
        let l = 1 - smooth(0.62, 1.0, e);
        l *= 0.86 + 0.14 * (1 - e * e);
        if (kind === 'grad') l *= 0.10 + 0.90 * smooth(1.0, -0.7, v); // canvas v runs top → bottom
        if (kind === 'box') l += 0.06 * Math.exp(-Math.pow((e - 0.9) * 22, 2));
        const c = Math.max(0, Math.min(255, Math.round(l * 255)));
        const k = (y * W + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = c;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.NoColorSpace; // used as a linear intensity multiplier
    return t;
  });
}

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
