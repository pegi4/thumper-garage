// ─────────────────────────────────────────────────────────────────────────────
// BikeModel — THE shared contract between bike modules, the viewer, the
// exploded view, the engine animation and the ride simulator.
//
// Coordinate system (every bike, every module):
//   units = metres, +X = forward, +Y = up, +Z = rider's RIGHT side.
//   y = 0 is the ground. Rear axle at x = 0, front axle at x = wheelbase.
//   z = 0 is the bike's centre plane. Chain / sprockets are on the LEFT (-Z).
//   The model is built in its static rest pose (wheels touching y=0, upright).
//   All rotating parts spin about the bike's lateral axis (local Z of their pivot).
//
// Do NOT change exported names/signatures without updating ARCHITECTURE.md.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const GROUPS = {
  frame: 'Frame & chassis',
  engine: 'Engine (top end & bottom end)',
  drivetrain: 'Clutch, gearbox & final drive',
  fuel: 'Fuel, intake & carburation',
  exhaust: 'Exhaust',
  cooling: 'Cooling & lubrication',
  electrical: 'Electrical & lighting',
  front: 'Front suspension & steering',
  rear: 'Rear suspension',
  wheels: 'Wheels & tyres',
  brakes: 'Brakes',
  controls: 'Controls & cockpit',
  bodywork: 'Bodywork & seat',
  hardware: 'Fasteners & hardware',
};

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

/**
 * @typedef {Object} PartInfo
 * @property {string} [desc]      one or two sentences: what it is / does on THIS bike
 * @property {string} [material]  e.g. "Chrome-moly steel", "Cast aluminium (A356)"
 * @property {number} [massKg]    approximate mass
 * @property {string} [spec]      key spec, e.g. "100 mm bore, 9.0:1 CR" or "270 mm disc"
 */

/**
 * @typedef {Object} PartDef
 * @property {string} id                 unique within the bike, snake_case ("cylinder_head")
 * @property {string} name               human name ("Cylinder head")
 * @property {keyof GROUPS} group        one of the GROUPS keys
 * @property {THREE.Object3D} object     the part's visual (Mesh or Group). Positioned in parent space.
 * @property {THREE.Object3D|string} [parent]  rig node / node name / part id. Default: root.
 * @property {number[]} [explode]        [x,y,z] offset in BIKE-ROOT space (metres) at explode = 1
 * @property {number} [explodeDelay]     0..0.8 — stagger: part starts moving when explode t > delay
 * @property {PartInfo} [info]
 */

