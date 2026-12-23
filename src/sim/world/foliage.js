// Tree and grass geometry built around the photo atlases (layout: tools/asset-pipeline/world/bake_foliage.py).
//   near trees  trunk + bent branch cards, unlit colour from the atlas, crown-shaped normals, baked depth shading
//   far trees   one camera-facing quad per tree, textured with a render of the matching near tree
//               (tools/world-impostors.mjs), so the switch changes neither outline nor colour
// Species keys are historic (colliders, tests): pine = Norway spruce, oak = beech, birch = larch.
import * as THREE from 'three';
import { mulberry32, smoothstep } from '../noise.js';

/** Atlas cells [u0, v0, u1, v1]; v runs base → tip. */
export const CELL = {
  FAN: [0.004, 0.004, 0.371, 0.497], SIDE: [0.379, 0.004, 0.746, 0.497],
  BARK_A: [0.752, 0, 0.873, 0.498], BARK_B: [0.877, 0, 0.998, 0.498],
  LEAF_A: [0.002, 0.503, 0.330, 0.998], LEAF_B: [0.336, 0.503, 0.664, 0.998], LARCH: [0.670, 0.503, 0.998, 0.998],
};
/** Tree size (m) and impostor frames: atlas 5 x 2 cells on 1280 x 1024 (see world-impostors.mjs). */
export const TREE = {
  pine: { height: 13.0, half: 3.25, frames: [[0, 0, 0.2, 0.5], [0.2, 0, 0.4, 0.5], [0.4, 0, 0.6, 0.5], [0.6, 0, 0.8, 0.5], [0.8, 0, 1, 0.5]] },
  oak: { height: 10.2, half: 5.1, frames: [[0, 0.5, 0.3, 1], [0.3, 0.5, 0.6, 1]] },
  birch: { height: 12.4, half: 3.1, frames: [[0.6, 0.5, 0.8, 1], [0.8, 0.5, 1, 1]] },
};

class Sheet {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  vert(p, n, u, v, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); }
  quad(a, b, c, d) { for (const k of [a, b, c, b, d, c]) this.vert(...k); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** Tapered round trunk with a root flare; the ground end reaches 0.5 m below the origin (slopes). */
function trunk(S, { r0, r1, h, seg = 6, rows = [-0.5, 0.15, 0.9, 1], cell, repeat = 3, tint, lean = [0, 0], base = [0, 0, 0], flare = 0.55, dark = 0.45 }) {
  const ring = (k) => {
    const y = k < rows.length - 1 ? rows[k] : h, t = Math.max(0, y) / h, r = (r0 + (r1 - r0) * t) * (1 + flare * Math.max(0, 1 - Math.max(0, y) / 0.6) ** 2), out = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sh = dark + (1 - dark) * smoothstep(-0.1, 1.4, y);
      out.push([[base[0] + c * r + lean[0] * t, base[1] + y, base[2] + s * r + lean[1] * t], [c, 0.1, s],
        cell[0] + (cell[2] - cell[0]) * Math.abs(((i / seg) * 2) % 2 - 1), cell[1] + (cell[3] - cell[1]) * Math.min(1, Math.max(0, (y + 0.5) / (h + 0.5))) * Math.min(1, h / repeat), tint.map((v) => v * sh)]);
    }
    return out;
  };
  for (let k = 0; k < rows.length - 1; k++) {
    const a = ring(k), b = ring(k + 1);
    for (let i = 0; i < seg; i++) S.quad(a[i], b[i], a[i + 1], b[i + 1]);
  }
}

/**
 * Bent branch card from the trunk outwards. pitch: start angle, bend: change of angle toward the tip.
 * side = 0: flat fan (texture u across), side = 1: hanging curtain (u = 0 upper edge, u = 1 lower edge).
 */
