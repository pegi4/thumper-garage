import * as THREE from 'three';
import { prepareRideDetail } from './ride-prep.js';

const BUDGET = 1024 * 1024;
const MAX_SLOTS = 48;
const MAX_VERTICES = 65534;
const SHADOW_LAYER = 31;

function shadowSide(material) {
  return material.shadowSide ?? (material.side === THREE.DoubleSide
    ? THREE.DoubleSide : material.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide);
}

function simpleCaster(mesh) {
  const { material } = mesh;
  return mesh.constructor === THREE.Mesh && mesh.castShadow === true &&
    mesh.layers.mask === 1 && mesh.matrixWorld.determinant() > 0 &&
    !mesh.customDepthMaterial && !mesh.morphTargetInfluences &&
    mesh.onBeforeShadow === THREE.Mesh.prototype.onBeforeShadow &&
    mesh.onAfterShadow === THREE.Mesh.prototype.onAfterShadow &&
    material && !Array.isArray(material) && material.visible &&
    !material.alphaTest && !material.alphaToCoverage && !material.alphaHash &&
    !material.displacementMap && !material.clipShadows && !material.wireframe &&
    mesh.geometry.drawRange.start === 0 && mesh.geometry.drawRange.count === Infinity;
}

function sourceFor(mesh) {
  if (!simpleCaster(mesh)) return null;
  const { geometry } = mesh;
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  if (!position || position.itemSize !== 3 || position.isInterleavedBufferAttribute || position.normalized ||
      position.usage !== THREE.StaticDrawUsage || !(position.array instanceof Float32Array) ||
      position.count > MAX_VERTICES || (index && index.usage !== THREE.StaticDrawUsage)) return null;
  const count = index?.count ?? position.count;
  if (count < 3 || count % 3) return null;
  return {
    mesh, geometry, position, index, count, side: shadowSide(mesh.material),
    positionVersion: position.version, indexVersion: index?.version, active: false, retired: false,
    bytes: position.count * 13 + count * 2,
  };
}

function unchanged(source, root) {
  if (source.retired) return false;
  const { mesh, geometry, position, index } = source;
  if (mesh.geometry !== geometry || geometry.getAttribute('position') !== position ||
      geometry.index !== index || position.version !== source.positionVersion ||
      index?.version !== source.indexVersion) {
    source.retired = true;
    return false;
  }
  return simpleCaster(mesh) && shadowSide(mesh.material) === source.side && visibleBelow(mesh, root);
}

function visibleBelow(mesh, root) {
  for (let node = mesh; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === root) return true;
  }
  return false;
}

