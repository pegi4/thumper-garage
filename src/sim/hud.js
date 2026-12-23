// Ride HUD: analog speedometer + tachometer drawn on canvas in the style of the
// bike's own instruments, a big gear indicator with a shift animation, lever /
// throttle bars, control lamps, mini-map (track spline, ghost, you, next gate),
// game bar (mode, timer, lap, sector split green/red vs best, stunt score and
// combo), checkpoint arrow + distance, stunt popups, 3-2-1-GO countdown, screen
// flash / respawn fade, wrong-way warning and a controls panel that fades.
// HUD levels (setLevel, settings.hud, H cycles): 'game' (default, GAME-DESIGN §9.4: one compact
// cluster bottom-right — rpm arc with the per-bike redline and a shift-light segment around a big
// gear digit, speed digits, surface chip — a small minimap, the game bar in timed modes and ONE
// contextual key hint at a time), 'sim' (the full bike-style dashboard: gauges, lever bars, lamps,
// info panel), 'min' (compact cluster + game bar only), 'off' (nothing but fades / countdown).
// Pure DOM, CSS injected once.
import * as INPUT from './input.js';
import * as CAMERA from './camera.js';
import * as PHYS from './physics.js';
import { fmtTime } from './game.js';
import { MessageQueue } from './ride-messages.js';
import { t as say, tc, count, lang } from '../ui/i18n.js';
/** decimal comma in Slovenian */
const dec = (s) => (lang === 'sl' ? s.replaceAll('.', ',') : s);

