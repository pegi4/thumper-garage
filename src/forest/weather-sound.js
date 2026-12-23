// What a rider hears of the weather besides the engine: rain on the helmet and in the leaves, air past the helmet at
// speed, water under the tyres, and a splash when the front wheel meets a puddle. All of it is filtered noise made here;
// there are no recordings. It joins the engine's own output, so volume, mute and recording treat it as one sound.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Gains for a moment of riding. wet, puddle 0..1, v in m/s, rain 0 or 1. Quiet beside an engine: see the test. */
export function mix({ v = 0, rain = 1, wet = 0.5, puddle = 0, ground = 1, load = 0 }) {
  const f = clamp(v / 25, 0, 1.5);
  return {
    leaves: rain * 0.045 + (1 - rain) * 0.005,
    drops: rain * (0.30 + 0.16 * f), rate: 0.85 + 0.55 * f,
    air: 0.075 * f * f, airHz: 420 + 520 * f,
    hiss: ground * 0.085 * Math.pow(f, 1.4) * (0.45 + 0.75 * wet + 0.5 * puddle), hissHz: 2300 + 1500 * f,
    under: ground * 0.09 * f * puddle, duck: 1 - 0.25 * clamp(load, 0, 1),
  };
}

/** Rain drops on a shell, a loop: thousands of short ticks, each a decaying ring of its own pitch. */
function dropLoop(ctx, seconds = 6.1) {
  const sr = ctx.sampleRate, n = Math.round(sr * seconds), b = ctx.createBuffer(2, n, sr); let s = 0x1f123bb5; const R = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), count = Math.round(seconds * 46);
    for (let i = 0; i < count; i++) { const at = Math.floor(R() * n), big = R() < 0.12, f = (big ? 700 : 1500) + R() * (big ? 700 : 2600), a = (big ? 0.5 : 0.10) + 0.25 * R() * R(), len = Math.round(sr * (big ? 0.016 : 0.006)), w = 2 * Math.PI * f / sr; for (let j = 0; j < len; j++) d[(at + j) % n] += a * Math.min(1, j / 14) * Math.sin(w * j) * Math.exp(-5.5 * j / len); } // the end of the loop runs into its start
  }
  return b;
}
function noiseLoop(ctx, seconds = 4.7) { const sr = ctx.sampleRate, n = Math.round(sr * seconds), b = ctx.createBuffer(2, n, sr); let s = 0x9e3779b9; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; d[i] = s / 2147483648 - 1; } } return b; }

export class WeatherSound {
  /** @param {BaseAudioContext} ctx @param {AudioNode} dest the engine's output gain */
  constructor(ctx, dest) {
    this.ctx = ctx; this.last = new Map(); this.sources = []; this.on = false; this.splashes = 0;
    const out = this.out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
    const loop = (buf) => { const b = ctx.createBufferSource(); b.buffer = buf; b.loop = true; b.start(); this.sources.push(b); return b; };
    const f = (type, hz, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.Q.value = q; return b; };
    const chain = (src, ...nodes) => { const g = ctx.createGain(); g.gain.value = 0; let x = src; for (const n of [...nodes, g]) { x.connect(n); x = n; } g.connect(out); return g.gain; };
    this.noise = noiseLoop(ctx); const nz = loop(this.noise), dr = this.dropSrc = loop(dropLoop(ctx));
    this.leaves = chain(nz, f('highpass', 900), f('lowpass', 5200, 0.5));
    this.drops = chain(dr, f('lowpass', 4800, 0.4));
    this.airF = f('bandpass', 500, 0.55); this.air = chain(nz, this.airF);
    this.hissF = f('bandpass', 2600, 0.5); this.hiss = chain(nz, this.hissF, f('lowpass', 7000, 0.4));
    this.under = chain(nz, f('bandpass', 620, 0.8));
  }
  _to(p, x, T = 0.08) { const was = this.last.get(p); if (was !== undefined && Math.abs(was - x) < 1e-5 + Math.abs(x) * 0.02) return; this.last.set(p, x); p.setTargetAtTime(x, this.ctx.currentTime, T); }
  /** @param m see mix() @param {boolean} on false while a menu is open */
  set(m, on = true) {
    const g = mix(m), D = g.duck; this.on = on; this._to(this.out.gain, on ? 1 : 0.35, 0.18);
    this._to(this.leaves, g.leaves * D, 0.3); this._to(this.drops, g.drops * D, 0.3); this._to(this.dropSrc.playbackRate, g.rate, 0.4); this._to(this.air, g.air); this._to(this.airF.frequency, g.airHz, 0.15);
    this._to(this.hiss, g.hiss); this._to(this.hissF.frequency, g.hissHz, 0.15); this._to(this.under, g.under, 0.05);
  }
  /** The front wheel throws water: a soft thump and a spray that falls back. strength 0..1.4 */
  splash(strength) {
    const c = this.ctx, t = c.currentTime + 0.005; if (c.state !== 'running' && !this.offline) return; if (t - (this.lastSplash ?? -1) < 0.16) return; this.lastSplash = t; this.splashes++;
    const a = clamp(strength, 0, 1.4), one = (type, hz0, hz1, q, peak, rise, fall) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(hz0, t); f.frequency.exponentialRampToValueAtTime(hz1, t + rise + fall);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * a, t + rise); g.gain.setTargetAtTime(0, t + rise, fall / 4); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, (this.splashes * 0.731) % 4); s.stop(t + rise + fall * 2); s.onended = () => g.disconnect();
    };
    one('lowpass', 420, 160, 0.6, 0.32, 0.012, 0.14); one('bandpass', 1500, 3400, 0.5, 0.15, 0.03, 0.42);
  }
  /** Fade away, then let go of the nodes. */
  dispose() {
    const t = this.ctx.currentTime, g = this.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.2);
    for (const s of this.sources) { try { s.stop(t + 0.25); } catch { /* context closed */ } } const last = this.sources[0]; if (last) last.onended = () => { try { this.out.disconnect(); } catch { /* gone */ } }; this.sources = [];
  }
}
