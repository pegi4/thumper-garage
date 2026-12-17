// Game-logic tests for ride mode (no DOM, no WebGL):
//   checkpoint order, lap/sector timing, best-lap storage, respawn placement
//   (crash / manual / stuck / flipped / off-map), stunt scoring + combos, hill climb,
//   medals, ghost recording, and the real World → track adapter.
//   node tools/game-test.mjs          (pure game logic, fast)
//   node tools/game-test.mjs --ride   (+ autopilot lap on the real world with the real physics)
import * as THREE from 'three';
import {
  Game, makeTrack, augmentTrack, resolveTrack, memoryStorage, fmtTime, medalFor, medalTargets,
  crossed, bestKey, TrickDetector, STUNT_SECONDS, findClimb, du,
} from '../src/sim/game.js';
import { LapRecorder, encodeGhost, decodeGhost, sampleGhost } from '../src/sim/replay.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// ── a test track: circle-ish loop R=100 m with a hill on the +Z side ──
function testTrack({ hill = false } = {}) {
  const pts = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 100, 0, Math.sin(a) * 100)); }
  const spline = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
  const heightAt = hill ? (x, z) => Math.max(0, z) * 0.3 : () => 0;
  const src = makeTrack(spline, { width: 7, checkpoints: 6, startU: 0, heightAt });
  return augmentTrack(src, { heightAt });
}

/** Snapshot of a bike riding along the track at parameter u with speed v. */
function snapAt(track, u, v = 15, extra = {}) {
  const pos = track.pointAt(u);
  const f = track.forwardAt(u);
  return {
    pos, vel: f.clone().multiplyScalar(v), yaw: Math.atan2(-f.z, f.x), speed: v, lean: 0, pitch: 0, groundPitch: 0,
    airborne: false, onGround: { front: true, rear: true }, wheelieAngle: 0, crashed: false, drift: 0,
    throttle: 0.6, gear: 2, engineRunning: true, ...extra,
  };
}

function mkGame(track, opts = {}) {
  const storage = opts.storage || memoryStorage();
  const respawns = [];
  const game = new Game({ track, bikeId: 'testbike', specs: { engine: { power_hp: 45 }, chassis: { wet_weight_kg: 160 } }, storage, onRespawn: (p, r) => respawns.push({ ...p, position: p.position.clone(), reason: r }) });
  return { game, storage, respawns };
}

/** Ride `secs` along the track from u0 at v m/s; returns all events and the end u. */
function ride(game, track, u0, secs, v = 15, dt = 1 / 60, extra) {
  const evs = [];
  let u = u0;
  for (let t = 0; t < secs; t += dt) {
    u += (v * dt) / track.length;
    game.update(dt, snapAt(track, u, v, typeof extra === 'function' ? extra(t) : extra));
    evs.push(...game.takeEvents());
  }
  return { evs, u };
}

console.log('\n── formatting / medals ──');
check('fmtTime 83.456 → 1:23.46', fmtTime(83.456) === '1:23.46', fmtTime(83.456));
check('fmtTime 9.5 → 0:09.50', fmtTime(9.5) === '0:09.50', fmtTime(9.5));
check('fmtTime delta −0.42', fmtTime(-0.42, { plus: true }) === '−0.42', fmtTime(-0.42, { plus: true }));
check('fmtTime delta +1.30', fmtTime(1.3, { plus: true }) === '+1.30', fmtTime(1.3, { plus: true }));
const tt = { kind: 'time', gold: 100, silver: 120, bronze: 140 };
check('medalFor time gold/silver/bronze/none', medalFor(99, tt) === 'gold' && medalFor(110, tt) === 'silver' && medalFor(139, tt) === 'bronze' && medalFor(150, tt) === null);
check('medalFor score', medalFor(5000, { kind: 'score', gold: 6000, silver: 3500, bronze: 1500 }) === 'silver');
const fast = medalTargets('trial', { specs: { engine: { power_hp: 61 }, chassis: { wet_weight_kg: 142 } }, track: { length: 2800 } });
const slow = medalTargets('trial', { specs: { engine: { power_hp: 43 }, chassis: { wet_weight_kg: 166 } }, track: { length: 2800 } });
check('medal targets are per bike (XR650R gold faster than DR650)', fast.gold < slow.gold, `${fast.gold.toFixed(1)} < ${slow.gold.toFixed(1)}`);

