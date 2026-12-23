// How often a picture is drawn and how many pixels it has. Pure functions and one small class, no DOM and no three.js.
//
// A MacBook Pro offers 120 refreshes a second and about 8 million pixels. Drawing all of them keeps the graphics
// chip busy the whole time, so the viewer picks every n-th refresh and a pixel budget instead.

/** The player's choice (viewer.setGraphics). fps: what moves · calmFps: what does not need more · megapixels per frame. */
export const GRAPHICS = {
  cool: { quality: 'medium', fps: 36, calmFps: 30, garage: 2.6, ride: 1.7, phoneRatio: 1 },
  balanced: { quality: 'medium', fps: 60, calmFps: 30, garage: 4.2, ride: 2.8, phoneRatio: 1.25 },
  best: { quality: 'high', fps: 60, calmFps: 60, garage: Infinity, ride: Infinity, phoneRatio: 2 },
};
export const GRAPHICS_MODES = Object.keys(GRAPHICS);
export const graphicsMode = (value) => (Object.hasOwn(GRAPHICS, value) ? value : 'balanced');

/**
 * Refreshes per drawn frame: the whole number whose frame time comes nearest to the wanted one. Too slow counts
 * more than too fast, so 75 and 90 Hz screens keep every refresh and 60 Hz never drops to 30.
 * 60 → 1 · 75 → 1 · 90 → 1 · 120 → 2 · 144 → 2 · 240 → 4 (for 60 a second)
 */
export function refreshesPerFrame(hz, fps) {
  const want = hz / fps, below = Math.max(1, Math.floor(want));
  return below + 1 - want < (want - below) / 1.4 ? below + 1 : below;
}

/** Decides at every screen refresh whether it is time for the next frame. */
export class FramePacer {
  constructor() { this._d = new Float64Array(60); this.reset(); }

  reset() { this._n = 0; this._ts = null; this._sum = 0; this.period = 0; this.screen = 0; this._idle = 0; this._idleSum = 0; this._every = new Map(); }

  /**
   * Call on every refresh with its timestamp (ms). idle: nothing was drawn since the last one. Only then do the
   * callbacks show the screen's own rate; an overloaded computer slows them down and looks like a slow screen.
   */
  observe(ts, idle = false) {
    const d = this._ts == null ? 0 : ts - this._ts;
    this._ts = ts;
    if (!(d > 0) || d > 60) { this._idle = 0; return; } // the first one, a hidden tab or a long hitch
    this._idle = idle ? this._idle + 1 : 0;
    if (this._idle <= 5) this._idleSum = 0; // the last picture may still be on its way
    else if ((this._idleSum += d) && this._idle === 35) { this.screen = this._idleSum / 30; this._idle = 0; }
    // The mean over a second, not the latest interval: timers that alternate 8 and 25 ms are still a 60 Hz screen.
    const i = this._n++ % this._d.length;
    this._sum += d - this._d[i];
    this._d[i] = d;
    if (this._n >= 8) this.period = this._sum / Math.min(this._n, this._d.length);
  }

  /**
   * Refreshes per frame for this rate. A new value has to hold for 15 refreshes, so a hitch changes nothing.
   * within: pictures that can only come with an update, for updates at that rate. They stay a whole number of updates.
   */
  every(fps, within = 0) {
    if (!this.period) return 1;
    const base = within ? this.every(within) : 1;
    const n = base * refreshesPerFrame(1000 / this.period / base, fps);
    const key = within * 1000 + fps;
    let e = this._every.get(key);
    if (!e) this._every.set(key, (e = { n, next: n, since: this._n }));
    if (n !== e.next) { e.next = n; e.since = this._n; }
    if (e.next !== e.n && this._n - e.since >= 15) e.n = e.next;
    return e.n;
  }

  /** Is this refresh a frame, when the last one was at `last` (ms)? A refresh the browser missed is made up at once. */
  due(ts, last, fps, within) {
    const n = this.every(fps, within);
    return n === 1 || last == null || ts - last >= (n - 0.5) * this.period;
  }

  /**
   * The time between frames (s) that this computer should manage. Never taken from slow callbacks alone: without a
   * known screen rate, anything well above the wanted time counts as late.
   */
  expected(fps, within = 0) {
    if (this.screen) {
      const base = within ? refreshesPerFrame(1000 / this.screen, within) : 1;
      return base * refreshesPerFrame(1000 / this.screen / base, fps) * this.screen / 1000;
    }
    const got = this.every(fps, within) * (this.period || 1000 / 60) / 1000;
    return got <= 1.21 / fps ? got : 1 / fps;
  }
}

/** Device pixels per CSS pixel for a canvas of w × h, within the budget. Steps of 0.05 downwards, never below `floor`. */
export function budgetRatio(w, h, screenRatio, megapixels, floor = 0.75) {
  const fit = Math.floor(Math.sqrt(megapixels * 1e6 / Math.max(1, w * h)) * 20 + 1e-6) / 20;
  return Math.min(screenRatio, Math.max(floor, fit));
}

const STEPS = [1, 0.85, 0.72, 0.6];

/**
 * Sheds pixels while frames come late and takes them back carefully. The budget is the ceiling: a fast computer is
 * never given more to do, and a step that was too slow is not tried again for five minutes.
 */
export class PixelShedder {
  constructor() { this.reset(); }
  reset() { this.step = 0; this._late = 0; this._good = 0; this._bad = Infinity; this._badAt = 0; }
  get scale() { return STEPS[this.step]; }

  /** One second of frames: mean and expected frame time (s), now (ms). Returns -1 (fewer pixels), 1 (more) or 0. */
  second(mean, expected, now) {
    if (mean > expected * 1.25 && mean > 1 / 52) {
      this._good = 0;
      if (++this._late < 2 || this.step >= STEPS.length - 1) return 0;
      this._bad = this.step; this._badAt = now; this._late = 0; this.step++;
      return -1;
    }
    this._late = 0;
    if (mean > expected * 1.08) { this._good = 0; return 0; }
    if (++this._good < 20 || !this.step || (this.step - 1 === this._bad && now - this._badAt < 300000)) return 0;
    this._good = 0; this.step--;
    return 1;
  }
}
