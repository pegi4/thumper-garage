import { bentPath } from '../../core/primitives.js';
import { makeLayout, V } from './layout.js';

const L = makeLayout();
const route = (points, radius) => bentPath(points, radius, { maxSegLength: .021 });
const merge = V(1.002, .205, .024);
const catFront = V(.992, .199, .024);
const catBack = V(.737, .190, .051);
export const endDir = path => path.at(-1).clone().sub(path.at(-2)).normalize();

const primary = L.exhaustPorts.map((p, i) => route([
  p, V(1.115, .507, p.z), V(1.118 + i * .007, .445, p.z),
  V(1.119 + i * .009, .299, p.z), V(1.106 + i * .012, .234, p.z),
  V(1.074, .205, p.z), merge,
], .047));
const collector = [merge, catFront];
const catalyst = [catFront, catBack];
const link = route([catBack, V(.689, .188, .069), V(.632, .190, .120),
  V(.588, .192, .136), L.mufflerIn], .045);

export const f900xrExhaust = { primary, collector, catalyst, link, outlet: L.outlet };

const stockNodes = ['muffler', 'silencer_end_cap', 'silencer_protection', 'silencer_hanger'];
const headerNodes = ['header', 'exhaust_gasket', 'exhaust_heat_shield', 'oxygen_sensors'];
const linkNodes = ['exhaust_catalyst', 'exhaust_link', 'exhaust_clamp'];
const dir = V(-.91, .415).normalize();
const headerExit = { pos: L.mufflerIn, dir: endDir(link) };
const canMount = { pos: V(.294, .308, .188), dir, up: V(dir.y, -dir.x), length: .510, od: .140 };

export const f900xrSlots = {
  rims: { frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'] },
  tyres: {
    frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire',
    frontRimWidth: 3.50, rearRimWidth: 5.50,
  },
  accessories: {},
  exhaust: {
    side: 'right', stockNodes, headerNodes, linkNodes, headerExit, canMount,
    cans: [{ side: 'right', stockNodes, headerExit, canMount }],
    ports: primary.map(points => ({
      pos: points[0], dir: points[1].clone().sub(points[0]).normalize(),
    })),
    headerPaths: [
      ...primary.map((points, i) => ({ partId: 'header', kind: 'header', side: i ? 'right' : 'left', points })),
      { partId: 'header', kind: 'header', side: 'right', points: collector },
      { partId: 'exhaust_catalyst', kind: 'link', side: 'right', points: catalyst },
      { partId: 'exhaust_link', kind: 'link', side: 'right', points: link },
    ],
    apply(option, { vis } = {}) {
      if (!option || vis?.kind === 'stock') return {};
      return { notes: [`${option.name}: sound-only option with the stock right-side exhaust.`] };
    },
  },
};
