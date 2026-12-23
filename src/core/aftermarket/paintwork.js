// ─────────────────────────────────────────────────────────────────────────────
// Custom paintwork: repaints the zones of cfg.custom (src/config/custom.js) on a built BikeModel.
//
// Shared materials are never changed. Every repainted mesh gets its own material (one shader program for all of them),
// which knows the mesh's rest position in bike space, so a stripe runs on across tank, shroud and side panel and stays
// put while the fork steers or the bike explodes. Graphics, flake, candy depth, patina, carbon weave and seat quilting
// are procedural: no textures, except one 256 px canvas for a race number. No extra draw calls or triangles.
// Paint without any of these is a plain finished material, so the ride can pack it with the rest of the distant bike
// (src/sim/ride-prep.js); patterned paint keeps its own shader and its own draw there.
// On the low quality tier the lacquer layer (clearcoat) is left out.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { withFinish, finishUniforms, M } from '../materials.js';
import { ownMeshes } from './meshes.js';
import { GRAPHICS } from '../../config/custom.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ── rest pose ────────────────────────────────────────────────────────────────
/** Matrix of a node in bike space at rest: explode 0, straight steering, no suspension travel. */
export function restMatrix(model, obj) {
  const r = model.rig, chain = [];
  for (let o = obj; o && o !== model.root; o = o.parent) if (!o.userData.stance) chain.push(o);
  const out = new THREE.Matrix4(), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const byObject = model.__byObject ??= new WeakMap();
  for (const o of chain.reverse()) {
    let pos = o.position; q.copy(o.quaternion);
    const id = o.userData.partId;
    if (id) {
      let rec = byObject.get(o);
      if (!rec || model.partById.get(id) !== rec) { rec = model.partById.get(id); if (rec?.object === o) byObject.set(o, rec); }
      if (rec?.object === o && model._finalized) pos = rec.basePos;
    }
    if (o === r.steer && model._steerBaseQ) q.copy(model._steerBaseQ);
    if (o === r.forkSlider && model._forkBase) pos = model._forkBase;
    if (o === r.swingarm && model._swingBaseZ != null) q.setFromEuler(new THREE.Euler(o.rotation.x, o.rotation.y, model._swingBaseZ));
    if (o === r.frontWheel || o === r.rearWheel) q.setFromEuler(new THREE.Euler(o.rotation.x, o.rotation.y, 0));
    out.multiply(m.compose(pos, q, o.scale));
  }
  return out;
}

// ── which material of a part carries the paint ───────────────────────────────
export const area = (mesh) => {
  if (mesh.geometry.userData.area != null) return mesh.geometry.userData.area;
  const p = mesh.geometry.attributes.position, ix = mesh.geometry.index, n = ix ? ix.count : p.count, a = V3(), b = V3(), c = V3();
  let s = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    const g = (k) => (ix ? ix.getX(i + k) : i + k);
    a.fromBufferAttribute(p, g(0)); b.fromBufferAttribute(p, g(1)); c.fromBufferAttribute(p, g(2));
    s += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return (mesh.geometry.userData.area = s);
};
const hsl = {};
const opaque = (m) => m?.isMeshStandardMaterial && !m.map && !(m.transparent && m.opacity < 0.97) && !((m.transmission ?? 0) > 0.01) && !(m.emissive && m.emissive.getHex() && (m.emissiveIntensity ?? 1) > 0.05);
function paintedMaterials(meshes, zone, trim = []) {
  const sum = new Map();
  for (const o of meshes) {
    const m = o.material;
    if (Array.isArray(m) || o.isInstancedMesh || !opaque(m)) continue;
    m.color.getHSL(hsl, THREE.SRGBColorSpace);
    const metal = m.metalness ?? 0, dull = hsl.s < 0.25, own = trim.includes(m.color.getHexString(THREE.SRGBColorSpace)), dark = own || (hsl.l < 0.13 && dull); // `trim`: keeps its colour
    // bare fasteners and brackets are not bodywork; black plastic only counts when nothing coloured is there
    const weight = zone === 'e' || zone === 'f' ? 1 : metal >= 0.8 ? 0.08 : dark ? 0.35 : 1;
    const e = sum.get(m) || { score: 0, colourful: !own && metal < 0.8 && (hsl.s > 0.3 || hsl.l > 0.4) };
    e.score += area(o) * weight; e.dark = own || (hsl.l < 0.18 && dull); /* charcoal carriers too */ sum.set(m, e);
  }
  let main = null, best = 0;
  for (const [m, e] of sum) if (e.score > best) { best = e.score; main = m; }
  // a painted shell in front of a larger black carrier is the shell's colour, not the carrier's
  if (main && sum.get(main).dark && 'tpm'.includes(zone)) {
    const shell = [...sum].filter(([, e]) => e.colourful && e.score > best * 0.5).sort((a, b) => b[1].score - a[1].score)[0];
    if (shell) main = shell[0];
  }
  return { main, second: [...sum].filter(([m, e]) => m !== main && e.colourful).map(([m]) => m) };
}
/** The part's own meshes (runtime parts and children that belong to another part are left out). */
export { ownMeshes };

