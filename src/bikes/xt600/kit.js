// Shared build kit for the XT600 modules: palette (from specs.colors[colorIndex]), part registration
// helper with defaults, and a few small geometry helpers that are specific to this bike.
import * as THREE from 'three';
import { M, paint, plastic, powder } from '../../core/materials.js';

// The catalogue swatches are plain crimsons. The 1988 brochure shows warmer reds, with the vinyl (seat, fork boots) lighter and
// more orange than the plastic, and yellower gold rims. Photo readings, so estimates; no factory colour values were found.
const BROCHURE = { '#d3202b': '#d42a22', '#c71f29': '#d53a28', '#c81d27': '#cb2a22', '#c9a24c': '#d2a83c' };
const tone = (hex) => BROCHURE[String(hex).toLowerCase()] || hex;

export function makePalette(specs, colorIndex = 0) {
  const cols = specs.colors || [];
  const c = cols[Math.min(Math.max(0, colorIndex | 0), cols.length - 1)] || {};
  const primary = c.primary || '#f3f2ed', secondary = tone(c.secondary || '#d3202b');
  const frameCol = tone(c.frame || '#c81d27'), rims = tone(c.rims || '#c9a24c'), seatCol = tone(c.seat || '#c71f29');
  return {
    scheme: c,
    primary, secondary, frameCol, rimsCol: rims, seatCol, accent: c.accent || '#141414',
    white: paint(primary, { roughness: 0.28 }), // painted steel tank
    // moulded PP/PE (fenders, panels, cowl, scoops): satin, not lacquer — the shared gloss plastic's
    // clearcoat mirrored the dark studio as smudgy grey/maroon bands across the scoops and side covers
    whitePlastic: satinPlastic(primary),
    redPlastic: satinPlastic(secondary),
    redPaint: paint(secondary, { roughness: 0.3 }),
    frame: paint(frameCol, { roughness: 0.32 }), // glossy red frame
    rim: new THREE.MeshStandardMaterial({ color: new THREE.Color(rims), metalness: 0.65, roughness: 0.36 }),
    seat: new THREE.MeshStandardMaterial({ color: new THREE.Color(seatCol), metalness: 0, roughness: 0.62 }),
    blackPaint: paint('#151515', { roughness: 0.5 }),
    engineBlack: new THREE.MeshStandardMaterial({ color: 0x1a1a1b, metalness: 0.45, roughness: 0.55 }),
    finEdge: new THREE.MeshStandardMaterial({ color: 0xaeb1b4, metalness: 1, roughness: 0.3 }), // machined fin edges: bright but satin, not mirror chrome
    cases: new THREE.MeshPhysicalMaterial({ color: 0x1e1f21, metalness: 0.35, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }), // 2KF engine: satin black cases (1988 brochure)
    hub: new THREE.MeshStandardMaterial({ color: 0x1c1c1d, metalness: 0.5, roughness: 0.5 }), // hubs: low-gloss black (fiche 34L-25111 / 2KF-25311)
    spokes: new THREE.MeshStandardMaterial({ color: 0xb4b8bc, metalness: 0.85, roughness: 0.36 }), // bright plated in both brochure photos
    swingarm: new THREE.MeshPhysicalMaterial({ color: 0xb9bcbf, metalness: 0.75, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.15 }), // box-section steel, silver paint
    forkLeg: new THREE.MeshStandardMaterial({ color: 0xcdd0d3, metalness: 0.7, roughness: 0.4 }), // silver lower legs, bright in every photo
    disc: new THREE.MeshStandardMaterial({ color: 0xd2d4d6, metalness: 0.85, roughness: 0.33 }), // ground stainless
    rack: powder('#161616', { roughness: 0.45 }),
    // OEM finishes from the 1987 2KF EUR fiche (research/xt600/colours.json):
    // fork boots 43F-23191 Chappy Red on the red/white bike (black on the other schemes)
    gaiter: new THREE.MeshStandardMaterial({ color: new THREE.Color(colorIndex === 0 ? seatCol : '#151515'), metalness: 0, roughness: 0.66 }),
    // rear shock 2KF-22210-00-33 and its spring 2KF-22212-00-33: Yamaha Black
    shockSpring: '#141414',
    // driven sprocket 5Y1-25439-20-33: Yamaha Black
    sprocket: new THREE.MeshStandardMaterial({ color: 0x1d1d1e, metalness: 0.7, roughness: 0.42 }),
    // footrests / brake pedal suffix -90 "Uni-chrome (black)": dark black-chromate steel
    uniBlack: new THREE.MeshStandardMaterial({ color: 0x2b2b2d, metalness: 0.85, roughness: 0.34 }),
  };
}

const _satin = new Map();
function satinPlastic(col) {
  const k = new THREE.Color(col).getHex();
  if (!_satin.has(k)) {
    const m = new THREE.MeshPhysicalMaterial({ color: k, metalness: 0, roughness: 0.46, clearcoat: 0.22, clearcoatRoughness: 0.42, sheen: 0 });
    m.name = 'plasticSatin';
    _satin.set(k, m);
  }
  return _satin.get(k);
}

/**
 * Part registration helper.
 * add(id, name, group, object, { parent, explode, delay, desc, material, mass, spec })
 */
export function makeAdder(model) {
  return function add(id, name, group, object, o = {}) {
    model.addPart({
      id, name, group, object,
      parent: o.parent,
      explode: o.explode || [0, 0, 0],
      explodeDelay: o.delay ?? 0,
      info: { desc: o.desc || name, material: o.material || '', massKg: o.mass ?? 0.1, spec: o.spec || '' },
    });
    return object;
  };
}

/** Wrap object(s) in a named group positioned at pos (children keep their transforms). */
export function wrap(name, children, pos = [0, 0, 0]) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(pos[0], pos[1], pos[2] ?? 0);
  for (const c of [].concat(children)) if (c) g.add(c);
  return g;
}

/** Detach a named child (keeps local transform relative to the old parent). */
export function take(group, name) {
  const c = group.getObjectByName(name);
  if (c && c.parent) c.parent.remove(c);
  return c;
}

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const DEG = Math.PI / 180;

/** Mesh helper */
export function mesh(geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** Point a mesh's local +Y from a to b and place it at a. */
export function alignY(obj, a, b) {
  const A = a.isVector3 ? a : V3(...a), B = b.isVector3 ? b : V3(...b);
  obj.position.copy(A);
  obj.quaternion.setFromUnitVectors(V3(0, 1, 0), B.clone().sub(A).normalize());
  return obj;
}
