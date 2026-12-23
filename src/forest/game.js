// The forest road as a ride of the garage: the same bike, engine and sound, its own renderer and its own loop.
// The app loads this file (and through it the whole forest) only when somebody chooses the road; it takes the place of
// RideMode in src/main.js: enter(), exit(), update(). While it runs the garage viewer stands still without its buffers.
import { FramePacer } from '../core/frame-pace.js';
import { ownMaterials } from '../core/shared-materials.js';
import { attachTouch } from '../sim/touch.js';
import { defaultStorage } from '../sim/game.js';
import { RideInput } from '../sim/input.js';
import { t, tc, addPack, onLang } from '../ui/i18n.js';
import { FOREST_BIKES } from './bikes.js';
import { Road, noise } from './path.js';
import { CRASH_S, ForestRider, HELPS } from './rider.js';
import { bestKey, loadBest, LoopRun, PENALTY, SPLITS } from './run.js';
import { sameScene, SETTINGS, stageFor } from './settings.js';
import { Stage } from './stage.js';
import { clock, ForestUI, gap } from './ui.js';
import { WeatherSound } from './weather-sound.js';

const START = 40, LINE = 43, // he waits three metres before the line
   ASSETS = 20e6, HALF = 9.2e6, STORE = 'thg.forest.v1', MOODS = { rain: 1, sun: 2 };
const FELL = { tree: 'You hit a tree', fence: 'You hit a fence', 'stack of logs': 'You hit a stack of logs' };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
let pack = null;

/** A second model of the same bike in the chosen paint. Rain and mud go onto materials of its own, not the garage's. */
const painted = new WeakSet(); let paint = 0;
function ownBike(def) {
  if (painted.has(def)) return; painted.add(def); const build = def.build;
  def.build = (o = {}) => (o.colorIndex == null ? ownMaterials(() => build.call(def, { ...o, colorIndex: paint })) : build.call(def, o)); // the garage always names a colour, bike.js never does
}

export class ForestGame {
  /**
   * @param {{viewer:any, sound?:any, hudRoot:HTMLElement, bikeId:string, loadBike:(id:string)=>Promise<any>, bikeName:(id:string)=>string,
   *   colorIndex?:number, mood?:'rain'|'sun', loading:(share:number|null)=>void,
   *   onGarage:()=>void, onTrail:()=>void, onBike:(id:string)=>void, onError?:(e:Error)=>void}} o
   */
  constructor(o) {
    this.o = o; this.viewer = o.viewer; this.sound = o.sound; this.root = o.hudRoot; this.active = false; this.storage = defaultStorage();
    let s = {}; try { s = JSON.parse(this.storage.getItem(STORE)) || {}; } catch { /* first visit */ }
    this.set = { help: HELPS.includes(s.help) ? s.help : 'full', gearbox: ['auto', 'assisted', 'manual'].includes(s.gearbox) ? s.gearbox : 'auto', mood: o.mood || (s.mood === 'sun' ? 'sun' : 'rain') };
    this.phone = matchMedia('(pointer: coarse)').matches; this.pacer = new FramePacer(); this.stats = { frames: 0, crashes: 0, restarts: 0, time: 0 };
    this.run = null; this.watch = false; this.dirty = true; this.told = {};
  }
  _save() { try { this.storage.setItem(STORE, JSON.stringify(this.set)); } catch { /* private mode */ } }
  get supported() { return FOREST_BIKES.includes(this.o.bikeId); }
  get picture() { return stageFor(this.viewer.graphicsChoice || 'balanced', this.phone); }