// ── shader ───────────────────────────────────────────────────────────────────
const VERT_PARS = /* glsl */`
varying vec3 vPwP;
varying vec3 vPwN;
uniform mat4 pwRoot;`;
const VERT = /* glsl */`
vPwP = (pwRoot * vec4(transformed, 1.0)).xyz;
vPwN = mat3(pwRoot) * objectNormal;`;
const FRAG_PARS = /* glsl */`
varying vec3 vPwP;
varying vec3 vPwN;
uniform vec3 pwA;
uniform vec3 pwB;
uniform float pwMode;     // graphic (index in GRAPHICS)
uniform float pwFin;      // finish: 2 metallic, 3 candy, 5 patina, 6 carbon; 11 ribbed, 12 diamond seat
uniform float pwZone;     // 0 tank, 1 panels, 2 mudguards, 3 anything else
uniform vec4 pwBox;       // tank rear x, bottom y, length, height
uniform float pwHalf;     // tank half width
uniform vec4 pwNum;       // race number: x, y, radius, on
uniform sampler2D pwNumMap;
float pwRust = 0.0;
float pwH = 0.0;
float pwHash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pwNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pwHash(i), pwHash(i + vec3(1,0,0)), f.x), mix(pwHash(i + vec3(0,1,0)), pwHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pwHash(i + vec3(0,0,1)), pwHash(i + vec3(1,0,1)), f.x), mix(pwHash(i + vec3(0,1,1)), pwHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// 1 inside (d > 0), antialiased over a pixel
float pwIn(float d) { return clamp(d / max(fwidth(d), 1e-6) + 0.5, 0.0, 1.0); }
float pwBand(float d, float a, float b) { return pwIn(d - a) * pwIn(b - d); }
vec2 pwGraphic(vec3 p, vec3 n) {
  float az = abs(p.z), s = (p.x - pwBox.x) / pwBox.z, v = (p.y - pwBox.y) / pwBox.w, yc = pwBox.y + pwBox.w * 0.5, xc = pwBox.x + pwBox.z * 0.5;
  float side = smoothstep(0.18, 0.3, abs(n.z));
  if (pwMode < 1.5) return vec2(0.0);
  if (pwMode < 2.5) { float w = clamp(pwHalf * 0.3, 0.022, 0.045); return vec2(pwBand(az, w * 0.25, w) * step(-0.35, n.y), 0.0); }        // twin stripes
  if (pwMode < 3.5) {                                                                                                                      // pinstripe
    if (pwZone > 1.5) return vec2(pwBand(az, 0.0295, 0.0325) * step(-0.2, n.y), 0.0);
    float d = p.y - (yc + pwBox.w * (0.08 - 0.22 * (1.0 - s) * (1.0 - s)));
    return vec2(max(pwBand(d, 0.0, 0.0042), pwBand(d, 0.0085, 0.0105)) * side, 0.0);
  }
  if (pwZone > 1.5) return vec2(0.0);
  if (pwMode < 4.5) {                                                                                                                      // two-tone tank
    if (pwZone > 0.5) return vec2(0.0);
    float d = (0.5 - 0.3 * smoothstep(0.75, 0.05, s)) - v;
    return vec2(pwIn(d - 0.02), pwBand(d, -0.035, 0.005));
  }
  if (pwMode < 5.5) {                                                                                                                      // retro bands
    float d = p.y - yc + 0.55 * max(0.0, xc - p.x) - 0.35 * max(0.0, p.x - xc - pwBox.z * 0.18);
    float a = max(pwBand(d, 0.006, 0.026), pwBand(d, -0.046, -0.036)), b = max(pwBand(d, -0.030, 0.000), pwBand(d, 0.032, 0.037));
    return vec2(a, b) * side;
  }
  if (pwMode < 6.5) {                                                                                                                      // speed blocks
    float d = p.y - yc + 0.04, x = p.x + d * 0.45, c = fract(x / 0.062), fw = fwidth(x / 0.062);
    float bl = clamp((abs(c - 0.5) - 0.2) / max(fw, 1e-5) + 0.5, 0.0, 1.0);
    return vec2(max(pwBand(d, -0.024, 0.024) * mix(bl, 0.6, smoothstep(0.3, 0.9, fw)), pwBand(abs(d), 0.030, 0.034)) * side, 0.0);
  }
  if (pwMode < 7.5) {                                                                                                                      // rally slash
    float q = (p.x - xc) * 0.80 - (p.y - yc) * 0.60;
    return vec2(pwBand(q, -0.030, 0.045), max(pwBand(q, 0.055, 0.072), pwBand(q, 0.080, 0.086))) * side;
  }
  if (pwMode < 8.5) {                                                                                                                      // scallops from the nose
    if (pwZone > 0.5) return vec2(0.0);
    float t = abs(fract(v * 2.0 + 0.1) - 0.5) * 2.0, e = 0.30 + 0.62 * (1.0 - pow(t, 0.55));
    float d = s - e;
    return vec2(pwIn(d), pwBand(d, -0.028, -0.010) * side);
  }
  float d = p.y - yc + 0.01, cs = 0.0135;                                                                                                   // chequer
  vec2 k = vec2(p.x, d) / cs; float fw = max(fwidth(k.x), fwidth(k.y));
  float ck = mod(floor(k.x) + floor(k.y), 2.0);
  return vec2(max(pwBand(d, -cs * 2.0, cs * 2.0) * mix(ck, 0.5, smoothstep(0.6, 1.6, fw)), pwBand(abs(d), cs * 2.3, cs * 2.3 + 0.0025)) * side, 0.0);
}`;
const COLOR = /* glsl */`
{
  vec3 n = normalize(vPwN);
  if (pwFin > 5.5 && pwFin < 6.5) {
    vec3 a = abs(n); vec2 u = a.z > max(a.x, a.y) ? vPwP.xy : a.y > a.x ? vPwP.xz : vPwP.zy;
    u /= 0.0034; vec2 c = floor(u); float tw = mod(c.x + c.y, 4.0) < 2.0 ? 1.0 : 0.0; vec2 f = fract(u) - 0.5;
    float sh = tw > 0.5 ? 1.0 - 1.5 * abs(f.x) : 0.45 - 0.5 * abs(f.y);
    diffuseColor.rgb = (vec3(0.012) + diffuseColor.rgb * 0.14) * mix(0.35 + 1.5 * sh, 0.95, smoothstep(0.4, 1.1, max(fwidth(u.x), fwidth(u.y))));
  }
  if (pwMode > 1.5) { vec2 g = pwGraphic(vPwP, n); diffuseColor.rgb = mix(mix(diffuseColor.rgb, pwA, g.x), pwB, g.y); }
  if (pwFin > 1.5 && pwFin < 3.5) {
    float cell = 1500.0, fade = 1.0 - smoothstep(0.5, 1.6, fwidth(vPwP.x * cell) + fwidth(vPwP.y * cell) + fwidth(vPwP.z * cell));
    float fl = pwHash(floor(vPwP * cell));
    diffuseColor.rgb *= 1.0 + fade * (fl - 0.5) * 0.5;
    if (pwFin > 2.5) { float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.rgb *= mix(0.22, 1.2, pow(nv, 0.9)); }
  }
  float pwDisc = 0.0;
  // on the outside only: a panel's inner face, seen through the bike, stays plain
  if (pwNum.w > 0.5) {
    vec2 q = (vPwP.xy - pwNum.xy) / pwNum.z; q.x *= sign(vPwP.z);
    // disc and rim are drawn here: in the small mipmaps of a texture the thin rim falls apart into teeth
    float r = length(q), ink = max(pwBand(r, 0.875, 0.93), texture2D(pwNumMap, q * 0.5 + 0.5).a * step(r, 0.875));
    float on = pwIn(0.96 - r) * step(0.25, n.z * sign(dot(vNormal, vViewPosition)) * sign(vPwP.z));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.905, 0.888, 0.823), vec3(0.006, 0.0065, 0.0075), ink), on);
    pwDisc = on;
  }
  if (pwFin > 4.5 && pwFin < 5.5) {
    vec3 p = vPwP;
    float a = pwNoise(p * 7.0) * 0.5 + pwNoise(p * 19.0) * 0.3 + pwNoise(p * vec3(95.0, 34.0, 95.0)) * 0.2 - 0.12 * pwDisc; // the number went on over the old paint: a few flecks of rust, still easy to read
    float fine = pwNoise(p * 320.0);
    float edge = smoothstep(0.60, 0.66, a + 0.06 * (fine - 0.5));
    float primer = smoothstep(0.555, 0.575, a + 0.03 * (fine - 0.5));
    float grey = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    vec3 faded = mix(diffuseColor.rgb, vec3(grey), 0.22) * (0.80 + 0.35 * pwNoise(p * 26.0));
    vec3 rust = mix(vec3(0.075, 0.024, 0.010), vec3(0.24, 0.085, 0.026), pwNoise(p * 60.0) * 0.7 + fine * 0.3);
    diffuseColor.rgb = mix(mix(faded, vec3(0.20, 0.13, 0.10), primer * 0.8), rust, edge);
    pwRust = max(edge, primer * 0.5);
  }
  if (pwFin > 10.5) {
    float top = smoothstep(0.35, 0.65, n.y);
    if (pwFin < 11.5) { float c = abs(fract(vPwP.x / 0.034) - 0.5) * 2.0; pwH = -0.0042 * pow(c, 5.0) * top; diffuseColor.rgb *= 1.0 - 0.45 * pow(c, 14.0) * top; }
    else {
      vec2 u = vec2(vPwP.x + vPwP.z, vPwP.x - vPwP.z) / 0.058; vec2 c = abs(fract(u) - 0.5) * 2.0; float k = max(c.x, c.y);
      pwH = -0.0040 * pow(k, 7.0) * top; diffuseColor.rgb *= 1.0 - 0.4 * pow(k, 24.0) * top;
      float along = c.x > c.y ? u.y : u.x; float st = pwIn(k - 0.955) * step(0.35, fract(along * 9.0)) * top; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.05, st);
    }
  }
}`;
const ROUGH = /* glsl */`
roughnessFactor = mix(roughnessFactor, 0.92, pwRust);`;
const METAL = /* glsl */`
metalnessFactor *= 1.0 - pwRust;`;
const NORMAL = /* glsl */`
if (pwFin > 10.5) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(pwH) * r1 + dFdy(pwH) * r2));
}`;
const COAT = /* glsl */`
#ifdef USE_CLEARCOAT
  material.clearcoat *= 1.0 - pwRust;
#endif`;

