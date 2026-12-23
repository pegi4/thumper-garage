// NX650 Dominator graphics (canvas decals) per colour scheme.
import { decal } from '../../core/materials.js';

// The brush lettering of the "Dominator" script, traced as strokes [x, y] off a 10× enlargement of the 1991 M side photo
// (1 unit = 0.337 mm on the bike, y down, estimate). Each stroke: width, then its points.
const SCRIPT = [
  [21, [208, 180], [190, 232], [160, 284]], [19, [152, 180], [212, 184], [252, 200], [250, 226], [214, 258], [162, 276]], // D
  [16, [276, 216], [256, 240], [256, 270], [276, 266], [294, 240], [288, 218], [270, 220]], // o
  [16, [322, 224], [300, 288]], [14, [312, 254], [344, 230], [328, 288]], [14, [336, 258], [372, 234], [352, 294]], // m
  [15, [398, 240], [378, 288], [346, 326]], [10, [446, 192], [420, 218]], // i
  [15, [420, 238], [398, 300]], [14, [408, 268], [444, 244], [426, 304]], // n
  [15, [502, 256], [472, 258], [452, 286], [462, 306], [490, 276]], [15, [506, 252], [486, 314]], // a
  [17, [570, 208], [540, 268], [508, 340]], [13, [512, 240], [564, 238], [624, 250]], // t, set close to the a so the word reads as one
  [16, [570, 260], [546, 286], [548, 316], [572, 310], [590, 282], [582, 260], [564, 264]], // o
  [16, [630, 264], [602, 338]], [14, [614, 296], [646, 268], [678, 284]], // r
];
/** Draw the script centred at the origin, k px per unit. Strokes keep their width and run out in a point. */
function drawScript(ctx, k, fill, edge) {
  const path = ([w0, ...p], grow) => {
    const w = w0 * 1.15;
    const L = [], R = [];
    p.forEach((q, i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const h = (i === p.length - 1 ? 0.22 : i ? 0.5 : 0.42) * w + grow, nx = (-(b[1] - a[1]) / l) * h, ny = ((b[0] - a[0]) / l) * h;
      const e = i === 0 ? -grow : i === p.length - 1 ? grow : 0, ex = ((b[0] - a[0]) / l) * e, ey = ((b[1] - a[1]) / l) * e;
      L.push([q[0] + nx + ex, q[1] + ny + ey]); R.unshift([q[0] - nx + ex, q[1] - ny + ey]);
    });
    ctx.beginPath(); [...L, ...R].forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, (x - 428) * k, (y - 262) * k)); ctx.closePath(); ctx.fill();
  };
  if (edge) { ctx.fillStyle = edge; for (const st of SCRIPT) path(st, 8); }
  ctx.fillStyle = fill; for (const st of SCRIPT) path(st, 0);
}

