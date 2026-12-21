// Check stable text writes, instruments and canvas cadence with the real
// RideHud and its production imports on a minimal instrumented DOM.
import assert from 'node:assert/strict';
import { RideHud } from '../src/sim/hud.js';

const TOTAL = { text: 0, html: 0, clears: 0 };

function makeCtx() {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'clearRect') return () => { TOTAL.clears++; };
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 12 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
class FakeStyle { setProperty(k, v) { this[k] = v; } }
class FakeEl {
  constructor(tag = 'div') {
    this.tagName = String(tag).toUpperCase();
    this.children = []; this.parentElement = null; this.firstChild = null;
    this.style = new FakeStyle(); this.hidden = false; this.offsetWidth = 0;
    this._cls = ''; this._classes = new Set(); this._text = ''; this._html = '';
    this.writes = 0; this.htmlWrites = 0;
    if (this.tagName === 'CANVAS') this.width = this.height = 0;
  }
  appendChild(c) { c.parentElement = this; if (!this.children.length) this.firstChild = c; this.children.push(c); return c; }
  remove() {}
  replaceChildren(...ns) { this.children = []; this.firstChild = null; for (const n of ns) this.appendChild(n); }
  get className() { return this._cls; }
  set className(v) { this._cls = String(v); this._classes = new Set(this._cls.split(/\s+/).filter(Boolean)); }
  get classList() { return this; }
  contains(c) { return this._classes.has(c); }
  add(...cs) { for (const c of cs) this._classes.add(c); this._cls = [...this._classes].join(' '); }
  remove(...cs) { for (const c of cs) this._classes.delete(c); this._cls = [...this._classes].join(' '); }
  toggle(c, force) {
    const on = force === undefined ? !this._classes.has(c) : !!force;
    on ? this._classes.add(c) : this._classes.delete(c);
    this._cls = [...this._classes].join(' ');
    return on;
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); this.writes++; TOTAL.text++; }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this.htmlWrites++; TOTAL.html++; if (!this.children.length) this.appendChild(new FakeEl('svg')); }
  getContext() { return makeCtx(); }
}

const DOC = { body: new FakeEl('div'), head: new FakeEl('head'), createElement: (t) => new FakeEl(t), getElementById: () => null };
globalThis.window = { devicePixelRatio: 2, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, performance: { now: () => 0 } };
globalThis.document = DOC;

// ── a real instance (xr650r → lcd style: the deepest sim readout path) ──
const hud = new RideHud(null, {
  specs: { id: 'xr650r', name: 'XR650R', transmission: { type: 'manual' }, chassis: { top_speed_kmh: 160 } },
  model: {}, world: {}, engine: { p: { redline: 6500, limiter: 7000 } }, track: null, units: 'kmh',
});
hud.helpVisible = false; hud._helpPinned = true;

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
};

const state = (over = {}) => ({
  speed: 0, rpm: 0, gear: 0, trip: 0, running: false, starting: false, stalled: false,
  autopilot: false, crashed: false, limiter: false, headlight: false, autoClutch: false,
  autoShift: false, auto2: false, gearbox: 'manual', gears: 5, ignition: true,
  device: 'kb', kick: false, time: 5, force: false,
  lastAir: 0, lastJump: 0, surface: 'asphalt', cam: 'chase', exhaust: 'stock',
  frontBrake: 0, rearBrake: 0, throttle: 0, clutch: 0,
  wayBack: null, ghostPos: null, phys: { pos: { x: 0, z: 0 }, yaw: 0, visualYaw: 0 },
  ...over,
});
const game = (over = {}) => ({
  mode: 'trial', name: 'TIME TRIAL', phase: 'running', lapTime: 60000, lap: 1, laps: 3,
  best: 55000, lastLap: null, time: 60000, score: 1234, timeLeft: 60, mult: 1, comboT: 0,
  splitDelta: undefined, climb: null, next: null, wrongWay: false, fade: 0,
  ...over,
});
const gate = { position: { x: 10, z: 0 }, index: 0, total: 3, finish: false, dist: 42 };
const writes = (fn) => { const t0 = TOTAL.text, h0 = TOTAL.html; fn(); return [TOTAL.text - t0, TOTAL.html - h0]; };
const run = (s, dt = 0.05) => hud.update(dt, s);

