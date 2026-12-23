// ─────────────────────────────────────────────────────────────────────────────
// RideMode — the riding simulator + game (contract: ARCHITECTURE.md, PLAN §4.4).
//
//   const ride = new RideMode({ viewer, sound, hudRoot });
//   ride.autopilot = true;              // optional (shot mode / demo)
//   await ride.enter(model, specs, engineSim);
//   viewer.onFrame((dt) => ride.update(dt));
//   ride.simulate(seconds)              // deterministic fast-forward (fixed dt)
//   ride.exit();
//
// Wires: World (terrain + track) ↔ BikePhysics (+ EngineSim) → BikeModel root
// transform & pose() → Rider → Effects → RideCamera → RideUI (menus + HUD) → SoundHub.
// Game layer: Game (modes, checkpoints, timing, stunts) + Respawner (rolling respawn) +
// LapRecorder/GhostBike (best-lap ghost). Uses only the BikeModel contract, so any bike works.
//
// Frame order (PLAN §4.4): input.update → input events to RideUI.handleEvent first, then the
// controller events → phys.step (480 Hz accumulator) → respawner.update → game.update →
// _apply(alpha: interpolated pose) → camera (interpolated pose) → sound.update(SoundFrame:
// rpm/gear/clutch from the LATEST substep, never interpolated) → RideUI.update.
//
// URL extras (ride): game=free|trial|mx|stunt|climb (start that mode directly),
// menu=1 (show the mode menu, e.g. for screenshots), cam=chase|helmet|trackside|orbit,
// assist=easy|normal|sim (one session), ui=0 (no HUD).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { roadRpm, assistShift } from './autoshift.js';
import { EngineSim } from './engine-sim.js';
import { BikePhysics } from './physics.js';
import { World } from './world.js';
import { acquireRide, returnRideBuffers, startTextureJob } from './world-jobs.js';
import { batchRideShadows } from './ride-shadow.js';
import { hideEnclosedParts, rideCompileList, batchRideParts, updateRideBatches } from './ride-detail.js';
import * as CAMERA from './camera.js';
import { attachTouch } from './touch.js';
import { RideInput } from './input.js';
import { Rider } from './rider.js';
import { Effects } from './effects.js';
import { Autopilot } from './autopilot.js';
import { Game, GAME_MODES, resolveTrack, loadSettings, saveSettings, defaultStorage, fmtTime, TrackPilot, loadBest, isLapMode } from './game.js';
import { LapRecorder, GhostBike, loadGhost, saveGhost } from './replay.js';
import { RideUI } from './ride-ui.js';
import { Respawner } from './respawn.js';
import { RideHaptics } from './feel-haptics.js';
import { TrailAssist } from './trail-assist.js';
import { zoneAt } from '../audio/space.js';
import { MxCourse } from './mx-course.js';
import { t as say, tn, count, lang } from '../ui/i18n.js';

const { RideCamera } = CAMERA;
const CAM_LABELS = CAMERA.CAM_LABELS || {};
const CAM_MODES = CAMERA.CAM_MODES || ['chase', 'helmet', 'trackside', 'orbit'];
// where the physical engine sound is heard from, per ride camera (SoundHub / PhysicalEngineSound listener presets)
const CAM_LISTENER = { chase: 'rear', helmet: 'rider', trackside: 'side', orbit: 'side' };
// D-pad ← → cycles a listener override (null = follow the camera)
const LISTENERS = [null, 'rear', 'rider', 'side'];
const LISTENER_LABELS = { rear: 'behind the bike', rider: 'rider (helmet)', side: 'trackside' };
const ASSIST_ALIAS = { easy: 'arcade', normal: 'sport', arcade: 'arcade', sport: 'sport', sim: 'sim' };
// assisted manual gearbox: lugging threshold (rpm) per bike (the DR pulls cleanly from lower down)
const LUG_RPM = { dr650se: 1500 };

// survives RideMode instances: switching bikes while riding keeps your mode
let lastSession = null;

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _ex = new THREE.Vector3();

