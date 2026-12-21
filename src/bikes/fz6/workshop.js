import { bentPath } from '../../core/primitives.js';
import { makeLayout, V } from './layout.js';

const L = makeLayout();
const startDir = path => path[1].clone().sub(path[0]).normalize();
export const endDir = path => path.at(-1).clone().sub(path.at(-2)).normalize();
const exhaustPath = (points, radius) => bentPath(points, radius, { maxSegLength: .027 });
const pairs = [V(.969, .172, -.061), V(.969, .172, .066)];
const collector = V(.838, .173, .120);
const valve2 = V(1.073, .281, L.cylZ[1]);
const valve3 = V(1.073, .281, L.cylZ[2]);
const catStart = V(.434, .526, .085);
const catEnd = V(.361, .645, .083);

// The fiche confirms the balance tube joining 2 and 3. Adjacent primaries
// feed each secondary in this reconstruction, leaving the balance tube between them.
export const fz6Exhaust = {
  primary: L.exhaustPorts.map((p, i) => exhaustPath([
    p, V(1.070, .491, p.z), V(1.065 + .013 * Math.abs(p.z) / .108, .420, p.z), V(1.068 + .015 * Math.abs(p.z) / .108, .281, p.z),
    V(1.062, .211, p.z), V(1.020, .174, p.z), pairs[Math.floor(i / 2)],
  ], .044)),
  balance: [valve2, valve3],
  secondary: pairs.map(p => exhaustPath([
    p, V(.927, .170, p.z), V(.899, .168, p.z < 0 ? .045 : .090), collector,
  ], .040)),
  collector: exhaustPath([
    collector, V(.716, .172, .123), V(.606, .172, .108), V(.493, .173, .071),
    V(.399, .174, .069), V(.384, .202, .071), V(.389, .255, .077), V(.436, .304, .082),
    V(.463, .355, .084), V(.465, .464, .083), catStart,
  ], .055),
  catalyst: [catStart, catEnd],
  link: exhaustPath([catEnd, V(.306, .681, .082), V(.219, .741, .082),
    V(.115, .774, .081), L.mufflerIn], .043),
  outlets: L.outlets,
};

const { primary, secondary, balance, collector: foot, catalyst, link, outlets } = fz6Exhaust;
const stockNodes = ['muffler', 'silencer_protection', 'silencer_hanger'];
const headerNodes = ['header', 'exhaust_gasket'];
const linkNodes = ['exhaust_catalyst', 'exhaust_link', 'exhaust_clamp'];
const inletDir = endDir(link);
const cans = outlets.map((tip, index) => {
  const side = index === 0 ? 'left' : 'right';
  const axis = V(-1, .185).normalize();
  return {
    side, stockNodes,
    headerExit: { pos: L.mufflerIn.clone(), dir: inletDir.clone() },
    canMount: {
      pos: tip.clone().addScaledVector(axis, -.115),
      dir: axis, up: V(axis.y, -axis.x), length: .230, od: .109,
    },
  };
});

export const fz6Slots = {
  rims: { frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'] },
  tyres: {
    frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire',
    frontRimWidth: 3.50, rearRimWidth: 5.50,
  },
  accessories: {},
  exhaust: {
    side: 'both', stockNodes, headerNodes, linkNodes, cans,
    headerExit: cans[1].headerExit, canMount: cans[1].canMount,
    ports: primary.map(path => ({ pos: path[0].clone(), dir: startDir(path) })),
    headerPaths: [
      ...primary.map((points, i) => ({ partId: 'header', kind: 'header', side: i < 2 ? 'left' : 'right', points })),
      ...secondary.map((points, i) => ({ partId: 'header', kind: 'header', side: i === 0 ? 'left' : 'right', points })),
      { partId: 'header', kind: 'other', side: 'both', points: balance },
      { partId: 'header', kind: 'header', side: 'right', points: foot },
      { partId: 'exhaust_catalyst', kind: 'link', side: 'right', points: catalyst },
      { partId: 'exhaust_link', kind: 'link', side: 'right', points: link },
    ],
    apply(option, { vis, notes = [] } = {}) {
      if (!option || !vis || vis.kind === 'stock') return {};
      notes.push(`${option.name || 'Exhaust option'} uses the stock Fazer exhaust geometry.`);
      return { hide: [] };
    },
  },
};
