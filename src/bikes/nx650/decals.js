// NX650 Dominator graphics (canvas decals) per colour scheme.
import { decal } from '../../core/materials.js';

const SCRIPT_FONT = (px) => `italic 700 ${px}px "Brush Script MT", "Segoe Script", "URW Chancery L", "Z003", "Comic Sans MS", cursive, Georgia, serif`;

export function makeDecals(mat) {
  if (typeof document === 'undefined') return {};
  const ci = mat.colorIndex;
  const sch = mat.scheme;
  const scriptCol = ci === 0 ? '#f3c531' : ci === 1 ? '#2c2f6e' : '#d9ab3e';
  const scriptEdge = ci === 2 ? '#3a2a08' : ci === 1 ? '#f4f4f4' : '#1b1f3a';
  const out = {};

  // cowl flank (photo 1991 M, F-3100): yellow "Dominator" script overlapping the top of a royal-blue
  // band, a navy band under it with a dry-brushed rear end; cut square at the front where the cowl
  // meets the fork gaiter.
  // `mir`: left-side version — on the left cowl the decal plane is turned round, so the bands (cut
  // square at the front, brushed at the rear) are drawn mirrored while the script still reads
  const flank = (mir) => decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (mir) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    if (ci === 0) {
      // traced off the cmsnl 1991 M photo (plane spans x 0.87–1.17, y 0.735–0.935 on the cowl):
      // a tall royal-blue band whose top the script overlaps, cut square at the front; a thin white
      // gap; a navy band ending short of the front with a dry-brushed rear end
      const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([u, v], i) => (i ? ctx.lineTo(w * u, h * v) : ctx.moveTo(w * u, h * v))); ctx.closePath(); ctx.fill(); };
      poly([[0.385, 0.44], [1.0, 0.37], [1.0, 0.645], [0.405, 0.705]], sch.secondary);
      poly([[0.27, 0.745], [0.8, 0.695], [0.775, 0.85], [0.26, 0.885]], '#141a3c');
      // brush streaks trailing back from the navy band
      ctx.fillStyle = '#141a3c';
      const streaks = [[0.755, 0.035, 0.1], [0.785, 0.022, 0.16], [0.812, 0.03, 0.07], [0.838, 0.02, 0.13], [0.862, 0.016, 0.05]];
      for (const [v, t, len] of streaks) {
        const x1 = 0.275, x0 = x1 - len;
        ctx.beginPath(); ctx.moveTo(w * x1, h * (v - t / 2)); ctx.lineTo(w * x0, h * (v - t * 0.15)); ctx.lineTo(w * x0, h * (v + t * 0.15)); ctx.lineTo(w * x1, h * (v + t / 2)); ctx.closePath(); ctx.fill();
      }
    } else if (ci === 1) {
      // photo 2: two broad bands under the script — orange over pink — with a thin teal pinstripe
      const bands = [['#3a9db0', 0.585, 0.025], ['#ec6a2c', 0.625, 0.11], ['#e3406f', 0.755, 0.11]];
      for (const [cc, y, t] of bands) { ctx.fillStyle = cc; ctx.beginPath(); const y0 = h * y; ctx.moveTo(w * 0.2, y0); ctx.lineTo(w * 0.98, y0 - h * 0.06); ctx.lineTo(w * 0.98, y0 - h * 0.06 + h * t); ctx.lineTo(w * 0.18, y0 + h * t); ctx.closePath(); ctx.fill(); }
    }
    ctx.restore();
    ctx.save();
    const sx = ci === 0 ? 0.6 : 0.55;
    ctx.translate(w * (mir ? 1 - sx : sx), h * (ci === 2 ? 0.5 : ci === 0 ? 0.35 : 0.36));
    ctx.rotate((ci === 0 ? -0.07 : -0.05) * (mir ? -1 : 1)); // follow the band slant (rises toward the front)
    const px = ci === 2 ? h * 0.5 : ci === 0 ? h * 0.36 : h * 0.34;
    ctx.font = SCRIPT_FONT(px);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = px * 0.14; ctx.strokeStyle = scriptEdge; ctx.strokeText('Dominator', 0, 0);
    ctx.fillStyle = scriptCol; ctx.fillText('Dominator', 0, 0);
    ctx.restore();
  }, { width: 1024, height: 384, key: `nx650:flank3:${ci}:${mir ? 'L' : 'R'}` });
  out.flank = flank(false);
  out.flankL = flank(true);

  // embossed HONDA wing logo on the engine side covers (cast lettering, reads as a lighter relief)
  out.caseLogo = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `700 ${h * 0.78}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(30,30,30,0.55)'; ctx.fillText('HONDA', w / 2 + 3, h * 0.55 + 3);
    ctx.fillStyle = 'rgba(235,235,232,0.9)'; ctx.fillText('HONDA', w / 2, h * 0.55);
  }, { width: 512, height: 128, key: 'nx650:caseLogo' });

  // seat "HONDA" lettering
  out.seat = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `700 ${h * 0.62}px "Times New Roman", Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = ci === 2 ? '#e8e8e8' : '#f4f4f4';
    ctx.save(); ctx.scale(1.25, 1); ctx.fillText('HONDA', w * 0.4, h * 0.54); ctx.restore();
  }, { width: 512, height: 128, key: `nx650:seat:${ci}` });

  // swingarm "PRO-LINK"
  out.prolink = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `italic 900 ${h * 0.7}px Arial Black, Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 1991 photo: pale letters with a royal-blue outline
    ctx.lineJoin = 'round'; ctx.lineWidth = h * 0.09; ctx.strokeStyle = '#2b48a8'; ctx.strokeText('PRO-LINK', w / 2, h * 0.55);
    ctx.fillStyle = '#dfe6f2'; ctx.fillText('PRO-LINK', w / 2, h * 0.55);
  }, { width: 512, height: 96, key: 'nx650:prolink2' });

  // side-cover vent: black recessed window with a soft lit lower lip and faint louvres
  out.vent = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rr = (x, y, ww, hh, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + ww, y, x + ww, y + hh, r); ctx.arcTo(x + ww, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + ww, y, r); ctx.closePath(); };
    ctx.fillStyle = 'rgba(160,160,158,0.55)'; rr(w * 0.02, h * 0.04, w * 0.96, h * 0.94, h * 0.14); ctx.fill();
    const g = ctx.createLinearGradient(0, h * 0.06, 0, h * 0.94);
    g.addColorStop(0, '#060606'); g.addColorStop(0.75, '#141414'); g.addColorStop(1, '#262626');
    ctx.fillStyle = g; rr(w * 0.04, h * 0.06, w * 0.92, h * 0.86, h * 0.12); ctx.fill();
    ctx.strokeStyle = 'rgba(70,70,70,0.6)'; ctx.lineWidth = h * 0.018;
    for (let i = 1; i < 6; i++) { const y = h * (0.06 + 0.86 * i / 6); ctx.beginPath(); ctx.moveTo(w * 0.1, y); ctx.lineTo(w * 0.9, y); ctx.stroke(); }
  }, { width: 256, height: 200, key: 'nx650:vent' });

  // fairing "HONDA" wing-ish badge
  out.fairing = decal((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = ci === 2 ? '#d6a83c' : sch.secondary;
    ctx.beginPath(); ctx.moveTo(0, h * 0.75); ctx.lineTo(w, h * 0.45); ctx.lineTo(w, h * 0.62); ctx.lineTo(0, h * 0.92); ctx.closePath(); ctx.fill();
  }, { width: 256, height: 128, key: `nx650:fairing:${ci}` });
  return out;
}
