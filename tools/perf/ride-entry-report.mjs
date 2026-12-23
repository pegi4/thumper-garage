// Summarise the interleaved first-entry samples produced by PROFILE=1.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const runs = JSON.parse(readFileSync(process.argv[2] || 'build/ride-entry/timings.json'));
const groups = new Map();
for (const { bike, quality, cpu, name, times: [row] } of runs) {
  const key = [bike, quality, cpu + '×', name].join(' ');
  const p = row.profile, m = p.marks, textures = p.jobs['world-textures'];
  const first = p.first.after, packed = p.distant;
  const samples = groups.get(key) || [];
  groups.set(key, samples);
  const gaps = [];
  let elapsed = 0;
  for (const [i, gap] of p.gaps.entries()) {
    gaps.push({ gap, start: elapsed, render: p.renderMs[i+1] });
    elapsed += gap;
    if (elapsed >= 5000) break;
  }
  assert.ok(elapsed >= 5000, 'Incomplete entry sample');
  const slow = gaps.filter(e => e.gap > 50);
  samples.push({
    frame: row.frame, moving: row.moving, max: Math.max(...gaps.map(e => e.gap)),
    p95: gaps.map(e => e.gap).sort((a,b) => a-b)[Math.floor(gaps.length * .95)],
    slow: slow.length, early: slow.filter(e => e.start < 1000).length,
    render: slow.filter(e => e.render > 50).length,
    outside: slow.filter(e => e.gap - e.render > 50).length,
    worldStart: row.worldStart, world: row.buildMs, terrain: p.jobs.ground?.duration, wait: row.build.groundWait,
    assembly: row.buildMs - row.build.groundWait,
    outfit: m.outfitReady - m.outfit, dress: m.dressed - m.dress,
    decode: textures.decode, misc: textures.total - textures.decode, upload: first.upload,
    compile: row.compile, warm: row.warmUp, batch: m.batched - m.batch,
    collect: m.collected - m.collect, pack: p.jobs['ride-prep']?.duration,
    programs: first.programs, links: first.links, uploads: first.textures, bytes: first.bytes,
    draws: p.first.calls, worldBytes: p.worldBytes,
    packedMs: packed && packed.end - packed.start, packedDraws: packed?.calls,
    packedBytes: packed && packed.after.bufferBytes - packed.before.bufferBytes,
    packedLinks: packed && packed.after.links - packed.before.links,
    lateLinks: p.last.after.links - p.first.before.links,
  });
}
function range(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return '—';
  const rounded = sorted.map(Math.round);
  const mid = Math.floor(sorted.length / 2);
  const median = Math.round((sorted[mid] + sorted[sorted.length - 1 - mid]) / 2);
  return rounded[0] === rounded.at(-1) ? String(median) : median + ' [' + rounded[0] + '–' + rounded.at(-1) + ']';
}
function table(title, fields) {
  console.log('\n## ' + title + '\n');
  console.log('| Build | n | ' + fields.join(' | ') + ' |');
  console.log('|' + ' --- |'.repeat(fields.length + 2));
  for (const [key, samples] of groups) {
    console.log('| ' + [key, samples.length, ...fields.map(f => range(samples.map(s => s[f])))].join(' | ') + ' |');
  }
}
console.log('# Ride entry\n\nMedian [min–max], rounded to milliseconds or whole counts. A single value indicates no spread after rounding.\n');
console.log(runs[0].gpu);
table('Tap to first frame, motion and five seconds of rendered intervals', ['frame','moving','p95','max','slow','early','render','outside']);
console.log('\nSlow counts intervals above 50 ms, early counts those starting in the first second. Render and outside count intervals with more than 50 ms inside the ending render or before that render, respectively. These categories may overlap or leave mixed intervals unclassified.');
table('World and rider', ['worldStart','world','terrain','wait','assembly','outfit','dress']);
console.log('\nWorld starts at camera lock. World duration covers buildStages. Terrain spans worker creation to message delivery. Wait is its blocking portion during buildStages. Assembly includes all other stages and yields. Outfit spans the module request to decode completion, including main-thread scheduling. Dress measures the Rider constructor.');
table('Textures, shaders and bike preparation', ['decode','misc','upload','compile','warm','batch','collect','pack']);
console.log('\nDecode includes local photo fetches. Slopes run in the texture worker. Upload sums texture and mipmap WebGL calls through the first active frame. Compile covers the explicit scene precompile. Warm includes compile and the explicit loading draws. Batch covers the original mesh batching step. Collect and pack cover input collection and the distant worker through final message delivery. Overlapping times do not add.');
table('Counts through the first active frame', ['programs','links','uploads','bytes','draws','worldBytes']);
console.log('\nPrograms are resident. Links and texture uploads accumulate from the ready garage. Bytes count upload payload, excluding generated mips. Draws count the first active render. World bytes estimate texture storage including mipmaps, banner and trail mask, excluding render targets.');
table('First active packed render and late shader work', ['packedMs','packedDraws','packedBytes','packedLinks','lateLinks']);
console.log('\nPacked bytes count new geometry buffer allocations in that draw. Late links include the first active render. High uses the full model throughout.');
