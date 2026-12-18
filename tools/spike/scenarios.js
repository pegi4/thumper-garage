// Handling metrics for the physics spike (DOM-free: runs in the browser page and in Node).
import * as THREE from 'three';
import { makeTerrain } from './terrain.js';
import { RapierBike, initRapier } from './rapier-bike.js';

/** Human-like keyboard: digital keys → smoothed analog (exponential, frame-rate independent). */
export class KeyModel {
  constructor() { this.s = { throttle: 0, brake: 0, steer: 0 }; }
  update(dt, k) {
    const ex = (v, t, rate) => t + (v - t) * Math.exp(-rate * dt);
    const s = this.s;
    s.throttle = ex(s.throttle, k.throttle ? 1 : 0, k.throttle ? 8 : 12);
    s.brake = ex(s.brake, k.brake ? 1 : 0, 10);
    const tgt = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    // build-up ~0.12 s (63 %), return ~0.08 s, through-centre reversal is immediate
    if (tgt && Math.sign(tgt) !== Math.sign(s.steer) && s.steer) s.steer = 0;
    s.steer = ex(s.steer, tgt, tgt ? 8 : 12);
    return s;
  }
}

export async function makeEngine(name, terrain, opts) {
  if (name.startsWith('rapier')) {
    // variants: rapier (sphere-cast wheels + yaw assist) · rapier:ray (ray wheels) · rapier:noyaw (no yaw assist)
    await initRapier();
    const v = name.split(':')[1];
    return new RapierBike(terrain, { ...opts, probe: v === 'ray' ? 'ray' : 'sphere', yawAssist: v === 'noyaw' ? 0 : 4 });
  }
  if (name === 'jolt') {
    const { JoltBike, loadJolt } = await import('./jolt-bike.js');
    return new JoltBike(await loadJolt(), terrain, opts);
  }
  throw new Error('unknown engine ' + name);
}

const timed = (bike, inp, acc) => { const t0 = performance.now(); bike.step(inp); acc.ms += performance.now() - t0; acc.n++; };

/** S1 glide: flat ground ± small bumps, 8 s full throttle then 4 s coast. Speed bled by bumps = sticky. */
async function glide(name, bumpAmp) {
  const terrain = makeTerrain({ hillAmp: 0, bumpAmp });
  const bike = await makeEngine(name, terrain, { trees: [] });
  bike.reset({ x: -170, z: 0, speed: 0 });
  const km = new KeyModel(), acc = { ms: 0, n: 0 };
  const steps = Math.round(12 / bike.dt);
  let v8 = 0, v9 = 0, v12 = 0, maxV = 0;
  for (let i = 0; i < steps; i++) {
    const t = i * bike.dt;
    timed(bike, km.update(bike.dt, { throttle: t < 8 }), acc);
    const s = bike.state();
    maxV = Math.max(maxV, s.speed);
    if (Math.abs(t - 8) < bike.dt / 2) v8 = s.speed;
    if (Math.abs(t - 9) < bike.dt / 2) v9 = s.speed;
    v12 = s.speed;
  }
  const r = { v8: +v8.toFixed(2), coastDecel: +((v9 - v12) / 3).toFixed(3), usPerStep: +((acc.ms / acc.n) * 1000).toFixed(1), hfError: bike.hfError,
    wheelMissPct: bike.wheels ? +((100 * bike.wheels.reduce((a, w) => a + (w.misses || 0), 0)) / (2 * steps)).toFixed(2) : undefined };
  bike.dispose();
  return r;
}

