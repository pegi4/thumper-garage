// Pure measurements shared by the device performance page and its Node tests.
// Audio counters are embedded verbatim into the AudioWorklet processor below so the
// deterministic tests exercise the same code that runs over the live game mix.

export const DEFAULT_GAP_MS = 10;
export const DEFAULT_SILENCE = 1e-7;
export const WINDOW_MS = 10000;

/** Create the counter record used by the audio monitor worklet. No samples are kept. */
export function createMonitorCounters(sampleRate, gapMs = DEFAULT_GAP_MS, silenceThreshold = DEFAULT_SILENCE) {
  return {
    sampleRate,
    silenceThreshold,
    gapMs,
    gapFrames: Math.max(1, Math.ceil(gapMs * sampleRate / 1000)),
    peak: 0,
    run: 0,
    gaps: 0,
    frames: 0,
    blocks: 0,
    inactiveBlocks: 0,
    signalFrames: 0,
    invalidFrames: 0,
  };
}

/** Accumulate one render quantum into counters. left/right are borrowed, never stored. */
export function monitorBlock(c, left, right) {
  c.blocks++;
  if (!left || !left.length) { c.inactiveBlocks++; return; }
  const n = left.length;
  const r = right && right.length ? right : left;
  for (let i = 0; i < n; i++) {
    const a = left[i], b = r[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      c.invalidFrames++;
      continue;
    }
    const amp = Math.max(Math.abs(a), Math.abs(b));
    if (amp > c.peak) c.peak = amp;
    if (amp >= c.silenceThreshold) {
      c.signalFrames++;
      c.run = 0;
    } else {
      c.run++;
      if (c.run === c.gapFrames) c.gaps++;
    }
  }
  c.frames += n;
}

/** AudioWorklet module source for the final-mix continuity counter. */
export function buildMonitorWorkletSource(name = 'device-check-monitor') {
  return `const createCounters = ${createMonitorCounters.toString()};
const monitorBlock = ${monitorBlock.toString()};
class DeviceAudioMonitor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    const reset = () => createCounters(sampleRate, o.gapMs, o.silenceThreshold);
    this.c = reset();
    this.port.onmessage = (event) => {
      if (event.data === 'reset') this.c = reset();
      if (event.data === 'read') this.port.postMessage({ ...this.c });
    };
  }
  process(inputs) {
    const input = inputs[0];
    const left = input && input[0];
    const right = input && input[1];
    monitorBlock(this.c, left, right);
    return true;
  }
}
registerProcessor(${JSON.stringify(name)}, DeviceAudioMonitor);
`;
}

/** Percentile of an ascending array, or null when empty. */
export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1));
  return sorted[i];
}

/** Summarise frame intervals (ms). Missing data stays null rather than looking healthy. */
export function summarizeIntervals(intervals) {
  const values = [];
  for (const v of intervals || []) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) values.push(n);
  }
  if (!values.length) {
    return { frames: 0, durationMs: 0, avgFps: null, p50: null, p95: null, p99: null, over50ms: 0 };
  }
  values.sort((a, b) => a - b);
  const durationMs = values.reduce((a, b) => a + b, 0);
  return {
    frames: values.length,
    durationMs,
    avgFps: durationMs > 0 ? 1000 * values.length / durationMs : null,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
    p99: percentile(values, 0.99),
    over50ms: values.filter(ms => ms > 50.1).length,
  };
}

/** Split intervals into the first and final windows, each capped at windowMs. */
export function splitWindows(intervals, windowMs = WINDOW_MS) {
  const list = Array.from(intervals || [], Number).filter(v => Number.isFinite(v) && v >= 0);
  const first = [];
  let acc = 0;
  for (const v of list) {
    if (first.length && acc + v > windowMs) break;
    first.push(v);
    acc += v;
    if (acc >= windowMs) break;
  }
  const final = [];
  acc = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const v = list[i];
    if (final.length && acc + v > windowMs) break;
    final.push(v);
    acc += v;
    if (acc >= windowMs) break;
  }
  final.reverse();
  return { first, final };
}

/** First vs final window FPS and p95, for spotting slowdowns over a long ride. */
export function summarizeWindows(intervals, windowMs = WINDOW_MS) {
  const { first, final } = splitWindows(intervals, windowMs);
  return { windowMs, first: summarizeIntervals(first), final: summarizeIntervals(final) };
}

