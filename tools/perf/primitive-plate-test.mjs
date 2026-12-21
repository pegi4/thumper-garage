import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const source = process.env.PLATE_TEST_SOURCE ?? 'src';
const { creasePlate } = await import(pathToFileURL(resolve(source, 'core/plate-normals.js')));
const { makeShape, plateGeometry } = await import(pathToFileURL(resolve(source, 'core/primitives.js')));
const halfDepth = 0.004;
const edgeLength = 0.003;

function fan(x, z, direction) {
  const y = edgeLength * Math.cos(direction);
  const rise = edgeLength * Math.sin(direction);
  return [x, 0, z, x + edgeLength, 0, z, x, y, z + rise];
}

function compareNormals(triangles, angle) {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(triangles.flat(), 3));
  const position = geo.attributes.position;
  const expected = toCreasedNormals(geo.clone(), angle);
  const normals = expected.attributes.normal;
  for (let i = 0; i < position.count; i += 3) {
    const z = position.getZ(i);
    if (Math.abs(Math.abs(z) - halfDepth) <= 1e-7 &&
        Math.abs(position.getZ(i + 1) - z) <= 1e-7 &&
        Math.abs(position.getZ(i + 2) - z) <= 1e-7) {
      for (let c = 0; c < 3; c++) normals.setXYZ(i + c, 0, 0, Math.sign(z));
    }
  }
  creasePlate(geo, angle, halfDepth);
  assert.deepEqual(Buffer.from(geo.attributes.normal.array.buffer), Buffer.from(normals.array.buffer));
}

test('crease smoothing keeps the exact reference accumulation at sharp non-manifold joins', () => {
  for (const x of [0, -2.57, 2.56, 327.68]) {
    const fanDirections = [0, 0, Math.PI / 4, Math.PI / 2, Math.PI, 3 * Math.PI / 2, -Math.PI / 4];
    const triangles = fanDirections.map(angle => fan(x, halfDepth, angle));
    // Both cap orientations share their buckets with repeated and degenerate corners.
    triangles.push(fan(x, -halfDepth, Math.PI), Array(3).fill([x, 0, halfDepth]).flat());
    for (const angle of [0, 30, 45, 80, 120]) compareNormals(triangles, angle * Math.PI / 180);
  }
});

test('horizontal faces in a cap bucket participate when their height does not trigger the cap rule', () => {
  const z = halfDepth - 0.001;
  const triangles = [fan(0, halfDepth, 0), fan(0, z, 0), fan(0, z, Math.PI / 4),
    fan(0, z, Math.PI / 2), fan(0, z, Math.PI)];
  for (const angle of [30, 60, 120]) compareNormals(triangles, angle * Math.PI / 180);
});

test('plate extrusion preserves Three.js UVs, winding, parameters and later normal recomputation', () => {
  const outline = [[-.07, -.03], [.03, -.03], [.07, .017], [.01, .04], [-.08, .01]];
  const holes = [{ x: -.024, y: 0, r: .006 }, { slot: [.01, 0, .029, .01], r: .005 }];
  const thickness = .006;
  for (const [bevel, bevelSegments] of [[0, 0], [.0004, 1], [.0004, 3]]) {
    const depth = thickness - 2 * bevel;
    const expected = new ExtrudeGeometry(makeShape(outline, holes), {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
      bevelOffset: -bevel, bevelSegments, curveSegments: 6, steps: 1,
    });
    const positions = expected.attributes.position.array;
    for (let i = 2; i < positions.length; i += 3) positions[i] -= depth / 2;
    const actual = plateGeometry(outline, thickness, { bevel, bevelSegments, holes });
    assert.ok(actual instanceof ExtrudeGeometry);
    assert.deepEqual(actual.toJSON().options, expected.toJSON().options);
    assert.deepEqual(actual.groups, expected.groups);
    for (const key of ['position', 'uv']) {
      assert.deepEqual(Buffer.from(actual.attributes[key].array.buffer), Buffer.from(expected.attributes[key].array.buffer), key);
    }
    const clone = actual.clone();
    assert.deepEqual(clone.attributes.normal.array, actual.attributes.normal.array);
    clone.deleteAttribute('normal');
    clone.computeVertexNormals();
    expected.computeVertexNormals();
    assert.deepEqual(clone.attributes.normal.array, expected.attributes.normal.array);
    expected.dispose();
    actual.dispose();
    clone.dispose();
  }
});
