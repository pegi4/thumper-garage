import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Enclosed parts of the hand-built engines. Keep external parts (drive chain,
// sprockets, controls and all covers) and every pivot active. The OEM DR has
// separate internal visibility metadata and handles this in its pose hook.
const enclosed = new Set(`
  crankshaft crank_pin main_bearing_left main_bearing_right main_bearings crank_main_bearings
  balancer_shaft balancer_drive_gear primary_drive_gear primary_driven_gear
  piston piston_ring_top piston_ring_second piston_ring_oil piston_rings piston_circlips
  conrod conrod_big_end_bearing big_end_bearing wrist_pin wrist_pin_circlips
  wrist_pin_circlip_left wrist_pin_circlip_right circlip_left circlip_right circlips
  camshaft cam_sprocket cam_drive_sprocket cam_chain cam_chain_guide cam_chain_guides
  clutch_basket clutch_hub clutch_centre clutch_springs clutch_steel_plates
  clutch_friction_plates clutch_pressure_plate
  mainshaft countershaft gearbox_mainshaft gearbox_countershaft
  shift_drum shift_forks shift_fork_main shift_fork_counter_a shift_fork_counter_b
  alternator_rotor flywheel_rotor magneto_rotor stator starter_clutch
  starter_idler_gears starter_idle_gear starter_reduction_gear
`.trim().split(/\s+/));
const numbered = /^(?:(?:main|counter)_gear|shift_fork|clutch_(?:steel|friction)_plate)_\d+$/;

// New internal IDs are scoped to the bike whose assembled geometry was checked.
// The SM 610 transmission casting, rocker skirt and timing cap enclose the
// output gears, cam hardware and springs throughout a full cycle.
// A35 adds the reduction gears and both centrifugal clutch carriers/shoes, all
// inside the left case or right clutch cover.
const enclosedByBike = {
  fz6: new Set([
    'pump_drive_gear',
    ...[1, 2, 3, 4].flatMap(n => [
      `piston_${n}`, `conrod_${n}`,
      `valve_intake_${n}_1`, `valve_intake_${n}_2`,
      `valve_exhaust_${n}_1`, `valve_exhaust_${n}_2`,
    ]),
  ]),
  sm610: new Set(`
    gear_1_input gear_1_output gear_2_input gear_2_output
    gear_3_input gear_3_output gear_4_input gear_4_output
    gear_5_input gear_5_output gear_6_input gear_6_output
    valve_intake_left valve_intake_right valve_exhaust_left valve_exhaust_right
    valve_intake_left_spring valve_intake_right_spring
    valve_exhaust_left_spring valve_exhaust_right_spring
    crank_timing_gear primary_gear rocker_intake rocker_exhaust
    balancer_drive clutch_pack decompressor balancer starter_idler oil_pump
  `.trim().split(/\s+/)),
  tomos_a35: new Set(`
    reduction_pinion reduction_gear
    clutch_hub_1 clutch_shoes_1 clutch_hub_2 clutch_shoes_2
  `.trim().split(/\s+/)),
  // The SX 125 valve cover, head, crankcases and clutch/stator covers enclose
  // the valvetrain, six-speed gear cluster, clutch pack, oil/water pumps and
  // counterbalancer throughout the stroke. Keep the external covers, spark
  // plug, thermostat and starter visible.
  sx125: new Set(`
    valve_intake_left valve_intake_right valve_exhaust_left valve_exhaust_right
    valve_spring_intake_left valve_spring_intake_right
    valve_spring_exhaust_left valve_spring_exhaust_right
    bucket_intake_left bucket_intake_right bucket_exhaust_left bucket_exhaust_right
    camshaft_intake camshaft_exhaust cam_sprocket_intake cam_sprocket_exhaust
    crank_timing_gear primary_gear
    gear_1_input gear_1_output gear_2_input gear_2_output
    gear_3_input gear_3_output gear_4_input gear_4_output
    gear_5_input gear_5_output gear_6_input gear_6_output
    clutch_disc clutch_pressure clutch_spring clutch_pack
    oil_filter oil_pump water_pump_impeller water_pump_shaft
    balancer balancer_drive
  `.trim().split(/\s+/)),
  // The Vitpilen 401 valve cover, head, crankcases and clutch/stator covers
  // enclose the valvetrain, six-speed cluster, clutch pack, pumps and
  // counterbalancer throughout the stroke. Keep covers, caps, spark plug and
  // the externally splined countershaft end visible.
  vit401g1: new Set(`
    valve_intake_left valve_intake_right valve_exhaust_left valve_exhaust_right
    valve_spring_intake_left valve_spring_intake_right
    valve_spring_exhaust_left valve_spring_exhaust_right
    rocker_intake rocker_exhaust
    camshaft_intake camshaft_exhaust cam_sprocket_intake cam_sprocket_exhaust
    crank_timing_gear primary_gear
    gear_1_input gear_1_output gear_2_input gear_2_output
    gear_3_input gear_3_output gear_4_input gear_4_output
    gear_5_input gear_5_output gear_6_input gear_6_output
    clutch_pack oil_pump balancer balancer_drive
  `.trim().split(/\s+/)),
  // Gen 2 has different side covers. The primary pinion and oil pump extend
  // past the modeled castings. Keep the chain guides in the shadow pass.
  vit401g2: new Set(`
    piston conrod wrist_pin magneto_rotor stator
    valve_intake_left valve_intake_right valve_exhaust_left valve_exhaust_right
    valve_spring_intake_left valve_spring_intake_right
    valve_spring_exhaust_left valve_spring_exhaust_right
    rocker_intake rocker_exhaust camshaft_intake camshaft_exhaust
    cam_sprocket_intake cam_sprocket_exhaust crank_timing_gear
    gear_1_input gear_1_output gear_2_input gear_2_output
    gear_3_input gear_3_output gear_4_input gear_4_output
    gear_5_input gear_5_output gear_6_input gear_6_output
    clutch_friction_plates clutch_pressure_plate mainshaft shift_drum shift_forks
    balancer balancer_drive water_pump_rotor
  `.trim().split(/\s+/)),
  // The K84 castings cover these meshes, including the clutch stack and
  // both valve banks. Keep the long crankshaft and articulated chains.
  f900xr: new Set([
    ...[1, 2].flatMap(n => [
      `piston_${n}`, `conrod_${n}`,
      ...['intake', 'exhaust'].flatMap(type => [
        `valve_${type}_${n}_1`, `valve_${type}_${n}_2`,
        `follower_${type}_${n}_1`, `follower_${type}_${n}_2`,
      ]),
    ]),
    ...[1, 2, 3, 4, 5, 6].flatMap(n => [`main_gear_${n}`, `counter_gear_${n}`]),
    ...`
      camshaft_intake camshaft_exhaust cam_drive_sprocket cam_chain_guides
      alternator_rotor stator
      primary_drive_gear primary_driven_gear mainshaft shift_drum shift_forks
      clutch_basket clutch_hub clutch_pressure_plate
      balance_drive balancer_rear balancer_front
      oil_pump oil_pump_pickup pump_drive_gear water_impeller
    `.trim().split(/\s+/),
  ]),
};
// The newer engines have different castings and side-cover clearances.
// Use their assembly-specific IDs instead of inheriting the older allow-list.
const scopedOnly = new Set(['vit401g2', 'f900xr']);
// The street bikes have exposed countershaft ends. Articulated chains and
// the Fazer's longer shafts can affect the shadow map through the castings.
const keepVisibleByBike = {
  fz6: new Set(['countershaft', 'cam_chain', 'crankshaft', 'mainshaft']),
  sx125: new Set(['countershaft', 'cam_chain']),
  vit401g1: new Set(['countershaft', 'cam_chain']),
};

// Hide only visible leaf meshes. Parent groups can also carry external parts,
// and individual meshes can already be hidden by a configurator override.
export function hideEnclosedParts(model) {
  const hidden = [];
  if (model.userData?.internals) return hidden;
  const bikeSet = enclosedByBike[model.id];
  const keepVisible = keepVisibleByBike[model.id];
  const useSharedIds = !scopedOnly.has(model.id);
  model.root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.children.length) return;
    const id = mesh.userData.partId;
    if (!keepVisible?.has(id) && (bikeSet?.has(id) || (useSharedIds && (enclosed.has(id) || numbered.test(id))))) {
      mesh.visible = false;
      hidden.push(mesh);
    }
  });
  return hidden;
}

