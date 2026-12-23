// Husqvarna SM 610 i.e. MY2008–09 red/white bodywork.
// All geometry is authored in bike/world coordinates. The assembly lead owns steering and suspension rigs.
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic, decal } from '../../core/materials.js';
import { mk, stdMat, M4, mergeGeos, skinDecal } from '../xr650r/util.js';
import { numberBoard, pistonGraphic, roadMask } from './reference.js';
import { at } from './layout.js';
import { panelShell, smoothClosed, sstep, pl } from '../xr650r/surf.js';

const TAU = Math.PI * 2;

// Side contours below were read off the 2008 brochure photos (left: img-011/014, right: img-005),
// scaled by the axles and tyres. They are estimates, good to about 15 mm.
const RED_TOP = [[1.172, 0.915], [1.14, 0.936], [1.0, 0.951], [0.87, 0.970], [0.80, 0.981], [0.770, 0.970], [0.65, 0.878], [0.515, 0.780]];
const RED_LOW = [[0.548, 0.762], [0.63, 0.741], [0.70, 0.742], [0.80, 0.764], [0.93, 0.794], [1.05, 0.824], [1.150, 0.848], [1.176, 0.868]];

// Canvas helpers in bike metres. Each side reads left to right, so the left panel is mirrored.
function metreCanvas(c, W, H, side, { cx, cy, w, h }) {
  const kx = W / w, ky = H / h;
  const X = x => W / 2 + side * (x - cx) * kx, Y = y => H / 2 - (y - cy) * ky;
  return {
    poly(color, points) {
      c.fillStyle = color; c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
      c.closePath(); c.fill();
    },
    // `rise` is the slope towards the rear, `size` the cap height and `span` the word length.
    text(word, x, y, { size, span, rise, fill, stroke, line = 9 }) {
      const a = side * Math.atan(rise);
      c.save();
      c.setTransform(kx * Math.cos(a), ky * Math.sin(a), -kx * Math.sin(a), ky * Math.cos(a), X(x), Y(y));
      c.font = 'italic 900 100px Arial, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = line;
      c.scale(span / Math.max(1, c.measureText(word).width), size / 72);
      if (stroke) { c.strokeStyle = stroke; c.strokeText(word, 0, 0); }
      c.fillStyle = fill; c.fillText(word, 0, 0);
      c.restore();
    },
  };
}

const SHROUD_ART = { cx: 0.90, cy: 0.868, w: 0.56, h: 0.24 };
function shroudGraphic(side, grey) {
  if (typeof document === 'undefined') return null;
  return decal((c, W, H) => {
    c.clearRect(0, 0, W, H);
    const draw = metreCanvas(c, W, H, side, SHROUD_ART);
    const paper = grey ? '#37343a' : '#f7f7f4';
    const m = list => list.map(([x, y]) => [1.7236 - 0.0006746 * x, 1.2286 - 0.0006746 * y]);
    // Oversized crowned H, cropped by the panel edge, and the slashes that trail to the rear.
    for (const shape of [
      [[846, 470], [880, 446], [905, 470], [886, 500], [915, 512], [888, 535], [882, 580], [850, 572], [868, 520]],
      [[925, 522], [962, 525], [970, 578], [1015, 585], [1010, 545], [1060, 548], [1078, 622], [1000, 607], [930, 586]],
      [[1072, 562], [1120, 573], [1155, 632], [1092, 620]],
      [[955, 432], [990, 414], [1000, 428], [1045, 428], [1060, 408], [1085, 428], [1112, 420], [1122, 447], [960, 447]],
      [[1165, 605], [1205, 615], [1185, 637]], [[1215, 614], [1262, 625], [1205, 643]],
      [[1275, 629], [1330, 639], [1255, 657]], [[1335, 644], [1400, 657], [1310, 671]],
      [[1395, 674], [1440, 682], [1370, 692]],
    ]) draw.poly(paper, m(shape));
    draw.text('Husqvarna', 0.958, 0.922, { size: 0.027, span: 0.265, rise: 0.115,
      fill: grey ? '#4b4d50' : '#141416', stroke: grey ? '#b4b6b8' : '#f7f7f4', line: grey ? 5 : 13 });
  }, { width: 1024, height: 320, key: `sm610:shroud:${side}:${grey}` });
}

