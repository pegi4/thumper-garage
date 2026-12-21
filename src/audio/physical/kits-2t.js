// ─────────────────────────────────────────────────────────────────────────────
// TWO-STROKE ENGINE KITS (Tomos family): cylinder kits, carburettors and the factory restriction variants, applied to a
// compiled engine def before the exhaust / intake networks are built (config.js compileConfig({ kit })).
//
//   twoStrokeKits(bikeId)             → { cyl: [...], carb: [...], restrict: [...] } option lists (first = stock / default)
//   applyTwoStrokeKit(engine, kit)    → the same engine def, changed in place: kit = { cyl, carb, restrict } (ids; missing
//                                       or unknown ids = stock). Returns the engine. Records engine.kit = the resolved ids.
//   kitLabel(engine)                  → short text for file names / UI ('' for all-stock)
//
// Sources: research/tomos/sounds/TUNING-2T.json (cylinders, carbs, gearing; dealer listings 2026-12-17), research/tomos/
// automatic_a3/sound-tuning.json, TWO-STROKE-DESIGN.md §4 (port tables, A35 40 km/h fig. 21) and §15 (per-model sheet).
// No aftermarket cylinder publishes its port timing (TUNING-2T.json notPublished): every kit port map here is EST from the
// §4 rated-rpm table and says so. Geometry rules applied to every kit:
//   • same crankcase → the crankcase volume V_cc0 of the stock engine is kept, so the primary compression ratio rises with
//     the bore: ccr' = V_cc0 / (V_cc0 − V_d')                                                                           [D]
//   • chordal port widths scale with the bore (stock A35 EX 21 / TR 28 at B 38 → the kit ratio given per kit)          [EST]
//   • a kit without a printed window height opens to BDC (window = timing height)                                       [D]
//   • reciprocating mass ∝ B² (piston area), whine / torque reference ∝ V_d                                              [EST]
// Engines without kits (4T, D7) are returned unchanged.
// ─────────────────────────────────────────────────────────────────────────────

const E = 'estimated', C = 'community/dealer', F = 'oem-manual', D = 'derived';
const vd = (b, s) => Math.PI / 4 * b * b * s / 1000; // cc