function branch(S, { x = 0, y, z = 0, yaw, pitch, bend = 0, len, wid, cell, side = 0, roll = 0, seg = 2, tint, inner = 0.45, cx = 0, cy, cz = 0, up = 0.55, start = 0 }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), row = (t) => {
    // integrate the bending axis in the branch's vertical plane
    const a = pitch + bend * t * 0.5, d = start + len * t, ax = d * Math.cos(a), ay = d * Math.sin(a);
    const out = [];
    for (const e of [0, 1]) {
      let lx = ax, ly = ay, lz = 0;
      if (side) { ly += wid * (0.16 - e); lz = 0.04 * (e - 0.5); } else { const w = (e - 0.5) * wid; lz = w * Math.cos(roll); ly += w * Math.sin(roll) - Math.abs(w) * 0.12; }
      const px = x + lx * c + lz * s, pz = z - lx * s + lz * c, py = y + ly;
      const n = norm(px - cx, (py - cy) * 0.75 + 0.01, pz - cz); n[1] += up;
      const k = (inner + (1 - inner) * smoothstep(0, 0.75, t)) * (side && e ? 0.72 : 1);
      out.push([[px, py, pz], norm(...n), cell[0] + (cell[2] - cell[0]) * e, cell[1] + (cell[3] - cell[1]) * t, tint.map((v) => v * k)]);
    }
    return out;
  };
  let a = row(0);
  for (let i = 1; i <= seg; i++) { const b = row(i / seg); S.quad(a[0], a[1], b[0], b[1]); a = b; }
}

function spruce(rng, low) {
  const S = new Sheet(), H = 12.6, n = low ? 84 : 112;
  trunk(S, { r0: 0.24, r1: 0.03, h: H - 0.6, cell: CELL.BARK_A, repeat: 5, tint: [0.8, 0.76, 0.74], rows: [-0.5, 0.12, 0.6, 1] });
  // branches wind up the trunk in loose whorls; low ones droop and lift their tips, the crown points up
  for (let i = 0; i < n; i++) {
    const t = (i + rng() * 0.9) / n, y = 0.55 + (H - 1.5) * Math.pow(t, 0.86), k0 = Math.floor(t * 14), wob = 0.84 + 0.30 * rng() + 0.10 * Math.sin(k0 * 2.4);
    const R = (2.85 * Math.pow(1 - t, 0.80) + 0.34) * wob, yaw = i * 2.39996 + (rng() - 0.5) * 0.6, k = (0.74 + 0.40 * t) * (0.84 + rng() * 0.32), tint = [k, k, k * 0.97];
    const pitch = 0.02 - 0.60 * Math.pow(1 - t, 1.3) + 0.62 * t * t + (rng() - 0.5) * 0.24, bend = 0.36 * (1 - t);
    const o = { y, yaw, pitch, bend, len: R, cell: CELL.FAN, tint, cy: y - R * 0.45, seg: t < 0.62 && !low ? 2 : 1, inner: 0.34, roll: (rng() - 0.5) * 0.5 };
    branch(S, { ...o, wid: R * (0.74 + 0.2 * t) });
    if (t < 0.9) branch(S, { ...o, roll: 0, y: y + 0.03, yaw: yaw + (rng() - 0.5) * 0.5, len: R * 0.94, cell: CELL.SIDE, side: 1, wid: Math.min(1.7, 0.34 + R * 0.62), seg: 1, pitch: pitch + bend * 0.25, tint: [k * 0.92, k * 0.92, k * 0.91] });
  }
  for (let b = 0; b < 3; b++) branch(S, { y: H - 1.75, yaw: b * 1.05, pitch: Math.PI / 2 - 0.02, len: 2.0, wid: 0.72, cell: CELL.FAN, tint: [1.08, 1.1, 1.0], cy: H - 3, seg: 1, inner: 0.9 });
  return S.geometry();
}

