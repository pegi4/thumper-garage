// ─────────────────────────────────────────────────────────────────────────────
// Post-processing stack for the studio viewer (quality-scalable).
//
//   RenderPass (MSAA ×4, half-float HDR)
//   → GTAO ambient occlusion (studio only; medium = half res, high = full res)
//   → Bokeh depth of field (photo mode only)
//   → Unreal bloom with a high threshold (only real light sources / hot highlights)
//   → Lens (studio only): natural vignette, faint lateral chromatic aberration, fine
//     luminance-weighted film grain — the small optical imperfections of a real photo
//   → Outline passes (selection / hover — same look as before)
//   → OutputPass (tone mapping + sRGB)
//
//   const fx = new PostFX(renderer, scene, camera, { onMainPass });
//   fx.setSize(w, h, pixelRatio); fx.setQuality('high'); fx.setStudio(true);
//   fx.setOutline('select', objs); fx.setPhoto(true); fx.setLens(false); fx.render();
//
// `onMainPass(bool)` is called around the main beauty render so the viewer can let
// the floor mirror render only then (not during the AO / outline / DOF sub-passes).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/**
 * Lens / sensor imperfections, applied in linear HDR before tone mapping:
 * cos⁴-like vignette, radial lateral chromatic aberration (grows with r²) and a fine,
 * static, luminance-weighted grain (static so idle frames stay identical and the
 * on-demand renderer can stop).
 */
