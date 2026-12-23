// Quick gate for what sits between the ride's parts: the message queue, the quickshift ignition cut, the rear tyre's
// slide effects and medals won before the goals existed. No DOM, no GPU.
//   node tools/ride-glue-test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { CatmullRomCurve3, Vector3 } from 'three';
import { MessageQueue } from '../src/sim/ride-messages.js';
import { GoalBook, medalKey } from '../src/sim/goals.js';
import { Game, memoryStorage, makeTrack } from '../src/sim/game.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics } from '../src/sim/physics.js';
import { Effects } from '../src/sim/effects.js';
import { RideMode } from '../src/sim/ride.js';
import { specsFor } from '../src/data/specs.js';
import { buildPlaceholder } from '../src/bikes/_placeholder.js';

const DT = 1 / 60;

test('messages come one at a time, goals are never lost', () => {
  const q = new MessageQueue(), seen = [];
  const run = (s, hold = false) => { for (let i = 0; i < s * 60; i++) if (q.update(DT, hold) && q.current) seen.push(`${q.current.text}${q.current.sub ? `/${q.current.sub}` : ''}`); };
  run(0.1);
  q.push({ text: 'AIR', sub: '+90', kind: '' }); q.push({ text: 'x2 COMBO', kind: 'combo' });
  q.push({ text: 'GOAL 1', kind: 'goal' }); q.push({ text: 'GOAL 2', kind: 'goal' });
  run(8);
  assert.deepEqual(seen, ['AIR/+90 · x2 COMBO', 'GOAL 1', 'GOAL 2']);
  assert.equal(q.current, null);
  seen.length = 0;
  q.push({ text: 'CHECKPOINT', kind: 'info' }); q.push({ text: 'GOAL 3', kind: 'goal' });
  run(4, true);
  assert.deepEqual(seen, [], 'the countdown has the slot to itself');
  run(3);
  assert.deepEqual(seen, ['GOAL 3'], 'old news is dropped, a goal is not');
  seen.length = 0;
  q.push({ text: 'Gear 2', kind: 'toast', life: 1 }); run(0.1); q.push({ text: 'Gear 3', kind: 'toast', life: 1 }); run(2);
  assert.deepEqual(seen, ['Gear 2', 'Gear 3']);
  for (let i = 0; i < 20; i++) q.push({ text: `n${i}`, kind: 'info' });
  assert.ok(q.items.length <= 5);
});

function quickshift() {
  const specs = specsFor('f900xr'), engine = new EngineSim(specs, { seed: 3 });
  const p = new BikePhysics({ geometry: buildPlaceholder({ id: 'f900xr', specs }).geometry, specs, engine, ground: { height: () => 0, surface: () => 'asphalt' }, assist: 'arcade' });
  engine.start(); for (let i = 0; i < 400 && !engine.running; i++) p.step(DT);
  p.respawn({ x: 0, y: 0, z: 0, heading: 0 }, { speed: 22, gear: 2 });
  p.input.throttle = 1; for (let i = 0; i < 20; i++) p.step(DT);
  p.shiftUp(); p.step(1 / 120);
  assert.equal(engine._assistCut, true, 'the shift is inside its ignition cut'); // shiftCut is one step's request, _assistCut what that step did
  assert.equal(engine.limiterDuty, 1);
  return { p, engine };
}

test('the ignition cut of a shift ends with a crash, a reset, a pause and leaving the ride', () => {
  { const { p, engine } = quickshift(); p._crash('test'); assert.equal(engine.shiftCut, false); p.step(DT); assert.ok(engine.running && !engine._assistCut && engine.limiterDuty < 1, 'crash'); }
  { const { p, engine } = quickshift(); p.reset({ position: { x: 0, y: 0, z: 0 }, heading: 0 }); assert.equal(engine.shiftCut, false, 'reset'); p.step(1 / 240); assert.equal(engine._assistCut, false, 'reset, next step'); }
  { // pause: the real frame update up to the frozen engine step, then stop (the rest needs a renderer)
    const { p, engine } = quickshift(), done = new Error('far enough');
    const ride = { active: true, shot: true, phys: p, engine, viewer: {}, paused: true, model: { geometry: {} }, ui: { handleEvent() {} },
      input: { update() {}, takeEvents: () => [] }, _handleEngineEvents() { throw done; } };
    assert.throws(() => RideMode.prototype.update.call(ride, DT), (e) => e === done);
    assert.equal(engine.shiftCut, false, 'pause');
    p.step(1 / 240); assert.equal(engine._assistCut, p._shiftT > 0, 'an unfinished shift goes on after the pause');
  }
  { const { engine } = quickshift(), done = new Error('far enough');
    const ride = { active: true, engine, viewer: { get scene() { return {}; } }, _saved: {}, game: { mode: 'free' }, get _shadowBatch() { throw done; } };
    assert.throws(() => RideMode.prototype.exit.call(ride), (e) => e === done);
    assert.equal(engine.shiftCut, false, 'exit'); }
});

