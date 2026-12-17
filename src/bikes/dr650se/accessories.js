// DR650SE accessory geometry for the configurator slots (src/bikes/dr650se/slots.js).
// Handguards are built in a BAR frame: origin = bar end, +Z = along the bar outward, +X = forward, +Y = up.
import * as THREE from 'three';
import { bentTube } from '../../core/primitives.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sstep = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mk = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };

/** curved deflector shell (u: outer → inner along the bar, v: bottom → top), double-sided with a rolled edge */
function deflectorGeometry({ span, H, reach, wrap = true, nu = 18, nv = 10 }) {
  const z0 = 0.014, z1 = -(span - 0.03);
  const pt = (s, v) => {
    const h = H * (1 - 0.4 * s), yc = 0.008 + 0.006 * s;
    let xf = reach - 0.02 * s;
    let z = z0 + (z1 - z0) * s;
    if (wrap) { const w = sstep(s / 0.2); xf *= 0.4 + 0.6 * w; z += 0.012 * (1 - w); }
    const y = yc + (v * h) / 2;
    const x = xf - 0.02 * v * v - 0.012 * Math.max(0, v);
    return V3(x, y, z);
  };
  const pos = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = pt(i / nu, -1 + (2 * j) / nv); pos.push(p.x, p.y, p.z); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  // rolled lip along the top and bottom edges
  const lip = (v) => Array.from({ length: nu + 1 }, (_, i) => pt(i / nu, v));
  return { shell: g, top: lip(1), bottom: lip(-1) };
}

/**
 * DR650 handguard for one side (bar frame).
 * @param {{style:'wrap'|'open'|'oem', span:number, clampAt?:number, color:number}} o  span = deflector width (m);
 *   clampAt = distance of the inboard clamp from the bar end (default: span)
 *   wrap: Barkbusters-type aluminium backbone (bar end → round the lever → inboard clamp) + deflector
 *   open: Acerbis-type deflector on a single inboard clamp arm
 *   oem:  Suzuki knuckle cover (57341-05D10 / 57541-31D20) on the lever perch, body colour
 */
export function dr650Handguard({ style = 'wrap', span = 0.26, clampAt = null, color = 0x151515 } = {}) {
  const g = new THREE.Group(); g.name = `handguard_${style}`;
  const plasticM = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0, side: THREE.DoubleSide });
  const alu = new THREE.MeshStandardMaterial({ color: 0xc3c6c9, metalness: 1, roughness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: 0x18191b, metalness: 0.5, roughness: 0.45 });
  const H = style === 'oem' ? 0.085 : style === 'open' ? 0.105 : 0.115;
  const reach = style === 'oem' ? 0.085 : 0.108;
  const d = deflectorGeometry({ span: style === 'oem' ? span * 0.85 : span, H, reach, wrap: style !== 'open' });
  g.add(mk(d.shell, plasticM, 'deflector'));
  for (const [k, l] of [['lipTop', d.top], ['lipBottom', d.bottom]]) g.add(bentTube(l, 0.003, { bendRadius: 0.004, material: plasticM, name: k }));
  if (style === 'wrap') {
    const L = clampAt ?? span; // backbone length = bar end → inboard clamp
    const pts = [V3(0, 0, 0.006), V3(0.03, 0.002, 0.024), V3(0.082, 0.006, 0.012), V3(0.092, 0.01, -0.06), V3(0.088, 0.008, -L * 0.62), V3(0.05, 0.003, -L + 0.012), V3(0.012, 0, -L)];
    g.add(bentTube(pts, 0.0085, { bendRadius: 0.026, material: alu, name: 'backbone' }));
    g.add(mk(new THREE.CylinderGeometry(0.0165, 0.0165, 0.024, 24).rotateX(Math.PI / 2).translate(0, 0, -L), black, 'barClamp'));
    g.add(mk(new THREE.CylinderGeometry(0.014, 0.0125, 0.02, 20).rotateX(Math.PI / 2).translate(0, 0, 0.004), alu, 'barEndMount'));
  } else {
    // clamp on the bar inboard of the perch + a short arm to the deflector's inner end
    const zc = -(clampAt ?? span);
    const zIn = -((style === 'oem' ? span * 0.85 : span) - 0.03) + 0.012; // deflector's inner end
    g.add(mk(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 20).rotateX(Math.PI / 2).translate(0, 0, zc), black, 'clamp'));
    g.add(bentTube([V3(0.012, 0.004, zc), V3(0.045, 0.008, (zc + zIn) / 2), V3(reach - 0.035, 0.01, zIn)], 0.006, { bendRadius: 0.012, material: plasticM, name: 'arm' }));
    if (style === 'oem') g.add(bentTube([V3(0.004, 0, 0.004), V3(0.03, 0.004, 0.016), V3(reach * 0.45, 0.006, 0.02)], 0.005, { bendRadius: 0.01, material: plasticM, name: 'outerArm' }));
  }
  return g;
}
