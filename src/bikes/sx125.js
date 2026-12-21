// 2021 Aprilia SX 125 4T Euro 5 (KT).
import { BikeModel } from '../core/bike-model.js';
import { sx125 } from '../data/sx125.js';
import { makeLayout } from './sx125/layout.js';
import { buildEngine, poseEngine } from './sx125/engine.js';
import { buildChassis, poseChassis } from './sx125/chassis.js';
import { buildSystems } from './sx125/systems.js';
import { buildBody } from './sx125/body.js';
import { buildControls, poseControls, sx125Display } from './sx125/controls.js';
import { applyFiche } from './sx125/oem.js';
import { sx125Slots } from './sx125/workshop.js';

function build({ specs, colorIndex = 0 } = {}) {
  const S = specs ?? sx125;
  const b = new BikeModel({ id: sx125.id, name: S.name });
  b.createInstrumentDisplay = sx125Display;
  b.completeSlots = sx125Slots;
  const L = makeLayout();
  const C = { ...sx125.colors[0], ...sx125.colors[colorIndex], ...S.colors?.[colorIndex] };
  const add = def => b.addPart(def);
  const part = (id, name, group, object, explode, desc, material, massKg, parent = b.root) =>
    add({ id, name, group, object, explode, explodeDelay: .14, parent, info: { desc, material, massKg } });
  const ctx = { b, L, C, S, add, part, colorIndex };
  buildEngine(ctx);
  buildChassis(ctx);
  buildSystems(ctx);
  buildBody(ctx);
  buildControls(ctx);
  applyFiche(b, colorIndex);

  const g = b.geometry;
  Object.assign(g, {
    wheelbase: L.WB, frontWheelRadius: L.rF, rearWheelRadius: L.rR,
    frontTravel: L.frontTravel, rearTravel: L.rearTravel, rakeDeg: L.rakeDeg, trail: L.trail,
    massKg: S.chassis?.wet_weight_kg ?? sx125.chassis.wet_weight_kg, comHeight: .56,
  });
  b.rig.frontWheel.getWorldPosition(g.frontAxle);
  b.rig.rearWheel.getWorldPosition(g.rearAxle);
  b.rig.swingarm.getWorldPosition(g.swingarmPivot);
  g.seat.set(.62, L.seatH, 0);
  g.footpeg.copy(L.peg);
  g.grip.copy(ctx.controls.grip);
  g.headlight.copy(ctx.headlight);
  g.tailLight.copy(ctx.tailLight);
  g.exhaustOutlet.copy(ctx.exhaustOutlet);

  b.onPose = state => {
    poseEngine(state, b, L);
    poseChassis(state, ctx);
    poseControls(state, b, ctx);
  };
  return b.finalize();
}

export default { id: sx125.id, build };
