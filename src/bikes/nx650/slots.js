// ─────────────────────────────────────────────────────────────────────────────
// Honda NX650 Dominator (RD02) — configurator slots (ARCHITECTURE.md "Configurator & slots",
// runtime: src/config/slots.js). Bike-root space, metres, +X forward, +Y up, +Z right. Every hard point
// comes from what the sub-builders actually used (c.refs.exhaust from body.js, the handlebar's bar ends,
// the stock skid plate / carrier / tank), not from mesh-shape inference.
//
// exhaust      2-into-2 stock system (F-2000): header A (18320, right port) and B (18321, left port) run
//              stacked along the right of the barrel to two slip joints behind the engine (x 0.405); each
//              silencer (18310 R / 18410 L) has its link pipe welded on, the left one crossing under the
//              airbox. `apply()` places everything:
//                twin slip-ons ....... one can per side, inlet sleeve over the stock link-pipe end, level and
//                                      toed out 0.9° (clears the side cover lip, the seat and the rear tyre at
//                                      full 195 mm travel — tools: see the report), strap + bracket to the
//                                      stock hanger on the seat rail
//                single (2-into-1) ... both stock link pipes go; a Y link (two legs clamped onto the header
//                                      slip joints, merging behind the airbox) feeds one can on the right
//                header-only ......... new A / B headers on the stock routing, stock heat shield, links & cans
//                full systems ........ new headers (+ Y link for 2-into-1) + can(s); shield & clamps replaced
//                straight (virtual) .. open pipes continuing the two link pipes
// rims         finish swap on the two rim bodies only (spokes, hubs, nipples and valve keep their materials)
// tyres        regenerated at the option's ISO size / tread inside the existing tyre parts (wheel rig, explode
//              and picking unchanged); name + info follow the swap; OEM part numbers kept as "replaces"
// accessories  handguards (OEM knuckle guards = stock, remove, wrap-around alloy guards on the real bar ends),
//              skid (OEM 50351-MN9-000 plate = stock, large alloy bash plate on the cradle rails), rack (the OEM
//              carrier 50310/50320 IS on the stock model — choosing it changes nothing), tank (16 L 17510-MN9
//              tank: clone of the stock tank scaled about its rear mount, cap re-seated)
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { buildCanister, pipeAlong } from '../../core/aftermarket/exhaust.js';
import { rimMaterial, bracketMat, aluMat, rubberMat } from '../../core/aftermarket/materials.js';
import { handguard, bashPlate } from '../../core/aftermarket/accessories.js';
import { tire as tirePrim, bolt, roundedBox } from '../../core/primitives.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };
const smooth = (pts, n = 28) => new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p.clone() : V(...p))), false, 'centripetal').getPoints(n);

// can placement (fit-checked against every other part at rest and at full rear travel)
export const CAN_TOE = 0.015;      // rad, can axis toed out (rear end outboard)
export const CAN_PITCH = 0.0;      // rad, can axis level (stock silencers rise 0.03 rad)
const SLEEVE_OVERLAP = 0.03;       // the can's inlet sleeve slides this far over the link-pipe end

/** centreline of a headerPipe()/tube() part in bike-root space (as built: no explode, rest pose) */
function rootPath(b, partId) {
  const p = b.partById.get(partId); if (!p) return [];
  b.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
  const found = [];
  p.object.traverse((o) => { if (Array.isArray(o.userData.path) && o.userData.path.length >= 2) found.push(o); });
  const leaf = found.find((o) => !found.some((q) => q !== o && q.parent === o)) || found[0];
  if (!leaf) return [];
  const m = new THREE.Matrix4().multiplyMatrices(inv, leaf.matrixWorld);
  return leaf.userData.path.map((q) => (q.isVector3 ? q.clone() : V(q[0], q[1], q[2] ?? 0)).applyMatrix4(m));
}

const infoOf = (choice, extra = {}) => ({
  desc: [choice.label, choice.brand && `${choice.brand}${choice.model ? ` — ${choice.model}` : ''}`].filter(Boolean).join('. '),
  source: choice.source, aftermarket: !choice.oem, ...extra,
});

/**
 * @param {object} c build context (b, mat, refs, K, colorIndex …) after finalize()
 * @returns {object} model.slots
 */
