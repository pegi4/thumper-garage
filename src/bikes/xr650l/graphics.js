// Honda XR650L — canvas graphics: tank stripes, shroud "XR" graphics, side-panel "XR650L" lettering,
// and the speedometer dial (mph outer scale / km/h inner, odometer + trip windows, as in reference photo 3).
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

/**
 * Tank side graphic. scheme: { kind, secondary, accent, primary }. fwdRight = front of the bike toward +u.
 * kind 'white24' (red & blue sweep), 'white23' (red & black), 'whiteRef' (2009–22 red/black), 'red' (1990s red: white/black flash).
 */
export function tankDecal(scheme, fwdRight) {
  return decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const s1 = scheme.secondary, s2 = scheme.accent;
    if (scheme.kind === 'white24') {
      // 2024+ (press photo): slanted blue/red blocks above and below a big outlined black "XR", small red "650L"
      const P = (pts, col) => poly(ctx, w, h, pts, col, fwdRight);
      const blue = scheme.accent, red = scheme.secondary;
      // block corners traced from the calibrated 2024 press photo (decal box x 0.65–0.95 m, y 0.845–1.05 m)
      P([[0.503, 0.05], [0.607, 0.05], [0.497, 0.302], [0.383, 0.293]], blue);
      P([[0.627, 0.063], [0.83, 0.093], [0.713, 0.351], [0.51, 0.312]], red);
      P([[0.293, 0.537], [0.35, 0.537], [0.127, 0.98], [0.04, 0.917]], blue);
      P([[0.373, 0.571], [0.597, 0.6], [0.453, 0.849], [0.133, 0.98]], red);
      // very wide, flat, heavily slanted "XR" (≈ 0.23 m × 0.06 m on the real tank) with a grey drop shadow
      const xr = fwdRight ? w * 0.565 : w * 0.435;
      const xf = { align: 'center', skew: -0.34, sx: 2.35, font: '"Arial Black", Impact, sans-serif' };
      ctx.save(); ctx.globalAlpha = 0.45;
      letter(ctx, 'XR', xr - w * 0.012, h * 0.644 + h * 0.03, h * 0.42, '#5a5a5a', xf);
      ctx.restore();
      letter(ctx, 'XR', xr, h * 0.644, h * 0.42, '#141414', { ...xf, stroke: '#ffffff', lw: 8 });
      // "650L": small, dark "650" and red "L", under the R
      const lx = fwdRight ? w * 0.77 : w * 0.23; // mirrored placement (under the front letter), text itself reads normally
      letter(ctx, '650', lx - w * 0.018, h * 0.712, h * 0.1, '#1e1e1e', { align: 'center', skew: -0.3, sx: 1.6 });
      letter(ctx, 'L', lx + w * 0.07, h * 0.712, h * 0.1, red, { align: 'center', skew: -0.3, sx: 1.6 });
    } else if (scheme.kind === 'red') {
      // 90s XR650L: white + black flash sweeping back from the knee area, HONDA wordmark in white
      poly(ctx, w, h, [[1.0, 0.55], [0.55, 0.62], [0.05, 0.80], [0.02, 0.9], [0.6, 0.72], [1.0, 0.68]], '#f4f4f0', fwdRight);
      poly(ctx, w, h, [[1.0, 0.70], [0.6, 0.74], [0.04, 0.93], [0.06, 0.98], [0.62, 0.80], [1.0, 0.78]], '#151515', fwdRight);
      letter(ctx, 'HONDA', w * 0.5, h * 0.47, h * 0.24, '#f6f6f2', { align: 'center', skew: -0.12 });
    } else {
      // current white bikes: long sweep stripes from the front of the tank down/back toward the seat
      poly(ctx, w, h, [[1.0, 0.50], [0.62, 0.56], [0.0, 0.78], [0.0, 0.88], [0.64, 0.66], [1.0, 0.62]], s1, fwdRight);
      poly(ctx, w, h, [[1.0, 0.66], [0.66, 0.70], [0.0, 0.92], [0.0, 0.97], [0.67, 0.77], [1.0, 0.74]], s2, fwdRight);
      letter(ctx, 'HONDA', w * 0.5, h * 0.42, h * 0.22, s1, { align: 'center', skew: -0.12 });
      if (scheme.kind === 'whiteRef') letter(ctx, 'HONDA', w * 0.5, h * 0.42, h * 0.22, s2, { align: 'center', skew: -0.12 });
    }
  }, { width: 1024, height: 512, key: `xr650l-tank-${scheme.kind}-${scheme.secondary}-${scheme.accent}-${fwdRight}` });
}

/** Shroud graphic: big "XR" + speed stripes. */
export function shroudDecal(scheme, fwdRight) {
  return decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (scheme.kind === 'red') {
      // reference photo 1: black panel with yellow "XR" and white pin stripe
      poly(ctx, w, h, [[0.98, 0.2], [0.1, 0.42], [0.04, 0.72], [0.96, 0.52]], '#141414', fwdRight);
      poly(ctx, w, h, [[0.97, 0.56], [0.06, 0.78], [0.05, 0.83], [0.96, 0.61]], '#f2c200', fwdRight);
      const x = fwdRight ? w * 0.36 : w * 0.64;
      letter(ctx, 'XR', x, h * 0.66, h * 0.36, '#f2c200', { align: 'center', stroke: '#141414', lw: 6 });
    } else {
      poly(ctx, w, h, [[1.0, 0.30], [0.0, 0.62], [0.0, 0.74], [1.0, 0.42]], scheme.secondary, fwdRight);
      poly(ctx, w, h, [[1.0, 0.46], [0.0, 0.78], [0.0, 0.83], [1.0, 0.52]], scheme.accent, fwdRight);
      const x = fwdRight ? w * 0.42 : w * 0.58;
      letter(ctx, 'XR', x, h * 0.5, h * 0.36, scheme.secondary, { align: 'center', stroke: '#ffffff', lw: 5 });
    }
  }, { width: 512, height: 256, key: `xr650l-shroud-${scheme.kind}-${scheme.secondary}-${scheme.accent}-${fwdRight}` });
}

