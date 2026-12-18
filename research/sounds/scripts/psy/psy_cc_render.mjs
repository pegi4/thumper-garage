// Render the physical model at the operating point of each freely licensed calibration proxy recording
// (tools/engine-lab.calibrate.mjs PROXIES: same exhaust, listener, recorder high-pass and rpm = 120 x f0 of the
// analysed segment), for the psychoacoustic table (research/sounds/PSY-METRICS.md).  src/** is imported read-only.
//   node research/sounds/scripts/psy/psy_cc_render.mjs <outDir>
// Writes <outDir>/<bike>__<slug>.wav (16-bit stereo, peak-normalised by renderAt) and <outDir>/cc-renders.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROXIES, renderAt } from '../../../../tools/engine-lab.calibrate.mjs';
import { writeWav } from '../../../../tools/engine-lab-render.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'build/psy/cc-renders'));
fs.mkdirSync(outDir, { recursive: true });
const recs = JSON.parse(fs.readFileSync(path.join(root, 'research/sounds/RECORDINGS.json'), 'utf8'));
const res = [];
for (const [bike, list] of Object.entries(PROXIES)) {
  for (const p of list) {
    const an = JSON.parse(fs.readFileSync(path.join(root, 'research/sounds/analysis', `${p.slug}.json`), 'utf8'));
    const seg = an.segments.find((s) => s.name === p.seg) || an.segments.find((s) => s.name.includes(p.seg.split('+')[0])) || an.segments[0];
    const rec = recs.find((r) => r.slug === p.slug);
    const rpm = Math.round(seg.f0Hz * 120);
    const t0 = Date.now();
    const x = renderAt(bike, p.ex, p.listener, rpm, { seed: 11, dur: 5, hp: p.hp });
    const file = path.join(outDir, `${bike}__${p.slug}.wav`);
    writeWav(file, x.L, x.R, 48000);
    res.push({ bike, slug: p.slug, licence: rec && rec.licence, recFile: rec && path.join('research/sounds', rec.file),
      recT0: seg.t0, recT1: seg.t1, recF0: seg.f0Hz, rpm, ex: p.ex, listener: p.listener, hp: p.hp,
      file: path.relative(root, file), meanRpm: Math.round(x.meanRpm), settleS: x.settleS, ms: Date.now() - t0 });
    console.log(bike, p.slug, rpm, Math.round(x.meanRpm), Date.now() - t0, 'ms');
  }
}
fs.writeFileSync(path.join(outDir, 'cc-renders.json'), JSON.stringify(res, null, 1));
