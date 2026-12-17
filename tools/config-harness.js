// Temporary standalone harness for the configurator (tools/config-test.html) — does NOT use src/main.js.
// Default: the placeholder bike + a stub stock silencer + DECLARED slot stubs (exercises the explicit slot contract).
// ?bike=<id>: a real bike (exercises slot inference). Screenshot:
//   node tools/shot.mjs --page tools/config-test.html --out <dir> "cfgtab=exhaust" "bike=dr650se&set=exhaust:…&view=exhaust"
import * as THREE from 'three';
import { Viewer } from '../src/core/viewer.js';
import { SPECS } from '../src/data/specs.js';
import { bikeById } from '../src/bikes/registry.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';
import { M, paint } from '../src/core/materials.js';
import { tire as tirePrim } from '../src/core/primitives.js';
import { rimMaterial } from '../src/core/aftermarket/materials.js';
import { initConfigurator, registerRuntimePart, buildOptions } from '../src/config/index.js';

const Q = new URLSearchParams(location.search);
const SHOT = Q.has('shot');
const realBike = Q.get('bike');
const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message)));

const viewer = new Viewer(document.getElementById('stage'), { shot: SHOT });
const state = { bikeId: realBike && bikeById(realBike) ? realBike : 'dr650se', colorIndex: +(Q.get('color') || 0), placeholder: !realBike };
let model = null;
const soundCalls = [];
const sound = {
  bikeId: state.bikeId, exhaustId: null, intakeId: null,
  setExhaust(id, o = {}) { this.exhaustId = id; soundCalls.push(['setExhaust', id, o.knobs || {}, !!o.instant]); },
  setIntake(id) { this.intakeId = id; soundCalls.push(['setIntake', id]); },
};

async function build(id, colorIndex) {
  const specs = SPECS[id];
  if (state.placeholder) return placeholderWithSlots(specs, colorIndex);
  const def = (await bikeById(id).load()).default;
  return def.build({ THREE, specs, colorIndex });
}

function placeholderWithSlots(specs, colorIndex) {
  const m = buildPlaceholder({ id: 'dr650se', name: 'Placeholder (dr650se data)', specs });
  // stub stock exhaust: header + silencer on the right
  const hdrPts = [[0.86, 0.5, 0.06], [0.92, 0.36, 0.12], [0.78, 0.3, 0.16], [0.45, 0.42, 0.17], [0.2, 0.62, 0.17]].map((p) => new THREE.Vector3(...p));
  const hdr = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hdrPts), 40, 0.019, 12), M.chrome || M.aluminum);
  registerRuntimePart(m, { id: 'exhaust_header', name: 'Exhaust header (stub)', group: 'exhaust', object: hdr });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.42, 24), M.aluminum);
  can.rotation.z = Math.PI / 2 + 0.25; can.position.set(0.02, 0.69, 0.17);
  registerRuntimePart(m, { id: 'muffler', name: 'Muffler (stub)', group: 'exhaust', object: can });
  // paint: recolour the tank
  const tank = m.partById.get('fuel_tank').object;
  const cols = specs.colors || [];
  const setScheme = (i) => { const c = cols[i]; if (c?.primary) tank.material = paint(c.primary); state.colorIndex = i; viewer.requestShadowUpdate(); };
  setScheme(colorIndex);
  // rims / tyres of the placeholder torus wheels
  const tori = ['front_wheel', 'rear_wheel'].map((id) => m.partById.get(id)?.object).filter(Boolean);
  const rimOf = (t) => t.children?.[1] || t; // placeholder wheel = [tyre torus, rim torus, hub]
  const origMat = tori.map((t) => rimOf(t).material);
  m.slots = {
    paint: { setScheme },
    exhaust: {
      side: 'right',
      headerExit: { pos: [0.2, 0.62, 0.17], dir: [-1, 0.25, 0] },
      canMount: { pos: [0.2, 0.62, 0.17], dir: [-0.97, 0.25, 0], up: [0, 1, 0] },
      stockNodes: ['muffler'], headerNodes: ['exhaust_header'], headerPath: hdrPts,
      ports: [{ pos: hdrPts[0], dir: [0.3, -1, 0.3] }],
    },
    rims: { setRimFinish: (f) => tori.forEach((t, i) => { rimOf(t).material = f ? rimMaterial(f) : origMat[i]; }) },
    tyres: {
      setTyre: (spec) => tori.forEach((t, i) => {
        const old = t.getObjectByName('__cfgTyre'); if (old) t.remove(old);
        const base = t.children?.[0] || t; base.visible = !spec;
        if (!spec) return;
        const g = tirePrim({ size: i ? spec.rear : spec.front, knobPattern: spec.knobPattern || 'mx' });
        g.name = '__cfgTyre'; t.add(g);
      }),
    },
  };
  return m;
}

