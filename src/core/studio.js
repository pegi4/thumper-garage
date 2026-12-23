// ─────────────────────────────────────────────────────────────────────────────
// Studio set for the garage: seamless grey cyclorama, floor, soft-box environment,
// area-light floor shadow and the soft floor reflection. The viewer owns the lifetime.
//
//   installStudioToneMapping()       three's CustomToneMapping → hue-preserving product curve
//   buildStudioEnvScene()            soft boxes / flags / bounce for the PMREM environment
//   makeBackdrop(), makeFloor()      procedural shaders (no textures; share STUDIO_COLORS)
//   new FloorShadow(renderer)        true area-light shadow of the bike on the floor, refined
//                                    a few light directions per frame while nothing moves
//   SoftReflectorShader              planar mirror → blur and fade grow with reflected height
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { softboxTexture } from './textures.js';

// ───────────────────────────── tone mapping ─────────────────────────────
// Product photography curve: linear (so a sourced paint colour stays that colour) up to a soft
// shoulder, highlights roll off towards white. Same shoulder as Khronos PBR Neutral, without
// its F0 offset: that subtraction over-saturates near-blacks and turned tyres brown.
const STUDIO_TM = /* glsl */`vec3 CustomToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	// gentle toe on luminance only: deep blacks stay deep without shifting any hue
	float lum = max( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 );
	color *= lum / ( lum + 0.011 );
	// White soft boxes put a colourless sheen on every paint. A little chroma around the luminance gives a
	// sourced paint its saturation back (as a camera profile does); greys and hue are not changed.
	lum = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	color = max( vec3( lum ) + ( color - lum ) * 1.15, 0.0 );
	float peak = max( color.r, max( color.g, color.b ) );
	const float START = 0.70;
	if ( peak < START ) return color;
	const float D = 1.0 - START;
	float newPeak = 1.0 - D * D / ( peak + D - START );
	color *= newPeak / peak;
	float g = 1.0 - 1.0 / ( 0.12 * ( peak - newPeak ) + 1.0 );
	return mix( color, vec3( newPeak ), g );
}`;
export function installStudioToneMapping() {
  const k = 'tonemapping_pars_fragment';
  THREE.ShaderChunk[k] = THREE.ShaderChunk[k].replace('vec3 CustomToneMapping( vec3 color ) { return color; }', STUDIO_TM);
}

// ───────────────────────────── backdrop & floor ─────────────────────────────
/** Linear colours shared by the dome and the floor, so the seam between them disappears. */
export const STUDIO_COLORS = {
  top: new THREE.Color(0.014, 0.0147, 0.0165),
  mid: new THREE.Color(0.066, 0.068, 0.073),
  floorFar: new THREE.Color(0.030, 0.031, 0.034),
  floorNear: new THREE.Color(0.235, 0.238, 0.244),
  glow: new THREE.Color(0.200, 0.204, 0.212),
};

// ±½ LSB-ish noise hides 8-bit banding in the long grey gradients (also on the direct low path)
const DITHER = /* glsl */`
float ditherN(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }`;

