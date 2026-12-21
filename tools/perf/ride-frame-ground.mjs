// Alternate shader for the fixed-scene profile. It is never imported by the game.
import { Box3, BufferAttribute, BufferGeometry, Frustum, Matrix4, Mesh, Sphere, Vector3 } from 'three';
export { LessDepth } from 'three';
export function terrainProbe(original, variant) {
  const material = original.clone();
  material.customProgramCacheKey = () => original.customProgramCacheKey() + '-probe-' + variant;
  material.onBeforeCompile = shader => {
    original.onBeforeCompile(shader);
    if (variant === 'plainGround') {
      shader.fragmentShader = replace(shader.fragmentShader,
        /vec4 lG = thgLayer[\s\S]*?diffuseColor\.rgb \*= albedo \* 1\.18;/,
        'float splatH = 0.0, splatWet = 0.0, bR = 0.0, bs = 1.0;');
      return;
    }
    const source = shader.fragmentShader;
    const gradient = `
      struct ThgLayerUv { vec2 b, c, a0, a1; };
      ThgLayerUv thgLayerUv(vec2 p) {
        vec2 pr = mat2(0.8, -0.6, 0.6, 0.8) * p;
        return ThgLayerUv(p * 0.071 + vec2(0.37, 0.71), p * 0.0123 + vec2(0.13, 0.29),
          p * 0.42, pr * 0.37 + vec2(0.53, 0.19));
      }
      ThgLayerUv thgLayerDx(ThgLayerUv uv) { return ThgLayerUv(dFdx(uv.b), dFdx(uv.c), dFdx(uv.a0), dFdx(uv.a1)); }
      ThgLayerUv thgLayerDy(ThgLayerUv uv) { return ThgLayerUv(dFdy(uv.b), dFdy(uv.c), dFdy(uv.a0), dFdy(uv.a1)); }
      vec4 thgLayerGrad(sampler2D t, ThgLayerUv uv, ThgLayerUv dx, ThgLayerUv dy) {
        vec4 b = textureGrad(t, uv.b, dx.b, dy.b);
        vec4 c = textureGrad(t, uv.c, dx.c, dy.c);
        vec4 a0 = textureGrad(t, uv.a0, dx.a0, dy.a0);
        vec4 a1 = textureGrad(t, uv.a1, dx.a1, dy.a1);
        vec4 a = mix(a0, a1, smoothstep(0.4, 0.6, b.a * 0.7 + c.a * 0.7 - 0.2));
        vec3 col = a.rgb * mix(vec3(1.0), b.rgb * 1.9, 0.38) * mix(1.0, dot(c.rgb, vec3(0.33)) * 2.3, 0.3);
        return vec4(col, mix(a.a, b.a, 0.35));
      }
    `;
    shader.fragmentShader = replace(source, 'vec3 thgPerturb(', gradient + 'vec3 thgPerturb(');
    shader.fragmentShader = replace(shader.fragmentShader, 'vec2 wp = vWPos.xz;', `
      vec2 wp = vWPos.xz;
      ThgLayerUv dUv = thgLayerUv(wp), vUv = thgLayerUv(wp * 1.3), rUv = thgLayerUv(wp * 0.5);
      ThgLayerUv dDx = thgLayerDx(dUv), dDy = thgLayerDy(dUv);
      ThgLayerUv vDx = thgLayerDx(vUv), vDy = thgLayerDy(vUv);
      ThgLayerUv rDx = thgLayerDx(rUv), rDy = thgLayerDy(rUv);
    `);
    shader.fragmentShader = replace(shader.fragmentShader, /vec4 lG = thgLayer[^;]+;[\s\S]*?float wG = [^;]+;/, `
      vec4 sp = clamp(vSplat, 0.0, 1.0);
      float wG = max(0.0, 1.0 - sp.x - sp.y - sp.z - sp.w);
      vec4 lG = thgLayer(tGrass, wp), lD = vec4(0.0), lV = vec4(0.0), lR = vec4(0.0);
      float grassFloor = lG.a * 0.8 + wG - 0.22;
      float otherCeil = max(max(0.8 + sp.x, 0.8 + sp.y), max(0.8 + sp.z, 0.3 + sp.w));
      // Normalized texture alpha and every interpolation factor lie in [0, 1].
      // The guard includes a margin for floating-point evaluation differences.
      ${variant === 'skipGrass' ? 'if (grassFloor <= otherCeil + 0.00001)' : ''} {
        lD = thgLayerGrad(tDirt, dUv, dDx, dDy);
        lV = thgLayerGrad(tGravel, vUv, vDx, vDy);
        lR = thgLayerGrad(tRock, rUv, rDx, rDy);
      }
    `);
  };
  return material;
}

