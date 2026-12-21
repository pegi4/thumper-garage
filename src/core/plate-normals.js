// Specialization of the Three.js crease rule for non-indexed extruded plates.
// Many tiny gear teeth share a 1 cm position bucket. Compute each smoothed
// corner once per face and bucket. Keep the original addition order so a dense
// bucket (including repeated corners) still produces the same Float32 normals.
import { BufferAttribute } from 'three';

export function creasePlate(geometry, angle, halfDepth) {
  const pos = geometry.attributes.position.array;
  const count = pos.length / 3;
  const normals = new Float32Array(pos.length);
  const faces = new Float64Array(count);
  const ids = new Uint32Array(count);
  const groups = new Map();
  const offsets = new Uint32Array(count + 1);
  const scale = 100 * (1 + 1e-10);
  const threshold = Math.cos(angle);

  // On single-bevel plates, caps, bevels and walls are 45° apart in
  // elevation. Check the actual face normals before splitting the buckets.
  // For a bevel with 0.68 <= |nz| <= 0.73, its dot product with a cap is
  // at most 0.73 and with a wall at most sqrt(1 - 0.68²) < 0.75. Opposite
  // bevels are farther apart. Fall back if any face fails this bound.
  let split = threshold > 0.75;
  for (let f = 0; f < count; f += 3) {
    const a = 3*f, b = a+3, c = b+3;
    const ux = pos[c]-pos[b], uy = pos[c+1]-pos[b+1], uz = pos[c+2]-pos[b+2];
    const vx = pos[a]-pos[b], vy = pos[a+1]-pos[b+1], vz = pos[a+2]-pos[b+2];
    const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
    const s = 1 / (Math.sqrt(x*x+y*y+z*z) || 1);
    faces[f] = x*s; faces[f+1] = y*s; faces[f+2] = z*s;
    const az = Math.abs(faces[f+2]);
    if (split && az !== 0 && !(az >= 0.68 && az <= 0.73) && !(x === 0 && y === 0)) split = false;
  }

  for (let i = 0; i < count; i++) {
    const p = i * 3;
    const x = Math.trunc(pos[p] * scale), y = Math.trunc(pos[p+1] * scale), z = Math.trunc(pos[p+2] * scale);
    // Signed base-65536 coordinates cover plates up to 327 m in each direction.
    const key = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 32768
      ? x + 65536 * (y + 65536 * z) : [x,y,z].join(',');
    const nz = faces[i-i%3+2];
    const band = split ? (Math.abs(nz) > 0.9 ? 2 * Math.sign(nz) : Math.sign(nz)) : 0;
    const bucket = typeof key === 'number' ? key * 8 + band : key + ',' + band;
    let id = groups.get(bucket);
    if (id === undefined) { id = groups.size; groups.set(bucket, id); }
    ids[i] = id;
    offsets[id + 1]++;
  }
  for (let i = 1; i <= groups.size; i++) offsets[i] += offsets[i-1];
  const cursor = offsets.slice(0, groups.size);
  const neighbors = new Uint32Array(count);
  const copies = new Uint8Array(count);
  for (let f = 0; f < count; f += 3) {
    // Adjacent corners of the same triangle have identical normals. Collapse
    // them to one dot product but preserve every addition, in order.
    for (let i=f; i<f+3; i++) {
      const id = ids[i];
      if (cursor[id] > offsets[id] && neighbors[cursor[id]-1] === f) {
        copies[cursor[id]-1]++;
      } else {
        const j = cursor[id]++;
        neighbors[j] = f;
        copies[j] = 1;
      }
    }
  }

  for (let f = 0; f < count; f += 3) {
    const z0 = pos[3*f+2];
    // Caps contribute to adjacent bevels but their own normals are always flat.
    if (Math.abs(Math.abs(z0)-halfDepth)<=1e-7 && Math.abs(pos[3*f+5]-z0)<=1e-7 && Math.abs(pos[3*f+8]-z0)<=1e-7) {
      normals[3*f+2] = normals[3*f+5] = normals[3*f+8] = Math.sign(z0);
      continue;
    }
    const nx = faces[f], ny = faces[f+1], nz = faces[f+2];
    for (let i=f; i<f+3; i++) {
      const id = ids[i], p = i * 3;
      const prev = i>f && ids[f]===id ? f : i===f+2 && ids[f+1]===id ? f+1 : -1;
      if (prev>=0) {
        normals[p] = normals[prev*3]; normals[p+1] = normals[prev*3+1]; normals[p+2] = normals[prev*3+2];
        continue;
      }
      let x=0, y=0, z=0;
      for(let j=offsets[id];j<cursor[id];j++) {
        const k=neighbors[j], ax=faces[k], ay=faces[k+1], az=faces[k+2];
        if (nx*ax+ny*ay+nz*az>threshold) {
          x+=ax; y+=ay; z+=az;
          if (copies[j]>1) { x+=ax; y+=ay; z+=az; }
          if (copies[j]>2) { x+=ax; y+=ay; z+=az; }
        }
      }
      const inv = 1 / (Math.sqrt(x*x+y*y+z*z) || 1);
      normals[p] = x*inv; normals[p+1] = y*inv; normals[p+2] = z*inv;
    }
  }
  geometry.setAttribute('normal',new BufferAttribute(normals,3));
}
