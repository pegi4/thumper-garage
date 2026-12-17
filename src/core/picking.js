// ─────────────────────────────────────────────────────────────────────────────
// Picking & part display styles.
//
//  Picker      — hover / click / double-click raycasting on BikeModel parts.
//  PartStyler  — per-mesh material OVERRIDES (ghost, x-ray, hidden) applied by
//                swapping mesh.material for cached clones/shaders and restoring the
//                original afterwards. Shared materials from materials.js are NEVER mutated.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

// Parts that are engine internals (stay solid in X-ray).
const INTERNAL_RE = /(piston|conrod|con_rod|connecting|crank|flywheel|cam(?!_?cover)|camshaft|valve(?!_?cover)|rocker|tappet|bucket|lifter|spring|retainer|collet|wrist|gudgeon|ring|bearing|bush|balancer|gear|clutch_(basket|hub|plate|disc|spring|pressure)|friction|plate|shaft|sprocket_drive|primary|oil_pump|pump_rotor|rotor|stator|timing|chain_cam|cam_chain|tensioner|starter_(clutch|gear|idler)|kick_(shaft|gear|idler)|selector|shift_(drum|fork)|fork_shift|drum|spark_plug|plug_tip|combustion|injector|needle|jet|float|slide|diaphragm)/i;
// Parts that form the "shell" made see-through in X-ray.
const SHELL_RE = /(case|cover|cylinder(?!_?stud)|barrel|head(?!light|_?stock|_?bearing|_?lamp|_?pipe)|block|housing|sump|jug|cowl|shroud|panel|fender|mudguard|guard|tank|seat|fairing|screen|number_?plate|side_?cover|airbox|air_box|bodywork|skid|bash|radiator_cover|chain_?guard|sprocket_?cover|stator_?cover|clutch_?cover|ignition_?cover|magneto)/i;

const XRAY_GROUPS = new Set(['bodywork']);