const CSS = `
.thg-hud{position:absolute;inset:0;pointer-events:none!important;font-family:"Inter","Segoe UI",system-ui,sans-serif;color:#eef2f6;user-select:none;-webkit-user-select:none;overflow:hidden}
.thg-hud *{box-sizing:border-box}
.thg-hud .panel{position:absolute;background:linear-gradient(180deg,rgba(14,17,22,.72),rgba(10,12,16,.62));border:1px solid rgba(255,255,255,.08);border-radius:12px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 8px 28px rgba(0,0,0,.35)}
.thg-hud .cluster{position:absolute;right:18px;bottom:16px;padding:8px 10px 6px;display:flex;align-items:flex-end;gap:4px}
.thg-hud .cluster canvas{display:block}
#ride-hud:has(.ride-touch) .thg-hud .cluster.sm610-cluster{transform:scale(.62)}
@media (orientation:portrait){#ride-hud:has(.ride-touch) .thg-hud .cluster.sm610-cluster{top:64px}}
.thg-hud .cluster.sx125-cluster{padding:7px;background:#1a1715;border:1px solid #625043;border-radius:12px;backdrop-filter:none;-webkit-backdrop-filter:none}
.thg-hud .sx125-cluster canvas{width:264px;height:auto;border-radius:5px}
.thg-hud.lv-sim.sx125-hud .gearbox{display:none}
#ride-hud:has(.ride-touch) .thg-hud .cluster.sx125-cluster{top:max(8px, env(safe-area-inset-top));right:max(12px, env(safe-area-inset-right));bottom:auto;transform:none;padding:5px}
#ride-hud:has(.ride-touch) .thg-hud .sx125-cluster canvas{width:192px}
@media (orientation:portrait){#ride-hud:has(.ride-touch) .thg-hud .cluster.sx125-cluster{top:calc(max(10px, env(safe-area-inset-top)) + 54px)}}
#ride-hud .thg-hud .cluster.vit-cluster,#ride-hud .thg-hud .cluster.fz6-cluster{padding:0;background:transparent;border:0;border-radius:50%;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none;align-items:center;justify-content:center;filter:drop-shadow(0 10px 22px rgba(0,0,0,.45))}
.thg-hud .vit-cluster canvas,.thg-hud .fz6-cluster canvas{display:block;width:248px;height:248px;border-radius:50%}
.thg-hud.lv-sim.vit-hud .gearbox,.thg-hud.lv-sim.fz6-hud .gearbox{display:none}
#ride-hud:has(.ride-touch) .thg-hud .cluster.vit-cluster,#ride-hud:has(.ride-touch) .thg-hud .cluster.fz6-cluster{top:max(8px, env(safe-area-inset-top));right:max(12px, env(safe-area-inset-right));bottom:auto;transform:none;padding:0}
#ride-hud:has(.ride-touch) .thg-hud .vit-cluster canvas,#ride-hud:has(.ride-touch) .thg-hud .fz6-cluster canvas{width:148px;height:148px}
@media (orientation:portrait){#ride-hud:has(.ride-touch) .thg-hud .cluster.vit-cluster,#ride-hud:has(.ride-touch) .thg-hud .cluster.fz6-cluster{top:calc(max(10px, env(safe-area-inset-top)) + 54px)}}
@media (max-width:650px) and (orientation:portrait){#ride-hud:has(.ride-touch) .thg-hud.lv-sim.vit-hud .topc,#ride-hud:has(.ride-touch) .thg-hud.lv-sim.fz6-hud .topc{top:calc(max(10px, env(safe-area-inset-top)) + 210px)}}
.thg-hud.tft-hud{--tft-width:min(320px,44vw)}
#ride-hud .thg-hud .cluster.tft-cluster{padding:0;background:transparent;border:0;border-radius:8px;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 6px 20px rgba(0,0,0,.4)}
.thg-hud .tft-cluster canvas{width:var(--tft-width);height:auto;aspect-ratio:var(--tft-aspect);border-radius:8px}
.thg-hud.lv-sim.tft-hud .gearbox{display:none}
#ride-hud:has(.ride-touch) .thg-hud.tft-hud{--tft-width:clamp(144px,42vw,208px)}
#ride-hud:has(.ride-touch) .thg-hud .cluster.tft-cluster{top:max(8px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));bottom:auto;transform:none}
@media (orientation:portrait){
  #ride-hud:has(.ride-touch) .thg-hud .cluster.tft-cluster{top:calc(max(10px,env(safe-area-inset-top)) + 54px)}
  #ride-hud:has(.ride-touch) .thg-hud.lv-sim.tft-hud .topc{top:calc(max(10px,env(safe-area-inset-top)) + 62px + var(--tft-width) / var(--tft-aspect))}
}
.thg-hud .gearbox{position:absolute;right:452px;bottom:22px;width:86px;height:112px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
.thg-hud .gearbox .gl{font-size:9.5px;letter-spacing:.18em;color:#8c97a2;font-weight:700}
.thg-hud .gearbox .gd{font:900 64px/1 ui-monospace,Menlo,monospace;color:#ffb21f;text-shadow:0 0 18px rgba(255,170,30,.35);transition:color .15s}
.thg-hud .gearbox .gd.n{color:#3dff7a;text-shadow:0 0 18px rgba(60,255,120,.35)}
.thg-hud .gearbox .ga{position:absolute;top:8px;right:9px;font-size:13px;opacity:0;color:#fff}
.thg-hud .gearbox.up .gd{animation:thgShiftUp .32s cubic-bezier(.2,1.5,.4,1)}
.thg-hud .gearbox.dn .gd{animation:thgShiftDn .32s cubic-bezier(.2,1.5,.4,1)}
.thg-hud .gearbox.up .ga,.thg-hud .gearbox.dn .ga{animation:thgArrow .5s ease-out}
.thg-hud .gearbox.up{box-shadow:0 0 0 1px rgba(255,178,31,.6),0 0 26px rgba(255,170,30,.35)}
.thg-hud .gearbox.dn{box-shadow:0 0 0 1px rgba(110,180,255,.6),0 0 26px rgba(80,160,255,.3)}
.thg-hud .gearbox .rpmbar{position:absolute;left:8px;right:8px;bottom:7px;height:4px;border-radius:2px;background:rgba(255,255,255,.08);overflow:hidden}
.thg-hud .gearbox .rpmbar i{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#2fd06a,#ffd23d 70%,#ff3b1f)}
.thg-hud .gearbox.shiftnow{animation:thgShiftNow .18s steps(2) infinite}
@keyframes thgShiftUp{0%{transform:translateY(60%) scale(.6);opacity:.2}100%{transform:none;opacity:1}}
@keyframes thgShiftDn{0%{transform:translateY(-60%) scale(.6);opacity:.2}100%{transform:none;opacity:1}}
@keyframes thgArrow{0%{opacity:1;transform:translateY(6px)}100%{opacity:0;transform:translateY(-10px)}}
@keyframes thgShiftNow{0%{background:rgba(255,60,30,.35)}100%{background:rgba(14,17,22,.7)}}
.thg-hud .info{position:absolute;left:16px;top:72px;padding:9px 13px;min-width:190px;font-size:11.5px;line-height:1.55}
.thg-hud .info .bike{font-weight:700;font-size:13.5px;letter-spacing:.02em;margin-bottom:2px}
.thg-hud .info .row{display:flex;justify-content:space-between;gap:16px;color:#b9c3cf}
.thg-hud .info .row b{color:#fff;font-weight:600;font-variant-numeric:tabular-nums}
.thg-hud .map{position:absolute;right:16px;top:72px;padding:6px}
.thg-hud .map canvas{display:block;border-radius:8px}
.thg-hud .bars{position:absolute;left:16px;bottom:16px;padding:10px 12px;display:flex;gap:10px;align-items:flex-end}
.thg-hud .bar{display:block;padding:0;width:14px;height:86px;border-radius:5px;background:rgba(255,255,255,.08);position:relative;overflow:hidden}
.thg-hud .bar i{position:absolute;left:0;right:0;bottom:0;height:0;border-radius:5px}
.thg-hud .barlab{font-size:8.5px;text-align:center;color:#9aa6b2;margin-top:4px;letter-spacing:.06em}
.thg-hud .lights{display:flex;flex-direction:column;gap:4px;margin-left:6px;font-size:9.5px;font-weight:700;letter-spacing:.08em}
.thg-hud .lamp{padding:2px 7px;border-radius:5px;background:rgba(255,255,255,.06);color:#56606b;text-align:center;transition:background .15s,color .15s}
.thg-hud .lamp.on.green{background:#1f8f4a;color:#eafff1;box-shadow:0 0 12px rgba(40,220,110,.5)}
.thg-hud .lamp.on.amber{background:#b87a10;color:#fff6e0;box-shadow:0 0 12px rgba(255,170,40,.5)}
.thg-hud .lamp.on.red{background:#b3261e;color:#fff;box-shadow:0 0 12px rgba(255,60,40,.6)}
.thg-hud .lamp.on.blue{background:#1f4fb3;color:#eef;box-shadow:0 0 12px rgba(60,120,255,.6)}
.thg-hud .topc{position:absolute;left:50%;top:72px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px}
.thg-hud .gbar{position:relative;padding:7px 18px 8px;text-align:center;min-width:230px}
.thg-hud .gbar.off{display:none}
.thg-hud .gbar .gm{font-size:10px;letter-spacing:.24em;color:#ff8a3d;font-weight:800}
.thg-hud .gbar .gt{font:800 34px/1.05 "Inter","Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.01em}
.thg-hud .gbar .gt.low{color:#ff6a4d}
.thg-hud .gbar .gs{font-size:12px;color:#aeb8c3;font-variant-numeric:tabular-nums;margin-top:1px}
.thg-hud .gbar .gs b{color:#fff;font-weight:600}
.thg-hud .delta{position:absolute;left:100%;top:50%;margin-left:10px;white-space:nowrap;padding:4px 11px;border-radius:8px;font:800 17px/1.4 ui-monospace,Menlo,monospace;opacity:0;transform:translateY(-50%) scale(.8);transition:opacity .2s,transform .2s;pointer-events:none;box-shadow:0 6px 18px rgba(0,0,0,.35)}
.thg-hud .delta.on{opacity:1;transform:translateY(-50%)}
.thg-hud .delta.good{background:rgba(31,170,80,.9);color:#eaffef}
.thg-hud .delta.bad{background:rgba(200,45,35,.9);color:#fff0ee}
.thg-hud .delta.neutral{background:rgba(255,255,255,.14);color:#fff}
.thg-hud .combo{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:3px;height:22px}
.thg-hud .combo .mx{font:900 18px/1 "Inter",system-ui,sans-serif;color:#ffd23d;text-shadow:0 0 12px rgba(255,210,60,.5)}
.thg-hud .combo .cbar{width:90px;height:5px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}
.thg-hud .combo .cbar i{display:block;height:100%;width:0;background:#ffd23d}
.thg-hud .cp{position:relative;display:flex;align-items:center;gap:8px;padding:5px 12px 5px 8px;font-size:12.5px;font-weight:700;transition:opacity .25s}
.thg-hud .cp.off{display:none}
.thg-hud .cp svg{width:30px;height:30px;transition:transform .08s linear}
.thg-hud .cp .cd{font-variant-numeric:tabular-nums;color:#fff}
.thg-hud .cp .cl{color:#9aa6b2;font-weight:600}
.thg-hud .cp.wb{border-color:rgba(127,227,255,.55)}
.thg-hud .cp.wb .cl{color:#7fe3ff}
.thg-hud .cp.wb svg path{fill:#7fe3ff}
.thg-hud .cp.wb svg circle{fill:rgba(127,227,255,.16);stroke:rgba(127,227,255,.75)}
.thg-hud .msgs{display:flex;flex-direction:column;align-items:center;gap:6px;max-width:min(620px,92vw);text-align:center;pointer-events:none}
/* the countdown takes the place of the (still) timer, high above the rider on every screen */
.thg-hud .topc.counting>*:not(.msgs){display:none}
.thg-hud .msgs>:empty,.thg-hud .msgs>.off{display:none}
.thg-hud .count{font:900 84px/1 "Inter","Segoe UI",system-ui,sans-serif;color:#fff;text-shadow:0 4px 22px rgba(0,0,0,.65);animation:thgCount .9s ease-out forwards}
.thg-hud .count.go{color:#3dff7a}
@keyframes thgCount{0%{transform:scale(.6);opacity:0}15%{transform:none;opacity:1}78%{opacity:1}100%{opacity:0}}
.thg-hud .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.thg-hud .pop{font:900 26px/1.1 "Inter","Segoe UI",system-ui,sans-serif;letter-spacing:.03em;color:#fff;text-shadow:0 3px 16px rgba(0,0,0,.65),0 0 2px rgba(0,0,0,.8);text-wrap:balance;animation:thgPop .22s ease-out}
.thg-hud .pop small{display:block;font-size:15px;color:#ffd23d;font-weight:800}
.thg-hud .pop.pk-combo{color:#ffd23d;font-size:22px}
.thg-hud .pop.pk-bad{color:#ff6a4d;font-size:20px}
.thg-hud .pop.pk-good{color:#3dff7a}
.thg-hud .pop.pk-info{font-size:18px;color:#dfe6ec}
.thg-hud .pop.pk-goal{color:#3dff7a}
.thg-hud .pop.pk-toast{padding:6px 14px;font-size:13px;line-height:1.35;font-weight:600;letter-spacing:0;text-shadow:none;background:rgba(12,15,19,.72);border:1px solid rgba(255,255,255,.08);border-radius:12px}
@keyframes thgPop{0%{transform:scale(.8);opacity:0}100%{transform:none;opacity:1}}
.thg-hud .flash{position:absolute;inset:0;opacity:0}
.thg-hud .flash.go{animation:thgFlash .7s ease-out}
@keyframes thgFlash{0%{opacity:.75}100%{opacity:0}}
.thg-hud .fade{position:absolute;inset:0;background:#05070a;opacity:0}
.thg-hud .wrong{display:none;font:900 40px/1 "Inter",system-ui,sans-serif;color:#ff3b1f;letter-spacing:.12em;text-shadow:0 0 24px rgba(255,60,30,.6)}
.thg-hud .wrong.on{display:block;animation:thgPulse2 .6s ease-in-out infinite alternate}
@keyframes thgPulse2{from{opacity:.5}to{opacity:1}}
.thg-hud .center .cbig{font-size:30px;font-weight:800;letter-spacing:.02em;text-shadow:0 3px 18px rgba(0,0,0,.6)}
.thg-hud .center .csmall{font-size:14px;color:#d6dde5;margin-top:2px;text-shadow:0 2px 10px rgba(0,0,0,.7)}
.thg-hud .center.crash .cbig{color:#ff6a4d}
.thg-hud .help{position:absolute;left:50%;width:max-content;max-width:min(94vw,900px);bottom:205px;transform:translateX(-50%);padding:10px 16px;font-size:11.5px;display:grid;grid-template-columns:repeat(3,auto);gap:3px 18px;transition:opacity .8s;background:rgba(12,15,19,.96)}
.thg-hud .help>div{display:flex;align-items:baseline;min-width:0}
.thg-hud .help.off{opacity:0}
.thg-hud .help kbd{flex:none;min-width:22px;padding:1px 6px;margin-right:6px;border-radius:4px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.14);font:600 10.5px/1.5 ui-monospace,Menlo,monospace;color:#fff}
.thg-hud .help span{color:#aeb8c3}
.thg-hud .hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);font-size:11px;color:#9aa6b2;padding:4px 10px;opacity:0;transition:opacity .6s}
.thg-hud .hint.on{opacity:.85}
.thg-hud .gcl{position:absolute;right:18px;bottom:14px;width:214px;height:158px;display:none}
.thg-hud .gcl canvas{display:block;width:214px;height:158px;filter:drop-shadow(0 1px 3px rgba(0,0,0,.45))}
#ride-hud:has(.ride-touch) .thg-hud .gcl{transform:scale(.74)}
#ride-hud:has(.ride-touch) .thg-hud .gcl canvas{filter:none}
@media (max-width:650px) and (orientation:portrait){#ride-hud:has(.ride-touch) .thg-hud .topc{top:128px}}
.thg-hud .khint{position:absolute;left:50%;bottom:9%;transform:translate(-50%,8px);display:flex;align-items:center;gap:12px;padding:10px 18px;border-radius:14px;
  background:rgba(10,12,16,.62);border:1px solid rgba(255,255,255,.12);box-shadow:0 10px 30px rgba(0,0,0,.35);opacity:0;transition:opacity .35s,transform .35s;font-size:16px;font-weight:700;letter-spacing:.01em;white-space:nowrap}
.thg-hud .khint.on{opacity:1;transform:translate(-50%,0)}
.thg-hud .khint kbd{display:inline-grid;place-items:center;min-width:34px;height:32px;padding:0 9px;border-radius:7px;background:linear-gradient(180deg,#f4f6f8,#c9d0d6);color:#15181c;font:800 15px/1 "Inter",system-ui,sans-serif;box-shadow:0 3px 0 #7d868f,0 5px 12px rgba(0,0,0,.4)}
.thg-hud .khint kbd.pad{border-radius:16px;background:linear-gradient(180deg,#3a3f46,#22262b);color:#fff;box-shadow:0 3px 0 #0d0f11,0 5px 12px rgba(0,0,0,.4)}
.thg-hud .khint .kp{animation:thgKey .9s ease-in-out infinite alternate}
@keyframes thgKey{from{transform:translateY(0)}to{transform:translateY(2px)}}
.thg-hud .khint small{display:block;font-size:11px;color:#aeb8c3;font-weight:600;margin-top:1px}
.thg-hud .edge{position:absolute;inset:0;opacity:0;pointer-events:none;box-shadow:inset 0 0 120px rgba(255,120,60,.55)}
.thg-hud .edge.go{animation:thgFlash .45s ease-out}
/* HUD levels */
.thg-hud.lv-game .info,.thg-hud.lv-game .bars,.thg-hud.lv-game .gearbox,.thg-hud.lv-game .cluster{display:none}
.thg-hud.lv-game .gcl,.thg-hud.lv-min .gcl{display:block}
.thg-hud.lv-game .map{top:auto;bottom:182px;right:18px;padding:4px}
.thg-hud.lv-game .map canvas{width:150px!important;height:150px!important}
.thg-hud.lv-min .info,.thg-hud.lv-min .bars,.thg-hud.lv-min .gearbox,.thg-hud.lv-min .cluster,.thg-hud.lv-min .map,.thg-hud.lv-min .hint{display:none}
.thg-hud.lv-off>*:not(.fade):not(.flash):not(.topc),.thg-hud.lv-off .topc>*:not(.msgs),.thg-hud.lv-off .msgs>*:not(.count){display:none!important}
.thg-hud.lv-game .help,.thg-hud.lv-min .help{bottom:auto;top:70px}
/* app chrome auto-hides while riding (mouse move / pause brings it back) */
#app[data-mode="ride"].thg-chrome-off #topbar{opacity:0;transform:translateY(-70%);pointer-events:none}
#app[data-mode="ride"] #topbar{transition:opacity .35s,transform .35s}
@media (max-width:1250px){.thg-hud .help{grid-template-columns:repeat(2,auto)}}
@media (max-height:760px){.thg-hud .help{bottom:auto;top:64px;font-size:10.5px;padding:7px 12px;gap:1px 14px}}
@media (max-width:1100px){.thg-hud .info{display:none}}
@media (max-width:900px){.thg-hud .map{display:none}.thg-hud .gearbox{display:none}}
/* a ride menu (mode select / pause / results) is open: no controls card or hint under it */
.thg-menu.on ~ .thg-hud .help,.thg-menu.on ~ .thg-hud .hint,.thg-menu.on ~ .thg-hud .pops,.thg-menu.on ~ .thg-hud .center{visibility:hidden}
`;

