// Honda NX650 Dominator — shared build context: key dimensions (from SPECS), colour scheme,
// materials and small helpers used by every sub-builder in this folder.
//
// All coordinates follow ARCHITECTURE.md: metres, +X forward, +Y up, +Z rider's right,
// rear axle at x = 0, ground y = 0.
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, paint, plastic, powder } from '../../core/materials.js';

export const DEG = Math.PI / 180;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const _cache = new Map();
const memo = (k, f) => { if (!_cache.has(k)) _cache.set(k, f()); return _cache.get(k); };

// Reference hard points from tools/asset-pipeline/params/nx650/geometry.js.
// The 1,442 mm layout came from a later manual (research/nx650/FOLLOWUP.md).
// Its steering head coordinates use that same datum. Rebase both ends below.
export const NX_G = {
  wheelbase: 1.442, frontAxle: [1.442, 0.3477], rearAxle: [0, 0.3239], swingarmPivot: [0.51, 0.408],
  headTop: [0.98821, 1.04758], headBottom: [1.07648, 0.885], forkSpacing: 0.19,
  shockEyeUpper: [0.46835, 0.64204], shockEyeLower: [0.40886, 0.30785],
  countershaft: [0.61713, 0.40, -0.09], crankCenter: [0.80, 0.435], rodLength: 0.132,
  seat: [0.38, 0.87], grip: [0.84, 1.115, 0.43], headlight: [1.23, 1.06], tailLight: [-0.31, 0.91],
  exhaustOutlet: [-0.09, 0.744, 0.16], windscreenTop: [1.14, 1.22],
};

/** Key geometry of the NX650 (RD02) from the sourced hard points + the spec sheet. */
export function computeKeys(specs) {
  const ch = specs.chassis, en = specs.engine;
  const wb = ch.wheelbase_mm / 1000;
  const headShift = wb - NX_G.wheelbase;
  const tf = P.parseTireSize(specs.wheels.front_tire);
  const tr = P.parseTireSize(specs.wheels.rear_tire);
  const rF = tf.radius, rR = tr.radius;
  const rake = ch.rake_deg * DEG;
  const trail = ch.trail_mm / 1000;
  // perpendicular offset of the axle ahead of the steering axis that yields the published trail
  const offset = rF * Math.sin(rake) - trail * Math.cos(rake);
  const u = V(-Math.sin(rake), Math.cos(rake), 0); // steering axis, pointing up
  const n = V(Math.cos(rake), Math.sin(rake), 0); // perpendicular, pointing forward
  const frontAxle = V(wb, rF, 0);
  const A0 = frontAxle.clone().addScaledVector(n, -offset); // steering axis point at the axle "height"
  // steer node = bottom of the head tube (sourced point, projected onto the axis)
  const headBottom = V(NX_G.headBottom[0] + headShift, NX_G.headBottom[1], 0);
  const steerS = headBottom.clone().sub(A0).dot(u);
  const axisPt = (s) => A0.clone().addScaledVector(u, s);
  const clampOffset = 0.030; // fork-tube axis ahead of the steering axis (triple clamp offset)
  const tilt = (en.cylinder_tilt_deg ?? 15) * DEG;
  // crank: sourced 0.80 is an estimate (±30 mm); 0.78 keeps the 34:69 primary inside the clutch dome
  // that the 1991 photo shows centred at x ≈ 0.658 (r ≈ 85 mm)
  const crank = V(NX_G.crankCenter[0] - 0.02, NX_G.crankCenter[1], 0);
  const cylAxis = V(Math.sin(tilt), Math.cos(tilt), 0);
  const pivot = V(NX_G.swingarmPivot[0], NX_G.swingarmPivot[1], 0);
  // The Pro-Link linkage was solved (rising rate, assembled over the full 195 mm) relative to a pivot
  // at (0.545, 0.43); it is carried over rigidly to the sourced pivot. Shock eyes land within ±20 mm
  // of the sourced eyes and 342 mm apart (owner-measured RD02 shock: 345 mm eye to eye).
  const dP = pivot.clone().sub(V(0.545, 0.43, 0));
  const L = (x, y) => V(x, y, 0).add(dP);
  const K = {
    wb, tf, tr, rF, rR, rake, trail, offset, u, n, A0, steerS, axisPt, clampOffset,
    frontAxle, rearAxle: V(0, rR, 0),
    pivot,
    forkSpacing: NX_G.forkSpacing,
    forkLen: 0.86,
    frontTravel: specs.suspension.front.travel_mm / 1000,
    rearTravel: specs.suspension.rear.travel_mm / 1000,
    // engine (engine group sits at the crank centre, untransformed)
    crank, tilt, cylAxis,
    bore: en.bore_mm / 1000, stroke: en.stroke_mm / 1000, rod: NX_G.rodLength,
    // shafts in engine space: clutch (main) shaft centre = clutch-cover boss in the 1991 photo,
    // countershaft = sourced front-sprocket position
    mainshaft: V(-0.122, 0.012, 0),
    countershaft: V(NX_G.countershaft[0] - crank.x, NX_G.countershaft[1] - crank.y, 0),
    balancer: V(0.0752, -0.0494, 0), // 36T:36T, m 2.5 → 90 mm centres
    chainZ: NX_G.countershaft[2],
    frontTeeth: specs.transmission.final_drive.front,
    rearTeeth: specs.transmission.final_drive.rear,
    primaryTeeth: [34, 69], // SM 1-4
    // linkage (bike space, rest pose)
    shockTop: L(0.522, 0.648),
    rockerA: L(0.430, 0.355), // rocker (shock arm) pivot under the swingarm
    rockerS: L(0.460, 0.320), // shock lower eye on the rocker
    rockerL: L(0.440, 0.290), // pull-rod eye on the rocker
    linkF: L(0.580, 0.285),   // pull-rod (shock link) frame mount below the swingarm pivot
    // rider footpeg: on the cast aluminium step holder just behind the swingarm pivot (1991 photo)
    footpeg: V(0.475, 0.398, 0.165),
  };
  K.steerOrigin = axisPt(steerS);
  K.headTop = V(NX_G.headTop[0] + headShift, NX_G.headTop[1], 0);
  K.headBottom = headBottom;
  return K;
}

