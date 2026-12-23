// DR650SE — OEM trail tyres (Bridgestone Trail Wing TW41 front 90/90-21, TW42 rear 120/90-17).
// The generic primitive knobby reads as an MX tyre; the real fitment is a low, dense block pattern on a tall
// rounded carcass with a rim-guard bead and moulded sidewall lettering. Same API/dimensions as primitives.tire().
import * as THREE from 'three';
import { GeoBuilder, latheGeometry, roundedRectPoints, instanceMerge, parseTireSize } from '../../core/primitives.js';
import { mesh } from './util.js';
import { M, decal } from '../../core/materials.js';

const TAU = Math.PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// block = [phi (−π/2…π/2 across the crown), width (× section W), length (m), yaw°]
const PATTERN = {
  // TW41: staggered centre blocks + angled intermediates, short shoulder blocks; ~10 mm grooves
  front: { kH: 0.0072, pitch: 0.038, rows: [
    [[0, 0.21, 0.027, 0], [-0.78, 0.21, 0.028, 14], [0.78, 0.21, 0.028, -14]],
    [[-0.38, 0.2, 0.026, -10], [0.38, 0.2, 0.026, 10], [-1.18, 0.16, 0.026, 0], [1.18, 0.16, 0.026, 0]],
  ] },
  // TW42: wide paired centre blocks, big wrap-round shoulder blocks
  rear: { kH: 0.0082, pitch: 0.043, rows: [
    [[-0.2, 0.24, 0.033, 6], [0.2, 0.24, 0.033, -6], [-0.95, 0.25, 0.034, 0], [0.95, 0.25, 0.034, 0]],
    [[0, 0.23, 0.031, 0], [-0.6, 0.21, 0.032, -12], [0.6, 0.21, 0.032, 12], [-1.25, 0.17, 0.03, 0], [1.25, 0.17, 0.03, 0]],
  ] },
};
// Aftermarket treads offered by the configurator (knobPattern of the tyre option). Block heights / pitches are
// read off maker photos: MX-biased knobbies ≈ 12–15 mm tall on a ≈ 50 mm pitch with wide voids, 50/50
// dual-sport ≈ 10–11 mm, 80/20 trail ≈ 7–8 mm with closed voids.
const PATTERNS = {
  oem: PATTERN,
  mx: { // Pirelli MT 21 Rallycross: tall square knobs, open voids
    front: { kH: 0.0125, pitch: 0.05, rows: [
      [[0, 0.17, 0.022, 0], [-0.82, 0.17, 0.023, 12], [0.82, 0.17, 0.023, -12]],
      [[-0.42, 0.16, 0.022, -6], [0.42, 0.16, 0.022, 6], [-1.2, 0.14, 0.022, 0], [1.2, 0.14, 0.022, 0]],
    ] },
    rear: { kH: 0.0145, pitch: 0.056, rows: [
      [[-0.2, 0.17, 0.026, 0], [0.2, 0.17, 0.026, 0], [-0.98, 0.17, 0.027, 0], [0.98, 0.17, 0.027, 0]],
      [[0, 0.19, 0.025, 0], [-0.6, 0.16, 0.026, -8], [0.6, 0.16, 0.026, 8], [-1.26, 0.14, 0.025, 0], [1.26, 0.14, 0.025, 0]],
    ] },
  },
  dualsport: { // Dunlop D606: big blocky knobs, medium voids
    front: { kH: 0.0105, pitch: 0.045, rows: [
      [[0, 0.22, 0.026, 0], [-0.8, 0.2, 0.027, 10], [0.8, 0.2, 0.027, -10]],
      [[-0.4, 0.2, 0.025, -6], [0.4, 0.2, 0.025, 6], [-1.2, 0.16, 0.025, 0], [1.2, 0.16, 0.025, 0]],
    ] },
    rear: { kH: 0.012, pitch: 0.05, rows: [
      [[-0.22, 0.22, 0.031, 4], [0.22, 0.22, 0.031, -4], [-0.97, 0.21, 0.031, 0], [0.97, 0.21, 0.031, 0]],
      [[0, 0.22, 0.03, 0], [-0.6, 0.19, 0.03, -8], [0.6, 0.19, 0.03, 8], [-1.26, 0.15, 0.028, 0], [1.26, 0.15, 0.028, 0]],
    ] },
  },
  trail: { // Dunlop D605 / Shinko 244: dense low blocks, closed voids (close to the OEM Trail Wing)
    front: { kH: 0.0078, pitch: 0.037, rows: [
      [[0, 0.24, 0.025, 0], [-0.72, 0.22, 0.026, 18], [0.72, 0.22, 0.026, -18]],
      [[-0.36, 0.22, 0.024, -12], [0.36, 0.22, 0.024, 12], [-1.16, 0.17, 0.025, 0], [1.16, 0.17, 0.025, 0]],
    ] },
    rear: { kH: 0.0088, pitch: 0.041, rows: [
      [[-0.24, 0.26, 0.031, 10], [0.24, 0.26, 0.031, -10], [-0.95, 0.26, 0.032, 0], [0.95, 0.26, 0.032, 0]],
      [[0, 0.24, 0.03, 0], [-0.62, 0.22, 0.03, -14], [0.62, 0.22, 0.03, 14], [-1.24, 0.17, 0.029, 0], [1.24, 0.17, 0.029, 0]],
    ] },
  },
};

