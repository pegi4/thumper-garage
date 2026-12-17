// ─────────────────────────────────────────────────────────────────────────────
// Branching exhaust / intake NETWORKS for the multi-cylinder (and graph-native) engines — the compiler from geometry
// to the waveguide graph run by multicyl.js (design: research/sounds/MULTI-CYLINDER-DESIGN.md §5–§6, §10).
//
//   networkOptions(bikeId)                → exhaust option list (same shape as exhausts.js exhaustOptions)
//   buildNetwork(engine, optionId, knobs) → graph exhaust spec { graph:1, branches, nodes, ports, outlets, meta }
//   buildIntakeNetwork(engine, id)        → graph intake spec (+ mouthGain, hissGain)
//   symmetricNetwork(engine, opts)        → test network: one identical pipe per cylinder, outlets together
//   GraphBuilder                           → small DSL used by the templates (and by tests)
//
// Two-strokes (Tomos, type '2T'): networks-2t.js (stock baffled silencers, expansion chambers from geometric parts).
// exhausts.js dispatches here for every bike that is not in its CATALOGUE, so the five single-cylinder bikes keep
// their old single-path networks untouched. All geometry here is EST unless tagged: no maker publishes header
// lengths, box volumes or silencer internals for these bikes (sources: research/<bike>/MODELING-SHEET.md,
// sound*.json, references/sound/EXHAUSTS.json, MULTI-CYLINDER-DESIGN.md §5.4).
// ─────────────────────────────────────────────────────────────────────────────
import { ductLoss } from '../exhausts.js';
// F 900 XR and FZ6: bike-specific networks + real aftermarket rows live in networks-multi.js (used at call time only,
// so the import cycle networks.js ⇄ networks-multi.js is safe)
import { hasMultiNetwork, multiNetworkOptions, buildMultiNetwork, multiIntakeOptions, buildMultiIntake } from './networks-multi.js';
// SX 125 and SM 610 i.e. (single-cylinder sound-only bikes): option tables + compilers in networks-singles.js (no import cycle:
// GraphBuilder is passed in at call time)
import { SINGLES, singleOptions, buildSingle, singleIntakeOptions, buildSingleIntake } from './networks-singles.js';
// Tomos two-strokes (stock baffled silencers, expansion chambers): networks-2t.js (GraphBuilder passed in at call time)
import { TWO_STROKES, twoStrokeOptions, buildTwoStroke, twoStrokeIntakeOptions, buildTwoStrokeIntake } from './networks-2t.js';

const MM = 0.001;
const L_PIPE = { g: 0.995, k: 0.25, fc: 2600 };
const PACK_RZ = 2;

/** DSL: nodes, ports, outlets, branches (segments + 2-port junctions between them) */
export class GraphBuilder {
  constructor(meta = {}) { this.g = { graph: 1, branches: [], nodes: [], ports: [], outlets: [], meta: Object.assign({ assumptions: [] }, meta) }; this.hot = true; }
  node(type = 'kl', o = {}) { this.g.nodes.push(Object.assign({ type }, o)); return { node: this.g.nodes.length - 1 }; }
  port(cyl, share = 1) { this.g.ports.push({ cyl, share }); return { port: this.g.ports.length - 1 }; }
  outlet(dMm, src = 0) { this.g.outlets.push({ d: dMm * MM, src }); return { outlet: this.g.outlets.length - 1 }; }
  /** parts: [{ L (m), d (mm), role, lined?, loss?, j? (junction BEFORE this part: {type:…}) }] */
  branch(start, end, parts, o = {}) {
    const segs = [], junc = [];
    parts.forEach((p, i) => {
      if (i > 0) junc.push(p.j || { type: 'kl' });
      segs.push({ L: Math.max(0.014, p.L), d: p.d * MM, role: p.role || '', loss: p.loss ? { ...p.loss } : null, lined: p.lined || 0 });
    });
    const b = { segs, junc, start, end };
    if (o.popJ != null) b.popJ = o.popJ;
    if (o.balance) b.balance = true;
    if (o.muffler0 != null) b.muffler0 = o.muffler0;
    if (o.role) b.role = o.role;
    this.g.branches.push(b);
    return this.g.branches.length - 1;
  }
  note(s) { this.g.meta.assumptions.push(s); return this; }
  /** physical per-pass duct losses (exhausts.js ductLoss) for every segment without an explicit (CAL) loss */
  done() {
    for (const b of this.g.branches) {
      let x = 0;
      for (const s of b.segs) {
        s.x0 = x; x += s.L;
        if (s.loss) { delete s.lined; continue; }
        if (!this.hot) { s.loss = { ...L_PIPE }; delete s.lined; continue; }
        const T = /header|primary|secondary|link|collector|cat|balance/.test(s.role) ? 650 : 500;
        s.loss = ductLoss(s.L, s.d, T, s.lined || 0); delete s.lined;
      }
      b.length = x;
      if (b.muffler0 == null) { const k = b.segs.findIndex((s) => !/header|primary|secondary|link|collector|balance/.test(s.role)); b.muffler0 = k < 0 ? b.segs.length : k; }
    }
    return this.g;
  }
}

