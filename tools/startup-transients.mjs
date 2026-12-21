#!/usr/bin/env node
// Offline startup-transient analyser for saved stereo captures (telemetry.json + left.f32 + right.f32).
// Read-only: does not alter the capture or any detector. See research/sounds/STARTUP-VALVE.md.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import path from 'node:path';
import { biquadHP } from './artifact-detect.mjs';

const SCHEMA_VERSION = 1;
const DEFAULTS = {
  packetMs: 3,
  hpHz: 3000,
  prominenceDb: 12,
  minHfDb: -60,
  minSeparationMs: 12,
  baselineMs: 120,
  guardPackets: 2,
  delaySearchMs: 4,
  maxDelayMs: 3,
  stepWindowMs: 50,
  impulseCoreFraction: 0.5,
  impulseMaxWidthSamples: 16,
  stepRatioThreshold: 6,
  isolationDb: 10,
  riseDb: 6,
  riseMaxDropDb: 10,
  windowStartS: null,
  windowEndS: null,
};

export const UNITS = {
  time: 's',
  timeOrigin: 'marks[0].i (first user mark) when present; otherwise starts[0] or file start',
  audioMapping: 'file sample k maps to absolute frame starts[0] + k',
  packetEnergy: 'dBFS = 10*log10(mean(hp^2) + 1e-20), 3 ms non-overlapping packets of the >3 kHz high-passed signal',
  delay: 'samples; positive means the right channel lags the left channel',
  telemetry: 'linearly interpolated (continuous fields) or nearest-frame (discrete fields) at the transient absolute frame',
  rpm: 'rev/min',
  combustionCadence: 'cycleRevolutions * 360 degrees per full cycle / firings per cycle; the mean crank angle (and mean time at rpm) between consecutive firings. Representative period when the firing angles are unevenly spaced.',
};

const median = values => {
  if (!values.length) return null;
  const s = Float64Array.from(values).sort();
  return s[s.length >> 1];
};
const round = (v, digits = 3) => (v == null || !Number.isFinite(v) ? null : +v.toFixed(digits));
const db10 = x => 10 * Math.log10(x + 1e-20);
const finite = Number.isFinite;

function readFloat32(file) {
  const buf = readFileSync(file);
  if (buf.byteOffset % 4 === 0 && buf.length % 4 === 0) {
    return new Float32Array(buf.buffer, buf.byteOffset, buf.length >> 2);
  }
  const copy = new Uint8Array(buf.length - (buf.length % 4));
  copy.set(buf.subarray(0, copy.length));
  return new Float32Array(copy.buffer);
}

/** Build a telemetry interpolator. Missing or malformed telemetry yields null fields, never a throw. */
function buildTelemetry(telemetry, rate) {
  const warnings = [];
  const frames = Array.isArray(telemetry?.frames)
    ? telemetry.frames.filter(f => f && finite(f.i)).sort((a, b) => a.i - b.i)
    : [];
  if (!frames.length) warnings.push('telemetry-frames-missing');
  const continuous = ['rpm', 'throttle', 'omega', 'target', 'duty'];
  const discrete = ['starter', 'decomp', 'afterfires', 'cut', 'spark', 'cylinders', 'tier'];
  const at = absFrame => {
    if (!frames.length) return null;
    let lo = 0, hi = frames.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].i < absFrame) lo = mid + 1; else hi = mid;
    }
    const b = frames[lo], a = frames[Math.max(0, lo - 1)];
    const nearest = Math.abs(absFrame - a.i) <= Math.abs(absFrame - b.i) ? a : b;
    const span = b.i - a.i;
    const u = span > 0 ? Math.max(0, Math.min(1, (absFrame - a.i) / span)) : 0;
    const out = {
      available: true,
      nearestFrameIndex: nearest.i,
      nearestFrameDistanceMs: round(Math.abs(absFrame - nearest.i) / rate * 1000, 3),
      bracketFrames: [a.i, b.i],
      extrapolated: absFrame < frames[0].i || absFrame > frames[frames.length - 1].i,
    };
    for (const key of continuous) {
      const av = a[key], bv = b[key];
      out[key] = finite(av) && finite(bv) ? round(av + (bv - av) * u, 4) : (finite(nearest[key]) ? round(nearest[key], 4) : null);
    }
    for (const key of discrete) {
      const v = nearest[key];
      out[key] = finite(v) ? (Number.isInteger(v) ? v : round(v, 3)) : null;
    }
    return out;
  };
  return { frames, at, warnings };
}

