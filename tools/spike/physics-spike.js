// Physics-engine spike: proves @dimforge/rapier3d-compat and jolt-physics install, bundle and run under
// this repo's Vite 8, and measures human-input handling metrics on identical terrain.
// NOT part of the app. Open: /tools/spike/physics-spike.html            → metrics + drivable Rapier bike
//                          ?engines=rapier | rapier,jolt (default both) · ?drive=jolt to drive Jolt's bike
// Keys (drive mode): W/↑ throttle · S/↓ brake · A D/← → steer · R reset.
import * as THREE from 'three';
import { makeTerrain, SIZE } from './terrain.js';
import { KeyModel, makeEngine, metrics } from './scenarios.js';

const params = new URLSearchParams(location.search);
const engines = (params.get('engines') || 'rapier,jolt').split(',');
const shot = params.has('shot');
const out = document.getElementById('out');
const log = (s) => { out.textContent += s + '\n'; console.log(s); };

// ── drivable view (three.js) with fixed-step physics + interpolation and a smoothed chase camera ──
async function drive(name) {
  const terrain = makeTerrain({ hillAmp: 1.2, bumpAmp: 0.06 });
  const trees = [];
  for (let i = 0; i < 60; i++) trees.push([((i * 73) % 300) - 150, ((i * 131) % 300) - 150, 0.3]);
  trees.push([-60, 0.45, 0.25]);
  const bike = await makeEngine(name, terrain, { trees });
  bike.reset({ x: -100, z: 0, speed: 0 });

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc3e0);
  scene.fog = new THREE.Fog(0x9cc3e0, 60, 220);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(30, 60, 20); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 500);
  const geo = new THREE.PlaneGeometry(SIZE * 0.6, SIZE * 0.6, 240, 240).rotateX(-Math.PI / 2);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) pa.setY(i, terrain.h(pa.getX(i), pa.getZ(i)));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x8a7a55 })));
  for (const [x, z, r] of trees) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 6, 10), new THREE.MeshLambertMaterial({ color: 0x5a4030 }));
    m.position.set(x, terrain.h(x, z) + 3, z); scene.add(m);
  }
  // bike: yaw/pitch from physics, lean applied visually about the contact line
  const root = new THREE.Group(), leanG = new THREE.Group();
  root.add(leanG); scene.add(root);
  const mat = new THREE.MeshLambertMaterial({ color: 0xd02020 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.25), mat); frame.position.y = 0.7; leanG.add(frame);
  const rider = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 0.35), new THREE.MeshLambertMaterial({ color: 0x223355 })); rider.position.set(-0.15, 1.2, 0); leanG.add(rider);
  for (const x of [0.74, -0.74]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 20).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x222222 }));
    w.position.set(x, 0.33, 0); leanG.add(w);
  }

  const keys = {};
  addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'KeyR') bike.reset({ x: bike.state().x, z: bike.state().z, heading: bike.state().yaw }); });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  const km = new KeyModel();
  const camPos = new THREE.Vector3(-108, 4, 0), camLook = new THREE.Vector3();
  let accT = 0, last = performance.now(), prev = bike.state(), cur = prev;
  const hud = document.getElementById('hud');
  const frameFn = (now, forcedDt) => {
    const dt = forcedDt ?? Math.min(0.1, (now - last) / 1000); last = now;
    accT += dt;
    const k = { throttle: keys.KeyW || keys.ArrowUp, brake: keys.KeyS || keys.ArrowDown, left: keys.KeyA || keys.ArrowLeft, right: keys.KeyD || keys.ArrowRight };
    if (shot) Object.assign(k, { throttle: true, right: bike.time > 3 && bike.time < 5 });
    while (accT >= bike.dt) { prev = cur; bike.step(km.update(bike.dt, k)); cur = bike.state(); accT -= bike.dt; }
    const a = accT / bike.dt;
    root.position.set(prev.x + (cur.x - prev.x) * a, prev.y + (cur.y - prev.y) * a - 0.62, prev.z + (cur.z - prev.z) * a);
    root.quaternion.slerpQuaternions(new THREE.Quaternion(...prev.quat), new THREE.Quaternion(...cur.quat), a);
    leanG.rotation.x = bike.name === 'rapier' ? cur.lean : 0; // + lean = right (rotation about +X tilts +Y toward +Z)
    // chase cam: target behind along the velocity-blended heading, exp-smoothed (lag), look-ahead by speed
    const yaw = cur.yaw, sp = cur.speed;
    const fx = Math.cos(yaw), fz = -Math.sin(yaw);
    const want = new THREE.Vector3(root.position.x - fx * (4.2 + sp * 0.05), root.position.y + 1.9, root.position.z - fz * (4.2 + sp * 0.05));
    camPos.lerp(want, 1 - Math.exp(-5 * dt));
    camLook.lerp(new THREE.Vector3(root.position.x + fx * (2 + sp * 0.25), root.position.y + 0.9, root.position.z + fz * (2 + sp * 0.25)), 1 - Math.exp(-9 * dt));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.fov = 62 + Math.min(14, sp * 0.4); camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    hud.textContent = `${bike.name}  ${(sp * 3.6).toFixed(0)} km/h  lean ${(cur.lean * 57.3).toFixed(0)}°  (W/S/A/D, R reset)`;
  };
  if (shot) {
    for (let i = 0; i < 60 * 4.2; i++) frameFn(0, 1 / 60); // deterministic: 4.2 s of scripted riding (mid-turn)
    return;
  }
  const loop = (now) => { frameFn(now); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

const report = await metrics(engines, log);
await drive(params.get('drive') || 'rapier');
window.__report = report;
window.__ready = true;