const PANEL_ART = { cx: 0.285, cy: 0.813, w: 0.25, h: 0.10 };
function panelGraphic(side, grey) {
  if (typeof document === 'undefined') return null;
  return decal((c, W, H) => {
    c.clearRect(0, 0, W, H);
    const draw = metreCanvas(c, W, H, side, PANEL_ART);
    draw.text('610', 0.347, 0.791, { size: 0.015, span: 0.068, rise: 0.33, fill: grey ? '#2b2c2f' : '#e3263a' });
    draw.text('SM', 0.246, 0.829, { size: 0.023, span: 0.112, rise: 0.33, fill: grey ? '#4b4d50' : '#101012', stroke: '#f3f3f1', line: 14 });
  }, { width: 640, height: 256, key: `sm610:panel:${side}:${grey}` });
}

function part(add, b, id, name, object, explode, desc, material = 'Polypropylene', massKg = 0.3, group = 'bodywork') {
  add({ id, name, group, object, parent: ['frontFender', 'headlight', 'headlightMask', 'headlightGuard'].includes(id) ? b.nodes.get('steered') : b.root, explode, explodeDelay: 0,
    info: { desc, material, massKg, spec: '' } });
}

function boltPair(coords, zFn, side) {
  const bh = P.boltHeadGeometry(0.0055, 'flange');
  return coords.map(([x, y]) => [bh, M4([x, y, side * (zFn(x, y) + 0.001)], [0, side > 0 ? 0 : Math.PI, 0])]);
}

