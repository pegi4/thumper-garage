// Husqvarna SM 610 i.e. MY2008–09 red/white bodywork.
// All geometry is authored in bike/world coordinates. The assembly lead owns steering and suspension rigs.
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic, decal } from '../../core/materials.js';
import { mk, stdMat, M4, mergeGeos, skinDecal } from '../xr650r/util.js';
import { numberBoard, pistonGraphic, roadMask } from './reference.js';
import { panelShell, smoothClosed, sstep, pl } from '../xr650r/surf.js';

const TAU = Math.PI * 2;

// Original drawn graphics, not textures extracted from the reference photographs.
function tankGraphic(side, C) {
  if (typeof document === "undefined") return null;
  return decal((c, w, h) => {
    c.clearRect(0, 0, w, h);

    // Dark angular lower sweep gives the white factory blocks a clean base on red or grey plastic.
    c.fillStyle = C.accent;
    c.beginPath(); c.moveTo(w * .13, h * .59); c.lineTo(w * .91, h * .39);
    c.lineTo(w * .98, h * .73); c.lineTo(w * .30, h * .96); c.closePath(); c.fill();
    c.save();
    c.transform(1, 0, -0.22, 1, 0, 0);
    c.font = `italic 900 ${h * 0.36}px Arial, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = h * 0.022;
    c.strokeStyle = '#f7f7f4'; c.fillStyle = C.accent;
    c.strokeText('Husqvarna', w * 0.54, h * 0.34);
    c.fillText('Husqvarna', w * 0.54, h * 0.34);
    c.restore();
    c.fillStyle = '#f7f7f4';
    for (let i = 0; i < 4; i++) {
      const x = w * (0.25 + i * 0.13), y = h * (0.69 - i * 0.035);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.095, y - h * 0.07);
      c.lineTo(x + w * 0.06, y + h * 0.13); c.lineTo(x - w * 0.035, y + h * 0.19); c.closePath(); c.fill();
    }
  }, { width: 1024, height: 320, key: `sm610:tank:${side}:${C.primary}:${C.secondary}` });
}

function tailGraphic(side, C) {
  if (typeof document === "undefined") return null;
  if (C.reference) return decal((c,w,h)=>{
    c.fillStyle=C.accent;
    c.beginPath(); c.moveTo(.035*w,.42*h); c.lineTo(.126*w,.04*h);
    c.lineTo(.97*w,.06*h); c.lineTo(.87*w,.95*h); c.lineTo(.17*w,.94*h); c.fill();
    c.textAlign='center'; c.textBaseline='middle';
    c.font='italic 900 126px sans-serif'; c.fillStyle='#f6f7f9';
    c.fillText('SM',.34*w,.51*h,.32*w);
    c.font='italic 900 109px sans-serif'; c.fillStyle='#ff3343';
    c.fillText('610',.684*w,.54*h,.34*w);
  },{width:640,height:180,key:'sm610:sportTail'});
  return decal((c, w, h) => {
    c.clearRect(0, 0, w, h);

    c.fillStyle = C.accent;
    c.beginPath(); c.moveTo(w * .03, h * .47); c.lineTo(w * .96, h * .16);
    c.lineTo(w * .91, h * .88); c.lineTo(w * .16, h * .94); c.closePath(); c.fill();
    c.save(); c.transform(1, 0, -0.22, 1, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#f7f7f4'; c.font = `italic 900 ${h * 0.30}px Arial, sans-serif`;
    c.fillText('SM', w * 0.43, h * 0.56);
    c.fillStyle = '#e83d32'; c.font = `italic 900 ${h * 0.27}px Arial, sans-serif`;
    c.fillText('610', w * 0.65, h * 0.56);
    c.restore();
  }, { width: 1024, height: 256, key: `sm610:tail:${side}:${C.accent}` });
}

function part(add, b, id, name, object, explode, desc, material = 'Polypropylene', massKg = 0.3, group = 'bodywork') {
  add({ id, name, group, object, parent: ['frontFender', 'headlight', 'headlightMask'].includes(id) ? b.nodes.get('steered') : b.root, explode, explodeDelay: 0,
    info: { desc, material, massKg, spec: '' } });
}

function boltPair(coords, zFn, side) {
  const bh = P.boltHeadGeometry(0.0055, 'flange');
  return coords.map(([x, y]) => [bh, M4([x, y, side * (zFn(x, y) + 0.001)], [0, side > 0 ? 0 : Math.PI, 0])]);
}

export function buildBody(ctx) {
  const { b, add, L, C } = ctx;
  const red = plastic(C.primary || '#d61b26', { roughness: 0.34 });
  const redGloss = plastic(C.primary || '#d61b26', { gloss: true });
  const white = plastic(C.secondary || '#f8f8f5', { gloss: true });
  const black = plastic(C.accent || '#161619', { roughness: 0.43 });
  const seatMat = stdMat(`sm610:seat:${C.seat}`, { color: new THREE.Color(C.seat || '#1d1d1f'), roughness: 0.82, metalness: 0 });
  const seamMat = stdMat('sm610:seams', { color: 0x09090a, roughness: 0.76 });

  // 12.5 litre tank: narrow seat nose, high cap shoulder and deep, tucked-in lower tunnel.
  const tank = P.loft([
    { pos: [0.535, 0.842, 0], w: 0.15, top: 0.036, bottom: 0.025, nTop: 3.2, nBottom: 4, tunnelW: 0.07, tunnelH: 0.025 },
    { pos: [0.596, 0.858, 0], w: 0.235, top: 0.045, bottom: 0.055, nTop: 3.2, nBottom: 4, tunnelW: 0.12, tunnelH: 0.05 },
    { pos: [0.70, 0.889, 0], w: 0.292, top: 0.080, bottom: 0.090, nTop: 3.0, nBottom: 3.7, tunnelW: 0.17, tunnelH: 0.07 },
    { pos: [0.84, 0.937, 0], w: 0.304, top: 0.100, bottom: 0.106, nTop: 2.9, nBottom: 3.7, tunnelW: 0.18, tunnelH: 0.075 },
    { pos: [0.95, 0.960, 0], w: 0.252, top: 0.075, bottom: 0.092, nTop: 2.8, nBottom: 3.4, tunnelW: 0.14, tunnelH: 0.065 },
    { pos: [1.035, 0.965, 0], w: 0.14, top: 0.042, bottom: 0.055, nTop: 2.5, nBottom: 3 },
  ], { material: C.reference ? black : redGloss, samples: 48, ring: 56, capLength: [0.025, 0.018] });
  tank.name = 'fuelTank';
  part(add, b, 'fuel_tank', 'Fuel tank (12.5 L)', tank, [0, 0.72, 0], 'Moulded fuel tank with a narrow seat nose and deep frame tunnel.', 'Cross-linked polyethylene', 2.1, 'fuel');

  const cap = new THREE.Group();
  cap.add(P.lathe([[0, 0], [0.031, 0], [0.033, 0.006], [0.030, 0.016], [0.024, 0.019], [0, 0.019]], { material: M.blackPlastic, segments: 36 }));
  const ribs = [], rib = new THREE.BoxGeometry(0.004, 0.011, 0.005);
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; ribs.push([rib, M4([Math.cos(a) * 0.031, 0.01, Math.sin(a) * 0.031], [0, -a, 0])]); }
  cap.add(mk(mergeGeos(ribs), M.blackPlastic, 'gripRibs'));
  cap.position.set(0.84, 1.036, 0); cap.rotation.z = -0.12;
  part(add, b, 'fuelCap', 'Fuel cap', cap, [0, 0.88, 0], 'Low-profile screw cap with moulded grip ribs.', 'Glass-filled nylon', 0.07, 'fuel');

  // Seat: official 910 mm low point, nearly level rider area, raised rear and narrow upward-sloping nose.
  const top = [[0.10, 0.950], [0.20, 0.944], [0.34, 0.930], [0.48, 0.916], [0.55, 0.912], [0.64, 0.920], [0.72, 0.938], [0.80, 0.958], [0.85, 0.961]];
  const th = [[0.10, 0.035], [0.22, 0.063], [0.38, 0.073], [0.55, 0.068], [0.68, 0.052], [0.80, 0.025], [0.85, 0.016]];
  const sw = [[0.10, 0.14], [0.22, 0.21], [0.38, 0.245], [0.53, 0.238], [0.66, 0.202], [0.76, 0.145], [0.85, 0.075]];
  const sections = [0.105, 0.18, 0.28, 0.39, 0.50, 0.59, 0.68, 0.76, 0.83, 0.85].map((x) => {
    const t = pl(top, x), h = pl(th, x);
    return { pos: [x, t - h / 2, 0], w: pl(sw, x), top: h / 2, bottom: h / 2, nTop: 3.5, nBottom: 5.5, wBottom: pl(sw, x) * 0.94 };
  });
  const seat = new THREE.Group();
  seat.add(mk(P.loftGeometry(sections, { samples: 64, ring: 52, capLength: [0.022, 0.012] }), seatMat, 'cover'));
  const panSecs = sections.map((s) => ({ pos: [s.pos[0], s.pos[1] - s.bottom + 0.002, 0], w: s.w * 0.91, top: 0.004, bottom: 0.006, n: 5 }));
  seat.add(mk(P.loftGeometry(panSecs, { samples: 40, ring: 28 }), M.blackPlastic, 'base'));
  part(add, b, 'seat', 'Seat (910 mm)', seat, [-0.12, 0.62, 0], `One-piece stepped supermoto saddle; dished rider area at ${Math.round((L.seatH || 0.91) * 1000)} mm and a narrow rising tank nose.`, 'PU foam, textured vinyl, PP pan', 1.8);

  // Tank/shroud seam is actual separated geometry, not a painted line.
  const shOut = smoothClosed([[0.526, 0.806], [0.69, 0.932], [0.824, 1.034], [1.028, 1.006], [1.117, 0.966], [1.142, 0.899], [1.17, 0.872], [1.155, 0.802], [1.111, 0.727], [1.055, 0.661], [1.005, 0.637], [0.968, 0.669], [0.942, 0.735], [0.843, 0.785], [0.724, 0.766], [0.592, 0.786]], 6);
  const baseZ = (x, y) => 0.157 + 0.019 * sstep(0.98, 0.70, y)
    + 0.019 * Math.exp(-(((x - 0.98) / 0.13) ** 2) - (((y - 0.78) / 0.16) ** 2))
    + 0.012 * sstep(0.86, 0.72, x)
    - 0.016 * sstep(1.075, 1.17, x) * sstep(0.73, 0.91, y)
    - 0.008 * Math.exp(-(((x - 1.035) / 0.075) ** 2) - (((y - 0.84) / 0.06) ** 2));
  // Flared leading lip and a tapered recess swept back towards the saddle.
  const shZ = C.reference ? (x,y) => {
    const t = (x-.77)/.24;
    const r = Math.hypot((t-.58)*1.76,(y-.872-.045*t)/(.026+.046*Math.max(0,t)));
    return baseZ(x,y)+.01-.021*sstep(1.05,.05,r);
  } : baseZ;
  // The red/black cut rises in one clean diagonal from the seat nose to the high front corner.
  const ventOut = smoothClosed([[0.643, 0.794], [0.72, 0.800], [0.91, 0.832], [1.09, 0.870], [1.132, 0.871], [1.145, 0.861], [1.133, 0.795], [1.094, 0.728], [1.047, 0.674], [1.006, 0.658], [0.972, 0.670], [0.94, 0.735], [0.843, 0.785], [0.724, 0.766], [0.592, 0.786]], 5);
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right', g = new THREE.Group();
    const shell = mk(panelShell(shOut, shZ, { thickness: 0.0032, roll: 0.005, flange: 0.009, side: sd, samples: 92, rings: C.reference ? 20 : 12, center: C.reference ? [.905,.9] : null, edgeBias: C.reference ? 1 : 1.7 }), red, 'redShroud');
    g.add(shell);
    // Moulded shelf closing the gap between the tank shoulder and the
    // shroud, visible looking down past the bars in the rider camera.
    g.add(P.shell([[.635,.88,.133*sd],[.733,.955,.143*sd],[.821,1.012,.144*sd],
      [.95,.997,.136*sd],[1.045,.967,.132*sd]],
      {width:[.049,.039,.037,.057,.063],thickness:.003,crown:.006,lip:.003,material:red,samples:20,across:8}));
    const graphic = C.reference ? pistonGraphic() : tankGraphic(sd, C);
    if (graphic && C.reference) skinDecal(shell, graphic, {cx:1.056,cy:.924,w:.093,h:.093,side:sd});
    else if (graphic) skinDecal(shell, graphic, { cx: .922, cy: .941, w: .354, h: .117, rot: -.14, side: sd, minN: .25 });
    // Black forward radiator intake panel follows the same compound curvature, raised only 1.2 mm.
    const vz = (x, y) => shZ(x, y) + 0.0026;
    g.add(mk(panelShell(ventOut, vz, { thickness: 0.0018, roll: 0.002, flange: 0.002, side: sd, samples: 72, rings: 9 }), black, 'radiatorIntake'));
    g.add(mk(mergeGeos(boltPair([[0.79, 0.944], [1.01, 0.667]], shZ, sd)), M.zincBolt, 'shroudBolts'));
    part(add, b, `radiatorShroud_${nm}`, `Radiator shroud (${nm})`, g, [0.12, 0.32, sd * 0.40], 'Sculpted shroud overlapping the tank, with a separate black forward radiator intake and rolled panel returns.', 'PP, 3.2 mm wall', 0.42);
  }

  // Airbox covers sit below the seat; the white tail panels above them carry the model identity.
  const sideOut = smoothClosed([[0.11, 0.864], [0.23, 0.889], [0.39, 0.878], [0.51, 0.846], [0.59, 0.821], [0.635, 0.785], [0.615, 0.681], [0.542, 0.617], [0.364, 0.647], [0.23, 0.705], [0.15, 0.799]], 6);
  const sideZ = (x, y) => 0.116 + 0.025 * Math.sin(Math.PI * sstep(0.10, 0.56, x)) + 0.012 * sstep(0.73, 0.87, y);
  const tailOut = C.reference ? smoothClosed([[-.17,.943],[-.05,.957],[.093,.945],[.26,.912],
    [.425,.861],[.34,.807],[.196,.815],[.04,.858],[-.145,.903]],4) : smoothClosed([[-0.17, 0.935], [-0.055, 0.952], [0.085, 0.947], [0.24, 0.917], [0.34, 0.881], [0.24, 0.861], [0.09, 0.867], [-0.055, 0.886], [-0.155, 0.902]], 5);
  const tailZ = C.reference ? (x,y)=>.103+.06*sstep(-.14,.28,x)+.004*sstep(.84,.9,y) : (x, y) => 0.098 + 0.032 * sstep(-0.18, 0.22, x) + 0.008 * Math.sin(Math.PI * sstep(0.86, 0.96, y));
  for (const sd of [-1, 1]) {
    const nm = sd < 0 ? 'left' : 'right';
    const sg = new THREE.Group();
    sg.add(mk(panelShell(sideOut, sideZ, { thickness: 0.003, roll: 0.0045, flange: 0.009, side: sd, samples: 82, rings: 10 }), black, 'airboxCover'));
    sg.add(mk(mergeGeos(boltPair([[0.20, 0.858], [0.44, 0.690]], sideZ, sd)), M.zincBolt, 'panelBolts'));
    part(add, b, `sidePanel_${nm}`, `Side panel (${nm})`, sg, [-0.03, 0.22, sd * 0.37], 'Black airbox side cover, dished around the subframe and separated from the tail graphic panel.', 'PP, 3 mm wall', 0.28);
    const tg = new THREE.Group(), tm = mk(panelShell(tailOut, tailZ, { thickness: 0.0028, roll: 0.004, flange: 0.008, side: sd, samples: 82, rings: 10 }), white, 'tailPanel');
    tg.add(tm);
    const graphic = tailGraphic(sd, C);
    if (graphic && C.reference) skinDecal(tm,graphic,{cx:.199,cy:.869,w:.312,h:.088,rot:-.217,side:sd});
    else if (graphic) skinDecal(tm, graphic, { cx: 0.147, cy: 0.91, w: 0.195, h: 0.064, rot: -0.15, side: sd, minN: 0.25, offset: 0.0008 });
    part(add, b, `tailPanel_${nm}`, `Tail panel (${nm})`, tg, [-0.20, 0.30, sd * 0.40], 'White pointed tail side panel with black and red SM 610 graphics.', 'PP, 2.8 mm wall', 0.20);
  }

  // White rear fender: broad under-seat root, narrow flexible tail and downturned skirts.
  const rf = P.shell([[0.34, 0.884, 0], [0.22, 0.915, 0], [0.08, 0.944, 0], [-0.055, 0.963, 0], [-0.16, 0.971, 0], [-0.245, 0.969, 0], [-0.30, 0.953, 0]], {
    width: [0.14, 0.20, 0.215, 0.19, 0.15, 0.11, 0.075], thickness: 0.0032,
    crown: [0.017, 0.023, 0.025, 0.024, 0.019, 0.013, 0.008], lip: [0.025, 0.038, 0.043, 0.031, 0.020, 0.012, 0.007], lipWidth: 0.28,
    material: white, samples: 56, across: 18 });
  part(add, b, 'rearFender', 'Rear fender', rf, [-0.40, 0.36, 0], 'White crowned rear mudguard with deep under-seat skirts and a narrow flexible tail.', 'PP, 3.2 mm wall', 0.48);

  // Front mudguard is world-space by contract; lead reparents/transforms it with steering.
  const ff = C.reference ? sportFender(white) : P.shell([[1.075, 0.800, 0], [1.16, 0.817, 0], [1.25, 0.842, 0], [1.35, 0.863, 0], [1.45, 0.862, 0], [1.54, 0.847, 0], [1.615, 0.827, 0], [1.680, 0.812, 0]], {
    width: [0.105, 0.132, 0.150, 0.154, 0.139, 0.105, 0.055, 0.006], thickness: 0.0032,
    crown: [0.010, 0.016, 0.023, 0.027, 0.026, 0.021, 0.013, 0.002], lip: [0.008, 0.012, 0.016, 0.019, 0.017, 0.012, 0.006, 0.001], lipWidth: 0.24,
    material: white, samples: 60, across: 18 });
  part(add, b, 'frontFender', 'Front mudguard', ff, [0.36, 0.22, 0], 'White supermoto front mudguard, broad over the 120/70 tyre and swept down at its pointed leading tip.', 'PP, 3.2 mm wall', 0.32);

  if (C.reference === 'track') numberBoard(ctx);
  else if (C.reference) {
    const {cowl,unit} = roadMask();
    part(add,b,'headlightMask','Headlight mask',cowl,[.46,.23,0],'Faceted shroud with a recessed aperture.');
    part(add,b,'headlight','Twin road lamps',unit,[.53,.12,0],'Stacked rectangular lenses in a common housing.','Polycarbonate, PP',.34,'electrical');
  } else buildLamp(add, b, black);

  // Tail lamp and the separate downturned registration-plate holder.
  const tl = P.tailLight({ w: 0.082, h: 0.036, d: 0.035 });
  tl.position.set(-0.274, 0.944, 0); tl.rotation.z = -0.12;
  part(add, b, 'tailLight', 'Tail light', tl, [-0.54, 0.30, 0], 'Compact red tail/brake lamp beneath the fender tip with a clear plate-light window.', 'Polycarbonate, PP', 0.11, 'electrical');
  if (C.reference !== 'track') {
    const plateAssy = new THREE.Group();
    const bracket = P.shell([[-0.255, 0.936, 0], [-0.300, 0.892, 0], [-0.326, 0.826, 0], [-0.354, 0.758, 0]], {
      width: [0.07, 0.095, 0.15, 0.17], thickness: 0.003, crown: 0.003, lip: 0.003, material: black, samples: 28, across: 10 });
    plateAssy.add(bracket);
    const plate = P.roundedBox(.008,.115,.18,.003,{material:white});
    plate.position.set(-0.343, 0.801, 0); plate.rotation.z = -0.38; plateAssy.add(plate);
    part(add, b, 'tailTidy', 'Number-plate holder', plateAssy, [-0.55, 0.12, 0], 'Swept black registration-plate carrier below the tail lamp; indicators are supplied by the electrical assembly.', 'Powder-coated steel / PP', 0.24, 'electrical');
  }

  // Two small black undertail gap fillers keep the tail coherent without hiding mechanical parts.
  for (const sd of [-1, 1]) {
    const fill = mk(new THREE.BoxGeometry(0.105, 0.009, 0.012), seamMat, 'tailGapTrim');
    fill.position.set(-0.13, 0.914, sd * 0.074); fill.rotation.z = -0.09;
    part(add, b, `tailGapTrim_${sd < 0 ? 'left' : 'right'}`, 'Tail panel gap trim', fill, [-0.25, 0.25, sd * 0.28], 'Narrow black return behind the tail panel seam.', 'EPDM', 0.015);
  }
}

function buildLamp(add, b, black) {
  // Angular black mask around a compact rectangular lamp. Panel coordinates (u=z, v=y), depth becomes +X.
  const maskOut = smoothClosed([[-0.067, 1.154], [0, 1.171], [0.067, 1.154], [0.104, 1.108], [0.116, 1.026], [0.093, 0.952], [0.055, 0.918], [-0.055, 0.918], [-0.093, 0.952], [-0.116, 1.026], [-0.104, 1.108]], 5);
  const maskDepth = (u, v) => 1.207 + 0.025 * (1 - Math.min(1, (u / 0.12) ** 2)) + -0.56 * (v - 1.04);
  const maskGeo = panelShell(maskOut, maskDepth, { thickness: 0.0035, roll: 0.0045, flange: 0.010, samples: 86, rings: 10, center: [0, 1.045] });
  maskGeo.rotateY(Math.PI / 2);
  const mask = mk(maskGeo, black, 'headlightMask');
  part(add, b, 'headlightMask', 'Headlight mask', mask, [0.46, 0.23, 0], 'Angular black headlight surround with wrapped side returns.', 'PP, 3.5 mm wall', 0.34);
  for (const sign of [-1,1]) {
    const cheek = P.shell([[1.156,1.127,sign*.066],[1.151,1.057,sign*.106],[1.185,.989,sign*.103],[1.245,.931,sign*.064]],
      {width:[.039,.111,.117,.077],crown:.012,lip:.008,up:[0,0,sign],material:black,samples:18,across:8});
    mask.add(cheek);
  }
  const hl = P.headlight({ shape: 'rect', w: .151, h: 0.087, depth: 0.056, shellMaterial: M.blackPlastic, bezelMaterial: black });
  hl.position.set(1.252, 1.026, 0); hl.rotation.z = 0.40;
  part(add, b, 'headlight', 'Headlight', hl, [0.53, 0.12, 0], 'Compact rectangular road headlight recessed in the mask.', 'Polycarbonate lens, reflector, PP shell', 0.34, 'electrical');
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
