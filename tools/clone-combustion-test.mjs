// A phase clone must respect the master's cycle-to-cycle variation (CCV).
import assert from 'node:assert/strict';
import { createEngine } from '../src/audio/physical/multicyl.js';
import { compileConfig } from '../src/audio/physical/config.js';

for (const [bike, quality] of [['fz6', 'low'], ['fz6', 'verylow'], ['f900xr', 'verylow']]) {
  const cfg = compileConfig(bike);
  const engine = createEngine(48000, 7, cfg);
  engine.configure(cfg);
  engine.setQuality(quality);
  engine.setMode('follow');
  engine.w = 3000 * Math.PI / 30;
  engine.primeCylinder();
  engine.event({ type: 'warm', value: 1 });
  const left = new Float32Array(128), right = new Float32Array(128);
  const spark = engine._cloneSpark;
  let count, varied;
  engine._cloneSpark = function(i) {
    spark.call(this, i);
    count++;
    const difference = Math.abs(this.cGain[i] - (1 + this.tVE[i]));
    if (difference > 1e-8) varied++;
    if (this.cSigK[this.cMaster[i]] === 0)
      assert.equal(difference, 0, 'zero kernel deviation must retain the static cylinder trim');
  };
  for (const ccv of [0, 1, 0]) {
    engine.setPhysics({ ccv, trimScale: 1 });
    count = varied = 0;
    for (let i = 0; i < 24000; i += 128) {
      engine.setControls(3000, .6, .7, 3, 1, 10, 1, 0);
      engine.render(left, right, 0, left.length);
      assert.ok(left.every(Number.isFinite) && right.every(Number.isFinite));
    }
    assert.ok(count > 5, 'exercise actual cloned firings');
    assert.equal(varied > 0, ccv > 0, bike + ' ' + quality + ' CCV ' + ccv);
  }
  console.log(bike, quality, 'respects zero, enabled and disabled variation');
}
