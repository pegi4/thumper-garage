#!/usr/bin/env node
// Builds the skinned riders in src/sim/rider-mesh/.
//   node tools/build-rider.mjs [mx|moped|road ...] [--preview build/rider]
// Body: Blender Studio Human Base Meshes 1.4.1, CC0 (tools/rider/body-cc0.bin).
// Clothing is cut from its surface and draped by tools/rider/cloth.mjs; helmets, boots and hands
// are modelled in tools/rider/gear.mjs. No other source material.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as T from 'three';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { BONES, LEVER_REST, bindBones, fingerOver } from '../src/sim/rider-skeleton.js';
import { ATLAS, CHARTS, swatchUV } from '../src/sim/rider-charts.js';
import { I, RADIAL, loadBody, normals, poseTrack, skin, skinWeights, smooth, adjacency } from './rider/body.mjs';
import { cut, drape, relax, edgeMask } from './rider/cloth.mjs';
import { mesh } from './rider/sdf.mjs';
import * as G from './rider/gear.mjs';

const args = process.argv.slice(2), pv = args.indexOf('--preview'), preview = pv >= 0 ? args.splice(pv, 2)[1] : null;
const outfits = args.length ? args : ['mx', 'moped', 'road'];
const body = loadBody(new URL('./rider/body-cc0.bin', import.meta.url)), W = skinWeights(body.pos, body.idx), track = poseTrack();
const FINAL = track(1).slice();
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

// ── bones in the bind pose ──
const bones = Object.fromEntries(BONES.map(n => [n, new T.Object3D()])); bindBones(bones);
for (const n of BONES) bones[n].matrix.compose(bones[n].position, bones[n].quaternion, bones[n].scale);

// ── regions of the A-pose ──
const dom = i => W.wi[i * 4], ARM = new Set([I.upper_l, I.upper_r, I.fore_l, I.fore_r, I.hand_l, I.hand_r]);
const EL = [1.1, 0.293], WR = [0.875, 0.374], SH = [1.35, 0.178];
/** Signed distance past the wrist along the forearm. */
const pastWrist = (y, z) => { const fy = WR[0] - EL[0], fz = WR[1] - EL[1], l = Math.hypot(fy, fz); return ((y - WR[0]) * fy + (Math.abs(z) - WR[1]) * fz) / l; };
const collar = (x, y) => y + 0.3 * x;
const onArm = (y, z) => y < 1.255 ? Math.abs(z) > Math.min(0.27, 0.168 + 0.3 * (1.255 - y)) : Math.abs(z) > 0.2;
const armGrain = (x, y, z) => onArm(y, z) ? (y > EL[0] ? [0, -0.908, 0.418 * Math.sign(z)] : [0.29, -0.9, 0.32 * Math.sign(z)]) : [0, 1, 0];
const topCut = (hem, neck, wrist = 0) => (x, y, z, i) => ARM.has(dom(i)) ? wrist - pastWrist(y, z) : Math.min(y - hem, neck - collar(x, y));

