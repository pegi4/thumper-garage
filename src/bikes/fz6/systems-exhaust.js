import { Color, DoubleSide, Mesh, MeshStandardMaterial } from 'three';
import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { V, batch } from './layout.js';
import { X, Y, Z, axis, bolt, pipe, radial } from './systems-mesh.js';
import { endDir, fz6Exhaust as routes, fz6Slots } from './workshop.js';

const metal = (color, roughness, finish) =>
  withFinish(new MeshStandardMaterial({ color, metalness: .88, roughness }), finish);
const brushed = metal(0xb7b9b9, .34, 'brushed');
const warm = metal(0x9b958b, .34, 'heatLight');
const shield = new MeshStandardMaterial({ color: 0xc6c9cb, metalness: .88, roughness: .3 });
const duct = metal(0x5f5850, .48, 'heatLight');
const shade = new MeshStandardMaterial({ color: 0x101112, metalness: .2, roughness: .8 });
const satin = metal(0x616365, .55, 'brushed');
const soot = metal(0x242223, .74, 'sooty');
const headerMat = new MeshStandardMaterial({ vertexColors: true, metalness: .92, roughness: .19 });
const heatColors = [new Color(0xc3b7a0), new Color(0xab957a), new Color(0xc9c1b1)];

function headerPipe(path, radius) {
  const colors = path.map((p, i) => {
    const t = 2 * i / (path.length - 1), j = Math.min(1, Math.floor(t));
    return heatColors[j].clone().lerp(heatColors[j + 1], t - j);
  });
  return pipe(path, radius, headerMat, { colors });
}

function weld(pos, dir, r, material = warm) {
  return axis(radial([[r - .001, -.003], [r + .0007, -.0016],
    [r + .0007, .0016], [r - .001, .003]], material), pos, dir);
}

function clamp(pos, dir, d) {
  return axis(P.exhaustClamp({ dia: d, width: .014, material: brushed }), pos, dir, 'z');
}

function buildHeader(part) {
  const { primary, secondary, balance, collector, catalyst, link } = routes;
  const header = [
    ...primary.map(path => headerPipe(path, .0165)),
    ...secondary.map(path => pipe(path, .021, warm)),
    pipe(balance, .009, satin),
    pipe(collector, .025, duct),
  ];
  const seals = [];
  for (const [i, { pos, dir }] of fz6Slots.exhaust.ports.entries()) {
    const leftStud = i === 3 ? -.016 : -.022;
    const flange = P.plate(P.roundedHull([[.022, 0, .006], [leftStud, 0, .006], [0, 0, .018]]),
      .005, { material: warm, holes: [{ x: 0, y: 0, r: .0168 }] });
    flange.position.z = .006;
    const clampFace = batch(flange, bolt(V(.022, 0, .009), Z, .005), bolt(V(leftStud, 0, .009), Z, .005));
    // Two fixing studs flank each port.
    P.placeOnAxis(clampFace, pos, pos.clone().add(dir), { axis: 'z', up: Y });
    header.push(clampFace);
    seals.push(axis(radial([[.014, 0], [.018, 0], [.018, .003], [.014, .003]], M.copper), pos, dir));
  }
  for (const path of secondary) header.push(weld(path[0], path[1].clone().sub(path[0]).normalize(), .022));
  header.push(weld(collector[0], collector[1].clone().sub(collector[0]).normalize(), .026, duct));
  // Swaged cone closes the step between the secondaries and the wider collector.
  header.push(axis(radial([[.018, -.014], [.0215, -.014], [.0262, -.001], [.0262, .006], [.018, .006]], duct),
    collector[0], collector[1].clone().sub(collector[0]).normalize()));
  const stockHeader = batch(...header);
  stockHeader.userData.paths = [...primary, ...secondary, balance, collector];
  part('header', '4–2–1 exhaust headers', 'exhaust', stockHeader, [.35, -.24, .24],
    'Four stainless primaries, a balance tube between cylinders 2 and 3, and two secondaries merging into one collector.',
    'Heat-tinted stainless steel', 3.35);
  part('exhaust_gasket', 'Exhaust port gaskets', 'exhaust', batch(...seals), [.29, .05, -.27],
    'Four crush seals between the cylinder head and header flanges.', 'Copper and graphite', .07);

  const [base, end] = catalyst;
  const len = base.distanceTo(end);
  const dir = end.clone().sub(base).normalize();
  const cat = axis(radial([[.022, 0], [.025, 0], [.025, .014], [.035, .031],
    [.035, len - .028], [.025, len - .013], [.025, len], [.022, len]], warm, 28), base, dir);
  // A pair of rolled beads stiffen the sleeve and frame the catalyst cartridge.
  const catalystPart = batch(cat, ...[.035, len - .031].map(t =>
    weld(base.clone().addScaledVector(dir, t), dir, .036, brushed)));
  catalystPart.userData.path = catalyst;
  part('exhaust_catalyst', 'Rising catalyst cartridge', 'exhaust', catalystPart, [-.15, -.17, .39],
    'Tapered catalytic converter behind the engine on the right, with a removable sleeve joint.',
    'Stainless steel and ceramic', 1.15);
  const linkPart = batch(pipe(link, .024, brushed),
    weld(link.at(-1).clone().addScaledVector(endDir(link), -.016), endDir(link), .025, satin));
  linkPart.userData.path = link;
  part('exhaust_link', 'Silencer inlet pipe', 'exhaust', linkPart, [-.19, -.10, .45],
    'Curved feed pipe rising from the catalyst to the underseat silencer.', 'Stainless steel', .42);
  part('exhaust_clamp', 'Exhaust slip-joint bands', 'exhaust', batch(
    clamp(base, dir, .050), clamp(end, dir, .050)), [.07, -.15, .41],
  'Steel bands securing the detachable catalyst assembly.', 'Stainless steel', .13);
}

