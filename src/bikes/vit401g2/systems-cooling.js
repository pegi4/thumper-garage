import { Group, Mesh, BoxGeometry } from 'three';
import * as P from '../../core/primitives.js';
import { M,plastic } from '../../core/materials.js';
import { V,batch } from './layout.js';
import { X,Y,Z,band,bolt,box,cable,low,panel,turned } from './systems-mesh.js';

// MY24 24A6153530. Both 95835041044 fans sit behind the core. Hoses
// and bracket positions inferred from the pump, head and radiator trim.
const origin=V(1.023,.589), angle=-.20;
const world=p=>p.clone().applyAxisAngle(Z,angle).add(origin);
const hot=world(V(-.021,.064,-.151)), cold=world(V(-.021,-.063,.151));
const neck=world(V(0,.098,.15));
export const coolantRoutes={
  hot:[V(.922,.546,-.092),V(.898,.540,-.147),V(.949,.595,-.161),V(1.016,.643,-.15),hot],
  cold:[cold,V(.99,.48,.143),V(.963,.439,.132),V(.958,.42,.089),V(.946,.395,.079)],
  recovery:[neck,V(1.017,.69,.147),V(.914,.662,.169),V(.829,.647,.168),V(.79,.626,.168)],
};
function fit(...pieces) {
  const group=new Group().add(...pieces);
  group.position.copy(origin);
  group.rotation.z=angle;
  return P.mergeByMaterial(group);
}
export function buildCooling({part}) {
  const black=M.blackSteel, grey=M.radiatorCore;
  const core=[box(V(0,0),.012,.184,.284,black)];
  const rows=new P.GeoBuilder();
  const horizontal=new BoxGeometry(.015,.0017,.288);
  const fin=new BoxGeometry(.0025,.18,.0007);
  const count=low()?43:90;
  for(let i=0;i<27;i++) rows.add(horizontal,P.mat4([0,.007*(i-13),0]));
  for(let i=0;i<count;i++) rows.add(fin,P.mat4([.0064,0,.276*(i/(count-1)-.5)]));
  core.push(new Mesh(rows.build(),grey));
  const fans=[], plugs=[];
  for(const s of [-1,1]) {
    core.push(box(V(0,0,.152*s),.032,.19,.023,black,.008),
      box(V(0,.093*s),.016,.006,.308,black),
      band(V(-.015,.064*-s,.151*s),X,.012,.021,black,.008));
    for(const y of [-.072,.072]) {
      core.push(band(V(0,y,s*.166),Z,.011,.014,M.rubber),bolt(V(0,y,s*.173),V(0,0,s)));
    }
    const p=V(-.028,.006,s*.076);
    fans.push(band(p,X,.061,.028,M.blackPlastic,.058),band(p,X,.022,.035,black));
    for(let i=0;i<7;i++) {
      const blade=box(V(0,.037),.007,.039,.018,M.blackPlastic);
      blade.rotation.y=.6;
      blade.rotation.x=.22;
      const hub=new Group().add(blade);
      hub.position.copy(p);
      hub.rotation.x=i*Math.PI*2/7;
      fans.push(hub);
    }
    for(let i=0;i<3;i++) {
      const a=i*Math.PI*2/3, edge=p.clone().add(V(-.015,.063*Math.cos(a),.063*Math.sin(a)));
      fans.push(cable([p.clone().add(V(-.015,0)),edge],.0035,black),bolt(edge,V(-1,0),.005));
    }
    const socket=V(-.034,.047,.135*s);
    fans.push(box(socket,.017,.024,.015),cable([p,V(-.042,.039,s*.124),socket]));
    plugs.push(world(socket));
  }
  part('radiator','Crossflow radiator','cooling',fit(...core),[.36,.1,-.17],
    'Finned aluminium matrix with side tanks and four rubber mounts.','Aluminium',1.33);
  part('radiator_fan','Twin cooling fans','cooling',fit(...fans),[.21,.24,-.31],
    'Two shrouded electric puller fans on the engine side. Blade count estimated.','Polymer and steel',.81);
  part('radiator_cap','Radiator cap and neck','cooling',fit(
    band(V(0,.1,.15),Y,.014,.017,black,.01),band(V(0,.111,.15),Y,.018,.008,M.steel),
    box(V(0,.11,.15),.045,.006,.013,M.zincBolt)),[.19,.28,.31],
  'Spring-loaded cap on the right side tank.','Steel',.075);
  const stat=coolantRoutes.hot[1];
  part('thermostat','Thermostat housing','cooling',batch(
    band(stat,Z,.021,.029,black),band(stat,Z,.024,.005,grey),band(stat,Z,.011,.018,black,.008)),
  [.12,.07,-.4],'Estimated housing at the cylinder head outlet.','Aluminium',.12);
  const lines=[cable(coolantRoutes.recovery,.004,M.rubber)];
  for(const route of [coolantRoutes.hot,coolantRoutes.cold]) {
    lines.push(cable(route,.012,M.rubber));
    for(const path of [route,route.slice().reverse()]) {
      const dir=path[1].clone().sub(path[0]).normalize();
      lines.push(band(path[0].clone().addScaledVector(dir,.009),dir,.013,.008,M.steel,.0115));
    }
  }
  part('coolant_hoses','Coolant hoses and spring clamps','cooling',batch(...lines),[.26,-.1,.38],
    'Hot outlet to radiator, cooled return to pump and recovery hose.','Reinforced rubber',.35);
  const outline=[[.695,.547],[.70,.627],[.753,.65],[.875,.614],[.782,.563]];
  const cap=V(.79,.610,.187);
  part('coolant_reservoir','Coolant expansion tank','cooling',batch(
    panel(outline,.162,.032,plastic('#b5b4ac'),[],.012),
    panel(outline,.181,.006,M.blackPlastic,[P.roundedHull([[.718,.569,.006],[.725,.6,.006]])]),
    turned(cap,Z,[[0,-.014],[.017,-.014],[.017,.005],[.014,.009],[0,.009]],black,14),
    bolt(V(.847,.61,.184)),bolt(V(.712,.611,.184))),
  [.02,.2,.39],'Triangular recovery bottle with filler plug and a level window.','Polymer',.22);
  return plugs;
}