export class BikeModel {
  /** @param {{id:string, name:string}} o */
  constructor({ id, name }) {
    this.id = id;
    this.name = name;
    this.root = new THREE.Group();
    this.root.name = `bike:${id}`;
    /** @type {Array<PartDef & {basePos:THREE.Vector3, explodeLocal:THREE.Vector3}>} */
    this.parts = [];
    this.partById = new Map();
    this.nodes = new Map();

    // ── Rig: pivot nodes. Bike modules create these with this.node(...) and assign. ──
    // REQUIRED: steer, forkSlider, frontWheel, swingarm, rearWheel, engine
    // OPTIONAL (engine animation): crank, piston, conrod, cams[], intakeValves[], exhaustValves[],
    //   plus any of: primaryGear, clutchBasket, balancer, kickLever, throttleGrip, frontSprocket,
    //   rearSprocket (rotates with rear wheel automatically if parented to rearWheel).
    this.rig = {
      steer: null,        // origin ON the steering axis; local +Y = steering axis pointing UP (tilted back by rake). Rotate about local Y to steer.
      forkSlider: null,   // child of steer; translates along steer-local +Y by frontTravel (compression = wheel moves up). Holds lower legs, axle, front wheel, front brake caliper, front fender (if lower-mounted).
      frontWheel: null,   // child of forkSlider; origin at front axle centre; spins about local Z.
      swingarm: null,     // origin at swingarm pivot; rotates about local Z.
      rearWheel: null,    // child of swingarm; origin at rear axle centre; spins about local Z.
      engine: null,       // Group holding the whole engine unit (cases, cylinder, internals). Child of root (rigidly frame-mounted).
      crank: null,        // child of engine; origin at crank centre; rotates about local Z.
      piston: null,       // child of engine; origin at wrist-pin centre AT TDC; moved along engine.cylinderAxis.
      conrod: null,       // child of engine; origin at big-end centre; rod modelled along local +Y, length = rodLength.
      cams: [],           // children of engine; origin on cam axis; rotate about local Z at half crank speed.
      intakeValves: [],   // origin at the valve's closed position; local -Y = opening direction (into the chamber).
      exhaustValves: [],
      extra: {},          // free-form named nodes for this bike's own onPose (levers, linkage, shock, chain…)
    };

    // ── Engine kinematic parameters (in ENGINE-group local space; engine group is usually untransformed). ──
    this.engineParams = {
      crankCenter: new THREE.Vector3(), // crank axis position
      cylinderAxis: new THREE.Vector3(0, 1, 0), // unit vector, crank → cylinder (forward-tilted on most bikes)
      stroke: 0.08,       // m
      rodLength: 0.14,    // m (centre to centre)
      valveLiftIn: 0.009, valveLiftEx: 0.008, // m
      // timing (crank degrees, 0 = TDC compression). Typical: IVO 10° BTDC, IVC 40° ABDC, EVO 40° BBDC, EVC 10° ATDC
      ivo: -10, ivc: 220, evo: 500, evc: 730,
    };

    // ── Geometry the simulator, camera and UI rely on. Fill ALL of these in build(). ──
    this.geometry = {
      wheelbase: 1.45,
      frontWheelRadius: 0.34,
      rearWheelRadius: 0.33,
      frontAxle: new THREE.Vector3(1.45, 0.34, 0),
      rearAxle: new THREE.Vector3(0, 0.33, 0),
      swingarmPivot: new THREE.Vector3(0.58, 0.45, 0),
      rakeDeg: 27,
      trail: 0.112,
      frontTravel: 0.28, // max compression from rest, m
      rearTravel: 0.28,  // max wheel travel, m
      seat: new THREE.Vector3(0.75, 0.93, 0),        // rider hip point on the seat
      footpeg: new THREE.Vector3(0.78, 0.38, 0.17),  // RIGHT footpeg (mirror z for left)
      grip: new THREE.Vector3(1.12, 1.12, 0.40),     // RIGHT grip end (mirror z for left)
      headlight: new THREE.Vector3(1.38, 1.0, 0),
      tailLight: new THREE.Vector3(-0.15, 0.85, 0),
      exhaustOutlet: new THREE.Vector3(-0.1, 0.8, 0.15),
      massKg: 150,       // wet/ready-to-ride mass used by the simulator
      comHeight: 0.62,   // centre of mass height (bike only)
    };

    // State last passed to pose()
    this.state = BikeModel.defaultState();
    this.explodeT = 0;
    /** @type {(state:object, model:BikeModel)=>void | null} bike-specific animation hook */
    this.onPose = null;
    this._finalized = false;
  }

  static defaultState() {
    return {
      steer: 0,            // rad, + = turn left (rotation about steer-local +Y)
      frontTravel: 0,      // m, + = compressed
      rearTravel: 0,       // m, + = compressed (wheel moves up)
      frontWheelAngle: 0,  // rad, accumulated rotation (forward roll is NEGATIVE about Z)
      rearWheelAngle: 0,
      crankAngle: 0,       // rad, accumulated, 0 = TDC compression; engine runs FORWARD (+ about Z… see pose())
      rpm: 0,
      throttle: 0,         // 0..1
      clutch: 0,           // 0 = engaged, 1 = lever pulled
      frontBrake: 0,       // 0..1
      rearBrake: 0,        // 0..1
      gear: 0,             // 0 = neutral, 1..5/6
      shiftPedal: 0,       // -1..1, + = toe piece lifts, 0 = centered
      kick: 0,             // 0..1 kickstarter stroke (XR650R etc.)
      sidestand: 0,        // 0 = up, 1 = down
    };
  }

  /** Create (or fetch) a named pivot node. @returns {THREE.Group} */
  node(name, parent = this.root, position = [0, 0, 0]) {
    if (this.nodes.has(name)) return this.nodes.get(name);
    const g = new THREE.Group();
    g.name = name;
    g.position.set(position[0], position[1], position[2]);
    (this._resolveParent(parent) || this.root).add(g);
    this.nodes.set(name, g);
    return g;
  }