export function buildBody(ctx) {
  const { b, add, L, C } = ctx;
  // The dark-grey catalogue parts share one colour (SM GREY): shrouds, side covers, mask and both fenders.
  const grey = ctx.colorIndex === 1;
  const shroudMat = grey ? plastic(C.primary, { roughness: 0.42 }) : plastic(C.primary || '#d61b26', { gloss: true });
  const white = grey ? shroudMat : plastic(C.secondary || '#f8f8f5', { gloss: true });
  const black = plastic(C.accent || '#161619', { roughness: 0.43 });
  const panelMat = grey ? shroudMat : black;
  const seatMat = stdMat(`sm610:seat:${C.seat}`, { color: new THREE.Color(C.seat || '#1d1d1f'), roughness: 0.82, metalness: 0 });
  const seamMat = stdMat('sm610:seams', { color: 0x09090a, roughness: 0.76 });

  // 12.5 litre black tank: domed shoulder ahead of the seat, narrow tail under it and a deep frame tunnel.
  const tank = P.loft([
    { pos: [0.56, 0.815, 0], w: 0.13, top: 0.026, bottom: 0.025, nTop: 3.2, nBottom: 4, tunnelW: 0.07, tunnelH: 0.02 },
    { pos: [0.66, 0.838, 0], w: 0.18, top: 0.040, bottom: 0.060, nTop: 3.2, nBottom: 4, tunnelW: 0.12, tunnelH: 0.05 },
    { pos: [0.75, 0.870, 0], w: 0.25, top: 0.066, bottom: 0.090, nTop: 3.0, nBottom: 3.7, tunnelW: 0.17, tunnelH: 0.07 },
    { pos: [0.83, 0.905, 0], w: 0.292, top: 0.093, bottom: 0.100, nTop: 2.8, nBottom: 3.7, tunnelW: 0.18, tunnelH: 0.075 },
    { pos: [0.92, 0.925, 0], w: 0.292, top: 0.104, bottom: 0.092, nTop: 2.6, nBottom: 3.4, tunnelW: 0.14, tunnelH: 0.065 },
    { pos: [0.99, 0.932, 0], w: 0.262, top: 0.088, bottom: 0.070, nTop: 2.6, nBottom: 3 },
    { pos: [1.035, 0.930, 0], w: 0.20, top: 0.062, bottom: 0.050, nTop: 2.6, nBottom: 3 },
  ], { material: black, samples: 48, ring: 56, capLength: [0.02, 0.016] });
  tank.name = 'fuelTank';
  // The lower lobes of the same moulding show below the red covers; the left one reaches further down.
  const flank = {
    left: [[1.02, 0.84], [0.96, 0.735], [0.88, 0.700], [0.80, 0.662], [0.70, 0.647], [0.645, 0.690], [0.61, 0.735], [0.66, 0.79], [0.82, 0.82]],
    right: [[1.02, 0.84], [0.96, 0.742], [0.85, 0.722], [0.74, 0.730], [0.66, 0.735], [0.61, 0.745], [0.66, 0.79], [0.82, 0.82]],
  };
  const flankZ = (x, y) => 0.128 + 0.014 * sstep(0.62, 0.74, x) + 0.004 * sstep(0.66, 0.76, y);
  for (const sd of [-1, 1]) tank.add(mk(panelShell(smoothClosed(flank[sd < 0 ? 'left' : 'right'], 3), flankZ,
    { thickness: 0.003, roll: 0.005, flange: 0.02, side: sd, samples: 64, rings: 7 }), black, 'tankFlank'));
  part(add, b, 'fuel_tank', 'Fuel tank (12.5 L)', tank, [0, 0.72, 0], 'Black moulded fuel tank. Its lower lobes stay visible under the coloured covers.', 'Cross-linked polyethylene', 2.1, 'fuel');

  // The cap sits nearly flush in the shoulder (img-005, img-011).
  const cap = new THREE.Group();
  cap.add(P.lathe([[0, -0.006], [0.040, -0.006], [0.041, 0.003], [0.038, 0.0065], [0.030, 0.008], [0, 0.0088]], { material: M.blackPlastic, segments: 40 }));
  cap.add(at(P.roundedBox(0.050, 0.005, 0.012, 0.002, { material: M.blackPlastic }), 0, 0.0105));
  cap.position.set(0.925, 1.0275, 0); cap.rotation.z = -0.03;
  part(add, b, 'fuelCap', 'Fuel cap', cap, [0, 0.88, 0], 'Low-profile screw cap with moulded grip ribs.', 'Glass-filled nylon', 0.07, 'fuel');

  // Seat: official 910 mm low point. The cover drops in a deep V between the shroud and the side cover.
  const top = [[0.155, 0.944], [0.22, 0.948], [0.29, 0.941], [0.38, 0.924], [0.48, 0.912], [0.55, 0.910], [0.62, 0.915], [0.69, 0.931], [0.76, 0.957], [0.815, 0.982], [0.838, 0.986]];
  const low = [[0.155, 0.912], [0.30, 0.866], [0.42, 0.815], [0.515, 0.777], [0.56, 0.802], [0.65, 0.866], [0.77, 0.944], [0.838, 0.968]];
  const sw = [[0.155, 0.19], [0.24, 0.226], [0.34, 0.252], [0.515, 0.262], [0.60, 0.250], [0.70, 0.232], [0.78, 0.214], [0.838, 0.18]];
  const sections = [0.158, 0.21, 0.28, 0.35, 0.42, 0.47, 0.515, 0.555, 0.61, 0.68, 0.75, 0.80, 0.835].map((x) => {
    const t = pl(top, x), h = t - pl(low, x), w = pl(sw, x);
    return { pos: [x, t - h / 2, 0], w, top: h / 2, bottom: h / 2, nTop: 3.6, nBottom: 7 };
  });
  const seat = new THREE.Group();
  seat.add(mk(P.loftGeometry(sections, { samples: 64, ring: 52, capLength: [0.008, 0.008] }), seatMat, 'cover'));
  const panSecs = sections.map((s) => ({ pos: [s.pos[0], s.pos[1] - s.bottom + 0.004, 0], w: s.w * 0.9, top: 0.004, bottom: 0.006, n: 5 }));
  seat.add(mk(P.loftGeometry(panSecs, { samples: 40, ring: 28 }), M.blackPlastic, 'base'));
  part(add, b, 'seat', 'Seat (910 mm)', seat, [-0.12, 0.62, 0], `One-piece supermoto saddle, dished to ${Math.round((L.seatH || 0.91) * 1000)} mm, with deep side skirts between the tank covers and side covers.`, 'PU foam, textured vinyl, PP pan', 1.8);

  // Coloured tank covers: a long dart from the radiator to the seat valley, with a swept knee recess.
  const shOut = smoothClosed([...RED_TOP, ...RED_LOW], 4);
  const shZ = (x, y) => {
    const u = (0.955 - x) * 0.917 + (0.885 - y) * 0.40, v = (0.955 - x) * -0.40 + (0.885 - y) * 0.917;
    const half = 0.018 + 0.17 * Math.max(0, u);
    const dent = u > 0 ? sstep(1, 0.35, Math.abs(v) / half) * sstep(0, 0.07, u) * sstep(0.27, 0.10, u) : 0;
    return 0.143 + 0.026 * sstep(0.50, 0.86, x) - 0.006 * sstep(1.05, 1.19, x)
      - 0.010 * sstep(0.055, 0, pl([[0.515, 0.780], [0.65, 0.878], [0.77, 0.970], [0.80, 0.981], [0.87, 0.970], [1.0, 0.951], [1.14, 0.936], [1.172, 0.915]], x) - y) * sstep(0.62, 0.80, x)
      - 0.017 * dent;
  };
  // Dark opening in the recess: the full triangle shows on the grey bike, the red covers have a small duct.
  const ventOut = smoothClosed(grey ? [[0.888, 0.872], [0.848, 0.892], [0.752, 0.824], [0.80, 0.812]]
    : [[0.948, 0.883], [0.932, 0.893], [0.915, 0.884], [0.918, 0.870], [0.936, 0.868]], 4);
  const radOut = smoothClosed([[1.152, 0.868], [1.142, 0.800], [1.105, 0.725], [1.075, 0.655], [1.048, 0.598], [1.012, 0.602], [0.970, 0.690], [0.948, 0.745], [0.965, 0.82], [1.04, 0.86]], 3);
  const radZ = (x, y) => 0.1495 - 0.004 * sstep(1.09, 1.15, x);
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right', g = new THREE.Group();
    const shell = mk(panelShell(shOut, shZ, { thickness: 0.0032, roll: 0.005, flange: 0.009, side: sd, samples: 92, rings: 20, center: [0.88, 0.872], edgeBias: 1.15 }), shroudMat, 'redShroud');
    g.add(shell);
    // Turned-in ledge that closes the gap between the tank shoulder and the cover's top edge.
    g.add(P.shell([[0.80, 0.973, 0.134 * sd], [0.88, 0.962, 0.137 * sd], [1.0, 0.944, 0.134 * sd], [1.09, 0.930, 0.126 * sd]],
      { width: [0.022, 0.030, 0.030, 0.022], thickness: 0.003, crown: 0.002, lip: 0.001, material: shroudMat, samples: 20, across: 8 }));
    const graphic = C.reference ? pistonGraphic() : shroudGraphic(sd, grey);
    if (graphic && C.reference) skinDecal(shell, graphic, { cx: 1.066, cy: 0.884, w: 0.082, h: 0.082, side: sd });
    else if (graphic) skinDecal(shell, graphic, { ...SHROUD_ART, side: sd, minN: 0.25 });
    g.add(mk(panelShell(ventOut, (x, y) => shZ(x, y) + 0.0032, { thickness: 0.001, roll: 0.0008, flange: 0.004, side: sd, samples: 36, rings: 6 }), black, 'recessDuct'));
    g.add(mk(mergeGeos(boltPair([[0.632, 0.778]], shZ, sd)), M.blackSteel, 'shroudBolts'));
    part(add, b, `radiatorShroud_${nm}`, `Tank cover (${nm})`, g, [0.12, 0.32, sd * 0.40], 'Coloured cover from the radiator to the seat valley, with a swept recess and rolled edges.', 'PP, 3.2 mm wall', 0.42);
    const rc = new THREE.Group().add(mk(panelShell(radOut, radZ, { thickness: 0.003, roll: 0.004, flange: 0.012, side: sd, samples: 64, rings: 7, center: [1.045, 0.75] }), black, 'radiatorCover'),
      mk(mergeGeos(boltPair([[1.055, 0.690]], radZ, sd)), M.blackSteel, 'coverBolts'));
    part(add, b, `radiatorCover_${nm}`, `Radiator side cover (${nm})`, rc, [0.24, 0.05, sd * 0.36], 'Black lower cover beside the radiator core, tucked under the coloured tank cover.', 'PP, 3 mm wall', 0.16);
  }

  // Frame covers carry the model graphic. The left one flares out over the front of the silencer.
  const upper = [[0.066, 0.893], [0.085, 0.918], [0.18, 0.905], [0.306, 0.878], [0.513, 0.782]];
  const sideOut = {
    left: smoothClosed([...upper, [0.632, 0.724], [0.486, 0.679], [0.441, 0.665], [0.318, 0.673], [0.20, 0.747], [0.135, 0.810]], 3),
    right: smoothClosed([...upper, [0.55, 0.766], [0.456, 0.752], [0.297, 0.746], [0.18, 0.822]], 3),
  };
  const canTop = x => 0.875 - (x + 0.12) * 0.505 + 0.068;
  const sideZ = (sd) => (x, y) => 0.096 + 0.039 * sstep(0.03, 0.42, x)
    + (sd < 0 ? 0.080 * sstep(0.075, 0.0, y - canTop(x)) * sstep(0.60, 0.46, x) : 0);
  const flashOut = smoothClosed([[0.300, 0.8795], [0.18, 0.9055], [0.086, 0.9175], [0.067, 0.894], [0.11, 0.874], [0.17, 0.856], [0.215, 0.860], [0.262, 0.869]], 3);
  const slotOut = smoothClosed([[0.262, 0.8775], [0.205, 0.8885], [0.190, 0.884], [0.212, 0.8755]], 3);
  // Tail sides meet the fender crown and climb to a thin tip above the lamp.
  const tailOut = smoothClosed([[0.157, 0.931], [0.05, 0.940], [-0.05, 0.952], [-0.15, 0.972], [-0.220, 0.987], [-0.224, 0.978], [-0.10, 0.930], [0.0, 0.904], [0.064, 0.886], [0.088, 0.912], [0.157, 0.914]], 3);
  const halfTail = x => pl([[-0.23, 0.038], [-0.15, 0.057], [-0.05, 0.077], [0.05, 0.092], [0.16, 0.098]], x);
  const tailZ = (x, y) => halfTail(x) - 0.006 * sstep(0.03, 0.09, 0.95 - 0.2 * x - y);
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right', z = sideZ(sd);
    const sg = new THREE.Group();
    const cover = mk(panelShell(sideOut[nm], z, { thickness: 0.003, roll: 0.0045, flange: 0.009, side: sd, samples: 82, rings: 14, edgeBias: 1.3, center: sd < 0 ? [0.33, 0.785] : [0.30, 0.825] }), panelMat, 'frameCover');
    sg.add(cover);
    if (!grey) sg.add(mk(panelShell(flashOut, (x, y) => z(x, y) + 0.0014, { thickness: 0.001, roll: 0.0008, flange: 0.0014, side: sd, samples: 48, rings: 5, center: [0.17, 0.887] }), white, 'whiteFlash'));
    sg.add(mk(panelShell(slotOut, (x, y) => z(x, y) + 0.0026, { thickness: 0.001, roll: 0.0006, flange: 0.002, side: sd, samples: 32, rings: 4 }), seamMat, 'handSlot'));
    sg.add(mk(mergeGeos(boltPair([[0.166, 0.881]], (x, y) => z(x, y) + 0.0024, sd)), M.blackSteel, 'panelBolts'));
    const graphic = panelGraphic(sd, grey);
    if (graphic) skinDecal(cover, graphic, { ...PANEL_ART, side: sd, minN: 0.2, offset: 0.0014 });
    part(add, b, `sidePanel_${nm}`, `Side cover (${nm})`, sg, [-0.03, 0.22, sd * 0.37],
      sd < 0 ? 'Frame cover with the SM 610 graphic, flared over the front of the silencer.' : 'Frame cover with the SM 610 graphic above the air cleaner lid.', 'PP, 3 mm wall', 0.28);
    const tm = mk(panelShell(tailOut, tailZ, { thickness: 0.0028, roll: 0.004, flange: 0.008, side: sd, samples: 82, rings: 10, center: [0.03, 0.930] }), white, 'tailPanel');
    part(add, b, `tailPanel_${nm}`, `Tail side (${nm})`, tm, [-0.20, 0.30, sd * 0.40], 'Side of the tail, tapering up to the pointed tip.', 'PP, 2.8 mm wall', 0.20);
  }

  // Rear fender: flat crown that starts at the seat and climbs to a narrow tip above the lamp.
  const rf = P.shell([[0.166, 0.934, 0], [0.05, 0.947, 0], [-0.05, 0.960, 0], [-0.15, 0.981, 0], [-0.236, 1.001, 0]], {
    width: [0.204, 0.194, 0.164, 0.126, 0.084], thickness: 0.0032,
    crown: [0.014, 0.016, 0.015, 0.011, 0.006], lip: [0.004, 0.004, 0.004, 0.004, 0.003], lipWidth: 0.2,
    material: white, samples: 56, across: 18 });
  part(add, b, 'rearFender', 'Rear fender', rf, [-0.40, 0.36, 0], 'Crowned rear mudguard that continues the seat line up to a pointed tip.', 'PP, 3.2 mm wall', 0.48);

  const ff = C.reference ? sportFender(white) : factoryFender(white, grey);
  part(add, b, 'frontFender', 'Front mudguard', ff, [0.36, 0.22, 0], 'Long pointed supermoto front mudguard with deep sides at the yoke and a splash guard behind the fork.', 'PP, 3.2 mm wall', 0.32);

  if (C.reference === 'track') numberBoard(ctx);
  else if (C.reference) {
    const {cowl,unit} = roadMask();
    part(add,b,'headlightMask','Headlight mask',cowl,[.46,.23,0],'Faceted shroud with a recessed aperture.');
    part(add,b,'headlight','Twin road lamps',unit,[.53,.12,0],'Stacked rectangular lenses in a common housing.','Polycarbonate, PP',.34,'electrical');
  } else buildLamp(add, b, grey ? white : plastic(C.accent, { gloss: true }));

  // Tail lamp and the separate downturned registration-plate holder.
  const tl = new THREE.Group();
  tl.add(P.roundedBox(0.026, 0.044, 0.080, 0.006, { material: M.blackPlastic, name: 'housing' }));
  // Boxy wedge with a flat rear face and bevelled sides (img-014).
  const lens = P.loft([{ pos: [-0.008, 0, 0], w: 0.086, h: 0.052, n: 6 }, { pos: [-0.022, 0, 0], w: 0.084, h: 0.051, n: 6 },
    { pos: [-0.036, -0.002, 0], w: 0.060, h: 0.032, n: 5 }], { material: M.lensRed, caps: 'flat', samples: 8, ring: 36 });
  lens.name = 'lens';
  tl.add(lens, at(P.roundedBox(0.02, 0.006, 0.034, 0.002, { material: M.lensClear, name: 'plateLamp' }), 0.004, -0.024));
  tl.position.set(-0.212, 0.960, 0); tl.rotation.z = -0.2;
  part(add, b, 'tailLight', 'Tail light', tl, [-0.54, 0.30, 0], 'Compact red tail/brake lamp beneath the fender tip with a clear plate-light window.', 'Polycarbonate, PP', 0.11, 'electrical');
  if (C.reference !== 'track') {
    const plateAssy = new THREE.Group();
    const bracket = P.shell([[-0.115, 0.946, 0], [-0.180, 0.942, 0], [-0.234, 0.905, 0], [-0.262, 0.835, 0], [-0.286, 0.755, 0]], {
      width: [0.075, 0.070, 0.085, 0.15, 0.17], thickness: 0.003, crown: 0.003, lip: 0.003, material: black, samples: 28, across: 10 });
    plateAssy.add(bracket);
    // The brochure bikes carry no registration plate, only the black backing.
    const plate = P.roundedBox(.006,.115,.18,.0025,{material:black});
    // Rear edge at -0.295: 2080 mm overall length (WM A.15) less the wheelbase and the front tyre.
    plate.position.set(-0.2765, 0.803, 0); plate.rotation.z = -0.285; plateAssy.add(plate);
    part(add, b, 'tailTidy', 'Number-plate holder', plateAssy, [-0.55, 0.12, 0], 'Swept black registration-plate carrier below the tail lamp; indicators are supplied by the electrical assembly.', 'Powder-coated steel / PP', 0.24, 'electrical');
  }

  // Two small black undertail gap fillers keep the tail coherent without hiding mechanical parts.
  for (const sd of [-1, 1]) {
    const fill = mk(new THREE.BoxGeometry(0.105, 0.009, 0.012), seamMat, 'tailGapTrim');
    fill.position.set(-0.03, 0.922, sd * 0.058); fill.rotation.z = -0.24;
    part(add, b, `tailGapTrim_${sd < 0 ? 'left' : 'right'}`, 'Tail panel gap trim', fill, [-0.25, 0.25, sd * 0.28], 'Narrow black return behind the tail panel seam.', 'EPDM', 0.015);
  }
}

