// ─────────────────────────────────────────────────────────────────────────────
// Sound layers the app adds on top of the physical engine model (no DOM; runs in Node too, so
// tools/shift-ab.mjs renders exactly what the app plays):
//
//  • Legacy one-shot SFX: the old EngineSound's gear-change clunk (and friends) rendered once per bike
//    from ThumperSynth with combustion off, high-passed so only its crisp "click" survives (the
//    physical model already makes the low thump of the gearbox through the cases). The A/B
//    (tools/shift-ab.mjs) showed the physical shift transient is ~5 dB less crisp than the old
//    one on the DR650SE the user likes, so the app layers this on every shift.
//  • Listener / gain-mode scaling for that layer.
//
// renderLegacySfx(bikeId, specs, name, sampleRate) → { L, R, sampleRate }  (high-passed, ~0.3 s)
// ─────────────────────────────────────────────────────────────────────────────
import { ThumperSynth } from '../audio/thumper.worklet.js';
import { buildVoice } from '../audio/voices.js';

/** Layer gain (output units, added to the physical engine after its 'comfort' trim) per SFX. */
export const LEGACY_SFX_GAIN = { shift: 4.0, neutral: 2.2 };
/** High-pass corner (Hz) applied to the legacy clunk before layering. */
export const LEGACY_SFX_HP = { shift: 900, neutral: 900 };
/** How loud the layered mechanical clunk is at each listener (the rider feels/hears it through the frame). */
export const LISTENER_SFX_SCALE = { rear: 1, side: 0.8, rider: 1.35, front: 0.75, onboard: 1.2, exhaust: 0.7 };

function hp2(x, fc, fs) {
  // two cascaded RBJ high-pass biquads (Q 0.707) — 4th order Butterworth-ish
  const w = 2 * Math.PI * fc / fs, cs = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2);
  const a0 = 1 + al, b0 = (1 + cs) / 2 / a0, b1 = -(1 + cs) / a0, b2 = b0, a1 = -2 * cs / a0, a2 = (1 - al) / a0;
  for (let pass = 0; pass < 2; pass++) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const xi = x[i], y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = xi; y2 = y1; y1 = y; x[i] = y;
    }
  }
  return x;
}

const cache = new Map();
/**
 * The old synth's one-shot SFX `name` for this bike, rendered with the engine off (rpm 0, no combustion,
 * no wind/tyre), trimmed to `dur` seconds, high-passed at LEGACY_SFX_HP[name] and faded out.
 */
export function renderLegacySfx(bikeId, specs, name = 'shift', sampleRate = 48000, { dur = 0.3, hp = LEGACY_SFX_HP[name] ?? 900 } = {}) {
  const key = `${bikeId}|${name}|${sampleRate}|${dur}|${hp}`;
  if (cache.has(key)) return cache.get(key);
  const synth = new ThumperSynth(sampleRate, 0x5f17);
  synth.applyVoice(buildVoice(bikeId, specs));
  const pre = Math.round(0.02 * sampleRate), n = Math.round(dur * sampleRate);
  const L = new Float32Array(pre + n), R = new Float32Array(pre + n);
  synth.setParams(0, 0, 0, 2, 1, 0, 0, 0);
  synth.render(L, R, 0, pre); // settle the filters
  synth.event({ type: 'sfx', name, strength: 1 });
  for (let i = pre; i < pre + n; i += 128) synth.render(L, R, i, Math.min(128, pre + n - i));
  const oL = L.slice(pre), oR = R.slice(pre);
  if (hp > 0) { hp2(oL, hp, sampleRate); hp2(oR, hp, sampleRate); }
  const fade = Math.round(0.08 * sampleRate);
  for (let i = 0; i < fade; i++) { const g = 0.5 - 0.5 * Math.cos(Math.PI * i / fade); oL[n - 1 - i] *= g; oR[n - 1 - i] *= g; }
  const out = { L: oL, R: oR, sampleRate };
  cache.set(key, out);
  return out;
}
