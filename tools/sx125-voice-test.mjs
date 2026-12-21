import assert from 'node:assert/strict';
import { ThumperSynth } from '../src/audio/thumper.worklet.js';
import { buildVoice, VOICE_IDS } from '../src/audio/voices.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { PhysicalEngineSound } from '../src/audio/physical/index.js';
import * as exhausts from '../src/audio/exhausts.js';
import { SoundHub } from '../src/ui/sound-hub.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { SPECS } from '../src/data/specs.js';
import { sx125, sx125ValveTimingDeg } from '../src/data/sx125.js';

const seed = 0x1252021;
const rates = [44100, 48000];
const voice = buildVoice('sx125', SPECS.sx125);
const cfg = compileConfig('sx125', sx125);

assert.equal(SPECS.sx125, sx125);
assert.ok(VOICE_IDS.includes('sx125'));
assert.deepEqual(buildVoice('sx125'), voice);
assert.equal(cfg.exhaust.meta.optionId, 'sx125-stock-e5');
const lab = compileConfig('sx125', null);
assert.equal(lab.exhaust.meta.optionId, 'sx125-stock');
assert.equal(lab.engine.powerRpm, 10700, 'standalone E4 reference retains its rated speed');
assert.match(lab.engine.variant, /^E4/);
assert.match(cfg.engine.variant, /^E5/);
assert.deepEqual(cfg.engine.pos.outlet, sx125.sound.outlet_m);
assert.deepEqual(lab.engine.pos.outlet, [-.172, .818, .15], 'keep the original E4 acoustic reference');
const hub = new SoundHub({ exhausts });
hub.setBike('sx125', sx125);
assert.equal(hub.exhaustId, cfg.exhaust.meta.optionId);
assert.equal(hub.abState().A, cfg.exhaust.meta.optionId);
hub.setExhaust('sx125-arrow-thunder');
hub.setBike('sm610', SPECS.sm610);
assert.equal(hub.exhaustId, 'sm610-stock');
hub.setBike('sx125', sx125);
assert.equal(hub.exhaustId, 'sx125-arrow-thunder', 'keep the chosen exhaust across bike changes');
const player = new PhysicalEngineSound();
player.setBike('sx125', sx125);
assert.equal(player.exhaustId, 'sx125-stock-e5');
player.setExhaust('sx125-stock', { instant: true });
assert.equal(player.engine.powerRpm, 10000, 'changing the pipe keeps the Euro 5 engine');
player.setBike('sm610', SPECS.sm610);
player.setBike('sx125', null);
assert.equal(player.exhaustId, 'sx125-stock');
assert.equal(player.engine.powerRpm, 10700);
assert.deepEqual([cfg.engine.powerRpm, cfg.engine.torquePeak], [10000, 11.2]);
const torqueCurve = sx125.engine.torque_curve;
const [powerRpm, torqueAtPower] = torqueCurve.reduce((a, b) => a[0] * a[1] > b[0] * b[1] ? a : b);
assert.equal(powerRpm, 10000);
assert.ok(Math.abs(torqueAtPower * powerRpm / 9549 - 11) < 0.01);
assert.deepEqual(torqueCurve.reduce((a, b) => a[1] > b[1] ? a : b), [8000, 11.2]);
assert.deepEqual(voice.ratios, [3, 2, 1.5, 1.2, 1.08, 22 / 23]);
assert.deepEqual(voice.ratios, cfg.engine.ratios);
assert.deepEqual(cfg.engine.finalDrive, { front: 13, rear: 62 });
assert.equal(voice.primaryTeeth, 29);
assert.equal(voice.primaryRatio, cfg.engine.primaryRatio);
assert.equal(voice.pipes, cfg.exhaust.ports.length);
assert.equal(voice.pipes, 1);
assert.equal(cfg.engine.cylinders, 1);
assert.equal(voice.twoStroke, false);
assert.equal(voice.gearSfx, false);
assert.deepEqual(
  [voice.boreMm, voice.strokeMm, voice.starter, voice.cooling, voice.fuel, voice.idleRpm, voice.redlineRpm, voice.limiterRpm, voice.balancer],
  [cfg.engine.bore, cfg.engine.stroke, cfg.engine.starter, cfg.engine.cooling, cfg.engine.fuel,
    cfg.engine.idle, cfg.engine.redline, cfg.engine.limiter, cfg.engine.balanceShafts > 0],
);
assert.equal(cfg.engine.rod, sx125.engine.conrod_mm);
assert.deepEqual(cfg.engine.pos.engine, sx125.engine.crank_center_m);
assert.deepEqual(sx125ValveTimingDeg, { ivo: 350, ivc: 595, evo: 125, evc: 370 });

