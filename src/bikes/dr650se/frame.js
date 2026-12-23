// DR650SE frame (fiche 401A / E-2 "FRAME 41100-32E…"): steel semi-double cradle.
//  · head tube with twin pressed gussets
//  · TWIN upper rails (rectangular section) from the head tube back under the tank to the seat-front node
//  · single round downtube splitting into twin cradle rails under the crankcase
//  · broad box-section rear down members (the black "pivot columns" with oval lightening recesses, swingarm
//    pivot bosses with plugs 43585/43595-32E00) — the most visible frame part in the side view
//  · welded rear subframe: seat rails + diagonal stays, battery holder, tool holder
//  · cross members: shock top clevis, cushion-lever clevis, footpeg & sidestand brackets, engine hanger plates
// Hard points: sourced geometry (params/dr650se/geometry.js) + the 2027 side-view CGI (scales.json).
import * as THREE from 'three';
import { bentTube, rectTube, plate, roundedBox, lathe, latheGeometry, bolt, mergeGeometryList, roundedHull } from '../../core/primitives.js';
import { V, G, at, mesh, tailLift } from './util.js';

/** Weld bead ring around a tube of radius r where it meets another member (centre c, tube direction d). */
function weldRing(c, d, r, mat) {
  const t = new THREE.TorusGeometry(r + 0.0012, 0.0024, 5, 22);
  const m = mesh(t, mat, 'weld');
  m.position.copy(c);
  m.quaternion.setFromUnitVectors(V(0, 0, 1), d.clone().normalize());
  return m;
}
/** Merge every mesh of a group that uses `mat` into one mesh (fewer draw calls). */
function mergeGroup(group, mat, name) {
  group.updateMatrixWorld(true);
  const geos = [], mats = [];
  group.traverse((o) => { if (o.isMesh) { geos.push(o.geometry); mats.push(o.matrixWorld.clone()); } });
  const g = mergeGeometryList(geos, mats);
  return mesh(g, mat, name);
}

