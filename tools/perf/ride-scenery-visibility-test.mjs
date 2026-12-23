import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WebGLAttributes } from '../../node_modules/three/src/renderers/webgl/WebGLAttributes.js';
import { World } from '../../src/sim/world.js';
import { RideCamera } from '../../src/sim/camera.js';
import { sceneryVisibility } from './ride-scenery-visibility.mjs';

// Build the actual low-graphics scenery and let Three drive instance uploads
// through an in-memory GL buffer. No browser, shaders or GPU queues are used.
const world = new World({ quality: 'low', preset: process.argv[2] });
world._placeTrees();
world.groundTex = { rock: null };
world.foliageTex = null;
world._buildRocksAndLogs();
world._buildTrees();
world._buildSkyAndLights();
const scene = new THREE.Scene();
scene.add(world.group);
const camera = new THREE.PerspectiveCamera(60, 1055 / 487, 0.05, 12000);
const rig = new RideCamera({ camera });
const root = new THREE.Group();
const renderer = { shadowMap: { enabled: true, type: THREE.PCFShadowMap, autoUpdate: true } };
const targets = world.group.children.filter(mesh => /^trees-|^rocks$/.test(mesh.name));
const hook = sceneryVisibility(world, scene, camera);
const buffers = new Map();
let bound, uploaded;
const gl = {
  ARRAY_BUFFER: 34962,
  FLOAT: 5126,
  createBuffer: () => ({}),
  bindBuffer(target, buffer) { bound = buffer; },
  bufferData(target, array) { buffers.set(bound, array.slice()); uploaded += array.length; },
  bufferSubData(target, byteOffset, array, start = 0, count = 0) {
    const source = array.subarray(start, count ? start + count : array.length);
    buffers.get(bound).set(source, byteOffset / array.BYTES_PER_ELEMENT);
    uploaded += source.length;
  },
};
const gpu = WebGLAttributes(gl);

function move(section, offset, lookBack, aspect = 1055 / 487) {
  const sectionData = world.track.sections.find(s => s.id === section);
  const p = world.trail.sample(sectionData.s0 + offset);
  root.position.set(p.x, world.height(p.x, p.z), p.z);
  const yaw = p.heading - Math.PI / 2;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  rig.snap();
  rig.update(0, { root, phys: { pos: root.position, yaw, speed: 0 }, world, model: {}, lookBack });
  camera.updateMatrixWorld();
  world._camPos.copy(camera.position);
  world.update(0, root.position);
  scene.updateMatrixWorld();
  world.sun.shadow.updateMatrices(world.sun);
}
world._camPos = new THREE.Vector3();

const instance = new THREE.Matrix4(), clip = new THREE.Matrix4(), projected = new THREE.Vector4();
function hasSeparatingClipPlane(mesh, source, id, camera) {
  const vertices = mesh.geometry.attributes.position;
  instance.fromArray(source, id * 16);
  clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    .multiply(mesh.matrixWorld).multiply(instance);
  // A single homogeneous clip plane must reject every vertex. Check the
  // actual authored vertices separately from the culler's bounding sphere.
  let mask = 63;
  for (let i = 0; i < vertices.count; i++) {
    projected.set(vertices.getX(i), vertices.getY(i), vertices.getZ(i), 1).applyMatrix4(clip);
    const { x, y, z, w } = projected;
    mask &= (x < -w ? 1 : 0) | (x > w ? 2 : 0) | (y < -w ? 4 : 0) |
      (y > w ? 8 : 0) | (z < -w ? 16 : 0) | (z > w ? 32 : 0);
    if (!mask) return false;
  }
  return mask !== 0;
}

