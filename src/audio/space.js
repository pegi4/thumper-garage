// ─────────────────────────────────────────────────────────────────────────────
// Space — what the place does to the sound outdoors, between the hub's distance stage and its safety limiter.
//
//   ground   the reflection off the ground between bike and listener: one delayed, dulled copy. The delay follows from
//            the geometry, the strength from the surface (asphalt answers, grass hardly does). Four-stroke models only:
//            the two-stroke model has its own ground image.
//   echo     four short delay lines in a ring, the scattered return from trunks and rock faces, and two late returns
//            from the valley sides. Disconnected in the open, so it costs nothing there.
//   Glide    the propagation delay of a passing bike. Its slope is the Doppler shift, so it must be a straight line
//            between frames. A setTargetAtTime() per frame started a new exponential each time and the pitch rippled by
//            about a quarter of the shift at the frame rate.
//
// zoneAt(world, x, z) asks the world (world.acoustics, world.acousticZone), else looks at the trees and the terrain.
// Levels are estimates, kept low: the echo is there when you shut the throttle and hides behind the engine otherwise.
// ─────────────────────────────────────────────────────────────────────────────
/** delay seconds per second: no pass-by is faster than 60 m/s; a smaller jump of the camera glides at this rate */
const MAX_SLOPE = 0.175;
const C = 343, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** echo: ring input gain · ring: loop gain · dull: ring low-pass, Hz · far: late returns */
export const ZONES = {
  open:    { echo: 0, ring: 0, dull: 2500, far: 0 },
  valley:  { echo: 0.02, ring: 0.42, dull: 1800, far: 0.075 },
  forest:  { echo: 0.085, ring: 0.64, dull: 3200, far: 0 },
  rock:    { echo: 0.13, ring: 0.6, dull: 4200, far: 0.03 },
  tunnel:  { echo: 0.34, ring: 0.72, dull: 3600, far: 0 },
};
const ALIAS = { cutting: 'rock', culvert: 'tunnel', bridge: 'tunnel', canyon: 'rock', wood: 'forest', woods: 'forest', village: 'rock', street: 'rock' };

/** strength and low-pass (Hz) of the ground reflection. Soft ground swallows the treble. [EST] */
export const GROUND = {
  asphalt: [0.5, 5500], rock: [0.42, 4000], water: [0.45, 5000], gravel: [0.3, 1600], dirt: [0.28, 1200], sand: [0.2, 800], mud: [0.28, 1000], grass: [0.18, 700],
};
/** listener [distance, ear height] m; none for the ones on the bike: the ear is closer to the engine than to the ground */
const EAR = { rear: [3, 1.6], side: [3.5, 1.5], front: [4, 1.5] };
const OUTLET_H = 0.6;

/** extra path of the ground reflection, s */
export function groundDelay(distance, ear = 1.5, source = OUTLET_H) {
  return (Math.hypot(distance, ear + source) - Math.hypot(distance, ear - source)) / C;
}

/** world → { zone, wet 0..1 }. Reuses `out`; call it a few times a second. */
export function zoneAt(world, x, z, out = { zone: 'open', wet: 0 }) {
  const a = world?.acoustics;
  let r = typeof a === 'function' ? a.call(world, x, z) : typeof a?.at === 'function' ? a.at(x, z) : a?.zone ? a : null;
  if (!r && typeof world?.acousticZone === 'function') { r = world.acousticZone(x, z); if (r?.zone === 'open' && !(r.wet > 0)) r = null; }
  if (typeof r === 'string') r = { zone: r };
  if (r?.zone) { out.zone = r.zone; out.wet = r.wet ?? 1; return out; }
  out.zone = 'open'; out.wet = 0;
  if (!world) return out;
  const h = world.heightNoBumps ? 'heightNoBumps' : world.height ? 'height' : null;
  let wall = 0;
  if (h) { // how much of the horizon stands above the bike
    const y = world[h](x, z);
    for (let k = 0; k < 8; k++) { const c = Math.cos(k * Math.PI / 4), s = Math.sin(k * Math.PI / 4); wall += clamp((Math.max(world[h](x + 60 * c, z + 60 * s), world[h](x + 140 * c, z + 140 * s) - 4) - y - 3) / 14, 0, 1) / 8; }
  }
  let trees = 0;
  if (world.queryProps) { HITS.length = 0; for (const p of world.queryProps(x, z, 22, HITS)) if (p.kind === 'tree') trees++; HITS.length = 0; }
  const wood = clamp((trees - 4) / 22, 0, 1);
  if (world.surface?.(x, z) === 'rock' && wall > 0.2) { out.zone = 'rock'; out.wet = clamp(0.35 + wall, 0, 1); } else if (wood >= wall && wood > 0.05) { out.zone = 'forest'; out.wet = wood; } else if (wall > 0.12) { out.zone = 'valley'; out.wet = clamp(1.6 * wall, 0, 1); }
  return out;
}
const HITS = [];