function inject(shader, u) {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGH}`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${METAL}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${COAT}`);
}

// finish index → PBR parameters + the micro-surface preset of core/materials.js
const LOOK = [
  { rough: 0.30, metal: 0.0, coat: 1.0, coatRough: 0.12, td: 'paint' },          // gloss
  { rough: 0.68, metal: 0.05, coat: 0, td: 'powder' },                           // matte
  { rough: 0.34, metal: 0.55, coat: 1.0, coatRough: 0.12, td: 'paint', fin: 2 }, // metallic
  { rough: 0.24, metal: 0.78, coat: 1.0, coatRough: 0.10, td: 'paint', fin: 3 }, // candy
  { rough: 0.06, metal: 1.0, coat: 0, td: 'chrome' },                            // chrome
  { rough: 0.62, metal: 0.05, coat: 0, td: 'powder', fin: 5 },                   // patina
  { rough: 0.36, metal: 0.15, coat: 1.0, coatRough: 0.10, td: 'paint', fin: 6 }, // carbon
  { rough: 0.46, metal: 0.15, coat: 0.25, coatRough: 0.45, td: 'powder' },       // satin
];
const SEAT_LOOK = [
  { rough: 0.58, metal: 0, coat: 0, td: 'vinyl' }, { rough: 0.5, metal: 0, coat: 0, td: 'plasticMatte', fin: 11 },
  { rough: 0.52, metal: 0, coat: 0, td: 'plasticMatte', fin: 12 }, { rough: 0.95, metal: 0, coat: 0, td: 'rubber' },
];
const RIM_LOOK = LOOK.map((l) => ({ ...l, coat: 0, metal: Math.max(l.metal, 0.35), td: l.td === 'chrome' ? 'chrome' : 'rim' }));
const RUBBER = { ...LOOK[1], coat: 0, metal: 0, rough: 0.72, fin: 0, td: 'rubber' };
const lookOf = (zone, f) => zone === 'b' ? RUBBER : (zone === 's' ? SEAT_LOOK : zone === 'w' ? RIM_LOOK : LOOK)[f] || LOOK[0];

