// Gen 1 Husqvarna Vitpilen 401, MY2022 and MY2020.
import { BikeModel } from '../core/bike-model.js';
import { vit401g1 } from '../data/vit401g1.js';
import { makeLayout } from './vit401g1/layout.js';
import { buildEngine, poseEngine } from './vit401g1/engine.js';
import { buildChassis, poseChassis } from './vit401g1/chassis.js';
import { buildSystems } from './vit401g1/systems.js';
import { buildBody } from './vit401g1/body.js';
import { buildControls, poseControls, vitDisplay } from './vit401g1/controls.js';
import { applyFiche } from './vit401g1/oem.js';
import { vitSlots } from './vit401g1/workshop.js';

function build({ specs, colorIndex = 0 } = {}) {
  const S = specs ?? vit401g1;
  const b = new BikeModel({ id: vit401g1.id, name: S.name });
  b.createInstrumentDisplay = vitDisplay;
  b.completeSlots = vitSlots;
  const L = makeLayout();
  const C = { ...vit401g1.colors[0], ...vit401g1.colors[colorIndex], ...S.colors?.[colorIndex] };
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
    massKg: S.chassis?.wet_weight_kg ?? vit401g1.chassis.wet_weight_kg, comHeight: .56,
  });
  b.rig.frontWheel.getWorldPosition(g.frontAxle);
  b.rig.rearWheel.getWorldPosition(g.rearAxle);
  b.rig.swingarm.getWorldPosition(g.swingarmPivot);
  g.seat.set(.483, L.seatH, 0);
  g.footpeg.copy(L.peg);
  g.grip.copy(ctx.controls.grip);
  g.headlight.copy(ctx.headlight);
  g.tailLight.copy(ctx.tailLight);
  g.exhaustOutlet.copy(L.outlet);

  b.onPose = state => {
    poseEngine(state, b, L);
    poseChassis(state, ctx);
    poseControls(state, b, ctx);
  };
  return b.finalize();
}

export default { id: vit401g1.id, build };
