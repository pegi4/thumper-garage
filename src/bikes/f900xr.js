// MY2020 K84, 0K21 EU. The lights are fixed to the fairing.
import { roadModel } from './assemble-road.js';
import { f900xr } from '../data/f900xr.js';
import { makeLayout } from './f900xr/layout.js';
import { buildEngine, poseEngine } from './f900xr/engine.js';
import { buildChassis, poseChassis } from './f900xr/chassis.js';
import { buildSystems } from './f900xr/systems.js';
import { buildBody } from './f900xr/body.js';
import { buildControls, poseControls, f900xrDisplay, instrumentAspect } from './f900xr/controls.js';
import { f900xrSlots } from './f900xr/workshop.js';
import { applyFiche } from './f900xr/oem.js';

export default roadModel({
  data: f900xr, makeLayout, buildEngine, buildChassis, buildSystems, buildBody, buildControls,
  poseEngine, poseChassis, poseControls, display: f900xrDisplay, aspect: instrumentAspect,
  slots: f900xrSlots, applyFiche, seatX: .514, comHeight: .60, headlightMount: 'frame',
});