// ── templates ────────────────────────────────────────────────────────────────
/** header from a port, split at 35 % so the afterfire source sits inside it (popJ = 0) */
export function header(L, dMm, role = 'header') { return [{ L: L * 0.35, d: dMm, role }, { L: L * 0.65, d: dMm, role }]; }
/** catalyst can: cone in, monolith (catalyst 2-port), cone out. EST: 400 cpsi (d_h ≈ 1.0 mm), open area 0.8 */
export function catalyst(faceMm, LcM = 0.08, inD = 46) {
  return [
    { L: 0.03, d: (faceMm + inD) / 2, role: 'cat' },
    { L: LcM / 2, d: faceMm, role: 'cat' },
    { L: LcM / 2, d: faceMm, role: 'cat', j: { type: 'catalyst', faceD: faceMm * MM, Lc: LcM, dh: 1.0, open: 0.8 } },
    { L: 0.03, d: (faceMm + inD) / 2, role: 'cat' },
  ];
}
/** reflective multi-chamber can (as exhausts.js mkMuffler 'baffled'): inlet tube, nCh chambers linked by tubes, tail */
export function reflectiveCan(LcM, DcMm, inMm, tubeMm, tailMm, nCh = 3, lined = 0.4) {
  const frac = nCh === 3 ? [0.30, 0.40, 0.30] : nCh === 2 ? [0.55, 0.45] : [1];
  const out = [{ L: 0.08, d: Math.min(inMm + 4, 52), role: 'tube' }];
  for (let i = 0; i < nCh; i++) {
    out.push({ L: LcM * frac[i] - 0.03, d: DcMm, role: 'chamber', lined });
    if (i < nCh - 1) out.push({ L: 0.12, d: tubeMm, role: 'tube' });
  }
  out.push({ L: 0.09, d: tailMm, role: 'tail' });
  return out;
}
/** absorptive straight-through can (as exhausts.js 'straight-through'): perforated core, packed shell as lossy volumes */
export function straightCan(LcM, DcMm, coreMm, outMm) {
  const shellV = Math.max(0.3e-3, Math.PI / 4 * ((DcMm * MM) ** 2 - (coreMm * MM) ** 2) * LcM);
  const packLoss = { g: 0.99, k: 0.55, fc: 500, cal: true };
  const out = [{ L: 0.04, d: coreMm, role: 'core' }];
  for (let i = 0; i < 3; i++) out.push({ L: (LcM - 0.06) / 3, d: coreMm, role: 'core', loss: packLoss, j: i === 0 ? { type: 'kl' } : { type: 'volume', V: shellV * 0.5 * 0.35, rz: PACK_RZ } });
  if (Math.abs(outMm - coreMm) > 3) out.push({ L: 0.03, d: outMm, role: 'tail' });
  return out;
}

