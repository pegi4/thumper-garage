// DR650SE graphics: canvas-drawn decals for the tank shrouds and side covers, per colour scheme.
// Canvas X = forward along the bike for the right side; `mirror` flips the artwork (not the text)
// for the left side so the graphic stays symmetric while lettering still reads correctly.
import { decal } from '../../core/materials.js';

const FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

function italicText(ctx, text, x, y, size, { fill = '#fff', stroke = null, lw = 0, skew = -0.22, weight = '900', spacing = 0, align = 'left' } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = align;
  if (spacing) { try { ctx.letterSpacing = `${spacing}px`; } catch { /* older canvas */ } }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(text, 0, 0); }
  ctx.fillStyle = fill; ctx.fillText(text, 0, 0);
  ctx.restore();
}

function para(ctx, x0, y0, x1, y1, lean, h) {
  // parallelogram from (x0,y0)-(x1,y1) baseline, height h, leaning forward by `lean`
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1 + lean, y1 - h); ctx.lineTo(x0 + lean, y0 - h); ctx.closePath();
}

/** Suzuki "S" emblem, centred at (cx, cy), height h: one closed outline with point symmetry. */
function sEmblem(ctx, cx, cy, h, color) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(h / 111, h / 111); ctx.translate(-50, -55.5);
  ctx.fillStyle = color; ctx.beginPath();
  [[50, 0], [0, 34], [65, 78], [50, 88], [17, 66], [0, 77], [50, 111], [100, 77], [35, 33], [50, 23], [83, 45], [100, 34]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/**
 * Camouflage-and-letters graphic of the current model, traced off the right-side CGI: [u, v] are pixels of the traced
 * crop, 4368 px/m, u forward; the decal plane spans x 0.70…1.10, y 0.78…0.98. On the left the camouflage and the blade are
 * mirrored while "DR" and "DUAL SPORT" keep reading from the left (no photo shows that side of this graphic: an estimate).
 */
function camoDR(ctx, art, mirror, { camo, ink, blade }) {
  const X = (u) => ((633 + u / 4.8) / 910 - 0.7) * 2560, Y = (v) => (0.98 - (880 - v / 4.8) / 907) * 2560;
  const poly = (pts) => { ctx.beginPath(); pts.forEach(([u, v], i) => (i ? ctx.lineTo(X(u), Y(v)) : ctx.moveTo(X(u), Y(v)))); ctx.closePath(); };
  const fill = (color, pts) => { ctx.fillStyle = color; poly(pts); ctx.fill(); };
  const hatch = (color, pts) => {
    const us = pts.map((p) => p[0]), v0 = Math.min(...pts.map((p) => p[1])), v1 = Math.max(...pts.map((p) => p[1])), lean = 0.45 * (v1 - v0);
    ctx.save(); poly(pts); ctx.clip();
    for (let u = Math.min(...us) - lean; u < Math.max(...us); u += 25) fill(color, [[u, v0], [u + 13, v0], [u + 13 + lean, v1], [u + lean, v1]]);
    ctx.restore();
  };
  const D = [[350, 200], [845, 268], [925, 333], [640, 477], [230, 428], [305, 362], [445, 297], [612, 320], [460, 402], [530, 408], [742, 305], [418, 262]];
  const R = [[1072, 298], [1350, 340], [1435, 408], [1300, 462], [1435, 580], [1210, 550], [1100, 443], [1285, 380], [1160, 362], [880, 507], [700, 483]];
  const strip = [[10, 535], [100, 488], [750, 570], [665, 612]];
  art(() => {
    fill(camo, [[172, 347], [235, 282], [350, 180], [385, 95], [480, 135], [670, 165], [795, 180], [820, 155], [785, 125], [1250, 208], [1555, 460], [1440, 625], [1250, 820], [1220, 812], [1145, 740], [1035, 755], [865, 702], [790, 645], [720, 580], [685, 560], [480, 512], [145, 470]]);
    fill(camo, strip);
    for (const h of [[[385, 95], [430, 38], [560, 110], [790, 150], [795, 180], [670, 165], [480, 135]], [[235, 282], [345, 145], [350, 180]], [[515, 595], [640, 612], [600, 658]]]) hatch(camo, h);
    for (const h of [[[480, 512], [700, 512], [780, 545], [900, 565], [1030, 498], [1075, 545], [1000, 698], [900, 610], [800, 640], [720, 580]], [[1040, 725], [1100, 680], [1200, 722], [1360, 620], [1425, 640], [1250, 740], [1215, 808], [1150, 790], [1145, 740]], [[1395, 515], [1510, 520], [1460, 575]], ...(mirror ? [] : [[[875, 285], [940, 250], [1025, 262], [910, 312]]])]) hatch(ink, h);
    fill(blade, [[715, 48], [1430, 180], [1622, 355], [1574, 442], [1270, 190], [770, 98]]);
  });
  // left: sheared so that the letters rise towards the rear, parallel to the mirrored blade
  const place = mirror ? ([u, v]) => [0.9 * u + 150, v - 0.274 * (u - 900)] : (p) => p;
  if (!mirror) fill(ink, [[172, 347], [305, 362], [230, 428], [145, 470], [60, 470]]); // the D runs out into the black panel
  fill(ink, D.map(place)); fill(ink, R.map(place));
  ctx.save();
  ctx.translate(X(mirror ? 1786 - 640 : 98), Y(mirror ? 588 : 527)); ctx.transform(1, mirror ? -0.126 : 0.126, -0.35, 1, 0, 0);
  ctx.font = `900 24px ${FONT}`;
  const m = ctx.measureText?.('DUAL SPORT')?.width || 340; ctx.scale(340 / m, 1);
  ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic'; ctx.fillText('DUAL SPORT', 0, 0);
  ctx.restore();
}

/** Tank-shroud graphic for scheme `idx`. Canvas 1024 × 512 ≈ 0.42 × 0.21 m. */
export function shroudDecal(idx, scheme, mirror) {
  const sec = scheme.secondary, acc = scheme.accent;
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const art = (fn) => { ctx.save(); if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); } fn(); ctx.restore(); };
    switch (idx) {
      case 1: // red / grey slashes (reference photo 1)
        art(() => {
          ctx.fillStyle = acc; para(ctx, 360, 470, 640, 470, 170, 210); ctx.fill();
          ctx.fillStyle = sec; para(ctx, 560, 470, 840, 470, 170, 300); ctx.fill();
          ctx.fillStyle = '#1a1a1a'; para(ctx, 600, 462, 800, 462, 150, 30); ctx.fill();
          ctx.strokeStyle = '#d9d9d9'; ctx.lineWidth = 6; para(ctx, 250, 480, 900, 480, 190, 330); ctx.stroke();
        });
        italicText(ctx, 'DR650', mirror ? 394 : 300, 300, 92, { fill: '#e8e8e8', align: 'left' });
        break;
      case 2: // orange outlined DR (reference photo 2)
        // the stroked letters must not be mirrored on the left (that reversed them to "ЯD"): keep the glyphs, reverse
        // only the italic lean with a shear so the graphic still leans forward on both sides
        ((fn) => { ctx.save(); if (mirror) ctx.transform(1, 0, 0.593, 1, -0.593 * 440, 0); fn(); ctx.restore(); })(() => {
          ctx.lineWidth = 26; ctx.strokeStyle = sec; ctx.lineJoin = 'miter';
          // stylised "D"
          ctx.beginPath(); ctx.moveTo(250, 440); ctx.lineTo(330, 170); ctx.lineTo(520, 170); ctx.lineTo(560, 220); ctx.lineTo(500, 440); ctx.closePath(); ctx.stroke();
          // stylised "R"
          ctx.beginPath(); ctx.moveTo(560, 440); ctx.lineTo(640, 170); ctx.lineTo(860, 170); ctx.lineTo(820, 300); ctx.lineTo(700, 310); ctx.lineTo(820, 440); ctx.stroke();
          ctx.fillStyle = sec; para(ctx, 660, 300, 880, 300, 40, 60); ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
          ctx.fillStyle = acc; para(ctx, 260, 500, 900, 500, 30, 18); ctx.fill();
        });
        break;
      case 3: // blue "S" emblem (reference photo 3)
        art(() => {
          ctx.fillStyle = acc; para(ctx, 200, 470, 880, 470, 120, 18); ctx.fill();
          ctx.fillStyle = sec; para(ctx, 260, 430, 860, 430, 110, 12); ctx.fill();
        });
        sEmblem(ctx, 560, 250, 300, sec);
        italicText(ctx, 'DR650SE', mirror ? 534 : 220, 400, 60, { fill: '#dfe3ea' });
        break;
      case 4: // white: blue + red stripes
        art(() => {
          ctx.fillStyle = sec; para(ctx, 140, 470, 900, 470, 220, 90); ctx.fill();
          ctx.fillStyle = acc; para(ctx, 140, 360, 900, 360, 210, 30); ctx.fill();
        });
        italicText(ctx, 'DR650', mirror ? 450 : 280, 450, 80, { fill: '#ffffff' });
        break;
      case 5: // 2027 Champion Yellow: black DR block letters, blue swoosh
        camoDR(ctx, art, mirror, { camo: '#101010', ink: scheme.primary, blade: acc });
        break;
      default: // current Solid Black: warm-grey camouflage with black DR letters and the yellow blade (2027 CGI)
        camoDR(ctx, art, mirror, { camo: '#584e4f', ink: '#0d0d0e', blade: '#f4ee00' });
    }
  }, { width: 1024, height: 512, key: `dr650se:shroud:${idx}:${mirror ? 'L' : 'R'}` });
}

