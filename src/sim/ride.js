// ─────────────────────────────────────────────────────────────────────────────
// RideMode — the riding simulator + game (contract: ARCHITECTURE.md).
//
//   const ride = new RideMode({ viewer, sound, hudRoot });
//   ride.autopilot = true;              // optional (shot mode / demo)
//   await ride.enter(model, specs, engineSim);
//   viewer.onFrame((dt) => ride.update(dt));
//   ride.simulate(seconds)              // deterministic fast-forward (fixed dt)
//   ride.exit();
//
// Wires: World (terrain + track) ↔ BikePhysics (+ EngineSim) → BikeModel root
// transform & pose() → Rider → Effects → RideCamera → RideHud → EngineSound.
// Game layer: Game (modes, checkpoints, timing, stunts, respawn) + RideMenu
// (mode select / pause / settings / results) + LapRecorder/GhostBike (best-lap
// ghost). Uses only the BikeModel contract, so any bike works.
//
// URL extras (ride): game=free|trial|stunt|climb (start that mode directly),
// menu=1 (show the mode menu, e.g. for screenshots).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { EngineSim } from './engine-sim.js';
import { BikePhysics } from './physics.js';
import { World } from './world.js';
import * as CAMERA from './camera.js';
import { RideInput } from './input.js';
import { RideHud } from './hud.js';
import { Rider } from './rider.js';
import { Effects } from './effects.js';
import { Autopilot } from './autopilot.js';
import { Game, GAME_MODES, resolveTrack, loadSettings, saveSettings, defaultStorage, fmtTime, TrackPilot, loadBest } from './game.js';
import { RideMenu, UiSfx } from './menu.js';
import { LapRecorder, GhostBike, loadGhost, saveGhost } from './replay.js';

const { RideCamera } = CAMERA;
const CAM_LABELS = CAMERA.CAM_LABELS || {};
const CAM_MODES = CAMERA.CAM_MODES || ['chase', 'helmet', 'trackside', 'orbit'];
// where the physical engine sound is heard from, per ride camera (SoundHub / PhysicalEngineSound listener presets)
const CAM_LISTENER = { chase: 'rear', helmet: 'rider', trackside: 'side', orbit: 'side' };

// survives RideMode instances: switching bikes while riding keeps your mode
let lastSession = null;

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _ex = new THREE.Vector3();

/** Place the physics bike (new contract reset({position, heading, speed}) or the legacy reset(pos, heading, {speed})). */
function physReset(phys, position, heading, speed = 0) {
  const arg = new THREE.Vector3().copy(position);
  arg.position = position.clone(); arg.heading = heading; arg.speed = speed;
  phys.reset(arg, heading, { speed });
}

/** Short exhaust name for the HUD / toasts (catalogue names carry part numbers and caveats). */
function exhaustLabel(o, id = '') {
  if (!o) return id || '—';
  if (o.kind === 'stock') return 'Stock';
  const s = String(o.name || id).replace(/\s*\((?!VIRTUAL).*?\)/g, '').split(/[;,]/)[0].replace(/\s+/g, ' ').trim();
  return s.length > 34 ? `${s.slice(0, 33).trim()}…` : s;
}

/** Normalise physics events (array objects or emitter args) to {type, …}. */
function normEvent(type, a) {
  if (a && typeof a === 'object' && !a.isVector3) return { type, ...a };
  switch (type) {
    case 'shift': return { type, gear: a };
    case 'land': return { type, impact: typeof a === 'number' ? a : 0 };
    case 'crash': return { type, reason: a };
    case 'wheelie': case 'stoppie': return { type, phase: a };
    default: return { type, value: a };
  }
}

export class RideMode {
  /** @param {{viewer:any, sound?:any, hudRoot?:HTMLElement, seed?:number}} o */
  constructor({ viewer, sound = null, hudRoot = null, seed = 7 } = {}) {
    this.viewer = viewer;
    this.sound = sound;
    this.hudRoot = hudRoot;
    this.seed = seed;
    this._autopilot = false;
    this.active = false;
    this.time = 0;
    this.trip = 0;
    this._pose = {};
    this._physQ = [];
    this._shake = 0;
    this.timeScale = 1;
    this._snapObj = { onGround: { front: true, rear: true } };
  }

  get autopilot() { return this._autopilot; }
  set autopilot(v) { this.setAutopilot(!!v); }

  setAutopilot(on) {
    this._autopilot = !!on;
    if (this.phys) {
      if (on) { this._makePilot(); this.ap.reset(); this.phys.autoClutch = true; }
      else { this.phys.input.curvature = null; this.phys.input.pitch = 0; }
    }
  }

  _makePilot() {
    if (this.ap) return;
    // follow the track spline via track.autopilotTarget when the track offers it,
    // else the legacy trail autopilot, else plain pure pursuit on the spline
    if (typeof this.track.autopilotTarget === 'function') this.ap = new TrackPilot(this.track, this.phys);
    else { try { if (this.world.trail && this.world.features) this.ap = new Autopilot(this.world, this.phys); } catch (e) { this.ap = null; } }
    if (!this.ap) this.ap = new TrackPilot(this.track, this.phys);
    this._syncPilot();
  }

  /** Stunt challenge in the jump park: the autopilot rides the park's jump lines. */
  _syncPilot() {
    if (!this.ap || !this.game) return;
    const m = this.game.mode;
    this.ap.usePark = m === 'stunt' && !!this.track.park && this.game.usePark;
    this.ap._pi = -1;
  }