function buildSilencer(part, L) {
  const sections = [
    [.078, .145, .004, .025, .829], [.048, .196, .009, .033, .840], [-.043, .225, .037, .050],
    [-.137, .224, .076, .070], [-.200, .223, .091, .065], [-.231, .197, .085, .046],
  ];
  const caseBody = P.loft(sections.map(([x, w, top, bottom, centre = .851]) =>
    ({ pos: [x, centre, 0], w, top, bottom, nTop: 2.8, nBottom: 2.3 })),
  { samples: 23, ring: 30, material: soot, caps: 'flat' });
  const shellSeam = [-1, 1].map(s => P.tube(sections.map(([x, w, top, bottom, centre = .851]) =>
    [x, centre, s * w * .496]), .002, { segments: 20, radial: 8, material: soot }));
  const neck = axis(radial([[.023, -.013], [.028, -.013], [.030, .006],
    [.030, .027], [.023, .027]], brushed), L.mufflerIn, endDir(routes.link));
  const caseParts = [caseBody, neck, ...shellSeam];
  const protectors = [];
  for (const tip of L.outlets) {
    const s = Math.sign(tip.z);
    const rear = X.clone().negate();
    // Two actual outlet stubs lead out of one transverse silencer shell.
    caseParts.push(axis(radial([[.018, -.039], [.026, -.039], [.026, -.007],
      [.022, .000], [.019, .000], [.017, -.005], [.017, -.039]], soot, 30), tip, rear));
    // Rolled rim, dark vent slot and dished centre around each outlet.
    const bezel = axis(radial([[.056, -.030], [.0585, -.024], [.057, -.014], [.053, -.010], [.0505, -.012], [.0505, -.030]], shield, 40), tip, rear);
    const vent = axis(radial([[.030, -.022], [.052, -.022], [.052, -.0195], [.030, -.0195]], shade, 32), tip, rear);
    const cone = axis(radial([[.026, -.034], [.045, -.020], [.0455, -.015], [.043, -.013], [.032, -.002], [.027, -.001], [.026, -.006]], shield, 40), tip, rear);
    protectors.push(bezel, vent, cone);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + .3, q = r => V(tip.x + .013, tip.y + r * Math.sin(a), tip.z + r * Math.cos(a));
      protectors.push(P.tube([q(.043), q(.053)], .0022, { material: shield, segments: 1, radial: 6 }));
    }
    // Cylindrical shield with the forward edge cut diagonally by the tail cover.
    const point = (t, a, r = .0585) => {
      const front = -.082 - .044 * Math.sin(a), x = tip.x + .024 + t * (front - tip.x - .024);
      const taper = r - .005 * t * t;
      return V(x, tip.y - .155 * (x - tip.x) + taper * Math.sin(a), tip.z + taper * Math.cos(a));
    };
    const rows = Array.from({ length: 7 }, (_, i) =>
      Array.from({ length: 37 }, (_, j) => point(i / 6, j * Math.PI / 18)));
    const sleeve = new Mesh(new P.GeoBuilder().grid(rows).build(), Object.assign(shield.clone(), { side: DoubleSide }));
    protectors.push(sleeve);
    // Five slanted louvres on the outer face.
    const outer = a => s > 0 ? a : Math.PI - a;
    for (let i = 0; i < 5; i++) {
      protectors.push(P.tube([-.42, -.1, .22].map((a, k) => point(.96 - i * .085 - k * .055, outer(a), .0588)),
        .0021, { material: shade, segments: 4, radial: 6 }));
    }
  }
  const silencer = batch(...caseParts);
  silencer.userData.inlet = L.mufflerIn;
  silencer.userData.outlets = L.outlets;
  part('muffler', 'Twin-outlet underseat silencer', 'exhaust', silencer, [-.39, .03, -.29],
    'Single formed shell fed from the right, with two recessed outlet tubes.', 'Stainless steel', 5.25);
  part('silencer_protection', 'Twin-tip silencer protector', 'exhaust', batch(...protectors), [-.47, -.11, .26],
    'Pressed silver side shields and two rolled outlet surrounds.', 'Brushed stainless steel', .48);
  const mounts = [-1, 1].flatMap(s => [
    P.rectTube([[-.073, .882, s * .091], [-.070, .921, s * .116], [-.051, .912, s * .127]],
      .023, .004, { bendRadius: .011, material: satin }),
    axis(radial([[.004, -.006], [.010, -.006], [.010, .006], [.004, .006]], M.rubber), V(-.061, .917, s * .121), Z),
    bolt(V(-.061, .917, s * .127), V(0, 0, s), .007),
  ]);
  part('silencer_hanger', 'Silencer stays and isolators', 'exhaust', batch(...mounts), [-.27, .16, -.41],
    'Rubber-isolated supports that carry the silencer beneath the seat rails.', 'Steel and rubber', .19);
}

export function buildExhaust({ part, L }) {
  buildHeader(part);
  buildSilencer(part, L);
}