function normaliseWindow(telemetry, starts, rate, sampleCount, options, warnings) {
  const marks = Array.isArray(telemetry?.marks) ? telemetry.marks.filter(m => m && finite(m.i)) : [];
  if (!Array.isArray(telemetry?.marks) || !marks.length) warnings.push('telemetry-marks-missing');
  const fileStartAbs = finite(starts[0]) ? starts[0] : 0;
  const originAbs = marks.length ? marks[0].i : fileStartAbs;
  const originSource = marks.length ? 'marks[0].i' : (finite(telemetry?.starts?.[0]) ? 'starts[0]' : 'file-start');
  const mark = label => marks.find(m => m.label === label);
  const startMark = mark('start'), idleMark = mark('idle');
  let startAbs = originAbs;
  if (options.windowStartS != null) startAbs = originAbs + options.windowStartS * rate;
  else if (startMark && startMark.i >= originAbs) startAbs = startMark.i;
  let endAbs;
  if (options.windowEndS != null) endAbs = originAbs + options.windowEndS * rate;
  else if (idleMark && idleMark.i > startAbs) endAbs = idleMark.i;
  else if (marks[1] && marks[1].i > startAbs) endAbs = marks[1].i;
  else endAbs = startAbs + Math.min(1.0, sampleCount / rate) * rate;
  const fileStartIndex = Math.max(0, Math.floor(startAbs - fileStartAbs));
  const fileEndIndex = Math.min(sampleCount, Math.ceil(endAbs - fileStartAbs));
  return { originAbs, originSource, startAbs, endAbs, fileStartIndex, fileEndIndex, marks };
}

function packetEnergies(hp, P) {
  const n = Math.floor(hp.length / P);
  const e = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let sum = 0;
    const a = k * P, b = a + P;
    for (let j = a; j < b; j++) sum += hp[j] * hp[j];
    e[k] = db10(sum / P);
  }
  return e;
}

// A cycle spans one revolution on Tomos two-strokes and two on the
// four-strokes that predate this metadata. Use the mean gap on uneven twins.
function resolveCombustionMetadata(telemetry, warnings) {
  const raw = telemetry?.cycleRevolutions;
  const explicit = raw === 1 || raw === 2;
  if (raw != null && !explicit) warnings.push('invalid-cycle-revolutions');
  const cycleRevs = explicit ? raw : 2;
  const firing = telemetry?.firing ?? telemetry?.simFiring;
  const valid = Array.isArray(firing) && firing.length > 0 && firing.length <= 16 &&
    firing.every(x => finite(x) && x >= 0 && x < 360 * cycleRevs);
  if (firing != null && !valid) warnings.push('invalid-firing-metadata');
  return { cycleRevs, cycleRevsSource: explicit ? 'cycleRevolutions' : 'default-2',
    firingAngles: valid ? firing : null };
}

function estimatePeriodS(telemetry, absFrame) {
  const { rpm, cylinders } = telemetry.at(absFrame) || {};
  const speed = finite(rpm) && rpm > 50 ? rpm : 1000;
  const { cycleRevs, firingAngles } = telemetry.combustion;
  const firings = firingAngles?.length || (Number.isInteger(cylinders) && cylinders > 0 ? cylinders : 1);
  return Math.max(0.02, Math.min(0.12, 60 / speed * cycleRevs / firings));
}

function localStepRatio(raw, center, fs, stepWindowMs) {
  const half = Math.round(stepWindowMs / 1000 * fs);
  const a = Math.max(2, center - half), b = Math.min(raw.length, center + half);
  const diffs = [];
  for (let j = a - 1; j < b; j++) {
    if (finite(raw[j]) && finite(raw[j - 1])) diffs.push(Math.abs(raw[j] - raw[j - 1]));
  }
  if (!diffs.length) return { ratio: null, maxStep: null, p999: null };
  const sorted = Float64Array.from(diffs).sort();
  const p999 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.999))] || 1e-12;
  let maxStep = 0;
  for (let j = Math.max(1, center - 8); j <= Math.min(raw.length - 1, center + 8); j++) {
    if (!finite(raw[j]) || !finite(raw[j - 1])) continue;
    maxStep = Math.max(maxStep, Math.abs(raw[j] - raw[j - 1]));
  }
  return { ratio: maxStep / p999, maxStep, p999 };
}