const snapshots = () => targets.map(mesh => ({
  mesh, count: mesh.count, matrix: mesh.instanceMatrix.array, color: mesh.instanceColor.array,
  sphere: mesh.boundingSphere?.clone(), order: mesh.renderOrder,
}));
function verify(mode, activeCamera = camera, testClip = true) {
  hook.mode = mode;
  const originals = snapshots();
  const stats = { main: 0, shadow: 0, removedMain: 0, removedShadow: 0, shadowOnly: 0, uploadBytes: 0 };
  const renderedShadows = renderer.shadowMap.autoUpdate;
  uploaded = 0;
  scene.onBeforeRender(renderer, scene, activeCamera, null);
  for (const { mesh, count, matrix, color, sphere, order } of originals) {
    const modeIncludes = mode === 'all' || (mode === 'far' && mesh.name.endsWith('-far'));
    if (!modeIncludes || activeCamera !== camera) assert.equal(mesh.count, count);
    assert.ok(mesh.count <= count);
    const triangles = (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
    stats.main += count * triangles;
    stats.removedMain += (count - mesh.count) * triangles;
    if (renderedShadows && mesh.castShadow) {
      stats.shadow += count * triangles;
      stats.removedShadow += (count - mesh.count) * triangles;
    }
    const currentMatrix = mesh.instanceMatrix.array;
    const currentColor = mesh.instanceColor.array;
    let kept = 0;
    for (let id = 0; id < count; id++) {
      let matches = kept < mesh.count;
      for (let j = 0; j < 16 && matches; j++) matches = currentMatrix[kept * 16 + j] === matrix[id * 16 + j];
      if (matches) {
        for (let j = 0; j < 3; j++) assert.equal(currentColor[kept * 3 + j], color[id * 3 + j]);
        if (testClip && mode === 'all' && mesh.castShadow && renderedShadows &&
            hasSeparatingClipPlane(mesh, matrix, id, camera) &&
            !hasSeparatingClipPlane(mesh, matrix, id, world.sun.shadow.camera)) stats.shadowOnly++;
        kept++;
      } else if (testClip) {
        assert.ok(hasSeparatingClipPlane(mesh, matrix, id, activeCamera), mesh.name);
        if (renderedShadows && mesh.castShadow)
          assert.ok(hasSeparatingClipPlane(mesh, matrix, id, world.sun.shadow.camera), mesh.name);
      }
    }
    assert.equal(kept, mesh.count);
    assert.equal(mesh.renderOrder, order);
    if (sphere) assert.ok(mesh.boundingSphere.equals(sphere));
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
      gpu.update(attribute, gl.ARRAY_BUFFER);
      const buffer = buffers.get(gpu.get(attribute).buffer);
      for (let j = 0; j < mesh.count * attribute.itemSize; j++) assert.equal(buffer[j], attribute.array[j]);
    }
  }
  scene.onAfterRender(renderer, scene, activeCamera);
  for (const { mesh, count, matrix, color } of originals) {
    assert.equal(mesh.count, count);
    assert.equal(mesh.instanceMatrix.array, matrix);
    assert.equal(mesh.instanceColor.array, color);
  }
  stats.uploadBytes = uploaded * Float32Array.BYTES_PER_ELEMENT;
  return stats;
}

const obstacleCount = [...world.props()].length;
const rows = [];
const movingUploads = [];
for (const section of ['fireroad', 'forest']) {
  move(section, 35, false);
  verify(false);
  for (const mode of ['far', 'all']) {
    rows.push({ section, mode, ...verify(mode) });
    assert.equal(verify(mode).uploadBytes, 0, 'fixed-camera frame should not upload any instance data');
  }
  for (const offset of [35.5, 37, 39, 43, 48, 65]) {
    move(section, offset, false);
    movingUploads.push(verify('all').uploadBytes);
  }
  move(section, 39, true, 487 / 1055);
  verify('all');
  renderer.shadowMap.autoUpdate = false;
  verify('all');
  renderer.shadowMap.autoUpdate = true;
  verify('all', camera.clone());
  assert.equal(verify(false).removedMain, 0);
}
// A far tree is one camera-facing quad (2 triangles) since the impostor atlas: all scenery in view is a quarter of what it was.
assert.ok(rows.every(row => row.removedMain > (row.mode === 'far' ? 2_000 : 10_000)));
assert.ok(rows.some(row => row.shadowOnly > 0));
assert.equal([...world.props()].length, obstacleCount);
hook.dispose();
assert.equal(scene.onBeforeRender, THREE.Scene.prototype.onBeforeRender);
assert.equal(scene.onAfterRender, THREE.Scene.prototype.onAfterRender);
console.table(rows);
console.log('Moving-frame uploads in bytes:', movingUploads.join(', '));
console.log('Additional CPU array bytes:', targets.reduce((total, mesh) => total + mesh.instanceMatrix.count * 112, 0));
