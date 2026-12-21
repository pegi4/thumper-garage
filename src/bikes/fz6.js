// Yamaha FZ6-S Fazer 5VX6 (2005 EU).
import { BikeModel } from '../core/bike-model.js';
import { fz6 } from '../data/fz6.js';
import { makeLayout } from './fz6/layout.js';
import { buildEngine, poseEngine } from './fz6/engine.js';
import { buildChassis, poseChassis } from './fz6/chassis.js';
import { buildSystems } from './fz6/systems.js';
import { buildBody } from './fz6/body.js';
import { buildControls, poseControls, fz6Display } from './fz6/controls.js';
import { applyFiche } from './fz6/oem.js';
import { fz6Slots } from './fz6/workshop.js';

function build({ specs, colorIndex = 0 } = {}) {
  const S = specs ?? fz6;
  const b = new BikeModel({ id: fz6.id, name: S.name });
  b.createInstrumentDisplay = fz6Display;
  b.completeSlots = fz6Slots;
  const L = makeLayout();
  const C = { ...fz6.colors[0], ...fz6.colors[colorIndex], ...S.colors?.[colorIndex] };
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
    massKg: S.chassis?.wet_weight_kg ?? fz6.chassis.wet_weight_kg, comHeight: .56,
  });
  b.rig.frontWheel.getWorldPosition(g.frontAxle);
  b.rig.rearWheel.getWorldPosition(g.rearAxle);
  b.rig.swingarm.getWorldPosition(g.swingarmPivot);
  g.seat.set(.444, L.seatH, 0);
  g.footpeg.copy(L.peg);
  g.grip.copy(ctx.controls.grip);
  g.headlight.copy(ctx.headlight);
  g.headlightMount = 'frame';
  g.tailLight.copy(ctx.tailLight);
  g.exhaustOutlet.copy(L.outlet);

  b.onPose = state => {
    poseEngine(state, b, L);
    poseChassis(state, ctx);
    poseControls(state, b, ctx);
  };
  return b.finalize();
}

export default { id: fz6.id, build };
