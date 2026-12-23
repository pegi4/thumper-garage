import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { sx125 } from '../../data/sx125.js';
import { at, batch, V } from './layout.js';

// 2021 Aprilia SX 125 4T (KT): high black tapered bar, digital dash,
// split brake lever/master cylinder, hand controls, cables, foot hardware
// and left parking stand. Authoring coordinates follow layout.js / BikeModel
// (+X forward, +Y up, +Z rider's right). Steering parts are authored in
// ctx.steered / steer-local coordinates where chassis.js provides them.

export function buildControls(ctx) {
  ctx.controls = buildCockpit(ctx);
  buildFootControls(ctx);
}

export function poseControls(s, b, ctx) {
  const c = ctx.controls;
  c.throttle.rotation.z = -1.3 * (s.throttle ?? 0);
  c.brakeBlade.rotation.y = -.32 * (s.frontBrake ?? 0);
  c.clutchBlade.rotation.y = .39 * (s.clutch ?? 0);
  c.brakePedal.rotation.z = -.1 - .22 * (s.rearBrake ?? 0);
  if (s.gear !== c.gear) {
    c.shiftDirection = Math.sign((s.gear || 1.5) - (c.gear || 1.5));
    c.shiftStart = performance.now();
    c.gear = s.gear;
  }
  const shift = Math.max(0, 1 - (performance.now() - c.shiftStart) / 170);
  c.shiftLever.rotation.z = -.24 + .22 * c.shiftDirection * shift;
  const stand = THREE.MathUtils.clamp(s.sidestand ?? 0, 0, 1);
  c.stand.rotation.set(.32 * stand, 0, THREE.MathUtils.lerp(-1.80, -.13, stand));
  c.display(Math.abs(s.speed ?? 0), s.rpm ?? 0, s.gear ?? 0);
  for (const update of c.forkLines) update(s.frontTravel ?? 0);
}

