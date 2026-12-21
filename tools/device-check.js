// Device-local benchmark. The live game runs in its own full-viewport frame,
// which is discarded between tests so callbacks and audio cannot accumulate.
import { BIKES, bikeById } from '../src/bikes/registry.js';
import {
  buildMonitorWorkletSource, summarizeIntervals, summarizeWindows, formatWindow,
  evaluateAudioContinuity, DEFAULT_GAP_MS, DEFAULT_SILENCE, WINDOW_MS,
  createRideProgress, PROGRESS_STALL_MS, PROGRESS_MIN_METRES,
} from './device-measure.js';

const $ = id => document.getElementById(id);
const DEFAULT_BIKE = bikeById('xr650r') || BIKES[0];
const PROCESSOR = 'device-check-monitor';
let current = null;
let activeAudio = null;

// Populate the selector from the registry without loading any bike module.
// A valid ?bike=<id> preselects that bike; unknown ids fall back to the XR650R.
const bikeSelect = $('bike');
for (const bike of BIKES) {
  const option = document.createElement('option');
  option.value = bike.id;
  option.textContent = bike.name;
  bikeSelect.append(option);
}
const requestedBike = bikeById(new URLSearchParams(location.search).get('bike') || '');
const initialBike = requestedBike || DEFAULT_BIKE;
bikeSelect.value = initialBike.id;
const showBikeName = () => {
  const bike = bikeById(bikeSelect.value) || DEFAULT_BIKE;
  $('bike-name').textContent = bike.name;
  return bike;
};
showBikeName();
bikeSelect.addEventListener('change', showBikeName);

function unavailableMonitor(reason) {
  const result = evaluateAudioContinuity({ available: false, reason });
  return {
    async read() { return result; },
    teardown() {},
  };
}

// Tap the live game's final speaker feed (hub.recordingOutput) with counters only.
// No microphone, no samples retained, no uploads. Cleanup removes only this tap.
async function startAudioMonitor(app, isCurrent) {
  const hub = app?.sound;
  const source = hub?.recordingOutput;
  const ctx = source?.context;
  if (!hub || !source || !ctx) return unavailableMonitor('audio unavailable');
  if (ctx.state !== 'running') return unavailableMonitor('audio ' + ctx.state);
  if (hub.muted) return unavailableMonitor('audio muted');
  if (!(hub.volume > 0)) return unavailableMonitor('audio volume is zero');
  if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return unavailableMonitor('AudioWorklet unavailable');
  }

  let node = null, silent = null, stopped = false, processorError = '';
  const teardown = () => {
    if (stopped) return;
    stopped = true;
    if (node) {
      node.onprocessorerror = null;
      try { node.port.onmessage = null; } catch { /* already closed */ }
      try { source.disconnect(node); } catch { /* graph torn down */ }
      try { node.disconnect(); } catch { /* graph torn down */ }
      try { node.port.close(); } catch { /* already closed */ }
    }
    if (silent) {
      try { silent.disconnect(); } catch { /* graph torn down */ }
    }
    node = null; silent = null;
  };

  let url = '';
  try {
    url = URL.createObjectURL(new Blob([buildMonitorWorkletSource(PROCESSOR)], { type: 'text/javascript' }));
    let timer;
    try {
      await Promise.race([
        ctx.audioWorklet.addModule(url),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Audio monitor timed out')), 3000); }),
      ]);
    } finally {
      clearTimeout(timer);
    }
    if (!isCurrent()) { teardown(); return unavailableMonitor('audio monitor cancelled'); }
    node = new AudioWorkletNode(ctx, PROCESSOR, {
      numberOfInputs: 1, numberOfOutputs: 1,
      processorOptions: { gapMs: DEFAULT_GAP_MS, silenceThreshold: DEFAULT_SILENCE },
    });
    silent = ctx.createGain();
    silent.gain.value = 0;
    node.onprocessorerror = () => { processorError = 'Audio monitor failed'; };
    source.connect(node);
    node.connect(silent);
    silent.connect(ctx.destination);
  } catch (e) {
    teardown();
    return unavailableMonitor(e?.message || 'Audio monitor failed');
  } finally {
    if (url) URL.revokeObjectURL(url);
  }

  return {
    begin() {
      if (!stopped) {
        try { node.port.postMessage('reset'); }
        catch { processorError = 'Audio monitor could not start'; }
      }
    },
    async read(expectedSeconds) {
      if (stopped) return evaluateAudioContinuity({ available: false, reason: 'audio monitor stopped' }, { expectedSeconds });
      if (processorError) return evaluateAudioContinuity({ available: false, reason: processorError }, { expectedSeconds });
      if (hub.recordingOutput !== source || hub.context !== ctx) {
        return evaluateAudioContinuity({ available: false, reason: 'audio output changed during test' }, { expectedSeconds });
      }
      const reply = await new Promise(resolve => {
        let done = false;
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          try { node.port.onmessage = null; } catch { /* closed */ }
          resolve(null);
        }, 900);
        node.port.onmessage = event => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(event.data);
        };
        try { node.port.postMessage('read'); }
        catch {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
      if (!reply) {
        return evaluateAudioContinuity({ available: false,
          reason: processorError || 'audio monitor did not reply' }, { expectedSeconds });
      }
      return evaluateAudioContinuity({
        available: true,
        state: ctx.state,
        muted: hub.muted,
        volume: hub.volume,
        peak: reply.peak,
        gaps: reply.gaps,
        frames: reply.frames,
        inactiveBlocks: reply.inactiveBlocks,
        signalFrames: reply.signalFrames,
        invalidFrames: reply.invalidFrames,
        sampleRate: reply.sampleRate,
        gapMs: reply.gapMs,
        silenceThreshold: reply.silenceThreshold,
      }, { expectedSeconds });
    },
    teardown,
  };
}

