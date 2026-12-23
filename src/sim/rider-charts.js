// Where each piece of clothing sits in the rider's paint atlas: [x, y, width, height] in 1024ths.
// Written into the mesh by tools/build-rider.mjs and painted by rider-gear.js.
export const ATLAS = 1024;
export const CHARTS = {
  torso: [16, 8, 640, 392],     // u once round from the front centre by the right side, v collar to hem
  arm: [672, 8, 344, 392],      // u outer to inner seam (both arms, front and back alike), v shoulder to wrist
  leg: [16, 408, 512, 480],     // u round from the inner seam by the front, v waist to ankle
  shell: [544, 408, 472, 256],  // helmet: u front to back (both sides alike), v crown to rim
  peak: [544, 672, 200, 120],   // from above, u root to tip
  face: [760, 672, 256, 200],   // from the front, u nose to ear, v brow to neck
  swatch: [16, 960, 992, 48],   // one flat square per colour below
};
export const SWATCHES = [
  'liner', 'frame', 'lens', 'strap', 'plastic', 'plasticAlt', 'sole', 'metal', 'glove', 'gloveAlt', 'skin', 'rib', 'visor', 'rim', 'shoe', 'lace',
];
export const swatchUV = name => {
  const i = SWATCHES.indexOf(name), [x, y, w, h] = CHARTS.swatch, s = w / SWATCHES.length;
  return [(x + (i + 0.5) * s) / ATLAS, (y + h / 2) / ATLAS];
};
