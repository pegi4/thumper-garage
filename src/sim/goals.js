// ─────────────────────────────────────────────────────────────────────────────
// Goals: a short checklist per bike (nothing is locked behind it). No DOM, no rendering.
//
//   const book = new GoalBook({ bikeId, specs, storage });
//   book.list()                    → [{ id, name, desc, vars, done }]  (English keys: the menu translates them)
//   book.trick(tr) · book.lap({ mode, medal, crashes, brakes }) · book.finish({ mode, medal }) · book.ride(dt, snap)
//   each returns the goals that were just reached (usually none)
//
// The targets follow the bike: a 1.85 kW Tomos gets momentum goals (a lap without brakes, 50 km/h on its own
// power), a 600 single gets long wheelies and big air.
// ─────────────────────────────────────────────────────────────────────────────
const DEG = Math.PI / 180;
const key = (bikeId) => `thg.ride.goals.v1.${bikeId || 'bike'}`;
export const medalKey = (mode, bikeId) => `thg.ride.medal.v1.${mode}.${bikeId}`; // best medal per bike and event (game.js)
const EVENTS = ['trial', 'mx', 'stunt', 'climb'];
const MEDAL = { gold: 3, silver: 2, bronze: 1 };

/** The checklist for a bike. `test(kind, e)` answers true when an event reaches the goal. */
export function goalsFor(specs) {
  const hp = specs?.engine?.power_hp || 45;
  const moped = hp < 5, small = hp < 20;
  const slide = specs?.brakes?.abs ? 1 : 1.5; // with ABS only the engine can break the rear loose
  const wheelie = moped ? 10 : small ? 25 : 60, air = moped ? 7 : small ? 14 : 20;
  const g = [];
  const add = (id, name, desc, test, vars = null) => g.push({ id, name, desc, test, vars });
  add('lap', 'Round the valley', 'Finish a lap in Time Trial', (k, e) => k === 'lap' && e.mode === 'trial');
  add('mxlap', 'Gate drop', 'Finish a lap in Motocross', (k, e) => k === 'lap' && e.mode === 'mx');
  add('clean', 'Rubber side down', 'A lap of the valley without a crash or a respawn', (k, e) => k === 'lap' && e.mode === 'trial' && !e.crashes);
  if (moped) {
    add('momentum', 'Momentum', 'A motocross lap without touching the brakes', (k, e) => k === 'lap' && e.mode === 'mx' && !e.brakes);
    add('speed', 'Chin on the tank', 'Reach 52 km/h: lie down (K, or gas thumb forward) and use the hills', (k, e) => k === 'speed' && e.kmh >= 52);
    add('summit', 'It does climb', 'Reach the summit in Hill Climb', (k, e) => k === 'finish' && e.mode === 'climb');
  } else {
    add('speed', small ? 'Flat out' : 'Three figures', 'Reach {n} km/h', (k, e) => k === 'speed' && e.kmh >= (small ? 85 : 110), { n: small ? 85 : 110 });
    add('slide', 'Sideways', slide > 1 ? 'Hold a slide for {n} s (rear brake and steer, or gas out of the corner)' : 'Hold a slide for {n} s (gas out of the corner)', (k, e) => k === 'slide' && e.time >= slide, { n: slide });
  }
  add('wheelie', 'One wheel', 'Wheelie for {n} m', (k, e) => k === 'wheelie' && e.dist >= wheelie, { n: wheelie });
  if (!moped) add('stoppie', 'Nose stand', 'Stoppie for 4 m', (k, e) => k === 'stoppie' && e.dist >= 4);
  add('air', 'Airborne', 'Jump {n} m and ride away', (k, e) => k === 'air' && e.dist >= air, { n: air });
  add('whip', 'Whip it', 'Throw the bike 25° sideways in the air and land it straight', (k, e) => k === 'air' && (e.whip || 0) >= 25 * DEG);
  add('combo', 'Show rider', 'Three different tricks in one combo', (k, e) => k === 'combo' && e.kinds >= 3);
  add('medals', 'All-rounder', 'A medal in all four events', (k, e) => k === 'medals' && e.modes >= 4);
  add('gold', 'Golden', 'A gold medal in Time Trial or Motocross', (k, e) => k === 'finish' && e.medal === 'gold' && (e.mode === 'trial' || e.mode === 'mx'));
  return g;
}

export class GoalBook {
  constructor({ bikeId = 'bike', specs = null, storage = null } = {}) {
    this.bikeId = bikeId; this.storage = storage;
    this.goals = goalsFor(specs);
    let s = null;
    try { s = JSON.parse(storage?.getItem(key(bikeId)) || 'null'); } catch (e) { s = null; }
    this.done = new Set(Array.isArray(s?.done) ? s.done : []);
    this.events = new Set(Array.isArray(s?.events) ? s.events : []); // events with a medal
    this._t = 0;
    this._oldMedals();
  }

  /** Medals won before the checklist existed count as well. Quiet: nothing was reached just now, so no popup. */
  _oldMedals() {
    const n = this.events.size;
    for (const mode of EVENTS) {
      try { if (MEDAL[JSON.parse(this.storage?.getItem(medalKey(mode, this.bikeId)) || 'null')]) this.events.add(mode); } catch (e) { /* damaged or blocked */ }
    }
    if (this.events.size > n || (this.events.size >= EVENTS.length && !this.done.has('medals'))) { this.check('medals', { modes: this.events.size }); this._save(); }
  }

  get total() { return this.goals.length; }
  get count() { return this.goals.reduce((n, g) => n + (this.done.has(g.id) ? 1 : 0), 0); }
  list() { return this.goals.map((g) => ({ id: g.id, name: g.name, desc: g.desc, vars: g.vars, done: this.done.has(g.id) })); }

  _save() { try { this.storage?.setItem(key(this.bikeId), JSON.stringify({ done: [...this.done], events: [...this.events] })); } catch (e) { /* storage full or blocked */ } }

  check(kind, e) {
    const out = [];
    for (const g of this.goals) if (!this.done.has(g.id) && g.test(kind, e)) { this.done.add(g.id); out.push(g); }
    if (out.length) this._save();
    return out;
  }

  trick(tr, kinds) { return [...this.check(tr.kind, tr), ...this.check('combo', { kinds })]; }
  lap(e) { return this.check('lap', e); }
  finish(e) {
    const out = this.check('finish', e);
    if (MEDAL[e.medal] && !this.events.has(e.mode)) { this.events.add(e.mode); this._save(); out.push(...this.check('medals', { modes: this.events.size })); }
    return out;
  }

  /** Per frame: speed on the ground, looked at four times a second. */
  ride(dt, s) {
    if ((this._t += dt) < 0.25) return NONE;
    this._t = 0;
    return s.crashed || s.airborne ? NONE : this.check('speed', { kmh: (s.speed || 0) * 3.6 });
  }
}
const NONE = Object.freeze([]);
