import * as THREE from 'three';

// Fixed-pose profile only. The app can change a source's visibility,
// materials or buffers after entering Ride, which this probe does not track.
export function bikeShadowPalette(viewer, model, world, budget = Infinity) {
  let sources = [];
  model.root.traverseVisible(mesh => {
    const { geometry, material } = mesh;
    if (mesh.constructor !== THREE.Mesh || !mesh.castShadow || mesh.customDepthMaterial ||
        mesh.morphTargetInfluences || mesh.layers.mask !== 1 || mesh.matrixWorld.determinant() <= 0 ||
        Array.isArray(material) || !material.visible || material.alphaTest || material.alphaToCoverage ||
        material.alphaHash || material.displacementMap || material.clipShadows || material.wireframe ||
        geometry.drawRange.start || geometry.drawRange.count !== Infinity) return;
    const position = geometry.getAttribute('position');
    if (!position || position.isInterleavedBufferAttribute || position.normalized || position.itemSize !== 3 ||
        !(position.array instanceof Float32Array)) return;
    sources.push(mesh);
  });

  const repeats = new Map();
  for (const mesh of sources) repeats.set(mesh.geometry, 1 + (repeats.get(mesh.geometry) ?? 0));
  const sharedMeshes = [...repeats.values()].filter(count => count > 1).reduce((total, count) => total + count, 0);
  const bytes = mesh => mesh.geometry.attributes.position.count * 13 +
    (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) * 2;
  let estimatedBytes = 0;
  if (Number.isFinite(budget)) {
    sources = sources.toSorted((a, b) => bytes(a) - bytes(b)).filter(mesh => {
      estimatedBytes += bytes(mesh);
      return estimatedBytes <= budget;
    });
  }
  const bins = new Map(), batches = [];
  for (const mesh of sources) {
    const { material } = mesh;
    const side = material.shadowSide ?? material.side;
    const flags = [material.shadowSide !== null, side];
    const key = flags.join(':');
    if (!bins.has(key)) bins.set(key, { flags, meshes: [] });
    bins.get(key).meshes.push(mesh);
  }
  const startup = performance.now();
  let extraBytes = 0;
  for (const { flags, meshes } of bins.values()) {
    for (let start = 0; start < meshes.length; start += 48) {
      const group = meshes.slice(start, start + 48);
      const positions = new Float32Array(group.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.array.length, 0));
      const slots = new Uint8Array(positions.length / 3);
      const IndexArray = slots.length <= 65534 ? Uint16Array : Uint32Array;
      const indices = new IndexArray(group.reduce((sum, mesh) => sum +
        (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count), 0));
      let vertex = 0, index = 0;
      group.forEach(({ geometry }, slot) => {
        const { position } = geometry.attributes;
        positions.set(position.array, 3 * vertex);
        slots.fill(slot, vertex, vertex + position.count);
        const source = geometry.index?.array;
        if (source) for (const i of source) indices[index++] = vertex + i;
        else for (let i = 0; i < position.count; i++) indices[index++] = vertex + i;
        vertex += position.count;
      });
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geom.setAttribute('shadowSlot', new THREE.BufferAttribute(slots, 1));
      geom.setIndex(new THREE.BufferAttribute(indices, 1));
      const palette = group.map(() => new THREE.Matrix4());
      const depth = new THREE.MeshDepthMaterial();
      depth.customProgramCacheKey = () => 'ride-shadow-palette-' + group.length;
      depth.onBeforeCompile = shader => {
        shader.uniforms.uShadowMV = { value: palette };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>
            attribute float shadowSlot;
            uniform mat4 uShadowMV[${group.length}];`)
          .replace('#include <project_vertex>', `
            vec4 mvPosition = uShadowMV[int(shadowSlot)] * vec4(transformed, 1.0);
            gl_Position = projectionMatrix * mvPosition;`);
      };
      const material = new THREE.MeshBasicMaterial(flags[0] ? { shadowSide: flags[1] } : { side: flags[1] });
      const batch = new THREE.Mesh(geom, material);
      batch.name = 'bike-shadow-palette';
      batch.customDepthMaterial = depth;
      batch.frustumCulled = false;
      batch.castShadow = true;
      batch.layers.set(31);
      batch.visible = false;
      const frustum = new THREE.Frustum(), projectionView = new THREE.Matrix4();
      batch.onBeforeShadow = (renderer, object, camera, shadowCamera) => {
        projectionView.multiplyMatrices(shadowCamera.projectionMatrix, shadowCamera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(projectionView, shadowCamera.coordinateSystem, shadowCamera.reversedDepth);
        group.forEach((source, i) => {
          if (!source.frustumCulled || source.intersectsFrustum(frustum)) {
            palette[i].multiplyMatrices(shadowCamera.matrixWorldInverse, source.matrixWorld);
          } else {
            palette[i].elements.fill(0);
          }
        });
      };
      model.root.add(batch);
      batches.push(batch);
      extraBytes += positions.byteLength + slots.byteLength + indices.byteLength;
    }
  }

  const setupMs = performance.now() - startup;
  const layers = world.sun.shadow.camera.layers;
  const mask = layers.mask;
  return {
    stats: { sources: sources.length, batches: batches.length, setupMs, extraBytes, sharedMeshes },
    use(enabled) {
      layers.mask = enabled ? viewer.camera.layers.mask : mask;
      if (enabled) layers.enable(31);
      for (const mesh of sources) mesh.castShadow = !enabled;
      for (const batch of batches) batch.visible = enabled;
    },
    dispose() {
      this.use(false);
      for (const batch of batches) {
        batch.removeFromParent();
        batch.geometry.dispose();
        batch.material.dispose();
        batch.customDepthMaterial.dispose();
      }
    },
  };
}