// Creased cowling: rows from fin to chin, each [centre], [ridge], [shoulder], [swept edge] as x, y, z.
// Side positions come from img-005/011 and widths from img-003; both are photo estimates.
const MASK = [
  [[1.158, 1.174, 0], [1.166, 1.180, 0.044], [1.150, 1.172, 0.064], [1.130, 1.160, 0.070]],
  [[1.216, 1.116, 0], [1.230, 1.123, 0.050], [1.186, 1.120, 0.090], [1.130, 1.112, 0.102]],
  [[1.244, 1.086, 0], [1.244, 1.086, 0.084], [1.206, 1.084, 0.106], [1.131, 1.078, 0.112]],
  [[1.2705, 1.039, 0], [1.2705, 1.039, 0.086], [1.222, 1.043, 0.113], [1.134, 1.054, 0.117]],
  [[1.277, 1.028, 0], [1.277, 1.028, 0.090], [1.232, 1.028, 0.127], [1.126, 1.038, 0.143]],
  [[1.304, 0.980, 0], [1.304, 0.980, 0.084], [1.240, 0.984, 0.121], [1.166, 0.990, 0.137]],
  [[1.322, 0.946, 0], [1.309, 0.946, 0.050], [1.264, 0.946, 0.086], [1.212, 0.950, 0.101]],
  [[1.324, 0.908, 0], [1.317, 0.909, 0.014], [1.300, 0.912, 0.032], [1.283, 0.916, 0.042]],
];

