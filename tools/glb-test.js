// Standalone viewer for baked part GLBs (pilot of the OEM-accurate asset pipeline).
// Loads public/models/<model>.glb through src/core/glb-part-loader.js into a fresh BikeModel and shows
// it assembled or exploded, with the registered part list (catalogue names, part numbers).
//   node tools/shot.mjs --page tools/glb-test.html --out <dir> "model=dr650se_front_wheel&explode=0" "model=dr650se_front_wheel&explode=1"
// URL params: model=<glb name in /models> (required) · explode=<0..1> · view=x,y,z (camera direction from
//             the target, app frame) · focus=wheel|all (fit the camera to the wheel parts or everything)
//             · spin=<rad> (front wheel rotation, tests the rig) · crank=<deg> (engine crank angle, 0 = firing
//             TDC: poses crank / piston / conrod / cams / valves + extras.kin spinners and rockers) · list=0
//             (hide the part list). window.__pose(deg) re-poses the crank after load.
//             · bike=dr650se: build the whole bike through its bike module instead of a bare GLB (oem=1 the OEM
//             build incl. colour schemes, scheme=<catalogue scheme id>; oem=0 the hand-built model), so both can
//             be shot from the same camera · cam=x,y,z&target=x,y,z: fixed camera (metres, app frame) · fov=<deg>.
// Sets window.__ready = true after the first frame and window.__report = { parts, triangles, drawCalls, ... }.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BikeModel, GROUPS } from '../src/core/bike-model.js';
import { GLBPartLoader } from '../src/core/glb-part-loader.js';
import { loadCatalog, CATALOG_BIKES } from '../src/data/catalog/index.js';

const q = new URLSearchParams(location.search);
const modelName = q.get('model') || 'dr650se_front_wheel';
const explode = Math.max(0, Math.min(1, parseFloat(q.get('explode') || '0')));
const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message)));

function showErrors() {
  if (!errors.length) return;
  const d = document.createElement('div');
  d.className = 'errors';
  d.textContent = errors.join('\n');
  document.body.appendChild(d);
}