function finish(frame, message = '') {
  if (current !== frame) return;
  current = null;
  if (activeAudio) {
    activeAudio.teardown();
    activeAudio = null;
  }
  frame.remove();
  $('live').hidden = true;
  $('start').disabled = false;
  $('message').textContent = message;
  if (message) $('intro').hidden = false;
}

async function report(frame, app, audioMonitor, intervals, garageMs, entryMs, seconds, requested, startSize) {
  const audio = await audioMonitor.read(seconds);
  if (current !== frame) return;
  audioMonitor.teardown();
  if (activeAudio === audioMonitor) activeAudio = null;
  const summary = summarizeIntervals(intervals);
  const windows = summarizeWindows(intervals);
  const fps = summary.avgFps ?? 0;
  const { viewer, ride, sound, model } = app;
  const audioEngine = sound ? (sound.engine || 'none') : 'unavailable';
  const audioMode = sound ? (sound.mode || 'none') : 'unavailable';
  const audioState = sound?.context?.state || 'unavailable';
  const endSize = frame.clientWidth+'×'+frame.clientHeight;
  const windowLabel = (WINDOW_MS / 1000) + ' s';
  const details = [
    'Thumper Garage · '+model.name+' ['+model.id+'] · '+seconds+' s',
    'Graphics '+requested+' ('+viewer.quality+'), world '+ride.world.quality,
    'Viewport '+startSize+(startSize===endSize?'':' → '+endSize)+', end pixel ratio '+viewer.pixelRatio.toFixed(2),
    'Garage load '+garageMs+' ms, ride entry '+entryMs+' ms, texture worker '+(ride.world.buildTimes.textureWorker?'on':'off'),
    'Average '+fps.toFixed(1)+' FPS, p50 '+summary.p50.toFixed(1)+' ms, p95 '+summary.p95.toFixed(1)+' ms, p99 '+summary.p99.toFixed(1)+' ms',
    summary.over50ms+' of '+intervals.length+' frames over 50 ms',
    'First '+windowLabel+' '+formatWindow(windows.first)+' · final '+windowLabel+' '+formatWindow(windows.final),
    audio.summary,
    'Distance '+Math.round(ride.trip)+' m, audio engine '+audioEngine+' ('+audioMode+'), state '+audioState,
  ];
  $('fps').textContent = fps.toFixed(1);
  $('p95').textContent = summary.p95.toFixed(1)+' ms';
  $('load').textContent = (entryMs/1000).toFixed(2)+' s';
  $('hitches').textContent = String(summary.over50ms);
  $('first-window').textContent = formatWindow(windows.first);
  $('final-window').textContent = formatWindow(windows.final);
  $('audio').textContent = audio.label;
  $('audio').dataset.status = audio.status;
  $('description').textContent = details.slice(0,3).join(' · ');
  $('summary').value = details.join('\n');
  $('summary').hidden = true;
  $('copy').textContent = 'Copy results';
  $('result').hidden = false;
  finish(frame);
  $('copy').focus();
}

