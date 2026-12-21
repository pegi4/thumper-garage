// Offline classic renderer. Run with node tools/multi-voice-test.mjs.
import assert from 'node:assert/strict';
import { engineDef } from '../src/audio/physical/bikes.js';
import { ThumperSynth } from '../src/audio/thumper.worklet.js';
import { buildVoice, VOICE_IDS } from '../src/audio/voices.js';

function render(s, seconds, rpm, throttle, gear, limiter = false, speed = 0) {
  const n = Math.round(s.fs * seconds);
  const l = new Float32Array(n), r = new Float32Array(n);
  s.setParams(rpm, throttle, throttle || -0.5, gear, 1, speed, rpm > 0, limiter);
  for (let i = 0; i < n; i += 128) s.render(l, r, i, Math.min(128, n - i));
  let sum = 0, side = 0;
  for (let i = 0; i < n; i++) {
    assert.ok(Math.abs(l[i]) <= 0.921 && Math.abs(r[i]) <= 0.921, 'finite bounded stereo');
    sum += l[i] ** 2 + r[i] ** 2;
    side += (l[i] - r[i]) ** 2;
  }
  return { l, rms: Math.sqrt(sum / (2 * n)), side };
}

function amplitude(l, fs, hz) {
  let x = 0, y = 0;
  for (let i = 0; i < l.length; i++) {
    const p = 2 * Math.PI * hz * i / fs;
    x += l[i] * Math.cos(p);
    y += l[i] * Math.sin(p);
  }
  return 2 * Math.hypot(x, y) / l.length;
}

for (const [id, firing, order] of [['fz6', [0, 180, 540, 360], [1, 2, 4, 3]], ['f900xr', [0, 270], [1, 2]]]) {
  const v = buildVoice(id), e = engineDef(id);
  assert.ok(VOICE_IDS.includes(id));
  assert.deepEqual(v.firing, firing);
  assert.deepEqual([v.idleRpm, v.redlineRpm, v.limiterRpm], [e.idle, e.redline, e.limiter]);
  assert.deepEqual(v.ratios, e.specs.ratios);
  assert.equal(v.primaryRatio, e.primaryRatio);
  assert.deepEqual(buildVoice(id, { engine: { displacement_cc: v.cc } }), v);
  for (const fs of [44100, 48000]) {
    const s = new ThumperSynth(fs, 0x412);
    s.applyVoice(structuredClone(v));
    s.event({ type: 'sfx', name: 'shift' });
    s.event({ type: 'sfx', name: 'neutral' });
    assert.equal(s.excT1 + s.excT2 + s.excLever + s.excBlock + s.excHead, 0);
    s.event({ type: 'start' });
    assert.equal(s.startKind, 'electric');
    assert.ok(render(s, 0.25, 0, 0, 0).rms > 0.001);
    const idle = render(s, 0.6, e.idle, 0, 0);
    assert.ok(idle.rms > 0.008 && idle.side > 0);
    const events = [], original = s._cylinderEvent;
    let exhaust = 0, intake = 0;
    for (const pulse of [s.pFast, s.pInt]) {
      const trigger = pulse.trigger;
      pulse.trigger = function (...args) {
        if (pulse === s.pFast) exhaust++; else intake++;
        trigger.apply(this, args);
      };
    }
    s._pop = () => assert.fail('unexpected afterfire');
    s._cylinderEvent = function (ev, ...args) {
      original.call(this, ev, ...args);
      const deg = (firing[ev.cylinder] + (ev.kind === 'tdc' ? 0 : v[ev.kind] * 720)) % 720;
      const late = (this.phi * 720 - deg + 720 + 1e-8) % 720;
      assert.ok(late <= this.rpmS * 6 / fs * 1.02 + 1e-7, 'event within one sample');
      if (ev.kind === 'tdc') events.push({ cyl: ev.cylinder + 1, fired: this.cycFired });
    };

    for (const [rpm, gear] of [[6000, 2], [4200, 3], [e.redline, 5]]) {
      const phi = s.phi, before = s.rpmS;
      render(s, 1 / fs, rpm, 0.9, gear);
      assert.ok(Math.abs(s.rpmS - before) < 30, 'continuous shift speed');
      assert.ok(Math.abs((s.phi - phi + 1) % 1 - s.rpmS / 120 / fs) < (before < 2300 ? 1e-5 : 1e-9), 'phase continues');
      render(s, 0.4, rpm, 0.9, gear);
      events.length = exhaust = intake = 0;
      const { l, rms, side } = render(s, 1, rpm, 0.9, gear);
      assert.ok(rms > idle.rms * 2 && rms < 0.45 && side > 0);
      const expected = rpm / 120 * firing.length;
      for (const count of [events.length, exhaust, intake]) assert.ok(Math.abs(count - expected) <= 1);
      const first = order.indexOf(events[0].cyl);
      events.forEach(({ cyl, fired }, i) => {
        assert.equal(cyl, order[(first + i) % order.length]);
        assert.ok(fired);
      });
      // Even four gives a strong fourth cycle harmonic. The 270° twin
      // reinforces the third and fifth and cancels the fourth.
      const k = n => amplitude(l, fs, rpm / 120 * n);
      if (id === 'fz6') assert.ok(k(4) > 5 * Math.max(k(2), k(3), k(5)) && k(4) > 0.06);
      else assert.ok(Math.min(k(3), k(5)) > 4 * k(4) && k(3) > 0.02);
      console.log(id, fs, rpm, 'rpm', exhaust, 'burn pulses/s, RMS', rms.toFixed(3));
    }
    for (const flag of [false, true]) {
      events.length = 0;
      render(s, 0.6, flag ? e.redline : e.limiter + 50, 1, 6, flag, 44);
      const frac = events.filter(x => x.fired).length / events.length;
      assert.ok(frac > 0.1 && frac < 0.8, 'limiter cuts individual burns');
    }
    render(s, 0.2, 5000, 0, 4);
    exhaust = intake = 0;
    render(s, 0.4, 5000, 0, 4);
    assert.ok(exhaust === 0 && intake > 0, 'fuel cut with continued pumping');
    s.event({ type: 'stop' });
    render(s, 0.4, 0, 0, 0);
  }
}