// ── per-bike networks ────────────────────────────────────────────────────────
// Each returns a GraphBuilder for { stock, decat, slipon, straight } variants. `v` = variant id suffix.
const NETS = {
  /** BMW F 900 XR: 2 headers → under-engine pre-silencer/cat box → link → underfloor RH silencer (fiche 18_1765). */
  f900xr(eng, v) {
    const G = new GraphBuilder({ name: 'BMW F 900 XR' });
    const pA = G.port(0), pB = G.port(1);
    const box = G.node('volume', { V: v === 'straight' ? 0.4e-3 : 2.0e-3 });
    // headers 2 × ~42 mm OD (ID 39.6), ~650 mm to the box (FICHE + PHOTO/EST ±80 mm); B 3 % longer (routing, EST)
    G.branch(pA, box, header(0.65, 39.6), { popJ: 0 });
    G.branch(pB, box, header(0.67, 39.6), { popJ: 0 });
    G.note('headers 2 × Ø39.6 ID, 0.65 / 0.67 m (EST ±0.08 m; B longer by routing, EST)');
    if (v === 'straight') {
      const o = G.outlet(47, 0);
      G.branch(box, o, [{ L: 0.3, d: 47, role: 'collector' }]);
      G.note('straight: collector box then open Ø47 pipe (virtual reference)');
      return G;
    }
    const o = G.outlet(v === 'slipon' ? 50 : 46, 0);
    const cat = v === 'decat' ? [{ L: 0.12, d: 50, role: 'link' }] : catalyst(90, 0.08, 47);
    const can = v === 'slipon' ? straightCan(0.40, 100, 48, 50) : reflectiveCan(0.51, 125, 47, 40, 46, 3, 0.4);
    G.branch(box, o, [...cat, { L: 0.45, d: 47, role: 'link' }, ...can]);
    G.note('pre-silencer/cat box 2.0 L (255 mm box, EST ±0.6 L), catalyst Ø90 × 80 mm 400 cpsi (EST), link Ø47 × 0.45 m');
    G.note(v === 'slipon' ? 'slip-on: absorptive straight-through can Ø100 × 400 mm, core Ø48 (template EST, VIRTUAL archetype)' : 'underfloor silencer 510 mm, Ø125 equivalent (≈ 6 L), 3 chambers, tail Ø46 (EST)');
    return G;
  },
  /** Yamaha FZ6 Fazer S1: 4-into-2-into-1 with a No.2–No.3 balance pipe, catalyst pipe, underseat shell box, 2 outlets. */
  fz6(eng, v) {
    const G = new GraphBuilder({ name: 'Yamaha FZ6 Fazer' });
    const pairing = eng.exhaustPairing || '14-23';
    const p = [G.port(0), G.port(1), G.port(2), G.port(3)]; // cylinders #1 #2 #3 #4 (numbered from the left)
    const mA = G.node('kl'), mB = G.node('kl'), coll = G.node('kl');
    const pair = pairing === '12-34' ? [mA, mA, mB, mB] : [mA, mB, mB, mA];
    // primaries OD 32 ± 3 (ID 29.6), port → 4→2 merge 0.45 ± 0.10 m: outer pipes (#1, #4) longer than the inner (EST)
    const Lp = [0.47, 0.43, 0.44, 0.48];
    const bal = G.node('kl'), bal3 = G.node('kl');
    // No.2 and No.3 primaries are split 0.15 m from the port by the balance pipe (Ø/L EST 20 × 80 mm)
    G.branch(p[0], pair[0], header(Lp[0], 29.6, 'primary'), { popJ: 0 });
    G.branch(p[1], bal, [{ L: 0.06, d: 29.6, role: 'primary' }, { L: 0.09, d: 29.6, role: 'primary' }], { popJ: 0 });
    G.branch(bal, pair[1], [{ L: Lp[1] - 0.15, d: 29.6, role: 'primary' }]);
    G.branch(p[2], bal3, [{ L: 0.06, d: 29.6, role: 'primary' }, { L: 0.09, d: 29.6, role: 'primary' }], { popJ: 0 });
    G.branch(bal3, pair[2], [{ L: Lp[2] - 0.15, d: 29.6, role: 'primary' }]);
    G.branch(p[3], pair[3], header(Lp[3], 29.6, 'primary'), { popJ: 0 });
    G.branch(bal, bal3, [{ L: 0.08, d: 20, role: 'balance' }], { balance: true });
    // secondaries OD 42 ± 4 (ID 39), 0.25 ± 0.08 m; B 4 % longer (EST)
    G.branch(mA, coll, [{ L: 0.25, d: 39, role: 'secondary' }]);
    G.branch(mB, coll, [{ L: 0.26, d: 39, role: 'secondary' }]);
    G.note(`4-2-1, pairing ${pairing} (NOT stated by Yamaha; EST default 1+4 / 2+3), primaries Ø29.6 ID × ${Lp.join('/')} m, balance pipe No.2–No.3 Ø20 × 80 mm, secondaries Ø39 × 0.25 / 0.26 m (all EST)`);
    if (v === 'straight') {
      const o = G.outlet(46, 0);
      G.branch(coll, o, [{ L: 0.5, d: 46, role: 'collector' }]);
      G.note('straight: collector then open Ø46 pipe (virtual reference)');
      return G;
    }
    const cat = v === 'decat' ? [{ L: 0.12, d: 46, role: 'link' }] : catalyst(80, 0.08, 46);
    if (v === 'slipon') {
      // twin underseat cans from one Y after the catalyst pipe (LeoVince / Two Brothers layout)
      const y = G.node('kl'), oA = G.outlet(45, 0), oB = G.outlet(45, 1);
      G.branch(coll, y, [{ L: 0.45, d: 46, role: 'link' }, ...cat, { L: 0.45, d: 46, role: 'link' }]);
      G.branch(y, oA, [{ L: 0.10, d: 40, role: 'link' }, ...straightCan(0.32, 90, 44, 45)]);
      G.branch(y, oB, [{ L: 0.10, d: 40, role: 'link' }, ...straightCan(0.32, 90, 44, 45)]);
      G.note('slip-on: twin absorptive straight-through underseat cans Ø90 × 320 mm from a Y (template EST, VIRTUAL archetype)');
      return G;
    }
    // underseat shell box 330 × 250 × 150 mm, 6–8 L (EST), split into 2 sub-volumes linked by a tube; 2 outlet stubs
    const v1 = G.node('volume', { V: 3.2e-3 }), v2 = G.node('volume', { V: 3.8e-3 });
    const oA = G.outlet(32, 0), oB = G.outlet(32, 1);
    G.branch(coll, v1, [{ L: 0.45, d: 46, role: 'link' }, ...cat, { L: 0.45, d: 46, role: 'link' }]);
    G.branch(v1, v2, [{ L: 0.14, d: 38, role: 'tube' }]);
    G.branch(v2, oA, [{ L: 0.12, d: 32, role: 'tail' }]);
    G.branch(v2, oB, [{ L: 0.12, d: 32, role: 'tail' }]);
    G.note('catalyst pipe Ø46 × ~1.0 m with Ø80 × 80 mm monolith (EST), shell box 3.2 L + 3.8 L linked by Ø38 tube, 2 outlet stubs Ø32 × 0.12 m (EST)');
    return G;
  },
  /** Aprilia SX 125 4T: 1-into-1, header → catalytic collector → upswept RH silencer (615 mm, E5). */
  sx125(eng, v) {
    const G = new GraphBuilder({ name: 'Aprilia SX 125' });
    const p = G.port(0);
    if (v === 'straight') { const o = G.outlet(28, 0); G.branch(p, o, header(0.8, 28)); return G.note('straight header (virtual reference)'); }
    const o = G.outlet(v === 'slipon' ? 35 : 26, 0);
    const cat = v === 'decat' ? [{ L: 0.12, d: 32, role: 'link' }] : catalyst(60, 0.06, 32);
    const can = v === 'slipon' ? straightCan(0.30, 80, 32, 35) : reflectiveCan(0.50, 92, 32, 30, 26, 3, 0.4);
    G.branch(p, o, [...header(0.6, 28), ...cat, { L: 0.25, d: 32, role: 'link' }, ...can], { popJ: 0 });
    return G.note('header Ø28 ID × 0.6 m (EST), catalytic collector Ø60 × 60 mm (EST), link Ø32 × 0.25 m, can 615 × Ø~95 mm (photo ±40) → 3 chambers Ø92, tail Ø26 (EST)');
  },
  /** Husqvarna SM 610 i.e.: 2 exhaust ports → LH/RH headers → Y pipe (O2 boss) → single high LEFT silencer with catalyst. */
  sm610(eng, v) {
    const G = new GraphBuilder({ name: 'Husqvarna SM 610 i.e.' });
    const pL = G.port(0, 0.5), pR = G.port(0, 0.5);
    const y = G.node('kl');
    G.branch(pL, y, header(0.40, 38), { popJ: 0 });
    G.branch(pR, y, header(0.42, 38));
    G.note('two exhaust ports of one cylinder: LH 8000A5251 / RH 8000A5252 headers Ø38 ID × 0.40 / 0.42 m (EST) into the Y pipe 8000A7907');
    if (v === 'straight') { const o = G.outlet(45, 0); G.branch(y, o, [{ L: 0.5, d: 45, role: 'link' }]); return G.note('straight: Y pipe into open air (virtual reference)'); }
    const o = G.outlet(v === 'slipon' ? 42 : 35, 0);
    const cat = v === 'decat' || v === 'slipon' ? [] : catalyst(80, 0.07, 45);
    const can = v === 'slipon' ? straightCan(0.40, 105, 45, 42) : reflectiveCan(0.515 - 0.1, 112, 45, 38, 35, 2, 0.4);
    G.branch(y, o, [{ L: 0.30, d: 45, role: 'link' }, ...cat, ...can]);
    return G.note(v === 'slipon' ? 'slip-on (cat in the OEM can is removed with it): straight-through Ø105 × 400 mm (template EST, VIRTUAL archetype)' : 'silencer 515 × 120 mm (photo ±25) with the catalyst inside (Euro 3): monolith Ø80 × 70 mm, 2 chambers Ø112, tail Ø35 (EST)');
  },
};

