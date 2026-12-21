import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  buildMonitorWorkletSource, createMonitorCounters, monitorBlock,
  summarizeIntervals, splitWindows, summarizeWindows, formatWindow,
  evaluateAudioContinuity, DEFAULT_GAP_MS,
  createRideProgress, PROGRESS_STALL_MS, PROGRESS_MIN_METRES,
} from './device-measure.js';

// 1. Percentile / window measurement, including empty and skewed data.
assert.deepEqual(summarizeIntervals([]), {
  frames: 0, durationMs: 0, avgFps: null, p50: null, p95: null, p99: null, over50ms: 0,
});
assert.equal(formatWindow(summarizeIntervals([])), 'No frames');
const base = Array.from({ length: 100 }, () => 16);
const fast = summarizeIntervals(base);
assert.equal(fast.frames, 100);
assert.equal(fast.avgFps.toFixed(1), '62.5');
assert.equal(fast.p95, 16);
assert.equal(fast.over50ms, 0);
const hitches = summarizeIntervals([...Array(95).fill(16), ...Array(5).fill(80)]);
assert.equal(hitches.over50ms, 5);
assert.equal(hitches.p95, 16);
assert.equal(hitches.p99, 80);

// First vs final 10 s windows: long ride slows down later.
const firstHalf = Array(625).fill(16);  // 10 s @ 62.5 FPS
const finalHalf = Array(300).fill(33);  // ~10 s @ 30 FPS
const slowEnd = [...firstHalf, ...finalHalf];
const split = splitWindows(slowEnd, 10000);
assert.equal(split.first.length, 625);
assert.equal(split.final.length, 306); // 300 slow frames + 6 older fast frames up to the 10 s cap
assert.ok(split.final.reduce((a, b) => a + b, 0) <= 10000);
const windows = summarizeWindows(slowEnd, 10000);
assert.equal(windows.first.avgFps.toFixed(1), '62.5');
assert.equal(windows.final.avgFps.toFixed(1), '30.6');
assert.equal(windows.first.p95, 16);
assert.equal(windows.final.p95, 33);
assert.match(formatWindow(windows.final), /^30\.6 FPS · p95 33\.0 ms$/);
assert.match(formatWindow(windows.first), /^62\.5 FPS · p95 16\.0 ms$/);
const oneSec = splitWindows(slowEnd, 1000);
assert.equal(oneSec.first.length, 62); // 62 * 16 = 992 ms; the next frame would exceed 1000 ms
assert.ok(oneSec.first.reduce((a, b) => a + b, 0) <= 1000);
assert.equal(oneSec.final.length, 30); // 30 * 33 = 990 ms

// 2. Run the REAL generated worklet source in a stubbed AudioWorkletGlobalScope.
function loadWorklet() {
  const messages = [];
  let Registered = null;
  class AudioWorkletProcessor {
    constructor() { this.port = { onmessage: null, postMessage: data => messages.push(data) }; }
  }
  const context = vm.createContext({
    AudioWorkletProcessor,
    sampleRate: 48000,
    registerProcessor: (name, cls) => { assert.equal(name, 'device-check-monitor'); Registered = cls; },
  });
  vm.runInContext(buildMonitorWorkletSource(), context);
  assert.ok(Registered);
  const proc = new Registered({ processorOptions: { gapMs: DEFAULT_GAP_MS, silenceThreshold: 1e-7 } });
  return { proc, messages };
}
const block = 128, signal = new Float32Array(block).fill(0.25), silence = new Float32Array(block);
const runBlocks = (proc, blocks) => { for (const b of blocks) proc.process([[b]]); };

// Exclude engine start and warm-up from the same interval used for FPS.
{
  const { proc } = loadWorklet();
  runBlocks(proc, [silence, silence, silence, silence]);
  assert.equal(proc.c.gaps, 1);
  proc.port.onmessage({data:'reset'});
  runBlocks(proc, [signal, signal]);
  assert.equal(proc.c.gaps, 0);
  assert.equal(proc.c.frames, 256);
  const bad = signal.slice();
  bad[1] = NaN;
  proc.process([[bad, signal]]);
  assert.equal(proc.c.invalidFrames, 1);
  assert.equal(evaluateAudioContinuity({...proc.c,state:'running'}).status, 'unavailable');
}