/** Fresnel "x-ray" shader material. */
function makeXrayMaterial(color, { base = 0.06, rim = 0.75, power = 2.2, tint = 0.55 } = {}) {
  const c = new THREE.Color(color ?? 0x88b4ff);
  const target = new THREE.Color(0x7ec8ff);
  c.lerp(target, tint);
  return new THREE.ShaderMaterial({
    name: 'xray',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: c }, uBase: { value: base }, uRim: { value: rim }, uPow: { value: power } },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV;
      #include <common>
      #include <batching_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() {
        #include <batching_vertex>
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        #include <logdepthbuf_vertex>
        vN = normalize(transformedNormal);
        vV = normalize(-mvPosition.xyz);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uBase; uniform float uRim; uniform float uPow;
      varying vec3 vN; varying vec3 vV;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float a = clamp(uBase + uRim * pow(f, uPow), 0.0, 1.0);
        gl_FragColor = vec4(uColor * (0.35 + 1.1 * f), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class PartStyler {
  constructor() {
    this.model = null;
    this._meshesByPart = new Map();
    this._orig = new Map(); // mesh → { material, visible }
    this._cache = new Map(); // key → material
    this._styles = new Map(); // partId → style
    this.ghostMat = makeXrayMaterial(0x9aa8b8, { base: 0.015, rim: 0.22, power: 2.5, tint: 0.2 });
    this.ghostMat.name = 'ghost';
  }

  setModel(model) {
    this.reset();
    this.model = model;
    this._meshesByPart.clear();
    this._internal = new Set();
    this._shell = new Set();
    if (!model) return;
    model.root.traverse((o) => {
      if (o.isMesh && o.userData.partId) {
        const id = o.userData.partId;
        if (!this._meshesByPart.has(id)) this._meshesByPart.set(id, []);
        this._meshesByPart.get(id).push(o);
      }
    });
    // Classify parts for X-ray.
    const r = model.rig || {};
    const internalNodes = [r.crank, r.piston, r.conrod, ...(r.cams || []), ...(r.intakeValves || []), ...(r.exhaustValves || [])].filter(Boolean);
    const isUnder = (obj, nodes) => { for (let o = obj; o; o = o.parent) if (nodes.includes(o)) return true; return false; };
    for (const p of model.parts) {
      const key = `${p.id} ${p.name}`;
      const internal = isUnder(p.object, internalNodes) || (INTERNAL_RE.test(key) && !SHELL_RE.test(p.id));
      if (internal && (p.group === 'engine' || p.group === 'drivetrain' || p.group === 'cooling' || p.group === 'electrical' || p.group === 'fuel')) { this._internal.add(p.id); continue; }
      if (XRAY_GROUPS.has(p.group) || SHELL_RE.test(key)) this._shell.add(p.id);
    }
  }

  meshesOf(partId) { return this._meshesByPart.get(partId) || []; }
  isInternal(partId) { return this._internal?.has(partId); }
  isShell(partId) { return this._shell?.has(partId); }
  styleOf(partId) { return this._styles.get(partId) || 'normal'; }

  /**
   * Apply styles. styleFn(part) → 'normal' | 'xray' | 'ghost' | 'hidden'.
   */
  apply(styleFn) {
    if (!this.model) return;
    for (const p of this.model.parts) {
      const st = styleFn(p) || 'normal';
      const prev = this._styles.get(p.id) || 'normal';
      if (st === prev) continue;
      this._styles.set(p.id, st);
      for (const mesh of this.meshesOf(p.id)) this._styleMesh(mesh, st);
    }
  }

  _styleMesh(mesh, st) {
    if (!this._orig.has(mesh)) this._orig.set(mesh, { material: mesh.material, visible: mesh.visible, castShadow: mesh.castShadow });
    const o = this._orig.get(mesh);
    if (st === 'normal') {
      mesh.material = o.material; mesh.visible = o.visible; mesh.castShadow = o.castShadow;
      this._orig.delete(mesh);
      return;
    }
    if (st === 'hidden') { mesh.material = o.material; mesh.visible = false; return; }
    mesh.visible = o.visible;
    mesh.castShadow = false;
    if (st === 'ghost') mesh.material = Array.isArray(o.material) ? o.material.map(() => this.ghostMat) : this.ghostMat;
    else if (st === 'xray') mesh.material = Array.isArray(o.material) ? o.material.map((m) => this._xrayFor(m)) : this._xrayFor(o.material);
  }

  _xrayFor(mat) {
    const key = `xray:${mat?.uuid}`;
    if (!this._cache.has(key)) {
      const col = mat?.color ? mat.color.clone() : new THREE.Color(0x88aaff);
      // keep bodywork colours recognisable but light
      this._cache.set(key, makeXrayMaterial(col, { base: 0.05, rim: 0.7, power: 2.0, tint: 0.45 }));
    }
    return this._cache.get(key);
  }

  /** Restore all original materials. */
  reset() {
    for (const [mesh, o] of this._orig) { mesh.material = o.material; mesh.visible = o.visible; mesh.castShadow = o.castShadow; }
    this._orig.clear();
    this._styles.clear();
  }

  dispose() {
    this.reset();
    for (const m of this._cache.values()) m.dispose();
    this._cache.clear();
  }
}

/** Raycast picking of parts with hover/click/double-click and drag rejection. */
export class Picker {
  /**
   * @param {import('./viewer.js').Viewer} viewer
   * @param {{ canPick?:(partId:string)=>number, onHover?:Function, onSelect?:Function, onDouble?:Function }} o
   *   canPick returns 0 = not pickable, 1 = low priority (x-ray shell), 2 = normal
   */
  constructor(viewer, { canPick = () => 2, onHover = () => {}, onSelect = () => {}, onDouble = () => {} } = {}) {
    this.viewer = viewer;
    this.canPick = canPick;
    this.onHover = onHover;
    this.onSelect = onSelect;
    this.onDouble = onDouble;
    this.enabled = true;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.hoverId = null;
    this.lastHit = null;
    this.pointer = { x: 0, y: 0, inside: false };
    this._targets = [];
    this._down = null;
    this._pendingMove = false;

    const el = viewer.renderer.domElement;
    el.addEventListener('pointermove', (e) => {
      this.pointer.x = e.clientX; this.pointer.y = e.clientY; this.pointer.inside = true;
      this._buttons = e.buttons;
      this._pendingMove = true;
    });
    el.addEventListener('pointerleave', () => { this.pointer.inside = false; this._setHover(null, null); });
    el.addEventListener('pointerdown', (e) => { this._down = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button }; });
    el.addEventListener('pointerup', (e) => {
      const d = this._down; this._down = null;
      if (!d || !this.enabled || d.button !== 0) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || performance.now() - d.t > 600) return;
      const hit = this.pick(e.clientX, e.clientY);
      this.onSelect(hit ? hit.partId : null, hit, e);
    });
    el.addEventListener('dblclick', (e) => {
      if (!this.enabled) return;
      const hit = this.pick(e.clientX, e.clientY);
      if (hit) this.onDouble(hit.partId, hit, e);
    });
  }

  setModel(model) {
    this._targets = model ? model.pickables() : [];
    this._setHover(null, null);
  }

  /** Call once per frame — processes pending hover with at most one raycast. */
  update() {
    if (!this._pendingMove) return;
    this._pendingMove = false;
    if (!this.enabled || !this.pointer.inside || this._buttons) { if (!this._buttons) this._setHover(null, null); return; }
    const hit = this.pick(this.pointer.x, this.pointer.y);
    this._setHover(hit ? hit.partId : null, hit);
  }

  _setHover(id, hit) {
    this.lastHit = hit;
    if (id === this.hoverId) { if (hit) this.onHover(id, hit, true); return; }
    this.hoverId = id;
    this.onHover(id, hit, false);
  }

  pick(clientX, clientY) {
    if (!this._targets.length) return null;
    const rect = this.viewer.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.viewer.camera);
    const vis = this._targets.filter((m) => isVisibleChain(m));
    const hits = this.ray.intersectObjects(vis, false);
    let fallback = null;
    for (const h of hits) {
      const id = h.object.userData.partId;
      const pr = this.canPick(id);
      if (pr >= 2) return { partId: id, point: h.point.clone(), object: h.object, distance: h.distance };
      if (pr === 1 && !fallback) fallback = { partId: id, point: h.point.clone(), object: h.object, distance: h.distance };
    }
    return fallback;
  }
}

function isVisibleChain(o) {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}
