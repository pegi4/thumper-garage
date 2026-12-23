// Ride effects — one particle draw and one ground-mark draw for everything:
//  • rear-wheel roost: clods with real ballistics thrown by the slipping tread (wheel speed minus road speed)
//    inside a brown spray sheet; pebbles flicked up at speed
//  • dust that matches surface, slip and speed: sunlit billows opening as a V behind the tyre, thinner in
//    tree shade; a flat ring blown out sideways at touchdown; a trail of it while a crashed bike slides
//  • water & mud: two wings of spray + droplets off both tyres, a big splash on entry, mud off the tread
//  • tyre tracks along the real contact path (each wheel's own, drift included) with the tyre's own width,
//    pressed tread pattern and a sun-lit berm; dark smears where a wheel locks or spins
//  • exhaust: the blue two-stroke haze (thick when cold, thinner warm), start / stall puffs, backfire pops
//  • brake light and headlight glow
// Public: update(dt, ctx), burst(at, strength, surface), splashBurst(at, strength), puff(kind),
// setHeadlight(on), skids / tracks (break(w)), clods / dust / splash / smoke / flame (views on the one system).
// Defensive about the physics object (works with the legacy fields and the `state` contract).
import * as THREE from 'three';
import * as PHYS from './physics.js';
import { SURFACE_GRIP } from './track.js';
import { mulberry32 } from './noise.js';

const surf = (name) => (PHYS.SURFACES && PHYS.SURFACES[name]) || SURFACE_GRIP[name] || SURFACE_GRIP.dirt;
const isWater = (name) => name === 'water';
const clamp = THREE.MathUtils.clamp;

// particle kinds (aData.w): how the sprite is shaded
const CLOD = 0, PUFF = 1, SPRAY = 2, DROP = 3, GLOW = 4;

