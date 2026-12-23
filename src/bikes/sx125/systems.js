// Aprilia SX 125 4T (2021 Euro 5 KT) — exhaust, cooling, intake/EFI, fuel plumbing
// and remaining electricals. All geometry is static and authored in bike-root metres
// (+X forward, +Y up, +Z rider's right). Exhaust routes and part IDs are shared with
// workshop.js. Engine-owned parts (starter motor, spark plug, ECU) and body lighting
// are deliberately not duplicated here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { at, batch, V } from './layout.js';
import { sx125ExhaustRoutes, sx125HeaderBendRadius } from './workshop.js';

const Y = V(0, 1, 0);
const Z = V(0, 0, 1);
const DEG = Math.PI / 180;

// Engine endpoints finalized by the engine author (root metres).
const ENGINE = {
  pumpInlet: V(.800, .446, .091),
  thermostat: V(.796, .602, .055),
  sparkPlugCap: V(.765, .675, 0),
  starterTerminal: V(.625, .536, .028),
  clutchCableArm: V(.586, .519, .096),
  clutchFaceZ: .127,
};

// Frame-aligned quaternion: local X follows dir, local Y stays as upright as possible.
function frameQuat(dir) {
  const X = dir.clone().normalize();
  const up = Math.abs(X.y) > .98 ? V(1, 0, 0) : Y;
  const Yl = up.clone().addScaledVector(X, -up.dot(X)).normalize();
  const Zl = new THREE.Vector3().crossVectors(X, Yl).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Yl, Zl));
}
const v3 = (a) => (a && a.isVector3 ? a.clone() : Array.isArray(a) ? V(a[0], a[1], a[2] ?? 0) : V());

// Partial curved heat shield around the cylindrical catalyst. Built in catalyst-local coordinates.
function catHalfShield(name, { upper = true, length = .145, width = .078, crown = .024, gap = .007, radius = .033, thickness = .0022, slots = false, plain = false, material = M.blackSteel } = {}) {
  const sign = upper ? 1 : -1;
  const yBase = sign * (radius + gap - crown);
  const x0 = .006, x1 = length - .006;
  const path = [V(x0, yBase, 0), V((x0 + x1) / 2, yBase, 0), V(x1, yBase, 0)];
  const geo = P.shellGeometry(path, {
    width, thickness, crown, lip: .0045, lipWidth: .16,
    up: [0, sign, 0], samples: 18, across: 16,
  });
  const g = new THREE.Group();
  g.name = name;
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'shieldShell';
  g.add(mesh);

  // Rolled stiffening ribs following the crown on the outer face (merged with the shell material).
  const ribs = new P.GeoBuilder();
  const span = Array.isArray(width) ? Math.max(...width) : width;
  if (slots) for (const u of [.40, .50, .60, .70]) {
    // Slanted pressed louvres on the visible face.
    const rib = new RoundedBoxGeometry(.008, .0050, .040, 1, .0015);
    ribs.add(rib, new THREE.Matrix4().makeRotationY(-.62).setPosition(length * u, yBase + sign * (crown * .94 + thickness * .5), 0));
  }
  else if (!plain) for (const zOff of [-span * .22, span * .22]) {
    for (const x of [x0 + .018, x1 - .018]) {
      const y = yBase + crown * (1 - Math.pow((zOff / (span / 2)), 2)) + sign * (thickness * .5 + .0018);
      ribs.add(new THREE.BoxGeometry(.008, .0024, .022),
        new THREE.Matrix4().makeTranslation(x, y, zOff));
    }
  }
  const ribMesh = new THREE.Mesh(ribs.build(), material);
  ribMesh.name = 'ribs';
  g.add(ribMesh);

  // Mounting spacers and bolts down to the catalyst shell / welded lugs.
  const hw = new P.GeoBuilder();
  const bolt = P.boltHeadGeometry(.006, 'flange');
  for (const x of slots ? [x0 + .055, x1 - .050] : [x0 + .012, x1 - .012]) for (const s of slots || plain ? [0] : [-1, 1]) {
    const z = s * span * .30;
    const yShield = yBase + crown * (1 - Math.pow((z / (span / 2)), 2)) + sign * (thickness * .5);
    const pShield = V(x, yShield, z);
    const pCat = V(x, sign * .029, z);
    const mid = pShield.clone().lerp(pCat, .5);
    const len = pShield.distanceTo(pCat);
    const spacer = new THREE.CylinderGeometry(.0048, .0052, Math.max(.004, len), 8);
    const q = new THREE.Quaternion().setFromUnitVectors(Y, pCat.clone().sub(pShield).normalize());
    const m = new THREE.Matrix4().compose(mid, q, V(1, 1, 1));
    hw.add(spacer, m);
    hw.add(bolt, new THREE.Matrix4().compose(pShield.clone().addScaledVector(pCat.clone().sub(pShield).normalize(), -.0015), q, V(1, 1, 1)));
  }
  const hwMesh = new THREE.Mesh(hw.build(), M.blackSteel);
  hwMesh.name = 'spacersBolts';
  g.add(hwMesh);
  return g;
}

// Oval can along local X with the inlet at +X, hard seams and a long tapered end cap.
// Proportions follow the 2021 fiche and right-side photo; the overall length is unchanged.
function silencer(overall, dia) {
  const tail = .095, nose = .048, stub = .062, L = (overall - tail - nose - stub) / 2;
  const W = dia * .72, ring = 40, g = new THREE.Group();
  const oval = (x, k = 1) => ({ pos: [x, 0, 0], w: W * k, h: dia * k, n: 2.2 });
  const round = (x, d) => ({ pos: [x, 0, 0], w: d, h: d, n: 2 });
  const skin = (sections, material, samples) =>
    g.add(new THREE.Mesh(P.loftGeometry(sections, { caps: 'none', samples, ring }), material));
  skin([oval(L), oval(-L)], M.stainless, 4);
  skin([oval(L), round(L + nose, .052)], M.stainless, 3);
  skin([oval(-L), round(-L - tail, .056)], M.stainless, 4);
  for (const x of [L, -L]) skin([oval(x + .003, 1.012), oval(x - .003, 1.012)], M.steel, 1);
  const pipe = (points, material) => g.add(P.lathe(points, { segments: 24, axis: 'x', closed: true, material }));
  pipe([[.0225, L + nose - .010], [.024, L + nose - .010], [.024, L + nose + stub], [.0225, L + nose + stub]], M.stainless);
  // Cut end: thin rim around a dark perforated core.
  const end = -L - tail;
  pipe([[.0180, end], [.0285, end], [.0285, end + .008], [.0180, end + .008]], M.steel);
  pipe([[.0165, end + .002], [.0182, end + .002], [.0182, end + .090], [.0165, end + .090]], M.blackSteel);
  g.add(P.lathe([[0, end + .088], [.0175, end + .088]], { segments: 20, axis: 'x', material: M.blackSteel }));
  g.userData = { length: 2 * L,
    inlet: { pos: V(L + nose + stub, 0), dir: V(1, 0) }, outlet: { pos: V(end, 0), dir: V(-1, 0) } };
  return g;
}

// The aprilia wordmark on the can as plain black geometry, wrapped onto the oval. No texture.
function lettering(W, H) {
  const pos = [], quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  let x0 = 0;
  const rect = (x, y, w, h) => {
    const n = Math.max(1, Math.round(h / .35));
    for (let i = 0; i < n; i++) quad([x0 + x, y + h * i / n], [x0 + x + w, y + h * i / n], [x0 + x + w, y + h * (i + 1) / n], [x0 + x, y + h * (i + 1) / n]);
  };
  const arc = (cx, cy, rx, ry, from, to, t = .24) => {
    const n = Math.max(4, Math.round((to - from) / 24));
    const p = (i, k) => { const a = (from + (to - from) * i / n) * DEG; return [x0 + cx + (rx - k) * Math.cos(a), cy + (ry - k) * Math.sin(a)]; };
    for (let i = 0; i < n; i++) quad(p(i, t), p(i, 0), p(i + 1, 0), p(i + 1, t));
  };
  const a = () => { arc(.42, .30, .42, .30, 0, 360, .19); arc(.42, .62, .42, .38, 0, 160, .22); rect(.60, 0, .24, .64); x0 += .98; };
  const i = () => { rect(0, 0, .25, 1); rect(0, 1.14, .25, .24); x0 += .39; };
  a();
  rect(0, -.40, .25, 1.40); arc(.45, .50, .45, .50, 0, 360); x0 += 1.02; // p
  rect(0, 0, .25, 1); arc(.52, .48, .52, .52, 85, 160); x0 += .64; // r
  i(); rect(0, 0, .25, 1.38); x0 += .39; i(); a();
  const width = x0 - .14, scale = .128 / width;
  const out = [];
  for (let k = 0; k < pos.length; k += 2) {
    // Read from the right side: the word runs forward and down along the can.
    const x = (pos[k] - width / 2) * scale - .082, y = (pos[k + 1] - .5) * scale * 1.12;
    out.push(x, y, W / 2 * Math.pow(1 - Math.pow(Math.abs(y) / (H / 2), 2.2), 1 / 2.2) + .0011);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.map((_, k) => +(k % 3 === 2)), 3));
  const n = out.length / 3;
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  geo.setIndex([...Array(n).keys()]);
  return new THREE.Mesh(geo, M.blackPlastic);
}

