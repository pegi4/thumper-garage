// DR650SE OEM rubber fork boots. Both lower cuffs follow the slider, the
// upper cuffs stay on the steering assembly. Distribute the stroke uniformly
// through the bellows, as in tools/asset-pipeline/common/fork_boot.py.
import * as THREE from 'three';

/** Rigid cuff height at the top and bottom of each boot, in millimetres (CAD cuff + transition). */
export const CUFF_MM = 20;
/** The same cuff height, in metres. */
export const CUFF_M = CUFF_MM / 1000;

/** Boot part ids as registered by the GLB loader (left and right legs). */
const BOOT_IDS = ['fork_boot_l', 'fork_boot_r'];

export function forkGaiters(model) {
  const partById = model?.partById;
  const boots = [];               // one entry per distinct geometry (L and R share one)
  const seen = new Set();

  for (const id of BOOT_IDS) {
    const o = partById?.get(id)?.object;
    if (!o?.isMesh) continue;
    const g = o.geometry;
    if (!g?.attributes?.position) continue;
    if (seen.has(g)) continue;    // left and right boot are one geometry
    seen.add(g);

    const sP = g.attributes.position, sN = g.attributes.normal;
    const n = sP.count;
    const rest = new Float32Array(n * 3), out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const i3 = i * 3;
      rest[i3] = sP.getX(i); rest[i3 + 1] = sP.getY(i); rest[i3 + 2] = sP.getZ(i);
      out[i3] = rest[i3]; out[i3 + 1] = rest[i3 + 1]; out[i3 + 2] = rest[i3 + 2];
    }
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const minX = bb.min.x, maxX = bb.max.x, minZ = bb.min.z, maxZ = bb.max.z;
    const botU = bb.min.y, topU = bb.max.y;              // rest Y extents, geometry units
    const sy = Math.abs(o.scale.y) || 1;                 // geometry units -> boot-axis metres
    const zone = CUFF_M / sy;
    const yLo = botU + zone, yHi = topU - zone;
    const span = yHi - yLo;
    if (!(span > 0)) continue;

    // immutable per-vertex motion weight and the affected (pleated) vertex list
    const weights = new Float32Array(n);
    const bellows = [];
    for (let i = 0; i < n; i++) {
      const y = rest[i * 3 + 1];
      let w = (yHi - y) / span;
      if (y <= yLo) w = 1;
      else if (y >= yHi) w = 0;
      else bellows.push(i);
      weights[i] = w;
    }

    // exact decoded rest normals + a working copy (rebuilt only when the pleats actually stretch)
    let restN = null, outN = null;
    if (sN) {
      restN = new Float32Array(n * 3); outN = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        restN[i3] = sN.getX(i); restN[i3 + 1] = sN.getY(i); restN[i3 + 2] = sN.getZ(i);
        outN[i3] = restN[i3]; outN[i3 + 1] = restN[i3 + 1]; outN[i3 + 2] = restN[i3 + 2];
      }
      g.setAttribute('normal', new THREE.BufferAttribute(outN, 3).setUsage(THREE.DynamicDrawUsage));
    }
    g.setAttribute('position', new THREE.BufferAttribute(out, 3).setUsage(THREE.DynamicDrawUsage));

    // tight rest AABB + matching sphere (kept in sync analytically, never rescanned)
    const box = new THREE.Box3().set(new THREE.Vector3(minX, botU, minZ), new THREE.Vector3(maxX, topU, maxZ));
    const sph = new THREE.Sphere(
      new THREE.Vector3((minX + maxX) / 2, (botU + topU) / 2, (minZ + maxZ) / 2),
      Math.hypot(maxX - minX, topU - botU, maxZ - minZ) / 2,
    );
    g.boundingBox = box;
    g.boundingSphere = sph;

    boots.push({ g, out, rest, weights, bellows, restN, outN, n, sy, span, botU, topU, minX, maxX, minZ, maxZ, box, sph });
  }
  for (const b of boots) b.pleatM = b.span * b.sy;   // pleated accordion, metres = max travel

  let last = NaN;
  const update = (frontTravel) => {
    if (!boots.length) return;
    const delta = Number.isFinite(frontTravel) ? frontTravel : 0;
    if (delta === last) return;   // pose unchanged: nothing to do (and no tiny-delta slop)
    last = delta;
    for (const b of boots) {
      let d = delta;
      if (d > b.pleatM) d = b.pleatM; else if (d < -b.pleatM) d = -b.pleatM;   // clamp to the pleated span
      const dg = d / b.sy;                                      // displacement in geometry units
      const pos = b.g.attributes.position;
      for (let i = 0; i < b.n; i++) pos.array[i * 3 + 1] = b.rest[i * 3 + 1] + dg * b.weights[i];
      pos.needsUpdate = true;

      if (b.restN) {
        if (d === 0) {
          // exact decoded rest normals as loaded
          b.outN.set(b.restN);
        } else {
          const S = Math.max(1e-6, 1 - dg / b.span);        // axial stretch of the pleated middle (inverse-transpose is 1/S on y)
          const invS = 1 / S;
          for (let k = 0; k < b.bellows.length; k++) {
            const i3 = b.bellows[k] * 3;
            const ny = b.restN[i3 + 1] * invS;
            const il = 1 / (Math.sqrt(b.restN[i3] * b.restN[i3] + ny * ny + b.restN[i3 + 2] * b.restN[i3 + 2]) || 1);
            b.outN[i3] = b.restN[i3] * il; b.outN[i3 + 1] = ny * il; b.outN[i3 + 2] = b.restN[i3 + 2] * il;
          }
        }
        b.g.attributes.normal.needsUpdate = true;
      }

      // tight bounds: bottom cuff Y follows travel, top Y fixed; sphere from the new box
      const cy = (b.botU + dg + b.topU) / 2;
      b.box.min.set(b.minX, b.botU + dg, b.minZ);
      b.box.max.set(b.maxX, b.topU, b.maxZ);
      b.sph.center.set((b.minX + b.maxX) / 2, cy, (b.minZ + b.maxZ) / 2);
      b.sph.radius = Math.hypot(b.maxX - b.minX, b.topU - (b.botU + dg), b.maxZ - b.minZ) / 2;
    }
  };

  return { stats: { geometries: boots.length, cuffMm: CUFF_MM }, update, reset() { update(0); } };
}