export const lowDetail = () => finishUniforms(M.steel)?.tdOn.value === 0;
let blankMap = null;
const blank = () => (blankMap ??= (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })());

/** Which zones a graphic draws on: pwGraphic() returns nothing elsewhere. */
const TANK_ONLY = /^(twotone|scallop)$/, EVERY_PANEL = /^(twin|pinstripe)$/;
const drawsOn = (mode, zone) => mode > 1 && (zone === 't' || (zone === 'p' && !TANK_ONLY.test(GRAPHICS[mode].id)) || (zone === 'm' && EVERY_PANEL.test(GRAPHICS[mode].id)));

/** the look of a stock material, for a stripe or number on factory paint */
const sameLook = (m) => ({ rough: m.roughness, metal: m.metalness, coat: m.clearcoat || 0, coatRough: m.clearcoatRoughness || 0, td: m.userData.tdFinish });

function makeMaterial(zone, spec, u) {
  const L = spec.like ? sameLook(spec.like) : lookOf(zone, spec.f), coat = lowDetail() && !spec.like ? 0 : L.coat;
  const o = { color: new THREE.Color(`#${spec.c}`), metalness: L.metal, roughness: coat ? L.rough : Math.min(L.rough, L.coat ? 0.24 : 1) };
  const m = coat ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: coat, clearcoatRoughness: L.coatRough }) : new THREE.MeshStandardMaterial(o);
  m.name = `custom-${zone}`;
  const extra = L.fin === 5 ? { ca: 0.05 } : null;
  // flake is finer than a pixel beyond arm's length: on phones it is left out, and the paint stays packable
  if (!u.pwMode.value && !u.pwNum.value.w && (!u.pwFin.value || (u.pwFin.value === 2 && lowDetail()))) return withFinish(m, L.td, extra);
  // the finish hangs on a stand-in, so that m never passes for a plain finished material (rideFinish in core/materials.js)
  chain(m, withFinish(new THREE.MeshStandardMaterial(), L.td, extra), (shader) => inject(shader, u), 'tg-paintwork-v1');
  return m;
}
/** m compiles with the hook of `from`, then with `add`. */
function chain(m, from, add, key) {
  m.userData.tdFinish = from.userData.tdFinish;
  m.onBeforeCompile = (shader, r) => { from.onBeforeCompile(shader, r); add(shader); };
  m.customProgramCacheKey = () => key;
}
/** A printed decal with a hole where the number roundel sits on it. */
function cutDecal(m0, u) {
  const m = m0.clone();
  chain(m, m0, (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPwQ;\nuniform mat4 pwRoot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPwQ = (pwRoot * vec4(transformed, 1.0)).xy;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPwQ;\nuniform vec4 pwNum;').replace('#include <color_fragment>', '#include <color_fragment>\nif (distance(vPwQ, pwNum.xy) < pwNum.z * 0.96) discard;');
  }, `tg-decal-cut:${m0.customProgramCacheKey()}`);
  return m;
}
/** Chrome and candy read darker than a flat colour of the same hex: lift the pigment so the swatch matches the bike. */
function pigment(col, hex, finish, zone) {
  col.set(`#${hex}`);
  if (zone === 's') return col;
  if (finish === 4) col.lerp(new THREE.Color(1, 1, 1), 0.55);
  else if (finish === 3 || finish === 2) { col.getHSL(hsl); col.setHSL(hsl.h, Math.min(1, hsl.s * (finish === 3 ? 1.12 : 1)), Math.min(0.85, hsl.l * (finish === 3 ? 1.5 : 1.2) + 0.012)); }
  return col;
}