export const LensShader = {
  name: 'ThumperLensShader',
  uniforms: {
    tDiffuse: { value: null },
    aspect: { value: 1 },
    vignette: { value: 0.35 },
    ca: { value: 0.0003 },
    grain: { value: 0.010 },
    resolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float aspect, vignette, ca, grain;
    uniform vec2 resolution;
    varying vec2 vUv;
    float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      vec2 d = vUv - 0.5;
      vec2 da = d * vec2(aspect, 1.0);
      float r2 = dot(da, da);                 // 0 at centre, ~0.45 in the corners at 16:9
      vec2 off = d * ca * (0.4 + r2 * 2.2);
      vec4 c = texture2D(tDiffuse, vUv);
      c.r = texture2D(tDiffuse, vUv - off).r;
      c.b = texture2D(tDiffuse, vUv + off).b;
      // natural (cos^4-ish) light fall-off towards the corners
      float v = 1.0 / pow(1.0 + r2 * 1.6, 2.0);
      c.rgb *= mix(1.0, v, vignette);
      // film grain: two octaves of per-pixel noise, stronger in the mid-tones, none in clipped highlights
      vec2 px = vUv * resolution;
      float n = hash12(px) * 0.65 + hash12(floor(px * 0.5) + 17.0) * 0.35 - 0.5;
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      float w = smoothstep(0.0, 0.08, l) * (1.0 - smoothstep(0.8, 3.0, l));
      c.rgb *= 1.0 + n * grain * 2.0 * w;
      gl_FragColor = vec4(c.rgb, 1.0);
    }`,
};

export const QUALITY_LEVELS = ['low', 'medium', 'high'];

const PRESETS = {
  // aoScale: AO buffer resolution in CSS pixels × this (capped by the device pixel ratio)
  low: { msaa: 0, ao: false, aoScale: 0, bloom: false, lens: false },
  medium: { msaa: 4, ao: true, aoScale: 0.6, bloom: false, lens: true },
  high: { msaa: 4, ao: true, aoScale: 1.25, bloom: true, lens: true },
};

export class PostFX {
  constructor(renderer, scene, camera, { onMainPass = () => {}, quality = 'high' } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.onMainPass = onMainPass;
    this.quality = PRESETS[quality] ? quality : 'high';
    this.studio = true;
    this.photo = false;
    this.lensOn = true;
    this.focusDistance = 3;
    this._outline = { hover: [], select: [] };
    this._size = { w: 1, h: 1, pr: 1 };
    this.composer = null;
    this._aoClip = null;
  }

  get preset() { return PRESETS[this.quality]; }

  /** Whether the composer path is needed this frame (otherwise render straight to the canvas). */
  get active() {
    const p = this.preset;
    const outlines = this._outline.hover.length || this._outline.select.length;
    if (outlines) return true;
    if (!this.studio) return false; // ride mode: direct render, its look belongs to the world
    return p.msaa > 0 || p.ao || p.bloom || this.photo;
  }

  setQuality(q) {
    if (!PRESETS[q] || q === this.quality) return;
    this.quality = q;
    if (this.composer) { this._dispose(); }
  }

  setStudio(on) {
    if (this.studio && !on) this._freeTargets();
    this.studio = !!on;
  }
  setPhoto(on) { this.photo = !!on; }
  /** Vignette / chromatic aberration / grain (studio only; medium & high). */
  setLens(on) { this.lensOn = !!on; }
  setFocus(dist) { this.focusDistance = dist; }
  setAOClipBox(box) { this._aoClip = box ? box.clone() : null; if (this.ao) this.ao.setSceneClipBox(this._aoClip); }

  setOutline(kind, objects) {
    this._outline[kind] = objects ? objects.filter(Boolean) : [];
    if (this.composer) this._syncOutlines();
  }

  setSize(w, h, pr) {
    this._size = { w, h, pr };
    if (!this.composer) return;
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    if (this.ao) { const k = this._aoK(); this.ao.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); }
    if (this.lens) this._sizeLens();
  }

  _sizeLens() {
    const { w, h, pr } = this._size;
    this.lens.uniforms.resolution.value.set(w * pr, h * pr);
    this.lens.uniforms.aspect.value = w / Math.max(1, h);
  }

  _aoK() { return Math.min(this._size.pr, this.preset.aoScale); }

  _syncOutlines() {
    const sel = this._selectPass, hov = this._hoverPass;
    sel.selectedObjects = this._outline.select; sel.enabled = sel.selectedObjects.length > 0;
    hov.selectedObjects = this._outline.hover; hov.enabled = hov.selectedObjects.length > 0;
  }

  _build() {
    const r = this.renderer;
    const p = this.preset;
    const { w, h, pr } = this._size;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, w * pr), Math.max(1, h * pr), { type: THREE.HalfFloatType, samples: p.msaa });
    const comp = new EffectComposer(r, rt);
    // Only the scene itself needs multisampling, not the full-screen passes after it. render() starts every
    // frame with the scene in renderTarget2.
    comp.renderTarget1.samples = 0;
    comp.setPixelRatio(pr);
    comp.setSize(w, h);

    const rp = new RenderPass(this.scene, this.camera);
    const origRender = rp.render.bind(rp);
    rp.render = (...a) => { this.onMainPass(true); try { origRender(...a); } finally { this.onMainPass(false); } };
    comp.addPass(rp);

    // ── ambient occlusion ──
    if (p.ao) {
      const k = this._aoK();
      const aw = Math.max(1, Math.round(w * k)), ah = Math.max(1, Math.round(h * k));
      const ao = new GTAOPass(this.scene, this.camera, aw, ah, undefined, {
        radius: 0.16, distanceExponent: 1.6, thickness: 1.2, distanceFallOff: 0.6, scale: 1.15, samples: this.quality === 'high' ? 16 : 10,
      }, { lumaPhi: 2, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: this.quality === 'high' ? 16 : 8 });
      ao.blendIntensity = 0.92;
      // Ghosted / x-ray / transparent overlays and helper planes must not occlude.
      const cache = ao._visibilityCache;
      ao._overrideVisibility = () => {
        this.scene.traverseVisible((o) => {
          if (o.isPoints || o.isLine || o.isLine2 || o.isSprite) { cache.push(o); return; }
          if (!o.isMesh) return;
          const m = o.material;
          const mm = Array.isArray(m) ? m[0] : m;
          if (!mm) return;
          if (o.userData.noAO || (mm.transparent && (mm.opacity < 0.9 || mm.depthWrite === false)) || mm.isShaderMaterial || (mm.transmission ?? 0) > 0.01) cache.push(o);
        });
        for (const o of cache) o.visible = false;
      };
      if (this._aoClip) ao.setSceneClipBox(this._aoClip);
      comp.addPass(ao);
      ao.setSize(aw, ah); // addPass() resized it to the full render size

      this.ao = ao;
    } else this.ao = null;

    // ── depth of field (photo mode) ──
    const bokeh = new BokehPass(this.scene, this.camera, { focus: this.focusDistance, aperture: 0.0022, maxblur: 0.009 });
    bokeh.enabled = false;
    comp.addPass(bokeh);
    this.bokeh = bokeh;

    // ── bloom (lights only) ──
    if (p.bloom) {
      const bloom = new UnrealBloomPass(new THREE.Vector2(w * pr * 0.5, h * pr * 0.5), 0.05, 0.35, 3.0);
      comp.addPass(bloom);
      this.bloom = bloom;
    } else this.bloom = null;

    // ── lens: vignette / lateral CA / grain (before the outlines so selection stays crisp) ──
    if (p.lens) {
      this.lens = new ShaderPass(LensShader);
      comp.addPass(this.lens);
      this._sizeLens();
    } else this.lens = null;

    // ── outlines (unchanged look) ──
    const res = new THREE.Vector2(w, h);
    const sel = new OutlinePass(res, this.scene, this.camera, []);
    sel.visibleEdgeColor.set(0xffb12b);
    sel.hiddenEdgeColor.set(0x6a3d05);
    sel.edgeStrength = 4.5;
    sel.edgeThickness = 1.2;
    sel.edgeGlow = 0.6;
    sel.pulsePeriod = 0;
    const hov = new OutlinePass(res, this.scene, this.camera, []);
    hov.visibleEdgeColor.set(0xd8ecff);
    hov.hiddenEdgeColor.set(0x223040);
    hov.edgeStrength = 3.0;
    hov.edgeThickness = 1.0;
    hov.edgeGlow = 0.0;
    comp.addPass(sel);
    comp.addPass(hov);
    this._selectPass = sel;
    this._hoverPass = hov;
    comp.addPass(new OutputPass());
    this.composer = comp;
    this._syncOutlines();
  }

  render() {
    if (!this.composer) this._build();
    const studio = this.studio;
    if (this.ao) this.ao.enabled = studio;
    if (this.bloom) this.bloom.enabled = studio || this.quality === 'high';
    if (this.lens) this.lens.enabled = studio && this.lensOn;
    const b = this.bokeh;
    b.enabled = this.photo && studio;
    if (b.enabled) {
      b.uniforms.focus.value = this.focusDistance;
      b.uniforms.aspect.value = this.camera.aspect;
    }
    this.composer.writeBuffer = this.composer.renderTarget1;
    this.composer.readBuffer = this.composer.renderTarget2;
    this.composer.render();
  }

  /**
   * The ride draws straight to the canvas: hand back the studio's buffers (about 1 GB on a 1728×1117 Retina
   * screen). Passes and programs stay; three.js allocates each target again when the garage next draws into it.
   */
  _freeTargets() {
    const c = this.composer;
    if (!c) return;
    c.renderTarget1.dispose(); c.renderTarget2.dispose();
    for (const p of c.passes) for (const v of Object.values(p).flat()) if (v?.isRenderTarget) v.dispose();
  }

  _dispose() {
    const c = this.composer;
    if (!c) return;
    for (const p of c.passes) p.dispose?.();
    c.renderTarget1.dispose(); c.renderTarget2.dispose();
    this.composer = null; this.ao = null; this.bloom = null; this.bokeh = null; this.lens = null;
  }

  dispose() { this._dispose(); }
}
