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

/** Suzuki-style "S" emblem (stylised), centred at (cx, cy), height h. */
function sEmblem(ctx, cx, cy, h, color) {
  const w = h * 0.86;
  ctx.save();
  ctx.translate(cx - w / 2, cy - h / 2);
  ctx.scale(w / 100, h / 116);
  ctx.fillStyle = color;
  ctx.beginPath();
  // three stacked chevron strokes forming an S
  ctx.moveTo(100, 0); ctx.lineTo(32, 0); ctx.lineTo(0, 30); ctx.lineTo(56, 64); ctx.lineTo(72, 50); ctx.lineTo(36, 28); ctx.lineTo(44, 20); ctx.lineTo(84, 20); ctx.closePath();
  ctx.moveTo(0, 116); ctx.lineTo(68, 116); ctx.lineTo(100, 86); ctx.lineTo(44, 52); ctx.lineTo(28, 66); ctx.lineTo(64, 88); ctx.lineTo(56, 96); ctx.lineTo(16, 96); ctx.closePath();
  ctx.fill();
  ctx.restore();
}


/** Angular "DR" block letters (2024+ style) with a fine diagonal hatch, upright coords then skewed forward. */
function bigDR(ctx, x, y, h, fill, hatch, mirror, W) {
  const k = h / 260;
  ctx.save();
  ctx.translate(x + 0.38 * h, y);
  ctx.transform(1, 0, -0.38, 1, 0, 0);
  ctx.scale(k, k);
  const path = new Path2D();
  // D
  path.moveTo(0, 0); path.lineTo(190, 0); path.lineTo(240, 50); path.lineTo(240, 210); path.lineTo(190, 260); path.lineTo(0, 260); path.closePath();
  path.moveTo(60, 62); path.lineTo(60, 198); path.lineTo(168, 198); path.lineTo(180, 186); path.lineTo(180, 74); path.lineTo(168, 62); path.closePath();
  // R
  path.moveTo(272, 0); path.lineTo(472, 0); path.lineTo(512, 40); path.lineTo(512, 118); path.lineTo(476, 150); path.lineTo(524, 260); path.lineTo(456, 260); path.lineTo(412, 156); path.lineTo(332, 156); path.lineTo(332, 260); path.lineTo(272, 260); path.closePath();
  path.moveTo(332, 56); path.lineTo(332, 102); path.lineTo(444, 102); path.lineTo(452, 94); path.lineTo(452, 64); path.lineTo(444, 56); path.closePath();
  ctx.fillStyle = fill; ctx.fill(path, 'evenodd');
  if (hatch) {
    ctx.save(); ctx.clip(path, 'evenodd');
    ctx.strokeStyle = hatch; ctx.lineWidth = 7;
    for (let i = -300; i < 900; i += 22) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 120, 260); ctx.stroke(); }
    // a few solid "plaid" blocks
    ctx.fillStyle = hatch;
    for (const [bx, by, bw, bh] of [[0, 150, 120, 50], [300, 20, 90, 40], [420, 190, 110, 70], [120, 0, 70, 40]]) ctx.fillRect(bx, by, bw, bh);
    ctx.restore();
  }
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
        italicText(ctx, 'DR650', mirror ? 640 : 300, 300, 92, { fill: '#e8e8e8', align: 'left' });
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
        italicText(ctx, 'DR650SE', mirror ? 600 : 220, 400, 60, { fill: '#dfe3ea' });
        break;
      case 4: // white: blue + red stripes
        art(() => {
          ctx.fillStyle = sec; para(ctx, 140, 470, 900, 470, 220, 90); ctx.fill();
          ctx.fillStyle = acc; para(ctx, 140, 360, 900, 360, 210, 30); ctx.fill();
        });
        italicText(ctx, 'DR650', mirror ? 600 : 280, 450, 80, { fill: '#ffffff' });
        break;
      case 5: // 2027 Champion Yellow: black DR block letters, blue swoosh
        art(() => { ctx.fillStyle = acc; para(ctx, 380, 140, 900, 140, 60, 22); ctx.fill(); para(ctx, 820, 162, 900, 162, 40, 60); ctx.fill(); });
        bigDR(ctx, 250, 170, 240, '#111111', 'rgba(243,195,0,0.55)', mirror, 1024);
        italicText(ctx, 'DUAL SPORT', mirror ? 520 : 210, 470, 46, { fill: '#111', spacing: 4 });
        break;
      default: // 2025–26 Solid Black / Iron Gray: grey hatched DR block letters, light stripe
        art(() => { ctx.fillStyle = acc; para(ctx, 380, 140, 900, 140, 60, 20); ctx.fill(); });
        bigDR(ctx, 250, 170, 240, sec, 'rgba(20,20,20,0.5)', mirror, 1024);
        italicText(ctx, 'DUAL SPORT', mirror ? 520 : 210, 470, 46, { fill: acc, spacing: 4 });
    }
  }, { width: 1024, height: 512, key: `dr650se:shroud:${idx}:${mirror ? 'L' : 'R'}` });
}

/** Side-cover lettering: "SUZUKI" + model name. Canvas 1024 × 384 ≈ 0.30 × 0.112 m. */
export function sideCoverDecal(idx, scheme) {
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    if (idx === 5) { italicText(ctx, '650', 120, 210, 120, { fill: '#f3c300', spacing: 10 }); return; }
    const light = idx === 4;
    const main = light ? '#141414' : '#f4f4f4';
    italicText(ctx, 'SUZUKI', 60, 200, 168, { fill: main, spacing: 6 });
    italicText(ctx, idx === 0 ? '650' : 'DR650S', 380, 330, 84, { fill: light ? '#333' : '#b9bdc1', spacing: idx === 0 ? 12 : 0 });
  }, { width: 1024, height: 384, key: `dr650se:side:${idx}` });
}

/** Small tank emblem. */
export function tankEmblem(scheme, idx) {
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    sEmblem(ctx, 64, 64, 110, idx === 5 || idx === 4 ? '#c8102e' : '#d21c24');
  }, { width: 128, height: 128, key: `dr650se:emblem:${idx}` });
}

/** Seat-side lettering (2027 yellow scheme carries SUZUKI on the seat skirt); null for the others. */
export function seatDecal(idx) {
  if (idx !== 5) return null;
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    italicText(ctx, 'SUZUKI', 30, 200, 190, { fill: '#e9e9e9', spacing: 8, skew: 0 });
  }, { width: 1024, height: 256, key: 'dr650se:seat:5' });
}

/** Cast "SUZUKI" script on the crank-end cap (dark lettering on bare alloy). */
export function suzukiScript() {
  return decal((ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    italicText(ctx, 'SUZUKI', 22, H * 0.74, H * 0.6, { fill: 'rgba(40,42,46,0.85)', spacing: 2, skew: -0.12 });
  }, { width: 384, height: 128, key: 'dr650se:suzukiScript' });
}