export function buildSlots(c) {
  const { b, mat } = c;
  const slots = {};
  const ex = c.refs?.exhaust;

  // ════════════════ EXHAUST ════════════════
  if (ex) {
    const hdrA = rootPath(b, 'exhaust_header_right'); // upper pipe, right port → slip joint A
    const hdrB = rootPath(b, 'exhaust_header_left');  // lower pipe, left port → slip joint B
    const linkPaths = { right: smooth(ex.links.right, 24), left: smooth(ex.links.left, 40) };
    const can = (side) => {
      const s = side === 'left' ? -1 : 1;
      const tip = ex.sil[side].inlet.clone();                    // end of the stock link pipe = silencer inlet stub tip
      const flow = V(-Math.cos(CAN_TOE) * Math.cos(CAN_PITCH), Math.sin(CAN_PITCH), s * Math.sin(CAN_TOE)).normalize();
      const stockLen = ex.SIL.len + ex.SIL.dia * (0.55 + 0.42) + 0.05; // body + front cone + rear cone + inlet stub
      return {
        side,
        headerExit: { pos: tip.clone(), dir: flow.clone() },
        canMount: { pos: tip.clone().addScaledVector(flow, 0.22), dir: flow.clone(), up: V(0, 1, 0), length: stockLen, od: ex.SIL.dia, hanger: ex.hangers[side === 'left' ? 0 : 1].clone() },
        stockNodes: [`silencer_${side}`],
      };
    };
    // 2-into-1 Y link: leg A (upper header) and leg B (lower header) clamp onto the stock slip joints and merge
    // behind the airbox; the trunk arrives at the right silencer position along the stock link's end tangent
    const tipR = ex.sil.right.inlet, fwdR = ex.sil.right.fwd;
    // merge point just ahead of the can sleeve, outboard of the airbox (z ≥ 0.098 + pipe radius)
    const M = V(0.352, 0.716, 0.12);
    const yLegA = smooth([ex.slip.right.clone().add(V(0.006, 0, 0)), V(0.385, 0.699, 0.108), M], 12);
    const yLegB = smooth([ex.slip.left.clone().add(V(0.006, 0, 0)), V(0.39, 0.654, 0.096), V(0.368, 0.684, 0.114), M], 16);
    const yTrunk = smooth([M, tipR.clone().addScaledVector(fwdR, 0.03).add(V(0, -0.002, 0.001)), tipR.clone().addScaledVector(fwdR, -0.012)], 12);
    const exhaust = {
      side: 'both',
      cans: [can('right'), can('left')],
      headerNodes: ['exhaust_header_right', 'exhaust_header_left', 'heat_shield_front', 'exhaust_clamps'],
      linkNodes: ['exhaust_link_pipes'],
      // the generic generator (if apply() is ever bypassed) gets the Y as the right "link" so a 2-into-1 re-route
      // connects both headers; the left link is the stock crossover
      headerPaths: [
        hdrA.length > 1 && { partId: 'exhaust_header_right', points: hdrA, kind: 'header', side: 'right' },
        hdrB.length > 1 && { partId: 'exhaust_header_left', points: hdrB, kind: 'header', side: 'right' },
        { partId: 'exhaust_link_pipes', points: [...yLegB, ...yTrunk.slice(1)], kind: 'link', side: 'right' },
        { partId: 'exhaust_link_pipes', points: linkPaths.left, kind: 'link', side: 'left' },
      ].filter(Boolean),
      ports: ex.ports.map((p) => ({ pos: p.pos.clone(), dir: p.dir.clone() })),
      slipJoints: { A: ex.slip.right.clone(), B: ex.slip.left.clone() },
      yLink: { legA: yLegA, legB: yLegB, trunk: yTrunk },
      stockLinks: linkPaths,
      apply: (opt, ctx) => applyExhaust(b, exhaust, { hdrA, hdrB, ex }, opt, ctx),
    };
    exhaust.headerExit = exhaust.cans[0].headerExit;
    exhaust.canMount = exhaust.cans[0].canMount;
    exhaust.stockNodes = exhaust.cans.flatMap((k) => k.stockNodes);
    slots.exhaust = exhaust;
  }

  // ════════════════ RIMS ════════════════
  // The rim bodies share mat.rim, a material memoised per colour scheme across builds: swap the mesh material
  // instead of editing it, so another model of the same scheme never inherits a finish.
  const rimMeshes = [];
  for (const id of ['front_rim', 'rear_rim']) b.partById.get(id)?.object.traverse((o) => { if (o.isMesh && o.material === mat.rim) rimMeshes.push(o); });
  slots.rims = {
    frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'],
    setRimFinish(finish) {
      const oem = !finish || finish.id === 'oem' || !finish.hex;
      const m = oem ? mat.rim : rimMaterial(finish);
      for (const o of rimMeshes) o.material = m;
      for (const id of ['front_rim', 'rear_rim']) {
        const p = b.partById.get(id); if (!p) continue;
        if (oem) delete p.info.finish; else p.info.finish = `${finish.label} (aftermarket finish; OEM ${mat.dark ? 'silver' : 'gold anodised'})`;
      }
    },
  };

  // ════════════════ TYRES ════════════════
  // stock tyres come from spokeWheel(): tire({ size, knobby, knobPattern:'trail', rimWidth: rim + 6 mm }) on the
  // 21 × 1.85 / 17 × 2.50 rims the model carries — regenerate the same way so the bead sits on the same rim.
  const RIM_W = { front: 1.85, rear: 2.5 };
  const OEM_TYRE = { front: '44711-MN9-013 TIRE FRONT (BS) 90/90-21 54S (Dunlop: 44711-MN9-015)', rear: '42711-MN9-013 TIRE REAR (BS) 120/90-17 64S' };
  const tyreState = new Map();
  const restoreTyre = (id) => {
    const s = tyreState.get(id); if (!s) return;
    const p = b.partById.get(id);
    p.object.geometry.dispose();
    p.object.geometry = s.geo;
    p.name = s.name; p.info = s.info;
    tyreState.delete(id);
  };
  const swapTyre = (which, spec) => {
    const id = `${which}_tire`, p = b.partById.get(id);
    if (!p || !p.object.isMesh) return;
    restoreTyre(id);
    const full = which === 'front' ? spec.front : spec.rear;
    const size = String(full).split(' ')[0];
    const t = tirePrim({ size, knobby: true, knobPattern: spec.knobPattern || 'trail', rimWidth: RIM_W[which] * 0.0254 + 0.006, material: p.object.material });
    t.updateMatrix(); p.object.updateMatrix();
    const geo = t.geometry.clone().applyMatrix4(new THREE.Matrix4().copy(p.object.matrix).invert().multiply(t.matrix));
    t.geometry.dispose();
    tyreState.set(id, { geo: p.object.geometry, name: p.name, info: p.info });
    p.object.geometry = geo;
    const W = which === 'front' ? 'Front' : 'Rear';
    p.name = `${W} tyre ${size} (${spec.brand} ${spec.model})`;
    geo.computeBoundingBox();
    const od = Math.round(Math.max(geo.boundingBox.max.x - geo.boundingBox.min.x, geo.boundingBox.max.y - geo.boundingBox.min.y) * 1000);
    p.info = {
      desc: `${spec.brand} ${spec.model} — ${spec.category || 'aftermarket tyre'}, ${full}, tube type on the stock ${which === 'front' ? '21-inch' : '17-inch'} rim.`,
      material: 'Rubber compound, nylon carcass', massKg: which === 'front' ? 4.0 : 6.0,
      spec: `${full} — Ø${od} mm${spec.street === false ? ' · not road legal' : ''}`,
      source: spec.source, aftermarket: true, replaces: OEM_TYRE[which],
    };
  };
  slots.tyres = {
    frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire', frontRimWidth: RIM_W.front, rearRimWidth: RIM_W.rear,
    setTyre(spec) {
      if (!spec || spec.id === 'oem') { restoreTyre('front_tire'); restoreTyre('rear_tire'); return; }
      swapTyre('front', spec); swapTyre('rear', spec);
    },
  };

  // ════════════════ ACCESSORIES ════════════════
  slots.accessories = {
    handguards: { partIds: ['handguard_left', 'handguard_right'], grips: { left: 'grip_left', right: 'throttle_grip' }, attach: (choice) => attachHandguards(c, choice) },
    skid: { partIds: ['skid_plate'], attach: (choice) => attachBashPlate(c, choice) },
    rack: { partIds: ['rear_rack'], attach: (choice) => attachRack(c, choice) },
    tank: { partIds: ['fuel_tank', 'fuel_cap'], attach: (choice) => attachTank(c, choice) },
    seat: 'seat',
  };
  return slots;
}

