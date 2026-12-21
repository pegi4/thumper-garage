// 2024 EU F1303X1 basis. Index zero is the dark photographic reference.
import { roadModel } from './assemble-road.js';
import { vit401g2 } from '../data/vit401g2.js';
import { makeLayout } from './vit401g2/layout.js';
import { buildEngine, poseEngine } from './vit401g2/engine.js';
import { buildChassis, poseChassis } from './vit401g2/chassis.js';
import { buildSystems } from './vit401g2/systems.js';
import { buildBody } from './vit401g2/body.js';
import { buildControls, poseControls, vit2Display, instrumentAspect } from './vit401g2/controls.js';
import { vit2Slots } from './vit401g2/workshop.js';
import { applyFiche } from './vit401g2/oem.js';

export default roadModel({
  data: vit401g2, makeLayout, buildEngine, buildChassis, buildSystems, buildBody, buildControls,
  poseEngine, poseChassis, poseControls, display: vit2Display, aspect: instrumentAspect,
  slots: vit2Slots, applyFiche, comHeight: .56,
});
