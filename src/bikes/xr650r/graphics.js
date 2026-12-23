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
export const SHROUD_FRAME = { cx: 0.975, cy: 0.84, w: 0.36, h: 0.32 };
/** Tank graphic frame, same convention. */
export const TANK_FRAME = { cx: 0.77, cy: 0.91, w: 0.26, h: 0.26 };
/** Shroud vent: triangle (x, y), counter-clockwise, from the studio photo / OM 2007 line drawings. */
export const VENT = [[0.888, 0.852], [0.987, 0.892], [0.893, 0.928]];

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
    if (scheme === 1) { shroud2000(c, X, Y, side, path, w / F.w); return; }
    c.fillStyle = ink;
    // vent opening: black depth behind the pocket (rounded corners)
    c.save(); c.lineJoin = 'round'; c.fillStyle = '#0b0b0c'; c.strokeStyle = '#0b0b0c';
    path([['M', 0.899, 0.866], ['L', 0.971, 0.893], ['L', 0.902, 0.916]]); c.fill(); c.lineWidth = 0.013 / F.w * w; c.stroke();
    c.restore(); c.fillStyle = ink;
    // top band behind the lettering: from the upper bolt down to the front corner
path([['M', 0.898, 0.965], ['L', 0.985, 0.957], ['L', 1.055, 0.932], ['L', 1.104, 0.9], ['Q', 1.112, 0.889, 1.1, 0.884], ['L', 1.055, 0.884], ['L', 0.915, 0.926], ['C', 0.893, 0.935, 0.886, 0.957, 0.898, 0.965]]);
    c.fill();
    // black arrow under the band; the white "650R" runs along its upper edge
    path([['M', 0.995, 0.895], ['L', 1.09, 0.868], ['L', 1.1, 0.861], ['L', 1.03, 0.842], ['L', 1.0, 0.819], ['L', 0.885, 0.834], ['L', 0.96, 0.843], ['L', 1.015, 0.858], ['L', 1.0, 0.868]]);
    c.fill();
    // lettering: wide, flat, heavily slanted "XR" along the band, baseline falling slightly to the front
    const rearPt = [0.918, 0.936], frontPt = [1.093, 0.888];
    const a = side > 0 ? rearPt : frontPt, bpt = side > 0 ? frontPt : rearPt;
    const x0 = X(a[0]), y0 = Y(a[1]), x1 = X(bpt[0]), y1 = Y(bpt[1]);
    const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
    const capH = 0.027 / F.h * h;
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
    const t = 0.45, sub = side > 0 ? [1.002, 0.881] : [1.085, 0.858];
    drawText('650R', X(sub[0]), Y(sub[1]), capH * 0.42, len * t, '#f4f4f4', null, 0, 800);
  }, { width: W, height: H, key: `xr650r:shroud5:${side}:${C.accent}:${scheme}` });
}

/** 2000-2002 shroud graphic, traced from the 2002 side photo (2.06 mm/px, photo estimate): three black slashes that carry
 * on from the tank, a stacked black "X" over "R" with yellow outlines, and a white HONDA. */