function blockGeometry(l, w, h, sink) {
  const base = roundedRectPoints(l, w, Math.min(l, w) * 0.12, 2);
  const ring = (y, s) => base.map((p) => V3(p.x * s, y, p.y * s));
  const rows = [ring(-sink, 1.04), ring(h * 0.9, 1.0), ring(h * 0.9, 1.0), ring(h, 0.95)];
  const gb = new GeoBuilder().grid(rows, { closedV: true });
  gb.cap(rows[3], base.map((p) => new THREE.Vector2(p.x * 0.95, -p.y * 0.95)), V3(0, 1, 0));
  return gb.build();
}

// sx: canvas x-scale so the letters keep their true aspect on the (very long, thin) sidewall band.
// legend: { brand, model, load } — moulded sidewall text (defaults: OEM Bridgestone Trail Wing TW41 / TW42).
function letteringMaterial(front, size, sx, legend = null) {
  const brand = (legend?.brand || 'BRIDGESTONE').toUpperCase();
  const model = (legend?.model || `TRAIL WING ${front ? 'TW41' : 'TW42'}`).toUpperCase();
  const load = legend?.load || (front ? '54P' : '63P');
  const m = decal((c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(46,46,46,0.95)';
    c.textBaseline = 'middle';
    c.setTransform(sx, 0, 0, 1, 0, 0);
    const L = w / sx;
    for (const off of [0, L / 2]) { // the band wraps 360°: print the legend twice per side
      c.font = `bold ${h * 0.72}px Arial, Helvetica, sans-serif`;
      c.fillText(brand, off + L * 0.02, h * 0.52);
      c.font = `italic bold ${h * 0.6}px Arial, Helvetica, sans-serif`;
      c.fillText(model, off + L * 0.19, h * 0.52);
      c.font = `${h * 0.36}px Arial, Helvetica, sans-serif`;
      c.fillText(`${size}  ${load}  TUBE TYPE`, off + L * 0.34, h * 0.55);
    }
  }, { width: 2048, height: 64, key: `dr650-tyre-${brand}-${model}-${size}-${load}` });
  m.side = THREE.DoubleSide; m.roughness = 0.7;
  return m;
}

/**
 * @param {{size:string, rimWidth?:number, front?:boolean, material?:THREE.Material, segments?:number,
 *   pattern?:'oem'|'mx'|'dualsport'|'trail', legend?:{brand?:string, model?:string, load?:string}}} o
 *   pattern: tread (default the OEM Trail Wing TW41/TW42); legend: sidewall text (configurator tyre swaps).
 * @returns {THREE.Group} name 'tire'; userData { size, radius, beadRadius, width }
 */
