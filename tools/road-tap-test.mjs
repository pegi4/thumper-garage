// Deterministic Node harness for the road speaker tap worklet.
// The browser test imports this exact source and runs it inside an AudioWorklet.
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const CHUNK_FRAMES = 4096;
const QUANTUM_FRAMES = 128;
const SAMPLE_RATE = 48000;

export const TAP_WORKLET_SOURCE = `
    class Tap extends AudioWorkletProcessor {
      constructor() {
        super();
        this.offset = 0;
        this.expected = undefined;
        this.started = false;
        this.stereoStartFrame = null;
        this.chunkStart = null;
        this.leadingEmptyQuanta = 0;
        this.leadingEmptyFrames = 0;
        this.leadingEmptyFirstFrame = null;
        this.leadingEmptyLastFrame = null;
        this.gaps = 0;
        this.invalidQuanta = 0;
        this.monoQuanta = 0;
        this.missingSideQuanta = 0;
        this.channelQuanta = 0;
        this.nonContiguousQuanta = 0;
        this.lostFrames = 0;
        this.chunkCount = 0;
        this.firstInvalid = null;
        this.firstByKind = {};
        this.allocate();
      }
      allocate() { this.left = new Float32Array(4096); this.right = new Float32Array(4096); }
      note(kind, event) {
        if (!this.firstByKind[kind]) this.firstByKind[kind] = event;
        if (!this.firstInvalid) this.firstInvalid = event;
      }
      snapshot() {
        return {
          started: this.started,
          stereoStartFrame: this.stereoStartFrame,
          leadingEmptyQuanta: this.leadingEmptyQuanta,
          leadingEmptyFrames: this.leadingEmptyFrames,
          leadingEmptyFirstFrame: this.leadingEmptyFirstFrame,
          leadingEmptyLastFrame: this.leadingEmptyLastFrame,
          gaps: this.gaps,
          invalidQuanta: this.invalidQuanta,
          monoQuanta: this.monoQuanta,
          missingSideQuanta: this.missingSideQuanta,
          channelQuanta: this.channelQuanta,
          nonContiguousQuanta: this.nonContiguousQuanta,
          lostFrames: this.lostFrames,
          chunks: this.chunkCount,
          firstInvalid: this.firstInvalid,
          firstByKind: Object.assign({}, this.firstByKind),
        };
      }
      invalidate(kind, event) {
        this.gaps++;
        this.invalidQuanta++;
        this.note(kind, event);
      }
      process(inputs) {
        const channels = inputs[0] || [];
        const left = channels[0];
        const right = channels[1];
        const frame = currentFrame;
        const sides = { left: !!left, right: !!right };
        const quantum = left ? left.length : 128;
        const event = extra => ({
          frame, time: frame / sampleRate, quantum, channels: channels.length, sides, ...extra,
        });
        if (!left && !right) {
          if (!this.started) {
            this.leadingEmptyQuanta++;
            this.leadingEmptyFrames += quantum;
            if (this.leadingEmptyFirstFrame === null) this.leadingEmptyFirstFrame = frame;
            this.leadingEmptyLastFrame = frame;
            return true;
          }
          this.invalidate('missing-input', event({ kind: 'missing-input' }));
          return true;
        }
        if (!left || !right) {
          const kind = channels.length <= 1 ? 'mono' : 'missing-side';
          if (kind === 'mono') this.monoQuanta++;
          else this.missingSideQuanta++;
          this.invalidate(kind, event({ kind }));
          return true;
        }
        if (channels.length !== 2) {
          this.channelQuanta++;
          this.invalidate('channel-count', event({ kind: 'channel-count', expectedChannels: 2 }));
          return true;
        }
        if (this.started && frame !== this.expected) {
          const delta = frame - this.expected;
          this.nonContiguousQuanta++;
          if (delta > 0) this.lostFrames += delta;
          this.gaps++;
          this.invalidQuanta++;
          this.note('timestamp', event({
            kind: 'timestamp',
            expected: this.expected,
            expectedTime: this.expected / sampleRate,
            delta,
            lostFrames: Math.max(delta, 0),
          }));
        }
        if (this.offset === 0) this.chunkStart = frame;
        if (!this.started) this.stereoStartFrame = frame;
        this.started = true;
        this.expected = frame + left.length;
        this.left.set(left, this.offset);
        this.right.set(right, this.offset);
        this.offset += left.length;
        if (this.offset === this.left.length) {
          this.chunkCount++;
          this.port.postMessage([this.chunkStart, this.left, this.right, this.gaps, this.snapshot()],
            [this.left.buffer, this.right.buffer]);
          this.offset = 0;
          this.chunkStart = null;
          this.allocate();
        }
        return true;
      }
    }
    registerProcessor('road-audio-tap', Tap);`;