function maskGeometry(lamp) {
  const gb = new P.GeoBuilder(), v = ([x, y, z], d = 0) => new THREE.Vector3(x - d, y - d * 0.4, z * (1 - d * 7));
  const wide = MASK.map(r => [3, 2, 1, 0, 1, 2, 3].map((k, i) => [r[k][0], r[k][1], (i < 3 ? -1 : 1) * r[k][2]]));
  // Each panel is smooth inside and has its own vertices, so the ridges and the step stay sharp.
  // Neighbours take their common edge from the same curve at the same steps, so no seam opens.
  const SPAN = 5, WALL = 0.0035;
  const curve = (points, n, from = 0, to = n) => {
    if (points.length < 3) return [points[0], points[0].clone().lerp(points[1], 0.5), points[1]];
    const c = new THREE.CatmullRomCurve3(points);
    return Array.from({ length: to - from + 1 }, (_, i) => c.getPoint((from + i) / n));
  };
  // Outer and inner skin of the rows from..to; every row given shapes the curves.
  const panel = (rows, cols, from = 0, to = rows.length - 1) => {
    const [outer, inner] = [0, WALL].map(d => {
      const across = rows.map(i => curve(cols.map(j => v(wide[i][j], d)), 8));
      const down = across[0].map((_, k) => curve(across.map(r => r[k]), (rows.length - 1) * SPAN, from * SPAN, to * SPAN));
      const skin = down[0].map((_, i) => down.map(c => c[i]));
      gb.grid(skin, { flip: !d });
      return skin;
    });
    return { row: i => [outer.at(i), inner.at(i)], col: k => [outer.map(r => r.at(k)), inner.map(r => r.at(k))] };
  };
  const UP = [0, 1, 2, 3], LOW = [4, 5, 6, 7];
  const [left, right] = [[0, 1, 2], [4, 5, 6]].map(cols => [UP, [3, 4], LOW].map(rows => panel(rows, cols)));
  const brow = panel(UP, [2, 3, 4], 0, 2), chin = panel(LOW, [2, 3, 4], 1, 3);
  // Turned edge around the outside, clockwise from the fin.
  const back = pair => pair.map(points => [...points].reverse());
  for (const edge of [left[0].row(0), brow.row(0), right[0].row(0), ...right.map(p => p.col(-1)),
    back(right[2].row(-1)), back(chin.row(-1)), back(left[2].row(-1)), ...left.map(p => back(p.col(0)))]) gb.grid(edge);
  // Recessed surround between the aperture and the lamp bezel; its sides follow the cheek edges.
  const seat = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([y, z]) => lamp.localToWorld(new THREE.Vector3(-0.006, y * 0.0465, z * 0.0755)));
  const side = (cheek, k) => [...cheek[0].col(k)[0].slice(2 * SPAN), ...cheek[1].col(k)[0].slice(1), ...cheek[2].col(k)[0].slice(1, SPAN + 1)];
  const wall = (edge, a, b) => {
    const inner = edge.map((p, i) => a.clone().lerp(b, i / (edge.length - 1)));
    for (const flip of [true, false]) gb.grid([edge, inner], { flip });
  };
  wall(brow.row(-1)[0], seat[0], seat[1]);
  wall(side(right, 0), seat[1], seat[2]);
  wall(chin.row(0)[0], seat[3], seat[2]);
  wall(side(left, -1), seat[0], seat[3]);
  return gb.build();
}

