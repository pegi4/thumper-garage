// Early APN 6, 18-inch / 6 V. See research/tomos/apn/MODELING-SHEET.md.
// Axle spacing and travel from TN. Hard points and outlines come from two
// solved cameras of the 1986 leaflet (right and left), checked against TN Sl. 2.
// Hidden details follow PC6 groups 1–16.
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
  g.swingarmPivot.set(.342,.298,0);
  g.seat.set(.255,.795,0);
  g.footpeg.set(.424,.212,.162);
  g.grip.set(.652,.953,.285);
  g.headlight.set(1.005,.811,0);
  g.tailLight.set(-.322,.647,0);
  g.exhaustOutlet.set(-.172,.195,.118);
  const K=makeKit(model,specs?.colors?.[colorIndex] || {frame:'#d43022',secondary:'#202126',seat:'#1e1e21'});
  chassis(K);
  bodywork(K);
  engine(K);
  plumbing(K);
  controls(K);
  return K.finish();
}
export default {id,build};