// No active inputs must not pass.
{
  const { proc, messages } = loadWorklet();
  for (let i = 0; i < 8; i++) proc.process([[]]);
  proc.process([]);
  assert.equal(proc.c.inactiveBlocks, 9);
  assert.equal(proc.c.frames, 0);
  proc.port.onmessage({ data: 'read' });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].frames, 0);
  assert.equal(messages[0].inactiveBlocks, 9);
  const result = evaluateAudioContinuity({ available: true, state: 'running', ...messages[0] }, { expectedSeconds: 0.5 });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'no active audio inputs');
  assert.match(result.label, /no active audio inputs/i);
  assert.match(result.summary, /unavailable/i);
}

// Real silence gaps: short dropouts (<10 ms) do not count; 10 ms+ does.
{
  const { proc, messages } = loadWorklet();
  runBlocks(proc, Array(8).fill(signal));          // 1024 frames
  runBlocks(proc, [silence, silence, silence]);    // 384 frames < 480: no gap
  assert.equal(proc.c.gaps, 0);
  runBlocks(proc, [silence]);                      // total 512 frames >= 480: one gap
  assert.equal(proc.c.gaps, 1);
  runBlocks(proc, Array(4).fill(signal));
  assert.equal(proc.c.gaps, 1);
  runBlocks(proc, [silence, silence, silence, silence, silence]); // 640 frames: one more gap
  runBlocks(proc, [signal]);
  assert.equal(proc.c.gaps, 2);
  proc.port.onmessage({ data: 'read' });
  const data = messages[0];
  assert.equal(data.gaps, 2);
  assert.ok(data.frames > 0 && data.signalFrames > 0 && data.peak === 0.25);
  const result = evaluateAudioContinuity({ available: true, state: 'running', ...data }, { expectedSeconds: data.frames / data.sampleRate });
  assert.equal(result.status, 'gaps');
  assert.equal(result.ok, false);
  assert.match(result.label, /2 silent gaps/);
  assert.match(result.summary, /failed/i);
}

// Continuous signal passes with counters only.
{
  const { proc, messages } = loadWorklet();
  runBlocks(proc, Array(40).fill(signal));
  proc.port.onmessage({ data: 'read' });
  const data = messages[0];
  const result = evaluateAudioContinuity({ available: true, state: 'running', ...data }, { expectedSeconds: 0.1 });
  assert.equal(result.status, 'ok');
  assert.equal(result.ok, true);
  assert.equal(result.label, 'Continuous');
  assert.equal(result.gaps, 0);
  assert.ok(!('samples' in data) && !('buffer' in data));
}

// Direct counter helper can process stereo and a single channel.
{
  const c = createMonitorCounters(48000, 10, 1e-7);
  const l = new Float32Array(480).fill(0.1), r = new Float32Array(480).fill(0.2);
  monitorBlock(c, l, r);
  assert.ok(Math.abs(c.peak - 0.2) < 1e-7);
  assert.equal(c.frames, 480);
  assert.equal(c.signalFrames, 480);
  monitorBlock(c, null, null);
  assert.equal(c.inactiveBlocks, 1);
}

// 3. Explicit unavailability and incomplete-data handling.
const good = { available: true, state: 'running', muted: false, volume: 0.8, peak: 0.3, gaps: 0,
  frames: 48000, inactiveBlocks: 0, signalFrames: 48000, sampleRate: 48000, gapMs: 10 };
const cases = [
  [{ ...good, available: false, reason: 'AudioWorklet unavailable' }, /audioWorklet unavailable/i],
  [{ ...good, available: false, reason: 'Audio monitor failed' }, /monitor failed/i],
  [{ ...good, state: 'suspended' }, /suspended/i],
  [{ ...good, state: 'closed' }, /closed/i],
  [{ ...good, state: '' }, /suspended/i],
  [{ ...good, muted: true }, /muted/i],
  [{ ...good, volume: 0 }, /volume is zero/i],
  [{ ...good, frames: 0, signalFrames: 0 }, /no active audio inputs/i],
  [{ ...good, inactiveBlocks: 4, frames: 0, signalFrames: 0 }, /no active audio inputs/i],
  [{ ...good, peak: 0, signalFrames: 0 }, /no (audio )?signal/i],
  [{ ...good, sampleRate: 0 }, /sample rate unavailable/i],
];
for (const [input, pattern] of cases) {
  const r = evaluateAudioContinuity(input, { expectedSeconds: 1 });
  assert.equal(r.status, 'unavailable', JSON.stringify(input));
  assert.equal(r.ok, false);
  assert.match(r.reason + ' ' + r.label + ' ' + r.summary, pattern);
}
{
  const short = evaluateAudioContinuity({ ...good, frames: 4800, signalFrames: 4800 }, { expectedSeconds: 10 });
  assert.equal(short.status, 'unavailable');
  assert.match(short.reason, /covered 0\.1 of 10\.0 s/);
}
{
  const inactive = evaluateAudioContinuity({ ...good, inactiveBlocks: 2 }, { expectedSeconds: 1 });
  assert.equal(inactive.status, 'gaps');
  assert.match(inactive.summary, /2 inactive input blocks/);
}