function buildLamp(add, b, shellMat) {
  const hl = P.headlight({ shape: 'rect', w: .150, h: 0.092, depth: 0.056, shellMaterial: M.blackPlastic, bezelMaterial: M.blackPlastic });
  hl.position.set(1.2705, 1.037, 0); hl.rotation.z = 0.515;
  hl.updateMatrixWorld(true);
  const mask = mk(maskGeometry(hl), shellMat, 'headlightMask');
  part(add, b, 'headlightMask', 'Headlight mask', mask, [0.46, 0.23, 0], 'Angular one-piece cowling with swept cheeks and a pointed chin that meets the mudguard.', 'PP, 3.5 mm wall', 0.34);
  part(add, b, 'headlight', 'Headlight', hl, [0.53, 0.12, 0], 'Compact rectangular road headlight recessed in the mask.', 'Polycarbonate lens, reflector, PP shell', 0.34, 'electrical');
  const wire = points => P.bentTube(points, .0024, { material: M.blackPlastic, bendRadius: .008, radial: 6 });
  const guard = P.mergeByMaterial(new THREE.Group().add(
    wire([[-.012, .020, -.088], [.020, .012, 0], [-.012, .020, .088]]),
    wire([[-.018, -.022, -.098], [.022, -.042, 0], [-.018, -.022, .098]]),
    wire([[-.018, -.022, -.098], [-.002, -.074, -.040], [-.002, -.074, .040], [-.018, -.022, .098]]),
    wire([[.022, -.042, 0], [-.002, -.074, 0]])));
  guard.position.copy(hl.position).add(new THREE.Vector3(.013, .007, 0)); guard.rotation.copy(hl.rotation);
  part(add, b, 'headlightGuard', 'Headlamp guard', guard, [0.62, 0.16, 0], 'Black wire guard in front of the headlamp lens.', 'Coated wire', 0.06);
}

