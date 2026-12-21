import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { specsFor } from '../src/data/specs.js';
import { setDetail } from '../src/core/primitives.js';
import { portablePartMetadata } from './portable-viewer/part-metadata.mjs';

const clipName = 'Explode and reassemble';
const halfDuration = 3;
const halfSamples = 120;

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function portableScene(model, { id, name, colorIndex, variant }) {
  const partByObject = new Map(model.parts.map((part) => [part.object, part]));
  const outputByObject = new Map();
  const materials = new Map();
  const geometries = new Map();
  const matrix = new THREE.Matrix4();

  function cleanMaterial(material) {
    if (!materials.has(material)) {
      check(material.isMeshStandardMaterial || material.isMeshBasicMaterial,
        `unsupported material ${material.type}`);
      const portable = material.clone();
      portable.name = '';
      portable.userData = {};
      materials.set(material, portable);
    }
    return materials.get(material);
  }

  function cleanGeometry(geometry) {
    if (!geometries.has(geometry)) {
      if (!Object.keys(geometry.userData).length) {
        geometries.set(geometry, geometry);
      } else {
        const portable = geometry.clone();
        portable.userData = {};
        geometries.set(geometry, portable);
      }
    }
    return geometries.get(geometry);
  }

  function clone(source) {
    check(source.visible, `unexpected hidden stock node ${source.name}`);
    const meshOptions = source.isMesh ? [
      cleanGeometry(source.geometry),
      Array.isArray(source.material) ? source.material.map(cleanMaterial) : cleanMaterial(source.material),
    ] : [];
    const output = source.isMesh && !source.isInstancedMesh
      ? new THREE.Mesh(...meshOptions)
      : new THREE.Group();
    outputByObject.set(source, output);
    output.position.copy(source.position);
    output.quaternion.copy(source.quaternion);
    output.scale.copy(source.scale);
    output.name = source.name;

    const part = partByObject.get(source);
    if (part) {
      output.name = `${part.name} [${part.id}]`;
      output.userData = { partId: part.id, partName: part.name, group: part.group, ...portablePartMetadata(part.info) };
    } else if (source === model.root) {
      output.name = name;
      output.userData = {
        bikeId: model.id, bikeName: name, wheelbaseMetres: model.geometry.wheelbase, modelId: id, colorIndex,
        ...(variant && { variant }),
      };
    } else if (source === model.rig.frontWheel || source === model.rig.rearWheel) {
      output.userData = { axle: source === model.rig.frontWheel ? 'front' : 'rear' };
    }

    if (source.isInstancedMesh) {
      check(!source.instanceColor && !source.morphTexture, `unsupported instance state on ${source.name}`);
      for (let i = 0; i < source.count; i++) {
        const link = new THREE.Mesh(...meshOptions);
        source.getMatrixAt(i, matrix);
        matrix.decompose(link.position, link.quaternion, link.scale);
        link.name = `${source.name || part?.id || 'Instance'} ${i + 1}`;
        output.add(link);
      }
    }
    for (const child of source.children) output.add(clone(child));
    return output;
  }

  return { root: clone(model.root), outputByObject };
}

function animateExplosion(model, outputByObject) {
  const parts = model.parts.filter((part) => part.explodeLocal.lengthSq() > 0);
  const frames = 2 * halfSamples + 1;
  const times = Array.from({ length: frames }, (_, i) => halfDuration * i / halfSamples);
  const positions = parts.map(() => []);
  for (let i = 0; i < frames; i++) {
    model.setExplode(1 - Math.abs(1 - i / halfSamples));
    parts.forEach((part, j) => part.object.position.toArray(positions[j], i * 3));
  }
  model.setExplode(0);
  const tracks = parts.map((part, i) =>
    new THREE.VectorKeyframeTrack(outputByObject.get(part.object).uuid + '.position', times, positions[i]));
  return new THREE.AnimationClip(clipName, 2 * halfDuration, tracks);
}