// ── charts ──
const chart = (n, u, v) => { const [x, y, w, h] = CHARTS[n]; return [(x + u * w) / ATLAS, (y + v * h) / ATLAS]; };
// Round the trunk by distance along the cloth, which spans the hollow of the spine: each height has the convex
// outline of the body (both sides mirrored, arms left out), walked from the front centre to the back centre.
const OUTLINE = (() => {
  const Y0 = 0.8, STEP = 0.01, N = 72, raw = Array.from({ length: N }, () => []), p = body.pos;
  for (let k = 0; k < body.idx.length; k += 3) {
    const t = [0, 1, 2].map(j => body.idx[k + j] * 3); if (t.some(i => ARM.has(dom(i / 3)))) continue;
    for (let j = 0; j < 3; j++) {
      const a = t[j], b = t[(j + 1) % 3], lo = Math.min(p[a + 1], p[b + 1]), hi = Math.max(p[a + 1], p[b + 1]);
      for (let s = Math.max(0, Math.ceil((lo - Y0) / STEP)); s < N && Y0 + s * STEP <= hi; s++) {
        const f = hi - lo < 1e-9 ? 0 : (Y0 + s * STEP - p[a + 1]) / (p[b + 1] - p[a + 1]);
        raw[s].push([p[a] + f * (p[b] - p[a]), Math.min(0.17, Math.abs(p[a + 2] + f * (p[b + 2] - p[a + 2])))]);
      }
    }
  }
  return raw.map(pts => {
    // half hull (z >= 0) from the front (+x) to the back
    const P = [...pts, ...pts.map(([x]) => [x, 0])].sort((a, b) => b[0] - a[0] || a[1] - b[1]), H = [];
    for (const q of P) { while (H.length > 1 && (H.at(-1)[0] - H.at(-2)[0]) * (q[1] - H.at(-2)[1]) - (H.at(-1)[1] - H.at(-2)[1]) * (q[0] - H.at(-2)[0]) <= 0) H.pop(); H.push(q); }
    if (H.at(-1)[1] > 0) H.push([H.at(-1)[0], 0]);
    const S = [0]; for (let i = 1; i < H.length; i++) S.push(S[i - 1] + Math.hypot(H[i][0] - H[i - 1][0], H[i][1] - H[i - 1][1]));
    return { H, S, at(x, z) {
      let best = 1e9, s = 0;
      for (let i = 1; i < H.length; i++) {
        const [ax, az] = H[i - 1], dx = H[i][0] - ax, dz = H[i][1] - az, l = S[i] - S[i - 1]; if (l < 1e-7) continue;
        const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(ax + f * dx - x, az + f * dz - z);
        if (d < best) { best = d; s = S[i - 1] + f * l; }
      }
      return s / S.at(-1);
    }, Y0, STEP };
  });
})();
const torsoUV = (x, y, z) => {
  const q = Math.min(OUTLINE.length - 1.001, Math.max(0, (y - OUTLINE[0].Y0) / OUTLINE[0].STEP)), i = Math.floor(q), az = Math.abs(z);
  const half = 0.5 * ((1 - q + i) * OUTLINE[i].at(x, az) + (q - i) * OUTLINE[i + 1].at(x, az));
  return chart('torso', z < 0 ? half : (1 - half) % 1, (1.45 - y) / 0.6);
};
const armUV = (x, y, z) => {
  const az = Math.abs(z), up = y - SH[0] > (EL[0] - SH[0]) * 1 && (az - SH[1]) * (EL[1] - SH[1]) + (y - SH[0]) * (EL[0] - SH[0]) < (EL[1] - SH[1]) ** 2 + (EL[0] - SH[0]) ** 2;
  const [a, b, ax, bx] = up ? [SH, EL, -0.018, -0.005] : [EL, WR, -0.005, 0.07];
  const dy = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dy, dz), t = ((y - a[0]) * dy + (az - a[1]) * dz) / l;
  const out = ((az - a[1]) * -dy + (y - a[0]) * dz) / l, side = x - (ax + (bx - ax) * t / l);
  const L1 = Math.hypot(EL[0] - SH[0], EL[1] - SH[1]), L2 = Math.hypot(WR[0] - EL[0], WR[1] - EL[1]);
  return chart('arm', Math.abs(Math.atan2(side, out)) / Math.PI, Math.min(1.02, Math.max(-0.02, ((up ? 0 : L1) + t + 0.06) / (L1 + L2 + 0.08))));
};
const legUV = (x, y, z) => {
  const s = z >= 0 ? 1 : -1, az = z * s, t = Math.max(0, Math.min(1, (0.857 - y) / 0.757));
  const cx = [0.01, -0.003, -0.05], cz = [0.09, 0.134, 0.172], q = t < 0.518 ? [0, t / 0.518] : [1, (t - 0.518) / 0.482];
  const X0 = cx[q[0]] + (cx[q[0] + 1] - cx[q[0]]) * q[1], Z0 = cz[q[0]] + (cz[q[0] + 1] - cz[q[0]]) * q[1];
  // 0 inner seam, 1/4 front, 1/2 outer, 3/4 back
  return chart('leg', ((Math.atan2(x - X0, -(az - Z0)) / (2 * Math.PI)) + 1) % 1, (0.99 - y) / 0.9);
};
const shellUV = (x, y, z) => chart('shell', Math.abs(Math.atan2(z, x)) / Math.PI, 0.5 - Math.asin(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z)))) / Math.PI * 1.15);
const peakUV = (x, y, z) => chart('peak', (x - 0.0) / 0.28, Math.min(1, Math.abs(z) / 0.135));
const faceUV = (x, y, z) => chart('face', Math.min(1, Math.abs(z) / 0.09), (1.66 - y) / 0.28);
const flat = n => { const u = swatchUV(n); return () => u; };