function factoryFender(material, grey) {
  // Starts behind the fork, passes between the tubes under the yoke, then runs out to the pointed tip.
  const spine = [[1.114, .655, .078, .008, .004], [1.129, .728, .100, .012, .006], [1.150, .800, .116, .014, .008], [1.185, .862, .128, .014, .010],
    [1.232, .902, .150, .022, .030], [1.285, .911, .196, .026, .052], [1.35, .907, .194, .025, .040], [1.44, .895, .178, .023, .032],
    [1.52, .872, .152, .020, .024], [1.585, .842, .116, .015, .014], [1.622, .820, .076, .009, .005], [1.642, .806, .022, .002, .001]];
  const wing = P.shell(spine.map(([x, y]) => [x, y, 0]), { width: spine.map(p => p[2]), crown: spine.map(p => p[3]), lip: spine.map(p => p[4]),
    thickness: .0032, lipWidth: .34, material, samples: 60, across: 18 });
  if (!grey) monogram(wing);
  return wing;
}

// Crowned H on the nose, cut from flat strips and laid on the crown. Plain geometry keeps the part opaque.
function monogram(wing) {
  const gb = new P.GeoBuilder(), ray = new THREE.Raycaster();
  wing.updateMatrixWorld(true);
  const lay = (x, z) => {
    ray.set(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(wing, false)[0];
    return new THREE.Vector3(x, (hit ? hit.point.y : .85) + .0011, z);
  };
  const cx = 1.552, k = .00130; // the crown points back to the lamp (img-003)
  const strip = (a, b, n) => gb.grid([a, b].map(f => Array.from({ length: n + 1 }, (_, i) => lay(...f(i / n)))));
  const ring = r => t => { const a = .42 + t * (TAU - .84); return [cx - k * r * Math.cos(a) * .92, k * r * Math.sin(a)]; };
  strip(ring(25), ring(19.5), 28);
  const bar = (x0, x1, z0, z1) => strip(t => [cx + k * x1, k * (z0 + (z1 - z0) * t)], t => [cx + k * x0, k * (z0 + (z1 - z0) * t)], 4);
  bar(-12, 12, -12, -6); bar(-12, 12, 6, 12); bar(-3, 3, -6, 6);
  for (const z of [-15, 0, 15]) bar(-28, -20, z - 4, z + 4);
  const mark = mk(gb.build(), new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: .4, side: THREE.DoubleSide }), 'monogram');
  mark.castShadow = false;
  wing.add(mark);
}

