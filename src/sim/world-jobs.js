// One-use module workers. Failure, timeout and cancellation all unblock the
// consumer. A missing result uses the same generator on the main thread.
// `ready` resolves with the first message (or its failure). A texture worker keeps
// delivering full pictures into job.data after that; `settled` resolves at the end.
function launch(makeWorker, input, more = null) {
  if (typeof Worker === 'undefined') return null;
  let worker, timer, ready, settled;
  const job = {
    data: null,
    ready: new Promise(done => { ready = done; }),
    settled: new Promise(done => { settled = done; }),
    cancel() {
      clearTimeout(timer);
      worker?.terminate();
      worker = null;
      ready();
      settled();
    },
  };
  try {
    worker = makeWorker();
    worker.onmessage = ({ data }) => {
      if (!worker) return; // already cancelled
      if (job.data) more(job.data, data);
      else job.data = data;
      clearTimeout(timer);
      if (!more || data.done) job.cancel(); else ready();
    };
    worker.onmessageerror = job.cancel;
    worker.onerror = event => { event.preventDefault(); job.cancel(); };
    timer = setTimeout(job.cancel, 12000);
    worker.postMessage(input);
  } catch {
    job.cancel();
  }
  return job;
}

/** Store one late picture. `full` lists what has replaced its small copy (world.js adoptPhotos). */
function addPhoto({ photos }, { photo, slopes }) {
  if (photo) photos.images[photo.name] = photo.image;
  if (slopes) photos.slopes[slopes.key] = slopes;
  const name = photo?.name ?? (slopes && 'slopes-' + slopes.key);
  if (name) (photos.full ??= new Set()).add(name);
}

export function startTextureJob(seed, quality = 'high') {
  return launch(() => new Worker(new URL('./world-textures.worker.js', import.meta.url), { type: 'module' }), { seed, quality }, addPhoto);
}

function create(seed, quality, parallel) {
  const textures = startTextureJob(seed, quality);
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
  if (!jobs?.ground?.data || !jobs.textures?.data || pending || globalThis.document?.hidden) {
    jobs?.cancel(); // pictures may still be downloading for a ride that is over
    return;
  }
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