/** Side-panel model lettering. */
export function sidePanelDecal(scheme, fwdRight) {
  return decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // two moulded vent slots in the upper rear of the cover (decal spans x 0.12–0.48, y 0.70–0.85 on the bike)
    const slot = (u0, u1, v0, v1) => {
      const x0 = (fwdRight ? u0 : 1 - u1) * w, x1 = (fwdRight ? u1 : 1 - u0) * w;
      ctx.fillStyle = '#2a2a2c'; ctx.beginPath();
      const r = (v1 - v0) * h / 2;
      ctx.moveTo(x0 + r, v0 * h); ctx.lineTo(x1 - r, v0 * h); ctx.arc(x1 - r, (v0 + v1) * h / 2, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(x0 + r, v1 * h); ctx.arc(x0 + r, (v0 + v1) * h / 2, r, Math.PI / 2, 1.5 * Math.PI); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(x0 + r, v1 * h - 1.5, x1 - x0 - 2 * r, 1.5);
    };
    slot(0.03, 0.28, 0.03, 0.075); slot(0.32, 0.58, 0.06, 0.105);
    if (scheme.kind === 'white24') return;
    ctx.save(); ctx.translate(0, h * 0.35); ctx.scale(1, 0.55);
    const red = scheme.kind === 'red' ? '#c8102e' : scheme.secondary;
    const dark = scheme.kind === 'red' ? '#141414' : scheme.accent;
    letter(ctx, 'XR', w * 0.08, h * 0.62, h * 0.5, red, { skew: -0.2 });
    letter(ctx, '650L', w * 0.43, h * 0.62, h * 0.4, dark, { skew: -0.2 });
    ctx.fillStyle = red;
    ctx.fillRect(w * 0.08, h * 0.72, w * 0.84, h * 0.06);
    ctx.restore();
  }, { width: 1024, height: 448, key: `xr650l-side-${scheme.kind}-${scheme.secondary}-${scheme.accent}-${fwdRight}` });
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

/** Speedometer face like the real XR650L clock (photo 3): 0–85 mph outer, km/h inner, odo + trip. */
export function speedoFace() {
  return decal((c, S) => {
    c.fillStyle = '#0a0a0b'; c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2);
    const a0 = -220 * Math.PI / 180, a1 = 40 * Math.PI / 180;
    const ang = (v, max) => a0 + (a1 - a0) * (v / max);
    // outer mph scale 0..85 (labels every 10 from 5)
    for (let v = 0; v <= 85; v += 2.5) {
      const a = ang(v, 85), major = v % 10 === 5, mid = v % 5 === 0;
      c.strokeStyle = '#f2f2f2'; c.lineWidth = major ? 6 : mid ? 4 : 2;
      const r0 = major ? 196 : mid ? 205 : 212;
      c.beginPath(); c.moveTo(Math.cos(a) * 228, Math.sin(a) * 228); c.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); c.stroke();
      if (major) {
        c.fillStyle = '#f2f2f2'; c.font = `bold 34px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(v), Math.cos(a) * 166, Math.sin(a) * 166);
      }
    }
    // inner km/h scale (green/red digits as on the real dial)
    for (let k = 20; k <= 130; k += 20) {
      const v = k * 0.6214, a = ang(v, 85);
      c.fillStyle = k >= 120 ? '#ff5a3a' : '#5cd25c'; c.font = `bold 20px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(k), Math.cos(a) * 128, Math.sin(a) * 128);
      c.strokeStyle = c.fillStyle; c.lineWidth = 3;
      c.beginPath(); c.moveTo(Math.cos(a) * 146, Math.sin(a) * 146); c.lineTo(Math.cos(a) * 140, Math.sin(a) * 140); c.stroke();
    }
    // odometer + trip windows
    const win = (x, y, w, h, digits, red) => {
      c.fillStyle = '#1b1b1d'; c.fillRect(x, y, w, h);
      c.strokeStyle = '#555'; c.lineWidth = 2; c.strokeRect(x, y, w, h);
      const n = digits.length, cw = w / n;
      for (let i = 0; i < n; i++) {
        c.fillStyle = red && i === n - 1 ? '#c81818' : '#0d0d0d';
        c.fillRect(x + i * cw + 2, y + 3, cw - 4, h - 6);
        c.fillStyle = '#f0f0f0'; c.font = `bold ${Math.round(h * 0.7)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(digits[i], x + i * cw + cw / 2, y + h / 2 + 1);
      }
    };
    win(-95, -55, 190, 42, '007428', true);
    win(-70, 95, 120, 34, '0384', false);
    c.fillStyle = '#d0d0d0'; c.font = `16px Arial`; c.textAlign = 'center';
    c.fillText('TRIP', -10, 150);
    c.font = `bold 30px ${FONT}`; c.fillText('mph', 120, 150);
    c.font = `16px Arial`; c.fillText('km/h', 120, 172);
  }, { width: 512, height: 512, key: 'xr650l-speedo', transparent: false });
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
