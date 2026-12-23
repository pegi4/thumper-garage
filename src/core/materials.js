// Shared PBR material library. Materials are SHARED between parts — never mutate
// a material from this module for selection/highlight; the viewer uses an outline
// pass / overlay instead. Bike modules may create extra materials with paint()/plastic().
//
// Surface detail ("finishes"): every material can carry a procedural micro-surface —
// fine grain bump, roughness variation, colour mottling, clearcoat orange-peel, heat
// tint, soot — injected into the standard/physical shader with onBeforeCompile and
// sampled TRIPLANAR in object space (metres) from one shared tileable data texture
// (src/core/textures.js). No UVs are needed, so it works on every generated geometry,
// and all detailed materials share ONE extra shader program variant.
//
//   withFinish(material, 'cast', { scale, bump, ... })   attach a finish (idempotent)
//   enhanceMaterials(root)     classify & attach finishes to every bike material that
//                              has none yet (the viewer calls this in setBike)
//   setDetailQuality(level)    'low' disables the micro-detail globally
//   FINISHES                   the finish presets (exported for tuning / debugging)
//   thinGlass(material)        turn a transmission material into "thin glass" (see below)
import * as THREE from 'three';
import { detailTexture } from './textures.js';

const cache = new Map();
function memo(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

// ───────────────────────────── finishes ─────────────────────────────
// scale: detail tiles per metre (one tile = 512 px of the atlas)
// hw: height weights for the atlas channels (R fine grain, G mottle, B brushed, A pebble)
// bump: height amplitude in metres for the base normal; peel: same for the clearcoat normal
// rw/ra: roughness variation channel weights / relative amplitude
// ca: colour mottling amplitude; heat: heat-tint amount (headers); stitch: seat welt seam + stitches
export const FINISHES = {
  none: null,
  chrome:      { scale: 2.0, hw: [0, 0, 0, 0],      bump: 0,        rw: [0, 1, 0, 0],      ra: 0.55, ca: 0.0 },
  polished:    { scale: 3.0, hw: [0, 0, 1, 0],      bump: 0.000006, rw: [0, 0.1, 0.9, 0],  ra: 0.20, ca: 0.01 },
  brushed:     { scale: 3.5, hw: [0, 0, 1, 0],      bump: 0.000008, rw: [0, 0.2, 0.8, 0],  ra: 0.22, ca: 0.015 },
  cast:        { scale: 10, hw: [0.9, 0, 0, 0.1], bump: 0.000045, rw: [0.35, 0.65, 0, 0], ra: 0.13, ca: 0.02, edge: 1, metal: 0.75, rmax: 0.42 },
  castDark:    { scale: 10, hw: [0.9, 0, 0, 0.1], bump: 0.00004, rw: [0.35, 0.65, 0, 0], ra: 0.20, ca: 0.03, edge: 0.6, lift: 0.008 },
  iron:        { scale: 4.0, hw: [1, 0, 0, 0],      bump: 0.00009,  rw: [0.3, 0.7, 0, 0],  ra: 0.25, ca: 0.08 },
  anodised:    { scale: 4.0, hw: [0.8, 0, 0.2, 0],  bump: 0.000010, rw: [0.15, 0.8, 0.05, 0], ra: 0.18, ca: 0.02 },
  // spoked-wheel rims: extruded + anodised/polished alloy — satin with fine grain, no long streaks
  rim:         { scale: 7.0, hw: [0.75, 0, 0, 0.25], bump: 0.000008, rw: [0.25, 0.75, 0, 0], ra: 0.16, ca: 0.015 },
  // sprayed coats are even: only fine grain. The mottle channel (3 cm cells) reads as dirt on a silver tank
  powder:      { scale: 9.0, hw: [0.2, 0, 0, 0.8],  bump: 0.000014, peel: 0.000022, rw: [1, 0, 0, 0], ra: 0.10, ca: 0 },
  paint:       { scale: 11,  hw: [0.1, 0, 0, 0.9],  bump: 0.000002, peel: 0.000011, rw: [1, 0, 0, 0], ra: 0.08, ca: 0 },
  plasticGloss:{ scale: 12,  hw: [0.2, 0, 0, 0.8],  bump: 0.000010, rw: [0, 1, 0, 0],      ra: 0.12, ca: 0.008, lift: 0.008 },
  plasticMatte:{ scale: 10,  hw: [0.45, 0, 0, 0.55], bump: 0.000045, rw: [0.3, 0.7, 0, 0], ra: 0.12, ca: 0.012, lift: 0.011 },
  rubber:      { scale: 8.0, hw: [0.8, 0, 0, 0.2],  bump: 0.00006,  rw: [0.2, 0.8, 0, 0],  ra: 0.10, ca: 0.06, lift: 0.012 },
  tyre:        { scale: 6.0, hw: [0.7, 0, 0, 0.3],  bump: 0.00008,  rw: [0.1, 0.9, 0, 0],  ra: 0.14, ca: 0.08, lift: 0.010, tyre: 1 },
  vinyl:       { scale: 14,  hw: [0.15, 0, 0, 0.85], bump: 0.00024, rw: [0.1, 0.3, 0, 0.6], ra: 0.22, ca: 0.012, stitch: 1, lift: 0.011, rmax: 0.54 },
  heat:        { scale: 2.5, hw: [0, 0, 1, 0],      bump: 0.000008, rw: [0, 0.8, 0.2, 0],  ra: 0.25, ca: 0.0, heat: 1 },
  // headers that a bike already tinted with its own base colour (e.g. bronze): lighter oxide mottling on top
  heatLight:   { scale: 3.0, hw: [0.3, 0, 0.7, 0],  bump: 0.000008, rw: [0.1, 0.8, 0.1, 0], ra: 0.25, ca: 0.05, heat: 0.4 },
  sooty:       { scale: 6.0, hw: [1, 0, 0, 0],      bump: 0.00004,  rw: [0.2, 0.8, 0, 0],  ra: 0.2,  ca: 0.12, lift: 0.015 },
  foam:        { scale: 14,  hw: [0.7, 0, 0, 0.3],  bump: 0.0002,   rw: [1, 0, 0, 0],      ra: 0.05, ca: 0.12 },
  fibre:       { scale: 10,  hw: [1, 0, 0, 0],      bump: 0.00004,  rw: [0.5, 0.5, 0, 0],  ra: 0.08, ca: 0.08 },
};

// Global switch (quality 'low' turns the whole micro-detail path off — uniform branch).
const TD_ON = { value: 1 };
const TD_MAP = { value: null };
export function setDetailQuality(level) {
  TD_ON.value = level === 'low' ? 0 : 1;
  // Low skips this shader branch entirely. Share the uniform so changing
  // quality later also supplies the map to previously compiled materials.
  if (TD_ON.value) TD_MAP.value ??= detailTexture();
}

// Studio lighting (garage only; ride mode clears it), injected into every bike material at every
// quality level. No textures or passes, a few dozen ALU:
//  · the soft boxes live in the environment map, so the directional lights only supply diffuse shape
//    and shadow. Their punctual highlights would be tiny blown-out dots on chrome and clearcoat,
//    the source of the old star-shaped bloom.
//  · near-field soft boxes: the environment lookup is offset by the surface position (panels little
//    more than a metre away), so flat covers and frame plates get the gradient a real studio gives them.
//    Mostly along the bike: with a strong vertical offset low rims see only the dark floor, and handlebars only the overhead bank.
//    Satin alloy between crankcase and tank gets an extra vertical ramp, so its flat covers run from dark to light.
//  · the bike blocks its own light: rays going down meet the shadowed floor, rays going up from
//    below the tank and seat meet their underside.
const STUDIO = {
  tdStudio: { value: 1 },
  tdCentre: { value: new THREE.Vector4(0.7, 0.55, 0, 1.2) },     // xyz: bike centre, w: soft-box distance (m)
  tdBody: { value: new THREE.Vector4(0, 1.4, 0.75, 0.17) },      // x0, x1, underside height, half width of tank + seat
};
/** on: garage lighting active. body: {x0, x1, y, w, cx} of the assembled bike in metres, or null while exploded. */
export function setStudioLight(on, body) {
  STUDIO.tdStudio.value = on ? 1 : 0;
  if (body === undefined) return;
  if (body) { STUDIO.tdBody.value.set(body.x0, body.x1, body.y, body.w); STUDIO.tdCentre.value.x = body.cx; }
  else STUDIO.tdBody.value.w = 0;
}
const STUDIO_PARS = /* glsl */`
uniform float tdStudio;
uniform vec4 tdCentre;
uniform vec4 tdBody;
vec3 tdWorld() { return cameraPosition - vViewPosition * mat3(viewMatrix); }
// lobe: roughness of the reflection looked up (0 for the diffuse light). The material's own even roughness and
// metalness decide whether it is satin alloy (paint would lose saturation; the detail texture would shift the picture in patches).
vec3 tdNear(vec3 d, float lobe) {
  if (tdStudio < 0.5) return d;
  vec3 o = tdWorld() - tdCentre.xyz;
  o.y = 0.25 * o.y + 0.9 * smoothstep(0.35, 0.6, metalness) * smoothstep(0.18, 0.34, roughness) * smoothstep(0.10, 0.16, lobe) * smoothstep(-0.12, 0.27, o.y);
  return normalize(d * tdCentre.w + o);
}
float tdBlock(vec3 d, float soft) {
  if (tdStudio < 0.5 || tdBody.w <= 0.0) return 1.0;
  vec3 p = tdWorld();
  float o = 1.0;
  float down = smoothstep(0.05, -0.4 - 0.4 * soft, d.y);
  float t = p.y / max(-d.y, 0.12);
  vec2 q = p.xz + d.xz * t;
  float inX = smoothstep(tdBody.x - 0.75, tdBody.x - 0.2, q.x) * smoothstep(tdBody.y + 0.75, tdBody.y + 0.2, q.x);
  o -= 0.86 * min(1.0, tdBody.w * 6.25) * down * inX * exp(-q.y * q.y / (0.075 + 0.12 * soft));
  float under = tdBody.z - p.y;
  if (under > 0.0) {
    float up = smoothstep(0.05, 0.45 + 0.3 * soft, d.y);
    t = under / max(d.y, 0.12);
    q = p.xz + d.xz * t;
    inX = smoothstep(tdBody.x - 0.10, tdBody.x + 0.10, q.x) * smoothstep(tdBody.y + 0.10, tdBody.y - 0.10, q.x);
    o *= 1.0 - 0.85 * up * inX * smoothstep(0.0, 0.10, under) * exp(-q.y * q.y / (tdBody.w * tdBody.w * (1.0 + soft)));
  }
  return max(o, 0.0);
}`;
const STUDIO_ENV = () => THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('envMapRotation * worldNormal', 'envMapRotation * tdNear(worldNormal, 0.0)')
  .replace('return PI * envMapColor.rgb * envMapIntensity;', 'return PI * envMapColor.rgb * envMapIntensity * tdBlock(worldNormal, 1.0);')
  .replace('envMapRotation * reflectVec', 'envMapRotation * tdNear(reflectVec, roughness)')
  .replace('return envMapColor.rgb * envMapIntensity;', 'return envMapColor.rgb * envMapIntensity * tdBlock(reflectVec, roughness);');
const STUDIO_DIRECT = /* glsl */`#include <lights_fragment_begin>
if (tdStudio > 0.5) {
  reflectedLight.directSpecular *= smoothstep(0.25, 0.75, material.roughness);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect *= 0.0;
  #endif
}`;
function studioInject(shader) {
  Object.assign(shader.uniforms, STUDIO);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <envmap_physical_pars_fragment>', () => `${STUDIO_PARS}\n${STUDIO_ENV()}`)
    .replace('#include <lights_fragment_begin>', STUDIO_DIRECT);
}
const noHook = (mat) => mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;

const TD_VERT_PARS = /* glsl */`
varying vec3 vTdPos;
varying vec3 vTdNrm;`;
const TD_VERT = /* glsl */`
vTdPos = transformed * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
vTdNrm = objectNormal;`;

const TD_FRAG_PARS = /* glsl */`
varying vec3 vTdPos;
varying vec3 vTdNrm;
uniform sampler2D tdMap;
uniform float tdOn;
uniform float tdScale;
uniform vec4 tdHeightW;
uniform float tdBump;
uniform float tdPeel;
uniform vec4 tdRoughW;
uniform float tdRoughAmp;
uniform float tdColorAmp;
uniform float tdHeat;
uniform float tdEdge;       // machined / handled edges: convex bevels are smoother and brighter
uniform float tdMetal;      // bare alloy is all metal: pulls half-metal values up, so it reflects instead of looking like grey plastic
uniform float tdRmax;       // upper roughness limit (seat vinyl keeps a satin sheen)
uniform float tdTyre;       // 1: tyre, dusty matt tread against a satin sidewall (axle along object z)
uniform float tdLift;       // lowest physical diffuse reflectance (black rubber / plastic is ~2 %, never 0.7 %)
uniform vec4 tdSootPlane;   // xyz: object-space direction of the outlet, w: projection of the outlet end
uniform vec2 tdSoot;        // x: amount, y: length (m)
uniform float tdStitch;     // seat stitching along the side shoulders (vinyl)
vec4 tdTri(vec3 p, vec3 w) {
  return texture2D(tdMap, p.zy + vec2(0.37, 0.11)) * w.x
       + texture2D(tdMap, p.xz + vec2(0.71, 0.53)) * w.y
       + texture2D(tdMap, p.xy) * w.z;
}
// Unnormalised surface-gradient bump (Mikkelsen): dh is a height difference in metres
// across one pixel, so the bump strength is physically scaled and view-independent.
vec3 tdPerturb(vec3 surfPos, vec3 n, vec2 dh, float fd) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * fd;
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * n - g);
}
vec3 tdHeatTint(float t) {
  // straw → bronze → purple → blue → grey-blue (oxide colours of hot stainless)
  vec3 c = mix(vec3(1.0, 0.93, 0.72), vec3(0.86, 0.58, 0.30), smoothstep(0.15, 0.4, t));
  c = mix(c, vec3(0.50, 0.30, 0.52), smoothstep(0.38, 0.58, t));
  c = mix(c, vec3(0.30, 0.42, 0.78), smoothstep(0.55, 0.75, t));
  c = mix(c, vec3(0.62, 0.66, 0.72), smoothstep(0.78, 0.95, t));
  return c;
}
vec4 tdS = vec4(0.5);
vec3 tdW = vec3(0.333);
vec3 tdP = vec3(0.0);
float tdE = 0.0;
float tdSide = 0.0;
float tdSootK = 0.0;
float tdSeamH = 0.0;`;

// Injected at <color_fragment>: sample once, colour mottling / heat tint / soot.
const TD_COLOR = /* glsl */`
if (tdLift > 0.0) {
  float tdL = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
  diffuseColor.rgb += sqrt(tdL * tdL + tdLift * tdLift) - tdL;
}
// aluminium reflects far more than the grey paint values used for castings: brighter highlights, same darks around it
if (tdStudio > 0.5) diffuseColor.rgb *= 1.0 + 0.45 * tdMetal;
if (tdTyre > 0.0) {
  tdSide = smoothstep(0.55, 0.9, abs(normalize(vTdNrm).z));
  diffuseColor.rgb *= mix(1.35, 0.8, tdSide);
}
if (tdOn > 0.5) {
  if (tdEdge > 0.0) {
    vec3 dpx = dFdx(vTdPos), dpy = dFdy(vTdPos);
    float curv = dot(dFdx(vTdNrm), dpx) / max(dot(dpx, dpx), 1e-12) + dot(dFdy(vTdNrm), dpy) / max(dot(dpy, dpy), 1e-12);
    tdE = tdEdge * smoothstep(120.0, 450.0, curv);
    diffuseColor.rgb *= 1.0 + 0.18 * tdE;
  }
  tdW = pow(abs(normalize(vTdNrm)), vec3(4.0));
  tdW /= max(1e-4, tdW.x + tdW.y + tdW.z);
  tdP = vTdPos * tdScale;
  tdS = tdTri(tdP, tdW);
  diffuseColor.rgb *= 1.0 + tdColorAmp * (tdS.g * 2.0 - 1.0) + tdColorAmp * 0.5 * (tdS.r - 0.5);
  if (tdHeat > 0.0) {
    float ht = clamp(tdS.g * 1.25 - 0.1 + (tdS.b - 0.5) * 0.15, 0.0, 1.0);
    diffuseColor.rgb *= mix(vec3(1.0), tdHeatTint(ht), tdHeat);
  }
  if (tdStitch > 0.0) {
    // welt seam where the seat top rolls over into the side panel (object-space normal
    // ~50° from vertical, facing sideways), with a row of stitches just above it
    vec3 nO = normalize(vTdNrm);
    float side = smoothstep(0.3, 0.55, abs(nO.z)) * (1.0 - smoothstep(0.5, 0.8, abs(nO.x)));
    float band = abs(nO.y - 0.64);
    float groove = (1.0 - smoothstep(0.0, 0.05, band)) * side;
    float sb = nO.y - 0.64 - 0.085; // stitch row offset towards the top
    float dash = smoothstep(0.25, 0.4, fract(vTdPos.x / 0.0075)) * (1.0 - smoothstep(0.75, 0.9, fract(vTdPos.x / 0.0075)));
    float stitch = (1.0 - smoothstep(0.012, 0.022, abs(sb))) * side * dash;
    tdSeamH = tdStitch * (-groove * 0.0012 + stitch * 0.00035);
    diffuseColor.rgb *= 1.0 - 0.35 * groove * tdStitch;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + 0.02, stitch * tdStitch * 0.6);
  }
  if (tdSoot.x > 0.0) {
    float d = dot(vTdPos, tdSootPlane.xyz) - tdSootPlane.w;
    tdSootK = tdSoot.x * smoothstep(-tdSoot.y, 0.0, d) * (0.75 + 0.5 * tdS.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.016, 0.014), clamp(tdSootK, 0.0, 1.0));
  }
}`;

const TD_ROUGH = /* glsl */`
roughnessFactor = min(roughnessFactor, tdRmax);
if (tdTyre > 0.0) roughnessFactor *= mix(1.05, 0.80, tdSide);
if (tdOn > 0.5) {
  roughnessFactor = clamp(roughnessFactor * (1.0 + tdRoughAmp * (dot(tdS, tdRoughW) * 2.0 - 1.0)), 0.025, 1.0);
  roughnessFactor *= 1.0 - 0.45 * tdE;
  roughnessFactor = mix(roughnessFactor, 0.9, clamp(tdSootK, 0.0, 1.0));
}`;
const TD_METAL = /* glsl */`
metalnessFactor = mix(metalnessFactor, 1.0, tdMetal);
if (tdOn > 0.5) metalnessFactor *= 1.0 - 0.8 * clamp(tdSootK, 0.0, 1.0);`;

// Injected after <normal_fragment_maps>: three-tap height bump.
const TD_NORMAL = /* glsl */`
vec2 tdDh = vec2(0.0);
if (tdOn > 0.5 && (tdBump > 0.0 || tdPeel > 0.0)) {
  float h0 = dot(tdS, tdHeightW);
  float hx = dot(tdTri(tdP + dFdx(tdP), tdW), tdHeightW);
  float hy = dot(tdTri(tdP + dFdy(tdP), tdW), tdHeightW);
  tdDh = vec2(hx - h0, hy - h0);
  vec2 seamDh = tdStitch > 0.0 ? vec2(dFdx(tdSeamH), dFdy(tdSeamH)) : vec2(0.0);
  if (tdBump > 0.0) normal = tdPerturb(-vViewPosition, normal, tdDh * tdBump + seamDh, faceDirection);
}`;
const TD_CLEARCOAT = /* glsl */`
#ifdef USE_CLEARCOAT
if (tdOn > 0.5 && tdPeel > 0.0) clearcoatNormal = tdPerturb(-vViewPosition, clearcoatNormal, tdDh * tdPeel, faceDirection);
#endif`;

function tdInject(shader, td) {
  Object.assign(shader.uniforms, td);
  studioInject(shader);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${TD_VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TD_VERT}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${TD_FRAG_PARS}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${TD_COLOR}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${TD_ROUGH}`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${TD_METAL}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${TD_NORMAL}`)
    .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>\n${TD_CLEARCOAT}`);
}

// material → its detail uniforms (kept out of userData so material.clone()/toJSON stay cheap)
const TD = new WeakMap();
const TD_DONE = new WeakSet();
// material → the shader hook its finish installed. Whoever wraps that hook changes the picture in a way the ride batches do
// not know, so rideFinish refuses the material; keepRideFinish vouches for a wrapper that leaves the shading as it was.
const RIDE_HOOK = new WeakMap();
export const keepRideFinish = (mat) => { RIDE_HOOK.set(mat, mat.onBeforeCompile); return mat; };
/** The finish uniforms of a material (or undefined). */
export const finishUniforms = (mat) => TD.get(mat);
/** Shading the ride batches must bake into vertex colours, or null when a material can not be packed (detail on, foreign shader hook). */
export function rideFinish(mat) {
  const td = TD.get(mat);
  if (td) return td.tdOn.value === 0 && RIDE_HOOK.get(mat) === mat.onBeforeCompile ? { lift: td.tdLift.value, tyre: td.tdTyre.value, metal: td.tdMetal.value, rmax: td.tdRmax.value } : null;
  return noHook(mat) || mat.onBeforeCompile === studioInject ? { lift: 0, tyre: 0, metal: 0, rmax: 1 } : null;
}

function makeTdUniforms(f) {
  if (TD_ON.value) TD_MAP.value ??= detailTexture();
  return {
    tdMap: TD_MAP,
    tdOn: TD_ON,
    tdScale: { value: f.scale },
    tdHeightW: { value: new THREE.Vector4(...f.hw) },
    tdBump: { value: f.bump || 0 },
    tdPeel: { value: f.peel || 0 },
    tdRoughW: { value: new THREE.Vector4(...f.rw) },
    tdRoughAmp: { value: f.ra || 0 },
    tdColorAmp: { value: f.ca || 0 },
    tdHeat: { value: f.heat || 0 },
    tdEdge: { value: f.edge || 0 },
    tdTyre: { value: f.tyre || 0 },
    tdMetal: { value: f.metal || 0 },
    tdRmax: { value: f.rmax || 1 },
    tdLift: { value: f.lift || 0 },
    tdSootPlane: { value: new THREE.Vector4(1, 0, 0, 0) },
    tdSoot: { value: new THREE.Vector2(0, 0.05) },
    tdStitch: { value: f.stitch || 0 },
  };
}

/**
 * Attach a procedural finish to a MeshStandard/MeshPhysical material (idempotent: a
 * material keeps its first finish). Returns the material.
 */
export function withFinish(mat, finish, overrides = null) {
  if (!mat || !(mat.isMeshStandardMaterial) || TD_DONE.has(mat)) return mat;
  TD_DONE.add(mat);
  const preset = FINISHES[finish];
  mat.userData.tdFinish = preset ? finish : 'none';
  if (!noHook(mat)) return mat; // someone else's shader hook — leave it
  if (!preset) {
    mat.onBeforeCompile = studioInject;
    mat.customProgramCacheKey = () => 'thumper-studio-v1';
    mat.needsUpdate = true;
    return mat;
  }
  const f = overrides ? { ...preset, ...overrides } : preset;
  const td = makeTdUniforms(f);
  TD.set(mat, td);
  mat.onBeforeCompile = (shader) => tdInject(shader, td);
  keepRideFinish(mat);
  mat.customProgramCacheKey = () => 'thumper-detail-v2';
  mat.needsUpdate = true;
  return mat;
}

/** Add soot near an outlet: dirObj = unit direction (object space) pointing out of the pipe, endProj = dot(outletEnd, dirObj). */
export function setSoot(mat, dirObj, endProj, { amount = 0.85, length = 0.05 } = {}) {
  const td = TD.get(mat);
  if (!td) return false;
  td.tdSootPlane.value.set(dirObj.x, dirObj.y, dirObj.z, endProj);
  td.tdSoot.value.set(amount, length);
  return true;
}

// ───────────────────────────── thin glass ─────────────────────────────
// three.js renders ALL opaque objects a second time into a transmission buffer whenever a
// transmissive material is on screen (and again for the floor mirror). For the thin lenses,
// gauge glasses and screens of a motorcycle that doubles the frame cost for no visible gain,
// so they are rendered as thin glass instead: premultiplied alpha where only the body colour
// is scaled by opacity, while the Fresnel reflection stays at full strength (a plain
// transparent material would dim the reflections too and look like plastic film).
const THIN_GLASS_FRAG = /* glsl */`
#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
// premultiplied: body (diffuse) × alpha, reflections & emission unscaled
gl_FragColor = vec4( outgoingLight - totalDiffuse * ( 1.0 - diffuseColor.a ), diffuseColor.a );`;
/**
 * Convert a transmissive MeshPhysicalMaterial in place into thin glass (idempotent).
 * Opacity follows the old transmission (0.92 → ~0.13); colour tint stays on the glass body.
 */
export function thinGlass(mat) {
  if (!mat?.isMeshPhysicalMaterial || !((mat.transmission ?? 0) > 0.01) || mat.userData.thinGlass) return mat;
  if (!noHook(mat) && mat.onBeforeCompile !== studioInject) return mat;
  const t = mat.transmission;
  mat.userData.thinGlass = { transmission: t, opacity: mat.opacity };
  mat.transmission = 0;
  mat.transparent = true;
  mat.opacity = Math.min(mat.opacity ?? 1, 1 - 0.95 * t); // glass has (almost) no diffuse body: clear 0.92 → 0.13
  mat.depthWrite = false;
  mat.premultipliedAlpha = true;
  mat.onBeforeCompile = (sh) => {
    studioInject(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <opaque_fragment>', THIN_GLASS_FRAG)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  mat.customProgramCacheKey = () => 'thumper-thin-glass-v2';
  mat.needsUpdate = true;
  return mat;
}

const std = (o, finish) => withFinish(new THREE.MeshStandardMaterial(o), finish);
const phys = (o, finish) => withFinish(new THREE.MeshPhysicalMaterial(o), finish);

export const M = {
  // metals
  get chrome() { return memo('chrome', () => std({ color: 0xffffff, metalness: 1, roughness: 0.05 }, 'chrome')); },
  get polishedAlu() { return memo('polishedAlu', () => std({ color: 0xe6e8ea, metalness: 1, roughness: 0.16 }, 'polished')); },
  get aluminum() { return memo('aluminum', () => std({ color: 0xc9ccd0, metalness: 1, roughness: 0.3 }, 'brushed')); },
  get castAlu() { return memo('castAlu', () => std({ color: 0xb5b8ba, metalness: 0.9, roughness: 0.5 }, 'cast')); },
  get blackCastAlu() { return memo('blackCastAlu', () => std({ color: 0x1c1d1f, metalness: 0.6, roughness: 0.55 }, 'castDark')); },
  get anodizedGold() { return memo('anodizedGold', () => std({ color: 0xd4a640, metalness: 1, roughness: 0.3 }, 'anodised')); },
  get anodizedBlack() { return memo('anodizedBlack', () => std({ color: 0x18191b, metalness: 0.8, roughness: 0.35 }, 'anodised')); },
  get steel() { return memo('steel', () => std({ color: 0xa9adb2, metalness: 1, roughness: 0.36 }, 'brushed')); },
  get darkSteel() { return memo('darkSteel', () => std({ color: 0x4a4d52, metalness: 1, roughness: 0.45 }, 'cast')); },
  get blackSteel() { return memo('blackSteel', () => std({ color: 0x141516, metalness: 0.7, roughness: 0.5 }, 'powder')); },
  get zincBolt() { return memo('zincBolt', () => std({ color: 0xd8d6c8, metalness: 1, roughness: 0.3 }, 'anodised')); },
  get stainless() { return memo('stainless', () => std({ color: 0xc8c9cb, metalness: 1, roughness: 0.2 }, 'polished')); },
  get heatBlued() { return memo('heatBlued', () => std({ color: 0xb8aa98, metalness: 1, roughness: 0.3 }, 'heat')); },
  get exhaustBlack() { return memo('exhaustBlack', () => std({ color: 0x202020, metalness: 0.5, roughness: 0.7 }, 'sooty')); },
  get castIron() { return memo('castIron', () => std({ color: 0x55585c, metalness: 0.9, roughness: 0.7 }, 'iron')); },
  get brass() { return memo('brass', () => std({ color: 0xc8a050, metalness: 1, roughness: 0.3 }, 'polished')); },
  get copper() { return memo('copper', () => std({ color: 0xc4703c, metalness: 1, roughness: 0.3 }, 'polished')); },
  get chain() { return memo('chain', () => std({ color: 0x5b5e63, metalness: 1, roughness: 0.45 }, 'iron')); },
  get discSteel() { return memo('discSteel', () => std({ color: 0xb9bcc0, metalness: 1, roughness: 0.28 }, 'brushed')); },
  get forkTube() { return memo('forkTube', () => std({ color: 0xf2f2f2, metalness: 1, roughness: 0.04 }, 'chrome')); },
  get goldForkTube() { return memo('goldForkTube', () => std({ color: 0xd9b45a, metalness: 1, roughness: 0.12 }, 'chrome')); },
  // non-metals
  get rubber() { return memo('rubber', () => std({ color: 0x121212, metalness: 0, roughness: 0.86 }, 'rubber')); },
  get tire() { return memo('tire', () => std({ color: 0x161616, metalness: 0, roughness: 0.9 }, 'tyre')); },
  get blackPlastic() { return memo('blackPlastic', () => std({ color: 0x151515, metalness: 0, roughness: 0.58 }, 'plasticMatte')); },
  get greyPlastic() { return memo('greyPlastic', () => std({ color: 0x55585b, metalness: 0, roughness: 0.6 }, 'plasticMatte')); },
  get seatVinyl() { return memo('seatVinyl', () => std({ color: 0x101010, metalness: 0, roughness: 0.7 }, 'vinyl')); },
  get gasket() { return memo('gasket', () => std({ color: 0x3a3632, metalness: 0, roughness: 0.9 }, 'fibre')); },
  get airFilterFoam() { return memo('airFilterFoam', () => std({ color: 0xd9b23a, metalness: 0, roughness: 1 }, 'foam')); },
  get wire() { return memo('wire', () => std({ color: 0x111111, metalness: 0, roughness: 0.5 }, 'plasticGloss')); },
  get wireRed() { return memo('wireRed', () => std({ color: 0xa01010, metalness: 0, roughness: 0.5 }, 'plasticGloss')); },
  get coolant() { return memo('coolant', () => std({ color: 0x2bd06b, metalness: 0, roughness: 0.2, transparent: true, opacity: 0.7 })); },
  get radiatorCore() { return memo('radiatorCore', () => std({ color: 0x2b2c2e, metalness: 0.8, roughness: 0.6 }, 'castDark')); },
  get glass() { return memo('glass', () => phys({ color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 0.95, thickness: 0.004, ior: 1.5, transparent: true })); },
  get lensClear() { return memo('lensClear', () => phys({ color: 0xf4f6ff, metalness: 0, roughness: 0.04, transmission: 0.92, thickness: 0.006, ior: 1.49, specularIntensity: 1, transparent: true })); },
  get lensRed() { return memo('lensRed', () => phys({ color: 0xc00000, metalness: 0, roughness: 0.08, transmission: 0.6, thickness: 0.006, ior: 1.49, transparent: true, emissive: 0x300000, attenuationColor: 0xff2010, attenuationDistance: 0.01 })); },
  get lensAmber() { return memo('lensAmber', () => phys({ color: 0xff8a00, metalness: 0, roughness: 0.08, transmission: 0.6, thickness: 0.006, ior: 1.49, transparent: true, emissive: 0x301500, attenuationColor: 0xff9010, attenuationDistance: 0.01 })); },
  get reflector() { return memo('reflector', () => std({ color: 0xffffff, metalness: 1, roughness: 0.03 }, 'chrome')); },
  get bulbGlow() { return memo('bulbGlow', () => std({ color: 0xfff6e0, emissive: 0xfff2d0, emissiveIntensity: 2 })); },
  get gaugeFace() { return memo('gaugeFace', () => std({ color: 0x0b0b0b, metalness: 0, roughness: 0.4 })); },
  get oil() { return memo('oil', () => std({ color: 0x6a4a10, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.8 })); },
  get frictionPlate() { return memo('frictionPlate', () => std({ color: 0x6b5a45, metalness: 0.1, roughness: 0.95 }, 'fibre')); },
  get magnet() { return memo('magnet', () => std({ color: 0x404448, metalness: 0.6, roughness: 0.5 }, 'castDark')); },
  get copperWinding() { return memo('copperWinding', () => std({ color: 0xb8662a, metalness: 1, roughness: 0.35 }, 'polished')); },
  get sparkPlugCeramic() { return memo('sparkPlugCeramic', () => std({ color: 0xf2f0ea, metalness: 0, roughness: 0.3 }, 'plasticGloss')); },
};

/** Glossy automotive paint (clearcoat with orange peel). Cached per colour. */
export function paint(color, { metallic = false, roughness = 0.35 } = {}) {
  const c = new THREE.Color(color).getHex();
  return memo(`paint:${c}:${metallic}:${roughness}`, () =>
    phys({ color: c, metalness: metallic ? 0.6 : 0.05, roughness, clearcoat: 1, clearcoatRoughness: 0.06 }, 'paint'));
}

/** Moulded plastic (fenders, side panels, shrouds — mostly un-painted PP/PE on dirt bikes). */
export function plastic(color, { roughness = 0.45, gloss = false } = {}) {
  const c = new THREE.Color(color).getHex();
  return memo(`plastic:${c}:${roughness}:${gloss}`, () =>
    gloss ? phys({ color: c, metalness: 0, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }, 'plasticGloss')
          : std({ color: c, metalness: 0, roughness }, 'plasticMatte'));
}

/** Powder-coated / painted metal (frames, swingarms, wheels hubs). */
export function powder(color, { roughness = 0.4 } = {}) {
  const c = new THREE.Color(color).getHex();
  // silver frame and wheel coats are metal-flake: grey pigment alone looks like primer
  const { s, l } = new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const flake = s < 0.12 && l > 0.45 && l < 0.88;
  // powder coat is a thick polymer layer: a semi-gloss coat (with orange peel) over the colour
  return memo(`powder:${c}:${roughness}`, () =>
    phys({ color: c, metalness: flake ? 0.85 : 0.3, roughness, clearcoat: 0.35, clearcoatRoughness: Math.min(0.5, 0.12 + roughness * 0.4) }, 'powder'));
}

/** Canvas-texture decal material (text/stripes) for tank & side-panel graphics. */
export function decal(drawFn, { width = 512, height = 256, key = null, transparent = true } = {}) {
  const make = () => {
    const cv = document.createElement('canvas');
    cv.width = width; cv.height = height;
    const ctx = cv.getContext('2d');
    drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: tex, transparent, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: !transparent });
  };
  return key ? memo(`decal:${key}`, make) : make();
}

// ───────────────────────────── auto-classification ─────────────────────────────
const RE_TYRE = /(tyre|tire|knob|tread)/i;
const RE_SEAT = /(seat|saddle|cushion)/i;
const RE_RUBBER = /(grip|boot|gaiter|bellow|hose|dust_?seal|bump_?stop|mount_?rubber|grommet|rubber|footpeg_?rubber|pad)/i;
const RE_EXHAUST_HOT = /(header|exhaust_?pipe|head_?pipe|downpipe)/i;
const RE_OUTLET = /(silencer|muffler|tail_?pipe|spark_?arrester|end_?cap|outlet)/i;
const RE_NOT_OUTLET = /(bracket|mount|clamp|strap|band|shield|guard|bolt|screw|rivet|stay|hanger)/i;
const RE_NOT_HEADER = /(mid|link|connect|silencer|muffler|tail)/i;
const RE_RIM = /(^|[\s_:])rims?($|[\s_:\[])/i;
const RE_ENGINE = /(case|cover|cylinder|head|block|barrel|crank|fin|engine|carb|caliper|hub|clamp|triple|lever|perch)/i;

const _c = new THREE.Color();
function lumOf(mat) {
  if (!mat.color) return 0.5;
  _c.copy(mat.color).convertLinearToSRGB();
  return 0.2126 * _c.r + 0.7152 * _c.g + 0.0722 * _c.b;
}

/** Pick a finish for a material from its PBR parameters and the part it sits on. */
export function classifyMaterial(mat, context = '') {
  if (!mat?.isMeshStandardMaterial) return 'none';
  if (mat.map || mat.normalMap || mat.bumpMap) return 'none';           // decals, dials, GLB textures
  if ((mat.transmission ?? 0) > 0.01 || (mat.transparent && mat.opacity < 0.97)) return 'none';
  if (mat.wireframe) return 'none';
  const em = mat.emissive ? Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) * (mat.emissiveIntensity ?? 1) : 0;
  if (em > 0.25) return 'none';
  const m = mat.metalness ?? 0, r = mat.roughness ?? 0.5;
  const lum = lumOf(mat);
  const cc = mat.clearcoat ?? 0;
  if (m < 0.35 && RE_TYRE.test(context)) return 'tyre';
  if (m < 0.25 && RE_SEAT.test(context)) return 'vinyl';
  if (m < 0.25 && r > 0.55 && lum < 0.25 && RE_RUBBER.test(context)) return 'rubber';
  // thick clear coat = automotive paint; a thin semi-gloss coat = powder coat (frames, black engine cases)
  if (cc >= 0.6 && m < 0.5) return 'paint';
  if (cc > 0.3 && m < 0.5) return 'powder';
  if (m >= 0.75) {
    if (mat.vertexColors && RE_EXHAUST_HOT.test(context)) return 'polished'; // primitives.headerPipe() bakes the heat tint into vertex colours
    // bare / tinted stainless header: judged on the PART id only (the material may be shared with a mid-pipe or silencer)
    const pid = context.split(/\s/, 1)[0];
    if (lum > 0.25 && RE_EXHAUST_HOT.test(pid) && !RE_NOT_OUTLET.test(pid) && !RE_NOT_HEADER.test(pid)) return 'heatLight';
    if (RE_RIM.test(context) && lum > 0.12 && r >= 0.1) return 'rim';
    if (r < 0.1) return 'chrome';
    if (lum < 0.12) return r < 0.4 ? 'anodised' : 'castDark';
    if (r < 0.26) return 'polished';
    if (r < 0.42) return RE_ENGINE.test(context) ? 'cast' : 'brushed';
    return 'cast';
  }
  if (m >= 0.3) return lum < 0.12 ? (r > 0.52 ? 'castDark' : 'powder') : (r > 0.45 && RE_ENGINE.test(context) ? 'cast' : 'powder');
  if (r > 0.85) return lum < 0.2 ? 'rubber' : 'fibre';
  if (r >= 0.5) return 'plasticMatte';
  return 'plasticGloss';
}

// Several bikes build the seat from the same shared plastic as their side panels. The cover gets
// its own vinyl clone (grain, welt seam, satin sheen) in the same colour; panels keep their finish.
const SEAT_COVERS = new WeakMap();
function seatCover(mat) {
  if (!/^plastic/.test(mat?.userData?.tdFinish ?? '') || mat.roughness < 0.45 || mat.map) return mat;
  if (!SEAT_COVERS.has(mat)) {
    const c = mat.clone();
    c.name = `${mat.name || 'plastic'}+vinyl`;
    c.userData.tdFinish = undefined;
    SEAT_COVERS.set(mat, withFinish(c, 'vinyl'));
  }
  return SEAT_COVERS.get(mat);
}

/** Part id, part name and mesh name: what a material is judged by. */
function contextOf(o, root) {
  let ctx = o.name || '';
  for (let p = o; p && p !== root; p = p.parent) {
    if (p.userData?.partId) return `${p.userData.partId} ${p.name || ''} ${ctx}`;
    if (p.name) ctx = `${p.name} ${ctx}`;
  }
  return ctx;
}
const lacksFinish = (mat) => mat && ((mat.transmission ?? 0) > 0.01 || (mat.isMeshStandardMaterial && !TD_DONE.has(mat)));
function finishMesh(o, ctx) {
  for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
    if (mat && (mat.transmission ?? 0) > 0.01) thinGlass(mat);
    if (mat && !TD_DONE.has(mat)) withFinish(mat, mat.userData.tdFinish ?? classifyMaterial(mat, ctx));
  }
}
/**
 * Parts fitted after enhanceMaterials (the custom shop): give the materials that came with them the same finish. Materials
 * that already have one are not touched, so nothing on the bike compiles again.
 * @returns {number} meshes that got a finish
 */
export function enhanceAdded(root) {
  if (!root?.userData.tdEnhanced) return 0; // setBike has yet to do the whole bike
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !(Array.isArray(o.material) ? o.material.some(lacksFinish) : lacksFinish(o.material))) return;
    finishMesh(o, contextOf(o, root)); n++;
  });
  return n;
}

const _v = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _box = new THREE.Box3();

/**
 * Give every MeshStandard/Physical material under `root` a finish (materials that already
 * have one — e.g. everything from M / paint / plastic / powder — are left alone). Also adds
 * carbon fouling at exhaust outlets (per-mesh material clones, so shared materials stay clean).
 * Idempotent; safe to call on every setBike.
 */
export function enhanceMaterials(root, { quality = 'high' } = {}) {
  setDetailQuality(quality);
  if (!root || root.userData.tdEnhanced) return;
  root.userData.tdEnhanced = true;
  root.updateMatrixWorld(true);
  const rootInv = _m4.copy(root.matrixWorld).invert();
  const outlets = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const ctx = contextOf(o, root);
    finishMesh(o, ctx);
    if (o.userData.partId === 'seat' && !Array.isArray(o.material)) o.material = seatCover(o.material);
    if (RE_OUTLET.test(ctx) && !RE_NOT_OUTLET.test(ctx) && !Array.isArray(o.material) && TD.has(o.material) && !o.isInstancedMesh) outlets.push(o);
  });
  // Soot at the tailpipe: per exhaust part, the outlet is its rear-most (−X in bike space)
  // end; meshes reaching that end get a darkened, rougher band fading forwards.
  const parts = new Map();
  for (const o of outlets) {
    const geo = o.geometry;
    if (!geo?.attributes?.position) continue;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bikeFromObj = new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld);
    const bb = geo.boundingBox.clone().applyMatrix4(bikeFromObj);
    if (bb.getSize(_v).length() < 0.02) continue;
    let key = 'exhaust';
    for (let p = o; p && p !== root; p = p.parent) if (p.userData?.partId) { key = p.userData.partId; break; }
    if (!parts.has(key)) parts.set(key, { minX: Infinity, list: [] });
    const e = parts.get(key);
    e.minX = Math.min(e.minX, bb.min.x);
    e.list.push({ o, bb, bikeFromObj });
  }
  for (const { minX, list } of parts.values()) {
    for (const { o, bb, bikeFromObj } of list) {
      if (bb.min.x > minX + 0.03) continue; // this mesh does not reach the outlet
      const objFromBike = bikeFromObj.clone().invert();
      const dir = new THREE.Vector3(-1, 0, 0).transformDirection(objFromBike).normalize();
      const s = new THREE.Vector3().setFromMatrixScale(o.matrixWorld);
      const c = bb.getCenter(new THREE.Vector3());
      const pObj = new THREE.Vector3(minX, c.y, c.z).applyMatrix4(objFromBike).multiply(s);
      const src = o.material;
      const clone = src.clone();
      clone.name = `${src.name || src.type}+soot`;
      withFinish(clone, src.userData.tdFinish);
      setSoot(clone, dir, pObj.dot(dir), { amount: 0.72, length: 0.045 });
      o.material = clone;
    }
  }
}
