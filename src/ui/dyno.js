// Rolling road ("In gear" mode) for the garage engine panel: the bike sits with its rear wheel on a
// chassis-dyno drum, so the gearbox, clutch and road load can be felt without going for a ride.
//
//   • drivetrain from SPECS: real gear ratios, primary + final drive (sprockets), rear tyre rolling
//     radius parsed from the tyre size ("120/90-17", "4.60-18") or shared with the ride simulation
//   • road load the drum simulates: rolling resistance + aero drag + the bike/rider mass (inertia
//     reflected through the gearing), selectable rider load
//   • clutch: lever 0..1 → engagement (friction zone like a real cable clutch), capacity ∝
//     engagement; stick/slip with lock detection; when locked the road load and the reflected
//     inertia go into EngineSim.step({ loadTorque, extraInertia }), when slipping the clutch torque
//   • shifts: dogs disengage briefly (≈50/70 ms), then bite hard → crisp rpm drop = ratio step;
//     clutch shifts and clutchless (roll-off / throttle-cut) shifts; down-shift over-rev refusal
//   • stalls when the clutch is dumped in a tall gear at low speed (EngineSim does the stalling),
//     engine braking when the throttle closes in gear, speed decays in neutral
// Uses only EngineSim's public surface: step(), netTorque(), omega, rpm, running, inertia, p.peakTorque,
// limiterRpm. Works (kinematically) with the panel's FallbackEngine too. No DOM / three.js (node-testable).

import { ShiftPedal } from '../core/shift-pedal.js';
import { autoDrive, autoGear } from '../sim/auto-drive.js';
import { shiftTiming, easeIn } from '../sim/shift-timing.js';
import { chassisParams, engineParams, transmissionParams } from '../sim/params.js';

export const RPM2W = Math.PI / 30;
const G0 = 9.81;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Rider load presets (kg on top of the wet bike). */
export const DYNO_LOADS = [
  { id: 'solo', label: 'Solo', riderKg: 0, title: 'Bike only (wet weight), no rider — light inertia, low drag' },
  { id: 'rider', label: 'Rider', riderKg: 80, title: 'Bike + 80 kg rider in gear (default)' },
  { id: 'twoup', label: '2-up', riderKg: 160, title: 'Bike + rider + passenger (160 kg)' },
];

/**
 * Tyre rolling radius (m) from a size string: metric "120/90-17" (width/aspect-rim) or inch "4.60-18".
 * The first size in the string wins ("110/100-18 (US); 4.50-18 …"). Returns null if none is found.
 * Rolling radius ≈ 0.97 × unloaded radius (tyre flattened on the drum).
 */
export function tyreRadius(str) {
  if (!str || typeof str !== 'string') return null;
  const met = str.match(/(\d{2,3})\s*\/\s*(\d{2,3})\s*[-R]?\s*(\d{2})/);
  const inch = str.match(/(\d\.\d{2})\s*-\s*(\d{2})/);
  const mi = met ? met.index : Infinity, ii = inch ? inch.index : Infinity;
  let r = null;
  if (met && mi <= ii) r = (+met[3] * 25.4) / 2000 + (+met[1] * +met[2]) / 100 / 1000;
  else if (inch) r = (+inch[2] * 25.4) / 2000 + +inch[1] * 0.0254 * 0.95; // inch sizes ≈ 95 % section height
  return r && r > 0.2 && r < 0.5 ? r * 0.97 : null;
}

