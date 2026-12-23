// The outdoor sound stage (src/audio/space.js): the Doppler glide is smooth at any frame rate, the ground reflection
// follows the geometry, and the acoustic zone comes from the world or from its trees and hills.
import assert from 'node:assert/strict';
import { Glide, groundDelay, zoneAt, ZONES, GROUND } from '../src/audio/space.js';
import { SoundHub } from '../src/ui/sound-hub.js';
import { PhysicalEngineSound } from '../src/audio/physical/index.js';

/** An AudioParam that evaluates its own automation exactly like the browser (value / linear ramp / cancel). */
class Param {
  constructor(v = 0) { this.value = v; this.ev = [{ t: 0, v, set: true }]; }
  cancelScheduledValues(t) { this.ev = this.ev.filter((e) => e.t < t || e.t === 0); }
  setValueAtTime(v, t) { this.ev.push({ t, v, set: true }); this.ev.sort((a, b) => a.t - b.t); }
  linearRampToValueAtTime(v, t) { this.ev.push({ t, v, set: false }); this.ev.sort((a, b) => a.t - b.t); }
  at(t) {
    let k = 0; while (k + 1 < this.ev.length && this.ev[k + 1].t <= t) k++;
    const a = this.ev[k], b = this.ev[k + 1];
    return b && !b.set ? a.v + (b.v - a.v) * (t - a.t) / (b.t - a.t) : a.v;
  }
}
/** speed (m/s) heard from the delay's slope while a bike passes at 25 m/s, 6 m away */
function flyBy(fps, jitter) {
  const p = new Param(), g = new Glide(p), dist = (t) => Math.hypot(25 * (t - 2), 6), out = [];
  g.jump(dist(0) / 343, 0);
  let seed = 1, next = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4 * 48000; i += 128) {
    const t = i / 48000;
    if (t >= next) { next += 1 / fps; const late = jitter * rnd() / fps; g.to(dist(t) / 343, t); next += late - jitter * 0.5 / fps; }
    if (t > 0.3) out.push([t, (p.at(t + 128 / 48000) - p.at(t)) * 48000 / 128 * 343]);
  }
  // error against the true closing speed, allowing the glide's one frame of lag
  let worst = 0;
  for (const [t, v] of out) { const s = t - 1 / fps, d = 25 * 25 * (s - 2) / dist(s); worst = Math.max(worst, Math.abs(v - d)); }
  return worst;
}
for (const [fps, jitter, limit] of [[60, 0, 1.6], [60, 0.5, 3.5], [30, 0, 3], [120, 0.3, 2.5]]) {
  const w = flyBy(fps, jitter);
  assert.ok(w < limit, `Doppler ripple at ${fps} fps (jitter ${jitter}): ${w.toFixed(2)} m/s, limit ${limit}`);
}
{ // a small camera move without a cut may not sweep the pitch faster than 60 m/s
  const p = new Param(), g = new Glide(p); g.jump(0.019, 0); g.to(0, 1);
  for (let t = 1; t < 1.3; t += 0.001) assert.ok(Math.abs(p.at(t + 0.001) - p.at(t)) <= 0.000176);
  assert.ok(p.at(1.2) === 0);
}
assert.ok(Math.abs(groundDelay(3, 1.6) - 0.00164) < 1e-4, 'chase camera: 1.6 ms behind the direct sound');
assert.ok(groundDelay(40) < groundDelay(10) && groundDelay(10) < groundDelay(3), 'the reflection closes up with distance');
assert.ok(GROUND.asphalt[0] > GROUND.dirt[0] && GROUND.dirt[0] > GROUND.grass[0], 'hard ground answers louder');
for (const [n, z] of Object.entries(ZONES)) assert.ok(z.ring < 0.8 && z.echo < 0.5, `${n}: the echo ring must die away`);
assert.equal(zoneAt({ acoustics: () => 'forest' }, 0, 0).zone, 'forest');
assert.deepEqual({ ...zoneAt({ acoustics: { at: () => ({ zone: 'tunnel', wet: 0.4 }) } }, 0, 0) }, { zone: 'tunnel', wet: 0.4 });
assert.equal(zoneAt(null, 0, 0).zone, 'open');
const flat = { height: () => 0, acousticZone: () => ({ zone: 'open', wet: 0 }) };
assert.equal(zoneAt(flat, 0, 0).zone, 'open');
assert.equal(zoneAt({ ...flat, height: (x, z) => 0.2 * Math.hypot(x, z) }, 0, 0).zone, 'valley');
assert.equal(zoneAt({ ...flat, queryProps: (x, z, r, o) => { for (let i = 0; i < 30; i++) o.push({ kind: 'tree' }); return o; } }, 0, 0).zone, 'forest');
{ // a camera cut dips the bus without a step, also when the device has already rendered a buffer past currentTime
  const param = (v) => Object.assign(new Param(v), { setTargetAtTime(x, t) { this.cancelScheduledValues(t); this.setValueAtTime(x, t); } });
  const ctx = { currentTime: 1, baseLatency: 0.0213 }, h = Object.create(SoundHub.prototype);
  Object.assign(h, { inner: { context: ctx }, kind: 'physical', listener: 'side', muted: false, stats: {}, _cutUntil: 0, _delayT: 0,
    _bus: { gain: param(1) }, _delay: { delayTime: param(0) }, _air: { frequency: param(20000) } });
  h._glide = new Glide(h._delay.delayTime);
  h.setSpatial({ distance: 40 });
  const g = h._bus.gain, d = h._delay.delayTime;
  assert.ok(g.at(1 + 1024 / 48000) > 0.98, 'the first buffer after the cut still starts at full level');
  for (let t = 1; t < 1.1; t += 1 / 48000) {
    assert.ok(Math.abs(g.at(t + 1 / 48000) - g.at(t)) < 0.0012, `gain step at ${t.toFixed(4)}`);
    if (d.at(t + 1 / 48000) !== d.at(t)) assert.ok(g.at(t) < 0.06, 'the delay jumps only while the bus is silent');
  }
}
{ // the player can turn the phone-speaker mix off, from the first visit on, and the choice survives a reload
  const mem = new Map(), g = globalThis; g.matchMedia = () => ({ matches: true }); // a touch device
  Object.defineProperty(g, 'localStorage', { configurable: true, value: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) } });
  const calls = [], hub = new SoundHub({}); assert.equal(hub.speaker, 'phone');
  hub.setSpeaker('full'); hub.inner = { setSpeaker: (n) => calls.push(n) }; hub.setSpeaker('constructor'); hub.setSpeaker('phone'); hub.setSpeaker('full');
  assert.deepEqual(calls, ['phone', 'full']); assert.equal(new SoundHub({}).speaker, 'full');
  assert.equal(new PhysicalEngineSound().speaker, 'full'); assert.equal(new PhysicalEngineSound({ speaker: 'phone' }).speaker, 'phone');
  delete g.matchMedia; delete g.localStorage;
}
console.log('Outdoor sound: smooth Doppler at 30–120 fps, ground reflection by geometry, zones from the world.');
