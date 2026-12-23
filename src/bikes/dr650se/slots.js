// ─────────────────────────────────────────────────────────────────────────────
// DR650SE configurator slots (contract: ARCHITECTURE.md "Configurator & slots", runtime: src/config/slots.js).
// Everything here is bike-root space, metres, +X forward, +Y up, +Z right, taken from the hard points the
// sub-builders actually used (ctx.refs from body.js) — not inferred from mesh shapes:
//   exhaust ...... header port / header → mid-pipe joint / mid-pipe → silencer slip joint (14310-32E21 axis,
//                  14.5° nose-down, 5° toe-in), stock routing centrelines, OEM bracket hole on the subframe
//   rims ......... the shared rim material (front 55311-44B00 + rear 65311-32E01 bodies only; hubs/spokes untouched)
//   tyres ........ regenerated with the DR's own tyre generator (tyre.js) at the option's ISO size / tread, inside
//                  the existing tyre part (wheel rig, explode and picking unchanged); part info follows the swap
//   accessories .. handguards on the real bar ends (parented to the steering, so they turn with the bars),
//                  aluminium bash plate on the cradle rails, tubular rack on the grab-handle bolts (43970/43980),
//                  IMS 4.9 gal tank (clone scaled about the tank mounts, cap re-seated on top)
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { bentTube, tube, roundedBox, plate, bolt, skidPlate } from '../../core/primitives.js';
import { openSide } from '../../core/aftermarket/cover.js';
import { bracketMat, aluMat } from '../../core/aftermarket/materials.js';
import { trailTyre } from './tyre.js';
import { dr650Handguard } from './accessories.js';
import { V } from './util.js';

const TYRE_KG = { front: 4.1, rear: 6.0 };
const joinPaths = (a, b) => (a.length && b.length && a[a.length - 1].distanceTo(b[0]) < 0.01 ? [...a, ...b.slice(1)] : [...a, ...b]);

/**
 * @param {object} ctx  build context (b, D, mat, refs, colorIndex)
 * @returns {object} model.slots
 */
