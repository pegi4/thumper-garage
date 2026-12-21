// Classic (low-quality) ThumperSynth test for the Tomos APN 6 two-stroke voice.
// Uses the real ThumperSynth at 44.1 kHz, optional real APN specs, and existing 4T voices.
import assert from 'node:assert/strict';
import { ThumperSynth } from '../src/audio/thumper.worklet.js';
import { buildVoice, VOICE_IDS } from '../src/audio/voices.js';
import { apn6 } from '../src/data/tomos-apn6.js';
import { a35 } from '../src/data/tomos-a35.js';

const FS = 44100;

function renderSeconds(synth, seconds, params) {
  const n = Math.ceil(seconds * FS);
  const L = new Float32Array(n), R = new Float32Array(n);
  synth.setParams(...params);
  for (let off = 0; off < n; off += 512) {
    const m = Math.min(512, n - off);
    synth.render(L.subarray(off, off + m), R.subarray(off, off + m), 0, m);
  }
  for (let i = 0; i < n; i++) {
    assert.ok(Number.isFinite(L[i]) && Number.isFinite(R[i]), `non-finite output sample at ${i}`);
  }
  return { L, R };
}

function measureCadence(voice, rpm, seconds = 1.2) {
  const synth = new ThumperSynth(FS, 0x1234567);
  synth.applyVoice(voice);
  let cycles = 0, fired = 0;
  const orig = synth._newCycle.bind(synth);
  synth._newCycle = () => { orig(); cycles++; if (synth.cycFired) fired++; };
  renderSeconds(synth, 0.35, [rpm, 0.85, 0.5, 2, 1, 0, 1, 0]);
  cycles = 0; fired = 0;
  const t0 = synth.time;
  renderSeconds(synth, seconds, [rpm, 0.85, 0.5, 2, 1, 0, 1, 0]);
  const elapsed = synth.time - t0;
  return { synth, cycles, fired, elapsed, hz: cycles / elapsed, firedHz: fired / elapsed };
}

const apn = buildVoice('tomos_apn6'); // no specs / registry required
assert.equal(VOICE_IDS.includes('tomos_apn6'), true, 'APN preset registered');
assert.equal(apn.twoStroke, true);
assert.equal(apn.idleRpm, 1700);
assert.equal(apn.redlineRpm, 6500);
assert.equal(apn.limiterRpm, 7500);
assert.equal(apn.boreMm, 38);
assert.equal(apn.strokeMm, 43);
assert.equal(apn.cc, 49);
assert.equal(apn.primaryRatio, 1);
assert.deepEqual(apn.ratios, [17.647, 9.176, 6.529, 5.047]);
assert.equal(apn.primaryTeeth, 20);
assert.equal(apn.headerLen, 0.70);
assert.equal(apn.evo, 112.5 / 360);
assert.equal(apn.evc, 247.5 / 360);
assert.equal(apn.ivo, 295 / 360);
assert.equal(apn.ivc, 65 / 360);
assert.ok(apn.ivo > apn.ivc, 'APN intake wraps across firing TDC');
assert.equal(apn.tick, 0);
assert.equal(apn.camChain, 0);
assert.equal(apn.limiterCut, false);
assert.equal(apn.overrunPops, false);
assert.equal(apn.popProb, 0);
assert.equal(apn.crackle, 0);

// When the real APN draft specs are available they agree with the preset basics.
const apnSpec = buildVoice('tomos_apn6', apn6);
assert.equal(apnSpec.twoStroke, true);
assert.equal(apnSpec.limiterRpm, 7500);
assert.equal(apnSpec.primaryRatio, 1);
assert.deepEqual(apnSpec.ratios, [17.647, 9.176, 6.529, 5.047]);
assert.equal(apnSpec.headerLen, 0.70);
assert.equal(apnSpec.cc, 49);
assert.equal(apnSpec.exhGain, apn.exhGain, '2T preset gain not double-scaled by specs cc');

const four = buildVoice('xr650r');

