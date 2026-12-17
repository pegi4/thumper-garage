// Dependency-free GLB JSON-chunk reader shared by bake.mjs and three_check.mjs.
import fs from 'node:fs';

export function readGlbJson(path) {
  const buf = fs.readFileSync(path);
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error(`${path}: not a GLB`);
  const len = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error(`${path}: first chunk is not JSON`);
  return JSON.parse(buf.toString('utf8', 20, 20 + len));
}

/** {name: {extras, mesh:boolean, instanced:boolean}} for every named node. */
export function nodeTable(gltf) {
  const out = {};
  for (const n of gltf.nodes ?? []) {
    if (!n.name) continue;
    out[n.name] = { extras: n.extras ?? {}, mesh: n.mesh !== undefined,
      instanced: !!n.extensions?.EXT_mesh_gpu_instancing };
  }
  return out;
}

export const variantNames = (g) => (g.extensions?.KHR_materials_variants?.variants ?? []).map((v) => v.name);
export const stable = (o) => JSON.stringify(o, Object.keys(o ?? {}).sort());
export function deepEqual(a, b) {
  return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
}
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}
