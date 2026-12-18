// ─────────────────────────────────────────────────────────────────────────────
// World — "Thumper Valley": the procedurally built enduro world of the ride mode.
//
//  • ~10 km heightfield (dense 6 m grid over the central 2 km, stretched cells out
//    to a mountain backdrop), shaped hills for the rocky climb and the hill climb
//  • the designed trail loop from track.js (≈2.4 km: start straight, flow berms,
//    tabletop, whoops, gravel fire road, creek ford, doubles, forest single-track,
//    rocky climb, ridge descent, mud bog, step-up + big table) carved into the
//    terrain as a high-res ribbon with banked corners and tyre ruts; a hill-climb
//    side path; a creek with water; a jump park / playground and a paddock by the start
//  • splat terrain shading (grass / dirt / gravel / rock / mud, height-blended
//    procedural textures, per-pixel bump, vertex AO), bending instanced grass,
//    three tree species with near/far LOD, rocks, logs, roots
//  • track furniture: start/finish gate with timing banner, numbered checkpoint
//    arches, course tape on stakes, arrow boards, hay bales, paddock (van, tents…)
//  • Preetham sky with clouds, golden-hour (default) or day lighting, fog,
//    PMREM environment, shadow camera that follows the bike
//
// Queries (cheap, no allocation): height/heightAt(x,z), heightNoBumps(x,z),
// normal/normalAt(x,z), surface/surfaceAt(x,z), collide(x,z,r), getTrack().
// Prop / trail API for the bike controller and the game (PLAN §4.2):
//   queryProps(x,z,r,out) → PropHit[]   every overlap (circle / capsule / box props, soft flags) — props.js
//   props()                → prop records · breakProp(id) · collide(x,z,r) (legacy: first kind | false)
//   sphereCast(from,to,radius) → free fraction 0..1 (terrain + props + tree crowns unless the view cut is on; chase-camera pull-in)
//   setViewCut(target|null, {r0,r1,margin}) / viewCut → trees between the lens and target dissolve (dithered, shadows kept)
//   trackFrame(x,z,out)    → {s, d (+right), halfWidth, heading, section, onTrack}
//   respawnPose(x,z,{heading, back, minClear}) → {x,y,z,heading,s}: on the line, behind, clear of props
//   waterDepth(x,z) → m · acousticZone(x,z) → {zone, wet} (Phase 4 stub: 'open')
// Hooks for the game: setTimingText(text), setCheckpointState(index, 'next'|'done'|'idle').
// All generation is seeded (deterministic). No external assets.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, makeNoise2D, fbm, ridged, clamp, lerp, smoothstep } from './noise.js';
import { createTrack, segDist, SURFACE_GRIP, TERRAIN_SHAPES, F_ROCK, F_MUD, F_GRAVEL, F_WATER } from './track.js';
import { PropRegistry } from './props.js';

const TRAIL_W = 2.8;        // nominal half-width of the ridden trail (legacy export)
const RIBBON_HALF = 10;     // trail ribbon mesh half-width (m)
const INNER = 1000;         // dense terrain half-extent
const OUTER = 5200;         // terrain half-extent incl. backdrop
const TREE_NEAR = 95;       // tree LOD switch distance (m)

export const LIGHT_PRESETS = {
  golden: {
    elev: 13, azim: -52, sun: 0xffc48a, sunI: 3.3, hemiSky: 0xb7c6e0, hemiGround: 0x6a5034, hemiI: 0.72,
    fog: 0xc2bcae, fogNear: 260, fogFar: 4600, turbidity: 6.5, rayleigh: 2.4, mie: 0.007, mieG: 0.86, skyGain: 0.72,
    clouds: 0.36, env: 0x5d5a3a,
  },
  day: {
    elev: 38, azim: -40, sun: 0xfff0db, sunI: 3.4, hemiSky: 0xdde6f2, hemiGround: 0x5b4c34, hemiI: 0.55,
    fog: 0xa9bdd2, fogNear: 220, fogFar: 4600, turbidity: 4.2, rayleigh: 2.1, mie: 0.004, mieG: 0.82, skyGain: 0.62,
    clouds: 0.32, env: 0x4c5a33,
  },
};

// ───────────────────────────── procedural textures ─────────────────────────────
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
function dataTex(data, S, T = S, { srgb = true, repeat = true } = {}) {
  const tex = new THREE.DataTexture(data, S, T, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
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

function makeGroundTextures(seed) {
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

/** Foliage atlas (1024²): needles [0,.5]×[0,1], leaves [.5,1]×[.5,1], bark [.5,.75]×[0,.5], foliage mass [.75,1]×[0,.5]. */
export const ATLAS = { NEEDLE: [0.0, 0.0, 0.5, 1.0], LEAF: [0.502, 0.502, 0.998, 0.998], BARK: [0.502, 0.002, 0.748, 0.498], MASS: [0.752, 0.002, 0.998, 0.498] };
function makeFoliageAtlas(seed) {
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
  const tex = dataTex(d, S, S, { repeat: false });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Alpha-tested foliage: boost alpha with the mip level so thin cards don't vanish at distance. */
/**
 * View cut (trees only): foliage / bark between the chase camera and the rider dissolves with a
 * screen-door dither — a cone around the camera → bike line, R0 at the lens widening to R1 at the
 * bike, ending `M` metres in front of the bike (trees beside the bike stay), plus everything within
 * R0 of the lens. Shadow maps use the plain depth material, so the trees' shadows never change.
 * Uniforms: uCutA (lens), uCutB (bike focus), uCutP = (R0, R1, M, on).
 */
const VIEW_CUT_GLSL = `
  #ifdef THG_VIEWCUT
  if (uCutP.w > 0.5) {
    vec3 ab = uCutB - uCutA;
    float L2 = max(dot(ab, ab), 1e-4), L = sqrt(L2);
    float tp = dot(vThgW - uCutA, ab) / L2;
    float tEnd = 1.0 - uCutP.z / L;
    if (tp < tEnd) {
      float tc = clamp(tp, 0.0, 1.0);
      float r = mix(uCutP.x, uCutP.y, tc);
      float d = length(vThgW - (uCutA + ab * tc));
      if (d < r) {
        float keep = max(smoothstep(0.7 * r, r, d), smoothstep(tEnd - 0.6 / L, tEnd, tp));
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (ign >= keep) discard;
      }
    }
  }
  #endif
`;

function foliageAlphaFix(mat, texSize, key, cut = null) {
  mat.onBeforeCompile = (sh) => {
    if (cut) {
      Object.assign(sh.uniforms, cut);
      sh.defines = { ...(sh.defines || {}), THG_VIEWCUT: '' };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vThgW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          {
            vec4 thgP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
            thgP = instanceMatrix * thgP;
            #endif
            vThgW = (modelMatrix * thgP).xyz;
          }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vThgW; uniform vec3 uCutA, uCutB; uniform vec4 uCutP;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + VIEW_CUT_GLSL);
    }
    // double-sided cards: keep the authored (outward) foliage normal on back faces too
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      #ifdef DOUBLE_SIDED
        normal *= faceDirection;
      #endif`);
    // leaves/needles are matte & thin: with the outward "crown" normals the default dielectric
    // Fresnel turns every grazing card into a pale white sheet — keep only a faint sheen
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.specularColor *= 0.12; material.specularF90 = 0.15;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
      #ifdef USE_MAP
      {
        vec2 tdx = dFdx(vMapUv * ${texSize.toFixed(1)}), tdy = dFdy(vMapUv * ${texSize.toFixed(1)});
        float lodA = max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
        diffuseColor.a *= 1.0 + lodA * 0.32;
      }
      #endif
      #include <alphatest_fragment>`);
  };
  mat.customProgramCacheKey = () => key + (cut ? '-cut' : '');
}

function makeMiscTextures(seed) {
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
    out.tape.wrapT = THREE.ClampToEdgeWrapping;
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
      const n = new THREE.Vector3(-hx * 6, -hy * 6, 1).normalize();
      d[i * 4] = (n.x * 0.5 + 0.5) * 255; d[i * 4 + 1] = (n.y * 0.5 + 0.5) * 255; d[i * 4 + 2] = (n.z * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255;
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
    const t = dataTex(d, W, H, { repeat: false });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    out.grassBlades = t;
  }
  return out;
}

// ───────────────────────────── geometry helpers ─────────────────────────────
const _c = new THREE.Color();
/** Non-indexed geometry with position/normal/uv/color (for merging). */
function prep(g, color, uvBox = null) {
  let geo = g.index ? g.toNonIndexed() : g;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.position.count;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (uvBox) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < n; i++) uv.setXY(i, uvBox[0] + (uvBox[2] - uvBox[0]) * (uv.getX(i) % 1.0001), uvBox[1] + (uvBox[3] - uvBox[1]) * (uv.getY(i) % 1.0001));
  }
  const col = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
  geo.morphAttributes = {};
  return geo;
}
const merge = (list) => mergeGeometries(list.filter(Boolean), false);
const boxAt = (w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
  return prep(g.translate(x, y, z), color);
};
const cylAt = (r0, r1, h, x, y, z, color, seg = 10, rx = 0, rz = 0) => {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  return prep(g.translate(x, y, z), color);
};
/** Rounded box (bevel by pushing corner vertices onto a rounded shape). */
function roundedBox(w, h, d, r, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
    const dlt = v.clone().sub(c);
    if (dlt.lengthSq() > 1e-9) { dlt.setLength(r); v.copy(c).add(dlt); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
/** Set flat-ish outward normals (from a centre) blended with up — soft foliage lighting. */
function foliageNormals(geo, cx, cy, cz, up = 0.45) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) - cx, (p.getY(i) - cy) * 0.8, p.getZ(i) - cz).normalize();
    v.y += up; v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
}

// ───────────────────────────── World ─────────────────────────────
const ACOUSTIC_OPEN = Object.freeze({ zone: 'open', wet: 0 });

export class World {
  /** @param {{seed?:number, quality?:'low'|'high', preset?:'golden'|'day'}} [o] */
  constructor({ seed = 7, quality = 'high', preset = null } = {}) {
    this.seed = seed;
    this.quality = quality;
    let tod = preset;
    try { tod ||= new URLSearchParams(globalThis.location?.search || '').get('tod'); } catch (e) { /* node */ }
    this.presetName = LIGHT_PRESETS[tod] ? tod : 'golden';
    this.rng = mulberry32(seed);
    this.noise = makeNoise2D(seed);
    this.noise2 = makeNoise2D(seed * 7 + 3);
    this.group = new THREE.Group();
    this.group.userData.world = this; // lets the rider find ground height during a crash tumble
    this.group.name = 'ride-world';
    this.surfaceTable = SURFACE_GRIP;
    this.bumps = [];
    this.obstacles = [];            // legacy view of the props: {x, z, r, kind, id, shape, soft} (tools read it)
    this.propReg = new PropRegistry();
    this.propReg.onBreak = (p, info) => { this.brokenProps = (this.brokenProps || 0) + 1; if (p.kind === 'bale') this._knockBale(p, info); };
    this._tf = {}; this._tfh = {};
    this._shapes = TERRAIN_SHAPES.map(([x, z, H, sig]) => ({ x, z, H, k: 1 / (2 * sig * sig), r2: (4 * sig) ** 2 }));
    // the designed track (layout, profiles, features, checkpoints)
    this.track = createTrack(this);
    this.trail = this.track.trail;          // legacy: Path of the loop (autopilot, reset)
    this.features = this.track.features;    // legacy: feature list (autopilot speed plan)
    this.road = this.track.hill;            // legacy name (minimap draws it)
    this._genBumps();
  }

  /** The contract track object (see track.js). */
  getTrack() { return this.track; }

  // ───────────────────────── terrain functions ─────────────────────────
  base(x, z) {
    const n = this.noise;
    const r = Math.hypot(x, z);
    let h = 24 * fbm(n, x / 560, z / 560, 4) + 6 * fbm(n, x / 140 + 11, z / 140, 3) + 1.0 * fbm(n, x / 33, z / 33 - 7, 2);
    h += 10 * smoothstep(560, 1050, r);
    const m = smoothstep(1100, 2700, r);
    if (m > 0) {
      h += m * (150 + 300 * ridged(this.noise2, x / 1500, z / 1500, 5));
      h += m * m * 320 * ridged(this.noise2, x / 760 + 3.3, z / 760 - 1.7, 4);
    }
    for (const S of this._shapes) {
      const d2 = (x - S.x) ** 2 + (z - S.z) ** 2;
      if (d2 < S.r2) h += S.H * Math.exp(-d2 * S.k);
    }
    return h;
  }

  /** Terrain height without rocks/logs/roots. */
  heightNoBumps(x, z) {
    const t = this.track;
    return t.carve(x, z, t.applyAreas(x, z, this.base(x, z)));
  }

  /** Exact surface height at (x,z) — the meshes are built from this. */
  height(x, z) {
    const h0 = this.heightNoBumps(x, z);
    let h = h0;
    const cs = 4;
    const list = this._bumpGrid.get(Math.floor(x / cs) * 73856093 ^ Math.floor(z / cs) * 19349663);
    if (list) {
      for (const b of list) {
        if (b.type === 'rock') {
          const d2 = (x - b.x) ** 2 + (z - b.z) ** 2;
          // rocks on the riding line have rounded (parabolic) flanks, the others are domes
          if (d2 < b.R * b.R) h = Math.max(h, b.base + b.H * (b.round ? 1 - d2 / (b.R * b.R) : Math.sqrt(1 - d2 / (b.R * b.R))));
        } else {
          const dd = segDist(x, z, b.x0, b.z0, b.x1, b.z1);
          if (dd < b.rad) h = Math.max(h, b.base + b.rad + Math.sqrt(b.rad * b.rad - dd * dd));
          // logs across the trail: packed-dirt ramps both sides (PLAN §5.3, ≤ ~27° faces) — a wheel
          // rolls up the log instead of being stopped by a near-vertical cylinder flank
          if (b.ramp && dd < b.ramp) { const u = dd / b.ramp; h = Math.max(h, h0 + b.top * (1 - u * u * (3 - 2 * u))); }
        }
      }
    }
    return h;
  }

  heightAt(x, z) { return this.height(x, z); }

  normal(x, z, out = new THREE.Vector3()) {
    const e = 0.5;
    return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize();
  }

  normalAt(x, z, out) { return this.normal(x, z, out); }

  /** Surface type for friction, dust & sound: 'dirt'|'grass'|'gravel'|'rock'|'mud'|'water'. */
  surface(x, z) {
    const s = this.track.surfaceAt(x, z);
    if (s) return s;
    return this._offTrackSurface(x, z);
  }

  surfaceAt(x, z) { return this.surface(x, z); }

  _offTrackSurface(x, z) {
    const e = 1.2;
    const gx = this.base(x + e, z) - this.base(x - e, z);
    const gz = this.base(x, z + e) - this.base(x, z - e);
    if (Math.hypot(gx, gz) / (2 * e) > 0.72) return 'rock';
    if (this._patch(x, z) > 0.5) return 'dirt';
    return 'grass';
  }

  /** bare-dirt patch weight in meadows */
  _patch(x, z) { return smoothstep(0.34, 0.56, fbm(this.noise2, x / 38, z / 38, 2)); }

  /** Tree trunk / boulder / bale collision (legacy boolean query). Returns false or the kind. */
  collide(x, z, r = 0.4) { return this.propReg.first(x, z, r); }

  /** Every prop overlapping the circle (x, z, r): PropHit[] (props.js). `out` is reused. */
  queryProps(x, z, r, out = []) { return this.propReg.query(x, z, r, out); }

  /** All prop records (read-only). */
  props() { return this.propReg.list; }

  /** A breakable prop (tape, cones, bales) was hit: it stops colliding (a bale tumbles away, put back later). */
  breakProp(id, info = null) { return this.propReg.break(id, info); }

  /**
   * Register a collidable prop. `o` overrides shape/size/flags (props.js KIND_DEFAULTS):
   * capsule {ax, az, bx, bz, r}, box {hx, hz, yaw}, height, soft, restitution…
   */
  _addObstacle(x, z, r, kind, o = {}) {
    const base = o.base ?? this.heightNoBumps(o.ax != null ? (o.ax + o.bx) / 2 : x, o.az != null ? (o.az + o.bz) / 2 : z);
    const id = this.propReg.add({ kind, x, z, r, base, ...o });
    const p = this.propReg.list[id];
    const ob = { x: p.x, z: p.z, r: p.shape === 'box' ? Math.max(p.hx, p.hz) : p.shape === 'capsule' ? p.bound : p.r, kind: p.kind, id, shape: p.shape, soft: p.soft };
    this.obstacles.push(ob);
    return id;
  }