/** Colour scheme → materials. */
export function makeMaterials(specs, colorIndex = 0) {
  const cols = specs.colors || [];
  const c = cols[colorIndex] || cols[0];
  const key = `nx:${colorIndex}`;
  const dark = colorIndex === 2;
  const mat = memo(key, () => ({
    scheme: c, dark, colorIndex,
    tankPaint: paint(c.primary, { roughness: 0.28 }),
    body: plastic(c.primary, { gloss: true }),
    bodyMatte: plastic(dark ? '#161616' : '#e9e9e4', { roughness: 0.5 }),
    accent: paint(c.secondary, { roughness: 0.32 }),
    accentPlastic: plastic(c.secondary, { gloss: true }),
    frame: powder(c.frame, { roughness: 0.32 }),
    seat: new THREE.MeshStandardMaterial({ color: new THREE.Color(c.seat), roughness: 0.72, metalness: 0 }),
    gaiter: new THREE.MeshStandardMaterial({ color: new THREE.Color(dark ? '#141414' : c.secondary), roughness: 0.65, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: new THREE.Color(c.rims), metalness: 1, roughness: dark ? 0.25 : 0.3 }),
    swingarm: new THREE.MeshStandardMaterial({ color: 0xc3c6ca, metalness: 0.9, roughness: 0.34 }),
    // RD02 engine: bronze-brown painted covers on a near-black crankcase (1988 left photo, 1990 / 1991 studio
    // photos); the RD08 covers are silver-grey
    engine: new THREE.MeshStandardMaterial({ color: dark ? 0x93938f : 0x75614a, metalness: 0.6, roughness: 0.5 }),
    crankcase: new THREE.MeshStandardMaterial({ color: 0x2c2b2a, metalness: 0.55, roughness: 0.58 }),
    engineInner: new THREE.MeshStandardMaterial({ color: 0x8a8780, metalness: 0.7, roughness: 0.52 }),
    engineDark: new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.7, roughness: 0.5 }),
    fins: new THREE.MeshStandardMaterial({ color: 0xc4c6c8, metalness: 0.85, roughness: 0.42 }),
    silencer: new THREE.MeshStandardMaterial({ color: 0x18191a, metalness: 0.55, roughness: 0.55 }),
    silencerCap: new THREE.MeshStandardMaterial({ color: dark ? 0xc9a24a : 0xb77d55, metalness: 1, roughness: 0.3 }),
    // RD02 header shield: heat-blued / bronze-tinted pressed steel (reads olive-bronze in reference
    // photo 1, black on the 1990 studio shot); the RD08 has a brushed-alloy one
    heatShield: new THREE.MeshStandardMaterial({ color: dark ? 0xb9bab8 : 0x6c6250, metalness: dark ? 0.8 : 0.6, roughness: dark ? 0.38 : 0.56 }),
    headerPipe: new THREE.MeshStandardMaterial({ color: 0x1d1e20, metalness: 0.45, roughness: 0.62 }),
    // screen tint: blue (photo 1), teal (photo 2 white/teal scheme), smoked grey (RD08)
    smoked: new THREE.MeshPhysicalMaterial({ color: dark ? 0x30343a : colorIndex === 1 ? 0x2f93ad : 0x2d4fb8, metalness: 0, roughness: 0.05, transmission: 0.45, transparent: true, opacity: 0.82, thickness: 0.003 }),
    lampReflector: new THREE.MeshStandardMaterial({ color: 0x6d7276, metalness: 0.9, roughness: 0.42 }),
    // opaque stand-ins for the lamp glass and amber lenses: they read right without a transmission pass
    lampGlass: new THREE.MeshStandardMaterial({ color: 0x7d878c, metalness: 0.55, roughness: 0.16 }),
    amberLens: new THREE.MeshStandardMaterial({ color: 0xe06a08, metalness: 0, roughness: 0.25, emissive: 0x2a1000 }),
    tailLens: new THREE.MeshStandardMaterial({ color: 0xb4100f, metalness: 0, roughness: 0.22, emissive: 0x2a0000 }),
    discCover: plastic('#cfcfc6', { roughness: 0.45 }),
    rack: M.blackCastAlu,
    rubberBlack: M.rubber,
    skid: M.aluminum,
  }));
  return mat;
}