  /**
   * @param {import('../core/bike-model.js').BikeModel} model
   * @param {object} specs
   * @param {EngineSim} [engineSim]
   * @param {{autopilot?:boolean, quality?:'low'|'high', mode?:string}} [opts]
   */
  async enter(model, specs, engineSim, opts = {}) {
    if (this.active) this.exit();
    const v = this.viewer;
    this.model = model;
    this.specs = specs || { id: model.id, name: model.name };
    if (opts.autopilot != null) this._autopilot = !!opts.autopilot;
    const shot = !!v?.shot;
    this.shot = shot;
    let Q = null;
    try { Q = new URLSearchParams(location.search); } catch (e) { Q = new URLSearchParams(''); }

    // engine: reuse the garage engine if it is a real EngineSim
    const okEngine = engineSim && typeof engineSim.netTorque === 'function' && !engineSim.isFallback;
    this.engine = okEngine ? engineSim : new EngineSim(this.specs, { seed: this.seed });
    this._ownEngine = !okEngine;

    // world + track
    this.world = new World({ seed: this.seed, quality: opts.quality || 'high' });
    this.world.build(v?.renderer);
    this.track = resolveTrack(this.world);
    const scene = v.scene;
    this._saved = {
      background: scene.background, fog: scene.fog, environment: scene.environment,
      envIntensity: scene.environmentIntensity, garageVisible: v.garage ? v.garage.visible : true,
      near: v.camera.near, far: v.camera.far, fov: v.camera.fov,
      camPos: v.camera.position.clone(), camQ: v.camera.quaternion.clone(),
      target: v.controls ? v.controls.target.clone() : null,
      ctrl: v.controls ? { minDistance: v.controls.minDistance, maxDistance: v.controls.maxDistance, maxPolarAngle: v.controls.maxPolarAngle, autoRotate: v.controls.autoRotate } : null,
      rootPos: model.root.position.clone(), rootQ: model.root.quaternion.clone(),
      exposure: v.renderer?.toneMappingExposure,
      contact: v.contact ? v.contact.visible : null,
    };
    if (v.garage) v.garage.visible = false;
    if (v.contact) v.contact.visible = false;
    scene.add(this.world.group);
    scene.background = this.world.fogColor?.clone?.() || scene.background;
    if (this.world.fog) scene.fog = this.world.fog;
    if (this.world.envMap) { scene.environment = this.world.envMap; scene.environmentIntensity = 0.9; }
    if (v.renderer) { v.renderer.shadowMap.enabled = true; v.renderer.toneMappingExposure = 0.95; }
    v.camera.near = 0.05; v.camera.far = 12000; v.camera.updateProjectionMatrix();
    if (v.controls) { v.controls.minDistance = 1.2; v.controls.maxDistance = 40; v.controls.maxPolarAngle = Math.PI * 0.495; v.controls.autoRotate = false; }

    // physics
    this.phys = new BikePhysics({ geometry: model.geometry, specs: this.specs, engine: this.engine, ground: this.world });
    this.phys.autoClutch = true;
    if (typeof this.phys.takeEvents !== 'function' && typeof this.phys.on === 'function') {
      for (const name of ['shift', 'neutral', 'land', 'airborne', 'crash', 'wheelie', 'stoppie', 'skid', 'scrape']) {
        this.phys.on(name, (a) => this._physQ.push(normEvent(name, a)));
      }
    }

    // settings + game
    this.storage = defaultStorage();
    this.settings = loadSettings(this.storage);
    this.game = new Game({ track: this.track, bikeId: model.id, specs: this.specs, storage: this.storage, onRespawn: (pose, reason) => this._placeBike(pose, reason) });
    this.game.settings = this.settings;

    // rider, effects, camera
    this.rider = new Rider(model, this.specs);
    this.riderVisible = true;
    this.effects = new Effects({ world: this.world, model, seed: this.seed + 1 });
    scene.add(this.effects.group);
    this.cam = new RideCamera({ camera: v.camera, controls: v.controls, viewer: v.setCameraLocked ? v : null });
    this.cam.setMode(Q.get('cam') || this.settings.camera || 'chase');
    this.rider.setFirstPerson?.(this.cam.mode === 'helmet');

    // ghost + lap recorder
    this.ghost = new GhostBike(model.geometry);
    scene.add(this.ghost.group);
    this.ghostData = loadGhost(this.storage, model.id);
    this.recorder = new LapRecorder(15);

    // UI: the menu must register its key handler before the ride input (it swallows menu keys)
    const hasDom = typeof document !== 'undefined';
    if (hasDom) {
      this.uiSfx = new UiSfx();
      this.uiSfx.enabled = !shot;
      this.uiSfx.volume = this.settings.volume;
      this.menu = new RideMenu(this.hudRoot || document.body, {
        bikeName: this.specs.name || model.name || model.id,
        settings: this.settings,
        cameraModes: CAM_MODES, cameraLabels: CAM_LABELS,
        sfx: this.uiSfx,
        bestFor: (mode) => this._bestText(mode),
        onStart: (mode) => this.startMode(mode),
        onResume: () => this.resume(),
        onRestart: () => this.startMode(this.game.mode),
        onGarage: () => { this.menu.hide(); try { window.__app?.setMode?.('garage'); } catch (e) { /* */ } },
        onSettings: (s, key) => this._applySettings(key),
      });
      this._onEsc = (e) => {
        if (e.code !== 'Escape' || !this.active || this.menu.open) return;
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault(); e.stopImmediatePropagation();
        this.pause();
      };
      window.addEventListener('keydown', this._onEsc, { capture: true });
      // Y: exhaust A/B while riding (SoundHub slots, set up in the garage engine panel)
      this._onSoundKey = (e) => {
        if (e.code !== 'KeyY' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !this.active || this.menu?.open) return;
        const snd = this.sound;
        if (!snd?.toggleAB) return;
        const id = snd.toggleAB(), ab = snd.abState?.(), o = snd.describeExhaust?.(id);
        this.hud?.toast(`Exhaust ${ab?.active || ''}: ${exhaustLabel(o, id)}${snd.engine === 'legacy' ? ' (classic sound ignores it)' : ''}`, 2.2);
      };
      window.addEventListener('keydown', this._onSoundKey);
    }
    this.input = new RideInput();
    this.input.attach();
    // ui=0 (clean screenshots): hide the ride HUD + menus as well as the app chrome
    this._hudDisplay = null;
    if (hasDom && Q.get('ui') === '0' && this.hudRoot) { this._hudDisplay = this.hudRoot.style.display; this.hudRoot.style.display = 'none'; }
    if (hasDom) {
      this.hud = new RideHud(this.hudRoot || document.body, { specs: this.specs, model, world: this.world, engine: this.engine, track: this.track, units: this.settings.units });
      if (shot || !this.settings.showControls) this.hud.toggleHelp(false);
    }
    try { this.sound?.setBike?.(model.id, this.specs); } catch (e) { /* optional */ }
    // the app's own volume slider is the source of truth for loudness
    const volEl = hasDom ? document.querySelector('#vol') : null;
    if (volEl && Number.isFinite(+volEl.value)) { this.settings.volume = +volEl.value; if (this.uiSfx) this.uiSfx.volume = this.settings.volume; }
    this._makePilot();
    if (this._autopilot) this.setAutopilot(true);
    this._applySettings(null);
    this.time = 0; this.trip = 0;
    this.active = true;

    // which mode to start in
    const urlMode = GAME_MODES[Q.get('game')] ? Q.get('game') : null;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const resume = lastSession && !lastSession.toGarage && now - lastSession.at < 120000 ? lastSession.mode : null;
    const mode = urlMode || opts.mode || resume || 'free';
    this.game.start(mode);
    this._lastMode = mode;
    this._syncPilot();
    if (!shot && !this.engine.running && !this.engine.starting) { try { this.engine.start(); } catch (e) { /* */ } }
    const showMenu = this.menu && (Q.get('menu') === '1' || (!shot && !this._autopilot && !urlMode && !resume && !opts.mode));
    if (showMenu) this.menu.showMain({ last: lastSession?.mode || this._prefMode() });
    else if (resume && this.hud) this.hud.toast(`${GAME_MODES[mode].name} · ${this.specs.name || model.id}`, 2.2);

    // first frame
    this._apply(0);
    this.cam.snap();
    this.cam.update(0, this._camCtx());
    if (v.renderer) this.world.update(0, this.model.root.position);
    await this._warmUp();
    if (typeof window !== 'undefined') window.__ride = this; // debugging handle
    return this;
  }

