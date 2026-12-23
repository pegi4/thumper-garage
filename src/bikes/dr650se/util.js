// DR650SE build helpers: part registration shorthand, world→node attachment, curved body panels,
// colour-scheme material set.
import * as THREE from 'three';
import { GeoBuilder } from '../../core/primitives.js';
import { M, paint, plastic, powder } from '../../core/materials.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const DEG = Math.PI / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const toV = (p) => (p && p.isVector3 ? p.clone() : V(p[0], p[1], p[2] ?? 0));

/** Group helper. */
export function G(name, ...children) {
  const g = new THREE.Group();
  g.name = name || '';
  for (const c of children) if (c) g.add(c);
  return g;
}

/** Set position/rotation (radians) of an object and return it. */
export function at(obj, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  obj.position.set(x, y, z);
  obj.rotation.set(rx, ry, rz);
  return obj;
}

/**
 * Re-parent an object that was positioned in bike-root (world) coordinates under `parent`
 * keeping its world transform (the model root is identity at build time).
 */
export function worldTo(obj, parent) {
  parent.updateWorldMatrix(true, false);
  obj.updateMatrix();
  const inv = parent.matrixWorld.clone().invert();
  obj.matrix.premultiply(inv);
  obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
  return obj;
}

/** Convert a world point into a node's local space. */
export function localOf(node, p) {
  node.updateWorldMatrix(true, false);
  return node.worldToLocal(toV(p));
}
export function worldOf(node, p) {
  node.updateWorldMatrix(true, false);
  return node.localToWorld(toV(p));
}

/**
 * Part registration shorthand bound to a model.
 * part(id, name, group, object, { parent, ex:[x,y,z], d, desc, mat, kg, spec })
 */
export function makePart(b) {
  return (id, name, group, object, o = {}) => {
    b.addPart({
      id, name, group, object,
      parent: o.parent,
      explode: o.ex || [0, 0, 0],
      explodeDelay: o.d ?? 0,
      info: { desc: o.desc, material: o.mat, massKg: o.kg, spec: o.spec },
    });
    return object;
  };
}

function resample2(pts, n) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], 0)), false, 'centripetal');
  return c.getSpacedPoints(n - 1);
}

/**
 * Curved body panel (side cover, tank shroud, cowl) between a TOP and a BOTTOM boundary curve.
 * Both curves are lists of [x, y] points running the same way (e.g. rear → front); they are resampled
 * to `nu` columns and every column is filled with `nv` rows. Outer surface z = zFn(x, y) (facing +Z),
 * inner surface `thickness` inward. Crisp edges. Right-side panel → mirrorZ for the left.
 * @returns {THREE.BufferGeometry}
 */
export function panelGeometry(top, bottom, zFn, { thickness = 0.003, nu = 36, nv = 14, edgeRound = 0.0 } = {}) {
  const T = resample2(top, nu), B = resample2(bottom, nu);
  const rows = [];
  const p = V();
  for (let i = 0; i < nu; i++) {
    const outer = [], inner = [];
    for (let j = 0; j < nv; j++) {
      const t = j / (nv - 1);
      p.lerpVectors(B[i], T[i], t);
      const z = zFn(p.x, p.y, t, i / (nu - 1));
      // optional rolled edge: pull the outer skin inward near the top & bottom boundaries
      const roll = edgeRound > 0 ? edgeRound * (Math.pow(Math.max(0, 1 - t / 0.08), 2) + Math.pow(Math.max(0, 1 - (1 - t) / 0.08), 2)) : 0;
      outer.push(V(p.x, p.y, z - roll));
      inner.push(V(p.x, p.y, z - thickness));
    }
    const ring = [...outer, outer[nv - 1].clone(), ...inner.reverse(), inner[nv - 1].clone()];
    // ring: outer bottom→top, dup, inner top→bottom, dup
    rows.push(ring);
  }
  const gb = new GeoBuilder().grid(rows, { closedV: true });
  const capOf = (ring) => ring.map((q) => new THREE.Vector2(q.y, q.z));
  gb.cap(rows[0], capOf(rows[0]), V(-1, 0, 0));
  gb.cap(rows[nu - 1], capOf(rows[nu - 1]), V(1, 0, 0));
  const g = gb.build();
  return g;
}