function beech(rng, low) {
  const S = new Sheet(), bark = [0.94, 0.93, 0.88];
  trunk(S, { r0: 0.27, r1: 0.15, h: 4.8, seg: 7, rows: [-0.5, 0.12, 0.6, 1], cell: CELL.BARK_B, repeat: 4, tint: bark, lean: [0.2, -0.14], flare: 0.7 });
  for (let k = 0; k < 7; k++) {
    const yaw = k * 0.95 + rng() * 0.5, out = 1.5 + rng() * 1.1, up = 1.9 + rng() * 1.5, y0 = 2.0 + k * 0.38;
    trunk(S, { r0: 0.11, r1: 0.03, h: up, seg: 4, rows: [0, 1], cell: CELL.BARK_B, tint: bark.map((v) => v * 0.72), base: [0.08 + 0.02 * k, y0, -0.06], lean: [Math.cos(yaw) * out, Math.sin(yaw) * out], flare: 0, dark: 0.75 });
  }
  // crown: overlapping boughs, each a lump of leaf sprays, dark inside and below
  const lumps = [[0, 6.6, 0, 2.5]];
  for (let k = 0; k < 9; k++) { const a = k * 2.4 + rng() * 0.6, v = k / 8, r = 1.95 - 0.75 * v + rng() * 0.4; lumps.push([Math.cos(a) * r, 3.7 + 4.2 * v + rng() * 0.5, Math.sin(a) * r, 1.75 - 0.45 * v + rng() * 0.25]); }
  const per = low ? 12 : 18;
  for (const [cx, cy, cz, R] of lumps) for (let i = 0; i < (R > 2.2 ? per * 2 : per); i++) {
    const nn = R > 2.2 ? per * 2 : per, u = 1 - (i + 0.5) / nn * 1.8, a = i * 2.39996 + cx * 3, s = Math.sqrt(Math.max(0, 1 - u * u)), f = 0.62 + rng() * 0.34, L = (1.15 + rng() * 0.6) * (low ? 1.22 : 1);
    const x = cx + Math.cos(a) * s * R * f, y = cy + u * R * 0.86 * f, z = cz - Math.sin(a) * s * R * f;
    const out = Math.min(1, Math.hypot(x, (y - 5.6) * 0.8, z) / 3.1), k = (0.42 + 0.62 * out) * (0.80 + rng() * 0.34) * (0.74 + 0.34 * smoothstep(-0.7, 0.8, u)) * (0.82 + 0.2 * smoothstep(3, 8, y));
    branch(S, { x, y, z, yaw: a + (rng() - 0.5) * 2.2, pitch: (rng() - 0.35) * 1.5, bend: -0.5, len: L, start: -L * 0.5, wid: L * 0.92, cell: rng() < 0.5 ? CELL.LEAF_A : CELL.LEAF_B, roll: (rng() - 0.5) * 2.6, seg: 1,
      tint: [k * (0.98 + rng() * 0.14), k, k * 0.92], inner: 0.86, cx: cx * 0.5, cy: cy - R * 0.7, cz: cz * 0.5, up: 0.4 });
  }
  return S.geometry();
}

function larch(rng, low) {
  const S = new Sheet(), H = 12, n = low ? 52 : 70;
  trunk(S, { r0: 0.17, r1: 0.025, h: H - 0.5, cell: CELL.BARK_A, repeat: 5, tint: [1.12, 1.0, 0.92], rows: [-0.5, 0.12, 0.6, 1], lean: [0.12, 0.05] });
  for (let i = 0; i < n; i++) {
    const t = (i + rng()) / n, y = 1.5 + (H - 2.6) * t, R = (2.35 * Math.pow(1 - t, 0.72) + 0.35) * (0.66 + rng() * 0.5), yaw = i * 2.39996 + (rng() - 0.5) * 0.7, k = 0.66 + 0.22 * t + rng() * 0.22, m = R > 1.1 ? 2 : 1;
    // long boughs carry two smaller sprays: one big card would turn needle tufts into oak leaves
    for (let j = 0; j < m; j++) {
      const len = m > 1 ? R * 0.62 : R, start = j * R * 0.42;
      branch(S, { y, yaw, pitch: -0.34 + 0.62 * t + (rng() - 0.5) * 0.3, bend: 0.55 * (1 - t), len, start, wid: len * 0.95, cell: CELL.LARCH, tint: [k * 1.02, k, k * 0.95], cy: y - 0.8, seg: 1, inner: 0.55, roll: ((i + j) % 2 ? 0.5 : -0.9) + (rng() - 0.5) * 0.8 });
    }
  }
  for (let b = 0; b < 3; b++) branch(S, { y: H - 1.8, yaw: b * 1.05, pitch: Math.PI / 2 - 0.03, len: 1.95, wid: 0.75, cell: CELL.LARCH, tint: [1.1, 1.1, 1], cy: H - 3, seg: 1, inner: 0.9 });
  return S.geometry();
}