console.log('\n── track adapter ──');
const T = testTrack();
check('lap gates: 6 checkpoints incl. finish on the start line', T.lapGates.length === 6 && T.lapGates[5].finish, `${T.lapGates.length}`);
check('gates ordered along the track', T.lapGates.every((g, i, a) => i === 0 || du(T.startU, g.u) > du(T.startU, a[i - 1].u) || g.finish));
check('nearestU(start) ≈ startU', du(T.startU, T.uOf(T.startPose.position)) < 0.002 || du(T.uOf(T.startPose.position), T.startU) < 0.002);
const g0 = T.lapGates[0];
check('crossed(): forward crossing within width', crossed(g0.position.clone().addScaledVector(g0.forward, -1), g0.position.clone().addScaledVector(g0.forward, 1), g0));
check('crossed(): backward crossing ignored', !crossed(g0.position.clone().addScaledVector(g0.forward, 1), g0.position.clone().addScaledVector(g0.forward, -1), g0));
const side = new THREE.Vector3(-g0.forward.z, 0, g0.forward.x).multiplyScalar(40);
check('crossed(): far to the side ignored', !crossed(g0.position.clone().add(side).addScaledVector(g0.forward, -1), g0.position.clone().add(side).addScaledVector(g0.forward, 1), g0));

console.log('\n── time trial: countdown, checkpoints, laps ──');
{
  const { game, storage, respawns } = mkGame(T);
  game.settings.laps = 2;
  game.start('trial');
  check('start → countdown phase, bike placed at the start', game.phase === 'countdown' && respawns.length === 1 && respawns[0].reason === 'start' && respawns[0].position.distanceTo(T.startPose.position) < 0.01);
  check('holding during countdown', game.holding);
  let evs = [];
  for (let t = 0; t < 3.05; t += 1 / 60) { game.update(1 / 60, snapAt(T, T.startU, 0)); evs.push(...game.takeEvents()); }
  const cds = evs.filter((e) => e.type === 'countdown').map((e) => e.n);
  check('countdown beeps 3,2,1 then GO', cds.join(',') === '3,2,1' && evs.some((e) => e.type === 'go') && game.phase === 'running', cds.join(','));
  const v = 15, lapT = T.length / v;
  let r = ride(game, T, T.startU, lapT + 0.5, v);
  const cps = r.evs.filter((e) => e.type === 'checkpoint');
  check('5 checkpoints in order on lap 1', cps.length === 5 && cps.every((c, i) => c.index === i), cps.map((c) => c.index).join(','));
  const lap1 = r.evs.find((e) => e.type === 'lap');
  check('lap 1 time ≈ length / speed', lap1 && near(lap1.time, lapT, 0.1), lap1 ? `${lap1.time.toFixed(2)} vs ${lapT.toFixed(2)}` : 'no lap');
  check('lap 1 is a new best and is stored per bike', lap1?.newBest && JSON.parse(storage.getItem(bestKey('trial', 'testbike'))).time === lap1.time);
  check('first lap has no split delta (no reference)', cps.every((c) => c.delta == null));
  // lap 2, faster → green splits, new best
  r = ride(game, T, r.u, T.length / 18 + 0.3, 18);
  const cps2 = r.evs.filter((e) => e.type === 'checkpoint');
  check('lap 2 splits faster than best → negative deltas', cps2.length === 5 && cps2.every((c) => c.delta < 0), cps2.map((c) => c.delta?.toFixed(2)).join(' '));
  const lap2 = r.evs.find((e) => e.type === 'lap');
  const fin = r.evs.find((e) => e.type === 'finish');
  check('lap 2 new best, then finish after 2 laps', lap2?.newBest && fin && game.phase === 'finished');
  check('result: best lap, medal computed, lap list', fin && fin.result.value === lap2.time && fin.result.laps.length === 2 && 'medal' in fin.result, fin ? `${fmtTime(fin.result.value)} medal=${fin.result.medal}` : '');
}

