// XT600 2KF frame (fiche 2KF-EUR87-0018): red steel "diamond" main frame — steering head, Ø 42 mm
// backbone, single Ø 38 mm front downtube ending at the front engine mount, twin rear down tubes with
// pressed pivot gussets, welded seat rails & stays — plus the bolt-on tubular lower cradle / engine
// protector (2KF-W2147) under the crankcase, bolt-on engine stays, welded gussets and weld beads.
import * as THREE from 'three';
import { bentTube, plate, lathe, mergeGeometryList } from '../../core/primitives.js';
import { V3, mesh } from './kit.js';
import { weldBead } from './surf.js';

export function buildFrame(K) {
  const { add, L, pal } = K;
  const fm = pal.frame;
  const T = (pts, r, o = {}) => bentTube(pts.map((p) => (p.isVector3 ? p : V3(...p))), r, { material: fm, bendRadius: o.bend ?? 0.07, radial: o.radial ?? 20, ...o });
  const welds = [];
  const weld = (p, dir, r) => welds.push(weldBead(p.isVector3 ? p : V3(...p), dir.isVector3 ? dir : V3(...dir), r));
  const mz = (pts) => pts.map((p) => [p[0], p[1], -(p[2] ?? 0)]);

  // ── steering head tube ──
  const hb = L.headBottom, ad = L.axisDir;
  const headTube = lathe([[0.0, -0.014], [0.027, -0.014], [0.031, -0.01], [0.031, 0.0], [0.028, 0.004], [0.028, L.headLen - 0.004], [0.031, L.headLen], [0.031, L.headLen + 0.01], [0.027, L.headLen + 0.014], [0, L.headLen + 0.014]], { material: fm, segments: 36 });
  headTube.position.copy(hb); headTube.rotation.z = L.rake;
  add('steering_head', 'Steering head tube', 'frame', headTube, {
    desc: 'Seamless steering head carrying the taper-roller steering bearings; 27°15′ caster, 109 mm trail.',
    material: 'Steel, Fire Red gloss paint', mass: 0.9, spec: `caster ${(L.rake * 180 / Math.PI).toFixed(2)}°, length ${(L.headLen * 1000).toFixed(0)} mm`,
  });
  const onAx = (y, back = 0) => L.onAxisAtY(y).add(V3(-back * ad.y, back * ad.x, 0));

  // ── backbone (main top tube) ──
  const bb0 = onAx(0.975, 0.02); // fiche 0018: the main tube meets the head tube at mid height, below the tank crown
  const bbEnd = V3(0.665, 0.882, 0);
  const backbonePts = [bb0, V3(0.93, 0.948, 0), V3(0.80, 0.918, 0), bbEnd];
  add('frame_backbone', 'Backbone (main top tube)', 'frame', T(backbonePts, 0.021, { bend: 0.15 }), {
    desc: 'Ø 42 mm main top tube from the steering head back to the rear down tubes; the fuel tank straddles it on rubber mounts.',
    material: 'Steel tube, Fire Red gloss paint', mass: 2.6, spec: 'Ø 42 mm EST',
  });
  weld(bb0, bb0.clone().sub(backbonePts[1]).normalize(), 0.021);

  // ── front downtube (single) → front engine mount ──
  const dt0 = onAx(0.94, 0.02);
  const dtEnd = V3(0.925, 0.505, 0);
  const dtPts = [dt0, V3(1.045, 0.80, 0), V3(0.965, 0.6, 0), dtEnd];
  add('frame_downtube', 'Front downtube', 'frame', T(dtPts, 0.019, { bend: 0.16 }), {
    desc: 'Single Ø 38 mm downtube from the steering head down in front of the cylinder to the front engine mount; the bolt-on lower cradle continues it under the crankcase.',
    material: 'Steel tube, Fire Red gloss paint', mass: 1.2, spec: 'Ø 38 mm EST',
  });
  weld(dt0, V3(-ad.y, ad.x, 0).multiplyScalar(-1), 0.019);
  // end boss for the cradle / engine-stay bolts
  const boss = mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 20).rotateX(Math.PI / 2), fm, 'dtBoss');
  boss.position.copy(dtEnd);
  add('downtube_mount_boss', 'Downtube lower mount boss', 'frame', boss, { desc: 'Cross-tube at the foot of the downtube: front engine stays and the lower cradle bolt here.', material: 'Steel, red paint', mass: 0.2, spec: 'M10 through-bolts' });

  // ── head gussets (with lightening hole) ──
  const hg = new THREE.Group();
  const gOut = [[bb0.x - 0.005, bb0.y - 0.012], [0.935, 0.932], [0.975, 0.905], [1.015, 0.85], [dt0.x - 0.006, dt0.y - 0.035], [dt0.x + 0.004, dt0.y + 0.02]];
  for (const s of [-1, 1]) {
    const p = plate(gOut, 0.004, { material: fm, bevel: 0.001, holes: [{ x: 1.0, y: 0.912, r: 0.012 }] });
    p.position.z = s * 0.021 - 0.002;
    hg.add(p);
  }
  add('head_gussets', 'Steering-head gussets', 'frame', hg, {
    desc: 'Pressed gusset plates with a lightening hole, welded between the head tube, backbone and downtube.',
    material: 'Steel plate, red paint', mass: 0.35, spec: '4 mm plate',
  });

  // ── rear down tubes (backbone end → pivot gussets → lower cross tube) ──
  const rdt = (s) => [[0.672, 0.888, s * 0.03], [0.622, 0.80, s * 0.088], [0.566, 0.62, s * 0.104], [0.531, 0.49, s * 0.108], [0.526, 0.39, s * 0.108], [0.55, 0.305, s * 0.095]];
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const pts = rdt(s);
    add(`frame_rear_downtube_${side}`, `Rear down tube (${side})`, 'frame', T(pts, 0.016, { bend: 0.08 }), {
      desc: 'Twin Ø 32 mm tubes from the end of the backbone down past the swingarm pivot to the lower engine mount.',
      material: 'Steel tube, Fire Red gloss paint', mass: 0.8, spec: 'Ø 32 mm EST',
    });
    weld(V3(...pts[0]), V3(0.4, 0.85, s * 0.6), 0.016);
  }
  // pivot gusset plates (outside the tubes, carrying the pivot shaft and rider footpeg)
  const pv = L.pivot;
  const pivotOutline = [[pv.x - 0.035, pv.y - 0.05], [0.555, 0.35], [0.568, 0.40], [0.57, 0.52], [0.552, 0.565], [pv.x - 0.012, pv.y + 0.07], [pv.x - 0.04, pv.y + 0.02]];
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const p = plate(pivotOutline, 0.005, { material: fm, bevel: 0.0012, holes: [{ x: pv.x, y: pv.y, r: 0.011 }, { x: 0.55, y: 0.5, r: 0.011 }] });
    p.position.z = s * 0.125 - 0.0025;
    // pivot boss ring
    const ring = lathe([[0.011, 0], [0.024, 0], [0.024, 0.016], [0.011, 0.016]], { axis: 'z', material: fm, closed: true, segments: 28 });
    ring.position.set(pv.x, pv.y, s > 0 ? 0.1265 : -0.1425);
    const g = new THREE.Group(); g.add(p, ring);
    add(`frame_pivot_plate_${side}`, `Swingarm pivot gusset (${side})`, 'frame', g, {
      desc: 'Pressed-steel gusset welded to the rear down tube; carries the swingarm pivot shaft (grease nipple) and the rider footrest bracket.',
      material: 'Pressed steel, red paint', mass: 0.5, spec: '5 mm plate, Ø 22 mm pivot bore',
    });
  }

  // ── bolt-on lower cradle / engine protector (2KF-W2147, Fire Red) ──
  const cradle = (s) => [[0.552, 0.31, s * 0.088], [0.6, 0.287, s * 0.07], [0.82, 0.284, s * 0.066], [0.875, 0.31, s * 0.062], [0.91, 0.42, s * 0.05], [0.922, 0.5, s * 0.042]];
  const cr = new THREE.Group();
  for (const s of [-1, 1]) cr.add(T(cradle(s), 0.0135, { bend: 0.05 }));
  for (const x of [0.64, 0.79]) cr.add(T([[x, 0.285, -0.069], [x, 0.285, 0.069]], 0.009));
  // centre skid strip with cleats
  const skid = plate([[0.6, -0.055], [0.86, -0.05], [0.88, 0.0], [0.86, 0.05], [0.6, 0.055]], 0.004, { material: fm, bevel: 0.001, holes: [{ x: 0.7, y: 0, r: 0.014 }, { x: 0.76, y: 0, r: 0.014 }] });
  skid.rotation.x = Math.PI / 2; skid.position.y = 0.282;
  cr.add(skid);
  add('lower_cradle', 'Lower cradle / engine protector', 'frame', cr, {
    explode: [0.05, -0.42, 0], delay: 0.08,
    desc: 'Bolt-on tubular lower cradle in Fire Red: twin Ø 27 mm rails under the crankcase from the downtube foot to the rear down tubes, with cross bars and a skid strip — doubles as the engine guard (lowest point, 265 mm ground clearance).',
    material: 'Steel tube, Fire Red paint', mass: 1.6, spec: '2KF-W2147, 4 × M10',
  });

  // ── seat rails, rear loop and lower stays ──
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const rails = [[0.672, 0.886, s * 0.03], [0.6, 0.857, s * 0.07], [0.45, 0.833, s * 0.085], [0.1, 0.838, s * 0.087], [0.02, 0.873, s * 0.092], [-0.09, 0.946, s * 0.091], [-0.135, 0.968, s * 0.055], [-0.137, 0.969, 0.0]] // rear loop: photo;
    add(`subframe_rail_${side}`, `Seat rail (${side})`, 'frame', T(rails, 0.0125, { bend: 0.05 }), {
      desc: 'Welded seat rail carrying the seat, rear fender, carrier and tail light; the two rails rise behind the seat into the visible red rear loop (grab rail).',
      material: 'Steel tube, Fire Red gloss paint', mass: 0.55, spec: 'Ø 25 mm EST',
    });
    // photo + fiche 0018: steep stay from the pivot gusset to the seat rail; with the rear down tube it forms the red V
    const strut = [[0.497, 0.425, s * 0.133], [0.4, 0.53, s * 0.13], [0.335, 0.645, s * 0.113], [0.235, 0.832, s * 0.088]];
    add(`subframe_strut_${side}`, `Rear frame stay (${side})`, 'frame', T(strut, 0.011, { bend: 0.25 }), {
      desc: 'Rear-frame stay rising from the swingarm pivot gusset to the seat rail; triangulates the rear frame and carries the pillion footrest bracket.',
      material: 'Steel tube, Fire Red gloss paint', mass: 0.4, spec: 'Ø 22 mm EST',
    });
    if (s > 0) K.frameGeom = { railR: rails.map((p) => V3(...p)), strutR: strut.map((p) => V3(...p)), railRadius: 0.0125, strutRadius: 0.011, cradle: [-1, 1].map((k) => cradle(k).map((p) => V3(...p))) }; // configurator slots
    weld(V3(...strut[0]), V3(-0.85, 0.5, 0), 0.011);
    weld(V3(...strut[3]), V3(-0.9, 0.3, 0), 0.011);
  }

  // ── cross-members ──
  const xm = new THREE.Group();
  for (const [x, y, w, r] of [[0.42, 0.834, 0.17, 0.0105], [0.13, 0.836, 0.172, 0.0105], [0.587, 0.69, 0.205, 0.0125], [0.55, 0.305, 0.19, 0.0125]]) {
    xm.add(T([V3(x, y, -w / 2), V3(x, y, w / 2)], r));
    weld(V3(x, y, w / 2), V3(0, 0, 1), r); weld(V3(x, y, -w / 2), V3(0, 0, 1), r);
  }
  add('frame_crossmembers', 'Frame cross-members', 'frame', xm, {
    desc: 'Tubular cross-members tying the seat rails, the rear down tubes (shock mount) and the lower engine mount together.',
    material: 'Steel tube, Fire Red gloss paint', mass: 0.7, spec: '4 cross tubes',
  });

  // ── shock upper mount (twin plates from the cross-member back to the shock eye) ──
  const st = L.link.shockTop;
  const smb = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = plate([[st.x - 0.022, st.y - 0.02], [0.6, 0.668], [0.612, 0.705], [st.x + 0.008, st.y + 0.026], [st.x - 0.024, st.y + 0.014]], 0.005, { material: fm, bevel: 0.001, holes: [{ x: st.x, y: st.y, r: 0.006 }] });
    p.position.z = s * 0.026 - 0.0025;
    smb.add(p);
  }
  add('shock_mount_bracket', 'Upper shock mount', 'frame', smb, {
    desc: 'Twin-plate clevis welded to the rear cross-member, carrying the top eye of the Monocross shock.',
    material: 'Steel plate, red paint', mass: 0.3, spec: 'M10 through-bolt',
  });

  // ── engine stays (bolt-on, fiche 1VJ-21316 front, 34L-21315 upper) ──
  const em = new THREE.Group();
  const cr0 = L.crank;
  for (const s of [-1, 1]) {
    const fp = plate([[0.94, 0.52], [0.912, 0.53], [0.84, 0.47], [0.835, 0.405], [0.865, 0.395], [0.9, 0.45]], 0.005, { material: fm, bevel: 0.001, holes: [{ x: dtEnd.x, y: dtEnd.y, r: 0.006 }, { x: 0.855, y: 0.43, r: 0.006 }, { x: 0.89, y: 0.47, r: 0.009 }] });
    fp.position.z = s * 0.052 - 0.0025;
    em.add(fp);
    const rp = plate([[0.555, 0.32], [0.6, 0.305], [0.615, 0.36], [0.575, 0.375]], 0.005, { material: fm, bevel: 0.001, holes: [{ x: 0.59, y: 0.34, r: 0.006 }] });
    rp.position.z = s * 0.084 - 0.0025;
    em.add(rp);
  }
  add('engine_mount_brackets', 'Engine stays (front / rear)', 'frame', em, {
    desc: 'Bolt-on front engine stays between the downtube foot and the crankcase nose, and rear-lower mounting plates; the engine is a stressed member of the diamond frame.',
    material: 'Steel plate, red paint', mass: 0.6, spec: '3 × M10 mount bolts',
  });
  const hs = new THREE.Group();
  const headTop = cr0.clone().add(L.along(L.deckDist + 0.1));
  for (const s of [-1, 1]) {
    const p = plate([[headTop.x - 0.03, headTop.y - 0.012], [headTop.x + 0.03, headTop.y - 0.012], [0.86, 0.938], [0.78, 0.92]], 0.005, { material: fm, bevel: 0.001, holes: [{ x: headTop.x, y: headTop.y, r: 0.006 }, { x: 0.815, y: 0.905, r: 0.01 }] });
    p.position.z = s * 0.03 - 0.0025;
    hs.add(p);
  }
  add('engine_head_steady', 'Engine upper stays', 'frame', hs, {
    desc: 'Twin bolt-on plates hanging the cylinder head from the backbone — the top engine mount (34L-21315 ×2).',
    material: 'Steel plate, red paint', mass: 0.3, spec: 'M10 bolt',
    explode: [0, 0.35, 0], delay: 0.2,
  });

  // ── footrest brackets ──
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const fb = plate([[-0.03, -0.04], [0.04, -0.035], [0.035, 0.035], [-0.02, 0.06]], 0.008, { material: fm, bevel: 0.0015 });
    fb.position.set(L.footpeg.x, L.footpeg.y + 0.005, s * 0.132 - 0.004);
    add(`footpeg_bracket_${side}`, `Footrest bracket (${side})`, 'frame', fb, {
      desc: 'Welded footrest mount on the pivot gusset.', material: 'Steel, red paint', mass: 0.2, spec: '2 × M8',
      explode: [0, 0, s * 0.18], delay: 0.15,
    });
  }

  // ── linkage anchor & sidestand bracket ──
  const fd = L.link.frameDog;
  const dogA = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = plate([[fd.x - 0.02, fd.y - 0.016], [fd.x + 0.02, fd.y - 0.016], [fd.x + 0.045, 0.31], [fd.x + 0.02, 0.322], [fd.x - 0.02, fd.y + 0.012]], 0.006, { material: fm, bevel: 0.001, holes: [{ x: fd.x, y: fd.y, r: 0.006 }] });
    p.position.z = s * 0.034 - 0.003;
    dogA.add(p);
  }
  add('linkage_frame_bracket', 'Linkage frame bracket', 'frame', dogA, {
    desc: 'Clevis welded under the lower cross tube that anchors the Monocross connecting rods.', material: 'Steel, red paint', mass: 0.3, spec: 'M12 pivot bolt',
  });
  const ssb = plate([[-0.03, -0.02], [0.035, -0.02], [0.03, 0.03], [-0.025, 0.03]], 0.008, { material: fm, bevel: 0.0015 });
  ssb.position.set(0.615, 0.29, -0.08);
  add('sidestand_bracket', 'Sidestand bracket', 'frame', ssb, {
    desc: 'Bracket on the left of the lower cradle carrying the sidestand pivot and return spring.', material: 'Steel, red paint', mass: 0.2, spec: 'M10 pivot',
  });

  // ── weld beads (merged, one draw call) ──
  const wm = fm.clone(); wm.roughness = Math.min(1, (fm.roughness ?? 0.3) + 0.25);
  add('frame_welds', 'Frame welds', 'frame', mesh(mergeGeometryList(welds), wm, 'welds'), {
    desc: 'MIG fillet welds at the tube junctions (head tube, backbone/rear tubes, stays, cross-members).', material: 'Weld metal, red paint', mass: 0.1, spec: `${welds.length} beads`,
  });
  return { headTopPoint: headTop, dtEnd };
}