/** Backdrop dome: horizon-to-top gradient plus a light pool that stays behind the subject. */
export function makeBackdrop() {
  const C = STUDIO_COLORS;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(80, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        cTop: { value: C.top.clone() }, cMid: { value: C.mid.clone() }, cLow: { value: C.floorFar.clone() },
        glowDir: { value: new THREE.Vector3(0, 0, -1) }, glowCol: { value: C.glow.clone() },
      },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 cTop, cMid, cLow, glowDir, glowCol;
        varying vec3 vDir;
        ${DITHER}
        void main() {
          vec3 dir = normalize(vDir);
          float y = dir.y;
          vec3 col = y > 0.0 ? mix(cMid, cTop, pow(smoothstep(0.0, 0.62, y), 0.55)) : mix(cMid, cLow, smoothstep(0.0, 0.10, -y));
          vec3 hd = normalize(vec3(dir.x, 0.0, dir.z) + 1e-5);
          float a = max(0.0, dot(hd, glowDir));
          float spot = pow(a, 7.0) * exp(-pow((y - 0.04) * (y > 0.04 ? 3.8 : 2.0), 2.0));
          col += glowCol * spot;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb *= 1.0 + ditherN(gl_FragCoord.xy) * 0.012;
        }`,
    }),
  );
  dome.name = 'backdrop';
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return dome;
}

/** Seamless studio floor: a pool of light under the bike fading into the backdrop, with a crisp turntable ring. */
export function makeFloor() {
  const C = STUDIO_COLORS;
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(16, 96).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { cNear: { value: C.floorNear.clone() }, cFar: { value: C.floorFar.clone() }, ring: { value: 1 } },
      vertexShader: /* glsl */`
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform vec3 cNear, cFar; uniform float ring;
        varying vec2 vP;
        ${DITHER}
        float line(float d, float w, float aa) { return clamp((w - abs(d)) / aa + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / aa); }
        void main() {
          float r = length(vP);
          vec3 col = mix(cFar, cNear, exp(-r * r / 13.0));
          float aa = max(fwidth(r), 1e-5);
          // turntable: thin machined gap, amber index ring, degree ticks
          float gap = line(r - 1.62, 0.004, aa);
          float amber = line(r - 1.655, 0.0065, aa);
          float ang = atan(vP.y, vP.x) * 57.29578;
          float t5 = abs(fract(ang / 5.0 + 0.5) - 0.5) * 5.0 * r / 57.29578;
          float t30 = abs(fract(ang / 30.0 + 0.5) - 0.5) * 30.0 * r / 57.29578;
          float aat = max(aa, length(fwidth(vP)));
          float tick = line(t5, 0.0022, aat) * step(abs(r - 1.715), 0.022) + line(t30, 0.0045, aat) * step(abs(r - 1.735), 0.042);
          col *= 1.0 - 0.55 * gap * ring;
          col = mix(col, vec3(0.80, 0.36, 0.03), 0.62 * amber * ring);
          col = mix(col, vec3(0.42), 0.35 * min(1.0, tick) * ring);
          gl_FragColor = vec4(col, 1.0 - smoothstep(3.0, 8.5, r));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb *= 1.0 + ditherN(gl_FragCoord.xy) * 0.012;
        }`,
    }),
  );
  floor.name = 'floor';
  floor.renderOrder = -6;
  return floor;
}

// ───────────────────────────── environment ─────────────────────────────
/**
 * The lighting rig as the bike sees it (linear radiance): a big overhead bank and a long side
 * bank on each flank for broad, shape-describing highlights; strips front/rear for edge
 * highlights; dark flags in between so chrome and black paint keep contrast; a mid-grey floor.
 */
export function buildStudioEnvScene() {
  const s = new THREE.Scene();
  const roomGeo = new THREE.SphereGeometry(30, 48, 32);
  const pos = roomGeo.attributes.position, cols = [];
  const top = new THREE.Color(0.05, 0.051, 0.054), wall = new THREE.Color(0.085, 0.087, 0.092), flag = new THREE.Color(0.012, 0.0125, 0.014), low = new THREE.Color(0.050, 0.0505, 0.052);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 30;
    // dark band just above the horizon = the flags every chrome part needs to read as chrome
    if (y > 0) c.copy(flag).lerp(wall, THREE.MathUtils.smoothstep(y, 0.02, 0.30)).lerp(top, THREE.MathUtils.smoothstep(y, 0.4, 0.95));
    else c.copy(flag).lerp(low, THREE.MathUtils.smoothstep(-y, 0.0, 0.12));
    cols.push(c.r, c.g, c.b);
  }
  roomGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  s.add(new THREE.Mesh(roomGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // lit floor around the bike, seen by undersides and lower chrome
  const pool = new THREE.Mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.151, 0.153), map: softboxTexture('round'), transparent: true, blending: THREE.AdditiveBlending }));
  pool.position.y = -1.0;
  s.add(pool);
  const panel = (w, h, p, look, intensity, color = 0xffffff, kind = 'box') => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity), map: softboxTexture(kind), side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    mesh.position.set(...p);
    mesh.lookAt(...look);
    s.add(mesh);
  };
  panel(11, 4.4, [0.3, 7.5, 0], [0.3, 0, 0], 5.0);                      // overhead bank
  // flank key banks: brightest towards the front and fading downwards, then a dark gap and a weaker rear
  // bank. Flat covers and frame plates run from light to dark across that edge instead of seeing one even grey.
  for (const [z, k, tint] of [[7.4, 1, 0xfffdfa], [-7.4, 0.92, 0xf8fbff]]) {
    panel(5.4, 4.6, [3.4, 3.1, z], [0, 0.9, 0], 16.0 * k, tint, 'grad');
    panel(2.4, 4.2, [-5.2, 2.8, z], [0, 0.9, 0], 7.0 * k, tint, 'grad');
  }
  panel(2.6, 5.2, [9.5, 3.8, 3.8], [0, 0.8, 0], 4.0, 0xfffdfa);        // front three-quarter
  panel(1.1, 6, [-9.5, 3.4, 4.4], [0, 0.8, 0], 9.0, 0xffffff, 'strip_v'); // rear edge strips
  panel(1.1, 6, [-9.5, 3.4, -4.4], [0, 0.8, 0], 9.0, 0xf6faff, 'strip_v');
  panel(12, 0.30, [0, 0.2, 8.5], [0, 0.3, 0], 2.2, 0xffffff, 'strip'); // low kickers for engine cases & rims
  panel(12, 0.30, [0, 0.2, -8.5], [0, 0.3, 0], 1.8, 0xffffff, 'strip');
  return s;
}

// ───────────────────────────── floor shadow ─────────────────────────────
/** Light directions on the soft boxes / dome with weights (sum 1), progressively ordered. */
export function lightDirs(n) {
  const out = [];
  const g = 0.6180339887;
  const nKey = Math.round(n * 0.5);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3();
    if (i < n - nKey) { // cosine-weighted dome (ambient studio light), kept above ~40°: lower light throws faint bike outlines metres away
      const u = (i + 0.5) / (n - nKey) * 0.58, r = Math.sqrt(u), ph = i * g * Math.PI * 2;
      v.set(r * Math.cos(ph), Math.sqrt(1 - u), r * Math.sin(ph));
      out.push({ v, w: 0.52 / (n - nKey) });
    } else {            // overhead bank + key
      const k = i - (n - nKey), a = ((k * 0.7548776662) % 1) - 0.5, b = ((k * 0.5698402910) % 1) - 0.5;
      v.set(0.8 + a * 3.8, 7.0, 1.4 + b * 2.6).normalize();
      out.push({ v, w: 0.48 / nKey });
    }
  }
  // interleave (not with the golden ratio: that is the azimuth) so any prefix is a fair estimate
  return out.map((d, i) => ({ d, k: (i * 0.4142135624) % 1 })).sort((a, b) => a.k - b.k).map((o) => o.d);
}

/**
 * Soft shadow of the bike on the floor. Each light direction flattens the bike onto the floor
 * with an oblique orthographic camera (coverage only), and the results are averaged: exact
 * area-light penumbrae, tight and dark at the tyre contact patch, soft under the engine.
 * refine() draws a few directions per call and returns true while more are needed.
 */
export class FloorShadow {
  constructor(renderer, { size = 512, samples = 48 } = {}) {
    this.r = renderer;
    this.size = size;
    this.setSamples(samples);
    const rt = (type) => new THREE.WebGLRenderTarget(size, size, { type, depthBuffer: false });
    this.mask = rt(THREE.UnsignedByteType);
    this.acc = rt(THREE.HalfFloatType);
    this.acc.texture.generateMipmaps = true; this.acc.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.out = rt(THREE.HalfFloatType);
    this.cam = new THREE.Camera();
    this.cam.matrixAutoUpdate = false;
    this.white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
    const quadMat = (frag, uniforms, extra) => new THREE.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; ${frag}`, ...extra,
    });
    this.add = quadMat('uniform sampler2D t; uniform float w; void main(){ gl_FragColor = vec4(texture2D(t, vUv).r * w); }',
      { t: { value: this.mask.texture }, w: { value: 1 } },
      { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    // resolve: normalise by the weight so far, then a blur that is tight where the floor is well
    // occluded (tyre contact) and grows with the distance from the bike's footprint: what falls there
    // comes from high parts, whose real penumbra is as wide as the gap between two light directions
    this.resolve = quadMat(/* glsl */`uniform sampler2D t; uniform float inv; uniform vec2 m2uv; uniform vec2 blur; uniform vec4 foot;
      void main(){
        float s0 = max(textureLod(t, vUv, 1.0).r, textureLod(t, vUv, 3.0).r) * inv;
        vec2 p = (vUv - 0.5) / m2uv;                   // metres from the centre
        float d = length(max(abs(p) - foot.xy, 0.0));  // metres outside the footprint
        float rad = mix(blur.y + foot.z * d, blur.x, smoothstep(0.30, 0.75, s0) * smoothstep(0.45, 0.1, d));
        float lod = max(0.0, log2(rad * m2uv.x * float(textureSize(t, 0).x) * 0.45));
        float s = 0.0, w = 0.0;
        for (int i = 0; i < 32; i++) { float a = float(i) * 2.399963, rr = sqrt((float(i) + 0.5) / 32.0), k = exp(-2.0 * rr * rr);
          s += textureLod(t, vUv + vec2(cos(a), sin(a)) * rr * rad * m2uv, lod).r * k; w += k; }
        gl_FragColor = vec4(s / w * inv); }`, { t: { value: this.acc.texture }, inv: { value: 1 }, m2uv: { value: new THREE.Vector2() }, blur: { value: new THREE.Vector2() }, foot: { value: new THREE.Vector4() } });
    this.quad = new FullScreenQuad(null);
    this.i = 0; this.wsum = 0; this.pending = true;
    this.rect = [0, 0, 1, 1];
  }

  setSamples(n) { if (this.dirs?.length !== n) { this.dirs = lightDirs(n); this.i = 0; this.wsum = 0; this.pending = true; } }
  /** Area on the floor (centre, size) and the half length of the bike's wheel-to-wheel footprint in it. */
  layout(cx, cz, sx, sz, half = sx / 4) { this.rect = [cx, cz, sx, sz]; this.half = half; this.i = 0; this.pending = true; }
  /** The bike changed: start over once the running estimate is good enough to be shown. */
  touch() { this.pending = true; }
  get busy() { return this.pending || this.i < this.dirs.length; }

  _aim(L) {
    const [cx, cz, sx, sz] = this.rect, kx = L.x / L.y, kz = L.z / L.y;
    // P lands on the floor at P − L·(P.y / L.y); u → +x, v → +z; clip y from just below the floor to 3 m
    this.cam.projectionMatrix.set(
      2 / sx, -kx * 2 / sx, 0, -cx * 2 / sx,
      0, -kz * 2 / sz, 2 / sz, -cz * 2 / sz,
      0, 2 / 3.2, 0, -1 + 0.2 / 3.2,
      0, 0, 0, 1);
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
  }

  /** Draw the next `count` directions of `scene` (the caller hides everything but the bike). */
  refine(scene, count) {
    const r = this.r;
    const enough = Math.min(this.dirs.length, 12);
    if (this.pending && (this.i === 0 || this.i >= enough)) { this.pending = false; this.i = 0; this.wsum = 0; }
    const n = Math.min(this.dirs.length, this.i + count);
    if (this.i >= n) return false;
    const st = { t: r.getRenderTarget(), a: r.getClearAlpha(), c: r.getClearColor(new THREE.Color()), o: scene.overrideMaterial, bg: scene.background, env: scene.environment, auto: r.autoClear, sa: r.shadowMap.autoUpdate, sn: r.shadowMap.needsUpdate };
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    r.setClearColor(0x000000, 0);
    r.autoClear = false;
    scene.background = null;
    if (this.i === 0) { r.setRenderTarget(this.acc); r.clear(true, false, false); }
    for (; this.i < n; this.i++) {
      const { v, w } = this.dirs[this.i];
      this._aim(v);
      scene.overrideMaterial = this.white;
      r.setRenderTarget(this.mask); r.clear(true, false, false);
      r.render(scene, this.cam);
      scene.overrideMaterial = null;
      this.add.uniforms.w.value = w;
      this.quad.material = this.add;
      r.setRenderTarget(this.acc); this.quad.render(r);
      this.wsum += w;
    }
    if (this.i >= enough) {
      this.resolve.uniforms.inv.value = 1 / this.wsum;
      this.resolve.uniforms.m2uv.value.set(1 / this.rect[2], 1 / this.rect[3]);
      this.resolve.uniforms.blur.value.set(0.018, this.dirs.length > 24 ? 0.12 : 0.16); // m
      this.resolve.uniforms.foot.value.set(this.half, 0.06, this.dirs.length > 24 ? 0.55 : 0.75, 0);
      this.quad.material = this.resolve;
      r.setRenderTarget(this.out); this.quad.render(r);
    }
    scene.overrideMaterial = st.o; scene.background = st.bg;
    r.autoClear = st.auto; r.shadowMap.autoUpdate = st.sa; r.shadowMap.needsUpdate = st.sn;
    r.setRenderTarget(st.t); r.setClearColor(st.c, st.a);
    return this.busy;
  }

  dispose() {
    for (const o of [this.mask, this.acc, this.out, this.white, this.add, this.resolve, this.quad]) o.dispose();
  }
}

