// Shared analytic terrain for the physics-engine spike (tools/spike/physics-spike.html).
// Rolling hills + small trail bumps (bumpAmp metres). Repo convention: +X fwd, +Y up, +Z right, metres.
export const SIZE = 400; // m, centred on the origin

export function makeTerrain({ hillAmp = 1.2, bumpAmp = 0.06 } = {}) {
  const h = (x, z) =>
    hillAmp * Math.sin(x * 0.045 + 0.3) * Math.cos(z * 0.05) +
    bumpAmp * (Math.sin(x * 1.7) * Math.cos(z * 1.3) + 0.5 * Math.sin(x * 3.1 + z * 2.3));
  return { h, hillAmp, bumpAmp };
}

/** Trees: [x, z, radius]. One sits slightly off the straight line used by the glance test. */
export const TREES = [[-60, 0.45, 0.25]];
