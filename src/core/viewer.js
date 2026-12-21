// ─────────────────────────────────────────────────────────────────────────────
// Viewer — the studio: renderer, camera, orbit controls, lighting, garage floor,
// selection outlines, camera presets and smooth fly-to.
//
//   const v = new Viewer(container, { shot });
//   v.setBike(model);  v.frameView('iso');  v.onFrame((dt, t) => { ... });
//
// Public: scene, camera, renderer, controls, garage (studio env group),
// bikeHolder, model, setBike(model), clearBike(), onFrame(cb) → unsubscribe,
// frameView(name, {instant, duration}), fitBox(box, {dir, padding, instant}), fitPoints(xyz, {dir, fill}),
// fitObject(obj, {dir, padding, instant}), flyTo(pos, target, {duration, instant, fov}),
// setTurntable(on), setOutline(kind, objs), setSafeInsets({left,right,top,bottom}), safeRect(),
// frameStats() (silhouette vs free area, for tests), setCameraLocked(b), bikeBox(), bikePoints(clip), stats,
// setQuality('low'|'medium'|'high'), quality, setPhotoMode(b), photoMode.
//
// Rendering (studio): procedural HDR studio environment (PMREM of soft boxes and strip
// lights), key/fill/rim lights with soft PCF shadows, depth-based contact shadows under
// the tyres, procedural micro-surface finishes on every bike material (materials.js),
// and a post stack (post.js): MSAA, GTAO, bloom for lights, DOF in photo mode, outlines.
// URL: quality=low|medium|high (default high on desktop; shot=1 always high) ·
// photo=1 (depth of field) · lens=0 (no vignette/grain/CA) · tm=aces|neutral|agx & exposure=<n>
// (studio tone mapping, debug).
// Floor mirror: renders only the bike's larger meshes (REFLECT_LAYER) and, while the view is
// animating, every other frame — its texture matrix is refreshed with the texture, so a held
// frame stays geometrically consistent. That halves the cost of the most expensive pass.
// Ride mode (garage hidden) renders straight to the canvas with ACES tone mapping, so
// the world's own lighting/look is unchanged.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';
import { PostFX, QUALITY_LEVELS } from './post.js';
import { enhanceMaterials, setDetailQuality } from './materials.js';
import { softboxTexture } from './textures.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Object layer seen by the floor-mirror camera (larger bike meshes, lights, backdrop). */
export const REFLECT_LAYER = 6;
const REFLECT_MIN_RADIUS = 0.05; // m — bolts, washers, small brackets are invisible in the faint, blurred mirror
const smootherstep = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// Camera directions (from target towards camera) for the presets.
const VIEW_DIRS = {
  side: V(0.0, 0.10, 1),
  right: V(0.0, 0.10, 1),
  left: V(0.0, 0.10, -1),
  front: V(1, 0.16, 0.0001),
  rear: V(-1, 0.20, 0.0001),
  top: V(0.0001, 1, 0.02),
  iso: V(0.95, 0.52, 1.05),
  engine: V(0.30, 0.10, 1),
};
/** Fraction of the free area's limiting dimension the bike's silhouette spans in a preset. */
const VIEW_FILL = 0.78;
const VIEW_FILL_TOP = 0.8;
const VIEW_FILL_ENGINE = 0.72;
const STUDIO_FOV = 32;   // deg (vertical) — a "product photo" lens
const COCKPIT_FOV_MIN = 46, COCKPIT_FOV_MAX = 74; // deg — rider's-eye view needs a wide lens
const COCKPIT_EYE = V(-0.02, 0.74, 0);   // seated rider's eyes relative to the seat hip point
const COCKPIT_PITCH = [0.30, 0.76];     // rad — look-down range of the cockpit view
const FLOOR_EYE = 0.07;  // m — the camera never goes lower than this
const MAX_POLAR = Math.PI / 2 + 0.22; // may look slightly up at the bike, never from under the floor
export const VIEW_NAMES = ['side', 'left', 'front', 'rear', 'top', 'iso', 'engine', 'cockpit'];

