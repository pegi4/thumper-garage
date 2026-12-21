import { BoxGeometry, BufferAttribute, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Builder for the Three.js rounded-box shape. Integer segments 1..6 reuse a
// bounded, immutable per-totalSegments template (normals + unit signs + the
// radius-independent UV angle coefficients), so repeated construction skips the
// per-vertex normalize/angleTo. The result stays a real RoundedBoxGeometry
// instance. Anything else (segments 0, >6, non-integral or unusual) passes
// straight through to the addon so bytes, metadata and clone behavior are exact.

const _normal = new Vector3();
const _proj = new Vector3();

// Per face: [dimA, compA, dimB, compB]. dims 0=width 1=height 2=depth;
// comp=1 means the component is emitted as 1.0 - value.
const FACE_DIMS = [
  [2, 0, 1, 1], [2, 1, 1, 1], [0, 1, 2, 0],
  [0, 1, 2, 1], [0, 1, 1, 1], [0, 0, 1, 1],
];
// Per face: face direction and the (uvAxis, projectionAxis) of the two getUv calls.
const FACE_AXES = [
  [[1, 0, 0], ['z', 'y'], ['y', 'z']],
  [[-1, 0, 0], ['z', 'y'], ['y', 'z']],
  [[0, 1, 0], ['x', 'z'], ['z', 'x']],
  [[0, -1, 0], ['x', 'z'], ['z', 'x']],
  [[0, 0, 1], ['x', 'y'], ['y', 'x']],
  [[0, 0, -1], ['x', 'y'], ['y', 'x']],
];

// Only integer corner counts 1..6 enter the template path.
const templates = [];

// Radius-independent UV coefficient: [arcAngleRatio, branchIsSignedPlus].
function uvCoeff(normal, uvAxis, projAxis, faceDir) {
  _proj.copy(normal);
  _proj[projAxis] = 0;
  _proj.normalize();

  return [
    1.0 - (_proj.angleTo(faceDir) / (Math.PI / 4)),
    Math.sign(_proj[uvAxis]) === 1 ? 1 : 0,
];
}

// Radius/dimension-dependent plane/arc UV split: [arcUvRatio, lenUv].
function dimCoeff(sideLength, radius) {
  const arc = 2 * Math.PI * radius / 4;
  const center = Math.max(sideLength - 2 * radius, 0);
  return [0.5 * arc / (arc + center), center / (arc + center)];
}

// One immutable numeric template per totalSegments.
function buildTemplate(totalSegments) {
  const unit = new BoxGeometry(1, 1, 1, totalSegments, totalSegments, totalSegments).toNonIndexed();
  const pos = unit.attributes.position.array;
  const count = pos.length / 3;
  const floatsPerFace = pos.length / 6;
  const half = 0.5 / totalSegments;

  const normals = new Float64Array(count * 3); // keep double for angle/position math
  const sign = [new Int8Array(count), new Int8Array(count), new Int8Array(count)];
  const arc = [new Float64Array(count), new Float64Array(count)];
  const branch = [new Int8Array(count), new Int8Array(count)];

  const faceDir = new Vector3();

  for (let i = 0; i < count; i++) {
    const k = i * 3;
    const s = [Math.sign(pos[k]), Math.sign(pos[k + 1]), Math.sign(pos[k + 2])];
    _normal.set(pos[k] - s[0] * half, pos[k + 1] - s[1] * half, pos[k + 2] - s[2] * half).normalize();

    normals[k] = _normal.x;
    normals[k + 1] = _normal.y;
    normals[k + 2] = _normal.z;
    sign[0][i] = s[0];
    sign[1][i] = s[1];
    sign[2][i] = s[2];

    const side = Math.floor(k / floatsPerFace);
    const fd = FACE_AXES[side][0];
    faceDir.set(fd[0], fd[1], fd[2]);

    for (let c = 0; c < 2; c++) {
      const axes = FACE_AXES[side][c + 1];
      const [cA, cB] = uvCoeff(_normal, axes[0], axes[1], faceDir);
      arc[c][i] = cA;
      branch[c][i] = cB;
    }
  }

  unit.dispose();
  return { count, floatsPerFace, normals, sign, arc, branch };
}

// Fresh, independent arrays for one geometry.
function buildFast(t, width, height, depth, radius) {
  const count = t.count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const box = [width / 2 - radius, height / 2 - radius, depth / 2 - radius];
  const dims = [dimCoeff(width, radius), dimCoeff(height, radius), dimCoeff(depth, radius)];
  const n = t.normals;
  const s = t.sign;
  const arc = t.arc;
  const branch = t.branch;
  const floatsPerFace = t.floatsPerFace;

  for (let i = 0; i < count; i++) {
    const p = i * 3;
    const u = i * 2;
    const side = Math.floor(p / floatsPerFace);
    const f = FACE_DIMS[side];

    positions[p] = box[0] * s[0][i] + n[p] * radius;
    positions[p + 1] = box[1] * s[1][i] + n[p + 1] * radius;
    positions[p + 2] = box[2] * s[2][i] + n[p + 2] * radius;
    normals[p] = n[p];
    normals[p + 1] = n[p + 1];
    normals[p + 2] = n[p + 2];

    const c0 = dims[f[0]];
    const v0 = branch[0][i] === 1 ? arc[0][i] * c0[0] : c0[1] + c0[0] + c0[0] * (1.0 - arc[0][i]);
    uvs[u] = f[1] === 1 ? 1.0 - v0 : v0;

    const c1 = dims[f[2]];
    const v1 = branch[1][i] === 1 ? arc[1][i] * c1[0] : c1[1] + c1[0] + c1[0] * (1.0 - arc[1][i]);
    uvs[u + 1] = f[3] === 1 ? 1.0 - v1 : v1;
  }

  return { positions, normals, uvs };
}

function attachGroups(geometry, totalSegments) {
  const per = 6 * totalSegments * totalSegments;
  for (let k = 0; k < 6; k++) geometry.addGroup(k * per, per, k);
}

/**
 * Build a rounded box geometry. Short-circuits through a cached template for the
 * common integer segments 1..6; otherwise defers to the Three.js addon verbatim.
 *
 * @param {number} [width=1] - Edge length parallel to X.
 * @param {number} [height=1] - Edge length parallel to Y.
 * @param {number} [depth=1] - Edge length parallel to Z.
 * @param {number} [segments=2] - Segments forming the rounded corners.
 * @param {number} [radius=0.1] - Radius of the rounded corners.
 * @returns {RoundedBoxGeometry}
 */
export function roundedBoxGeometry(width = 1, height = 1, depth = 1, segments = 2, radius = 0.1) {
  if (Number.isInteger(segments) && segments >= 1 && segments <= 6 &&
        width > 0 && height > 0 && depth > 0 && radius > 0 &&
        Number.isFinite(width + height + depth + radius)) {
    const total = segments * 2 + 1;
    const clamped = Math.min(width / 2, height / 2, depth / 2, radius);

    const geometry = new RoundedBoxGeometry(width, height, depth, 0, clamped);
    const { positions, normals, uvs } = buildFast(templates[segments] ??= buildTemplate(total), width, height, depth, clamped);

    geometry.index = null;
    geometry.groups.length = 0;
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    attachGroups(geometry, total);
    geometry.parameters = { width, height, depth, segments, radius: clamped };

    return geometry;
  }

  return new RoundedBoxGeometry(width, height, depth, segments, radius);
}
