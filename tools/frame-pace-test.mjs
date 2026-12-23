// The frame cap, the pixel budget and the careful step back: src/core/frame-pace.js without a browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import sl from '../src/ui/lang-sl.js';
import { readFileSync } from 'node:fs';
import { budgetRatio, FramePacer, GRAPHICS, graphicsMode, PixelShedder, refreshesPerFrame } from '../src/core/frame-pace.js';

/** Times (ms) of the frames drawn on a screen of `hz`; `noise(i)` moves the i-th timestamp. */
function run(hz, fps, { seconds = 6, noise = () => 0, miss = () => false } = {}) {
  const pacer = new FramePacer(), drawn = [];
  let last = null;
  for (let i = 0; i < seconds * hz; i++) {
    if (miss(i)) continue;
    const ts = 1000 + i * 1000 / hz + noise(i);
    pacer.observe(ts);
    if (pacer.due(ts, last, fps)) { drawn.push(ts); last = ts; }
  }
  return drawn;
}
const gaps = (frames, from = 2000) => frames.slice(1).map((t, i) => t - frames[i]).filter((_, i) => frames[i] > from);
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test('about 60 pictures a second with even gaps on every common screen', () => {
  for (const [hz, rate] of [[30, 30], [50, 50], [59.94, 59.94], [60, 60], [75, 75], [90, 90], [120, 60], [144, 72], [240, 60]]) {
    const g = gaps(run(hz, 60));
    for (const x of g) assert.ok(Math.abs(x - 1000 / rate) < 0.01, `${hz} Hz: a gap of ${x.toFixed(2)} ms`);
  }
});

test('timer noise never halves a 60 Hz screen and never makes 120 Hz uneven', () => {
  const rnd = random(7);
  // whole milliseconds, 3 ms of jitter, and pairs of 9 and 24 ms
  for (const noise of [(i) => Math.round(i * 1000 / 60) - i * 1000 / 60, () => (rnd() - 0.5) * 6, (i) => (i % 2 ? -7.6 : 0)]) {
    assert.ok(Math.abs(run(60, 60, { noise }).length - 360) <= 1);
    assert.ok(Math.abs(run(120, 60, { noise: (i) => noise(i) / 3 }).length - 360) <= 8);
  }
  for (const x of gaps(run(120, 60, { noise: () => (rnd() - 0.5) * 3 }))) assert.ok(x > 13 && x < 20, `${x}`);
  for (const x of gaps(run(90, 60, { noise: () => (rnd() - 0.5) * 3 }))) assert.ok(x < 15, `${x}`);
});

test('slow rates and missed refreshes', () => {
  assert.deepEqual([60, 75, 90, 120, 144].map((hz) => Math.round(hz / refreshesPerFrame(hz, GRAPHICS.balanced.calmFps))), [30, 38, 30, 30, 29]);
  assert.deepEqual([60, 75, 90, 120, 144].map((hz) => Math.round(hz / refreshesPerFrame(hz, GRAPHICS.cool.fps))), [30, 38, 45, 40, 36]);
  // pictures stay in step with the updates they show: [screen, updates, pictures] → pictures a second
  for (const [hz, updates, fps, rate] of [[60, 60, 30, 30], [120, 60, 30, 30], [144, 60, 30, 36], [120, 36, 30, 40], [120, 36, 36, 40], [120, 60, 36, 30], [75, 60, 60, 75]]) {
    const pacer = new FramePacer(), drawn = [];
    let up = null, last = null;
    for (let i = 0; i < 6 * hz; i++) {
      const ts = i * 1000 / hz;
      pacer.observe(ts);
      if (!pacer.due(ts, up, updates)) continue;
      up = ts;
      if (pacer.due(ts, last, fps, updates)) drawn.push(last = ts);
    }
    for (const g of gaps(drawn)) assert.ok(Math.abs(g - 1000 / rate) < 0.01, `${hz} Hz, ${updates} updates, ${fps} pictures: ${g}`);
  }
  // a refresh the browser skipped is made up on the next one, and a hitch does not change the rate
  assert.ok(Math.max(...gaps(run(120, 60, { miss: (i) => i % 97 === 0 }))) < 26);
  // moved to a 60 Hz screen: full rate again within a second or so
  const pacer = new FramePacer();
  let ts = 0, last = null, late = 0;
  for (let i = 0; i < 300; i++) { ts += 1000 / 120; pacer.observe(ts); if (pacer.due(ts, last, 60)) last = ts; }
  for (let i = 0; i < 300; i++) { ts += 1000 / 60; pacer.observe(ts); if (pacer.due(ts, last, 60)) last = ts; else if (i > 80) late++; }
  assert.equal(late, 0);
});

