// node tools/fz6-audio-test.mjs — offline stock Fazer workshop, raw stereo before the Web Audio mix.
import assert from 'node:assert/strict';
import { fz6 } from '../src/data/fz6.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { RollingRoad } from '../src/ui/dyno.js';
import { SoundHub } from '../src/ui/sound-hub.js';
import { PhysicalEngineSound } from '../src/audio/physical/index.js';
import { steps, sparksNP } from './artifact-detect.mjs';

let Processor;
globalThis.AudioWorkletProcessor = class { port = { postMessage() {} }; };
globalThis.registerProcessor = (name, ctor) => { if (name === 'thumper-physical') Processor = ctor; };
const { PARAM_NAMES } = await import('../src/audio/physical/engine.worklet.js');

function run(rate, hz, listener, quality) {
  globalThis.sampleRate = rate;
  const inner = new PhysicalEngineSound({ listener, quality });
  inner.setBike('fz6', fz6);
  const proc = new Processor({ processorOptions: { cfg: inner.cfg, mode: 'follow', quality, viz: false } });
  const params = Object.fromEntries(PARAM_NAMES.map(name => [name, new Float32Array(1)]));
  // Mock only Web Audio transport. SoundHub routes effective throttle and filters shift SFX.
  inner._params = PARAM_NAMES.map(name => ({ set value(v) { params[name][0] = v; } }));
  const sent = [];
  inner._node = { port: { postMessage(data) {
    sent.push(data);
    proc.port.onmessage({ data });
  } } };
  inner.context = { state: 'running' };
  inner.ready = true;
  inner.mode = 'worklet';
  const hub = new SoundHub();
  hub.inner = inner;
  hub.kind = 'physical';
  hub._watchdog = () => {}; // no wall clock, visual messages or device CPU in this test
  const e = new EngineSim(fz6, { seed: 288 }), drum = new RollingRoad(fz6);
  drum.setLoad('rider');
  e.start();
  hub.playStart('electric');
  const duration = 13;
  const n = Math.ceil(rate * duration / 128) * 128;
  const out = [new Float32Array(128), new Float32Array(128)];
  const stereo = out.map(() => new Float32Array(n));
  const rpms = [];
  let over = 0, firstOver, overrev = 0, shiftCuts = 0;
  let prev = -1, throttle = 0, peak = 0, top = 0, firstCut = true, peakAt;
  const events = [];
  let pos = 0;
  const mark = event => events.push([event, pos, +(pos / rate).toFixed(6), Math.round(e.rpm)]);
  const model = proc.eng;
  // Count independent combustion decisions. Phase clones replay a master.
  let fire = 0, cut = 0, gap = 0, longest = 0, gapAt;
  const spark = model._sparkC;
  model._sparkC = function (i, rpm) {
    spark.call(this, i, rpm);
    if (rpm > this.limiterRpm) {
      overrev++;
      assert.ok(this.limitCut, 'missed overrev at ' + this.time);
    }
    if (pos >= 10 * rate && pos < 12 * rate) {
      if (this.limitCut) {
        cut++;
        if (++gap > longest) { longest = gap; gapAt = this.time; }
      } else {
        assert.ok(this.cspark[i], 'missing spark at ' + this.time);
        fire++;
        gap = 0;
      }
    }
  };
  let counts;
  for (; pos < n; pos += 128) {
    const frame = Math.floor(pos * hz / rate);
    if (frame !== prev) {
      prev = frame;
      const t = frame / hz;
      const lever = t < 2 || t >= 9 ? 1 : Math.max(0, 1 - Math.max(0, t - 2.3) * 0.85);
      const target = t < 2 || t >= 12 ? 0 : t < 2.3 ? 0.28 : 1;
      throttle += (target - throttle) * (1 - Math.exp(-25 / hz));
      if (throttle < 0.001) throttle = 0;
      if (t === 2) drum.shiftDown({ lever });
      if (t < 9 && drum.locked && drum.gear < 6 && e.rpm >= 12000) drum.shiftUp({ throttle, rpm: e.rpm });
      if (t === 9) mark('pull clutch');
      if (t === 10) counts = [e.fires, e.cuts];
      if (t === 12) { mark('roll off'); counts = [e.fires - counts[0], e.cuts - counts[1]]; }
      drum.step(1 / hz, e, { throttle, lever });
      if (frame >= 2 * hz) assert.ok(e.running);
      for (const event of e.takeEvents()) mark(event);
      for (const ev of drum.takeEvents()) {
        mark('gear ' + ev.to);
        hub.sfx(ev.type, ev.strength);
      }
      if (e.limiter && firstCut) { firstCut = false; mark('first cut'); }
      rpms.push(e.rpm);
      top = Math.max(top, drum.kmh);
      hub.update({ rpm: e.rpm, throttle, throttleEff: drum._cutT > 0 ? drum.thrEff : undefined,
        load: e.load, gear: drum.gear, clutch: drum.engagement, speed: drum.v, running: e.running, limiter: e.limiter, limiterDuty: e.limiterDuty });
      if (drum._cutT > 0) {
        assert.equal(params.throttle[0], 0);
        shiftCuts++;
      }
    }
    assert.ok(proc.process([], [out], params));
    for (let ch = 0; ch < 2; ch++) {
      stereo[ch].set(out[ch], pos);
      for (let j = 0; j < 128; j++) {
        const a = Math.abs(out[ch][j]);
        if (!Number.isFinite(a)) assert.fail('invalid sample ' + (pos + j));
        if (a >= 1) { over++; firstOver = Math.min(firstOver ?? n, pos + j); }
        if (a > peak) { peak = a; peakAt = pos + j; }
      }
    }
  }
  const incidents = stereo.flatMap((x, channel) => [
    ...steps(x, rate, { t0: 0 }).map(s => ({ channel, detector: 'D3', ...s })),
    // D2 uses rounded half-ms frames. Report the true frame start at 44.1 kHz.
    ...sparksNP(x, rate, t => rpms[Math.floor(t * hz)]).map(s => ({
      channel, detector: 'D2', ...s, i: s.f * Math.round(rate / 2000), t: s.f * Math.round(rate / 2000) / rate,
    })),
  ]);
  console.log({ rate, hz, listener, quality, events, top, counts, fire, cut, longest, gapAt, overrev,
    peak, peakAt, over, firstOver, incidents, afterfires: model.stats.afterfires });
  assert.ok(sent.some(m => m.type === 'start' && m.kind === 'electric'));
  assert.ok(!sent.some(m => m.name === 'shift' || m.name === 'neutral'));
  assert.equal(model.nCyl, 4);
  assert.deepEqual(drum.shiftLog.map(s => s.to), [1, 2, 3]);
  assert.ok(shiftCuts && top > 100 && overrev && counts[1] > 0);
  assert.ok(!e.limiterActive && !model.limitCut && e.rpm < fz6.engine.redline_rpm);
  assert.equal(model.stats.nan + model.stats.floors, 0);
  assert.deepEqual(incidents, []);
  for (const x of stereo) {
    for (let second = 0; second < duration; second++) {
      assert.ok(x.subarray(second * rate, (second + 1) * rate).some(v => Math.abs(v) > 1e-5), 'silent at ' + second);
    }
  }
  // The limiter should reflect the physics cut fraction within three percentage
  // points. Reject a continuous blackout lasting a full 16-spark history window
  // at this tier (one physical master event per 1, 2 or 4 engine sparks).
  assert.ok(Math.abs(cut / (fire + cut) - counts[1] / (counts[0] + counts[1])) < 0.03);
  assert.ok(longest < 16, 'long cut run ending at ' + gapAt);
}

// Exercise slow video frames and updates with no ignition opportunity.
for (const hz of [15, 240, 960]) {
  const e = new EngineSim(fz6, { seed: 288 });
  e.start();
  let empty = 0, sum = 0;
  for (let i = 0; i < 6 * hz; i++) {
    const n = e.cuts + e.fires, previous = e.limiterDuty;
    e.step(1 / hz, { throttle: i >= 2 * hz && i < 5 * hz ? 1 : 0 });
    if (i >= 3 * hz && i < 5 * hz) {
      sum += e.limiterDuty;
      if (e.cuts + e.fires === n) { assert.equal(e.limiterDuty, previous); empty++; }
    }
  }
  assert.ok(sum > hz && sum < 2 * hz);
  assert.ok(hz < 960 || empty > 0);
  assert.equal(e.limiterDuty, 0);
}
run(48000, 60, 'rear', 'high');
run(44100, 30, 'rider', 'verylow');
run(48000, 120, 'rear', 'low');
