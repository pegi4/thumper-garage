// ─────────────────────────────────────────────────────────────────────────────
// World — "Thumper Valley": the procedurally built enduro world of the ride mode.
//
//  • 1.5 km square heightfield with shaped hills for the rocky climb and the hill climb; around it an
//    eroded limestone range (world/mountains.js), pre-lit from an offline bake
//  • the designed trail loop from track.js (≈2.4 km: start straight, flow berms,
//    tabletop, whoops, gravel fire road, creek ford, doubles, forest single-track,
//    rocky climb, ridge descent, mud bog, step-up + big table) carved into the
//    terrain as a high-res ribbon with banked corners and tyre ruts; a hill-climb
//    side path; a creek with water; a jump park / playground and a paddock by the start
//  • splat terrain shading (grass / dirt / gravel / rock / litter / mud: height-blended photo textures,
//    racing line, ruts, bump, vertex AO; world/ground.js), bending instanced grass and three tree
//    species that cross-fade into rendered far quads (world/foliage.js), rocks, logs, roots
//  • track furniture: start/finish gate with timing banner, numbered checkpoint
//    arches, course tape on stakes, arrow boards, hay bales, paddock (van, tents…); farm props (world/rustic.js)
//  • photo sky, golden-hour (default) or day lighting, sun-tinted haze shared by all world materials
//    (world/haze.js), PMREM environment, shadow camera that follows the bike
//
// Queries (cheap, no allocation): height/heightAt(x,z), heightNoBumps(x,z),
// normal/normalAt(x,z), surface/surfaceAt(x,z), collide(x,z,r), getTrack().
// Prop / trail API for the bike controller and the game (PLAN §4.2):
//   queryProps(x,z,r,out) → PropHit[]   every overlap (circle / capsule / box props, soft flags) — props.js
//   props()                → prop records · breakProp(id) · collide(x,z,r) (legacy: first kind | false)
//   sphereCast(from,to,radius) → free fraction 0..1 (terrain + props + tree crowns unless the view cut is on; chase-camera pull-in)
//   setViewCut(target|null, {r0,r1,margin}) / viewCut → trees between the lens and target dissolve (dithered, shadows kept)
//   trackFrame(x,z,out)    → {s, d (+right), halfWidth, heading, section, onTrack}
//   respawnPose(x,z,{heading, back, minClear}) → {x,y,z,heading,s}: on the line, behind, clear of props
//   waterDepth(x,z) → m · acousticZone(x,z) → {zone, wet} (Phase 4 stub: 'open')
// Hooks for the game: setTimingText(text), setCheckpointState(index, 'next'|'done'|'idle').
// All generation is seeded (deterministic). Ten photo or baked pictures (CC0 sources: world/assets/CREDITS.md) load in
// the texture worker: the world starts with tiny copies and adoptPhotos() swaps the full ones in as they arrive.
// Without a worker or image decoding it falls back to the procedural set in world-textures.js.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { t as say, lang } from '../ui/i18n.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, makeNoise2D, fbm, ridged, clamp, lerp, smoothstep } from './noise.js';
import { createTrack, segDist, SURFACE_GRIP, TERRAIN_SHAPES, F_ROCK, F_MUD, F_GRAVEL, F_WATER } from './track.js';
import { makeGroundTextures, makeFoliageAtlas, makeTreeImpostors, makeMiscTextures } from './world-textures.js';
import { terrainNormals } from './terrain-normals.js';
import { furnitureGeometry, restoreScenery, sceneryGeometry, sceneryInstances } from './scenery-buffers.js';
import { PropRegistry } from './props.js';
import { packTrailMask } from './world/trail-mask.js';
import { mountainHeight, rangeBuffers, rangeMaterial, plainRangeTexture } from './world/mountains.js';
import { groundMaterial } from './world/ground.js';
import { rusticGeometry } from './world/rustic.js';
import { Haze, skyMaterial } from './world/haze.js';
import { CELL, GRASS_FAR, SPECIES, TREE, farTreeShader, grassGeometry, grassRank, grassReach, grassShader, nearTreeShader, treeGeometries } from './world/foliage.js';

const TRAIL_W = 2.8;        // nominal half-width of the ridden trail (legacy export)
const RIBBON_HALF = 10;     // trail ribbon mesh half-width (m)
const INNER = 756;          // square terrain half-extent; the mountain range mesh starts at its edge
/** Tree LOD: near trees are drawn up to `near`, fading over the last `band` metres; far quads up to `far`. */
export const TREE_LOD = { low: { near: 52, band: 10, far: 1500 }, high: { near: 95, band: 14, far: 2400 }, slack: 8.5 };

export const LIGHT_PRESETS = {
  // late afternoon in the Kamnik Alps: warm sun from the south-west, blue shade
  golden: {
    elev: 26, azim: -45, sun: 0xffd2a0, sunI: 5.6, hemiSky: 0x9dbcf0, hemiGround: 0x75683f, hemiI: 0.62,
    haze: [0.42, 0.55, 0.74], glow: [1.25, 0.95, 0.62], density: 0.00005, skyGain: 1.22, env: [0.09, 0.10, 0.045],
  },
  day: {
    elev: 38, azim: -45, sun: 0xfff0d8, sunI: 5.0, hemiSky: 0xa8c6f4, hemiGround: 0x75683f, hemiI: 0.55,
    haze: [0.45, 0.60, 0.82], glow: [0.95, 0.92, 0.85], density: 0.000045, skyGain: 1.25, env: [0.09, 0.10, 0.045],
  },
};

// ───────────────────────────── procedural textures ─────────────────────────────
/** Pixels from the generators or decoded photos (ImageBitmap). Row 0 is v = 0 for both. */
function uploadTexture({ data, bitmap, width, height, srgb, repeatS, repeatT, mips = true }) {
  const tex = bitmap ? new THREE.Texture(bitmap) : new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.flipY = false;
  tex.premultiplyAlpha = false;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeatS) tex.wrapS = THREE.RepeatWrapping;
  if (repeatT) tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.generateMipmaps = mips;
  tex.anisotropy = mips ? 8 : 1;
  tex.needsUpdate = true;
  return tex;
}
function uploadSet(images) {
  return Object.fromEntries(Object.entries(images).map(([name, image]) => [name, uploadTexture(image)]));
}

/** Alpha-tested foliage: boost alpha with the mip level so thin cards don't vanish at distance. */
/**
 * View cut (trees only): foliage / bark between the chase camera and the rider dissolves with a
 * screen-door dither — a cone around the camera → bike line, R0 at the lens widening to R1 at the
 * bike, ending `M` metres in front of the bike (trees beside the bike stay), plus everything within
 * R0 of the lens. Shadow maps use the plain depth material, so the trees' shadows never change.
 * Uniforms: uCutA (lens), uCutB (bike focus), uCutP = (R0, R1, M, on).
 */
const VIEW_CUT_GLSL = `
  #ifdef THG_VIEWCUT
  if (uCutP.w > 0.5) {
    vec3 ab = uCutB - uCutA;
    float L2 = max(dot(ab, ab), 1e-4), L = sqrt(L2);
    float tp = dot(vThgW - uCutA, ab) / L2;
    float tEnd = 1.0 - uCutP.z / L;
    if (tp < tEnd) {
      float tc = clamp(tp, 0.0, 1.0);
      float r = mix(uCutP.x, uCutP.y, tc);
      float d = length(vThgW - (uCutA + ab * tc));
      if (d < r) {
        float keep = max(smoothstep(0.7 * r, r, d), smoothstep(tEnd - 0.6 / L, tEnd, tp));
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (ign >= keep) discard;
      }
    }
  }
  #endif
`;

function foliageAlphaFix(mat, texSize, key, cut = null, extra = null) {
  mat.fog = false;
  mat.onBeforeCompile = (sh) => {
    if (cut) {
      Object.assign(sh.uniforms, cut);
      sh.defines = { ...(sh.defines || {}), THG_VIEWCUT: '' };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vThgW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          {
            vec4 thgP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
            thgP = instanceMatrix * thgP;
            #endif
            #ifdef THG_FAR
            thgP.xyz = thgWp;
            #endif
            vThgW = (modelMatrix * thgP).xyz;
          }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vThgW; uniform vec3 uCutA, uCutB; uniform vec4 uCutP;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + VIEW_CUT_GLSL);
    }
    // double-sided cards: keep the authored (outward) foliage normal on back faces too
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      #ifdef DOUBLE_SIDED
        normal *= faceDirection;
      #endif`);
    // leaves/needles are matte & thin: with the outward "crown" normals the default dielectric
    // Fresnel turns every grazing card into a pale white sheet — keep only a faint sheen
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.specularColor *= 0.12; material.specularF90 = 0.15;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
      #ifdef USE_MAP
      {
        vec2 tdx = dFdx(vMapUv * ${texSize.toFixed(1)}), tdy = dFdy(vMapUv * ${texSize.toFixed(1)});
        float lodA = max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
        diffuseColor.a *= 1.0 + lodA * 0.32;
      }
      #endif
      #include <alphatest_fragment>`);
    extra?.(sh);
  };
  mat.customProgramCacheKey = () => key + (cut ? '-cut' : '');
}