async function main() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2f37);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 4, 3);
  scene.add(sun, new THREE.HemisphereLight(0xdde6ff, 0x3a3328, 0.5));

  const bikeId = q.get('bike');
  const bike = bikeId || modelName.split('_')[0];
  let model, res, loadMs;
  const t0 = performance.now();
  if (bikeId) {                                  // whole bike through its module (hand-built or OEM build)
    const mod = (await import(`../src/bikes/${bikeId}.js`)).default;
    model = await mod.build({});
    loadMs = performance.now() - t0;
    const L = model.userData?.load || {};
    res = { rig: L.rig, instanced: {}, triangles: L.triangles, warnings: L.warnings, kin: undefined, engineParams: undefined };
  } else {
    const catalog = CATALOG_BIKES.includes(bike) ? await loadCatalog(bike).catch((e) => { errors.push(`catalogue: ${e.message}`); return null; }) : null;
    model = new BikeModel({ id: modelName, name: modelName });
    const loader = new GLBPartLoader();
    res = await loader.loadInto(model, `/models/${modelName}.glb`, { catalog });
    loadMs = performance.now() - t0;
    const warn = console.warn;
    console.warn = () => {};                     // finalize() warns about rig slots a part GLB does not have
    model.finalize();
    console.warn = warn;
  }
  if (q.get('spin')) model.pose({ frontWheelAngle: parseFloat(q.get('spin')) });
  if (q.get('crank')) model.pose({ crankAngle: THREE.MathUtils.degToRad(parseFloat(q.get('crank'))) });
  window.__pose = (deg) => { model.pose({ crankAngle: THREE.MathUtils.degToRad(deg) }); model.root.updateMatrixWorld(true); };
  model.setExplode(explode);
  scene.add(model.root);
  model.root.updateMatrixWorld(true);

  // ground plane at y = 0 (bike frame)
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1.2, 64), new THREE.MeshStandardMaterial({ color: 0x30353d, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(1.3, -0.0005, 0);
  scene.add(ground);

  // camera fit
  const box = new THREE.Box3();
  const focus = q.get('focus') || (explode > 0 ? 'all' : 'wheel');
  for (const p of model.parts) {
    if (focus === 'wheel' && p.object.userData.rigParent === 'steer') continue;   // handlebar parts
    box.expandByObject(p.object);
  }
  if (box.isEmpty()) box.setFromObject(model.root);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  const dir = new THREE.Vector3(...(q.get('view') || '0.55,0.32,-1').split(',').map(Number)).normalize();
  const camera = new THREE.PerspectiveCamera(parseFloat(q.get('fov') || '30'), innerWidth / innerHeight, 0.01, 50);
  const dist = (size / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.92;
  camera.position.copy(centre).addScaledVector(dir, dist);
  camera.lookAt(centre);
  if (q.get('cam')) {                            // fixed camera: identical framing for different models
    const tgt = new THREE.Vector3(...(q.get('target') || '0.7,0.55,0').split(',').map(Number));
    camera.position.set(...q.get('cam').split(',').map(Number));
    camera.lookAt(tgt);
  }
  // shift the target left so the part list does not cover the model
  camera.setViewOffset(innerWidth, innerHeight, 150, 0, innerWidth, innerHeight);

  renderer.render(scene, camera);
  const info = renderer.info.render;

  // HUD + part list
  const hud = document.getElementById('hud');
  const title = bikeId ? `${bikeId} ${model.userData?.oem ? `OEM build${model.userData.schemes ? ` · ${model.userData.schemes.current}` : ''}` : 'hand-built'}` : modelName;
  hud.innerHTML = `<b>${title}</b> · explode ${explode} · ${model.parts.length} parts · ${info.triangles.toLocaleString()} tris · ${info.calls} draw calls · load ${loadMs.toFixed(0)} ms`;
  const list = document.getElementById('parts');
  if (q.get('list') === '0') list.remove();
  else {
    const byGroup = new Map();
    for (const p of model.parts) {
      if (!byGroup.has(p.group)) byGroup.set(p.group, []);
      byGroup.get(p.group).push(p);
    }
    for (const [g, ps] of byGroup) {
      const h = document.createElement('h4');
      h.textContent = `${GROUPS[g]} (${ps.length})`;
      list.appendChild(h);
      for (const p of ps) {
        const d = document.createElement('div');
        const est = p.info.estimated?.length ? ` <span class="est">est ${p.info.estimated.length}</span>` : '';
        const qty = p.info.instances?.length ? ` ×${p.info.instances.length}` : '';
        d.innerHTML = `${p.info.ref ? `[${p.info.ref}] ` : ''}${p.name}${qty} <span class="pn">${p.info.partNo || ''}</span>${est}`;
        d.title = `${p.id} · ${p.info.fiche || ''}`;
        list.appendChild(d);
      }
    }
  }
  window.__report = {
    model: bikeId ? `${bikeId}:${model.userData?.oem ? 'oem' : 'hand'}` : modelName, explode, scheme: model.userData?.schemes?.current,
    variants: model.userData?.load?.variants, cables: model.userData?.cables, parts: model.parts.length, triangles: info.triangles, drawCalls: info.calls,
    loadMs: Math.round(loadMs), rig: res.rig, instanced: Object.fromEntries(Object.entries(res.instanced).map(([k, v]) => [k, v.length])),
    glbTriangles: res.triangles, warnings: res.warnings, errors, kin: res.kin, engineParams: res.engineParams,
    crank: q.get('crank') ? parseFloat(q.get('crank')) : undefined,
    materials: [...new Set(model.parts.flatMap((p) => { const m = []; p.object.traverse((o) => { if (o.isMesh) m.push(o.material.name || o.material.type); }); return m; }))],
  };
  showErrors();
  window.__ready = true;
}

main().catch((e) => {
  errors.push(e.stack || String(e));
  window.__report = { errors };
  showErrors();
  window.__ready = true;
});
