// Visual gallery + sanity test for src/core/primitives.js
// Open tools/gallery.html (dev server) or screenshot it:
//   node tools/shot.mjs --page tools/gallery.html --out <dir> "page=0" "page=1" "only=spokeWheel"
// URL params:  page=<n> (grid page, 20 items each) · only=<name> (one item, large) · view=x,y,z (camera direction)
//              zoom=<k> (only mode: >1 = closer) · cols=<n> · wire=1 (wireframe overlay) · all=1 (every item on one page)
// Sets window.__ready = true after the first render and window.__report = { items, errors, warnings, triangles, ... }.
import * as THREE from 'three';
import * as P from '../src/core/primitives.js';
import { M, paint, plastic, powder, decal } from '../src/core/materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ─── catalog: every primitive with a demo configuration ──────────────────────
// view: camera direction (from target), default iso-ish. def: builder with all-default options (sanity test).
export const CATALOG = [
  // structure
  { name: 'tube', make: () => P.tube([[0, 0, 0], [0.1, 0.12, 0.02], [0.25, 0.1, -0.03], [0.3, 0.25, 0]], 0.012, { rEnd: 0.006, material: M.rubber }) },
  { name: 'bentTube', make: () => P.bentTube([[0, 0, 0], [0, 0.3, 0], [0.25, 0.45, 0], [0.45, 0.45, 0.1]], 0.0127, { bendRadius: 0.06, material: powder('#b01818') }), def: () => P.bentTube([[0, 0, 0], [0, 0.2, 0], [0.2, 0.2, 0]]) },
  { name: 'rectTube', make: () => P.rectTube([[0, 0, 0], [-0.25, 0.02, 0.04], [-0.5, 0.0, 0.05]], 0.03, 0.065, { scaleH: (t) => 1 - 0.35 * t, material: M.aluminum }), def: () => P.rectTube([[0, 0, 0], [0.3, 0, 0]]) },
  { name: 'roundedBox', make: () => P.roundedBox(0.1, 0.06, 0.05, 0.01) },
  { name: 'plate', make: () => P.plate([[0, 0], [0.12, 0], [0.12, 0.03], [0.04, 0.09], [0, 0.09]], 0.004, { bevel: 0.0008, holes: [{ x: 0.02, y: 0.02, r: 0.007 }, { x: 0.09, y: 0.015, r: 0.005 }, { slot: [0.02, 0.06, 0.04, 0.05], r: 0.004 }] }), view: [0.4, 0.5, 1], def: () => P.plate([[0, 0], [0.1, 0], [0, 0.1]]) },
  { name: 'lathe', make: () => P.lathe([[0, 0], [0.03, 0], [0.032, 0.004], [0.02, 0.02], [0.024, 0.05], [0.01, 0.07], [0, 0.072]], { material: M.chrome }), def: () => P.lathe([[0, 0], [0.02, 0], [0.02, 0.04], [0, 0.04]]) },
  { name: 'extrudeShape', make: () => P.extrudeShape(P.filletPolygon([[0, 0], [0.12, 0], [0.12, 0.02], [0.03, 0.06], [0, 0.06]], 0.008), 0.012, { bevel: 0.002 }), def: () => P.extrudeShape([[0, 0], [0.1, 0], [0, 0.05]]) },
  { name: 'sweep', make: () => P.sweep(P.roundedRectPoints(0.02, 0.04, 0.005), [[0, 0, 0], [0.15, 0.05, 0], [0.3, 0.02, 0.05]], { frame: 'up', twist: 0.6, material: M.castAlu }), def: () => P.sweep(P.circlePoints(0.01, 12), [[0, 0, 0], [0.2, 0.05, 0]]) },
  {
    name: 'loft', view: [0.6, 0.5, 1],
    make: () => P.loft([
      // XR-style fuel tank, rear (seat end) → front (steering head), frame tunnel underneath
      { pos: [0.0, 0.0, 0], w: 0.16, top: 0.025, bottom: 0.025, nTop: 2.6, nBottom: 3.5 },
      { pos: [0.15, 0.03, 0], w: 0.26, top: 0.06, bottom: 0.06, nTop: 2.5, nBottom: 3.5, tunnelW: 0.06, tunnelH: 0.035 },
      { pos: [0.3, 0.065, 0], w: 0.32, top: 0.08, bottom: 0.1, nTop: 2.5, nBottom: 3.5, tunnelW: 0.08, tunnelH: 0.06 },
      { pos: [0.45, 0.08, 0], w: 0.3, top: 0.08, bottom: 0.1, nTop: 2.6, nBottom: 3.5, tunnelW: 0.08, tunnelH: 0.06 },
      { pos: [0.56, 0.085, 0], w: 0.24, top: 0.06, bottom: 0.07, nTop: 2.8, nBottom: 3.5, tunnelW: 0.07, tunnelH: 0.04 },
    ], { material: paint('#c8102e') }),
    def: () => P.loft([{ pos: [0, 0, 0] }, { pos: [0.2, 0, 0] }]),
  },
  { name: 'shell', make: () => P.shell([[0.25, 0.3, 0], [0.1, 0.4, 0], [-0.12, 0.38, 0], [-0.25, 0.27, 0]], { center: [0, 0, 0], width: [0.09, 0.12, 0.12, 0.1], crown: 0.02, lip: 0.008, material: plastic('#d01010') }), def: () => P.shell([[0, 0, 0], [0.2, 0.05, 0], [0.4, 0, 0]]) },
  {
    name: 'decalPlane', view: [0.3, 0.3, 1], browserOnly: true,
    make: () => {
      const g = new THREE.Group();
      const tank = P.loft([{ pos: [0, 0, 0], w: 0.2, h: 0.12 }, { pos: [0.3, 0.02, 0], w: 0.32, h: 0.18 }, { pos: [0.5, 0, 0], w: 0.18, h: 0.1 }], { material: paint('#f0f0f0') });
      g.add(tank);
      const mat = decal((c, w, h) => { c.fillStyle = '#c8102e'; c.fillRect(0, h * 0.55, w, h * 0.18); c.fillStyle = '#c8102e'; c.font = `bold ${h * 0.5}px Arial`; c.fillText('XR', w * 0.1, h * 0.45); }, { key: 'galleryXR' });
      const d = P.decalPlane(mat, 0.26, 0.12);
      d.position.set(0.26, 0.04, 0.3);
      g.add(d);
      g.updateMatrixWorld(true);
      d.conformTo(tank, { offset: 0.0008 });
      return g;
    },
    def: () => P.decalPlane(M.chrome, 0.1, 0.05).bend(0.2),
  },
  // wheels & brakes
  { name: 'tire', make: () => P.tire({ size: '80/100-21', knobPattern: 'mx' }), view: [0.5, 0.35, 1] },
  { name: 'tire_dualsport', make: () => P.tire({ size: '120/90-18', knobPattern: 'dualsport' }), view: [0.5, 0.35, 1], def: null },
  { name: 'tire_trail', make: () => P.tire({ size: '130/80-17', knobPattern: 'trail' }), view: [0.5, 0.35, 1], def: null },
  { name: 'tire_road', make: () => P.tire({ size: '90/90-19', knobby: false }), view: [0.5, 0.35, 1], def: null },
  { name: 'spokeWheel', make: () => P.spokeWheel({ rimInch: 21, rimWidth: 1.6, tireSize: '80/100-21', disc: { diameter: 0.256, side: 'right' } }), view: [0.35, 0.25, 1] },
  { name: 'spokeWheel_rear', make: () => P.spokeWheel({ rimInch: 18, rimWidth: 2.15, tireSize: '120/90-18', knobPattern: 'dualsport', rimMaterial: M.anodizedGold, disc: { diameter: 0.22, side: 'right' }, sprocket: { teeth: 45, side: 'left' } }), view: [-0.35, 0.25, -1], def: null },
  { name: 'spokeWheel_drum', make: () => P.spokeWheel({ rimInch: 18, rimWidth: 2.15, drum: { dia: 0.13, side: 'right' }, knobby: false, tireSize: '4.60-18' }), view: [0.5, 0.25, 1], def: null },
  { name: 'brakeDisc', make: () => P.brakeDisc({ diameter: 0.256, pattern: 'holes' }), view: [0.2, 0.3, 1] },
  { name: 'brakeDisc_wave', make: () => P.brakeDisc({ diameter: 0.24, pattern: 'wave' }), view: [0.2, 0.3, 1], def: null },
  { name: 'brakeDisc_floating', make: () => P.brakeDisc({ diameter: 0.27, pattern: 'slots', floating: true }), view: [0.2, 0.3, 1], def: null },
  {
    name: 'caliper', view: [0.6, 0.3, 1],
    make: () => { const g = new THREE.Group(); const d = P.brakeDisc({ diameter: 0.24 }); g.add(d); const c = P.caliper({ pistons: 2 }); P.placeOnCircle(c, d.userData.effectiveRadius, 0.6); g.add(c); return g; },
    def: () => P.caliper(),
  },
  { name: 'caliper_fixed', make: () => P.caliper({ type: 'fixed', pistons: 1 }), def: null, view: [0.6, 0.4, 1] },
  { name: 'drumHub', make: () => P.drumHub({ dia: 0.13 }), view: [0.6, 0.4, 1] },
  // drivetrain
  { name: 'sprocket', make: () => P.sprocket({ teeth: 42 }), view: [0.15, 0.25, 1] },
  { name: 'sprocket_front', make: () => P.sprocket({ teeth: 15 }), view: [0.15, 0.25, 1], def: null },
  {
    name: 'chain', view: [0.1, 0.2, 1],
    make: () => {
      const g = new THREE.Group();
      const F = [0.55, 0.04], R = [0, 0];
      const fs = P.sprocket({ teeth: 15 }); fs.position.set(F[0], F[1], 0); g.add(fs);
      const rs = P.sprocket({ teeth: 42 }); rs.position.set(R[0], R[1], 0); g.add(rs);
      const ch = P.chain({ frontCenter: F, frontTeeth: 15, rearCenter: R, rearTeeth: 42, side: 0 });
      g.add(ch);
      return g;
    },
    def: () => P.chain(),
  },
  { name: 'gear', make: () => P.gear({ teeth: 31, module: 0.0025, width: 0.014, bore: 0.025, dogs: 4, holes: 5 }), view: [0.3, 0.5, 1] },
  { name: 'gear_helical', make: () => P.gear({ teeth: 24, module: 0.003, width: 0.02, helix: 20, hub: { dia: 0.04, length: 0.03 } }), view: [0.5, 0.5, 1], def: null },
  { name: 'gearShaft', make: () => P.gearShaft({ length: 0.2, dia: 0.022, gears: [{ z: -0.06, teeth: 13 }, { z: -0.03, teeth: 17 }, { z: 0.0, teeth: 21, dogs: 4 }, { z: 0.035, teeth: 25 }, { z: 0.065, teeth: 29 }] }), view: [1, 0.5, 0.6] },
  { name: 'clutchPack', make: () => P.clutchPack({ plates: 8 }), view: [0.8, 0.5, 1] },
  { name: 'clutchBasket', make: () => P.clutchBasket(), view: [0.6, 0.6, 1] },
  // engine
  { name: 'finnedCylinder', make: () => P.finnedCylinder({ bore: 0.1, height: 0.105, finCount: 9, finDepth: 0.032 }) },
  { name: 'finnedCylinder_round', make: () => P.finnedCylinder({ bore: 0.095, height: 0.1, finCount: 8, shape: 'round', taper: 0.2, camChainTunnel: 'none' }), def: null },
  { name: 'liquidCylinder', make: () => P.liquidCylinder() },
  { name: 'cylinderHead', make: () => P.cylinderHead({ style: 'rfvc' }), view: [1, 0.7, 0.8] },
  { name: 'cylinderHead_sohc4v', make: () => P.cylinderHead({ style: 'sohc4v', exhaustPorts: 2 }), view: [1, 0.7, 0.8], def: null },
  { name: 'cylinderHead_dohc', make: () => P.cylinderHead({ style: 'dohc', exhaustPorts: 1, fins: false }), view: [1, 0.7, 0.8], def: null },
  { name: 'piston', make: () => P.piston({ bore: 0.1, compressionHeight: 0.031 }), view: [1, 0.4, 0.6] },
  { name: 'piston_under', make: () => P.piston({ bore: 0.1 }), view: [0.5, -0.8, 0.6], def: null },
  { name: 'pistonRing', make: () => P.pistonRing() },
  { name: 'wristPin', make: () => P.wristPin(), view: [1, 0.5, 0.8] },
  { name: 'conrod', make: () => P.conrod({ length: 0.137 }), view: [0.5, 0.2, 1] },
  { name: 'conrod_split', make: () => P.conrod({ split: true, beamSection: 'H' }), view: [0.5, 0.2, 1], def: null },
  { name: 'crankshaft', make: () => P.crankshaft({ stroke: 0.0824 }), view: [1, 0.5, 0.9] },
  { name: 'camshaft', make: () => P.camshaft({ sprocket: { teeth: 34, z: 0.055 } }), view: [1, 0.5, 0.8] },
  { name: 'valve', make: () => P.valve(), view: [1, 0.3, 0.5] },
  { name: 'spring', make: () => P.spring({ coils: 9, radius: 0.034, wire: 0.011, length: 0.2, material: powder('#d4a640') }) },
  { name: 'valveSpring', make: () => P.valveSpring() },
  { name: 'rockerArm', make: () => P.rockerArm({ fork: true }), view: [0.6, 0.5, 1] },
  { name: 'sparkPlug', make: () => P.sparkPlug(), view: [1, 0.2, 0.5] },
  { name: 'balancerShaft', make: () => P.balancerShaft(), view: [1, 0.5, 0.8] },
  { name: 'oilPump', make: () => P.oilPump(), view: [0.4, 0.5, 1] },
  { name: 'stator', make: () => P.stator(), view: [0.3, 0.4, 1] },
  { name: 'flywheelRotor', make: () => P.flywheelRotor(), view: [0.5, 0.4, 1] },
  { name: 'starterMotor', make: () => P.starterMotor(), view: [1, 0.5, 0.8] },
  {
    name: 'crankcaseHalf', view: [0.5, 0.4, 1],
    make: () => P.crankcaseHalf({ depth: 0.07, bosses: [{ x: 0, y: 0, r: 0.035, h: 0.012 }, { x: 0.09, y: -0.02, r: 0.02, h: 0.008 }] }),
  },
  { name: 'caseCover', make: () => P.caseCover({ outline: P.filletPolygon([[-0.07, -0.06], [0.09, -0.07], [0.11, 0.04], [0.0, 0.09], [-0.08, 0.05]], 0.03, 6), depth: 0.035, dome: 0.02 }), view: [0.5, 0.4, 1] },
  // fuel / exhaust
  { name: 'carburetor', make: () => P.carburetor({ type: 'cv' }), view: [0.6, 0.5, 1] },
  { name: 'carburetor_pumper', make: () => P.carburetor({ type: 'pumper', bore: 0.041 }), view: [0.6, 0.5, 1], def: null },
  { name: 'carburetor_slide', make: () => P.carburetor({ type: 'slide', bore: 0.038 }), view: [0.6, 0.5, 1], def: null },
  { name: 'airbox', make: () => P.airbox(), view: [0.8, 0.5, 1] },
  { name: 'intakeBoot', make: () => P.intakeBoot([0, 0, 0], [0.08, 0.02, 0], { r: 0.026, rEnd: 0.022 }), view: [0.3, 0.4, 1], def: () => P.intakeBoot([0, 0, 0], [0.08, 0, 0]) },
  { name: 'headerPipe', make: () => P.headerPipe([[0, 0, 0], [0.06, -0.05, 0], [0.04, -0.22, 0.05], [-0.2, -0.25, 0.1], [-0.5, 0.1, 0.13]], 0.019, { tint: true }), view: [0.3, 0.3, 1], def: () => P.headerPipe([[0, 0, 0], [0.1, 0, 0], [0.1, -0.1, 0]]) },
  { name: 'muffler', make: () => P.muffler({ length: 0.45, dia: 0.11, shape: 'oval', endCap: 'cone', sparkArrestor: true }), view: [0.4, 0.4, 1] },
  { name: 'muffler_round_flat', make: () => P.muffler({ shape: 'round', endCap: 'flat', heatShield: true }), view: [-0.5, 0.4, 1], def: null },
  { name: 'exhaustClamp', make: () => P.exhaustClamp(), view: [0.4, 0.5, 1] },
  { name: 'hose', make: () => P.hose([[0, 0, 0], [0.05, -0.08, 0.02], [0.12, -0.1, 0.05], [0.2, -0.05, 0.06]], 0.009), def: () => P.hose([[0, 0, 0], [0.1, 0, 0]]) },
  { name: 'fuelTap', make: () => P.fuelTap(), view: [0.6, 0.4, 1] },
  // suspension
  { name: 'forkLeg', make: () => P.forkLeg({ gaiter: true, caliperLugs: true, side: 'left' }), view: [0.8, 0.2, 1] },
  { name: 'forkLeg_usd', make: () => P.forkLeg({ usd: true, innerDia: 0.048, outerDia: 0.06 }), view: [0.8, 0.2, 1], def: null },
  { name: 'tripleClamp', make: () => P.tripleClamp({ kind: 'top' }), view: [0.6, 1, 0.5] },
  { name: 'tripleClamp_bottom', make: () => P.tripleClamp({ kind: 'bottom' }), view: [0.6, 0.6, 0.8], def: null },
  { name: 'steeringStem', make: () => P.steeringStem() },
  { name: 'shock', make: () => P.shock({ reservoir: 'piggyback' }), view: [0.8, 0.2, 1] },
  { name: 'shock_remote', make: () => P.shock({ reservoir: 'remote', length: 0.34, springColor: '#cc2222' }).setLength(0.3), view: [0.8, 0.2, 1], def: null },
  { name: 'linkPlate', make: () => P.linkPlate({ pivots: [[0, 0], [0.07, 0.02], [0.03, -0.06]], radius: 0.017, thickness: 0.012, boss: 0.05 }), view: [0.4, 0.4, 1] },
  { name: 'dogbone', make: () => P.dogbone(), view: [0.4, 0.5, 1] },
  { name: 'swingarmBox', make: () => P.swingarmBox({ style: 'alu' }), view: [0.6, 0.7, 1] },
  { name: 'swingarmBox_round', make: () => P.swingarmBox({ style: 'round', material: powder('#c8c8c8') }), view: [0.6, 0.7, 1], def: null },
  // controls
  {
    name: 'handlebar', view: [-1, 0.7, 0.3],
    make: () => {
      const hb = P.handlebar({ width: 0.8, rise: 0.1 });
      hb.mount(P.grip(), 'right', 0.125); hb.mount(P.grip(), 'left', 0.125);
      hb.mount(P.throttleHousing(), 'right', 0.16);
      hb.mount(P.lever({ type: 'brake' }), 'right', 0.2, -20);
      hb.mount(P.lever({ type: 'clutch' }), 'left', 0.17, -20);
      hb.mount(P.switchHousing(), 'left', 0.215);
      return hb;
    },
    def: () => P.handlebar(),
  },
  { name: 'grip', make: () => P.grip(), view: [1, 0.5, 0.6] },
  { name: 'lever', make: () => P.lever({ type: 'clutch' }), view: [0.3, 1, 0.5] },
  { name: 'lever_brake', make: () => P.lever({ type: 'brake' }), view: [0.6, 0.8, 0.5], def: null },
  { name: 'masterCylinder', make: () => P.masterCylinder(), view: [0.8, 0.6, -0.6] },
  { name: 'switchHousing', make: () => P.switchHousing(), view: [-1, 0.5, 0.6] },
  { name: 'throttleHousing', make: () => P.throttleHousing(), view: [0.8, 0.5, 0.8] },
  { name: 'mirror', make: () => P.mirror({ shape: 'rect' }), view: [-1, 0.4, 0.4] },
  { name: 'headlight', make: () => P.headlight({ shape: 'round', dia: 0.165 }), view: [1, 0.3, 0.6] },
  { name: 'headlight_rect', make: () => P.headlight({ shape: 'rect' }), view: [1, 0.3, 0.6], def: null },
  { name: 'headlight_twin', make: () => P.headlight({ shape: 'twin', dia: 0.12 }), view: [1, 0.3, 0.6], def: null },
  { name: 'tailLight', make: () => P.tailLight(), view: [-1, 0.4, 0.6] },
  { name: 'turnSignal', make: () => P.turnSignal(), view: [1, 0.4, 0.6] },
  { name: 'gauge', make: () => { const g = P.gauge({ kind: 'speedo' }); g.setValue(0.35); return g; }, view: [0, 0.1, 1] },
  { name: 'gauge_tach', make: () => P.gauge({ kind: 'tach' }).setValue(0.6), view: [0, 0.1, 1], def: null },
  // electrics
  { name: 'ignitionSwitch', make: () => P.ignitionSwitch(), view: [0.6, 0.6, 1] },
  { name: 'battery', make: () => P.battery() },
  { name: 'regulator', make: () => P.regulator(), view: [0.4, 0.4, 1] },
  { name: 'cdiBox', make: () => P.cdiBox() },
  { name: 'ignitionCoil', make: () => P.ignitionCoil() },
  { name: 'wireLoom', make: () => P.wireLoom([[0, 0, 0], [0.1, 0.05, 0.02], [0.25, 0.02, 0.05], [0.35, -0.06, 0.02]], { wires: 5 }), def: () => P.wireLoom([[0, 0, 0], [0.2, 0, 0]]) },
  { name: 'horn', make: () => P.horn(), view: [1, 0.4, 0.6] },
  { name: 'numberPlate', make: () => P.numberPlate({ text: 'XR 650' }), view: [-1, 0.2, 0.3] },
  // hardware
  { name: 'bolt', make: () => { const g = new THREE.Group(); ['hex', 'flange', 'allen', 'button'].forEach((h, i) => { const b = P.bolt({ d: 0.01, len: 0.04, head: h, threads: i === 0 }); b.position.x = i * 0.03; g.add(b); }); return g; }, view: [0.3, 0.6, 1], def: () => P.bolt() },
  { name: 'nut', make: () => { const g = new THREE.Group(); ['hex', 'flange', 'nyloc', 'acorn'].forEach((t, i) => { const n = P.nut({ d: 0.01, type: t }); n.position.x = i * 0.03; g.add(n); }); return g; }, view: [0.3, 0.8, 1], def: () => P.nut() },
  { name: 'washer', make: () => P.washer(), view: [0.3, 0.8, 1] },
  { name: 'footpeg', make: () => P.footpeg({ serrated: true }), view: [0.5, 0.8, 1] },
  { name: 'footpeg_rubber', make: () => P.footpeg({ serrated: false, rubber: true }), view: [0.5, 0.8, 1], def: null },
  { name: 'shiftLever', make: () => P.shiftLever(), view: [0.3, 0.5, 1] },
  { name: 'brakePedal', make: () => P.brakePedal(), view: [0.3, 0.5, 1] },
  { name: 'kickstarter', make: () => P.kickstarter(), view: [0.5, 0.3, 1] },
  { name: 'sidestand', make: () => P.sidestand(), view: [0.5, 0.3, 1] },
  { name: 'skidPlate', make: () => P.skidPlate(), view: [0.6, 0.6, 1] },
  { name: 'chainGuide', make: () => P.chainGuide(), view: [0.6, 0.4, 1] },
  { name: 'chainSlider', make: () => P.chainSlider(), view: [0.6, 0.4, -1] },
  { name: 'radiator', make: () => P.radiator(), view: [0.5, 0.3, 1] },
  { name: 'radiatorGuard', make: () => P.radiatorGuard(), view: [0.5, 0.3, 1] },
  { name: 'cable', make: () => P.cable([[0, 0, 0], [0.05, -0.1, 0.02], [0.2, -0.15, 0.05], [0.3, -0.1, 0.08]], { adjuster: true }), def: () => P.cable([[0, 0, 0], [0.2, 0, 0]]) },
  // utilities
  { name: 'mirrorZ', make: () => { const g = new THREE.Group(); const fp = P.footpeg(); fp.position.z = 0.03; g.add(fp, P.mirrorZ(fp)); return g; }, view: [0.5, 0.8, 1], def: () => P.mirrorZ(P.roundedBox()) },
  { name: 'mergeByMaterial', make: () => P.mergeByMaterial(P.spokeWheel({ rimInch: 18 })), view: [0.35, 0.25, 1], def: () => P.mergeByMaterial(P.caliper()) },
  { name: 'placeOnAxis', make: () => { const g = new THREE.Group(); const s = P.shock({ length: 0.4 }); P.placeOnAxis(s, [0, 0, 0], [0.2, 0.35, 0]); g.add(s); return g; }, view: [0.2, 0.3, 1] },
];