function buildCockpit(ctx) {
  const { b, L, part, barCenter, steered } = ctx;
  const steer = b.rig.steer;

  // Aprilia's high 820 mm tapered bar: 28.6 mm clamp section, 22.2 mm ends.
  const width = .82, rise = .030, sweep = .063, centerHalf = .105, endLength = .199;
  const W = width / 2;
  const bar = P.handlebar({
    width, rise, sweep, crossbar: false, centerHalf, endLength,
    material: M.anodizedBlack,
  });
  const shell = bar.getObjectByName('bar');
  const ends = bar.userData.ends;
  const E = (s) => V(-sweep, rise, s * W);
  const B2 = (s) => V(-sweep * .45, rise * .97, s * (W - endLength));
  const B1 = (s) => V(0, 0, s * centerHalf);
  const path = P.bentPath([E(-1), B2(-1), B1(-1), B1(1), B2(1), E(1)], .055, { maxSegLength: .014 });
  shell.geometry.dispose();
  shell.geometry = P.sweepGeometry(P.circlePoints(.0111, 14), path, {
    hollow: .0016,
    scale: path.map((p) => 1 + (.0143 / .0111 - 1) *
      (1 - THREE.MathUtils.smoothstep(Math.abs(p.z), centerHalf, W - endLength))),
  });
  shell.material = M.anodizedBlack;
  // Keep the mount helper's end frames in sync with the generated path.
  bar.userData.ends = ends;
  bar.position.copy(barCenter);
  bar.rotation.z = -L.rake + .12;
  part('handlebar', 'Aprilia tapered handlebar', 'controls', bar, [.22, .47, 0],
    '820 mm wide black tapered aluminium bar clamped in the 28.6 mm risers.',
    'Black anodised aluminium', .78, steer);

  const mount = (side, dist, roll, id, name, group, obj, desc, material, mass, explode) => {
    const sign = side === 'right' ? 1 : -1;
    const mounted = bar.mount(obj, side, dist, roll);
    part(id, name, group, mounted, explode ?? [.07, .2, sign * .28], desc, material, mass, bar);
    return mounted;
  };

  // Right twist grip on a rotating throttle tube.
  const throttleMount = new THREE.Group();
  bar.mount(throttleMount, 'right', .121, 0);
  const throttle = new THREE.Group();
  throttle.add(P.grip({ length: .121, material: M.rubber }));
  throttleMount.add(throttle);
  part('grip_right', 'Throttle grip & tube', 'controls', throttleMount, [.07, .2, .28],
    'Rubber grip bonded to the rotating throttle tube.', 'Rubber and plastic', .085, bar);
  mount('left', .121, 0, 'grip_left', 'Left handlebar grip', 'controls',
    P.grip({ length: .121, material: M.rubber }),
    'Fixed open-end rubber grip.', 'Rubber', .07);

  const twist = mount('right', .155, 0, 'throttle_housing', 'Throttle housing', 'controls',
    P.throttleHousing({ width: .032 }),
    'Ride-by-wire twist grip housing with pull and return cable outlets.',
    'Plastic and aluminium', .09);

  // The 2021 SX fiche lists the right lever and brake pump separately.
  const brakeLever = P.lever({ type: 'brake', length: .164, material: M.aluminum });
  const masterCylinder = brakeLever.getObjectByName('masterCylinder');
  if (masterCylinder) brakeLever.remove(masterCylinder);
  const brake = mount('right', .198, -12, 'front_brake_lever', 'Front brake lever', 'brakes',
    brakeLever,
    'Forged aluminium front brake lever with adjustable-reach pivot.',
    'Cast aluminium', .12);
  const brakeMaster = masterCylinder
    ? mount('right', .198, -12, 'front_master_cylinder', 'Front brake master cylinder', 'brakes',
      masterCylinder,
      'Radial-piston front brake pump with integral fluid reservoir.',
      'Cast aluminium and plastic', .30, [.09, .24, .34])
    : brake;
  const clutch = mount('left', .173, 0, 'clutch_lever', 'Clutch lever & perch', 'controls',
    P.lever({ type: 'clutch', length: .165, material: M.aluminum }),
    'Cable-operated clutch lever with barrel adjuster at the left perch.',
    'Cast aluminium', .19);

  const switches = [];
  for (const side of ['left', 'right']) {
    const left = side === 'left';
    const sw = P.switchHousing({ width: left ? .039 : .028, buttons: left ? 3 : 1 });
    if (!left) sw.add(at(P.roundedBox(.009, .012, .017, .003, { material: M.wireRed }), -.026, .006, .014));
    switches.push(mount(side, left ? .161 : .187, 0, 'switch_' + side,
      left ? 'Lighting, horn & indicator switch' : 'Engine stop & starter switch',
      'electrical', sw,
      left ? 'Left switchgear with indicator, horn and dip switches.'
        : 'Right switchgear with engine stop and starter buttons.',
      'Plastic and copper', .075));
  }

  for (const side of ['left', 'right']) {
    const left = side === 'left';
    const mirror = roadMirror();
    const mirrorBase = bar.mount(new THREE.Group(), side, left ? .185 : .2);
    mirrorBase.position.x += .016;
    mirrorBase.position.y += .005;
    mirrorBase.add(left ? P.mirrorZ(mirror) : mirror);
    part('mirror_' + side, (left ? 'Left' : 'Right') + ' rear-view mirror', 'controls', mirrorBase,
      [-.03, .18, left ? -.38 : .38],
      'Six-sided road mirror on a bent black stem.', 'Plastic, steel and glass', .21, bar);
  }

  const display = buildInstrument(ctx, part, steered);
  const forkLines = buildCockpitLines(ctx, brakeMaster, clutch, twist, switches, throttle);
  const grip = bar.localToWorld(bar.userData.ends.right.pos.clone()
    .addScaledVector(bar.userData.ends.right.dir, -.06));
  return {
    throttle, brakeBlade: brake.blade, clutchBlade: clutch.blade,
    display, forkLines, grip, gear: 0, shiftDirection: 0, shiftStart: -Infinity,
  };
}