  /**
   * Compile every shader the ride scene needs (world, instanced trees / grass / rocks, terrain,
   * bike, rider, effects, ghost) and draw one frame offscreen BEFORE the ride is shown, so the
   * first visible frame doesn't hitch for 200–350 ms while the driver links programs and
   * uploads buffers. The warm-up frame also compiles the shadow-depth programs and the post chain.
   */
  async _warmUp() {
    const v = this.viewer, r = v?.renderer;
    if (!r || typeof r.compile !== 'function') return;
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const t0 = now();
    const scene = v.scene, cam = v.camera;
    // compile() walks hidden objects too (the ghost bike appears mid-session)
    try {
      // compileAsync only pays off with KHR_parallel_shader_compile (and warns without it)
      const parallel = typeof r.compileAsync === 'function' && !!r.extensions?.has?.('KHR_parallel_shader_compile');
      if (parallel) await r.compileAsync(scene, cam);
      else r.compile(scene, cam);
    } catch (e) { /* optional: the first frame compiles whatever is left */ }
    const t1 = now();
    // one real frame (shadow pass, post-processing, texture + buffer uploads) — the canvas shows
    // whatever the page shows anyway; the ride only becomes active after enter() resolves
    try {
      if (r.shadowMap) r.shadowMap.needsUpdate = true;
      if (typeof v.render === 'function') v.render(); else r.render(scene, cam);
    } catch (e) { /* */ }
    this.precompileMs = Math.round(now() - t0);
    this.compileMs = Math.round(t1 - t0);
  }

  _prefMode() { try { return this.storage.getItem('thg.ride.lastMode') || 'free'; } catch (e) { return 'free'; } }

  _bestText(mode) {
    const b = loadBest(this.storage, mode, this.model.id);
    const medal = this.game.bestMedal(mode);
    if (!b) return { text: '—', medal };
    if (mode === 'stunt') return { text: `${Math.round(b.score || 0).toLocaleString('en-US')} pts`, medal };
    return { text: fmtTime(b.time), medal };
  }

  // ───────────────────────────── game flow ─────────────────────────────
  /** Start (or restart) a game mode. */
  startMode(mode) {
    if (!this.active) return;
    this.menu?.hide();
    this.timeScale = 1;
    this.game.start(mode);
    this._lastMode = mode;
    this._syncPilot();
    try { this.storage.setItem('thg.ride.lastMode', mode); } catch (e) { /* */ }
    this.recorder.stop();
    this.ghost.hide();
    if (this.engine && !this.engine.running && !this.engine.starting && !this.shot) { try { this.engine.start(); } catch (e) { /* */ } }
    if (mode !== 'free' && this.hud) this.hud.toast(GAME_MODES[mode].name, 1.4);
  }

  pause() {
    if (!this.menu || !this.active) return;
    this.uiSfx?.play('back');
    this.menu.showMain({ pause: true, current: this.game.mode });
  }

  resume() { this.menu?.hide(); }