function createTap() {
  const messages = [];
  let Processor;
  const context = vm.createContext({
    sampleRate: SAMPLE_RATE,
    currentFrame: 0,
    AudioWorkletProcessor: class {
      constructor() {
        this.port = { postMessage: (data, transfer) => messages.push({ data: structuredClone(data), transfer }) };
      }
    },
    registerProcessor(name, ctor) {
      assert.equal(name, 'road-audio-tap');
      Processor = ctor;
    },
  });
  vm.runInContext(TAP_WORKLET_SOURCE, context);
  assert.ok(Processor, 'worklet registered a processor');
  const processor = new Processor();
  return { context, processor, messages };
}

function createScenario() {
  const tap = createTap();
  let nextFrame = 0;

  function feed({ quanta = 1, channels = 2, length = QUANTUM_FRAMES, left = 0.25, right = -0.25 } = {}) {
    for (let q = 0; q < quanta; q++) {
      tap.context.currentFrame = nextFrame;
      const input = [];
      if (channels >= 1) input.push(new Float32Array(length).fill(left));
      if (channels >= 2) input.push(new Float32Array(length).fill(right));
      if (channels >= 3) input.push(new Float32Array(length).fill(0.5));
      tap.processor.process([input]);
      nextFrame += length;
    }
  }

  function skip(frames) { nextFrame += frames; }

  return {
    ...tap,
    feed,
    skip,
    get frame() { return nextFrame; },
    get chunks() { return tap.messages.map(({ data }) => data); },
    get starts() { return tap.messages.map(({ data }) => data[0]); },
    get lastDiag() { return tap.messages.at(-1)?.data[4] ?? tap.processor.snapshot(); },
  };
}

async function waitFor(condition, label, timeoutMs = 40) {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() >= deadline) throw Error('timeout: ' + label);
    await new Promise(resolve => setTimeout(resolve, 1));
  }
}

