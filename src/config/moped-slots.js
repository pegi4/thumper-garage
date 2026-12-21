// The model merges meshes within parts. Swap complete parts, keeping
// the original elbow, frame mount and the wheel materials intact.
import { Group, Vector3 } from 'three';
import { lathe } from '../core/primitives.js';
import { M } from '../core/materials.js';

function chamber({ geometry, name }, elbow, reach) {
  // Acoustic lengths are estimates, not packaging drawings. Preserve cone
  // proportions in the space from the elbow to the rear mudguard, with
  // most of the stinger nested inside the silencer. Diameters are in mm.
  const cones = geometry.parts.filter(p => ['diffuser', 'belly', 'reflector'].includes(p.role));
  const stinger = geometry.parts.find(p => p.role === 'stinger');
  // A packed stinger has a sleeve over the exit tube, no separate can.
  const tail = geometry.parts.find(p => p.role === 'silencer') ||
    (stinger.packed && { D: stinger.packed.D, core: stinger.d0, L: stinger.L });
  const coneLength = reach - (tail ? tail.L + .047 : stinger.L);
  const length = cones.reduce((sum, p) => sum + p.L, 0);
  const object = new Group();
  object.position.set(...elbow);
  const turn = (profile, material) => object.add(lathe(profile.reverse(), { axis: 'x', material, segments: 32 }));
  let x = 0;
  const profile = [[cones[0].d0 / 2000, x]];
  for (const p of cones) {
    x -= p.L * coneLength / length;
    const r = p.d1 / 2000;
    profile.push([r, x + .002], [r + .001, x], [r, x - .002]);
  }
  const steel = /chrome/i.test(name) ? M.polishedAlu : M.exhaustBlack;
  if (!tail) {
    const bore = stinger.d1 / 2000;
    profile.push([bore, -reach], [bore - .001, -reach], [bore - .001, x]);
    turn(profile, steel);
    object.userData.outlet = new Vector3(-reach, 0, 0);
    object.userData.bodyRadius = bore;
    return object;
  }
  profile.push([cones.at(-1).d1 / 2000, x - .04]);
  turn(profile, steel);
  const radius = tail.D / 2000;
  x -= .035;
  const end = x - tail.L, core = tail.core / 2000;
  turn([[core, x], [radius - .003, x], [radius, x - .003], [radius, end + .003],
    [radius - .003, end], [core, end], [core, end - .012], [core - .001, end - .012],
    [core - .001, end + .025]], M.aluminum);
  object.userData.outlet = new Vector3(end - .012, 0, 0);
  object.userData.bodyRadius = radius;
  return object;
}

export function mopedSlots({ elbow, shellOutlet, reach, rackParts, wheelParts = ['rim'] }) {
  return {
    rims: { frontPartIds: wheelParts.map(p => 'front_' + p), rearPartIds: wheelParts.map(p => 'rear_' + p) },
    tyres: { frontTyrePartId: 'front_tire', rearTyrePartId: 'rear_tire' },
    accessories: { rack: { partIds: rackParts } },
    exhaust: {
      apply(option, { register }) {
        switch (option.visual.kind) {
          case 'insert': return { hide: ['silencer_baffle'], outlet: shellOutlet };
          case 'straight': return { hide: ['silencer', 'silencer_baffle', 'silencer_bracket'], outlet: elbow };
          case 'chamber':
            register({ id: 'am_exhaust_can', name: option.name, group: 'exhaust', object: chamber(option, elbow, reach),
              explode: [-.19, -.122, .267], info: { desc: option.visual.label, source: option.provenance, material: option.materials } });
            return { hide: ['silencer', 'silencer_baffle'] };
          default: return {};
        }
      },
    },
  };
}
