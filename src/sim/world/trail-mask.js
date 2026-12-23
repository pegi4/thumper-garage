// The 2048² ribbon cutout is almost entirely solid tiles. Keep the 32²
// directory in row zero of the same R8 texture. 0 and 255 are constants,
// other bytes address a 64² tile with one neighbour texel on all sides.
// The border preserves hardware bilinear filtering across tile seams.
export function packTrailMask(data) {
  const size = 2048, width = 16 * 66;
  const pages = [], directory = new Uint8Array(1024);
  for (let tile = 0; tile < directory.length; tile++) {
    const x = (tile % 32) * 64, y = (tile >> 5) * 64;
    let empty = true, full = true;
    for (let row = Math.max(0, y - 1); row <= Math.min(size - 1, y + 64); row++) {
      const end = row * size + Math.min(size, x + 65);
      for (let i = row * size + Math.max(0, x - 1); i < end; i++) {
        if (data[i]) empty = false;
        else full = false;
      }
      if (!empty && !full) break;
    }
    if (full) directory[tile] = 255;
    else if (!empty) {
      // A denser future track can still use the original texture.
      if (pages.length === 254) return { data, width: size, height: size };
      directory[tile] = pages.push([x, y]);
    }
  }
  const height = 1 + 66 * Math.ceil(pages.length / 16);
  const atlas = new Uint8Array(width * height);
  atlas.set(directory);
  pages.forEach(([x, y], page) => {
    const offset = (1 + (page >> 4) * 66) * width + (page % 16) * 66;
    for (let j = 0; j < 66; j++) {
      const row = Math.max(0, Math.min(size - 1, y + j - 1)) * size;
      for (let i = 0; i < 66; i++) {
        atlas[offset + j * width + i] = data[row + Math.max(0, Math.min(size - 1, x + i - 1))];
      }
    }
  });
  return { data: atlas, width, height };
}

export const sampleTrailMask = `
  float trailMask(vec2 uv) {
    ivec2 size = textureSize(tHole, 0);
    if (size.x == 2048) return textureLod(tHole, uv, 0.0).r;
    vec2 grid = uv * 32.0;
    ivec2 tile = ivec2(grid);
    float code = texelFetch(tHole, ivec2(tile.y * 32 + tile.x, 0), 0).r;
    if (code == 0.0 || code == 1.0) return code;
    int page = int(code * 255.0 + 0.5) - 1;
    vec2 origin = vec2(page % 16, page / 16) * 66.0 + vec2(1.0, 2.0);
    return textureLod(tHole, (origin + fract(grid) * 64.0) / vec2(size), 0.0).r;
  }`;