/** Drivetrain + road-load parameters for a bike (SPECS[id], optional BikeModel.geometry). */
export function dynoParams(specs, geo = null) {
  const sm610 = specs?.id === 'sm610';
  const sx125 = specs?.id === 'sx125';
  const vit = specs?.id === 'vit401g1' || specs?.id === 'vit401g2';
  const xr = specs?.id === 'f900xr';
  const touring = xr || specs?.id === 'fz6';
  const streetBike = sm610 || sx125 || vit || touring;
  if (streetBike || specs?.id === 'tomos_apn6' || specs?.transmission?.type === 'auto2') {
    const c = chassisParams(specs, geo);
    return {
      ...transmissionParams(specs), bikeKg: c.bikeMass, rF: c.rF, rR: c.rR,
      wheelInertiaF: c.wheelInertiaF, wheelInertiaR: c.wheelInertiaR,
      crr: streetBike ? 0.017 : 0.018, rhoAir: c.rhoAir, cdASolo: xr ? 0.42 : vit ? 0.37 : sm610 ? 0.42 : sx125 ? 0.36 : 0.32, cdARider: c.cdA * (touring ? 0.87 : 1), // Touring rider tucked for WOT pulls, as in BikePhysics.
      topSpeedKmh: c.topSpeedKmh,
      shiftPattern: specs.transmission?.shift_pattern ?? (sm610 ? '1-N-2-3-4-5-6' : undefined),
      ...(streetBike ? { crankHz: 480, limiterRpm: engineParams(specs).limiter } : {}),
    };
  }
  const t = specs?.transmission || {};
  const ratios = Array.isArray(t.ratios) && t.ratios.length >= 3 && t.ratios.every((r) => r > 0) ? t.ratios.slice() : [2.45, 1.67, 1.27, 1.0, 0.83];
  const primary = +t.primary_ratio > 0 ? +t.primary_ratio : 2.2;
  const fd = t.final_drive || {};
  const front = +fd.front > 0 ? +fd.front : 15, rear = +fd.rear > 0 ? +fd.rear : 45;
  const w = specs?.wheels || {};
  const rR = tyreRadius(w.rear_tire) || (+geo?.rearWheelRadius > 0.2 ? +geo.rearWheelRadius : 0.33);
  const rF = tyreRadius(w.front_tire) || (+geo?.frontWheelRadius > 0.2 ? +geo.frontWheelRadius : 0.345);
  const c = specs?.chassis || {};
  const bikeKg = +c.wet_weight_kg > 0 ? +c.wet_weight_kg : +c.dry_weight_kg > 0 ? +c.dry_weight_kg + 12 : +geo?.massKg > 0 ? +geo.massKg : 160;
  return {
    gears: ratios.length, ratios, primary, final: rear / front, sprockets: [front, rear],
    efficiency: 0.92,           // gearbox + chain
    rR, rF, bikeKg,
    wheelInertiaR: 0.85, wheelInertiaF: 0.55, // kg·m² (spoked wheel + tyre + tube, sprocket/disc)
    crr: 0.017, rhoAir: 1.2,
    cdASolo: 0.42, cdARider: 0.55,
    topSpeedKmh: +c.top_speed_kmh > 0 ? +c.top_speed_kmh : 160,
    shiftPattern: t.shift_pattern || '1-N-2-3-4-5',
  };
}

export class RollingRoad {
  /** @param {object} specs SPECS[id] @param {object} [geo] BikeModel.geometry @param {{load?:string}} [opts] */
  constructor(specs, geo = null, opts = {}) {
    this.specs = specs;
    this.p = dynoParams(specs, geo);
    this._shiftPedal = ShiftPedal.forBike(specs?.id);
    this.setLoad(opts.load || 'rider');
    this.reset();
  }

  reset() {
    this.gear = 0;
    this._shiftPedal?.reset();
    this.v = 0;                 // road (drum) speed, m/s
    this.engagement = this.p.auto2 ? 0 : 1;        // clutch engagement 0..1 (1 = fully in)
    this.locked = false;        // clutch not slipping
    this.slipRpm = 0;
    this.loadTorque = 0;        // Nm at the crank last step (road load or clutch torque)
    this.extraInertia = 0;      // kg·m² crank-referred (locked)
    this.thrEff = 0;            // throttle the cylinder got (after a shift cut)
    this.brake = 0;             // drum brake 0..1
    this._shiftT = 0; this._syncT = 0; this._cutT = 0; this._biteT = 0;
    this.events = [];           // { type:'shift'|'neutral'|'denied', from, to, kind, ... } drained by the panel
    this.shiftLog = [];         // completed shifts with rpm before/after (tests, panel)
    this._pending = null;       // shift waiting for the clutch to re-lock (rpm after)
  }

  setLoad(id) {
    const L = DYNO_LOADS.find((l) => l.id === id) || DYNO_LOADS[1];
    this.load = L.id;
    const p = this.p;
    this.mass = p.bikeKg + L.riderKg;
    this.cdA = L.riderKg > 0 ? p.cdARider : p.cdASolo;
    // translating mass + both wheels' rotation (the front spins on its own roller), at the rear tyre
    this.mEff = this.mass + p.wheelInertiaR / (p.rR * p.rR) + p.wheelInertiaF / (p.rF * p.rF);
    return this.load;
  }