// ── pieces ──
/** Cloth: {rest, pos, idx, wi, ww} from a drape. */
function garment(keep, o, uv, tris, extra = {}) {
  const g = cut(body, W, keep, o.levels ?? 1), { x, adj } = drape(body, W, track, g, o);
  if (o.tuck) g.idx = g.idx.filter((_, k) => { const t = k - k % 3; return [0, 1, 2].some(j => { const v = g.idx[t + j] * 3; return onArm(g.pos[v + 1], g.pos[v + 2]) || g.pos[v + 1] > o.tuck; }); });
  if (o.tuck) { // the hem goes inside the waistband, clear of the trousers over it
    const N = normals(x, g.idx);
    for (let i = 0; i < x.length; i += 3) { const [, y, z] = g.pos.subarray(i, i + 3), d = onArm(y, z) ? 0 : 0.016 * smooth(1.002, 0.984, y); if (d) for (let j = 0; j < 3; j++) x[i + j] -= N[i + j] * d; }
  }
  if (o.tuck) for (let i = 0; i < x.length; i += 3) { // the blouse of cloth over the small of the back stays inside too
    if (!onArm(g.pos[i + 1], g.pos[i + 2]) && x[i] < 0.5) x[i] += 0.018 * smooth(1.135, 1.115, x[i + 1]);
  }
  if (o.band) { const N = normals(x, g.idx); for (let i = 0; i < x.length; i++) x[i] += N[i] * 0.005 * smooth(o.band - 0.03, o.band - 0.012, g.pos[i - i % 3 + 1]); } // waistband
  if (o.polish) relax(x, adj, o.polish, 0.35, edgeMask(g.idx, x.length / 3));
  return { rest: g.pos, pos: x, nrm: normals(x, g.idx), idx: g.idx, wi: g.wi, ww: g.ww, uv, tris, wrap: 0.5, rough: 0.92, ...extra };
}
/** A plain band or bare skin that keeps to the body. */
function strip(keep, offset, uv, tris, extra = {}) {
  const g = cut(body, W, keep, extra.levels ?? 0), n = normals(g.pos, g.idx), p = g.pos.slice();
  const off = typeof offset === 'function' ? offset : () => offset;
  for (let i = 0; i < p.length; i += 3) { const d = off(p[i], p[i + 1], p[i + 2]) / RADIAL; for (let j = 0; j < 3; j++) p[i + j] += n[i + j] * d; }
  const x = skin(p, g.wi, g.ww, FINAL, new Float32Array(p.length));
  return { rest: g.pos, pos: x, nrm: normals(x, g.idx), idx: g.idx, wi: g.wi, ww: g.ww, uv, tris, wrap: 0.5, rough: 0.9, ...extra };
}
/** Hard part in a bone's frame. weights(x, y, z) -> [[bone, w], ...] */
function solid(f, lo, hi, h, bone, uv, tris, extra = {}) {
  const m = mesh(f, lo, hi, h), M = bones[bone].matrix, nm = new T.Matrix3().getNormalMatrix(M), p = m.pos.slice(), q = m.nrm.slice(), v = new T.Vector3();
  const n = p.length / 3, wi = new Uint8Array(n * 4), ww = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    v.fromArray(m.pos, i * 3).applyMatrix4(M).toArray(p, i * 3); v.fromArray(m.nrm, i * 3).applyMatrix3(nm).normalize().toArray(q, i * 3);
    const w = extra.weights ? extra.weights(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) : [[I[bone], 1]];
    w.forEach(([b, k], j) => { wi[i * 4 + j] = b; ww[i * 4 + j] = k; });
  }
  return { rest: m.pos, pos: p, nrm: q, idx: m.idx, wi, ww, uv, tris, rough: 0.5, ...extra };
}
const MID = fingerOver(...LEVER_REST).mid[0]; // the middle joint of a lever finger
const HEAD = [[-0.2, -0.17, -0.165], [0.29, 0.2, 0.165]], HAND = [[-0.105, -0.055, -0.075], [0.095, 0.075, 0.075]], FOOT = [[-0.15, -0.1, -0.12], [0.24, 0.0, 0.12]];
const relShin = s => { // foot frame -> shin frame in the bind pose
  const m = new T.Matrix4().copy(bones['shin' + s].matrix).invert().multiply(bones['foot' + s].matrix), v = new T.Vector3();
  return (x, y, z) => { v.set(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z]; };
};
/** Boots and shoes: one skin over shin and foot, meshed in the foot frame. */
function footwear(fn, height, h, pick, tris, rough) {
  return [-1, 1].map(sd => {
    const s = sd > 0 ? '_r' : '_l', S = relShin(s);
    const corner = [[-0.09, -0.2], [0.1, -0.2], [-0.1, height], [0.1, height]].map(([x, y]) => new T.Vector3(x, y, 0).applyMatrix4(new T.Matrix4().copy(bones['foot' + s].matrix).invert().multiply(bones['shin' + s].matrix)));
    const lo = [Math.min(-0.15, ...corner.map(c => c.x)) - 0.02, -0.09, Math.min(...corner.map(c => c.z)) - 0.1], hi = [Math.max(0.23, ...corner.map(c => c.x)) + 0.02, Math.max(...corner.map(c => c.y)) + 0.02, Math.max(...corner.map(c => c.z)) + 0.1];
    return solid((x, y, z) => fn(S(x, y, z), [x, y, z], sd), lo, hi, h, 'foot' + s, (x, y, z, n) => pick(S(x, y, z), [x, y, z], sd, n), tris, {
      rough, faceUV: true, weights: (x, y, z) => { const p = S(x, y, z), k = smooth(-0.14, -0.21, p[1]); return k <= 0 ? [[I['shin' + s], 1]] : k >= 1 ? [[I['foot' + s], 1]] : [[I['foot' + s], k], [I['shin' + s], 1 - k]]; },
    });
  });
}
function hands(glove, lever, tris) {
  const fat = glove ? 1.12 : 0.98, name = glove ? 'glove' : 'skin', out = [];
  for (const sd of [-1, 1]) {
    const s = sd > 0 ? '_r' : '_l';
    out.push(solid((x, y, z) => G.hand(x, y, z, sd, lever, glove), ...HAND, 0.0024, 'hand' + s,
      glove ? (x, y, z, n) => swatchUV(y > 0.046 && x > -0.03 ? 'gloveAlt' : Math.abs(x + 0.066) < 0.0125 && y > 0.03 ? 'gloveAlt' : 'glove') : flat(name), tris,
      { rough: glove ? 0.8 : 0.62, faceUV: glove, weights: x => { const k = smooth(-0.045, -0.08, x) * 0.6; return [[I['hand' + s], 1 - k], [I['fore' + s], k]]; } }));
    for (let i = 0; i < 4; i++) if (lever[i]) out.push(solid((x, y, z) => G.finger(x, y, z, i, sd, true, fat), ...HAND, 0.0024, 'hand' + s, flat(name), 150,
      { rough: glove ? 0.8 : 0.62, weights: x => { const k = smooth(-0.012, 0.01, x), m = k * smooth(MID - 0.009, MID + 0.009, x); return [[I['lever' + s], k - m], [I['tip' + s], m], [I['hand' + s], 1 - k]]; } }));
  }
  return out;
}