export function buildSlots(ctx) {
  const { b, mat } = ctx;
  const ex = ctx.refs?.exhaust;
  const slots = {};

  // ════════════════ EXHAUST ════════════════
  if (ex) {
    const flow = ex.canAxis.clone().negate().normalize();          // gas flow inside the can (→ outlet, rearwards)
    const up = V(0, 1, 0).addScaledVector(flow, -flow.y).normalize();
    const rootPath = (o) => (o?.userData?.path || []).map((p) => (p.isVector3 ? p.clone() : V(p[0], p[1], p[2] ?? 0)));
    const hdr = rootPath(ex.header), mid = rootPath(ex.mid);
    slots.exhaust = {
      side: 'right',
      // slip-on inlet sleeve meets the stock connector pipe (14771-32E00) at the OEM slip joint
      headerExit: { pos: ex.canInlet.clone(), dir: flow.clone() },
      canMount: { pos: ex.canInlet.clone(), dir: flow.clone(), up, bracket: ex.bracket.clone(), length: ex.canLength, od: ex.canRadius * 2 },
      stockNodes: ['silencer', 'spark_arrestor'],
      // fit search (src/config/slots.js fitCan): a can fatter than the OEM one (e.g. a Ø130 mm GSX-R donor can on the
      // ProCycle mid-pipe) swings about the slip joint, nose down / outlet out, until it keeps 3 mm to the tool holder
      // under the seat, the side cover, the rear fender and — at full rear travel — the tyre; cans that already clear
      // stay on the OEM axis
      fit: { clearance: 0.003, pitch: [0, -0.5, -1, -1.5, -2, -2.5, -3, 0.5, 1], toe: [0, 0.5, 1, 1.5, 2, 2.5, 3] },
      // full systems replace header (14150-32E20), its cover (14180-32E00) and the connector pipe; the clamps stay
      // on the joints (the new system re-uses both slip joints)
      headerNodes: ['exhaust_header', 'exhaust_midpipe', 'exhaust_heat_shield'],
      linkNodes: [],
      // one continuous centreline port → header → slip joint → connector pipe → can inlet, so a re-swept system's
      // heat tint runs from the port and a header "bomb" is placed along the whole run
      headerPaths: [{ points: joinPaths(hdr, mid), kind: 'header', side: 'right', partId: 'exhaust_header' }].filter((p) => p.points.length > 1),
      ports: [{ pos: ex.port.clone(), dir: ex.portDir.clone() }],
      joint: ex.joint.clone(),
    };
  }

  // ════════════════ RIMS ════════════════
  // mat.rim is used by exactly the two rim bodies (chassis.js spokeWheel rimMaterial); hubs, spokes, nipples and
  // the valve stems keep their own materials.
  const rimMat = mat.rim;
  const rimOrig = { color: rimMat.color.clone(), metalness: rimMat.metalness, roughness: rimMat.roughness };
  slots.rims = {
    frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'], materialsFront: [rimMat], materialsRear: [rimMat],
    setRimFinish(finish) {
      if (!finish || finish.id === 'oem' || !finish.hex) {
        rimMat.color.copy(rimOrig.color); rimMat.metalness = rimOrig.metalness; rimMat.roughness = rimOrig.roughness;
      } else {
        rimMat.color.set(finish.hex);
        rimMat.metalness = finish.metalness ?? 1;
        rimMat.roughness = finish.roughness ?? 0.3;
      }
      rimMat.needsUpdate = true;
      for (const id of ['front_rim', 'rear_rim']) {
        const p = b.partById.get(id); if (!p) continue;
        p.info.finish = finish && finish.id !== 'oem' ? finish.label : undefined;
      }
    },
  };

  // ════════════════ TYRES ════════════════
  const tyreState = new Map(); // partId → { stash, added, name, info }
  const OEM_TYRE = { front: '55110-32E00 TIRE,FRONT (90/90-21 54S)', rear: '65110-32E00 TIRE,REAR (120/90-17 64S)' };
  const restoreTyre = (id) => {
    const s = tyreState.get(id); if (!s) return;
    const p = b.partById.get(id);
    p.object.remove(s.added);
    s.added.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const k of [...s.stash.children]) p.object.add(k);
    p.object.remove(s.stash);
    p.name = s.name; p.info = s.info;
    tyreState.delete(id);
  };
  const swapTyre = (which, spec) => {
    const id = `${which}_tyre`, p = b.partById.get(id);
    if (!p) return;
    restoreTyre(id);
    const sizeFull = which === 'front' ? spec.front : spec.rear;
    const [size, load] = String(sizeFull).split(' ');
    const orig = p.object.getObjectByName('tyre');
    const t = trailTyre({
      size, front: which === 'front', rimWidth: (which === 'front' ? 1.6 : 2.15) * 0.0254 + 0.006,
      material: orig?.material, pattern: spec.knobPattern || 'trail',
      legend: { brand: spec.brand?.split(/[ /]/)[0], model: spec.model, load },
    });
    const stash = new THREE.Group(); stash.name = '__cfgStash'; stash.visible = false;
    for (const k of [...p.object.children]) stash.add(k);
    p.object.add(stash);
    const added = new THREE.Group(); added.name = 'cfg_tyre';
    for (const k of [...t.children]) added.add(k);
    added.userData = { ...t.userData };
    added.traverse((o) => { if (o.isMesh) { o.userData.partId = id; o.castShadow = true; o.receiveShadow = true; } });
    p.object.add(added);
    const W = which === 'front' ? 'Front' : 'Rear';
    tyreState.set(id, { stash, added, name: p.name, info: p.info });
    p.name = `${W} tyre ${size} (${spec.brand} ${spec.model})`;
    p.info = {
      desc: `${spec.brand} ${spec.model} — ${spec.category || 'aftermarket tyre'}, ${sizeFull}, tube type on the stock ${which === 'front' ? '21 × 1.85' : '17 × 2.50'} rim.`,
      material: 'Rubber compound, nylon carcass', massKg: TYRE_KG[which],
      spec: `${sizeFull} — Ø${Math.round(t.userData.radius * 2000)} mm${spec.street === false ? ' · not road legal' : ''}`,
      source: spec.source, aftermarket: true, replaces: OEM_TYRE[which],
    };
  };
  slots.tyres = {
    frontTyrePartId: 'front_tyre', rearTyrePartId: 'rear_tyre', frontRimWidth: 1.6, rearRimWidth: 2.15,
    setTyre(spec) {
      if (!spec || spec.id === 'oem') { restoreTyre('front_tyre'); restoreTyre('rear_tyre'); return; }
      swapTyre('front', spec); swapTyre('rear', spec);
    },
  };

  // ════════════════ ACCESSORIES ════════════════
  slots.accessories = {
    handguards: { partIds: [], grips: { left: 'grip_left', right: 'throttle_grip' }, attach: (choice) => attachHandguards(ctx, choice) },
    skid: { partIds: ['skid_plate'], attach: (choice) => attachBashPlate(ctx, choice) },
    rack: { partIds: ['rear_rack'], attach: (choice) => attachRack(ctx, choice) },
    tank: { partIds: ['fuel_tank', 'fuel_cap'], attach: (choice) => attachTank(ctx, choice) },
    seat: 'seat',
  };
  return slots;
}

