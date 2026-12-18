// Procedural enduro rider.
//
// Gear: vented MX helmet (long chin bar, peak, goggles with frame, tinted lens
// and strap), neck brace, jersey with side panels, chest/back protector,
// shoulder pads, kidney belt, baggy pants, knee braces, tall MX boots with
// buckles, gloves.
//
// Riding: two-bone IK puts the hands on the grips (following the steering),
// feet on the pegs, hips on the seat or standing on the pegs. Weight shift:
// stands up in whoops / rough ground / jumps / fast straights, sits in corners
// with the upper body more upright than the bike and the head turned into the
// turn, sticks the inside leg out in slow flat corners, dabs a foot when slow
// and puts the left foot down at a stop. Legs soak up landings; body goes
// back on wheelies and over the bars on nose-down inputs.
//
// Crash: ragdoll-lite. The body is thrown with the bike's velocity, tumbles,
// slides to a stop on the ground, lies flat for a moment and gets up again.
// All of it stays a child of BikeModel.root (the world-space tumble is written
// into the group's local transform every frame), so ride.js needs no changes.
//
// API: new Rider(model, specs) · group · setFirstPerson(b) · eyeLocal(out)
//      update(dt, {speed, pitchInput, airborne, crashed, accel, lean, rough, wheelie}) · dispose()
// Optional: rider.world = World (for ground height during a crash; otherwise
// it is found via the scene, or a plane at the crash height is used).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _e = new THREE.Vector3(), _f = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = THREE.MathUtils.lerp;

/** Two-bone IK: root a → target c with bone lengths l1,l2, bending towards `pole`. */
function ik(a, c, l1, l2, pole, outMid, outEnd) {
  const d = _d.copy(c).sub(a);
  let L = d.length();
  const Lmax = (l1 + l2) * 0.999, Lmin = Math.abs(l1 - l2) + 1e-3;
  L = Math.min(Lmax, Math.max(Lmin, L));
  d.normalize();
  outEnd.copy(a).addScaledVector(d, L);
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const perp = _c.copy(pole).addScaledVector(d, -pole.dot(d));
  if (perp.lengthSq() < 1e-8) perp.set(0, 1, 0);
  perp.normalize();
  outMid.copy(a).addScaledVector(d, x).addScaledVector(perp, h);
  return outMid;
}

/** Place a Y-aligned mesh (centred, length baseLen) between p0 and p1, keeping its local Z close to `side`. */
function segment(mesh, p0, p1, baseLen, side = null) {
  const dir = _a.copy(p1).sub(p0);
  const L = dir.length() || 1e-4;
  mesh.position.copy(p0).addScaledVector(dir, 0.5);
  dir.multiplyScalar(1 / L);
  if (side) {
    const z = _e.copy(side).addScaledVector(dir, -side.dot(dir));
    if (z.lengthSq() < 1e-6) z.set(0, 0, 1).addScaledVector(dir, -dir.z);
    z.normalize();
    const x = _f.crossVectors(dir, z);
    mesh.quaternion.setFromRotationMatrix(_m.makeBasis(x, dir, z));
  } else mesh.quaternion.setFromUnitVectors(UP, dir);
  mesh.scale.set(1, L / baseLen, 1);
}

function riderColors(specs) {
  const c = specs?.colors?.[0] || {};
  const maker = (specs?.maker || '').toLowerCase();
  let jersey = c.primary || '#c8102e', accent = c.secondary || '#ffffff';
  if (specs?.id === 'xt600') { jersey = '#f2f2f0'; accent = '#c8102e'; }
  else if (maker.includes('suzuki')) { jersey = '#f2c200'; accent = '#1a3c9c'; }
  else if (maker.includes('honda')) { jersey = '#c8102e'; accent = '#ffffff'; }
  else if (maker.includes('kawasaki')) { jersey = '#3aa335'; accent = '#111111'; }
  else if (maker.includes('ktm')) { jersey = '#f26a10'; accent = '#1b1b1b'; }
  const col = new THREE.Color(jersey);
  if (col.getHSL({}).l < 0.15) jersey = '#c8102e';
  if (new THREE.Color(accent).getHSL({}).l > 0.92 && new THREE.Color(jersey).getHSL({}).l > 0.85) accent = '#22252b';
  return {
    jersey, accent, pants: '#23262d', pantsAccent: jersey, boots: '#ecebe6', bootTrim: '#24262b',
    helmet: '#f4f4f2', helmetAccent: jersey, gloves: '#24262b', gloveAccent: jersey, armour: '#1c1d21',
  };
}

export class Rider {
  /** @param {import('../core/bike-model.js').BikeModel} model @param {object} specs */
  constructor(model, specs) {
    this.model = model;
    this.g = model.geometry;
    this.group = new THREE.Group();
    this.group.name = 'rider';
    this.colors = riderColors(specs);
    this.world = null;
    // smoothed state
    this.stand = 0; this.pitchS = 0; this.footDown = 1; this.accelS = 0; this.leanS = 0;
    this.legOut = 0; this.dab = 0; this.absorb = 0; this.absorbV = 0; this._wasAir = false; this.airS = 0;
    this.t = 0;
    this.tb = null; // tumble state while crashed
    this._rootPrev = null; this._rootVel = new THREE.Vector3();
    this._eye = new THREE.Vector3(this.g.seat.x, this.g.seat.y + 0.74, 0);
    this.L = { upperArm: 0.3, foreArm: 0.29, thigh: 0.45, shin: 0.46, torso: 0.52 };
    this._build();
    this._initGrips();
    model.root.add(this.group);
  }

