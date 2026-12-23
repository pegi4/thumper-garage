// The limestone range around Thumper Valley: heights come from an offline erosion bake (mountain-data.js, 36 m
// posts), colour, sky visibility and sun with cast shadows from the matching top-down texture (assets/mountains-*).
// Heights start 1.1 km out, so nothing the trail or the jump park stands on depends on them.
import * as THREE from 'three';
import { SIZE, HALF, TOP, DATA } from './mountain-data.js';

const START = 1100;
let grid = null;
function heights() {
  if (grid) return grid;
  const raw = atob(DATA);
  grid = new Float32Array(SIZE * SIZE);
  for (let j = 0, i = 0; j < SIZE; j++) for (let k = 0, v = 0; k < SIZE; k++, i++) {
    v = (v + raw.charCodeAt(i)) & 255;
    grid[i] = TOP * (v / 255) ** 2;
  }
  return grid;
}
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Range height above the valley surface (m); exactly 0 inside 1.1 km. */
export function mountainHeight(x, z) {
  const r2 = x * x + z * z;
  if (r2 <= START * START) return 0;
  const g = heights();
  const u = Math.min(SIZE - 3, Math.max(1, (x / HALF + 1) * SIZE / 2 - 0.5)), v = Math.min(SIZE - 3, Math.max(1, (z / HALF + 1) * SIZE / 2 - 0.5));
  const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j;
  const row = (o) => { const k = (j + o) * SIZE + i; return cubic(g[k - 1], g[k], g[k + 1], g[k + 2], fx); };
  const h = Math.max(0, cubic(row(-1), row(0), row(1), row(2), fz));
  const t = Math.min(1, (Math.sqrt(r2) - START) / 200);
  return h * t * t * (3 - 2 * t);
}

/** Polar mesh from the edge of the square terrain (half-extent `inner`) out to the back of the range. */
export function* rangeBuffers(inner, height, low) {
  const A = low ? 360 : 640, radii = [];
  // radial steps: fine where the walls stand, coarse on the hidden back side
  const step = (r) => r * (r < 1500 ? 0.036 : r < 2300 ? 0.034 : r < 4300 ? 0.020 : 0.06) * (low ? 1 : 0.62);
  for (let r = inner; r < HALF - 40; r += step(r)) radii.push(r);
  radii.push(HALF - 20);
  const rows = radii.length + 1, pos = new Float32Array(rows * (A + 1) * 3);
  for (let k = 0; k < rows; k++) {
    if (k % 8 === 0) yield;
    for (let a = 0; a <= A; a++) {
      const th = (a % A) / A * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      const edge = 1 / Math.max(Math.abs(c), Math.abs(s));          // square inside, circle outside
      const r0 = k ? radii[k - 1] : inner - 14, m = Math.min(1, (r0 - inner) / (inner * 0.9));
      const r = r0 * (m > 0 ? edge + (1 - edge) * m : edge);
      const i = (k * (A + 1) + a) * 3, x = c * r, z = s * r;
      pos[i] = x; pos[i + 1] = height(x, z) - (k ? 0 : 3); pos[i + 2] = z;
    }
  }
  const idx = new Uint32Array((rows - 1) * A * 6);
  let p = 0;
  for (let k = 0; k < rows - 1; k++) for (let a = 0; a < A; a++) {
    const i = k * (A + 1) + a, b = i + 1, c = i + A + 1, d = c + 1;
    idx[p++] = i; idx[p++] = b; idx[p++] = c; idx[p++] = b; idx[p++] = d; idx[p++] = c;
  }
  return { pos, idx };
}

/** Pre-lit range: albedo x sky visibility in rgb, sqrt(sun x shadow) in alpha. One texture read (plus one of grass nearby). */
export function rangeMaterial({ map, grass, haze, sun, sky }) {
  return new THREE.ShaderMaterial({
    name: 'mountain-range', fog: false,
    uniforms: { map: { value: map }, tGrass: { value: grass }, uSun: { value: sun }, uSky: { value: sky }, ...haze.uniforms },
    vertexShader: `
      varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D map, tGrass; uniform vec3 uSun, uSky;
      varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${haze.pars}
      void main() {
        #include <logdepthbuf_fragment>
        vec4 t = texture2D(map, vW.xz / ${(2 * HALF).toFixed(1)} + 0.5);
        vec3 col = t.rgb * (uSun * t.a * t.a + uSky);
        float g = texture2D(tGrass, vW.xz * 0.043).g;
        col *= mix(1.0, 0.55 + g * 1.55, 1.0 - smoothstep(900.0, 2000.0, length(vW.xz)));
        vec3 toW = vW - cameraPosition;
        col = thgHaze(col, length(toW), toW);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Stand-in for the baked texture when the photo set could not load. */
export function plainRangeTexture() {
  const S = 128, d = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const h = mountainHeight((i + 0.5) / S * 2 * HALF - HALF, (j + 0.5) / S * 2 * HALF - HALF), k = (j * S + i) * 4;
    const c = h < 60 ? [92, 104, 54] : h < 620 ? [44, 58, 38] : [148, 144, 134];
    d.set([...c, 190], k);
  }
  return { data: d, width: S, height: S, srgb: true };
}