export function trailTyre(o) {
  const { size, front = false, material = M.tire, segments = 96 } = o;
  const S = parseTireSize(size);
  const W = S.width, H = S.height, Rb = S.rimDia / 2, Ro = S.radius;
  const Wb = o.rimWidth ?? W * 0.55;
  const PS = PATTERNS[o.pattern] || PATTERN;
  const P = front ? PS.front : PS.rear;
  const kH = P.kH;
  const Rc = Ro - kH;
  const Rm = Rb + 0.52 * (Rc - Rb);
  const ar = Rc - Rm;
  const Wc = W * 0.96;
  const upper = (ph) => [Rm + ar * Math.pow(Math.max(0, Math.cos(ph)), 0.92), (Wc / 2) * Math.sin(ph)];
  // lower sidewall from the bead to the widest point, with a rim-guard bead ~12 mm above the rim flange
  const lowerZ = (t) => Wb / 2 + ((Wc - Wb) / 2) * Math.sin((t * Math.PI) / 2); // t: 0 bead → 1 equator
  const lowerR = (t) => Rb + (Rm - Rb) * t;
  const guard = (t) => 0.0022 * Math.exp(-(((t - 0.2) / 0.07) ** 2));
  const prof = [];
  const nl = 12, nu = 26;
  for (let i = 0; i < nl; i++) { const t = i / nl; prof.push([lowerR(t), -(lowerZ(t) + guard(t))]); }
  for (let i = 0; i <= nu; i++) prof.push(upper(-Math.PI / 2 + (i / nu) * Math.PI));
  for (let i = nl - 1; i >= 0; i--) { const t = i / nl; prof.push([lowerR(t), lowerZ(t) + guard(t)]); }
  prof.push([Rb - 0.003, Wb / 2 - 0.002], [Rb - 0.003, -Wb / 2 + 0.002]);
  const gb = new GeoBuilder();
  gb.add(latheGeometry(prof, { segments, closed: true, creaseAngle: 70, axis: 'z' }));
  // tread blocks
  const circ = TAU * Ro;
  let rows = Math.round(circ / P.pitch); rows += rows % 2;
  const blocks = new Map();
  const e = 1e-3;
  for (let k = 0; k < rows; k++) {
    const th = (k / rows) * TAU, ct = Math.cos(th), st = Math.sin(th);
    const er = V3(ct, st, 0), et = V3(-st, ct, 0);
    for (const [ph, wf, l, yaw] of P.rows[k % 2]) {
      const key = `${wf}:${l}`;
      if (!blocks.has(key)) blocks.set(key, { geo: blockGeometry(l, wf * W, kH, 0.003), mats: [] });
      const [r, y] = upper(ph), [r1, y1] = upper(ph + e), [r0, y0] = upper(ph - e);
      let nr = y1 - y0, ny = -(r1 - r0); const ln = Math.hypot(nr, ny); nr /= ln; ny /= ln;
      const Y = er.clone().multiplyScalar(nr).add(V3(0, 0, ny)).normalize();
      const X = et.clone(); if (yaw) X.applyAxisAngle(Y, (yaw * Math.PI) / 180);
      const Z = V3().crossVectors(X, Y);
      const m = new THREE.Matrix4().makeBasis(X, Y, Z); m.setPosition(er.clone().multiplyScalar(r).add(V3(0, 0, y)));
      blocks.get(key).mats.push(m);
    }
  }
  for (const { geo, mats } of blocks.values()) gb.add(instanceMerge(geo, mats));
  const g = new THREE.Group(); g.name = 'tire';
  const body = mesh(gb.build(), material, 'tyre');
  g.add(body);
  // moulded sidewall lettering: a conformal band on both sidewalls (t 0.30…0.84 of the lower wall)
  const t0 = 0.3, t1 = 0.84, nU = 128, nV = 4;
  const bandH = (t1 - t0) * (Rm - Rb), circL = TAU * lowerR((t0 + t1) / 2);
  const lm = letteringMaterial(front, size.split(' ')[0], (bandH / 64) / (circL / 2048), o.legend);
  for (const s of [-1, 1]) {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nV; j++) {
      const t = t0 + ((t1 - t0) * j) / nV, r = lowerR(t), z = s * (lowerZ(t) + 0.0006);
      for (let i = 0; i <= nU; i++) {
        const a = (i / nU) * TAU * -s;
        pos.push(r * Math.cos(a), r * Math.sin(a), z);
        uv.push(i / nU, j / nV);
      }
    }
    for (let j = 0; j < nV; j++) for (let i = 0; i < nU; i++) {
      const a = j * (nU + 1) + i, b = a + 1, c = a + nU + 1, d = c + 1;
      idx.push(a, b, d, a, d, c); // u runs with −s, so one winding faces outward on both walls
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const lt = new THREE.Mesh(geo, lm); lt.name = 'sidewallLettering';
    g.add(lt);
  }
  g.userData = { size: S, radius: Ro, beadRadius: Rb, width: W };
  return g;
}
