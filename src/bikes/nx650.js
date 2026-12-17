// Honda NX650 Dominator (RD02, 1988–89 European spec) — detailed parametric model.
// Real dimensions from SPECS.nx650: 1435 mm wheelbase, 28.5° rake / 115 mm trail, 90/90-21 &
// 120/90-17 tyres, 100 × 82 mm RFVC single (644 cc) with twin exhaust ports and two silencers,
// dry sump with the oil in the frame downtube, Pro-Link rear, 41 mm leading-axle fork.
//
// Sub-builders live in ./nx650/: frame, engine (incl. gearbox / clutch / valvetrain), chassis
// (steering, fork, wheels, brakes, swingarm, linkage, foot controls, chain), body (tank,
// shrouds, fairing, seat, tail, exhaust, intake, electrics) and pose (onPose animation).
import * as THREE from 'three';
import { BikeModel } from '../core/bike-model.js';
import { SPECS } from '../data/specs.js';
import { makeCtx } from './nx650/ctx.js';
import { makeDecals } from './nx650/decals.js';
import { buildFrame } from './nx650/frame.js';
import { buildEngine } from './nx650/engine.js';
import { buildChassis } from './nx650/chassis.js';
import { buildBody } from './nx650/body.js';
import { makeOnPose } from './nx650/pose.js';
import { buildSlots } from './nx650/slots.js';
import { applyOemPartNumbers } from './nx650/oem.js';

function build({ specs = SPECS.nx650, colorIndex = 0 } = {}) {
  specs = specs || SPECS.nx650;
  const ci = Math.max(0, Math.min((specs.colors?.length || 1) - 1, colorIndex | 0));
  const b = new BikeModel({ id: 'nx650', name: specs.name || 'Honda NX650 Dominator' });
  const c = makeCtx(b, specs, ci);
  c.decals = makeDecals(c.mat);

  buildFrame(c);
  buildEngine(c);   // sets rig.engine / crank / piston / conrod / cams / valves, engineParams
  buildChassis(c);  // steer, forkSlider, frontWheel, swingarm, rearWheel, controls, chain
  buildBody(c);

  const g = b.geometry;
  g.massKg = specs.chassis.wet_weight_kg + 75 * 0; // bike only (rider added by the sim)
  g.comHeight = 0.6;
  b.onPose = makeOnPose(c);
  b.colorIndex = ci;
  b.finalize();
  applyOemPartNumbers(b, ci); // info.partNo / fiche for the inspector (Honda catalogue)
  b.slots = buildSlots(c);    // configurator slot contract (ARCHITECTURE.md "Configurator & slots")
  return b;
}

export default { id: 'nx650', build };
