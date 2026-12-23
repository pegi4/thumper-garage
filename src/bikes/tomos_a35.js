// A35 S/L/SL running gear with the high-bar, split-saddle bodywork.
// See research/tomos/automatic_a3/PROCEDURAL-MODEL.md for variant choices.
import { BikeModel } from '../core/bike-model.js';
import { paint } from '../core/materials.js';
import { makeKit } from './tomos_apn6/kit.js';
import { chassis } from './tomos_a35/chassis.js';
import { body } from './tomos_a35/body.js';
import { engine } from './tomos_a35/engine.js';
import { cockpit } from './tomos_a35/cockpit.js';

const id='tomos_a35';
function build({specs,colorIndex=0}={}) {
  const bike=new BikeModel({id,name:specs?.name || 'Tomos Automatic A35'});
  const g=bike.geometry;
  Object.assign(g,{wheelbase:1.08,frontWheelRadius:.259,rearWheelRadius:.259,rakeDeg:25,
    trail:.076,frontTravel:.065,rearTravel:.04,massKg:53,comHeight:.44});
  g.frontAxle.set(1.08,.259,0);
  g.rearAxle.set(0,.259,0);
  g.swingarmPivot.set(.35,.275,0);
  // Rider mass reference for the ride model. The raised saddle top is a photo
  // estimate, so it does not move this point.
  g.seat.set(.235,.790,0);
  g.grip.set(.655,1.025,.267);
  g.footpeg.set(.415,.205,.157);
  g.headlight.set(.966,.776,0);
  g.tailLight.set(-.276,.558,0);
  g.exhaustOutlet.set(-.18,.165,.099);
  const c={frame:'#1b1d22',secondary:'#23252a',seat:'#1e1f23',...specs?.colors?.[colorIndex]};
  const K=makeKit(bike,c);
  K.enamel=paint(c.frame,{roughness:.27});
  chassis(K);
  body(K);
  engine(K);
  cockpit(K);
  return K.finish();
}
export default {id,build};
