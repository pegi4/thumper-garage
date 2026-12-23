// The baked riders: prints on the back keep their proportions, and the lever fingers are bent over the lever.
import assert from 'node:assert/strict';
import { loadOutfit, outfitGeometry } from '../src/sim/rider-gear.js';
import { ATLAS, CHARTS } from '../src/sim/rider-charts.js';
import { BONES, FINGER, KNUCKLE, LEVER_PULLED, LEVER_REST, fingerOver } from '../src/sim/rider-skeleton.js';

const [cx, cy, cw, ch] = CHARTS.torso;
for (const wear of ['mx', 'moped', 'road']) for (const low of [false, true]) {
  const g = outfitGeometry(await loadOutfit(wear, low).ready), p = g.attributes.position.array, uv = g.attributes.uv.array, ix = g.index.array;
  // atlas pixels per metre across the back (along z) in columns of the middle of the back
  const bins = new Map();
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(j => { const k = ix[i + j]; return { y: p[k * 3 + 1], z: p[k * 3 + 2], u: (uv[k * 2] * ATLAS - cx) / cw, v: (uv[k * 2 + 1] * ATLAS - cy) / ch }; });
    if ([a, b, c].some(t => t.u < 0.3 || t.u > 0.7 || t.v < 0.12 || t.v > 0.68)) continue;
    const D = (b.z - a.z) * (c.y - a.y) - (c.z - a.z) * (b.y - a.y);
    if (Math.abs(D) < 1e-7) continue;
    const across = ((b.u - a.u) * (c.y - a.y) - (c.u - a.u) * (b.y - a.y)) / D * cw, k = Math.floor((a.u + b.u + c.u) / 3 / 0.04);
    const e = bins.get(k) || [0, 0]; e[0] += Math.abs(across) * Math.abs(D); e[1] += Math.abs(D); bins.set(k, e);
  }
  const scale = [...bins].filter(([k]) => k >= 9 && k <= 15).sort((a, b) => a[0] - b[0]).map(([, e]) => e[0] / e[1]);
  assert(scale.length >= 6, `${wear} back is covered`);
  // The other way the chart has 392 px in 0.6 m = 653 px/m.
  assert(Math.max(...scale) < 1050 && Math.min(...scale) > 400, `${wear} ${low ? 'low' : 'high'} back print squashed: ${scale.map(Math.round).join(' ')} px/m`);
  assert(Math.max(...scale) / Math.min(...scale) < 1.8, `${wear} back print uneven`);
  // First person draws the front of the index: hands, sleeves to the elbow, belly and legs, in whole pieces.
  // Scraps of the shoulder once hung in front of the lens.
  const own = g.userData.ownBody, up = new Map(), key = i => p[i * 3].toFixed(4) + p[i * 3 + 1].toFixed(4) + p[i * 3 + 2].toFixed(4), root = k => { while (up.get(k) !== k) k = up.get(k); return k; };
  for (let i = 0; i < own; i++) up.set(key(ix[i]), key(ix[i]));
  for (let i = 0; i < own; i += 3) for (const j of [1, 2]) up.set(root(key(ix[i + j])), root(key(ix[i])));
  const pieces = new Map();
  for (let i = 0; i < own; i += 3) { const k = root(key(ix[i])); pieces.set(k, (pieces.get(k) || 0) + 1); }
  const si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, elbow = [];
  for (let i = 0; i < own; i++) if (BONES[si[ix[i] * 4]].startsWith('upper') && sw[ix[i] * 4] > 250) elbow.push(p[ix[i] * 3 + 1]);
  assert(elbow.length && Math.max(...elbow) < 1.31, `${wear} sleeve reaches up to ${Math.max(...elbow).toFixed(3)} m in first person`);
  assert(Math.min(...pieces.values()) >= 40, `${wear} ${low ? 'low' : 'high'}: loose scraps in first person: ${[...pieces.values()].sort((a, b) => a - b).slice(0, 6)}`);
  console.log(wear, low ? 'low' : 'high', 'back', scale.map(Math.round).join(' '), 'px/m');
}

const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
for (const [lx, ly] of [LEVER_REST, LEVER_PULLED, [0.05, -0.03], [0.038, 0.048]]) {
  const f = fingerOver(lx, ly), chain = [KNUCKLE, f.mid, f.last, f.tip];
  for (let i = 0; i < 3; i++) assert(Math.abs(D(chain[i], chain[i + 1]) - FINGER[i]) < 1e-6 || i === 1, 'finger bones keep their length');
  const dir = i => Math.atan2(chain[i + 1][1] - chain[i][1], chain[i + 1][0] - chain[i][0]);
  assert(dir(0) - dir(1) > 0.25 && dir(1) - dir(2) > 0.5, 'the finger curls down over the lever');
  assert(f.tip[1] < f.mid[1] - 0.02, 'the tip hangs below the middle joint');
}
console.log('lever fingers bent');
