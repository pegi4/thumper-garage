// The forest ride as a page of its own (forest.html): the autopilot rides, W/S change the pace, A/D the line, 1/2 the
// weather, G the picture (?q=), ?ride=tomos_apn6 takes the moped. For looking and for the tools in tools/forest; the game inside the garage is game.js.
import { FramePacer } from '../core/frame-pace.js';
import { FOREST_BIKES } from './bikes.js';
import { Road } from './path.js';
import { Ride } from './ride.js';
import { SETTINGS } from './settings.js';
import { Stage } from './stage.js';

const params = new URLSearchParams(location.search), mode = Object.hasOwn(SETTINGS, params.get('q')) ? params.get('q') : 'best', q = { ...SETTINGS[mode] }, fixed = params.has('still'), num = (k) => (params.has(k) ? +params.get(k) : undefined);
const bikeId = FOREST_BIKES.includes(params.get('ride')) ? params.get('ride') : 'xr650r', road = new Road(), ride = new Ride(road, bikeId), stage = await Stage.load({ canvas: document.querySelector('canvas'), road, q, bikeId, ratio: () => (fixed ? 1 : devicePixelRatio), view: { x: num('ex'), y: num('ey'), fov: num('fov'), pitch: num('pt') }, shutter: params.get('blur') === '0' ? 1e-5 : undefined });
stage.showBike = params.get('bike') !== '0';
const step = (dt) => stage.step(dt, ride.step(dt)), draw = () => stage.draw(), resize = () => stage.resize(), setMood = (m) => stage.setMood(m);
function jump(s) { ride.reset(s); stage.cut(); for (let i = 0; i < 12; i++) step(1 / 60); }

setMood(num('m') === 2 ? 2 : 1); resize(); jump(num('s') ?? 40); const trimmed = stage.bike.trim(stage.cam); draw(); draw();
addEventListener('resize', resize);
const down = {}; const key = (e, on) => { down[e.code] = on; const d = (a, b) => (down[a] || down[b] ? 1 : 0); ride.keys.fast = d('KeyW', 'ArrowUp') - d('KeyS', 'ArrowDown'); ride.keys.side = d('KeyD', 'ArrowRight') - d('KeyA', 'ArrowLeft'); if (/Key[WASD]|Arrow/.test(e.code)) e.preventDefault(); }; addEventListener('keydown', e => { key(e, true); if (e.code === 'Digit1') setMood(1); if (e.code === 'Digit2') setMood(2); if (e.code === 'KeyG' && !e.repeat) { params.set('q', { best: 'light', light: 'phone' }[mode] || 'best'); params.set('m', stage.mood); params.set('s', Math.round(ride.out.s)); location.search = params; } }); addEventListener('keyup', e => key(e, false));
const pacer = new FramePacer(); let last = null, n = 0, sum = 0, tick = performance.now();
function frame(ts) {
  requestAnimationFrame(frame); pacer.observe(ts); if (!pacer.due(ts, last, q.fps)) return; const dt = last == null ? 1 / 60 : Math.min(.05, (ts - last) / 1000); last = ts;
  // small, even steps keep suspension and view smooth whatever the frame rate
  step(dt); draw(); n++; sum += dt; if (ts - tick > 1000) { window.__fps = n / (ts - tick) * 1000; if (!params.has('fixedsize') && stage.shed.second(sum / n, pacer.expected(q.fps), ts)) resize(); n = sum = 0; tick = ts; }
}
window.__fa = { setMood, step, draw, jump, ride, road, stage, cam: stage.cam, renderer: stage.renderer, world: stage.world, bike: stage.bike, post: stage.post, view: stage.view, resize, trimmed, get time() { return stage.time; }, info: () => ({ calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles, W: stage.W, H: stage.H }) };
document.body.classList.add('on'); if (!fixed) requestAnimationFrame(frame); window.__ready = true;