// ── game level: stable frame → nothing re-written ──
{
  hud.setLevel('game');
  const riding = state({ running: true, rpm: 5200, gear: 3, speed: 20, game: game({ next: gate, lapTime: 60 }) });
  run(riding);
  const [t1, h1] = writes(() => run(riding));
  check('game: stable frame writes no unchanged text', t1 + h1 === 0, `${t1}+${h1}`);
  check('game: gMode/gTime/sub/delta/cp show the snapshot', hud.gMode.textContent === 'TIME TRIAL' && hud.gTime.textContent === '1:00.00' && hud.cpLabel.textContent === 'CHECKPOINT 1/2' && hud.cpDist.textContent === '42 m', `${hud.gMode.textContent} | ${hud.gTime.textContent} | ${hud.cpLabel.textContent}`);
}
// ── game level: changing values still reach the DOM, canvas cadence intact ──
{
  const a = state({ running: true, rpm: 3000, gear: 2, speed: 14, game: game({ next: gate, lapTime: 61.234, splitDelta: -2.5 }) });
  const b = state({ running: true, rpm: 6400, gear: 4, speed: 30, game: game({ next: gate, lapTime: 67.456, splitDelta: 1.234 }) });
  run(a); hud._gear = null; run(b);
  check('game: changing gear/speed/time are written', hud.gearD.textContent === '4' && hud.gTime.textContent === '1:07.46' && hud.gDelta.textContent === '+1.23', `${hud.gearD.textContent} ${hud.gTime.textContent} ${hud.gDelta.textContent}`);
  const before = TOTAL.clears; run(b);
  check('game: compact cluster still repaints every frame', TOTAL.clears - before === 1, `${TOTAL.clears - before} paint`);
}
// ── min level: stable frame → nothing re-written ──
{
  hud.setLevel('min');
  const riding = state({ running: true, rpm: 3800, gear: 1, speed: 10, game: game({ splitDelta: null }) });
  run(riding);
  const [t1, h1] = writes(() => run(riding));
  check('min: stable frame writes no unchanged text', t1 + h1 === 0, `${t1}+${h1}`);
}

// ── sim level: stable frame → zero writes across readouts, lamps, centre ──
{
  hud.setLevel('sim');
  const riding = state({
    running: true, rpm: 5200, gear: 3, speed: 20, trip: 1234.5, surface: 'asphalt', cam: 'helmet', exhaust: 'stock',
    lastAir: 0, lastJump: 0, game: game({ next: gate }),
  });
  run(riding);
  const [t1, h1] = writes(() => run(riding));
  check('sim: stable frame writes no unchanged text (incl. _centre)', t1 + h1 === 0, `${t1}+${h1}`);
  check('sim: readouts hold the snapshot', hud.iSurface.textContent === 'Asphalt' && hud.iTrip.textContent === '1.23 km' && hud.iCam.textContent === 'Helmet cam', `${hud.iSurface.textContent} · ${hud.iTrip.textContent}`);
  const sr = hud.sr.textContent;
  check('sim: screen-reader line tracks speed/gear/rpm', /72 km\/h · gear 3 · 5200 rpm/.test(sr), sr);
}
// ── sim level: fade and aria still follow the snapshot ──
{
  const f = state({ running: true, rpm: 5200, gear: 3, speed: 20, game: game({ fade: 0.42 }) });
  run(f);
  check('sim: fade keeps tracking every frame', hud.fadeEl.style.opacity === '0.42', hud.fadeEl.style.opacity);
}
// ── sim level: changing values still written ──
{
  const a = state({ running: true, rpm: 5200, gear: 3, speed: 20, trip: 1234.5 });
  const b = state({ running: true, rpm: 5400, gear: 4, speed: 26, trip: 2420, surface: 'gravel', cam: 'orbit', lastAir: 1.4, lastJump: 3.2 });
  run(a);
  const before = TOTAL.text;
  run(b);
  check('sim: changing trip/surface/jump/cam written', TOTAL.text > before, `${TOTAL.text - before} writes`);
  check('sim: readouts updated', hud.iTrip.textContent === '2.42 km' && hud.iSurface.textContent === 'Gravel' && hud.iJump.textContent === '1.40 s · 3.2 m' && hud.iCam.textContent === 'Free orbit', `${hud.iTrip.textContent} ${hud.iJump.textContent}`);
}