// ───────────────────────────── EXHAUST ─────────────────────────────
// Heat-dulled steel: the front pipe is darker than the brushed silencer in the 2021 photo.
const pipeSteel = withFinish(new THREE.MeshStandardMaterial({ color: 0x96928d, metalness: 1, roughness: .34 }), 'brushed');

function buildExhaust(ctx) {
  const { part, L } = ctx;
  const route = sx125ExhaustRoutes.header;

  // One continuous E5 front pipe from L.exhaustPort to L.mufflerIn.
  const pipe = P.headerPipe(route, .019, {
    bendRadius: sx125HeaderBendRadius, tint: false, flange: true, material: pipeSteel,
  });
  const header = new THREE.Group();
  header.name = 'header';
  header.add(pipe);

  // Catalytic collector beside the cylinder (route[4]..route[5]), as drawn in the 2021 exhaust fiche.
  const c0 = route[4].clone(), c1 = route[5].clone();
  const catDir = c1.clone().sub(c0);
  const catLen = catDir.length();
  const catQ = frameQuat(catDir);
  const catOrigin = c0.clone().addScaledVector(catDir.clone().normalize(), -.012);
  const catTotal = catLen + .024;
  const catR = .033;
  const catGroup = new THREE.Group();
  catGroup.name = 'catalyticCollector';
  catGroup.position.copy(catOrigin);
  catGroup.quaternion.copy(catQ);
  const catBody = P.lathe([
    [0, 0], [.024, 0], [.024, .012], [catR, .040], [catR, catTotal - .040],
    [.024, catTotal - .012], [.024, catTotal], [0, catTotal],
  ], { segments: 28, axis: 'x', closed: false, material: pipeSteel });
  catBody.name = 'catBody';
  catGroup.add(catBody);
  // Heavy weld beads at both ends of the catalyst can.
  for (const x of [.038, catTotal - .038]) {
    const ringM = P.lathe([
      [catR + .0005, x - .0035], [catR + .0022, x - .0035], [catR + .0022, x + .0035], [catR + .0005, x + .0035],
    ], { segments: 28, axis: 'x', closed: true, material: M.steel });
    ringM.name = 'weldBead';
    catGroup.add(ringM);
  }
  // The E5 front pipe hangs between the head flange and the silencer slip joint.
  const canDir = L.outlet.clone().sub(L.mufflerIn).normalize();
  const slipSleeve = P.lathe([
    [.0175, -.020], [.019, -.020], [.0225, -.005], [.0225, .033],
    [.021, .033], [.021, -.004], [.0175, -.020],
  ], { segments: 28, axis: 'x', closed: true, material: pipeSteel });
  slipSleeve.name = 'silencerSlipSleeve';
  slipSleeve.position.copy(L.mufflerIn);
  slipSleeve.quaternion.copy(frameQuat(canDir));
  header.add(catGroup, slipSleeve);
  part('header', 'E5 complete exhaust front pipe & catalytic collector', 'exhaust', header, [.17, -.17, .48],
    'One-piece E5 header pipe 2B007781: turns back in front of the cylinder head, passes the catalytic collector on the right of the cylinder and runs behind the frame to the silencer slip joint. Order from the 2021 fiche and photo; coordinates are estimates.', 'Stainless steel', 2.35);

  // Port gasket (OEM 2B007065) at the head face.
  const d0 = route[1].clone().sub(route[0]).normalize();
  const gasketMat = new THREE.MeshStandardMaterial({ color: 0xb8743a, metalness: .75, roughness: .45 });
  const gasket = P.lathe([
    [.0195, -.0015], [.033, -.0015], [.033, .0015], [.0195, .0015], [.0195, -.0015],
  ], { segments: 28, axis: 'z', closed: true, material: gasketMat });
  gasket.name = 'exhaustPortGasket';
  gasket.position.copy(route[0]).addScaledVector(d0, .0035);
  gasket.quaternion.setFromUnitVectors(Z, d0);
  part('exhaust_gasket', 'Exhaust port gasket', 'exhaust', gasket, [.42, .07, .27],
    'Crush gasket sealing the header flange to the cylinder-head exhaust port (OEM 2B007065).', 'Composite fibre / copper', .018);

  // Muffler inlet clamp (OEM 2B007855).
  const clamp = P.exhaustClamp({ dia: .048, width: .015, material: M.stainless });
  clamp.position.copy(L.mufflerIn).addScaledVector(canDir, .014);
  const clampCross = new THREE.Vector3().crossVectors(Z, canDir);
  clamp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(clampCross, Z, canDir));
  part('exhaust_clamp', 'Silencer clamp with M8 screw', 'exhaust', clamp, [.07, -.04, .55],
    'Band clamp joining the front pipe to the stainless silencer inlet (OEM 2B007855).', 'Stainless steel', .09);

  // High right stainless silencer. Overall inlet-to-outlet span matches L.mufflerIn → L.outlet = 615 mm at 35°.
  const canDia = .128;
  const canOverall = L.mufflerIn.distanceTo(L.outlet);
  const can = silencer(canOverall, canDia);
  const canBodyLen = can.userData.length;
  can.name = 'muffler';
  const inletLocal = can.userData.inlet.pos.clone();
  const outletLocal = can.userData.outlet.pos.clone();
  const canQ = frameQuat(L.mufflerIn.clone().sub(L.outlet)); // local +X points toward the inlet
  can.quaternion.copy(canQ);
  can.position.copy(L.mufflerIn).sub(inletLocal.clone().applyQuaternion(canQ));
  const outletWorld = can.position.clone().add(outletLocal.clone().applyQuaternion(canQ));
  ctx.exhaustOutlet = outletWorld.clone();

  // Two welded lugs on the can (2021 fiche) with rubber-bushed subframe hangers.
  const W = canDia * .72, Hc = canDia, Lb = canBodyLen / 2;
  const strapXs = [Lb * .48, -Lb * .42];
  const hangerTargets = [
    V(.215, .750, .107), // underside of the rising right subframe stay
    V(.043, .890, .093), // outboard face of the high right seat rail
  ];
  const hangerRoutes = [
    [V(.201, .671, .085), V(.205, .738, .089)],
    [V(.043, .796, .094)],
  ];
  const canInverse = canQ.clone().invert();
  const canLocal = (w) => w.clone().sub(can.position).applyQuaternion(canInverse);
  const hangerUp = V(1, 0, 0).applyQuaternion(canInverse).toArray();
  const strapBits = [];
  for (let i = 0; i < strapXs.length; i++) {
    const x = strapXs[i];
    const top = V(x, Hc / 2 + .006, 0);
    const tLocal = canLocal(hangerTargets[i]);
    strapBits.push(P.rectTube([top, ...hangerRoutes[i].map(canLocal), tLocal], .004, .020, {
      bendRadius: .012, up: hangerUp, material: M.blackSteel, name: 'hangerArm',
    }));
    strapBits.push(at(P.roundedBox(.046, .010, .030, .004, { material: M.stainless }), x, Hc / 2 + .001));
    // Rubber bush + bolt at the lug and a mounting foot at the subframe.
    const bush = new THREE.Mesh(new THREE.CylinderGeometry(.010, .010, .018, 14).rotateX(Math.PI / 2), M.rubber);
    bush.name = 'hangerBush'; bush.position.copy(top);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0045, .032, 6).rotateX(Math.PI / 2), M.zincBolt);
    bolt.name = 'hangerBolt'; bolt.position.copy(top);
    const footAxis = i === 0 ? V(0, -1, 0) : Z;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(.023, .016, .006), M.blackSteel);
    foot.name = 'hangerFoot'; foot.position.copy(tLocal);
    foot.quaternion.copy(canInverse).multiply(new THREE.Quaternion().setFromUnitVectors(Z, footAxis));
    const footBolt = P.bolt({ d: .008, len: .016, head: 'flange' });
    footBolt.name = 'hangerFootBolt';
    footBolt.position.copy(canLocal(hangerTargets[i].clone().addScaledVector(footAxis, .003)));
    footBolt.quaternion.copy(foot.quaternion);
    strapBits.push(bush, bolt, foot, footBolt);
  }
  can.add(lettering(W, Hc));
  for (const s of strapBits) can.add(s);
  part('muffler', 'High-mount stainless steel silencer', 'exhaust', can, [-.32, .19, .56],
    'Oval brushed-stainless E5 silencer 2B007007, about 615 mm overall at 35° upsweep on the right, with a tapered open end cap, twin welded lugs and rubber-bushed subframe hangers.', 'Stainless steel', 4.25);

  // Three-piece heat protection around the collector (OEM 2B008170 / 2B004444 / 2B008359).
  const shieldPlace = (obj) => {
    const g = new THREE.Group();
    obj.rotation.x = -Math.PI / 2; // the outer half faces the rider's right
    g.add(obj);
    g.position.copy(catOrigin);
    g.quaternion.copy(catQ);
    return g;
  };
  const putCatPart = (id, name, local, explode, desc, material, mass) => {
    const obj = shieldPlace(local);
    obj.name = id;
    part(id, name, 'exhaust', obj, explode, desc, material, mass);
  };
  putCatPart('muffler_protection', 'Collector outer protection cover', catHalfShield('upperCover', {
    upper: true, length: catTotal + .020, width: [.050, .076, .082, .082, .070, .044], crown: .025, gap: .008, slots: true, material: M.blackPlastic,
  }), [-.05, -.12, .40],
  'Upper dark heat-resistant cover outside the catalyst (OEM 2B008170).', 'Pressed steel, dark heat-resistant finish', .22);
  putCatPart('heat_shield', 'Catalytic collector inner heat shield', catHalfShield('innerShield', {
    upper: true, length: catTotal - .045, width: .054, crown: .015, plain: true, gap: .0032, thickness: .0014, material: M.stainless,
  }), [.03, -.10, .33],
  'Thin stainless inner heat shield under the outer cover, spaced off the catalyst shell (OEM 2B004444).', 'Stainless steel', .11);
  putCatPart('silencer_protection', 'Collector inner protection cover', catHalfShield('lowerCover', {
    upper: false, length: catTotal - .012, width: [.044, .068, .074, .074, .066, .040], crown: .020, gap: .004,
  }), [-.03, -.20, .44],
  'Dark heat-resistant half shell between the catalyst and the cylinder (OEM 2B008359).', 'Pressed steel, dark heat-resistant finish', .22);

  // Wide-band lambda sensor in the header ahead of the catalyst.
  const lambda = new THREE.Group();
  lambda.name = 'lambda_sensor';
  const headerSample = route[1].clone().lerp(route[2], .5);
  const probeAxis = V(.22, -.55, -.80).normalize();
  const bossPoint = headerSample.clone().addScaledVector(probeAxis, .019);
  const sensor = new THREE.Group();
  sensor.name = 'lambdaProbe';
  sensor.position.copy(bossPoint);
  sensor.quaternion.setFromUnitVectors(Y, probeAxis);
  const sBung = P.lathe([
    [.006, -.002], [.013, -.002], [.013, .006], [.010, .008], [.006, .008], [.006, -.002],
  ], { segments: 18, axis: 'y', closed: true, material: M.steel });
  sBung.name = 'weldBoss';
  const sProbe = P.lathe([
    [0, -.024], [.0045, -.024], [.005, -.018], [.0065, -.004], [.007, .004], [.0095, .006], [.0095, .015],
    [.008, .017], [.008, .031], [.007, .034], [.007, .050], [.005, .055], [0, .055],
  ], { segments: 20, axis: 'y', material: M.steel });
  sProbe.name = 'probeBody';
  const sHex = P.lathe([
    [.0075, .006], [.012, .006], [.012, .015], [.0075, .015], [.0075, .006],
  ], { segments: 6, axis: 'y', closed: true, material: M.zincBolt });
  sHex.name = 'hexNut';
  const sCap = P.lathe([
    [0, .050], [.0065, .050], [.0065, .059], [.0045, .063], [.0045, .070], [0, .070],
  ], { segments: 16, axis: 'y', material: M.blackPlastic });
  sCap.name = 'connectorCap';
  sensor.add(sBung, sProbe, sHex, sCap);
  lambda.add(sensor);
  const cableStart = bossPoint.clone().addScaledVector(probeAxis, .070);
  const lambdaCable = P.hose([
    cableStart.toArray(),
    cableStart.clone().addScaledVector(probeAxis, .012).toArray(),
    V(.886, .500, -.050), V(.858, .540, -.092), V(.834, .610, -.098), V(.815, .690, -.114), // left harness branch
  ], .0034, { clamps: false });
  lambda.add(lambdaCable);
  part('lambda_sensor', 'Lambda oxygen sensor', 'electrical', lambda, [.09, .15, .49],
    'Four-wire lambda probe screwed into the E5 front pipe ahead of the catalyst; reports exhaust oxygen to the injection ECU.', 'Stainless steel and high-temperature ceramic', .11);
}

