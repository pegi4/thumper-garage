// Canvas-texture graphics for the XR650R (shroud lettering, tank wordmark, side-panel trim).
import { decal } from '../../core/materials.js';

function italicText(c, text, x, y, size, fill, stroke, strokeW = 0, skew = -0.22) {
  c.save();
  c.translate(x, y);
  c.transform(1, 0, skew, 1, 0, 0);
  c.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  c.textBaseline = 'alphabetic';
  if (stroke && strokeW) { c.lineJoin = 'round'; c.lineWidth = strokeW; c.strokeStyle = stroke; c.strokeText(text, 0, 0); }
  c.fillStyle = fill;
  c.fillText(text, 0, 0);
  c.restore();
}

/** Decal frame of the shroud graphic in bike side-view coordinates (rot 0) — see bodywork.js skinDecal call. */
export const SHROUD_FRAME = { cx: 0.97, cy: 0.84, w: 0.34, h: 0.32 };

/** Radiator-shroud graphic, traced from the calibrated Honda studio photo and a close-up of a 2003 bike:
 * a black band runs along the top edge of the shroud behind a wide, very italic "XR" (silver with a black
 * keyline on the standard scheme, yellow on the 2000–02 one) with a small white "650R" under its front half;
 * below it two black blades sweep from the front edge down and back over the moulded air scoop, split by a
 * red pinstripe. Everything is drawn in bike coordinates (x fwd, y up, metres) through the decal frame, so
 * the shapes sit where they are on the real shroud; on the left side the shapes mirror fore/aft but the
 * lettering still reads left-to-right. */
export function shroudDecal(C, side, scheme = 0) {
  const F = SHROUD_FRAME;
  const W = 1024, H = Math.round(1024 * F.h / F.w);
  return decal((c, w, h) => {
    c.clearRect(0, 0, w, h);
    const X = (x) => (side > 0 ? (x - (F.cx - F.w / 2)) : ((F.cx + F.w / 2) - x)) / F.w * w;
    const Y = (y) => ((F.cy + F.h / 2) - y) / F.h * h;
    const ink = C.accent || '#111111';
    const path = (cmds) => {
      c.beginPath();
      for (const [op, ...a] of cmds) {
        if (op === 'M') c.moveTo(X(a[0]), Y(a[1]));
        else if (op === 'L') c.lineTo(X(a[0]), Y(a[1]));
        else if (op === 'C') c.bezierCurveTo(X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), X(a[4]), Y(a[5]));
        else if (op === 'Q') c.quadraticCurveTo(X(a[0]), Y(a[1]), X(a[2]), Y(a[3]));
      }
      c.closePath();
    };
    c.fillStyle = ink;
    // top band behind the lettering: rounded rear end at the tank-boss bolt, runs off the front edge
    path([['M', 0.905, 0.962], ['C', 0.97, 0.962, 1.05, 0.95, 1.1, 0.935], ['L', 1.16, 0.915], ['L', 1.16, 0.858],
      ['C', 1.08, 0.86, 1.0, 0.875, 0.93, 0.9], ['C', 0.892, 0.912, 0.878, 0.95, 0.905, 0.962]]);
    c.fill();
    // upper (thin) blade: from under "650R" back and down to a sharp tip over the scoop
    path([['M', 1.16, 0.848], ['C', 1.06, 0.85, 0.97, 0.835, 0.885, 0.79], ['C', 0.975, 0.818, 1.07, 0.828, 1.16, 0.826]]);
    c.fill();
    // lower (thick) blade: sweeps from the front edge down and back to the rear-bottom of the scoop
    path([['M', 1.16, 0.816], ['C', 1.07, 0.818, 0.98, 0.8, 0.93, 0.77], ['C', 0.9, 0.752, 0.87, 0.73, 0.84, 0.705],
      ['C', 0.9, 0.72, 0.96, 0.738, 1.0, 0.752], ['C', 1.06, 0.772, 1.11, 0.778, 1.16, 0.776]]);
    c.fill();
    // lettering: wide, flat, heavily slanted "XR" along the band, baseline falling slightly to the front
    const rearPt = [0.912, 0.919], frontPt = [1.112, 0.886];
    const a = side > 0 ? rearPt : frontPt, bpt = side > 0 ? frontPt : rearPt;
    const x0 = X(a[0]), y0 = Y(a[1]), x1 = X(bpt[0]), y1 = Y(bpt[1]);
    const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
    const capH = 0.029 / F.h * h;
    const drawText = (txt, px, py, height, length, fill, stroke, strokeW, weight = 900) => {
      c.save();
      c.translate(px, py); c.rotate(ang);
      c.font = `${weight} ${height * 1.36}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      const tw = c.measureText(txt).width;
      c.transform(length / tw, 0, -0.55, 1, 0, 0); // stretch to length + strong forward slant
      c.textBaseline = 'alphabetic';
      if (stroke) { c.lineJoin = 'round'; c.lineWidth = strokeW * tw / length; c.strokeStyle = stroke; c.strokeText(txt, 0, 0); }
      c.fillStyle = fill; c.fillText(txt, 0, 0);
      c.restore();
    };
    const xrFill = scheme === 1 ? '#ffd21c' : '#d4d7da';
    drawText('XR', x0, y0, capH, len, xrFill, scheme === 1 ? '#000000' : '#2b2d30', capH * 0.12);
    // small white "650R" under the front half of the XR
    const t = 0.45, sub = side > 0 ? [0.995, 0.875] : [1.085, 0.861];
    drawText('650R', X(sub[0]), Y(sub[1]), capH * 0.42, len * t, '#f4f4f4', null, 0, 800);
  }, { width: W, height: H, key: `xr650r:shroud3:${side}:${C.accent}:${scheme}` });
}

/** Tank-side graphic: dark-grey band with a black keyline running parallel to the seat nose (factory 2000s
 * scheme). Drawn for the right side, decal frame rotated to rise towards the front. */
export function tankDecal(side, C) {
  return decal((c, w, h) => {
    c.clearRect(0, 0, w, h);
    if (side < 0) { c.translate(w, 0); c.scale(-1, 1); }
    c.fillStyle = '#55585e';
    c.beginPath();
    c.moveTo(w * 0.0, h * 0.42); c.lineTo(w * 1.0, h * 0.06); c.lineTo(w * 1.0, h * 0.42); c.lineTo(w * 0.1, h * 0.7);
    c.closePath(); c.fill();
    c.fillStyle = C.accent || '#111';
    c.beginPath();
    c.moveTo(w * 0.12, h * 0.76); c.lineTo(w * 1.0, h * 0.5); c.lineTo(w * 1.0, h * 0.66); c.lineTo(w * 0.42, h * 0.86);
    c.closePath(); c.fill();
  }, { width: 512, height: 256, key: `xr650r:tank2:${side}:${C.accent}` });
}

/** "HONDA" wordmark moulded/printed on the seat-cover side (dark, low-contrast as on the factory cover). */
export function seatDecal(side) {
  return decal((c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.save();
    c.font = `700 ${h * 0.72}px "Times New Roman", Georgia, serif`;
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(40,40,44,0.85)';
    c.strokeStyle = 'rgba(160,160,165,0.55)'; c.lineWidth = h * 0.04;
    const tw = c.measureText('HONDA').width;
    c.translate((w - tw) / 2, h * 0.55);
    c.strokeText('HONDA', 0, 0); c.fillText('HONDA', 0, 0);
    c.restore();
  }, { width: 512, height: 96, key: `xr650r:seat:${side}` });
}
