// SM 610 configurator contract, in bike-root metres (+X forward, +Y up, +Z right).
// Keep this independent of the model build: registration can land after the workshop.
import { Vector3 } from 'three';
import { buildExhaustSystem, pipeAlong } from '../../core/aftermarket/exhaust.js';
import { bentPath } from '../../core/primitives.js';

const v = (p) => new Vector3(...p);
const join = [.62, .48, -.145];
const inlet = [.395, .615, -.15];
const outlet = [-.12, .875, -.15];
const flow = v(outlet).sub(v(inlet)).normalize();

// Pressed guards carried by the stock pipe and the stock can.
const guards = { full: ['exhaust_guard_front', 'exhaust_guard_pipe'], can: ['silencer_guard'] };

export const sm610HeaderBendRadius = .05;
export const sm610ExhaustRoutes = {
  // Both primaries leave on the left, as in fiche 051023 and brochure img-003/011. Bend points are photo
  // estimates; the ports, the join and the collector end are the fixed workshop connections.
  // Left: drop under the radiator, pass around the cradle tube and run back above the other pipe.
  header_left: [
    [.956, .692, -.040], [.973, .691, -.042], [.975, .671, -.057], [.987, .651, -.102],
    [1.046, .631, -.108], [1.038, .585, -.126],
    [.985, .552, -.150], [.870, .549, -.154], [.795, .546, -.154], [.707, .508, -.150], join,
  ],
  // Right: splay around the right cradle tube, loop down and cross in front of both tubes to the left.
  header_right: [
    [.956, .692, .040], [.973, .691, .042], [.982, .682, .080], [1.052, .665, .085],
    [1.044, .585, .110], [1.037, .500, .085], [1.037, .456, .020], [1.031, .452, -.085],
    [.980, .456, -.140], [.900, .480, -.157], [.800, .511, -.157], [.715, .498, -.152], join,
  ],
  collector: [join, [.558, .495, -.16], [.475, .574, -.161], inlet],
};
const path = (partId, side, bendRadius) => ({
  partId, kind: 'header', side,
  points: bentPath(sm610ExhaustRoutes[partId], bendRadius, { maxSegLength: .025 }),
});

export const sm610Slots = {
  rims: { frontPartIds: ['front_rim'], rearPartIds: ['rear_rim'] },
  tyres: {
    frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire',
    frontRimWidth: 3.5, rearRimWidth: 4.25,
  },
  accessories: {},
  exhaust: {
    side: 'left',
    stockNodes: ['muffler'],
    headerNodes: ['header_left', 'header_right', 'collector'],
    linkNodes: [],
    ports: [
      { pos: v(sm610ExhaustRoutes.header_left[0]), dir: v([1, -.08, -.01]).normalize() },
      { pos: v(sm610ExhaustRoutes.header_right[0]), dir: v([1, -.08, .01]).normalize() },
    ],
    headerPaths: [
      path('header_left', 'left', sm610HeaderBendRadius),
      path('header_right', 'right', sm610HeaderBendRadius),
      path('collector', 'left', .023 * 3.2),
    ],
    cans: [{
      side: 'left',
      headerExit: { pos: v(inlet), dir: flow.clone() },
      canMount: {
        pos: v(inlet).lerp(v(outlet), .5), dir: flow.clone(), up: v([0, 1, 0]),
        length: v(inlet).distanceTo(v(outlet)), od: .121,
      },
      stockNodes: ['muffler'],
    }],
    apply(option, { model, vis, notes, register }) {
      if (!option || vis.kind === 'stock') return {};
      if (vis.kind === 'sound-only') {
        return { hide: [], notes: ['Straight pipe is a sound-only reference; the stock 3D exhaust is retained.'] };
      }
      const label = option.virtual ? option.name : `${option.brand} ${String(option.model || '').split(/[(,]/)[0].trim()}`;
      const sys = buildExhaustSystem(vis, sm610Slots.exhaust, { label });
      notes.push(...sys.notes);
      if (vis.kind === 'full') {
        const headers = sys.objects.find((o) => o.id === 'am_exhaust_header')?.object;
        const oldCollector = headers?.getObjectByName('header_2');
        if (headers && oldCollector) {
          headers.remove(oldCollector);
          oldCollector.geometry.dispose();
          // Existing generator shares the primary radius across paths; the actual collector is Ø46 mm.
          headers.add(pipeAlong(sm610Slots.exhaust.headerPaths[2].points, .023,
            { tint: vis.header.material === 'titanium' ? 'titanium' : 'stainless', tintFrom: .45, name: 'collector' }));
        }
      }
      for (const o of sys.objects) {
        const ref = model.partById.get(o.replaces);
        register({
          id: o.id, name: o.name, group: 'exhaust', object: o.object, parent: model.root,
          explode: ref?.explode || [0, .1, .4], explodeDelay: ref?.explodeDelay || 0,
          info: {
            desc: `${option.name}. ${option.sound || ''}`.trim(), material: option.materials || vis.canister.material,
            spec: `${Math.round(vis.canister.length * 1000)} mm × Ø${Math.round(vis.canister.od * 1000)} mm can · Ø33 mm primaries${vis.kind === 'full' ? ' · Ø46 mm collector' : ''}`,
            source: option.provenance, aftermarket: !option.id.startsWith('sm610-fullpower'),
          },
        });
      }
      return { hide: [...sys.hide, ...guards.can, ...(vis.kind === 'full' ? guards.full : [])]
        .filter(id => model.partById.has(id)) };
    },
  },
};