function render(synth, seconds) {
  const count = Math.round(synth.fs * seconds);
  const left = new Float32Array(count);
  const right = new Float32Array(count);
  for (let offset = 0; offset < count; offset += 128) {
    synth.render(left, right, offset, Math.min(128, count - offset));
  }
  let peak = 0;
  let energy = 0;
  for (let i = 0; i < count; i++) {
    assert.ok(Number.isFinite(left[i]) && Number.isFinite(right[i]), `sample ${i} must be finite @ ${synth.fs} Hz`);
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    energy += left[i] ** 2 + right[i] ** 2;
  }
  return { left, peak, rms: Math.sqrt(energy / (2 * count)) };
}

function checkLevel(audio, label) {
  assert.ok(audio.rms > 0.001 && audio.peak < 1, `${label}: RMS ${audio.rms} and peak ${audio.peak}`);
}

function classic(fs, preset = voice) {
  const synth = new ThumperSynth(fs, seed);
  synth.applyVoice(preset);
  return synth;
}

for (const fs of rates) {
  const synth = classic(fs);
  const physical = createEngine(fs, seed, cfg);
  physical.configure(cfg);
  physical.setMode('follow');
  assert.equal(synth.cycleDiv, 120);
  for (const [event, marks] of Object.entries({
    ivo: physical.LinT, ivc: physical.LinT, evo: physical.LexT, evc: physical.LexT,
  })) {
    const deg = sx125ValveTimingDeg[event];
    assert.ok(Math.abs(marks[deg * 2] - 1) < 1e-10, `${event}: physical valve at 1 mm lift`);
    assert.equal(voice[event], deg / 720);
  }

  synth.event({ type: 'start' });
  assert.equal(synth.startKind, 'electric');
  const start = render(synth, 0.35);
  assert.ok(synth.starterOn && synth.starterLevel > 0 && synth.kicks === 0);
  checkLevel(start, `Classic start @ ${fs}`);
  physical.event({ type: 'start' });
  assert.equal(physical.startKind, 'electric');
  assert.equal(physical.starterOn, true);
  const physicalStart = render(physical, 0.35);
  assert.ok(physical.w * 30 / Math.PI > 950 && physical.kicks === 0);
  checkLevel(physicalStart, `Physical start @ ${fs}`);
  console.log(`${fs} Hz electric start RMS: Classic ${start.rms.toFixed(4)}; Physical ${physicalStart.rms.toFixed(4)}`);

  physical.w = sx125.engine.idle_rpm * Math.PI / 30;
  physical.primeCylinder();
  physical.event({ type: 'warm', value: 1 });
  let cycles = 0;
  let fired = 0;
  const newCycle = synth._newCycle.bind(synth);
  synth._newCycle = () => {
    newCycle();
    cycles++;
    if (synth.cycFired) fired++;
  };

  for (const [rpm, throttle, gear] of [[1900, 0.07, 0], [6000, 0.7, 3], [9600, 0.9, 5]]) {
    const params = [rpm, throttle, 0.8, gear, 1, 0, 1, 0];
    synth.setParams(...params);
    physical.setControls(...params);
    render(synth, 0.24);
    render(physical, 0.7);
    cycles = 0;
    fired = 0;
    const physicalCycles = physical.stats.cycles;
    const classicAudio = render(synth, 1);
    const physicalAudio = render(physical, 1);
    const physicalHz = physical.stats.cycles - physicalCycles;
    const expected = rpm / 120;
    assert.ok(Math.abs(cycles - expected) < 1.5, `${fs} Hz Classic cadence ${cycles} vs ${expected}`);
    assert.ok(fired >= cycles * 0.85, `${fs} Hz Classic fired cycles ${fired}/${cycles}`);
    assert.ok(Math.abs(physicalHz - expected) < 2, `${fs} Hz Physical cadence ${physicalHz} vs ${expected}`);
    assert.equal(physical.stats.nan, 0);
    checkLevel(classicAudio, `Classic ${rpm} rpm @ ${fs}`);
    checkLevel(physicalAudio, `Physical ${rpm} rpm @ ${fs}`);
    console.log(`${fs} Hz, ${rpm} rpm: Classic ${fired}/${cycles} fires/cycles/s, RMS ${classicAudio.rms.toFixed(4)}, peak ${classicAudio.peak.toFixed(4)}; Physical ${physicalHz} cycles/s, RMS ${physicalAudio.rms.toFixed(4)}, peak ${physicalAudio.peak.toFixed(4)}`);
  }

  // At constant road speed, the engine follows the transmission ratio on the 5→6 upshift.
  const shift = { type: 'sfx', name: 'shift', strength: 1 };
  const neutral = { type: 'sfx', name: 'neutral', strength: 1 };
  const excitation = () => [synth.excT1, synth.excT2, synth.excLever, synth.excBlock, synth.excHead];
  const before = excitation();
  synth.event(shift);
  synth.event(neutral);
  assert.deepEqual(excitation(), before, 'SX Classic adds no shift or neutral clunk');

  const afterShiftRpm = 9600 * voice.ratios[5] / voice.ratios[4];
  synth.setParams(afterShiftRpm, 0.7, 0.8, 6, 1, 0, 1, 0);
  physical.setControls(afterShiftRpm, 0.7, 0.8, 6, 1, 0, 1, 0);
  physical.cycleLog = [];
  checkLevel(render(synth, 0.45), `Classic upshift @ ${fs}`);
  checkLevel(render(physical, 0.45), `Physical upshift @ ${fs}`);
  assert.equal(synth.gear, 6);
  assert.equal(physical.autoGear, 6);
  assert.ok(Math.abs(synth.rpmS - afterShiftRpm) < 40, `Classic RPM after shift @ ${fs}`);
  const settledCycles = physical.cycleLog.slice(-8);
  assert.equal(settledCycles.length, 8);
  const physicalRpm = settledCycles.reduce((total, cycle) => total + cycle.rpm, 0) / settledCycles.length;
  assert.ok(Math.abs(physicalRpm / afterShiftRpm - 1) < 0.02, `Physical RPM after shift @ ${fs}: ${physicalRpm}`);
  console.log(`${fs} Hz 5→6: Classic ${Math.round(synth.rpmS)} rpm; Physical ${Math.round(physicalRpm)} rpm (target ${Math.round(afterShiftRpm)} rpm)`);

  const limiter = [voice.limiterRpm + 250, 1, 0.8, 6, 1, 0, 1, 1];
  synth.setParams(...limiter);
  physical.setControls(...limiter);
  render(synth, 0.15);
  cycles = 0;
  fired = 0;
  checkLevel(render(synth, 0.35), `Classic limiter @ ${fs}`);
  checkLevel(render(physical, 0.5), `Physical limiter @ ${fs}`);
  assert.ok(synth.limitCut && cycles > 25 && fired < cycles, `Classic limiter cuts fires @ ${fs}`);
  assert.ok(physical.limitCut && physical.stats.nan === 0, `Physical limiter follows the explicit cut @ ${fs}`);
}

const params = [6000, 0.7, 0.8, 3, 1, 0, 1, 0];
const sx = classic(48000);
const sm = classic(48000, buildVoice('sm610', SPECS.sm610));
sx.setParams(...params);
sm.setParams(...params);
const sxAudio = render(sx, 0.45).left;
const smAudio = render(sm, 0.45).left;
let energy = 0;
let difference = 0;
for (let i = 0; i < sxAudio.length; i++) {
  energy += sxAudio[i] ** 2 + smAudio[i] ** 2;
  difference += (sxAudio[i] - smAudio[i]) ** 2;
}
assert.ok(Math.sqrt(difference / energy) > 0.25, 'SX Classic voice distinct from SM 610');
console.log(`sx125 voice checks passed. Normalized waveform difference from SM 610: ${Math.sqrt(difference / energy).toFixed(3)}.`);