/** Knitted or hook-and-loop cuffs that close the sleeve on the wrist. */
const cuffs = (rough = 0.95) => ['_l', '_r'].map(s => solid((x, y, z) => {
  const rib = 0.0006 * Math.cos(Math.atan2(z, x) * 26), e = 0.002 * smooth(0.1, 0.13, y);
  return G.D(G.X(G.ellipse(x, z, 0.0395 - e, 0.0425 - e) - rib, Math.max(0.088 - y, y - 0.158), 0.008), G.ellipse(x, z, 0.031, 0.034), 0.003);
}, [-0.055, 0.075, -0.055], [0.055, 0.17, 0.055], 0.0026, 'fore' + s, flat('rib'), 260, { rough }));

const BUILD = {
  mx() {
    // Roost guard and knee braces are worn under the cloth: they fill it out.
    const jersey = garment(topCut(0.9, 1.432), {
      tuck: 0.972, levels: 2,
      offset: (x, y, z) => onArm(y, z) ? 0.011 : 0.004 + 0.014 * smooth(0.96, 1.06, y), ease: 1.0, slack: 0.2, grain: armGrain, bend: 0.012, gap: () => 0.004, gravity: 9.8, follow: 0.02,
      padding: (x, y, z) => y > 1.06 && y < 1.4 && Math.abs(z) < 0.17 ? 0.014 : Math.abs(z) > 0.24 && Math.abs(y - 1.1) < 0.05 && x < 0 ? 0.01 : 0,
      squeeze: (x, y, z) => onArm(y, z) && pastWrist(y, z) > -0.03 ? 0.86 : 1,
      pin: (x, y, z) => Math.max(onArm(y, z) ? smooth(-0.035, -0.005, pastWrist(y, z)) : smooth(1.005, 0.975, y), smooth(1.405, 1.43, collar(x, y))),
    }, (x, y, z) => onArm(y, z) ? armUV(x, y, z) : torsoUV(x, y, z), 4400, { rough: 0.95, sleeve: true });
    const pants = garment((x, y, z, i) => ARM.has(dom(i)) ? -1 : Math.min(0.988 - y, y - 0.355), {
      levels: 2, band: 0.988, offset: (x, y, z) => (0.009 + 0.01 * smooth(0.97, 0.86, y)) * smooth(0.4, 0.47, y) + 0.001, ease: 1.0, slack: 0.12, bend: 0.05, gap: (x, y) => 0.002 + 0.006 * smooth(0.4, 0.45, y), follow: 0.02,
      padding: (x, y, z) => x > 0.0 && y > 0.4 && y < 0.55 ? 0.02 : 0,
      pin: (x, y, z) => Math.max(smooth(0.94, 0.965, y), smooth(0.415, 0.385, y)),
    }, legUV, 3400, { rough: 0.9 });
    const cloth = (n, x, y, z) => swatchUV(n);
    return [
      ...hands(true, [1, 0, 0, 0], 700), ...cuffs(), jersey, pants,
      ...footwear(G.mxBoot, 0.2, 0.0036, (s, f, sd, n) => {
        const x = s[0], y = s[1] - 0.025, z = s[2], oz = z * sd;
        if (f[1] < -0.0505) return swatchUV('sole');
        if (y > -0.235 && y < -0.165) return swatchUV('sole');
        if (y > -0.165) return swatchUV(oz > 0.055 && x > -0.03 && x < 0.055 && ((y + 0.118 + 0.0 - 0.16 * x + 0.02 + 0.08) % 0.08) < 0.036 ? 'metal' : x > 0.02 && Math.abs(z) < 0.05 + 0.05 * y ? 'plastic' : x < 0.012 && oz > -0.02 && y < 0.09 ? 'plastic' : 'plasticAlt');
        return swatchUV(f[0] > 0.139 || f[0] < -0.06 ? 'plastic' : 'plasticAlt');
      }, 1500, 0.55),
      strip((x, y, z, i) => ARM.has(dom(i)) ? -1 : Math.min(collar(x, y) - 1.395, 1.515 - collar(x, y)), 0.004, flat('liner'), 160),
      strip((x, y, z, i) => ARM.has(dom(i)) ? -1 : Math.min(collar(x, y) - 1.415, 1.448 - collar(x, y)), 0.013, flat('rib'), 160),
      solid(G.mxHelmet, ...HEAD, 0.0034, 'head', shellUV, 2600, { rough: 0.26 }),
      solid((x, y, z) => G.X(G.liner(x, y, z), 0.02 - x), ...HEAD, 0.005, 'head', flat('liner'), 160, { rough: 0.95 }),
      solid(G.peak, ...HEAD, 0.0026, 'head', peakUV, 700, { rough: 0.36 }),
      solid(G.goggleFrame, ...HEAD, 0.0026, 'head', flat('frame'), 420, { rough: 0.6 }),
      solid(G.lens, ...HEAD, 0.0028, 'head', flat('lens'), 160, { rough: 0.08 }),
      solid(G.strap, ...HEAD, 0.0024, 'head', flat('strap'), 420, { rough: 0.9 }),
    ];
  },
  street(moped) {
    const jacket = garment(topCut(0.885, 1.437, 0.012), {
      offset: (x, y, z) => onArm(y, z) ? 0.013 - 0.006 * smooth(-0.1, -0.02, pastWrist(y, z)) : 0.024, ease: 1.01, slack: 0.17, grain: armGrain, bend: 0.035, levels: 2, gap: (x, y, z) => onArm(y, z) ? 0.006 : 0.014 + 0.014 * smooth(1.03, 0.97, y), follow: 0.02, slackAt: (x, y, z) => onArm(y, z) ? 0.6 * smooth(-0.03, -0.12, pastWrist(y, z)) : smooth(0.93, 1.02, y),
      padding: moped ? null : (x, y, z) => (Math.abs(z) > 0.24 && Math.abs(y - 1.1) < 0.06 && x < 0) || (Math.abs(z) > 0.14 && y > 1.36) ? 0.01 : 0,
      squeeze: (x, y, z) => onArm(y, z) ? (1 - 0.24 * smooth(-0.14, -0.03, pastWrist(y, z))) : y < 0.93 ? 0.93 : 1,
      pin: (x, y, z) => onArm(y, z) ? smooth(-0.05, -0.02, pastWrist(y, z)) : Math.max(0.35 * smooth(0.93, 0.9, y), 0.8 * smooth(1.4, 1.43, collar(x, y))),
    }, (x, y, z) => onArm(y, z) ? armUV(x, y, z) : torsoUV(x, y, z), 4400, { rough: moped ? 0.8 : 0.6, sleeve: true });
    const jeans = garment((x, y, z, i) => ARM.has(dom(i)) ? -1 : Math.min(0.945 - y, y - 0.088), {
      levels: 2, offset: (x, y, z) => 0.007 + 0.009 * smooth(0.97, 0.86, y) + 0.014 * smooth(0.45, 0.2, y), ease: 1.0, slack: 0.11, bend: 0.05, gap: (x, y) => 0.005 + 0.017 * smooth(0.3, 0.14, y), follow: 0.02,
      pin: (x, y, z) => Math.max(smooth(0.905, 0.93, y), 0.5 * smooth(0.15, 0.1, y)),
    }, legUV, 3800, { rough: 0.95 });
    const common = [
      ...hands(!moped, moped ? [1, 1, 0, 0] : [1, 1, 0, 0], 620), ...cuffs(moped ? 0.95 : 0.7), jacket, jeans,
      ...footwear(G.shoe, -0.1, 0.003, (s, f) => swatchUV(f[1] < -0.0495 ? 'sole' : f[0] > 0 && f[0] < 0.092 && Math.abs(f[2]) < 0.03 && f[1] > -0.005 ? 'lace' : 'shoe'), 900, 0.75),
      strip((x, y, z, i) => ARM.has(dom(i)) ? -1 : Math.min(collar(x, y) - 1.405, 1.462 - collar(x, y)), (x, y) => 0.017 + 0.1 * (collar(x, y) - 1.42), flat('rib'), 200, { levels: 1 }),
    ];
    if (moped) return [...common,
      strip((x, y, z, i) => ARM.has(dom(i)) ? -1 : Math.min(collar(x, y) - 1.38, Math.max(1.5 - y, x + 0.35 * (y - 1.5) - 0.005)), 0, faceUV, 2000, { rough: 0.62, wrap: 0 }),
      solid(G.jetHelmet, ...HEAD, 0.0036, 'head', (x, y, z, n) => n[0] > 0.86 || (n[1] < -0.8 && y > -0.1) ? swatchUV('liner') : shellUV(x, y, z), 1300, { rough: 0.24, faceUV: true }),
      solid(G.jetRim, ...HEAD, 0.0024, 'head', flat('rim'), 700, { rough: 0.6 }),
      solid(G.jetPeak, ...HEAD, 0.0022, 'head', flat('rim'), 260, { rough: 0.4 }),
      solid(G.glasses, ...HEAD, 0.0016, 'head', flat('visor'), 420, { rough: 0.08 }),
    ];
    return [...common,
      strip((x, y, z, i) => ARM.has(dom(i)) ? -1 : Math.min(collar(x, y) - 1.395, 1.52 - collar(x, y)), 0.003, flat('liner'), 160),
      solid(G.roadHelmet, ...HEAD, 0.0034, 'head', shellUV, 1900, { rough: 0.22 }),
      solid(G.roadVisor, ...HEAD, 0.0026, 'head', flat('visor'), 420, { rough: 0.06 }),
    ];
  },
  moped: () => BUILD.street(true), road: () => BUILD.street(false),
};