const VARIANTS = [
  { v: 'stock', name: 'Stock (OEM)', kind: 'stock', virtual: false, sound: '' },
  { v: 'decat', name: 'Stock with decat link (catalyst removed)', kind: 'decat', virtual: true, sound: 'Same silencer, catalyst element replaced by a straight pipe: louder, more bark (MULTI-CYLINDER-DESIGN §5.5).' },
  { v: 'slipon', name: 'Absorptive straight-through slip-on — archetype (VIRTUAL)', kind: 'slip-on', virtual: true, sound: 'Template can (no maker publishes can geometry): opens up the sub-firing orders and the rasp.' },
  { v: 'straight', name: 'Straight pipe (no silencer) — reference', kind: 'virtual', virtual: true, sound: 'Physics reference: the headers ending in open air. Illegal and extremely loud on a real bike.' },
];

export function hasNetwork(bikeId) { return !!NETS[bikeId] || TWO_STROKES.has(bikeId) || SINGLES.has(bikeId); } // SINGLES ⊇ sx125/sm610 (in NETS): only adds the Vitpilen

export function networkOptions(bikeId) {
  if (hasMultiNetwork(bikeId)) return multiNetworkOptions(bikeId);
  if (SINGLES.has(bikeId)) return singleOptions(bikeId);
  if (TWO_STROKES.has(bikeId)) return twoStrokeOptions(bikeId);
  if (!NETS[bikeId]) return [];
  return VARIANTS.map((x) => ({
    id: `${bikeId}-${x.v}`, name: x.name, brand: x.virtual ? '—' : 'OEM', model: x.v, kind: x.kind, type: x.kind,
    status: x.virtual ? 'virtual' : 'stock', virtual: x.virtual, confidence: 'low (geometry EST)', core: x.v === 'slipon' ? 'straight-through' : null,
    packing: null, sound: x.sound, materials: '', geometry: {}, geometryNotes: {},
    provenance: `src/audio/physical/networks.js · ${bikeId} · ${x.v} (MULTI-CYLINDER-DESIGN.md §5.4; geometry EST)`, urls: [], catalogueSim: null, knobs: {},
  }));
}

