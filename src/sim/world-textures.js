// Pure seeded texture pixels, shared by the module worker and the synchronous fallback.
import { mulberry32, clamp, lerp, smoothstep } from './noise.js';

const fade5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** Tileable value noise S×S in [0,1] with `cells` lattice cells per side. */
function tileNoise(S, cells, rng) {
  const L = new Float32Array(cells * cells);
  for (let i = 0; i < L.length; i++) L[i] = rng();
  const out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const fy = (y / S) * cells, y0 = Math.floor(fy), ty = fade5(fy - y0), y1 = (y0 + 1) % cells;
    for (let x = 0; x < S; x++) {
      const fx = (x / S) * cells, x0 = Math.floor(fx), tx = fade5(fx - x0), x1 = (x0 + 1) % cells;
      const a = L[y0 * cells + x0], b = L[y0 * cells + x1], c = L[y1 * cells + x0], d = L[y1 * cells + x1];
      out[y * S + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}
function tileFbm(S, cells, oct, rng, gain = 0.5) {
  const out = new Float32Array(S * S);
  let amp = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    const n = tileNoise(S, cells << o, rng);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    norm += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}
function dataTex(data, width, height = width, { srgb = true, repeat = true } = {}) {
  return { data, width, height, srgb, repeatS: repeat, repeatT: repeat };
}
/** Stamp a disc (wrapping) — cb(i, t) with t = 0 centre … 1 rim. */
function disc(S, cx, cy, r, cb, T = S) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    const d2 = (x - cx) ** 2 + (y - cy) ** 2;
    if (d2 > r2) continue;
    const X = ((x % S) + S) % S, Y = ((y % T) + T) % T;
    cb((Y * S + X) * 4, Math.sqrt(d2) / r, x - cx, y - cy);
  }
}
function line(S, T, x0, y0, x1, y1, w, cb, wrap = true) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len * 1.5));
  for (let k = 0; k <= n; k++) {
    const t = k / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
    const r = w * (1 - 0.6 * t);
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r + 0.25) continue;
      let X = x, Y = y;
      if (wrap) { X = ((x % S) + S) % S; Y = ((y % T) + T) % T; } else if (x < 0 || y < 0 || x >= S || y >= T) continue;
      cb((Y * S + X) * 4, t);
    }
  }
}
const c255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function makeGroundTextures(seed) {
  const S = 512;
  const rng = mulberry32(seed + 101);
  const out = {};
  // grass: clumpy greens + blade strokes; alpha = height
  {
    const d = new Uint8Array(S * S * 4);
    const n1 = tileFbm(S, 4, 4, rng), n2 = tileFbm(S, 32, 3, rng), n3 = tileNoise(S, 128, rng);
    for (let i = 0; i < S * S; i++) {
      const a = n1[i], b = n2[i], c = n3[i];
      const dry = smoothstep(0.45, 0.75, a);
      let r = lerp(64, 116, dry) + (b - 0.5) * 40 + (c - 0.5) * 26;
      let g = lerp(82, 108, dry) + (b - 0.5) * 44 + (c - 0.5) * 30;
      let bl = lerp(38, 56, dry) + (b - 0.5) * 16;
      const dark = smoothstep(0.42, 0.2, b);
      r *= 1 - 0.35 * dark; g *= 1 - 0.3 * dark; bl *= 1 - 0.3 * dark;
      d[i * 4] = c255(r); d[i * 4 + 1] = c255(g); d[i * 4 + 2] = c255(bl); d[i * 4 + 3] = c255(255 * (0.25 + 0.5 * b + 0.25 * c));
    }
    for (let k = 0; k < 16000; k++) {
      const x = rng() * S, y = rng() * S, a = rng() * Math.PI * 2, L = 3 + rng() * 7;
      const lum = 0.75 + rng() * 0.7, yel = rng() < 0.15;
      const cr = (yel ? 130 : 70) * lum, cg = (yel ? 125 : 104) * lum, cb = (yel ? 60 : 36) * lum;
      line(S, S, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.7, (i, t) => {
        d[i] = c255(lerp(d[i], cr, 0.7)); d[i + 1] = c255(lerp(d[i + 1], cg, 0.7)); d[i + 2] = c255(lerp(d[i + 2], cb, 0.7));
        d[i + 3] = c255(Math.max(d[i + 3], 150 + 100 * (1 - t)));
      });
    }
    out.grass = dataTex(d, S);
  }
  // dirt: brown, fine grain, small pebbles, faint cracks
  {
    const d = new Uint8Array(S * S * 4);
    const n1 = tileFbm(S, 4, 4, rng), n2 = tileFbm(S, 24, 3, rng), n3 = tileNoise(S, 160, rng);
    for (let i = 0; i < S * S; i++) {
      const a = n1[i], b = n2[i], c = n3[i];
      const v = 0.82 + 0.3 * (a - 0.5) + 0.22 * (b - 0.5) + 0.16 * (c - 0.5);
      d[i * 4] = c255(128 * v + 10 * (a - 0.5) * 2); d[i * 4 + 1] = c255(96 * v); d[i * 4 + 2] = c255(66 * v);
      d[i * 4 + 3] = c255(255 * (0.3 + 0.45 * b + 0.2 * c));
    }
    for (let k = 0; k < 1100; k++) {
      const x = rng() * S, y = rng() * S, r = 0.8 + rng() ** 2.5 * 3.5, l = 0.7 + rng() * 0.45;
      const tone = rng() < 0.2 ? [140, 130, 116] : rng() < 0.5 ? [96, 76, 58] : [118, 100, 82];
      disc(S, x, y, r, (i, t, dx, dy) => {
        const sh = 1 - 0.35 * clamp((dx + dy) / (r * 1.4), -1, 1);
        d[i] = c255(tone[0] * l * sh); d[i + 1] = c255(tone[1] * l * sh); d[i + 2] = c255(tone[2] * l * sh);
        d[i + 3] = c255(Math.max(d[i + 3], 255 * (0.55 + 0.45 * Math.sqrt(1 - t * t))));
      });
    }
    out.dirt = dataTex(d, S);
  }
  // gravel: packed stones with dark gaps
  {
    const d = new Uint8Array(S * S * 4);
    const n1 = tileFbm(S, 8, 3, rng);
    for (let i = 0; i < S * S; i++) { const v = 0.8 + 0.25 * n1[i]; d[i * 4] = 116 * v; d[i * 4 + 1] = 106 * v; d[i * 4 + 2] = 92 * v; d[i * 4 + 3] = 40; }
    for (let k = 0; k < 7000; k++) {
      const x = rng() * S, y = rng() * S, r = 1.6 + rng() ** 1.5 * 5.5, l = 0.72 + rng() * 0.55;
      const pick = rng();
      const tone = pick < 0.45 ? [158, 150, 138] : pick < 0.75 ? [150, 134, 114] : pick < 0.9 ? [128, 122, 116] : [168, 160, 150]; // less salt-and-pepper
      const ex = 0.6 + rng() * 0.5;
      disc(S, x, y, r, (i, t, dx, dy) => {
        const sh = 1.05 - 0.28 * clamp((dx * 0.7 + dy) / (r * 1.3), -1, 1) - 0.16 * t * t;
        d[i] = c255(tone[0] * l * sh); d[i + 1] = c255(tone[1] * l * sh); d[i + 2] = c255(tone[2] * l * sh);
        d[i + 3] = c255(Math.max(d[i + 3], 255 * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - t * t)) * ex)));
      });
    }
    out.gravel = dataTex(d, S);
  }
  // rock: grey stone with strata, cracks, lichen
  {
    const d = new Uint8Array(S * S * 4);
    const n1 = tileFbm(S, 3, 5, rng), n2 = tileFbm(S, 16, 3, rng), n3 = tileNoise(S, 96, rng);
    const strata = tileNoise(S, 6, rng);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const a = n1[i], b = n2[i], c = n3[i];
      const band = 0.5 + 0.5 * Math.sin((y / S) * Math.PI * 2 * 7 + strata[i] * 9);
      const crack = smoothstep(0.035, 0.0, Math.abs(b - 0.5)) * 0.6;
      let v = 0.78 + 0.35 * (a - 0.5) + 0.1 * band + 0.12 * (c - 0.5) - crack * 0.6;
      let r = 138 * v, g = 133 * v, bl = 124 * v;
      const lichen = smoothstep(0.66, 0.74, n2[(i * 7) % (S * S)]) * 0.6;
      r = lerp(r, 150, lichen); g = lerp(g, 146, lichen); bl = lerp(bl, 92, lichen);
      d[i * 4] = c255(r); d[i * 4 + 1] = c255(g); d[i * 4 + 2] = c255(bl);
      d[i * 4 + 3] = c255(255 * clamp(0.2 + 0.7 * a + 0.15 * band - crack, 0, 1));
    }
    out.rock = dataTex(d, S);
  }
  return out;
}