  get paused() { return !!this.menu?.open && (this.menu.kind === 'pause' || this.menu.kind === 'settings'); }

  _applySettings(key) {
    const s = this.settings, p = this.phys;
    const cfg = { assist: s.assist, autoClutch: !!s.autoClutch, autoBalance: s.assist !== 'sim' };
    try {
      if (typeof p.setConfig === 'function') p.setConfig(cfg);
      else {
        // setAssist() swaps the whole preset table (grip, lean, crash limits); it resets
        // autoClutch/autoBalance to the preset defaults, so apply ours afterwards
        if (typeof p.setAssist === 'function' && p.assist !== s.assist) p.setAssist(s.assist);
        if (p.config && typeof p.config === 'object') Object.assign(p.config, cfg);
      }
    } catch (e) { /* optional */ }
    p.autoClutch = this._autopilot ? true : !!s.autoClutch;
    if (p.assists) { p.assists.wheelie = s.assist !== 'sim'; p.assists.stoppie = s.assist !== 'sim'; }
    if (key === 'camera' && this.cam) { this.cam.setMode(s.camera); this.rider?.setFirstPerson?.(this.cam.mode === 'helmet'); }
    if (key === 'units') this.hud?.setUnits(s.units);
    if (key === 'volume') {
      if (this.uiSfx) this.uiSfx.volume = s.volume;
      const volEl = typeof document !== 'undefined' ? document.querySelector('#vol') : null;
      try {
        if (volEl) { volEl.value = String(s.volume); volEl.dispatchEvent(new Event('input', { bubbles: true })); }
        else this.sound?.setVolume?.(s.volume);
      } catch (e) { /* optional */ }
    }
    if (key === 'showControls' && this.hud) { this.hud._helpPinned = !!s.showControls; this.hud._helpT = 0; this.hud.toggleHelp(!!s.showControls); }
    if (key === 'ghost' && !s.ghost) this.ghost?.hide();
    if (key) saveSettings(s, this.storage);
  }

  /** Game → physics: put the bike at pose (start line, checkpoint, nearest track point). */
  _placeBike(pose, reason) {
    const p = this.phys;
    if (!p) return;
    physReset(p, pose.position, pose.heading, pose.speed || 0);
    const e = this.engine;
    p.setGear(0);
    this._autoFirst = reason !== 'start' || this.game?.mode === 'free' || this.game?.mode === 'stunt';
    try { p.takeEvents?.(); } catch (err) { /* */ }
    this._physQ.length = 0;
    this.effects?.skids?.break?.(0); this.effects?.skids?.break?.(1);
    this._shake = 0;
    this.timeScale = 1;
    this._airT = 0;
    if (this.cam) { this.cam.snap(); }
    if (reason !== 'start') {
      if (e && !e.running && !e.starting && (this.settings?.assist !== 'sim' || this._autopilot)) { try { e.start(); } catch (err) { /* */ } }
      this._cue('respawn');
      this.ap?.reset?.();
    }
  }

  /** Reset onto the track (R): last checkpoint in timed modes, nearest track point otherwise. */
  reset() { this.game?.requestRespawn(this.phys.pos, this.phys.yaw); }

  exit() {
    if (!this.active) return;
    this.active = false;
    const v = this.viewer, s = this._saved, scene = v.scene;
    // remember the mode for an immediate re-entry (bike switch); G/garage clears it
    const sess = { mode: this.game?.mode || 'free', at: typeof performance !== 'undefined' ? performance.now() : Date.now(), toGarage: false };
    lastSession = sess;
    setTimeout(() => { try { if (window.__app?.state?.mode !== 'ride') sess.toGarage = true; } catch (e) { /* */ } }, 0);
    if (this._onEsc) window.removeEventListener('keydown', this._onEsc, { capture: true });
    if (this._onSoundKey) window.removeEventListener('keydown', this._onSoundKey);
    this.input?.detach();
    this.cam?.dispose?.(); // un-park the viewer's studio pan box (free orbit)
    this.menu?.dispose();
    this.hud?.dispose();
    if (this._hudDisplay != null && this.hudRoot) { this.hudRoot.style.display = this._hudDisplay; this._hudDisplay = null; }
    this.rider?.dispose();
    this.effects?.dispose();
    this.ghost?.dispose();
    scene.remove(this.world.group);
    this.world.dispose();
    scene.background = s.background; scene.fog = s.fog; scene.environment = s.environment;
    if (s.envIntensity != null) scene.environmentIntensity = s.envIntensity;
    if (v.garage) v.garage.visible = s.garageVisible;
    if (v.contact && s.contact != null) v.contact.visible = s.contact;
    if (v.renderer && s.exposure != null) v.renderer.toneMappingExposure = s.exposure;
    v.camera.near = s.near; v.camera.far = s.far; v.camera.fov = s.fov;
    v.camera.position.copy(s.camPos); v.camera.quaternion.copy(s.camQ);
    v.camera.updateProjectionMatrix();
    if (v.controls && s.ctrl) { Object.assign(v.controls, s.ctrl); if (s.target) v.controls.target.copy(s.target); }
    this.model.root.position.copy(s.rootPos);
    this.model.root.quaternion.copy(s.rootQ);
    this.model.root.updateMatrixWorld(true);
    this.model.pose({ steer: 0, frontTravel: 0, rearTravel: 0, frontBrake: 0, rearBrake: 0, clutch: 0, throttle: 0, gear: 0, kick: 0 });
    try { this.sound?.update?.({ rpm: this.engine.rpm, throttle: 0, load: 0, gear: 0, clutch: 1, speed: 0, running: this.engine.running, limiter: false }); } catch (e) { /* optional */ }
    try { this.sound?.setSpatial?.(null); } catch (e) { /* optional */ }
    this._spatialOn = false; this._crankDisp = null;
    if (this._ownEngine && this.engine.running) { try { this.sound?.playStop?.(); } catch (e) { /* */ } }
    try { this.uiSfx?.ctx?.close?.(); } catch (e) { /* */ }
    if (typeof window !== 'undefined' && window.__ride === this) window.__ride = null;
  }

