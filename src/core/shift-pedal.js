// Cosmetic timing estimate for the articulated pedal and linkage. The gear
// order comes from the bikes' 1-N-2-3-4-5-6 shift patterns.
const PRESS_TIME = 0.045;
const RETURN_TIME = 0.12;
const ease = t => t * t * (3 - 2 * t);
const gearPosition = gear => gear === 0 ? 1.5 : gear;

export class ShiftPedal {
  static forBike(id) {
    return id === 'vit401g2' || id === 'f900xr' ? new ShiftPedal() : null;
  }

  constructor() {
    this.reset();
  }

  reset() {
    this.value = 0;
    this._start = 0;
    this._target = 0;
    this._elapsed = 0;
  }

  shift(from, to) {
    this._start = this.value;
    // Neutral is a half click. A direct selection across several gears depicts
    // one stroke toward the selected gear, capped at the pedal's full travel.
    this._target = Math.max(-1, Math.min(1, gearPosition(to) - gearPosition(from)));
    this._elapsed = 0;
  }

  advance(dt) {
    if (this._target === 0) return;
    this._elapsed += dt;
    if (this._elapsed < PRESS_TIME) {
      this.value = this._start + (this._target - this._start) * ease(this._elapsed / PRESS_TIME);
    } else {
      const release = (this._elapsed - PRESS_TIME) / RETURN_TIME;
      if (release >= 1) this.reset();
      else this.value = this._target * (1 - ease(release));
    }
  }
}