console.log('\n── checkpoint order: cutting the course does not count ──');
{
  const { game } = mkGame(T);
  game.start('trial');
  for (let t = 0; t < 3.05; t += 1 / 60) game.update(1 / 60, snapAt(T, T.startU, 0));
  game.takeEvents();
  // teleport past gates 0 and 1, then cross gate 2
  const g2 = T.lapGates[2];
  const u2 = g2.u;
  game.respawn({ position: T.pointAt(u2 - 0.02), heading: T.headingAt(u2 - 0.02) }, 'test');
  game.takeEvents();
  const r = ride(game, T, u2 - 0.02, (0.04 * T.length) / 15, 15);
  check('crossing gate 3 before gate 1 gives no checkpoint', !r.evs.some((e) => e.type === 'checkpoint') && game.gateIdx === 0);
}

console.log('\n── respawn placement ──');
{
  const { game, respawns } = mkGame(T);
  game.start('trial');
  for (let t = 0; t < 3.05; t += 1 / 60) game.update(1 / 60, snapAt(T, T.startU, 0));
  // pass two gates
  const uG1 = T.lapGates[1].u;
  const r = ride(game, T, T.startU, (du(T.startU, uG1) * T.length + 10) / 15, 15);
  check('passed 2 checkpoints', r.evs.filter((e) => e.type === 'checkpoint').length === 2);
  // crash → auto respawn ~1.5 s later at checkpoint 2, facing along the track
  const n0 = respawns.length;
  let t = 0;
  while (respawns.length === n0 && t < 5) { game.update(1 / 60, snapAt(T, r.u + 0.01, 0, { crashed: true, crashReason: 'test' })); t += 1 / 60; }
  const rs = respawns[respawns.length - 1];
  check('crash → auto respawn after ~1.5 s', respawns.length === n0 + 1 && near(t, 1.5, 0.05) && rs.reason === 'crash', `t=${t.toFixed(2)}`);
  check('respawn at the last checkpoint', rs.position.distanceTo(T.lapGates[1].position) < 0.5);
  check('respawn heading along the track', angDiff(rs.heading, T.headingAt(T.lapGates[1].u)) < 0.05);
  check('fade covers the respawn', game.fade > 0.5);
  check('crash event emitted once', game.takeEvents().filter((e) => e.type === 'crash').length === 1);
  // manual R
  game.requestRespawn(T.pointAt(r.u + 0.05));
  check('R → respawn at the last checkpoint (timed mode)', respawns[respawns.length - 1].reason === 'manual' && respawns[respawns.length - 1].position.distanceTo(T.lapGates[1].position) < 0.5);
  // stuck: full throttle, not moving
  const n1 = respawns.length; t = 0;
  while (respawns.length === n1 && t < 6) { game.update(1 / 60, snapAt(T, T.lapGates[1].u, 0, { throttle: 1 })); t += 1 / 60; }
  check('stuck > 3 s → respawn', respawns.length === n1 + 1 && respawns[respawns.length - 1].reason === 'stuck' && near(t, 3, 0.1), `t=${t.toFixed(2)}`);
  // upside down
  const n2 = respawns.length; t = 0;
  while (respawns.length === n2 && t < 6) { game.update(1 / 60, snapAt(T, T.lapGates[1].u, 0, { lean: 1.5, throttle: 0 })); t += 1 / 60; }
  check('upside down > 3 s → respawn', respawns.length === n2 + 1 && respawns[respawns.length - 1].reason === 'flipped', `t=${t.toFixed(2)}`);
  // off the map
  const n3 = respawns.length;
  game.update(1 / 60, { ...snapAt(T, 0.3, 10), pos: new THREE.Vector3(5000, 0, 0) });
  check('off the map → immediate respawn', respawns.length === n3 + 1 && respawns[respawns.length - 1].reason === 'offmap');
}
{
  const { game, respawns } = mkGame(T);
  game.start('free');
  const u = 0.37;
  game.requestRespawn(T.pointAt(u).add(new THREE.Vector3(3, 0, 0)));
  const rs = respawns[respawns.length - 1];
  const ru = T.uOf(rs.position);
  check('free ride R → nearest track point just behind you', du(ru, u) * T.length > 1 && du(ru, u) * T.length < 8 && angDiff(rs.heading, T.headingAt(ru)) < 0.05, `${(du(ru, u) * T.length).toFixed(1)} m back`);
}

