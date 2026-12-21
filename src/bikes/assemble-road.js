// The same anchors drive the workshop, Ride physics, cameras and the GLB inspector.
import { BikeModel } from '../core/bike-model.js';

export function roadModel({ data, makeLayout, buildEngine, buildChassis, buildSystems, buildBody,
  buildControls, poseEngine, poseChassis, poseControls, display, aspect, slots, applyFiche, seatX, comHeight, headlightMount }) {
  function build({ specs = data, colorIndex = 0 } = {}) {
    const b = new BikeModel({ id: data.id, name: specs.name });
    const L = makeLayout();
    const C = { ...data.colors[0], ...data.colors[colorIndex], ...specs.colors?.[colorIndex] };
    b.createInstrumentDisplay = display;
    b.instrumentAspect = aspect;
    b.completeSlots = slots;
    const add = def => b.addPart(def);
    const part = (id, name, group, object, explode, desc, material, massKg, parent = b.root) =>
      add({ id, name, group, object, explode, explodeDelay: .14, parent, info: { desc, material, massKg } });
    const ctx = { b, L, C, S: specs, add, part, colorIndex };
    buildEngine(ctx);
    buildChassis(ctx);
    buildSystems(ctx);
    buildBody(ctx);
    buildControls(ctx);
    applyFiche?.(b, colorIndex);
    const g = b.geometry;
    Object.assign(g, {
      wheelbase: L.WB, frontWheelRadius: L.rF, rearWheelRadius: L.rR,
      frontTravel: L.frontTravel, rearTravel: L.rearTravel, rakeDeg: L.rakeDeg, trail: L.trail,
      massKg: specs.chassis?.wet_weight_kg ?? data.chassis.wet_weight_kg, comHeight,
    });
    b.rig.frontWheel.getWorldPosition(g.frontAxle);
    b.rig.rearWheel.getWorldPosition(g.rearAxle);
    b.rig.swingarm.getWorldPosition(g.swingarmPivot);
    if (ctx.seat) g.seat.copy(ctx.seat);
    else g.seat.set(seatX, L.seatH, 0);
    g.footpeg.copy(L.peg);
    g.grip.copy(ctx.controls.grip);
    g.headlight.copy(ctx.headlight);
    g.headlightMount = headlightMount ?? 'steer';
    g.tailLight.copy(ctx.tailLight);
    g.exhaustOutlet.copy(L.outlet);
    b.engineParams.crankCenter.copy(L.crank);
    b.onPose = state => {
      poseEngine(state, b, L);
      poseChassis(state, ctx);
      poseControls(state, b, ctx);
    };
    return b.finalize();
  }
  return { id: data.id, build };
}
