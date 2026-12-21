// Ride effects:
//  • rear-wheel roost (clods) and dust that depend on the surface under the tyre and
//    the wheel slip; a lingering dust trail on dry ground; landing / crash bursts
//  • water & mud: bow-wave spray + droplets in the creek, a big splash on entry, mud
//    flung off the tyres
//  • tyre tracks (faint imprints on soft ground) and darker skid marks laid on the terrain
//  • exhaust: puffs on low-rpm firing / throttle snaps, a smoke cloud on engine start,
//    a flame pop + smoke on backfire (closing the throttle from high rpm)
//  • the headlight (spot light on the steering head)
// Public: update(dt, ctx), burst(at, strength, surface), splashBurst(at, strength), puff(kind),
// setHeadlight(on), skids / tracks (break(w)), clods / dust / splash / smoke particle systems.
// Defensive about the physics object (works with the legacy fields and the `state` contract).
import * as THREE from 'three';
import * as PHYS from './physics.js';
import { SURFACE_GRIP } from './track.js';
import { mulberry32 } from './noise.js';

const surf = (name) => (PHYS.SURFACES && PHYS.SURFACES[name]) || SURFACE_GRIP[name] || SURFACE_GRIP.dirt;
const isWater = (name) => name === 'water';

const VERT = /* glsl */`
  attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
  varying float vAlpha; varying vec3 vColor;
  uniform float uScale;
  #include <fog_pars_vertex>
  void main() {
    vAlpha = aAlpha; vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FRAG = /* glsl */`
  varying float vAlpha; varying vec3 vColor;
  uniform float uSoft;
  #include <fog_pars_fragment>
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = dot(p, p);
    if (r > 1.0) discard;
    float a;
    if (uSoft > 0.5) {
      // soft puff with a little internal structure
      float n = sin(p.x * 7.0 + vAlpha * 40.0) * sin(p.y * 6.0 - vAlpha * 31.0) * 0.12;
      a = (1.0 - r) * (1.0 - r) * (0.9 + n);
    } else a = 1.0;
    // simple shading: lighter top-left
    vec3 col = vColor * (uSoft > 0.5 ? (1.0 - 0.18 * p.y) : (1.0 - 0.35 * (p.y - p.x) * 0.5));
    gl_FragColor = vec4(col, vAlpha * a);
    #include <fog_fragment>
    #include <colorspace_fragment>
  }`;

class Particles {
  constructor(max, { soft = false, blending = THREE.NormalBlending, gravity = -9.81, drag = 0.5, name = 'particles' } = {}) {
    this.max = max;
    this.gravity = gravity; this.drag = drag;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.ttl = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.size1 = new Float32Array(max);
    this.alpha0 = new Float32Array(max);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    this.colors = new Float32Array(max * 3);
    this.ground = new Float32Array(max);
    this.live = 0;
    this._next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 600 }, uSoft: { value: soft ? 1 : 0 } }]),
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.name = name;
  }

  emit(x, y, z, vx, vy, vz, ttl, s0, s1, a0, r, g, b, groundY = -Infinity) {
    const i = this._next;
    this._next = (this._next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = 0; this.ttl[i] = ttl; this.size0[i] = s0; this.size1[i] = s1; this.alpha0[i] = a0;
    this.colors[i * 3] = r; this.colors[i * 3 + 1] = g; this.colors[i * 3 + 2] = b;
    this.ground[i] = groundY;
    this.live = this.max; // conservative: update scans everything once something was emitted
  }

  update(dt) {
    if (!this.live) return;
    const g = this.gravity, dr = Math.exp(-this.drag * dt);
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.ttl[i] <= 0) { this.alphas[i] = 0; this.sizes[i] = 0; continue; }
      this.life[i] += dt;
      const t = this.life[i] / this.ttl[i];
      if (t >= 1) { this.ttl[i] = 0; this.alphas[i] = 0; this.sizes[i] = 0; continue; }
      alive++;
      const j = i * 3;
      this.vel[j] *= dr; this.vel[j + 2] *= dr; this.vel[j + 1] = this.vel[j + 1] * dr + g * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < this.ground[i]) { this.pos[j + 1] = this.ground[i]; this.vel[j] *= 0.3; this.vel[j + 2] *= 0.3; this.vel[j + 1] = 0; }
      this.sizes[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * Math.sqrt(t);
      this.alphas[i] = this.alpha0[i] * (1 - t) * Math.min(1, t * 10);
    }
    if (!alive) this.live = 0;
    const geo = this.points.geometry;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
  }

  dispose() { this.points.geometry.dispose(); this.points.material.dispose(); }
}

/** Ribbon marks on the ground (tyre tracks / skids): ring buffer of quads with per-vertex colour+alpha. */
class GroundMarks {
  constructor(max = 900, { name = 'marks', offset = 6 } = {}) {
    this.max = max;
    const pos = new Float32Array(max * 4 * 3);
    const col = new Float32Array(max * 4 * 4);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) { const v = i * 4; idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i * 6); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset * 2,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `attribute vec4 aCol; varying vec4 vC; varying float vU;
        #include <fog_pars_vertex>
        void main(){ vC = aCol; vU = float(gl_VertexID % 2); vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `varying vec4 vC; varying float vU;
        #include <fog_pars_fragment>
        void main(){
          // tread pattern across the mark + soft edges
          float edge = smoothstep(0.0, 0.18, vU) * (1.0 - smoothstep(0.82, 1.0, vU));
          gl_FragColor = vec4(vC.rgb, vC.a * edge);
        #include <fog_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = name;
    this.n = 0;
    this.last = [null, null];
    this._side = new THREE.Vector3();
  }

  /** Add a segment for wheel w from its last point to p (world), width wd, colour c, opacity a. */
  add(w, p, n, side, wd = 0.11, a = 0.55, c = [0.11, 0.08, 0.05]) {
    const last = this.last[w];
    if (!last || last.distanceTo(p) > 2.5) { this.last[w] = p.clone(); return; }
    if (last.distanceTo(p) < 0.3) return;
    const i = this.n % this.max;
    this.n++;
    const pos = this.mesh.geometry.attributes.position.array;
    const col = this.mesh.geometry.attributes.aCol.array;
    const lift = 0.025;
    const put = (k, v, s) => { pos[(i * 4 + k) * 3] = v.x + side.x * s; pos[(i * 4 + k) * 3 + 1] = v.y + lift; pos[(i * 4 + k) * 3 + 2] = v.z + side.z * s; };
    put(0, last, -wd / 2); put(1, last, wd / 2); put(2, p, -wd / 2); put(3, p, wd / 2);
    for (let k = 0; k < 4; k++) { col[(i * 4 + k) * 4] = c[0]; col[(i * 4 + k) * 4 + 1] = c[1]; col[(i * 4 + k) * 4 + 2] = c[2]; col[(i * 4 + k) * 4 + 3] = a; }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aCol.needsUpdate = true;
    this.last[w].copy(p);
  }

  break(w) { if (w == null) { this.last[0] = this.last[1] = null; } else this.last[w] = null; }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// mark colours per surface (linear): [r,g,b, track alpha, skid alpha]
const MARK = {
  dirt: [0.075, 0.05, 0.03, 0.24, 0.55],
  mud: [0.04, 0.03, 0.02, 0.5, 0.65],
  grass: [0.05, 0.07, 0.02, 0.22, 0.4],
  gravel: [0.12, 0.11, 0.1, 0.22, 0.45],
  sand: [0.3, 0.24, 0.16, 0.35, 0.5],
};

const _v = new THREE.Vector3(), _side = new THREE.Vector3();

export class Effects {
  /** @param {{world:any, model:any, seed?:number}} o */
  constructor({ world, model, seed = 5 }) {
    this.world = world;
    this.model = model;
    this.rng = mulberry32(seed);
    this.group = new THREE.Group();
    this.group.name = 'ride-effects';
    this.clods = new Particles(1200, { soft: false, gravity: -9.81, drag: 0.4, name: 'fx-clods' });
    this.dust = new Particles(900, { soft: true, gravity: 0.25, drag: 1.2, name: 'fx-dust' });
    this.splash = new Particles(900, { soft: false, gravity: -9.81, drag: 0.5, name: 'fx-splash' });
    this.smoke = new Particles(220, { soft: true, gravity: 0.5, drag: 1.0, name: 'fx-smoke' });
    this.flame = new Particles(60, { soft: true, gravity: 0, drag: 3, blending: THREE.AdditiveBlending, name: 'fx-flame' });
    this.tracks = new GroundMarks(2400, { name: 'tyre-tracks', offset: 5 });
    this.skids = new GroundMarks(900, { name: 'skid-marks', offset: 6 });
    this.group.add(this.tracks.mesh, this.skids.mesh, this.clods.points, this.dust.points, this.splash.points, this.smoke.points, this.flame.points);
    this._acc = { clod: 0, dust: 0, splash: 0, trail: 0, mud: 0 };
    this._wasRunning = null;
    this._thrHist = 0;
    this._rpmHist = 0;
    this._inWater = false;
    this._headlight();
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

  /**
   * @param {number} dt
   * @param {{phys:any, root:THREE.Object3D, fired:boolean, throttle:number, rpm:number, exhaustWorld?:THREE.Vector3}} s
   */
  update(dt, s) {
    if (!(dt > 0)) dt = 0;
    const p = s.phys, rng = this.rng;
    const rear = this._wheel(p, 'rear'), front = this._wheel(p, 'front');
    const speed = p.speed || 0;
    const yaw = p.visualYaw ?? p.yaw ?? 0;
    const fx = Math.cos(yaw), fz = -Math.sin(yaw);
    const crashed = !!p.crashed;
    const rSurf = rear.surface || p.surface || 'dirt';
    const S = surf(rSurf);
    // ── roost from the rear tyre (slip × speed) ──
    if (rear.contact && !crashed) {
      const slip = Math.max(0, rear.kappa || 0);
      const wheelV = (rear.omega || 0) * (rear.r || 0.35);
      const cp = rear.contactPoint;
      const loose = rSurf === 'rock' ? 0.15 : rSurf === 'gravel' ? 0.8 : rSurf === 'grass' ? 0.55 : 1;
      const rate = (slip > 0.05 ? Math.min(1, (slip - 0.03) * 3) * (10 + Math.abs(wheelV) * 20) : 0) * loose * (isWater(rSurf) ? 0 : 1);
      this._acc.clod += rate * dt;
      while (this._acc.clod >= 1) {
        this._acc.clod -= 1;
        const sp = Math.min(15, 2 + Math.abs(wheelV) * 0.6);
        const up = 0.35 + rng() * 0.9;
        const side = (rng() - 0.5) * 1.8;
        const c = S.color, sh = 0.55 + rng() * 0.5;
        const big = S.wet ? 1.6 : rSurf === 'gravel' ? 0.8 : 1;
        this.clods.emit(cp.x - fx * 0.15, cp.y + 0.05, cp.z - fz * 0.15,
          -fx * sp * (0.6 + rng() * 0.5) + fz * side, sp * up * 0.55, -fz * sp * (0.6 + rng() * 0.5) - fx * side,
          0.6 + rng() * 0.9, (0.02 + rng() * 0.05) * big, 0.02, 1, c[0] * sh * 0.7, c[1] * sh * 0.7, c[2] * sh * 0.7, cp.y - 0.05);
      }
      // dust: speed on dusty surfaces + slip, rising behind the tyre
      const dusty = S.dust || 0;
      // (wheelspin dust is capped: a tyre spinning against a van / in a rut at walking pace kept piling
      //  dust on one spot until the screen went white — slip counts up to 0.35, at half rate when crawling)
      const slipD = Math.min(slip, 0.35) * (0.5 + 0.5 * Math.min(1, speed / 4));
      const dustRate = dusty * (Math.max(0, speed - 2.5) * 1.1 + slipD * 70) * (S.wet ? 0 : 1);
      this._acc.dust += dustRate * dt;
      while (this._acc.dust >= 1) {
        this._acc.dust -= 1;
        const c = S.color, l = 1.25 + rng() * 0.25;
        this.dust.emit(cp.x - fx * 0.35 + (rng() - 0.5) * 0.5, cp.y + 0.15, cp.z - fz * 0.35 + (rng() - 0.5) * 0.5,
          -fx * speed * 0.12 + (rng() - 0.5) * 1.3 + fz * (rng() - 0.5), 0.35 + rng() * 0.7, -fz * speed * 0.12 + (rng() - 0.5) * 1.3,
          1.8 + rng() * 2.2, 0.45, 2.4 + rng() * 2.6, 0.26 + 0.1 * Math.min(1, slipD * 3), Math.min(1, c[0] * l + 0.2), Math.min(1, c[1] * l + 0.18), Math.min(1, c[2] * l + 0.16));
      }
      // lingering dust trail on dry, fast ground
      if (dusty > 0.6 && !S.wet && speed > 9) {
        this._acc.trail += (speed - 9) * 0.6 * dt;
        while (this._acc.trail >= 1) {
          this._acc.trail -= 1;
          const c = S.color;
          this.dust.emit(cp.x - fx * 1.2, cp.y + 0.6 + rng() * 0.4, cp.z - fz * 1.2, (rng() - 0.5) * 0.6, 0.15, (rng() - 0.5) * 0.6,
            4 + rng() * 2.5, 1.5, 6 + rng() * 3, 0.12, Math.min(1, c[0] * 1.3 + 0.25), Math.min(1, c[1] * 1.3 + 0.22), Math.min(1, c[2] * 1.3 + 0.2));
        }
      }
      // mud flung off the tyre
      if (rSurf === 'mud' && speed > 1.5) {
        this._acc.mud += (speed * 2.5 + slip * 40) * dt;
        while (this._acc.mud >= 1) {
          this._acc.mud -= 1;
          const sp = 1.5 + Math.abs(wheelV) * 0.35;
          this.splash.emit(cp.x - fx * 0.2, cp.y + 0.25 + rng() * 0.3, cp.z - fz * 0.2,
            -fx * sp * (0.4 + rng() * 0.5) + fz * (rng() - 0.5) * 2, sp * (0.4 + rng() * 0.6), -fz * sp * (0.4 + rng() * 0.5) - fx * (rng() - 0.5) * 2,
            0.7 + rng() * 0.6, 0.035 + rng() * 0.04, 0.03, 1, 0.13, 0.1, 0.06, cp.y - 0.2);
        }
      }
    }
    // ── water: bow wave & spray, big splash on entry ──
    const fSurf = front.surface || rSurf;
    const inWater = !crashed && ((front.contact && isWater(fSurf)) || (rear.contact && isWater(rSurf)));
    if (inWater && !this._inWater && speed > 1.5) this.splashBurst(front.contact ? front.contactPoint : rear.contactPoint, Math.min(2, speed / 6), true);
    this._inWater = inWater;
    if (inWater && speed > 0.8) {
      this._acc.splash += speed * 14 * dt;
      while (this._acc.splash >= 1) {
        this._acc.splash -= 1;
        for (const w of [front, rear]) {
          if (!w.contact || !isWater(w.surface || rSurf)) continue;
          const q = w.contactPoint, sd = rng() < 0.5 ? -1 : 1;
          const out = (0.6 + rng() * 1.2) * Math.min(1.8, speed / 6) * (w === front ? 1.4 : 1);
          const up = (1.2 + rng() * 2.6) * Math.min(1.6, speed / 7);
          const l = 0.75 + rng() * 0.2;
          this.splash.emit(q.x + fx * 0.15 + fz * sd * 0.2, q.y + 0.08, q.z + fz * 0.15 - fx * sd * 0.2,
            fz * sd * out * 2 + fx * speed * 0.35, up, -fx * sd * out * 2 + fz * speed * 0.35,
            0.45 + rng() * 0.5, 0.03 + rng() * 0.04, 0.015, 0.85, 0.62 * l, 0.68 * l, 0.68 * l, q.y - 0.35);
        }
        // spray mist
        if (rng() < 0.3) {
          const q = front.contactPoint;
          this.dust.emit(q.x, q.y + 0.4, q.z, (rng() - 0.5) * 1.5, 0.6, (rng() - 0.5) * 1.5, 0.8 + rng() * 0.6, 0.4, 1.6, 0.22, 0.86, 0.9, 0.92);
        }
      }
    }
    // ── tyre tracks (always on soft ground) & skid marks ──
    _side.set(Math.sin(yaw), 0, Math.cos(yaw));
    [rear, front].forEach((w, i) => {
      const sname = w.surface || rSurf;
      const M = MARK[sname];
      const onSoft = w.contact && M && speed > 0.6 && !crashed;
      const skid = onSoft && (w.locked || Math.abs(w.kappa || 0) > 0.3) && speed > 1;
      if (onSoft) this.tracks.add(i, w.contactPoint, w.normal, _side, i === 0 ? 0.14 : 0.1, M[3], M);
      else this.tracks.break(i);
      if (skid) this.skids.add(i, w.contactPoint, w.normal, _side, i === 0 ? 0.16 : 0.11, w.locked ? M[4] : M[4] * 0.7, [M[0] * 0.7, M[1] * 0.7, M[2] * 0.7]);
      else this.skids.break(i);
    });
    // ── exhaust ──
    const eng = p.engine;
    const running = eng ? !!eng.running : (s.rpm || 0) > 300;
    const ex = s.exhaustWorld;
    if (this._wasRunning === false && running && ex) this.puff('start', ex);
    this._wasRunning = running;
    const thr = Math.max(0, s.throttle || 0), rpm = s.rpm || 0;
    if (ex && running) {
      // backfire: snapping the throttle shut from high rpm
      if (this._thrHist > 0.65 && thr < 0.08 && this._rpmHist > 4200 && rng() < 0.55) this.puff('backfire', ex);
      if (s.fired && (rpm < 2200 || thr > 0.6) && rng() < 0.35) {
        this.smoke.emit(ex.x, ex.y, ex.z, -fx * 1.2 + (rng() - 0.5) * 0.3, 0.2, -fz * 1.2 + (rng() - 0.5) * 0.3,
          0.7 + rng() * 0.6, 0.12, 0.7, thr > 0.6 ? 0.1 : 0.14, 0.72, 0.74, 0.77);
      }
    }
    this._thrHist = this._thrHist * Math.exp(-dt * 6) + thr * (1 - Math.exp(-dt * 6));
    if (thr > this._thrHist) this._thrHist = thr;
    this._rpmHist = rpm;
    this._fx = fx; this._fz = fz;
    this.clods.update(dt); this.dust.update(dt); this.splash.update(dt); this.smoke.update(dt); this.flame.update(dt);
  }

  /** Exhaust events: 'start' (smoke cloud), 'backfire' (flame pop + smoke), 'stall'. */
  puff(kind = 'start', at = null) {
    const rng = this.rng;
    const e = at || this._lastEx;
    if (!e) return;
    this._lastEx = e.clone ? e.clone() : e;
    const fx = this._fx ?? 1, fz = this._fz ?? 0;
    if (kind === 'start' || kind === 'stall') {
      for (let k = 0; k < (kind === 'start' ? 16 : 8); k++) {
        this.smoke.emit(e.x, e.y, e.z, -fx * (0.8 + rng() * 1.2) + (rng() - 0.5) * 0.8, 0.2 + rng() * 0.5, -fz * (0.8 + rng() * 1.2) + (rng() - 0.5) * 0.8,
          1.4 + rng() * 1.4, 0.2, 1.4 + rng() * 0.8, 0.3, 0.66, 0.68, 0.72);
      }
    } else if (kind === 'backfire') {
      for (let k = 0; k < 7; k++) {
        this.flame.emit(e.x - fx * 0.05, e.y, e.z - fz * 0.05, -fx * (3 + rng() * 3) + (rng() - 0.5), (rng() - 0.3), -fz * (3 + rng() * 3) + (rng() - 0.5),
          0.07 + rng() * 0.06, 0.18, 0.05, 1, 1.0, 0.55 + rng() * 0.2, 0.15);
      }
      for (let k = 0; k < 5; k++) {
        this.smoke.emit(e.x, e.y, e.z, -fx * (1 + rng() * 1.5), 0.3, -fz * (1 + rng() * 1.5), 0.8 + rng() * 0.6, 0.15, 0.9, 0.22, 0.5, 0.5, 0.52);
      }
    }
  }

  /** Big water splash (crossing entry, landing in water). */
  splashBurst(at, strength = 1, water = true) {
    const rng = this.rng, n = Math.round(30 + 60 * Math.min(2, strength));
    const fx = this._fx ?? 1, fz = this._fz ?? 0;
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, sp = (1 + rng() * 3) * strength;
      const l = water ? 0.7 + rng() * 0.25 : 0.4;
      this.splash.emit(at.x, at.y + 0.1, at.z, Math.cos(a) * sp + fx * strength * 2, 2 + rng() * 4 * strength, Math.sin(a) * sp + fz * strength * 2,
        0.6 + rng() * 0.7, 0.03 + rng() * 0.05, 0.02, 0.9, water ? 0.62 * l : 0.15, water ? 0.68 * l : 0.11, water ? 0.7 * l : 0.07, at.y - 0.4);
    }
    for (let i = 0; i < 10; i++) {
      this.dust.emit(at.x + (rng() - 0.5), at.y + 0.5, at.z + (rng() - 0.5), (rng() - 0.5) * 2, 0.8 + rng(), (rng() - 0.5) * 2, 0.9 + rng() * 0.6, 0.6, 2.2, 0.3, 0.88, 0.92, 0.95);
    }
  }

  /** Dust burst on landing / crash (splash in water / mud). */
  burst(at, strength = 1, surface = 'dirt') {
    const S = surf(surface);
    if (isWater(surface)) { this.splashBurst(at, strength * 1.2, true); return; }
    if (S.wet) { this.splashBurst(at, strength * 0.8, false); return; }
    const rng = this.rng, n = Math.round(12 + 34 * Math.min(1.5, strength));
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, sp = 1 + rng() * 3 * strength;
      const c = S.color;
      this.dust.emit(at.x, at.y + 0.1, at.z, Math.cos(a) * sp, 0.4 + rng(), Math.sin(a) * sp,
        1.4 + rng() * 1.8, 0.6, 2.8 + rng() * 2.4, 0.32 * (S.dust ?? 1) + 0.1, Math.min(1, c[0] * 1.3 + 0.15), Math.min(1, c[1] * 1.3 + 0.13), Math.min(1, c[2] * 1.3 + 0.12));
    }
    // a few clods kicked up
    for (let i = 0; i < 8 * strength; i++) {
      const a = rng() * Math.PI * 2, sp = 1 + rng() * 2.5;
      const c = S.color;
      this.clods.emit(at.x, at.y + 0.05, at.z, Math.cos(a) * sp, 1.5 + rng() * 2, Math.sin(a) * sp, 0.6 + rng() * 0.5, 0.03 + rng() * 0.04, 0.02, 1, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, at.y - 0.05);
    }
  }

  dispose() {
    for (const ps of [this.clods, this.dust, this.splash, this.smoke, this.flame]) ps.dispose();
    this.skids.dispose(); this.tracks.dispose();
    this.headlight?.removeFromParent();
    this._hlTarget?.removeFromParent();
    this.headlight?.dispose?.();
    this.group.removeFromParent();
  }
}