// Six-sided head and cranked stem scaled from the factory front and cockpit photos.
function roadMirror() {
  const outline = [[-.057, -.012], [-.030, -.038], [.053, -.022], [.061, .022], [-.018, .039], [-.055, .024]];
  const shape = (scale) => P.filletPolygon(outline.map(([x, y]) => [x * scale, y * scale]), .007, 3);
  const head = new THREE.Group();
  const housing = P.plate(shape(1), .016, { material: M.blackPlastic, bevel: .004, bevelSegments: 3 });
  const back = at(P.plate(shape(.78), .010, { material: M.blackPlastic, bevel: .004, bevelSegments: 2 }), 0, 0, -.011);
  const glass = at(P.plate(shape(.90), .002, { material: M.chrome, bevel: .0003 }), 0, 0, .0082);
  head.add(housing, back, glass);
  // Local X runs outboard and +Z, the glass side, looks back at the rider.
  head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));
  const g = new THREE.Group();
  g.add(P.bentTube([[0, 0, 0], [0, .075, .008], [-.020, .150, .090]], .0048,
    { bendRadius: .03, material: M.blackSteel }), at(P.roundedBox(.020, .034, .020, .005, { material: M.blackPlastic }), 0, .014));
  head.position.set(-.012, .172, .139);
  g.add(head);
  return g;
}

function buildInstrument(ctx, part, steered) {
  const { L } = ctx;
  const panel = new THREE.Group();
  panel.position.set(L.headTop.x + .074, L.headTop.y + .060, 0);
  panel.rotation.z = .47;
  panel.add(P.roundedBox(.055, .032, .112, .008, { material: M.blackPlastic }));
  panel.add(at(P.roundedBox(.044, .003, .086, .002, { material: M.greyPlastic }), 0, .016, 0));
  const lcdMaterial = new THREE.MeshStandardMaterial({ color: 0xef9d56, roughness: .34 });
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(.074, .038), lcdMaterial);
  lcd.position.y = .018;
  lcd.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  panel.add(lcd);
  // Two LCD soft-key buttons under the screen (part of the dash moulding).
  const buttons = [];
  for (const z of [-.026, .026]) {
    buttons.push(at(P.roundedBox(.008, .004, .017, .002, { material: M.greyPlastic }), -.021, .011, z));
  }
  panel.add(...buttons);
  const bracket = at(P.roundedBox(.054, .008, .076, .003, { material: M.blackSteel }), .005, -.020);
  panel.add(bracket);
  part('speedometer', 'Digital instrument', 'electrical', panel, [.22, .39, 0],
    'Compact digital LCD dashboard showing speed, gear, neutral and rpm.',
    'Plastic and glass', .19, steered);

  const key = at(P.ignitionSwitch(), L.headTop.x + .056, L.headTop.y + .048, -.080);
  key.scale.setScalar(.78);
  part('ignition_switch', 'Ignition switch & key', 'electrical', key, [.06, .31, -.23],
    'Steering-yoke key switch.', 'Steel and plastic', .12, steered);

  if (typeof document === 'undefined') return () => {};
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 90;
  const { redline_rpm: redline, limiter_rpm: limiter } = ctx.S?.engine ?? sx125.engine;
  const draw = sx125Display(canvas, redline, limiter);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  lcdMaterial.map = texture;
  lcdMaterial.color.set(0xffffff);
  let factor = 3.6, unit = 'km/h';
  ctx.b.setInstrumentUnits = (speedFactor, speedUnit) => {
    factor = speedFactor;
    unit = speedUnit;
  };
  return (speed, rpm, gear) => {
    if (draw(speed * factor, rpm, gear, unit)) texture.needsUpdate = true;
  };
}