function shroud2000(c, X, Y, side, path, pxm) {
  const poly = (pts) => { path(pts.map(([x, y], i) => [i ? 'L' : 'M', x, y])); c.fill(); };
  c.fillStyle = '#0d0d0e';
  poly([[0.86, 0.968], [0.937, 0.949], [1.08, 0.905], [1.112, 0.886], [1.086, 0.832], [1.05, 0.81], [0.89, 0.852], [0.95, 0.882], [0.9, 0.93]]);
  poly([[0.8, 0.842], [0.89, 0.844], [1.045, 0.799], [1.018, 0.762], [0.8, 0.82]]);
  poly([[0.8, 0.808], [1.008, 0.751], [0.985, 0.725], [0.9, 0.742], [0.8, 0.77]]);
  const ang = -0.23; // the lines fall towards the front
  const text = (t, x0, x1, y, capH, font, fill, stroke, lw, skew) => { // (x0, x1) = rear and front end of the baseline, y at its middle
    c.save();
    c.translate(X((x0 + x1) / 2), Y(y)); c.rotate(side > 0 ? -ang : ang);
    c.font = font(capH * pxm * 1.38);
    const k = (x1 - x0) * pxm / c.measureText(t).width;
    c.transform(k, 0, skew, 1, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    if (stroke) { c.lineJoin = 'miter'; c.miterLimit = 3; c.lineWidth = lw * pxm; c.strokeStyle = stroke; c.strokeText(t, 0, 0); }
    c.fillStyle = fill; c.fillText(t, 0, 0);
    c.restore();
  };
  const black = (px) => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  text('X', 0.915, 1.055, 0.9, 0.03, black, '#0d0d0e', '#f2cf1d', 0.0045, -0.35);
  text('R', 0.955, 1.055, 0.862, 0.03, black, '#0d0d0e', '#f2cf1d', 0.0045, -0.35);
  text('HONDA', 0.945, 1.055, 0.829, 0.014, (px) => `900 ${px}px "Rockwell", "Times New Roman", Georgia, serif`, '#f4f4f2', null, 0, 0);
}

/** Tank-side graphic traced from the studio photo: two grey shards and a black one that run forward under the shroud. */
export function tankDecal(side, C, scheme = 0) {
  const F = TANK_FRAME;
  return decal((c, w, h) => {
    c.clearRect(0, 0, w, h);
    const X = (x) => (side > 0 ? (x - (F.cx - F.w / 2)) : ((F.cx + F.w / 2) - x)) / F.w * w;
    const Y = (y) => ((F.cy + F.h / 2) - y) / F.h * h;
    const poly = (pts, fill) => { c.fillStyle = fill; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.closePath(); c.fill(); };
    if (scheme === 1) { // 2000-2002: four black slashes across the flank (2002 side photo, estimate)
      poly([[0.782, 1.018], [0.815, 1.03], [0.9, 0.975], [0.9, 0.925], [0.752, 0.98]], '#0d0d0e');
      poly([[0.742, 0.971], [0.9, 0.9], [0.9, 0.85], [0.696, 0.933]], '#0d0d0e');
      poly([[0.685, 0.924], [0.86, 0.846], [0.85, 0.796], [0.68, 0.866], [0.659, 0.902]], '#0d0d0e');
      poly([[0.688, 0.852], [0.84, 0.8], [0.83, 0.782], [0.717, 0.788]], '#0d0d0e');
      return;
    }
    poly([[0.803, 1.012], [0.9, 0.976], [0.9, 0.944], [0.842, 0.948]], '#6d7178');
    poly([[0.722, 0.963], [0.81, 0.947], [0.88, 0.937], [0.84, 0.93], [0.8, 0.907], [0.758, 0.914]], '#6d7178');
    poly([[0.8, 0.907], [0.842, 0.931], [0.89, 0.938], [0.87, 0.898]], C.accent || '#111');
  }, { width: 640, height: 640, key: `xr650r:tank4:${side}:${C.accent}:${scheme}` });
}

/** "HONDA" wordmark moulded/printed on the seat-cover side (dark, low-contrast as on the factory cover). */
export function seatDecal(side, scheme = 0) {
  return decal((c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.save();
    if (scheme === 1) { // white-outlined "650R" (2000-2002 photos)
      c.font = `900 ${h * 0.92}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      c.textBaseline = 'middle'; c.lineJoin = 'round';
      const kw = w * 0.9 / c.measureText('650R').width;
      c.translate(w * 0.06, h * 0.52); c.transform(kw, 0, -0.25, 1, 0, 0);
      c.strokeStyle = '#f3f3f0'; c.lineWidth = h * 0.13; c.strokeText('650R', 0, 0);
      c.fillStyle = '#c5121f'; c.fillText('650R', 0, 0);
      c.restore(); return;
    }
    c.font = `900 ${h * 0.86}px "Rockwell", "Times New Roman", Georgia, serif`;
    c.textBaseline = 'middle';
    c.fillStyle = '#4a3034';
    c.strokeStyle = '#4a3034'; c.lineWidth = h * 0.035;
    const tw = c.measureText('HONDA').width, k = w * 0.94 / tw;
    c.translate(w * 0.03, h * 0.55); c.scale(k, 1);
    c.strokeText('HONDA', 0, 0); c.fillText('HONDA', 0, 0);
    c.restore();
  }, { width: 512, height: 96, key: `xr650r:seat5:${side}:${scheme}` });
}
