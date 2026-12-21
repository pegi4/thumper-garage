// Orthographic plates use an independent scene of matrix-only proxies. Share
// vertex buffers with the viewer, never move the rig or call its animation hooks.
import * as THREE from 'three';

function assembledScene(model, styler, ink) {
  const scene = new THREE.Scene();
  const bodyBox = new THREE.Box3(), mirrorBox = new THREE.Box3();
  const bases = new Map(model.parts.map(p => [p.object, p.basePos]));
  const mirrors = new Set(model.parts.filter(p => /mirror/i.test(p.id)).map(p => p.object));
  const rig = model.rig;
  const point = new THREE.Vector3(), instance = new THREE.Matrix4();

  function add(geometry, matrix, material, box) {
    // Transform actual vertices. Rotating a local AABB exaggerates the ends
    // of swept bars, mirrors and the silhouette of a steered wheel.
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; ++i) {
      box.expandByPoint(point.fromBufferAttribute(pos, i).applyMatrix4(matrix));
    }
    const mesh = new THREE.Mesh(geometry, ink);
    mesh.matrixAutoUpdate = mesh.frustumCulled = false;
    mesh.matrix.copy(matrix);
    const c = material.color;
    const value = c ? Math.sqrt(.21*c.r + .72*c.g + .07*c.b) : .5;
    mesh.onBeforeRender = () => {
      ink.uniforms.value.value = value;
      ink.uniformsNeedUpdate = true;
    };
    scene.add(mesh);
  }

  function visit(o, parent, box = bodyBox) {
    // PartStyler masks individual meshes. Configurator removals instead
    // hide their enclosing group, including stashed stock exhausts.
    const original = styler?._orig?.get(o) ?? o;
    if (!original.visible || o.userData.noBounds || o.userData.dynoGlow) return;
    if (mirrors.has(o)) box = mirrorBox;
    let position = bases.get(o) ?? o.position, rotation = o.quaternion;
    if (o === rig.steer) rotation = model._steerBaseQ ?? rotation;
    if (o === rig.forkSlider) position = model._forkBase ?? position;
    if (o === rig.swingarm || o === rig.frontWheel || o === rig.rearWheel) {
      const euler = o.rotation.clone();
      euler.z = o === rig.swingarm ? model._swingBaseZ ?? euler.z : 0;
      rotation = new THREE.Quaternion().setFromEuler(euler);
    }
    const matrix = new THREE.Matrix4();
    if (o.matrixAutoUpdate) matrix.compose(position, rotation, o.scale);
    else matrix.copy(o.matrix);
    matrix.premultiply(parent);

    if (o.isMesh && o.geometry.attributes.position) {
      const m = original.material;
      const material = Array.isArray(m) ? m.find(v => v?.visible) : m;
      // Decal carriers have no physical thickness. Without their alpha
      // maps they would obscure underlying details with solid rectangles.
      const decal = material?.map && material.transparent && !material.depthWrite;
      if (material?.visible && !decal) {
        if (o.isInstancedMesh) {
          for (let i = 0; i < o.count; ++i) {
            o.getMatrixAt(i, instance);
            add(o.geometry, instance.premultiply(matrix), material, box);
          }
        } else add(o.drawingGeometry ?? o.geometry, matrix, material, box);
      }
    }
    for (const child of o.children) visit(child, matrix, box);
  }
  const identity = new THREE.Matrix4();
  for (const child of model.root.children) visit(child, identity);
  if (bodyBox.isEmpty()) throw new Error('No installed geometry for elevation');
  const bodyHeight = mirrorBox.isEmpty() ? null : bodyBox.max.y - bodyBox.min.y;
  return { scene, box: bodyBox.union(mirrorBox), bodyHeight };
}

function projection(box, side, width) {
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const direction = side === 'left' ? -1 : 1;
  const half = size.x * .52;
  const metres = 2 * half / width;
  const height = Math.ceil((size.y + size.x * .04) / metres);
  if (!(height > 0 && height <= 2048)) throw new Error('Invalid elevation dimensions');
  const h = height * metres / 2;
  const camera = new THREE.OrthographicCamera(-half, half, h, -h, .05, size.z + .15);
  camera.position.set(c.x, c.y, c.z + direction * (size.z / 2 + .1));
  camera.lookAt(c);
  const frame = { left: c.x - direction * half, right: c.x + direction * half,
    bottom: c.y - h, top: c.y + h };
  const bounds = { minX: box.min.x, maxX: box.max.x, minY: box.min.y,
    maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z };
  return { camera, frame, bounds, width, height };
}

// A single unlit pass packs view normals, linear depth and material tone.
// Reserve zero alpha for paper. Keep the data in linear bytes throughout.
function inkMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { value: { value: .5 } },
    vertexShader: `
      varying vec3 vNormalView;
      void main() {
        vNormalView = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 vNormalView;
      uniform float value;
      void main() {
        vec3 n = normalize(vNormalView);
        if (n.z < 0.) n = -n;
        float diffuse = dot(n, vec3(-.36, .72, .59));
        float tone = .29 + .34 * value + .29 * diffuse + .07 * n.z;
        gl_FragColor = vec4(.5 + .5 * n.xy, gl_FragCoord.z, max(.05, tone));
      }`,
  });
}

function capture(renderer, scene, camera, width, height) {
  const previous = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
  const color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const shadows = renderer.shadowMap.enabled;
  const pixels = new Uint8Array(width * height * 4);
  const target = new THREE.WebGLRenderTarget(width, height);
  try {
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    return pixels;
  } finally {
    renderer.setRenderTarget(previous, face, level);
    renderer.setClearColor(color, alpha);
    renderer.shadowMap.enabled = shadows;
    target.dispose();
  }
}

function plate(pixels, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const out = image.data;
  const stride = width * 4;
  const steps = [-4, 4, -stride, stride];
  for (let y = 0; y < height; ++y) {
    let i = (height - 1 - y) * stride; // WebGL rows start at the foot
    for (let x = 0, j = y * stride; x < width; ++x, i += 4, j += 4) {
      if (!pixels[i+3]) continue;
      // Ink the nearer side of occlusions and the creases in continuous
      // surfaces. Soft thresholds keep curved tubes and rims legible.
      let edge = 0;
      for (let k = 0; k < 4; ++k) {
        const n = i + steps[k];
        if (!pixels[n+3]) { edge = 1; break; }
        const crease = Math.abs(pixels[n] - pixels[i]) + Math.abs(pixels[n+1] - pixels[i+1]);
        edge = Math.max(edge, (pixels[n+2] - pixels[i+2] - 2) / 4, (crease - 38) / 110);
      }
      const light = pixels[i+3] * (1 - Math.min(edge, 1) * .94);
      out[j] = 26 + .85 * light;
      out[j+1] = 38 + .80 * light;
      out[j+2] = 42 + .75 * light;
      out[j+3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const png = canvas.toDataURL('image/png');
  canvas.width = canvas.height = 0;
  return png;
}

export function renderElevation({ viewer, model, styler, side = 'right', width = 1536 }) {
  const ink = inkMaterial();
  try {
    const { scene, box, bodyHeight } = assembledScene(model, styler, ink);
    const { camera, ...layout } = projection(box, side, THREE.MathUtils.clamp(Math.round(width), 64, 2048));
    const pixels = capture(viewer.renderer, scene, camera, layout.width, layout.height);
    return { ...layout, bodyHeight, image: plate(pixels, layout.width, layout.height) };
  } finally {
    ink.dispose();
  }
}