// ─── validation ──────────────────────────────────────────────────────────────
/** Validate every mesh: finite positions/normals, unit normals, index range. Returns list of problems. */
export function validate(obj, name) {
  const errs = [];
  let tris = 0, meshes = 0;
  obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry, p = g.attributes.position, n = g.attributes.normal;
    if (!p) { errs.push(`${name}/${o.name}: no position`); return; }
    const cnt = (g.index ? g.index.count : p.count) / 3;
    tris += cnt * (o.isInstancedMesh ? o.count : 1);
    for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) { errs.push(`${name}/${o.name}: non-finite position`); break; }
    if (n) {
      let bad = 0;
      for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (!(l > 0.9 && l < 1.1)) bad++; }
      if (bad > 0) errs.push(`${name}/${o.name}: ${bad}/${n.count} bad normals`);
    } else errs.push(`${name}/${o.name}: no normals`);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) if (a[i] >= p.count) { errs.push(`${name}/${o.name}: index out of range`); break; } }
    if (!o.material) errs.push(`${name}/${o.name}: no material`);
  });
  if (!meshes) errs.push(`${name}: no meshes`);
  return { errs, tris, meshes };
}

/** Build everything (demo + defaults) and validate. */
export function sanity() {
  const report = { items: 0, errors: [], triangles: {}, totalDemoTriangles: 0 };
  const browser = typeof document !== 'undefined';
  for (const e of CATALOG) {
    if (e.browserOnly && !browser) continue;
    for (const [kind, fn] of [['demo', e.make], ['default', e.def === undefined ? e.make : e.def]]) {
      if (!fn) continue;
      try {
        const o = fn();
        if (!o || !o.isObject3D) { report.errors.push(`${e.name} (${kind}): did not return an Object3D`); continue; }
        const v = validate(o, `${e.name}(${kind})`);
        report.errors.push(...v.errs);
        if (kind === 'demo') { report.triangles[e.name] = v.tris; report.totalDemoTriangles += v.tris; }
        report.items++;
      } catch (err) {
        report.errors.push(`${e.name} (${kind}): ${err.message} ${(err.stack || '').split('\n').slice(1, 3).join(' | ')}`);
      }
    }
  }
  return report;
}

