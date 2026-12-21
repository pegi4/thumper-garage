import * as THREE from 'three';

// The instance transforms are stored as float32. Leave the GPU enough margin
// for its rounded model-view and clip-space arithmetic at Ride's map scale.
const CLIP_MARGIN = 0.03;

function intersects(frustum, x, y, z, radius) {
  const planes = frustum.planes;
  for (let i = 0; i < 6; i++) {
    const { normal, constant } = planes[i];
    if (normal.x * x + normal.y * y + normal.z * z + constant < -radius) return false;
  }
  return true;
}

class CompactInstances {
  constructor(mesh) {
    this.mesh = mesh;
    this.matrix = mesh.instanceMatrix;
    this.color = mesh.instanceColor;
    this.sourceMatrices = this.matrix.array;
    this.sourceColors = this.color.array;
    // Keep the same attributes and buffer sizes. Three can reuse the same
    // VAOs and instance buffers and can dispose them normally.
    this.renderMatrices = new Float32Array(this.sourceMatrices.length);
    this.renderColors = new Float32Array(this.sourceColors.length);
    this.matricesRange = { start: 0, count: 0 };
    this.colorsRange = { start: 0, count: 0 };
    this.spheres = new Float64Array(this.matrix.count * 4);
    this.renderIds = new Uint32Array(this.matrix.count);
    this.renderCount = 0;
    this.matrixVersion = -1;
    this.colorVersion = -1;
    this.sourceCount = -1;
    mesh.geometry.computeBoundingSphere();
    this.baseSphere = mesh.geometry.boundingSphere;
    this.wasCompacted = false;
  }

  updateBounds(count) {
    const { center, radius } = this.baseSphere;
    const transform = this.sourceMatrices;
    const spheres = this.spheres;
    for (let i = 0; i < count; i++) {
      const m = i * 16;
      const x0 = transform[m], x1 = transform[m + 1], x2 = transform[m + 2];
      const y0 = transform[m + 4], y1 = transform[m + 5], y2 = transform[m + 6];
      const z0 = transform[m + 8], z1 = transform[m + 9], z2 = transform[m + 10];
      const xy = Math.abs(x0 * y0 + x1 * y1 + x2 * y2);
      const xz = Math.abs(x0 * z0 + x1 * z1 + x2 * z2);
      const yz = Math.abs(y0 * z0 + y1 * z1 + y2 * z2);
      // The largest absolute row sum of AᵀA bounds its largest eigenvalue.
      // This bounds the transformed radius even with nonuniform scales.
      const scale = Math.sqrt(Math.max(x0*x0 + x1*x1 + x2*x2 + xy + xz,
        y0*y0 + y1*y1 + y2*y2 + xy + yz, z0*z0 + z1*z1 + z2*z2 + xz + yz));
      spheres[i * 4] = center.x * x0 + center.y * y0 + center.z * z0 + transform[m + 12];
      spheres[i * 4 + 1] = center.x * x1 + center.y * y1 + center.z * z1 + transform[m + 13];
      spheres[i * 4 + 2] = center.x * x2 + center.y * y2 + center.z * z2 + transform[m + 14];
      spheres[i * 4 + 3] = radius * scale + CLIP_MARGIN;
    }
  }

  prepare(frustum, shadowFrustum) {
    const { mesh, matrix, color, spheres, renderIds } = this;
    const count = mesh.count;
    const moved = this.sourceCount !== count || this.matrixVersion !== matrix.version;
    const changed = moved || this.colorVersion !== color.version || !this.wasCompacted;
    if (moved) this.updateBounds(count);
    if (mesh.boundingSphere === null) mesh.computeBoundingSphere();

    let kept = 0;
    let first = count;
    for (let id = 0; id < count; id++) {
      const j = id * 4;
      const x = spheres[j], y = spheres[j + 1], z = spheres[j + 2], r = spheres[j + 3];
      if (!intersects(frustum, x, y, z, r) && !(shadowFrustum && intersects(shadowFrustum, x, y, z, r))) continue;
      if (changed || kept >= this.renderCount || renderIds[kept] !== id) {
        first = Math.min(first, kept);
        renderIds[kept] = id;
        for (let k = 0; k < 16; k++) this.renderMatrices[kept * 16 + k] = this.sourceMatrices[id * 16 + k];
        for (let k = 0; k < 3; k++) this.renderColors[kept * 3 + k] = this.sourceColors[id * 3 + k];
      }
      kept++;
    }
    if (first < kept) {
      // A render can have queued source changes or a previous upload may
      // still be pending. Upload the entire live prefix in these cases.
      if (changed || matrix.updateRanges.length || color.updateRanges.length) first = 0;
      this.markUpload(matrix, this.matricesRange, first, kept);
      this.markUpload(color, this.colorsRange, first, kept);
    }
    this.renderCount = kept;
    this.sourceCount = count;
    this.matrixVersion = matrix.version;
    this.colorVersion = color.version;
    this.wasCompacted = true;
    mesh.count = kept;
    matrix.array = this.renderMatrices;
    color.array = this.renderColors;
  }