  async enter(model, specs, engine) {
    this.model = model; this.specs = specs; this.engine = engine; this.active = true;
    pack ??= addPack(() => import('./lang-sl.js')); await pack; if (!this.active) return;
    this.ui = new ForestUI(this.root, { menu: () => this._menu(), onPause: () => this.pause(), onResume: () => (this.supported ? this.resume() : this.o.onGarage()) }); this._offLang = onLang(() => this._relabel());
    if (!this.supported) { this.ui.show(); return; }
    // the garage lets go of its buffers with its last picture and rests
    this.viewer.garage.visible = false; this.viewer.render(); this.viewer.stop(); this.stopped = true;
    this.road = new Road(); await this._stage(); if (!this.active) return;
    this.input = new RideInput(); this.input.attach(); if (this.phone) { this.touch = attachTouch(this.root, this.input, { auto2: this.rider.auto2 }); this.root.querySelector('.ride-touch [data-action=camera]')?.remove(); }
    this._away = () => { if (document.hidden || !document.hasFocus()) this.pause(); }; window.addEventListener('blur', this._away); document.addEventListener('visibilitychange', this._away);
    this.moved = -1e9; this._mouse = (e) => { if (e.movementX || e.movementY || e.type !== 'mousemove') this.moved = performance.now(); }; window.addEventListener('mousemove', this._mouse); window.addEventListener('pointerdown', this._mouse);
    this._size = new ResizeObserver(() => { this.dirty = true; }); this._size.observe(this.root);
    this.sound?.setListener?.('rider'); this.sound?.setSpace?.({ zone: 'forest', wet: 0.5 }); this.engine.takeEvents?.();
    this.rider.off = false; if (!engine.running && !engine.starting) engine.start();
    window.__forest = this; this.last = null; this._loop = (ts) => { this.raf = requestAnimationFrame(this._loop); try { this._frame(ts); } catch (e) { cancelAnimationFrame(this.raf); this.o.onError?.(e); } }; this.raf = requestAnimationFrame(this._loop);
    this._hello();
  }

