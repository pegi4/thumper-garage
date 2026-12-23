// Helmets, goggles, boots, shoes and hands. Every part returns a signed distance in its bone's frame.
import { KNUCKLE, LEVER_REST, fingerOver } from '../../src/sim/rider-skeleton.js';
import { U, X, D, box, clamp, cone, ellipse, ellipsoid, len, mix, rows, smooth } from './sdf.mjs';

// ── off-road helmet: head frame, eyes near the origin, +X forward ──
const shellCore = (x, y, z) => {
  // crown, then nearly straight sides that tuck in at the neck
  const q = y - 0.004;
  const w = rows(y, [[-0.14, 0.1], [-0.1, 0.118], [-0.03, 0.128], [0.2, 0.128]])[0];
  const b = rows(y, [[-0.14, 0.12], [-0.09, 0.137], [0, 0.15], [0.2, 0.152]])[0];
  const crown = ellipsoid(x + 0.004, q, z, b, 0.153, w);
  const skirt = X(ellipse(x + 0.004, z, b, w), Math.max(q - 0.02, -0.128 - y + 0.0 * x), 0.03);
  return U(crown, skirt, 0.03);
};
export function mxHelmet(x, y, z) {
  const az = Math.abs(z);
  let d = shellCore(x, y, z);
  // raised centre band and side ribs, sharp at their lower edge
  d -= 0.0045 * smooth(0.036, 0.03, az) * smooth(-0.02, 0.06, y) + 0.003 * smooth(0.075, 0.08, az) * smooth(0.02, 0.05, y - 0.1 * x);
  // rear spoiler over the exhaust ports
  d = U(d, box(x + 0.138, y - 0.052 + 0.25 * (x + 0.138), z, 0.022, 0.008, 0.052 - 0.2 * Math.max(0, -x - 0.14), 0.006), 0.018);
  d = D(d, box(x + 0.15, y - 0.03, az - 0.022, 0.02, 0.009, 0.013, 0.005), 0.004);
  // face opening
  const port = box(x - 0.13, y - 0.006 - 0.05 * (x - 0.1), z, 0.125, 0.057, 0.14, 0.03);
  d = D(d, port, 0.012);
  // chin guard: an oval bar swept low and forward
  const cx = x - 0.028, r = ellipse(cx, z, 0.172 - 0.12 * (y + 0.09), 0.121);
  const top = -0.052 - 0.10 * Math.max(0, x - 0.02) + 0.5 * Math.max(0, x - 0.165), bot = -0.128 + 0.02 * smooth(0.05, 0.2, x);
  let bar = X(Math.abs(r + 0.011) - 0.012, Math.max(y - top, bot - y), 0.012);
  bar = X(bar, 0.0 - x, 0.02);
  // pointed nose with an intake
  bar = U(bar, box(x - 0.186 - 0.1 * (y + 0.09), y + 0.088, z, 0.017, 0.031, 0.03 + 0.2 * (0.2 - x), 0.012), 0.02);
  bar = D(bar, box(x - 0.206, y + 0.088, z, 0.012, 0.018, 0.022, 0.005), 0.004);
  bar = D(bar, box(x - 0.13, y + 0.092 - 0.12 * (x - 0.13), az - 0.108, 0.026, 0.009, 0.02, 0.005), 0.004);
  d = U(d, bar, 0.018);
  // chin strap side of the shell: undercut behind the jaw
  return D(d, ellipse(x + 0.03, y + 0.165, 0.075, 0.05), 0.012);
}
/** Dark liner and neoprene that fill the opening. */
export const liner = (x, y, z) => X(ellipsoid(x - 0.004, y - 0.004, z, 0.134, 0.138, 0.116), -0.118 - y, 0.01);
export function peak(x, y, z) {
  // a blade over the brow: arched across, slightly cambered along, with two flutes
  const s = clamp((x - 0.03) / 0.235), az = Math.abs(z);
  const w = rows(s, [[0, 0.125], [0.2, 0.118], [0.6, 0.1], [0.88, 0.078], [1, 0.05]])[0];
  const mid = 0.118 + 0.05 * s - 0.028 * s * s - (0.06 + 2.4 * (1 - s)) * z * z * 1.6 + 0.004 * smooth(0.028, 0.034, az) - 0.003 * smooth(0.06, 0.066, az);
  const t = 0.0035 + 0.002 * (1 - s);
  let d = X(Math.abs(y - mid) * 0.8 - t, Math.max(az - w, x - 0.262 - 0.0, 0.028 - x + 0.0), 0.004);
  // arms down to the pivots
  const arm = X(Math.abs(shellCore(x, y, z) - 0.006) - 0.0045, box(x - 0.045 - 0.35 * (y - 0.06), y - 0.075, 0, 0.032, 0.042, 1, 0.014), 0.004);
  return U(d, arm, 0.008);
}
const lensX = z => 0.146 - 4.6 * z * z;
export const goggleFrame = (x, y, z) => {
  const nose = 0.026 * smooth(0.036, 0.0, Math.abs(z));
  const outer = box(0, y - 0.004 - nose * 0.4, z, 1, 0.047 - nose * 0.5, 0.098, 0.03);
  const inner = box(0, y - 0.004 - nose * 0.5, z, 1, 0.036 - nose * 0.55, 0.086, 0.024);
  const s = (x - lensX(z)) * 0.72;
  const d = X(outer, Math.max(s - 0.004, -0.05 - s), 0.006);
  return D(d, Math.max(inner, -0.002 - s), 0.002);
};
export const lens = (x, y, z) => {
  const nose = 0.026 * smooth(0.036, 0.0, Math.abs(z));
  return X(box(0, y - 0.004 - nose * 0.5, z, 1, 0.037 - nose * 0.55, 0.087, 0.024), Math.abs((x - lensX(z)) * 0.72 + 0.001) - 0.003, 0.002);
};
export const strap = (x, y, z) => X(Math.abs(shellCore(x, y, z) - 0.0035) - 0.0022, Math.max(Math.abs(y - 0.008 - 0.02 * x) - 0.021, x - 0.075, -x - 0.2), 0.002);

