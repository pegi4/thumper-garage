// Synthetic offline tests for tools/startup-transients.mjs. No recordings are read or copied.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyseCapture, analyseDirectories, formatSummary } from './startup-transients.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANALYSER = path.join(ROOT, 'tools', 'startup-transients.mjs');
const FS = 48000;
const tempRoot = mkdtempSync(path.join(tmpdir(), 'startup-transients-test-'));
let passed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log('PASS', name); }
  catch (e) { console.error('FAIL', name); throw e; }
};

function noise(n, seed = 123456789) {
  const x = new Float32Array(n);
  let s = seed >>> 0;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    x[i] = ((s / 0xffffffff) - 0.5) * 2e-5;
  }
  return x;
}

function baseCase({ markShift = 0, startsShift = 0, framesShift = 0 } = {}) {
  const n = Math.round(0.5 * FS);
  const starts0 = 4096 + startsShift;
  const markAbs = 8192 + markShift;
  const impulseFile = 4096 + Math.round(0.18 * FS);
  const left = noise(n, 11), right = noise(n, 29);
  left[impulseFile] += 0.8;
  right[impulseFile + 18] += 0.6;
  const frames = [];
  const frameOrigin = 8192;
  for (let i = frameOrigin - 4800; i <= frameOrigin + Math.round(0.45 * FS); i += 768) {
    frames.push({
      i: i + framesShift,
      rpm: 500 + Math.max(0, (i - frameOrigin) / FS) * 2000,
      starter: i < frameOrigin + 0.15 * FS ? 1 : 0,
      throttle: 0, decomp: 0, afterfires: 0, cut: 0, spark: 0, cylinders: 1, tier: 0, duty: 0,
    });
  }
  const telemetry = {
    rate: FS,
    starts: [starts0],
    gaps: 0,
    marks: [
      { label: 'start', i: markAbs },
      { label: 'idle', i: markAbs + Math.round(0.4 * FS) },
    ],
    frames,
    firing: [0],
    exhaust: 'synthetic', listener: 'exhaust',
  };
  return { telemetry, left, right, impulseFile, markAbs, starts0 };
}

function writeCase(name, { telemetry, left, right }) {
  const dir = path.join(tempRoot, name);
  mkdirSync(dir, { recursive: true });
  if (telemetry !== undefined) {
    writeFileSync(path.join(dir, 'telemetry.json'),
      typeof telemetry === 'string' ? telemetry : JSON.stringify(telemetry));
  }
  if (left) writeFileSync(path.join(dir, 'left.f32'), Buffer.from(left.buffer, left.byteOffset, left.byteLength));
  if (right) writeFileSync(path.join(dir, 'right.f32'), Buffer.from(right.buffer, right.byteOffset, right.byteLength));
  return dir;
}

function onsetCase() {
  const n = Math.round(0.5 * FS);
  const starts0 = 4096, markAbs = 8192, startFile = Math.round(markAbs - starts0 + 0.2 * FS);
  const left = noise(n, 101), right = noise(n, 202);
  for (let j = startFile; j < startFile + Math.round(0.06 * FS); j++) {
    const amp = j < startFile + 144 ? 0.20 : 0.14;
    const v = amp * Math.sin(2 * Math.PI * 6000 * (j - startFile) / FS);
    left[j] += v;
    right[j + 12] += v * 0.8;
  }
  const frames = [];
  for (let i = markAbs - 4800; i <= markAbs + Math.round(0.45 * FS); i += 768) {
    frames.push({
      i, rpm: 400 + Math.max(0, (i - markAbs) / FS) * 2500,
      starter: i < markAbs + 0.18 * FS ? 1 : 0,
      throttle: 0, decomp: 0, afterfires: 0, cut: 0, spark: 0, cylinders: 1, tier: 0, duty: 0,
    });
  }
  return {
    telemetry: {
      rate: FS, starts: [starts0], gaps: 0, firing: [0],
      marks: [{ label: 'start', i: markAbs }, { label: 'idle', i: markAbs + Math.round(0.4 * FS) }],
      frames,
    },
    left, right,
  };
}