// ════════════════ exhaust placement ════════════════
function canFrame(flow, side) {
  const X = flow.clone().normalize();
  const Y = V(0, 1, 0).addScaledVector(X, -X.y).normalize();
  const Z = V().crossVectors(X, Y);
  const outward = side === 'left' ? -1 : 1;
  return { q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), badgeSign: Math.sign(Z.z || 1) === outward ? 1 : -1, X, Y, Z };
}

/** flat strap from the can's strap band up to the stock silencer hanger on the seat rail (+ rubber grommet) */
function hangerBracket(from, to) {
  const g = new THREE.Group(); g.name = 'hangerBracket';
  const d = to.clone().sub(from), L = d.length();
  const strip = mesh(new THREE.BoxGeometry(0.022, L + 0.01, 0.004), bracketMat(), 'strip');
  strip.position.copy(from).addScaledVector(d, 0.5);
  strip.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  const grom = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 16).rotateX(Math.PI / 2), rubberMat(), 'grommet');
  grom.position.copy(to);
  const bt = bolt({ d: 0.006, len: 0.016, head: 'flange' }); bt.position.copy(to); bt.rotation.x = Math.PI / 2;
  g.add(strip, grom, bt);
  return g;
}

function placeCan(vis, k, { inlet = null, flow = null } = {}) {
  // The bay between the side cover's lip, the seat and the inner mudguard is made for the stock Ø100 can: a wider one runs
  // closer in behind the lip and a taller one drops a little towards the tail.
  const rad = vis.canister.od / 2, wide = Math.max(0, rad * (vis.canister.shape === 'oval' ? 0.74 : 1) - 0.05), tall = Math.max(0, rad - 0.05);
  const f = flow || k.headerExit.dir.clone().applyAxisAngle(V(0, 1, 0), (k.side === 'left' ? 1 : -1) * wide * 5).add(V(0, -4 * tall, 0)).normalize();
  const fr = canFrame(f, k.side);
  const cg = buildCanister(vis, { badgeSign: fr.badgeSign });
  // the generic strap tab points straight up into the seat on the NX — replace it with a bracket to the stock hanger
  for (const n of ['mountTab', 'mountBush']) { const o = cg.getObjectByName(n); if (o) { o.parent.remove(o); o.geometry?.dispose(); } }
  const origin = (inlet || k.headerExit.pos).clone().addScaledVector(f, -SLEEVE_OVERLAP);
  cg.quaternion.copy(fr.q); cg.position.copy(origin);
  const holder = new THREE.Group(); holder.name = `cfgCan_${k.side}`;
  holder.add(cg);
  // strap: the generator puts it at 32 % of the body; bracket from the strap's upper-inboard edge to the hanger
  const ud = cg.userData, xs = ud.x0 + (ud.x1 - ud.x0) * 0.32;
  const s = k.side === 'left' ? -1 : 1;
  const R = ud.bodyRadius;
  const strapPt = origin.clone().addScaledVector(fr.X, xs).addScaledVector(fr.Y, R * 0.8).add(V(0, 0, -s * R * 0.6)); // upper-inboard
  const hanger = k.canMount.hanger || V(strapPt.x, strapPt.y + 0.04, strapPt.z);
  holder.add(hangerBracket(strapPt, V(strapPt.x, hanger.y - 0.004, hanger.z)));
  return { holder, length: ud.length, origin, flow: f };
}