// ── race number roundel ──────────────────────────────────────────────────────
/** The digits only: the shader draws the disc and its rim. */
function numberTexture(text) {
  if (typeof document === 'undefined') return null;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#121315'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 190; const font = () => { g.font = `800 ${fs}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; };
  font(); while (g.measureText(text).width > N * 0.76 && fs > 40) { fs -= 6; font(); }
  g.fillText(text, N / 2, N * 0.525);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** Best place for the roundel: the tallest flat stretch of a side panel, else the tank. */
function roundelSpot(model, partIds) {
  let best = null;
  for (const id of partIds) {
    const part = model.partById.get(id);
    if (!part || part.configHidden) continue;
    const box = new THREE.Box3(), v = V3(), pts = [];
    for (const o of ownMeshes(part)) {
      if (!opaque(o.material)) continue;
      const m = restMatrix(model, o), p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 900))) { v.fromBufferAttribute(p, i).applyMatrix4(m); if (v.z > 0) { pts.push([v.x, v.y]); box.expandByPoint(v); } }
    }
    if (pts.length < 20 || box.isEmpty()) continue;
    // largest circle whose centre sees outline points in every direction: scan a small grid
    const w = box.max.x - box.min.x, h = box.max.y - box.min.y;
    for (let i = 2; i <= 10; i++) for (let j = 2; j <= 10; j++) {
      const x = box.min.x + w * i / 12, y = box.min.y + h * j / 12, reach = new Array(12).fill(0);
      for (const [px, py] of pts) { const a = Math.floor(((Math.atan2(py - y, px - x) + Math.PI) / (Math.PI * 2)) * 12) % 12, d = Math.hypot(px - x, py - y); if (d > reach[a]) reach[a] = d; }
      const r = Math.min(...reach);
      if (!best || r > best.r) best = { x, y, r };
    }
  }
  return best && best.r > 0.028 ? { ...best, r: Math.min(0.088, best.r * 0.86) } : null;
}