function analyseTransient({ k, eMax, hpL, hpR, rawL, rawR, P, fs, starts, originAbs, telemetry, options, captureInfo }) {
  const channels = [];
  if (hpL) channels.push({ name: 'left', hp: hpL, raw: rawL });
  if (hpR) channels.push({ name: 'right', hp: hpR, raw: rawR });
  const packetStart = k * P, packetEnd = (k + 1) * P;
  const searchHalf = Math.round(options.delaySearchMs / 1000 * fs);
  const center = Math.round((packetStart + packetEnd) / 2);
  const searchA = Math.max(0, center - searchHalf), searchB = Math.min(channels[0].hp.length, center + searchHalf);

  // Keep the event timestamp inside its measured packet. The wider search
  // window is only for comparing the delay between the two ears.
  let chosen = null;
  for (const ch of channels) {
    let peak = 0, peakIdx = -1;
    for (let j = packetStart; j < packetEnd; j++) {
      if (finite(ch.hp[j]) && Math.abs(ch.hp[j]) > peak) { peak = Math.abs(ch.hp[j]); peakIdx = j; }
    }
    if (!chosen || peak > chosen.peak) chosen = { ...ch, peak, peakIdx };
  }
  const absPeakFrame = starts[0] + chosen.peakIdx;
  const secondsFromOrigin = (absPeakFrame - originAbs) / fs;

  const nPackets = eMax.length;
  const periodS = estimatePeriodS(telemetry, absPeakFrame);
  const periodPackets = Math.max(2, Math.round(periodS / (P / fs)));
  const eventHfDb = eMax[k];

  // Strongest preceding / following combustion packet within one estimated firing period.
  let preK = -1, postK = -1, preDb = -Infinity, postDb = -Infinity;
  const guard = Math.max(1, options.guardPackets);
  for (let j = Math.max(0, k - periodPackets); j <= k - guard; j++) {
    if (eMax[j] > preDb) { preDb = eMax[j]; preK = j; }
  }
  for (let j = k + guard; j <= Math.min(nPackets - 1, k + periodPackets); j++) {
    if (eMax[j] > postDb) { postDb = eMax[j]; postK = j; }
  }
  // When the guard window leaves no packet (very short files), fall back to the adjacent packet.
  if (preK < 0 && k > 0) { preK = k - 1; preDb = eMax[k - 1]; }
  if (postK < 0 && k + 1 < nPackets) { postK = k + 1; postDb = eMax[k + 1]; }

  const cMeta = telemetry.combustion;
  let firingInfo = null;
  if (cMeta?.firingAngles?.length) {
    const n = cMeta.firingAngles.length;
    const totalDeg = cMeta.cycleRevs * 360;
    const uniformGap = totalDeg / n;
    let spacing = 'single';
    if (n >= 2) {
      const sorted = cMeta.firingAngles.map(Number).sort((a, b) => a - b);
      const gaps = [];
      for (let i = 0; i < n; i++) {
        gaps.push((i === n - 1 ? totalDeg : 0) + sorted[(i + 1) % n] - sorted[i]);
      }
      const maxGap = Math.max(...gaps), minGap = Math.min(...gaps);
      spacing = (maxGap - minGap) / uniformGap > 0.05 ? 'uneven' : 'even';
    }
    firingInfo = {
      firingsPerCycle: n,
      cycleRevolutions: cMeta.cycleRevs,
      cycleRevolutionsSource: cMeta.cycleRevsSource,
      firingCrankDegrees: cMeta.firingAngles.map(v => round(v, 1)),
      spacing,
      uniformGapDegrees: round(uniformGap, 2),
      representativeFiringPeriodMs: round(periodS * 1000, 3),
    };
  }
  const hfVsPackets = {
    method: firingInfo?.spacing === 'uneven'
      ? 'event 3 ms HF packet vs strongest 3 ms HF packet in the preceding / following one firing period (unevenly spaced firing; representative period = mean firing gap)'
      : 'event 3 ms HF packet vs strongest 3 ms HF packet in the preceding / following one firing period',
    estimatedPeriodMs: round(periodS * 1000, 3),
    periodSource: finite(telemetry.at(absPeakFrame)?.rpm) && telemetry.at(absPeakFrame).rpm > 50 ? 'telemetry-rpm-and-firing' : 'fallback-rpm-1000',
    firingInfo,
    precedingDbFS: preK >= 0 ? round(preDb, 2) : null,
    precedingOffsetMs: preK >= 0 ? round(((preK + 0.5) - (k + 0.5)) * P / fs * 1000, 3) : null,
    followingDbFS: postK >= 0 ? round(postDb, 2) : null,
    followingOffsetMs: postK >= 0 ? round(((postK + 0.5) - (k + 0.5)) * P / fs * 1000, 3) : null,
    vsPrecedingDb: preK >= 0 ? round(eventHfDb - preDb, 2) : null,
    vsFollowingDb: postK >= 0 ? round(eventHfDb - postDb, 2) : null,
  };

  // Short HF energy shape on the chosen channel.
  const hp = chosen.hp, raw = chosen.raw, p = chosen.peakIdx;
  const pg = Math.max(1, P >> 1); // half a packet (1.5 ms at 48 kHz)
  let energyWindow = 0, energyCore = 0;
  for (let j = Math.max(0, p - pg); j < Math.min(hp.length, p + pg); j++) {
    const v2 = hp[j] * hp[j];
    energyWindow += v2;
    if (Math.abs(j - p) <= 3) energyCore += v2;
  }
  const coreFraction = energyWindow > 0 ? energyCore / energyWindow : 0;
  let widthSamples = 0;
  for (let j = Math.max(0, p - P); j < Math.min(hp.length, p + P); j++) {
    if (Math.abs(hp[j]) > 0.2 * chosen.peak) widthSamples++;
  }
  const step = localStepRatio(raw, p, fs, options.stepWindowMs);
  const shortPulse = widthSamples <= options.impulseMaxWidthSamples && coreFraction >= options.impulseCoreFraction;
  const sampleImpulseShape = shortPulse && finite(step.ratio) && step.ratio >= options.stepRatioThreshold;

  // Envelope context around the event: neighbours ±1 packet, plus 4-packet median either side.
  const prev1 = k > 0 ? eMax[k - 1] : null;
  const next1 = k + 1 < nPackets ? eMax[k + 1] : null;
  const prev4 = [];
  for (let j = Math.max(0, k - 4); j < k; j++) prev4.push(eMax[j]);
  const next4 = [];
  for (let j = k + 1; j <= Math.min(nPackets - 1, k + 4); j++) next4.push(eMax[j]);
  const prev4Med = median(prev4), next4Med = median(next4);
  const isolatedEnvelope = prev1 != null && next1 != null &&
    Math.max(prev1, next1) <= eventHfDb - options.isolationDb;
  const sustainedRise = prev4Med != null && next4Med != null &&
    next4Med - prev4Med >= options.riseDb && next4Med >= eventHfDb - options.riseMaxDropDb;
  const telemetryAtEvent = telemetry.at(absPeakFrame);
  const telemetryAfter = telemetry.at(absPeakFrame + Math.round(periodS * fs));
  const rpmBefore = telemetryAtEvent?.rpm ?? null;
  const rpmAfter = telemetryAfter?.rpm ?? null;
  const rpmChangeRatio = finite(rpmBefore) && finite(rpmAfter) && Math.abs(rpmBefore) > 1 ? round((rpmAfter - rpmBefore) / Math.abs(rpmBefore), 4) : null;

  let classification = 'combustion-packet';
  if (sampleImpulseShape) classification = 'isolated-sample-impulse';
  else if (sustainedRise) classification = 'rising-engine-onset';
  else if (shortPulse) classification = isolatedEnvelope ? 'isolated-short-pulse' : 'short-pulse-in-train';

  // Left/right delay by normalised cross-correlation in a short window around the event.
  let stereo;
  if (hpL && hpR) {
    const maxLag = Math.min(Math.round(options.maxDelayMs / 1000 * fs), Math.round(options.delaySearchMs / 1000 * fs));
    const lagA = Math.max(0, center - searchHalf), lagB = Math.min(hpL.length, center + searchHalf);
    let best = { correlation: 0, lag: null };
    for (let lag = -maxLag; lag <= maxLag; lag++) {
      let sumLR = 0, sumLL = 0, sumRR = 0;
      for (let j = lagA; j < lagB; j++) {
        const a = hpL[j], b = hpR[j + lag];
        if (!finite(a) || !finite(b)) continue;
        sumLR += a * b; sumLL += a * a; sumRR += b * b;
      }
      if (sumLL <= 0 || sumRR <= 0) continue;
      const corr = sumLR / Math.sqrt(sumLL * sumRR);
      if (Math.abs(corr) > Math.abs(best.correlation)) best = { correlation: corr, lag };
    }
    const peakIdx = hpRef => {
      let pk = 0, pi = -1;
      for (let j = searchA; j < searchB; j++) {
        if (Math.abs(hpRef[j]) > pk) { pk = Math.abs(hpRef[j]); pi = j; }
      }
      return pi;
    };
    const lpi = peakIdx(hpL), rpi = peakIdx(hpR);
    stereo = {
      method: 'normalised cross-correlation of >3 kHz channels in ±delaySearchMs around the event; peak sample per channel',
      rightMinusLeftSamples: best.lag,
      rightMinusLeftMs: best.lag == null ? null : round(best.lag / fs * 1000, 4),
      correlation: round(best.correlation, 4),
      leftPeakFrame: lpi >= 0 ? starts[0] + lpi : null,
      rightPeakFrame: rpi >= 0 ? starts[0] + rpi : null,
      leftPeakSecondsFromOrigin: lpi >= 0 ? round((starts[0] + lpi - originAbs) / fs, 6) : null,
      rightPeakSecondsFromOrigin: rpi >= 0 ? round((starts[0] + rpi - originAbs) / fs, 6) : null,
      peakFrameDifferenceRightMinusLeft: lpi >= 0 && rpi >= 0 ? rpi - lpi : null,
    };
  } else {
    stereo = {
      method: null,
      rightMinusLeftSamples: null,
      rightMinusLeftMs: null,
      correlation: null,
      note: 'stereo delay unavailable: ' + (hpL ? 'right channel missing' : 'left channel missing'),
    };
  }

  return {
    packetIndex: k,
    audio: {
      peakChannel: chosen.name,
      fileSampleIndex: p,
      absoluteFrame: absPeakFrame,
      secondsFromFileStart: round(p / fs, 6),
      secondsFromOrigin,
      packetStartSecondsFromOrigin: round((starts[0] + packetStart - originAbs) / fs, 6),
      packetEndSecondsFromOrigin: round((starts[0] + packetEnd - originAbs) / fs, 6),
      relativeToUserAction: captureInfo.originSource === 'marks[0].i' &&
        originAbs === (captureInfo.startMarkAbs ?? originAbs),
    },
    packet: {
      hfDbFS: round(eventHfDb, 2),
      hfPeakLinear: round(chosen.peak, 5),
      durationMs: round(P / fs * 1000, 4),
    },
    hfVsPackets,
    shape: {
      classification,
      shortPulse,
      isolatedSampleImpulseShape: sampleImpulseShape,
      isolatedEnvelope,
      sustainedRise,
      effectiveWidthSamples: widthSamples,
      effectiveWidthMs: round(widthSamples / fs * 1000, 4),
      coreEnergyFraction: round(coreFraction, 4),
      stepRatio: round(step.ratio, 3),
      maxSampleStep: round(step.maxStep, 5),
      localStepP999: round(step.p999, 7),
      prevPacketDeltaDb: prev1 != null ? round(eventHfDb - prev1, 2) : null,
      nextPacketDeltaDb: next1 != null ? round(eventHfDb - next1, 2) : null,
      preceding4MedianDbFS: prev4Med != null ? round(prev4Med, 2) : null,
      following4MedianDbFS: next4Med != null ? round(next4Med, 2) : null,
      basis: 'shortPulse = width<=impulseMaxWidthSamples && coreFraction>=impulseCoreFraction; sample impulse also needs stepRatio>=threshold; rising onset = following4Median - preceding4Median >= riseDb within riseMaxDropDb of event',
    },
    stereo,
    telemetry: {
      available: !!telemetryAtEvent,
      timeOffsetFromEventMs: telemetryAtEvent ? round((telemetryAtEvent.nearestFrameIndex - absPeakFrame) / fs * 1000, 3) : null,
      nearestFrameDistanceMs: telemetryAtEvent?.nearestFrameDistanceMs ?? null,
      bracketFrames: telemetryAtEvent?.bracketFrames ?? null,
      extrapolated: telemetryAtEvent?.extrapolated ?? null,
      rpm: telemetryAtEvent?.rpm ?? null,
      rpmAfterPeriod: rpmAfter,
      rpmChangeRatioOverPeriod: rpmChangeRatio,
      starter: telemetryAtEvent?.starter ?? null,
      throttle: telemetryAtEvent?.throttle ?? null,
      decompressor: telemetryAtEvent?.decomp ?? null,
      afterfires: telemetryAtEvent?.afterfires ?? null,
      cut: telemetryAtEvent?.cut ?? null,
      spark: telemetryAtEvent?.spark ?? null,
      cylinders: telemetryAtEvent?.cylinders ?? null,
    },
  };
}