function injectCss() {
  if (typeof document === 'undefined') return;
  let st = document.getElementById('thg-hud-css');
  if (!st) { st = document.createElement('style'); st.id = 'thg-hud-css'; document.head.appendChild(st); }
  if (st.textContent !== CSS) st.textContent = CSS; // keeps hot-reloads honest
}

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};

// Replacing the same text every frame discards the existing text node.
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };

/** Controls list from input.js, adapted to the game (R respawns, Esc pauses). */
function helpRows(auto2 = false) {
  const own = { 'Esc / P': 'Pause · modes · settings', Y: 'Exhaust A / B (set in the garage)' }; // more than the short text of input.js
  let rows = INPUT.CONTROLS_HELP.map(([k, v]) => [k, own[k] || (/reset/i.test(v) ? 'Respawn at last checkpoint' : v)]);
  if (auto2) rows = rows.filter(([k, v]) => !/^(E \/ Q|N|X|T)$/.test(k) && !/gear up \/ down|clutch/i.test(v));
  if (!rows.some(([k]) => /^R$/.test(k))) rows.push(['R', 'Respawn at last checkpoint']);
  return rows; // English keys, translated where they are drawn
}

const FOOTER = { kb: 'F1 / ? controls · Esc menu · R respawn', pad: 'Start menu · hold D-pad ↓ respawn · hold View restart' };

/** Gauge styling per bike (faces of the real instruments). */
function gaugeStyle(specs, model) {
  const id = specs?.id || '';
  const maker = (specs?.maker || '').toLowerCase();
  const base = { face: '#0b0c0e', ring: '#2a2d31', bezel: '#6b7077', num: '#f3f3f0', tick: '#e8e8e4', needle: '#ff5a1f', red: '#d81e1e', font: '600 15px "Helvetica Neue",Arial,sans-serif', label: '#c9ccd0', lcd: '#9fb48f', lcdText: '#1d2618', style: 'analog' };
  if (id === 'sm610') return { ...base, style: 'sm610' };
  if (id === 'sx125') return { ...base, style: 'sx125' };
  if (id === 'vit401g1') return { ...base, style: 'vit401' };
  if (id === 'fz6') return { ...base, style: 'fz6' };
  if (Number.isFinite(model?.instrumentAspect) && model.instrumentAspect > 0 && typeof model.createInstrumentDisplay === 'function') return { ...base, style: 'tft' };
  if (id === 'xr650r') return { ...base, style: 'lcd', lcd: '#a9b99a' }; // race bike: aftermarket enduro computer
  if (maker.includes('yamaha') || id === 'xt600') return { ...base, face: '#101214', num: '#e9f3f7', tick: '#d9e6ea', needle: '#ff8a1a', red: '#e0301e', ring: '#2c3036', bezel: '#4f565e', font: '500 15px "Futura","Century Gothic",Arial,sans-serif' };
  if (maker.includes('suzuki') || id === 'dr650se') return { ...base, needle: '#ff3b1f', num: '#ffffff', ring: '#25282c', bezel: '#3c4045', font: '700 14px Arial,sans-serif', lcd: '#9db08d' };
  if (id === 'nx650') return { ...base, needle: '#ff4a1a', bezel: '#8a8f95', font: '600 15px "Helvetica Neue",Arial,sans-serif' };
  return base; // Honda XR650L etc.
}

/** Why he fell, in the rider's language (physics.js names the prop he hit in English only). */
const crashText = (r) => (lang !== 'en' && /^Hit /.test(r || '') ? say('Hit an obstacle') : say(r || ''));

/** HUD surface chip colours (GAME-DESIGN §7.2 colour language). */
const SURFACE_COL = { dirt: '#a8784a', grass: '#6fa046', gravel: '#c9c3b5', rock: '#9fb0c4', mud: '#5b4330', water: '#6fb0ff', sand: '#d9c08a', asphalt: '#4a4f57' };

const ARROW_SVG = '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="14" fill="rgba(255,138,61,.16)" stroke="rgba(255,138,61,.75)" stroke-width="1.5"/><path d="M15 4 L23 19 L15 15.5 L7 19 Z" fill="#ff8a3d" stroke="#1a0f08" stroke-width="1"/></svg>';

/** Shared round full-dashboard housing: Vitpilen 401 MY22 and Yamaha FZ6-S S1. */
function setupRoundInstrument(hud, cluster, model, prefix) {
  cluster.classList.add(`${prefix}-cluster`);
  hud.tachC.style.display = 'none';
  hud.speedC.removeAttribute('style');
  hud.speedC.width = hud.speedC.height = 256 * hud.dpr;
  return model.createInstrumentDisplay(hud.speedC, hud.redline, hud.limiter);
}

