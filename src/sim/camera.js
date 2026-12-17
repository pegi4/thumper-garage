// Ride cameras (cycle with C):
//  • chase     — spring-damped follow cam driven by the PHYSICS heading (not the leaned
//                model), so leaning, suspension and drifts don't shake it; looks ahead
//                into corners (yaw rate), pulls back + widens FOV with speed, small
//                horizon roll from a filtered lean, never dips into the terrain.
//  • helmet    — rider's-eye / cockpit cam: rolls with the rider's lean, head-stabilised
//                against suspension chatter, glances into the turn.
//  • trackside — cinematic cameras along the trail ahead of the bike that pan & zoom
//                as you pass (world.trackCams, else generated from the track / path).
//  • orbit     — free OrbitControls that follow the bike: starts behind-left of the bike looking
//                at it, camera + target carried along with the bike; the viewer's studio pan
//                box is parked meanwhile (it used to clamp the target back to the garage).
import * as THREE from 'three';

export const CAM_MODES = ['chase', 'helmet', 'trackside', 'orbit'];
export const CAM_LABELS = { chase: 'Chase cam', helmet: 'Helmet cam', trackside: 'Trackside cam', orbit: 'Free orbit' };
const ALIASES = { cockpit: 'helmet', fp: 'helmet', first: 'helmet', tv: 'trackside', free: 'orbit' };

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _m4 = new THREE.Matrix4();

const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HELMET_FOV = 80;          // vertical, degrees
const HELMET_PITCH = -0.3;      // look-down at rest (rad): horizon about a third from the top
const BAR_NDC = -0.68;          // handlebar centre on screen (−1 = bottom edge)
const GAUGE_NDC = -0.62;        // gauges at least this high on screen
/** Critically damped spring step (value, velocity) toward target. */
function spring(x, v, target, w, dt) {
  const k = w * w, c = 2 * w;
  const a = k * (target - x) - c * v;
  v += a * dt;
  return [x + v * dt, v];
}

export class RideCamera {
  /** @param {{camera:THREE.PerspectiveCamera, controls?:any, viewer?:any}} o */
  constructor({ camera, controls = null, viewer = null }) {
    this.camera = camera;
    this.controls = controls;
    this.viewer = viewer;
    this.mode = 'chase';
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.fov = 60;
    this._snap = true;
    this._track = null;
    this._trackT = 0;
    this._lastBike = new THREE.Vector3();
    // chase state
    this._yaw = 0; this._yawV = 0;
    this._focus = new THREE.Vector3(); this._focusVy = 0;
    this._roll = 0;
    this._lift = 0;
    this._dist = 4; this._height = 1.4;
    this._shake = 0; this._shakeT = 0;
    // helmet state
    this._eye = new THREE.Vector3(); this._eyeVy = 0;
    this._hdg = 0;
  }

  setMode(m) {
    m = ALIASES[m] || m;
    if (!CAM_MODES.includes(m)) m = 'chase';
    const prev = this.mode;
    this.mode = m;
    this._snap = true;
    this._track = null;
    if (this.viewer?.setCameraLocked) this.viewer.setCameraLocked(m !== 'orbit');
    else if (this.controls) this.controls.enabled = m === 'orbit';
    this._orbitViewer(m === 'orbit');
    if (m === 'orbit' && this.controls) {
      this.controls.target.copy(this.look);
      this._orbitInit = true;
    }
    return prev;
  }

