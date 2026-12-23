// ─────────────────────────────────────────────────────────────────────────────
// Honda XR650R — configurator SLOT CONTRACT (ARCHITECTURE.md "Configurator & slots", runtime src/config/slots.js).
// Declared slots replace the runtime's inference for this bike:
//   exhaust ..... real stock geometry: the header→silencer slip joint (F-17 #3 MUFFLER ASSY 18300-MBN-671 slides
//                 over the R head pipe 18320-MBN-670), the silencer axis / up vector, both exhaust ports and the
//                 centrelines of the twin head pipes (R 18320 + L 18420 join at the collector sleeve).
//   rims ........ finish swap on the two rim meshes only (hubs, spokes, rim locks untouched); OEM = the scheme's
//                 rim material back.
//   tyres ....... regenerates the tyre mesh at the chosen ISO size / tread on the same wheel node (rig, axle and
//                 geometry.*WheelRadius unchanged) and updates the part info (size, brand, tread).
//   accessories . handguards: OEM knuckle guards (R-134) are stock parts → hidden for wrap-arounds (generic generator
//                 on the grips); skid: XR-specific aftermarket bash pan; rack: fender-following tail rack bolted
//                 through the fender to the subframe rails; tank: oversize tank warped from the stock tank shape.
// Every attach() returns runtime parts (ids am_*) — stock parts are only ever hidden.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { rimMaterial, aluMat, bracketMat } from '../../core/aftermarket/materials.js';
import { openSide } from '../../core/aftermarket/cover.js';
import { V, mk, M4, mergeGeos } from './util.js';

/** @param {object} ctx build context (b, L, C, rimMat, wheelSpec, exhaust) @returns model.slots */
export function buildSlots(ctx) {
  const { b } = ctx;
  b.root.updateMatrixWorld(true);
  return {
    exhaust: exhaustSlot(ctx),
    rims: rimSlot(ctx),
    tyres: tyreSlot(ctx),
    accessories: {
      handguards: { partIds: ['knuckle_guard_left', 'knuckle_guard_right'], grips: { left: 'grip_left', right: 'grip_right' } },
      skid: { attach: (choice) => attachBashPan(ctx, choice) },
      rack: { attach: (choice) => attachRack(ctx, choice) },
      tank: { attach: (choice) => attachTank(ctx, choice) },
    },
  };
}

// ── exhaust ──────────────────────────────────────────────────────────────────
function exhaustSlot(ctx) {
  const E = ctx.exhaust;
  if (!E) return undefined;
  const mw = E.muffler.matrixWorld;
  // muffler local frame: +X = towards the inlet (front), so gas flows along local −X; +Y = up
  const dir = V(-1, 0, 0).transformDirection(mw).normalize();
  const up = V(0, 1, 0).transformDirection(mw).normalize();
  const centre = E.muffler.getWorldPosition(V());
  // Aftermarket can line: cans slide onto the stock slip joint on the OEM silencer axis; `fit` lets the runtime swing
  // each can a few degrees about the joint (pitch up / toe out) until it keeps 3 mm to the side cover, the subframe
  // stays and — with the swingarm at full 307 mm travel — the rear disc, caliper and tyre (src/config/slots.js
  // fitCan). The pipe end hides inside the 70 mm inlet sleeve, so the joint still reads straight.
  const canDir = dir.clone();
  const pathOf = (obj) => (obj?.userData?.path || []).map((p) => (p.isVector3 ? p.clone() : V(...p)).applyMatrix4(obj.matrixWorld));
  const right = pathOf(E.headerR), left = pathOf(E.headerL);
  return {
    side: 'right',
    // slip joint: the can's inlet sleeve slides over the end of the joined pipe here (runtime overlaps 30 mm)
    headerExit: { pos: E.inlet.clone(), dir: canDir.clone() },
    canMount: { pos: centre, dir: canDir.clone(), up, oemDir: dir.clone(), length: E.muffler.userData.length ?? 0.43, od: 0.118 },
    stockNodes: ['silencer', 'spark_arrester'],
    fit: { clearance: 0.0035, pitch: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, -0.5, -1], toe: [0, 0.5, 1, 1.5, 2, 2.5, 3, -0.5, -1] },
    // the frame stay (F-26 #12 STAY MUFFLER 50219-MBN-670) stays: aftermarket cans bolt to it like the OEM can
    headerNodes: ['header_pipe', 'header_heat_shield', 'exhaust_clamp'],
    linkNodes: [],
    headerPaths: [
      ...(right.length > 1 ? [{ partId: 'header_pipe', points: right, kind: 'header', side: 'right' }] : []),
      ...(left.length > 1 ? [{ partId: 'header_pipe', points: left, kind: 'header', side: 'left' }] : []),
    ],
    ports: E.ports.map((p) => ({ pos: p.pos.clone(), dir: p.dir.clone() })),
  };
}