  _exhaustName() {
    const snd = this.sound, id = snd?.exhaustId;
    if (!id) return '';
    if (id !== this._exId) { this._exId = id; this._exName = exhaustLabel(snd.describeExhaust?.(id), id) + (snd.engine === 'legacy' ? ' (classic)' : ''); }
    return this._exName;
  }

  _camCtx() { return { root: this.model.root, phys: this.phys, world: this.world, rider: this.riderVisible ? this.rider : null, model: this.model }; }

  _fx(name, strength) { try { this.sound?.sfx?.(name, strength); } catch (e) { /* optional */ } }

  /**
   * Game cue (countdown beep, checkpoint chime, lap, finish, crash…): the engine-sound
   * module plays it if it says it can (sound.hasSfx(name)), otherwise the small UI synth.
   */
  _cue(name) {
    try { if (this.sound?.hasSfx?.(name)) { this.sound.sfx(name, 1); return; } } catch (e) { /* optional */ }
    this.uiSfx?.play(name);
  }

  /** Handle discrete control events. */
  _onEvent(ev) {
    const p = this.phys, e = this.engine;
    switch (ev) {
      case 'gearUp': this._autoFirst = false; if (p.gear === 0) p.setGear(1); else p.shiftUp(); break;
      case 'gearDown': p.shiftDown(); break;
      case 'neutral': if (p.gear <= 2) p.setGear(0); break;
      case 'reset': this.reset(); break;
      case 'camera': this.cam.next(); this.rider.setFirstPerson?.(this.cam.mode === 'helmet'); this.hud?.toast(CAM_LABELS[this.cam.mode] || this.cam.mode); this.settings.camera = this.cam.mode; saveSettings(this.settings, this.storage); break;
      case 'autoClutch': p.autoClutch = !p.autoClutch; this.settings.autoClutch = p.autoClutch; this._applySettings('autoClutch'); this.hud?.toast(`Auto-clutch ${p.autoClutch ? 'ON' : 'OFF'}`); break;
      case 'headlight': this.effects.setHeadlight(!this.effects.headlightOn); this.hud?.toast(`Headlight ${this.effects.headlightOn ? 'on' : 'off'}`); break;
      case 'rider': this.riderVisible = !this.riderVisible; this.rider.group.visible = this.riderVisible; break;
      case 'help': if (this.hud) { this.hud._helpPinned = true; this.hud.toggleHelp(); } break;
      case 'autopilot': this.setAutopilot(!this._autopilot); this.hud?.toast(`Autopilot ${this._autopilot ? 'ON' : 'OFF'}`); break;
      case 'engine':
        if (e.running) { e.stop(); }
        else if (!e.starting && !p.crashed) { // never abort a start that is already cranking
          if (p.gear !== 0 && !p.autoClutch && this.input.state.clutch < 0.5) { this.hud?.toast('Select neutral (N) or pull the clutch (X) to start'); break; }
          e.start();
        }
        break;
      default: break;
    }
  }

  _handleEngineEvents() {
    for (const ev of this.engine.takeEvents?.() || []) {
      try {
        if (ev === 'crank' || ev === 'kick') { if (ev === 'crank' || !this._kicked) this.sound?.playStart?.(this.engine.startKind); this._kicked = ev === 'kick'; }
        else if (ev === 'started') { this._kicked = false; this._stalled = false; }
        else if (ev === 'stalled') { this.sound?.playStop?.(); this.hud?.toast('Stalled!'); this._stalled = true; this._stallT = 0; }
        else if (ev === 'stopped') { this.sound?.playStop?.(); }
      } catch (e) { /* optional sound */ }
    }
  }

  _takePhysEvents() {
    const p = this.phys;
    if (typeof p.takeEvents === 'function') return p.takeEvents().map((e) => (e && e.type ? e : normEvent(String(e), null)));
    return this._physQ.splice(0);
  }

  _handlePhysEvents() {
    for (const ev of this._takePhysEvents()) {
      if (ev.type === 'shift') this._fx('shift');
      else if (ev.type === 'neutral') this._fx('neutral');
      else if (ev.type === 'skid') this._fx('skid');
      else if (ev.type === 'land') {
        const impact = ev.impact ?? 0;
        this._fx('land', Math.min(1.5, impact / 5));
        const at = this.phys.rear?.contact ? this.phys.rear.contactPoint : this.phys.front?.contactPoint || this.phys.pos;
        this.effects.burst(at, Math.min(1.5, impact / 4), this.phys.surface);
        this._shake = Math.max(this._shake, Math.min(1, impact / 7));
      } else if (ev.type === 'crash') {
        // thud + scrape; the engine keeps running in arcade/sport (its 'stopped' event plays the run-down otherwise)
        this._fx('land', 1.4); this._fx('skid');
        this._cue('crash');
        this._shake = Math.max(this._shake, 0.8);
        this.effects.burst(this.phys.pos, 1.3, this.phys.surface);
      }
    }
  }