  _resolveParent(p) {
    if (!p) return this.root;
    if (p.isObject3D) return p;
    if (this.nodes.has(p)) return this.nodes.get(p);
    if (this.partById.has(p)) return this.partById.get(p).object;
    if (this.rig[p] && this.rig[p].isObject3D) return this.rig[p];
    throw new Error(`[${this.id}] unknown parent "${p}"`);
  }

  /** Register a part. Returns the object for chaining. @param {PartDef} def */
  addPart(def) {
    if (!def.id || !def.name || !def.group || !def.object) throw new Error(`[${this.id}] part missing id/name/group/object: ${def.id}`);
    if (!GROUPS[def.group]) throw new Error(`[${this.id}] part ${def.id}: unknown group "${def.group}"`);
    if (this.partById.has(def.id)) throw new Error(`[${this.id}] duplicate part id "${def.id}"`);
    const parent = this._resolveParent(def.parent);
    parent.add(def.object);
    def.object.name = def.object.name || def.id;
    def.object.userData.partId = def.id;
    def.object.traverse((o) => {
      if (o.isMesh) {
        o.userData.partId = def.id;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const rec = { explode: [0, 0, 0], explodeDelay: 0, info: {}, ...def, parentObject: parent, basePos: new THREE.Vector3(), explodeLocal: new THREE.Vector3(), restQ: parent.quaternion.clone(), k: 0 };
    this.parts.push(rec);
    this.partById.set(def.id, rec);
    return def.object;
  }

  /** Call once at the end of build(). Computes explode vectors in each parent's local frame. */
  finalize() {
    this.pose(BikeModel.defaultState());
    this.root.updateMatrixWorld(true);
    const rootInv = _m.copy(this.root.matrixWorld).invert();
    for (const p of this.parts) {
      p.basePos.copy(p.object.position);
      p.restQ.copy(p.parentObject.quaternion);
      // rotation of parent relative to root
      const rel = new THREE.Matrix4().multiplyMatrices(rootInv, p.parentObject.matrixWorld);
      rel.decompose(_v, _q, new THREE.Vector3());
      const s = new THREE.Vector3().setFromMatrixScale(rel);
      p.explodeLocal.set(p.explode[0], p.explode[1], p.explode[2]).applyQuaternion(_q.invert()).divide(s);
    }
    // sanity
    for (const k of ['steer', 'forkSlider', 'frontWheel', 'swingarm', 'rearWheel', 'engine']) {
      if (!this.rig[k]) console.warn(`[${this.id}] rig.${k} missing`);
    }
    this._finalized = true;
    return this;
  }

  /** Explode amount 0..1 (eased per part using explodeDelay). Optionally restrict to a set of groups. */
  setExplode(t, groups = null, mix = null) {
    this.explodeT = t;
    for (const p of this.parts) {
      const active = !groups || groups.has(p.group);
      const d = p.explodeDelay || 0;
      let k = active ? THREE.MathUtils.clamp(((mix ? t * mix(p) : t) - d) / Math.max(1e-3, 1 - d), 0, 1) : 0;
      p.k = k * k * (3 - 2 * k); // smoothstep
    }
    this._placeExploded();
  }

  /** Move every part out along its own direction, which stays put when the part's wheel or shaft has turned since. */
  _placeExploded() {
    for (const p of this.parts) {
      p.object.position.copy(p.basePos);
      if (p.k > 0) p.object.position.add(_v.copy(p.explodeLocal).applyQuaternion(p.restQ).applyQuaternion(_q.copy(p.parentObject.quaternion).invert()).multiplyScalar(p.k));
    }
  }

  /** Apply a full or partial state to the rig (wheels, steering, suspension, engine internals). */
  pose(partial = {}) {
    const s = Object.assign(this.state, partial);
    const r = this.rig;
    const g = this.geometry;
    if (r.steer) {
      this._steerBaseQ ??= r.steer.quaternion.clone();
      r.steer.quaternion.copy(this._steerBaseQ).multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), s.steer));
    }
    if (r.forkSlider) {
      this._forkBase ??= r.forkSlider.position.clone();
      r.forkSlider.position.copy(this._forkBase).add(_v.set(0, s.frontTravel, 0));
    }
    if (r.frontWheel) r.frontWheel.rotation.z = s.frontWheelAngle;
    if (r.rearWheel) r.rearWheel.rotation.z = s.rearWheelAngle;
    if (r.swingarm) {
      // rotate swingarm so the rear axle rises by rearTravel
      this._armLen ??= Math.hypot(g.swingarmPivot.x - g.rearAxle.x, g.swingarmPivot.y - g.rearAxle.y);
      this._armRest ??= Math.atan2(g.rearAxle.y - g.swingarmPivot.y, g.rearAxle.x - g.swingarmPivot.x);
      this._swingBaseZ ??= r.swingarm.rotation.z;
      const yRest = Math.sin(this._armRest) * this._armLen;
      const yNew = THREE.MathUtils.clamp((yRest + s.rearTravel) / this._armLen, -1, 1);
      const a = Math.PI - Math.asin(yNew); // arm points rearward (angle near π)
      const aRest = Math.PI - Math.asin(THREE.MathUtils.clamp(yRest / this._armLen, -1, 1));
      r.swingarm.rotation.z = this._swingBaseZ + (a - aRest);
    }
    this._poseEngine(s);
    if (this.onPose) this.onPose(s, this);
    if (this.explodeT > 0) this._placeExploded();
  }