const VERT = /* glsl */`
  attribute vec4 aData; attribute vec4 aColor;
  varying vec4 vColor; varying vec4 vK;
  uniform float uScale, uMaxPx;
  #include <fog_pars_vertex>
  void main() {
    float kind = aData.w;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float z = -mvPosition.z;
    // soft puffs thin out right in front of the lens instead of whiting it out
    float near = kind > 0.5 && kind < 2.5 ? smoothstep(0.5, 2.6, z) : smoothstep(0.1, 0.5, z);
    vColor = vec4(aColor.rgb, aColor.a * near);
    if (kind > 3.5 && aData.z > 0.5) { // a lamp shines forwards only: nothing to see from behind it
      vec2 to = normalize(cameraPosition.xz - position.xz);
      vColor.a *= smoothstep(-0.05, 0.55, dot(to, vec2(cos(aData.y), -sin(aData.y))));
    }
    vK = vec4(kind, cos(aData.y), sin(aData.y), aData.z);
    gl_PointSize = min(aData.x * uScale / max(z, 0.05), uMaxPx);
    gl_Position = projectionMatrix * mvPosition;
    // puffs are balls, not cards: depth-test them at their front, so the ground doesn't cut a hard line
    if (kind > 0.5) {
      vec4 f = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + min(aData.x * (kind > 3.5 ? 0.12 : 0.35), z * 0.5), 1.0);
      gl_Position.z = f.z / f.w * gl_Position.w;
    }
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */`
  varying vec4 vColor; varying vec4 vK;
  uniform sampler2D uPuff; uniform vec3 uSun, uSunCol, uAmb;
  #include <fog_pars_fragment>
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
    float r2 = dot(p, p);
    if (r2 > 1.0 || vColor.a < 0.003) discard;
    vec2 q = vec2(p.x * vK.y - p.y * vK.z, p.x * vK.z + p.y * vK.y);
    float a = vColor.a, add = 0.0; vec3 col;
    if (vK.x > 3.5) { // glow: additive halo
      float g = 1.0 - sqrt(r2);
      a *= g * g * g; add = 1.0; col = vColor.rgb;
      gl_FragColor = vec4(col, 1.0);
    } else {
      vec3 n; float thick = 1.0;
      if (vK.x > 2.5) { // droplet
        n = vec3(p, sqrt(1.0 - r2)); a *= 1.0 - r2 * r2;
      } else if (vK.x > 0.5) { // billow: density + relief from the puff texture, lit as a soft ball
        vec4 t = texture2D(uPuff, q * 0.5 + 0.5);
        thick = t.b;
        if (vK.x < 1.5) a *= t.a; // dust just thins out
        else { // spray is a mist that tears open as it ages, full of drops of all sizes
          float body = t.a * thick;
          vec2 g = q * 6.5 + 9.0, id = floor(g);
          vec3 h = fract(sin(id.x * vec3(127.1, 269.5, 74.7) + id.y * vec3(311.7, 183.3, 246.1)) * 43758.5453);
          float drop = 1.0 - smoothstep(0.5, 1.0, length(fract(g) - 0.5 - (h.xy - 0.5) * 0.5) / (0.1 + 0.2 * h.z * h.z));
          a *= max(0.8 * smoothstep(0.1 + 0.6 * vK.w, 0.8 + 0.5 * vK.w, body), drop * smoothstep(0.02, 0.2, body));
        }
        vec2 s = t.rg * 2.0 - 1.0;
        n = normalize(vec3(s.x * vK.y + s.y * vK.z, -s.x * vK.z + s.y * vK.y, 0.75));
      } else { // clod: a lump, squared off by its own rotation
        float d = max(abs(q.x) * 1.15 + abs(q.y) * 0.45, abs(q.y) * 1.05);
        if (d > 0.86) discard;
        n = normalize(vec3(p * 1.1, 0.7)); a = min(1.0, a);
      }
      float ndl = dot(n, uSun);
      if (vK.x > 1.5) { // water: white, it scatters the sun and the sky every way and hardly takes on their tint
        vec3 day = mix(vec3(dot(uSunCol, vec3(0.2126, 0.7152, 0.0722))), uSunCol, 0.2);
        col = vColor.rgb * (day * (0.95 + 0.25 * ndl) + uAmb * (0.8 + 0.2 * n.y));
        if (vK.x > 2.5) col += day * pow(max(0.0, dot(n, normalize(uSun + vec3(0.0, 0.0, 1.0)))), 40.0) * 0.6;
      } else {
        // dust lets light through: with the sun behind it, it glows instead of turning dark
        float lit = vK.x > 0.5 ? 0.6 + 0.4 * ndl + 0.3 * (1.0 - thick) + 0.3 * max(0.0, -uSun.z) : ndl;
        col = vColor.rgb * (uSunCol * max(0.0, lit) + uAmb * (0.8 + 0.2 * n.y));
      }
      gl_FragColor = vec4(col, 1.0);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    if (add < 0.5) {
      #include <fog_fragment>
    }
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));
  }`;

/** One billow: RG = relief, B = thickness, A = density (128², made once per page, ~4 ms). */
let puffTex = null;
function puffTexture() {
  if (puffTex) return puffTex;
  const N = 128, rng = mulberry32(77), h = new Float32Array(N * N);
  // a heap of soft balls, big ones in the middle: cauliflower edges without any noise lookups
  const balls = [];
  for (let i = 0; i < 46; i++) {
    const a = rng() * 6.2832, d = Math.pow(rng(), 0.62) * 0.66, r = (0.4 - d * 0.34) * (0.65 + 0.6 * rng());
    balls.push([Math.cos(a) * d, Math.sin(a) * d, Math.max(0.09, r), rng() * 0.12]);
  }
  for (const [bx, by, r, z] of balls) {
    const x0 = Math.max(0, Math.floor((bx - r + 1) * 0.5 * N)), x1 = Math.min(N - 1, Math.ceil((bx + r + 1) * 0.5 * N));
    const y0 = Math.max(0, Math.floor((by - r + 1) * 0.5 * N)), y1 = Math.min(N - 1, Math.ceil((by + r + 1) * 0.5 * N));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = (i + 0.5) / N * 2 - 1 - bx, dy = (j + 0.5) / N * 2 - 1 - by, d2 = (dx * dx + dy * dy) / (r * r);
      if (d2 >= 1) continue;
      const v = Math.sqrt(1 - d2) * r + z; // height of this ball here
      const k = j * N + i;
      h[k] = Math.max(h[k], v) + 0.12 * Math.min(h[k], v);
    }
  }
  const px = new Uint8Array(N * N * 4);
  const H = (i, j) => h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  const soft = (i, j) => { let m = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) m += H(i + a, j + b); return m / 49; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4, x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, r2 = x * x + y * y;
    const s = soft(i, j), gx = (soft(i + 2, j) - soft(i - 2, j)) * 3.2, gy = (soft(i, j + 2) - soft(i, j - 2)) * 3.2;
    px[k] = clamp(128 + 127 * (x * 0.55 - gx), 0, 255); px[k + 1] = clamp(128 + 127 * (y * 0.55 - gy), 0, 255);
    px[k + 2] = clamp(255 * Math.min(1, s * 1.9), 0, 255);
    const edge = 1 - THREE.MathUtils.smoothstep(Math.sqrt(r2), 0.55, 0.98);
    px[k + 3] = clamp(255 * edge * THREE.MathUtils.smoothstep(s, 0.015, 0.3), 0, 255);
  }
  puffTex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  puffTex.magFilter = THREE.LinearFilter; puffTex.minFilter = THREE.LinearMipmapLinearFilter;
  puffTex.generateMipmaps = true; puffTex.needsUpdate = true;
  return puffTex;
}

/** Every particle of the ride in one Points draw; live ones are packed to the front each frame. */
class Particles {
  constructor(max) {
    this.max = max;
    const f = (n) => new Float32Array(max * n);
    this.pos = f(3); this.vel = f(3); this.col = f(3);
    // life, ttl, size0, size1, alpha, gravity, drag, ground, rot, spin, kind, light now, light where it is
    this.P = f(13);
    this.live = 0; this._next = 0; this._look = 0;
    const geo = new THREE.BufferGeometry();
    const attr = (name, n) => { const a = new THREE.BufferAttribute(f(n), n).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aPos = attr('position', 3); this.aData = attr('aData', 4); this.aCol = attr('aColor', 4);
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uScale: { value: 600 }, uMaxPx: { value: 640 }, uPuff: { value: puffTexture() },
        uSun: { value: new THREE.Vector3(0.4, 0.6, 0.6) }, uSunCol: { value: new THREE.Color(0.9, 0.8, 0.7) }, uAmb: { value: new THREE.Color(0.35, 0.38, 0.42) } },
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5; this.points.name = 'fx-particles';
    this.points.visible = false;
    this.sunDir = null;
    this.points.onBeforeRender = (r, s, cam) => { if (this.sunDir) mat.uniforms.uSun.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse); };
    this.extra = []; // per-frame sprites (lights): [x, y, z, size, alpha, r, g, b, heading it shines to]
  }

  emit(kind, x, y, z, vx, vy, vz, ttl, s0, s1, a0, r, g, b, grav, drag, groundY = -1e9, rot = 0, spin = 0, light = 1) {
    const i = this._next; this._next = (i + 1) % this.max;
    const j = i * 3, k = i * 13, P = this.P;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[j] = r; this.col[j + 1] = g; this.col[j + 2] = b;
    P[k] = 0; P[k + 1] = ttl; P[k + 2] = s0; P[k + 3] = s1; P[k + 4] = a0; P[k + 5] = grav; P[k + 6] = drag; P[k + 7] = groundY; P[k + 8] = rot; P[k + 9] = spin; P[k + 10] = kind; P[k + 11] = P[k + 12] = light;
    this.live = Math.max(this.live, 1);
  }

  /** Let `count` billows look up the light where they have drifted to; they turn to it over a fraction of a second. */
  relight(count, lightAt) {
    const { P, pos, max } = this;
    for (let s = 0; s < max && count > 0; s++) {
      const i = this._look = (this._look + 1) % max, k = i * 13;
      if (P[k + 1] <= 0 || P[k + 10] !== PUFF) continue;
      P[k + 12] = lightAt(pos[i * 3], pos[i * 3 + 2]); count--;
    }
  }

  update(dt) {
    let n = 0;
    const turn = Math.min(1, dt * 7);
    const A = this.aPos.array, D = this.aData.array, C = this.aCol.array, { pos, vel, col, P } = this;
    if (this.live) {
      for (let i = 0; i < this.max; i++) {
        const k = i * 13, ttl = P[k + 1];
        if (ttl <= 0) continue;
        const life = (P[k] += dt), t = life / ttl;
        if (t >= 1) { P[k + 1] = 0; continue; }
        const j = i * 3, dr = Math.exp(-P[k + 6] * dt), kind = P[k + 10];
        vel[j] *= dr; vel[j + 2] *= dr; vel[j + 1] = vel[j + 1] * dr + P[k + 5] * dt;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        const gy = P[k + 7];
        if (pos[j + 1] < gy) {
          pos[j + 1] = gy;
          if (kind === CLOD && vel[j + 1] < -1.2) { vel[j + 1] *= -0.28; vel[j] *= 0.45; vel[j + 2] *= 0.45; P[k + 9] *= -0.5; } // one tired bounce
          else { vel[j] *= 0.3; vel[j + 2] *= 0.3; vel[j + 1] = 0; P[k + 9] = 0; if (kind === DROP) P[k + 1] = Math.min(ttl, life + 0.05); }
        }
        P[k + 8] += P[k + 9] * dt;
        const m = n * 4; A[n * 3] = pos[j]; A[n * 3 + 1] = pos[j + 1]; A[n * 3 + 2] = pos[j + 2];
        const soft = kind === PUFF || kind === SPRAY;
        D[m] = P[k + 2] + (P[k + 3] - P[k + 2]) * (soft ? Math.sqrt(t) : t);
        D[m + 1] = P[k + 8]; D[m + 2] = t; D[m + 3] = kind;
        const li = (P[k + 11] += (P[k + 12] - P[k + 11]) * turn);
        C[m] = col[j] * li; C[m + 1] = col[j + 1] * li; C[m + 2] = col[j + 2] * li;
        C[m + 3] = P[k + 4] * (soft ? (1 - t) * (1 - t * 0.35) * Math.min(1, life * 13 + 0.12) : Math.min(1, (1 - t) * 5));
        n++;
      }
      this.live = n;
    }
    for (const e of this.extra) {
      if (n >= this.max) break;
      const m = n * 4; A[n * 3] = e[0]; A[n * 3 + 1] = e[1]; A[n * 3 + 2] = e[2];
      D[m] = e[3]; D[m + 1] = e[8] || 0; D[m + 2] = e[8] == null ? 0 : 1; D[m + 3] = GLOW;
      C[m] = e[5]; C[m + 1] = e[6]; C[m + 2] = e[7]; C[m + 3] = e[4];
      n++;
    }
    this.points.visible = n > 0;
    this.points.geometry.setDrawRange(0, n);
    if (n) for (const a of [this.aPos, this.aData, this.aCol]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  dispose() { this.points.geometry.dispose(); this.points.material.dispose(); }
}

/** Ribbon marks on the ground: ring buffer of joined quads, shaded as pressed ground (see the header). */
class GroundMarks {
  constructor(max = 2600, knobby = 1) {
    this.max = max;
    const geo = new THREE.BufferGeometry();
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) { const v = i * 4; idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6); }
    const attr = (name, n) => { const a = new THREE.BufferAttribute(new Float32Array(max * 4 * n), n).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aPos = attr('position', 3); this.aCol = attr('aCol', 4); this.aUv = attr('aMark', 4);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uKnob: { value: knobby }, uLight: { value: new THREE.Color(1.1, 1, 0.9) } },
      vertexShader: /* glsl */`attribute vec4 aCol; attribute vec4 aMark; varying vec4 vC; varying vec4 vM;
        #include <fog_pars_vertex>
        void main(){ vC = aCol; vM = aMark; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      // aMark: across (−1..1, the tyre is |u| < 0.62), along (m), which edge faces the sun (−1..1), smear (0..1)
      fragmentShader: /* glsl */`varying vec4 vC; varying vec4 vM; uniform float uKnob; uniform vec3 uLight;
        #include <fog_pars_fragment>
        float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
        void main(){
          float u = vM.x, v = vM.y, au = abs(u), smear = vM.w;
          float w = fwidth(v) + 1e-4;
          float groove = 1.0 - smoothstep(0.52, 0.68, au);
          float berm = smoothstep(0.55, 0.72, au) * (1.0 - smoothstep(0.74, 1.0, au));
          // knobs: three staggered rows of blocks (knobby) or fine sipes (road tread)
          float row = floor((u + 0.62) * 2.42), pitch = mix(26.0, 13.0, uKnob);
          float fv = fract(v * pitch + row * 0.5 + (1.0 - uKnob) * au * 0.6);
          float block = smoothstep(0.08, 0.22, fv) * (1.0 - smoothstep(0.55, 0.7, fv));
          float fu = fract((u + 0.62) * 2.42);
          block *= mix(1.0, smoothstep(0.06, 0.2, fu) * (1.0 - smoothstep(0.8, 0.94, fu)), uKnob);
          float detail = (1.0 - smoothstep(0.012, 0.045, w)) * (1.0 - smear);
          float press = mix(mix(0.62, 0.9, smear), 0.38 + 0.62 * block, detail);
          // patchy ground: the print comes and goes
          float c = floor(v * 2.2), pf = fract(v * 2.2); pf = pf * pf * (3.0 - 2.0 * pf);
          float patchy = 0.62 + 0.38 * mix(h1(c), h1(c + 1.0), pf);
          float a = vC.a * groove * press * patchy;
          float lit = u * vM.z;                     // > 0: the berm that faces the sun
          vec3 col = vC.rgb; float b = berm * vC.a * patchy * (1.0 - smear * 0.6) * (0.55 + 0.45 * h1(floor(v * 17.0) + row));
          vec3 bc = lit > 0.0 ? vC.rgb * uLight * 6.5 : vC.rgb * 0.7;
          float o = a + b * (1.0 - a);
          if (o < 0.004) discard;
          gl_FragColor = vec4((col * a + bc * b * (1.0 - a)) / o, o);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.name = 'tyre-tracks'; this.mesh.visible = false;
    this.n = 0;
    this.w = [0, 1].map(() => ({ on: false, p: new THREE.Vector3(), l: new THREE.Vector3(), r: new THREE.Vector3(), joined: false, d: 0, a: 0, smear: 0 }));
  }

  /** Extend wheel w's print to p (world): ground normal n, half width hw, colour c, opacity a, smear 0..1. */
  add(w, p, n, hw, a, c, smear, sun) {
    const s = this.w[w];
    if (!s.on || s.p.distanceToSquared(p) > 9) { s.on = true; s.joined = false; s.p.copy(p); s.a = a; s.smear = smear; return; }
    const L = s.p.distanceTo(p);
    if (L < 0.22) return;
    const e = hw / 0.62;
    const side = _side.subVectors(p, s.p).cross(n).normalize();
    if (!s.joined) { s.l.copy(s.p).addScaledVector(side, -e); s.r.copy(s.p).addScaledVector(side, e); }
    const l = _l.copy(p).addScaledVector(side, -e), r = _r.copy(p).addScaledVector(side, e);
    const i = this.n % this.max; this.n++;
    const P = this.aPos.array, C = this.aCol.array, M = this.aUv.array;
    const lit = sun ? clamp((side.x * sun.x + side.z * sun.z) * 1.6, -1, 1) : 0;
    const put = (k, q, u, v, al, sm) => {
      const j = (i * 4 + k) * 3, m = (i * 4 + k) * 4;
      P[j] = q.x; P[j + 1] = q.y + 0.02; P[j + 2] = q.z;
      C[m] = c[0]; C[m + 1] = c[1]; C[m + 2] = c[2]; C[m + 3] = al;
      M[m] = u; M[m + 1] = v; M[m + 2] = lit; M[m + 3] = sm;
    };
    put(0, s.l, -1, s.d, s.a, s.smear); put(1, s.r, 1, s.d, s.a, s.smear);
    s.d = s.d > 500 ? 0 : s.d; // keep the pattern coordinate in float range
    const d1 = s.d + L;
    put(2, l, -1, d1, a, smear); put(3, r, 1, d1, a, smear);
    s.p.copy(p); s.l.copy(l); s.r.copy(r); s.d = d1; s.a = a; s.smear = smear; s.joined = true;
    for (const at of [this.aPos, this.aCol, this.aUv]) { at.addUpdateRange(i * 4 * at.itemSize, 4 * at.itemSize); at.needsUpdate = true; }
    this.mesh.visible = true;
    this.mesh.geometry.setDrawRange(0, Math.min(this.n, this.max) * 6);
  }

  break(w) { if (w == null) for (const s of this.w) s.on = false; else this.w[w].on = false; }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// print colours per surface (linear): [r, g, b, print alpha, smear alpha]
const MARK = {
  dirt: [0.07, 0.045, 0.028, 0.42, 0.62],
  mud: [0.035, 0.026, 0.017, 0.62, 0.72],
  grass: [0.045, 0.06, 0.018, 0.34, 0.5],
  gravel: [0.12, 0.11, 0.095, 0.3, 0.5],
  sand: [0.26, 0.2, 0.13, 0.5, 0.6],
  asphalt: [0.012, 0.012, 0.013, 0, 0.6],
};

// spray colours (linear): creek, muddy puddle
const WATER = [[1.05, 1.12, 1.17], [0.2, 0.155, 0.11]];

const _side = new THREE.Vector3(), _l = new THREE.Vector3(), _r = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4();
const NOZ = new THREE.Vector3(0, 1, 0);

export class Effects {
  /** @param {{world:any, model:any, seed?:number}} o */
  constructor({ world, model, seed = 5 }) {
    this.world = world;
    this.model = model;
    this.rng = mulberry32(seed);
    this.low = world?.quality === 'low';
    this.group = new THREE.Group();
    this.group.name = 'ride-effects';
    const fx = this.fx = new Particles(this.low ? 700 : 1800);
    fx.sunDir = world?.sunDir || null;
    // sun / sky light on the particles, from the world's own lights
    const U = fx.points.material.uniforms, sun = world?.sun, hemi = world?.hemi;
    if (sun) U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * 0.3);
    if (hemi) U.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.32).addScalar(0.1);
    // same names as before for callers that look at one kind
    const view = (kind, grav, drag) => ({ points: fx.points, emit: (x, y, z, vx, vy, vz, ttl, s0, s1, a, r, g, b, gy) => fx.emit(kind, x, y, z, vx, vy, vz, ttl, s0, s1, a, r, g, b, grav, drag, gy, this.rng() * 6.28, 0) });
    this.clods = view(CLOD, -9.81, 0.4); this.dust = view(PUFF, 0.25, 1.2); this.splash = view(DROP, -9.81, 0.5);
    this.smoke = view(PUFF, 0.5, 1.0); this.flame = view(GLOW, 0, 3);
    // what tyres this bike leaves behind
    const road = ['fz6', 'sm610', 'sx125', 'f900xr', 'vit401g1', 'vit401g2', 'tomos_a35', 'tomos_apn6'].includes(model?.id);
    this.tracks = new GroundMarks(this.low ? 1400 : 2800, road ? 0 : 1);
    this.skids = { mesh: this.tracks.mesh, break: (w) => this.tracks.break(w) };
    this.group.add(this.tracks.mesh, fx.points);
    this._acc = { clod: 0, dust: 0, splash: 0, mud: 0, pebble: 0, haze: 0, slide: 0, spray: 0 };
    this._wasRunning = null; this._thrHist = 0; this._rpmHist = 0; this._inWater = false;
    this._cold = 1; this._lightAt = (x, z) => this._sunAt(x, z);
    this._vx = 0; this._vz = 0;
    this._cp = [new THREE.Vector3(), new THREE.Vector3()];
    this.twoStroke = false; // set from the engine on the first update
    this._headlight();
    this._tailLamp();
  }

  /** Where the brake light sits (bike-root space), if this bike has one. */
  _tailLamp() {
    this.tail = null;
    const m = this.model;
    for (const [id, p] of m?.partById || []) {
      if (!/^(tail_?light|tailLight|tail_lamp|rear_light|tailTidy)$/i.test(id)) continue;
      const o = p.object || p.obj;
      if (!o) continue;
      m.root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(o);
      if (b.isEmpty()) continue;
      const c = b.getCenter(new THREE.Vector3()).applyMatrix4(_m.copy(m.root.matrixWorld).invert());
      const half = Math.min(0.05, (b.max.y - b.min.y) / 2);
      this.tail = new THREE.Vector3(c.x - half - 0.02, c.y, 0);
      break;
    }
  }

  _headlight() {
    const g = this.model.geometry, r = this.model.rig;
    this.headlightOn = false;
    if (g.headlightMount === 'none') return;
    // a real headlight is ~1 % of low sun at 5 m: visible in the forest shade / at dusk, not a floodlight
    const spot = new THREE.SpotLight(0xfff4e0, 9, 60, THREE.MathUtils.degToRad(22), 0.5, 1.6);
    spot.name = 'ride-headlight';
    spot.castShadow = false;
    const target = new THREE.Object3D();
    const hl = g.headlight || new THREE.Vector3(g.wheelbase - 0.08, 1.0, 0);
    this.model.root.updateMatrixWorld(true);
    let parent = this.model.root;
    const p = hl.clone(), tp = hl.clone().add(new THREE.Vector3(8, -1.4, 0));
    if (r.steer && g.headlightMount !== 'frame') {
      parent = r.steer;
      const toSteer = new THREE.Matrix4().copy(r.steer.matrixWorld).invert().multiply(this.model.root.matrixWorld);
      p.applyMatrix4(toSteer); tp.applyMatrix4(toSteer);
    }
    spot.position.copy(p).add(new THREE.Vector3(0.04, 0, 0));
    target.position.copy(tp);
    parent.add(spot, target);
    spot.target = target;
    this.headlight = spot;
    this._hlTarget = target;
    this.headlightOn = true;
  }

  setHeadlight(on) {
    if (!this.headlight) return;
    this.headlightOn = on;
    this.headlight.visible = on;
  }

  /** Wheel accessor (legacy fields / state contract). */
  _wheel(p, which) {
    const w = p[which];
    const st = p.state && typeof p.state === 'object' ? p.state : null;
    if (w && w.contactPoint) return w;
    // fallback: approximate from the state
    const o = (this[`_w_${which}`] ||= { contactPoint: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0), kappa: 0, locked: false, omega: 0, r: 0.35 });
    const pos = p.pos || st?.pos;
    if (pos) o.contactPoint.copy(pos);
    o.contact = st ? !!st.onGround?.[which] : !!p.grounded;
    o.kappa = st ? st.slip?.[which] || 0 : 0;
    o.surface = st?.surface || p.surface || 'dirt';
    return o;
  }

  /** Light on ground dust at (x, z): 1 in the sun, less where a tree along the sun ray shades the ground. */
  _sunAt(x, z) {
    const g = this.world?._treeGrid, S = this.world?.sunDir;
    if (!g || !S || S.y <= 0.05) return 1;
    const h = Math.hypot(S.x, S.z) || 1, ux = S.x / h, uz = S.z / h, tan = S.y / h, seen = this._seen ||= new Set();
    let y;
    seen.clear();
    for (let d = 0; d <= 36; d += 9) {
      const cx = Math.floor((x + ux * d) / 12), cz = Math.floor((z + uz * d) / 12);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const k = (cx + i) * 73856093 ^ (cz + j) * 19349663;
        if (seen.has(k)) continue; seen.add(k);
        const trees = g.get(k); if (!trees) continue;
        for (const t of trees) {
          const ox = t.x - x, oz = t.z - z, along = ox * ux + oz * uz, off = Math.abs(ox * uz - oz * ux);
          if (along < 0 || off > t.r * 0.8 || along * tan > t.r * 5) continue;
          // where the ray passes the crown: open under it, narrower towards the top
          y ??= this.world.height(x, z);
          const up = (y + along * tan - this.world.height(t.x, t.z)) / t.r;
          if (up > 0.6 && off < t.r * 0.8 * Math.min(1, 1.2 - up * 0.3)) return 0.65;
        }
      }
    }
    return 1;
  }

  /** Water over the ground at a contact point (m): the creek, or one of the puddles the world filled. */
  _depth(q) {
    const w = this.world, d = w?.waterDepth?.(q.x, q.z) || 0;
    if (d > 0) return d;
    this._pools ||= (w?.features || []).filter((F) => F.puddle && !F.water && F.waterY != null && w.trail).map((F) => ({ at: w.trail.sample(F.s0 + F.len / 2), r: F.len * 0.55, y: F.waterY }));
    for (const P of this._pools) if (Math.hypot(P.at.x - q.x, P.at.z - q.z) < P.r) return Math.max(0, P.y - q.y);
    return 0;
  }

  /** A soft billow of ground dust (colour from the surface, thinner on low quality's smaller budget). */
  _puff(x, y, z, vx, vy, vz, ttl, s0, s1, a, c, l, grav = 0.12, drag = 1.5) {
    const r = this.rng, k = l * (0.9 + r() * 0.2);
    this.fx.emit(PUFF, x, y, z, vx, vy, vz, ttl, s0, s1, a, Math.min(1, (c[0] * 0.92 + 0.12) * k), Math.min(1, (c[1] * 0.92 + 0.105) * k), Math.min(1, (c[2] * 0.92 + 0.085) * k), grav, drag, -1e9, r() * 6.28, (r() - 0.5) * 0.8, this._sunAt(x, z));
  }

  _clod(x, y, z, vx, vy, vz, size, c, gy) {
    const r = this.rng, sh = (0.45 + r() * 0.45) * this._shade;
    this.fx.emit(CLOD, x, y, z, vx, vy, vz, 0.7 + r() * 0.8, size, size * 0.8, 1, c[0] * sh, c[1] * sh, c[2] * sh, -9.81, 0.25, gy, r() * 6.28, (r() - 0.5) * 22);
  }

  /**
   * @param {number} dt
   * @param {{phys:any, root:THREE.Object3D, fired:boolean, throttle:number, rpm:number, exhaustWorld?:THREE.Vector3}} s
   */
  update(dt, s) {
    if (!(dt > 0)) dt = 0;
    const p = s.phys, rng = this.rng, fxs = this.fx, A = this._acc;
    const rear = this._wheel(p, 'rear'), front = this._wheel(p, 'front');
    const speed = p.speed || 0;
    const yaw = p.visualYaw ?? p.yaw ?? 0, path = p.yaw ?? yaw;
    const fx = Math.cos(yaw), fz = -Math.sin(yaw), px = Math.cos(path), pz = -Math.sin(path);
    const crashed = !!p.crashed;
    const rSurf = rear.surface || p.surface || 'dirt';
    const S = surf(rSurf), c = S.color;
    const lowK = this.low ? 0.5 : 1;
    // contact points as drawn: the drift angle turns the bike about its centre, the physics point doesn't
    const drift = p.drift || 0, cd = Math.cos(drift), sd = Math.sin(drift);
    const at = [rear, front].map((w, i) => {
      const q = this._cp[i], o = p.pos;
      q.copy(w.contactPoint);
      if (o && drift) { const dx = q.x - o.x, dz = q.z - o.z; q.x = o.x + dx * cd + dz * sd; q.z = o.z - dx * sd + dz * cd; }
      return q;
    });
    const cp = at[0];
    this._shade = this._sunAt(cp.x, cp.z);
    fxs.relight(6, this._lightAt);
    // emission points spread over the path of this frame (no clumps at speed)
    const step = speed * dt;
    // ── roost, spray and dust from the rear tyre ──
    if (rear.contact && !crashed) {
      // one path for every slide: the tread's speed over the ground, spinning (drive > 0), locked (drive < 0) or sideways
      const drive = (rear.kappa || 0) * Math.max(speed, 2.5), slipV = Math.hypot(drive, sd * speed);
      const slip = slipV / Math.max(speed, 2.5), spin = slipV > 0 ? Math.max(0, drive) / slipV : 0; // spin 1 = thrown back, 0 = pushed along
      this._slipV = slipV; this._slip = slip;
      const loose = rSurf === 'rock' || rSurf === 'asphalt' ? 0.05 : rSurf === 'gravel' ? 0.9 : rSurf === 'grass' ? 0.6 : 1;
      const dig = slip > 0.06 && !isWater(rSurf) ? Math.min(1, (slip - 0.04) * 3.2) * loose : 0;
      const much = 0.3 + 0.7 * spin; // a sliding tyre ploughs, it doesn't fling
      A.clod += dig * much * (14 + slipV * 9) * lowK * dt;
      A.spray += dig * much * (10 + slipV * 5) * lowK * dt;
      while (A.clod >= 1) {
        A.clod -= 1;
        const v = Math.min(13, 0.8 + slipV * (0.45 + rng() * 0.45)), up = Math.min(6.5, 1.2 + v * much * (0.25 + rng() * 0.5)), sw = (rng() - 0.5) * (0.8 + v * 0.32), b = rng() * step;
        const back = v * (1.4 * spin - 0.4); // pushed forwards by a locked wheel
        this._clod(cp.x - fx * (0.12 + b), cp.y + 0.05, cp.z - fz * (0.12 + b), -fx * back + fz * sw + px * speed * 0.15, up, -fz * back - fx * sw + pz * speed * 0.15,
          (rng() < 0.12 ? 0.055 : 0.018 + rng() * 0.026) * (S.wet ? 1.5 : 1), c, cp.y - 0.02);
      }
      while (A.spray >= 1) {
        A.spray -= 1;
        const v = Math.min(11, 0.6 + slipV * (0.35 + rng() * 0.4)), sw = (rng() - 0.5) * (0.6 + v * 0.25), dk = S.wet ? 0.5 : 0.72, back = v * (1.4 * spin - 0.4);
        this._puff(cp.x - fx * 0.15, cp.y + 0.08, cp.z - fz * 0.15, -fx * back + fz * sw, 0.9 + v * much * (0.2 + rng() * 0.3), -fz * back - fx * sw,
          0.35 + rng() * 0.35, 0.09, 0.55 + rng() * 0.5, 0.5, c, dk, -6, 1.4);
      }
      // pebbles flicked up by the tread at speed
      if (loose > 0.5 && speed > 6) { A.pebble += (speed - 5) * 0.55 * loose * lowK * dt; while (A.pebble >= 1) { A.pebble -= 1; const sw = (rng() - 0.5) * 1.8; this._clod(cp.x - fx * 0.2, cp.y + 0.06, cp.z - fz * 0.2, px * speed * 0.35 + fz * sw, 0.8 + rng() * 2.2, pz * speed * 0.35 - fx * sw, 0.012 + rng() * 0.018, c, cp.y - 0.02); } }
      // dust: a sheet peeling off both sides of the tyre; any slide adds to it
      const dusty = S.wet ? 0 : S.dust || 0;
      if (dusty) {
        const sl = 0.6 * (1 - Math.exp(-slipV / 3)) * Math.min(1, slip * 4);
        A.dust += dusty * (Math.max(0, speed - 3) * 1.9 + sl * 70) * lowK * dt;
        while (A.dust >= 1) {
          A.dust -= 1;
          const sg = rng() < 0.5 ? -1 : 1, sw = sg * (0.25 + rng() * (0.7 + speed * 0.035)), b = rng() * step + 0.25, big = 1.3 + rng() * (1.1 + Math.min(1.4, speed * 0.05)), wk = 0.3 + rng() * 0.35; // the wake drags it along
          this._puff(cp.x - fx * b, cp.y + 0.1, cp.z - fz * b, px * speed * wk + fz * sw, 0.3 + rng() * 0.6, pz * speed * wk - fx * sw,
            1.2 + rng() * 1.9, 0.3, big, (0.24 + 0.24 * Math.min(1, sl * 2.5)) * (0.45 + 0.55 * dusty) / Math.sqrt(lowK), c, 1.08);
        }
      }
      // mud flung off the tyre
      if (rSurf === 'mud' && speed > 1.5) {
        A.mud += (speed * 2.2 + slip * 36) * lowK * dt;
        while (A.mud >= 1) {
          A.mud -= 1;
          const sp = 1.2 + speed * 0.2 + slipV * 0.4, sw = (rng() - 0.5) * 2.2;
          this._clod(cp.x - fx * 0.2, cp.y + 0.2 + rng() * 0.3, cp.z - fz * 0.2, -fx * sp * (0.3 + rng() * 0.5) + fz * sw, sp * (0.5 + rng() * 0.6), -fz * sp * (0.3 + rng() * 0.5) - fx * sw, 0.025 + rng() * 0.04, [0.1, 0.075, 0.05], cp.y - 0.15);
        }
      }
    }
    // a crashed bike ploughs: dust and clods from under it while it slides
    if (crashed && speed > 0.8 && p.pos) {
      A.slide += Math.min(26, 6 + speed * 2) * lowK * dt;
      const gy = this.world?.height ? this.world.height(p.pos.x, p.pos.z) : p.pos.y - 0.3;
      while (A.slide >= 1) {
        A.slide -= 1;
        const ox = (rng() - 0.5) * 1.3, oz = (rng() - 0.5) * 1.3, vx = p.vel?.x || 0, vz = p.vel?.z || 0;
        if (!S.wet && (S.dust || 0) > 0.05) this._puff(p.pos.x + ox, gy + 0.12, p.pos.z + oz, vx * 0.3 + (rng() - 0.5) * 1.6, 0.4 + rng() * 0.7, vz * 0.3 + (rng() - 0.5) * 1.6, 1 + rng() * 1.3, 0.25, 1.2 + rng() * 1.1, 0.26, c, 1.05);
        if (rng() < 0.7) this._clod(p.pos.x + ox, gy + 0.06, p.pos.z + oz, vx * (0.4 + rng() * 0.6) + (rng() - 0.5) * 3, 1 + rng() * 2.8, vz * (0.4 + rng() * 0.6) + (rng() - 0.5) * 3, 0.02 + rng() * 0.035, c, gy);
      }
    }
    // ── water: two wings of spray off each tyre, big splash on entry ──
    const fSurf = front.surface || rSurf;
    const wet = [front, rear].map((w, i) => !!w.contact && !crashed && (isWater(w.surface || rSurf) || (S.wet || surf(fSurf).wet ? this._depth(at[1 - i]) > 0.015 : false)));
    const inWater = wet[0] || wet[1];
    this._fx = fx; this._fz = fz;
    if (inWater && !this._inWater && speed > 1.5) this.splashBurst(wet[0] ? at[1] : at[0], Math.min(1.8, speed / 6), true, WATER[isWater(wet[0] ? fSurf : rSurf) ? 0 : 1]);
    this._inWater = inWater;
    if (inWater && speed > 0.8) {
      A.splash += speed * 9 * lowK * dt;
      while (A.splash >= 1) {
        A.splash -= 1;
        [front, rear].forEach((w, i) => {
          if (!wet[i]) return;
          const q = at[1 - i], sg = rng() < 0.5 ? -1 : 1, k = Math.min(1.7, speed / 6) * (i ? 0.8 : 1.15);
          const out = (0.8 + rng() * 1.6) * k, up = (1.0 + rng() * 2.4) * k, l = this._shade * (0.8 + rng() * 0.2);
          const W = WATER[isWater((i ? rear : front).surface || rSurf) ? 0 : 1];
          fxs.emit(DROP, q.x + fz * sg * 0.12, q.y + 0.08, q.z - fx * sg * 0.12, fz * sg * out * 1.5 + px * speed * 0.45, up, -fx * sg * out * 1.5 + pz * speed * 0.45,
            0.5 + rng() * 0.5, 0.02 + rng() * 0.035, 0.014, 0.9, W[0] * l, W[1] * l, W[2] * l, -9.81, 0.4, q.y - 0.12, 0, 0);
          fxs.emit(SPRAY, q.x + fz * sg * 0.15, q.y + 0.1, q.z - fx * sg * 0.15, fz * sg * out * 1.25 + px * speed * 0.4, up * 0.8, -fx * sg * out * 1.25 + pz * speed * 0.4,
            0.35 + rng() * 0.35, 0.1, 0.35 + rng() * 0.3 + 0.25 * k, 0.75, W[0] * l, W[1] * l, W[2] * l, -6.5, 0.8, q.y, rng() * 6.28, (rng() - 0.5) * 3);
        });
      }
    }
    // ── tyre prints along each wheel's own path ──
    const sun = this.world?.sunDir;
    [rear, front].forEach((w, i) => {
      const M = MARK[w.surface || rSurf];
      if (!w.contact || !M || !(speed > 0.5) || crashed) { this.tracks.break(i); return; }
      // the rear tyre smears by the slide worked out above, whatever caused it; the front only by its own lock
      const sv = i ? Math.abs(w.kappa || 0) * Math.max(speed, 2.5) : this._slipV;
      const slide = clamp((sv / Math.max(speed, 2.5) - 0.12) * 2.6, 0, 1) * Math.min(1, sv / 1.5);
      const load = w.N && w.Nstatic ? clamp(w.N / w.Nstatic, 0.45, 1.35) : 1;
      const a = (M[3] + (M[4] - M[3]) * slide) * load;
      const hw = (w.profile ? w.profile * 0.8 : i ? 0.04 : 0.055) * (0.94 + 0.12 * load) * (1 + slide * 0.12) + (i ? 0 : 0.07 * Math.abs(sd)); // sideways it sweeps with the length of its contact patch
      this.tracks.add(i, at[i], w.normal || NOZ, hw, Math.min(0.9, a), M, slide, sun);
    });
    // ── exhaust ──
    const eng = p.engine, ex = s.exhaustWorld, rpm = s.rpm || 0;
    const running = eng ? !!eng.running : rpm > 300;
    this.twoStroke = (eng?.p?.cycle ?? eng?.specs?.engine?.cycle ?? this.model?.specs?.engine?.cycle) === 2 || /^tomos/.test(this.model?.id || '');
    const thr = Math.max(0, s.throttle || 0), vx = p.vel?.x || 0, vz = p.vel?.z || 0;
    this._vx = vx; this._vz = vz;
    if (this._wasRunning === false && running && ex) this.puff('start', ex);
    this._wasRunning = running;
    if (ex && running) {
      this._cold = Math.max(0.35, this._cold - dt / 70); // burns off as the pipe warms
      if (this.twoStroke) {
        // premix haze: every firing adds oil mist; a closed throttle loads the pipe, opening it clears it in one go
        const f = Math.min(1.2, rpm / 6000), clear = thr > this._thrHist + 0.25 ? 2 : 1;
        // at speed the puffs would string out like beads: more, thinner and longer ones make one veil of it
        const rate = (5 + 26 * f * (0.35 + 0.65 * thr)) * (0.55 + 0.45 * this._cold), more = Math.min(2.2, Math.max(1, speed / 0.35 / rate));
        A.haze += rate * more * clear * lowK * dt;
        while (A.haze >= 1) {
          A.haze -= 1;
          const l = 0.9 + rng() * 0.2, j = 0.8 + 2.2 * f, b = rng() * dt;
          fxs.emit(PUFF, ex.x - vx * b, ex.y, ex.z - vz * b, vx * 0.55 - fx * j + (rng() - 0.5) * 0.35, 0.12 + rng() * 0.25, vz * 0.55 - fz * j + (rng() - 0.5) * 0.35,
            0.9 + rng() * 1.3, 0.05 + Math.min(0.2, speed * 0.02) * (0.6 + rng() * 0.8), 0.5 + rng() * 0.6 + 0.25 * this._cold, (0.1 + 0.16 * this._cold) * (0.8 + 0.4 * thr) / Math.sqrt(lowK) / more ** 0.8 * (1 - 0.2 * Math.min(1, speed / 12)), 0.56 * l, 0.61 * l, 0.69 * l, 0.22, 1.9, -1e9, rng() * 6.28, (rng() - 0.5) * 1.6, this._shade);
        }
      } else if (s.fired && rpm < 2200 && speed < 3 && rng() < 0.3 * this._cold) {
        // a cold four-stroke only breathes a little vapour at idle
        fxs.emit(PUFF, ex.x, ex.y, ex.z, vx - fx * 1.1, 0.25, vz - fz * 1.1, 0.7 + rng() * 0.6, 0.06, 0.5, 0.1 * this._cold, 0.75, 0.77, 0.8, 0.4, 1.4, -1e9, rng() * 6.28, 0);
      }
      // backfire: snapping the throttle shut from high rpm
      if (!this.twoStroke && this._thrHist > 0.65 && thr < 0.08 && this._rpmHist > 4200 && rng() < 0.55) this.puff('backfire', ex);
    }
    this._thrHist = this._thrHist * Math.exp(-dt * 6) + thr * (1 - Math.exp(-dt * 6));
    if (thr > this._thrHist) this._thrHist = thr;
    this._rpmHist = rpm;
    // ── lamps ──
    fxs.extra.length = 0;
    const root = this.model?.root;
    if (root?.matrixWorld && !crashed) {
      const brake = Math.max(p.input?.frontBrake || 0, p.input?.rearBrake || 0) > 0.05;
      if (this.tail && this.headlight && (brake || this.headlightOn)) {
        const q = _p.copy(this.tail).applyMatrix4(root.matrixWorld);
        if (brake) fxs.extra.push([q.x, q.y, q.z, 0.7, 0.42, 1, 0.012, 0.004], [q.x, q.y, q.z, 0.2, 0.55, 1, 0.03, 0.01]);
        else fxs.extra.push([q.x, q.y, q.z, 0.2, 0.22, 1, 0.05, 0.02]);
      }
      if (this.headlight && this.headlightOn) {
        this.headlight.updateWorldMatrix(true, false);
        const q = _p.setFromMatrixPosition(this.headlight.matrixWorld);
        fxs.extra.push([q.x + fx * 0.06, q.y, q.z + fz * 0.06, 0.42, 0.4, 1, 0.93, 0.78, Math.atan2(-fz, fx)]);
      }
    }
    fxs.update(dt);
  }

  /** Exhaust events: 'start' (smoke cloud), 'backfire' (flame pop + smoke), 'stall'. */
  puff(kind = 'start', at = null) {
    const rng = this.rng, fxs = this.fx;
    const e = at || this._lastEx;
    if (!e) return;
    this._lastEx = e.clone ? e.clone() : e;
    const fx = this._fx ?? 1, fz = this._fz ?? 0, sh = this._shade ?? 1;
    const smoke = (n, sp, ttl, s1, a, c) => {
      for (let k = 0; k < n; k++) {
        const v = sp * (0.5 + rng());
        fxs.emit(PUFF, e.x, e.y, e.z, this._vx * 0.7 - fx * v + (rng() - 0.5) * 0.7, 0.15 + rng() * 0.45, this._vz * 0.7 - fz * v + (rng() - 0.5) * 0.7, ttl * (0.7 + rng() * 0.8), 0.08, s1 * (0.7 + rng() * 0.6), a, c[0] * sh, c[1] * sh, c[2] * sh, 0.3, 1.8, -1e9, rng() * 6.28, (rng() - 0.5) * 1.5);
      }
    };
    if (kind === 'start' || kind === 'stall') {
      if (this.twoStroke) smoke(kind === 'start' ? 22 : 8, 1.6, 2, 1.3, 0.3, [0.45, 0.52, 0.63]);
      else smoke(kind === 'start' ? 10 : 5, 1.3, 1.2, 0.9, 0.16, [0.6, 0.62, 0.66]);
    } else if (kind === 'backfire') {
      for (let k = 0; k < 7; k++) fxs.emit(GLOW, e.x - fx * 0.05, e.y, e.z - fz * 0.05, this._vx - fx * (3 + rng() * 3) + (rng() - 0.5), rng() - 0.3, this._vz - fz * (3 + rng() * 3) + (rng() - 0.5),
        0.05 + rng() * 0.05, 0.2, 0.06, 0.6, 1.0, 0.45 + rng() * 0.2, 0.12, 0, 0);
      smoke(5, 1.6, 0.8, 0.8, 0.18, [0.45, 0.45, 0.47]);
    }
  }

  /** Big water (or mud) splash: a crown of droplets inside a white burst. */
  splashBurst(at, strength = 1, water = true, w = WATER[0]) {
    const rng = this.rng, fxs = this.fx, k = this.low ? 0.5 : 1, n = Math.round((26 + 46 * Math.min(2, strength)) * k);
    const fx = this._fx ?? 1, fz = this._fz ?? 0, sh = this._shade ?? 1;
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, sp = (0.8 + rng() * 2.4) * strength, l = (0.75 + rng() * 0.25) * sh;
      const vx = Math.cos(a) * sp + fx * strength * 2.2, vy = 1.6 + rng() * 3.4 * strength, vz = Math.sin(a) * sp + fz * strength * 2.2;
      if (water) fxs.emit(DROP, at.x, at.y + 0.1, at.z, vx, vy, vz, 0.6 + rng() * 0.7, 0.02 + rng() * 0.04, 0.014, 0.9, w[0] * l, w[1] * l, w[2] * l, -9.81, 0.4, at.y - 0.1);
      else this._shade = sh, this._clod(at.x, at.y + 0.1, at.z, vx, vy * 0.8, vz, 0.025 + rng() * 0.045, [0.1, 0.075, 0.05], at.y - 0.1);
    }
    // two torn sheets, from the tyre outwards: the fast rags go far and high, the slow ones stay as foam at the wheel
    if (water) for (let i = 0; i < 44 * k; i++) {
      const sg = i & 1 ? 1 : -1, f = rng(), o = (0.2 + f * 2.8) * strength, l = (0.85 + rng() * 0.15) * sh, run = (0.6 + rng() * 2) * strength;
      fxs.emit(SPRAY, at.x, at.y + 0.1, at.z, fz * sg * o + fx * run, (0.7 + f * 1.6 + rng() * 1.2) * strength, -fx * sg * o + fz * run,
        0.4 + rng() * 0.5, 0.12, 0.4 + rng() * 0.4 + 0.2 * strength, 0.75, w[0] * l, w[1] * l, w[2] * l, -7, 0.8, at.y, rng() * 6.28, (rng() - 0.5) * 3);
    }
  }

  /** Touchdown / crash: a flat ring of dust blown out from under the tyres plus clods (splash in water / mud). */
  /** @param {number} [puff=1] size of the dust puffs (a crash uses small ones: the bike has to stay visible) */
  burst(at, strength = 1, surface = 'dirt', puff = 1) {
    const S = surf(surface), c = S.color, rng = this.rng;
    if (this._shade == null) this._shade = 1;
    if (isWater(surface)) { this.splashBurst(at, strength * 1.2, true); return; }
    if (S.wet) { this.splashBurst(at, strength * 0.8, false); return; }
    const lk = this.low ? 0.55 : 1, k = Math.min(1.5, strength), dusty = (S.dust ?? 1) * 0.8 + 0.1;
    const fx = this._fx ?? 1, fz = this._fz ?? 0, v = this.world && this._cp ? 1 : 0;
    for (let i = 0; i < (8 + 20 * k) * lk; i++) {
      const a = rng() * Math.PI * 2, sp = (1.2 + rng() * 2.6) * (0.5 + 0.6 * k), o = v ? (rng() - 0.3) * 1.2 : 0;
      this._puff(at.x + fx * o + Math.cos(a) * 0.15, at.y + 0.08, at.z + fz * o + Math.sin(a) * 0.15, Math.cos(a) * sp, 0.12 + rng() * 0.5, Math.sin(a) * sp, (0.8 + rng() * 1.3) * Math.sqrt(puff), 0.2 * puff, (0.9 + rng() * (0.8 + 0.8 * k)) * puff, (0.2 + 0.16 * k) * dusty, c, 1.05, 0.08, 2.4);
    }
    for (let i = 0; i < 12 * k * lk; i++) {
      const a = rng() * Math.PI * 2, sp = 1 + rng() * 2.8 * k;
      this._clod(at.x, at.y + 0.05, at.z, Math.cos(a) * sp, 1.2 + rng() * 2.4, Math.sin(a) * sp, 0.018 + rng() * 0.035, c, at.y - 0.03);
    }
  }

  dispose() {
    this.fx.dispose(); this.tracks.dispose();
    this.headlight?.removeFromParent();
    this._hlTarget?.removeFromParent();
    this.headlight?.dispose?.();
    this.group.removeFromParent();
  }
}