/** Camera-facing unit quad: size and picture come from the species in the vertex shader. */
function facingQuad() {
  const S = new Sheet(), n = [0, 0.45, 0.9], c = [1, 1, 1], at = (x, y) => [[x, y, 0], n, x * 0.5 + 0.5, y, c];
  S.quad(at(-1, 0), at(1, 0), at(-1, 1), at(1, 1));
  return S.geometry();
}

export function treeGeometries(seed, low) {
  const rng = (k) => mulberry32(seed * 31 + k);
  return {
    pine: { near: spruce(rng(1), low), far: facingQuad() },
    oak: { near: beech(rng(2), low), far: facingQuad() },
    birch: { near: larch(rng(3), low), far: facingQuad() },
  };
}

// ───────────────────────────── shaders ─────────────────────────────
/** Shared by both levels: one dither pattern, so near and far cover complementary pixels while they swap. */
const FADE_PARS = `
  varying float vFade;
  float thgIgn() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`;
const TREE_PARS = 'varying float vFade; uniform vec4 uLod; uniform float uTime;';

/** Light through the crown: needles and leaves glow a little on the side away from the sun. */
const LEAF_LIGHT = `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    { float back = max(dot(-normal, directionalLights[0].direction), 0.0), at = max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0);
      reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(0.10, 0.115, 0.05) * (back + 1.4 * at * at * at); }
  #endif`;

/** Near trees: gentle sway, dithered hand-over to the far quads (uLod = start, end of the band). */
export function nearTreeShader(sh, uniforms) {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${TREE_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 o = instanceMatrix[3].xyz;
        vFade = smoothstep(uLod.x, uLod.y, distance(o.xz, cameraPosition.xz));
        float r = length(position.xz), ph = o.x * 0.31 + o.z * 0.17;
        float w = 0.018 * position.y * (0.5 + 0.5 * sin(uTime * 0.9 + ph)) + r * 0.035 * sin(uTime * 2.3 + ph + position.y * 1.7 + r);
        transformed.x += w; transformed.z += w * 0.6;
      }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FADE_PARS}`)
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vFade > 0.001 && thgIgn() < vFade) discard;')
    // cards seen almost edge-on are streaks, not leaves
    .replace('#include <alphatest_fragment>', `
      { vec3 gn = cross(dFdx(vViewPosition), dFdy(vViewPosition));
        diffuseColor.a *= vMapUv.x > 0.751 && vMapUv.y < 0.499 ? 1.0 : smoothstep(0.02, 0.26, abs(dot(gn, vViewPosition)) / max(length(gn) * length(vViewPosition), 1e-9)); }
      #include <alphatest_fragment>`)
    .replace('#include <lights_fragment_end>', LEAF_LIGHT);
}

