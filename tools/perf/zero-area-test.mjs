// Zero-area triangles cost vertex work on phones and draw nothing. GeoBuilder.grid used to emit one pair
// per segment at every hard crease, 12 to 19% of a whole bike.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector2, Vector3 } from 'three';
import { GeoBuilder, creasePoints, latheGeometry } from '../../src/core/primitives.js';

const EMPTY = 1e-12; // m²
function count(geometry) {
  const p = geometry.attributes.position.array;
  const ix = geometry.index?.array ?? Uint32Array.from({ length: p.length / 3 }, (_, i) => i);
  let empty = 0, shared = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    const x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2];
    const x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2];
    if (Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2) / 2 < EMPTY) empty++;
    const same = (u, v) => p[u] === p[v] && p[u + 1] === p[v + 1] && p[u + 2] === p[v + 2];
    if (same(a, b) || same(b, c) || same(a, c)) shared++;
  }
  return { triangles: ix.length / 3, empty, shared };
}

test('a crease keeps its split normals without empty triangles', () => {
  const profile = [new Vector2(.02, 0), new Vector2(.02, .01), new Vector2(.03, .01), new Vector2(.03, .02)];
  assert.equal(creasePoints(profile, 40).length, 6);
  const g = latheGeometry(profile, { segments: 16, creaseAngle: 40 });
  assert.equal(g.attributes.position.count, 6 * 16);
  assert.deepEqual(count(g), { triangles: 3 * 16 * 2, empty: 0, shared: 0 });
  const n = g.attributes.normal; // row 1 belongs to the wall, row 2 to the step
  assert.ok(Math.abs(n.getY(16)) < 1e-6 && Math.abs(n.getY(32)) > .999);
});

test('poles keep the real half of each quad, whichever end and winding', () => {
  for (const flip of [false, true]) for (const poleRow of [0, 2]) {
    const rows = [0, 1, 2].map(i => Array.from({ length: 12 }, (_, j) => {
      const r = i === poleRow ? 0 : .02, a = j / 12 * 2 * Math.PI;
      return new Vector3(r * Math.cos(a), i * .01, r * Math.sin(a));
    }));
    const g = new GeoBuilder().grid(rows, { closedV: true, flip }).build();
    assert.deepEqual(count(g), { triangles: 12 * 3, empty: 0, shared: 0 });
  }
});

// Flat caps (GeoBuilder.cap) still close a few straight edges with corners in line, so allow 1 in 1000.
for (const id of ['tomos_apn6', 'fz6', 'sm610', 'f900xr']) test(`${id} has no empty grid triangles`, async () => {
  const model = (await import(`../../src/bikes/${id}.js`)).default.build();
  const total = { triangles: 0, empty: 0, shared: 0 };
  model.root.traverse(o => {
    if (!o.isMesh) return;
    const c = count(o.geometry);
    for (const k of Object.keys(total)) total[k] += c[k];
  });
  console.log(id, total);
  assert.equal(total.shared, 0);
  assert.ok(total.empty < total.triangles / 1000);
});
