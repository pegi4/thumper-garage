import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Shape, Path, ExtrudeGeometry, MeshStandardMaterial } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { gear, gearOutline, plateGeometry } from '../src/core/primitives.js';
import { creasePlate } from '../src/core/plate-normals.js';
import { finishUniforms, setDetailQuality, withFinish } from '../src/core/materials.js';

test('plate normals match Three.js and the flat-cap rule for dense, small teeth', () => {
  for (const teeth of [8, 24, 67]) for (const bevelSegments of [0,1,3]) {
    const bevel = bevelSegments ? .00075 : 0;
    const shape = new Shape();
    for (let i=0; i<teeth*4; i++) {
      const t = i*Math.PI/(teeth*2), r = .031 + (i%4 < 2 ? .003 : 0);
      const x = r*Math.cos(t), y = r*Math.sin(t);
      if (i) shape.lineTo(x,y); else shape.moveTo(x,y);
    }
    shape.closePath();
    const hole = new Path();
    hole.absarc(0,0,.009,0,Math.PI*2,true);
    shape.holes.push(hole);
    const geo = new ExtrudeGeometry(shape, {depth:.004, bevelEnabled:!!bevel, bevelSegments, bevelSize:bevel, bevelThickness:bevel});
    geo.translate(0,0,-.002);
    const pos = geo.attributes.position;
    for (const angle of [0.42, 0.9]) {
      const expected = toCreasedNormals(geo,angle).attributes.normal;
      for (let i=0; i<pos.count; i+=3) {
        const z=pos.getZ(i);
        if (Math.abs(Math.abs(z)-(.002+bevel))>1e-7 || Math.abs(pos.getZ(i+1)-z)>1e-7 || Math.abs(pos.getZ(i+2)-z)>1e-7) continue;
        for (let k=0;k<3;k++) expected.setXYZ(i+k,0,0,Math.sign(z));
      }
      creasePlate(geo,angle,.002+bevel);
      assert.deepEqual(geo.attributes.normal.array,expected.array);
    }
    geo.dispose();
  }
});

test('gear assembly keeps every plate corner and offsets hub and dog indices', () => {
  const options = { teeth: 31, module: .002, width: .014, bore: .025 };
  const { outline } = gearOutline(options.teeth, options.module);
  const plate = plateGeometry(outline, options.width, {
    holes: [{ x: 0, y: 0, r: options.bore/2, n: 32 }],
    bevel: options.module * .3, bevelSegments: 1, creaseAngle: 30,
  });
  const vertices = plate.attributes.position.count;
  for (const extra of [{}, { hub: {}, dogs: 4 }]) {
    const g = gear({ ...options, ...extra, material: new MeshStandardMaterial() }).geometry;
    for (const name of ['position','normal','uv']) {
      const expected = plate.attributes[name].array;
      assert.ok(expected.every((v, i) => Object.is(v, g.attributes[name].array[i])), name);
    }
    const indices = g.index.array;
    assert.ok(indices.subarray(0, vertices).every((v, i) => v === i));
    if (extra.hub) {
      assert.ok(indices.length > vertices);
      assert.ok(indices.subarray(vertices).every(v => v >= vertices && v < g.attributes.position.count));
    } else assert.equal(indices.length, vertices);
    g.dispose();
  }
  plate.dispose();
});

test('low quality defers the detail atlas, and existing materials get the original bytes on upgrade', () => {
  setDetailQuality('low');
  const mat = withFinish(new MeshStandardMaterial(),'cast');
  const uniforms = finishUniforms(mat);
  assert.equal(uniforms.tdOn.value,0);
  assert.ok(uniforms.tdMap.value === null, 'the low-quality atlas should be unloaded');
  setDetailQuality('high');
  assert.equal(uniforms.tdOn.value,1);
  const bytes = uniforms.tdMap.value.image.data;
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'f32803a715fd92c9b8691debbf700a0f52d77b322806fe4f6b3315094f7c7d87');
  mat.dispose();
});
