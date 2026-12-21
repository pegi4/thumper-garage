// A terminal tap. No outputs, gain changes or dependency on the synth's render path.
class ClipTap extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.left = new Float32Array(4096);
    this.right = new Float32Array(4096);
    this.used = 0;
    this.remaining = processorOptions.frames;
    this.port.onmessage = () => { if (this.remaining) this.flush(true); };
  }

  flush(done) {
    // postMessage copies both arrays. Reuse them across render quanta.
    this.port.postMessage({ left: this.left, right: this.right, frames: this.used, done });
    this.used = 0;
    if (done) this.remaining = 0;
  }

  process(inputs) {
    const left = inputs[0][0], right = inputs[0][1] || left;
    if (!left || !this.remaining) return false;
    for (let i = 0; i < left.length; i++) {
      this.left[this.used] = left[i];
      this.right[this.used++] = right[i];
      this.remaining--;
      if (!this.remaining) { this.flush(true); return false; }
      if (this.used === this.left.length) this.flush(false);
    }
    return true;
  }
}
registerProcessor('garage-clip', ClipTap);