for (const rpm of [3000, 6000]) {
  const twoT = measureCadence(apn, rpm);
  const fourT = measureCadence(four, rpm);
  const expTwo = rpm / 60, expFour = rpm / 120;
  assert.ok(Math.abs(twoT.hz / expTwo - 1) < 0.06, `2T cadence ${twoT.hz.toFixed(1)} Hz vs ${expTwo} at ${rpm} rpm`);
  assert.ok(Math.abs(fourT.hz / expFour - 1) < 0.06, `4T cadence ${fourT.hz.toFixed(1)} Hz vs ${expFour} at ${rpm} rpm`);
  assert.ok(Math.abs(twoT.hz / fourT.hz - 2) < 0.08, `2T/4T cadence ratio ${(twoT.hz / fourT.hz).toFixed(3)} at ${rpm} rpm`);
  assert.ok(twoT.fired >= twoT.cycles * 0.9, `2T missed fires ${twoT.fired}/${twoT.cycles}`);
  assert.ok(fourT.fired >= fourT.cycles * 0.9, `4T missed fires ${fourT.fired}/${fourT.cycles}`);
}
{
  const specCadence = measureCadence(apnSpec, 6000, 0.8);
  assert.ok(Math.abs(specCadence.hz / 100 - 1) < 0.08, `APN specs cadence ${specCadence.hz.toFixed(1)} Hz`);
}

// Wrapped intake (295°→65°): one intake pulse per cycle near 295°, none at the old BDC opening.
{
  const synth = new ThumperSynth(FS, 0x13579b);
  synth.applyVoice(apn);
  const intakePhis = [];
  const origTrigger = synth.pInt.trigger.bind(synth.pInt);
  synth.pInt.trigger = (...args) => { intakePhis.push(synth.phi); return origTrigger(...args); };
  renderSeconds(synth, 0.8, [3000, 0.85, 0.5, 2, 1, 0, 1, 0]);
  assert.ok(intakePhis.length > 20, 'intake pulses rendered');
  assert.ok(intakePhis.every((p) => p > 0.75), `intake opened away from wrapped 295° position: ${intakePhis.slice(0, 5)}`);
}

// Magneto ignition: limiter flag / over-redline must not artificially cut firing on 2T.
{
  const synth = new ThumperSynth(FS, 0x2468ace);
  synth.applyVoice(apn);
  let cycles = 0, fired = 0;
  const orig = synth._newCycle.bind(synth);
  synth._newCycle = () => { orig(); cycles++; if (synth.cycFired) fired++; };
  renderSeconds(synth, 1.0, [7000, 0.9, 0.5, 3, 1, 0, 1, 1]);
  assert.ok(cycles > 100, 'limiter test rendered cycles');
  assert.ok(fired / cycles > 0.95, `APN 2T limiter cut fired=${fired}/${cycles}`);
  assert.equal(synth.limitCut, false, 'APN has no electronic limiter cut');
}

// Stock APN: no synthetic random overrun pops; existing 4T overrun pops still available.
{
  const a = new ThumperSynth(FS, 0xabc); a.applyVoice(apn);
  let pops = 0;
  const origPop = a._pop.bind(a);
  a._pop = (...args) => { pops++; return origPop(...args); };
  renderSeconds(a, 1.0, [5000, 0, 0.5, 2, 1, 0, 1, 0]);
  assert.equal(pops, 0, 'APN stock overrun has no synthetic pops');
  assert.equal(a.popPending, false);
}