// ── open-face helmet and glasses ──
export function jetHelmet(x, y, z) {
  const az = Math.abs(z);
  let d = shellCore(x * 1.0, y, z * 0.99);
  // opening: brow edge high, sides swept down in front of the ears
  const cutX = 0.045 - 0.35 * (y + 0.05) * smooth(0.02, -0.12, y);
  const open = X(cutX - x, y - 0.062 + 0.1 * (x - 0.1), 0.05);
  d = D(d, open, 0.006);
  // rim beading
  return d;
}
export const jetRim = (x, y, z) => {
  const cutX = 0.045 - 0.35 * (y + 0.05) * smooth(0.02, -0.12, y), open = X(cutX - x, y - 0.062 + 0.1 * (x - 0.1), 0.05);
  return U(len(shellCore(x, y, z * 0.99) + 0.001, open) - 0.0052, 9);
};
export const jetLiner = (x, y, z) => {
  const cutX = 0.04 - 0.35 * (y + 0.05) * smooth(0.02, -0.12, y), open = X(cutX - x, y - 0.055 + 0.1 * (x - 0.1), 0.05);
  return X(D(D(shellCore(x, y, z * 0.99) + 0.006, open, 0.006), ellipsoid(x - 0.02, y - 0.0, z, 0.115, 0.118, 0.086), 0.004), -0.12 - y, 0.004);
};
export const jetPeak = (x, y, z) => {
  const s = clamp((x - 0.09) / 0.09), mid = 0.088 + 0.012 * s - 1.7 * (1 - 0.35 * s) * z * z;
  return X(Math.abs(y - mid) * 0.85 - 0.0025, Math.max(ellipse(x - 0.07, z, 0.112, 0.112), 0.07 - x), 0.003);
};
export const glasses = (x, y, z) => {
  const az = Math.abs(z), face = 0.123 - 3.0 * z * z;
  const lens = X(box(0, y + 0.004 - 0.05 * az, az - 0.034, 1, 0.0205, 0.0285, 0.016), Math.abs(x - face) * 0.8 - 0.0022, 0.002);
  const bridge = X(box(0, y - 0.006, z, 1, 0.003, 0.012, 0.002), Math.abs(x - face) - 0.003, 0.002);
  const temple = box(x - 0.055, y - 0.008, az - 0.0795 + 0.03 * Math.max(0, x - 0.05), 0.055, 0.003, 0.002, 0.0015);
  return U(U(lens, bridge, 0.004), temple, 0.002);
};
// ── road full-face: one smooth form, the visor lies flush in it ──
const roadCore = (x, y, z) => {
  const front = ellipsoid(x - 0.036, y + 0.026, z, 0.138, 0.142, 0.121);
  return U(shellCore(x, y, z), Math.max(front, -0.13 + 0.1 * Math.max(0, x) - y), 0.05);
};
export function roadHelmet(x, y, z) {
  let d = roadCore(x, y, z);
  d -= 0.0035 * smooth(0.05, 0.056, Math.abs(z) + 0.1 * y) * smooth(0.05, 0.09, y);
  d = U(d, box(x + 0.135, y - 0.075 + 0.45 * (x + 0.135), z, 0.025, 0.006, 0.05, 0.005), 0.02);
  // brow vent, chin vent, visor recess
  d = D(d, box(x - 0.1, y - 0.095 + 0.6 * (x - 0.1), Math.abs(z) - 0.028, 0.03, 0.007, 0.012, 0.005), 0.004);
  d = D(d, box(x - 0.17, y + 0.094, z, 0.03, 0.009, 0.026, 0.006), 0.004);
  d = D(d, X(box(x - 0.13, y - 0.004, z, 0.112, 0.052, 0.16, 0.036), -roadCore(x, y, z) - 0.006), 0.002);
  return D(d, ellipse(x + 0.03, y + 0.17, 0.08, 0.045), 0.012);
}
export const roadVisor = (x, y, z) => X(Math.abs(roadCore(x, y, z) + 0.003) - 0.003, box(x - 0.13, y - 0.004, z, 0.1105, 0.0505, 0.16, 0.0345), 0.002);