// ── rims ─────────────────────────────────────────────────────────────────────
function rimSlot(ctx) {
  const { b } = ctx;
  const meshes = [];
  for (const id of ['front_rim', 'rear_rim']) b.partById.get(id)?.object.traverse((o) => { if (o.isMesh && o.material === ctx.rimMat) meshes.push(o); });
  if (!meshes.length) return undefined;
  const parts = ['front_rim', 'rear_rim'].map((id) => b.partById.get(id)).filter(Boolean);
  const info0 = parts.map((p) => ({ desc: p.info.desc, material: p.info.material }));
  return {
    frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'], // informational (setRimFinish does the work)
    setRimFinish(finish) {
      const mat = finish && finish.id !== 'oem' && finish.hex ? rimMaterial(finish) : ctx.rimMat;
      for (const m of meshes) m.material = mat;
      parts.forEach((p, i) => {
        p.info.desc = mat === ctx.rimMat ? info0[i].desc : `${finish.label} aftermarket rim in the OEM size and hole count (configurator).`;
        p.info.material = mat === ctx.rimMat ? info0[i].material : `Aluminium alloy, ${finish.label.toLowerCase()}`;
      });
    },
  };
}

// ── tyres ────────────────────────────────────────────────────────────────────
function tyreSlot(ctx) {
  const { b } = ctx;
  const W = ctx.wheelSpec;
  const wheels = [['front', 'front_tire'], ['rear', 'rear_tire']].map(([k, id]) => {
    const p = b.partById.get(id);
    return p?.object?.isMesh ? { k, p, geo0: p.object.geometry, ud0: { ...p.object.userData }, info0: { ...p.info }, name0: p.name } : null;
  }).filter(Boolean);
  if (!wheels.length || !W) return undefined;
  const made = [];
  return {
    frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire', frontRimWidth: W.front.rimWidth, rearRimWidth: W.rear.rimWidth,
    setTyre(spec) {
      for (const g of made.splice(0)) g.dispose();
      for (const w of wheels) {
        const m = w.p.object;
        if (!spec || spec.id === 'oem') {
          m.geometry = w.geo0; m.userData = { ...w.ud0 }; Object.assign(w.p.info, w.info0);
          continue;
        }
        const size = w.k === 'front' ? spec.front : spec.rear;
        // same bead convention as primitives.spokeWheel(): rim width (inch → m) + 6 mm
        const t = P.tire({ size, knobby: true, knobPattern: spec.knobPattern || 'mx', rimWidth: W[w.k].rimWidth * 0.0254 + 0.006, material: m.material });
        m.geometry = t.geometry; made.push(t.geometry);
        m.userData = { ...w.ud0, ...t.userData, partId: w.ud0.partId };
        const dia = Math.round(t.userData.radius * 2000);
        w.p.info.spec = `${size} · ${spec.brand} ${spec.model}`;
        w.p.info.desc = `${spec.category || 'Tyre'}: ${spec.brand} ${spec.model} ${size}, real outside Ø ${dia} mm (configurator; wheel rig unchanged).`;
        w.p.info.material = 'Rubber compound, nylon carcass';
      }
    },
  };
}

