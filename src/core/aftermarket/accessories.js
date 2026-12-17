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
  const fwd = 0.075, h = 0.1;
  if (style === 'wrap') {
    const pts = [V3(0, 0, 0.012), V3(0.03, 0.004, 0.026), V3(fwd + 0.012, 0.012, 0.02), V3(fwd + 0.02, 0.018, -span * 0.55), V3(fwd - 0.01, 0.006, -span), V3(0.012, 0, -span - 0.012)];
    g.add(bentTube(pts, 0.0075, { bendRadius: 0.028, material: aluMat(), name: 'backbone' }));
    const clamp = new THREE.CylinderGeometry(0.019, 0.019, 0.022, 20).rotateX(Math.PI / 2); clamp.translate(0, 0, -span - 0.012);
    g.add(mesh(clamp, bracketMat(), 'barClamp'));
    const endcap = new THREE.CylinderGeometry(0.014, 0.012, 0.016, 18).rotateX(Math.PI / 2); endcap.translate(0, 0, 0.012);
    g.add(mesh(endcap, aluMat(), 'barEndMount'));
  } else {
    const clamp = new THREE.CylinderGeometry(0.018, 0.018, 0.02, 18).rotateX(Math.PI / 2); clamp.translate(0, 0, -span * 0.95);
    g.add(mesh(clamp, plasticMat(0x151515), 'clamp'));
  }
  // deflector: C-shaped curved shell in front of the lever, wider at the outer end
  const rows = [];
  const nu = 10, nv = 12;
  for (let i = 0; i <= nu; i++) {
    const s = i / nu; // 0 = outer end, 1 = inboard
    const z = 0.02 - s * (span + 0.005);
    const hh = h * (1 - 0.35 * s) * (style === 'open' ? 0.9 : 1);
    const reach = fwd + 0.022 - 0.012 * s;
    const row = [];
    for (let j = 0; j <= nv; j++) {
      const t = j / nv, a = -Math.PI / 2 + t * Math.PI; // bottom → front → top
      row.push(V3(reach * 0.55 + Math.cos(a) * reach * 0.6, Math.sin(a) * hh / 2 + 0.012, z));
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