// ── simplify one piece; cut its atlas seams ──
function finish(p) {
  let { pos, nrm, idx, wi, ww, rest } = p; const n0 = pos.length / 3;
  // atlas coordinates per corner, splitting vertices where a chart or colour ends
  const key = new Map(), src = [], uv = [], tri = new Uint32Array(idx.length), smoothUV = Array.from({ length: n0 }, (_, i) => p.faceUV ? null : p.uv(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]));
  for (let k = 0; k < idx.length; k += 3) {
    const t = [idx[k], idx[k + 1], idx[k + 2]];
    let c;
    if (p.faceUV) {
      const m = [0, 1, 2].map(j => (rest[t[0] * 3 + j] + rest[t[1] * 3 + j] + rest[t[2] * 3 + j]) / 3), e = [0, 1, 2].map(j => (nrm[t[0] * 3 + j] + nrm[t[1] * 3 + j] + nrm[t[2] * 3 + j]) / 3);
      const probe = p.uv(...m, e), sw = probe[1] > CHARTS.swatch[1] / ATLAS;
      c = t.map(i => sw ? probe : shellUV(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]));
    } else {
      c = t.map(i => smoothUV[i]);
      if (p.wrap) {
        // a triangle over the seam continues past the chart's end; one astride two charts takes the first
        const w = [CHARTS.torso, CHARTS.leg].find(q => c.every(e => e[0] * ATLAS >= q[0] - 1 && e[0] * ATLAS <= q[0] + q[2] + 1 && e[1] * ATLAS >= q[1] - 30 && e[1] * ATLAS <= q[1] + q[3] + 30));
        if (w) { const W0 = w[2] / ATLAS, hi = Math.max(...c.map(e => e[0])); c = c.map(e => hi - e[0] > W0 / 2 ? [e[0] + W0, e[1]] : e); }
        else if (p.tris > 1000 && Math.max(...c.map(e => e[0])) - Math.min(...c.map(e => e[0])) > 0.1) {
          const m = [0, 1, 2].map(j => (rest[t[0] * 3 + j] + rest[t[1] * 3 + j] + rest[t[2] * 3 + j]) / 3), arm = onArm(m[1], m[2]);
          c = t.map(i => (arm ? armUV : torsoUV)(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]));
          const hi = Math.max(...c.map(e => e[0])), W0 = CHARTS.torso[2] / ATLAS; if (!arm) c = c.map(e => hi - e[0] > W0 / 2 ? [e[0] + W0, e[1]] : e);
        }
      }
    }
    for (let j = 0; j < 3; j++) { const q = t[j] + '|' + c[j][0].toFixed(5) + '|' + c[j][1].toFixed(5); let v = key.get(q); if (v === undefined) { key.set(q, v = src.length); src.push(t[j]); uv.push(c[j]); } tri[k + j] = v; }
  }
  const n = src.length, P = new Float32Array(n * 3), A = new Float32Array(n * 5);
  src.forEach((s, i) => { for (let j = 0; j < 3; j++) { P[i * 3 + j] = pos[s * 3 + j]; A[i * 5 + j] = nrm[s * 3 + j]; } A[i * 5 + 3] = uv[i][0]; A[i * 5 + 4] = uv[i][1]; });
  const lod = target => target * 3 >= tri.length ? tri : MeshoptSimplifier.simplifyWithAttributes(tri, P, 3, A, 5, [0.35, 0.35, 0.35, 0.5, 0.5], null, target * 3, 0.05, [])[0];
  const hi = lod(p.tris);
  return { ...p, n, src, P, A, hi, lodOf: r => { const t = Math.max(40, Math.round(p.tris * r)); return t * 3 >= hi.length ? hi : MeshoptSimplifier.simplifyWithAttributes(hi, P, 3, A, 5, [0.25, 0.25, 0.25, 0.4, 0.4], null, t * 3, 0.1, [])[0]; } };
}