async function start() {
  if (current) return;
  const seconds = Number($('seconds').value);
  const requested = $('quality').value;
  const bike = bikeById(bikeSelect.value) || DEFAULT_BIKE;
  const frame = document.createElement('iframe');
  current = frame;
  $('start').disabled = true;
  $('intro').hidden = true;
  $('message').textContent = '';
  $('live').hidden = false;
  $('status').textContent = 'Loading garage…';
  // Resolve relative to the tools page on both local and subdirectory deployments.
  const url = new URL('../index.html', location.href);
  url.searchParams.set('bike',bike.id);
  url.searchParams.set('game','free');
  if (requested!=='auto') url.searchParams.set('quality',requested);
  frame.src = url.href;
  frame.title = 'Automatic '+bike.name+' ride';
  frame.inert = true;
  frame.tabIndex = -1;
  const loadStart = performance.now();
  document.body.append(frame);
  const startSize = frame.clientWidth+'×'+frame.clientHeight;
  const deadline = loadStart+90000;
  try {
    while (current===frame && !frame.contentWindow.__ready) {
      if (performance.now()>deadline) throw Error('Garage loading timed out.');
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    if (current!==frame) return;
    const garageMs = Math.round(performance.now()-loadStart);
    const app = frame.contentWindow.__app;
    const loaded = app?.model;
    if (!loaded || loaded.id!==bike.id || app.state?.bikeId!==bike.id) {
      throw Error(bike.name+' failed to load'+(loaded?.name?' (got '+loaded.name+').':'.'));
    }
    if (/placeholder/i.test(loaded.name || '')) throw Error(bike.name+' failed to load (placeholder shown).');
    $('status').textContent = 'Building trail…';
    const startEntry = performance.now();
    await app.setMode('ride');
    if (current!==frame) return;
    const entryMs = Math.round(performance.now()-startEntry);
    if (!app.rideActive) throw Error('Ride failed to load.');
    if (app.ride.menu?.open || app.ride.game.mode !== 'free') app.ride.startMode('free');
    app.ride.setAutopilot(true);
    // The test controls the bike. Avoid showing inactive pedals behind Stop.
    const buttons = frame.contentDocument.querySelector('.ride-touch');
    if (buttons) buttons.style.visibility = 'hidden';
    const audioMonitor = await startAudioMonitor(app, () => current === frame);
    if (current!==frame) { audioMonitor.teardown(); return; }
    activeAudio = audioMonitor;
    const intervals = [];
    let last, nextLabel = 0;
    const warmUntil = performance.now()+1000;
    const progress = createRideProgress({ stallMs: PROGRESS_STALL_MS, minMetres: PROGRESS_MIN_METRES });
    const rideId = app.ride;
    let motion = null;
    const tick = t => {
      if (current!==frame) return;
      if (!app.rideActive || app.viewer.renderer.getContext().isContextLost()) {
        finish(frame,'Ride interrupted. Try low graphics.'); return;
      }
      if (t>=warmUntil) {
        if (last===undefined) audioMonitor.begin?.();
        else intervals.push(t-last);
        last=t;
        const p = app.ride.phys;
        motion = progress.observe({
          now: t,
          rideId,
          active: app.rideActive && !app.viewer.renderer.getContext().isContextLost(),
          paused: !!app.ride.menu?.open,
          hidden: document.hidden,
          pos: p?.pos,
          trip: app.ride.trip,
        });
        if (motion.status === 'stalled') {
          const secs = Math.round(motion.stallMs / 1000);
          finish(frame, motion.progressCount > 0
            ? `The bike stopped moving for ${secs} s. Please retry.`
            : `The bike did not start moving for ${secs} s. Please retry.`);
          return;
        }
        if (t>=nextLabel) {
          $('status').textContent = 'Auto ride · '+Math.max(0,Math.ceil(seconds-(t-warmUntil)/1000))+' s left';
          nextLabel=t+250;
        }
        if (intervals.length && t-warmUntil>=seconds*1000) {
          if (motion?.progressCount === 0 && app.ride.trip < motion.minMetres) finish(frame,'The bike did not start moving. Please retry.');
          else report(frame,app,audioMonitor,intervals,garageMs,entryMs,seconds,requested,startSize)
            .catch(error => finish(frame, error.message || 'Could not collect the ride data.'));
          return;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch (e) {
    finish(frame,e.message || 'Test failed to start.');
  }
}
$('start').onclick = start;
$('stop').onclick = () => { if (current) finish(current,'Stopped.'); };
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && current) finish(current,'The tab was hidden. Keep it open for the full test.');
});
$('again').onclick = ()=>{
  $('result').hidden = true;
  $('intro').hidden = false;
  $('start').focus();
};
$('copy').onclick = async ()=>{
  try {
    await navigator.clipboard.writeText($('summary').value);
    $('copy').textContent = 'Copied';
  } catch {
    $('summary').hidden = false;
    $('summary').select();
  }
};
