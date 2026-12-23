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
import { RideMenu } from '../src/sim/menu.js';
import { BIKES } from '../src/bikes/registry.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;
{
  const passes = code => {
    let passThrough = true;
    RideMenu.prototype._key.call({ open:true, kind:'pause' }, {
      code, stopImmediatePropagation() { passThrough = false; }, preventDefault() {},
    });
    return passThrough;
  };
  check('Pause passes every bike shortcut to the garage',
    BIKES.slice(0, 10).every((_, i) => passes('Digit' + ((i + 1) % 10))));
  check('Pause still blocks throttle and shift inputs',
    ['KeyW','KeyS','KeyE','KeyQ'].every(code => !passes(code)));
}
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
  // the game decides WHERE (respawnPose); detection is ride.js's Respawner (game.externalRespawn, PLAN §4.4)
  const { game, respawns } = mkGame(T);
  check('detection handed to the Respawner by default (externalRespawn)', game.externalRespawn === true);
  game.start('trial');
  for (let t = 0; t < 3.05; t += 1 / 60) game.update(1 / 60, snapAt(T, T.startU, 0));
  const uG1 = T.lapGates[1].u;
  const r = ride(game, T, T.startU, (du(T.startU, uG1) * T.length + 10) / 15, 15);
  check('passed 2 checkpoints', r.evs.filter((e) => e.type === 'checkpoint').length === 2);
  const n0 = respawns.length;
  let t = 0;
  for (; t < 2; t += 1 / 60) game.update(1 / 60, snapAt(T, r.u + 0.01, 0, { crashed: true, crashReason: 'test' }));
  check('external: a crash is counted + faded but not respawned by the game', respawns.length === n0 && game.crashes === 1 && game.fade > 0.5, `crashes ${game.crashes}, fade ${game.fade.toFixed(2)}`);
  check('crash event emitted once', game.takeEvents().filter((e) => e.type === 'crash').length === 1);
  // the Respawner fires: the game places the bike just behind, on the line, facing along the track
  const pose = game.respawnPose(T.pointAt(r.u + 0.01), 'crash', T.headingAt(r.u + 0.01));
  game.respawn(pose, 'crash');
  const rs = respawns[respawns.length - 1], ru = T.uOf(rs.position);
  const back = du(ru, r.u + 0.01) * T.length;
  check('timed crash → nearest trail point a few m behind (not the last gate)', back > 1 && back < 8 && rs.position.distanceTo(T.lapGates[1].position) > 5, `${back.toFixed(1)} m back`);
  check('respawn heading along the track', angDiff(rs.heading, T.headingAt(ru)) < 0.05);
  check('fade covers the respawn', game.fade > 0.5);
  // never past the next gate (no skipping a checkpoint by respawning)
  const g2 = T.lapGates[2];
  const pAfter = game.respawnPose(T.pointAt(g2.u + 10 / T.length), 'manual', T.headingAt(g2.u));
  check('timed respawn never lands past the next gate', du(T.uOf(pAfter.position), g2.u) * T.length > 2 && du(T.uOf(pAfter.position), g2.u) * T.length < 12, `${(du(T.uOf(pAfter.position), g2.u) * T.length).toFixed(1)} m before gate ${g2.index ?? 2}`);
  game.requestRespawn(T.pointAt(r.u + 0.05));
  check('R → rolling respawn on the line (timed mode)', respawns[respawns.length - 1].reason === 'manual' && du(T.uOf(respawns[respawns.length - 1].position), r.u + 0.05) * T.length < 8);
  // roaming far away: toast, then a respawn after 5 s
  game.takeEvents();
  const n4 = respawns.length; t = 0;
  while (respawns.length === n4 && t < 7) { game.update(1 / 60, { ...snapAt(T, 0.3, 10), pos: new THREE.Vector3(950, 0, 0) }); t += 1 / 60; }
  check('roaming > 900 m → "return" popup, respawn after 5 s', respawns.length === n4 + 1 && near(t, 5, 0.1) && respawns[respawns.length - 1].reason === 'lost', `t=${t.toFixed(2)}`);
}
{
  // legacy in-game detection (game.externalRespawn = false): crash / stuck / flipped / off-map
  const { game, respawns } = mkGame(T);
  game.externalRespawn = false;
  game.start('trial');
  for (let t = 0; t < 3.05; t += 1 / 60) game.update(1 / 60, snapAt(T, T.startU, 0));
  const uG1 = T.lapGates[1].u;
  const r = ride(game, T, T.startU, (du(T.startU, uG1) * T.length + 10) / 15, 15);
  const n0 = respawns.length;
  let t = 0;
  while (respawns.length === n0 && t < 5) { game.update(1 / 60, snapAt(T, r.u + 0.01, 0, { crashed: true, crashReason: 'test' })); t += 1 / 60; }
  check('legacy: crash → auto respawn after ~1.5 s', respawns.length === n0 + 1 && near(t, 1.5, 0.05) && respawns[respawns.length - 1].reason === 'crash', `t=${t.toFixed(2)}`);
  const n1 = respawns.length; t = 0;
  while (respawns.length === n1 && t < 6) { game.update(1 / 60, snapAt(T, T.lapGates[1].u, 0, { throttle: 1 })); t += 1 / 60; }
  check('legacy: stuck > 3 s → respawn', respawns.length === n1 + 1 && respawns[respawns.length - 1].reason === 'stuck' && near(t, 3, 0.1), `t=${t.toFixed(2)}`);
  const n2 = respawns.length; t = 0;
  while (respawns.length === n2 && t < 6) { game.update(1 / 60, snapAt(T, T.lapGates[1].u, 0, { lean: 1.5, throttle: 0 })); t += 1 / 60; }
  check('legacy: upside down > 3 s → respawn', respawns.length === n2 + 1 && respawns[respawns.length - 1].reason === 'flipped', `t=${t.toFixed(2)}`);
  const n3 = respawns.length;
  game.update(1 / 60, { ...snapAt(T, 0.3, 10), pos: new THREE.Vector3(5000, 0, 0) });
  check('legacy: off the map → immediate respawn', respawns.length === n3 + 1 && respawns[respawns.length - 1].reason === 'offmap');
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
{
  // settings v1 → v2: Easy + assisted manual + game HUD (a deliberate Sim choice is kept)
  const { loadSettings } = await import('../src/sim/game.js');
  const st = memoryStorage();
  st.setItem('thg.ride.settings', JSON.stringify({ assist: 'sport', gearbox: 'manual', laps: 3 }));
  const a = loadSettings(st);
  st.setItem('thg.ride.settings', JSON.stringify({ assist: 'sim', gearbox: 'manual' }));
  const b = loadSettings(st);
  st.setItem('thg.ride.settings', JSON.stringify({ v: 2, assist: 'sport', gearbox: 'manual', hud: 'sim' }));
  const c = loadSettings(st);
  check('settings migration v1 → v2 (Easy, assisted manual, game HUD; Sim kept; v2 untouched)',
    a.assist === 'arcade' && a.gearbox === 'assisted' && a.hud === 'game' && a.laps === 3 && b.assist === 'sim' && b.gearbox === 'manual' && c.assist === 'sport' && c.hud === 'sim',
    `${a.assist}/${a.gearbox}/${a.hud} · ${b.assist}/${b.gearbox} · ${c.assist}/${c.hud}`);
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

{
  function landing(pitch, groundPitch, both = true) {
    const d = new TrickDetector(), events = [];
    for (let k=0;k<45;k++) d.update(1/60,{airborne:true,speed:14});
    for (let k=0;k<35;k++) {
      events.push(...d.update(1/60,{speed:14,airborne:false,onGround:{front:both,rear:true},
        pitch:k===0?pitch:groundPitch,groundPitch}));
    }
    return events;
  }
  check('a pitch matched to a downhill landing earns a clean bonus', landing(-.41,-.41).some(t=>t.kind==='clean'));
  for (const sign of [-1,1]) {
    const jumps = landing(sign*.45,0);
    check('landing pitch is judged at contact '+sign, !jumps.some(t=>t.kind==='clean') &&
      jumps.some(t=>t.kind==='air' && t.points>0 && t.label.includes(sign>0?'NOSE HIGH':'NOSE LOW')));
  }
  check('a one-wheel landing must settle before the bonus', !landing(0,0,false).some(t=>t.kind==='clean'));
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

console.log('\n── world: props registry + trail API (PLAN §4.2 / §5) ──');
try {
  const { World } = await import('../src/sim/world.js');
  const w = new World({ seed: 7 });
  w.build(null);
  const T = w.getTrack(), t = T.trail;
  const props = w.props();
  const kinds = props.reduce((a, p) => { a[p.kind] = (a[p.kind] || 0) + 1; return a; }, {});
  check('props registered with shapes (trees, rocks, capsule logs, box bales / vans)', kinds.tree > 500 && props.some((p) => p.kind === 'log' && p.shape === 'capsule') && props.some((p) => p.kind === 'bale' && p.shape === 'box') && props.some((p) => p.kind === 'van' && p.shape === 'box'), JSON.stringify(kinds));
  check('soft / hard flags (bales, arches, posts give way; trees, rocks are solid)', props.filter((p) => ['bale', 'arch', 'gate', 'sign'].includes(p.kind)).every((p) => p.soft) && props.filter((p) => ['tree', 'rock'].includes(p.kind)).every((p) => !p.soft));
  const tree = props.find((p) => p.kind === 'tree' && Math.hypot(p.x, p.z) < 600);
  const hits = w.queryProps(tree.x + tree.r + 0.2, tree.z, 0.4, []);
  const h = hits.find((q) => q.id === tree.id);
  check('queryProps: overlap with depth + unit normal from the prop to the query', !!h && near(h.depth, 0.2, 0.02) && near(h.nx, 1, 0.01) && near(Math.hypot(h.nx, h.nz), 1, 1e-6), h ? `depth ${h.depth.toFixed(3)}, n (${h.nx.toFixed(2)}, ${h.nz.toFixed(2)})` : 'no hit');
  check('queryProps: no overlap → empty (out array reused)', w.queryProps(tree.x + tree.r + 0.45, tree.z, 0.4, hits) === hits && hits.every((q) => q.id !== tree.id));
  check('collide() (legacy) agrees with queryProps', w.collide(tree.x, tree.z, 0.1) === 'tree' && !w.collide(tree.x + 30, tree.z + 30, 0.01) || w.collide(tree.x + 30, tree.z + 30, 0.01) !== 'tree');
  const log = props.find((p) => p.kind === 'log' && p.shape === 'capsule');
  const mx = (log.ax + log.bx) / 2, mz = (log.az + log.bz) / 2;
  const ex = log.bx - log.ax, ez = log.bz - log.az, el = Math.hypot(ex, ez);
  const lh = w.queryProps(mx + (-ez / el) * (log.r + 0.3), mz + (ex / el) * (log.r + 0.3), 0.4, []).find((q) => q.id === log.id);
  check('capsule log: hit along its length, normal across it', !!lh && Math.abs(lh.nx * ex + lh.nz * ez) / el < 0.05, lh ? `n·axis ${(Math.abs(lh.nx * ex + lh.nz * ez) / el).toFixed(3)}` : 'no hit');
  // corridor: no hard prop within half-width + 1.5 m of the line; ridable width ≥ 6 m (forest ≥ 5)
  let hard = 0, minW = Infinity, minWf = Infinity;
  for (const p of props) {
    if (p.soft || !p.collidable) continue;
    const q = t.nearest(p.x, p.z, {}); if (!q) continue;
    const r = p.shape === 'capsule' ? 0 : p.r;
    if (Math.abs(q.d) - r < t.at(T.hw, q.s) + 1.5 && p.shape !== 'capsule') hard++;
  }
  const fs = T.sections.find((S) => S.id === 'forest');
  for (let s = 0; s < t.length; s += 1) {
    const hw = t.at(T.hw, s), inF = s >= fs.s0 - 14 && s <= fs.s1 + 14;
    if (inF) minWf = Math.min(minWf, 2 * hw); else minW = Math.min(minW, 2 * hw);
  }
  check('no hard prop inside the riding corridor (half-width + 1.5 m)', hard === 0, `${hard} hard props`);
  check('ridable width ≥ 6 m (forest ≥ 5 m)', minW >= 6 && minWf >= 5, `min ${minW.toFixed(2)} m, forest ${minWf.toFixed(2)} m`);
  // trackFrame / respawnPose / waterDepth / sphereCast
  const p0 = t.sample(T.intS(300));
  const rx = Math.sin(p0.heading), rz = Math.cos(p0.heading);
  const f = w.trackFrame(p0.x + rx * 1.5, p0.z + rz * 1.5, {});
  check('trackFrame: public s, signed offset (+ right), half-width, onTrack', near(f.s, 300, 1.5) && near(f.d, 1.5, 0.15) && f.halfWidth > 2.5 && f.onTrack === true && !!f.section, `s ${f.s.toFixed(1)}, d ${f.d.toFixed(2)}, hw ${f.halfWidth.toFixed(2)}, ${f.section}`);
  check('trackFrame: 20 m off the trail → not on track', w.trackFrame(p0.x + rx * 20, p0.z + rz * 20, {}).onTrack === false);
  // respawn next to the forest trees: on the line, behind, clear of hard props, facing along
  const fp = t.sample(fs.s0 + 60);
  const rp = w.respawnPose(fp.x, fp.z, { heading: fp.heading, back: 5 });
  const rf = w.trackFrame(rp.x, rp.z, {});
  const clear = !w.queryProps(rp.x, rp.z, 1.5, []).some((q) => !q.soft);
  check('respawnPose: on the centre line ≥ 5 m behind, clear of props, facing the way you rode', Math.abs(rf.d) < 0.3 && rf.s < T.pubS(fs.s0 + 60) - 4.5 && clear && Math.cos(rp.heading - fp.heading) > 0.95 && near(rp.y, w.height(rp.x, rp.z), 1e-6), `d ${rf.d.toFixed(2)}, ${(T.pubS(fs.s0 + 60) - rf.s).toFixed(1)} m back`);
  const rr = w.respawnPose(fp.x, fp.z, { heading: fp.heading + Math.PI, back: 5 });
  check('respawnPose: riding the loop backwards → faces backwards, placed behind you', Math.cos(rr.heading - fp.heading) < -0.85 && w.trackFrame(rr.x, rr.z, {}).s > T.pubS(fs.s0 + 60) + 4.5);
  const cx = T.creekCrossS != null ? t.sample(T.creekCrossS) : null;
  check('waterDepth: > 0 in the ford, 0 on the start straight', !!cx && w.waterDepth(cx.x, cx.z) >= 0 && w.waterDepth(p0.x, p0.z) === 0 && (() => { for (let s = 0; s < T.creek.length; s += 2) { const q = T.creek.sample(s); if (w.waterDepth(q.x, q.z) > 0.1) return true; } return false; })());
  const y0 = w.height(tree.x, tree.z) + 1.3;
  const thru = w.sphereCast({ x: tree.x - 4, y: y0, z: tree.z }, { x: tree.x + 4, y: y0, z: tree.z }, 0.3);
  const open = w.sphereCast({ x: p0.x, y: w.height(p0.x, p0.z) + 1.5, z: p0.z }, { x: p0.x - Math.cos(p0.heading) * 5, y: w.height(p0.x, p0.z) + 2.2, z: p0.z + Math.sin(p0.heading) * 5 }, 0.3);
  check('sphereCast: a trunk stops the cast near it, open trail is free', thru > 0.3 && thru < 0.5 && open === 1, `trunk ${thru.toFixed(2)}, open ${open.toFixed(2)}`);
  // log ramps: no near-vertical faces on the riding line
  let face = 0;
  for (const b of w.bumps) {
    if (b.type !== 'log' || b.kind === 'root') continue;
    const q = t.nearest(b.cx, b.cz, {}), pp = t.sample(q.s), fx = Math.cos(pp.heading), fz = -Math.sin(pp.heading);
    for (let k = -40; k < 40; k++) { const x = b.cx + fx * k * 0.025, z = b.cz + fz * k * 0.025; face = Math.max(face, Math.atan(Math.abs(w.height(x + fx * 0.025, z + fz * 0.025) - w.height(x, z)) / 0.025) * 57.3); }
  }
  check('forest logs ramped (face ≤ 32°, height ≤ 0.25 m)', face <= 32, `${face.toFixed(1)}°`);
  // performance contract: height ≤ 1.5 µs, queryProps ≤ 3 µs (loose here: shared CI box)
  const N = 100000, arr = [];
  let acc = 0, a = performance.now();
  for (let i = 0; i < N; i++) { const q = t.sample((i * 7.3) % t.length); acc += w.queryProps(q.x + (i % 5) - 2, q.z, 0.45, arr).length; }
  const qUs = (performance.now() - a) * 1000 / N;
  check('queryProps ≤ 3 µs per call', qUs <= 3, `${qUs.toFixed(2)} µs (incl. a path sample)`);
  void acc;
} catch (e) {
  check('world props / trail API', false, e.stack || e.message);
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

// ── ride controls (playtest r1: B1 neutral trap, B2 Ctrl browser shortcuts) ──
{
  console.log('\n── ride controls: bindings + gearbox ──');
  const { RideInput } = await import('../src/sim/input.js');
  const inp = new RideInput(null);
  const key = (code, down = true, mods = {}) => {
    const e = { code, target: {}, repeat: false, ...mods, dp: false, preventDefault() { this.dp = true; }, stopPropagation() {} };
    inp._key(e, down);
    return e;
  };
  for (const c of ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight']) { key(c); key(c, false); }
  inp.update(1 / 60);
  check('Ctrl / Alt are not ride bindings (no gear-down, no clutch)', inp.takeEvents().length === 0 && inp.state.clutch === 0);
  const chords = ['KeyD', 'KeyS', 'KeyA', 'KeyW'].map((c) => { const e = key(c, true, { ctrlKey: true }); key(c, false, { ctrlKey: true }); return e.dp; });
  const altD = key('KeyD', true, { altKey: true }).dp; key('KeyD', false);
  check('Ctrl+D/S/A/W and Alt+D on ride keys are preventDefault-ed (no bookmark / save / address-bar focus mid-ride)', chords.every(Boolean) && altD, chords.join(','));
  inp.takeEvents();
  key('KeyQ'); key('KeyQ', false);
  check('Q is still gear-down', inp.takeEvents().some((e) => e.type === 'gearDown'));
  const { BikePhysics } = await import('../src/sim/physics.js');
  const { EngineSim } = await import('../src/sim/engine-sim.js');
  const { buildPlaceholder } = await import('../src/bikes/_placeholder.js');
  const { specsFor } = await import('../src/data/specs.js');
  const specs = specsFor('xr650r');
  const model = buildPlaceholder({ id: 'xr650r', specs });
  const engine = new EngineSim(specs, { seed: 1 });
  const { TestGround } = await import('../src/sim/physics.js');
  const phys = new BikePhysics({ geometry: model.geometry, specs, engine, ground: new TestGround({ surface: 'dirt' }) });
  phys.setGear(3);
  for (let i = 0; i < 6; i++) phys.shiftDown();
  const g6 = phys.gear;
  phys.setGear(0); phys.shiftDown();
  check('gear-down from 1st stays in 1st (6 × down from 3rd → 1st); down from N → 1st', g6 === 1 && phys.gear === 1, `after 6× down: ${g6}, N → down: ${phys.gear}`);
}

// ── ride controls (playtest r2: B2 pad hold-A, B3 focused slider, N1 QWERTZ, N5 hold timers under jank, N2 soft props) ──
{
  console.log('\n── ride controls r2: focus, layouts, pad hold, hold timers, soft props ──');
  const { RideInput, isTextTarget } = await import('../src/sim/input.js');
  const inp = new RideInput(null);
  const ev = (code, down, target = {}, mods = {}) => {
    const e = { code, target, repeat: false, ...mods, dp: false, preventDefault() { this.dp = true; }, stopPropagation() {} };
    inp._key(e, down);
    return e;
  };
  const range = { tagName: 'INPUT', type: 'range', blurred: 0, blur() { this.blurred++; } };
  const text = { tagName: 'INPUT', type: 'text', blur() {} };
  check('isTextTarget: text / search / textarea yes; range / checkbox / button no',
    isTextTarget(text) && isTextTarget({ tagName: 'INPUT', type: 'search' }) && isTextTarget({ tagName: 'TEXTAREA' })
    && !isTextTarget(range) && !isTextTarget({ tagName: 'INPUT', type: 'checkbox' }) && !isTextTarget({ tagName: 'BUTTON' }));
  // (b) W held, slider clicked (focus moves to it), W released over the slider → throttle must drop
  ev('KeyW', true); ev('KeyW', false, range);
  for (let i = 0; i < 30; i++) inp.update(1 / 60);
  check('B3: W released while the volume slider has focus → throttle back to 0 (no stuck throttle)', !inp.down.has('KeyW') && inp.state.throttle === 0, `held=${inp.down.has('KeyW')} thr=${inp.state.throttle}`);
  // (a) slider focused (Tab), ride keys pressed → they ride, the slider lets go and doesn't move
  const eUp = ev('ArrowUp', true, range); const eD = ev('KeyD', true, range);
  for (let i = 0; i < 30; i++) inp.update(1 / 60);
  check('B3: ride keys on a focused slider ride the bike (preventDefault, slider blurred)', eUp.dp && eD.dp && range.blurred > 0 && inp.state.throttle > 0.9 && inp.state.steer > 0.5, `thr ${inp.state.throttle.toFixed(2)} steer ${inp.state.steer.toFixed(2)} blur ${range.blurred}`);
  ev('ArrowUp', false, range); ev('KeyD', false);
  const eTxt = ev('KeyW', true, text);
  check('typing W in a text field does not ride', !inp.down.has('KeyW') && !eTxt.dp);
  ev('KeyW', false, text);
  check('Tab is swallowed while riding (focus never wanders to the app bar)', ev('Tab', true).dp);
  ev('Tab', false);
  inp.takeEvents();
  // N1: QWERTZ — the key LABELLED Y sends code KeyZ (key 'y'); the one labelled Z sends KeyY (key 'z')
  ev('KeyZ', true, {}, { key: 'y' }); ev('KeyZ', false, {}, { key: 'y' });
  const qz = inp.takeEvents().map((e) => e.type);
  ev('KeyY', true, {}, { key: 'z' }); ev('KeyY', false, {}, { key: 'z' });
  const qy = inp.takeEvents().map((e) => e.type);
  ev('KeyY', true, {}, { key: 'y' }); ev('KeyY', false, {}, { key: 'y' });
  const us = inp.takeEvents().map((e) => e.type);
  check('N1: exhaust A/B follows the key labelled Y (QWERTZ KeyZ, QWERTY KeyY)', qz.includes('exhaustAB') && !qy.includes('exhaustAB') && us.includes('exhaustAB'), `qwertz-Y ${qz} · qwertz-Z ${qy} · qwerty-Y ${us}`);
  // N5: hold R under jank — the sim only advances 0.01 s per frame, the wall clock 0.9 s
  inp.takeEvents();
  ev('KeyR', true); inp.update(0.01);
  await new Promise((r) => setTimeout(r, 900));
  inp.update(0.01);
  const rs = inp.takeEvents().map((e) => e.type);
  ev('KeyR', false); inp.update(0.01);
  check('N5: hold-R restart fires on the wall clock under jank (0.02 s sim, 0.9 s wall)', rs.includes('restart'), rs.join(','));
  // B2: pad hold A — the event carries {hold, speed}; ride.js ignores it for a running engine above 3 km/h
  let padA = 0;
  const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ get pressed() { return i === 0 && padA > 0; }, get value() { return i === 0 && padA > 0 ? 1 : 0; } })) };
  const nav = globalThis.navigator;
  let restore = null;
  try {
    const d = Object.getOwnPropertyDescriptor(nav, 'getGamepads');
    Object.defineProperty(nav, 'getGamepads', { value: () => [pad], configurable: true, writable: true });
    restore = () => { if (d) Object.defineProperty(nav, 'getGamepads', d); else delete nav.getGamepads; };
  } catch (e) { /* no navigator */ }
  if (restore) {
    const pi = new RideInput(null);
    padA = 1;
    for (let i = 0; i < 50; i++) pi.update(1 / 60, { speed: 25 });
    const eng = pi.takeEvents().filter((e) => e.type === 'engine');
    padA = 0; pi.update(1 / 60, { speed: 25 });
    restore();
    check('B2: pad hold-A at 90 km/h emits engine {hold, speed} (ride.js keeps a running engine on)', eng.length === 1 && eng[0].hold === true && eng[0].speed > 20, JSON.stringify(eng));
    const src = (await import('node:fs')).readFileSync(new URL('../src/sim/ride.js', import.meta.url), 'utf8');
    check('B2: ride.js ignores a pad hold-A stop above 3 km/h', /ev\.hold && e\.running && Math\.abs\(p\.speed \|\| 0\) > 0\.8/.test(src));
  } else check('B2: pad hold-A (navigator unavailable here)', true, 'skipped');
  // N2: a soft sign hit near-square at 35 km/h → the bike brushes past it
  const { PropCollider } = await import('../src/sim/bike/collide.js');
  const pass1 = (kind, off) => {
    const col = new PropCollider().build({ props: () => [{ kind, x: 3, z: off, r: kind === 'sign' ? 0.2 : 0.3 }] });
    const pos = new THREE.Vector3(0, 0, 0), vel = new THREE.Vector3(9.7, 0, 0), body = { r: 0.35, front: 0.7, rear: 0.7, sideBias: 0.6 };
    const v0 = vel.length(); let vmin = v0;
    for (let i = 0; i < 120; i++) { pos.addScaledVector(vel, 1 / 120); col.resolveBody(pos, vel, Math.atan2(-vel.z, vel.x), body); vmin = Math.min(vmin, vel.length()); }
    return { kept: vel.length() / v0, vmin };
  };
  const sq = pass1('sign', 0.05), off = pass1('sign', 0.3), tree = pass1('tree', 0.05);
  check('N2: a soft sign hit square / off-centre at 35 km/h keeps ≥ 85 % of the speed (gives way)', sq.kept >= 0.85 && off.kept >= 0.85, `square ${(sq.kept * 100).toFixed(0)} % · off-centre ${(off.kept * 100).toFixed(0)} % · (tree square ${(tree.kept * 100).toFixed(0)} %)`);
  // r3 B1: a hay bale (soft BOX) square-on at 35 / 50 km/h is knocked aside: ≥ 65 % kept, never a wall
  const baleHit = (vk, angDeg) => {
    const a = angDeg * Math.PI / 180;
    const col = new PropCollider().build({ props: () => [{ kind: 'bale', shape: 'box', x: 3, z: 0, hx: 0.53, hz: 0.27, yaw: Math.PI / 2 }] });
    const pos = new THREE.Vector3(3 - 3 * Math.cos(a), 0, 3 * Math.sin(a)), vel = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(vk / 3.6), body = { r: 0.32, front: 0.7, rear: 0.7, sideBias: 0.6 };
    const v0 = vel.length(); let vmin = v0, broke = false;
    for (let i = 0; i < 120; i++) { pos.addScaledVector(vel, 1 / 120); const r = col.resolveBody(pos, vel, Math.atan2(-vel.z, vel.x), body); if (r.breakable) broke = true; vmin = Math.min(vmin, vel.length()); }
    return { kept: vmin / v0, broke: broke && vmin < v0 };
  };
  const b35 = baleHit(35, 0), b50 = baleHit(50, 0), b20 = baleHit(35, 20);
  check('r3 B1: a hay bale hit at 35 / 50 km/h square-on (and 20°) keeps ≥ 65 % of the speed and is knocked over', [b35, b50, b20].every((b) => b.kept >= 0.65 && b.broke), `35 sq ${(b35.kept * 100).toFixed(0)} % · 50 sq ${(b50.kept * 100).toFixed(0)} % · 35@20° ${(b20.kept * 100).toFixed(0)} %`);
  // r3 N5 / N6: R and Enter holds
  {
    const ri = new RideInput(null);
    ri.down = new Set(['KeyR']); ri._emit('respawn', 'kb');
    for (let i = 0; i < 30; i++) ri.update(1 / 60);
    const e1 = ri.takeEvents().filter((e) => e.type === 'respawn');
    ri.down = new Set(); ri.update(1 / 60);
    ri.down = new Set(['Enter']);
    for (let i = 0; i < 50; i++) ri.update(1 / 60);
    const e2 = ri.takeEvents().filter((e) => e.type === 'engine');
    ri.down = new Set(); ri.update(1 / 60);
    check('r3 N5/N6: R held 0.35 s emits respawn {hold}; Enter held 0.7 s emits engine {hold}', e1.some((e) => e.hold) && e2.length === 1 && e2[0].hold, `${JSON.stringify(e1)} · ${JSON.stringify(e2)}`);
    const src = (await import('node:fs')).readFileSync(new URL('../src/sim/ride.js', import.meta.url), 'utf8');
    check('r3 N5/N6: ride.js arms R at speed on the trail ("Hold R") and ignores an Enter tap on the move', /Hold R to respawn/.test(src) && /Hold Enter to switch the engine off/.test(src));
  }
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
      pilot.usePark = (mode === 'stunt' || mode === 'mx') && !!track.park;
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

    if (track.mx) {
      console.log('\n── integration: motocross laps in the jump park ──');
      game.settings.laps = 2;
      const { evs, crashes, t } = run('mx', 260);
      game.settings.laps = 1;
      const fin = evs.find((e) => e.type === 'finish'), laps = evs.filter((e) => e.type === 'lap');
      check('autopilot rides two motocross laps through every gate', !!fin && laps.length === 2 && evs.filter((e) => e.type === 'checkpoint').length === 2 * (track.mx.lapGates.length - 1), fin ? `laps ${laps.map((l) => fmtTime(l.time)).join(', ')} (gold ${fmtTime(fin.result.targets.gold)}), ${crashes} crashes, ${t.toFixed(0)} s` : `gate ${game.gateIdx}/${track.mx.lapGates.length}, ${crashes} crashes, ${game.respawns} respawns`);
      check('motocross keeps its own best lap and goals', !!storage.getItem('thg.ride.best.v1.mx.dr650se') && game.goals.done.has('mxlap') && evs.some((e) => e.type === 'goal' && e.id === 'mxlap'), [...game.goals.done].join(', '));
      check('a motocross respawn waits on the course before the next gate, off the jump faces', (() => {
        game.start('mx'); game.phase = 'running';
        const L = track.mx.length;
        for (let s = 30; s < L; s += 23) {
          game.gateIdx = track.mx.lapGates.findIndex((g) => g.finish || g.u * L > s);
          game.lastGate = game.gateIdx > 0 ? track.mx.lapGates[game.gateIdx - 1] : null;
          const p = game.respawnPose(track.mx.pointAt(s / L), 'crash', 0);
          const u = track.mx.uOf(p.position), off = track.mx.pointAt(u).setY(0).distanceTo(p.position.clone().setY(0));
          const ahead = w.heightAt(p.position.x + Math.cos(p.heading) * 2, p.position.z - Math.sin(p.heading) * 2) - w.heightAt(p.position.x, p.position.z);
          if (off > 1.5 || Math.abs(ahead) > 0.5 || du(u, s / L) * L > 70) return false;
        }
        return true;
      })());
    }

    console.log('\n── integration: Tomos APN 6 on the real world and physics ──');
    const apnId = 'tomos_apn6', apnSpecs = specsFor(apnId);
    const apnModel = (await import('../src/bikes/tomos_apn6.js')).default.build({ specs: apnSpecs });
    const apnEngine = new EngineSim(apnSpecs, { seed: 7 });
    const apnPhys = new BikePhysics({ geometry: apnModel.geometry, specs: apnSpecs, engine: apnEngine, ground: w });
    apnPhys.autoClutch = true;
    const apnGame = new Game({ track, bikeId: apnId, specs: apnSpecs, storage: memoryStorage(), onRespawn: (pose) => {
      const a = new THREE.Vector3().copy(pose.position); a.position = pose.position.clone(); a.heading = pose.heading; a.speed = 0;
      apnPhys.reset(a, pose.heading, { speed: 0 }); apnPhys.setGear(0);
    } });
    apnGame.settings.laps = 1;
    const apnPilot = new TrackPilot(track, apnPhys);
    const runApn = (mode, maxT) => {
      apnGame.start(mode);
      apnPilot.reset();
      apnPilot.usePark = mode === 'stunt' && !!track.park;
      const dt = 1 / 60, evs = [], gears = {};
      let crashes = 0, t = 0;
      for (; t < maxT && apnGame.phase !== 'finished'; t += dt) {
        if (apnGame.holding) { apnPhys.input.throttle = 0.2; apnPhys.input.frontBrake = 1; apnPhys.input.rearBrake = 1; if (!apnEngine.running && !apnEngine.starting) apnEngine.start(); }
        else apnPilot.update(dt, () => apnGame.requestRespawn(apnPhys.pos, apnPhys.yaw));
        apnPhys.step(dt);
        apnPhys.takeEvents?.(); gears[apnPhys.gear] = (gears[apnPhys.gear] || 0) + 1;
        const st = apnPhys.state || {};
        apnGame.update(dt, { pos: apnPhys.pos, vel: apnPhys.vel, yaw: apnPhys.yaw, speed: apnPhys.speed, lean: apnPhys.lean, pitch: apnPhys.pitch, groundPitch: apnPhys.groundPitch ?? 0,
          airborne: st.airborne ?? !apnPhys.grounded, onGround: st.onGround ?? { front: apnPhys.front.contact, rear: apnPhys.rear.contact }, wheelieAngle: apnPhys.wheelieAngle,
          crashed: apnPhys.crashed, drift: apnPhys.drift, throttle: apnPhys.input.throttle, gear: apnPhys.gear, engineRunning: apnEngine.running });
        for (const e of apnGame.takeEvents()) { evs.push(e); if (e.type === 'crash') crashes++; }
      }
      return { evs, crashes, t, gears };
    };
    {
      const { evs, crashes, t, gears } = runApn('trial', 550);
      const fin = evs.find((e) => e.type === 'finish');
      check('APN autopilot reaches 4th gear', (gears[4] || 0) > 0, `gear frames ${JSON.stringify(gears)}`);
      check('APN autopilot finishes a lap', !!fin, fin ? `lap ${fmtTime(fin.result.value)}, ${crashes} crashes, ${t.toFixed(0)} s` : `phase=${apnGame.phase} gate=${apnGame.gateIdx}`);
    }
    if (track.park) {
      const { evs, crashes, t, gears } = runApn('stunt', STUNT_SECONDS + 5);
      const tricks = evs.filter((e) => e.type === 'trick');
      const fin = evs.find((e) => e.type === 'finish');
      check('APN park autopilot scores airtime', !!fin && fin.result.value > 0 && tricks.some((e) => e.kind === 'air'), `${fin?.result.value ?? 0} pts, ${tricks.length} tricks, ${crashes} crashes, ${t.toFixed(0)} s, gear frames ${JSON.stringify(gears)}`);
    }
  } catch (e) { check('integration ride', false, e.stack || e.message); }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