function trianglesByPart(root, sourcePartByObject = new Map()) {
  const counts = new Map();
  function visit(o, parentId) {
    const id = sourcePartByObject.get(o)?.id ?? o.userData.partId ?? parentId;
    if (o.isMesh) {
      const geometry = o.geometry;
      const count = (geometry.index ?? geometry.attributes.position).count;
      const used = Array.isArray(o.material)
        ? geometry.groups.reduce((sum, group) => sum + group.count, 0)
        : count;
      counts.set(id, (counts.get(id) ?? 0) + used / 3 * (o.isInstancedMesh ? o.count : 1));
    }
    for (const child of o.children) visit(child, id);
  }
  visit(root);
  return counts;
}

function verifyLiveryPixels(originalMaps, importedMaps) {
  if (!originalMaps.size) return 0;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  function sample(texture, flipped) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    if (flipped) {
      ctx.translate(0, canvas.height);
      ctx.scale(1, -1);
    }
    ctx.drawImage(texture.image, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  }

  const candidates = [...importedMaps.values()].map((map) => sample(map, false));
  let largestError = 0;
  for (const original of originalMaps.values()) {
    const expected = sample(original, original.flipY);
    let bestError = Infinity;
    for (const pixels of candidates) {
      let difference = 0;
      for (let i = 0; i < pixels.length; i++) difference += Math.abs(expected[i] - pixels[i]);
      bestError = Math.min(bestError, difference / pixels.length);
    }
    largestError = Math.max(largestError, bestError);
  }
  check(largestError < 2, `imported livery pixels differ by ${largestError}`);
  return largestError;
}