  /**
   * Swept sphere from → to: free fraction 0..1 against the terrain (more than 0.15 m under the
   * ground), the props (trunks, rocks, posts… with their height) and the tree crowns.
   */
  sphereCast(from, to, radius = 0.3) {
    let f = this.propReg.segment(from, to, radius);
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const L = Math.hypot(dx, dz);
    if (L < 1e-5) return f;
    // tree crowns: vertical cylinders (0.55 × crown radius) from 2 m above the ground — skipped while the
    // camera view cut is on (the foliage between lens and rider dissolves instead: no in/out pumping)
    const g = this.viewCut ? null : this._treeGrid;
    if (g) {
      const ux = dx / L, uz = dz / L, cs = 12;
      const x0 = Math.floor(Math.min(from.x, to.x) / cs) - 1, x1 = Math.floor(Math.max(from.x, to.x) / cs) + 1;
      const z0 = Math.floor(Math.min(from.z, to.z) / cs) - 1, z1 = Math.floor(Math.max(from.z, to.z) / cs) + 1;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
        const list = g.get(i * 73856093 ^ j * 19349663);
        if (!list) continue;
        for (const tr of list) {
          const R = tr.r * 0.55 + radius;
          const ox = tr.x - from.x, oz = tr.z - from.z;
          const b = ox * ux + oz * uz;
          if (b < -R || b > L + R) continue;
          const c2 = ox * ox + oz * oz - b * b;
          if (c2 > R * R) continue;
          const t = Math.max(0, (b - Math.sqrt(R * R - c2)) / L);
          if (t >= f) continue;
          const y = from.y + dy * t, gy = this.heightNoBumps(from.x + dx * t, from.z + dz * t);
          if (y + radius < gy + 2) continue; // under the crown
          f = t;
        }
      }
    }
    // terrain
    const n = Math.max(2, Math.ceil(L / 0.5));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      if (t >= f) break;
      if (from.y + dy * t < this.heightNoBumps(from.x + dx * t, from.z + dz * t) - 0.15) { f = (k - 1) / n; break; }
    }
    return Math.max(0, Math.min(1, f));
  }

  /**
   * Where (x, z) is relative to the trail: public arc length s (0 at the gate), signed lateral offset d
   * (+ = right of the direction of travel), local half-width, centre-line heading, section id and
   * onTrack (|d| < half-width + 0.5 m on the loop or on the hill-climb path).
   */
  trackFrame(x, z, out = {}) {
    const T = this.track, t = this.trail;
    let q = t.nearest(x, z, this._tf);
    const s = q ? q.s : t.nearestGlobal(x, z).s;
    const p = t.sample(s, this._tfs || (this._tfs = {}));
    const d = (x - p.x) * Math.sin(p.heading) + (z - p.z) * Math.cos(p.heading);
    const hw = t.at(T.hw, s);
    out.s = T.pubS(s); out.d = d; out.halfWidth = hw; out.heading = p.heading;
    out.section = T.sections[T.secIdx[t._idx(Math.round(s / t.step))]]?.id || null;
    out.onTrack = Math.abs(d) < hw + 0.5;
    out.path = 'loop';
    if (!out.onTrack) {
      const hq = T.hill.nearest(x, z, this._tfh);
      if (hq && Math.abs(hq.d) < T.hillHW + 0.5 && hq.s > 1) {
        const hp = T.hill.sample(hq.s);
        out.s = hq.s; out.d = hq.d; out.halfWidth = T.hillHW; out.heading = hp.heading; out.section = 'hill'; out.onTrack = true; out.path = 'hill';
      }
    }
    return out;
  }

  /**
   * Respawn pose near (x, z): on the trail centre line `back` metres behind (against the direction
   * of travel: the loop direction, or the reverse when `heading` points the other way), facing the
   * direction of travel, moved further back until no hard prop is within `minClear` metres.
   * Uses the hill-climb path when that is the closer one.
   */
  respawnPose(x, z, { heading = null, back = 8, minClear = 1.5 } = {}) {
    const T = this.track;
    let path = this.trail, s, hillHit = false;
    const q = this.trail.nearest(x, z, {});
    const g = q ? null : this.trail.nearestGlobal(x, z);
    const loopDist = q ? q.dist : g.dist;
    s = q ? q.s : g.s;
    const hq = T.hill.nearest(x, z, {});
    if (hq && hq.dist < loopDist && hq.s > 6) { path = T.hill; s = hq.s; hillHit = true; }
    let dir = 1;
    if (heading != null) {
      const ph = path.sample(s).heading;
      if (Math.cos(heading - ph) < -0.2) dir = -1;
    }
    const hits = [];
    let p = null;
    let ss = path.wrapS(s - dir * back);
    for (let k = 0; k < 12; k++) {
      p = path.sample(ss);
      const clear = !this.propReg.query(p.x, p.z, minClear, hits).some((h) => !h.soft);
      if (clear) break;
      ss = path.wrapS(ss - dir * 2);
    }
    const hd = p.heading + (dir < 0 ? Math.PI : 0);
    return { x: p.x, y: this.height(p.x, p.z), z: p.z, heading: Math.atan2(Math.sin(hd), Math.cos(hd)), s: hillHit ? ss : T.pubS(ss), path: hillHit ? 'hill' : 'loop' };
  }

  /** Water depth at (x, z) (m, 0 when dry). */
  waterDepth(x, z) {
    const lvl = this.track.waterLevelAt(x, z);
    if (lvl == null) return 0;
    return Math.max(0, lvl - this.heightNoBumps(x, z));
  }

  /** Acoustic zone for the engine sound (Phase 4: cutting / culvert on Valley Road). */
  acousticZone(x, z) { void x; void z; return ACOUSTIC_OPEN; }

  /** Spawn pose on the loop at internal arc length s (legacy; game code uses track.start). */
  spawn(s = null) {
    if (s == null) s = this.track.intS(this.track.start.s);
    const p = this.trail.sample(s);
    return { x: p.x, z: p.z, y: this.height(p.x, p.z), heading: p.heading, s };
  }

  // ───────────────────────── bumps (rocks / logs / roots in the height function) ─────────────────────────
  _genBumps() {
    const t = this.trail, T = this.track, rng = mulberry32(this.seed * 97 + 11);
    const sideOf = (s, d) => { const p = t.sample(s); return [p.x + Math.sin(p.heading) * d, p.z + Math.cos(p.heading) * d, p.heading]; };
    // rocky climb: embedded rocks, denser on the edges
    const rg = this.features.find((f) => f.type === 'rockgarden');
    if (rg) {
      for (let k = 0; k < 90; k++) {
        const s = rg.s0 + 2 + rng() * (rg.len - 4);
        const hw = t.at(T.hw, s);
        const edge = rng() < 0.45;
        const d = edge ? (rng() < 0.5 ? -1 : 1) * (hw - 0.5 + rng() * 1.4) : (rng() * 2 - 1) * (hw - 0.3);
        const [x, z] = sideOf(s, d);
        const R = edge ? 0.25 + rng() * 0.45 : 0.14 + rng() * 0.26;
        let H = R * (edge ? 0.45 + rng() * 0.3 : 0.3 + rng() * 0.25);
        // on the ridable width: ≤ 0.2 m above the dirt with rounded flanks (PLAN §5.3)
        const onLine = Math.abs(d) - R * 0.5 < hw;
        if (onLine) H = Math.min(H, 0.26);
        this.bumps.push({ type: 'rock', x, z, R, H, base: 0, round: onLine });
      }
    }
    // hill climb: rocks in the upper half
    {
      const h = T.hill;
      for (let k = 0; k < 40; k++) {
        const s = h.length * (0.5 + rng() * 0.45);
        const p = h.sample(s), d = (rng() * 2 - 1) * (T.hillHW + 0.4);
        const R = 0.15 + rng() * 0.28;
        this.bumps.push({ type: 'rock', x: p.x + Math.sin(p.heading) * d, z: p.z + Math.cos(p.heading) * d, R, H: R * (0.3 + rng() * 0.3), base: 0 });
      }
    }
    // forest: two logs across the trail (autopilot lofts the front at +3 / +11 m) and roots
    const lg = this.features.find((f) => f.type === 'logs');
    if (lg) {
      for (const off of [3, 11]) {
        const p = t.sample(lg.s0 + off);
        const ang = p.heading + (rng() - 0.5) * 0.3;
        const half = t.at(T.hw, lg.s0) + 1.6;
        const rx = Math.sin(ang), rz = Math.cos(ang);
        this.bumps.push({ type: 'log', x0: p.x - rx * half, z0: p.z - rz * half, x1: p.x + rx * half, z1: p.z + rz * half, rad: 0.11 + rng() * 0.03, base: 0, cx: p.x, cz: p.z, kind: 'log' });
      }
    }
    const fs = T.sections.find((S) => S.id === 'forest');
    if (fs) {
      for (let s = fs.s0 + 12; s < fs.s1 - 8; s += 9 + rng() * 10) {
        if (lg && s > lg.s0 - 4 && s < lg.s0 + lg.len + 4) continue;
        const p = t.sample(s);
        const ang = p.heading + 0.5 + (rng() - 0.5) * 0.9;
        const half = 1.6 + rng() * 1.6;
        const off = (rng() - 0.5) * 1.6;
        const cx = p.x + Math.sin(p.heading) * off, cz = p.z + Math.cos(p.heading) * off;
        const rx = Math.sin(ang), rz = Math.cos(ang);
        this.bumps.push({ type: 'log', x0: cx - rx * half, z0: cz - rz * half, x1: cx + rx * half, z1: cz + rz * half, rad: 0.035 + rng() * 0.025, base: 0, cx, cz, kind: 'root' });
      }
    }
    // bases (terrain height at centre)
    for (const b of this.bumps) {
      if (b.type === 'rock') b.base = this.heightNoBumps(b.x, b.z) - b.H * 0.25;
      else {
        b.base = this.heightNoBumps(b.cx, b.cz) - b.rad * (b.kind === 'root' ? 1.1 : 0.35);
        if (b.kind === 'log') { b.top = b.base + 2 * b.rad - this.heightNoBumps(b.cx, b.cz); b.ramp = b.rad + 0.5; }
      }
    }
    const cs = 4;
    this._bumpGrid = new Map();
    for (const b of this.bumps) {
      const r = b.type === 'rock' ? b.R : b.ramp || b.rad;
      const xs = b.type === 'rock' ? [b.x - r, b.x + r] : [Math.min(b.x0, b.x1) - r, Math.max(b.x0, b.x1) + r];
      const zs = b.type === 'rock' ? [b.z - r, b.z + r] : [Math.min(b.z0, b.z1) - r, Math.max(b.z0, b.z1) + r];
      for (let cz = Math.floor(zs[0] / cs); cz <= Math.floor(zs[1] / cs); cz++)
        for (let cx = Math.floor(xs[0] / cs); cx <= Math.floor(xs[1] / cs); cx++) {
          const k = cx * 73856093 ^ cz * 19349663;
          if (!this._bumpGrid.has(k)) this._bumpGrid.set(k, []);
          this._bumpGrid.get(k).push(b);
        }
    }
  }

  // ───────────────────────── ground shading attributes ─────────────────────────
  /**
   * Vertex tint (linear rgb, AO applied) and splat weights (dirt, gravel, rock, mud; grass = rest).
   * @param {number} ao 0..1
   */
  _groundAttrs(x, z, h, ny, ao, col, spl, ci, si) {
    const T = this.track, t = this.trail;
    const n2 = this.noise2;
    const v = fbm(n2, x / 23, z / 23, 2);
    // macro tint for grass: dry/lush
    const dry = smoothstep(0.05, 0.6, fbm(this.noise, x / 170 + 4, z / 170, 2));
    let r = lerp(0.95, 1.12, dry) + 0.08 * v, g = lerp(1.02, 0.98, dry) + 0.06 * v, b = lerp(0.9, 0.82, dry);
    let dW = this._patch(x, z) * 0.85, gW = 0, rW = 0, mW = 0;
    // steep slopes / mountains → rock, snow tint
    const rock = clamp(smoothstep(0.86, 0.7, ny) + smoothstep(200, 400, h) * 0.75, 0, 1);
    rW = Math.max(rW, rock);
    const snow = smoothstep(430, 560, h + 40 * v) * smoothstep(0.55, 0.8, ny);
    if (snow > 0) { r = lerp(r, 2.1, snow); g = lerp(g, 2.15, snow); b = lerp(b, 2.3, snow); }
    // jump park & paddock
    const R = T.parkRect;
    if (x > R.x0 - 10 && x < R.x1 + 10 && z > R.z0 - 10 && z < R.z1 + 10) {
      const inside = Math.min(x - R.x0, R.x1 - x, z - R.z0, R.z1 - z) + 7 * fbm(this.noise, x / 9, z / 9, 2);
      const w = smoothstep(-4, 5 + 3 * v, inside);
      dW = Math.max(dW, w);
      // packed lines on the pads
      if (w > 0.5 && T.padHeight(x, z) > 0.05) { r *= 1.06; g *= 1.04; }
    }
    const Pd = T.paddockRect;
    if (x > Pd.x0 - 10 && x < Pd.x1 + 10 && z > Pd.z0 - 10 && z < Pd.z1 + 10) {
      const inside = Math.min(x - Pd.x0, Pd.x1 - x, z - Pd.z0, Pd.z1 - z) + 3.5 * fbm(this.noise, x / 7, z / 7, 2);
      gW = Math.max(gW, smoothstep(-3, 3 + 2 * v, inside) * 0.9);
      dW = Math.max(dW, smoothstep(-6, 0, inside) * (1 - smoothstep(0, 4, inside)) * 0.5); // worn dirt rim
    }
    // creek banks & bed
    const cq = T.creek.nearest(x, z, this._cq || (this._cq = {}));
    if (cq) {
      const lvl = T.creek.at(T.creekLevel, cq.s);
      const ad = Math.abs(cq.d);
      const wet = smoothstep(T.creekHW + 3.5, T.creekHW + 0.5, ad) * smoothstep(0, 12, cq.s);
      mW = Math.max(mW, wet * 0.85);
      const under = smoothstep(lvl + 0.15, lvl - 0.35, h) * smoothstep(T.creekHW + 6, T.creekHW + 2, ad);
      if (under > 0) {
        gW = Math.max(gW, 0.6 * under); mW = Math.max(mW * (1 - 0.5 * under), 0.4 * under);
        const k = 1 - 0.28 * under; r *= k; g *= k; b *= k;
      }
    }
    // hill-climb path
    const hq = T.hill.nearest(x, z, this._hq || (this._hq = {}));
    if (hq) {
      const ad = Math.abs(hq.d);
      const w = 1 - smoothstep(T.hillHW - 0.3, T.hillHW + 1.4 + 0.6 * v, ad);
      if (w > 0) {
        const upper = smoothstep(0.45, 0.6, hq.s / T.hill.length);
        dW = Math.max(dW, w * (1 - upper * 0.6));
        rW = Math.max(rW, w * upper * 0.8);
        const rut = Math.exp(-(((ad - 0.42) / 0.2) ** 2));
        r *= 1 - 0.12 * rut * w; g *= 1 - 0.12 * rut * w; b *= 1 - 0.1 * rut * w;
      }
    }
    // the loop
    const tq = t.nearest(x, z, this._tq || (this._tq = {}));
    if (tq) {
      const ad = Math.abs(tq.d);
      const hw = t.at(T.hw, tq.s);
      const sh = t.at(T.shoulder, tq.s);
      const v2 = this.noise(x / 3.1, z / 3.1);
      const w = 1 - smoothstep(hw - 0.4, hw + 1.3 + 0.9 * v2, ad);
      const flag = T.flags[t._idx(Math.round(tq.s / t.step))];
      // cut/fill banks next to the trail: bare earth on steep shoulders
      const bankW = (1 - smoothstep(hw + 1, hw + sh, ad)) * smoothstep(0.93, 0.8, ny);
      dW = Math.max(dW, bankW * 0.9);
      if (w > 0) {
        if (flag === F_GRAVEL) { gW = Math.max(gW, w); dW *= 1 - w; }
        else if (flag === F_ROCK) { rW = Math.max(rW, w * 0.75); dW = Math.max(dW, w * 0.55); }
        else if (flag === F_MUD || flag === F_WATER) { mW = Math.max(mW, w); dW = Math.max(dW, w * 0.5); }
        else dW = Math.max(dW, w);
        // packed racing line lighter, worn tyre ruts darker, loose edges darker
        const rut = Math.exp(-(((ad - 0.42) / 0.2) ** 2));
        const edge = smoothstep(hw - 1.2, hw + 0.6, ad);
        const k = 1 - (0.2 * rut + 0.1 * edge) * w + 0.06 * (1 - ad / hw) * w;
        r *= k; g *= k; b *= k * 0.98;
        // readability (GAME-DESIGN §7.2): jump lips packed lighter, landings marked darker
        const fs = (t.at(T.feat, tq.s + 0.6) - t.at(T.feat, tq.s - 0.6)) / 1.2;
        if (fs > 0.08) { const L = 1 + 0.2 * smoothstep(0.08, 0.45, fs) * w; r *= L; g *= L; b *= L * 0.97; }
        else if (fs < -0.08) { const D = 1 - 0.2 * smoothstep(0.08, 0.4, -fs) * w; r *= D; g *= D; b *= D; }
        // braking bumps / roost darkening before corners
        const kap = Math.abs(t.at(t.kappa, tq.s + 12));
        const brk = smoothstep(1 / 60, 1 / 25, kap) * w * 0.1 * (0.5 + 0.5 * Math.sin(tq.s * 2.2));
        r *= 1 - brk; g *= 1 - brk; b *= 1 - brk;
      }
    }
    // normalise splat (dirt, gravel, rock, mud) so the sum ≤ 1
    let sum = dW + gW + rW + mW;
    if (sum > 1) { dW /= sum; gW /= sum; rW /= sum; mW /= sum; }
    const a = ao;
    col[ci] = r * a; col[ci + 1] = g * a; col[ci + 2] = b * a;
    spl[si] = dW; spl[si + 1] = gW; spl[si + 2] = rW; spl[si + 3] = mW;
  }

  /** Canopy shade (0..1) from nearby trees — darkens ground under crowns. */
  _treeShade(x, z) {
    const g = this._treeGrid;
    if (!g) return 0;
    const cs = 12, cx = Math.floor(x / cs), cz = Math.floor(z / cs);
    let sh = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const list = g.get((cx + i) * 73856093 ^ (cz + j) * 19349663);
      if (!list) continue;
      for (const tr of list) {
        const d2 = (x - tr.x) ** 2 + (z - tr.z) ** 2;
        const R = tr.r * 1.25;
        if (d2 < R * R) sh = Math.max(sh, (1 - d2 / (R * R)) * 0.75);
      }
    }
    return sh;
  }

  // ───────────────────────── materials ─────────────────────────
  _groundMaterial(polygonOffset = 0, hole = null) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.5 });
    if (polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -polygonOffset; m.polygonOffsetUnits = -polygonOffset * 2; }
    const T = this.groundTex;
    const uniforms = { tGrass: { value: T.grass }, tDirt: { value: T.dirt }, tGravel: { value: T.gravel }, tRock: { value: T.rock }, uBump: { value: 1.6 } };
    if (hole) { uniforms.tHole = { value: hole.tex }; uniforms.uHoleBox = { value: new THREE.Vector4(hole.x0, hole.z0, 1 / hole.w, 1 / hole.h) }; }
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat;\nvarying vec3 vWPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          ${hole ? '#define THG_HOLE\n uniform sampler2D tHole; uniform vec4 uHoleBox;' : ''}
          uniform sampler2D tGrass, tDirt, tGravel, tRock; uniform float uBump;
          varying vec4 vSplat; varying vec3 vWPos;
          vec4 thgLayer(sampler2D t, vec2 p) {
            vec4 b = texture2D(t, p * 0.071 + vec2(0.37, 0.71));
            vec4 c = texture2D(t, p * 0.0123 + vec2(0.13, 0.29));
            // anti-tiling: blend two rotated / offset detail samples with a low-frequency mask
            vec2 pr = mat2(0.8, -0.6, 0.6, 0.8) * p;
            vec4 a0 = texture2D(t, p * 0.42), a1 = texture2D(t, pr * 0.37 + vec2(0.53, 0.19));
            vec4 a = mix(a0, a1, smoothstep(0.4, 0.6, b.a * 0.7 + c.a * 0.7 - 0.2));
            vec3 col = a.rgb * mix(vec3(1.0), b.rgb * 1.9, 0.38) * mix(1.0, dot(c.rgb, vec3(0.33)) * 2.3, 0.3);
            return vec4(col, mix(a.a, b.a, 0.35));
          }
          vec3 thgPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
            vec3 vSigmaX = normalize(dFdx(surf_pos.xyz));
            vec3 vSigmaY = normalize(dFdy(surf_pos.xyz));
            vec3 R1 = cross(vSigmaY, surf_norm);
            vec3 R2 = cross(surf_norm, vSigmaX);
            float fDet = dot(vSigmaX, R1) * faceDirection;
            vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
            return normalize(abs(fDet) * surf_norm - vGrad);
          }`)
        .replace('#include <map_fragment>', `
          vec2 wp = vWPos.xz;
          #ifdef THG_HOLE
          // the trail / creek / park ribbons draw the ground here: cut the coarse terrain away
          // so its 6 m triangles can never poke through berms, cut banks or ruts
          { vec2 hu = (wp - uHoleBox.xy) * uHoleBox.zw;
            if (hu.x > 0.0 && hu.y > 0.0 && hu.x < 1.0 && hu.y < 1.0 && texture2D(tHole, hu).r > 0.5) discard; }
          #endif
          vec4 lG = thgLayer(tGrass, wp), lD = thgLayer(tDirt, wp), lV = thgLayer(tGravel, wp * 1.3), lR = thgLayer(tRock, wp * 0.5);
          vec4 sp = clamp(vSplat, 0.0, 1.0);
          float wG = max(0.0, 1.0 - sp.x - sp.y - sp.z - sp.w);
          float hG = lG.a * 0.8 + wG, hD = lD.a * 0.8 + sp.x, hV = lV.a * 0.8 + sp.y, hR = lR.a * 0.8 + sp.z, hM = lD.a * 0.3 + sp.w;
          float mx = max(max(max(hG, hD), max(hV, hR)), hM) - 0.22;
          float bG = max(hG - mx, 0.0), bD = max(hD - mx, 0.0), bV = max(hV - mx, 0.0), bR = max(hR - mx, 0.0), bM = max(hM - mx, 0.0);
          float bs = bG + bD + bV + bR + bM + 1e-4;
          vec3 mudCol = lD.rgb * vec3(0.5, 0.45, 0.4);
          vec3 albedo = (lG.rgb * bG + lD.rgb * bD + lV.rgb * bV + lR.rgb * bR + mudCol * bM) / bs;
          float splatH = (lG.a * bG * 0.5 + lD.a * bD * 0.8 + lV.a * bV * 1.1 + lR.a * bR * 1.4 + lD.a * bM * 0.25) / bs;
          float splatWet = bM / bs;
          diffuseColor.rgb *= albedo * 1.18;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness, 0.62, splatWet);
          roughnessFactor = mix(roughnessFactor, 0.82, bR / bs * 0.6);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            float fadeB = 1.0 - smoothstep(18.0, 60.0, length(vViewPosition));
            vec2 dH = vec2(dFdx(splatH), dFdy(splatH)) * uBump * fadeB;
            normal = thgPerturb(-vViewPosition, normal, dH, faceDirection);
          }`);
    };
    m.customProgramCacheKey = () => `thg-ground-splat-v5${hole ? '-hole' : ''}`;
    return m;
  }

  // ───────────────────────── build ─────────────────────────
  /**
   * Build all render objects. Needs the renderer for the PMREM environment.
   * @param {THREE.WebGLRenderer} [renderer]
   */
  build(renderer) {
    const t0 = performance.now();
    const T = {};
    const mark = (k) => { T[k] = Math.round(performance.now() - t0); };
    this.groundTex = makeGroundTextures(this.seed);
    this.foliageTex = makeFoliageAtlas(this.seed);
    this.misc = makeMiscTextures(this.seed);
    mark('textures');
    this._placeTrees();
    mark('treePlacement');
    this._buildTerrain();
    mark('terrain');
    this._buildRibbons();
    this._buildPark();
    mark('ribbons');
    this._buildWater();
    this._buildRocksAndLogs();
    mark('rocks');
    this._buildTrees();
    mark('trees');
    this._buildGrass();
    mark('grass');
    this._buildFurniture();
    this._buildPaddock();
    mark('furniture');
    this._buildSkyAndLights(renderer);
    this._buildTrackCams();
    mark('sky');
    this.buildMs = performance.now() - t0;
    this.buildTimes = T;
    return this.group;
  }

  // ───────────────────────── terrain mesh ─────────────────────────
  _buildTerrain() {
    const coords = [];
    const inner = this.quality === 'low' ? 10 : 6;
    for (let x = -INNER; x <= INNER + 1e-6; x += inner) coords.push(x);
    let x = INNER, step = inner;
    const outer = [];
    while (x < OUTER) { step *= x < 2600 ? 1.045 : 1.14; x += step; outer.push(Math.min(x, OUTER)); }
    const axis = [...outer.slice().reverse().map((v) => -v), ...coords, ...outer];
    const n = axis.length;
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), spl = new Float32Array(n * n * 4), uv = new Float32Array(n * n * 2);
    const hArr = new Float32Array(n * n);
    const tq = {};
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const X = axis[i], Z = axis[j];
      const k = j * n + i;
      // exact height: the ribbons / park patch cover the terrain through the hole mask
      // (no more lowering → no sagging creases along the ribbon edges)
      let h = this.height(X, Z);
      // far under the ribbon cores a small drop keeps them safe even with the mask off
      const q = this.trail.nearest(X, Z, tq);
      if (q && Math.abs(q.d) < RIBBON_HALF - inner * 1.5) h -= 0.3;
      hArr[k] = h;
      pos[k * 3] = X; pos[k * 3 + 1] = h; pos[k * 3 + 2] = Z;
      uv[k * 2] = X / 2.6; uv[k * 2 + 1] = Z / 2.6;
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6);
    let p = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b;
      idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal.array;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      // vertex AO: concavity vs. the ring two cells out + canopy shade
      const i0 = Math.max(0, i - 2), i1 = Math.min(n - 1, i + 2), j0 = Math.max(0, j - 2), j1 = Math.min(n - 1, j + 2);
      const avg = (hArr[j * n + i0] + hArr[j * n + i1] + hArr[j0 * n + i] + hArr[j1 * n + i]) / 4;
      const span = Math.max(1, (axis[i1] - axis[i0] + axis[j1] - axis[j0]) / 4);
      const conc = (avg - hArr[k]) / span;
      let ao = 1 - clamp(conc * 1.6, 0, 0.35) + clamp(-conc * 0.6, 0, 0.08);
      ao *= 1 - this._treeShade(pos[k * 3], pos[k * 3 + 2]);
      this._groundAttrs(pos[k * 3], pos[k * 3 + 2], hArr[k], nrm[k * 3 + 1], ao, col, spl, k * 3, k * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('splat', new THREE.BufferAttribute(spl, 4));
    this.holeMask = this._buildHoleMask();
    const mesh = new THREE.Mesh(geo, this._groundMaterial(0, this.holeMask));
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    this.group.add(mesh);
    this.terrain = mesh;
  }

  /**
   * Coverage mask (R8, ~0.5 m/texel) of everything the high-res ground ribbons / park patch draw.
   * Texels are stamped well inside each ribbon (edge margin), so the terrain shader can discard
   * its own coarse triangles there without ever opening a hole.
   */
  _buildHoleMask() {
    const T = this.track, t = this.trail, R = T.parkRect;
    const paths = [[t, RIBBON_HALF], [T.hill, 7.5], [T.creek, T.creekHW + 6]];
    let x0 = R.x0, x1 = R.x1, z0 = R.z0, z1 = R.z1;
    for (const [p, half] of paths) for (let i = 0; i < p.N; i++) {
      x0 = Math.min(x0, p.x[i] - half); x1 = Math.max(x1, p.x[i] + half);
      z0 = Math.min(z0, p.z[i] - half); z1 = Math.max(z1, p.z[i] + half);
    }
    x0 -= 4; z0 -= 4; x1 += 4; z1 += 4;
    const S = 2048;
    const w = x1 - x0, h = z1 - z0;
    const data = new Uint8Array(S * S);
    const sx = S / w, sz = S / h;
    const mark = (x, z) => {
      const i = Math.floor((x - x0) * sx), j = Math.floor((z - z0) * sz);
      if (i >= 0 && j >= 0 && i < S && j < S) data[j * S + i] = 255;
    };
    const res = Math.min(w, h) / S;
    const stamp = (p, half, margin, s0, s1, skip) => {
      const inner = half - margin;
      const smp = {};
      for (let s = s0; s <= s1; s += res * 0.7) {
        p.sample(s, smp);
        const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading);
        for (let d = -inner; d <= inner; d += res * 0.7) {
          const x = smp.x + rx * d, z = smp.z + rz * d;
          if (skip && skip(x, z)) continue;
          mark(x, z);
        }
      }
    };
    const q = {};
    // the loop: switchback vertices that belong to another branch are dropped from its ribbon,
    // so only stamp points whose nearest branch is the one being stamped
    const own = (s) => (x, z) => { const n = t.nearest(x, z, q); if (!n) return true; let ds = Math.abs(n.s - s.v); ds = Math.min(ds, t.length - ds); return ds > 14; };
    {
      const inner = RIBBON_HALF - 1.6, smp = {}, cur = { v: 0 }, sk = own(cur);
      for (let s = 0; s < t.length; s += res * 0.7) {
        t.sample(s, smp); cur.v = s;
        const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading);
        for (let d = -inner; d <= inner; d += res * 0.7) {
          const x = smp.x + rx * d, z = smp.z + rz * d;
          if (Math.abs(d) >= 4 && sk(x, z)) continue;
          mark(x, z);
        }
      }
    }
    stamp(T.hill, 7.5, 1.6, 0, T.hill.length, null);
    stamp(T.creek, T.creekHW + 6, 1.8, 2, T.creek.length - 2, (x, z) => { const n = t.nearest(x, z, q); return !!n && Math.abs(n.d) < RIBBON_HALF; });
    for (let z = R.z0 + 1; z <= R.z1 - 1; z += res * 0.7) for (let x = R.x0 + 1; x <= R.x1 - 1; x += res * 0.7) mark(x, z);
    // erode by one texel (bilinear filtering + safety)
    const out = new Uint8Array(S * S);
    for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
      const k = j * S + i;
      out[k] = data[k] && data[k - 1] && data[k + 1] && data[k - S] && data[k + S] ? 255 : 0;
    }
    const tex = new THREE.DataTexture(out, S, S, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false; tex.needsUpdate = true;
    return { tex, x0, z0, w, h };
  }

  /** Copy vertex normals of a grid's border (skirt) rows/columns from their inner neighbours. */
  static _fixEdgeNormals(nrm, rows, cols, { rowsToo = false } = {}) {
    const cp = (dst, src) => { nrm[dst * 3] = nrm[src * 3]; nrm[dst * 3 + 1] = nrm[src * 3 + 1]; nrm[dst * 3 + 2] = nrm[src * 3 + 2]; };
    for (let r = 0; r < rows; r++) {
      const b = r * cols;
      if (cols > 4) { cp(b + 1, b + 2); cp(b, b + 2); cp(b + cols - 2, b + cols - 3); cp(b + cols - 1, b + cols - 3); }
    }
    if (rowsToo && rows > 4) for (let c = 0; c < cols; c++) {
      cp(c + cols, c + 2 * cols); cp(c, c + 2 * cols);
      cp((rows - 2) * cols + c, (rows - 3) * cols + c); cp((rows - 1) * cols + c, (rows - 3) * cols + c);
    }
  }

  /** High-res ground ribbon along a path (built from the exact height function). */
  _ribbon(path, half, cols, stepAlong, polyOffset, name, { s0 = 0, s1 = null, aoFn = null, skip = null } = {}) {
    const total = s1 == null ? path.length : s1 - s0;
    const N = Math.floor(total / stepAlong) + (path.closed && s1 == null ? 0 : 1);
    const offs = [];
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1;
      offs.push(Math.sign(u) * Math.pow(Math.abs(u), 1.3) * half);
    }
    const C = offs.length + 2; // + skirts
    const closed = path.closed && s1 == null;
    const rows = closed ? N + 1 : N;
    const pos = new Float32Array(rows * C * 3), col = new Float32Array(rows * C * 3), spl = new Float32Array(rows * C * 4), uv = new Float32Array(rows * C * 2);
    const smp = {};
    const hs = new Float32Array(rows * C);
    for (let r = 0; r < rows; r++) {
      const s = closed && r === N ? 0 : Math.min(s0 + total, s0 + r * stepAlong);
      path.sample(s, smp);
      const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading);
      for (let c = 0; c < C; c++) {
        const d = offs[clamp(c - 1, 0, offs.length - 1)];
        const X = smp.x + rx * d, Z = smp.z + rz * d;
        let h = this.height(X, Z) + 0.015;
        if (c === 0 || c === C - 1) h -= 0.5;
        const k = r * C + c;
        pos[k * 3] = X; pos[k * 3 + 1] = h; pos[k * 3 + 2] = Z;
        uv[k * 2] = X / 2.6; uv[k * 2 + 1] = Z / 2.6;
        hs[k] = h;
      }
    }
    // vertices that are closer to another part of the same path (switchbacks) are not ours:
    // drop their triangles so overlapping ribbons don't z-fight
    const own = new Uint8Array(rows * C).fill(1);
    if (path.grid) {
      const q = {};
      for (let r = 0; r < rows; r++) {
        const sr = closed && r === N ? 0 : Math.min(s0 + total, s0 + r * stepAlong);
        for (let c = 1; c < C - 1; c++) {
          if (Math.abs(offs[c - 1]) < 4) continue; // the core of the ribbon is always ours
          const k = r * C + c;
          const nq = path.nearest(pos[k * 3], pos[k * 3 + 2], q);
          if (!nq) continue;
          let ds = Math.abs(nq.s - sr);
          if (path.closed) ds = Math.min(ds, path.length - ds);
          if (ds > 14) own[k] = 0;
        }
        own[r * C] = own[r * C + 1]; own[r * C + C - 1] = own[r * C + C - 2];
      }
    }
    if (skip) for (let k = 0; k < rows * C; k++) if (skip(pos[k * 3], pos[k * 3 + 2])) own[k] = 0;
    const idx = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < C - 1; c++) {
      const a = r * C + c, b = a + 1, cc = a + C, d = cc + 1;
      if (own[a] && own[b] && own[cc]) idx.push(a, b, cc);
      if (own[b] && own[d] && own[cc]) idx.push(b, d, cc);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    let nrm = geo.attributes.normal.array;
    if (nrm[(Math.floor(rows / 2) * C + Math.floor(C / 2)) * 3 + 1] < 0) {
      const ix = geo.index.array;
      for (let i = 0; i < ix.length; i += 3) { const tmp = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = tmp; }
      geo.computeVertexNormals();
      nrm = geo.attributes.normal.array;
    }
    // the skirts are vertical: don't let them tilt the edge normals (dark/bright seam lines)
    World._fixEdgeNormals(nrm, rows, C);
    for (let r = 0; r < rows; r++) for (let c = 0; c < C; c++) {
      const k = r * C + c;
      // AO from the lateral profile: darker in dips (ruts, berm feet), lighter on crests
      const kl = r * C + Math.max(0, c - 2), kr = r * C + Math.min(C - 1, c + 2);
      const conc = ((hs[kl] + hs[kr]) / 2 - hs[k]);
      let ao = 1 - clamp(conc * 0.9, 0, 0.3) + clamp(-conc * 0.25, 0, 0.06);
      ao *= 1 - 0.85 * this._treeShade(pos[k * 3], pos[k * 3 + 2]);
      if (aoFn) ao *= aoFn(pos[k * 3], pos[k * 3 + 2]);
      this._groundAttrs(pos[k * 3], pos[k * 3 + 2], hs[k], nrm[k * 3 + 1], ao, col, spl, k * 3, k * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('splat', new THREE.BufferAttribute(spl, 4));
    const mesh = new THREE.Mesh(geo, this._groundMaterial(polyOffset));
    mesh.receiveShadow = true;
    mesh.name = name;
    return mesh;
  }

  _buildRibbons() {
    const low = this.quality === 'low';
    const T = this.track;
    this.trailMesh = this._ribbon(this.trail, RIBBON_HALF, low ? 14 : 24, low ? 1.0 : 0.6, 2, 'trail');
    this.hillMesh = this._ribbon(T.hill, 7.5, low ? 10 : 14, low ? 1.2 : 0.8, 1, 'hill-climb');
    this.creekMesh = this._ribbon(T.creek, T.creekHW + 6, low ? 10 : 16, low ? 1.4 : 0.9, 1, 'creek-bed', {
      s0: 1, s1: T.creek.length - 1,
      // the loop's own ribbon owns the ford: don't stack two ribbons there
      skip: (x, z) => { const q = this.trail.nearest(x, z, {}); return !!q && Math.abs(q.d) < RIBBON_HALF - 0.4; },
    });
    this.group.add(this.trailMesh, this.hillMesh, this.creekMesh);
  }

  /** High-res patch over the jump park. */
  _buildPark() {
    const R = this.track.parkRect, m = 4;
    const cell = this.quality === 'low' ? 1.2 : 0.7;
    const nx = Math.ceil((R.x1 - R.x0 + 2 * m) / cell) + 1, nz = Math.ceil((R.z1 - R.z0 + 2 * m) / cell) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), spl = new Float32Array(nx * nz * 4), uv = new Float32Array(nx * nz * 2);
    const hs = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const X = R.x0 - m + i * cell, Z = R.z0 - m + j * cell, k = j * nx + i;
      let h = this.height(X, Z) + 0.012;
      if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) h -= 0.5;
      pos[k * 3] = X; pos[k * 3 + 1] = h; pos[k * 3 + 2] = Z; hs[k] = h;
      uv[k * 2] = X / 2.6; uv[k * 2 + 1] = Z / 2.6;
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let p = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal.array;
    World._fixEdgeNormals(nrm, nz, nx, { rowsToo: true });
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const i0 = Math.max(0, i - 3), i1 = Math.min(nx - 1, i + 3), j0 = Math.max(0, j - 3), j1 = Math.min(nz - 1, j + 3);
      const conc = ((hs[j * nx + i0] + hs[j * nx + i1] + hs[j0 * nx + i] + hs[j1 * nx + i]) / 4 - hs[k]);
      const ao = 1 - clamp(conc * 0.3, 0, 0.2) + clamp(-conc * 0.1, 0, 0.05);
      this._groundAttrs(pos[k * 3], pos[k * 3 + 2], hs[k], nrm[k * 3 + 1], ao, col, spl, k * 3, k * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('splat', new THREE.BufferAttribute(spl, 4));
    const mesh = new THREE.Mesh(geo, this._groundMaterial(1));
    mesh.receiveShadow = true;
    mesh.name = 'jump-park';
    this.group.add(mesh);
    this.parkMesh = mesh;
  }

  // ───────────────────────── water ─────────────────────────
  _buildWater() {
    const T = this.track, c = T.creek;
    const nT = this.misc.waterN;
    nT.repeat.set(1, 1);
    const water = new THREE.MeshStandardMaterial({
      color: 0x3d4f45, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.84,
      normalMap: nT, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.35, depthWrite: false,
    });
    this.waterMat = water;
    // creek surface ribbon
    {
      const step = 1.5, half = T.creekHW + 2.2;
      const rows = Math.floor((c.length - 2) / step) + 1;
      const pos = [], uv = [], idx = [];
      const smp = {};
      for (let r = 0; r < rows; r++) {
        const s = 1 + r * step;
        c.sample(s, smp);
        const y = c.at(T.creekLevel, s);
        const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading);
        for (const d of [-half, 0, half]) {
          const X = smp.x + rx * d, Z = smp.z + rz * d;
          pos.push(X, y, Z); uv.push(X / 6, Z / 6);
        }
      }
      for (let r = 0; r < rows - 1; r++) for (let k = 0; k < 2; k++) {
        const a = r * 3 + k, b = a + 1, cc = a + 3, d = cc + 1;
        idx.push(a, cc, b, b, cc, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      if (geo.attributes.normal.getY(1) < 0) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const tmp = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = tmp; } geo.computeVertexNormals(); }
      const mesh = new THREE.Mesh(geo, water);
      mesh.name = 'creek-water';
      mesh.renderOrder = 3;
      this.group.add(mesh);
    }
    // puddles on the trail (mud bog)
    const pm = new THREE.MeshStandardMaterial({ color: 0x3b3124, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.88, normalMap: nT, normalScale: new THREE.Vector2(0.15, 0.15), envMapIntensity: 1.2, depthWrite: false });
    pm.polygonOffset = true; pm.polygonOffsetFactor = -4; pm.polygonOffsetUnits = -8;
    this.puddleMat = pm;
    pm.vertexColors = true; // rgba: shoreline fade
    pm.side = THREE.DoubleSide;
    for (const F of this.features) {
      if (!F.puddle || F.water) continue;
      // a grid over the puddle's ellipse; the water sits at one level that fills the low part of
      // the dip and fades out on the shore, so it never hangs in the air over a sloped / banked trail
      const mid = this.trail.sample(F.s0 + F.len / 2);
      const hw = this.trail.at(this.track.hw, F.s0 + F.len / 2);
      const ax = F.len * 0.55, az = hw * 1.0;
      const fx = Math.cos(mid.heading), fz = -Math.sin(mid.heading), rx = Math.sin(mid.heading), rz = Math.cos(mid.heading);
      const NX = 28, NZ = 14;
      const pos = new Float32Array((NX + 1) * (NZ + 1) * 3), col = new Float32Array((NX + 1) * (NZ + 1) * 4), uv = new Float32Array((NX + 1) * (NZ + 1) * 2);
      const g = new Float32Array((NX + 1) * (NZ + 1)), e = new Float32Array((NX + 1) * (NZ + 1));
      let lo = Infinity;
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const a = (i / NX) * 2 - 1, b = (j / NZ) * 2 - 1, k = j * (NX + 1) + i;
        const x = mid.x + fx * a * ax + rx * b * az, z = mid.z + fz * a * ax + rz * b * az;
        pos[k * 3] = x; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 3; uv[k * 2 + 1] = z / 3;
        g[k] = this.heightNoBumps(x, z);
        e[k] = 1 - smoothstep(0.7, 1.0, Math.hypot(a, b));
        if (Math.hypot(a, b) < 0.6) lo = Math.min(lo, g[k]);
      }
      const level = lo + 0.15;
      const idx = [];
      for (let k = 0; k < g.length; k++) {
        pos[k * 3 + 1] = level;
        const wet = smoothstep(0.0, 0.07, level - g[k]);
        col[k * 4] = col[k * 4 + 1] = col[k * 4 + 2] = 1; col[k * 4 + 3] = wet * e[k];
      }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
        if (col[a * 4 + 3] + col[b * 4 + 3] + col[c * 4 + 3] + col[d * 4 + 3] <= 0) continue;
        idx.push(a, c, b, b, c, d);
      }
      if (!idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
      geo.setIndex(idx);
      const nrm = new Float32Array(g.length * 3);
      for (let k = 0; k < g.length; k++) nrm[k * 3 + 1] = 1;
      geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      const mesh = new THREE.Mesh(geo, pm);
      mesh.receiveShadow = true;
      mesh.name = 'puddle';
      mesh.renderOrder = 3;
      this.group.add(mesh);
      F.waterY = level;
    }
  }

  // ───────────────────────── rocks & logs ─────────────────────────
  _rockGeometry(seed, detail = 2) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const nz = makeNoise2D(seed);
    const p = g.attributes.position;
    const flat = 0.55 + (seed % 5) * 0.06;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let k = 1 + 0.3 * nz(x * 1.3 + y, z * 1.3 - y) + 0.12 * nz(x * 3.5 + 3, z * 3.5 + y * 2) + 0.05 * nz(x * 8, y * 8 + z);
      // a few planar facets (cleaved rock)
      const f = Math.max(0, x * 0.7 + y * 0.6 - 0.55);
      k -= f * 0.5;
      p.setXYZ(i, x * k, y * k * flat, z * k);
    }
    const ng = g.index ? g.toNonIndexed() : g;
    ng.computeVertexNormals();
    // vertex AO: lower = darker, plus mossy tops
    const pp = ng.attributes.position, n = ng.attributes.normal;
    const col = new Float32Array(pp.count * 3);
    for (let i = 0; i < pp.count; i++) {
      const y = pp.getY(i), ny = n.getY(i);
      const ao = 0.55 + 0.45 * smoothstep(-0.5, 0.6, y);
      const moss = smoothstep(0.65, 0.9, ny) * 0.5;
      col[i * 3] = ao * lerp(1, 0.72, moss); col[i * 3 + 1] = ao * lerp(1, 0.86, moss); col[i * 3 + 2] = ao * lerp(1, 0.55, moss);
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return ng;
  }

  _buildRocksAndLogs() {
    const rng = mulberry32(this.seed * 5 + 17);
    const T = this.track;
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.groundTex.rock, vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true });
    const geos = [this._rockGeometry(3), this._rockGeometry(8), this._rockGeometry(21), this._rockGeometry(34, 1)];
    const placements = [[], [], [], []];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    const tint = (k) => new THREE.Color().setRGB(0.62 + 0.14 * k, 0.6 + 0.12 * k, 0.56 + 0.1 * k);
    // embedded rocks (match collision bumps)
    for (const b of this.bumps) {
      if (b.type !== 'rock') continue;
      e.set(rng() * 0.4, rng() * 6.3, rng() * 0.4); q.setFromEuler(e);
      sc.set(b.R * 1.05, b.H * 1.6, b.R * 1.05);
      ps.set(b.x, b.base + b.H * 0.05, b.z);
      placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
    }
    const clearOf = (x, z, m) => {
      const tq = this.trail.nearest(x, z); if (tq && Math.abs(tq.d) < this.trail.at(T.hw, tq.s) + m) return false;
      const hq = T.hill.nearest(x, z); if (hq && Math.abs(hq.d) < T.hillHW + m) return false;
      const cq = T.creek.nearest(x, z); if (cq && Math.abs(cq.d) < T.creekHW + 1) return false;
      const R = T.parkRect; if (x > R.x0 - 6 && x < R.x1 + 6 && z > R.z0 - 6 && z < R.z1 + 6) return false;
      const S = T.startZone; if (x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1) return false;
      return true;
    };
    this._clearOf = clearOf;
    // boulders scattered off-trail (+ collision)
    for (let k = 0; k < 700; k++) {
      const a = rng() * Math.PI * 2, r = 40 + Math.sqrt(rng()) * 1600;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!clearOf(x, z, 5)) continue;
      const big = rng() < 0.15;
      const R = big ? 1.2 + rng() * 2.4 : 0.3 + rng() * 0.8;
      const y = this.heightNoBumps(x, z);
      e.set(rng() * 0.5, rng() * 6.3, rng() * 0.5); q.setFromEuler(e);
      sc.set(R, R * (0.6 + rng() * 0.5), R * (0.8 + rng() * 0.4));
      ps.set(x, y - R * 0.2, z);
      placements[big ? 3 : k % 3].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
      if (R > 0.55) this._addObstacle(x, z, R * 0.85, 'rock', { height: R * 0.9 });
    }
    // rock outcrops along the rocky climb and the hill climb edges, berm-side rocks
    const edgeRocks = (path, hwFn, s0, s1, every, chance, Rmin, Rmax) => {
      for (let s = s0; s < s1; s += every) {
        if (rng() > chance) continue;
        const p = path.sample(s);
        const side = rng() < 0.5 ? -1 : 1;
        const d = side * (hwFn(s) + 2.6 + rng() * 3.5);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        const R = Rmin + rng() * (Rmax - Rmin);
        e.set(rng() * 0.6, rng() * 6, rng() * 0.6); q.setFromEuler(e);
        sc.set(R, R * (0.55 + rng() * 0.35), R * (0.8 + rng() * 0.3));
        ps.set(x, this.heightNoBumps(x, z) - R * 0.2, z);
        placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
        if (R > 0.55) this._addObstacle(x, z, R * 0.8, 'rock', { height: R * 0.75 });
      }
    };
    const rs = T.sections.find((S) => S.id === 'rocks');
    if (rs) edgeRocks(this.trail, (s) => this.trail.at(T.hw, s), rs.s0 - 10, rs.s1 + 20, 3, 0.8, 0.4, 1.3);
    edgeRocks(T.hill, () => T.hillHW, T.hill.length * 0.35, T.hill.length, 4, 0.7, 0.4, 1.4);
    for (let s = 0; s < this.trail.length; s += 9) {
      const bank = this.trail.at(T.bank, s);
      if (Math.abs(bank) < 0.15 || rng() < 0.5) continue;
      const p = this.trail.sample(s);
      const d = Math.sign(bank) * (this.trail.at(T.hw, s) + 4.2 + rng() * 3);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      const R = 0.3 + rng() * 0.45;
      e.set(rng(), rng() * 6, rng()); q.setFromEuler(e);
      sc.set(R, R * 0.7, R);
      ps.set(x, this.heightNoBumps(x, z) - R * 0.15, z);
      placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
    }
    // creek: stones in the stream bed
    for (let s = 2; s < T.creek.length - 2; s += 2.2) {
      if (rng() < 0.4) continue;
      const p = T.creek.sample(s), d = (rng() * 2 - 1) * (T.creekHW + 1.5);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      const tq = this.trail.nearest(x, z); if (tq && Math.abs(tq.d) < this.trail.at(T.hw, tq.s) + 1) continue;
      const R = 0.15 + rng() * 0.35;
      e.set(rng(), rng() * 6, rng()); q.setFromEuler(e);
      sc.set(R, R * 0.55, R);
      ps.set(x, this.heightNoBumps(x, z) - R * 0.1, z);
      placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng() * 0.6) });
    }
    placements.forEach((list, i) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geos[i], rockMat, list.length);
      list.forEach((it, j) => { im.setMatrixAt(j, it.m); im.setColorAt(j, it.c); });
      im.castShadow = true; im.receiveShadow = true;
      im.name = 'rocks';
      this.group.add(im);
    });
    // logs & roots
    const barkMat = new THREE.MeshStandardMaterial({ map: this.foliageTex, vertexColors: true, roughness: 0.95 });
    const logGeos = [], rootGeos = [];
    const bark = ATLAS.BARK;
    for (const b of this.bumps) {
      if (b.type !== 'log') continue;
      const len = Math.hypot(b.x1 - b.x0, b.z1 - b.z0);
      const root = b.kind === 'root';
      const g = new THREE.CylinderGeometry(b.rad, b.rad * (root ? 0.6 : 1.08), len, root ? 7 : 14, 1, false);
      const dir = new THREE.Vector3(b.x1 - b.x0, 0, b.z1 - b.z0).normalize();
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      g.translate((b.x0 + b.x1) / 2, b.base + b.rad, (b.z0 + b.z1) / 2);
      (root ? rootGeos : logGeos).push(prep(g, root ? 0xc4a07c : 0xd2bc9e, bark));
    }
    // a few fallen logs lying in the forest / meadows (scenery, collision)
    for (let k = 0; k < 60; k++) {
      const a = rng() * Math.PI * 2, r = 60 + Math.sqrt(rng()) * 900;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!clearOf(x, z, 4)) continue;
      const len = 3 + rng() * 5, rad = 0.14 + rng() * 0.16, ang = rng() * Math.PI;
      const g = new THREE.CylinderGeometry(rad, rad * 1.15, len, 12);
      g.rotateZ(Math.PI / 2); g.rotateY(ang);
      g.translate(x, this.heightNoBumps(x, z) + rad * 0.7, z);
      logGeos.push(prep(g, 0xc2aa8a, bark));
      // capsule along the log (the cylinder's axis is rotated from +X by ang about +Y)
      const hx = Math.cos(ang) * (len / 2 - rad), hz = -Math.sin(ang) * (len / 2 - rad);
      this._addObstacle(x, z, rad * 1.1, 'log', { shape: 'capsule', ax: x - hx, az: z - hz, bx: x + hx, bz: z + hz, height: rad * 1.9 });
    }
    const lm = new THREE.Mesh(merge([...logGeos, ...rootGeos]), barkMat);
    lm.castShadow = true; lm.receiveShadow = true; lm.name = 'logs';
    this.group.add(lm);
  }

  // ───────────────────────── trees ─────────────────────────
  _treeGeometries() {
    const { BARK, NEEDLE, LEAF, MASS } = ATLAS;
    const rng = mulberry32(this.seed + 55);
    const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
    const remap = (geo, box) => {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, box[0] + (box[2] - box[0]) * ((uv.getX(i) % 1 + 1) % 1), box[1] + (box[3] - box[1]) * ((uv.getY(i) % 1 + 1) % 1));
      return geo;
    };
    /** card from the origin along +x (base at the trunk); texture base→tip along +v */
    const card = (len, wid, uvBox, color) => {
      const g = new THREE.PlaneGeometry(len, wid).rotateX(-Math.PI / 2).translate(len / 2, 0, 0);
      const uv = g.attributes.uv, p = g.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getZ(i) / wid + 0.5, p.getX(i) / len);
      const ng = prep(g, color);
      for (let i = 0; i < ng.attributes.uv.count; i++) {
        const u = ng.attributes.uv.getX(i), v = ng.attributes.uv.getY(i);
        ng.attributes.uv.setXY(i, uvBox[0] + (uvBox[2] - uvBox[0]) * u, uvBox[1] + (uvBox[3] - uvBox[1]) * v);
      }
      return ng;
    };
    const place = (g, { x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0 }) => { g.rotateX(roll); g.rotateZ(pitch); g.rotateY(yaw); g.translate(x, y, z); return g; };
    const shade = (geo, y0, y1, lo = 0.55) => {
      const c = geo.attributes.color, p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const f = lo + (1 - lo) * smoothstep(y0, y1, p.getY(i)); c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f); }
      return geo;
    };
    const blob = (r, sx, sy, sz, x, y, z, color, seed, detail = 1) => {
      const g = new THREE.IcosahedronGeometry(r, detail);
      const nz = makeNoise2D(seed);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
        const k = 1 + 0.25 * nz(X * 1.1 + 3, Z * 1.1 + Y) + 0.08 * nz(X * 3 + 1, Y * 3 - Z);
        p.setXYZ(i, X * k * sx + x, Y * k * sy + y, Z * k * sz + z);
      }
      const ng = remap(prep(g, color), MASS);
      foliageNormals(ng, x, y - r * 0.3, z, 0.35);
      return shade(ng, y - r, y + r, 0.5);
    };
    const trunk = (r0, r1, h, color, seg = 8, lean = 0) => {
      const g = new THREE.CylinderGeometry(r1, r0, h, seg, 4, true).translate(0, h / 2, 0);
      // gentle taper flare at the root
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.6) { const f = 1 + 0.5 * (1 - y / 0.6) ** 2; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } }
      if (lean) g.rotateZ(lean);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, (uv.getY(i) * h) / 3);
      return shade(remap(prep(g, color), BARK), 0, 2.5, 0.6);
    };
    // ── spruce/pine (near): trunk, dark inner mass cones, drooping needle-spray cards in whorls ──
    const pineNear = () => {
      const H = 12;
      const parts = [trunk(0.26, 0.05, H, srgb(0.52, 0.4, 0.32), 8)];
      const whorls = 11;
      for (let w = 0; w < whorls; w++) {
        const t = w / (whorls - 1);
        const y = 2.0 + t * (H - 2.6);
        const R = 2.7 * Math.pow(1 - t, 0.9) + 0.4;
        // inner mass (keeps the crown dense)
        const cone = new THREE.ConeGeometry(R * 0.42, 2.3, 8, 1, true).translate(0, y + 0.5, 0);
        const cg = remap(prep(cone, srgb(0.42, 0.5, 0.4)), MASS);
        foliageNormals(cg, 0, y - 0.5, 0, 0.5);
        parts.push(shade(cg, 0, H, 0.6));
        const nb = Math.max(5, Math.round(9 - t * 4));
        for (let b = 0; b < nb; b++) {
          const yaw = (b / nb) * Math.PI * 2 + w * 0.9 + rng() * 0.35;
          const droop = -0.32 - 0.25 * (1 - t) + (rng() - 0.5) * 0.15;
          const k = 0.6 + 0.26 * t + rng() * 0.16;
          const col = new THREE.Color(k, k, k);
          const c1 = place(card(R * 1.2, R * 1.1, NEEDLE, col), { y, yaw, pitch: droop });
          const c2 = place(card(R * 1.05, R * 0.8, NEEDLE, col), { y: y + 0.08, yaw: yaw + 0.35, pitch: droop + 0.1, roll: Math.PI / 2 });
          for (const c of [c1, c2]) { foliageNormals(c, 0, y - 0.4, 0, 0.55); shade(c, 0, H, 0.62); parts.push(c); }
        }
      }
      // leader
      parts.push(place(card(1.6, 0.9, NEEDLE, new THREE.Color(1.1, 1.1, 1.1)), { y: H - 0.9, pitch: Math.PI / 2 }));
      return merge(parts);
    };
    const pineFar = () => merge([trunk(0.26, 0.05, 6, srgb(0.45, 0.35, 0.28), 5),
      ...[[1.7, 3.6, 2.7], [3.6, 3.4, 2.1], [5.6, 3.2, 1.5], [7.6, 3.2, 0.95], [9.6, 2.8, 0.5]].map(([y, h, r]) => {
        const c = new THREE.ConeGeometry(r, h, 8, 1).translate(0, y + h / 2 - 0.3, 0);
        const ng = remap(prep(c, srgb(0.55, 0.62, 0.52)), MASS);
        foliageNormals(ng, 0, y, 0, 0.5);
        return shade(ng, y, y + h, 0.55);
      })]);
    // ── broadleaf (oak-ish): trunk + boughs + lumpy crown + many leaf cards ──
    const leafShell = (cx, cy, cz, rx, ry, rz, n, tint) => {
      const parts = [];
      for (let i = 0; i < n; i++) {
        const u = rng() * 2 - 1, a = rng() * Math.PI * 2, s = Math.sqrt(1 - u * u);
        const dx = s * Math.cos(a), dy = u * 0.85 + 0.1, dz = s * Math.sin(a);
        const L = 1.05 + rng() * 0.6;
        const k = tint * (0.78 + rng() * 0.35);
        const g = card(L, L, LEAF, new THREE.Color(k, k, k)).translate(-L * 0.5, 0, 0);
        g.rotateX(rng() * Math.PI); g.rotateZ((rng() - 0.5) * 1.2); g.rotateY(rng() * Math.PI * 2);
        g.translate(cx + dx * rx, cy + dy * ry, cz + dz * rz);
        foliageNormals(g, cx, cy - ry * 0.3, cz, 0.4);
        shade(g, cy - ry, cy + ry, 0.55);
        parts.push(g);
      }
      return parts;
    };
    const oakNear = () => {
      const bk = srgb(0.5, 0.44, 0.38);
      const parts = [trunk(0.36, 0.2, 4.4, bk, 9)];
      for (const [lean, yaw] of [[0.55, 0.2], [0.6, 2.3], [0.5, 4.1], [0.35, 5.3]]) {
        const b = trunk(0.16, 0.06, 3.4, bk, 6, lean);
        b.rotateY(yaw); b.translate(0, 3.0, 0); parts.push(b);
      }
      const blobs = [[0, 6.1, 0, 2.4], [1.8, 5.4, 0.6, 1.8], [-1.6, 5.5, -0.8, 1.9], [0.4, 5.2, -1.8, 1.7], [-0.6, 5.3, 1.8, 1.7], [0.2, 7.4, 0.1, 1.6]];
      blobs.forEach(([x, y, z, r], i) => {
        parts.push(blob(r * 0.9, 1, 0.82, 1, x, y, z, srgb(0.7, 0.78, 0.62), 40 + i));
        parts.push(...leafShell(x, y, z, r * 0.98, r * 0.85, r * 0.98, Math.round(r * 24), 0.9));
      });
      return merge(parts);
    };
    const oakFar = () => merge([trunk(0.36, 0.2, 4.4, srgb(0.5, 0.44, 0.38), 5),
      blob(2.9, 1.25, 0.85, 1.2, 0, 5.8, 0, srgb(0.85, 0.92, 0.75), 77, 1), blob(1.9, 1, 0.8, 1, 0.3, 7.3, 0.2, srgb(0.9, 0.96, 0.8), 78, 0)]);
    // ── birch: slim white trunk, airy light crown ──
    const birchNear = () => {
      const parts = [trunk(0.16, 0.05, 10, srgb(1.0, 0.98, 0.94), 8, 0.04)];
      const blobs = [[0.3, 5.4, 0, 1.3], [-0.2, 6.8, 0.2, 1.45], [0.1, 8.3, -0.1, 1.1], [0.5, 4.6, -0.5, 1.0]];
      blobs.forEach(([x, y, z, r], i) => {
        parts.push(blob(r * 0.65, 1, 1.25, 1, x, y, z, srgb(0.7, 0.82, 0.58), 60 + i));
        parts.push(...leafShell(x, y, z, r, r * 1.2, r, Math.round(r * 22), 0.88));
      });
      return merge(parts);
    };
    const birchFar = () => merge([trunk(0.16, 0.05, 10, srgb(1.0, 0.98, 0.94), 5), blob(1.5, 0.9, 1.7, 0.9, 0.1, 6.6, 0, srgb(0.95, 1.1, 0.75), 91, 1)]);
    return {
      pine: { near: pineNear(), far: pineFar() },
      oak: { near: oakNear(), far: oakFar() },
      birch: { near: birchNear(), far: birchFar() },
    };
  }

  _placeTrees() {
    const rng = mulberry32(this.seed * 3 + 7);
    const T = this.track, t = this.trail;
    const lists = { pine: [], oak: [], birch: [] };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), e = new THREE.Euler();
    const grid = new Map();
    const fsec = T.sections.find((S) => S.id === 'forest');
    const ok = (x, z, minTrail) => {
      const tq = t.nearest(x, z);
      if (tq) {
        const hw = t.at(T.hw, tq.s), ad = Math.abs(tq.d);
        if (ad < hw + minTrail) return false;
        // PLAN §5.1: the inside of every corner tighter than R 40 m stays clear for 3 m (+ trunk)
        const k = t.at(t.kappa, tq.s);
        if (Math.abs(k) > 1 / 40 && Math.sign(tq.d) === -Math.sign(k) && ad < hw + 3.6) return false;
        // …and hairpins (R < 28 m) keep a run-off on the outside too: a rider who runs wide brushes
        // grass, not a trunk, and the chase camera does not end up inside a crown
        const kw = Math.max(Math.abs(k), Math.abs(t.at(t.kappa, tq.s - 8))), sk = Math.abs(k) >= Math.abs(t.at(t.kappa, tq.s - 8)) ? k : t.at(t.kappa, tq.s - 8);
        if (kw > 1 / 28 && Math.sign(tq.d) === Math.sign(sk) && ad < hw + 4.8) return false;
      }
      const hq = T.hill.nearest(x, z); if (hq && Math.abs(hq.d) < T.hillHW + 4) return false;
      const cq = T.creek.nearest(x, z); if (cq && Math.abs(cq.d) < T.creekHW + 2.5 && cq.s > 4) return false;
      const R = T.parkRect; if (x > R.x0 - 14 && x < R.x1 + 14 && z > R.z0 - 14 && z < R.z1 + 14) return false;
      const S = T.startZone; if (x > S.x0 - 10 && x < S.x1 + 10 && z > S.z0 - 10 && z < S.z1 + 10) return false;
      for (const c of T.checkpoints) if ((c.position.x - x) ** 2 + (c.position.z - z) ** 2 < 100) return false;
      return true;
    };
    const add = (x, z, species, s, near) => {
      const h = this.heightNoBumps(x, z);
      e.set((rng() - 0.5) * 0.06, rng() * 6.28, (rng() - 0.5) * 0.06); q.setFromEuler(e);
      sc.set(s * (0.9 + rng() * 0.2), s * (0.9 + rng() * 0.25), s * (0.9 + rng() * 0.2));
      ps.set(x, h - 0.2, z);
      const sh = 0.78 + rng() * 0.4;
      const c = species === 'birch' ? new THREE.Color(sh, sh, sh * 0.95) : new THREE.Color(sh * (0.92 + rng() * 0.16), sh, sh * (0.85 + rng() * 0.15));
      lists[species].push({ m: m4.compose(ps, q, sc).clone(), c, x, z });
      const r = species === 'oak' ? 3.2 * s : species === 'pine' ? 2.4 * s : 1.6 * s;
      const k = Math.floor(x / 12) * 73856093 ^ Math.floor(z / 12) * 19349663;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push({ x, z, r });
      if (near) this._addObstacle(x, z, (species === 'oak' ? 0.36 : species === 'pine' ? 0.26 : 0.17) * s, 'tree', { height: (species === 'oak' ? 9 : species === 'pine' ? 13 : 10) * s });
    };
    // forest single-track: dense trees close to the trail
    if (fsec) {
      for (let s = fsec.s0 - 30; s < fsec.s1 + 25; s += 1.3) {
        for (const side of [-1, 1]) {
          if (rng() < 0.45) continue;
          const p = t.sample(s);
          const hw = t.at(T.hw, s);
          const d = side * (hw + 1.5 + Math.pow(rng(), 1.4) * 22);
          const x = p.x + Math.sin(p.heading) * d + (rng() - 0.5) * 2, z = p.z + Math.cos(p.heading) * d + (rng() - 0.5) * 2;
          if (!ok(x, z, 2.05)) continue; // trunk surface ≥ half-width + 1.5 m (PLAN §5.1)
          const r = rng();
          add(x, z, r < 0.6 ? 'pine' : r < 0.82 ? 'oak' : 'birch', 0.75 + rng() * 0.55, true);
        }
      }
    }
    // birches along the creek
    for (let s = 6; s < T.creek.length; s += 3) {
      if (rng() < 0.5) continue;
      const p = T.creek.sample(s), side = rng() < 0.5 ? -1 : 1;
      const d = side * (T.creekHW + 3 + rng() * 9);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      if (!ok(x, z, 6)) continue;
      add(x, z, rng() < 0.7 ? 'birch' : 'oak', 0.7 + rng() * 0.5, true);
    }
    // the rest of the valley
    const nTry = this.quality === 'low' ? 6000 : 13000;
    for (let k = 0; k < nTry; k++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 1950;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const dens = fbm(this.noise, x / 260 + 9, z / 260 - 3, 3);
      if (dens < -0.02 + rng() * 0.25) continue;
      if (!ok(x, z, 7 + rng() * 5)) continue;
      const h = this.heightNoBumps(x, z);
      if (h > 380 + rng() * 60) continue;
      const nrm = this.normal(x, z);
      if (nrm.y < 0.8) continue;
      const rr = rng();
      const species = h > 60 || rr < 0.6 ? 'pine' : rr < 0.85 ? 'oak' : 'birch';
      add(x, z, species, 0.75 + rng() * 0.7, r < 1300);
    }
    this._treeLists = lists;
    this._treeGrid = grid;
    this.treeCount = lists.pine.length + lists.oak.length + lists.birch.length;
  }

  _buildTrees() {
    const geos = this._treeGeometries();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: this.foliageTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.86, metalness: 0, envMapIntensity: 0.5 });
    // camera → rider view cut (VIEW_CUT_GLSL): off until the ride sets a target (setViewCut)
    this._cutU = { uCutA: { value: new THREE.Vector3() }, uCutB: { value: new THREE.Vector3() }, uCutP: { value: new THREE.Vector4(1.4, 1.8, 0.4, 0) } };
    foliageAlphaFix(mat, 1024, 'thg-foliage-v4', this._cutU);
    this.treeMat = mat;
    this._trees = [];
    for (const key of ['pine', 'oak', 'birch']) {
      const list = this._treeLists[key];
      if (!list.length) continue;
      const mats = new Float32Array(list.length * 16), cols = new Float32Array(list.length * 3), xz = new Float32Array(list.length * 2);
      list.forEach((it, j) => { it.m.toArray(mats, j * 16); cols[j * 3] = it.c.r; cols[j * 3 + 1] = it.c.g; cols[j * 3 + 2] = it.c.b; xz[j * 2] = it.x; xz[j * 2 + 1] = it.z; });
      const near = new THREE.InstancedMesh(geos[key].near, mat, list.length);
      const far = new THREE.InstancedMesh(geos[key].far, mat, list.length);
      for (const im of [near, far]) {
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
        im.frustumCulled = false;
        im.receiveShadow = true;
        im.count = 0;
      }
      near.castShadow = true; far.castShadow = false;
      // the lens end of the view cut follows the camera actually rendering (after shake), every frame
      near.onBeforeRender = far.onBeforeRender = (r, sc, cam) => { if (cam && !cam.isOrthographicCamera) this._cutU.uCutA.value.setFromMatrixPosition(cam.matrixWorld); };
      near.name = `trees-${key}-near`; far.name = `trees-${key}-far`;
      this.group.add(near, far);
      this._trees.push({ key, n: list.length, mats, cols, xz, near, far });
    }
    this._treeFocus = null;
    this._rebucketTrees(new THREE.Vector3(this.track.start.position.x, 0, this.track.start.position.z));
  }

  _rebucketTrees(focus) {
    const R2 = TREE_NEAR * TREE_NEAR;
    for (const T of this._trees) {
      const nm = T.near.instanceMatrix.array, fm = T.far.instanceMatrix.array;
      const nc = T.near.instanceColor.array, fc = T.far.instanceColor.array;
      let a = 0, b = 0;
      for (let i = 0; i < T.n; i++) {
        const d2 = (T.xz[i * 2] - focus.x) ** 2 + (T.xz[i * 2 + 1] - focus.z) ** 2;
        if (d2 < R2) {
          nm.set(T.mats.subarray(i * 16, i * 16 + 16), a * 16); nc.set(T.cols.subarray(i * 3, i * 3 + 3), a * 3); a++;
        } else {
          fm.set(T.mats.subarray(i * 16, i * 16 + 16), b * 16); fc.set(T.cols.subarray(i * 3, i * 3 + 3), b * 3); b++;
        }
      }
      T.near.count = a; T.far.count = b;
      T.near.instanceMatrix.needsUpdate = true; T.far.instanceMatrix.needsUpdate = true;
      T.near.instanceColor.needsUpdate = true; T.far.instanceColor.needsUpdate = true;
    }
    this._treeFocus = { x: focus.x, z: focus.z };
  }

  // ───────────────────────── grass ─────────────────────────
  _buildGrass() {
    const rng = mulberry32(this.seed * 11 + 3);
    const T = this.track;
    const quads = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.PlaneGeometry(0.8, 0.5, 1, 2).translate(0, 0.25, 0).rotateY((i * Math.PI) / 3 + 0.2);
      quads.push(g);
    }
    for (const g of quads.slice()) {
      const f = g.clone();
      const ix = f.index.array;
      for (let i = 0; i < ix.length; i += 3) { const tt = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = tt; }
      quads.push(f);
    }
    const geo = mergeGeometries(quads);
    const nr = geo.attributes.normal;
    for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
    const mat = new THREE.MeshStandardMaterial({ map: this.misc.grassBlades, alphaTest: 0.5, side: THREE.FrontSide, roughness: 0.92, metalness: 0, envMapIntensity: 0.35 });
    const uni = (this._grassU = { uTime: { value: 0 }, uBike: { value: new THREE.Vector3(1e5, 0, 1e5) }, uFar: { value: 140 } });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uBike; uniform float uFar;')
        .replace('#include <project_vertex>', `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          {
            float hgt = clamp(position.y / 0.5, 0.0, 1.0);
            vec3 base = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            float ph = base.x * 0.21 + base.z * 0.17;
            vec2 wind = vec2(0.8, 0.45) * (sin(uTime * 1.6 + ph) * 0.6 + sin(uTime * 3.7 + ph * 2.3) * 0.25 + 0.25);
            vec2 away = base.xz - uBike.xz;
            float dB = length(away);
            float push = (1.0 - smoothstep(0.4, 2.2, dB)) * 0.55;
            vec2 bend = wind * 0.09 + (dB > 1e-3 ? away / dB : vec2(0.0)) * push;
            mvPosition.xz += bend * hgt * hgt;
            mvPosition.y -= (push * 0.25 + dot(bend, bend) * 0.4) * hgt;
            float dc = distance(base, cameraPosition);
            float lod = 1.0 - smoothstep(uFar * 0.7, uFar, dc);
            mvPosition.xyz = mix(base, mvPosition.xyz, lod);
          }
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
        {
          vec2 tdx = dFdx(vMapUv * 128.0), tdy = dFdy(vMapUv * 128.0);
          float lodA = max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
          diffuseColor.a *= 1.0 + lodA * 0.3;
          // distant tufts read as pale flecks: let them sink into the ground colour
          diffuseColor.rgb *= mix(1.0, 0.7, smoothstep(25.0, 110.0, length(vViewPosition)));
        }
        #include <alphatest_fragment>`);
    };
    mat.customProgramCacheKey = () => 'thg-grass-v4';
    const count = this.quality === 'low' ? 9000 : 26000;
    const im = new THREE.InstancedMesh(geo, mat, count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    let n = 0;
    const smp = {};
    const put = (x, z, scale) => {
      const s = this.surface(x, z);
      if (s !== 'grass' && rng() < 0.85) return;
      const Pd = T.paddockRect, Rk = T.parkRect;
      if (x > Pd.x0 - 2 && x < Pd.x1 + 2 && z > Pd.z0 - 2 && z < Pd.z1 + 2) return;
      if (x > Rk.x0 - 1 && x < Rk.x1 + 1 && z > Rk.z0 - 1 && z < Rk.z1 + 1) return;
      const h = this.heightNoBumps(x, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28);
      const s2 = scale * (0.6 + rng() * 0.8);
      sc.set(s2, s2 * (0.7 + rng() * 0.7), s2);
      ps.set(x, h - 0.04, z);
      im.setMatrixAt(n, m4.compose(ps, q, sc));
      const dry = rng();
      im.setColorAt(n, new THREE.Color().setRGB(0.62 + dry * 0.3, 0.68 + dry * 0.12, 0.5 + dry * 0.06));
      n++;
    };
    // along the loop & hill path edges (dense), then around the paddock / park, then meadows near the trail
    for (let k = 0; k < count * 3 && n < count * 0.72; k++) {
      const s = rng() * this.trail.length;
      this.trail.sample(s, smp);
      const side = rng() < 0.5 ? -1 : 1;
      const hw = this.trail.at(T.hw, s);
      const d = side * (hw + 0.9 + Math.pow(rng(), 1.8) * 45);
      const x = smp.x + Math.sin(smp.heading) * d + (rng() - 0.5) * 2;
      const z = smp.z + Math.cos(smp.heading) * d + (rng() - 0.5) * 2;
      const tq = this.trail.nearest(x, z, {});
      if (tq && Math.abs(tq.d) < this.trail.at(T.hw, tq.s) + 0.6) continue;
      put(x, z, 1);
    }
    const S = T.startZone;
    for (let k = 0; k < count && n < count; k++) {
      const x = lerp(S.x0 - 30, S.x1 + 30, rng()), z = lerp(S.z0 - 60, S.z1 + 20, rng());
      const tq = this.trail.nearest(x, z, {});
      if (tq && Math.abs(tq.d) < this.trail.at(T.hw, tq.s) + 0.6) continue;
      put(x, z, 1.1);
    }
    im.count = n;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.name = 'grass';
    this.group.add(im);
    this.grass = im;
  }

  // ───────────────────────── track furniture ─────────────────────────
  _bannerAtlas() {
    // one canvas with all banner labels (gate + checkpoints); null in node
    if (typeof document === 'undefined') return null;
    const W = 1024, H = 1024, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const cells = [];
    const cell = (i) => ({ x: 0, y: i * 64, w: W, h: 64 });
    const T = this.track;
    // row 0-1: gate banner (2 rows tall), rows 2..: checkpoints
    const draw = (r, text, sub, bg, fg) => {
      const { x, y, w, h } = r;
      g.fillStyle = bg; g.fillRect(x, y, w, h);
      // checker ends
      const cs = h / 4;
      for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) {
        g.fillStyle = (k + j) % 2 ? '#111' : '#f5f5f5';
        g.fillRect(x + k * cs, y + j * cs, cs, cs); g.fillRect(x + w - (k + 1) * cs, y + j * cs, cs, cs);
      }
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `900 ${Math.round(h * 0.56)}px "Arial Black", Arial, sans-serif`;
      g.fillText(text, x + w / 2, y + h * (sub ? 0.4 : 0.52));
      if (sub) { g.font = `700 ${Math.round(h * 0.22)}px Arial, sans-serif`; g.fillText(sub, x + w / 2, y + h * 0.82); }
    };
    const gate = { x: 0, y: 0, w: W, h: 128 };
    draw(gate, 'START · FINISH', 'THUMPER VALLEY ENDURO', '#c41e1e', '#fff');
    cells.push(gate);
    for (let i = 1; i < T.checkpoints.length; i++) {
      const r = { x: 0, y: 128 + (i - 1) * 64, w: W, h: 64 };
      draw(r, `CHECKPOINT ${i}`, T.checkpoints[i].name.toUpperCase(), i % 2 ? '#1f4fa8' : '#e8701a', '#fff');
      cells.push(r);
    }
    // timing board cell (bottom)
    const timer = { x: 0, y: H - 128, w: 512, h: 128 };
    cells.timer = timer;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this._banner = { canvas: c, g, tex, cells, W, H };
    return this._banner;
  }

  /** Update the timing board on the start gate (e.g. '1:23.4'). */
  setTimingText(text, sub = 'LAP TIME') {
    const B = this._banner;
    if (!B) return;
    const { g } = B, r = B.cells.timer;
    if (this._timerText === text + sub) return;
    this._timerText = text + sub;
    g.fillStyle = '#0b0c0e'; g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = '#ffb020'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 70px "Courier New", monospace';
    g.fillText(text, r.x + r.w / 2, r.y + r.h * 0.6);
    g.font = '700 22px Arial, sans-serif'; g.fillStyle = '#c8c8c8';
    g.fillText(sub, r.x + r.w / 2, r.y + 18);
    B.tex.needsUpdate = true;
  }

  /** Highlight a checkpoint arch: 'next' (glowing), 'done' (green), 'idle'. */
  setCheckpointState(index, state = 'idle') {
    const A = this.arches?.[index];
    if (!A) return;
    const m = A.mat;
    if (state === 'next') { m.color.copy(A.base); m.emissive.copy(A.base).multiplyScalar(0.55); }
    else if (state === 'done') { m.color.setRGB(0.2, 0.7, 0.25); m.emissive.setRGB(0.02, 0.12, 0.03); }
    else { m.color.copy(A.base); m.emissive.setRGB(0, 0, 0); }
  }

  _buildFurniture() {
    const T = this.track, t = this.trail;
    const rng = mulberry32(this.seed * 17 + 9);
    const plain = [];                     // merged vertex-coloured props
    const B = this._bannerAtlas();
    const bannerGeos = [];
    const bannerQuad = (w, h, cellRect) => {
      const g = new THREE.PlaneGeometry(w, h);
      if (B && cellRect) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i), v = uv.getY(i);
          uv.setXY(i, (cellRect.x + u * cellRect.w) / B.W, 1 - (cellRect.y + (1 - v) * cellRect.h) / B.H);
        }
      }
      return g;
    };
    const toWorld = (g, x, y, z, heading) => g.rotateY(heading).translate(x, y, z);
    // ── start / finish gate ──
    {
      const cp = T.checkpoints[0];
      const s = T.intS(0), p = t.sample(s), hw = t.at(T.hw, s) + 1.6;
      const y0 = this.heightNoBumps(p.x, p.z);
      const H = 6.4; // tall enough that the banner stays above the chase camera's view on the grid
      const parts = [];
      for (const side of [-1, 1]) {
        const lz = side * hw;
        // truss tower: 4 posts + braces
        for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) parts.push(boxAt(0.06, H, 0.06, a, H / 2, lz + b, 0xd8d8d8));
        for (let k = 0; k < 8; k++) {
          const y = 0.3 + k * 0.6;
          parts.push(boxAt(0.04, 0.85, 0.04, -0.25, y + 0.3, lz, 0xbdbdbd, 0, 0.62 * (k % 2 ? 1 : -1)));
          parts.push(boxAt(0.04, 0.85, 0.04, 0.25, y + 0.3, lz, 0xbdbdbd, 0, 0.62 * (k % 2 ? -1 : 1)));
        }
        parts.push(boxAt(0.8, 0.12, 0.8, 0, 0.06, lz, 0x333333));
      }
      // top beam truss
      for (const [a, b] of [[-0.25, H - 0.05], [0.25, H - 0.05], [-0.25, H - 1.45], [0.25, H - 1.45]]) parts.push(boxAt(0.06, 0.06, 2 * hw + 0.6, a, b, 0, 0xd8d8d8));
      const gateGeo = merge(parts);
      toWorld(gateGeo, p.x, y0, p.z, p.heading);
      plain.push(gateGeo);
      // banners both faces
      for (const face of [1, -1]) {
        const g = bannerQuad(2 * hw - 0.4, 1.3, B?.cells[0]);
        g.rotateY(face > 0 ? -Math.PI / 2 : Math.PI / 2).translate(-0.32 * face, H - 0.75, 0);
        toWorld(g, p.x, y0, p.z, p.heading);
        bannerGeos.push(g);
      }
      // timing board on top
      if (B) {
        const r = B.cells.timer;
        for (const face of [1, -1]) {
          const g = bannerQuad(2.4, 0.6, r);
          g.rotateY(face > 0 ? -Math.PI / 2 : Math.PI / 2).translate(-0.3 * face, H + 0.45, 0);
          toWorld(g, p.x, y0, p.z, p.heading);
          bannerGeos.push(g);
        }
        plain.push(toWorld(merge([boxAt(0.5, 0.75, 2.6, 0, H + 0.45, 0, 0x1a1a1a)]), p.x, y0, p.z, p.heading));
        this.setTimingText('0:00.0', 'THUMPER VALLEY');
      }
      // start line (white painted strip on the ground) — thin boxes following the ground
      for (let k = -6; k <= 6; k++) {
        const d = (k / 6) * (hw - 1.2);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        plain.push(toWorld(boxAt(0.25, 0.03, (hw - 1.2) / 6 + 0.05, 0, 0, 0, 0xf2f2f2), x, this.height(x, z) + 0.01, z, p.heading));
      }
      for (const side of [-1, 1]) this._addObstacle(p.x + Math.sin(p.heading) * side * hw, p.z + Math.cos(p.heading) * side * hw, 0.45, 'gate');
      this.gatePos = new THREE.Vector3(p.x, y0, p.z);
      void cp;
    }
    // ── checkpoint arches (inflatable) + flag pairs ──
    this.arches = [];
    for (let i = 1; i < T.checkpoints.length; i++) {
      const cp = T.checkpoints[i];
      const s = T.intS(cp.s), p = t.sample(s);
      const hw = t.at(T.hw, s) + 1.3;
      const y0 = Math.min(this.heightNoBumps(p.x + Math.sin(p.heading) * hw, p.z + Math.cos(p.heading) * hw), this.heightNoBumps(p.x - Math.sin(p.heading) * hw, p.z - Math.cos(p.heading) * hw));
      const R = hw;
      const base = new THREE.Color(i % 2 ? 0x2357c4 : 0xf07a12);
      const mat = new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.55, metalness: 0, emissive: 0x000000 });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(R, 0.34, 12, 40, Math.PI), mat);
      // torus in XY plane, arc from +x over the top to −x → rotate so it spans the track (local z)
      arch.rotation.set(0, p.heading + Math.PI / 2, 0);
      arch.position.set(p.x, y0 - 0.15, p.z);
      arch.castShadow = true; arch.receiveShadow = true;
      arch.name = `checkpoint-arch-${i}`;
      this.group.add(arch);
      this.arches[i] = { mesh: arch, mat, base };
      // banner on the arch (both faces)
      for (const face of [1, -1]) {
        const g = bannerQuad(Math.min(2 * R - 1.2, 5.2), 0.62, B?.cells[i]);
        g.rotateY(face > 0 ? -Math.PI / 2 : Math.PI / 2).translate(-0.36 * face, R - 0.05, 0);
        toWorld(g, p.x, y0 - 0.15, p.z, p.heading);
        bannerGeos.push(g);
      }
      // base weights / feet
      for (const side of [-1, 1]) {
        const x = p.x + Math.sin(p.heading) * side * R, z = p.z + Math.cos(p.heading) * side * R;
        plain.push(toWorld(boxAt(0.9, 0.25, 0.9, 0, 0.12, 0, 0x2b2b2b), x, this.heightNoBumps(x, z), z, p.heading));
        this._addObstacle(x, z, 0.5, 'arch');
      }
    }
    this.arches[0] = null;
    // ── course tape on stakes ──
    {
      const stakes = [], tape = [];
      const skip = (sp, side) => {
        if (Math.abs(((sp + T.length / 2) % T.length) - T.length / 2) < 14) return true; // gate
        const sec = T.sectionAt(sp / T.length);
        if (sec.kind === 'forest' || sec.kind === 'gravel' || sec.kind === 'water') return true;
        const ds = (a) => Math.abs(((sp - a) % T.length + T.length * 1.5) % T.length - T.length / 2);
        if (ds(T.hillClimb.junctionU * T.length) < 16 && side < 0) return true;
        if (ds(T.pubS(T.creekCrossS)) < 12) return true;
        if (sec.id === 'start' && side < 0 && ds(T.length - 45) < 26) return true;       // paddock access
        if (sec.id === 'start' && side < 0 && ds(70) < 30) return true;                  // jump park access
        for (const c of T.checkpoints) if (ds(c.s) < 3) return true;
        return false;
      };
      const tapeY = 0.82, stakeH = 1.0;
      for (const side of [-1, 1]) {
        let prev = null;
        for (let sp = 0; sp < T.length; sp += 6) {
          if (skip(sp, side)) { prev = null; continue; }
          const s = T.intS(sp), p = t.sample(s);
          const hw = t.at(T.hw, s), bank = t.at(T.bank, s);
          const lip = Math.abs(bank) > 0.06 && Math.sign(bank) === side ? 3.6 : 0;
          const d = side * (hw + 3.0 + lip);
          const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
          const y = this.heightNoBumps(x, z);
          stakes.push([x, y, z]);
          if (prev) {
            const [x0, y0, z0] = prev;
            const segs = 3;
            for (let k = 0; k < segs; k++) {
              const a = k / segs, b = (k + 1) / segs;
              const sag = (u) => 0.1 * 4 * u * (1 - u);
              const P0 = [lerp(x0, x, a), lerp(y0, y, a) + tapeY - sag(a), lerp(z0, z, a)];
              const P1 = [lerp(x0, x, b), lerp(y0, y, b) + tapeY - sag(b), lerp(z0, z, b)];
              tape.push([P0, P1, a, b]);
            }
          }
          prev = [x, y, z];
        }
      }
      // stakes: instanced
      const sg = merge([boxAt(0.035, stakeH, 0.035, 0, stakeH / 2 - 0.15, 0, 0xc9a56b), boxAt(0.05, 0.08, 0.05, 0, stakeH - 0.15, 0, 0xff6a00)]);
      const sm = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), stakes.length);
      const m4 = new THREE.Matrix4();
      stakes.forEach(([x, y, z], i) => sm.setMatrixAt(i, m4.makeTranslation(x, y, z)));
      sm.castShadow = true; sm.name = 'course-stakes';
      this.group.add(sm);
      // tape ribbon
      const pos = [], uv = [], idx = [];
      let v = 0;
      for (const [P0, P1, a, b] of tape) {
        const w = 0.075;
        pos.push(P0[0], P0[1] - w / 2, P0[2], P1[0], P1[1] - w / 2, P1[2], P0[0], P0[1] + w / 2, P0[2], P1[0], P1[1] + w / 2, P1[2]);
        uv.push(a * 3, 0, b * 3, 0, a * 3, 1, b * 3, 1);
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        v += 4;
      }
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      tg.setIndex(idx);
      tg.computeVertexNormals();
      const tm = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: this.misc.tape, side: THREE.DoubleSide, roughness: 0.6 }));
      tm.name = 'course-tape';
      this.group.add(tm);
    }
    // ── arrow boards before corners ──
    {
      const boards = { L: [], R: [] };
      let last = -100;
      for (let sp = 20; sp < T.length - 20; sp += 2) {
        const s = T.intS(sp);
        // total turn over the next 30 m
        let turn = t.at(t.heading, s + 40) - t.at(t.heading, s + 10);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        if (Math.abs(turn) < 0.85 || sp - last < 70) continue;
        const sec = T.sectionAt(sp / T.length);
        if (sec.kind === 'water') continue;
        last = sp;
        const right = turn < 0;
        const p = t.sample(s);
        const side = right ? -1 : 1; // board on the outside, facing the rider
        const d = side * (t.at(T.hw, s) + 3.4);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        boards[right ? 'R' : 'L'].push({ x, y: this.heightNoBumps(x, z), z, heading: p.heading });
      }
      const legs = [];
      for (const key of ['L', 'R']) {
        const list = boards[key];
        if (!list.length) continue;
        const g = new THREE.PlaneGeometry(1.1, 0.55).translate(0, 1.15, 0);
        if (key === 'L') { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
        // the board faces the oncoming rider: plane normal +z → face −x (towards the rider)
        g.rotateY(-Math.PI / 2);
        const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: this.misc.arrow, roughness: 0.5, side: THREE.DoubleSide }), list.length);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
        list.forEach((b, i) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.heading);
          im.setMatrixAt(i, m4.compose(ps.set(b.x, b.y, b.z), q, sc));
          for (const o of [-0.4, 0.4]) legs.push(toWorld(boxAt(0.05, 1.2, 0.05, 0.02, 0.6, o, 0x6d5338), b.x, b.y, b.z, b.heading));
          this._addObstacle(b.x, b.z, 0.35, 'sign');
        });
        im.castShadow = true; im.name = `arrow-boards-${key}`;
        this.group.add(im);
      }
      if (legs.length) plain.push(merge(legs));
    }
    // ── hay bales on dangerous edges ──
    {
      const bales = [];
      const baleItems = new Map(); // prop id → {first instance, stack, pose} (knock-over animation)
      const bale = (x, z, heading, stack = 1) => {
        const yaw = heading + (rng() - 0.5) * 0.15;
        const first = bales.length, y0 = this.heightNoBumps(x, z);
        for (let k = 0; k < stack; k++) bales.push({ x, z, y: y0 + 0.25 + k * 0.48, heading: yaw });
        const id = this._addObstacle(x, z, 0.26, 'bale', { shape: 'box', hx: 0.53, hz: 0.27, yaw, height: 0.48 * stack, knock: stack > 1 ? 0.4 : 0.3 });
        baleItems.set(id, { id, first, stack, x, z, y0, yaw });
      };
      // outside of fast corners and where trees/rocks are close to the trail
      for (let sp = 10; sp < T.length; sp += 4) {
        const s = T.intS(sp);
        const sec = T.sectionAt(sp / T.length);
        const k = t.at(t.kappa, s), bank = t.at(T.bank, s);
        const hw = t.at(T.hw, s);
        const fast = Math.abs(k) > 1 / 40 && sec.speed >= 11 && sec.kind !== 'water';
        let danger = false;
        const p = t.sample(s);
        const side = k < 0 ? -1 : 1; // outside of the turn: left for right-handers
        const dOut = -side;
        for (let dd = hw + 2; dd < hw + 6 && !danger; dd += 1.5) {
          const x = p.x + Math.sin(p.heading) * dOut * dd, z = p.z + Math.cos(p.heading) * dOut * dd;
          if (this.collide(x, z, 0.6)) danger = true;
        }
        if (!(fast && danger) && !(fast && Math.abs(bank) > 0.2 && rng() < 0.12)) continue;
        if (sec.kind === 'forest') continue;
        const lip = Math.abs(bank) > 0.06 ? 3.6 : 0;
        const d = dOut * (hw + 2.4 + lip);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        if (this.collide(x, z, 0.8)) continue;
        bale(x, z, p.heading, rng() < 0.3 ? 2 : 1);
      }
      // forest: bales in front of trunks on the outside of corners
      for (const o of this.obstacles.slice()) {
        if (o.kind !== 'tree') continue;
        const q = t.nearest(o.x, o.z);
        if (!q) continue;
        const hw = t.at(T.hw, q.s);
        if (Math.abs(q.d) > hw + 2.4 || Math.abs(q.d) < hw + 0.8) continue;
        if (Math.abs(t.at(t.kappa, q.s)) < 1 / 30 || rng() < 0.5) continue;
        const p = t.sample(q.s), sd = Math.sign(q.d);
        const d = sd * (Math.abs(q.d) - 0.55);
        bale(p.x + Math.sin(p.heading) * d, p.z + Math.cos(p.heading) * d, p.heading);
      }
      // jump landings: bales on both sides
      for (const F of this.features) {
        if (!['tabletop', 'stepup'].includes(F.type)) continue;
        const s = F.s0 + F.len - 4, p = t.sample(s), hw = t.at(T.hw, s);
        for (const side of [-1, 1]) for (const ds of [0, 1.1]) {
          const d = side * (hw + 3.2);
          const pp = t.sample(s + ds);
          bale(pp.x + Math.sin(pp.heading) * d, pp.z + Math.cos(pp.heading) * d, pp.heading);
        }
      }
      // around the gate towers
      {
        const s = T.intS(0), p = t.sample(s), hw = t.at(T.hw, s) + 1.6;
        for (const side of [-1, 1]) for (const o of [-1.2, 1.2]) {
          const d = side * (hw - 0.9);
          bale(p.x + Math.cos(p.heading) * o + Math.sin(p.heading) * d, p.z - Math.sin(p.heading) * o + Math.cos(p.heading) * d, p.heading);
        }
      }
      if (bales.length) {
        const g = roundedBox(1.05, 0.48, 0.52, 0.07, 2);
        const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i));
        const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: this.misc.straw, roughness: 0.95 }), bales.length);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
        bales.forEach((b, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.heading); im.setMatrixAt(i, m4.compose(ps.set(b.x, b.y, b.z), q, sc)); });
        im.castShadow = true; im.receiveShadow = true; im.name = 'hay-bales';
        im.frustumCulled = false; // knocked bales move: the whole-track instance bound is not recomputed
        this.group.add(im);
        this._baleFx = { im, items: baleItems, active: [] };
      }
      this.baleCount = bales.length;
    }
    // ── marker posts along the fire road & hill climb ──
    {
      const posts = [];
      const fr = T.sections.find((S) => S.id === 'fireroad');
      if (fr) for (let s = fr.s0; s < fr.s1; s += 25) for (const side of [-1, 1]) {
        const p = t.sample(s), d = side * (t.at(T.hw, s) + 2.6);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        posts.push(toWorld(merge([boxAt(0.1, 1.1, 0.1, 0, 0.45, 0, 0xe9e5dc), boxAt(0.105, 0.12, 0.105, 0, 0.82, 0, side > 0 ? 0xd92020 : 0xf0f0f0)]), x, this.heightNoBumps(x, z), z, p.heading));
      }
      const h = T.hill;
      for (let s = 8; s < h.length; s += 20) for (const side of [-1, 1]) {
        const p = h.sample(s), d = side * (T.hillHW + 2.2);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        posts.push(toWorld(merge([boxAt(0.05, 1.0, 0.05, 0, 0.4, 0, 0xc9a56b), boxAt(0.02, 0.3, 0.4, 0, 0.75, 0.2, 0xffd400)]), x, this.heightNoBumps(x, z), z, p.heading));
      }
      // hill-climb summit flag
      {
        const top = T.hillClimb.top;
        posts.push(merge([cylAt(0.04, 0.05, 5, top.x + 3, top.y + 2.5, top.z, 0xdddddd), boxAt(0.02, 0.9, 1.4, top.x + 3, top.y + 4.5, top.z + 0.7, 0xd92020)]));
      }
      if (posts.length) plain.push(merge(posts));
    }
    // ── merge & add ──
    if (plain.length) {
      const pm = new THREE.Mesh(merge(plain), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }));
      pm.castShadow = true; pm.receiveShadow = true; pm.name = 'track-props';
      this.group.add(pm);
    }
    if (bannerGeos.length && B) {
      const bm = new THREE.Mesh(merge(bannerGeos.map((g) => { const n = g.index ? g.toNonIndexed() : g; return n; })), new THREE.MeshStandardMaterial({ map: B.tex, roughness: 0.65, side: THREE.DoubleSide }));
      bm.castShadow = true; bm.name = 'banners';
      this.group.add(bm);
    }
  }

  // ───────────────────────── paddock ─────────────────────────
  _buildPaddock() {
    const T = this.track, Pd = T.paddockRect, y0 = T.startH;
    const plain = [], glass = [];
    const gy = (x, z) => this.heightNoBumps(x, z);
    const at = (g, x, z, yaw = 0, dy = 0) => g.rotateY(yaw).translate(x, gy(x, z) + dy, z);
    const cx = (Pd.x0 + Pd.x1) / 2, cz = (Pd.z0 + Pd.z1) / 2;
    // van: facing +x, parked along the back of the paddock
    const van = (x, z, yaw, color) => {
      const parts = [], gl = [];
      const L = 5.4, W = 2.0;
      const body = roundedBox(L - 1.0, 2.15, W, 0.14, 2).translate(-0.5, 1.35, 0);
      parts.push(prep(body, color));
      const cab = roundedBox(1.3, 1.25, W, 0.18, 2).translate(L / 2 - 0.85, 0.95, 0);
      parts.push(prep(cab, color));
      // bonnet slope + windscreen
      const ws = new THREE.PlaneGeometry(1.6, 0.95).rotateY(Math.PI / 2).rotateZ(-0.5).translate(L / 2 - 0.95, 1.95, 0);
      gl.push(prep(ws, 0x223038));
      for (const sd of [-1, 1]) {
        gl.push(prep(new THREE.PlaneGeometry(0.8, 0.62).rotateY(sd > 0 ? 0 : Math.PI).translate(L / 2 - 1.45, 1.92, sd * (W / 2 + 0.005)), 0x223038));
        parts.push(boxAt(0.02, 1.7, 0.01, -0.2, 1.35, sd * (W / 2 + 0.006), 0x9a9a9a)); // sliding-door seam
        parts.push(boxAt(0.2, 0.12, 0.25, L / 2 - 1.55, 1.95, sd * (W / 2 + 0.1), 0x222222)); // mirror
      }
      parts.push(boxAt(0.22, 0.28, W + 0.04, L / 2 - 0.15, 0.45, 0, 0x2a2a2a)); // bumper
      parts.push(boxAt(0.22, 0.28, W + 0.04, -L / 2 + 0.55, 0.45, 0, 0x2a2a2a));
      for (const sd of [-1, 1]) parts.push(boxAt(0.05, 0.16, 0.3, L / 2 - 0.2, 0.85, sd * 0.7, 0xfff4d0)); // lights
      parts.push(boxAt(0.05, 0.5, 1.9, L / 2 - 0.24, 0.85, 0, 0x1c1c1c)); // grille
      parts.push(boxAt(3.6, 0.06, 1.8, -0.6, 2.47, 0, 0x333333)); // roof rack
      for (const [wx, wz] of [[L / 2 - 1.2, 1], [L / 2 - 1.2, -1], [-L / 2 + 1.25, 1], [-L / 2 + 1.25, -1]]) {
        parts.push(cylAt(0.36, 0.36, 0.26, wx, 0.36, wz * (W / 2 - 0.1), 0x1a1a1a, 16, Math.PI / 2));
        parts.push(cylAt(0.2, 0.2, 0.27, wx, 0.36, wz * (W / 2 - 0.1), 0xb0b0b0, 12, Math.PI / 2));
      }
      // team stripe
      for (const sd of [-1, 1]) parts.push(boxAt(L - 1.2, 0.22, 0.01, -0.4, 1.2, sd * (W / 2 + 0.008), 0xd22020));
      plain.push(at(merge(parts), x, z, yaw));
      glass.push(at(merge(gl), x, z, yaw));
      this._addObstacle(x - Math.cos(yaw) * 0.2, z + Math.sin(yaw) * 0.2, 1, 'van', { shape: 'box', hx: 2.75, hz: 1.05, yaw, height: 2.5 });
    };
    van(Pd.x0 + 12, Pd.z0 + 4, 0, 0xf2f2f2);
    van(Pd.x0 + 30, Pd.z0 + 4, 0, 0x2a4f9c);
    // gazebo tents
    const tent = (x, z, size, color, yaw = 0) => {
      const parts = [];
      const h = 2.3, s = size / 2;
      for (const [a, b] of [[-s, -s], [s, -s], [-s, s], [s, s]]) parts.push(boxAt(0.05, h, 0.05, a, h / 2, b, 0xcfcfcf));
      const roof = new THREE.ConeGeometry(size * 0.72, 0.9, 4, 1).rotateY(Math.PI / 4).translate(0, h + 0.45, 0);
      parts.push(prep(roof, color));
      for (const [a, b, w, d] of [[0, -s, size, 0.02], [0, s, size, 0.02], [-s, 0, 0.02, size], [s, 0, 0.02, size]]) parts.push(boxAt(w || 0.02, 0.32, d || 0.02, a, h - 0.12, b, color));
      plain.push(at(merge(parts), x, z, yaw));
      // the gazebo stands on four thin legs: ride under it (2.3 m), bump a leg
      for (const [a, b] of [[-s, -s], [s, -s], [-s, s], [s, s]]) {
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        this._addObstacle(x + a * c + b * sn, z - a * sn + b * c, 0.06, 'tent', { height: h });
      }
    };
    tent(Pd.x0 + 12, cz + 6, 3, 0xd22020);
    tent(Pd.x0 + 30, cz + 6, 3, 0x2a4f9c);
    tent(Pd.x1 - 14, cz, 5, 0xf2f2f2);
    // workshop clutter under the tents
    const clutter = (x, z, accent) => {
      const parts = [];
      // bike stand (box stand) + tool chest + table + chairs + tyres + jerrycan
      parts.push(boxAt(0.36, 0.04, 0.36, 0, 0.42, 0, 0x2a2a2a), boxAt(0.04, 0.4, 0.36, -0.16, 0.2, 0, 0x2a2a2a), boxAt(0.04, 0.4, 0.36, 0.16, 0.2, 0, 0x2a2a2a));
      parts.push(boxAt(0.6, 0.9, 0.45, -1.0, 0.45, -1.0, 0xc01818), boxAt(0.62, 0.04, 0.47, -1.0, 0.92, -1.0, 0x333333));
      for (let k = 0; k < 4; k++) parts.push(boxAt(0.5, 0.02, 0.01, -1.0, 0.18 + k * 0.2, -0.77, 0xd0d0d0));
      parts.push(boxAt(1.4, 0.04, 0.7, 0.9, 0.74, -0.9, 0xe6e6e6));
      for (const [a, b] of [[0.3, -1.15], [1.5, -1.15], [0.3, -0.65], [1.5, -0.65]]) parts.push(boxAt(0.03, 0.72, 0.03, a, 0.36, b, 0x999999));
      for (const [a, b] of [[0.6, 0.9], [1.4, 0.8]]) {
        parts.push(boxAt(0.45, 0.04, 0.45, a, 0.45, b, accent), boxAt(0.45, 0.5, 0.04, a, 0.7, b + 0.22, accent));
        for (const o of [-0.2, 0.2]) parts.push(boxAt(0.02, 0.45, 0.5, a + o, 0.22, b, 0x555555, 0, 0.5));
      }
      for (let k = 0; k < 3; k++) {
        const g = new THREE.TorusGeometry(0.3, 0.1, 8, 16).rotateX(Math.PI / 2).translate(-1.1, 0.1 + k * 0.2, 0.9);
        parts.push(prep(g, 0x1b1b1b));
      }
      parts.push(boxAt(0.18, 0.45, 0.34, 0.2, 0.23, 1.25, 0xc81e1e));
      plain.push(at(merge(parts), x, z));
    };
    clutter(Pd.x0 + 12, cz + 6, 0x333333);
    clutter(Pd.x0 + 30, cz + 6, 0x1d3d7a);
    // parked dirt bikes on box stands (simple but correctly proportioned: 21"/18" wheels,
    // ~1.48 m wheelbase, raked fork, tall seat) in team colours
    const dirtBike = (x, z, yaw, color, { stand = true, dy = 0 } = {}) => {
      const parts = [];
      const lift = stand ? 0.07 : 0;
      const rF = 0.345, rR = 0.325, wb = 1.48, rake = 0.47;
      const wheel = (wx, r) => {
        parts.push(prep(new THREE.TorusGeometry(r - 0.045, 0.05, 8, 22).translate(wx, r + lift, 0), 0x161616));
        parts.push(prep(new THREE.TorusGeometry(r - 0.1, 0.012, 4, 22).translate(wx, r + lift, 0), 0xb8b8b8));
        parts.push(cylAt(0.05, 0.05, 0.14, wx, r + lift, 0, 0x9a9a9a, 10, Math.PI / 2));
        // laced spokes (crossing pairs)
        for (let k = 0; k < 9; k++) parts.push(boxAt(0.006, 2 * (r - 0.1), 0.006, wx, r + lift, (k % 2 ? 1 : -1) * 0.025, 0xa8a8a8, 0, 0, (k / 9) * Math.PI));
      };
      wheel(0, rR); wheel(wb, rF);
      const hy = rF + lift; // axle heights
      // fork: two legs from the axle up the steering axis
      const forkLen = 0.95;
      for (const sd of [-0.09, 0.09]) {
        const g = new THREE.CylinderGeometry(0.024, 0.026, forkLen, 8).translate(0, forkLen / 2, 0).rotateZ(rake).translate(wb, hy, sd);
        parts.push(prep(g, 0x1c1c1c));
      }
      const headX = wb - Math.sin(rake) * forkLen, headY = hy + Math.cos(rake) * forkLen;
      // handlebar
      parts.push(cylAt(0.011, 0.011, 0.8, headX - 0.03, headY + 0.08, 0, 0x3a3a3a, 6, Math.PI / 2));
      // frame: backbone, down tube, cradle, swingarm
      const tube = (x0, y0, x1, y1, r, c) => {
        const L = Math.hypot(x1 - x0, y1 - y0);
        const g = new THREE.CylinderGeometry(r, r, L, 6).rotateZ(-Math.atan2(x1 - x0, y1 - y0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
        parts.push(prep(g, c));
      };
      tube(headX, headY - 0.05, 0.42, headY - 0.12, 0.03, 0x2a2a2a);
      tube(headX, headY - 0.1, 0.72, 0.36 + lift, 0.028, 0x2a2a2a);
      tube(0.72, 0.36 + lift, 0.42, 0.34 + lift, 0.025, 0x2a2a2a);
      tube(0.42, 0.34 + lift, 0.42, headY - 0.12, 0.028, 0x2a2a2a);
      tube(0.42, 0.42 + lift, 0, rR + lift, 0.03, 0x8f8f8f); // swingarm
      // engine block + cylinder
      parts.push(prep(roundedBox(0.42, 0.34, 0.3, 0.05, 1).translate(0.62, 0.5 + lift, 0), 0x5a5a5a));
      parts.push(boxAt(0.16, 0.26, 0.2, 0.74, 0.76 + lift, 0, 0x6a6a6a, 0, 0, -0.25));
      // tank, seat, side panels, fenders, number plate
      parts.push(prep(roundedBox(0.52, 0.22, 0.34, 0.08, 2).translate(0.86, headY - 0.02, 0), color));
      parts.push(prep(roundedBox(0.78, 0.1, 0.26, 0.04, 1).translate(0.3, headY + 0.02, 0), 0x151515));
      parts.push(prep(roundedBox(0.34, 0.2, 0.32, 0.04, 1).translate(0.28, headY - 0.14, 0), 0xf2f2f2));
      parts.push(boxAt(0.62, 0.025, 0.14, -0.12, headY - 0.02, 0, color, 0, 0, -0.18)); // rear fender
      parts.push(boxAt(0.5, 0.02, 0.12, wb + 0.05, hy + rF + 0.12, 0, color, 0, 0, 0.12)); // front fender
      parts.push(boxAt(0.04, 0.24, 0.26, headX + 0.1, headY - 0.05, 0, 0xf2f2f2, 0, 0, -0.35)); // number plate
      // exhaust: header + silencer on the right
      tube(0.85, 0.62 + lift, 0.55, 0.45 + lift, 0.022, 0x8c8c8c);
      const sil = new THREE.CylinderGeometry(0.055, 0.05, 0.5, 10).rotateZ(Math.PI / 2 - 0.2).translate(0.02, headY - 0.18, 0.15);
      parts.push(prep(sil, 0xc8c8c8));
      if (stand) parts.push(boxAt(0.3, 0.45, 0.3, 0.55, 0.22, 0, 0x2a2a2a));
      plain.push(at(merge(parts).translate(-wb / 2, 0, 0), x, z, yaw, dy));
      this._addObstacle(x, z, 0.8, 'bike');
    };
    const bikeCols = [0xd22020, 0xffd400, 0x2a4f9c, 0xf2f2f2, 0xd22020, 0x2a4f9c];
    // two in front of each team tent, two more under the big tent
    dirtBike(Pd.x0 + 10.5, cz + 2.0, 0.4, bikeCols[0]);
    dirtBike(Pd.x0 + 14, cz + 2.4, -0.3, bikeCols[1]);
    dirtBike(Pd.x0 + 28.5, cz + 2.0, 0.25, bikeCols[2]);
    dirtBike(Pd.x0 + 32, cz + 2.4, -0.2, bikeCols[3]);
    dirtBike(Pd.x1 - 22, cz + 9, Math.PI / 2 + 0.2, bikeCols[4]);
    dirtBike(Pd.x1 - 26, cz + 9, Math.PI / 2 - 0.15, bikeCols[5]);
    // open trailer behind the white van with a bike strapped on it
    {
      const tx = Pd.x0 + 4.5, tz = Pd.z0 + 4;
      const parts = [boxAt(2.6, 0.08, 1.5, 0, 0.55, 0, 0x777777), boxAt(1.4, 0.06, 0.08, 1.95, 0.45, 0, 0x555555)];
      for (const sd of [-1, 1]) {
        parts.push(cylAt(0.28, 0.28, 0.18, 0.1, 0.28, sd * 0.85, 0x1a1a1a, 14, Math.PI / 2));
        parts.push(boxAt(0.7, 0.05, 0.25, 0.1, 0.6, sd * 0.85, 0x444444));
        parts.push(boxAt(2.6, 0.18, 0.04, 0, 0.68, sd * 0.75, 0x9a9a9a));
      }
      plain.push(at(merge(parts), tx, tz, 0));
      dirtBike(tx, tz, 0, 0xff6a00, { stand: false, dy: 0.59 });
    }
    // camping chairs & a cool box by the blue tent, a parasol by race control
    {
      const chair = (x, z, yaw, c) => plain.push(at(merge([
        boxAt(0.5, 0.04, 0.45, 0, 0.42, 0, c), boxAt(0.5, 0.5, 0.04, 0, 0.68, -0.22, c, 0, -0.2),
        ...[[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]].map(([a, b]) => boxAt(0.025, 0.44, 0.025, a, 0.21, b, 0x333333)),
      ]), x, z, yaw));
      chair(Pd.x0 + 33.5, cz + 7.5, 2.6, 0x1d3d7a); chair(Pd.x0 + 34.6, cz + 6.2, 2.0, 0x1d3d7a);
      chair(Pd.x0 + 15.5, cz + 7.5, 2.8, 0x333333);
      plain.push(at(merge([boxAt(0.6, 0.4, 0.38, 0, 0.2, 0, 0xffffff), boxAt(0.62, 0.08, 0.4, 0, 0.44, 0, 0x1d6fd0)]), Pd.x0 + 34, cz + 8.6, 0.3));
    }
    // race control table & chairs under the big tent
    plain.push(at(merge([boxAt(2.2, 0.05, 0.8, 0, 0.75, 0, 0xffffff), boxAt(2.1, 0.7, 0.03, 0, 0.38, 0.38, 0xd22020), boxAt(0.5, 0.35, 0.3, -0.4, 0.95, 0, 0x222222)]), Pd.x1 - 14, cz + 1));
    // feather flags
    const flag = (x, z, color) => {
      const parts = [cylAt(0.02, 0.025, 4.2, 0, 2.1, 0, 0x8a8a8a, 6)];
      const g = new THREE.PlaneGeometry(0.7, 3.0, 1, 6);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const yy = p.getY(i); p.setX(i, p.getX(i) + 0.35 + 0.12 * Math.sin((yy + 1.5) * 1.3) - 0.15 * ((yy + 1.5) / 3) ** 2); }
      g.translate(0, 2.55, 0);
      parts.push(prep(g, color));
      plain.push(at(merge(parts), x, z, rng() * 6.28));
    };
    const rng = mulberry32(this.seed + 808);
    [[Pd.x0 + 3, Pd.z1 - 1, 0xd22020], [Pd.x0 + 21, Pd.z1 - 1, 0xffd400], [Pd.x0 + 40, Pd.z1 - 1, 0x2a4f9c], [Pd.x1 - 4, Pd.z1 - 1, 0xd22020]].forEach(([x, z, c]) => flag(x, z, c));
    // portable toilet (of course)
    plain.push(at(merge([boxAt(1.1, 2.2, 1.1, 0, 1.1, 0, 0x2c6fc0), boxAt(1.2, 0.08, 1.2, 0, 2.24, 0, 0xe8e8e8), boxAt(0.02, 1.7, 0.8, 0.56, 0.95, 0, 0x255fa6)]), Pd.x1 - 3, Pd.z0 + 3));
    // traffic cones at the jump-park entrance
    const R = T.parkRect;
    for (let k = 0; k < 6; k++) {
      const x = lerp(R.x0 + 60, R.x0 + 110, k / 5), z = R.z1 + 6;
      plain.push(at(merge([prep(new THREE.ConeGeometry(0.16, 0.5, 12).translate(0, 0.27, 0), 0xff5a00), boxAt(0.34, 0.03, 0.34, 0, 0.015, 0, 0x222222), prep(new THREE.CylinderGeometry(0.09, 0.115, 0.08, 12).translate(0, 0.3, 0), 0xffffff)]), x, z));
    }
    // jump-park sign
    {
      const x = R.x0 + 85, z = R.z1 + 8;
      plain.push(at(merge([boxAt(0.1, 2.4, 0.1, 0, 1.2, -1.2, 0x6d5338), boxAt(0.1, 2.4, 0.1, 0, 1.2, 1.2, 0x6d5338), boxAt(0.08, 0.8, 2.8, 0, 2.1, 0, 0xffd400)]), x, z, Math.PI / 2));
    }
    // jump park: half-buried marker tyres around the edge, stakes at every take-off
    {
      const tyre = (x, z, c) => plain.push(at(prep(new THREE.TorusGeometry(0.33, 0.13, 6, 14).rotateX(Math.PI / 2), c), x, z, 0, 0.02));
      let k = 0;
      const edge = (x0, z0, x1, z1) => {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 9);
        for (let i = 0; i <= n; i++, k++) tyre(lerp(x0, x1, i / n), lerp(z0, z1, i / n), k % 2 ? 0xf2f2ee : 0xffc81e);
      };
      const m = 2;
      edge(R.x0 + m, R.z0 + m, R.x1 - m, R.z0 + m); edge(R.x0 + m, R.z1 - m, R.x1 - m, R.z1 - m);
      edge(R.x0 + m, R.z0 + m, R.x0 + m, R.z1 - m); edge(R.x1 - m, R.z0 + m, R.x1 - m, R.z1 - m);
      const stake = (x, z, c) => plain.push(at(merge([cylAt(0.03, 0.03, 1.2, 0, 0.6, 0, 0xf4f4f0, 6), boxAt(0.02, 0.22, 0.3, 0, 1.08, 0.15, c)]), x, z));
      for (const p of T.pads) {
        if (p.kind === 'berm') continue;
        const lx = p.kind === 'rollers' ? 0 : p.up;
        for (const sd of [-1, 1]) {
          const lz = sd * (p.hw + 2.2);
          // local (lx along heading, lz right) → world
          const x = p.x + lx * p.cos + lz * p.sin, z = p.z - lx * p.sin + lz * p.cos;
          stake(x, z, sd < 0 ? 0xff5a00 : 0x1e5fd0);
        }
      }
    }
    void y0;
    const pm = new THREE.Mesh(merge(plain), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }));
    pm.castShadow = true; pm.receiveShadow = true; pm.name = 'paddock';
    const gm = new THREE.Mesh(merge(glass), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.6, side: THREE.DoubleSide }));
    gm.name = 'paddock-glass';
    this.group.add(pm, gm);
  }

  // ───────────────────────── sky & lights ─────────────────────────
  _buildSkyAndLights(renderer) {
    const L = LIGHT_PRESETS[this.presetName];
    const elev = THREE.MathUtils.degToRad(L.elev), azim = THREE.MathUtils.degToRad(L.azim);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - elev, azim);
    this.sunDir = sunDir;
    const sky = new Sky();
    sky.scale.setScalar(9000);
    const u = sky.material.uniforms;
    u.turbidity.value = L.turbidity;
    u.rayleigh.value = L.rayleigh;
    u.mieCoefficient.value = L.mie;
    u.mieDirectionalG.value = L.mieG;
    u.sunPosition.value.copy(sunDir);
    if (u.cloudCoverage) { u.cloudCoverage.value = L.clouds; u.cloudDensity.value = 0.55; u.cloudScale.value = 0.00022; u.cloudElevation.value = 0.55; }
    sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', `gl_FragColor = vec4( texColor * ${L.skyGain.toFixed(3)}, 1.0 );`);
    sky.name = 'sky';
    sky.frustumCulled = false;
    // remember the rendering camera: tree LOD follows the camera (trackside / free cams), not just the bike
    sky.onBeforeRender = (r, sc, cam) => { (this._camPos || (this._camPos = new THREE.Vector3())).setFromMatrixPosition(cam.matrixWorld); };
    this.sky = sky;
    this.group.add(sky);

    this.fogColor = new THREE.Color(L.fog);
    this.fog = new THREE.Fog(this.fogColor, L.fogNear, L.fogFar);

    if (renderer) {
      try {
        const pm = new THREE.PMREMGenerator(renderer);
        const envScene = new THREE.Scene();
        const sky2 = new Sky();
        sky2.scale.setScalar(1000);
        for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = u[k].value;
        sky2.material.uniforms.sunPosition.value.copy(sunDir);
        if (sky2.material.uniforms.cloudCoverage) sky2.material.uniforms.cloudCoverage.value = L.clouds;
        sky2.material.fragmentShader = sky.material.fragmentShader;
        envScene.add(sky2);
        const gd = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: L.env }));
        gd.position.y = -20;
        envScene.add(gd);
        this.envRT = pm.fromScene(envScene, 0.02, 1, 2000);
        this.envMap = this.envRT.texture;
        pm.dispose();
        sky2.geometry.dispose(); sky2.material.dispose(); gd.geometry.dispose(); gd.material.dispose();
      } catch (e) {
        console.warn('[world] environment map failed', e);
      }
    }

    const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI);
    hemi.name = 'hemi';
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(L.sun, L.sunI);
    sun.name = 'sun';
    sun.castShadow = true;
    const S = 30;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 500 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
    this.sun = sun;
    this.hemi = hemi;
    this.group.add(sun, sun.target);
    this._shadowTexel = (2 * S) / 2048;
  }

  _buildTrackCams() {
    // trackside camera spots: every ~70 m on the outside of the trail + at each jump
    this.trackCams = [];
    const rng = mulberry32(this.seed + 404);
    const T = this.track, t = this.trail;
    const spot = (s, side, dist, hgt) => {
      const p = t.sample(s);
      const d = side * (t.at(T.hw, s) + dist);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      const y = this.height(x, z) + hgt;
      this.trackCams.push({ s, pos: new THREE.Vector3(x, y, z) });
    };
    for (let s = 20; s < t.length; s += 60 + rng() * 25) {
      const k = t.at(t.kappa, s);
      const side = Math.abs(k) > 1 / 300 ? (k < 0 ? -1 : 1) : (rng() < 0.5 ? -1 : 1);
      spot(s, side, 7 + rng() * 6, 1.6 + rng() * 1.8);
    }
    for (const F of this.features) if (['tabletop', 'stepup', 'whoops', 'puddle'].includes(F.type)) spot(F.s0 + F.len * 0.5, rng() < 0.5 ? -1 : 1, 9, 1.4);
  }

  /** A bale was hit (props.js break → onBreak): it tumbles away in the bike's direction of travel. */
  _knockBale(p, info) {
    const F = this._baleFx, it = F?.items.get(p.id);
    if (!it) return;
    // shoved along the contact normal at the approach speed (a 20 kg bale vs 190 kg of bike + rider),
    // plus a little of the bike's sliding speed along its face
    const vx = info?.vx || 0, vz = info?.vz || 0, nx = info?.nx || 0, nz = info?.nz || 0, vn = Math.max(0, info?.vn || 0);
    const vt = vx * nx + vz * nz;
    let bx = -nx * vn * 1.05 + (vx - vt * nx) * 0.3, bz = -nz * vn * 1.05 + (vz - vt * nz) * 0.3;
    let v = Math.hypot(bx, bz);
    if (v < 0.3) { bx = Math.cos(it.yaw) * 0.3; bz = -Math.sin(it.yaw) * 0.3; v = 0.3; }
    Object.assign(it, {
      t: 0, rest: 0, px: it.x, pz: it.z, py: 0, ax: bz / v, az: -bx / v, ang: 0,
      vx: bx, vz: bz, vy: 0.8 + 0.12 * v, w: Math.min(9, v * 0.9),
    });
    if (!F.active.includes(it)) F.active.push(it);
  }

  /** Per-frame bale tumble + quiet put-back (6 s after it stops, once the bike is 45 m away). */
  _updateBales(dt, focus) {
    const F = this._baleFx;
    if (!F || !F.active.length || !(dt > 0)) return;
    const m4 = (F._m4 ||= new THREE.Matrix4()), qy = (F._qy ||= new THREE.Quaternion()), qt = (F._qt ||= new THREE.Quaternion());
    const ax = (F._ax ||= new THREE.Vector3()), ps = (F._ps ||= new THREE.Vector3()), up = (F._up ||= new THREE.Vector3()), one = (F._one ||= new THREE.Vector3(1, 1, 1));
    const Y = (F._Y ||= new THREE.Vector3(0, 1, 0));
    for (let i = F.active.length - 1; i >= 0; i--) {
      const it = F.active[i];
      it.t += dt;
      let back = false;
      if (it.rest > 6 && focus && Math.hypot(focus.x - it.x, focus.z - it.z) > 45) {
        back = true; it.px = it.x; it.pz = it.z; it.py = 0; it.ang = 0;
        this.propReg.restore(it.id);
        F.active.splice(i, 1);
      } else {
        // ballistic hop, then a sliding / rolling stop on the ground, settling flat on a face
        const ground = it.py <= 0 && it.vy <= 0;
        if (!ground) { it.vy -= 9.81 * dt; it.py += it.vy * dt; if (it.py < 0) { it.py = 0; it.vy = Math.abs(it.vy) > 1.2 ? -it.vy * 0.25 : 0; } }
        const hv = Math.hypot(it.vx, it.vz);
        if (ground && hv > 0) { const k = Math.max(0, hv - 6 * dt) / hv; it.vx *= k; it.vz *= k; }
        it.px += it.vx * dt; it.pz += it.vz * dt;
        it.w *= Math.exp(-dt * (ground ? 4 : 0.3));
        it.ang += it.w * dt;
        if (ground && it.w < 1.5) { const tgt = Math.round(it.ang / (Math.PI / 2)) * (Math.PI / 2); it.ang += (tgt - it.ang) * Math.min(1, dt * 6); }
        it.rest = hv < 0.05 && ground ? it.rest + dt : 0;
      }
      const gy = this.heightNoBumps(it.px, it.pz);
      qt.setFromAxisAngle(ax.set(it.ax || 0, 0, it.az || 0).normalize().lengthSq() > 0 ? ax : Y, back ? 0 : it.ang);
      for (let k = 0; k < it.stack; k++) {
        qy.setFromAxisAngle(Y, it.yaw);
        qy.premultiply(qt);
        up.set(0, 0.25 + k * 0.48, 0).applyQuaternion(qt);
        ps.set(it.px, (back ? it.y0 : gy) + it.py, it.pz).add(up);
        F.im.setMatrixAt(it.first + k, m4.compose(ps, qy, one));
      }
    }
    F.im.instanceMatrix.needsUpdate = true;
  }

  // ───────────────────────── per-frame ─────────────────────────
  /** Per-frame: shadow camera on the bike, grass bending, clouds, water, tree LOD. */
  update(dt, focus) {
    this._time = (this._time || 0) + (dt || 0);
    if (!focus) return;
    this._updateBales(dt, focus);
    if (this.sun) {
      const t = this._shadowTexel;
      const fx = Math.round(focus.x / t) * t, fz = Math.round(focus.z / t) * t;
      this.sun.target.position.set(fx, focus.y, fz);
      this.sun.position.set(fx, focus.y, fz).addScaledVector(this.sunDir, 200);
      this.sun.target.updateMatrixWorld();
    }
    if (this._grassU) { this._grassU.uTime.value = this._time; this._grassU.uBike.value.set(focus.x, focus.y, focus.z); }
    if (this.sky?.material.uniforms.time) this.sky.material.uniforms.time.value = this._time;
    if (this.waterMat?.normalMap) this.waterMat.normalMap.offset.set(this._time * 0.03, this._time * 0.045);
    if (this._trees && this._treeFocus) {
      const lf = this._camPos || focus;
      const dx = lf.x - this._treeFocus.x, dz = lf.z - this._treeFocus.z;
      if (dx * dx + dz * dz > 64) this._rebucketTrees(lf);
    }
  }

  /**
   * Camera view cut through the trees (VIEW_CUT_GLSL): `target` = the point to keep visible (bike /
   * rider centre), null switches it off. R0 lens radius, R1 radius at the bike, margin = where the
   * cut ends in front of the bike (m).
   */
  setViewCut(target, { r0 = 1.4, r1 = 1.8, margin = 0.4 } = {}) {
    const U = this._cutU;
    if (!U) return;
    if (!target) { U.uCutP.value.w = 0; return; }
    U.uCutB.value.copy(target);
    U.uCutP.value.set(r0, r1, margin, 1);
  }

  /** True while the camera view cut is active (foliage between lens and rider is dissolved). */
  get viewCut() { return !!(this._cutU && this._cutU.uCutP.value.w > 0.5); }

  /** Minimap outline data (x,z pairs) + extras. */
  mapData(step = 6) { return this.track.mapData(step); }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      if (o.isLight) o.dispose?.();
    });
    for (const t of [this.foliageTex, ...Object.values(this.groundTex || {}), ...Object.values(this.misc || {}), this._banner?.tex, this.holeMask?.tex]) t?.dispose?.();
    this.envRT?.dispose();
  }
}

export { TRAIL_W };
