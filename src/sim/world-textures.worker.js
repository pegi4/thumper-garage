import { makeGroundTextures, makeFoliageAtlas, makeTreeImpostors, makeMiscTextures } from './world-textures.js';
import { hasSlopes, starterSet, streamPhotos } from './world/assets.js';

// First message: everything a ride needs to start ({misc, photos: {images: small copies}} or the procedural set).
// Then {photo} and {slopes} messages while the full pictures arrive, and {done}.
self.onmessage = async ({ data: { seed, quality } }) => {
  const images = await starterSet();
  const misc = makeMiscTextures(seed, !images);
  const pixels = Object.values(misc).map(p => p.data.buffer);
  if (!images) {
    const ground = makeGroundTextures(seed), foliage = makeFoliageAtlas(seed), trees = makeTreeImpostors(seed);
    pixels.push(...[...Object.values(ground), foliage, trees].map(p => p.data.buffer));
    self.postMessage({ misc, ground, foliage, trees, photos: null, done: true }, pixels);
    return;
  }
  self.postMessage({ misc, photos: { images, slopes: hasSlopes(quality) ? {} : null } }, [...pixels, ...Object.values(images)]);
  await streamPhotos(quality,
    (name, image) => self.postMessage({ photo: { name, image } }, [image]),
    (key, size, data) => self.postMessage({ slopes: { key, size, data } }, [data.buffer]));
  self.postMessage({ done: true });
};