export function makeFoliageAtlas(seed) {
  const S = 1024, d = new Uint8Array(S * S * 4);
  const rng = mulberry32(seed + 202);
  const px = (x, y) => (y * S + x) * 4;
  // bark (x 512..767, y 0..511): neutral light grey with vertical streaks & dark marks
  {
    const n = tileNoise(256, 8, rng), n2 = tileNoise(256, 48, rng);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 256; x++) {
      const k = (y & 255) * 256 + x;
      const col = n[((y >> 3) & 255) * 256 + x];
      const streak = 0.5 + 0.5 * Math.sin(x * 0.55 + col * 12);
      const v = 0.62 + 0.25 * streak * n2[k] + 0.18 * (n[k] - 0.5);
      const i = px(512 + x, y);
      d[i] = c255(225 * v); d[i + 1] = c255(220 * v); d[i + 2] = c255(212 * v); d[i + 3] = 255;
    }
    for (let k = 0; k < 260; k++) {
      const x = 512 + rng() * 256, y = rng() * 512, w = 3 + rng() * 12;
      line(S, S, x - w, y, x + w, y + (rng() - 0.5) * 2, 1.0, (i) => { d[i] *= 0.35; d[i + 1] *= 0.35; d[i + 2] *= 0.35; }, false);
    }
  }
  // foliage mass (x 768..1023, y 0..511): dense dark clumps with lighter leaf speckles (opaque)
  {
    const n = tileNoise(256, 16, rng), n2 = tileNoise(256, 64, rng);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 256; x++) {
      const k = (y & 255) * 256 + x;
      const v = 0.55 + 0.6 * n[k] * n2[k] + 0.25 * (n2[k] - 0.5);
      const i = px(768 + x, y);
      d[i] = c255(52 * v); d[i + 1] = c255(78 * v); d[i + 2] = c255(40 * v); d[i + 3] = 255;
    }
    for (let k = 0; k < 2600; k++) {
      const x = 768 + 2 + rng() * 252, y = 2 + rng() * 508, r = 1 + rng() * 2.2, l = 0.8 + rng() * 0.7;
      disc(S, x, y, r, (i) => { d[i] = c255(60 * l); d[i + 1] = c255(96 * l); d[i + 2] = c255(46 * l); }, S);
    }
  }
  // pine branch spray (x 0..511, y 0..1023): twig from the base (y=0) to the tip, dense needles
  {
    const needle = (x0, y0, ang, L, lum) => {
      const cr = 30 * lum, cg = 58 * lum, cb = 32 * lum;
      line(S, S, x0, y0, x0 + Math.cos(ang) * L, y0 + Math.sin(ang) * L, 1.05, (i, t) => {
        const tip = 1 + 0.45 * t;
        d[i] = c255(cr * tip); d[i + 1] = c255(cg * tip); d[i + 2] = c255(cb * tip); d[i + 3] = 255;
      }, false);
    };
    const twig = (x0, y0, x1, y1, w, depth) => {
      const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
      const a0 = Math.atan2(uy, ux);
      const nN = Math.floor(len / 0.9);
      for (let k = 0; k < nN; k++) {
        const t = k / nN, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
        const reach = (depth ? 30 : 40) * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.06)));
        for (const sd of [-1, 1]) {
          const ang = a0 + sd * (0.75 + rng() * 0.45);
          needle(cx, cy, ang, reach * (0.55 + rng() * 0.5), 0.7 + rng() * 0.6 + 0.25 * t);
        }
      }
      line(S, S, x0, y0, x1, y1, w, (i) => { d[i] = 66; d[i + 1] = 50; d[i + 2] = 36; d[i + 3] = 255; }, false);
      if (depth === 0) {
        for (let k = 0; k < 16; k++) {
          const t = 0.05 + k * 0.056, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
          const sd = k % 2 ? 1 : -1;
          const ang = a0 + sd * (0.85 + rng() * 0.25);
          const L = 250 * (1 - t * 0.8);
          twig(cx, cy, clamp(cx + Math.cos(ang) * L, 30, 482), cy + Math.sin(ang) * L, 1.6, 1);
        }
      }
    };
    twig(256, 8, 256, 1000, 3.2, 0);
  }
  // leaf cluster (x 512..1023, y 512..1023)
  {
    const cx0 = 768, cy0 = 768;
    for (let k = 0; k < 12; k++) {
      const a = rng() * Math.PI * 2, L = 80 + rng() * 140;
      line(S, S, cx0, cy0, cx0 + Math.cos(a) * L, cy0 + Math.sin(a) * L, 2, (i) => { d[i] = 80; d[i + 1] = 64; d[i + 2] = 44; d[i + 3] = 255; }, false);
    }
    for (let k = 0; k < 900; k++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 228;
      const cx = cx0 + Math.cos(a) * r, cy = cy0 + Math.sin(a) * r;
      const L = 11 + rng() * 12, W = L * (0.42 + rng() * 0.2), ang = rng() * Math.PI;
      const g = 0.5 + rng() * 0.5 + 0.2 * (1 - r / 228), yel = rng() < 0.06;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let y = Math.floor(cy - L); y <= cy + L; y++) for (let x = Math.floor(cx - L); x <= cx + L; x++) {
        if (x < 516 || x > 1019 || y < 516 || y > 1019) continue;
        const lx = (x - cx) * ca + (y - cy) * sa, ly = -(x - cx) * sa + (y - cy) * ca;
        const q = (lx / L) ** 2 + (ly / W) ** 2;
        if (q > 1) continue;
        const i = px(x, y);
        const vein = Math.abs(ly) < 0.7 ? 0.82 : 1;
        const sh = (1.08 - 0.35 * q) * vein * g;
        d[i] = c255((yel ? 88 : 38) * sh); d[i + 1] = c255((yel ? 92 : 68) * sh); d[i + 2] = c255((yel ? 34 : 24) * sh); d[i + 3] = 255;
      }
    }
  }
  // bleed colour into transparent texels (no dark fringes when mipmapped)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = px(x, y);
    if (d[i + 3]) continue;
    const inLeaf = x >= 512 && y >= 512;
    d[i] = inLeaf ? 46 : 30; d[i + 1] = inLeaf ? 76 : 56; d[i + 2] = inLeaf ? 30 : 30;
  }
  return dataTex(d, S, S, { repeat: false });
}