export function analyseCapture(dir, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const warnings = [];
  const result = {
    dir: path.resolve(dir),
    ok: false,
    rate: null,
    timeOrigin: null,
    channels: {},
    warnings,
    transients: [],
  };

  let telemetry = null;
  const telemetryFile = path.join(dir, 'telemetry.json');
  if (existsSync(telemetryFile)) {
    try { telemetry = JSON.parse(readFileSync(telemetryFile, 'utf8')); }
    catch (e) { warnings.push('telemetry-unreadable: ' + e.message); }
  } else warnings.push('telemetry-missing');
  if (telemetry?.gaps > 0) warnings.push('capture-reported-gaps:' + telemetry.gaps);

  let rate = Number(telemetry?.rate);
  if (!finite(rate) || rate <= 0) {
    rate = Number(opts.rate);
    if (!finite(rate) || rate <= 0) rate = 48000;
    warnings.push('telemetry-rate-missing-assumed-' + rate);
  }
  result.rate = rate;

  const audio = {};
  for (const [name, file] of [['left', 'left.f32'], ['right', 'right.f32']]) {
    const p = path.join(dir, file);
    if (!existsSync(p)) { warnings.push(name + '-missing'); continue; }
    try {
      const samples = readFloat32(p);
      if (!samples.length) { warnings.push(name + '-empty'); continue; }
      let invalid = 0;
      for (let i = 0; i < samples.length; i++) if (!finite(samples[i])) invalid++;
      if (invalid) { warnings.push(`${name}-non-finite-samples:${invalid}`); continue; }
      audio[name] = samples;
    } catch (e) { warnings.push(`${name}-unreadable: ${e.message}`); }
  }
  if (!audio.left && !audio.right) {
    result.error = 'no-readable-audio';
    return result;
  }
  const nSamples = Math.min(...Object.values(audio).map(a => a.length));
  if (audio.left && audio.right && audio.left.length !== audio.right.length) {
    warnings.push('channel-length-mismatch');
  }
  const starts = Array.isArray(telemetry?.starts) && telemetry.starts.length && telemetry.starts.every(finite)
    ? telemetry.starts : [0];
  if (!Array.isArray(telemetry?.starts) || !telemetry.starts.length) warnings.push('starts-missing-assumed-0');
  if (starts.length > 1) {
    const block = nSamples / starts.length;
    if (!Number.isInteger(block) || !starts.every((s, i) => s === starts[0] + i * block)) {
      // The captured frame offset after a dropped quantum is ambiguous.
      // Never attach plausible-looking telemetry to the wrong sample.
      result.error = 'non-contiguous-capture-blocks';
      return result;
    }
  }
  result.channels = {
    left: !!audio.left, right: !!audio.right, samples: nSamples,
    startsFirstAbsFrame: starts[0], chunks: starts.length,
  };

  const telemetryTools = buildTelemetry(telemetry ?? {}, rate);
  warnings.push(...telemetryTools.warnings);
  telemetryTools.combustion = resolveCombustionMetadata(telemetry ?? {}, warnings);

  const win = normaliseWindow(telemetry ?? {}, starts, rate, nSamples, opts, warnings);
  result.timeOrigin = {
    source: win.originSource,
    absoluteFrame: win.originAbs,
    startMarkAbsFrame: win.marks.find(m => m.label === 'start')?.i ?? win.originAbs,
    analysisStartAbsFrame: win.startAbs,
    analysisEndAbsFrame: win.endAbs,
    analysisStartSecondsFromOrigin: round((win.startAbs - win.originAbs) / rate, 6),
    analysisEndSecondsFromOrigin: round((win.endAbs - win.originAbs) / rate, 6),
  };
  if (win.fileEndIndex <= win.fileStartIndex) {
    warnings.push('empty-analysis-window');
    result.ok = true;
    return result;
  }

  const P = Math.max(1, Math.round(opts.packetMs / 1000 * rate));
  const filtered = {};
  for (const name of ['left', 'right']) {
    if (audio[name]) {
      const hp = new Float32Array(nSamples);
      const src = audio[name];
      const firstPass = biquadHP(src.subarray(0, nSamples), rate, opts.hpHz);
      const secondPass = biquadHP(firstPass, rate, opts.hpHz);
      hp.set(secondPass);
      filtered[name] = { hp, raw: src };
    }
  }
  const eL = filtered.left ? packetEnergies(filtered.left.hp, P) : null;
  const eR = filtered.right ? packetEnergies(filtered.right.hp, P) : null;
  const nPackets = Math.min((eL ?? eR).length, (eL && eR) ? eR.length : Infinity);
  const eMax = new Float32Array(nPackets);
  for (let k = 0; k < nPackets; k++) {
    eMax[k] = Math.max(eL ? eL[k] : -Infinity, eR ? eR[k] : -Infinity);
  }

  const baselinePackets = Math.max(1, Math.round(opts.baselineMs / (opts.packetMs)));
  const minSeparationPackets = Math.max(1, Math.ceil(opts.minSeparationMs / opts.packetMs));
  const candidates = [];
  const firstPacket = Math.max(0, Math.floor(win.fileStartIndex / P));
  const lastPacket = Math.min(nPackets - 1, Math.ceil(win.fileEndIndex / P) - 1);
  for (let k = firstPacket; k <= lastPacket; k++) {
    const energy = eMax[k];
    if (!finite(energy) || energy < opts.minHfDb) continue;
    let isLocalMax = true;
    for (let j = Math.max(0, k - 2); j <= Math.min(nPackets - 1, k + 2); j++) {
      if (j !== k && eMax[j] > energy) { isLocalMax = false; break; }
    }
    if (!isLocalMax) continue;
    const baseline = [];
    for (let j = Math.max(0, k - baselinePackets); j <= Math.min(nPackets - 1, k + baselinePackets); j++) {
      if (Math.abs(j - k) > opts.guardPackets) baseline.push(eMax[j]);
    }
    const base = median(baseline);
    if (base == null || energy - base < opts.prominenceDb) continue;
    candidates.push({ k, energy, prominence: energy - base });
  }
  candidates.sort((a, b) => b.energy - a.energy);
  const chosen = [];
  for (const c of candidates) {
    if (chosen.some(o => Math.abs(o.k - c.k) < minSeparationPackets)) continue;
    chosen.push(c);
  }
  chosen.sort((a, b) => a.k - b.k);

  result.transients = chosen.map(c => analyseTransient({
    k: c.k, eMax, hpL: filtered.left?.hp, hpR: filtered.right?.hp,
    rawL: filtered.left?.raw, rawR: filtered.right?.raw,
    P, fs: rate, starts, originAbs: win.originAbs, telemetry: telemetryTools, options: opts,
    captureInfo: {
      startMarkAbs: win.marks.find(m => m.label === 'start')?.i ?? win.originAbs,
      originSource: win.originSource,
    },
  })).filter(event => event.audio.absoluteFrame >= win.startAbs && event.audio.absoluteFrame < win.endAbs);
  result.ok = true;
  return result;
}