  get kmh() { return this.v * 3.6; }
  get maxGear() { return this.p.gears; }
  /** Overall reduction crank → rear wheel in gear g (0 = neutral). */
  ratioFor(g) { return g > 0 ? this.p.primary * this.p.ratios[g - 1] * this.p.final : 0; }
  /** Engine rpm gear g needs at the current road speed. */
  rpmInGear(g, v = this.v) { return g > 0 ? (this.ratioFor(g) * (v / this.p.rR)) / RPM2W : 0; }
  /** Road speed (km/h) at rpm in gear g. */
  kmhAt(rpm, g) { return g > 0 ? ((rpm * RPM2W) / this.ratioFor(g)) * this.p.rR * 3.6 : 0; }
  /** Total reduction right now (0 in neutral and while the dogs are swapping). */
  get G() { return this.gear > 0 && this._shiftT <= 0 ? this.ratioFor(this.gear) : 0; }
  get shifting() { return this._shiftT > 0; }
  get shiftPedal() { return this._shiftPedal?.value ?? 0; }

  /** Road-load force (N) at speed v: rolling resistance (fades in from standstill) + aero drag. */
  roadForce(v = this.v) {
    const p = this.p;
    return p.crr * this.mass * G0 * smoothstep(0, 0.4, v) + 0.5 * p.rhoAir * this.cdA * v * v;
  }

  // ───────────────────────────── shifting ─────────────────────────────
  /** Next gear up (N → 2nd, 1st → 2nd: a full click goes past neutral). */
  upTarget(g = this.gear) { return g === 0 ? 2 : g < this.p.gears ? g + 1 : null; }
  downTarget(g = this.gear) { return g === 0 ? 1 : g === 2 ? 1 : g > 2 ? g - 1 : null; }

  /**
   * Request a gear. ctx = { throttle, lever, rpm, running, direct } (direct = clicked a gear button).
   * Returns the event (also queued in this.events) or null when nothing changes.
   */
  select(to, ctx = {}) {
    const from = this.gear;
    to = Math.round(to);
    if (!(to >= 0 && to <= this.p.gears) || to === from) return null;
    if (this.p.auto2) {
      if (!!from === !!to) return null;
      this.gear = to ? autoGear(1, this.kmh) : 0;
      this.locked = false;
      this.engagement = this.slipRpm = this.loadTorque = 0;
      return { type: 'drive', from, to: this.gear };
    }
    const lever = ctx.lever || 0, thr = ctx.throttle || 0, rpm = ctx.rpm || 0;
    // half-click to neutral only from 1st or 2nd (it sits between them)
    if (to === 0 && from > 2 && !ctx.direct) return this._ev({ type: 'denied', from, to, reason: 'neutral', msg: 'Neutral sits between 1st and 2nd — shift down to 2nd first.' });
    // the shift drum is still turning (dogs swapping, ≈50–70 ms): a second click in that moment does nothing —
    // fast ↑↑↑↑ spam can't jump 1st → 5th inside a few frames (gear buttons = direct selection still work)
    if (!ctx.direct && this._shiftT > 0) return null;
    // the box (and the engine) won't take a gear that would blow far past the limiter: a down-shift, or any gear
    // selected from neutral while the rollers are turning fast (N → 1st / 2nd at 120 km/h)
    const lim = ctx.limiterRpm || this.p.limiterRpm || 7500;
    if (to > 0 && (to < from || from === 0) && this.rpmInGear(to) > lim + 300) {
      return this._ev({ type: 'denied', from, to, reason: 'overrev', msg: `Too fast for ${ordinal(to)} — ${Math.round(this.rpmInGear(to))} rpm would over-rev it. Slow down first.` });
    }
    const clutch = lever > 0.5;
    const kind = from === 0 || to === 0 ? (clutch ? 'clutch' : 'clean') : clutch ? 'clutch' : thr > 0.15 ? 'cut' : 'clutchless';
    this.gear = to;
    this._shiftPedal?.shift(from, to);
    this.locked = false;
    // dogs out → (gap) → dogs in: a short torque gap on an up-shift, a little longer down (per bike: shift-timing.js)
    const S = shiftTiming(this.specs?.id);
    this._shiftT = from !== 0 && to !== 0 ? (to > from ? S.up : S.down) : 0.02;
    this._biteT = from !== 0 && to !== 0 && !clutch ? S.bite : 0; // with the lever, the rider's hand times the bite
    // the dogs + a not-yet-slipping clutch bite hard: the rpm snaps onto the new ratio (crisp drop/rise)
    this._syncT = from !== 0 && to !== 0 && !clutch ? 0.22 : 0;
    // clutchless under load: the rider rolls off for a moment so the dogs unload (or a shift cut does it)
    this._cutT = kind === 'cut' ? Math.max(0.09, S.up + 0.5 * S.bite) : 0;
    const ev = { type: to === 0 ? 'neutral' : 'shift', from, to, kind, rpmBefore: rpm, vBefore: this.v, thr, t: 0 };
    // strength for the shift clunk: harder when the box is loaded / a big ratio step at standstill
    ev.strength = to === 0 ? 0.8 : kind === 'cut' ? 1.25 : kind === 'clutch' ? 0.85 : from === 0 ? 1.1 : 1.0;
    this._pending = to > 0 ? ev : null;
    return this._ev(ev);
  }