console.log('\n── stunt challenge ──');
{
  const { game, storage } = mkGame(T);
  game.start('stunt');
  for (let t = 0; t < 3.05; t += 1 / 60) game.update(1 / 60, snapAt(T, T.startU, 0));
  game.takeEvents();
  let u = T.startU;
  const step = (secs, v, extra) => { const r = ride(game, T, u, secs, v, 1 / 60, extra); u = r.u; return r.evs; };
  // 2 s wheelie at 10 m/s = 20 m
  let evs = step(2, 10, { onGround: { front: false, rear: true }, wheelieAngle: 0.3 });
  evs.push(...step(0.4, 10));
  const wh = evs.find((e) => e.type === 'trick' && e.kind === 'wheelie');
  check('wheelie scored by distance', wh && near(wh.dist, 20, 0.7) && wh.text.startsWith('WHEELIE'), wh ? `${wh.text} ${wh.sub}` : 'none');
  const s1 = game.score;
  // big air 1.2 s, clean landing
  evs = step(1.2, 14, { airborne: true, onGround: { front: false, rear: false } });
  evs.push(...step(0.7, 14));
  const air = evs.find((e) => e.type === 'trick' && e.kind === 'air');
  const clean = evs.find((e) => e.type === 'trick' && e.kind === 'clean');
  check('big air scored after landing', air && air.text.startsWith('BIG AIR') && air.big, air?.text);
  check('clean landing bonus', !!clean);
  check('second trick in the window → x2 combo', air?.mult === 2 && evs.some((e) => e.type === 'popup' && /x2 COMBO/.test(e.text)), `mult=${air?.mult}`);
  check('combo multiplies the points', game.score - s1 === air.points * 2 + clean.points * 2, `${game.score - s1}`);
  // stoppie
  evs = step(0.5, 6, { onGround: { front: true, rear: false }, wheelieAngle: -0.2 });
  evs.push(...step(0.3, 6));
  const st = evs.find((e) => e.type === 'trick' && e.kind === 'stoppie');
  check('stoppie scored, combo x3', st && st.mult === 3, st ? `${st.text} x${st.mult}` : 'none');
  // crash → combo lost
  evs = step(0.2, 0, { crashed: true });
  check('crash resets the combo', game.mult === 1 && evs.some((e) => e.type === 'popup' && /COMBO LOST/.test(e.text)));
  // crash during air → no points
  step(1.6, 0); // let the respawn happen
  game.takeEvents();
  const s2 = game.score;
  step(1.0, 12, { airborne: true, onGround: { front: false, rear: false } });
  step(0.2, 0, { crashed: true });
  step(0.4, 0, { crashed: true });
  check('crashing on landing scores no air', game.score === s2);
  // run out the clock
  const remaining = STUNT_SECONDS - game.time + 0.1;
  evs = step(remaining, 5);
  const fin = evs.find((e) => e.type === 'finish');
  check('90 s stunt run finishes with the score', fin && fin.result.value === game.score && fin.result.kind === 'score', fin ? `${fin.result.value} pts medal=${fin.result.medal}` : '');
  check('stunt high score stored per bike', JSON.parse(storage.getItem(bestKey('stunt', 'testbike'))).score === game.score);
}
{
  const d = new TrickDetector();
  let out = [];
  for (let i = 0; i < 15; i++) out.push(...d.update(1 / 60, { speed: 10, onGround: { front: false, rear: true }, wheelieAngle: 0.3, pos: new THREE.Vector3() }));
  for (let i = 0; i < 30; i++) out.push(...d.update(1 / 60, { speed: 10, onGround: { front: true, rear: true }, wheelieAngle: 0, pos: new THREE.Vector3() }));
  check('short wheelie (< 3 m) is not a trick', out.length === 0);
}

