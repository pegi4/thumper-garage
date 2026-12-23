// NX650 (RD02) frame: blue steel semi-double cradle. One big 51 mm front downtube that is also the
// dry-sump oil reservoir, a single backbone, twin rear downtubes past the swingarm pivot, twin
// cradle rails under the engine and a welded rear subframe. Tube runs follow the blue frame
// visible in the 1991 studio photo (rear downtube from x 0.62 @ 0.77 m to the pivot boss,
// cradle at ≈0.27 m, downtube ≈0.95 m in front of the crankcase); hard points from the sourced
// geometry (head tube, swingarm pivot, shock eyes, crank).
import * as THREE from 'three';
import { V, cyl } from './ctx.js';

export function buildFrame(c) {
  const { K, mat, add, P, M } = c;
  const F = mat.frame;
  const fr = (pts, r, o = {}) => P.bentTube(pts, r, { material: F, bendRadius: o.bend ?? r * 5, radial: o.radial ?? 20, ...o });
  /** weld bead ring (small torus) at a tube joint, oriented along `dir` */
  const welds = new P.GeoBuilder();
  const weld = (p, dir, r) => {
    const t = new THREE.TorusGeometry(r + 0.0012, 0.0022, 6, 22);
    const m = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(...dir).normalize()), V(1, 1, 1));
    welds.add(t, m);
  };

  // ── steering head ──
  const hb = K.headBottom.clone().addScaledVector(K.u, -0.012), ht = K.headTop.clone().addScaledVector(K.u, 0.014);
  const head = cyl(0.0275, hb.distanceTo(ht), { rIn: 0.019, material: F, seg: 32, name: 'headTube' });
  P.placeOnAxis(head, hb, ht);
  head.position.copy(hb.clone().lerp(ht, 0.5));
  // bearing cups (machined faces at both ends)
  const cupG = new P.GeoBuilder();
  for (const [p, s] of [[hb, -1], [ht, 1]]) {
    const cg = P.latheGeometry([[0.019, 0], [0.03, 0], [0.03, 0.006 * s], [0.019, 0.006 * s]], { segments: 32 });
    cupG.add(cg, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), K.u), V(1, 1, 1)));
  }
  const cups = new THREE.Mesh(cupG.build(), M.steel); cups.name = 'cups';
  const headG = c.wrap('steeringHead', head, cups);
  add('frame_steering_head', 'Steering head tube', 'frame', headG, {
    desc: 'Steering head with pressed-in bearing races (radial ball bearings 91015-KV6-003); the backbone and the oil-carrying downtube are welded to it.',
    mat: 'Seamless steel tube', kg: 0.9, spec: `${(K.rake / (Math.PI / 180)).toFixed(1)}° rake, ${(K.trail * 1000).toFixed(0)} mm trail`,
  });

  // ── backbone (main spine): head → under the tank → rear junction above the pivot ──
  const sp0 = K.headTop.clone().addScaledVector(K.u, -0.045).add(V(-0.022, 0, 0));
  const J = V(0.645, 0.852, 0);
  const spine = fr([[sp0.x, sp0.y, 0], [0.86, 0.935, 0], [J.x, J.y, 0]], 0.0235, { bend: 0.22 });
  weld([sp0.x + 0.01, sp0.y, 0], [1, -0.25, 0], 0.0235);
  add('frame_backbone', 'Frame backbone', 'frame', spine, {
    desc: 'Large-section single backbone running from the steering head under the fuel tank to the rear junction above the swingarm pivot.',
    mat: 'Steel tube (≈47 mm)', kg: 2.6,
  });

  // ── front downtube = oil tank ──
  const dt0 = K.headBottom.clone().addScaledVector(K.u, 0.05).add(V(-0.01, 0, 0));
  const dtPts = [[dt0.x, dt0.y, 0], [0.995, 0.70, 0], [0.962, 0.42, 0], [0.955, 0.345, 0]];
  const down = fr(dtPts, 0.0255, { bend: 0.2 });
  weld([dt0.x + 0.006, dt0.y + 0.01, 0], [-0.25, -1, 0], 0.0255);
  add('frame_downtube_oil_tank', 'Front downtube / oil reservoir', 'frame', down, {
    desc: 'The NX650 is dry-sump: the large single downtube doubles as the engine-oil reservoir, with the feed and return lines at its base and the filler/dipstick at its top, just behind the steering head.',
    mat: 'Steel tube (51 mm)', kg: 3.1, spec: 'Oil capacity 2.3 l (total system)',
  });
  // oil filler neck + cap on the downtube just below the head
  const fillerPos = K.headBottom.clone().addScaledVector(K.u, 0.03).add(V(0.03, -0.025, 0));
  const filler = c.wrap('oilFiller',
    cyl(0.013, 0.04, { material: F, seg: 20, name: 'neck' }),
    P.lathe([[0, 0], [0.019, 0], [0.019, 0.012], [0.016, 0.016], [0, 0.017]], { material: M.blackPlastic, segments: 24, name: 'cap' }));
  filler.children[1].position.y = 0.02;
  filler.position.copy(fillerPos);
  filler.rotation.z = -0.35;
  add('oil_filler_cap', 'Oil filler cap & dipstick', 'cooling', filler, {
    ex: [0.12, 0.22, 0], d: 0.25,
    desc: 'Oil filler and dipstick for the frame oil reservoir — check with the engine warm after idling.',
    mat: 'Moulded plastic cap, steel dipstick', kg: 0.05,
  });

  // ── cradle rails under the engine (twin) ──
  const cradle = (s) => [[0.955, 0.345, s * 0.012], [0.935, 0.282, s * 0.05], [0.86, 0.262, s * 0.068], [0.66, 0.262, s * 0.072], [0.585, 0.285, s * 0.085], [0.556, 0.34, s * 0.098]];
  const cr = new THREE.Group(); cr.name = 'cradle';
  for (const s of [-1, 1]) cr.add(fr(cradle(s), 0.0145, { bend: 0.045 }));
  add('frame_cradle_rails', 'Lower cradle rails', 'frame', cr, {
    desc: 'Twin cradle rails splitting from the foot of the downtube and running under the crankcase to the swingarm pivot plates (the "semi-double" part of the cradle).',
    mat: 'Steel tube (29 mm)', kg: 2.2,
  });
  // forged junction where the downtube splits
  // kept behind the front wall of the skid plate
  const jn = P.roundedBox(0.052, 0.058, 0.07, 0.018, { material: F, name: 'junction' });
  jn.position.set(0.944, 0.332, 0); jn.rotation.z = -0.14;
  const drain = P.bolt({ d: 0.012, len: 0.012, head: 'hex' }); drain.rotation.x = Math.PI / 2; drain.position.set(0.952, 0.3, 0.035);
  add('frame_downtube_junction', 'Downtube junction & oil outlet', 'frame', c.wrap('junction', jn, drain), {
    desc: 'Forged junction at the foot of the downtube where the cradle rails split; carries the oil-tank outlet strainer fitting and the drain bolt.',
    mat: 'Forged steel', kg: 0.5,
  });

  // ── rear downtubes: junction above the pivot → pivot plates → cradle ──
  const rd = new THREE.Group(); rd.name = 'rearDown';
  for (const s of [-1, 1]) {
    // broad flat pressed section in the photos (about 46 mm in side view, estimate), not a round tube; its outer face
    // stays inside the header pipes that pass it
    rd.add(P.rectTube([[J.x + 0.006, J.y + 0.004, s * 0.022], [0.624, 0.79, s * 0.078], [0.588, 0.66, s * 0.094], [0.546, 0.47, s * 0.095], [0.543, 0.36, s * 0.094]], 0.024, 0.046, { bendRadius: 0.08, cornerRadius: 0.009, material: F, up: [1, 0, 0] }));
    weld([J.x + 0.012, J.y, s * 0.024], [0.3, -0.3, s * 1], 0.0185);
  }
  add('frame_rear_downtubes', 'Rear downtubes', 'frame', rd, {
    desc: 'Twin wide flat-sided tubes from the backbone junction down past the swingarm pivot to the cradle rails; the shock-tower cross-member and the pivot plates are welded between them.',
    mat: 'Pressed steel section', kg: 1.8,
  });

  // ── swingarm pivot plates (pressed, welded around the rear downtubes) ──
  const ppOutline = [[-0.03, -0.075], [0.035, -0.095], [0.06, -0.03], [0.055, 0.1], [0.025, 0.12], [-0.02, 0.06], [-0.045, 0.0]];
  const plates = new THREE.Group(); plates.name = 'pivotPlates';
  for (const s of [-1, 1]) {
    const pl = P.plate(P.filletPolygon(ppOutline.map(([x, y]) => new THREE.Vector2(x, y)), 0.016, 4), 0.008, { material: F, bevel: 0.002, holes: [{ x: 0, y: 0, r: 0.012 }, { x: 0.035, y: -0.06, r: 0.006 }, { x: 0.035, y: 0.075, r: 0.006 }] });
    pl.position.set(K.pivot.x, K.pivot.y, s * 0.112);
    plates.add(pl);
    const boss = cyl(0.026, 0.02, { axis: 'z', material: F, rIn: 0.0095, name: 'boss' });
    boss.position.set(K.pivot.x, K.pivot.y, s * 0.12);
    plates.add(boss);
    const cap = P.lathe([[0, 0.012], [0.017, 0.012], [0.021, 0.006], [0.021, 0], [0, 0]], { axis: 'z', segments: 28, material: M.blackPlastic, name: 'pivotCap' });
    cap.position.set(K.pivot.x, K.pivot.y, s * 0.13); if (s < 0) cap.rotation.y = Math.PI;
    plates.add(cap);
  }
  add('frame_pivot_plates', 'Swingarm pivot plates', 'frame', plates, {
    desc: 'Left and right pivot plates carrying the swingarm pivot bolt (M14, with the black pivot caps 90302-MN9-000), the rear engine hangers and the step-holder bolts.',
    mat: 'Pressed / welded steel plate (8 mm)', kg: 1.6,
  });

  // ── seat rails & subframe stays ──
  const rails = new THREE.Group(); rails.name = 'seatRails';
  for (const s of [-1, 1]) rails.add(fr([[J.x - 0.005, J.y - 0.01, s * 0.03], [0.52, 0.818, s * 0.085], [0.10, 0.826, s * 0.088], [-0.02, 0.846, s * 0.086], [-0.12, 0.89, s * 0.074], [-0.27, 0.912, s * 0.05]], 0.0128, { bend: 0.12 }));
  rails.add(fr([[-0.262, 0.911, -0.052], [-0.262, 0.911, 0.052]], 0.0115));
  add('frame_seat_rails', 'Seat rails (upper subframe)', 'frame', rails, {
    desc: 'Twin upper rear-frame rails supporting the seat, carrier, tail light and the silencer hangers, closed by a rear loop.',
    mat: 'Steel tube (25.4 mm)', kg: 1.7,
  });
  const stays = new THREE.Group(); stays.name = 'stays';
  // blue lug under each stay that takes the front bolt of the pillion holder
  for (const s of [-1, 1]) { const lug = P.plate(P.roundedHull([[0.386, 0.505, 0.013], [0.39, 0.574, 0.012]]), 0.006, { material: F, bevel: 0.001 }); lug.position.z = s * 0.101; stays.add(lug); }
  for (const s of [-1, 1]) stays.add(fr([[0.552, 0.52, s * 0.104], [0.42, 0.57, s * 0.1], [0.26, 0.62, s * 0.094], [0.02, 0.81, s * 0.087]], 0.0115, { bend: 0.09 }));
  add('frame_subframe_stays', 'Subframe lower stays', 'frame', stays, {
    desc: 'Lower stays from the pivot plates to the seat rails, triangulating the rear subframe that carries rider, pillion and luggage.',
    mat: 'Steel tube (23 mm)', kg: 1.0,
  });

  // ── cross-members ──
  const xm = new THREE.Group(); xm.name = 'crossmembers';
  const xs = cyl(0.015, 0.2, { axis: 'z', material: F, name: 'shockX' }); xs.position.set(0.585, 0.672, 0); xm.add(xs);
  const xr = cyl(0.011, 0.17, { axis: 'z', material: F, name: 'rearX' }); xr.position.set(0.14, 0.824, 0); xm.add(xr);
  const xu = cyl(0.012, 0.17, { axis: 'z', material: F, name: 'upperX' }); xu.position.set(0.615, 0.78, 0); xm.add(xu);
  add('frame_crossmembers', 'Frame cross-members', 'frame', xm, {
    desc: 'Tubular cross-members tying the twin rear downtubes and seat rails together (shock tower, airbox support).',
    mat: 'Steel tube', kg: 0.6,
  });
  // shock upper mount: twin gusset plates from the shock-tower tube back to the shock top eye
  const smb = new THREE.Group(); smb.name = 'shockMount';
  const sx = 0.585 - K.shockTop.x, sy = 0.672 - K.shockTop.y;
  for (const s of [-1, 1]) {
    const pl = P.plate(P.roundedHull([[0, 0, 0.017], [sx, sy, 0.02], [sx * 0.5, sy + 0.035, 0.012]]), 0.005, { material: F, holes: [{ x: 0, y: 0, r: 0.0055 }] });
    pl.position.set(K.shockTop.x, K.shockTop.y, s * 0.024);
    smb.add(pl);
  }
  add('frame_shock_mount', 'Shock upper mount', 'frame', smb, {
    desc: 'Twin gusset plates welded to the shock-tower cross-member; the Pro-Link shock top eye bolts between them (M10).',
    mat: 'Steel plate', kg: 0.15,
  });

  // ── gussets at the steering head ──
  const gus = new THREE.Group(); gus.name = 'gussets';
  const g0 = K.headBottom.clone().addScaledVector(K.u, 0.09);
  for (const s of [-1, 1]) {
    const pl = P.plate([[0.0, 0.075], [0.01, -0.07], [-0.05, -0.12], [-0.17, 0.0], [-0.13, 0.05]], 0.004, { material: F, bevel: 0.001, holes: [{ x: -0.06, y: -0.005, r: 0.014 }] });
    pl.position.set(g0.x - 0.008, g0.y - 0.02, s * 0.026);
    gus.add(pl);
  }
  add('frame_head_gussets', 'Steering head gussets', 'frame', gus, {
    desc: 'Pressed gusset plates bracing the backbone and the oil downtube to the steering head (lightening hole in each).',
    mat: 'Steel plate (4 mm)', kg: 0.4,
  });

  // ── engine mounts (5 × M10 + 6 × M8 hanger bolts, SM 1-5) ──
  const em = new THREE.Group(); em.name = 'engineMounts';
  const cx = K.crank.x, cy = K.crank.y;
  for (const s of [-1, 1]) {
    // front: downtube → crankcase front (two bolts)
    const f = P.plate(P.roundedHull([[0, 0, 0.018], [-0.045, -0.035, 0.014], [-0.04, 0.045, 0.014]]), 0.006, { material: F, holes: [{ x: -0.045, y: -0.035, r: 0.005 }, { x: -0.04, y: 0.045, r: 0.005 }] });
    f.position.set(0.962, 0.43, s * 0.045); em.add(f);
    // upper: backbone → cylinder-head hanger (pressed steel, black on the real bike → frame colour here)
    const u = P.plate(P.roundedHull([[0, 0, 0.016], [0.01, -0.1, 0.015], [0.055, -0.02, 0.012]]), 0.006, { material: F, holes: [{ x: 0.01, y: -0.1, r: 0.005 }] });
    u.position.set(0.86, 0.925, s * 0.05); em.add(u);
  }
  add('frame_engine_mounts', 'Engine hanger plates', 'frame', em, {
    desc: 'Front (downtube) and upper (backbone-to-cylinder-head) hanger plates; together with the rear pivot-plate bolts the engine is a stressed member of the frame.',
    mat: 'Steel plate (6 mm)', kg: 0.7,
  });
  const ebolts = new THREE.Group(); ebolts.name = 'engineBolts';
  for (const [x, y, len] of [[0.917, 0.395, 0.19], [0.922, 0.475, 0.19], [0.87, 0.825, 0.13], [cx - 0.19, cy + 0.08, 0.242], [cx - 0.16, cy - 0.12, 0.242]]) {
    const bo = P.bolt({ d: 0.01, len, head: 'flange', material: M.darkSteel }); bo.position.set(x, y, len / 2); ebolts.add(bo);
    const nu = P.nut({ d: 0.01, type: 'flange', material: M.darkSteel }); nu.rotation.x = Math.PI; nu.position.set(x, y, -len / 2); ebolts.add(nu);
  }
  add('engine_mount_bolts', 'Engine mounting bolts', 'hardware', ebolts, {
    ex: [0, 0, 0.32], d: 0.15,
    desc: 'Through-bolts clamping the engine between the hanger plates and pivot plates; the lower rear bolt is the long 10 × 242 mm one (F-2900 ref 33).', mat: 'Zinc-plated steel, 8.8', kg: 0.5, spec: 'M10 × 1.25, 55 N·m',
  });

  // ── step holders: cast aluminium plates bolted to the pivot plates, carrying the rider pegs
  // (and on the right the brake-pedal pivot and rear master cylinder) — silver in the photos ──
  const fb = new THREE.Group(); fb.name = 'stepHolders';
  const pg = K.footpeg;
  // outline kept clear of the black pivot cap at (0.51, 0.408), which stands free on the blue plate in the photos
  const shOut = [[0.0, 0.0, 0.02], [-0.02, 0.032, 0.014], [0.045, -0.052, 0.014], [-0.012, -0.024, 0.014]];
  for (const s of [-1, 1]) {
    const br = P.plate(P.roundedHull(shOut), 0.012, { material: M.castAlu, bevel: 0.003, holes: [{ x: -0.02, y: 0.032, r: 0.005 }, { x: 0.045, y: -0.052, r: 0.005 }] });
    br.position.set(pg.x, pg.y, s * 0.127);
    fb.add(br);
    // peg clevis
    const cl = P.roundedBox(0.032, 0.03, 0.03, 0.006, { material: M.castAlu });
    cl.position.set(pg.x, pg.y, s * 0.142); fb.add(cl);
  }
  add('frame_footpeg_brackets', 'Step holders (rider footpeg brackets)', 'frame', fb, {
    ex: [0.0, -0.1, 0.0], d: 0.05,
    desc: 'Cast aluminium step holders (F-2200) bolted to the pivot plates: they carry the folding rider footpegs, the brake-pedal pivot and the rear master cylinder on the right.',
    mat: 'Cast aluminium', kg: 0.6,
  });
  // pull-rod (linkage) frame bracket
  const lb = new THREE.Group(); lb.name = 'linkBracket';
  const lbX = K.linkF.x + 0.04, lbY = 0.262;
  for (const s of [-1, 1]) {
    const xo = lbX - K.linkF.x, yo = lbY - K.linkF.y;
    const pl = P.plate(P.roundedHull([[0, 0, 0.015], [xo, yo, 0.013]]), 0.006, { material: F, holes: [{ x: 0, y: 0, r: 0.006 }] });
    pl.position.set(K.linkF.x, K.linkF.y, s * 0.036);
    lb.add(pl);
  }
  const lbx = cyl(0.012, 0.16, { axis: 'z', material: F }); lbx.position.set(lbX, lbY, 0); lb.add(lbx);
  add('frame_link_bracket', 'Pro-Link frame bracket', 'frame', lb, {
    desc: 'Bracket under the swingarm pivot anchoring the Pro-Link connecting rod to the frame.',
    mat: 'Steel plate', kg: 0.25,
  });
  // passenger step holders: the big silver castings of the 1991 photos — a broad plate with a
  // triangular lightening window running from just behind the rider-peg clevis back to the pillion
  // peg boss, with an arm rising behind the side cover to the subframe stay. Outline traced off
  // the cmsnl 1991 M photo (plate x 0.21–0.45, y 0.37–0.55, arm up to the stay at 0.61). It sits outboard of the swingarm
  // (arm outer face ≈ 0.132 m here) so the arm can swing up behind it over the full travel.
  const ppm = new THREE.Group(); ppm.name = 'pillionMounts';
  const v2 = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
  // Outline off the 1991 M and the white / teal studio photos (estimate): two arms meeting at a bolt boss at
  // (0.385, 0.505), a drilled foot at the front and the peg boss at the rear.
  const ppOut = P.filletPolygon(v2([[0.462, 0.374], [0.468, 0.442], [0.402, 0.522], [0.366, 0.52], [0.232, 0.424], [0.208, 0.41], [0.206, 0.386], [0.24, 0.374], [0.4, 0.392]]), [0.01, 0.014, 0.014, 0.014, 0.02, 0.01, 0.01, 0.02, 0.03], 4);
  const ppWin = P.filletPolygon(v2([[0.268, 0.41], [0.41, 0.424], [0.43, 0.436], [0.388, 0.486]]), 0.007, 3);
  for (const s of [-1, 1]) {
    const pl = P.plate(ppOut, 0.01, { material: M.castAlu, bevel: 0.0025, holes: [ppWin.map((q) => [q.x, q.y]), { x: 0.422, y: 0.404, r: 0.005 }, { x: 0.444, y: 0.408, r: 0.005 }, { x: 0.448, y: 0.39, r: 0.005 }, { x: 0.386, y: 0.505, r: 0.0055 }] });
    pl.position.z = s * 0.142;
    ppm.add(pl);
    // pillion-peg clevis boss and the spacer bolting the upper arm to the subframe stay
    const boss = cyl(0.014, 0.022, { axis: 'z', material: M.castAlu, name: 'pegBoss' }); boss.position.set(0.226, 0.4, s * 0.147); ppm.add(boss);
    const sp = cyl(0.0085, 0.042, { axis: 'z', material: M.blackSteel, name: 'spacer' }); sp.position.set(0.386, 0.505, s * 0.12); ppm.add(sp);
  }
  add('frame_pillion_peg_mounts', 'Pillion step holders', 'frame', ppm, {
    ex: [-0.05, -0.08, 0], d: 0.05,
    desc: 'Large silver cast-aluminium pillion step holders with a triangular lightening window: bolted to the subframe stay behind the side cover and to the rider step holder, carrying the folding passenger footrests outboard of the swingarm.', mat: 'Cast aluminium', kg: 0.7,
  });
  // side-stand bracket
  const ssb = P.plate(P.roundedHull([[0, 0, 0.02], [0.05, 0.03, 0.016]]), 0.01, { material: F, holes: [{ x: 0, y: 0, r: 0.007 }] });
  ssb.position.set(0.63, 0.268, -0.09);
  add('frame_sidestand_bracket', 'Side-stand bracket', 'frame', ssb, {
    desc: 'Forged lug on the left cradle rail carrying the side-stand pivot bolt and return springs.', mat: 'Forged steel', kg: 0.2,
  });
  const wm = new THREE.Mesh(welds.build(), F); wm.name = 'welds';
  add('frame_welds', 'Weld beads (tube joints)', 'frame', wm, {
    desc: 'MIG weld beads where the backbone, downtube and rear downtubes meet the steering head and the rear junction.', mat: 'Weld metal, painted', kg: 0.05,
  });
}
