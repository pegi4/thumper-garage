// The forest as one object: give it a camera and the place on the road, it draws itself and its reflection.
import * as THREE from 'three';
import { loadArrays, mat, U } from './shade.js';
import { Ground } from './ground.js';
import { Plants } from './plants.js';
import { Props } from './props.js';
import { noise } from './path.js';

const url = f => new URL(`./assets/${f}`, import.meta.url).href;
export class World {
  static async load(renderer, road, q) {
    // a small device fetches sheets of half the width and height
    const half = q.half ? '-half' : '', S = (w, h) => (q.half ? [w / 2, h / 2] : [w, h]), names = k => ({ c: url(`${k}-c${half}.webp`), n: url(`${k}-n${half}.webp`), a: k === 'ground' ? null : url(`${k}-a${half}.webp`) }), A = Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy());
    const up = t => renderer.initTexture(t), unzip = r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const [fol, trees, ground, data, bin, env] = await Promise.all([loadArrays(names('foliage'), S(1024, 1024), A, up), loadArrays(names('trees'), S(2048, 1024), 4, up), loadArrays(names('ground'), S(1024, 1024), A, up), fetch(url('plants.json')).then(r => r.json()), fetch(url('plants.bin')).then(unzip), fetch(url('env.bin')).then(r => r.arrayBuffer())]);
    return new World(renderer, road, q, { fol, trees, ground, data, bin, env });
  }
  constructor(renderer, road, q, a) {
    this.renderer = renderer; this.road = road; this.q = q; U.uFog.value.z = q.far; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.c = {};
    this.mirror = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.refl = { texture: { value: this.mirror.texture }, matrix: { value: new THREE.Matrix4() }, on: { value: q.mirror ? 1 : 0 } };
    this.ground = new Ground(road, a.ground, this.refl); this.plants = new Plants(road, a.fol, a.trees, a.data, a.bin, q); this.props = new Props(road, a.fol, this.plants);
    const sky = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), mat({ uniforms: { uInvVP: this.invVP = { value: new THREE.Matrix4() } }, depthWrite: false, vertexShader: 'uniform mat4 uInvVP; out vec3 vD; void main(){ vec4 a=uInvVP*vec4(position.xy,1.,1.); vD=a.xyz/a.w-uEye; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `in vec3 vD; void main(){ vec3 v=normalize(vD); vec3 c=skyColour(v); outColor=vec4(c,1.); }` }));
    sky.frustumCulled = false; sky.renderOrder = 9; sky.layers.enable(1); this.scene.add(this.ground.group, this.plants.group, this.props.group, sky);
    // light for the motorcycle: the photographed misty wood
    // the photograph is even grey; here the trees stand closer: darker sides, brighter strip of sky along the road
    const px = new Uint16Array(a.env), toH = THREE.DataUtils.toHalfFloat, fromH = THREE.DataUtils.fromHalfFloat; for (let y = 0; y < 256; y++) { const el = (.5 - (y + .5) / 256) * Math.PI; for (let x = 0; x < 512; x++) { const az = Math.abs(Math.cos((x + .5) / 256 * Math.PI)), up = Math.sin(el), strip = up > 0 ? Math.min(1, Math.max(0, (Math.hypot(up, az * Math.cos(el)) - .80) / .17)) : 0, k = up > 0 ? .16 + 1.35 * strip * Math.min(1, .35 + up * 1.4) : .55, o = (y * 512 + x) * 4; for (let j = 0; j < 3; j++) px[o + j] = toH(fromH(px[o + j]) * k); } }
    this.renderer = renderer; this.px = px; this.env = this.makeEnv(); const none = null; void none;
    const D = this.texels = q.shadow ?? (q.vol < 20 ? 1024 : 2048), sh = this.sh = new THREE.WebGLRenderTarget(D, D, { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(D, D, THREE.UnsignedIntType) }); sh.depthTexture.minFilter = sh.depthTexture.magFilter = THREE.NearestFilter; renderer.initRenderTarget(sh); U.uShTex.value = sh.depthTexture; this.scam = new THREE.OrthographicCamera(-52, 52, 24, -24, -120, 170); this.scam.matrixAutoUpdate = false;
    this.mcam = new THREE.PerspectiveCamera(); this.mcam.matrixWorldAutoUpdate = false; this.mcam.matrixAutoUpdate = false; this.mcam.layers.set(1); this.M = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.gap = new THREE.Vector3(1, 0, 0);
  }
  /** Reflections for the motorcycle from the photographed wood. warm: evening light from one side, blue above. */
  makeEnv(warm) {
    const a = this.px, b = warm ? new Uint16Array(a) : a, toH = THREE.DataUtils.toHalfFloat, fromH = THREE.DataUtils.fromHalfFloat; if (warm) for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) { const el = (.5 - (y + .5) / 256) * Math.PI, o = (y * 512 + x) * 4, u = Math.max(0, Math.sin(el)), side = .5 + .5 * Math.cos((x + .5) / 256 * Math.PI - 1.2), low = Math.exp(-((el - .2) ** 2) * 9) * side; const k = [.62 + 3.4 * low + .12 * u, .60 + 2.4 * low + .24 * u, .52 + 1.1 * low + .55 * u]; for (let j = 0; j < 3; j++) b[o + j] = toH(fromH(a[o + j]) * k[j]); }
    const env = new THREE.DataTexture(b, 512, 256, THREE.RGBAFormat, THREE.HalfFloatType); env.mapping = THREE.EquirectangularReflectionMapping; env.minFilter = env.magFilter = THREE.LinearFilter; env.flipY = true; env.needsUpdate = true; const t = new THREE.PMREMGenerator(this.renderer).fromEquirectangular(env).texture; env.dispose(); return t;
  }
  /** Rain and mist, or low sun after the rain. */
  setMood(m) {
    this.sunL = U.uSunL.value; this.mood = m; const S = (k, ...v) => U[k].value.set(...v); if (m === 2) { S('uFogDark', .044, .064, .074); S('uFogLight', .50, .46, .37); S('uSky', .50, .62, .80); S('uGround', .10, .078, .042); S('uSunC', 5.6, 3.85, 1.95); this.dense = .62; this.sunAz = null; }
    else { S('uFogDark', .098, .119, .117); S('uFogLight', .62, .735, .75); S('uSky', 1.02, 1.14, 1.2); S('uGround', .085, .085, .06); S('uSunC', 0, 0, 0); U.uSunL.value.set(0, 1, 0); this.dense = 1; }
    if (m === 2 && !this.env2) this.env2 = this.makeEnv(true); return m === 2 ? this.env2 : this.env;
  }
  /** The evening sun keeps to the front quarter: it swings with the ring road so slowly that no shadow is seen to move, and most of the way it stands between the trees ahead. */
  _sun(s) { const c = this.c; let x = 0, z = 0; for (let i = -4; i <= 6; i++) { this.road.at(s + i * 38, c); x += c.tx; z += c.tz; } const a = Math.atan2(z, x) + .50 + .20 * Math.sin(s / this.road.length * Math.PI * 6), e = 25 * Math.PI / 180; U.uSunL.value.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); }
  /** Tree shadows for the stretch ahead, only when the sun is out. */
  drawShadows(cam, s) {
    if (this.mood !== 2) return; const c = this.scam, R = this.road, L = U.uSunL.value, o = this.c; R.at(s + 34, o); const f = this.sf || (this.sf = new THREE.Vector3()), e = this.se || (this.se = new THREE.Vector3()), k = 104 / this.texels; f.set(o.x, o.y + 3, o.z);
    // steps of whole texels, so the edges of the shadows do not crawl
    e.copy(f).add(L); c.matrix.lookAt(e, f, THREE.Object3D.DEFAULT_UP); const x = this.sx || (this.sx = new THREE.Vector3()), y = this.sy || (this.sy = new THREE.Vector3()); x.setFromMatrixColumn(c.matrix, 0); y.setFromMatrixColumn(c.matrix, 1); const a = f.dot(x), b = f.dot(y); f.addScaledVector(x, Math.round(a / k) * k - a).addScaledVector(y, Math.round(b / k * 2.1667) * k / 2.1667 - b); c.matrix.setPosition(f); c.updateMatrixWorld(true); U.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const r = this.renderer; r.setRenderTarget(this.sh); r.setClearColor(0xffffff, 1); r.clear(); r.render(this.plants.shade, c); r.setClearColor(0, 0);
  }
  setSize(w, h) { const k = this.q.mirror || .001; this.mirror.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k))); }
  /** s: place on the road; time in seconds; bike {x, z, yaw} for the shadow under it. */
  update(cam, s, time, dt, bike) {
    const c = this.c, R = this.road; this.plants.update(s); this.ground.update(s); this.props.update(s, dt);
    if (this.mood === 2) this._sun(s);
    // where the road opens ahead: the bright end of the cutting
    R.at(s + 62, c); const g = this.g1 || (this.g1 = new THREE.Vector3()); g.set(c.x - cam.position.x, c.y + 6 - cam.position.y, c.z - cam.position.z).normalize(); dt > 0 && dt < .2 ? this.gap.lerp(g, 1 - Math.exp(-dt * 2.2)).normalize() : this.gap.copy(g);
    // where we are in the wood: dark, closed, or beside a field
    const S = ((s + 30) % R.length + R.length) % R.length, o = U.uOpen.value, w = this.want || (this.want = new THREE.Vector4()), k0 = dt > 0 && dt < .2 ? 1 - Math.exp(-dt * 1.6) : 1; w.set(R.open(S, -1), R.open(S, 1), R.dark(S), 1); w.w = 1 - .62 * w.z + .25 * Math.max(w.x, w.y) - .35 * noise(s * .013, 77); o.lerp(w, k0); this.openness = Math.max(o.x, o.y); this.sunL = U.uSunL.value; U.uFog.value.x = (this.dense ?? 1) * (.0098 + .0030 * o.z + .0035 * (noise(s * .009, 31) - .5) - .0018 * Math.max(o.x, o.y));
    U.uTime.value = time; U.uEye.value.copy(cam.position); U.uGap.value.copy(this.gap); R.at(s + 12, c); U.uRoadY.value = c.y; this.ground.bike.value.set(bike.x, bike.z, Math.cos(bike.yaw), -Math.sin(bike.yaw)); this.ground.sharp.value = 1; this.ground.lie.value = bike.crashed ? 1 : 0;
    // the road ahead as a mirror plane
    const n = this.n || (this.n = new THREE.Vector3()), p = this.p || (this.p = new THREE.Vector3()); const k = R.cant(c.k); n.set(-c.slope * c.tx + k * c.tz, 1, -c.slope * c.tz - k * c.tx).normalize(); p.set(c.x, c.y, c.z); this.D = p.dot(n);
  }
  drawMirror(cam) {
    if (!this.q.mirror) return;
    const n = this.n, D = this.D, e = this.M.elements; this.M.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 2 * D * n.x, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 2 * D * n.y, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, 2 * D * n.z, 0, 0, 0, 1); void e;
    const m = this.mcam; m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); m.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, this.M); m.matrixWorld.copy(m.matrixWorldInverse).invert();
    const eye = U.uEye.value; eye.applyMatrix4(this.M); U.uMirror.value = 1; this._sky(m); this.renderer.setRenderTarget(this.mirror); this.renderer.render(this.scene, m); U.uMirror.value = 0; eye.copy(cam.position);
    this.refl.matrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
  _sky(cam) { this.invVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); }
  draw(cam, target) { this._sky(cam); this.renderer.setRenderTarget(target); this.renderer.render(this.scene, cam); }
}
