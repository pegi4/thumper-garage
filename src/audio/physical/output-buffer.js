// ─────────────────────────────────────────────────────────────────────────────
// Output buffer length per device. When another thread holds up the audio thread for longer than the buffer, the browser
// plays silence for one buffer: a tick no offline render shows. A longer buffer survives that but the throttle is heard
// later. Every device starts at a short buffer and keeps it unless it loses audio in visit after visit; a longer buffer
// is given back once the engine has run cleanly for a while (a running AudioContext cannot change its buffer, so every
// change waits for the next visit).
//
// Measured on a 16-thread desktop, engine at full throttle, from second 2 on. Machine half busy: no losses with any
// buffer, and the throttle is heard 24 ms late at 'interactive', 48 ms at 0.02, 80–100 ms at 0.03. Machine overloaded:
// 3–26 losses in five seconds at 'interactive', 0–4 at 0.025. So a longer buffer is for devices that need it.
//
//   burst six losses inside twenty seconds. One burst is a hiccup (a download, another app) and changes nothing.
//   bad   a visit with two bursts, ten seconds to three minutes apart.
//   up    two bad visits with less than CLEAN minutes of running engine between them: one step longer.
//   down  CLEAN minutes of running engine without a bad visit: one step shorter, on trial. If the trial fails,
//         the step comes back after a single bad visit and the next trial waits twice as long, at most CLEAN_MAX minutes.
// ─────────────────────────────────────────────────────────────────────────────
const STEPS = ['interactive', 0.02, 0.03, 0.045];
const KEY = 'tg.audioBuffer';
const CLEAN = 10, CLEAN_MAX = 80; // minutes of running engine
const SETTLE = 4000;              // ms after an engine start or a hidden tab: code still compiles, pages still load
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export class OutputBuffer {
  constructor({ touch = isTouch(), storage = store() } = {}) {
    this.storage = storage; this.base = touch ? 1 : 0;
    let s = null; try { s = JSON.parse(storage?.getItem(KEY)); } catch { /* private mode or damaged */ }
    const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
    // step for the next visit, clean minutes so far, minutes wanted before a step down, last visit was bad, step on trial
    this.next = { step: num(Math.round(s?.step), this.base, STEPS.length - 1, this.base), clean: num(s?.clean, 0, CLEAN_MAX, 0), need: num(s?.need, CLEAN, CLEAN_MAX, CLEAN), bad: s?.bad === true, trial: s?.trial === true };
    this.step = this.next.step; // this visit's
    this.wasBad = this.next.bad; this.onTrial = this.next.trial;
    this.t = null; this.lost = 0; this.burst = NaN; this.failed = false; this.kept = 0;
  }
  get latencyHint() { return STEPS[this.step]; }

  _save() { try { this.storage?.setItem(KEY, JSON.stringify(this.next)); } catch { /* private mode */ } }

  /** About twice a second. stats = AudioContext.playbackStats (Chrome); without it nothing changes. running = the engine runs. */
  watch(stats, now, running = true) {
    const n = stats?.underrunEvents;
    if (!Number.isFinite(n)) return;
    if (!running || this.t == null || now - this.last > 1500) { this.t = running ? now : null; this.last = this.since = now; this.lost = n; return; }
    const dt = now - this.last; this.last = now;
    if (now - this.t < SETTLE) { this.lost = n; this.since = now; return; }
    if (n - this.lost >= 6) {
      const gap = now - this.burst;
      if (gap >= 10000 && gap <= 180000) this._bad();
      if (!(gap < 10000)) this.burst = now;
      this.lost = n; this.since = now;
    }
    if (now - this.since > 20000) { this.lost = n; this.since = now; }
    this.next.clean += dt / 60000;
    if (this.next.clean >= this.next.need) this._good();
    else if ((this.kept += dt) >= 30000) { this.kept = 0; this._save(); }
  }

  /** judged once per visit, against the buffer this visit runs with */
  _bad() {
    const s = this.next;
    s.clean = 0;
    if (!this.failed) {
      this.failed = true;
      const up = this.wasBad || this.onTrial;
      if (this.onTrial) s.need = Math.min(CLEAN_MAX, 2 * s.need);
      s.step = Math.min(STEPS.length - 1, this.step + (up ? 1 : 0));
      s.bad = !up; s.trial = false;
    }
    this._save();
  }

  _good() {
    const s = this.next;
    s.clean = 0;
    if (s.bad) { s.bad = this.wasBad = false; } // the losses were a one-off
    else if (s.step === this.step) { // one step shorter per visit
      s.trial = s.step > this.base;
      if (s.trial) s.step--; else s.need = CLEAN;
    }
    this._save();
  }
}
