// The picture of the forest ride: renderer, forest, motorcycle, camera and finishing, with one step() and one draw().
// Who rides is not its business: step(dt, state) takes the state object of the autopilot (ride.js) or the player
// (rider.js). The demo page (main.js) and the game (game.js) both stand on it.
import * as THREE from 'three';
import { budgetRatio, PixelShedder } from '../core/frame-pace.js';
import { noise } from './path.js';
import { HelmetView } from './camera.js';
import { World } from './world.js';
import { Bike } from './bike.js';
import { Post } from './post.js';
import { U } from './shade.js';

const SHUTTER = 1 / 125;
// mean brightness the eye opens for and how far, riding and fallen: rain, low sun
const LIFT = [[0.045, 2.2, 0.095, 4], [0.040, 2.2, 0.085, 5]];
export class Stage {
  /**
   * @param {{canvas:HTMLCanvasElement, road:any, q:object, bikeId?:string, size?:()=>[number,number], ratio?:()=>number,
   *   view?:{x?:number,y?:number,fov?:number,pitch?:number}, shutter?:number, onProgress?:(share:number)=>void}} o
   */
  static async load(o) {
    const r = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    try {
      r.info.autoReset = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
      const world = await World.load(r, o.road, o.q); o.onProgress?.(0.8); const post = new Post(r, o.q), bike = await Bike.load(world.env, o.q, r, o.bikeId); o.onProgress?.(0.95);
      return new Stage(o, r, world, post, bike);
    } catch (e) { r.dispose(); r.forceContextLoss(); throw e; }
  }
  constructor(o, renderer, world, post, bike) {
    Object.assign(this, { o, renderer, world, post, bike, road: o.road, q: o.q, size: o.size || (() => [innerWidth, innerHeight]), ratio: o.ratio || (() => devicePixelRatio), shutter: o.shutter ?? SHUTTER });
    const v = o.view || {}, b = bike.view; this.cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.06, 420); this.bcam = new THREE.PerspectiveCamera(72, 16 / 9, 0.04, 12); this.cam.layers.enable(1);
    this.view = new HelmetView(new THREE.Vector3(v.x ?? b.eye[0], v.y ?? b.eye[1], 0), v.fov ?? b.fov, v.pitch ?? b.pitch);
    this.time = 0; this.W = this.H = 0; this.shed = new PixelShedder(); this.mood = 1; this.showBike = true;
    this.past = { p: new THREE.Vector3(), q: new THREE.Quaternion(), ok: false }; this.open = new THREE.PerspectiveCamera(); this.openVP = new THREE.Matrix4();
  }

  resize() {
    const [w, h] = this.size(), k = budgetRatio(w, h, this.ratio(), this.q.megapixels, 0.5) * this.shed.scale, a = Math.max(2, Math.round(w * k)), b = Math.max(2, Math.round(h * k)); if (!(w > 0 && h > 0) || (a === this.W && b === this.H)) return false; this.W = a; this.H = b;
    const { renderer: r, cam, bcam } = this; r.setPixelRatio(1); r.setSize(a, b, false); this.post.setSize(a, b); this.world.setSize(a, b); cam.aspect = bcam.aspect = w / h; cam.updateProjectionMatrix(); return true;
  }

  /** Move everything on by dt with the bike where `st` says. */
  step(dt, st) {
    const { cam, past, world, bike, open } = this; this.time += dt; past.p.copy(cam.position); past.q.copy(cam.quaternion); bike.place(st, dt); if (!!st.crashed !== this.off) this._letGo(!!st.crashed); this.view.update(cam, st, bike.model.root, this.time, dt); this.post.updateVisor(dt, st.speed, st.lean);
    // down in the undergrowth it is dark: there the eye opens, and more so when he lies beside his machine. On the road nothing changes
    const P = this.post, L = LIFT[this.mood === 2 ? 1 : 0], down = st.crashed ? 1 : 0, k = dt > 0 ? 1 - Math.exp(-dt * 5) : 1; P.lift.x += (L[down * 2] - P.lift.x) * (down ? k : 1); P.lift.y += (L[down * 2 + 1] - P.lift.y) * (down ? k : 1); P.down = !!st.crashed && this.view.fall?.t > 0.12; P.meterK = past.ok ? 1 - Math.exp(-dt * (down ? 7 : 3)) : 1;
    const F = this.view.fall; U.uClearR.value = F ? Math.min(1.15, F.t * 4) : 0; if (F) { const c = this.view.mid; U.uClear.value.set(cam.position.x, cam.position.z, c.x, c.z); }
    world.update(cam, st.s, this.time, past.ok ? dt : 0, st);
    // where the camera was when the shutter opened, for the motion blur
    open.projectionMatrix.copy(cam.projectionMatrix); const f = past.ok && dt > 0 ? Math.min(3, this.shutter / dt) : 0; open.position.copy(cam.position).addScaledVector(past.p.sub(cam.position), f); past.q.slerp(cam.quaternion, 1 - f); open.quaternion.copy(past.q); if (f > 1) open.quaternion.copy(cam.quaternion).slerp(past.q, 1); open.updateMatrixWorld(true); this.openVP.multiplyMatrices(open.projectionMatrix, open.matrixWorldInverse); past.ok = true;
    bike.scene.environmentIntensity = (this.mood === 2 ? 0.46 + 0.12 * st.sun : 0.46 + 0.30 * world.openness) + 0.14 * noise(st.s * 0.09, 5); this.s = st.s; return st;
  }
  /** Thrown off, the rider takes his hands and sleeves with him and sees the whole bike. */
  _letGo(off) { this.off = off; this.bike.whole(off); const c = this.bike.cockpit; for (const o of [c?.handR, c?.handL, ...(c?.arms || []).map((a) => a.o)]) if (o) o.visible = !off; }
  /** The bike was put somewhere else: no blur from there to here, and the plants of the new place at once. */
  cut() { this.view.reset(); U.uClearR.value = 0; this.past.ok = false; this.world.plants._at = -1e9; }

  draw() {
    const { renderer: r, cam, bcam, world, post, bike } = this;
    r.info.reset(); bcam.position.copy(cam.position); bcam.quaternion.copy(cam.quaternion); bcam.fov = cam.fov; bcam.updateProjectionMatrix(); bcam.updateMatrixWorld(true);
    r.autoClear = true; world.drawShadows(cam, this.s || 0); r.setClearColor(0, 0); world.drawMirror(cam); world.draw(cam, post.world); r.setRenderTarget(post.bike); r.setClearColor(0, 0); if (this.showBike) r.render(bike.scene, bcam); else r.clear(); post.finish(cam, bcam, this.openVP, world.gap, this.time);
  }

  /** 1 rain and mist, 2 low sun after the rain. */
  setMood(m) {
    const { world, post, bike, renderer: r } = this; this.mood = m; const env = world.setMood(m); post.mood = m; bike.setMood(m, env, world.sunL, this.q); post.dropGeo.instanceCount = m === 2 ? 190 : post.nDrops; r.shadowMap.enabled = m === 2; r.shadowMap.type = THREE.PCFShadowMap; for (const x of bike.mats || []) x.needsUpdate = true;
    r.setRenderTarget(post.bike); r.compile(bike.scene, this.bcam); r.setRenderTarget(null); // the parts only a fall shows, too: no hitch then
  }

  dispose() {
    // Textures shared with the garage keep a listener into this renderer until they are let go; the garage uploads
    // the few it still needs again with its next picture.
    const seen = new Set(), drop = (x) => { if (x?.isTexture && !seen.has(x)) { seen.add(x); x.dispose(); } }, clean = (root) => root?.traverse((n) => { n.geometry?.dispose(); for (const m of [].concat(n.material || [])) { for (const v of Object.values(m)) drop(v); for (const u of Object.values(m.uniforms || {})) drop(u?.value); m.dispose(); } if (n.isInstancedMesh) n.dispose(); n.shadow?.dispose?.(); });
    clean(this.bike.scene); clean(this.world.scene); clean(this.world.plants.shade); this.renderer.setRenderTarget(null); this.renderer.renderLists.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