console.log('\n── hill climb ──');
{
  const H = testTrack({ hill: true });
  const c = findClimb(H);
  check('climb section found with a real rise', c.rise > 15 && c.length >= 240, `rise ${c.rise.toFixed(1)} m over ${c.length.toFixed(0)} m`);
  const { game, respawns } = mkGame(H);
  game.start('climb');
  check('climb starts at the bottom of the section', respawns[0].position.distanceTo(c.start.position) < 0.5);
  for (let t = 0; t < 3.05; t += 1 / 60) game.update(1 / 60, snapAt(H, c.startU, 0));
  game.takeEvents();
  const v = 12;
  const r = ride(game, H, c.startU, c.length / v + 0.5, v);
  const fin = r.evs.find((e) => e.type === 'finish');
  check('reach the summit → finish with time ≈ length/speed', fin && near(fin.result.value, c.length / v, 0.15), fin ? fmtTime(fin.result.value) : 'no finish');
  check('climb checkpoints passed in order', r.evs.filter((e) => e.type === 'checkpoint').length === c.gates.length - 1);
}

console.log('\n── ghost recording ──');
{
  const rec = new LapRecorder(15);
  rec.start();
  const obj = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
  for (let t = 0; t <= 10; t += 1 / 60) { obj.position.set(t * 10, 0, 0); obj.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 0.1); rec.sample(t, obj); }
  const data = rec.finish(10, obj);
  check('~15 samples/s recorded', data.t.length >= 148 && data.t.length <= 153, `${data.t.length}`);
  const back = decodeGhost(encodeGhost(data));
  const p = new THREE.Vector3(), q = new THREE.Quaternion();
  const ok = back && sampleGhost(back, 5.03, p, q);
  check('encode/decode + interpolated sample', ok && near(p.x, 50.3, 0.05), `x=${p.x.toFixed(3)}`);
  check('outside the recording → hidden', !sampleGhost(back, 20, p, q));
  check('encoded size is small', encodeGhost(data).length < 12000, `${encodeGhost(data).length} B for 10 s`);
}