export class RideHud {
  /**
   * @param {HTMLElement} root
   * @param {{specs:object, model:any, world:any, engine:any, track?:any, units?:'kmh'|'mph'}} o
   */
  constructor(root, { specs, model, world, engine, track = null, units = 'kmh' }) {
    injectCss();
    this.root = root || document.body;
    this.specs = specs;
    this.auto2 = specs?.transmission?.type === 'auto2';
    this.world = world;
    this.track = track;
    this.engine = engine;
    this.st = gaugeStyle(specs, model);
    this.instrument = ['sx125', 'vit401', 'fz6', 'tft'].includes(this.st.style) ? model : null;
    this._tftStartupCheck = this.st.style === 'tft' && model.id === 'vit401g2';
    this._absReady = false;
    const e = engine?.p || {};
    this.redline = e.redline || engine?.redlineRpm || 7000;
    this.limiter = e.limiter || engine?.limiterRpm || 7500;
    this.tachMax = Math.ceil((this.limiter + 500) / 1000) * 1000;
    this.topKmh = specs?.chassis?.top_speed_kmh || 150;
    this.setUnits(units);
    this._t = 0;
    this._gear = null;
    // fixed captions; relabel() writes them again after a language change
    this._captions = [];
    const cap = (e, text) => { this._captions.push([e, text]); e.textContent = say(text); return e; };

    const hud = (this.el = el('div', 'thg-hud', this.root));
    // info panel
    const info = el('div', 'info panel', hud);
    el('div', 'bike', info, specs?.name || model?.name || '');
    const row = (label) => { const r = el('div', 'row', info); cap(el('span', null, r), label); return el('b', null, r, '—'); };
    this.iSurface = row('Surface');
    this.iTrip = row('Trip');
    this.iJump = row('Last jump');
    this.iCam = row('Camera');
    this.iEx = row('Exhaust');
    // minimap
    const map = el('div', 'map panel', hud);
    this.mapC = el('canvas', null, map);
    this._mapHidden = window.matchMedia('(max-width: 900px)');
    try { this._initMap(); } catch (err) { console.warn('[hud] minimap', err); this._map = null; }
    // cluster
    const cl = el('div', 'cluster panel', hud);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.tachC = el('canvas', null, cl);
    this.speedC = el('canvas', null, cl);
    for (const c of [this.tachC, this.speedC]) { c.width = 190 * dpr; c.height = 190 * dpr; c.style.width = '190px'; c.style.height = '190px'; }
    if (this.st.style === 'sm610') {
      cl.classList.add('sm610-cluster');
      this.tachC.style.display = 'none';
      this.speedC.width = 380 * dpr; this.speedC.style.width = '380px';
      this.sm610Touch = window.matchMedia('(pointer: coarse)').matches;
      if (this.sm610Touch) { this.speedC.height = 130 * dpr; this.speedC.style.height = '130px'; }
    } else if (this.st.style === 'sx125') {
      cl.classList.add('sx125-cluster');
      this.tachC.style.display = 'none';
      this.speedC.removeAttribute('style');
      this.speedC.width = 264 * dpr;
      this.speedC.height = Math.round(264 * 112 / 240 * dpr);
      this.drawSX125 = model.createInstrumentDisplay(this.speedC, this.redline, this.limiter);
    } else if (this.st.style === 'vit401' || this.st.style === 'fz6') {
      this.drawRound = setupRoundInstrument(this, cl, model, this.st.style === 'vit401' ? 'vit' : 'fz6');
      if (this.st.style === 'vit401') this.drawVit = this.drawRound;
      else this.drawFz6 = this.drawRound;
    } else if (this.st.style === 'tft') {
      cl.classList.add('tft-cluster');
      hud.style.setProperty('--tft-aspect', model.instrumentAspect);
      this.tachC.style.display = 'none';
      this.speedC.removeAttribute('style');
      this.speedC.width = Math.round(400 * dpr);
      this.speedC.height = Math.round(this.speedC.width / model.instrumentAspect);
      this.drawTft = model.createInstrumentDisplay(this.speedC, this.redline, this.limiter);
    }
    // gear indicator
    this.gearEl = el('div', 'gearbox panel', hud);
    this._gl = 'GEAR';
    this.gearLab = el('div', 'gl', this.gearEl, say('GEAR'));
    this.gearD = el('div', 'gd', this.gearEl, 'N');
    this.gearA = el('div', 'ga', this.gearEl, '▲');
    const rb = el('div', 'rpmbar', this.gearEl);
    this.gearRpm = el('i', null, rb);
    // bars + lights
    const bars = el('div', 'bars panel', hud);
    const mkBar = (lab, col) => {
      const w = el('div', null, bars);
      const b = el('div', 'bar', w);
      const i = el('i', null, b);
      i.style.background = col;
      cap(el('div', 'barlab', w), lab);
      return i;
    };
    this.bThr = mkBar('THR', 'linear-gradient(0deg,#1fbf5f,#8cf0a8)');
    this.bFb = mkBar('F.BRK', 'linear-gradient(0deg,#d23a2a,#ff8f6e)');
    this.bRb = mkBar('R.BRK', 'linear-gradient(0deg,#b8402a,#ffa06e)');
    this.bCl = mkBar('CLUTCH', 'linear-gradient(0deg,#2a6ad2,#80b4ff)');
    this.bClWrap = this.bCl.parentElement?.parentElement || null;
    if (this.auto2 && this.bClWrap) this.bClWrap.hidden = true;
    const lights = el('div', 'lights', bars);
    this.lN = el('div', 'lamp green', lights, 'N');
    this.lAuto = cap(el('div', 'lamp amber', lights), 'AUTO CLUTCH');
    this.lLim = cap(el('div', 'lamp red', lights), 'LIMITER');
    this.lHead = cap(el('div', 'lamp blue', lights), 'HEADLIGHT');
    this.lEng = cap(el('div', 'lamp red', lights), 'ENGINE OFF');
    this.lAp = cap(el('div', 'lamp amber', lights), 'AUTOPILOT');
    // game bar
    const topc = this.topc = el('div', 'topc', hud);
    this.gbar = el('div', 'gbar panel off', topc);
    this.gMode = el('div', 'gm', this.gbar, '');
    this.gTime = el('div', 'gt', this.gbar, '');
    this.gSub = el('div', 'gs', this.gbar, '');
    this.gCombo = el('div', 'combo', this.gbar);
    this.gMult = el('div', 'mx', this.gCombo, '');
    const cb = el('div', 'cbar', this.gCombo);
    this.gComboBar = el('i', null, cb);
    this.gDelta = el('div', 'delta', this.gbar, '');
    // checkpoint arrow
    this.cp = el('div', 'cp panel off', topc);
    this.cpArrow = el('div', null, this.cp);
    this.cpArrow.innerHTML = ARROW_SVG;
    const cpt = el('div', null, this.cp);
    this.cpLabel = el('div', 'cl', cpt, '');
    this.cpDist = el('div', 'cd', cpt, '');
    // the one message slot, below the timer and the checkpoint label in the same column: nothing in it can cover
    // them, a touch control or (for the countdown) the bike. tools/ride-messages-test.mjs measures it.
    const msgs = el('div', 'msgs', topc);
    this.count = el('div', 'count off', msgs, '');
    this.center = el('div', 'center off', msgs); // crashed, engine off, countdown tip
    this.cBig = el('div', 'cbig', this.center, '');
    this.cSmall = el('div', 'csmall', this.center, '');
    this.wrong = cap(el('div', 'wrong', msgs), 'WRONG WAY');
    this.pops = el('div', 'pops off', msgs);
    this.messages = new MessageQueue();
    this._countT = 0;
    // overlays
    this.flashEl = el('div', 'flash', hud);
    this.fadeEl = el('div', 'fade', hud);
    this.help = el('div', 'help panel', hud);
    for (const [k, v] of helpRows(this.auto2)) { const d = el('div', null, this.help); cap(el('kbd', null, d), k); cap(el('span', null, d), v); }
    this.hint = el('div', 'hint panel', hud, say(FOOTER.kb));
    // game HUD: compact cluster + contextual key hint + contact edge pulse
    this.gcl = el('div', 'gcl', hud);
    this.gclC = el('canvas', null, this.gcl);
    this.gclC.width = 214 * dpr; this.gclC.height = 158 * dpr;
    this.khint = el('div', 'khint', hud);
    this.edgeEl = el('div', 'edge', hud);
    this._hintKey = null;
    this.setLevel('game');
    // text readout of the canvas gauges (screen readers on demand, tests); not a live region
    this.sr = el('div', 'sr', hud, '');
    this.helpVisible = true;
    this._helpT = 0;
  }

  /** The language changed: every caption again, and the canvas gauges on the next frame. */
  relabel() {
    for (const [e, text] of this._captions) e.textContent = say(text);
    this.gearLab.textContent = say(this._gl);
    this._hintDev = null; this._hintKey = undefined;
    this.showHint(this._hintNow || null);
    this._compactKey = null;
  }

  /** HUD level: 'game' | 'sim' | 'min' | 'off'. */
  setLevel(lv) {
    if (!['game', 'sim', 'min', 'off'].includes(lv)) lv = 'game';
    this.level = lv;
    const style = { sx125: ' sx125-hud', vit401: ' vit-hud', fz6: ' fz6-hud', tft: ' tft-hud' }[this.st.style] || '';
    this.el.className = `thg-hud lv-${lv}${style}`;
    if (lv !== 'sim' && this.helpVisible && !this._helpPinned) this.toggleHelp(false);
  }

  /**
   * One contextual key hint at a time (onboarding.js decides): {id, keys:[{k, pad?}], text, sub?} | null.
   */
  showHint(h) {
    const id = h ? `${h.id}|${h.device}` : null;
    if (id === this._hintKey) return;
    this._hintKey = id; this._hintNow = h;
    if (!h) { this.khint.classList.remove('on'); return; }
    this.khint.replaceChildren();
    for (const k of h.keys) el('kbd', `kp${h.device === 'pad' ? ' pad' : ''}`, this.khint, say(k));
    const t = el('div', null, this.khint, tc(h.text, 'hint'));
    if (h.sub) el('small', null, t, say(h.sub));
    this.khint.classList.add('on');
  }

  /** Short orange edge pulse (a prop brush / hit). */
  edge(strength = 0.6) {
    const f = this.edgeEl;
    f.style.setProperty('opacity', '0');
    f.style.boxShadow = `inset 0 0 ${Math.round(70 + 90 * strength)}px rgba(255,120,60,${(0.25 + 0.45 * Math.min(1, strength)).toFixed(2)})`;
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }

  _updateStartupCheck(s) {
    if (s.ignition === false) this._absReady = false;
    else if (s.speed * 3.6 >= 6) this._absReady = true;
  }

  /** Forward readings supplied by Ride. The Vitpilen also models its startup self-check. */
  _instrumentFlags(s, withStartupCheck = false) {
    const flags = { running: s.running ?? (s.rpm > 0) };
    for (const key of ['fuel', 'coolant', 'coolantWarning', 'coolantC', 'blink', 'meterMode', 'clock',
      'turnLeft', 'turnRight', 'highBeam', 'checkEngine', 'oil', 'immobilizer', 'abs', 'traction', 'dtc',
      'rearABSOff', 'hazard', 'daytimeLight', 'warning', 'shift', 'ambientC', 'rideMode']) {
      if (s[key] != null) flags[key] = s[key];
    }
    if (withStartupCheck) flags.abs ??= !this._absReady;
    if (this._tftStartupCheck && flags.dtc == null) flags.traction ??= !this._absReady;
    if (this.instrument?.id === 'f900xr' && s.headlight != null) flags.daytimeLight ??= s.headlight;
    if (Number.isFinite(s.odometer)) flags.odometer = s.odometer;
    if (Number.isFinite(s.trip)) flags.trip = s.trip;
    if (s.ignition === false) flags.ignition = false;
    return flags;
  }

