import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';

const [id = 'xr650r', setting = 'high', source = 'src', builds = '12', comparison, color = '0'] = process.argv.slice(2);
const iterations = Number(builds);
const colorIndex = Number(color);
if (!['high', 'low', 'reduced'].includes(setting) || !Number.isInteger(iterations) || iterations < 2) {
  throw new Error('Usage: node tools/perf/garage-build.mjs [bike-id] [high|low|reduced] [source-dir] [builds >= 2] [comparison-source-dir] [color-index]');
}

// Keep the normal decal meshes in the scene without running a browser or
// including paint costs in geometry timings.
const context = new Proxy({}, {
  get(_target, key) {
    if (key === 'measureText') return () => ({ width: 10 });
    if (/create(Linear|Radial)Gradient|createPattern/.test(String(key))) return () => ({ addColorStop() {} });
    return () => {};
  },
});
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, style: {}, data: new Uint8Array(), getContext: () => context }),
};
globalThis.Path2D = class {
  moveTo() {}
  lineTo() {}
  bezierCurveTo() {}
  quadraticCurveTo() {}
  closePath() {}
  arc() {}
  rect() {}
  ellipse() {}
  addPath() {}
};

const quality = setting === 'high' ? 'high' : 'low';
const detail = setting === 'reduced' ? 0.5 : 1;

async function loadSource(directory) {
  const src = pathToFileURL(resolve(directory) + '/');
  const load = (file) => import(new URL(file, src));
  const [{ default: bike }, { specsFor }, { setDetail }, { enhanceMaterials, finishUniforms, setDetailQuality }] = await Promise.all([
    load(`bikes/${id}.js`),
    load('data/specs.js'),
    load('core/primitives.js'),
    load('core/materials.js'),
  ]);
  setDetail(detail);
  setDetailQuality(quality);
  const specs = specsFor(id);
  assert.ok(Number.isInteger(colorIndex) && colorIndex >= 0 && colorIndex < specs.colors.length, 'Invalid paint index');
  return {
    source: directory,
    timesMs: [],
    cpuMs: [],
    build: () => bike.build({ THREE, specs, colorIndex }),
    fingerprint(model) {
      enhanceMaterials(model.root, { quality });
      return fingerprint(model, finishUniforms);
    },
  };
}

function geometryHash(g, hash) {
  const write = (value) => hash.update(JSON.stringify(value) + '\n');
  const attribute = (name, attr) => {
    const data = attr.isInterleavedBufferAttribute ? attr.data : attr;
    const a = data.array;
    write([name, attr.itemSize, attr.normalized, data.stride, attr.offset, a.constructor.name, a.length]);
    hash.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  };
  if (g.index) attribute('index', g.index);
  for (const [name, attr] of Object.entries(g.attributes).sort()) attribute(name, attr);
  write([g.groups, g.drawRange, g.boundingBox, g.boundingSphere]);
}

function fingerprint(model, finishUniforms) {
  const hash = createHash('sha256');
  const write = (value) => hash.update(JSON.stringify(value) + '\n');
  const ids = new Map(), materials = new Map();
  let meshes = 0, triangles = 0;
  model.root.updateMatrixWorld(true);
  model.root.traverse((object) => {
    ids.set(object, ids.size);
    write([ids.get(object.parent), object.type, object.name, object.matrixWorld.elements, object.visible,
      object.layers.mask, object.castShadow, object.receiveShadow, object.renderOrder, object.userData.partId]);
    if (!object.isMesh) return;
    meshes++;
    const g = object.geometry;
    triangles += (g.index ?? g.attributes.position).count / 3 * (object.count ?? 1);
    geometryHash(g, hash);
    if (object.isInstancedMesh) {
      write(object.count);
      const attributes = { instanceMatrix: object.instanceMatrix };
      if (object.instanceColor) attributes.instanceColor = object.instanceColor;
      geometryHash({ attributes }, hash);
    }
    const list = Array.isArray(object.material) ? object.material : [object.material];
    write(list.map((material) => {
      if (!materials.has(material)) {
        const meta = { textures: {}, images: {} };
        const properties = material.toJSON(meta);
        delete properties.uuid;
        const textures = Object.values(meta.textures);
        const images = Object.values(meta.images);
        textures.forEach((texture, index) => {
          for (const name of Object.keys(properties)) {
            if (properties[name] === texture.uuid) properties[name] = index;
          }
          texture.image = images.findIndex((image) => image.uuid === texture.image);
          delete texture.uuid;
        });
        const uniforms = finishUniforms(material);
        const scalars = Object.fromEntries(Object.entries(uniforms ?? {}).map(([name, { value }]) =>
          [name, value?.isTexture ? value.image.width : value?.toArray?.() ?? value]));
        write([properties, textures, images.map((image) => image.url), scalars, material.customProgramCacheKey()]);
        materials.set(material, materials.size);
      }
      return materials.get(material);
    }));
  });
  const pickables = model.pickables();
  write(pickables.map((object) => ids.get(object)));
  write(model.parts.map((part) => [part.id, part.group, ids.get(part.object), part.explodeLocal.toArray()]));
  return { hash: hash.digest('hex'), meshes, triangles, pickables: pickables.length };
}

function warmMedian(samples) {
  const warm = samples.slice(Math.min(3, samples.length - 1)).sort((a, b) => a - b);
  const mid = Math.floor(warm.length / 2);
  return warm.length % 2 ? warm[mid] : (warm[mid - 1] + warm[mid]) / 2;
}

const variants = await Promise.all((comparison ? [source, comparison] : [source]).map(loadSource));
for (let i = 0; i < iterations; i++) {
  for (const variant of i % 2 ? variants.toReversed() : variants) {
    globalThis.gc?.();
    const cpu = process.cpuUsage();
    const start = performance.now();
    const model = variant.build();
    variant.timesMs.push(performance.now() - start);
    const { user, system } = process.cpuUsage(cpu);
    variant.cpuMs.push((user + system) / 1000);
    if (i === iterations - 1) variant.model = model;
    else model.dispose();
  }
}
const fingerprints = [];
for (const variant of variants) {
  const { model, timesMs, cpuMs } = variant;
  const evidence = variant.fingerprint(model);
  fingerprints.push(evidence);
  model.dispose();
  console.log(JSON.stringify({ id, colorIndex, setting, detail, source: variant.source, ...evidence,
    medianMs: warmMedian(timesMs), medianCpuMs: warmMedian(cpuMs), timesMs, cpuMs }));
}
if (comparison) assert.deepEqual(fingerprints[0], fingerprints[1], 'Garage model fingerprints differ');