console.log('\n── real world → track ──');
try {
  const { World } = await import('../src/sim/world.js');
  const w = new World({ seed: 7 });
  const track = resolveTrack(w);
  check('resolveTrack(world) gives a closed spline + gates', !!track.spline && track.lapGates.length >= 4, `${track.name}: ${track.length.toFixed(0)} m, ${track.lapGates.length} gates, getTrack=${typeof w.getTrack === 'function'}`);
  const sp = track.startPose;
  check('start pose on the track, heading along it', du(track.startU, track.uOf(sp.position)) < 0.003 || du(track.uOf(sp.position), track.startU) < 0.003);
  const c = track.climbInfo();
  check('hill-climb section on the real map', c.length > 200 && c.rise > 3, `rise ${c.rise.toFixed(1)} m over ${c.length.toFixed(0)} m`);
  const { game, respawns } = mkGame(track);
  game.start('trial');
  check('trial start places the bike on the real track', respawns[0].position.distanceTo(sp.position) < 0.5 && Number.isFinite(respawns[0].position.y));
  game.start('free');
  check('free ride starts on the start line too (not in front of a jump)', respawns[respawns.length - 1].position.distanceTo(sp.position) < 0.5);
  if (track.park) {
    game.start('stunt');
    const p = respawns[respawns.length - 1].position;
    check('stunt challenge starts in the jump park', track.inPark(p), `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    const loop = track.parkLoop();
    check('park demo loop is closed and inside the park', loop.length > 20 && loop.every((q) => track.inPark({ x: q.x, z: q.z })), `${loop.length} points`);
    // no vertical walls in the park heightfield (a hard-edged berm cut-off launched the physics)
    const B = track.park.bounds, st = 0.25;
    let worst = 0, at = '';
    for (let x = B.x0; x < B.x1; x += st) for (let z = B.z0; z < B.z1; z += st) {
      const h = w.height(x, z), d = Math.max(Math.abs(w.height(x + st, z) - h), Math.abs(w.height(x, z + st) - h));
      if (d > worst) { worst = d; at = `${x.toFixed(0)}, ${z.toFixed(0)}`; }
    }
    check('jump park ground has no steps / walls (< 0.45 m per 0.25 m; table sides ≈ 0.3)', worst < 0.45, `steepest ${worst.toFixed(2)} m per ${st} m at ${at}`);
  }
} catch (e) {
  check('real world → track', false, e.stack || e.message);
}

console.log('\n── ride camera: free orbit follows the bike ──');
try {
  // the real Viewer frame loop (callbacks → pan-box clamp → orbit limits → OrbitControls.update)
  // on a stub instance (no WebGL), with the garage pan box still set from the studio framing
  const { Viewer } = await import('../src/core/viewer.js');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  const { RideCamera } = await import('../src/sim/camera.js');
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 5000);
  camera.position.set(3, 1.2, 3);
  const controls = new OrbitControls(camera);
  controls.enableDamping = true; controls.dampingFactor = 0.085; controls.minDistance = 1.2; controls.maxDistance = 40;
  controls.target.set(0.7, 0.6, 0);
  const garageBox = new THREE.Box3(new THREE.Vector3(-1.6, 0.02, -0.9), new THREE.Vector3(2.2, 1.9, 0.9));
  const v = Object.assign(Object.create(Viewer.prototype), {
    camera, controls, _frameCbs: [], _cameraLocked: false, _fly: null, continuous: false, _dirty: 0, shot: false,
    _turntable: false, model: null, garage: { visible: false }, _panBox: garageBox.clone(), _ctrlChanged: false,
    _perf: { acc: 0, n: 0 }, _renderedCam: { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 0 }, time: 0,
    render() {}, _adaptPerf() {}, invalidate() {},
  });
  const ground = (x, z) => 2 + 0.02 * x; // gentle slope, bike far from the garage origin
  const world = { height: ground };
  const yaw = 0.7, fwd = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const phys = { pos: new THREE.Vector3(180, 0, -140), yaw, speed: 12, crashed: false, lean: 0, front: { sv: 0 }, rear: { sv: 0 } };
  phys.pos.y = ground(phys.pos.x, phys.pos.z) + 0.6;
  const root = new THREE.Object3D();
  const ctx = { root, phys, world, model: { geometry: {} } };
  const rc = new RideCamera({ camera, controls, viewer: v });
  v._frameCbs.push((dt) => {
    phys.pos.addScaledVector(fwd, phys.speed * dt); phys.pos.y = ground(phys.pos.x, phys.pos.z) + 0.6;
    root.position.copy(phys.pos);
    rc.update(dt, ctx);
  });
  const run = (secs) => { for (let t = 0; t < secs; t += 1 / 60) v.frame(1 / 60); };
  const aimErr = () => {
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const to = phys.pos.clone().sub(camera.position).normalize();
    return THREE.MathUtils.radToDeg(dir.angleTo(to));
  };
  rc.setMode('chase'); run(1);
  check('chase cam looks at the bike', aimErr() < 25, `${aimErr().toFixed(1)}°`);
  rc.setMode('orbit'); run(1 / 60);
  const rel = camera.position.clone().sub(phys.pos);
  check('free orbit starts behind/beside the bike', rel.dot(fwd) < -2 && rel.length() > 3 && rel.length() < 8 && rel.y > 0.3,
    `${rel.dot(fwd).toFixed(1)} m along heading, ${rel.length().toFixed(1)} m away, ${rel.y.toFixed(1)} m up`);
  check('free orbit aims at the bike on entry', aimErr() < 12 && controls.target.distanceTo(phys.pos) < 1.5, `${aimErr().toFixed(1)}°, target ${controls.target.distanceTo(phys.pos).toFixed(2)} m off`);
  check('studio pan box parked, viewer renders every frame', v._panBox === null && v.continuous === true);
  run(4); // 48 m further down the slope
  const d = camera.position.distanceTo(phys.pos);
  check('free orbit keeps targeting + following the moving bike', aimErr() < 12 && controls.target.distanceTo(phys.pos) < 1.5 && d > 2 && d < 10, `${aimErr().toFixed(1)}°, ${d.toFixed(1)} m away, bike at ${phys.pos.x.toFixed(0)}, ${phys.pos.z.toFixed(0)}`);
  // user orbits 90° round the bike → the angle is kept while following
  controls.target.copy(phys.pos); controls.update();
  const off0 = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  camera.position.copy(controls.target).add(off0);
  run(2);
  const off1 = camera.position.clone().sub(controls.target);
  check('user orbit angle is kept while following', off1.angleTo(off0) < 0.15 && aimErr() < 12, `${THREE.MathUtils.radToDeg(off1.angleTo(off0)).toFixed(1)}° drift`);
  // respawn far away (snap) → re-framed behind the bike
  phys.pos.set(-300, 0, 260); phys.pos.y = ground(phys.pos.x, phys.pos.z) + 0.6; rc.snap(); run(1 / 60);
  const rel2 = camera.position.clone().sub(phys.pos);
  check('respawn re-frames the orbit behind the bike', rel2.dot(fwd) < -2 && rel2.length() < 8 && aimErr() < 12, `${rel2.length().toFixed(1)} m, ${aimErr().toFixed(1)}°`);
  rc.setMode('chase');
  check('leaving orbit restores the studio pan box', v._panBox && v._panBox.equals(garageBox));
  rc.setMode('orbit'); rc.dispose();
  check('ride exit (dispose) restores the studio pan box', v._panBox && v._panBox.equals(garageBox));
} catch (e) {
  check('ride camera orbit', false, e.stack || e.message);
}

// ── integration (optional, --ride): real World + BikePhysics + EngineSim + TrackPilot + Game ──
if (process.argv.includes('--ride')) {
  console.log('\n── integration: autopilot time trial on the real track ──');
  try {
    const { World } = await import('../src/sim/world.js');
    const { BikePhysics } = await import('../src/sim/physics.js');
    const { EngineSim } = await import('../src/sim/engine-sim.js');
    const { buildPlaceholder } = await import('../src/bikes/_placeholder.js');
    const { specsFor } = await import('../src/data/specs.js');
    const { TrackPilot } = await import('../src/sim/game.js');
    const id = 'dr650se', specs = specsFor(id);
    const w = new World({ seed: 7 });
    const track = resolveTrack(w);
    const model = buildPlaceholder({ id, specs });
    const engine = new EngineSim(specs, { seed: 7 });
    const phys = new BikePhysics({ geometry: model.geometry, specs, engine, ground: w });
    phys.autoClutch = true;
    const storage = memoryStorage();
    const game = new Game({ track, bikeId: id, specs, storage, onRespawn: (pose) => {
      const a = new THREE.Vector3().copy(pose.position); a.position = pose.position.clone(); a.heading = pose.heading; a.speed = 0;
      phys.reset(a, pose.heading, { speed: 0 }); phys.setGear(0);
    } });
    game.settings.laps = 1;
    const pilot = new TrackPilot(track, phys);
    const run = (mode, maxT) => {
      game.start(mode);
      pilot.reset();
      pilot.usePark = mode === 'stunt' && !!track.park;
      const dt = 1 / 60, evs = [];
      let crashes = 0, t = 0, maxSpeed = 0;
      for (; t < maxT && game.phase !== 'finished'; t += dt) {
        if (game.holding) { phys.input.throttle = 0.2; phys.input.frontBrake = 1; phys.input.rearBrake = 1; if (!engine.running && !engine.starting) engine.start(); }
        else pilot.update(dt, () => game.requestRespawn(phys.pos, phys.yaw));
        phys.step(dt);
        phys.takeEvents?.();
        const st = phys.state || {};
        game.update(dt, { pos: phys.pos, vel: phys.vel, yaw: phys.yaw, speed: phys.speed, lean: phys.lean, pitch: phys.pitch, groundPitch: phys.groundPitch ?? 0,
          airborne: st.airborne ?? !phys.grounded, onGround: st.onGround ?? { front: phys.front.contact, rear: phys.rear.contact }, wheelieAngle: phys.wheelieAngle,
          crashed: phys.crashed, drift: phys.drift, throttle: phys.input.throttle, gear: phys.gear, engineRunning: engine.running });
        maxSpeed = Math.max(maxSpeed, phys.speed);
        for (const e of game.takeEvents()) { evs.push(e); if (e.type === 'crash') crashes++; }
      }
      return { evs, crashes, t, maxSpeed };
    };
    {
      const { evs, crashes, t } = run('trial', 400);
      const cps = evs.filter((e) => e.type === 'checkpoint').length;
      const fin = evs.find((e) => e.type === 'finish');
      check('autopilot passes the checkpoints in order', cps >= track.lapGates.length - 1, `${cps}/${track.lapGates.length - 1} checkpoints, ${crashes} crashes, ${game.respawns} respawns, ${t.toFixed(0)} s`);
      check('autopilot finishes a lap', !!fin, fin ? `lap ${fmtTime(fin.result.value)} (gold ${fmtTime(fin.result.targets.gold)}, bronze ${fmtTime(fin.result.targets.bronze)}) medal=${fin.result.medal}` : `phase=${game.phase} gate=${game.gateIdx}`);
    }
    if (track.park) {
      console.log('\n── integration: autopilot stunt run in the jump park ──');
      const { evs, crashes, maxSpeed } = run('stunt', STUNT_SECONDS + 5);
      const tricks = evs.filter((e) => e.type === 'trick');
      const fin = evs.find((e) => e.type === 'finish');
      const inPark = track.inPark(phys.pos);
      check('park autopilot stays in the jump park', inPark, `${phys.pos.x.toFixed(0)}, ${phys.pos.z.toFixed(0)}, top speed ${(maxSpeed * 3.6).toFixed(0)} km/h`);
      check('park autopilot scores airtime in the stunt challenge', !!fin && fin.result.value > 0 && tricks.some((e) => e.kind === 'air'), `${fin?.result.value ?? 0} pts, ${tricks.length} tricks (${[...new Set(tricks.map((e) => e.kind))].join(', ')}), ${crashes} crashes, respawns: ${evs.filter((e) => e.type === 'respawn' && e.reason !== 'start').map((e) => e.reason).join(',') || 'none'}`);
    }
  } catch (e) { check('integration ride', false, e.stack || e.message); }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