function sportFender(white) {
  const wing=P.shell([[1.075,.8,0],[1.17,.823,0],[1.27,.85,0],[1.38,.865,0],
    [1.50,.847,0],[1.61,.812,0],[1.709,.771,0],[1.758,.742,0],[1.78,.728,0]],{
    width:[.105,.129,.15,.187,.178,.153,.127,.089,.03],
    crown:[.012,.02,.032,.039,.032,.028,.021,.015,.003],
    lip:[.008,.012,.022,.031,.023,.013,.008,.003,.001],
    thickness:.0032,lipWidth:.3,material:white,samples:60,across:20,
  });
  const pos=wing.geometry.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), z=Math.abs(pos.getZ(i));
    const ridge=.022*sstep(1.19,1.35,x)*sstep(1.68,1.4,x)*sstep(.047,.021,z);
    pos.setY(i,pos.getY(i)+ridge);
  }
  wing.geometry.computeVertexNormals();
  if (typeof document !== 'undefined') {
    // Project the original red monogram onto the crown, then restore bike axes.
    const mark=decal((c,w,h)=>{
      c.strokeStyle=c.fillStyle='#d11735'; c.lineWidth=13;
      c.beginPath(); c.arc(w/2,h/2,53,0,Math.PI*2); c.stroke();
      c.font='900 79px sans-serif'; c.textAlign='center'; c.textBaseline='middle';
      c.fillText('H',w/2,h*.54);
    },{width:144,height:144,key:'sm610:fenderMark'});
    wing.geometry.rotateX(Math.PI/2);
    const crest=skinDecal(wing,mark,{cx:1.697,cy:0,w:.076,h:.076,rot:Math.PI/2,name:'monogram'});
    crest.geometry.rotateX(-Math.PI/2);
    wing.geometry.rotateX(-Math.PI/2);
  }
  return wing;
}