/** All species share one far draw: the species index travels in the blue channel (blue + 4 x index). */
export const SPECIES = Object.keys(TREE);
/** Far trees: turn the quad to the camera, pick a frame per tree, fake the crown's roundness with the normal. */
export function farTreeShader(sh, uniforms) {
  Object.assign(sh.uniforms, uniforms);
  const f = (v) => v.toFixed(4), table = (pick) => SPECIES.map((k) => pick(TREE[k])).join(', ');
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${TREE_PARS}
      const vec4 thgFrame[3] = vec4[3](${table(({ frames: [a, b] }) => `vec4(${f(a[0])}, ${f(a[1])}, ${f(b[0] - a[0])}, ${f(a[3] - a[1])})`)});
      const vec3 thgSize[3] = vec3[3](${table((t) => `vec3(${f(t.half)}, ${f(t.height)}, ${f(t.frames.length)})`)});`)
    .replace('#include <uv_vertex>', `
      int thgS = int(instanceColor.b * 0.25);
      float thgPick = floor(fract(instanceMatrix[3].x * 0.713 + instanceMatrix[3].z * 0.371) * thgSize[thgS].z);
      vMapUv = thgFrame[thgS].xy + thgFrame[thgS].zw * vec2(thgPick + 0.004 + uv.x * 0.992, 0.004 + uv.y * 0.992);`)
    .replace('#include <color_vertex>', '#include <color_vertex>\n      vColor.b = instanceColor.b - 4.0 * float(thgS);')
    .replace('#include <beginnormal_vertex>', `
      vec3 thgO = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec2 thgV = normalize(cameraPosition.xz - thgO.xz + 1e-4), thgR = vec2(thgV.y, -thgV.x);
      vec3 objectNormal = vec3(0.0);
      vec3 thgN = normalize(vec3(thgR.x * (uv.x - 0.5) * 2.2 + thgV.x * 0.55, 0.55, thgR.y * (uv.x - 0.5) * 2.2 + thgV.y * 0.55));`)
    .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(thgN, 0.0)).xyz;')
    .replace('#include <begin_vertex>', `
      vFade = smoothstep(uLod.x, uLod.y, distance(thgO.xz, cameraPosition.xz));
      vec3 transformed = position;`)
    .replace('#include <project_vertex>', `
      float thgSx = length(instanceMatrix[0].xyz), thgSy = length(instanceMatrix[1].xyz);
      vec3 thgWp = thgO + vec3(thgR.x * position.x * thgSx, mix(-0.5 / thgSize[thgS].y, 1.0, position.y) * thgSy, thgR.y * position.x * thgSx);
      vec4 mvPosition = viewMatrix * vec4(thgWp, 1.0);
      gl_Position = projectionMatrix * mvPosition;`)
    .replace('#include <worldpos_vertex>', `
      #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = vec4(thgWp, 1.0);
      #endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FADE_PARS}`)
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vFade < 0.999 && thgIgn() >= vFade) discard;')
    .replace('#include <lights_fragment_end>', LEAF_LIGHT);
}

// ───────────────────────────── grass ─────────────────────────────
export const GRASS_FAR = { low: 95, high: 150 };
/** Order in which tufts thin out with distance (0 = visible to the end). Same value in JS and in the shader. */
export function grassRank(x, z) { const f = Math.fround(x) * 0.37 + Math.fround(z) * 0.73; return f - Math.floor(f); }
/** Distance at which a tuft of this rank is gone. */
export const grassReach = (rank, far) => far * (1 - 0.78 * Math.sqrt(rank));

/**
 * A 2 m patch of upright cards, each showing one half of its atlas cell: many short cards at different angles, because
 * the foot of a long one draws a straight line on the ground. `aSel` lets a flower patch keep grass between its flowers.
 */
