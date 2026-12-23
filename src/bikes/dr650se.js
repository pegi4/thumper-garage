// ─────────────────────────────────────────────────────────────────────────────
// Suzuki DR650SE (1996+, current-generation styling) — detailed, dimensionally faithful model.
// 644 cc air/oil-cooled SOHC 4-valve single, steel semi-double cradle, 43 mm fork, link rear shock,
// 21"/17" spoked wheels. All hard points come from SPECS['dr650se'] via ./dr650se/layout.js.
// Sub-builders: frame.js, engine.js, chassis.js (front end / wheels / rear suspension / chain),
// body.js (bodywork, fuel, exhaust, oil cooler, electrics, controls), graphics.js (decals).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BikeModel } from '../core/bike-model.js';
import { layout } from './dr650se/layout.js';
import { makePart, materialSet, V } from './dr650se/util.js';
import { buildFrame } from './dr650se/frame.js';
import { buildEngine } from './dr650se/engine.js';
import { buildChassis } from './dr650se/chassis.js';
import { buildBody } from './dr650se/body.js';
import { buildSlots } from './dr650se/slots.js';
import { applyOemInfo } from './dr650se/oem.js';

function build({ specs, colorIndex = 0 } = {}) {
  const S = specs || {};
  const b = new BikeModel({ id: 'dr650se', name: S.name || 'Suzuki DR650SE' });
  const D = layout(S);
  const schemes = S.colors || [];
  const ci = Math.max(0, Math.min(schemes.length - 1, colorIndex | 0));
  const mat = materialSet(schemes[ci] || {});
  const anim = {};
  const ctx = { b, D, part: makePart(b), mat, anim, specs: S, colorIndex: ci };

  buildFrame(ctx);
  const E = buildEngine(ctx);
  const C = buildChassis(ctx);
  buildBody(ctx, E, C);
  b.root.userData.anim = anim; // debug/introspection handle

  // ── geometry used by the simulator / camera / UI ──
  const g = b.geometry;
  g.wheelbase = D.wb;
  g.frontWheelRadius = D.Rf;
  g.rearWheelRadius = D.Rr;
  g.frontAxle.copy(D.frontAxle);
  g.rearAxle.copy(D.rearAxle);
  g.swingarmPivot.copy(D.pivot);
  g.rakeDeg = D.rakeDeg;
  g.trail = D.trail;
  g.frontTravel = D.frontTravel;
  g.rearTravel = D.rearTravel;
  g.seat.copy(D.seatPt);
  g.footpeg.set(D.footpeg.x, D.footpeg.y + 0.02, 0.19);
  b.root.updateMatrixWorld(true);
  const hbEnd = (() => {
    const hb = b.partById.get('handlebar')?.object;
    if (!hb) return V(0.93, 1.15, 0.4);
    const e = hb.userData.ends?.right;
    return e ? hb.localToWorld(e.pos.clone().addScaledVector(e.dir, -0.06)) : V(0.93, 1.15, 0.4);
  })();
  g.grip.copy(hbEnd);
  g.headlight.set(1.25, 1.026, 0);
  g.tailLight.set(-0.337, 0.975, 0);
  g.exhaustOutlet.set(-0.286, 0.842, 0.149);
  g.massKg = S.chassis?.wet_weight_kg ?? 166;
  g.comHeight = 0.6;

  // ── bike-specific animation ──
  const L = D.link, P = D.pivot;
  const rodLen = L.A.distanceTo(L.D);
  const rot2 = (p, c, a, out) => { const x = p.x - c.x, y = p.y - c.y, ca = Math.cos(a), sa = Math.sin(a); return out.set(c.x + x * ca - y * sa, c.y + x * sa + y * ca, 0); };
  const tA = V(), tD = V(), tS = V(), tR = V();
  const speedFactor = (() => {
    const R = D.Rr, fd = D.rearTeeth / D.frontTeeth;
    return (rpm, gear) => {
      if (!gear) return 0;
      const ratio = D.ratios[gear - 1] ?? 1;
      return (rpm / 60) / (D.primaryRatio * ratio * fd) * 2 * Math.PI * R * 3.6; // km/h
    };
  })();
  const chainR = anim.driveChain?.userData?.rearPitchRadius ?? 0.106;
  const rearCenter = [D.rearAxle.x, D.rearAxle.y];

  b.onPose = (s) => {
    const r = b.rig;
    const th = s.crankAngle || 0;
    // primary / clutch / gearbox / balancer / pump
    const clutchAng = th / D.primaryRatio;
    if (anim.clutch) anim.clutch.rotation.z = clutchAng;
    if (anim.mainshaft) anim.mainshaft.rotation.z = clutchAng;
    const ctrAng = (s.rearWheelAngle || 0) * (D.rearTeeth / D.frontTeeth);
    if (anim.countershaft) anim.countershaft.rotation.z = ctrAng;
    if (r.frontSprocket) r.frontSprocket.rotation.z = ctrAng;
    if (anim.balancer) anim.balancer.rotation.z = th;
    if (anim.oilPump) anim.oilPump.rotation.z = th * 0.6;
    if (anim.shiftDrum) anim.shiftDrum.rotation.z = -(s.gear || 0) * (Math.PI / 3);
    if (anim.camChain) anim.camChain.chain.update(th * anim.camChain.r);

    // rockers follow their valves; valve springs compress
    for (const vs of anim.valveSprings || []) {
      const base = vs.node.userData.base; if (!base) continue;
      const lift = vs.node.position.distanceTo(base);
      vs.spring.setLength(vs.len - lift);
    }
    for (const rk of anim.rockers || []) {
      const v = (rk.kind === 'in' ? r.intakeValves : r.exhaustValves)[0];
      const lift = v?.userData.base ? v.position.distanceTo(v.userData.base) : 0;
      rk.node.rotation.z = rk.sign * lift / Math.max(0.01, rk.arm);
    }

    // rear linkage: swingarm → cushion rods → lever → shock
    const phi = r.swingarm ? r.swingarm.rotation.z : 0;
    const lk = anim.link;
    if (lk) {
      rot2(L.A, P, phi, tA);
      let psi = lk.psi;
      const f = (ps) => rot2(L.D, L.B, ps, tD).distanceTo(tA) - rodLen;
      for (let i = 0; i < 12; i++) {
        const h = 1e-5, f0 = f(psi), d = (f(psi + h) - f(psi - h)) / (2 * h);
        if (Math.abs(d) < 1e-9) break;
        const step = f0 / d; psi -= step;
        if (Math.abs(step) < 1e-7) break;
      }
      if (!Number.isFinite(psi) || Math.abs(psi) > 1.4) psi = 0;
      lk.psi = psi;
      lk.lever.rotation.z = psi;
      rot2(L.D, L.B, psi, tD);
      lk.rodN.position.set(tD.x, tD.y, 0);
      lk.rodN.rotation.z = Math.atan2(tA.y - tD.y, tA.x - tD.x);
      rot2(L.S, L.B, psi, tS);
      lk.shN.position.set(tS.x, tS.y, 0);
      lk.shN.rotation.z = Math.atan2(L.T.y - tS.y, L.T.x - tS.x) - Math.PI / 2;
      lk.sh.setLength(Math.hypot(L.T.x - tS.x, L.T.y - tS.y));
    }
    // drive chain follows the rear axle and the wheel
    if (anim.driveChain) {
      rot2(D.rearAxle, P, phi, tR);
      rearCenter[0] = tR.x; rearCenter[1] = tR.y;
      anim.driveChain.update(-(s.rearWheelAngle || 0) * chainR, { rearCenter });
    }
    // fork gaiters squash with fork travel
    for (const gt of anim.gaiters || []) gt.obj.scale.y = Math.max(0.25, (gt.len - (s.frontTravel || 0)) / gt.len);
    // levers, throttle, pedal, sidestand, speedo
    const lv = anim.levers;
    if (lv) {
      if (lv.brake) lv.brake.rotation.y = -0.32 * (s.frontBrake || 0);
      if (lv.clutch) lv.clutch.rotation.y = 0.42 * (s.clutch || 0);
      if (lv.throttle) { lv.throttle.quaternion.copy(lv.throttleQ).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -1.25 * (s.throttle || 0))); }
    }
    if (anim.brakePedal) anim.brakePedal.rotation.z = -0.22 * (s.rearBrake || 0);
    if (anim.sidestand) {
      const k = THREE.MathUtils.clamp(s.sidestand || 0, 0, 1);
      anim.sidestand.rotation.set(-0.32 * k, 0, THREE.MathUtils.lerp(-1.42, 0.42, k));
    }
    if (anim.speedo) anim.speedo.setValue(Math.min(1, speedFactor(s.rpm || 0, s.gear || 0) / 180));
  };

  // configurator slot contract (ARCHITECTURE.md "Configurator & slots") + OEM part numbers for the inspector
  applyOemInfo(b, ci);
  b.slots = buildSlots(ctx);

  return b.finalize();
}