/** Where the race number of a bike goes: side covers first, then the tank, then any panel. */
export function numberSpot(model, zones) {
  if (zones.num) return zones.num;
  const big = (ids, min) => { const r = roundelSpot(model, ids); return r && r.r >= min ? r : null; };
  const panels = idsIn(model, zones.p), covers = panels.filter((id) => !/shroud|cowl|mask|guard|headlight|fairing|rail|trim|pan$/i.test(id)), tank = idsIn(model, zones.t);
  return big(covers, 0.055) || big(tank, 0.05) || big(panels, 0.05) || big(covers, 0) || big(tank, 0);
}

/** Does the roundel land on this mesh? (triangle boxes against the circle, side view) */
function underNumber(model, mesh, spot) {
  const m = restMatrix(model, mesh), g = mesh.geometry, b = new THREE.Box3().copy(g.boundingBox || (g.computeBoundingBox(), g.boundingBox)).applyMatrix4(m), r = spot.r;
  const hit = (x0, x1, y0, y1) => (Math.max(x0, Math.min(spot.x, x1)) - spot.x) ** 2 + (Math.max(y0, Math.min(spot.y, y1)) - spot.y) ** 2 < r * r;
  if (!hit(b.min.x, b.max.x, b.min.y, b.max.y)) return false;
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, v = [V3(), V3(), V3()];
  for (let i = 0; i + 2 < n; i += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m);
    const [a, c, d] = v;
    if (hit(Math.min(a.x, c.x, d.x), Math.max(a.x, c.x, d.x), Math.min(a.y, c.y, d.y), Math.max(a.y, c.y, d.y))) return true;
  }
  return false;
}
const BADGE = /^(tank_badges|badge_-?1|cowl_top_panel)$|decal|sticker/;