// Draw the backlit face at either cockpit texture or HUD resolution. The caller
// supplies speed in the displayed unit. Only visible changes require a repaint.
export function sx125Display(canvas, redline, limiter) {
  const g = canvas.getContext('2d');
  if (!g) return () => false;
  const count = 12;
  const normal = count - 2;
  g.setTransform(canvas.width / 240, 0, 0, canvas.height / 112, 0, 0);
  const amber = g.createLinearGradient(0, 0, 0, 112);
  amber.addColorStop(0, '#f5b477');
  amber.addColorStop(1, '#e58b48');
  let lastSpeed, lastRpm, lastGear, lastUnit;
  return (speed, rpm, gear, unit) => {
    speed = Math.round(speed);
    const lit = rpm < redline
      ? Math.max(0, Math.ceil(rpm * normal / redline))
      : (rpm >= limiter ? count : normal + 1);
    if (speed === lastSpeed && lit === lastRpm && gear === lastGear && unit === lastUnit) return false;
    lastSpeed = speed;
    lastRpm = lit;
    lastGear = gear;
    lastUnit = unit;
    g.fillStyle = amber;
    g.fillRect(0, 0, 240, 112);
    g.fillStyle = '#291a10';
    g.textAlign = 'left';
    g.font = 'bold 12px system-ui, sans-serif';
    g.fillText('RPM', 13, 18);
    for (let i = 0; i < count; i++) {
      g.fillStyle = i < lit ? (i >= normal ? '#8b1917' : '#291a10') : (i >= normal ? '#cb6f4a' : '#ce8d58');
      g.fillRect(13 + i * 18, 24, 16, 11);
    }

    g.fillStyle = '#291a10';
    g.font = 'bold 58px ui-monospace, monospace';
    g.textAlign = 'right';
    g.fillText(String(speed), 118, 94);
    g.textAlign = 'left';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillText(unit, 126, 91);

    g.fillStyle = '#44291a';
    g.fillRect(178, 47, 49, 53);
    g.fillStyle = '#fff0d6';
    g.textAlign = 'center';
    g.font = 'bold 11px system-ui, sans-serif';
    g.fillText('GEAR', 202.5, 62);
    g.fillStyle = gear === 0 ? '#aef6b9' : '#fff0d6';
    g.font = 'bold 30px ui-monospace, monospace';
    g.fillText(gear === 0 ? 'N' : String(gear), 202.5, 92);
    return true;
  };
}

function cable(points, radius = .003, material = M.blackPlastic) {
  return P.tube(points, radius, { material, radial: 6, segments: 18 });
}

// One dynamic vertex buffer per hydraulic/sensor line so fork travel never
// recreates geometry during riding or posing.
function forkLine(points, radius, material = M.rubber, bend = null) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segments = bend ? (points.length - 1) * 4 : 20, radial = 6;
  const geometry = new THREE.TubeGeometry(curve, segments, radius, radial);
  const pos = geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const normals = geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.Mesh(geometry, material);
  const tip = points.at(-1), origin = tip.y, guide = points.at(-2), guideY = guide.y;
  const center = V(0, 0), tangent = V(0, 0), cross = V(0, 0), up = V(0, 0), normal = V(0, 0), z = V(0, 0, 1);
  let last;
  return {
    mesh,
    update(travel) {
      if (last === travel) return;
      last = travel;
      tip.y = origin + travel;
      if (bend) bend(travel);
      else guide.y = guideY + travel * .71;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        curve.getPoint(t, center);
        curve.getTangent(t, tangent);
        cross.crossVectors(z, tangent).normalize();
        up.crossVectors(tangent, cross);
        for (let j = 0; j <= radial; j++) {
          const a = -j / radial * 2 * Math.PI;
          normal.copy(cross).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
          const k = i * (radial + 1) + j;
          normals.setXYZ(k, normal.x, normal.y, normal.z);
          pos.setXYZ(k, center.x + radius * normal.x, center.y + radius * normal.y, center.z + radius * normal.z);
        }
      }
      pos.needsUpdate = true;
      normals.needsUpdate = true;
      geometry.computeBoundingSphere();
      // The brake loop rises above the bars as the fork compresses. Store
      // its unloaded shape once so a technical sheet stays at zero travel
      // without changing the live pose or swapping its vertex buffers.
      if (travel === 0 && !mesh.drawingGeometry) {
        mesh.drawingGeometry = new THREE.BufferGeometry().copy(geometry);
        geometry.addEventListener('dispose', () => mesh.drawingGeometry.dispose());
      }
    },
  };
}