export class Viewer {
  /**
   * @param {HTMLElement} container
   * @param {{shot?:boolean, maxPixelRatio?:number, quality?:'low'|'medium'|'high'|null}} opts
   */
  constructor(container, { shot = false, maxPixelRatio = 2, quality = null } = {}) {
    this.container = container;
    this.shot = shot;
    const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
    const qParam = quality || Q.get('quality');
    this._qualityPinned = shot || QUALITY_LEVELS.includes(qParam);
    // explicit ?quality= wins; screenshots (shot=1) default to high; small devices start on the direct render path
    this.quality = QUALITY_LEVELS.includes(qParam) ? qParam : shot ? 'high' : (this._lowEnd() ? 'low' : 'high');
    this._qualityDefault = this.quality; // auto-quality may step down under load and back up to this
    this._perfWarmUntil = performance.now() + 4000;
    this.photoMode = Q.get('photo') === '1';
    const TM = { neutral: THREE.NeutralToneMapping, aces: THREE.ACESFilmicToneMapping, agx: THREE.AgXToneMapping };
    this.studioToneMapping = TM[Q.get('tm')] ?? THREE.ACESFilmicToneMapping; // Neutral's toe over-saturates near-blacks (tyres turn brown)
    const ex = parseFloat(Q.get('exposure'));
    this.studioExposure = Number.isFinite(ex) && ex > 0 ? ex : 1.12; // (with tm=neutral use ~1.4)
    this.rideToneMapping = THREE.ACESFilmicToneMapping;
    this.maxPixelRatio = shot ? 1 : Math.min(window.devicePixelRatio || 1, maxPixelRatio, this.quality === 'low' ? 1.25 : Infinity);
    this.pixelRatio = this.maxPixelRatio;
    this.minPixelRatio = Math.min(this.maxPixelRatio, 0.75);
    this._frameCbs = new Set();
    this._last = 0;
    this._fly = null;
    this._turntable = false;
    this._cameraLocked = false;
    this._insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this._perf = { acc: 0, n: 0, lastAdjust: 0 };
    this.stats = { fps: 60, frameMs: 16, pixelRatio: this.pixelRatio };
    this.model = null;
    this.time = 0;

    // ── renderer ──
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: shot }));
    r.setPixelRatio(this.pixelRatio);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = this.studioToneMapping;
    r.toneMappingExposure = this.studioExposure;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this._studioOn = true;
    // shadows are re-rendered only when something moved (see requestShadowUpdate)
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = true;
    r.domElement.classList.add('viewer-canvas');
    container.appendChild(r.domElement);

    // ── scene / camera ──
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(STUDIO_FOV, 1, 0.02, 400);
    this.camera.position.set(1.6, 1.1, 3.6);

    this.controls = new OrbitControls(this.camera, r.domElement);
    const c = this.controls;
    c.enableDamping = !shot;
    c.dampingFactor = 0.085;
    c.rotateSpeed = 0.75;
    c.zoomSpeed = 0.9;
    c.panSpeed = 0.8;
    c.minDistance = 0.25;
    c.maxDistance = 14;
    c.maxPolarAngle = Math.PI / 2 - 0.015; // updated every frame from the target height (_applyOrbitLimits)
    c.screenSpacePanning = true;
    c.autoRotateSpeed = 0.6;
    c.target.set(0.7, 0.6, 0);
    c.addEventListener('start', () => { this._fly = null; this._preset = null; this._userInteracting = true; });
    c.addEventListener('end', () => { this._userInteracting = false; });
    // OrbitControls applies wheel zoom / keyboard pan inside its event handlers (it calls update()
    // there), so the per-frame controls.update() then reports "no change" and the on-demand renderer
    // never drew the zoomed view (scrolling with a still mouse showed nothing until the mouse moved).
    // The flag is checked against the last rendered pose in frame(): at the zoom-out limit OrbitControls
    // reports a change on every update (its radius clamp flips by a float ulp), which made the viewer
    // re-render at full frame rate while nothing moved.
    c.addEventListener('change', () => { this._ctrlChanged = true; });
    this._renderedCam = { p: new THREE.Vector3(Infinity, 0, 0), q: new THREE.Quaternion(), fov: 0 };

    // ── studio ──
    this.garage = new THREE.Group();
    this.garage.name = 'garage';
    this.scene.add(this.garage);
    this.bikeHolder = new THREE.Group();
    this.bikeHolder.name = 'bikeHolder';
    this.scene.add(this.bikeHolder);
    this._buildStudio();

    // ── post (MSAA / AO / bloom / DOF / outlines; see post.js) ──
    this._outline = { hover: [], select: [] };
    this.post = new PostFX(r, this.scene, this.camera, { quality: this.quality, onMainPass: (b) => { this._mainPass = b; } });
    this.post.setPhoto(this.photoMode);
    this.post.setLens(Q.get('lens') !== '0');
    this._applyQuality();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    if ('ResizeObserver' in window) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(container);
    }
    this.resize();
  }

  // ───────────────────────────── studio ─────────────────────────────
  _buildStudio() {
    const g = this.garage;
    const r = this.renderer;

    // Environment map: a photographic studio (soft boxes, strip lights, bounce cards),
    // pre-filtered with PMREM → believable reflections on chrome, paint and alloy.
    const pmrem = new THREE.PMREMGenerator(r);
    const envScene = buildStudioEnvScene();
    this.envMap = pmrem.fromScene(envScene, 0.015, 0.1, 100).texture;
    envScene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    pmrem.dispose();
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.9;
    this.scene.environmentRotation.set(0, 0, 0);

    // Backdrop: vertical gradient dome (cyclorama feel) with a faint horizon glow.
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(80, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          cTop: { value: new THREE.Color(0x060708) },
          cMid: { value: new THREE.Color(0x15171b) },
          cLow: { value: new THREE.Color(0x09090b) },
          // "background light": a soft pool on the backdrop behind the subject, following the
          // camera (horizontal look direction) — separates dark bikes from the dark studio
          glowDir: { value: new THREE.Vector3(0, 0, -1) },
          glowCol: { value: new THREE.Color(0.030, 0.032, 0.037) },
        },
        vertexShader: /* glsl */`
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww;
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cLow;
          uniform vec3 glowDir; uniform vec3 glowCol;
          varying vec3 vDir;
          void main() {
            float y = vDir.y;
            vec3 col = y > 0.0 ? mix(cMid, cTop, pow(smoothstep(0.0, 0.75, y), 0.7))
                               : mix(cMid, cLow, smoothstep(0.0, 0.08, -y));
            // subtle soft band just above the horizon
            col += vec3(0.020, 0.022, 0.026) * exp(-pow((y - 0.06) * 9.0, 2.0));
            // background light pool behind the subject (elliptical: wide, low)
            vec3 hd = normalize(vec3(vDir.x, 0.0, vDir.z));
            float a = max(0.0, dot(hd, glowDir));
            float spot = pow(a, 10.0) * exp(-pow((y - 0.12) * 3.2, 2.0)) * smoothstep(-0.04, 0.03, y);
            col += glowCol * spot;
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    dome.name = 'backdrop';
    dome.layers.enable(REFLECT_LAYER);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    g.add(dome);
    this.dome = dome;

    // Floor: dark epoxy with a turntable disc + HUD-ish rings, fading into the backdrop.
    const floorTex = makeFloorTexture();
    floorTex.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    // Unlit (cyclorama-style) floor: its look is art-directed by the texture, not by the
    // coloured rim lights; a separate shadow-catcher receives the key-light shadow.
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(16, 96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: true, toneMapped: false }),
    );
    floor.name = 'floor';
    floor.renderOrder = -6;
    g.add(floor);
    this.floor = floor;
    const shadowCatcher = new THREE.Mesh(
      new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.62, transparent: true, depthWrite: false }),
    );
    shadowCatcher.position.y = 0.0008;
    shadowCatcher.receiveShadow = true;
    shadowCatcher.renderOrder = -5;
    shadowCatcher.name = 'shadowCatcher';
    g.add(shadowCatcher);
    this.shadowCatcher = shadowCatcher;

    // Subtle planar reflection layered on top of the floor (radially faded, slightly blurred).
    if (this._qualityPinned ? this.quality !== 'low' : !this._lowEnd()) {
      const refl = new Reflector(new THREE.CircleGeometry(7, 64), {
        textureWidth: 1024, textureHeight: 1024, multisample: 0, clipBias: 0.002, shader: FadedReflectorShader,
      });
      refl.rotation.x = -Math.PI / 2;
      refl.position.y = 0.0015;
      refl.material.transparent = true;
      refl.material.depthWrite = false;
      refl.renderOrder = -4;
      refl.name = 'floorReflection';
      const orig = refl.onBeforeRender;
      // only render the mirror during the main pass (not during outline/depth passes), and
      // while animating only every other frame (see header)
      this._reflAge = 9;
      refl.onBeforeRender = (...a) => {
        if (!this._mainPass) return;
        if (++this._reflAge < 2 && !this.shot) return;
        this._reflAge = 0;
        orig.apply(refl, a);
      };
      refl.getReflectionCamera(this.camera).layers.set(REFLECT_LAYER);
      refl.userData.noAO = true;
      g.add(refl);
      this.reflector = refl;
      this._reflTagged = new WeakSet();
    }

    // Contact-shadow blobs (cheap AO under tyres and engine)
    this.contact = new THREE.Group();
    this.contact.name = 'contactShadows';
    g.add(this.contact);

    // Depth-based contact shadows (soft, height-faded) under tyres / engine.
    this._buildContactShadow();

    // ── lights ── (the environment carries most of the light; these add shape and shadow)
    const hemi = new THREE.HemisphereLight(0xe4e8f0, 0x0d0d0f, 0.12);
    hemi.layers.enable(REFLECT_LAYER);
    g.add(hemi);
    this.hemi = hemi;

    const key = new THREE.DirectionalLight(0xfff7f0, 2.1);
    key.position.set(2.2, 6.5, 3.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 4;
    key.shadow.bias = -0.00025;
    key.shadow.normalBias = 0.012;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 20;
    key.layers.enable(REFLECT_LAYER); // lights are layer-filtered too
    g.add(key, key.target);
    this.keyLight = key;

    // rim / kicker lights: cool from behind-left, warm from behind-right, soft fill from the front-left
    const rimL = new THREE.DirectionalLight(0xa8c8ff, 1.5);
    rimL.position.set(-4.5, 3.2, -3.5);
    const rimR = new THREE.DirectionalLight(0xffe4cc, 0.75);
    rimR.position.set(-3.5, 2.6, 4.2);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.35);
    fill.position.set(4.5, 1.2, -2.5);
    g.add(rimL, rimR, fill);
    this.rimLights = [rimL, rimR, fill];
    for (const l of this.rimLights) l.layers.enable(REFLECT_LAYER);
    for (const l of this.rimLights) { g.add(l.target); }
  }

  // ───────────────────────────── contact shadows ─────────────────────────────
  _buildContactShadow() {
    const RES = 512;
    const rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.HalfFloatType });
    rt.texture.generateMipmaps = false;
    const rtBlur = rt.clone();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 0.9);
    cam.rotation.x = Math.PI / 2; // look straight up from the floor
    const depthMat = new THREE.MeshDepthMaterial();
    const darkness = { value: 1.6 };
    depthMat.onBeforeCompile = (sh) => {
      sh.uniforms.darkness = darkness;
      sh.fragmentShader = `uniform float darkness;\n${sh.fragmentShader.replace(
        'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        // fade with height above the floor (fragCoordZ 0 = on the floor); squared → tight dark core at the contact patch
        'float hh = 1.0 - fragCoordZ; gl_FragColor = vec4( vec3( 0.0 ), hh * hh * darkness );')}`;
    };
    depthMat.side = THREE.DoubleSide;
    depthMat.depthTest = false;
    depthMat.depthWrite = false;
    const hBlur = new THREE.ShaderMaterial({ ...HorizontalBlurShader, uniforms: THREE.UniformsUtils.clone(HorizontalBlurShader.uniforms), depthTest: false });
    const vBlur = new THREE.ShaderMaterial({ ...VerticalBlurShader, uniforms: THREE.UniformsUtils.clone(VerticalBlurShader.uniforms), depthTest: false });
    const quad = new FullScreenQuad(null);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, depthWrite: false, opacity: 0.92, color: 0x000000 }),
    );
    plane.scale.y = -1;
    plane.renderOrder = -3;
    plane.name = 'contactShadow';
    plane.userData.noBounds = true;
    plane.userData.noAO = true;
    plane.position.y = 0.0025;
    // MeshBasic with black colour: alpha carries the shadow (map.a × opacity)
    this._cs = { rt, rtBlur, cam, depthMat, darkness, hBlur, vBlur, quad, plane, dirty: true, size: [1, 1] };
  }

  _layoutContactShadow(cx, cz, sx, sz) {
    const cs = this._cs;
    cs.size = [sx, sz];
    cs.cam.left = -sx / 2; cs.cam.right = sx / 2; cs.cam.top = sz / 2; cs.cam.bottom = -sz / 2;
    cs.cam.updateProjectionMatrix();
    cs.cam.position.set(cx, 0, cz);
    cs.cam.updateMatrixWorld();
    cs.plane.position.x = cx; cs.plane.position.z = cz;
    cs.plane.scale.set(sx, -1, sz);
    cs.dirty = true;
  }

  _renderContactShadow() {
    const cs = this._cs;
    const r = this.renderer;
    if (!cs || !cs.plane.parent || !this.contact.visible || !cs.plane.visible) return;
    cs.dirty = false;
    const garageVis = this.garage.visible;
    const bg = this.scene.background;
    this.garage.visible = false;
    this.scene.background = null;
    this.scene.overrideMaterial = cs.depthMat;
    const prevTarget = r.getRenderTarget();
    const prevAlpha = r.getClearAlpha();
    const prevColor = r.getClearColor(new THREE.Color());
    const prevShadowAuto = r.shadowMap.autoUpdate, prevShadowNeeds = r.shadowMap.needsUpdate;
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    r.setRenderTarget(cs.rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, cs.cam);
    this.scene.overrideMaterial = null;
    this.garage.visible = garageVis;
    this.scene.background = bg;
    r.shadowMap.autoUpdate = prevShadowAuto; r.shadowMap.needsUpdate = prevShadowNeeds;
    // two blur iterations (wide then tight) — penumbra grows naturally with height via the fade
    const blur = (amount) => {
      cs.hBlur.uniforms.tDiffuse.value = cs.rt.texture;
      cs.hBlur.uniforms.h.value = amount / 256;
      cs.quad.material = cs.hBlur;
      r.setRenderTarget(cs.rtBlur); cs.quad.render(r);
      cs.vBlur.uniforms.tDiffuse.value = cs.rtBlur.texture;
      cs.vBlur.uniforms.v.value = amount / 256 * (cs.size[0] / cs.size[1]);
      cs.quad.material = cs.vBlur;
      r.setRenderTarget(cs.rt); cs.quad.render(r);
    };
    blur(1.6);
    blur(0.6);
    r.setRenderTarget(prevTarget);
    r.setClearColor(prevColor, prevAlpha);
  }

  // ───────────────────────────── quality ─────────────────────────────
  /** 'low' | 'medium' | 'high' — scales AO, MSAA, bloom, shadows, contact shadows and micro-detail. */
  setQuality(q, { pin = true } = {}) {
    if (!QUALITY_LEVELS.includes(q)) return;
    if (pin) this._qualityPinned = true;
    else this._qualityDefault = q;
    if (q === this.quality) return;
    this._perfWarmUntil = performance.now() + 2500;
    this.quality = q;
    this._applyQuality();
    this.requestShadowUpdate();
  }

  _applyQuality() {
    const q = this.quality;
    const r = this.renderer;
    this.post.setQuality(q);
    this.post.setSize(this._size?.w || 1, this._size?.h || 1, this.pixelRatio);
    setDetailQuality(q);
    const map = q === 'high' ? 4096 : q === 'medium' ? 2048 : 1024;
    const key = this.keyLight;
    if (key && key.shadow.mapSize.x !== map) {
      key.shadow.mapSize.set(map, map);
      key.shadow.map?.dispose(); key.shadow.map = null;
    }
    if (key) key.shadow.radius = q === 'high' ? 5 : q === 'medium' ? 3 : 1;
    r.transmissionResolutionScale = q === 'high' ? 1 : 0.5;
    if (this.reflector) { this.reflector.visible = q !== 'low'; this.stats.reflection = this.reflector.visible; }
    // contact shadows: real depth-based ones on medium/high, cheap blobs on low
    if (this._cs) {
      const useCs = q !== 'low';
      if (useCs && !this._cs.plane.parent) this.contact.add(this._cs.plane);
      if (!useCs && this._cs.plane.parent) this._cs.plane.parent.remove(this._cs.plane);
      if (this._contactBlobs) for (const b of Object.values(this._contactBlobs)) b.visible = !useCs || b === this._contactBlobs.body;
      if (this._contactBlobs?.body) this._contactBlobs.body.material.opacity = useCs ? 0.28 : 0.45;
      this._cs.dirty = true;
    }
    this.stats.quality = q;
    this.invalidate();
  }

  /** Photo mode: depth of field focused on the orbit target. */
  setPhotoMode(on) { this.photoMode = !!on; this.post.setPhoto(this.photoMode); this.invalidate(); }

  _lowEnd() {
    // skip the mirror pass on very small / mobile devices
    return /Mobi|Android/i.test(navigator.userAgent) || window.matchMedia('(pointer: coarse)').matches ||
      navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
  }

  _updateStudioForBike() {
    const box = this.bikeBox(true);
    if (box.isEmpty()) return;
    const c = box.getCenter(V());
    const size = box.getSize(V());
    const key = this.keyLight;
    key.target.position.set(c.x, 0.4, c.z);
    key.position.set(c.x + 2.2, 6.5, c.z + 3.4);
    const ext = Math.max(size.x, size.z) * 0.75 + 0.6;
    const cam = key.shadow.camera;
    cam.left = -ext; cam.right = ext; cam.top = ext; cam.bottom = -ext;
    cam.updateProjectionMatrix();
    for (const l of this.rimLights) l.target.position.set(c.x, 0.6, c.z);
    this.floor.position.x = c.x;
    this.shadowCatcher.position.x = c.x;
    if (this.reflector) this.reflector.position.x = c.x;
    this._centerX = c.x;

    // contact shadows: tyre patches + soft body blob
    for (const ch of [...this.contact.children]) {
      if (ch === this._cs?.plane) continue;
      ch.geometry.dispose(); ch.material.dispose?.(); this.contact.remove(ch);
    }
    const m = this.model;
    const g = m?.geometry;
    const blobMat = getBlobMaterial();
    const blob = (x, z, sx, sz, o) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat.clone());
      mesh.material.opacity = o;
      mesh.scale.set(sx, 1, sz);
      mesh.position.set(x, 0.002, z);
      mesh.renderOrder = -3;
      this.contact.add(mesh);
      return mesh;
    };
    if (g) {
      this._contactBlobs = {
        front: blob(g.frontAxle.x, 0, 0.34, 0.16, 0.85),
        rear: blob(g.rearAxle.x, 0, 0.38, 0.18, 0.85),
        body: blob((g.frontAxle.x + g.rearAxle.x) / 2, 0, (g.frontAxle.x - g.rearAxle.x) + 0.9, 0.75, 0.45),
      };
    }
    // depth-based contact shadow covers the bike footprint (+ margin for the exploded view)
    this._layoutContactShadow(c.x, c.z, size.x + 1.2, Math.max(size.z + 1.2, 1.6));
    // keep AO to the bike & the floor around it (never on the distant backdrop)
    const aoBox = box.clone().expandByVector(V(1.5, 0.6, 1.5));
    aoBox.min.y = -0.05;
    this.post.setAOClipBox(aoBox);
    this._applyQuality();
  }

  // ───────────────────────────── bike ─────────────────────────────
  setBike(model) {
    this.invalidate();
    this._perfWarmUntil = performance.now() + 3000;
    this.clearBike();
    this.model = model;
    if (model) {
      // procedural micro-surface finishes for every bike material (idempotent, cached)
      try { enhanceMaterials(model.root, { quality: this.quality }); } catch (e) { console.warn('[viewer] material enhancement failed', e); }
      this.bikeHolder.add(model.root);
      model.root.updateMatrixWorld(true);
      this._tagReflection();
      this._updateStudioForBike();
      this.requestShadowUpdate();
    }
    this._disposeStale(model);
  }

  /** Materials + textures of a bike tree (for freeing GPU memory when the bike is replaced). */
  static _resourcesOf(root) {
    const materials = new Set(), textures = new Set();
    root?.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || materials.has(m)) continue;
        materials.add(m);
        for (const v of Object.values(m)) if (v && v.isTexture) textures.add(v);
      }
    });
    return { materials, textures };
  }

  // Free the previous bike's materials/textures that the new bike does not reuse. BikeModel.dispose()
  // only frees geometry, so every bike / colour switch leaked its canvas decals, dials and
  // per-build materials on the GPU (renderer.info.memory.textures grew without bound). Shared,
  // memoised resources are safe to dispose too: three.js re-uploads them on next use.
  _disposeStale(model) {
    const stale = this._staleRes;
    this._staleRes = null;
    if (!stale) return;
    const keep = Viewer._resourcesOf(model?.root);
    for (const t of stale.textures) if (!keep.textures.has(t)) t.dispose();
    for (const m of stale.materials) if (!keep.materials.has(m)) m.dispose();
  }

  clearBike() {
    if (!this.model) return;
    this.bikeHolder.remove(this.model.root);
    if (!this._staleRes) this._staleRes = Viewer._resourcesOf(this.model.root);
    try { this.model.dispose?.(); } catch (e) { console.warn('dispose failed', e); }
    this.model = null;
    this.setOutline('hover', []);
    this.setOutline('select', []);
  }

  /** World bounding box of visible bike meshes. */
  bikeBox(includeHidden = false) {
    const box = new THREE.Box3();
    if (!this.model) return box;
    return boxOf(this.model.root, includeHidden);
  }

  /** Put the bike's larger meshes on the floor-mirror layer (idempotent; new meshes are picked up later). */
  _tagReflection() {
    const root = this.model?.root;
    if (!root || !this._reflTagged) return;
    root.traverse((o) => {
      if (!o.isMesh || this._reflTagged.has(o)) return;
      this._reflTagged.add(o);
      let r;
      if (o.isInstancedMesh || o.isBatchedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); r = o.boundingSphere?.radius ?? 1; }
      else { const geo = o.geometry; if (!geo) return; if (!geo.boundingSphere) geo.computeBoundingSphere(); r = geo.boundingSphere?.radius ?? 1; }
      if (r * o.matrixWorld.getMaxScaleOnAxis() >= REFLECT_MIN_RADIUS) o.layers.enable(REFLECT_LAYER);
    });
  }

  setContactVisible(on) { this.contact.visible = on; this.requestShadowUpdate(); }

  /** Re-render the shadow map on the next frame (call when anything casting shadows moved). */
  requestShadowUpdate() {
    this.renderer.shadowMap.needsUpdate = true;
    if (this._cs) this._cs.dirty = true;
    this.invalidate();
  }

  /**
   * Request rendering for the next `frames` frames. The viewer skips rendering when
   * nothing changed (camera still, no animation) to keep idle GPU use near zero.
   * Set `viewer.continuous = true` to render every frame (ride mode does).
   */
  invalidate(frames = 2) { this._dirty = Math.max(this._dirty || 0, frames); }

  /** Continuous shadow updates (e.g. while riding). */
  setShadowAutoUpdate(on) { this.renderer.shadowMap.autoUpdate = on; this.renderer.shadowMap.needsUpdate = true; }

  // ───────────────────────────── camera ─────────────────────────────
  // Framing works on the *free* part of the canvas — what the UI panels leave visible
  // (setSafeInsets). The projection is shifted (setViewOffset) so the optical axis sits in the
  // middle of that area, and the presets fit a point cloud sampled from the bike's actual
  // surfaces (not its bounding box: spinning wheels and diagonal views inflate a box by 20–40 %),
  // exactly for the perspective camera, so the silhouette fills VIEW_FILL of the free area's
  // limiting dimension and is centred in it.
  setSafeInsets(ins) {
    const before = this._insetKey();
    Object.assign(this._insets, ins);
    this._applyViewOffset();
    this.invalidate();
    if (this._insetKey() !== before) this._scheduleRefit();
  }

  /**
   * Insets actually used for framing. On narrow / short screens an open panel would leave too
   * little room for the bike, so it is treated as an overlay (frame for the whole canvas instead).
   */
  safeInsets() {
    const { w, h } = this._size || { w: 1, h: 1 };
    const pos = (x) => (Number.isFinite(x) && x > 0 ? x : 0);
    let left = pos(this._insets.left), right = pos(this._insets.right), top = pos(this._insets.top), bottom = pos(this._insets.bottom);
    const minW = Math.min(w, Math.max(360, w * 0.42));
    if (w - left - right < minW) {
      // drop the wider panel first; if that is still too tight, both
      if (right >= left && w - left >= minW) right = 0;
      else if (left > right && w - right >= minW) left = 0;
      else left = right = 0;
    }
    const minH = Math.min(h, Math.max(220, h * 0.5));
    if (h - top - bottom < minH && top + bottom > 0) {
      const k = Math.max(0, h - minH) / (top + bottom);
      top *= k; bottom *= k;
    }
    return { left, right, top, bottom };
  }

  /** Free (unobstructed) canvas rectangle in CSS pixels: {x, y, w, h, W, H}. */
  safeRect() {
    const { w, h } = this._size || { w: 1, h: 1 };
    const i = this.safeInsets();
    return { x: i.left, y: i.top, w: Math.max(1, w - i.left - i.right), h: Math.max(1, h - i.top - i.bottom), W: w, H: h };
  }

  _insetKey() { const i = this.safeInsets(); const s = this._size || {}; return `${s.w}x${s.h}:${Math.round(i.left)},${Math.round(i.right)},${Math.round(i.top)},${Math.round(i.bottom)}`; }

  _applyViewOffset() {
    const { w, h } = this._size || { w: 1, h: 1 };
    const i = this.safeInsets();
    const ox = (i.right - i.left) / 2;
    const oy = (i.bottom - i.top) / 2;
    if (Math.abs(ox) < 0.5 && Math.abs(oy) < 0.5) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, ox, oy, w, h);
    this.camera.updateProjectionMatrix();
  }

  /** The free area changed (panel opened/closed, window resized): re-run the active preset if the user hasn't moved the camera since. */
  _scheduleRefit() {
    if (!this._preset || this._cameraLocked || !this.model || this._turntable) return;
    if (this._refitTimer) clearTimeout(this._refitTimer);
    this._refitTimer = setTimeout(() => {
      this._refitTimer = null;
      const p = this._preset;
      if (!p || this._cameraLocked || !this.model || !this.garage.visible) return;
      this.frameView(p, { duration: 0.55 });
    }, this.shot ? 0 : 60);
  }

  setCameraLocked(b) {
    this._cameraLocked = b;
    this.continuous = b; // an external camera owner (ride mode) animates every frame
    this.controls.enabled = !b;
    if (b) { this._fly = null; this.controls.autoRotate = false; this._preset = null; }
    else this.controls.autoRotate = this._turntable;
  }

  setTurntable(on) {
    this._turntable = !!on && !this.shot;
    this.controls.autoRotate = this._turntable && !this._cameraLocked;
  }
  get turntable() { return this._turntable; }

  /** Studio field of view for the current canvas shape (portrait screens get a little more). */
  studioFov() {
    const a = this.camera.aspect || 1.5;
    return a >= 1 ? STUDIO_FOV : THREE.MathUtils.lerp(STUDIO_FOV + 8, STUDIO_FOV, THREE.MathUtils.clamp((a - 0.45) / 0.55, 0, 1));
  }

  /** Fit the camera so that `box` fills the safe area, looking along -dir (box corners; see fitPoints for a tight fit). */
  fitBox(box, { dir = V(1, 0.4, 1), padding = 1.12, instant = false, duration, target = null, fov = null } = {}) {
    if (box.isEmpty()) return;
    this._preset = null;
    const c = box.getCenter(V());
    const pts = new Float32Array(24);
    for (let k = 0; k < 8; k++) {
      pts[k * 3] = k & 1 ? box.max.x : box.min.x;
      pts[k * 3 + 1] = k & 2 ? box.max.y : box.min.y;
      pts[k * 3 + 2] = k & 4 ? box.max.z : box.min.z;
    }
    this._setPanBox(box);
    this.fitPoints(pts, { dir, fill: 1 / padding, instant, duration, fov, target: target || c, center: !target });
  }

  /**
   * Fit a world-space point cloud (Float32Array xyz) into the free area, looking along -dir.
   * fill: fraction of the free area's limiting dimension the silhouette should span.
   * center=true shifts the orbit target sideways so the silhouette is centred in the free area.
   * Returns {pos, target, dist} or null.
   */
  fitPoints(pts, { dir = VIEW_DIRS.iso, fill = VIEW_FILL, instant = false, duration, fov = null, target = null, center = true, minDist = 0, apply = true } = {}) {
    const n = (pts?.length || 0) / 3 | 0;
    if (!n) return null;
    const lo = V(Infinity, Infinity, Infinity), hi = V(-Infinity, -Infinity, -Infinity);
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
      if (x < lo.x) lo.x = x; if (y < lo.y) lo.y = y; if (z < lo.z) lo.z = z;
      if (x > hi.x) hi.x = x; if (y > hi.y) hi.y = y; if (z > hi.z) hi.z = z;
    }
    const c = target ? target.clone() : lo.clone().add(hi).multiplyScalar(0.5);
    const B = camBasis(dir);
    const fovDeg = fov ?? this.studioFov();
    const tv = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
    const r = this.safeRect();
    const kx = (fill * r.w * tv) / r.H, ky = (fill * r.h * tv) / r.H; // half-extent tangents of the filled part of the free area
    const a = new Float32Array(n), b = new Float32Array(n), s = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3] - c.x, y = pts[i * 3 + 1] - c.y, z = pts[i * 3 + 2] - c.z;
      a[i] = x * B.right.x + y * B.right.y + z * B.right.z;
      b[i] = x * B.up.x + y * B.up.y + z * B.up.z;
      s[i] = x * B.d.x + y * B.d.y + z * B.d.z;
    }
    const sol = solveFit(a, b, s, kx, ky, center);
    let dist = Math.max(sol.dist, minDist);
    dist = Math.max(dist, this.controls.minDistance * 1.05);
    if (dist > this.controls.maxDistance * 0.9) this.controls.maxDistance = dist * 1.4; // never let the limit clip a fit
    const tgt = c.clone().addScaledVector(B.right, sol.du).addScaledVector(B.up, sol.dv);
    const pos = tgt.clone().addScaledVector(B.d, dist);
    if (pos.y < FLOOR_EYE) pos.y = FLOOR_EYE;
    if (apply) this.flyTo(pos, tgt, { instant, duration, fov: fovDeg });
    return { pos, target: tgt, dist, fov: fovDeg };
  }

  fitObject(obj, opts = {}) {
    const box = boxOf(obj, false);
    if (box.isEmpty()) return;
    const dir = opts.dir || this.camera.position.clone().sub(this.controls.target);
    this.fitBox(box, { padding: 1.5, ...opts, dir });
  }

  /**
   * Smooth camera move. The path is interpolated in spherical coordinates around the moving
   * orbit target (so the camera swings *around* the bike instead of cutting through it), with a
   * slight lift on big swings. Duration defaults to a value scaled by how far the view travels.
   */
  flyTo(pos, target, { instant = false, duration, fov = null } = {}) {
    const fov1 = fov ?? this.camera.fov;
    if (instant || this.shot) {
      this._fly = null;
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this._setFov(fov1);
      this.controls.update();
      this.invalidate();
      return;
    }
    this.invalidate();
    const s0 = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    const s1 = new THREE.Spherical().setFromVector3(pos.clone().sub(target));
    s0.radius = Math.max(s0.radius, 1e-3); s1.radius = Math.max(s1.radius, 1e-3);
    // azimuth is meaningless straight above the target: borrow it from the other end (no spin)
    if (Math.sin(s0.phi) < 0.03) s0.theta = s1.theta;
    if (Math.sin(s1.phi) < 0.03) s1.theta = s0.theta;
    let dth = s1.theta - s0.theta;
    dth = Math.atan2(Math.sin(dth), Math.cos(dth)); // shortest way round
    const dphi = s1.phi - s0.phi;
    const dr = Math.abs(Math.log(s1.radius / s0.radius));
    const dt = this.controls.target.distanceTo(target);
    const turn = Math.abs(dth) * Math.max(Math.sin(s0.phi), Math.sin(s1.phi));
    if (duration == null) duration = THREE.MathUtils.clamp(0.55 + 0.26 * turn + 0.3 * Math.abs(dphi) + 0.22 * dr + 0.25 * Math.min(1, dt / 0.6), 0.55, 1.45);
    this._fly = {
      t0: this.controls.target.clone(), t1: target.clone(),
      r0: s0.radius, r1: s1.radius, phi0: s0.phi, phi1: s1.phi, th0: s0.theta, dth,
      lift: Math.min(0.22, 0.09 * turn), fov0: this.camera.fov, fov1,
      t: 0, dur: Math.max(0.05, duration),
    };
  }

  _stepFly(dt) {
    const f = this._fly;
    f.t = Math.min(1, f.t + dt / f.dur);
    const k = smootherstep(f.t);
    this.controls.target.lerpVectors(f.t0, f.t1, k);
    const r = f.r0 * Math.pow(f.r1 / f.r0, k);
    const phi = THREE.MathUtils.clamp(THREE.MathUtils.lerp(f.phi0, f.phi1, k) - Math.sin(Math.PI * k) * f.lift, 0.002, Math.PI - 0.002);
    this.camera.position.setFromSphericalCoords(r, phi, f.th0 + f.dth * k).add(this.controls.target);
    if (f.fov0 !== f.fov1) this._setFov(THREE.MathUtils.lerp(f.fov0, f.fov1, k));
    if (f.t >= 1) this._fly = null;
  }

  _setFov(fov) {
    if (Math.abs(this.camera.fov - fov) < 1e-4) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** Keep the orbit target near the bike (panning can't lose it) and the camera above the floor. */
  _setPanBox(box) {
    if (!box || box.isEmpty()) return;
    const size = box.getSize(V());
    const m = 0.45 + 0.3 * Math.max(size.x, size.y, size.z);
    const pb = box.clone().expandByScalar(m);
    pb.min.y = Math.max(pb.min.y, 0.02);
    if (this._panBox && this.model) pb.union(this.bikeBox().expandByScalar(m)); // never tighter than the whole bike
    pb.min.y = Math.max(pb.min.y, 0.02);
    this._panBox = pb;
  }

  _applyOrbitLimits() {
    const c = this.controls;
    // floor: the lowest polar angle that keeps the eye FLOOR_EYE above the floor at this distance
    const r = Math.max(1e-3, this.camera.position.distanceTo(c.target));
    const cosMax = THREE.MathUtils.clamp((FLOOR_EYE - c.target.y) / r, -1, 1);
    c.maxPolarAngle = Math.min(MAX_POLAR, Math.acos(cosMax));
  }

  _clampTarget() {
    const pb = this._panBox;
    if (!pb) return;
    const t = this.controls.target;
    const cx = THREE.MathUtils.clamp(t.x, pb.min.x, pb.max.x), cy = THREE.MathUtils.clamp(t.y, pb.min.y, pb.max.y), cz = THREE.MathUtils.clamp(t.z, pb.min.z, pb.max.z);
    const dx = cx - t.x, dy = cy - t.y, dz = cz - t.z;
    if (dx || dy || dz) { t.set(cx, cy, cz); this.camera.position.x += dx; this.camera.position.y += dy; this.camera.position.z += dz; }
  }

  /** World-space surface samples of the visible bike (optionally only those inside `clip`). */
  bikePoints(clip = null, root = this.model?.root) {
    return root ? samplePoints(root, { clip }) : new Float32Array(0);
  }

  /** Camera presets computed from the bike geometry (see VIEW_DIRS / VIEW_FILL). */
  frameView(name = 'iso', { instant = false, duration } = {}) {
    const m = this.model;
    if (!m) return;
    const t0 = performance.now();
    let focus = this.focusBox?.();
    if (focus && focus.isEmpty()) focus = null;
    const whole = focus || this.bikeBox();
    let fit = null;
    if (name === 'cockpit') {
      fit = this._fitCockpit({ instant, duration });
    } else if (name === 'engine') {
      const eng = m.rig?.engine;
      let pts = eng ? this.bikePoints(null, eng) : null;
      if (!pts || pts.length < 30) pts = this.bikePoints(focus ? focus.clone().expandByScalar(0.01) : null);
      fit = this.fitPoints(pts, { dir: VIEW_DIRS.engine, fill: VIEW_FILL_ENGINE, instant, duration, fov: this.studioFov() });
    } else {
      const pts = this.bikePoints(focus ? focus.clone().expandByScalar(0.01) : null);
      const dir = VIEW_DIRS[name] || VIEW_DIRS.iso;
      fit = this.fitPoints(pts, { dir, fill: name === 'top' ? VIEW_FILL_TOP : VIEW_FILL, instant, duration, fov: this.studioFov() });
      if (!fit) { this.fitBox(whole, { dir, padding: 1.1, instant, duration }); }
      // zoom-out limit scales with the bike / screen (a portrait phone needs to stand further back)
      else if (!focus) this.controls.maxDistance = THREE.MathUtils.clamp(fit.dist * 2.4, 6, 40);
    }
    this._setPanBox(whole);
    this._preset = name;
    this._lastFit = { name, ms: performance.now() - t0, dist: fit?.dist ?? null };
  }

  /** Points the cockpit view frames: bars, levers, clocks, top clamp and headlight cowl. */
  _cockpitClip() {
    const g = this.model.geometry;
    const grip = g.grip;
    const gz = Math.max(0.25, Math.abs(grip.z) || 0.4);
    return new THREE.Box3(V(grip.x - 0.16, grip.y - 0.2, -gz - 0.14), V(grip.x + 0.34, grip.y + 0.24, gz + 0.14));
  }

  /**
   * Rider's-eye cockpit view: from a seated rider's eyes, looking down the bars. The pitch centres
   * the cockpit (bars, levers, clocks, headlight cowl) vertically in the free area and the
   * lens is chosen so it all fits (fill ~0.92); if that would need more than COCKPIT_FOV_MAX the
   * eye backs off a little instead (narrow free areas with both panels open).
   */
  _fitCockpit({ instant, duration }) {
    const g = this.model.geometry;
    const seat = g.seat, grip = g.grip;
    let pts = this.bikePoints(this._cockpitClip());
    if (pts.length < 30) pts = new Float32Array([grip.x, grip.y, grip.z, grip.x, grip.y, -grip.z, grip.x + 0.3, grip.y - 0.2, 0]);
    const n = pts.length / 3 | 0;
    const r = this.safeRect();
    const fill = 0.92;
    const eye0 = V(seat.x + COCKPIT_EYE.x, seat.y + COCKPIT_EYE.y, 0); // torso leans forward a little
    // tangent extents of the cloud for a camera at `e` pitched down by `th` (looking along +x, right = +z)
    const ext = (e, th) => {
      const c = Math.cos(th), sn = Math.sin(th);
      let y0 = Infinity, y1 = -Infinity, xm = 0;
      for (let i = 0; i < n; i++) {
        const dx = pts[i * 3] - e.x, dy = pts[i * 3 + 1] - e.y, dz = pts[i * 3 + 2] - e.z;
        const f = Math.max(0.03, dx * c - dy * sn);
        const ty = (dx * sn + dy * c) / f, tx = Math.abs(dz) / f;
        if (ty < y0) y0 = ty; if (ty > y1) y1 = ty; if (tx > xm) xm = tx;
      }
      return { y0, y1, xm };
    };
    let eye = eye0, th = 0.5, fov = COCKPIT_FOV_MAX;
    for (let back = 0; back <= 0.6001; back += 0.05) {
      eye = eye0.clone().add(V(-Math.cos(th) * back, Math.sin(th) * back, 0));
      // pitch that centres the cloud vertically (bisection; more pitch → points move up)
      // (clamped: a rider looks down the bars, not straight down at the tank)
      let lo = COCKPIT_PITCH[0], hi = COCKPIT_PITCH[1];
      for (let it = 0; it < 24; it++) { th = (lo + hi) / 2; const q = ext(eye, th); if (q.y0 + q.y1 > 0) hi = th; else lo = th; }
      const q = ext(eye, th);
      const half = Math.max((Math.max(-q.y0, q.y1) / fill) * (r.H / r.h), (q.xm / fill) * (r.H / r.w));
      fov = THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan(half)), COCKPIT_FOV_MIN, 179);
      if (fov <= COCKPIT_FOV_MAX) break;
    }
    fov = Math.min(fov, COCKPIT_FOV_MAX);
    const fwd = V(Math.cos(th), -Math.sin(th), 0);
    const target = eye.clone().addScaledVector(fwd, 0.9); // orbit pivot ~ over the front wheel
    this.flyTo(eye, target, { instant, duration, fov });
    return { pos: eye, target, dist: 0.9, fov };
  }

  /**
   * Debug / test metrics: where the bike's silhouette (or `pts`) lands on screen relative to the
   * free area. fillW/fillH = silhouette size / free size; offX/offY = centre offset in free sizes.
   */
  frameStats(pts = null) {
    if (!this.model) return null;
    if (pts === 'engine') pts = this.model.rig?.engine ? this.bikePoints(null, this.model.rig.engine) : null;
    else if (pts === 'cockpit') pts = this.bikePoints(this._cockpitClip());
    pts = pts || this.bikePoints();
    const n = pts.length / 3 | 0;
    if (!n) return null;
    this.camera.updateMatrixWorld();
    const r = this.safeRect();
    const v = V();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = 0;
    for (let i = 0; i < n; i++) {
      v.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).applyMatrix4(this.camera.matrixWorldInverse);
      if (v.z > -this.camera.near) { behind++; continue; }
      v.applyMatrix4(this.camera.projectionMatrix);
      const px = (v.x + 1) / 2 * r.W, py = (1 - v.y) / 2 * r.H;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    const f3 = (x) => Math.round(x * 1000) / 1000;
    return {
      view: this._preset, safe: r, fov: f3(this.camera.fov), dist: f3(this.camera.position.distanceTo(this.controls.target)),
      fillW: f3((x1 - x0) / r.w), fillH: f3((y1 - y0) / r.h),
      offX: f3(((x0 + x1) / 2 - (r.x + r.w / 2)) / r.w), offY: f3(((y0 + y1) / 2 - (r.y + r.h / 2)) / r.h),
      px: [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)], behind, points: n, fitMs: f3(this._lastFit?.ms ?? 0),
    };
  }

  // ───────────────────────────── outlines ─────────────────────────────
  setOutline(kind, objects) {
    this._outline[kind] = objects ? objects.filter(Boolean) : [];
    this.post.setOutline(kind, this._outline[kind]);
    this.invalidate();
  }

  // ───────────────────────────── loop ─────────────────────────────
  onFrame(cb) { this._frameCbs.add(cb); return () => this._frameCbs.delete(cb); }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    if (this._size && this._size.w === w && this._size.h === h) return;
    this._size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this._applyViewOffset();
    this.invalidate();
    this.post?.setSize(w, h, this.pixelRatio);
    this._scheduleRefit();
  }

  get size() { return this._size; }

  _setPixelRatio(pr) {
    pr = THREE.MathUtils.clamp(Math.round(pr * 4) / 4, this.minPixelRatio, this.maxPixelRatio);
    if (pr === this.pixelRatio) return;
    this.invalidate();
    this.pixelRatio = pr;
    this.stats.pixelRatio = pr;
    this.renderer.setPixelRatio(pr);
    const { w, h } = this._size;
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h, pr);
  }

  _adaptPerf(dt) {
    if (this.shot) return;
    const p = this._perf;
    p.acc += dt; p.n++;
    if (p.acc < 1.0) return;
    const avg = p.acc / p.n;
    this.stats.frameMs = avg * 1000;
    this.stats.fps = 1 / avg;
    p.acc = 0; p.n = 0;
    const now = performance.now();
    // warm-up: shader compiles / bike builds / mode switches cause one-off hitches that must not
    // knock the quality down for the whole session
    if (document.hidden || now - p.lastAdjust < 1500 || now < (this._perfWarmUntil || 0)) { p.slow = 0; p.fast = 0; return; }
    const auto = !this._qualityPinned && this._studioOn;
    p.slow = avg > 1 / 45 ? (p.slow || 0) + 1 : 0;
    p.fast = avg < 1 / 58 ? (p.fast || 0) + 1 : 0;
    if (auto && p.slow >= 2 && this.quality !== 'low') {
      p.ceiling = this.quality; p.ceilingAt = now; // don't climb straight back to the level that was too slow
      this.quality = this.quality === 'high' ? 'medium' : 'low'; this._applyQuality(); this.stats.autoQuality = this.quality; p.lastAdjust = now; p.slow = 0; return;
    }
    // recover the default quality once frames are comfortably fast again (at full resolution)
    const def = this._qualityDefault, order = QUALITY_LEVELS;
    if (auto && p.fast >= 4 && this.pixelRatio >= this.maxPixelRatio && order.indexOf(this.quality) < order.indexOf(def)) {
      const next = order[order.indexOf(this.quality) + 1];
      if (next !== p.ceiling || now - p.ceilingAt > 60000) {
        this.quality = next; this._applyQuality(); this.stats.autoQuality = next; p.lastAdjust = now; p.fast = 0; this._perfWarmUntil = now + 2500; return;
      }
    }
    if (avg > 1 / 40 && this._studioOn && this.reflector?.visible && this.pixelRatio <= 1) { this.reflector.visible = false; this.stats.reflection = false; p.lastAdjust = now; }
    else if (avg > 1 / 40 && this.pixelRatio > this.minPixelRatio) { this._setPixelRatio(this.pixelRatio - 0.25); p.lastAdjust = now; }
    else if (avg < 1 / 57 && this.pixelRatio < this.maxPixelRatio) { this._setPixelRatio(this.pixelRatio + 0.25); p.lastAdjust = now + 3000; }
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._last = performance.now();
    const loop = () => {
      if (!this._running) return;
      this._raf = requestAnimationFrame(loop);
      this.frame();
    };
    loop();
  }

  stop() { this._running = false; cancelAnimationFrame(this._raf); }

  /** Advance one frame (callbacks, fly-to, controls) and render. */
  frame(dtOverride) {
    const now = performance.now();
    let dt = dtOverride ?? Math.min((now - (this._last || now)) / 1000, 0.1);
    this._last = now;
    this.time += dt;
    for (const cb of this._frameCbs) {
      try { cb(dt, this.time); } catch (e) {
        // keep the callback (a transient error must not kill the app loop) but don't spam the console
        cb.__errs = (cb.__errs || 0) + 1;
        if (cb.__errs <= 3) console.error('[viewer] onFrame callback failed', e);
      }
    }
    if (!this._cameraLocked) {
      if (this._fly) this._stepFly(dt);
      else this._clampTarget();
      this._applyOrbitLimits();
      if (this.controls.autoRotate) this.invalidate(1); // camera-only motion: shadows stay valid
      const changed = this.controls.update(dt) || this._ctrlChanged;
      this._ctrlChanged = false;
      if (this.camera.position.y < FLOOR_EYE) this.camera.position.y = FLOOR_EYE;
      if (changed && this._cameraMovedSinceRender()) this.invalidate(1);
    }
    if (this.continuous || this._dirty > 0 || this._fly || this.shot) {
      this._dirty = Math.max(0, (this._dirty || 0) - 1);
      this.render();
      this._adaptPerf(dt);
    } else {
      this._perf.acc = 0; this._perf.n = 0; // idle frames don't count towards perf stats
    }
  }

  /** Camera pose differs from the last rendered frame (sub-0.01 mm / sub-µrad changes are noise). */
  _cameraMovedSinceRender() {
    const rc = this._renderedCam, cam = this.camera;
    return rc.p.distanceToSquared(cam.position) > 1e-10 || 1 - Math.abs(rc.q.dot(cam.quaternion)) > 1e-12 || rc.fov !== cam.fov;
  }

  render() {
    const r = this.renderer;
    this._renderedCam.p.copy(this.camera.position); this._renderedCam.q.copy(this.camera.quaternion); this._renderedCam.fov = this.camera.fov;
    const studio = this.garage.visible;
    if (studio !== this._studioOn) {
      // entering / leaving ride mode: the world owns the look there (ACES, its own exposure)
      this._studioOn = studio;
      this._perfWarmUntil = performance.now() + 2500;
      r.toneMapping = studio ? this.studioToneMapping : this.rideToneMapping;
      if (this._cs) this._cs.dirty = true;
    }
    const post = this.post;
    post.setStudio(studio);
    if (studio && this.dome) {
      const gd = this.dome.material.uniforms.glowDir.value;
      this.camera.getWorldDirection(gd);
      gd.y = 0;
      if (gd.lengthSq() < 1e-6) gd.set(0, 0, -1); // looking straight down (top view)
      gd.normalize();
    }
    if (studio && this.photoMode) post.setFocus(this.camera.position.distanceTo(this.controls.target));
    // contact shadow: re-render when something moved, throttled to every 3rd frame while animating
    this._frameNo = (this._frameNo || 0) + 1;
    // parts swapped in after setBike (e.g. GLB parts) join the floor mirror within ~1 s
    if (studio && this.reflector?.visible && this._frameNo % 60 === 0) this._tagReflection();
    if (studio && this._cs?.dirty && this.quality !== 'low' && (this._frameNo - (this._csFrame || -9) >= 3 || this.shot)) {
      this._csFrame = this._frameNo;
      this._renderContactShadow();
    }
    if (post.active) {
      post.render();
    } else {
      this._mainPass = true;
      r.render(this.scene, this.camera);
      this._mainPass = false;
    }
  }

  /** Approximate scene stats by traversal (renderer.info is reset by sub-renders). */
  sceneStats(root = this.scene) {
    let triangles = 0, drawCalls = 0, meshes = 0;
    root.traverseVisible((o) => {
      if (!o.isMesh) return;
      meshes++;
      const geo = o.geometry;
      const n = geo.index ? geo.index.count : geo.attributes.position?.count ?? 0;
      const inst = o.isInstancedMesh ? o.count : 1;
      triangles += (n / 3) * inst;
      drawCalls += Array.isArray(o.material) ? Math.max(1, geo.groups.length) : 1;
    });
    return { triangles: Math.round(triangles), drawCalls, meshes };
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    if (this._refitTimer) clearTimeout(this._refitTimer);
    this._ro?.disconnect();
    this.controls.dispose();
    this.post?.dispose();
    this.renderer.dispose();
  }
}

// ───────────────────────────── helpers ─────────────────────────────

/** Camera basis looking along -dir (same up convention as OrbitControls / lookAt). */
function camBasis(dir) {
  const d = dir.clone().normalize();
  const up0 = Math.abs(d.y) > 0.99999 ? V(0, 0, -1) : V(0, 1, 0);
  const fwd = d.clone().negate();
  const right = V().crossVectors(fwd, up0).normalize();
  const up = V().crossVectors(right, fwd).normalize();
  return { d, right, up };
}

/**
 * Exact perspective fit along a fixed view direction. Points are given in the camera basis
 * relative to a pivot (a = right, b = up, s = towards the camera). Finds the smallest distance
 * D and sideways shift (du, dv) such that every point's view tangent stays within ±kx / ±ky:
 *   |a − du| ≤ kx (D − s)  and  |b − dv| ≤ ky (D − s).
 * Per axis that's two half-planes in (shift, D) → D = (P − M) / 2k, shift = (P + M) / 2 with
 * P = max(a + k s), M = min(a − k s). The limiting axis is exact; the other one is centred by
 * finding the tangent that needs the same D (bisection — D(k) is monotonic).
 */
function solveFit(a, b, s, kx, ky, center = true) {
  const n = a.length;
  const fit1 = (A, k) => {
    let P = -Infinity, M = Infinity;
    for (let i = 0; i < n; i++) { const ks = k * s[i]; if (A[i] + ks > P) P = A[i] + ks; if (A[i] - ks < M) M = A[i] - ks; }
    return { D: (P - M) / (2 * k), u: (P + M) / 2 };
  };
  const fx = fit1(a, kx), fy = fit1(b, ky);
  const D = Math.max(fx.D, fy.D);
  const centre = (A, k, f) => {
    if (f.D >= D - 1e-6) return f.u;
    let lo = k * 1e-3, hi = k;
    for (let it = 0; it < 28; it++) { const mid = (lo + hi) / 2; if (fit1(A, mid).D > D) lo = mid; else hi = mid; }
    return fit1(A, hi).u;
  };
  if (!center) return { dist: D, du: 0, dv: 0 };
  return { dist: D, du: centre(a, kx, fx), dv: centre(b, ky, fy) };
}

const _sm = new THREE.Matrix4(), _sim = new THREE.Matrix4(), _sv = new THREE.Vector3();
/**
 * World-space surface samples of the visible meshes under `root` (≤ maxPerMesh vertices each,
 * evenly strided; instanced meshes per instance). Tight silhouette for camera framing — a box
 * of a spinning wheel or a curved fender is far bigger than the part.
 */
export function samplePoints(root, { maxPerMesh = 320, clip = null, includeHidden = false } = {}) {
  const out = [];
  root.updateWorldMatrix(true, true);
  const push = (m, pos, step) => {
    for (let j = 0; j < pos.count; j += step) {
      _sv.fromBufferAttribute(pos, j).applyMatrix4(m);
      if (clip && !clip.containsPoint(_sv)) continue;
      out.push(_sv.x, _sv.y, _sv.z);
    }
  };
  const visit = (o) => {
    if (!includeHidden && !o.visible) return;
    if (o.isMesh && !o.userData.noBounds && !o.isBatchedMesh) {
      const mat = o.material;
      const hidden = Array.isArray(mat) ? mat.every((x) => x && x.visible === false) : mat && mat.visible === false;
      const pos = o.geometry?.attributes?.position;
      if (!hidden && pos && pos.count) {
        if (o.isInstancedMesh) {
          const cnt = Math.min(o.count, 256);
          const per = Math.max(12, Math.floor(maxPerMesh / Math.sqrt(cnt)));
          const step = Math.max(1, Math.ceil(pos.count / per));
          for (let k = 0; k < cnt; k++) { o.getMatrixAt(k, _sim); _sm.multiplyMatrices(o.matrixWorld, _sim); push(_sm, pos, step); }
        } else {
          push(o.matrixWorld, pos, Math.max(1, Math.ceil(pos.count / maxPerMesh)));
        }
      }
    }
    for (const ch of o.children) visit(ch);
  };
  visit(root);
  return new Float32Array(out);
}

const _box = new THREE.Box3();
/** World-space bounding box of visible meshes under obj (ignores helper/ghost-hidden meshes). */
export function boxOf(obj, includeHidden = false) {
  const box = new THREE.Box3();
  obj.updateWorldMatrix(true, true);
  const visit = (o) => {
    if (!includeHidden && !o.visible) return;
    if (o.isMesh && !o.userData.noBounds) {
      const bb = localBounds(o);
      if (bb && !bb.isEmpty()) {
        _box.copy(bb).applyMatrix4(o.matrixWorld);
        box.union(_box);
      }
    }
    for (const ch of o.children) visit(ch);
  };
  visit(obj);
  return box;
}

/** Local-space bounds of a mesh (instance-aware). */
export function localBounds(o) {
  if (o.isInstancedMesh || o.isBatchedMesh) {
    if (!o.boundingBox) o.computeBoundingBox();
    return o.boundingBox;
  }
  const geo = o.geometry;
  if (!geo) return null;
  if (!geo.boundingBox) geo.computeBoundingBox();
  return geo.boundingBox;
}

function buildStudioEnvScene() {
  // A photographic studio "lighting rig" seen from the bike: dark graded walls, a big
  // overhead soft box, a key soft box front-right, strip lights behind for rim
  // highlights, low kicker strips for long reflections down tanks & fork tubes,
  // a cool bounce card and a dim floor. Values are linear radiance (HDR).
  const s = new THREE.Scene();
  const roomGeo = new THREE.SphereGeometry(30, 48, 24);
  const cols = [];
  const pos = roomGeo.attributes.position;
  const top = new THREE.Color(0.030, 0.032, 0.036), mid = new THREE.Color(0.055, 0.057, 0.062), low = new THREE.Color(0.018, 0.018, 0.020);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 30;
    if (y > 0) tmp.copy(mid).lerp(top, Math.pow(Math.min(1, y / 0.8), 0.8));
    else tmp.copy(mid).lerp(low, Math.min(1, -y / 0.15));
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  roomGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  s.add(new THREE.Mesh(roomGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.022, 0.022, 0.024) }));
  floor.position.y = -1.0;
  s.add(floor);
  // a faint warm pool of light on the floor around the bike (bounce from the key)
  const pool = new THREE.Mesh(new THREE.CircleGeometry(4, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.09, 0.088, 0.086), map: softboxTexture('round') }));
  pool.position.y = -0.98;
  s.add(pool);
  const panel = (w, h, p, look, intensity, color = 0xffffff, kind = 'box') => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), map: softboxTexture(kind), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(...p);
    mesh.lookAt(...look);
    s.add(mesh);
  };
  // big overhead soft box (slightly forward)
  panel(8, 4, [0.5, 9, 0], [0.5, 0, 0], 5.5, 0xfff6ec);
  // key soft box front-right, high
  panel(4.2, 5.5, [7, 4.5, 8], [0, 1, 0], 8.5, 0xfff6ee);
  // secondary soft box on the left side (so the left view is lit too)
  panel(3.5, 4.5, [3, 4, -9], [0, 1, 0], 3.2, 0xe2ecff);
  // rim strips behind
  panel(1.0, 7, [-10, 3.5, 4.5], [0, 1, 0], 10, 0xffeedd, 'strip_v');
  panel(1.0, 7, [-10, 3.5, -4.5], [0, 1, 0], 10, 0xd4e4ff, 'strip_v');
  // long horizontal strips: long highlights along tanks, fenders and fork tubes
  panel(12, 0.45, [9, 2.4, -2], [0, 1, 0], 6, 0xffffff, 'strip');
  panel(12, 0.45, [0, 3.2, 10], [0, 1, 0], 4.5, 0xffffff, 'strip');
  panel(12, 0.45, [0, 3.2, -10], [0, 1, 0], 3.2, 0xffffff, 'strip');
  // low kicker strips (catch the underside of the engine, swingarm & rims)
  panel(10, 0.3, [4, 0.3, 9], [0, 0.4, 0], 2.2, 0xfff4e8, 'strip');
  panel(10, 0.3, [-4, 0.3, -9], [0, 0.4, 0], 1.6, 0xe8f0ff, 'strip');
  // cool bounce card front-left
  panel(5, 3, [9, 1.5, -7], [0, 1, 0], 0.9, 0xcfdcff);
  return s;
}

function makeFloorTexture() {
  const S = 2048;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const c = S / 2;
  const R = S / 2; // = 16 m
  const m2px = R / 16;
  // base: radial gradient with alpha fading into the backdrop
  const grd = ctx.createRadialGradient(c, c, 0, c, c, R);
  grd.addColorStop(0.0, 'rgba(58,59,62,1)');
  grd.addColorStop(0.07, 'rgba(48,49,52,1)');
  grd.addColorStop(0.16, 'rgba(32,33,36,1)');
  grd.addColorStop(0.30, 'rgba(19,20,22,1)');
  grd.addColorStop(0.48, 'rgba(12,13,14,0.8)');
  grd.addColorStop(0.75, 'rgba(9,9,11,0.25)');
  grd.addColorStop(1.0, 'rgba(9,9,11,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, S, S);
  // fine speckle (epoxy)
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  let seed = 1337;
  for (let i = 0; i < d.length; i += 4) {
    // Same sequence as (seed * 16807) % (2^31 - 1). Fold the high
    // bits into the low 31 to avoid a floating remainder for 4M pixels.
    const product = seed * 16807;
    seed = (product & 0x7fffffff) + Math.floor(product / 2147483648);
    if (seed >= 2147483647) seed -= 2147483647;
    const n = (seed / 2147483647 - 0.5) * 7;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  // turntable disc
  const tR = 1.7 * m2px;
  const tg = ctx.createRadialGradient(c, c, tR * 0.2, c, c, tR);
  tg.addColorStop(0, 'rgba(255,255,255,0.035)');
  tg.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.arc(c, c, tR, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,176,40,0.26)';
  ctx.beginPath(); ctx.arc(c, c, tR, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath(); ctx.arc(c, c, tR + 0.09 * m2px, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(c, c, 3.4 * m2px, 0, Math.PI * 2); ctx.stroke();
  // degree ticks
  for (let a = 0; a < 360; a += 5) {
    const big = a % 30 === 0;
    const r0 = tR + 0.11 * m2px, r1 = r0 + (big ? 0.12 : 0.05) * m2px;
    const t = THREE.MathUtils.degToRad(a);
    ctx.strokeStyle = big ? 'rgba(255,176,40,0.30)' : 'rgba(255,255,255,0.09)';
    ctx.lineWidth = big ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(t) * r0, c + Math.sin(t) * r0);
    ctx.lineTo(c + Math.cos(t) * r1, c + Math.sin(t) * r1);
    ctx.stroke();
  }
  // faint 0.5 m grid inside 5 m, fading
  ctx.save();
  ctx.beginPath(); ctx.arc(c, c, 5.5 * m2px, 0, Math.PI * 2); ctx.clip();
  const gstep = 0.5 * m2px;
  for (let x = -11; x <= 11; x++) {
    const o = Math.max(0, 0.035 - Math.abs(x) * 0.003);
    ctx.strokeStyle = `rgba(255,255,255,${o})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(c + x * gstep, c - 5.5 * m2px); ctx.lineTo(c + x * gstep, c + 5.5 * m2px); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(c - 5.5 * m2px, c + x * gstep); ctx.lineTo(c + 5.5 * m2px, c + x * gstep); ctx.stroke();
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let _blobMat = null;
function getBlobMaterial() {
  if (_blobMat) return _blobMat;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.9)');
  g.addColorStop(0.35, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.15)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  _blobMat = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, depthWrite: false, opacity: 1 });
  return _blobMat;
}