// cylinder kits: { v, name, bore, cr, ex {dur, wRatio}, tr {dur, wRatio}, in {…}, limiter, redline, idle, abypK (idle screw × beyond the V_d law), ign, tags }
// limiter: NOT an ignition cut (Tomos ignitions have none, REALISM-OVERHAUL A1): it sets ign.floatRpm = max(the bike's
// float onset (7000 on the stock APN 6 / A35 magneto, realism-fix-1; 11 500 if none),
// limiter − 500), the contact-breaker float onset of twostroke.js (a race kit that revs higher is set up for it)
const KITS = {
  tomos_a35: {
    cyl: [
      { v: 'stock', name: 'Stock cylinder 38 mm, 50 cc (cast iron, WM-A35 port map)', src: `${F} WM-A35 p.38 fig. 20` },
      { v: 'airsal65', name: 'Airsal 44 mm 65 cc aluminium (A35 / A52)', bore: 44, cr: 10.5, ex: { dur: 168, w: 0.61 }, tr: { dur: 116, w: 0.80 }, inDur: 186, limiter: 10500, redline: 9000, idle: 2000, burn: 44,
        src: `${C} tomoshop.nl / mofakult (Airsal 44 mm, EUR 99.95, 2026-12-17); port map ${E} (TWO-STROKE-DESIGN §4: 8000 rpm class EX 170–180 / TR 115–122, softened for a street kit) ±8°; CR ${E} 10.5 ±1` },
      { v: 'alukit70', name: 'Alukit 45 mm 70 cc aluminium (A35 / A52)', bore: 45, cr: 11, ex: { dur: 176, w: 0.63 }, tr: { dur: 120, w: 0.82 }, inDur: 190, limiter: 11000, redline: 9500, idle: 2100, burn: 42,
        src: `${C} tomoshop.nl product page (45 mm, pin 12, 900 g); port map ${E} ±8° (§4 table, 8000–9000 rpm class); CR ${E} 11 ±1` },
      { v: 'parmakit70', name: 'Parmakit 45 mm 70 cc Nikasil (A35 / A52) — race kit', bore: 45, cr: 12, ex: { dur: 186, w: 0.66 }, tr: { dur: 126, w: 0.84 }, inDur: 196, limiter: 12500, redline: 11000, idle: 2300, burn: 38,
        src: `${C} mofakult.de (Parmakit 45 mm, aluminium Nikasil, pin 12); port map ${E} ±8° (§4 table, Cross Senior 9800 rpm class 185/125); CR ${E} 12 ±1` },
    ],
    carb: [
      { v: 'sha1412', name: "Dell'Orto SHA 14/12 (stock, 12 mm, MJ 53)", bore: 12, src: `${F} WM-A35` },
      { v: 'sha1515', name: "Dell'Orto SHA 15/15 (15 mm)", bore: 15, src: `${C} tomoshop.nl (sold as kits with the Airsal 65 cc)` },
      { v: 'sha1616', name: "Dell'Orto SHA 16/16 (16 mm)", bore: 16, src: `${C} tomoshop.nl (Airsal 65 cc kits)` },
      { v: 'phbg175', name: "Dell'Orto PHBG 17.5 (17.5 mm)", bore: 17.5, src: `${C} tomoshop.nl (Airsal 65 cc kits)` },
    ],
    restrict: [
      { v: '50', name: '50 km/h (WM-A35 port map 135 / 94 / 180°, 20° BTDC)', src: `${F} WM-A35 p.38 fig. 20` },
      { v: '40', name: '40 km/h factory version (ports 130 / 88 / 141°, Ø5 piston hole, 17° BTDC)', ports: { ex: 130, tr: 88, in: 141, hole: 5 }, ignDeg: 17,
        src: `${F} WM-A35 p.39 fig. 21 (EX 130 / TR 88 / IN 141°, single Ø5 hole in the piston skirt, ignition 17° BTDC)` },
      { v: '25', name: '25 km/h NL snorfiets (40 km/h cylinder, intake restrictor, Ø22 pipe, 26/33 sprockets)', ports: { ex: 130, tr: 88, in: 141, hole: 5 }, ignDeg: 17, intakeRestrictor: 6, exHeader: 22, exRestrictor: 10, rear: 33,
        src: `26/33 sprockets ${C} (tomoshop.nl sprocket info); 40 km/h port map ${F} (WM-A35 fig. 21) assumed for the snor cylinder (${E}); intake restrictor Ø6 ${E} (the A55 25 uses a 9 mm intake rubber with a 10 mm carb, TSI-RACSI ${F} for the A55); header Ø22 ${E} by analogy with the US A3 GM pipe (US-A3-ERM p.5 ${F} for the A3); exhaust restrictor washer Ø10 ${E}. CAL: with these the rolling road tops out near the 25 km/h class (target 25–30 km/h at ≈ 5300–6000 rpm)` },
    ],
  },
  tomos_apn6: {
    cyl: [
      { v: 'stock', name: 'Stock APN 6 cylinder 38 mm, 49 cc, CR 6.5 (port map EST)', src: `${F} TN-APN6 (38 × 43, CR 6.5); ports ${E} (A35 anchor)` },
      { v: 'apn6s', name: 'APN 6S / Alpino cylinder + head (CR 9, 1.8 kW @ 6000)', cr: 9, ex: { dur: 140, w: null }, tr: { dur: 100, w: null }, inDur: 136, limiter: 8000, redline: 7000, abypK: 1.28, specs: { powerKw: 1.8, powerRpm: 6000 },
        src: `${F} OM-APN6S-ALP p.7 (CR 9, 1.8 kW @ 6000); ports ${E} 140 / 100 (TWO-STROKE-DESIGN §15); idle screw abypK 1.28 CAL (tomos-round2: the CR 9 head's larger closed-throttle compression / pumping loss idled the APN 6S at 790–1300 rpm on the stock screw and stalled; × 1.28 → 1687–1691 rpm free idle (2 seeds, set 1700, lowest dip 897), no stall)` },
      { v: 'overbore42', name: 'Overbored 42 mm, 60 cc (stock cast-iron barrel bored, community)', bore: 42, keepWin: true, limiter: 7800, redline: 6800,
        src: `${C} slo-tech forum (APN 6 izpuh thread, "42 mm overbore"); same ports (a bored barrel keeps its port timing), CR rises with V_d at the stock head volume ${D}` },
      { v: 'airsal74', name: 'Airsal 47 mm 74 cc (4L / 14 / APN family)', bore: 47, cr: 10, ex: { dur: 160, w: 0.6 }, tr: { dur: 112, w: 0.8 }, inDur: 140, limiter: 9500, redline: 8200, idle: 1900, burn: 44,
        src: `${C} t14_t15 SOUND-TUNING (Airsal 74 cc on a 14 M, YouTube 654_KNxFoF4, link only); APN 6 fitment ${E} (same 38 × 43 crankcase family, §4.2 MODELING-PLAN); port map ${E} ±8° (§4 table, 6500–8000 rpm class); CR ${E} 10 ±1` },
    ],
    carb: [
      { v: 'bing12', name: 'Bing 1/12/346 (stock, 12 mm, MJ 60)', bore: 12, src: `${F} PC-APN6 / TN-APN6` },
      { v: 'bing14', name: 'Bing bored to 14 mm (community)', bore: 14, src: `${C} tomosforum wiki "Carburateur opboren naar 15mm" (4L / 14 Bing)` },
      { v: 'bing15', name: 'Bing bored to 15 mm (community)', bore: 15, src: `${C} tomosforum wiki "Carburateur opboren naar 15mm"` },
      { v: 'sha1616', name: "Dell'Orto SHA 16/16 (16 mm, swap)", bore: 16, src: `${E} (common swap; fitment not documented for the APN 6)` },
    ],
    // the APN 6 was homologated at 48 km/h only (TN-APN6); no restricted factory version is documented
    restrict: [{ v: '48', name: '48 km/h (the only documented APN 6 version, TN-APN6)', src: `${F} TN-APN6 p.2` }],
  },
};