/** bounding box of an object in bike-root space (independent of where the viewer put the bike) */
function rootBox(b, obj) {
  b.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
  const box = new THREE.Box3();
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
  });
  return box;
}

const infoOf = (choice, extra = {}) => ({
  desc: [choice.label, choice.brand && `${choice.brand}${choice.model ? ` — ${choice.model}` : ''}`].filter(Boolean).join('. '),
  source: choice.source, aftermarket: !choice.oem, ...extra,
});

// ── handguards ──────────────────────────────────────────────────────────────
// The bar ends come from handlebar().userData.ends (handlebar space). The guard frame is +Z along the bar
// outward, +X forward, +Y up on BOTH sides (the left one is a mirror image, as the real parts are).
// Spans: the inboard clamp must sit inboard of the lever perch (brake perch 0.245 m, clutch perch 0.215 m from
// the bar end) — Barkbusters' backbone clamps there; the open deflectors clamp on the perch side.
function attachHandguards(ctx, choice) {
  const { b, mat } = ctx;
  const vis = choice.visual;
  if (!vis || vis === 'none') return {};
  if (vis === 'hide') return { hide: ['knuckle_cover_left', 'knuckle_cover_right'] };
  const hbPart = b.partById.get('handlebar');
  const hb = hbPart?.object, ends = hb?.userData?.ends;
  if (!ends) return {};
  const oemCover = vis === 'handguards-oem' || choice.id === 'oem';
  const style = oemCover ? 'oem' : vis === 'handguards-wrap' ? 'wrap' : 'open';
  const span = oemCover ? 0.2 : style === 'wrap' ? 0.262 : 0.235;
  // inboard clamp: past the brake master cylinder (inner end z 0.144 → 0.298 from the bar end) / clutch perch (0.215)
  const clampAtSide = { left: 0.272, right: 0.298 };
  const color = oemCover ? new THREE.Color(mat.c?.primary || '#121212').getHex() : (choice.color ?? 0x151515);
  hb.updateMatrix();
  const objects = [];
  for (const side of ['left', 'right']) {
    const e = ends[side]; if (!e) continue;
    const sgn = side === 'left' ? -1 : 1;
    const Z = e.dir.clone().normalize();                       // outward along the bar (handlebar space)
    const X = V(1, 0, 0).addScaledVector(Z, -Z.x).normalize(); // forward
    const Y = V(0, 1, 0).addScaledVector(Z, -Z.y).addScaledVector(X, -X.y).normalize();
    const g = dr650Handguard({ style, span, clampAt: clampAtSide[side], color });
    // basis (X, Y, Z): right-handed on the right side, a mirror on the left (det −1 → three flips the winding)
    const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(e.pos.clone().addScaledVector(Z, -0.004));
    const inSteer = new THREE.Matrix4().multiplyMatrices(hb.matrix, m);
    const holder = new THREE.Group(); holder.name = `handguard_${side}`;
    inSteer.decompose(holder.position, holder.quaternion, holder.scale);
    holder.add(g);
    objects.push({
      id: `am_handguard_${side}`, name: `${oemCover ? 'Knuckle cover' : choice.label} (${side})`, group: 'controls', object: holder,
      parent: hbPart.parentObject, explode: [0.3, 0.9, sgn * 0.36], explodeDelay: 0.04,
      info: infoOf(choice, {
        material: style === 'wrap' ? 'Aluminium backbone, polypropylene deflector' : 'Polypropylene deflector, nylon clamp',
        massKg: style === 'wrap' ? 0.45 : 0.18,
        spec: style === 'wrap' ? `bar-end + inboard Ø22.2 mm clamp ${Math.round(clampAtSide[side] * 1000)} mm from the bar end` : `Ø22.2 mm bar clamp inboard of the ${side === 'left' ? 'clutch' : 'brake'} perch`,
        ...(oemCover ? { partNo: side === 'left' ? '57541-31D20' : '57341-05D10', oemName: `COVER,KNUCKLE ${side === 'left' ? 'LH' : 'RH'}` } : {}),
      }),
    });
  }
  return { objects, hide: ['knuckle_cover_left', 'knuckle_cover_right'] }; // the stock knuckle covers come off the perches
}