function replace(source, pattern, replacement) {
  if ((typeof pattern === 'string' ? source.indexOf(pattern) : source.search(pattern)) < 0) throw new Error('Ground shader hook changed: ' + pattern);
  return source.replace(pattern, replacement);
}

// Constant splat across the whole triangle also holds for helper fragments at
// its edge, so their implicit texture and bump derivatives remain well-defined.
export function grassOnlyGround(ground, textures) {
  const alphaMin = texture => {
    let min = 255;
    const { data } = texture.image;
    for (let i = 3; i < data.length; i += 4) min = Math.min(min, data[i]);
    return min / 255;
  };
  if (1 + alphaMin(textures.grass) * 0.8 - 0.22 <= 0.8 + 0.00001) {
    throw new Error('Grass alpha too low to rule out other layers');
  }
  return ground.map(mesh => {
    const { geometry, material } = mesh;
    const original = geometry.index;
    const splat = geometry.attributes.splat.array;
    const pure = index => splat[index * 4] === 0 && splat[index * 4 + 1] === 0
      && splat[index * 4 + 2] === 0 && splat[index * 4 + 3] === 0;
    const values = original.array;
    const indices = new values.constructor(values.length);
    let offset = 0;
    for (let i = 0; i < values.length; i += 3) {
      if (!(pure(values[i]) && pure(values[i + 1]) && pure(values[i + 2]))) {
        indices[offset++] = values[i];
        indices[offset++] = values[i + 1];
        indices[offset++] = values[i + 2];
      }
    }
    const mixed = offset;
    for (let i = 0; i < values.length; i += 3) {
      if (pure(values[i]) && pure(values[i + 1]) && pure(values[i + 2])) {
        indices[offset++] = values[i];
        indices[offset++] = values[i + 1];
        indices[offset++] = values[i + 2];
      }
    }
    const split = new original.constructor(indices, 1);
    const grass = material.clone();
    grass.customProgramCacheKey = () => material.customProgramCacheKey() + '-pure-grass';
    grass.onBeforeCompile = shader => {
      material.onBeforeCompile(shader);
      shader.fragmentShader = replace(shader.fragmentShader, /lD = thgLayer[^;]+;/,
        'lD = vec4(0.0), lV = vec4(0.0), lR = vec4(0.0);');
    };
    return {
      mixedTriangles: mixed / 3,
      pureTriangles: (values.length - mixed) / 3,
      use(enabled) {
        geometry.clearGroups();
        geometry.setIndex(enabled ? split : original);
        if (enabled) {
          if (mixed) geometry.addGroup(0, mixed, 0);
          if (mixed < indices.length) geometry.addGroup(mixed, indices.length - mixed, 1);
          mesh.material = [material, grass];
        }
      },
      dispose() {
        // The probe owns the alternate mesh resources. Release the alternate
        // index using Three's public disposal event before restoring the original.
        geometry.setIndex(split);
        geometry.dispose();
        this.use(false);
        grass.dispose();
      },
    };
  });
}