export const TWO_STROKE_KIT_BIKES = new Set(Object.keys(KITS));

export function twoStrokeKits(bikeId) {
  const k = KITS[bikeId]; if (!k) return null;
  const pick = (arr) => arr.map((o) => ({ id: o.v, name: o.name, provenance: o.src }));
  return { cyl: pick(k.cyl), carb: pick(k.carb), restrict: pick(k.restrict) };
}

/** short label of the non-stock choices, e.g. 'airsal65+sha1616+r25' ('' when everything is stock) */
export function kitLabel(engine) {
  const k = engine && engine.kit; if (!k) return '';
  const t = KITS[engine.id]; if (!t) return '';
  const parts = [];
  if (k.cyl !== t.cyl[0].v) parts.push(k.cyl);
  if (k.carb !== t.carb[0].v) parts.push(k.carb);
  if (k.restrict !== t.restrict[0].v) parts.push('r' + k.restrict);
  return parts.join('+');
}

/** parse 'airsal65+sha1616+r25' (any order) into { cyl, carb, restrict } for a bike */
export function parseKit(bikeId, s) {
  const t = KITS[bikeId]; if (!t || !s) return {};
  const out = {};
  for (const p of String(s).split(/[+,]/).filter(Boolean)) {
    if (t.cyl.some((o) => o.v === p)) out.cyl = p;
    else if (t.carb.some((o) => o.v === p)) out.carb = p;
    else if (/^r?\d+$/.test(p) && t.restrict.some((o) => o.v === p.replace(/^r/, ''))) out.restrict = p.replace(/^r/, '');
  }
  return out;
}

