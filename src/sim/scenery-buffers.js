// The ground worker keeps the tree placement it already computed for terrain
// shading. Transfer buffers and simple metadata. No Three objects or live physics records
// survive the worker, and every ride gets its own mutable state.
import * as THREE from 'three';

function geometryBuffers(geo) {
  // All scenery attributes are ordinary Float32 arrays.
  return Object.entries(geo.attributes).map(([name, {array, itemSize}]) => ({ name, array, itemSize }));
}

export function sceneryGeometry(attributes) {
  const geo = new THREE.BufferGeometry();
  for (const { name, array, itemSize } of attributes) {
    geo.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
  }
  return geo;
}

export function furnitureGeometry({ attributes, index }) {
  const geo = sceneryGeometry(attributes);
  if (index) geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

// Retain double precision translations for rock visibility tests.
function packInstances(list) {
  const data = new Float64Array(list.length * 19);
  list.forEach(({m, c}, i) => {
    m.toArray(data, i * 19);
    c.toArray(data, i * 19 + 16);
  });
  return data;
}

export function sceneryInstances(data) {
  const list = [];
  for (let i = 0; i < data.length; i += 19) {
    const m = new THREE.Matrix4().fromArray(data, i);
    const c = new THREE.Color().fromArray(data, i + 16);
    list.push({ m, c, x: data[i + 12], z: data[i + 14] });
  }
  return list;
}

export function sceneryBuffers(world) {
  const trees = {};
  for (const [key, { near, far }] of Object.entries(world._treeGeometries())) {
    trees[key] = { near: geometryBuffers(near), far: geometryBuffers(far),
      instances: packInstances(world._treeLists[key]) };
  }
  const crowns = new Float64Array(world.treeCount * 3);
  let i = 0;
  for (const cell of world._treeGrid.values()) {
    for (const {x, z, r} of cell) {
      crowns[i++] = x;
      crowns[i++] = z;
      crowns[i++] = r;
    }
  }
  const { geos, placements, logs } = world._rockData();
  const rocks = { geos: geos.map(geometryBuffers), placements: placements.map(packInstances), logs: geometryBuffers(logs) };

  // Trees, rocks and fallen logs are registered in this order. Preserve their
  // ids and original terrain samples, including capsule endpoints for logs.
  const props = { tree: [], rock: [], log: [] };
  for (const p of world.props()) {
    props[p.kind].push(p.x, p.z, p.r, p.base, p.height);
    if (p.kind === 'log') props.log.push(p.ax, p.az, p.bx, p.bz);
  }
  for (const key of Object.keys(props)) props[key] = new Float64Array(props[key]);
  const { plain, glass, obstacles } = world._paddockData();
  const paddock = { plain: geometryBuffers(plain), glass: geometryBuffers(glass), obstacles };
  const grass = world._grassData();
  const furniture = world._furnitureData(true);
  for (const mesh of furniture.meshes) {
    const { geometry } = mesh;
    mesh.geometry = { attributes: geometryBuffers(geometry), index: geometry.index?.array };
  }
  return { trees, crowns, props, rocks, paddock, grass, furniture };
}

export function restoreScenery(world, { trees, crowns, props }) {
  world._treeLists = {};
  for (const [key, { instances }] of Object.entries(trees)) {
    world._treeLists[key] = sceneryInstances(instances);
  }
  world.treeCount = crowns.length / 3;
  const grid = world._treeGrid = new Map();
  for (let i = 0; i < crowns.length; i += 3) {
    const x = crowns[i], z = crowns[i + 1], r = crowns[i + 2];
    const k = Math.floor(x / 12) * 73856093 ^ Math.floor(z / 12) * 19349663;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push({ x, z, r });
  }
  for (const [kind, data] of Object.entries(props)) {
    for (let i = 0; i < data.length; i += kind === 'log' ? 9 : 5) {
      const o = { base: data[i + 3], height: data[i + 4] };
      if (kind === 'log') Object.assign(o, { shape: 'capsule', ax: data[i + 5], az: data[i + 6], bx: data[i + 7], bz: data[i + 8] });
      world._addObstacle(data[i], data[i + 1], data[i + 2], kind, o);
    }
  }
}
