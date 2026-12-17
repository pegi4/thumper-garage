// ─────────────────────────────────────────────────────────────────────────────
// Honda XR650R (RE01, 2000–2007) — "Big Red Pig". Detailed, dimensionally faithful build.
// 649 cc liquid-cooled SOHC 4-valve dry-sump single, kick start only, aluminium frame,
// KYB 46 mm conventional fork, Pro-Link rear, 21"/18" spoked wheels.
// Helpers live in ./xr650r/ (layout, engine, chassis, body, graphics, util).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { BikeModel } from '../core/bike-model.js';
import { makeLayout } from './xr650r/layout.js';
import { buildEngine, poseEngine } from './xr650r/engine.js';
import { buildChassis, poseChassis } from './xr650r/chassis.js';
import { buildBody, poseBody } from './xr650r/body.js';
import { buildSlots } from './xr650r/slots.js';
import { applyOemPartNumbers } from './xr650r/oem.js';

const FALLBACK_COLORS = { name: 'Red', primary: '#c8102e', secondary: '#f2f2ef', accent: '#151515', frame: '#b9bcbf', rims: '#c2c5c8', seat: '#7d1f22' };

function build({ specs = null, colorIndex = 0 } = {}) {
  const S = specs || null;
  const b = new BikeModel({ id: 'xr650r', name: S?.name ?? 'Honda XR650R' });
  const L = makeLayout(S);
  const colors = S?.colors?.length ? S.colors : [FALLBACK_COLORS];
  const C = { ...FALLBACK_COLORS, ...(colors[Math.max(0, Math.min(colors.length - 1, colorIndex | 0))] || {}) };

  const ctx = { b, L, C, S, colorIndex: colorIndex | 0 };
  ctx.add = (def) => {
    if (!def.object) return null;
    if (def.info && def.info.massKg == null) def.info.massKg = 0.1;
    return b.addPart(def);
  };

  buildEngine(ctx);
  buildChassis(ctx);
  buildBody(ctx);

  // ── geometry contract ──
  const g = b.geometry;
  g.wheelbase = L.WB;
  g.frontWheelRadius = L.rF;
  g.rearWheelRadius = L.rR;
  g.frontAxle.copy(L.frontAxle);
  g.rearAxle.copy(L.rearAxle);
  g.swingarmPivot.copy(L.pivot);
  g.rakeDeg = L.rakeDeg;
  g.trail = L.trail;
  g.frontTravel = L.frontTravel;
  g.rearTravel = L.rearTravel;
  g.seat.set(0.55, L.seatH + 0.005, 0);
  g.footpeg.set(L.peg.x, L.peg.y, 0.165);
  b.root.updateMatrixWorld(true);
  const hb = b.partById.get('handlebar')?.object;
  if (hb?.userData?.ends?.right) g.grip.copy(hb.localToWorld(hb.userData.ends.right.pos.clone()));
  const hl = b.partById.get('headlight')?.object;
  if (hl) g.headlight.copy(hl.getWorldPosition(new THREE.Vector3()));
  g.tailLight.set(-0.33, 0.93, 0);
  if (ctx.exhaustOutlet) g.exhaustOutlet.copy(ctx.exhaustOutlet);
  g.massKg = S?.chassis?.wet_weight_kg ?? 142;
  g.comHeight = 0.6;

  // OEM part numbers from the parts catalogue (src/data/catalog/xr650r.catalog.json) → part info
  applyOemPartNumbers(b);
  // configurator slot contract (ARCHITECTURE.md "Configurator & slots")
  b.slots = buildSlots(ctx);

  b.onPose = (s, model) => {
    poseEngine(s, model, L);
    poseChassis(s, model, ctx);
    poseBody(s, model, L);
  };
  return b.finalize();
}

export default { id: 'xr650r', build };