// ── shared helpers ───────────────────────────────────────────────────────────
const info = (choice, extra = {}) => ({
  desc: [choice.label, choice.brand && `${choice.brand}${choice.model ? ` — ${choice.model}` : ''}`].filter(Boolean).join('. '),
  source: choice.source, aftermarket: !choice.oem, ...extra,
});

// ── skid: aftermarket bash pan ───────────────────────────────────────────────
/**
 * Deep U-section pan like the OEM plate (built the same way: bottom centreline in side view, U profile per section,
 * wall tops on a straight diagonal), but the aftermarket proportions: 4.8 mm sheet, front wall line raised ≈25 mm to
 * wrap the water pump / lower hoses, taller nose up the downtube, frame-rail wrap tabs and countersunk bolts.
 * The rear of the wall line is kept at the OEM height so the shift lever, brake pedal and kick lever clear.
 */
function bashPanGeometry({ yB = 0.294, T = 0.0048, x0 = 0.535, xN = 0.94, rc = 0.068, noseTop = 0.53, A = [0.74, 0.35], B = [1.0, 0.5], wb = 0.095, flare = [0.36, 0.52] /* left: inside the shift lever */, hMax = 0.22 } = {}) {
  const path = [];
  for (let i = 0; i <= 18; i++) path.push(new THREE.Vector2(x0 + (xN - x0) * i / 18, yB));
  const cyN = yB + rc;
  for (let i = 1; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI / 2; path.push(new THREE.Vector2(xN + rc * Math.cos(a), cyN + rc * Math.sin(a))); }
  for (let i = 1; i <= 6; i++) path.push(new THREE.Vector2(xN + rc + 0.005 * i / 6, cyN + (noseTop - cyN) * i / 6));
  const Av = new THREE.Vector2(...A), Bv = new THREE.Vector2(...B), d = Bv.clone().sub(Av);
  const yLine = (x) => Av.y + (x - Av.x) * d.y / d.x;
  const rCorner = 0.022;
  const rows = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    let target;
    if (i <= 18) target = new THREE.Vector2(p.x, yLine(p.x));
    else { const f = (i - 18) / (path.length - 1 - 18); target = new THREE.Vector2(xN, yLine(xN)).lerp(Bv, f); }
    const u = target.clone().sub(p);
    let h = u.length(); u.normalize();
    if (target.y < p.y + 0.001) { u.set(0, 1); h = 0; }
    h = 0.5 * (h + 0.03 + Math.hypot(h - 0.03, 0.03));
    h = Math.min(h, hMax);
    if (p.x < x0 + 0.06) h = 0.034 + 0.008 * (x0 + 0.06 - p.x) / 0.06;
    const bulge = (sd, v) => (sd > 0 ? 0.032 * Math.exp(-(((p.x - 0.862) / 0.075) ** 2) - (((v - 0.085) / 0.075) ** 2)) : 0);
    const wall = (sd, v) => [sd * (wb + Math.max(0, v - rCorner) * flare[sd > 0 ? 1 : 0] + bulge(sd, v)), v];
    const prof = [];
    for (let k = 0; k <= 6; k++) prof.push(wall(-1, h - (h - rCorner) * k / 6));
    for (let k = 1; k < 6; k++) { const a = Math.PI + (k / 6) * Math.PI / 2; prof.push([-wb + rCorner + rCorner * Math.cos(a), rCorner + rCorner * Math.sin(a)]); }
    for (let k = 0; k <= 6; k++) prof.push([-(wb - rCorner) + 2 * (wb - rCorner) * k / 6, 0]);
    for (let k = 1; k < 6; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI / 2; prof.push([wb - rCorner + rCorner * Math.cos(a), rCorner + rCorner * Math.sin(a)]); }
    for (let k = 0; k <= 6; k++) prof.push(wall(1, rCorner + (h - rCorner) * k / 6));
    rows.push(prof.map(([z, v]) => new THREE.Vector3(p.x + u.x * v, p.y + u.y * v, z)));
  }
  return shellFromRows(rows, T);
}