/**
 * Build the helper context passed to every sub-builder.
 * add(id, name, group, object, opts) registers a part; opts: { parent, ex:[x,y,z], d: delay, desc, mat, kg, spec }
 */
export function makeCtx(b, specs, colorIndex) {
  const K = computeKeys(specs);
  const mat = makeMaterials(specs, colorIndex);
  const add = (id, name, group, object, o = {}) => b.addPart({
    id, name, group, object, parent: o.parent, explode: o.ex || [0, 0, 0], explodeDelay: o.d ?? 0,
    info: { desc: o.desc, material: o.mat, massKg: o.kg, spec: o.spec },
  });
  /** Re-express an object built in bike-root space in `node`'s local space (node must be in the root tree). */
  const localize = (obj, node) => {
    b.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert().multiply(node.matrixWorld).invert();
    obj.updateMatrix();
    obj.applyMatrix4(inv);
    return obj;
  };
  /** bike-root point → node local point */
  const toLocal = (v, node) => {
    b.root.updateMatrixWorld(true);
    const m = new THREE.Matrix4().copy(b.root.matrixWorld).invert().multiply(node.matrixWorld).invert();
    return v.clone().applyMatrix4(m);
  };
  /** node local point → bike-root point */
  const toRoot = (v, node) => {
    b.root.updateMatrixWorld(true);
    const m = new THREE.Matrix4().copy(b.root.matrixWorld).invert().multiply(node.matrixWorld);
    return v.clone().applyMatrix4(m);
  };
  /** detach a named child from a primitive group, keeping its transform relative to the group */
  const take = (group, name) => {
    const o = group.getObjectByName(name);
    if (!o) return null;
    o.parent.remove(o);
    return o;
  };
  /** wrap meshes in a group (so a part can have a position of its own) */
  const wrap = (name, ...objs) => { const g = new THREE.Group(); g.name = name; for (const o of objs) if (o) g.add(o); return g; };
  return { b, specs, K, mat, add, localize, toLocal, toRoot, take, wrap, P, M, THREE };
}

// ── small geometry helpers (local, the library keeps these private) ──
/** solid / hollow cylinder along Y (or 'z'/'x') as a Mesh */
export function cyl(r, len, { rIn = 0, axis = 'y', material = M.steel, seg = 24, name = 'cyl', center = true } = {}) {
  const y0 = center ? -len / 2 : 0, y1 = center ? len / 2 : len;
  const prof = rIn > 0
    ? [[rIn, y0], [r, y0], [r, y1], [rIn, y1], [rIn, y0]]
    : [[0, y0], [r, y0], [r, y1], [0, y1]];
  return P.lathe(prof, { axis, material, segments: seg, closed: rIn > 0, name });
}

/** closed loop path around two circles (belt / chain loop) in XY at z, n points per arc */
export function beltLoop(c1, r1, c2, r2, z = 0, n = 24) {
  const d = Math.hypot(c2.x - c1.x, c2.y - c1.y);
  const base = Math.atan2(c2.y - c1.y, c2.x - c1.x);
  const phi = Math.acos(THREE.MathUtils.clamp((r1 - r2) / d, -1, 1));
  const pts = [];
  // arc around c1 from base+phi to base+2π-phi (the far side), then around c2 from base-phi to base+phi
  for (let i = 0; i <= n; i++) { const a = base + phi + ((2 * Math.PI - 2 * phi) * i) / n; pts.push(V(c1.x + r1 * Math.cos(a), c1.y + r1 * Math.sin(a), z)); }
  for (let i = 0; i <= n; i++) { const a = base - phi + (2 * phi * i) / n; pts.push(V(c2.x + r2 * Math.cos(a), c2.y + r2 * Math.sin(a), z)); }
  return pts;
}