  /**
   * Free orbit hands the camera back to the viewer's OrbitControls, but the viewer's studio
   * helpers must not act on it out on the track: its pan box (the garage's bike box around the
   * origin) clamped the orbit target back to the garage every frame, so the camera ended up
   * looking away from the bike; and its garage-floor limits (camera never below y 0.07, polar
   * angle capped so the eye stays above that floor) pinned the camera high above the bike
   * whenever the bike rode through terrain below the garage floor level (≈40 % of the map) — a
   * ratchet that ended in a straight-down view. While orbiting, the viewer's own camera step is
   * skipped (`_cameraLocked`, controls left enabled), this camera runs controls.update() itself
   * with a terrain floor instead, the pan box is parked (restored on leaving orbit / ride) and
   * the viewer renders every frame (the world animates even when the camera is still).
   */
  _orbitViewer(on) {
    const v = this.viewer;
    if (!v) return;
    const c = this.controls || v.controls;
    if (on) {
      if (!this._parked) { this._parked = { panBox: v._panBox ?? null, maxPolar: c?.maxPolarAngle }; }
      v._panBox = null;
      v.continuous = true;
      v._cameraLocked = true;
      if (c) { c.enabled = true; c.autoRotate = false; c.maxPolarAngle = Math.PI - 0.05; }
    } else if (this._parked) {
      v._panBox = this._parked.panBox;
      if (c && this._parked.maxPolar != null) c.maxPolarAngle = this._parked.maxPolar;
      this._parked = null;
    }
  }

  /** Leaving ride mode: give the viewer back anything orbit mode parked. */
  dispose() { this._orbitViewer(false); }

  next() { return this.setMode(CAM_MODES[(CAM_MODES.indexOf(this.mode) + 1) % CAM_MODES.length]); }

  snap() { this._snap = true; }

  /** Kick the camera (landings, impacts). amount ≈ 0..1. */
  shake(amount = 0.5) { this._shake = Math.min(1.2, this._shake + amount); }

  _ground(world, x, z) {
    const h = world?.height ? world.height(x, z) : world?.heightAt ? world.heightAt(x, z) : 0;
    return Number.isFinite(h) ? h : 0;
  }

