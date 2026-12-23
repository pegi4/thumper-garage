// node base-grid.mjs out.f32 N half — the valley's own height function (no mountains) for the mountain bake.
import fs from 'node:fs';
import { World } from '../../../src/sim/world.js';
const [out, N, half] = [process.argv[2], +process.argv[3], +process.argv[4]];
const w = new World({ seed: 7, quality: 'low' }), a = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) a[j * N + i] = w.valley((i + 0.5) / N * 2 * half - half, (j + 0.5) / N * 2 * half - half);
fs.writeFileSync(out, a);
