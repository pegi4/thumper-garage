// Ride cameras (cycle with C):
//  • chase     — low and close follow cam (3.3 m back at the rider's shoulders, the bike fills about half the
//                frame height) driven by the PHYSICS heading of the render-interpolated pose, so suspension and
//                drifts don't shake it. It breathes: falls back under power, closes in on the brakes, FOV
//                57 → 72° with speed, one soft dip at touchdown, tips with the slope, swings into the corner so
//                the bike sits to the outside, ≤ 4° of roll. Pulls in when a trunk is between bike and lens
//                (foliage dissolves: world.setViewCut), never below terrain; crash: follows bike + rider and
//                drifts round them; respawn: 0.4 s ease; B / R3 held: look back.
//  • helmet    — rider's-eye / cockpit cam: rolls with the rider's lean, head-stabilised
//                against suspension chatter, glances into the turn.
//  • trackside — "cinematic": a broadcast shot list — long-lens pans from the trail side (world.trackCams,
//                else generated from the track / path), tracking shots alongside and ahead, a swingarm-mounted
//                shot and a drone, cut every few seconds or when something blocks the view.
//  • orbit     — free OrbitControls that follow the bike: starts behind-left of the bike looking
//                at it, camera + target carried along with the bike; the viewer's studio pan
//                box is parked meanwhile (it used to clamp the target back to the garage).
import * as THREE from 'three';

export const CAM_MODES = ['chase', 'helmet', 'trackside', 'orbit'];
export const CAM_LABELS = { chase: 'Chase cam', helmet: 'Helmet cam', trackside: 'Cinematic cam', orbit: 'Free orbit' };
const ALIASES = { cockpit: 'helmet', fp: 'helmet', first: 'helmet', tv: 'trackside', free: 'orbit' };

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _keep = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _cf = new THREE.Vector3();