  markUpload(attribute, range, first, count) {
    range.start = first * attribute.itemSize;
    range.count = (count - first) * attribute.itemSize;
    attribute.updateRanges.length = 1;
    attribute.updateRanges[0] = range;
    attribute.needsUpdate = true;
  }

  restore() {
    if (this.matrix.array !== this.renderMatrices) return;
    this.mesh.count = this.sourceCount;
    this.matrix.array = this.sourceMatrices;
    this.color.array = this.sourceColors;
  }

  useSource() {
    this.restore();
    if (!this.wasCompacted) return;
    // Mark the stock prefix dirty because the GL buffer held compact data.
    this.markUpload(this.matrix, this.matricesRange, 0, this.mesh.count);
    this.markUpload(this.color, this.colorsRange, 0, this.mesh.count);
    this.wasCompacted = false;
    this.sourceCount = -1;
  }
}

/**
 * A/B hook for the low-graphics Ride frame probe. Set mode to false, 'far'
 * (non-casting far trees), or 'all' (trees and rocks, retaining sun casters).
 */
export function sceneryVisibility(world, scene, rideCamera) {
  const entries = [];
  if (world.quality === 'low') {
    for (const mesh of world.group.children) {
      if (!mesh.isInstancedMesh || !/^(?:trees-|rocks$)/.test(mesh.name)) continue;
      entries.push(new CompactInstances(mesh));
    }
  }
  const mainClip = new THREE.Matrix4(), sunClip = new THREE.Matrix4(), clip = new THREE.Matrix4();
  const view = new THREE.Frustum(), shadow = new THREE.Frustum();
  const sun = world.sun;
  const shadowPose = new THREE.OrthographicCamera();
  const shadowTarget = new THREE.Vector3();
  const before = scene.onBeforeRender, after = scene.onAfterRender;

  const hook = {
    mode: false,
    dispose() {
      if (scene.onBeforeRender === prepare) scene.onBeforeRender = before;
      if (scene.onAfterRender === restore) scene.onAfterRender = after;
      for (const entry of entries) entry.useSource();
    },
  };
  function prepare(renderer, target, camera, renderTarget) {
    before.call(this, renderer, target, camera, renderTarget);
    const active = hook.mode && camera === rideCamera && camera.isPerspectiveCamera &&
      !camera.reversedDepth && world.group.parent === scene && world.group.visible;
    if (active) mainClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const shadows = renderer.shadowMap;
    const updatingShadow = shadows.enabled && (shadows.autoUpdate || shadows.needsUpdate);
    const shadowSupported = sun?.isDirectionalLight && !renderer.capabilities?.reversedDepthBuffer &&
      shadows.type === THREE.PCFShadowMap;
    const cullShadow = active && hook.mode === 'all' && updatingShadow && shadowSupported &&
      (sun.shadow.autoUpdate || sun.shadow.needsUpdate);
    if (cullShadow) {
      // Ride's sole shadow caster light is its directional sun. At this hook
      // the renderer has updated both light and target world transforms.
      const sc = sun.shadow.camera;
      shadowPose.position.setFromMatrixPosition(sun.matrixWorld);
      shadowPose.up.copy(sc.up);
      shadowPose.lookAt(shadowTarget.setFromMatrixPosition(sun.target.matrixWorld));
      shadowPose.updateMatrixWorld();
      sunClip.multiplyMatrices(sc.projectionMatrix, shadowPose.matrixWorldInverse);
    }
    for (const entry of entries) {
      const mesh = entry.mesh;
      const casts = mesh.castShadow;
      if (!active || (hook.mode === 'far' && !mesh.name.endsWith('-far')) ||
          (updatingShadow && !shadowSupported)) {
        entry.useSource();
        continue;
      }
      view.setFromProjectionMatrix(clip.multiplyMatrices(mainClip, mesh.matrixWorld));
      if (casts && cullShadow) shadow.setFromProjectionMatrix(clip.multiplyMatrices(sunClip, mesh.matrixWorld));
      entry.prepare(view, casts && cullShadow ? shadow : null);
    }
  }
  function restore(renderer, target, camera) {
    for (const entry of entries) entry.restore();
    after.call(this, renderer, target, camera);
  }

  scene.onBeforeRender = prepare;
  scene.onAfterRender = restore;
  return hook;
}