/** Floor plane that darkens the floor by the resolved area shadow. */
export function makeShadowPlane(tex) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { tArea: { value: tex }, strength: { value: 0.95 }, deepen: { value: 4.4 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tArea; uniform float strength, deepen; varying vec2 vUv;
        void main() {
          // long fade to the edge of the captured area: the last few percent of ambient shadow must not end in a line
          vec2 e = 1.0 - smoothstep(0.35, 1.0, abs(vUv * 2.0 - 1.0));
          float s = clamp(texture2D(tArea, vUv).r * e.x * e.y, 0.0, 1.0);
          // (deepen is lower on the direct low path, which blends in sRGB)
          // deepen towards the contact patch: the floor's own bounce light is blocked there as well
          gl_FragColor = vec4(vec3(0.004), strength * (1.0 - pow(1.0 - s, deepen)));
        }`,
    }),
  );
  m.name = 'contactShadow';
  m.renderOrder = -3;
  m.position.y = 0.0025;
  m.userData.noBounds = true;
  m.userData.noAO = true;
  return m;
}

// ───────────────────────────── floor reflection ─────────────────────────────
// The mirror pass draws only the bike on transparent black and mip-maps the result. A floor
// point's reflected ray is intersected with the bike's slab (a motorcycle is a thin upright
// object), which gives a smooth estimate of the reflected height: sharp at the tyre contact,
// increasingly blurred and faint higher up, like a satin floor. No ghost patches.
export const SoftReflectorShader = {
  name: 'SoftReflectorShader',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    strength: { value: 0.6 }, rough: { value: 0.055 }, texH: { value: 1024 }, tanHalf: { value: 0.287 },
    slab: { value: new THREE.Vector4(-0.3, 1.8, 0.10, 1.2) }, // x0, x1, half width, height
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv; varying vec3 vWorld;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float strength, rough, texH, tanHalf; uniform vec4 slab;
    varying vec4 vUv; varying vec3 vWorld;
    void main() {
      vec3 V = vWorld - cameraPosition;
      float D = length(V);
      vec3 R = normalize(vec3(V.x, -V.y, V.z));
      // entry distance into the upright slab |z| < hw, x0 < x < x1
      vec2 inv = 1.0 / (abs(R.xz) + 1e-3) * (step(0.0, R.xz) * 2.0 - 1.0);
      vec2 a = (vec2(slab.x, -slab.z) - vWorld.xz) * inv, b = (vec2(slab.y, slab.z) - vWorld.xz) * inv;
      vec2 lo = min(a, b);
      // looking along the bike the slab says little about what is hit: assume mid-distance, softer and fainter
      float along = pow(abs(R.x) / max(length(R.xz), 1e-3), 4.0);
      float t = clamp(max(lo.x, lo.y), 0.55 * along, 4.0);
      float h = t * R.y;
      // only the lowest parts show: higher up, a bright rim or fender would float as a loose shape on the floor
      float fade = exp(-h * 4.5) * (1.0 - smoothstep(slab.w * 0.75, slab.w * 1.1, h));
      float cosV = clamp(-normalize(V).y, 0.0, 1.0);
      float fres = pow(1.0 - cosV, 4.0);
      float k = strength * fade * fres * (1.0 - 0.45 * along);
      if (k < 0.003) discard;
      vec2 uv = vUv.xy / vUv.w;
      float blurPx = max(1.0, rough * t / (D + t) / (2.0 * tanHalf) * texH);
      float lod = max(0.0, log2(blurPx) - 0.6);
      vec2 px = vec2(blurPx / texH);
      vec4 c = textureLod(tDiffuse, uv, lod) * 0.28;
      for (int i = 0; i < 6; i++) { float an = float(i) * 1.0472 + 0.3; c += textureLod(tDiffuse, uv + vec2(cos(an), sin(an)) * px * 0.8, lod) * 0.12; }
      gl_FragColor = vec4(c.rgb / max(c.a, 1e-3), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb, c.a * k);
    }`,
};
