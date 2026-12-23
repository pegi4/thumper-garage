// How the ride feels, in numbers: one table per bike, for before/after comparisons (no DOM, no GPU).
//
//   node tools/ride-measure.mjs [--bikes tomos_apn6,xr650r,sm610,f900xr] [--assist arcade]
//        [--json out.json] [--compare before.json] [--sloppy 2] [--only steer,slide,...]
//
// Every probe goes through the real keyboard filter (RideInput), BikePhysics and EngineSim at 60 frames/s
// with the 480 Hz physics step. The rider holds, taps and releases keys like a person; the autopilot is
// not used. `--sloppy N` adds N seeded laps of the headless novice (tools/ride-sim.mjs) per bike.
import * as THREE from 'three';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { RideInput } from '../src/sim/input.js';
import { Respawner } from '../src/sim/respawn.js';
import { specsFor } from '../src/data/specs.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';

const opt = { bikes: 'tomos_apn6,xr650r,sm610,f900xr', assist: 'arcade', json: '', compare: '', sloppy: '0', only: '' };
for (let i = 2; i < process.argv.length; i += 2) opt[process.argv[i].slice(2)] = process.argv[i + 1];
const DT = 1 / 60, D = 180 / Math.PI, G = 9.81;
const only = opt.only ? new Set(opt.only.split(',')) : null;

/** Test ground: h(x,z) and an optional surface. */
const ground = (h = () => 0, surf = 'dirt', obstacles = []) => ({ height: h, surface: () => surf, obstacles });
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the loop's own tabletop: 1.6 m high, 9 m up, 10 m flat, 13 m down
const table = (x0, H = 1.6, up = 9, top = 10, down = 13) => (x) => {
  const d = x - x0;
  if (d < 0 || d > up + top + down) return 0;
  if (d < up) { const u = d / up; return H * u * u * (1.35 - 0.35 * u); }
  if (d < up + top) return H;
  const u = (d - up - top) / down; return H * (1 - u * u * (3 - 2 * u));
};
const whoops = (x0, len = 72, amp = 0.48, wl = 5.6) => (x) => { const d = x - x0; return d < 0 || d > len ? 0 : amp * smooth(0, 7, d) * (1 - smooth(len - 7, len, d)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * d / wl)); };