test('old medals count for All-rounder without a popup', () => {
  const st = memoryStorage(), id = 'dr650se', specs = specsFor(id);
  for (const m of ['trial', 'mx', 'stunt']) st.setItem(medalKey(m, id), '"bronze"');
  let b = new GoalBook({ bikeId: id, specs, storage: st });
  assert.equal(b.events.size, 3); assert.ok(!b.done.has('medals'));
  assert.deepEqual(b.finish({ mode: 'climb', medal: 'silver' }).map((g) => g.id), ['medals'], 'the fourth medal is news');
  st.removeItem(`thg.ride.goals.v1.${id}`); st.setItem(medalKey('climb', id), '"gold"');
  const game = new Game({ track: makeTrack(new CatmullRomCurve3([0, 1, 2, 3, 4, 5].map((a) => new Vector3(Math.cos(a) * 80, 0, Math.sin(a) * 80)), true)), bikeId: id, specs, storage: st });
  assert.ok(game.goals.done.has('medals'), 'all four were there already');
  assert.equal(game.takeEvents().filter((e) => e.type === 'goal').length, 0, 'no popup');
  assert.ok(new GoalBook({ bikeId: id, specs, storage: st }).done.has('medals'), 'saved');
  const bad = memoryStorage(); bad.setItem(medalKey('mx', id), '{oops'); bad.setItem(medalKey('trial', id), '"tin"');
  assert.equal(new GoalBook({ bikeId: id, specs, storage: bad }).events.size, 0, 'damaged entries are ignored');
});

// the same wheel, driven by hand: 1 s on dirt at `speed` with the given slip
function slide({ kappa = 0, drift = 0, speed = 9 }) {
  const specs = specsFor('dr650se'), model = buildPlaceholder({ id: 'dr650se', specs });
  const fx = new Effects({ world: null, model }), v = (x, z = 0) => ({ x, y: 0, z });
  const wheel = (x) => ({ contact: true, contactPoint: v(x), surface: 'dirt', kappa: 0, r: 0.33, omega: speed / 0.33, normal: null });
  const p = { speed, yaw: 0, visualYaw: drift, drift, pos: v(0), vel: v(speed), rear: wheel(-0.7), front: wheel(0.7), input: {} };
  p.rear.kappa = kappa; p.rear.omega = speed * (1 + kappa) / 0.33; p.rear.locked = kappa <= -1;
  let clods = 0, puffs = 0, smear = 0;
  const c = fx._clod, d = fx._puff, a = fx.tracks.add;
  fx._clod = function (...q) { clods++; return c.apply(this, q); }; fx._puff = function (...q) { puffs++; return d.apply(this, q); };
  fx.tracks.add = function (w, ...q) { if (!w) smear = Math.max(smear, q[5]); return a.call(this, w, ...q); };
  for (let i = 0; i < 60; i++) { for (const w of [p.rear, p.front]) w.contactPoint.x += speed * DT; p.pos.x += speed * DT; fx.update(DT, { phys: p, rpm: 2000, throttle: 0 }); }
  return { clods, puffs, smear };
}

test('a locked rear wheel and a power slide share one effect, scaled by slip speed', () => {
  const roll = slide({}), lock = slide({ kappa: -1 }), slow = slide({ kappa: -1, speed: 2 }), spin = slide({ kappa: 1 }), side = slide({ drift: 0.5 });
  console.log(JSON.stringify({ roll, lock, slow, spin, side }));
  assert.equal(roll.smear, 0, 'a rolling tyre only prints its tread');
  for (const [name, s] of Object.entries({ lock, spin, side })) {
    assert.ok(s.smear > 0.9, `${name} leaves a skid mark`);
    assert.ok(s.puffs > roll.puffs * 2 && s.clods > roll.clods + 10, `${name} raises dust and dirt`);
  }
  assert.ok(slow.puffs < lock.puffs * 0.6 && slow.clods < lock.clods * 0.6, 'less slip, less dust');
  assert.ok(spin.clods > lock.clods, 'a spinning wheel throws more than a sliding one ploughs');
});