// Stop at revs: no kill-switch afterfire bang on APN; existing 4T still bangs.
{
  const a = new ThumperSynth(FS, 1); a.applyVoice(apn);
  renderSeconds(a, 0.35, [5000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  a.event({ type: 'stop' });
  assert.equal(a.pendingAfterfire, -1, 'APN stop has no kill bang');
  const b = new ThumperSynth(FS, 1); b.applyVoice(four);
  renderSeconds(b, 0.35, [5000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  b.event({ type: 'stop' });
  assert.ok(b.pendingAfterfire >= 0, '4T kill bang preserved');
}

// Gear/neutral clunks suppressed for APN, preserved on 4T.
{
  const a = new ThumperSynth(FS, 2); a.applyVoice(apn);
  a.event({ type: 'sfx', name: 'shift', strength: 1 });
  assert.equal(a.excT2 + a.excT1 + a.excLever + a.excBlock, 0, 'APN shift clunk suppressed');
  const b = new ThumperSynth(FS, 2); b.applyVoice(four);
  b.event({ type: 'sfx', name: 'shift', strength: 1 });
  assert.ok(b.excT2 > 0, '4T shift clunk preserved');
}

// Runtime voice switching changes cadence back and forth and stays finite.
{
  const synth = new ThumperSynth(FS, 0x55aa55);
  synth.applyVoice(apn);
  synth.event({ type: 'voice', voice: four });
  assert.equal(synth.cycleDiv, 120, 'switch to 4T cycle divisor');
  let cycles = 0;
  const orig = synth._newCycle.bind(synth);
  synth._newCycle = () => { orig(); cycles++; };
  renderSeconds(synth, 0.3, [3000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  cycles = 0;
  const t0 = synth.time;
  renderSeconds(synth, 0.8, [3000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  const fourHz = cycles / (synth.time - t0);
  assert.ok(Math.abs(fourHz / 25 - 1) < 0.08, `switched 4T cadence ${fourHz.toFixed(1)} Hz`);

  synth.event({ type: 'voice', voice: apn });
  assert.equal(synth.cycleDiv, 60, 'switch back to 2T cycle divisor');
  cycles = 0;
  const t1 = synth.time;
  renderSeconds(synth, 0.8, [3000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  const twoHz = cycles / (synth.time - t1);
  assert.ok(Math.abs(twoHz / 50 - 1) < 0.08, `switched-back 2T cadence ${twoHz.toFixed(1)} Hz`);
}

// ── Tomos Automatic A35 Classic preset ──────────────────────────────────────
const a35v = buildVoice('tomos_a35');
assert.equal(VOICE_IDS.includes('tomos_a35'), true, 'A35 preset registered');
assert.equal(a35v.twoStroke, true);
assert.equal(a35v.idleRpm, 1900);
assert.equal(a35v.redlineRpm, 7500);
assert.equal(a35v.limiterRpm, 8500);
assert.equal(a35v.boreMm, 38);
assert.equal(a35v.strokeMm, 43);
assert.equal(a35v.cc, 49);
assert.equal(a35v.primaryRatio, 1);
assert.deepEqual(a35v.ratios, [25.4117, 16.1189]);
assert.equal(a35v.starter, 'kick');
assert.equal(a35v.cooling, 'air');
assert.equal(a35v.headerLen, 0.84);
assert.equal(a35v.evo, 112.5 / 360);
assert.equal(a35v.evc, 247.5 / 360);
assert.equal(a35v.ivo, 270 / 360);
assert.equal(a35v.ivc, 90 / 360);
assert.ok(a35v.ivo > a35v.ivc, 'A35 reed intake wraps across TDC');
assert.equal(a35v.tick, 0);
assert.equal(a35v.camChain, 0);
assert.equal(a35v.limiterCut, false);
assert.equal(a35v.killBang, false);
assert.equal(a35v.gearSfx, false);
assert.equal(a35v.overrunPops, false);
assert.equal(a35v.popProb, 0);
assert.equal(a35v.crackle, 0);
// The preset alone (no specs) agrees with the real A35 data sheet and physical model.
const a35Spec = buildVoice('tomos_a35', a35);
for (const k of ['twoStroke', 'idleRpm', 'redlineRpm', 'limiterRpm', 'boreMm', 'strokeMm', 'cc',
  'primaryRatio', 'headerLen', 'evo', 'evc', 'ivo', 'ivc', 'starter', 'cooling',
  'limiterCut', 'overrunPops', 'popProb', 'crackle', 'tick', 'camChain']) {
  assert.deepEqual(a35v[k], a35Spec[k], `A35 preset/specs disagree on ${k}`);
}
assert.deepEqual(a35v.ratios, a35Spec.ratios);
assert.equal(a35Spec.exhGain, a35v.exhGain, 'A35 2T preset gain not double-scaled by specs cc');
assert.equal(a35Spec.primaryTeeth, 11);
assert.ok(a35v.headerLen !== apn.headerLen && a35v.ivo !== apn.ivo && a35v.ratios[0] !== apn.ratios[0],
  'A35 pipe, intake timing and gearbox differ from APN 6');

// 2T cadence every revolution at 3000/6000 rpm, no missed fires.
for (const rpm of [3000, 6000]) {
  const two = measureCadence(a35v, rpm);
  const exp = rpm / 60;
  assert.ok(Math.abs(two.hz / exp - 1) < 0.06, `A35 cadence ${two.hz.toFixed(1)} Hz vs ${exp} at ${rpm} rpm`);
  assert.ok(two.fired >= two.cycles * 0.9, `A35 missed fires ${two.fired}/${two.cycles}`);
}

// A35 reed+piston intake (270°→90°): pulses near 270°, none at the APN 295° opening.
{
  const synth = new ThumperSynth(FS, 0x13579b);
  synth.applyVoice(a35v);
  const phis = [];
  const origTrigger = synth.pInt.trigger.bind(synth.pInt);
  synth.pInt.trigger = (...args) => { phis.push(synth.phi); return origTrigger(...args); };
  renderSeconds(synth, 0.8, [3000, 0.85, 0.5, 2, 1, 0, 1, 0]);
  assert.ok(phis.length > 20, 'A35 intake pulses rendered');
  assert.ok(phis.every((p) => p > 0.7 && p < 0.8), `A35 intake opened away from 270°: ${phis.slice(0, 5)}`);
}

// Display limiter 8500 / redline 7500: magneto engine, no spark cut above both.
{
  const synth = new ThumperSynth(FS, 0x2468ace);
  synth.applyVoice(a35v);
  let cycles = 0, fired = 0;
  const orig = synth._newCycle.bind(synth);
  synth._newCycle = () => { orig(); cycles++; if (synth.cycFired) fired++; };
  renderSeconds(synth, 1.0, [9000, 0.9, 0.5, 3, 1, 0, 1, 1]);
  assert.ok(cycles > 130, 'A35 limiter test rendered cycles');
  assert.ok(fired / cycles > 0.95, `A35 2T limiter cut fired=${fired}/${cycles}`);
  assert.equal(synth.limitCut, false, 'A35 has no electronic limiter cut');
}

// No synthetic overrun pops, kill-switch bang, or shift/neutral clunk.
{
  const a = new ThumperSynth(FS, 0xabc); a.applyVoice(a35v);
  let pops = 0;
  const origPop = a._pop.bind(a);
  a._pop = (...args) => { pops++; return origPop(...args); };
  renderSeconds(a, 1.0, [6000, 0, 0.5, 2, 1, 0, 1, 0]);
  assert.equal(pops, 0, 'A35 stock overrun has no synthetic pops');
  assert.equal(a.popPending, false);
  const b = new ThumperSynth(FS, 1); b.applyVoice(a35v);
  renderSeconds(b, 0.35, [6000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  b.event({ type: 'stop' });
  assert.equal(b.pendingAfterfire, -1, 'A35 stop has no kill bang');
  const c = new ThumperSynth(FS, 2); c.applyVoice(a35v);
  c.event({ type: 'sfx', name: 'shift', strength: 1 });
  c.event({ type: 'sfx', name: 'neutral', strength: 1 });
  assert.equal(c.excT2 + c.excT1 + c.excLever + c.excBlock, 0, 'A35 shift/neutral clunk suppressed');
}

// A35 waveform is genuinely distinct from APN 6 under identical conditions.
{
  const params = [3000, 0.85, 0.5, 2, 1, 0, 1, 0];
  const sa = new ThumperSynth(FS, 0x9e3779); sa.applyVoice(a35v);
  const sb = new ThumperSynth(FS, 0x9e3779); sb.applyVoice(apn);
  const ra = renderSeconds(sa, 1.0, params);
  const rb = renderSeconds(sb, 1.0, params);
  let diff = 0, sig = 0;
  for (let i = 0; i < ra.L.length; i++) {
    const d = ra.L[i] - rb.L[i];
    diff += d * d; sig += ra.L[i] * ra.L[i] + rb.L[i] * rb.L[i];
  }
  assert.ok(Math.sqrt(diff / sig) > 0.05, 'A35 and APN 6 waveforms are distinct');
}

// Runtime switching: APN 6 → A35 → 4T → A35, cadence and cycle divisor follow the voice.
{
  const synth = new ThumperSynth(FS, 0x55aa55);
  synth.applyVoice(apn);
  synth.event({ type: 'voice', voice: a35v });
  assert.equal(synth.cycleDiv, 60, 'switch to A35 keeps 2T cycle divisor');
  synth.event({ type: 'voice', voice: four });
  assert.equal(synth.cycleDiv, 120, 'switch to 4T cycle divisor');
  renderSeconds(synth, 0.3, [3000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  synth.event({ type: 'voice', voice: a35v });
  assert.equal(synth.cycleDiv, 60, 'switch back to A35 cycle divisor');
  let cycles = 0;
  const orig = synth._newCycle.bind(synth);
  synth._newCycle = () => { orig(); cycles++; };
  renderSeconds(synth, 0.25, [3000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  cycles = 0;
  const t0 = synth.time;
  renderSeconds(synth, 0.8, [3000, 0.8, 0.5, 2, 1, 0, 1, 0]);
  const hz = cycles / (synth.time - t0);
  assert.ok(Math.abs(hz / 50 - 1) < 0.08, `switched-back A35 cadence ${hz.toFixed(1)} Hz`);
}

console.log('apn-classic-test: ok at 44100 Hz (APN/A35 specs+presets, cadence, intake timing, no cuts/pops/kill/gear, distinct waveforms, switching, finite)');