function verifyImport(model, portable, gltf, animation, expectedParts) {
  const assemblies = new Map();
  const axles = new Map();
  const checkedGeometry = new Set();
  const embeddedMaps = new Map();

  gltf.scene.traverse((object) => {
    const { partId, axle } = object.userData;
    if (partId) {
      check(!assemblies.has(partId), `duplicate part ${partId}`);
      assemblies.set(partId, object);
    }
    if (axle) {
      check(!axles.has(axle), `duplicate axle ${axle}`);
      axles.set(axle, object);
    }
    check(object.matrix.elements.every(Number.isFinite), `nonfinite matrix on ${object.name}`);
    if (!object.isMesh) return;
    check(!object.isInstancedMesh, 'a mesh requires instancing support');
    const material = object.material;
    if (material.map) embeddedMaps.set(material.map.source, material.map);
    const geometry = object.geometry;
    if (checkedGeometry.has(geometry)) return;
    checkedGeometry.add(geometry);
    const { position, normal, uv } = geometry.attributes;
    for (const attr of Object.values(geometry.attributes)) {
      check(attr.count === position.count && attr.array.every(Number.isFinite), 'invalid vertex data');
    }
    check(normal && position.count > 0, 'empty mesh or missing normals');
    check(!material.map || uv, 'textured mesh missing UVs');
    for (let i = 0; i < normal.count; i++) {
      const x = normal.getX(i), y = normal.getY(i), z = normal.getZ(i);
      check(Math.abs(x * x + y * y + z * z - 1) < 0.001, 'non-unit vertex normal');
    }
    if (geometry.index) {
      check(geometry.index.array.every((i) => i >= 0 && i < position.count), 'bad triangle index');
    }
  });

  check(model.parts.length === expectedParts && assemblies.size === expectedParts, 'unexpected part count');
  const sourceMaps = new Map();
  model.root.traverse((node) => {
    if (!node.isMesh) return;
    for (const material of [node.material].flat()) {
      if (material.map) sourceMaps.set(material.map.source, material.map);
    }
  });
  check(embeddedMaps.size === sourceMaps.size,
    `base color map inventory differs: ${sourceMaps.size} vs ${embeddedMaps.size}`);
  const liveryPixelError = verifyLiveryPixels(sourceMaps, embeddedMaps);
  const originals = trianglesByPart(model.root, new Map(model.parts.map((part) => [part.object, part])));
  const imported = trianglesByPart(gltf.scene);
  check(originals.size === imported.size, 'unexpected mesh ownership');
  for (const [partId, count] of originals) {
    check(count === imported.get(partId), `triangle inventory differs for ${partId ?? 'rig'}: ${count} vs ${imported.get(partId)}`);
  }
  for (const { id, name, group, info } of model.parts) {
    const assembly = assemblies.get(id);
    check(assembly?.userData.partName === name && assembly.userData.group === group, `lost name or group on ${id}`);
    for (const [key, value] of Object.entries(portablePartMetadata(info))) {
      check(assembly.userData[key] === value, `lost ${key} on ${id}`);
    }
    check(imported.get(id) > 0, `no selectable geometry for ${id}`);
  }
  const front = axles.get('front'), rear = axles.get('rear');
  check(front && rear, 'missing axle nodes');

  model.root.updateMatrixWorld(true);
  gltf.scene.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  const frontPos = front.getWorldPosition(new THREE.Vector3());
  const rearPos = rear.getWorldPosition(new THREE.Vector3());
  check(frontPos.distanceTo(model.rig.frontWheel.getWorldPosition(pos)) < 1e-6, 'changed front axle coordinates');
  check(rearPos.distanceTo(model.rig.rearWheel.getWorldPosition(pos)) < 1e-6, 'changed rear axle coordinates');
  const wheelbase = Math.abs(frontPos.x - rearPos.x);
  check(Math.abs(wheelbase - model.geometry.wheelbase) < 1e-6, 'wrong longitudinal axle separation');

  function poseError(t) {
    model.setExplode(t);
    model.root.updateMatrixWorld(true);
    gltf.scene.updateMatrixWorld(true);
    let largest = 0;
    for (const part of model.parts) {
      const originalMatrix = part.object.matrixWorld.elements;
      const importedMatrix = assemblies.get(part.id).matrixWorld.elements;
      for (let i = 0; i < 16; i++) largest = Math.max(largest, Math.abs(originalMatrix[i] - importedMatrix[i]));
    }
    return largest;
  }

  const assembledError = poseError(0);
  check(assembledError < 1e-6, `assembled matrices differ by ${assembledError}`);
  let peakError = null, reassembledError = null, interpolatedError = null;
  let setImportedExplode;
  if (animation) {
    check(gltf.animations.length === 1 && gltf.animations[0].name === clipName, 'missing explode animation');
    const clip = gltf.animations[0];
    check(clip.duration === 2 * halfDuration, 'wrong explode clip duration');
    const mixer = new THREE.AnimationMixer(gltf.scene);
    const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    const setTime = (time) => {
      action.reset().play();
      mixer.setTime(time);
    };
    setTime(halfDuration);
    peakError = poseError(1);
    check(peakError < 1e-6, `peak explode matrices differ by ${peakError}`);
    setTime(2 * halfDuration);
    reassembledError = poseError(0);
    check(reassembledError < 1e-6, `reassembled matrices differ by ${reassembledError}`);
    interpolatedError = 0;
    for (const t of [0.163, 0.321, 0.533, 0.721, 0.923]) {
      setTime(halfDuration * t);
      interpolatedError = Math.max(interpolatedError, poseError(t));
      setTime(halfDuration * (2 - t));
      interpolatedError = Math.max(interpolatedError, poseError(t));
    }
    check(interpolatedError < 0.0002, `interpolated animation differs by ${interpolatedError}`);
    setImportedExplode = (t) => setTime(halfDuration * t);
  } else {
    check(gltf.animations.length === 0, 'static export contains animations');
    setImportedExplode = () => {};
  }

  function setSourceExplode(t) {
    model.setExplode(t);
    for (const part of model.parts) portable.outputByObject.get(part.object).position.copy(part.object.position);
  }

  return {
    setImportedExplode, setSourceExplode,
    stats: {
      parts: assemblies.size, triangles: [...imported.values()].reduce((a, b) => a + b, 0),
      checkedGeometries: checkedGeometry.size, baseColorMaps: embeddedMaps.size, liveryPixelError,
      axleSeparationMetres: wheelbase, frontAxle: frontPos.toArray(), rearAxle: rearPos.toArray(),
      assembledError, peakError, reassembledError, interpolatedError,
    },
  };
}