const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HELMET_FOV = 80;          // vertical, degrees
const HELMET_PITCH = -0.3;      // look-down at rest (rad): horizon about a third from the top
const BAR_NDC = -0.62;          // handlebar centre on screen (−1 = bottom edge)
const CHASE_DIST = 3.3, CHASE_HEIGHT = 0.86, CHASE_FOV = 57; // lens behind / above the focus (CoM + 0.3 m), vertical fov at rest
const GAUGE_NDC = -0.55;        // gauges at least this high on screen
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
    this._focus = new THREE.Vector3(); this._focusVy = 0; this._vs = new THREE.Vector3();
    this._roll = 0;
    this._lift = 0;
    this._dist = CHASE_DIST; this._height = CHASE_HEIGHT;
    this._acc = 0; this._lastV = null; this._dip = 0; this._dipV = 0; this._fall = 0; this._slope = 0; this._lead = 0;
    this._shotN = 0; this._cinYaw = 0; this._cinY = null;
    this._pull = 1; this._lookBack = false; this._snapYaw = false;
    this._ease = 0; this._easeFrom = new THREE.Vector3(); this._easeLook = new THREE.Vector3();
    this._hPitch = 0; this._hPitchV = 0; this._hRoll = 0; this._hRollV = 0; this._hdgV = 0;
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

  /** After a respawn (ride.js): the chase rig snaps internally, the lens position eases over 0.4 s. */
  respawned(at = null) {
    if (this.mode !== 'chase') return;
    if (at && this.camera.position.distanceTo(at) > 40) return; // far away: a cut reads better than a swoop
    this._ease = 0.4;
    this._easeFrom.copy(this.camera.position);
    this._easeLook.copy(this.look);
  }

  /** Small FOV pulse (upshift feedback), degrees. */
  kick(deg = 2) { this._fovKick = Math.max(this._fovKick || 0, deg); }

  /**
   * Free fraction (0.3..1) of the bike→camera line: trunks by the physics prop collider's sphere
   * cast (world.sphereCast when the world has one), tree crowns as discs of 0.55 × crown radius
   * (world tree grid) only when the world has no view cut (world.setViewCut dissolves foliage
   * between lens and rider) — the chase camera never sits inside a trunk or behind fir branches.
   */
  _propPull(ctx, f, want) {
    const dx = want.x - f.x, dz = want.z - f.z, L = Math.hypot(dx, dz);
    if (L < 1) return 1;
    const ux = dx / L, uz = dz / L;
    let frac = 1;
    const col = ctx.collider;
    const s0 = 0.6; // start the cast clear of the bike (a glancing trunk next to the bike is not "between")
    if (col?.cast && L > s0 + 0.2) {
      const from = _cf.set(f.x + ux * s0, f.y, f.z + uz * s0);
      const t = col.cast(from, want, 0.35);
      if (Number.isFinite(t) && t < 1) frac = Math.min(frac, (s0 + t * (L - s0)) / L);
    }
    // crowns: only without the world's view cut — with it the foliage between lens and rider
    // dissolves instead, so the camera keeps its distance in the forest (no in/out pumping)
    const g = ctx.world?.viewCut ? null : ctx.world?._treeGrid;
    if (g) {
      const cs = 12;
      const x0 = Math.floor(Math.min(f.x, want.x) / cs) - 1, x1 = Math.floor(Math.max(f.x, want.x) / cs) + 1;
      const z0 = Math.floor(Math.min(f.z, want.z) / cs) - 1, z1 = Math.floor(Math.max(f.z, want.z) / cs) + 1;
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
        const list = g.get(i * 73856093 ^ j * 19349663);
        if (!list) continue;
        for (const tr of list) {
          const R = tr.r * 0.55 + 0.3;
          const ox = tr.x - f.x, oz = tr.z - f.z;
          if (ox * ox + oz * oz < R * R) continue; // the bike itself is under this crown
          const b = ox * ux + oz * uz;
          if (b < 0 || b > L + R) continue;
          const c2 = ox * ox + oz * oz - b * b;
          if (c2 > R * R) continue;
          const t = (b - Math.sqrt(R * R - c2)) / L;
          if (t < frac) frac = t;
        }
      }
    }
    return Math.max(0.42, Math.min(1, frac - 0.04));
  }

  /**
   * Hard limit: push the lens out of any hard prop footprint it ended up in (trunk / rock / van),
   * horizontally along the prop normal, + 0.15 m, when the lens is below the prop's top.
   */
  _clearOfProps(world) {
    if (!world?.queryProps) return;
    const P = this.pos;
    const hits = world.queryProps(P.x, P.z, 0.15, this._qp || (this._qp = []));
    for (const h of hits) {
      if (h.soft || !(h.depth > 0)) continue;
      if (h.height != null && h.base != null && P.y > h.base + h.height) continue; // above it
      P.x += h.nx * h.depth; P.z += h.nz * h.depth;
    }
  }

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
    // bike reference point: the physics CoM (no lean/drift wobble) raised to ~1 m — the render-
    // interpolated pose when ride.js passes it (camera and bike from the same instant: no jitter)
    const com = ctx.pose?.pos || phys.pos || root.position;
    const bikeYaw = ctx.pose?.pos ? ctx.pose.yaw : phys.yaw;
    const focusT = _v2.set(com.x, com.y + 0.3, com.z);
    if (phys.crashed) focusT.copy(root.position).y += 0.6;
    let near = 0.05;
    let roll = 0;
    let framed = null; // chase: the look point after _keepInFrame

    // landing / rough-ground shake (decays)
    const sv = Math.abs(phys.front?.sv || 0) + Math.abs(phys.rear?.sv || 0);
    if (sv > 2.5 && !phys.crashed) this._shake = Math.min(1.2, this._shake + (sv - 2.5) * 0.02);
    this._shake *= Math.exp(-dt * 5);
    this._shakeT += dt;

    if (this.mode === 'chase') {
      // ── chase ──
      // heading: path direction (+30 % of the visual slide angle above 20 km/h, so slides show), yaw spring
      // ω 11.5 with a ramp feed-forward (a critically damped spring trails a turning target by 2r/ω — added to
      // the target, the steady hairpin lag goes to ~0). The look INTO the corner is a separate swing of the
      // view only (_lead, below). tools/ride-camreplay.mjs over the 36 recorded human traces: heading lag p95
      // mean 0.7° (worst 6°), view angular acceleration +14 % over the old 5 m rig that showed the bike half as big.
      const W = this.yawW || 11.5;
      const yawRate = phys.crashed ? 0 : phys.yawRate || 0;
      const kv = THREE.MathUtils.clamp((speed - 1) / 2, 0, 1); // full feed-forward from 3 m/s (none in a standstill pivot)
      const slide = (phys.drift || 0) * 0.3 * THREE.MathUtils.smoothstep(speed, 4, 6);
      const ff = THREE.MathUtils.clamp(yawRate * (2 / W), -0.6, 0.6) * kv;
      let yawT = phys.crashed ? this._yaw : bikeYaw + slide + ff;
      const look = !!ctx.lookBack && !phys.crashed;
      if (look !== this._lookBack) { this._lookBack = look; this._snapYaw = true; }
      if (look) yawT = bikeYaw + Math.PI;
      if (snap || this._snapYaw) { this._yaw = yawT; this._yawV = 0; this._snapYaw = false; } else {
        const err = wrapPi(yawT - this._yaw);
        [this._yaw, this._yawV] = spring(this._yaw, this._yawV, this._yaw + err, phys.crashed ? 1.5 : W, dt);
      }
      // focus: horizontal follows tightly, vertical is softened (suspension / whoops).
      // Velocity feed-forward (r3 N2): a first-order follower (rate k) trails a moving target by v/k, and
      // the focus (k 10) + lens (k 9) lags added ~v/5. Leading both targets by v/k (smoothed velocity)
      // cancels that steady lag: the camera keeps its design distance at any speed and still smooths bumps.
      // The vertical spring gets 3/4 of its lag back the same way: in the air the bike rises in the frame
      // a little, and stays in it (at 3.3 m the full 2v/ω lag would lose it on a big jump).
      // A sliding wreck gets 2/3 of it: close enough to see the tumble, no overshoot when it stops dead.
      const vel = phys.vel, lagK = phys.crashed ? 0.65 : 1;
      const kvs = snap ? 1 : 1 - Math.exp(-dt * 6);
      this._vs.x += ((vel?.x || 0) * lagK - this._vs.x) * kvs;
      this._vs.z += ((vel?.z || 0) * lagK - this._vs.z) * kvs;
      this._vs.y += ((phys.crashed ? 0 : vel?.y || 0) - this._vs.y) * (snap ? 1 : 1 - Math.exp(-dt * 9));
      if (phys.crashed) this._crashFocus(ctx, focusT);
      if (snap) { this._focus.copy(focusT); this._focusVy = 0; } else {
        const kh = 1 - Math.exp(-dt * (phys.crashed ? 8 : 10));
        this._focus.x += (focusT.x + this._vs.x / 10 - this._focus.x) * kh;
        this._focus.z += (focusT.z + this._vs.z / 10 - this._focus.z) * kh;
        [this._focus.y, this._focusVy] = spring(this._focus.y, this._focusVy, focusT.y + this._vs.y * (1.5 / 7), 7, dt);
      }
      const f = this._focus;
      // ── how the rig breathes ──
      // drive / braking: the lens falls back under power and closes in on the brakes
      const a = snap || this._lastV == null || dt <= 0 || phys.crashed ? 0 : THREE.MathUtils.clamp((speed - this._lastV) / dt, -14, 14);
      this._lastV = speed;
      this._acc += (a - this._acc) * (snap ? 1 : 1 - Math.exp(-dt * 3.5));
      const surge = phys.crashed ? 0 : THREE.MathUtils.clamp(this._acc * 0.05, -0.42, 0.34);
      // touchdown: one soft, under-damped dip of the lens (ω 11, ζ 0.5: a single sag, not a rattle)
      const inAir = !phys.crashed && phys.grounded === false;
      if (inAir) this._fall = Math.min(this._fall, vel?.y || 0);
      else { if (this._fall < -0.8 && !snap) this._dipV -= Math.min(1.9, -this._fall * 0.3); this._fall = 0; }
      if (snap) { this._dip = 0; this._dipV = 0; } else { this._dipV += (-121 * this._dip - 11 * this._dipV) * dt; this._dip += this._dipV * dt; }
      // hills: the rig tips with 60 % of the (smoothed) slope, so a climb is looked up and a drop down
      const slT = phys.crashed ? 0 : THREE.MathUtils.clamp(inAir ? (phys.pitch || 0) * 0.3 : phys.groundPitch || 0, -0.5, 0.5);
      this._slope += (slT - this._slope) * (snap ? 1 : 1 - Math.exp(-dt * 3));
      const tilt = Math.tan(this._slope) * 0.6;
      // distance / height: close and low — lens at the rider's shoulders, 3.3 m back (3.6 m flat out);
      // a portrait phone sits a little further back so the bars stay in the narrow frame
      const air = inAir && (phys.airTime || 0) > 0.3 ? 1 : 0;
      const portrait = cam.aspect < 1 ? 1 + (1 - cam.aspect) * 0.55 : 1;
      const distT = ((phys.crashed ? 2.9 : CHASE_DIST + Math.min(0.3, speed * 0.01)) + air * 0.55) * portrait;
      const hT = (phys.crashed ? 0.75 : CHASE_HEIGHT + Math.min(0.1, speed * 0.005)) + air * 0.12 + (portrait - 1) * 0.6;
      const kk = snap ? 1 : 1 - Math.exp(-dt * 2.2);
      this._dist += (distT - this._dist) * kk;
      this._height += (hT - this._height) * kk;
      const dist = this._dist + surge;
      if (phys.crashed && !snap) this._yaw += dt * 0.35; // drift round the wreck while it slides
      const fwd = _v.set(Math.cos(this._yaw), 0, -Math.sin(this._yaw));
      const want = _v3.copy(f).addScaledVector(fwd, -dist);
      const up = this._height - dist * tilt;
      want.y = f.y + up;
      // props between the bike and the lens (trunks: sphere cast; crowns: canopy discs) → pull in
      const pull = this._propPull(ctx, f, want);
      const kp = snap ? 1 : pull < this._pull ? 1 - Math.exp(-dt * 14) : 1 - Math.exp(-dt * 1.6);
      this._pull += (pull - this._pull) * kp;
      if (this._pull < 0.999) {
        want.x = f.x + (want.x - f.x) * this._pull;
        want.z = f.z + (want.z - f.z) * this._pull;
        want.y = f.y + up + (1 - this._pull) * 0.9; // closer: over the shoulder, not into the back
      }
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
      if (snap) this.pos.copy(want); else {
        want.x += this._vs.x / 9; want.z += this._vs.z / 9; // lag feed-forward of the final polish
        this.pos.lerp(want, 1 - Math.exp(-dt * (phys.crashed ? 8 : 9)));
        const gl = this._ground(world, this.pos.x, this.pos.z) + 0.35;
        if (this.pos.y < gl) this.pos.y = gl;
      }
      // never inside a trunk / rock (pull-in and polish are smooth; this is the hard limit)
      this._clearOfProps(world);
      // look target: ahead of the bike along the camera heading, swung a few degrees further INTO the
      // corner than the rig itself — the bike slides to the outside of the frame and the exit opens up.
      // (the look point leads by v/10 too — its follower's lag — so the view direction stays consistent)
      const leadT = look ? 0 : THREE.MathUtils.clamp(yawRate * 0.28, -0.21, 0.21) * kv;
      this._lead += (leadT - this._lead) * (snap ? 1 : 1 - Math.exp(-dt * 5));
      const reach = look ? 3 : 2.2 + Math.min(2.5, speed * 0.06);
      const lookT = _v4.copy(f).addScaledVector(fwd, reach);
      const side = Math.tan(this._lead) * (reach + dist);
      lookT.x += -fwd.z * -side; lookT.z += fwd.x * -side;
      if (!look) { lookT.x += this._vs.x / 10; lookT.z += this._vs.z / 10; }
      lookT.y += -0.34 + (look ? 0 : reach * tilt);
      if (phys.crashed) { lookT.copy(focusT); lookT.y -= 0.15; }
      if (snap) this.look.copy(lookT); else this.look.lerp(lookT, 1 - Math.exp(-dt * 10));
      const fovT = (phys.crashed ? 50 : CHASE_FOV + 15 * THREE.MathUtils.smoothstep(speed, 2, 32)) + (this._fovKick || 0);
      this._fovKick = (this._fovKick || 0) * Math.exp(-dt * 6);
      this.fov += (fovT - this.fov) * (snap ? 1 : 1 - Math.exp(-dt * 2.5));
      // the horizon tips with the bike, barely (≤ 4°): enough to feel the lean, too little to notice
      const rT = phys.crashed || look ? 0 : THREE.MathUtils.clamp((phys.lean || 0) * 0.11, -0.07, 0.07);
      this._roll += (rT - this._roll) * (snap ? 1 : 1 - Math.exp(-dt * 4));
      roll = this._roll;
      if (!look && !phys.crashed) framed = this._keepInFrame(focusT, cam.aspect);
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
      // critically damped springs (not first-order lags): no velocity steps → low angular acceleration
      if (snap) { this._hdg = hdgT; this._hdgV = 0; } else {
        const e = wrapPi(hdgT - this._hdg);
        [this._hdg, this._hdgV] = spring(this._hdg, this._hdgV, this._hdg + e, 9, dt);
      }
      // pitch: per-bike framing (bars + gauges in the lower part of the frame), the head follows
      // most of the bike's pitch (wheelies / landings) but stays a little more level
      // when the head moves (standing up, weight back) the look-down follows so the bars stay put
      const headPitch = (rig.barPitch(_v4.copy(eyeLocal).add(rig.offset)) - rig.barPitch0);
      const pT = headPitch + (phys.pitch || 0) * 0.75;
      if (snap) { this._hPitch = pT; this._hPitchV = 0; } else [this._hPitch, this._hPitchV] = spring(this._hPitch, this._hPitchV, pT, 8, dt);
      const pitch = rig.pitch + this._hPitch;
      const dir = _v.set(Math.cos(this._hdg) * Math.cos(pitch), Math.sin(pitch), -Math.sin(this._hdg) * Math.cos(pitch));
      this.look.copy(this.pos).addScaledVector(dir, 6);
      this.fov += (HELMET_FOV - this.fov) * (snap ? 1 : 1 - Math.exp(-dt * 4));
      // leans with the rider (head stays a bit more upright than the bike)
      const rT = phys.crashed ? 0 : (phys.lean || 0) * 0.6;
      if (snap) { this._hRoll = rT; this._hRollV = 0; } else [this._hRoll, this._hRollV] = spring(this._hRoll, this._hRollV, rT, 10, dt);
      roll = this._hRoll;
      this._roll = roll;
      near = 0.02;
    } else if (this.mode === 'trackside') {
      near = this._cinema(dt, ctx, focusT) ? 0.03 : 0.05;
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
    if (this.mode === 'chase') cam.position.y += this._dip;
    let lookAt = framed || this.look;
    if (this._ease === 0.4) {
      // the straight way there leads through the bike (the wreck slid past it): cut instead
      const d = _v.copy(this.pos).sub(this._easeFrom), to = _v3.copy(this._focus).sub(this._easeFrom);
      const t = THREE.MathUtils.clamp(to.dot(d) / (d.lengthSq() || 1), 0, 1);
      if (to.addScaledVector(d, -t).length() < 2.4) this._ease = 0;
    }
    if (this._ease > 0 && this.mode === 'chase') {
      // after a respawn: 0.4 s ease from where the camera was, not a cut
      const k = THREE.MathUtils.smoothstep(1 - this._ease / 0.4, 0, 1);
      cam.position.lerpVectors(this._easeFrom, this.pos, k); // position only: the bike stays framed
      this._ease = Math.max(0, this._ease - dt);
    }
    // shake: small smooth noise (chase/helmet only)
    if (this._shake > 0.01 && this.mode !== 'trackside') {
      const s = this._shake * (this.mode === 'helmet' ? 0.01 : 0.014), t = this._shakeT;
      cam.position.x += s * Math.sin(t * 37.1) * Math.sin(t * 11.3);
      cam.position.y += s * Math.sin(t * 41.7 + 1.3);
      cam.position.z += s * Math.sin(t * 29.9 + 2.1) * Math.sin(t * 7.7);
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(lookAt);
    if (roll) cam.rotateZ(-roll);
    cam.fov = this.fov;
    cam.near = near;
    cam.updateProjectionMatrix();
    this._snap = false;
  }

  /**
   * Chase: the bike stays inside the picture. A hard corner, a drop off a bank or a narrow upright phone may
   * push it off centre, but past 70 % of the allowed angle the view turns with it, softly, up to the limit.
   */
  _keepInFrame(f, aspect) {
    const p = this.pos, l = this.look, half = THREE.MathUtils.degToRad(this.fov / 2);
    const lx = l.x - p.x, ly = l.y - p.y, lz = l.z - p.z, lr = Math.hypot(lx, lz), dist = Math.hypot(lr, ly);
    const bx = f.x - p.x, by = f.y - p.y, bz = f.z - p.z, br = Math.hypot(bx, bz);
    if (lr < 0.1 || br < 0.3) return l;
    const soft = (v, max) => { const k = max * 0.7, x = Math.abs(v); return x <= k ? v : Math.sign(v) * (k + (max - k) * (1 - Math.exp(-(x - k) / (max - k)))); };
    const off = Math.atan2(lx * bz - lz * bx, lx * bx + lz * bz), drop = Math.atan2(by, br) - Math.atan2(ly, lr);
    const yaw = Math.atan2(bz, bx) - soft(off, Math.atan(Math.tan(half) * aspect) * 0.42);
    const pitch = Math.atan2(by, br) - soft(drop, half * 0.42);
    return _keep.set(p.x + Math.cos(yaw) * Math.cos(pitch) * dist, p.y + Math.sin(pitch) * dist, p.z + Math.sin(yaw) * Math.cos(pitch) * dist);
  }

  /** Crash: frame the wreck and the tumbling rider together. */
  _crashFocus(ctx, out) {
    const r = ctx.rider?.tb?.p;
    if (r && r.distanceToSquared(out) < 100) { out.x += (r.x - out.x) * 0.55; out.z += (r.z - out.z) * 0.55; out.y += (r.y + 0.1 - out.y) * 0.4; }
    return out;
  }

  /**
   * Cinematic camera: a small shot list, cut like a broadcast — fixed trackside pan (long lens), then moving
   * shots (alongside, low front three-quarter, on the swingarm, high drone) that keep the bike big. A shot is
   * dropped when the terrain hides the bike or a prop stands in the lens. Returns true for the on-bike shot.
   */
  _cinema(dt, ctx, focus) {
    const { phys, world, root } = ctx;
    const yaw = phys.yaw || 0;
    const fwd = _v.set(Math.cos(yaw), 0, -Math.sin(yaw));
    let cur = this._track;
    const pan = !cur || cur.kind === 'pan';
    const passed = cur && pan && _v3.copy(cur.pos).sub(focus).dot(fwd) < -25;
    // lost line of sight (hill crest between lens and bike) for a moment → cut to another camera
    if (cur && cur.kind !== 'wheel' && this._blocked(world, this.pos, focus)) this._blockT = (this._blockT || 0) + dt; else this._blockT = 0;
    const slow = (phys.speed || 0) < 1.5;
    this._trackT += dt;
    if (!cur || (pan && cur.pos.distanceTo(focus) > 110) || passed || this._blockT > 0.7 || this._trackT > (pan ? 14 : slow ? 9 : 5.5)) {
      this._blockT = 0; this._trackT = 0;
      const kinds = ['pan', 'side', 'front', 'pan', 'wheel', 'drone'];
      const first = !cur;
      this._shotN = first ? 0 : (this._shotN + 1) % kinds.length;
      const kind = phys.crashed ? 'drone' : kinds[this._shotN];
      if (kind === 'pan') cur = { kind, pos: this._panSpot(world, focus, fwd, cur) };
      else cur = { kind, s: this._shotN % 4 < 2 ? 1 : -1 };
      this._track = cur;
      this._cinYaw = yaw; this._cinY = null;
      this._snap = true;
    }
    const snap = this._snap;
    const k = (r) => (snap ? 1 : 1 - Math.exp(-dt * r));
    if (cur.kind === 'pan') {
      this.pos.copy(cur.pos);
      this.look.lerp(focus, k(9));
      const d = this.pos.distanceTo(focus);
      const fovT = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(1.9 / Math.max(1, d))), 7, 50);
      this.fov += (fovT - this.fov) * k(3);
      return false;
    }
    if (cur.kind === 'wheel') {
      // bolted to the swingarm side, looking past the engine at the trail
      const g = ctx.model.geometry, x = -0.62, z = cur.s * 0.34;
      this.pos.copy(_v3.set(x, 0.44, z)).applyMatrix4(root.matrixWorld);
      this.look.copy(_v3.set((g?.wheelbase || 1.4) + 1.2, 0.62, z * 0.3)).applyMatrix4(root.matrixWorld);
      const gh = this._ground(world, this.pos.x, this.pos.z) + 0.08;
      if (this.pos.y < gh) this.pos.y = gh;
      this.fov = 74;
      return true;
    }
    this._cinYaw += wrapPi(yaw - this._cinYaw) * k(2.2);
    if (cur.kind === 'drone') this._cinYaw += dt * 0.12;
    const cx = Math.cos(this._cinYaw), cz = -Math.sin(this._cinYaw);
    const [ahead, side, h, fov] = cur.kind === 'side' ? [0.35 + Math.sin(this._trackT * 0.5) * 0.7, 3.5, 0.62, 40] : cur.kind === 'front' ? [3.9, 1.7, 0.55, 40] : [-5.2, 1.5, 2.6, 46];
    const p = _v3.set(focus.x + cx * ahead - cz * side * cur.s, 0, focus.z + cz * ahead + cx * side * cur.s);
    const yT = Math.max(focus.y - 0.95 + h, this._ground(world, p.x, p.z) + 0.4);
    this._cinY = this._cinY == null || snap ? yT : this._cinY + (yT - this._cinY) * k(6);
    p.y = Math.max(this._cinY, this._ground(world, p.x, p.z) + 0.3);
    this.pos.copy(p);
    this._clearOfProps(world);
    if (this.pos.distanceToSquared(p) > 0.25) this._trackT = 99; // a trunk / van in the lens: cut
    this.look.copy(focus); this.look.x += cx * 0.15; this.look.z += cz * 0.15; this.look.y -= 0.05;
    this.fov = fov;
    return false;
  }

  /** Next fixed trackside spot AHEAD of the bike (it comes towards the lens, then pans past). */
  _panSpot(world, focus, fwd, cur) {
    let best = null, bd = Infinity;
    for (const c of this._trackCams(world, focus, fwd)) {
      const rel = _v3.copy(c.pos).sub(focus);
      const ahead = rel.dot(fwd), d = rel.length();
      if (ahead < 8 || d > 140) continue;
      let score = Math.abs(ahead - 38) + Math.abs(d - ahead) * 0.3;
      if (cur?.pos && c.pos.distanceToSquared(cur.pos) < 1) score += 1000;
      if (this._blocked(world, c.pos, focus)) score += 500;
      if (score < bd) { bd = score; best = c.pos; }
    }
    const pos = best ? best.clone() : focus.clone().addScaledVector(fwd, 34).add(_v4.set(fwd.z * 6, 0, -fwd.x * 6));
    pos.y = Math.max(best ? pos.y : -Infinity, this._ground(world, pos.x, pos.z) + 1.1);
    return pos;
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
    // chin-guard height, as far behind the eyes as this bike needs for its bar centre to sit at BAR_NDC
    // with the default look-down: an upright enduro has its bar right under the rider's chin
    const t = Math.tan(THREE.MathUtils.degToRad(HELMET_FOV / 2));
    const up = -0.07;
    const aBar = HELMET_PITCH - Math.atan(-BAR_NDC * t);
    const dxBar = (eye.y + up - bar.y) / Math.tan(-aBar);
    const back = THREE.MathUtils.clamp(eye.x - (bar.x - dxBar), 0.06, 0.4);
    const offset = new THREE.Vector3(-back, up, 0);
    const cam = eye.clone().add(offset);
    const ang = (p) => Math.atan2(p.y - cam.y, Math.max(0.05, p.x - cam.x));
    const pitch = THREE.MathUtils.clamp(Math.min(HELMET_PITCH, ang(bar) + Math.atan(-BAR_NDC * t), ang(gauge) + Math.atan(-GAUGE_NDC * t)), -0.42, -0.16);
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