  /**
   * @param {number} dt
   * @param {{root:THREE.Object3D, phys:any, world:any, rider?:any, model:any}} ctx
   */
  update(dt, ctx) {
    const cam = this.camera;
    const { root, phys, world } = ctx;
    const g = ctx.model.geometry;
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const snap = this._snap;
    const speed = phys.speed || 0;
    // bike reference point: the physics CoM (no lean/drift wobble) raised to ~1 m
    const com = phys.pos || root.position;
    const focusT = _v2.set(com.x, com.y + 0.3, com.z);
    if (phys.crashed) focusT.copy(root.position).y += 0.6;
    let near = 0.05;
    let roll = 0;

    // landing / rough-ground shake (decays)
    const sv = Math.abs(phys.front?.sv || 0) + Math.abs(phys.rear?.sv || 0);
    if (sv > 2.5 && !phys.crashed) this._shake = Math.min(1.2, this._shake + (sv - 2.5) * 0.02);
    this._shake *= Math.exp(-dt * 5);
    this._shakeT += dt;

    if (this.mode === 'chase') {
      // heading: path direction, slightly ahead into the corner (look-ahead)
      const yawRate = phys.yawRate || 0;
      const ahead = THREE.MathUtils.clamp(yawRate * 0.35, -0.35, 0.35) * Math.min(1, speed / 6);
      const yawT = (phys.crashed ? this._yaw : phys.yaw) + ahead;
      if (snap) { this._yaw = yawT; this._yawV = 0; } else {
        const err = wrapPi(yawT - this._yaw);
        [this._yaw, this._yawV] = spring(this._yaw, this._yawV, this._yaw + err, phys.crashed ? 1.5 : 3.6, dt);
      }
      // focus: horizontal follows tightly, vertical is softened (suspension / whoops)
      if (snap) { this._focus.copy(focusT); this._focusVy = 0; } else {
        const kh = 1 - Math.exp(-dt * 10);
        this._focus.x += (focusT.x - this._focus.x) * kh;
        this._focus.z += (focusT.z - this._focus.z) * kh;
        [this._focus.y, this._focusVy] = spring(this._focus.y, this._focusVy, focusT.y, 7, dt);
      }
      const f = this._focus;
      // distance / height / fov grow with speed
      const distT = 3.6 + Math.min(2.2, speed * 0.05);
      const hT = 1.25 + Math.min(0.55, speed * 0.013);
      const kk = snap ? 1 : 1 - Math.exp(-dt * 2);
      this._dist += (distT - this._dist) * kk;
      this._height += (hT - this._height) * kk;
      const fwd = _v.set(Math.cos(this._yaw), 0, -Math.sin(this._yaw));
      const want = _v3.copy(f).addScaledVector(fwd, -this._dist);
      want.y = f.y + this._height;
      // terrain clearance along the camera→bike line (no clipping into hills/berms)
      let lift = 0;
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const x = want.x + (f.x - want.x) * t * 0.8, z = want.z + (f.z - want.z) * t * 0.8;
        const yLine = want.y + (f.y - want.y) * t * 0.8;
        const need = this._ground(world, x, z) + 0.55 - yLine;
        if (need > lift) lift = need / (1 - t * 0.8);
      }
      lift = Math.min(lift, 6);
      this._lift += (lift - this._lift) * (snap ? 1 : lift > this._lift ? 1 - Math.exp(-dt * 12) : 1 - Math.exp(-dt * 2));
      want.y += this._lift;
      const gh = this._ground(world, want.x, want.z) + 0.45;
      if (want.y < gh) want.y = gh;
      if (snap) this.pos.copy(want); else this.pos.lerp(want, 1 - Math.exp(-dt * 9)); // final polish
      // look target: ahead of the bike along the (look-ahead) heading
      const lookT = _v4.copy(f).addScaledVector(fwd, 1.5 + Math.min(4.5, speed * 0.14));
      lookT.y -= 0.1;
      if (snap) this.look.copy(lookT); else this.look.lerp(lookT, 1 - Math.exp(-dt * 10));
      const fovT = 58 + Math.min(20, speed * 3.6 * 0.13);
      this.fov += (fovT - this.fov) * (snap ? 1 : 1 - Math.exp(-dt * 2.5));
      // horizon roll: a filtered fraction of the lean (no jitter)
      const rollT = phys.crashed ? 0 : (phys.lean || 0) * 0.1;
      this._roll += (rollT - this._roll) * (snap ? 1 : 1 - Math.exp(-dt * 3));
      roll = this._roll;
    } else if (this.mode === 'helmet') {
      // eye point in bike space: the rider's SEATED eye (seat H-point + torso + head, per bike)
      // plus an attenuated share of the live head motion (standing up, absorbing a landing,
      // weight shifts) so the view breathes with the rider but the cockpit never leaves frame
      const rig = this._helmetRig(ctx);
      const eyeLocal = _v.copy(rig.eye);
      const live = ctx.rider?.eyeLocal?.(_v4);
      if (live && !phys.crashed) {
        eyeLocal.x += THREE.MathUtils.clamp((live.x - rig.eye.x) * 0.3, -0.05, 0.05);
        eyeLocal.y += THREE.MathUtils.clamp((live.y - rig.eye.y) * 0.35, -0.06, 0.07);
        eyeLocal.z += THREE.MathUtils.clamp((live.z - rig.eye.z) * 0.5, -0.06, 0.06);
      }
      const eyeT = _v3.copy(eyeLocal).add(rig.offset).applyMatrix4(root.matrixWorld);
      // head stabilisation: horizontal locked to the bike, vertical spring-filtered
      if (snap) { this._eye.copy(eyeT); this._eyeVy = 0; } else {
        this._eye.x = eyeT.x; this._eye.z = eyeT.z;
        [this._eye.y, this._eyeVy] = spring(this._eye.y, this._eyeVy, eyeT.y, 16, dt);
        if (Math.abs(this._eye.y - eyeT.y) > 0.25) this._eye.y = eyeT.y + Math.sign(this._eye.y - eyeT.y) * 0.25;
      }
      this.pos.copy(this._eye);
      // view direction: bike heading (with drift) + glance into the turn, pitch partly follows the bike
      const hdgT = (phys.visualYaw ?? phys.yaw) + THREE.MathUtils.clamp((phys.yawRate || 0) * 0.25, -0.3, 0.3) + (phys.steer || 0) * 0.25;
      if (snap) this._hdg = hdgT; else this._hdg += wrapPi(hdgT - this._hdg) * (1 - Math.exp(-dt * 10));
      // pitch: per-bike framing (bars + gauges in the lower part of the frame), the head follows
      // most of the bike's pitch (wheelies / landings) but stays a little more level
      // when the head moves (standing up, weight back) the look-down follows so the bars stay put
      const headPitch = (rig.barPitch(_v4.copy(eyeLocal).add(rig.offset)) - rig.barPitch0) * 0.8;
      const pitch = rig.pitch + headPitch + (phys.pitch || 0) * 0.75;
      const dir = _v.set(Math.cos(this._hdg) * Math.cos(pitch), Math.sin(pitch), -Math.sin(this._hdg) * Math.cos(pitch));
      this.look.copy(this.pos).addScaledVector(dir, 6);
      this.fov += (HELMET_FOV - this.fov) * (snap ? 1 : 1 - Math.exp(-dt * 4));
      // leans with the rider (head stays a bit more upright than the bike)
      roll = phys.crashed ? 0 : (phys.lean || 0) * 0.6;
      this._roll = roll;
      near = 0.02;
    } else if (this.mode === 'trackside') {
      const fwd = _v.set(Math.cos(phys.yaw), 0, -Math.sin(phys.yaw));
      const focus = focusT;
      const cams = this._trackCams(world, focus, fwd);
      const cur = this._track;
      const passed = cur && _v3.copy(cur.pos).sub(focus).dot(fwd) < -25;
      // lost line of sight (hill crest between lens and bike) for a moment → cut to another camera
      if (cur && this._blocked(world, cur.pos, focus)) this._blockT = (this._blockT || 0) + dt; else this._blockT = 0;
      if (!cur || cur.pos.distanceTo(focus) > 110 || passed || this._blockT > 0.7 || (this._trackT += dt) > 16) {
        this._blockT = 0;
        // next camera AHEAD of the bike (so it comes towards the lens, then pans past)
        let best = null, bd = Infinity;
        for (const c of cams) {
          const rel = _v3.copy(c.pos).sub(focus);
          const ahead = rel.dot(fwd), d = rel.length();
          if (ahead < 8 || d > 140) continue;
          let score = Math.abs(ahead - 45) + Math.abs(d - ahead) * 0.3;
          if (c === cur) score += 1000;
          if (this._blocked(world, c.pos, focus)) score += 500;
          if (score < bd) { bd = score; best = c; }
        }
        if (!best) best = { pos: focus.clone().addScaledVector(fwd, 40).add(_v4.set(fwd.z * 9, 0, -fwd.x * 9)) };
        best.pos.y = Math.max(best.pos.y, this._ground(world, best.pos.x, best.pos.z) + 1.4);
        this._track = best;
        this._trackT = 0;
        this._snap = true;
      }
      this.pos.copy(this._track.pos);
      this.look.lerp(focus, this._snap ? 1 : 1 - Math.exp(-dt * 9));
      const d = this.pos.distanceTo(focus);
      const fovT = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(2.8 / Math.max(1, d))), 9, 55);
      this.fov += (fovT - this.fov) * (this._snap ? 1 : 1 - Math.exp(-dt * 3));
    } else if (this.mode === 'orbit') {
      const c = this.controls;
      const focus = focusT;
      if (c) {
        const delta = _v3.copy(focus).sub(this._lastBike);
        if (this.viewer && (this.viewer._panBox || !this.viewer._cameraLocked)) this._orbitViewer(true); // something re-framed / unlocked the studio meanwhile
        if (this._orbitInit || snap || delta.lengthSq() >= 400) {
          // start (and after a respawn / teleport): behind the bike and off to its left side,
          // a little above the seat, looking at the bike — the user orbits from there
          c.target.copy(focus);
          const yaw = phys.crashed ? (this._yaw || phys.yaw || 0) : (phys.yaw || 0);
          const fx = Math.cos(yaw), fz = -Math.sin(yaw);      // forward (physics heading)
          const back = 4.2, side = 2.6, up = 1.3;
          cam.position.set(focus.x - fx * back + fz * side, focus.y + up, focus.z - fz * back - fx * side);
          const gh0 = this._ground(world, cam.position.x, cam.position.z) + 0.6;
          if (cam.position.y < gh0) cam.position.y = gh0;
          cam.up.set(0, 1, 0);
          cam.lookAt(c.target);
          this._orbitInit = false;
          this._orbitLift = 0;
        } else {
          // follow: carry camera and target along with the bike (keeps the user's orbit angle). The terrain lift
          // below is per frame, not cumulative: last frame's lift comes off first, else every bank or berm the
          // camera passed over ratcheted it higher until it looked straight down on the bike.
          cam.position.y -= this._orbitLift || 0;
          cam.position.add(delta);
          c.target.add(delta);
          // never lose the bike: if the target drifted (pan) more than a few metres, pull it back
          const off = _v4.copy(focus).sub(c.target);
          if (off.lengthSq() > 9) { const k = 1 - Math.exp(-dt * 3); c.target.addScaledVector(off, k); }
        }
        // the user's orbit / zoom input (damped), then the terrain floor on top of it
        c.update?.(dt);
        const gh = this._ground(world, cam.position.x, cam.position.z) + 0.3;
        this._orbitLift = Math.max(0, gh - cam.position.y);
        if (this._orbitLift) { cam.position.y += this._orbitLift; cam.lookAt(c.target); }
        this.look.copy(c.target);
        this.pos.copy(cam.position);
      }
      this._lastBike.copy(focus);
      this.fov += (50 - this.fov) * (snap ? 1 : 1 - Math.exp(-dt * 4));
      cam.fov = this.fov;
      cam.near = 0.05;
      cam.updateProjectionMatrix();
      this._snap = false;
      return;
    }
    this._lastBike.copy(focusT);
    cam.position.copy(this.pos);
    // shake: small smooth noise (chase/helmet only)
    if (this._shake > 0.01 && this.mode !== 'trackside') {
      const s = this._shake * (this.mode === 'helmet' ? 0.012 : 0.03), t = this._shakeT;
      cam.position.x += s * Math.sin(t * 37.1) * Math.sin(t * 11.3);
      cam.position.y += s * Math.sin(t * 41.7 + 1.3);
      cam.position.z += s * Math.sin(t * 29.9 + 2.1) * Math.sin(t * 7.7);
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(this.look);
    if (roll) cam.rotateZ(-roll);
    cam.fov = this.fov;
    cam.near = near;
    cam.updateProjectionMatrix();
    this._snap = false;
  }

  /**
   * Per-bike helmet-cam rig (bike-root space, cached per model): the rider's seated eye point,
   * the camera offset and the pitch that frames this bike's cockpit — handlebar centre near the
   * bottom of the frame, gauges / instrument panel above it, the trail ahead filling the rest.
   */
  _helmetRig(ctx) {
    const model = ctx.model;
    if (this._rig && this._rig.model === model && this._rig.rider === ctx.rider) return this._rig;
    const g = model.geometry;
    const eye = ctx.rider?.seatedEyeLocal?.() || new THREE.Vector3(g.seat.x + 0.25, g.seat.y + 0.7, 0);
    const bar = new THREE.Vector3(g.grip.x + 0.04, g.grip.y, 0);
    // gauges: the instrument parts' centre (rest pose), else just ahead of the bar
    let gauge = null;
    try {
      const inv = new THREE.Matrix4().copy(model.root.matrixWorld).invert();
      const box = new THREE.Box3(), bb = new THREE.Box3();
      for (const [id, p] of model.partById || []) {
        if (!/^(speedo(meter)?|tacho(meter)?|instrument_(panel|cluster)|gauges?|meters?)$/.test(id)) continue;
        const o = p.object || p.obj;
        o?.updateWorldMatrix?.(true, true);
        o?.traverse?.((c) => {
          if (!c.isMesh || !c.geometry) return;
          if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
          bb.copy(c.geometry.boundingBox).applyMatrix4(_m4.multiplyMatrices(inv, c.matrixWorld));
          box.union(bb);
        });
      }
      if (!box.isEmpty()) { gauge = box.getCenter(new THREE.Vector3()); gauge.z = 0; }
    } catch (e) { gauge = null; }
    if (!gauge || gauge.distanceTo(bar) > 0.6) gauge = new THREE.Vector3(bar.x + 0.14, bar.y - 0.02, 0);
    // camera a little behind the eyes (helmet / chin cam): just far enough back that the bar
    // centre sits at BAR_NDC with the default look-down — per bike, as seat-to-bar reach differs
    const t = Math.tan(THREE.MathUtils.degToRad(HELMET_FOV / 2));
    const up = 0.03;
    const aBar = HELMET_PITCH - Math.atan(-BAR_NDC * t);
    const dxBar = (eye.y + up - bar.y) / Math.tan(-aBar);
    const back = THREE.MathUtils.clamp(eye.x - (bar.x - dxBar), 0.12, 0.36);
    const offset = new THREE.Vector3(-back, up, 0);
    const cam = eye.clone().add(offset);
    const ang = (p) => Math.atan2(p.y - cam.y, Math.max(0.05, p.x - cam.x));
    const pitch = THREE.MathUtils.clamp(Math.min(HELMET_PITCH, ang(bar) + Math.atan(-BAR_NDC * t), ang(gauge) + Math.atan(-GAUGE_NDC * t)), -0.42, -0.18);
    const barPitch = (camLocal) => Math.atan2(bar.y - camLocal.y, Math.max(0.05, bar.x - camLocal.x)) + Math.atan(-BAR_NDC * t);
    this._rig = { model, rider: ctx.rider, eye, bar, gauge, offset, pitch, back, barPitch, barPitch0: barPitch(cam) };
    return this._rig;
  }

  /** Is the terrain between the camera and the bike? */
  _blocked(world, from, to) {
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      const x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      const y = from.y + (to.y - from.y) * t;
      if (this._ground(world, x, z) > y - 0.15) return true;
    }
    return false;
  }

  /** Trackside camera spots: world-provided, else generated beside the track/trail. */
  _trackCams(world, focus, fwd) {
    if (world?.trackCams?.length) return world.trackCams;
    if (this._genCams) return this._genCams;
    const out = [];
    try {
      const tr = world?.getTrack?.();
      if (tr?.spline) {
        const N = 28;
        for (let i = 0; i < N; i++) {
          const u = i / N;
          const p = tr.spline.getPointAt(u), t = tr.spline.getTangentAt(u);
          const side = (i % 2 ? 1 : -1) * ((tr.widthAt?.(u) ?? 6) * 0.5 + 6);
          const pos = new THREE.Vector3(p.x - t.z * side, 0, p.z + t.x * side);
          pos.y = this._ground(world, pos.x, pos.z) + 1.6 + (i % 3) * 0.8;
          out.push({ u, pos });
        }
      }
    } catch (e) { /* no track */ }
    if (out.length) { this._genCams = out; return out; }
    // last resort: a camera ahead of the bike, off to the side (regenerated per pick)
    const pos = focus.clone().addScaledVector(fwd, 45).add(_v4.set(fwd.z * 8, 0, -fwd.x * 8));
    pos.y = this._ground(world, pos.x, pos.z) + 1.8;
    return [{ pos }];
  }
}