function buildCockpitLines(ctx, brake, clutch, twist, switches, throttle) {
  const { b, L, part, toSteer, steered } = ctx;
  const { steer } = b.rig;
  const steerPoint = (obj, x, y, z) => steer.worldToLocal(obj.localToWorld(V(x, y, z)));
  const pivot = V(0, -.12, 0);

  const throttleWires = [.010, .022].map((z) => cable([
    steerPoint(twist, .043, -.025, z), V(.11, -.014, .14 + z),
    V(.06, -.082, .071 + z), pivot,
  ], .0026));
  const clutchWire = cable([
    steerPoint(clutch, -.003, .003, .006), V(-.025, .026, -.175),
    V(.073, -.074, -.073), pivot,
  ], .0032);
  const switchWires = switches.map((sw, i) => cable([
    steerPoint(sw, .03, -.07, 0), V(.067, -.056, i === 0 ? -.143 : .143),
    V(.075, -.086, 0), pivot,
  ]));
  part('control_cables', 'Throttle & clutch cables', 'controls',
    batch(...throttleWires, clutchWire), [.21, .04, .30],
    'Twin EFI throttle cables and the clutch control cable run under the bar to the steering head.',
    'Steel and polymer', .18, steer);

  const panelX = L.headTop.x + .074;
  part('cockpit_loom', 'Handlebar wiring loom', 'electrical',
    batch(...switchWires, cable([
      toSteer(V(panelX, L.headTop.y + .045, .028)),
      V(.131, .014, .028), V(.078, -.084, .008), pivot,
    ], .004)),
    [.24, .17, -.28],
    'Switchgear and instrument wiring routed to the steering head.',
    'Copper and polymer', .13, steer);

  const junction = L.headTop.clone().add(pivot.clone().applyAxisAngle(V(0, 0, 1), L.rake));
  // Engine-author endpoint: clutch release arm [.586,.519,.096].
  const clutchArm = V(.586, .519, .096);
  // Both cables enter the outboard actuator on the throttle body.
  const throttleEntries = [V(.609, .612, .053), V(.597, .604, .053)];
  part('control_cables_lower', 'Frame-side control cables', 'controls', batch(
    cable([junction, V(.952, .900, .018), V(.826, .778, .061), V(.708, .620, .086), clutchArm], .0032),
    ...throttleEntries.map((end, i) => cable([
      junction, V(.945, .902, .018 + i * .012),
      V(.835, .786 + i * .008, .086 + i * .010),
      V(.765, .682 + i * .006, .086 + i * .010),
      V(.709, .641 + i * .009, .080 + i * .008),
      V(.644, .624 + i * .002, .070 + i * .006), end,
    ], .0026)),
  ), [-.14, .19, .3],
    'Clutch and twin throttle cables run down the steering head to the engine: clutch to the release arm and throttle cables to the EFI throttle body.',
    'Steel and polymer', .16);

  const caliper = (ctx.frontCaliperLocal ?? V(-.050, -.818, -.150)).clone();
  // The hose slides through an eye on the lower yoke. Compression feeds
  // slack into the loop beside the instrument, clear of the rider's view.
  const eye = V(.084, -.182, -.103);
  const loop = V(.096, .080, -.104), shoulder = V(.122, .104, -.052);
  const lower = [V(.100, caliper.y + .145, -.098), V(.086, caliper.y + .108, -.146), V(.035, caliper.y + .088, -.154),
    V(-.027, caliper.y + .070, -.140)];
  const heights = lower.map(p => p.y);
  const brakeLine = forkLine([
    steerPoint(brake, .023, -.022, -.044),
    V(.098, .092, .103), V(.122, .099, .033), shoulder, loop,
    V(.083, -.046, -.108), eye, V(.077, -.311, -.095), ...lower, caliper,
  ], .0038, M.rubber, travel => {
    lower.forEach((p,i) => { p.y = heights[i] + travel; });
    shoulder.y = .104 + travel * (.54 - .275 * travel);
    shoulder.z = -.052 - travel * .21;
    loop.y = .080 + travel * (.59 - .275 * travel);
    loop.z = -.104 - travel * .25;
  });
  const guide = new THREE.Mesh(new THREE.TorusGeometry(.0075,.0025,6,18), M.blackPlastic);
  guide.rotation.x = Math.PI / 2;
  guide.position.copy(eye);
  brakeLine.mesh.add(batch(guide, at(P.roundedBox(.012,.012,.012,.002,{material:M.blackPlastic}),
    eye.x - .012, eye.y, eye.z)));
  part('front_brake_hose', 'Front brake hose', 'brakes', brakeLine.mesh, [.25, .12, -.36],
    'Braided hydraulic line routes forward of the fork and follows the left slider to the front caliper.',
    'Reinforced rubber', .13, steer);

  // Front wheel speed / ABS pickup lead on the left slider.
  const pickup = toSteer(L.frontAxle.clone().add(V(-.06, .09, -.083)));
  const pickupLine = forkLine([
    toSteer(V(panelX - .004, L.headTop.y + .050, -.030)),
    V(.089, -.067, -.076), V(.045, -.195, -.128),
    V(.034, pickup.y + .125, -.127), pickup,
  ], .0025, M.blackPlastic);
  part('speed_sensor', 'Front wheel speed sensor & lead', 'electrical', pickupLine.mesh, [.24, .03, -.33],
    'Front wheel speed pickup lead follows the left fork leg to the hub.',
    'Copper and polymer', .07, steer);
  return [brakeLine.update, pickupLine.update];
}