// ───────────────────────────── COOLING ─────────────────────────────
function buildCooling(ctx) {
  const { part, L } = ctx;

  // Single central radiator behind the steering head; local +Z faces forward after Y rotation.
  const radW = .200, radH = .255, radD = .042;
  const radiator = P.radiator({ w: radW, h: radH, d: radD, filler: false, material: M.blackCastAlu });
  radiator.name = 'radiator';
  radiator.position.set(.955, .735, 0);
  radiator.rotation.y = Math.PI / 2;
  // Rubber mounting grommets on the two side tabs.
  const grommets = new P.GeoBuilder();
  for (const s of [-1, 1]) {
    const r = new THREE.CylinderGeometry(.008, .008, .012, 12).rotateX(Math.PI / 2);
    grommets.add(r, new THREE.Matrix4().makeTranslation(s * (radW / 2 + .020), radH * .25, 0));
    grommets.add(new THREE.CylinderGeometry(.004, .004, .017, 8).rotateX(Math.PI / 2),
      new THREE.Matrix4().makeTranslation(s * (radW / 2 + .020), radH * .25, 0));
  }
  const grommetMesh = new THREE.Mesh(grommets.build(), M.rubber);
  grommetMesh.name = 'mountGrommets';
  radiator.add(grommetMesh);
  radiator.updateMatrix();
  const radIn = radiator.userData.inlet.clone().applyQuaternion(radiator.quaternion).add(radiator.position);
  const radOut = radiator.userData.outlet.clone().applyQuaternion(radiator.quaternion).add(radiator.position);
  part('radiator', 'Coolant radiator', 'cooling', radiator, [.27, .18, .05],
    'Single aluminium cross-flow radiator with brazed core, upper/lower tanks and rubber-isolated side mounts (OEM 2R000399).', 'Aluminium core, nylon tanks', .92);

  // Separate pressure cap on the right-hand end of the top tank.
  const capBaseLocal = V(-radW * .32, radH / 2, 0);
  const capBaseWorld = capBaseLocal.clone().applyQuaternion(radiator.quaternion).add(radiator.position);
  const capGrp = new THREE.Group();
  capGrp.name = 'radiator_cap';
  capGrp.position.copy(capBaseWorld);
  const capNeck = P.lathe([
    [0, 0], [.0135, 0], [.0135, .020], [.0165, .024], [.0165, .030], [0, .030],
  ], { segments: 24, axis: 'y', material: M.blackPlastic });
  capNeck.name = 'fillerNeck';
  const capBody = P.lathe([
    [0, .026], [.021, .026], [.022, .030], [.022, .040], [.019, .044], [.010, .046], [0, .046],
  ], { segments: 28, axis: 'y', material: M.blackPlastic });
  capBody.name = 'pressureCap';
  const capGrip = new THREE.Mesh(new THREE.BoxGeometry(.034, .004, .006), M.blackPlastic);
  capGrip.position.set(0, .047, 0);
  capGrip.name = 'capGrip';
  capGrp.add(capNeck, capBody, capGrip);
  part('radiator_cap', 'Radiator cap', 'cooling', capGrp, [.02, .36, .06],
    'Spring-loaded 1.1 bar pressure cap on the radiator top tank (OEM 2R000526).', 'Nylon and stainless spring', .04);

  // Puller fan mounted on the rear face of the radiator core, axis along X.
  const fanGrp = new THREE.Group();
  fanGrp.name = 'cooling_fan';
  fanGrp.position.set(.919, .712, .010);
  const shroud = new THREE.Mesh(P.plateGeometry(P.roundedRectPoints(.168, .168, .016, 4), .008, {
    holes: [P.circlePoints(.067, 36), { x: 0, y: .080, r: .004 }, { x: 0, y: -.080, r: .004 }],
    bevel: .001,
  }), M.blackPlastic);
  shroud.name = 'shroud';
  shroud.rotation.y = Math.PI / 2;
  shroud.position.x = .012;
  fanGrp.add(shroud);
  const fanParts = [];
  const hub = P.lathe([[0, -.012], [.017, -.012], [.017, .012], [.010, .016], [0, .016]],
    { segments: 22, axis: 'x', material: M.blackPlastic });
  hub.position.x = -.008;
  fanParts.push(hub);
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.x = i * Math.PI * 2 / 7 + .25;
    const blade = P.roundedBox(.0028, .052, .027, .0022, { material: M.blackPlastic });
    blade.position.set(-.008, .041, 0);
    blade.rotation.y = .52;
    pivot.add(blade);
    fanParts.push(pivot);
  }
  const fanRotor = batch(...fanParts);
  fanRotor.name = 'fanBlades';
  fanGrp.add(fanRotor);
  const motor = P.lathe([
    [0, -.020], [.022, -.020], [.024, -.016], [.024, .016], [.020, .022], [0, .022],
  ], { segments: 20, axis: 'x', material: M.blackSteel });
  motor.position.x = -.040;
  motor.name = 'fanMotor';
  fanGrp.add(motor);
  const fanBolts = new P.GeoBuilder();
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const b = P.boltHeadGeometry(.0055, 'flange');
    fanBolts.add(b, new THREE.Matrix4().compose(V(.016, sy * .070, sz * .070),
      new THREE.Quaternion().setFromUnitVectors(Y, V(1, 0, 0)), V(1, 1, 1)));
  }
  const fanBoltMesh = new THREE.Mesh(fanBolts.build(), M.zincBolt);
  fanBoltMesh.name = 'fanScrews';
  fanGrp.add(fanBoltMesh);
  // Short motor lead up to the radiator fan connector.
  const fanLead = P.hose([
    [-.030, -.012, .010], [-.044, -.052, .028], [-.037, -.012, .058], [-.017, .043, .062],
  ], .003, { clamps: false });
  fanGrp.add(fanLead);
  part('cooling_fan', 'Radiator electric fan', 'cooling', fanGrp, [.26, .22, .34],
    'Seven-blade electric puller fan (OEM 2R000524) in a four-screw shroud on the rear of the radiator; draws air through the core at low road speed.', 'Polyamide fan and shroud, steel-cased motor', .46);

  // Coolant hoses: upper thermostat hose, lower pump hose, overflow to reservoir and return.
  const upperPath = [
    radIn.toArray(),
    [.872, .832, -.066], [.847, .790, -.035], [.823, .740, .005],
    [.805, .695, .074], [.790, .645, .090], [.790, .611, .082], ENGINE.thermostat.toArray(),
  ];
  const returnTee = [.857, .470, .108];
  const lowerPath = [
    radOut.toArray(),
    [.905, .560, .010], [.906, .505, .045], [.890, .478, .088], returnTee, [.826, .456, .115], [.803, .448, .108], ENGINE.pumpInlet.toArray(),
  ];
  const overflowPath = [
    capBaseWorld.clone().add(V(0, .032, 0)).toArray(),
    [.935, .858, .020], [.860, .815, -.065], [.742, .775, -.076],
    [.630, .745, -.078], [.545, .738, -.084], [.491, .716, -.085],
  ];
  // Cross in front of the cases and join the pump suction hose above the inlet.
  const reservoirReturn = [
    [.505, .603, -.085], [.540, .562, -.080], [.620, .552, -.082], [.750, .518, -.097],
    [.856, .480, -.081], [.872, .466, .036], [.866, .464, .085], returnTee,
  ];
  const hoses = [
    P.hose(upperPath, .0125, { clamps: true }),
    P.hose(lowerPath, .013, { clamps: true }),
    P.hose(overflowPath, .0048, { clamps: true }),
    P.hose(reservoirReturn, .0072, { clamps: true }),
  ];
  const hoseGrp = batch(...hoses);
  hoseGrp.name = 'coolant_hoses';
  hoseGrp.userData.paths = hoses.map((h) => h.userData.path);
  part('coolant_hoses', 'Radiator and coolant hoses', 'cooling', hoseGrp, [.28, .06, .16],
    'Moulded rubber hoses with worm clamps: thermostat-to-radiator upper hose, radiator-to-water-pump lower hose, radiator overflow to the reservoir and reservoir return.', 'Reinforced EPDM rubber, steel clamps', .36);

  // Coolant temperature sensor on the thermostat outlet neck.
  const sensorGrp = new THREE.Group();
  sensorGrp.name = 'coolant_temp_sensor';
  const sensorBase = V(.810, .606, .068);
  const sensorAxis = V(.45, .20, .87).normalize();
  const cs = new THREE.Group();
  cs.position.copy(sensorBase);
  cs.quaternion.setFromUnitVectors(Y, sensorAxis);
  const csThread = P.lathe([
    [0, -.010], [.006, -.010], [.007, -.006], [.007, .006], [.0095, .008], [.0095, .016],
    [.007, .019], [.007, .029], [.0055, .033], [0, .033],
  ], { segments: 14, axis: 'y', material: M.brass });
  csThread.name = 'sensorBody';
  const csHex = P.lathe([[.007, .008], [.0115, .008], [.0115, .016], [.007, .016], [.007, .008]],
    { segments: 6, axis: 'y', closed: true, material: M.zincBolt });
  csHex.name = 'sensorHex';
  const csPlug = new THREE.Mesh(new THREE.BoxGeometry(.018, .016, .012), M.greyPlastic);
  csPlug.position.set(0, .038, 0);
  csPlug.name = 'sensorPlug';
  cs.add(csThread, csHex, csPlug);
  const csCable = P.hose([
    sensorBase.clone().addScaledVector(sensorAxis, .046).toArray(),
    [.843, .652, .086], [.856, .710, .092], [.868, .770, .092],
  ], .0032, { clamps: false });
  sensorGrp.add(cs, csCable);
  part('coolant_temp_sensor', 'Coolant temperature sender', 'cooling', sensorGrp, [.18, .17, .33],
    'Brass NTC coolant-temperature sender threaded into the thermostat housing; feeds the ECU and dashboard gauge (OEM 584715).', 'Brass, sealed plastic connector', .045);

  // Coolant expansion reservoir on the left subframe.
  const resGrp = new THREE.Group();
  resGrp.name = 'coolant_reservoir';
  resGrp.position.set(.505, .655, -.085);
  // The photos never show a white bottle beside the frame. Position and dark finish are estimates.
  const resMat = new THREE.MeshStandardMaterial({ color: 0x25272a, metalness: 0, roughness: .55 });
  const resTank = new THREE.Mesh(new RoundedBoxGeometry(.062, .102, .048, 3, .010), resMat);
  resTank.name = 'reservoirTank';
  const resCap = P.lathe([[0, 0], [.011, 0], [.013, .004], [.013, .014], [.010, .016], [0, .016]],
    { segments: 18, axis: 'y', material: M.blackPlastic });
  resCap.position.set(.012, .052, 0);
  resCap.name = 'reservoirCap';
  const resNeck = P.lathe([[.006, 0], [.011, 0], [.011, .010], [.006, .010], [.006, 0]],
    { segments: 16, axis: 'y', closed: true, material: M.blackPlastic });
  resNeck.position.set(-.014, .050, 0);
  resNeck.name = 'returnSpigot';
  const resBracket = new THREE.Mesh(new THREE.BoxGeometry(.082, .016, .006), M.blackSteel);
  resBracket.position.set(0, -.036, .029);
  resBracket.name = 'mountBracket';
  const resBolts = new P.GeoBuilder();
  for (const x of [-.028, .028]) resBolts.add(P.boltHeadGeometry(.005, 'flange'),
    new THREE.Matrix4().makeTranslation(x, -.036, .033));
  const resBoltMesh = new THREE.Mesh(resBolts.build(), M.zincBolt);
  resBoltMesh.name = 'mountBolts';
  resGrp.add(resTank, resCap, resNeck, resBracket, resBoltMesh);
  part('coolant_reservoir', 'Coolant expansion reservoir', 'cooling', resGrp, [-.18, .12, -.39],
    'Expansion tank (OEM 2B004307) tucked inside the left spar. Position and dark finish are estimates. Pressure cap, overflow and return spigots, steel bracket.', 'Polypropylene, black cap, steel bracket', .22);
}