async function main() {
  // Four no-input render quanta while wiring are counted separately from gaps.
  {
    const s = createScenario();
    s.feed({ quanta: 4, channels: 0 });
    assert.equal(s.chunks.length, 0, 'no chunk before stereo starts');
    s.feed({ quanta: 64 });
    await waitFor(() => s.chunks.length >= 2, 'speaker tap');
    const d = s.lastDiag;
    assert.equal(d.started, true);
    assert.equal(d.stereoStartFrame, 4 * QUANTUM_FRAMES);
    assert.equal(d.leadingEmptyQuanta, 4);
    assert.equal(d.leadingEmptyFrames, 4 * QUANTUM_FRAMES);
    assert.equal(d.leadingEmptyFirstFrame, 0);
    assert.equal(d.leadingEmptyLastFrame, 3 * QUANTUM_FRAMES);
    assert.equal(d.gaps, 0);
    assert.equal(d.monoQuanta, 0);
    assert.equal(d.nonContiguousQuanta, 0);
    assert.equal(d.lostFrames, 0);
    assert.equal(d.firstInvalid, null);
    assert.deepEqual(s.starts, [512, 512 + CHUNK_FRAMES]);
    assert.ok(d.firstInvalid === null && s.starts[0] === d.stereoStartFrame);
    console.log('leading no-input quanta', { leading: d.leadingEmptyQuanta, starts: s.starts, gaps: d.gaps });
  }

  // Clean stereo capture has no leading quanta and no diagnostics.
  {
    const s = createScenario();
    s.feed({ quanta: 64 });
    await waitFor(() => s.chunks.length >= 2, 'speaker tap');
    const d = s.lastDiag;
    assert.equal(d.started, true);
    assert.equal(d.stereoStartFrame, 0);
    assert.equal(d.leadingEmptyQuanta, 0);
    assert.equal(d.gaps, 0);
    assert.equal(d.firstInvalid, null);
    assert.deepEqual(s.starts, [0, CHUNK_FRAMES]);
    console.log('clean stereo', { starts: s.starts, gaps: d.gaps });
  }

  // A real gap after stereo begins records the first-invalid frame, sides and time.
  {
    const s = createScenario();
    s.feed({ quanta: 10 });
    s.feed({ quanta: 1, channels: 0 });
    s.feed({ quanta: 54 });
    await waitFor(() => s.chunks.length >= 2, 'speaker tap');
    const d = s.lastDiag;
    const expectedFrame = 10 * QUANTUM_FRAMES;
    assert.equal(d.started, true);
    assert.equal(d.leadingEmptyQuanta, 0);
    assert.ok(d.gaps > 0);
    assert.equal(d.lostFrames, QUANTUM_FRAMES);
    assert.equal(d.nonContiguousQuanta, 1);
    assert.deepEqual(d.firstInvalid, {
      frame: expectedFrame,
      time: expectedFrame / SAMPLE_RATE,
      quantum: QUANTUM_FRAMES,
      channels: 0,
      sides: { left: false, right: false },
      kind: 'missing-input',
    });
    assert.equal(d.firstByKind.timestamp.frame, expectedFrame + QUANTUM_FRAMES);
    assert.equal(d.firstByKind.timestamp.expected, expectedFrame);
    assert.equal(d.firstByKind.timestamp.delta, QUANTUM_FRAMES);
    assert.deepEqual(d.firstByKind.timestamp.sides, { left: true, right: true });
    assert.deepEqual(s.starts, [0, CHUNK_FRAMES + QUANTUM_FRAMES]);
    console.log('real missing-input gap', { firstInvalid: d.firstInvalid, starts: s.starts, lostFrames: d.lostFrames });
  }

  // A mono quantum after stereo begins is reported with its present side.
  {
    const s = createScenario();
    s.feed({ quanta: 32 });
    s.feed({ quanta: 1, channels: 1 });
    s.feed({ quanta: 32 });
    await waitFor(() => s.chunks.length >= 2, 'speaker tap');
    const d = s.lastDiag;
    const expectedFrame = 32 * QUANTUM_FRAMES;
    assert.equal(d.monoQuanta, 1);
    assert.ok(d.gaps > 0);
    assert.equal(d.lostFrames, QUANTUM_FRAMES);
    assert.deepEqual(d.firstInvalid, {
      frame: expectedFrame,
      time: expectedFrame / SAMPLE_RATE,
      quantum: QUANTUM_FRAMES,
      channels: 1,
      sides: { left: true, right: false },
      kind: 'mono',
    });
    assert.equal(d.firstByKind.timestamp.frame, expectedFrame + QUANTUM_FRAMES);
    assert.deepEqual(s.starts, [0, CHUNK_FRAMES + QUANTUM_FRAMES]);
    console.log('mono quantum', { firstInvalid: d.firstInvalid, starts: s.starts });
  }

  // Only no-input quanta are excused before stereo starts; mono is not.
  {
    const s = createScenario();
    s.feed({ quanta: 1, channels: 1 });
    s.feed({ quanta: 64 });
    await waitFor(() => s.chunks.length >= 2, 'speaker tap');
    const d = s.lastDiag;
    assert.equal(d.started, true);
    assert.equal(d.leadingEmptyQuanta, 0);
    assert.equal(d.monoQuanta, 1);
    assert.equal(d.gaps, 1);
    assert.equal(d.lostFrames, 0);
    assert.equal(d.nonContiguousQuanta, 0);
    assert.deepEqual(d.firstInvalid, {
      frame: 0,
      time: 0,
      quantum: QUANTUM_FRAMES,
      channels: 1,
      sides: { left: true, right: false },
      kind: 'mono',
    });
    assert.deepEqual(s.starts, [QUANTUM_FRAMES, QUANTUM_FRAMES + CHUNK_FRAMES]);
    console.log('mono before stereo', { firstInvalid: d.firstInvalid, starts: s.starts });
  }

  // A timestamp jump records exact lost frames and non-contiguous chunk starts.
  {
    const s = createScenario();
    s.feed({ quanta: 32 });
    s.skip(4 * QUANTUM_FRAMES);
    s.feed({ quanta: 32 });
    await waitFor(() => s.chunks.length >= 2, 'speaker tap');
    const d = s.lastDiag;
    const expectedFrame = 32 * QUANTUM_FRAMES;
    const jump = 4 * QUANTUM_FRAMES;
    assert.equal(d.nonContiguousQuanta, 1);
    assert.equal(d.lostFrames, jump);
    assert.equal(d.gaps, 1);
    assert.equal(d.firstInvalid.kind, 'timestamp');
    assert.equal(d.firstInvalid.frame, expectedFrame + jump);
    assert.equal(d.firstInvalid.time, (expectedFrame + jump) / SAMPLE_RATE);
    assert.equal(d.firstInvalid.expected, expectedFrame);
    assert.equal(d.firstInvalid.expectedTime, expectedFrame / SAMPLE_RATE);
    assert.equal(d.firstInvalid.delta, jump);
    assert.equal(d.firstInvalid.lostFrames, jump);
    assert.deepEqual(d.firstInvalid.sides, { left: true, right: true });
    assert.deepEqual(s.starts, [0, expectedFrame + jump]);
    console.log('non-contiguous timestamps', { firstInvalid: d.firstInvalid, starts: s.starts });
  }

  // Missing initial input is caught by a timeout because no chunk can be posted.
  {
    const s = createScenario();
    s.feed({ quanta: 8, channels: 0 });
    await assert.rejects(waitFor(() => s.chunks.length > 0, 'speaker tap', 15), /timeout: speaker tap/);
    assert.equal(s.processor.snapshot().leadingEmptyQuanta, 8);
    assert.equal(s.processor.snapshot().started, false);
    console.log('missing initial input timeout', { leadingEmptyQuanta: 8 });
  }

  // Drain waits for a chunk covering the end mark and times out while input stalls.
  {
    const s = createScenario();
    s.feed({ quanta: 32 });
    await waitFor(() => s.chunks.length > 0, 'speaker tap');
    await assert.rejects(
      waitFor(() => s.starts.at(-1) >= CHUNK_FRAMES, 'drain', 15),
      /timeout: drain/,
    );
    s.feed({ quanta: 32 });
    await waitFor(() => s.starts.at(-1) >= CHUNK_FRAMES, 'drain');
    assert.deepEqual(s.starts, [0, CHUNK_FRAMES]);
    console.log('drain enforcement', { starts: s.starts });
  }

  console.log('PASS road tap diagnostics');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