export function formatWindow(stats) {
  if (!stats || !stats.frames || stats.avgFps == null || stats.p95 == null) return 'No frames';
  return stats.avgFps.toFixed(1) + ' FPS · p95 ' + stats.p95.toFixed(1) + ' ms';
}

function audioResult(status, label, reason, summary, extra = {}) {
  return {
    status,
    ok: status === 'ok',
    label,
    reason,
    summary,
    gaps: 0,
    inactiveBlocks: 0,
    seconds: 0,
    frames: 0,
    sampleRate: 0,
    peak: 0,
    ...extra,
  };
}

/**
 * Evaluate final-mix audio continuity. Anything missing or failed is explicitly
 * unavailable rather than a pass; only real signal with zero silent gaps is ok.
 */
export function evaluateAudioContinuity(input = {}, options = {}) {
  const {
    available = true,
    reason: setupReason = '',
    state = '',
    muted = false,
    volume = 1,
    peak = 0,
    gaps = 0,
    frames = 0,
    inactiveBlocks = 0,
    signalFrames = 0,
    sampleRate = 0,
    gapMs = DEFAULT_GAP_MS,
    silenceThreshold = DEFAULT_SILENCE,
  } = input;
  const expectedSeconds = Number(options.expectedSeconds) || 0;
  const base = { gaps, inactiveBlocks, seconds: 0, frames, sampleRate, peak };

  if (!available) {
    const why = setupReason || 'audio monitor failed';
    return audioResult('unavailable', 'Unavailable · ' + why, why,
      'Audio continuity unavailable: ' + why, base);
  }
  if (state !== 'running') {
    const why = 'audio ' + (state || 'suspended');
    return audioResult('unavailable', 'Unavailable · ' + why, why,
      'Audio continuity unavailable: ' + why, base);
  }
  if (muted) {
    const why = 'audio muted';
    return audioResult('unavailable', 'Unavailable · ' + why, why,
      'Audio continuity unavailable: ' + why, base);
  }
  if (!(Number(volume) > 0)) {
    const why = 'audio volume is zero';
    return audioResult('unavailable', 'Unavailable · ' + why, why,
      'Audio continuity unavailable: ' + why, base);
  }
  if (!(Number(frames) > 0)) {
    const why = 'no active audio inputs';
    return audioResult('unavailable', 'Unavailable · ' + why, why,
      'Audio continuity unavailable: ' + why, base);
  }
  if (!(Number(sampleRate) > 0)) {
    const why = 'audio sample rate unavailable';
    return audioResult('unavailable', 'Unavailable · ' + why, why,
      'Audio continuity unavailable: ' + why, base);
  }
  if (input.invalidFrames > 0) {
    return audioResult('unavailable', 'Unavailable · invalid audio', 'non-finite sample',
      'Audio monitor detected non-finite samples', base);
  }
  const seconds = frames / sampleRate;
  base.seconds = seconds;
  if (expectedSeconds > 0 && seconds < expectedSeconds * 0.9) {
    const why = 'audio monitor covered ' + seconds.toFixed(1) + ' of ' + expectedSeconds.toFixed(1) + ' s';
    return audioResult('unavailable', 'Unavailable · monitor coverage', why,
      'Audio continuity unavailable: ' + why, base);
  }
  const threshold = Number(silenceThreshold) || DEFAULT_SILENCE;
  const hasSignal = Number(signalFrames) > 0 || Number(peak) > threshold && frames > 0;
  if (!hasSignal) {
    const why = 'no audio signal detected';
    return audioResult('unavailable', 'Unavailable · no signal', why,
      'Audio continuity unavailable: ' + why, base);
  }
  const dropoutCount = Number(gaps) + Number(inactiveBlocks);
  if (dropoutCount > 0) {
    const parts = [];
    if (Number(gaps) > 0) parts.push(Number(gaps) + ' silent gap' + (Number(gaps) === 1 ? '' : 's') + ' ≥ ' + gapMs + ' ms');
    if (Number(inactiveBlocks) > 0) parts.push(Number(inactiveBlocks) + ' inactive input block' + (Number(inactiveBlocks) === 1 ? '' : 's'));
    const why = parts.join(', ');
    return audioResult('gaps', 'Gaps · ' + why, why,
      'Audio continuity failed over ' + seconds.toFixed(1) + ' s: ' + why + ' (peak ' + Number(peak).toFixed(3) + ')',
      { ...base, gaps: Number(gaps) });
  }
  return audioResult('ok', 'Continuous', '', 'Audio continuous: ' + seconds.toFixed(1) + ' s monitored, peak ' +
    Number(peak).toFixed(3) + ', 0 gaps ≥ ' + gapMs + ' ms', base);
}

