// Quick gate for the riding depth: slides, berms, whips, preload, instant retry, the anti-weave trim, the phone
// steering bar, the moped leg push, the motocross course and the goals. Flat or simple test ground, no DOM, no GPU.
//   node tools/ride-feel-test.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, ASSISTS } from '../src/sim/physics.js';
import { Respawner } from '../src/sim/respawn.js';
import { steerFromBar } from '../src/sim/touch.js';
import { TrickDetector, Game, resolveTrack, memoryStorage, medalTargets, MODE_ORDER, ghostKey, bestKey } from '../src/sim/game.js';
import { goalsFor, GoalBook } from '../src/sim/goals.js';
import { MxCourse } from '../src/sim/mx-course.js';
import { TrailAssist } from '../src/sim/trail-assist.js';
import { assistShift } from '../src/sim/autoshift.js';
import { World } from '../src/sim/world.js';
import { specsFor } from '../src/data/specs.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';

const DT = 1 / 60, D = 180 / Math.PI;
const ground = (h = () => 0) => ({ height: h, surface: () => 'dirt', obstacles: [] });
function bike(id, g, assist = 'arcade') {
  const specs = specsFor(id), engine = new EngineSim(specs, { seed: 7 });
  const p = new BikePhysics({ geometry: buildPlaceholder({ id, specs }).geometry, specs, engine, ground: g, assist });
  p.autoClutch = true; engine.start();
  for (let i = 0; i < 400 && !engine.running; i++) p.step(DT);
  return p;
}
function roll(p, kmh, gear, heading = 0) {
  const v = kmh / 3.6;
  p.reset(new THREE.Vector3(0, 0, 0), heading, { speed: v }); p.setGear(gear);
  p.engine.omega = v / p.rear.r * p.ratioFor(gear); p.engine.rpm = p.engine.omega * 30 / Math.PI;
  for (let i = 0; i < 25; i++) { p.input.throttle = 0.25; p.step(DT); }
  p.takeEvents();
}
/** input(t, p) returns the inputs for this frame; see(p, t) looks after it. */
function ride(p, T, input, see) {
  for (let i = 0; i < T * 60; i++) {
    Object.assign(p.input, { throttle: 0, frontBrake: 0, rearBrake: 0, lean: 0, pitch: 0, clutch: 0 }, input(i * DT, p));
    p.step(DT); see?.(p, i * DT);
  }
}
let n = 0;
const ok = (name, value, info = '') => { assert.ok(value, `${name} ${info}`); n++; console.log(`  ok   ${name}  ${info}`); };

