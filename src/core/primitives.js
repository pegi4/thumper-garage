// ─────────────────────────────────────────────────────────────────────────────
// primitives.js — parametric mechanical-part geometry library for Thumper Garage.
//
// UNITS: metres. COORDINATES follow ARCHITECTURE.md (+X forward, +Y up, +Z rider's right).
// Every Mesh/Group builder takes ONE options object (or positional geometry args + options) with
// sensible defaults and returns a THREE.Mesh or THREE.Group built in a documented LOCAL frame:
//   • rotating parts (wheels, discs, sprockets, gears, shafts, crank, cams, clamps, nuts, bolts) → axis = local Z, centred
//   • long linear parts (cylinder, piston, valve, fork leg, shock, spring, spark plug, stem)  → axis = local +Y
//   • plates / outlines are drawn in local XY (bike side view) with thickness along Z, centred on z = 0
//   • side-mounted parts are modelled for the RIGHT side (outward = +Z) → mirrorZ() for the left
//   • bar-mounted parts use the "bar frame": origin on the bar axis, +Z along the bar toward its end
// Materials: `material` (main) + specific `xxxMaterial` options, defaulting to M.* from materials.js.
// Groups name their children (e.g. wheel.getObjectByName('spokes')) and some expose handles
// (shock.setLength, spring.setLength, chain.update, forkLeg.setCompression, gauge.setValue, handlebar.mount…).
// Triangle budget: defaults are tuned so a complete detailed bike stays well under ~1.5 M triangles;
// setDetail(k) scales most tessellation globally.
//
// ═══ TABLE OF CONTENTS ═══════════════════════════════════════════════════════
// §0  setup        setDetail(k), getDetail()
// §1  core         class GeoBuilder { grid(rows,{closedU,closedV,flip,colors}), cap(ring3,ring2,normal), add(geo,matrix), build() }
//                  mergeGeometryList(geos[], matrices?) · instanceMerge(geo, matrices[]) · mat4(pos,rotRad,scale)
//                  creasePoints(pts2,deg,closed) · polygonArea(pts2) · convexHull(pts2)
//                  circlePoints(r,n,cx,cy) · roundedRectPoints(w,h,r,segs,cx,cy) · superellipsePoints(w,h,n,count)
//                  roundedHull([[x,y,r],...]) · filletPolygon(pts,r,segs) · offsetPolygon(pts,d) · samplePolygon(pts,n)
//                  makeShape(outline, holes) · bentPath(points, bendRadius, {arcStepDeg,maxSegLength})
//                  splinePath(points, segments, {closed}) · pathLength(pts) · pathFrames(pts,{closed,up,mode:'rmf'|'up'})
// §2  geometry     latheGeometry(profile[[r,y]],{segments,axis,closed,creaseAngle,phiStart,phiLength,capEnds})
//                  sweepGeometry(profile2D, pts3D, {closedPath,caps,scale,scaleX,scaleY,twist,up,frame,hollow,colors})
//                  loftGeometry(sections[], {samples,ring,caps:'round'|'flat'|'none',capLength,up,frame,closed})
//                  loftRingsGeometry(rings3D[][], {closed,caps,flip}) · sectionRing(section, count)
//                  shellGeometry(points, {width,thickness,crown,lip,lipWidth,center,up,samples})
//                  plateGeometry(outline, thickness, {bevel,holes,creaseAngle}) · slabGeometry(outline, depth, {rx,rz})
//                  springGeometry({coils,radius,wire,length}) · boltHeadGeometry(d, type)
// §3  structure    tube(points, r, {rEnd,hollow,closed}) · bentTube(points, r, {bendRadius,hollow,rEnd})
//                  rectTube(points, w, h, {cornerRadius,bendRadius,smooth,scaleW,scaleH,up}) · boxSection (alias)
//                  roundedBox(w,h,d,r) · plate(outline, thickness, {bevel,holes}) · lathe(profile, opts)
//                  extrudeShape(outline, depth, {path,holes,bevel}) · sweep(profile2D, path3D, opts)
//                  loft(sections | rings, opts) · shell(points, opts) · decalPlane(material, w, h) → .bend(r) .conformTo(targets)
// §4  wheels       parseTireSize('80/100-21') · tire({size,knobby,knobPattern:'mx'|'dualsport'|'trail'})
//                  spokeWheel({rimInch,rimWidth,spokes,lacing,hubLength,hubDia,flangeDia,flangeSpacing,tireSize,knobby,
//                              rimLocks,valveStem,disc,sprocket,drum,rimMaterial,hubMaterial,spokeMaterial})
//                  brakeDisc({diameter,thickness,pattern:'holes'|'wave'|'slots'|'solid',carrierBolts,boltCircle,floating})
//                  caliper({pistons,type:'floating'|'fixed',pistonDia,discThickness}) · drumHub({dia,side})
// §5  drivetrain   sprocketOutline(teeth,pitch,roller) · sprocket({teeth,pitch,thickness,bore,boltCircle,bolts,lightening,spline,splines})
//                  chain({pitch,frontCenter,frontTeeth,rearCenter,rearTeeth,side}) → .update(offset,{frontCenter,rearCenter}) .pointAt(s)
//                  gearOutline(teeth,module) · gear({teeth,module,width,bore,helix,hub,dogs,holes,spline})
//                  gearShaft({length,dia,gears:[{z,teeth,...}]}) · clutchPack({plates,od,id}) · clutchBasket({od,depth,slots,gearTeeth})
// §6  engine       finnedCylinder({bore,height,finCount,finDepth,finThickness,shape,taper,camChainTunnel})
//                  liquidCylinder({bore,height}) · cylinderHead({bore,style:'rfvc'|'sohc4v'|'dohc',fins,camCover,exhaustPorts})
//                  piston({bore,compressionHeight,crown,rings,skirt,pinDia}) · pistonRing({bore}) · wristPin({dia,length})
//                  conrod({length,bigEnd,smallEnd,beamSection,split}) · crankshaft({stroke,flywheelDia,flywheelWidth,pinDia,mainDia})
//                  camshaft({lobes,baseCircle,lift,length,sprocket}) · valve({headDia,stemDia,length})
//                  spring({coils,radius,wire,length}) → .setLength(l) · valveSpring({od,wire,coils,length}) → .setLength(l)
//                  rockerArm({length,fork}) · sparkPlug({reach,hex,cap}) · balancerShaft({...}) · oilPump({...})
//                  stator({od,poles}) · flywheelRotor({od,depth,magnets}) · starterMotor({dia,length})
//                  crankcaseHalf({outline,depth,side,rimRadius,bosses,bolts}) · caseCover({outline,depth,dome,side,bolts})
// §7  fuel/exhaust carburetor({type:'cv'|'pumper'|'slide',bore}) · airbox({w,h,d}) · intakeBoot(from,to,{r,rEnd,via})
//                  headerPipe(points, r, {bendRadius,tint,flange}) · muffler({length,dia,shape,endCap,sparkArrestor})
//                  exhaustClamp({dia}) · hose(points, r, {clamps}) · fuelTap() / petcock()
// §8  suspension   forkLeg({innerDia,outerDia,length,sliderLength,axleOffset,gaiter,usd,caliperLugs}) → .setCompression(c) .stanchion .slider
//                  tripleClamp({kind:'top'|'bottom',spacing,offset,tubeDia,barMounts}) · steeringStem({length,dia})
//                  shock({length,bodyDia,springDia,coils,reservoir,springColor}) → .setLength(l)
//                  linkPlate({pivots,radius,thickness,boss,double}) · dogbone({length,gap}) · swingarmBox({length,style,...})
// §9  controls     handlebar({width,rise,sweep,crossbar}) → .mount(obj, side, distFromEnd, rollDeg) · grip({length})
//                  lever({type:'clutch'|'brake'}) (.blade) · masterCylinder() · switchHousing() · throttleHousing()
//                  mirror({shape}) · headlight({shape:'round'|'rect'|'twin',dia,w,h}) · tailLight() · turnSignal({facing})
//                  gauge({dia,kind:'speedo'|'tach',max}) → .setValue(0..1)
// §10 electrics    ignitionSwitch() · battery({w,h,d}) · regulator() · cdiBox() · ignitionCoil() · wireLoom(points,{wires})
//                  horn({dia}) · numberPlate({w,h,text})
// §11 hardware     bolt({d,len,head:'hex'|'flange'|'allen'|'button'}) · nut({d,type}) · washer({d})
//                  footpeg({serrated,rubber}) (.peg) · shiftLever() · brakePedal() · kickstarter() (.pedal) · sidestand()
//                  skidPlate({length,width,frontRise}) · chainGuide() · chainSlider() · radiator({w,h,d}) · radiatorGuard()
//                  cable(points, {adjuster})
// §12 utilities    mirrorZ(obj) · mirrorGeometryZ(geo) · flipWinding(geo) · placeOnAxis(obj,start,end,{axis,up})
//                  placeOnCircle(obj,r,angle,z) · place(obj,pos,rotDeg,scale) / applyTransform · bakeTransform(obj)
//                  mergeByMaterial(group) · countTriangles(obj)
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { creasePlate } from './plate-normals.js';
import { DecalProjector } from './decal-projection.js';
import { roundedBoxGeometry } from './rounded-box.js';
import { M, paint, plastic, powder } from './materials.js';

// ═════════════════════════════════════════════════════════════════════════════
// §0  INTERNAL HELPERS
// ═════════════════════════════════════════════════════════════════════════════

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
let DETAIL = 1, kitDetail = 1;
// Custom bodywork and routed cables need more samples than the hardware.
// Several kits also scale the counts they pass back into the primitives.
export function setBikeDetail(quality) {
  if (quality === 'low') setDetail(0.5, 0.8);
  else setDetail(1);
}

/**
 * Global tessellation multiplier (default 1). 0.5 halves most segment counts, 2 doubles them.
 * Call before building a bike. Affects every primitive built afterwards.
 * @param {number} k
 * @param {number} [custom=k] detail exposed to custom bike builders
 */
export function setDetail(k, custom = k) {
  DETAIL = Math.max(0.25, k);
  kitDetail = Math.max(0.25, custom);
}
/** @returns {number} current custom builder multiplier */
export function getDetail() { return kitDetail; }

/** segment count scaled by DETAIL */
const sg = (n, min = 3) => Math.max(min, Math.round(n * DETAIL));
// Some builders already reduce their requested segment counts. Keep larger
// circular profiles aligned to the cardinal axes even after both reductions.
function radialSegments(n, radius) {
  const count = sg(n, 6);
  if (DETAIL >= 1 || n <= 6) return count;
  if (radius > 1) radius /= 1000;
  if (radius < 0.01) return count;
  return Math.max(radius < 0.03 ? 8 : 12, Math.ceil(count / 4) * 4);
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const sgnPow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
/** [x,y,z] | Vector3 → new Vector3 */
const toV3 = (p) => (p && p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2] ?? 0));
/** [x,y] | Vector2 → new Vector2 */
const toV2 = (p) => (p && p.isVector2 ? p.clone() : new THREE.Vector2(p[0], p[1]));

function mesh(geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function grp(name, ...children) {
  const g = new THREE.Group();
  g.name = name || '';
  for (const c of children) if (c) g.add(c);
  return g;
}
/** set position (and optional euler rotation, radians) and return the object */
function at(obj, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  obj.position.set(x, y, z);
  obj.rotation.set(rx, ry, rz);
  return obj;
}

// Small private material cache for library-specific looks.
const _matCache = new Map();
function libMat(key, make) {
  if (!_matCache.has(key)) _matCache.set(key, make());
  return _matCache.get(key);
}
const hasDOM = () => typeof document !== 'undefined' && !!document.createElement;

// ═════════════════════════════════════════════════════════════════════════════
// §1  GEOMETRY CORE — GeoBuilder, grids with smooth normals, frames, paths
// ═════════════════════════════════════════════════════════════════════════════

function growArray(array, required) {
  if (required <= array.length) return array;
  const grown = new array.constructor(Math.max(required, 2 * array.length));
  grown.set(array);
  return grown;
}

// Squared cross product of two edges below which a triangle is empty: area 1e-12 m², a millionth of a mm².
const EMPTY_CROSS2 = 4e-24;

/**
 * Accumulates triangles (position/normal/uv/[color]) and emits one indexed BufferGeometry.
 * `grid()` is the work-horse: a (u × v) lattice of points with area-weighted smooth normals
 * that are welded across closed seams. Normal direction = dP/du × dP/dv (flip to invert).
 * Hard creases: repeat a row/column of points. The empty faces between the copies split the
 * normals and are left out of the index.
 * Exported so bike builders can make their own custom surfaces.
 */
export class GeoBuilder {
  #positions = new Float32Array();
  #normals = new Float32Array();
  #uvs = new Float32Array();
  #colors = null;
  #indices = new Float64Array();
  #vertices = 0;
  #indexCount = 0;

  get count() { return this.#vertices; }

  #reserve(vertices, indices, colored) {
    const capacity = this.#positions.length / 3;
    const required = this.#vertices + vertices;
    const available = required > capacity ? Math.max(required, capacity * 2) : capacity;
    this.#positions = growArray(this.#positions, available * 3);
    this.#normals = growArray(this.#normals, available * 3);
    this.#uvs = growArray(this.#uvs, available * 2);
    if (colored && !this.#colors) {
      this.#colors = new Float32Array(available * 3);
      this.#colors.fill(1, 0, this.#vertices * 3);
    } else if (this.#colors) {
      this.#colors = growArray(this.#colors, available * 3);
    }
    if (this.#colors && !colored) this.#colors.fill(1, this.#vertices * 3, required * 3);
    this.#indices = growArray(this.#indices, this.#indexCount + indices);
    this.#vertices = required;
  }

  /**
   * @param {THREE.Vector3[][]} rows  rows[u][v]
   * @param {{closedU?:boolean, closedV?:boolean, flip?:boolean, colors?:THREE.Color[]}} [o]
   *        colors: optional colour per ROW (u) — used for heat tint etc.
   */
  grid(rows, { closedU = false, closedV = false, flip = false, colors = null } = {}) {
    // Dense moulded panels have many nearly straight radial spans. Keep both
    // boundaries and skip alternate interior rings only within 0.25 mm.
    if (DETAIL < 1 && closedV && !closedU && !colors && rows.length >= 16 && rows[0].length >= 100) {
      rows = rows.filter((row, i) => {
        if (!(i % 2) || i === rows.length - 1) return true;
        return row.some((p, j) => !nearChord(p, rows[i - 1][j], rows[i + 1][j], 0.00025));
      });
    }
    const nu = rows.length, nv = rows[0].length;
    if (nu < 2 || nv < 2) return this;
    const base = this.count;
    const iu = closedU ? nu : nu - 1, jv = closedV ? nv : nv - 1;
    this.#reserve(nu * nv, iu * jv * 6, colors);
    const P = this.#positions.subarray(base * 3, this.count * 3);
    const N = this.#normals.subarray(base * 3, this.count * 3);
    const uvs = this.#uvs, col = this.#colors;
    for (let i = 0; i < nu; i++) {
      const r = rows[i];
      const v = i / iu;
      for (let j = 0; j < nv; j++) {
        const p = r[j], vtx = i * nv + j, k = vtx * 3;
        P[k] = p.x; P[k + 1] = p.y; P[k + 2] = p.z;
        const t = (base + vtx) * 2;
        uvs[t] = j / jv; uvs[t + 1] = v;
        if (colors) {
          const c = colors[i], t = (base + vtx) * 3;
          col[t] = c.r; col[t + 1] = c.g; col[t + 2] = c.b;
        }
      }
    }

    // Write indices once and accumulate face normals in the same order.
    // The flip affects winding here and the normal sign below.
    const indices = this.#indices;
    let offset = this.#indexCount;
    for (let i = 0; i < iu; i++) for (let j = 0; j < jv; j++) {
      const row = i * nv, next = ((i + 1) % nu) * nv, col = (j + 1) % nv;
      const a = row + j, b = next + j, c = row + col, d = next + col;
      // Creases and poles leave empty triangles. Each half of a quad is tested on its own,
      // because the other half of a pole quad is real.
      if (accumulate(a*3, b*3, c*3)) {
        indices[offset++] = base+a;
        indices[offset++] = base+(flip ? c : b);
        indices[offset++] = base+(flip ? b : c);
      }
      if (accumulate(b*3, d*3, c*3)) {
        indices[offset++] = base+b;
        indices[offset++] = base+(flip ? c : d);
        indices[offset++] = base+(flip ? d : c);
      }
    }
    this.#indexCount = offset;
    function accumulate(a, b, c) {
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
      const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      N[a] += nx; N[a + 1] += ny; N[a + 2] += nz;
      N[b] += nx; N[b + 1] += ny; N[b + 2] += nz;
      N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
      return nx * nx + ny * ny + nz * nz > EMPTY_CROSS2;
    }
    // degenerate rows (poles): average normals over the row
    const fixPole = (isRow, idx) => {
      const n = isRow ? nv : nu;
      let sx = 0, sy = 0, sz = 0;
      const ks = [];
      for (let m = 0; m < n; m++) { const k = (isRow ? idx * nv + m : m * nv + idx) * 3; ks.push(k); sx += N[k]; sy += N[k + 1]; sz += N[k + 2]; }
      for (const k of ks) { N[k] = sx; N[k + 1] = sy; N[k + 2] = sz; }
    };
    const eps2 = 1e-14;
    for (let i = 0; i < nu; i++) {
      let deg = true; const k0 = i * nv * 3;
      for (let j = 1; j < nv && deg; j++) { const k = (i * nv + j) * 3; const dx = P[k] - P[k0], dy = P[k + 1] - P[k0 + 1], dz = P[k + 2] - P[k0 + 2]; if (dx * dx + dy * dy + dz * dz > eps2) deg = false; }
      if (deg) fixPole(true, i);
    }
    for (let j = 0; j < nv; j++) {
      let deg = true; const k0 = j * 3;
      for (let i = 1; i < nu && deg; i++) { const k = (i * nv + j) * 3; const dx = P[k] - P[k0], dy = P[k + 1] - P[k0 + 1], dz = P[k + 2] - P[k0 + 2]; if (dx * dx + dy * dy + dz * dz > eps2) deg = false; }
      if (deg) fixPole(false, j);
    }
    const s = flip ? -1 : 1;
    for (let k = 0; k < N.length; k += 3) {
      let l = Math.hypot(N[k], N[k + 1], N[k + 2]);
      if (l < 1e-20) { N[k] = 0; N[k + 1] = 1; N[k + 2] = 0; continue; }
      l = s / l;
      N[k] *= l; N[k + 1] *= l; N[k + 2] *= l;
    }
    return this;
  }

  /**
   * Flat polygon cap. ring3: 3D boundary points, ring2: same points in a 2D param plane
   * (used for triangulation), normal: desired facing direction.
   */
  cap(ring3, ring2, normal, color = null) {
    let r2 = ring2.map((p) => (p.isVector2 ? p : V2(p[0], p[1])));
    let r3 = ring3;
    // remove consecutive duplicates (creases) for triangulation
    const keep = [];
    for (let i = 0; i < r2.length; i++) {
      const j = (i + 1) % r2.length;
      if (r2[i].distanceToSquared(r2[j]) > 1e-16) keep.push(i);
    }
    r2 = keep.map((i) => r2[i]);
    r3 = keep.map((i) => ring3[i]);
    if (r2.length < 3) return this;
    const faces = THREE.ShapeUtils.triangulateShape(r2, []);
    const base = this.count;
    this.#reserve(r3.length, faces.length * 3, color);
    const positions = this.#positions, normals = this.#normals, colors = this.#colors;
    for (let i = 0; i < r3.length; i++) {
      const p = r3[i], j = (base + i) * 3;
      positions[j] = p.x; positions[j + 1] = p.y; positions[j + 2] = p.z;
      normals[j] = normal.x; normals[j + 1] = normal.y; normals[j + 2] = normal.z;
      if (color) { colors[j] = color.r; colors[j + 1] = color.g; colors[j + 2] = color.b; }
    }
    const e1 = V3(), e2 = V3(), cr = V3();
    const indices = this.#indices;
    let offset = this.#indexCount;
    for (const f of faces) {
      e1.subVectors(r3[f[1]], r3[f[0]]); e2.subVectors(r3[f[2]], r3[f[0]]); cr.crossVectors(e1, e2);
      const forward = cr.dot(normal) >= 0;
      indices[offset++] = base + f[0];
      indices[offset++] = base + f[forward ? 1 : 2];
      indices[offset++] = base + f[forward ? 2 : 1];
    }
    this.#indexCount = offset;
    return this;
  }

  /** Append an existing BufferGeometry (optionally transformed by a Matrix4). */
  add(geo, matrix = null) {
    if (!geo) return this;
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, col = geo.attributes.color;
    if (!nor) geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    const base = this.count;
    const ix = geo.index;
    const cnt = ix ? ix.count : pos.count;
    this.#reserve(pos.count, Math.ceil(cnt / 3) * 3, col && pos.count);
    const positions = this.#positions, normals = this.#normals, uvs = this.#uvs, colors = this.#colors;
    const v = V3(), n = V3();
    const nm = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    const flipW = matrix && matrix.determinant() < 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); n.fromBufferAttribute(nrm, i);
      if (matrix) { v.applyMatrix4(matrix); n.applyMatrix3(nm).normalize(); }
      const j = (base + i) * 3;
      positions[j] = v.x; positions[j + 1] = v.y; positions[j + 2] = v.z;
      normals[j] = n.x; normals[j + 1] = n.y; normals[j + 2] = n.z;
      if (uv) {
        const k = (base + i) * 2;
        uvs[k] = uv.getX(i); uvs[k + 1] = uv.getY(i);
      }
      if (col) { colors[j] = col.getX(i); colors[j + 1] = col.getY(i); colors[j + 2] = col.getZ(i); }
    }
    const indices = this.#indices;
    let offset = this.#indexCount;
    for (let t = 0; t < cnt; t += 3) {
      const b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2;
      indices[offset++] = base + (ix ? ix.getX(t) : t);
      indices[offset++] = base + (flipW ? c : b);
      indices[offset++] = base + (flipW ? b : c);
    }
    this.#indexCount = offset;
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.#positions.subarray(0, this.count * 3), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.#normals.subarray(0, this.count * 3), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.#uvs.subarray(0, this.count * 2), 2));
    if (this.#colors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.#colors.subarray(0, this.count * 3), 3));
    const indices = this.#indices.subarray(0, this.#indexCount);
    let wide = false;
    for (let i = indices.length - 1; i >= 0; i--) {
      if (indices[i] >= 65535) {
        wide = true;
        break;
      }
    }
    g.setIndex(wide ? new THREE.Uint32BufferAttribute(indices, 1) : new THREE.Uint16BufferAttribute(indices, 1));
    computeBuilderBounds(g);
    return g;
  }
}

/** Merge several geometries (any mix of indexed / non-indexed) into one. Keeps position/normal/uv(/color). */
export function mergeGeometryList(list, matrices = null) {
  const entries = [];
  list.forEach((g, i) => { if (g) entries.push([g, matrices?.[i]]); });
  return mergeGeometryEntries(entries);
}

// A complete merge knows its size before copying. Write into the final
// buffers instead of growing GeoBuilder's JS arrays and converting them.
function mergeGeometryEntries(entries) {
  let vertices = 0, indexCount = 0, hasColor = false;
  for (const [geo] of entries) {
    const count = geo.attributes.position.count;
    vertices += count;
    indexCount += 3 * Math.ceil((geo.index?.count ?? count) / 3);
    hasColor ||= !!geo.attributes.color && count > 0;
  }
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2);
  const colors = hasColor ? new Float32Array(vertices * 3).fill(1) : null;
  const index = new Uint32Array(indexCount);
  const v = V3(), n = V3(), nm = new THREE.Matrix3();
  let base = 0, offset = 0, wideIndex = false;

  for (const [geo, matrix] of entries) {
    const { position, uv, color } = geo.attributes;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const normal = geo.attributes.normal;
    if (matrix) nm.getNormalMatrix(matrix);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      if (matrix) { v.applyMatrix4(matrix); n.applyMatrix3(nm).normalize(); }
      const j = (base + i) * 3;
      positions[j] = v.x; positions[j + 1] = v.y; positions[j + 2] = v.z;
      normals[j] = n.x; normals[j + 1] = n.y; normals[j + 2] = n.z;
      if (uv) {
        const k = (base + i) * 2;
        uvs[k] = uv.getX(i); uvs[k + 1] = uv.getY(i);
      }
      if (color) {
        colors[j] = color.getX(i);
        colors[j + 1] = color.getY(i);
        colors[j + 2] = color.getZ(i);
      }
    }
    const ix = geo.index;
    const count = ix ? ix.count : position.count;
    const flip = matrix && matrix.determinant() < 0;
    for (let i = 0; i < count; i += 3) {
      const a = base + (ix ? ix.getX(i) : i);
      const b = base + (ix ? ix.getX(i + 1) : i + 1);
      const c = base + (ix ? ix.getX(i + 2) : i + 2);
      index[offset++] = a;
      index[offset++] = flip ? c : b;
      index[offset++] = flip ? b : c;
      // Three.js reserves 65535 for primitive restart in 16-bit index buffers.
      if (a >= 65535 || b >= 65535 || c >= 65535) wideIndex = true;
    }
    base += position.count;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(new THREE.BufferAttribute(wideIndex ? index : new Uint16Array(index), 1));
  computeBuilderBounds(g);
  return g;
}

// Both builders produce packed positions without morph targets. Reuse the box
// center for the sphere so Three.js need not scan the same extrema twice.
function computeBuilderBounds(geometry) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const positions = geometry.attributes.position.array;
  if (positions.length && !Number.isFinite(min.x + min.y + min.z + max.x + max.y + max.z)) {
    geometry.computeBoundingSphere();
    return;
  }
  const center = geometry.boundingBox.getCenter(V3());
  let radiusSquared = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const x = center.x - positions[i], y = center.y - positions[i + 1], z = center.z - positions[i + 2];
    radiusSquared = Math.max(radiusSquared, x * x + y * y + z * z);
  }
  geometry.boundingSphere = new THREE.Sphere(center, Math.sqrt(radiusSquared));
}

/**
 * Duplicate polyline points whose turning angle exceeds `angleDeg` so grids get hard creases there.
 * @param {THREE.Vector2[]} pts
 */
export function creasePoints(pts, angleDeg = 40, closed = false) {
  const out = [];
  const n = pts.length;
  const cosT = Math.cos(angleDeg * DEG);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    out.push(p);
    const hasPrev = closed || i > 0, hasNext = closed || i < n - 1;
    if (!hasPrev || !hasNext) continue;
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const d1x = p.x - a.x, d1y = p.y - a.y, d2x = b.x - p.x, d2y = b.y - p.y;
    const l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
    if (l1 < 1e-9 || l2 < 1e-9) continue;
    if ((d1x * d2x + d1y * d2y) / (l1 * l2) < cosT) out.push(p.clone());
  }
  return out;
}

/** signed area of a 2D polygon (positive = CCW) */
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; a += p.x * q.y - q.x * p.y; }
  return a / 2;
}
const ensureCCW = (pts) => (polygonArea(pts) < 0 ? pts.slice().reverse() : pts);

// ─── 2D outline helpers (all return THREE.Vector2[], CCW) ────────────────────

/** Circle as polygon. @returns {THREE.Vector2[]} */
export function circlePoints(r, n = 32, cx = 0, cy = 0, start = 0) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = start + (i / n) * TAU; out.push(V2(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
  return out;
}

/** Rounded rectangle centred at (cx,cy). @returns {THREE.Vector2[]} CCW */
export function roundedRectPoints(w, h, r = 0.002, segs = 4, cx = 0, cy = 0) {
  r = Math.max(0, Math.min(r, w / 2 - 1e-6, h / 2 - 1e-6));
  const out = [];
  const corners = [[w / 2 - r, -h / 2 + r, -90], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180]];
  for (const [x, y, a0] of corners) {
    if (r <= 1e-6) { out.push(V2(cx + x, cy + y)); continue; }
    for (let i = 0; i <= segs; i++) { const a = (a0 + (90 * i) / segs) * DEG; out.push(V2(cx + x + r * Math.cos(a), cy + y + r * Math.sin(a))); }
  }
  return out;
}

/** Superellipse |x/a|^n + |y/b|^n = 1 (n=2 ellipse, n→∞ rectangle). @returns {THREE.Vector2[]} CCW */
export function superellipsePoints(w, h, n = 2.5, count = 48) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * TAU;
    out.push(V2((w / 2) * sgnPow(Math.cos(t), 2 / n), (h / 2) * sgnPow(Math.sin(t), 2 / n)));
  }
  return out;
}

/**
 * Convex hull of a set of circles → smooth rounded outline (brackets, link plates, gussets,
 * triple-clamp plates, conrod-like shapes). circles: [[x,y,r], ...]  (or points + common radius r).
 * @returns {THREE.Vector2[]} CCW
 */
export function roundedHull(circles, r = null, segPerArc = 10) {
  const cs = circles.map((c) => (c.isVector2 ? [c.x, c.y, r ?? 0.01] : [c[0], c[1], c[2] ?? r ?? 0.01]));
  // sample every circle densely, compute convex hull of samples
  const pts = [];
  const n = Math.max(24, segPerArc * 4);
  for (const [x, y, rr] of cs) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push(V2(x + rr * Math.cos(a), y + rr * Math.sin(a))); }
  return convexHull(pts);
}

/** Monotone-chain convex hull. @returns {THREE.Vector2[]} CCW */
export function convexHull(points) {
  const p = points.map(toV2).sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-14) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 1e-14) hi.pop(); hi.push(q); }
  hi.pop(); lo.pop();
  return lo.concat(hi);
}

/**
 * Smooth a 2D polyline outline by rounding each corner with a fillet of radius r (closed outline).
 * Great for side covers / gussets drawn as a few points. @returns {THREE.Vector2[]}
 */
export function filletPolygon(points, r = 0.01, segs = 5) {
  const p = points.map(toV2);
  const n = p.length, out = [];
  const rs = Array.isArray(r) ? r : p.map(() => r);
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const d1 = b.clone().sub(a), d2 = c.clone().sub(b);
    const l1 = d1.length(), l2 = d2.length();
    d1.normalize(); d2.normalize();
    const ang = Math.acos(clamp(d1.dot(d2), -1, 1));
    if (ang < 1e-3 || rs[i] <= 0) { out.push(b.clone()); continue; }
    let t = rs[i] * Math.tan(ang / 2);
    t = Math.min(t, l1 * 0.49, l2 * 0.49);
    const rr = t / Math.tan(ang / 2);
    const A = b.clone().addScaledVector(d1, -t), B = b.clone().addScaledVector(d2, t);
    const turn = Math.sign(d1.x * d2.y - d1.y * d2.x);
    const nA = V2(-d1.y, d1.x).multiplyScalar(turn);
    const C = A.clone().addScaledVector(nA, rr);
    const a0 = Math.atan2(A.y - C.y, A.x - C.x);
    for (let k = 0; k <= segs; k++) {
      const aa = a0 + turn * ang * (k / segs);
      out.push(V2(C.x + rr * Math.cos(aa), C.y + rr * Math.sin(aa)));
    }
  }
  return out;
}

/** Offset a closed CCW polygon outward by d (miter-limited; use for gaskets/rims). */
export function offsetPolygon(points, d) {
  const p = ensureCCW(points.map(toV2));
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const e1 = b.clone().sub(a).normalize(), e2 = c.clone().sub(b).normalize();
    const n1 = V2(e1.y, -e1.x), n2 = V2(e2.y, -e2.x);
    const m = n1.clone().add(n2);
    const ml = m.length();
    if (ml < 1e-6) { out.push(b.clone().addScaledVector(n1, d)); continue; }
    m.divideScalar(ml);
    const k = d / Math.max(0.3, m.dot(n1));
    out.push(b.clone().addScaledVector(m, k));
  }
  return out;
}

/** n points evenly spaced (by arc length) around a closed polygon. @returns {THREE.Vector2[]} */
export function samplePolygon(points, n) {
  const p = points.map(toV2);
  const L = [0];
  for (let i = 1; i <= p.length; i++) L.push(L[i - 1] + p[i - 1].distanceTo(p[i % p.length]));
  const tot = L[p.length], out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const s = (k / n) * tot;
    while (j < p.length - 1 && L[j + 1] < s) j++;
    const t = (s - L[j]) / Math.max(1e-12, L[j + 1] - L[j]);
    out.push(p[j].clone().lerp(p[(j + 1) % p.length], t));
  }
  return out;
}

/** drop consecutive (and wrap-around) near-duplicate 2D points */
function dedupe2(pts, eps = 1e-7) {
  const out = [];
  for (const p of pts) if (!out.length || out[out.length - 1].distanceToSquared(p) > eps * eps) out.push(p);
  while (out.length > 2 && out[0].distanceToSquared(out[out.length - 1]) <= eps * eps) out.pop();
  return out;
}

/** Build a THREE.Shape from an outline (points or Shape) and optional holes.
 * holes: [{x,y,r,n?}] circles | {slot:[x1,y1,x2,y2], r} | Vector2[] / [[x,y],...] polygons */
export function makeShape(outline, holes = []) {
  let shape;
  if (outline && outline.isShape) shape = outline;
  else shape = new THREE.Shape(ensureCCW(dedupe2(outline.map(toV2))));
  for (const h of holes || []) {
    let pts;
    if (Array.isArray(h)) pts = h.map(toV2);
    else if (h.slot) {
      const [x1, y1, x2, y2] = h.slot; const r = h.r;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      pts = [];
      const n = h.n || sg(10, 4);
      for (let i = 0; i <= n; i++) { const a = ang - Math.PI / 2 - (i / n) * Math.PI; pts.push(V2(x1 + r * Math.cos(a), y1 + r * Math.sin(a))); }
      for (let i = 0; i <= n; i++) { const a = ang + Math.PI / 2 - (i / n) * Math.PI; pts.push(V2(x2 + r * Math.cos(a), y2 + r * Math.sin(a))); }
    } else if (h.points) pts = h.points.map(toV2);
    else pts = circlePoints(h.r, h.n || sg(Math.max(10, Math.round(h.r * 1400)), 8), h.x, h.y);
    shape.holes.push(new THREE.Path(dedupe2(pts).reverse()));
  }
  return shape;
}

// ─── 3D paths & frames ───────────────────────────────────────────────────────

/**
 * Polyline with radiused bends — how real frame / handlebar / exhaust tubing is bent.
 * Straight runs stay straight (2 points each: cheap!), each corner becomes a circular arc.
 * @param {Array<number[]|THREE.Vector3>} points  corner points (the "virtual sharps" of the tube)
 * @param {number|number[]} bendRadius  centreline bend radius (m), per corner if array
 * @param {{arcStepDeg?:number, maxSegLength?:number}} [o]
 * @returns {THREE.Vector3[]}
 */
export function bentPath(points, bendRadius = 0.05, { arcStepDeg = 9, maxSegLength = 0 } = {}) {
  const p = points.map(toV3);
  if (p.length < 3) return subdivideLong(p, maxSegLength);
  const out = [p[0].clone()];
  const lens = [];
  for (let i = 0; i < p.length - 1; i++) lens.push(p[i].distanceTo(p[i + 1]));
  for (let i = 1; i < p.length - 1; i++) {
    const P = p[i];
    const d1 = P.clone().sub(p[i - 1]).normalize(), d2 = p[i + 1].clone().sub(P).normalize();
    const ang = Math.acos(clamp(d1.dot(d2), -1, 1));
    if (ang < 1e-3) { out.push(P.clone()); continue; }
    let R = Array.isArray(bendRadius) ? bendRadius[i - 1] ?? bendRadius[0] : bendRadius;
    let t = R * Math.tan(ang / 2);
    const tMax = Math.min(i === 1 ? lens[0] * 0.98 : lens[i - 1] * 0.49, i === p.length - 2 ? lens[i] * 0.98 : lens[i] * 0.49);
    if (t > tMax) { t = tMax; R = t / Math.tan(ang / 2); }
    const A = P.clone().addScaledVector(d1, -t), B = P.clone().addScaledVector(d2, t);
    const bis = d2.clone().sub(d1).normalize();
    const C = P.clone().addScaledVector(bis, R / Math.cos(ang / 2));
    const axis = A.clone().sub(C).cross(B.clone().sub(C)).normalize();
    const k = Math.max(2, Math.ceil(ang / (arcStepDeg * DEG / DETAIL)));
    const ca = A.clone().sub(C);
    for (let j = 0; j <= k; j++) {
      const q = new THREE.Quaternion().setFromAxisAngle(axis, (ang * j) / k);
      out.push(C.clone().add(ca.clone().applyQuaternion(q)));
    }
  }
  out.push(p[p.length - 1].clone());
  // drop near-duplicates
  const clean = [out[0]];
  for (let i = 1; i < out.length; i++) if (out[i].distanceToSquared(clean[clean.length - 1]) > 1e-12) clean.push(out[i]);
  return subdivideLong(clean, maxSegLength);
}

function subdivideLong(p, maxLen) {
  if (!maxLen) return p;
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const L = p[i].distanceTo(p[i - 1]);
    const n = Math.ceil(L / maxLen);
    for (let k = 1; k < n; k++) out.push(p[i - 1].clone().lerp(p[i], k / n));
    out.push(p[i]);
  }
  return out;
}

/**
 * Smooth spline through points (centripetal Catmull-Rom), uniformly re-sampled.
 * @returns {THREE.Vector3[]}
 */
export function splinePath(points, segments = null, { closed = false, tension = 0.5, type = 'centripetal' } = {}) {
  const p = points.map(toV3);
  if (p.length === 2) {
    const n = segments ?? 1;
    const out = [];
    for (let i = 0; i <= n; i++) out.push(p[0].clone().lerp(p[1], i / n));
    return out;
  }
  const curve = new THREE.CatmullRomCurve3(p, closed, type, tension);
  const L = curve.getLength();
  // End tangents and adjacent samples also position clamps and ferrules.
  const n = segments ?? Math.round(clamp(Math.round(L / 0.012), 8, 160) * Math.max(1, DETAIL));
  const pts = curve.getSpacedPoints(n);
  if (closed) pts.pop();
  return pts;
}

/** Total length of a polyline. */
export function pathLength(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; }

/**
 * Frames along a sampled path. Returns per-point T (tangent), U ("up", profile +y), S (side = T×U, profile +x).
 * mode 'rmf' = rotation-minimising (double reflection) — tubes, hoses, springs.
 * mode 'up'  = U as close as possible to `up` at every point — bodywork lofts (sections stay upright).
 * `up` may be a Vector3/[x,y,z] or a function (point, i, T) → Vector3.
 */
export function pathFrames(pts, { closed = false, up = null, mode = 'rmf' } = {}) {
  const n = pts.length;
  const T = [], U = [], S = [];
  for (let i = 0; i < n; i++) {
    let a, b;
    if (closed) { a = pts[(i - 1 + n) % n]; b = pts[(i + 1) % n]; }
    else { a = pts[Math.max(0, i - 1)]; b = pts[Math.min(n - 1, i + 1)]; }
    const t = b.clone().sub(a);
    if (t.lengthSq() < 1e-20) t.copy(i > 0 ? T[i - 1] : V3(1, 0, 0));
    T.push(t.normalize());
  }
  const upAt = (i) => {
    if (typeof up === 'function') return toV3(up(pts[i], i, T[i]));
    if (up) return toV3(up);
    return null;
  };
  const perp = (t, h) => {
    let u = h ? h.clone() : V3(0, 1, 0);
    u.addScaledVector(t, -u.dot(t));
    if (u.lengthSq() < 1e-8) { u = Math.abs(t.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0); u.addScaledVector(t, -u.dot(t)); }
    return u.normalize();
  };
  if (mode === 'up') {
    for (let i = 0; i < n; i++) {
      const u = perp(T[i], upAt(i) || V3(0, 1, 0));
      if (i > 0 && u.dot(U[i - 1]) < -0.2 && !upAt(i)) u.negate();
      U.push(u);
    }
  } else {
    U.push(perp(T[0], upAt(0)));
    for (let i = 0; i < n - 1; i++) {
      const v1 = pts[i + 1].clone().sub(pts[i]);
      const c1 = v1.dot(v1);
      if (c1 < 1e-20) { U.push(U[i].clone()); continue; }
      const rL = U[i].clone().addScaledVector(v1, (-2 / c1) * v1.dot(U[i]));
      const tL = T[i].clone().addScaledVector(v1, (-2 / c1) * v1.dot(T[i]));
      const v2 = T[i + 1].clone().sub(tL);
      const c2 = v2.dot(v2);
      const r = c2 < 1e-20 ? rL : rL.addScaledVector(v2, (-2 / c2) * v2.dot(rL));
      U.push(perp(T[i + 1], r));
    }
  }
  for (let i = 0; i < n; i++) S.push(V3().crossVectors(T[i], U[i]).normalize());
  return { T, U, S };
}

// ═════════════════════════════════════════════════════════════════════════════
// §2  GEOMETRY GENERATORS (return BufferGeometry) — wrapped by Mesh functions in §3
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Revolve a profile [[r, y], ...] around the local Y axis (or 'z' / 'x').
 * Winding rule: list the profile COUNTER-CLOCKWISE in the (r → right, y → up) plane — i.e. outer
 * surface going UP, inner/bore surface going DOWN — and normals face out of the material.
 * Points with r = 0 become smooth poles. Sharp profile corners (> creaseAngle) become hard edges.
 * @param {Array<number[]>} profile
 * @param {{segments?:number, axis?:'y'|'z'|'x', closed?:boolean, creaseAngle?:number, phiStart?:number, phiLength?:number}} [o]
 */
export function latheGeometry(profile, { segments = 32, axis = 'y', closed = false, creaseAngle = 50, phiStart = 0, phiLength = TAU, capEnds = false } = {}) {
  let pr = profile.map(toV2);
  if (creaseAngle < 180) pr = creasePoints(pr, creaseAngle, closed);
  const full = Math.abs(phiLength - TAU) < 1e-6;
  const nv = full ? segments : segments + 1;
  const rows = pr.map((p) => {
    const row = [];
    for (let j = 0; j < nv; j++) {
      const th = phiStart + (j / segments) * phiLength;
      row.push(V3(p.x * Math.cos(th), p.y, p.x * Math.sin(th)));
    }
    return row;
  });
  const gb = new GeoBuilder().grid(rows, { closedU: closed, closedV: full });
  if (!full && capEnds) {
    // close the open sides of a partial revolution with flat caps (profile polygon)
    const th0 = phiStart, th1 = phiStart + phiLength;
    gb.cap(rows.map((r) => r[0]), pr, V3(Math.sin(th0), 0, -Math.cos(th0)));
    gb.cap(rows.map((r) => r[nv - 1]), pr, V3(-Math.sin(th1), 0, Math.cos(th1)));
  }
  const g = gb.build();
  orientAxisY(g, axis);
  return g;
}

/** rotate a Y-axis geometry so its axis becomes 'z' or 'x' */
function orientAxisY(g, axis) {
  if (axis === 'z') g.rotateX(Math.PI / 2);       // +Y → +Z
  else if (axis === 'x') g.rotateZ(-Math.PI / 2); // +Y → +X
  return g;
}

/**
 * Sweep a closed 2D profile along a 3D polyline.
 * Profile (x,y) maps to (S, U) of the path frame: for a path running along +X with up=+Y,
 * profile +x → world +Z (right), +y → world +Y. Give the profile CCW for outward normals.
 * @param {Array<number[]>|THREE.Vector2[]} profile
 * @param {THREE.Vector3[]} pts sampled path
 * @param {{closedPath?:boolean, caps?:boolean, scale?:number[]|((t:number)=>number), scaleX?:number[]|Function, scaleY?:number[]|Function,
 *          twist?:number, up?:any, frame?:'rmf'|'up', creaseAngle?:number, hollow?:number, colors?:THREE.Color[], openProfile?:boolean}} [o]
 *   hollow: wall thickness → open tube ends show a ring (profile must be a circle centred at 0).
 */
export function sweepGeometry(profile, pts, o = {}) {
  const { closedPath = false, caps = true, twist = 0, up = null, frame = 'rmf', creaseAngle = 50, hollow = 0, colors = null, openProfile = false } = o;
  let pr = profile.map(toV2);
  if (!openProfile) pr = ensureCCW(pr);
  if (creaseAngle < 180) pr = creasePoints(pr, creaseAngle, !openProfile);
  const n = pts.length;
  const { T, U, S } = pathFrames(pts, { closed: closedPath, up, mode: frame });
  const L = pathLength(pts);
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const val = (f, i, def = 1) => {
    if (f == null) return def;
    if (typeof f === 'function') return f(L > 0 ? cum[i] / L : 0, i);
    if (Array.isArray(f)) return f[i] ?? f[f.length - 1];
    return f;
  };
  const ringAt = (i, prof, extraScale = 1) => {
    const s = val(o.scale, i) * extraScale, sx = s * val(o.scaleX, i), sy = s * val(o.scaleY, i);
    const tw = twist * (L > 0 ? cum[i] / L : 0);
    const c = Math.cos(tw), sn = Math.sin(tw);
    return prof.map((p) => {
      const x = p.x * sx, y = p.y * sy;
      const xr = x * c - y * sn, yr = x * sn + y * c;
      return pts[i].clone().addScaledVector(S[i], xr).addScaledVector(U[i], yr);
    });
  };
  const rows = [];
  for (let i = 0; i < n; i++) rows.push(ringAt(i, pr));
  const gb = new GeoBuilder().grid(rows, { closedU: closedPath, closedV: !openProfile, colors });
  if (!closedPath && !openProfile && hollow > 0) {
    const r0 = pr.reduce((m, p) => Math.max(m, p.length()), 0) || 1;
    const k = Math.max(0.05, (r0 - hollow) / r0);
    const inner = [];
    for (let i = 0; i < n; i++) inner.push(ringAt(i, pr, k).reverse());
    gb.grid(inner, { closedV: true, colors });
    // end rings
    const end = (i, outward) => {
      const o1 = rows[i], i1 = ringAt(i, pr, k);
      const rr = outward ? [o1, i1] : [i1, o1];
      gb.grid(rr, { closedV: true, colors: colors ? [colors[i], colors[i]] : null });
    };
    end(n - 1, true); end(0, false);
  } else if (!closedPath && !openProfile && caps) {
    const c0 = colors ? colors[0] : null, c1 = colors ? colors[n - 1] : null;
    gb.cap(rows[0], pr, T[0].clone().negate(), c0);
    gb.cap(rows[n - 1], pr, T[n - 1].clone(), c1);
  }
  return gb.build();
}

/**
 * Loft through rings of explicit 3D points (all rings same point count, ordered consistently).
 * Ring winding is detected automatically so normals face OUT of the tube; pass flip:true for an
 * inward-facing surface (e.g. the inside of a reflector or a duct). Caps (open ends) always face outward.
 */
export function loftRingsGeometry(rings, { closed = false, caps = true, flip = false } = {}) {
  const r = rings.map((ring) => ring.map(toV3));
  const centroid = (ring) => ring.reduce((a, p) => a.add(p), V3()).divideScalar(ring.length);
  const newell = (ring) => {
    const nrm = V3();
    for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; nrm.x += (p.y - q.y) * (p.z + q.z); nrm.y += (p.z - q.z) * (p.x + q.x); nrm.z += (p.x - q.x) * (p.y + q.y); }
    return nrm.normalize();
  };
  // natural grid normal (d ring × d point) is outward iff ring winding opposes the progression direction
  const prog = centroid(r[Math.min(1, r.length - 1)]).sub(centroid(r[0]));
  const auto = newell(r[0]).dot(prog) > 0;
  const gb = new GeoBuilder().grid(r, { closedU: closed, closedV: true, flip: auto !== flip });
  if (caps && !closed) {
    const capOf = (ring, sign) => {
      const c = centroid(ring);
      const nrm = newell(ring);
      const ax = V3().subVectors(ring[0], c).normalize(), ay = V3().crossVectors(nrm, ax);
      const r2 = ring.map((p) => V2(V3().subVectors(p, c).dot(ax), V3().subVectors(p, c).dot(ay)));
      const dirn = V3().subVectors(c, centroid(r[sign > 0 ? r.length - 2 : 1]));
      gb.cap(ring, r2, nrm.dot(dirn) >= 0 ? nrm : nrm.clone().negate());
    };
    capOf(r[0], -1); capOf(r[r.length - 1], 1);
  }
  return gb.build();
}

/** 1D uniform Catmull-Rom interpolation of an array of numbers at t ∈ [0,1]. */
function crScalar(arr, t) {
  const n = arr.length;
  if (n === 1) return arr[0];
  const f = clamp(t, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(f)), u = f - i;
  const p0 = arr[Math.max(0, i - 1)], p1 = arr[i], p2 = arr[i + 1], p3 = arr[Math.min(n - 1, i + 2)];
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

/**
 * 2D section ring for loft(): superellipse with independent top/bottom half-heights & exponents,
 * optional bottom tunnel (frame-backbone notch under a fuel tank) and lateral offset.
 * x = lateral (S), y = up (U). @returns {THREE.Vector2[]} CCW
 */
export function sectionRing(sec, count = 48) {
  const w = sec.w ?? 0.2;
  const top = sec.top ?? (sec.h ?? 0.1) / 2, bottom = sec.bottom ?? (sec.h ?? 0.1) / 2;
  const nT = sec.nTop ?? sec.n ?? 2.5, nB = sec.nBottom ?? sec.n ?? 2.5;
  const tw = sec.tunnelW ?? 0, th = sec.tunnelH ?? 0;
  const wTop = sec.wTop ?? w, wBot = sec.wBottom ?? w; // allow trapezoid-ish sections
  const at = (t) => {
    const c = Math.cos(t), s = Math.sin(t);
    const upper = s >= 0;
    const n = upper ? nT : nB;
    const halfW = lerp(wBot, wTop, smooth((s + 1) / 2)) / 2;
    const x = halfW * sgnPow(c, 2 / n);
    const y = (upper ? top : bottom) * sgnPow(s, 2 / n);
    return V2(x, y);
  };
  // tunnel notch + 2D offset are applied AFTER resampling so they don't shift point correspondence
  const finish = (q) => {
    if (q.y < 0 && tw > 0) { const u = q.x / (tw / 2); if (Math.abs(u) < 1) q.y += Math.min(th, bottom * 0.9) * Math.pow(1 - u * u, 1.5); }
    q.x += sec.dx ?? 0; q.y += sec.dy ?? 0;
    return q;
  };
  // Resample by arc length, separately for the right half (bottom→top) and left half (top→bottom),
  // so ring point i corresponds to the same feature on every section (no shading ridges in lofts).
  count = Math.max(8, count + (count % 2));
  const half = count / 2, dense = Math.max(64, count * 8);
  const out = [];
  for (const [t0, t1] of [[-Math.PI / 2, Math.PI / 2], [Math.PI / 2, 1.5 * Math.PI]]) {
    const pts = [], cum = [0];
    for (let i = 0; i <= dense; i++) pts.push(at(t0 + ((t1 - t0) * i) / dense));
    for (let i = 1; i <= dense; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const L = cum[dense];
    let j = 0;
    for (let k = 0; k < half; k++) {
      // mild density warp: ~1.5x more points at the crown & belly (tunnel), fewer on the flat flanks
      const u = k / half, sL = (u - (0.33 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI)) * L;
      while (j < dense - 1 && cum[j + 1] < sL) j++;
      const f = (sL - cum[j]) / Math.max(1e-12, cum[j + 1] - cum[j]);
      out.push(finish(pts[j].clone().lerp(pts[j + 1], f)));
    }
  }
  return out;
}

/**
 * Organic loft through sparse cross-sections — THE tool for tanks, seats, shrouds, side panels, fairings.
 * Each section: { pos:[x,y,z] (centre), w (width along frame side S), h | top/bottom (extent along U),
 *   n | nTop/nBottom (2 = ellipse, 3-6 = boxier), tunnelW/tunnelH (underside notch), roll (rad), dx/dy (2D offset),
 *   wTop/wBottom (width at top / bottom), up:[x,y,z] (override frame up) }.
 * Centres are joined by a Catmull-Rom spline, all scalars are interpolated smoothly.
 * Frame: by default sections stay upright (U ≈ +Y, S = T × U); for a path running along +X
 * section width therefore lies along world Z.
 * @param {Object[]} sections
 * @param {{samples?:number, ring?:number, caps?:'flat'|'round'|'none', capLength?:number|number[], up?:any, frame?:'up'|'rmf', closed?:boolean}} [o]
 */
export function loftGeometry(sections, o = {}) {
  const { samples = sg(40), ring = sg(56, 12), caps = 'round', up = [0, 1, 0], frame = 'up', closed = false } = o;
  const centres = sections.map((s) => toV3(s.pos ?? s.center ?? [0, 0, 0]));
  const curve = centres.length > 1 ? new THREE.CatmullRomCurve3(centres, closed, 'catmullrom', 0.5) : null;
  const keys = ['w', 'top', 'bottom', 'nTop', 'nBottom', 'tunnelW', 'tunnelH', 'roll', 'dx', 'dy', 'wTop', 'wBottom'];
  const norm = sections.map((s) => ({
    w: s.w ?? 0.2, top: s.top ?? (s.h ?? 0.1) / 2, bottom: s.bottom ?? (s.h ?? 0.1) / 2,
    nTop: s.nTop ?? s.n ?? 2.5, nBottom: s.nBottom ?? s.n ?? 2.5, tunnelW: s.tunnelW ?? 0, tunnelH: s.tunnelH ?? 0,
    roll: s.roll ?? 0, dx: s.dx ?? 0, dy: s.dy ?? 0, wTop: s.wTop ?? s.w ?? 0.2, wBottom: s.wBottom ?? s.w ?? 0.2,
  }));
  const arrays = {};
  for (const k of keys) arrays[k] = norm.map((s) => s[k]);
  const ups = sections.map((s) => (s.up ? toV3(s.up).normalize() : null));
  const hasUps = ups.some(Boolean);
  const N = DETAIL < 1 && samples >= 24 ? Math.round(samples * 0.75) : samples;
  const pts = [], params = [];
  for (let i = 0; i <= (closed ? N - 1 : N); i++) {
    const t = i / N;
    pts.push(curve ? curve.getPoint(t) : centres[0].clone());
    const p = {};
    for (const k of keys) p[k] = crScalar(arrays[k], t);
    p.w = Math.max(1e-5, p.w); p.wTop = Math.max(1e-5, p.wTop); p.wBottom = Math.max(1e-5, p.wBottom);
    p.top = Math.max(1e-5, p.top); p.bottom = Math.max(1e-5, p.bottom);
    p.nTop = Math.max(0.6, p.nTop); p.nBottom = Math.max(0.6, p.nBottom);
    params.push(p);
  }
  let upF = up;
  if (hasUps) {
    const upArr = ups.map((u) => u || toV3(up));
    upF = (pt, i) => { const t = i / N; return V3(crScalar(upArr.map((u) => u.x), t), crScalar(upArr.map((u) => u.y), t), crScalar(upArr.map((u) => u.z), t)); };
  }
  const { T, U, S } = pathFrames(pts, { closed, up: upF, mode: frame });
  const ring2 = params.map((p) => {
    const r = sectionRing(p, ring);
    if (p.roll) { const c = Math.cos(p.roll), s = Math.sin(p.roll); for (const q of r) { const x = q.x * c - q.y * s; q.y = q.x * s + q.y * c; q.x = x; } }
    return r;
  });
  const to3 = (i, r2, scale = 1, shift = 0, centroid = V2()) => r2.map((q) => pts[i].clone()
    .addScaledVector(S[i], centroid.x + (q.x - centroid.x) * scale)
    .addScaledVector(U[i], centroid.y + (q.y - centroid.y) * scale)
    .addScaledVector(T[i], shift));
  const rows = [];
  const centroidOf = (r2) => r2.reduce((a, q) => a.add(q), V2()).divideScalar(r2.length);
  const capLen = (end) => {
    const c = o.capLength;
    if (Array.isArray(c)) return c[end];
    if (c != null) return c;
    const p = params[end ? params.length - 1 : 0];
    return Math.min(p.w, p.top + p.bottom) * 0.35;
  };
  const K = sg(8, 3);
  // Round caps continue the body's taper tangentially: scale(a) = cos a·(1 + k sin a), shift = Lc sin a,
  // with k chosen so d(scale)/d(shift) at the joint equals the body's relative taper rate (no neck/kink).
  const sizeOf = (p) => p.w + p.top + p.bottom;
  const taperK = (iEnd, iIn, Lc) => {
    const d = pts[iEnd].distanceTo(pts[iIn]);
    if (d < 1e-9) return 0;
    const m = (sizeOf(params[iEnd]) - sizeOf(params[iIn])) / sizeOf(params[iEnd]) / d; // >0 if growing toward the end
    return clamp(m * Lc, -0.7, 0.7);
  };
  if (!closed && caps === 'round') {
    const c0 = centroidOf(ring2[0]), Lc = capLen(0), kk = pts.length > 1 ? taperK(0, 1, Lc) : 0;
    for (let k = K; k >= 1; k--) { const a = (k / K) * (Math.PI / 2); rows.push(to3(0, ring2[0], Math.cos(a) * (1 + kk * Math.sin(a)), -Lc * Math.sin(a), c0)); }
  }
  for (let i = 0; i < pts.length; i++) rows.push(to3(i, ring2[i]));
  if (!closed && caps === 'round') {
    const last = pts.length - 1, c1 = centroidOf(ring2[last]), Lc = capLen(1), kk = pts.length > 1 ? taperK(last, last - 1, Lc) : 0;
    for (let k = 1; k <= K; k++) { const a = (k / K) * (Math.PI / 2); rows.push(to3(last, ring2[last], Math.cos(a) * (1 + kk * Math.sin(a)), Lc * Math.sin(a), c1)); }
  }
  const gb = new GeoBuilder().grid(rows, { closedU: closed, closedV: true });
  if (!closed && caps === 'flat') {
    gb.cap(rows[0], ring2[0], T[0].clone().negate());
    gb.cap(rows[rows.length - 1], ring2[ring2.length - 1], T[T.length - 1].clone());
  }
  const g = gb.build();
  g.userData = { path: pts, frames: { T, U, S } };
  return g;
}

/**
 * Thin curved plastic shell (fenders, mud guards, skid plates, chain guards, number-plate cowls).
 * Cross-section: a crowned strip of width w with thickness t, rounded edges and optional edge roll
 * (lip: positive rolls the edges DOWN = away from U, like a fender's turned edge).
 * Runs along `points` (Catmull-Rom). U = normal "outside" of the shell: by default radial from
 * `center` (e.g. wheel axle) if given, otherwise `up`.
 * width/crown/lip may be numbers, arrays per control point, or functions of t∈[0,1].
 */
export function shellGeometry(points, o = {}) {
  const { width = 0.12, thickness = 0.003, crown = 0.015, lip = 0.006, lipWidth = 0.18, center = null, up = [0, 1, 0], samples = null, across = sg(14, 10) } = o;
  const pts = splinePath(points, samples ?? sg(48, 8));
  const n = pts.length;
  const c = center ? toV3(center) : null;
  const upF = c ? (p) => p.clone().sub(c) : toV3(up);
  const { T, U, S } = pathFrames(pts, { up: upF, mode: 'up' });
  const val = (f, t) => {
    if (typeof f === 'function') return f(t);
    if (Array.isArray(f)) return crScalar(f, t);
    return f;
  };
  const rows = [];
  const halfT = thickness / 2;
  const prof = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const w = val(width, t), cr = val(crown, t), lp = val(lip, t), lw = val(lipWidth, t);
    // centre line y(s), s ∈ [-1,1]
    const yc = (s) => {
      let y = cr * (1 - s * s);
      const e = (Math.abs(s) - (1 - lw)) / Math.max(1e-6, lw);
      if (e > 0) y -= lp * e * e;
      return y;
    };
    const pr = [];
    const m = across;
    const bot = [], top = [];
    for (let k = 0; k <= m; k++) {
      const s = -1 + (2 * k) / m;
      const x = (s * w) / 2, y = yc(s);
      const ds = 1e-3, dy = (yc(s + ds) - yc(s - ds)) / (2 * ds) / (w / 2);
      const nx = -dy, ny = 1, l = Math.hypot(nx, ny);
      bot.push(V2(x - (nx / l) * halfT, y - (ny / l) * halfT));
      top.push(V2(x + (nx / l) * halfT, y + (ny / l) * halfT));
    }
    // bottom left→right, right edge round, top right→left, left edge round
    for (const p of bot) pr.push(p);
    const edge = (a, b, k = 3) => { const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; const r = a.distanceTo(b) / 2; const a0 = Math.atan2(a.y - cy, a.x - cx); for (let j = 1; j < k; j++) { const aa = a0 + (Math.PI * j) / k; pr.push(V2(cx + r * Math.cos(aa), cy + r * Math.sin(aa))); } };
    edge(bot[m], top[m]);
    for (let k = m; k >= 0; k--) pr.push(top[k]);
    edge(top[0], bot[0]);
    prof.push(pr);
    rows.push(pr.map((q) => pts[i].clone().addScaledVector(S[i], q.x).addScaledVector(U[i], q.y)));
  }
  const gb = new GeoBuilder().grid(rows, { closedV: true });
  gb.cap(rows[0], prof[0], T[0].clone().negate());
  gb.cap(rows[n - 1], prof[n - 1], T[n - 1].clone());
  const g = gb.build();
  g.userData = { path: pts, frames: { T, U, S } };
  return g;
}

// Three.js builds disposable flat normals during extrusion. The plate's crease
// pass supplies its own normals immediately after centering the positions.
class PlateExtrusion extends THREE.ExtrudeGeometry {
  // Private fields initialize once super() has finished its initial extrusion.
  #constructed;

  computeVertexNormals() {
    if (#constructed in this) super.computeVertexNormals();
  }
}

function plateUVGenerator() {
  const uv = [V2(), V2(), V2(), V2()];
  return {
    generateTopUV(_geometry, points, a, b, c) {
      uv[0].set(points[a * 3], points[a * 3 + 1]);
      uv[1].set(points[b * 3], points[b * 3 + 1]);
      uv[2].set(points[c * 3], points[c * 3 + 1]);
      return uv;
    },
    generateSideWallUV(_geometry, points, a, b, c, d) {
      const axis = Math.abs(points[a * 3 + 1] - points[b * 3 + 1]) < Math.abs(points[a * 3] - points[b * 3]) ? 0 : 1;
      uv[0].set(points[a * 3 + axis], 1 - points[a * 3 + 2]);
      uv[1].set(points[b * 3 + axis], 1 - points[b * 3 + 2]);
      uv[2].set(points[c * 3 + axis], 1 - points[c * 3 + 2]);
      uv[3].set(points[d * 3 + axis], 1 - points[d * 3 + 2]);
      return uv;
    },
  };
}

// A point may be removed only if it lies between its neighbours, close to
// their chord. Preserve coincident points (normal splits) and folded edges.
function nearChord(p, a, b, tolerance) {
  const x = b.x - a.x, y = b.y - a.y, z = (b.z ?? 0) - (a.z ?? 0);
  const dx = p.x - a.x, dy = p.y - a.y, dz = (p.z ?? 0) - (a.z ?? 0);
  const t = (dx * x + dy * y + dz * z) / (x * x + y * y + z * z);
  return t > 0 && t < 1 && (dx - t * x) ** 2 + (dy - t * y) ** 2 + (dz - t * z) ** 2 <= tolerance ** 2;
}

// Keep corners and short arcs of large plates within 0.2 mm. Some kits work in millimetres
// until the final merge. Never discard adjacent vertices in one pass.
function simplifyPlate(points, thickness) {
  if (points.length < 12) return points;
  const unit = thickness > 1 ? 1 : 0.001;
  const line = points.map(toV2);
  // Cam lobes and other small running parts stay within 0.02 mm so they keep touching what they drive.
  const xs = line.map(p => p.x), ys = line.map(p => p.y);
  const small = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 60 * unit;
  const tolerance = (small ? 0.02 : 0.2) * unit;
  return line.filter((p, i) => {
    if (!(i % 2) || i === line.length - 1) return true;
    return !nearChord(p, line[i - 1], line[i + 1], tolerance);
  });
}

/**
 * Extruded plate: outline in local XY, thickness along Z centred on z = 0. Outline dims are exact
 * (bevel is inset). Normals creased at > creaseAngle.
 */
export function plateGeometry(outline, thickness = 0.004, { bevel = 0.0008, holes = [], bevelSegments = 2, creaseAngle = 35 } = {}) {
  if (DETAIL < 1) {
    // Large polished edges need the original normal transitions in closeups.
    const metres = thickness > 1 ? bevel / 1000 : bevel;
    if (metres < 0.002) bevelSegments = sg(bevelSegments, 1);
    if (metres <= 0.0006) bevel = 0;
    if (Array.isArray(outline)) outline = simplifyPlate(outline, thickness);
    holes = holes?.map(h => Array.isArray(h) ? simplifyPlate(h, thickness) : h);
  }
  const shape = makeShape(outline, holes);
  const b = Math.max(0, Math.min(bevel, thickness * 0.45));
  const depth = Math.max(1e-5, thickness - 2 * b);
  const options = { depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: b > 0 ? bevelSegments : 0, curveSegments: 6, steps: 1, UVGenerator: plateUVGenerator() };
  const geo = new PlateExtrusion(shape, options);
  delete options.UVGenerator;
  // Only Z changes. The extrusion normals are about to be replaced, so skip
  // the full matrix transform and normal renormalization on every corner.
  const positions = geo.attributes.position.array;
  for (let i = 2; i < positions.length; i += 3) positions[i] -= depth / 2;
  creasePlate(geo, creaseAngle * DEG, depth / 2 + b);
  fixZeroNormals(geo);
  geo.computeBoundingSphere();
  return geo;
}

/** Replace zero/NaN normals (from degenerate triangles) with their face normal or +Z. Non-indexed geometry. */
function fixZeroNormals(geo) {
  const n = geo.attributes.normal, p = geo.attributes.position;
  const a = V3(), b = V3(), c = V3();
  for (let i = 0; i < n.count; i++) {
    const x = n.getX(i), y = n.getY(i), z = n.getZ(i);
    const lengthSq = x*x + y*y + z*z;
    if (lengthSq > 0.25 && Number.isFinite(lengthSq)) continue;
    const t = i - (i % 3);
    let f = V3(0, 0, 1);
    if (!geo.index && t + 2 < p.count) {
      a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2);
      const cr = b.sub(a).cross(c.sub(a));
      if (cr.lengthSq() > 1e-24) f = cr.normalize();
      else f = V3(0, 0, Math.sign(a.z) || 1);
    }
    n.setXYZ(i, f.x, f.y, f.z);
  }
  n.needsUpdate = true;
}

/** Ring / annulus lathe in one call: [rIn, rOut] from y0 to y1 with optional edge chamfer. */
function tubeRingProfile(rIn, rOut, y0, y1, ch = 0) {
  ch = Math.min(ch, (rOut - rIn) * 0.4, (y1 - y0) * 0.4);
  if (rIn <= 0) {
    return ch > 0
      ? [[0, y0], [rOut - ch, y0], [rOut, y0 + ch], [rOut, y1 - ch], [rOut - ch, y1], [0, y1]]
      : [[0, y0], [rOut, y0], [rOut, y1], [0, y1]];
  }
  return ch > 0
    ? [[rIn + ch, y0], [rOut - ch, y0], [rOut, y0 + ch], [rOut, y1 - ch], [rOut - ch, y1], [rIn + ch, y1], [rIn, y1 - ch], [rIn, y0 + ch], [rIn + ch, y0]]
    : [[rIn, y0], [rOut, y0], [rOut, y1], [rIn, y1], [rIn, y0]];
}

/** Cylinder/ring along an axis as geometry (cheap helper used everywhere). */
function cylGeo(rOut, len, { rIn = 0, axis = 'y', seg = 24, ch = 0, center = true } = {}) {
  const y0 = center ? -len / 2 : 0, y1 = center ? len / 2 : len;
  const pr = tubeRingProfile(rIn, rOut, y0, y1, ch);
  return latheGeometry(pr, { segments: sg(seg, 6), axis, closed: rIn > 0 });
}

/** hexagon prism along axis (nuts, bolt heads, hex sections) */
function hexGeo(af, len, { axis = 'y', ch = 0.15, hole = 0, center = true } = {}) {
  const R = af / Math.sqrt(3);
  const pts = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; pts.push(V2(R * Math.cos(a), R * Math.sin(a))); }
  const g = plateGeometry(pts, len, { bevel: Math.min(len * 0.2, af * ch * 0.25), holes: hole > 0 ? [{ x: 0, y: 0, r: hole }] : [], creaseAngle: 30 });
  // plate is along Z; convert
  if (axis === 'y') g.rotateX(-Math.PI / 2);
  else if (axis === 'x') g.rotateY(Math.PI / 2);
  if (!center) {
    if (axis === 'y') g.translate(0, len / 2, 0);
    else if (axis === 'z') g.translate(0, 0, len / 2);
    else g.translate(len / 2, 0, 0);
  }
  return g;
}

/** Convert plate geometry (thickness along Z) so that thickness lies along Y (horizontal plate). */
function plateToY(g) { g.rotateX(-Math.PI / 2); return g; }

/** Place many copies of a geometry with matrices and merge (fast "baked instancing"). */
export function instanceMerge(geo, matrices) {
  return mergeGeometryEntries(geo ? Array.from(matrices, (m) => [geo, m]) : []);
}

/** Matrix helper: compose(position[], euler[] radians, scale[]) */
export function mat4(pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  return new THREE.Matrix4().compose(toV3(pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])), toV3(s));
}

/** Matrix that maps local +Y onto the segment a→b (origin at a); scale.y = 1. */
function mat4AlongY(a, b, up = null) {
  a = toV3(a); b = toV3(b);
  const d = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
  return new THREE.Matrix4().compose(a, q, V3(1, 1, 1));
}

/** Flatten a group's meshes (with transforms relative to `root`) into geometry per material. */
function collectByMaterial(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const map = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const key = o.material;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push([o.geometry, m]);
  });
  return map;
}

// ═════════════════════════════════════════════════════════════════════════════
// §3  TUBES, STRUCTURE & SURFACES (return Mesh)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Smooth tube through points (centripetal Catmull-Rom). Use for hoses, cables, organic tubes.
 * For real bent frame/handlebar/exhaust tubing use bentTube().
 * @param {Array<number[]|THREE.Vector3>} points  path control points (metres)
 * @param {number} [r=0.0125] radius (m)
 * @param {{material?:THREE.Material, radial?:number, segments?:number, closed?:boolean, caps?:boolean, rEnd?:number, hollow?:number, name?:string}} [o]
 *   rEnd: taper to this radius at the end; hollow: wall thickness → open ends show the bore.
 * @returns {THREE.Mesh} userData.path = sampled points, userData.length
 * @example const hose = tube([[0,0,0],[0.05,0.1,0],[0.15,0.12,0.02]], 0.008, { material: M.rubber });
 */
export function tube(points, r = 0.0125, o = {}) {
  const { material = M.steel, radial = 16, segments = null, closed = false, caps = true, rEnd = null, hollow = 0, name = 'tube', tension = 0.5 } = o;
  const pts = splinePath(points, segments, { closed, tension });
  const prof = circlePoints(r, radialSegments(radial, Math.max(r, rEnd)));
  const scale = rEnd == null ? null : (t) => lerp(1, rEnd / r, t);
  const g = sweepGeometry(prof, pts, { closedPath: closed, caps, scale, hollow, creaseAngle: 180 });
  const m = mesh(g, material, name);
  m.userData.path = pts; m.userData.length = pathLength(pts);
  return m;
}

/**
 * Tube with straight runs joined by radiused bends — like real mandrel-bent frame tubing,
 * handlebars, header pipes. `points` are the virtual sharp corners.
 * @param {Array<number[]|THREE.Vector3>} points
 * @param {number} [r=0.0127] tube radius (m)  (e.g. 25.4 mm frame tube → r = 0.0127)
 * @param {{bendRadius?:number|number[], material?:THREE.Material, radial?:number, caps?:boolean, hollow?:number, rEnd?:number, colors?:THREE.Color[], name?:string}} [o]
 *   bendRadius: centreline bend radius (default 3·r·2 = 3 D); per-corner array allowed.
 * @returns {THREE.Mesh} userData.path (sampled centreline), userData.length
 * @example const downtube = bentTube([[1.2,0.95,0],[0.95,0.35,0],[0.55,0.25,0]], 0.016, { bendRadius: 0.08, material: powder('#b00') });
 */
export function bentTube(points, r = 0.0127, o = {}) {
  const { bendRadius = r * 6, material = M.steel, radial = 16, caps = true, hollow = 0, rEnd = null, name = 'bentTube', maxSegLength = 0 } = o;
  const pts = bentPath(points, bendRadius, { maxSegLength: rEnd != null ? Math.max(maxSegLength, 0) || 0.05 : maxSegLength });
  const prof = circlePoints(r, radialSegments(radial, Math.max(r, rEnd)));
  const scale = rEnd == null ? null : (t) => lerp(1, rEnd / r, t);
  const g = sweepGeometry(prof, pts, { caps, hollow, scale, creaseAngle: 180, colors: o.colorsFn ? pts.map((p, i) => o.colorsFn(i / (pts.length - 1))) : null });
  const m = mesh(g, material, name);
  m.userData.path = pts; m.userData.length = pathLength(pts);
  return m;
}

/**
 * Rectangular / box-section member along a path (swingarm arms, aluminium spars, sub-frame rails).
 * Section w (along frame side S) × h (along frame up U) with corner radius; U stays close to `up`.
 * @param {Array<number[]|THREE.Vector3>} points
 * @param {number} [w=0.03] section width (m)
 * @param {number} [h=0.06] section height (m)
 * @param {{cornerRadius?:number, bendRadius?:number, smooth?:boolean, scaleW?:number[]|Function, scaleH?:number[]|Function, up?:number[], material?:THREE.Material, name?:string}} [o]
 *   smooth:true → spline path instead of bent path; scaleW/scaleH taper (per sample or f(t)).
 * @example const arm = rectTube([[0,0,0.11],[-0.55,0.0,0.12]], 0.03, 0.065, { scaleH: t => 1 - 0.35*t });
 */
export function rectTube(points, w = 0.03, h = 0.06, o = {}) {
  const { cornerRadius = Math.min(w, h) * 0.18, bendRadius = Math.max(w, h) * 1.5, smooth: sm = false, material = M.steel, up = [0, 1, 0], name = 'rectTube', segments = null } = o;
  let pts = sm ? splinePath(points, segments) : bentPath(points, bendRadius, { maxSegLength: (o.scaleW || o.scaleH) ? 0.04 : 0 });
  const prof = roundedRectPoints(w, h, cornerRadius, sg(3, 2));
  const g = sweepGeometry(prof, pts, { scaleX: o.scaleW, scaleY: o.scaleH, up, frame: 'up', creaseAngle: 60 });
  const m = mesh(g, material, name);
  m.userData.path = pts;
  return m;
}
/** Alias of rectTube (box-section). */
export const boxSection = rectTube;

/**
 * Rounded box centred at the origin (w along X, h along Y, d along Z).
 * @example const cdi = roundedBox(0.08, 0.05, 0.025, 0.006, { material: M.blackPlastic });
 */
export function roundedBox(w = 0.1, h = 0.05, d = 0.05, r = 0.005, { material = M.castAlu, segments = 3, name = 'roundedBox' } = {}) {
  r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5);
  const g = DETAIL < 1 && r <= 0.0015
    ? new THREE.BoxGeometry(w, h, d)
    : roundedBoxGeometry(w, h, d, sg(segments, 1), Math.max(r, 1e-5));
  return mesh(g, material, name);
}

/**
 * Flat plate from a 2D outline (gussets, brackets, side covers, triple clamps, chain guards…).
 * Outline lies in local XY (draw it in bike side view: x forward, y up); thickness along Z, centred.
 * @param {Array<number[]>|THREE.Vector2[]|THREE.Shape} outline
 * @param {number} [thickness=0.004]
 * @param {{bevel?:number, holes?:Array, material?:THREE.Material, name?:string, creaseAngle?:number}} [o]
 *   holes: [{x,y,r}] circles, {slot:[x1,y1,x2,y2], r}, or point arrays.
 * @example const gusset = plate([[0,0],[0.08,0],[0,0.06]], 0.003, { bevel: 0.0005, holes: [{x:0.02,y:0.015,r:0.005}] });
 */
export function plate(outline, thickness = 0.004, o = {}) {
  const { material = M.steel, name = 'plate' } = o;
  return mesh(plateGeometry(outline, thickness, o), material, name);
}

/**
 * Lathe (surface of revolution). profile [[r, y], ...] revolved about local Y (axis:'z' for rotating parts).
 * List the profile CCW in the (r,y) plane (outer surface going up) for outward normals.
 * @example const knob = lathe([[0,0],[0.01,0],[0.012,0.004],[0.01,0.012],[0,0.013]], { axis: 'y', material: M.chrome });
 */
export function lathe(profile, o = {}) {
  const { material = M.aluminum, segments = 32, name = 'lathe' } = o;
  const count = DETAIL < 1 ? radialSegments(segments, profile.reduce((r, p) => Math.max(r, p.x ?? p[0]), 0)) : sg(segments, 6);
  return mesh(latheGeometry(profile, { ...o, segments: count }), material, name);
}

/**
 * Extrude a 2D outline. Without `path`: straight extrusion of `depth` along Z (centred) with bevel+holes.
 * With `path` (3D points): the outline is swept along the path (bentPath if `bendRadius`, else spline).
 * @example const rib = extrudeShape([[0,0],[0.1,0],[0.1,0.01],[0,0.02]], 0.004);
 */
export function extrudeShape(outline, depth = 0.01, o = {}) {
  const { path = null, material = M.castAlu, name = 'extrude', bendRadius = null } = o;
  if (path) {
    const pts = bendRadius != null ? bentPath(path, bendRadius) : splinePath(path);
    return mesh(sweepGeometry(outline, pts, o), material, name);
  }
  return mesh(plateGeometry(outline, depth, o), material, name);
}

/**
 * Sweep a closed 2D profile (CCW, metres) along a 3D path.
 * @param {Array<number[]>} profile
 * @param {Array<number[]|THREE.Vector3>} path
 * @param {{spline?:boolean, bendRadius?:number, scale?:any, scaleX?:any, scaleY?:any, twist?:number, up?:number[], frame?:'rmf'|'up', caps?:boolean, material?:THREE.Material}} [o]
 * @example const rail = sweep(roundedRectPoints(0.02,0.04,0.004), [[0,0,0],[0.3,0.05,0]], { frame:'up' });
 */
export function sweep(profile, path, o = {}) {
  const { material = M.steel, name = 'sweep', spline = true, bendRadius = null } = o;
  const pts = bendRadius != null ? bentPath(path, bendRadius) : spline ? splinePath(path, o.segments) : path.map(toV3);
  return mesh(sweepGeometry(profile, pts, o), material, name);
}

/**
 * Organic loft through cross-sections (see loftGeometry for section fields). THE bodywork tool.
 * Also accepts an array of explicit closed 3D rings (Vector3[][]).
 * @example
 * // Fuel tank running along +X, width along Z, flat bottom with a frame tunnel:
 * const tank = loft([
 *   { pos:[0.55,0.98,0], w:0.16, top:0.03, bottom:0.04, n:3 },
 *   { pos:[0.70,1.02,0], w:0.34, top:0.10, bottom:0.10, nTop:2.4, nBottom:4, tunnelW:0.08, tunnelH:0.06 },
 *   { pos:[0.88,1.03,0], w:0.30, top:0.09, bottom:0.12, nTop:2.4, nBottom:4, tunnelW:0.08, tunnelH:0.07 },
 *   { pos:[1.00,1.00,0], w:0.18, top:0.04, bottom:0.06, n:3 },
 * ], { material: paint('#c00') });
 */
export function loft(sections, o = {}) {
  const { material = paint('#b8001a'), name = 'loft' } = o;
  if (Array.isArray(sections[0])) return mesh(loftRingsGeometry(sections, o), material, name);
  const m = mesh(loftGeometry(sections, o), material, name);
  m.userData.path = m.geometry.userData.path;
  return m;
}

/**
 * Thin curved shell — fenders, mud flaps, skid plates, number-plate cowls. See shellGeometry.
 * @param {Array<number[]>} points  centreline control points (shell runs along them)
 * @param {{width?:number|number[]|Function, thickness?:number, crown?:number|number[], lip?:number|number[], lipWidth?:number, center?:number[], up?:number[], material?:THREE.Material}} [o]
 *   center: e.g. the wheel axle → the shell's outside faces away from it (fender over a wheel).
 * @example // front fender above a 21" wheel (axle at origin), running from front tip to rear tip
 * const fender = shell([[0.25,0.30,0],[0.10,0.40,0],[-0.12,0.38,0],[-0.25,0.27,0]], { center:[0,0,0], width:[0.09,0.12,0.12,0.10], crown:0.02, lip:0.008, material: plastic('#d00') });
 */
export function shell(points, o = {}) {
  const { material = plastic('#e8e8e8'), name = 'shell' } = o;
  const m = mesh(shellGeometry(points, o), material, name);
  m.userData.path = m.geometry.userData.path;
  return m;
}

/**
 * Decal plane (w along X, h along Y, facing +Z) with a grid of vertices so it can be bent or
 * projected onto a curved surface (tank stripes, "XR" lettering, side-panel numbers).
 * Methods:  .bend(radius, axis='y')  wrap around a cylinder of given radius (axis through the
 *           plane's centre at z = -radius);  .conformTo(targets, {dir, offset})  project every vertex
 *           along `dir` (world, default = plane's -Z) onto the target meshes and lift by `offset`.
 * @param {THREE.Material} material  e.g. decal((ctx,w,h)=>{...}) from materials.js
 * @example const d = decalPlane(decal(drawXR), 0.18, 0.06); d.position.set(0.8,1.05,0.17); tankGroup.add(d);
 *          scene.updateMatrixWorld(); d.conformTo(tankMesh, { offset: 0.0008 });
 */
export function decalPlane(material, w = 0.2, h = 0.08, { segW = 24, segH = 10, name = 'decal' } = {}) {
  const g = new THREE.PlaneGeometry(w, h, sg(segW, 2), sg(segH, 2));
  const m = mesh(g, material, name);
  m.castShadow = false;
  m.renderOrder = 2;
  m.bend = (radius, axis = 'y') => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const s = axis === 'y' ? x : y;
      const a = s / radius;
      const ns = radius * Math.sin(a), nz = radius * (Math.cos(a) - 1);
      if (axis === 'y') p.setXYZ(i, ns, y, nz); else p.setXYZ(i, x, ns, nz);
    }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    return m;
  };
  m.conformTo = (targets, { dir = null, offset = 0.0006, maxDist = 0.25 } = {}) => {
    const list = (Array.isArray(targets) ? targets : [targets]);
    const meshes = [];
    for (const t of list) t.traverse((o) => { if (o.isMesh && o !== m) meshes.push(o); });
    m.updateMatrixWorld(true);
    const mw = m.matrixWorld, inv = mw.clone().invert();
    const d = dir ? toV3(dir).normalize() : V3(0, 0, -1).transformDirection(mw);
    const projector = new DecalProjector(meshes, d);
    const rc = projector.fallback ? new THREE.Raycaster(undefined, d, 0, maxDist * 2) : null;
    const p = g.attributes.position;
    const origin = V3();
    for (let i = 0; i < p.count; i++) {
      origin.fromBufferAttribute(p, i).applyMatrix4(mw).addScaledVector(d, -maxDist);
      if (rc) rc.set(origin, d);
      const point = rc ? rc.intersectObjects(meshes, false)[0]?.point : projector.nearest(origin, maxDist * 2);
      if (!point) continue;
      origin.copy(point).addScaledVector(d, -offset).applyMatrix4(inv);
      p.setXYZ(i, origin.x, origin.y, origin.z);
    }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    return m;
  };
  return m;
}

// ═════════════════════════════════════════════════════════════════════════════
// §4  WHEELS, TYRES & BRAKES  (rotation axis = local Z, centred at origin)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Parse an ISO / inch tyre size. '80/100-21', '120/90-18', '90/90-21 54S', '3.00-21', '4.60-18'.
 * @returns {{width:number, aspect:number, height:number, rimInch:number, rimDia:number, diameter:number, radius:number}} metres
 * @example parseTireSize('80/100-21').diameter // 0.6934
 */
export function parseTireSize(size = '80/100-21') {
  const s = String(size).trim();
  let width, aspect, rimInch, m;
  if ((m = /^(\d+)\s*\/\s*(\d+)\s*[-R\s]\s*[A-Z]?\s*(\d+(?:\.\d+)?)/i.exec(s))) { width = +m[1] / 1000; aspect = +m[2] / 100; rimInch = +m[3]; }
  else if ((m = /^(\d+(?:\.\d+)?)\s*[-x]\s*(\d+(?:\.\d+)?)/i.exec(s))) { width = +m[1] * 0.0254; aspect = +m[1] <= 3.5 ? 1.0 : 0.92; rimInch = +m[2]; }
  else throw new Error(`parseTireSize: cannot parse "${size}"`);
  const rimDia = rimInch * 0.0254, height = width * aspect, diameter = rimDia + 2 * height;
  return { width, aspect, height, rimInch, rimDia, diameter, radius: diameter / 2 };
}

// Height of the rim flange above the bead seat, as on an MT/WM rim. The tyre wall comes out above it.
const RIM_FLANGE = 0.014;

const KNOB = {
  // knob height (× section height), length/width (× section width), pitch (× knob length), rows: [[phi, yawDeg], ...] alternating A/B
  mx: { h: 0.16, l: 0.19, w: 0.21, pitch: 2.05, rows: [[[0, 0], [-0.82, 12], [0.82, -12]], [[-0.42, -6], [0.42, 6], [-1.17, 0], [1.17, 0]]] },
  dualsport: { h: 0.11, l: 0.24, w: 0.25, pitch: 1.6, rows: [[[-0.22, 8], [0.22, -8], [-0.9, 0], [0.9, 0]], [[0, 0], [-0.58, -10], [0.58, 10], [-1.18, 0], [1.18, 0]]] },
  trail: { h: 0.075, l: 0.27, w: 0.3, pitch: 1.4, rows: [[[-0.3, 15], [0.3, -15], [-0.98, 0], [0.98, 0]], [[0, 0], [-0.64, -15], [0.64, 15], [-1.2, 0], [1.2, 0]]] },
  // soft-terrain MX (e.g. Dunlop Geomax MX33): taller knobs (≈ 23 mm on a 110/100-18 vs ≈ 18 for 'mx') on a
  // much more open pitch (≈ 34 rows round a rear vs ≈ 50, mud/sand clean-out), split "block-in-block" centre
  // pair alternating with offset shoulder rows
  'mx-soft': { h: 0.21, l: 0.2, w: 0.2, pitch: 2.9, rows: [[[-0.24, 0], [0.24, 0], [-0.98, 14], [0.98, -14]], [[-0.58, -8], [0.58, 8], [-1.24, 0], [1.24, 0]]] },
};

/**
 * Tyre (rotation axis Z, centred). Real outside diameter derived from the size string.
 * Knobs are baked into one merged geometry (no extra draw calls).
 * @param {{size?:string, knobby?:boolean, knobPattern?:'mx'|'mx-soft'|'dualsport'|'trail', rimWidth?:number, material?:THREE.Material, segments?:number}} [o]
 *   rimWidth: bead width (m), default ≈ 0.55 × section width.
 * @returns {THREE.Mesh} userData: { size: parseTireSize(), radius, beadRadius }
 * @example const t = tire({ size: '120/90-18', knobby: true, knobPattern: 'dualsport' });
 */
export function tire(o = {}) {
  const { size = '80/100-21', knobby = true, knobPattern = 'mx', material = M.tire, segments = 96, name = 'tire' } = o;
  const S = parseTireSize(size);
  const W = S.width, H = S.height, Rb = S.rimDia / 2, Ro = S.radius;
  const Wb = o.rimWidth ?? W * 0.55;
  const kp = KNOB[knobPattern] || KNOB.mx;
  const kH = knobby ? kp.h * H : 0;
  const Rc = Ro - kH;
  const Rm = Rb + 0.5 * (Rc - Rb);
  const ar = Rc - Rm;
  const Wc = W * (knobby ? 0.94 : 1);
  const pc = knobby ? 1.0 : 0.75;
  const upper = (ph) => [Rm + ar * Math.pow(Math.max(0, Math.cos(ph)), pc), (Wc / 2) * Math.sin(ph)];
  const prof = [];
  const nl = 7, nu = sg(20, 8);
  // The bead stands inside the flange, so the visible sidewall starts just above it.
  const Rs = Math.min(Rb + RIM_FLANGE + 0.0006, Rb + 0.45 * (Rm - Rb)), wb = Wb / 2 - 0.0046;
  const wall = (i) => { const ps = (i / nl) * (Math.PI / 2); return [Rm - (Rm - Rs) * Math.sin(ps), wb + (Wc / 2 - wb) * Math.cos(ps)]; };
  prof.push([Rb, -wb]);
  for (let i = nl; i >= 1; i--) { const [r, y] = wall(i); prof.push([r, -y]); }
  for (let i = 0; i <= nu; i++) {
    const ph = -Math.PI / 2 + (i / nu) * Math.PI;
    let [r, y] = upper(ph);
    if (!knobby) { // road / trail grooves: a couple of shallow circumferential grooves
      for (const g of [-0.45, 0.45]) if (Math.abs(ph - g) < 0.06) r -= 0.002;
    }
    prof.push([r, y]);
  }
  for (let i = 1; i <= nl; i++) prof.push(wall(i));
  prof.push([Rb, wb], [Rb - 0.003, wb - 0.002], [Rb - 0.003, -wb + 0.002]);
  const carcass = latheGeometry(prof, { segments: sg(segments, Math.max(24, Math.min(segments, 64))), closed: true, creaseAngle: 70, axis: 'z' });
  const entries = [[carcass]];
  if (knobby) {
    const kl = kp.l * W, kw = kp.w * W;
    const knob = knobGeometry(kl, kw, kH, 0.004);
    const circ = TAU * Ro;
    let rows = Math.round(circ / (kl * kp.pitch));
    rows += rows % 2;
    const e = 1e-3;
    for (let k = 0; k < rows; k++) {
      const th = (k / rows) * TAU;
      const ct = Math.cos(th), st = Math.sin(th);
      const er = V3(ct, st, 0), et = V3(-st, ct, 0);
      for (const [ph, yaw] of kp.rows[k % 2]) {
        const [r, y] = upper(ph);
        const [r1, y1] = upper(ph + e), [r0, y0] = upper(ph - e);
        const tr = r1 - r0, ty = y1 - y0;
        let nr = ty, ny = -tr; const l = Math.hypot(nr, ny); nr /= l; ny /= l;
        const Y = er.clone().multiplyScalar(nr).add(V3(0, 0, ny)).normalize();
        let X = et.clone();
        if (yaw) X.applyAxisAngle(Y, yaw * DEG);
        const Z = V3().crossVectors(X, Y);
        const m = new THREE.Matrix4().makeBasis(X, Y, Z);
        m.setPosition(er.clone().multiplyScalar(r).add(V3(0, 0, y)));
        entries.push([knob, m]);
      }
    }
  }
  const m = mesh(mergeGeometryEntries(entries), material, name);
  m.userData = { size: S, radius: Ro, beadRadius: Rb, width: W };
  return m;
}

/** tyre knob: footprint l (local X) × w (local Z), height h along +Y, sunk `sink` below y=0 */
function knobGeometry(l, w, h, sink) {
  const base = roundedRectPoints(l, w, Math.min(l, w) * 0.22, sg(2, 1));
  const ring = (y, s) => base.map((p) => V3(p.x * s, y, p.y * s));
  const rows = [ring(-sink, 1.08), ring(h * 0.82, 1.0), ring(h * 0.82, 1.0), ring(h, 0.86)];
  const gb = new GeoBuilder().grid(rows, { closedV: true });
  gb.cap(rows[3], base.map((p) => V2(p.x, -p.y)), V3(0, 1, 0));
  return gb.build();
}

/**
 * Motorcycle rim cross-section revolved (axis Z). rimInch = bead-seat diameter in inches.
 * @returns {THREE.BufferGeometry} userData.bedRadius (spoke-bed radius)
 */
function rimGeometry(rimInch, width, segments = 96, depth = 0.019) {
  const Rb = (rimInch * 0.0254) / 2, h = width / 2, fl = RIM_FLANGE;
  const wellHalf = Math.max(0.002, h - 0.015);
  const left = [
    [Rb - depth, -(h - 0.009)],
    [Rb - depth + 0.004, -(h - 0.006)], // the side tapers in from the flange to the spoke bed
    [Rb - 0.002, -(h + 0.0008)],
    [Rb + fl - 0.005, -(h + 0.0017)],
    [Rb + fl - 0.0015, -(h + 0.0026)], // rolled lip, 3.8 mm thick
    [Rb + fl, -(h + 0.001)],
    [Rb + fl - 0.0012, -(h - 0.0012)],
    [Rb + 0.0016, -(h - 0.0012)],
    [Rb, -(h - 0.003)],
    [Rb, -(h - 0.009)],
    [Rb - 0.0078, -(wellHalf + 0.002)],
    [Rb - 0.0086, -wellHalf],
  ];
  const right = left.slice().reverse().map(([r, y]) => [r, -y]);
  const g = latheGeometry(left.concat(right), { segments: sg(segments, Math.max(24, Math.min(segments, 64))), closed: true, creaseAngle: 35, axis: 'z' });
  g.userData.bedRadius = Rb - depth;
  return g;
}

/**
 * Wheel hub (axis Z): barrel with two spoke flanges and bearing bosses.
 * @returns {THREE.BufferGeometry}
 */
function hubGeometry({ length = 0.14, dia = 0.055, flangeDia = 0.105, flangeSpacing = 0.075, flangeT = 0.005, flangeOffset = 0, boreR = 0.009, segments = 40 }) {
  const L = length / 2, rb = dia / 2, rf = flangeDia / 2, f0 = -flangeSpacing / 2 + flangeOffset, f1 = flangeSpacing / 2 + flangeOffset;
  const boss = Math.max(boreR + 0.008, rb * 0.62);
  const ft = flangeT / 2;
  const prof = [
    [boreR, -L], [boss, -L], [boss + 0.002, -L + 0.003], [boss + 0.002, f0 - ft - 0.014],
    [rb * 0.9, f0 - ft - 0.008], [rf * 0.55, f0 - ft - 0.002], [rf - 0.003, f0 - ft], [rf, f0 - ft + 0.002], [rf, f0 + ft - 0.001], [rf - 0.003, f0 + ft],
    [rb + 0.006, f0 + ft + 0.001], [rb, f0 + ft + 0.006],
    [rb * 0.92, (f0 + f1) / 2],
    [rb, f1 - ft - 0.006], [rb + 0.006, f1 - ft - 0.001],
    [rf - 0.003, f1 - ft], [rf, f1 - ft + 0.001], [rf, f1 + ft - 0.002], [rf - 0.003, f1 + ft], [rf * 0.55, f1 + ft + 0.002], [rb * 0.9, f1 + ft + 0.008],
    [boss + 0.002, f1 + ft + 0.014], [boss + 0.002, L - 0.003], [boss, L], [boreR, L], [boreR, -L],
  ];
  return latheGeometry(prof, { segments: sg(segments, 12), axis: 'z', closed: true, creaseAngle: 40 });
}

/**
 * Wire-spoked wheel: knobby tyre + aluminium rim + cast hub + laced spokes + nipples (+ rim locks,
 * valve, optional brake disc / sprocket / drum). Rotation axis = local Z, centred at the axle.
 * Children (named): tire, rim, hub, spokes, nipples, rimLocks, valve, disc, sprocket.
 * @param {{rimInch?:number, rimWidth?:number, spokes?:number, lacing?:'cross3'|'cross2'|'cross1'|'radial', hubLength?:number, hubDia?:number,
 *   flangeDia?:number, flangeSpacing?:number, flangeOffset?:number, rimMaterial?:THREE.Material, hubMaterial?:THREE.Material,
 *   spokeMaterial?:THREE.Material, nippleMaterial?:THREE.Material, tireSize?:string, knobby?:boolean, knobPattern?:string,
 *   rimLocks?:number, valveStem?:boolean, disc?:Object, sprocket?:Object, drum?:Object}} [o]
 *   rimWidth: inches (1.60, 2.15, 2.50) or metres if < 0.2.  disc: brakeDisc() options + {side:'left'|'right'}.
 *   sprocket: sprocket() options + {side}. drum: {dia, side} → drum-brake hub (flanges on the drum).
 * @returns {THREE.Group} userData: { radius, rimRadius, tire, hubLength, flangeZ:[zL,zR], discZ, sprocketZ }
 * @example const front = spokeWheel({ rimInch: 21, rimWidth: 1.6, tireSize: '80/100-21', disc: { diameter: 0.256, side: 'left' } });
 */
export function spokeWheel(o = {}) {
  const rimInch = o.rimInch ?? 21;
  let rimWidth = o.rimWidth ?? (rimInch >= 21 ? 1.6 : 2.15);
  if (rimWidth > 0.2) rimWidth *= 0.0254;
  const tireSize = o.tireSize ?? (rimInch >= 21 ? '80/100-21' : rimInch >= 19 ? '90/90-19' : rimInch >= 18 ? '120/90-18' : '130/80-17');
  const nSp = o.spokes ?? 36;
  const lacing = o.lacing ?? 'cross3';
  const cross = lacing === 'radial' ? 0 : +(lacing.replace('cross', '') || 3);
  const hubLength = o.hubLength ?? (rimInch >= 21 ? 0.14 : 0.17);
  const drum = o.drum || null;
  const flangeDia = o.flangeDia ?? (drum ? (drum.dia ?? 0.13) + 0.035 : rimInch >= 21 ? 0.1 : 0.125);
  const flangeSpacing = o.flangeSpacing ?? (drum ? 0.08 : rimInch >= 21 ? 0.07 : 0.085);
  const flangeOffset = o.flangeOffset ?? 0;
  const flangeT = 0.005;
  const rimMat = o.rimMaterial ?? M.aluminum, hubMat = o.hubMaterial ?? M.castAlu, spMat = o.spokeMaterial ?? M.steel, nipMat = o.nippleMaterial ?? M.chrome;
  const g = grp(o.name ?? 'spokeWheel');

  const t = tire({ size: tireSize, knobby: o.knobby ?? true, knobPattern: o.knobPattern ?? 'mx', rimWidth: rimWidth + 0.006, material: o.tireMaterial ?? M.tire });
  g.add(t);
  const rg = rimGeometry(rimInch, rimWidth);
  const rim = mesh(rg, rimMat, 'rim');
  g.add(rim);
  const bed = rg.userData.bedRadius;

  let hub;
  if (drum) {
    hub = drumHub({ ...drum, length: hubLength, flangeDia, flangeSpacing, flangeOffset, material: hubMat });
    hub.name = 'hub';
  } else {
    hub = mesh(hubGeometry({ length: hubLength, dia: o.hubDia ?? 0.055, flangeDia, flangeSpacing, flangeT, flangeOffset }), hubMat, 'hub');
  }
  g.add(hub);

  // ── spokes (cross-N lacing) ──
  const rf = flangeDia / 2 - 0.006;
  const sr = o.spokeRadius ?? 0.0019;
  const half = nSp / 2;
  const step = TAU / nSp;
  const spokeGB = new GeoBuilder(), nipGB = new GeoBuilder();
  const prof = circlePoints(sr, sg(6, 5));
  const nip = cylGeo(0.0029, 0.013, { seg: 8, ch: 0.0006, center: false });
  const headGeo = cylGeo(0.0034, 0.0022, { seg: 8, axis: 'z', ch: 0.0006 });
  const zF = [-flangeSpacing / 2 + flangeOffset, flangeSpacing / 2 + flangeOffset];
  for (let side = 0; side < 2; side++) {
    const zf = zF[side], out = side === 0 ? -1 : 1;
    for (let k = 0; k < half; k++) {
      const ha = k * 2 * step + side * step;
      const dir = k % 2 === 0 ? 1 : -1;
      const ra = ha + dir * cross * 2 * step;
      const headOut = k % 2 === 0; // heads alternate outside/inside the flange
      const s = headOut ? out : -out;
      const off = flangeT / 2 + 0.0012;
      const H0 = V3(rf * Math.cos(ha), rf * Math.sin(ha), zf + s * off);
      const H1 = V3(rf * Math.cos(ha), rf * Math.sin(ha), zf - s * off);
      const rimZ = out * Math.min(0.006, rimWidth * 0.15);
      const R = V3((bed + 0.001) * Math.cos(ra), (bed + 0.001) * Math.sin(ra), rimZ);
      const path = bentPath([H0, H1, R], 0.0035, { arcStepDeg: 18 });
      spokeGB.add(sweepGeometry(prof, path, { caps: false, creaseAngle: 180 }));
      spokeGB.add(headGeo, new THREE.Matrix4().makeTranslation(H0.x, H0.y, H0.z + s * 0.001));
      // nipple: from rim bed inward along the spoke
      const d = H1.clone().sub(R).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
      nipGB.add(nip, new THREE.Matrix4().compose(R.clone().addScaledVector(d, -0.003), q, V3(1, 1, 1)));
    }
  }
  g.add(mesh(spokeGB.build(), spMat, 'spokes'));
  g.add(mesh(nipGB.build(), nipMat, 'nipples'));

  // rim locks & valve stem (protrude inward through the rim bed)
  const nLocks = o.rimLocks ?? 1;
  if (nLocks > 0) {
    const lg = new GeoBuilder();
    for (let i = 0; i < nLocks; i++) {
      const a = Math.PI / 2 + (i * TAU) / nLocks + step / 2;
      const m = new THREE.Matrix4().compose(V3(bed * Math.cos(a), bed * Math.sin(a), 0), new THREE.Quaternion().setFromUnitVectors(V3(0, -1, 0), V3(Math.cos(a), Math.sin(a), 0).negate()), V3(1, 1, 1));
      lg.add(cylGeo(0.0035, 0.03, { seg: 10, center: false }), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.028, 0)));
      lg.add(hexGeo(0.012, 0.007, { axis: 'y', center: false }), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.012, 0)));
    }
    g.add(mesh(lg.build(), M.zincBolt, 'rimLocks'));
  }
  if (o.valveStem ?? true) {
    const a = -Math.PI / 2 + step / 2;
    const vg = new GeoBuilder();
    const m = new THREE.Matrix4().compose(V3(bed * Math.cos(a), bed * Math.sin(a), 0), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(-Math.cos(a), -Math.sin(a), 0)), V3(1, 1, 1));
    vg.add(latheGeometry([[0, -0.004], [0.0042, -0.004], [0.0042, 0.0], [0.003, 0.0005], [0.003, 0.02], [0.0036, 0.021], [0.0036, 0.033], [0, 0.034]], { segments: 10 }), m);
    g.add(mesh(vg.build(), M.brass, 'valve'));
  }
  const ud = { radius: t.userData.radius, rimRadius: (rimInch * 0.0254) / 2, tire: t.userData.size, hubLength, flangeZ: zF, discZ: null, sprocketZ: null };
  if (o.disc) {
    const side = o.disc.side === 'right' ? 1 : -1;
    const d = brakeDisc({ boltCircle: Math.max(0.03, (o.hubDia ?? 0.055) * 0.62), ...o.disc });
    d.name = 'disc';
    const z = side * (hubLength / 2 - 0.004);
    d.position.z = z;
    ud.discZ = z;
    g.add(d);
  }
  if (o.sprocket) {
    const side = o.sprocket.side === 'right' ? 1 : -1;
    const s = sprocket({ teeth: 42, ...o.sprocket });
    s.name = 'sprocket';
    const z = side * (hubLength / 2 - 0.002);
    s.position.z = z;
    ud.sprocketZ = z;
    g.add(s);
  }
  g.userData = ud;
  return g;
}

/**
 * Brake disc (axis Z, centred, thickness along Z).
 * @param {{diameter?:number, thickness?:number, pattern?:'holes'|'wave'|'slots'|'solid', carrierBolts?:number, boltCircle?:number,
 *   bore?:number, band?:number, floating?:boolean, material?:THREE.Material, carrierMaterial?:THREE.Material}} [o]
 *   boltCircle: RADIUS of the mounting bolt circle; band: radial width of the friction band.
 * @returns {THREE.Group} children 'rotor' (+ 'carrier', 'bobbins' when floating, 'bolts')
 * @example const d = brakeDisc({ diameter: 0.256, pattern: 'holes', carrierBolts: 6 });
 */
export function brakeDisc(o = {}) {
  const { diameter = 0.24, thickness = 0.0035, pattern = 'holes', carrierBolts = 6, boltCircle = 0.034, bore = 0.05, floating = false, material = M.discSteel, carrierMaterial = M.anodizedBlack, bolts = true } = o;
  const Ro = diameter / 2, band = o.band ?? Math.min(0.034, Ro * 0.27);
  const Ri = Ro - band;
  const g = grp(o.name ?? 'brakeDisc');
  const nOut = sg(Math.round(Ro * 900), 48);
  let outer;
  if (pattern === 'wave') {
    const waves = o.waves ?? Math.round(Ro * 120);
    outer = [];
    const amp = Math.min(0.006, band * 0.18);
    for (let i = 0; i < nOut * 2; i++) { const a = (i / (nOut * 2)) * TAU; const r = Ro - amp * Math.pow(Math.abs(Math.sin((a * waves) / 2)), 0.6); outer.push(V2(r * Math.cos(a), r * Math.sin(a))); }
  } else outer = circlePoints(Ro, nOut);
  const holes = [];
  // drilled / slotted friction band
  if (pattern === 'holes' || pattern === 'wave') {
    const rows = 3, hr = Math.min(0.0034, band * 0.1);
    const nA = Math.round((TAU * (Ri + band / 2)) / 0.021);
    for (let k = 0; k < nA; k++) for (let j = 0; j < rows; j++) {
      const rr = Ri + band * (0.25 + 0.25 * j);
      const a = (k / nA) * TAU + j * 0.055;
      holes.push({ x: rr * Math.cos(a), y: rr * Math.sin(a), r: hr, n: 8 });
    }
  } else if (pattern === 'slots') {
    const nA = Math.round((TAU * Ro) / 0.045);
    for (let k = 0; k < nA; k++) {
      const a = (k / nA) * TAU, r0 = Ri + band * 0.22, r1 = Ri + band * 0.78, da = 0.06;
      holes.push({ slot: [r0 * Math.cos(a), r0 * Math.sin(a), r1 * Math.cos(a + da), r1 * Math.sin(a + da)], r: 0.0016, n: 4 });
    }
  }
  const boltR = 0.0042;
  if (!floating) {
    holes.push({ x: 0, y: 0, r: bore / 2, n: 40 });
    for (let i = 0; i < carrierBolts; i++) { const a = (i / carrierBolts) * TAU; holes.push({ x: boltCircle * Math.cos(a), y: boltCircle * Math.sin(a), r: boltR, n: 10 }); }
    // lightening windows between bolt circle and friction band
    const r0 = boltCircle + 0.011, r1 = Ri - 0.005;
    if (r1 - r0 > 0.01) {
      const n = carrierBolts;
      for (let i = 0; i < n; i++) {
        const a0 = ((i + 0.5) / n) * TAU, span = (TAU / n) * 0.55;
        const pts = [];
        const m = 8;
        for (let k = 0; k <= m; k++) { const a = a0 - span / 2 + (span * k) / m; pts.push(V2(r1 * Math.cos(a), r1 * Math.sin(a))); }
        const span0 = span * 0.55;
        for (let k = m; k >= 0; k--) { const a = a0 - span0 / 2 + (span0 * k) / m; pts.push(V2(r0 * Math.cos(a), r0 * Math.sin(a))); }
        holes.push(filletPolygon(pts, 0.004, 3));
      }
    }
    g.add(mesh(plateGeometry(outer, thickness, { holes, bevel: 0.00035, bevelSegments: 1 }), material, 'rotor'));
  } else {
    // floating: steel ring + aluminium carrier + bobbins
    holes.push(circlePoints(Ri + 0.002, nOut));
    g.add(mesh(plateGeometry(outer, thickness, { holes, bevel: 0.0003, bevelSegments: 1 }), material, 'rotor'));
    const nb = o.bobbins ?? 8;
    const carrierOut = [];
    for (let i = 0; i < nb * 8; i++) { const a = (i / (nb * 8)) * TAU; const lobe = Math.pow(Math.max(0, Math.cos((a * nb) / 2)), 8); carrierOut.push(V2((Ri - 0.004 + lobe * 0.009) * Math.cos(a), (Ri - 0.004 + lobe * 0.009) * Math.sin(a))); }
    const ch = [{ x: 0, y: 0, r: bore / 2, n: 40 }];
    for (let i = 0; i < carrierBolts; i++) { const a = ((i + 0.5) / carrierBolts) * TAU; ch.push({ x: boltCircle * Math.cos(a), y: boltCircle * Math.sin(a), r: boltR, n: 10 }); }
    for (let i = 0; i < carrierBolts; i++) { const a = (i / carrierBolts) * TAU, r = (boltCircle + Ri) / 2; ch.push({ x: r * Math.cos(a), y: r * Math.sin(a), r: Math.min(0.012, (Ri - boltCircle) * 0.3), n: 16 }); }
    g.add(mesh(plateGeometry(carrierOut, thickness * 1.3, { holes: ch, bevel: 0.0006 }), carrierMaterial, 'carrier'));
    const bg = new GeoBuilder();
    const bob = cylGeo(0.0055, thickness + 0.003, { axis: 'z', seg: 12, ch: 0.0008 });
    for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU; bg.add(bob, new THREE.Matrix4().makeTranslation(Ri * Math.cos(a), Ri * Math.sin(a), 0)); }
    g.add(mesh(bg.build(), M.stainless, 'bobbins'));
  }
  if (bolts) {
    const bg = new GeoBuilder();
    const head = hexGeo(0.01, 0.005, { axis: 'z', center: false });
    for (let i = 0; i < carrierBolts; i++) { const a = ((i + (floating ? 0.5 : 0)) / carrierBolts) * TAU; bg.add(head, new THREE.Matrix4().makeTranslation(boltCircle * Math.cos(a), boltCircle * Math.sin(a), thickness / 2 * (floating ? 1.3 : 1))); }
    g.add(mesh(bg.build(), M.zincBolt, 'bolts'));
  }
  g.userData = { radius: Ro, innerRadius: Ri, effectiveRadius: Ri + band / 2, thickness };
  return g;
}

/**
 * Brake caliper. Local frame: origin at the pad centre on the disc mid-plane; X = disc tangent
 * (direction of travel of the disc surface is irrelevant), Y = radially OUTWARD, Z = disc axis.
 * Pistons on the +Z side (use mirrorZ for the other side). Place with placeOnCircle(caliper, discEffectiveRadius, angle).
 * @param {{pistons?:number, type?:'floating'|'fixed', pistonDia?:number, discThickness?:number, padHeight?:number, padLength?:number,
 *   material?:THREE.Material, bracketMaterial?:THREE.Material, banjo?:boolean}} [o]
 * @returns {THREE.Group} children body, pistonBosses, pads, bracket, banjo, bleeder
 * @example const cal = caliper({ pistons: 2, type: 'floating' }); placeOnCircle(cal, disc.userData.effectiveRadius, 200*Math.PI/180);
 */
export function caliper(o = {}) {
  const { pistons = 2, type = 'floating', pistonDia = pistons > 1 ? 0.027 : 0.034, discThickness = 0.004, padHeight = 0.036, padLength = pistons > 1 ? 0.058 : 0.045, material = M.castAlu, bracketMaterial = M.castAlu, banjo = true } = o;
  const g = grp(o.name ?? 'caliper');
  const gap = discThickness / 2 + 0.0055;
  const bodyD = pistonDia * 0.55 + 0.012;
  const L = padLength + 0.022, Hh = padHeight + 0.016;
  const inner = roundedBox(L, Hh, bodyD, 0.006, { material, name: 'body' });
  inner.position.set(0, 0.003, gap + bodyD / 2);
  g.add(inner);
  const pitch = pistons > 1 ? padLength * 0.48 : 0;
  const bg = new GeoBuilder();
  for (let i = 0; i < pistons; i++) {
    const x = pistons > 1 ? -pitch / 2 + (pitch * i) / (pistons - 1) : 0;
    bg.add(latheGeometry([[0, 0], [pistonDia / 2 + 0.0045, 0], [pistonDia / 2 + 0.0045, bodyD * 0.55], [pistonDia / 2 + 0.002, bodyD * 0.55 + 0.004], [0, bodyD * 0.55 + 0.005]], { segments: 28, axis: 'z' }), new THREE.Matrix4().makeTranslation(x, 0, gap + bodyD * 0.55));
  }
  g.add(mesh(bg.build(), material, 'pistonBosses'));
  // outer half + bridge over the disc edge
  const outerD = type === 'fixed' ? bodyD : bodyD * 0.35;
  const outer = roundedBox(L * (type === 'fixed' ? 1 : 0.86), Hh * (type === 'fixed' ? 1 : 0.85), outerD, 0.004, { material, name: 'outerBody' });
  outer.position.set(0, 0.004, -gap - outerD / 2);
  g.add(outer);
  const zLo = -gap - outerD, zHi = gap + bodyD;
  const bridge = roundedBox(L * 0.82, 0.014, zHi - zLo, 0.004, { material, name: 'bridge' });
  bridge.position.set(0, padHeight / 2 + 0.009, (zLo + zHi) / 2);
  g.add(bridge);
  // pads (backing plates + friction material)
  const pg = new GeoBuilder();
  const padOutline = roundedRectPoints(padLength, padHeight, 0.008, 3);
  const back = plateGeometry(padOutline, 0.003, { bevel: 0.0003 });
  const fric = plateGeometry(roundedRectPoints(padLength * 0.94, padHeight * 0.9, 0.007, 3), 0.004, { bevel: 0.0003 });
  for (const s of [1, -1]) { pg.add(back, new THREE.Matrix4().makeTranslation(0, 0, s * (discThickness / 2 + 0.0055))); }
  g.add(mesh(pg.build(), M.darkSteel, 'padPlates'));
  const fg = new GeoBuilder();
  for (const s of [1, -1]) fg.add(fric, new THREE.Matrix4().makeTranslation(0, 0, s * (discThickness / 2 + 0.002)));
  g.add(mesh(fg.build(), M.frictionPlate, 'pads'));
  if (type === 'floating') {
    // carrier bracket behind the inner half with two slide pins + mounting ears
    const ear = roundedHull([[-L / 2 - 0.006, -0.012, 0.009], [L / 2 + 0.006, -0.012, 0.009], [-L / 2 - 0.004, -Hh / 2 - 0.02, 0.011], [L / 2 + 0.004, -Hh / 2 - 0.02, 0.011]]);
    const br = mesh(plateGeometry(ear, 0.008, { holes: [{ x: -L / 2 - 0.004, y: -Hh / 2 - 0.02, r: 0.005 }, { x: L / 2 + 0.004, y: -Hh / 2 - 0.02, r: 0.005 }], bevel: 0.001 }), bracketMaterial, 'bracket');
    br.position.z = gap + bodyD + 0.006;
    g.add(br);
    const sp = new GeoBuilder();
    for (const x of [-L / 2 - 0.006, L / 2 + 0.006]) sp.add(cylGeo(0.005, gap * 2 + bodyD + 0.02, { axis: 'z', seg: 14, ch: 0.001 }), new THREE.Matrix4().makeTranslation(x, -0.012, (gap + bodyD) / 2 - 0.002));
    g.add(mesh(sp.build(), M.rubber, 'slideBoots'));
  }
  if (banjo) {
    const b = grp('banjo');
    const ring = mesh(cylGeo(0.0085, 0.009, { axis: 'z', seg: 16, ch: 0.0012 }), M.chrome, 'banjoFitting');
    const bolt = mesh(hexGeo(0.012, 0.007, { axis: 'z', center: false }), M.zincBolt, 'banjoBolt');
    bolt.position.z = 0.0045;
    b.add(ring, bolt);
    b.position.set(-L * 0.3, Hh / 2 + 0.004, gap + bodyD + 0.004);
    g.add(b);
    const bl = mesh(latheGeometry([[0, 0], [0.004, 0], [0.004, 0.006], [0.0028, 0.007], [0.0028, 0.012], [0.0016, 0.016], [0, 0.016]], { segments: 10 }), M.zincBolt, 'bleeder');
    bl.position.set(L * 0.35, Hh / 2, gap + bodyD * 0.6);
    g.add(bl);
  }
  g.userData = { pistonSide: 1 };
  return g;
}

/**
 * Drum-brake hub (axis Z): drum shell with cooling ribs + spoke flanges + brake panel with cam lever.
 * Panel on `side` ('right' default = +Z).
 * @returns {THREE.Group} children drum, panel, camLever
 * @example const h = drumHub({ dia: 0.13, side: 'right' });
 */
export function drumHub(o = {}) {
  const { dia = 0.13, width = 0.03, length = 0.17, flangeDia = dia + 0.035, flangeSpacing = 0.08, flangeOffset = 0, side = 'right', material = M.castAlu, panelMaterial = M.castAlu } = o;
  const g = grp(o.name ?? 'drumHub');
  const s = side === 'right' ? 1 : -1;
  const R = dia / 2 + 0.006, L = length / 2, rf = flangeDia / 2, f0 = -flangeSpacing / 2 + flangeOffset, f1 = flangeSpacing / 2 + flangeOffset;
  // build for panel on +Z then mirror if needed
  const prof = [[0.009, -L], [0.022, -L], [0.024, -L + 0.004], [0.024, f0 - 0.012], [0.035, f0 - 0.004], [rf - 0.003, f0 - 0.003], [rf, f0], [rf - 0.003, f0 + 0.003], [R, f0 + 0.006], [R, f1 - 0.004], [rf - 0.003, f1 - 0.003], [rf, f1], [rf - 0.003, f1 + 0.003], [R, f1 + 0.003], [R + 0.002, L - 0.03], [R - 0.002, L - 0.026], [dia / 2, L - 0.026], [dia / 2, L - 0.03 - width], [0.03, L - 0.03 - width], [0.012, L - 0.035 - width], [0.009, -L]];
  const dg = latheGeometry(prof, { segments: sg(48, 16), axis: 'z', closed: true, creaseAngle: 40 });
  // cooling ribs
  const gb = new GeoBuilder().add(dg);
  const nr = 16;
  const rib = roundedBox(0.004, 0.008, (f1 - f0) * 0.8, 0.001).geometry;
  for (let i = 0; i < nr; i++) { const a = (i / nr) * TAU; gb.add(rib, new THREE.Matrix4().compose(V3((R + 0.003) * Math.cos(a), (R + 0.003) * Math.sin(a), (f0 + f1) / 2), new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), a - Math.PI / 2), V3(1, 1, 1))); }
  const drumGeo = gb.build();
  if (s < 0) mirrorGeometryZ(drumGeo);
  g.add(mesh(drumGeo, material, 'drum'));
  const panelProf = [[0.0, L - 0.026 - 0.004], [R + 0.004, L - 0.03], [R + 0.004, L - 0.022], [R - 0.004, L - 0.016], [0.035, L - 0.008], [0.025, L], [0, L]];
  const pgeo = latheGeometry(panelProf, { segments: sg(48, 16), axis: 'z', creaseAngle: 40 });
  if (s < 0) mirrorGeometryZ(pgeo);
  g.add(mesh(pgeo, panelMaterial, 'panel'));
  // cam lever arm
  const arm = plateGeometry(roundedHull([[0, 0, 0.009], [0, -0.07, 0.006]]), 0.006, { holes: [{ x: 0, y: -0.062, r: 0.0035 }], bevel: 0.001 });
  const lever = mesh(arm, M.steel, 'camLever');
  lever.position.set(R * 0.55, R * 0.55, s * (L - 0.004));
  lever.rotation.z = -0.6;
  g.add(lever);
  // torque arm lug
  const lug = mesh(plateGeometry(roundedHull([[0, 0, 0.012], [-0.04, -0.035, 0.008]]), 0.008, { holes: [{ x: -0.04, y: -0.035, r: 0.004 }], bevel: 0.001 }), panelMaterial, 'torqueLug');
  lug.position.set(-R * 0.6, -R * 0.4, s * (L - 0.012));
  g.add(lug);
  g.userData = { drumRadius: dia / 2, flangeZ: [f0 * s, f1 * s] };
  return g;
}

// ═════════════════════════════════════════════════════════════════════════════
// §5  DRIVETRAIN — sprockets, chain, gears, clutch  (rotation axis = local Z)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * ISO 606 roller-chain sprocket tooth outline (seating curve + flanks), centred at origin.
 * @returns {{outline:THREE.Vector2[], pitchRadius:number, tipRadius:number, rootRadius:number}}
 */
export function sprocketOutline(teeth = 14, pitch = 0.015875, roller = 0.01016, flankPts = 5) {
  const z = teeth, p = pitch, d1 = roller;
  const Rp = p / (2 * Math.sin(Math.PI / z));
  const d1mm = d1 * 1000;
  const ri = (0.505 * d1mm + 0.069 * Math.cbrt(d1mm)) / 1000;
  const daMax = 2 * Rp + 1.25 * p - d1, daMin = 2 * Rp + p * (1 - 1.6 / z) - d1;
  const Ra = (daMax + daMin) / 4;
  const ah = ((140 - 90 / z) / 2) * DEG;
  const half = [];
  // seating arc around gap centre (local θk = 0): β from 180° (bottom) to 180-α/2 (start of flank, +y side)
  const na = sg(5, 3);
  for (let i = 0; i <= na; i++) { const b = Math.PI - (ah * i) / na; half.push(V2(Rp + ri * Math.cos(b), ri * Math.sin(b))); }
  const E1 = half[half.length - 1];
  const tan = V2(Math.sin(ah), Math.cos(ah));
  const tipHalf = (Math.PI / z) * 0.2;
  const ta = Math.PI / z - tipHalf;
  const T1 = V2(Ra * Math.cos(ta), Ra * Math.sin(ta));
  const ctrl = E1.clone().addScaledVector(tan, E1.distanceTo(T1) * 0.55);
  for (let i = 1; i <= flankPts; i++) {
    const t = i / flankPts, u = 1 - t;
    half.push(V2(u * u * E1.x + 2 * u * t * ctrl.x + t * t * T1.x, u * u * E1.y + 2 * u * t * ctrl.y + t * t * T1.y));
  }
  half.push(V2(Ra * Math.cos(Math.PI / z), Ra * Math.sin(Math.PI / z)));
  // mirror about tooth centre line (angle π/z): second half descending into next gap
  const c = Math.cos((2 * Math.PI) / z), s = Math.sin((2 * Math.PI) / z);
  const mirrorPt = (q) => V2(q.x * c + q.y * s, q.x * s - q.y * c); // reflection across line at angle π/z
  const tooth = half.slice(0, -1).concat([half[half.length - 1]]).concat(half.slice(0, -1).reverse().map(mirrorPt).slice(0, -1));
  // tooth goes from gap k (bottom) to just before gap k+1 bottom
  const outline = [];
  for (let k = 0; k < z; k++) {
    const a = (k / z) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    for (const q of tooth) outline.push(V2(q.x * ca - q.y * sa, q.x * sa + q.y * ca));
  }
  return { outline, pitchRadius: Rp, tipRadius: Ra, rootRadius: Rp - ri };
}

/**
 * Chain sprocket with real ISO tooth form (axis Z, centred, thickness along Z).
 * Front (≤ 20T): spline bore + retainer bolt holes. Rear: bolt circle, centre bore, lightening windows.
 * @param {{teeth?:number, pitch?:number, roller?:number, thickness?:number, bore?:number, boltCircle?:number, bolts?:number,
 *   lightening?:boolean, spline?:boolean, material?:THREE.Material}} [o]  pitch 0.015875 = 520/525/530 chain
 * @returns {THREE.Mesh} userData: { pitchRadius, tipRadius, teeth, pitch }
 * @example const rear = sprocket({ teeth: 42, material: M.aluminum }); const front = sprocket({ teeth: 15 });
 */
export function sprocket(o = {}) {
  const { teeth = 14, pitch = 0.015875, roller = 0.01016, material = teeth > 24 ? M.aluminum : M.darkSteel } = o;
  const { outline, pitchRadius, tipRadius, rootRadius } = sprocketOutline(teeth, pitch, roller);
  const front = teeth <= 24;
  const thickness = o.thickness ?? (front ? 0.0075 : 0.0062);
  const holes = [];
  if (front) {
    const bore = (o.bore ?? 0.025) / 2;
    if (o.spline !== false) {
      // involute-ish spline bore: ns trapezoidal grooves, flanks nearly radial
      const ns = o.splines ?? 16, d = 0.0018, pts = [], st = TAU / ns;
      const ang = [[0, bore], [0.42, bore], [0.5, bore + d], [0.92, bore + d]];
      for (let i = 0; i < ns; i++) for (const [f, r] of ang) { const a = (i + f) * st; pts.push(V2(r * Math.cos(a), r * Math.sin(a))); }
      holes.push(pts);
    } else holes.push({ x: 0, y: 0, r: bore, n: 32 });
    const nb = o.bolts ?? 2;
    for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU + Math.PI / 2; const r = bore + (rootRadius - bore) * 0.55; if (rootRadius - bore > 0.014) holes.push({ x: r * Math.cos(a), y: r * Math.sin(a), r: 0.0032, n: 10 }); }
  } else {
    const bore = (o.bore ?? 0.1) / 2;
    const bc = o.boltCircle ?? bore + 0.008;
    const nb = o.bolts ?? 6;
    holes.push({ x: 0, y: 0, r: bore, n: 48 });
    for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU; holes.push({ x: bc * Math.cos(a), y: bc * Math.sin(a), r: 0.0045, n: 10 }); }
    if (o.lightening !== false) {
      const r0 = bc + 0.012, r1 = rootRadius - 0.012;
      if (r1 - r0 > 0.012) {
        for (let i = 0; i < nb; i++) {
          const a0 = ((i + 0.5) / nb) * TAU, sp1 = (TAU / nb) * 0.62, sp0 = (TAU / nb) * 0.42, pts = [];
          for (let k = 0; k <= 6; k++) { const a = a0 - sp1 / 2 + (sp1 * k) / 6; pts.push(V2(r1 * Math.cos(a), r1 * Math.sin(a))); }
          for (let k = 6; k >= 0; k--) { const a = a0 - sp0 / 2 + (sp0 * k) / 6; pts.push(V2(r0 * Math.cos(a), r0 * Math.sin(a))); }
          holes.push(filletPolygon(pts, 0.006, 3));
        }
      }
    }
  }
  const geo = plateGeometry(outline, thickness, { holes, bevel: front ? 0.0005 : Math.min(0.0009, thickness * 0.15), bevelSegments: 1, creaseAngle: 30 });
  const m = mesh(geo, material, o.name ?? 'sprocket');
  m.userData = { pitchRadius, tipRadius, rootRadius, teeth, pitch };
  return m;
}

/**
 * Roller chain wrapped around two sprockets, as two InstancedMeshes (inner/roller links + outer/pin links).
 * Works in its own local XY plane (bike side view), chain centre plane at local z = `side`.
 * Path: top run rear→front, around the front sprocket, bottom run front→rear (direction of travel when riding forward).
 * @param {{pitch?:number, frontCenter?:number[], frontTeeth?:number, rearCenter?:number[], rearTeeth?:number, side?:number,
 *   roller?:number, innerWidth?:number, material?:THREE.Material, outerMaterial?:THREE.Material}} [o]
 *   centres are [x, y] in the chain group's space (usually bike space; z = side, e.g. -0.09 on the left).
 * @returns {THREE.Group} with .update(offset, {frontCenter, rearCenter}?) — offset in metres along the path.
 *   For a rear wheel at angle a (forward roll negative): offset = -a * rearPitchRadius.
 *   userData: { links, length, frontPitchRadius, rearPitchRadius }, .pointAt(s) → Vector3
 * @example const ch = chain({ frontCenter:[0.55,0.36], frontTeeth:15, rearCenter:[0,0.33], rearTeeth:42, side:-0.085 }); ch.update(0.01);
 */
export function chain(o = {}) {
  const { pitch = 0.015875, frontTeeth = 15, rearTeeth = 42, side = -0.085, roller = 0.01016, innerWidth = 0.00635, material = M.chain, outerMaterial = M.steel } = o;
  let F = toV2(o.frontCenter ?? [0.55, 0.36]), R = toV2(o.rearCenter ?? [0, 0.33]);
  const rf = pitch / (2 * Math.sin(Math.PI / frontTeeth)), rr = pitch / (2 * Math.sin(Math.PI / rearTeeth));
  const g = grp(o.name ?? 'chain');
  g.position.z = side;
  // link geometries (pins at x = 0 and x = pitch)
  const pt = 0.0018;
  const fig8 = (hr, hw) => {
    const n = sg(6, 4), left = [], bot = [], right = [], top = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + (i / n) * Math.PI; left.push(V2(hr * Math.cos(a), hr * Math.sin(a))); }
    for (let i = 1; i < n; i++) { const x = (i / n) * pitch; const y = hw + (hr - hw) * Math.pow(Math.cos((Math.PI * x) / pitch), 2); bot.push(V2(x, -y)); top.push(V2(x, y)); }
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI; right.push(V2(pitch + hr * Math.cos(a), hr * Math.sin(a))); }
    return left.concat(bot, right, top.reverse());
  };
  const innerPlate = plateGeometry(fig8(0.0074, 0.0058), pt, { bevel: 0, creaseAngle: 40 });
  const outerPlate = plateGeometry(fig8(0.0069, 0.0056), pt, { bevel: 0, creaseAngle: 40 });
  const zi = innerWidth / 2 + pt / 2, zo = innerWidth / 2 + pt * 1.5 + 0.0004;
  const ig = new GeoBuilder();
  ig.add(innerPlate, new THREE.Matrix4().makeTranslation(0, 0, zi)).add(innerPlate, new THREE.Matrix4().makeTranslation(0, 0, -zi));
  const rollerGeo = cylGeo(roller / 2, innerWidth, { axis: 'z', seg: sg(10, 6) });
  ig.add(rollerGeo).add(rollerGeo, new THREE.Matrix4().makeTranslation(pitch, 0, 0));
  const og = new GeoBuilder();
  og.add(outerPlate, new THREE.Matrix4().makeTranslation(0, 0, zo)).add(outerPlate, new THREE.Matrix4().makeTranslation(0, 0, -zo));
  const pinGeo = cylGeo(0.0026, 2 * zo + pt + 0.0016, { axis: 'z', seg: sg(8, 5), ch: DETAIL < 1 ? 0 : 0.0005 });
  og.add(pinGeo).add(pinGeo, new THREE.Matrix4().makeTranslation(pitch, 0, 0));
  const innerGeo = ig.build(), outerGeo = og.build();

  let L = 0, segs = null;
  const computePath = () => {
    const D = F.distanceTo(R);
    const gam = Math.atan2(F.y - R.y, F.x - R.x);
    const del = Math.asin(clamp((rr - rf) / D, -1, 1));
    const aTop = gam + Math.PI / 2 - del, aBot = gam - Math.PI / 2 + del;
    const dir = (a) => V2(Math.cos(a), Math.sin(a));
    const A = R.clone().addScaledVector(dir(aTop), rr), B = F.clone().addScaledVector(dir(aTop), rf);
    const C = F.clone().addScaledVector(dir(aBot), rf), Dp = R.clone().addScaledVector(dir(aBot), rr);
    const frontSweep = aTop - aBot; // clockwise around the front
    const rearSweep = TAU - frontSweep;
    segs = [
      { type: 'line', a: A, b: B, len: A.distanceTo(B) },
      { type: 'arc', c: F, r: rf, a0: aTop, sweep: -frontSweep, len: rf * frontSweep },
      { type: 'line', a: C, b: Dp, len: C.distanceTo(Dp) },
      { type: 'arc', c: R, r: rr, a0: aBot, sweep: -rearSweep, len: rr * rearSweep },
    ];
    L = segs.reduce((s, q) => s + q.len, 0);
  };
  const pointAt = (s) => {
    s = ((s % L) + L) % L;
    for (const q of segs) {
      if (s <= q.len) {
        if (q.type === 'line') return q.a.clone().lerp(q.b, s / q.len);
        const a = q.a0 + q.sweep * (s / q.len);
        return V2(q.c.x + q.r * Math.cos(a), q.c.y + q.r * Math.sin(a));
      }
      s -= q.len;
    }
    return segs[0].a.clone();
  };
  computePath();
  let N = Math.round(L / pitch);
  N += N % 2;
  const nHalf = N / 2;
  const inner = new THREE.InstancedMesh(innerGeo, material, nHalf);
  const outer = new THREE.InstancedMesh(outerGeo, outerMaterial, nHalf);
  inner.name = 'innerLinks'; outer.name = 'outerLinks';
  for (const im of [inner, outer]) { im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; }
  g.add(inner, outer);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V3(1, 1, 1), zAx = V3(0, 0, 1);
  g.update = (offset = 0, geo = null) => {
    if (geo) {
      if (geo.frontCenter) F = toV2(geo.frontCenter);
      if (geo.rearCenter) R = toV2(geo.rearCenter);
      computePath();
    }
    const stepL = L / N;
    let prev = pointAt(offset);
    for (let i = 0; i < N; i++) {
      const next = pointAt(offset + (i + 1) * stepL);
      const ang = Math.atan2(next.y - prev.y, next.x - prev.x);
      q.setFromAxisAngle(zAx, ang);
      sc.set(prev.distanceTo(next) / pitch, 1, 1);
      m4.compose(V3(prev.x, prev.y, 0), q, sc);
      (i % 2 === 0 ? inner : outer).setMatrixAt(i >> 1, m4);
      prev = next;
    }
    inner.instanceMatrix.needsUpdate = true; outer.instanceMatrix.needsUpdate = true;
    inner.computeBoundingSphere(); outer.computeBoundingSphere();
    g.userData.length = L;
    return g;
  };
  g.pointAt = (s) => { const p = pointAt(s); return V3(p.x, p.y, 0); };
  g.userData = { links: N, length: L, frontPitchRadius: rf, rearPitchRadius: rr };
  g.update(0);
  return g;
}

/**
 * Involute spur gear outline. @returns {{outline:THREE.Vector2[], pitchRadius:number, tipRadius:number, rootRadius:number}}
 */
export function gearOutline(teeth = 24, module = 0.002, { pressureAngle = 20, flankPts = 5, addendum = 1, dedendum = 1.25 } = {}) {
  const z = teeth, m = module, pa = pressureAngle * DEG;
  const r = (m * z) / 2, rb = r * Math.cos(pa), ra = r + addendum * m, rf = Math.max(r - dedendum * m, m);
  const inv = (a) => Math.tan(a) - a;
  const halfT = Math.PI / (2 * z) + inv(pa);
  const psi = (rr) => halfT - inv(Math.acos(clamp(rb / rr, -1, 1)));
  const r0 = Math.max(rf, rb);
  const tipA = Math.max(psi(ra), 0.02 / z);
  const out = [];
  for (let k = 0; k < z; k++) {
    const c = (k / z) * TAU;
    const pol = (rr, a) => out.push(V2(rr * Math.cos(a), rr * Math.sin(a)));
    pol(rf, c - Math.PI / z * 0.999);
    pol(rf, c - psi(r0) - 0.15 / z);
    if (rb > rf) pol(rb, c - psi(rb));
    for (let i = rb > rf ? 1 : 0; i <= flankPts; i++) {
      const rr = r0 + ((ra - r0) * i) / flankPts;
      pol(rr, c - Math.max(psi(rr), tipA * (i === flankPts ? 1 : 0)));
    }
    pol(ra, c);
    for (let i = flankPts; i >= (rb > rf ? 1 : 0); i--) {
      const rr = r0 + ((ra - r0) * i) / flankPts;
      pol(rr, c + Math.max(psi(rr), tipA * (i === flankPts ? 1 : 0)));
    }
    if (rb > rf) pol(rb, c + psi(rb));
    pol(rf, c + psi(r0) + 0.15 / z);
  }
  return { outline: out, pitchRadius: r, tipRadius: ra, rootRadius: rf };
}

/**
 * Involute spur / helical gear (axis Z, centred, face width along Z).
 * @param {{teeth?:number, module?:number, width?:number, bore?:number, helix?:number, hub?:{dia:number,length:number},
 *   dogs?:number, holes?:number, material?:THREE.Material}} [o]
 *   helix: helix angle in degrees (primary gears ~ 0, cam-drive gears often helical); dogs: engagement dogs on +Z face.
 * @returns {THREE.Mesh} userData: { pitchRadius, tipRadius }
 * @example const g = gear({ teeth: 31, module: 0.0025, width: 0.014, bore: 0.025, dogs: 4 });
 */
export function gear(o = {}) {
  const { teeth = 24, module = 0.002, width = 0.012, bore = 0.02, helix = 0, material = M.steel, dogs = 0, holes: nHoles = 0 } = o;
  const { outline, pitchRadius, tipRadius, rootRadius } = gearOutline(teeth, module, { flankPts: sg(5, 3) });
  const holes = [];
  if (bore > 0) {
    if (o.spline) { const ns = o.spline, pts = []; const br = bore / 2; for (let i = 0; i < ns * 4; i++) { const a = (i / (ns * 4)) * TAU; const t = (i % 4) < 2; pts.push(V2((t ? br : br + 0.0012) * Math.cos(a), (t ? br : br + 0.0012) * Math.sin(a))); } holes.push(pts); }
    else holes.push({ x: 0, y: 0, r: bore / 2, n: 32 });
  }
  if (nHoles > 0) {
    const r0 = bore / 2 + 0.006, r1 = rootRadius - 0.005;
    const hr = (r1 - r0) / 2 * 0.8;
    if (hr > 0.003) for (let i = 0; i < nHoles; i++) { const a = (i / nHoles) * TAU; holes.push({ x: (r0 + r1) / 2 * Math.cos(a), y: (r0 + r1) / 2 * Math.sin(a), r: hr, n: 16 }); }
  }
  let geo = plateGeometry(outline, width, { holes, bevel: DETAIL < 1 ? 0 : Math.min(module * 0.3, width * 0.1), bevelSegments: 1, creaseAngle: 30 });
  if (helix) {
    const twist = (width * Math.tan(helix * DEG)) / pitchRadius;
    const p = geo.attributes.position, n = geo.attributes.normal;
    const v = V3(), nn = V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i);
      const a = twist * (v.z / width);
      const c = Math.cos(a), s = Math.sin(a);
      p.setXY(i, v.x * c - v.y * s, v.x * s + v.y * c);
      n.setXY(i, nn.x * c - nn.y * s, nn.x * s + nn.y * c);
    }
  }
  const parts = [geo];
  if (o.hub) {
    const hd = o.hub.dia ?? bore + 0.012, hl = o.hub.length ?? width * 1.6;
    parts.push(cylGeo(hd / 2, hl, { rIn: bore / 2, axis: 'z', seg: 32, ch: 0.0008 }));
  }
  if (dogs > 0) {
    const r0 = bore / 2 + 0.004, r1 = Math.min(rootRadius - 0.003, r0 + 0.012);
    for (let i = 0; i < dogs; i++) {
      const a = (i / dogs) * TAU;
      const d = latheGeometry(tubeRingProfile(r0, r1, 0, 0.005, 0.0005), { segments: 8, phiStart: a, phiLength: (TAU / dogs) * 0.35, closed: true, capEnds: true, axis: 'z' });
      d.translate(0, 0, width / 2 - 0.0005);
      parts.push(d);
    }
  }
  const m = mesh(joinGear(parts), material, o.name ?? 'gear');
  m.userData = { pitchRadius, tipRadius, teeth, module };
  return m;
}

// The large, non-indexed gear plate and the optional indexed hub/dogs
// already share a coordinate system and Float32 layout. Keep the plate's
// buffers when possible and avoid expanding every corner into JS arrays.
function joinGear(parts) {
  const g = new THREE.BufferGeometry();
  const vertices = parts.reduce((n, p) => n + p.attributes.position.count, 0);
  const count = parts.reduce((n, p) => n + (p.index ?? p.attributes.position).count, 0);
  for (const name of ['position', 'normal', 'uv']) {
    const attr = parts[0].attributes[name];
    if (parts.length === 1) {
      g.setAttribute(name, attr);
      continue;
    }
    const data = new Float32Array(vertices * attr.itemSize);
    let offset = 0;
    for (const part of parts) {
      const src = part.attributes[name].array;
      data.set(src, offset);
      offset += src.length;
    }
    g.setAttribute(name, new THREE.BufferAttribute(data, attr.itemSize));
  }
  const indices = vertices > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let base = 0, offset = 0;
  for (const part of parts) {
    const index = part.index?.array;
    const n = part.attributes.position.count;
    if (index) {
      for (let i = 0; i < index.length; i++) indices[offset++] = base + index[i];
    } else {
      for (let i = 0; i < n; i++) indices[offset++] = base + i;
    }
    base += n;
  }
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/**
 * Gearbox shaft with gears (axis Z). gears: [{ z, teeth, module, width, dogs, helix }] (z = position along shaft).
 * @returns {THREE.Group} children shaft, gear0..N, bearings
 * @example const main = gearShaft({ length: 0.2, dia: 0.022, gears: [{z:-0.05,teeth:14},{z:0,teeth:18},{z:0.04,teeth:22,dogs:4}] });
 */
export function gearShaft(o = {}) {
  const { length = 0.2, dia = 0.022, gears = [{ z: -0.04, teeth: 14 }, { z: 0, teeth: 20 }, { z: 0.04, teeth: 26 }], module = 0.0022, material = M.steel, bearings = true } = o;
  const g = grp(o.name ?? 'gearShaft');
  const r = dia / 2, L = length / 2;
  const prof = [[0, -L], [r * 0.75, -L], [r * 0.85, -L + 0.002], [r * 0.85, -L + 0.018], [r, -L + 0.02], [r, L - 0.03], [r * 0.85, L - 0.028], [r * 0.85, L - 0.003], [r * 0.7, L], [0, L]];
  g.add(mesh(latheGeometry(prof, { segments: 24, axis: 'z' }), material, 'shaft'));
  gears.forEach((gd, i) => {
    const ge = gear({ module, width: 0.012, bore: dia, material, ...gd });
    ge.name = `gear${i}`;
    ge.position.z = gd.z ?? 0;
    g.add(ge);
  });
  if (bearings) {
    const bg = new GeoBuilder();
    const bring = cylGeo(r * 0.85 + 0.012, 0.014, { rIn: r * 0.85, axis: 'z', seg: 28, ch: 0.001 });
    bg.add(bring, new THREE.Matrix4().makeTranslation(0, 0, -L + 0.01)).add(bring, new THREE.Matrix4().makeTranslation(0, 0, L - 0.012));
    g.add(mesh(bg.build(), M.stainless, 'bearings'));
  }
  return g;
}

/**
 * Clutch plate stack (axis Z, stacks from z = 0 toward +Z). Friction plates have outer tabs, steel plates inner teeth.
 * @param {{plates?:number, od?:number, id?:number, frictionThickness?:number, steelThickness?:number, tabs?:number}} [o]
 *   plates = number of FRICTION plates (steels = plates-1). Includes pressure plate + springs on top.
 * @returns {THREE.Group} children friction, steels, pressurePlate, springs; userData.stackHeight
 * @example const pack = clutchPack({ plates: 8, od: 0.13, id: 0.095 });
 */
export function clutchPack(o = {}) {
  const { plates = 8, od = 0.13, id = 0.095, frictionThickness = 0.003, steelThickness = 0.0016, tabs = 8, springs = 5 } = o;
  const g = grp(o.name ?? 'clutchPack');
  const Ro = od / 2, Ri = id / 2;
  // friction plate outline: annulus with outer tabs
  const fo = [];
  const n = tabs * 16;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const ph = ((a * tabs) / TAU) % 1; const tab = ph > 0.38 && ph < 0.62; const r = tab ? Ro + 0.007 : Ro; fo.push(V2(r * Math.cos(a), r * Math.sin(a))); }
  const fCore = plateGeometry(fo, frictionThickness * 0.45, { holes: [circlePoints(Ri + 0.006, sg(48, 16))], bevel: 0 });
  const fPad = plateGeometry(circlePoints(Ro - 0.001, sg(48, 16)), frictionThickness, { holes: [circlePoints(Ri + 0.009, sg(48, 16))], bevel: 0.0003, bevelSegments: 1 });
  // steel: annulus with inner teeth
  const si = [];
  const ni = 24 * 4;
  for (let i = 0; i < ni; i++) { const a = (i / ni) * TAU; const t = (i % 4) < 2; const r = t ? Ri - 0.004 : Ri; si.push(V2(r * Math.cos(a), r * Math.sin(a))); }
  const sGeo = plateGeometry(circlePoints(Ro - 0.002, sg(48, 16)), steelThickness, { holes: [si], bevel: 0 });
  const fc = new GeoBuilder(), fp = new GeoBuilder(), st = new GeoBuilder();
  let z = 0;
  for (let i = 0; i < plates; i++) {
    z += frictionThickness / 2;
    fc.add(fCore, new THREE.Matrix4().makeTranslation(0, 0, z));
    fp.add(fPad, new THREE.Matrix4().makeTranslation(0, 0, z));
    z += frictionThickness / 2;
    if (i < plates - 1) { z += steelThickness / 2 + 0.0002; st.add(sGeo, new THREE.Matrix4().makeTranslation(0, 0, z)); z += steelThickness / 2 + 0.0002; }
  }
  g.add(mesh(fc.build(), M.castAlu, 'frictionCores'), mesh(fp.build(), M.frictionPlate, 'friction'), mesh(st.build(), M.steel, 'steels'));
  // pressure plate
  const pp = lathe([[Ri - 0.01, 0], [Ro - 0.002, 0], [Ro - 0.002, 0.004], [Ro - 0.01, 0.006], [Ri + 0.006, 0.01], [0.018, 0.012], [0.012, 0.012], [0.012, 0.004], [Ri - 0.01, 0]], { segments: 64, axis: 'z', material: M.castAlu, closed: true, name: 'pressurePlate' });
  pp.position.z = z + 0.0005;
  g.add(pp);
  const sp = new GeoBuilder();
  const coil = springGeometry({ coils: 5, radius: 0.0075, wire: 0.0018, length: 0.03, segPerCoil: 12, radial: 6 });
  coil.rotateX(Math.PI / 2);
  const bolt = hexGeo(0.01, 0.005, { axis: 'z', center: false });
  const rs = (Ri + 0.006 + 0.012) / 2 + 0.004;
  const bg = new GeoBuilder();
  for (let i = 0; i < springs; i++) { const a = (i / springs) * TAU; const x = rs * Math.cos(a), y = rs * Math.sin(a); sp.add(coil, new THREE.Matrix4().makeTranslation(x, y, z + 0.006)); bg.add(bolt, new THREE.Matrix4().makeTranslation(x, y, z + 0.035)); }
  g.add(mesh(sp.build(), M.steel, 'springs'), mesh(bg.build(), M.zincBolt, 'springBolts'));
  g.userData = { stackHeight: z };
  return g;
}

/**
 * Clutch basket / outer (axis Z): back plate with primary driven gear + slotted fingers rising toward +Z.
 * @param {{od?:number, depth?:number, slots?:number, gearTeeth?:number, module?:number, material?:THREE.Material}} [o]
 * @returns {THREE.Group} children basket, primaryGear, dampers
 * @example const bask = clutchBasket({ od: 0.15, depth: 0.05, slots: 8, gearTeeth: 68 });
 */
export function clutchBasket(o = {}) {
  const { od = 0.15, depth = 0.05, slots = 8, gearTeeth = 68, module = 0.0025, material = M.castAlu, wall = 0.005 } = o;
  const g = grp(o.name ?? 'clutchBasket');
  const Ro = od / 2, Ri = Ro - wall;
  const gb = new GeoBuilder();
  gb.add(latheGeometry([[0.02, 0], [Ro, 0], [Ro, 0.006], [0.03, 0.006], [0.02, 0.004], [0.02, 0]], { segments: 64, axis: 'z', closed: true }));
  const slotA = (0.009 / Ro);
  for (let i = 0; i < slots; i++) {
    const a0 = (i / slots) * TAU + slotA / 2;
    const f = latheGeometry(tubeRingProfile(Ri, Ro, 0.006, depth, 0.0008), { segments: 10, phiStart: a0, phiLength: TAU / slots - slotA, closed: true, capEnds: true });
    orientAxisY(f, 'z');
    gb.add(f);
  }
  g.add(mesh(gb.build(), material, 'basket'));
  const pg = gear({ teeth: gearTeeth, module, width: 0.012, bore: 0.05, material: M.steel, holes: 6 });
  pg.name = 'primaryGear';
  pg.position.z = -0.007;
  g.add(pg);
  const dg = new GeoBuilder();
  for (let i = 0; i < 6; i++) { const a = (i / 6 + 1 / 12) * TAU; dg.add(cylGeo(0.0045, 0.02, { axis: 'z', seg: 10, ch: 0.001 }), new THREE.Matrix4().makeTranslation(0.034 * Math.cos(a), 0.034 * Math.sin(a), -0.004)); }
  g.add(mesh(dg.build(), M.rubber, 'dampers'));
  return g;
}

// ═════════════════════════════════════════════════════════════════════════════
// §6  ENGINE — cylinder, head, internals, cases  (cylinder axis = local +Y, crank/cam axes = local Z)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Air-cooled cylinder barrel with fins. Axis = local +Y; base gasket face at y = 0, top deck at y = height.
 * Includes iron liner (visible in the bore and as a spigot below y = 0), 4 stud bosses and an optional cam-chain tunnel.
 * @param {{bore?:number, height?:number, finCount?:number, finDepth?:number, finThickness?:number, shape?:'square'|'round',
 *   taper?:number, wall?:number, spigot?:number, camChainTunnel?:'left'|'right'|'front'|'rear'|'none', studs?:boolean,
 *   material?:THREE.Material, linerMaterial?:THREE.Material}} [o]
 *   taper: fraction by which the lowest fin is smaller than the top fin (0 = all equal).
 * @returns {THREE.Group} children barrel, fins, liner, studBosses, tunnel; userData { deckY, bore, finSize }
 * @example const cyl = finnedCylinder({ bore: 0.1, height: 0.105, finCount: 9, finDepth: 0.032, shape: 'square' });
 */
export function finnedCylinder(o = {}) {
  const { bore = 0.1, height = 0.1, finCount = 9, finDepth = 0.03, finThickness = 0.0045, shape = 'square', taper = 0.12, wall = 0.008, spigot = 0.018, camChainTunnel = 'left', studs = true, material = M.castAlu, linerMaterial = M.castIron } = o;
  const g = grp(o.name ?? 'finnedCylinder');
  const rb = bore / 2, ro = rb + wall;
  g.add(mesh(latheGeometry(tubeRingProfile(rb + 0.0025, ro, 0, height, 0.001), { segments: sg(48, 16), closed: true }), material, 'barrel'));
  g.add(mesh(latheGeometry(tubeRingProfile(rb, rb + 0.0026, -spigot, height, 0.0005), { segments: sg(48, 16), closed: true }), linerMaterial, 'liner'));
  const full = 2 * (ro + finDepth);
  const fins = new GeoBuilder();
  const y0 = 0.012, y1 = height - 0.004 - finThickness / 2;
  for (let i = 0; i < finCount; i++) {
    const t = finCount > 1 ? i / (finCount - 1) : 1;
    const s = full * (1 - taper * (1 - t));
    const outline = shape === 'round' ? circlePoints(s / 2, sg(56, 20)) : roundedRectPoints(s, s, s * 0.14, sg(5, 2));
    const fg = plateGeometry(outline, finThickness, { holes: [circlePoints(ro - 0.001, sg(40, 16))], bevel: finThickness * 0.42, bevelSegments: 2, creaseAngle: 40 });
    plateToY(fg);
    fins.add(fg, new THREE.Matrix4().makeTranslation(0, y0 + (y1 - y0) * t, 0));
  }
  // base flange
  const fl = plateGeometry(roundedRectPoints(full * (1 - taper) * 0.98, full * (1 - taper) * 0.98, 0.012, 3), 0.008, { holes: [circlePoints(ro - 0.001, 40)], bevel: 0.0015 });
  plateToY(fl);
  fins.add(fl, new THREE.Matrix4().makeTranslation(0, 0.004, 0));
  g.add(mesh(fins.build(), material, 'fins'));
  if (studs) {
    const sb = new GeoBuilder();
    const sOff = (ro + finDepth * 0.42) * (shape === 'round' ? 0.72 : 0.78);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) sb.add(cylGeo(0.0085, height, { seg: 16, center: false, ch: 0.001 }), new THREE.Matrix4().makeTranslation(x * sOff, 0, z * sOff));
    g.add(mesh(sb.build(), material, 'studBosses'));
  }
  if (camChainTunnel !== 'none') {
    const tw = 0.042, td = 0.024;
    const tb = roundedBox(camChainTunnel === 'front' || camChainTunnel === 'rear' ? td : tw, height, camChainTunnel === 'front' || camChainTunnel === 'rear' ? tw : td, 0.008, { material, name: 'tunnel' });
    const off = ro + td / 2 - 0.004;
    const pos = { left: [0, height / 2, -off], right: [0, height / 2, off], front: [off, height / 2, 0], rear: [-off, height / 2, 0] }[camChainTunnel];
    tb.position.set(...pos);
    g.add(tb);
  }
  g.userData = { deckY: height, bore, finSize: full };
  return g;
}

/**
 * Liquid-cooled cylinder (XR650R is air/oil, but for completeness: smooth block, water jacket bulge, hose spigot).
 * Axis +Y, base y = 0, deck y = height.
 * @returns {THREE.Group} children block, liner, spigot; userData.hose {pos, dir}
 * @example const c = liquidCylinder({ bore: 0.1, height: 0.1 });
 */
export function liquidCylinder(o = {}) {
  const { bore = 0.1, height = 0.1, wall = 0.016, hoseSide = 'front', material = M.castAlu, linerMaterial = M.castIron } = o;
  const g = grp(o.name ?? 'liquidCylinder');
  const s = bore + 2 * wall + 0.012;
  const bg = plateGeometry(roundedRectPoints(s, s, 0.02, 4), height, { holes: [circlePoints(bore / 2 + 0.002, 48)], bevel: 0.003 });
  plateToY(bg); bg.translate(0, height / 2, 0);
  const gb = new GeoBuilder().add(bg);
  // water jacket bulge (front)
  const bulge = roundedBoxGeometry(0.02, height * 0.7, s * 0.6, 3, 0.008);
  gb.add(bulge, new THREE.Matrix4().makeTranslation(s / 2, height * 0.5, 0));
  g.add(mesh(gb.build(), material, 'block'));
  g.add(mesh(latheGeometry(tubeRingProfile(bore / 2, bore / 2 + 0.0025, -0.015, height, 0.0005), { segments: 48, closed: true }), linerMaterial, 'liner'));
  const dir = hoseSide === 'front' ? V3(1, 0, 0) : V3(-1, 0, 0);
  const sp = mesh(latheGeometry([[0.008, 0], [0.012, 0], [0.012, 0.018], [0.0135, 0.021], [0.012, 0.024], [0.012, 0.03], [0.008, 0.03], [0.008, 0]], { segments: 20, closed: true }), material, 'spigot');
  const pos = V3(dir.x * (s / 2 + 0.008), height * 0.65, 0);
  sp.position.copy(pos);
  sp.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
  g.add(sp);
  g.userData = { deckY: height, bore, hose: { pos: pos.clone().addScaledVector(dir, 0.03), dir } };
  return g;
}

/**
 * Cylinder head + cam box. Origin = centre of the head-gasket face (y = 0), cylinder axis +Y,
 * exhaust ports face +X (front), intake −X (rear), cam axis along Z.
 * styles: 'rfvc' (Honda radial 4-valve: rounded cam box, splayed twin exhaust ports, central plug),
 *         'sohc4v' (XT600/DR650: boxy cam cover with 4 tappet caps), 'dohc' (wide twin-hump cover).
 * @param {{bore?:number, style?:'rfvc'|'sohc4v'|'dohc', fins?:boolean, finCount?:number, height?:number, camCover?:boolean,
 *   exhaustPorts?:1|2, intakePorts?:1|2, portDia?:number, material?:THREE.Material, coverMaterial?:THREE.Material}} [o]
 * @returns {THREE.Group} userData.ports = { exhaust:[{pos,dir}], intake:[{pos,dir}], sparkPlug:{pos,dir}, camCenter }
 * @example const head = cylinderHead({ bore: 0.1, style: 'rfvc', exhaustPorts: 2 }); head.userData.ports.exhaust[0].pos
 */
export function cylinderHead(o = {}) {
  const { bore = 0.1, style = 'rfvc', fins = true, finCount = 6, height = 0.085, camCover = true, exhaustPorts = style === 'sohc4v' ? 2 : 2, intakePorts = 1, portDia = 0.036, material = M.castAlu, coverMaterial = material } = o;
  const g = grp(o.name ?? 'cylinderHead');
  const S = bore + 0.07;
  const hBody = height * 0.62;
  const body = plateGeometry(roundedRectPoints(S * 0.86, S * 0.86, 0.014, 4), hBody, { bevel: 0.004 });
  plateToY(body); body.translate(0, hBody / 2, 0);
  const bodyB = new GeoBuilder().add(body);
  if (fins) {
    for (let i = 0; i < finCount; i++) {
      const t = (i + 0.5) / finCount;
      const s = S * (1.04 - 0.05 * Math.abs(t - 0.4));
      const fg = plateGeometry(roundedRectPoints(s, s, s * 0.12, 4), 0.004, { bevel: 0.0017, holes: [] });
      plateToY(fg);
      bodyB.add(fg, new THREE.Matrix4().makeTranslation(0, 0.008 + t * (hBody - 0.012), 0));
    }
  }
  g.add(mesh(bodyB.build(), material, 'head'));
  // cam box / cover
  const camY = hBody + (height - hBody) * 0.55;
  if (camCover) {
    let cover;
    if (style === 'rfvc') {
      cover = mesh(loftGeometry([
        { pos: [0, hBody - 0.002, -S * 0.42], w: S * 0.78, top: 0.012, bottom: 0.012, n: 4 },
        { pos: [0, hBody - 0.002, -S * 0.2], w: S * 0.84, top: height - hBody + 0.012, bottom: 0.012, nTop: 2.6, nBottom: 6 },
        { pos: [0, hBody - 0.002, S * 0.2], w: S * 0.84, top: height - hBody + 0.012, bottom: 0.012, nTop: 2.6, nBottom: 6 },
        { pos: [0, hBody - 0.002, S * 0.42], w: S * 0.78, top: 0.012, bottom: 0.012, n: 4 },
      ], { caps: 'flat', samples: sg(16, 6), ring: sg(40, 16) }), coverMaterial, 'camCover');
    } else if (style === 'dohc') {
      const gb = new GeoBuilder();
      for (const x of [-0.028, 0.028]) gb.add(roundedBoxGeometry(0.05, height - hBody + 0.01, S * 0.88, 4, 0.018), new THREE.Matrix4().makeTranslation(x, (hBody + height) / 2, 0));
      cover = mesh(gb.build(), coverMaterial, 'camCover');
    } else {
      cover = roundedBox(S * 0.72, height - hBody + 0.006, S * 0.88, 0.012, { material: coverMaterial, name: 'camCover' });
      cover.position.y = (hBody + height) / 2;
    }
    g.add(cover);
    // cam end cap on the left (cam sprocket side is usually right/left; we put an inspection cap on both)
    const capG = new GeoBuilder();
    const cap = latheGeometry([[0, 0], [0.024, 0], [0.024, 0.006], [0.02, 0.01], [0, 0.011]], { segments: 32, axis: 'z' });
    capG.add(cap, new THREE.Matrix4().makeTranslation(0, camY, S * 0.44));
    const capL = cap.clone(); mirrorGeometryZ(capL);
    capG.add(capL, new THREE.Matrix4().makeTranslation(0, camY, -S * 0.44));
    if (style === 'sohc4v') {
      // tappet inspection caps (front pair & rear pair, angled)
      for (const [x, ang] of [[S * 0.36, -0.5], [-S * 0.36, 0.5]]) for (const z of [-0.022, 0.022]) {
        const m = new THREE.Matrix4().compose(V3(x, hBody + 0.012, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, ang)), V3(1, 1, 1));
        capG.add(latheGeometry([[0, 0], [0.017, 0], [0.017, 0.008], [0.014, 0.012], [0.006, 0.012], [0.006, 0.016], [0, 0.016]], { segments: 24 }), m);
      }
    }
    g.add(mesh(capG.build(), material, 'caps'));
    // cover bolts
    const bolts = new GeoBuilder();
    const bh = hexGeo(0.01, 0.006, { axis: 'y', center: false });
    for (const [x, z] of [[0.33, 0.4], [0.33, -0.4], [-0.33, 0.4], [-0.33, -0.4], [0, 0.42], [0, -0.42]]) bolts.add(bh, new THREE.Matrix4().makeTranslation(x * S, hBody + 0.002, z * S));
    g.add(mesh(bolts.build(), M.zincBolt, 'coverBolts'));
  }
  // acorn nuts at stud positions
  const nuts = new GeoBuilder();
  const acorn = latheGeometry([[0, 0], [0.008, 0], [0.008, 0.006], [0.007, 0.009], [0.004, 0.012], [0, 0.0125]], { segments: 16 });
  const sOff = S * 0.36;
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) nuts.add(acorn, new THREE.Matrix4().makeTranslation(x * sOff, hBody, z * sOff));
  g.add(mesh(nuts.build(), M.chrome, 'acornNuts'));
  // ports
  const ports = { exhaust: [], intake: [], sparkPlug: null, camCenter: V3(0, camY, 0) };
  const portG = new GeoBuilder();
  const portStub = (pos, dir, r, len, flange) => {
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir);
    const prof = flange
      ? [[r - 0.004, -0.01], [r + 0.004, -0.01], [r + 0.004, len - 0.007], [r + 0.009, len - 0.006], [r + 0.009, len], [r - 0.004, len], [r - 0.004, -0.01]]
      : [[r - 0.004, -0.01], [r + 0.004, -0.01], [r + 0.004, len - 0.004], [r + 0.0055, len - 0.002], [r + 0.0055, len], [r - 0.004, len], [r - 0.004, -0.01]];
    portG.add(latheGeometry(prof, { segments: 28, closed: true }), new THREE.Matrix4().compose(pos, q, V3(1, 1, 1)));
    return { pos: pos.clone().addScaledVector(dir, len), dir: dir.clone() };
  };
  const ex = exhaustPorts === 2
    ? [[0.024, style === 'rfvc' ? 0.32 : 0.12], [-0.024, style === 'rfvc' ? -0.32 : -0.12]]
    : [[0, 0]];
  for (const [z, splay] of ex) {
    const dir = V3(Math.cos(splay), -0.25, Math.sin(splay)).normalize();
    ports.exhaust.push(portStub(V3(S * 0.36, hBody * 0.42, z), dir, exhaustPorts === 2 ? portDia * 0.42 : portDia * 0.55, 0.03, true));
  }
  const inz = intakePorts === 2 ? [0.02, -0.02] : [0];
  for (const z of inz) {
    const dir = V3(-1, 0.22, 0).normalize();
    ports.intake.push(portStub(V3(-S * 0.38, hBody * 0.5, z), dir, portDia * 0.55, 0.032, false));
  }
  g.add(mesh(portG.build(), material, 'ports'));
  // spark plug boss
  const plugDir = style === 'rfvc' ? V3(0.25, 1, 0).normalize() : V3(0, 0.6, 1).normalize();
  const plugPos = style === 'rfvc' ? V3(0.012, height + 0.004, 0) : V3(0, hBody * 0.6, S * 0.43);
  const boss = mesh(latheGeometry([[0.006, -0.02], [0.013, -0.02], [0.013, 0], [0.006, 0], [0.006, -0.02]], { segments: 24, closed: true }), material, 'plugBoss');
  boss.position.copy(plugPos);
  boss.quaternion.setFromUnitVectors(V3(0, 1, 0), plugDir);
  g.add(boss);
  ports.sparkPlug = { pos: plugPos.clone(), dir: plugDir };
  g.userData = { ports, height, size: S };
  return g;
}

/**
 * Piston. Origin = wrist-pin centre, axis +Y, pin along Z. Crown top at y = compressionHeight (+ dome).
 * @param {{bore?:number, compressionHeight?:number, crown?:'dome'|'flat'|'dish', domeHeight?:number, rings?:number, skirt?:number,
 *   pinDia?:number, material?:THREE.Material, ringMaterial?:THREE.Material}} [o]
 * @returns {THREE.Group} children body, rings, pin, clips
 * @example const p = piston({ bore: 0.1, compressionHeight: 0.031, crown: 'dome' });
 */
export function piston(o = {}) {
  const { bore = 0.1, compressionHeight = 0.03, crown = 'dome', domeHeight = bore * 0.05, rings = 3, skirt = bore * 0.33, pinDia = 0.022, material = M.polishedAlu, ringMaterial = M.darkSteel } = o;
  const g = grp(o.name ?? 'piston');
  const R = bore / 2 - 0.0002, ch = compressionHeight, yb = -skirt;
  const ri = R - 0.0045, ct = 0.008;
  const prof = [[ri, yb], [R - 0.0005, yb], [R, yb + 0.001]];
  const gw = 0.0013, land = 0.0032, gd = 0.0035;
  const ringYs = [];
  let y = ch - 0.0045;
  for (let i = 0; i < rings; i++) { ringYs.push(y - gw / 2); y -= gw + land; }
  for (let i = rings - 1; i >= 0; i--) {
    const yc = ringYs[i], w = i === rings - 1 ? gw * 2 : gw;
    prof.push([R, yc - w / 2], [R - gd, yc - w / 2], [R - gd, yc + w / 2], [R, yc + w / 2]);
  }
  prof.push([R, ch - 0.0012], [R - 0.0012, ch]);
  if (crown === 'dome') {
    const n = 8;
    for (let i = 0; i <= n; i++) { const r = (R - 0.004) * (1 - i / n); const d = domeHeight * Math.sqrt(1 - Math.pow(r / (R - 0.004), 2)); prof.push([r, ch + 0.0008 + d]); }
  } else if (crown === 'dish') {
    prof.push([R * 0.75, ch], [R * 0.6, ch - 0.003], [0, ch - 0.003]);
  } else prof.push([0, ch]);
  prof.push([0, ch - ct], [ri - 0.004, ch - ct], [ri, ch - ct - 0.004]);
  g.add(mesh(latheGeometry(prof, { segments: sg(56, 20), closed: true, creaseAngle: 40 }), material, 'body'));
  // pin bosses (inside the skirt)
  const pb = new GeoBuilder();
  const bossL = ri - 0.012;
  for (const s of [-1, 1]) pb.add(cylGeo(pinDia / 2 + 0.0055, bossL, { rIn: pinDia / 2, axis: 'z', seg: 24, ch: 0.0008 }), new THREE.Matrix4().makeTranslation(0, 0, s * (0.012 + bossL / 2)));
  pb.add(roundedBoxGeometry(0.012, ch - ct + 0.004, ri * 2 - 0.004, 2, 0.003), new THREE.Matrix4().makeTranslation(0, (ch - ct) / 2 - 0.002, 0));
  g.add(mesh(pb.build(), material, 'pinBosses'));
  const rg = new GeoBuilder();
  for (let i = 0; i < rings; i++) {
    const w = i === rings - 1 ? gw * 2 - 0.0002 : gw - 0.0002;
    rg.add(latheGeometry(tubeRingProfile(R - gd + 0.0004, R - 0.0001, ringYs[i] - w / 2, ringYs[i] + w / 2), { segments: sg(56, 20), closed: true, phiStart: 0.03, phiLength: TAU - 0.06, capEnds: true }));
  }
  g.add(mesh(rg.build(), ringMaterial, 'rings'));
  const pin = wristPin({ dia: pinDia, length: 2 * R - 0.006 });
  g.add(pin);
  g.userData = { bore, compressionHeight: ch, crownY: ch + (crown === 'dome' ? domeHeight : 0) };
  return g;
}

/**
 * Single piston ring (axis Y, centred at y = 0) with end gap.
 * @example const r = pistonRing({ bore: 0.1 });
 */
export function pistonRing(o = {}) {
  const { bore = 0.1, height = 0.0012, radial = 0.0035, gap = 0.0004, material = M.darkSteel } = o;
  const R = bore / 2, ga = gap / R;
  return mesh(latheGeometry(tubeRingProfile(R - radial, R, -height / 2, height / 2), { segments: sg(64, 24), closed: true, phiStart: ga / 2, phiLength: TAU - ga, capEnds: true }), material, o.name ?? 'pistonRing');
}

/**
 * Hollow wrist (gudgeon) pin along Z, centred.
 * @example const p = wristPin({ dia: 0.022, length: 0.08 });
 */
export function wristPin(o = {}) {
  const { dia = 0.022, length = 0.075, bore = dia * 0.6, material = M.chrome } = o;
  return mesh(latheGeometry(tubeRingProfile(bore / 2, dia / 2, -length / 2, length / 2, 0.0006), { segments: sg(28, 10), axis: 'z', closed: true }), material, o.name ?? 'wristPin');
}

/**
 * Connecting rod. Origin = big-end centre; rod along +Y; small-end centre at y = length; eye axes along Z.
 * One-piece rod (pressed-up single-cylinder crank) by default; split:true adds a cap with two bolts.
 * @param {{length?:number, bigEnd?:number, smallEnd?:number, bigWidth?:number, smallWidth?:number, beamSection?:'I'|'H', split?:boolean, material?:THREE.Material}} [o]
 *   bigEnd / smallEnd = bore diameters of the eyes.
 * @example const rod = conrod({ length: 0.137, bigEnd: 0.042, smallEnd: 0.022 });
 */
export function conrod(o = {}) {
  const { length = 0.135, bigEnd = 0.042, smallEnd = 0.022, bigWidth = 0.022, smallWidth = 0.019, beamSection = 'I', split = false, material = M.steel } = o;
  const g = grp(o.name ?? 'conrod');
  const R1 = bigEnd / 2 + 0.009, R2 = smallEnd / 2 + 0.0055;
  const gb = new GeoBuilder();
  gb.add(cylGeo(R1, bigWidth, { rIn: bigEnd / 2, axis: 'z', seg: 40, ch: 0.0012 }));
  gb.add(cylGeo(R2, smallWidth, { rIn: smallEnd / 2, axis: 'z', seg: 32, ch: 0.001 }), new THREE.Matrix4().makeTranslation(0, length, 0));
  // web (hull plate between eyes)
  const hull = roundedHull([[0, 0, R1 - 0.002], [0, length, R2 - 0.001]]);
  const webT = beamSection === 'H' ? bigWidth * 0.75 : bigWidth * 0.32;
  gb.add(plateGeometry(hull, webT, { holes: [circlePoints(bigEnd / 2 + 0.003, 40), circlePoints(smallEnd / 2 + 0.002, 32, 0, length)], bevel: 0.0008 }));
  // flanges along the hull tangents
  const sd = (R1 - R2) / length, cd = Math.sqrt(1 - sd * sd);
  const fl = beamSection === 'H' ? 0.0045 : 0.0042;
  for (const s of [-1, 1]) {
    const n = V3(s * cd, sd, 0);
    const a = n.clone().multiplyScalar(R1 - 0.0035), b = V3(0, length, 0).addScaledVector(n, R2 - 0.002);
    const dir = b.clone().sub(a).normalize();
    a.addScaledVector(dir, R1 * 0.35); b.addScaledVector(dir, -R2 * 0.6);
    const depth = beamSection === 'H' ? bigWidth * 0.42 : bigWidth * 0.9;
    gb.add(sweepGeometry(roundedRectPoints(fl, depth, 0.0012, 2), [a, b], { up: [0, 0, 1], frame: 'up' }));
  }
  g.add(mesh(gb.build(), material, 'rod'));
  if (split) {
    const bg = new GeoBuilder();
    for (const x of [-(bigEnd / 2 + 0.006), bigEnd / 2 + 0.006]) {
      bg.add(cylGeo(0.0042, R1 * 1.6, { seg: 12 }), new THREE.Matrix4().makeTranslation(x, -R1 * 0.1, 0));
      bg.add(hexGeo(0.012, 0.007, { axis: 'y' }), new THREE.Matrix4().makeTranslation(x, -R1 * 0.85, 0));
    }
    g.add(mesh(bg.build(), M.darkSteel, 'capBolts'));
  }
  g.userData = { length };
  return g;
}

/**
 * Built-up single-cylinder crankshaft with full-circle flywheels. Axis Z, origin on the main axis,
 * crank pin at +Y (stroke/2). Left (−Z): main journal + magneto taper. Right (+Z): primary gear + cam-chain sprocket.
 * @param {{stroke?:number, flywheelDia?:number, flywheelWidth?:number, pinDia?:number, mainDia?:number, gap?:number,
 *   leftLength?:number, rightLength?:number, primaryTeeth?:number, camTeeth?:number, material?:THREE.Material}} [o]
 *   gap = space between the flywheels for the big end.
 * @returns {THREE.Group} children flywheelL, flywheelR, crankpin, shaftL, shaftR, primaryGear, camSprocket
 * @example const crank = crankshaft({ stroke: 0.0824, flywheelDia: 0.15 });  // XR650: 100 × 82.4 mm
 */
export function crankshaft(o = {}) {
  const { stroke = 0.08, flywheelDia = 0.15, flywheelWidth = 0.022, pinDia = 0.038, mainDia = 0.04, gap = 0.026, leftLength = 0.09, rightLength = 0.1, primaryTeeth = 27, camTeeth = 16, material = M.steel, flywheelMaterial = M.castIron } = o;
  const g = grp(o.name ?? 'crankshaft');
  const R = flywheelDia / 2, rp = stroke / 2;
  // flywheel with drilled holes on the pin side (balance), pin boss
  const holes = [];
  for (const a of [60, 90, 120]) { const r = R * 0.62; const ang = a * DEG; if (Math.abs(r * Math.cos(ang)) < R) holes.push({ x: r * Math.cos(ang), y: r * Math.sin(ang), r: R * 0.12, n: 20 }); }
  const fw = plateGeometry(circlePoints(R, sg(64, 24)), flywheelWidth, { holes: holes.filter((h) => Math.hypot(h.x, h.y - rp) > pinDia / 2 + h.r + 0.004), bevel: 0.002, bevelSegments: 2 });
  const zf = gap / 2 + flywheelWidth / 2;
  const fl = mesh(fw, flywheelMaterial, 'flywheelL'); fl.position.z = -zf;
  const fr = mesh(fw.clone(), flywheelMaterial, 'flywheelR'); fr.position.z = zf;
  g.add(fl, fr);
  const pin = mesh(cylGeo(pinDia / 2, gap + flywheelWidth * 1.2, { axis: 'z', seg: 28 }), M.chrome, 'crankpin');
  pin.position.y = rp;
  g.add(pin);
  const z0 = gap / 2 + flywheelWidth;
  const rm = mainDia / 2;
  // left: main journal then taper for the magneto rotor, then thread
  const lp = [[0, -z0 - leftLength], [rm * 0.42, -z0 - leftLength], [rm * 0.42, -z0 - leftLength + 0.014], [rm * 0.55, -z0 - leftLength + 0.016], [rm * 0.75, -z0 - leftLength + 0.05], [rm * 0.86, -z0 - leftLength + 0.052], [rm * 0.86, -z0 - 0.024], [rm, -z0 - 0.022], [rm, -z0 - 0.004], [rm * 1.2, -z0], [0, -z0]];
  const rpf = [[0, z0], [rm * 1.2, z0], [rm, z0 + 0.004], [rm, z0 + 0.024], [rm * 0.86, z0 + 0.026], [rm * 0.86, z0 + rightLength - 0.016], [rm * 0.55, z0 + rightLength - 0.014], [rm * 0.42, z0 + rightLength - 0.012], [rm * 0.42, z0 + rightLength], [0, z0 + rightLength]];
  // latheGeometry wants increasing y for outward normals with CCW: both profiles go from axis out and back
  g.add(mesh(latheGeometry(lp.map(([r, y]) => [r, y]), { segments: 32, axis: 'z' }), material, 'shaftL'));
  g.add(mesh(latheGeometry(rpf, { segments: 32, axis: 'z' }), material, 'shaftR'));
  const pg = gear({ teeth: primaryTeeth, module: 0.0025, width: 0.014, bore: rm * 1.72, material, hub: { dia: rm * 2.2, length: 0.018 } });
  pg.name = 'primaryGear'; pg.position.z = z0 + 0.04;
  g.add(pg);
  const cs = sprocket({ teeth: camTeeth, pitch: 0.00635, roller: 0.0036, thickness: 0.0055, bore: rm * 1.72, spline: false, bolts: 0, material: M.darkSteel });
  cs.name = 'camSprocket'; cs.position.z = z0 + 0.012;
  g.add(cs);
  g.userData = { stroke, pinPos: V3(0, rp, 0) };
  return g;
}

/** polar cam-lobe outline: base circle radius rb, lift, half-duration (rad) */
function camLobeOutline(rb, lift, halfDur = 1.15, n = 72) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI;
    const u = Math.abs(a) / halfDur;
    const r = rb + (u < 1 ? lift * Math.pow(Math.cos((u * Math.PI) / 2), 2.2) : 0);
    out.push(V2(r * Math.sin(a), r * Math.cos(a)));
  }
  return out.reverse();
}

/**
 * Camshaft (axis Z, centred). Lobes have a realistic polar profile (base circle + smooth nose).
 * @param {{lobes?:Array<{z:number, angle?:number, lift?:number, width?:number}>, baseCircle?:number, lift?:number, length?:number,
 *   journalDia?:number, sprocket?:{teeth?:number, z?:number}|null, material?:THREE.Material}} [o]
 *   baseCircle = diameter; lobe angle in degrees (0 = nose toward +Y).
 * @returns {THREE.Group} children shaft, lobes, sprocket
 * @example const cam = camshaft({ lobes: [{ z: -0.02, angle: 0 }, { z: 0.02, angle: 105 }], sprocket: { teeth: 34, z: 0.06 } });
 */
export function camshaft(o = {}) {
  const { lobes = [{ z: -0.018, angle: 0 }, { z: 0.018, angle: 108 }], baseCircle = 0.032, lift = 0.0085, length = 0.15, journalDia = 0.024, material = M.steel } = o;
  const g = grp(o.name ?? 'camshaft');
  const L = length / 2, rj = journalDia / 2;
  const prof = [[0, -L], [rj * 0.8, -L], [rj, -L + 0.002], [rj, -L + 0.018], [rj * 0.75, -L + 0.022], [rj * 0.75, L - 0.022], [rj, L - 0.018], [rj, L - 0.002], [rj * 0.8, L], [0, L]];
  g.add(mesh(latheGeometry(prof, { segments: 28, axis: 'z' }), material, 'shaft'));
  const lg = new GeoBuilder();
  for (const lb of lobes) {
    const geo = plateGeometry(camLobeOutline(baseCircle / 2, lb.lift ?? lift), lb.width ?? 0.014, { bevel: 0.0006, bevelSegments: 1 });
    lg.add(geo, new THREE.Matrix4().compose(V3(0, 0, lb.z), new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), -(lb.angle ?? 0) * DEG), V3(1, 1, 1)));
  }
  g.add(mesh(lg.build(), o.lobeMaterial ?? M.chrome, 'lobes'));
  if (o.sprocket !== null) {
    const sp = o.sprocket || {};
    const s = sprocket({ teeth: sp.teeth ?? 32, pitch: 0.00635, roller: 0.0036, thickness: 0.006, bore: journalDia * 0.8, spline: false, bolts: 0, material: M.darkSteel });
    s.name = 'sprocket';
    s.position.z = sp.z ?? L - 0.01;
    g.add(s);
  }
  return g;
}

/**
 * Poppet valve. Origin = centre of the valve head FACE (combustion side), stem along +Y up to `length`.
 * (BikeModel valve nodes: local −Y = opening direction.)
 * @example const v = valve({ headDia: 0.036, stemDia: 0.0055, length: 0.1 });
 */
export function valve(o = {}) {
  const { headDia = 0.036, stemDia = 0.0055, length = 0.1, material = M.stainless } = o;
  const R = headDia / 2, rs = stemDia / 2;
  const prof = [[0, 0], [R, 0], [R, 0.0012], [R - 0.0022, 0.0034]];
  const h = Math.min(0.022, length * 0.25);
  for (let i = 1; i <= 8; i++) { const u = i / 8; prof.push([rs + (R - 0.0022 - rs) * Math.pow(1 - u, 2.4), 0.0034 + h * u]); }
  prof.push([rs, length - 0.006], [rs * 0.78, length - 0.0055], [rs * 0.78, length - 0.0035], [rs, length - 0.003], [rs, length - 0.0004], [rs - 0.0004, length], [0, length]);
  return mesh(latheGeometry(prof, { segments: sg(24, 10), creaseAngle: 35 }), material, o.name ?? 'valve');
}

/**
 * Helical coil spring geometry along +Y from y = 0 to y = length (mean coil radius `radius`, wire diameter `wire`).
 * coils = total turns incl. ¾ closed (dead) turn at each end.
 */
export function springGeometry({ coils = 8, radius = 0.03, wire = 0.008, length = 0.15, closedEnds = true, segPerCoil = 24, radial = 8 } = {}) {
  const C = springCentreline({ coils, radius, wire, closedEnds, segPerCoil }, springPitch({ coils, wire, closedEnds }, length));
  const pts = [];
  for (let i = 0; i < C.length; i += 3) pts.push(V3(C[i], C[i + 1], C[i + 2]));
  return sweepGeometry(circlePoints(wire / 2, sg(radial, 5)), pts, { creaseAngle: 180, up: [0, 1, 0] });
}

/** Active-coil pitch of springGeometry for a given free length (coil-bound clamp included). */
function springPitch({ coils = 8, wire = 0.008, closedEnds = true }, length) {
  const e = closedEnds ? 0.75 : 0, pe = wire * 1.04;
  const na = Math.max(0.5, coils - 2 * e);
  return Math.max(wire * 1.02, (length - wire - 2 * e * pe) / na);
}

/** Helix centreline of springGeometry at active pitch pa → Float32Array [x,y,z, …] (steps + 1 points). */
function springCentreline({ coils = 8, radius = 0.03, wire = 0.008, closedEnds = true, segPerCoil = 24 }, pa, out = null) {
  const n = coils, e = closedEnds ? 0.75 : 0, pe = wire * 1.04;
  const na = Math.max(0.5, n - 2 * e);
  const steps = Math.max(8, Math.round(n * sg(segPerCoil, 8)));
  const C = out || new Float64Array((steps + 1) * 3);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * n;
    let y;
    if (t < e) y = wire / 2 + t * pe;
    else if (t <= n - e) y = wire / 2 + e * pe + (t - e) * pa;
    else y = wire / 2 + e * pe + na * pa + (t - (n - e)) * pe;
    const a = t * TAU;
    C[i * 3] = radius * Math.cos(a); C[i * 3 + 1] = y; C[i * 3 + 2] = -radius * Math.sin(a);
  }
  return C;
}

/**
 * Per-row frame of a sampled helix (tangent from the neighbours, as pathFrames does; N = horizontal radial
 * direction made orthogonal to T; B = T × N) → F[i*9 .. i*9+8] = T, N, B.
 */
function helixFrames(C, F) {
  const n = C.length / 3;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, k = i * 3, f = i * 9;
    let tx = C[b] - C[a], ty = C[b + 1] - C[a + 1], tz = C[b + 2] - C[a + 2];
    let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let nx = C[k], nz = C[k + 2], ny = 0;
    l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const d = nx * tx + nz * tz;
    nx -= d * tx; ny -= d * ty; nz -= d * tz;
    l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    F[f] = tx; F[f + 1] = ty; F[f + 2] = tz; F[f + 3] = nx; F[f + 4] = ny; F[f + 5] = nz;
    F[f + 6] = ty * nz - tz * ny; F[f + 7] = tz * nx - tx * nz; F[f + 8] = tx * ny - ty * nx;
  }
  return F;
}

/**
 * Coil spring mesh along +Y (y = 0 … length) with setLength(l) that re-shapes the coils in place.
 * @example const s = spring({ coils: 9, radius: 0.034, wire: 0.011, length: 0.2 }); s.setLength(0.17);
 */
export function spring(o = {}) {
  const { material = M.steel, ...p } = o;
  const params = { coils: 8, radius: 0.03, wire: 0.008, length: 0.15, ...p };
  const m = mesh(springGeometry(params), material, o.name ?? 'spring');
  m.userData.length = params.length;
  // setLength runs every frame for valve springs and shocks (ride, rev animation). Rebuilding the swept
  // helix on every call cost ~0.3 ms per spring (2.7 ms per frame on the XR650R / XT600 / DR650SE). Instead
  // each vertex is stored once in its row's helix frame (T, N, B) and re-placed on the new centreline:
  // the same surface as a rebuild (the rebuild's rotation-minimising frames only slide the vertices
  // round the circular wire section), no allocation, a few µs per call.
  const geo = m.geometry, P = geo.attributes.position.array, Nn = geo.attributes.normal.array;
  const pa0 = springPitch(params, params.length);
  const C = springCentreline(params, pa0), rows = C.length / 3;
  const nv = sg(params.radial ?? 8, 5), nVert = P.length / 3;
  if (nVert === rows * nv + 2 * nv) {
    const F = helixFrames(C, new Float64Array(rows * 9));
    const kP = new Float32Array(nVert * 3), kN = new Float32Array(nVert * 3);
    const rowOf = (v) => (v < rows * nv ? Math.floor(v / nv) : v < rows * nv + nv ? 0 : rows - 1);
    for (let v = 0; v < nVert; v++) {
      const r = rowOf(v), f = r * 9, k = v * 3, c = r * 3;
      const dx = P[k] - C[c], dy = P[k + 1] - C[c + 1], dz = P[k + 2] - C[c + 2];
      for (let j = 0; j < 3; j++) {
        const fx = F[f + j * 3], fy = F[f + j * 3 + 1], fz = F[f + j * 3 + 2];
        kP[k + j] = dx * fx + dy * fy + dz * fz;
        kN[k + j] = Nn[k] * fx + Nn[k + 1] * fy + Nn[k + 2] * fz;
      }
    }
    // per call only the centreline y changes (x, z and the horizontal radial direction are fixed per row)
    const C1 = Float64Array.from(C), F1 = new Float64Array(F.length);
    const sphere = geo.boundingSphere || (geo.computeBoundingSphere(), geo.boundingSphere);
    const rOut = params.radius + params.wire / 2;
    const e = params.closedEnds === false ? 0 : 0.75, pe = params.wire * 1.04, nC = params.coils;
    const naC = Math.max(0.5, nC - 2 * e), y0 = params.wire / 2;
    const rowV = (r, v0, v1) => {
      const f = r * 9, c = r * 3;
      const cx = C1[c], cy = C1[c + 1], cz = C1[c + 2];
      const tx = F1[f], ty = F1[f + 1], tz = F1[f + 2], nx = F1[f + 3], ny = F1[f + 4], nz = F1[f + 5], bx = F1[f + 6], by = F1[f + 7], bz = F1[f + 8];
      for (let k = v0 * 3; k < v1 * 3; k += 3) {
        const a = kP[k], b = kP[k + 1], d = kP[k + 2], na = kN[k], nb = kN[k + 1], nd = kN[k + 2];
        P[k] = cx + a * tx + b * nx + d * bx; P[k + 1] = cy + a * ty + b * ny + d * by; P[k + 2] = cz + a * tz + b * nz + d * bz;
        Nn[k] = na * tx + nb * nx + nd * bx; Nn[k + 1] = na * ty + nb * ny + nd * by; Nn[k + 2] = na * tz + nb * nz + nd * bz;
      }
    };
    let lastPa = pa0;
    m.setLength = (l) => {
      m.userData.length = l;
      const pa = springPitch(params, l);
      if (Math.abs(pa - lastPa) < 1e-7) return m;
      lastPa = pa;
      for (let i = 0; i < rows; i++) {
        const t = (i / (rows - 1)) * nC;
        C1[i * 3 + 1] = t < e ? y0 + t * pe : t <= nC - e ? y0 + e * pe + (t - e) * pa : y0 + e * pe + naC * pa + (t - (nC - e)) * pe;
      }
      helixFrames(C1, F1);
      for (let r = 0; r < rows; r++) rowV(r, r * nv, r * nv + nv);
      rowV(0, rows * nv, rows * nv + nv);
      rowV(rows - 1, rows * nv + nv, nVert);
      geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
      const top = C1[C1.length - 2] + params.wire / 2;
      sphere.center.set(0, top / 2, 0); sphere.radius = Math.hypot(top / 2 + params.wire, rOut);
      geo.boundingBox = null;
      return m;
    };
  } else {
    m.setLength = (l) => {
      const ng = springGeometry({ ...params, length: l });
      const pa = geo.attributes.position, nr = geo.attributes.normal;
      if (m.geometry === geo && pa.count === ng.attributes.position.count) {
        pa.array.set(ng.attributes.position.array); nr.array.set(ng.attributes.normal.array);
        pa.needsUpdate = true; nr.needsUpdate = true;
        geo.computeBoundingSphere();
        ng.dispose();
      } else { m.geometry.dispose(); m.geometry = ng; }
      m.userData.length = l;
      return m;
    };
  }
  return m;
}

/**
 * Valve spring set (axis Y, seat at y = 0): outer + inner spring, retainer and split keepers at the top.
 * setLength(l) compresses both springs (retainer follows).
 * @example const vs = valveSpring({ od: 0.032, length: 0.038 });
 */
export function valveSpring(o = {}) {
  const { od = 0.032, wire = 0.0034, coils = 5.5, length = 0.04, inner = true, material = M.blackSteel } = o;
  const g = grp(o.name ?? 'valveSpring');
  const s1 = spring({ coils, radius: od / 2 - wire / 2, wire, length, material, segPerCoil: 20, radial: 7 });
  s1.name = 'outer';
  g.add(s1);
  let s2 = null;
  if (inner) { s2 = spring({ coils: coils + 1, radius: od / 2 - wire * 1.6 - 0.0024, wire: wire * 0.7, length, material, segPerCoil: 18, radial: 6 }); s2.name = 'inner'; g.add(s2); }
  const ret = mesh(latheGeometry([[0.0035, -0.003], [od / 2 - 0.004, -0.003], [od / 2 + 0.0015, 0.0005], [od / 2 + 0.0015, 0.0025], [0.0045, 0.0025], [0.0035, -0.003]], { segments: 28, closed: true }), M.steel, 'retainer');
  ret.position.y = length;
  g.add(ret);
  const seat = mesh(cylGeo(od / 2 + 0.001, 0.001, { rIn: 0.004, seg: 28, center: false }), M.steel, 'seat');
  seat.position.y = -0.001;
  g.add(seat);
  g.setLength = (l) => { s1.setLength(l); s2?.setLength(l); ret.position.y = l; return g; };
  return g;
}

/**
 * Rocker arm. Pivot bore along Z at the origin; cam slipper pad at −X, valve adjuster(s) at +X pointing −Y.
 * fork:true gives a forked arm with two adjusters (one rocker → two valves, as on 4-valve singles).
 * @example const r = rockerArm({ length: 0.05, fork: true });
 */
export function rockerArm(o = {}) {
  const { length = 0.048, pivotDia = 0.012, width = 0.012, fork = false, material = M.steel } = o;
  const g = grp(o.name ?? 'rockerArm');
  const a = length * 0.42, b = length * 0.58;
  const outline = roundedHull([[-a, -0.004, 0.0055], [0, 0, pivotDia / 2 + 0.0045], [b, -0.003, 0.0055]]);
  g.add(mesh(plateGeometry(outline, width, { holes: [circlePoints(pivotDia / 2, 24)], bevel: 0.001 }), material, 'arm'));
  const pad = roundedBox(0.012, 0.004, width * 0.9, 0.0012, { material: M.chrome, name: 'pad' });
  pad.position.set(-a, -0.0095, 0);
  g.add(pad);
  const zs = fork ? [-0.012, 0.012] : [0];
  const ad = new GeoBuilder();
  if (fork) ad.add(roundedBoxGeometry(0.012, 0.008, 0.034, 2, 0.003), new THREE.Matrix4().makeTranslation(b, -0.003, 0));
  for (const z of zs) {
    ad.add(cylGeo(0.0028, 0.022, { seg: 10 }), new THREE.Matrix4().makeTranslation(b, -0.004, z));
    ad.add(hexGeo(0.01, 0.004, { axis: 'y' }), new THREE.Matrix4().makeTranslation(b, 0.004, z));
  }
  g.add(mesh(ad.build(), material, 'adjusters'));
  return g;
}

/**
 * Spark plug. Origin = sealing seat (gasket face); thread runs down −Y into the head, insulator up +Y.
 * @example const sp = sparkPlug({ reach: 0.019, hex: 0.016 }); sp.position.copy(head.userData.ports.sparkPlug.pos);
 */
export function sparkPlug(o = {}) {
  const { reach = 0.019, hex = 0.016, thread = 0.012, cap = false } = o;
  const g = grp(o.name ?? 'sparkPlug');
  const rt = thread / 2;
  const sh = new GeoBuilder();
  sh.add(latheGeometry([[rt * 0.6, -reach], [rt, -reach], [rt, -0.0008], [rt + 0.0025, -0.0008], [rt + 0.0025, 0], [rt * 0.6, 0], [rt * 0.6, -reach]], { segments: 20, closed: true }));
  sh.add(hexGeo(hex, 0.009, { axis: 'y', center: false }), new THREE.Matrix4().makeTranslation(0, 0.0015, 0));
  sh.add(latheGeometry([[0, 0.0105], [hex * 0.5, 0.0105], [hex * 0.42, 0.014], [0, 0.014]], { segments: 20 }));
  sh.add(roundedBoxGeometry(0.0016, 0.0035, 0.0016, 1, 0.0004), new THREE.Matrix4().makeTranslation(rt * 0.55, -reach - 0.0016, 0));
  sh.add(roundedBoxGeometry(rt * 0.75, 0.0014, 0.0016, 1, 0.0004), new THREE.Matrix4().makeTranslation(rt * 0.25, -reach - 0.0032, 0));
  g.add(mesh(sh.build(), M.zincBolt, 'shell'));
  const ins = [[0, -reach + 0.002], [0.0022, -reach + 0.002], [0.003, -reach + 0.006], [0.0035, 0.014], [0.0052, 0.015]];
  for (let i = 0; i < 5; i++) { const y = 0.017 + i * 0.0042; ins.push([0.0052, y], [0.0058, y + 0.0011], [0.0058, y + 0.0025], [0.0052, y + 0.0036]); }
  ins.push([0.0045, 0.039], [0, 0.04]);
  g.add(mesh(latheGeometry(ins, { segments: 20 }), M.sparkPlugCeramic, 'insulator'));
  g.add(mesh(latheGeometry([[0, 0.039], [0.0018, 0.039], [0.0018, 0.043], [0.0032, 0.0435], [0.0032, 0.047], [0.002, 0.048], [0, 0.048]], { segments: 14 }), M.steel, 'terminal'));
  g.add(mesh(cylGeo(0.0011, 0.004, { seg: 8 }), M.steel, 'centreElectrode').translateY(-reach - 0.0005));
  if (cap) {
    const c = mesh(latheGeometry([[0, 0.03], [0.009, 0.03], [0.011, 0.04], [0.011, 0.06], [0.008, 0.075], [0, 0.076]], { segments: 20 }), M.rubber, 'plugCap');
    g.add(c);
  }
  return g;
}

/**
 * Balancer shaft (axis Z, centred): shaft + half-moon bob weight + driven gear at +Z end.
 * @example const b = balancerShaft({ length: 0.14, weightRadius: 0.045 });
 */
export function balancerShaft(o = {}) {
  const { length = 0.14, dia = 0.02, weightRadius = 0.045, weightWidth = 0.03, gearTeeth = 30, module = 0.002, material = M.steel } = o;
  const g = grp(o.name ?? 'balancerShaft');
  g.add(mesh(cylGeo(dia / 2, length, { axis: 'z', seg: 24, ch: 0.001 }), material, 'shaft'));
  const half = [];
  const n = 24;
  for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI; half.push(V2(weightRadius * Math.cos(a), weightRadius * Math.sin(a))); }
  const pts = filletPolygon(half.concat([V2(dia * 0.9, dia * 0.7), V2(-dia * 0.9, dia * 0.7)]), 0.004, 3);
  g.add(mesh(plateGeometry(pts, weightWidth, { bevel: 0.0015 }), M.castIron, 'weight'));
  const ge = gear({ teeth: gearTeeth, module, width: 0.012, bore: dia, material });
  ge.position.z = length / 2 - 0.012;
  g.add(ge);
  return g;
}

/**
 * Trochoid oil pump (axis Z): housing pot + cover with screws + drive gear on +Z.
 * @example const p = oilPump({ dia: 0.045 });
 */
export function oilPump(o = {}) {
  const { dia = 0.045, depth = 0.022, gearTeeth = 22, material = M.castAlu } = o;
  const g = grp(o.name ?? 'oilPump');
  const R = dia / 2;
  const outline = roundedHull([[0, 0, R + 0.004], [R + 0.012, -R * 0.5, 0.007], [-R - 0.012, -R * 0.5, 0.007]]);
  g.add(mesh(plateGeometry(outline, depth, { bevel: 0.0015 }), material, 'housing'));
  const cov = mesh(plateGeometry(outline, 0.004, { bevel: 0.0008 }), material, 'cover');
  cov.position.z = depth / 2 + 0.002;
  g.add(cov);
  const sc = new GeoBuilder();
  for (const [x, y] of [[R + 0.012, -R * 0.5], [-R - 0.012, -R * 0.5], [0, R - 0.002]]) sc.add(latheGeometry([[0, 0], [0.0035, 0], [0.0035, 0.002], [0.0025, 0.0032], [0, 0.0034]], { segments: 12, axis: 'z' }), new THREE.Matrix4().makeTranslation(x, y, depth / 2 + 0.004));
  g.add(mesh(sc.build(), M.zincBolt, 'screws'));
  const ge = gear({ teeth: gearTeeth, module: 0.0015, width: 0.008, bore: 0.008 });
  ge.position.z = -depth / 2 - 0.008;
  g.add(ge);
  return g;
}

/**
 * Magneto stator (axis Z, centred): laminated core with radial poles and copper windings.
 * @example const st = stator({ od: 0.105, poles: 12 });
 */
export function stator(o = {}) {
  const { od = 0.105, id = 0.04, poles = 12, width = 0.02, material = M.darkSteel } = o;
  const g = grp(o.name ?? 'stator');
  const Ro = od / 2, rc = id / 2 + 0.008;
  const core = new GeoBuilder();
  core.add(cylGeo(rc, width, { rIn: id / 2, axis: 'z', seg: 48, ch: 0.0005 }));
  const wind = new GeoBuilder();
  for (let i = 0; i < poles; i++) {
    const a = (i / poles) * TAU;
    const q = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), a - Math.PI / 2);
    const arm = roundedBoxGeometry(0.007, Ro - rc - 0.004, width, 1, 0.0005);
    core.add(arm, new THREE.Matrix4().compose(V3((rc + (Ro - rc - 0.004) / 2) * Math.cos(a), (rc + (Ro - rc - 0.004) / 2) * Math.sin(a), 0), q, V3(1, 1, 1)));
    const shoe = roundedBoxGeometry((TAU * Ro) / poles * 0.7, 0.004, width, 1, 0.0005);
    core.add(shoe, new THREE.Matrix4().compose(V3((Ro - 0.002) * Math.cos(a), (Ro - 0.002) * Math.sin(a), 0), q, V3(1, 1, 1)));
    const w = roundedBoxGeometry(0.014, (Ro - rc) * 0.62, width + 0.008, 3, 0.004);
    wind.add(w, new THREE.Matrix4().compose(V3((rc + (Ro - rc) * 0.42) * Math.cos(a), (rc + (Ro - rc) * 0.42) * Math.sin(a), 0), q, V3(1, 1, 1)));
  }
  g.add(mesh(core.build(), material, 'core'), mesh(wind.build(), M.copperWinding, 'windings'));
  return g;
}

/**
 * Magneto flywheel rotor (axis Z): steel bell open toward +Z with magnets inside, tapered boss.
 * @example const r = flywheelRotor({ od: 0.13, depth: 0.04 });
 */
export function flywheelRotor(o = {}) {
  const { od = 0.13, depth = 0.04, magnets = 6, wall = 0.006, material = M.darkSteel } = o;
  const g = grp(o.name ?? 'flywheelRotor');
  const R = od / 2;
  const prof = [[0.009, -0.026], [0.019, -0.026], [0.021, -0.006], [R - 0.012, -0.001], [R, 0.004], [R, depth], [R - wall, depth], [R - wall, 0.007], [0.022, 0.007], [0.02, 0.02], [0.009, 0.02], [0.009, -0.026]];
  g.add(mesh(latheGeometry(prof, { segments: sg(64, 20), axis: 'z', closed: true, creaseAngle: 40 }), material, 'bell'));
  const mg = new GeoBuilder();
  for (let i = 0; i < magnets; i++) {
    const a = (i / magnets) * TAU;
    const span = (TAU / magnets) * 0.7;
    mg.add(latheGeometry(tubeRingProfile(R - wall - 0.005, R - wall + 0.0002, 0.012, depth - 0.004), { segments: 6, phiStart: a, phiLength: span, closed: true, capEnds: true, axis: 'z' }));
  }
  g.add(mesh(mg.build(), M.magnet, 'magnets'));
  return g;
}

/**
 * Electric starter motor (axis Z): body can + end caps + terminal + mounting flange + pinion at +Z.
 * @example const s = starterMotor({ dia: 0.05, length: 0.11 });
 */
export function starterMotor(o = {}) {
  const { dia = 0.05, length = 0.11, material = M.blackSteel } = o;
  const g = grp(o.name ?? 'starterMotor');
  const R = dia / 2, L = length / 2;
  g.add(mesh(cylGeo(R, length * 0.72, { axis: 'z', seg: 32, ch: 0.002 }), material, 'can'));
  const caps = new GeoBuilder();
  caps.add(latheGeometry([[0, -L], [R * 0.6, -L], [R * 0.95, -L + 0.008], [R * 0.95, -length * 0.36], [0, -length * 0.36]], { segments: 32, axis: 'z' }));
  caps.add(latheGeometry([[0, length * 0.36], [R * 1.02, length * 0.36], [R * 1.02, L - 0.01], [R * 0.5, L - 0.006], [R * 0.3, L], [0, L]], { segments: 32, axis: 'z' }));
  const ear = plateGeometry(roundedHull([[0, 0, R * 0.9], [R + 0.016, 0, 0.008], [-R - 0.016, 0, 0.008]]), 0.006, { holes: [{ x: R + 0.016, y: 0, r: 0.0035 }, { x: -R - 0.016, y: 0, r: 0.0035 }], bevel: 0.001 });
  caps.add(ear, new THREE.Matrix4().makeTranslation(0, 0, L - 0.012));
  g.add(mesh(caps.build(), M.castAlu, 'endCaps'));
  const term = mesh(latheGeometry([[0, 0], [0.006, 0], [0.006, 0.006], [0.0025, 0.007], [0.0025, 0.014], [0, 0.015]], { segments: 14 }), M.blackPlastic, 'terminal');
  term.position.set(0, R - 0.001, -length * 0.25);
  g.add(term);
  const pin = gear({ teeth: 10, module: 0.0015, width: 0.01, bore: 0, material: M.steel });
  pin.name = 'pinion'; pin.position.z = L + 0.006;
  g.add(pin);
  return g;
}

/**
 * Rounded slab from a 2D outline: gasket face at z = 0, outer face at z = depth, edge rounded with a
 * quarter-ellipse (radius rx inward, rz along Z). Big rx/rz = domed cover. No holes.
 * @returns {THREE.BufferGeometry}
 */
export function slabGeometry(outline, depth = 0.05, { rx = 0.01, rz = null, steps = 5, resample = 0.006, gasketCap = true } = {}) {
  let base = ensureCCW(outline.map(toV2));
  // resample evenly so offsets behave
  if (resample) {
    const out = [];
    for (let i = 0; i < base.length; i++) {
      const a = base[i], b = base[(i + 1) % base.length];
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / resample));
      for (let k = 0; k < n; k++) out.push(a.clone().lerp(b, k / n));
    }
    base = out;
  }
  rz = rz ?? rx;
  rz = Math.min(rz, depth * 0.95);
  const rows = [];
  const ring = (inset, z) => (inset > 1e-6 ? offsetPolygon(base, -inset) : base).map((p) => V3(p.x, p.y, z));
  rows.push(ring(0, 0));
  rows.push(ring(0, depth - rz));
  const S = sg(steps, Math.max(2, steps));
  for (let k = 1; k <= S; k++) { const a = (k / S) * (Math.PI / 2); rows.push(ring(rx * (1 - Math.cos(a)), depth - rz + rz * Math.sin(a))); }
  const gb = new GeoBuilder().grid(rows, { closedV: true, flip: true });
  const top = rows[rows.length - 1];
  gb.cap(top, top.map((p) => V2(p.x, p.y)), V3(0, 0, 1));
  if (gasketCap) gb.cap(rows[0], rows[0].map((p) => V2(p.x, p.y)), V3(0, 0, -1));
  return gb.build();
}

/**
 * Crankcase half from a side-view outline. Gasket face at z = 0; the case extends toward +Z (side:'right')
 * or −Z (side:'left') by `depth`, with a rounded outer edge, raised bosses and perimeter bolts.
 * @param {{outline?:Array<number[]>, depth?:number, side?:'left'|'right', rimRadius?:number, bosses?:Array<{x:number,y:number,r:number,h?:number}>,
 *   bolts?:Array<number[]>, material?:THREE.Material, boltMaterial?:THREE.Material}} [o]
 *   bosses stand proud of the outer face by h; bolts are flange-bolt heads on the outer face at [x,y].
 * @returns {THREE.Group} children shell, bosses, bolts
 * @example const rc = crankcaseHalf({ outline: [[-0.15,-0.08],[0.12,-0.1],[0.17,0.02],[0.05,0.12],[-0.12,0.1]], depth: 0.07, side: 'right' });
 */
export function crankcaseHalf(o = {}) {
  const { outline = [[-0.16, -0.06], [0.0, -0.11], [0.15, -0.08], [0.17, 0.03], [0.07, 0.12], [-0.1, 0.11], [-0.18, 0.03]], depth = 0.07, side = 'right', rimRadius = 0.014, bosses = [], bolts = null, material = M.castAlu, boltMaterial = M.zincBolt, smoothOutline = 0.03 } = o;
  const g = grp(o.name ?? 'crankcaseHalf');
  const ol = smoothOutline ? filletPolygon(outline, smoothOutline, 6) : outline.map(toV2);
  const geo = slabGeometry(ol, depth, { rx: rimRadius, rz: rimRadius });
  g.add(mesh(geo, material, 'shell'));
  const bg = new GeoBuilder();
  for (const b of bosses) bg.add(latheGeometry([[0, -0.002], [b.r, -0.002], [b.r, (b.h ?? 0.01) - 0.0015], [b.r - 0.0015, b.h ?? 0.01], [0, b.h ?? 0.01]], { segments: 32, axis: 'z' }), new THREE.Matrix4().makeTranslation(b.x, b.y, depth));
  if (bosses.length) g.add(mesh(bg.build(), material, 'bosses'));
  const bpts = bolts ?? samplePolygon(offsetPolygon(ol, -(rimRadius + 0.008)), o.boltCount ?? 10).map((p) => [p.x, p.y]);
  const bh = new GeoBuilder();
  const head = boltHeadGeometry(0.006, 'flange');
  for (const [x, y] of bpts) bh.add(head, new THREE.Matrix4().makeTranslation(x, y, depth));
  g.add(mesh(bh.build(), boltMaterial, 'bolts'));
  if (side === 'left') g.children.forEach((c) => mirrorGeometryZ(c.geometry));
  g.userData = { depth, side };
  return g;
}

/**
 * Engine side cover (clutch cover, magneto cover, sprocket cover) — domed slab with bolt ring.
 * Gasket face at z = 0, dome toward +Z (side:'right') or −Z (side:'left').
 * @example const cc = caseCover({ outline: circlePoints(0.085, 40), depth: 0.035, dome: 0.02, side: 'right' });
 */
export function caseCover(o = {}) {
  const { outline = circlePoints(0.08, 40), depth = 0.03, dome = 0.018, flange = 0.009, flangeT = 0.007, side = 'right', bolts = null, material = M.castAlu, boltMaterial = M.zincBolt } = o;
  const g = grp(o.name ?? 'caseCover');
  const ol = outline.map(toV2);
  const gb = new GeoBuilder();
  gb.add(slabGeometry(ol, flangeT, { rx: 0.002, rz: 0.002, steps: 2 }));
  gb.add(slabGeometry(offsetPolygon(ol, -flange), depth, { rx: dome * 1.6, rz: dome, steps: 6, gasketCap: false }), new THREE.Matrix4().makeTranslation(0, 0, 0.0005));
  g.add(mesh(gb.build(), material, 'cover'));
  const bpts = bolts ?? samplePolygon(offsetPolygon(ol, -flange * 0.5), o.boltCount ?? 8).map((p) => [p.x, p.y]);
  const bh = new GeoBuilder();
  const head = boltHeadGeometry(0.006, 'flange');
  for (const [x, y] of bpts) bh.add(head, new THREE.Matrix4().makeTranslation(x, y, flangeT));
  g.add(mesh(bh.build(), boltMaterial, 'bolts'));
  if (side === 'left') g.children.forEach((c) => mirrorGeometryZ(c.geometry));
  return g;
}

// ═════════════════════════════════════════════════════════════════════════════
// §7  FUEL, INTAKE & EXHAUST
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Carburettor. Flow along local +X (airbox side at −X, engine side at +X), origin on the bore axis
 * at the slide. Float bowl below (−Y), slide/vacuum chamber on top (+Y), throttle pulley on +Z.
 * @param {{type?:'cv'|'pumper'|'slide', bore?:number, material?:THREE.Material}} [o]
 *   cv = constant-velocity (round vacuum dome: XR650L, NX650, DR650); pumper = flat-slide with accelerator
 *   pump (Keihin FCR on XR650R); slide = round-slide tower (Mikuni VM / Teikei on XT600).
 * @returns {THREE.Group} userData { inlet:{pos,dir,r}, outlet:{pos,dir,r} }
 * @example const carb = carburetor({ type: 'cv', bore: 0.04 }); intakeBoot(carb.userData.outlet.pos, head.userData.ports.intake[0].pos)
 */
export function carburetor(o = {}) {
  const { type = 'cv', bore = 0.04, material = M.castAlu } = o;
  const g = grp(o.name ?? 'carburetor');
  const rb = bore / 2;
  const bodyL = bore * 1.25 + 0.03;
  const body = new GeoBuilder();
  // venturi tube with visible bore
  body.add(latheGeometry([[rb, -bodyL / 2], [rb + 0.006, -bodyL / 2], [rb + 0.006, bodyL / 2], [rb, bodyL / 2], [rb, -bodyL / 2]], { segments: 32, axis: 'x', closed: true }));
  // central block around the slide
  body.add(roundedBoxGeometry(bore * 0.9 + 0.016, bore + 0.026, bore + 0.018, 3, 0.006));
  // inlet bell & outlet spigot
  const inL = 0.026, outL = 0.022;
  body.add(latheGeometry([[rb + 0.001, 0], [rb + 0.008, 0], [rb + 0.008, inL - 0.004], [rb + 0.012, inL - 0.002], [rb + 0.012, inL], [rb + 0.004, inL], [rb + 0.001, 0]], { segments: 32, axis: 'x', closed: true }), new THREE.Matrix4().makeRotationZ(Math.PI).premultiply(new THREE.Matrix4().makeTranslation(-bodyL / 2 + 0.002, 0, 0)));
  body.add(latheGeometry([[rb, 0], [rb + 0.007, 0], [rb + 0.007, outL - 0.004], [rb + 0.0095, outL - 0.002], [rb + 0.0095, outL], [rb, outL], [rb, 0]], { segments: 32, axis: 'x', closed: true }), new THREE.Matrix4().makeTranslation(bodyL / 2 - 0.002, 0, 0));
  g.add(mesh(body.build(), material, 'body'));
  const top = new GeoBuilder();
  const yTop = (bore + 0.026) / 2;
  if (type === 'cv') {
    top.add(roundedBoxGeometry(0.062, 0.012, 0.062, 2, 0.006), new THREE.Matrix4().makeTranslation(0, yTop + 0.004, 0));
    top.add(latheGeometry([[0, 0], [0.034, 0], [0.034, 0.008], [0.03, 0.018], [0.02, 0.026], [0, 0.028]], { segments: 40 }), new THREE.Matrix4().makeTranslation(0, yTop + 0.009, 0));
  } else if (type === 'pumper') {
    top.add(roundedBoxGeometry(0.05, 0.04, 0.056, 3, 0.006), new THREE.Matrix4().makeTranslation(0, yTop + 0.016, 0));
    top.add(roundedBoxGeometry(0.044, 0.006, 0.05, 2, 0.0025), new THREE.Matrix4().makeTranslation(0, yTop + 0.038, 0));
  } else {
    top.add(latheGeometry([[0, 0], [0.024, 0], [0.024, 0.04], [0.026, 0.042], [0.026, 0.05], [0.012, 0.052], [0.012, 0.058], [0.0045, 0.06], [0, 0.06]], { segments: 32 }), new THREE.Matrix4().makeTranslation(0, yTop - 0.004, 0));
  }
  g.add(mesh(top.build(), material, 'top'));
  const screws = new GeoBuilder();
  const sh = latheGeometry([[0, 0], [0.0032, 0], [0.0032, 0.0015], [0.0022, 0.0028], [0, 0.003]], { segments: 10 });
  if (type === 'cv') for (const [x, z] of [[0.026, 0.026], [0.026, -0.026], [-0.026, 0.026], [-0.026, -0.026]]) screws.add(sh, new THREE.Matrix4().makeTranslation(x, yTop + 0.01, z));
  if (type === 'pumper') for (const [x, z] of [[0.019, 0.022], [0.019, -0.022], [-0.019, 0.022], [-0.019, -0.022]]) screws.add(sh, new THREE.Matrix4().makeTranslation(x, yTop + 0.041, z));
  // float bowl
  const bowlY = -(bore + 0.026) / 2 - 0.016;
  const bowl = new GeoBuilder();
  bowl.add(roundedBoxGeometry(0.056, 0.036, 0.054, 3, 0.009), new THREE.Matrix4().makeTranslation(0, bowlY, 0));
  bowl.add(latheGeometry([[0, 0], [0.006, 0], [0.006, 0.008], [0, 0.009]], { segments: 12 }), new THREE.Matrix4().makeRotationX(Math.PI).premultiply(new THREE.Matrix4().makeTranslation(0.014, bowlY - 0.017, 0)));
  if (type === 'pumper') bowl.add(latheGeometry([[0, 0], [0.012, 0], [0.012, 0.02], [0, 0.021]], { segments: 20 }), new THREE.Matrix4().makeRotationX(Math.PI).premultiply(new THREE.Matrix4().makeTranslation(-0.016, bowlY - 0.012, 0.01)));
  g.add(mesh(bowl.build(), material, 'floatBowl'));
  for (const [x, z] of [[0.024, 0.023], [0.024, -0.023], [-0.024, 0.023], [-0.024, -0.023]]) screws.add(sh, new THREE.Matrix4().makeRotationX(Math.PI).premultiply(new THREE.Matrix4().makeTranslation(x, bowlY - 0.018, z)));
  g.add(mesh(screws.build(), M.zincBolt, 'screws'));
  // throttle pulley (+Z), choke, idle screw, fuel inlet
  const pulley = mesh(latheGeometry([[0.004, 0], [0.02, 0], [0.02, 0.003], [0.017, 0.0045], [0.017, 0.0065], [0.02, 0.008], [0.02, 0.011], [0.004, 0.011], [0.004, 0]], { segments: 32, axis: 'z', closed: true }), M.aluminum, 'throttlePulley');
  pulley.position.set(0.004, 0.006, (bore + 0.018) / 2 + 0.002);
  g.add(pulley);
  const brk = mesh(plateGeometry(roundedHull([[0, 0, 0.006], [0, 0.04, 0.008], [-0.012, 0.05, 0.007]]), 0.003, { holes: [{ x: -0.012, y: 0.05, r: 0.004 }], bevel: 0.0005 }), M.steel, 'cableBracket');
  brk.position.set(-0.02, yTop - 0.004, (bore + 0.018) / 2 + 0.004);
  g.add(brk);
  const misc = new GeoBuilder();
  misc.add(latheGeometry([[0, 0], [0.003, 0], [0.003, 0.018], [0.0035, 0.019], [0.0035, 0.02], [0, 0.021]], { segments: 10 }), new THREE.Matrix4().makeRotationZ(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(bore * 0.45, -0.004, -(bore + 0.018) / 2 + 0.004).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))));
  misc.add(cylGeo(0.0035, 0.024, { axis: 'z', seg: 12, center: false }), new THREE.Matrix4().makeTranslation(-0.012, bowlY + 0.012, -(0.054 / 2) - 0.02));
  misc.add(latheGeometry([[0, 0], [0.007, 0], [0.007, 0.012], [0, 0.013]], { segments: 16, axis: 'z' }), new THREE.Matrix4().makeTranslation(-0.018, 0.004, -(bore + 0.018) / 2 - 0.012));
  g.add(mesh(misc.build(), M.brass, 'fittings'));
  // overflow / vent hoses
  const hoses = new GeoBuilder();
  for (const z of [-0.012, 0.012]) hoses.add(sweepGeometry(circlePoints(0.0025, 8), splinePath([[0.01, bowlY - 0.018, z], [0.012, bowlY - 0.04, z + 0.004], [0.004, bowlY - 0.065, z * 1.5]], 10), { creaseAngle: 180 }));
  g.add(mesh(hoses.build(), M.greyPlastic, 'ventHoses'));
  g.userData = {
    inlet: { pos: V3(-bodyL / 2 - inL + 0.002, 0, 0), dir: V3(-1, 0, 0), r: rb + 0.012 },
    outlet: { pos: V3(bodyL / 2 + outL - 0.002, 0, 0), dir: V3(1, 0, 0), r: rb + 0.0095 },
  };
  return g;
}

/**
 * Airbox: rounded plastic box (w along X, h along Y, d along Z) with outlet boot spigot on +X,
 * filter-access lid on +Z and an optional intake snorkel on top. Centred at the origin.
 * @returns {THREE.Group} userData.outlet {pos, dir, r}
 * @example const ab = airbox({ w: 0.3, h: 0.24, d: 0.2 });
 */
export function airbox(o = {}) {
  const { w = 0.3, h = 0.24, d = 0.2, r = 0.03, outletDia = 0.07, snorkel = true, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'airbox');
  g.add(roundedBox(w, h, d, r, { material, name: 'box' }));
  const lid = roundedBox(w * 0.7, h * 0.7, 0.01, 0.004, { material, name: 'lid' });
  lid.position.z = d / 2 + 0.004;
  g.add(lid);
  const ls = new GeoBuilder();
  for (const [x, y] of [[0.32, 0.32], [-0.32, 0.32], [0.32, -0.32], [-0.32, -0.32]]) ls.add(latheGeometry([[0, 0], [0.005, 0], [0.005, 0.002], [0.003, 0.004], [0, 0.0042]], { segments: 10, axis: 'z' }), new THREE.Matrix4().makeTranslation(x * w, y * h, d / 2 + 0.009));
  g.add(mesh(ls.build(), M.zincBolt, 'lidScrews'));
  const ro = outletDia / 2;
  const out = mesh(latheGeometry([[ro - 0.003, -0.01], [ro + 0.008, -0.01], [ro + 0.008, 0], [ro + 0.003, 0.004], [ro + 0.003, 0.04], [ro + 0.006, 0.043], [ro + 0.006, 0.05], [ro - 0.003, 0.05], [ro - 0.003, -0.01]], { segments: 32, axis: 'x', closed: true }), M.rubber, 'outletBoot');
  out.position.set(w / 2, h * 0.12, 0);
  g.add(out);
  if (snorkel) {
    const sn = mesh(loftGeometry([{ pos: [-w * 0.1, h / 2 - 0.01, 0], w: 0.09, h: 0.04, n: 4 }, { pos: [w * 0.05, h / 2 + 0.02, 0], w: 0.09, h: 0.035, n: 4 }, { pos: [w * 0.22, h / 2 + 0.028, 0], w: 0.085, h: 0.03, n: 4 }], { caps: 'flat', samples: 10 }), material, 'snorkel');
    g.add(sn);
  }
  g.userData = { outlet: { pos: V3(w / 2 + 0.05, h * 0.12, 0), dir: V3(1, 0, 0), r: ro } };
  return g;
}

/**
 * Rubber intake boot (carb ↔ head or airbox ↔ carb) between two points, with bellows ribs and band clamps.
 * @param {number[]|THREE.Vector3} from @param {number[]|THREE.Vector3} to
 * @param {{r?:number, rEnd?:number, ribs?:number, clamps?:boolean, via?:Array<number[]>, material?:THREE.Material}} [o]
 * @example const boot = intakeBoot([0,0,0], [0.07,0.02,0], { r: 0.026 });
 */
export function intakeBoot(from, to, o = {}) {
  const { r = 0.026, rEnd = r, ribs = 3, clamps = true, via = [], material = M.rubber } = o;
  const g = grp(o.name ?? 'intakeBoot');
  const pts = splinePath([from, ...via, to], Math.max(36, sg(36, 12)));
  const sc = (t) => (lerp(r, rEnd, t) / r) * (1 + (t > 0.2 && t < 0.8 ? 0.08 * Math.pow(Math.sin(((t - 0.2) / 0.6) * Math.PI * ribs), 2) : 0) + (t < 0.12 || t > 0.88 ? 0.05 : 0));
  g.add(mesh(sweepGeometry(circlePoints(r, 28), pts, { scale: sc, hollow: 0.004, creaseAngle: 180 }), material, 'boot'));
  if (clamps) {
    const cg = new GeoBuilder();
    const { T } = pathFrames(pts);
    for (const [i, rr] of [[1, r * 1.06], [pts.length - 2, rEnd * 1.06]]) {
      const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), T[i]);
      const m = new THREE.Matrix4().compose(pts[i], q, V3(1, 1, 1));
      cg.add(clampGeometry(rr, 0.009), m);
    }
    g.add(mesh(cg.build(), M.stainless, 'clamps'));
  }
  return g;
}

/** band clamp ring (axis Z) of inner radius r with screw housing at +Y */
function clampGeometry(r, width = 0.01) {
  const gb = new GeoBuilder();
  gb.add(cylGeo(r + 0.0012, width, { rIn: r, axis: 'z', seg: 32 }));
  gb.add(roundedBoxGeometry(0.014, 0.007, width * 1.1, 2, 0.002), new THREE.Matrix4().makeTranslation(0, r + 0.0035, 0));
  gb.add(hexGeo(0.007, 0.006, { axis: 'x' }), new THREE.Matrix4().makeTranslation(0.01, r + 0.0035, 0));
  return gb.build();
}

const TINT = [[0, '#d9a441'], [0.06, '#c98a3a'], [0.13, '#8a4a6a'], [0.2, '#4a5aa8'], [0.3, '#5a78b8'], [0.45, '#8a95a8'], [0.65, '#b7b9bd'], [1, '#c4c5c8']].map(([t, c]) => [t, new THREE.Color(c)]);
function tintAt(t, scale = 1) {
  t = clamp(t / scale, 0, 1);
  for (let i = 1; i < TINT.length; i++) if (t <= TINT[i][0]) { const [t0, c0] = TINT[i - 1], [t1, c1] = TINT[i]; return c0.clone().lerp(c1, (t - t0) / (t1 - t0)); }
  return TINT[TINT.length - 1][1].clone();
}

/**
 * Exhaust header pipe with radiused bends, optional heat-tint (gold → purple → blue → steel from the port),
 * and a port flange at the start. Points = virtual corner points starting at the exhaust port.
 * @param {Array<number[]|THREE.Vector3>} points
 * @param {number} [r=0.019]
 * @param {{bendRadius?:number, tint?:boolean, tintLength?:number, flange?:boolean, material?:THREE.Material}} [o]
 *   tint uses vertex colours on a polished-stainless material; tintLength = fraction of the pipe that is coloured.
 * @returns {THREE.Group} children pipe, flange; userData.path
 * @example const h = headerPipe([ports.exhaust[0].pos, [0.35,0.42,0.05], [0.2,0.3,0.12], [-0.1,0.45,0.13]], 0.019, { tint: true });
 */
export function headerPipe(points, r = 0.019, o = {}) {
  const { bendRadius = r * 3.2, tint = true, tintLength = 0.55, flange = true, material = null } = o;
  const g = grp(o.name ?? 'headerPipe');
  const pts = bentPath(points, bendRadius, { maxSegLength: tint ? 0.025 : 0 });
  const L = pathLength(pts);
  let acc = 0;
  const cols = tint ? pts.map((p, i) => { if (i) acc += p.distanceTo(pts[i - 1]); return tintAt(acc / L, tintLength); }) : null;
  const mat = material ?? (tint ? libMat('headerTint', () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 0.22 })) : M.stainless);
  const pipe = mesh(sweepGeometry(circlePoints(r, sg(20, 8)), pts, { hollow: 0.0015, colors: cols, creaseAngle: 180 }), mat, 'pipe');
  pipe.userData.path = pts;
  g.add(pipe);
  if (flange) {
    const d = pts[1].clone().sub(pts[0]).normalize();
    const fl = plateGeometry(roundedHull([[-r - 0.016, 0, 0.008], [r + 0.016, 0, 0.008], [0, 0, r + 0.005]]), 0.006, { holes: [circlePoints(r + 0.0005, 24), { x: -r - 0.016, y: 0, r: 0.0042 }, { x: r + 0.016, y: 0, r: 0.0042 }], bevel: 0.001 });
    const f = mesh(fl, M.stainless, 'flange');
    f.position.copy(pts[0]).addScaledVector(d, 0.012);
    f.quaternion.setFromUnitVectors(V3(0, 0, 1), d);
    g.add(f);
    const col = mesh(cylGeo(r + 0.004, 0.012, { rIn: r, axis: 'z', seg: 24, ch: 0.001, center: false }), M.stainless, 'collar');
    col.position.copy(pts[0]); col.quaternion.copy(f.quaternion);
    g.add(col);
  }
  g.userData = { path: pts, length: L };
  return g;
}

/**
 * Silencer / muffler along X: inlet cone at +X (front), outlet end cap at −X (rear). Centred on the body.
 * @param {{length?:number, dia?:number, shape?:'round'|'oval', endCap?:'cone'|'flat'|'dome', sparkArrestor?:boolean, inletDia?:number,
 *   outletDia?:number, material?:THREE.Material, capMaterial?:THREE.Material, bracket?:boolean, heatShield?:boolean}} [o]
 * @returns {THREE.Group} userData { inlet:{pos,dir}, outlet:{pos,dir}, length }
 * @example const m = muffler({ length: 0.48, dia: 0.115, shape: 'oval', endCap: 'cone', sparkArrestor: true });
 */
export function muffler(o = {}) {
  const { length = 0.45, dia = 0.11, shape = 'round', endCap = 'cone', sparkArrestor = true, inletDia = 0.042, outletDia = 0.032, material = M.aluminum, capMaterial = M.castAlu, bracket = true, heatShield = false } = o;
  const g = grp(o.name ?? 'muffler');
  const L = length / 2, H = dia, W = shape === 'oval' ? dia * 0.72 : dia;
  const n = shape === 'oval' ? 2.2 : 2;
  const sec = (x, s = 1) => ({ pos: [x, 0, 0], w: W * s, h: H * s, n });
  g.add(mesh(loftGeometry([sec(L), sec(L * 0.3), sec(-L * 0.3), sec(-L)], { caps: 'none', samples: 6, ring: sg(40, 16) }), material, 'body'));
  // front cone + inlet stub
  const coneL = dia * 0.55;
  const ri = inletDia / 2;
  const cone = loftGeometry([sec(L), { pos: [L + coneL * 0.5, 0, 0], w: W * 0.66, h: H * 0.66, n }, { pos: [L + coneL, 0, 0], w: ri * 2 + 0.006, h: ri * 2 + 0.006, n: 2 }], { caps: 'none', samples: 8, ring: sg(40, 16) });
  g.add(mesh(cone, capMaterial, 'frontCap'));
  const inlet = mesh(cylGeo(ri, 0.06, { rIn: ri - 0.0015, axis: 'x', seg: 24, center: false }), M.stainless, 'inletPipe');
  inlet.position.x = L + coneL - 0.01;
  g.add(inlet);
  // rear cap
  let rearX = -L;
  if (endCap === 'cone') {
    g.add(mesh(loftGeometry([sec(-L), { pos: [-L - dia * 0.25, 0, 0], w: W * 0.72, h: H * 0.72, n }, { pos: [-L - dia * 0.42, 0, 0], w: outletDia + 0.01, h: outletDia + 0.01, n: 2 }], { caps: 'none', samples: 8, ring: sg(40, 16) }), capMaterial, 'rearCap'));
    rearX = -L - dia * 0.42;
  } else if (endCap === 'dome') {
    g.add(mesh(loftGeometry([sec(-L), sec(-L - 0.004)], { caps: 'round', capLength: [0, dia * 0.18], samples: 2, ring: sg(40, 16) }), capMaterial, 'rearCap'));
    rearX = -L - dia * 0.15;
  } else {
    const cap = mesh(loftGeometry([sec(-L, 1.02), sec(-L - 0.012, 1.02)], { caps: 'flat', samples: 2, ring: sg(40, 16) }), capMaterial, 'rearCap');
    g.add(cap);
    rearX = -L - 0.012;
  }
  // outlet tube & spark arrestor
  const out = mesh(cylGeo(outletDia / 2, 0.05, { rIn: outletDia / 2 - 0.0015, axis: 'x', seg: 24, center: false }), M.stainless, 'outletPipe');
  out.position.x = rearX - 0.03;
  g.add(out);
  if (sparkArrestor) {
    const sa = new GeoBuilder();
    sa.add(cylGeo(outletDia / 2 + 0.004, 0.014, { rIn: outletDia / 2, axis: 'x', seg: 24, ch: 0.001 }), new THREE.Matrix4().makeTranslation(rearX - 0.006, 0, 0));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; sa.add(hexGeo(0.007, 0.004, { axis: 'x' }), new THREE.Matrix4().makeTranslation(rearX - 0.014, (outletDia / 2 + 0.008) * Math.cos(a), (outletDia / 2 + 0.008) * Math.sin(a))); }
    g.add(mesh(sa.build(), M.stainless, 'sparkArrestor'));
  }
  // rivet rings at both seams
  const rv = new GeoBuilder();
  const rivet = latheGeometry([[0, 0], [0.0025, 0], [0.002, 0.0012], [0, 0.0016]], { segments: 8 });
  const ring2 = sectionRing({ w: W, h: H, n }, 18);
  for (const x of [L - 0.008, -L + 0.008]) for (const q of ring2) {
    const nrm = V3(0, q.y / (H / 2) ** 2, q.x / (W / 2) ** 2).normalize();
    rv.add(rivet, new THREE.Matrix4().compose(V3(x, q.y, q.x), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), nrm), V3(1, 1, 1)));
  }
  g.add(mesh(rv.build(), M.stainless, 'rivets'));
  if (bracket) {
    const br = mesh(plateGeometry(roundedHull([[-0.025, 0, 0.012], [0.025, 0, 0.012], [0, 0.045, 0.012]]), 0.005, { holes: [{ x: 0, y: 0.045, r: 0.0045 }], bevel: 0.001 }), capMaterial, 'bracket');
    br.position.set(-L * 0.35, H / 2 - 0.006, 0);
    g.add(br);
  }
  if (heatShield) {
    const hs = mesh(shellGeometry([[L * 0.8, 0, 0], [0, 0, 0], [-L * 0.6, 0, 0]], { width: H * 0.9, crown: W * 0.25, thickness: 0.0015, lip: 0.004, center: [0, 0, -1], samples: 10 }), M.blackSteel, 'heatShield');
    hs.position.z = W / 2 - W * 0.22;
    g.add(hs);
  }
  g.userData = { inlet: { pos: V3(L + coneL + 0.05, 0, 0), dir: V3(1, 0, 0) }, outlet: { pos: V3(rearX - 0.03, 0, 0), dir: V3(-1, 0, 0) }, length };
  return g;
}

/**
 * Exhaust / band clamp around a pipe of diameter `dia` (axis Z, centred) with bolt lug at +Y.
 * @example const c = exhaustClamp({ dia: 0.045 });
 */
export function exhaustClamp(o = {}) {
  const { dia = 0.042, width = 0.012, material = M.stainless } = o;
  const g = grp(o.name ?? 'exhaustClamp');
  const r = dia / 2;
  const gb = new GeoBuilder().add(cylGeo(r + 0.0018, width, { rIn: r, axis: 'z', seg: 36, ch: 0.0004 }));
  for (const s of [-1, 1]) gb.add(roundedBoxGeometry(0.004, 0.014, width, 1, 0.001), new THREE.Matrix4().makeTranslation(s * 0.004, r + 0.007, 0));
  g.add(mesh(gb.build(), material, 'band'));
  const b = new GeoBuilder();
  b.add(cylGeo(0.003, 0.026, { axis: 'x', seg: 10 }), new THREE.Matrix4().makeTranslation(0, r + 0.009, 0));
  b.add(hexGeo(0.009, 0.005, { axis: 'x' }), new THREE.Matrix4().makeTranslation(0.0115, r + 0.009, 0));
  b.add(hexGeo(0.009, 0.006, { axis: 'x' }), new THREE.Matrix4().makeTranslation(-0.0115, r + 0.009, 0));
  g.add(mesh(b.build(), M.zincBolt, 'bolt'));
  return g;
}

/**
 * Rubber hose along a smooth path with optional worm clamps at both ends.
 * @example const h = hose([[0,0,0],[0.05,-0.08,0.02],[0.1,-0.1,0.05]], 0.009, { clamps: true });
 */
export function hose(points, r = 0.008, o = {}) {
  const { material = M.rubber, clamps = true, clampMaterial = M.stainless } = o;
  const g = grp(o.name ?? 'hose');
  const pts = splinePath(points, o.segments ?? null);
  g.add(mesh(sweepGeometry(circlePoints(r, sg(16, 6)), pts, { hollow: r * 0.35, creaseAngle: 180 }), material, 'hose'));
  if (clamps) {
    const { T } = pathFrames(pts);
    const cg = new GeoBuilder();
    const n = pts.length;
    for (const i of [0, n - 1]) {
      const j = i === 0 ? Math.min(1, n - 1) : Math.max(0, n - 2);
      const p = pts[i].clone().lerp(pts[j], 0.6);
      cg.add(clampGeometry(r * 1.02, 0.008), new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), T[i]), V3(1, 1, 1)));
    }
    g.add(mesh(cg.build(), clampMaterial, 'clamps'));
  }
  g.userData.path = pts;
  return g;
}

/**
 * Fuel tap / petcock. Origin = top of the mounting flange (tank underside), body hangs −Y,
 * ON/OFF/RES lever on +Z, fuel outlet spigot pointing −Y.
 * @example const pc = fuelTap(); pc.position.set(0.7, 0.92, -0.08);
 */
export function fuelTap(o = {}) {
  const { material = M.castAlu } = o;
  const g = grp(o.name ?? 'fuelTap');
  const fl = plateGeometry(roundedHull([[-0.018, 0, 0.006], [0.018, 0, 0.006]]), 0.004, { holes: [{ x: -0.018, y: 0, r: 0.0025 }, { x: 0.018, y: 0, r: 0.0025 }], bevel: 0.0008 });
  plateToY(fl); fl.translate(0, -0.002, 0);
  const body = new GeoBuilder().add(fl);
  body.add(roundedBoxGeometry(0.024, 0.03, 0.022, 3, 0.005), new THREE.Matrix4().makeTranslation(0, -0.019, 0));
  body.add(latheGeometry([[0, 0], [0.008, 0], [0.008, 0.008], [0, 0.009]], { segments: 20, axis: 'z' }), new THREE.Matrix4().makeTranslation(0, -0.02, 0.01));
  g.add(mesh(body.build(), material, 'body'));
  const lever = mesh(plateGeometry(roundedHull([[0, 0, 0.007], [0, -0.022, 0.0045]]), 0.004, { bevel: 0.001 }), M.blackPlastic, 'lever');
  lever.position.set(0, -0.02, 0.021);
  g.add(lever);
  const sp = mesh(latheGeometry([[0.0022, 0], [0.004, 0], [0.004, 0.012], [0.0048, 0.014], [0.004, 0.016], [0.004, 0.02], [0.0022, 0.02], [0.0022, 0]], { segments: 14, closed: true }), M.brass, 'spigot');
  sp.rotation.x = Math.PI; sp.position.set(0.006, -0.032, 0);
  g.add(sp);
  const sc = new GeoBuilder();
  for (const x of [-0.018, 0.018]) sc.add(latheGeometry([[0, 0], [0.0035, 0], [0.0035, 0.002], [0.002, 0.003], [0, 0.003]], { segments: 10 }), new THREE.Matrix4().makeRotationX(Math.PI).premultiply(new THREE.Matrix4().makeTranslation(x, -0.004, 0)));
  g.add(mesh(sc.build(), M.zincBolt, 'screws'));
  g.userData.outlet = V3(0.006, -0.052, 0);
  return g;
}
/** Alias. */
export const petcock = fuelTap;

// ═════════════════════════════════════════════════════════════════════════════
// §8  SUSPENSION & STEERING
// ═════════════════════════════════════════════════════════════════════════════

// Leading-axle clamp: front face of its cap ahead of the axle centre.
const CLAMP_REACH = 0.03;

/**
 * Split axle clamp on the front of a fork slider (leg axis = Y through x = 0): a cast bracket from the leg to the
 * axle centre and a separate cap ahead of it, with a 1.6 mm gap between them that the two studs close.
 */
function leadingAxleClamp(offset, r, legRadius) {
  const gap = 0.0008, hh = 0.038, thickness = 0.05, a0 = Math.acos(gap / r), n = sg(16, 8);
  const gb = new GeoBuilder();
  const arc = (from, to) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return V2(offset + r * Math.cos(a), r * Math.sin(a)); });
  const x1 = offset + gap, x2 = offset + CLAMP_REACH;
  gb.add(plateGeometry([V2(x1, -hh), V2(x2 - 0.009, -hh), V2(x2, -hh + 0.008), V2(x2, hh - 0.008), V2(x2 - 0.009, hh), V2(x1, hh), ...arc(a0, -a0)], thickness, { bevel: 0.0007 }));
  // The bracket reaches the axle only when the leg stands behind it; otherwise the slider itself is the rear half.
  if (offset > r + 0.002) gb.add(plateGeometry([V2(offset - gap, hh), V2(legRadius * 0.4, hh + 0.022), V2(0, hh + 0.022), V2(0, -hh - 0.006), V2(offset - gap, -hh), ...arc(-Math.PI + a0, -Math.PI - a0)], thickness * 0.94, { bevel: 0.0007 }));
  return gb.build();
}

/**
 * Telescopic fork leg. Origin = AXLE centre; leg axis = local +Y (tilt it by the rake yourself).
 * Conventional (default): chrome stanchion (innerDia) slides in a cast slider (outerDia) at the bottom.
 * usd:true: big outer tube at the top, chrome inner tube + axle bracket at the bottom.
 * The two halves are exposed separately so they can be parented to different rig nodes
 * (stanchion → steer, slider → forkSlider):  leg.stanchion (Group), leg.slider (Group), leg.gaiter.
 * setCompression(c) moves the stanchion group down by c (in leg space) and squashes the gaiter.
 * @param {{innerDia?:number, outerDia?:number, length?:number, sliderLength?:number, axleOffset?:number, axleDia?:number, axleDrop?:number,
 *   gaiter?:boolean, usd?:boolean, caliperLugs?:boolean, side?:'left'|'right', tubeMaterial?:THREE.Material, sliderMaterial?:THREE.Material, capMaterial?:THREE.Material}} [o]
 *   length = axle centre → top of fork tube at full extension. axleOffset: axle ahead (+X) of the leg axis.
 *   axleDrop: leading-axle leg, conventional fork only: the slider runs this far below the axle and holds it in a
 *   split clamp on its front face (0: the leg ends in a lug on the axle).
 *   caliperLugs: twin caliper-mount ears on the rear of the slider, on the `side` the disc is.
 * @returns {THREE.Group} userData { axle:Vector3, topY, travelMax }
 * @example const fl = forkLeg({ innerDia: 0.043, outerDia: 0.056, length: 0.92, gaiter: true, caliperLugs: true, side: 'left' });
 */
export function forkLeg(o = {}) {
  const { innerDia = 0.043, outerDia = 0.056, length = 0.9, sliderLength = 0.45, axleOffset = 0, axleDia = 0.017, gaiter = false, usd = false, caliperLugs = false, side = 'left', axleDrop = 0, tubeMaterial = M.forkTube, sliderMaterial = M.castAlu, capMaterial = M.anodizedBlack } = o;
  const g = grp(o.name ?? 'forkLeg');
  const stan = grp('stanchion'), sl = grp('slider');
  g.add(stan, sl);
  const ri = innerDia / 2, ro = outerDia / 2;
  const zs = side === 'left' ? -1 : 1;
  if (!usd) {
    // slider (cast) from below the axle up to sliderLength
    const foot = axleDrop > 0 ? [[0, -axleDrop], [ro * 0.86, -axleDrop], [ro * 0.94, -axleDrop + 0.0025], [ro * 0.94, -axleDrop + 0.01]] : [[0, -0.035], [ro * 0.82, -0.035], [ro * 0.92, -0.02]];
    const sp = [...foot, [ro * 0.94, 0.06], [ro, 0.12], [ro, sliderLength - 0.012], [ro + 0.0015, sliderLength - 0.008], [ro + 0.0015, sliderLength], [ri + 0.003, sliderLength], [ri + 0.003, sliderLength - 0.03], [0, sliderLength - 0.03]];
    sl.add(mesh(latheGeometry(sp, { segments: sg(36, 12), creaseAngle: 45 }), sliderMaterial, 'sliderTube'));
    const seal = mesh(latheGeometry([[ri, sliderLength], [ro + 0.001, sliderLength], [ro, sliderLength + 0.008], [ri + 0.003, sliderLength + 0.014], [ri, sliderLength + 0.014], [ri, sliderLength]], { segments: sg(32, 12), closed: true }), M.rubber, 'dustSeal');
    sl.add(seal);
    // axle lug
    const lug = new GeoBuilder();
    if (axleDrop > 0) lug.add(leadingAxleClamp(axleOffset, axleDia / 2, ro));
    else {
      lug.add(cylGeo(0.021, 0.05, { rIn: axleDia / 2, axis: 'z', seg: 28, ch: 0.002 }), new THREE.Matrix4().makeTranslation(axleOffset, 0, 0));
      lug.add(roundedBoxGeometry(Math.abs(axleOffset) + 0.03, 0.05, 0.042, 2, 0.008), new THREE.Matrix4().makeTranslation(axleOffset / 2, 0.012, 0));
    }
    if (caliperLugs) for (const y of [0.025, 0.105]) lug.add(plateGeometry(roundedHull([[0, 0, 0.012], [-ro - 0.022, 0, 0.011]]), 0.014, { holes: [{ x: -ro - 0.022, y: 0, r: 0.005 }], bevel: 0.002 }), new THREE.Matrix4().makeTranslation(0, y, zs * 0.008));
    sl.add(mesh(lug.build(), sliderMaterial, 'axleLug'));
    const pb = new GeoBuilder();
    if (axleDrop > 0) {
      const head = boltHeadGeometry(0.008, 'flange'), fwd = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI / 2);
      for (const y of [-0.027, 0.027]) pb.add(head, new THREE.Matrix4().compose(V3(axleOffset + CLAMP_REACH, y, 0), fwd, V3(1, 1, 1)));
      pb.add(boltHeadGeometry(0.012, 'hex'), new THREE.Matrix4().compose(V3(0, -axleDrop, 0), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), V3(1, 1, 1)));
    } else for (const y of [-0.01, 0.012]) pb.add(boltHeadGeometry(0.008, 'flange'), new THREE.Matrix4().compose(V3(axleOffset - 0.018, y, -zs * 0.02), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), -Math.PI / 2), V3(1, 1, 1)));
    sl.add(mesh(pb.build(), M.zincBolt, 'pinchBolts'));
    // stanchion
    const y0 = sliderLength - 0.16;
    stan.add(mesh(latheGeometry([[0, y0], [ri, y0], [ri, length - 0.012], [ri - 0.0012, length - 0.01], [0, length - 0.01]], { segments: sg(36, 12) }), tubeMaterial, 'tube'));
  } else {
    // USD: inner (chrome) tube at the bottom attached to the axle bracket; big outer tube on top
    const sp = [[0, -0.03], [ri + 0.006, -0.03], [ri + 0.008, 0.04], [ri + 0.003, 0.05], [0, 0.05]];
    sl.add(mesh(latheGeometry(sp, { segments: sg(32, 12) }), sliderMaterial, 'axleBracket'));
    sl.add(mesh(latheGeometry([[0, 0.04], [ri, 0.04], [ri, sliderLength], [0, sliderLength]], { segments: sg(36, 12) }), tubeMaterial, 'innerTube'));
    const lug = new GeoBuilder().add(cylGeo(0.02, 0.05, { rIn: axleDia / 2, axis: 'z', seg: 28, ch: 0.002 }), new THREE.Matrix4().makeTranslation(axleOffset, 0, 0));
    sl.add(mesh(lug.build(), sliderMaterial, 'axleLug'));
    const y0 = sliderLength - 0.12;
    stan.add(mesh(latheGeometry([[ri + 0.002, y0], [ro, y0 + 0.004], [ro, length - 0.012], [ro - 0.002, length - 0.01], [0, length - 0.01], [0, y0 + 0.02], [ri + 0.002, y0 + 0.02], [ri + 0.002, y0]], { segments: sg(36, 12), closed: true }), capMaterial === M.anodizedBlack ? M.anodizedGold : capMaterial, 'outerTube'));
  }
  // fork cap
  const capR = (usd ? ro : ri) - 0.001;
  const cap = new GeoBuilder();
  cap.add(latheGeometry([[0, 0], [capR, 0], [capR, 0.008], [capR * 0.75, 0.01], [0, 0.01]], { segments: 28 }), new THREE.Matrix4().makeTranslation(0, length - 0.01, 0));
  cap.add(hexGeo(capR * 1.2, 0.006, { axis: 'y', center: false }), new THREE.Matrix4().makeTranslation(0, length, 0));
  stan.add(mesh(cap.build(), capMaterial, 'cap'));
  let gaiterMesh = null;
  const gBot = sliderLength + 0.012, gTop = Math.min(length - 0.22, gBot + 0.3);
  if (gaiter && !usd) {
    const ribs = 14, pr = [[ri + 0.0005, gBot], [ro + 0.002, gBot]];
    for (let i = 0; i < ribs; i++) { const y = gBot + 0.02 + ((gTop - gBot - 0.04) * (i + 0.5)) / ribs; pr.push([ro + 0.008, y - 0.004], [ro + 0.008, y + 0.0005], [ro + 0.0015, y + 0.004]); }
    pr.push([ri + 0.004, gTop - 0.008], [ri + 0.003, gTop], [ri + 0.0005, gTop], [ri + 0.0005, gBot]);
    gaiterMesh = mesh(latheGeometry(pr, { segments: sg(32, 12), closed: true, creaseAngle: 60 }), M.rubber, 'gaiter');
    gaiterMesh.geometry.translate(0, -gBot, 0);
    gaiterMesh.position.y = gBot;
    g.add(gaiterMesh);
  }
  g.stanchion = stan; g.slider = sl; g.gaiter = gaiterMesh;
  g.setCompression = (c) => {
    stan.position.y = -c;
    if (gaiterMesh) gaiterMesh.scale.y = Math.max(0.2, (gTop - gBot - c) / (gTop - gBot));
    return g;
  };
  g.userData = { axle: V3(axleOffset, 0, 0), topY: length, travelMax: sliderLength - 0.2 };
  return g;
}

/**
 * Triple clamp (top or bottom yoke). Origin = on the steering axis at the clamp's mid-thickness;
 * steering axis = local Y; fork tubes at x = offset (ahead of the stem), z = ±spacing/2.
 * Top clamp: handlebar risers at x = barX, z = ±barMountSpacing/2 (userData.barCenter = centre of the bar).
 * Bottom clamp: includes the steering stem going up to `stemLength`.
 * @param {{spacing?:number, offset?:number, tubeDia?:number, thickness?:number, stemDia?:number, kind?:'top'|'bottom',
 *   barMounts?:boolean, barMountSpacing?:number, barX?:number, riserHeight?:number, barDia?:number, stemLength?:number, material?:THREE.Material}} [o]
 * @returns {THREE.Group} userData { barCenter, forkCenters:[Vector3,Vector3] }
 * @example const top = tripleClamp({ kind: 'top', spacing: 0.2, offset: 0.03, tubeDia: 0.043 });
 */
export function tripleClamp(o = {}) {
  const { spacing = 0.2, offset = 0.03, tubeDia = 0.043, kind = 'top', stemDia = 0.03, barMounts = kind === 'top', barMountSpacing = 0.09, barX = -0.005, riserHeight = 0.03, barDia = 0.0222, stemLength = 0.18, material = M.castAlu } = o;
  const thickness = o.thickness ?? (kind === 'top' ? 0.022 : 0.04);
  const g = grp(o.name ?? `tripleClamp_${kind}`);
  const rt = tubeDia / 2;
  const s2 = spacing / 2;
  const boss = rt + (kind === 'top' ? 0.009 : 0.011);
  // 2D outline in (x, -z)
  const outline = roundedHull([[0, 0, stemDia / 2 + 0.014], [offset, s2, boss], [offset, -s2, boss], [offset - rt - 0.009, s2, 0.011], [offset - rt - 0.009, -s2, 0.011], [-0.012, s2 - 0.015, 0.012], [-0.012, -s2 + 0.015, 0.012]]);
  const holes = [circlePoints(stemDia / 2, 28), circlePoints(rt, 36, offset, s2), circlePoints(rt, 36, offset, -s2)];
  // lightening pockets
  if (kind === 'bottom') for (const s of [-1, 1]) holes.push(filletPolygon([[offset * 0.1, s * 0.035], [offset * 0.1, s * (s2 - boss - 0.008)], [-0.008, s * (s2 - boss - 0.008)], [-0.012, s * 0.035]].map(toV2), 0.006, 3));
  const pg = plateGeometry(outline, thickness, { holes, bevel: 0.002, bevelSegments: 2 });
  plateToY(pg);
  g.add(mesh(pg, material, 'clamp'));
  // pinch bolts behind each fork bore
  const bg = new GeoBuilder();
  const head = boltHeadGeometry(0.008, 'allen');
  const ys = kind === 'top' ? [0] : [-thickness * 0.25, thickness * 0.25];
  for (const s of [-1, 1]) for (const y of ys) bg.add(head, new THREE.Matrix4().compose(V3(offset - rt - 0.009, y, s * (s2 + 0.0105)), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), s > 0 ? 0 : Math.PI), V3(1, 1, 1)));
  if (kind === 'top') {
    bg.add(hexGeo(0.032, 0.012, { axis: 'y', hole: 0, center: false }), new THREE.Matrix4().makeTranslation(0, thickness / 2, 0));
  }
  g.add(mesh(bg.build(), M.zincBolt, 'bolts'));
  const ud = { forkCenters: [V3(offset, 0, -s2), V3(offset, 0, s2)], barCenter: null };
  if (kind === 'top' && barMounts) {
    const rg = new GeoBuilder();
    const by = thickness / 2 + riserHeight + barDia / 2;
    for (const s of [-1, 1]) {
      rg.add(latheGeometry([[0, 0], [0.016, 0], [0.016, riserHeight - 0.004], [0.014, riserHeight], [0, riserHeight]], { segments: 24 }), new THREE.Matrix4().makeTranslation(barX, thickness / 2, s * barMountSpacing / 2));
      rg.add(cylGeo(barDia / 2 + 0.007, 0.034, { rIn: barDia / 2, axis: 'z', seg: 24, ch: 0.002 }), new THREE.Matrix4().makeTranslation(barX, by, s * barMountSpacing / 2));
    }
    g.add(mesh(rg.build(), material, 'barMounts'));
    const cb = new GeoBuilder();
    for (const s of [-1, 1]) for (const dx of [-0.011, 0.011]) cb.add(head, new THREE.Matrix4().compose(V3(barX + dx, by + barDia / 2 + 0.006, s * barMountSpacing / 2), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -Math.PI / 2), V3(1, 1, 1)));
    g.add(mesh(cb.build(), M.zincBolt, 'capBolts'));
    ud.barCenter = V3(barX, by, 0);
  }
  if (kind === 'bottom' && stemLength > 0) {
    const st = steeringStem({ length: stemLength, dia: stemDia });
    st.position.y = thickness / 2;
    g.add(st);
  }
  g.userData = ud;
  return g;
}

/**
 * Steering stem along +Y from y = 0 with bearing race at the bottom and top nut.
 * @example const s = steeringStem({ length: 0.2, dia: 0.03 });
 */
export function steeringStem(o = {}) {
  const { length = 0.2, dia = 0.03, material = M.steel } = o;
  const g = grp(o.name ?? 'steeringStem');
  const r = dia / 2;
  g.add(mesh(latheGeometry([[r * 0.6, 0], [r, 0], [r, length - 0.03], [r * 0.85, length - 0.028], [r * 0.85, length], [r * 0.6, length], [r * 0.6, 0]], { segments: 24, closed: true }), material, 'stem'));
  const b = new GeoBuilder();
  b.add(cylGeo(r + 0.012, 0.012, { rIn: r, seg: 28, center: false }), new THREE.Matrix4().makeTranslation(0, 0.002, 0));
  b.add(cylGeo(r + 0.012, 0.012, { rIn: r, seg: 28, center: false }), new THREE.Matrix4().makeTranslation(0, length - 0.06, 0));
  g.add(mesh(b.build(), M.stainless, 'bearings'));
  const nut = mesh(latheGeometry([[r * 0.85, 0], [r + 0.009, 0], [r + 0.009, 0.008], [r * 0.85, 0.008], [r * 0.85, 0]], { segments: 24, closed: true }), M.darkSteel, 'adjustNut');
  nut.position.y = length - 0.045;
  g.add(nut);
  return g;
}

/**
 * Rear shock absorber along +Y: lower eye (clevis on the shaft) at the origin, upper eye (on the body) at y = length.
 * setLength(l) moves the upper half and compresses the spring. Eyes' pivot axes along Z.
 * @param {{length?:number, bodyDia?:number, springDia?:number, wire?:number, coils?:number, reservoir?:'piggyback'|'remote'|'none',
 *   springColor?:string|number, springMaterial?:THREE.Material, bodyMaterial?:THREE.Material, eyeDia?:number}} [o]
 *   springDia = MEAN coil diameter.
 * @returns {THREE.Group} children lower, upper, spring; .setLength(l); userData { length, minLength }
 * @example const sh = shock({ length: 0.42, reservoir: 'piggyback', springColor: '#d4a640' }); sh.setLength(0.38);
 */
export function shock(o = {}) {
  const { length = 0.42, bodyDia = 0.046, springDia = 0.072, wire = 0.0105, coils = 9, reservoir = 'piggyback', springColor = '#c9a227', bodyMaterial = M.anodizedBlack, eyeDia = 0.012 } = o;
  const springMat = o.springMaterial ?? powder(springColor, { roughness: 0.3 });
  const g = grp(o.name ?? 'shock');
  const lower = grp('lower'), upper = grp('upper');
  g.add(lower, upper);
  const rb = bodyDia / 2;
  // lower: clevis + shaft + spring perch
  const lo = new GeoBuilder();
  lo.add(cylGeo(0.016, 0.03, { rIn: eyeDia / 2, axis: 'z', seg: 28, ch: 0.002 }));
  lo.add(roundedBoxGeometry(0.028, 0.034, 0.03, 2, 0.006), new THREE.Matrix4().makeTranslation(0, 0.024, 0));
  const perchY = 0.05;
  lo.add(latheGeometry([[0.006, 0], [springDia / 2 + wire, 0], [springDia / 2 + wire + 0.002, 0.004], [springDia / 2 - 0.004, 0.008], [0.012, 0.012], [0.006, 0.012], [0.006, 0]], { segments: 36, closed: true }), new THREE.Matrix4().makeTranslation(0, perchY - 0.008, 0));
  lower.add(mesh(lo.build(), M.castAlu, 'clevis'));
  const bodyLen = Math.min(length * 0.62, 0.26);
  const shaftTop = length - bodyLen + 0.08;
  lower.add(mesh(cylGeo(0.0075, shaftTop - 0.03, { seg: 16, center: false }), M.chrome, 'shaft').translateY(0.03));
  lower.add(mesh(cylGeo(0.013, 0.025, { rIn: 0.0075, seg: 20, ch: 0.004, center: false }), M.rubber, 'bumpStop').translateY(perchY + 0.004));
  // upper: eye + body + reservoir + preload rings (built relative to the upper eye at y = 0)
  const up = new GeoBuilder();
  up.add(cylGeo(0.016, 0.03, { rIn: eyeDia / 2, axis: 'z', seg: 28, ch: 0.002 }));
  up.add(latheGeometry([[0, -bodyLen + 0.002], [0.008, -bodyLen], [rb - 0.003, -bodyLen], [rb, -bodyLen + 0.004], [rb, -0.024], [rb + 0.004, -0.02], [rb + 0.004, 0], [0, 0]], { segments: 36 }), new THREE.Matrix4().makeTranslation(0, -0.012, 0));
  upper.add(mesh(up.build(), bodyMaterial, 'body'));
  const pr = new GeoBuilder();
  const seatY = -0.045;
  pr.add(latheGeometry(tubeRingProfile(rb + 0.0005, springDia / 2 + wire + 0.002, seatY - 0.008, seatY, 0.001), { segments: 40, closed: true }));
  pr.add(latheGeometry(tubeRingProfile(rb + 0.0005, rb + 0.008, seatY - 0.018, seatY - 0.01, 0.001), { segments: 32, closed: true }));
  upper.add(mesh(pr.build(), M.anodizedGold, 'preloadRings'));
  if (reservoir === 'piggyback') {
    const rr = 0.021, rl = bodyLen * 0.68;
    const res = new GeoBuilder();
    res.add(latheGeometry([[0, -rl], [rr - 0.003, -rl], [rr, -rl + 0.004], [rr, 0], [0, 0]], { segments: 32 }), new THREE.Matrix4().makeTranslation(-(rb + rr + 0.004), -0.03, 0));
    res.add(roundedBoxGeometry(rb + rr + 0.01, 0.028, 0.03, 2, 0.006), new THREE.Matrix4().makeTranslation(-(rb + rr + 0.004) / 2, -0.024, 0));
    upper.add(mesh(res.build(), bodyMaterial, 'reservoir'));
    const cap = mesh(latheGeometry([[0, 0], [rr - 0.002, 0], [rr - 0.002, 0.006], [0.006, 0.008], [0, 0.008]], { segments: 24 }), M.anodizedGold, 'adjuster');
    cap.rotation.x = Math.PI; cap.position.set(-(rb + rr + 0.004), -0.03 - bodyLen * 0.68, 0);
    upper.add(cap);
  } else if (reservoir === 'remote') {
    const can = mesh(cylGeo(0.022, 0.11, { seg: 28, ch: 0.004 }), bodyMaterial, 'reservoir');
    can.position.set(-0.07, -0.06, 0.04);
    upper.add(can);
    upper.add(tube([[-rb, -0.02, 0], [-0.04, -0.0, 0.02], [-0.07, 0.0, 0.04]], 0.005, { material: M.rubber, name: 'reservoirHose' }));
  }
  upper.position.y = length;
  const springBot = perchY, springTopOff = seatY - 0.008;
  const sp = spring({ coils, radius: springDia / 2, wire, length: length + springTopOff - springBot, material: springMat, segPerCoil: 26, radial: 8 });
  sp.position.y = springBot;
  g.add(sp);
  g.spring = sp; g.upper = upper; g.lower = lower;
  g.setLength = (l) => { upper.position.y = l; sp.setLength(Math.max(coils * wire * 1.05, l + springTopOff - springBot)); g.userData.length = l; return g; };
  g.userData = { length, minLength: length - (bodyLen - 0.1) };
  return g;
}

/**
 * Linkage plate / rocker (triangular "knuckle") through pivot points. Plate in XY, pivots along Z, centred on z = 0.
 * @param {{pivots?:Array<number[]>, radius?:number, thickness?:number, boss?:number, holeDia?:number, double?:number, material?:THREE.Material}} [o]
 *   boss = width (along Z) of the pivot bosses; double = gap → two parallel plates (dog-bone style).
 * @example const rocker = linkPlate({ pivots: [[0,0],[0.07,0.02],[0.03,-0.06]], radius: 0.017, thickness: 0.012, boss: 0.05 });
 */
export function linkPlate(o = {}) {
  const { pivots = [[0, 0], [0.07, 0.02], [0.03, -0.06]], radius = 0.016, thickness = 0.01, boss = 0, holeDia = 0.012, double = 0, material = M.castAlu } = o;
  const g = grp(o.name ?? 'linkPlate');
  const outline = roundedHull(pivots.map(([x, y]) => [x, y, radius]));
  const holes = pivots.map(([x, y]) => circlePoints(holeDia / 2, 20, x, y));
  const pg = plateGeometry(outline, thickness, { holes, bevel: Math.min(0.002, thickness * 0.2) });
  const gb = new GeoBuilder();
  if (double > 0) { gb.add(pg, new THREE.Matrix4().makeTranslation(0, 0, double / 2 + thickness / 2)); gb.add(pg, new THREE.Matrix4().makeTranslation(0, 0, -double / 2 - thickness / 2)); }
  else gb.add(pg);
  if (boss > 0) for (const [x, y] of pivots) gb.add(cylGeo(holeDia / 2 + 0.005, boss, { rIn: holeDia / 2, axis: 'z', seg: 24, ch: 0.0015 }), new THREE.Matrix4().makeTranslation(x, y, 0));
  g.add(mesh(gb.build(), material, 'plate'));
  g.userData.pivots = pivots.map(([x, y]) => V3(x, y, 0));
  return g;
}

/**
 * Dog-bone link (two pivots at (0,0) and (length,0)). Twin plates by default (gap between them).
 * @example const db = dogbone({ length: 0.12, gap: 0.045 });
 */
export function dogbone(o = {}) {
  const { length = 0.12, gap = 0.045, single = false, radius = 0.014, thickness = 0.008, material = M.castAlu } = o;
  return linkPlate({ pivots: [[0, 0], [length, 0]], radius, thickness: single ? thickness * 2.2 : thickness, double: single ? 0 : gap, boss: single ? gap * 0.8 : 0, material, name: o.name ?? 'dogbone' });
}

/**
 * Swingarm. Origin = pivot axis centre; arms run toward −X; axle at x = −length. Symmetric about z = 0.
 * @param {{length?:number, pivotWidth?:number, axleWidth?:number, height?:number, heightAxle?:number, armWidth?:number, braceX?:number,
 *   style?:'box'|'round'|'alu', linkMount?:boolean, chainSlider?:boolean, axleSlot?:number, material?:THREE.Material}} [o]
 *   pivotWidth / axleWidth = outside widths. braceX = distance of the cross brace behind the pivot.
 * @returns {THREE.Group} userData { axle:Vector3, linkMount:Vector3|null, armZ:[zL,zR] }
 * @example const sa = swingarmBox({ length: 0.58, style: 'alu', material: M.aluminum });
 */
export function swingarmBox(o = {}) {
  const { length = 0.58, pivotWidth = 0.23, axleWidth = 0.25, height = 0.065, heightAxle = 0.046, armWidth = 0.032, braceX = 0.16, style = 'box', linkMount = true, chainSlider = true, axleSlot = 0.03, material = style === 'alu' ? M.aluminum : powder('#222222') } = o;
  const g = grp(o.name ?? 'swingarm');
  const zp = pivotWidth / 2 - armWidth / 2, za = axleWidth / 2 - armWidth / 2;
  const arms = new GeoBuilder();
  for (const s of [-1, 1]) {
    const path = [[0.005, 0, s * zp], [-0.13, 0, s * (za + 0.006)], [-length + 0.02, 0, s * za]];
    const pts = bentPath(path, 0.18, { maxSegLength: 0.04 });
    const L = pathLength(pts);
    let acc = 0;
    const tap = pts.map((p, i) => { if (i) acc += p.distanceTo(pts[i - 1]); return lerp(1, heightAxle / height, smooth(acc / L)); });
    if (style === 'round') arms.add(sweepGeometry(superellipsePoints(armWidth, height, 2, 24), pts, { scaleY: tap, frame: 'up', creaseAngle: 180 }));
    else arms.add(sweepGeometry(roundedRectPoints(armWidth, height, style === 'alu' ? 0.008 : 0.004, 3), pts, { scaleY: tap, frame: 'up', creaseAngle: 60 }));
  }
  // pivot tube
  arms.add(cylGeo(0.022, pivotWidth + 0.006, { rIn: 0.012, axis: 'z', seg: 28, ch: 0.002 }));
  // cross brace
  const bh = height * 0.85;
  arms.add(roundedBoxGeometry(0.035, bh, 2 * zp + 0.01, 3, 0.006), new THREE.Matrix4().makeTranslation(-braceX, 0, 0));
  g.add(mesh(arms.build(), material, 'arms'));
  // axle end plates with adjuster slots
  const ep = new GeoBuilder();
  for (const s of [-1, 1]) {
    const pl = plateGeometry(roundedHull([[0.03, 0, heightAxle / 2], [-0.025, 0, heightAxle / 2 - 0.002]]), 0.008, { holes: [{ slot: [-axleSlot / 2, 0, axleSlot / 2, 0], r: 0.0105 }], bevel: 0.0015 });
    ep.add(pl, new THREE.Matrix4().makeTranslation(-length, 0, s * (za + armWidth / 2 - 0.004)));
  }
  g.add(mesh(ep.build(), material, 'axlePlates'));
  const adj = new GeoBuilder();
  for (const s of [-1, 1]) {
    adj.add(roundedBoxGeometry(0.012, heightAxle * 0.8, armWidth * 0.9, 2, 0.003), new THREE.Matrix4().makeTranslation(-length - 0.032, 0, s * za));
    adj.add(cylGeo(0.004, 0.06, { axis: 'x', seg: 10 }), new THREE.Matrix4().makeTranslation(-length + 0.0, 0.0, s * za));
    adj.add(hexGeo(0.012, 0.006, { axis: 'x' }), new THREE.Matrix4().makeTranslation(-length - 0.044, 0, s * za));
  }
  g.add(mesh(adj.build(), M.zincBolt, 'chainAdjusters'));
  const ud = { axle: V3(-length, 0, 0), linkMount: null, armZ: [-za, za] };
  if (linkMount) {
    const lm = linkPlate({ pivots: [[0, 0], [-0.05, 0.05], [0.03, 0.045]], radius: 0.016, thickness: 0.006, double: 0.05, material });
    lm.position.set(-braceX + 0.06, -height / 2 - 0.035, 0);
    lm.name = 'linkMount';
    g.add(lm);
    ud.linkMount = V3(-braceX + 0.06, -height / 2 - 0.035, 0);
  }
  if (chainSlider) {
    const cs = roundedBox(0.2, height + 0.012, armWidth + 0.01, 0.005, { material: M.blackPlastic, name: 'chainSlider' });
    cs.position.set(-0.11, 0, -zp - 0.004);
    g.add(cs);
  }
  g.userData = ud;
  return g;
}

// ═════════════════════════════════════════════════════════════════════════════
// §9  CONTROLS & COCKPIT
// "Bar frame" (all bar-mounted parts): origin on the bar axis, local +Z = along the bar toward the
// bar END (outward), +X = forward, +Y = up. Parts are modelled for the RIGHT side; handlebar.mount()
// mirrors them automatically for the left side.
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Tubular handlebar centred on the clamp centre (origin), bar along Z, rise +Y, sweep back −X.
 * mount(obj, side, distFromEnd, rollDeg?) places a bar-frame part (grip, lever, switch…) on the
 * straight end section; side 'left' bakes a mirrored copy (mirrorZ). Returns the placed object.
 * @param {{width?:number, rise?:number, sweep?:number, dia?:number, clampDia?:number, crossbar?:boolean, endLength?:number, material?:THREE.Material}} [o]
 *   width = end-to-end, rise = height of the ends above the clamp centre, sweep = how far the ends sit behind.
 * @returns {THREE.Group} children bar, crossbar, pad; userData.ends.{left,right} = {pos, dir}
 * @example const hb = handlebar({ width: 0.82, rise: 0.1 }); hb.mount(grip(), 'right', 0.13); hb.mount(lever({type:'clutch'}), 'left', 0.17, -25);
 */
export function handlebar(o = {}) {
  const { width = 0.8, rise = 0.1, sweep = 0.06, dia = 0.0222, crossbar = true, endLength = 0.2, material = M.chrome, centerHalf = 0.1 } = o;
  const g = grp(o.name ?? 'handlebar');
  const W = width / 2;
  const E = (s) => V3(-sweep, rise, s * W);
  const B2 = (s) => V3(-sweep * 0.45, rise * 0.97, s * (W - endLength));
  const B1 = (s) => V3(0, 0, s * centerHalf);
  const corners = [E(-1), B2(-1), B1(-1), B1(1), B2(1), E(1)];
  const bar = bentTube(corners, dia / 2, { bendRadius: 0.055, material, radial: 18, hollow: 0.0016, name: 'bar' });
  g.add(bar);
  if (crossbar) {
    const a = B1(-1).lerp(B2(-1), 0.62), b = B1(1).lerp(B2(1), 0.62);
    a.y -= 0.004; b.y -= 0.004;
    g.add(bentTube([a, b], 0.0095, { material, name: 'crossbar' }));
    const pad = mesh(latheGeometry([[0, -0.07], [0.022, -0.07], [0.025, -0.064], [0.025, 0.064], [0.022, 0.07], [0, 0.07]], { segments: 24, axis: 'z' }), plastic('#cc1111', { roughness: 0.7 }), 'pad');
    pad.position.copy(a.clone().add(b).multiplyScalar(0.5));
    g.add(pad);
  }
  const ends = {};
  for (const [side, s] of [['left', -1], ['right', 1]]) ends[side] = { pos: E(s), dir: E(s).sub(B2(s)).normalize() };
  g.userData = { ends, width, rise, sweep, dia };
  g.mount = (obj, side = 'right', distFromEnd = 0.1, rollDeg = 0) => {
    const e = ends[side];
    const z = e.dir.clone();
    const y = V3(0, 1, 0).addScaledVector(z, -z.y).normalize();
    const pos = e.pos.clone().addScaledVector(z, -distFromEnd);
    let target = obj;
    let basis;
    if (side === 'left') {
      target = mirrorZ(obj);
      const x = z.clone().cross(y).normalize();
      basis = new THREE.Matrix4().makeBasis(x, y, z.clone().negate());
    } else {
      const x = y.clone().cross(z).normalize();
      basis = new THREE.Matrix4().makeBasis(x, y, z);
    }
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), (side === 'left' ? -rollDeg : rollDeg) * DEG));
    target.position.copy(pos);
    target.quaternion.copy(q);
    g.add(target);
    return target;
  };
  return g;
}

/**
 * Handlebar grip (bar frame): flange at z = 0, grip extends to z = length (bar end), waffle/rib pattern.
 * @example hb.mount(grip({ length: 0.125 }), 'right', 0.125);
 */
export function grip(o = {}) {
  const { length = 0.125, dia = 0.032, barDia = 0.0222, waffle = true, material = M.rubber } = o;
  const R = dia / 2, rb = barDia / 2;
  const prof = [[rb, 0], [R + 0.004, 0], [R + 0.004, 0.006], [R, 0.009]];
  const n = waffle ? 18 : 2;
  for (let i = 0; i <= n; i++) {
    const z = 0.012 + ((length - 0.02) * i) / n;
    const r = waffle ? (i % 2 ? R - 0.0012 : R) : R;
    prof.push([r, z]);
  }
  prof.push([R, length - 0.004], [R - 0.004, length], [0, length]);
  const g = latheGeometry(prof, { segments: sg(24, 10), axis: 'z', creaseAngle: 80 });
  return mesh(g, material, o.name ?? 'grip');
}

/** shared perch clamp around the bar (bar frame), width along Z centred at z = 0 */
function perchGeometry(barDia = 0.0222, width = 0.02) {
  const gb = new GeoBuilder();
  gb.add(cylGeo(barDia / 2 + 0.006, width, { rIn: barDia / 2, axis: 'z', seg: 24, ch: 0.0015 }));
  gb.add(roundedBoxGeometry(0.03, 0.018, width * 0.9, 2, 0.004), new THREE.Matrix4().makeTranslation(0.022, -0.002, 0));
  return gb.build();
}

/**
 * Hand lever with perch (bar frame). Pivot at x = 0.035 (vertical pivot, local Y); blade runs outward (+Z) in front of the bar.
 * Child 'blade' is a Group whose origin is the pivot: rotate blade.rotation.y (negative = pull toward bar).
 * type 'brake' includes a masterCylinder(); 'clutch' a cable adjuster.
 * @example hb.mount(lever({ type: 'brake' }), 'right', 0.165, -20);
 */
export function lever(o = {}) {
  const { type = 'clutch', length = 0.175, barDia = 0.0222, material = M.castAlu, perchMaterial = M.blackCastAlu } = o;
  const g = grp(o.name ?? `${type}Lever`);
  const px = 0.034, py = -0.003;
  if (type === 'brake') {
    const mc = masterCylinder({ barDia });
    g.add(mc);
  } else {
    g.add(mesh(perchGeometry(barDia), perchMaterial, 'perch'));
    const adj = new GeoBuilder();
    adj.add(latheGeometry([[0, 0], [0.006, 0], [0.006, 0.012], [0.0045, 0.014], [0.0045, 0.02], [0, 0.02]], { segments: 16 }), new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0.02, 0.004, -0.006)));
    adj.add(roundedBoxGeometry(0.016, 0.014, 0.006, 1, 0.002), new THREE.Matrix4().makeTranslation(0.04, -0.004, -0.012));
    g.add(mesh(adj.build(), M.aluminum, 'cableAdjuster'));
  }
  const boss = mesh(cylGeo(0.0085, 0.016, { seg: 18, ch: 0.0015 }), perchMaterial, 'pivotBoss');
  boss.position.set(px, py, 0.006);
  g.add(boss);
  const blade = grp('blade');
  blade.position.set(px, py, 0.006);
  const path = [[0, 0, 0], [0.018, 0, 0.012], [0.026, -0.002, 0.04], [0.028, -0.004, length * 0.6], [0.024, -0.006, length - 0.01]];
  const pts = splinePath(path, sg(24, 10));
  const sc = pts.map((_, i) => lerp(1.25, 0.82, i / (pts.length - 1)));
  blade.add(mesh(sweepGeometry(roundedRectPoints(0.011, 0.008, 0.0035, 3), pts, { scaleX: sc, up: [0, 1, 0], frame: 'up', creaseAngle: 70 }), material, 'bladeArm'));
  const ball = mesh(latheGeometry([[0, -0.008], [0.004, -0.0075], [0.0065, -0.004], [0.0065, 0.004], [0.004, 0.0075], [0, 0.008]], { segments: 14, axis: 'z' }), material, 'ballEnd');
  ball.position.copy(pts[pts.length - 1]).add(V3(0, 0, 0.004));
  blade.add(ball);
  g.add(blade);
  g.blade = blade;
  return g;
}

/**
 * Front brake master cylinder with integral reservoir (bar frame). Clamp at the origin, cylinder body
 * running inward (−Z) ahead of the bar, reservoir on top, banjo outlet at the inner end.
 * @example hb.mount(masterCylinder(), 'right', 0.17);
 */
export function masterCylinder(o = {}) {
  const { barDia = 0.0222, material = M.blackCastAlu, capMaterial = M.aluminum } = o;
  const g = grp(o.name ?? 'masterCylinder');
  const gb = new GeoBuilder().add(perchGeometry(barDia, 0.022));
  gb.add(cylGeo(0.0105, 0.055, { axis: 'z', seg: 20, ch: 0.002 }), new THREE.Matrix4().makeTranslation(0.022, -0.006, -0.02));
  gb.add(roundedBoxGeometry(0.03, 0.026, 0.044, 3, 0.006), new THREE.Matrix4().makeTranslation(0.016, 0.018, -0.02));
  g.add(mesh(gb.build(), material, 'body'));
  const lid = mesh(roundedBoxGeometry(0.031, 0.004, 0.045, 2, 0.0015), capMaterial, 'lid');
  lid.position.set(0.016, 0.0325, -0.02);
  g.add(lid);
  const sc = new GeoBuilder();
  for (const z of [-0.004, -0.036]) sc.add(latheGeometry([[0, 0], [0.0025, 0], [0.0025, 0.0012], [0.0018, 0.002], [0, 0.0021]], { segments: 10 }), new THREE.Matrix4().makeTranslation(0.016, 0.0345, z));
  sc.add(hexGeo(0.012, 0.006, { axis: 'y' }), new THREE.Matrix4().makeTranslation(0.022, -0.02, -0.04));
  g.add(mesh(sc.build(), M.zincBolt, 'screws'));
  const win = mesh(cylGeo(0.005, 0.001, { axis: 'x', seg: 16 }), M.lensClear, 'sightGlass');
  win.position.set(0.0005, 0.016, -0.02);
  g.add(win);
  return g;
}

/**
 * Switch housing (bar frame) occupying z ∈ [0, width], buttons on the rear face (−X) and top.
 * @example hb.mount(switchHousing({ buttons: 3 }), 'left', 0.17);
 */
export function switchHousing(o = {}) {
  const { width = 0.042, buttons = 3, material = M.blackPlastic, buttonMaterial = M.greyPlastic } = o;
  const g = grp(o.name ?? 'switchHousing');
  const b = roundedBox(0.046, 0.05, width, 0.011, { material, name: 'housing' });
  b.position.set(-0.002, 0.002, width / 2);
  g.add(b);
  const bg = new GeoBuilder();
  for (let i = 0; i < buttons; i++) {
    const y = 0.016 - i * 0.014;
    bg.add(roundedBoxGeometry(0.008, 0.009, 0.016, 2, 0.003), new THREE.Matrix4().makeTranslation(-0.026, y, width / 2));
  }
  bg.add(roundedBoxGeometry(0.012, 0.006, 0.01, 2, 0.002), new THREE.Matrix4().makeTranslation(0.004, 0.028, width * 0.6));
  g.add(mesh(bg.build(), buttonMaterial, 'buttons'));
  g.add(tube([[0.0, -0.02, width * 0.3], [0.01, -0.045, width * 0.2], [0.03, -0.07, 0.0]], 0.004, { material: M.wire, name: 'wire' }));
  return g;
}

/**
 * Throttle housing (bar frame), z ∈ [0, width], two cable outlets (pull/return) pointing forward-down.
 * @example hb.mount(throttleHousing(), 'right', 0.165);
 */
export function throttleHousing(o = {}) {
  const { width = 0.036, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'throttleHousing');
  const gb = new GeoBuilder();
  gb.add(cylGeo(0.022, width, { rIn: 0.012, axis: 'z', seg: 28, ch: 0.004 }), new THREE.Matrix4().makeTranslation(0, 0, width / 2));
  gb.add(roundedBoxGeometry(0.03, 0.03, width * 0.8, 2, 0.008), new THREE.Matrix4().makeTranslation(0.018, -0.008, width / 2));
  g.add(mesh(gb.build(), material, 'housing'));
  const out = new GeoBuilder();
  for (const z of [width * 0.32, width * 0.68]) out.add(latheGeometry([[0, 0], [0.005, 0], [0.005, 0.016], [0.0035, 0.018], [0, 0.018]], { segments: 14 }), new THREE.Matrix4().compose(V3(0.03, -0.012, z), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(0.7, -0.7, 0).normalize()), V3(1, 1, 1)));
  g.add(mesh(out.build(), M.aluminum, 'cableOutlets'));
  return g;
}

/**
 * Rear-view mirror. Origin = mount thread on the perch; stem rises +Y (leaning outward +Z and back),
 * head faces the rider (−X). shape 'round' | 'rect'.
 * @example const m = mirror({ shape: 'rect' }); m.position.set(0.04, 0.01, 0.02);
 */
export function mirror(o = {}) {
  const { shape = 'round', stemLength = 0.26, headW = 0.11, headH = 0.075, material = M.blackPlastic, stemMaterial = M.chrome } = o;
  const g = grp(o.name ?? 'mirror');
  const top = V3(-0.035, stemLength, 0.07);
  g.add(bentTube([[0, 0, 0], [0, stemLength * 0.45, 0.02], top], 0.0045, { bendRadius: 0.05, material: stemMaterial, name: 'stem' }));
  const head = grp('head');
  head.position.copy(top).add(V3(0, 0.02, 0.03));
  const outline = shape === 'rect' ? roundedRectPoints(headH, headW, 0.018, 4) : superellipsePoints(headH, headW, 2, 40);
  const body = mesh(slabGeometry(outline, 0.022, { rx: 0.012, rz: 0.012, steps: 4 }), material, 'housing');
  body.rotation.y = Math.PI / 2; // slab +Z → +X (dome forward), face toward −X
  head.add(body);
  const glass = mesh(plateGeometry(offsetPolygon(outline, -0.004), 0.002, { bevel: 0.0004 }), M.chrome, 'glass');
  glass.rotation.y = Math.PI / 2; glass.position.x = -0.0005;
  head.add(glass);
  head.rotation.x = -0.15;
  g.add(head);
  return g;
}

/**
 * Rectangular lamp reflector facing +X: a shallow bowl with vertical flutes about 13 mm wide. The flutes spread the
 * reflection sideways, so it reads bright from every side of the bike. It stays ahead of x = -0.0035 because the
 * cowls of several bikes run straight across behind the lamp, some only 4 mm behind the lens edge.
 */
function flutedReflectorGeometry(w, h, r) {
  const flutes = Math.max(8, Math.min(12, Math.round(w / 0.013))), nz = flutes * sg(6, 4), ny = sg(10, 6), rib = 0.0009;
  const rows = [];
  for (let i = 0; i <= ny; i++) {
    const t = (2 * i) / ny - 1, row = [];
    for (let j = 0; j <= nz; j++) {
      const u = (2 * j) / nz - 1, z = (u * w) / 2;
      const c = Math.max(0, Math.abs(z) - (w / 2 - r)); // inside the rounded corner
      const y = t * (h / 2 - r + Math.sqrt(r * r - Math.min(c, r) ** 2));
      const flute = rib * (1 - t ** 6) * (1 - Math.cos((j / nz) * flutes * TAU));
      row.push(V3(0.002 - 0.0035 * (1 - u * u) * (1 - t * t) - flute, y, z));
    }
    rows.push(row);
  }
  return new GeoBuilder().grid(rows).build();
}

/**
 * Headlight facing +X. Origin = lens centre. shape 'round' (dia), 'rect' (w × h), 'twin' (two round of dia).
 * Bowl/shell behind, chrome bezel, clear lens over a mirror reflector (fluted when rectangular) and glowing bulb.
 * @returns {THREE.Group} children shell, bezel, lens, reflector, bulb
 * @example const hl = headlight({ shape: 'round', dia: 0.165 });
 */
export function headlight(o = {}) {
  const { shape = 'round', dia = 0.16, w = 0.2, h = 0.12, depth = 0.1, shellMaterial = M.blackPlastic, bezelMaterial = M.chrome } = o;
  const g = grp(o.name ?? 'headlight');
  const unitRound = (cz, R) => {
    const sh = latheGeometry([[0, -depth], [R * 0.35, -depth], [R * 0.75, -depth * 0.8], [R * 0.97, -depth * 0.3], [R, -0.004], [R - 0.003, -0.004], [R * 0.94, -depth * 0.28], [R * 0.72, -depth * 0.74], [R * 0.33, -depth * 0.92], [0, -depth * 0.92]], { segments: 40, axis: 'x', creaseAngle: 60 });
    sh.translate(0, 0, cz);
    const bz = latheGeometry([[R - 0.006, -0.006], [R + 0.006, -0.006], [R + 0.007, 0.0], [R + 0.004, 0.006], [R - 0.004, 0.005], [R - 0.006, -0.006]], { segments: 48, axis: 'x', closed: true });
    bz.translate(0, 0, cz);
    const lp = [];
    const n = 10;
    for (let i = 0; i <= n; i++) { const r = R * (1 - i / n) - 0.001; lp.push([Math.max(0, r), 0.012 * Math.sqrt(1 - Math.pow(r / R, 2)) + (i % 2 ? 0.0012 : 0)]); }
    const lens = latheGeometry([[R - 0.001, -0.002]].concat(lp), { segments: 40, axis: 'x', creaseAngle: 80 });
    lens.translate(0, 0, cz);
    const rf = latheGeometry([[R * 0.93, -0.004], [R * 0.6, -depth * 0.45], [R * 0.25, -depth * 0.78], [0.012, -depth * 0.82]], { segments: 36, axis: 'x' });
    rf.translate(0, 0, cz);
    const bulb = latheGeometry([[0, -depth * 0.78], [0.008, -depth * 0.76], [0.009, -depth * 0.68], [0.006, -depth * 0.62], [0, -depth * 0.6]], { segments: 12, axis: 'x' });
    bulb.translate(0, 0, cz);
    return { sh, bz, lens, rf, bulb };
  };
  const parts = { sh: new GeoBuilder(), bz: new GeoBuilder(), lens: new GeoBuilder(), rf: new GeoBuilder(), bulb: new GeoBuilder() };
  if (shape === 'rect') {
    const out = roundedRectPoints(h, w, Math.min(w, h) * 0.18, 5).map((p) => V2(p.y, p.x)); // (z, y)
    const sec = (x, s) => out.map((p) => V3(x, p.y * s, p.x * s));
    // Open at the front: a cap here would be a black sheet between the glass and the reflector.
    parts.sh.add(loftRingsGeometry([sec(-0.004, 1), sec(-depth * 0.25, 0.98), sec(-depth * 0.7, 0.8), sec(-depth, 0.45), sec(-depth, 0)], { caps: false }));
    const bez = [sec(-0.006, 1.03), sec(0.004, 1.03), sec(0.006, 0.97), sec(-0.004, 0.97)];
    parts.bz.add(loftRingsGeometry(bez, { closed: true, caps: false }));
    // One domed sheet of glass, without a back wall.
    parts.lens.add(loftRingsGeometry([sec(-0.002, 0.97), sec(0.004, 0.955), sec(0.0075, 0.8), sec(0.0095, 0.45), sec(0.01, 0)], { caps: false }));
    parts.rf.add(flutedReflectorGeometry(w * 0.95, h * 0.95, Math.min(w, h) * 0.16));
    parts.bulb.add(latheGeometry([[0, -depth * 0.7], [0.008, -depth * 0.68], [0.009, -depth * 0.6], [0, -depth * 0.52]], { segments: 12, axis: 'x' }));
  } else {
    const units = shape === 'twin' ? [[-(dia / 2 + 0.006), dia / 2], [dia / 2 + 0.006, dia / 2]] : [[0, dia / 2]];
    for (const [cz, R] of units) { const u = unitRound(cz, R); for (const k of Object.keys(parts)) parts[k].add(u[k]); }
  }
  g.add(mesh(parts.sh.build(), shellMaterial, 'shell'));
  g.add(mesh(parts.bz.build(), bezelMaterial, 'bezel'));
  // Mirror chrome behind flat glass shows one dark or one blinding patch of the room. Satin aluminium stays bright.
  const reflector = shape === 'rect' ? libMat('lampReflector', () => new THREE.MeshStandardMaterial({ color: 0xb8bcc1, metalness: 0.8, roughness: 0.25 })) : M.reflector;
  g.add(mesh(parts.rf.build(), reflector, 'reflector'));
  g.add(mesh(parts.bulb.build(), M.bulbGlow, 'bulb'));
  const lens = mesh(parts.lens.build(), M.lensClear, 'lens');
  lens.renderOrder = 1;
  g.add(lens);
  return g;
}

/**
 * Tail light facing −X: housing + red lens (+ clear number-plate lamp window underneath). Origin = housing centre.
 * @example const tl = tailLight({ w: 0.12, h: 0.05 });
 */
export function tailLight(o = {}) {
  const { w = 0.11, h = 0.05, d = 0.05, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'tailLight');
  g.add(roundedBox(d, h, w, 0.01, { material, name: 'housing' }));
  const lens = roundedBox(0.016, h * 0.86, w * 0.92, 0.007, { material: M.lensRed, name: 'lens' });
  lens.position.x = -d / 2 - 0.002;
  g.add(lens);
  const pl = roundedBox(0.02, 0.006, w * 0.4, 0.002, { material: M.lensClear, name: 'plateLamp' });
  pl.position.set(-d * 0.2, -h / 2 - 0.002, 0);
  g.add(pl);
  return g;
}

/**
 * Turn signal on a rubber stalk. Origin = mount; stalk along +Z (right side; mirrorZ for left);
 * lens faces +X (facing:'front') or −X ('rear').
 * @example const ts = turnSignal({ facing: 'rear' });
 */
export function turnSignal(o = {}) {
  const { facing = 'front', stalk = 0.09, dia = 0.042, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'turnSignal');
  g.add(mesh(latheGeometry([[0, 0], [0.008, 0], [0.008, 0.004], [0.0055, 0.008], [0.006, stalk * 0.5], [0.0055, stalk], [0, stalk]], { segments: 14, axis: 'z' }), M.rubber, 'stalk'));
  const s = facing === 'front' ? 1 : -1;
  const R = dia / 2;
  const body = mesh(latheGeometry([[0, -0.05], [R * 0.4, -0.048], [R * 0.8, -0.03], [R, -0.006], [R, 0], [0, 0]], { segments: 24, axis: 'x' }), material, 'housing');
  const lens = mesh(latheGeometry([[R - 0.001, -0.001], [R - 0.002, 0.008], [R * 0.6, 0.016], [0, 0.02]], { segments: 24, axis: 'x' }), M.lensAmber, 'lens');
  const head = grp('head', body, lens);
  head.position.z = stalk + R * 0.7;
  if (s < 0) head.rotation.y = Math.PI;
  head.position.x = s * 0.015;
  g.add(head);
  return g;
}

function dialTexture(kind, max, label, redFrom) {
  return libMat(`dial:${kind}:${max}:${label}:${redFrom}`, () => {
    if (!hasDOM()) return M.gaugeFace;
    const S = 512;
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d');
    c.fillStyle = '#0b0b0c'; c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2);
    const a0 = -225 * DEG, a1 = 45 * DEG;
    const majors = kind === 'tach' ? max : max / 20;
    const step = (a1 - a0) / (majors * 2);
    for (let i = 0; i <= majors * 2; i++) {
      const a = a0 + step * i;
      const major = i % 2 === 0;
      const val = (i / (majors * 2)) * max;
      c.strokeStyle = redFrom != null && val >= redFrom ? '#e01818' : '#f2f2f2';
      c.lineWidth = major ? 7 : 3;
      c.beginPath(); c.moveTo(Math.cos(a) * 225, Math.sin(a) * 225); c.lineTo(Math.cos(a) * (major ? 188 : 205), Math.sin(a) * (major ? 188 : 205)); c.stroke();
      if (major) {
        c.fillStyle = c.strokeStyle; c.font = 'bold 44px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(Math.round(val)), Math.cos(a) * 150, Math.sin(a) * 150);
      }
    }
    if (redFrom != null) { c.strokeStyle = '#e01818'; c.lineWidth = 12; c.beginPath(); c.arc(0, 0, 232, a0 + (a1 - a0) * (redFrom / max), a1); c.stroke(); }
    c.fillStyle = '#d8d8d8'; c.font = '28px Helvetica, Arial, sans-serif'; c.textAlign = 'center';
    c.fillText(label, 0, 80);
    c.font = '22px Helvetica, Arial, sans-serif';
    c.fillText(kind === 'tach' ? 'x1000 r/min' : 'km/h', 0, 115);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0 });
  });
}

/**
 * Round gauge (speedo / tacho) facing +Z: cup housing, chrome bezel, printed dial (canvas texture), needle, glass.
 * setValue(v) with v ∈ [0,1] sweeps the needle over 270°.
 * @param {{dia?:number, kind?:'speedo'|'tach', max?:number, label?:string, redFrom?:number, depth?:number, faceMaterial?:THREE.Material}} [o]
 * @example const sp = gauge({ kind: 'speedo', max: 160, dia: 0.09 }); sp.setValue(0.4);
 */
export function gauge(o = {}) {
  const { dia = 0.085, kind = 'speedo', max = kind === 'tach' ? 10 : 160, label = kind === 'tach' ? 'TACH' : 'SPEED', redFrom = kind === 'tach' ? 8 : null, depth = 0.045, material = M.blackPlastic } = o;
  const g = grp(o.name ?? kind);
  const R = dia / 2;
  g.add(mesh(latheGeometry([[0, -depth], [R * 0.7, -depth], [R + 0.004, -depth * 0.6], [R + 0.004, 0], [R + 0.001, 0], [R + 0.001, -0.004], [0, -0.004]], { segments: 40, axis: 'z' }), material, 'cup'));
  g.add(mesh(latheGeometry([[R - 0.002, -0.003], [R + 0.0055, -0.003], [R + 0.0055, 0.004], [R + 0.002, 0.007], [R - 0.002, 0.006], [R - 0.002, -0.003]], { segments: 48, axis: 'z', closed: true }), M.chrome, 'bezel'));
  const faceGeo = new THREE.CircleGeometry(R - 0.001, 48);
  const face = mesh(faceGeo, o.faceMaterial ?? dialTexture(kind, max, label, redFrom), 'face');
  face.position.z = -0.0035;
  g.add(face);
  const needle = grp('needle');
  const nd = new GeoBuilder();
  nd.add(roundedBoxGeometry(0.0022, R * 0.85, 0.0008, 1, 0.0003), new THREE.Matrix4().makeTranslation(0, R * 0.32, 0));
  nd.add(cylGeo(0.004, 0.002, { axis: 'z', seg: 14 }));
  needle.add(mesh(nd.build(), libMat('needle', () => new THREE.MeshStandardMaterial({ color: 0xff3a10, emissive: 0x401000, roughness: 0.4 })), 'needleMesh'));
  needle.position.z = -0.002;
  g.add(needle);
  const glass = mesh(new THREE.CircleGeometry(R, 40), M.glass, 'glass');
  glass.position.z = 0.003; glass.renderOrder = 1;
  g.add(glass);
  g.needle = needle;
  g.setValue = (v) => { needle.rotation.z = -(-135 + 270 * clamp(v, 0, 1)) * DEG; return g; };
  g.setValue(0);
  return g;
}

// ═════════════════════════════════════════════════════════════════════════════
// §10  ELECTRICS
// ═════════════════════════════════════════════════════════════════════════════

/** Ignition key switch (axis Y, key on top). @example const k = ignitionSwitch(); */
export function ignitionSwitch(o = {}) {
  const { material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'ignitionSwitch');
  g.add(mesh(latheGeometry([[0, -0.03], [0.016, -0.03], [0.016, 0], [0.019, 0.002], [0.019, 0.008], [0.013, 0.011], [0, 0.011]], { segments: 28 }), material, 'body'));
  g.add(mesh(latheGeometry([[0, 0.0105], [0.009, 0.0105], [0.009, 0.0125], [0, 0.0125]], { segments: 20 }), M.chrome, 'lock'));
  const key = mesh(plateGeometry(roundedHull([[0, 0, 0.004], [0, 0.022, 0.004], [0, 0.04, 0.012]]), 0.003, { holes: [{ x: 0, y: 0.045, r: 0.003 }], bevel: 0.0006 }), M.stainless, 'key');
  key.position.y = 0.012;
  g.add(key);
  return g;
}

/** Battery (w along X, h along Y, d along Z), base at y = 0, terminals on top. @example const b = battery({ w: 0.15, h: 0.13, d: 0.065 }); */
export function battery(o = {}) {
  const { w = 0.15, h = 0.13, d = 0.065, material = libMat('batteryCase', () => new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6 })) } = o;
  const g = grp(o.name ?? 'battery');
  const b = roundedBox(w, h, d, 0.004, { material, name: 'case' });
  b.position.y = h / 2;
  g.add(b);
  const t = [['+', -w * 0.36, M.wireRed], ['-', w * 0.36, M.wire]];
  for (const [n, x, m] of t) {
    const tm = mesh(cylGeo(0.006, 0.012, { seg: 12, center: false }), M.zincBolt, `terminal${n === '+' ? 'Pos' : 'Neg'}`);
    tm.position.set(x, h, 0);
    g.add(tm);
    const cap = mesh(roundedBoxGeometry(0.02, 0.014, 0.02, 2, 0.005), m === M.wireRed ? plastic('#c81414') : M.blackPlastic, `cap${n === '+' ? 'Pos' : 'Neg'}`);
    cap.position.set(x, h + 0.01, 0);
    g.add(cap);
  }
  g.add(tube([[w * 0.1, h - 0.005, d / 2], [w * 0.12, h * 0.6, d / 2 + 0.01], [w * 0.1, -0.05, d / 2 + 0.01]], 0.0025, { material: M.lensClear, name: 'vent' }));
  return g;
}

/** Regulator/rectifier: finned alu body facing +Z (fins vertical), mount ears along X. @example const r = regulator(); */
export function regulator(o = {}) {
  const { w = 0.065, h = 0.05, d = 0.014, fins = 7, material = M.castAlu } = o;
  const g = grp(o.name ?? 'regulator');
  const gb = new GeoBuilder();
  gb.add(roundedBoxGeometry(w, h, d, 2, 0.002));
  for (let i = 0; i < fins; i++) gb.add(roundedBoxGeometry(0.0025, h * 0.9, 0.01, 1, 0.0008), new THREE.Matrix4().makeTranslation(-w * 0.4 + (w * 0.8 * i) / (fins - 1), 0, d / 2 + 0.005));
  gb.add(plateGeometry(roundedHull([[-w / 2 - 0.01, 0, 0.007], [w / 2 + 0.01, 0, 0.007]]), 0.003, { holes: [{ x: -w / 2 - 0.01, y: 0, r: 0.0032 }, { x: w / 2 + 0.01, y: 0, r: 0.0032 }], bevel: 0.0006 }), new THREE.Matrix4().makeTranslation(0, 0, -d / 2 + 0.0015));
  g.add(mesh(gb.build(), material, 'body'));
  const con = roundedBox(0.022, 0.012, 0.012, 0.002, { material: M.blackPlastic, name: 'connector' });
  con.position.set(0, -h / 2 - 0.005, 0);
  g.add(con);
  return g;
}

/** CDI ignition unit: black rounded box + connector + rubber band mount. @example const c = cdiBox(); */
export function cdiBox(o = {}) {
  const { w = 0.09, h = 0.06, d = 0.025, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'cdiBox');
  g.add(roundedBox(w, h, d, 0.006, { material, name: 'case' }));
  const con = roundedBox(0.02, 0.016, 0.016, 0.003, { material: M.greyPlastic, name: 'connector' });
  con.position.set(-w / 2 - 0.008, -h * 0.2, 0);
  g.add(con);
  g.add(roundedBox(0.012, h + 0.004, d + 0.004, 0.002, { material: M.rubber, name: 'mountBand' }));
  return g;
}

/** Ignition coil along X: body, HT tower at −X with lead, mounting ear on top. userData.leadOut. @example const c = ignitionCoil(); */
export function ignitionCoil(o = {}) {
  const { length = 0.08, dia = 0.034, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'ignitionCoil');
  g.add(mesh(cylGeo(dia / 2, length, { axis: 'x', seg: 24, ch: 0.004 }), material, 'body'));
  g.add(mesh(latheGeometry([[0, 0], [0.009, 0], [0.008, 0.012], [0.006, 0.016], [0, 0.016]], { segments: 16, axis: 'x' }), material, 'tower').translateX(length / 2 - 0.002));
  const ear = mesh(plateGeometry(roundedHull([[-length * 0.35, 0, 0.007], [length * 0.35, 0, 0.007], [0, -0.01, 0.01]]), 0.003, { holes: [{ x: -length * 0.35, y: 0, r: 0.003 }, { x: length * 0.35, y: 0, r: 0.003 }], bevel: 0.0005 }), M.steel, 'ear');
  ear.rotation.x = -Math.PI / 2; ear.position.y = dia / 2 + 0.006;
  g.add(ear);
  g.userData.leadOut = V3(length / 2 + 0.016, 0, 0);
  return g;
}

/**
 * Wiring loom: several thin wires twisted along a path, with tape wraps every ~10 cm. Returns Group (one mesh per colour).
 * @example const loom = wireLoom([[1.1,0.95,0],[0.9,0.9,0.05],[0.6,0.85,0.06]], { wires: 5 });
 */
export function wireLoom(points, o = {}) {
  const { wires = 4, r = 0.0022, twist = 18, tape = true } = o;
  const g = grp(o.name ?? 'wireLoom');
  const pts = splinePath(points, null);
  const { U, S } = pathFrames(pts);
  const L = pathLength(pts);
  const cols = [M.wire, M.wireRed, plastic('#2a6b2a'), plastic('#c8b020'), plastic('#2a4fa0'), plastic('#e6e6e6')];
  const br = wires > 1 ? r * 1.25 : 0;
  const byMat = new Map();
  let acc = 0;
  const cum = pts.map((p, i) => (i ? (acc += p.distanceTo(pts[i - 1])) : 0));
  for (let k = 0; k < wires; k++) {
    const ph0 = (k / wires) * TAU;
    const wp = pts.map((p, i) => { const a = ph0 + (cum[i] / L) * twist; return p.clone().addScaledVector(S[i], Math.cos(a) * br).addScaledVector(U[i], Math.sin(a) * br); });
    const m = cols[k % cols.length];
    if (!byMat.has(m)) byMat.set(m, new GeoBuilder());
    byMat.get(m).add(sweepGeometry(circlePoints(r, 6), wp, { creaseAngle: 180 }));
  }
  for (const [m, gb] of byMat) g.add(mesh(gb.build(), m, 'wires'));
  if (tape && wires > 1) {
    const tb = new GeoBuilder();
    for (let s = 0.05; s < L - 0.02; s += 0.1) {
      let i = cum.findIndex((c) => c >= s);
      if (i < 0) break;
      const i0 = Math.max(0, i - 1), i1 = Math.min(pts.length - 1, i + 1);
      const d = pts[i1].clone().sub(pts[i0]).normalize();
      tb.add(cylGeo(br + r + 0.0008, 0.018, { seg: 10 }), new THREE.Matrix4().compose(pts[i], new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d), V3(1, 1, 1)));
    }
    g.add(mesh(tb.build(), M.blackPlastic, 'tape'));
  }
  g.userData.path = pts;
  return g;
}

/** Disc horn facing +X with spiral grille and bracket. @example const h = horn({ dia: 0.07 }); */
export function horn(o = {}) {
  const { dia = 0.07, material = M.blackSteel } = o;
  const g = grp(o.name ?? 'horn');
  const R = dia / 2;
  g.add(mesh(latheGeometry([[0, -0.03], [R * 0.6, -0.03], [R, -0.018], [R, 0], [R - 0.004, 0.002], [R * 0.4, 0.004], [0, 0.006]], { segments: 36, axis: 'x' }), material, 'body'));
  const gr = new GeoBuilder();
  for (let i = 1; i <= 4; i++) gr.add(cylGeo(R * (i / 5) + 0.0012, 0.002, { rIn: R * (i / 5) - 0.0006, axis: 'x', seg: 32 }), new THREE.Matrix4().makeTranslation(0.004, 0, 0));
  g.add(mesh(gr.build(), M.chrome, 'grille'));
  const br = mesh(plateGeometry(roundedHull([[0, 0, 0.007], [0, 0.04, 0.007]]), 0.003, { holes: [{ x: 0, y: 0.04, r: 0.004 }], bevel: 0.0006 }), M.steel, 'bracket');
  br.rotation.y = Math.PI / 2; br.position.set(-0.032, 0, 0);
  g.add(br);
  return g;
}

/**
 * Number plate facing −X (rear), centred. Optional canvas text.
 * @example const np = numberPlate({ w: 0.2, h: 0.14, text: 'XR 650' });
 */
export function numberPlate(o = {}) {
  const { w = 0.2, h = 0.14, text = null, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'numberPlate');
  const pl = mesh(plateGeometry(roundedRectPoints(w, h, 0.01, 3), 0.0015, { bevel: 0.0004 }), material, 'plate');
  pl.rotation.y = -Math.PI / 2;
  g.add(pl);
  if (text && hasDOM()) {
    const mat = libMat(`plate:${text}`, () => {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round((512 * h) / w);
      const c = cv.getContext('2d');
      c.fillStyle = '#f4f2e8'; c.fillRect(0, 0, cv.width, cv.height);
      c.strokeStyle = '#111'; c.lineWidth = 10; c.strokeRect(8, 8, cv.width - 16, cv.height - 16);
      c.fillStyle = '#111'; c.font = `bold ${Math.round(cv.height * 0.42)}px Helvetica, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(text, cv.width / 2, cv.height / 2);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
    });
    const face = mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.94), mat, 'face');
    face.rotation.y = -Math.PI / 2; face.position.x = -0.0011;
    g.add(face);
  }
  const bh = new GeoBuilder();
  for (const z of [-w * 0.38, w * 0.38]) bh.add(boltHeadGeometry(0.006, 'button'), new THREE.Matrix4().compose(V3(-0.0008, h * 0.38, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), -Math.PI / 2), V3(1, 1, 1)));
  g.add(mesh(bh.build(), M.chrome, 'bolts'));
  return g;
}

// ═════════════════════════════════════════════════════════════════════════════
// §11  SMALL PARTS & HARDWARE
// Fasteners: axis Z, head underside at z = 0, head toward +Z, shank toward −Z.
// Side-mounted parts (pegs, levers, pedals, stands) are modelled for the RIGHT side (outward = +Z);
// use mirrorZ() for left-side copies.
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Bolt-head geometry (axis Z, underside at z = 0). types: 'hex' | 'flange' | 'allen' | 'button'.
 * @param {number} d nominal thread diameter (m), e.g. 0.008 for M8
 * @returns {THREE.BufferGeometry}
 */
export function boltHeadGeometry(d = 0.008, type = 'hex') {
  const gb = new GeoBuilder();
  if (type === 'flange') {
    gb.add(latheGeometry([[0, 0], [d * 1.05, 0], [d * 1.05, d * 0.12], [d * 0.85, d * 0.2], [0, d * 0.2]], { segments: sg(20, 8), axis: 'z' }));
    gb.add(hexGeo(d * 1.25 + 0.0015, d * 0.55, { axis: 'z', center: false }), new THREE.Matrix4().makeTranslation(0, 0, d * 0.18));
  } else if (type === 'allen') {
    const R = d * 0.75, H = d;
    gb.add(latheGeometry([[0, 0], [R, 0], [R, H * 0.55], [0, H * 0.55]], { segments: sg(20, 8), axis: 'z' }));
    const hexPts = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; hexPts.push(V2(d * 0.43 * Math.cos(a), d * 0.43 * Math.sin(a))); }
    gb.add(plateGeometry(circlePoints(R, 20), H * 0.45, { holes: [hexPts], bevel: d * 0.06, bevelSegments: 1 }), new THREE.Matrix4().makeTranslation(0, 0, H * 0.55 + H * 0.225 - 0.0001));
  } else if (type === 'button') {
    gb.add(latheGeometry([[0, 0], [d * 0.88, 0], [d * 0.86, d * 0.18], [d * 0.6, d * 0.45], [0, d * 0.55]], { segments: sg(20, 8), axis: 'z' }));
  } else {
    gb.add(hexGeo(d * 1.5 + 0.001, d * 0.65, { axis: 'z', center: false }));
  }
  return gb.build();
}

/**
 * Bolt (axis Z): head toward +Z with its underside at z = 0, shank from 0 to −len.
 * @param {{d?:number, len?:number, head?:'hex'|'flange'|'allen'|'button', threads?:boolean, material?:THREE.Material}} [o]
 * @example const b = bolt({ d: 0.01, len: 0.06, head: 'flange' });
 */
export function bolt(o = {}) {
  const { d = 0.008, len = 0.03, head = 'hex', threads = false, material = M.zincBolt } = o;
  const gb = new GeoBuilder().add(boltHeadGeometry(d, head));
  const r = d / 2;
  const prof = [[0, -len], [r - d * 0.08, -len], [r, -len + d * 0.08]];
  if (threads) {
    const p = d * 0.15, n = Math.floor((len * 0.6) / p);
    for (let i = 0; i < n; i++) { const y = -len + d * 0.1 + i * p; prof.push([r, y], [r - p * 0.55, y + p * 0.5]); }
  }
  prof.push([r, -0.0002], [r * 1.08, 0], [0, 0]);
  gb.add(latheGeometry(prof, { segments: sg(16, 8), axis: 'z', creaseAngle: threads ? 80 : 50 }));
  return mesh(gb.build(), material, o.name ?? 'bolt');
}

/**
 * Nut (axis Z) from z = 0 to its height. types 'hex' | 'flange' | 'nyloc' | 'acorn'.
 * @example const n = nut({ d: 0.012, type: 'nyloc' });
 */
export function nut(o = {}) {
  const { d = 0.008, type = 'hex', material = M.zincBolt } = o;
  const gb = new GeoBuilder();
  const h = d * 0.8, af = d * 1.5 + 0.001;
  if (type === 'flange') gb.add(cylGeo(d * 1.05, d * 0.15, { rIn: d / 2, axis: 'z', seg: 20, center: false }));
  gb.add(hexGeo(af, h, { axis: 'z', center: false, hole: d / 2 }), new THREE.Matrix4().makeTranslation(0, 0, type === 'flange' ? d * 0.14 : 0));
  if (type === 'acorn') gb.add(latheGeometry([[0, 0], [af * 0.48, 0], [af * 0.45, d * 0.25], [af * 0.3, d * 0.5], [0, d * 0.58]], { segments: 18, axis: 'z' }), new THREE.Matrix4().makeTranslation(0, 0, h - 0.0002));
  const m = mesh(gb.build(), material, o.name ?? 'nut');
  if (type === 'nyloc') {
    const g = grp(o.name ?? 'nut', m);
    const ins = mesh(cylGeo(af * 0.46, d * 0.3, { rIn: d / 2, axis: 'z', seg: 18, center: false, ch: d * 0.04 }), material, 'collar');
    ins.position.z = h;
    g.add(ins);
    return g;
  }
  return m;
}

/** Flat washer (axis Z) from z = 0 to t. @example const w = washer({ d: 0.01 }); */
export function washer(o = {}) {
  const { d = 0.008, od = d * 2.1, t = d * 0.16, material = M.zincBolt } = o;
  return mesh(cylGeo(od / 2, t, { rIn: d / 2 + 0.0002, axis: 'z', seg: 28, center: false, ch: t * 0.2 }), material, o.name ?? 'washer');
}

/**
 * Footpeg (right side): clevis mount at the origin (fold pivot along local X), peg extends outward along +Z.
 * serrated: MX cleats on two side rails; rubber: dual-sport rubber cover. Child 'peg' is the folding part.
 * @example const fp = footpeg({ serrated: true }); fp.peg.rotation.x = -0.4; // fold up
 */
export function footpeg(o = {}) {
  const { length = 0.1, width = 0.05, serrated = true, rubber = !serrated, folding = true, material = M.steel } = o;
  const g = grp(o.name ?? 'footpeg');
  const cl = new GeoBuilder();
  for (const x of [-0.016, 0.016]) cl.add(plateGeometry(roundedHull([[0, 0, 0.011], [0, 0.03, 0.012]]), 0.005, { holes: [{ x: 0, y: 0, r: 0.004 }], bevel: 0.0008 }), new THREE.Matrix4().compose(V3(x, 0, 0), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI / 2), V3(1, 1, 1)));
  cl.add(roundedBoxGeometry(0.04, 0.012, 0.03, 2, 0.003), new THREE.Matrix4().makeTranslation(0, 0.032, -0.01));
  g.add(mesh(cl.build(), material, 'clevis'));
  g.add(mesh(cylGeo(0.0035, 0.044, { axis: 'x', seg: 10 }), M.chrome, 'pin'));
  const peg = grp('peg');
  const pb = new GeoBuilder();
  pb.add(roundedBoxGeometry(0.024, 0.022, 0.026, 2, 0.006), new THREE.Matrix4().makeTranslation(0, 0, 0.004));
  if (serrated) {
    // side rails with cleats: outline drawn in (z, y) then rotated so it lies in the YZ plane
    const pts = [V2(0.012, -0.012)];
    const nT = Math.round(length / 0.012);
    for (let i = 0; i <= nT; i++) { const z = 0.014 + ((length - 0.02) * i) / nT; pts.push(V2(z - 0.003, 0.006), V2(z, 0.0105), V2(z + 0.003, 0.006)); }
    pts.push(V2(length, 0.004), V2(length + 0.002, -0.008), V2(length - 0.004, -0.012));
    const rail = plateGeometry(pts, 0.004, { bevel: 0.0006, bevelSegments: 1, creaseAngle: 30 });
    rail.rotateY(-Math.PI / 2);
    for (const x of [-width / 2 + 0.002, width / 2 - 0.002]) pb.add(rail, new THREE.Matrix4().makeTranslation(x, 0, 0));
    for (const z of [0.03, 0.06, length - 0.008]) pb.add(cylGeo(0.0035, width - 0.004, { axis: 'x', seg: 10 }), new THREE.Matrix4().makeTranslation(0, -0.006, z));
  } else {
    pb.add(roundedBoxGeometry(0.03, 0.02, length - 0.01, 2, 0.006), new THREE.Matrix4().makeTranslation(0, -0.002, length / 2 + 0.006));
  }
  peg.add(mesh(pb.build(), material, 'pegBody'));
  if (rubber) {
    const rb = new GeoBuilder();
    rb.add(roundedBoxGeometry(width * 0.9, 0.024, length - 0.016, 3, 0.008), new THREE.Matrix4().makeTranslation(0, 0.004, length / 2 + 0.01));
    for (let i = 0; i < 6; i++) rb.add(roundedBoxGeometry(width * 0.85, 0.004, 0.005, 1, 0.0015), new THREE.Matrix4().makeTranslation(0, 0.017, 0.025 + i * ((length - 0.035) / 5)));
    peg.add(mesh(rb.build(), M.rubber, 'rubber'));
  }
  g.add(peg);
  g.peg = peg;
  g.userData = { foldAxis: V3(1, 0, 0), folding };
  return g;
}

/** arm helper: flat lever arm sweep through XY points at z, section h (Y) × t (Z) */
function armGeometry(points, h = 0.014, t = 0.008, z = 0) {
  const pts = splinePath(points.map(([x, y]) => [x, y, z]), sg(20, 8));
  return sweepGeometry(roundedRectPoints(t, h, Math.min(t, h) * 0.35, 2), pts, { up: [0, 0, 1], frame: 'up', creaseAngle: 70 });
}

/**
 * Gear-shift lever (right-side convention; shifters are on the LEFT → use mirrorZ). Splined pinch boss on the
 * shift shaft at the origin (axis Z), arm forward (+X), toe peg at the tip pointing outward (+Z).
 * @example const sl = mirrorZ(shiftLever({ length: 0.17 }));
 */
export function shiftLever(o = {}) {
  const { length = 0.17, material = M.steel } = o;
  const g = grp(o.name ?? 'shiftLever');
  const gb = new GeoBuilder();
  gb.add(cylGeo(0.014, 0.018, { rIn: 0.007, axis: 'z', seg: 22, ch: 0.0015 }), new THREE.Matrix4().makeTranslation(0, 0, 0.009));
  gb.add(armGeometry([[0, 0], [length * 0.5, -0.012], [length, -0.008]], 0.014, 0.008, 0.012));
  gb.add(boltHeadGeometry(0.006, 'hex'), new THREE.Matrix4().compose(V3(-0.012, 0.012, 0.009), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -Math.PI / 2), V3(1, 1, 1)));
  g.add(mesh(gb.build(), material, 'arm'));
  const tip = grp('tip');
  tip.position.set(length, -0.008, 0.012);
  tip.add(mesh(cylGeo(0.008, 0.012, { axis: 'z', seg: 14, ch: 0.0015 }), material, 'tipPivot'));
  const toe = mesh(latheGeometry([[0, 0], [0.008, 0], [0.008, 0.045], [0.006, 0.05], [0, 0.05]], { segments: 16, axis: 'z' }), M.rubber, 'toePeg');
  toe.position.z = 0.004;
  tip.add(toe);
  g.add(tip);
  return g;
}

/**
 * Rear brake pedal (right side): pivot boss at the origin (axis Z), arm forward (+X) to a serrated pad pointing
 * outward (+Z), downward tab with clevis hole for the master-cylinder push rod.
 * @example const bp = brakePedal({ length: 0.2 });
 */
export function brakePedal(o = {}) {
  const { length = 0.2, material = M.steel } = o;
  const g = grp(o.name ?? 'brakePedal');
  const gb = new GeoBuilder();
  gb.add(cylGeo(0.015, 0.02, { rIn: 0.008, axis: 'z', seg: 22, ch: 0.0015 }));
  gb.add(armGeometry([[0, 0], [length * 0.55, 0.004], [length, 0.018]], 0.016, 0.009, 0));
  gb.add(plateGeometry(roundedHull([[0, 0, 0.012], [0.006, -0.05, 0.008]]), 0.007, { holes: [{ x: 0.006, y: -0.05, r: 0.0035 }], bevel: 0.001 }), new THREE.Matrix4().makeTranslation(0, 0, -0.006));
  // pad with cleats pointing outward
  const pad = [V2(0, -0.01)];
  for (let i = 0; i < 4; i++) pad.push(V2(0.008 + i * 0.01, 0.009), V2(0.012 + i * 0.01, 0.013), V2(0.016 + i * 0.01, 0.009));
  pad.push(V2(0.05, -0.008), V2(0.045, -0.012));
  const pg = plateGeometry(pad, 0.026, { bevel: 0.001, creaseAngle: 30 });
  pg.rotateY(-Math.PI / 2); // outline z along +Z
  gb.add(pg, new THREE.Matrix4().makeTranslation(length, 0.018, 0.0));
  g.add(mesh(gb.build(), material, 'pedal'));
  g.add(mesh(cylGeo(0.0028, 0.03, { axis: 'z', seg: 8 }), M.zincBolt, 'clevisPin').translateX(0.006).translateY(-0.05));
  return g;
}

/**
 * Kick-start lever (right side): splined boss at the origin (axis Z), arm down (−Y) with an outward dog-leg,
 * folding pedal at the end (child 'pedal', fold about local Y). Rotate the whole object about Z for rest/kick.
 * @example const ks = kickstarter({ length: 0.2 }); ks.rotation.z = 2.3; // stowed pointing back-up
 */
export function kickstarter(o = {}) {
  const { length = 0.2, material = M.steel } = o;
  const g = grp(o.name ?? 'kickstarter');
  const gb = new GeoBuilder();
  gb.add(cylGeo(0.017, 0.022, { rIn: 0.009, axis: 'z', seg: 22, ch: 0.002 }), new THREE.Matrix4().makeTranslation(0, 0, 0.011));
  const pts = bentPath([[0, 0, 0.016], [0, -length * 0.25, 0.03], [0, -length, 0.03]], 0.04, {});
  gb.add(sweepGeometry(roundedRectPoints(0.018, 0.011, 0.004, 2), pts, { up: [1, 0, 0], frame: 'up', creaseAngle: 70 }));
  gb.add(boltHeadGeometry(0.006, 'hex'), new THREE.Matrix4().compose(V3(0.02, 0, 0.011), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI / 2), V3(1, 1, 1)));
  g.add(mesh(gb.build(), material, 'arm'));
  const pedal = grp('pedal');
  pedal.position.set(0, -length, 0.03);
  pedal.add(mesh(cylGeo(0.009, 0.02, { seg: 14, ch: 0.002 }), material, 'pedalPivot'));
  const pp = new GeoBuilder();
  pp.add(latheGeometry([[0, 0], [0.01, 0], [0.011, 0.01], [0.011, 0.055], [0.009, 0.06], [0, 0.06]], { segments: 14, axis: 'z' }), new THREE.Matrix4().makeTranslation(0, -0.004, 0.006));
  pedal.add(mesh(pp.build(), M.rubber, 'pedalPeg'));
  g.add(pedal);
  g.pedal = pedal;
  return g;
}

/**
 * Side stand: pivot boss at the origin (axis Z), leg straight down (−Y) to a foot pad; spring tab near the pivot.
 * Rotate about Z (and a little about X for splay) for up/down positions.
 * @example const st = sidestand({ length: 0.32 }); st.rotation.z = -1.4; // folded up along the frame
 */
export function sidestand(o = {}) {
  const { length = 0.32, material = M.blackSteel } = o;
  const g = grp(o.name ?? 'sidestand');
  const gb = new GeoBuilder();
  gb.add(cylGeo(0.016, 0.03, { rIn: 0.006, axis: 'z', seg: 22, ch: 0.002 }));
  gb.add(bentTube([[0, -0.01, 0], [0.004, -length * 0.5, 0.012], [0, -length + 0.01, 0.02]], 0.0105, { bendRadius: 0.2 }).geometry);
  gb.add(plateGeometry(roundedRectPoints(0.06, 0.045, 0.01, 3), 0.005, { bevel: 0.0012 }), new THREE.Matrix4().compose(V3(0.006, -length, 0.024), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -Math.PI / 2), V3(1, 1, 1)));
  gb.add(plateGeometry(roundedHull([[0, 0, 0.007], [0.035, 0.01, 0.006]]), 0.004, { holes: [{ x: 0.035, y: 0.01, r: 0.003 }], bevel: 0.0008 }), new THREE.Matrix4().makeTranslation(0.006, -0.03, 0.008));
  g.add(mesh(gb.build(), material, 'stand'));
  return g;
}

/**
 * Skid / bash plate under the engine: runs along X from rear (−length/2) to front, curving up at the front by frontRise,
 * sides rolled up. Origin = centre of the flat bottom (top face of the plate at y ≈ 0).
 * @example const sp = skidPlate({ length: 0.36, width: 0.2, frontRise: 0.12 });
 */
export function skidPlate(o = {}) {
  const { length = 0.36, width = 0.2, frontRise = 0.12, thickness = 0.004, sideRise = 0.03, material = M.aluminum } = o;
  const g = grp(o.name ?? 'skidPlate');
  const L = length / 2;
  const pts = [[-L, 0, 0], [0, -0.004, 0], [L * 0.75, 0, 0], [L + frontRise * 0.3, frontRise * 0.5, 0], [L + frontRise * 0.45, frontRise, 0]];
  g.add(mesh(shellGeometry(pts, { width: [width * 0.9, width, width, width * 0.8, width * 0.65], thickness, crown: -0.004, lip: -sideRise, lipWidth: 0.25, up: [0, 1, 0], samples: sg(30, 10) }), material, 'plate'));
  const bh = new GeoBuilder();
  for (const [x, z] of [[-L * 0.7, 0.07], [-L * 0.7, -0.07], [L * 0.4, 0.07], [L * 0.4, -0.07]]) bh.add(boltHeadGeometry(0.006, 'button'), new THREE.Matrix4().compose(V3(x, -thickness / 2, z), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), V3(1, 1, 1)));
  g.add(mesh(bh.build(), M.stainless, 'bolts'));
  return g;
}

/**
 * Chain guide (under the swingarm, around the lower chain run): two plastic walls with ramped ends + bottom
 * bridge, steel bracket on top. Along X, origin = top centre (mount face), chain passes through at y ≈ −height/2.
 * @example const cg = chainGuide({ length: 0.12 });
 */
export function chainGuide(o = {}) {
  const { length = 0.12, height = 0.05, gap = 0.024, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'chainGuide');
  const L = length / 2;
  const side = [[-L, -0.012], [-L + 0.02, -height], [L - 0.02, -height], [L, -0.012], [L, 0], [-L, 0]];
  const gb = new GeoBuilder();
  const win = height > 0.035 && length > 0.08 ? [{ slot: [-L + 0.032, -height * 0.48, L - 0.032, -height * 0.48], r: Math.min(0.009, height * 0.18) }] : [];
  for (const s of [-1, 1]) gb.add(plateGeometry(filletPolygon(side, 0.006, 3), 0.006, { bevel: 0.001, holes: win }), new THREE.Matrix4().makeTranslation(0, 0, s * (gap / 2 + 0.003)));
  gb.add(roundedBoxGeometry(length - 0.044, 0.008, gap + 0.012, 2, 0.002), new THREE.Matrix4().makeTranslation(0, -height + 0.004, 0));
  g.add(mesh(gb.build(), material, 'guide'));
  const br = roundedBox(length * 0.7, 0.004, gap + 0.02, 0.0015, { material: M.steel, name: 'bracket' });
  br.position.y = 0.002;
  g.add(br);
  return g;
}

/**
 * Chain slider pad wrapping the top/inner side of a swingarm arm (U-channel). Along X, centred; open side −Z.
 * @example const cs = chainSlider({ length: 0.3, armH: 0.06, armW: 0.034 });
 */
export function chainSlider(o = {}) {
  const { length = 0.3, armH = 0.06, armW = 0.034, thickness = 0.006, material = M.blackPlastic } = o;
  const t = thickness, h = armH / 2, w = armW / 2;
  const u = [[-w, h + t], [w + t, h + t], [w + t, -h - t], [-w, -h - t], [-w, -h], [w, -h], [w, h], [-w, h]];
  const prof = filletPolygon(u.map(([z, y]) => [z, y]), [0.002, 0.005, 0.005, 0.002, 0.001, 0.002, 0.002, 0.001], 2);
  const pts = [V3(-length / 2, 0, 0), V3(length / 2, 0, 0)];
  return mesh(sweepGeometry(prof, pts, { up: [0, 1, 0], frame: 'up', creaseAngle: 50 }), material, o.name ?? 'chainSlider');
}

function radiatorCoreMaterial(w, h) {
  const key = `radCore:${w.toFixed(3)}:${h.toFixed(3)}`;
  return libMat(key, () => {
    if (!hasDOM()) return M.radiatorCore;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    c.fillStyle = '#2a2b2d'; c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#6a6c70';
    for (let y = 0; y < 64; y += 4) c.fillRect(0, y, 64, 1);
    c.fillStyle = '#141516';
    for (let x = 0; x < 64; x += 16) c.fillRect(x, 0, 4, 64);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(w / 0.032, h / 0.016);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, metalness: 0.6, roughness: 0.6 });
  });
}

/**
 * Radiator: finned core (textured) between top & bottom tanks, side channels with mount tabs, filler neck and
 * hose necks. Core in the XY plane facing ±Z (w along X, h along Y, d along Z). Centred.
 * @returns {THREE.Group} userData { inlet, outlet } hose-neck end points
 * @example const rad = radiator({ w: 0.24, h: 0.3, d: 0.035 });
 */
export function radiator(o = {}) {
  const { w = 0.24, h = 0.3, d = 0.035, filler = true, material = M.aluminum } = o;
  const g = grp(o.name ?? 'radiator');
  const tankH = 0.03;
  const core = roundedBox(w, h - 2 * tankH, d, 0.0015, { material: radiatorCoreMaterial(w, h - 2 * tankH), name: 'core' });
  g.add(core);
  const tb = new GeoBuilder();
  for (const s of [-1, 1]) tb.add(roundedBoxGeometry(w + 0.004, tankH, d + 0.008, 3, 0.008), new THREE.Matrix4().makeTranslation(0, s * (h / 2 - tankH / 2), 0));
  for (const s of [-1, 1]) {
    tb.add(roundedBoxGeometry(0.008, h - 2 * tankH, d + 0.004, 1, 0.0015), new THREE.Matrix4().makeTranslation(s * (w / 2 + 0.004), 0, 0));
    tb.add(plateGeometry(roundedHull([[0, 0, 0.009], [s * 0.02, 0, 0.009]]), 0.003, { holes: [{ x: s * 0.02, y: 0, r: 0.004 }], bevel: 0.0006 }), new THREE.Matrix4().compose(V3(s * (w / 2 + 0.006), h * 0.25, 0), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), V3(1, 1, 1)));
  }
  const neck = latheGeometry([[0.0105, 0], [0.0135, 0], [0.0135, 0.026], [0.015, 0.029], [0.0135, 0.032], [0.0135, 0.04], [0.0105, 0.04], [0.0105, 0]], { segments: 22, closed: true });
  const inPos = V3(w * 0.3, h / 2 - tankH / 2, -d / 2), outPos = V3(-w * 0.3, -h / 2 + tankH / 2, -d / 2);
  tb.add(neck, new THREE.Matrix4().compose(inPos, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(0, 0, -1)), V3(1, 1, 1)));
  tb.add(neck, new THREE.Matrix4().compose(outPos, new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(0, 0, -1)), V3(1, 1, 1)));
  if (filler) tb.add(latheGeometry([[0.012, 0], [0.016, 0], [0.016, 0.02], [0.012, 0.02], [0.012, 0]], { segments: 24, closed: true }), new THREE.Matrix4().makeTranslation(-w * 0.32, h / 2, 0));
  g.add(mesh(tb.build(), material, 'tanks'));
  if (filler) {
    const cap = mesh(latheGeometry([[0, 0], [0.022, 0], [0.022, 0.006], [0.019, 0.01], [0.006, 0.011], [0.006, 0.016], [0, 0.016]], { segments: 28 }), M.chrome, 'cap');
    cap.position.set(-w * 0.32, h / 2 + 0.019, 0);
    g.add(cap);
  }
  g.userData = { inlet: inPos.clone().add(V3(0, 0, -0.04)), outlet: outPos.clone().add(V3(0, 0, -0.04)) };
  return g;
}

/**
 * Radiator guard / louvre grille in the XY plane facing +Z: frame with window + tilted horizontal slats.
 * @example const lg = radiatorGuard({ w: 0.24, h: 0.3, louvres: 10 });
 */
export function radiatorGuard(o = {}) {
  const { w = 0.24, h = 0.3, louvres = 10, angle = 35, material = M.aluminum } = o;
  const g = grp(o.name ?? 'radiatorGuard');
  const frame = plateGeometry(roundedRectPoints(w, h, 0.012, 4), 0.003, { holes: [roundedRectPoints(w - 0.024, h - 0.024, 0.006, 3)], bevel: 0.0006 });
  g.add(mesh(frame, material, 'frame'));
  const sl = new GeoBuilder();
  const slat = roundedBoxGeometry(w - 0.022, 0.02, 0.0018, 1, 0.0006);
  for (let i = 0; i < louvres; i++) {
    const y = -h / 2 + 0.02 + ((h - 0.04) * (i + 0.5)) / louvres;
    sl.add(slat, new THREE.Matrix4().compose(V3(0, y, 0.004), new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), angle * DEG), V3(1, 1, 1)));
  }
  g.add(mesh(sl.build(), material, 'louvres'));
  return g;
}

/**
 * Control cable (throttle / clutch / choke / speedo): black outer along a smooth path, chrome ferrules
 * at both ends, inner wire poking out of the end. Optional barrel adjuster at the start.
 * @example const c = cable([[1.1,1.1,0.3],[1.0,0.95,0.25],[0.8,0.75,0.1],[0.62,0.6,0.08]], { adjuster: true });
 */
export function cable(points, o = {}) {
  const { r = 0.0032, ferrules = true, adjuster = false, material = M.blackPlastic } = o;
  const g = grp(o.name ?? 'cable');
  const pts = splinePath(points, null);
  g.add(mesh(sweepGeometry(circlePoints(r, sg(8, 5)), pts, { creaseAngle: 180 }), material, 'sheath'));
  const n = pts.length;
  if (ferrules) {
    const fg = new GeoBuilder();
    const f = latheGeometry([[0, 0], [r + 0.0012, 0], [r + 0.0012, 0.016], [r * 0.5, 0.02], [0, 0.02]], { segments: 12 });
    const wire = cylGeo(0.0009, 0.02, { seg: 6, center: false });
    for (const [i, j] of [[0, 1], [n - 1, n - 2]]) {
      const d = pts[i].clone().sub(pts[j]).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
      fg.add(f, new THREE.Matrix4().compose(pts[i].clone().addScaledVector(d, -0.012), q, V3(1, 1, 1)));
      fg.add(wire, new THREE.Matrix4().compose(pts[i].clone().addScaledVector(d, 0.006), q, V3(1, 1, 1)));
    }
    if (adjuster) {
      const d = pts[0].clone().sub(pts[1]).normalize();
      fg.add(latheGeometry([[0, 0], [0.006, 0], [0.006, 0.014], [0.0045, 0.016], [0.0045, 0.026], [0, 0.026]], { segments: 14 }), new THREE.Matrix4().compose(pts[0].clone().addScaledVector(d, -0.004), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d), V3(1, 1, 1)));
    }
    g.add(mesh(fg.build(), M.chrome, 'ferrules'));
  }
  g.userData.path = pts;
  return g;
}

// ═════════════════════════════════════════════════════════════════════════════
// §12  UTILITIES
// ═════════════════════════════════════════════════════════════════════════════

/** Reverse triangle winding of a geometry in place (indexed or not). */
export function flipWinding(geo) {
  if (geo.index) {
    const a = geo.index.array;
    for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
    geo.index.needsUpdate = true;
  } else {
    for (const name of Object.keys(geo.attributes)) {
      const at = geo.attributes[name], s = at.itemSize, arr = at.array;
      for (let i = 0; i < at.count; i += 3) for (let k = 0; k < s; k++) { const a = (i + 1) * s + k, b = (i + 2) * s + k; const t = arr[a]; arr[a] = arr[b]; arr[b] = t; }
      at.needsUpdate = true;
    }
  }
  return geo;
}

/** Mirror a geometry across the XY plane (z → −z) in place, fixing normals & winding. */
export function mirrorGeometryZ(geo) {
  geo.scale(1, 1, -1); // scales positions; normals are transformed by the normal matrix (z flipped)
  flipWinding(geo);
  geo.computeBoundingSphere();
  return geo;
}

const _mirrorCache = new WeakMap();
/**
 * Deep-clone an object mirrored to the other side of the bike (z → −z), baking mirrored geometry
 * (correct winding & normals, no negative scales). Positions/rotations of all descendants are mirrored;
 * the root's own transform too when mirrorPosition (default). Geometries are shared between mirrored copies.
 * Note: functions attached to the object (setLength, update…) are NOT carried over; named children are.
 * @example const leftPeg = mirrorZ(footpeg()); leftPeg.position.set(0.78, 0.38, -0.17);
 */
export function mirrorZ(object, { mirrorPosition = true } = {}) {
  const c = object.clone(true);
  const fix = (o, isRoot) => {
    if (!isRoot || mirrorPosition) {
      o.position.z = -o.position.z;
      const q = o.quaternion;
      o.quaternion.set(-q.x, -q.y, q.z, q.w);
    }
    if (o.isMesh) {
      let mg = _mirrorCache.get(o.geometry);
      if (!mg) { mg = mirrorGeometryZ(o.geometry.clone()); _mirrorCache.set(o.geometry, mg); }
      o.geometry = mg;
      if (o.isInstancedMesh) {
        const S = new THREE.Matrix4().makeScale(1, 1, -1), m = new THREE.Matrix4();
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(S).multiply(S); o.setMatrixAt(i, m); }
        o.instanceMatrix.needsUpdate = true;
      }
    }
  };
  fix(c, true);
  c.traverse((o) => { if (o !== c) fix(o, false); });
  // re-link convenient named handles that exist as children
  for (const k of ['blade', 'peg', 'pedal', 'needle', 'stanchion', 'slider', 'upper', 'lower', 'tip']) { const ch = c.getObjectByName(k); if (ch) c[k] = ch; }
  return c;
}

/**
 * Orient an object so its local `axis` ('x'|'y'|'z', default 'y') points from `start` to `end`, positioned at start.
 * Optional `up` keeps the object's roll stable (its local up-ish axis toward `up`).
 * userData.axisLength = |end − start|. @example placeOnAxis(shock({length: 0.4}), [0.4,0.35,0], [0.62,0.72,0]);
 */
export function placeOnAxis(obj, start, end, { axis = 'y', up = null } = {}) {
  const a = toV3(start), b = toV3(end);
  const d = b.clone().sub(a);
  const len = d.length();
  d.normalize();
  const local = { x: V3(1, 0, 0), y: V3(0, 1, 0), z: V3(0, 0, 1) }[axis];
  const q = new THREE.Quaternion().setFromUnitVectors(local, d);
  if (up) {
    const ref = { x: V3(0, 1, 0), y: V3(0, 0, 1), z: V3(0, 1, 0) }[axis].applyQuaternion(q);
    const u = toV3(up).addScaledVector(d, -toV3(up).dot(d)).normalize();
    const ang = Math.atan2(V3().crossVectors(ref, u).dot(d), ref.dot(u));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(d, ang));
  }
  obj.position.copy(a);
  obj.quaternion.copy(q);
  obj.userData.axisLength = len;
  return obj;
}

/** Place on a circle in the local XY plane (calipers on a disc): position (r cos a, r sin a, z), local +Y radial. */
export function placeOnCircle(obj, radius, angle, z = 0) {
  obj.position.set(radius * Math.cos(angle), radius * Math.sin(angle), z);
  obj.rotation.set(0, 0, angle - Math.PI / 2);
  return obj;
}

/** Set transform in one call: place(obj, [x,y,z], [rxDeg, ryDeg, rzDeg], scale). Returns obj. */
export function place(obj, pos = [0, 0, 0], rotDeg = [0, 0, 0], scale = 1) {
  obj.position.copy(toV3(pos));
  obj.rotation.set(rotDeg[0] * DEG, rotDeg[1] * DEG, rotDeg[2] * DEG);
  if (Array.isArray(scale)) obj.scale.set(...scale); else obj.scale.setScalar(scale);
  return obj;
}
/** Alias of place(). */
export const applyTransform = place;

/** Bake an object's own transform into its mesh geometries (and children), resetting it to identity. */
export function bakeTransform(obj) {
  obj.updateMatrix();
  const m = obj.matrix.clone();
  if (obj.isMesh) { obj.geometry = obj.geometry.clone().applyMatrix4(m); if (m.determinant() < 0) flipWinding(obj.geometry); }
  else for (const c of obj.children) c.applyMatrix4(m);
  obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.scale.set(1, 1, 1);
  return obj;
}

/**
 * Merge all (non-instanced) meshes under `root` into one mesh per material (transforms baked relative to root).
 * Keeps root.userData and name. InstancedMeshes are kept as-is. Use on finished sub-assemblies to cut draw calls.
 * @returns {THREE.Group}
 * @example const engineCases = mergeByMaterial(caseGroup);
 */
export function mergeByMaterial(root, { name = null } = {}) {
  const out = new THREE.Group();
  out.name = name ?? root.name;
  out.userData = { ...root.userData };
  out.position.copy(root.position); out.quaternion.copy(root.quaternion); out.scale.copy(root.scale);
  const saved = [root.position.clone(), root.quaternion.clone(), root.scale.clone(), root.parent];
  root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.set(1, 1, 1);
  if (root.parent) root.parent.remove(root);
  const map = collectByMaterial(root);
  let i = 0;
  for (const [mat, list] of map) {
    out.add(mesh(mergeGeometryEntries(list), mat, `merged_${i++}`));
  }
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isInstancedMesh) { const c = o.clone(); o.updateMatrixWorld(); c.applyMatrix4(o.matrixWorld); out.add(c); } });
  root.position.copy(saved[0]); root.quaternion.copy(saved[1]); root.scale.copy(saved[2]);
  if (saved[3]) saved[3].add(root);
  return out;
}

/** Triangle count of everything under obj (instanced meshes counted × instances). */
export function countTriangles(obj) {
  let n = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    const t = (g.index ? g.index.count : g.attributes.position.count) / 3;
    n += t * (o.isInstancedMesh ? o.count : 1);
  });
  return n;
}