export const PROGRESS_STALL_MS = 12000;
export const PROGRESS_MIN_METRES = 0.5;

/**
 * Elapsed-active-time movement check shared by the browser soak and device page.
 * Progress is measured against the last anchor (position, or trip when no position
 * is available), never instantaneous speed. Pauses, hidden tabs, cancelled rides and
 * new ride ids drop the anchor and do not accumulate stall time, while a stopped bike
 * in an active ride fails once it has made no progress for stallMs.
 * Self-contained so tests and browser pages can run the same function source.
 */
export function createRideProgress(options = {}) {
  const stallMs = Number.isFinite(Number(options.stallMs)) && Number(options.stallMs) > 0
    ? Number(options.stallMs) : 12000;
  const minMetres = Number.isFinite(Number(options.minMetres)) && Number(options.minMetres) > 0
    ? Number(options.minMetres) : 0.5;
  const pointOf = p => p && [p.x, p.y, p.z].every(v => Number.isFinite(Number(v)))
    ? { x: Number(p.x), y: Number(p.y), z: Number(p.z) } : null;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  let initialized = false, mode = null, lastNow = 0, anchor = null, anchorTrip = 0;
  let rideId;
  let elapsedMs = 0, stationaryMs = 0, maxStationaryMs = 0;
  let progressMetres = 0, progressCount = 0, stationaryEvents = 0, wasStalled = false;

  const reset = () => {
    initialized = false; mode = null; lastNow = 0; anchor = null; anchorTrip = 0;
    rideId = undefined;
    elapsedMs = 0; stationaryMs = 0; maxStationaryMs = 0;
    progressMetres = 0; progressCount = 0; stationaryEvents = 0; wasStalled = false;
  };

  const state = (status, extra = {}) => ({
    status,
    ok: status !== 'stalled',
    stalled: status === 'stalled',
    elapsedMs, stationaryMs, maxStationaryMs,
    progressMetres, progressCount, stationaryEvents,
    stallMs, minMetres,
    ...extra,
  });

  return {
    get stallMs() { return stallMs; },
    get minMetres() { return minMetres; },
    reset,
    observe(sample = {}) {
      const id = sample.rideId;
      if (id !== undefined) {
        if (rideId !== undefined && id !== rideId) reset();
        rideId = id;
      }
      if (sample.active === false || sample.paused || sample.hidden) {
        // Suspend only the current anchor: elapsed active time excludes pauses,
        // hidden tabs and cancelled rides, and resuming starts a fresh anchor.
        initialized = false; mode = null; anchor = null; anchorTrip = 0;
        stationaryMs = 0; wasStalled = false;
        return state('suspended');
      }
      const now = Number(sample.now);
      if (!Number.isFinite(now)) return state('unavailable');
      const point = pointOf(sample.pos);
      const trip = Number.isFinite(Number(sample.trip)) ? Number(sample.trip) : null;
      const nextMode = point ? 'pos' : (trip !== null ? 'trip' : null);
      if (nextMode === null) {
        initialized = false; mode = null; anchor = null; anchorTrip = 0;
        stationaryMs = 0; wasStalled = false;
        return state('unavailable');
      }
      if (!initialized || mode !== nextMode) {
        initialized = true; mode = nextMode;
        lastNow = now; anchor = point; anchorTrip = trip === null ? 0 : trip;
        stationaryMs = 0; wasStalled = false;
        return state('ok');
      }
      const dt = Math.max(0, now - lastNow);
      lastNow = now;
      elapsedMs += dt;
      const moved = nextMode === 'pos'
        ? dist(point, anchor)
        : Math.abs(trip - anchorTrip);
      if (moved >= minMetres) {
        progressMetres += moved;
        progressCount++;
        anchor = point;
        anchorTrip = trip === null ? anchorTrip : trip;
        stationaryMs = 0;
        wasStalled = false;
        return state('ok', { movedMetres: moved });
      }
      stationaryMs += dt;
      if (stationaryMs > maxStationaryMs) maxStationaryMs = stationaryMs;
      if (stationaryMs >= stallMs) {
        if (!wasStalled) { stationaryEvents++; wasStalled = true; }
        return state('stalled');
      }
      wasStalled = false;
      return state('ok');
    },
  };
}