// ── aluminium bash plate ────────────────────────────────────────────────────
// Stock HDPE guard: x 0.63…1.03, bottom y 0.245, 170 mm wide. Bike-specific alloy plates (Moose / Flatland /
// Pro Moto Billet for the DR650) are wider (≈235 mm), run from in front of the sidestand bracket to the frame
// downtube split and wrap up in front of the crankcase; they bolt to the two cradle-rail tabs and to a bracket on
// the downtube split. Kept clear of the header's low bend (x ≤ 1.0, z 0.07–0.13) and of the front tyre at full
// fork travel.
function attachBashPlate(ctx, choice) {
  const vis = choice.visual;
  if (!vis || vis === 'none') return {};
  if (vis === 'hide') return { hide: ['skid_plate'] };
  const g = new THREE.Group(); g.name = 'dr650BashPlate';
  // x 0.71 … 1.01 flat (sidestand bracket ends at 0.70), front wrap up to (1.06, 0.36) ahead of the cradle-rail
  // bends; 25 mm side walls stay under the clutch cover (y ≥ 0.276) and the crankcase (y ≥ 0.273)
  const L = 0.3, W = 0.224, rise = 0.11, cx = 0.86, cy = 0.247;
  g.add(skidPlate({ length: L, width: W, frontRise: rise, thickness: 0.0048, sideRise: 0.024, material: aluMat(), name: 'plate' }));
  // front mount: flat strap from the top of the front wrap up to the downtube split (bottom of the split ≈ 0.412)
  const fx = L / 2 + rise * 0.45, fy = rise;
  const strap = bentTube([[fx - 0.008, fy - 0.006, 0], [fx - 0.022, fy + 0.026, 0], [0.999 - cx, 0.404 - cy, 0]].map((p) => V(...p)), 0.006, { bendRadius: 0.01, material: bracketMat() });
  g.add(strap);
  // cradle-rail tabs (rails at z ±0.1, bottom y 0.278): short brackets from the plate's side walls
  for (const x of [-0.1, 0.07]) for (const s of [-1, 1]) {
    const tab = roundedBox(0.03, 0.03, 0.006, 0.002, { material: aluMat() });
    tab.position.set(x, 0.018, s * 0.1); g.add(tab);
    const bt = bolt({ d: 0.008, len: 0.012, head: 'flange' }); bt.position.set(x, 0.026, s * 0.104); bt.rotation.x = s * Math.PI / 2; g.add(bt);
  }
  g.position.set(cx, cy, 0);
  return {
    objects: [{ id: 'am_bash_plate', name: choice.label, group: 'bodywork', object: g, parent: ctx.b.root, explode: [0, -0.38, 0], explodeDelay: 0.02,
      info: infoOf(choice, { material: '5052 aluminium, 4.8 mm', massKg: 1.6, spec: `${Math.round(L * 1000)} × ${Math.round(W * 1000)} mm + ${Math.round(rise * 1000)} mm front wrap; 3-point mount (cradle tabs + downtube)` }) }],
    hide: ['skid_plate'],
  };
}