// ───────────────────────────── geometry helpers ─────────────────────────────
const _c = new THREE.Color();
/** Non-indexed geometry with position/normal/uv/color (for merging). */
function prep(g, color, uvBox = null) {
  let geo = g.index ? g.toNonIndexed() : g;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.position.count;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (uvBox) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < n; i++) uv.setXY(i, uvBox[0] + (uvBox[2] - uvBox[0]) * (uv.getX(i) % 1.0001), uvBox[1] + (uvBox[3] - uvBox[1]) * (uv.getY(i) % 1.0001));
  }
  const col = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
  geo.morphAttributes = {};
  return geo;
}
const merge = (list) => mergeGeometries(list.filter(Boolean), false);
const boxAt = (w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
  return prep(g.translate(x, y, z), color);
};
const cylAt = (r0, r1, h, x, y, z, color, seg = 10, rx = 0, rz = 0) => {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  return prep(g.translate(x, y, z), color);
};
/** Rounded box (bevel by pushing corner vertices onto a rounded shape). */
function roundedBox(w, h, d, r, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
    const dlt = v.clone().sub(c);
    if (dlt.lengthSq() > 1e-9) { dlt.setLength(r); v.copy(c).add(dlt); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Draw a packed instance prefix. On removal, move the last instance into
// the hole so all other matrices and colours keep their existing GPU slots.
class InstanceBatch {
  constructor(mesh, instances) {
    this.mesh = mesh;
    this.instances = instances;
    this.slots = new Int32Array(instances.length).fill(-1);
    this.ids = new Int32Array(instances.length);
    this.dirty = [];
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }

  setVisible(id, visible) {
    const mesh = this.mesh;
    let slot = this.slots[id];
    if (visible === (slot >= 0)) return;
    if (visible) {
      slot = mesh.count++;
    } else {
      this.slots[id] = -1;
      if (slot === --mesh.count) return;
      id = this.ids[mesh.count];
    }
    this.slots[id] = slot;
    this.ids[slot] = id;
    mesh.setMatrixAt(slot, this.instances[id].m);
    mesh.setColorAt(slot, this.instances[id].c);
    this.dirty.push(slot);
  }

  /** Upload the changed slots, joined into runs: a long list changes in a few far-apart places at a time. */
  flush() {
    const slots = this.dirty.filter((slot) => slot < this.mesh.count).sort((a, b) => a - b);
    this.dirty.length = 0;
    for (let i = 0, j; i < slots.length; i = j) {
      for (j = i + 1; j < slots.length && slots[j] - slots[j - 1] < 160; j++);
      // Three merges pending ranges, including any queued before the next draw.
      for (const attr of [this.mesh.instanceMatrix, this.mesh.instanceColor]) {
        attr.addUpdateRange(slots[i] * attr.itemSize, (slots[j - 1] - slots[i] + 1) * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
}

// ───────────────────────────── World ─────────────────────────────
const ACOUSTIC_OPEN = Object.freeze({ zone: 'open', wet: 0 });

export class World {
  /** @param {{seed?:number, quality?:'low'|'high', preset?:'golden'|'day', PmremGenerator?:typeof THREE.PMREMGenerator}} [o] */
  constructor({ seed = 7, quality = 'high', preset = null, PmremGenerator = null } = {}) {
    this.seed = seed;
    this.PmremGenerator = PmremGenerator;
    this.quality = quality;
    let tod = preset;
    try { tod ||= new URLSearchParams(globalThis.location?.search || '').get('tod'); } catch (e) { /* node */ }
    this.presetName = LIGHT_PRESETS[tod] ? tod : 'golden';
    this.rng = mulberry32(seed);
    this.noise = makeNoise2D(seed);
    this.noise2 = makeNoise2D(seed * 7 + 3);
    this.group = new THREE.Group();
    this.group.userData.world = this; // lets the rider find ground height during a crash tumble
    this.group.name = 'ride-world';
    this.surfaceTable = SURFACE_GRIP;
    this.bumps = [];
    this.obstacles = [];            // legacy view of the props: {x, z, r, kind, id, shape, soft} (tools read it)
    this.propReg = new PropRegistry();
    this.propReg.onBreak = (p, info) => { this.brokenProps = (this.brokenProps || 0) + 1; if (p.kind === 'bale') this._knockBale(p, info); };
    this._tf = {}; this._tfh = {};
    this._shapes = TERRAIN_SHAPES.map(([x, z, H, sig]) => ({ x, z, H, k: 1 / (2 * sig * sig), r2: (4 * sig) ** 2 }));
    // the designed track (layout, profiles, features, checkpoints)
    this.track = createTrack(this);
    this.trail = this.track.trail;          // legacy: Path of the loop (autopilot, reset)
    this.features = this.track.features;    // legacy: feature list (autopilot speed plan)
    this.road = this.track.hill;            // legacy name (minimap draws it)
    this._genBumps();
  }

  /** The contract track object (see track.js). */
  getTrack() { return this.track; }

  // ───────────────────────── terrain functions ─────────────────────────
  /** The valley floor and its hills (everything the trail stands on). */
  valley(x, z) {
    const n = this.noise;
    const r = Math.hypot(x, z);
    let h = 24 * fbm(n, x / 560, z / 560, 4) + 6 * fbm(n, x / 140 + 11, z / 140, 3) + 1.0 * fbm(n, x / 33, z / 33 - 7, 2);
    h += 10 * smoothstep(560, 1050, r);
    for (const S of this._shapes) {
      const d2 = (x - S.x) ** 2 + (z - S.z) ** 2;
      if (d2 < S.r2) h += S.H * Math.exp(-d2 * S.k);
    }
    return h;
  }

  /** Valley plus the eroded limestone range that starts 1.1 km out (world/mountains.js). */
  base(x, z) {
    return this.valley(x, z) + mountainHeight(x, z);
  }

  /** Relief that decided the original tree layout; kept so every collider stays where it was. */
  _layoutRelief(x, z) {
    const m = smoothstep(1100, 2700, Math.hypot(x, z));
    if (m <= 0) return 0;
    return m * (150 + 300 * ridged(this.noise2, x / 1500, z / 1500, 5)) + m * m * 320 * ridged(this.noise2, x / 760 + 3.3, z / 760 - 1.7, 4);
  }

  /** Terrain height without rocks/logs/roots. */
  heightNoBumps(x, z) {
    const t = this.track;
    return t.carve(x, z, t.applyAreas(x, z, this.base(x, z)));
  }

  /** Exact surface height at (x,z) — the meshes are built from this. */
  height(x, z) {
    const h0 = this.heightNoBumps(x, z);
    let h = h0;
    const cs = 4;
    const list = this._bumpGrid.get(Math.floor(x / cs) * 73856093 ^ Math.floor(z / cs) * 19349663);
    if (list) {
      for (const b of list) {
        if (b.type === 'rock') {
          const d2 = (x - b.x) ** 2 + (z - b.z) ** 2;
          // rocks on the riding line have rounded (parabolic) flanks, the others are domes
          if (d2 < b.R * b.R) h = Math.max(h, b.base + b.H * (b.round ? 1 - d2 / (b.R * b.R) : Math.sqrt(1 - d2 / (b.R * b.R))));
        } else {
          const dd = segDist(x, z, b.x0, b.z0, b.x1, b.z1);
          // logs are straight; roots lie in the soil and follow it (a straight one hung in the air on slopes)
          if (dd < b.rad) h = Math.max(h, (b.kind === 'root' ? h0 - b.rad * 0.1 : b.base + b.rad) + Math.sqrt(b.rad * b.rad - dd * dd));
          // logs across the trail: packed-dirt ramps both sides (PLAN §5.3, ≤ ~27° faces) — a wheel
          // rolls up the log instead of being stopped by a near-vertical cylinder flank
          if (b.ramp && dd < b.ramp) { const u = dd / b.ramp; h = Math.max(h, h0 + b.top * (1 - u * u * (3 - 2 * u))); }
        }
      }
    }
    return h;
  }

  heightAt(x, z) { return this.height(x, z); }

  normal(x, z, out = new THREE.Vector3()) {
    const e = 0.5;
    return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize();
  }

  normalAt(x, z, out) { return this.normal(x, z, out); }

  /** Surface type for friction, dust & sound: 'dirt'|'grass'|'gravel'|'rock'|'mud'|'water'. */
  surface(x, z) {
    const s = this.track.surfaceAt(x, z);
    if (s) return s;
    return this._offTrackSurface(x, z);
  }

  surfaceAt(x, z) { return this.surface(x, z); }

  _offTrackSurface(x, z) {
    const e = 1.2;
    const gx = this.base(x + e, z) - this.base(x - e, z);
    const gz = this.base(x, z + e) - this.base(x, z - e);
    if (Math.hypot(gx, gz) / (2 * e) > 0.72) return 'rock';
    if (this._patch(x, z) > 0.5) return 'dirt';
    return 'grass';
  }

  /** bare-dirt patch weight in meadows */
  _patch(x, z) { return smoothstep(0.34, 0.56, fbm(this.noise2, x / 38, z / 38, 2)); }

  /** Tree trunk / boulder / bale collision (legacy boolean query). Returns false or the kind. */
  collide(x, z, r = 0.4) { return this.propReg.first(x, z, r); }

  /** Every prop overlapping the circle (x, z, r): PropHit[] (props.js). `out` is reused. */
  queryProps(x, z, r, out = []) { return this.propReg.query(x, z, r, out); }

  /** All prop records (read-only). */
  props() { return this.propReg.list; }

  /** A breakable prop (tape, cones, bales) was hit: it stops colliding (a bale tumbles away, put back later). */
  breakProp(id, info = null) { return this.propReg.break(id, info); }

  /**
   * Register a collidable prop. `o` overrides shape/size/flags (props.js KIND_DEFAULTS):
   * capsule {ax, az, bx, bz, r}, box {hx, hz, yaw}, height, soft, restitution…
   */
  _addObstacle(x, z, r, kind, o = {}) {
    const base = o.base ?? this.heightNoBumps(o.ax != null ? (o.ax + o.bx) / 2 : x, o.az != null ? (o.az + o.bz) / 2 : z);
    const id = this.propReg.add({ kind, x, z, r, base, ...o });
    const p = this.propReg.list[id];
    const ob = { x: p.x, z: p.z, r: p.shape === 'box' ? Math.max(p.hx, p.hz) : p.shape === 'capsule' ? p.bound : p.r, kind: p.kind, id, shape: p.shape, soft: p.soft };
    this.obstacles.push(ob);
    return id;
  }

  /**
   * Swept sphere from → to: free fraction 0..1 against the terrain (more than 0.15 m under the
   * ground), the props (trunks, rocks, posts… with their height) and the tree crowns.
   */
  sphereCast(from, to, radius = 0.3) {
    let f = this.propReg.segment(from, to, radius);
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const L = Math.hypot(dx, dz);
    if (L < 1e-5) return f;
    // tree crowns: vertical cylinders (0.55 × crown radius) from 2 m above the ground — skipped while the
    // camera view cut is on (the foliage between lens and rider dissolves instead: no in/out pumping)
    const g = this.viewCut ? null : this._treeGrid;
    if (g) {
      const ux = dx / L, uz = dz / L, cs = 12;
      const x0 = Math.floor(Math.min(from.x, to.x) / cs) - 1, x1 = Math.floor(Math.max(from.x, to.x) / cs) + 1;
      const z0 = Math.floor(Math.min(from.z, to.z) / cs) - 1, z1 = Math.floor(Math.max(from.z, to.z) / cs) + 1;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
        const list = g.get(i * 73856093 ^ j * 19349663);
        if (!list) continue;
        for (const tr of list) {
          const R = tr.r * 0.55 + radius;
          const ox = tr.x - from.x, oz = tr.z - from.z;
          const b = ox * ux + oz * uz;
          if (b < -R || b > L + R) continue;
          const c2 = ox * ox + oz * oz - b * b;
          if (c2 > R * R) continue;
          const t = Math.max(0, (b - Math.sqrt(R * R - c2)) / L);
          if (t >= f) continue;
          const y = from.y + dy * t, gy = this.heightNoBumps(from.x + dx * t, from.z + dz * t);
          if (y + radius < gy + 2) continue; // under the crown
          f = t;
        }
      }
    }
    // terrain
    const n = Math.max(2, Math.ceil(L / 0.5));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      if (t >= f) break;
      if (from.y + dy * t < this.heightNoBumps(from.x + dx * t, from.z + dz * t) - 0.15) { f = (k - 1) / n; break; }
    }
    return Math.max(0, Math.min(1, f));
  }

  /**
   * Where (x, z) is relative to the trail: public arc length s (0 at the gate), signed lateral offset d
   * (+ = right of the direction of travel), local half-width, centre-line heading, section id and
   * onTrack (|d| < half-width + 0.5 m on the loop or on the hill-climb path).
   */
  trackFrame(x, z, out = {}) {
    const T = this.track, t = this.trail;
    let q = t.nearest(x, z, this._tf);
    const s = q ? q.s : t.nearestGlobal(x, z).s;
    const p = t.sample(s, this._tfs || (this._tfs = {}));
    const d = (x - p.x) * Math.sin(p.heading) + (z - p.z) * Math.cos(p.heading);
    const hw = t.at(T.hw, s);
    out.s = T.pubS(s); out.d = d; out.halfWidth = hw; out.heading = p.heading;
    out.section = T.sections[T.secIdx[t._idx(Math.round(s / t.step))]]?.id || null;
    out.onTrack = Math.abs(d) < hw + 0.5;
    out.path = 'loop';
    if (!out.onTrack) {
      const hq = T.hill.nearest(x, z, this._tfh);
      if (hq && Math.abs(hq.d) < T.hillHW + 0.5 && hq.s > 1) {
        const hp = T.hill.sample(hq.s);
        out.s = hq.s; out.d = hq.d; out.halfWidth = T.hillHW; out.heading = hp.heading; out.section = 'hill'; out.onTrack = true; out.path = 'hill';
      }
    }
    return out;
  }

  /**
   * Respawn pose near (x, z): on the trail centre line `back` metres behind (against the direction
   * of travel: the loop direction, or the reverse when `heading` points the other way), facing the
   * direction of travel, moved further back until no hard prop is within `minClear` metres.
   * Uses the hill-climb path when that is the closer one.
   */
  respawnPose(x, z, { heading = null, back = 8, minClear = 1.5 } = {}) {
    const T = this.track;
    let path = this.trail, s, hillHit = false;
    const q = this.trail.nearest(x, z, {});
    const g = q ? null : this.trail.nearestGlobal(x, z);
    const loopDist = q ? q.dist : g.dist;
    s = q ? q.s : g.s;
    const hq = T.hill.nearest(x, z, {});
    if (hq && hq.dist < loopDist && hq.s > 6) { path = T.hill; s = hq.s; hillHit = true; }
    let dir = 1;
    if (heading != null) {
      const ph = path.sample(s).heading;
      if (Math.cos(heading - ph) < -0.2) dir = -1;
    }
    const hits = [];
    let p = null;
    let ss = path.wrapS(s - dir * back);
    for (let k = 0; k < 12; k++) {
      p = path.sample(ss);
      const clear = !this.propReg.query(p.x, p.z, minClear, hits).some((h) => !h.soft);
      if (clear) break;
      ss = path.wrapS(ss - dir * 2);
    }
    const hd = p.heading + (dir < 0 ? Math.PI : 0);
    return { x: p.x, y: this.height(p.x, p.z), z: p.z, heading: Math.atan2(Math.sin(hd), Math.cos(hd)), s: hillHit ? ss : T.pubS(ss), path: hillHit ? 'hill' : 'loop' };
  }

  /** Water depth at (x, z) (m, 0 when dry). */
  waterDepth(x, z) {
    const lvl = this.track.waterLevelAt(x, z);
    if (lvl == null) return 0;
    return Math.max(0, lvl - this.heightNoBumps(x, z));
  }

  /** Acoustic zone for the engine sound (Phase 4: cutting / culvert on Valley Road). */
  acousticZone(x, z) { void x; void z; return ACOUSTIC_OPEN; }

  /** Spawn pose on the loop at internal arc length s (legacy; game code uses track.start). */
  spawn(s = null) {
    if (s == null) s = this.track.intS(this.track.start.s);
    const p = this.trail.sample(s);
    return { x: p.x, z: p.z, y: this.height(p.x, p.z), heading: p.heading, s };
  }

  // ───────────────────────── bumps (rocks / logs / roots in the height function) ─────────────────────────
  _genBumps() {
    const t = this.trail, T = this.track, rng = mulberry32(this.seed * 97 + 11);
    const sideOf = (s, d) => { const p = t.sample(s); return [p.x + Math.sin(p.heading) * d, p.z + Math.cos(p.heading) * d, p.heading]; };
    // rocky climb: embedded rocks, denser on the edges
    const rg = this.features.find((f) => f.type === 'rockgarden');
    if (rg) {
      for (let k = 0; k < 90; k++) {
        const s = rg.s0 + 2 + rng() * (rg.len - 4);
        const hw = t.at(T.hw, s);
        const edge = rng() < 0.45;
        const d = edge ? (rng() < 0.5 ? -1 : 1) * (hw - 0.5 + rng() * 1.4) : (rng() * 2 - 1) * (hw - 0.3);
        const [x, z] = sideOf(s, d);
        const R = edge ? 0.25 + rng() * 0.45 : 0.14 + rng() * 0.26;
        let H = R * (edge ? 0.45 + rng() * 0.3 : 0.3 + rng() * 0.25);
        // on the ridable width: ≤ 0.2 m above the dirt with rounded flanks (PLAN §5.3)
        const onLine = Math.abs(d) - R * 0.5 < hw;
        if (onLine) H = Math.min(H, 0.26);
        this.bumps.push({ type: 'rock', x, z, R, H, base: 0, round: onLine });
      }
    }
    // hill climb: rocks in the upper half
    {
      const h = T.hill;
      for (let k = 0; k < 40; k++) {
        const s = h.length * (0.5 + rng() * 0.45);
        const p = h.sample(s), d = (rng() * 2 - 1) * (T.hillHW + 0.4);
        const R = 0.15 + rng() * 0.28;
        this.bumps.push({ type: 'rock', x: p.x + Math.sin(p.heading) * d, z: p.z + Math.cos(p.heading) * d, R, H: R * (0.3 + rng() * 0.3), base: 0 });
      }
    }
    // forest: two logs across the trail (autopilot lofts the front at +3 / +11 m) and roots
    const lg = this.features.find((f) => f.type === 'logs');
    if (lg) {
      for (const off of [3, 11]) {
        const p = t.sample(lg.s0 + off);
        const ang = p.heading + (rng() - 0.5) * 0.3;
        const half = t.at(T.hw, lg.s0) + 1.6;
        const rx = Math.sin(ang), rz = Math.cos(ang);
        this.bumps.push({ type: 'log', x0: p.x - rx * half, z0: p.z - rz * half, x1: p.x + rx * half, z1: p.z + rz * half, rad: 0.11 + rng() * 0.03, base: 0, cx: p.x, cz: p.z, kind: 'log' });
      }
    }
    const fs = T.sections.find((S) => S.id === 'forest');
    if (fs) {
      for (let s = fs.s0 + 12; s < fs.s1 - 8; s += 9 + rng() * 10) {
        if (lg && s > lg.s0 - 4 && s < lg.s0 + lg.len + 4) continue;
        const p = t.sample(s);
        const ang = p.heading + 0.5 + (rng() - 0.5) * 0.9;
        const half = 1.6 + rng() * 1.6;
        const off = (rng() - 0.5) * 1.6;
        const cx = p.x + Math.sin(p.heading) * off, cz = p.z + Math.cos(p.heading) * off;
        const rx = Math.sin(ang), rz = Math.cos(ang);
        this.bumps.push({ type: 'log', x0: cx - rx * half, z0: cz - rz * half, x1: cx + rx * half, z1: cz + rz * half, rad: 0.035 + rng() * 0.025, base: 0, cx, cz, kind: 'root' });
      }
    }
    // bases (terrain height at centre)
    for (const b of this.bumps) {
      if (b.type === 'rock') b.base = this.heightNoBumps(b.x, b.z) - b.H * 0.25;
      else {
        b.base = this.heightNoBumps(b.cx, b.cz) - b.rad * (b.kind === 'root' ? 1.1 : 0.35);
        if (b.kind === 'log') { b.top = b.base + 2 * b.rad - this.heightNoBumps(b.cx, b.cz); b.ramp = b.rad + 0.5; }
      }
    }
    const cs = 4;
    this._bumpGrid = new Map();
    for (const b of this.bumps) {
      const r = b.type === 'rock' ? b.R : b.ramp || b.rad;
      const xs = b.type === 'rock' ? [b.x - r, b.x + r] : [Math.min(b.x0, b.x1) - r, Math.max(b.x0, b.x1) + r];
      const zs = b.type === 'rock' ? [b.z - r, b.z + r] : [Math.min(b.z0, b.z1) - r, Math.max(b.z0, b.z1) + r];
      for (let cz = Math.floor(zs[0] / cs); cz <= Math.floor(zs[1] / cs); cz++)
        for (let cx = Math.floor(xs[0] / cs); cx <= Math.floor(xs[1] / cs); cx++) {
          const k = cx * 73856093 ^ cz * 19349663;
          if (!this._bumpGrid.has(k)) this._bumpGrid.set(k, []);
          this._bumpGrid.get(k).push(b);
        }
    }
  }

  // ───────────────────────── ground shading attributes ─────────────────────────
  /**
   * Vertex tint (linear rgb, AO applied) and splat weights (dirt, gravel, rock, mud; grass = rest).
   * @param {number} ao 0..1
   */
  _groundAttrs(x, z, h, ny, ao, col, spl, ci, si, shade = 0) {
    const T = this.track, t = this.trail;
    const n2 = this.noise2;
    const v = fbm(n2, x / 23, z / 23, 2);
    // meadow tint: lush hollows, drier crests, hay-coloured patches
    const dry = smoothstep(-0.05, 0.6, fbm(this.noise, x / 170 + 4, z / 170, 2) + 0.25 * v);
    const lush = 0.34 * v + 0.16 * this.noise(x / 13, z / 13 + 5);
    let r = lerp(0.84, 1.50, dry) + 0.8 * lush, g = lerp(0.96, 1.16, dry) + 0.62 * lush, b = lerp(0.84, 1.10, dry) + 0.3 * lush;
    // leaf litter and needles under the crowns
    let lW = smoothstep(0.10, 0.42, shade + 0.12 * v);
    let dW = this._patch(x, z) * 0.85, gW = 0, rW = 0, mW = 0;
    const rock = smoothstep(0.86, 0.7, ny);
    rW = Math.max(rW, rock);
    // jump park & paddock
    const R = T.parkRect;
    if (x > R.x0 - 10 && x < R.x1 + 10 && z > R.z0 - 10 && z < R.z1 + 10) {
      const inside = Math.min(x - R.x0, R.x1 - x, z - R.z0, R.z1 - z) + 7 * fbm(this.noise, x / 9, z / 9, 2);
      const w = smoothstep(-4, 5 + 3 * v, inside);
      dW = Math.max(dW, w * (0.12 + 0.88 * smoothstep(0.15, 0.6, T.mxLane(x, z) + 0.25 * v))); // grass infield between the lanes
      // packed lines on the pads
      if (w > 0.5 && T.padHeight(x, z) > 0.05) { r *= 1.06; g *= 1.04; }
      // motocross course: damp, worked soil where everyone rides
      const mw = w > 0.5 ? T.mxWear(x, z) : 0;
      if (mw > 0) { r *= 1 - 0.3 * mw; g *= 1 - 0.34 * mw; b *= 1 - 0.36 * mw; }
    }
    const Pd = T.paddockRect;
    if (x > Pd.x0 - 10 && x < Pd.x1 + 10 && z > Pd.z0 - 10 && z < Pd.z1 + 10) {
      const inside = Math.min(x - Pd.x0, Pd.x1 - x, z - Pd.z0, Pd.z1 - z) + 3.5 * fbm(this.noise, x / 7, z / 7, 2);
      gW = Math.max(gW, smoothstep(-3, 3 + 2 * v, inside) * 0.9);
      dW = Math.max(dW, smoothstep(-6, 0, inside) * (1 - smoothstep(0, 4, inside)) * 0.5); // worn dirt rim
    }
    // creek banks & bed
    const cq = T.creek.nearest(x, z, this._cq || (this._cq = {}));
    if (cq) {
      const lvl = T.creek.at(T.creekLevel, cq.s);
      const ad = Math.abs(cq.d);
      const wet = smoothstep(T.creekHW + 3.5, T.creekHW + 0.5, ad) * smoothstep(0, 12, cq.s);
      mW = Math.max(mW, wet * 0.85);
      const under = smoothstep(lvl + 0.15, lvl - 0.35, h) * smoothstep(T.creekHW + 6, T.creekHW + 2, ad);
      if (under > 0) {
        gW = Math.max(gW, 0.6 * under); mW = Math.max(mW * (1 - 0.5 * under), 0.4 * under);
        const k = 1 - 0.28 * under; r *= k; g *= k; b *= k;
      }
    }
    // hill-climb path
    const hq = T.hill.nearest(x, z, this._hq || (this._hq = {}));
    if (hq) {
      const ad = Math.abs(hq.d);
      const w = 1 - smoothstep(T.hillHW - 0.3, T.hillHW + 1.4 + 0.6 * v, ad);
      if (w > 0) {
        const upper = smoothstep(0.45, 0.6, hq.s / T.hill.length);
        dW = Math.max(dW, w * (1 - upper * 0.6));
        rW = Math.max(rW, w * upper * 0.8);
        r = lerp(r, 1, w); g = lerp(g, 1, w); b = lerp(b, 1, w);
      }
    }
    // the loop
    const tq = t.nearest(x, z, this._tq || (this._tq = {}));
    if (tq) {
      const ad = Math.abs(tq.d);
      const hw = t.at(T.hw, tq.s);
      const sh = t.at(T.shoulder, tq.s);
      const v2 = this.noise(x / 3.1, z / 3.1);
      const w = 1 - smoothstep(hw - 0.4, hw + 1.3 + 0.9 * v2, ad);
      const flag = T.flags[t._idx(Math.round((tq.s + 2.6 * v2 + 3 * v) / t.step))]; // surfaces meet in a ragged edge
      // cut/fill banks next to the trail: bare earth on steep shoulders
      const bankW = (1 - smoothstep(hw + 1, hw + sh, ad)) * smoothstep(0.93, 0.8, ny);
      dW = Math.max(dW, bankW * 0.9);
      if (w > 0) {
        if (flag === F_GRAVEL) { gW = Math.max(gW, w); dW *= 1 - w; }
        else if (flag === F_ROCK) { rW = Math.max(rW, w * 0.75); dW = Math.max(dW, w * 0.55); }
        else if (flag === F_MUD || flag === F_WATER) { mW = Math.max(mW, w); dW = Math.max(dW, w * 0.5); }
        else dW = Math.max(dW, w);
        // the tint of the meadow must not colour the earth; loose edges are darker and damper (ruts: ground.js)
        const edge = smoothstep(hw - 1.6, hw + 0.5, ad), e = lerp(1.04, 0.84, edge) + 0.10 * v2;
        r = lerp(r, e, w); g = lerp(g, e, w); b = lerp(b, e * 0.98, w);
        lW *= 1 - 0.75 * w * (1 - edge);
        // readability (GAME-DESIGN §7.2): jump lips packed lighter, landings marked darker
        const fs = (t.at(T.feat, tq.s + 0.6) - t.at(T.feat, tq.s - 0.6)) / 1.2;
        if (fs > 0.08) { const L = 1 + 0.2 * smoothstep(0.08, 0.45, fs) * w; r *= L; g *= L; b *= L * 0.97; }
        else if (fs < -0.08) { const D = 1 - 0.2 * smoothstep(0.08, 0.4, -fs) * w; r *= D; g *= D; b *= D; }
        // braking bumps / roost darkening before corners
        const kap = Math.abs(t.at(t.kappa, tq.s + 12));
        const brk = smoothstep(1 / 60, 1 / 25, kap) * w * 0.1 * (0.5 + 0.5 * Math.sin(tq.s * 2.2));
        r *= 1 - brk; g *= 1 - brk; b *= 1 - brk;
      }
    }
    // normalise splat (dirt, gravel, rock, wet/litter) so the sum ≤ 1; litter shares the wet channel as a negative
    lW *= 1 - Math.min(1, gW + rW + mW * 2);
    if (lW > 0) dW *= 1 - lW * 0.6;
    const wet = lW > mW ? -(mW = lW) : mW;
    const sum = dW + gW + rW + mW, k1 = sum > 1 ? 1 / sum : 1;
    const a = ao;
    col[ci] = r * a; col[ci + 1] = g * a; col[ci + 2] = b * a;
    spl[si] = dW * k1; spl[si + 1] = gW * k1; spl[si + 2] = rW * k1; spl[si + 3] = wet * k1;
  }

  /** Canopy shade (0..1) from nearby trees — darkens ground under crowns. */
  _treeShade(x, z) {
    const g = this._treeGrid;
    if (!g) return 0;
    const cs = 12, cx = Math.floor(x / cs), cz = Math.floor(z / cs);
    let sh = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const list = g.get((cx + i) * 73856093 ^ (cz + j) * 19349663);
      if (!list) continue;
      for (const tr of list) {
        const d2 = (x - tr.x) ** 2 + (z - tr.z) ** 2;
        const R = tr.r * 1.25;
        if (d2 < R * R) sh = Math.max(sh, (1 - d2 / (R * R)) * 0.75);
      }
    }
    return sh;
  }

  // ───────────────────────── materials ─────────────────────────
  _groundMaterial(polygonOffset = 0, hole = null) {
    return groundMaterial({ textures: this.groundTex, slopes: this.slopeTex, haze: this.haze, low: this.quality === 'low', polygonOffset, hole });
  }

  // ───────────────────────── build ─────────────────────────
  /**
   * Build all render objects. Needs the renderer for the PMREM environment.
   * @param {THREE.WebGLRenderer} [renderer]
   */
  build(renderer) {
    // Synchronous path for screenshots, desktop and headless simulation.
    for (const _stage of this.buildStages(renderer)) { /* drain */ }
    return this.group;
  }

  *buildStages(renderer, textures = null, ground = null) {
    const t0 = performance.now();
    const T = {};
    const mark = (k) => { T[k] = Math.round(performance.now() - t0); };
    if (ground && !ground.data) yield ground.ready;
    mark('groundWait');
    const scenery = ground?.data?.scenery;
    T.sceneryWorker = !!scenery;
    if (scenery) restoreScenery(this, scenery);
    else this._placeTrees();
    mark('treePlacement');
    yield;
    // If no worker is available, overlap local geometry with texture generation.
    const buffers = ground?.data ?? (yield* this.groundBuffers());
    T.groundWorker = !!ground?.data;
    mark('terrainGeometry');
    if (textures) yield textures.ready;
    const images = textures?.data;
    T.textureWorker = !!images;
    T.photos = !!images?.photos;
    this._light();
    yield* this._uploadTextures(images);
    // Queue uploads in small groups before the first draw. Scene assembly
    // and worker messages can run while the GPU generates the mip chains.
    if (images?.photos && renderer?.initTexture) {
      let start = performance.now();
      for (const texture of [this.skyTex, this.foliageTex, this.rangeTex, this.treeTex,
        ...Object.values(this.groundTex), ...Object.values(this.slopeTex || {}), this.misc.grassBlades]) {
        renderer.initTexture(texture);
        if (performance.now() - start > 6) {
          yield;
          start = performance.now();
        }
      }
    }
    mark('textures');
    this._attachGround(buffers);
    mark('terrain');
    yield;
    this._buildWater();
    this._buildRocksAndLogs(scenery?.rocks);
    mark('rocks');
    yield;
    this._buildTrees(scenery?.trees);
    mark('trees');
    yield;
    this._buildGrass(scenery?.grass);
    mark('grass');
    yield;
    this._buildFurniture(scenery?.furniture);
    yield;
    this._buildPaddock(scenery?.paddock);
    mark('furniture');
    yield;
    this._buildSkyAndLights(renderer);
    this._buildTrackCams();
    mark('sky');
    // Photo textures that arrived meanwhile cost nothing yet. A set that is nearly here is worth a moment;
    // on a slow line the ride starts with the small copies and update() swaps the rest in.
    this.photoJob = textures;
    if (images?.photos) {
      const wait = (ms) => Promise.race([textures.settled, new Promise((done) => setTimeout(done, ms))]);
      yield wait(20); // lets the messages in that queued up behind the build
      if (images.photos.full?.size >= 5) yield wait(350);
    }
    this.adoptPhotos();
    mark('photos');
    this.buildMs = performance.now() - t0;
    this.buildTimes = T;
    return this.group;
  }

  *_uploadTextures(images) {
    const photo = images?.photos?.images;
    const pic = (name, o = {}) => (this._photoTex[name] = uploadTexture({ bitmap: photo[name], srgb: true, ...o }));
    if (photo) {
      const tile = { repeatS: true, repeatT: true }, { slopes, full } = images.photos;
      this._photoTex = {};
      this.groundTex = Object.fromEntries(['grass', 'dirt', 'gravel', 'rock', 'litter'].map((name) => [name, pic(name, tile)]));
      this.foliageTex = pic('foliage');
      this.treeTex = pic('trees');
      this.skyTex = pic('sky', { mips: false });
      this.rangeTex = pic('mountains');
      pic('cards');
      if (slopes) this.slopeTex = Object.fromEntries(['a', 'b'].map((key) => {
        const { size, data } = slopes[key] ?? { size: 1, data: new Uint8Array(4).fill(128) }; // flat until the real one is ready
        return [key, (this._photoTex['slopes-' + key] = uploadTexture({ data, width: size, height: size, ...tile }))];
      }));
      this._photoWait = new Set(Object.keys(this._photoTex).filter((name) => !full?.has(name)));
    } else {
      this.groundTex = uploadSet(images?.ground ?? makeGroundTextures(this.seed));
      if (!images) yield;
      this.foliageTex = uploadTexture(images?.foliage ?? makeFoliageAtlas(this.seed));
      this.treeTex = uploadTexture(images?.trees ?? makeTreeImpostors(this.seed));
      this.rangeTex = uploadTexture(plainRangeTexture());
    }
    const misc = images?.misc ?? makeMiscTextures(this.seed);
    this.misc = uploadSet(misc);
    if (photo) this.misc.grassBlades = this._photoTex.cards;
  }

  /** Replace small photo textures with full ones that have arrived, at most `max` per call. Same texture objects, so no material changes. */
  adoptPhotos(max = Infinity) {
    const photos = this.photoJob?.data?.photos;
    if (!photos?.full || !this._photoWait) return;
    for (const name of this._photoWait) {
      if (!photos.full.has(name)) continue;
      if (max-- <= 0) return;
      const tex = this._photoTex[name], slope = name.startsWith('slopes-') && photos.slopes[name.slice(7)];
      tex.dispose(); // the size changes: the GPU copy has to be allocated again
      tex.image = slope ? { data: slope.data, width: slope.size, height: slope.size } : photos.images[name];
      tex.needsUpdate = true;
      this._photoWait.delete(name);
    }
  }

  /** Sun direction, haze and colours of the preset: every material below shares these objects. */
  _light() {
    if (this.haze) return;
    const L = LIGHT_PRESETS[this.presetName];
    const elev = THREE.MathUtils.degToRad(L.elev), azim = THREE.MathUtils.degToRad(L.azim);
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - elev, azim);
    this.haze = new Haze({ color: new THREE.Color().fromArray(L.haze), glow: new THREE.Color().fromArray(L.glow), density: L.density, sunDir: this.sunDir });
  }

  // ───────────────────────── terrain mesh ─────────────────────────
  // Static buffers are independent of the rider and mutable props. Both the
  // worker and the synchronous fallback run this exact same generator.
  *groundBuffers() {
    const terrain = yield* this._buildTerrain();
    const mask = yield* this._buildHoleMask();
    const ribbons = yield* this._buildRibbons();
    const park = yield* this._buildPark();
    const range = yield* rangeBuffers(INNER, (x, z) => this.heightNoBumps(x, z), this.quality === 'low');
    return { terrain, mask, ...ribbons, park, range };
  }

  _attachGround({ terrain, mask, trail, hill, creek, park, range }) {
    this._light();
    const { data, width, height, x0, z0, w, h } = mask;
    const tex = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.holeMask = { tex, x0, z0, w, h };
    const add = (name, { pos, uv, idx, nrm, col, spl }, offset, hole) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('splat', new THREE.BufferAttribute(spl, 4));
      const mesh = new THREE.Mesh(geo, this._groundMaterial(offset, hole));
      mesh.name = name;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    this.terrain = add('terrain', terrain, 0, this.holeMask);
    this.trailMesh = add('trail', trail, 2);
    this.hillMesh = add('hill-climb', hill, 1);
    this.creekMesh = add('creek-bed', creek, 1);
    this.parkMesh = add('jump-park', park, 1);
    const L = LIGHT_PRESETS[this.presetName];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(range.pos, 3));
    geo.setIndex(new THREE.BufferAttribute(range.idx, 1));
    this.range = new THREE.Mesh(geo, rangeMaterial({
      map: this.rangeTex, grass: this.groundTex.grass, haze: this.haze,
      sun: new THREE.Color(L.sun).multiplyScalar(L.sunI * 1.25 / Math.PI), sky: new THREE.Color(L.hemiSky).multiplyScalar(L.hemiI * 0.55),
    }));
    this.range.name = 'mountains';
    this.range.frustumCulled = false;
    this.group.add(this.range);
  }

  *_buildTerrain() {
    const inner = this.quality === 'low' ? 10.5 : 6.3; // both divide 2 x INNER
    const axis = [];
    for (let i = 0; i <= Math.round((2 * INNER) / inner); i++) axis.push(-INNER + i * inner);
    const n = axis.length;
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), spl = new Float32Array(n * n * 4), uv = new Float32Array(n * n * 2);
    const hArr = new Float32Array(n * n);
    const tq = {};
    // Return control between strips on slower devices, retaining one continuous mesh.
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (i === 0 && j % 32 === 0) yield;
      const X = axis[i], Z = axis[j];
      const k = j * n + i;
      // exact height: the ribbons / park patch cover the terrain through the hole mask
      // (no more lowering → no sagging creases along the ribbon edges)
      let h = this.height(X, Z);
      // far under the ribbon cores a small drop keeps them safe even with the mask off
      const margin = RIBBON_HALF - inner * 1.5;
      if (margin > 0) {
        const q = this.trail.nearest(X, Z, tq);
        if (q && Math.abs(q.d) < margin) h -= 0.3;
      }
      hArr[k] = h;
      pos[k * 3] = X; pos[k * 3 + 1] = h; pos[k * 3 + 2] = Z;
      uv[k * 2] = 99; // no racing line here (ground.js)
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6);
    let p = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b;
      idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    const nrm = terrainNormals(pos, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (i === 0 && j % 32 === 0) yield;
      const k = j * n + i;
      // vertex AO: concavity vs. the ring two cells out + canopy shade
      const i0 = Math.max(0, i - 2), i1 = Math.min(n - 1, i + 2), j0 = Math.max(0, j - 2), j1 = Math.min(n - 1, j + 2);
      const avg = (hArr[j * n + i0] + hArr[j * n + i1] + hArr[j0 * n + i] + hArr[j1 * n + i]) / 4;
      const span = Math.max(1, (axis[i1] - axis[i0] + axis[j1] - axis[j0]) / 4);
      const conc = (avg - hArr[k]) / span;
      let ao = 1 - clamp(conc * 1.6, 0, 0.35) + clamp(-conc * 0.6, 0, 0.08);
      const shade = this._treeShade(pos[k * 3], pos[k * 3 + 2]);
      ao *= 1 - 0.62 * shade;
      this._groundAttrs(pos[k * 3], pos[k * 3 + 2], hArr[k], nrm[k * 3 + 1], ao, col, spl, k * 3, k * 4, shade);
    }
    yield;
    return { pos, uv, idx, nrm, col, spl };
  }

  /**
   * Coverage mask (R8, ~0.5 m/texel) of everything the high-res ground ribbons / park patch draw.
   * Texels are stamped well inside each ribbon (edge margin), so the terrain shader can discard
   * its own coarse triangles there without ever opening a hole.
   */
  /**
   * Can a point within `reach` m of the loop at arc length s be nearer to a part more than 14 m along? Only
   * where another branch passes within reach or the trail itself doubles back (chord well below arc length);
   * everywhere else the ribbon and its mask skip the nearest-branch search.
   */
  _switchbacks(reach = RIBBON_HALF) {
    const known = (this._near ??= new Map()).get(reach);
    if (known) return known;
    const t = this.trail, step = 2, n = Math.ceil(t.length / step), xs = new Float64Array(n), zs = new Float64Array(n), hit = new Uint8Array(n), p = {};
    for (let i = 0; i < n; i++) { t.sample(i * step, p); xs[i] = p.x; zs[i] = p.z; }
    for (let i = 0; i < n; i++) for (let j = i + 5; j < n; j++) {
      const d2 = (xs[i] - xs[j]) ** 2 + (zs[i] - zs[j]) ** 2;
      if (d2 > (2 * reach + 4) ** 2) continue;
      const ds = Math.min((j - i) * step, t.length - (j - i) * step);
      if (ds < 10 || d2 > (0.95 * ds) ** 2) continue;
      for (const k of [i - 1, i, i + 1, j - 1, j, j + 1]) hit[(k + n) % n] = 1;
    }
    const test = (s) => hit[Math.min(n - 1, Math.max(0, Math.round(s / step)))] === 1;
    this._near.set(reach, test);
    return test;
  }

  *_buildHoleMask() {
    const T = this.track, t = this.trail, R = T.parkRect;
    const paths = [[t, RIBBON_HALF], [T.hill, 7.5], [T.creek, T.creekHW + 6]];
    let x0 = R.x0, x1 = R.x1, z0 = R.z0, z1 = R.z1;
    for (const [p, half] of paths) for (let i = 0; i < p.N; i++) {
      x0 = Math.min(x0, p.x[i] - half); x1 = Math.max(x1, p.x[i] + half);
      z0 = Math.min(z0, p.z[i] - half); z1 = Math.max(z1, p.z[i] + half);
    }
    x0 -= 4; z0 -= 4; x1 += 4; z1 += 4;
    const S = 2048;
    const w = x1 - x0, h = z1 - z0;
    const data = new Uint8Array(S * S);
    const sx = S / w, sz = S / h;
    const mark = (x, z) => {
      const i = Math.floor((x - x0) * sx), j = Math.floor((z - z0) * sz);
      if (i >= 0 && j >= 0 && i < S && j < S) data[j * S + i] = 255;
    };
    const res = Math.min(w, h) / S;
    const stamp = (p, half, margin, s0, s1, skip) => {
      const inner = half - margin;
      const smp = {};
      for (let s = s0; s <= s1; s += res * 0.7) {
        p.sample(s, smp);
        const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading);
        for (let d = -inner; d <= inner; d += res * 0.7) {
          const x = smp.x + rx * d, z = smp.z + rz * d;
          if (skip && skip(x, z)) continue;
          mark(x, z);
        }
      }
    };
    const q = {};
    // the loop: switchback vertices that belong to another branch are dropped from its ribbon,
    // so only stamp points whose nearest branch is the one being stamped
    const own = (s) => (x, z) => { const n = t.nearest(x, z, q); if (!n) return true; let ds = Math.abs(n.s - s.v); ds = Math.min(ds, t.length - ds); return ds > 14; };
    {
      const inner = RIBBON_HALF - 1.6, smp = {}, cur = { v: 0 }, sk = own(cur), shared = this._switchbacks();
      for (let s = 0, row = 0; s < t.length; s += res * 0.7, row++) {
        if (row && row % 1024 === 0) yield;
        t.sample(s, smp); cur.v = s;
        const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading), test = shared(s);
        for (let d = -inner; d <= inner; d += res * 0.7) {
          const x = smp.x + rx * d, z = smp.z + rz * d;
          if (test && Math.abs(d) >= 4 && sk(x, z)) continue;
          mark(x, z);
        }
      }
    }
    yield;
    stamp(T.hill, 7.5, 1.6, 0, T.hill.length, null);
    stamp(T.creek, T.creekHW + 6, 1.8, 2, T.creek.length - 2, (x, z) => { const n = t.nearest(x, z, q); return !!n && Math.abs(n.d) < RIBBON_HALF; });
    for (let z = R.z0 + 1; z <= R.z1 - 1; z += res * 0.7) for (let x = R.x0 + 1; x <= R.x1 - 1; x += res * 0.7) mark(x, z);
    yield;
    // erode by one texel (bilinear filtering + safety)
    const out = new Uint8Array(S * S);
    for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
      const k = j * S + i;
      out[k] = data[k] && data[k - 1] && data[k + 1] && data[k - S] && data[k + S] ? 255 : 0;
    }
    return { ...packTrailMask(out), x0, z0, w, h };
  }

  /** Copy vertex normals of a grid's border (skirt) rows/columns from their inner neighbours. */
  static _fixEdgeNormals(nrm, rows, cols, { rowsToo = false } = {}) {
    const cp = (dst, src) => { nrm[dst * 3] = nrm[src * 3]; nrm[dst * 3 + 1] = nrm[src * 3 + 1]; nrm[dst * 3 + 2] = nrm[src * 3 + 2]; };
    for (let r = 0; r < rows; r++) {
      const b = r * cols;
      if (cols > 4) { cp(b + 1, b + 2); cp(b, b + 2); cp(b + cols - 2, b + cols - 3); cp(b + cols - 1, b + cols - 3); }
    }
    if (rowsToo && rows > 4) for (let c = 0; c < cols; c++) {
      cp(c + cols, c + 2 * cols); cp(c, c + 2 * cols);
      cp((rows - 2) * cols + c, (rows - 3) * cols + c); cp((rows - 1) * cols + c, (rows - 3) * cols + c);
    }
  }

  /** High-res ground ribbon along a path (built from the exact height function). */
  *_ribbon(path, half, cols, stepAlong, { s0 = 0, s1 = null, aoFn = null, skip = null, lineFn = null } = {}) {
    const total = s1 == null ? path.length : s1 - s0;
    const N = Math.floor(total / stepAlong) + (path.closed && s1 == null ? 0 : 1);
    const offs = [];
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1;
      offs.push(Math.sign(u) * Math.pow(Math.abs(u), 1.3) * half);
    }
    const C = offs.length + 2; // + skirts
    const closed = path.closed && s1 == null;
    const rows = closed ? N + 1 : N;
    const pos = new Float32Array(rows * C * 3), col = new Float32Array(rows * C * 3), spl = new Float32Array(rows * C * 4), uv = new Float32Array(rows * C * 2);
    const smp = {};
    const hs = new Float32Array(rows * C);
    for (let r = 0; r < rows; r++) {
      if (r && r % 160 === 0) yield;
      const s = closed && r === N ? 0 : Math.min(s0 + total, s0 + r * stepAlong);
      path.sample(s, smp);
      const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading), along = r * stepAlong, line = lineFn ? lineFn(s) : 0;
      for (let c = 0; c < C; c++) {
        const d = offs[clamp(c - 1, 0, offs.length - 1)];
        const X = smp.x + rx * d, Z = smp.z + rz * d;
        let h = this.height(X, Z) + 0.015;
        if (c === 0 || c === C - 1) h -= 0.5;
        const k = r * C + c;
        pos[k * 3] = X; pos[k * 3 + 1] = h; pos[k * 3 + 2] = Z;
        uv[k * 2] = lineFn ? d - line : 99; uv[k * 2 + 1] = along;
        hs[k] = h;
      }
    }
    yield;
    // vertices that are closer to another part of the same path (switchbacks) are not ours:
    // drop their triangles so overlapping ribbons don't z-fight
    const own = new Uint8Array(rows * C).fill(1);
    if (path.grid) {
      const q = {}, shared = path === this.trail && half <= RIBBON_HALF ? this._switchbacks() : null;
      for (let r = 0; r < rows; r++) {
        const sr = closed && r === N ? 0 : Math.min(s0 + total, s0 + r * stepAlong);
        if (shared && !shared(sr)) continue;
        for (let c = 1; c < C - 1; c++) {
          if (Math.abs(offs[c - 1]) < 4) continue; // the core of the ribbon is always ours
          const k = r * C + c;
          const nq = path.nearest(pos[k * 3], pos[k * 3 + 2], q);
          if (!nq) continue;
          let ds = Math.abs(nq.s - sr);
          if (path.closed) ds = Math.min(ds, path.length - ds);
          if (ds > 14) own[k] = 0;
        }
        own[r * C] = own[r * C + 1]; own[r * C + C - 1] = own[r * C + C - 2];
      }
    }
    if (skip) for (let k = 0; k < rows * C; k++) if (skip(pos[k * 3], pos[k * 3 + 2])) own[k] = 0;
    const idx = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < C - 1; c++) {
      const a = r * C + c, b = a + 1, cc = a + C, d = cc + 1;
      if (own[a] && own[b] && own[cc]) idx.push(a, b, cc);
      if (own[b] && own[d] && own[cc]) idx.push(b, d, cc);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    let nrm = geo.attributes.normal.array;
    if (nrm[(Math.floor(rows / 2) * C + Math.floor(C / 2)) * 3 + 1] < 0) {
      const ix = geo.index.array;
      for (let i = 0; i < ix.length; i += 3) { const tmp = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = tmp; }
      geo.computeVertexNormals();
      nrm = geo.attributes.normal.array;
    }
    // the skirts are vertical: don't let them tilt the edge normals (dark/bright seam lines)
    World._fixEdgeNormals(nrm, rows, C);
    for (let r = 0; r < rows; r++) for (let c = 0; c < C; c++) {
      const k = r * C + c;
      if (c === 0 && r % 160 === 0) yield;
      // AO from the lateral profile: darker in dips (ruts, berm feet), lighter on crests
      const kl = r * C + Math.max(0, c - 2), kr = r * C + Math.min(C - 1, c + 2);
      const conc = ((hs[kl] + hs[kr]) / 2 - hs[k]);
      let ao = 1 - clamp(conc * 0.9, 0, 0.3) + clamp(-conc * 0.25, 0, 0.06);
      const shade = this._treeShade(pos[k * 3], pos[k * 3 + 2]);
      ao *= 1 - 0.5 * shade;
      if (aoFn) ao *= aoFn(pos[k * 3], pos[k * 3 + 2]);
      this._groundAttrs(pos[k * 3], pos[k * 3 + 2], hs[k], nrm[k * 3 + 1], ao, col, spl, k * 3, k * 4, shade);
    }
    return { pos, uv, idx: geo.index.array, nrm, col, spl };
  }

  /**
   * Lateral offset (m, + = right) of the line everybody rides: up on the banked side of a berm, across to the
   * inside of a flat bend, down the middle elsewhere. Shading only (worn dirt and ruts).
   */
  _racingLine() {
    const T = this.track, t = this.trail, N = t.N, raw = new Float32Array(N), out = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const s = i * t.step, k = t.at(t.kappa, s), bank = t.at(T.bank, s), room = Math.max(0, t.at(T.hw, s) - 1.1);
      raw[i] = Math.abs(bank) > 0.05 ? Math.sign(bank) * room * Math.min(0.62, Math.abs(bank) * 2.6) : -Math.sign(k) * room * Math.min(0.6, Math.abs(k) * 16);
    }
    const w = Math.max(1, Math.round(9 / t.step));
    let sum = 0;
    for (let i = -w; i <= w; i++) sum += raw[(i + N) % N];
    for (let i = 0; i < N; i++) { out[i] = sum / (2 * w + 1); sum += raw[(i + w + 1) % N] - raw[(i - w + N) % N]; }
    return (s) => t.at(out, s);
  }

  *_buildRibbons() {
    const low = this.quality === 'low';
    const T = this.track;
    const trail = yield* this._ribbon(this.trail, RIBBON_HALF, low ? 14 : 24, low ? 1.0 : 0.6, { lineFn: this._racingLine() });
    const hill = yield* this._ribbon(T.hill, 7.5, low ? 10 : 14, low ? 1.2 : 0.8, { lineFn: () => 0 });
    const creek = yield* this._ribbon(T.creek, T.creekHW + 6, low ? 10 : 16, low ? 1.4 : 0.9, {
      s0: 1, s1: T.creek.length - 1,
      // the loop's own ribbon owns the ford: don't stack two ribbons there
      skip: (x, z) => { const q = this.trail.nearest(x, z, {}); return !!q && Math.abs(q.d) < RIBBON_HALF - 0.4; },
    });
    return { trail, hill, creek };
  }

  /** High-res patch over the jump park. */
  *_buildPark() {
    const R = this.track.parkRect, m = 4;
    const cell = this.quality === 'low' ? 1.2 : 0.7;
    const nx = Math.ceil((R.x1 - R.x0 + 2 * m) / cell) + 1, nz = Math.ceil((R.z1 - R.z0 + 2 * m) / cell) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), spl = new Float32Array(nx * nz * 4), uv = new Float32Array(nx * nz * 2);
    const hs = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (i === 0 && j % 32 === 0) yield;
      const X = R.x0 - m + i * cell, Z = R.z0 - m + j * cell, k = j * nx + i;
      let h = this.height(X, Z) + 0.012;
      if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) h -= 0.5;
      pos[k * 3] = X; pos[k * 3 + 1] = h; pos[k * 3 + 2] = Z; hs[k] = h;
      uv[k * 2] = 99;
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let p = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    const nrm = terrainNormals(pos, nx);
    World._fixEdgeNormals(nrm, nz, nx, { rowsToo: true });
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (i === 0 && j % 32 === 0) yield;
      const k = j * nx + i;
      const i0 = Math.max(0, i - 3), i1 = Math.min(nx - 1, i + 3), j0 = Math.max(0, j - 3), j1 = Math.min(nz - 1, j + 3);
      const conc = ((hs[j * nx + i0] + hs[j * nx + i1] + hs[j0 * nx + i] + hs[j1 * nx + i]) / 4 - hs[k]);
      const ao = 1 - clamp(conc * 0.3, 0, 0.2) + clamp(-conc * 0.1, 0, 0.05);
      this._groundAttrs(pos[k * 3], pos[k * 3 + 2], hs[k], nrm[k * 3 + 1], ao, col, spl, k * 3, k * 4);
    }
    yield;
    return { pos, uv, idx, nrm, col, spl };
  }

  // ───────────────────────── water ─────────────────────────
  _buildWater() {
    const T = this.track, c = T.creek;
    const nT = this.misc.waterN;
    nT.repeat.set(1, 1);
    const water = new THREE.MeshStandardMaterial({
      color: 0x2e4a40, roughness: 0.09, metalness: 0.0, transparent: true, opacity: 0.80,
      normalMap: nT, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.8, depthWrite: false,
    });
    this.haze.material(water);
    this.waterMat = water;
    // creek surface ribbon
    {
      const step = 1.5, half = T.creekHW + 2.2;
      const rows = Math.floor((c.length - 2) / step) + 1;
      const pos = [], uv = [], idx = [];
      const smp = {};
      for (let r = 0; r < rows; r++) {
        const s = 1 + r * step;
        c.sample(s, smp);
        const y = c.at(T.creekLevel, s);
        const rx = Math.sin(smp.heading), rz = Math.cos(smp.heading);
        for (const d of [-half, 0, half]) {
          const X = smp.x + rx * d, Z = smp.z + rz * d;
          pos.push(X, y, Z); uv.push(X / 6, Z / 6);
        }
      }
      for (let r = 0; r < rows - 1; r++) for (let k = 0; k < 2; k++) {
        const a = r * 3 + k, b = a + 1, cc = a + 3, d = cc + 1;
        idx.push(a, cc, b, b, cc, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      if (geo.attributes.normal.getY(1) < 0) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const tmp = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = tmp; } geo.computeVertexNormals(); }
      const mesh = new THREE.Mesh(geo, water);
      mesh.name = 'creek-water';
      mesh.renderOrder = 3;
      this.group.add(mesh);
    }
    // puddles on the trail (mud bog)
    const pm = new THREE.MeshStandardMaterial({ color: 0x3b3124, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.88, normalMap: nT, normalScale: new THREE.Vector2(0.15, 0.15), envMapIntensity: 1.2, depthWrite: false });
    pm.polygonOffset = true; pm.polygonOffsetFactor = -4; pm.polygonOffsetUnits = -8;
    this.haze.material(pm);
    this.puddleMat = pm;
    pm.vertexColors = true; // rgba: shoreline fade
    pm.side = THREE.DoubleSide;
    for (const F of this.features) {
      if (!F.puddle || F.water) continue;
      // a grid over the puddle's ellipse; the water sits at one level that fills the low part of
      // the dip and fades out on the shore, so it never hangs in the air over a sloped / banked trail
      const mid = this.trail.sample(F.s0 + F.len / 2);
      const hw = this.trail.at(this.track.hw, F.s0 + F.len / 2);
      const ax = F.len * 0.55, az = hw * 1.0;
      const fx = Math.cos(mid.heading), fz = -Math.sin(mid.heading), rx = Math.sin(mid.heading), rz = Math.cos(mid.heading);
      const NX = 28, NZ = 14;
      const pos = new Float32Array((NX + 1) * (NZ + 1) * 3), col = new Float32Array((NX + 1) * (NZ + 1) * 4), uv = new Float32Array((NX + 1) * (NZ + 1) * 2);
      const g = new Float32Array((NX + 1) * (NZ + 1)), e = new Float32Array((NX + 1) * (NZ + 1));
      let lo = Infinity;
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const a = (i / NX) * 2 - 1, b = (j / NZ) * 2 - 1, k = j * (NX + 1) + i;
        const x = mid.x + fx * a * ax + rx * b * az, z = mid.z + fz * a * ax + rz * b * az;
        pos[k * 3] = x; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 3; uv[k * 2 + 1] = z / 3;
        g[k] = this.heightNoBumps(x, z);
        e[k] = 1 - smoothstep(0.7, 1.0, Math.hypot(a, b));
        if (Math.hypot(a, b) < 0.6) lo = Math.min(lo, g[k]);
      }
      const level = lo + 0.15;
      const idx = [];
      for (let k = 0; k < g.length; k++) {
        pos[k * 3 + 1] = level;
        const wet = smoothstep(0.0, 0.07, level - g[k]);
        col[k * 4] = col[k * 4 + 1] = col[k * 4 + 2] = 1; col[k * 4 + 3] = wet * e[k];
      }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
        if (col[a * 4 + 3] + col[b * 4 + 3] + col[c * 4 + 3] + col[d * 4 + 3] <= 0) continue;
        idx.push(a, c, b, b, c, d);
      }
      if (!idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
      geo.setIndex(idx);
      const nrm = new Float32Array(g.length * 3);
      for (let k = 0; k < g.length; k++) nrm[k * 3 + 1] = 1;
      geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      const mesh = new THREE.Mesh(geo, pm);
      mesh.receiveShadow = true;
      mesh.name = 'puddle';
      mesh.renderOrder = 3;
      this.group.add(mesh);
      F.waterY = level;
    }
  }

  // ───────────────────────── rocks & logs ─────────────────────────
  _rockGeometry(seed, detail = 2) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const nz = makeNoise2D(seed);
    const p = g.attributes.position;
    const flat = 0.55 + (seed % 5) * 0.06;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let k = 1 + 0.3 * nz(x * 1.3 + y, z * 1.3 - y) + 0.12 * nz(x * 3.5 + 3, z * 3.5 + y * 2) + 0.05 * nz(x * 8, y * 8 + z);
      // a few planar facets (cleaved rock)
      const f = Math.max(0, x * 0.7 + y * 0.6 - 0.55);
      k -= f * 0.5;
      p.setXYZ(i, x * k, y * k * flat, z * k);
    }
    const ng = g.index ? g.toNonIndexed() : g;
    ng.computeVertexNormals();
    // vertex AO: lower = darker, plus mossy tops
    const pp = ng.attributes.position, n = ng.attributes.normal;
    const col = new Float32Array(pp.count * 3);
    for (let i = 0; i < pp.count; i++) {
      const y = pp.getY(i), ny = n.getY(i);
      const ao = 0.55 + 0.45 * smoothstep(-0.5, 0.6, y);
      const moss = smoothstep(0.65, 0.9, ny) * 0.5;
      col[i * 3] = ao * lerp(1, 0.72, moss); col[i * 3 + 1] = ao * lerp(1, 0.86, moss); col[i * 3 + 2] = ao * lerp(1, 0.55, moss);
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return ng;
  }

  _rockData() {
    const rng = mulberry32(this.seed * 5 + 17);
    const T = this.track;
    const geos = [this._rockGeometry(3), this._rockGeometry(8), this._rockGeometry(21), this._rockGeometry(34, 1)];
    const placements = [[], [], [], []];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    const tint = (k) => new THREE.Color().setRGB(0.62 + 0.14 * k, 0.6 + 0.12 * k, 0.56 + 0.1 * k);
    // embedded rocks (match collision bumps)
    for (const b of this.bumps) {
      if (b.type !== 'rock') continue;
      e.set(rng() * 0.4, rng() * 6.3, rng() * 0.4); q.setFromEuler(e);
      sc.set(b.R * 1.05, b.H * 1.6, b.R * 1.05);
      ps.set(b.x, b.base + b.H * 0.05, b.z);
      placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
    }
    const clearOf = (x, z, m) => {
      const tq = this.trail.nearest(x, z); if (tq && Math.abs(tq.d) < this.trail.at(T.hw, tq.s) + m) return false;
      const hq = T.hill.nearest(x, z); if (hq && Math.abs(hq.d) < T.hillHW + m) return false;
      const cq = T.creek.nearest(x, z); if (cq && Math.abs(cq.d) < T.creekHW + 1) return false;
      const R = T.parkRect; if (x > R.x0 - 6 && x < R.x1 + 6 && z > R.z0 - 6 && z < R.z1 + 6) return false;
      const S = T.startZone; if (x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1) return false;
      return true;
    };
    // boulders scattered off-trail (+ collision)
    for (let k = 0; k < 700; k++) {
      const a = rng() * Math.PI * 2, r = 40 + Math.sqrt(rng()) * 1600;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!clearOf(x, z, 5)) continue;
      const big = rng() < 0.15;
      const R = big ? 1.2 + rng() * 2.4 : 0.3 + rng() * 0.8;
      const y = this.heightNoBumps(x, z);
      e.set(rng() * 0.5, rng() * 6.3, rng() * 0.5); q.setFromEuler(e);
      sc.set(R, R * (0.6 + rng() * 0.5), R * (0.8 + rng() * 0.4));
      ps.set(x, y - R * 0.2, z);
      placements[big ? 3 : k % 3].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
      if (R > 0.55) this._addObstacle(x, z, R * 0.85, 'rock', { height: R * 0.9 });
    }
    // rock outcrops along the rocky climb and the hill climb edges, berm-side rocks
    const edgeRocks = (path, hwFn, s0, s1, every, chance, Rmin, Rmax) => {
      for (let s = s0; s < s1; s += every) {
        if (rng() > chance) continue;
        const p = path.sample(s);
        const side = rng() < 0.5 ? -1 : 1;
        const d = side * (hwFn(s) + 2.6 + rng() * 3.5);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        const R = Rmin + rng() * (Rmax - Rmin);
        e.set(rng() * 0.6, rng() * 6, rng() * 0.6); q.setFromEuler(e);
        sc.set(R, R * (0.55 + rng() * 0.35), R * (0.8 + rng() * 0.3));
        ps.set(x, this.heightNoBumps(x, z) - R * 0.2, z);
        placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
        if (R > 0.55) this._addObstacle(x, z, R * 0.8, 'rock', { height: R * 0.75 });
      }
    };
    const rs = T.sections.find((S) => S.id === 'rocks');
    if (rs) edgeRocks(this.trail, (s) => this.trail.at(T.hw, s), rs.s0 - 10, rs.s1 + 20, 3, 0.8, 0.4, 1.3);
    edgeRocks(T.hill, () => T.hillHW, T.hill.length * 0.35, T.hill.length, 4, 0.7, 0.4, 1.4);
    for (let s = 0; s < this.trail.length; s += 9) {
      const bank = this.trail.at(T.bank, s);
      if (Math.abs(bank) < 0.15 || rng() < 0.5) continue;
      const p = this.trail.sample(s);
      const d = Math.sign(bank) * (this.trail.at(T.hw, s) + 4.2 + rng() * 3);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      const R = 0.3 + rng() * 0.45;
      e.set(rng(), rng() * 6, rng()); q.setFromEuler(e);
      sc.set(R, R * 0.7, R);
      ps.set(x, this.heightNoBumps(x, z) - R * 0.15, z);
      placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng()) });
    }
    // creek: stones in the stream bed
    for (let s = 2; s < T.creek.length - 2; s += 2.2) {
      if (rng() < 0.4) continue;
      const p = T.creek.sample(s), d = (rng() * 2 - 1) * (T.creekHW + 1.5);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      const tq = this.trail.nearest(x, z); if (tq && Math.abs(tq.d) < this.trail.at(T.hw, tq.s) + 1) continue;
      const R = 0.15 + rng() * 0.35;
      e.set(rng(), rng() * 6, rng()); q.setFromEuler(e);
      sc.set(R, R * 0.55, R);
      ps.set(x, this.heightNoBumps(x, z) - R * 0.1, z);
      placements[Math.floor(rng() * 3)].push({ m: m4.compose(ps, q, sc).clone(), c: tint(rng() * 0.6) });
    }
    // logs & roots
    const logGeos = [], rootGeos = [], rootRng = mulberry32(this.seed * 5 + 91); // own stream: the logs below are colliders
    const bark = CELL.BARK_A;
    for (const b of this.bumps) {
      if (b.type !== 'log') continue;
      const len = Math.hypot(b.x1 - b.x0, b.z1 - b.z0);
      if (b.kind === 'root') { rootGeos.push(this._rootGeometry(b, len, rootRng)); continue; }
      const g = new THREE.CylinderGeometry(b.rad, b.rad * 1.08, len, 14, 1, false);
      const dir = new THREE.Vector3(b.x1 - b.x0, 0, b.z1 - b.z0).normalize();
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      g.translate((b.x0 + b.x1) / 2, b.base + b.rad, (b.z0 + b.z1) / 2);
      logGeos.push(prep(g, 0xffffff, bark));
    }
    // a few fallen logs lying in the forest / meadows (scenery, collision)
    for (let k = 0; k < 60; k++) {
      const a = rng() * Math.PI * 2, r = 60 + Math.sqrt(rng()) * 900;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!clearOf(x, z, 4)) continue;
      const len = 3 + rng() * 5, rad = 0.14 + rng() * 0.16, ang = rng() * Math.PI;
      const g = new THREE.CylinderGeometry(rad, rad * 1.15, len, 12);
      g.rotateZ(Math.PI / 2); g.rotateY(ang);
      g.translate(x, this.heightNoBumps(x, z) + rad * 0.7, z);
      logGeos.push(prep(g, 0xe6e0d8, bark));
      // capsule along the log (the cylinder's axis is rotated from +X by ang about +Y)
      const hx = Math.cos(ang) * (len / 2 - rad), hz = -Math.sin(ang) * (len / 2 - rad);
      this._addObstacle(x, z, rad * 1.1, 'log', { shape: 'capsule', ax: x - hx, az: z - hz, bx: x + hx, bz: z + hz, height: rad * 1.9 });
    }
    return { geos, placements, logs: merge([...logGeos, ...rootGeos]) };
  }

  /** A root across the trail: half-round ridge over the collision line, sunk into the soil at both ends. */
  _rootGeometry(b, len, rng) {
    const N = 10, M = 4, pos = [], uv = [], idx = [], [u0, v0, u1, v1] = CELL.BARK_A;
    const ux = (b.x1 - b.x0) / len, uz = (b.z1 - b.z0) / len, a = rng() * 6.3, w = 2 + rng() * 2;
    for (let i = 0; i <= N; i++) {
      const t = i / N, end = Math.min(1, Math.min(t, 1 - t) * 6), off = Math.sin(a + t * w) * b.rad * 0.7, r = b.rad * (0.55 + 0.45 * end) * (1 + 0.12 * Math.sin(a + i * 2.1));
      const cx = b.x0 + ux * len * t - uz * off, cz = b.z0 + uz * len * t + ux * off;
      for (let k = 0; k <= M; k++) {
        const q = (k / M) * Math.PI, dx = Math.cos(q) * r * 1.15, x = cx - uz * dx, z = cz + ux * dx;
        pos.push(x, this.heightNoBumps(x, z) - b.rad * (0.12 + 0.95 * (1 - end)) + Math.sin(q) * r * 1.02 - (k === 0 || k === M ? 0.03 : 0), z);
        uv.push(u0 + (u1 - u0) * (k / M) * 0.6, v0 + (v1 - v0) * t);
      }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const p = i * (M + 1) + k, n = p + M + 1; idx.push(p, p + 1, n, p + 1, n + 1, n); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return prep(g, 0xd8cec2);
  }

  _buildRocksAndLogs(data) {
    const { geos, placements, logs } = data ? {
      geos: data.geos.map(sceneryGeometry),
      placements: data.placements.map(sceneryInstances),
      logs: sceneryGeometry(data.logs),
    } : this._rockData();
    this._light();
    const rockMat = this.haze.material(new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.groundTex?.rock ?? null, vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.6 }));
    // Only the rendered copies are culled. Physics above always registers
    // every obstacle. Keep the larger outcrops out to the low-detail tree limit.
    this._rockBatches = [];
    placements.forEach((list, i) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geos[i], rockMat, list.length);
      if (this.quality === 'low') {
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
        im.frustumCulled = false;
        im.count = 0;
        this._rockBatches.push({ batch: new InstanceBatch(im, list), range2: (i === 3 ? 850 : 360) ** 2 });
      } else {
        list.forEach((it, j) => { im.setMatrixAt(j, it.m); im.setColorAt(j, it.c); });
      }
      im.castShadow = true; im.receiveShadow = true;
      im.name = 'rocks';
      this.group.add(im);
    });
    const barkMat = this.haze.material(new THREE.MeshStandardMaterial({ map: this.foliageTex ?? null, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    const lm = new THREE.Mesh(logs, barkMat);
    lm.castShadow = true; lm.receiveShadow = true; lm.name = 'logs';
    this.group.add(lm);
  }

  // ───────────────────────── trees ─────────────────────────
  _treeGeometries() { return treeGeometries(this.seed, this.quality === 'low'); }

  _placeTrees() {
    let rng = mulberry32(this.seed * 3 + 7);
    const T = this.track, t = this.trail;
    const lists = { pine: [], oak: [], birch: [] };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), e = new THREE.Euler();
    const grid = new Map();
    const fsec = T.sections.find((S) => S.id === 'forest');
    const ok = (x, z, minTrail) => {
      const tq = t.nearest(x, z);
      if (tq) {
        const hw = t.at(T.hw, tq.s), ad = Math.abs(tq.d);
        if (ad < hw + minTrail) return false;
        // PLAN §5.1: the inside of every corner tighter than R 40 m stays clear for 3 m (+ trunk)
        const k = t.at(t.kappa, tq.s);
        if (Math.abs(k) > 1 / 40 && Math.sign(tq.d) === -Math.sign(k) && ad < hw + 3.6) return false;
        // …and hairpins (R < 28 m) keep a run-off on the outside too: a rider who runs wide brushes
        // grass, not a trunk, and the chase camera does not end up inside a crown
        const kw = Math.max(Math.abs(k), Math.abs(t.at(t.kappa, tq.s - 8))), sk = Math.abs(k) >= Math.abs(t.at(t.kappa, tq.s - 8)) ? k : t.at(t.kappa, tq.s - 8);
        if (kw > 1 / 28 && Math.sign(tq.d) === Math.sign(sk) && ad < hw + 4.8) return false;
      }
      const hq = T.hill.nearest(x, z); if (hq && Math.abs(hq.d) < T.hillHW + 4) return false;
      const cq = T.creek.nearest(x, z); if (cq && Math.abs(cq.d) < T.creekHW + 2.5 && cq.s > 4) return false;
      const R = T.parkRect; if (x > R.x0 - 14 && x < R.x1 + 14 && z > R.z0 - 14 && z < R.z1 + 14) return false;
      const S = T.startZone; if (x > S.x0 - 10 && x < S.x1 + 10 && z > S.z0 - 10 && z < S.z1 + 10) return false;
      for (const c of T.checkpoints) if ((c.position.x - x) ** 2 + (c.position.z - z) ** 2 < 100) return false;
      return true;
    };
    const add = (x, z, species, s, near) => {
      const h = this.heightNoBumps(x, z);
      e.set((rng() - 0.5) * 0.06, rng() * 6.28, (rng() - 0.5) * 0.06); q.setFromEuler(e);
      sc.set(s * (0.9 + rng() * 0.2), s * (0.9 + rng() * 0.25), s * (0.9 + rng() * 0.2));
      ps.set(x, h - 0.2, z);
      const sh = 0.78 + rng() * 0.4;
      const c = species === 'birch' ? new THREE.Color(sh, sh, sh * 0.95) : new THREE.Color(sh * (0.92 + rng() * 0.16), sh, sh * (0.85 + rng() * 0.15));
      if (h > 760) return; // above the tree line of the range
      lists[species].push({ m: m4.compose(ps, q, sc).clone(), c, x, z });
      const r = species === 'oak' ? 3.2 * s : species === 'pine' ? 2.4 * s : 1.6 * s;
      const k = Math.floor(x / 12) * 73856093 ^ Math.floor(z / 12) * 19349663;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push({ x, z, r });
      if (near) this._addObstacle(x, z, (species === 'oak' ? 0.36 : species === 'pine' ? 0.26 : 0.17) * s, 'tree', { base: h, height: (species === 'oak' ? 9 : species === 'pine' ? 13 : 10) * s });
    };
    // forest single-track: dense trees close to the trail
    if (fsec) {
      for (let s = fsec.s0 - 30; s < fsec.s1 + 25; s += 1.3) {
        for (const side of [-1, 1]) {
          if (rng() < 0.45) continue;
          const p = t.sample(s);
          const hw = t.at(T.hw, s);
          const d = side * (hw + 1.5 + Math.pow(rng(), 1.4) * 22);
          const x = p.x + Math.sin(p.heading) * d + (rng() - 0.5) * 2, z = p.z + Math.cos(p.heading) * d + (rng() - 0.5) * 2;
          if (!ok(x, z, 2.05)) continue; // trunk surface ≥ half-width + 1.5 m (PLAN §5.1)
          const r = rng();
          add(x, z, r < 0.6 ? 'pine' : r < 0.82 ? 'oak' : 'birch', 0.75 + rng() * 0.55, true);
        }
      }
    }
    // birches along the creek
    for (let s = 6; s < T.creek.length; s += 3) {
      if (rng() < 0.5) continue;
      const p = T.creek.sample(s), side = rng() < 0.5 ? -1 : 1;
      const d = side * (T.creekHW + 3 + rng() * 9);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      if (!ok(x, z, 6)) continue;
      add(x, z, rng() < 0.7 ? 'birch' : 'oak', 0.7 + rng() * 0.5, true);
    }
    // the rest of the valley
    // Trees are colliders. Keep the same seed sequence and layout on every device.
    const nTry = 13000;
    for (let k = 0; k < nTry; k++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 1950;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const dens = fbm(this.noise, x / 260 + 9, z / 260 - 3, 3);
      if (dens < -0.02 + rng() * 0.25) continue;
      if (!ok(x, z, 7 + rng() * 5)) continue;
      // decided on the original relief: moving one accepted tree would reshuffle every collider after it
      const lay = (X, Z) => this.heightNoBumps(X, Z) - mountainHeight(X, Z) + this._layoutRelief(X, Z);
      const h = lay(x, z);
      if (h > 380 + rng() * 60) continue;
      const e = 0.5, gx = lay(x - e, z) - lay(x + e, z), gz = lay(x, z - e) - lay(x, z + e);
      if (2 * e / Math.hypot(gx, 2 * e, gz) < 0.8) continue;
      const rr = rng();
      const species = h > 60 || rr < 0.6 ? 'pine' : rr < 0.85 ? 'oak' : 'birch';
      add(x, z, species, 0.75 + rng() * 0.7, r < 1300);
    }
    // Closed forest on the slopes beyond the rideable valley. Appended after the original layout, from its own
    // random stream, so every tree above keeps its place.
    const orig = rng;
    rng = mulberry32(this.seed * 3 + 71);
    for (let k = 0; k < 17000; k++) {
      const a = rng() * Math.PI * 2, r = 500 + Math.sqrt(rng()) * 1750;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, u = rng(), w = rng(), q0 = rng();
      const dens = fbm(this.noise, x / 210 - 5, z / 210 + 8, 3) + 0.30 * smoothstep(650, 1500, r);
      if (dens < 0.10 + u * 0.16) continue;
      if (r < 700 && !ok(x, z, 12)) continue;
      add(x, z, w < 0.70 + 0.25 * smoothstep(900, 1700, r) ? 'pine' : w < 0.9 ? 'oak' : 'birch', 0.8 + q0 * 0.75, r < 1300);
    }
    rng = orig;
    this._treeLists = lists;
    this._treeGrid = grid;
    this.treeCount = lists.pine.length + lists.oak.length + lists.birch.length;
  }

  _buildTrees(data) {
    const geos = data ?? this._treeGeometries();
    const low = this.quality === 'low', lod = TREE_LOD[low ? 'low' : 'high'];
    // camera → rider view cut (VIEW_CUT_GLSL): off until the ride sets a target (setViewCut)
    this._cutU = { uCutA: { value: new THREE.Vector3() }, uCutB: { value: new THREE.Vector3() }, uCutP: { value: new THREE.Vector4(1.4, 1.8, 0.4, 0) } };
    this._treeU = { uLod: { value: new THREE.Vector4(lod.near - lod.band, lod.near, 0, 0) }, uTime: { value: 0 } };
    const base = { vertexColors: true, side: THREE.DoubleSide, roughness: 0.86, metalness: 0, envMapIntensity: 0.65 };
    const mat = new THREE.MeshStandardMaterial({ ...base, map: this.foliageTex ?? null, alphaTest: 0.42 });
    this._light();
    foliageAlphaFix(mat, low ? 1024 : 2048, 'thg-foliage-v6', this._cutU, (sh) => { nearTreeShader(sh, this._treeU); this.haze.apply(sh); });
    this.treeMat = mat;
    // the lens end of the view cut follows the camera actually rendering (after shake), every frame
    const lens = (r, sc, cam) => { if (cam && !cam.isOrthographicCamera) this._cutU.uCutA.value.setFromMatrixPosition(cam.matrixWorld); };
    const forest = (name, geo, material, list) => {
      const im = new THREE.InstancedMesh(data ? sceneryGeometry(geo) : geo, material, list.length);
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
      im.frustumCulled = false;
      im.count = 0;
      im.onBeforeRender = lens;
      im.name = name;
      this.group.add(im);
      return new InstanceBatch(im, list);
    };
    const pack = (list) => { const xz = new Float32Array(list.length * 2); list.forEach((it, j) => { xz[j * 2] = it.x; xz[j * 2 + 1] = it.z; }); return xz; };
    this._trees = [];
    const all = [];
    for (const key of SPECIES) {
      const list = this._treeLists[key];
      if (!list.length) continue;
      const near = forest(`trees-${key}-near`, geos[key].near, mat, list);
      near.mesh.castShadow = near.mesh.receiveShadow = true;
      this._trees.push({ key, n: list.length, xz: pack(list), near });
      // the quad is authored at unit size: the matrix carries the size of the species, so its bounds stay true
      const code = SPECIES.indexOf(key) * 4, size = new THREE.Vector3(TREE[key].half, TREE[key].height, TREE[key].half);
      for (const it of list) all.push({ ...it, m: it.m.clone().scale(size), c: new THREE.Color(it.c.r, it.c.g, it.c.b + code) });
    }
    // every far tree is one quad of the same atlas: one draw for all species (their shadows end before this band)
    const farMat = new THREE.MeshStandardMaterial({ ...base, map: this.treeTex ?? null, alphaTest: 0.42 });
    foliageAlphaFix(farMat, low ? 640 : 1280, 'thg-far-v3', this._cutU, (sh) => { sh.defines = { ...sh.defines, THG_FAR: '' }; farTreeShader(sh, this._treeU); this.haze.apply(sh); });
    this._farTrees = { n: all.length, xz: pack(all), far: forest('trees-far', geos.pine.far, farMat, all) };
    this._treeFocus = null;
    this._rebucketTrees(new THREE.Vector3(this.track.start.position.x, 0, this.track.start.position.z));
  }

  _rebucketTrees(focus) {
    // Both lists overlap by the fade band plus the 8 m the camera may move before the next call; the shaders
    // dither one level out while the other comes in.
    const lod = TREE_LOD[this.quality === 'low' ? 'low' : 'high'], slack = TREE_LOD.slack;
    const pass = (batch, { n, xz }, min2, max2) => {
      for (let i = 0; i < n; i++) {
        const d2 = (xz[i * 2] - focus.x) ** 2 + (xz[i * 2 + 1] - focus.z) ** 2;
        batch.setVisible(i, d2 >= min2 && d2 <= max2);
      }
      batch.flush();
    };
    for (const T of this._trees) pass(T.near, T, 0, (lod.near + slack) ** 2);
    pass(this._farTrees.far, this._farTrees, (lod.near - lod.band - slack) ** 2, lod.far ** 2);
    for (const { batch, range2 } of this._rockBatches) {
      for (let i = 0; i < batch.instances.length; i++) {
        const m = batch.instances[i].m.elements;
        batch.setVisible(i, (m[12] - focus.x) ** 2 + (m[14] - focus.z) ** 2 <= range2);
      }
      batch.flush();
    }
    this._treeFocus = { x: focus.x, z: focus.z };
  }

  // ───────────────────────── grass ─────────────────────────
  /** Grass and flower tufts: closed cover beside the trail, thinning outward; shape, colour and flowers by patches. */
  _grassData() {
    const rng = mulberry32(this.seed * 11 + 3);
    const T = this.track, low = this.quality === 'low';
    const count = low ? 46000 : 96000, spread = low ? 30 : 52, far = GRASS_FAR[low ? 'low' : 'high'];
    const matrices = new Float32Array(count * 16), colors = new Float32Array(count * 3);
    let n = 0;
    const smp = {}, tq = {}, Pd = T.paddockRect, Rk = T.parkRect;
    // Height and slope of the ground that is drawn: the ribbon beside the trail (2 m nodes are close enough), the
    // very triangles of the terrain grid beyond it. Nodes are shared, so a tuft costs no terrain evaluation.
    const nodes = new Map(), ground = [0, 0, 0], step = low ? 10.5 : 6.3;
    const sample = (x, z, C, tri) => {
      const u = x / C, v = z / C, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, half = C === 2 ? 0 : 1;
      const node = (di, dj) => { const k = ((i + di + 4096) * 8192 + j + dj + 4096) * 2 + half; let h = nodes.get(k); if (h === undefined) nodes.set(k, h = this.heightNoBumps((i + di) * C, (j + dj) * C)); return h; };
      const h10 = node(1, 0), h01 = node(0, 1);
      if (tri && a + b < 1) { const h = node(0, 0); ground[1] = (h10 - h) / C; ground[2] = (h01 - h) / C; ground[0] = h + (h10 - h) * a + (h01 - h) * b; }
      else if (tri) { const h = node(1, 1); ground[1] = (h - h01) / C; ground[2] = (h - h10) / C; ground[0] = h + (h01 - h) * (1 - a) + (h10 - h) * (1 - b); }
      else { const h = node(0, 0), k = node(1, 1); ground[1] = ((h10 - h) * (1 - b) + (k - h01) * b) / C; ground[2] = ((h01 - h) * (1 - a) + (k - h10) * a) / C; ground[0] = (h + (h10 - h) * a) * (1 - b) + (h01 + (k - h01) * a) * b; }
    };
    const put = (x, z, edge, dist) => {
      if (x > Pd.x0 - 2 && x < Pd.x1 + 2 && z > Pd.z0 - 2 && z < Pd.z1 + 2) return;
      if (x > Rk.x0 - 1 && x < Rk.x1 + 1 && z > Rk.z0 - 1 && z < Rk.z1 + 1) return;
      const a = rng(), r1 = rng(), r2 = rng(), r3 = rng();
      const shade = this._treeShade(x, z);
      if (shade > 0.16 && r3 < 0.9) return;
      let q = T.creek.nearest(x, z, tq);
      if (q && Math.abs(q.d) < T.creekHW + 2.6) return;
      q = T.hill.nearest(x, z, tq);
      if (q && Math.abs(q.d) < T.hillHW + 0.6) return;
      if (this._patch(x, z) > 0.25 + 0.4 * r3) return;
      // kinds: 0 tall grass, 1 short grass, 2 yellow flowers, 3 white and violet flowers
      const meadow = fbm(this.noise2, x / 47, z / 47, 2), bloom = this.noise(x / 21 + 40, z / 21);
      let kind = meadow + (r1 - 0.5) * 0.7 > 0.02 ? 0 : 1;
      if (edge < 0.3 && r1 < 0.8) kind = 1;
      else if (shade < 0.1 && r2 < 0.22 + 1.3 * bloom) kind = this.noise2(x / 34, z / 34 + 9) + (r1 - 0.5) * 0.5 > 0 ? 2 : 3;
      const size = (kind === 0 ? 0.95 : kind === 1 ? 0.72 : 0.85) * (0.75 + 0.5 * r2) * (0.55 + 0.45 * smoothstep(0, 0.7, edge)), tall = size * (0.8 + 0.5 * a) * (0.9 + 0.35 * meadow);
      const yaw = r3 * 62.8, c = Math.cos(yaw) * size, d = Math.sin(yaw) * size, o = n * 16;
      sample(x, z, dist < RIBBON_HALF - 0.5 ? 2 : step, dist >= RIBBON_HALF - 0.5);
      const [h, sx, sz] = ground;
      if (sx * sx + sz * sz > 0.8) return;
      matrices[o] = c; matrices[o + 1] = sx * c - sz * d; matrices[o + 2] = -d; matrices[o + 5] = tall; matrices[o + 8] = d; matrices[o + 9] = sx * d + sz * c; matrices[o + 10] = c;
      matrices[o + 12] = x; matrices[o + 13] = h - 0.05; matrices[o + 14] = z; matrices[o + 15] = 1;
      // the same dry / lush patches as the ground tint (_groundAttrs)
      const dry = smoothstep(-0.05, 0.6, fbm(this.noise, x / 170 + 4, z / 170, 2) + 0.1 * meadow), k = (0.86 + 0.26 * r1) * (1 - 0.5 * shade);
      colors[n * 3] = k * lerp(0.92, 1.36, dry); colors[n * 3 + 1] = k * lerp(1.02, 1.12, dry); colors[n * 3 + 2] = k * lerp(0.9, 1.05, dry) + 4 * kind;
      n++;
    };
    let away = 99;
    const shared = [RIBBON_HALF, 26, 54].map((reach) => [reach, this._switchbacks(reach)]);
    const clear = (x, z) => { const q = this.trail.nearest(x, z, tq); away = q ? Math.abs(q.d) : 99; return q ? away - this.trail.at(T.hw, q.s) : 60; };
    for (let k = 0; k < count * 3 && n < count * 0.93; k++) {
      const s = rng() * this.trail.length;
      this.trail.sample(s, smp);
      const hw = this.trail.at(T.hw, s), side = rng() < 0.5 ? -1 : 1, off = hw + 0.5 + Math.pow(rng(), 1.6) * spread, d = side * off;
      const x = smp.x + Math.sin(smp.heading) * d, z = smp.z + Math.cos(smp.heading) * d;
      // the offset is already the clearance unless another part of the loop comes this close
      let e = off - hw;
      away = off;
      if ((shared.find(([reach]) => off < reach) ?? shared[2])[1](s)) e = clear(x, z);
      if (e < 0.5) continue;
      put(x, z, Math.min(1, (e - 0.3) / 3.5), away);
    }
    const S = T.startZone;
    for (let k = 0; k < count && n < count; k++) {
      const x = lerp(S.x0 - 40, S.x1 + 40, rng()), z = lerp(S.z0 - 70, S.z1 + 30, rng()), e = clear(x, z);
      if (e < 0.5) continue;
      put(x, z, Math.min(1, (e - 0.3) / 3.5), away);
    }
    // 24 m cells, each sorted by the order in which the shader thins the tufts out, so the part of a cell that
    // is already gone at its distance never reaches the vertex shader.
    const C = 24, cells = new Map(), keys = new Float64Array(n), Q = 2 ** 20, I = 2 ** 17;
    for (let i = 0; i < n; i++) {
      const X = matrices[i * 16 + 12], Z = matrices[i * 16 + 14], x = Math.floor(X / C), z = Math.floor(Z / C), key = x * 65536 + z;
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { x: x * C + C / 2, z: z * C + C / 2, n: 0, index: cells.size }));
      cell.n++;
      // cell, then rank, then tuft, packed in the 53 bits of a double: one native numeric sort orders everything
      keys[i] = (cell.index * Q + Math.floor(grassRank(X, Z) * Q)) * I + i;
    }
    keys.sort();
    const mats = new Float32Array(n * 16), cols = new Float32Array(n * 3), reach = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const i = keys[j] % I, o = i * 16, t = j * 16;
      for (let k = 0; k < 16; k++) mats[t + k] = matrices[o + k];
      for (let k = 0; k < 3; k++) cols[j * 3 + k] = colors[i * 3 + k];
      reach[j] = grassReach(Math.floor(keys[j] / I) % Q / Q, far); // falls along the cell
    }
    return { n, matrices: mats, colors: cols, reach, cells: Float64Array.from([...cells.values()].flatMap((c) => [c.x, c.z, c.n])) };
  }

  _buildGrass(data) {
    const low = this.quality === 'low', far = GRASS_FAR[low ? 'low' : 'high'];
    this._light();
    const mat = new THREE.MeshStandardMaterial({ map: this.misc?.grassBlades ?? null, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, envMapIntensity: 0.5, fog: false });
    const uni = (this._grassU = { uTime: { value: 0 }, uBike: { value: new THREE.Vector3(1e5, 0, 1e5) }, uFar: { value: far } });
    mat.onBeforeCompile = (sh) => { grassShader(sh, uni); this.haze.apply(sh); };
    mat.customProgramCacheKey = () => 'thg-grass-v6';
    const { matrices, colors, reach, cells } = data ?? this._grassData();
    const im = new THREE.InstancedMesh(grassGeometry(low), mat, matrices.length / 16);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(matrices.length / 16 * 3), 3);
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.name = 'grass';
    this.group.add(im);
    this.grass = im;

    // the tufts arrive grouped in cells, each cell sorted by how far its tufts reach
    this._grassCells = [];
    for (let k = 0, from = 0; k < cells.length; k += 3) {
      const to = from + cells[k + 2];
      this._grassCells.push({ x: cells[k], z: cells[k + 1], mats: matrices.subarray(from * 16, to * 16), cols: colors.subarray(from * 3, to * 3), reach: reach.subarray(from, to) });
      from = to;
    }
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this._cullGrass(this.track.start.position);
  }

  _cullGrass(focus) {
    const im = this.grass;
    // 12*sqrt(2) covers the cell corners, plus 8 m (and a little) before the next refresh.
    const margin = 12 * Math.SQRT2 + 8.5;
    let n = 0;
    for (const { x, z, mats, cols, reach } of this._grassCells) {
      const d = Math.hypot(x - focus.x, z - focus.z) - margin;
      if (d > reach[0]) continue;
      let lo = 0, hi = reach.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (reach[m] >= d) lo = m + 1; else hi = m; }
      im.instanceMatrix.array.set(lo === reach.length ? mats : mats.subarray(0, lo * 16), n * 16);
      im.instanceColor.array.set(lo === reach.length ? cols : cols.subarray(0, lo * 3), n * 3);
      n += lo;
    }
    im.count = n;
    for (const attr of [im.instanceMatrix, im.instanceColor]) {
      attr.clearUpdateRanges();
      if (n) attr.addUpdateRange(0, n * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  // ───────────────────────── track furniture ─────────────────────────
  _bannerLayout() {
    const W = 1024, H = 1024;
    const cells = [{ x: 0, y: 0, w: W, h: 128 }];
    for (let i = 1; i < this.track.checkpoints.length; i++) cells.push({ x: 0, y: 128 + (i - 1) * 64, w: W, h: 64 });
    return { W, H, cells, timer: { x: 0, y: H - 128, w: 512, h: 128 } };
  }

  _bannerAtlas() {
    // one canvas with all banner labels (gate + checkpoints); null in node
    if (typeof document === 'undefined') return null;
    const { W, H, timer } = this._bannerLayout();
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this._banner = { canvas: c, g: c.getContext('2d'), tex, timer };
    this._drawBanners();
    return this._banner;
  }

  /** The words on the arches, in the current language. */
  _drawBanners() {
    const { g } = this._banner, { cells } = this._bannerLayout(), T = this.track;
    this._banner.lang = lang;
    // row 0-1: gate banner (2 rows tall), rows 2..: checkpoints
    const draw = (r, text, sub, bg, fg) => {
      const { x, y, w, h } = r;
      g.fillStyle = bg; g.fillRect(x, y, w, h);
      // checker ends
      const cs = h / 4;
      for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) {
        g.fillStyle = (k + j) % 2 ? '#111' : '#f5f5f5';
        g.fillRect(x + k * cs, y + j * cs, cs, cs); g.fillRect(x + w - (k + 1) * cs, y + j * cs, cs, cs);
      }
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `900 ${Math.round(h * 0.56)}px "Arial Black", Arial, sans-serif`;
      g.fillText(text, x + w / 2, y + h * (sub ? 0.4 : 0.52));
      if (sub) { g.font = `700 ${Math.round(h * 0.22)}px Arial, sans-serif`; g.fillText(sub, x + w / 2, y + h * 0.82); }
    };
    const gate = cells[0];
    draw(gate, say('START · FINISH'), 'THUMPER VALLEY ENDURO', '#c41e1e', '#fff');
    for (let i = 1; i < T.checkpoints.length; i++) {
      const r = cells[i];
      draw(r, say('CHECKPOINT {n}', { n: i }), say(T.checkpoints[i].name).toUpperCase(), i % 2 ? '#1f4fa8' : '#e8701a', '#fff');
    }
  }

  /** Language changed (or the kept valley was drawn in the other one). */
  relabel() {
    if (!this._banner || this._banner.lang === lang) return;
    this._drawBanners();
    this._banner.tex.needsUpdate = true;
  }

  /** Update the timing board on the start gate (e.g. '1:23.4'). */
  setTimingText(text, sub = say('LAP TIME')) {
    const B = this._banner;
    if (!B) return;
    const { g, timer: r } = B;
    if (this._timerText === text + sub) return;
    this._timerText = text + sub;
    g.fillStyle = '#0b0c0e'; g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = '#ffb020'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 70px "Courier New", monospace';
    g.fillText(text, r.x + r.w / 2, r.y + r.h * 0.6);
    g.font = '700 22px Arial, sans-serif'; g.fillStyle = '#c8c8c8';
    g.fillText(sub, r.x + r.w / 2, r.y + 18);
    B.tex.needsUpdate = true;
  }

  /** Highlight a checkpoint arch: 'next' (glowing), 'done' (green), 'idle'. */
  setCheckpointState(index, state = 'idle') {
    const A = this.arches?.[index];
    if (!A) return;
    const m = A.mat;
    if (state === 'next') { m.color.copy(A.base); m.emissive.copy(A.base).multiplyScalar(0.55); }
    else if (state === 'done') { m.color.setRGB(0.2, 0.7, 0.25); m.emissive.setRGB(0.02, 0.12, 0.03); }
    else { m.color.copy(A.base); m.emissive.setRGB(0, 0, 0); }
  }

  // Layout uses the existing collision registry while placing bales. Keep the
  // relocatable placement records so the receiver can register props in order.
  _furnitureData(banners) {
    const meshes = [], obstacles = [];
    const addObstacle = (x, z, r, kind, options) => {
      const id = this._addObstacle(x, z, r, kind, options);
      const base = this.propReg.list[id].base;
      return obstacles.push([x, z, r, kind, { ...options, base }]) - 1;
    };
    let gatePos, baleItems;
    const T = this.track, t = this.trail;
    const rng = mulberry32(this.seed * 17 + 9);
    const plain = [];                     // merged vertex-coloured props
    const B = banners ? this._bannerLayout() : null;
    const bannerGeos = [];
    const bannerQuad = (w, h, cellRect) => {
      const g = new THREE.PlaneGeometry(w, h);
      if (B && cellRect) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i), v = uv.getY(i);
          uv.setXY(i, (cellRect.x + u * cellRect.w) / B.W, 1 - (cellRect.y + (1 - v) * cellRect.h) / B.H);
        }
      }
      return g;
    };
    const toWorld = (g, x, y, z, heading) => g.rotateY(heading).translate(x, y, z);
    // ── start / finish gate ──
    {
      const s = T.intS(0), p = t.sample(s), hw = t.at(T.hw, s) + 1.6;
      const y0 = this.heightNoBumps(p.x, p.z);
      const H = 6.4; // tall enough that the banner stays above the chase camera's view on the grid
      const parts = [];
      for (const side of [-1, 1]) {
        const lz = side * hw;
        // truss tower: 4 posts + braces
        for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) parts.push(boxAt(0.06, H, 0.06, a, H / 2, lz + b, 0xd8d8d8));
        for (let k = 0; k < 8; k++) {
          const y = 0.3 + k * 0.6;
          parts.push(boxAt(0.04, 0.85, 0.04, -0.25, y + 0.3, lz, 0xbdbdbd, 0, 0.62 * (k % 2 ? 1 : -1)));
          parts.push(boxAt(0.04, 0.85, 0.04, 0.25, y + 0.3, lz, 0xbdbdbd, 0, 0.62 * (k % 2 ? -1 : 1)));
        }
        parts.push(boxAt(0.8, 0.12, 0.8, 0, 0.06, lz, 0x333333));
      }
      // top beam truss
      for (const [a, b] of [[-0.25, H - 0.05], [0.25, H - 0.05], [-0.25, H - 1.45], [0.25, H - 1.45]]) parts.push(boxAt(0.06, 0.06, 2 * hw + 0.6, a, b, 0, 0xd8d8d8));
      const gateGeo = merge(parts);
      toWorld(gateGeo, p.x, y0, p.z, p.heading);
      plain.push(gateGeo);
      // banners both faces
      for (const face of [1, -1]) {
        const g = bannerQuad(2 * hw - 0.4, 1.3, B?.cells[0]);
        g.rotateY(face > 0 ? -Math.PI / 2 : Math.PI / 2).translate(-0.32 * face, H - 0.75, 0);
        toWorld(g, p.x, y0, p.z, p.heading);
        bannerGeos.push(g);
      }
      // timing board on top
      if (B) {
        const r = B.timer;
        for (const face of [1, -1]) {
          const g = bannerQuad(2.4, 0.6, r);
          g.rotateY(face > 0 ? -Math.PI / 2 : Math.PI / 2).translate(-0.3 * face, H + 0.45, 0);
          toWorld(g, p.x, y0, p.z, p.heading);
          bannerGeos.push(g);
        }
        plain.push(toWorld(merge([boxAt(0.5, 0.75, 2.6, 0, H + 0.45, 0, 0x1a1a1a)]), p.x, y0, p.z, p.heading));
      }
      // start line (white painted strip on the ground) — thin boxes following the ground
      for (let k = -6; k <= 6; k++) {
        const d = (k / 6) * (hw - 1.2);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        plain.push(toWorld(boxAt(0.25, 0.03, (hw - 1.2) / 6 + 0.05, 0, 0, 0, 0xf2f2f2), x, this.height(x, z) + 0.01, z, p.heading));
      }
      for (const side of [-1, 1]) addObstacle(p.x + Math.sin(p.heading) * side * hw, p.z + Math.cos(p.heading) * side * hw, 0.45, 'gate');
      gatePos = [p.x, y0, p.z];
    }
    // ── checkpoint arches (inflatable) + flag pairs ──
    for (let i = 1; i < T.checkpoints.length; i++) {
      const cp = T.checkpoints[i];
      const s = T.intS(cp.s), p = t.sample(s);
      const hw = t.at(T.hw, s) + 1.3;
      const y0 = Math.min(this.heightNoBumps(p.x + Math.sin(p.heading) * hw, p.z + Math.cos(p.heading) * hw), this.heightNoBumps(p.x - Math.sin(p.heading) * hw, p.z - Math.cos(p.heading) * hw));
      const R = hw;
      // Torus in XY plane, rotated to span the track in local Z.
      meshes.push({
        kind: 'arch', index: i, geometry: new THREE.TorusGeometry(R, 0.34, 12, 40, Math.PI),
        position: [p.x, y0 - 0.15, p.z], heading: p.heading + Math.PI / 2,
      });
      // banner on the arch (both faces)
      for (const face of [1, -1]) {
        const g = bannerQuad(Math.min(2 * R - 1.2, 5.2), 0.62, B?.cells[i]);
        g.rotateY(face > 0 ? -Math.PI / 2 : Math.PI / 2).translate(-0.36 * face, R - 0.05, 0);
        toWorld(g, p.x, y0 - 0.15, p.z, p.heading);
        bannerGeos.push(g);
      }
      // base weights / feet
      for (const side of [-1, 1]) {
        const x = p.x + Math.sin(p.heading) * side * R, z = p.z + Math.cos(p.heading) * side * R;
        plain.push(toWorld(boxAt(0.9, 0.25, 0.9, 0, 0.12, 0, 0x2b2b2b), x, this.heightNoBumps(x, z), z, p.heading));
        addObstacle(x, z, 0.5, 'arch');
      }
    }
    // ── course tape on stakes ──
    {
      const stakes = [], tape = [];
      const skip = (sp, side) => {
        if (Math.abs(((sp + T.length / 2) % T.length) - T.length / 2) < 14) return true; // gate
        const sec = T.sectionAt(sp / T.length);
        if (sec.kind === 'forest' || sec.kind === 'gravel' || sec.kind === 'water') return true;
        const ds = (a) => Math.abs(((sp - a) % T.length + T.length * 1.5) % T.length - T.length / 2);
        if (ds(T.hillClimb.junctionU * T.length) < 16 && side < 0) return true;
        if (ds(T.pubS(T.creekCrossS)) < 12) return true;
        if (sec.id === 'start' && side < 0 && ds(T.length - 45) < 26) return true;       // paddock access
        if (sec.id === 'start' && side < 0 && ds(70) < 30) return true;                  // jump park access
        for (const c of T.checkpoints) if (ds(c.s) < 3) return true;
        return false;
      };
      const tapeY = 0.82, stakeH = 1.0;
      for (const side of [-1, 1]) {
        let prev = null;
        for (let sp = 0; sp < T.length; sp += 6) {
          if (skip(sp, side)) { prev = null; continue; }
          const s = T.intS(sp), p = t.sample(s);
          const hw = t.at(T.hw, s), bank = t.at(T.bank, s);
          const lip = Math.abs(bank) > 0.06 && Math.sign(bank) === side ? 3.6 : 0;
          const d = side * (hw + 3.0 + lip);
          const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
          const y = this.heightNoBumps(x, z);
          stakes.push([x, y, z]);
          if (prev) {
            const [x0, y0, z0] = prev;
            const segs = 3;
            for (let k = 0; k < segs; k++) {
              const a = k / segs, b = (k + 1) / segs;
              const sag = (u) => 0.1 * 4 * u * (1 - u);
              const P0 = [lerp(x0, x, a), lerp(y0, y, a) + tapeY - sag(a), lerp(z0, z, a)];
              const P1 = [lerp(x0, x, b), lerp(y0, y, b) + tapeY - sag(b), lerp(z0, z, b)];
              tape.push([P0, P1, a, b]);
            }
          }
          prev = [x, y, z];
        }
      }
      // stakes: instanced
      const sg = merge([boxAt(0.035, stakeH, 0.035, 0, stakeH / 2 - 0.15, 0, 0xc9a56b), boxAt(0.05, 0.08, 0.05, 0, stakeH - 0.15, 0, 0xff6a00)]);
      const stakeMatrices = new Float32Array(stakes.length * 16);
      const m4 = new THREE.Matrix4();
      stakes.forEach(([x, y, z], i) => m4.makeTranslation(x, y, z).toArray(stakeMatrices, i * 16));
      meshes.push({ kind: 'stakes', geometry: sg, matrices: stakeMatrices });
      // tape ribbon
      const pos = [], uv = [], idx = [];
      let v = 0;
      for (const [P0, P1, a, b] of tape) {
        const w = 0.075;
        pos.push(P0[0], P0[1] - w / 2, P0[2], P1[0], P1[1] - w / 2, P1[2], P0[0], P0[1] + w / 2, P0[2], P1[0], P1[1] + w / 2, P1[2]);
        uv.push(a * 3, 0, b * 3, 0, a * 3, 1, b * 3, 1);
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        v += 4;
      }
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      tg.setIndex(idx);
      tg.computeVertexNormals();
      meshes.push({ kind: 'tape', geometry: tg });
    }
    // ── arrow boards before corners ──
    {
      const boards = { L: [], R: [] };
      let last = -100;
      for (let sp = 20; sp < T.length - 20; sp += 2) {
        const s = T.intS(sp);
        // total turn over the next 30 m
        let turn = t.at(t.heading, s + 40) - t.at(t.heading, s + 10);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        if (Math.abs(turn) < 0.85 || sp - last < 70) continue;
        const sec = T.sectionAt(sp / T.length);
        if (sec.kind === 'water') continue;
        last = sp;
        const right = turn < 0;
        const p = t.sample(s);
        const side = right ? -1 : 1; // board on the outside, facing the rider
        const d = side * (t.at(T.hw, s) + 3.4);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        boards[right ? 'R' : 'L'].push({ x, y: this.heightNoBumps(x, z), z, heading: p.heading });
      }
      const legs = [];
      for (const key of ['L', 'R']) {
        const list = boards[key];
        if (!list.length) continue;
        const g = new THREE.PlaneGeometry(1.1, 0.55).translate(0, 1.15, 0);
        if (key === 'L') { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
        // the board faces the oncoming rider: plane normal +z → face −x (towards the rider)
        g.rotateY(-Math.PI / 2);
        const matrices = new Float32Array(list.length * 16);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
        list.forEach((b, i) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.heading);
          m4.compose(ps.set(b.x, b.y, b.z), q, sc).toArray(matrices, i * 16);
          for (const o of [-0.4, 0.4]) legs.push(toWorld(boxAt(0.05, 1.2, 0.05, 0.02, 0.6, o, 0x6d5338), b.x, b.y, b.z, b.heading));
          addObstacle(b.x, b.z, 0.35, 'sign');
        });
        meshes.push({ kind: 'arrows', key, geometry: g, matrices });
      }
      if (legs.length) plain.push(merge(legs));
    }
    // ── hay bales on dangerous edges ──
    {
      const bales = [];
      baleItems = [];
      const bale = (x, z, heading, stack = 1) => {
        const yaw = heading + (rng() - 0.5) * 0.15;
        const first = bales.length, y0 = this.heightNoBumps(x, z);
        for (let k = 0; k < stack; k++) bales.push({ x, z, y: y0 + 0.25 + k * 0.48, heading: yaw });
        const obstacle = addObstacle(x, z, 0.26, 'bale', { shape: 'box', hx: 0.53, hz: 0.27, yaw, height: 0.48 * stack, knock: stack > 1 ? 0.4 : 0.3 });
        baleItems.push({ obstacle, first, stack, x, z, y0, yaw });
      };
      // outside of fast corners and where trees/rocks are close to the trail
      for (let sp = 10; sp < T.length; sp += 4) {
        const s = T.intS(sp);
        const sec = T.sectionAt(sp / T.length);
        const k = t.at(t.kappa, s), bank = t.at(T.bank, s);
        const hw = t.at(T.hw, s);
        const fast = Math.abs(k) > 1 / 40 && sec.speed >= 11 && sec.kind !== 'water';
        let danger = false;
        const p = t.sample(s);
        const side = k < 0 ? -1 : 1; // outside of the turn: left for right-handers
        const dOut = -side;
        for (let dd = hw + 2; dd < hw + 6 && !danger; dd += 1.5) {
          const x = p.x + Math.sin(p.heading) * dOut * dd, z = p.z + Math.cos(p.heading) * dOut * dd;
          if (this.collide(x, z, 0.6)) danger = true;
        }
        if (!(fast && danger) && !(fast && Math.abs(bank) > 0.2 && rng() < 0.12)) continue;
        if (sec.kind === 'forest') continue;
        const lip = Math.abs(bank) > 0.06 ? 3.6 : 0;
        const d = dOut * (hw + 2.4 + lip);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        if (this.collide(x, z, 0.8)) continue;
        bale(x, z, p.heading, rng() < 0.3 ? 2 : 1);
      }
      // forest: bales in front of trunks on the outside of corners
      for (const o of this.obstacles.slice()) {
        if (o.kind !== 'tree') continue;
        const q = t.nearest(o.x, o.z);
        if (!q) continue;
        const hw = t.at(T.hw, q.s);
        if (Math.abs(q.d) > hw + 2.4 || Math.abs(q.d) < hw + 0.8) continue;
        if (Math.abs(t.at(t.kappa, q.s)) < 1 / 30 || rng() < 0.5) continue;
        const p = t.sample(q.s), sd = Math.sign(q.d);
        const d = sd * (Math.abs(q.d) - 0.55);
        bale(p.x + Math.sin(p.heading) * d, p.z + Math.cos(p.heading) * d, p.heading);
      }
      // jump landings: bales on both sides
      for (const F of this.features) {
        if (!['tabletop', 'stepup'].includes(F.type)) continue;
        const s = F.s0 + F.len - 4, p = t.sample(s), hw = t.at(T.hw, s);
        for (const side of [-1, 1]) for (const ds of [0, 1.1]) {
          const d = side * (hw + 3.2);
          const pp = t.sample(s + ds);
          bale(pp.x + Math.sin(pp.heading) * d, pp.z + Math.cos(pp.heading) * d, pp.heading);
        }
      }
      // around the gate towers
      {
        const s = T.intS(0), p = t.sample(s), hw = t.at(T.hw, s) + 1.6;
        for (const side of [-1, 1]) for (const o of [-1.2, 1.2]) {
          const d = side * (hw - 0.9);
          bale(p.x + Math.cos(p.heading) * o + Math.sin(p.heading) * d, p.z - Math.sin(p.heading) * o + Math.cos(p.heading) * d, p.heading);
        }
      }
      if (bales.length) {
        const g = roundedBox(1.05, 0.48, 0.52, 0.07, 2);
        const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i));
        const matrices = new Float32Array(bales.length * 16);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
        bales.forEach((b, i) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.heading);
          m4.compose(ps.set(b.x, b.y, b.z), q, sc).toArray(matrices, i * 16);
        });
        meshes.push({ kind: 'bales', geometry: g, matrices });
      }
    }
    // ── marker posts along the fire road & hill climb ──
    {
      const posts = [];
      const fr = T.sections.find((S) => S.id === 'fireroad');
      if (fr) for (let s = fr.s0; s < fr.s1; s += 25) for (const side of [-1, 1]) {
        const p = t.sample(s), d = side * (t.at(T.hw, s) + 2.6);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        posts.push(toWorld(merge([boxAt(0.1, 1.1, 0.1, 0, 0.45, 0, 0xe9e5dc), boxAt(0.105, 0.12, 0.105, 0, 0.82, 0, side > 0 ? 0xd92020 : 0xf0f0f0)]), x, this.heightNoBumps(x, z), z, p.heading));
      }
      const h = T.hill;
      for (let s = 8; s < h.length; s += 20) for (const side of [-1, 1]) {
        const p = h.sample(s), d = side * (T.hillHW + 2.2);
        const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
        posts.push(toWorld(merge([boxAt(0.05, 1.0, 0.05, 0, 0.4, 0, 0xc9a56b), boxAt(0.02, 0.3, 0.4, 0, 0.75, 0.2, 0xffd400)]), x, this.heightNoBumps(x, z), z, p.heading));
      }
      // hill-climb summit flag
      {
        const top = T.hillClimb.top;
        posts.push(merge([cylAt(0.04, 0.05, 5, top.x + 3, top.y + 2.5, top.z, 0xdddddd), boxAt(0.02, 0.9, 1.4, top.x + 3, top.y + 4.5, top.z + 0.7, 0xd92020)]));
      }
      if (posts.length) plain.push(merge(posts));
    }
    plain.push(rusticGeometry(this, addObstacle));
    if (plain.length) meshes.push({ kind: 'props', geometry: merge(plain) });
    if (bannerGeos.length && B) meshes.push({ kind: 'banners', geometry: merge(bannerGeos.map(g => g.index ? g.toNonIndexed() : g)) });
    return { meshes, obstacles, gatePos, baleItems };
  }

  _buildFurniture(prepared) {
    const atlas = this._bannerAtlas();
    const firstProp = this.obstacles.length;
    // Prepared buffers include the browser banner geometry. Headless builds
    // assemble their usual untextured layout locally.
    const data = prepared && atlas ? prepared : this._furnitureData(!!atlas);
    const ids = data === prepared
      ? data.obstacles.map(args => this._addObstacle(...args))
      : this.obstacles.slice(firstProp).map(o => o.id);
    this.gatePos = new THREE.Vector3(...data.gatePos);
    this.arches = [null];
    this.baleCount = 0;
    if (atlas) this.setTimingText('0:00.0', 'THUMPER VALLEY');

    const materials = {
      stakes: { vertexColors: true, roughness: 0.8 },
      tape: { map: this.misc.tape, side: THREE.DoubleSide, roughness: 0.6 },
      arrows: { map: this.misc.arrow, roughness: 0.5, side: THREE.DoubleSide },
      bales: { map: this.misc.straw, roughness: 0.95 },
      props: { vertexColors: true, roughness: 0.7, metalness: 0.1 },
      banners: { map: atlas?.tex, roughness: 0.65, side: THREE.DoubleSide },
    };
    const names = { stakes: 'course-stakes', tape: 'course-tape', bales: 'hay-bales', props: 'track-props', banners: 'banners' };
    for (const { kind, geometry, matrices, index, position, heading, key } of data.meshes) {
      const geo = data === prepared ? furnitureGeometry(geometry) : geometry;
      const base = kind === 'arch' ? new THREE.Color(index % 2 ? 0x2357c4 : 0xf07a12) : null;
      const mat = new THREE.MeshStandardMaterial(base
        ? { color: base, roughness: 0.55, metalness: 0, emissive: 0x000000 }
        : materials[kind]);
      this.haze.material(mat);
      const mesh = matrices ? new THREE.InstancedMesh(geo, mat, matrices.length / 16) : new THREE.Mesh(geo, mat);
      if (matrices) mesh.instanceMatrix.array.set(matrices); // bales move during this ride
      mesh.name = kind === 'arch' ? `checkpoint-arch-${index}` : kind === 'arrows' ? `arrow-boards-${key}` : names[kind];
      mesh.castShadow = kind !== 'tape';
      mesh.receiveShadow = kind === 'arch' || kind === 'bales' || kind === 'props';
      if (kind === 'arch') {
        mesh.position.set(...position);
        mesh.rotation.y = heading;
        this.arches[index] = { mesh, mat, base };
      } else if (kind === 'bales') {
        mesh.frustumCulled = false; // knocked bales move beyond their original bounds
        this._baleFx = {
          im: mesh, active: [],
          items: new Map(data.baleItems.map(({ obstacle, ...item }) => {
            const id = ids[obstacle];
            return [id, { id, ...item }];
          })),
        };
        this.baleCount = mesh.count;
      }
      this.group.add(mesh);
    }
  }

  // ───────────────────────── paddock ─────────────────────────
  _paddockData() {
    const obstacles = [];
    const T = this.track, Pd = T.paddockRect;
    const plain = [], glass = [];
    const gy = (x, z) => this.heightNoBumps(x, z);
    const at = (g, x, z, yaw = 0, dy = 0) => g.rotateY(yaw).translate(x, gy(x, z) + dy, z);
    const cx = (Pd.x0 + Pd.x1) / 2, cz = (Pd.z0 + Pd.z1) / 2;
    // van: facing +x, parked along the back of the paddock
    const van = (x, z, yaw, color) => {
      const parts = [], gl = [];
      const L = 5.4, W = 2.0;
      const body = roundedBox(L - 1.0, 2.15, W, 0.14, 2).translate(-0.5, 1.35, 0);
      parts.push(prep(body, color));
      const cab = roundedBox(1.3, 1.25, W, 0.18, 2).translate(L / 2 - 0.85, 0.95, 0);
      parts.push(prep(cab, color));
      // bonnet slope + windscreen
      const ws = new THREE.PlaneGeometry(1.6, 0.95).rotateY(Math.PI / 2).rotateZ(-0.5).translate(L / 2 - 0.95, 1.95, 0);
      gl.push(prep(ws, 0x223038));
      for (const sd of [-1, 1]) {
        gl.push(prep(new THREE.PlaneGeometry(0.8, 0.62).rotateY(sd > 0 ? 0 : Math.PI).translate(L / 2 - 1.45, 1.92, sd * (W / 2 + 0.005)), 0x223038));
        parts.push(boxAt(0.02, 1.7, 0.01, -0.2, 1.35, sd * (W / 2 + 0.006), 0x9a9a9a)); // sliding-door seam
        parts.push(boxAt(0.2, 0.12, 0.25, L / 2 - 1.55, 1.95, sd * (W / 2 + 0.1), 0x222222)); // mirror
      }
      parts.push(boxAt(0.22, 0.28, W + 0.04, L / 2 - 0.15, 0.45, 0, 0x2a2a2a)); // bumper
      parts.push(boxAt(0.22, 0.28, W + 0.04, -L / 2 + 0.55, 0.45, 0, 0x2a2a2a));
      for (const sd of [-1, 1]) parts.push(boxAt(0.05, 0.16, 0.3, L / 2 - 0.2, 0.85, sd * 0.7, 0xfff4d0)); // lights
      parts.push(boxAt(0.05, 0.5, 1.9, L / 2 - 0.24, 0.85, 0, 0x1c1c1c)); // grille
      parts.push(boxAt(3.6, 0.06, 1.8, -0.6, 2.47, 0, 0x333333)); // roof rack
      for (const [wx, wz] of [[L / 2 - 1.2, 1], [L / 2 - 1.2, -1], [-L / 2 + 1.25, 1], [-L / 2 + 1.25, -1]]) {
        parts.push(cylAt(0.36, 0.36, 0.26, wx, 0.36, wz * (W / 2 - 0.1), 0x1a1a1a, 16, Math.PI / 2));
        parts.push(cylAt(0.2, 0.2, 0.27, wx, 0.36, wz * (W / 2 - 0.1), 0xb0b0b0, 12, Math.PI / 2));
      }
      // team stripe
      for (const sd of [-1, 1]) parts.push(boxAt(L - 1.2, 0.22, 0.01, -0.4, 1.2, sd * (W / 2 + 0.008), 0xd22020));
      plain.push(at(merge(parts), x, z, yaw));
      glass.push(at(merge(gl), x, z, yaw));
      obstacles.push([x - Math.cos(yaw) * 0.2, z + Math.sin(yaw) * 0.2, 1, 'van', { shape: 'box', hx: 2.75, hz: 1.05, yaw, height: 2.5 }]);
    };
    van(Pd.x0 + 12, Pd.z0 + 4, 0, 0xf2f2f2);
    van(Pd.x0 + 30, Pd.z0 + 4, 0, 0x2a4f9c);
    // gazebo tents
    const tent = (x, z, size, color, yaw = 0) => {
      const parts = [];
      const h = 2.3, s = size / 2;
      for (const [a, b] of [[-s, -s], [s, -s], [-s, s], [s, s]]) parts.push(boxAt(0.05, h, 0.05, a, h / 2, b, 0xcfcfcf));
      const roof = new THREE.ConeGeometry(size * 0.72, 0.9, 4, 1).rotateY(Math.PI / 4).translate(0, h + 0.45, 0);
      parts.push(prep(roof, color));
      for (const [a, b, w, d] of [[0, -s, size, 0.02], [0, s, size, 0.02], [-s, 0, 0.02, size], [s, 0, 0.02, size]]) parts.push(boxAt(w || 0.02, 0.32, d || 0.02, a, h - 0.12, b, color));
      plain.push(at(merge(parts), x, z, yaw));
      // the gazebo stands on four thin legs: ride under it (2.3 m), bump a leg
      for (const [a, b] of [[-s, -s], [s, -s], [-s, s], [s, s]]) {
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        obstacles.push([x + a * c + b * sn, z - a * sn + b * c, 0.06, 'tent', { height: h }]);
      }
    };
    tent(Pd.x0 + 12, cz + 6, 3, 0xd22020);
    tent(Pd.x0 + 30, cz + 6, 3, 0x2a4f9c);
    tent(Pd.x1 - 14, cz, 5, 0xf2f2f2);
    // workshop clutter under the tents
    const clutter = (x, z, accent) => {
      const parts = [];
      // bike stand (box stand) + tool chest + table + chairs + tyres + jerrycan
      parts.push(boxAt(0.36, 0.04, 0.36, 0, 0.42, 0, 0x2a2a2a), boxAt(0.04, 0.4, 0.36, -0.16, 0.2, 0, 0x2a2a2a), boxAt(0.04, 0.4, 0.36, 0.16, 0.2, 0, 0x2a2a2a));
      parts.push(boxAt(0.6, 0.9, 0.45, -1.0, 0.45, -1.0, 0xc01818), boxAt(0.62, 0.04, 0.47, -1.0, 0.92, -1.0, 0x333333));
      for (let k = 0; k < 4; k++) parts.push(boxAt(0.5, 0.02, 0.01, -1.0, 0.18 + k * 0.2, -0.77, 0xd0d0d0));
      parts.push(boxAt(1.4, 0.04, 0.7, 0.9, 0.74, -0.9, 0xe6e6e6));
      for (const [a, b] of [[0.3, -1.15], [1.5, -1.15], [0.3, -0.65], [1.5, -0.65]]) parts.push(boxAt(0.03, 0.72, 0.03, a, 0.36, b, 0x999999));
      for (const [a, b] of [[0.6, 0.9], [1.4, 0.8]]) {
        parts.push(boxAt(0.45, 0.04, 0.45, a, 0.45, b, accent), boxAt(0.45, 0.5, 0.04, a, 0.7, b + 0.22, accent));
        for (const o of [-0.2, 0.2]) parts.push(boxAt(0.02, 0.45, 0.5, a + o, 0.22, b, 0x555555, 0, 0.5));
      }
      for (let k = 0; k < 3; k++) {
        const g = new THREE.TorusGeometry(0.3, 0.1, 8, 16).rotateX(Math.PI / 2).translate(-1.1, 0.1 + k * 0.2, 0.9);
        parts.push(prep(g, 0x1b1b1b));
      }
      parts.push(boxAt(0.18, 0.45, 0.34, 0.2, 0.23, 1.25, 0xc81e1e));
      plain.push(at(merge(parts), x, z));
    };
    clutter(Pd.x0 + 12, cz + 6, 0x333333);
    clutter(Pd.x0 + 30, cz + 6, 0x1d3d7a);
    // parked dirt bikes on box stands (simple but correctly proportioned: 21"/18" wheels,
    // ~1.48 m wheelbase, raked fork, tall seat) in team colours
    const dirtBike = (x, z, yaw, color, { stand = true, dy = 0 } = {}) => {
      const parts = [];
      const lift = stand ? 0.07 : 0;
      const rF = 0.345, rR = 0.325, wb = 1.48, rake = 0.47;
      const wheel = (wx, r) => {
        parts.push(prep(new THREE.TorusGeometry(r - 0.045, 0.05, 8, 22).translate(wx, r + lift, 0), 0x161616));
        parts.push(prep(new THREE.TorusGeometry(r - 0.1, 0.012, 4, 22).translate(wx, r + lift, 0), 0xb8b8b8));
        parts.push(cylAt(0.05, 0.05, 0.14, wx, r + lift, 0, 0x9a9a9a, 10, Math.PI / 2));
        // laced spokes (crossing pairs)
        for (let k = 0; k < 9; k++) parts.push(boxAt(0.006, 2 * (r - 0.1), 0.006, wx, r + lift, (k % 2 ? 1 : -1) * 0.025, 0xa8a8a8, 0, 0, (k / 9) * Math.PI));
      };
      wheel(0, rR); wheel(wb, rF);
      const hy = rF + lift; // axle heights
      // fork: two legs from the axle up the steering axis
      const forkLen = 0.95;
      for (const sd of [-0.09, 0.09]) {
        const g = new THREE.CylinderGeometry(0.024, 0.026, forkLen, 8).translate(0, forkLen / 2, 0).rotateZ(rake).translate(wb, hy, sd);
        parts.push(prep(g, 0x1c1c1c));
      }
      const headX = wb - Math.sin(rake) * forkLen, headY = hy + Math.cos(rake) * forkLen;
      // handlebar
      parts.push(cylAt(0.011, 0.011, 0.8, headX - 0.03, headY + 0.08, 0, 0x3a3a3a, 6, Math.PI / 2));
      // frame: backbone, down tube, cradle, swingarm
      const tube = (x0, y0, x1, y1, r, c) => {
        const L = Math.hypot(x1 - x0, y1 - y0);
        const g = new THREE.CylinderGeometry(r, r, L, 6).rotateZ(-Math.atan2(x1 - x0, y1 - y0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
        parts.push(prep(g, c));
      };
      tube(headX, headY - 0.05, 0.42, headY - 0.12, 0.03, 0x2a2a2a);
      tube(headX, headY - 0.1, 0.72, 0.36 + lift, 0.028, 0x2a2a2a);
      tube(0.72, 0.36 + lift, 0.42, 0.34 + lift, 0.025, 0x2a2a2a);
      tube(0.42, 0.34 + lift, 0.42, headY - 0.12, 0.028, 0x2a2a2a);
      tube(0.42, 0.42 + lift, 0, rR + lift, 0.03, 0x8f8f8f); // swingarm
      // engine block + cylinder
      parts.push(prep(roundedBox(0.42, 0.34, 0.3, 0.05, 1).translate(0.62, 0.5 + lift, 0), 0x5a5a5a));
      parts.push(boxAt(0.16, 0.26, 0.2, 0.74, 0.76 + lift, 0, 0x6a6a6a, 0, 0, -0.25));
      // tank, seat, side panels, fenders, number plate
      parts.push(prep(roundedBox(0.52, 0.22, 0.34, 0.08, 2).translate(0.86, headY - 0.02, 0), color));
      parts.push(prep(roundedBox(0.78, 0.1, 0.26, 0.04, 1).translate(0.3, headY + 0.02, 0), 0x151515));
      parts.push(prep(roundedBox(0.34, 0.2, 0.32, 0.04, 1).translate(0.28, headY - 0.14, 0), 0xf2f2f2));
      parts.push(boxAt(0.62, 0.025, 0.14, -0.12, headY - 0.02, 0, color, 0, 0, -0.18)); // rear fender
      parts.push(boxAt(0.5, 0.02, 0.12, wb + 0.05, hy + rF + 0.12, 0, color, 0, 0, 0.12)); // front fender
      parts.push(boxAt(0.04, 0.24, 0.26, headX + 0.1, headY - 0.05, 0, 0xf2f2f2, 0, 0, -0.35)); // number plate
      // exhaust: header + silencer on the right
      tube(0.85, 0.62 + lift, 0.55, 0.45 + lift, 0.022, 0x8c8c8c);
      const sil = new THREE.CylinderGeometry(0.055, 0.05, 0.5, 10).rotateZ(Math.PI / 2 - 0.2).translate(0.02, headY - 0.18, 0.15);
      parts.push(prep(sil, 0xc8c8c8));
      if (stand) parts.push(boxAt(0.3, 0.45, 0.3, 0.55, 0.22, 0, 0x2a2a2a));
      plain.push(at(merge(parts).translate(-wb / 2, 0, 0), x, z, yaw, dy));
      obstacles.push([x, z, 0.8, 'bike']);
    };
    const bikeCols = [0xd22020, 0xffd400, 0x2a4f9c, 0xf2f2f2, 0xd22020, 0x2a4f9c];
    // two in front of each team tent, two more under the big tent
    dirtBike(Pd.x0 + 10.5, cz + 2.0, 0.4, bikeCols[0]);
    dirtBike(Pd.x0 + 14, cz + 2.4, -0.3, bikeCols[1]);
    dirtBike(Pd.x0 + 28.5, cz + 2.0, 0.25, bikeCols[2]);
    dirtBike(Pd.x0 + 32, cz + 2.4, -0.2, bikeCols[3]);
    dirtBike(Pd.x1 - 22, cz + 9, Math.PI / 2 + 0.2, bikeCols[4]);
    dirtBike(Pd.x1 - 26, cz + 9, Math.PI / 2 - 0.15, bikeCols[5]);
    // open trailer behind the white van with a bike strapped on it
    {
      const tx = Pd.x0 + 4.5, tz = Pd.z0 + 4;
      const parts = [boxAt(2.6, 0.08, 1.5, 0, 0.55, 0, 0x777777), boxAt(1.4, 0.06, 0.08, 1.95, 0.45, 0, 0x555555)];
      for (const sd of [-1, 1]) {
        parts.push(cylAt(0.28, 0.28, 0.18, 0.1, 0.28, sd * 0.85, 0x1a1a1a, 14, Math.PI / 2));
        parts.push(boxAt(0.7, 0.05, 0.25, 0.1, 0.6, sd * 0.85, 0x444444));
        parts.push(boxAt(2.6, 0.18, 0.04, 0, 0.68, sd * 0.75, 0x9a9a9a));
      }
      plain.push(at(merge(parts), tx, tz, 0));
      dirtBike(tx, tz, 0, 0xff6a00, { stand: false, dy: 0.59 });
    }
    // camping chairs & a cool box by the blue tent, a parasol by race control
    {
      const chair = (x, z, yaw, c) => plain.push(at(merge([
        boxAt(0.5, 0.04, 0.45, 0, 0.42, 0, c), boxAt(0.5, 0.5, 0.04, 0, 0.68, -0.22, c, 0, -0.2),
        ...[[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]].map(([a, b]) => boxAt(0.025, 0.44, 0.025, a, 0.21, b, 0x333333)),
      ]), x, z, yaw));
      chair(Pd.x0 + 33.5, cz + 7.5, 2.6, 0x1d3d7a); chair(Pd.x0 + 34.6, cz + 6.2, 2.0, 0x1d3d7a);
      chair(Pd.x0 + 15.5, cz + 7.5, 2.8, 0x333333);
      plain.push(at(merge([boxAt(0.6, 0.4, 0.38, 0, 0.2, 0, 0xffffff), boxAt(0.62, 0.08, 0.4, 0, 0.44, 0, 0x1d6fd0)]), Pd.x0 + 34, cz + 8.6, 0.3));
    }
    // race control table & chairs under the big tent
    plain.push(at(merge([boxAt(2.2, 0.05, 0.8, 0, 0.75, 0, 0xffffff), boxAt(2.1, 0.7, 0.03, 0, 0.38, 0.38, 0xd22020), boxAt(0.5, 0.35, 0.3, -0.4, 0.95, 0, 0x222222)]), Pd.x1 - 14, cz + 1));
    // feather flags
    const flag = (x, z, color) => {
      const parts = [cylAt(0.02, 0.025, 4.2, 0, 2.1, 0, 0x8a8a8a, 6)];
      const g = new THREE.PlaneGeometry(0.7, 3.0, 1, 6);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const yy = p.getY(i); p.setX(i, p.getX(i) + 0.35 + 0.12 * Math.sin((yy + 1.5) * 1.3) - 0.15 * ((yy + 1.5) / 3) ** 2); }
      g.translate(0, 2.55, 0);
      parts.push(prep(g, color));
      plain.push(at(merge(parts), x, z, rng() * 6.28));
    };
    const rng = mulberry32(this.seed + 808);
    [[Pd.x0 + 3, Pd.z1 - 1, 0xd22020], [Pd.x0 + 21, Pd.z1 - 1, 0xffd400], [Pd.x0 + 40, Pd.z1 - 1, 0x2a4f9c], [Pd.x1 - 4, Pd.z1 - 1, 0xd22020]].forEach(([x, z, c]) => flag(x, z, c));
    // portable toilet (of course)
    plain.push(at(merge([boxAt(1.1, 2.2, 1.1, 0, 1.1, 0, 0x2c6fc0), boxAt(1.2, 0.08, 1.2, 0, 2.24, 0, 0xe8e8e8), boxAt(0.02, 1.7, 0.8, 0.56, 0.95, 0, 0x255fa6)]), Pd.x1 - 3, Pd.z0 + 3));
    // traffic cones at the jump-park entrance
    const R = T.parkRect;
    for (let k = 0; k < 6; k++) {
      const x = lerp(R.x0 + 60, R.x0 + 110, k / 5), z = R.z1 + 6;
      plain.push(at(merge([prep(new THREE.ConeGeometry(0.16, 0.5, 12).translate(0, 0.27, 0), 0xff5a00), boxAt(0.34, 0.03, 0.34, 0, 0.015, 0, 0x222222), prep(new THREE.CylinderGeometry(0.09, 0.115, 0.08, 12).translate(0, 0.3, 0), 0xffffff)]), x, z));
    }
    // jump-park sign
    {
      const x = R.x0 + 85, z = R.z1 + 8;
      plain.push(at(merge([boxAt(0.1, 2.4, 0.1, 0, 1.2, -1.2, 0x6d5338), boxAt(0.1, 2.4, 0.1, 0, 1.2, 1.2, 0x6d5338), boxAt(0.08, 0.8, 2.8, 0, 2.1, 0, 0xffd400)]), x, z, Math.PI / 2));
    }
    // jump park: half-buried marker tyres around the edge, stakes at every take-off
    {
      const tyre = (x, z, c) => plain.push(at(prep(new THREE.TorusGeometry(0.33, 0.13, 6, 14).rotateX(Math.PI / 2), c), x, z, 0, 0.02));
      let k = 0;
      const edge = (x0, z0, x1, z1) => {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 9);
        for (let i = 0; i <= n; i++, k++) tyre(lerp(x0, x1, i / n), lerp(z0, z1, i / n), k % 2 ? 0xf2f2ee : 0xffc81e);
      };
      const m = 2;
      edge(R.x0 + m, R.z0 + m, R.x1 - m, R.z0 + m); edge(R.x0 + m, R.z1 - m, R.x1 - m, R.z1 - m);
      edge(R.x0 + m, R.z0 + m, R.x0 + m, R.z1 - m); edge(R.x1 - m, R.z0 + m, R.x1 - m, R.z1 - m);
      const stake = (x, z, c) => plain.push(at(merge([cylAt(0.03, 0.03, 1.2, 0, 0.6, 0, 0xf4f4f0, 6), boxAt(0.02, 0.22, 0.3, 0, 1.08, 0.15, c)]), x, z));
      for (const p of T.pads) {
        if (p.kind === 'berm') continue;
        const lx = p.kind === 'rollers' ? 0 : p.up;
        for (const sd of [-1, 1]) {
          const lz = sd * (p.hw + 2.2);
          // local (lx along heading, lz right) → world
          const x = p.x + lx * p.cos + lz * p.sin, z = p.z - lx * p.sin + lz * p.cos;
          stake(x, z, sd < 0 ? 0xff5a00 : 0x1e5fd0);
        }
      }
    }
    return { plain: merge(plain), glass: merge(glass), obstacles };
  }

  _buildPaddock(data) {
    const { plain, glass, obstacles } = data ?? this._paddockData();
    for (const obstacle of obstacles) this._addObstacle(...obstacle);
    const pm = new THREE.Mesh(data ? sceneryGeometry(plain) : plain, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }));
    this.haze.material(pm.material);
    pm.castShadow = true; pm.receiveShadow = true; pm.name = 'paddock';
    const gm = new THREE.Mesh(data ? sceneryGeometry(glass) : glass, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.6, side: THREE.DoubleSide }));
    this.haze.material(gm.material);
    gm.name = 'paddock-glass';
    this.group.add(pm, gm);
  }

  // ───────────────────────── sky & lights ─────────────────────────
  _buildSkyAndLights(renderer) {
    const L = LIGHT_PRESETS[this.presetName];
    const { sunDir, haze } = this;
    const rad = THREE.MathUtils.degToRad;
    const dome = () => skyMaterial({ map: this.skyTex ?? null, haze, sunDir, sunAz: rad(L.azim), sunEl: rad(L.elev), mapSunEl: rad(38), gain: L.skyGain, photo: !!this.skyTex });
    const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), dome());
    sky.name = 'sky';
    sky.frustumCulled = false;
    sky.renderOrder = 2; // after the solid world: only the visible part of the sky is shaded
    // remember the rendering camera: tree LOD follows the camera (trackside / free cams), not just the bike
    sky.onBeforeRender = (r, sc, cam) => { (this._camPos || (this._camPos = new THREE.Vector3())).setFromMatrixPosition(cam.matrixWorld); };
    this.sky = sky;
    this.group.add(sky);

    // Bike, rider and particles keep three's fog; the world itself uses this.haze.
    this.fogColor = new THREE.Color().fromArray(L.haze);
    this.fog = new THREE.Fog(this.fogColor, 80, 9000);

    if (renderer && this.PmremGenerator) {
      try {
        const pm = new this.PmremGenerator(renderer);
        const envScene = new THREE.Scene();
        const env = new THREE.Mesh(sky.geometry, dome());
        env.material.uniforms.uSunDir = { value: new THREE.Vector3(0, -1, 0) }; // the sun itself is the directional light
        env.frustumCulled = false;
        const gd = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color().fromArray(L.env) }));
        gd.position.y = -20;
        envScene.add(env, gd);
        this.envRT = pm.fromScene(envScene, 0.02, 1, 2000);
        this.envMap = this.envRT.texture;
        pm.dispose();
        env.material.dispose(); gd.geometry.dispose(); gd.material.dispose();
      } catch (e) {
        console.warn('[world] environment map failed', e);
      }
    }

    const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI);
    hemi.name = 'hemi';
    this.group.add(hemi);
    const sun = new THREE.DirectionalLight(L.sun, L.sunI);
    sun.name = 'sun';
    sun.castShadow = true;
    const S = 30;
    const shadowSize = this.quality === 'low' ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 500 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
    this.sun = sun;
    this.hemi = hemi;
    this.group.add(sun, sun.target);
    this._shadowTexel = (2 * S) / shadowSize;
  }

  _buildTrackCams() {
    // trackside camera spots: every ~70 m on the outside of the trail + at each jump
    this.trackCams = [];
    const rng = mulberry32(this.seed + 404);
    const T = this.track, t = this.trail;
    const spot = (s, side, dist, hgt) => {
      const p = t.sample(s);
      const d = side * (t.at(T.hw, s) + dist);
      const x = p.x + Math.sin(p.heading) * d, z = p.z + Math.cos(p.heading) * d;
      const y = this.height(x, z) + hgt;
      this.trackCams.push({ s, pos: new THREE.Vector3(x, y, z) });
    };
    for (let s = 20; s < t.length; s += 60 + rng() * 25) {
      const k = t.at(t.kappa, s);
      const side = Math.abs(k) > 1 / 300 ? (k < 0 ? -1 : 1) : (rng() < 0.5 ? -1 : 1);
      spot(s, side, 7 + rng() * 6, 1.6 + rng() * 1.8);
    }
    for (const F of this.features) if (['tabletop', 'stepup', 'whoops', 'puddle'].includes(F.type)) spot(F.s0 + F.len * 0.5, rng() < 0.5 ? -1 : 1, 9, 1.4);
  }

  /** A bale was hit (props.js break → onBreak): it tumbles away in the bike's direction of travel. */
  _knockBale(p, info) {
    const F = this._baleFx, it = F?.items.get(p.id);
    if (!it) return;
    // shoved along the contact normal at the approach speed (a 20 kg bale vs 190 kg of bike + rider),
    // plus a little of the bike's sliding speed along its face
    const vx = info?.vx || 0, vz = info?.vz || 0, nx = info?.nx || 0, nz = info?.nz || 0, vn = Math.max(0, info?.vn || 0);
    const vt = vx * nx + vz * nz;
    let bx = -nx * vn * 1.05 + (vx - vt * nx) * 0.3, bz = -nz * vn * 1.05 + (vz - vt * nz) * 0.3;
    let v = Math.hypot(bx, bz);
    if (v < 0.3) { bx = Math.cos(it.yaw) * 0.3; bz = -Math.sin(it.yaw) * 0.3; v = 0.3; }
    Object.assign(it, {
      t: 0, rest: 0, px: it.x, pz: it.z, py: 0, ax: bz / v, az: -bx / v, ang: 0,
      vx: bx, vz: bz, vy: 0.8 + 0.12 * v, w: Math.min(9, v * 0.9),
    });
    if (!F.active.includes(it)) F.active.push(it);
  }

  /** Per-frame bale tumble + quiet put-back (6 s after it stops, once the bike is 45 m away). */
  _updateBales(dt, focus) {
    const F = this._baleFx;
    if (!F || !F.active.length || !(dt > 0)) return;
    const m4 = (F._m4 ||= new THREE.Matrix4()), qy = (F._qy ||= new THREE.Quaternion()), qt = (F._qt ||= new THREE.Quaternion());
    const ax = (F._ax ||= new THREE.Vector3()), ps = (F._ps ||= new THREE.Vector3()), up = (F._up ||= new THREE.Vector3()), one = (F._one ||= new THREE.Vector3(1, 1, 1));
    const Y = (F._Y ||= new THREE.Vector3(0, 1, 0));
    for (let i = F.active.length - 1; i >= 0; i--) {
      const it = F.active[i];
      it.t += dt;
      let back = false;
      if (it.rest > 6 && focus && Math.hypot(focus.x - it.x, focus.z - it.z) > 45) {
        back = true; it.px = it.x; it.pz = it.z; it.py = 0; it.ang = 0;
        this.propReg.restore(it.id);
        F.active.splice(i, 1);
      } else {
        // ballistic hop, then a sliding / rolling stop on the ground, settling flat on a face
        const ground = it.py <= 0 && it.vy <= 0;
        if (!ground) { it.vy -= 9.81 * dt; it.py += it.vy * dt; if (it.py < 0) { it.py = 0; it.vy = Math.abs(it.vy) > 1.2 ? -it.vy * 0.25 : 0; } }
        const hv = Math.hypot(it.vx, it.vz);
        if (ground && hv > 0) { const k = Math.max(0, hv - 6 * dt) / hv; it.vx *= k; it.vz *= k; }
        it.px += it.vx * dt; it.pz += it.vz * dt;
        it.w *= Math.exp(-dt * (ground ? 4 : 0.3));
        it.ang += it.w * dt;
        if (ground && it.w < 1.5) { const tgt = Math.round(it.ang / (Math.PI / 2)) * (Math.PI / 2); it.ang += (tgt - it.ang) * Math.min(1, dt * 6); }
        it.rest = hv < 0.05 && ground ? it.rest + dt : 0;
      }
      const gy = this.heightNoBumps(it.px, it.pz);
      qt.setFromAxisAngle(ax.set(it.ax || 0, 0, it.az || 0).normalize().lengthSq() > 0 ? ax : Y, back ? 0 : it.ang);
      for (let k = 0; k < it.stack; k++) {
        qy.setFromAxisAngle(Y, it.yaw);
        qy.premultiply(qt);
        up.set(0, 0.25 + k * 0.48, 0).applyQuaternion(qt);
        ps.set(it.px, (back ? it.y0 : gy) + it.py, it.pz).add(up);
        F.im.setMatrixAt(it.first + k, m4.compose(ps, qy, one));
      }
    }
    F.im.instanceMatrix.needsUpdate = true;
  }

  // ───────────────────────── per-frame ─────────────────────────
  /** Per-frame: shadow camera on the bike, grass bending, clouds, water, tree LOD. */
  update(dt, focus) {
    this._time = (this._time || 0) + (dt || 0);
    // one upload at a time, some frames apart
    if (this._photoWait?.size && dt && (this._photoTick = (this._photoTick || 0) + 1) % 3 === 0) this.adoptPhotos(1);
    if (!focus) return;
    this._updateBales(dt, focus);
    if (this.sun) {
      const t = this._shadowTexel;
      const fx = Math.round(focus.x / t) * t, fz = Math.round(focus.z / t) * t;
      this.sun.target.position.set(fx, focus.y, fz);
      this.sun.position.set(fx, focus.y, fz).addScaledVector(this.sunDir, 200);
      this.sun.target.updateMatrixWorld();
    }
    if (this._grassU) { this._grassU.uTime.value = this._time; this._grassU.uBike.value.set(focus.x, focus.y, focus.z); }
    if (this._treeU) this._treeU.uTime.value = this._time;
    if (this.waterMat?.normalMap) this.waterMat.normalMap.offset.set(this._time * 0.03, this._time * 0.045);
    if (this._trees && this._treeFocus) {
      const lf = this._camPos || focus;
      const dx = lf.x - this._treeFocus.x, dz = lf.z - this._treeFocus.z;
      if (dx * dx + dz * dz > 64) {
        this._rebucketTrees(lf);
        if (this.grass) this._cullGrass(lf);
      }
    }
  }

  /**
   * Camera view cut through the trees (VIEW_CUT_GLSL): `target` = the point to keep visible (bike /
   * rider centre), null switches it off. R0 lens radius, R1 radius at the bike, margin = where the
   * cut ends in front of the bike (m).
   */
  setViewCut(target, { r0 = 1.4, r1 = 1.8, margin = 0.4 } = {}) {
    const U = this._cutU;
    if (!U) return;
    if (!target) { U.uCutP.value.w = 0; return; }
    U.uCutB.value.copy(target);
    U.uCutP.value.set(r0, r1, margin, 1);
  }

  /** True while the camera view cut is active (foliage between lens and rider is dissolved). */
  get viewCut() { return !!(this._cutU && this._cutU.uCutP.value.w > 0.5); }

  /** Minimap outline data (x,z pairs) + extras. */
  mapData(step = 6) { return this.track.mapData(step); }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      if (o.isLight || o.isInstancedMesh) o.dispose?.();
    });
    for (const t of [this.foliageTex, this.treeTex, this.skyTex, this.rangeTex, ...Object.values(this.slopeTex || {}), ...Object.values(this.groundTex || {}), ...Object.values(this.misc || {}), this._banner?.tex, this.holeMask?.tex]) t?.dispose?.();
    this.envRT?.dispose();
  }
}

export { TRAIL_W };
