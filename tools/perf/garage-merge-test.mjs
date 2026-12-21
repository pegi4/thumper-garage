import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Matrix4 } from 'three';
import { GeoBuilder, instanceMerge, mergeGeometryList } from '../../src/core/primitives.js';

function triangle() {
  const geo = new BufferGeometry();
  const data = new InterleavedBuffer(new Float32Array([
    0, 0, 0, 0, 0,
    1, 0, 0, 1, 0,
    0, 1, 0, 0, 1,
  ]), 5);
  geo.setAttribute('position', new InterleavedBufferAttribute(data, 3, 0));
  geo.setAttribute('uv', new InterleavedBufferAttribute(data, 2, 3));
  return geo;
}

function checkGeometry(actual, expected) {
  assert.deepEqual(Object.keys(actual.attributes), Object.keys(expected.attributes));
  for (const [name, attr] of Object.entries(actual.attributes)) {
    assert.deepEqual(attr.array, expected.attributes[name].array, name);
  }
  assert.deepEqual(actual.index.array, expected.index.array);
  assert.deepEqual(actual.boundingBox, expected.boundingBox);
  assert.deepEqual(actual.boundingSphere, expected.boundingSphere);
}

test('complete merges preserve mixed attributes, reflection and missing normals', () => {
  const colored = triangle().setIndex([0, 1, 2]);
  colored.setAttribute('color', new BufferAttribute(new Uint8Array([
    255, 0, 0,
    0, 127, 0,
    0, 0, 1,
  ]), 3, true));
  const plain = triangle().deleteAttribute('uv');
  const reflection = new Matrix4().makeScale(-2, 1, 0.5).setPosition(3, -1, 2);
  const geos = [colored, null, plain];
  const matrices = [reflection];
  const expected = new GeoBuilder().add(colored.clone(), reflection).add(plain.clone()).build();
  checkGeometry(mergeGeometryList(geos, matrices), expected);
  checkGeometry(instanceMerge(colored, [reflection, null]),
    new GeoBuilder().add(colored, reflection).add(colored).build());
});

test('complete merges preserve Three.js index width at the primitive restart boundary', () => {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(65536 * 3), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(65536 * 3), 3));
  for (const last of [65534, 65535]) {
    geo.setIndex([0, 1, last]);
    checkGeometry(mergeGeometryList([geo]), new GeoBuilder().add(geo).build());
  }
});