/** S2 steering step at ~14 m/s with a human keyboard: press right 2 s, release 2 s. Plus a 0.15 s tap. */
async function steer(name) {
  const terrain = makeTerrain({ hillAmp: 1.2, bumpAmp: 0.06 });
  const bike = await makeEngine(name, terrain, { trees: [] });
  const res = {};
  for (const mode of ['hold', 'tap']) {
    bike.reset({ x: -150, z: 0, speed: 14 });
    const km = new KeyModel();
    const rec = [];
    const T = 6, steps = Math.round(T / bike.dt);
    let yaw0 = 0;
    for (let i = 0; i < steps; i++) {
      const t = i * bike.dt;
      const s0 = bike.state();
      const k = { right: mode === 'hold' ? t >= 2 && t < 4 : t >= 2 && t < 2.15 };
      const inp = km.update(bike.dt, k);
      // speed hold (what a player does with the throttle): proportional on forward speed
      inp.throttle = Math.max(0, Math.min(1, (14 - s0.fwdSpeed) * 0.6 + 0.35));
      bike.step(inp);
      const s = bike.state();
      if (Math.abs(t - 2) < bike.dt / 2) yaw0 = s.yaw;
      rec.push({ t, r: s.yawRate, v: s.speed, lean: s.lean, yaw: s.yaw });
    }
    if (mode === 'hold') {
      const ss = rec.filter((p) => p.t > 3.5 && p.t < 4);
      const rSS = ss.reduce((a, p) => a + p.r, 0) / ss.length;
      const after = (t0, f) => rec.find((p) => p.t > t0 && f(p));
      const t63 = after(2, (p) => Math.abs(p.r) >= 0.63 * Math.abs(rSS));
      const t10 = after(4, (p) => Math.abs(p.r) <= 0.1 * Math.abs(rSS));
      const opp = Math.max(0, ...rec.filter((p) => p.t > 4).map((p) => -Math.sign(rSS) * p.r));
      const vSS = ss.reduce((a, p) => a + p.v, 0) / ss.length;
      res.hold = {
        steadyYawRate: +Math.abs(rSS).toFixed(3), latAccel_g: +((Math.abs(rSS) * vSS) / 9.81).toFixed(2),
        t63_s: t63 ? +(t63.t - 2).toFixed(3) : null, returnT10_s: t10 ? +(t10.t - 4).toFixed(3) : null,
        overshoot: +(opp / Math.abs(rSS)).toFixed(2), speedInTurn: +vSS.toFixed(2),
        lean_deg: +((Math.abs(ss.reduce((a, p) => a + p.lean, 0) / ss.length) * 180) / Math.PI).toFixed(1),
      };
    } else {
      const end = rec[rec.length - 1];
      let d = end.yaw - yaw0; d = Math.atan2(Math.sin(d), Math.cos(d));
      res.tap = { headingChange_deg: +((Math.abs(d) * 180) / Math.PI).toFixed(2) };
    }
  }
  bike.dispose();
  return res;
}

/** S3 glancing blow: a tree 0.45 m off the line at 12 m/s. Forgiving = deflect and keep most of the speed. */
async function tree(name) {
  const terrain = makeTerrain({ hillAmp: 0, bumpAmp: 0.03 });
  const bike = await makeEngine(name, terrain, { trees: [[-60, 0.45, 0.25]] });
  bike.reset({ x: -80, z: 0, speed: 12 });
  const km = new KeyModel();
  let vBefore = 0, vMin = 1e9, vAfter = null, tHit = null, upsideDown = false, maxZ = 0;
  for (let i = 0; i < Math.round(4 / bike.dt); i++) {
    const t = i * bike.dt;
    const s0 = bike.state();
    const inp = km.update(bike.dt, {});
    inp.throttle = Math.max(0, Math.min(1, (12 - s0.fwdSpeed) * 0.6 + 0.3));
    bike.step(inp);
    const s = bike.state();
    if (s.x < -62) vBefore = s.speed;
    if (s.x > -61.5 && s.x < -58) vMin = Math.min(vMin, s.speed);
    if (tHit == null && s.x > -60.6) tHit = t;
    if (tHit != null && vAfter == null && t > tHit + 1) vAfter = s.speed;
    maxZ = Math.max(maxZ, Math.abs(s.z));
    const qy = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...s.quat));
    if (qy.y < 0.3) upsideDown = true;
  }
  const s = bike.state();
  bike.dispose();
  return { vBefore: +vBefore.toFixed(2), vMinPassing: +vMin.toFixed(2), v1sAfter: vAfter && +vAfter.toFixed(2), lateralOffset_m: +maxZ.toFixed(2), finalX: +s.x.toFixed(1), knockedOver: upsideDown };
}

export async function metrics(engines, log = console.log) {
  const report = { engines: {}, userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node ' + process.version };
  for (const name of engines) {
    const t0 = performance.now();
    try {
      const r = {};
      r.glideSmooth = await glide(name, 0);
      r.glideBumpy = await glide(name, 0.06);
      r.steer = await steer(name);
      r.tree = await tree(name);
      r.wallMs = Math.round(performance.now() - t0);
      report.engines[name] = r;
      log(`${name}: ${JSON.stringify(r)}`);
    } catch (e) {
      report.engines[name] = { error: String(e && e.stack || e) };
      log(`${name}: ERROR ${e && e.stack || e}`);
    }
  }
  return report;
}