/** stock header centreline shifted outboard (+Z) by the extra radius of a fatter pipe, only behind the cylinder */
const STOCK_HDR_R = 0.0145;
function widenOut(path, r) {
  const k = Math.max(0, r - STOCK_HDR_R) + (r > STOCK_HDR_R ? 0.005 : 0);
  if (!k) return path.map((p) => p.clone());
  const ss = (a, c, x) => { const t = Math.min(1, Math.max(0, (x - a) / (c - a))); return t * t * (3 - 2 * t); };
  return path.map((p) => V(p.x, p.y, p.z + k * ss(0.41, 0.46, p.x) * (1 - ss(0.63, 0.7, p.x))));
}

function applyExhaust(b, slot, geo, opt, ctx) {
  const vis = ctx?.vis;
  if (!opt || !vis || vis.kind === 'stock') return { hide: [] };
  const { hdrA, hdrB } = geo;
  const label = opt.virtual ? opt.name : `${opt.brand} ${String(opt.model || '').split(/[(,]/)[0].trim()}`;
  const hdrR = vis.header.od / 2;
  const tint = vis.header.material === 'titanium' ? 'titanium' : 'stainless';
  const info = (spec, extra = {}) => ({ desc: `${opt.name}. ${opt.sound || ''}`.trim(), material: opt.materials || vis.canister.material, spec, source: opt.provenance, aftermarket: true, ...extra });
  const canSpec = `${Math.round(vis.canister.length * 1000)} mm × Ø${Math.round(vis.canister.od * 1000)} mm can · ${vis.canister.shape} · ${vis.endCap.type}${vis.endCap.discs ? ` (${vis.endCap.discs} discs)` : ''}`;
  const reg = (id, name, object, ref, spec, extra) => {
    const r = b.partById.get(ref);
    ctx.register({ id, name, group: 'exhaust', object, parent: b.root, explode: r?.explode || [-0.2, 0.15, 0.45], explodeDelay: r?.explodeDelay ?? 0.1, info: info(spec, extra) });
  };
  const hide = [];
  const notes = [];
  const [R, L] = slot.cans[0].side === 'right' ? slot.cans : [slot.cans[1], slot.cans[0]];

  // ── straight (virtual reference): the two link pipes simply continue rearwards, open ──
  if (vis.kind === 'straight') {
    const g = new THREE.Group();
    for (const k of [R, L]) {
      const a = k.headerExit.pos, d = k.headerExit.dir;
      g.add(pipeAlong([a.clone().addScaledVector(d, -0.02), a.clone().addScaledVector(d, 0.22)], 0.0145 * 1.12, { tintFrom: 0.45, name: `straight_${k.side}` }));
    }
    reg('am_exhaust_straight', 'Open pipes (virtual reference, no silencers)', g, 'silencer_right', 'Ø32 mm open pipes on both link pipes', { replaces: '18310-MW2-780 / 18410-MW2-780' });
    hide.push('silencer_right', 'silencer_left');
    return { hide, notes };
  }

  const fullHeaders = vis.kind === 'header' || vis.kind === 'full';
  if (fullHeaders) {
    if (hdrA.length < 2 || hdrB.length < 2) notes.push('stock header routing missing: headers not re-drawn');
    else {
      const g = new THREE.Group();
      // pipes fatter than the stock Ø29 move outboard by the extra radius along the run behind the barrel, where
      // they pass the frame's rear down tube and the airbox (the side cover is moulded out over them)
      const pA = widenOut(hdrA, hdrR), pB = widenOut(hdrB, hdrR);
      g.add(pipeAlong(pA, hdrR, { tint, name: 'header_A' }));
      g.add(pipeAlong(pB, hdrR, { tint, name: 'header_B' }));
      g.userData.paths = [{ points: pA, r: hdrR }, { points: pB, r: hdrR }];
      reg('am_exhaust_header', `${label} — header pipes A / B`, g, 'exhaust_header_right',
        `2 × Ø${Math.round(vis.header.od * 1000)} mm on the stock 2-into-2 routing`, { replaces: '18320-MN9-670 PIPE A + 18321-MN9-670 PIPE B' });
      hide.push('exhaust_header_right', 'exhaust_header_left');
      if (vis.kind === 'full') hide.push('heat_shield_front', 'exhaust_clamps');
    }
    if (vis.kind === 'header') return { hide, notes };
  }

  const twin = vis.silencers >= 2;
  if (twin) {
    for (const k of [R, L]) {
      const c = placeCan(vis, k);
      reg(`am_exhaust_can_${k.side === 'left' ? 'l' : 'r'}`, `${label} — silencer (${k.side})`, c.holder, `silencer_${k.side}`, canSpec,
        { replaces: k.side === 'left' ? '18410-MW2-780 MUFFLER COMP.,L.EX' : '18310-MW2-780 MUFFLER COMP.,R.EX' });
      hide.push(`silencer_${k.side}`);
    }
    if (vis.kind === 'full') {
      const g = new THREE.Group();
      g.add(pipeAlong(slot.stockLinks.right, hdrR * 0.95, { tint, tintFrom: 0.5, name: 'link_R' }));
      g.add(pipeAlong(slot.stockLinks.left, hdrR * 0.95, { tint, tintFrom: 0.5, name: 'link_L' }));
      reg('am_exhaust_link', `${label} — link pipes`, g, 'exhaust_link_pipes', 'twin link pipes on the stock routing');
      hide.push('exhaust_link_pipes');
    }
    return { hide: [...new Set(hide)], notes };
  }

  // ── single silencer on a twin-silencer bike: 2-into-1 Y link + right-hand can ──
  const Y = slot.yLink;
  const yg = new THREE.Group();
  const rY = Math.max(hdrR, 0.0165);
  yg.add(pipeAlong(Y.legA, rY, { tint, tintFrom: fullHeaders ? 0.5 : 0.35, name: 'legA' }));
  yg.add(pipeAlong(Y.legB, rY, { tint, tintFrom: fullHeaders ? 0.5 : 0.35, name: 'legB' }));
  yg.add(pipeAlong(Y.trunk, rY * 1.12, { tint, tintFrom: fullHeaders ? 0.6 : 0.45, name: 'trunk' }));
  // merge collar + slip-joint clamps on the two legs
  const ring = (p, d, r) => { const t = mesh(new THREE.TorusGeometry(r, 0.0032, 8, 28), bracketMat(), 'clamp'); t.position.copy(p); t.quaternion.setFromUnitVectors(V(0, 0, 1), d.clone().normalize()); return t; };
  for (const leg of [Y.legA, Y.legB]) yg.add(ring(leg[1], leg[2].clone().sub(leg[0]), rY + 0.003));
  reg('am_exhaust_link', `${label} — 2-into-1 link pipe`, yg, 'exhaust_link_pipes',
    `Y-piece: 2 × Ø${Math.round(rY * 2000)} mm legs on the header slip joints → Ø${Math.round(rY * 2240)} mm trunk to the right-hand can`, { replaces: 'link pipes welded to 18310-MW2-780 / 18410-MW2-780' });
  hide.push('exhaust_link_pipes', 'silencer_right', 'silencer_left');
  const c = placeCan(vis, R);
  reg('am_exhaust_can', `${label} — silencer (right)`, c.holder, 'silencer_right', `${canSpec} · 2-into-1, right-hand`,
    { replaces: '18310-MW2-780 + 18410-MW2-780 (both stock silencers)' });
  return { hide: [...new Set(hide)], notes };
}