function makeBatch(sources, root) {
  const vertices = sources.reduce((sum, source) => sum + source.position.count, 0);
  const positions = new Float32Array(vertices * 3);
  const slots = new Uint8Array(vertices);
  const indices = new Uint16Array(sources.reduce((sum, source) => sum + source.count, 0));
  let vertex = 0, offset = 0;
  sources.forEach(({ position, index, count }, slot) => {
    positions.set(position.array, 3 * vertex);
    slots.fill(slot, vertex, vertex + position.count);
    for (let i = 0; i < count; i++) indices[offset++] = vertex + (index ? index.array[i] : i);
    vertex += position.count;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('shadowSlot', new THREE.BufferAttribute(slots, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  // Preserve the usual depth shader and each mesh's shadow-camera model-view
  // matrix. The vertex positions stay in their original model coordinates.
  const palette = sources.map(() => new THREE.Matrix4());
  const depth = new THREE.MeshDepthMaterial();
  depth.customProgramCacheKey = () => 'ride-shadow-batch-' + sources.length;
  depth.onBeforeCompile = shader => {
    shader.uniforms.uShadowMV = { value: palette };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float shadowSlot;
        uniform mat4 uShadowMV[${sources.length}];`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = uShadowMV[int(shadowSlot)] * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
  };
  const proxy = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ shadowSide: sources[0].side }));
  proxy.name = 'bike-shadow-batch';
  proxy.customDepthMaterial = depth;
  proxy.castShadow = true;
  proxy.frustumCulled = false;
  proxy.layers.set(SHADOW_LAYER);
  proxy.visible = false;
  root.add(proxy);

  const projectionView = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const outside = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(1000000, 0, 0);
  proxy.onBeforeShadow = (renderer, object, camera, shadowCamera) => {
    projectionView.multiplyMatrices(shadowCamera.projectionMatrix, shadowCamera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projectionView, shadowCamera.coordinateSystem, shadowCamera.reversedDepth);
    for (let i = 0; i < sources.length; i++) {
      const { active, mesh } = sources[i];
      if (active && (!mesh.frustumCulled || mesh.intersectsFrustum(frustum))) {
        palette[i].multiplyMatrices(shadowCamera.matrixWorldInverse, mesh.matrixWorld);
      } else {
        palette[i].copy(outside);
      }
    }
  };
  return { proxy, sources };
}

export function batchRideShadows(viewer, model, sun) {
  const { scene, renderer, camera } = viewer;
  const shadowCamera = sun?.shadow.camera;
  const shadowMap = renderer?.shadowMap;
  if (!shadowCamera?.isOrthographicCamera || shadowMap?.type !== THREE.PCFShadowMap ||
      typeof shadowMap.render !== 'function' || !(renderer.capabilities?.maxVertexUniforms >= MAX_SLOTS * 4 + 16) ||
      camera.layers.mask !== 1 || shadowCamera.layers.mask !== 1) return null;
  model.root.updateWorldMatrix(true, true);
  const candidates = [];
  model.root.traverseVisible(mesh => {
    const source = sourceFor(mesh);
    if (source) candidates.push(source);
  });
  candidates.sort((a, b) => a.bytes - b.bytes);

  const batches = [], pending = new Map();
  let bytes = 0;
  const flush = sources => {
    if (sources.length > 1) batches.push(makeBatch(sources, model.root));
  };
  for (const source of candidates) {
    if (bytes + source.bytes > BUDGET) break;
    let group = pending.get(source.side);
    if (!group || group.sources.length === MAX_SLOTS || group.vertices + source.position.count > MAX_VERTICES) {
      if (group) flush(group.sources);
      group = { sources: [], vertices: 0 };
      pending.set(source.side, group);
    }
    group.sources.push(source);
    group.vertices += source.position.count;
    bytes += source.bytes;
  }
  for (const { sources } of pending.values()) flush(sources);
  if (!batches.length) return null;

  const render = shadowMap.render;
  const handle = {
    enabled: true,
    detail: prepareRideDetail(viewer, model),
    dispose() {
      handle.detail?.dispose();
      if (shadowMap.render === renderBatches) shadowMap.render = render;
      for (const { proxy } of batches) {
        proxy.removeFromParent();
        proxy.geometry.dispose();
        proxy.material.dispose();
        proxy.customDepthMaterial.dispose();
      }
    },
  };
  // Update the palette after Three has updated world matrices, and keep source
  // flags and the sun's layers scoped to this pass. Other shadow lights use
  // the normal path, as do alternate cameras and clipping setups.
  function renderBatches(lights, targetScene, targetCamera) {
    if (!handle.enabled || targetScene !== scene || targetCamera !== camera ||
        lights.length !== 1 || lights[0] !== sun || camera.layers.mask !== 1 || shadowCamera.layers.mask !== 1 ||
        shadowMap.type !== THREE.PCFShadowMap || !shadowMap.enabled ||
        !(shadowMap.autoUpdate || shadowMap.needsUpdate) || renderer.localClippingEnabled ||
        renderer.clippingPlanes.length || !visibleBelow(model.root, scene)) {
      return render.call(this, lights, targetScene, targetCamera);
    }
    for (const { proxy, sources } of batches) {
      let count = 0;
      for (const source of sources) {
        source.active = unchanged(source, model.root);
        if (source.active) count++;
      }
      if (count < 2) continue;
      for (const source of sources) if (source.active) source.mesh.castShadow = false;
      proxy.visible = true;
    }
    shadowCamera.layers.enable(SHADOW_LAYER);
    try {
      return render.call(this, lights, targetScene, targetCamera);
    } finally {
      shadowCamera.layers.disable(SHADOW_LAYER);
      for (const { proxy, sources } of batches) {
        if (!proxy.visible) continue;
        proxy.visible = false;
        for (const source of sources) if (source.active) source.mesh.castShadow = true;
      }
    }
  }
  shadowMap.render = renderBatches;
  return handle;
}
