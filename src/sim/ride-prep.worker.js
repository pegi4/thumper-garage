// One group at a time. Work in metres in the pivot's local coordinates.
// Weld only to an original vertex, never to another cluster centroid. Bound
// every displacement directly, including on long chains of short edges.
const ERROR = 0.0016;
const CELL = 0.002;
const NORMAL_DOT = 0.96;

function bake(parts) {
  let vertices = 0, indices = 0;
  for (const p of parts) {
    vertices += p.pos.length / 3;
    indices += p.index?.length ?? p.pos.length / 3;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Int16Array(vertices * 3);
  const color = new Uint16Array(vertices * 3);
  const finish = new Uint8Array(vertices * 4);
  const index = new Uint32Array(indices);
  const motion = new Uint8Array(vertices);
  const ends = [];
  let v = 0, k = 0;
  for (const { pos, norm, rgb, tint, params, matrix: m, normalMatrix: n, index: src, omit, pivot, lift = 0, tyre = 0 } of parts) {
    const count = pos.length / 3;
    const remap = new Uint32Array(count);
    let size = 16;
    while (size < count * 2) size *= 2;
    const buckets = new Uint32Array(size);
    for (let i = 0; !omit && i < count; i++) {
      const j = 3 * i;
      const a = pos[j], b = pos[j+1], c = pos[j+2];
      const x = m[0]*a + m[4]*b + m[8]*c + m[12];
      const y = m[1]*a + m[5]*b + m[9]*c + m[13];
      const z = m[2]*a + m[6]*b + m[10]*c + m[14];
      const u = norm[j], w = norm[j+1], t = norm[j+2];
      let nx = n[0]*u + n[3]*w + n[6]*t;
      let ny = n[1]*u + n[4]*w + n[7]*t;
      let nz = n[2]*u + n[5]*w + n[8]*t;
      const len = Math.sqrt(nx*nx + ny*ny + nz*nz) || 1;
      nx /= len; ny /= len; nz /= len;
      // Hash collisions can miss a weld but cannot relax either error bound.
      const hash = (Math.imul(Math.floor(x/CELL),73856093) ^ Math.imul(Math.floor(y/CELL),19349663) ^
        Math.imul(Math.floor(z/CELL),83492791)) & (size-1);
      const old = buckets[hash] - 1;
      if (old >= 0 && !rgb) {
        const h = old * 3;
        const dx = position[h]-x, dy = position[h+1]-y, dz = position[h+2]-z;
        if (dx*dx + dy*dy + dz*dz <= ERROR*ERROR &&
            normal[h]*nx + normal[h+1]*ny + normal[h+2]*nz >= 32767*NORMAL_DOT) {
          remap[i] = old;
          continue;
        }
      }
      buckets[hash] = v + 1;
      const d = 3 * v;
      position[d] = x; position[d+1] = y; position[d+2] = z;
      normal[d] = Math.round(nx*32767); normal[d+1] = Math.round(ny*32767); normal[d+2] = Math.round(nz*32767);
      // The same black floor and tyre shading as the finish shader (materials.js), once per vertex.
      const r = tint[0] * (rgb ? rgb[j] : 1), g = tint[1] * (rgb ? rgb[j+1] : 1), l = tint[2] * (rgb ? rgb[j+2] : 1);
      const peak = Math.max(r, g, l), add = lift > 0 ? Math.sqrt(peak*peak + lift*lift) - peak : 0;
      let gain = 1;
      if (tyre > 0) {
        const e = Math.min(1, Math.max(0, (Math.abs(t) / (Math.sqrt(u*u + w*w + t*t) || 1) - 0.55) / 0.35));
        gain = 1.35 - 0.55 * e*e*(3 - 2*e);
      }
      color[d] = Math.round(65535 * Math.min(1, (r+add)*gain));
      color[d+1] = Math.round(65535 * Math.min(1, (g+add)*gain));
      color[d+2] = Math.round(65535 * Math.min(1, (l+add)*gain));
      finish.set(params, 4*v);
      remap[i] = v++;
    }
    const length = omit ? 0 : src?.length ?? count;
    for (let i = 0; i < length; i += 3) {
      const a = remap[src ? src[i] : i], b = remap[src ? src[i+1] : i+1], c = remap[src ? src[i+2] : i+2];
      if (a === b || a === c || b === c) continue;
      index[k++] = a; index[k++] = b; index[k++] = c;
    }
    motion.fill(pivot, ends.at(-1) ?? 0, v);
    ends.push(v);
  }
  return {
    ends, motion: motion.slice(0,v), position: position.slice(0, v*3), normal: normal.slice(0, v*3),
    color: color.slice(0, v*3), finish: finish.slice(0, v*4),
    index: v < 65535 ? new Uint16Array(index.subarray(0,k)) : index.slice(0,k),
  };
}

self.onmessage = ({ data }) => {
  const result = bake(data);
  self.postMessage(result, [result.position.buffer, result.normal.buffer, result.color.buffer,
    result.finish.buffer, result.index.buffer, result.motion.buffer]);
};
