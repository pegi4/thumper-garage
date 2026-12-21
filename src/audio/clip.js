import { h } from '../ui/dom.js';
import { ClipWav, clipName } from './clip-wav.js';
import tapUrl from './clip.worklet.js?worker&url';
import './clip.css';

const LIMIT = 20;
const UNAVAILABLE = 'Recording needs a browser with AudioWorklet on HTTPS or localhost.';

// One control per garage, reattached when the engine panel rebuilds for a new bike.
export function createClipRecorder(unlockSound) {
  let take = null, url = '', filename = '';
  const player = h('audio', { preload: 'none' }); // separate from the captured Web Audio graph
  const record = h('button.btn', { onclick: () => take ? stop() : start() }, 'Start recording');
  const elapsed = h('span', { role: 'timer', 'aria-label': 'Clip duration' }, LIMIT + 's max');
  const play = h('button.btn', { disabled: true, onclick: async () => {
    if (!player.paused) return player.pause();
    try { await player.play(); }
    catch (error) { if (error.name !== 'AbortError') notice.textContent = 'Preview unavailable. Save the WAV to listen.'; }
  } }, 'Play');
  player.onplay = () => { play.textContent = 'Pause'; };
  player.onpause = () => { play.textContent = 'Play'; };
  const save = h('button.btn', { disabled: true, onclick: () => h('a', { href: url, download: filename }).click() }, 'Save WAV');
  const notice = h('p', { role: 'status' });
  const label = h('p');
  const el = h('div.clip', { role: 'group', 'aria-label': 'Engine sound clip',
    // Keep Space available for revving after a pointer click, and for native button
    // activation when a keyboard user tabs into the controls.
    onclick: e => { if (e.detail && e.target.tagName === 'BUTTON') e.target.blur(); },
    onkeydown: e => { if (e.key === ' ') e.stopPropagation(); } },
    h('div.clip-controls', record, elapsed, play, save), notice, label);

  function finish(session, message = '') {
    if (take !== session) return;
    take = null;
    clearTimeout(session.timeout);
    if (session.node) {
      // Only remove this tap, never the existing route to the speakers.
      try { session.source.disconnect(session.node); } catch { /* hub torn down */ }
      session.node.onprocessorerror = null;
      session.node.port.onmessage = null;
      session.node.port.close();
      session.source.context.removeEventListener('statechange', stop);
    }
    const wav = session.wav;
    if (!message && wav) {
      const blob = wav.blob();
      if (wav.frames < wav.rate / 10) message = 'Clip too short. Record for at least 0.1 s.';
      else if (!blob) message = 'No sound captured. Start the engine and try again.';
      else {
        const next = URL.createObjectURL(blob);
        if (url) URL.revokeObjectURL(url);
        player.src = url = next;
        filename = session.name;
        label.textContent = filename + ' · ' + (wav.frames / wav.rate).toFixed(1) + ' s';
      }
    }
    notice.textContent = message;
    play.disabled = save.disabled = !url;
    record.disabled = false;
    record.textContent = 'Start recording';
    record.setAttribute('aria-pressed', 'false');
    elapsed.textContent = LIMIT + 's max';
  }

  function stop() {
    player.pause();
    if (!take || take.stopping) return;
    if (!take.node) return finish(take);
    take.stopping = true;
    record.disabled = true;
    clearTimeout(take.timeout);
    // Flush the partial block. A closed or suspended context may never reply.
    take.node.port.postMessage('stop');
    take.timeout = setTimeout(finish, 500, take);
  }

  async function start() {
    player.pause();
    if (url) player.currentTime = 0;
    const session = take = {};
    play.disabled = save.disabled = true;
    record.textContent = 'Stop recording';
    record.setAttribute('aria-pressed', 'true');
    notice.textContent = '';
    elapsed.textContent = 'Wait…';
    session.timeout = setTimeout(finish, 5000, session, 'Audio did not start. Try again.');
    try {
      const hub = await unlockSound();
      if (take !== session) return;
      const source = hub?.recordingOutput, ctx = source?.context;
      if (!ctx?.audioWorklet || typeof AudioWorkletNode === 'undefined' || !URL.createObjectURL) return finish(session, UNAVAILABLE);
      if (hub.muted || !hub.volume) return finish(session, 'Turn up the sound before recording.');
      session.source = source;
      if (ctx.state === 'suspended') await ctx.resume();
      await ctx.audioWorklet.addModule(tapUrl);
      if (take !== session) return;
      if (ctx.state !== 'running' || hub.recordingOutput !== source) return finish(session, 'Audio interrupted. Try again.');
      session.name = clipName(hub.bikeId, hub.isPhysical ? hub.exhaustId : 'classic');
      const wav = session.wav = new ClipWav(ctx.sampleRate);
      const node = session.node = new AudioWorkletNode(ctx, 'garage-clip', {
        numberOfOutputs: 0, processorOptions: { frames: LIMIT * wav.rate },
      });
      node.onprocessorerror = () => finish(session, 'Recording interrupted. Try again.');
      node.port.onmessage = ({ data }) => {
        if (take !== session) return;
        wav.append(data);
        elapsed.textContent = (wav.frames / wav.rate).toFixed(1) + 's';
        if (data.done) finish(session);
      };
      ctx.addEventListener('statechange', stop);
      source.connect(node);
      clearTimeout(session.timeout);
      session.timeout = setTimeout(stop, (LIMIT + 1) * 1000);
    } catch { finish(session, 'Could not start recording. Try again.'); }
  }

  window.addEventListener('tg:sound', ({ detail }) => {
    if (detail.type === 'engine' && (!take || take.source)) stop();
  });
  const app = document.getElementById('app');
  if (app) new MutationObserver(stop).observe(app, { attributes: true, attributeFilter: ['data-mode'] });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', e => {
    stop();
    if (!e.persisted) {
      if (take) finish(take, 'Leaving garage');
      if (url) URL.revokeObjectURL(url);
    }
  });
  return { el, stop };
}