export function makeMiscTextures(seed) {
  const rng = mulberry32(seed + 303);
  const out = {};
  // straw (hay bale) 128²
  {
    const S = 128, d = new Uint8Array(S * S * 4);
    const n = tileFbm(S, 8, 3, rng);
    for (let i = 0; i < S * S; i++) { const v = 0.8 + 0.3 * n[i]; d[i * 4] = c255(196 * v); d[i * 4 + 1] = c255(164 * v); d[i * 4 + 2] = c255(92 * v); d[i * 4 + 3] = 255; }
    for (let k = 0; k < 1500; k++) {
      const x = rng() * S, y = rng() * S, a = (rng() - 0.5) * 0.7, L = 4 + rng() * 12, l = 0.7 + rng() * 0.6;
      line(S, S, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.6, (i) => { d[i] = c255(215 * l); d[i + 1] = c255(185 * l); d[i + 2] = c255(105 * l); });
    }
    for (const yy of [0.28, 0.72]) for (let x = 0; x < S; x++) for (let w = -1; w <= 1; w++) {
      const i = ((Math.floor(yy * S) + w) * S + x) * 4; d[i] = 70; d[i + 1] = 55; d[i + 2] = 35;
    }
    out.straw = dataTex(d, S);
  }
  // course tape: red / white diagonal stripes 64×8
  {
    const S = 64, T = 8, d = new Uint8Array(S * T * 4);
    for (let y = 0; y < T; y++) for (let x = 0; x < S; x++) {
      const red = ((x + y * 2) % 32) < 16;
      const i = (y * S + x) * 4;
      d[i] = red ? 220 : 245; d[i + 1] = red ? 30 : 245; d[i + 2] = red ? 30 : 240; d[i + 3] = 255;
    }
    out.tape = dataTex(d, S, T);
    out.tape.repeatT = false;
  }
  // arrow board: yellow with two black chevrons pointing +u (right) 128×64
  {
    const S = 128, T = 64, d = new Uint8Array(S * T * 4);
    for (let y = 0; y < T; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / T, i = (y * S + x) * 4;
      let ink = u < 0.03 || u > 0.97 || v < 0.06 || v > 0.94;
      const dy = Math.abs(v - 0.5);
      for (const tip of [0.52, 0.86]) {
        const k = (tip - u) * (T / S) * 2 - dy * 1.05;
        if (dy < 0.34 && k > 0 && k < 0.2) ink = true;
      }
      d[i] = ink ? 18 : 248; d[i + 1] = ink ? 18 : 196; d[i + 2] = ink ? 18 : 22; d[i + 3] = 255;
    }
    out.arrow = dataTex(d, S, T, { repeat: false });
  }
  // water normal map (tileable ripples) 256²
  {
    const S = 256, d = new Uint8Array(S * S * 4);
    const h = tileFbm(S, 8, 4, rng, 0.55);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const hx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)];
      const hy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
      const nx = -hx * 6, ny = -hy * 6;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      d[i * 4] = (nx * inv * 0.5 + 0.5) * 255; d[i * 4 + 1] = (ny * inv * 0.5 + 0.5) * 255; d[i * 4 + 2] = (inv * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255;
    }
    out.waterN = dataTex(d, S, S, { srgb: false });
  }
  // grass blades (alpha) 128×128
  {
    const W = 128, H = 128, d = new Uint8Array(W * H * 4);
    for (let k = 0; k < 64; k++) {
      const x0 = 8 + rng() * (W - 16), h = H * (0.4 + rng() * 0.58);
      const lean = (rng() - 0.5) * 40, w = 1.2 + rng() * 2.0, l = 0.7 + rng() * 0.6;
      const yel = rng() < 0.18;
      const steps = 40;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = x0 + lean * t * t, cy = t * h;
        const ww = w * (1 - t) + 0.3;
        const sh = 0.6 + 0.5 * t;
        for (let x = Math.floor(cx - ww); x <= cx + ww; x++) {
          if (x < 0 || x >= W) continue;
          const y = Math.floor(cy);
          if (y < 0 || y >= H) continue;
          const i = (y * W + x) * 4;
          d[i] = c255((yel ? 150 : 84) * l * sh); d[i + 1] = c255((yel ? 140 : 118) * l * sh); d[i + 2] = c255((yel ? 64 : 44) * l * sh); d[i + 3] = 255;
        }
      }
    }
    for (let i = 0; i < W * H; i++) if (!d[i * 4 + 3]) { d[i * 4] = 70; d[i * 4 + 1] = 96; d[i * 4 + 2] = 38; }
    out.grassBlades = dataTex(d, W, H, { repeat: false });
  }
  return out;
}
