// Parametric accessory generators (aftermarket / optional OEM parts). Each returns a THREE.Group in the frame
// documented per function; src/config/slots.js places them using the slot / part geometry of the loaded bike.
import * as THREE from 'three';
import { GeoBuilder, bentTube, skidPlate as skidPlatePrim, tube } from '../primitives.js';
import { aluMat, bracketMat, plasticMat } from './materials.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };

/**
 * Handguard for one side, built in a BAR frame: origin = outer end of the grip, +Z = along the bar outward
 * (towards the bar end), +X = forward, +Y = up.
 * @param {{style?:'wrap'|'open', span?:number, color?:number}} o
 *   wrap: aluminium backbone bar-end → around the lever → inboard bar clamp, with a plastic deflector;
 *   open: plastic deflector only, clamped inboard of the lever.
 */
export function handguard(o = {}) {
  const style = o.style || 'wrap', span = o.span ?? 0.17;
  const g = new THREE.Group(); g.name = `handguard_${style}`;
  // what the levers on this bar ask for (see guardFit): tube distance in front of the bar, how far the end mount stands
  // out past the grip, and the height at which the inboard leg passes the lever and its perch
  const fwd = o.fwd ?? 0.087, out = o.out ?? 0.012, legY = o.legY ?? 0.02, cw = o.clampWidth ?? 0.018;
  g.userData.guard = { style, span, color: o.color };
  const h = 0.1, leg = Math.sign(legY) || 1;
  const clamp = new THREE.CylinderGeometry(0.0185, 0.0185, cw, 20).rotateX(Math.PI / 2); clamp.translate(0, 0, -span);
  if (style === 'wrap') {
    const pts = [V3(0, 0, 0.002), V3(0, 0, out + 0.006), V3(fwd, 0.012, out + 0.006), V3(fwd + 0.006, 0.018, -span * 0.55), V3(fwd - 0.006, legY + leg * 0.004, -span), V3(0, legY, -span), V3(0, leg * 0.014, -span)];
    g.add(bentTube(pts, 0.0065, { bendRadius: 0.016, material: aluMat(), name: 'backbone' }));
    g.add(mesh(clamp, bracketMat(), 'barClamp'));
    const endcap = new THREE.CylinderGeometry(0.0125, 0.0125, out + 0.004, 18).rotateX(Math.PI / 2); endcap.translate(0, 0, (out + 0.004) / 2 - 0.002);
    g.add(mesh(endcap, aluMat(), 'barEndMount'));
  } else {
    g.add(mesh(clamp, plasticMat(0x151515), 'clamp'));
    g.add(bentTube([V3(0, leg * 0.014, -span), V3(0, legY, -span), V3(fwd - 0.006, legY, -span), V3(fwd + 0.006, 0.014, -span * 0.6)], 0.005, { bendRadius: 0.012, material: bracketMat(), name: 'arm' }));
  }
  // deflector: C-shaped curved shell in front of the lever, taller at the outer end, carried by the tube behind it
  const rows = [];
  const nu = 10, nv = 12;
  for (let i = 0; i <= nu; i++) {
    const s = i / nu; // 0 = outer end, 1 = inboard
    const z = out + 0.012 - s * (span + out);
    const hh = h * (1 - 0.35 * s) * (0.7 + 0.3 * Math.sqrt(Math.min(1, s * 4))) * (style === 'open' ? 0.9 : 1);
    const row = [];
    for (let j = 0; j <= nv; j++) {
      const t = j / nv, a = -Math.PI / 2 + t * Math.PI; // bottom → front → top
      row.push(V3(fwd - 0.009 + Math.cos(a) * (0.034 - 0.006 * s), Math.sin(a) * hh / 2 + 0.012, z));
    }
    rows.push(row);
  }
  const geo = new GeoBuilder().grid(rows, { closedV: false }).build();
  const mat = plasticMat(o.color ?? 0x161616);
  const dm = mat.side === THREE.DoubleSide ? mat : (() => { const m = mat.clone(); m.side = THREE.DoubleSide; return m; })();
  g.add(mesh(geo, dm, 'deflector'));
  return g;
}

/**
 * Room a hand guard needs on this bar. All points are in the guard frame (origin at the bar end, +Z outward along the
 * bar, +X forward, +Y up).
 * @param {THREE.Vector3[]} levers  points of the lever  @param {THREE.Vector3[]} rest  points of everything clamped to the bar
 */
export function guardFit(levers, rest, span = 0.17) {
  let x = 0.067, tip = 0;
  for (const p of levers) if (p.z > -0.16) { x = Math.max(x, p.x); tip = Math.max(tip, p.z); }
  const all = levers.concat(rest), fwd = Math.min(0.115, x + 0.013), out = Math.min(0.045, tip + 0.009);
  // the clamp goes in the first free stretch of bar inboard of the grip
  const free = (c, w) => !all.some((p) => Math.abs(p.z + c) < w / 2 && Math.hypot(p.x, p.y) < 0.0215);
  let at = null, clampWidth = 0.018;
  for (const w of [0.018, 0.013]) { for (let c = 0.125; c <= 0.27 && at == null; c += 0.003) if (free(c, w)) { at = c; clampWidth = w - 0.001; } if (at != null) break; }
  if (at == null) { at = span; clampWidth = 0.012; }
  // the leg passes over or under whatever sits in front of the bar there, whichever is the shorter way
  let lo = 0, hi = 0; for (const p of all) if (Math.abs(p.z + at) < 0.009 && p.x > 0.004 && p.x < fwd + 0.01) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
  const up = Math.max(0.02, hi + 0.009), down = Math.min(-0.02, lo - 0.009);
  return { fwd, out, span: at, clampWidth, legY: up <= -down + 0.012 ? up : down };
}

/**
 * Bash plate under the engine. Frame: origin under the crankcase centre, +X forward, plate top at y = 0.
 * @param {{length?:number, width?:number}} o
 */
export function bashPlate(o = {}) {
  const g = skidPlatePrim({ length: o.length ?? 0.42, width: o.width ?? 0.22, frontRise: o.frontRise ?? 0.15, thickness: 0.005, sideRise: 0.045, material: aluMat() });
  g.name = 'bashPlate';
  return g;
}

/**
 * Tubular rear rack. Frame: origin at the front-centre of the rack top (just behind the seat), +X forward,
 * the rack extends towards −X by `length`; `drop` = height of the two side struts down to the subframe.
 */
export function rearRack(o = {}) {
  const L = o.length ?? 0.3, W = o.width ?? 0.2, drop = o.drop ?? 0.09, r = 0.0085;
  const g = new THREE.Group(); g.name = 'rearRack';
  const mat = bracketMat();
  const w = W / 2;
  g.add(bentTube([V3(0.02, -drop, w), V3(0, 0, w), V3(-L, 0, w), V3(-L, 0, -w), V3(0, 0, -w), V3(0.02, -drop, -w)], r, { bendRadius: 0.03, material: mat, name: 'loop' }));
  for (const x of [-L * 0.33, -L * 0.66]) g.add(tube([V3(x, 0, w), V3(x, 0, -w)], r * 0.8, { material: mat, name: 'crossbar' }));
  for (const s of [1, -1]) g.add(tube([V3(-L * 0.7, 0, s * w), V3(-L * 0.45, -drop * 1.1, s * w * 0.9)], r * 0.85, { material: mat, name: 'strut' }));
  const plate = new THREE.BoxGeometry(L * 0.62, 0.004, W * 0.78); plate.translate(-L * 0.52, 0.004, 0);
  g.add(mesh(plate, aluMat(), 'deck'));
  return g;
}