export function grassGeometry(low) {
  const n = low ? 14 : 19, S = new Sheet(), up = [0, 1, 0], c = [1, 1, 1], sel = [], rng = mulberry32(5);
  for (let i = 0; i < n; i++) {
    const r = (low ? 1.2 : 1.1) * Math.sqrt((i + 0.4) / n), t = i * 2.39996, X = Math.cos(t) * r, Z = Math.sin(t) * r;
    const a = i * 1.17 + rng() * 0.5, w = 0.29 + rng() * 0.09, h = 0.46 + rng() * 0.2, x = Math.cos(a) * w, z = Math.sin(a) * w, l = (rng() - 0.5) * 0.75, lx = -z * l, lz = x * l, u = 0.5 * (i % 2);
    S.quad([[X - x, -0.05, Z - z], up, u, 0, c], [[X + x, -0.05, Z + z], up, u + 0.5, 0, c], [[X - x + lx, h, Z - z + lz], up, u, 1, c], [[X + x + lx, h, Z + z + lz], up, u + 0.5, 1, c]);
    const v = rng(); for (let k = 0; k < 6; k++) sel.push(v);
  }
  const g = S.geometry(); g.deleteAttribute('color');
  g.setAttribute('aSel', new THREE.Float32BufferAttribute(sel, 1));
  return g;
}

export function grassShader(sh, uniforms) {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uBike; uniform float uFar; attribute float aSel; varying float vGrassD; varying float vGrassH;')
    .replace('#include <uv_vertex>', `
      float thgKind = floor(instanceColor.b * 0.25);
      float thgCell = thgKind > 1.5 && aSel > 0.55 ? 0.0 : thgKind;
      vMapUv = vec2(mod(thgCell, 2.0) * 0.5 + 0.004 + uv.x * 0.492, floor(thgCell * 0.5) * 0.5 + 0.004 + uv.y * 0.488);`)
    .replace('#include <color_vertex>', 'vColor = vec4(instanceColor.rg, instanceColor.b - 4.0 * thgKind, 1.0);')
    .replace('#include <project_vertex>', `
      vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
      {
        float hgt = uv.y; vGrassH = uv.y;
        vec3 base = instanceMatrix[3].xyz;
        float ph = base.x * 0.21 + base.z * 0.17;
        vec2 wind = vec2(0.8, 0.45) * (sin(uTime * 1.6 + ph) * 0.6 + sin(uTime * 3.7 + ph * 2.3) * 0.25 + 0.25);
        vec2 away = base.xz - uBike.xz;
        float dB = length(away);
        float push = (1.0 - smoothstep(0.4, 1.9, dB)) * 0.55;
        vec2 bend = wind * 0.10 + (dB > 1e-3 ? away / dB : vec2(0.0)) * push;
        mvPosition.xz += bend * hgt * hgt;
        mvPosition.y -= (push * 0.3 + dot(bend, bend) * 0.4) * hgt;
        vGrassD = distance(base, cameraPosition);
        float rank = fract(base.x * 0.37 + base.z * 0.73), reach = uFar * (1.0 - 0.78 * sqrt(rank));
        float lod = 1.0 - smoothstep(reach * 0.72, reach * 0.98, vGrassD);
        // the tufts that stay grow a little, so the meadow keeps its cover while it thins
        mvPosition.xyz = mix(base, mvPosition.xyz, lod * (1.0 + 0.35 * smoothstep(20.0, 80.0, vGrassD)));
      }
      mvPosition = viewMatrix * modelMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGrassD; varying float vGrassH;')
    // the foot takes the colour of the turf it stands on (mean of the grass layer in ground.js)
    .replace('#include <map_fragment>', '#include <map_fragment>\n      diffuseColor.rgb = mix(vec3(0.109, 0.142, 0.032), diffuseColor.rgb, smoothstep(0.04, 0.5, vGrassH));')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n      normal *= faceDirection;')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n      material.specularColor *= 0.12; material.specularF90 = 0.12;')
    .replace('#include <alphatest_fragment>', `
      diffuseColor.a *= 1.0 + smoothstep(8.0, 60.0, vGrassD) * 0.9;
      // no blade starts exactly on the edge of the card
      { float q = vMapUv.x * 512.0, foot = 0.13 + 0.06 * sin(q * 0.55) + 0.05 * sin(q * 1.27 + 1.9) + 0.03 * sin(q * 2.9);
        diffuseColor.a *= smoothstep(foot - 0.05, foot + 0.05, vGrassH); }
      #include <alphatest_fragment>`);
}
