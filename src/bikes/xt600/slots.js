// Configurator SLOT CONTRACT for the XT600 (see ARCHITECTURE.md "Configurator & slots", src/config/slots.js).
// Declared here so the configurator does not have to guess from part names / geometry.
//
//   exhaust     the real stock routing (fuel.js: two downpipes → 2-into-1 collector → link pipe → slip joint at the
//               silencer), plus an apply() hook that fits slip-ons the way the XT600 kits do: the can hangs from
//               the right seat rail on its own bracket and a link adaptor joins it to the stock pipe at the slip
//               joint. The can line was fitted numerically against this model (src/bikes/xt600/slots.test.mjs):
//               clear of the side cover, seat rail, licence plate, indicator and pillion peg; inner face outboard
//               of the tyre, the swingarm and the caliper up to ~75 % rear travel (see the test for figures).
//   rims        gold-anodised Daido rims (pal.rim) → any finish on the two rim meshes only.
//   tyres       regenerated with the same tyre generator as the stock wheel (primitives.tire), ISO-correct size,
//               tread pattern from the option; same mesh/part, so the wheel rig, explode and picking are kept.
//   accessories handguards (OEM brush guards are on the stock model; Barkbusters-style wrap guards replace them),
//               skid (aluminium bash plate bolted under the Fire Red lower cradle 2KF-W2147, which stays),
//               rack (OEM sub-carrier 2KF-24830 from the DK/N/S chassis kit, on top of the stock carrier).
import * as THREE from 'three';
import { buildCanister, pipeAlong } from '../../core/aftermarket/exhaust.js';
import { exhaustVisualSpec } from '../../core/aftermarket/visual.js';
import { rimMaterial, bracketMat, exhaustMaterial, rubberMat } from '../../core/aftermarket/materials.js';
import { handguard, bashPlate } from '../../core/aftermarket/accessories.js';
import { tire as tirePrim, bentPath, tube, bentTube, mirrorZ } from '../../core/primitives.js';
import { M } from '../../core/materials.js';
import { V3, DEG } from './kit.js';

// ── fitted slip-on line (bike-root space) ────────────────────────────────────
// Outlet target and can axis: 18° up-swept, parallel to the centre plane, 177 mm off centre. Cans up to
// CAN_FIT_LEN (sleeve → outlet) end at the same outlet point beside the licence plate (as on the reference
// photos) and their inlet moves forward; longer cans slide back along the line instead, so their front stays
// clear of the side cover's lower edge and of the rear caliper.
export const CAN_OUTLET = V3(-0.39, 0.81, 0.177);
export const CAN_DIR = V3(-Math.cos(18 * DEG), Math.sin(18 * DEG), 0).normalize();
export const CAN_FIT_LEN = 0.53;
const ADAPTER_VIA = V3(0.27, 0.655, 0.115); // dips under the side cover's lower edge before stepping outboard

const v3 = (p) => (p?.isVector3 ? p.clone() : Array.isArray(p) ? V3(...p) : V3());

/** Orthonormal can frame (X = flow, Y ≈ up). badgeSign = +1 if the can's +Z already faces outboard. */
function canQuat(dir, side = 'right') {
  const X = dir.clone().normalize();
  const Y = V3(0, 1, 0).addScaledVector(X, -X.y).normalize();
  const Z = V3().crossVectors(X, Y);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  return { q, badgeSign: Math.sign(Z.z || 1) === (side === 'left' ? -1 : 1) ? 1 : -1 };
}

/** Closest point on a polyline. */
function closestOn(poly, p) {
  let best = null, bd = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], ab = poly[i].clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
    const q = a.clone().addScaledVector(ab, t), d = q.distanceTo(p);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

/** Vertices of a part in bike-root space. */
function partVerts(model, id) {
  const p = model.partById.get(id), out = []; if (!p) return out;
  model.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.root.matrixWorld).invert();
  p.object.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.push(V3().fromBufferAttribute(a, i).applyMatrix4(m)); });
  return out;
}