// ───────────────────────────── INTAKE / EFI ─────────────────────────────
function buildIntake(ctx) {
  const { part, L } = ctx;
  const airboxC = V(.367, .714, 0);

  // Estimated moulding. Keep the centre open for the 94 mm shock spring
  // through compression. The filtered outlet passes on its right.
  const filterX = -.049;
  const airbox = new THREE.Group();
  airbox.name = 'airbox';
  airbox.position.copy(airboxC);
  const plan = [
    [-.086, -.078], [.095, -.078], [.095, -.043], [.080, -.043],
    [.071, -.053], [-.014, -.053], [-.014, .053], [.063, .053],
    [.063, .078], [-.086, .078],
  ];
  const box = new THREE.Mesh(P.plateGeometry(plan, .120, { bevel: .003 }), M.blackPlastic);
  box.rotation.x = Math.PI / 2;
  box.position.y = -.002;
  box.name = 'lowerBox';
  airbox.add(box);
  const rim = new THREE.Mesh(P.plateGeometry(P.roundedRectPoints(.072, .155, .009, 4), .012, {
    holes: [P.roundedRectPoints(.057, .130, .006, 3)], bevel: .001,
  }), M.blackPlastic);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(filterX, .058, 0);
  rim.name = 'topRim';
  airbox.add(rim);
  // Vertical stiffening ribs and lid screw bosses.
  const ribs = new P.GeoBuilder();
  for (const x of [-.065, -.010, .045]) {
    ribs.add(new THREE.BoxGeometry(.005, .092, .004), new THREE.Matrix4().makeTranslation(x, -.003, .0785));
    ribs.add(new THREE.BoxGeometry(.005, .092, .004), new THREE.Matrix4().makeTranslation(x, -.003, -.0785));
  }
  const ribMesh = new THREE.Mesh(ribs.build(), M.blackPlastic);
  ribMesh.name = 'boxRibs';
  airbox.add(ribMesh);
  const neck = P.lathe([
    [.017, 0], [.020, 0], [.020, .010], [.022, .014], [.022, .030], [.020, .036], [.017, .036], [.017, 0],
  ], { segments: 28, axis: 'x', closed: true, material: M.blackPlastic });
  neck.position.set(.094, .010, .060);
  neck.name = 'outletNeck';
  airbox.add(neck);
  const drain = P.lathe([[0, 0], [.006, 0], [.006, .018], [.004, .022], [0, .022]],
    { segments: 12, axis: 'y', material: M.rubber });
  drain.rotation.z = Math.PI;
  drain.position.set(-.070, -.060, .020);
  drain.name = 'drainSpigot';
  airbox.add(drain);
  part('airbox', 'E5 air cleaner housing', 'fuel', airbox, [-.22, .28, .12],
    'Under-seat polypropylene airbox (OEM 2B007500) with top filter rim, front outlet neck, drain spigot and side stiffening ribs.', 'Polypropylene', .78);

  // Flat panel air filter sitting in the top of the airbox.
  const filterGrp = new THREE.Group();
  filterGrp.name = 'air_filter';
  filterGrp.position.set(airboxC.x + filterX, airboxC.y + .071, airboxC.z);
  const filterElement = new THREE.Mesh(new RoundedBoxGeometry(.057, .014, .112, 2, .005), M.airFilterFoam);
  filterElement.name = 'element';
  filterGrp.add(filterElement);
  const pleats = new P.GeoBuilder();
  for (let i = 0; i < 11; i++) {
    const z = -.048 + i * .0096;
    pleats.add(new THREE.BoxGeometry(.050, .0036, .0036), new THREE.Matrix4().makeTranslation(0, .0072, z));
  }
  const pleatMesh = new THREE.Mesh(pleats.build(), M.airFilterFoam);
  pleatMesh.name = 'pleats';
  filterGrp.add(pleatMesh);
  const seal = new P.GeoBuilder();
  for (const s of [-1, 1]) {
    seal.add(new THREE.BoxGeometry(.062, .006, .005), new THREE.Matrix4().makeTranslation(0, .001, s * .057));
    seal.add(new THREE.BoxGeometry(.005, .006, .112), new THREE.Matrix4().makeTranslation(s * .029, .001, 0));
  }
  const sealMesh = new THREE.Mesh(seal.build(), M.rubber);
  sealMesh.name = 'seal';
  filterGrp.add(sealMesh);
  part('air_filter', 'Air filter element', 'fuel', filterGrp, [-.16, .34, .08],
    'Flat pleated panel air filter element (OEM 861130) sealed in the top of the airbox.', 'Resin-impregnated paper / foam, rubber edge seal', .16);

  // Filter fixing frame with four screws.
  const frameGrp = new THREE.Group();
  frameGrp.name = 'air_filter_frame';
  frameGrp.position.set(airboxC.x + filterX, airboxC.y + .082, airboxC.z);
  const frame = new THREE.Mesh(P.plateGeometry(P.roundedRectPoints(.069, .136, .007, 4), .008, {
    holes: [P.roundedRectPoints(.050, .106, .005, 3)], bevel: .001,
  }), M.blackPlastic);
  frame.rotation.x = Math.PI / 2;
  frame.name = 'frame';
  frameGrp.add(frame);
  const frameBolts = new P.GeoBuilder();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = V(sx * .029, 0, sz * .058);
    frameBolts.add(P.boltHeadGeometry(.006, 'button'), new THREE.Matrix4().compose(p,
      new THREE.Quaternion().setFromUnitVectors(Y, V(0, 1, 0)), V(1, 1, 1)));
  }
  const frameBoltMesh = new THREE.Mesh(frameBolts.build(), M.zincBolt);
  frameBoltMesh.name = 'frameScrews';
  frameGrp.add(frameBoltMesh);
  part('air_filter_frame', 'Air filter fixing frame', 'fuel', frameGrp, [-.14, .37, -.09],
    'Screw-down plastic retaining frame that clamps the panel filter to the airbox (OEM 2B007499).', 'Glass-filled polyamide', .09);

  // Curved ribbed rubber boot from airbox to throttle body (OEM 2B007389).
  const boot = P.intakeBoot(airboxC.clone().add(neck.position).add(V(.018, 0, 0)).toArray(), [.574, .595, 0], {
    r: .021, rEnd: .0265, ribs: 4, clamps: true,
    via: [[.513, .712, .056], [.550, .642, .012]],
  });
  part('intake_boot', 'Airbox-to-throttle-body intake boot', 'fuel', boot, [.00, .27, .22],
    'Moulded, bellows-ribbed rubber boot with band clamps joining the airbox outlet to the 32 mm throttle body (OEM 2B007389).', 'Rubber, stainless clamps', .19);

  // 32 mm throttle body with butterfly, shaft, TPS/actuator and vacuum nipple.
  const tb = new THREE.Group();
  tb.name = 'throttle_body';
  tb.position.set(.607, .595, 0);
  const tbBody = P.lathe([
    [.016, -.033], [.028, -.033], [.028, .033], [.016, .033], [.016, -.033],
  ], { segments: 28, axis: 'x', closed: true, material: M.castAlu });
  tbBody.name = 'throttleBody';
  tb.add(tbBody);
  for (const x of [-.030, .030]) {
    const flange = P.lathe([
      [.028, -.003], [.0345, -.003], [.0345, .003], [.028, .003], [.028, -.003],
    ], { segments: 28, axis: 'x', closed: true, material: M.castAlu });
    flange.position.x = x;
    flange.name = 'flange';
    tb.add(flange);
  }
  const plate = new THREE.Mesh(P.plateGeometry(P.circlePoints(.0157, 26), .0018, { bevel: .0002 }), M.steel);
  plate.rotation.y = Math.PI / 2;
  plate.position.x = .011;
  plate.name = 'butterflyPlate';
  tb.add(plate);
  const shaft = P.lathe([[0, -.032], [.0035, -.032], [.0035, .032], [0, .032]],
    { segments: 12, axis: 'z', closed: true, material: M.steel });
  shaft.position.set(.011, .001, 0);
  shaft.name = 'throttleShaft';
  tb.add(shaft);
  const tps = new THREE.Mesh(new RoundedBoxGeometry(.032, .042, .020, 2, .004), M.blackPlastic);
  tps.position.set(.006, .005, -.044);
  tps.name = 'positionSensor';
  tb.add(tps);
  const actuator = new THREE.Mesh(new RoundedBoxGeometry(.040, .046, .022, 2, .004), M.blackPlastic);
  actuator.position.set(-.004, .008, .044);
  actuator.name = 'driveActuator';
  tb.add(actuator);
  const tbBolts = new P.GeoBuilder();
  for (const s of [-1, 1]) {
    tbBolts.add(P.boltHeadGeometry(.005, 'allen'),
      new THREE.Matrix4().compose(V(-.025, .0, s * .044), new THREE.Quaternion().setFromUnitVectors(Y, Z), V(1, 1, 1)));
    tbBolts.add(P.boltHeadGeometry(.005, 'allen'),
      new THREE.Matrix4().compose(V(.020, .0, s * .044), new THREE.Quaternion().setFromUnitVectors(Y, Z), V(1, 1, 1)));
  }
  const tbBoltMesh = new THREE.Mesh(tbBolts.build(), M.zincBolt);
  tbBoltMesh.name = 'coverScrews';
  tb.add(tbBoltMesh);
  const vac = P.lathe([[0, 0], [.0045, 0], [.0045, .008], [.0065, .009], [.0065, .016], [.0035, .016], [.0035, 0]],
    { segments: 12, axis: 'y', material: M.brass });
  vac.position.set(-.012, .027, -.012);
  vac.name = 'vacuumNipple';
  tb.add(vac);
  part('throttle_body', '32 mm throttle body & injector mount', 'fuel', tb, [-.04, .16, .26],
    'Cast-aluminium 32 mm throttle body (OEM CM316209) with butterfly, shaft, position sensor, drive actuator and vacuum nipple.', 'Cast aluminium, steel butterfly', .74);

  // Rubber/plastic intake fitting between throttle body and cylinder head.
  const fitGrp = new THREE.Group();
  fitGrp.name = 'intake_fitting';
  const sleeve = P.intakeBoot([.638, .595, 0], [.671, .595, 0], {
    r: .0255, rEnd: .0265, ribs: 2, clamps: true,
  });
  fitGrp.add(sleeve);
  const headFlange = new THREE.Mesh(P.plateGeometry(P.roundedRectPoints(.066, .070, .014, 3), .007, {
    holes: [P.circlePoints(.025, 26), { x: -.026, y: 0, r: .0034 }, { x: .026, y: 0, r: .0034 }],
    bevel: .001,
  }), M.castAlu);
  headFlange.rotation.y = Math.PI / 2;
  headFlange.position.set(.672, .595, 0);
  headFlange.name = 'headFlange';
  fitGrp.add(headFlange);
  const fitBolts = new P.GeoBuilder();
  for (const z of [-.026, .026]) {
    fitBolts.add(P.boltHeadGeometry(.006, 'flange'), new THREE.Matrix4().compose(V(.678, .595, z),
      new THREE.Quaternion().setFromUnitVectors(Y, V(1, 0, 0)), V(1, 1, 1)));
  }
  const fitBoltMesh = new THREE.Mesh(fitBolts.build(), M.zincBolt);
  fitBoltMesh.name = 'flangeBolts';
  fitGrp.add(fitBoltMesh);
  part('intake_fitting', 'Intake fitting and head flange', 'fuel', fitGrp, [-.05, .38, .10],
    'Short ribbed rubber intake fitting with clamped sleeve and cast flange bolted to the cylinder-head intake port (OEM 1A017577).', 'Rubber, cast aluminium flange', .21);

  // Fuel injector angled into the throttle body just upstream of the butterfly.
  const injector = new THREE.Group();
  injector.name = 'fuel_injector';
  const injAxis = V(.25, .96, -.05).normalize(); // nozzle → connector
  const injNozzle = V(.616, .603, .005);
  const inj = new THREE.Group();
  inj.position.copy(injNozzle);
  inj.quaternion.setFromUnitVectors(Y, injAxis);
  const injBody = P.lathe([
    [0, 0], [.0045, 0], [.0055, .004], [.009, .006], [.009, .020], [.0105, .022], [.0105, .032],
    [.0085, .034], [.0085, .044], [.012, .046], [.012, .058], [.009, .060], [.009, .066], [0, .066],
  ], { segments: 22, axis: 'y', material: M.blackPlastic });
  injBody.name = 'injectorBody';
  inj.add(injBody);
  for (const y of [.008, .043]) {
    const oring = P.lathe([[.0085, y], [.011, y], [.011, y + .003], [.0085, y + .003], [.0085, y]],
      { segments: 18, axis: 'y', closed: true, material: M.rubber });
    oring.name = 'oRing';
    inj.add(oring);
  }
  const injPlug = new THREE.Mesh(new THREE.BoxGeometry(.013, .014, .010), M.greyPlastic);
  injPlug.position.set(0, .061, .010);
  injPlug.name = 'electricalConnector';
  inj.add(injPlug);
  // Side fuel inlet spigot toward the fuel hose.
  const injSpigot = P.lathe([[0, 0], [.004, 0], [.004, .012], [.0055, .013], [.0055, .018], [0, .018]],
    { segments: 12, axis: 'x', material: M.steel });
  injSpigot.position.set(-.006, .047, .004);
  injSpigot.rotation.z = Math.PI / 2;
  injSpigot.name = 'fuelInlet';
  inj.add(injSpigot);
  injector.add(inj);
  const injectorTop = injNozzle.clone().addScaledVector(injAxis, .070);
  part('fuel_injector', 'Fuel injector', 'fuel', injector, [-.02, .22, .31],
    'Compact four-hole solenoid fuel injector (OEM IWP198 kit 890225) seated in the throttle body with O-rings, electrical connector and side fuel inlet.', 'Stainless nozzle, plastic body, Viton O-rings', .055);

  // Crankcase blow-by pipe from airbox underside to the engine case.
  const blowBy = P.hose([
    airboxC.clone().add(V(-.045, -.058, .045)).toArray(), [.365, .590, .078], [.450, .540, .085], [.490, .515, .075], [.520, .502, .070],
  ], .0062, { clamps: true });
  part('blow_by_pipe', 'Crankcase blow-by pipe', 'fuel', blowBy, [-.18, .10, .24],
    'Rubber breather pipe (OEM 2B007966) carrying crankcase vapour from the airbox/oil separator back to the engine case.', 'Oil-resistant rubber, steel clamps', .075);

  // Evaporative emission canister under the left side of the airbox, with vent and purge hoses.
  const evapGrp = new THREE.Group();
  evapGrp.name = 'evap_canister';
  evapGrp.position.set(.440, .575, -.068);
  const canBody = P.lathe([
    [0, -.052], [.020, -.052], [.025, -.046], [.025, .046], [.020, .052], [0, .052],
  ], { segments: 22, axis: 'y', material: M.blackPlastic });
  canBody.name = 'charcoalCanister';
  const canBands = new P.GeoBuilder();
  for (const y of [-.030, .030]) {
    canBands.add(new THREE.CylinderGeometry(.0262, .0262, .006, 22), new THREE.Matrix4().makeTranslation(0, y, 0));
  }
  const canBandMesh = new THREE.Mesh(canBands.build(), M.blackSteel);
  canBandMesh.name = 'canisterBands';
  const evapBracket = new THREE.Mesh(new THREE.BoxGeometry(.070, .014, .006), M.blackSteel);
  evapBracket.position.set(0, .010, -.028);
  evapBracket.name = 'evapBracket';
  evapGrp.add(canBody, canBandMesh, evapBracket);
  for (const [x, y] of [[-.010, .052], [.010, .052]]) {
    const sp = P.lathe([[0, 0], [.0045, 0], [.0045, .012], [0, .012]],
      { segments: 12, axis: 'y', material: M.blackPlastic });
    sp.position.set(x, y, 0);
    sp.name = 'canisterPort';
    evapGrp.add(sp);
  }
  const ventHose = P.hose([
    [-.023, .220, .018], [-.028, .150, -.037], [-.014, .085, -.018], [-.010, .055, 0],
  ], .0045, { clamps: true });
  const purgeHoseA = P.hose([
    [.010, .055, 0], [-.030, .074, -.012], [-.075, .063, -.022], [-.104, .055, -.028],
  ], .0042, { clamps: true });
  evapGrp.add(ventHose, purgeHoseA);
  part('evap_canister', 'Fuel vapour canister', 'fuel', evapGrp, [-.20, .05, -.36],
    'Charcoal evaporative-emission canister (OEM 2B005487) on the left subframe with steel bands, vent hose from the tank and purge hose to the purge valve.', 'Activated carbon, polyamide body', .36);

  const pvGrp = new THREE.Group();
  pvGrp.name = 'purge_valve';
  pvGrp.position.set(.315, .630, -.095);
  const pvBody = P.lathe([
    [0, -.022], [.010, -.022], [.012, -.018], [.012, .012], [.014, .014], [.014, .020], [0, .020],
  ], { segments: 18, axis: 'x', material: M.blackPlastic });
  pvBody.rotation.z = Math.PI / 2;
  pvBody.name = 'valveBody';
  pvGrp.add(pvBody);
  const pvPlug = new THREE.Mesh(new THREE.BoxGeometry(.018, .016, .016), M.greyPlastic);
  pvPlug.position.set(-.002, .018, 0);
  pvPlug.name = 'valveConnector';
  pvGrp.add(pvPlug);
  const pvHose = P.hose([
    [-.019, 0, 0], [.001, -.018, .033], [.085, -.040, .073], [.205, -.036, .081], [.280, -.015, .083],
  ], .0038, { clamps: true });
  pvGrp.add(pvHose);
  part('purge_valve', 'Canister purge valve', 'fuel', pvGrp, [-.10, .18, -.28],
    'Normally closed solenoid purge valve (OEM 2B007941) metering stored fuel vapour from the canister into the throttle-body intake, with electrical connector and vacuum hose.', 'Polyamide, solenoid coil, rubber hose', .12);
}

