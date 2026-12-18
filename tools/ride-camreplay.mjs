// Offline chase-camera replay (no DOM / GPU, load-independent): feeds the bike pose recorded in tools/ride-human.mjs
// traces (x y z yaw yawRate v drift per real frame, with the real frame dt) through the real RideCamera and reports
// the hairpin heading lag (A-C2's definition: p95 of sign(yawRate)·(bike yaw − view yaw) while |yawRate| > 0.25,
// v > 3) and the view angular-acceleration RMS (deg/s²) for each yaw-spring ω — so camera tuning can be judged on
// what human-like riders actually did, at a fixed cost. 'recorded' = the lag the app showed in that run (validation).
//   node tools/ride-camreplay.mjs [--w 9.5,10.5,11.5] <trace.json ...>
import * as THREE from 'three';
import fs from 'node:fs';
import { RideCamera } from '../src/sim/camera.js';

const args = process.argv.slice(2);
let Ws = [11.5];
let noVel = false; // --novel: the pre-r3 replay (no phys.vel → no lag feed-forward in the chase camera)
const files = [];
for (let i = 0; i < args.length; i++) { if (args[i] === '--w') Ws = args[++i].split(',').map(Number); else if (args[i] === '--novel') noVel = true; else files.push(args[i]); }
const D = 180 / Math.PI, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
const rms = (a) => Math.sqrt(a.reduce((m, x) => m + x * x, 0) / Math.max(1, a.length));
for (const f of files) {
  const j = JSON.parse(fs.readFileSync(f)); const F = Object.fromEntries(j.fields.map((n, i) => [n, i]));
  const turning = (r) => r[F.cam] === 0 && !r[F.crashed] && Math.abs(r[F.yawRate]) > 0.25 && r[F.v] > 3;
  const res = { recorded: +(pct(j.trace.filter(turning).map((r) => Math.sign(r[F.yawRate]) * wrap(r[F.yaw] - r[F.camYaw]) * D), 0.95) ?? 0).toFixed(1) };
  for (const W of Ws) {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 3000);
    const cam = new RideCamera({ camera }); cam.yawW = W; cam.setMode('chase');
    const phys = { pos: new THREE.Vector3(), vel: noVel ? null : new THREE.Vector3(), yaw: 0, speed: 0, yawRate: 0, drift: 0, crashed: false, grounded: true, airTime: 0, front: { sv: 0 }, rear: { sv: 0 } };
    let gy = 0;
    const ground = { height: () => gy }; // the trace has no terrain: flat at the bike's foot level
    const root = new THREE.Object3D();
    const ctx = { root, phys, world: ground, model: { geometry: {} }, pose: { pos: phys.pos, yaw: 0 }, collider: null, lookBack: false };
    const lag = [], acc = [], dist = []; let pd = null, pw = null; const fw = new THREE.Vector3();
    for (const r of j.trace) {
      const dt = Math.min(0.1, r[F.dt] || 1 / 60);
      // velocity from the recorded positions (the camera leads its followers by v/k: r3 N2)
      if (phys.vel && dt > 0 && phys._px != null) phys.vel.set((r[F.x] - phys._px) / dt, 0, (r[F.z] - phys._pz) / dt);
      phys._px = r[F.x]; phys._pz = r[F.z];
      phys.pos.set(r[F.x], r[F.y], r[F.z]); phys.yaw = r[F.yaw]; phys.speed = r[F.v]; phys.yawRate = r[F.yawRate];
      phys.drift = r[F.drift] || 0; phys.crashed = !!r[F.crashed]; phys.grounded = !!r[F.grounded];
      gy = r[F.y] - 0.8; ctx.pose.yaw = r[F.yaw]; root.position.copy(phys.pos);
      cam.update(dt, ctx); camera.updateMatrixWorld(true); camera.getWorldDirection(fw);
      if (turning(r)) lag.push(Math.sign(phys.yawRate) * wrap(phys.yaw - Math.atan2(-fw.z, fw.x)) * D);
      if (pd) { const om = (pd.angleTo(fw) * D) / dt; if (pw != null) acc.push((om - pw) / dt); pw = om; }
      pd = (pd || new THREE.Vector3()).copy(fw);
      if (!phys.crashed && r[F.cam] === 0) dist.push([r[F.v], Math.hypot(camera.position.x - phys.pos.x, camera.position.z - phys.pos.z)]);
    }
    const dAt = (lo, hi) => pct(dist.filter(([v]) => v * 3.6 >= lo && v * 3.6 < hi).map(([, d]) => d), 0.5);
    res[`w${W}`] = { lagP95: +(pct(lag, 0.95) ?? 0).toFixed(1), angAccRms: +rms(acc).toFixed(0), distMed0_20: +(dAt(0, 20) ?? 0).toFixed(1), distMed80: +(dAt(80, 999) ?? 0).toFixed(1) };
  }
  console.log(f.split('/').slice(-3).join('/'), JSON.stringify(res));
}