// Compile each ordinary mesh material once per vertex layout. Keep the actual
// scene as the target for lights, fog and environment. The flat list borrows
// objects without reparenting them and includes hidden effects and ghosts.
export function rideCompileList(scene, garage, contact) {
  const list = new THREE.Group();
  const seen = new Set();
  function visit(o) {
    if (o === garage || o === contact) return;
    if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
      const g = o.geometry;
      if (o.children.length === 0 && o.constructor === THREE.Mesh && !Array.isArray(o.material) && !o.morphTargetInfluences) {
        const a = g.attributes;
        const key = [o.material.id, !!a.position, !!a.normal, !!a.tangent, a.color?.itemSize].join('/');
        if (seen.has(key)) return;
        seen.add(key);
      }
      list.children.push(o);
      // Three traverses any descendants of the selected object itself.
      return;
    }
    for (const child of o.children) visit(child);
  }
  visit(scene);
  return list;
}

// A shared material is insufficient: finishes sample object coordinates.
// Combine only opaque leaves already in the same local space. Keep the rig
// and original meshes intact so pose hooks and garage selection still work.
function aligned(o) {
  return o.matrixAutoUpdate && o.matrixWorldAutoUpdate && !o.position.lengthSq() &&
    o.quaternion.x === 0 && o.quaternion.y === 0 && o.quaternion.z === 0 &&
    o.scale.x === 1 && o.scale.y === 1 && o.scale.z === 1;
}

