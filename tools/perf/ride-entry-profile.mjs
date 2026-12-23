// Optional production probes for ride-entry.mjs. Run this file once per build
// on the source revision to be tested. No timings ship with the application.
import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const name = process.argv[2];
  assert.match(name, /^[a-z0-9-]+$/);
  const mark = label => `performance.mark('${label}');`;
  await build({
    logLevel: 'error', build: { outDir: 'build/ride-entry/' + name },
    plugins: [{
      name: 'entry-timing',
      transform(code, id) {
        if (id.endsWith('/sim/rider.js')) return code
          .replace('return loadOutfit(', mark('outfit') + 'return loadOutfit(')
          .replace('.ready;', ".ready.finally(() => performance.mark('outfitReady'));");
        if (id.endsWith('/sim/ride-prep.js')) return code
          .replace('const queue = collect(model, viewer);', mark('collect') + '$&' + mark('collected'))
          .replace('done(true);', mark('packed') + '$&');
        if (id.endsWith('/sim/ride.js')) return code
          .replace('this.rider = new Rider(model, this.specs);', mark('dress') + '$&' + mark('dressed'))
          .replace('this._batches = this.world.quality', mark('batch') + '$&')
          .replace('this.active = true;', mark('batched') + '$&');
      },
    }],
    worker: { plugins: () => [{
      name: 'decode-timing',
      transform(code, id) {
        // The small copies a ride starts with; the full pictures arrive after the first frame.
        if (!id.split('?')[0].endsWith('/sim/world-textures.worker.js')) return;
        const timed = code
          .replace('const images = await starterSet();', 'const start = performance.now(); $& const decode = performance.now() - start;')
          .replace('photos: { images, slopes:', 'photos: { decode, total: performance.now() - start, images, slopes:');
        if (timed.split('decode').length !== 3) throw Error('The texture worker changed: update the decode timing');
        return timed;
      },
    }] },
  });
}

export function startProfile() {
  const jobs = window.jobs = {};
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      const kind = /\/(ground|world-textures|ride-prep)\.worker/.exec(url)?.[1];
      if (!kind) return;
      const job = jobs[kind] = { start: performance.now(), messages: 0 };
      this.addEventListener('message', ({ data }) => {
        job.messages++;
        job.duration = performance.now() - job.start;
        if (data.photos) Object.assign(job, { decode: data.photos.decode, total: data.photos.total });
      });
    }
  };
  window.longTasks = [];
  new PerformanceObserver(list => {
    for (const { startTime, duration } of list.getEntries()) window.longTasks.push([startTime, duration]);
  }).observe({ type: 'longtask', buffered: true });
}

export function profileRenderer() {
  const v = window.__app.viewer, r = v.renderer, gl = r.getContext();
  const stats = window.stats = { links: 0, textures: 0, bytes: 0, upload: 0, buffers: 0, bufferBytes: 0 };
  const events = window.events = [];
  const snapshot = () => ({ ...stats, programs: r.info.programs.length });
  for (const method of ['texSubImage2D', 'texImage2D', 'generateMipmap', 'linkProgram', 'bufferData']) {
    const original = gl[method];
    gl[method] = function (...args) {
      if (method === 'linkProgram') stats.links++;
      else if (method === 'bufferData') {
        stats.buffers++;
        stats.bufferBytes += args[1]?.byteLength ?? args[1] ?? 0;
      } else {
        const start = performance.now();
        const result = original.apply(this, args);
        const ms = performance.now() - start;
        if (method === 'generateMipmap') stats.upload += ms;
        else {
          const image = args[args.length - 1];
          if (image && typeof image === 'object') {
            stats.textures++;
            stats.bytes += image.byteLength ?? image.width * image.height * 4;
            stats.upload += ms;
          }
        }
        return result;
      }
      return original.apply(this, args);
    };
  }
  for (const [obj, method] of [[r, 'compile'], [v, 'render']]) {
    const original = obj[method];
    obj[method] = function (...args) {
      const start = performance.now(), before = snapshot();
      const result = original.apply(this, args);
      const { rideActive, ride } = window.__app;
      if (ride) events.push({ start, end: performance.now(), method, before, after: snapshot(),
        active: rideActive && !document.querySelector('#loading.on'), packed: ride._shadowBatch?.detail?.active,
        calls: r.info.render.calls, triangles: r.info.render.triangles, tone: r.toneMapping });
      return result;
    };
  }
}

export function finishProfile() {
  const marks = Object.fromEntries(performance.getEntriesByType('mark').map(e => [e.name, e.startTime]));
  const frames = window.events.filter(e => e.active && e.method === 'render');
  const gaps = frames.slice(1).map((e, i) => e.end - frames[i].end);
  const max = Math.max(...gaps), i = gaps.indexOf(max) + 1;
  const world = window.__app.ride.world;
  let worldBytes = 0;
  for (const t of [world.skyTex, world.rangeTex, world.foliageTex, world.treeTex,
    ...Object.values(world.groundTex), ...Object.values(world.slopeTex || {}), ...Object.values(world.misc), world.holeMask.tex, world._banner?.tex].filter(Boolean)) {
    const { width, height, data } = t.image;
    const stride = data ? data.byteLength / (width * height) : 4;
    for (let w = width, h = height;; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
      worldBytes += w * h * stride;
      if (!t.generateMipmaps || (w === 1 && h === 1)) break;
    }
  }
  return { jobs: window.jobs, marks, longTasks: window.longTasks, worldBytes,
    frames: frames.length, gaps, renderMs: frames.map(e => e.end - e.start), max, over50: gaps.filter(n => n > 50).length,
    p95: gaps.toSorted((a,b) => a-b)[Math.floor(gaps.length * .95)],
    first: frames[0], worst: frames[i], previous: frames[i - 1], distant: frames.find(e => e.packed),
    last: frames.at(-1), setup: window.events.filter(e => (!e.active && e.tone === window.__app.viewer.rideToneMapping) || e.method === 'compile'),
    slow: frames.filter((e,i) => gaps[i - 1] > 50 || e.before.links !== e.after.links) };
}