/** Sky visibility from depth maps over the sphere. */
function occlusion(parts) {
  const S = 420, R = 1.05, C = [0.62, 1.0, 0], N = 110;
  const acc = parts.map(p => new Float32Array(p.n)), tot = parts.map(p => new Float32Array(p.n));
  for (let d = 0; d < N; d++) {
    const y = 1 - 2 * (d + 0.5) / N, r = Math.sqrt(1 - y * y), a = d * 2.399963, F = [r * Math.cos(a), y, r * Math.sin(a)];
    const Rv = new T.Vector3(...F).cross(new T.Vector3(0.1, 0.9, 0.3).normalize()).normalize(), Uv = new T.Vector3().crossVectors(Rv, new T.Vector3(...F));
    const proj = (x, y2, z) => { x -= C[0]; y2 -= C[1]; z -= C[2]; return [S / 2 + (x * Rv.x + y2 * Rv.y + z * Rv.z) * S / 2 / R, S / 2 + (x * Uv.x + y2 * Uv.y + z * Uv.z) * S / 2 / R, x * F[0] + y2 * F[1] + z * F[2]]; };
    const zb = new Float32Array(S * S).fill(-9);
    for (const p of parts) {
      const q = new Float32Array(p.n * 3); for (let i = 0; i < p.n; i++) q.set(proj(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]), i * 3);
      for (let k = 0; k < p.hi.length; k += 3) {
        const [a0, b0, c0] = [p.hi[k] * 3, p.hi[k + 1] * 3, p.hi[k + 2] * 3], ax = q[a0], ay = q[a0 + 1], bx = q[b0], by = q[b0 + 1], cx = q[c0], cy = q[c0 + 1], ar = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(ar) < 1e-6) continue;
        for (let v = Math.max(0, Math.ceil(Math.min(ay, by, cy))); v <= Math.min(S - 1, Math.max(ay, by, cy)); v++) for (let u = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); u <= Math.min(S - 1, Math.max(ax, bx, cx)); u++) {
          const w1 = ((u - ax) * (cy - ay) - (v - ay) * (cx - ax)) / ar, w2 = ((bx - ax) * (v - ay) - (by - ay) * (u - ax)) / ar; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
          const z = q[a0 + 2] + w1 * (q[b0 + 2] - q[a0 + 2]) + w2 * (q[c0 + 2] - q[a0 + 2]); if (z > zb[v * S + u]) zb[v * S + u] = z;
        }
      }
    }
    // the sky is brighter than the ground
    const sky = 0.62 + 0.38 * y;
    parts.forEach((p, m) => { for (let i = 0; i < p.n; i++) {
      const c = p.A[i * 5] * F[0] + p.A[i * 5 + 1] * F[1] + p.A[i * 5 + 2] * F[2]; if (c <= 0.05) continue;
      const e = 0.007, [u, v, z] = proj(p.P[i * 3] + p.A[i * 5] * e, p.P[i * 3 + 1] + p.A[i * 5 + 1] * e, p.P[i * 3 + 2] + p.A[i * 5 + 2] * e);
      tot[m][i] += c * sky; const k = (Math.round(v) * S + Math.round(u)); if (!(zb[k] > z + 0.006)) acc[m][i] += c * sky;
    } });
  }
  return parts.map((p, m) => acc[m].map((a, i) => a / (tot[m][i] || 1)));
}