export function buildNetwork(eng, optionId, knobs = {}) {
  if (hasMultiNetwork(eng.id)) return buildMultiNetwork(eng, optionId, knobs);
  if (SINGLES.has(eng.id)) return buildSingle(GraphBuilder, eng, optionId, knobs);
  if (TWO_STROKES.has(eng.id)) return buildTwoStroke(GraphBuilder, eng, optionId, knobs);
  const bikeId = eng.id, opts = networkOptions(bikeId);
  const opt = opts.find((o) => o.id === optionId) || opts[0];
  const v = opt.id.slice(bikeId.length + 1);
  const G = NETS[bikeId](eng, v);
  const g = G.done();
  g.meta = Object.assign(g.meta, { optionId: opt.id, name: opt.name, brand: opt.brand, virtual: opt.virtual, core: opt.core, knobs, provenance: opt.provenance, catalogueSim: null });
  // route views for the lab's pipe drawing (port 0 and the first port of another cylinder / the second port)
  return g;
}

/** Intake: per-cylinder runner + throttle body → shared airbox (volume node) → filter → snorkel(s) → mouth(s). */
export function buildIntakeNetwork(eng, intakeId) {
  if (hasMultiNetwork(eng.id)) return buildMultiIntake(eng, intakeId);
  if (SINGLES.has(eng.id)) return buildSingleIntake(GraphBuilder, eng, intakeId);
  if (TWO_STROKES.has(eng.id)) return buildTwoStrokeIntake(GraphBuilder, eng, intakeId);
  const G = new GraphBuilder({ name: 'intake' }); G.hot = false;
  const N = Math.max(1, eng.cylinders | 0 || 1);
  const bores = (eng.throttle && eng.throttle.bores) || [eng.carb.boreMm];
  const AIR = { f900xr: 8, fz6: 8, sx125: 4, sm610: 7 }; // litres EST (MULTI-CYLINDER-DESIGN §6)
  const V = (AIR[eng.id] || 6) * 1e-3;
  const mouths = eng.id === 'f900xr' ? 2 : 1; // F 900: two snorkels L/R (fiche 13_1962)
  if (N === 1) {
    // single: the same chain as exhausts.js buildIntake, as one branch
    const d = bores[0], o = G.outlet(50, 2);
    G.branch(G.port(0), o, [
      { L: 0.18, d: Math.max(30, d - 2), role: 'runner' },
      { L: 0.08, d: d + 6, role: 'boot', j: { type: 'orifice', d, cd: 0.8, L: 0.02, throttle: true } },
      { L: 0.07, d: 90, role: 'plenum', j: { type: 'screen', open: 0.5 } },
      { L: 0.12, d: 50, role: 'snorkel', j: { type: 'volume', V } },
    ]);
  } else {
    const box = G.node('volume', { V, Kin: 0.6, Kout: 0.3 });
    for (let i = 0; i < N; i++) {
      const d = bores[Math.min(i, bores.length - 1)];
      G.branch(G.port(i), box, [
        { L: 0.10, d: d + 2, role: 'runner' },
        { L: 0.05, d: d + 8, role: 'boot', j: { type: 'orifice', d, cd: 0.8, L: 0.02, throttle: true } },
      ]);
    }
    for (let k = 0; k < mouths; k++) {
      const o = G.outlet(mouths > 1 ? 45 : 50, 2);
      G.branch(box, o, [{ L: 0.05, d: 90, role: 'filter' }, { L: 0.13, d: mouths > 1 ? 45 : 50, role: 'snorkel', j: { type: 'screen', open: 0.5 } }]);
    }
  }
  const g = G.done();
  g.mouthGain = 1; g.hissGain = 1;
  g.meta = { intakeId: intakeId || `${eng.id}-intake-stock`, name: 'Stock airbox', provenance: `src/audio/physical/networks.js · ${eng.id} intake (airbox ${(V * 1e3).toFixed(0)} L EST)` };
  return g;
}
export function networkIntakeOptions(bikeId) {
  if (hasMultiNetwork(bikeId)) return multiIntakeOptions(bikeId);
  if (SINGLES.has(bikeId)) return singleIntakeOptions(bikeId);
  if (TWO_STROKES.has(bikeId)) return twoStrokeIntakeOptions(bikeId);
  if (!NETS[bikeId]) return [];
  return [{ id: `${bikeId}-intake-stock`, name: 'Stock airbox', sound: '', jetting: 0, sim: {}, provenance: `src/audio/physical/networks.js · ${bikeId}` }];
}

/**
 * Test / contrast network: one identical header + can per cylinder, every outlet at the same point (no cross-talk
 * between cylinders), so the outlet sum is the pure firing comb C(k) of MULTI-CYLINDER-DESIGN §4.1.
 */
export function symmetricNetwork(eng, { L = 0.6, d = 38, merged = false } = {}) {
  const N = Math.max(1, eng.cylinders | 0 || 1);
  const G = new GraphBuilder({ name: merged ? `symmetric ${N}-into-1` : `${N} separate identical pipes` });
  if (merged) {
    const m = G.node('kl'), o = G.outlet(d * 1.3, 0);
    for (let i = 0; i < N; i++) G.branch(G.port(i), m, header(L, d), { popJ: 0 });
    G.branch(m, o, [{ L: 0.4, d: d * 1.3, role: 'collector' }]);
  } else {
    for (let i = 0; i < N; i++) { const o = G.outlet(d, 0); G.branch(G.port(i), o, header(L, d), { popJ: 0 }); }
  }
  const g = G.done();
  g.meta = Object.assign(g.meta, { optionId: 'symmetric', name: g.meta.name, virtual: true });
  return g;
}
