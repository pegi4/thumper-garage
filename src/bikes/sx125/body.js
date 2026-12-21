import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { mk } from '../xr650r/util.js';
import { panelShell } from '../xr650r/surf.js';

import { graphics } from './body-art.js';
import { at } from './layout.js';

// Original geometry and artwork, in bike coordinates (x forward).
export function buildBody(ctx) {
  const { b, part, colorIndex = 0 } = ctx;
  const rally = colorIndex === 1;
  const body = plastic(rally ? '#f5f5f3' : '#17191b', { gloss:true });
  const red = plastic('#e51c2a', { gloss:true });
  const black = plastic('#151619', { roughness:.5 });
  const seatMat = new THREE.MeshStandardMaterial({color:0x151619, roughness:.85});
  const add = (id,name,obj,exp,desc,group='bodywork',parent=b.root) => part(id,name,group,obj,exp,desc,'Moulded polymer',.3,parent);
  const loft = (sections,material) => P.loft(sections,{material,samples:48,ring:40,capLength:[.012,.012]});
  const tank = loft([
    {pos:[.57,.82,0],w:.14,top:.03,bottom:.035}, {pos:[.645,.823,0],w:.165,top:.04,bottom:.04},
    {pos:[.72,.844,0],w:.176,top:.046,bottom:.057}, {pos:[.787,.878,0],w:.20,top:.05,bottom:.073},
    {pos:[.87,.91,0],w:.25,top:.065,bottom:.09}, {pos:[1.00,.92,0],w:.16,top:.045,bottom:.06}
  ],black);
  const cap=P.lathe([[0,0],[.03,0],[.032,.006],[.027,.013],[0,.013]],{material:M.blackPlastic,segments:32});
  cap.position.set(.88,.982,0); add('fuelCap','Fuel cap',cap,[0,.7,0],'Tank filler cap.','fuel');
  // Raised filler seat with an annular lip and central seal.
  const seal=at(P.lathe([[0,0],[.023,0],[.023,.008],[0,.008]],{material:M.rubber}),.88,.974);
  const neck=P.lathe([[.021,.963],[.037,.963],[.034,.977],[.029,.982],[.021,.982],[.021,.963]],{material:black});
  neck.position.x=.88;
  tank.add(neck,seal);
  add('fuel_tank','Fuel tank',tank,[0,.6,0],'Narrow tank under the shrouds.','fuel');
  const seat=loft([
    {pos:[.045,.944,0],w:.125,top:.015,bottom:.019},
    {pos:[.142,.935,0],w:.193,top:.018,bottom:.034},
    {pos:[.36,.898,0],w:.21,top:.024,bottom:.052},
    {pos:[.575,.853,0],w:.19,top:.028,bottom:.045},
    {pos:[.655,.859,0],w:.171,top:.023,bottom:.041},
    {pos:[.74,.899,0],w:.15,top:.025,bottom:.037},
    {pos:[.777,.932,0],w:.124,top:.009,bottom:.026}
  ],seatMat);
  // Raised gripper cover, deeper along the rider's section.
  const cover=loft([
    {pos:[.047,.952,0],w:.124,top:.009,bottom:.009},
    {pos:[.142,.946,0],w:.194,top:.012,bottom:.013},
    {pos:[.36,.912,0],w:.212,top:.014,bottom:.023},
    {pos:[.575,.870,0],w:.195,top:.013,bottom:.043},
    {pos:[.655,.874,0],w:.176,top:.014,bottom:.042},
    {pos:[.74,.909,0],w:.157,top:.019,bottom:.031},
    {pos:[.778,.934,0],w:.132,top:.012,bottom:.017}
  ],new THREE.MeshStandardMaterial({color:0xe51b26,roughness:.82}));
  seat.add(cover);
  add('seat','Seat',seat,[-.1,.55,0],'Dished two-tone saddle with 880 mm rider height.');
  const rear=P.shell([[.19,.924,0],[.065,.953,0],[-.10,.983,0],[-.235,.997,0],[-.307,.975,0]],{width:[.17,.20,.16,.12,.064],thickness:.004,crown:.014,lip:.018,material:body,samples:36,across:12});
  rear.add(at(P.roundedBox(.083,.043,.074,.009,{material:black}),-.258,.978));
  add('rearFender','Rear fender',rear,[-.35,.3,0],'Pointed rear mudguard.');
  const front=P.shell([[1.084,.789,0],[1.176,.834,0],[1.278,.886,0],[1.441,.883,0],[1.56,.869,0],[1.705,.788,0]],{width:[.08,.12,.161,.15,.116,.025],thickness:.004,crown:.017,lip:.014,material:body,samples:40,across:14});
  const satin=plastic('#34363c',{roughness:.48});
  for(const s of [-1,1]) {
    const side=s<0?'left':'right', art=graphics(s,rally);
    const panel=(name,outline,z,material=body,center=null)=>mk(panelShell(outline,z,{
      thickness:.0026,roll:.0036,flange:.008,side:s,samples:72,rings:7,center
    }),material,name);
    const mount=(obj,x,y,z,inner)=>{
      obj.add(P.tube([[x,y,s*inner],[x,y,s*(z-.001)]],.009,{material:black}));
      const bolt=at(P.bolt({d:.006,len:.014,head:'flange'}),x,y,s*(z+.001));
      if(s<0)bolt.rotation.y=Math.PI;
      obj.add(bolt);
    };
    const z=(x,y)=>.146+.028*(x-.77)-.22*Math.abs(y-.95+.33*(x-.8))+.09*Math.max(0,x-1.05);
    const blade=panel('upperBlade',[[.764,.955],[.93,.956],[.977,.938],[1.137,.855],[1.155,.806],[1.092,.792],[.838,.874]],z);
    art.blade(blade);
    mount(blade,.837,.913,z(.837,.913),.105);
    const lowerZ=(x,y)=>.148+.018*(x-.7)-.26*Math.abs(y-.769+.145*(x-.96))+.085*Math.max(0,x-1.04);
    const scoop=panel('lowerScoop',[[.686,.768],[.773,.804],[.886,.789],[.973,.847],[1.122,.793],[1.195,.686],[1.048,.713],[.937,.68]],lowerZ,body,[.972,.755]);
    art.scoop(scoop);
    mount(scoop,.955,.799,lowerZ(.955,.799),.117);
    const knee=panel('tankTrim',[[.507,.811],[.665,.828],[.784,.945],[.851,.969],[.965,.955],[.983,.888],[.826,.842],[.626,.77]],(x,y)=>.123+.015*(x-.55)-.10*Math.abs(y-.84),satin,[.68,.815]);
    blade.add(scoop,knee);
    add(`radiatorShroud_${side}`,`Radiator shroud (${side})`,blade,[.12,.3,s*.35],'Split radiator scoop and knee pad with SX graphics.');
    const tz=(x,y)=>.122+.075*x-.22*Math.max(0,y-.9);
    const tail=panel('tailPanel',[[-.242,.992],[.034,.951],[.385,.634],[.286,.674],[.138,.766],[-.034,.905],[-.182,.949]],tz,body,[.005,.925]);
    art.tail(tail);
    mount(tail,.106,.874,tz(.106,.874),.084);
    add(`tailPanel_${side}`,`Tail panel (${side})`,tail,[-.2,.25,s*.35],'Swept tail side panel.');
    const iz=(x,y)=>.129-.07*Math.abs(y-.879+.14*x);
    const insert=panel('sidePanel',[[.027,.937],[.209,.913],[.53,.816],[.742,.857],[.692,.8],[.541,.65],[.434,.612],[.359,.622],[.262,.681]],iz,black,[.425,.705]);
    mount(insert,.334,.819,iz(.334,.819),.085);
    mount(insert,.553,.78,iz(.553,.78),.083);
    const ridge=panel('intakeLip',[[.112,.89],[.368,.838],[.592,.806],[.697,.838],[.54,.73],[.325,.769]],(x,y)=>iz(x,y)+.006,satin,[.535,.76]);
    insert.add(ridge);
    add(`sidePanel_${side}`,`Side panel (${side})`,insert,[-.1,.2,s*.3],'Black airbox cover.');
    const wing=panel('fenderRib',[[1.21,.85],[1.257,.879],[1.475,.865],[1.558,.848],[1.299,.814],[1.215,.805]],(x,y)=>.073-.24*Math.max(0,x-1.446)-.11*Math.abs(y-.842));
    art.mud(wing);
    front.add(wing,P.tube([[1.176,.826,s*.039],[1.176,.849,s*.039]],.01,{material:black}));
  }
  add('frontFender','Front fender',front,[.35,.2,0],'High pointed supermoto front mudguard.','bodywork',ctx.steered);
  const maskOut=[[-.081,1.195],[0,1.209],[.081,1.195],[.113,1.108],[.093,.988],[.046,.92],[0,.904],[-.046,.92],[-.093,.988],[-.113,1.108]];
  const maskGeo=panelShell(maskOut,(u,v)=>1.224-.54*(v-1.04)-.31*Math.abs(u),{thickness:.003,roll:.005,flange:.027,samples:64,rings:8,center:[0,1.05]}); maskGeo.rotateY(Math.PI/2);
  const mask=mk(maskGeo,body,'headlightMask');
  for(const s of [-1,1]) {
    mask.add(P.tube([[1.148,1.096,s*.075],[1.184,1.093,s*.065]],.011,{material:black}),
      P.tube([[1.209,.982,s*.066],[1.246,.975,s*.052]],.01,{material:black}),
      P.tube([[1.195,1.043,s*.094],[1.152,1.124,s*.093],[1.123,1.188,s*.072]],.006,{material:red}));
  }
  add('headlightMask','Headlight mask',mask,[.4,.2,0],'Angular steering-mounted lamp mask.','bodywork',ctx.steered);
  const hl=P.headlight({shape:'rect',w:.154,h:.116,depth:.086,shellMaterial:M.blackPlastic,bezelMaterial:black}); hl.position.set(1.238,1.045,0); hl.rotation.z=.5;
  add('headlight','Headlight',hl,[.45,.15,0],'Road headlamp and clear lens.','electrical',ctx.steered); ctx.headlight=new THREE.Vector3(1.238,1.045,0);
  const tl=P.tailLight({w:.115,h:.041,d:.054}); tl.position.set(-.29,.953,0); add('tailLight','Tail light',tl,[-.4,.2,0],'Rear brake and tail lamp.','electrical'); ctx.tailLight=new THREE.Vector3(-.29,.953,0);
  const bracket=P.shell([[-.245,.975,0],[-.303,.881,0],[-.366,.761,0]],{width:[.06,.09,.16],thickness:.003,crown:.002,lip:.003,material:black,samples:20,across:8});
  const plate=P.roundedBox(.008,.11,.17,.003,{material:plastic('#ededeb')}); plate.position.set(-.349,.812,0); plate.rotation.z=-.4; bracket.add(plate); add('tailTidy','Number plate holder',bracket,[-.5,.1,0],'Downturned plate bracket.','electrical');
  for(const s of [-1,1]) for(const front of [true,false]) {
    const g=P.turnSignal({facing:front?'front':'rear',stalk:front ? .071 : .13,dia:.033});
    g.position.set(front?1.18:-.303,front?1.04:.88,s*(front ? .094 : .032));
    if(s<0)g.rotation.x=Math.PI;
    add(`indicator_${front?'front':'rear'}_${s<0?'left':'right'}`,'Indicator',g,[0,.15,s*.3],'Amber indicator on a flexible stalk.','electrical',front?ctx.steered:b.root);
  }
}
