// Honda XR650L — canvas graphics: tank stripes and "XR" lettering, side-cover slots, seat lettering
// and the speedometer dial (reference photo 3).
import * as THREE from 'three';
import { decal } from '../../core/materials.js';

const FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

/** italic-ish bold lettering with optional outline */
function letter(ctx, text, x, y, size, fill, { stroke = null, lw = 0, skew = -0.18, align = 'left', weight = '900', font = FONT, sx = 1 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  if (sx !== 1) ctx.scale(sx, 1);
  ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (stroke && lw) { ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeText(text, 0, 0); }
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** polygon from normalised points, mirrored when the bike's front is on the canvas' left (left-side decals) */
function poly(ctx, w, h, pts, fill, fwdRight) {
  ctx.beginPath();
  pts.forEach(([u, v], i) => {
    const x = (fwdRight ? u : 1 - u) * w, y = v * h;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// The tank decal covers x 0.65–0.95 m, y 0.845–1.05 m on the bike; shapes below are traced in those metres from the
// calibrated Honda side photos (hondanews 2024, 2022 and 2014 in research/_3d-references/ortho; ±3 mm estimates).
export const TANK_DECAL = { x: 0.81, y: 0.94, w: 0.33, h: 0.21 };
const tankUV = ([x, y]) => [(x - TANK_DECAL.x) / TANK_DECAL.w + 0.5, 0.5 - (y - TANK_DECAL.y) / TANK_DECAL.h];
/** the cut-letter "XR" of the 2022-on bikes, in bike metres */
const XR_X = [[0.765, 0.98], [0.8, 0.975], [0.81, 0.967], [0.83, 0.97], [0.859, 0.964], [0.816, 0.954], [0.829, 0.939], [0.862, 0.964], [0.952, 0.951], [0.934, 0.936], [0.912, 0.932], [0.942, 0.908], [0.902, 0.914], [0.877, 0.941], [0.903, 0.944], [0.908, 0.949], [0.888, 0.953], [0.853, 0.928], [0.843, 0.924], [0.8, 0.93], [0.789, 0.944], [0.757, 0.938], [0.718, 0.944], [0.78, 0.957]];
const XR_14 = [[0.756, 0.994], [0.783, 0.986], [0.792, 0.978], [0.827, 0.976], [0.892, 0.959], [0.889, 0.954], [0.867, 0.955], [0.878, 0.942], [0.852, 0.946], [0.84, 0.959], [0.828, 0.955], [0.81, 0.963], [0.782, 0.968], [0.774, 0.976], [0.726, 0.98], [0.768, 0.98]];

/**
 * Tank side graphic. scheme: { kind, secondary, accent, primary }. fwdRight = front of the bike toward +u.
 * 'white24': blue and red blocks; 'white23' / 'whiteRef': the same blocks in red and black (2022 photo);
 * 'red': black and silver sweeps of the red bikes (2014 photo).
 */
export function tankDecal(scheme, fwdRight) {
  return decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const P = (pts, col) => poly(ctx, w, h, pts.map(tankUV), col, fwdRight);
    // lettering must read normally on both sides: on the left it keeps its shape and only its place is mirrored
    const T = (pts, col, mid, line) => {
      const q = pts.map(tankUV), c = tankUV([mid, 0])[0], off = fwdRight ? 0 : 1 - 2 * c;
      ctx.beginPath(); q.forEach(([u, v], i) => (i ? ctx.lineTo((u + off) * w, v * h) : ctx.moveTo((u + off) * w, v * h))); ctx.closePath();
      if (line) { ctx.lineJoin = 'round'; ctx.strokeStyle = line; ctx.lineWidth = 9; ctx.stroke(); }
      ctx.fillStyle = col; ctx.fill();
    };
    // parts = [text, colour] runs set on one baseline; span = printed width in bike metres, measured from the font in use
    const word = (parts, x, y, size, span, mid, tilt) => {
      const [u, v] = tankUV([x, y]), c = tankUV([mid, 0])[0];
      ctx.save(); ctx.translate((fwdRight ? u : u + 1 - 2 * c) * w, v * h); ctx.rotate(tilt);
      ctx.font = `900 ${size * h}px ${FONT}`;
      const adv = parts.map(([t]) => ctx.measureText(t).width), sx = (span / TANK_DECAL.w * w) / adv.reduce((a, b) => a + b, 0);
      let run = 0;
      parts.forEach(([t, col], i) => { letter(ctx, t, run * sx, 0, size * h, col, { align: 'left', skew: -0.35, sx }); run += adv[i]; });
      ctx.restore();
    };
    if (scheme.kind === 'red') {
      P([[0.852, 1.037], [0.9, 0.99], [0.945, 0.935], [0.962, 0.916], [0.963, 0.904], [0.92, 0.882], [0.84, 0.9], [0.766, 0.914], [0.81, 0.909], [0.92, 0.9], [0.948, 0.912], [0.94, 0.925], [0.9, 0.98]], '#b9bcbf');
      P([[0.85, 1.036], [0.885, 1.01], [0.94, 0.938], [0.95, 0.913], [0.935, 0.9], [0.91, 0.896], [0.86, 0.9], [0.805, 0.913], [0.91, 0.911], [0.924, 0.917], [0.905, 0.955]], '#141414');
      P([[0.92, 0.882], [0.885, 0.868], [0.85, 0.849], [0.88, 0.877], [0.86, 0.892]], '#141414');
      P([[0.71, 0.968], [0.8, 0.949], [0.888, 0.93], [0.913, 0.922], [0.88, 0.945], [0.83, 0.947], [0.76, 0.959]], '#b9bcbf');
      T(XR_14, '#141414', 0.809, '#e9eaea');
      word([['650L', '#c3c6c9']], 0.785, 0.893, 0.075, 0.09, 0.83, 0.2);
      return;
    }
    const first = scheme.kind === 'white24' ? scheme.accent : scheme.secondary, second = scheme.kind === 'white24' ? scheme.secondary : scheme.accent;
    P([[0.809, 1.035], [0.839, 1.031], [0.8, 0.982], [0.77, 0.987]], first);
    P([[0.849, 1.029], [0.904, 1.021], [0.864, 0.973], [0.807, 0.981]], second);
    P([[0.73, 0.935], [0.76, 0.93], [0.687, 0.841], [0.666, 0.856]], first);
    P([[0.767, 0.929], [0.829, 0.92], [0.79, 0.873], [0.694, 0.841]], second);
    T(XR_X, '#1d1e1f', 0.835);
    word([['650', '#1d1e1f'], ['L', scheme.secondary]], 0.851, 0.906, 0.066, 0.09, 0.898, 0.12);
  }, { width: 1024, height: 640, key: `xr650l-tank-${scheme.kind}-${scheme.secondary}-${scheme.accent}-${fwdRight}` });
}

/** Side cover: only the two slanted slots under the seat (the stock covers carry no lettering in any Honda photo). */
export const SIDE_DECAL = { x: 0.217, y: 0.843, w: 0.16, h: 0.05 };
export function sidePanelDecal(scheme, fwdRight) {
  return decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const X = (x) => { const u = (x - SIDE_DECAL.x) / SIDE_DECAL.w + 0.5; return (fwdRight ? u : 1 - u) * w; };
    const Y = (y) => (0.5 - (y - SIDE_DECAL.y) / SIDE_DECAL.h) * h;
    ctx.lineCap = 'round'; ctx.strokeStyle = '#1c1c1e'; ctx.lineWidth = 0.0062 / SIDE_DECAL.h * h;
    for (const [a, b] of [[[0.149, 0.858], [0.207, 0.848]], [[0.227, 0.843], [0.284, 0.829]]]) { ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[1])); ctx.lineTo(X(b[0]), Y(b[1])); ctx.stroke(); }
  }, { width: 512, height: 160, key: `xr650l-side-${fwdRight}` });
}

