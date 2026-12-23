// The take-apart slider: which parts travel, fade and stay at each stop.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LAYERS, StripDown } from '../src/ui/strip-down.js';

const parts = {
  seat: { id: 'seat', group: 'bodywork' }, tank: { id: 'fuel_tank', group: 'fuel' }, frame: { id: 'main_frame', group: 'frame' },
  wheel: { id: 'front_wheel', group: 'wheels' }, carb: { id: 'carburettor', group: 'fuel' }, cases: { id: 'crankcase_left', group: 'engine' },
  pipe: { id: 'exhaust_pipe', group: 'exhaust' }, piston: { id: 'piston', group: 'engine' }, loom: { id: 'wiring_loom', group: 'electrical' },
};
const make = () => {
  const calls = { refresh: 0 };
  const strip = new StripDown({ explode: { mix: null, refresh() { calls.refresh++; } }, styler: { isInternal: (id) => id === 'piston' || id === 'wiring_loom', isShell: (id) => id.startsWith('crankcase') } });
  return { strip, calls };
};
const styles = (strip) => Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, strip.style(p)]));
const weights = (strip) => Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, strip.weight(p)]));

test('five named stops, each with a sentence', () => {
  assert.equal(LAYERS.length, 5);
  for (const l of LAYERS) assert.ok(l.name && l.text.endsWith('.'), l.id);
});

test('each stop spreads its own layer and hides what came off before', () => {
  const { strip } = make();
  assert.ok(Object.values(weights(strip)).every((w) => w === 1), 'the whole bike is spread at the first stop');
  strip.set(1, { instant: true });
  assert.deepEqual(weights(strip), { seat: 1, tank: 1, frame: 0, wheel: 0, carb: 0, cases: 0, pipe: 0, piston: 0, loom: 0 });
  assert.ok(Object.values(styles(strip)).every((s) => s === 'normal'));
  strip.set(2, { instant: true });
  assert.equal(strip.style(parts.seat), 'hidden'); assert.equal(strip.style(parts.tank), 'hidden');
  assert.equal(strip.weight(parts.frame), 1); assert.equal(strip.weight(parts.carb), 0);
  assert.equal(strip.weight(parts.loom), 1, 'the loom belongs to the chassis although the x-ray lights it up');
  strip.set(3, { instant: true });
  assert.equal(strip.style(parts.frame), 'hidden'); assert.equal(strip.style(parts.cases), 'normal'); assert.equal(strip.weight(parts.pipe), 1);
  strip.set(4, { instant: true });
  assert.equal(strip.style(parts.cases), 'xray', 'the cases turn to glass'); assert.equal(strip.style(parts.piston), 'normal');
  assert.equal(strip.weight(parts.piston), 0, 'the internals sit where they run'); assert.equal(strip.style(parts.pipe), 'hidden');
});

test('choosing a part names the stop that shows it', () => {
  const { strip } = make();
  assert.equal(strip.stopFor(parts.seat), 0, 'nothing is peeled off yet');
  for (let s = 1; s <= 4; s++) for (const p of Object.values(parts)) {
    strip.set(s, { instant: true });
    const to = strip.stopFor(p);
    assert.ok(['normal', 'xray'].includes(strip.style(p, to)), `${p.id} chosen at stop ${s}`);
    if (strip.style(p, s) !== 'hidden' && p !== parts.piston) assert.equal(to, s, `${p.id} is on show, so the slider stays at ${s}`);
  }
  strip.set(2, { instant: true });
  assert.equal(strip.stopFor(parts.piston), 4, 'the piston is still shut inside the cases');
});

test('the slider glides, settles and lets go of the explode controller', () => {
  const { strip, calls } = make();
  strip.set(4);
  const seen = new Set(); let frames = 0;
  for (let r; (r = strip.update(1 / 60)); frames++) { seen.add(r); assert.ok(frames < 400, 'settles'); }
  assert.equal(strip.value, 4); assert.ok(seen.has('style') && seen.has('move')); assert.ok(calls.refresh > 10);
  assert.equal(typeof strip.explode.mix, 'function');
  strip.set(0, { instant: true });
  assert.equal(strip.explode.mix, null); assert.equal(strip.active, false);
  strip.set(99); assert.equal(strip.target, 4);
});