  /** Physics snapshot for the game (works with the legacy fields and the `state` contract). */
  _snap() {
    const p = this.phys, st = p.state && typeof p.state === 'object' ? p.state : {};
    const o = this._snapObj;
    o.pos = p.pos || st.pos; o.vel = p.vel || st.vel;
    o.yaw = p.yaw ?? st.yaw ?? 0; o.speed = p.speed ?? st.speed ?? 0;
    o.lean = p.lean ?? st.lean ?? 0; o.pitch = p.pitch ?? st.pitch ?? 0; o.groundPitch = p.groundPitch ?? 0;
    if (st.onGround) { o.onGround.front = !!st.onGround.front; o.onGround.rear = !!st.onGround.rear; }
    else { o.onGround.front = !!p.front?.contact; o.onGround.rear = !!p.rear?.contact; }
    o.airborne = st.airborne ?? (p.grounded != null ? !p.grounded : !(o.onGround.front || o.onGround.rear));
    o.wheelieAngle = p.wheelieAngle ?? st.wheelieAngle ?? 0;
    o.crashed = !!(p.crashed ?? st.crashed);
    o.crashReason = p.crashReason || '';
    o.drift = p.drift ?? st.slip?.rear ?? 0;
    o.throttle = p.input?.throttle ?? 0;
    o.braking = Math.max(p.input?.frontBrake ?? 0, p.input?.rearBrake ?? 0) > 0.3 || (p.input?.clutch ?? 0) > 0.5;
    o.frontBrake = p.input?.frontBrake ?? 0;
    o.gear = p.gear ?? st.gear ?? 0;
    o.engineRunning = !!this.engine.running;
    return o;
  }

  /** Physics/inputs only (no rendering-side work) — used by update() and simulate(). */
  _step(dt) {
    const p = this.phys, g = this.game;
    const ins = this.input.update(dt, { airborne: !p.grounded });
    for (const ev of this.input.takeEvents()) {
      if (g.holding && (ev === 'gearUp' || ev === 'gearDown' || ev === 'neutral' || ev === 'autopilot')) continue; // on the line: GO selects 1st
      this._onEvent(ev);
    }
    const results = this.menu?.open && this.menu.kind === 'results';
    if (g.holding) {
      // on the line: hold both brakes, neutral, let the rider rev
      const pi = p.input;
      pi.throttle = this._autopilot ? 0.25 : ins.throttle; pi.frontBrake = 1; pi.rearBrake = 1;
      pi.lean = 0; pi.pitch = 0; pi.clutch = 1; pi.curvature = this._autopilot ? 0 : null;
      if (p.gear !== 0) p.setGear(0);
      // autopilot / demo: fire it up on the line so it can launch on GO
      if (this._autopilot && !this.engine.running && !this.engine.starting && g.countdown < 2.6) { try { this.engine.start(); } catch (e) { /* */ } }
    } else if (results || g.phase === 'finished') {
      const pi = p.input;
      pi.throttle = 0; pi.frontBrake = 0.35; pi.rearBrake = 0.3; pi.lean = 0; pi.pitch = 0; pi.clutch = 0; pi.curvature = 0;
    } else if (this._autopilot) {
      this.ap.update(dt, () => this.reset());
    } else {
      const pi = p.input;
      pi.throttle = ins.throttle; pi.frontBrake = ins.frontBrake; pi.rearBrake = ins.rearBrake;
      pi.lean = ins.lean; pi.pitch = ins.pitch; pi.clutch = ins.clutch; pi.curvature = null;
    }
    // after a respawn (bike in neutral): twisting the throttle selects 1st, like GO does
    if (this._autoFirst && !g.holding && !this._autopilot) {
      if (p.gear !== 0 || p.speed > 2) this._autoFirst = false;
      else if (p.input.throttle > 0.15 && this.engine.running && p.autoClutch) { p.setGear(1); this._autoFirst = false; }
    }
    if (this.settings.gearbox === 'auto' && !g.holding && !this._autopilot) this._autoShift(dt);
    // arcade: a stall restarts itself after a moment
    if (this._stalled && !this.engine.running && !this.engine.starting && !p.crashed && this.settings.assist === 'arcade') {
      this._stallT = (this._stallT || 0) + dt;
      if (this._stallT > 0.9) { this._stalled = false; if (p.gear !== 0 && !p.autoClutch) p.setGear(0); this.engine.start(); }
    }
    // detect firing events across all physics sub-steps of this frame
    const c0 = this.engine.crankAngle;
    p.step(dt);
    this._fired = Math.floor(this.engine.crankAngle / (4 * Math.PI)) !== Math.floor(c0 / (4 * Math.PI)) && this.engine.running;
    this._handleEngineEvents();
    this._handlePhysEvents();
    g.update(dt, this._snap());
    this._handleGameEvents();
    // lap recording for the ghost
    if (g.mode === 'trial' && g.phase === 'running' && this.recorder.active) {
      this._rootPose();
      this.recorder.sample(g.time - g.lapStart, { position: _p, quaternion: _q });
    }
    this.time += dt;
    this.trip += (p.speed || 0) * dt;
  }

  /** Automatic gearbox (setting): up at the redline, down when the revs fall away. */
  _autoShift(dt) {
    const p = this.phys, e = this.engine;
    this._asT = Math.max(0, (this._asT || 0) - dt);
    if (this._asT > 0 || !e.running || p.crashed || !p.grounded || p.gear === 0 || (p._shiftT || 0) > 0) return;
    const red = e.redlineRpm || e.p?.redline || 7000;
    const gears = p.tr?.gears || 5;
    const thr = p.input.throttle;
    if (e.rpm > red - 250 && thr > 0.3 && p.gear < gears) { p.shiftUp(); this._asT = 0.6; }
    else if (p.gear > 1 && (e.rpm < red * (thr > 0.5 ? 0.5 : 0.36) || (p.input.frontBrake > 0.4 && e.rpm < red * 0.55))) { p.shiftDown(); this._asT = 0.45; }
  }

