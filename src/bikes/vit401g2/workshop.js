import { bentPath } from '../../core/primitives.js';
import { makeLayout, V } from './layout.js';

const L = makeLayout();
// MY24 EU 24A6150510, MY24 exhaust detail and MY25 profile. Estimated
// centreline, diameters and lateral offsets. Keep the two factory assemblies.
export const primary = bentPath([
  L.exhaustPort, V(.979,.527), V(.964,.437,.006), V(.988,.332,.042),V(.980,.271,.063),
  V(.929,.239,.086), V(.849,.221,.112), V(.709,.218,.112), L.mufflerIn,
], .051, {arcStepDeg:7, maxSegLength:.015});
const outletDir = V(-.54,.06,1).normalize();
export const tail = bentPath([V(.443,.234,.054),
  L.outlet.clone().addScaledVector(outletDir,-.042),L.outlet], .034);
const inletDir = primary.at(-1).clone().sub(primary.at(-2)).normalize();
export const vit2Slots = {
  rims:{frontPartIds:['front_rim'],rearPartIds:['rear_rim']},
  tyres:{frontTyrePartId:'front_tire',rearTyrePartId:'rear_tire',frontRimWidth:3,rearRimWidth:4},
  accessories:{},
  exhaust:{
    side:'right',stockNodes:['muffler','silencer_protection','silencer_hanger'],
    headerNodes:['header','exhaust_gasket','oxygen_sensor_upstream','oxygen_sensor_downstream','header_shield'],
    linkNodes:['exhaust_clamp'],
    ports:[{pos:L.exhaustPort,dir:primary[1].clone().sub(primary[0]).normalize()}],
    headerExit:{pos:L.mufflerIn,dir:inletDir},
    headerPaths:[{partId:'header',kind:'header',side:'right',points:primary}],
    canMount:{pos:V(.476,.234,.035),dir:V(-1,0),up:V(0,1),length:.24,od:.102},
    apply(option,{vis,notes=[]}={}) {
      if (!option || !vis || vis.kind==='stock') return {};
      notes.push(`${option.name || 'Exhaust option'} retains the stock Vitpilen 401 exhaust geometry.`);
      return {hide:[]};
    },
  },
};