const HIDDEN = new THREE.MeshBasicMaterial({ visible: false }); HIDDEN.name = 'custom-no-decal';

/** Tank box in bike space (the frame of reference for graphics). */
function tankFrame(model, ids) {
  const box = new THREE.Box3(), v = V3();
  for (const id of ids) {
    const part = model.partById.get(id); if (!part) continue;
    for (const o of ownMeshes(part)) {
      const m = restMatrix(model, o), p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 800))) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m));
    }
  }
  return box.isEmpty() ? new THREE.Box3(V3(0.5, 0.75, -0.13), V3(1, 1, 0.13)) : box;
}

export const idsIn = (model, z) => model.parts.filter((p) => !p.runtime && !p.configHidden && z.ids && z.ids.test(p.id) && (!z.group || p.group === z.group) && !z.skip?.test(p.id)).map((p) => p.id);

/** Everything about a paint job except its colours: while this stays the same, colours can change in place. */
export const paintSignature = (custom, key) => JSON.stringify([key, ...Object.entries(custom).map(([k, v]) => [k, k === 'g' ? v.id : k === 'n' ? v : k === 'r' ? 0 : v.f]), lowDetail()]);

/**
 * Paint the bike. Idempotent: call with the previous result to update it.
 * @param {object} model BikeModel
 * @param {object|null} custom normalised cfg.custom
 * @param {object} zones zonesOf(bike)
 * @param {{rimMeshes:THREE.Mesh[], key:string, prev?:object}} o rim meshes to colour; `key` changes when parts were swapped
 * @returns {{undo:()=>void, key:string, zones:Object<string,number>}|null}
 */
