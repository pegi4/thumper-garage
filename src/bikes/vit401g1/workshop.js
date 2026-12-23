// Gen 1, MY2020–23. Route centres are in bike-root metres (+Z is rider's right).
import { bentPath } from '../../core/primitives.js';
import { V, makeLayout } from './layout.js';

const L = makeLayout();
const catalystRear = V(.670, .213, .009);
const premufflerIn = V(.548, .216, .024);
const premufflerOut = V(.405, .236, .118);
const inlet = L.mufflerIn.clone();
const outlet = L.outlet.clone();
const axis = outlet.clone().sub(inlet).normalize();
const up = V(0, 1).addScaledVector(axis, -axis.y).normalize();
export const vitExhaustRoutes = {
  header: bentPath([
    L.exhaustPort, V(.957, .551, .010), V(.9565, .500, .030),
    V(.972, .378, .035), V(.969, .272, .035), V(.914, .219, .028),
    V(.866, .212, .011), V(.798, .211, .010), catalystRear, V(.610, .213, .012), premufflerIn,
  ], .039, { maxSegLength: .018 }),
  catalyst: { front: V(.817, .211, .010), rear: catalystRear },
  premuffler: { inlet: premufflerIn, outlet: premufflerOut },
  link: bentPath([
    // Short elbow into the silencer's cone, as in the MY22 right photo.
    premufflerOut, V(.384, .235, .137), V(.350, .237, .167),
    V(.318, .251, .178), inlet.clone().addScaledVector(axis, -.040), inlet,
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