  _poseEngine(s) {
    const r = this.rig, e = this.engineParams;
    const th = s.crankAngle; // crank rotation; with chain on the left and bike facing +X, crank turns "forward" = negative about +Z
    if (r.crank) r.crank.rotation.z = -th;
    const R = e.stroke / 2, L = e.rodLength;
    const ax = e.cylinderAxis, c = e.crankCenter;
    // crankpin position: at TDC the pin lies along the cylinder axis
    const axAng = Math.atan2(ax.y, ax.x);
    const pinAng = axAng - th;
    const px = c.x + R * Math.cos(pinAng), py = c.y + R * Math.sin(pinAng);
    // component of pin along axis and perpendicular
    const along = (px - c.x) * ax.x + (py - c.y) * ax.y;
    const perp = -(px - c.x) * ax.y + (py - c.y) * ax.x;
    const pinDist = along + Math.sqrt(Math.max(0, L * L - perp * perp)); // wrist-pin distance from crank centre
    const tdcDist = R + L;
    if (r.piston) {
      this._pistonBase ??= r.piston.position.clone();
      r.piston.position.copy(this._pistonBase).addScaledVector(_v.set(ax.x, ax.y, 0), pinDist - tdcDist);
    }
    if (r.conrod) {
      r.conrod.position.set(px, py, r.conrod.position.z);
      const wx = c.x + ax.x * pinDist, wy = c.y + ax.y * pinDist;
      r.conrod.rotation.z = Math.atan2(wy - py, wx - px) - Math.PI / 2;
    }
    for (const cam of r.cams) cam.rotation.z = -th / 2;
    const deg = ((THREE.MathUtils.radToDeg(th) % 720) + 720) % 720;
    const lift = (open, close, max) => {
      let a = deg;
      if (open < 0 && a > 360) a -= 720;
      if (a < open || a > close) return 0;
      const x = (a - open) / (close - open);
      return max * Math.pow(Math.sin(Math.PI * x), 1.5);
    };
    const li = lift(e.ivo, e.ivc, e.valveLiftIn);
    const le = lift(e.evo, e.evc, e.valveLiftEx);
    for (const v of r.intakeValves) { v.userData.base ??= v.position.clone(); v.position.copy(v.userData.base).add(_v.set(0, -li, 0).applyQuaternion(v.quaternion)); }
    for (const v of r.exhaustValves) { v.userData.base ??= v.position.clone(); v.position.copy(v.userData.base).add(_v.set(0, -le, 0).applyQuaternion(v.quaternion)); }
  }

  /** Mesh list for raycasting / picking. */
  pickables() {
    const out = [];
    this.root.traverse((o) => { if (o.isMesh && o.userData.partId) out.push(o); });
    return out;
  }

  /** Summary for the UI. */
  partsByGroup() {
    const m = new Map();
    for (const p of this.parts) {
      if (!m.has(p.group)) m.set(p.group, []);
      m.get(p.group).push(p);
    }
    return m;
  }

  dispose() {
    // an InstancedMesh also owns GPU buffers for its matrices and colours
    this.root.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); if (o.isInstancedMesh) o.dispose(); });
  }
}