function bike(id, g) {
  const specs = specsFor(id), model = buildPlaceholder({ id, specs });
  const engine = new EngineSim(specs, { seed: 7 });
  const phys = new BikePhysics({ geometry: model.geometry, specs, engine, ground: g, assist: opt.assist });
  phys.autoClutch = true;
  engine.start();
  for (let i = 0; i < 400 && !engine.running; i++) phys.step(DT);
  return { id, specs, engine, phys, input: new RideInput(null) };
}
function roll(b, kmh, { gear = null, heading = 0, z = 0 } = {}) {
  const p = b.phys, v = kmh / 3.6;
  p.reset(new THREE.Vector3(0, 0, z), heading, { speed: v });
  let g = gear ?? 1;
  if (gear == null) for (let i = 1; i <= p.tr.gears; i++) if (v / p.rear.r * p.ratioFor(i) * 30 / Math.PI > b.engine.redlineRpm * 0.45) g = i;
  if (!p.tr.auto2) p.setGear(g);
  b.engine.omega = Math.max(b.engine.omega, v / p.rear.r * p.ratioFor(g)); b.engine.rpm = b.engine.omega * 30 / Math.PI;
  for (let i = 0; i < 25; i++) { p.input.throttle = 0.25; p.step(DT); }
  p.takeEvents();
}
/** script(t, c, p): c.keys('KeyD', …), c.hold(kmh), c.shift(). Returns the trace. */
function run(b, T, script) {
  const p = b.phys, inp = b.input, S = [];
  let integ = 0;
  inp.down.clear(); for (let i = 0; i < 30; i++) inp.update(DT, {});
  for (let k = 0; k < Math.round(T / DT); k++) {
    let hold = null, keys = [];
    script(k * DT, { keys: (...a) => { keys = a; }, hold: (v) => { hold = v; } }, p);
    inp.down = new Set(keys);
    const s = inp.update(DT, { airborne: !p.grounded, speed: p.speed });
    let thr = s.throttle;
    if (hold != null && !p.crashed) { const e = hold / 3.6 - p.forwardSpeed; integ = Math.max(-0.2, Math.min(0.5, integ + e * DT * 0.3)); thr = Math.max(0, Math.min(1, 0.12 + 0.35 * e + integ)); }
    Object.assign(p.input, { throttle: thr, frontBrake: s.frontBrake, rearBrake: s.rearBrake, lean: s.steer, pitch: s.pitch, clutch: s.clutch, curvature: null });
    if (p.gear > 0 && p.gear < p.tr.gears && thr > 0.5 && b.engine.rpm > b.engine.redlineRpm - 150 && !p.tr.auto2 && p._shiftT <= 0) p.shiftUp();
    p.step(DT);
    S.push({ t: k * DT, x: p.pos.x, y: p.pos.y, z: p.pos.z, v: p.speed, yaw: p.yaw, yr: p.yawRate, lean: p.lean, drift: p.drift, whip: p.whip || 0, pitch: p.pitch, wa: p.wheelieAngle, gr: p.grounded, gp: p.groundPitch, f: p.front.contact, r: p.rear.contact, crashed: p.crashed, lat: p.lateralSlip, ev: p.takeEvents() });
  }
  return S;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const maxAbs = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const rms = (a) => Math.sqrt(mean(a.map((x) => x * x)));
const at = (S, f) => S.find(f)?.t ?? NaN;
const deriv = (a) => a.slice(1).map((x, i) => (x - a[i]) / DT);

function measure(id) {
  const m = {};
  const put = (k, v, d = 2) => { m[k] = Number.isFinite(v) ? +v.toFixed(d) : null; };
  const want = (k) => !only || only.has(k);
  if (want('steer')) for (const v of [40, 60, 90]) {
    if (id.startsWith('tomos') && v > 60) continue;
    const b = bike(id, ground()); roll(b, v);
    const S = run(b, 4, (t, c) => { c.hold(v); if (t >= 0.5 && t < 2.5) c.keys('KeyD'); });
    const ss = S.filter((q) => q.t > 2 && q.t < 2.5), L = mean(ss.map((q) => q.lean));
    put(`steer ${v}: 80% lean, s`, at(S, (q) => q.t >= 0.5 && q.lean >= 0.8 * L) - 0.5, 3);
    put(`steer ${v}: radius, m`, mean(ss.map((q) => q.v)) / mean(ss.map((q) => Math.abs(q.yr))), 1);
    if (v === 60) {
      const w = S.filter((q) => q.t > 0.45 && q.t < 1.5).map((q) => q.lean), wr = deriv(w);
      put('steer 60: peak roll rate, deg/s', maxAbs(wr) * D, 0);
      put('steer 60: peak roll jerk-in, deg/s2', maxAbs(deriv(wr)) * D, 0);
      put('steer 60: release to 20% lean, s', at(S, (q) => q.t >= 2.5 && q.lean < 0.2 * L) - 2.5, 3);
      put('steer 60: overshoot, deg', maxAbs(S.filter((q) => q.t > 3 && q.t < 4).map((q) => q.lean)) * D, 1);
    }
  }
  if (want('flick')) {
    const b = bike(id, ground()); roll(b, 50);
    const S = run(b, 3, (t, c) => { c.hold(50); if (t >= 0.5 && t < 1.5) c.keys('KeyA'); else if (t >= 1.5 && t < 2.7) c.keys('KeyD'); });
    const L = mean(S.filter((q) => q.t > 2.3 && q.t < 2.7).map((q) => q.lean));
    put('flick 50 L to R: 80% lean, s', at(S, (q) => q.t >= 1.5 && q.lean > 0.8 * L) - 1.5, 3);
    const w = S.filter((q) => q.t > 1.4 && q.t < 2.4).map((q) => q.lean);
    put('flick 50: peak roll accel, deg/s2', maxAbs(deriv(deriv(w))) * D, 0);
  }
  if (want('straight')) {
    // hands off over small random-looking bumps with a 3 degree side slope
    const h = (x, z) => 0.02 * Math.sin(x * 1.9) * Math.sin(z * 2.3 + x * 0.7) + 0.015 * Math.sin(x * 3.7 + z * 1.3);
    const b = bike(id, ground((x, z) => h(x, z) + z * Math.tan(3 / D))); roll(b, 55);
    const S = run(b, 6, (t, c) => c.hold(55));
    put('straight 55 rough+3deg: drift in 6 s, m', maxAbs(S.map((q) => q.z)), 2);
    put('straight 55 rough: lean rms, deg', rms(S.slice(60).map((q) => q.lean)) * D, 2);
  }
  if (want('brake')) {
    const b = bike(id, ground()); roll(b, 60);
    const S = run(b, 1.5, (t, c) => { if (t >= 0.3) c.keys('KeyD', 'KeyS'); else c.hold(60); });
    const e = S.find((q) => q.t >= 1.3);
    put('brake+turn 60: heading in 1 s, deg', Math.abs(e.yaw - S[0].yaw) * D, 0);
    put('brake+turn 60: speed lost in 1 s, km/h', (S[17].v - e.v) * 3.6, 0);
    const c = bike(id, ground()); roll(c, 60);
    const S2 = run(c, 6, (t, k) => { if (t >= 0.2) k.keys('KeyS', 'Space'); else k.hold(60); });
    const stop = S2.find((q) => q.t > 0.3 && q.v < 0.4);
    put('stop from 60: distance, m', stop ? stop.x - S2[12].x : NaN, 1);
  }
  if (want('slide')) {
    const V = id.startsWith('tomos') ? 30 : 45;
    const b = bike(id, ground()); roll(b, V, { gear: 2 });
    const S = run(b, 5, (t, c) => { if (t < 0.4) c.hold(V); else if (t < 2.4) c.keys('KeyW', 'KeyD'); else c.hold(V + 10); });
    put(`gas+steer ${V}: peak slide, deg`, maxAbs(S.map((q) => q.drift)) * D, 1);
    const b1 = bike(id, ground()); roll(b1, V, { gear: 2 });
    const Q = run(b1, 2.4, (t, c) => { c.hold(V); if (t >= 0.4) c.keys('KeyD'); });
    put(`gas+steer ${V}: heading vs steady, %`, 100 * Math.abs(S[143].yaw - S[24].yaw) / Math.abs(Q[143].yaw - Q[24].yaw), 0);
    put(`gas+steer ${V}: straight again after, s`, (S.filter((q) => q.t > 2.4 && (Math.abs(q.drift) > 3 / D || Math.abs(q.lean) > 4 / D)).at(-1)?.t ?? 2.4) - 2.4, 2);
    const b2 = bike(id, ground()); roll(b2, 45);
    const R = run(b2, 4, (t, c) => { if (t < 0.4) c.hold(45); else if (t < 1.4) c.keys('Space', 'KeyD'); else c.hold(35); });
    put('rear brake+steer 45: peak slide, deg', maxAbs(R.map((q) => q.drift)) * D, 1);
    put('rear brake+steer 45: heading in 1 s, deg', Math.abs(R[84].yaw + R[84].drift - R[24].yaw) * D, 0);
    put('slides crashed', +(S.some((q) => q.crashed) || R.some((q) => q.crashed)), 0);
  }
  if (want('jump')) {
    const J = (kmh, script) => {
      const x0 = 45, f = table(x0), b = bike(id, ground((x) => f(x))); roll(b, kmh);
      const S = run(b, 7, (t, c, p) => { c.hold(kmh); script(t, c, p, p.pos.x - x0); });
      const T0 = S.findIndex((q) => q.x > x0 + 5 && !q.gr), T1 = S.findIndex((q, i) => i > T0 + 6 && q.gr);
      const A = T0 < 0 || T1 < 0 ? [] : S.slice(T0, T1);
      const lands = S.flatMap((q) => q.ev).filter((e) => e.type === 'land' && e.airTime > 0.25), land = lands[0];
      return { S, A, air: land?.airTime ?? 0, dist: land?.dist ?? 0, crashed: S.some((q) => q.crashed), hop: A.length ? Math.max(...A.map((q) => q.y)) : 0, err: A.length ? A.at(-1).pitch - S[T1].gp : NaN, impact: land?.impact ?? 0, after: S[T1 + 45]?.v / (S[Math.max(0, T0)]?.v || 1), z: Math.abs(S.at(-1).z), whip: maxAbs(A.map((q) => q.drift + (q.whip || 0))), lean: maxAbs(A.map((q) => q.lean)), landYaw: A.length ? Math.abs((A.at(-1).drift || 0) + (A.at(-1).whip || 0)) : 0, landLean: A.length ? Math.abs(A.at(-1).lean) : 0 };
    };
    const n = J(52, () => {});
    put('jump 52 hands off: air, s', n.air, 2); put('jump 52 hands off: distance, m', n.dist, 1);
    put('jump 52 hands off: pitch off the ground at landing, deg', n.err * D, 0);
    put('jump 52: speed kept 0.75 s after landing, %', 100 * n.after, 0);
    const steer = J(52, (t, c, p, d) => { if (!p.grounded && p.airTime < 0.45 && d > 4 && d < 22) c.keys('KeyD'); });
    put('jump 52 steer in the air: whip angle, deg', Math.max(steer.whip, 0) * D, 0);
    put('jump 52 steer in the air: lean, deg', steer.lean * D, 0);
    const late = J(52, (t, c, p, d) => { if (!p.grounded && d > 4) c.keys('KeyD'); });
    put('jump 52 steer held to the ground: crooked at touchdown, deg', Math.max(late.landYaw, late.landLean) * D, 0);
    const pre = J(52, (t, c, p, d) => { if (d > -9 && d < 5.5) c.keys('KeyK'); else if (d >= 5.5 && d < 12) c.keys('KeyI'); });
    put('jump 52 load then pull: air gained, s', pre.air - n.air, 2);
    // landing envelope: every mix of approach speed, body input and steer held in the air; share that rides on
    let ok = 0, tot = 0, hard = 0;
    for (const v of [38, 52, 62]) for (const py of ['', 'KeyI', 'KeyK']) for (const st of ['', 'KeyA', 'KeyD']) {
      if (id.startsWith('tomos') && v > 55) continue;
      const r = J(v, (t, c, p, d) => { if (!p.grounded && d > 0 && d < 60) c.keys(...[py, st].filter(Boolean)); });
      tot++; if (!r.crashed && r.after > 0.75) ok++; hard = Math.max(hard, r.impact);
    }
    put('jump envelope: rides on, %', 100 * ok / tot, 0);
    put('jump envelope: hardest touchdown, m/s', hard, 1);
  }
  if (want('whoops')) {
    const f = whoops(30), b = bike(id, ground((x) => f(x))); roll(b, 38);
    const S = run(b, 14, (t, c) => c.hold(38)); const W = S.filter((q) => q.x > 32 && q.x < 100);
    put('whoops 38: speed kept, %', 100 * mean(W.map((q) => q.v)) * 3.6 / 38, 0);
    put('whoops 38: pitch rms, deg', rms(W.map((q) => q.pitch)) * D, 1);
    put('whoops 38: crashed', +S.some((q) => q.crashed), 0);
  }
  if (want('balance')) {
    const b = bike(id, ground()); roll(b, 18, { gear: 1 });
    const S = run(b, 8, (t, c, p) => { c.keys('KeyW', 'KeyI'); });
    const up = S.filter((q) => q.wa > 0.15 && !q.f);
    put('wheelie gas+back: time up in 8 s, s', up.length * DT, 1);
    put('wheelie: angle spread, deg', up.length > 30 ? D * Math.sqrt(mean(up.map((q) => (q.wa - mean(up.map((r) => r.wa))) ** 2))) : NaN, 1);
    put('wheelie: distance, m', up.reduce((a, q) => a + q.v * DT, 0), 0);
    const b2 = bike(id, ground(() => 0, 'asphalt')); roll(b2, 55);
    const R = run(b2, 5, (t, c) => { if (t < 0.3) c.hold(55); else c.keys('KeyS', 'KeyK'); });
    const st = R.filter((q) => q.wa < -0.07 && !q.r && q.v > 0.7);
    put('stoppie brake+forward: time, s', st.length * DT, 2);
    put('stoppie: peak angle, deg', maxAbs(st.map((q) => q.wa)) * D, 0);
    put('wheelie/stoppie crashed', +(S.some((q) => q.crashed) || R.some((q) => q.crashed)), 0);
  }
  if (want('berm')) {
    // a round 20 m turn: flat, and with the outside built up into a 25 degree berm. Fastest speed that holds the line
    const hold = (bank) => {
      const R = 20, h = (x, z) => { const r = Math.hypot(x, z - R); return bank ? Math.tan(bank / D) * Math.max(-2, Math.min(4, r - R + 2)) : 0; };
      let best = 0;
      for (let v = 34; v <= 80; v += 2) {
        const b = bike(id, ground(h)); roll(b, v);
        let wide = 0;
        run(b, 3.5, (t, c, p) => { const r = Math.hypot(p.pos.x, p.pos.z - R); wide = Math.max(wide, r - R); c.hold(v); const out = (p.pos.x * p.vel.x + (p.pos.z - R) * p.vel.z) / r; if (r - R + 0.45 * out > -0.3) c.keys('KeyD'); });
        if (wide < 2.5) best = v; else break;
      }
      return best;
    };
    const flat = hold(0), berm = hold(25);
    put('20 m turn flat: fastest, km/h', flat, 0); put('20 m turn 25deg berm: fastest, km/h', berm, 0);
  }
  if (want('hill')) {
    // steepest slope climbed for 60 m from a rolling 20 km/h, and with a run-up at 45 km/h
    for (const [v, name] of [[20, 'from 20 km/h'], [45, 'with a 45 km/h run-up']]) {
      let best = 0;
      for (let g = 4; g <= 40; g += 2) {
        const k = g / 100, b = bike(id, ground((x) => (x > 15 ? (x - 15) * k : 0))); roll(b, v);
        const S = run(b, 25, (t, c, p) => { c.keys('KeyW'); if (p.gear > 1 && b.engine.rpm < b.engine.redlineRpm * 0.5 && p._shiftT <= 0) p.shiftDown(); });
        if (S.some((q) => q.x > 75)) best = g; else break;
      }
      put(`climbs 60 m ${name}, %`, best, 0);
    }
    const b = bike(id, ground()); roll(b, 1, { gear: 1 });
    const S = run(b, 20, (t, c) => c.keys('KeyW'));
    put('0-40 km/h, s', at(S, (q) => q.v > 40 / 3.6), 1); put('speed after 20 s, km/h', S.at(-1).v * 3.6, 0);
  }
  if (want('respawn')) {
    const b = bike(id, ground()); roll(b, 45);
    const rs = new Respawner({ phys: b.phys, world: null, track: null, poseProvider: (pos) => ({ position: pos.clone(), heading: b.phys.yaw }) });
    rs.enabled = true; rs.onTrail = () => true;
    for (let i = 0; i < 60; i++) { b.phys.input.throttle = 0.3; b.phys.step(DT); rs.update(DT, b.phys.state, b.phys.input); }
    b.phys._crash('test');
    let t = 0, r = null, asked = false;
    const tap = (when) => { t = 0; r = null; while (!r && t < 5) { b.phys.step(DT); t += DT; const inp = { throttle: t > when ? 1 : 0, frontBrake: 0, rearBrake: 0 }; r = rs.update(DT, b.phys.state, inp); } return t; };
    put('crash: back riding, hands off, s', tap(9), 2);
    b.phys.respawn({ position: b.phys.pos.clone(), heading: 0 }, { speed: 10, gear: 2 }); rs.reset(); for (let i = 0; i < 60; i++) { b.phys.input.throttle = 0.3; b.phys.step(DT); rs.update(DT, b.phys.state, b.phys.input); }
    b.phys._crash('test'); put('crash: back riding, gas pressed, s', tap(0.3), 2);
  }
  return m;
}

const out = { opt, bikes: {} };
for (const id of opt.bikes.split(',')) out.bikes[id] = measure(id);
if (+opt.sloppy > 0) {
  const file = `${opt.json || 'build/ride-measure'}.sloppy.json`;
  execFileSync(process.execPath, [fileURLToPath(new URL('ride-sim.mjs', import.meta.url)), '--bikes', opt.bikes, '--profiles', 'novice', '--scenarios', 'loop,corner-L-60,corner-R-60,hairpin,offtrack', '--seeds', Array.from({ length: +opt.sloppy }, (_, i) => i + 1).join(','), '--quiet', '1', '--json', file], { stdio: 'ignore' });
  const R = JSON.parse(fs.readFileSync(file)).results;
  for (const id of Object.keys(out.bikes)) {
    const X = R.filter((r) => r.bike === id && !r.a.error), L = X.filter((r) => r.name === 'loop'), M = out.bikes[id];
    const avg = (a, f) => mean(a.map((r) => f(r.a)));
    M['sloppy lap: crashes'] = L.reduce((n, r) => n + r.a.crashes, 0);
    M['sloppy lap: resets pressed'] = L.reduce((n, r) => n + r.a.rPress, 0);
    M['sloppy lap: mean speed, km/h'] = +avg(L, (a) => a.vMeanKmh).toFixed(1);
    M['sloppy lap: metres in 300 s or time'] = L.map((r) => r.a.loopS ? `${r.a.loopS}s` : `${r.a.loopProgressM}m`).join(' ');
    M['sloppy: off the trail, %'] = +avg(X.filter((r) => r.name !== 'offtrack'), (a) => a.offTrackPct).toFixed(1);
    M['sloppy: steer reversals per km'] = +avg(L, (a) => a.revPerKm).toFixed(0);
    M['off-track: back on after, s'] = +avg(X.filter((r) => r.name === 'offtrack'), (a) => a.backOnAfterS ?? 16).toFixed(2);
  }
}
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(out, null, 1));
const base = opt.compare ? JSON.parse(fs.readFileSync(opt.compare)).bikes : null;
const ids = Object.keys(out.bikes), rows = [...new Set(ids.flatMap((id) => Object.keys(out.bikes[id])))];
console.log(`${''.padEnd(58)}${ids.map((id) => id.padStart(base ? 18 : 12)).join('')}`);
const f = (v) => (v == null ? '-' : String(v));
for (const r of rows) console.log(r.padEnd(58) + ids.map((id) => (base ? `${f(base[id]?.[r])} > ${f(out.bikes[id][r])}` : f(out.bikes[id][r])).padStart(base ? 18 : 12)).join(''));