// ── off-road boot, one skin over the ankle: s = shin frame point, f = foot frame point, sd = side ──
export function mxBoot(s, f, sd) {
  const x = s[0], y = s[1] - 0.025, z = s[2], oz = z * sd;
  const [rx, rz, ox] = rows(y, [[-0.26, 0.056, 0.047, -0.006], [-0.2, 0.054, 0.047, -0.004], [-0.1, 0.064, 0.056, -0.004], [0.04, 0.076, 0.067, -0.006], [0.13, 0.079, 0.07, -0.004], [0.17, 0.077, 0.069, 0]]);
  let sh = X(ellipse(x - ox, z, rx, rz), Math.max(y - 0.122 - 0.22 * x, -0.27 - y), 0.01);
  // shin plate, standing proud
  const plate = X(ellipse(x - ox, z, rx + 0.009, rz + 0.006), Math.max(Math.abs(z) - 0.043 - 0.05 * y, 0.02 - x, y - 0.14, -0.165 - y), 0.006);
  sh = U(sh, plate, 0.004);
  // calf guard inside, plastic outside
  sh = U(sh, X(ellipse(x - ox, z, rx + 0.005, rz + 0.006), Math.max(x - 0.012, oz * -1 - 0.02, y - 0.09, -0.15 - y), 0.005), 0.003);
  // four straps with buckles
  for (let i = 0; i < 3; i++) {
    const c = -0.118 + i * 0.08 + 0.16 * x;
    sh = U(sh, X(ellipse(x - ox, z, rx + 0.0115, rz + 0.0095), Math.max(Math.abs(y - c) - 0.0115, -oz - 0.03, -x - 0.03), 0.003), 0.002);
    sh = U(sh, box(x - ox - 0.022, y - c - 0.004, oz - rz * 0.93 - 0.0085, 0.02, 0.0155, 0.0055, 0.004), 0.002);
  }
  const [a, b, c] = f, oc = c * sd;
  // foot: last with a boxy toe
  const [hw, hh, cy] = rows(a, [[-0.115, 0.034, 0.045, -0.02], [-0.07, 0.041, 0.075, 0.005], [0.0, 0.043, 0.068, 0.0], [0.07, 0.049, 0.046, -0.018], [0.15, 0.05, 0.036, -0.027], [0.205, 0.036, 0.028, -0.034]]);
  const lat = c - 0.012 * sd * smooth(-0.02, 0.18, a);
  let ft = X(len(Math.max(Math.abs(lat) - hw + 0.02, 0), Math.max(Math.abs(b - cy) - hh + 0.02, 0)) + Math.min(Math.max(Math.abs(lat) - hw + 0.02, Math.abs(b - cy) - hh + 0.02), 0) - 0.02, Math.max(-0.112 - a + 9 * lat * lat + 1.2 * Math.max(0, b - 0.02) ** 1.3, a - 0.2 + 1.6 * lat * lat / 0.1), 0.03);
  // toe cap ridge and the instep strap
  ft -= 0.003 * smooth(0.138, 0.143, a);
  ft = U(ft, X(ft - 0.006, Math.max(Math.abs(a - 0.045 + 0.35 * (b + 0.01)) - 0.0125, -b - 0.045)), 0.002);
  ft = U(ft, box(a - 0.052, b + 0.008, oc - 0.052, 0.02, 0.015, 0.006, 0.004), 0.003);
  // sole with a heel step, tread cut across
  const slat = Math.abs(lat) - hw - 0.0055;
  let sole = X(slat, Math.max(Math.abs(b + 0.0625) - 0.0105, -0.119 - a + 9 * lat * lat, a - 0.212 + 1.6 * lat * lat / 0.1), 0.004);
  sole = D(sole, box((((a + 0.2) % 0.024) + 0.024) % 0.024 - 0.012, b + 0.076, 0, 0.004, 0.006, 1), 0);
  ft = U(ft, sole, 0.001);
  // bellows at the ankle joint
  return U(sh, ft, 0.03);
}
export function shoe(s, f, sd) {
  const x = s[0], y = s[1] - 0.025, z = s[2];
  const ank = X(ellipse(x + 0.004, z, 0.044, 0.038), Math.max(y + 0.158 - 0.1 * x, -0.27 - y), 0.012);
  const [a, b, c] = f;
  const [hw, hh, cy] = rows(a, [[-0.108, 0.03, 0.035, -0.022], [-0.07, 0.036, 0.06, 0.0], [0.0, 0.039, 0.056, -0.004], [0.07, 0.046, 0.036, -0.024], [0.14, 0.046, 0.026, -0.035], [0.195, 0.032, 0.02, -0.04]]);
  const lat = c - 0.012 * sd * smooth(-0.02, 0.18, a);
  const r = 0.018, p = Math.abs(lat) - hw + r, q = Math.abs(b - cy) - hh + r;
  let ft = X(len(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r, Math.max(-0.107 - a + 10 * lat * lat + 0.9 * Math.max(0, b - 0.0), a - 0.19 + 1.7 * lat * lat / 0.1), 0.035);
  // tongue and laces
  ft = U(ft, X(ft - 0.004, Math.max(Math.abs(lat) - 0.017, a - 0.09, 0.0 - a), 0.003), 0.003);
  for (let i = 0; i < 4; i++) ft = U(ft, X(ft - 0.0065, Math.max(Math.abs(a - 0.02 - i * 0.02) - 0.0032, Math.abs(lat) - 0.026)), 0.001);
  const sole = X(Math.abs(lat) - hw - 0.005, Math.max(Math.abs(b + 0.061) - 0.0105, -0.112 - a + 10 * lat * lat, a - 0.2 + 1.7 * lat * lat / 0.1), 0.006);
  return U(U(ank, ft, 0.025), sole, 0.001);
}

// ── hands round the bar: hand frame, bar along Z through the origin; sd = side, index finger inboard ──
const FX = [
  // over the top, round the front, tips under
  [[-0.014, 0.036], [0.024, 0.033], [0.034, 0.004], [0.012, -0.026]],
];
const LEVER = (f => [KNUCKLE.slice(0, 2), f.mid, f.last, f.tip])(fingerOver(...LEVER_REST));
export function finger(x, y, z, k, sd, lever, fat = 1) {
  const fz = -sd * (1.5 - k) * 0.0215, P = lever ? LEVER : FX[0], ln = [0.98, 1.03, 1, 0.9][k];
  const at = i => [P[i][0] * (i ? ln : 1), P[i][1] - (k === 3 ? 0.003 : 0), fz * (i ? 0.97 : 1)];
  let d = cone(x, y, z, at(0), at(1), 0.0112 * fat, 0.0104 * fat);
  if (lever) d = U(d, cone(x, y, z, [-0.02, 0.031, fz], at(0), 0.0115 * fat, 0.0112 * fat), 0.004); // root in the palm
  d = U(d, cone(x, y, z, at(1), at(2), 0.0104 * fat, 0.0098 * fat), 0.004);
  return U(d, cone(x, y, z, at(2), at(3), 0.0098 * fat, 0.0088 * fat), 0.004);
}
export function hand(x, y, z, sd, lever, glove) {
  const fat = glove ? 1.12 : 0.98, k = 0.012;
  // palm: from the wrist over the bar, hollow under
  let d = cone(x, y, z * 0.62, [-0.066, 0.017, 0], [-0.03, 0.026, 0], 0.024 * fat, 0.021 * fat);
  d = U(d, box(x + 0.024 - 0.1 * y, y - 0.03, z - sd * 0.002, 0.026, 0.0125 * fat, 0.043, 0.011), 0.014);
  // thumb root and thumb, inboard and under
  const t = -sd;
  d = U(d, cone(x, y, z, [-0.052, 0.01, t * 0.02], [-0.03, -0.006, t * 0.043], 0.018 * fat, 0.0135 * fat), k);
  d = U(d, cone(x, y, z, [-0.03, -0.006, t * 0.043], [0.004, -0.026, t * 0.038], 0.0125 * fat, 0.0105 * fat), 0.006);
  for (let i = 0; i < 4; i++) if (!lever[i]) d = U(d, finger(x, y, z, i, sd, false, fat), 0.005);
  if (glove) {
    // knuckle guards and cuff strap
    for (let i = 0; i < 4; i++) d = U(d, box(x + 0.012, y - 0.047, z + sd * (1.5 - i) * 0.0215, 0.013, 0.0035, 0.0085, 0.003), 0.002);
    d = U(d, X(ellipse(y - 0.017, z, 0.03, 0.036), Math.abs(x + 0.066) - 0.012, 0.004), 0.004);
  }
  return D(d, len(x, y) - 0.0165, 0.002);
}
export { D, X, U, clamp, mix, len, ellipse };