  _rootPose() {
    const r = this.model.root;
    r.updateMatrixWorld(true);
    r.matrixWorld.decompose(_p, _q, _s);
  }

  _handleGameEvents() {
    const g = this.game, hud = this.hud;
    for (const ev of g.takeEvents()) {
      switch (ev.type) {
        case 'countdown': hud?.countdown(ev.n); this._cue('count'); break;
        case 'go':
          hud?.countdown('GO'); this._cue('go');
          if (this.phys.gear === 0 && this.engine.running && this.phys.autoClutch) this.phys.setGear(1);
          break;
        case 'lapStart': this.recorder.start(); break;
        case 'checkpoint':
          this._cue('checkpoint');
          hud?.popup(`CHECKPOINT ${ev.index + 1}/${ev.total - 1}`, fmtTime(ev.split), 'info');
          break;
        case 'lap': {
          if (ev.newBest) {
            this._rootPose();
            const data = this.recorder.finish(ev.time, { position: _p, quaternion: _q });
            if (data.t.length > 4) { this.ghostData = data; saveGhost(this.storage, this.model.id, data); }
            hud?.flash('#ffd23d'); this._cue('best'); this._lapCueT = this.time;
            hud?.popup('NEW BEST LAP', fmtTime(ev.time) + (ev.delta != null ? `  ${fmtTime(ev.delta, { plus: true })}` : ''), 'good');
          } else {
            this.recorder.stop();
            this._cue('lap'); this._lapCueT = this.time;
            hud?.popup(`LAP ${ev.lap}  ${fmtTime(ev.time)}`, ev.delta != null ? fmtTime(ev.delta, { plus: true }) : '', ev.delta != null && ev.delta <= 0 ? 'good' : 'info');
          }
          break;
        }
        case 'finish': {
          this.recorder.stop();
          const r = ev.result;
          if (r.newBest) hud?.flash('#ffd23d');
          // let the lap / best-lap jingle of the same frame finish first
          if (this._lapCueT === this.time) setTimeout(() => { if (this.active) this._cue('finish'); }, 650);
          else this._cue('finish');
          if (this.menu && !this._autopilot) {
            this.menu.showResults(r, {
              onRetry: () => this.startMode(r.mode),
              onMenu: () => this.menu.showMain({ last: r.mode }),
              onFree: () => this.startMode('free'),
            });
          } else if (this._autopilot) {
            this.startMode(r.mode); // demo: loop
          }
          break;
        }
        case 'respawn': if (ev.reason !== 'start') hud?.popup(ev.reason === 'manual' ? 'RESPAWN' : ev.reason === 'crash' ? 'BACK ON TRACK' : 'RESCUED', '', 'info'); break;
        case 'trick': hud?.popup(ev.text, ev.sub, ''); this._cue('trick'); break;
        case 'popup': hud?.popup(ev.text, '', ev.kind || ''); if (ev.kind === 'combo') this._cue('combo'); break;
        case 'wrongWay': this._cue('wrong'); break;
        default: break;
      }
    }
  }

  _apply(dt) {
    const p = this.phys, m = this.model;
    p.applyToRoot(m.root);
    const ps = p.poseState(this._pose);
    // engine internals locked to the crank angle being heard (physical sound, real time only)
    if (this.timeScale === 1 && !this.paused && this.sound?.crankAngle) {
      const c = this.sound.crankAngle(this._crankDisp ?? ps.crankAngle, dt);
      if (c != null && Number.isFinite(c)) ps.crankAngle = c;
    }
    this._crankDisp = ps.crankAngle;
    m.pose(ps);
    this._rough = (this._rough || 0) * Math.exp(-dt * 2) + Math.min(1, Math.abs(p.front?.sv || 0) * 0.25 + Math.abs(p.rear?.sv || 0) * 0.2) * Math.min(1, dt * 6);
    const accel = this._lastV != null && dt > 0 ? (p.forwardSpeed - this._lastV) / dt : 0;
    this._lastV = p.forwardSpeed;
    this.rider.update(dt, {
      speed: p.speed, pitchInput: p.input.pitch, airborne: !p.grounded, crashed: p.crashed,
      accel, lean: p.lean, rough: this._rough, wheelie: p.wheelieAngle,
    });
    m.root.updateMatrixWorld(true);
  }

  /** Short slow-motion on big jumps (free ride / stunts). */
  _slowmo(realDt) {
    const p = this.phys, g = this.game;
    const allowed = this.settings.slowmo !== false && !this.shot && (g.mode === 'free' || g.mode === 'stunt') && !this._autopilot;
    const air = !p.grounded && !p.crashed;
    if (air) this._airT = (this._airT || 0) + realDt; else { this._airT = 0; this._slowT = 0; }
    let want = 1;
    if (allowed && air && this._airT > 0.3) {
      const h = p.pos.y - this.world.height(p.pos.x, p.pos.z);
      if (h > 2.2 || this._slowT > 0) { this._slowT = (this._slowT || 0) + realDt; if (this._slowT < 1.1) want = 0.5; }
    }
    this.timeScale += (want - this.timeScale) * Math.min(1, realDt * (want < this.timeScale ? 10 : 6));
    if (Math.abs(this.timeScale - 1) < 0.01) this.timeScale = 1;
    return this.timeScale;
  }