for (const name of outfits) {
  const t0 = Date.now(), parts = BUILD[name]().map(finish), ao = occlusion(parts);
  const seq = parts.map((p, i) => ({ p, ao: ao[i] }));
  const own = (p, i) => { // 0 seen by the rider, 1 torso, 2 head
    const s = p.src[i]; let trunk = 0, head = 0;
    // sleeves end a hand above the elbow: higher up they stand next to the lens and end in a torn edge
    const arm = [0, 1, 2, 3].reduce((a, j) => a + (p.wi[s * 4 + j] === I.upper_l || p.wi[s * 4 + j] === I.upper_r ? p.ww[s * 4 + j] : 0), 0);
    if (p.sleeve && arm > 0.25 && p.rest[s * 3 + 1] > EL[0] + 0.07) return 1;
    for (let j = 0; j < 4; j++) { const b = p.wi[s * 4 + j], w = p.ww[s * 4 + j]; if (b === I.torso) trunk += w; else if (b === I.head) head += w; }
    return head > 0.4 ? 2 : trunk > 0.45 ? 1 : 0;
  };
  for (const level of ['high', 'low']) {
    // First person draws the front of the index: hands, sleeves and legs. The chest, neck and head follow.
    const groups = [[], [], []], ids = new Map(), all = [];
    seq.forEach(({ p, ao }, m) => {
      const src = level === 'high' ? p.hi : p.lodOf(p.lo ?? 0.42);
      const id = i => { const k = m + ':' + i; let v = ids.get(k); if (v === undefined) { ids.set(k, v = all.length); all.push([p, i, ao[i]]); } return v; };
      for (let k = 0; k < src.length; k += 3) groups[Math.max(own(p, src[k]), own(p, src[k + 1]), own(p, src[k + 2]))].push(id(src[k]), id(src[k + 1]), id(src[k + 2]));
    });
    // each group in vertex-cache order, vertices in the order they are first used
    const index = [], order = [], place = new Map();
    for (const g of groups) {
      const local = [...new Set(g)], at = new Map(local.map((v, i) => [v, i])), tri = Uint32Array.from(g, v => at.get(v)), [map] = MeshoptEncoder.reorderMesh(tri, true, true);
      const back = new Uint32Array(local.length); map.forEach((to, from) => { if (to !== 0xffffffff) back[to] = local[from]; });
      for (const v of tri) { const o = back[v]; let k = place.get(o); if (k === undefined) { place.set(o, k = order.length); order.push(all[o]); } index.push(k); }
    }
    // Quantise: position 14 bit in a 2.2 m cube (0.13 mm), uv 13 bit, normals, occlusion and weights 6 to 5 bit.
    const n = order.length, buf = new ArrayBuffer(n * 24), dv = new DataView(buf), ORG = [-0.45, 0, -1.1], SPAN = 2.2;
    order.forEach(([p, i, o], k) => {
      const s = p.src[i], b = k * 24;
      for (let j = 0; j < 3; j++) { dv.setUint16(b + j * 2, Math.round((p.P[i * 3 + j] - ORG[j]) / SPAN * 16383), true); dv.setInt8(b + 8 + j, Math.round(p.A[i * 5 + j] * 31) * 4); }
      dv.setUint8(b + 6, Math.round(63 * Math.min(1, 0.12 + 0.95 * o ** 0.85)) * 4); dv.setUint8(b + 7, Math.round(255 * p.rough));
      dv.setUint16(b + 12, Math.round(p.A[i * 5 + 3] * 8191), true); dv.setUint16(b + 14, Math.round(p.A[i * 5 + 4] * 8191), true);
      let left = 255; for (let j = 3; j > 0; j--) { const w = Math.min(left, Math.round(p.ww[s * 4 + j] * 31) * 8); dv.setUint8(b + 20 + j, w); if (w) dv.setUint8(b + 16 + j, p.wi[s * 4 + j]); left -= w; }
      dv.setUint8(b + 20, left); dv.setUint8(b + 16, p.wi[s * 4]);
    });
    const enc = (a, c, s, mode) => Buffer.from(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(a.buffer || a), c, s, mode)).toString('base64');
    const js = `// Generated by tools/build-rider.mjs. Clothing over the CC0 Blender Studio base body.\nexport default ${JSON.stringify({ n, count: index.length, own: groups[0].length, org: ORG, span: SPAN, v: enc(buf, n, 24, 'ATTRIBUTES'), i: enc(Uint32Array.from(index), index.length, 4, 'TRIANGLES') })};\n`;
    fs.writeFileSync(new URL(`../src/sim/rider-mesh/${name}-${level}.js`, import.meta.url), js);
    console.log(name, level, n, 'vertices', index.length / 3, 'triangles', (js.length / 1024).toFixed(0) + ' kB', (gzipSync(js).length / 1024).toFixed(0) + ' kB gzip', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  if (preview) {
    const { render, VIEWS: Q } = await import(new URL('../' + preview + '/raster.mjs', import.meta.url));
    const c = { cx: .68, cy: 1.08, scale: 1.5 }, pal = [[205, 60, 50], [60, 64, 76], [225, 225, 220], [40, 40, 44], [90, 110, 160], [170, 130, 90]];
    const ms = seq.map(({ p, ao }, i) => { const col = new Float32Array(p.n * 3); for (let k = 0; k < p.n; k++) for (let j = 0; j < 3; j++) col[k * 3 + j] = pal[i % 6][j] * (0.15 + 0.95 * ao[k]); const nr = new Float32Array(p.n * 3); for (let k = 0; k < p.n; k++) for (let j = 0; j < 3; j++) nr[k * 3 + j] = p.A[k * 5 + j]; return { pos: p.P, nrm: nr, idx: p.hi, col }; });
    await render(`${preview}/out-${name}.jpg`, ms, [{ ...Q.right, ...c }, { ...Q.bq, ...c }, { ...Q.q, ...c }], 900);
  }
}