// ════════════════ accessories ════════════════
// ── handguards ──────────────────────────────────────────────────────────────
// Bar ends from handlebar().userData.ends (handlebar space, 800 mm bar). The bar carries, from the end: grip
// 0–0.12, throttle housing 0.11–0.16, lever perch / master cylinder 0.17–0.23, switchgear 0.19–0.23 m — the
// inboard clamp of a wrap guard goes in the free gap at 0.16 m. Guard frame: +Z along the bar outward, +X forward.
function attachHandguards(c, choice) {
  const { b } = c;
  const vis = choice.visual;
  if (!vis || vis === 'none') return {};
  if (vis === 'hide') return { hide: ['handguard_left', 'handguard_right'] };
  const hbPart = b.partById.get('handlebar');
  const hb = hbPart?.object, ends = hb?.userData?.ends;
  if (!ends) return {};
  const style = vis === 'handguards-wrap' ? 'wrap' : 'open';
  const span = style === 'wrap' ? 0.15 : 0.16;
  hb.updateMatrix();
  const objects = [];
  for (const side of ['left', 'right']) {
    const e = ends[side]; if (!e) continue;
    const sgn = side === 'left' ? -1 : 1;
    const Z = e.dir.clone().normalize();
    const X = V(1, 0, 0).addScaledVector(Z, -Z.x).normalize();
    const Y = V(0, 1, 0).addScaledVector(Z, -Z.y).addScaledVector(X, -X.y).normalize();
    const g = handguard({ style, span, color: choice.color ?? 0x151515 });
    const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(e.pos.clone().addScaledVector(Z, -0.004));
    const inParent = new THREE.Matrix4().multiplyMatrices(hb.matrix, m);
    const holder = new THREE.Group(); holder.name = `handguard_${side}`;
    inParent.decompose(holder.position, holder.quaternion, holder.scale);
    holder.add(g);
    objects.push({
      id: `am_handguard_${side}`, name: `${choice.label} (${side})`, group: 'controls', object: holder,
      parent: hbPart.parentObject, explode: [0.12, 0.3, sgn * 0.3], explodeDelay: 0.12,
      info: infoOf(choice, {
        material: style === 'wrap' ? 'Aluminium backbone, polypropylene deflector' : 'Polypropylene deflector, nylon clamp',
        massKg: style === 'wrap' ? 0.45 : 0.18,
        spec: `bar-end + Ø22.2 mm clamp ${Math.round((span + 0.012) * 1000)} mm in from the bar end (between the throttle housing / grip and the ${side === 'left' ? 'clutch' : 'brake'} perch)`,
        replaces: side === 'left' ? '53185-MN9-000 GUARD,L.KNUCKLE (colour suffix per scheme)' : '53180-MN9-000 GUARD,R.KNUCKLE (colour suffix per scheme)',
      }),
    });
  }
  return { objects, hide: ['handguard_left', 'handguard_right'] };
}