// ── rear rack ───────────────────────────────────────────────────────────────
// Replaces the OEM grab handles (43970-32E10 / 43980-32E10) on their four bolts: front (0.078, 0.866, ±0.125),
// rear (−0.14, 0.903, ±0.125). Flat alloy plate on a tubular frame above the tail-light stay (stay top 1.013).
function attachRack(ctx, choice) {
  const vis = choice.visual;
  if (!vis || vis === 'none') return {};
  if (vis === 'hide') return { hide: ['rear_rack'] };
  const g = new THREE.Group(); g.name = 'dr650Rack';
  const m = bracketMat();
  const yT = 1.04, x0 = 0.0, x1 = -0.31, w = 0.1;
  const P = (x, y, z) => V(x, y, z);
  // perimeter loop
  g.add(bentTube([P(x0, yT, w), P(x1, yT, w), P(x1, yT, -w), P(x0, yT, -w), P(x0, yT, w)], 0.0085, { bendRadius: 0.03, material: m }));
  // legs to the grab-handle bolts
  // legs: front ones leave the grab-handle bolts inboard of the side-cover corners, rear ones climb forward so they
  // pass in front of the rear indicator stalks (x −0.19…−0.13, y 0.926…0.96)
  for (const s of [-1, 1]) {
    g.add(bentTube([P(0.078, 0.868, s * 0.113), P(0.07, 0.885, s * 0.122), P(0.03, 0.95, s * 0.123), P(-0.004, yT - 0.006, s * w)], 0.0085, { bendRadius: 0.02, material: m }));
    g.add(bentTube([P(-0.14, 0.906, s * 0.112), P(-0.112, 0.916, s * 0.108), P(-0.094, 0.958, s * 0.102), P(-0.086, yT - 0.006, s * w)], 0.0085, { bendRadius: 0.015, material: m }));
    for (const [x, y] of [[0.078, 0.866], [-0.14, 0.903]]) {
      const bt = bolt({ d: 0.008, len: 0.02, head: 'flange' }); bt.position.set(x, y, s * 0.125); if (s < 0) bt.rotation.y = Math.PI; g.add(bt);
    }
  }
  for (const x of [-0.15, -0.23]) g.add(tube([P(x, yT, w), P(x, yT, -w)], 0.007, { material: m }));
  // top plate with lightening slots
  const pl = plate([[x0 - 0.02, w - 0.012], [x1 + 0.012, w - 0.012], [x1 + 0.012, -w + 0.012], [x0 - 0.02, -w + 0.012]], 0.005,
    { bevel: 0.001, material: bracketMat(), holes: [-0.05, -0.12, -0.19, -0.26].flatMap((x) => [{ slot: [x, -0.05, x, 0.05], r: 0.009 }]) });
  // plate() lies in XY (thickness along Z): rotate to lie flat on top of the loop
  pl.rotation.x = Math.PI / 2; pl.position.y = yT + 0.011;
  g.add(pl);
  return {
    objects: [{ id: 'am_rear_rack', name: choice.label, group: 'bodywork', object: g, parent: ctx.b.root, explode: [-0.5, 1.05, 0], explodeDelay: 0.02,
      info: infoOf(choice, { material: 'Steel tube (powder-coated) + 6061 alloy plate', massKg: 1.9, spec: `${Math.round((x0 - x1) * 1000)} × ${Math.round(2 * w * 1000)} mm platform; mounts on the 4 grab-handle bolts (replaces 43970-32E10 / 43980-32E10)` }) }],
    hide: ['rear_rack'],
  };
}

