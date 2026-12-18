// Sound Compare — offline render worker (keeps the page responsive while the model renders a clip).
// Message in:  { id, ...job } (see sound-compare-drive.js renderClip)
// Message out: { id, ok, L, R, fs, stats } (buffers transferred) or { id, ok: false, error }
import { renderClip } from './sound-compare-drive.js';

self.onmessage = (ev) => {
  const job = ev.data;
  try {
    const r = renderClip(job);
    self.postMessage({ id: job.id, ok: true, ...r }, [r.L.buffer, r.R.buffer]);
  } catch (err) {
    self.postMessage({ id: job.id, ok: false, error: String(err && err.stack || err) });
  }
};