// ─── gallery rendering (browser only) ────────────────────────────────────────
async function runGallery() {
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const q = new URLSearchParams(location.search);
  const only = q.get('only');
  const page = +(q.get('page') ?? 0);
  const all = q.get('all') === '1';
  const per = 20;
  const report = only ? { items: 0, errors: [], triangles: {} } : sanity();
  if (only) for (const e of CATALOG.filter((x) => x.name === only)) { try { const v = validate(e.make(), e.name); report.errors.push(...v.errs); report.triangles[e.name] = v.tris; report.items++; } catch (err) { report.errors.push(`${e.name}: ${err.message}`); } }
  report.page = page;
  report.pages = Math.ceil(CATALOG.length / per);
  if (!only) report.names = CATALOG.map((e) => e.name);
  window.__report = report;

  const W = innerWidth, H = innerHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setScissorTest(true);
  document.body.appendChild(renderer.domElement);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  let list = CATALOG;
  if (only) list = CATALOG.filter((e) => e.name === only);
  else if (!all) list = CATALOG.slice(page * per, page * per + per);
  if (!list.length) { report.errors.push(`no catalog item "${only}"`); }
  const cols = +(q.get('cols') ?? (only ? 1 : all ? 12 : 5));
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const cw = Math.floor(W / cols), ch = Math.floor(H / rows);
  const labels = document.getElementById('labels');
  const wire = q.get('wire') === '1';

  list.forEach((e, idx) => {
    const scene = new THREE.Scene();
    scene.environment = env;
    scene.background = new THREE.Color(0x2b2f36);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404048, 0.6));
    const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(2, 4, 3); scene.add(dl);
    let obj;
    try { obj = e.make(); } catch (err) { report.errors.push(`${e.name} render: ${err.message}`); return; }
    scene.add(obj);
    if (wire) obj.traverse((o) => { if (o.isMesh) { const w = new THREE.LineSegments(new THREE.WireframeGeometry(o.geometry), new THREE.LineBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.25 })); o.add(w); } });
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(1e-3, box.getBoundingSphere(new THREE.Sphere()).radius);
    const vq = q.get('view');
    const dir = (vq ? V(...vq.split(',').map(Number)) : V(...(e.view || [0.8, 0.6, 1]))).normalize();
    const cam = new THREE.PerspectiveCamera(28, cw / ch, r * 0.01, r * 100);
    const zoom = only ? +(q.get('zoom') ?? 1) : 1;
    const dist = (r / Math.sin((28 * Math.PI) / 360)) * (cw / ch < 1 ? 1 / (cw / ch) : 1) * 0.95 / zoom;
    cam.position.copy(c).addScaledVector(dir, dist);
    cam.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.98) cam.up.set(0, 0, -1);
    cam.lookAt(c);
    const col = idx % cols, row = Math.floor(idx / cols);
    const x = col * cw, y = H - (row + 1) * ch;
    renderer.setViewport(x, y, cw, ch);
    renderer.setScissor(x, y, cw, ch);
    renderer.render(scene, cam);
    const size = box.getSize(new THREE.Vector3());
    const tri = report.triangles[e.name] ?? 0;
    const div = document.createElement('div');
    div.className = 'label';
    div.style.left = `${x + 6}px`; div.style.top = `${row * ch + 4}px`;
    div.innerHTML = `<b>${e.name}</b><br><span>${(size.x * 1000).toFixed(0)}×${(size.y * 1000).toFixed(0)}×${(size.z * 1000).toFixed(0)} mm · ${(tri / 1000).toFixed(1)}k tris</span>`;
    labels.appendChild(div);
  });
  if (report.errors.length) {
    const d = document.createElement('div');
    d.className = 'errors';
    d.textContent = report.errors.join('\n');
    labels.appendChild(d);
  }
  window.__ready = true;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  runGallery().catch((e) => { console.error(e); window.__report = { fatal: String(e.stack || e) }; window.__ready = true; });
}