// ───────────────────────────── FUEL PLUMBING ─────────────────────────────
function buildFuel(ctx) {
  const { part } = ctx;
  const pumpC = V(.625, .786, .025);
  const pump = new THREE.Group();
  pump.name = 'fuel_pump';
  pump.position.copy(pumpC);
  const pFlange = P.lathe([
    [0, 0], [.044, 0], [.044, .007], [.036, .010], [0, .010],
  ], { segments: 28, axis: 'y', material: M.blackPlastic });
  pFlange.name = 'pumpFlange';
  const pRing = P.lathe([
    [.031, .007], [.043, .007], [.043, .0105], [.031, .0105], [.031, .007],
  ], { segments: 28, axis: 'y', closed: true, material: M.steel });
  pRing.name = 'retainingRing';
  const pBody = P.lathe([
    [0, .010], [.030, .010], [.033, .018], [.033, .072], [.026, .080], [0, .080],
  ], { segments: 22, axis: 'y', material: M.castAlu });
  pBody.name = 'pumpModule';
  const pBolts = new P.GeoBuilder();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    pBolts.add(P.boltHeadGeometry(.005, 'hex'), new THREE.Matrix4().makeTranslation(Math.cos(a) * .036, .011, Math.sin(a) * .036));
  }
  const pBoltMesh = new THREE.Mesh(pBolts.build(), M.zincBolt);
  pBoltMesh.name = 'flangeBolts';
  const pPlug = new THREE.Mesh(new THREE.BoxGeometry(.020, .020, .014), M.blackPlastic);
  pPlug.position.set(-.024, .020, .028);
  pPlug.name = 'pumpConnector';
  const pOutlet = P.lathe([
    [0, 0], [.0055, 0], [.0055, .010], [.0075, .012], [.0075, .022], [.0045, .022], [.0045, 0],
  ], { segments: 14, axis: 'y', material: M.steel });
  pOutlet.position.set(.018, -.004, .018);
  pOutlet.rotation.z = Math.PI * .82;
  pOutlet.rotation.x = -.35;
  pOutlet.name = 'pumpOutlet';
  pump.add(pFlange, pRing, pBody, pBoltMesh, pPlug, pOutlet);
  part('fuel_pump', 'In-tank fuel pump and flange', 'fuel', pump, [-.24, .26, .16],
    'Submerged electric fuel pump module (OEM 2B007538) with bolt-in top flange, six flange bolts, wiring connector and high-pressure outlet spigot.', 'Steel, cast aluminium, polyamide', .78);

  const outletWorld = V(.643, .778, .048);
  const hose = P.hose([
    outletWorld.toArray(),
    [.651, .744, .057], [.646, .706, .042], [.620, .671, .028],
    [.628, .650, .017], [.634, .634, .016],
  ], .0048, { clamps: true });
  const hoseGrp = batch(hose);
  hoseGrp.name = 'fuel_hose';
  hoseGrp.userData.paths = [hose.userData.path];
  part('fuel_hose', 'High-pressure fuel supply hose', 'fuel', hoseGrp, [-.20, .18, .19],
    'Short reinforced high-pressure fuel hose (OEM 2B004711) from the tank pump outlet to the injector inlet, secured with two clamps.', 'Nitrile high-pressure hose, steel clamps', .065);
}

