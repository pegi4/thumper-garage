// Compile a complete PhysicalEngine configuration (engine + exhaust network + intake network + listener)
// from a bike id. Shared by index.js (browser), tools/engine-lab-render.mjs and tools/engine-lab-test.mjs.
import { engineFor } from './bikes.js';
import { buildExhaust, buildIntake, exhaustOptions, intakeOptions } from '../exhausts.js';

export function compileConfig(bikeId, specs, { exhaust, intake, knobs, listener } = {}) {
  const engine = engineFor(bikeId, specs);
  const exId = exhaust || `${engine.id}-stock`;
  const ex = buildExhaust(engine, exId, knobs || {});
  const ins = intakeOptions(engine.id);
  const inId = intake && ins.some((i) => i.id === intake) ? intake : ins[0] && ins[0].id;
  return { engine, exhaust: ex, intake: buildIntake(engine, inId), listener: listener || 'rear' };
}

export { exhaustOptions, intakeOptions };