// ── aluminium bash plate ────────────────────────────────────────────────────
// Stock 50351-MN9-000: 300 × 190 mm pan at y 0.245 under the crankcase (x 0.64–1.01) with a 58° front panel.
// Bike-specific alloy plates are wider (≈ 250 mm, over the cradle rails at z ±0.112) and longer to the rear
// (past the side-stand bracket at x 0.61); the front wrap stops at x ≈ 1.0 so the 90/90-21 tyre clears it at
// full 220 mm fork travel. Mounted on four cradle-rail clamps and a strap to the downtube junction.
/** foremost x of a part between two heights (bike space) */
function partFront(b, part, y0, y1) {
  b.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert(), v = V(); let x = -Infinity;
  part.object.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); if (v.y > y0 && v.y < y1) x = Math.max(x, v.x); } });
  return x;
}
function attachBashPlate(c, choice) {
  const vis = choice.visual;
  if (!vis || vis === 'none') return {};
  if (vis === 'hide') return { hide: ['skid_plate'] };
  const g = new THREE.Group(); g.name = 'nx650BashPlate';
  // the rear edge stops ahead of the stowed side stand, the front stays where the tyre clears it
  const stand = c.b.partById.get('sidestand'), x1 = 0.965, x0 = Math.max(0.625, stand ? partFront(c.b, stand, 0.24, 0.3) + 0.006 : 0);
  const L = x1 - x0, W = 0.25, rise = 0.11, cx = (x0 + x1) / 2, cy = 0.237;
  g.add(bashPlate({ length: L, width: W, frontRise: rise }));
  // front strap to the downtube junction (0.95, 0.33)
  const fx = L / 2 + rise * 0.45, fy = rise;
  const strap = mesh(new THREE.BoxGeometry(0.025, 0.004, 0.05), bracketMat(), 'frontStrap');
  const a = V(fx - 0.01, fy - 0.006, 0), d = V(0.955 - cx, 0.33 - cy, 0).sub(a);
  strap.geometry = new THREE.BoxGeometry(0.004, d.length(), 0.03);
  strap.position.copy(a).addScaledVector(d, 0.5); strap.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  g.add(strap);
  // cradle-rail clamps (rails at z ±0.112, bottom y ≈ 0.248)
  for (const x of [0.695 - cx, 0.875 - cx]) for (const s of [-1, 1]) {
    const tab = roundedBox(0.028, 0.03, 0.006, 0.002, { material: aluMat() });
    tab.position.set(x, 0.02, s * 0.107); g.add(tab);
    const bt = bolt({ d: 0.008, len: 0.012, head: 'flange' }); bt.position.set(x, 0.028, s * 0.111); bt.rotation.x = s * Math.PI / 2; g.add(bt);
  }
  g.position.set(cx, cy, 0);
  return {
    objects: [{ id: 'am_bash_plate', name: choice.label, group: 'bodywork', object: g, parent: c.b.root, explode: [0.05, -0.42, 0], explodeDelay: 0,
      info: infoOf(choice, { material: '5052 aluminium, 4.8 mm', massKg: 1.7, spec: `${Math.round(L * 1000)} × ${Math.round(W * 1000)} mm + ${Math.round(rise * 1000)} mm front wrap; 4 cradle clamps + downtube strap`, replaces: '50351-MN9-000 PLATE SKID' }) }],
    hide: ['skid_plate'],
  };
}