/** Short exhaust name for the HUD / toasts (catalogue names carry part numbers and caveats). */
function exhaustLabel(o, id = '') {
  if (!o) return id || '—';
  if (o.kind === 'stock') return say('Stock');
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
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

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
    this._shake = 0;
    this.timeScale = 1;
    this._snapObj = { onGround: { front: true, rear: true } };
    this._dtRing = new Float32Array(15); this._dtN = 0; this._dtEma = 1 / 60;
    this._riderAcc = 0;
    this._listenerIdx = 0;
    this.firstThrottleS = null;
    this.shiftLog = [];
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
    this.ap.usePark = (m === 'mx' || (m === 'stunt' && this.game.usePark)) && !!this.track.park;
    this.ap._pi = -1;
  }

  /** Per-mode course: the ghost of this mode's best lap, the motocross markers (built on first use) and trail guide. */
  _syncCourse() {
    const mode = this.game.mode;
    if (this._ghostMode !== mode && isLapMode(mode)) { this._ghostMode = mode; this.ghostData = loadGhost(this.storage, this.model.id, mode); }
    const mx = mode === 'mx' ? this.game.valley?.mx?.src : null;
    if (mx && !this._mxCourse) {
      this._mxCourse = new MxCourse(mx, (x, z) => this.world.height(x, z), { low: this.world.quality === 'low' });
      this.world.group.add(this._mxCourse.group);
    }
    if (this._mxCourse) this._mxCourse.show(!!mx);
    if (mx && this.trailAssist && !this._mxAssist) { this._mxAssist = new TrailAssist({ trail: mx.path, hw: mx.hw }); }
    this._mxAssist?.reset?.();
    if (this.respawner) this.respawner.course = mx;
  }

  /** The trail guide of the course being ridden (Easy steering help, way back). */
  get guide() { return this.game?.mode === 'mx' && this._mxAssist ? this._mxAssist : this.trailAssist; }

  // menus / HUD live in RideUI; these keep the old handles working (tools, app)
  get menu() { return this.ui?.menu || null; }
  get hud() { return this._hudOff ? null : this.ui?.hud || null; }
  set hud(v) { this._hudOff = v == null; }
  get uiSfx() { return this.ui?.sfx || null; }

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
    this._enterT = now();             // re-stamped when the ride becomes interactive (end of enter)
    this.firstThrottleS = null;
    let Q = null;
    try { Q = new URLSearchParams(location.search); } catch (e) { Q = new URLSearchParams(''); }

    // engine: reuse the garage engine if it is a real EngineSim
    const okEngine = engineSim && typeof engineSim.netTorque === 'function' && !engineSim.isFallback;
    this.engine = okEngine ? engineSim : new EngineSim(this.specs, { seed: this.seed });
    this._ownEngine = !okEngine;

    // Supply PMREM here so the ground worker can use World without the renderer.
    this.world = new World({
      PmremGenerator: THREE.PMREMGenerator,
      seed: this.seed, quality: opts.quality || (v.quality === 'low' ? 'low' : 'high'),
    });
    // Fetch and decode the outfit while the garage still owns the scene.
    // Yielding after scene.add would let the viewer draw a half-built ride.
    const outfit = Rider.load(this.specs, this.world.quality).catch(() => {});
    if (!shot && v.renderer) {
      // The scene and bike belong to the garage until all stages complete.
      // Keep input and the loading indicator alive between the heavy steps.
      this._building = true;
      // Camera locking normally requests continuous rendering. The garage
      // can still invalidate on demand while the workers finish.
      const continuous = v.continuous;
      v.continuous = false;
      this._jobs = acquireRide(this.seed, this.world.quality);
      const { textures, ground } = this._jobs;
      this.prepared = !!(textures?.data && ground?.data);
      try {
        for (const stage of this.world.buildStages(v.renderer, textures, ground)) {
          if (stage) await stage;
          else if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
          else await new Promise(resolve => setTimeout(resolve, 0));
          if (!this._building) return this;
        }
        await outfit;
        if (!this._building) return this;
        // full-size photo textures may still be arriving: the job ends in exit()
        this._rideBuffers = this._jobs;
        this._jobs = null;
      } catch (error) {
        this.world.dispose();
        throw error;
      } finally {
        this._jobs?.cancel();
        this._jobs = null;
        if (this._building) v.continuous = continuous;
        this._building = false;
      }
    } else if (v.renderer) {
      // Screenshots: the photo textures decode in their worker, everything else builds here.
      const textures = startTextureJob(this.seed, this.world.quality);
      if (textures) await textures.settled;
      for (const _stage of this.world.buildStages(v.renderer, textures)) { /* drain */ }
    } else this.world.build(v.renderer);
    if (shot || !v.renderer) await outfit;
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

    // settings first: the physics is built with the chosen assist level
    this.storage = defaultStorage();
    this.settings = loadSettings(this.storage);
    const qa = ASSIST_ALIAS[Q.get('assist')];
    if (qa) this.settings.assist = qa;
    else if (ASSIST_ALIAS[this.settings.assist]) this.settings.assist = ASSIST_ALIAS[this.settings.assist];

    // physics
    this.phys = new BikePhysics({ geometry: model.geometry, specs: this.specs, engine: this.engine, ground: this.world, assist: this.settings.assist });
    this.phys.autoClutch = true;
    this._physQ = [];
    if (typeof this.phys.takeEvents !== 'function' && typeof this.phys.on === 'function') {
      for (const name of ['shift', 'neutral', 'land', 'airborne', 'crash', 'wheelie', 'stoppie', 'skid', 'contact']) {
        this.phys.on(name, (a) => this._physQ.push(normEvent(name, a)));
      }
    }

    // game + respawn
    this.game = new Game({ track: this.track, bikeId: model.id, specs: this.specs, storage: this.storage, onRespawn: (pose, reason) => this._placeBike(pose, reason) });
    this.game.settings = this.settings;
    // Easy trail assist (helps a rider who steers INTO the bend / back toward the trail; trail-assist.js)
    // + the off-trail clock and rejoin point for the HUD's way-back cue
    this.trailAssist = new TrailAssist(this.world.getTrack?.() || null);
    this.respawner = new Respawner({
      phys: this.phys, world: this.world, track: this.track, bounds: this.game.bounds,
      poseProvider: (pos, reason, yaw) => this.game.respawnPose(pos, reason, yaw),
    });

    // rider, effects, camera
    this.rider = new Rider(model, this.specs);
    this.rider.world = this.world;
    this.riderVisible = true;
    this.effects = new Effects({ world: this.world, model, seed: this.seed + 1 });
    scene.add(this.effects.group);
    this.cam = new RideCamera({ camera: v.camera, controls: v.controls, viewer: v.setCameraLocked ? v : null });
    this.cam.setMode(Q.get('cam') || this.settings.camera || 'chase');
    this.rider.setFirstPerson?.(this.cam.mode === 'helmet');

    // ghost + lap recorder
    this.ghost = new GhostBike(model.geometry);
    scene.add(this.ghost.group);
    this.ghostData = null; this._ghostMode = null; this._mxCourse = null; this._mxAssist = null; // set per mode: _syncCourse
    this.recorder = new LapRecorder(15);

    // UI (menus + HUD): built before the ride input — the menu's key handler must come first
    this.ui = new RideUI({
      root: this.hudRoot, ride: this, game: this.game, specs: this.specs, model, settings: this.settings, shot,
      camModes: CAM_MODES, camLabels: CAM_LABELS, hideHud: Q.get('ui') === '0',
    });
    this.input = new RideInput();
    this.input.attach();
    this.ui.input = this.input;
    if (!shot && this.hudRoot && Q.get('ui') !== '0' && window.matchMedia('(pointer: coarse)').matches) {
      this.touch = attachTouch(this.hudRoot, this.input, { auto2: this.auto2 });
    }
    this.haptics = new RideHaptics(this.input); // pad rumble: engine heartbeat, shifts, landings, hits (feel-haptics.js)
    if (this.settings.rumble != null) this.haptics.intensity = +this.settings.rumble;
    try { this.sound?.setBike?.(model.id, this.specs); } catch (e) { /* optional */ }
    // the app's own volume slider is the source of truth for loudness
    const volEl = typeof document !== 'undefined' ? document.querySelector('#vol') : null;
    if (volEl && Number.isFinite(+volEl.value)) { this.settings.volume = +volEl.value; if (this.uiSfx) this.uiSfx.volume = this.settings.volume; }
    if (this.sound?.speaker) this.settings.speaker = this.sound.speaker; // the sound hub remembers it (src/audio/speaker.js)
    this._makePilot();
    if (this._autopilot) this.setAutopilot(true);
    this._applySettings(null);
    this.time = 0; this.trip = 0;
    // Skip shadows from bolts, spokes and other small parts in the moving sun pass.
    // The full bike stays visible and selectable on return to the garage.
    this._smallCasters = [];
    this._hiddenInternals = [];
    // Fewer draws for the same picture, on phones and with the Cool and Balanced pictures (null: pinned by the URL).
    const lean = this.world.quality === 'low' || ['cool', 'balanced'].includes(v.graphicsChoice);
    if (lean) {
      if (Q.get('internals') !== '1') this._hiddenInternals = hideEnclosedParts(model);
      const scale = new THREE.Vector3();
      model.root.updateWorldMatrix(true, true);
      model.root.traverseVisible(o => {
        if (!o.isMesh || !o.castShadow || o.isInstancedMesh || o.isSkinnedMesh) return;
        const geo = o.geometry;
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        scale.setFromMatrixScale(o.matrixWorld);
        if (geo.boundingSphere.radius * Math.max(scale.x, scale.y, scale.z) < 0.125) {
          this._smallCasters.push(o);
          o.castShadow = false;
        }
      });
    }
    this._batches = lean ? batchRideParts(model) : [];
    this.active = true;

    // which mode to start in
    const urlMode = GAME_MODES[Q.get('game')] ? Q.get('game') : null;
    const t = now();
    const resume = lastSession && !lastSession.toGarage && t - lastSession.at < 120000 ? lastSession.mode : null;
    const mode = urlMode || opts.mode || resume || 'free';
    this.game.start(mode);
    this._lastMode = mode;
    this._syncPilot();
    this._syncCourse();
    if (!shot && !this.engine.running && !this.engine.starting) { try { this.engine.start(); } catch (e) { /* */ } }
    const showMenu = this.menu && (Q.get('menu') === '1' || (!shot && !this._autopilot && !urlMode && !resume && !opts.mode));
    if (showMenu) this.menu.showMain({ last: lastSession?.mode || this._prefMode() });
    else if (resume && this.hud) this.hud.toast(`${say(GAME_MODES[mode].name)} · ${this.specs.name || model.id}`, 2.2);

    this.touch?.update(!!this.menu?.open, !!(this.engine.running || this.engine.starting), this.phys.autoClutch, this.auto2);

    // first frame
    this._apply(0);
    this.cam.snap();
    this.cam.update(0, this._camCtx());
    if (v.renderer) this.world.update(0, this.model.root.position);
    if (lean) this._shadowBatch = batchRideShadows(v, model, this.world.sun);
    const continuous = v.continuous;
    v.continuous = false;
    try { await this._warmUp(); }
    finally { if (this.active) v.continuous = continuous; }
    this._enterT = now(); // firstThrottleS counts from here: the ride is on screen and takes input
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
    const t0 = now();
    const scene = v.scene, cam = v.camera;
    // compile() walks hidden objects too (the ghost bike appears mid-session)
    try {
      // compileAsync only pays off with KHR_parallel_shader_compile (and warns without it)
      const parallel = typeof r.compileAsync === 'function' && !!r.extensions?.has?.('KHR_parallel_shader_compile');
      const list = rideCompileList(scene, v.garage, v.contact);
      // Viewer.render changes tone mapping on its first non-studio draw.
      // Compile those variants now, without changing a cancelled ride's garage.
      const tone = r.toneMapping;
      let pending;
      try {
        r.toneMapping = v.rideToneMapping ?? tone;
        pending = parallel ? r.compileAsync(list, cam, scene) : r.compile(list, cam, scene);
      } finally { r.toneMapping = tone; }
      if (parallel) await pending;
    } catch (e) { /* optional: the first frame compiles whatever is left */ }
    if (!this.active) return;
    const t1 = now();
    // one real frame (shadow pass, post-processing, texture + buffer uploads) — the canvas shows
    // whatever the page shows anyway; the ride only becomes active after enter() resolves
    try {
      if (r.shadowMap) r.shadowMap.needsUpdate = true;
      if (typeof v.render === 'function') v.render(); else r.render(scene, cam);
    } catch (e) { /* */ }
    await this._shadowBatch?.detail?.warmUp();
    this.precompileMs = Math.round(now() - t0);
    this.compileMs = Math.round(t1 - t0);
  }

  _prefMode() { try { return this.storage.getItem('thg.ride.lastMode') || 'free'; } catch (e) { return 'free'; } }

  _bestText(mode) {
    const b = loadBest(this.storage, mode, this.model.id);
    const medal = this.game.bestMedal(mode);
    if (!b) return { text: '—', medal };
    if (mode === 'stunt') return { text: tn(Math.round(b.score || 0), 'pt', count(b.score)), medal };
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
    this._syncCourse();
    try { this.storage.setItem('thg.ride.lastMode', mode); } catch (e) { /* */ }
    this.recorder.stop();
    this.ghost.hide();
    if (this.engine && !this.engine.running && !this.engine.starting && !this.shot) { try { this.engine.start(); } catch (e) { /* */ } }
  }

  pause() { this.ui?.pause(); }
  resume() { this.ui?.resume(); }
  get paused() { return !!this.ui?.blocking; }

  /** Two-speed automatic with centrifugal clutches: no manual shift/clutch controls or overrides. */
  get auto2() { return this.specs?.transmission?.type === 'auto2' || !!this.phys?.tr?.auto2; }

  /** Gearbox in effect: 'auto' | 'assisted' (manual + steps in when stuck on the limiter / lugging) | 'manual'. */
  get gearbox() {
    if (this.auto2) return 'auto'; // effective only: the rider's stored gearbox setting is left untouched
    const g = this.settings?.gearbox;
    if (g === 'auto' || g === 'assisted') return g;
    // Easy: a manual gearbox is always assisted (the player shifts; the box only steps in when clearly stuck)
    return this.settings?.assist === 'arcade' ? 'assisted' : 'manual';
  }

  _applySettings(key) {
    const s = this.settings, p = this.phys;
    if (ASSIST_ALIAS[s.assist]) s.assist = ASSIST_ALIAS[s.assist];
    const cfg = { assist: s.assist, autoClutch: this.auto2 ? true : !!s.autoClutch, autoBalance: s.assist !== 'sim' };
    try {
      // setAssist() swaps the whole preset table (grip, lean, crash limits); it resets
      // autoClutch/autoBalance to the preset defaults, so apply ours afterwards
      if (typeof p.setAssist === 'function' && p.assist !== s.assist) p.setAssist(s.assist);
      if (p.config && typeof p.config === 'object') Object.assign(p.config, cfg);
    } catch (e) { /* optional */ }
    p.autoClutch = (this._autopilot || this.auto2) ? true : !!s.autoClutch;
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
    if (key === 'speaker') this.sound?.setSpeaker?.(s.speaker);
    if (key === 'showControls' && this.hud) { this.hud._helpPinned = !!s.showControls; this.hud._helpT = 0; this.hud.toggleHelp(!!s.showControls); }
    if (key === 'ghost' && !s.ghost) this.ghost?.hide();
    if (key) saveSettings(s, this.storage);
  }

  /**
   * Game → physics: put the bike at pose (start line, checkpoint, nearest track point).
   * Crash / stuck / manual respawns ROLL (PLAN §6 A-R1): on the trail the bike comes back at
   * 15–25 km/h in 2nd with the engine running (Respawner.rolling), else standing in neutral.
   */
  _placeBike(pose, reason) {
    const p = this.phys;
    if (!p) return;
    let speed = pose.speed || 0, gear = pose.gear ?? null;
    if (!speed && !this._autopilot && (reason === 'crash' || reason === 'stuck' || reason === 'flipped' || reason === 'manual') && this.respawner) {
      const r = this.respawner.rolling(pose, reason);
      speed = r.speed; gear = r.gear;
    }
    if (reason === 'start' || reason === 'scenario' || speed < 4) gear = 0;
    const pos = pose.position || pose;
    p.respawn({ position: pos, heading: pose.heading ?? 0 }, { speed, gear });
    if (this.auto2) gear = p.gear; // p.respawn chose the automatic gear from the rolling speed
    else if (!(gear > 0)) p.setGear(0);
    const e = this.engine;
    this._autoFirst = !this.auto2 && !(gear > 0) && (reason !== 'start' || this.game?.mode === 'free' || this.game?.mode === 'stunt');
    try { p.takeEvents?.(); } catch (err) { /* */ }
    this._physQ.length = 0;
    this.respawner?.reset();
    this.guide?.reset();
    if (this.trailAssist !== this.guide) this.trailAssist?.reset();
    this.effects?.skids?.break?.(0); this.effects?.skids?.break?.(1);
    this._shake = 0;
    this.timeScale = 1;
    this._airT = 0;
    this._as = {};
    this.lastRespawn = { reason, speed, gear, t: this.time, onTrail: this.respawner?.onTrail(pose) ?? null, running: !!this.engine?.running };
    if (this.cam) {
      this.cam.snap();
      // a real respawn eases in (0.4 s); placing the bike for a start / test cuts
      if (reason === 'crash' || reason === 'stuck' || reason === 'flipped' || reason === 'manual') this.cam.respawned?.(pos);
    }
    if (reason !== 'start') {
      if (e && !e.running && !e.starting && (this.settings?.assist !== 'sim' || this._autopilot)) { try { e.start(); } catch (err) { /* */ } }
      this._cue('respawn');
      this.ap?.reset?.();
    }
  }

  /** Reset onto the track (R): last checkpoint in timed modes, nearest track point otherwise. */
  reset() { this.game?.requestRespawn(this.phys.pos, this.phys.yaw); }

  exit() {
    if (this._building) {
      this._building = false;
      this._jobs?.cancel();
      this.world.dispose();
      return;
    }
    if (!this.active) return;
    this.active = false;
    this.engine.shiftCut = false; // the garage goes on with this engine
    const v = this.viewer, s = this._saved, scene = v.scene;
    // remember the mode for an immediate re-entry (bike switch); G/garage clears it
    const sess = { mode: this.game?.mode || 'free', at: now(), toGarage: false };
    lastSession = sess;
    setTimeout(() => { try { if (window.__app?.state?.mode !== 'ride') sess.toGarage = true; } catch (e) { /* */ } }, 0);
    this._shadowBatch?.dispose();
    this._shadowBatch = null;
    updateRideBatches(this._batches, true);
    for (const mesh of this._smallCasters) mesh.castShadow = true;
    this._smallCasters = [];
    for (const mesh of this._hiddenInternals) mesh.visible = true;
    this._hiddenInternals = [];
    this.haptics?.stop();
    this.touch?.dispose();
    this.touch = null;
    this.input?.detach();
    this.cam?.dispose?.(); // un-park the viewer's studio pan box (free orbit)
    this.ui?.dispose();
    this.rider?.dispose();
    this.effects?.dispose();
    this.ghost?.dispose();
    scene.remove(this.world.group);
    this.world.dispose();
    returnRideBuffers(this._rideBuffers);
    this._rideBuffers = null;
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
    if (typeof window !== 'undefined' && window.__ride === this) window.__ride = null;
  }

  _exhaustName() {
    const snd = this.sound, id = snd?.exhaustId;
    if (!id) return '';
    if (id !== this._exId || lang !== this._exLang) { this._exId = id; this._exLang = lang; this._exName = exhaustLabel(snd.describeExhaust?.(id), id) + (snd.engine === 'legacy' ? ` (${say('classic')})` : ''); }
    return this._exName;
  }

  _camCtx() {
    const c = (this._camCtxObj ||= { root: null, phys: null, world: null, rider: null, model: null, pose: { pos: null, yaw: 0 }, collider: null, lookBack: false });
    c.root = this.model.root; c.phys = this.phys; c.world = this.world; c.rider = this.riderVisible ? this.rider : null; c.model = this.model;
    c.pose.pos = this.phys.rpos || this.phys.pos; c.pose.yaw = this.phys.ryaw ?? this.phys.yaw;
    c.collider = this.phys.collider || null;
    c.lookBack = !!this.input?.state?.lookBack;
    return c;
  }

  _fx(name, strength) { try { this.sound?.sfx?.(name, strength); } catch (e) { /* optional */ } }

  /** Game cue (countdown beep, checkpoint chime, lap, finish, crash…) — RideUI picks the synth. */
  _cue(name) { this.ui?.cue(name); }

  /** Handle discrete control events ({type, device}; legacy strings accepted). */
  _onEvent(ev) {
    if (typeof ev === 'string') ev = { type: ev, device: 'kb' };
    const p = this.phys, e = this.engine;
    if (this.auto2 && (ev.type === 'gearUp' || ev.type === 'gearDown' || ev.type === 'neutral' || ev.type === 'autoClutch')) return;
    switch (ev.type) {
      case 'gearUp': this._autoFirst = false; this._as = { hold: 3 }; if (p.gear === 0) p.setGear(1); else p.shiftUp(); break;
      case 'gearDown': this._as = {}; this._autoFirst = false; if (p.gear === 1) this.hud?.toast(ev.device === 'touch' ? say('1st gear') : say('1st gear · N for neutral'), 0.9); else p.shiftDown(); break;
      case 'neutral': if (p.gear <= 2 && p.setGear(0) && p.speed > 3) this.hud?.toast(say('Neutral · throttle or E to engage'), 1.4); break;
      case 'reset': this.reset(); break;
      case 'respawn':
        // keyboard R at speed on the trail: a tap only arms it ("Hold R"), the 0.35 s hold respawns — a
        // fat-fingered R next to E (shift up) no longer throws away 40 km/h and the line (r3 N5).
        // Slow (< 22 km/h), stuck, crashed or off the trail: a tap respawns at once, as before.
        if (ev.device === 'kb' && !this._autopilot) {
          const moving = Math.abs(p.speed || 0) > 6 && !p.crashed && !!this.respawner?.onTrail?.(p.pos);
          if (!ev.hold) {
            if (moving) { this._rArmT = this.time; this.hud?.toast(say('Hold R to respawn'), 1.2); break; }
            this._rArmT = -1;
          } else {
            if (!(this._rArmT >= 0 && this.time - this._rArmT < 3)) break; // the tap already did it
            this._rArmT = -1;
          }
        }
        this.reset();
        break;
      case 'restart': this.startMode(this.game.mode); break;
      case 'camera': this.cam.next(); this.rider.setFirstPerson?.(this.cam.mode === 'helmet'); this.hud?.toast(say(CAM_LABELS[this.cam.mode] || this.cam.mode)); this.settings.camera = this.cam.mode; saveSettings(this.settings, this.storage); break;
      case 'autoClutch': p.autoClutch = !p.autoClutch; this.settings.autoClutch = p.autoClutch; this._applySettings('autoClutch'); this.hud?.toast(p.autoClutch ? say('Auto-clutch ON') : say('Auto-clutch OFF')); break;
      case 'lights': case 'headlight':
        this.effects.setHeadlight(!this.effects.headlightOn);
        this.hud?.toast(this.model.geometry.headlightMount === 'none'
          ? say('No headlight fitted') : this.effects.headlightOn ? say('Headlight on') : say('Headlight off'));
        break;
      case 'rider': this.riderVisible = !this.riderVisible; this.rider.group.visible = this.riderVisible; break;
      case 'help': if (this.hud) { this.hud._helpPinned = true; this.hud.toggleHelp(); } break;
      case 'autopilot': this.setAutopilot(!this._autopilot); this.hud?.toast(this._autopilot ? say('Autopilot ON') : say('Autopilot OFF')); break;
      case 'exhaustAB': this._toggleExhaust(); break;
      case 'listener': {
        const n = LISTENERS.length;
        this._listenerIdx = (this._listenerIdx + (ev.dir || 1) + n) % n;
        const L = LISTENERS[this._listenerIdx];
        this.hud?.toast(say('Listen: {where}', { where: say(L ? LISTENER_LABELS[L] : 'follow camera') }));
        break;
      }
      case 'engine':
        // pad hold-A: never stops a running engine on the move (thumb resting on A)
        if (ev.hold && e.running && Math.abs(p.speed || 0) > 0.85 && ev.device !== 'kb') break;
        // keyboard Enter: a tap on the move no longer kills the engine (r3 N6: Enter pressed to "confirm"
        // something mid-ride left it off) — hold it 0.7 s to stop it while rolling; standing, a tap works
        if (ev.device === 'kb' && ev.hold && !(e.running && Math.abs(p.speed || 0) > 0.85)) break; // the tap did it
        if (ev.device === 'kb' && !ev.hold && e.running && Math.abs(p.speed || 0) > 0.85) { this.hud?.toast(say('Hold Enter to switch the engine off'), 1.4); break; }
        if (e.running) { e.stop(); }
        else if (!e.starting && !p.crashed) { // never abort a start that is already cranking
          if (p.gear !== 0 && !p.autoClutch && this.input.state.clutch < 0.5) { this.hud?.toast(say('Select neutral (N) or pull the clutch (X) to start')); break; }
          e.start();
        }
        break;
      default: break;
    }
  }

  /** Y / D-pad ↑: exhaust A/B (SoundHub slots set up in the configurator) carries into the ride. */
  _toggleExhaust() {
    const snd = this.sound;
    if (!snd?.toggleAB) { this.hud?.toast(say('Exhaust A/B: set up two exhausts in the garage engine panel')); return; }
    const id = snd.toggleAB(), ab = snd.abState?.(), o = snd.describeExhaust?.(id);
    const note = snd.engine === 'legacy' ? ` (${say('classic sound ignores it')})` : '';
    this.hud?.toast(`${say('Exhaust')} ${ab?.active || ''}: ${exhaustLabel(o, id)}${note}`, 2.2);
  }

  _handleEngineEvents() {
    for (const ev of this.engine.takeEvents?.() || []) {
      try {
        if (ev === 'crank' || ev === 'kick') { if (ev === 'crank' || !this._kicked) this.sound?.playStart?.(this.engine.startKind); this._kicked = ev === 'kick'; }
        else if (ev === 'started') { this._kicked = false; this._stalled = false; }
        else if (ev === 'stalled') { this.sound?.playStop?.(); this._stalled = true; this._stallT = 0; this.stalls = (this.stalls || 0) + 1; }
        else if (ev === 'stopped') { this.sound?.playStop?.(); }
      } catch (e) { /* optional sound */ }
    }
  }

  _takePhysEvents() {
    const p = this.phys;
    if (typeof p.takeEvents === 'function') return p.takeEvents().map((e) => (e && e.type ? e : normEvent(String(e), null)));
    return this._physQ.splice(0);
  }

  /** Physics events → sound (same frame), effects, rumble, camera kick, RideUI. */
  _handlePhysEvents() {
    for (const ev of this._takePhysEvents()) {
      switch (ev.type) {
        case 'shift':
          this._fx('shift');
          if (ev.from != null && ev.gear > ev.from && ev.from > 0) this.cam?.kick?.(2);
          if (this.shiftLog.length < 400) this.shiftLog.push({ t: this.time, gear: ev.gear, from: ev.from, cutMs: ev.cutMs, physGear: this.phys.gear });
          break;
        case 'neutral': this._fx('neutral'); break;
        case 'skid': this._fx('skid', ev.strength ?? 1); break;
        case 'land': {
          const impact = ev.impact ?? 0;
          this._landing = Math.max(this._landing || 0, impact);
          this._fx('land', Math.min(1.5, impact / 5));
          const at = this.phys.rear?.contact ? this.phys.rear.contactPoint : this.phys.front?.contactPoint || this.phys.pos;
          this.effects.burst(at, Math.min(1.5, impact / 4), this.phys.surface);
          this._shake = Math.max(this._shake, Math.min(1, impact / 7));
          break;
        }
        case 'contact': {
          const vn = ev.vn || 0;
          if (vn > 1.2) { this._fx('land', Math.min(1.2, vn / 6)); this._shake = Math.max(this._shake, Math.min(0.6, vn / 10)); }
          else if ((ev.vt || 0) > 3) this._fx('skid', 0.5);
          break;
        }
        case 'crash':
          // thud + scrape; the engine keeps running in arcade/sport (its 'stopped' event plays the run-down otherwise)
          this._fx('land', 1.4); this._fx('skid');
          this._shake = Math.max(this._shake, 0.8);
          this.effects.burst(this.phys.pos, 0.5, this.phys.surface, 0.35);
          break;
        case 'tumble': // the fallen bike hits the ground again
          this._fx('land', Math.min(1, (ev.impact || 0) / 6));
          if (ev.impact > 2) this.effects.burst(this.phys.pos, Math.min(0.25, ev.impact / 16), this.phys.surface, 0.35);
          break;
        default: break;
      }
      this.haptics?.event(ev);
      this.ui?.onPhysEvent(ev);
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
    // reversing (S held at a standstill) is not "stuck"
    o.braking = Math.max(p.input?.frontBrake ?? 0, p.input?.rearBrake ?? 0) > 0.3 || (p.input?.clutch ?? 0) > 0.5 || !!p.reversing;
    o.frontBrake = p.input?.frontBrake ?? 0; o.rearBrake = p.input?.rearBrake ?? 0;
    o.whip = p.whip || 0;
    o.gear = p.gear ?? st.gear ?? 0;
    o.engineRunning = !!this.engine.running;
    o.reversing = !!p.reversing;
    o.contact = st.contact || null;
    return o;
  }

  /** Input events: RideUI first (menus, pause, help, HUD), then the controller. */
  _dispatchInput() {
    const g = this.game;
    for (const ev of this.input.takeEvents()) {
      if (this.ui?.handleEvent(ev)) continue;
      if (ev.type === 'ui') continue;
      if (g.holding && (ev.type === 'gearUp' || ev.type === 'gearDown' || ev.type === 'neutral' || ev.type === 'autopilot')) continue; // on the line: GO selects 1st
      this._onEvent(ev);
    }
  }

  /** Physics/inputs only (no rendering-side work) — used by update() and simulate(). */
  _step(dt) {
    const p = this.phys, g = this.game;
    const ins = this.input.update(dt, { airborne: !p.grounded, speed: p.speed || 0 });
    this._dispatchInput();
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
      pi.lean = ins.steer ?? ins.lean; pi.pitch = ins.pitch; pi.clutch = this.auto2 ? 0 : ins.clutch; pi.curvature = null;
    }
    if (this.firstThrottleS == null && !this._autopilot && !g.holding && !this.menu?.open && p.input.throttle > 0.15) this.firstThrottleS = +((now() - this._enterT) / 1000).toFixed(2);
    // after a respawn (bike in neutral): twisting the throttle selects 1st, like GO does
    if (this._autoFirst && !this.auto2 && !g.holding && !this._autopilot) {
      if (p.gear !== 0 || p.speed > 2) this._autoFirst = false;
      else if (p.input.throttle > 0.15 && this.engine.running && p.autoClutch) { p.setGear(1); this._autoFirst = false; }
    }
    // never trapped in neutral while rolling: in N (picked with N, or by a respawn) with the throttle
    // held 0.35 s, an auto-clutch box clicks into the gear that fits the road speed (1st when slow)
    this._nT = !this.auto2 && p.gear === 0 && !g.holding && !this._autopilot && this.engine.running && p.autoClutch && !p.crashed && !p.reversing && p.input.throttle > 0.4 ? (this._nT || 0) + dt : 0;
    if (this._nT > 0.35) {
      const red = this.engine.redlineRpm || this.engine.p?.redline || 7000;
      const gears = p.tr?.gears || 5;
      let gi = 1;
      while (gi < gears && (p.rpmInGear?.(gi) ?? 0) > red * 0.8) gi++;
      p.setGear(gi); this._nT = 0; this._autoFirst = false;
      if (gi > 1) this.hud?.toast(say('Gear {n}', { n: gi }), 0.8);
    }
    if (!g.holding && !this._autopilot && !this.auto2) {
      const box = this.gearbox;
      if (box === 'auto') this._autoShift(dt);
      else if (box === 'assisted') this._assistShift(dt);
    }
    // arcade: a stall restarts itself after a moment
    if (this._stalled && !this.engine.running && !this.engine.starting && !p.crashed && this.settings.assist === 'arcade') {
      this._stallT = (this._stallT || 0) + dt;
      if (this._stallT > 0.9) { this._stalled = false; if (p.gear !== 0 && !p.autoClutch) p.setGear(0); this.engine.start(); }
    }
    // trail guide for the arcade controller (Easy only; null in the air / reversing / far off / autopilot)
    // no loop-bound assist on the Hill Climb side path (it leaves the loop at ~85°)
    const climbSide = this.game?.mode === 'climb' && this.game.track?.climbInfo?.().side;
    if (this._autopilot || g.holding || !this.guide || climbSide) p.input.guide = null;
    else this.guide.update(dt, p, this.input?.device);
    this._mxCourse?.update(dt, g);
    // detect firing events across all physics sub-steps of this frame
    const f0 = this.engine.fires;
    p.step(dt);
    this._fired = this.engine.fires !== f0 && this.engine.running; // a combustion (not a limiter-cut cycle) this frame
    // respawn detection (active once the game hands it over: game.externalRespawn)
    const rs = this.respawner;
    if (rs) {
      rs.enabled = g.externalRespawn === true && !this._autopilot;
      const r = rs.update(dt, p.state, ins);
      if (r) g.respawn(r.pose, r.reason);
    }
    this._handleEngineEvents();
    this._handlePhysEvents();
    g.update(dt, this._snap());
    this._handleGameEvents();
    // lap recording for the ghost
    if (isLapMode(g.mode) && g.phase === 'running' && this.recorder.active) {
      this._rootPose();
      this.recorder.sample(g.time - g.lapStart, { position: _p, quaternion: _q });
    }
    this.time += dt;
    this.trip += (p.speed || 0) * dt;
  }

  /**
   * Trees between the lens and the rider dissolve (world.setViewCut): chase / trackside only — the
   * helmet view rides through the forest as it is. Target: the bike CoM raised to the rider's hips.
   */
  _viewCut() {
    const w = this.world;
    if (!w?.setViewCut) return;
    const m = this.cam?.mode;
    if (m !== 'chase' && m !== 'trackside') { w.setViewCut(null); return; }
    const c = this.phys.crashed ? this.model.root.position : this.phys.pos;
    if (!c) { w.setViewCut(null); return; }
    (this._vcT ||= new THREE.Vector3()).set(c.x, c.y + 0.45, c.z);
    w.setViewCut(this._vcT, m === 'trackside' ? { r0: 1.0, r1: 1.8, margin: 1.0 } : undefined);
  }

  /** Automatic gearbox (setting): up at the redline, down when the revs fall away. */
  _autoShift(dt) {
    if (this.auto2) return;
    const p = this.phys, e = this.engine;
    this._asT = Math.max(0, (this._asT || 0) - dt);
    if (p.gear !== this._asGear) { this._asRaised = p.gear > this._asGear; this._asGear = p.gear; this._asBest = this._asIdle = 0; }
    if (this._asT > 0 || !e.running || p.crashed || !p.grounded || p.gear === 0 || (p._shiftT || 0) > 0) return;
    const red = e.redlineRpm || e.p?.redline || 7000;
    const gears = p.tr?.gears || 5;
    const thr = p.input.throttle;
    // down-shifts look at the gearbox side too (a slipping auto clutch holds the engine up)
    // The Fazer runs out of power before redline in fifth. Shift at
    // peak power using ground speed so clutch slip and wheelspin don't count.
    const shiftRpm = p.tr?.autoShiftRpm;
    const roadBased = shiftRpm != null || p.specs?.id === 'fz6' || p.specs?.id === 'vit401g2';
    const rpm = roadBased ? roadRpm(p, p.forwardSpeed)
      : Math.min(e.rpm, typeof p.rpmInGear === 'function' ? p.rpmInGear(p.gear) : e.rpm);
    const up = roadBased ? p.locked && rpm >= (shiftRpm?.[p.gear - 1] ?? e.p.power_rpm) : e.rpm > red - 250;
    const low = rpm < red * (thr > 0.5 ? 0.5 : 0.36), braking = p.input.frontBrake > 0.4;
    // Uphill a slow hand shift (APN 6) lands below that point although the new gear still pulls. A gear reached by an
    // upshift stays in while its revs keep climbing: until half a second passes without a new high. Else 1-2-1-2 forever.
    if (rpm > this._asBest) { this._asBest = rpm; this._asIdle = 0; } else this._asIdle += dt;
    const pulling = this._asRaised && this._asIdle < 0.5;
    if (up && thr > 0.3 && p.gear < gears) { p.shiftUp(); this._asT = 0.6; }
    else if (p.gear > 1 && ((low && !pulling) || (braking && rpm < red * 0.55))) { p.shiftDown(); this._asT = 0.45; }
  }

  /**
   * Assisted manual (Easy default): the player shifts with E/Q (every 1→2→3 is theirs); the box only
   * steps in after 1.5 s banging the limiter with the throttle open, or 1.5 s lugging below
   * 1800 rpm (DR650SE 1500) in 2nd or higher — measured on the gearbox side (wheel speed × ratio),
   * so a slipping auto clutch can't hide it; crawling (< half that) drops straight to a gear that
   * pulls (1st from a near-stop) after 0.6 s.
   */
  _assistShift(dt) {
    if (this.auto2) return;
    const st = (this._as ||= {});
    if (assistShift(st, this.phys, this.engine, dt, LUG_RPM[this.model?.id]) === 'up') this.hud?.toast(this.input.device === 'touch' ? say('Shift up with +') : say('Shift up: E'), 1.2);
  }

  _rootPose() {
    const r = this.model.root;
    r.updateWorldMatrix(true, false);
    r.matrixWorld.decompose(_p, _q, _s);
  }

  /** Game events: recorder / ghost / gear on GO here, presentation in RideUI.onGameEvent. */
  _handleGameEvents() {
    const g = this.game;
    for (const ev of g.takeEvents()) {
      switch (ev.type) {
        case 'go':
          if (!this.auto2 && this.phys.gear === 0 && this.engine.running && this.phys.autoClutch) this.phys.setGear(1);
          break;
        case 'lapStart': this.recorder.start(); break;
        case 'lap':
          if (ev.newBest) {
            this._rootPose();
            const data = this.recorder.finish(ev.time, { position: _p, quaternion: _q });
            if (data.t.length > 4) { this.ghostData = data; saveGhost(this.storage, this.model.id, data, g.mode); }
          } else this.recorder.stop();
          break;
        case 'finish': this.recorder.stop(); break;
        default: break;
      }
      this.ui?.onGameEvent(ev);
    }
  }

  _apply(dt) {
    const p = this.phys, m = this.model;
    // interpolated pose between the last two 480 Hz substeps (no frame-to-substep jitter);
    // matrices: root + steering chain only — the renderer updates the whole tree once anyway
    p.applyToRoot(m.root, p.alpha, false);
    const ps = p.poseState(this._pose);
    if (m.instrumentAspect) {
      ps.running = this.engine.running;
      ps.trip = this.trip;
      ps.daytimeLight = this.effects?.headlightOn;
    }
    // engine internals locked to the crank angle being heard (physical sound, real time only)
    if (this.timeScale === 1 && !this.paused && this.sound?.crankAngle) {
      const c = this.sound.crankAngle(this._crankDisp ?? ps.crankAngle, dt);
      if (c != null && Number.isFinite(c)) ps.crankAngle = c;
    }
    this._crankDisp = ps.crankAngle;
    m.pose(ps);
    updateRideBatches(this._batches);
    m.root.updateWorldMatrix(true, false);
    m.rig?.steer?.updateWorldMatrix?.(true, false);
    this._rough = (this._rough || 0) * Math.exp(-dt * 2) + Math.min(1, Math.abs(p.front?.sv || 0) * 0.25 + Math.abs(p.rear?.sv || 0) * 0.2) * Math.min(1, dt * 6);
    const accel = this._lastV != null && dt > 0 ? (p.forwardSpeed - this._lastV) / dt : 0;
    this._lastV = p.forwardSpeed;
    // rider IK at 30 Hz when the camera is far (trackside / orbit) — nobody sees the difference
    this._riderAcc += dt;
    const far = (this.cam?.mode === 'trackside' || this.cam?.mode === 'orbit') && this.viewer?.camera && this.viewer.camera.position.distanceToSquared(m.root.position) > 30 * 30;
    if (!far || this._riderAcc >= 1 / 31 || p.crashed) {
      const rdt = this._riderAcc;
      this._riderAcc = 0;
      this.rider.update(rdt, {
        speed: p.speed, pitchInput: p.input.pitch, airborne: !p.grounded, crashed: p.crashed,
        accel, lean: p.lean, rough: this._rough, wheelie: p.wheelieAngle,
        lie: p._lie, legs: p.legs, roll: p.forwardSpeed,
      });
    }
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
   * Frame dt smoothing: EMA over ~8 frames of the raw dt, each raw dt clamped to ±25 % of the
   * median of the last 15 (a single long frame doesn't jerk the camera / bike; a real change of
   * refresh rate is followed within a few frames).
   */
  _smoothDt(dt) {
    const R = this._dtRing, n = R.length;
    R[this._dtN % n] = dt; this._dtN++;
    const k = Math.min(this._dtN, n);
    if (k < 4) { this._dtEma = dt; return dt; }
    const arr = Array.from(R.subarray(0, k)).sort((a, b) => a - b);
    const med = arr[k >> 1];
    const c = Math.min(med * 1.25, Math.max(med * 0.75, dt));
    this._dtEma += (c - this._dtEma) * (2 / 9);
    return this._dtEma;
  }

  /**
   * Per-frame update: physics + pose + camera + sound + HUD (PLAN §4.4 frame order).
   * @param {number} dt seconds
   */
  update(dt) {
    if (!this.active) return;
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    if (!this.shot && dt > 0) dt = this._smoothDt(dt);
    const p = this.phys, e = this.engine, v = this.viewer;
    this._landing = 0;
    this.touch?.update(!!this.menu?.open, !!(this.engine.running || this.engine.starting), this.phys.autoClutch, this.auto2);
    const paused = this.paused;
    if (paused) {
      // frozen world; the engine keeps idling under the menu; pad menu navigation still flows
      this.input.update(dt, { airborne: false, speed: 0 });
      for (const ev of this.input.takeEvents()) this.ui?.handleEvent(ev);
      e.shiftCut = false; // a pause inside a quickshift cut; the drivetrain sets it again if the shift goes on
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
    this._viewCut();
    // camera shake (landings / crashes / hits) on top of the rig camera
    if (this._shake > 0.01 && this.cam.mode !== 'orbit' && !paused) {
      const k = this._shake * this._shake * (this.cam.mode === 'helmet' ? 0.035 : 0.04); // (close chase rig: same angle on screen)
      const t = this.time * 47;
      v.camera.position.x += Math.sin(t * 1.3) * k;
      v.camera.position.y += Math.sin(t * 1.7 + 1) * k;
      v.camera.position.z += Math.sin(t * 1.1 + 2) * k;
      this._shake *= Math.exp(-dt * 5);
    }
    // ghost of the best lap
    const G = this.game;
    let ghostPos = null;
    if (isLapMode(G.mode) && G.phase === 'running' && this.settings.ghost && this.ghostData) {
      if (this.ghost.show(this.ghostData, G.time - G.lapStart, this.model.root.position)) ghostPos = this.ghost.group.position;
    } else this.ghost.hide();
    this._sound(paused);
    this._haptics(dt, paused);
    // hud
    if (this.ui && !this._hudOff) {
      v.camera.getWorldDirection(_d);
      const len = Math.hypot(_d.x, _d.z) || 1;
      this.ui.update(dt, {
        phys: p, speed: p.speed, rpm: e.rpm, gear: p.gear, trip: this.trip, time: this.time,
        surface: p.surface, throttle: p.input.throttle, frontBrake: p.input.frontBrake, rearBrake: p.input.rearBrake,
        clutch: Math.max(p.input.clutch, 1 - (p.engagement ?? 1)), autoClutch: p.autoClutch, limiter: e.limiterActive ?? e.limiter,
        headlight: this.effects.headlightOn, running: e.running, starting: e.starting, stalled: e.stalled,
        crashed: p.crashed, crashReason: p.crashReason, autopilot: this._autopilot, cam: this.cam.mode,
        lastAir: p.lastAirTime, lastJump: p.lastJumpDist, kick: e.startKind === 'kick',
        game: G.hud(p.pos), ghostPos, camFwd: { x: _d.x / len, z: _d.z / len }, wayBack: this._wayBack(p),
        gears: p.tr?.gears || 5, auto2: this.auto2, autoShift: this.gearbox === 'auto', gearbox: this.gearbox,
        exhaust: this._exhaustName(),
        device: this.input.device, assist: this.settings.assist, reversing: !!p.reversing, hints: null,
      });
    }
  }

  /**
   * "Way back" cue (all assist levels): after 2.5 s off the ridden width the HUD points at the trail
   * (arrow + distance in the checkpoint chip, dashed line on the minimap), gone the moment the bike is
   * back on the ridden width; hidden in the stunt park, the hill climb's side line, while crashed / on
   * autopilot, and in Free Ride after 60 s off (exploring the valley on purpose; timed modes keep it).
   */
  _wayBack(p) {
    const ta = this.guide, G = this.game;
    if (!ta || p.crashed || this._autopilot || ta.onT > 0 || !(ta.offT > 2.5)) return null;
    if (G?.mode === 'free' && ta.offT > 60) return null;
    if (G?.mode === 'stunt' || (G?.mode === 'climb' && G.track?.climbInfo?.().side)) return null;
    return ta.wayBack(p.pos);
  }

  /**
   * SoundFrame (PLAN §4.5): rpm / gear / clutch from the drivetrain at the LATEST substep (never
   * interpolated); throttleEff = what the cylinder gets (shift cut, traction control) — the physical
   * model uses it, the classic synth keeps the rider's twist; listener follows the camera (or the
   * D-pad override); trackside/orbit get distance + doppler.
   */
  _sound(paused) {
    const snd = this.sound;
    if (!snd?.update) return;
    const p = this.phys, e = this.engine, v = this.viewer, g = this.model.geometry;
    try {
      const f = (this._sf ||= {});
      f.rpm = e.rpm;
      // Sound expects clutch 1 = engaged (same convention as the garage rolling road). Pass the
      // drivetrain's actual engagement for every bike; paused is a neutral idle for all.
      f.gear = paused ? 0 : p.gear;
      f.clutch = paused ? 1 : (p.engagement ?? 1);
      f.throttle = e.running ? Math.max(paused ? 0 : p.input.throttle, 0) : 0;
      f.throttleEff = e.running && !paused ? (e.throttle ?? p.input.throttle) : 0;
      f.load = e.load; f.speed = paused ? 0 : p.speed; f.running = e.running; f.limiter = e.limiter; f.limiterDuty = e.limiterDuty;
      f.fired = this._fired; f.timeScale = this.timeScale;
      f.surface = p.surface; f.airborne = !p.grounded; f.skid = !!p._skidding;
      f.wheelspin = paused ? 0 : p.wheelspin ?? 0;
      f.lean = paused ? 0 : p.lean || 0;
      f.tyreSlip = paused ? 0 : Math.max(0, -(p.rear?.contact ? p.rear.kappa || 0 : 0), -(p.front?.contact ? p.front.kappa || 0 : 0)); // braking slip
      f.scrape = paused ? 0 : p.scrape ?? 0;
      f.landing = paused ? 0 : this._landing || 0;
      f.waterDepth = typeof this.world.waterDepth === 'function' ? this.world.waterDepth(p.pos.x, p.pos.z) || 0 : 0;
      if (snd.setSpace && (this._zoneT = (this._zoneT || 0) - 1) < 0) { this._zoneT = 15; snd.setSpace(zoneAt(this.world, p.pos.x, p.pos.z, this._zone ||= { zone: 'open', wet: 0 })); } // echo of the place, about 4 Hz
      snd.update(f);
      if (snd.setListener) {
        const mode = this.cam.mode;
        snd.setListener(LISTENERS[this._listenerIdx] || CAM_LISTENER[mode] || 'rear');
        if (mode === 'trackside' || mode === 'orbit') {
          const ex = g.exhaustOutlet ? _ex.copy(g.exhaustOutlet).applyMatrix4(this.model.root.matrixWorld) : _ex.copy(this.model.root.position);
          snd.setSpatial?.({ distance: v.camera.position.distanceTo(ex), doppler: mode === 'trackside' });
          this._spatialOn = true;
        } else if (this._spatialOn) { snd.setSpatial?.(null); this._spatialOn = false; }
      }
    } catch (err) { /* optional */ }
  }

  /** Pad rumble bed (engine heartbeat / buzz, limiter, rough ground, wheelspin) + the one-shots queued by events. */
  _haptics(dt, paused) {
    const h = this.haptics;
    if (!h) return;
    const p = this.phys, e = this.engine;
    try {
      const f = (this._hf ||= {});
      f.paused = paused || !!this.menu?.open; f.running = e.running; f.rpm = e.rpm; f.idleRpm = e.idleRpm; f.redline = e.redlineRpm;
      f.throttle = p.input.throttle; f.limiter = e.limiterActive ?? e.limiter; f.fired = this._fired; f.wheelspin = p.wheelspin ?? 0;
      f.rough = this._rough || 0; f.airborne = !p.grounded;
      h.update(dt, f);
    } catch (err) { /* optional */ }
  }

  /**
   * Deterministically fast-forward `seconds` of riding with a fixed dt (autopilot on
   * unless disabled), then settle the camera. Used by shot mode (t=<seconds>).
   */
  simulate(seconds, { dt = 1 / 60, autopilot = true } = {}) {
    if (!this.active) return;
    if (autopilot && !this._autopilot) this.setAutopilot(true);
    const n = Math.round(seconds / dt);
    this._hudOff = true;
    for (let i = 0; i < n; i++) {
      this._step(dt);
      if (i % 4 === 0 || i > n - 90) {
        this._apply(dt);
        this.effects.update(dt, { phys: this.phys, root: this.model.root, fired: false, throttle: this.phys.input.throttle, rpm: this.engine.rpm });
        this.cam.update(dt, this._camCtx());
      }
    }
    this._viewCut();
    this._hudOff = false;
    this.update(dt);
  }
}

export default RideMode;
