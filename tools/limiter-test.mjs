// Run with node tools/limiter-test.mjs. See dyno-test.mjs for the live browser check.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BIKES } from '../src/bikes/registry.js';
import { SPECS } from '../src/data/specs.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { MODEL_INTERNALS } from '../src/audio/physical/model.js';
import { createEngine } from '../src/audio/physical/multicyl.js';

function autoSpeedMps(cfg, rpm) {
  const e = cfg.engine, fd = e.finalDrive;
  const fin = (typeof fd === 'number' ? fd : fd && fd.front ? fd.rear / fd.front : 1) || 1;
  const overall = (e.primaryRatio || 1) * e.ratios[e.ratios.length - 1] * fin;
  return (rpm / 60) * e.drive.rollout / overall;
}

function probe(id, mode) {
  const cfg = compileConfig(id, SPECS[id]);
  const engine = createEngine(48000, 3, cfg);
  engine.configure(cfg);
  engine.setMode(mode);
  const { CTRL } = MODEL_INTERNALS;
  const left = new Float32Array(CTRL), right = new Float32Array(CTRL);
  const auto = cfg.engine.drive && cfg.engine.drive.type === 'auto2';
  const gear = auto ? 1 : (cfg.engine.ratios?.length || 5);
  const speed = auto ? autoSpeedMps(cfg, engine.limiterRpm) : 42;
  return (offset, cut) => {
    // At top speed the mean can stay below the limit while the audio crank
    // briefly overshoots it. Sample exactly one limiter decision per render.
    engine.setControls(engine.limiterRpm - 200, 1, 1, gear, 1, speed, true, cut);
    engine.w = (engine.limiterRpm + offset) * Math.PI / 30;
    engine.render(left, right, 0, CTRL);
    assert.equal(engine.stats.nan, 0);
    return engine.limitCut;
  };
}

for (const { id } of BIKES) {
  if (SPECS[id]?.engine?.spark_cut === false) {
    test(`${id} magneto two-stroke has no ignition cut at high rpm`, () => {
      const cfg = compileConfig(id, SPECS[id]);
      const engine = createEngine(48000, 3, cfg);
      engine.configure(cfg);
      engine.setMode('follow');
      // Auto2 has N/D only: test in D at the road speed its top ratio gives.
      // The magneto A35 has no cut above its nominal 8,500 rpm display guide.
      const auto = cfg.engine.drive && cfg.engine.drive.type === 'auto2';
      const rpm = auto ? Math.max(8000, cfg.engine.limiter + 500) : 8000;
      const gear = auto ? 1 : 4;
      const speed = auto ? autoSpeedMps(cfg, rpm) : 4;
      engine.w = rpm * Math.PI / 30; // above the nominal shift/limiter guide
      engine.primeCylinder();
      engine.event({ type: 'warm', value: 1 });
      engine.cycleLog = [];
      const left = new Float32Array(512), right = new Float32Array(512);
      for (let i = 0; i < 100; i++) {
        engine.setControls(rpm, 1, 1, gear, 1, speed, true, false);
        engine.w = rpm * Math.PI / 30;
        engine.render(left, right, 0, 512);
        assert.equal(engine.limitCut, false, 'two-stroke magneto must not be ignition-cut limited');
      }
      assert.equal(engine.stats.nan, 0);
      assert.equal(engine.limType, 'none', 'magneto ignition must have no limiter type');
      assert.equal(engine.stats.floatSkips, 0, 'no ignition skips just above the shift guide');
      const cycles = engine.cycleLog.filter((c) => c.t > 0.1);
      assert.ok(cycles.length > 20, 'expected high-rpm cycles to run');
      assert.ok(cycles.filter((c) => c.fired).length >= cycles.length * 0.9, 'cycles keep firing above the shift guide');
    });
    continue;
  }

  const cfg = compileConfig(id, SPECS[id]);
  const engine = createEngine(48000, 3, cfg);
  engine.configure(cfg);
  if (engine.isMulti) {
    // MultiEngine (the SM 610's graph exhaust/intake path): follow mode follows the commanded cut, keeps a fresh
    // audio-crank overshoot above the limiter cut, and releases immediately once below it (unlike free mode's band).
    test(`${id} follows the simulator's ignition cut and releases below the limiter`, () => {
      const cut = probe(id, 'follow');
      assert.equal(cut(-200, true), true, 'missed a commanded cut');
      assert.equal(cut(40, false), true, 'crank overshoot above the limiter must stay cut');
      assert.equal(cut(-200, false), false, 'cut persisted after release below the limiter');
      assert.equal(cut(40, false), true, 'fresh overshoot above the limiter must cut again');
      assert.equal(cut(-200, false), false, 'released after the overshoot cut');
    });
  } else {
    test(`${id} follows the simulator's ignition cut through crank overshoot`, () => {
      const cut = probe(id, 'follow');
      assert.equal(cut(40, false), false, 'overshoot added a cut');
      assert.equal(cut(-200, true), true, 'missed a commanded cut');
      assert.equal(cut(40, false), false, 'cut persisted after release');
    });
  }

  if (id === 'sm610') {
    test('sm610 uses the physical MultiEngine EFI fuel+spark limiter at 8500 rpm', () => {
      assert.equal(engine.isMulti, true, 'SM 610 uses the graph exhaust/intake MultiEngine path');
      assert.equal(engine.kind, undefined, 'four-stroke, not 2T');
      assert.equal(cfg.engine.id, 'sm610');
      assert.equal(engine.limiterRpm, 8500);
      assert.equal(engine.limFuel, true, 'EFI limiter must cut fuel together with spark');
      assert.equal(engine.efi, true);
      // A cut cycle has no spark and no trapped burnable charge (fuel cut), so it only pumps air.
      engine.setMode('free');
      engine.setControls(8501 + 100, 1, 1, 6, 1, 42, true, false);
      engine.w = (engine.limiterRpm + 1) * Math.PI / 30;
      engine.primeCylinder();
      engine.event({ type: 'warm', value: 1 });
      const left = new Float32Array(512), right = new Float32Array(512);
      engine.limitCut = false;
      engine.render(left, right, 0, MODEL_INTERNALS.CTRL);
      assert.equal(engine.limitCut, true, 'above 8500 rpm the limiter cuts');
      assert.equal(engine.cspark[0], 0, 'cut cycle has no ignition spark');
      assert.equal(engine.cmFuelUnb[0], 0, 'EFI cut cycle injects no fuel');
      assert.equal(engine.stats.nan, 0);
    });
  }

  test(`${id} free-running limiter has a 180 rpm reset band`, () => {
    const cut = probe(id, 'free');
    assert.equal(cut(-1, false), false);
    assert.equal(cut(1, false), true);
    assert.equal(cut(-179, false), true);
    assert.equal(cut(-181, false), false);
    assert.equal(cut(-1, false), false);
  });
}
