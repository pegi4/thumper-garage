// One line of speech for the ride: goals, tricks, splits and short notes wait for each other instead of stacking up.
// No DOM (hud.js draws `current` in the one message slot under the timer and the checkpoint label).
//
//   queue.push({ text, sub?, kind?, life? })   kind: '' (trick) | combo | good | bad | info | goal | toast
//   queue.update(dt, hold)                     true when `current` changed; hold = the slot is taken (countdown, crash, menu)
const LIFE = 1.9;         // s on screen with nothing waiting
const BUSY = 1.1;         // s on screen while others wait
const BUSY_GOAL = 1.6;
const STALE = 3.5;        // s in line after which only a goal is still worth showing
const MAX = 5;

export class MessageQueue {
  constructor() { this.items = []; this.current = null; this._t = 0; this._new = false; }

  push(m) {
    m.age = 0;
    const last = this.items[this.items.length - 1] || (this._t < 0.1 ? this.current : null);
    // the multiplier belongs to the trick that raised it
    if (m.kind === 'combo' && last?.kind === '' && last.age < 0.1) { last.sub = last.sub ? `${last.sub} · ${m.text}` : m.text; if (last === this.current) this._new = true; return; }
    // a note answers the last button press: a newer one replaces it
    if (m.kind === 'toast') {
      if (this.current?.kind === 'toast') { this.current = m; this._t = 0; this._new = true; return; }
      const i = this.items.findIndex((x) => x.kind === 'toast');
      if (i >= 0) this.items.splice(i, 1);
      this.items.unshift(m);
    } else this.items.push(m);
    while (this.items.length > MAX) { const i = this.items.findIndex((x) => x.kind !== 'goal'); this.items.splice(Math.max(0, i), 1); }
  }

  /** A new run starts: only goals are still news. */
  clear() {
    this.items = this.items.filter((x) => x.kind === 'goal');
    if (this.current && this.current.kind !== 'goal') { this.current = null; this._new = true; }
  }

  update(dt, hold = false) {
    let changed = this._new; this._new = false;
    for (let i = this.items.length - 1; i >= 0; i--) { const m = this.items[i]; if ((m.age += dt) > STALE && m.kind !== 'goal') this.items.splice(i, 1); }
    const c = this.current;
    if (c) {
      this._t += dt;
      if (hold) { // a goal that was cut short comes back
        if (c.kind === 'goal' && this._t < BUSY) this.items.unshift(c);
        this.current = null; changed = true;
      } else if (this._t >= (this.items.length ? Math.min(c.life || LIFE, c.kind === 'goal' ? BUSY_GOAL : BUSY) : c.life || LIFE)) { this.current = null; changed = true; }
    }
    if (!this.current && !hold && this.items.length) { this.current = this.items.shift(); this._t = 0; changed = true; }
    return changed;
  }
}
