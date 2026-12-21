// Aprilia SX 125 4T (2021 Euro 5 KT) configurator slot contract.
// Bike-root metres (+X forward, +Y up, +Z rider's right). The stock E5 exhaust mesh is
// shared with systems.js: one right-side underslung catalytic front pipe (OEM 2B007781)
// rising to the high right stainless silencer (OEM 2B007007, ~615 mm assembly at ~35°).
// The workshop data classifies every alternate SX 125 exhaust as sound-only, so apply()
// never hides the stock mesh or unrelated parts; it only reports the visual state.
import { V, makeLayout } from './layout.js';
import { bentPath } from '../../core/primitives.js';

const L = makeLayout();

export const sx125HeaderBendRadius = .035;

// Corner route shared by systems.js (the stock 3D geometry) and the slot declaration.
// Starts at the cylinder-head exhaust port and ends at the silencer inlet joint.
export const sx125ExhaustRoutes = {
  header: [
    L.exhaustPort.clone(),
    V(.852, .565, .031),
    V(.883, .509, .087),
    V(.893, .428, .127),
    V(.858, .352, .143),
    V(.804, .286, .150),
    V(.752, .252, .153),
    V(.700, .244, .154), // catalytic collector front
    V(.625, .240, .156),
    V(.548, .242, .158), // catalytic collector rear
    // Swing clear of the right pivot plate below the swingarm, then climb outboard of the brake hose.
    V(.494, .251, .173),
    V(.444, .293, .190),
    V(.414, .373, L.mufflerIn.z),
    // Lead straight into the slip joint along the silencer axis.
    L.mufflerIn.clone().lerp(L.outlet, -.08),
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