// Reflector shader: radially faded, lightly blurred, alpha-blended over the floor.
const FadedReflectorShader = {
  name: 'FadedReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    strength: { value: 0.07 },
    fadeRadius: { value: 3.2 },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vLocal;
    varying vec3 vWorld;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vLocal = position.xy;
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float strength;
    uniform float fadeRadius;
    varying vec4 vUv;
    varying vec2 vLocal;
    varying vec3 vWorld;
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec2 uv = vUv.xy / vUv.w;
      vec2 px = vec2(0.003);
      vec4 c = texture2D(tDiffuse, uv) * 0.36;
      c += texture2D(tDiffuse, uv + vec2( px.x, 0.0)) * 0.16;
      c += texture2D(tDiffuse, uv + vec2(-px.x, 0.0)) * 0.16;
      c += texture2D(tDiffuse, uv + vec2(0.0,  px.y)) * 0.16;
      c += texture2D(tDiffuse, uv + vec2(0.0, -px.y)) * 0.16;
      float d = length(vLocal);
      float fade = 1.0 - smoothstep(fadeRadius * 0.25, fadeRadius, d);
      // Fresnel: a glossy epoxy floor reflects much more at grazing angles than looking down
      float cosV = abs(normalize(cameraPosition - vWorld).y);
      float fres = 0.3 + 0.7 * pow(1.0 - cosV, 4.0);
      gl_FragColor = vec4(c.rgb, strength * fade * fres);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
