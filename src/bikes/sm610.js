// 2008–09 Husqvarna SM 610 i.e. Units and axis conventions follow BikeModel.
import { BikeModel } from '../core/bike-model.js';
import { sm610 } from '../data/sm610.js';
import { makeLayout } from './sm610/layout.js';
import { buildEngine, poseEngine } from './sm610/engine.js';
import { buildChassis, poseChassis } from './sm610/chassis.js';
import { buildSystems } from './sm610/systems.js';
import { buildBody } from './sm610/body.js';
import { buildControls, poseControls } from './sm610/controls.js';
import { applyFiche } from './sm610/oem.js';

function build({ specs, colorIndex = 0 } = {}) {
  const S = specs || sm610;
  const b = new BikeModel({ id:'sm610',name:S.name });
  const L = makeLayout();
  const C = {...sm610.colors[0],...S.colors?.[colorIndex]};
  const add = def => b.addPart(def);
  const part = (id,name,group,object,explode,desc,material,massKg,parent=b.root) =>
    add({id,name,group,object,explode,explodeDelay:.14,parent,info:{desc,material,massKg}});
  const ctx = {b,L,C,S,add,part,colorIndex};
  buildEngine(ctx);
  buildChassis(ctx);
  buildSystems(ctx);
  buildBody(ctx);
  buildControls(ctx);
  applyFiche(b,colorIndex,C.reference);

  const g = b.geometry;
  Object.assign(g,{
    wheelbase:L.WB, frontWheelRadius:L.rF, rearWheelRadius:L.rR,
    frontTravel:L.frontTravel, rearTravel:L.rearTravel, rakeDeg:L.rakeDeg, trail:L.trail,
    massKg:S.chassis?.wet_weight_kg ?? 142.5 + 12.5*.74, comHeight:.594,
  });
  g.frontAxle.copy(L.frontAxle);
  g.rearAxle.copy(L.rearAxle);
  g.swingarmPivot.copy(L.pivot);
  g.seat.set(.55,L.seatH,0);
  g.footpeg.copy(L.peg);
  g.grip.copy(ctx.controls.grip);
  if (b.partById.has('headlight')) g.headlight.copy(b.partById.get('headlight').object.position);
  else g.headlightMount = 'none';
  g.tailLight.copy(b.partById.get('tailLight').object.position);
  g.exhaustOutlet.copy(ctx.exhaustOutlet);

  b.onPose = s => {
    poseEngine(s,b,L);
    poseChassis(s,ctx);
    poseControls(s,b,ctx);
  };
  b.pose();
  return b.finalize();
}

export default { id:'sm610',build };