// ── IMS large tank ──────────────────────────────────────────────────────────
// The IMS 4.9 gal (18.5 L) DR650 tank re-uses the stock shrouds, seat and cap: the extra volume sits in a taller,
// wider front hump and fuller lower flanks, while the seat-nose joint and the rear mount stay where they are.
// Built as a WARPED geometry clone of the OEM tank shell (bike-root space): growth fades in from the seat nose
// (x 0.72) to the front (x 1.0) — height about the tank bottom by up to (sy−1), width by (sz−1), length by half of
// (sx−1). Black cross-linked polyethylene, no Suzuki emblems; the stock filler cap (44200-13831) is moved onto
// the new neck. Stock tank + cap are hidden, never modified.
function attachTank(ctx, choice) {
  const { b } = ctx;
  if (choice.visual !== 'tank-scale') return choice.visual === 'hide' ? { hide: ['fuel_tank'] } : {};
  const tank = b.partById.get('fuel_tank'), cap = b.partById.get('fuel_cap');
  const shell = tank?.object.getObjectByName('tank');
  if (!shell) return {};
  const [sx, sy, sz] = choice.scale || [1.06, 1.18, 1.16];
  const yBot = 0.84, xR = 0.72, xF = 1.0;
  const open = openSide(b, ['tank_shroud_left', 'tank_shroud_right'], 0.03); // stock size behind the shrouds
  const warp = (p) => {
    let t = Math.min(1, Math.max(0, (p.x - xR) / (xF - xR))); t = t * t * (3 - 2 * t);
    let n = Math.min(1, Math.max(0, (p.x - 0.9) / 0.09)); n = 1 - n * n * (3 - 2 * n); // stock size at the nose: the clamps and fork legs swing there
    const x = p.x + Math.max(0, p.x - xR) * (sx - 1) * 0.5 * n;
    const y = p.y + Math.max(0, p.y - yBot) * (sy - 1) * t * n;
    let q = Math.min(1, Math.max(0, (p.x - 0.8) / 0.1)); q = 1 - q * q * (3 - 2 * q); // no wider behind the shrouds, which are re-used
    const z = p.z * (1 + (sz - 1) * (0.35 + 0.65 * t) * q);
    const k = open(p.x, p.y); return p.set(p.x + (x - p.x) * k, p.y + (y - p.y) * k, p.z + (z - p.z) * k);
  };
  // shell geometry → root space (as built, not exploded) → warp → back into a root-parented mesh
  b.root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
  const toRoot = new THREE.Matrix4().multiplyMatrices(rootInv, shell.matrixWorld)
    .premultiply(new THREE.Matrix4().makeTranslation(tank.basePos.x - tank.object.position.x, tank.basePos.y - tank.object.position.y, tank.basePos.z - tank.object.position.z));
  const geo = shell.geometry.clone().applyMatrix4(toRoot);
  const pos = geo.attributes.position, v = V();
  for (let i = 0; i < pos.count; i++) { warp(v.fromBufferAttribute(pos, i)); pos.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
  const ims = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.42, metalness: 0 });
  const t = new THREE.Mesh(geo, ims); t.name = 'imsTank';
  const objects = [{ id: 'am_fuel_tank', name: choice.label, group: 'bodywork', object: t, parent: b.root, explode: tank.explode, explodeDelay: tank.explodeDelay,
    info: infoOf(choice, { material: 'Cross-linked polyethylene (black)', massKg: 3.4, spec: `${choice.capacityL ?? 18.5} L (stock 13 L, 49100-32E60) · re-uses stock shrouds, cap and petcock` }) }];
  const hide = ['fuel_tank'];
  if (cap) {
    const c = cap.object.clone(true);
    c.traverse((o) => { if (o.isMesh) o.geometry = o.geometry.clone(); });
    c.position.copy(cap.basePos);
    const cb = rootBox(b, cap.object).translate(cap.basePos.clone().sub(cap.object.position));
    const seat = V((cb.min.x + cb.max.x) / 2, cb.min.y, 0);
    c.position.add(warp(seat.clone()).sub(seat));                    // follow the filler neck, cap itself unchanged
    objects.push({ id: 'am_fuel_cap', name: 'Fuel filler cap (re-used)', group: 'fuel', object: c, parent: b.root, explode: cap.explode, explodeDelay: cap.explodeDelay,
      info: { ...cap.info, desc: 'Stock filler cap (44200-13831) moved to the IMS tank neck.' } });
    hide.push('fuel_cap');
  }
  return { objects, hide };
}

