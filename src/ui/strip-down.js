// "Take it apart": one slider peels the bike in the order a mechanic would.
//   0 whole bike spread out · 1 bodywork comes off · 2 chassis · 3 engine and gearbox · 4 inside the engine
// Each part gets a spread weight (0 = in place, 1 = fully spread) and a display style from the slider position.
// At 4 the cases go back together see-through, so the crank, piston and gears run where they really sit.
export const LAYERS = [
  { id: 'all', name: 'Whole bike', text: 'Every part on the bike. Tap one to see what it does.' },
  { id: 'body', name: 'Bodywork', text: 'Seat, panels and mudguards come off first.' },
  { id: 'chassis', name: 'Chassis', text: 'Frame, suspension, wheels, brakes and controls.' },
  { id: 'engine', name: 'Engine', text: 'Engine, gearbox, carburettor or injection, and exhaust.' },
  { id: 'inside', name: 'Inside', text: 'Start the engine and watch the crank and piston move.' },
];
const LAYER_OF = { bodywork: 1, engine: 3, drivetrain: 3, fuel: 3, exhaust: 3, cooling: 3 };
/** Parts the x-ray counts as working parts although they sit outside the cases. */
const OUTSIDE = /switch|lever|pedal|hose|slider|sprocket$|front_sprocket|speedo|shift_arm|cable|drive_chain|^chain|_lead$/i;
/** Of the electrics and the fuel system only these run inside the engine; the x-ray's word list also catches
 *  number-plate holders, purge valves and breather pipes. */
const INSIDE = { electrical: /rotor|stator|magneto|flywheel|starter_(clutch|idler|gear)|spark_plug(?!_cap)/i, fuel: /^reed/i };
/** Covers that belong to the engine cases, whatever group the bike files them under. A chain guard does not. */
const isCasing = (p) => p.group === 'engine' || (p.group === 'drivetrain' && /(clutch|sprocket|gear|transmission)\w*(cover|case|housing)/i.test(p.id));
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export class StripDown {
  constructor({ explode, styler }) {
    this.explode = explode; this.styler = styler;
    this.value = 0; this.target = 0;
    this._bucket = '';
  }
  get active() { return this.value > 0 || this.target > 0; }
  get stop() { return Math.round(this.target); }

  /** 1 bodywork · 2 chassis · 3 engine outside · 4 engine inside */
  layerOf(p) {
    if (this.styler.isInternal(p.id) && !OUTSIDE.test(p.id) && (INSIDE[p.group]?.test(p.id) ?? true)) return 4;
    if (/tank|fuel_cap/.test(p.id) && p.group === 'fuel') return 1; // the tank lifts off with the seat and panels
    return LAYER_OF[p.group] || 2;
  }

  /** Spread weight of a part. Between "whole bike" and the first layer everything else closes up again. */
  weight(p, s = this.value) {
    const l = this.layerOf(p);
    if (s < 1) return l === 1 ? 1 : 1 - s;
    if (l === 1) return 1;
    if (l === 2) return clamp01(s - 1);
    return s <= 3 ? clamp01(s - 2) : 1 - clamp01(s - 3);
  }

  style(p, s = this.value) {
    const l = this.layerOf(p);
    if (l === 4) return 'normal';
    if (s <= l + 0.2) return 'normal';
    if (l === 3 && isCasing(p) && this.styler.isShell(p.id)) return s > 3.3 ? 'xray' : 'normal';
    return s < l + 0.65 ? 'ghost' : 'hidden';
  }

  /** The stop that shows a part: the current one, or the part's own layer when it is peeled away or still shut inside the cases. */
  stopFor(p) {
    const l = this.layerOf(p);
    return this.style(p, this.stop) === 'hidden' || (l === 4 && this.stop > 0 && this.stop < 3) ? l : this.stop;
  }

  set(v, { instant = false } = {}) {
    this.target = Math.min(4, Math.max(0, v));
    if (instant) { this.value = this.target; this.apply(); }
  }

  apply() { this.explode.mix = this.active ? (p) => this.weight(p) : null; this.explode.refresh(); }

  /** Returns 'style' when display styles need a refresh, 'move' while parts travel, null when settled. */
  update(dt) {
    const d = this.target - this.value;
    if (Math.abs(d) < 1e-4) return null;
    const step = Math.sign(d) * Math.max(Math.abs(d) * (1 - Math.exp(-dt * 6)), 0.35 * dt);
    this.value = Math.abs(step) >= Math.abs(d) ? this.target : this.value + step;
    this.apply();
    return this.styleKey() ? 'style' : 'move';
  }

  /** True once per change of the style bands (part styles only switch at these slider positions). */
  styleKey() {
    const s = this.value;
    const key = [1.2, 1.65, 2.2, 2.65, 3.2, 3.3, 3.65].map((k) => (s > k ? 1 : 0)).join('');
    if (key === this._bucket) return false;
    this._bucket = key;
    return true;
  }

  /** Parts on show at the slider's destination (camera framing). */
  visibleIds(model) { return model.parts.filter((p) => this.style(p, this.target) !== 'hidden').map((p) => p.id); }
}