/** Closed thin shell from a (u × v) grid of outer-surface points: outer + inner (offset by T) + rims. */
function shellFromRows(rows, T) {
  const nr = rows.length, nc = rows[0].length;
  const pos = [], idx = [];
  const put = (v) => { pos.push(v.x, v.y, v.z); return pos.length / 3 - 1; };
  const outerI = rows.map((r) => r.map(put));
  const innerI = rows.map((r, i) => r.map((v, j) => {
    const a = rows[Math.min(nr - 1, i + 1)][j].clone().sub(rows[Math.max(0, i - 1)][j]);
    const bb = r[Math.min(nc - 1, j + 1)].clone().sub(r[Math.max(0, j - 1)]);
    const n = new THREE.Vector3().crossVectors(bb, a).normalize();
    return put(v.clone().addScaledVector(n, T));
  }));
  const quad = (a, bq, c, e, flip) => (flip ? idx.push(a, c, bq, a, e, c) : idx.push(a, bq, c, a, c, e));
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
    quad(outerI[i][j], outerI[i + 1][j], outerI[i + 1][j + 1], outerI[i][j + 1], false);
    quad(innerI[i][j], innerI[i + 1][j], innerI[i + 1][j + 1], innerI[i][j + 1], true);
  }
  const rim = (oa, ob, ia, ib, flip) => quad(oa, ob, ib, ia, flip);
  for (let i = 0; i < nr - 1; i++) { rim(outerI[i][0], outerI[i + 1][0], innerI[i][0], innerI[i + 1][0], true); rim(outerI[i][nc - 1], outerI[i + 1][nc - 1], innerI[i][nc - 1], innerI[i + 1][nc - 1], false); }
  for (let j = 0; j < nc - 1; j++) { rim(outerI[0][j], outerI[0][j + 1], innerI[0][j], innerI[0][j + 1], false); rim(outerI[nr - 1][j], outerI[nr - 1][j + 1], innerI[nr - 1][j], innerI[nr - 1][j + 1], true); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function attachBashPan(ctx, choice) {
  if (!choice || choice.stock || choice.visual === 'none') return {};
  const grp = new THREE.Group(); grp.name = 'bashPan';
  const mat = aluMat().clone(); mat.side = THREE.DoubleSide; mat.userData = { ...aluMat().userData };
  grp.add(mk(bashPanGeometry(), mat, 'pan'));
  // frame-rail wrap tabs at the rear (bolt round the cradle rails, ahead of the pivot)
  const tabG = [];
  for (const sd of [-1, 1]) tabG.push([new THREE.BoxGeometry(0.05, 0.032, 0.005), M4([0.585, 0.33, sd * 0.098], [0, 0, 0])]);
  grp.add(mk(mergeGeos(tabG), mat, 'railTabs'));
  // countersunk bolts: four into the cradle rails, two through the nose, two in the rail tabs
  const bh = P.boltHeadGeometry(0.006, 'button');
  const bl = [];
  for (const sd of [-1, 1]) for (const x of [0.62, 0.84]) bl.push([bh, M4([x, 0.294 - 0.001, sd * 0.062], [Math.PI / 2, 0, 0])]);
  for (const sd of [-1, 1]) bl.push([bh, M4([0.94 + 0.068 + 0.0055 + 0.002, 0.47, sd * 0.034], [0, Math.PI / 2, 0])]);
  for (const sd of [-1, 1]) bl.push([bh, M4([0.585, 0.33, sd * 0.1015], [sd * Math.PI / 2, 0, 0])]);
  grp.add(mk(mergeGeos(bl), M.stainless, 'bolts'));
  return {
    objects: [{ id: 'am_bash_plate', name: choice.label || 'Aluminium bash plate', group: 'bodywork', object: grp, parent: ctx.b.root, explode: [0, -0.26, 0], explodeDelay: 0.05,
      info: info(choice, { material: '5052-H32 aluminium, 4.8 mm (3/16")', massKg: 1.9, spec: 'Replaces OEM PLATE, SKID 50351-MBN-670ZC; bolts to the cradle rails + downtube lug' }) }],
    hide: ['skid_plate'],
  };
}

// ── rack ─────────────────────────────────────────────────────────────────────
// Rear-fender top line (bodywork.js rear_fender shell centreline + crown): y_top(x).
const FENDER_TOP = [[0.12, 0.985], [0.0, 1.001], [-0.09, 1.015], [-0.13, 1.023], [-0.2, 0.984], [-0.29, 0.967], [-0.36, 0.954]];
const lerpTab = (tab, x) => {
  if (x >= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x >= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return tab[tab.length - 1][1];
};
// subframe upper rail (chassis.js): centreline [0.15, 0.895, ±0.083] → [-0.11, 0.925, ±0.075], 30 mm tall
const railY = (x) => 0.895 + (0.925 - 0.895) * (0.15 - x) / 0.26;
const railZ = (x) => 0.083 + (0.075 - 0.083) * (0.15 - x) / 0.26;

function attachRack(ctx, choice) {
  if (!choice || choice.stock || choice.visual === 'none') return {};
  const g = new THREE.Group(); g.name = 'rearRack';
  const tubeMat = bracketMat(), r = 0.008, w = 0.094, gap = 0.024;
  const xF = 0.04, xR = -0.27;
  const top = (x) => lerpTab(FENDER_TOP, x) + gap;
  // loop: front legs come up from the rail bolts, run back along the fender line, round the tail
  const loop = [];
  for (const s of [1, -1]) {
    const side = [V(xF, top(xF), s * w), V(-0.12, top(-0.12), s * w), V(xR + 0.03, top(xR + 0.03), s * w)];
    loop.push(...(s > 0 ? side : side.reverse()));
    if (s > 0) loop.push(V(xR, top(xR), s * w * 0.55), V(xR, top(xR), -s * w * 0.55));
  }
  // front legs: rail bolt → rise to the loop's front corners
  const legF = (s) => [V(xF + 0.012, railY(xF + 0.01) + 0.012, s * railZ(xF)), V(xF + 0.01, top(xF) - 0.03, s * w)];
  const full = [...legF(1), ...loop, ...legF(-1).reverse()];
  g.add(P.bentTube(full, r, { bendRadius: 0.03, material: tubeMat, name: 'loop' }));
  // rear struts down to the subframe tail loop (cross tube at x −0.105, y 0.93)
  for (const s of [1, -1]) g.add(P.tube([V(-0.205, top(-0.205), s * w), V(-0.15, 0.97, s * 0.088), V(-0.108, railY(-0.108) + 0.012, s * railZ(-0.108))], r * 0.85, { material: tubeMat, name: 'strut' }));
  // cross bars + slotted deck plate
  for (const x of [-0.04, -0.16]) g.add(P.tube([V(x, top(x), w), V(x, top(x), -w)], r * 0.8, { material: tubeMat, name: 'crossbar' }));
  const deck = new THREE.Group();
  const dl = 0.2, slope = Math.atan2(top(-0.2) - top(0.0), -0.2);
  const plate = mk(new THREE.BoxGeometry(dl, 0.004, w * 1.6), aluMat(), 'deck');
  plate.position.set(-0.1, (top(0.0) + top(-0.2)) / 2 + r + 0.002, 0); plate.rotation.z = slope + Math.PI;
  deck.add(plate);
  g.add(deck);
  // mounting feet on the rails (bolt through the fender into the subframe)
  const feet = [];
  for (const s of [1, -1]) for (const x of [xF + 0.012, -0.108]) feet.push([new THREE.BoxGeometry(0.03, 0.006, 0.026), M4([x, railY(x) + 0.018, s * railZ(x)])]);
  g.add(mk(mergeGeos(feet), tubeMat, 'feet'));
  return {
    objects: [{ id: 'am_rear_rack', name: choice.label || 'Rear rack', group: 'bodywork', object: g, parent: ctx.b.root, explode: [-0.32, 0.36, 0], explodeDelay: 0.0,
      info: info(choice, { material: 'Powder-coated steel tube Ø16 mm, aluminium deck', massKg: 1.4, spec: 'Bolts through the rear fender into the subframe upper rails and the tail loop' }) }],
    hide: [],
  };
}

// ── tank: oversize tank ──────────────────────────────────────────────────────
/** Warp of the stock tank in bike-root space: wider + deeper flanks ahead of the seat nose.
 *  No higher: the bar pad swings over the cap.
 *  `open` (cover.js) keeps the part behind the re-used shrouds at its stock size. */
function tankWarp(p, open) {
  const s = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  const fwd = s(0.63, 0.74, p.x) * (1 - 0.5 * s(0.98, 1.05, p.x)); // nothing changes under the seat nose
  const low = 1 - s(0.92, 1.03, p.y); // flanks grow more than the top
  const q = p.clone(), k = open(p.x, p.y);
  q.z = p.z * (1 + 0.17 * fwd * (0.45 + 0.55 * low));
  q.y = p.y - 0.02 * fwd * low * s(0.1, 0.18, Math.abs(p.z));
  q.x = p.x + 0.015 * s(0.85, 1.02, p.x) * fwd * low;
  return q.lerp(p, 1 - k);
}

function attachTank(ctx, choice) {
  if (!choice || choice.stock || choice.visual === 'none') return {};
  const { b } = ctx;
  const tank = b.partById.get('fuel_tank')?.object, cap = b.partById.get('fuel_cap')?.object;
  if (!tank) return {};
  b.root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
  const toRoot = (o) => new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld);
  const g = new THREE.Group(); g.name = 'oversizeTank';
  const open = openSide(b, ['shroud_left', 'shroud_right'], 0.085);
  tank.traverse((o) => {
    if (!o.isMesh) return;
    const m = toRoot(o), inv = m.clone().invert();
    const geo = o.geometry.clone();
    const pos = geo.attributes.position, v = V();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); const w = tankWarp(v, open).applyMatrix4(inv); pos.setXYZ(i, w.x, w.y, w.z); }
    if (o.name !== 'decal') geo.computeVertexNormals();
    const c = new THREE.Mesh(geo, o.material); c.name = o.name; c.renderOrder = o.renderOrder;
    c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow;
    m.decompose(c.position, c.quaternion, c.scale);
    g.add(c);
  });
  const objects = [{ id: 'am_fuel_tank', name: choice.label || 'Oversize fuel tank', group: 'fuel', object: g, parent: b.root, explode: [0, 0.85, 0], explodeDelay: 0.02,
    info: info(choice, { material: 'Cross-linked polyethylene', massKg: 2.6, spec: choice.capacityL ? `${choice.capacityL} L` : 'Capacity: see maker listing (not confirmed in sources)' }) }];
  const hide = ['fuel_tank'];
  if (cap) {
    const cp = cap.getWorldPosition(V()).applyMatrix4(rootInv);
    const lift = tankWarp(cp, open).sub(cp);
    const capC = cap.clone(true);
    capC.position.add(lift);
    objects.push({ id: 'am_fuel_cap', name: 'Fuel cap (oversize tank)', group: 'fuel', object: capC, parent: b.root, explode: [0, 1.05, 0], explodeDelay: 0.02,
      info: { desc: 'Stock-type screw cap on the oversize tank’s raised filler boss.', material: 'Plastic', massKg: 0.06, aftermarket: true } });
    hide.push('fuel_cap');
  }
  return { objects, hide };
}
