// Aprilia SX 125 4T (2021 Euro 5 KT) configurator slot contract.
// Bike-root metres (+X forward, +Y up, +Z rider's right). The stock E5 exhaust mesh is
// shared with systems.js: one front pipe with its catalyst beside the cylinder (OEM 2B007781)
// rising to the high right stainless silencer (OEM 2B007007, ~615 mm assembly at ~35°).
// The workshop data classifies every alternate SX 125 exhaust as sound-only, so apply()
// never hides the stock mesh or unrelated parts; it only reports the visual state.
import { V, makeLayout } from './layout.js';
import { bentPath } from '../../core/primitives.js';

const L = makeLayout();

export const sx125HeaderBendRadius = .035;

// Corner route shared by systems.js (the stock 3D geometry) and the slot declaration.
// Order follows the 2021 exhaust fiche and side photo. Coordinates are photo estimates.
// Starts at the cylinder-head exhaust port and ends at the silencer inlet joint.
export const sx125ExhaustRoutes = {
  header: [
    L.exhaustPort.clone(),
    // U-bend in front of the head, then the catalytic collector beside the cylinder.
    V(.868, .582, .030),
    V(.906, .556, .084),
    V(.882, .528, .128),
    V(.835, .530, .138), // catalytic collector front
    V(.645, .578, .138), // catalytic collector rear
    // Behind the spar and its cover, over the engine bolt, then outwards behind the pivot plate.
    V(.600, .568, .100),
    V(.530, .545, .091),
    V(.470, .510, .092),
    V(.408, .478, .163),
    L.mufflerIn.clone().lerp(L.outlet, -.03),
    L.mufflerIn.clone(),
  ],
  can: { inlet: L.mufflerIn.clone(), outlet: L.outlet.clone() },
};

const headerPoints = bentPath(sx125ExhaustRoutes.header, sx125HeaderBendRadius, { maxSegLength: .025 });
const canDir = L.outlet.clone().sub(L.mufflerIn).normalize();
const canUp = V(0, 1, 0).addScaledVector(canDir, -canDir.y).normalize();
const canCentre = L.mufflerIn.clone().lerp(L.outlet, .5);
const canLength = L.mufflerIn.distanceTo(L.outlet);

export const sx125Slots = {
  rims: {
    frontPartIds: ['front_rim'],
    rearPartIds: ['rear_rim'],
  },
  tyres: {
    frontTyrePartId: 'front_tire',
    rearTyrePartId: 'rear_tire',
    frontRimWidth: 2.50,
    rearRimWidth: 3.50,
  },
  accessories: {},
  exhaust: {
    side: 'right',
    stockNodes: ['muffler'],
    headerNodes: [
      'header', 'exhaust_clamp', 'exhaust_gasket',
      'heat_shield', 'muffler_protection', 'silencer_protection',
    ],
    linkNodes: [],
    ports: [{ pos: sx125ExhaustRoutes.header[0].clone(), dir: sx125ExhaustRoutes.header[1].clone().sub(sx125ExhaustRoutes.header[0]).normalize() }],
    headerPaths: [{
      partId: 'header',
      kind: 'header',
      side: 'right',
      points: headerPoints,
    }],
    cans: [{
      side: 'right',
      headerExit: { pos: L.mufflerIn.clone(), dir: canDir.clone() },
      canMount: {
        pos: canCentre.clone(),
        dir: canDir.clone(),
        up: canUp.clone(),
        length: canLength,
        od: .128,
      },
      stockNodes: ['muffler'],
    }],
    apply(option, { vis, notes = [], register } = {}) {
      if (!option || !vis || vis.kind === 'stock') return {};
      const retained = 'stock E5 3D exhaust retained: complete pipe 2B007781 and stainless silencer 2B007007';
      if (vis.kind === 'sound-only') {
        // Explicit no-op for the visual model: never hide the stock pipe, can or shields.
        notes.push(`${option.name || 'Exhaust option'}: sound-only reference; ${retained}.`);
        return { hide: [], notes: ['No 3D exhaust, header, shield or unrelated part is hidden or replaced.'] };
      }
      // The SX 125 catalogue has no modelled alternate physical exhaust.
      notes.push(`${option.name || 'Exhaust option'}: physical fitment not modelled; ${retained}.`);
      return { hide: [], notes: ['No parts were changed.'] };
    },
  },
};