// ── rear carrier ────────────────────────────────────────────────────────────
// The RD02 left the factory WITH the alloy carrier / pillion grab (F-1600: 50310-MN9-000 R, 50320-MN9-000 L,
// 50313-MK5-000 cross pipe, 50315-MK5-000 base) — it is part of the stock model, so the OEM choice is a no-op.
function attachRack(c, choice) {
  const vis = choice.visual;
  if (!vis || vis === 'none') return {};
  if (vis === 'hide') return { hide: ['rear_rack'] };
  return { objects: [], hide: [] };
}

// ── 16 L tank (17510-MN9-872, 1990–91) ─────────────────────────────────────
// Clone of the stock tank scaled about its rear mount (bottom of the seat junction): the extra volume goes
// forward / up / out under the side cowls; the filler cap (17620-MN9-013) is re-seated on the new crown.
function attachTank(c, choice) {
  const { b } = c;
  if (choice.visual !== 'tank-scale') return choice.visual === 'hide' ? { hide: ['fuel_tank'] } : {};
  const tank = b.partById.get('fuel_tank'), cap = b.partById.get('fuel_cap');
  if (!tank) return {};
  const [sx, sy, sz] = choice.scale || [1.03, 1.08, 1.07];
  b.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
  const boxOf = (o, basePos) => {
    const box = new THREE.Box3();
    o.traverse((q) => { if (q.isMesh) { if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); box.union(q.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, q.matrixWorld))); } });
    return box.translate(basePos.clone().sub(o.position)); // as built (not exploded)
  };
  const tb = boxOf(tank.object, tank.basePos);
  const pivot = V(tb.min.x + 0.04, tb.min.y + 0.03, 0);
  // the growth fades out at the nose, where the fork legs swing past the tank at full lock
  const xF = tb.max.x, warp = (p) => {
    let n = Math.min(1, Math.max(0, (p.x - (xF - 0.13)) / 0.1)); n = 1 - n * n * (3 - 2 * n);
    return p.set(p.x + (p.x - pivot.x) * (sx - 1) * n, p.y + (p.y - pivot.y) * (sy - 1) * n, p.z * (1 + (sz - 1) * n));
  };
  const clone = (src) => { const k = src.clone(true); k.traverse((o) => { if (o.isMesh) o.geometry = o.geometry.clone(); }); return k; };
  const t = clone(tank.object);
  t.position.copy(tank.basePos); t.updateMatrixWorld(true);
  t.traverse((o) => { // t has no parent yet, so its world space is the bike root's
    if (!o.isMesh) return;
    const back = o.matrixWorld.clone().invert(), pos = o.geometry.attributes.position, v = V();
    for (let i = 0; i < pos.count; i++) { warp(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)).applyMatrix4(back); pos.setXYZ(i, v.x, v.y, v.z); }
    o.geometry.computeVertexNormals(); o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
  });
  const objects = [{ id: 'am_fuel_tank', name: choice.label, group: 'fuel', object: t, parent: b.root, explode: tank.explode, explodeDelay: tank.explodeDelay,
    info: infoOf(choice, { material: 'Pressed steel, painted (scheme colour)', massKg: 5.0, spec: `${choice.capacityL ?? 16} L (stock 13 L)`, partNo: '17510-MN9-872 (colour suffix per scheme)', fiche: 'F-1500 #7' }) }];
  const hide = ['fuel_tank'];
  if (cap) {
    const k = clone(cap.object);
    k.position.copy(cap.basePos);
    const cb = boxOf(cap.object, cap.basePos);
    const seat = V((cb.min.x + cb.max.x) / 2, cb.min.y, 0);
    k.position.add(warp(seat.clone()).sub(seat));
    objects.push({ id: 'am_fuel_cap', name: 'Fuel filler cap (re-used)', group: 'fuel', object: k, parent: b.root, explode: cap.explode, explodeDelay: cap.explodeDelay,
      info: { ...cap.info, desc: 'Stock filler cap (17620-MN9-013) on the 16 L tank neck.' } });
    hide.push('fuel_cap');
  }
  return { objects, hide };
}