/** White serif HONDA lettering on the seat cover sides (2009+ seats). */
export function seatDecal() {
  return decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f2f2ee';
    ctx.font = `bold ${Math.round(h * 0.78)}px "Times New Roman", Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(w / 2, h * 0.54); ctx.scale(1.25, 1);
    ctx.fillText('HONDA', 0, 0);
    ctx.restore();
  }, { width: 512, height: 108, key: 'xr650l-seat-honda' });
}

/** Rectangular XR650L clock (reference photo 3): 5–115 mph round a square scale, green km/h inside, odometer + trip. */
export const speedoAngle = (mph) => (212 - 229 * (mph - 5) / 110) * Math.PI / 180;
export function speedoFace() {
  return decal((c, w, h) => {
    c.fillStyle = '#0c1014'; c.fillRect(0, 0, w, h);
    const px = w * 0.48, py = h * 0.5;
    // distance from the pivot to the square scale line in direction a
    const box = { l: w * 0.26, r: w * 0.25, t: h * 0.27, b: h * 0.27 };
    const edge = (a) => { const dx = Math.cos(a), dy = -Math.sin(a); return Math.min(dx > 0 ? box.r / dx : box.l / -dx, dy > 0 ? box.b / dy : box.t / -dy); };
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = '#f2f2f2'; c.lineWidth = 3; c.beginPath();
    for (let v = 5; v <= 115; v += 1) { const a = speedoAngle(v), r = edge(a); c[v === 5 ? 'moveTo' : 'lineTo'](px + Math.cos(a) * r, py - Math.sin(a) * r); }
    c.stroke();
    for (let v = 5; v <= 115; v += 5) {
      const a = speedoAngle(v), r = edge(a), major = v % 10 === 5;
      c.lineWidth = major ? 5 : 3; c.beginPath(); c.moveTo(px + Math.cos(a) * r, py - Math.sin(a) * r); c.lineTo(px + Math.cos(a) * (r + (major ? 20 : 12)), py - Math.sin(a) * (r + (major ? 20 : 12))); c.stroke();
      if (major) { c.fillStyle = '#f2f2f2'; c.font = `bold 27px ${FONT}`; c.fillText(String(v), px + Math.cos(a) * (r + 46), py - Math.sin(a) * (r + 40)); }
    }
    for (let k = 20; k <= 180; k += 20) { const a = speedoAngle(k * 0.6214), r = edge(a) - 24; c.fillStyle = '#5cd25c'; c.font = `bold 16px ${FONT}`; c.fillText(String(k), px + Math.cos(a) * r, py - Math.sin(a) * r); }
    const win = (x, y, ww, hh, digits) => { const cw = ww / digits.length; [...digits].forEach((d, i) => { const last = i === digits.length - 1; c.fillStyle = last ? '#e8e8e4' : '#050505'; c.fillRect(x + i * cw + 1, y, cw - 2, hh); c.fillStyle = last ? '#111' : '#f0f0f0'; c.font = `bold ${Math.round(hh * 0.8)}px Arial`; c.fillText(d, x + i * cw + cw / 2, y + hh / 2 + 1); }); };
    win(px - 72, py - 74, 150, 32, '000742');
    win(px - 62, py + 78, 124, 32, '6384');
    c.fillStyle = '#d0d0d0'; c.font = '15px Arial'; c.fillText('TRIP', px, py + 124);
    c.fillStyle = '#f2f2f2'; c.font = `bold 26px ${FONT}`; c.fillText('mph', px + 165, py + 96);
    c.fillStyle = '#5cd25c'; c.font = 'bold 17px Arial'; c.fillText('km/h', px + 165, py + 124);
  }, { width: 512, height: 420, key: 'xr650l-speedo', transparent: false });
}

/** Indicator console face (turn, high beam, neutral) — small dark strip with coloured windows. */
export function indicatorFace() {
  return decal((c, w, h) => {
    c.fillStyle = '#101012'; c.fillRect(0, 0, w, h);
    const lamp = (x, col, txt) => { c.fillStyle = col; c.fillRect(x, h * 0.22, w * 0.2, h * 0.56); c.fillStyle = '#0a0a0a'; c.font = `bold ${h * 0.34}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x + w * 0.1, h * 0.52); };
    lamp(w * 0.06, '#2f6f36', '⇦⇨');
    lamp(w * 0.4, '#2a4fb8', 'HI');
    lamp(w * 0.74, '#38c838', 'N');
  }, { width: 256, height: 64, key: 'xr650l-indicators', transparent: false });
}

export { THREE };