export function applyTwoStrokeKit(e, kit) {
  const t = e && KITS[e.id];
  if (!t || !kit) return e;
  const cyl = t.cyl.find((o) => o.v === kit.cyl) || t.cyl[0];
  const carb = t.carb.find((o) => o.v === kit.carb) || t.carb[0];
  const rs = t.restrict.find((o) => o.v === kit.restrict) || t.restrict[0];
  e.kit = { cyl: cyl.v, carb: carb.v, restrict: rs.v };
  if (cyl === t.cyl[0] && carb === t.carb[0] && rs === t.restrict[0]) return e;
  const tags = e.tags || (e.tags = {});
  const B0 = e.bore, S = e.stroke, Vd0 = vd(B0, S);
  const ccr0 = (e.crankcase && e.crankcase.ccr) || 1.3, Vcc0 = ccr0 * Vd0 / (ccr0 - 1);
  const Vc0 = Vd0 / (e.cr - 1);
  const P = e.ports;
  // ── restriction variant of the STOCK cylinder (a kit cylinder replaces it) ──
  if (cyl === t.cyl[0] && rs.ports) {
    P.ex.dur = rs.ports.ex; P.tr.dur = rs.ports.tr;
    if (P.in) { P.in.dur = rs.ports.in; if (rs.ports.hole && P.in.window) { const a = Math.PI / 4 * rs.ports.hole * rs.ports.hole / 0.9; P.in.window = { n: 1, h: Math.sqrt(a), w: Math.sqrt(a) }; } }
    if (rs.ignDeg != null) e.ign = { type: e.ign.type || 'magneto', deg: rs.ignDeg, limiter: e.ign.limiter, system: e.ign.system };
    tags.restrict = rs.src;
  }
  // ── cylinder kit ──
  if (cyl !== t.cyl[0]) {
    const B = cyl.bore || B0, Vd = vd(B, S);
    if (cyl.cr) e.cr = cyl.cr;
    else if (B !== B0) e.cr = +((Vd + Vc0) / Vc0).toFixed(2);   // bored barrel, stock head: same clearance volume [D]
    e.bore = B;
    e.crankcase = Object.assign({}, e.crankcase, { ccr: +(Vcc0 / (Vcc0 - Vd)).toFixed(3) });
    if (!cyl.keepWin) {
      if (cyl.ex) { P.ex.dur = cyl.ex.dur; if (cyl.ex.w) P.ex.width = +(cyl.ex.w * B).toFixed(1); delete P.ex.height; }
      if (cyl.tr) { P.tr.dur = cyl.tr.dur; if (cyl.tr.w) P.tr.width = +(cyl.tr.w * B).toFixed(1); delete P.tr.height; }
      if (cyl.inDur && P.in) { P.in.dur = cyl.inDur; if (P.in.type !== 'piston') P.in.width = Math.max(P.in.width || 26, +(0.68 * B).toFixed(1)); else P.in.width = Math.max(P.in.width || 24, +(0.6 * B).toFixed(1)); }
    } else {
      // a bored barrel: same port windows, the chordal widths grow only with the larger circumference (≈ B/B0) [D]
      P.ex.width = +(P.ex.width * B / B0).toFixed(1); P.tr.width = +(P.tr.width * B / B0).toFixed(1);
    }
    if (cyl.limiter) { e.limiter = cyl.limiter; e.ign = Object.assign({}, e.ign, { floatRpm: Math.max(e.ign && e.ign.floatRpm > 0 ? e.ign.floatRpm : 11500, cyl.limiter - 500) }); }
    if (cyl.redline) e.redline = cyl.redline;
    if (cyl.idle) e.idle = cyl.idle;
    if (cyl.burn && e.cal) e.cal.burnDeg = cyl.burn;
    // the idle screw is set again for the new cylinder (realism-review 2026-12-18): the shut-throttle air (cal.abyp) scales
    // with the swept volume, so the idle charge per cc stays the same [D]. With the 49 cc screw the Airsal 74 / overbore 60 /
    // Airsal 65 kits starved at idle and stalled after a kick start (APN 6 + Airsal 74: 13 of 16 runs; the trim of
    // twostroke.js can only move the screw 0.6–1.6× and starts after 3 s shut)
    if (Vd !== Vd0 && e.cal && e.cal.abyp > 0) e.cal = Object.assign({}, e.cal, { abyp: e.cal.abyp * Vd / Vd0 });
    // a kit head with a different squish / CR needs the screw turned again beyond the V_d law (cyl.abypK, CAL per kit)
    if (cyl.abypK > 0 && e.cal && e.cal.abyp > 0) e.cal = Object.assign({}, e.cal, { abyp: e.cal.abyp * cyl.abypK });
    e.mRec = +(e.mRec * (B / B0) ** 2).toFixed(4);
    if (e.torquePeak) e.torquePeak = +(e.torquePeak * Vd / Vd0).toFixed(2);
    if (cyl.specs) { if (cyl.specs.powerKw) e.powerHp = cyl.specs.powerKw / 0.7457; if (cyl.specs.powerRpm) e.powerRpm = cyl.specs.powerRpm; }
    // a reed kit moves more air: the stock reed block stays (petal stop / stiffness unchanged), the window grows with B
    if (P.in && P.in.window && P.in.type !== 'piston') P.in.window = Object.assign({}, P.in.window, { w: +(P.in.window.w * B / B0).toFixed(1) });
    tags.kit = cyl.src;
  }
  // ── carburettor ──
  if (carb !== t.carb[0]) {
    e.carb = Object.assign({}, e.carb, { boreMm: carb.bore });
    e.throttle = Object.assign({}, e.throttle, { bores: [carb.bore] });
    tags.carb = carb.src;
  }
  // ── intake / exhaust restrictors and gearing of the restricted versions (apply with any cylinder: the restrictors are
  //    separate parts) ──
  if (rs.intakeRestrictor) e.intakeRestrictor = rs.intakeRestrictor;
  if (rs.exHeader) e.exHeader = rs.exHeader;
  if (rs.exRestrictor) e.exRestrictor = rs.exRestrictor;
  if (rs.rear && e.finalDrive && typeof e.finalDrive === 'object') e.finalDrive = Object.assign({}, e.finalDrive, { rear: rs.rear });
  if (rs !== t.restrict[0]) tags.restrict = rs.src;
  return e;
}