// ── "OEM build (beta)": the part-per-part CAD model (public/models/dr650se.glb, ./dr650se/oem-build.js) ──
// Opt-in only; the hand-built model above stays the default. ?oem=1 / ?oem=0 in the URL (read once, when this module
// is first loaded: the app rewrites the URL later) or the garage toggle (remembered in localStorage) switch it.
const OEM_KEY = 'tg.dr650se.oem';
const URL_OEM = (() => {
  try {
    const q = new URLSearchParams(globalThis.location?.search || '');
    return q.has('oem') ? ['1', 'true', 'yes'].includes(q.get('oem')) : null;
  } catch { return null; }
})();
let oemOverride = null;            // set by the toggle (this page session)
export function oemWanted() {
  if (oemOverride != null) return oemOverride;
  if (URL_OEM != null) return URL_OEM;
  try { return globalThis.localStorage?.getItem(OEM_KEY) === '1'; } catch { return false; }
}

// garage toggle: a small button next to the colour swatches, shown only while a DR650SE is the bike on stage.
// The latest model is tracked by a counter, not a reference: holding the old root would keep a whole disposed
// model's CPU-side geometry alive after the user switches to another bike.
let toggleToken = 0;
function oemToggle(model) {
  const doc = globalThis.document;
  if (!doc?.getElementById || !doc.getElementById('topbar')) return;
  if (!doc.getElementById('oem-toggle-style')) {
    const st = doc.createElement('style');
    st.id = 'oem-toggle-style';
    st.textContent = `.oem-toggle{display:none;align-items:center;gap:6px;margin-left:8px;padding:4px 10px;border-radius:14px;
      border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:inherit;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
      .oem-toggle.show{display:inline-flex}.oem-toggle:hover{border-color:rgba(255,255,255,.45)}
      .oem-toggle i{width:26px;height:14px;border-radius:7px;background:rgba(255,255,255,.18);position:relative;transition:background .15s}
      .oem-toggle i::after{content:'';position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#ddd;transition:left .15s}
      .oem-toggle.on i{background:var(--accent,#ffb12b)}.oem-toggle.on i::after{left:14px}
      .oem-toggle sup{font-size:9px;opacity:.7}
      #app:not([data-mode=garage]) .oem-toggle{display:none}`;
    doc.head.appendChild(st);
  }
  let btn = doc.getElementById('oem-toggle');
  if (!btn) {
    btn = doc.createElement('button');
    btn.id = 'oem-toggle';
    btn.className = 'oem-toggle';
    btn.innerHTML = '<i></i><span>OEM build</span><sup>beta</sup>';
    btn.addEventListener('click', async () => {
      const on = !oemWanted();
      oemOverride = on;
      try { globalThis.localStorage?.setItem(OEM_KEY, on ? '1' : '0'); } catch { /* private mode */ }
      btn.classList.toggle('on', on);
      const app = globalThis.window?.__app;
      if (app?.switchBike) await app.switchBike('dr650se', { colorIndex: app.state?.colorIndex || 0, keepCamera: true });
      else { const q = new URLSearchParams(globalThis.location.search); q.set('bike', 'dr650se'); q.set('oem', on ? '1' : '0'); globalThis.location.search = q.toString(); }
    });
    const colors = doc.getElementById('colors');
    if (colors?.parentNode) colors.parentNode.insertBefore(btn, colors.nextSibling);
    else doc.getElementById('topbar').appendChild(btn);
  }
  const on = !!model.userData?.oem;
  btn.classList.toggle('on', on);
  btn.title = on
    ? 'OEM build (beta): part-per-part CAD model from the Suzuki parts catalogue and service manual (frame, engine with working internals, running gear, bodywork, electrics, controls, cables; OEM colour schemes 1996 - current in the selector next to this switch). Click for the hand-built DR650SE.'
    : 'Show the OEM build (beta): part-per-part CAD model from the Suzuki parts catalogue and service manual, with OEM part numbers and working engine internals.';
  const token = ++toggleToken;
  btn.classList.add('show');
  model.root.addEventListener('removed', () => { if (token === toggleToken) btn.classList.remove('show'); });
  model.root.addEventListener('added', () => { if (token === toggleToken) btn.classList.add('show'); });
}

async function buildOemOrFallback({ specs, colorIndex }) {
  try {
    const { buildOem } = await import('./dr650se/oem-build.js');
    return await buildOem({ specs, colorIndex });
  } catch (e) {
    console.warn(`[dr650se] OEM build failed, showing the hand-built model: ${e?.message || e}`);
    return build({ specs, colorIndex });
  }
}

function buildEither({ specs, colorIndex } = {}) {
  if (!oemWanted()) {
    const m = build({ specs, colorIndex });
    oemToggle(m);
    globalThis.document?.getElementById?.('oem-scheme')?.classList.remove('show');   // hand-built: no OEM schemes
    return m;
  }
  return buildOemOrFallback({ specs, colorIndex }).then(async (m) => {
    oemToggle(m);
    try { const { schemeSelector } = await import('./dr650se/oem-schemes.js'); schemeSelector(m); } catch (e) { console.warn(`[dr650se] scheme selector: ${e?.message || e}`); }
    return m;
  });
}

export default { id: 'dr650se', build: ({ specs, colorIndex } = {}) => buildEither({ specs, colorIndex }) };
