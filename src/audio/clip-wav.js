// Encode on the main thread in small blocks as they arrive. Keep the mix's original
// sample rate and stereo image, with no loudness normalization between bikes.
function pcm(sample) {
  return Math.round(Math.max(-1, Math.min(1, sample)) * (sample < 0 ? 32768 : 32767));
}

export class ClipWav {
  constructor(rate) {
    this.rate = rate;
    this.frames = 0;
    this.blocks = [];
    this.audible = false;
  }

  append({ left, right, frames }) {
    if (!frames) return;
    const block = new DataView(new ArrayBuffer(frames * 4));
    for (let i = 0; i < frames; i++) {
      const l = pcm(left[i]), r = pcm(right[i]);
      block.setInt16(i * 4, l, true);
      block.setInt16(i * 4 + 2, r, true);
      if (l || r) this.audible = true;
    }
    this.frames += frames;
    this.blocks.push(block.buffer);
  }

  blob() {
    if (!this.audible) return null;
    const header = new DataView(new ArrayBuffer(44));
    const text = (offset, value) => {
      for (let i = 0; i < value.length; i++) header.setUint8(offset + i, value.charCodeAt(i));
    };
    text(0, 'RIFF');
    header.setUint32(4, 36 + this.frames * 4, true);
    text(8, 'WAVEfmt ');
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true); // linear PCM
    header.setUint16(22, 2, true);
    header.setUint32(24, this.rate, true);
    header.setUint32(28, this.rate * 4, true);
    header.setUint16(32, 4, true);
    header.setUint16(34, 16, true);
    text(36, 'data');
    header.setUint32(40, this.frames * 4, true);
    return new Blob([header.buffer, ...this.blocks], { type: 'audio/wav' });
  }
}

export function clipName(bike, exhaust) {
  const clean = value => String(value || '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 48);
  const id = clean(bike), pipe = clean(exhaust);
  return `garage-${pipe.startsWith(id + '-') ? pipe : id + '-' + pipe}.wav`;
}