  /** Load the picture for the present Picture setting; again when a setting needs other plants. */
  async _stage() {
    const name = this.quality = this.picture, turn = this.turn = (this.turn || 0) + 1, canvas = document.createElement('canvas'); canvas.className = 'fr-canvas'; this.loading = true; paint = this.o.colorIndex || 0;
    const old = this.stage; this.stage = null; old?.dispose(); old?.renderer.domElement.remove(); this.root.prepend(canvas);
    let share = 0, bytes = 0; const tell = (x) => { if (x > share && turn === this.turn && this.active) { share = x; this.o.loading(share); } }; this.o.loading(0);
    const seen = typeof PerformanceObserver === 'undefined' ? null : new PerformanceObserver((l) => { for (const e of l.getEntries()) if (/\.(webp|bin|json)/.test(e.name)) bytes += e.encodedBodySize || 0; tell(Math.min(0.75, 0.78 * bytes / (SETTINGS[name].half ? HALF : ASSETS))); }); try { seen?.observe({ type: 'resource' }); } catch { /* no byte count here */ }
    let stage = null;
    try {
      ownBike((await this.o.loadBike(this.o.bikeId)).default);
      stage = await Stage.load({ canvas, road: this.road, q: { ...SETTINGS[name] }, bikeId: this.o.bikeId, size: () => [this.root.clientWidth, this.root.clientHeight], onProgress: tell });
    } catch (e) { canvas.remove(); this.loading = false; throw e; } finally { seen?.disconnect(); }
    if (!this.active || turn !== this.turn) { stage.dispose(); canvas.remove(); return; }
    if (!this.rider) { const r = this.rider = new ForestRider({ road: this.road, trunks: stage.world.plants.trunks, geometry: this.model.geometry, specs: this.specs, engine: this.engine }); r.help = this.set.help; r.gearbox = this.set.gearbox; r.reset(START); }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (this.stage === stage && this.active) this.o.onError?.(new Error('WebGL context lost')); });
    stage.setMood(MOODS[this.set.mood]); stage.resize(); this.stage = stage; if (this.run) this._race(this.run.phase !== 'done'); this._settle(this.rider.out); stage.bike.trim?.(stage.cam);
    // the first pictures compile the shaders: behind the loading card, not on the road
    for (let i = 0; i < 2; i++) { await breath(); if (this.stage !== stage) return; stage.draw(); }
    this.loading = false; this.dirty = true; this.last = null; this.o.loading(null);
  }
  _settle(st) { this.stage.cut(); for (let i = 0; i < 12; i++) this.stage.step(1 / 60, st); }
  _place(s, o) { this.rider.reset(s, o); this.ui.fade(false); this.fell = null; this.turning = 0; if (this.stage) { this.stage.cut(); this.stage.step(1 / 60, this.rider.out); } this.last = null; }

  // ───────────── what is going on
  _hello() {
    const pad = [...(navigator.getGamepads?.() || [])].some((p) => p?.connected);
    this.ui.say(this.phone ? t('Gas and brake on the right, steer on the left') : pad ? t('Right trigger gas, left trigger brake, left stick steer') : t('[W] gas  [S] brake  [A] [D] steer'), 9); this.told.hello = 0; if (this.set.gearbox === 'manual') this.told.gears = 0;
  }
  /** With his own hands on the gearbox: the two keys, once, and again when he stays in one gear at the limiter. */
  _gears(seconds = 4) { if (!this.phone && !this.rider.auto2) this.ui.say(t('[E] next gear  [Q] gear down'), seconds); this.told.gears = 0; }
  free(s = START, o) { this.run = null; this.watch = false; this._clear(); this._place(s, o); this.resume(); }
  /** Lines, flags and the bike's lighter help belong to the timed run. */
  _race(on) { this.rider.clock = on; const W = this.stage?.world; if (!W) return; const L = this.road.length, at = [LINE, LINE + L / 3, LINE + L * 2 / 3]; W.props.race(on ? at : null); W.ground.marks.value.set(at[0], at[1], at[2], on ? 1 : 0); }
  timed() { this.watch = false; this._clear(); this.rider.mend(); this.stage?.world.props.mend(); this._race(true); this._place(START); this.run = new LoopRun({ length: this.road.length, storage: this.storage, key: bestKey(this.o.bikeId, this.set.help), lead: LINE - START - 1.4 }); this.resume(); this.ui.say(this.set.help === 'off' ? t('A fall costs {n} s', { n: PENALTY }) : t('On the clock you steer and brake yourself. A fall costs {n} s', { n: PENALTY }), 5); this.ui.setCount('3'); }
  demo() { this.run = null; this._clear(); this.watch = true; this.resume(); this.ui.say(this.phone ? t('Touch gas to ride yourself') : t('Press [W] to ride yourself'), 5); }
  _clear() { this.ended = 0; this._race(false); this.ui.setClock(''); this.ui.setCount(''); this.ui.split.textContent = ''; }
  pause() { if (!this.rider || this.ui.open || this.loading) return; this.results = null; this.ui.show(); this.dirty = true; this.input.down.clear(); }
  resume() { if (!this.rider) return; this.ui.hide(); this.results = null; if (this.run?.phase === 'done') { this.run = null; this._clear(); } this.last = null; this.input.takeEvents(); if (this.gearNews) { this.gearNews = false; this._gears(6); } }

  _menu() {
    const gar = { id: 'garage', name: t('Garage'), run: () => this.o.onGarage() }, bike = this.specs?.name || this.o.bikeName(this.o.bikeId);
    if (!this.supported) return { title: t('This bike has no cockpit for the forest road yet'), text: t('You see the road from the saddle, so every bike needs its own handlebar, dash and hands. These are ready:'), rows: [...FOREST_BIKES.map((id, i) => ({ id, main: !i, name: t('Ride the {bike}', { bike: this.o.bikeName(id) }), run: () => this.o.onBike(id) })), { ...gar, name: t('Back to the garage') }] };
    const best = loadBest(this.storage, bestKey(this.o.bikeId, this.set.help)), S = this.set, note = best ? t('Best {time}', { time: clock(best.time) }) : t('No time yet');
    if (this.results) {
      const r = this.results, names = ['First time', 'Second time']; return { title: r.best ? t('Your best time') : t('Finished'), text: bike, big: clock(r.time), times: [...r.splits.slice(0, SPLITS).map((x, i) => [t(names[i]), clock(x)]), ...(r.best || !best ? [] : [[t('Best {time}', { time: '' }).trim(), `${clock(best.time)}  (${gap(r.time - best.time)})`]]), ...(r.backs ? [[t('Falls'), `${r.falls}  (+${r.backs * PENALTY} s)`]] : [])],
        rows: [{ id: 'timed', main: true, name: t('Again'), run: () => this.timed() }, { id: 'free', name: t('Free ride'), run: () => { this._clear(); this.run = null; this.resume(); } }, gar] };
    }
    return { title: t('Forest road'), text: bike, rows: [
      { id: 'resume', main: true, name: t('Resume'), run: () => this.resume() },
      { id: 'timed', name: t('Timed run'), note, run: () => this.timed() },
      this.run || this.watch ? { id: 'free', name: t('Free ride'), run: () => { this.run = null; this.watch = false; this._clear(); this.resume(); } } : { id: 'watch', name: t('Watch the ride'), run: () => this.demo() }, null,
      { name: t('Weather'), value: S.mood, options: [['rain', t('Rain')], ['sun', t('Low sun')]], set: (m) => this.setMood(m) },
      { name: t('Riding help'), value: S.help, options: [['full', t('Full')], ['steer', t('Steering')], ['off', tc('Off', 'setting')]], set: (h) => this.setHelp(h) },
      ...(this.rider.auto2 ? [] : [{ name: t('Gearbox'), value: S.gearbox, options: [['auto', t('Automatic')], ['assisted', t('Assisted')], ['manual', t('Manual')]], note: S.gearbox === 'auto' || this.phone ? '' : t('[E] next gear  [Q] gear down'), set: (g) => { this.gearNews = g !== 'auto' && g !== S.gearbox; S.gearbox = this.rider.gearbox = g; this._save(); } }]),
      { name: t('Picture'), value: this.viewer.graphicsChoice || 'balanced', options: [['cool', t('Cool')], ['balanced', t('Balanced')], ['best', t('Best looking')]], note: this.viewer.graphicsChoice === 'best' && !this.phone ? t('Draws the most power: a laptop gets warm') : '', set: (p) => this.setPicture(p) }, null,
      { id: 'trail', name: t('Valley trail'), run: () => this.o.onTrail() }, gar] };
  }
  setMood(m) { if (m === this.set.mood || !this.stage) return; this.set.mood = m; this._save(); this.stage.setMood(MOODS[m]); this._settle(this.rider.out); this.dirty = true; this.o.onMood?.(m); }
  setHelp(h) { if (h === this.set.help) return; const own = (h === 'off') !== (this.set.help === 'off'); this.set.help = this.rider.help = h; this._save(); if (own && this.run && this.run.phase !== 'done') { this.run = null; this._clear(); } } // the time belongs to one kind of help
  setPicture(p) {
    this.viewer.setGraphics(p); const name = this.picture; if (name === this.quality) return; if (sameScene(name, this.quality)) { this.quality = name; Object.assign(this.stage.q, { fps: SETTINGS[name].fps, megapixels: SETTINGS[name].megapixels }); this.stage.shed.reset(); this.dirty = true; return; }
    this._stage().catch((e) => this.active && this.o.onError?.(e));
  }
  _relabel() { this.ui?.relabel(); this.touch?.relabel(); }

  // ───────────── every picture
  _frame(ts) {
    const { pacer, stage, rider, ui } = this; if (!stage || this.loading || document.hidden) return; pacer.observe(ts, ui.open); const fps = ui.open ? 30 : stage.q.fps; if (!pacer.due(ts, this.last, fps)) return;
    const dt = this.last == null ? 1 / 60 : clamp((ts - this.last) / 1000, 0.001, 0.1); this.last = ts; this._events(dt); if (!this.active || this.stage !== stage) return;
    const open = ui.open; if (!open) { const n = dt > 0.05 ? 2 : 1; for (let i = 0; i < n && !ui.open; i++) this._ride(dt / n); } else this._idle(dt); this._sound(open); this.touch?.update(open, !!(this.engine.running || this.engine.starting), true, rider.auto2 || this.set.gearbox === 'auto');
    const off = !open && performance.now() - this.moved > 2000; if (off !== this.quiet) { this.quiet = off; document.getElementById('app')?.classList.toggle('fr-quiet', off); }
    if (stage.resize()) this.dirty = true; ui.update(dt); ui.setSpeed(!open && stage.bike.needle && !rider.out.crashed ? Math.round(rider.out.kmh) : null, rider.out.gear);
    if (!open) { stage.step(dt, rider.out); stage.draw(); this.stats.frames++; this._count(dt, ts, fps); } else if (this.dirty) { stage.step(0, rider.out); stage.draw(); this.stats.menuDraws = (this.stats.menuDraws || 0) + 1; } this.dirty = false;
  }
  _count(dt, ts, fps) { const c = this.sec || (this.sec = { n: 0, sum: 0, t: ts }); c.n++; c.sum += dt; if (ts - c.t < 1000) return; this.fps = c.n / (ts - c.t) * 1000; if (this.stage.shed.second(c.sum / c.n, this.pacer.expected(fps), ts)) this.dirty = true; c.n = c.sum = 0; c.t = ts; }

  _events(dt) {
    const { input, rider, ui, phys = rider.phys } = this; input.update(dt, { airborne: false, speed: ui.open ? 0 : phys.speed });
    for (const e of input.takeEvents()) {
      if (e.type === 'ui') { if (ui.open) { if (this.results && e.action === 'back') this.results = null; ui.act(e.action); } continue; } if (e.type === 'pause') { if (ui.open) this.resume(); else this.pause(); return; } if (ui.open) continue;
      if (e.type === 'restart') { if (this.run) this.timed(); continue; }
      if (this.watch) { if (/^(gear|respawn|engine)/.test(e.type)) this.watch = false; else continue; }
      switch (e.type) {
        case 'respawn': if (e.hold || rider.out.speed < 3 || !rider.out.onRoad || phys.crashed) { if (e.hold && this.back && performance.now() - this.back < 900) break; this.back = performance.now(); this._again(); } else ui.say(t('Hold [R] to go back to the road'), 1.6); break;
        case 'gearUp': rider.shift(1); break; case 'gearDown': rider.shift(-1); break; case 'neutral': if (!rider.auto2 && !phys.crashed) { phys.setGear(0); ui.say(t('Neutral'), 1); } break;
        case 'exhaustAB': this._exhaust(); break;
        case 'engine': { const E = this.engine; if (E.running) { if (rider.out.speed < 1 || (e.hold && e.speed == null)) { rider.off = true; E.stop(); } else if (!e.hold) ui.say(t('Hold [Enter] to switch the engine off'), 1.6); } else if (!E.starting && !phys.crashed && !(e.hold && performance.now() - (this.offAt || 0) < 900)) { rider.off = false; if (phys.gear) phys.setGear(0); E.start(); } if (rider.off) this.offAt = performance.now(); break; }
        default: break;
      }
    }
  }
  _exhaust() { const s = this.sound, id = s?.toggleAB?.(), ab = s?.abState?.(); if (id) this.ui.say(`${ab?.active || ''}: ${s.describeExhaust?.(id)?.name || id}`, 2); }
  /** Back to the last good place on the road. */
  _again() { const r = this.rider, cost = this.run?.back(r.phys.crashed); if (cost) this.ui.setSplit(`+${cost} s`, false); this.stats.restarts++; r.phys.takeEvents(); this._place(r.safe - 4, { speed: this.run?.holding ? 0 : 6 }); }

  _ride(dt) {
    const { rider, input, ui, run } = this, k = this.keys || (this.keys = {}), I = input.state, o = rider.out; Object.assign(k, I); this.stats.time += dt;
    if (this.watch) { if (I.throttle > 0.3 || I.frontBrake > 0.3 || Math.abs(I.steer) > 0.4) { this.watch = false; ui.hush(); } else { rider.help = 'full'; const want = 17.5 + 6 * noise(o.s * 0.004, 77); k.throttle = clamp((want - o.speed) * 0.35, 0, 1); k.frontBrake = k.rearBrake = k.steer = k.pitch = k.clutch = 0; } } if (!this.watch) rider.help = this.set.help;
    if (run?.holding) { k.throttle = rider.auto2 ? 0 : k.throttle; k.clutch = 1; k.frontBrake = 0; k.rearBrake = 1; k.steer = 0; }
    rider.step(dt, k); if (rider.splash) this.wx?.splash(rider.splash); while (rider.knocked.length) { const b = rider.knocked.pop(); this.stage.world.props.knock(b.i, b.vx, b.vz); }
    this.land = 0;
    const news = rider.phys.takeEvents(), fell = !this.fell && news.some((ev) => ev.type === 'crash');
    for (const ev of news) {
      if (ev.type === 'contact') { this.hit = ev.kind; this.hitAt = this.stats.time; if (ev.vn > 1.2 && !fell && !this.fell) { this.sound?.sfx?.('land', Math.min(1, ev.vn / 7)); input.rumble(Math.min(1, ev.vn / 8), 0.4, 160); } }
      else if (ev.type === 'land') { const i = ev.impact || 0; this.land = i; if (i > 1 && !fell && !this.fell) this.sound?.sfx?.('land', Math.min(1.2, i / 5)); }
    }
    if (fell) { this.fell = true; this.stats.crashes++; this.sound?.sfx?.('land', 1); input.rumble(1, 0.8, 350); ui.say(t(this.stats.time - (this.hitAt ?? -9) < 0.5 && FELL[this.hit] || 'You fell'), 1.6); } // one thump, not one for every branch
    if (rider.away && !this.turning) { this.turning = 0.5; ui.say(t('Back to the road'), 1.8); ui.fade(true); }
    if (rider.crashT > CRASH_S - 0.3) ui.fade(true); if (rider.lost || (this.turning > 0 && (this.turning -= dt) <= 0)) this._again();
    if (this.told.hello != null && I.throttle > 0.5 && !this.fell && (this.told.hello < 4 || !ui.talking)) { this.told.hello += dt; if (this.told.hello > 4) { this.told.hello = null; if (!this.phone && !run) ui.say(t('[Esc] opens the menu'), 3); } }
    if (this.told.gears != null && this.set.gearbox === 'manual' && !this.watch) { this.told.gears = rider.phys.gear < rider.phys.tr.gears && this.engine.rpm > this.engine.redlineRpm * 0.95 && I.throttle > 0.5 ? this.told.gears + dt : 0; if (this.told.gears > 1.5 && !ui.talking) { this._gears(3); this.told.gears = null; } }
    if (!run) return;
    for (const ev of run.update(dt, o.s)) {
      if (ev.type === 'count') ui.setCount(String(ev.n)); else if (ev.type === 'go') { ui.setCount(t('Go')); this.goAt = 0.9; } else if (ev.type === 'split') ui.setSplit(ev.delta == null ? clock(ev.time) : `${clock(ev.time)}  ${gap(ev.delta)}`, ev.delta == null ? null : ev.delta <= 0);
      else if (ev.type === 'finish') { this.ended = 3.2; rider.clock = false; this.done = { ...ev, splits: run.splits, falls: run.falls, backs: run.backs }; ui.setClock(''); ui.setCount(clock(ev.time)); ui.setSplit(ev.best ? t('Your best time') : gap(ev.delta), ev.best); }
    }
    if (this.goAt > 0 && (this.goAt -= dt) <= 0) ui.setCount(''); if (run.phase === 'run') ui.setClock(clock(Math.floor(run.t * 10) / 10).replace(/\d$/, ''));
    if (this.ended > 0 && (this.ended -= dt) <= 0) { ui.setCount(''); this.results = this.done; ui.show(); this.dirty = true; }
  }
  _idle(dt) { const e = this.engine; e.shiftCut = false; for (let i = 0; i < 8; i++) e.step(dt / 8, { throttle: 0, loadTorque: 0, clutch: 0 }); }

  _sound(paused) {
    const e = this.engine, snd = this.sound; for (const ev of e.takeEvents?.() || []) { if (ev === 'crank' || ev === 'kick') { if (ev === 'crank' || !this._kicked) snd?.playStart?.(e.startKind); this._kicked = ev === 'kick'; } else if (ev === 'started') this._kicked = false; else if (ev === 'stalled' || ev === 'stopped') snd?.playStop?.(); }
    if (!snd?.update) return; const p = this.rider.phys, o = this.rider.out, f = this.sf || (this.sf = { surface: 'wet', waterDepth: 0 });
    f.rpm = e.rpm; f.gear = paused ? 0 : p.gear; f.clutch = paused ? 1 : p.engagement ?? 1; f.throttle = e.running && !paused ? Math.max(0, p.input.throttle) : 0; f.throttleEff = e.running && !paused ? e.throttle ?? p.input.throttle : 0; f.load = e.load; f.speed = paused ? 0 : p.speed; f.running = e.running; f.limiter = e.limiter; f.limiterDuty = e.limiterDuty;
    f.surface = o.onRoad ? 'wet' : 'grass'; f.airborne = !p.grounded; f.skid = !paused && !!p._skidding; f.wheelspin = paused ? 0 : p.wheelspin ?? 0; f.lean = paused ? 0 : p.lean || 0; f.tyreSlip = paused ? 0 : Math.max(0, -(p.rear?.contact ? p.rear.kappa || 0 : 0), -(p.front?.contact ? p.front.kappa || 0 : 0)); f.scrape = paused ? 0 : p.scrape ?? 0; f.landing = paused ? 0 : this.land || 0; snd.update(f);
    // the rain joins the engine's own output, so it is made anew when the player changes the engine sound
    const inner = snd.inner; if (inner !== this.wxOn && inner?.ready && inner.output && inner.context) { this.wx?.dispose(); this.wxOn = inner; this.wx = new WeatherSound(inner.context, inner.output); }
    this.wx?.set({ v: paused || p.crashed ? 0 : o.speed, rain: this.set.mood === 'rain' ? 1 : 0, wet: o.wet, puddle: o.puddle, ground: p.grounded ? 1 : 0, load: e.load }, !paused);
  }

  /** For src/main.js, whose viewer calls this only while the "not for this bike" card is open. */
  update() {}
  get menu() { return this.ui; }

  exit() {
    this.active = false; if (this.raf) cancelAnimationFrame(this.raf); this.engine && (this.engine.shiftCut = false); this.wx?.dispose(); this.wx = null; this.touch?.dispose(); this.input?.detach(); this._offLang?.(); this._size?.disconnect(); this.ui?.dispose(); document.getElementById('app')?.classList.remove('fr-quiet');
    if (this._away) { window.removeEventListener('blur', this._away); document.removeEventListener('visibilitychange', this._away); } if (this._mouse) { window.removeEventListener('mousemove', this._mouse); window.removeEventListener('pointerdown', this._mouse); }
    this.stage?.dispose(); this.stage?.renderer.domElement.remove(); this.stage = null; this.rider = null; if (window.__forest === this) window.__forest = null; if (this.stopped) { this.stopped = false; this.viewer.garage.visible = true; this.viewer.start(); }
  }
}
/** Let the page draw. Never waits for a picture a hidden tab will not make. */
const breath = () => new Promise((r) => { if (document.hidden) setTimeout(r, 0); else requestAnimationFrame(() => setTimeout(r, 0)); });
export { ForestGame as RideMode, FOREST_BIKES };
export default ForestGame;
