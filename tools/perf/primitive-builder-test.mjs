import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Color, Vector2, Vector3 } from 'three';

const source = process.env.PRIMITIVE_TEST_SOURCE ?? 'src';
const { GeoBuilder } = await import(pathToFileURL(resolve(source, 'core/primitives.js')));

function assertBounds(geometry) {
  const reference = geometry.clone();
  reference.boundingBox = reference.boundingSphere = null;
  reference.computeBoundingSphere();
  reference.computeBoundingBox();
  assert.deepEqual(geometry.boundingBox, reference.boundingBox);
  assert.deepEqual(geometry.boundingSphere, reference.boundingSphere);
  reference.dispose();
}

test('grids, caps and appended geometry preserve ordering, colors and bounds across builds', () => {
  const grid = [
    [new Vector3(-2, 0, 0), new Vector3(-2, 1, 0)],
    [new Vector3(3, 0, 0), new Vector3(3, 1, 0)],
  ];
  const builder = new GeoBuilder().grid(grid);
  const bare = builder.build();
  assertBounds(bare);
  assert.equal(builder.count, 4);
  assert.equal(bare.attributes.color, undefined);
  assert.deepEqual([...bare.index.array], [0, 2, 1, 2, 3, 1]);
  assert.deepEqual([...bare.attributes.normal.array], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);

  const xyz = [new Vector3(0, 0, 1), new Vector3(1, 0, 1), new Vector3(0, 1, 1)];
  builder.cap(xyz, xyz.map(p => new Vector2(p.x, p.y)), new Vector3(0, 0, 1), new Color(0.25, 0.5, 0.75));
  builder.add(bare);
  const full = builder.build();
  assertBounds(full);
  assert.equal(builder.count, 11);
  assert.equal(full.index.count, 15);
  assert.deepEqual([...full.attributes.color.array], [
    ...Array(12).fill(1), 0.25, 0.5, 0.75, 0.25, 0.5, 0.75, 0.25, 0.5, 0.75, ...Array(12).fill(1),
  ]);
  assert.deepEqual(full.attributes.position.array.slice(-12), bare.attributes.position.array);
  assert.deepEqual(full.attributes.uv.array.slice(8, 14), new Float32Array(6));
  full.attributes.position.array.fill(9);
  assert.deepEqual([...builder.build().attributes.position.array.slice(0, 3)], [-2, 0, 0]);
  assert.equal(bare.attributes.position.count, 4);
});

test('an empty builder keeps Three.js empty bounds', () => {
  assertBounds(new GeoBuilder().build());
});