  /**
   * Per-frame update: physics + pose + camera + HUD + sound.
   * @param {number} dt seconds
   */
  update(dt) {
    if (!this.active) return;
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const p = this.phys, e = this.engine, v = this.viewer;
    const paused = this.paused;
    if (paused) {
      // frozen world; the engine keeps idling under the menu
      this.input.takeEvents();
      for (let i = 0; i < 8; i++) e.step(dt / 8, { throttle: 0, loadTorque: 0, clutch: 0 });
      this._handleEngineEvents();
    } else {
      const sdt = dt * this._slowmo(dt);
      this._step(sdt);
      this._apply(sdt);
    }
    // effects
    const g = this.model.geometry;
    if (!paused) {
      const ex = g.exhaustOutlet ? g.exhaustOutlet.clone().applyMatrix4(this.model.root.matrixWorld) : null;
      this.effects.update(dt * this.timeScale, { phys: p, root: this.model.root, fired: this._fired, throttle: p.input.throttle, rpm: e.rpm, exhaustWorld: ex });
    }
    const h = v.size?.h || v.renderer?.domElement?.clientHeight || 900;
    const scale = h / (2 * Math.tan(THREE.MathUtils.degToRad(v.camera.fov) / 2));
    for (const ps of [this.effects.clods, this.effects.dust, this.effects.splash, this.effects.smoke]) if (ps?.points?.material?.uniforms?.uScale) ps.points.material.uniforms.uScale.value = scale;
    this.world.update(dt, this.model.root.position);
    if (!paused) this.cam.update(dt, this._camCtx());
    // camera shake (landings / crashes) on top of the rig camera
    if (this._shake > 0.01 && this.cam.mode !== 'orbit' && !paused) {
      const k = this._shake * this._shake * (this.cam.mode === 'helmet' ? 0.05 : 0.11);
      const t = this.time * 47;
      v.camera.position.x += Math.sin(t * 1.3) * k;
      v.camera.position.y += Math.sin(t * 1.7 + 1) * k;
      v.camera.position.z += Math.sin(t * 1.1 + 2) * k;
      this._shake *= Math.exp(-dt * 5);
    }
    // ghost of the best lap
    const G = this.game;
    let ghostPos = null;
    if (G.mode === 'trial' && G.phase === 'running' && this.settings.ghost && this.ghostData) {
      if (this.ghost.show(this.ghostData, G.time - G.lapStart, this.model.root.position)) ghostPos = this.ghost.group.position;
    } else this.ghost.hide();
    // sound: throttleEff = what the cylinder gets (shift cut, traction control) — the physical model uses it,
    // the classic synth keeps the rider's twist; listener follows the camera; trackside/orbit get distance + doppler
    try {
      const snd = this.sound;
      snd?.update?.({
        rpm: e.rpm, throttle: e.running ? Math.max(paused ? 0 : p.input.throttle, 0) : 0, load: e.load, gear: paused ? 0 : p.gear,
        clutch: paused ? 1 : 1 - (p.engagement ?? 1), speed: paused ? 0 : p.speed, running: e.running, limiter: e.limiter,
        throttleEff: e.running && !paused ? (e.throttle ?? p.input.throttle) : 0,
        fired: this._fired, surface: p.surface, airborne: !p.grounded, skid: p._skidding, timeScale: this.timeScale,
      });
      if (snd?.setListener) {
        const mode = this.cam.mode;
        snd.setListener(CAM_LISTENER[mode] || 'rear');
        if (mode === 'trackside' || mode === 'orbit') {
          const ex = g.exhaustOutlet ? _ex.copy(g.exhaustOutlet).applyMatrix4(this.model.root.matrixWorld) : _ex.copy(this.model.root.position);
          snd.setSpatial?.({ distance: v.camera.position.distanceTo(ex), doppler: mode === 'trackside' });
          this._spatialOn = true;
        } else if (this._spatialOn) { snd.setSpatial?.(null); this._spatialOn = false; }
      }
    } catch (err) { /* optional */ }
    // hud
    if (this.hud) {
      v.camera.getWorldDirection(_d);
      const len = Math.hypot(_d.x, _d.z) || 1;
      this.hud.update(dt, {
        phys: p, speed: p.speed, rpm: e.rpm, gear: p.gear, trip: this.trip, time: this.time,
        surface: p.surface, throttle: p.input.throttle, frontBrake: p.input.frontBrake, rearBrake: p.input.rearBrake,
        clutch: Math.max(p.input.clutch, 1 - (p.engagement ?? 1)), autoClutch: p.autoClutch, limiter: e.limiter,
        headlight: this.effects.headlightOn, running: e.running, starting: e.starting, stalled: e.stalled,
        crashed: p.crashed, crashReason: p.crashReason, autopilot: this._autopilot, cam: this.cam.mode,
        lastAir: p.lastAirTime, lastJump: p.lastJumpDist, kick: e.startKind === 'kick',
        game: G.hud(p.pos), ghostPos, camFwd: { x: _d.x / len, z: _d.z / len },
        gears: p.tr?.gears || 5, autoShift: this.settings.gearbox === 'auto',
        exhaust: this._exhaustName(),
      });
    }
  }

  /**
   * Deterministically fast-forward `seconds` of riding with a fixed dt (autopilot on
   * unless disabled), then settle the camera. Used by shot mode (t=<seconds>).
   */
  simulate(seconds, { dt = 1 / 60, autopilot = true } = {}) {
    if (!this.active) return;
    if (autopilot && !this._autopilot) this.setAutopilot(true);
    const n = Math.round(seconds / dt);
    const hud = this.hud; this.hud = null;
    for (let i = 0; i < n; i++) {
      this._step(dt);
      if (i % 4 === 0 || i > n - 90) {
        this._apply(dt);
        this.effects.update(dt, { phys: this.phys, root: this.model.root, fired: false, throttle: this.phys.input.throttle, rpm: this.engine.rpm });
        this.cam.update(dt, this._camCtx());
      }
    }
    this.hud = hud;
    this.update(dt);
  }
}

export default RideMode;
