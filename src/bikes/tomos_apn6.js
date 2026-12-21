// Early APN 6, 18-inch / 6 V. See research/tomos/apn/MODELING-SHEET.md.
// Axle spacing and travel from TN. Hard points estimated from Sl. 2,
// colours and details from the 1986 leaflet and PC6 groups 1–16.
import { BikeModel } from '../core/bike-model.js';
import { makeKit } from './tomos_apn6/kit.js';
import { bodywork } from './tomos_apn6/body.js';
import { chassis } from './tomos_apn6/chassis.js';
import { engine, plumbing } from './tomos_apn6/engine.js';
import { controls } from './tomos_apn6/controls.js';

const id='tomos_apn6';
function build({specs,colorIndex=0}={}) {
  const model=new BikeModel({id,name:specs?.name || 'Tomos APN 6'});
  const g=model.geometry;
  Object.assign(g,{wheelbase:1.18,frontWheelRadius:.285,rearWheelRadius:.285,rakeDeg:27,
    trail:.085,frontTravel:.06,rearTravel:.06,massKg:58.5,comHeight:.47});
  g.frontAxle.set(1.18,.285,0);
  g.rearAxle.set(0,.285,0);
  g.swingarmPivot.set(.375,.296,0);
  g.seat.set(.265,.800,0);
  g.footpeg.set(.478,.221,.162);
  g.grip.set(.705,.985,.30);
  g.headlight.set(1.047,.791,0);
  g.tailLight.set(-.227,.646,0);
  g.exhaustOutlet.set(-.17,.216,.121);
  const K=makeKit(model,specs?.colors?.[colorIndex] || {frame:'#d43022',secondary:'#202126',seat:'#1e1e21'});
  chassis(K);
  bodywork(K);
  engine(K);
  plumbing(K);
  controls(K);
  return K.finish();
}
export default {id,build};