/** Straight-line glide of an AudioParam towards a value measured once per frame, one frame behind it. */
export class Glide {
  constructor(param) { this.p = param; this.jump(param.value, 0); }
  jump(v, t) { this.t0 = this.t1 = t; this.v0 = this.v1 = v; this.seen = v; this.last = t; this.T = 0; }
  at(t) { return t >= this.t1 ? this.v1 : this.v0 + (this.v1 - this.v0) * Math.max(0, t - this.t0) / (this.t1 - this.t0); }
  to(v, t) {
    const gap = t - this.last, rate = gap > 0 && gap < 0.12 ? (v - this.seen) / gap : 0;
    if (gap > 0 && gap < 0.12) this.T = this.T > 0 ? this.T + 0.2 * (gap - this.T) : gap;
    const T = this.T || 1 / 60, from = this.at(t);
    if (v === this.seen && from === v) { this.last = t; return; }
    // aim half a frame past the measured point, so a late frame does not leave the pitch flat for a moment
    this.v0 = from; this.v1 = Math.max(0, v + rate * 0.5 * T); this.t0 = t; this.t1 = t + Math.max(1.5 * T, Math.abs(this.v1 - from) / MAX_SLOPE); this.seen = v; this.last = t;
    this.p.cancelScheduledValues(t); this.p.setValueAtTime(from, t); this.p.linearRampToValueAtTime(this.v1, this.t1);
  }
}

export class Space {
  constructor(ctx, input, output) {
    this.ctx = ctx; this.input = input; this.output = output;
    const lp = (f) => { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = -3; return b; };
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const delay = (t) => { const d = ctx.createDelay(0.5); d.delayTime.value = t; return d; };
    this.gd = delay(groundDelay(3)); this.gf = lp(1200); this.gg = gain(0); this.gOn = false;
    this.gd.connect(this.gf); this.gf.connect(this.gg);
    this.send = gain(0); this.send.channelCount = 1; this.send.channelCountMode = 'explicit';
    this.cut = ctx.createBiquadFilter(); this.cut.type = 'highpass'; this.cut.frequency.value = 160; this.cut.Q.value = -3; // the lows pass round trunks and rocks
    this.farIn = gain(0); this.farIn.channelCount = 1; this.farIn.channelCountMode = 'explicit';
    const mix = this.mix = ctx.createChannelMerger(2);
    this.send.connect(this.cut); this.dull = []; this.ring = [];
    const lines = [0.0371, 0.0533, 0.0719, 0.0893].map((t, i) => {
      const d = delay(t), f = lp(3000), g = gain(0);
      d.connect(f); f.connect(g); f.connect(mix, 0, i & 1); this.dull.push(f.frequency); this.ring.push(g.gain);
      return { d, g };
    });
    lines.forEach((l, i) => l.g.connect(lines[(i + 1) % 4].d));
    this.cut.connect(lines[0].d); this.cut.connect(lines[1].d);
    this.farOut = [[0.29, 1100], [0.43, 800]].map(([t, f], side) => { const d = delay(t), b = lp(f); this.farIn.connect(d); d.connect(b); return { f: b, side, ring: lines[side + 2].d }; });
    this.fOn = false;
    this.eOn = false; this.zone = 'open'; this.wet = 0; this._off = 0; this.muffled = false;
  }

  /** @param {{ zone?:string, wet?:number }|string} z @param muffled heard through a helmet */
  setZone(z, muffled = false) {
    const name = typeof z === 'string' ? z : z?.zone || 'open', key = ZONES[name] ? name : ALIAS[name] || 'open';
    const Z = ZONES[key], wet = key === 'open' ? 0 : clamp(z?.wet ?? 1, 0, 1);
    if (key === this.zone && Math.abs(wet - this.wet) < 0.02 && muffled === this.muffled) return;
    this.zone = key; this.wet = wet; this.muffled = muffled;
    const t = this.ctx.currentTime, k = wet * (muffled ? 0.5 : 1);
    const on = k * (Z.echo + Z.far) > 1e-4;
    clearTimeout(this._off);
    if (on && !this.eOn) { this.input.connect(this.send); this.mix.connect(this.output); this.eOn = true; }
    if (on && Z.far > 0 && !this.fOn) { this.input.connect(this.farIn); for (const b of this.farOut) { b.f.connect(this.mix, 0, b.side); b.f.connect(b.ring); } this.fOn = true; }
    this.send.gain.setTargetAtTime(k * Z.echo, t, 0.3); this.farIn.gain.setTargetAtTime(k * Z.far, t, 0.3);
    if (on) { for (const p of this.ring) p.setTargetAtTime(Z.ring, t, 0.3); for (const p of this.dull) p.setTargetAtTime(muffled ? Math.min(1100, Z.dull) : Z.dull, t, 0.3); } else if (this.eOn) this._off = setTimeout(() => this._drop(), 4000);
  }
  _drop() { if (!this.eOn) return; this.eOn = false; try { this.input.disconnect(this.send); this.mix.disconnect(this.output); if (this.fOn) { this.input.disconnect(this.farIn); for (const b of this.farOut) b.f.disconnect(); } } catch { /* */ } this.fOn = false; }

  /** @param surface name, @param listener preset, @param distance m (null = the preset's own), @param own true when the model has a ground of its own */
  setGround(surface, listener, distance = null, own = false) {
    const E = own ? null : EAR[listener], S = GROUND[surface] || GROUND.dirt;
    const key = E ? `${surface}|${listener}|${distance == null ? '' : Math.round(distance * 4)}` : '';
    if (key === this._gKey) return;
    this._gKey = key;
    const t = this.ctx.currentTime;
    if (!E) { this.gg.gain.setTargetAtTime(0, t, 0.05); return; }
    if (!this.gOn) { this.input.connect(this.gd); this.gg.connect(this.output); this.gOn = true; }
    this.gg.gain.setTargetAtTime(S[0], t, 0.12); this.gf.frequency.setTargetAtTime(S[1], t, 0.12);
    this.gd.delayTime.setTargetAtTime(groundDelay(distance ?? E[0], E[1]), t, 0.08);
  }

  dispose() { clearTimeout(this._off); this._drop(); if (this.gOn) { try { this.input.disconnect(this.gd); this.gg.disconnect(); } catch { /* */ } } }
}
