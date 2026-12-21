import {
  ACESFilmicToneMapping, AnimationMixer, Box3, Color, DirectionalLight,
  LoopOnce, Mesh, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster,
  Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

const byId = id => document.getElementById(id);
const stage = byId('stage');
const status = byId('model-status');
const explode = byId('explode');
const reset = byId('reset');
const partSelect = byId('part');
const partDetails = byId('part-details');
const partDialog = byId('part-dialog');
const partMetadata = byId('part-metadata');
const detailFields = [
  ['partNo', 'OEM part number'],
  ['oemParent', 'Parent assembly'],
  ['oemComponents', 'Assembly components'],
  ['oemNote', 'Note'],
];

partDetails.addEventListener('click', () => partDialog.showModal());
byId('part-dialog-close').addEventListener('click', () => partDialog.close());

function showPartDetails(part) {
  partMetadata.replaceChildren();
  for (const [key, label] of detailFields) {
    const text = part?.metadata[key];
    if (typeof text !== 'string' || !text) continue;
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = key === 'oemComponents' ? text.replaceAll(' · ', '\n') : text;
    partMetadata.append(term, description);
  }
  byId('part-dialog-title').textContent = part?.name || '';
  partDetails.hidden = !partMetadata.childElementCount;
}

function takeEmbedded(id) {
  const block = byId(id);
  const base64 = block.textContent;
  block.remove();
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function modelBuffer() {
  const encoded = takeEmbedded('model-bytes');
  if (encoded[0] !== 0x1f || encoded[1] !== 0x8b) return encoded.buffer;
  if (typeof DecompressionStream === 'function') {
    const decompressed = new Blob([encoded]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(decompressed).arrayBuffer();
  }
  return gunzipSync(encoded).buffer;
}

function initAudio() {
  const audio = byId('recording');
  const button = byId('sound');
  const action = byId('sound-action');
  const error = byId('sound-error');

  function update() {
    const playing = !audio.paused && !audio.ended;
    button.toggleAttribute('data-playing', playing);
    button.setAttribute('aria-label', playing ? 'Pause engine recording' : 'Play engine recording');
    action.textContent = playing ? 'Pause' : 'Play';
  }

  function showError() {
    error.textContent = 'Could not play the recording.';
    error.hidden = false;
    update();
  }

  button.addEventListener('click', () => {
    error.hidden = true;
    if (!audio.paused) {
      audio.pause();
      update();
      return;
    }
    try {
      if (!audio.src) audio.src = URL.createObjectURL(new Blob([takeEmbedded('audio-bytes')], { type: 'audio/wav' }));
      audio.play().catch(e => {
        if (e.name !== 'AbortError') showError();
      });
    } catch {
      showError();
    }
  });
  for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, update);
  audio.addEventListener('error', showError);
  window.addEventListener('pagehide', () => audio.pause());
}

function makeReflections(renderer) {
  const source = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(source, .03);
  source.dispose();
  pmrem.dispose();
  return target;
}

function studio(scene) {
  const key = new DirectionalLight(0xfff0da, 2.0);
  key.position.set(1.7, 3.2, 2.8);
  scene.add(key);
  const rim = new DirectionalLight(0xc9dcff, 1.65);
  rim.position.set(-1.3, 2.7, -2.5);
  scene.add(rim);

  const shadow = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { opacity: { value: .66 } },
    vertexShader: `
      varying vec2 positionOnFloor;
      void main() {
        positionOnFloor = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float opacity;
      varying vec2 positionOnFloor;
      void main() {
        float fade = 1.0 - smoothstep(0.10, 1.0, length(positionOnFloor));
        gl_FragColor = vec4(0.04, 0.051, 0.068, fade * fade * opacity);
      }
    `,
  }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  return shadow;
}

const homeDirection = new Vector3(.61, .26, 1).normalize();
const homeRight = new Vector3().crossVectors(new Vector3(0, 1, 0), homeDirection).normalize();
const homeUp = new Vector3().crossVectors(homeDirection, homeRight).normalize();

function homeDistance(meshes, center, camera) {
  const tangentY = Math.tan(camera.fov * Math.PI / 360) * .84;
  const tangentX = tangentY * camera.aspect;
  const point = new Vector3();
  let required = 0;
  // Fit each mesh's bounds in camera space so empty corners around the bike do not shrink the view.
  for (const mesh of meshes) {
    const { min, max } = mesh.geometry.boundingBox;
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) {
          point.set(x, y, z).applyMatrix4(mesh.matrixWorld).sub(center);
          required = Math.max(required, point.dot(homeDirection) + Math.max(
            Math.abs(point.dot(homeRight)) / tangentX,
            Math.abs(point.dot(homeUp)) / tangentY,
          ));
        }
      }
    }
  }
  return required;
}