async function save(path, data) {
  const result = await fetch('/write/' + path, { method: 'POST', body: data });
  check(result.ok, `unable to write ${path}`);
}

async function verifyVisuals(id, portableRoot, importedRoot, verify, animation) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const canvas = renderer.domElement;
  renderer.setSize(1000, 620);
  renderer.setClearColor(0x252731);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.05);
  scene.environment = environment.texture;
  scene.add(new THREE.HemisphereLight(0xebf4ff, 0x53566b, 1.2));
  const top = new THREE.DirectionalLight(0xfff0da, 2.2);
  top.position.set(1, 3, 4);
  scene.add(top);
  const camera = new THREE.PerspectiveCamera(29, canvas.width / canvas.height, 0.03, 30);
  const compareCanvas = document.createElement('canvas');
  compareCanvas.width = canvas.width;
  compareCanvas.height = canvas.height;
  const ctx = compareCanvas.getContext('2d', { willReadFrequently: true });

  const results = [];
  try {
    for (const [mode, t] of [['assembled', 0], ['exploded', animation ? 1 : 0]]) {
      verify.setSourceExplode(t);
      verify.setImportedExplode(t);
      const box = new THREE.Box3().setFromObject(importedRoot);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const radius = Math.max(size.x / 1.45, size.y, size.z * 0.86);
      const offset = new THREE.Vector3(0.27, 0.20, 1).normalize();
      camera.position.copy(center).addScaledVector(offset, radius * 2.55);
      camera.lookAt(center);
      const sample = (root) => {
        scene.add(root);
        renderer.render(scene, camera);
        ctx.drawImage(canvas, 0, 0);
        scene.remove(root);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      const source = sample(portableRoot), imported = sample(importedRoot);
      let foreground = 0, colorError = 0;
      for (let i = 0; i < source.length; i += 4) {
        if (source[i] === source[0] && source[i + 1] === source[1] && source[i + 2] === source[2] &&
            imported[i] === imported[0] && imported[i + 1] === imported[1] && imported[i + 2] === imported[2]) continue;
        foreground++;
        for (let c = 0; c < 3; c++) colorError += Math.abs(source[i + c] - imported[i + c]);
      }
      const meanRgbError = colorError / (3 * foreground);
      check(foreground > 5000 && meanRgbError < 16, `bad ${mode} visual match: ${foreground} pixels, RGB error ${meanRgbError}`);
      await save(`${id}-${mode}.png`, await new Promise((resolve) => canvas.toBlob(resolve)));
      results.push({ mode, foregroundPixels: foreground, meanRgbError });
    }
  } finally {
    room.dispose();
    environment.dispose();
    pmrem.dispose();
    renderer.dispose();
  }
  return results;
}

window.exportAssembly = async (options) => {
  const { id, bikeId, colorIndex, animation, expectedParts } = options;
  const { default: bike } = await import(`../src/bikes/${bikeId}.js`);
  setDetail(1);
  const model = await bike.build({ THREE, specs: specsFor(bikeId), colorIndex });
  if (!model._finalized) model.finalize();
  model.setExplode(0);
  const portable = portableScene(model, options);
  const animations = animation ? [animateExplosion(model, portable.outputByObject)] : [];
  const binary = await new GLTFExporter().parseAsync(portable.root, { binary: true, trs: true, animations });
  const imported = await new GLTFLoader().parseAsync(binary, '');
  const verify = verifyImport(model, portable, imported, animation, expectedParts);
  const visuals = await verifyVisuals(id, portable.root, imported.scene, verify, animation);
  await save(id + '.glb', binary);
  return { ...verify.stats, visuals };
};
