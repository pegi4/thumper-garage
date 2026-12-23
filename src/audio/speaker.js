// ─────────────────────────────────────────────────────────────────────────────
// What the player listens on. A web page cannot see whether headphones or a Bluetooth speaker are connected, so a touch
// device starts with the phone-speaker mix and the player can change it (sound panel, ride settings).
//
// A phone speaker plays almost nothing below 400 Hz, yet a big single puts 70–90 % of its power below 140 Hz: that bass
// drove the compressor and used up the level, and the part a phone can play stayed 6 dB too quiet. 'phone' turns the
// bass down ahead of the compressor and the rest up: +3 to +6 dB through a 500 Hz high-pass, peaks up to −1.2 dBFS
// (F 900 XR at full throttle, against −1.7 dBFS in 'full'), where the soft clipper bends one sample in a
// thousand. 'full' is the model's own balance, for anything with real bass.
// ─────────────────────────────────────────────────────────────────────────────
import { isTouch } from './physical/output-buffer.js';

export const SPEAKER = { full: { shelf: 0, gain: 1 }, phone: { shelf: -12, gain: 2.0 } };
export const SPEAKER_LABELS = { full: 'Headphones / speakers', phone: 'Phone speaker' };
const KEY = 'tg.speaker';

export function savedSpeaker() {
  try { const s = globalThis.localStorage?.getItem(KEY); if (Object.hasOwn(SPEAKER, s)) return s; } catch { /* private mode */ }
  return isTouch() ? 'phone' : 'full';
}
export function rememberSpeaker(name) { try { globalThis.localStorage?.setItem(KEY, name); } catch { /* private mode */ } }