// a steep jump face is a kick, not a catapult: before the skid plate was damped a 1.5 m face threw the XR650R 9-11 m up
{
  const s = (u) => u * u * (3 - 2 * u), H = 1.5, L = 3.2;
  const face = (x) => { const d = x - 14; return d < 0 ? 0 : d < L ? H * s(d / L) : d < L + 1.5 ? H : d < L + 11.5 ? H * (1 - s((d - L - 1.5) / 10)) : 0; };
  for (const [id, limit] of [['tomos_apn6', 3], ['xr650r', 6]]) {
    const p = bike(id, ground(face)); let top = 0;
    p.reset(new THREE.Vector3(0, 0, 0), 0, { speed: 15 / 3.6 }); p.setGear(2);
    ride(p, 5, () => ({ throttle: 0.5 }), (q) => { top = Math.max(top, q.pos.y - 0.75); });
    ok(`${id}: a steep 1.5 m face does not catapult the bike`, top < limit, `${top.toFixed(1)} m up`);
  }
}
// slides: the rear brake with steering turns the bike in, the gas drives it out, and it comes straight again
{
  const p = bike('xr650r', ground());
  roll(p, 55, 2);
  let max = 0, end = 0;
  ride(p, 2.2, (t) => (t < 1 ? { rearBrake: 1, lean: 1 } : { throttle: 0.4 }), (q) => { max = Math.max(max, Math.abs(q.drift)); end = Math.abs(q.drift); });
  ok('rear brake and steer slide', max * D > 20 && max * D < 45 && !p.crashed, `${(max * D).toFixed(0)}°`);
  ok('the slide ends straight', end * D < 5, `${(end * D).toFixed(1)}°`);
  roll(p, 55, 2); max = 0;
  ride(p, 1.2, () => ({ throttle: 1, lean: 1 }), (q) => { max = Math.max(max, Math.abs(q.drift)); });
  ok('full gas and steer step the rear out', max * D > 10 && !p.crashed, `${(max * D).toFixed(0)}°`);
  roll(p, 55, 2); max = 0;
  ride(p, 1.2, () => ({ throttle: 0.3, lean: 0.5 }), (q) => { max = Math.max(max, Math.abs(q.drift)); });
  ok('a gentle corner does not slide', max * D < 6, `${(max * D).toFixed(1)}°`);
}
// a berm on the outside carries more corner than flat ground
{
  const turn = (h) => { const p = bike('xr650r', ground(h)); roll(p, 50, 3, Math.PI / 2); let a = 0; ride(p, 1.6, () => ({ throttle: 0.35, lean: 1 }), (q, t) => { if (t > 0.5) a = Math.max(a, Math.abs(q.yawRate * q.speed)); }); return a; };
  // heading +90° = towards −z, steering right: the bend's centre is at +x, the bank rises away from it
  const flat = turn(() => 0), bank = turn((x, z) => Math.tan(20 / D) * Math.max(0, Math.hypot(x - 20, z + 9) - 8));
  ok('a 20° bank helps the corner', bank > flat * 1.06, `${flat.toFixed(1)} → ${bank.toFixed(1)} m/s²`);
}
// in the air: whip and back, and the preload
{
  const table = (x) => { const d = x - 20; return d < 0 || d > 32 ? 0 : d < 9 ? 1.6 * (d / 9) ** 2 * (1.35 - 0.35 * d / 9) : d < 19 ? 1.6 : 1.6 * (1 - ((d - 19) / 13) ** 2 * (3 - 2 * (d - 19) / 13)); };
  const jump = (inp) => {
    const p = bike('sm610', ground(table)); roll(p, 62, 3);
    let whip = 0, air = 0, land = null, wasAir = false;
    ride(p, 3, (t, q) => ({ throttle: 0.5, ...inp(t, q, air) }), (q) => {
      if (!q.grounded) { air += DT; whip = Math.max(whip, Math.abs(q.whip)); if (air > 0.3) wasAir = true; } else if (wasAir && land == null) land = Math.abs(q.whip);
    });
    return { whip: whip * D, air, land: land * D, crashed: p.crashed, x: p.pos.x, z: p.pos.z, yaw: p.yaw };
  };
  const plain = jump(() => ({}));
  const whip = jump((t, q, air) => (!q.grounded && air < 0.4 ? { lean: 1 } : {}));
  ok('steering in the air whips the bike', whip.whip > 18 && !whip.crashed, `${whip.whip.toFixed(0)}°`);
  ok('it comes back before the landing', whip.land < 8, `${whip.land.toFixed(1)}° at touchdown`);
  ok('a straight jump has no whip', plain.whip < 1 && !plain.crashed);
  const pre = jump((t, q) => (q.pos.x > 21 && q.pos.x < 27 ? { pitch: -1 } : q.pos.x >= 27 && q.pos.x < 32 ? { pitch: 1 } : {}));
  ok('crouch then pull jumps longer', pre.air > plain.air + 0.1 && !pre.crashed, `${plain.air.toFixed(2)} → ${pre.air.toFixed(2)} s`);
  const again = jump((t, q, air) => (!q.grounded && air < 0.4 ? { lean: 1 } : {}));
  ok('same input, same ride', again.x === whip.x && again.z === whip.z && again.yaw === whip.yaw);
}
// a crash is over as soon as the rider asks for gas again
{
  const p = bike('xr650r', ground());
  const time = (gas) => {
    roll(p, 40, 2); p._crash('test'); assert.ok(p.crashed);
    const r = new Respawner({ phys: p, world: null, track: null, poseProvider: () => ({ position: new THREE.Vector3(), heading: 0 }) });
    r.enabled = true; r.onTrail = () => true;
    for (let i = 0; i < 240; i++) { p.step(DT); if (r.update(DT, p.state, { throttle: gas(i * DT), steer: 0 })) return i * DT; }
    return 99;
  };
  const press = time((t) => (t > 0.3 ? 1 : 0)), idle = time(() => 0);
  ok('gas retries at once', press < 0.6 && idle > 1 && idle < 1.6, `${press.toFixed(2)} s with gas, ${idle.toFixed(2)} s without`);
}
// the trail guide must not take a turn away from the rider. Flat ground, the real trail's straights, keys
{
  const track = new World({ seed: 7, quality: 'low' }).getTrack(), t = track.trail, at = [];
  for (let s = 60; s < t.length - 60 && at.length < 4; s += 15) {
    let k = 0; for (let d = -10; d < 50; d += 5) k = Math.max(k, Math.abs(t.sample(s + d, {}).kappa || 0));
    if (k < 0.012) { at.push(s); s += 80; }
  }
  const steer = (id, s0, { off = 0, aim = 0, trim = ASSISTS.arcade.taTrim, device = 'kb', hold = () => true }) => {
    const keep = ASSISTS.arcade.taTrim; ASSISTS.arcade.taTrim = trim;
    const p = bike(id, ground()), q = t.sample(s0, {}), guide = new TrailAssist(track), v = 45 / 3.6;
    p.reset(new THREE.Vector3(q.x + Math.sin(q.heading) * off, 0, q.z + Math.cos(q.heading) * off), q.heading + aim, { speed: v }); p.setGear(3);
    let u = 0, peak = 0; const y0 = p.yaw, H = [];
    for (let i = 0; i < 120; i++) {
      const g = guide.update(DT, p, device); u += Math.max(-0.2, Math.min(0.15, (hold(g, i) ? 1 : 0) - u)); // right key
      Object.assign(p.input, { throttle: 0.3, lean: u, curvature: null }); p.step(DT);
      if (i === 60) H.push((y0 - p.yaw) * D);
      peak = Math.max(peak, (q.heading - p.yaw) * D);
    }
    ASSISTS.arcade.taTrim = keep;
    return { turn: H[0], peak };
  };
  const mean = (f) => at.reduce((a, s) => a + f(s), 0) / at.length;
  for (const id of ['tomos_apn6', 'xr650r']) for (const off of [0, -1.2, -2]) { // -: left of the line, so the right key crosses it
    const free = mean((s) => steer(id, s, { off, trim: 0 }).turn), held = mean((s) => steer(id, s, { off }).turn);
    ok(`${id}: a held key turns off the trail in full, ${-off} m left of the line`, held > 0.9 * free, `${held.toFixed(0)}° of ${free.toFixed(0)}° in 1 s`);
  }
  // following a turn (25° to go) and letting go 0.25 s after the bike points along the line: less overshoot
  const late = () => { let T = 0; return (g) => { if (g && g.err > 0) T += DT; return T < 0.25; }; };
  const raw = mean((s) => steer('xr650r', s, { aim: 25 / D, trim: 0, hold: late() }).peak), eased = mean((s) => steer('xr650r', s, { aim: 25 / D, hold: late() }).peak);
  ok('a key let go late overshoots less', eased < raw - 2, `${raw.toFixed(1)} → ${eased.toFixed(1)}°`);
  ok('the phone bar and a stick are never eased', ['touch', 'pad'].every((device) => Math.abs(steer('xr650r', at[0], { aim: 25 / D, device }).turn - steer('xr650r', at[0], { aim: 25 / D, device, trim: 0 }).turn) < 1e-9));
}
// the assisted gearbox leaves the rider's own upshifts alone on the flat, and still helps on a climb that is winning
{
  const forced = (id, rpm, slope) => {
    const p = bike(id, ground((x) => Math.max(0, x - 60) * slope)); roll(p, 2, 1);
    let st = {}, downs = 0, t0 = 0;
    for (let i = 0; i < 60 * 20; i++) {
      p.input.throttle = 1; p.step(DT);
      if (assistShift(st, p, p.engine, DT) === 'down') downs++;
      else if (p.engine.rpm > rpm && p._shiftT <= 0 && p.gear < 3 && !downs && i * DT - t0 > 0.6) { st = { hold: 3 }; p.shiftUp(); t0 = i * DT; }
    }
    return downs;
  };
  ok('short-shifting on the flat is respected', forced('tomos_apn6', 3500, 0) === 0 && forced('sx125', 7000, 0) === 0);
  ok('a climb that is winning gets a lower gear', forced('tomos_apn6', 4500, 0.25) > 0);
}
// a fallen bike rolls over the ground, not through it (rendered pose: bars, seat, tail, tyres)
{
  const o = new THREE.Object3D(), v = new THREE.Vector3();
  for (const [name, h] of [['flat', () => 0], ['side slope', (x, z) => z * 0.3], ['bumps', (x, z) => 0.25 * Math.sin(x * 0.9) * Math.cos(z * 0.7)]]) {
    let deep = 0, rest = 0;
    for (const id of ['tomos_apn6', 'xr650r']) for (const reason of ['Hit a tree', 'Lowsided']) for (const side of [1, -1]) {
      const p = bike(id, ground(h)); p.reset(new THREE.Vector3(), 0.3, { speed: 13 }); for (let i = 0; i < 15; i++) p.step(DT);
      p.lean = 0.3 * side; p._crash(reason);
      const g = p.geo, pts = [[g.grip.x, g.grip.y, g.grip.z], [g.grip.x, g.grip.y, -g.grip.z], [g.seat.x, g.seat.y, 0], [g.tailLight.x, g.tailLight.y, 0]];
      for (const w of p.wheels) for (let a = 0; a < 6.28; a += 0.5) pts.push([w.x + w.r * Math.cos(a), w.r * (1 + Math.sin(a)), 0]);
      let d = 0;
      for (let i = 0; i < 240; i++) { p.step(DT); p.applyToRoot(o); d = -9; for (const q of pts) { v.set(...q).applyMatrix4(o.matrixWorld); d = Math.max(d, h(v.x, v.z) - v.y); } deep = Math.max(deep, d); }
      rest = Math.max(rest, Math.abs(d));
    }
    ok(`a crashed bike stays on top of the ground: ${name}`, deep < 0.3 && rest < 0.2, `deepest ${deep.toFixed(2)} m, at rest ${rest.toFixed(2)} m`);
  }
}
// phone: thumb position is steering angle; a third at the inner edge, full before the end of the bar
{
  const xs = [0, 0.1, 0.25, 0.5, 0.55, 0.75, 0.95, 1].map((f) => steerFromBar(100 + f * 200, 100, 200));
  ok('the steering bar is proportional', xs[0] === -1 && xs[7] === 1 && Math.abs(xs[3]) < 1e-9 && xs[4] > 0.29 && xs[4] < 0.4 && xs[2] < -0.5 && xs[2] > -0.85 && xs.every((v, i) => !i || v >= xs[i - 1]), xs.map((v) => v.toFixed(2)).join(' '));
}
// a moped does not get stuck on the steepest climb of the valley
{
  const slope = Math.tan(20 / D);
  for (const id of ['tomos_apn6', 'tomos_a35']) {
    const p = bike(id, ground((x) => Math.max(0, x - 12) * slope)); roll(p, 25, 1);
    let min = 99; ride(p, 9, () => ({ throttle: 1 }), (q, t) => { if (t > 4) min = Math.min(min, q.forwardSpeed); });
    ok(`${id} climbs 20°`, min > 0.5, `slowest ${(min * 3.6).toFixed(1)} km/h`);
  }
  const p = bike('tomos_apn6', ground()); roll(p, 5, 1); let legs = 0;
  ride(p, 2, () => ({ throttle: 1 }), (q) => { legs = Math.max(legs, q.legs); });
  ok('no leg push on the flat', legs === 0);
}
// motocross course: a closed lap inside the park, walls nowhere on the line, markers cheap
{
  const world = new World({ seed: 7, quality: 'low' }), track = resolveTrack(world), mx = track.mx, src = mx.src;
  ok('the motocross lap closes inside the park', MODE_ORDER.includes('mx') && mx.length > 700 && mx.length < 1100 && mx.lapGates.length === 8 && mx.lapGates.at(-1).finish, `${mx.length.toFixed(0)} m`);
  let steep = 0, out = 0, bank = 0;
  const P = src.path, q = {};
  for (let s = 0; s < P.length; s += 0.5) {
    P.sample(s, q);
    const at = (d, a = 0) => world.heightAt(q.x + Math.sin(q.heading) * d + Math.cos(q.heading) * a, q.z + Math.cos(q.heading) * d - Math.sin(q.heading) * a);
    if (!track.inPark(q)) out++;
    for (const d of [-3, 0, 3]) steep = Math.max(steep, Math.abs(at(d, 0.5) - at(d)) / 0.5);
    const k = P.at(P.kappa, s); if (Math.abs(k) > 1 / 26) bank = Math.max(bank, Math.sign(k) * (at(Math.sign(k) * 5) - at(Math.sign(k) * 2)) * Math.sign(k) / 3);
  }
  ok('no face on the line is steeper than 38°', steep < Math.tan(38 / D) && out === 0, `${(Math.atan(steep) * D).toFixed(0)}°`);
  ok('corners have a berm', bank > 0.3, `${(Math.atan(bank) * D).toFixed(0)}°`);
  const c = new MxCourse(src, (x, z) => world.heightAt(x, z), { low: true });
  let tris = 0, draws = 0; c.group.traverse((o) => { if (o.isMesh) { draws++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
  ok('course markers cost 2 draws', draws === 2 && tris < 6000, `${tris} triangles`);
  c.show(true); c.update(DT, { phase: 'countdown' }); const up = c.gate.rotation.z;
  for (let i = 0; i < 12; i++) c.update(DT, { phase: 'running' });
  ok('the gate drops on GO', up === 0 && c.gate.rotation.z < -1.4); c.dispose();
  // a respawn just past a gate stays there instead of jumping ahead to the next one
  const g = new Game({ track, bikeId: 'xr650r', specs: specsFor('xr650r'), storage: memoryStorage() });
  for (const mode of ['mx', 'trial']) {
    g.start(mode); g.phase = 'running'; g.gateIdx = 1; g.lastGate = g.gates[0];
    const T = g.track, u = g.gates[0].u + 2 / T.length, pose = g.respawnPose(T.pointAt(u), 'crash', T.headingAt(u));
    ok(`${mode}: crashing just past a gate is no shortcut`, pose.position.distanceTo(T.pointAt(u)) < 30, `${pose.position.distanceTo(T.pointAt(u)).toFixed(0)} m back`);
  }
  { // a crash on the motocross course rolls away like one on the valley trail
    const p = bike('tomos_apn6', world), rs = new Respawner({ phys: p, world, track, poseProvider: null }); rs.course = src; rs._incidentV = 11;
    const v = [40, 200, 400, 600, 800].map((s) => rs.rolling({ position: P.sample(s, {}), heading: 0 }, 'crash').speed), far = P.sample(200, {});
    ok('motocross crashes roll away again', v.every((x) => x > 4) && rs.rolling({ position: { x: far.x + 400, z: far.z }, heading: 0 }, 'crash').speed === 0, `${(v[0] * 3.6).toFixed(0)} km/h`);
  }
  ok('each course keeps its own records', bestKey('mx', 'a') !== bestKey('trial', 'a') && ghostKey('a', 'mx') !== ghostKey('a') && ghostKey('a') === 'thg.ride.ghost.v1.a');
  const gold = (id, mode) => medalTargets(mode, { specs: specsFor(id), track: track.course(mode) }).gold;
  ok('medal times follow the bike', gold('tomos_apn6', 'trial') > 1.5 * gold('xr650r', 'trial') && gold('tomos_apn6', 'climb') > 3 * gold('xr650r', 'climb'), `trial ${gold('tomos_apn6', 'trial').toFixed(0)} / ${gold('xr650r', 'trial').toFixed(0)} s`);
}
// tricks and goals
{
  const t = new TrickDetector(), out = [];
  const s = (air, whip) => ({ airborne: air, onGround: { front: !air, rear: !air }, speed: 14, whip, lean: 0, pitch: 0, pos: { x: 0, z: 0 }, jumpDist: 15 });
  for (let i = 0; i < 50; i++) out.push(...t.update(DT, s(true, i < 25 ? 0.5 : 0)));
  for (let i = 0; i < 60; i++) out.push(...t.update(DT, s(false, 0)));
  const air = out.find((x) => x.kind === 'air');
  ok('a landed whip scores', air?.whip === 0.5 && /WHIP 29°/.test(air.label), air?.label);
  const st = memoryStorage(), book = new GoalBook({ bikeId: 'b', specs: specsFor('xr650r'), storage: st });
  ok('goals are reached once', book.trick(air, 1).some((g) => g.id === 'whip') && book.trick(air, 1).length === 0);
  ok('goals are remembered', new GoalBook({ bikeId: 'b', specs: specsFor('xr650r'), storage: st }).done.has('whip'));
  const tomos = goalsFor(specsFor('tomos_apn6')).map((g) => g.id), xr = goalsFor(specsFor('xr650r')).map((g) => g.id);
  ok('the Tomos has goals of its own', tomos.includes('momentum') && !xr.includes('momentum') && new Set(tomos).size === tomos.length && tomos.length >= 10, `${tomos.length} goals`);
  ok('blocked storage is harmless', new GoalBook({ storage: { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } } }).trick(air, 1).length > 0);
}
console.log(`\nride-feel-test: ${n} passed`);