function snapshot(o) {
  const g = o.geometry;
  const attributes = Object.entries(g.attributes).map(([name, a]) => ({ name, a, version: a.version }));
  return { o, g, attributes, index: g.index, indexVersion: g.index?.version };
}

function unchanged(mesh, { o, g, attributes, index, indexVersion }) {
  if (o.geometry !== g || o.material !== mesh.material || o.visible || o.children.length || o.renderOrder || o.layers.mask !== 1 ||
      o.castShadow !== mesh.castShadow || o.receiveShadow !== mesh.receiveShadow ||
      g.drawRange.start || g.drawRange.count !== Infinity || g.index !== index || index?.version !== indexVersion) return false;
  let count = 0;
  for (const name in g.attributes) count++;
  if (count !== attributes.length) return false;
  for (const { name, a, version } of attributes) {
    if (g.attributes[name] !== a || a.version !== version) return false;
  }
  for (let p = o; p !== mesh.parent; p = p.parent) {
    if (!p || !aligned(p) || (p !== o && !p.visible)) return false;
  }
  return true;
}

export function batchRideParts(model) {
  const groups = new Map(), batches = [];
  if (model.userData?.internals) return batches;
  model.root.traverseVisible(o => {
    if (o.constructor !== THREE.Mesh || !o.userData.partId || o.children.length ||
        o.morphTargetInfluences || o.customDepthMaterial || o.customDistanceMaterial || !o.frustumCulled ||
        !aligned(o) || o.renderOrder || o.layers.mask !== 1) return;
    const g = o.geometry, m = o.material;
    if (Array.isArray(m) || m.transparent || m.transmission || !m.visible || m.isShaderMaterial || m.blending !== THREE.NormalBlending ||
        m.wireframe || !g.attributes.position || o.onBeforeRender !== THREE.Mesh.prototype.onBeforeRender ||
        o.onAfterRender !== THREE.Mesh.prototype.onAfterRender ||
        Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute ||
          a.isGLBufferAttribute || a.usage !== THREE.StaticDrawUsage) ||
        g.drawRange.start || g.drawRange.count !== Infinity || g.isInstancedBufferGeometry) return;
    let parent = o.parent;
    while (parent !== model.root && parent.isGroup && !parent.renderOrder && aligned(parent)) {
      parent = parent.parent;
    }
    const layout = Object.entries(g.attributes).map(([name,a]) => [name,a.itemSize,a.normalized,a.array.constructor.name,a.gpuType].join(':'));
    const key = [parent.id, m.id, o.castShadow, o.receiveShadow, !!g.index, ...layout].join('/');
    if (!groups.has(key)) groups.set(key, { parent, sources: [] });
    groups.get(key).sources.push(o);
  });
  for (const { parent, sources } of groups.values()) {
    if (sources.length < 2) continue;
    const first = sources[0];
    const geo = mergeGeometries(sources.map(o => o.geometry));
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, first.material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    parent.add(mesh);
    for (const o of sources) o.visible = false;
    batches.push({ mesh, sources, state: sources.map(snapshot) });
  }
  return batches;
}

// A part can start at identity but articulate or flex later (e.g. APN
// control cables). Retire that batch before rendering the changed pose.
export function updateRideBatches(batches, dispose = false) {
  for (let i = batches.length - 1; i >= 0; i--) {
    const { mesh, sources, state } = batches[i];
    if (!dispose && mesh.parent) {
      let j = 0;
      while (j < state.length && unchanged(mesh, state[j])) j++;
      if (j === state.length) continue;
    }
    for (const o of sources) o.visible = true;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    batches.splice(i, 1);
  }
}