  shiftUp(ctx) { const g = this.upTarget(); return g == null ? null : this.select(g, ctx); }
  shiftDown(ctx) { const g = this.downTarget(); return g == null ? null : this.select(g, ctx); }
  neutral(ctx) { return this.gear === 0 ? null : this.select(0, ctx); }

  _ev(e) { if (this.events.length < 64) this.events.push(e); return e; }
  takeEvents() { const e = this.events; this.events = []; return e; }

  // ───────────────────────────── physics ─────────────────────────────
  /**
   * Advance engine + drum. sim = EngineSim (or the panel's FallbackEngine).
   * @param {number} dt s (real time — slow motion only slows the visuals)
   * @param {object} sim
   * @param {{throttle:number, lever:number, brake?:number}} inp  lever 0 = clutch out (engaged), 1 = pulled
   */
  step(dt, sim, { throttle = 0, lever = 0, brake = 0 } = {}) {
    if (!(dt > 0) || !sim) return;
    this._shiftPedal?.advance(dt);
    const p = this.p;
    if (p.auto2 && typeof sim.netTorque === 'function') {
      this.thrEff = clamp(throttle, 0, 1);
      this.brake = clamp(brake, 0, 1);
      // Resolve the small crank inertia at ride cadence, even on a slow phone.
      const steps = Math.ceil(480 * dt), h = dt / steps;
      for (let i = 0; i < steps; i++) {
        const axle = autoDrive(this, sim, h, this.thrEff, this.v / p.rR, p.rR, this.mEff * p.rR ** 2, p.efficiency);
        const load = this.roadForce() + this.brake * 0.6 * this.mass * G0;
        this.v = Math.max(0, this.v + h * (axle / p.rR - load) / this.mEff);
      }
      return;
    }
    // The street bikes use the ride simulator's cadence for the ECU
    // cut and shutdown, even when the workshop renders at 30 Hz.
    const steps = p.crankHz ? Math.ceil(p.crankHz * dt) : 1;
    for (let i = 0; i < steps; i++) this._stepManual(dt / steps, sim, throttle, lever, brake);
  }

