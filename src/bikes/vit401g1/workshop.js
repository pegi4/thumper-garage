// Gen 1, MY2020–23. Route centres are in bike-root metres (+Z is rider's right).
import { bentPath } from '../../core/primitives.js';
import { V, makeLayout } from './layout.js';

const L = makeLayout();
const premufflerIn = V(.670, .213, .009);
const premufflerOut = V(.440, .224, .104);
const inlet = L.mufflerIn.clone();
const outlet = L.outlet.clone();
const axis = outlet.clone().sub(inlet).normalize();
const up = V(0, 1).addScaledVector(axis, -axis.y).normalize();
export const vitExhaustRoutes = {
  header: bentPath([
    L.exhaustPort, V(.963, .545, .010), V(.977, .489, .032),
    V(.976, .367, .035), V(.968, .272, .035), V(.921, .219, .028),
    V(.869, .212, .011), V(.798, .211, .010), premufflerIn,
  ], .039, { maxSegLength: .018 }),
  catalyst: { front: V(.817, .211, .010), rear: premufflerIn },
  premuffler: { inlet: premufflerIn, outlet: premufflerOut },
  link: bentPath([
    premufflerOut, V(.393, .226, .115), V(.333, .249, .161),
    V(.289, .297, .181), inlet.clone().addScaledVector(axis, -.026), inlet,
  ], .040, { maxSegLength: .018 }),
  can: { inlet, outlet, axis, up, length: inlet.distanceTo(outlet), od: .092 },
};

const stockNodes = ['muffler', 'silencer_protection', 'silencer_hanger'];
const headerNodes = ['header', 'exhaust_gasket', 'premuffler', 'heat_shield', 'exhaust_clamp', 'lambda_sensor'];
export const vitSlots = {
  rims: { frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'] },
  tyres: {
    frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire',
    frontRimWidth: 3.00, rearRimWidth: 4.00,
  },
  accessories: {},
  exhaust: {
    side: 'right', stockNodes, headerNodes, linkNodes: ['exhaust_link'],
    ports: [{
      pos: vitExhaustRoutes.header[0].clone(),
      dir: vitExhaustRoutes.header[1].clone().sub(vitExhaustRoutes.header[0]).normalize(),
    }],
    headerPaths: [
      { partId: 'header', kind: 'header', side: 'right', points: vitExhaustRoutes.header },
      { partId: 'exhaust_link', kind: 'link', side: 'right', points: vitExhaustRoutes.link },
    ],
    cans: [{
      side: 'right', stockNodes,
      headerExit: { pos: inlet.clone(), dir: axis.clone() },
      canMount: {
        pos: inlet.clone().lerp(outlet, .5), dir: axis.clone(), up: up.clone(),
        length: vitExhaustRoutes.can.length, od: vitExhaustRoutes.can.od,
      },
    }],
    apply(option, { vis, notes = [] } = {}) {
      if (!option || !vis || vis.kind === 'stock') return {};
      const note = `${option.name || 'Exhaust option'}: stock MY2020–23 3D exhaust retained.`;
      notes.push(note);
      return { hide: [] };
    },
  },
};
