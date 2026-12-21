// One-use module workers. Failure, timeout and cancellation all unblock the
// consumer. A missing result uses the same generator on the main thread.
function launch(makeWorker, input) {
  if (typeof Worker === 'undefined') return null;
  let worker, timer, resolve;
  const job = {
    data: null,
    ready: new Promise(done => { resolve = done; }),
    cancel: () => finish(null),
  };
  function finish(data) {
    if (!resolve) return;
    clearTimeout(timer);
    worker?.terminate();
    job.data = data;
    resolve();
    worker = resolve = null;
  }
  try {
    worker = makeWorker();
    worker.onmessage = event => finish(event.data);
    worker.onmessageerror = job.cancel;
    worker.onerror = event => { event.preventDefault(); job.cancel(); };
    timer = setTimeout(job.cancel, 12000);
    worker.postMessage(input);
  } catch {
    job.cancel();
  }
  return job;
}

export function startTextureJob(seed) {
  return launch(() => new Worker(new URL('./world-textures.worker.js', import.meta.url), { type: 'module' }), seed);
}

function create(seed, quality, parallel) {
  const textures = startTextureJob(seed);
  const ground = parallel ? launch(() => new Worker(new URL('./ground.worker.js', import.meta.url), { type: 'module' }), { seed, quality }) : null;
  return { seed, quality, textures, ground,
    cancel() { textures?.cancel(); ground?.cancel(); },
  };
}

// Exactly one seed and graphics level. Reuse only immutable CPU buffers, never
// live meshes, physics, breakable props, textures or renderer state.
let pending, expiry;
export function releasePreparation() {
  pending?.cancel();
  pending = null;
  clearTimeout(expiry);
}

export function prepareRide(seed, quality) {
  if (pending?.seed === seed && pending.quality === quality) return;
  releasePreparation();
  pending = create(seed, quality, true);
  expiry = setTimeout(releasePreparation, 90000);
}

// BufferAttributes and DataTextures are recreated, but they can reference
// the same read-only arrays after a restart or a bike switch.
export function returnRideBuffers(jobs) {
  if (!jobs?.ground?.data || !jobs.textures?.data || pending || globalThis.document?.hidden) return;
  pending = jobs;
  expiry = setTimeout(releasePreparation, 60000);
}

export function acquireRide(seed, quality) {
  if (pending?.seed === seed && pending.quality === quality) {
    const jobs = pending;
    pending = null;
    clearTimeout(expiry);
    return jobs;
  }
  releasePreparation();
  // On direct entry keep local terrain generation overlapped with textures.
  return create(seed, quality, false);
}