  _stepManual(dt, sim, throttle, lever, brake) {
    const p = this.p;
    if (this._shiftT > 0) this._shiftT = Math.max(0, this._shiftT - dt);
    if (this._syncT > 0 && this._shiftT <= 0) this._syncT = Math.max(0, this._syncT - dt);
    if (this._biteT > 0 && this._shiftT <= 0) this._biteT = Math.max(0, this._biteT - dt);
    if (this._cutT > 0) this._cutT = Math.max(0, this._cutT - dt);
    this.brake = clamp(brake, 0, 1);
    let e = 1 - smoothstep(0.22, 0.82, clamp(lever, 0, 1));
    if (this._biteT > 0) e *= this._shiftT > 0 ? 0 : easeIn(this._biteT, shiftTiming(this.specs?.id).bite);
    this.engagement = e;
    const thr = this._cutT > 0 ? 0 : clamp(throttle, 0, 1);
    this.thrEff = thr;
    const G = this.G, r = p.rR, eff = p.efficiency;
    const Mr2 = this.mEff * r * r;
    // drum brake: up to ≈0.6 g of retardation (stopping the rollers)
    const Fb = this.brake * 0.6 * this.mass * G0 * smoothstep(0, 0.3, this.v);
    const Tr = (this.roadForce() + Fb) * r; // resisting torque at the wheel (≥ 0)
    const hasTq = typeof sim.netTorque === 'function' && typeof sim.omega === 'number';
    this.loadTorque = 0; this.extraInertia = 0;

    if (G <= 0 || e < 0.005 || !hasTq) {
      this.locked = false;
      sim.step(dt, { throttle: thr, loadTorque: 0, clutch: 1, extraInertia: 0 });
      if (!hasTq && G > 0 && e > 0.5) {
        // FallbackEngine (no torque model): the drum just follows the engine
        const vt = ((Math.max(0, sim.rpm) * RPM2W) / G) * r;
        this.v += (vt - this.v) * (1 - Math.exp(-dt * 2.5 * e));
        this.locked = true;
      } else this.v = Math.max(0, this.v - (dt * Tr) / (this.mEff * r));
    } else {
      const Ie = +sim.inertia > 0 ? +sim.inertia : +sim.p?.inertia > 0 ? +sim.p.inertia : 0.045;
      const peak = +sim.p?.peakTorque > 0 ? +sim.p.peakTorque : 55;
      const Tcap = e * 1.7 * peak * (this._syncT > 0 ? (p.syncBoost ?? 3) : 1);
      const Te = sim.netTorque(thr);
      const slip0 = sim.omega - G * (this.v / r);
      let done = false;
      if (this.locked || Math.abs(slip0) < 6) {
        // rigid: the road load and the bike's inertia, reflected through the gearing, sit on the crank
        let Iext = Mr2 / (G * G * eff), Lc = Tr / (G * eff);
        let a = (Te - Lc) / (Ie + Iext);
        let Tc = Te - Ie * a;
        if (Tc < 0) { // the wheel drives the engine (engine braking): losses now help the brake
          Iext = (Mr2 * eff) / (G * G); Lc = (Tr * eff) / G;
          a = (Te - Lc) / (Ie + Iext); Tc = Te - Ie * a;
        }
        if (Math.abs(Tc) <= Tcap) {
          sim.step(dt, { throttle: thr, loadTorque: Lc, clutch: 1, extraInertia: Iext });
          this.v = Math.max(0, (sim.omega / G) * r);
          this.loadTorque = Lc; this.extraInertia = Iext;
          this.locked = true;
          done = true;
        } else this.locked = false;
      }
      if (!done) {
        // slipping: the clutch transmits up to its capacity, but never more than closes the slip within this
        // step (implicit friction — no overshoot past the new ratio's rpm at a 60 Hz frame rate)
        const etaS = slip0 > 0 ? eff : 1 / eff;
        const Tstar = (slip0 / dt + Te / Ie + (G * Tr) / Mr2) / (1 / Ie + (G * G * etaS) / Mr2);
        const Tc = clamp(Tstar, -Tcap, Tcap);
        sim.step(dt, { throttle: thr, loadTorque: Tc, clutch: 1, extraInertia: 0 });
        this.loadTorque = Tc;
        let Tw = G * Tc * (Tc > 0 ? eff : 1 / eff);
        // shift shock: the dogs slam the flywheel onto the new ratio; what the tyre can't put into the drum
        // (≈ rear-wheel load × μ) chirps the tyre / winds up the cush drive instead
        if (this._syncT > 0) { const lim = 0.95 * 0.55 * this.mass * G0 * r + 30; Tw = clamp(Tw, -lim, lim); }
        const w1 = this.v / r + (dt * (Tw - Tr)) / Mr2;
        this.v = Math.max(0, w1 * r);
        const slip1 = sim.omega - G * (this.v / r);
        if (Math.sign(slip1) !== Math.sign(slip0) || Math.abs(slip1) < 2) this.locked = true;
      }
    }
    this.slipRpm = G > 0 && e > 0.005 ? sim.rpm - this.rpmInGear(this.gear) : 0;
    // a shift is "complete" once the clutch holds again: log the rpm it settled at
    const pe = this._pending;
    if (pe) {
      pe.t += dt;
      if ((this.locked && this._shiftT <= 0 && pe.t > 0.06) || pe.t > 1.5) {
        pe.rpmAfter = sim.rpm; pe.vAfter = this.v; pe.locked = this.locked;
        this.shiftLog.push(pe);
        if (this.shiftLog.length > 50) this.shiftLog.shift();
        this._pending = null;
      }
    }
  }
}

export const ordinal = (g) => (g === 0 ? 'neutral' : `${g}${['st', 'nd', 'rd'][g - 1] || 'th'}`);
export const gearLabel = (g) => (g === 0 ? 'N' : String(g));
export default RollingRoad;
