// The timed run: once round the loop against your own best, with two times on the way. Pure logic, no clock of its own.
export const COUNTDOWN = 3, SPLITS = 2, PENALTY = 5; // seconds for every fall, and for being put back on the road
/** Its own best for each motorcycle, with the light help of the timed run and with none. The road never steers or brakes for you here. */
export const bestKey = (bikeId, help) => `thg.forest.best.v2.${bikeId}.${help === 'off' ? 'off' : 'hands'}`;
export function loadBest(storage, key) { try { const b = JSON.parse(storage.getItem(key)); return b && b.time > 0 && Array.isArray(b.splits) ? b : null; } catch { return null; } }

export class LoopRun {
  /** @param {{length:number, storage:any, key:string, lead?:number}} o lead: metres from where he waits to the line on the road */
  constructor({ length, storage, key, lead = 0 }) { this.length = length; this.lead = lead; this.storage = storage; this.key = key; this.best = loadBest(storage, key); this.phase = 'count'; this.t = -COUNTDOWN; this.p = 0; this.splits = []; this.last = null; this.falls = 0; this.backs = 0; }
  /** Put back on the road. fell: off the bike, not only lost in the wood. */
  back(fell) { if (this.phase !== 'run') return 0; if (fell) this.falls++; this.backs++; this.t += PENALTY; return PENALTY; }
  get holding() { return this.phase === 'count'; }
  /** s: metres along the road. Returns what happened: [{type:'count', n} | {type:'go'} | {type:'split', i, time, delta} | {type:'finish', time, delta, best}] */
  update(dt, s) {
    const out = [], L = this.length; if (this.phase === 'done') return out;
    const was = this.t; this.t += dt;
    if (this.phase === 'count') {
      this.last = s; const n = Math.ceil(-this.t); if (n > 0 && n !== Math.ceil(-was)) out.push({ type: 'count', n }); if (this.t >= 0) { this.phase = 'run'; out.push({ type: 'go' }); } return out;
    }
    let ds = ((s - this.last + L * 1.5) % L) - L / 2; this.last = s; const p0 = this.p; this.p += ds;
    const mark = this.lead + L * (this.splits.length + 1) / (SPLITS + 1); if (this.p < mark) return out;
    const time = this.t - dt * Math.min(1, Math.max(0, (this.p - mark) / Math.max(1e-6, this.p - p0))), i = this.splits.length; this.splits.push(time); // to the moment, not to the picture
    const ref = this.best?.splits[i], delta = ref > 0 ? time - ref : null;
    if (i < SPLITS) { out.push({ type: 'split', i, time, delta }); return out; }
    this.phase = 'done'; this.time = time; const best = !this.best || time < this.best.time; out.push({ type: 'finish', time, delta, best });
    if (best) { this.best = { time, splits: this.splits.slice() }; try { this.storage.setItem(this.key, JSON.stringify(this.best)); } catch { /* private mode: the time stands until the page closes */ } }
    return out;
  }
}