// 4. Elapsed-active-time ride progress: healthy, slow, interrupted, paused, new ride and stuck.
function ride(tracker, samples) {
  const states = samples.map(s => tracker.observe(s));
  return { states, last: states.at(-1) };
}
const posAt = (metres, x = 0) => ({ x, y: 0, z: metres });
{
  // Healthy ride: regular movement passes and keeps a zero stationary duration.
  const t = createRideProgress({ stallMs: PROGRESS_STALL_MS, minMetres: PROGRESS_MIN_METRES });
  const samples = Array.from({ length: 31 }, (_, i) => ({
    now: i * 1000, pos: posAt(i * 10), trip: i * 10,
  }));
  const { states, last } = ride(t, samples);
  assert.ok(states.every(s => s.status === 'ok' && s.ok && !s.stalled));
  assert.equal(last.stationaryMs, 0);
  assert.equal(last.maxStationaryMs, 0);
  assert.equal(last.progressCount, 30);
  assert.equal(last.progressMetres, 300);
}
{
  // Slow crawl (0.08 m/s) still crosses the 0.5 m anchor well inside 12 s.
  const t = createRideProgress({ stallMs: PROGRESS_STALL_MS, minMetres: PROGRESS_MIN_METRES });
  const samples = Array.from({ length: 61 }, (_, i) => ({
    now: i * 1000, pos: posAt(i * 0.08), trip: i * 0.08, paused: false,
  }));
  const { states, last } = ride(t, samples);
  assert.ok(states.every(s => s.status === 'ok'));
  assert.equal(last.status, 'ok');
  assert.ok(last.progressCount >= 8);
  assert.ok(last.maxStationaryMs < PROGRESS_STALL_MS);
  assert.ok(last.progressMetres >= 4.0);
}
{
  // Legitimate short stop (< 12 s) between moving segments passes and resets the clock.
  const t = createRideProgress();
  const samples = [
    { now: 0, pos: posAt(0), trip: 0 },
    { now: 1000, pos: posAt(10), trip: 10 },
    { now: 2000, pos: posAt(20), trip: 20 },
    ...Array.from({ length: 5 }, (_, i) => ({ now: 3000 + i * 1000, pos: posAt(20), trip: 20 })),
    { now: 9000, pos: posAt(30), trip: 30 },
    ...Array.from({ length: 5 }, (_, i) => ({ now: 10000 + i * 1000, pos: posAt(30), trip: 30 })),
    { now: 16000, pos: posAt(40), trip: 40 },
  ];
  const { last } = ride(t, samples);
  assert.equal(last.status, 'ok');
  assert.ok(last.maxStationaryMs >= 4000 && last.maxStationaryMs < PROGRESS_STALL_MS);
  assert.equal(last.stationaryEvents, 0);
  assert.equal(last.stationaryMs, 0);
  assert.equal(last.progressCount, 4);
}
{
  // Stuck from the start fails after stallMs, not after the whole run.
  const t = createRideProgress({ stallMs: 10000, minMetres: 0.5 });
  const samples = Array.from({ length: 16 }, (_, i) => ({
    now: i * 1000, pos: posAt(0), trip: 0,
  }));
  const { states, last } = ride(t, samples);
  const firstStall = states.findIndex(s => s.status === 'stalled');
  assert.equal(firstStall, 10);
  assert.equal(last.status, 'stalled');
  assert.equal(last.ok, false);
  assert.equal(last.progressCount, 0);
  assert.equal(last.stationaryEvents, 1);
  assert.ok(last.stationaryMs >= 10000);
}
{
  // Positive movement then freeze: moving start passes, later stationary segment fails.
  const t = createRideProgress({ stallMs: 10000, minMetres: 0.5 });
  const samples = [];
  for (let i = 0; i <= 10; i++) samples.push({ now: i * 1000, pos: posAt(i * 8), trip: i * 8 });
  for (let i = 11; i <= 25; i++) samples.push({ now: i * 1000, pos: posAt(80), trip: 80 });
  const { states, last } = ride(t, samples);
  const firstStall = states.findIndex(s => s.status === 'stalled');
  assert.ok(firstStall > 10, 'must not fail while the bike was moving');
  assert.equal(states[firstStall].progressCount, 10);
  assert.equal(states[firstStall].progressMetres, 80);
  assert.equal(firstStall, 20); // freeze starts at t=10 s, fails at t=20 s (10 s frozen)
  assert.equal(last.status, 'stalled');
  assert.equal(last.progressCount, 10);
  assert.equal(last.stationaryEvents, 1);
}
{
  // Pause/menu, hidden tab and cancelled ride never count as stationary time.
  const t = createRideProgress({ stallMs: 5000, minMetres: 0.5 });
  assert.equal(t.observe({ now: 0, pos: posAt(0), trip: 0 }).status, 'ok');
  assert.equal(t.observe({ now: 1000, pos: posAt(10), trip: 10 }).status, 'ok');
  for (let i = 2; i <= 60; i++) {
    assert.equal(t.observe({ now: i * 1000, pos: posAt(10), trip: 10, paused: true }).status, 'suspended');
  }
  assert.equal(t.observe({ now: 61000, pos: posAt(10), trip: 10, hidden: true }).status, 'suspended');
  assert.equal(t.observe({ now: 62000, pos: posAt(10), trip: 10, active: false }).status, 'suspended');
  // Resuming and moving passes, and the pre-pause position is not carried as failure.
  assert.equal(t.observe({ now: 63000, pos: posAt(10), trip: 10 }).status, 'ok');
  assert.equal(t.observe({ now: 65000, pos: posAt(25), trip: 25 }).status, 'ok');
  // Stationary after resuming is still caught after a full active stall window.
  assert.equal(t.observe({ now: 69000, pos: posAt(25), trip: 25 }).status, 'ok');
  assert.equal(t.observe({ now: 74000, pos: posAt(25), trip: 25 }).status, 'stalled');
  // Hidden/cancelled clears the stall immediately.
  assert.equal(t.observe({ now: 75000, pos: posAt(25), trip: 25, hidden: true }).status, 'suspended');
  assert.equal(t.observe({ now: 76000, pos: posAt(25), trip: 25, active: false }).status, 'suspended');
}
{
  // Repeated ride ids reset anchors and stall totals; a previously stuck ride does not leak.
  const t = createRideProgress({ stallMs: 5000, minMetres: 0.5 });
  for (let i = 0; i <= 6; i++) t.observe({ now: i * 1000, rideId: 'ride-a', pos: posAt(0), trip: 0 });
  assert.equal(t.observe({ now: 7000, rideId: 'ride-a', pos: posAt(0), trip: 0 }).status, 'stalled');
  const fresh = t.observe({ now: 8000, rideId: 'ride-b', pos: posAt(500), trip: 0 });
  assert.equal(fresh.status, 'ok');
  assert.equal(fresh.stalled, false);
  assert.equal(fresh.elapsedMs, 0);
  assert.equal(fresh.progressCount, 0);
  assert.equal(fresh.stationaryEvents, 0);
  assert.equal(t.observe({ now: 8500, rideId: 'ride-b', pos: posAt(500), trip: 0 }).status, 'ok');
  assert.equal(t.observe({ now: 9000, rideId: 'ride-b', pos: posAt(510), trip: 10 }).status, 'ok');
  // Trip-only fallback still catches a stationary bike.
  const tripOnly = createRideProgress({ stallMs: 3000, minMetres: 0.5 });
  assert.equal(tripOnly.observe({ now: 0, trip: 5 }).status, 'ok');
  assert.equal(tripOnly.observe({ now: 1000, trip: 5 }).status, 'ok');
  assert.equal(tripOnly.observe({ now: 4000, trip: 5 }).status, 'stalled');
}
console.log('device-measure-test: PASS');