function collectParts(model) {
  const groups = new Map();
  const meshes = [];
  const pickables = [];
  const ownerByMesh = new WeakMap();
  model.traverse(node => {
    const metadata = node.userData;
    const id = metadata.partId;
    if (id && !groups.has(id)) groups.set(id, { id, name: metadata.partName || node.name, meshes: [], metadata });
    if (!node.isMesh) return;
    meshes.push(node);
    let owner = node;
    while (owner && !owner.userData.partId) owner = owner.parent;
    if (!owner) return;
    const group = groups.get(owner.userData.partId);
    group.meshes.push(node);
    ownerByMesh.set(node, group);
    pickables.push(node);
  });

  const fragment = document.createDocumentFragment();
  for (const part of [...groups.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    if (part.meshes.length) fragment.append(new Option(part.name, part.id));
  }
  partSelect.append(fragment);
  return { groups, meshes, pickables, ownerByMesh };
}

async function start() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = .96;
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, .02, 90);
  let reflections = makeReflections(renderer);
  scene.environment = reflections.texture;
  scene.environmentIntensity = .78;
  const shadow = studio(scene);

  const { scene: model, animations } = await new GLTFLoader().parseAsync(await modelBuffer(), '');
  scene.add(model);

  const { groups, meshes, pickables, ownerByMesh } = collectParts(model);
  const clip = animations.find(animation => animation.name === 'Explode and reassemble') || animations[0];
  const mixer = clip && new AnimationMixer(model);
  if (mixer) {
    mixer.clipAction(clip).setLoop(LoopOnce, 1).play();
    mixer.setTime(0);
  }
  const assembled = new Box3().setFromObject(model);
  if (assembled.isEmpty()) throw new Error('Empty motorcycle model');

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Motorcycle model');
  canvas.setAttribute('aria-describedby', 'orbit-hint');
  canvas.tabIndex = 0;
  stage.append(canvas);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = .06;
  controls.maxPolarAngle = Math.PI * .83;
  controls.minDistance = .16;
  controls.maxDistance = 35;

  let request = 0;
  function invalidate() {
    if (!request) request = requestAnimationFrame(() => {
      request = 0;
      renderer.render(scene, camera);
    });
  }
  controls.addEventListener('change', invalidate);
  canvas.addEventListener('webglcontextlost', () => {
    status.textContent = 'Graphics paused. The model will reopen when graphics are available.';
    status.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    reflections.dispose();
    reflections = makeReflections(renderer);
    scene.environment = reflections.texture;
    status.hidden = true;
    invalidate();
  });

  let spread = 0;
  let previousDistance = 0;
  const size = new Vector3();
  const framed = new Box3();
  const center = new Vector3();
  const offset = new Vector3();
  function frame(home = false) {
    framed.setFromObject(model).getCenter(center);
    const distance = homeDistance(meshes, center, camera);
    if (home || !previousDistance) {
      offset.copy(homeDirection).multiplyScalar(distance);
    } else {
      offset.subVectors(camera.position, controls.target).multiplyScalar(distance / previousDistance);
    }
    previousDistance = distance;
    controls.target.copy(center);
    camera.position.copy(center).add(offset);
    controls.update();
    invalidate();
  }

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const maxDpr = matchMedia('(pointer: coarse)').matches ? 1.4 : 1.8;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    frame();
  }
  new ResizeObserver(resize).observe(stage);
  assembled.getSize(size);
  assembled.getCenter(center);
  shadow.scale.set(size.x * 1.47, Math.max(size.z * 2.5, size.x * .58), 1);
  const contacts = [];
  model.traverse(node => {
    const end = node.userData.axle;
    if (!end) return;
    const axle = node.getWorldPosition(new Vector3());
    const tyre = new Box3();
    for (const mesh of groups.get(end + '_tire')?.meshes || []) tyre.expandByObject(mesh, true);
    const ground = tyre.isEmpty() ? assembled.min.y : tyre.min.y;
    const contact = shadow.clone();
    contact.material = shadow.material.clone();
    contact.scale.set(size.x * .27, size.z * .57, 1);
    contact.position.set(axle.x, ground - .006, axle.z);
    contact.material.uniforms.opacity.value = .85;
    contacts.push(contact);
    scene.add(contact);
  });
  const floor = contacts.length ? Math.min(...contacts.map(contact => contact.position.y)) : assembled.min.y;
  shadow.position.set(center.x, floor - .008, center.z);
  resize();

  function scrub() {
    spread = Number(explode.value) / 100;
    mixer?.setTime(clip.duration / 2 * spread);
    shadow.material.uniforms.opacity.value = .66 * (1 - spread);
    for (const contact of contacts) contact.material.uniforms.opacity.value = .85 * (1 - spread) ** 2;
    byId('explode-value').value = explode.value + '%';
    explode.setAttribute('aria-valuetext', spread === 0 ? 'Assembled' : spread === 1 ? 'Exploded' : explode.value + '% exploded');
    frame();
  }

  const original = new Map();
  function select(id, announce = false) {
    for (const [mesh, material] of original) {
      const current = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const replacement of current) replacement.dispose();
      mesh.material = material;
    }
    original.clear();

    const part = groups.get(id);
    const amber = new Color(0xffae51);
    function highlight(material) {
      const copy = material.clone();
      copy.color?.lerp(amber, .64);
      if (copy.emissive) {
        copy.emissive.copy(amber);
        copy.emissiveIntensity = .36;
      }
      return copy;
    }
    for (const mesh of part?.meshes || []) {
      original.set(mesh, mesh.material);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(highlight) : highlight(mesh.material);
    }
    partSelect.value = part?.id || '';
    partSelect.toggleAttribute('data-selected', Boolean(part));
    byId('part-heading').textContent = part?.name || 'Part';
    byId('part-status').textContent = announce && part ? part.name : '';
    showPartDetails(part);
    invalidate();
  }

  const pointer = new Vector2();
  const ray = new Raycaster();
  let tap = null;
  const pressed = new Set();
  canvas.addEventListener('pointerdown', event => {
    pressed.add(event.pointerId);
    tap = pressed.size === 1 && event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
  });
  canvas.addEventListener('pointermove', event => {
    if (tap && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 6) tap = null;
  });
  canvas.addEventListener('pointercancel', event => {
    tap = null;
    pressed.delete(event.pointerId);
  });
  canvas.addEventListener('pointerup', event => {
    pressed.delete(event.pointerId);
    if (!tap) return;
    tap = null;
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    if (Math.abs(pointer.x) > 1 || Math.abs(pointer.y) > 1) return;
    camera.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    select(hit ? ownerByMesh.get(hit.object).id : '', true);
  });
  canvas.addEventListener('keydown', event => {
    const step = Math.PI / 18;
    switch (event.key) {
      case 'ArrowLeft': controls.rotateLeft(step); break;
      case 'ArrowRight': controls.rotateLeft(-step); break;
      case 'ArrowUp': controls.rotateUp(step); break;
      case 'ArrowDown': controls.rotateUp(-step); break;
      case 'Home': frame(true); break;
      default: return;
    }
    event.preventDefault();
  });

  explode.addEventListener('input', scrub);
  partSelect.addEventListener('change', () => select(partSelect.value));
  reset.addEventListener('click', () => {
    explode.value = 0;
    scrub();
    select('');
    frame(true);
  });

  reset.disabled = false;
  explode.disabled = !mixer;
  partSelect.disabled = partSelect.options.length < 2;
  status.hidden = true;
}

initAudio();
start().catch(error => {
  status.textContent = 'Could not open the 3D model in this browser.';
  console.error(error);
});