try {
  test('isolated impulse: timestamp, telemetry, stereo delay and HF comparison', () => {
    const c = baseCase();
    const dir = writeCase('impulse', c);
    const r = analyseCapture(dir);
    assert.equal(r.ok, true);
    assert.equal(r.rate, FS);
    assert.equal(r.timeOrigin.source, 'marks[0].i');
    assert.equal(r.warnings.length, 0);
    assert.equal(r.transients.length, 1);
    const t = r.transients[0];
    assert.equal(t.shape.classification, 'isolated-sample-impulse');
    assert.ok(Math.abs(t.audio.fileSampleIndex - c.impulseFile) <= 2, 'peak lands on or next to the impulse sample');
    assert.ok(Math.abs(t.audio.absoluteFrame - (c.starts0 + c.impulseFile)) <= 2);
    assert.ok(Math.abs(t.audio.secondsFromOrigin - 0.18) < 0.001, 'audio timestamp should be 0.18 s from user action');
    assert.equal(t.audio.relativeToUserAction, true);
    assert.equal(t.stereo.rightMinusLeftSamples, 18, 'right channel delayed by 18 samples');
    assert.ok(Math.abs(t.stereo.rightMinusLeftMs - 18 / FS * 1000) < 1e-3);
    assert.ok(t.stereo.correlation > 0.9);
    assert.ok(t.shape.coreEnergyFraction > 0.5);
    assert.ok(t.shape.stepRatio >= 6);
    assert.ok(t.hfVsPackets.vsPrecedingDb > 20, 'impulse should stand above preceding packet');
    assert.ok(t.hfVsPackets.vsFollowingDb > 20, 'impulse should stand above following packet');
    assert.equal(t.telemetry.available, true);
    const expectedRpm = 500 + 0.18 * 2000;
    assert.ok(Math.abs(t.telemetry.rpm - expectedRpm) < 100, 'rpm should be interpolated near the event');
    assert.ok(t.telemetry.nearestFrameDistanceMs <= 8.5, 'nearest telemetry frame within half frame spacing');
    assert.ok(t.telemetry.timeOffsetFromEventMs != null);
    assert.deepEqual(t.telemetry.bracketFrames.length, 2);
  });

  test('rising engine onset is not classified as an isolated sample impulse', () => {
    const dir = writeCase('onset', onsetCase());
    const r = analyseCapture(dir);
    assert.equal(r.ok, true);
    assert.ok(r.transients.length >= 1, 'onset should produce at least one transient');
    const onset = r.transients.find(t => Math.abs(t.audio.secondsFromOrigin - 0.2) < 0.03);
    assert.ok(onset, 'expected a transient near the onset');
    assert.equal(onset.shape.classification, 'rising-engine-onset');
    assert.equal(onset.shape.isolatedSampleImpulseShape, false);
    assert.equal(onset.shape.sustainedRise, true);
    assert.ok(onset.shape.effectiveWidthSamples > 16);
    assert.ok(onset.hfVsPackets.vsPrecedingDb != null && onset.hfVsPackets.vsPrecedingDb > 10);
  });

  test('offset timing: mark shift and starts shift map audio, telemetry and seconds consistently', () => {
    const base = baseCase();
    const baseDir = writeCase('offset-base', base);
    const baseR = analyseCapture(baseDir);
    const baseT = baseR.transients[0];

    const markShift = 2400;
    const markCase = baseCase({ markShift });
    const markDir = writeCase('offset-mark', markCase);
    const markT = analyseCapture(markDir).transients[0];
    assert.equal(markT.audio.absoluteFrame, baseT.audio.absoluteFrame);
    assert.ok(Math.abs((baseT.audio.secondsFromOrigin - markT.audio.secondsFromOrigin) - markShift / FS) < 1e-5);
    assert.ok(Math.abs(markT.telemetry.rpm - baseT.telemetry.rpm) < 1e-3, 'same absolute frame gives same telemetry');

    const startsShift = 1000;
    const startsCase = baseCase({ startsShift, markShift: startsShift });
    const startsDir = writeCase('offset-starts', startsCase);
    const startsT = analyseCapture(startsDir).transients[0];
    assert.equal(startsT.audio.absoluteFrame, baseT.audio.absoluteFrame + startsShift);
    assert.ok(Math.abs(startsT.audio.secondsFromOrigin - baseT.audio.secondsFromOrigin) < 1e-6,
      'shifting starts and marks together preserves seconds from user action');
    const expectedShiftedRpm = 500 + ((baseT.audio.absoluteFrame + startsShift - base.telemetry.marks[0].i) / FS) * 2000;
    assert.ok(Math.abs(startsT.telemetry.rpm - expectedShiftedRpm) < 100,
      'telemetry follows the shifted absolute frame');
    assert.ok(startsT.telemetry.rpm > baseT.telemetry.rpm + 20);
  });

  test('missing data: missing telemetry, partial stereo, malformed files and unusable captures', () => {
    const c = baseCase();
    const noTelemetryDir = writeCase('missing-telemetry', { left: c.left, right: c.right });
    const noTelemetry = analyseCapture(noTelemetryDir);
    assert.equal(noTelemetry.ok, true);
    assert.ok(noTelemetry.warnings.some(w => w === 'telemetry-missing'));
    assert.ok(noTelemetry.warnings.some(w => w.includes('starts-missing')));
    assert.equal(noTelemetry.timeOrigin.source, 'file-start');
    assert.equal(noTelemetry.transients.length, 1);
    assert.equal(noTelemetry.transients[0].telemetry.available, false);
    assert.equal(noTelemetry.transients[0].telemetry.rpm, null);
    assert.equal(noTelemetry.transients[0].stereo.rightMinusLeftSamples, 18);

    const partialTelemetry = { ...c.telemetry, frames: [], marks: undefined };
    const partialDir = writeCase('missing-right-frames', { telemetry: partialTelemetry, left: c.left });
    const partial = analyseCapture(partialDir);
    assert.equal(partial.ok, true);
    assert.ok(partial.warnings.includes('right-missing'));
    assert.ok(partial.warnings.includes('telemetry-frames-missing'));
    assert.ok(partial.warnings.includes('telemetry-marks-missing'));
    assert.equal(partial.transients.length, 1);
    assert.equal(partial.transients[0].stereo.rightMinusLeftSamples, null);
    assert.match(partial.transients[0].stereo.note, /right channel missing/);
    assert.equal(partial.transients[0].telemetry.available, false);

    const malformedDir = writeCase('malformed-telemetry', { telemetry: '{not json', left: c.left, right: c.right });
    const malformed = analyseCapture(malformedDir);
    assert.equal(malformed.ok, true);
    assert.ok(malformed.warnings.some(w => w.startsWith('telemetry-unreadable')));
    assert.equal(malformed.transients.length, 1);

    const emptyDir = path.join(tempRoot, 'empty');
    mkdirSync(emptyDir);
    const empty = analyseCapture(emptyDir);
    assert.equal(empty.ok, false);
    assert.equal(empty.error, 'no-readable-audio');
    assert.ok(empty.warnings.includes('telemetry-missing'));
    assert.deepEqual(empty.transients, []);
  });

  test('compare the entire preceding period and keep counters discrete', () => {
    const c = baseCase();
    c.left[c.impulseFile - 1440] += .35;
    c.right[c.impulseFile - 1440 + 18] += .25;
    for (const f of c.telemetry.frames) f.afterfires = Number(f.i > c.starts0 + c.impulseFile);
    const data = analyseCapture(writeCase('compare-packets', c));
    const event = data.transients.find(t => Math.abs(t.audio.fileSampleIndex - c.impulseFile) < 3);
    assert.equal(event.hfVsPackets.precedingOffsetMs, -30);
    assert.ok(Number.isInteger(event.telemetry.afterfires));
    assert.ok(event.hfVsPackets.vsPrecedingDb > 6 && event.hfVsPackets.vsPrecedingDb < 9);
  });

  test('warn about reported gaps and reject incorrect timestamp alignment', () => {
    const c = baseCase();
    c.telemetry.gaps = 4;
    const flagged = analyseCapture(writeCase('flagged', c));
    assert.ok(flagged.warnings.includes('capture-reported-gaps:4'));
    c.telemetry.starts.push(c.starts0 + c.left.length / 2 + 128);
    const broken = analyseCapture(writeCase('discontinuous', c));
    assert.equal(broken.ok, false);
    assert.equal(broken.error, 'non-contiguous-capture-blocks');
    assert.deepEqual(broken.transients, []);
  });

  test('CLI prints compact summary and traceable JSON', () => {
    const dir = writeCase('cli-impulse', baseCase());
    const jsonText = execFileSync(process.execPath, [ANALYSER, dir, '--json'], { cwd: ROOT, encoding: 'utf8' });
    const report = JSON.parse(jsonText);
    assert.equal(report.schemaVersion, 1);
    assert.equal(report.kind, 'startup-transient-analysis');
    assert.ok(report.units.time && report.units.packetEnergy && report.units.delay);
    assert.equal(report.captures.length, 1);
    assert.equal(report.captures[0].transients[0].shape.classification, 'isolated-sample-impulse');
    const summary = execFileSync(process.execPath, [ANALYSER, dir], { cwd: ROOT, encoding: 'utf8' });
    assert.match(summary, /startup-transients: 1 captures \(1 ok\)/);
    assert.match(summary, /isolated-sample-impulse/);
    assert.match(summary, /R-L \+18 smp/);
    assert.equal(formatSummary(analyseDirectories([dir])).includes('isolated-sample-impulse'), true);
  });

  test('directory report counts failures without throwing', () => {
    const good = writeCase('report-good', baseCase());
    const missing = path.join(tempRoot, 'does-not-exist');
    const report = analyseDirectories([good, missing]);
    assert.equal(report.summary.captures, 2);
    assert.equal(report.summary.capturesOk, 1);
    assert.equal(report.captures[1].ok, false);
    assert.match(formatSummary(report), /FAIL/);
  });

  // A transient build with constant rpm and explicit combustion metadata, so the
  // estimated firing period can be asserted directly.
  function periodBuild({ cycleRevolutions, firing, cylinders = 1, rpm = 1500, rate = 48000 }) {
    const n = Math.round(0.5 * rate);
    const starts0 = 4096, markAbs = 8192;
    const impulseFile = 4096 + Math.round(0.18 * rate);
    const left = noise(n, 7), right = noise(n, 8);
    left[impulseFile] += 0.9;
    right[impulseFile + 5] += 0.7;
    const frames = [];
    for (let i = markAbs - 2400; i <= markAbs + Math.round(0.3 * rate); i += 240) {
      frames.push({
        i, rpm, starter: 0, throttle: 0, decomp: 0, afterfires: 0, cut: 0,
        spark: 0, cylinders, tier: 0, duty: 0,
      });
    }
    const telemetry = {
      rate, starts: [starts0], gaps: 0, firing,
      marks: [{ label: 'start', i: markAbs }, { label: 'idle', i: markAbs + Math.round(0.3 * rate) }],
      frames,
    };
    if (cycleRevolutions != null) telemetry.cycleRevolutions = cycleRevolutions;
    return { telemetry, left, right };
  }
  const periodOf = (name, build) => {
    const r = analyseCapture(writeCase(name, build));
    assert.equal(r.ok, true, name + ' ok');
    assert.equal(r.transients.length, 1, name + ' one transient');
    return { t: r.transients[0], r };
  };

  test('firing cadence: 2-stroke single ~40ms vs 4-stroke single ~80ms at 1500 rpm', () => {
    const twoT = periodOf('cadence-2t', periodBuild({ cycleRevolutions: 1, firing: [0] }));
    const fourT = periodOf('cadence-4t', periodBuild({ cycleRevolutions: 2, firing: [0] }));
    assert.ok(Math.abs(twoT.t.hfVsPackets.estimatedPeriodMs - 40) < 2,
      `2T period ${twoT.t.hfVsPackets.estimatedPeriodMs} ms ~ 40`);
    assert.ok(Math.abs(fourT.t.hfVsPackets.estimatedPeriodMs - 80) < 2,
      `4T period ${fourT.t.hfVsPackets.estimatedPeriodMs} ms ~ 80`);
    assert.ok(fourT.t.hfVsPackets.estimatedPeriodMs > twoT.t.hfVsPackets.estimatedPeriodMs * 1.9,
      '4T period should be ~2x the 2T period');
    assert.equal(twoT.t.hfVsPackets.firingInfo.firingsPerCycle, 1);
    assert.equal(twoT.t.hfVsPackets.firingInfo.cycleRevolutions, 1);
    assert.equal(fourT.t.hfVsPackets.firingInfo.cycleRevolutions, 2);
    assert.equal(twoT.t.hfVsPackets.firingInfo.spacing, 'single');
    assert.equal(fourT.r.warnings.length, 0);
  });

  test('legacy capture without cycleRevolutions keeps the old four-stroke default (not 40ms)', () => {
    const legacy = periodOf('cadence-legacy', periodBuild({ firing: [0] }));
    assert.ok(Math.abs(legacy.t.hfVsPackets.estimatedPeriodMs - 80) < 2,
      `legacy default period ${legacy.t.hfVsPackets.estimatedPeriodMs} ms ~ 80 (four-stroke)`);
    assert.equal(legacy.t.hfVsPackets.firingInfo.cycleRevolutionsSource, 'default-2');
  });

  test('multicylinder cadence at both cycle rates: evenly spaced, shorter firing period', () => {
    const four = periodOf('cadence-mc4t', periodBuild({ cycleRevolutions: 2, firing: [0, 180, 360, 540], cylinders: 4 }));
    assert.ok(Math.abs(four.t.hfVsPackets.estimatedPeriodMs - 20) < 2,
      `4-cyl 4T period ${four.t.hfVsPackets.estimatedPeriodMs} ms ~ 20`);
    assert.equal(four.t.hfVsPackets.firingInfo.firingsPerCycle, 4);
    assert.equal(four.t.hfVsPackets.firingInfo.spacing, 'even');
    assert.equal(four.t.hfVsPackets.firingInfo.uniformGapDegrees, 180);

    const two = periodOf('cadence-mc2t', periodBuild({ cycleRevolutions: 1, firing: [0, 180], cylinders: 2 }));
    assert.ok(Math.abs(two.t.hfVsPackets.estimatedPeriodMs - 20) < 2,
      `2-cyl 2T period ${two.t.hfVsPackets.estimatedPeriodMs} ms ~ 20`);
    assert.equal(two.t.hfVsPackets.firingInfo.firingsPerCycle, 2);
    assert.equal(two.t.hfVsPackets.firingInfo.cycleRevolutions, 1);
  });

  test('unevenly spaced firing is reported with a representative (mean) period', () => {
    const unc = periodOf('cadence-uneven', periodBuild({ cycleRevolutions: 2, firing: [0, 90, 360, 450], cylinders: 4 }));
    assert.equal(unc.t.hfVsPackets.firingInfo.spacing, 'uneven');
    assert.match(unc.t.hfVsPackets.method, /unevenly spaced/);
    assert.match(unc.t.hfVsPackets.method, /representative period/);
    // Representative period is still the mean firing gap ~ cycle revs / firings.
    assert.ok(Math.abs(unc.t.hfVsPackets.firingInfo.representativeFiringPeriodMs - 20) < 2);
  });

  test('reject invalid combustion metadata without throwing, and keep legacy period', () => {
    for (const badCycle of [0, -1, 1.5, 3, true, '1', 'x']) {
      const r = analyseCapture(writeCase('bad-cycle-' + String(badCycle), periodBuild({ cycleRevolutions: badCycle, firing: [0] })));
      assert.equal(r.ok, true);
      assert.ok(r.warnings.includes('invalid-cycle-revolutions'), 'bad cycle ' + badCycle + ' flagged');
      assert.ok(Math.abs(r.transients[0].hfVsPackets.estimatedPeriodMs - 80) < 2,
        'fallback to default four-stroke period');
    }
    for (const badFiring of [[], ['a'], [-20], [361], [null], 'not-an-array']) {
      const r = analyseCapture(writeCase('bad-firing-' + badFiring.length, periodBuild({ cycleRevolutions: 1, firing: badFiring, cylinders: 1 })));
      assert.equal(r.ok, true);
      assert.ok(r.warnings.includes('invalid-firing-metadata'), 'bad firing flagged');
    }
  });

  test('two-stroke and four-stroke periods survive both capture rates without a firing list', () => {
    for (const rate of [44100, 48000]) for (const revs of [1, 2]) {
      const row = periodOf('cadence-' + rate + '-' + revs, periodBuild({ cycleRevolutions: revs, rate }));
      assert.equal(row.t.hfVsPackets.estimatedPeriodMs, 40 * revs);
    }
  });

  test('deterministic repeatability', () => {
    const dir = writeCase('repeat', baseCase());
    const a = analyseCapture(dir);
    const b = analyseCapture(dir);
    assert.deepEqual(a, b);
  });

  console.log(`PASS ${passed} synthetic tests`);
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}