// Preserve the original material, vertex attributes and triangles. Shared
// attributes upload once. Conservative bounds use every indexed vertex.
export function terrainTiles(terrain, tileCells = 64) {
  const { geometry, material, parent } = terrain;
  const n = Math.sqrt(geometry.attributes.position.count);
  const oldIndices = geometry.index.array;
  if (!Number.isInteger(n) || oldIndices.length !== 6 * (n - 1) ** 2) throw new Error('Expected terrain grid');
  const chunks = [];
  const point = new Vector3();
  for (let row = 0; row < n - 1; row += tileCells) {
    for (let column = 0; column < n - 1; column += tileCells) {
      const rowEnd = Math.min(row + tileCells, n - 1);
      const columnEnd = Math.min(column + tileCells, n - 1);
      const stride = 6 * (columnEnd - column);
      const indices = new oldIndices.constructor(stride * (rowEnd - row));
      for (let r = row; r < rowEnd; r++) {
        const start = 6 * (r * (n - 1) + column);
        indices.set(oldIndices.subarray(start, start + stride), (r - row) * stride);
      }
      const tile = new BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) tile.setAttribute(name, attribute);
      tile.setIndex(new BufferAttribute(indices, 1));
      const bounds = new Box3();
      for (let r = row; r <= rowEnd; r++) {
        for (let c = column; c <= columnEnd; c++) bounds.expandByPoint(point.fromBufferAttribute(tile.attributes.position, r * n + c));
      }
      tile.boundingBox = bounds;
      tile.boundingSphere = bounds.getBoundingSphere(new Sphere());
      tile.boundingSphere.radius += 0.1;
      const mesh = new Mesh(tile, material);
      mesh.name = 'terrain-tile';
      mesh.receiveShadow = terrain.receiveShadow;
      mesh.visible = false;
      parent.add(mesh);
      chunks.push(mesh);
    }
  }
  return {
    use(enabled) {
      terrain.visible = !enabled;
      for (const mesh of chunks) mesh.visible = enabled;
    },
    dispose() {
      this.use(false);
      for (const mesh of chunks) {
        mesh.removeFromParent();
        // These attributes belong to the baseline geometry.
        for (const name of Object.keys(mesh.geometry.attributes)) mesh.geometry.deleteAttribute(name);
        mesh.geometry.dispose();
      }
    },
  };
}

// Keep one draw with the same vertex data. Emit neighboring rows together so
// the post-transform cache can retain their vertices across cell edges.
export function cacheTerrain(terrain, tileCells = 8) {
  const { geometry } = terrain;
  const n = Math.sqrt(geometry.attributes.position.count);
  const original = geometry.index;
  const indices = new original.array.constructor(original.count);
  if (!Number.isInteger(n) || original.count !== 6 * (n - 1) ** 2) throw new Error('Expected terrain grid');
  let offset = 0;
  for (let row = 0; row < n - 1; row += tileCells) {
    for (let column = 0; column < n - 1; column += tileCells) {
      const rowEnd = Math.min(row + tileCells, n - 1);
      const columnEnd = Math.min(column + tileCells, n - 1);
      const stride = 6 * (columnEnd - column);
      for (let r = row; r < rowEnd; r++) {
        const start = 6 * (r * (n - 1) + column);
        indices.set(original.array.subarray(start, start + stride), offset);
        offset += stride;
      }
    }
  }
  const tiled = new BufferAttribute(indices, 1);
  return {
    use(enabled) {
      geometry.setIndex(enabled ? tiled : original);
    },
    dispose() {
      geometry.setIndex(tiled);
      geometry.dispose();
      this.use(false);
    },
  };
}

// Bound contiguous intervals of the original index. A frame draws one range
// covering every interval that intersects the camera, in the original order.
export function terrainDrawRange(mesh, indicesPerBox = 6144) {
  const { geometry } = mesh;
  const { position } = geometry.attributes;
  const indices = geometry.index.array;
  const point = new Vector3();
  const boxes = [];
  for (let first = 0; first < indices.length; first += indicesPerBox) {
    const box = new Box3();
    const end = Math.min(first + indicesPerBox, indices.length);
    for (let i = first; i < end; i++) box.expandByPoint(point.fromBufferAttribute(position, indices[i]));
    // Keep triangles near a frustum plane despite CPU/GPU float rounding.
    boxes.push(box.expandByScalar(0.125));
  }
  const matrix = new Matrix4();
  const frustum = new Frustum();
  return camera => {
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
    let first = 0, end = boxes.length;
    while (first < end && !frustum.intersectsBox(boxes[first])) first++;
    while (end > first && !frustum.intersectsBox(boxes[end - 1])) end--;
    const start = Math.min(indices.length, first * indicesPerBox);
    geometry.setDrawRange(start, Math.min(indices.length, end * indicesPerBox) - start);
  };
}