function buildFootControls(ctx) {
  const { b, L, part, controls } = ctx;
  const pegLength = .094;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'left' : 'right';
    const peg = P.footpeg({ length: pegLength, width: .047, serrated: true, material: M.blackSteel });
    const foot = sign < 0 ? P.mirrorZ(peg) : peg;
    // L.peg is the rider anchor; the clevis sits half a peg inboard of it.
    foot.position.set(L.peg.x, L.peg.y, sign * (L.peg.z - pegLength * .5 - .002));
    part('footpeg_' + side, (sign < 0 ? 'Left' : 'Right') + ' footpeg', 'controls', foot,
      [0, -.06, sign * .35], 'Folding cleated supermoto rider footpeg.', 'Steel', .28);
  }

  const shift = at(P.mirrorZ(P.shiftLever({ length: .150, material: M.castAlu })), .548, .374, -.132);
  controls.shiftLever = shift;
  part('shift_lever', 'Gear-shift lever', 'controls', shift, [.02, -.06, -.42],
    'Left gear lever with folding toe tip for the six-speed box.',
    'Steel', .25);

  // Cast S-shaped pedal that arches over the footpeg root. Contour read from the 2021 right photo.
  const pedal = at(new THREE.Group(), .487, .306, .130);
  const rest = .1, bend = (x, y) => [x * Math.cos(rest) - y * Math.sin(rest), x * Math.sin(rest) + y * Math.cos(rest)];
  const curve = [[0, 0], [.014, .030], [.036, .064], [.066, .078], [.098, .066], [.126, .028], [.152, .006], [.186, -.006], [.220, -.004]];
  pedal.add(batch(
    P.rectTube(curve.map(([x, y]) => [...bend(x, y), .028]), .009, .015, { material: M.castAlu, smooth: true, segments: 26 }),
    P.lathe([[.005, 0], [.012, 0], [.012, .033], [.005, .033]], { axis: 'z', closed: true, segments: 20, material: M.castAlu }),
    at(P.bolt({ d: .008, len: .012, head: 'flange', material: M.blackSteel }), 0, 0, .033),
    at(P.roundedBox(.034, .011, .026, .004, { material: M.castAlu }), ...bend(.212, -.004), .034),
    at(P.plate(P.roundedHull([[0, 0, .009], [-.017, .012, .007]]), .006, { material: M.castAlu }), 0, 0, .004),
  ));
  controls.brakePedal = pedal;
  part('rear_brake_pedal', 'Rear brake pedal', 'brakes', pedal, [.035, -.08, .41],
    'Right-side pedal actuates the rear hydraulic master cylinder.',
    'Steel', .34);

  const master = new THREE.Group();
  master.position.set(.474, .357, .141);
  const barrel = P.lathe([[0, 0], [.010, 0], [.011, .052], [.009, .069], [0, .069]],
    { segments: 16, material: M.blackCastAlu });
  const reservoir = at(P.lathe([[0, 0], [.014, 0], [.014, .035], [.013, .04], [0, .04]],
    { segments: 16, material: new THREE.MeshStandardMaterial({ color: 0x26272a, roughness: .48 }) }), -.074, .178, -.056);
  const cap = at(P.lathe([[0, 0], [.016, 0], [.016, .009], [.014, .012], [0, .012]],
    { segments: 16, material: M.blackPlastic }), -.074, .216, -.056);
  master.add(
    barrel, reservoir, cap,
    cable([[-.002, .060, 0], [-.013, .088, .001], [-.015, .133, .003], [-.022, .183, -.013], [-.044, .192, -.033], [-.066, .190, -.050]], .004),
    P.tube([[-.004, -.038, -.007], [0, 0, 0]], .0036, { material: M.steel, radial: 8, segments: 1 }),
  );
  part('rear_master_cylinder', 'Rear master cylinder & reservoir', 'brakes', master, [.01, .12, .43],
    'Rear hydraulic master cylinder with remote reservoir and pedal pushrod.',
    'Aluminium and plastic', .26);

  const hoseJoin = V(L.pivot.x, L.pivot.y, .130);
  const arm = b.rig.swingarm;
  const outlet = rearCaliperOutlet(b, L);
  part('rear_brake_hose_upper', 'Rear brake hose at frame', 'brakes',
    cable([V(master.position.x, master.position.y + .066, master.position.z),
      V(master.position.x - .014, master.position.y + .086, master.position.z + .013), hoseJoin], .0035),
    [-.12, .06, .36],
    'Short hose loop from the master cylinder to the swingarm pivot.',
    'Reinforced rubber', .034);
  const armLen = L.pivot.distanceTo(L.rearAxle);
  const hoseZ = hoseJoin.z;
  part('rear_brake_hose', 'Rear brake hose along swingarm', 'brakes', cable([
    V(0, 0, hoseZ), V(-armLen * .16, .046, hoseZ),
    V(-armLen * .58, .050, hoseZ - .001),
    V(outlet.x + .055, .052, hoseZ - .002), outlet,
  ], .0035), [-.25, .09, .43],
    'Hydraulic hose follows the swingarm to the rear caliper.',
    'Reinforced rubber', .077, arm);

  const stand = at(P.mirrorZ(P.sidestand({ length: .3495 })), .532, .334, -.140);
  // Return spring beside the pivot on the stand's outside face.
  const spring = P.spring({ length: .072, radius: .005, wire: .0011, coils: 10 });
  stand.add(P.placeOnAxis(spring, [-.015, -.105, -.029], [.008, -.039, -.028]));
  controls.stand = stand;
  part('sidestand', 'Side stand', 'controls', stand, [-.15, -.17, -.37],
    'Left-side spring-loaded parking stand.', 'Steel', .60);
}

function rearCaliperOutlet(b, L) {
  const caliper = b.partById?.get('rear_caliper')?.object;
  if (caliper) {
    // Measure the caliper geometry in the caliper's own frame. This works both
    // for a nested Group caliper (SM style) and for a merged mesh (sx125/wheels).
    caliper.updateMatrixWorld(true);
    const inv = caliper.matrixWorld.clone().invert();
    const box = new THREE.Box3();
    caliper.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      o.geometry.computeBoundingBox();
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      box.union(o.geometry.boundingBox.clone().applyMatrix4(m));
    });
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      // Banjo sits at the top of the caliper body, roughly over its centre.
      return caliper.position.clone().add(V(
        c.x, box.max.y - (box.max.y - box.min.y) * .06, c.z,
      ));
    }
    const inner = caliper.children[0];
    if (inner) {
      return caliper.position.clone().add(inner.position).add(V(.011, .013, .024));
    }
    return caliper.position.clone().add(V(.02, .07, .05));
  }
  // Standalone/stub-chassis fallback in swingarm-local coordinates.
  const length = L.pivot.distanceTo(L.rearAxle);
  return V(-length + .02, .075, .096);
}