export function discoverIn(dir, maxDepth = 3) {
  const found = [];
  const seen = new Set();
  const visit = (current, depth = 0) => {
    if (depth > maxDepth) return;
    let stat;
    try { stat = statSync(current); } catch { return; }
    if (!stat.isDirectory()) return;
    if (existsSync(path.join(current, 'telemetry.json')) ||
        (existsSync(path.join(current, 'left.f32')) && existsSync(path.join(current, 'right.f32')))) {
      const abs = path.resolve(current);
      if (!seen.has(abs)) { seen.add(abs); found.push(abs); }
      return;
    }
    let entries;
    try { entries = readdirSync(current, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (ent.isDirectory()) visit(path.join(current, ent.name), depth + 1);
    }
  };
  visit(dir);
  return found.sort();
}

export function discoverCaptureDirs(root = process.cwd()) {
  return [
    ...discoverIn(path.join(root, 'build', 'iteration-05', 'startup'), 3),
    ...discoverIn(path.join(root, 'build', 'iteration-05', 'speaker'), 3),
    ...discoverIn(path.join(root, 'build', 'iteration-04'), 3),
  ].filter((v, i, a) => a.indexOf(v) === i).sort();
}

export function analyseDirectories(dirs, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const captures = dirs.map(dir => {
    try { return analyseCapture(dir, opts); }
    catch (e) {
      return {
        dir: path.resolve(dir), ok: false, error: 'analysis-failed: ' + e.message,
        warnings: [], transients: [], rate: null, channels: {},
      };
    }
  });
  const total = captures.reduce((n, c) => n + (c.transients?.length ?? 0), 0);
  return {
    schemaVersion: SCHEMA_VERSION,
    kind: 'startup-transient-analysis',
    units: UNITS,
    options: {
      packetMs: opts.packetMs, hpHz: opts.hpHz, prominenceDb: opts.prominenceDb,
      minHfDb: opts.minHfDb, minSeparationMs: opts.minSeparationMs, baselineMs: opts.baselineMs,
      guardPackets: opts.guardPackets, delaySearchMs: opts.delaySearchMs, maxDelayMs: opts.maxDelayMs,
      stepWindowMs: opts.stepWindowMs, impulseCoreFraction: opts.impulseCoreFraction,
      impulseMaxWidthSamples: opts.impulseMaxWidthSamples, stepRatioThreshold: opts.stepRatioThreshold,
      isolationDb: opts.isolationDb, riseDb: opts.riseDb, riseMaxDropDb: opts.riseMaxDropDb,
      windowStartS: opts.windowStartS, windowEndS: opts.windowEndS,
    },
    summary: {
      captures: captures.length,
      capturesOk: captures.filter(c => c.ok).length,
      transients: total,
      classifications: captures.flatMap(c => c.transients ?? []).reduce((acc, t) => {
        acc[t.shape.classification] = (acc[t.shape.classification] || 0) + 1;
        return acc;
      }, {}),
    },
    captures,
  };
}

export function formatSummary(report) {
  const lines = [];
  lines.push(`startup-transients: ${report.summary.captures} captures (${report.summary.capturesOk} ok), ${report.summary.transients} transients ` +
    JSON.stringify(report.summary.classifications));
  for (const c of report.captures) {
    const rel = path.relative(process.cwd(), c.dir) || c.dir;
    if (!c.ok) {
      lines.push(`FAIL ${rel}: ${c.error ?? 'unknown error'} [${c.warnings.join(', ')}]`);
      continue;
    }
    const dur = c.timeOrigin ? (c.timeOrigin.analysisEndSecondsFromOrigin - c.timeOrigin.analysisStartSecondsFromOrigin) : 0;
    lines.push(`${rel}  ${c.rate} Hz  window ${dur.toFixed(3)} s  transients ${c.transients.length}` +
      (c.warnings.length ? `  warnings: ${c.warnings.join(', ')}` : ''));
    for (const [i, t] of c.transients.entries()) {
      const s = t.stereo, h = t.hfVsPackets, tel = t.telemetry;
      const delay = s.rightMinusLeftSamples == null ? 'delay n/a' :
        `R-L ${s.rightMinusLeftSamples >= 0 ? '+' : ''}${s.rightMinusLeftSamples} smp (${s.rightMinusLeftMs >= 0 ? '+' : ''}${s.rightMinusLeftMs.toFixed(3)} ms, r=${s.correlation})`;
      const hf = `HF ${t.packet.hfDbFS} dBFS vs pre ${h.vsPrecedingDb ?? 'n/a'} / post ${h.vsFollowingDb ?? 'n/a'} dB`;
      const telStr = tel.available
        ? `rpm ${tel.rpm ?? 'n/a'}${tel.rpmChangeRatioOverPeriod != null ? `→${tel.rpmAfterPeriod} (${tel.rpmChangeRatioOverPeriod >= 0 ? '+' : ''}${(tel.rpmChangeRatioOverPeriod * 100).toFixed(0)}%)` : ''} starter=${tel.starter ?? 'n/a'} decomp=${tel.decompressor ?? 'n/a'} afterfires=${tel.afterfires ?? 'n/a'} frame±${tel.timeOffsetFromEventMs}ms`
        : 'telemetry n/a';
      lines.push(`  #${i + 1} t=${t.audio.secondsFromOrigin >= 0 ? '+' : ''}${t.audio.secondsFromOrigin.toFixed(4)}s ` +
        `[${t.shape.classification}] ${hf}  ${delay}  ${telStr}  width=${t.shape.effectiveWidthSamples}smp core=${t.shape.coreEnergyFraction} step=${t.shape.stepRatio}`);
    }
  }
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: 'boolean', default: false },
      pretty: { type: 'boolean', default: false },
      out: { type: 'string' },
      help: { type: 'boolean', default: false },
      'prominence-db': { type: 'string' },
      'min-hf-db': { type: 'string' },
      'window-start': { type: 'string' },
      'window-end': { type: 'string' },
    },
  });
  if (values.help) {
    console.log('node tools/startup-transients.mjs [capture directories...] [--json [--pretty]] [--out file.json]');
    console.log('  [--prominence-db N] [--min-hf-db N] [--window-start seconds] [--window-end seconds]');
    console.log('Defaults include the startup and speaker captures under build/iteration-05 and older captures under build/iteration-04.');
    process.exit(0);
  }
  const options = {};
  if (values['prominence-db'] != null) options.prominenceDb = Number(values['prominence-db']);
  if (values['min-hf-db'] != null) options.minHfDb = Number(values['min-hf-db']);
  if (values['window-start'] != null) options.windowStartS = Number(values['window-start']);
  if (values['window-end'] != null) options.windowEndS = Number(values['window-end']);
  if (!Object.values(options).every(Number.isFinite) ||
      (options.windowEndS != null && options.windowEndS <= (options.windowStartS ?? 0))) {
    console.error('Use finite thresholds and a window end after its start.');
    process.exit(1);
  }
  const dirs = positionals.length
    ? positionals.map(d => path.resolve(d)).flatMap(d => {
        const direct = existsSync(path.join(d, 'telemetry.json')) ||
          existsSync(path.join(d, 'left.f32')) || existsSync(path.join(d, 'right.f32'));
        return direct ? [d] : discoverIn(d, 3);
      })
    : discoverCaptureDirs();
  if (!dirs.length) {
    console.error('No capture directories found.');
    process.exit(1);
  }
  const report = analyseDirectories(dirs, options);
  if (values.out) writeFileSync(values.out, JSON.stringify(report, null, 2) + '\n');
  if (values.json) {
    console.log(JSON.stringify(report, null, values.pretty ? 2 : 0));
  } else {
    console.log(formatSummary(report));
  }
  if (!report.captures.some(c => c.ok)) process.exitCode = 1;
}