  // ───────────────────────── build ─────────────────────────
  _mat(color, rough = 0.75, metal = 0, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); }

  _build() {
    const C = this.colors;
    const M = (this.mats = {
      jersey: this._mat(0xffffff, 0.85, 0, { vertexColors: true }),
      sleeve: this._mat(C.jersey, 0.85),
      accent: this._mat(C.accent, 0.8),
      pants: this._mat(C.pants, 0.88),
      pantsAcc: this._mat(C.pantsAccent, 0.85),
      boots: this._mat(C.boots, 0.45),
      bootTrim: this._mat(C.bootTrim, 0.6),
      sole: this._mat('#151515', 0.95),
      gloves: this._mat(C.gloves, 0.75),
      gloveAcc: this._mat(C.gloveAccent, 0.75),
      armour: this._mat(C.armour, 0.5, 0, { side: THREE.DoubleSide }),
      metal: this._mat('#9aa0a6', 0.35, 0.8),
      helmet: new THREE.MeshPhysicalMaterial({ color: C.helmet, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }),
      helmetAcc: new THREE.MeshPhysicalMaterial({ color: C.helmetAccent, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
      black: this._mat('#121316', 0.6),
      foam: this._mat('#2a2b2f', 0.95),
      lens: new THREE.MeshPhysicalMaterial({ color: '#ff9a3c', metalness: 0.85, roughness: 0.06, iridescence: 0.7, iridescenceIOR: 1.6, clearcoat: 1 }),
      strap: this._mat(C.accent === '#ffffff' ? C.jersey : C.accent, 0.7),
    });
    const all = (this.meshes = []);
    const mk = (geo, mat, name, parent = this.group) => {
      const m = new THREE.Mesh(geo, mat); m.name = name; m.receiveShadow = true;
      m.castShadow = !/buckle|knuckle|vent|nose|stripe|hinge|cuff|number|ring|lens|frame/.test(name);
      parent.add(m); all.push(m); return m;
    };
    const cap = (r, len, rs = 6, ss = 12) => new THREE.CapsuleGeometry(r, len, rs, ss);

    // ── torso (local frame: origin at the hip centre, +y to the neck, +x forward, +z right) ──
    const torso = (this.torsoG = new THREE.Group()); torso.name = 'rider_torso'; this.group.add(torso);
    const prof = [[0.0, 0.0], [0.125, 0.0], [0.135, 0.06], [0.13, 0.14], [0.142, 0.24], [0.158, 0.33], [0.165, 0.41], [0.16, 0.47], [0.12, 0.52], [0.065, 0.55], [0.0, 0.555]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const lathe = new THREE.LatheGeometry(prof, 20);
    lathe.scale(0.74, 1, 1);
    {
      // jersey colours: main colour, accent side panels & a chest band
      const p = lathe.attributes.position, col = new Float32Array(p.count * 3);
      const cj = new THREE.Color(C.jersey), ca = new THREE.Color(C.accent);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const side = Math.abs(z) / (Math.hypot(x / 0.74, z) + 1e-6);
        const panel = side > 0.86 && y < 0.42;
        const band = y > 0.25 && y < 0.3 && x > 0;
        const c = panel || band ? ca : cj;
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      lathe.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    mk(lathe, M.jersey, 'rider_jersey', torso);
    // chest protector (front shell + belly plate) and back protector
    const chest = new THREE.SphereGeometry(0.19, 18, 10, Math.PI * 0.63, Math.PI * 0.74, 0.62, 0.78).scale(0.82, 1.05, 1.0).translate(0, 0.3, 0);
    mk(chest, M.armour, 'rider_chest_protector', torso);
    const belly = new THREE.SphereGeometry(0.17, 14, 6, Math.PI * 0.7, Math.PI * 0.6, 1.35, 0.35).scale(0.86, 1.2, 1).translate(0, 0.33, 0);
    mk(belly, M.armour, 'rider_belly_plate', torso);
    const back = new THREE.SphereGeometry(0.19, 14, 10, -Math.PI * 0.32, Math.PI * 0.64, 0.6, 1.05).scale(0.8, 1.05, 0.95).translate(0, 0.3, 0);
    mk(back, M.armour, 'rider_back_protector', torso);
    for (const s of [-1, 1]) {
      const sp = mk(new THREE.SphereGeometry(0.085, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 0.75, 1.1), M.armour, 'rider_shoulder_pad', torso);
      sp.position.set(0.0, 0.47, 0.155 * s); sp.rotation.x = 0.35 * s;
    }
    mk(new THREE.CylinderGeometry(0.142, 0.138, 0.1, 20, 1, true).scale(0.76, 1, 1).translate(0, 0.075, 0), M.black, 'rider_kidney_belt', torso);
    // number plate on the back
    const num = mk(new THREE.PlaneGeometry(0.15, 0.13), this._numberMat(C), 'rider_back_number', torso);
    num.position.set(-0.158, 0.3, 0); num.rotation.y = -Math.PI / 2;
    // hips / seat of the pants
    this.hips = mk(cap(0.13, 0.17).rotateX(Math.PI / 2).scale(0.95, 0.85, 1), M.pants, 'rider_hips');

    // ── neck, neck brace ──
    this.neck = mk(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 10), M.black, 'rider_neck');
    this.brace = mk(new THREE.TorusGeometry(0.105, 0.032, 8, 18).rotateX(Math.PI / 2).scale(1.05, 1, 1.1), M.armour, 'rider_neck_brace');

    // ── arms ──
    const UA = this.L.upperArm, FA = this.L.foreArm;
    this.arms = [-1, 1].map((side) => ({
      side,
      upper: mk(cap(0.056, UA - 0.1), M.sleeve, 'rider_upper_arm'),
      elbow: mk(new THREE.SphereGeometry(0.05, 10, 8).scale(1.1, 1, 0.8), M.armour, 'rider_elbow_guard'),
      fore: mk(new THREE.CylinderGeometry(0.052, 0.041, FA - 0.04, 10), M.sleeve, 'rider_forearm'),
      cuff: mk(new THREE.CylinderGeometry(0.047, 0.045, 0.07, 10), M.gloveAcc, 'rider_glove_cuff'),
      hand: mk(new THREE.BoxGeometry(0.09, 0.105, 0.05).translate(0, 0.035, 0), M.gloves, 'rider_glove'),
      fingers: mk(new THREE.TorusGeometry(0.03, 0.02, 6, 10, Math.PI * 1.25).translate(0, 0.07, 0), M.gloves, 'rider_glove_fingers'),
      knuckle: mk(new THREE.BoxGeometry(0.03, 0.05, 0.06).translate(0.025, 0.05, 0), M.gloveAcc, 'rider_glove_knuckle'),
    }));

    // ── legs ──
    const TH = this.L.thigh, SH = this.L.shin;
    this.legs = [-1, 1].map((side) => {
      const leg = { side };
      leg.thigh = mk(cap(0.088, TH - 0.12).scale(1.05, 1, 1), M.pants, 'rider_thigh');
      leg.stripe = mk(new THREE.BoxGeometry(0.012, TH * 0.6, 0.05), M.pantsAcc, 'rider_pants_stripe');
      leg.shinPants = mk(cap(0.075, SH * 0.3), M.pants, 'rider_shin_pants');
      leg.kneeCup = mk(new THREE.SphereGeometry(0.068, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6).rotateZ(-Math.PI / 2).scale(0.8, 1.2, 1), M.armour, 'rider_knee_cup');
      // knee brace: two side frames (local x = out of the knee front, y = along the leg, z = lateral)
      leg.braceBars = mk(mergeGeometries([-1, 1].map((z) => new THREE.BoxGeometry(0.05, 0.36, 0.014).translate(-0.005, 0, 0.088 * z))), M.bootTrim, 'rider_knee_brace');
      leg.hinge = mk(mergeGeometries([-1, 1].map((z) => new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12).rotateX(Math.PI / 2).translate(0, 0, 0.094 * z))), M.metal, 'rider_knee_hinge');
      // boot: tapered shaft with a shin plate & buckles, toe box, heel, sole
      leg.shaft = mk(new THREE.CylinderGeometry(0.088, 0.07, 0.36, 14).translate(0, 0, 0), M.boots, 'rider_boot_shaft');
      leg.shinPlate = mk(new THREE.BoxGeometry(0.03, 0.3, 0.1).translate(0.075, 0, 0), M.boots, 'rider_boot_shin_plate');
      leg.buckles = [0, 1, 2, 3].map((i) => {
        const b = mk(new THREE.BoxGeometry(0.05, 0.022, 0.016), i % 2 ? M.metal : M.bootTrim, 'rider_boot_buckle');
        b.userData.t = 0.18 + i * 0.22; return b;
      });
      leg.foot = mk(new THREE.BoxGeometry(0.24, 0.09, 0.105).translate(0.06, 0, 0), M.boots, 'rider_boot_foot');
      leg.toe = mk(new THREE.SphereGeometry(0.054, 10, 8).scale(1.3, 0.85, 1).translate(0.18, -0.005, 0), M.bootTrim, 'rider_boot_toe');
      leg.sole = mk(new THREE.BoxGeometry(0.31, 0.03, 0.115).translate(0.07, -0.055, 0), M.sole, 'rider_boot_sole');
      return leg;
    });

    // ── head (local frame: +x forward, +y up) ──
    const head = (this.head = new THREE.Group()); head.name = 'rider_head'; this.group.add(head);
    mk(new THREE.SphereGeometry(0.148, 28, 20).scale(1.12, 1.04, 0.96), M.helmet, 'helmet_shell', head);
    // accent stripe over the top & side graphics
    mk(new THREE.SphereGeometry(0.1505, 28, 6, 0, Math.PI * 2, 0.28, 0.16).scale(1.12, 1.04, 0.96), M.helmetAcc, 'helmet_ring', head);
    mk(new THREE.SphereGeometry(0.1502, 8, 14, Math.PI * 0.42, Math.PI * 0.16, 0.02, 1.3).scale(1.12, 1.04, 0.96), M.helmetAcc, 'helmet_stripe', head);
    mk(new THREE.SphereGeometry(0.1502, 8, 14, -Math.PI * 0.58, Math.PI * 0.16, 0.02, 1.3).scale(1.12, 1.04, 0.96), M.helmetAcc, 'helmet_stripe', head);
    // long MX chin bar ("beak") with a vent, sides wrapping to the shell
    const chin = mk(new THREE.CylinderGeometry(0.042, 0.09, 0.13, 14, 1).scale(1, 1, 1.15), M.helmet, 'helmet_chinbar', head);
    chin.rotation.z = -2.0; chin.position.set(0.115, -0.08, 0);
    const vent = mk(new THREE.BoxGeometry(0.02, 0.045, 0.06), M.black, 'helmet_chin_vent', head);
    vent.position.set(0.178, -0.105, 0); vent.rotation.z = 0.4;
    const jaw = mk(new THREE.TorusGeometry(0.115, 0.03, 8, 18, Math.PI * 0.85).scale(1, 0.85, 1.12), M.helmetAcc, 'helmet_jaw', head);
    jaw.rotation.set(Math.PI / 2, 0, Math.PI / 2 + Math.PI * 0.075); jaw.position.set(0.05, -0.07, 0);
    // peak (visor)
    const peak = mk(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 20, 1, false, Math.PI * 0.18, Math.PI * 0.64).scale(0.8, 1, 0.72), M.helmetAcc, 'helmet_peak', head);
    peak.position.set(0.06, 0.095, 0); peak.rotation.z = 0.12;
    // eye port, goggles (frame, lens, foam) and strap
    mk(new THREE.BoxGeometry(0.06, 0.07, 0.19), M.black, 'helmet_eyeport', head).position.set(0.13, 0.012, 0);
    const frame = mk(new THREE.BoxGeometry(0.02, 0.084, 0.21), M.strap, 'goggle_frame', head);
    frame.position.set(0.15, 0.014, 0);
    const lens = mk(new THREE.CylinderGeometry(0.12, 0.12, 0.062, 20, 1, true, Math.PI * 0.2, Math.PI * 0.6).scale(0.36, 1, 0.95), M.lens, 'goggle_lens', head);
    lens.position.set(0.127, 0.014, 0);
    mk(new THREE.BoxGeometry(0.02, 0.025, 0.04), M.black, 'goggle_nose', head).position.set(0.176, -0.022, 0);
    const strap = mk(new THREE.TorusGeometry(0.15, 0.011, 6, 36).rotateX(Math.PI / 2).scale(1.12, 1, 0.98), M.strap, 'goggle_strap', head);
    strap.position.y = 0.014;
    this.firstPerson = false;
    // gear hidden in the helmet camera (so it doesn't fill the view)
    // (arms down to the wrist too: from a helmet cam behind the eyes they fill the lower corners —
    // the gloves on the grips stay)
    this.fpHide = [this.head, this.neck, this.brace, this.torsoG, this.hips, ...this.arms.flatMap((a) => [a.upper, a.elbow, a.fore])];
  }

  _numberMat(C) {
    if (typeof document === 'undefined') return this._mat(C.accent, 0.85);
    const c = document.createElement('canvas'); c.width = 64; c.height = 56;
    const x = c.getContext('2d');
    x.fillStyle = C.jersey; x.fillRect(0, 0, 64, 56);
    x.fillStyle = C.accent; x.font = 'bold 44px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(10 + Math.floor(Math.random() * 89)), 32, 30);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return this._mat(0xffffff, 0.85, 0, { map: t, side: THREE.DoubleSide });
  }

  _initGrips() {
    const g = this.g, r = this.model.rig;
    this.gripLocal = [];
    this.model.root.updateMatrixWorld(true);
    for (const side of [-1, 1]) {
      const p = new THREE.Vector3(g.grip.x, g.grip.y, g.grip.z * side);
      if (r?.steer) {
        const toSteer = new THREE.Matrix4().copy(r.steer.matrixWorld).invert().multiply(this.model.root.matrixWorld);
        this.gripLocal.push({ steer: true, p: p.clone().applyMatrix4(toSteer) });
      } else this.gripLocal.push({ steer: false, p });
    }
  }

  _grip(i, out) {
    const gl = this.gripLocal[i];
    if (!gl.steer) return out.copy(gl.p);
    _m.copy(this.model.root.matrixWorld).invert().multiply(this.model.rig.steer.matrixWorld);
    return out.copy(gl.p).applyMatrix4(_m);
  }

  setFirstPerson(b) {
    this.firstPerson = b;
    for (const o of this.fpHide) o.visible = !b;
  }

  /** Eye position in bike-root space (for the helmet camera). */
  eyeLocal(out = new THREE.Vector3()) { return out.copy(this._eye); }

  /**
   * Seated reference eye point in bike-root space: seat H-point + torso (leaned forward just
   * enough for the hands to reach this bike's grips) + head — the same skeleton maths as the
   * riding pose with the rider sat still. Per bike (seat / grip geometry), deterministic.
   */
  seatedEyeLocal(out = new THREE.Vector3()) {
    if (!this._seatEye) {
      const g = this.g, L = this.L;
      const hip = new THREE.Vector3(g.seat.x - 0.02, g.seat.y + 0.07, 0);
      const grip = new THREE.Vector3(g.grip.x, g.grip.y, Math.abs(g.grip.z));
      const reach = (L.upperArm + L.foreArm) * 0.96;
      let tau = 0.34;
      const neck = new THREE.Vector3();
      for (let it = 0; it < 8; it++) {
        neck.set(hip.x + Math.sin(tau) * L.torso, hip.y + Math.cos(tau) * L.torso, 0);
        if (_a.set(neck.x - 0.02, neck.y - 0.07, 0.19).distanceTo(grip) <= reach) break;
        tau += 0.07;
      }
      // head centre: up the torso line + a little forward (as in _pose), eyes just ahead of it
      this._seatEye = neck.clone()
        .add(_a.set(Math.sin(tau), Math.cos(tau), 0).multiplyScalar(0.17))
        .add(_a.set(Math.cos(tau), -Math.sin(tau), 0).multiplyScalar(0.035))
        .add(_a.set(0.03, 0.02, 0));
    }
    return out.copy(this._seatEye);
  }

  // ───────────────────────── update ─────────────────────────
  /**
   * @param {number} dt
   * @param {{speed:number, pitchInput:number, airborne:boolean, crashed:boolean, accel:number, lean:number, rough:number, wheelie:number}} s
   */
  update(dt, s) {
    if (!(dt > 0)) dt = 1 / 60;
    this.t += dt;
    const root = this.model.root;
    // bike velocity (for the crash throw); root only — ride.js already placed it, the renderer updates the tree
    root.updateWorldMatrix(true, false);
    const rp = _b.setFromMatrixPosition(root.matrixWorld);
    if (this._rootPrev) {
      const v = _c.copy(rp).sub(this._rootPrev).multiplyScalar(1 / dt);
      if (v.lengthSq() < 60 * 60) this._rootVel.lerp(v, clamp(dt * 12, 0, 1));
    } else this._rootPrev = new THREE.Vector3();
    this._rootPrev.copy(rp);

    if (s.crashed) {
      if (!this.tb) this._startTumble(s);
      this._tumble(dt);
      return;
    }
    if (this.tb) this._endTumble();
    this._ride(dt, s);
  }

  _ride(dt, s) {
    const g = this.g;
    const k = (rate) => 1 - Math.exp(-dt * rate);
    const speed = Math.abs(s.speed || 0), lean = s.lean || 0, rough = s.rough || 0, pin = s.pitchInput || 0;
    this.leanS += (lean - this.leanS) * k(10);
    const al = Math.abs(this.leanS);
    // stand on the pegs: air, whoops / rough, fast straights, body-English inputs; sit in turns & slow
    let standT = 0;
    if (s.airborne || rough > 0.35 || (speed > 11 && al < 0.2) || Math.abs(pin) > 0.35) standT = 1;
    if (!s.airborne && (speed < 3 || al > 0.32)) standT = 0;
    this.stand += (standT - this.stand) * k(standT > this.stand ? 4 : 2.5);
    this.pitchS += (pin - this.pitchS) * k(6);
    this.accelS += (clamp(s.accel || 0, -15, 15) - this.accelS) * k(4);
    this.airS += ((s.airborne ? 1 : 0) - this.airS) * k(6);
    // landing: legs soak it up (damped spring)
    if (this._wasAir && !s.airborne) this.absorbV -= 2.2 + Math.min(2, speed * 0.05);
    this._wasAir = !!s.airborne;
    this.absorbV += (-60 * this.absorb - 11 * this.absorbV) * dt;
    this.absorb = clamp(this.absorb + this.absorbV * dt, -0.6, 0.3);
    // feet: left foot down at a stop, inside foot dab when slow & leaned, inside leg out in slow flat turns
    const stop = !s.airborne && speed < 0.6 ? 1 : 0;
    this.footDown += (stop - this.footDown) * k(4);
    const dabT = !s.airborne && speed > 0.6 && speed < 3.2 && al > 0.12 ? 1 : 0;
    this.dab += (dabT - this.dab) * k(5);
    const outT = !s.airborne && speed > 2.5 && speed < 13 && al > 0.25 && this.stand < 0.5 ? 1 : 0;
    this.legOut += (outT - this.legOut) * k(outT > this.legOut ? 5 : 3);
    const inside = this.leanS >= 0 ? 1 : -1; // +lean = leaning right (+z)

    const st = this.stand, ps = this.pitchS;
    const seat = g.seat, peg = g.footpeg;
    const acc = clamp(this.accelS / 7, -1, 1);
    // hips: on the seat (or above the pegs), weight back under power / wheelie, forward under braking
    const hip = _b.set(
      lerp(seat.x - 0.02, peg.x - 0.06, st) - 0.16 * ps - 0.05 * acc + 0.04 * (1 - st) * Math.min(1, al * 2),
      lerp(seat.y + 0.07, peg.y + 0.86, st) - 0.05 * Math.abs(ps) + (st > 0.05 ? this.absorb * 0.5 * st - 0.06 * this.airS * st : 0),
      -inside * 0.035 * Math.min(1, al * 2.5) * (1 - st),
    ).clone();
    // upper body: more upright than the bike in turns (weight on the outside peg)
    const counter = -this.leanS * lerp(0.35, 0.2, st);
    let tau = lerp(0.34, 0.6, st) - 0.42 * ps + 0.06 * Math.max(0, -acc) - 0.05 * Math.max(0, acc) + (st > 0.05 ? -this.absorb * 0.6 : 0);
    const gripL = this._grip(0, new THREE.Vector3()), gripR = this._grip(1, new THREE.Vector3());
    const reach = (this.L.upperArm + this.L.foreArm) * 0.96;
    const neck = new THREE.Vector3();
    const shoulderW = 0.19;
    for (let it = 0; it < 8; it++) {
      neck.set(hip.x + Math.sin(tau) * this.L.torso * Math.cos(counter), hip.y + Math.cos(tau) * this.L.torso * Math.cos(counter), hip.z + Math.sin(counter) * this.L.torso);
      const sh = _c.set(neck.x - 0.02, neck.y - 0.07, neck.z + shoulderW);
      const sh2 = _d.set(neck.x - 0.02, neck.y - 0.07, neck.z - shoulderW);
      if (sh.distanceTo(gripR) <= reach && sh2.distanceTo(gripL) <= reach) break;
      tau += 0.07;
    }
    // head: looks ahead and into the turn, levelled towards the horizon
    const look = {
      yaw: -this.leanS * 0.55,
      roll: -this.leanS * 0.45 - counter,
      pitch: -0.1 + 0.12 * st + (s.airborne ? 0.08 : 0),
    };
    // hand targets: grips
    const hands = [gripL, gripR];
    // foot targets
    const feet = [-1, 1].map((side) => {
      const f = new THREE.Vector3(peg.x - 0.04, peg.y + 0.085, (Math.abs(peg.z) + 0.015) * side);
      if (side === inside && this.legOut > 0.01) {
        // inside leg out: foot forward by the front wheel, hovering above the ground
        _a.set(seat.x + 0.62, 0.22, (Math.abs(peg.z) + 0.2) * side);
        f.lerp(_a, this.legOut);
      }
      if (side === inside && this.dab > 0.01) f.lerp(_a.set(seat.x + 0.2, 0.1, (Math.abs(peg.z) + 0.32) * side), this.dab * (1 - this.legOut * 0.5));
      if (side < 0 && this.footDown > 0.01) f.lerp(_a.set(seat.x + 0.1, 0.1, -0.44), this.footDown);
      return f;
    });
    this._pose({ hip, neck, tau, counter, hands, feet, look, stand: st, kneeOut: 0.3 - 0.14 * st, elbowOut: 0.9 + 0.5 * st, legOut: this.legOut, inside });
    this.group.position.set(0, 0, 0); this.group.quaternion.identity();
    this._eye.copy(this.head.position).add(_a.set(0.03, 0.02, 0));
  }

  /**
   * Place every mesh from a skeleton description (all in group-local space).
   * hip, neck: torso ends; hands[2], feet[2]: IK targets (left, right); look: head angles.
   */
  _pose(P) {
    const L = this.L;
    const tdir = _a.copy(P.neck).sub(P.hip).normalize().clone();
    // torso frame
    const side = new THREE.Vector3(0, 0, 1).addScaledVector(tdir, -tdir.z).normalize();
    const fwd = new THREE.Vector3().crossVectors(tdir, side);
    this.torsoG.position.copy(P.hip);
    this.torsoG.quaternion.setFromRotationMatrix(_m.makeBasis(fwd, tdir, side));
    this.torsoG.scale.setScalar(P.hip.distanceTo(P.neck) / L.torso);
    this.hips.position.copy(P.hip).addScaledVector(fwd, -0.02).addScaledVector(tdir, 0.01);
    this.hips.quaternion.copy(this.torsoG.quaternion);
    // neck + brace + head
    const neckTop = _b.copy(P.neck).addScaledVector(tdir, 0.02);
    this.neck.position.copy(neckTop).addScaledVector(tdir, 0.04);
    this.neck.quaternion.copy(this.torsoG.quaternion);
    this.brace.position.copy(P.neck).addScaledVector(tdir, -0.005).addScaledVector(fwd, 0.005);
    this.brace.quaternion.copy(this.torsoG.quaternion);
    const headC = new THREE.Vector3().copy(P.neck).addScaledVector(tdir, 0.17).addScaledVector(fwd, 0.035);
    // head orientation: mostly world-ish (keeps eyes forward), blended with the torso
    const hq = _q.setFromEuler(new THREE.Euler(P.look.roll, P.look.yaw, P.look.pitch, 'YXZ'));
    if (P.headFollow) hq.slerp(this.torsoG.quaternion, P.headFollow);
    this.head.position.copy(headC);
    this.head.quaternion.copy(hq);
    // shoulders
    const shoulder = (sd) => new THREE.Vector3().copy(P.neck).addScaledVector(tdir, -0.07).addScaledVector(side, 0.19 * sd).addScaledVector(fwd, -0.02);
    for (const arm of this.arms) {
      const sd = arm.side, i = sd < 0 ? 0 : 1;
      const sh = shoulder(sd);
      const pole = new THREE.Vector3(-0.4, 0.2, sd * P.elbowOut).applyQuaternion(this.torsoG.quaternion);
      const elbow = new THREE.Vector3(), end = new THREE.Vector3();
      ik(sh, P.hands[i], L.upperArm, L.foreArm, pole, elbow, end);
      segment(arm.upper, sh, elbow, L.upperArm - 0.1 + 0.112);
      segment(arm.fore, elbow, end, L.foreArm - 0.04);
      arm.elbow.position.copy(elbow).addScaledVector(_c.copy(elbow).sub(sh).normalize(), 0.01);
      arm.elbow.quaternion.copy(arm.upper.quaternion);
      arm.cuff.position.copy(end).lerp(elbow, 0.1);
      arm.cuff.quaternion.copy(arm.fore.quaternion);
      // glove: palm continues the forearm, fingers wrap forward (+x of the forearm frame ≈ bike forward)
      const fdir = _c.copy(end).sub(elbow).normalize();
      const wrap = _d.set(1, 0, 0).addScaledVector(fdir, -fdir.x);
      if (wrap.lengthSq() < 1e-4) wrap.set(0, 1, 0);
      wrap.normalize();
      const zz = _e.crossVectors(wrap, fdir).normalize();
      _m.makeBasis(wrap, fdir, zz);
      for (const m of [arm.hand, arm.fingers, arm.knuckle]) { m.position.copy(end).addScaledVector(fdir, -0.02); m.quaternion.setFromRotationMatrix(_m); }
    }
    // legs
    for (const leg of this.legs) {
      const sd = leg.side, i = sd < 0 ? 0 : 1;
      const hj = new THREE.Vector3().copy(P.hip).addScaledVector(side, 0.1 * sd).addScaledVector(tdir, -0.03);
      const ankle = P.feet[i];
      const out = P.legOut && sd === P.inside ? P.legOut : 0;
      const pole = new THREE.Vector3(1, 0.3 + out * 0.6, sd * (P.kneeOut + out * 0.4)).applyQuaternion(P.legFrame || _q2.identity());
      const knee = new THREE.Vector3(), end = new THREE.Vector3();
      ik(hj, ankle, L.thigh, L.shin, pole, knee, end);
      const lat = new THREE.Vector3(0, 0, sd);
      segment(leg.thigh, hj, knee, L.thigh - 0.12 + 0.176, lat);
      leg.stripe.position.copy(hj).lerp(knee, 0.5).addScaledVector(lat, 0.0);
      leg.stripe.quaternion.copy(leg.thigh.quaternion);
      leg.stripe.position.addScaledVector(_c.set(0, 0, 1).applyQuaternion(leg.thigh.quaternion), 0.084);
      // shin: pants above the boot, boot shaft over the lower 0.36 m
      const sdir = _c.copy(end).sub(knee).normalize().clone();
      const bootTop = new THREE.Vector3().copy(end).addScaledVector(sdir, -0.4);
      segment(leg.shinPants, knee, bootTop, L.shin * 0.3 + 0.15, lat);
      segment(leg.shaft, bootTop, end, 0.36, lat);
      leg.shaft.scale.y = 1;
      leg.shaft.position.copy(bootTop).lerp(end, 0.5).addScaledVector(sdir, 0.02);
      leg.shinPlate.position.copy(leg.shaft.position); leg.shinPlate.quaternion.copy(leg.shaft.quaternion);
      for (const b of leg.buckles) {
        b.position.copy(bootTop).lerp(end, b.userData.t).addScaledVector(_d.set(0, 0, 1).applyQuaternion(leg.shaft.quaternion), 0.078);
        b.quaternion.copy(leg.shaft.quaternion);
      }
      // knee brace: cup in front, frame + hinge on both sides, oriented between thigh & shin
      const tdirL = _d.copy(knee).sub(hj).normalize();
      const mid = _e.copy(tdirL).add(sdir).normalize();
      const fwdK = _a.copy(tdirL).sub(sdir).normalize(); // points out of the front of the knee
      const zK = new THREE.Vector3().crossVectors(fwdK, mid).normalize();
      _m.makeBasis(fwdK, mid, zK);
      leg.braceBars.position.copy(knee); leg.braceBars.quaternion.setFromRotationMatrix(_m);
      leg.hinge.position.copy(knee); leg.hinge.quaternion.copy(leg.braceBars.quaternion);
      leg.kneeCup.position.copy(knee).addScaledVector(fwdK, 0.055); leg.kneeCup.quaternion.copy(leg.braceBars.quaternion);
      // foot: flat-ish on the peg, toes forward (or pointing down the slope of the shin when thrown)
      const footQ = P.footQ ? P.footQ : _q2.setFromEuler(new THREE.Euler(0, sd * 0.06, P.footPitch || 0));
      for (const m of [leg.foot, leg.toe, leg.sole]) { m.position.copy(end).addScaledVector(sdir, 0.045).add(_d.set(-0.03, -0.0, 0)); m.quaternion.copy(footQ); }
    }
  }

  // ───────────────────────── crash: ragdoll-lite ─────────────────────────
  _groundY(x, z) {
    if (!this.world) {
      // find the World through the scene once (world.group.userData.world)
      let o = this.model.root; while (o.parent) o = o.parent;
      o.traverse((c) => { if (!this.world && c.userData?.world?.heightAt) this.world = c.userData.world; });
      if (!this.world) this.world = { heightAt: null };
    }
    if (this.world.heightAt) return this.world.heightAt(x, z);
    return this.tb ? this.tb.y0 : 0;
  }

  _startTumble(s) {
    const root = this.model.root;
    root.updateMatrixWorld(true);
    const rq = new THREE.Quaternion().setFromRotationMatrix(_m.extractRotation(root.matrixWorld));
    // body frame starts where the rider is (hip of the seated pose), oriented with the torso
    const hipLocal = this.torsoG.position.clone();
    const p = hipLocal.applyMatrix4(root.matrixWorld);
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(rq); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0); fwd.normalize();
    const v = this._rootVel.clone();
    const sp = v.length();
    // thrown forward & up, a bit sideways to the crash side
    const lat = new THREE.Vector3(0, 0, 1).applyQuaternion(rq); lat.y = 0; lat.normalize();
    const lean = s.lean || 0;
    v.multiplyScalar(0.85).addScaledVector(fwd, 0.6 + sp * 0.06).addScaledVector(lat, Math.sign(lean || 1) * (0.6 + sp * 0.05));
    v.y += 1.6 + Math.min(3, sp * 0.12);
    const q = rq.clone();
    // spin: forward somersault over the bars + a bit of roll
    const axis = new THREE.Vector3().crossVectors(UP, fwd).normalize(); // forward roll axis: rotating up → fwd
    const w = axis.multiplyScalar(-(2.5 + Math.min(7, sp * 0.45))).addScaledVector(fwd, (Math.random() - 0.5) * 3 + Math.sign(lean || 1) * 1.5);
    this.tb = { p, v, q, w, t: 0, rest: 0, up: 0, y0: root.position.y, yawUp: Math.atan2(-fwd.z, fwd.x), lie: 0 };
  }

  _tumble(dt) {
    const tb = this.tb, root = this.model.root;
    tb.t += dt;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    const R = 0.2; // body "radius" (hip above the ground when lying)
    for (let i = 0; i < sub; i++) {
      if (tb.up > 0) break;
      tb.v.y -= 9.81 * h;
      tb.p.addScaledVector(tb.v, h);
      const gy = this._groundY(tb.p.x, tb.p.z) + R;
      const onGround = tb.p.y <= gy + 0.02;
      if (tb.p.y < gy) {
        tb.p.y = gy;
        if (tb.v.y < 0) tb.v.y = -tb.v.y * 0.22;
        // sliding / rolling friction
        const f = Math.exp(-h * 3.6);
        tb.v.x *= f; tb.v.z *= f;
        tb.w.multiplyScalar(Math.exp(-h * 3.5));
      } else tb.w.multiplyScalar(Math.exp(-h * 0.25));
      // integrate orientation
      const wl = tb.w.length();
      if (wl > 1e-4) { _q.setFromAxisAngle(_a.copy(tb.w).multiplyScalar(1 / wl), wl * h); tb.q.premultiply(_q); }
      if (onGround) {
        // settle flat: torso axis → horizontal
        const ax = _a.set(0, 1, 0).applyQuaternion(tb.q);
        const hz = _b.set(ax.x, 0, ax.z);
        if (hz.lengthSq() < 1e-4) hz.set(1, 0, 0);
        hz.normalize();
        _q.setFromUnitVectors(ax, hz);
        _q2.identity().slerp(_q, clamp(h * 3, 0, 1));
        tb.q.premultiply(_q2);
      }
    }
    const spd = tb.v.length();
    const grounded = tb.p.y <= this._groundY(tb.p.x, tb.p.z) + R + 0.05;
    if (tb.up === 0) {
      tb.rest = grounded && spd < 0.5 ? tb.rest + dt : 0;
      tb.lie = clamp(tb.lie + dt * (grounded ? 1.5 : -1), 0, 1);
      if (tb.rest > 0.7) {
        tb.up = 1e-4;
        tb.qLie = tb.q.clone(); tb.pLie = tb.p.clone();
        // sit / stand up: the smallest rotation that brings the torso axis upright
        const ax = _a.set(0, 1, 0).applyQuaternion(tb.q);
        tb.qUp = new THREE.Quaternion().setFromUnitVectors(ax, UP).multiply(tb.q);
      }
    } else {
      tb.up = Math.min(1, tb.up + dt / 1.4);
      const e = tb.up * tb.up * (3 - 2 * tb.up);
      tb.q.copy(tb.qLie).slerp(tb.qUp, clamp(e * 1.3, 0, 1));
      const gy = this._groundY(tb.pLie.x, tb.pLie.z);
      tb.p.copy(tb.pLie); tb.p.y = lerp(tb.pLie.y, gy + 0.9, clamp((e - 0.25) / 0.75, 0, 1) ** 1.2);
    }
    // body pose in the body frame (hip at the origin, torso along +y)
    const air = 1 - tb.lie;
    const stand = tb.up > 0 ? clamp((tb.up - 0.35) / 0.65, 0, 1) : 0;
    const kneel = tb.up > 0 ? Math.sin(Math.PI * Math.min(1, tb.up * 1.2)) : 0;
    const flail = Math.sin(tb.t * 9) * air;
    const mix3 = (tuck, sprawl, standV) => {
      const v = new THREE.Vector3().copy(tuck).lerp(sprawl, tb.lie);
      if (stand > 0 || kneel > 0) v.lerp(standV, Math.max(stand, kneel * 0.6));
      return v;
    };
    const tau = lerp(lerp(0.55, 0.05, tb.lie), 0.08, stand);
    const hip = new THREE.Vector3(0, 0, 0);
    const neck = new THREE.Vector3(Math.sin(tau) * this.L.torso, Math.cos(tau) * this.L.torso, 0);
    const hands = [-1, 1].map((sd) => mix3(
      new THREE.Vector3(0.42, 0.25 + 0.1 * flail * sd, 0.3 * sd),
      new THREE.Vector3(0.12, 0.42, 0.62 * sd),
      new THREE.Vector3(0.1 + kneel * 0.25, -0.08, 0.3 * sd),
    ));
    const feet = [-1, 1].map((sd) => mix3(
      new THREE.Vector3(0.28, -0.38 + 0.08 * flail * sd, 0.16 * sd),
      new THREE.Vector3(-0.08, -0.82, 0.3 * sd),
      sd > 0 && kneel > 0.2 && stand < 0.9 ? new THREE.Vector3(0.35, -0.5, 0.15 * sd) : new THREE.Vector3(0.02, -0.84, 0.13 * sd),
    ));
    this._pose({ hip, neck, tau, counter: 0, hands, feet, look: { yaw: 0, roll: 0, pitch: lerp(0.3, 0.0, stand) }, headFollow: 1, stand: 0, kneeOut: 0.25, elbowOut: 0.8 });
    // body frame → bike-root local
    root.updateWorldMatrix(true, false);
    _m.compose(tb.p, tb.q, _a.set(1, 1, 1));
    _m2.copy(root.matrixWorld).invert().multiply(_m);
    _m2.decompose(this.group.position, this.group.quaternion, _a);
    this._eye.copy(this.head.position).applyMatrix4(_m2);
  }

  _endTumble() {
    this.tb = null;
    this.group.position.set(0, 0, 0); this.group.quaternion.identity();
    this.stand = 0; this.footDown = 1; this.absorb = 0; this.absorbV = 0; this.legOut = 0; this.dab = 0;
  }

  dispose() {
    this.group.removeFromParent();
    const mats = new Set();
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); mats.add(o.material); } });
    for (const m of mats) { m.map?.dispose(); m.dispose(); }
  }
}