export function buildFrame(ctx) {
  const { D, part, mat } = ctx;
  const fm = mat.frame;
  const ap = D.axisPt;
  const EX = [0, 0.8, 0], dly = 0.12;
  const mz = (arr, s) => arr.map(([x, y, z = 0]) => [x, y, z * s]);
  const v3 = (p) => V(p[0], p[1], p[2] ?? 0);

  // ── head tube ──
  const hLo = ap(D.sHeadLo - 0.012), hHi = ap(D.sHeadHi + 0.012);
  const hLen = hLo.distanceTo(hHi);
  const hs = lathe([[0.0165, -0.002], [0.029, -0.002], [0.029, 0.007], [0.0255, 0.012], [0.0255, hLen - 0.012], [0.029, hLen - 0.007], [0.029, hLen + 0.002], [0.0165, hLen + 0.002]],
    { segments: 32, closed: true, material: fm, name: 'headstock' });
  hs.position.copy(hLo); hs.rotation.z = D.rake;
  part('frame_headstock', 'Steering head (head tube)', 'frame', hs, { ex: EX, d: dly,
    desc: 'Head tube carrying the two taper-roller steering bearings (09265-30035); sets the 28.5° caster.', mat: 'Seamless steel tube', kg: 0.9, spec: `${D.rakeDeg}° caster, ${Math.round(D.trail * 1000)} mm trail` });

  // ── twin upper rails (rectangular 28 × 46 mm), headstock → under the tank → seat-front node ──
  const railPts = (s) => {
    const a = ap(D.sHeadHi - 0.03), b2 = ap(D.sHeadLo + 0.05);
    return [[a.x - 0.012, a.y - 0.004, 0.026 * s], [0.95, 0.958, 0.052 * s], [0.78, 0.892, 0.07 * s], [0.655, 0.852, 0.074 * s], [0.612, 0.828, 0.078 * s]];
  };
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left';
    const rail = rectTube(railPts(s), 0.026, 0.046, { bendRadius: 0.22, material: fm, up: [0, 1, 0], name: 'upperRail' });
    const g = G('upperRail', rail, weldRing(v3(railPts(s)[0]), v3(railPts(s)[1]).sub(v3(railPts(s)[0])), 0.024, fm));
    part(`frame_upper_rail_${side}`, `Main upper rail, ${side}`, 'frame', g, { ex: [0, 0.82, s * 0.1], d: dly,
      desc: 'One of the twin rectangular-section main rails running from the head tube under the fuel tank to the seat-front node; carries the tank mounts and the shock top cross-member.', mat: 'Rectangular steel tube', kg: 1.6, spec: '≈ 28 × 46 mm' });
  }

  // ── downtube (Ø38) → Y-split → twin cradle rails (Ø29) under the crankcase ──
  const dtA = ap(D.sHeadLo + 0.035);
  // CGI: the lower downtube is hidden behind the header's U-bend (x ≤ 1.0 below 0.5 m), hugging the crankcase front
  const dtPts = [[dtA.x, dtA.y, 0], [1.078, 0.68, 0], [1.0, 0.47, 0]];
  const downtube = bentTube(dtPts, 0.019, { bendRadius: 0.35, material: fm, name: 'downtube' });
  part('frame_downtube', 'Front downtube', 'frame', G('downtube', downtube, weldRing(v3(dtPts[0]), v3(dtPts[1]).sub(v3(dtPts[0])), 0.019, fm)), { ex: [0.12, 0.8, 0], d: dly,
    desc: 'Single Ø38 mm downtube ahead of the cylinder; carries the oil cooler and its guard, then splits into the twin cradle rails below the engine.', mat: 'Steel tube', kg: 1.6, spec: 'Ø38 mm' });
  const yp = new THREE.Group();
  const ypc = lathe([[0, -0.035], [0.022, -0.033], [0.026, -0.01], [0.024, 0.02], [0.02, 0.036], [0, 0.04]], { segments: 20, material: fm });
  at(ypc, 0.999, 0.45, 0, 0, 0, -0.33); ypc.scale.set(1, 1, 1.6); yp.add(ypc);
  part('frame_downtube_split', 'Downtube Y-junction', 'frame', yp, { ex: [0.12, 0.8, 0], d: dly, desc: 'Forged junction where the downtube splits into the left and right cradle rails; carries the front engine-hanger bolts.', mat: 'Forged steel', kg: 0.5 });
  const cradlePts = (s) => [[0.997, 0.46, 0.022 * s], [0.99, 0.37, 0.06 * s], [0.95, 0.294, 0.072 * s], [0.7, 0.292, 0.078 * s], [0.585, 0.306, 0.09 * s], [0.548, 0.36, 0.1 * s]];
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left';
    const c = bentTube(cradlePts(s), 0.0145, { bendRadius: [0.06, 0.07, 0.08, 0.05], material: fm, name: 'cradle' });
    part(`frame_cradle_${side}`, `Cradle rail, ${side}`, 'frame', c, { ex: [0, 0.75, s * 0.14], d: dly,
      desc: 'Lower cradle rail running under the crankcase (sump protected by the skid plate) to the rear down member.', mat: 'Steel tube', kg: 1.1, spec: 'Ø29 mm' });
  }

  // ── rear down members: broad box section, top node → swingarm pivot → cradle junction ──
  // CGI: ~72 mm wide in side view, from (0.57–0.64, 0.82) down to (0.50–0.57, 0.30); leaning forward at the top.
  const colPts = (s) => [[0.618, 0.83, 0.088 * s], [0.574, 0.55, 0.108 * s], [0.545, 0.33, 0.11 * s]];
  const recessMat = mat.frameSatin;
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left';
    const col = rectTube(colPts(s), 0.07, 0.03, { bendRadius: 0.4, material: fm, up: [0, 0, 1], name: 'rearColumn' });
    const g = G('rearColumn', col);
    // oval lightening recesses (pressed) & pivot boss with its plug
    for (const [x, y, l] of [[0.592, 0.69, 0.075], [0.562, 0.40, 0.04]]) {
      const rc = plate(roundedHull([[0, -l / 2, 0.013], [0, l / 2, 0.013]]), 0.003, { bevel: 0.001, material: recessMat });
      rc.position.set(x, y, s * (0.108 + 0.0155 + (y > 0.6 ? -0.02 : 0))); rc.rotation.z = -0.15;
      g.add(rc);
    }
    const boss = lathe([[0, 0], [0.03, 0], [0.032, 0.004], [0.032, 0.036], [0.029, 0.04], [0, 0.04]], { axis: 'z', segments: 32, material: fm, name: 'pivotBoss' });
    boss.position.set(D.pivot.x, D.pivot.y, s > 0 ? 0.098 : -0.098); if (s < 0) boss.rotation.y = Math.PI;
    const plug = lathe([[0, 0], [0.026, 0], [0.026, 0.003], [0.022, 0.005], [0, 0.0055]], { axis: 'z', segments: 28, material: mat.blackPlastic, name: 'pivotPlug' });
    plug.position.set(D.pivot.x, D.pivot.y, s * 0.139); if (s < 0) plug.rotation.y = Math.PI;
    g.add(boss, plug);
    // upper node gusset joining the column, the upper rail and the seat rail
    const gus = plate([[0.66, 0.862], [0.585, 0.85], [0.575, 0.77], [0.61, 0.75], [0.655, 0.82]], 0.004, { bevel: 0.001, material: fm });
    gus.position.z = s * 0.093; g.add(gus);
    part(`frame_rear_member_${side}`, `Rear down member & pivot plate, ${side}`, 'frame', g, { ex: [-0.05, 0.75, s * 0.18], d: dly,
      desc: 'Broad box-section member from the seat-front node down past the swingarm pivot to the cradle rail; pressed lightening recesses, the pivot boss (with plug 4358x-32E00) and the rear engine-mount lugs.', mat: 'Pressed & welded steel box section', kg: 1.4 });
  }

  // ── head gussets ──
  const gus = new THREE.Group();
  const g0 = ap(D.sHeadHi - 0.02), g1 = ap(D.sHeadLo + 0.02);
  const gOut = [[g0.x - 0.004, g0.y - 0.01], [0.965, 0.955], [1.0, 0.88], [1.072, 0.74], [g1.x - 0.012, g1.y - 0.02]];
  for (const s of [-1, 1]) { const p = plate(gOut, 0.0035, { bevel: 0.001, material: fm, holes: [{ x: 1.02, y: 0.9, r: 0.016 }] }); p.position.z = s * 0.03; gus.add(p); }
  part('frame_head_gusset', 'Head-tube gusset plates', 'frame', gus, { ex: [0.12, 0.85, 0], d: dly, desc: 'Twin pressed gussets tying the head tube to the upper rails and the downtube.', mat: 'Pressed steel', kg: 0.5 });

  // ── shock top cross-member + clevis (T) ──
  const T = D.link.T;
  const shockX = new THREE.Group();
  shockX.add(bentTube([[0.605, 0.79, -0.095], [0.605, 0.79, 0.095]], 0.013, { material: fm }));
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[0.605, 0.79, 0.018], [T.x, T.y, 0.016]]), 0.005, { bevel: 0.001, material: fm, holes: [{ x: T.x, y: T.y, r: 0.0055 }] });
    p.position.z = s * 0.026; shockX.add(p);
  }
  part('frame_shock_mount', 'Shock top cross-member & clevis', 'frame', shockX, { ex: [0, 0.85, 0], d: dly, desc: 'Tubular cross-member between the rear members with the twin-plate clevis for the shock top eye (M10 × 48 bolt).', mat: 'Steel', kg: 0.5 });

  // ── lower cross tube + cushion-lever clevis (B) ──
  const B = D.link.B;
  const lowX = new THREE.Group();
  lowX.add(bentTube([[0.56, 0.32, -0.1], [0.56, 0.32, 0.1]], 0.013, { material: fm }));
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[0.56, 0.32, 0.02], [B.x, B.y, 0.019]]), 0.006, { bevel: 0.001, material: fm, holes: [{ x: B.x, y: B.y, r: 0.007 }] });
    p.position.z = s * 0.034; lowX.add(p);
  }
  part('frame_linkage_bracket', 'Cushion-lever bracket & lower cross tube', 'frame', lowX, { ex: [0, 0.7, 0], d: dly, desc: 'Lower cross tube between the rear members with the clevis carrying the cushion lever (bolt 14 × 109).', mat: 'Steel', kg: 0.45 });

  // ── engine hanger plates (41911-32E00 front, 41991-32E00 upper) ──
  const E0 = D.crank;
  const wFront = E0.clone().add(V(0.118, -0.06, 0));
  const hangerF = (s) => {
    const p = plate(roundedHull([[0.998, 0.44, 0.022], [0.985, 0.36, 0.02], [wFront.x, wFront.y, 0.018]]), 0.005, { bevel: 0.001, material: fm, holes: [{ x: wFront.x, y: wFront.y, r: 0.005 }, { x: 0.99, y: 0.4, r: 0.005 }] });
    p.position.z = s * 0.058; return p;
  };
  part('engine_hanger_front_right', 'Front engine plate, right', 'frame', hangerF(1), { ex: [0.12, 0.6, 0.22], d: dly, desc: 'Bolted plate (41911-32E00) tying the front of the crankcase to the downtube junction.', mat: 'Steel plate 5 mm', kg: 0.2 });
  part('engine_hanger_front_left', 'Front engine plate, left', 'frame', hangerF(-1), { ex: [0.12, 0.6, -0.22], d: dly, desc: 'Bolted plate tying the front of the crankcase to the downtube junction.', mat: 'Steel plate 5 mm', kg: 0.2 });
  const topHead = D.crank.clone().addScaledVector(D.cylAxis, D.uHead + D.headHeight * 0.62);
  const hangerU = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = plate(roundedHull([[0.93, 0.93, 0.02], [0.86, 0.905, 0.02], [topHead.x - 0.02, topHead.y, 0.016], [topHead.x + 0.03, topHead.y, 0.016]]), 0.005, { bevel: 0.001, material: fm, holes: [{ x: topHead.x, y: topHead.y, r: 0.005 }, { x: 0.9, y: 0.915, r: 0.005 }] });
    p.position.z = s * 0.062; hangerU.add(p);
  }
  part('engine_hanger_upper', 'Upper engine plates (head steady)', 'frame', hangerU, { ex: [0, 0.95, 0], d: dly, desc: 'Pair of plates (41991-32E00) from the upper rails down to the cylinder-head lugs.', mat: 'Steel plate', kg: 0.35 });

  // ── footpeg brackets (welded to the bottom of the rear members) ──
  const fp = D.footpeg;
  const pegBr = (s) => {
    const p = plate([[0.565, 0.385], [0.548, 0.31], [0.47, 0.316], [fp.x - 0.035, fp.y + 0.018], [fp.x + 0.0, fp.y + 0.03], [0.53, 0.37]], 0.008, { bevel: 0.0015, material: fm, holes: [{ x: fp.x, y: fp.y, r: 0.0055 }] });
    p.position.z = s * 0.122; return p;
  };
  part('footpeg_bracket_right', 'Footpeg bracket, right', 'frame', pegBr(1), { ex: [-0.05, 0.55, 0.32], d: dly, desc: 'Welded peg mount at the foot of the right rear member; also the brake-pedal pivot.', mat: 'Steel', kg: 0.25 });
  part('footpeg_bracket_left', 'Footpeg bracket, left', 'frame', pegBr(-1), { ex: [-0.05, 0.55, -0.32], d: dly, desc: 'Welded peg mount at the foot of the left rear member.', mat: 'Steel', kg: 0.25 });

  const ssBr = plate([[0.7, 0.296], [0.68, 0.322], [0.62, 0.322], [0.6, 0.296], [0.63, 0.272], [0.69, 0.272]], 0.007, { bevel: 0.0015, material: fm, holes: [{ x: 0.65, y: 0.29, r: 0.006 }] });
  ssBr.position.z = -0.094;
  part('sidestand_bracket', 'Sidestand bracket', 'frame', ssBr, { ex: [0, 0.5, -0.3], d: dly, desc: 'Forged lug on the left cradle rail for the sidestand pivot bolt, spring post and the sidestand switch.', mat: 'Forged steel', kg: 0.2 });

  // ── tank mounting ──
  const tm = new THREE.Group();
  tm.add(bentTube([[1.0, 0.975, -0.04], [1.0, 0.975, 0.04]], 0.006, { material: fm }));
  for (const s of [-1, 1]) { const r = lathe([[0.004, -0.008], [0.011, -0.008], [0.011, 0.008], [0.004, 0.008]], { axis: 'z', segments: 14, closed: true, material: mat.M.rubber }); r.position.set(1.0, 0.975, s * 0.045); tm.add(r); }
  const tb = roundedBox(0.03, 0.02, 0.05, 0.006, { material: fm }); at(tb, 0.67, 0.872, 0); tm.add(tb);
  part('frame_tank_mounts', 'Tank mounting tabs & cushions', 'frame', tm, { ex: [0, 0.85, 0], d: dly, desc: 'Front rubber-cushioned cross-pin and rear bolt tab for the fuel tank.', mat: 'Steel, rubber', kg: 0.1 });

  // ── welded rear subframe: seat rails + stays ──
  const L = (x, y) => y + tailLift(x);
  const seatRail = (s) => [[0.62, 0.832, 0.078 * s], [0.38, L(0.38, 0.832), 0.086 * s], [0.05, L(0.05, 0.86), 0.084 * s], [-0.2, L(-0.2, 0.905), 0.07 * s], [-0.26, L(-0.26, 0.91), 0.0]];
  // lower stay (CGI): leaves the rear member just above the pivot (0.56, 0.5), climbs steeply past the pillion-peg
  // bracket (0.36, 0.625 — visible below the side cover) and runs up behind the cover to the seat rail at the tail
  const stay = (s) => [[0.562, 0.5, 0.112 * s], [0.36, 0.625, 0.12 * s], [0.18, 0.76, 0.1 * s], [0.0, L(0.0, 0.858), 0.084 * s]];
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left';
    const r = bentTube(seatRail(s), 0.0125, { bendRadius: [0.5, 0.4, 0.3, 0.06], material: fm, name: 'seatRail' });
    part(`subframe_upper_${side}`, `Seat rail, ${side}`, 'frame', r, { ex: [-0.25, 0.85, s * 0.14], d: dly,
      desc: 'Welded seat rail; supports the seat, rear fender, grab handle, tail-light stay and indicators.', mat: 'Steel tube', kg: 0.9, spec: 'Ø25 mm' });
    const st = bentTube(stay(s), 0.011, { bendRadius: [0.12, 0.25], material: fm, name: 'subframeStay' });
    const sg = G('stay', st, weldRing(v3(stay(s)[0]), v3(stay(s)[1]).sub(v3(stay(s)[0])), 0.011, fm));
    part(`subframe_stay_${side}`, `Subframe stay, ${side}`, 'frame', sg, { ex: [-0.25, 0.72, s * 0.16], d: dly,
      desc: `Diagonal stay from the rear member up to the seat rail${s > 0 ? '; carries the silencer hanger' : ''}.`, mat: 'Steel tube', kg: 0.6 });
  }
  const subX = new THREE.Group();
  subX.add(bentTube([[0.42, L(0.42, 0.832), -0.086], [0.42, L(0.42, 0.832), 0.086]], 0.009, { material: fm }));
  subX.add(bentTube([[0.0, L(0.0, 0.86), -0.084], [0.0, L(0.0, 0.86), 0.084]], 0.009, { material: fm }));
  part('subframe_crossmembers', 'Subframe cross-members & battery holder', 'frame', subX, { ex: [-0.25, 0.85, 0], d: dly, desc: 'Cross tubes tying the seat rails together (battery box and fender mounts).', mat: 'Steel', kg: 0.3 });
  // tool holder (tube, rear right — fiche 19/20)
  const th = lathe([[0, 0], [0.019, 0], [0.019, 0.17], [0.017, 0.175], [0, 0.175]], { segments: 18, material: mat.blackPlastic, name: 'toolTube' });
  th.position.set(0.09, L(0.05, 0.82), 0.045); th.rotation.z = Math.PI / 2 + 0.08;
  part('tool_holder', 'Tool holder (tube) & tool kit', 'frame', th, { ex: [-0.3, 0.6, 0.45], d: dly, desc: 'Capped tube on the right seat rail carrying the tool kit (box spanner 16, etc.).', mat: 'PP tube', kg: 0.4 });

  // mounting bolts (one merged mesh)
  const sb = new THREE.Group();
  for (const s of [-1, 1]) {
    for (const [x, y, z] of [[D.pivot.x, D.pivot.y, 0.142], [wFront.x, wFront.y, 0.064], [topHead.x, topHead.y, 0.068]]) {
      const b = bolt({ d: 0.01, len: 0.02, head: 'flange' }); b.position.set(x, y, s * z); if (s < 0) b.rotation.y = Math.PI; sb.add(b);
    }
  }
  const sbM = mergeGroup(sb, mat.M.zincBolt, 'frameBolts');
  part('frame_mount_bolts', 'Engine-mount & pivot bolts', 'hardware', sbM, { ex: [0, 0.5, 0], d: dly, desc: 'Self-locking engine mounting bolts/nuts (65 N·m) and the swingarm pivot nut.', mat: 'Zinc-plated steel, 8.8', kg: 0.5, spec: 'M10, 65 N·m; pivot 100 N·m' });
}
