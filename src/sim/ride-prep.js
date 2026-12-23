import * as THREE from 'three';
import { rideFinish } from '../core/materials.js';

// Slot 0 is the frame (or rider), 1 clips retired sources and 2–6 are
// the rigid rig pivots. A further 41 slots allow relative motion inside
// each batch, including levers, linkage, telescoping shocks and rider IK.
const SLOTS = 48;

function materialFor(side, poses, depth) {
  const mat = depth ? new THREE.MeshDepthMaterial() :
    new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, side });
  mat.customProgramCacheKey = () => 'ride-pivot-v1';
  mat.onBeforeCompile = shader => {
    shader.uniforms.ridePose = { value: poses };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float motion;
        uniform mat4 ridePose[${SLOTS}];
        ${depth ? '' : 'attribute vec4 finish; flat varying vec4 vFinish;'}`)
      .replace('void main() {', `void main() {
        if (motion == 1.0) { gl_Position = vec4(2.,2.,2.,1.); return; }
        mat4 pose = ridePose[int(motion)];
        ${depth ? '' : 'vFinish = finish;'}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        if (motion > 1.0) objectNormal = motion < 7.0 ? mat3(pose) * objectNormal
          : transpose(inverse(mat3(pose))) * objectNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (motion > 1.0) transformed = (pose * vec4(transformed, 1.)).xyz;`);
    if (!depth) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nflat varying vec4 vFinish;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment
        .replace('material.clearcoat = clearcoat;', 'material.clearcoat = vFinish.z;')
        .replace('material.clearcoatRoughness = clearcoatRoughness;', 'material.clearcoatRoughness = vFinish.w;'));
  };
  return mat;
}

function source(o, pivot, model, pixelsPerMetre) {
  if (o.constructor !== THREE.Mesh || o.renderOrder || !o.layers.isEnabled(0) ||
      !o.receiveShadow || o.customDepthMaterial || o.morphTargetInfluences || !o.frustumCulled ||
      o.onBeforeRender !== THREE.Mesh.prototype.onBeforeRender || o.onAfterRender !== THREE.Mesh.prototype.onAfterRender) return;
  const g = o.geometry, m = o.material;
  const { position, normal, color } = g.attributes;
  if (!m?.isMeshStandardMaterial || !m.visible || m.transparent || m.transmission || m.wireframe ||
      m.emissive.r || m.emissive.g || m.emissive.b || m.alphaTest || m.polygonOffset || m.flatShading || m.shadowSide != null ||
      m.blending !== THREE.NormalBlending || !m.depthWrite || !m.depthTest || m.side === THREE.BackSide ||
      Object.values(m).some(v => v?.isTexture) || g.drawRange.start || g.drawRange.count !== Infinity ||
      g.isInstancedBufferGeometry || g.index?.isInterleavedBufferAttribute) return;
  const shade = rideFinish(m);
  if (!shade) return;
  for (const a of m.vertexColors ? [position,normal,color] : [position,normal]) {
    if (!a || a.itemSize !== 3 || a.usage !== THREE.StaticDrawUsage || a.normalized ||
        !(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute) return;
  }
  const bind = new THREE.Matrix4().copy(pivot.matrixWorld).invert().multiply(o.matrixWorld);
  if (!(bind.determinant() > 0)) return;
  const scale = bind.getMaxScaleOnAxis();
  // Use an upper bound on chase projection at the near-set transition.
  const omit = model.partById.get(o.userData.partId)?.group === 'hardware' &&
    2 * g.boundingSphere?.radius * scale * pixelsPerMetre < 1;
  const params = [Math.min(m.roughness, shade.rmax),m.metalness + (1 - m.metalness) * shade.metal,m.clearcoat || 0,m.clearcoatRoughness || 0].map(x => Math.round(x*255));
  const path = [];
  for (let node = o; node !== pivot; node = node.parent) path.push({ node, parent: node.parent, matrix: node.matrix.clone() });
  return { o, g, m, position, normal, positionVersion: position.version, normalVersion: normal.version,
    index: g.index, indexVersion: g.index?.version, cast: o.castShadow, mask: o.layers.mask,
    auto: o.matrixAutoUpdate, pos: o.position.clone(), quat: o.quaternion.clone(), scale: o.scale.clone(),
    path, inverse: bind.clone().invert(), slot: 0, retired: false,
    input: { pos: position.array, norm: normal.array, index: g.index?.array,
      rgb: m.vertexColors ? color.array : null, tint: m.color.toArray(), params, omit, lift: shade.lift, tyre: shade.tyre,
      matrix: bind.elements, normalMatrix: new THREE.Matrix3().getNormalMatrix(bind).elements } };
}

// The chase camera rides 3.3-3.6 m back and closes to about 2.9 m on the brakes or in a crash (camera.js).
// Everything nearer than this keeps the full bike: first person, swingarm and other close shots.
// A hard landing brings the camera closer for a moment: a bike already packed stays packed down to KEEP.
const NEAR = 2.5, KEEP = 1.9;
function collect(model, viewer) {
  // Bound for a 60 degree lens. Allow 1.5 m from seat to hardware.
  const height = viewer.renderer.domElement.height;
  const pixelsPerMetre = height / (2 * Math.tan(Math.PI / 6) * (NEAR - 1.5));
  const { root, rig } = model;
  const pivots = [root, null, rig.steer, rig.forkSlider, rig.swingarm, rig.frontWheel, rig.rearWheel];
  const groups = new Map();
  root.updateWorldMatrix(true, true);
  root.traverseVisible(o => {
    if (!o.isMesh) return;
    let pivot = o.parent;
    while (!pivots.includes(pivot) && pivot.name !== 'rider') pivot = pivot.parent;
    const s = source(o, pivot, model, pixelsPerMetre);
    if (!s) return;
    const parent = pivot.name === 'rider' ? pivot : root;
    s.input.pivot = parent === root ? pivots.indexOf(pivot) : 0;
    const key = [parent.id, s.cast, s.m.side].join('/');
    if (!groups.has(key)) groups.set(key, { pivot: parent, pivots, sources: [] });
    groups.get(key).sources.push(s);
  });
  return [...groups.values()].filter(group => group.sources.length > 1);
}

function install({ pivot, pivots, sources }, data) {
  const { ends, position, normal, color, finish, index } = data;
  const geo = new THREE.BufferGeometry();
  const motion = new THREE.BufferAttribute(data.motion, 1);
  geo.setAttribute('position', new THREE.BufferAttribute(position,3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal,3,true));
  geo.setAttribute('color', new THREE.BufferAttribute(color,3,true));
  geo.setAttribute('finish', new THREE.BufferAttribute(finish,4,true));
  geo.setAttribute('motion', motion);
  geo.setIndex(new THREE.BufferAttribute(index,1));
  const poses = Array.from({ length: SLOTS }, () => new THREE.Matrix4());
  const first = sources[0];
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  const mesh = new THREE.Mesh(geo, materialFor(first.m.side, poses, false));
  mesh.name = 'ride-pivot';
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = first.cast;
  mesh.receiveShadow = true;
  if (first.cast) mesh.customDepthMaterial = materialFor(first.m.side, poses, true);
  mesh.frustumCulled = false; // animated sources can leave the bind-pose sphere
  mesh.visible = false;
  pivot.add(mesh);
  const inverse = new THREE.Matrix4();
  let slots = pivots.length;

  function setSlot(s, i, slot) {
    const start = i ? ends[i-1] : 0;
    motion.array.fill(slot, start, ends[i]);
    motion.addUpdateRange(start, ends[i]-start);
    motion.needsUpdate = true;
    s.slot = slot;
  }
  function retire(s, i) {
    s.retired = true;
    s.o.matrixAutoUpdate = s.auto;
    s.o.layers.mask = s.mask;
    setSlot(s, i, 1);
  }
  function update(active) {
    if (!active && !mesh.visible) return;
    mesh.visible = active;
    if (active) {
      inverse.copy(pivot.matrixWorld).invert();
      for (let j = 2; j < pivots.length; j++) poses[j].multiplyMatrices(inverse, pivots[j].matrixWorld);
    }
    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      if (s.retired) continue;
      const { o, g, path } = s;
      // Stop recomposing a static leaf. If an animation hook starts
      // moving it later, repair its world matrix in this very frame.
      if (s.auto && !o.matrixAutoUpdate &&
          (!s.pos.equals(o.position) || !s.quat.equals(o.quaternion) || !s.scale.equals(o.scale))) {
        o.matrixAutoUpdate = true;
        o.updateWorldMatrix(false, false);
      }
      if (!active) {
        o.matrixAutoUpdate = s.auto;
        o.layers.mask = s.mask;
        continue;
      }
      let moved = false;
      let valid = o.geometry === g && o.material === s.m && o.castShadow === s.cast &&
        g.attributes.position === s.position && g.attributes.normal === s.normal &&
        s.position.version === s.positionVersion && s.normal.version === s.normalVersion &&
        g.index === s.index && g.index?.version === s.indexVersion;
      for (let j = 0; j < path.length; j++) {
        const { node, parent, matrix } = path[j];
        if (!node.visible || node.parent !== parent) valid = false;
        if (!moved && !s.slot && !matrix.equals(node.matrix)) moved = true;
      }
      if (!valid || (moved && slots === SLOTS)) {
        retire(s, i);
        continue;
      }
      // A fender can itself be a mesh with decal children. Mask only
      // its own draw, keeping the children and pose hooks in the graph.
      o.layers.mask = 0;
      if (!moved && !s.slot && !o.children.length) o.matrixAutoUpdate = false;
      if (moved) setSlot(s, i, slots++);
      if (s.slot) {
        // Worker baked bind * vertex. Undo that bind and then apply
        // the live source transform relative to the batch parent.
        const pose = poses[s.slot].multiplyMatrices(inverse, o.matrixWorld).multiply(s.inverse);
        if (!(pose.determinant() > 0)) retire(s, i);
      }
    }
  }
  return {
    mesh, update,
    dispose() {
      update(false);
      mesh.removeFromParent();
      geo.dispose();
      mesh.material.dispose();
      mesh.customDepthMaterial?.dispose();
    },
  };
}

// The entry frame and the near/cockpit set use the original ride meshes.
// Bake alongside shader warmup. Clone the garage-owned inputs and
// transfer the compact outputs back one group at a time.
export function prepareRideDetail(viewer, model) {
  if (model.userData?.internals || typeof Worker === 'undefined' || viewer.quality !== 'low') return null;
  const { scene, camera } = viewer;
  const previous = scene.onBeforeRender;
  const batches = [];
  let worker, timer, activation, finish, done, disposed = false;
  const built = new Promise(resolve => { finish = resolve; });
  const handle = {
    enabled: true, active: false, batches,
    ready: new Promise(resolve => { done = resolve; }),
    async warmUp() {
      // Bound the extra wait if the worker has not caught up with the
      // full-detail draw. On a slow device retain the original fallback.
      let deadline;
      const ready = await Promise.race([built, new Promise(resolve => { deadline = setTimeout(resolve, 750); })]);
      clearTimeout(deadline);
      if (disposed) return;
      if (ready) {
        // Prime both colour and custom shadow passes, including buffer
        // uploads. Leave the original meshes in place until activation.
        try {
          for (const batch of batches) batch.update(true);
          viewer.renderer.shadowMap.needsUpdate = true;
          viewer.render();
        } catch { return handle.dispose(); }
        finally { for (const batch of batches) batch.update(false); }
      }
      activation = setTimeout(async () => {
        if (!await built || disposed) return;
        scene.onBeforeRender = beforeRender;
        done(true);
      }, 0);
    },
    dispose() {
      disposed = true;
      handle.active = false;
      clearTimeout(activation);
      finish(false);
      clearTimeout(timer);
      worker?.terminate();
      if (scene.onBeforeRender === beforeRender) scene.onBeforeRender = previous;
      for (const batch of batches) batch.dispose();
      batches.length = 0;
      done(false);
    },
  };
  const center = new THREE.Vector3();
  function beforeRender(r, scene, cam, target) {
    previous.call(this, r, scene, cam, target);
    center.copy(model.geometry.seat).applyMatrix4(model.root.matrixWorld);
    handle.active = handle.enabled && cam === camera && viewer.quality === 'low' && camera.position.distanceToSquared(center) > (handle.active ? KEEP * KEEP : NEAR * NEAR);
    for (let i = 0; i < batches.length; i++) batches[i].update(handle.active);
  }
  function start() {
    try {
      timer = setTimeout(handle.dispose, 15000);
      const queue = collect(model, viewer);
      if (!queue.length) return handle.dispose();
      for (const group of queue) {
        const buffers = new Set();
        for (const { input } of group.sources) {
          for (const a of [input.pos, input.norm, input.index, input.rgb]) if (a) buffers.add(a.buffer);
        }
        group.bytes = 0;
        for (const buffer of buffers) group.bytes += buffer.byteLength;
      }
      queue.sort((a, b) => b.bytes - a.bytes);
      worker = new Worker(new URL('./ride-prep.worker.js', import.meta.url), { type: 'module' });
      worker.onerror = event => { event.preventDefault(); handle.dispose(); };
      worker.onmessageerror = handle.dispose;
      // A second message already in the worker queue can start while
      // the main thread is still submitting the first full-detail frame.
      // Keep at most one extra clone, capped at 12 MiB of source buffers.
      let inFlight = 0;
      const send = () => {
        while (inFlight < Math.min(2, queue.length)) {
          const group = queue[inFlight];
          if (inFlight && group.bytes > 12 * 1024 * 1024) break;
          worker.postMessage(group.sources.map(s => s.input));
          inFlight++;
        }
      };
      worker.onmessage = async ({ data }) => {
        if (disposed) return;
        try {
          inFlight--;
          const group = queue.shift();
          const batch = install(group, data);
          batches.push(batch);
          if (queue.length) return send();
          worker.terminate();
          worker = null;
          const list = new THREE.Group();
          for (const { mesh } of batches) list.children.push(mesh);
          if (viewer.renderer.extensions.has('KHR_parallel_shader_compile')) {
            await viewer.renderer.compileAsync(list, camera, scene);
          }
          if (disposed) return;
          clearTimeout(timer);
          finish(true);
        } catch { handle.dispose(); }
      };
      send();
    } catch { handle.dispose(); }
  }
  start();
  return handle;
}