async function switchBike(id, { colorIndex = 0 } = {}) {
  if (state.placeholder && id === state.bikeId && model) { model.slots.paint.setScheme(colorIndex); return; }
  state.bikeId = id; state.colorIndex = colorIndex; sound.bikeId = id;
  const m = await build(id, colorIndex);
  viewer.setBike(m);
  model = m;
}

const app = {
  viewer, state,
  get model() { return model; },
  get specs() { return SPECS[state.bikeId]; },
  get sound() { return sound; },
  switchBike,
};

await switchBike(state.bikeId, { colorIndex: state.colorIndex });
viewer.start();
const ctl = await initConfigurator(app, { open: Q.get('panel') !== '0', url: false });
window.__cfg = ctl; window.__app = app;

// preselect via set=key:value,…
if (Q.get('set')) {
  const patch = { acc: {} };
  for (const kv of Q.get('set').split(',')) {
    const [k, ...rest] = kv.split(':'); const v = rest.join(':');
    if (k.startsWith('acc.')) patch.acc[k.slice(4)] = v;
    else patch[k] = k === 'paint' || k === 'discs' ? +v : v;
  }
  const o = buildOptions(state.bikeId, SPECS[state.bikeId]);
  if (patch.exhaust && !o.exhaust.some((x) => x.id === patch.exhaust)) {
    // allow a fuzzy exhaust match: set=exhaust:akrapovic
    patch.exhaust = o.exhaust.find((x) => x.id.includes(patch.exhaust) || x.name.toLowerCase().includes(patch.exhaust))?.id || patch.exhaust;
  }
  ctl.setConfig(patch);
}
if (Q.get('setb')) {
  const o = buildOptions(state.bikeId, SPECS[state.bikeId]);
  const b = o.exhaust.find((x) => x.id.includes(Q.get('setb')) || x.name.toLowerCase().includes(Q.get('setb')));
  if (b) ctl.setAB('B', b.id);
}
if (Q.get('filter') && ctl.panel) { ctl.panel.exFilter = Q.get('filter'); ctl.panel.render(); }
if (Q.get('builds') && ctl.panel) ctl.panel.toggleBuilds(true);

// camera
const view = Q.get('view') || 'iso';
const insets = Q.get('panel') === '0' ? { left: 0, right: 0, top: 0, bottom: 0 } : { left: 0, right: 440, top: 0, bottom: 0 };
viewer.setSafeInsets?.(insets);
const boxOf = (ids) => { const b = new THREE.Box3(); for (const id of ids) { const p = model.partById.get(id); if (p) b.expandByObject(p.object); } return b; };
await new Promise((r) => setTimeout(r, 50));
if (view === 'exhaust' || view === 'exhaustL' || view === 'bars' || view === 'q') {
  const ids = view === 'bars' ? model.parts.filter((p) => /hand|grip|am_acc_hg/.test(p.id)).map((p) => p.id)
    : view === 'q' ? model.parts.map((p) => p.id)
      : model.parts.filter((p) => /^am_exhaust/.test(p.id)).map((p) => p.id);
  let box = boxOf(ids);
  if (box.isEmpty()) box = viewer.bikeBox();
  const dir = view === 'bars' ? new THREE.Vector3(0.6, 0.9, 0.5) : view === 'q' ? new THREE.Vector3(-0.9, 0.45, 1.0) : view === 'exhaustL' ? new THREE.Vector3(-0.35, 0.3, -1) : new THREE.Vector3(-0.35, 0.3, 1);
  viewer.fitBox(box, { dir, padding: view === 'q' ? 1.05 : 1.25, instant: true });
} else viewer.frameView(view, { instant: true });

for (let i = 0; i < 4; i++) { viewer.frame(0); await new Promise((r) => requestAnimationFrame(r)); }
if (SHOT) viewer.stop();
viewer.frame(0);
const st = model.userData.__cfg || {};
const hud = `bike ${state.bikeId}${state.placeholder ? ' (placeholder + slot stubs)' : ''} · cfg ${ctl.encode()}\n` +
  `runtime: ${[...(st.runtime?.values() || [])].flat().join(', ') || '—'}\nhidden: ${[...(st.hidden?.keys() || [])].join(', ') || '—'}\n` +
  `sound: ${soundCalls.slice(-2).map((c) => c.slice(0, 2).join(' ')).join(' · ')}\nnotes: ${(ctl.notes || []).join(' | ') || '—'}`;
document.getElementById('hud').textContent = hud;
window.__report = { bike: state.bikeId, cfg: ctl.encode(), config: ctl.config, runtime: [...(st.runtime?.values() || [])].flat(), hidden: [...(st.hidden?.keys() || [])], soundCalls, notes: ctl.notes, errors, parts: model.parts.length };
window.__ready = true;