/** Mesh helper. */
export function mesh(geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** Material set for a colour scheme. */
export function materialSet(scheme = {}) {
  const c = {
    primary: scheme.primary ?? '#141414', secondary: scheme.secondary ?? '#5b5f63', accent: scheme.accent ?? '#8d9196',
    frame: scheme.frame ?? '#1a1a1a', rims: scheme.rims ?? '#c4c7ca', seat: scheme.seat ?? '#121212',
  };
  const hsl = new THREE.Color(c.primary).getHSL({}), lum = hsl.l;
  const yellowish = hsl.h > 0.1 && hsl.h < 0.2 && hsl.s > 0.6 && lum > 0.3;
  return {
    c,
    darkBody: lum < 0.2,
    tank: paint(c.primary, { roughness: 0.28 }),
    // the black of the CGI is a mirror-gloss paint on every painted panel
    bodyGloss: paint(c.primary, { roughness: 0.14 }),
    bodySatin: plastic(c.primary, { roughness: 0.5 }),
    blackPlastic: plastic('#121212', { roughness: 0.5 }),
    satinBlack: plastic('#161616', { roughness: 0.62 }),
    // light schemes (white / yellow) carry body-colour fenders; dark schemes have black fenders
    fenderBlack: lum > 0.3 ? paint(c.primary, { roughness: 0.14 }) : paint('#0f0f0f', { roughness: 0.14 }),
    // 2027 Champion Yellow (CGI): yellow tank/shrouds/front fender/cowl, but black side covers & rear fender
    sideCover: yellowish ? plastic('#151515', { roughness: 0.34 }) : plastic(c.primary, { roughness: 0.34 }),
    rearFender: yellowish || lum <= 0.3 ? paint('#0f0f0f', { roughness: 0.14 }) : paint(c.primary, { roughness: 0.14 }),
    frame: powder(c.frame, { roughness: 0.32 }),
    frameSatin: powder('#1c1c1e', { roughness: 0.5 }),
    seat: new THREE.MeshStandardMaterial({ color: new THREE.Color(c.seat), roughness: 0.78, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: new THREE.Color(c.rims), metalness: 1, roughness: 0.28 }),
    // cases and covers are painted a mid grey (CGI samples #6d7173…#83878a), the barrel and head are lighter bare castings
    engineSilver: new THREE.MeshStandardMaterial({ color: 0x84888b, metalness: 0.6, roughness: 0.5 }),
    engineCover: new THREE.MeshStandardMaterial({ color: 0x7b7f82, metalness: 0.6, roughness: 0.4 }),
    engineFace: new THREE.MeshStandardMaterial({ color: 0x66696c, metalness: 0.55, roughness: 0.46 }),
    engineFin: new THREE.MeshStandardMaterial({ color: 0xa3a6a9, metalness: 0.75, roughness: 0.46 }),
    finEdge: new THREE.MeshStandardMaterial({ color: 0x9fa3a7, metalness: 0.85, roughness: 0.5 }),
    // fork: pale champagne-gold tube (CGI sample ≈ #8a7d62) between a silver clamp ring and a silver cast foot
    goldLeg: new THREE.MeshStandardMaterial({ color: 0xa8966c, metalness: 0.9, roughness: 0.36 }),
    forkCast: new THREE.MeshStandardMaterial({ color: 0xa6a9ac, metalness: 0.8, roughness: 0.42 }),
    disc: new THREE.MeshStandardMaterial({ color: 0xcdd0d3, metalness: 1, roughness: 0.3 }),
    lensOrange: new THREE.MeshPhysicalMaterial({ color: 0xf0520a, metalness: 0, roughness: 0.14, clearcoat: 1, emissive: 0x2c0a00 }),
    bronzePipe: new THREE.MeshStandardMaterial({ color: 0xa88450, metalness: 1, roughness: 0.27 }),
    silencer: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.22 }),
    swingarm: new THREE.MeshStandardMaterial({ color: 0xbcbcb8, metalness: 0.8, roughness: 0.42 }),
    smoked: new THREE.MeshPhysicalMaterial({ color: 0x1c1f22, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.72, clearcoat: 1 }),
    reflectorRed: new THREE.MeshStandardMaterial({ color: 0xb01010, metalness: 0.2, roughness: 0.25, emissive: 0x200000 }),
    reflectorAmber: new THREE.MeshStandardMaterial({ color: 0xe07a10, metalness: 0.2, roughness: 0.25, emissive: 0x201000 }),
    M,
  };
}

/**
 * Tail rise (m) at station x: the real DR650's subframe, seat rear, rack and taillight climb noticeably
 * towards the back (measured against the side-view reference photo). 0 ahead of x≈0.42 m.
 */
export function tailLift(x) {
  const k = clamp((0.42 - x) / 0.42, 0, 1);
  return 0.054 * k * k * (3 - 2 * k) + 0.024 * clamp(-x / 0.35, 0, 1);
}
/** Apply tailLift to an [x, y, z?] point list. */
export const liftPts = (arr) => arr.map((p) => { const q = [...p]; q[1] += tailLift(q[0]); return q; });
