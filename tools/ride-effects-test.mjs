// Node-only check of what the ride effects throw up: water never comes out of the dust shading (it did, as
// pinkish-brown clouds over the creek), and dust never comes out of water.
// Run with: node tools/ride-effects-test.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Effects } from '../src/sim/effects.js';

const CLOD = 0, PUFF = 1, SPRAY = 2, DROP = 3;
const model = () => ({ id: 'xr650r', root: new THREE.Group(), rig: {}, partById: new Map(), geometry: { headlightMount: 'none', wheelbase: 1.4 }, specs: { engine: { cycle: 4 } } });
const wheel = (surface, x) => ({ contact: true, contactPoint: new THREE.Vector3(x, 0, 0), normal: new THREE.Vector3(0, 1, 0), surface, kappa: 0.1, omega: 28, r: 0.33 });

/** Ride `surface` for half a second; the live particles by kind, and the mean colour of the water sheets. */
function ride(surface, quality, puddle = false) {
  const fx = new Effects({ world: { quality, height: () => 0, waterDepth: () => 0, features: puddle ? [{ puddle: true, s0: 0, len: 9, waterY: 0.1 }] : [], trail: { sample: () => ({ x: 2, z: 0 }) } }, model: model() });
  const phys = { speed: 8, yaw: 0, pos: new THREE.Vector3(0.7, 0.3, 0), vel: new THREE.Vector3(8, 0, 0), rear: wheel(surface, 0), front: wheel(surface, 1.4), input: {}, crashed: false };
  let most = 0;
  const kinds = [0, 0, 0, 0, 0], sheet = [0, 0, 0];
  for (let i = 0; i < 30; i++) {
    phys.rear.contactPoint.x += 8 / 60; phys.front.contactPoint.x += 8 / 60; phys.pos.x += 8 / 60;
    fx.update(1 / 60, { phys, throttle: 0.5, rpm: 4000 });
    most = Math.max(most, fx.fx.live);
  }
  const { P, col, max } = fx.fx;
  for (let i = 0; i < max; i++) {
    if (P[i * 13 + 1] <= 0) continue;
    const kind = P[i * 13 + 10]; kinds[kind]++;
    if (kind === SPRAY) for (let c = 0; c < 3; c++) sheet[c] += col[i * 3 + c];
  }
  assert.ok(fx.group.children.length === 2, 'one particle draw and one track draw');
  fx.dispose();
  return { kinds, most, max, sheet: sheet.map((c) => c / Math.max(1, kinds[SPRAY])) };
}

for (const q of ['high', 'low']) {
  const creek = ride('water', q), puddle = ride('mud', q, true), mud = ride('mud', q), dirt = ride('dirt', q);
  assert.ok(creek.kinds[SPRAY] > 8 && creek.kinds[DROP] > 8, `${q}: the creek throws up spray (${creek.kinds})`);
  assert.equal(creek.kinds[PUFF] + creek.kinds[CLOD], 0, `${q}: no dust or clods out of the creek (${creek.kinds})`);
  assert.ok(creek.sheet[2] >= creek.sheet[0] && creek.sheet[2] > 0.6, `${q}: creek spray is white (${creek.sheet.map((c) => c.toFixed(2))})`);
  assert.ok(puddle.kinds[SPRAY] > 8 && puddle.kinds[SPRAY] > 5 * puddle.kinds[PUFF], `${q}: a puddle splashes (${puddle.kinds})`);
  assert.equal(mud.kinds[SPRAY] + mud.kinds[DROP], 0, `${q}: no splash out of dry-standing mud (${mud.kinds})`);
  assert.ok(puddle.sheet[0] > puddle.sheet[2], `${q}: puddle water is muddy`);
  assert.ok(dirt.kinds[PUFF] > 2 && dirt.kinds[SPRAY] + dirt.kinds[DROP] === 0, `${q}: dirt gives dust only (${dirt.kinds})`);
  for (const r of [creek, puddle, dirt]) assert.ok(r.most < r.max, `${q}: particles fit the budget (${r.most} of ${r.max})`);
  console.log(q, 'creek', creek.kinds.join('/'), 'puddle', puddle.kinds.join('/'), 'dirt', dirt.kinds.join('/'), 'of', creek.max);
}
console.log('ride-effects-test: OK');
