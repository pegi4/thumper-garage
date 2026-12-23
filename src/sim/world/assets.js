// Photo textures of the ride world (CC0 sources and bakes: assets/CREDITS.md). Runs in the texture worker:
// the images decode off the main thread and travel to it as ImageBitmaps. Every URL is written out so
// Vite can hash the files. Low quality loads the half-size set.
// The ride never waits for the network: a small sheet of all ten pictures is part of the worker script itself,
// and each full picture replaces its small copy whenever it arrives.
import starterUrl from './assets/starter.webp?inline';

const URLS = {
  low: {
    grass: new URL('./assets/grass-lo.webp', import.meta.url), dirt: new URL('./assets/dirt-lo.webp', import.meta.url),
    gravel: new URL('./assets/gravel-lo.webp', import.meta.url), rock: new URL('./assets/rock-lo.webp', import.meta.url),
    litter: new URL('./assets/litter-lo.webp', import.meta.url), foliage: new URL('./assets/foliage-lo.webp', import.meta.url),
    trees: new URL('./assets/trees-lo.webp', import.meta.url), cards: new URL('./assets/grass-cards-lo.webp', import.meta.url),
    sky: new URL('./assets/sky-lo.webp', import.meta.url), mountains: new URL('./assets/mountains-lo.webp', import.meta.url),
  },
  high: {
    grass: new URL('./assets/grass-hi.webp', import.meta.url), dirt: new URL('./assets/dirt-hi.webp', import.meta.url),
    gravel: new URL('./assets/gravel-hi.webp', import.meta.url), rock: new URL('./assets/rock-hi.webp', import.meta.url),
    litter: new URL('./assets/litter-hi.webp', import.meta.url), foliage: new URL('./assets/foliage-hi.webp', import.meta.url),
    trees: new URL('./assets/trees-hi.webp', import.meta.url), cards: new URL('./assets/grass-cards-hi.webp', import.meta.url),
    sky: new URL('./assets/sky-hi.webp', import.meta.url), mountains: new URL('./assets/mountains-hi.webp', import.meta.url),
  },
};
// What the rider sees first comes first; three at a time keeps a slow line from finishing everything at the very end.
const ORDER = ['dirt', 'cards', 'trees', 'grass', 'foliage', 'sky', 'gravel', 'mountains', 'litter', 'rock'];
/** Cells of the starter sheet [x, y, w, h] (tools/asset-pipeline/world/pack_starter.py reads this table). */
const STARTER = {
  "foliage": [0, 0, 192, 192], "trees": [192, 0, 240, 192], "mountains": [0, 192, 128, 128], "cards": [128, 192, 128, 64],
  "grass": [264, 200, 64, 64], "dirt": [344, 200, 64, 64], "gravel": [424, 200, 64, 64], "rock": [136, 280, 64, 64],
  "litter": [224, 280, 64, 64], "sky": [8, 360, 256, 64]
};
/** Ground layers that share a slope map (world/ground.js). */
const SLOPES = { a: ['dirt', 'gravel'], b: ['grass', 'rock'] };
const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

/** Height map (alpha channel) of a square picture. */
function heightsOf(image) {
  const W = image.width, ctx = new OffscreenCanvas(W, W).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const px = ctx.getImageData(0, 0, W, W).data, h = new Float32Array(W * W);
  for (let i = 0; i < h.length; i++) h[i] = px[i * 4 + 3];
  return h;
}

/** Slopes of two height maps in one RGBA image: (a.x, a.y, b.x, b.y), 0.5 = flat. */
function slopePair(a, b) {
  const W = Math.sqrt(a.length), out = new Uint8ClampedArray(W * W * 4);
  for (const [k, h] of [[0, a], [2, b]]) for (let y = 0; y < W; y++) {
    const up = ((y + W - 1) % W) * W, dn = ((y + 1) % W) * W, row = y * W;
    for (let x = 0; x < W; x++) {
      const l = (x + W - 1) % W, r = (x + 1) % W, i = (row + x) * 4 + k;
      // Sobel: the 8-bit heights are too coarse for a two-tap difference
      out[i] = 128 + (h[up + r] + 2 * h[row + r] + h[dn + r] - h[up + l] - 2 * h[row + l] - h[dn + l]) * 0.32;
      out[i + 1] = 128 + (h[dn + l] + 2 * h[dn + x] + h[dn + r] - h[up + l] - 2 * h[up + x] - h[up + r]) * 0.32;
    }
  }
  return new Uint8Array(out.buffer);
}

/** @returns {Promise<Object<string,ImageBitmap>|null>} small copies of every picture; null = use the procedural set */
export async function starterSet() {
  if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return null;
  try {
    const raw = atob(starterUrl.slice(starterUrl.indexOf(',') + 1)), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const sheet = new Blob([bytes], { type: 'image/webp' });
    return Object.fromEntries(await Promise.all(Object.entries(STARTER).map(async ([name, cell]) => [name, await createImageBitmap(sheet, ...cell, RAW)])));
  } catch (error) {
    console.warn('[world] photo textures unavailable, using the procedural set:', error?.message);
    return null;
  }
}

/** Slope maps need canvas access in the worker and are read by the high-quality ground only. */
export const hasSlopes = (quality) => quality !== 'low' && typeof OffscreenCanvas !== 'undefined';

/**
 * Download the full pictures. onPhoto(name, bitmap) and onSlopes('a' | 'b', size, pixels) run as each one is ready.
 * A picture that fails twice keeps its small copy; the others are not affected.
 */
export async function streamPhotos(quality, onPhoto, onSlopes) {
  const urls = URLS[quality === 'low' ? 'low' : 'high'], queue = [...ORDER], heights = {};
  const load = async (name) => {
    const res = await fetch(urls[name]);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    return createImageBitmap(await res.blob(), RAW);
  };
  const lane = async () => {
    for (let name; (name = queue.shift());) {
      let bitmap = await load(name).catch(() => null);
      if (!bitmap) {
        await new Promise((done) => setTimeout(done, 1500));
        bitmap = await load(name).catch((error) => console.warn('[world] photo texture missing, keeping the small copy:', error?.message));
      }
      if (!bitmap) continue;
      const pair = hasSlopes(quality) && Object.entries(SLOPES).find(([, names]) => names.includes(name));
      if (pair) heights[name] = heightsOf(bitmap);
      onPhoto(name, bitmap);
      const [a, b] = pair ? pair[1].map((n) => heights[n]) : [];
      if (a && b) onSlopes(pair[0], Math.sqrt(a.length), slopePair(a, b));
    }
  };
  await Promise.all([lane(), lane(), lane()]);
}