// ───────────────────────────── ELECTRICALS ─────────────────────────────
// The installed harness is wrapped in black tape. No coloured wires show in the photos.
function sleeved(loom) {
  loom.traverse((o) => { if (o.isMesh) o.material = M.blackPlastic; });
  return loom;
}

function buildElectrical(ctx) {
  const { part, L } = ctx;

  // Sealed battery on its side between the rails, terminals facing right.
  const battery = P.battery({ w: .085, h: .105, d: .095 });
  // The generic battery's downward vent would point across the left rail.
  const vent = battery.getObjectByName('vent');
  vent.geometry.dispose();
  battery.remove(vent);
  battery.add(P.tube([[.0085, .100, .0475], [.009, .115, .044], [.009, .121, .059], [.009, .125, .087]],
    .0025, { material: M.lensClear, name: 'vent' }));
  battery.rotation.x = Math.PI / 2;
  battery.position.set(.231, .816, -.0525);
  part('battery', '12 V starter battery', 'electrical', battery, [-.28, .24, .21],
    'Sealed 12 V lead-acid battery supplying the electric starter, fuel injection, ignition and lighting.', 'Lead-acid, polypropylene case', 3.15);

  const holder = new THREE.Group();
  holder.name = 'battery_holder';
  holder.position.copy(battery.position).add(V(0, -.0525, .0525));
  const tray = new THREE.Mesh(new RoundedBoxGeometry(.090, .006, .110, 2, .004), M.blackSteel);
  tray.position.y = .002;
  tray.name = 'tray';
  holder.add(tray);
  const straps = new P.GeoBuilder();
  for (const x of [-.016, .016]) {
    straps.add(new THREE.BoxGeometry(.012, .003, .112), new THREE.Matrix4().makeTranslation(x, .1015, 0));
    for (const side of [-1, 1]) {
      straps.add(new THREE.BoxGeometry(.012, .102, .003), new THREE.Matrix4().makeTranslation(x, .051, side * .054));
    }
  }
  for (const side of [-1, 1]) {
    for (const x of [-.032, .032]) {
      straps.add(new THREE.BoxGeometry(.016, .070, .004), new THREE.Matrix4().makeTranslation(x, .033, side * .057));
      straps.add(new THREE.BoxGeometry(.016, .005, .045), new THREE.Matrix4().makeTranslation(x, .066, side * .078));
    }
  }
  const strapMesh = new THREE.Mesh(straps.build(), M.blackSteel);
  strapMesh.name = 'holdDownStraps';
  holder.add(strapMesh);
  const holderBolts = new P.GeoBuilder();
  for (const x of [-.032, .032]) for (const z of [-.086, .086]) {
    holderBolts.add(P.boltHeadGeometry(.005, 'hex'), new THREE.Matrix4().makeTranslation(x, .069, z));
  }
  const holderBoltMesh = new THREE.Mesh(holderBolts.build(), M.blackSteel);
  holderBoltMesh.name = 'holderBolts';
  holder.add(holderBoltMesh);
  part('battery_holder', 'Battery holder and hold-down', 'electrical', holder, [-.24, .12, .19],
    'Steel battery tray with twin hold-down straps, mounting ears and bolts under the seat (OEM 2B004470).', 'Powder-coated steel, zinc bolts', .42);

  // Starter relay beside the battery.
  const relay = new THREE.Group();
  relay.name = 'starter_relay';
  relay.position.set(.391, .800, .054);
  const relBody = new THREE.Mesh(new RoundedBoxGeometry(.048, .040, .030, 2, .006), M.blackPlastic);
  relBody.name = 'relayBody';
  relay.add(relBody);
  const relStuds = new P.GeoBuilder();
  for (const x of [-.014, .014]) {
    relStuds.add(new THREE.CylinderGeometry(.0045, .0045, .012, 10), new THREE.Matrix4().makeTranslation(x, .024, 0));
    relStuds.add(P.boltHeadGeometry(.007, 'hex'), new THREE.Matrix4().makeTranslation(x, .030, 0));
  }
  const relStudMesh = new THREE.Mesh(relStuds.build(), M.zincBolt);
  relStudMesh.name = 'relayStuds';
  relay.add(relStudMesh);
  const relBracket = new THREE.Mesh(new THREE.BoxGeometry(.060, .006, .045), M.blackSteel);
  relBracket.position.set(-.004, .011, .033);
  relBracket.name = 'relayBracket';
  relay.add(relBracket);
  part('starter_relay', 'Starter relay 12 V / 80 A', 'electrical', relay, [-.20, .16, .27],
    'Compact 80 A starter solenoid relay (OEM 642318) beside the battery, with two threaded power studs, connector and mounting bracket.', 'Polyamide housing, copper contacts', .14);

  // Regulator/rectifier behind the left spar, fins facing outboard. No photo shows it, so the place is a guess.
  const reg = P.regulator({ w: .065, h: .050, d: .014, fins: 7, material: M.blackCastAlu });
  reg.position.set(.632, .690, -.070);
  reg.rotation.y = Math.PI;
  const regMount = new THREE.Mesh(new THREE.BoxGeometry(.082, .018, .010), M.blackSteel);
  regMount.position.set(0, -.031, -.004);
  regMount.name = 'regulatorBracket';
  reg.add(regMount);
  const regBolts = new P.GeoBuilder();
  for (const x of [-.042, .042]) regBolts.add(P.boltHeadGeometry(.005, 'flange'),
    new THREE.Matrix4().compose(V(x, 0, -.007), new THREE.Quaternion().setFromUnitVectors(Y, V(0, 0, -1)), V(1, 1, 1)));
  const regBoltMesh = new THREE.Mesh(regBolts.build(), M.blackSteel);
  regBoltMesh.name = 'mountBolts';
  reg.add(regBoltMesh);
  part('regulator', 'Regulator and rectifier', 'electrical', reg, [.10, .17, -.40],
    'Finned three-phase regulator/rectifier behind the left frame spar converting magneto output for the 12 V system and battery charging.', 'Finned aluminium, sealed electronics', .23);

  // Horn on the left frame near the radiator, facing outboard.
  const horn = P.horn({ dia: .070 });
  horn.position.set(.845, .718, -.128);
  horn.rotation.y = Math.PI / 2;
  const hornBolt = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .0035, .022, 6), M.zincBolt);
  hornBolt.rotation.z = Math.PI / 2;
  hornBolt.position.set(-.032, .040, 0);
  hornBolt.name = 'hornBolt';
  horn.add(hornBolt);
  part('horn', 'Horn', 'electrical', horn, [.11, .14, -.43],
    'Single disc-type acoustic horn (OEM 2R000367) with spiral grille and steel mounting bracket on the left frame.', 'Steel, chrome grille', .17);

  // Ignition coil under the tank on the right, HT lead to the engine spark-plug cap.
  const coil = P.ignitionCoil({ length: .078, dia: .030, material: M.blackPlastic });
  const coilGrp = new THREE.Group();
  coilGrp.name = 'ignition_coil';
  coilGrp.position.set(.720, .712, .062);
  coil.add(new THREE.Mesh(new THREE.BoxGeometry(.020, .030, .006), M.blackSteel));
  const coilBracket = coil.children[coil.children.length - 1];
  coilBracket.name = 'coilBracket';
  coilBracket.position.set(-.010, -.006, -.014);
  coilGrp.add(coil);
  const htStart = new THREE.Vector3(0.078 / 2 + .016, 0, 0);
  const htLead = P.hose([
    htStart.toArray(),
    [.082, -.008, -.004], [.065, -.029, -.029],
    [ENGINE.sparkPlugCap.x - coilGrp.position.x, ENGINE.sparkPlugCap.y - coilGrp.position.y, ENGINE.sparkPlugCap.z - coilGrp.position.z],
  ], .0042, { clamps: false });
  coilGrp.add(htLead);
  const lowLead = P.hose([
    [-.018, -.006, -.014], [-.040, -.012, -.002], [-.068, -.016, .033],
  ], .003, { clamps: false });
  coilGrp.add(lowLead);
  part('ignition_coil', 'Ignition coil and HT lead', 'electrical', coilGrp, [-.08, .21, .28],
    'Single compact ignition coil under the tank with steel mounting bracket, low-tension feed and HT lead to the spark-plug cap.', 'Laminated iron core, epoxy, silicone HT lead', .34);

  // Main wiring loom: steering-head backbone to battery/relay, with branches to sensors, fan and left frame.
  const loom = new THREE.Group();
  loom.name = 'wire_loom';
  const backbonePts = [
    [1.000, 1.012, 0], [.966, .944, .034], [.906, .874, .072], [.846, .806, .100],
    [.760, .786, .108], [.660, .772, .108], [.560, .756, .105], [.455, .736, .087],
    [.355, .720, .087], [.300, .782, .090], [.290, .819, .071],
  ];
  const looms = [
    P.wireLoom(backbonePts, { wires: 5 }),
    P.wireLoom([[.830, .818, .094], [.846, .768, .098], [.852, .704, .092], [.868, .655, .074], [.840, .622, .070]], { wires: 3 }),
    P.wireLoom([[.906, .874, .072], [.890, .860, .100], [.888, .804, .108], [.902, .744, .074], [.888, .690, .050]], { wires: 3 }),
    P.wireLoom([[.966, .944, .034], [.955, .924, -.040], [.905, .875, -.085], [.870, .830, -.120], [.835, .785, -.120], [.790, .737, -.095], [.720, .712, -.076], [.655, .694, -.068]], { wires: 3 }),
    P.wireLoom([[.318, .648, -.090], [.321, .627, -.035], [.325, .625, .042], [.341, .647, .086], [.393, .688, .086], [.455, .736, .087]], { wires: 3 }),
  ];
  for (const l of looms) loom.add(sleeved(l));
  const loomConnector = new THREE.Mesh(new THREE.BoxGeometry(.026, .016, .014), M.greyPlastic);
  loomConnector.position.set(.290, .819, .071);
  loomConnector.name = 'diagnosticConnector';
  loom.add(loomConnector);
  part('wire_loom', 'Main wiring harness', 'electrical', loom, [-.06, .38, .26],
    'Taped multi-wire main harness (OEM 2D000636) running behind the steering head, under the tank and airbox to the battery, relay, regulator, horn, fan and sensors, with service branches and diagnostic connector.', 'Copper conductors, PVC insulation and loom tape', .62);

  // Engine/battery sub-harness: starter cable, charging/ground leads and sensor branches.
  const sub = new THREE.Group();
  sub.name = 'main_harness';
  const subLooms = [
    P.wireLoom([[.2004, .816, .063], [.235, .849, .070], [.377, .827, .054]], { wires: 1, r: .0034 }),
    P.wireLoom([[.290, .819, .071], [.304, .794, .088], [.320, .735, .090], [.430, .716, .087], [.545, .680, .110], [.650, .648, .100], [.735, .612, .080]], { wires: 4 }),
    P.wireLoom([[.391, .800, .068], [.359, .783, .088], [.340, .692, .088], [.450, .672, .087], [.545, .628, .080], [.610, .565, .052], [.625, .536, .028]], { wires: 2, r: .0020 }),
    P.wireLoom([[.2616, .816, .063], [.269, .778, .080], [.330, .660, .088], [.410, .590, .050], [.500, .520, .045], [.555, .470, .060]], { wires: 1, r: .0034 }),
  ];
  for (const l of subLooms) sub.add(sleeved(l));
  const starterCable = P.hose([
    [.405, .827, .054], [.375, .811, .085], [.345, .702, .087], [.462, .654, .087], [.560, .588, .066], [.610, .550, .038], [.625, .536, .028],
  ], .0046, { material: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: .62 }), clamps: false });
  starterCable.name = 'starterPowerCable';
  sub.add(starterCable);
  const subConn = new THREE.Mesh(new THREE.BoxGeometry(.020, .022, .016), M.greyPlastic);
  subConn.position.set(.668, .648, .088);
  subConn.name = 'engineHarnessPlug';
  sub.add(subConn);
  part('main_harness', 'Main harness — engine and charging branch', 'electrical', sub, [-.02, .30, .36],
    'Engine-side branch of the main harness (OEM 2D000636): starter power cable from the relay to the starter terminal, charging/ground leads, injector and sensor plugs, and lambda-sensor connection.', 'Copper conductors, PVC insulation, rubber boot', .48);
}

export function buildSystems(ctx) {
  // Merge each static part's meshes by material to keep draw calls low on phones.
  // The header group stays unmerged so its sampled centreline path remains available
  // to the configurator's exhaust slot.
  const compactPart = (id, name, group, object, explode, desc, material, massKg, parent) => {
    const obj = object && object.isGroup && id !== 'header' ? P.mergeByMaterial(object) : object;
    return ctx.part(id, name, group, obj, explode, desc, material, massKg, parent);
  };
  const cctx = { ...ctx, part: compactPart };
  buildExhaust(cctx);
  ctx.exhaustOutlet = cctx.exhaustOutlet;
  buildCooling(cctx);
  buildIntake(cctx);
  buildFuel(cctx);
  buildElectrical(cctx);
}