// ── all six status lamps still toggle; ENGINE text still transitions ──
{
  hud.setLevel('sim');
  const lamp = (over, want) => {
    run(state(over));
    const lamp = (el) => el.classList.contains('on');
    assert.equal(lamp(hud.lN), !!want.N, 'N lamp');
    assert.equal(lamp(hud.lAuto), !!want.auto, 'AUTO lamp');
    assert.equal(lamp(hud.lLim), !!want.lim, 'LIMITER lamp');
    assert.equal(lamp(hud.lHead), !!want.head, 'HEADLIGHT lamp');
    if (want.engText) assert.equal(hud.lEng.textContent, want.engText, 'ENGINE text');
    assert.equal(lamp(hud.lEng), !!want.engOn, 'ENGINE lamp');
    assert.equal(lamp(hud.lAp), !!want.ap, 'AUTOPILOT lamp');
  };
  lamp({ gear: 0, running: true }, { N: true, engOn: false, ap: false });
  lamp({ gear: 3, running: true }, { N: false, engText: 'ENGINE', engOn: false });
  lamp({ gear: 3, autoClutch: true, running: true }, { N: false, auto: true, engText: 'ENGINE' });
  lamp({ gear: 3, limiter: true, running: true }, { N: false, lim: true });
  lamp({ gear: 3, headlight: true, running: true }, { N: false, head: true });
  lamp({ gear: 3, running: false }, { N: false, engText: 'ENGINE OFF', engOn: true });
  lamp({ gear: 3, running: false, starting: true }, { N: false, engText: 'STARTING…', engOn: true });
  lamp({ gear: 3, autopilot: true, running: true }, { N: false, ap: true });
  const stable = state({ gear: 3, running: true });
  run(stable); run(stable);
  check('lamp states stay stable (no lEng re-write)', hud.lEng.textContent === 'ENGINE' && hud.lN.classList.contains('on') === false, hud.lEng.textContent);
}
// ── _game / _centre invoked directly, twice → second call writes nothing ──
{
  hud.setLevel('sim');
  const s = state({ running: true, rpm: 5200, gear: 3, speed: 20, crashed: false, game: game({ next: gate }) });
  RideHud.prototype._game.call(hud, s);
  const [t1, h1] = writes(() => RideHud.prototype._game.call(hud, s));
  check('_game: stable snapshot re-invoked writes no text', t1 + h1 === 0, `${t1}+${h1}`);
  RideHud.prototype._centre.call(hud, s);
  const [t2] = writes(() => RideHud.prototype._centre.call(hud, s));
  check('_centre: stable snapshot re-invoked writes no text', t2 === 0, `${t2}`);
  const crash = state({ crashed: true, crashReason: 'Went off track', running: true, rpm: 100, gear: 3, game: game() });
  RideHud.prototype._centre.call(hud, crash);
  const [t3] = writes(() => RideHud.prototype._centre.call(hud, crash));
  check('_centre: crash keeps big text, class toggles, then stabilises', hud.cBig.textContent === 'CRASHED' && hud.center.classList.contains('crash') && t3 === 0, `${hud.cBig.textContent}`);
}

// ── centre message changes are still pushed (engine off tip, countdown) ──
{
  hud.setLevel('sim');
  run(state({ running: false, starting: false, device: 'kb', kick: false }));
  check('_centre: keyboard engine-off hint', /Press Enter to start/.test(hud.cSmall.textContent) && hud.cBig.textContent === 'Engine off', hud.cSmall.textContent);
  run(state({ running: false, starting: false, device: 'pad', kick: false, autoClutch: true }));
  check('_centre: pad engine-off hint', /Hold A to start/.test(hud.cSmall.textContent), hud.cSmall.textContent);
  run(state({ running: true, gear: 3, speed: 20, game: game({ phase: 'countdown' }) }));
  check('_centre: countdown tip shown', /Hold W to rev/.test(hud.cSmall.textContent), hud.cSmall.textContent);
}

console.log(`\n${pass} passed, ${fail} failed (${hud.specs.id}, total text writes in this run: ${TOTAL.text})`);
if (fail) process.exit(1);
