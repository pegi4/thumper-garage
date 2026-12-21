// Targeted offline Node check for the playable Husqvarna Vitpilen 401 Gen 1 voice:
// physical engine config + classic low-power fallback, actual MY22 373 cc engine,
// 15/45 final drive, six ratios, stock/aftermarket intake & exhaust resolution,
// and finite audible short stereo renders of both engines.
// Run: node tools/vit-voice-test.mjs
import assert from 'node:assert/strict';
import { ThumperSynth, DEFAULT_VOICE } from '../src/audio/thumper.worklet.js';
import { buildVoice, VOICE_IDS } from '../src/audio/voices.js';
import { compileConfig, exhaustOptions, intakeOptions } from '../src/audio/physical/config.js';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { engineDef } from '../src/audio/physical/bikes.js';

const fs = 48000;
const def = engineDef('vit401g1');
assert.ok(def, 'vit401g1 physical engine exists');
assert.notEqual(def.soundOnly, true, 'Gen 1 is playable, not soundOnly');

// Actual Gen 1 MY22 engine/transmission facts (OEM manual: 89 × 60, 1680 idle, 15/45, six gears).
const expectedRatios = [2.6667, 1.8571, 1.4211, 1.1429, 0.9565, 0.84];
assert.deepEqual(def.specs.ratios, expectedRatios);
assert.deepEqual(def.specs.finalDrive, { front: 15, rear: 45 });
assert.deepEqual(def.primaryTeeth, [30, 80]);
for (const [key, value] of Object.entries({ bore: 89, stroke: 60, idle: 1680, redline: 9500, limiter: 10200, primaryRatio: 2.6667 })) {
  assert.equal(def[key], value, `physical engine ${key}`);
}

// Classic fallback voice.
assert.ok(VOICE_IDS.includes('vit401g1'), 'vit401g1 classic fallback registered');
const voice = buildVoice('vit401g1');
for (const k of ['id', 'idleRpm', 'redlineRpm', 'limiterRpm', 'starter', 'cooling', 'fuel',
  'valves', 'valvesIn', 'valvesEx', 'boreMm', 'strokeMm', 'cc', 'primaryRatio', 'primaryTeeth',
  'pipes', 'headerLen', 'airboxHz', 'runnerHz', 'evo', 'evc', 'ivo', 'ivc', 'balancer']) {
  assert.notEqual(voice[k], undefined, `fallback ${k} defined`);
}
assert.equal(voice.id, 'vit401g1');
assert.equal(voice.idleRpm, def.idle);
assert.equal(voice.redlineRpm, def.redline);
assert.equal(voice.limiterRpm, def.limiter);
assert.equal(voice.starter, def.starter);
assert.equal(voice.cooling, def.cooling);
assert.equal(voice.fuel, def.fuel);
assert.deepEqual([voice.valves, voice.valvesIn, voice.valvesEx], [4, 2, 2]);
assert.equal(voice.boreMm, def.bore);
assert.equal(voice.strokeMm, def.stroke);
assert.ok(Math.abs(voice.cc - 373.3) < 0.05, `fallback displacement ${voice.cc}`);
assert.deepEqual(voice.ratios, [32/12, 26/14, 27/19, 24/21, 22/23, 21/25], 'fallback six exact tooth ratios');
assert.equal(voice.ratios.length, 6);
assert.equal(voice.primaryRatio, 80 / 30);
assert.equal(voice.primaryTeeth, 30);
assert.equal(voice.balancer, true);
assert.equal(voice.twoStroke, false);
assert.equal(voice.gearSfx, false);
assert.equal(voice.pipes, 1);
assert.notEqual(voice.headerLen, DEFAULT_VOICE.headerLen, 'voice is bike-specific, not generic');
assert.equal(voice.evo, (180 - def.timing.evo) / 720);
assert.equal(voice.evc, (360 + def.timing.evc) / 720);
assert.equal(voice.ivo, (360 - def.timing.ivo) / 720);
assert.equal(voice.ivc, (540 + def.timing.ivc) / 720);

// Physical defaults: actual engine, 15/45 final drive, six gears, stock exhaust/intake.
const cfg = compileConfig('vit401g1', null);
assert.equal(cfg.engine.id, 'vit401g1');
assert.deepEqual([cfg.engine.bore, cfg.engine.stroke, cfg.engine.idle, cfg.engine.redline, cfg.engine.limiter],
  [89, 60, 1680, 9500, 10200]);
assert.deepEqual(cfg.engine.ratios, expectedRatios);
assert.equal(cfg.engine.primaryRatio, def.primaryRatio);
assert.deepEqual(cfg.engine.finalDrive, { front: 15, rear: 45 });
assert.equal(cfg.engine.cylinders, 1);
assert.equal(cfg.exhaust.meta.optionId, 'vit401g1-stock');
assert.equal(cfg.intake.meta.intakeId, 'vit401g1-intake-stock');
assert.ok(cfg.exhaust.ports.length >= 1);