test('the pixel budget', () => {
  const mp = (w, h, dpr, budget) => w * h * budgetRatio(w, h, dpr, budget) ** 2 / 1e6;
  for (const [w, h, dpr] of [[1440, 900, 2], [1728, 1117, 2], [2560, 1440, 2], [1920, 1080, 1]]) for (const b of [GRAPHICS.balanced.ride, GRAPHICS.balanced.garage]) {
    assert.ok(mp(w, h, dpr, b) <= b + 1e-9 && budgetRatio(w, h, dpr, b) >= 0.75);
  }
  assert.equal(budgetRatio(1920, 1080, 1, GRAPHICS.balanced.ride), 1, 'a Full HD screen keeps its own pixels');
  assert.equal(budgetRatio(1728, 1117, 2, GRAPHICS.best.ride), 2, 'the best picture has no budget');
  assert.equal(budgetRatio(3840, 2160, 1, 1), 0.75, 'and never gets blurrier than this');
  assert.equal(graphicsMode(null), 'balanced');
  assert.equal(graphicsMode('constructor'), 'balanced');
});

test('late frames shed pixels, and a step that was too slow is left alone', () => {
  const s = new PixelShedder(), want = 1 / 60;
  let now = 0;
  const go = (seconds, mean) => { let moves = 0; for (let i = 0; i < seconds; i++) moves += Math.abs(s.second(mean, want, (now += 1000))); return moves; };
  assert.equal(go(60, want), 0, 'on time at full budget: nothing to add');
  assert.equal(go(1, 0.03), 0, 'one bad second is a hitch');
  assert.equal(go(1, 0.03), 1);
  assert.equal(s.scale, 0.85);
  assert.equal(go(120, want), 0, 'not straight back up');
  assert.equal(go(300, want), 1, 'one try after five minutes');
  assert.equal(s.scale, 1);
  go(60, 0.03);
  assert.equal(s.scale, 0.6, 'the least it goes to');
});

test('an overloaded computer keeps shedding pixels', () => {
  // The callbacks come as slowly as the pictures. idle: seconds of a still garage before, when the screen shows its rate.
  const load = (hz, ms, { idle = 0, fps = 60, within = 0, seconds = 30 } = {}) => {
    const pacer = new FramePacer(), shed = new PixelShedder();
    let ts = 0, last = null, acc = 0, want = 0, n = 0, steps = 0;
    for (let i = 0; i < idle * hz; i++) pacer.observe(ts += 1000 / hz, true);
    for (const end = ts + seconds * 1000; ts < end;) {
      ts += Math.max(1000 / hz, ms); // steady slow callbacks
      pacer.observe(ts);
      if (!pacer.due(ts, last, fps, within)) continue;
      if (last != null) { acc += (ts - last) / 1000; want += pacer.expected(fps, within); n++; }
      last = ts;
      if (acc >= 1) { steps += shed.second(acc / n, want / n, ts) < 0; acc = want = n = 0; }
    }
    return steps;
  };
  for (const hz of [60, 120]) for (const idle of [0, 2]) {
    for (const ms of [22.5, 33.4, 48]) assert.equal(load(hz, ms, { idle }), 3, `${hz} Hz, ${ms} ms, idle ${idle}`);
    for (const ms of [48, 58]) assert.equal(load(hz, ms, { idle, fps: 30, within: 60 }), 3, `turntable on ${hz} Hz, ${ms} ms`);
    assert.equal(load(hz, 0, { idle }), 0, `${hz} Hz on time`);
    assert.equal(load(hz, 0, { idle, fps: 30, within: 60 }), 0, `${hz} Hz turntable on time`);
    assert.equal(load(hz, 0, { idle, fps: 36 }), 0, `${hz} Hz, Cool`);
  }
  for (const hz of [50, 75, 90, 100, 144, 165]) assert.equal(load(hz, 0), 0, `${hz} Hz on time`);
  // a 30 Hz screen, or a Mac on low power: slow callbacks, but no fault of the picture
  assert.equal(load(30, 0, { idle: 2 }), 0);
});

test('the choice is explained in Slovenian too', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8').match(/const PICTURES = \[([\s\S]*?)\n\];/)[1];
  const texts = [...src.matchAll(/'([A-Z][^']+)'/g)].map((m) => m[1]);
  assert.equal(texts.length, 6);
  assert.deepEqual(texts.filter((x) => !(x in sl)), []);
});