export function applyPaintwork(model, custom, zones, { rimMeshes = [], key = '', prev = null } = {}) {
  const sig = custom ? paintSignature(custom, key) : null;
  if (prev && prev.key === sig) { prev.recolour(custom); return prev; }
  prev?.undo();
  if (!custom) return null;
  const saved = [], live = [], count = {}, mains = {};
  const swap = (mesh, mat) => { saved.push([mesh, mesh.material]); mesh.material = mat; };
  const g = custom.g || { id: 'factory' }, mode = GRAPHICS.findIndex((x) => x.id === g.id);
  const bare = g.id !== 'factory';
  const tb = tankFrame(model, idsIn(model, zones.t)), size = tb.getSize(V3());
  const shared = {
    pwA: { value: new THREE.Color(`#${g.c || 'f4f3ee'}`) }, pwB: { value: new THREE.Color(`#${g.d || g.c || '101113'}`) },
    pwBox: { value: new THREE.Vector4(tb.min.x, tb.min.y, size.x, size.y) }, pwHalf: { value: size.z / 2 },
    pwNumMap: { value: blank() },
  };
  let numTex = null, spot = null;
  if (custom.n) {
    spot = numberSpot(model, zones);
    numTex = spot && numberTexture(custom.n); if (numTex) shared.pwNumMap.value = numTex;
  }
  const spotW = spot ? new THREE.Vector4(spot.x, spot.y, spot.r, 1) : null; // set even where no canvas exists (tests)
  const paint = (mesh, zone, spec, colourOf) => {
    const L = lookOf(zone, spec.f);
    const u = { ...shared, pwRoot: { value: restMatrix(model, mesh) }, pwMode: { value: bare && drawsOn(mode, zone) ? mode : 0 }, pwFin: { value: spec.like ? 0 : L.fin || 0 },
      pwZone: { value: 'tpm'.includes(zone) ? 'tpm'.indexOf(zone) : 3 }, pwNum: { value: spotW && 'tp'.includes(zone) && underNumber(model, mesh, spot) ? spotW : new THREE.Vector4(0, 0, 1, 0) } };
    const m = makeMaterial(zone, spec, u);
    m.side = Array.isArray(mesh.material) ? THREE.FrontSide : mesh.material.side;
    const set = (cu) => { const [hex, f] = colourOf(cu); pigment(m.color, hex, f, zone); };
    set(custom); live.push({ m, set });
    swap(mesh, m); count[zone] = (count[zone] || 0) + 1;
  };
  const srgb = (m) => m.color.getHexString(THREE.SRGBColorSpace);
  for (const z of ['t', 'p', 'm', 'f', 's', 'e', 'b']) {
    if (!zones[z]) continue;
    const spec = custom[z], needs = 'tpm'.includes(z) && (bare || (spotW && z !== 'm'));
    if (!spec && !needs) continue;
    const ids = idsIn(model, zones[z]);
    // runtime parts (a chrome mudguard, a seat cowl …) can ask for a zone's paint
    for (const p of model.parts) if (p.runtime && p.info?.paintZone === z) ids.push(p.id);
    for (const id of ids) {
      const part = model.partById.get(id), meshes = ownMeshes(part);
      const { main, second } = paintedMaterials(meshes, z, zones[z].trim);
      if (!main) continue;
      mains[z] ??= main;
      for (const o of meshes) {
        const m0 = o.material;
        if (Array.isArray(m0)) continue;
        if (m0 === main || (zones[z].all?.test(id) && opaque(m0) && m0.metalness < 0.5) || (z === 'f' && m0.color && main.color && srgb(m0) === srgb(main)) || (zones[z].also && m0.color && zones[z].also.includes(srgb(m0)))) {
          if (!spec && !bare && !underNumber(model, o, spot)) continue; // factory paint without the number on it stays as it is
          const own = srgb(main);
          paint(o, z, spec || { c: own, f: 0, like: m0 }, (cu) => (cu[z] ? [cu[z].c, cu[z].f] : [own, 0]));
        } else if (g.id === 'plain' && m0.color && zones[z].decals?.includes(srgb(m0))) swap(o, HIDDEN);
        else if (second.includes(m0) && 'tpm'.includes(z) && bare) {
          const own2 = srgb(m0);
          paint(o, z, { c: 'ffffff', f: spec?.f ?? 0 }, (cu) => [cu.g && graphicColours(cu.g) ? cu.g.c : cu[z]?.c || own2, 1]);
        } else if (m0.map && m0.transparent && ('tpm'.includes(z) ? bare : z === 's' && spec?.f > 0)) swap(o, HIDDEN); // decals, seat print
        else if (m0.map && m0.transparent && spotW && 'tp'.includes(z) && underNumber(model, o, spot)) { const m = cutDecal(m0, { pwRoot: { value: restMatrix(model, o) }, pwNum: { value: spotW } }); live.push({ m, set() {} }); swap(o, m); }
      }
    }
  }
  // tank badges and separate decal parts go with the factory graphics
  // and a raised badge makes way for a number that would be painted across it
  for (const p of model.parts) if (!p.runtime && BADGE.test(p.id) && (bare || spotW)) for (const o of ownMeshes(p)) if (bare || underNumber(model, o, spot)) swap(o, HIDDEN);
  if (custom.f) {
    // swingarm, clamps and stands that share the frame's paint follow it
    const frame = mains.f;
    if (frame && frame.metalness < 0.8) for (const p of model.parts) {
      if (p.runtime || !/^(front|rear|controls|frame)$/.test(p.group)) continue;
      for (const o of ownMeshes(p)) if (!Array.isArray(o.material) && opaque(o.material) && o.material === frame) paint(o, 'f', custom.f, (cu) => [cu.f.c, cu.f.f]);
    }
  }
  if (custom.w) for (const o of rimMeshes) paint(o, 'w', custom.w, (cu) => [cu.w.c, cu.w.f]);
  return {
    key: sig, zones: count,
    recolour(cu) { shared.pwA.value.set(`#${cu.g?.c || 'f4f3ee'}`); shared.pwB.value.set(`#${cu.g?.d || cu.g?.c || '101113'}`); for (const l of live) l.set(cu); },
    undo() { for (const [mesh, mat] of saved.reverse()) mesh.material = mat; for (const l of live) l.m.dispose(); numTex?.dispose(); },
  };
}
const graphicColours = (g) => GRAPHICS.find((x) => x.id === g.id)?.colours > 0;