/** Side-cover model name in the dish under the seat. Canvas 512 × 128 ≈ 0.112 × 0.028 m. */
export function sideCoverDecal(idx) {
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    const txt = idx === 0 || idx === 5 ? '650' : 'DR650SE', fill = idx === 5 ? '#f3c300' : idx === 4 ? '#333333' : '#a9acb0';
    fitText(ctx, txt, W, H, txt === '650' ? 330 : 440, 88, { fill, skew: -0.3 });
  }, { width: 512, height: 128, key: `dr650se:side2:${idx}` });
}

/** Text centred on the canvas and stretched to `w` × `size` px, so its real length does not depend on the installed font. */
function fitText(ctx, text, W, H, w, size, { fill, skew = 0 }) {
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText?.(text)?.width || w;
  ctx.translate(W / 2, H / 2 + size * 0.36); ctx.transform(1, 0, skew, 1, 0, 0); ctx.scale(w / m, 1);
  ctx.fillStyle = fill; ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Small tank emblem. */
export function tankEmblem(scheme, idx) {
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    sEmblem(ctx, 64, 64, 110, idx === 5 || idx === 4 ? '#c8102e' : '#d21c24');
  }, { width: 128, height: 128, key: `dr650se:emblem:${idx}` });
}

/** White SUZUKI on the seat skirt (every photo of this generation). Canvas 1024 × 256 ≈ 0.206 × 0.0515 m. */
export function seatDecal() {
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    fitText(ctx, 'SUZUKI', W, H, 985, 215, { fill: '#e9e9e9', skew: -0.06 });
  }, { width: 1024, height: 256, key: 'dr650se:seat2' });
}

/** Silver "S" on the headlamp cowl. */
export function cowlEmblem() {
  return decal((ctx, W, H) => { ctx.clearRect(0, 0, W, H); sEmblem(ctx, 64, 64, 112, '#c9ccd0'); }, { width: 128, height: 128, key: 'dr650se:cowlS2' });
}

/** Cast "SUZUKI" script on the crank-end cap (dark lettering on bare alloy). */
export function suzukiScript() {
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    italicText(ctx, 'SUZUKI', 22, H * 0.74, H * 0.6, { fill: 'rgba(40,42,46,0.85)', spacing: 2, skew: -0.12 });
  }, { width: 384, height: 128, key: 'dr650se:suzukiScript' });
}