// Existing intake / exhaust option tables resolve for Gen 1.
const exIds = exhaustOptions('vit401g1').map((o) => o.id);
for (const id of ['vit401g1-stock', 'vit401g1-stock-e4', 'vit401g1-leovince-lv10', 'vit401g1-leovince-gp-one', 'vit401g1-straight']) {
  assert.ok(exIds.includes(id), `exhaust option ${id}`);
}
const inIds = intakeOptions('vit401g1').map((o) => o.id);
assert.deepEqual(inIds, ['vit401g1-intake-stock', 'vit401g1-intake-snorkel-out']);
const chosen = compileConfig('vit401g1', null, { exhaust: 'vit401g1-leovince-lv10', intake: 'vit401g1-intake-snorkel-out' });
assert.equal(chosen.exhaust.meta.optionId, 'vit401g1-leovince-lv10');
assert.equal(chosen.intake.meta.intakeId, 'vit401g1-intake-snorkel-out');
assert.deepEqual(chosen.engine.ratios, expectedRatios);
assert.deepEqual(chosen.engine.finalDrive, { front: 15, rear: 45 });
assert.equal(chosen.engine.idle, 1680);

function renderClassic(voice, seconds = 0.3) {
  const synth = new ThumperSynth(fs, 0x401001);
  synth.applyVoice(voice);
  assert.equal(synth.cycleDiv, 120, 'four-stroke cycle divisor');
  synth.setParams(4200, 0.65, 0.8, 3, 1, 0, 1, 0);
  const n = Math.round(fs * seconds);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let off = 0; off < n; off += 128) synth.render(L, R, off, Math.min(128, n - off));
  return { L, R };
}

function renderPhysical(cfgToRender, seconds = 0.3) {
  const engine = createEngine(fs, 0x401001, cfgToRender);
  engine.configure(cfgToRender);
  engine.setMode('follow');
  engine.w = 4200 * Math.PI / 30;
  engine.primeCylinder();
  engine.event({ type: 'warm', value: 1 });
  const n = Math.round(fs * seconds);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let off = 0; off < n; off += 128) {
    const len = Math.min(128, n - off);
    engine.setControls(4200, 0.65, 0.8, 3, 1, 22, 1, 0);
    engine.render(L, R, off, len);
  }
  assert.equal(engine.stats.nan, 0, 'physical render has no NaN samples');
  return { L, R };
}

function assertAudibleStereo(audio, label) {
  let peak = 0, energy = 0, lEnergy = 0, rEnergy = 0;
  for (let i = 0; i < audio.L.length; i++) {
    const l = audio.L[i], r = audio.R[i];
    assert.ok(Number.isFinite(l) && Number.isFinite(r), `${label}: finite sample ${i}`);
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    lEnergy += l * l; rEnergy += r * r; energy += l * l + r * r;
  }
  const rms = Math.sqrt(energy / (2 * audio.L.length));
  assert.ok(rms > 0.001, `${label}: audible RMS ${rms}`);
  assert.ok(peak > 0.003 && peak <= 4, `${label}: bounded peak ${peak}`);
  assert.ok(lEnergy > 0 && rEnergy > 0, `${label}: both stereo channels carry signal`);
  return { peak, rms };
}

const classicAudio = renderClassic(voice);
const classicLevel = assertAudibleStereo(classicAudio, 'classic fallback');
const physicalAudio = renderPhysical(chosen);
const physicalLevel = assertAudibleStereo(physicalAudio, 'physical Gen 1 (LV-10 + snorkel-out)');
const physicalStockAudio = renderPhysical(cfg);
const physicalStockLevel = assertAudibleStereo(physicalStockAudio, 'physical Gen 1 stock');

// Distinct from the small SX125 fallback under the same seed/load.
const sx = renderClassic(buildVoice('sx125'));
let energy = 0, diff = 0;
for (let i = 0; i < sx.L.length; i++) {
  const a = 0.5 * (classicAudio.L[i] + classicAudio.R[i]);
  const b = 0.5 * (sx.L[i] + sx.R[i]);
  energy += a * a + b * b; diff += (a - b) ** 2;
}
assert.ok(Math.sqrt(diff / energy) > 0.05, 'Vitpilen fallback distinct from SX125');
assert.equal(voice.overrunPops, false);
{
  const s = new ThumperSynth(fs, 7);
  s.applyVoice(voice);
  s.event({ type: 'sfx', name: 'shift', strength: 1 });
  s.event({ type: 'sfx', name: 'neutral', strength: 1 });
  assert.equal(s.excT2 + s.excT1 + s.excLever + s.excBlock, 0, 'fallback has no gearbox clunk SFX');
}

console.log(`vit-voice-test: PASS — classic RMS ${classicLevel.rms.toFixed(4)} peak ${classicLevel.peak.toFixed(3)}; physical stock RMS ${physicalStockLevel.rms.toFixed(4)} peak ${physicalStockLevel.peak.toFixed(3)}; physical LV-10 RMS ${physicalLevel.rms.toFixed(4)} peak ${physicalLevel.peak.toFixed(3)}`);
