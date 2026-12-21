import { makeGroundTextures, makeFoliageAtlas, makeMiscTextures } from './world-textures.js';

self.onmessage = ({ data: seed }) => {
  const ground = makeGroundTextures(seed);
  const foliage = makeFoliageAtlas(seed);
  const misc = makeMiscTextures(seed);
  const pixels = [...Object.values(ground), foliage, ...Object.values(misc)];
  self.postMessage({ ground, foliage, misc }, pixels.map(p => p.data.buffer));
};