  /**
   * Game HUD cluster, read at a glance on a phone: a broad rev arc with the bike's own redline, the gear in
   * the middle, road speed under it. Nothing else unless it matters: the surface shows for a moment after it
   * changes, the shift cue only when there is a gear to take. Redrawn only when a figure changes.
   */
  _drawCompact(s, gear, spd) {
    const rpm = Math.max(0, s.rpm || 0), manual = !s.autoShift && !s.auto2 && s.gearbox !== 'auto';
    const shift = rpm > this.redline - 150 && s.gear > 0 && s.gear < (s.gears || 5) && s.running && manual;
    if (shift) this._blink = (this._blink || 0) + 1;
    if (s.surface !== this._surf) { this._surf = s.surface; this._surfT = 75; }
    if (this._surfT > 0) this._surfT--;
    const speed = String(Math.round(spd)), digit = s.reversing ? 'R' : gear, chip = Math.min(1, this._surfT / 15);
    const warn = !s.running && !s.autopilot ? (s.starting ? say('STARTING…') : say('ENGINE OFF')) : '';
    const key = `${Math.round(rpm / this.tachMax * 240)}|${speed}|${digit}|${shift ? Math.floor(this._blink / 2) % 2 : ''}|${chip > 0 ? `${s.surface}${chip.toFixed(1)}` : ''}|${warn}|${(this._gearPop || 0).toFixed(1)}|${s.band || ''}|${s.device}|${manual}|${this.unitLabel}`;
    if (key === this._compactKey) return;
    this._compactKey = key;
    const c = this.gclC, g = c.getContext('2d'), dpr = this.dpr, W = 214, H = 158;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const cx = 107, cy = 81, R = 67, TAU = Math.PI * 2, font = '"Inter","Segoe UI",system-ui,sans-serif';
    const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2, max = this.tachMax, ang = v => a0 + (a1 - a0) * Math.min(1, Math.max(0, v / max));
    // no panel: a soft shade that holds the figures against bright ground
    const shade = g.createRadialGradient(cx, cy, 10, cx, cy, 77);
    shade.addColorStop(0, 'rgba(8,10,14,.66)'); shade.addColorStop(0.8, 'rgba(8,10,14,.52)'); shade.addColorStop(1, 'rgba(8,10,14,0)');
    g.fillStyle = shade; g.beginPath(); g.arc(cx, cy, 77, 0, TAU); g.fill();
    const arc = (r, from, to, width, col) => { g.lineWidth = width; g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, r, from, to); g.stroke(); };
    g.lineCap = 'butt';
    const red = ang(this.redline), now = ang(rpm);
    arc(R, a0, red - 0.025, 11, 'rgba(255,255,255,.2)');
    arc(R, red, a1, 11, 'rgba(230,48,36,.62)');
    // sweet band (torque → power peak) in timed / climb modes
    if (s.band) arc(R + 9.5, ang(s.band[0]), ang(s.band[1]), 3, 'rgba(61,255,122,.8)');
    if (rpm > 50) {
      const hot = rpm > this.redline * 0.88, flash = shift && Math.floor(this._blink / 2) % 2;
      arc(R, a0, now, 11, shift ? (flash ? '#ff3b26' : '#ffd23d') : hot ? '#ffb21f' : '#f4f6f8');
      // the hand: a bright edge that reads against both the arc and the track
      arc(R, now - 0.03, now + 0.012, 17, shift ? '#fff' : '#ff8a3d');
    }
    // a gap at every thousand, a figure at every other one
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 10px ${font}`;
    const step = max > 13000 ? 4000 : 2000;
    for (let v = 1000; v < max; v += 1000) {
      const a = ang(v); arc(R, a - 0.012, a + 0.012, 11, 'rgba(8,10,14,.75)');
      if (v % step === 0) { g.fillStyle = v >= this.redline ? '#ff8d7e' : 'rgba(255,255,255,.72)'; g.fillText(String(v / 1000), cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15)); }
    }
    // gear
    g.font = `900 62px ${font}`;
    g.fillStyle = digit === 'N' ? '#4dff8a' : digit === 'R' ? '#7fb8ff' : shift ? '#ffd23d' : '#fff';
    const pop = this._gearPop > 0 ? 1 + 0.22 * this._gearPop : 1;
    g.save(); g.translate(cx, cy - 7); g.scale(pop, pop); g.fillText(digit, 0, 0); g.restore();
    // speed, unit beside it
    g.font = `800 27px ${font}`; g.fillStyle = '#fff'; g.fillText(speed, cx, cy + 39);
    g.font = `700 9.5px ${font}`; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(this.unitLabel, cx, cy + 58);
    // one short line above the gear: the shift cue, or that the box shifts by itself
    if (shift) { g.font = `900 11px ${font}`; g.fillStyle = '#ffd23d'; g.fillText(s.device === 'touch' ? say('SHIFT +') : s.device === 'pad' ? say('SHIFT ▲ RB') : say('SHIFT ▲ E'), cx, cy - 44); }
    else if (!manual) { g.font = `700 9.5px ${font}`; g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText(say('AUTO'), cx, cy - 44); }
    if (warn) { g.font = `800 12px ${font}`; g.fillStyle = '#ff7a5e'; g.fillText(warn, cx, H - 7); }
    else if (chip > 0) {
      const lab = tc(PHYS.SURFACES?.[s.surface]?.label || s.surface || '', 'ground').toUpperCase();
      g.globalAlpha = chip; g.font = `700 10px ${font}`;
      const tw = g.measureText(lab).width + 13;
      g.fillStyle = SURFACE_COL[s.surface] || '#888'; g.beginPath(); g.arc(cx - tw / 2 + 4, H - 7.5, 4, 0, TAU); g.fill();
      g.fillStyle = '#eef2f6'; g.textAlign = 'left'; g.fillText(lab, cx - tw / 2 + 13, H - 7); g.globalAlpha = 1;
    }
  }

  setUnits(units) {
    this.units = units === 'mph' ? 'mph' : 'kmh';
    this.k = this.units === 'mph' ? 2.236936 : 3.6;
    this.unitLabel = this.units === 'mph' ? 'mph' : 'km/h';
    this.instrument?.setInstrumentUnits?.(this.k, this.unitLabel);
    const top = this.topKmh * (this.units === 'mph' ? 0.621371 : 1);
    this.speedMajors = this.units === 'mph' ? 10 : 20;
    this.speedMax = Math.max(this.units === 'mph' ? 90 : 140, Math.ceil((top + 12) / this.speedMajors) * this.speedMajors);
  }

  toggleHelp(v = !this.helpVisible) {
    this.helpVisible = v;
    this.help.classList.toggle('off', !v);
    this.hint.classList.toggle('on', !v);
  }

  toast(text, secs = 1.6) {
    this.messages.push({ text, kind: 'toast', life: secs });
  }

  /** Popup ("WHEELIE 42 m", "x3 COMBO"…), shown in turn. kind: '' | combo | bad | good | info | goal */
  popup(text, sub = '', kind = '') {
    this.messages.push({ text, sub, kind });
  }

  /** The message slot, every frame: the countdown first, then crash / wrong way, then the queue. */
  _messages(dt, s) {
    if (this._countT > 0 && (this._countT -= dt) <= 0) this.count.classList.add('off');
    const G = s.game;
    const counting = this._countT > 0 || G?.phase === 'countdown';
    this.topc.classList.toggle('counting', counting);
    const hold = !!s.menuOpen || counting || !!s.crashed || !!G?.wrongWay;
    if (!this.messages.update(dt, hold)) return;
    const m = this.messages.current;
    this.pops.classList.toggle('off', !m);
    this.pops.replaceChildren();
    if (!m) return;
    const p = el('div', m.kind ? `pop pk-${m.kind}` : 'pop', this.pops, m.text);
    if (m.sub) el('small', null, p, m.sub);
  }

  /** Full-screen flash. */
  flash(color = '#ffffff') {
    const f = this.flashEl;
    f.style.background = `radial-gradient(ellipse at center, ${color}55, ${color})`;
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }

  /** Countdown digit (3, 2, 1) or 'GO'. */
  countdown(n) {
    const c = this.count;
    c.textContent = n === 'GO' ? say('GO!') : String(n);
    c.classList.toggle('go', n === 'GO');
    c.classList.add('off'); void c.offsetWidth; c.classList.remove('off'); // restarts the animation
    this._countT = n === 'GO' ? 0.9 : 1.1; // a digit keeps its place until the next one
  }

  /** Gear change animation. */
  shift(gear, dir) {
    const g = this.gearEl;
    g.classList.remove('up', 'dn'); void g.offsetWidth;
    if (dir) g.classList.add(dir > 0 ? 'up' : 'dn');
    this.gearA.textContent = dir > 0 ? '▲' : '▼';
    clearTimeout(this._gearTO);
    this._gearTO = setTimeout(() => g.classList.remove('up', 'dn'), 450);
  }

  _initMap() {
    const W = 200, H = 200, dpr = Math.min(2, window.devicePixelRatio || 1);
    const c = this.mapC;
    c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
    // track centre line (contract spline) or the legacy trail outline
    let trail = [];
    if (this.track?.spline) {
      const pts = this.track.spline.getSpacedPoints(260);
      for (const p of pts) trail.push(p.x, p.z);
    }
    let data = null;
    try { data = this.world?.mapData?.(5) || null; } catch (e) { data = null; }
    if (!trail.length && data?.trail) trail = data.trail;
    if (!trail.length) throw new Error('no track for the minimap');
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const ext = trail.slice();
    if (data?.park) ext.push(data.park.x0, data.park.z0, data.park.x1, data.park.z1);
    for (let i = 0; i < ext.length; i += 2) { minX = Math.min(minX, ext[i]); maxX = Math.max(maxX, ext[i]); minZ = Math.min(minZ, ext[i + 1]); maxZ = Math.max(maxZ, ext[i + 1]); }
    const pad = 24;
    const span = Math.max(maxX - minX, maxZ - minZ) + pad * 2;
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    // +X → right, +Z → down
    this._map = { W, H, dpr, toPx: (x, z) => [((x - cx) / span + 0.5) * W, ((z - cz) / span + 0.5) * H] };
    const bg = document.createElement('canvas');
    bg.width = W * dpr; bg.height = H * dpr;
    const g = bg.getContext('2d');
    g.scale(dpr, dpr);
    const grd = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.7);
    grd.addColorStop(0, 'rgba(48,62,40,.95)'); grd.addColorStop(1, 'rgba(22,28,20,.95)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const path = (arr, closed) => {
      g.beginPath();
      for (let i = 0; i < arr.length; i += 2) { const [x, y] = this._map.toPx(arr[i], arr[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      if (closed) g.closePath();
    };
    if (data?.park) { const [a, b] = this._map.toPx(data.park.x0, data.park.z0), [c2, d] = this._map.toPx(data.park.x1, data.park.z1); g.fillStyle = 'rgba(201,154,91,.22)'; g.fillRect(a, b, c2 - a, d - b); g.strokeStyle = 'rgba(201,154,91,.6)'; g.lineWidth = 1; g.strokeRect(a, b, c2 - a, d - b); }
    if (data?.creek?.length) { path(data.creek, false); g.strokeStyle = 'rgba(111,176,255,.55)'; g.lineWidth = 2; g.stroke(); }
    if (data?.road?.length) { path(data.road, false); g.strokeStyle = 'rgba(200,192,170,.55)'; g.lineWidth = 3; g.stroke(); }
    path(trail, true); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = '#c99a5b'; g.lineWidth = 2.6; g.stroke();
    const icon = { whoops: '〰', tabletop: '▲', stepup: '▲', rollers: '∿', rockgarden: '◆', logs: '≡', puddle: '●', jump: '▲', water: '●' };
    g.font = '9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const f of data?.features || []) {
      const [x, y] = this._map.toPx(f.x, f.z);
      g.fillStyle = f.type === 'puddle' ? '#6fb0ff' : f.type === 'rockgarden' ? '#c8c8c8' : '#ffd27a';
      g.fillText(icon[f.type] || '•', x, y);
    }
    // start / finish
    const s0 = this.track?.startPose?.position || (this.world?.trail ? this.world.trail.sample(0) : null);
    if (s0) {
      const [sx, sy] = this._map.toPx(s0.x, s0.z);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(sx - 4.5 + i * 3, sy - 3 + j * 3, 3, 3); }
    }
    this._mapBg = bg;
    this._climbDrawn = false;
  }

  _drawMap(s) {
    if (!this._map || this._mapHidden?.matches) return;
    const phys = s.phys;
    const c = this.mapC, g = c.getContext('2d'), m = this._map;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(this._mapBg, 0, 0);
    g.scale(m.dpr, m.dpr);
    const G = s.game;
    // hill-climb path highlight
    const pts = G?.climb?.points;
    if (pts?.length) {
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) { const [x, y] = m.toPx(pts[i], pts[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5; g.stroke();
      g.strokeStyle = '#ff8a3d'; g.lineWidth = 3; g.stroke();
    }
    // next gate
    if (G?.next) {
      const [x, y] = m.toPx(G.next.position.x, G.next.position.z);
      const pulse = 3.5 + Math.sin(performance.now() / 160) * 1.2;
      g.strokeStyle = G.next.finish ? '#ffffff' : '#ff8a3d'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, pulse + 2, 0, Math.PI * 2); g.stroke();
    }
    // way back to the trail (dashed)
    if (s.wayBack) {
      const [x0, y0] = m.toPx(phys.pos.x, phys.pos.z), [x1, y1] = m.toPx(s.wayBack.x, s.wayBack.z);
      g.save();
      g.setLineDash([3, 3]); g.lineDashOffset = -performance.now() / 60;
      g.strokeStyle = '#7fe3ff'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.restore();
      g.fillStyle = '#7fe3ff'; g.beginPath(); g.arc(x1, y1, 3, 0, Math.PI * 2); g.fill();
    }
    // ghost
    if (s.ghostPos) {
      const [x, y] = m.toPx(s.ghostPos.x, s.ghostPos.z);
      g.fillStyle = 'rgba(127,227,255,.95)'; g.beginPath(); g.arc(x, y, 3.6, 0, Math.PI * 2); g.fill();
    }
    const [x, y] = m.toPx(phys.pos.x, phys.pos.z);
    const yaw = phys.visualYaw ?? phys.yaw ?? 0;
    const a = Math.atan2(-Math.sin(yaw), Math.cos(yaw));
    g.save();
    g.translate(x, y); g.rotate(a);
    g.fillStyle = s.crashed ? '#ff5a3c' : '#fff';
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, -5); g.lineTo(-3, 0); g.lineTo(-6, 5); g.closePath();
    g.fill(); g.stroke();
    g.restore();
  }

  _dial(c, { value, max, majors, minorPer, redFrom, label, unit, digital, sub, gear }) {
    const st = this.st, dpr = this.dpr;
    const g = c.getContext('2d');
    const W = 190, R = 86, cx = W / 2, cy = W / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, W);
    let grd = g.createLinearGradient(0, 0, 0, W);
    grd.addColorStop(0, st.bezel); grd.addColorStop(1, '#16181b');
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, R + 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = st.ring; g.beginPath(); g.arc(cx, cy, R + 1.5, 0, Math.PI * 2); g.fill();
    grd = g.createRadialGradient(cx, cy - 30, 10, cx, cy, R);
    grd.addColorStop(0, '#1b1e22'); grd.addColorStop(1, st.face);
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25; // 270° sweep from lower-left
    const ang = (v) => a0 + (a1 - a0) * Math.min(1.02, Math.max(0, v / max));
    if (redFrom != null) {
      g.strokeStyle = st.red; g.lineWidth = 7;
      g.beginPath(); g.arc(cx, cy, R - 7, ang(redFrom), ang(max)); g.stroke();
    }
    const nMaj = Math.round(max / majors);
    for (let i = 0; i <= nMaj * minorPer; i++) {
      const v = (i / minorPer) * majors;
      const a = ang(v);
      const major = i % minorPer === 0;
      const r0 = R - (major ? 15 : 9), r1 = R - 3;
      g.strokeStyle = redFrom != null && v >= redFrom ? st.red : st.tick;
      g.lineWidth = major ? 2.4 : 1.2;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
      if (major) {
        g.fillStyle = redFrom != null && v >= redFrom ? st.red : st.num;
        g.font = st.font; g.textAlign = 'center'; g.textBaseline = 'middle';
        const rt = R - 27;
        g.fillText(String(Math.round(v / (label === 'tach' ? 1000 : 1))), cx + Math.cos(a) * rt, cy + Math.sin(a) * rt);
      }
    }
    g.fillStyle = st.label; g.font = '600 9.5px Arial,sans-serif'; g.textAlign = 'center';
    g.fillText(unit, cx, cy + 28);
    if (digital != null) {
      g.fillStyle = st.lcd; g.fillRect(cx - 30, cy + 40, 60, 18);
      g.fillStyle = st.lcdText; g.font = '700 12px ui-monospace,Menlo,monospace';
      g.fillText(digital, cx, cy + 50);
    }
    if (gear != null) {
      g.fillStyle = '#0c0d0f'; g.fillRect(cx - 17, cy - 52, 34, 30);
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.strokeRect(cx - 17, cy - 52, 34, 30);
      g.fillStyle = gear === 'N' ? '#3dff7a' : '#ffb21f';
      g.font = '800 24px ui-monospace,Menlo,monospace';
      g.fillText(gear, cx, cy - 36);
    }
    if (sub) { g.fillStyle = st.label; g.font = '600 8.5px Arial,sans-serif'; g.fillText(sub, cx, cy + 68); }
    const a = ang(value);
    g.save();
    g.translate(cx, cy); g.rotate(a);
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4; g.shadowOffsetY = 2;
    g.fillStyle = st.needle;
    g.beginPath(); g.moveTo(-14, -2.6); g.lineTo(R - 10, -0.8); g.lineTo(R - 10, 0.8); g.lineTo(-14, 2.6); g.closePath(); g.fill();
    g.restore();
    g.fillStyle = '#25282c'; g.beginPath(); g.arc(cx, cy, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a3e44'; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    grd = g.createLinearGradient(0, cy - R, 0, cy);
    grd.addColorStop(0, 'rgba(255,255,255,.10)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.ellipse(cx, cy - R * 0.45, R * 0.8, R * 0.5, 0, Math.PI, 0); g.fill();
  }

  _sm610(c, { speed, rpm, gear, trip }) {
    const g = c.getContext('2d'), d = this.dpr;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, 380, 190);
    if (this.sm610Touch) {
      g.fillStyle = '#171a1b'; roundRect(g, 2, 2, 376, 126, 10); g.fill();
      for (let i = 0; i < 18; i++) {
        const threshold = (i + 1) * this.tachMax / 18;
        g.fillStyle = rpm >= threshold ? (threshold > this.redline ? '#f34a35' : '#a9e58b') : '#39443b';
        roundRect(g, 12 + i * 20, 10, 16, 10, 2); g.fill();
      }
      g.fillStyle = '#a8b99a'; roundRect(g, 10, 27, 360, 92, 4); g.fill();
      g.fillStyle = '#243124'; g.textAlign = 'left'; g.font = 'bold 15px Arial';
      g.fillText(say('SPEED'), 20, 46); g.fillText(tc('GEAR', 'short'), 210, 46); g.fillText(say('TRIP'), 275, 46);
      g.font = 'bold 48px ui-monospace, monospace'; g.fillText(String(Math.round(speed)), 18, 99);
      g.font = 'bold 15px Arial'; g.fillText(this.unitLabel.toUpperCase(), 119, 100);
      g.font = 'bold 39px ui-monospace, monospace'; g.fillText(gear, 217, 96);
      g.font = 'bold 18px ui-monospace, monospace';
      g.fillText(this.units === 'mph' ? (trip / 1609.34).toFixed(2) : (trip / 1000).toFixed(2), 275, 75);
      g.font = 'bold 15px Arial'; g.fillText(this.units === 'mph' ? 'MI' : 'KM', 275, 100);
      g.fillStyle = gear === 'N' ? '#47ee78' : '#63795e'; g.beginPath(); g.arc(349, 99, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#162a18'; g.textAlign = 'center'; g.font = 'bold 14px Arial'; g.fillText('N', 349, 104);
      return;
    }
    g.fillStyle = '#171a1b'; roundRect(g, 3, 18, 374, 155, 18); g.fill();
    g.strokeStyle = '#555c5b'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#262d2c'; roundRect(g, 13, 28, 354, 136, 10); g.fill();
    g.textAlign = 'left'; g.fillStyle = '#bec5bd'; g.font = 'bold 9px Arial';

    for (let i = 0; i < 18; i++) {
      const threshold = (i + 1) * this.tachMax / 18;
      g.fillStyle = rpm >= threshold ? (threshold > this.redline ? '#f34a35' : '#a9e58b') : '#39443b';
      roundRect(g, 27 + i * 18, 50, 14, 9, 2); g.fill();
    }
    g.fillStyle = '#a8b99a'; roundRect(g, 24, 67, 332, 84, 5); g.fill();
    g.fillStyle = '#243124'; g.textAlign = 'left'; g.font = 'bold 10px Arial';
    g.fillText(say('SPEED'), 38, 84);
    g.font = 'bold 49px ui-monospace, monospace'; g.fillText(String(Math.round(speed)), 36, 132);
    g.font = 'bold 11px Arial'; g.fillText(this.unitLabel.toUpperCase(), 158, 132);
    g.fillText(tc('GEAR', 'short'), 211, 84); g.font = 'bold 34px ui-monospace, monospace'; g.fillText(gear, 217, 119);
    g.font = 'bold 10px Arial'; g.fillText(say('TRIP'), 276, 84);
    g.font = 'bold 14px ui-monospace, monospace';
    g.fillText(this.units === 'mph' ? (trip / 1609.34).toFixed(2) : (trip / 1000).toFixed(2), 276, 108);
    g.font = 'bold 9px Arial'; g.fillText(this.units === 'mph' ? 'MI' : 'KM', 276, 122);
    g.fillStyle = gear === 'N' ? '#47ee78' : '#3f5142'; g.beginPath(); g.arc(337, 138, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = gear === 'N' ? '#162a18' : '#a8b99a'; g.textAlign = 'center'; g.font = 'bold 9px Arial'; g.fillText('N', 337, 141);
  }

  _lcd(c, { speed, rpm, gear, trip }) {
    // XR650R-style enduro computer (it has no stock instruments)
    const st = this.st, dpr = this.dpr, g = c.getContext('2d'), W = 190;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, W);
    g.fillStyle = '#1a1c1e'; roundRect(g, 6, 30, W - 12, 130, 14); g.fill();
    g.fillStyle = st.lcd; roundRect(g, 16, 40, W - 32, 110, 6); g.fill();
    g.fillStyle = st.lcdText;
    g.textAlign = 'right'; g.font = '700 46px ui-monospace,Menlo,monospace';
    g.fillText(String(Math.round(speed)), W - 30, 92);
    g.font = '700 10px Arial'; g.fillText(this.unitLabel.toUpperCase(), W - 30, 106);
    g.textAlign = 'left'; g.font = '700 26px ui-monospace,Menlo,monospace';
    g.fillText(gear, 26, 78);
    g.font = '600 11px ui-monospace,Menlo,monospace';
    const dist = this.units === 'mph' ? `${(trip / 1609.34).toFixed(2)} mi` : `${(trip / 1000).toFixed(2)} km`;
    g.fillText(dist, 26, 138);
    const n = 20, f = Math.min(1, rpm / this.tachMax);
    for (let i = 0; i < n; i++) {
      const on = i / n < f;
      g.fillStyle = on ? (i / n > this.redline / this.tachMax ? '#7a1010' : st.lcdText) : 'rgba(0,0,0,.08)';
      g.fillRect(26 + i * 7, 116, 5, 8);
    }
    g.fillStyle = '#8a9096'; g.font = '600 9px Arial'; g.textAlign = 'center';
    g.fillText(say('ENDURO COMPUTER'), W / 2, 176);
  }

  _game(s) {
    const G = s.game;
    const on = !!G && G.mode && G.mode !== 'free';
    this.gbar.classList.toggle('off', !on && !(G && G.mode === 'free' && G.mult > 1));
    if (!G) { this.cp.classList.add('off'); return; }
    setText(this.gMode, say(G.name || ''));
    let time = '', sub = '';
    if (G.mode === 'trial' || G.mode === 'mx') {
      time = fmtTime(G.phase === 'finished' && G.lastLap != null ? G.lastLap : G.lapTime ?? 0);
      sub = `${say('LAP')} <b>${Math.max(1, G.lap)}/${G.laps}</b> · ${say('BEST')} <b>${G.best != null ? fmtTime(G.best) : '--'}</b>${G.lastLap != null ? ` · ${say('LAST')} <b>${fmtTime(G.lastLap)}</b>` : ''}`;
    } else if (G.mode === 'climb') {
      time = fmtTime(G.phase === 'countdown' ? 0 : G.time);
      const h = G.climb ? say('{n} m climb', { n: Math.round(G.climb.rise) }) : '';
      sub = `${say('BEST')} <b>${G.best != null ? fmtTime(G.best) : '--'}</b>${h ? ` · ${h}` : ''}`;
    } else if (G.mode === 'stunt') {
      time = count(G.score);
      const tl = G.timeLeft ?? 0;
      sub = `${say('TIME')} <b>${Math.ceil(tl)} s</b> · ${say('BEST')} <b>${G.best != null ? count(G.best) : '--'}</b>`;
      this.gTime.classList.toggle('low', tl < 10 && G.phase === 'running');
    } else {
      time = '';
    }
    if (G.mode !== 'stunt') this.gTime.classList.remove('low');
    setText(this.gTime, time);
    this.gTime.style.display = time ? '' : 'none';
    if (this._sub !== sub) { this.gSub.innerHTML = sub; this._sub = sub; }
    // combo meter
    const showCombo = G.mult > 1;
    this.gCombo.style.display = showCombo ? 'flex' : 'none';
    setText(this.gMult, showCombo ? `x${G.mult}` : '');
    this.gComboBar.style.width = showCombo ? `${Math.max(0, Math.min(1, G.comboT / 4)) * 100}%` : '0%';
    this.gComboBar.parentElement.style.visibility = showCombo ? 'visible' : 'hidden';
    // split delta
    if (G.splitDelta !== undefined) {
      const d = G.splitDelta;
      // no reference lap yet (first run) → nothing to compare, no empty chip
      if (d == null) this.gDelta.classList.remove('on');
      else {
        setText(this.gDelta, fmtTime(d, { plus: true }));
        this.gDelta.className = `delta on ${d <= 0 ? 'good' : 'bad'}`;
      }
    } else this.gDelta.classList.remove('on');
    // checkpoint arrow (off the trail for a while: points the way back to it instead)
    const nx = G.next;
    const wb = s.wayBack;
    const showCp = (!!nx || !!wb) && G.phase !== 'countdown';
    this.cp.classList.toggle('off', !showCp);
    this.cp.classList.toggle('wb', !!wb);
    if (showCp && wb) {
      const p = s.phys.pos;
      const dx = wb.x - p.x, dz = wb.z - p.z;
      const f = s.camFwd || { x: Math.cos(s.phys.yaw || 0), z: -Math.sin(s.phys.yaw || 0) };
      const rel = Math.atan2(dx * -f.z + dz * f.x, dx * f.x + dz * f.z);
      this.cpArrow.firstChild.style.transform = `rotate(${rel}rad)`;
      setText(this.cpLabel, say('BACK TO TRAIL'));
      setText(this.cpDist, this.units === 'mph' ? `${Math.round(wb.dist * 1.09361)} yd` : `${Math.round(wb.dist)} m`);
    } else if (showCp) {
      const p = s.phys.pos;
      // angle of the gate relative to where the camera looks (screen up), + = to the right
      const dx = nx.position.x - p.x, dz = nx.position.z - p.z;
      const f = s.camFwd || { x: Math.cos(s.phys.yaw || 0), z: -Math.sin(s.phys.yaw || 0) };
      const rel = Math.atan2(dx * -f.z + dz * f.x, dx * f.x + dz * f.z);
      this.cpArrow.firstChild.style.transform = `rotate(${rel}rad)`;
      setText(this.cpLabel, nx.finish ? (G.mode === 'climb' ? say('SUMMIT') : say('FINISH')) : say('CHECKPOINT {n}/{total}', { n: nx.index + 1, total: nx.total - 1 }));
      setText(this.cpDist, this.units === 'mph' ? `${Math.round(nx.dist * 1.09361)} yd` : `${Math.round(nx.dist)} m`);
    }
    this.wrong.classList.toggle('on', !!G.wrongWay);
    this.fadeEl.style.opacity = String(G.fade || 0);
  }

  /**
   * @param {number} dt
   * @param {object} s  snapshot from RideMode
   */
  update(dt, s) {
    if (this._tftStartupCheck) this._updateStartupCheck(s);
    this._t += dt;
    this._helpT += dt;
    this._messages(dt, s);
    if (this.helpVisible && !this._helpPinned && (this._helpT > 12 || (s.game?.phase === 'countdown' && this._helpT > 2))) this.toggleHelp(false);
    // per-frame: overlays that must not lag
    if (s.game) this.fadeEl.style.opacity = String(s.game.fade || 0);
    if (this._t < 1 / 30 && !s.force) return;
    this._t = 0;
    const spd = s.speed * this.k;
    const gear = s.gear === 0 ? 'N' : String(s.gear);
    if (this._gearPop > 0) this._gearPop = Math.max(0, this._gearPop - 0.12);
    if (this.level === 'game' || this.level === 'min') {
      this._drawCompact(s, gear, spd);
      if (gear !== this._gear) { if (this._gear != null) this._gearPop = 1; this._gear = gear; this.gearD.textContent = gear; }
      if (this.level === 'game') this._drawMap(s);
      this._game(s);
      this._centre(s);
      return;
    }
    if (this.level === 'off') { this._game(s); return; }
    if (this.st.style === 'sm610') {
      this._sm610(this.speedC, { speed: spd, rpm: s.rpm, gear, trip: s.trip });
    } else if (this.st.style === 'sx125') {
      this.drawSX125(spd, s.rpm, s.gear, this.unitLabel);
    } else if (this.st.style === 'vit401') {
      this._updateStartupCheck(s);
      this.drawVit?.(spd, s.rpm, s.gear, this.unitLabel, this._instrumentFlags(s, true));
    } else if (this.st.style === 'fz6') {
      // 2005 FZ6-S S1: neutral only, no gear-count display and no ABS telltale.
      this.drawFz6?.(spd, s.rpm, s.gear, this.unitLabel, this._instrumentFlags(s));
    } else if (this.drawTft) {
      this.drawTft(spd, s.rpm, s.gear, this.unitLabel, this._instrumentFlags(s, this._tftStartupCheck));
    } else if (this.st.style === 'lcd') {
      this._lcd(this.speedC, { speed: spd, rpm: s.rpm, gear, trip: s.trip });
      this._dial(this.tachC, { value: s.rpm, max: this.tachMax, majors: 1000, minorPer: 5, redFrom: this.redline, label: 'tach', unit: say('×1000 r/min'), gear });
    } else {
      const odo = this.units === 'mph' ? s.trip / 1609.34 : s.trip / 1000;
      this._dial(this.tachC, { value: s.rpm, max: this.tachMax, majors: 1000, minorPer: 5, redFrom: this.redline, label: 'tach', unit: say('×1000 r/min'), gear });
      this._dial(this.speedC, { value: spd, max: this.speedMax, majors: this.speedMajors, minorPer: this.units === 'mph' ? 2 : 4, redFrom: null, label: 'speed', unit: this.unitLabel, digital: odo.toFixed(1).padStart(6, '0'), sub: `${say('TRIP')} ${this.units === 'mph' ? 'mi' : 'km'}` });
    }
    // gear box
    if (gear !== this._gear) {
      const prev = this._gear;
      this._gear = gear;
      this.gearD.textContent = gear;
      this.gearD.classList.toggle('n', gear === 'N');
      if (prev != null && !s.auto2) this.shift(s.gear, (s.gear || 0) > (prev === 'N' ? 0 : +prev) ? 1 : -1);
    }
    const srText = say('{speed} · gear {gear} · {rpm} rpm', { speed: `${Math.round(spd)} ${this.unitLabel}`, gear, rpm: Math.round(s.rpm / 100) * 100 });
    if (srText !== this._sr) { this.sr.textContent = srText; this._sr = srText; }
    const rf = Math.min(1, s.rpm / this.limiter);
    this.gearRpm.style.width = `${rf * 100}%`;
    const shiftNow = s.rpm > this.redline - 150 && s.gear > 0 && s.gear < (s.gears || 5) && s.running && !s.autoShift && !s.auto2 && s.gearbox !== 'auto';
    this.gearEl.classList.toggle('shiftnow', shiftNow);
    const gl = shiftNow ? 'SHIFT ▲ E' : (s.auto2 || s.autoShift) ? 'GEAR · AUTO' : 'GEAR';
    if (this._gl !== gl) { this.gearLab.textContent = say(gl); this._gl = gl; }
    this._drawMap(s);
    setText(this.iSurface, tc(PHYS.SURFACES?.[s.surface]?.label || s.surface || '—', 'ground'));
    setText(this.iTrip, dec(this.units === 'mph' ? `${(s.trip / 1609.34).toFixed(2)} mi` : `${(s.trip / 1000).toFixed(2)} km`));
    setText(this.iJump, s.lastAir > 0 ? dec(`${s.lastAir.toFixed(2)} s · ${(s.lastJump || 0).toFixed(1)} m`) : '—');
    setText(this.iCam, say(CAMERA.CAM_LABELS?.[s.cam] || s.cam));
    setText(this.iEx, s.exhaust || '—');
    const pct = (v) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;
    this.bThr.style.height = pct(s.throttle);
    this.bFb.style.height = pct(s.frontBrake);
    this.bRb.style.height = pct(s.rearBrake);
    this.bCl.style.height = pct(s.clutch);
    if (this.bClWrap) this.bClWrap.hidden = !!s.auto2;
    this.lN.classList.toggle('on', s.gear === 0);
    this.lAuto.classList.toggle('on', s.autoClutch);
    this.lLim.classList.toggle('on', s.limiter);
    this.lHead.classList.toggle('on', s.headlight);
    this.lEng.classList.toggle('on', !s.running);
    setText(this.lEng, s.starting ? say('STARTING…') : s.running ? say('ENGINE') : say('ENGINE OFF'));
    this.lAp.classList.toggle('on', s.autopilot);
    this._game(s);
    this._centre(s);
  }

  /** Centre message: crash, countdown tip, engine off. */
  _centre(s) {
    // footer hint in the glyphs of the device last used
    const dev = s.device === 'pad' ? 'pad' : 'kb';
    if (dev !== this._hintDev && this.hint) { this._hintDev = dev; this.hint.textContent = say(FOOTER[dev]); }
    let big = '', small = '', crash = false;
    const G = s.game;
    if (s.crashed) { big = say('CRASHED'); small = `${crashText(s.crashReason)}${s.crashReason ? ' · ' : ''}${say('gas to go again')}`; crash = true; }
    else if (G?.phase === 'countdown') { big = ''; small = s.device === 'touch' || s.auto2 ? say('Hold Gas to launch on GO') : say('Hold W to rev · the bike launches in 1st on GO'); }
    else if (!s.running && !s.starting && !s.autopilot) {
      big = s.stalled ? say('Stalled!') : say('Engine off');
      const startA = s.kick ? say('Hold A to kick-start') : say('Hold A to start'), startEnter = s.kick ? say('Press Enter to kick-start') : say('Press Enter to start');
      small = s.device === 'touch' ? say('Tap Start') : s.auto2
        ? (s.device === 'pad' ? startA : startEnter)
        : s.device === 'pad'
          ? `${startA} · ${s.autoClutch ? say('auto-clutch on') : say('pull the clutch (X)')}`
          : `${startEnter} · ${s.autoClutch ? say('auto-clutch on') : say('pull the clutch (X) or select N')}`;
    } else if (s.running && s.gear === 0 && s.speed < 0.5 && !s.autopilot && s.time < 25 && this.level === 'sim') {
      small = s.device === 'touch' ? say('Hold Gas to ride') : s.auto2
        ? (s.device === 'pad' ? say('Pull RT to ride · automatic · Start for modes') : say('Hold W to ride · automatic · Esc for modes'))
        : s.device === 'pad' ? say('Pull RT to ride · RB / LB shift up / down · Start for modes') : say('Hold W to ride · E / Q shift up / down · Esc for modes');
    }
    this.center.classList.toggle('crash', crash);
    setText(this.cBig, big);
    setText(this.cSmall, small);
    this.center.classList.toggle('off', !big && !small);
  }

  dispose() {
    clearTimeout(this._gearTO);
    this.el?.remove();
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