export function makeDecals(mat) {
  if (typeof document === 'undefined') return {};
  const ci = mat.colorIndex;
  const sch = mat.scheme;
  const scriptCol = ci === 0 ? '#f3c531' : ci === 1 ? '#15161c' : '#d9ab3e';
  const scriptEdge = ci === 2 ? '#3a2a08' : ci === 1 ? null : '#1b1f3a';
  const out = {};

  // fit a line of text to `w` × `h` px, centred at the origin
  const fit = (ctx, text, w, h, font, edge, fill, stroke) => {
    ctx.font = font(100); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.save(); ctx.scale(w / Math.max(1, ctx.measureText(text).width), h / 72);
    if (stroke) { ctx.lineWidth = edge; ctx.strokeStyle = stroke; ctx.strokeText(text, 0, 0); }
    ctx.fillStyle = fill; ctx.fillText(text, 0, 0); ctx.restore();
  };
  // cowl flank: script over a broad band, a thin white gap and a second band brushed out at the rear, all cut along
  // the front edge of the cowl flap. Read off the 1991 M photo (blue / navy) and the white / teal one (orange / pink).
  // The plane spans x 0.92–1.17, y 0.73–0.90 on the cowl; points below are in those metres.
  // `mir`: left-side version — the decal plane is turned round there, so the bands are drawn mirrored while the script
  // still reads
  const flank = (mir) => decal((ctx, w, h) => {
    const X = (x) => (w * (x - 0.92)) / 0.25, Y = (y) => (h * (0.9 - y)) / 0.17;
    ctx.clearRect(0, 0, w, h);
    if (ci !== 2) {
      ctx.save();
      if (mir) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath(); ctx.fill(); };
      const [c1, c2] = ci === 0 ? [sch.secondary, '#141a3c'] : ['#e8622e', '#d63a63'];
      poly([[0.966, 0.872], [1.142, 0.85], [1.13, 0.83], [1.111, 0.803], [1.05, 0.817], [0.967, 0.832], [0.973, 0.838], [0.964, 0.845], [0.969, 0.852], [0.963, 0.86]], c1);
      poly([[0.971, 0.826], [1.05, 0.81], [1.107, 0.796], [1.099, 0.784], [1.085, 0.752], [0.944, 0.782], [0.938, 0.79], [0.985, 0.789], [0.982, 0.794], [0.952, 0.798], [0.956, 0.806]], c2);
      ctx.restore();
    }
    ctx.save();
    const at = ci === 2 ? [1.03, 0.83] : [1.059, 0.871];
    ctx.translate(mir ? w - X(at[0]) : X(at[0]), Y(at[1]));
    // the strokes fall 0.118 rad towards the front on the right side; on the left the word starts at the front
    ctx.rotate(ci === 2 ? (mir ? -0.02 : -0.2) : mir ? -0.236 : 0);
    drawScript(ctx, (0.0003369 * w) / 0.25 * (ci === 2 ? 1.15 : 0.92), scriptCol, scriptEdge);
    ctx.restore();
  }, { width: 1024, height: 696, key: `nx650:flank8:${ci}:${mir ? 'L' : 'R'}` });
  out.flank = flank(false);
  out.flankL = flank(true);

  // embossed HONDA wing logo on the engine side covers (cast lettering, reads as a lighter relief)
  out.caseLogo = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `700 ${h * 0.78}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(20,16,12,0.4)'; ctx.fillText('HONDA', w / 2 + 2, h * 0.55 + 3);
    ctx.fillStyle = 'rgba(214,200,180,0.32)'; ctx.fillText('HONDA', w / 2, h * 0.55);
  }, { width: 512, height: 128, key: 'nx650:caseLogo2' });

  // seat "HONDA" lettering
  out.seat = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h * 0.54);
    fit(ctx, 'HONDA', w * 0.94, h * 0.7, (px) => `900 ${px}px Rockwell, "Roboto Slab", "Noto Serif", "DejaVu Serif", Georgia, serif`, 5, '#f1f1ee', '#f1f1ee');
  }, { width: 512, height: 128, key: `nx650:seat3:${ci}` });

  // visor "HONDA" (white, over the lamp)
  if (ci !== 2) out.visor = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h * 0.54);
    fit(ctx, 'HONDA', w * 0.94, h * 0.8, (px) => `900 ${px}px Rockwell, "Roboto Slab", "Noto Serif", "DejaVu Serif", Georgia, serif`, 5, '#f1f1ee', '#f1f1ee');
  }, { width: 256, height: 58, key: 'nx650:visor' });

  // swingarm "PRO-LINK"
  out.prolink = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `italic 900 ${h * 0.74}px Arial Black, Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 1991 photo: pale letters with a royal-blue outline
    ctx.lineJoin = 'round'; ctx.lineWidth = h * 0.09; ctx.strokeStyle = '#33498f'; ctx.strokeText('PRO-LINK', w / 2, h * 0.55);
    ctx.fillStyle = '#b9c1cf'; ctx.fillText('PRO-LINK', w / 2, h * 0.55);
  }, { width: 512, height: 96, key: 'nx650:prolink4' });

  // side-cover vent: black window with slanted sides and a narrow slit above it (studio side photos). The plane spans
  // x 0.10–0.225, y 0.665–0.795
  out.vent = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const poly = (pts, col) => { ctx.fillStyle = ctx.strokeStyle = col; ctx.lineWidth = w * 0.03; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => { const a = (w * (x - 0.1)) / 0.125, b2 = (h * (0.795 - y)) / 0.13; if (i) ctx.lineTo(a, b2); else ctx.moveTo(a, b2); }); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    poly([[0.119, 0.755], [0.208, 0.738], [0.197, 0.676], [0.113, 0.704]], '#0c0c0d');
    poly([[0.128, 0.781], [0.214, 0.767], [0.213, 0.763], [0.128, 0.777]], '#1a1a1b');
  }, { width: 256, height: 266, key: 'nx650:vent2' });

  // fairing "HONDA" wing-ish badge
  out.fairing = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = ci === 2 ? '#d6a83c' : sch.secondary;
    ctx.beginPath(); ctx.moveTo(0, h * 0.75); ctx.lineTo(w, h * 0.45); ctx.lineTo(w, h * 0.62); ctx.lineTo(0, h * 0.92); ctx.closePath(); ctx.fill();
  }, { width: 256, height: 128, key: `nx650:fairing:${ci}` });
  return out;
}