const ring = (r, tubeR, mat, name) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tubeR, 8, 28), mat); m.name = name; m.castShadow = true; return m; };
const box = (w, h, d, mat, name) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };

/** Flat bar from a to b (width w, thickness t), `normal` = flat-face normal hint. */
function flatBar(a, b, w, t, mat, normal = V3(1, 0, 0)) {
  const d = b.clone().sub(a), L = d.length(), Y = d.normalize();
  const Z = normal.clone().addScaledVector(Y, -normal.dot(Y)).normalize(), X = V3().crossVectors(Y, Z);
  const m = box(w, L, t, mat, 'bar');
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  m.position.copy(a).lerp(b, 0.5);
  return m;
}

// ═════════════════════════════════════════════════════════════════════════════
export function createSlots(K, ctl) {
  const { model, pal } = K;
  const G = K.exhaustGeom, F = K.frameGeom;
  const root = model.root;

  // ── EXHAUST ────────────────────────────────────────────────────────────────
  const headerPaths = [
    { partId: 'exhaust_header_left', kind: 'header', side: 'left', points: bentPath(G.downpipes[0], 0.038) },
    { partId: 'exhaust_header_right', kind: 'header', side: 'right', points: bentPath(G.downpipes[1], 0.038) },
    { partId: 'exhaust_collector', kind: 'link', side: 'right', points: bentPath(G.link, 0.06) },
  ];
  const stockCanInlet = G.sil0.clone();
  const exhaust = {
    side: 'right',
    headerExit: { pos: G.linkEnd.clone(), dir: G.silDir.clone() }, // slip joint: stock silencer slides over the link pipe here
    canMount: { pos: stockCanInlet, dir: G.silDir.clone(), up: V3(0, 1, 0), length: G.silLength, od: 0.124 }, // stock can (oval 124 × 92 mm)
    stockNodes: ['silencer', 'silencer_bracket'],
    headerNodes: ['exhaust_header_left', 'exhaust_header_right', 'exhaust_collector', 'exhaust_heat_shield'],
    linkNodes: [],
    headerPaths,
    headerPath: headerPaths[1].points,
    ports: G.ports.map((p) => ({ pos: p.pos.clone(), dir: p.dir.clone() })),
    aftermarketLine: { outlet: CAN_OUTLET.clone(), dir: CAN_DIR.clone(), fitLength: CAN_FIT_LEN },
    hangerRails: F ? [F.railR.map((p) => p.clone()), F.strutR.map((p) => p.clone())] : [],
    apply: (opt, ctx) => applyExhaust(opt, ctx),
  };
  exhaust.cans = [{ side: 'right', headerExit: exhaust.headerExit, canMount: exhaust.canMount, stockNodes: exhaust.stockNodes }];

  /** Place an aftermarket can on the fitted line; returns { holder, inlet, tabRoot, length }. */
  function placeCan(vis) {
    const { q, badgeSign } = canQuat(CAN_DIR, 'right');
    const can = buildCanister(vis, { badgeSign });
    const len = can.userData.length;
    const outlet = CAN_OUTLET.clone().addScaledVector(CAN_DIR, Math.max(0, len - CAN_FIT_LEN));
    const inlet = outlet.clone().addScaledVector(CAN_DIR, -len);
    can.quaternion.copy(q); can.position.copy(inlet);
    const holder = new THREE.Group(); holder.name = 'xt600_can'; holder.add(can);
    // mounting-tab hole (top of the strap) → bike-root space
    holder.updateMatrixWorld(true);
    const bush = can.getObjectByName('mountBush');
    let tab = null;
    if (bush) { bush.geometry.computeBoundingBox(); tab = bush.geometry.boundingBox.getCenter(V3()).applyMatrix4(bush.matrixWorld); }
    return { holder, inlet, tab, len, rp: Math.max(0.017, (vis.header.od / 2) * 1.04) };
  }

  /** Link adaptor: over the stock link-pipe end at the slip joint → into the can's inlet sleeve. */
  function adaptor(inlet) {
    const E = G.linkEnd.clone(), sd = G.silDir;
    const pts = new THREE.CatmullRomCurve3([E.clone().addScaledVector(sd, -0.035), E.clone().addScaledVector(sd, 0.045), ADAPTER_VIA.clone(),
      inlet.clone().addScaledVector(CAN_DIR, -0.07), inlet.clone().addScaledVector(CAN_DIR, 0.035)], false, 'centripetal').getPoints(48);
    const g = new THREE.Group(); g.name = 'xt600_link_adaptor';
    g.add(pipeAlong(pts, G.linkR + 0.0012, { tint: 'stainless', tintFrom: 0.42, tintLen: 1.2, name: 'adaptor' }));
    // spring-clamp band over each joint
    for (const [p, d] of [[E.clone().addScaledVector(sd, -0.02), sd], [inlet.clone().addScaledVector(CAN_DIR, 0.012), CAN_DIR]]) {
      const c = ring(G.linkR + 0.0042, 0.0024, exhaustMaterial('stainless-brushed'), 'jointClamp');
      c.quaternion.setFromUnitVectors(V3(0, 0, 1), d); c.position.copy(p); g.add(c);
    }
    return g;
  }

  /** Hanger: rubber-bushed flat bar from the right seat rail down/out to the can's mounting tab. */
  function hanger(tab) {
    if (!tab || !F) return null;
    const rail = closestOn(F.railR, tab), strut = closestOn(F.strutR, tab);
    const top = rail.distanceTo(tab) <= strut.distanceTo(tab) + 0.02 ? rail : strut;
    const r = top === rail ? F.railRadius : F.strutRadius;
    const g = new THREE.Group(); g.name = 'xt600_can_hanger';
    const mat = bracketMat();
    // the bar goes past the front of the rear indicator, not through it: the clamp moves along the rail until it does
    const lamp = new THREE.Box3().setFromPoints(partVerts(model, 'turn_signal_rear_right')).expandByScalar(0.004), q = V3();
    const blocked = (c) => { for (let i = 0; i <= 40; i++) { q.copy(c).lerp(tab, i / 40); if (lamp.min.x - 0.012 < q.x && q.x < lamp.max.x + 0.012 && q.y > lamp.min.y && q.y < lamp.max.y && q.z > lamp.min.z && q.z < lamp.max.z) return true; } return false; };
    if (top === rail && !lamp.isEmpty()) for (let k = 0; k < 30 && blocked(top); k++) top.copy(closestOn(F.railR, top.clone().add(V3(0.006, -0.002, 0))));
    const clampC = top.clone();
    const out = tab.clone().sub(clampC); out.x = 0; out.normalize();
    const a = clampC.clone().addScaledVector(out, r + 0.004);
    g.add(flatBar(a, tab, 0.024, 0.005, mat, V3(1, 0, 0)));
    // P-clamp round the frame tube
    const pc = ring(r + 0.003, 0.0028, mat, 'tubeClamp');
    pc.quaternion.setFromUnitVectors(V3(0, 0, 1), V3(1, 0, 0)); pc.position.copy(clampC); g.add(pc);
    // rubber bush + bolt at the can tab
    const bushM = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 18).rotateX(Math.PI / 2), rubberMat()); bushM.name = 'rubberBush';
    bushM.position.copy(tab); g.add(bushM);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.03, 6).rotateX(Math.PI / 2), M.zincBolt || M.steel); bolt.name = 'bolt';
    bolt.position.copy(tab); g.add(bolt);
    return g;
  }

  function headerSweep(vis) {
    const r = vis.header.od / 2, tint = vis.header.material === 'titanium' ? 'titanium' : 'stainless';
    const g = new THREE.Group(); g.name = 'xt600_header';
    headerPaths.forEach((p, i) => {
      const rr = p.kind === 'link' ? Math.max(G.linkR, r + 0.002) : r;
      g.add(pipeAlong(p.points, rr, { tint, tintFrom: p.kind === 'link' ? 0.45 : 0, tintLen: p.kind === 'link' ? 1.5 : 0.75, name: `${p.side}_${p.kind}` }));
    });
    // port flanges (stainless) on the two ports
    for (const p of G.ports) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.006, 24), exhaustMaterial('stainless-brushed')); f.name = 'flange';
      f.quaternion.setFromUnitVectors(V3(0, 1, 0), p.dir); f.position.copy(p.pos).addScaledVector(p.dir, 0.012); g.add(f);
    }
    return g;
  }

  function applyExhaust(opt, ctx) {
    const vis = ctx?.vis || (opt ? exhaustVisualSpec(opt, { bikeSilencers: 1 }) : null);
    if (!opt || !vis || vis.kind === 'stock') return { hide: [] };
    const reg = ctx.register;
    const label = opt.virtual ? `${opt.name}` : `${opt.brand} ${String(opt.model || '').split(/[(,]/)[0].trim()}`;
    const src = opt.provenance || opt.source || null;
    const hide = [], notes = [];
    const base = { desc: `${opt.name}. ${opt.sound || ''}`.trim(), source: src, aftermarket: true, brand: opt.brand, product: opt.model };
    if (vis.kind === 'header' || vis.kind === 'full') {
      reg({ id: 'am_exhaust_header', name: `${label} — header & link pipe`, group: 'exhaust', object: headerSweep(vis), parent: root,
        explode: [0.35, -0.12, 0.42], explodeDelay: 0.18,
        info: { ...base, material: vis.header.material === 'titanium' ? 'Titanium' : 'Stainless steel (heat-tinted)', spec: `twin Ø ${Math.round(vis.header.od * 1000)} mm downpipes → 2-into-1 → Ø ${Math.round(Math.max(G.linkR * 2, vis.header.od + 0.004) * 1000)} mm link, replaces 43F-14611` } });
      hide.push('exhaust_header_left', 'exhaust_header_right', 'exhaust_collector', 'exhaust_heat_shield');
      notes.push('header replaces the one-piece OEM pipe 43F-14611 (both downpipes + link); the clip-on OEM heat guard 34K-14628 is left off');
      if (vis.kind === 'header') return { hide, notes };
    }
    hide.push('silencer', 'silencer_bracket');
    if (vis.kind === 'straight') {
      const E = G.linkEnd.clone();
      const g = new THREE.Group(); g.name = 'xt600_open_pipe';
      g.add(pipeAlong([E.clone().addScaledVector(G.silDir, -0.03), E.clone().addScaledVector(G.silDir, 0.22)], G.linkR + 0.0012, { tintFrom: 0.45, name: 'openPipe' }));
      reg({ id: 'am_exhaust_straight', name: 'Open pipe (virtual reference)', group: 'exhaust', object: g, parent: root, explode: [-0.25, 0.1, 0.62], explodeDelay: 0.15,
        info: { ...base, material: 'Stainless steel', spec: 'no silencer: virtual reference only (not road legal)' } });
      return { hide, notes };
    }
    // slip-on (or the can of a full system)
    const c = placeCan(vis);
    reg({ id: 'am_exhaust_can', name: `${label} — silencer`, group: 'exhaust', object: c.holder, parent: root, explode: [-0.3, 0.12, 0.62], explodeDelay: 0.15,
      info: { ...base, material: opt.materials || vis.canister.material,
        spec: `${Math.round(vis.canister.length * 1000)} mm × Ø ${Math.round(vis.canister.od * 1000)}${vis.canister.minor ? `×${Math.round(vis.canister.minor * 1000)}` : ''} mm ${vis.canister.shape} can · ${vis.endCap.type}${vis.endCap.discs ? ` (${vis.endCap.discs} discs)` : ''}${vis.canister.estimated ? ' · size estimated' : ''}` } });
    reg({ id: 'am_exhaust_link', name: `${label} — link adaptor`, group: 'exhaust', object: adaptor(c.inlet), parent: root, explode: [-0.05, -0.08, 0.55], explodeDelay: 0.16,
      info: { ...base, desc: 'Link adaptor supplied with XT600 slip-on kits: slides over the OEM link pipe at the slip joint (OEM silencer gasket 34K-14714 position) and into the can sleeve.', material: 'Stainless steel', spec: `Ø ${Math.round((G.linkR + 0.0012) * 2000)} mm, 2 spring clamps` } });
    const h = hanger(c.tab);
    if (h) reg({ id: 'am_exhaust_hanger', name: `${label} — hanger bracket`, group: 'exhaust', object: h, parent: root, explode: [-0.3, 0.32, 0.5], explodeDelay: 0.14,
      info: { ...base, desc: 'Rubber-bushed hanger from the right seat rail to the can strap (replaces the OEM silencer bracket).', material: 'Steel, powder-coated; rubber bush', spec: 'P-clamp on the Ø 25 mm rail, M8' } });
    else notes.push('no frame rail found for the can hanger');
    return { hide, notes };
  }

  // ── RIMS ───────────────────────────────────────────────────────────────────
  const rimMeshes = ['front_rim', 'rear_rim'].map((id) => model.partById.get(id)).filter(Boolean).flatMap((p) => {
    const out = []; p.object.traverse((o) => { if (o.isMesh && o.material === pal.rim) out.push(o); }); return out;
  });
  const rimInfo0 = ['front_rim', 'rear_rim'].map((id) => { const p = model.partById.get(id); return p ? [p, { ...p.info }] : null; }).filter(Boolean);
  const rims = {
    frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'],
    setRimFinish(f) {
      const mat = f && f.id !== 'oem' && f.hex ? rimMaterial(f) : pal.rim;
      for (const m of rimMeshes) m.material = mat;
      for (const [p, info] of rimInfo0) {
        p.info = mat === pal.rim ? { ...info } : { ...info, desc: `${info.desc} — refinished: ${f.label}.`, material: `Aluminium alloy, ${f.label.toLowerCase()}`, finish: f.label };
      }
    },
  };

  // ── TYRES ──────────────────────────────────────────────────────────────────
  const tyreDefs = [['front_tire', 1.6], ['rear_tire', 2.5]].map(([id, rimW]) => {
    const p = model.partById.get(id); if (!p || !p.object.isMesh) return null;
    return { id, p, mesh: p.object, geo0: p.object.geometry, info0: { ...p.info }, rimW };
  }).filter(Boolean);
  const tyres = {
    frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire', frontRimWidth: 1.6, rearRimWidth: 2.5,
    setTyre(spec) {
      for (const d of tyreDefs) {
        if (d.mesh.geometry !== d.geo0) { d.mesh.geometry.dispose(); d.mesh.geometry = d.geo0; }
        d.p.info = { ...d.info0 };
        if (!spec || spec.id === 'oem') continue;
        const size = d.id === 'front_tire' ? spec.front : spec.rear;
        const t = tirePrim({ size: String(size).split(' ')[0], knobby: true, knobPattern: spec.knobPattern || 'dualsport', rimWidth: d.rimW * 0.0254 + 0.006, material: d.mesh.material });
        d.mesh.geometry = t.geometry;
        d.p.info = { ...d.info0, desc: `${spec.brand} ${spec.model} (${spec.category}) ${size} on the ${d.id === 'front_tire' ? '21 × 1.60' : '18 × 2.50'} rim.`, spec: `${size} — ${spec.brand} ${spec.model}`, source: spec.source || spec.provenance, partNo: undefined, oemName: undefined };
      }
    },
  };

  // ── ACCESSORIES ────────────────────────────────────────────────────────────
  const accessories = {
    handguards: {
      partIds: ['handguard_left', 'handguard_right'],
      grips: { left: 'grip_left', right: 'grip_right' },
      attach(choice) {
        if (choice.visual !== 'handguards-wrap') return { objects: [], hide: [] }; // OEM brush guards = the stock model's own
        const bar = ctl.barNode, e = ctl.barEnds?.right;
        if (!bar || !e) return { objects: [], hide: [] };
        // bar frame (barNode space): Z along the bar outward, X = bike forward projected, Y up
        root.updateMatrixWorld(true);
        const qBar = new THREE.Quaternion(); bar.getWorldQuaternion(qBar);
        const qRoot = new THREE.Quaternion(); root.getWorldQuaternion(qRoot);
        const toBar = qBar.clone().invert().multiply(qRoot); // root → bar-local rotation
        const Z = e.dir.clone().normalize();
        const X = V3(1, 0, 0).applyQuaternion(toBar); X.addScaledVector(Z, -X.dot(Z)).normalize();
        const Y = V3().crossVectors(Z, X);
        const right = handguard({ style: 'wrap', span: 0.16, color: choice.color ?? 0x141414 });
        right.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
        right.position.copy(e.pos).addScaledVector(Z, -0.006);
        const hr = new THREE.Group(); hr.name = 'wrapGuardR'; hr.add(right);
        const hl = mirrorZ(hr); hl.name = 'wrapGuardL';
        const info = (side) => ({ desc: `${choice.brand || ''} ${choice.model || ''} — aluminium backbone from the bar end round the lever to an inboard bar clamp, plastic deflector (${side}).`.trim(),
          material: 'Aluminium 6061 backbone, polypropylene deflector', spec: '7/8" (22 mm) bar, bar-end + clamp mount', source: choice.source, aftermarket: true });
        return {
          objects: [
            { id: 'am_handguard_right', name: `${choice.label} (right)`, group: 'controls', object: hr, parent: bar, explode: [0.45, 0.85, 0.42], explodeDelay: 0.08, info: info('right') },
            { id: 'am_handguard_left', name: `${choice.label} (left)`, group: 'controls', object: hl, parent: bar, explode: [0.45, 0.85, -0.42], explodeDelay: 0.08, info: info('left') },
          ],
          hide: ['handguard_left', 'handguard_right'],
        };
      },
    },
    skid: {
      partIds: [],
      attach(choice) {
        if (choice.visual !== 'skid-alu' || !F) return { objects: [], hide: [] };
        // under the bolt-on lower cradle: rails bottom at y ≈ 0.271, x 0.55–0.92, track ±0.066–0.088
        const rails = F.cradle.flat();
        const yBot = Math.min(...rails.map((p) => p.y - 0.0135), ...partVerts(model, 'lower_cradle').map((p) => p.y - 0.001)); // under the protector too
        const xs = rails.filter((p) => p.y < 0.33).map((p) => p.x);
        const x0 = Math.max(Math.min(...xs) + 0.01, 0.662) /* clear of the sidestand bracket */, x1 = Math.max(...xs) + 0.022;
        const len = x1 - x0, width = 0.246; // takes in both rails, front bends included
        const g = new THREE.Group(); g.name = 'xt600_bash_plate';
        const plate = bashPlate({ length: len, width, frontRise: 0.13 });
        plate.position.set((x0 + x1) / 2, yBot - 0.003, 0);
        g.add(plate);
        // four clamp brackets round the cradle rails (rail at the two cross-bar stations)
        const mat = bracketMat();
        for (const x of [0.7, 0.83]) for (const s of [-1, 1]) {
          const rp = closestOn(F.cradle[s < 0 ? 0 : 1], V3(x, 0.28, s * 0.07));
          const c = ring(0.0165, 0.0028, mat, 'railClamp'); c.quaternion.setFromUnitVectors(V3(0, 0, 1), V3(1, 0, 0)); c.position.copy(rp); g.add(c);
          const strap = box(0.018, Math.max(0.004, rp.y - yBot), 0.004, mat, 'clampStrap');
          strap.position.set(rp.x, (rp.y + yBot) / 2 - 0.004, rp.z + s * 0.016); g.add(strap);
        }
        return {
          objects: [{ id: 'am_bash_plate', name: choice.label, group: 'bodywork', object: g, parent: root, explode: [0.05, -0.55, 0], explodeDelay: 0.06,
            info: { desc: `${choice.brand || ''} — ${choice.model || ''}. Bolts under the OEM lower cradle / engine protector 2KF-W2147 (kept) and wraps up the front to shield the oil-filter cover and downpipes.`.trim(),
              material: '5052 aluminium, 5 mm', spec: `${Math.round(len * 1000)} × ${Math.round(width * 1000)} mm, 4 rail clamps`, source: choice.source, aftermarket: true } }],
          hide: [],
        };
      },
    },
    rack: {
      partIds: ['rear_rack'],
      attach(choice) {
        if (choice.visual !== 'rack-tube') return { objects: [], hide: [] };
        // OEM SUB CARRIER ASSY 2KF-24830 (fiche 0045 DK/N, 0049 S): flat platform bolted on top of the carrier
        // 33G-24850, for the document box 34L-21170 of those markets. Shape not in the fiche → drawn as a steel
        // tube frame with a pressed deck the size of the carrier top. It lies just above the carrier and the tail loop.
        const under = [...partVerts(model, 'rear_rack'), ...partVerts(model, 'subframe_rail_left'), ...partVerts(model, 'subframe_rail_right')].filter((p) => p.x < 0.01);
        const top = Math.max(...under.map((p) => p.y));
        const feet = [Math.max(...partVerts(model, 'rear_rack').map((p) => p.x)) - 0.018, Math.min(...partVerts(model, 'rear_rack').map((p) => p.x)) + 0.01];
        const footY = (x, z) => Math.max(...under.filter((p) => Math.abs(p.x - x) < 0.014 && Math.abs(p.z - z) < 0.014).map((p) => p.y), top - 0.06);
        const g = new THREE.Group(); g.name = 'xt600_sub_carrier';
        const mat = pal.rack || bracketMat();
        const y = top + 0.0095, w = 0.105, x0 = 0.0, x1 = -0.27;
        g.add(bentTube([V3(x0, y, w), V3(x1, y, w), V3(x1, y, -w), V3(x0, y, -w), V3(x0, y, w)].map((p) => p), 0.0075, { material: mat, bendRadius: 0.025 }));
        for (const x of [-0.07, -0.135, -0.2]) g.add(tube([V3(x, y, w), V3(x, y, -w)], 0.0055, { material: mat }));
        const deck = box(0.25, 0.003, 0.2, mat, 'deck'); deck.position.set((x0 + x1) / 2, y + 0.006, 0); g.add(deck);
        for (const x of feet) for (const s of [-1, 1]) { // from the carrier's own rail up to the frame
          const f = footY(x, s * 0.088) - 0.001, st = box(0.016, y - f, 0.016, mat, 'stand'); st.position.set(x, (y + f) / 2, s * 0.088); g.add(st);
        }
        return {
          objects: [{ id: 'am_sub_carrier', name: choice.label, group: 'bodywork', object: g, parent: root, explode: [-0.42, 1.25, 0], explodeDelay: 0.0,
            info: { desc: 'OEM sub carrier (Denmark / Norway / Sweden chassis kit) bolted on top of the carrier 33G-24850; carries the document box 34L-21170. Exact shape not in the fiche: drawn as a tube frame with a deck.',
              material: 'Steel, Yamaha Black', spec: '2KF-24830-00-00 · fiche 2KF-EUR87-0045 ref 02', partNo: '2KF-24830-00-00', oemName: 'SUB CARRIER ASSY', aftermarket: false } }],
          hide: ['rack_bag'],
        };
      },
    },
  };

  return { exhaust, rims, tyres, accessories };
}
